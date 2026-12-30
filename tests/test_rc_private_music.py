"""Reviewed private profile. No optional files needed for negative tests."""

import hashlib
import json
from pathlib import Path
import secrets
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
    peer = tmp_path / "peer.json"
    peer.write_text(json.dumps({"origin": "https://example.org", "key": secrets.token_hex(32),
                                "runtime": hashlib.sha256(b"test runtime").hexdigest()}))
    peer.chmod(0o600)
    monkeypatch.setenv("MTA_RC_PEER_FILE", str(peer))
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


@pytest.mark.parametrize("profile", [" ", "\t", " private "])
def test_malformed_profile_never_unlocks(private, monkeypatch, profile):
    monkeypatch.setenv("MTA_RC_PROFILE", profile)
    assert rc.locked()
    with pytest.raises(policy.LicenseDenied):
        policy.evaluate_model("mta-analysis")


@pytest.mark.parametrize("channel", [" RC ", " release-CANDIDATE\n"])
def test_normalized_release_channel(private, monkeypatch, channel):
    monkeypatch.delenv("MTA_RC_PROFILE")
    monkeypatch.setenv("MTA_RELEASE_CHANNEL", channel)
    assert rc.locked()
    with pytest.raises(policy.LicenseDenied):
        policy.evaluate_model("basic-pitch")


@pytest.mark.parametrize("mode", ["", "verified-pull-v2", " verified-pull-v1 "])
def test_unknown_attestation_mode_cannot_fall_back(private, monkeypatch, mode):
    monkeypatch.setenv("MTA_PULL_MODEL_ATTESTATION", mode)
    with pytest.raises(policy.LicenseDenied, match="attestation mode"):
        policy.authorize_remote_execution("vocal-harmony", {})


@pytest.mark.parametrize("api", ["policies", "runtime", "configure", "singer", "render"])
def test_reviewed_policy_label_cannot_extend_installed_weights(private, monkeypatch, api):
    from app import neural_vocal_adapter, studio_asset_registry as registry

    monkeypatch.setenv("MTA_NEURAL_SINGER_POLICY_MODEL", "mta-analysis")
    monkeypatch.setenv("MTA_DIFFSINGER_VOCODER_POLICY_MODEL", "openvoice-v2")
    monkeypatch.setattr(registry, "manifest", lambda *a, **k: pytest.fail("unreviewed asset access"))
    calls = {
        "policies": lambda: registry.policies("outside"),
        "runtime": lambda: registry.runtime("outside"),
        "configure": lambda: registry.configure("outside", True),
        "singer": policy.evaluate_singing_components,
        "render": lambda: neural_vocal_adapter.render_neural(None, None, None, None),
    }
    with pytest.raises(policy.LicenseDenied, match="External weights"):
        calls[api]()


@pytest.mark.parametrize("recovery", [False, True])
@pytest.mark.parametrize("digest,binding", [(True, True), (False, True), (True, False)])
def test_private_result_requires_binding_and_digest_even_for_legacy_callers(private, monkeypatch, recovery, digest, binding):
    from app import ai_remote_client as remote
    from test_r208_strict_remote_attestation import KEY, Response

    from app import rc_peer

    response = Response(digest=digest, binding=binding)
    response.headers[rc_peer.HEADER] = rc_peer.issue(
        "vocal-harmony", hashlib.sha256(b"test runtime").hexdigest(), KEY,
        response.headers["X-MTA-AI-Job-ID"], rc_peer.fingerprint("vocal-harmony", {}, b"RIFF"),
        "audio/wav", response.payload)
    monkeypatch.setattr(remote, "https_urlopen", lambda *a, **k: response)

    def call():
        if recovery:
            return remote.recover_audio("https://example.org", "token", KEY)
        return remote.infer_audio("https://example.org", "token", "vocal-harmony", b"RIFF",
                                  request_id=KEY, recover_on_failure=False)
    if binding and digest:
        assert call()[0] == response.payload
    else:
        with pytest.raises(remote.RemoteAIError):
            call()


@pytest.mark.parametrize("phase", ["post", "get", "status", "replay", "body"])
def test_private_profile_cannot_change_during_delivery(private, monkeypatch, phase):
    from app import ai_remote_client as remote
    from test_r208_strict_remote_attestation import KEY, Response

    calls = []

    def send(request, **kwargs):
        calls.append(request.method)
        response = Response()
        if phase == "body":
            def read(amount):
                monkeypatch.delenv("MTA_RC_PROFILE")
                return response.payload[:amount]
            response.read = read
        else:
            monkeypatch.delenv("MTA_RC_PROFILE")
            if phase == "replay":
                raise TimeoutError
            if phase == "status":
                response.payload = b'{"state":"completed","job_id":"worker-job-123"}'
        return response

    monkeypatch.setattr(remote, "https_urlopen", send)
    with pytest.raises(remote.RemoteAIError):
        if phase in ("post", "replay"):
            remote.infer_audio("https://example.org", "token", "vocal-harmony", b"RIFF", request_id=KEY)
        elif phase == "status":
            remote.recover_after_lost_response("https://example.org", "token", KEY)
        else:
            remote.recover_audio("https://example.org", "token", KEY)
    assert calls == (["POST"] if phase in ("post", "replay") else ["GET"])


@pytest.mark.parametrize("poll", [True, False])
def test_misconfigured_private_recovery_never_contacts_peer(private, monkeypatch, poll):
    from app import ai_remote_client as remote
    monkeypatch.setenv("MTA_RC_PROFILE", "invalid")
    monkeypatch.setattr(remote, "https_urlopen", lambda *a, **k: pytest.fail("unexpected request"))
    with pytest.raises(policy.LicenseDenied, match="Private RC profile required"):
        (remote.recover_after_lost_response if poll else remote.recover_audio)(
            "https://example.org", "token", "request-key-123456789")
