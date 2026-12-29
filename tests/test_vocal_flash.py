"""Private local Flash adapter. Tests use synthetic fixtures and never fetch weights."""

import io
import os
import sys
import wave
from pathlib import Path
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app import flash_local
from app.vocal_studio import build_app


@pytest.fixture
def local():
    return TestClient(build_app("session", 7654), base_url="http://127.0.0.1:7654", headers={"X-MTA-Vocal": "session"})


def body(**update):
    return {
        "caption": "Electric piano",
        "language": "it",
        "seed": 12,
        "duration": 24,
        "instrumental": True,
        "accepted": True,
        **update,
    }


def test_default_denial_and_wrong_provider(monkeypatch, local):
    monkeypatch.delenv("MTA_FLASH_LOCAL", raising=False)
    assert local.get("/local/flash").json()["configured"] is False
    assert local.post("/local/flash", json=body()).status_code == 403
    monkeypatch.setenv("MTA_FLASH_LOCAL", "noncommercial-reviewed")
    monkeypatch.setenv("MTA_FLASH_BACKEND", "acemusic-api")
    assert flash_local.config() is None
    assert local.get("/local/flash", headers={"X-MTA-Vocal": "wrong"}).status_code == 403


def test_native_restrictions(monkeypatch):
    app = FastAPI()
    flash_local.register(app, lambda r: {"role": "admin"})
    client = TestClient(app, client=("127.0.0.1", 1234))
    url = "/api/native/vocal-flash"
    monkeypatch.delenv("MTA_NATIVE_SINGLE_USER", raising=False)
    assert client.get(url).status_code == 404
    monkeypatch.setenv("MTA_NATIVE_SINGLE_USER", "true")
    assert client.get(url).status_code == 403
    assert client.get(url, headers={"X-MTA-Request": "1"}).status_code == 200
    assert TestClient(app, client=("192.0.2.1", 1234)).get(url, headers={"X-MTA-Request": "1"}).status_code == 404


@pytest.mark.parametrize(
    "changes",
    [
        {"seed": -1},
        {"accepted": False},
        {"accepted": None},
        {"model": "acemusic-api"},
        {"instrumental": False},
        {"duration": 601},
        {"score": "invalid"},
        {"language": "xx"},
        {"caption": " " * 10},
    ],
)
def test_preflight(monkeypatch, local, changes):
    monkeypatch.setattr(flash_local, "config", lambda: True)
    assert local.post("/local/flash", json=body(**changes)).status_code == 422


@pytest.mark.skipif(os.name != "posix", reason="POSIX-only Flash worker")
def test_local_runtime_and_consent(tmp_path, monkeypatch, local):
    for name in ("lm", "dit", "decoder"):
        d = tmp_path / name
        d.mkdir()
        (d / "config.json").write_text("{}")
        (d / ("model.safetensors" if name == "lm" else "weights.safetensors")).touch()
    for name, value in dict(
        LOCAL="noncommercial-reviewed", PYTHON=sys.executable, MODELS=str(tmp_path), BACKEND="cpu"
    ).items():
        monkeypatch.setenv("MTA_FLASH_" + name, value)
    monkeypatch.setenv("ACE_API_KEY", "excluded")
    assert local.get("/local/flash").json() == {"configured": True, "backend": "cpu"}
    # A fixture replaces only the external model runtime, keeping process isolation and WAV checks.
    monkeypatch.setattr(flash_local, "__file__", str(tmp_path / "flash_local.py"))
    (tmp_path / "flash_worker.py").write_text("""import json,os,sys,wave
assert sys.flags.isolated and os.environ['HF_HUB_OFFLINE']=='1'
assert 'ACE_API_KEY' not in os.environ
job=json.load(sys.stdin)
assert job['language']=='en' and job['score_chords']==False and 'model' not in job
assert job['lyrics']=='la' and sys.argv[2]=='cpu'
with wave.open('song.wav','wb') as f:
 f.setparams((2,2,48000,48000,'NONE','NONE'))
 f.writeframes(bytes(48000*4))
""")
    response = local.post("/local/flash", json=body(instrumental=False, lyrics="la", language="en", chords=False))
    assert response.status_code == 200
    with wave.open(io.BytesIO(response.content)) as stream:
        assert stream.getframerate() == 48000 and stream.getnchannels() == 2
    assert not (tmp_path / "song.wav").exists()


def test_upstream_contract_if_installed(tmp_path):
    pytest.importorskip("acemusic")
    from app.flash_worker import plan

    for part in ["dit", "decoder", "lm", "lm-mlx-4bit", "drafter"]:
        (tmp_path / part).mkdir()
        (tmp_path / part / "config.json").write_text("{}")
    for lang in ["it", "en"]:
        for device in ["cpu", "rocm", "mlx"]:
            for instrumental in (True, False):
                for abc in ("", "X:1\nM:4/4\nL:1/32\nQ:1/4=100\nK:C\nV: Vocal\n=C32|"):
                    values = flash_local.Song(
                        **body(language=lang, lyrics="la", instrumental=instrumental, score=abc)
                    ).options()
                    commands, options = plan(Path(tmp_path), device, values)
                    assert "acemusic-api" not in repr(commands) and commands["audio"] and commands["lm"]
                    if abc:
                        assert "|" in options["score"]
