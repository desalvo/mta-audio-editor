"""Measure the private MTA guide oscillator on isolated test vowels. No model or audio device."""

import argparse
import hashlib
import importlib.util
import json
import math
import os
import platform
import tempfile
from contextlib import contextmanager, nullcontext
from pathlib import Path

import numpy as np
import soundfile as sf

RATE = 48000
ONSET = 60 * 48
LENGTH = 720 * 48
TAIL = 30 * 48


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def measure(pcm, pitch):
    """Estimate F0 from the first prominent spectral peak, independently of expected pitch."""
    require(pcm.shape == (ONSET + LENGTH + TAIL,) and np.isfinite(pcm).all(), "Invalid PCM")
    require(not pcm[:ONSET].any() and not pcm[-TAIL:].any(), "Non-silent rest")
    peak = float(np.max(np.abs(pcm)))
    middle = pcm[ONSET + 4800 : ONSET + LENGTH - 4800]
    rms = float(np.sqrt(np.mean(middle**2)))
    require(0.01 < rms <= peak < 0.99, "Level out of range")
    spectrum = np.abs(np.fft.rfft(middle * np.hanning(middle.size), n=131072))
    peaks = (
        np.flatnonzero(
            (spectrum[1:-1] > spectrum[:-2])
            & (spectrum[1:-1] >= spectrum[2:])
            & (spectrum[1:-1] > spectrum.max() * 0.04)
        )
        + 1
    )
    require(peaks.size > 0, "Missing fundamental")
    i = int(peaks[0])
    a, b, c = spectrum[i - 1 : i + 2]
    hz = (i + 0.5 * (a - c) / (a - 2 * b + c)) * RATE / 131072
    error = 1200 * math.log2(hz / (440 * 2 ** ((pitch - 69) / 12)))
    require(abs(error) < 5, "Fundamental outside five cents")
    return {
        "f0_hz": round(float(hz), 4),
        "error_cents": round(error, 4),
        "peak": round(peak, 6),
        "rms": round(rms, 6),
        "pcm_sha256": hashlib.sha256(pcm.astype("<f4").tobytes()).hexdigest(),
    }


@contextmanager
def observe_hip(device):
    """Observe actual MTA oscillator operations throughout one render."""
    import torch
    from torch.utils._python_dispatch import TorchDispatchMode

    batches = []

    class Trace(TorchDispatchMode):
        def __torch_dispatch__(self, func, types, args=(), kwargs=None):
            result = func(*args, **(kwargs or {}))
            if func is torch.ops.aten.sin.default and result.ndim == 2 and result.shape[1] == 48:
                require(
                    args[0].device == result.device == device,
                    "Oscillator ran outside the selected HIP device",
                )
                batches.append(result.shape[0])
            return result

    with Trace():
        yield
    torch.cuda.synchronize(device)
    require(sum(batches) == LENGTH, "Missing HIP oscillators or CPU fallback")


def render(folder, voice, language, pitch, requested, hip=None):
    from app.studio_score import validate
    from app.vocal_synthesis import render as generate

    note = {
        "id": "probe",
        "start_ms": 60,
        "duration_ms": 720,
        "pitch": pitch,
        "velocity": 96,
    }
    score = validate(json.dumps({"music": {"parts": [{"id": "probe", "name": "Probe", "notes": [note]}]}}).encode())
    cfg = {
        "backend": "mta-guide",
        "guide_voice": voice,
        "syllables": ["a"],
        "language": language,
        "guide_device": requested,
    }
    folder.mkdir()
    with observe_hip(hip) if hip is not None else nullcontext():
        generate(score, cfg, folder)
    meta = json.loads((folder / "singing.json").read_bytes())
    require(
        meta["device"] == ("rocm" if hip is not None else "cpu"),
        "Incorrect execution metadata",
    )
    require(
        all(meta["settings"][key] == value for key, value in cfg.items()),
        "Changed settings",
    )
    if hip is not None:
        import torch

        require(
            meta["hip"] == torch.version.hip and meta["gpu"] == torch.cuda.get_device_name(hip),
            "Incorrect HIP metadata",
        )
    wav = folder / "voice-0.wav"
    pcm, rate = sf.read(wav, dtype="float64")
    require(rate == RATE and sf.info(wav).subtype == "PCM_24", "Unexpected WAV encoding")
    return pcm


def check_absence(root, reference, pitch):
    folder = root / "explicit"
    try:
        render(folder, "alba", "it", pitch, "rocm")
    except ValueError as exc:
        if not str(exc).startswith("ROCm unavailable."):
            raise
        require(not any(folder.iterdir()), "Artifacts after refused ROCm request")
    else:
        raise ValueError("Explicit ROCm accepted in negative test")
    automatic = render(root / "auto", "alba", "it", pitch, "auto")
    require(np.array_equal(automatic, reference), "Automatic fallback differs from CPU")


def run(root, device):
    from app import rc_profile
    from app.voice_profiles import VOICES

    import scipy

    require(device in ("cpu", "no-hip", "rocm"), "Unknown device test")
    require(rc_profile.locked(), "Private RC test context required")
    rc_profile.require_private()
    app = Path(rc_profile.__file__).parent
    sources = ("guide_singer.py", "vocal_synthesis.py", "voice_profiles.py", "vocal_expression.py", "studio_score.py")
    report = {
        "scope": "mta-guide-v1",
        "source_sha256": {name: hashlib.sha256((app / name).read_bytes()).hexdigest() for name in sources},
        "runtime": {
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "soundfile": sf.__version__,
            "torch_installed": importlib.util.find_spec("torch") is not None,
        },
        "certified": False,
        "listening": False,
        "neural_inference": False,
        "requested": device,
        "sample_rate": RATE,
        "hip": None,
        "renders": [],
    }
    hip = None
    if device == "no-hip":
        from app.guide_singer import device_for

        require(device_for("auto") is None, "Run the no-hip test on a CPU-only host")
    if device == "rocm":
        require(report["runtime"]["torch_installed"], "PyTorch HIP is required for the positive test")
        import torch

        require(
            torch.version.hip and torch.cuda.is_available(),
            "A working PyTorch HIP device is required",
        )
        hip = torch.device("cuda", torch.cuda.current_device())
        report["hip"] = {
            "torch": torch.__version__,
            "hip": torch.version.hip,
            "gpu": torch.cuda.get_device_name(hip),
        }
    require(len(VOICES) >= 17 and "alba" in VOICES, "Incomplete voice catalogue")
    for voice, profile in VOICES.items():
        pitch = (profile[4] + profile[5]) // 2
        vowels = []
        for lang in ("it", "en"):
            key = str(len(report["renders"]))
            cpu = render(root / (key + "-cpu"), voice, lang, pitch, "cpu")
            row = {
                "voice": voice,
                "language": lang,
                "midi": pitch,
                "cpu": measure(cpu, pitch),
            }
            if device == "no-hip" and voice == "alba" and lang == "it":
                check_absence(root, cpu, pitch)
                report.update(explicit_rocm_refused=True, automatic_cpu_identical=True)
            if hip is not None:
                gpu = render(root / (key + "-hip"), voice, lang, pitch, "rocm", hip)
                row["rocm"] = measure(gpu, pitch)
                error = float(np.max(np.abs(gpu - cpu)))
                relative = float(np.linalg.norm(gpu - cpu) / np.linalg.norm(cpu))
                require(error < 1e-4 and relative < 1e-4, "HIP and CPU PCM diverge")
                row.update(max_abs_difference=error, relative_error=relative)
            report["renders"].append(row)
            vowels.append(cpu)
        require(
            np.linalg.norm(vowels[0] - vowels[1]) > 0.01 * np.linalg.norm(vowels[0]),
            "Italian and English vowels indistinguishable",
        )
    fingerprints = {r["cpu"]["pcm_sha256"] for r in report["renders"]}
    require(len(fingerprints) == 2 * len(VOICES), "Unexpected duplicate PCM")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device", choices=("cpu", "no-hip", "rocm"), required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        os.environ.update(
            MTA_RC_PROFILE="private",
            MTA_DATA_DIR=str(root / "data"),
            MTA_AI_JOB_STATE_DIR=str(root / "jobs"),
        )
        print(json.dumps(run(root, args.device), indent=2, allow_nan=False))
