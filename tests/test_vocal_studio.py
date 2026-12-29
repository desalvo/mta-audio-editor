"""IT/EN integration coverage without downloaded models."""

import io
import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient
from app import guide_singer as guide
from app.vocal_studio import Take, build_app, generate
from test_r210_studio_workflows import studio, wait  # noqa: F401


def settings(lang="it", voice="alba", **kw):
    return dict(
        backend="mta-guide", language=lang, guide_voice=voice, syllables=["la" if lang == "it" else "sing", "+"], **kw
    )


@pytest.mark.parametrize("lang", ["it", "en"])
def test_voice_profiles_frequency_rests(lang):
    data = []
    for voice in ["alba", "bruno"]:
        take = Take(
            settings=settings(lang, voice),
            notes=[dict(start_ms=100, duration_ms=200, pitch=57), dict(start_ms=400, duration_ms=550, pitch=57)],
        )
        wav, device = generate(take)
        assert device == "cpu"
        buf = io.BytesIO(wav)
        assert sf.info(buf).subtype == "PCM_24"
        buf.seek(0)
        pcm, rate = sf.read(buf)
        assert rate == 48000 and 0.01 < np.max(abs(pcm)) < 1
        assert not pcm[:4800].any() and not pcm[14400:19200].any()
        x = pcm[20400:44400]
        corr = np.array([np.dot(x[:-i], x[i:]) for i in range(190, 245)])
        assert abs(48000 / (190 + np.argmax(corr)) - 220) < 3
        data.append(pcm)
    assert np.mean(abs(data[0] - data[1])) > 0.005


def test_pronunciation_and_device(monkeypatch):
    import sys

    assert guide.phones("scia") == "ʃa" and guide.phones("gnò") == "ɲò"
    assert list(guide.pronounce(["sing", "+"], "en")) == ["siŋ", "i"]
    monkeypatch.setitem(sys.modules, "torch", None)
    assert guide.device_for("auto") is None
    with pytest.raises(ValueError, match="ROCm"):
        guide.device_for("rocm")
    for bad in [["+"], ["100"], ["<voice>"], ["q"]]:
        with pytest.raises(ValueError):
            list(guide.pronounce(bad))
    for bad in [dict(guide_device="cuda"), dict(phonemes=True), dict(expression={"gender": 0.7})]:
        with pytest.raises(ValueError):
            Take(settings=settings(**bad), notes=[{}])


def test_standalone_is_loopback_scoped_and_reads_midi():
    import mido

    client = TestClient(build_app("local", 8050), base_url="http://127.0.0.1:8050")
    assert client.get("/").status_code == 200
    assert client.get("/local/voices").status_code == 403
    client.headers.update({"X-MTA-Vocal": "local"})
    assert client.get("/local/voices", headers={"Origin": "https://example.org"}).status_code == 403
    assert client.get("/local/voices").status_code == 200
    assert client.get("/static/app.js").status_code == 404
    assert client.post("/local/midi", content=b"oops").status_code == 422
    smf = mido.MidiFile()
    track = smf.add_track()
    track.extend([mido.Message("note_on", note=57), mido.Message("note_off", note=57, time=480)])
    binary = io.BytesIO()
    smf.save(file=binary)
    parts = client.post("/local/midi", content=binary.getvalue()).json()
    assert parts[0]["notes"][0]["duration_ms"] == 500
    r = client.post("/local/render", json={"notes": [{}, dict(start_ms=500)], "settings": settings()})
    assert r.content[:4] == b"RIFF" and r.headers["X-MTA-Device"] == "cpu"


@pytest.mark.parametrize("language,voice", [("it", "bruno"), ("en", "alba")])
def test_integrated_voice_worker_and_reopen(studio, language, voice):  # noqa: F811
    from app import storage

    p, client = studio
    root = f"/api/projects/{p.id}/ai-studio"
    score = client.get(root + "/vocal-score?track_id=melody&start_ms=500&end_ms=1500").json()
    assert len(score["notes"]) == 2
    body = dict(
        operation="vocal-synthesis",
        track_ids=["melody"],
        settings=settings(language, voice),
        start_ms=500,
        end_ms=1500,
        vocal_pitches=[60, 61],
        vocal_revision="0" * 64,
    )

    def post():
        return client.post(root + "/jobs", headers={"X-MTA-Request": "1"}, json=body)

    assert post().status_code == 409
    body["vocal_revision"] = score["revision"]
    accepted = post()
    assert accepted.status_code == 200, accepted.text
    job = accepted.json()["job_id"]
    state = wait(studio, job)
    assert state["job"]["state"] == "completed" and state["imported"], state
    saved = storage.load_project(p.id)
    assert len(saved.tracks) == 3 and saved.tracks[0].midi_notes[1].pitch == 74
    generated = next(t for t in saved.tracks if t.kind == "audio")
    assert generated.music_generation["voice"] == voice
    assert generated.music_generation["settings"]["language"] == language
    assert next(t for t in saved.tracks[1:] if t.kind == "midi").midi_notes[0].pitch == 60
    assert client.get(root + "/jobs/" + job + "/vocal.wav").content[:4] == b"RIFF"


def test_nonpublishing_full_ci_guard():
    from pathlib import Path
    import yaml

    jobs = yaml.safe_load((Path(__file__).parents[1] / ".github/workflows/ci-cd.yml").read_text())["jobs"]
    for name in ("early-release", "publish"):
        assert "!contains(github.event.head_commit.message, '[no-publish]')" in jobs[name]["if"]


def test_ace_profiles_are_operator_only(monkeypatch):
    from app.ace_step_http_worker import dit_fields

    monkeypatch.delenv("MTA_ACE_STEP_DIT", raising=False)
    assert dit_fields() == {}
    for model, steps in [("xl-turbo", 8), ("xl-sft", 50), ("sft", 50), ("turbo", 8)]:
        name = "acestep-v15-" + model
        monkeypatch.setenv("MTA_ACE_STEP_DIT", name)
        assert dit_fields() == {"model": name, "inference_steps": str(steps)}
    monkeypatch.setenv("MTA_ACE_STEP_DIT", "../local")
    with pytest.raises(ValueError):
        dit_fields()


def test_optional_ipa_voice_profiles():
    pytest.importorskip("espeakng_loader")
    for lang, word in (("en", "sing"), ("it", "luce")):
        syllables = list(guide.pronounce([word, "+"], lang, "espeak"))
        assert len(syllables) == 2 and syllables[1] in guide.VOWELS
        wav, device = generate(Take(settings=settings(lang, pronunciation="espeak"), notes=[{}, dict(start_ms=500)]))
        assert device == "cpu" and len(wav) > 48000


def test_arranger_all_styles_and_choirs():
    import json
    from pathlib import Path
    import shutil
    import subprocess
    import mido
    from app.music_publication import parse_import

    node = shutil.which("node")
    if not node:
        pytest.skip("Node.js required for local arranger")
    raw = subprocess.check_output([node, str(Path(__file__).with_name("vocal_arranger.cjs"))], timeout=30)
    value = json.loads(raw)
    import base64

    midi = mido.MidiFile(file=io.BytesIO(base64.b64decode(value["midi"])))
    assert len(midi.tracks) == 10 and midi.type == 1
    assert any(m.type == "marker" for m in midi.tracks[0])
    assert any(m.type == "lyrics" for m in midi.tracks[1])
    payload = dict(publication_id="a" * 32, expected_revision="b" * 64, result={"parts": value["parts"]})
    assert len(parse_import(json.dumps(payload).encode())[2].parts) == 9


def test_regenerate_guard_and_style_change(studio):  # noqa: F811
    from app import storage
    from app.music_publication import revision

    p, client = studio

    def submit(pub, replace, style):
        saved = storage.load_project(p.id)
        parts = [
            dict(id=k, name=k + style, program=1, source_model="mta-arranger-1", notes=[dict(pitch=60, velocity=90)])
            for k in ("lead", "bass", "keys", "drums")
        ]
        body = dict(
            publication_id=pub * 32,
            expected_revision=revision(saved),
            result=dict(parts=parts),
            arrangement=dict(
                source="melody",
                start=0,
                end=3000,
                bpm=110,
                key="auto",
                style=style,
                choir="none",
                form="keep",
                lyrics=["la"],
                language="it",
                singer="diana",
                ensemble=["ugo", "bruno", "mira", "elisa", "aldo", "leo", "clara", "alba"],
                doubled=True,
                replace=replace * 32,
            ),
        )
        return client.post(f"/api/projects/{p.id}/midi/arrangement", headers={"X-MTA-Request": "1"}, json=body)

    first = submit("a", "", "funky")
    assert first.status_code == 200, first.text
    original = storage.load_project(p.id)
    ids = [t.id for t in original.tracks]
    assert len(ids) == 5
    original.tracks[2].volume_db = -4
    storage.save_project(original)
    update = submit("b", "a", "jazz")
    assert update.status_code == 200, update.text
    updated = storage.load_project(p.id)
    assert ids == [t.id for t in updated.tracks] and updated.tracks[2].volume_db == -4
    assert updated.tracks[1].music_generation["style"] == "jazz"
    assert updated.tracks[1].music_generation["singer"] == "diana"
    assert updated.tracks[1].music_generation["ensemble"][2] == "mira"
    assert updated.tracks[1].music_generation["doubled"]
    assert updated.tracks[0].midi_notes == original.tracks[0].midi_notes
    updated.tracks[2].midi_notes[0].pitch += 1
    storage.save_project(updated)
    assert submit("c", "b", "house").status_code == 409
    assert submit("d", "", "motown").status_code == 200
    assert len(storage.load_project(p.id).tracks) == 9
