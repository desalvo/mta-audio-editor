"""Fixed adapter identities for configurable inference entry points.

An executable flag, a label or an operator-supplied digest cannot prove which
checkpoint arbitrary code loads. Only the installed MTA integration for a kind
is admitted here. Its loader still owns checkpoint and current-policy checks.
This is not confinement against an administrator who can replace installed code.
"""
from pathlib import Path
import json
import os
import re
import stat
import sys


UNIFIED_KINDS = frozenset({
    'whisper', 'chords-ml', 'demucs', 'drumsep', 
    'backing-vocals', 'markers',
})
ACE_KINDS = frozenset({'ace-step', 'arranger', 'remix'})
MANAGED_RUNTIME_ROOT = Path('/opt/mta')
MANAGED_RUNTIME_OWNER = 0


def require_current_interpreter(value):
    """An operator override cannot introduce another executable/import context.

    The running installation is the trust root, not a digest supplied alongside
    an executable. Even another venv using the same binary changes imports.
    Managed runtime selection is separate and still requires loader review.
    """
    path = Path(value)
    if (getattr(sys, 'frozen', False) or not path.is_absolute()
            or str(path) != sys.executable or not path.is_file()):
        raise ValueError('Configured AI Python has no verified interpreter/import contract')
    return str(path)


def _ready_marker(pairs):
    value = dict(pairs)
    if len(value) != len(pairs):
        raise ValueError('Ambiguous managed runtime marker')
    return value


def _verify_venv(path, config_file):
    """Check the effective venv setting and the interpreter selected by a venv link."""
    settings = {}
    for line in config_file.read_text(encoding="utf-8").splitlines():
        key, separator, value = line.partition("=")
        key = key.strip().lower()
        if not separator or key not in {"home", "executable", "include-system-site-packages"}:
            continue
        if key in settings:
            raise ValueError("Ambiguous managed runtime configuration")
        settings[key] = value.strip()
    if settings.get("include-system-site-packages", "").lower() != "false":
        raise ValueError("Managed runtime must isolate system packages")
    if not path.is_symlink():
        return  # A venv created with --copies runs its installer-owned local binary.
    home = Path(settings.get("home", ""))
    target = path.resolve(strict=True)
    if not home.is_absolute():
        raise ValueError("Missing managed Python home")
    if "executable" in settings:
        executable = Path(settings["executable"])
        if not executable.is_absolute() or executable.resolve(strict=True) != target:
            raise ValueError("Managed Python differs from the recorded interpreter")
    elif target.parent != home.resolve(strict=True) or not re.fullmatch(r"python(?:3(?:\.[0-9]+)?)?", target.name):
        # Older venv configurations do not record the executable field.
        raise ValueError("Unexpected managed Python target")


def require_worker_interpreter(value, kind):
    """Accept the server Python or an installer-owned, group-matched venv.

    A managed venv is an operator trust boundary: ownership and the installer
    marker do not attest the integrity of every installed dependency.
    """
    try:
        return require_current_interpreter(value)
    except ValueError:
        pass
    from .rc_profile import locked
    if locked():
        raise ValueError('External worker interpreter outside private RC profile')
    from .ai_install_catalog import ENGINE_GROUPS
    path = Path(value)
    root = MANAGED_RUNTIME_ROOT
    group = ENGINE_GROUPS.get(kind)
    if os.name != 'posix' or group != 'audio' or not path.is_absolute():
        raise ValueError('Configured AI Python has no verified interpreter/import contract')
    try:
        relative = path.relative_to(root)
        parts = relative.parts
        if (len(parts) != 4 or not re.fullmatch(r'ai-[0-9a-f]{16}', parts[0])
                or parts[1:] != (group, 'bin', 'python')):
            raise ValueError('Unexpected managed runtime')
        folder = root / parts[0] / group
        marker = folder / '.mta-ai-ready.json'
        # Existing installations create python as a venv symlink. The containing
        # directories and marker, however, must never be writable by non-root.
        config_file = folder / 'pyvenv.cfg'
        for item in (root, root / parts[0], folder, folder / 'bin', marker, config_file):
            info = item.lstat()
            if stat.S_ISLNK(info.st_mode) or info.st_uid != MANAGED_RUNTIME_OWNER or info.st_mode & 0o022:
                raise ValueError('Unsafe managed runtime ownership')
        for file in (marker, config_file):
            info = file.lstat()
            if not stat.S_ISREG(info.st_mode) or info.st_size > 65536 or info.st_nlink != 1:
                raise ValueError('Invalid managed runtime metadata')
        binary_info = path.stat()
        if binary_info.st_uid != MANAGED_RUNTIME_OWNER or binary_info.st_mode & 0o022:
            raise ValueError('Unsafe managed runtime executable')
        data = json.loads(marker.read_text(encoding="utf-8"), object_pairs_hook=_ready_marker)
        if (not isinstance(data, dict) or data.get('group') != group
                or data.get('fingerprint') != parts[0][3:]
                or not path.is_file() or not os.access(path, os.X_OK)):
            raise ValueError('Invalid managed runtime marker')
        _verify_venv(path, config_file)
        return str(path)
    except (OSError, ValueError, TypeError, RuntimeError) as exc:
        raise ValueError('Configured AI Python has no verified interpreter/import contract') from exc


def supported_worker(kind: str, worker: Path) -> bool:
    """Bind kind to a fixed integration; never trust a matching basename alone."""
    from .rc_profile import locked
    if locked() and kind not in {'vocal-synthesis','vocal-harmony','drumsep','backing-vocals'}:
        return False
    from .studio_catalog import KINDS
    root = Path(__file__).resolve().parent
    worker = Path(worker)
    try:
        if not worker.is_absolute() or worker.is_symlink() or not worker.is_file():
            return False
        # Parent symlinks and ../aliases must not disguise a copied adapter.
        if worker != worker.resolve(strict=True):
            return False
        if kind in UNIFIED_KINDS:
            return worker == root / 'ai_unified_adapter.py'
        if kind in KINDS:
            return worker == root / 'ai_studio_adapter.py'
        if kind in ACE_KINDS:
            if worker == root / 'ace_step_http_worker.py':
                return True
            # Native bundles copy their ACE adapter and its sibling imports into
            # a managed directory. Every shipped sibling must still match; an
            # unchanged entry script beside substituted code is insufficient.
            from .ace_step_desktop_manager import home, _ADAPTER_FILES
            directory = home() / 'adapter'
            if worker != directory / 'ace_step_http_worker.py':
                return False
            for name in _ADAPTER_FILES:
                target = directory / name
                source = root / name
                if (target.is_symlink() or not target.is_file()
                        or target.resolve(strict=True) != target
                        or target.stat().st_nlink != 1
                        or target.stat().st_size != source.stat().st_size
                        or target.read_bytes() != source.read_bytes()):
                    return False
            return True
    except (OSError, ValueError, RuntimeError):
        return False
    return False


def deny_opaque_executor():
    """No generic executable-to-checkpoint protocol is supported yet."""
    from .model_license_policy import LicenseDenied
    raise LicenseDenied('Configured executable has no verified checkpoint loader contract; use a supported MTA integration')
