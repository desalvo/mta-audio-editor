"""Loopback-only single-user Vocal Studio. Start with python -m app.vocal_studio."""

import argparse
import json
from pathlib import Path
import secrets
import socket
import tempfile
import threading
import webbrowser

from fastapi import FastAPI, Request, HTTPException, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field

from .models import MidiNote, MusicPart
from .music_interchange import MusicResult
from .studio_score import Score
from .vocal_synthesis import Settings, render

STATIC = Path(__file__).parent / "static"


class Take(BaseModel):
    model_config = ConfigDict(extra="forbid")
    notes: list[MidiNote] = Field(min_length=1, max_length=10000)
    settings: Settings


def generate(take):
    if take.settings.backend not in ("mta-guide", "oddvoices", "diffsinger") or take.settings.conversion.asset_id:
        raise ValueError("Unsupported standalone engine")
    if take.settings.backend == "diffsinger" and not take.settings.neural_bank:
        raise ValueError("Select an admitted DiffSinger asset")
    score = Score(music=MusicResult(parts=[MusicPart(id="lead", name="Vocal Studio", notes=take.notes)]))
    with tempfile.TemporaryDirectory(prefix="mta-vocal-") as raw:
        out = Path(raw)
        render(score, take.settings.model_dump(), out)
        meta = json.loads((out / "singing.json").read_text())
        return (out / "voice-0.wav").read_bytes(), meta.get("device", "worker")


def build_app(token, port):
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    origin = f"http://127.0.0.1:{port}"
    busy = threading.Lock()

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        if request.headers.get("host") != origin[7:] or request.headers.get("origin", origin) != origin:
            return Response(status_code=403)
        if request.url.path.startswith("/local/"):
            value = request.headers.get("x-mta-vocal", "")
            if not secrets.compare_digest(value.encode(), token.encode()):
                return Response(status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; media-src blob:; frame-ancestors 'none'; base-uri 'none'"
        )
        return response

    @app.get("/")
    def index():
        return FileResponse(STATIC / "vocal_studio.html")

    @app.get("/static/{name}")
    def asset(name: str):
        if name not in (
            "arranger_artists.json",
            "vocal_blocks.js",
            "vocal_solos.js",
            "vocal_flash.js",
            "vocal_studio.js",
            "vocal_arranger.js",
            "vocal_studio.css",
        ):
            raise HTTPException(404)
        return FileResponse(STATIC / name)

    @app.get("/local/voices")
    def voices():
        from .vocal_banks import status
        from .studio_asset_registry import catalog

        from .voice_profiles import library

        return {"singers": library(), "voicebanks": status(), "managed_assets": catalog()}

    async def bounded(request, budget):
        data = bytearray()
        async for chunk in request.stream():
            if len(data) + len(chunk) > budget:
                raise HTTPException(413)
            data.extend(chunk)
        return bytes(data)

    @app.post("/local/midi")
    async def midi(request: Request):
        from .midi_smf import read_parts

        try:
            parts = read_parts(await bounded(request, 8 * 1024 * 1024))
            return [
                {"name": p["name"], "notes": sorted(p["notes"], key=lambda n: n.start_ms)} for p in parts if p["notes"]
            ]
        except (ValueError, TypeError, EOFError, OSError, IndexError, KeyError) as exc:
            raise HTTPException(422, "Invalid MIDI") from exc

    @app.post("/local/render")
    async def sing(request: Request):
        from starlette.concurrency import run_in_threadpool

        if not busy.acquire(blocking=False):
            raise HTTPException(409, "Rendering")
        try:
            take = Take.model_validate_json(await bounded(request, 4 * 1024 * 1024))
            data, device = await run_in_threadpool(generate, take)
            return Response(data, media_type="audio/wav", headers={"X-MTA-Device": device})
        except (RuntimeError, ValueError, OSError) as exc:
            raise HTTPException(422, str(exc)[:400]) from exc
        finally:
            busy.release()

    from .flash_local import register

    register(app)
    from .studio_performance import register as performance

    performance(app)

    return app


def check_device(request):
    """Render isolated sustained vowels on the requested device, without saving audio."""
    import time
    import io
    import numpy as np
    import soundfile as sf
    from .guide_singer import device_for

    device = device_for(request)
    report = {"device": request, "renders": []}
    if device is not None:
        import torch

        report.update(hip=torch.version.hip, torch=torch.__version__, gpu=torch.cuda.get_device_name(device))
    from .voice_profiles import VOICES

    for language in ("it", "en"):
        for voice in VOICES:
            take = Take(
                notes=[MidiNote(pitch=57, duration_ms=600)],
                settings=Settings(
                    backend="mta-guide",
                    language=language,
                    guide_voice=voice,
                    guide_device=request,
                    syllables=["la" if language == "it" else "sing"],
                ),
            )
            start = time.monotonic()
            data, actual = generate(take)
            elapsed = time.monotonic() - start
            pcm, rate = sf.read(io.BytesIO(data))
            peak = float(np.max(np.abs(pcm)))
            if actual != request or rate != 48000 or not np.isfinite(pcm).all() or not 0.001 < peak < 1:
                raise RuntimeError("Unexpected device or invalid PCM")
            report["renders"].append(dict(language=language, voice=voice, rate=rate, peak=peak, seconds=elapsed))
    return report


def sustained_frequency(data, rate=48000):
    """Diagnostic for the controlled repeated sustained-note fixture only."""
    from scipy.signal import correlate, find_peaks
    import numpy as np

    frequencies = []
    for i in range(8):
        x = data[round((i * 0.5 + 0.16) * rate) : round((i * 0.5 + 0.38) * rate)]
        corr = correlate(x, x, method="fft")[len(x) - 1 :]
        peaks = find_peaks(corr)[0]
        peaks = peaks[(peaks > rate / 400) & (peaks < rate / 115)]
        if len(peaks):
            frequencies.append(rate / peaks[np.argmax(corr[peaks])])
    if len(frequencies) < 6:
        raise RuntimeError("Too few stable test vowels")
    return float(np.median(frequencies))


async def check_clone(device):
    """Use only internally synthesized test voices. No embeddings or audio are kept."""
    import numpy as np
    import soundfile as sf
    from .model_license_policy import evaluate_model
    from .service_regime import Regime, current_regime
    from .studio_performance import _clone, _runtime

    if current_regime() != Regime.NON_COMMERCIAL:
        raise ValueError("Private non-commercial sessions only")
    evaluate_model("openvoice-v2")
    runtime = _runtime()
    if not runtime:
        raise RuntimeError("Install the local OpenVoice V2 converter first")

    def test_voice(voice, pitch, words, language):
        payload, _ = generate(
            Take(
                notes=[MidiNote(start_ms=i * 500, duration_ms=460, pitch=pitch) for i in range(len(words))],
                settings=Settings(
                    backend="mta-guide", language=language, guide_voice=voice, guide_device="cpu", syllables=words
                ),
            )
        )
        return payload

    report = {"converter": "OpenVoice V2", "device": device, "renders": []}
    with tempfile.TemporaryDirectory(prefix="mta-clone-check-") as raw:
        folder = Path(raw)
        for language, words in (("it", "la ne vo le mi so lu ce".split()), ("en", ["sing"] * 8)):
            src = test_voice("bruno", 54, words * 3, language)
            ref = test_voice("alba", 62, words, language)
            (folder / "source.wav").write_bytes(src)
            length = sf.info(folder / "source.wav").frames
            waveforms = []
            for sample in (src, ref):
                (folder / "reference.wav").write_bytes(sample)
                output = await _clone(folder, runtime, device, 1.0)
                data, rate = sf.read(output, dtype="float32")
                if (
                    rate != 48000
                    or abs(len(data) - length) > 3
                    or not np.isfinite(data).all()
                    or not 0.001 < np.max(np.abs(data)) < 1
                ):
                    raise RuntimeError("Invalid converter output")
                waveforms.append(data)
                output.unlink()
            difference = float(np.std(waveforms[1] - waveforms[0]))
            if difference < 0.0005:
                raise RuntimeError("No reference response")
            pitch = sustained_frequency(data)
            if abs(pitch - 185) > 4:
                raise RuntimeError("Pitch drift on sustained test note")
            report["renders"].append(
                dict(language=language, rate=rate, frames=len(data), reference_delta=difference, median_hz=pitch)
            )
    return report


def main():
    import uvicorn

    parser = argparse.ArgumentParser(description=__doc__, epilog="Optional local Flash · ACE Music https://acemusic.ai")
    parser.add_argument("--no-browser", action="store_true")
    checks = parser.add_mutually_exclusive_group()
    checks.add_argument("--check", choices=["cpu", "rocm"])
    checks.add_argument("--check-clone", choices=["cpu", "rocm"])
    args = parser.parse_args()
    if args.check_clone:
        import asyncio

        try:
            print(json.dumps(asyncio.run(check_clone(args.check_clone)), indent=2))
        except (ValueError, RuntimeError, ImportError, OSError, TimeoutError, HTTPException) as exc:
            print(json.dumps({"device": args.check_clone, "error": str(exc)}))
            raise SystemExit(2) from exc
        return
    if args.check:
        try:
            print(json.dumps(check_device(args.check), indent=2))
        except (ValueError, RuntimeError, ImportError, OSError) as exc:
            print(json.dumps({"device": args.check, "error": str(exc)}))
            raise SystemExit(2) from exc
        return
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        token = secrets.token_urlsafe(32)
        url = f"http://127.0.0.1:{port}/#{token}"
        print(url, flush=True)
        if not args.no_browser:
            threading.Timer(0.8, webbrowser.open, args=[url]).start()
        uvicorn.Server(uvicorn.Config(build_app(token, port), log_level="warning", proxy_headers=False)).run(
            sockets=[sock]
        )


if __name__ == "__main__":
    main()
