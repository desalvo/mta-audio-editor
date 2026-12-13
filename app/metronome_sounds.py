"""Audio metronome voices and sample-accurate replacement of rendered MTA clicks."""
from __future__ import annotations

import wave
from pathlib import Path

import numpy as np


def _cowbell(path: Path, rate: int) -> np.ndarray:
    with wave.open(str(path), "rb") as source:
        original = source.getframerate()
        pcm = np.frombuffer(source.readframes(source.getnframes()), dtype="<i2")
    if original == rate:
        return pcm
    from scipy.signal import resample_poly
    data = resample_poly(pcm.astype(np.float64), rate, original)
    return np.clip(np.rint(data), -32768, 32767).astype("<i2")


def metronome_clicks(sound: str, rate: int) -> tuple[np.ndarray, ...]:
    """Build downbeat, compound-meter secondary accent and ordinary pulse once per render."""
    if sound == "cowbell":
        root = Path(__file__).parent / "static" / "metronome"
        strong = _cowbell(root / "cowbell-accent.wav", rate)
        beat = _cowbell(root / "cowbell-beat.wav", rate)
        return strong, np.rint(strong * 0.8).astype("<i2"), beat
    if sound != "default":
        raise ValueError("Invalid metronome sound")
    t = np.arange(max(1, round(0.045 * rate)), dtype=np.float64) / rate
    env = np.exp(-t * 55.0)

    def tone(freq):
        data = np.sin(2 * np.pi * freq * t) * env
        peak = float(np.max(np.abs(data)))
        if peak:
            data /= peak
        return np.asarray(np.clip(data, -1, 1) * 32767, dtype="<i2")

    return tone(1320.0), tone(1100.0), tone(880.0)


def pulse_index(position: int, numerator: int, denominator: int) -> int:
    if position == 0:
        return 0
    return 1 if denominator == 8 and numerator in {6, 9, 12} and position % 3 == 0 else 2


def _rendered_hits(source, clicks, start_frame, stop):
    """Match MTA PCM templates, retaining the actual phase, accent and marker resets.

    A read-ahead of one click makes hits spanning a block boundary unambiguous.
    The original sine starts with a zero sample. Skip its leading zero only when
    locating a candidate, never when reporting its position.
    """
    size = 131072
    length = len(clicks[0])
    leading = int(np.flatnonzero(clicks[0])[0])
    cursor = 0
    # The window can start inside a pulse from an adaptive or reference grid.
    # Match the surviving suffix at that boundary, retaining its original phase.
    if start_frame and start_frame < stop:
        source.seek(start_frame)
        sample = source.read(min(length, stop - start_frame), dtype="int16").astype(np.int32)
        if sample.ndim == 2:
            sample = sample[:, 0]
        if np.any(sample[:2]):
            best = 0
            for voice, template in enumerate(clicks):
                candidates = np.flatnonzero(np.abs(template.astype(np.int32) - sample[0]) <= 2)
                for offset in candidates:
                    n = min(len(sample), length - int(offset))
                    if n > best and n >= min(len(sample), 8) and np.all(np.abs(template[offset:offset+n] - sample[:n]) <= 2):
                        best, match = n, (start_frame - int(offset), voice)
            if best:
                yield match
                cursor = start_frame + best
    for start in range(0, stop, size):
        source.seek(start)
        data = source.read(min(size + length, stop - start), dtype="int16")
        if data.ndim == 2:
            data = data[:, 0]
        nonzero = np.flatnonzero(data[:size])
        i = 0
        while i < len(nonzero):
            first = int(nonzero[i])
            if start + first < cursor:
                i = nonzero.searchsorted(cursor - start)
                continue
            at = start + first - leading
            sample = data[first:first + length - leading].astype(np.int32)
            # Tiny differences from platform math or a different resampler build
            # are immaterial. Reject unrelated audio instead of erasing a stem.
            if at < 0:
                raise ValueError("Not a rendered metronome")
            matches = []
            for voice, template in enumerate(clicks):
                diff = np.abs(sample - template[leading:leading + len(sample)])
                mismatch = np.flatnonzero(diff > 2)
                matches.append(int(mismatch[0]) if mismatch.size else len(sample))
            best = max(matches)
            if best < min(8, len(sample)):
                raise ValueError("Unrecognized metronome pulse")
            yield at, matches.index(best)
            cursor = start + first + best
            i = nonzero.searchsorted(cursor - start)


def _isolated_hits(source, signature):
    """For imported click stems, separate short transients across silent gaps.

    Keep only one bar of onset/level data. Use the actual loud pulses for the
    downbeats when levels vary, otherwise group by the project's meter.
    """
    from itertools import islice
    rate = source.samplerate
    numerator, denominator = map(int, signature.split("/"))

    def events():
        source.seek(0)
        step = max(1, rate // 200)
        first = last = None
        offset = 0
        peak = 0.
        for block in source.blocks(blocksize=step * 512, dtype="float32", always_2d=True):
            level = np.max(np.abs(block), axis=1)
            for i in range(0, len(level), step):
                window = level[i:i + step]
                high = float(window.max())
                if high < .003:
                    continue
                at = offset + i + int(np.argmax(window >= .003))
                if last is not None and at - last > rate * .035:
                    if at - first < rate * .06:
                        raise ValueError("Insufficient separation between pulses")
                    yield first, peak
                    first, peak = None, 0.
                if first is None:
                    first = at
                if at - first > rate * .14:
                    raise ValueError("Not an isolated click stem")
                peak, last = max(peak, high), at
            offset += len(block)
        if first is not None:
            yield first, peak

    pulses = events()
    while bar := list(islice(pulses, numerator)):
        levels = [peak for _, peak in bar]
        high = max(levels)
        distinct = high > min(levels) * 1.2
        for position, (at, peak) in enumerate(bar):
            voice = pulse_index(position, numerator, denominator)
            if distinct:
                voice = 0 if peak > high * .90 else 2
            yield at, voice


def convert_metronome_audio(source_path: Path, target: Path, sound: str, stop_ms: int | None,
                            *, rendered=True, signature="4/4", start_ms=0, source_sound=None):
    """Replace only the pulse samples in a lossless MTA audio source, in bounded memory."""
    import soundfile as sf
    with sf.SoundFile(source_path) as source:
        rate = source.samplerate
        if rate not in (44100, 48000, 96000) or source.channels > 2:
            raise ValueError("Unsupported metronome format")
        replacement = metronome_clicks(sound, rate)
        stop = source.frames
        start = 0
        if rendered:
            if source.subtype != "PCM_16":
                raise ValueError("Unsupported rendered metronome format")
            start = round(start_ms * rate / 1000)
            if stop_ms is not None:
                stop = min(stop, round(stop_ms * rate / 1000))
            original = metronome_clicks(source_sound or ("default" if sound == "cowbell" else "cowbell"), rate)
            hits = _rendered_hits(source, original, start, stop)
        else:
            hits = _isolated_hits(source, signature)
        hit = next(hits, None)
        if hit is None:
            raise ValueError("Empty metronome")
        with sf.SoundFile(target, "w", samplerate=rate, channels=1, subtype="PCM_16") as out:
            silence = np.zeros(65536, dtype=np.int16)
            cursor = 0

            def pad(count):
                while count > 0:
                    out.write(silence[:count])
                    count -= len(silence)

            while hit is not None:
                at, voice = hit
                hit = next(hits, None)
                end = hit[0] if hit else stop
                audible = max(at, start)
                samples = replacement[voice][audible - at:end - at]
                if len(samples):
                    pad(audible - cursor)
                    out.write(samples)
                    cursor = audible + len(samples)
            pad(source.frames - cursor)
    return rate
