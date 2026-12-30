"""Offline Linux acceptance. Run with a dedicated application venv and -B.

Only the disposable lab copy is enrolled. Never write into a real installation.
"""
import hashlib
import io
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import wave
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def fixtures():
    score = {"music": {"parts": [{"id": "test", "name": "F4", "notes": [
        {"pitch": 69, "velocity": 88, "start_ms": 0, "duration_ms": 420}]}]}}
    buf = io.BytesIO()
    with wave.open(buf, "wb") as stream:
        stream.setparams((2, 2, 44100, 0, "NONE", "NONE"))
        stream.writeframes((b"\x00\x10\x00\x08" + bytes(396)) * 220)
    return json.dumps(score).encode(), buf.getvalue()


def exercise(tmp):
    from app import ai_execution_policy, ai_worker_artifacts, ai_worker_registry
    from app import model_license_policy, rc_execution, rc_peer

    score, wav = fixtures()
    observations = {}
    for kind, plan in rc_peer.PLANS.items():
        if kind == "vocal-synthesis":
            plan = {"settings": {"backend": "mta-guide", "language": "it", "guide_device": "cpu", "syllables": ["la"]}}
        directory = tmp / kind
        directory.mkdir()
        is_score = kind.startswith("vocal-")
        source = directory / ("score.json" if is_score else "source.wav")
        source.write_bytes(score if is_score else wav)
        request = directory / "request.json"
        request.write_text(json.dumps({**plan, "kind": kind, "source_score" if is_score else "source_audio": str(source)}))
        decision = model_license_policy.evaluate(kind, plan)
        worker = ai_worker_registry.resolve_worker(kind)
        launch, stamp = rc_execution.command(kind, worker, ai_worker_registry.worker_python(kind))
        env = ai_execution_policy.isolated_env({**os.environ, **ai_execution_policy.admitted_env(kind, decision)})
        args = [*launch, "--request", str(request), "--output", str(directory / "preview.wav")]
        subprocess.run(args, cwd=directory, env=env, check=True, timeout=120)
        rc_execution.finish(directory, kind, stamp)
        payload, mime = ai_worker_artifacts.package_artifacts(directory)
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            members = sorted(archive.namelist())
            if mime != "application/zip" or "manifest.json" not in members or len(members) < 2:
                raise RuntimeError("Missing sealed artifacts")
            observations[kind] = {"members": members, "manifest": hashlib.sha256(archive.read("manifest.json")).hexdigest()}
        request.write_bytes(b"{}")
        try:
            rc_execution.finish(directory, kind, stamp)
        except ValueError:
            continue
        raise RuntimeError("Replaced request accepted")
    return observations


def https(tmp, stamp):
    from fastapi import FastAPI
    import uvicorn
    from app import auth, ai_billing_routes, ai_access, ai_remote_client as client

    auth.init_auth_db()
    with auth.db() as con:
        uid = con.execute("INSERT INTO users(username,email,password_hash,active,role,created_at,updated_at) "
                          "VALUES('private','private@example.org','!',1,'user',1,1)").lastrowid
    token = ai_access.issue(uid, "F4")["token"]
    key, cert = tmp / "key.pem", tmp / "cert.pem"
    subprocess.run(["openssl", "req", "-x509", "-nodes", "-newkey", "rsa:2048", "-days", "1",
                    "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
                    "-keyout", str(key), "-out", str(cert)], check=True, stderr=subprocess.PIPE)
    app = FastAPI()
    app.include_router(ai_billing_routes.router)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = f"https://127.0.0.1:{sock.getsockname()[1]}"
        credential = tmp / "peer.json"
        credential.write_text(json.dumps({"origin": url, "runtime": stamp, "key": secrets.token_hex(32)}))
        credential.chmod(0o600)
        os.environ.update(MTA_RC_PEER_FILE=str(credential), SSL_CERT_FILE=str(cert), NO_PROXY="127.0.0.1")
        server = uvicorn.Server(uvicorn.Config(app, ssl_keyfile=str(key), ssl_certfile=str(cert), access_log=False,
                                               log_level="error", lifespan="off"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(250):
                if server.started:
                    break
                time.sleep(0.02)
            request = secrets.token_hex(16)
            try:
                value = client.infer_audio(url, token, "vocal-harmony", fixtures()[0], {}, source_format="score",
                                           request_id=request, timeout_seconds=90, recover_on_failure=False)
            except client.RemoteAIError as exc:
                if hasattr(exc.__cause__, "read"):
                    print(exc.__cause__.read(500), file=sys.stderr)
                raise
            replay = client.recover_after_lost_response(url, token, request)
            if value != replay or value[1] != "application/zip":
                raise RuntimeError("Different replay")
            with auth.db() as con:
                if con.execute("SELECT COUNT(*) FROM ai_compute_jobs").fetchone()[0] != 1:
                    raise RuntimeError("Expected exactly one execution")
            return dict(identical_replay=True, ledger_rows=1, output=hashlib.sha256(value[0]).hexdigest())
        finally:
            server.should_exit = True
            thread.join(10)


def run(tmp):
    if not sys.flags.dont_write_bytecode or not sys.platform.startswith("linux") or sys.prefix == sys.base_prefix:
        raise RuntimeError("Use the dedicated application venv and -B on Linux")
    for key in list(os.environ):
        if key.startswith("MTA_"):
            del os.environ[key]
    os.environ.update(MTA_RC_PROFILE="private", MTA_DATA_DIR=str(tmp / "data"), MTA_AI_JOB_STATE_DIR=str(tmp / "jobs"),
                      MTA_AI_WORKER_ENABLED="true", MTA_AI_UNIFIED_WORKERS_ENABLED="true", PYTHONDONTWRITEBYTECODE="1")
    shutil.copytree(ROOT / "app", tmp / "app", ignore=shutil.ignore_patterns("__pycache__"))
    sys.path.insert(0, str(tmp))
    from app import rc_execution

    measurement = rc_execution.measure()
    if rc_execution.ROOT != tmp or rc_execution.SEAL.exists():
        raise RuntimeError("Disposable installation required")
    rc_execution.SEAL.write_bytes(rc_execution.canonical(measurement))
    stamp = rc_execution.identity(measurement)
    results = exercise(tmp)
    replay = https(tmp, stamp)
    (tmp / "app" / "guide_singer.py").write_text("# substituted adapter")
    try:
        rc_execution.installed("vocal-harmony")
    except ValueError:
        return {"runtime": stamp, "packages": measurement["packages"], "interpreter": measurement["binary"],
                "ffmpeg": measurement["ffmpeg"][1], "app": measurement["app"], "substitution_denied": True,
                "adapters": results, "https": replay}
    raise RuntimeError("Substituted code accepted")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        print(json.dumps(run(Path(folder).resolve()), indent=2))
