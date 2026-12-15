"""Private QEMU guests. No shared mounts, host credentials or port exposure."""
from contextlib import contextmanager, ExitStack
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
from uuid import UUID

import pytest

LAB = Path(os.environ["LAB"])
HERE = Path(__file__).parent
BOOT = "/proc/sys/kernel/random/boot_id"


class Guest:
    def __init__(self, number):
        self.number = number
        self.port = 2210 + number
        self.console = LAB / f"boot{number}.log"
        self.process = None
        self.ssh = ["ssh", "-p", str(self.port), "-i", str(LAB / "id"), "-o", "BatchMode=yes",
                    "-o", "IdentitiesOnly=yes", "-o", "StrictHostKeyChecking=accept-new",
                    "-o", "UserKnownHostsFile=" + str(LAB / "known_hosts"),
                    "-o", "ConnectTimeout=3", "-o", "LogLevel=ERROR", "ubuntu@127.0.0.1"]

    def boot(self):
        accel = ["-accel", "kvm", "-cpu", "host"] if os.access("/dev/kvm", os.W_OK) else ["-accel", "tcg", "-cpu", "max"]
        print("boot", self.number, accel[1], flush=True)
        self.process = subprocess.Popen([
            "qemu-system-x86_64", *accel, "-m", "1800", "-smp", "2", "-display", "none",
            "-monitor", "none", "-serial", "file:" + str(self.console),
            "-drive", f"file=disk{self.number}.img,format=qcow2,if=virtio",
            "-drive", f"file=seed{self.number}.img,format=raw,if=virtio,readonly=on",
            "-nic", f"user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:{self.port}-:22",
        ], cwd=LAB, stdin=subprocess.DEVNULL)

    def stop(self):
        if self.process is not None and self.process.poll() is None:
            self.process.kill()
            self.process.wait(timeout=15)

    def wait(self):
        for _ in range(120):
            if self.process.poll() is not None:
                break
            result = subprocess.run(self.ssh + ["cat " + BOOT], capture_output=True, timeout=12)
            if result.returncode == 0:
                identity = UUID(result.stdout.decode().strip())
                self.run("cloud-init status --wait >/dev/null || test $? = 2", timeout=180)
                print("guest", self.number, identity, self.run("uname -sr; findmnt -n -o SOURCE,FSTYPE /"), flush=True)
                return identity
            time.sleep(2)
        raise RuntimeError("VM startup failed: " + self.console.read_text(errors="replace")[-1400:])

    def run(self, command, data=None, timeout=60):
        proc = subprocess.run(self.ssh + [command], input=data, capture_output=True, timeout=timeout)
        if proc.returncode:
            raise RuntimeError(f"guest {self.number} exit {proc.returncode}: {proc.stderr.decode()[-900:]}")
        return proc.stdout.decode().strip()

    def install(self):
        with (LAB / "software.tar").open("rb") as source:
            subprocess.run(self.ssh + ["mkdir rc && cd rc && tar xf -"], stdin=source, check=True, timeout=180)
        self.run("cd rc && venv/bin/python -I -c 'import pydantic,numpy'")

    def start_worker(self):
        return subprocess.Popen(self.ssh + ["cd rc && export MTA_DATA_DIR=$PWD/private MTA_AI_WORKER_ENABLED=true "
                                             "&& venv/bin/python node.py worker"], stdin=subprocess.DEVNULL)

    def wait_ran(self, proc):
        for _ in range(80):
            if proc.poll() is not None:
                raise RuntimeError(f"worker exited early: {proc.returncode}")
            if self.run("if test -f rc/ran; then echo ready; fi") == "ready":
                return
            time.sleep(.5)
        raise TimeoutError("No completed adapter execution")


@pytest.fixture(scope="session")
def guests():
    host = UUID(Path(BOOT).read_text().strip())
    print("authority", host, flush=True)
    with ExitStack() as stack:
        nodes = (Guest(1), Guest(2))
        for node in nodes:
            stack.callback(node.stop)
            node.boot()
        ids = [node.wait() for node in nodes]
        assert len({host, *ids}) == 3
        for node in nodes:
            node.install()
        yield nodes


@pytest.fixture
def tls(guests, tmp_path):
    cert = tmp_path / "ca.pem"
    subprocess.run(["openssl", "req", "-x509", "-nodes", "-newkey", "rsa:2048", "-days", "1",
                    "-subj", "/CN=mta.test", "-addext", "subjectAltName=IP:10.0.2.2",
                    "-keyout", str(tmp_path / "private.pem"), "-out", str(cert)], check=True, capture_output=True)
    for node in guests:
        node.run("umask 077; cat >rc/ca.pem", cert.read_bytes())
    return tmp_path


@contextmanager
def serve(tls, mode="normal"):
    proc = subprocess.Popen([sys.executable, str(HERE / "server.py"), mode, str(tls)])
    try:
        for _ in range(250):
            assert proc.poll() is None
            try:
                with socket.create_connection(("127.0.0.1", 18443), timeout=1):
                    break
            except OSError:
                time.sleep(.1)
        else:
            raise TimeoutError("HTTPS authority startup")
        yield proc
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=15)
