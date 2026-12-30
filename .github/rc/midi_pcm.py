"""Offline MIDI cut/seek versus native PCM. No device, instrument or listening claim.

From the repository root run python scripts/build_audio_core.py, then set
MTA_AUDIO_CORE_PATH to the printed binary and run python .github/rc/midi_pcm.py.
Only synthetic gates are generated in memory. Nothing is sent to a device.
"""
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from app.cpp_audio import runtime  # noqa: E402
from app.cpp_timeline import Timeline  # noqa: E402
from app.midi import Clock  # noqa: E402
from app.models import Clip, MidiControl, MidiNote, Track  # noqa: E402

RATES = (44100, 48000, 96000)
# Channel, note release in the source, track delay in ms.
PROFILES = ((0, 300, -20), (9, 500, 0), (15, 300, 30))
BLOCKS = ((128,), (1, 63, 512, 127, 4096))
STARTS = (40, 840, 1780)
# Expected sounding ranges relative to each 800 ms cut.
WINDOWS = ((0, 300), (400, 570), (730, 800))


def fixture(rate, channel, release, delay):
    # The first voice was released under sustain at or before the cut.
    # A same-pitch retrigger follows. The last note crosses the end of the cut.
    return Track(
        id="g6", name="G6", filename="test.mid", kind="midi", duration_ms=1500, sample_rate=rate,
        delay_ms=delay, clips_initialized=True,
        clips=[Clip(id=f"c{start}", source_start_ms=500, source_end_ms=1300, timeline_start_ms=start)
               for start in reversed(STARTS)],
        midi_notes=[MidiNote(id=f"n{at}", channel=channel, pitch=64, start_ms=at, duration_ms=length)
                    for at, length in ((1000, 70), (900, 100), (100, release - 100), (1230, 170))],
        midi_controls=[MidiControl(time_ms=at, data=[176 | channel, 64, value])
                       for at, value in ((50, 127), (800, 0))],
    )


class Gate:
    """One diagnostic pitch. Emit a constant while pressed or latched by sustain."""

    def __init__(self, channel):
        self.channel = channel
        self.held = self.pedal = self.latched = False

    def process(self, message):
        status, key, value = message
        kind = status & 240
        if status & 15 != self.channel or (kind in (128, 144) and key != 64):
            raise ValueError("Unexpected channel or pitch")
        if kind == 144 and value:
            self.held, self.latched = True, False
        elif kind == 128 or kind == 144:
            if self.held:
                self.latched = self.pedal
            self.held = False
        elif kind == 176 and key == 64:
            self.pedal = value >= 64
            if not self.pedal:
                self.latched = False
        elif kind == 176 and key == 123:
            self.held = self.latched = False
        else:
            raise ValueError("Unexpected diagnostic MIDI event")

    def block(self, clock, count):
        data = np.zeros((count, 2), dtype=np.float32)
        previous = 0
        for message, seconds in clock.read(count):
            at = round(seconds * clock.rate)
            if not previous <= at < count:
                raise ValueError("Unordered or out-of-block MIDI event")
            if self.held or self.latched:
                data[previous:at] = 0.25
            self.process(message)
            previous = at
        if self.held or self.latched:
            data[previous:] = 0.25
        return data


def run_case(core, rate, channel, release, delay):
    track = fixture(rate, channel, release, delay)

    def frame(ms):
        # The fixture uses only exact 10 ms multiples at all three sample rates.
        return ms * rate // 1000

    spans = [(frame(start + delay + a), 0, frame(b - a), 0) for start in STARTS for a, b in WINDOWS]
    total = frame(2700)
    expected = np.zeros(total, dtype=np.float32)
    for first, _, length, _ in spans:
        expected[first:first + length] = 0.25
    cut = frame(STARTS[0] + delay)
    up = cut + frame(300)
    joint = cut + frame(800)
    # Recreate the scheduler, alternating forward and backward jumps. This is
    # state reconstruction at a sample position, not a physical stop command.
    starts = (0, joint + 1, up - 1, joint, cut, up, cut - 1, joint - 1, up + 1, frame(2700) - 1)
    frames = blocks = 0
    with Timeline(spans) as timeline:
        for pattern in BLOCKS:
            for start in starts:
                clock, gate = Clock(track, rate, start), Gate(channel)
                end = total if start == 0 else min(start + frame(440), total)
                number = 0
                while clock.position < end:
                    pos = clock.position
                    size = min(pattern[number % len(pattern)], end - pos)
                    midi = gate.block(clock, size)
                    reference = np.zeros_like(midi)
                    for segment in timeline.query(pos, size):
                        reference[segment.offset:segment.offset + segment.frames] = 0.25
                    # Route MIDI and native timeline to opposite stereo sides.
                    stereo = core.mix([midi, reference], [1, 1], [-1, 1], [True, True])
                    wrong = np.argwhere(stereo != expected[pos:pos + size, None])
                    if len(wrong):
                        delta, side = wrong[0]
                        raise ValueError(f"{rate} Hz, MIDI ch {channel}, start {start}, "
                                         f"frame {pos + delta}, side {side} differs from reference")
                    frames += size
                    number += 1
                blocks += number
    return dict(rate=rate, channel=channel, release_ms=release, delay_ms=delay,
                frames=frames, blocks=blocks, restarts=(len(starts) - 1) * len(BLOCKS))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def measure():
    binary = Path(os.environ["MTA_AUDIO_CORE_PATH"]).resolve(strict=True)
    core = runtime()
    if not binary.samefile(core.lib._name):
        raise RuntimeError("The requested native core was not loaded")
    cases = [run_case(core, rate, *profile) for rate in RATES for profile in PROFILES]
    sources = ("app/midi.py", "app/midi_ump.py", "app/models.py", "app/cpp_timeline.py",
               "app/cpp_audio.py", "native/audio_core/render_dsp.cpp", "native/audio_core/timeline_plan.cpp")
    return {
        "schema": "mta-g6-midi-pcm-v1", "offline": True, "physical": False, "listening": False,
        "device_latency_measured": False, "core_sha256": sha(binary), "probe_sha256": sha(Path(__file__)),
        "sources": {name: sha(ROOT / name) for name in sources},
        "block_patterns": BLOCKS, "cases": cases, "mismatched_frames": 0,
        **{key: sum(row[key] for row in cases) for key in ("frames", "blocks", "restarts")},
    }


if __name__ == "__main__":
    print(json.dumps(measure(), indent=2))
