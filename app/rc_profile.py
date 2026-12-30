"""Admission for the reviewed non-commercial RC installation.

The installed application, OS and Python standard library form the trust root.
No operator-provided hash, URL, service label or local path grants new rights.
"""

import hashlib
import json
import os
from pathlib import Path
import sys

GM = {
    "FluidR3_GM.sf2": "74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0",
    "FluidR3-COPYING.txt": "8ef830b65c97a976b86e34bb5fde08d99dfb1db13c4149b5b20bc837ac6c4568",
    "FluidR3-README.txt": "2f92d462684629f207e43815115b79d7f1ce130d30ca8792b7d82b398a8306f9",
}
RUNTIME = "bfec401bbc16a6b9aaebe840b84ce3b486a39a84ae37709665e6db4288c47afb"
ALLOWED = frozenset({"mta-analysis", "openvoice-v2"})
_CHANNEL = Path(__file__).resolve().parents[1] / "RELEASE_CHANNEL"


def locked():
    packaged = _CHANNEL.is_file() and _CHANNEL.read_text(encoding="utf-8").strip().lower() in {
        "rc",
        "release-candidate",
    }
    return (
        packaged
        or bool(os.getenv("MTA_RC_PROFILE", ""))
        or os.getenv("MTA_RELEASE_CHANNEL", "").strip().lower() in {"rc", "release-candidate"}
    )


def require_private():
    from .service_regime import Regime, current_regime
    from .model_license_policy import LicenseDenied, commercial_service_enabled

    if (
        os.getenv("MTA_RC_PROFILE", "private") != "private"
        or current_regime() != Regime.NON_COMMERCIAL
        or commercial_service_enabled()
    ):
        raise LicenseDenied("Private RC profile required")


def reject_unreviewed_weights():
    """A managed asset or operator policy label cannot extend the reviewed installation."""
    if locked():
        from .model_license_policy import LicenseDenied

        raise LicenseDenied("External weights outside reviewed private RC profile")


def check_plan(kind, plan):
    from .model_license_policy import LicenseDenied

    if not locked():
        return
    require_private()
    settings = plan.get("settings", {})
    if (
        kind == "vocal-synthesis"
        and isinstance(settings, dict)
        and settings.get("backend") == "mta-guide"
        and not any(settings.get(k) for k in ("neural_bank", "neural_banks", "voice_banks"))
        and isinstance(settings.get("conversion", {}), dict)
        and not settings.get("conversion", {}).get("asset_id")
    ):
        return
    if kind == "vocal-harmony" or (kind == "drumsep" and plan.get("model") == "dsp"):
        return
    if kind == "backing-vocals" and plan.get("model") == "ffmpeg-center-side":
        return
    raise LicenseDenied("Executor outside reviewed private RC profile: " + str(kind))


def digest(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError("Missing or linked RC file: " + path.name)
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify(root, expected):
    if not root.is_absolute() or root.is_symlink() or not root.is_dir():
        raise ValueError("Missing RC installation")
    for name, pin in expected.items():
        path = root / name
        if not path.resolve().is_relative_to(root.resolve()) or digest(path) != pin:
            raise ValueError("RC file changed: " + name)
    return dict(expected)


def runtime_digest(root):
    """Cover native extensions, data files, metadata and additions, including bytecode."""
    if not root.is_absolute() or not root.is_dir() or root.is_symlink():
        raise ValueError("Reviewed isolated dependency directory required")
    entries = []

    def failed(exc):
        raise exc

    for folder, dirs, files in os.walk(root, onerror=failed):
        if any((Path(folder) / d).is_symlink() for d in dirs):
            raise ValueError("Linked RC module directory")
        for f in files:
            path = Path(folder) / f
            entries.append((path.relative_to(root).as_posix(), digest(path)))
    return hashlib.sha256(json.dumps(sorted(entries), separators=(",", ":")).encode()).hexdigest()


_PERFORMANCE_ADMISSION = "MTA_RC_PERFORMANCE_ADMISSION"


def performance_policy(model):
    """Bind the parent and child to the same effective private policy and authority."""
    from .model_license_policy import evaluate_model
    from .runtime_paths import policy_paths

    if not locked():
        raise ValueError("Missing private performance profile")
    root, database = policy_paths()
    if not root.is_absolute() or database != root / "auth.sqlite3":
        raise ValueError("Unrecognised performance policy location")
    decision = evaluate_model(model)
    identity = [str(root), str(database), sys.executable, decision.model_id, decision.mode, decision.policy_sha256]
    return {
        "MTA_RC_PROFILE": "private",
        "MTA_DATA_DIR": str(root),
        _PERFORMANCE_ADMISSION: hashlib.sha256(json.dumps(identity, separators=(",", ":")).encode()).hexdigest(),
    }


def check_performance_policy(model):
    """Check current permission again. The fingerprint alone never grants rights."""
    if not os.environ.get(_PERFORMANCE_ADMISSION) or not os.environ.get("MTA_DATA_DIR"):
        raise ValueError("Missing private performance admission")
    if os.environ[_PERFORMANCE_ADMISSION] != performance_policy(model)[_PERFORMANCE_ADMISSION]:
        raise ValueError("Performance policy changed since admission")


def voice_command(python, root, *, worker_env=None):
    """Use only the current authenticated application interpreter and a pinned offline tree."""
    from .tone_clone import FILES
    from .ai_adapter_identity import require_current_interpreter

    admission = performance_policy("openvoice-v2")
    require_current_interpreter(python)
    verify(root, FILES)
    packages = Path(os.getenv("MTA_RC_VOICE_DEPS", ""))
    if runtime_digest(packages) != RUNTIME:
        raise ValueError("RC voice dependencies changed")
    if worker_env is not None:
        worker_env.update(admission)
    # Do not evaluate .pth files, sitecustomize or an operator-provided command.
    return [
        python,
        "-I",
        "-S",
        "-B",
        "-c",
        "import sys,runpy;sys.path.append(sys.argv.pop(1));sys.argv.pop(0);runpy.run_path(sys.argv[0],run_name='__main__')",
        str(packages),
    ]


def inventory():
    from .tone_clone import FILES, root
    from .gm_instruments import bank_path

    if not locked():
        raise ValueError("Set MTA_RC_PROFILE=private")
    require_private()
    path = bank_path("fluidr3-gm")
    voice_command(os.getenv("MTA_OPENVOICE_PYTHON", sys.executable), root())
    return {
        "schema": 1,
        "profile": "private",
        "openvoice-v2": verify(root(), FILES),
        "fluidr3-gm": verify(path.parent, GM),
        "voice_runtime": RUNTIME,
        "unlisted_weights": "denied",
    }


if __name__ == "__main__":
    print(json.dumps(inventory(), indent=2, sort_keys=True))
