"""Reviewed private profile. No optional files needed for negative tests."""

import hashlib
import json
from pathlib import Path
import sys
import pytest
from app import ai_adapter_identity, ai_execution_policy, ai_models, demucs_runtime, flash_local
from app import gm_instruments, model_license_policy as policy, model_updater, rc_profile as rc, tone_clone
from test_r210_execution_entry_acceptance import KINDS


@pytest.fixture
def private(tmp_path, monkeypatch):
    monkeypatch.setenv("MTA_RC_PROFILE", "private")
    monkeypatch.setenv("MTA_DATA_DIR", str(tmp_path))
    monkeypatch.setattr(policy, "_path", lambda: tmp_path / "policy.json")
    return tmp_path


@pytest.mark.parametrize("kind", sorted(set(KINDS) | {"sam-audio", "singer-separation", "ace-music-flash", "unknown"}))
@pytest.mark.parametrize("admit", [policy.evaluate, policy.authorize_remote_execution])
def test_closed_executor_matrix(private, kind, admit):
    if kind == "vocal-harmony":
        assert not admit(kind, {}).billable
    else:
        with pytest.raises(policy.LicenseDenied):
            admit(kind, {})


@pytest.mark.parametrize("admit", [policy.evaluate, policy.authorize_remote_execution])
def test_private_dsp_and_voice_bank_substitution(private, admit):
    assert not admit("drumsep", {"model": "dsp"}).billable
    assert not admit("vocal-synthesis", {"settings": {"backend": "mta-guide"}}).billable
    for extra in ({"conversion": {"asset_id": "external"}}, {"neural_banks": ["other"]}, {"voice_banks": ["air"]}):
        with pytest.raises(policy.LicenseDenied):
            admit("vocal-synthesis", {"settings": {"backend": "mta-guide", **extra}})


def test_current_review_cannot_add_assets(private, monkeypatch):
    monkeypatch.setattr(policy, "overrides", lambda: {"ace-step": {"mode": "free_only"}})
    for model in set(policy.CATALOG) - rc.ALLOWED:
        with pytest.raises(policy.LicenseDenied):
            policy.evaluate_model(model)
    monkeypatch.setattr(policy, "overrides", lambda: {"openvoice-v2": {"mode": "disabled"}})
    with pytest.raises(policy.LicenseDenied):
        policy.evaluate_model("openvoice-v2")
    monkeypatch.setenv("MTA_RC_PROFILE", "typo")
    with pytest.raises(policy.LicenseDenied):
        policy.evaluate_model("mta-analysis")


def test_no_probe_download_or_unreviewed_engine(private, monkeypatch):
    from app.ace_step_http_worker import _authorize_remote_submission

    monkeypatch.setenv("MTA_FLASH_LOCAL", "noncommercial-reviewed")
    monkeypatch.setattr(model_updater, "_read_url", lambda *a: pytest.fail("unreviewed model prefetch"))
    assert model_updater.update_once(force=True, prefetch_server=True)["errors"]
    assert flash_local.config() is None
    for function, args in [
        (model_updater._load_server_model, ("htdemucs",)),
        (ai_models.download_chord_model, ("chordformer",)),
        (ai_models.download_lyrics_model, ("base",)),
        (_authorize_remote_submission, ("https://127.0.0.1",)),
        (gm_instruments.bank_path, ("user-bank",)),
        (demucs_runtime.python_path, ()),
        (ai_adapter_identity.require_worker_interpreter, ("/opt/mta/ai-1234567890abcdef/audio/bin/python", "demucs")),
        (rc.voice_command, ("/alternate/python", private)),
    ]:
        with pytest.raises(ValueError):
            function(*args)
    assert ai_execution_policy.isolated_env({"LD_LIBRARY_PATH": "override", "PYTHONPATH": "override"}) == {
        "MTA_RC_PROFILE": "private"
    }


def test_package_byte_and_dependency_revocation(private, monkeypatch):
    packages = private / "runtime"
    packages.mkdir()
    module = packages / "main.py"
    module.write_bytes(b"test")
    expected = rc.runtime_digest(packages)
    monkeypatch.setenv("MTA_RC_VOICE_DEPS", str(packages))
    monkeypatch.setattr(rc, "RUNTIME", expected)
    license = private / "LICENSE"
    license.write_bytes(b"demo")
    monkeypatch.setattr(tone_clone, "FILES", {"LICENSE": hashlib.sha256(b"demo").hexdigest()})
    assert rc.voice_command(sys.executable, private)[1:4] == ["-I", "-S", "-B"]
    for change in (
        lambda: module.write_bytes(b"best"),
        lambda: (packages / "extra.pth").touch(),
        lambda: license.write_bytes(b"test"),
    ):
        change()
        with pytest.raises(ValueError):
            rc.voice_command(sys.executable, private)
        module.write_bytes(b"test")
        (packages / "extra.pth").unlink(missing_ok=True)


def test_independent_reviews_cover_the_installed_snapshot():
    root = Path(__file__).resolve().parents[1] / "docs/validation/r210/rc-music"
    snapshot = json.loads((root / "installed.json").read_text())
    assert snapshot == {
        "schema": 1,
        "profile": "private",
        "openvoice-v2": tone_clone.FILES,
        "fluidr3-gm": rc.GM,
        "voice_runtime": rc.RUNTIME,
        "unlisted_weights": "denied",
    }
    reports = [(root / f"f6_{name}.md").read_text() for name in ("first", "second")]
    assert reports[0] != reports[1]
    for report in reports:
        for pin in (tone_clone.FILES["checkpoint.pth"], rc.GM["FluidR3_GM.sf2"]):
            assert pin in report
