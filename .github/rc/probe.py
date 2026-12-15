"""Authenticated HTTP checks for disposable MTA deployments only."""
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import secrets
import sys
import time
from urllib.parse import urlencode
import wave

port = int(os.environ["PORT"])
state = Path(os.environ["RUNNER_TEMP"]) / "mta-project.json"


def request(path, method="GET", body=None, cookie="", token="", expected=(200,), form=False):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
    headers = {"Host": "mta.example.test", "X-MTA-Request": "1"}
    if cookie:
        headers["Cookie"] = cookie
    if token:
        headers["Authorization"] = "Bearer " + token
    if body is not None:
        headers["Content-Type"] = "application/x-www-form-urlencoded" if form else "application/json"
        body = urlencode(body) if form else json.dumps(body)
    try:
        conn.request(method, path, body=body, headers=headers)
        response = conn.getresponse()
        data = response.read()
        if response.status not in expected:
            raise RuntimeError(f"{method} {path} unexpected HTTP {response.status}")
        if form:
            return response.getheader("Set-Cookie", "").split(";", 1)[0]
        if path.endswith(".wav"):
            return data
        return json.loads(data) if response.status == 200 else response.status
    finally:
        conn.close()


def probe(stage):
    for attempt in range(90):
        try:
            if request("/api/health")["status"] == "ok":
                break
        except (OSError, RuntimeError, http.client.HTTPException):
            pass
        time.sleep(2)
    else:
        raise TimeoutError("health check failed")
    request("/api/projects", expected=(401, 403))
    cookie = request("/login", "POST", {"identifier": "admin", "password": os.environ["MTA_ADMIN_PASSWORD"]},
                     form=True, expected=(303,))
    assert cookie.startswith("mta_session=")
    account = request("/api/session", cookie=cookie)
    assert account["role"] == "admin" and account["native_single_user"] is False
    if stage == "create":
        title = "RC-" + secrets.token_hex(8)
        pid = request("/api/projects?target=DAW&title=" + title, "POST", cookie=cookie)["id"]
        request(f"/api/projects/{pid}/metronome-insert", "POST",
                {"start_ms": 0, "pre_roll_bars": 1, "sound": "cowbell"}, cookie)
    else:
        original = json.loads(state.read_text())
        pid = original["id"]
        title = original["title"]
    project = request(f"/api/projects/{pid}", cookie=cookie)
    assert project["title"] == title and project["metronome_sound"] == "cowbell"
    track, = [t for t in project["tracks"] if t["type"] == "click"]
    url = f"/api/projects/{pid}/audio/" + track["filename"]
    request(url, expected=(401, 403))
    audio = request(url, cookie=cookie)
    with wave.open(io.BytesIO(audio), "rb") as wav:
        assert wav.getnchannels() == 1 and wav.getframerate() == 44100
        assert wav.getnframes() >= 44100 and any(wav.readframes(wav.getnframes()))
    result = dict(id=pid, title=title, owner=account["id"], track=track["id"],
                  audio_sha256=hashlib.sha256(audio).hexdigest())
    if stage == "create":
        state.write_text(json.dumps(result))
    else:
        assert result == original
    print(stage, "project and non-silent mono audio verified", result["audio_sha256"], flush=True)
    if stage == "recover":
        path = "/api/admin/pull-workers"
        node = request(path, "POST", {"name": "rc-node", "kinds": ["whisper"]}, cookie)
        secret = node["credential"]
        assert secret not in json.dumps(request(path, cookie=cookie))
        request(path, token=secret, expected=(401, 403))
        request("/api/projects/" + pid, token=secret, expected=(401, 403))
        claim = "/api/pull-worker/claim"
        body = {"instance": secrets.token_hex(16)}
        assert request(claim, "POST", body, token=secret) == {"task": None}
        request(path + "/" + node["node_id"], "DELETE", cookie=cookie)
        request(claim, "POST", body, token=secret, expected=(401, 403))
        print("worker claim, isolation and revocation verified")


if __name__ == "__main__":
    if not __debug__ or sys.argv[1] not in ("create", "recover"):
        raise SystemExit(2)
    probe(sys.argv[1])
