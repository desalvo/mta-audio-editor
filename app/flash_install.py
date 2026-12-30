"""Opt-in Flash installer for private Early installations.

Only the application supplies the sources, hashes, Python versions and commands.
No project, request body, operator URL or hosted inference endpoint enters them.
"""

import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import stat
import subprocess
import tarfile
import tempfile
import time
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler
import zipfile

from . import platform_file_lock as locks
from .runtime_paths import native_data_root, policy_paths

MANIFEST = Path(__file__).with_name("flash_assets.json")
SOURCE = "https://codeload.github.com/ACE-Music/ACE-Music-V1-Flash/tar.gz/d97b8501184b23875ed4c2020cc124cb450aef24"
SOURCE_SHA = "1ec19a48b397b60cb7c3ae79042dbd30513aec205089592c4a88442e2694fd3d"
WEIGHTS = "https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/resolve/"
PLANS = {
    "Linux-x86_64": ("cpu", "rocm"),
    "Linux-aarch64": ("cpu",),
    "Windows-amd64": ("cpu",),
    "Darwin-arm64": ("mlx",),
}
SLOTS = ("a", "b")


def system():
    return platform.system() + "-" + platform.machine().lower()


def catalog():
    return json.loads(MANIFEST.read_bytes())


def models(backend):
    selected = ("lm-mlx-4bit/", "drafter/") if backend == "mlx" else ("lm/",)
    return {k: v for k, v in catalog()["models"].items() if k.startswith(("LICENSE", "decoder/", "dit/", *selected))}


def required(backend):
    return sum(size for size, _ in models(backend).values()) + (24 if backend == "rocm" else 4) * 1024**3


class InstallError(Exception):
    pass


def private():
    from .rc_profile import locked
    from .model_license_policy import commercial_service_enabled
    from .service_regime import current_regime, Regime

    try:
        if locked() or current_regime() != Regime.NON_COMMERCIAL:
            return False
        # Standalone installations can run without a server data volume. Avoid
        # trying to create /data/projects simply to inspect an absent policy.
        try:
            policy_paths()[0].stat()
        except FileNotFoundError:
            return True
        return not commercial_service_enabled()
    except (OSError, ValueError, RuntimeError):
        return False


def location(standalone):
    base = native_data_root() if standalone and not os.getenv("MTA_DATA_DIR") else policy_paths()[0]
    root = base / ".mta-flash"
    if root.is_symlink():
        raise InstallError("unsafe")
    return root


def lock(root):
    root.mkdir(exist_ok=True, parents=True, mode=0o700)
    path = root / "operation.lock"
    if root.is_symlink() or path.is_symlink():
        raise InstallError("unsafe")
    handle = path.open("a+b")
    try:
        locks.flock(handle.fileno(), locks.LOCK_EX | locks.LOCK_NB)
    except OSError as exc:
        handle.close()
        raise InstallError("busy") from exc
    return handle


def read(path):
    if path.is_symlink():
        raise InstallError("unsafe")
    if not path.exists():
        return {}
    if not path.is_file() or path.stat().st_size > 8192:
        raise InstallError("unsafe")
    value = json.loads(path.read_bytes())
    if not isinstance(value, dict):
        raise InstallError("unsafe")
    return value


def write(path, value):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        out.write(json.dumps(value, allow_nan=False).encode())
        out.flush()
        os.fsync(out.fileno())
    os.replace(out.name, path)


def check(url):
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    if (
        parsed.scheme != "https"
        or parsed.username
        or parsed.port not in (443, None)
        or not (
            host in ("files.pythonhosted.org", "huggingface.co", "codeload.github.com")
            or host.endswith((".huggingface.co", ".hf.co"))
        )
    ):
        raise InstallError("source")


class HTTPSOnly(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, dest, size, digest, progress):
    check(url)
    dest.parent.mkdir(parents=True, exist_ok=True)
    total = 0
    sha = hashlib.sha256()
    with build_opener(HTTPSOnly()).open(url, timeout=90) as stream, dest.open("xb") as out:
        while chunk := stream.read(1024 * 1024):
            total += len(chunk)
            if total > size:
                raise InstallError("integrity")
            sha.update(chunk)
            out.write(chunk)
            progress(total)
    if total != size or sha.hexdigest() != digest:
        raise InstallError("integrity")


def requirements(machine, backend):
    data = catalog()
    if backend not in PLANS.get(machine, ()):
        raise InstallError("unsupported")
    for path, digest, systems in data["wheels"]:
        if machine in systems or "all" in systems:
            yield f"https://files.pythonhosted.org/packages/{path} --hash=sha256:{digest}"
    if backend != "mlx":
        for key in ("rocm", "triton") if backend == "rocm" else (machine,):
            path, digest = data["torch"][key]
            yield f"https://download-r2.pytorch.org/whl/{path} --hash=sha256:{digest}"


def interpreter(slot):
    return slot / "env" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def environment():
    keys = {
        "PATH",
        "HOME",
        "LANG",
        "SYSTEMROOT",
        "WINDIR",
        "USERPROFILE",
        "APPDATA",
        "LOCALAPPDATA",
        "SSL_CERT_FILE",
        "HTTPS_PROXY",
        "HTTP_PROXY",
        "NO_PROXY",
        "https_proxy",
        "http_proxy",
        "no_proxy",
    }
    return {k: v for k, v in os.environ.items() if k in keys}


def install_runtime(slot, backend, tick):
    machine = system()
    pins = list(requirements(machine, backend))
    target = interpreter(slot)
    version = "3.14" if machine.startswith("Linux") else "3.13"
    with tempfile.TemporaryDirectory(dir=slot) as temp:
        stage = Path(temp)
        tick("python", 0)
        url, size, sha = catalog()["uv"][machine]
        fetch(url, stage / "uv.whl", size, sha, lambda n: tick("python", 0))
        uv = stage / ("uv.exe" if os.name == "nt" else "uv")
        with zipfile.ZipFile(stage / "uv.whl") as wheel:
            (member,) = [name for name in wheel.namelist() if name.endswith(".data/scripts/" + uv.name)]
            with wheel.open(member) as source, uv.open("xb") as out:
                shutil.copyfileobj(source, out)
        uv.chmod(stat.S_IRWXU)
        env = environment()
        env.update(
            UV_PYTHON_INSTALL_DIR=str(slot / "python"),
            UV_CACHE_DIR=str(stage / "cache"),
            UV_NO_PROGRESS="1",
            UV_PYTHON_BIN_DIR=temp,
            UV_HTTP_TIMEOUT="180",
            UV_SYSTEM_CERTS="true",
            TMPDIR=temp,
            TEMP=temp,
            TMP=temp,
            PYTHONDONTWRITEBYTECODE="1",
        )

        def run(*cmd):
            with subprocess.Popen(
                cmd,
                cwd=stage,
                env=env,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            ) as proc:
                try:
                    deadline = time.monotonic() + 7200
                    while proc.poll() is None:
                        if time.monotonic() > deadline:
                            raise InstallError("timeout")
                        tick(None, 0)
                        time.sleep(0.5)
                    if proc.returncode:
                        raise InstallError("dependencies")
                finally:
                    if proc.poll() is None:
                        proc.kill()

        run(uv, "--no-config", "venv", "--managed-python", "--python", version, slot / "env")
        tick("packages", 0)
        recipe = stage / "requirements.txt"
        recipe.write_text("\n".join(pins) + "\n", encoding="utf-8")
        run(
            uv,
            "--no-config",
            "pip",
            "install",
            "--python",
            target,
            "--require-hashes",
            "--no-index",
            "--only-binary=:all:",
            "--no-deps",
            "--link-mode",
            "copy",
            "-r",
            recipe,
        )
        tick("engine", 0)
        archive = stage / "flash.tar.gz"
        fetch(SOURCE, archive, 20903752, SOURCE_SHA, lambda n: tick("engine", 0))
        lib = slot / "env" / ("Lib" if os.name == "nt" else f"lib/python{version}") / "site-packages"
        # Copy package data and source only. Never invoke upstream build scripts or extract links.
        with tarfile.open(archive, "r:gz") as bundle:
            for entry in bundle:
                name = entry.name.partition("/")[2]
                if not entry.isfile() or not (name.startswith("acemusic/") or name == "LICENSE"):
                    continue
                if "\\" in name or ":" in name or ".." in name.split("/"):
                    raise InstallError("source")
                path = lib / name if name != "LICENSE" else slot / "ACE-Music-LICENSE"
                path.parent.mkdir(parents=True, exist_ok=True)
                with bundle.extractfile(entry) as source, path.open("xb") as dest:
                    shutil.copyfileobj(source, dest)
        meta = lib / "acemusic-0.4.3.dist-info"
        meta.mkdir()
        (meta / "METADATA").write_text("Metadata-Version: 2.1\nName: acemusic\nVersion: 0.4.3\n", encoding="utf8")
        tick("probe", 0)
        if not target.resolve().is_relative_to(slot.resolve()):
            raise InstallError("unsafe")
        env.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
        run(target, "-I", "-B", str(Path(__file__).with_name("flash_worker.py")), "--check", backend)


def fingerprint():
    return hashlib.sha256(MANIFEST.read_bytes()).hexdigest()


def safe_slot(root, name):
    if name not in SLOTS or (root / name).is_symlink():
        raise InstallError("unsafe")
    return root / name


def clean(slot):
    if slot.exists():
        if slot.is_symlink() or not slot.is_dir():
            raise InstallError("unsafe")
        shutil.rmtree(slot)


def setting(root, *, verify=False):
    record = read(root / "install.json")
    if record.get("enabled") is not True or not private():
        return None
    backend = record.get("backend")
    if (
        backend not in PLANS.get(system(), ())
        or record.get("manifest") != fingerprint()
        or record.get("license") != catalog()["models"]["LICENSE"][1]
    ):
        return None
    slot = safe_slot(root, record.get("slot"))
    python, folder = interpreter(slot), slot / "models"
    if not python.is_file() or not python.resolve().is_relative_to(slot.resolve()) or folder.is_symlink():
        return None
    for name, (size, sha) in models(backend).items():
        path = folder / name
        if (
            not path.is_file()
            or path.is_symlink()
            or not path.resolve().is_relative_to(folder.resolve())
            or path.stat().st_size != size
        ):
            return None
        if verify:
            with path.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != sha:
                    raise InstallError("integrity")
    if verify:
        with python.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != record.get("python"):
                raise InstallError("integrity")
    return python, folder, backend


def install(root, backend, user, authorized):
    previous = read(root / "install.json")
    if previous:
        safe_slot(root, previous.get("slot"))
    name = "b" if previous.get("slot") == "a" else "a"
    slot = safe_slot(root, name)
    clean(slot)
    if shutil.disk_usage(root).free < required(backend):
        raise InstallError("space")
    slot.mkdir(mode=0o700)
    selected = models(backend)
    total = sum(v[0] for v in selected.values())
    last, phase = 0, None

    def tick(step, count):
        nonlocal last, phase
        if (root / "cancel").exists():
            raise InstallError("cancelled")
        now = time.monotonic()
        if (step and step != phase) or now - last > 1:
            step = step or phase
            last, phase = now, step
            if not private() or not authorized():
                raise InstallError("policy")
            write(root / "job.json", dict(phase=step, downloaded=count, total=total, backend=backend))

    try:
        install_runtime(slot, backend, tick)
        done = 0
        base = WEIGHTS + catalog()["revision"] + "/"
        for path, (size, digest) in selected.items():
            tick("weights", done)
            fetch(base + path, slot / "models" / path, size, digest, lambda n: tick("weights", done + n))
            done += size
        tick("verify", total)
        with interpreter(slot).open("rb") as stream:
            python_sha = hashlib.file_digest(stream, "sha256").hexdigest()
        if not private() or not authorized():
            raise InstallError("policy")
        if (root / "cancel").exists():
            raise InstallError("cancelled")
        write(
            root / "install.json",
            dict(
                slot=name,
                backend=backend,
                manifest=fingerprint(),
                python=python_sha,
                license=catalog()["models"]["LICENSE"][1],
                accepted_at=int(time.time()),
                admin=user,
                enabled=True,
            ),
        )
    except Exception:
        clean(slot)
        raise
    if previous:
        clean(safe_slot(root, previous["slot"]))


def busy(root):
    if not root.exists():
        return False
    try:
        lock(root).close()
    except InstallError as exc:
        if str(exc) != "busy":
            raise
        return True
    return False


def status(root, admin):
    current = read(root / "install.json")
    value = setting(root)
    result = {"configured": bool(value), "backend": value[2] if value else None, "admin": admin, "allowed": private()}
    if not admin:
        return result
    job = read(root / "job.json")
    if job.get("phase") and not busy(root):
        job = {"error": "interrupted"}
    plans = PLANS.get(system(), ())
    result.update(
        installed=bool(current),
        enabled=current.get("enabled") is True,
        job=job,
        plans={b: required(b) for b in plans},
        free=shutil.disk_usage(next(p for p in (root, *root.parents) if p.is_dir())).free,
    )
    return result


def manage(root, action, backend, user, authorized):
    import threading

    progress = root / "job.json"
    if action == "cancel":
        if not read(progress).get("phase") or not busy(root):
            raise InstallError("idle")
        (root / "cancel").touch(exist_ok=True)
        return
    handle = lock(root)
    launched = False

    def worker():
        with handle:
            try:
                install(root, backend, user, authorized)
                write(progress, {})
            except InstallError as exc:
                write(progress, {"error": str(exc)})
            except Exception:
                # Do not expose signed URLs, local paths or subprocess output.
                write(progress, {"error": "failed"})

    try:
        if action == "remove":
            (root / "install.json").unlink(missing_ok=True)
            for name in SLOTS:
                clean(safe_slot(root, name))
            write(progress, {})
        elif action in {"disable", "enable"}:
            record = read(root / "install.json")
            if not record or (action == "enable" and (not private() or record.get("manifest") != fingerprint())):
                raise InstallError("policy")
            write(root / "install.json", {**record, "enabled": action == "enable"})
            write(progress, {})
        elif action == "install":
            if not private() or backend not in PLANS.get(system(), ()):
                raise InstallError("policy")
            (root / "cancel").unlink(missing_ok=True)
            write(progress, {"phase": "starting"})
            threading.Thread(target=worker, daemon=True, name="mta-flash-install").start()
            launched = True
        else:
            raise InstallError("unsupported")
    finally:
        if not launched:
            handle.close()
