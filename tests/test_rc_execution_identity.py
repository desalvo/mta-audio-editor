"""Private F4 admission, substitution and authenticated replay."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys

import pytest

from app import ai_model_attestation, ai_remote_client as client, ai_result_cache
from app import ai_worker_registry as registry, model_license_policy as policy
from app import rc_execution as worker, rc_peer as peer
from test_r208_strict_remote_attestation import KEY, Response

URL = "https://example.org"
RUNTIME = hashlib.sha256(b"test installation").hexdigest()
JOB = "worker-job-123"
KIND = "vocal-harmony"
SOURCE = b"RIFF"
ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def private(tmp_path, monkeypatch):
    monkeypatch.setenv("MTA_RC_PROFILE", "private")
    monkeypatch.setenv("MTA_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("MTA_AI_RESULT_CACHE_DIR", str(tmp_path / "cache"))
    path = tmp_path / "peer.json"
    path.write_text(json.dumps({"origin": URL, "runtime": RUNTIME, "key": secrets.token_hex(32)}))
    path.chmod(0o600)
    monkeypatch.setenv("MTA_RC_PEER_FILE", str(path))
    return path


def proof(payload, source=SOURCE):
    return peer.issue(KIND, RUNTIME, KEY, JOB, peer.fingerprint(KIND, {}, source), "audio/wav", payload)


@pytest.mark.parametrize("kind", sorted(registry.WORKER_KINDS | {
    "audio-to-midi", "audio-to-midi-yourmt3", "audio-to-midi-basic-pitch", "audio-to-midi-mr-mt3",
    "audio-to-midi-transkun", "vocal-harmony", "vocal-synthesis", "sam-audio", "singer-separation",
    "ace-music-flash", "extension",
}))
def test_every_kind_and_no_unsealed_pull(private, kind, monkeypatch):
    from app import ai_pull_coordinator
    from app.ai_execution_policy import isolated_env

    assert set(worker.ADAPTERS) == set(peer.PLANS) <= set(registry.registered_kinds())
    for mode in ("off", "verified-pull-v1", "basic-pitch-v1"):
        monkeypatch.setenv("MTA_PULL_MODEL_ATTESTATION", mode)
        assert not ai_pull_coordinator.available()
        with pytest.raises(policy.LicenseDenied):
            ai_model_attestation.authorize(kind, peer.PLANS.get(kind, {}))
    monkeypatch.delenv("MTA_PULL_MODEL_ATTESTATION")
    if kind in worker.ADAPTERS:
        decision = policy.authorize_remote_execution(kind, peer.PLANS[kind])
        assert decision.model_id == "mta-analysis" and not decision.billable
        monkeypatch.setattr(worker, "SEAL", private.parent / "missing")
        with pytest.raises(ValueError, match="Missing installed"):
            worker.command(kind, ROOT / "app" / worker.ADAPTERS[kind], sys.executable)
        assert "MTA_RC_PEER_FILE" not in isolated_env()
    else:
        with pytest.raises(ValueError):
            registry.worker_python(kind)
        with pytest.raises(policy.LicenseDenied):
            policy.authorize_remote_execution(kind, {})
        with pytest.raises(ValueError):
            peer.issue(kind, RUNTIME, KEY, JOB, "0" * 64, "audio/wav", b"test")


@pytest.mark.parametrize("route", ["post", "get", "poll"])
@pytest.mark.parametrize("change", ["absent", "digest_only", "kind", "weights", "runtime", "policy",
                                    "request", "job", "origin", "output", "type", "input", "mac", "duplicate"])
def test_peer_cannot_choose_execution_identity(private, monkeypatch, route, change):
    from unittest.mock import Mock
    response = Response()
    fields = json.loads(proof(response.payload))
    if change == "duplicate":
        raw = '{"kind":"ace-step",' + json.dumps(fields)[1:]
    elif change == "absent":
        raw = None
    elif change == "digest_only":
        raw = hashlib.sha256(response.payload).hexdigest()
    else:
        fields[change] = {"kind": "ace-step", "weights": ["external"]}.get(change, "0" * 64)
        raw = worker.canonical(fields).decode()
    response.headers[peer.HEADER] = raw
    sink = Mock()
    monkeypatch.setattr(client, "https_urlopen", lambda *a, **k: response)
    monkeypatch.setattr(client, "remote_request_status", lambda *a, **k: {"state": "completed", "job_id": JOB})
    with pytest.raises(client.RemoteAIError, match="Unverified private"):
        if route == "post":
            client.infer_audio(URL, "token", KIND, SOURCE, request_id=KEY, metering_sink=sink)
        else:
            method = client.recover_audio if route == "get" else client.recover_after_lost_response
            method(URL, "token", KEY, metering_sink=sink)
    sink.assert_not_called()


@pytest.mark.parametrize("lost", [False, True])
@pytest.mark.parametrize("stale", [False, True])
def test_request_content_survives_lost_response(private, monkeypatch, lost, stale):
    calls = []
    response = Response()
    response.headers[peer.HEADER] = proof(response.payload, b"different" if stale else SOURCE)

    def send(request, **kwargs):
        calls.append(request.method)
        if lost and len(calls) == 1:
            raise TimeoutError
        return response

    monkeypatch.setattr(client, "https_urlopen", send)
    if stale:
        with pytest.raises(client.RemoteAIError):
            client.infer_audio(URL, "token", KIND, SOURCE, request_id=KEY)
    else:
        assert client.infer_audio(URL, "token", KIND, SOURCE, request_id=KEY) == (response.payload, "audio/wav", JOB)
    assert calls == (["POST", "GET"] if lost else ["POST"])


@pytest.mark.parametrize("change", ["origin", "permissions", "missing", "unknown", "malformed"])
def test_invalid_trust_root_stops_before_transmission(private, monkeypatch, change):
    if change == "permissions" and os.name != "posix":
        private.write_text("{}")
    elif change == "permissions":
        private.chmod(0o644)
    elif change == "missing":
        private.unlink()
    elif change == "malformed":
        private.write_text('{"key":null,"key":null}')
    else:
        private.write_text(json.dumps({**json.loads(private.read_bytes()), change: "https://other.example.org"}))
    monkeypatch.setattr(client, "https_urlopen", lambda *a, **k: pytest.fail("unreviewed peer"))
    for invoke in (lambda: client.infer_audio(URL, "token", KIND, SOURCE), lambda: client.recover_audio(URL, "token", KEY),
                   lambda: client.recover_after_lost_response(URL, "token", KEY)):
        with pytest.raises(client.RemoteAIError):
            invoke()


@pytest.mark.parametrize("change", ["rotated", "modified", "unsigned", "revoked"])
def test_replay_never_signs_an_old_artifact(private, monkeypatch, change):
    payload = Response().payload
    receipt = proof(payload)
    assert ai_result_cache.save(1, KEY, payload, "audio/wav", JOB, execution_receipt=receipt)
    assert ai_result_cache.load_with_metering(1, KEY, JOB, private=True) == (payload, "audio/wav", None, receipt)
    if change == "rotated":
        private.write_text(json.dumps({**json.loads(private.read_bytes()), "key": secrets.token_hex(32)}))
    elif change == "revoked":
        monkeypatch.setattr(policy, "overrides", lambda: {"mta-analysis": {"mode": "disabled"}})
    elif change == "modified":
        blob, metadata = ai_result_cache._paths(private.parent / "cache", 1, KEY)
        blob.write_bytes(b"other")
        metadata.write_text(json.dumps({**json.loads(metadata.read_bytes()), "sha256": hashlib.sha256(b"other").hexdigest()}))
    else:
        ai_result_cache.save(1, KEY, payload, "audio/wav", JOB)
    assert ai_result_cache.load_with_metering(1, KEY, JOB, private=True) is None


@pytest.mark.parametrize("endpoint", ["http://127.0.0.1:8001", "https://ace.example.org:443"])
def test_ace_never_reaches_a_backend(private, monkeypatch, endpoint):
    from app import ace_step_http_worker as ace, ace_step_desktop_manager as desktop, ace_step_local
    monkeypatch.setenv("MTA_ACE_STEP_URL", endpoint)
    monkeypatch.setenv("MTA_ACE_STEP_TRUSTED_HOST", "ace.example.org")
    monkeypatch.setenv("MTA_ACE_STEP_TOKEN", secrets.token_hex())
    monkeypatch.setenv("MTA_ACE_STEP_DESKTOP_DIR", str(private.parent / "ace"))
    monkeypatch.setattr(ace, "build_opener", lambda *a: pytest.fail("ACE HTTP"))
    monkeypatch.setattr(subprocess, "Popen", lambda *a, **kw: pytest.fail("ACE process"))
    for invoke in [lambda: ace._request(endpoint + "/release_task", b"{}"), lambda: desktop.install(confirmed=True),
                   lambda: desktop.ensure_local(confirmed=True), desktop._perform_install, desktop._activate_adapter,
                   lambda: desktop.start_server(confirmed_model_download=True), lambda: desktop.adapter_python(private),
                   lambda: ace_step_local.launch(sys.executable, model_dir=str(private.parent), confirm_download=True)]:
        with pytest.raises(policy.LicenseDenied):
            invoke()
    assert not (private.parent / "ace").exists()


def test_upstream_install_and_loader_boundaries(private, monkeypatch):
    from app import ai_runtime_admin, bass_roformer_install, mega53_install, studio_catalog, tone_clone
    from app import diffsinger_bridge, diffsinger_onnx, studio_asset_registry, studio_offline_runner
    from app import mega53_runtime, studio_checkpoint, mrmt3_checkpoint, transkun_runner, seed_checkpoint, vocal_banks
    from scripts import install_ai_engines, install_studio_yourmt3, install_studio_yourmt3_ps, install_studio_mrmt3
    monkeypatch.setattr(subprocess, "Popen", lambda *a, **k: pytest.fail("unreviewed process"))
    for fn, n in [(ai_runtime_admin.install, 3), (bass_roformer_install.install, 3), (mega53_install.install, 3),
                  (studio_catalog.install_basic_pitch, 2), (studio_catalog.test_basic_pitch, 2),
                  (studio_asset_registry.install, 1), (vocal_banks.install, 3), (vocal_banks.bank, 1),
                  (studio_offline_runner.authorize_script, 1), (diffsinger_bridge.run, 2), (diffsinger_onnx.run, 2),
                  (diffsinger_onnx.session, 2), (mega53_runtime.infer, 2), (transkun_runner.load_state, 4),
                  (transkun_runner.load_settings, 3), (mrmt3_checkpoint.convert, 2), (studio_checkpoint.convert, 2),
                  (seed_checkpoint.load_checkpoint, 3), (install_ai_engines.install_group, 4),
                  (install_studio_yourmt3.install, 2), (install_studio_yourmt3_ps.install, 2),
                  (install_studio_mrmt3.install, 4)]:
        with pytest.raises(policy.LicenseDenied):
            fn(*([None] * n))
    with pytest.raises(ValueError, match="Isolated"):
        tone_clone.load_network(private.parent, "cpu")


@pytest.mark.parametrize("target", ["binary", "configuration", "packages", "ffmpeg", "app"])
def test_installation_substitution_before_launch(private, monkeypatch, target):
    manifest = {k: "reviewed" for k in ["binary", "configuration", "packages", "ffmpeg", "app"]}
    seal = private.parent / "RC_WORKER.json"
    seal.write_bytes(worker.canonical(manifest))
    monkeypatch.setattr(worker, "SEAL", seal)
    monkeypatch.setattr(worker, "measure", lambda: dict(manifest))
    adapter = ROOT / "app" / worker.ADAPTERS[KIND]
    args, stamp = worker.command(KIND, adapter, sys.executable)
    assert args[1:4] == ["-I", "-S", "-B"] and stamp == worker.identity(manifest)
    manifest[target] = "changed"
    with pytest.raises(ValueError, match="differs"):
        worker.command(KIND, adapter, sys.executable)


def test_real_venv_rejects_an_added_startup_file_before_import(private, tmp_path):
    import shutil
    import venv
    base = tmp_path.resolve() / "environment"
    venv.EnvBuilder(with_pip=False).create(base)
    executable = base / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    packages = base / ("Lib" if os.name == "nt" else f"lib/python{sys.version_info.major}.{sys.version_info.minor}")
    packages /= "site-packages"
    install = tmp_path / "installed"
    app = install / "app"
    app.mkdir(parents=True)
    for name in ("__init__.py", "rc_execution.py", "rc_profile.py", "studio_offline_runner.py"):
        shutil.copyfile(ROOT / "app" / name, app / name)
    command = [str(executable), "-I", "-S", "-B", str(app / "rc_execution.py")]
    before = subprocess.check_output([*command, "--measure"])
    (install / "RC_WORKER.json").write_bytes(before)
    marker = tmp_path / "unexpected"
    (packages / "extra.pth").write_text(f"import pathlib; pathlib.Path({str(marker)!r}).touch()\n")
    result = subprocess.run([*command, KIND, worker.identity(json.loads(before))], capture_output=True)
    assert result.returncode and b"differs from installed review" in result.stderr
    assert not marker.exists()


def test_legacy_shell_installer_cannot_start_ace(private):
    result = subprocess.run(["bash", str(ROOT / "scripts/install_ace_step.sh"), "--dry-run"], capture_output=True)
    assert result.returncode == 1 and b"outside the reviewed private RC" in result.stderr


def test_admission_receipt_rejected_after_removing_profile(private, monkeypatch):
    response = Response()
    response.headers[peer.HEADER] = proof(response.payload)

    def send(*args, **kwargs):
        monkeypatch.delenv("MTA_RC_PROFILE")
        return response

    monkeypatch.setattr(client, "https_urlopen", send)
    with pytest.raises(client.RemoteAIError, match="profile changed"):
        client.infer_audio(URL, "token", KIND, SOURCE, request_id=KEY)


def test_matching_digest_cannot_grant_another_peer(private, monkeypatch):
    response = Response()
    response.headers[peer.HEADER] = proof(response.payload)

    def send(*args, **kwargs):
        data = json.loads(private.read_bytes())
        private.write_text(json.dumps({**data, "key": secrets.token_hex(32)}))
        response.headers[peer.HEADER] = proof(response.payload)
        return response

    monkeypatch.setattr(client, "https_urlopen", send)
    with pytest.raises(client.RemoteAIError, match="Unverified private"):
        client.infer_audio(URL, "token", KIND, SOURCE, request_id=KEY)


@pytest.mark.parametrize("target", ["/query_result", "/v1/audio?id=previous", "/mta/tasks/other/control"])
def test_direct_ace_replay_cannot_obtain_an_unidentified_result(private, monkeypatch, target):
    from app import ace_step_http_worker as ace
    base = "http://127.0.0.1:8001"
    monkeypatch.setenv("MTA_ACE_STEP_URL", base)
    monkeypatch.setattr(ace, "build_opener", lambda *a: pytest.fail("unreviewed ACE replay"))
    with pytest.raises(policy.LicenseDenied):
        ace._request(base + target, None if "audio" in target else b"{}")


def test_authenticated_ai_cannot_redirect_to_another_service():
    from urllib.error import HTTPError
    from unittest.mock import Mock
    from app.secure_https import _HTTPSRedirectHandler

    request = Mock(full_url=URL + "/api/ai-jobs/request-result/" + KEY)
    request.has_header.side_effect = lambda name: name == "Authorization"
    with pytest.raises(HTTPError, match="redirect denied"):
        _HTTPSRedirectHandler().redirect_request(request, None, 302, "Found", {}, "https://other.example.org/path")
