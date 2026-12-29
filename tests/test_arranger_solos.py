"""Shared worker, server and local MIDI contracts for instrumental sections."""

import io
import json
from pathlib import Path
import shutil
import subprocess

from fastapi.testclient import TestClient
import mido
import pytest
from pydantic import ValidationError

from app.arrangement import Section, SOLO_PROGRAMS
from app.vocal_studio import build_app


def test_solo_worker_and_instrument_map():
    node = shutil.which("node")
    if not node:
        pytest.skip("Node required for worker")
    out = subprocess.check_output([node, Path(__file__).with_name("arranger_solos.cjs")], timeout=55)
    data = json.loads(out)
    assert set(data["programs"]) == SOLO_PROGRAMS
    assert data["generated"] == 33 * 56


def test_blocks_validate_melodies_manual_chords_and_fills():
    spec = dict(program=66, mode="auto", variation=1)
    view = dict(kind="verse", units=2, energy=75, lead=True, choir=True, duet="answer", solo=spec)
    take = [[60, 0, 100, 91]]
    assert Section(**view, guide=take).guide == take
    assert Section(**view, chords="Bbmaj7 | F#m7b5").chords
    base = dict(view, kind="solo", lead=False, choir=False, duet="off")
    guided = dict(spec, mode="guide")
    assert Section(**dict(base, solo=guided, guide=take))
    assert Section(**dict(base, solo=None))
    for block in (
        dict(base, lead=True),
        dict(base, solo=guided),
        dict(base, solo=dict(spec, program=122)),
        dict(base, solo=dict(spec, variation=33)),
        dict(base, chords="A B D"),
        dict(base, chords="C | X7"),
        dict(base, guide=take * 2),
        dict(view, solo=guided, guide=take),
        dict(view, lead=False, guide=take),
    ):
        with pytest.raises(ValidationError):
            Section(**block)


def test_local_section_midi_rejects_polyphony_and_requires_session():
    with TestClient(build_app("session", 8050), base_url="http://127.0.0.1:8050") as c:
        url = "/local/performance/section-midi"
        assert c.post(url, content=b"").status_code in (401, 403)
        c.headers.update({"X-MTA-Vocal": "session"})
        assert c.post(url, content=b"").status_code == 422
        assert c.post(url, content=bytes(8 * 1024**2 + 1)).status_code == 413
        for pitches in ([64], [64, 69]):
            data = io.BytesIO()
            midi = mido.MidiFile()
            track = midi.add_track()
            for pitch in pitches:
                track.append(mido.Message("note_on", note=pitch))
            for pitch in pitches:
                track.append(mido.Message("note_off", note=pitch, time=240))
            midi.save(file=data)
            res = c.post(url, content=data.getvalue())
            if len(pitches) == 1:
                assert res.status_code == 200 and res.json()[0]["pitch"] == 64
            else:
                assert res.status_code == 422
