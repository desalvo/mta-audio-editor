"""Private performance synthesis, with optional tests for locally installed weights."""

import hashlib
import io
import os

from fastapi import FastAPI
from fastapi.testclient import TestClient
import numpy as np
import pytest
import soundfile as sf

from app import studio_instruments as band, studio_performance as api, tone_clone
from app.vocal_studio import Take, build_app, generate, sustained_frequency
from app.voice_profiles import VOICES


def client():
    return TestClient(build_app("session", 8050), base_url="http://127.0.0.1:8050", headers={"X-MTA-Vocal": "session"})


def voice(singer, pitch, language="it", count=1):
    take = Take(
        notes=[dict(start_ms=i * 500, duration_ms=460, pitch=pitch) for i in range(count)],
        settings=dict(
            language=language,
            guide_voice=singer,
            backend="mta-guide",
            guide_device="cpu",
            syllables=("la ne vo le mi so lu ce".split() if language == "it" else ["sing"] * 8)[:count],
        ),
    )
    return generate(take)[0]


def check(data, channels):
    with sf.SoundFile(io.BytesIO(data)) as f:
        assert (f.channels, f.samplerate, f.subtype) == (channels, 48000, "PCM_24")
        x = f.read()
        assert np.isfinite(x).all() and 0.00001 < np.max(np.abs(x)) < 1
        return x


@pytest.mark.parametrize("language", ["it", "en"])
def test_singers(language):
    assert len(VOICES) == 17
    takes = [check(voice(k, 60, language), 1) for k in VOICES]
    assert len({hashlib.sha256(t.tobytes()).hexdigest() for t in takes}) == 17
    with pytest.raises(ValueError):
        voice("no-voice", 60, language)


@pytest.mark.parametrize("engine,total", [("mta", 36), ("gm", 128)])
def test_every_instrument(engine, total):
    if engine == "gm" and not os.getenv("MTA_TEST_GM"):
        pytest.skip("Set MTA_TEST_GM=1 with a verified local FluidR3 soundfont")
    assert sum(map(len, band.catalog()[engine].values())) == total
    outputs = set()
    for program in range(total):
        pitch = 40 if engine == "gm" and program == 43 else 60
        data = band.bounce(
            band.Render(engine=engine, program=program, parts=[dict(notes=[dict(pitch=pitch, duration_ms=400)])])
        )
        check(data, 2)
        outputs.add(hashlib.sha256(data).hexdigest())
    assert len(outputs) == total


def test_catalog_and_routes(monkeypatch):
    c = client()
    url = "/local/performance"
    assert c.get(url, headers={"X-MTA-Vocal": "bad"}).status_code == 403
    result = c.get(url).json()
    assert len(result["singers"]) == 17 and result["use"] == "private-noncommercial"
    assert c.post(url + "/clone").status_code == 403
    assert c.post(url + "/clone", headers={"X-Voice-Consent": "yes", "X-Reference-Bytes": "-1"}).status_code == 422
    assert c.post(url + "/render", json=dict(engine="mta", program=36, parts=[dict(notes=[{}])])).status_code == 422
    sample = c.post(
        url + "/render", json=dict(engine="mta", program=4, articulation="staccato", parts=[dict(notes=[{}])])
    )
    assert sample.status_code == 200 and sample.headers["cache-control"] == "no-store"
    check(sample.content, 2)
    monkeypatch.setattr(api, "current_regime", lambda: api.Regime.COMMERCIAL)
    assert c.get(url).status_code == 403
    assert c.post(url + "/render").status_code == 403


def test_integrated_privacy(monkeypatch):
    app = FastAPI()
    api.register(app, lambda r: {"role": "admin"})
    monkeypatch.setenv("MTA_NATIVE_SINGLE_USER", "true")
    c = TestClient(app)
    assert c.get("/api/vocal-performance").status_code == 403
    c.headers["x-mta-request"] = "1"
    assert not c.get("/api/vocal-performance").json()["local"]
    assert c.post("/api/vocal-performance/clone").status_code == 404


def test_eight_distinct_choir_parts():
    parts = [dict(singer=k, syllables=["la"], notes=[dict(pitch=60)]) for k in list(VOICES)[:8]]
    choir = band.Render(engine="choir", parts=parts)
    pcm = check(band.bounce(choir), 2)
    assert np.std(pcm[:, 0] - pcm[:, 1]) > 1e-4
    with pytest.raises(ValueError):
        band.Render(engine="choir", parts=parts + parts[:1])
    with pytest.raises(ValueError):
        band.bounce(band.Render(engine="choir", parts=[dict(singer="ugo", notes=[{}])]))


def test_refuse_tamper_and_silence(tmp_path):
    source = tmp_path / "model"
    (source / "openvoice").mkdir(parents=True)
    (source / "openvoice/__init__.py").write_bytes(b"tamper")
    with pytest.raises(ValueError, match="integrity"):
        tone_clone.verified_copy(source, tmp_path)
    pytest.importorskip("scipy")
    path = tmp_path / "silent.wav"
    sf.write(path, np.zeros(48000 * 4), 48000)
    with pytest.raises(ValueError, match="silent"):
        tone_clone.read_audio(path, True)


@pytest.mark.skipif(not os.getenv("MTA_TEST_OPENVOICE"), reason="Requires verified OpenVoice V2 installation")
def test_local_clone_real():
    c = client()
    url = "/local/performance"
    assert c.get(url).json()["clone"]
    src, ref = voice("bruno", 54, count=8), voice("alba", 62, count=8)

    def transfer(reference):
        headers = {"X-Voice-Consent": "yes", "X-Reference-Bytes": str(len(reference))}
        response = c.post(url + "/clone", headers=headers, content=reference + src)
        assert response.status_code == 200
        return check(response.content, 1)

    original = check(src, 1)
    converted = transfer(ref)
    control = transfer(src)
    assert abs(len(converted) - len(original)) <= 3
    assert abs(sustained_frequency(converted) - sustained_frequency(original)) < 4
    assert np.std(converted - control) > 0.0005
    assert np.std(converted[: len(original)] - original) > 0.0005


def test_model_revocation_blocks_transfer(monkeypatch):
    def disabled(_):
        raise api.LicenseDenied("revoked")

    monkeypatch.setattr(api, "evaluate_model", disabled)
    c = client()
    assert not c.get("/local/performance").json()["clone"]
    assert c.post("/local/performance/clone", headers={"X-Voice-Consent": "yes"}).status_code == 403


def test_private_flash_only(monkeypatch):
    from app import service_regime, flash_local

    monkeypatch.setenv("MTA_FLASH_LOCAL", "noncommercial-reviewed")
    monkeypatch.setattr(service_regime, "current_regime", lambda: api.Regime.COMMERCIAL)
    assert flash_local.config() is None


def test_source_pitch_envelope_transfer():
    rate = tone_clone.RATE
    t = np.arange(rate * 4, dtype=np.float32) / rate

    def excitation(f):
        return np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)

    src, raw = excitation(185), excitation(294)
    fixed = tone_clone.retain_pitch(src, raw)
    assert len(fixed) == len(src) and np.isfinite(fixed).all()
    assert abs(sustained_frequency(fixed, rate) - 185) < 2
    assert np.std(fixed - src) > 0.001
