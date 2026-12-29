"""Small, offline, versioned DSP packages. Only approved bytes enter the render worker."""

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import tempfile

from .runtime_paths import application_data_root, native_data_root

CATALOG = {
    "tines": (
        "MTA Tines",
        ["Tremolo keys", "Bell keys", "Mellow keys", "Hammer keys"],
        "ea433a1956292c2598f0e066d52ab92517e79a4569c080b6f8266cad66e6d470",
    ),
    "reeds": (
        "MTA Reeds",
        ["Hollow reed", "Musette", "Soft pipe", "Wide harmonium"],
        "f1fefc713222baff3f65296002789e9b53e9427b3fdf22bf74095e815eb66470",
    ),
}
LIMIT = 32768


def base(standalone):
    if standalone and not os.getenv("MTA_DATA_DIR", "").strip():
        return native_data_root() / "studio-plugins"
    return application_data_root() / "studio-plugins"


def package(name):
    if name not in CATALOG:
        raise ValueError("Unknown package")
    title, programs, digest = CATALOG[name]
    code = (Path(__file__).parent / "studio_plugins" / (name + ".py")).read_text(encoding="utf-8")
    if hashlib.sha256(code.encode()).hexdigest() != digest:
        raise ValueError("Source integrity error")
    return json.dumps(
        dict(
            id=name,
            title=title,
            version="1.0",
            api=1,
            programs=programs,
            sha256=digest,
            license="EUPL-1.2",
            source=code,
        ),
        sort_keys=True,
    ).encode()


def target(name, standalone):
    if name not in CATALOG:
        raise ValueError("Unknown package")
    folder = base(standalone)
    path = folder / (name + ".mtaplug")
    if folder.is_symlink() or path.is_symlink():
        raise ValueError("Unexpected symbolic link")
    return path


def verified(name, standalone):
    path = target(name, standalone)
    if not path.is_file() or path.stat().st_size > LIMIT:
        raise ValueError("Missing or damaged plugin")
    with path.open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if raw != package(name):
        raise ValueError("Plugin integrity error")
    return json.loads(raw)


def inventory(standalone):
    plugins = []
    for name, (title, programs, _) in CATALOG.items():
        state = "available"
        try:
            if target(name, standalone).exists():
                verified(name, standalone)
                state = "installed"
            else:
                package(name)
        except (ValueError, OSError):
            state = "invalid"
        plugins.append(dict(id=name, title=title, programs=programs, state=state, version="1.0"))
    return plugins


def update(name, action, standalone, data=b""):
    path = target(name, standalone)
    if action == "remove":
        path.unlink(missing_ok=True)
        return
    if action != "install":
        raise ValueError("Unknown operation")
    raw = package(name)
    if data and data != raw:
        raise ValueError("Package does not match the reviewed version")
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        staged = Path(tmp) / "plugin"
        staged.write_bytes(raw)
        staged.replace(path)


def render(name, program, notes, rate, standalone):
    manifest = verified(name, standalone)
    if not 0 <= program < len(manifest["programs"]):
        raise ValueError("Unknown program")
    # Use a private snapshot. Never import from a writable package directory or its bytecode cache.
    with tempfile.TemporaryDirectory(prefix="mta-dsp-") as tmp:
        path = Path(tmp) / "instrument.py"
        path.write_bytes(manifest["source"].encode())
        spec = importlib.util.spec_from_file_location("mta_dsp_" + name, path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.render(notes, program, rate)
