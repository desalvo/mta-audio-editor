"""MTA's Italian / English guide singer. Original source/filter DSP, no sampled voices.

Voiced phones excite moving resonances with a harmonic source, fricatives
and consonant bursts add filtered noise. The same oscillators can run on HIP.
"""

import json
import re
import unicodedata

import numpy as np

from .vocal_expression import apply_dynamics
from .voice_profiles import VOICES

RATE = 48000
# Approximate formant centres, Hz, for a neutral tract.
FORMANTS = {
    "a": (770, 1230, 2690),
    "e": (410, 2080, 2670),
    "è": (570, 1860, 2620),
    "i": (285, 2310, 3080),
    "o": (410, 800, 2490),
    "ò": (570, 950, 2510),
    "u": (310, 700, 2290),
    "m": (250, 1090, 2150),
    "n": (280, 1640, 2360),
    "l": (365, 1160, 2650),
    "r": (420, 1420, 1850),
    "j": (300, 2250, 2900),
    "w": (310, 680, 2120),
    "ɲ": (285, 1980, 2670),
    "ʎ": (345, 1840, 2750),
}
NOISE = {
    "s": 6400,
    "z": 5200,
    "ʃ": 3500,
    "f": 4100,
    "v": 3200,
    "p": 1200,
    "b": 1050,
    "t": 5000,
    "d": 4000,
    "k": 2700,
    "g": 2400,
}
VOWELS = "aeèiòou"
RULES = [
    (r"gli(?=[aeouèò])", "ʎ"),
    ("gn", "ɲ"),
    ("ch", "k"),
    ("gh", "g"),
    (r"sci(?=[aeouòè])", "ʃ"),
    (r"sc(?=[ieè])", "ʃ"),
    (r"ci(?=[aeouòè])", "tʃ"),
    (r"gi(?=[aeouòè])", "dz"),
    (r"c(?=[ieè])", "tʃ"),
    (r"g(?=[ieè])", "dz"),
    ("qu", "kw"),
    ("c", "k"),
    ("h", ""),
    ("x", "ks"),
    ("y", "j"),
    (r"i(?=[aeoòèu])", "j"),
    (r"u(?=[aeiòèo])", "w"),
]


# Broad English sounds for guide tracks, deliberately independent of the
# optional OddVoices recordings. These rules are not a pronunciation lexicon.
ENGLISH = {
    "a": "ə",
    "i": "ai",
    "the": "ðə",
    "you": "ju",
    "your": "jor",
    "we": "wi",
    "me": "mi",
    "he": "hi",
    "she": "ʃi",
    "my": "mai",
    "to": "tu",
    "of": "ov",
    "one": "wən",
    "two": "tu",
    "love": "ləv",
    "is": "iz",
    "are": "ar",
    "and": "ènd",
    "sing": "siŋ",
    "world": "wərld",
    "this": "ðis",
    "free": "fri",
    "voice": "vois",
    "music": "mjuzik",
    "light": "lait",
    "good": "gud",
    "night": "nait",
    "hello": "hèlo",
    "time": "taim",
    "day": "dei",
    "sun": "sən",
    "sky": "skai",
    "moon": "mun",
    "heart": "hart",
    "dream": "drim",
}
FORMANTS.update({"ə": (510, 1450, 2430), "ŋ": (275, 1140, 2060)})
NOISE.update({"h": 2900, "θ": 4650, "ð": 3600})
EN_RULES = [
    ("tion", "ʃən"),
    ("igh", "ai"),
    ("ee|ea", "i"),
    ("oo|ew", "u"),
    ("ai|ay", "ei"),
    ("oa", "o"),
    ("ou|ow", "au"),
    ("oi|oy", "oi"),
    ("th", "θ"),
    ("sh", "ʃ"),
    ("ch", "tʃ"),
    ("ph", "f"),
    ("ng", "ŋ"),
    ("qu", "kw"),
    ("ck", "k"),
    ("c(?=[iey])", "s"),
    ("c|q", "k"),
    ("x", "ks"),
    ("y$", "i"),
    ("y", "j"),
    ("([aeiou])([bdfklmnprstvz])e$", lambda m: dict(a="ei", e="i", i="ai", o="o", u="ju")[m[1]] + m[2]),
]
VOWELS += "ə"


def phones(syllable, language="it"):
    text = unicodedata.normalize("NFC", syllable.lower()).strip().strip("-'’")
    if language == "en":
        text = text.replace("’", "'").replace("'", "")
        if not re.fullmatch("[a-z]{1,32}", text):
            raise ValueError("Check English syllable")
        if text in ENGLISH:
            return ENGLISH[text]
        for pattern, replacement in EN_RULES:
            text = re.sub(pattern, replacement, text)
        if not any(c in VOWELS for c in text):
            raise ValueError("Check English syllable: " + syllable)
        return text
    if not re.fullmatch("[a-zàèéìòóù]{1,32}", text):
        raise ValueError("Use Italian syllables or +")
    text = text.translate(str.maketrans("àéìóù", "aeiou"))
    for pattern, replacement in RULES:
        text = re.sub(pattern, replacement, text)
    if not any(c in VOWELS for c in text) or set(text) - FORMANTS.keys() - NOISE.keys():
        raise ValueError("Check Italian pronunciation / Controlla la sillaba: " + syllable)
    return text


def ipa_guide(text, language):
    """Project optional eSpeak IPA onto this guide's limited inventory."""
    from .vocal_phonemizer import ipa_for_text

    if not 1 <= len(text) <= 32 or not re.fullmatch("[a-zA-ZàèéìòóùÀÈÉÌÒÓÙ’']+", text):
        raise ValueError("Provide one sung syllable without punctuation")
    ipa = ipa_for_text(text, language)
    table = {
        "ˈ": "",
        "ˌ": "",
        "ː": "",
        " ": "",
        "ɪ": "i",
        "ᵻ": "i",
        "ɜ": "ə",
        "æ": "è",
        "ʌ": "ə",
        "ɹ": "r",
        "ɾ": "r",
        "ɡ": "g",
        "ʒ": "z",
        "ɐ": "a",
        "ɑ": "a",
        "ʊ": "u",
        "ɔ": "ò",
        "ɛ": "è",
        "ɚ": "ər",
        "ɒ": "ò",
        "ɫ": "l",
        "ɝ": "ər",
        "ɥ": "j",
        "ʔ": "",
        "̩": "",
    }
    result = ipa.translate(str.maketrans(table))
    if not any(c in VOWELS for c in result) or set(result) - FORMANTS.keys() - NOISE.keys():
        raise ValueError("Unsupported guide pronunciation. Edit the syllable or use built-in rules.")
    return result


def pronounce(syllables, language="it", pronunciation="native"):
    previous = None
    for syllable in syllables:
        if syllable == "+":
            if previous is None:
                raise ValueError("A melisma must follow a syllable")
            yield previous
        else:
            group = ipa_guide(syllable, language) if pronunciation == "espeak" else phones(syllable, language)
            previous = next(c for c in reversed(group) if c in VOWELS)
            yield group


def device_for(request):
    if request == "cpu":
        return None
    try:
        import torch

        if torch.version.hip and torch.cuda.is_available():
            return torch.device("cuda", torch.cuda.current_device())
    except (ImportError, OSError, RuntimeError):
        pass
    if request == "rocm":
        raise ValueError("ROCm unavailable. Check PyTorch HIP, /dev/kfd and GPU permissions.")
    return None


def harmonics(phase, amps, device):
    # Chunked synthesis avoids materializing a score-length harmonics matrix.
    if device is None:
        k = np.arange(1, amps.shape[1] + 1, dtype=np.float32)
        return (np.sin(phase[:, None] * k) * amps).sum(axis=1)
    import torch

    with torch.inference_mode():
        k = torch.arange(1, amps.shape[1] + 1, device=device, dtype=torch.float32)
        angles = torch.as_tensor(phase, device=device)[:, None] * k
        return (torch.sin(angles) * torch.as_tensor(amps, device=device)).sum(dim=1).cpu().numpy()


def _envelope(f, group, voice, times, duration):
    _, scale, slope = VOICES[voice][:3]
    # Allocate short attacks and codas, sustaining the vowel nucleus.
    weight = np.array([0.0 if c in VOWELS else 0.045 if c in "ptkbdg" else 0.082 for c in group])
    weight *= min(1.0, duration * 0.52 / max(weight.sum(), 0.001))
    weight[weight == 0] = (duration - weight.sum()) / sum(c in VOWELS for c in group)
    ends = np.cumsum(weight)
    centers = ends - weight / 2
    xp, voicing, noise, cf = [], [], [], []
    resonances = []
    for c, center, length in zip(group, centers, weight):
        level = 1.0 if c in VOWELS else 0.56 if c in FORMANTS else 0.24 if c in "vzbdgð" else 0.0
        for edge in (-1, 1):
            t = center + edge * max(0, length * 0.5 - 0.014)
            xp.append(t)
            voicing.append(level)
            noise.append((0.01 if c in FORMANTS else 0.13) if c not in "ptkbdg" else (0.0 if edge < 0 else 0.19))
            cf.append(NOISE.get(c, 3400))
            resonances.append(FORMANTS.get(c, (320, 1280, 2350)))
    # Smooth phone boundaries before projecting formants onto harmonics.
    freq = f[:, None] * np.arange(1, 49)
    spec = 0.22 * (1 / np.arange(1, 49)) ** slope
    envelope = np.zeros_like(freq)
    for row, width, strength in zip(np.array(resonances).T, (100, 140, 200), (1, 0.57, 0.29)):
        centre = np.interp(times, xp, row)[:, None] * scale
        envelope += strength / (1 + ((freq - centre) / width) ** 2)
    envelope = (envelope + spec) * (freq < 14000)
    envelope *= (0.30 * np.interp(times, xp, voicing) / np.maximum(0.001, np.linalg.norm(envelope, axis=1)))[:, None]
    return envelope, np.interp(times, xp, noise), np.interp(times, xp, cf)


def synthesize(events, cfg, device, progress):
    from scipy.signal import butter, sosfilt

    exp = cfg.expression.resolved()
    end = max(n.start_ms + n.duration_ms for n, _ in events)
    pcm = np.zeros(round((end + 30) * 48), dtype=np.float32)
    curves = {k: ([p.time_ms for p in v], [p.value for p in v]) for k, v in exp.curves.items()}
    rng = np.random.default_rng(42)
    for i, ((note, _), group) in enumerate(
        zip(events, pronounce([s for _, s in events], cfg.language, cfg.pronunciation), strict=True)
    ):
        if i % 16 == 0 or i == len(events) - 1:
            progress("singing", f"{cfg.guide_voice} · {i + 1}/{len(events)}")
        start = round(note.start_ms * 48)
        count = round((note.start_ms + note.duration_ms * exp.gate) * 48) - start
        if count < 48:
            raise ValueError("Each sounding note must last at least 1 ms")
        # F0 and filter control points every 5 ms, interpolated at audio rate.
        steps = np.arange(0, count + 240, 240) / RATE
        delay = np.maximum(0, steps - exp.vibrato_delay_ms / 1000)
        cents = exp.tuning_cents + exp.vibrato_cents * np.minimum(1, 10 * delay) * np.sin(
            2 * np.pi * exp.vibrato_hz * delay
        )
        if "pitch_cents" in curves:
            cents += np.interp(note.start_ms + steps * 1000, *curves["pitch_cents"])
        f = 440 * 2 ** ((note.pitch - 69 + cents / 100) / 12)
        amp, air, centre = _envelope(f, group, cfg.guide_voice, steps, count / RATE)
        white = rng.standard_normal(count)
        hiss = sosfilt(butter(2, 4500, fs=RATE, btype="high", output="sos"), white)
        soft = sosfilt(butter(2, [900, 3900], fs=RATE, btype="bandpass", output="sos"), white)
        phase = 0.0
        for left in range(0, count, 24000):
            right = min(left + 24000, count)
            t = np.arange(left, right) / RATE
            theta = phase + np.cumsum(np.interp(t, steps, f)) * (2 * np.pi / RATE)
            phase = theta[-1] % (2 * np.pi)
            indices = np.arange(left, right) // 240
            blend = (np.arange(left, right) % 240)[:, None] / 240
            weights = amp[indices] * (1 - blend) + amp[indices + 1] * blend
            tone = harmonics((theta % (2 * np.pi)).astype("f"), weights.astype("f"), device)
            brightness = np.clip((np.interp(t, steps, centre) - 2500) / 3000, 0, 1)
            noise = soft[left:right] * (1 - brightness) + hiss[left:right] * brightness
            pcm[start + left : start + right] = tone + noise * np.interp(t, steps, air)
    return apply_dynamics(pcm, RATE, [note.model_dump() for note, _ in events], exp.model_dump(), cfg.gain)


def render_guide(score, cfg, output, progress):
    import soundfile as sf
    from .vocal_synthesis import ordered_voice_events

    device = device_for(cfg.guide_device)
    artifacts = []
    for index, part in enumerate(score.music.parts):
        lyrics = cfg.voice_syllables[index] if cfg.voice_syllables else cfg.syllables
        events = ordered_voice_events(part, lyrics)
        profile = cfg.guide_voices[index] if cfg.guide_voices else cfg.guide_voice
        audio = synthesize(events, cfg.model_copy(update={"guide_voice": profile}), device, progress)
        if not np.isfinite(audio).all():
            raise ValueError("Non-finite vocal samples")
        path = output / f"voice-{index}.wav"
        sf.write(path, audio / max(1.0, np.max(np.abs(audio)) / 0.98), RATE, subtype="PCM_24")
        artifacts.append((path, "audio/wav"))
    meta = {
        "backend": "mta-guide",
        "voice": ", ".join(cfg.guide_voices) if cfg.guide_voices else cfg.guide_voice,
        "settings": cfg.model_dump(),
        "device": "rocm" if device is not None else "cpu",
        "version": 1,
    }
    if device is not None:
        import torch

        meta.update(hip=torch.version.hip, gpu=torch.cuda.get_device_name(device))
    music = score.music.model_copy(
        update={
            "warnings": (
                score.music.warnings
                + ["MTA guide voice · " + meta["voice"] + " · " + meta["device"] + " · formant synthesis"]
            )[:200]
        }
    )
    for name, value in (("music.json", music.model_dump_json()), ("singing.json", json.dumps(meta))):
        path = output / name
        path.write_text(value, encoding="utf-8")
        artifacts.append((path, "application/json"))
    return artifacts
