"""Exercise the installed desktop code on an isolated, one-use synthetic score."""

import hashlib
import http.client
import json
import os
from pathlib import Path
import platform
import sys


def require(condition, label):
    if not condition:
        raise RuntimeError(f"Native NC acceptance failed at {label}")


def run(port):
    from app import ai_remote_client as client, model_license_policy as policy
    from app.service_regime import Regime, current_regime
    from app.vocal_studio import Take, generate

    root = Path(os.environ["MTA_NATIVE_DATA_DIR"])
    require(root.is_absolute() and root.resolve() == Path(os.environ["MTA_DATA_DIR"]), "isolated root")
    require(current_regime() == Regime.NON_COMMERCIAL and not policy.commercial_service_enabled(), "NC mode")
    checks = []
    for path, status in (("/api/session", 200), ("/api/admin/users", 404)):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=20)
        try:
            conn.request("GET", path, headers={"X-MTA-Request": "1"})
            response = conn.getresponse()
            body = response.read()
            require(response.status == status, path)
            if status == 200:
                session = json.loads(body)
                require(session["native_single_user"] and session["username"] == "local", "native session")
        finally:
            conn.close()
    checks.append("native-session")
    endpoint = "https://127.0.0.1:" + str(int(os.environ["MTA_NC_PORT"]))
    token = os.environ.pop("MTA_NC_TOKEN")
    notes = [{"pitch": 60, "start_ms": 0, "duration_ms": 420, "velocity": 88}]
    settings = dict(backend="mta-guide", guide_voice="bruno", guide_device="cpu", language="it", syllables=["la"])
    options = dict(settings=settings)
    kind = "vocal-synthesis"
    decision = policy.evaluate(kind, options)
    require(not decision.billable and decision.mode == "free_only", "local admission")
    with policy.admission(decision):
        audio, device = generate(Take(notes=notes, settings=settings))
        require(device == "cpu" and audio.startswith(b"RIFF") and len(audio) > 16000, "local rendering")
    checks.append("local-free-synthesis")
    settings["guide_voice"] = "alba"
    score = json.dumps({"music": {"parts": [{"id": "lead", "name": "NC", "notes": notes}]}}).encode()

    def submit(key, request=options):
        return client.infer_audio(
            endpoint,
            key,
            kind,
            score,
            request,
            source_format="score",
            timeout_seconds=30,
            recover_on_failure=False,
            require_attestation=True,
        )

    require(not policy.authorize_remote_execution(kind, options).billable, "remote admission")
    payload, mime, _ = submit(token)
    require(mime == "audio/wav" and len(payload) > 16000 and payload != audio, "remote rendering")
    checks.append("remote-free-synthesis")
    for test, key in (("bad-token", token + "x"), ("bad-digest", token), ("unavailable", token)):
        try:
            submit(key)
        except client.RemoteAIError as error:
            if test == "bad-digest":
                require("integrity" in str(error), "digest enforcement")
            checks.append(test)
        else:
            raise RuntimeError("Unexpected local fallback or success")
    # Use an unreviewed backend in the real client. The peer must observe no request.
    for category, invoke in (("local", policy.evaluate), ("remote", policy.authorize_remote_execution)):
        try:
            invoke("vocal-synthesis", {"settings": {"backend": "neural-external"}})
        except policy.LicenseDenied:
            checks.append(category + "-denied")
        else:
            raise RuntimeError("Opaque adapter was admitted")
    outcome = {
        "checks": checks,
        "platform": sys.platform,
        "arch": platform.machine(),
        "os": platform.platform(),
        "frozen": bool(getattr(sys, "frozen", False)),
        "executable": hashlib.sha256(Path(sys.executable).read_bytes()).hexdigest(),
        "remote_pcm": hashlib.sha256(payload).hexdigest(),
        "local_pcm": hashlib.sha256(audio).hexdigest(),
    }
    with (root / "nc-result.json").open("x", encoding="utf-8") as file:
        json.dump(outcome, file)
    return 0
