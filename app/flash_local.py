"""Private Flash. Isolate inference from installation, accounts and application secrets."""

import asyncio
import json
import os
from pathlib import Path
import signal
import sys
import tempfile
import threading
import time
from typing import Literal

from . import flash_install as managed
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

    if current_regime() != Regime.NON_COMMERCIAL or not managed.private():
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
            "SYSTEMROOT",
            "WINDIR",
            "USERPROFILE",
            "TEMP",
            "TMP",
            "LOCALAPPDATA",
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
        PYTHONDONTWRITEBYTECODE="1",
        PYTHONSAFEPATH="1",
        VLLM_NO_USAGE_STATS="1",
    )
    if getattr(sys, "frozen", False):
        env.pop("LD_LIBRARY_PATH", None)
        if os.environ.get("LD_LIBRARY_PATH_ORIG"):
            env["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH_ORIG"]
    body = json.dumps(song.options(), allow_nan=False).encode()
    with tempfile.TemporaryDirectory(prefix="mta-flash-") as directory:
        proc = await asyncio.create_subprocess_exec(
            str(python),
            "-I",
            "-B",
            str(worker),
            str(models),
            backend,
            cwd=directory,
            env=env,
            start_new_session=os.name == "posix",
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
                    if os.name == "nt":
                        if proc.returncode is None:
                            tool = Path(os.environ["SYSTEMROOT"]) / "System32" / "taskkill.exe"
                            stop = await asyncio.create_subprocess_exec(str(tool), "/PID", str(proc.pid), "/T", "/F")
                            if await stop.wait() and proc.returncode is None:
                                proc.kill()
                    else:
                        os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                await task


class Change(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    action: Literal["install", "enable", "disable", "remove", "cancel"]
    backend: Literal["cpu", "rocm", "mlx"] | None = None
    accepted: bool = False


class Report(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    message: str = Field(min_length=1, max_length=1000)


def session(request):
    from .auth import session_user

    row = session_user(request)
    if row is None:
        raise HTTPException(401, "Sign in to MTA")
    row = dict(row)
    if (
        row["id"] <= 0
        or not row.get("active")
        or not row.get("email_confirmed")
        or row["role"] not in ("admin", "user")
        or (row["role"] != "admin" and not (row.get("approved_at") and row.get("approved_by")))
    ):
        raise HTTPException(403, "Administrator approval required")
    return row["id"], row["role"] == "admin"


def still_admin(uid):
    from .auth import get_user

    row = get_user(uid)
    return bool(row and row["active"] and row["email_confirmed"] and row["role"] == "admin")


def register(app, actor=None):
    if actor:
        _routes(app, actor, "/api/native/vocal-flash", native_only=True)
        _routes(app, actor, "/api/vocal-flash")
    else:
        _routes(app, None, "/local/flash")


def _routes(app, actor, path, native_only=False):
    def authorize(request):
        if not actor:
            # The standalone app verifies Host, Origin and the random per-session token.
            return 0, True
        native = os.getenv("MTA_NATIVE_SINGLE_USER", "").lower() in {"true", "1", "yes", "on"}
        if native_only or native:
            if not native or not request.client or request.client.host not in ("127.0.0.1", "::1"):
                raise HTTPException(404, "Local native sessions only")
            if actor(request).get("role") != "admin" or request.headers.get("x-mta-request") != "1":
                raise HTTPException(403, "Native administrator required")
            return 0, True
        if request.headers.get("x-mta-request") != "1":
            raise HTTPException(403, "Request marker required")
        return session(request)

    def root():
        return managed.location(actor is None)

    def legacy(uid):
        # A manual path must never become a shared server backend.
        if not uid and not (root() / "install.json").exists():
            return config()
        return None

    @app.get(path)
    def status(request: Request):
        uid, admin = authorize(request)
        manual = legacy(uid)
        if manual:
            return {"configured": True, "backend": manual[2]}
        try:
            state = managed.status(root(), admin)
            state["shared"] = bool(uid)
            if uid and admin:
                messages = root() / "reports"
                if messages.is_symlink():
                    raise managed.InstallError("unsafe")
                state["reports"] = [managed.read(p) for p in sorted(messages.glob("*.json"))[:50]]
            return state
        except (OSError, ValueError, managed.InstallError) as exc:
            raise HTTPException(503, "Flash state unavailable") from exc

    @app.post(path + "/manage")
    def manage(request: Request, change: Change):
        uid, admin = authorize(request)
        if not admin:
            raise HTTPException(403, "Administrator required")
        if change.action == "install" and not (change.backend and change.accepted):
            raise HTTPException(422, "Confirm the private license and select a backend")
        try:
            managed.manage(root(), change.action, change.backend, uid, lambda: not uid or still_admin(uid))
            return {"ok": True}
        except managed.InstallError as exc:
            raise HTTPException(409, str(exc)) from exc
        except (OSError, ValueError) as exc:
            raise HTTPException(503, "Flash state unavailable") from exc

    @app.post(path + "/reports")
    def report(request: Request, body: Report):
        uid, _ = authorize(request)
        if not uid or not body.message.strip():
            raise HTTPException(403, "Server session required")
        folder = root() / "reports"
        if folder.is_symlink():
            raise HTTPException(503, "Reports unavailable")
        folder.mkdir(parents=True, mode=0o700, exist_ok=True)
        managed.write(folder / f"{uid}.json", {"user": uid, "message": body.message.strip(), "at": int(time.time())})
        return {"ok": True}

    @app.delete(path + "/reports/{reporter}")
    def resolve(request: Request, reporter: int):
        uid, admin = authorize(request)
        folder = root() / "reports"
        if not uid or not admin or folder.is_symlink():
            raise HTTPException(403, "Server administrator required")
        (folder / f"{reporter}.json").unlink(missing_ok=True)
        return {"ok": True}

    @app.post(path)
    async def submit(request: Request):
        uid, admin = authorize(request)
        folder = root()
        try:
            if not legacy(uid) and not managed.setting(folder):
                raise HTTPException(403, "Flash disabled")
        except (OSError, ValueError, managed.InstallError) as exc:
            raise HTTPException(503, "Flash state unavailable") from exc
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
            with managed.lock(folder):
                selected = legacy(uid) or await asyncio.to_thread(managed.setting, folder, verify=True)
                if not selected or not managed.private() or authorize(request) != (uid, admin):
                    raise HTTPException(403, "Flash disabled")
                wav = await render(request, song, selected)
                if not managed.private() or authorize(request) != (uid, admin):
                    raise HTTPException(403, "Flash disabled")
                return Response(wav, media_type="audio/wav", headers={"Cache-Control": "no-store"})
        except managed.InstallError as exc:
            raise HTTPException(409, str(exc)) from exc
        except (OSError, ValueError, RuntimeError) as exc:
            raise HTTPException(503, "Local Flash runtime unavailable") from exc
        finally:
            _gate.release()
