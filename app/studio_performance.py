"""Private Vocal Studio instruments, choir and local voice transfer."""

import asyncio
import multiprocessing
import os
from pathlib import Path
import sys
import tempfile
import threading

from fastapi import HTTPException, Request, Response

from . import studio_extensions, studio_instruments, tone_clone
from .model_license_policy import LicenseDenied, evaluate_model
from .service_regime import Regime, current_regime
from .voice_profiles import library

_gate = threading.Lock()
MIB = 1024**2


def _worker(payload, folder, standalone, admission):
    from .rc_profile import check_performance_policy, locked

    try:
        # Only the spawned child changes its environment. A desktop parent can
        # have a different active data root from the shell that launched it.
        if admission:
            if set(admission) != {"MTA_RC_PROFILE", "MTA_DATA_DIR", "MTA_RC_PERFORMANCE_ADMISSION"}:
                raise LicenseDenied("Invalid private performance admission")
            os.environ.update(admission)
        private = locked()
        if private:
            check_performance_policy("mta-analysis")
        job = studio_instruments.Render.model_validate_json(payload)
        data = studio_instruments.bounce(job, standalone)
        if private or locked():
            check_performance_policy("mta-analysis")
        (folder / "mix.wav").write_bytes(data)
    except LicenseDenied:
        (folder / "denied").touch()
    except (ValueError, RuntimeError, OSError):
        (folder / "failed").touch()


def _runtime():
    python = os.getenv("MTA_OPENVOICE_PYTHON", "" if getattr(sys, "frozen", False) else sys.executable)
    if not Path(python).is_absolute() or not os.access(python, os.X_OK) or not Path(python).is_file():
        return None
    root = tone_clone.root()
    if not all((root / name).is_file() for name in tone_clone.FILES):
        return None
    from .rc_profile import locked, voice_command

    if locked():
        try:
            voice_command(python, root)
        except (ValueError, OSError):
            return None
    return python, root


async def _clone(folder, runtime, device, strength, preserve_pitch, admission):
    python, root = runtime
    env = {
        k: v
        for k, v in os.environ.items()
        if k
        in (
            "PATH",
            "HOME",
            "TMP",
            "TEMP",
            "SYSTEMROOT",
            "SystemRoot",
            "LD_LIBRARY_PATH",
            "ROCM_PATH",
            "HIP_VISIBLE_DEVICES",
            "ROCR_VISIBLE_DEVICES",
            "HSA_OVERRIDE_GFX_VERSION",
            "CUDA_VISIBLE_DEVICES",
            "USERPROFILE",
            "LOCALAPPDATA",
        )
    }
    env.update(OMP_NUM_THREADS="4", OPENBLAS_NUM_THREADS="1")
    from .rc_profile import locked, voice_command

    command = [python, "-I"]
    if admission or locked():
        command = await asyncio.to_thread(voice_command, python, root, worker_env=env)
        if not admission or any(env.get(k) != v for k, v in admission.items()):
            raise LicenseDenied("Private voice policy changed before worker start")
        env.pop("LD_LIBRARY_PATH", None)
    proc = await asyncio.create_subprocess_exec(
        *command,
        str(Path(tone_clone.__file__).resolve()),
        "--worker",
        str(root),
        "--device",
        device,
        "--strength",
        str(strength),
        *([] if preserve_pitch else ["--raw"]),
        cwd=folder,
        env=env,
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        status = await asyncio.wait_for(proc.wait(), timeout=900)
        if status == 11:
            raise HTTPException(503, "OpenVoice V2 · ROCm unavailable. Check PyTorch HIP and access to /dev/kfd.")
        if status == 12:
            raise HTTPException(503, "OpenVoice V2 · check PyTorch, NumPy, SoundFile and SciPy in MTA_OPENVOICE_PYTHON")
        if status:
            raise HTTPException(
                422, "OpenVoice V2 · check reference (3–30 s), source (0.3–600 s), runtime, weights and device"
            )
    finally:
        if proc.returncode is None:
            proc.kill()
            await proc.wait()
    return folder / "converted.wav"


async def _render(folder, payload, standalone, admission):
    # Isolate native libraries from the editor, including frozen distributions.
    child = multiprocessing.get_context("spawn").Process(target=_worker, args=(payload, folder, standalone, admission))
    child.start()
    try:
        await asyncio.to_thread(child.join, 600)
        if child.is_alive():
            raise HTTPException(408, "Render timed out")
        if (folder / "denied").exists():
            raise LicenseDenied("Performance permission revoked")
        if (folder / "failed").exists():
            raise HTTPException(422, "Check pitch range, lyrics, instrument bank and device")
        if child.exitcode:
            raise HTTPException(503, "Audio worker failed")
    finally:
        if child.is_alive():
            child.kill()
            await asyncio.to_thread(child.join)
        child.close()
    return folder / "mix.wav"


async def _inputs(request, folder, admission):
    if request.headers.get("x-voice-consent") != "yes":
        raise HTTPException(403, "Permission for this voice is required")
    try:
        length = int(request.headers.get("x-reference-bytes", "0"))
        strength = float(request.headers.get("x-voice-strength", "1"))
        device = request.headers.get("x-voice-device", "cpu")
        mode = request.headers.get("x-voice-pitch", "guide")
        if mode not in ("guide", "raw"):
            raise ValueError("Invalid pitch mode")
        if not (0 < length <= 24 * MIB and 0 < strength <= 1 and device in ("cpu", "rocm")):
            raise ValueError()
    except ValueError as exc:
        raise HTTPException(422, "Invalid voice settings") from exc
    runtime = await asyncio.to_thread(_runtime)
    if not runtime:
        raise HTTPException(503, "Install OpenVoice V2 locally")
    with (folder / "reference.wav").open("xb") as ref, (folder / "source.wav").open("xb") as src:
        async for part in request.stream():
            if src.tell() + ref.tell() + len(part) > length + 150 * MIB:
                raise HTTPException(413, "Source limit 150 MiB")
            count = min(len(part), length - ref.tell())
            ref.write(part[:count])
            src.write(part[count:])
        if not src.tell():
            raise HTTPException(422, "Missing voice audio")
    return await _clone(folder, runtime, device, strength, mode == "guide", admission)


def register(app, actor=None):
    base = "/api/vocal-performance" if actor else "/local/performance"

    def authorize(request):
        local = True
        if actor:
            user = actor(request)
            if request.headers.get("x-mta-request") != "1":
                raise HTTPException(403, "Editor session required")
            local = bool(
                user.get("role") == "admin"
                and os.getenv("MTA_NATIVE_SINGLE_USER", "").lower() == "true"
                and request.client
                and request.client.host in ("127.0.0.1", "::1")
            )
        if current_regime() != Regime.NON_COMMERCIAL:
            raise HTTPException(403, "Private non-commercial sessions only")
        return local

    def permitted(model):
        try:
            evaluate_model(model)
            return True
        except LicenseDenied:
            return False

    def manager(request):
        return actor is None or actor(request).get("role") == "admin"

    @app.post(base + "/section-midi")
    async def section_midi(request: Request):
        from .midi_smf import read_parts

        await asyncio.to_thread(authorize, request)
        data = bytearray()
        async for piece in request.stream():
            if len(data) + len(piece) > 8 * MIB:
                raise HTTPException(413, "MIDI exceeds 8 MiB")
            data.extend(piece)
        try:
            parts = await asyncio.to_thread(read_parts, bytes(data))
            lines = [p["notes"] for p in parts if p["notes"]]
            if len(lines) != 1 or len(lines[0]) > 1024:
                raise ValueError("Select one part")
            line = sorted(lines[0], key=lambda n: n.start_ms)
            if any(a.start_ms + a.duration_ms > b.start_ms + 0.01 for a, b in zip(line, line[1:])):
                raise ValueError("Select one melodic line")
            return line
        except (ValueError, TypeError, EOFError, OSError, IndexError, KeyError) as exc:
            raise HTTPException(422, "Invalid section MIDI") from exc

    @app.get(base + "/plugins/{name}")
    def get_package(name: str, request: Request):
        authorize(request)
        if name not in studio_extensions.CATALOG:
            raise HTTPException(404, "Unknown package")
        try:
            raw = studio_extensions.package(name)
        except (ValueError, OSError) as exc:
            raise HTTPException(503, "Package unavailable") from exc
        return Response(
            raw,
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{name}.mtaplug"', "Cache-Control": "no-store"},
        )

    @app.post(base + "/plugins/{name}/{action}")
    async def manage_plugin(name: str, action: str, request: Request):
        await asyncio.to_thread(authorize, request)
        if not await asyncio.to_thread(manager, request):
            raise HTTPException(403, "Administrator required")
        if name not in studio_extensions.CATALOG or action not in ("remove", "install", "import"):
            raise HTTPException(404, "Unknown plugin operation")
        data = bytearray()
        async for piece in request.stream():
            if len(data) + len(piece) > studio_extensions.LIMIT:
                raise HTTPException(413, "Package too large")
            data.extend(piece)
        if (action == "import") != bool(data):
            raise HTTPException(422, "Invalid package body")
        if not _gate.acquire(blocking=False):
            raise HTTPException(409, "Rendering")
        try:
            standalone = actor is None
            await asyncio.to_thread(
                studio_extensions.update, name, "install" if action == "import" else action, standalone, bytes(data)
            )
            return await asyncio.to_thread(studio_extensions.inventory, standalone)
        except (ValueError, OSError) as exc:
            raise HTTPException(422, "Check package version, integrity and storage") from exc
        finally:
            _gate.release()

    @app.get(base)
    def performance_catalog(request: Request):
        local = authorize(request)
        return {
            **studio_instruments.catalog(),
            "singers": library(),
            "plugins": studio_extensions.inventory(actor is None),
            "managePlugins": manager(request),
            "local": local,
            "clone": local and permitted("openvoice-v2") and bool(_runtime()),
            "use": "private-noncommercial",
        }

    @app.post(base + "/{action}")
    async def perform(action: str, request: Request):
        local = await asyncio.to_thread(authorize, request)
        if action not in ("render", "clone") or action == "clone" and not local:
            raise HTTPException(404, "Local desktop or standalone only")
        from .rc_profile import locked, performance_policy

        model = "openvoice-v2" if action == "clone" else "mta-analysis"
        if not await asyncio.to_thread(permitted, model):
            raise HTTPException(403, "Model disabled")
        if not _gate.acquire(blocking=False):
            raise HTTPException(409, "Rendering")
        try:
            admission = await asyncio.to_thread(performance_policy, model) if locked() else None
            with tempfile.TemporaryDirectory(prefix="mta-performance-") as raw:
                folder = Path(raw)
                if action == "clone":
                    result = await _inputs(request, folder, admission)
                else:
                    data = bytearray()
                    async for piece in request.stream():
                        if len(data) + len(piece) > 8 * MIB:
                            raise HTTPException(413, "Score too large")
                        data.extend(piece)
                    result = await _render(folder, bytes(data), actor is None, admission)
                wav = await asyncio.to_thread(result.read_bytes)
                still_local = await asyncio.to_thread(authorize, request)
                if action == "clone" and not still_local:
                    raise HTTPException(403, "Local voice access required")
                if admission or locked():
                    if not admission or admission != await asyncio.to_thread(performance_policy, model):
                        raise LicenseDenied("Private performance policy changed")
                elif not await asyncio.to_thread(permitted, model):
                    raise HTTPException(403, "Model disabled")
                return Response(wav, media_type="audio/wav", headers={"Cache-Control": "no-store"})
        except LicenseDenied as exc:
            raise HTTPException(403, "Model disabled") from exc
        except TimeoutError as exc:
            raise HTTPException(408, "Worker timed out") from exc
        except (OSError, RuntimeError, ValueError) as exc:
            raise HTTPException(503, "Check Vocal Studio installation") from exc
        finally:
            _gate.release()
