"""Sample-clock and Web MIDI regressions for notes restored at a clip cut."""
import json
from pathlib import Path
import subprocess

import pytest

from app.midi import Clock, chase, events
from app.models import Clip, MidiControl, MidiNote, Track


def cropped(channel=0, release=300):
    return Track(
        id="trim", name="trim", kind="midi", filename="test.mid", duration_ms=1400,
        clips=[Clip(id="crop", source_start_ms=500, source_end_ms=1300)],
        midi_notes=[MidiNote(channel=channel, pitch=64, start_ms=100, duration_ms=release - 100)],
        midi_controls=[
            MidiControl(time_ms=50, data=[0xB0 | channel, 64, 127]),
            MidiControl(time_ms=800, data=[0xB0 | channel, 64, 0]),
        ],
    )


def web_events(track):
    command = """const m = require('./app/static/midi_rules.js');
    const e = m.events(JSON.parse(process.argv[1]));
    console.log(JSON.stringify({events:e,seek:m.chase(e,400)}));"""
    raw = subprocess.check_output(["node", "-e", command, track.model_dump_json()],
                                  cwd=Path(__file__).resolve().parents[1], text=True)
    data = json.loads(raw)
    assert all(set(event) == {"at", "data"} for event in data["events"])
    assert [(e["at"], e["data"]) for e in data["events"]] == events(track)
    return data["seek"]


@pytest.mark.parametrize("release", [300, 500])
@pytest.mark.parametrize("channel", [0, 9, 15])
@pytest.mark.parametrize("rate", [44100, 48000, 96000])
def test_restore_and_release_at_or_before_cut(rate, channel, release):
    track = cropped(channel, release)
    down = [0xB0 | channel, 64, 127]
    up = [0xB0 | channel, 64, 0]
    restore = [down, [0x90 | channel, 64, 100], [0x80 | channel, 64, 0]]
    clock = Clock(track, rate)
    assert clock.read(rate * 3 // 10) == [(bytes(msg), 0.0) for msg in restore]
    assert clock.read(1) == [(bytes(up), 0.0)]
    assert chase(events(track), 400) == [up]
    assert Clock(track, rate, rate * 4 // 10).read(1) == [(bytes(up), 0.0)]


@pytest.mark.parametrize("release", [300, 500])
def test_web_pedal_release_does_not_leave_held_note(release):
    track = cropped(9, release)
    assert web_events(track) == [[0xB9, 64, 0]]


def test_preceding_clip_releases_before_next_restore_even_if_list_reversed():
    track = cropped()
    track.clips[0].timeline_start_ms = 200
    track.clips.append(Clip(id="early", source_end_ms=200))
    assert [msg for at, msg in events(track) if at == 200] == [
        [176, 64, 0], [176, 123, 0], [176, 64, 127], [144, 64, 100], [128, 64, 0],
    ]
    assert [144, 64, 100] in web_events(track)


def test_same_pitch_source_retrigger_still_sends_note_off_first():
    track = cropped()
    track.midi_controls = []
    track.midi_notes = [
        MidiNote(start_ms=500, pitch=64, duration_ms=200, velocity=77),
        MidiNote(start_ms=100, pitch=64, duration_ms=400, velocity=44),
    ]
    assert [msg for at, msg in events(track, timeline=False) if at == 500] == [
        [128, 64, 0], [144, 64, 77],
    ]
    assert chase(events(track), 100) == [[144, 64, 77]]
    track.clips[0].source_start_ms = 550
    assert [msg for at, msg in events(track) if at == 0] == [[144, 64, 77]]
    web_events(track)


@pytest.mark.parametrize("command", [120, 123])
def test_bank_program_order_and_one_shot_panic_on_seek(command):
    track = cropped()
    track.midi_controls = [
        MidiControl(time_ms=5, data=[176, 10, 59]),
        MidiControl(time_ms=10, data=[192, 8]),
        MidiControl(time_ms=20, data=[176, 32, 1]),
        MidiControl(time_ms=30, data=[176, 0, 2]),
        MidiControl(time_ms=250, data=[176, command, 0]),
    ]
    track.midi_notes = [
        MidiNote(start_ms=100, pitch=64, duration_ms=1100),
        MidiNote(start_ms=300, pitch=67, duration_ms=900),
    ]
    expected = [[176, 0, 2], [176, 32, 1], [192, 8], [176, 10, 59], [144, 67, 100]]
    assert (250, [176, command, 0]) in events(track, timeline=False)
    assert [msg for at, msg in events(track) if at == 0] == expected
    assert chase(events(track), 400) == web_events(track) == expected
    track.clips[0].source_start_ms = 0
    assert (250, [176, command, 0]) in events(track)
    assert chase(events(track), 400) == web_events(track) == expected
