"""MTA Tines 1.0 / EUPL-1.2. Velocity-sensitive electric piano with stereo tremolo."""

import numpy as np


def render(notes, program, rate):
    ratio, decay, depth, tremolo = [
        (1.003, 1.3, 1.25, 4.7),
        (3.02, 1.85, 1.55, 0),
        (2.01, 0.92, 0.72, 3.8),
        (4.05, 2.4, 2.3, 5.6),
    ][program]
    frames = round(rate * (max(n.start_ms + n.duration_ms for n in notes) / 1000 + 0.38))
    mix = np.zeros((frames, 2), dtype=np.float32)
    for n in notes:
        start = round(n.start_ms * rate / 1000)
        t = np.arange(min(frames - start, round(rate * (n.duration_ms / 1000 + 0.38))), dtype=np.float32) / rate
        hz = 440 * 2 ** ((n.pitch - 69) / 12)
        phase = 2 * np.pi * hz * t
        velocity = n.velocity / 127
        hammer = depth * velocity * np.exp(-7 * t) * np.sin(phase * ratio) * min(1, 2700 / hz)
        env = 0.38 * velocity * np.minimum(1, t * 280) * np.exp(-decay * t)
        env *= np.maximum(0, 1 - np.maximum(0, t - n.duration_ms / 1000) / 0.38) ** 3
        wave = env * (np.sin(phase + hammer) + 0.23 * np.sin(phase * 2.002 + hammer * 0.2))
        pan = 0.22 * np.sin(2 * np.pi * tremolo * t)
        for channel in range(2):
            mix[start : start + len(t), channel] += wave * (1 + pan * (1 - 2 * channel))
    return mix
