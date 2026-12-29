"""Approved DSP package lifecycle, isolated audio worker and access checks."""

import io
import hashlib

import numpy as np
import pytest
import soundfile as sf
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import studio_extensions as plugins, studio_instruments as band, studio_performance
from app.vocal_studio import build_app


def test_dynamic_plugins(tmp_path, monkeypatch):
    monkeypatch.setenv("MTA_DATA_DIR", str(tmp_path))
    c = TestClient(build_app("session", 8050), base_url="http://127.0.0.1:8050", headers={"X-MTA-Vocal": "session"})
    url = "/local/performance"
    digests = set()
    for name in plugins.CATALOG:
        route = f"{url}/plugins/{name}"
        payload = dict(engine="plugin", plugin=name, program=0, parts=[dict(notes=[dict(pitch=60, duration_ms=270)])])
        assert c.get(route, headers={"X-MTA-Vocal": "bad"}).status_code == 403
        assert c.post(route + "/import").status_code == 422
        assert c.post(route + "/import", content=b"x" * 32769).status_code == 413
        raw = c.get(route).content
        assert c.post(route + "/import", content=raw + b"x").status_code == 422
        assert c.post(route + "/install").status_code == 200
        assert c.post(url + "/render", json=payload).status_code == 200
        assert c.post(route + "/remove").status_code == 200
        assert c.post(url + "/render", json=payload).status_code == 422
        assert c.post(route + "/import", content=raw).status_code == 200
        for program in range(4):
            payload["program"] = program
            data = band.bounce(band.Render(**payload), standalone=True)
            samples, rate = sf.read(io.BytesIO(data))
            assert (
                rate == 48000
                and samples.shape[1] == 2
                and np.isfinite(samples).all()
                and np.max(np.abs(samples)) > 0.001
            )
            digests.add(hashlib.sha256(data).digest())
        path = plugins.target(name, True)
        path.write_bytes(raw + b"x")
        with pytest.raises(ValueError):
            band.bounce(band.Render(**payload), standalone=True)
        assert any(p["state"] == "invalid" for p in c.get(url).json()["plugins"])
        assert c.post(route + "/remove").status_code == 200
        assert not path.exists()
    assert len(digests) == 8


def test_plugin_authority(tmp_path, monkeypatch):
    monkeypatch.setenv("MTA_DATA_DIR", str(tmp_path))
    app = FastAPI()
    user = {"role": "user"}
    studio_performance.register(app, lambda request: user)
    c = TestClient(app, headers={"X-MTA-Request": "1"})
    route = "/api/vocal-performance/plugins/tines/install"
    assert c.post(route).status_code == 403
    user["role"] = "admin"
    assert c.post(route, headers={"X-MTA-Request": "0"}).status_code == 403
    assert c.post(route.replace("tines", "unknown")).status_code == 404
    assert c.post(route).status_code == 200
    user["role"] = "user"
    assert c.post(route.replace("install", "remove")).status_code == 403
    assert plugins.verified("tines", False)["id"] == "tines"
    monkeypatch.setattr(studio_performance, "current_regime", lambda: studio_performance.Regime.COMMERCIAL)
    user["role"] = "admin"
    assert c.post(route).status_code == 403
