"""Private voice worker must consult the parent's actual authority before loading and delivering."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from types import SimpleNamespace

import pytest

from app import auth, rc_profile as rc, tone_clone
from app.model_license_policy import LicenseDenied

ROOT = Path(rc.__file__).resolve().parents[1]


@pytest.fixture
def private_voice(tmp_path, monkeypatch):
    authority = tmp_path / "authority"
    authority.mkdir()
    monkeypatch.setattr(auth, "DATA_ROOT", authority)
    monkeypatch.setenv("MTA_DATA_DIR", str(tmp_path / "unrelated"))
    monkeypatch.setenv("MTA_RC_PROFILE", "private")
    deps = tmp_path / "deps"
    deps.mkdir()
    monkeypatch.setenv("MTA_RC_VOICE_DEPS", str(deps))
    monkeypatch.setattr(rc, "RUNTIME", rc.runtime_digest(deps))
    assets = tmp_path / "voices"
    assets.mkdir()
    (assets / "LICENSE").write_bytes(b"fixture")
    monkeypatch.setattr(tone_clone, "FILES", {"LICENSE": hashlib.sha256(b"fixture").hexdigest()})
    return authority, assets


def launch_env(assets):
    env = {k: os.environ[k] for k in ("PATH", "SYSTEMROOT", "HOME") if k in os.environ}
    rc.voice_command(sys.executable, assets, worker_env=env)
    return env


@pytest.mark.parametrize("change", ["none", "root", "binding", "revoked", "commercial", "missing", "damaged"])
def test_real_isolated_interpreter_rechecks_authority(private_voice, tmp_path, change):
    authority, assets = private_voice
    env = launch_env(assets)
    assert env["MTA_DATA_DIR"] == str(authority.resolve())
    assert "LD_LIBRARY_PATH" not in env and "PYTHONPATH" not in env
    policy = authority / ".studio-models"
    if change == "root":
        env["MTA_DATA_DIR"] = str(tmp_path / "other")
    if change == "binding":
        env["MTA_RC_PERFORMANCE_ADMISSION"] = "0" * 64
    if change == "missing":
        del env["MTA_RC_PERFORMANCE_ADMISSION"]
    if change == "revoked":
        (policy / "license-policy.json").write_text('{"openvoice-v2":{"mode":"disabled"}}')
    if change == "commercial":
        (policy / "commercial-service.json").write_text('{"enabled":true}')
    if change == "damaged":
        (authority / "service-regime.json").write_text("bad regime")
    # This interpreter has no site packages. Import errors must never count as a denial.
    code = """import sys
sys.path.insert(0,sys.argv[1])
from app.rc_profile import check_performance_policy
try:
    check_performance_policy("openvoice-v2")
except ValueError:
    raise SystemExit(13)
"""
    check = subprocess.run(
        [sys.executable, "-I", "-S", "-B", "-c", code, str(ROOT)],
        env=env,
        cwd=tmp_path,
        timeout=20,
        capture_output=True,
    )
    assert check.returncode == (0 if change == "none" else 13), check.stderr


@pytest.mark.parametrize("stage", ["before-load", "before-save"])
def test_revocation_stops_actual_worker_path(private_voice, tmp_path, monkeypatch, stage):
    authority, assets = private_voice
    for key, value in launch_env(assets).items():
        monkeypatch.setenv(key, value)
    monkeypatch.chdir(tmp_path)
    deps = os.environ["MTA_RC_VOICE_DEPS"]
    monkeypatch.setattr(
        tone_clone,
        "sys",
        SimpleNamespace(path=[deps], flags=SimpleNamespace(no_site=True, isolated=True, dont_write_bytecode=True)),
    )
    monkeypatch.setattr(tone_clone, "read_audio", lambda *args: None)
    copied = tone_clone.verified_copy
    events = []

    def revoke():
        path = authority / ".studio-models/license-policy.json"
        path.write_text(json.dumps({"openvoice-v2": {"mode": "disabled"}}))

    def copy_and_check(source, destination):
        copied(source, destination)
        events.append("copy")
        if stage == "before-load":
            revoke()

    def convert(*args):
        import numpy as np

        events.append("convert")
        revoke()
        return np.zeros(8192), {}

    monkeypatch.setattr(tone_clone, "verified_copy", copy_and_check)
    monkeypatch.setattr(tone_clone, "load_network", lambda *args: (events.append("load"), "cpu"))
    monkeypatch.setattr(tone_clone, "convert", convert)
    with pytest.raises(LicenseDenied, match="free-only admission"):
        tone_clone.execute(assets, "cpu", 1, True)
    assert events == (["copy"] if stage == "before-load" else ["copy", "load", "convert"])
    assert not (tmp_path / "converted.wav").exists()


def test_spawned_render_uses_actual_parent_policy_root(private_voice, monkeypatch):
    from test_studio_performance import client, check

    # The shell points at a different authority. Only the parent's actual root is valid.
    other = Path(os.environ["MTA_DATA_DIR"]) / ".studio-models"
    other.mkdir(parents=True)
    (other / "license-policy.json").write_text(json.dumps({"mta-analysis": {"mode": "disabled"}}))
    response = client().post("/local/performance/render", json=dict(engine="mta", program=0, parts=[dict(notes=[{}])]))
    assert response.status_code == 200
    check(response.content, 2)
    assert os.environ["MTA_DATA_DIR"] == str(other.parent)


@pytest.mark.parametrize("change", ["revoked", "wrong-model", "unexpected-env", "missing"])
def test_render_child_blocks_bad_admission(private_voice, tmp_path, change):
    import multiprocessing
    from app.studio_performance import _worker

    authority, assets = private_voice
    admission = rc.performance_policy("mta-analysis")
    if change == "revoked":
        (authority / ".studio-models/license-policy.json").write_text(
            json.dumps({"mta-analysis": {"mode": "disabled"}})
        )
    if change == "wrong-model":
        admission = rc.performance_policy("openvoice-v2")
    if change == "unexpected-env":
        admission["MTA_UNEXPECTED"] = "value"
    if change == "missing":
        admission = None
    payload = json.dumps(dict(engine="mta", program=0, parts=[dict(notes=[{}])])).encode()
    child = multiprocessing.get_context("spawn").Process(target=_worker, args=(payload, tmp_path, True, admission))
    child.start()
    try:
        child.join(30)
        assert child.exitcode == 0
        marker = "denied" if change in {"revoked", "unexpected-env"} else "failed"
        assert (tmp_path / marker).is_file()
        assert not (tmp_path / "mix.wav").exists()
    finally:
        if child.is_alive():
            child.kill()
            child.join(10)
        child.close()


@pytest.mark.parametrize("change", ["revoked", "root", "profile"])
def test_no_delivery_after_render_policy_changed(private_voice, tmp_path, monkeypatch, change):
    from app import studio_performance
    from test_studio_performance import client

    authority, _ = private_voice

    async def render(folder, _payload, _standalone, admission):
        assert admission == rc.performance_policy("mta-analysis")
        path = folder / "mix.wav"
        path.write_bytes(b"private-sample")
        if change == "revoked":
            (authority / ".studio-models/license-policy.json").write_text(
                json.dumps({"mta-analysis": {"mode": "disabled"}})
            )
        if change == "root":
            monkeypatch.setattr(auth, "DATA_ROOT", tmp_path / "replaced")
        if change == "profile":
            monkeypatch.setenv("MTA_RC_PROFILE", "invalid")
        return path

    monkeypatch.setattr(studio_performance, "_render", render)
    response = client().post("/local/performance/render", json={})
    assert response.status_code == 403 and b"private-sample" not in response.content
