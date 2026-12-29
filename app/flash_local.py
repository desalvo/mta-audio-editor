"""Private, explicitly configured Flash 0.4.3. No hosted provider or model downloads."""

import asyncio
import json
import os
from pathlib import Path
import signal
import tempfile
import threading
import time
from typing import Literal

from fastapi import HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

_gate = threading.Lock()


class Song(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    caption: str = Field(min_length=1, max_length=1200)
    lyrics: str = Field(default="", max_length=4096)
    language: Literal["it", "en"]
    duration: float = Field(ge=1, le=600, allow_inf_nan=False)
    seed: int = Field(ge=0, le=2147483647)
    score: str = Field(default="", max_length=48000)
    chords: bool = True
    instrumental: bool = False
    accepted: Literal[True]

    def options(self):
        if not self.caption.strip() or len(self.caption) + len(self.lyrics) > 4096:
            raise ValueError("Check caption and lyrics")
        if self.score and not (self.score.startswith("X:1\n") and "\nK:" in self.score and "|" in self.score):
            raise ValueError("Invalid ABC")
        if not self.instrumental and not self.lyrics.strip():
            raise ValueError("Missing lyrics")
        return {
            "caption": self.caption,
            "lyrics": "" if self.instrumental else self.lyrics,
            "duration": self.duration,
            "seed": self.seed,
            "language": self.language,
            "music": True,
            "abc": True,
            "score": self.score,
            "score_chords": self.chords,
            "score_instrumental": self.instrumental,
        }


def config():
    from .rc_profile import locked

    if locked():
        return None
    if os.name != "posix" or os.getenv("MTA_FLASH_LOCAL") != "noncommercial-reviewed":
        return None
    from .service_regime import Regime, current_regime

    if current_regime() != Regime.NON_COMMERCIAL:
        return None
    python = Path(os.getenv("MTA_FLASH_PYTHON", ""))
    models = Path(os.getenv("MTA_FLASH_MODELS", ""))
    backend = os.getenv("MTA_FLASH_BACKEND", "rocm")
    if (
        backend not in ("rocm", "cpu", "mlx")
        or not python.is_absolute()
        or not python.is_file()
        or not os.access(python, os.X_OK)
        or not models.is_absolute()
    ):
        return None
    dirs = ["dit", "decoder"] + (["lm-mlx-4bit", "drafter"] if backend == "mlx" else ["lm"])
    if not all(
        (models / d / "config.json").is_file()
        and (models / d / ("weights.safetensors" if d in ("dit", "decoder") else "model.safetensors")).is_file()
        for d in dirs
    ):
        return None
    return python, models, backend


def validate_wav(path):
    import soundfile as sf

    if not path.is_file() or path.is_symlink() or path.stat().st_size > 180_000_000:
        raise ValueError("Missing audio")
    info = sf.info(path)
    if info.format != "WAV" or info.samplerate != 48000 or info.channels != 2 or not 0 < info.duration <= 610:
        raise ValueError("Invalid audio")
    return path.read_bytes()


async def render(request, song, setting):
    python, models, backend = setting
    worker = Path(__file__).with_name("flash_worker.py")
    env = {
        k: v
        for k, v in os.environ.items()
        if k
        in {
            "HOME",
            "PATH",
            "LANG",
            "LC_ALL",
            "LD_LIBRARY_PATH",
            "ROCM_PATH",
            "ROCM_HOME",
            "HIP_VISIBLE_DEVICES",
            "ROCR_VISIBLE_DEVICES",
            "CUDA_VISIBLE_DEVICES",
            "HSA_OVERRIDE_GFX_VERSION",
            "TMPDIR",
        }
    }
    env.update(
        HF_HUB_OFFLINE="1",
        TRANSFORMERS_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        PYTHONNOUSERSITE="1",
        PYTHONUTF8="1",
        VLLM_NO_USAGE_STATS="1",
    )
    body = json.dumps(song.options(), allow_nan=False).encode()
    with tempfile.TemporaryDirectory(prefix="mta-flash-") as directory:
        proc = await asyncio.create_subprocess_exec(
            str(python),
            "-I",
            str(worker),
            str(models),
            backend,
            cwd=directory,
            env=env,
            start_new_session=True,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.DEVNULL,
        )
        task = asyncio.create_task(proc.communicate(body))
        deadline = time.monotonic() + 3600
        try:
            while not task.done():
                await asyncio.wait([task], timeout=0.5)
                if time.monotonic() > deadline or await request.is_disconnected():
                    raise HTTPException(408, "Local Flash session ended")
            await task
            if proc.returncode:
                raise HTTPException(
                    503,
                    {10: "Install acemusic 0.4.3", 11: "ROCm unavailable"}.get(
                        proc.returncode, "Local Flash failed. Check dependencies, text and model files."
                    ),
                )
            return await asyncio.to_thread(validate_wav, Path(directory) / "song.wav")
        finally:
            if proc.returncode is None or proc.returncode:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                await task


def register(app, actor=None):
    path = "/api/native/vocal-flash" if actor else "/local/flash"

    def authorize(request):
        if actor:
            if (
                os.getenv("MTA_NATIVE_SINGLE_USER", "").lower() != "true"
                or not request.client
                or request.client.host not in ("127.0.0.1", "::1")
            ):
                raise HTTPException(404, "Local native sessions only")
            if actor(request).get("role") != "admin" or request.headers.get("x-mta-request") != "1":
                raise HTTPException(403, "Native administrator required")

    @app.get(path)
    def status(request: Request):
        authorize(request)
        setting = config()
        return {"configured": bool(setting), "backend": setting[2] if setting else None}

    @app.post(path)
    async def submit(request: Request):
        authorize(request)
        setting = config()
        if not setting:
            raise HTTPException(403, "Flash disabled")
        data = bytearray()
        async for part in request.stream():
            if len(data) + len(part) > 128 * 1024:
                raise HTTPException(413, "Request too large")
            data.extend(part)
        try:
            song = Song.model_validate_json(bytes(data))
            song.options()
        except ValueError as exc:
            raise HTTPException(422, "Check lyrics, duration, score and consent") from exc
        if not _gate.acquire(blocking=False):
            raise HTTPException(409, "Flash busy")
        try:
            wav = await render(request, song, setting)
            return Response(wav, media_type="audio/wav", headers={"Cache-Control": "no-store"})
        except (OSError, ValueError, RuntimeError) as exc:
            raise HTTPException(503, "Local Flash runtime unavailable") from exc
        finally:
            _gate.release()
