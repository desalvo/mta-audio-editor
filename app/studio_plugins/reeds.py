"""MTA Reeds 1.0 / EUPL-1.2. Band-limited reed stops with stereo beating."""

import numpy as np


def render(notes, program, rate):
    odd, slope, breath, cents = [(0.22, 1.3, 18, 4), (0.78, 1.05, 12, 7), (0.1, 1.55, 30, 2), (0.85, 1.8, 8, 11)][
        program
    ]
    frames = round(rate * (max(n.start_ms + n.duration_ms for n in notes) / 1000 + 0.18))
    mix = np.zeros((frames, 2), dtype=np.float32)
    for n in notes:
        start = round(n.start_ms * rate / 1000)
        t = np.arange(min(frames - start, round(rate * (n.duration_ms / 1000 + 0.18))), dtype=np.float32) / rate
        hz = 440 * 2 ** ((n.pitch - 69) / 12)
        phase = 2 * np.pi * hz * t + 0.18 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1, 2 * t)
        env = 0.28 * (n.velocity / 127) * (1 - np.exp(-breath * t)) * np.exp(-0.13 * t)
        env *= np.clip(1 - (t - n.duration_ms / 1000) / 0.18, 0, 1) ** 2
        wave = np.sin(phase)
        for h in range(2, min(14, int(0.45 * rate / hz)) + 1):
            wave += (odd if h % 2 == 0 else 1) * np.sin(h * phase) / (h**slope)
        for channel in range(2):
            chorus = np.sin(phase * 2 ** ((1 - 2 * channel) * cents / 1200))
            mix[start : start + len(t), channel] += env * (wave + 0.32 * chorus)
    return mix
