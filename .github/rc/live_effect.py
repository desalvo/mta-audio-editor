"""Run an actual CHOW Tape effect in the native MTA VST3 host, outside the package."""

import base64
import hashlib
import json
import os
from pathlib import Path
import platform
import sys
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))
from scripts.fetch_live_vst3_test_plugin import COMMIT  # noqa: E402

PLUGIN = "CHOWTapeModel.vst3"
# The upstream test bundle includes both Intel and Apple Silicon code.
FILES = {
    "Windows": {"": (6991360, "cb1eab8221cf3c7c8f53534ba1f2365ed3958aea66b0051e7039ea18f0d1d394")},
    "Darwin": {
        "/Contents/Info.plist": (1625, "d293bba8dc9df845b9eab84c26b47a195b35ad6d6d9724f1c44a36b0fe0af8e2"),
        "/Contents/MacOS/CHOWTapeModel": (10838768, "715564980b7596352471e32c54e5b193564833c424a94d42c05648593affb00d"),
        "/Contents/PkgInfo": (8, "d06a80ba92de0833d0ed03de1b02b7c8913f126d9e8c8931b190765dd5d83b11"),
        "/Contents/Resources/Icon.icns": (45833, "b5c1d789bef210a53e2724a5fdb21a77360f308d8734f426ccc268db0879a952"),
        "/Contents/_CodeSignature/CodeResources": (
            2512,
            "a309ec4fff22d3d90cc5517dd026c7d9b68ca8d6c063d77c4413b72479785a5d",
        ),
    },
}


def prepare(folder, system, fetch=urllib.request.urlopen):
    manifest = FILES[system]
    folder.mkdir(exist_ok=False)
    for suffix, (size, expected) in manifest.items():
        relative = PLUGIN + suffix
        url = f"https://raw.githubusercontent.com/spotify/pedalboard/{COMMIT}/tests/plugins/effect/{system}/{relative}"
        with fetch(url, timeout=60) as response:
            data = response.read(size + 1)
        if len(data) != size or hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f"VST3 fixture size or digest mismatch for {relative}")
        dest = folder / relative
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open("xb") as file:
            file.write(data)
        if suffix.startswith("/Contents/MacOS/"):
            dest.chmod(0o755)
    return folder / PLUGIN


def input_gain_key(parameters):
    """The pinned Windows build includes the unit in the VST3 parameter name."""
    keys = [key for key, param in parameters.items() if param.name in {"Input Gain", "Input Gain [dB]"}]
    if len(keys) != 1:
        raise RuntimeError(f"Expected one CHOW Tape input gain, found {len(keys)}")
    return keys[0]


def exercise(path):
    import numpy as np
    from app.models import InsertPlugin
    from app.vst3_host import apply_parameters
    from app.vst3_live_graph import Vst
    from app.vst3_transport import runtime_available

    if not runtime_available():
        raise RuntimeError("The MTA transport and sidechain runtime is required")
    item = InsertPlugin(id="probe", plugin="vst3", params={"path": str(path)})
    node = Vst(item, 48000)
    if not node.host.apply(node.plugin, 0):
        raise RuntimeError("Host timing is unavailable")
    noise = np.random.default_rng(42).uniform(-0.15, 0.15, (16384, 2)).astype(np.float32)
    parts = []
    for block in np.split(noise, 32):
        parts.extend(node.process(block))
    wet = np.concatenate(parts)
    if (
        node.position != len(noise)
        or wet.ndim != 2
        or wet.shape[1] != 2
        or not 8192 <= len(wet) <= len(noise)
        or not np.isfinite(wet).all()
        or np.max(np.abs(wet)) < 1e-5
        or np.allclose(wet, noise[: len(wet)])
    ):
        raise RuntimeError("No usable processed stereo output")
    # MTA saves both the opaque blob and the live parameters. The blob alone can
    # retain the preset gain even after a change made through the host.
    gain = input_gain_key(node.plugin.parameters)
    apply_parameters(node.plugin, {gain: 0.25})
    snapshot = node.values()
    if not np.isclose(snapshot[gain], 0.25, atol=1e-4, rtol=0):
        raise RuntimeError("Initial gain change failed")
    state = snapshot["__mta_state_b64"]
    if not base64.b64decode(state, validate=True):
        raise RuntimeError("Empty VST3 state")
    apply_parameters(node.plugin, {gain: 0.75})
    if not np.isclose(node.values()[gain], 0.75, atol=1e-4, rtol=0):
        raise RuntimeError("Live parameter change failed")
    apply_parameters(node.plugin, {k: v for k, v in snapshot.items() if k != "path"})
    if not np.isclose(node.values()[gain], snapshot[gain], atol=1e-4, rtol=0):
        raise RuntimeError("VST3 state restoration failed")
    return {
        "frames": len(wet),
        "rate": 48000,
        "gain_parameter": gain,
        "state_restored": True,
        "transport": True,
        "output_sha256": hashlib.sha256(wet.tobytes()).hexdigest(),
    }


def main():
    system = platform.system()
    arch = platform.machine().lower()
    if (system, arch) not in {("Windows", "amd64"), ("Windows", "x86_64"), ("Darwin", "arm64"), ("Darwin", "x86_64")}:
        raise RuntimeError("Unexpected native effect runner")
    # Keep the bundle outside the checkout. The runner reclaims its temp directory
    # after process exit, when any DLLs held by the native host have been released.
    parent = Path(tempfile.mkdtemp(prefix="mta-effect-", dir=os.environ["RUNNER_TEMP"]))
    plugin = prepare(parent / "effect", system)
    os.environ.update(MTA_NATIVE_SINGLE_USER="true", MTA_VST3_PATHS=str(plugin.parent))
    result = dict(exercise(plugin), platform=system, arch=arch, commit=os.environ["GITHUB_SHA"], fixture=COMMIT)
    print("MTA_VST3_RESULT", json.dumps(result, sort_keys=True))
    with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as file:
        file.write(
            f"### G6 · CHOW Tape · {system} {arch}\n\n"
            f"{result['frames']} stereo frames at 48 kHz. Host timing and state restoration passed. "
            "In-memory processing only.\n"
        )


if __name__ == "__main__":
    main()
