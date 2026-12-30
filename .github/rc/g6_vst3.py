"""Offline Linux lab. Run from the repository root with a pinned MTA wheel and CHOW Tape fixture."""

import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import runpy
import sys
import tempfile
import zipfile

import numpy as np


def checked_bytes(path, expected, limit):
    with path.open("rb") as stream:
        data = stream.read(limit + 1)
    if len(data) > limit or hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Unverified fixture {path.name}")
    return data


def measure(path, rate, size, gain_key):
    from app.models import InsertPlugin
    from app.vst3_host import apply_parameters
    from app.vst3_live_graph import Vst

    def open_instance(params):
        return Vst(InsertPlugin(id="review", plugin="vst3", params=params), rate)

    node = open_instance({"path": str(path)})
    gain = gain_key(node.plugin.parameters)
    apply_parameters(node.plugin, {gain: 0.25})
    state = node.values()
    if not np.isclose(state[gain], 0.25, atol=1e-4, rtol=0) or not base64.b64decode(
        state["__mta_state_b64"], validate=True
    ):
        raise RuntimeError("Incomplete state capture")
    apply_parameters(node.plugin, {gain: 0.75})
    if not np.isclose(node.values()[gain], 0.75, atol=1e-4, rtol=0):
        raise RuntimeError("Gain update failed")
    # JSON serialization forces a fresh host to consume the saved state.
    reopened = open_instance(json.loads(json.dumps(state, allow_nan=False)))
    if not np.isclose(reopened.values()[gain], 0.25, atol=1e-4, rtol=0):
        raise RuntimeError("Reopened gain differs from saved value")

    signal = np.random.default_rng(42).uniform(-0.15, 0.15, (16384, 2)).astype(np.float32)
    parts = []
    # Pause the host clock while still processing input, then seek and resume.
    for offset in range(0, len(signal), size):
        if offset == 4096:
            reopened.host.override(4096, False, offset)
        if offset == 8192:
            reopened.host.override(1024, True, offset)
        clock = reopened.host.context(offset)
        expected = offset if offset < 4096 else 4096 if offset < 8192 else 1024 + offset - 8192
        if clock[3:6] != (expected, rate, not 4096 <= offset < 8192):
            raise RuntimeError("Unexpected host clock after pause/seek")
        if not reopened.host.apply(reopened.plugin, offset):
            raise RuntimeError("No native transport")
        parts.extend(reopened.process(signal[offset : offset + size]))
    wet = np.concatenate(parts)
    if reopened.position != len(signal) or wet.shape != signal.shape or not np.isfinite(wet).all():
        raise RuntimeError("Missing or non-finite stereo frames")

    def rms(data):
        return np.sqrt(np.mean(data.astype(np.float64) ** 2, axis=0))

    if not np.isclose(reopened.values()[gain], 0.25, atol=1e-4, rtol=0):
        raise RuntimeError("Gain drift during processing")
    levels = rms(wet)
    delta = rms(wet - signal)
    if np.min(levels) < 1e-5 or np.min(delta) < 1e-5 or np.max(np.abs(wet)) >= 1:
        raise RuntimeError("Silent, bypassed or overloaded channel")
    return {
        "rate": rate,
        "input_block_frames": size,
        "stereo_frames": len(wet),
        "reopened_gain": reopened.values()[gain],
        "host_pause_seek": True,
        "rms": levels.tolist(),
        "wet_minus_dry_rms": delta.tolist(),
        "peak": float(np.max(np.abs(wet))),
        "output_sha256": hashlib.sha256(wet.astype("<f4").tobytes()).hexdigest(),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plugin", required=True, type=Path)
    parser.add_argument("--wheel", required=True, type=Path)
    args = parser.parse_args()
    if (platform.system(), platform.machine(), sys.version_info[:2]) != ("Linux", "x86_64", (3, 12)):
        raise RuntimeError("Pinned wheels require Linux x86_64 and CPython 3.12")
    root = Path.cwd()
    sys.path.insert(0, str(root))
    from scripts.fetch_live_vst3_test_plugin import SHA256

    records = json.loads((root / "docs/validation/r210/rc-music/native-audio.json").read_bytes())
    wheels = {
        pkg["wheels"][args.wheel.name]: key
        for key, pkg in records["packages"].items()
        if args.wheel.name.startswith("pedalboard-") and args.wheel.name in pkg["wheels"]
    }
    with tempfile.TemporaryDirectory() as work:
        tmp = Path(work)
        # Import only the bytes checked against the repository record.
        with args.wheel.open("rb") as stream:
            wheel = stream.read(8 * 1024 * 1024 + 1)
        digest = hashlib.sha256(wheel).hexdigest()
        if digest not in wheels:
            raise ValueError("Unreviewed host wheel")
        with zipfile.ZipFile(io.BytesIO(wheel)) as archive:
            archive.extractall(tmp / "host")
        rel = Path("Contents/x86_64-linux/CHOWTapeModel.so")
        binary = checked_bytes(args.plugin / rel, SHA256, 7 * 1024 * 1024)
        fixture = tmp / "plugins/CHOWTapeModel.vst3"
        (fixture / rel).parent.mkdir(parents=True)
        (fixture / rel).write_bytes(binary)
        os.environ.update(
            MTA_VST3_PATHS=str(fixture.parent),
            MTA_NATIVE_SINGLE_USER="true",
            MTA_DATA_DIR=str(tmp / "data"),
            MTA_AI_JOB_STATE_DIR=str(tmp / "jobs"),
        )
        sys.path.insert(0, str(tmp / "host"))
        import pedalboard_native
        from app.vst3_transport import runtime_available

        if (
            not Path(pedalboard_native.__file__).resolve().is_relative_to(tmp / "host")
            or not runtime_available()
        ):
            raise RuntimeError("Pinned native host unavailable")
        check = runpy.run_path(str(root / ".github/rc/live_effect.py"))
        result = {
            "wheel_origin": wheels[digest],
            "wheel_sha256": digest,
            "plugin_sha256": SHA256,
            "ci_probe": check["exercise"](fixture),
            "cases": [
                measure(fixture, rate, size, check["input_gain_key"])
                for rate in (44100, 48000, 96000)
                for size in (128, 512)
            ],
        }
    print(json.dumps(result, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
