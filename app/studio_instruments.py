"""Instrument and ensemble bounces. The GM library runs only in a child."""

import io
import math
from typing import Literal
import numpy as np
from pydantic import BaseModel, ConfigDict, Field
from .models import MidiNote

RATE = 48000
# FM ratio, index, attack/release ms, decay, spectral tilt, unison detune cents.
PATCHES = {
    "Keys": [
        ("Amber piano", 2, 0.85, 4, 270, 1.3, 1.9, 3),
        ("Reed piano", 1, 1.7, 7, 170, 1.8, 1.6, 0),
        ("Glass tines", 3.01, 2.1, 3, 300, 1.7, 2.5, 2),
        ("Dry clav", 1, 2.7, 2, 60, 5, 1.1, 0),
        ("Chapel organ", 2, 0.15, 32, 220, 0.05, 1.12, 4),
        ("Rotary keys", 3, 0.45, 11, 100, 0.12, 1.55, 9),
    ],
    "Strings": [
        ("Studio violin", 1, 0.28, 60, 180, 0.14, 0.83, 4),
        ("Warm viola", 2, 0.21, 82, 220, 0.16, 1.09, 3),
        ("Dark cello", 1, 0.38, 96, 260, 0.13, 1.34, 2),
        ("Chamber bows", 2, 0.23, 120, 360, 0.11, 0.99, 11),
        ("Pizzicato", 1, 1.07, 4, 88, 7, 1.54, 1),
        ("Harmonic harp", 3, 0.8, 2, 440, 2.1, 1.74, 2),
    ],
    "Winds": [
        ("Air flute", 2, 0.08, 44, 155, 0.08, 3.8, 1),
        ("Willow piccolo", 1, 0.13, 28, 90, 0.09, 2.45, 0),
        ("Hollow clarinet", 2, 0.53, 35, 142, 0.15, 3.1, 1),
        ("Amber oboe", 2, 0.72, 39, 130, 0.17, 1.07, 2),
        ("Soft duduk", 1, 0.19, 80, 150, 0.22, 1.62, 5),
        ("Velvet sax", 1, 0.65, 47, 194, 0.11, 1.3, 4),
    ],
    "Brass": [
        ("Bright trumpet", 1, 0.87, 22, 126, 0.36, 0.78, 1),
        ("Muted brass", 2, 1.1, 18, 102, 0.45, 1.22, 0),
        ("Round horn", 1, 0.47, 110, 239, 0.12, 1.7, 3),
        ("Slide brass", 1, 0.54, 53, 132, 0.3, 1.24, 2),
        ("Marching low brass", 2, 0.32, 71, 154, 0.25, 1.88, 5),
        ("Festival horns", 1, 0.75, 33, 158, 0.13, 0.95, 14),
    ],
    "Guitars and bass": [
        ("Plucked nylon", 1, 0.78, 5, 190, 2.6, 1.65, 0),
        ("Steel twelve", 3, 1.27, 3, 285, 1.93, 1.32, 12),
        ("Clean chorus", 2, 0.72, 12, 342, 1.22, 1.61, 7),
        ("Finger bass", 1, 0.5, 6, 93, 1.86, 1.98, 0),
        ("Slap bass", 2, 2.56, 2, 73, 3.21, 1.48, 1),
        ("Sub bass", 1, 0.22, 14, 146, 0.49, 3.6, 0),
    ],
    "Synth and mallets": [
        ("Pulse lead", 2, 1.61, 9, 119, 0.21, 1.45, 7),
        ("Wide saw", 1, 0.11, 18, 170, 0.11, 0.78, 15),
        ("Choral pad", 3, 0.25, 224, 612, 0.05, 1.8, 8),
        ("Halo pad", 2, 0.4, 335, 780, 0.08, 2.08, 13),
        ("Wood mallet", 4, 1.9, 2, 120, 6.12, 2.4, 0),
        ("Silver bell", 2.71, 2.1, 3, 660, 1.34, 2.9, 4),
    ],
}
PRESETS = [p for family in PATCHES.values() for p in family]
GM = [
    "Piano|Acoustic Grand|Bright Piano|Electric Grand|Honky Tonk|Electric Piano 1|Electric Piano 2|Harpsichord|Clavinet",
    "Mallets|Celesta|Glockenspiel|Music Box|Vibraphone|Marimba|Xylophone|Tubular Bells|Dulcimer",
    "Organ|Drawbar Organ|Percussive Organ|Rock Organ|Church Organ|Reed Organ|Accordion|Harmonica|Bandoneon",
    "Guitar|Nylon Guitar|Steel Guitar|Jazz Guitar|Clean Guitar|Muted Guitar|Overdrive|Distortion|Guitar Harmonics",
    "Bass|Acoustic Bass|Finger Bass|Pick Bass|Fretless Bass|Slap Bass 1|Slap Bass 2|Synth Bass 1|Synth Bass 2",
    "Strings|Violin|Viola|Cello|Contrabass|Tremolo Strings|Pizzicato Strings|Harp|Timpani",
    "Ensemble|String Ensemble 1|String Ensemble 2|Synth Strings 1|Synth Strings 2|Choir Aahs|Voice Oohs|Synth Voice|Orchestra Hit",
    "Brass|Trumpet|Trombone|Tuba|Muted Trumpet|French Horn|Brass Section|Synth Brass 1|Synth Brass 2",
    "Reeds|Soprano Sax|Alto Sax|Tenor Sax|Baritone Sax|Oboe|English Horn|Bassoon|Clarinet",
    "Pipes|Piccolo|Flute|Recorder|Pan Flute|Bottle|Shakuhachi|Whistle|Ocarina",
    "Lead|Square|Sawtooth|Calliope|Chiff|Charang|Voice Lead|Fifths|Bass and Lead",
    "Pads|New Age|Warm|Poly Synth|Choir|Bowed|Metallic|Halo|Sweep",
    "FX|Rain|Soundtrack|Crystal|Atmosphere|Brightness|Goblins|Echoes|Sci-Fi",
    "World|Sitar|Banjo|Shamisen|Koto|Kalimba|Bagpipe|Fiddle|Shanai",
    "Percussion|Tinkle Bell|Agogo|Steel Drums|Woodblock|Taiko|Melodic Tom|Synth Drum|Reverse Cymbal",
    "Effects|Fret Noise|Breath|Seashore|Bird|Telephone|Helicopter|Applause|Gunshot",
]


def catalog():
    from .gm_instruments import status

    return {
        "mta": {k: [p[0] for p in v] for k, v in PATCHES.items()},
        "gm": {row.split("|")[0]: row.split("|")[1:] for row in GM},
        "gmAvailable": status()["available"],
    }


class Part(BaseModel):
    model_config = ConfigDict(extra="forbid")
    notes: list[MidiNote] = Field(min_length=1, max_length=10000)
    singer: str = ""
    syllables: list[str] = Field(default_factory=list, max_length=10000)


class Render(BaseModel):
    model_config = ConfigDict(extra="forbid")
    engine: Literal["mta", "gm", "choir", "plugin"]
    plugin: str = Field(default="", max_length=32)
    program: int = Field(default=0, ge=0, le=127)
    parts: list[Part] = Field(min_length=1, max_length=8)
    articulation: Literal["normal", "staccato", "legato", "accent"] = "normal"
    dynamics: float = Field(default=1, ge=0.1, le=1.5)
    language: Literal["it", "en"] = "it"
    device: Literal["cpu", "auto", "rocm"] = "cpu"

    def prepare(self):
        if self.engine != "choir" and len(self.parts) != 1:
            raise ValueError("Select one instrument part")
        if self.engine == "mta" and self.program >= len(PRESETS):
            raise ValueError("Invalid preset")
        notes = [n for p in self.parts for n in p.notes]
        if (
            len(notes) > 40000
            or sum(n.duration_ms for n in notes) > 4800000
            or max(n.start_ms + n.duration_ms for n in notes) > 600000
        ):
            raise ValueError("Reduce selection or polyphony")
        for part in self.parts:
            if self.engine == "choir" and len(part.notes) != len(part.syllables):
                raise ValueError("Provide lyrics for each singer")
            for n in part.notes:
                if n.duration_ms < 1 or n.duration_ms > 30000:
                    raise ValueError("Note length outside 1 ms – 30 s")
                if self.articulation == "staccato":
                    n.duration_ms *= 0.48
                elif self.articulation == "legato" and self.engine != "choir":
                    n.duration_ms += min(55, n.duration_ms * 0.09)
                n.velocity = min(
                    127, max(1, round(n.velocity * self.dynamics * (1.25 if self.articulation == "accent" else 1)))
                )


def dsp(notes, program):
    _, ratio, index, attack, release, decay, slope, detune = PRESETS[program]
    frames = round((max(n.start_ms + n.duration_ms for n in notes) + release) * 48)
    mix = np.zeros((frames, 2), dtype=np.float32)
    for n in notes:
        start = round(n.start_ms * 48)
        length = min(frames - start, round((n.duration_ms + release) * 48))
        t = np.arange(length, dtype=np.float32) / RATE
        freq = 440 * 2 ** ((n.pitch - 69) / 12)
        phase = 2 * math.pi * freq * t
        env = np.minimum(1, t * 1000 / min(attack, n.duration_ms * 0.6)) * np.exp(-decay * t)
        env *= np.clip(1 - (1000 * t - n.duration_ms) / release, 0, 1) ** 2
        env *= 0.29 * (n.velocity / 127) ** 1.35
        mod = index * np.exp(-max(0.65, decay * 2) * t) * np.sin(phase * ratio) * min(1, 3500 / freq)
        wave = np.sin(phase + mod)
        for k in range(2, min(12, int(21000 / freq)) + 1):
            wave += np.sin(k * phase + 0.3 * mod) / (k**slope)
        for c, sign in enumerate((-1, 1)):
            second = 0.25 * np.sin(phase * 2 ** (sign * detune / 1200) + mod) if detune else 0
            mix[start : start + length, c] += (wave + second) * env
    return mix


def gm(notes, program):
    from .gm_instruments import Synth

    events = []
    for n in notes:
        events.extend(
            [
                (round(n.start_ms * 48), bytes([144, n.pitch, n.velocity])),
                (round((n.start_ms + n.duration_ms) * 48), bytes([128, n.pitch, 0])),
            ]
        )
    events.sort()
    size = events[-1][0] + RATE
    mix = np.zeros((size, 2), dtype=np.float32)
    synth = Synth({"program": program, "reverb_level": 0.08}, RATE)
    try:
        index = 0
        for start in range(0, size, 16384):
            stop = min(size, start + 16384)
            messages = []
            while index < len(events) and events[index][0] < stop:
                when, packet = events[index]
                messages.append((packet, (when - start) / RATE))
                index += 1
            mix[start:stop] = synth.process(messages, duration=(stop - start) / RATE, sample_rate=RATE).T
        return mix
    finally:
        synth.close()


def ensemble(request):
    from .guide_singer import synthesize, device_for
    from .vocal_synthesis import Settings, ordered_voice_events

    count = len(request.parts)
    device = device_for(request.device)
    size = round((max(n.start_ms + n.duration_ms for part in request.parts for n in part.notes) + 30) * 48)
    mix = np.zeros((size, 2), dtype=np.float32)
    for i, part in enumerate(request.parts):
        position = i / max(1, count - 1)
        cfg = Settings(
            backend="mta-guide",
            guide_voice=part.singer,
            language=request.language,
            syllables=part.syllables,
            expression={
                "vibrato_cents": 17 + 3 * i,
                "vibrato_hz": 4.75 + 0.15 * i,
                "tuning_cents": (position - 0.5) * 8,
            },
        )
        audio = synthesize(ordered_voice_events(part, part.syllables), cfg, device, lambda *a: None)
        pan = 0.25 + 0.5 * position if count > 1 else 0.5
        for channel, gain in enumerate((math.cos(pan * math.pi / 2), math.sin(pan * math.pi / 2))):
            mix[: len(audio), channel] += audio * gain / math.sqrt(count)
    return mix


def bounce(request, standalone=False):
    import soundfile as sf

    request.prepare()
    if request.engine == "choir":
        mix = ensemble(request)
    elif request.engine == "plugin":
        from .studio_extensions import render

        mix = render(request.plugin, request.program, request.parts[0].notes, RATE, standalone)
    else:
        mix = (gm if request.engine == "gm" else dsp)(request.parts[0].notes, request.program)
    peak = float(np.max(np.abs(mix)))
    if not math.isfinite(peak) or peak < 1e-6:
        raise ValueError("Silent or invalid instrument")
    out = io.BytesIO()
    sf.write(out, mix / max(1, peak / 0.96), RATE, format="WAV", subtype="PCM_24")
    return out.getvalue()
