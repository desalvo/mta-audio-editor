"""The server installer and the worker trust checks must agree."""
import json
import os
from pathlib import Path
import shutil
import subprocess

import pytest

from app import ai_adapter_identity as identity, ai_worker_registry as registry


@pytest.fixture
def installed(tmp_path, monkeypatch):
    if os.name != 'posix':
        pytest.skip('managed runtime is supported on POSIX')
    root = tmp_path / 'mta'
    monkeypatch.setattr(identity, 'MANAGED_RUNTIME_ROOT', root)
    monkeypatch.setattr(identity, 'MANAGED_RUNTIME_OWNER', os.getuid())
    result = {}
    for group in ('audio', 'sam'):
        folder = root / 'ai-0123456789abcdef' / group
        (folder / 'bin').mkdir(parents=True)
        python = folder / 'bin' / 'python'
        shutil.copyfile('/usr/bin/python3', python)
        python.chmod(0o755)
        (folder / 'pyvenv.cfg').write_text('home = /usr/bin\ninclude-system-site-packages = false\n')
        (folder / '.mta-ai-ready.json').write_text(json.dumps({
            'group': group, 'fingerprint': '0123456789abcdef', 'device': 'cpu'}))
        result[group] = python
    monkeypatch.setenv('MTA_AI_WORKER_ENABLED', 'true')
    monkeypatch.setenv('MTA_AI_UNIFIED_WORKERS_ENABLED', 'true')
    return result


@pytest.mark.parametrize(('kind', 'group'), [
    ('whisper', 'audio'), ('chords-ml', 'audio'), ('demucs', 'audio'),
    ('drumsep', 'audio'), ('markers', 'audio'), ('backing-vocals', 'audio'),
])
def test_installer_runtime_resolves_real_adapter(installed, monkeypatch, kind, group):
    monkeypatch.setenv('MTA_AI_WORKER_' + kind.upper().replace('-', '_') + '_PYTHON', str(installed[group]))
    assert registry.worker_python(kind) == str(installed[group])
    assert registry.resolve_worker(kind) == Path(identity.__file__).parent / 'ai_unified_adapter.py'


def test_wrong_group_or_tampered_marker_is_rejected(installed, monkeypatch):
    monkeypatch.setenv('MTA_AI_WORKER_WHISPER_PYTHON', str(installed['sam']))
    assert registry.resolve_worker('whisper') is None
    monkeypatch.setenv('MTA_AI_WORKER_WHISPER_PYTHON', str(installed['audio']))
    marker = installed['audio'].parents[1] / '.mta-ai-ready.json'
    marker.write_text('{}')
    assert registry.resolve_worker('whisper') is None


def test_writable_managed_folder_is_rejected(installed, monkeypatch):
    monkeypatch.setenv('MTA_AI_WORKER_WHISPER_PYTHON', str(installed['audio']))
    installed['audio'].parents[1].chmod(0o777)
    assert registry.resolve_worker('whisper') is None


def test_selected_managed_python_starts_in_its_own_venv(installed, monkeypatch):
    monkeypatch.setenv('MTA_AI_WORKER_WHISPER_PYTHON', str(installed['audio']))
    binary = registry.worker_python('whisper')
    result = subprocess.run([binary, '-I', '-c', 'import sys; print(sys.prefix)'],
                            check=True, capture_output=True, text=True)
    assert Path(result.stdout.strip()) == installed['audio'].parents[1]


@pytest.mark.parametrize("damage", ["duplicate", "case", "enabled", "home", "two-paths", "marker", "oversize", "linked", "pipe"])
def test_managed_runtime_rejects_ambiguous_or_nonregular_metadata(installed, damage):
    binary = installed["audio"]
    folder = binary.parents[1]
    config = folder / "pyvenv.cfg"
    marker = folder / ".mta-ai-ready.json"
    if damage == "marker":
        marker.write_text('{"group":"other",' + marker.read_text()[1:])
    elif damage == "oversize":
        marker.write_text(marker.read_text() + " " * 65536)
    elif damage == "linked":
        (folder / "other").hardlink_to(config)
    elif damage == "pipe":
        marker.unlink()
        os.mkfifo(marker)
    else:
        text = {
            "duplicate": "include-system-site-packages = true",
            "case": "Include-System-Site-Packages=TRUE",
            "enabled": "include-system-site-packages = true",
            "home": "HOME = /elsewhere",
            "two-paths": "executable = /one\nexecutable = /two",
        }[damage]
        config.write_text(("" if damage == "enabled" else config.read_text()) + text + "\n")
    with pytest.raises(ValueError, match="interpreter/import contract"):
        identity.require_worker_interpreter(binary, "whisper")


def test_managed_venv_uses_recorded_interpreter(installed):
    binary = installed["audio"]
    base = binary.parents[1]
    recorded = base / "python3.12"
    binary.rename(recorded)
    config = base / "pyvenv.cfg"
    config.write_text(f"home = {base}\ninclude-system-site-packages = false\nexecutable = {recorded}\n")
    binary.symlink_to(recorded)
    assert identity.require_worker_interpreter(binary, "whisper") == str(binary)
    other = base / "python3.13"
    shutil.copyfile(recorded, other)
    other.chmod(0o755)
    binary.unlink()
    binary.symlink_to(other)
    with pytest.raises(ValueError):
        identity.require_worker_interpreter(binary, "whisper")
    config.write_text("home = /missing\ninclude-system-site-packages = false\n")
    with pytest.raises(ValueError):
        identity.require_worker_interpreter(binary, "whisper")
    config.write_text(f"home = {base}\ninclude-system-site-packages = false\n")
    assert identity.require_worker_interpreter(binary, "whisper") == str(binary)
