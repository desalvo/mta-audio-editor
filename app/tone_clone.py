"""Private OpenVoice V2 installer and isolated tone-colour converter.

No speaker templates survive the worker. Only the operator's pinned program and
weights are loaded. The HTTP caller may supply PCM, never paths or code.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile

SOURCE = "https://raw.githubusercontent.com/myshell-ai/OpenVoice/74a1d147b17a8c3092dd5430504bd83ef6c7eb23/"
MODEL = "https://huggingface.co/myshell-ai/OpenVoiceV2/resolve/f36e7edfe1684461a8343844af60babc2efbb727/converter/"
FILES = {
    "openvoice/__init__.py": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "openvoice/commons.py": "046943d265635c3d9c99195562e703564a26300981a7db5b87d4cd3fd180ae0d",
    "openvoice/modules.py": "b2376049141934eb63bb4d905920c486a286bec65f0735b78ba52b2fb54564d0",
    "openvoice/models.py": "54f9e8284a0e9a89c75cb3163d2694cf34d90a5d05cfbcbf12ccd4f0b1ba2dc8",
    "openvoice/transforms.py": "e6798989a0d75cbec45e7e24e3697e1c4886b3664c6a80a452645ef1d2a93f9c",
    "openvoice/attentions.py": "6a392057838e6051afc8beed43c2d1279d75de8c8b600552e7232ad930b356c3",
    "LICENSE": "bb3541f421e6273d3a3e3dd5bdba2bd3b79a3c2eadca65cde9c62c2467903ac0",
    "checkpoint.pth": "9652c27e92b6b2a91632590ac9962ef7ae2b712e5c5b7f4c34ec55ee2b37ab9e",
    "config.json": "9dfff60350b8c63f2c664efd92a61b2516efb22671466960f0e5dfebd881fa47",
}
RATE = 22050


def root():
    folder = os.getenv("MTA_OPENVOICE_DIR")
    if folder:
        if not Path(folder).is_absolute():
            raise ValueError("MTA_OPENVOICE_DIR must be absolute")
        return Path(folder)
    from .auth import data_root

    return data_root() / "openvoice-v2"


def verified_copy(folder, dest):
    for name, digest in FILES.items():
        path = folder / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 132000000:
            raise ValueError("OpenVoice file missing")
        target = dest / name
        target.parent.mkdir(exist_ok=True)
        with path.open("rb") as src, target.open("xb") as out:
            shutil.copyfileobj(src, out)
        with target.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                raise ValueError("OpenVoice integrity check failed")


def install():
    from .secure_https import https_urlopen

    dest = root()
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() or dest.is_symlink():
        raise FileExistsError("Choose an empty installation path")
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        stage = Path(temp)
        for name, digest in FILES.items():
            remote = (MODEL if name in ("config.json", "checkpoint.pth") else SOURCE) + name
            path = stage / name
            path.parent.mkdir(exist_ok=True)
            with https_urlopen(remote, timeout=180) as src, path.open("xb") as out:
                while data := src.read(1024**2):
                    if out.tell() + len(data) > (132000000 if name.endswith(".pth") else 1024**2):
                        raise ValueError("Download too large")
                    out.write(data)
            with path.open("rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != digest:
                    raise ValueError("Unexpected OpenVoice digest for " + name)
        stage.rename(dest)


def read_audio(path, reference=False):
    import numpy as np
    import soundfile as sf
    from scipy.signal import resample_poly
    import math

    with sf.SoundFile(path) as f:
        if f.format not in {"WAV", "FLAC", "WAVEX"} or f.channels not in (1, 2) or not 8000 <= f.samplerate <= 96000:
            raise ValueError("Use mono or stereo WAV or FLAC")
        if not (3 if reference else 0.3) <= len(f) / f.samplerate <= (30 if reference else 600):
            raise ValueError("Reference 3–30 s, source 0.3–600 s")
        audio = f.read(dtype="float32", always_2d=True).mean(axis=1)
        divisor = math.gcd(RATE, f.samplerate)
        signal = resample_poly(audio, RATE // divisor, f.samplerate // divisor)
    if not np.isfinite(signal).all() or np.std(signal) < 0.0005 or np.max(np.abs(signal)) > 4:
        raise ValueError("Invalid or silent audio")
    if reference and np.count_nonzero(np.abs(signal) > 0.002) < RATE // 2:
        raise ValueError("Reference too sparse")
    return signal / max(1, float(np.max(np.abs(signal))))


def load_network(folder, backend):
    from app import rc_profile
    if rc_profile.locked():
        if not (sys.flags.no_site and sys.flags.isolated and sys.flags.dont_write_bytecode
                and rc_profile.runtime_digest(Path(sys.path[-1])) == rc_profile.RUNTIME):
            raise ValueError("Isolated, pinned voice runtime required")
        rc_profile.check_performance_policy("openvoice-v2")
        rc_profile.verify(folder, FILES)
        if (any(p.is_symlink() or (p.is_file() and p.relative_to(folder).as_posix() not in FILES)
                for p in folder.rglob("*")) or any(k.split(".")[0] == "openvoice" for k in sys.modules)):
            raise ValueError("Unexpected OpenVoice runtime content")
    import torch

    if backend == "rocm" and not (torch.version.hip and torch.cuda.is_available()):
        raise RuntimeError("ROCm unavailable")
    device = "cuda" if backend == "rocm" else "cpu"
    torch.set_num_threads(min(4, torch.get_num_threads()))
    # The upstream helper is also a regular eager function on post-TorchScript builds.
    sys.path.insert(0, str(folder))
    eager = not hasattr(torch.jit, "script")
    if eager:
        torch.jit.script = lambda fn: fn
    try:
        from openvoice.models import SynthesizerTrn
    finally:
        if eager:
            del torch.jit.script
        sys.path.pop(0)
    conf = json.loads((folder / "config.json").read_text())
    model = SynthesizerTrn(0, 513, n_speakers=0, **conf["model"])
    state = torch.load(folder / "checkpoint.pth", map_location="cpu", weights_only=True)
    model.load_state_dict(state["model"], strict=True)
    return model.eval().to(device), device


def retain_pitch(source, converted, amount=0.75):
    """Apply the converted spectral envelope to the source excitation.

    Real cepstral low-pass smoothing removes the harmonic comb before
    dividing spectra. Positive real gains retain the phase of each input
    bin. Bound the gain to limit noise amplification in quiet regions.
    """
    import numpy as np
    from scipy import fft, signal

    size, hop = 1024, 128
    taper = np.clip((0.0025 - np.arange(size // 2 + 1) / RATE) / 0.0015, 0, 1).astype("float32")
    taper[0] = 0

    def spectral(x):
        return signal.stft(x, fs=RATE, nperseg=size, noverlap=size - hop)[2]

    def envelope(x):
        mag = np.abs(x)
        cep = fft.irfft(np.log(np.maximum(mag, mag.max(axis=0) * 0.0005 + 1e-8)), axis=0)
        cep[size // 2 + 1 :] = 0
        cep[1 : size // 2] *= 2
        cep[: size // 2 + 1] *= taper[:, None]
        return fft.rfft(cep, axis=0).real

    x = spectral(source)
    y = spectral(converted)
    ratio = np.exp(np.clip((envelope(y) - envelope(x)) * amount, -2.3, 2.3))
    moved = x * ratio

    def rms(z):
        return np.sqrt(np.mean(np.abs(z) ** 2, axis=0))

    moved *= np.clip(rms(x) / (rms(moved) + 1e-8), 0.25, 4)
    return signal.istft(moved, fs=RATE, nperseg=size, noverlap=size - hop)[1][: len(source)]


def convert(model, device, source, reference, strength=1.0, preserve_pitch=True):
    """Use one source identity across overlapping windows. Crop at sample boundaries."""
    import torch
    import numpy as np

    window = torch.hann_window(1024, device=device)

    def spectrum(signal):
        x = torch.as_tensor(signal, dtype=torch.float32, device=device).reshape(1, -1)
        pad = (-x.shape[1]) % 256
        x = torch.nn.functional.pad(x, (384, 384 + pad), mode="reflect")
        stft = torch.stft(x, 1024, hop_length=256, window=window, center=False, return_complex=True)
        return (stft.abs().square() + 1e-6).sqrt()

    def embedding(signal):
        return model.ref_enc(spectrum(signal).transpose(1, 2)).unsqueeze(-1)

    with torch.inference_mode():
        torch.manual_seed(426)
        span = RATE * 12
        pos = max(0, min(len(source) - span, int(np.argmax(np.abs(source))) - span // 2))
        src = embedding(source[pos : pos + span])
        target = embedding(reference)
        dst = src.lerp(target, strength)
        audio = np.zeros_like(source)
        step = RATE * 10
        overlap = RATE // 4
        for start in range(0, len(source), step):
            left = max(0, start - overlap)
            right = min(len(source), start + step + overlap)
            fragment = source[left:right]
            padded = np.pad(fragment, (0, max(0, RATE - len(fragment))))
            spec = spectrum(padded)
            lengths = torch.tensor([spec.shape[-1]], device=device)
            result = (
                model.voice_conversion(spec, lengths, sid_src=src, sid_tgt=dst, tau=0.3)[0][0, 0]
                .cpu()
                .numpy()[: len(fragment)]
            )
            if preserve_pitch:
                result = retain_pitch(fragment, result, 0.75 * strength)
            if start:
                size = min(2 * overlap, len(fragment))
                ramp = np.linspace(0, 1, size, dtype=np.float32)
                result[:size] *= ramp
                audio[left : left + size] *= 1 - ramp
            audio[left:right] += result
        if not np.isfinite(audio).all() or np.std(audio) < 1e-5:
            raise ValueError("Invalid voice conversion")
        audio *= min(0.94 / max(float(np.max(np.abs(audio))), 1e-6), 3.0)
        encoded = embedding(audio[pos : pos + span])

        def similarity(a, b):
            return float(torch.nn.functional.cosine_similarity(a, b, dim=1).item())

        return audio, dict(before=similarity(src, target), after=similarity(encoded, target))


def execute(folder, backend, strength, preserve_pitch):
    # The CLI is an entry point too. Recompute the manifest in the isolated
    # interpreter before importing any non-standard package.
    if not __package__:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from app.rc_profile import check_performance_policy, locked, runtime_digest, RUNTIME

    private = locked()
    if private and not (
        sys.flags.no_site
        and sys.flags.isolated
        and sys.flags.dont_write_bytecode
        and runtime_digest(Path(sys.path[-1])) == RUNTIME
    ):
        raise ValueError("Isolated, pinned voice runtime required")
    if private:
        check_performance_policy("openvoice-v2")
    import soundfile as sf
    from scipy.signal import resample_poly

    src = read_audio("source.wav")
    ref = read_audio("reference.wav", True)
    with tempfile.TemporaryDirectory() as temp:
        verified_copy(folder, Path(temp))
        if private or locked():
            check_performance_policy("openvoice-v2")
        net, device = load_network(Path(temp), backend)
        pcm, metrics = convert(net, device, src, ref, strength, preserve_pitch)
        converted = resample_poly(pcm, 320, 147).clip(-0.99, 0.99)
        if private or locked():
            check_performance_policy("openvoice-v2")
        sf.write("converted.wav", converted, 48000, subtype="PCM_24")
        print(json.dumps(metrics))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--install", action="store_true", help="Install verified MIT OpenVoice V2 code and weights")
    parser.add_argument("--worker", type=Path)
    parser.add_argument("--device", choices=("cpu", "rocm"), default="cpu")
    parser.add_argument("--raw", action="store_true")
    parser.add_argument("--strength", type=float, default=1.0)
    args = parser.parse_args()
    if args.install:
        install()
    elif args.worker and 0 < args.strength <= 1:
        try:
            execute(args.worker, args.device, args.strength, not args.raw)
        except RuntimeError as exc:
            if str(exc) == "ROCm unavailable":
                raise SystemExit(11) from exc
            raise
        except ImportError as exc:
            raise SystemExit(12) from exc
    else:
        parser.print_help()
