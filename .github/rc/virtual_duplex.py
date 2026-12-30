"""Measure the native MTA callback over a private virtual PortAudio/ALSA cable."""

import hashlib
import json
import math
import os
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
RATES = (44100, 48000, 96000)
BLOCKS = (512, 1024)
REPEATS = 2


def check(row, rate, block):
    state = row["state"]
    loop = row["loopback"]
    if (
        state["host_api"] != "ALSA" or state["output_device"] != "mtalab"
        or state["device_backend"] != "portaudio" or loop["input_device"] != "mtalab"
        or loop["inputs"] != [1, 2] or loop["outputs"] != [1, 2] or state["output_channels"] != 2
        or state["rate"] != rate or state["position"] != 2 * rate or row["frames_sent"] != 2 * rate
        or state["failed"] or not state["ended"] or state["underruns"]
    ):
        raise RuntimeError("Unexpected virtual stream, routing or frame count")
    channels = loop["channels"]
    if len(channels) != 2:
        raise RuntimeError("Missing channel")
    for value in channels:
        # The virtual cable has a fixed 8192-frame queue. PortAudio can add
        # whole callbacks depending on the host's adaptation of period sizes.
        delay = value["delay_frames"] - 8192
        if not (
            0 <= delay <= 8192 and delay % block == 0
            and 0.999 <= value["correlation"] <= 1.000001
            and 0 <= value["opposite_channel_correlation"] < 0.2
        ):
            raise RuntimeError("Incorrect synthetic return")
    if channels[0]["delay_frames"] != channels[1]["delay_frames"]:
        raise RuntimeError("Stereo skew")
    if not math.isfinite(row["elapsed_seconds"]) or row["elapsed_seconds"] < 1.75:
        raise RuntimeError("Unpaced virtual cable")
    return {
        "rate": rate, "block": block, "frames": row["frames_sent"],
        "elapsed_seconds": round(row["elapsed_seconds"], 6),
        "underruns": state["underruns"], "delay_frames": channels[0]["delay_frames"],
        "correlation": [round(c["correlation"], 9) for c in channels],
        "cross_channel": [round(c["opposite_channel_correlation"], 9) for c in channels],
    }


def run(folder):
    # Load ALSA and the native extension only after isolating the PCM namespace.
    if "sounddevice" in sys.modules:
        raise RuntimeError("Run as a fresh process")
    fixture = folder / "libasound_module_pcm_mtalab.so"
    if not fixture.is_file():
        raise RuntimeError("Build the virtual cable first")
    with tempfile.TemporaryDirectory() as tmp:
        conf = Path(tmp) / "alsa.conf"
        # PortAudio 19.6 enumerates "default" in a second pass and can abort
        # if the first pass already filled the list. Keep both names within
        # the same private cable. The stream still has to select mtalab.
        conf.write_text(
            'pcm.mtalab { type mtalab hint { show on description "MTA Virtual Loopback" } }\n'
            'pcm.default { type mtalab }\n'
        )
        os.environ.update(ALSA_CONFIG_PATH=str(conf), ALSA_PLUGIN_DIR=str(folder),
                          JACK_NO_START_SERVER="1", MTA_NATIVE_SINGLE_USER="true")
        sys.path.insert(0, str(ROOT))
        from app.cpp_audio import runtime
        from app.native_device_io import Settings, devices, sounddevice
        from scripts.verify_music_hardware import output_stream

        core = Path(os.environ["MTA_AUDIO_CORE_PATH"]).resolve(strict=True)
        if Path(runtime().lib._name).resolve(strict=True) != core:
            raise RuntimeError("Unexpected native library")
        candidates = [d for d in devices()["devices"] if d["host_api"] == "ALSA" and d["name"] == "mtalab"]
        if len(candidates) != 1 or candidates[0]["inputs"] != 2 or candidates[0]["outputs"] != 2:
            raise RuntimeError("Missing private ALSA cable")
        cycles = []
        for rate in RATES:
            for block in BLOCKS:
                cfg = Settings(backend="portaudio", host_api="ALSA", input_name="mtalab",
                               output_name="mtalab", latency=0.045, blocksize=block)
                for _ in range(REPEATS):
                    row = output_stream(cfg, 2, rate, False, loopback=True)
                    cycles.append(check(row, rate, block))
        sources = (".github/rc/alsa_loopback.c", ".github/rc/virtual_duplex.py",
                   "scripts/verify_music_hardware.py", "app/native_device_io.py",
                   "native/audio_core/device_transport.cpp")
        return {
            "schema": "mta-g6-virtual-duplex-1", "physical": False, "certified": False,
            "device_latency_measured": False, "listening": False, "driver": "ALSA ioplug virtual cable",
            "sounddevice": sounddevice().__version__, "portaudio": sounddevice().get_portaudio_version()[1],
            "sources": {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest() for name in sources},
            "core_sha256": hashlib.sha256(core.read_bytes()).hexdigest(),
            "fixture_sha256": hashlib.sha256(fixture.read_bytes()).hexdigest(),
            "cycles": cycles, "frames": sum(c["frames"] for c in cycles),
        }


if __name__ == "__main__":
    print(json.dumps(run(Path(sys.argv[1]).resolve(strict=True)), indent=2, allow_nan=False))
