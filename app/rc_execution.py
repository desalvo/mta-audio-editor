"""Private, weightless worker boundary. Only installed code may define the seal.

Measure with the dedicated venv's Python -I -S -B app/rc_execution.py --measure.
The application installer reviews the inventory and ships RC_WORKER.json in
the read-only application root. No online enrollment or request-provided pins.
"""

import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
SEAL = ROOT / "RC_WORKER.json"
ADAPTERS = {
    "vocal-harmony": "ai_studio_adapter.py",
    "vocal-synthesis": "ai_studio_adapter.py",
    "drumsep": "ai_unified_adapter.py",
    "backing-vocals": "ai_unified_adapter.py",
}


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("ascii")


def identity(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def dependencies():
    prefix = Path(sys.executable).parent.parent
    if not (prefix / "pyvenv.cfg").is_file() or prefix != prefix.resolve(strict=True):
        raise ValueError("Dedicated installed Python environment required")
    version = f"python{sys.version_info.major}.{sys.version_info.minor}"
    root = prefix / ("Lib" if os.name == "nt" else f"lib/{version}") / "site-packages"
    if root != root.resolve(strict=True):
        raise ValueError("Linked worker dependency directory")
    return root


def measure():
    from app.rc_profile import digest, runtime_digest

    python = Path(sys.executable)
    packages = dependencies()
    ffmpeg = shutil.which("ffmpeg")
    tool = Path(ffmpeg).resolve(strict=True) if ffmpeg else None
    return {
        "schema": "mta-private-worker-1",
        "executable": str(python),
        "binary": digest(python.resolve(strict=True)),
        "configuration": digest(python.parent.parent / "pyvenv.cfg"),
        "packages": runtime_digest(packages),
        "ffmpeg": [str(tool), digest(tool)] if tool else None,
        "app": identity({p.relative_to(ROOT).as_posix(): digest(p) for p in (ROOT / "app").rglob("*.py")}),
    }


def installed(kind):
    if kind not in ADAPTERS or SEAL.is_symlink() or not SEAL.is_file() or SEAL.stat().st_size > 4096:
        raise ValueError("Missing installed private worker review")
    measured = measure()
    if SEAL.read_bytes().strip() != canonical(measured):
        raise ValueError("Private worker runtime differs from installed review")
    if kind == "backing-vocals" and not measured["ffmpeg"]:
        raise ValueError("Missing reviewed FFmpeg")
    return identity(measured)


def command(kind, worker, python):
    """Return argv and the independent parent measurement, before a ledger claim."""
    from .rc_profile import locked, require_private
    from .ai_adapter_identity import require_current_interpreter, supported_worker

    if not locked():
        return ([python, "-I", str(worker)] if worker.suffix == ".py" else [str(worker)]), None
    require_private()
    if not supported_worker(kind, worker) or worker.name != ADAPTERS.get(kind):
        raise ValueError("Unsupported private worker")
    require_current_interpreter(python)
    stamp = installed(kind)
    return [python, "-I", "-S", "-B", str(Path(__file__).resolve()), kind, stamp], stamp


def finish(directory, kind, expected):
    """Bind the final result to the successful child, never just a request header."""
    from .ai_worker_artifacts import _read_private_file
    from .rc_profile import locked, require_private, digest

    if expected is None:
        if locked():
            raise ValueError("Unsealed private worker")
        return
    require_private()
    if not locked() or _read_private_file(directory / ".rc-executed", 128) != identity(
        [kind, expected, digest(directory / "request.json"), digest(directory / "output.manifest.json")]
    ).encode():
        raise ValueError("Missing or mismatched private execution receipt")


def guard_flags():
    from .rc_profile import locked
    return ["-I", "-S", "-B"] if locked() else ["-I"]


def guard_dependencies():
    # Standalone supervisors can run without site. Durable guards need the
    # installed application dependencies to recheck the original owner.
    if sys.flags.no_site:
        sys.path.append(str(dependencies()))


def execute(kind, expected, *args):
    from app.rc_profile import locked, digest
    from app.studio_offline_runner import activate

    if not locked() or installed(kind) != expected:
        raise ValueError("Private runtime changed before worker start")
    if len(args) != 4 or args[::2] != ("--request", "--output"):
        raise ValueError("Invalid private worker arguments")
    directory = Path.cwd()
    if Path(args[1]) != directory / "request.json" or Path(args[3]) != directory / "preview.wav":
        raise ValueError("Unexpected private workspace")
    activate()
    sys.path.append(str(dependencies()))
    from app.ai_execution_policy import verify_plan
    from app.ai_remote_transport import _unique_pairs

    request = directory / "request.json"
    initial = digest(request)
    plan = json.loads(request.read_bytes(), object_pairs_hook=_unique_pairs)
    if plan.get("kind") != kind:
        raise ValueError("Private worker kind mismatch")
    adapter = ROOT / "app" / ADAPTERS[kind]
    sys.argv = [str(adapter), *args]
    runpy.run_path(str(adapter), run_name="__main__")
    verify_plan(plan)
    if initial != digest(request) or not locked() or identity(json.loads(SEAL.read_bytes())) != expected:
        raise ValueError("Private worker changed during execution")
    with (directory / ".rc-executed").open("xb") as receipt:
        receipt.write(identity([kind, expected, initial, digest(directory / "output.manifest.json")]).encode())


if __name__ == "__main__":
    if not (sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode):
        raise SystemExit("Run with -I -S -B")
    # A regular file cannot contain a cache tree. Ignore stale application
    # bytecode even when the checkout was also used for development.
    sys.pycache_prefix = str(Path(__file__).resolve())
    sys.path.insert(0, str(ROOT))
    if sys.argv[1:] == ["--measure"]:
        print(canonical(measure()).decode())
    else:
        execute(*sys.argv[1:])
