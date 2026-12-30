"""Signal-level regression tests. No driver, model, sound device or GPU required."""

import runpy
from pathlib import Path

import numpy as np
import pytest

probe = runpy.run_path(str(Path(__file__).resolve().parents[1] / ".github/rc/guide_voice_lab.py"))


def tone():
    pcm = np.zeros(probe["ONSET"] + probe["LENGTH"] + probe["TAIL"])
    samples = np.arange(probe["LENGTH"])
    pcm[probe["ONSET"] : -probe["TAIL"]] = 0.21 * np.sin(2 * np.pi * 440 * samples / probe["RATE"])
    return pcm


def test_independent_frequency_and_rms_reference():
    result = probe["measure"](tone(), 69)
    assert abs(result["error_cents"]) < 0.01
    assert result["rms"] == pytest.approx(0.21 / np.sqrt(2), abs=0.0002)


@pytest.mark.parametrize("damage", ["octave", "silence", "clip", "nan", "rest", "truncated"])
def test_reject_invalid_audio(damage):
    pcm = tone()
    if damage == "silence":
        pcm[:] = 0
    elif damage == "clip":
        pcm[4720] = 1.0
    elif damage == "nan":
        pcm[4720] = np.nan
    elif damage == "rest":
        pcm[-1] = 0.01
    elif damage == "truncated":
        pcm = pcm[:-1]
    with pytest.raises(ValueError):
        probe["measure"](pcm, 57 if damage == "octave" else 69)


@pytest.mark.parametrize("failure", ["silent-fallback", "unexpected-denial", "partial-file", "wrong-auto"])
def test_reject_false_hip_negatives(tmp_path, monkeypatch, failure):
    def substitute(folder, voice, language, pitch, requested):
        folder.mkdir()
        if requested == "auto":
            return np.zeros_like(tone())
        if failure == "silent-fallback":
            return tone()
        if failure == "unexpected-denial":
            raise ValueError("Unrelated failure")
        if failure == "partial-file":
            (folder / "partial.wav").write_bytes(b"unfinished")
        raise ValueError("ROCm unavailable.")

    check = probe["check_absence"]
    monkeypatch.setitem(check.__globals__, "render", substitute)
    with pytest.raises(ValueError):
        check(tmp_path, tone(), 69)
