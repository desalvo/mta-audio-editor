#!/usr/bin/env python3
"""Read-only hardware inventory by default; physical tests require explicit flags.

No model download, driver installation, production service change or billing
configuration is performed. A passed inventory is not hardware certification.
"""

import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def drm_counters():
    result = []
    folder = Path("/proc/self/fdinfo")
    if folder.is_dir():
        for path in folder.iterdir():
            try:
                lines = path.read_text().splitlines()
            except OSError:
                continue
            values = {
                k.strip(): v.strip()
                for line in lines
                if ":" in line
                for k, v in [line.split(":", 1)]
                if k.startswith(("drm-engine-", "drm-client-id", "drm-pdev"))
            }
            if values:
                result.append(values)
    return result


def inventory():
    result = {
        "schema": "mta-hardware-acceptance-1",
        "version": "0.3.0-r210",
        "system": platform.system(),
        "machine": platform.machine(),
        "kernel": platform.release(),
        "container": None,
        "checks": {},
        "certified": False,
        "physical_tests_run": False,
    }
    marker = Path("/run/systemd/container")
    if marker.is_file():
        result["container"] = marker.read_text().strip()[:100]
    result["checks"]["drm_fdinfo"] = {
        "available": bool(drm_counters()),
        "verified": False,
        "note": "Empty fdinfo does not establish GPU inactivity or driver incompatibility.",
    }
    try:
        from app.native_device_io import devices

        # Inventory is an explicit standalone native operation, not a web alias.
        previous = os.environ.get("MTA_NATIVE_SINGLE_USER")
        os.environ["MTA_NATIVE_SINGLE_USER"] = "true"
        try:
            result["checks"]["audio_inventory"] = {**devices(), "verified": False}
        finally:
            if previous is None:
                os.environ.pop("MTA_NATIVE_SINGLE_USER", None)
            else:
                os.environ["MTA_NATIVE_SINGLE_USER"] = previous
    except Exception as exc:
        result["checks"]["audio_inventory"] = {
            "available": False,
            "verified": False,
            "error": type(exc).__name__ + ": " + str(exc)[:500],
        }
    return result


def verify_product(left, right, result):
    """Compare a small tile of the timed product against a CPU float64 reference."""
    import numpy as np

    expected = left.astype(np.float64) @ right.astype(np.float64)
    if result.shape != expected.shape or not np.isfinite(result).all() or not np.isfinite(expected).all():
        raise RuntimeError("Invalid ROCm result tile")
    # 1024 float32 multiply-adds. Keep the CPU transfer outside the timed interval.
    if not np.allclose(result, expected, rtol=1e-4, atol=1e-3):
        raise RuntimeError("ROCm result differs from the CPU reference")
    return float(np.max(np.abs(result - expected)))


def rocm_test():
    import torch

    if not torch.version.hip or not torch.cuda.is_available():
        raise RuntimeError("This interpreter has no available ROCm GPU; use the installed engine ROCm interpreter")
    before = drm_counters()
    device = torch.device("cuda", torch.cuda.current_device())
    with torch.inference_mode():
        a = torch.randn((1024, 1024), device=device)
        b = torch.randn_like(a)
        for _ in range(3):
            a @ b
        torch.cuda.synchronize()
        begin = torch.cuda.Event(enable_timing=True)
        end = torch.cuda.Event(enable_timing=True)
        begin.record()
        for _ in range(32):
            value = a @ b
        end.record()
        end.synchronize()
        duration = begin.elapsed_time(end)
        if (
            value.device != device
            or not torch.isfinite(value).all().item()
            or not math.isfinite(duration)
            or duration <= 0
        ):
            raise RuntimeError("ROCm computation/timing self-test failed")
        error = verify_product(a[:4].cpu().numpy(), b[:, :4].cpu().numpy(), value[:4, :4].cpu().numpy())
    return {
        "verified": True,
        "test": "32 matrix products on one stream",
        "torch": torch.__version__,
        "hip": torch.version.hip,
        "device": torch.cuda.get_device_name(device),
        "cpu_reference_elements": 16,
        "max_absolute_error": error,
        "stream_interval_ms": duration,
        "drm_before": before,
        "drm_after": drm_counters(),
        "note": "Validates this computation only; does not certify model compatibility, process attribution or billing.",
    }


def loopback_routes(cfg):
    """Require two distinct, explicitly named unity-gain paths before sending a signal."""
    if not cfg.host_api or not cfg.input_name or not cfg.output_name:
        raise ValueError("Loopback requires explicit host, input and output device names")

    def pair(rows):
        channels = []
        for row in rows:
            if row.count(1.0) != 1 or row.count(0.0) != len(row) - 1:
                raise ValueError("Loopback requires one unity-gain route per channel")
            channels.append(row.index(1.0) + 1)
        if len(set(channels)) != 2:
            raise ValueError("Loopback requires separate left and right channels")
        return channels

    return {"outputs": pair(list(zip(*cfg.output_matrix))), "inputs": pair(cfg.input_matrix)}


def measure_return(reference, capture, offset, rate):
    """Locate two independent probes. No captured samples leave this process."""
    import numpy as np

    length = len(reference)
    if (
        capture.ndim != 2
        or capture.shape[1] != 2
        or len(capture) < offset + length
        or not np.isfinite(capture).all()
        or np.max(np.abs(capture)) >= 1.0
    ):
        raise RuntimeError("Incomplete, invalid or clipped stereo loopback")
    # Search up to one second beyond the transmit offset. FFT avoids a quadratic
    # search at 96 kHz. Normalize each match by the energy in that input window.
    signal = capture[offset : offset + rate + length].astype(np.float64)
    size = 1 << (len(signal) + length - 2).bit_length()
    fft = np.fft.rfft(signal, size, axis=0)
    power = np.cumsum(np.vstack((np.zeros((1, 2)), signal * signal)), axis=0)
    energy = np.maximum(power[length:] - power[:-length], 0)
    matches = []
    for channel in (0, 1):
        template = reference[:, channel].astype(np.float64)
        kernel = np.fft.rfft(template[::-1], size)
        corr = np.fft.irfft(fft * kernel[:, None], size, axis=0)[length - 1 : len(signal)]
        norm = np.sqrt(energy * (template @ template))
        scores = np.divide(corr, norm, out=np.zeros_like(corr), where=norm > 1e-6)
        position = int(np.argmax(scores[:, channel]))
        score = float(scores[position, channel])
        other = float(np.max(np.abs(scores[:, 1 - channel])))
        if score < 0.65 or other >= 0.35:
            raise RuntimeError("Missing, mixed, inverted or swapped stereo loopback")
        matches.append(
            {
                "delay_frames": position,
                "delay_ms": position * 1000 / rate,
                "correlation": score,
                "opposite_channel_correlation": other,
            }
        )
    if abs(matches[0]["delay_frames"] - matches[1]["delay_frames"]) > rate // 1000:
        raise RuntimeError("Loopback channels differ by more than one millisecond")
    return matches


def output_stream(cfg, seconds, rate, require_asio, *, loopback=False):
    import numpy as np
    from app.native_device_io import PortAudioDevice

    total = seconds * rate
    if loopback:
        routes = loopback_routes(cfg)
        # One short, non-periodic burst per channel at -40 dBFS peak.
        reference = np.random.default_rng().uniform(-0.01, 0.01, (4096, 2)).astype(np.float32)
        offset = rate // 4
        captured = []
        count = 0
    device = PortAudioDevice(rate, total, cfg)
    try:
        if require_asio and "ASIO" not in device.host_api.upper().split():
            raise ValueError("Selected host API is not ASIO")
        block = np.zeros((1024, 2), dtype=np.float32)
        sent = 0
        finished = False
        high_water = max(8192, cfg.blocksize * 4)
        start = None
        deadline = time.monotonic() + seconds + 10
        while time.monotonic() < deadline:
            while sent < total and device.buffered() < high_water:
                part = block[: min(len(block), total - sent)]
                if loopback and sent < offset + len(reference) and sent + len(part) > offset:
                    first, last = max(sent, offset), min(sent + len(part), offset + len(reference))
                    part = part.copy()
                    part[first - sent : last - sent] = reference[first - offset : last - offset]
                if not device.push(part):
                    if start is None:
                        raise RuntimeError("Cannot prime output ring")
                    break
                sent += len(part)
            if sent == total and not finished:
                device.finish()
                finished = True
            if start is None:
                if loopback:
                    device.capture_start(cfg.input_name, rate)
                start = time.monotonic()
                device.control("play")
            state = device.status()
            if state["failed"]:
                raise RuntimeError("Output stream failed")
            if state["underruns"]:
                raise RuntimeError("Output underruns: " + str(state["underruns"]))
            if loopback:
                packet = device.capture_read()
                if packet["frames"] and count < 2 * rate:
                    samples = np.frombuffer(base64.b64decode(packet["pcm"], validate=True), dtype=np.float32)
                    captured.append(samples.reshape(packet["frames"], 2))
                    count += packet["frames"]
            if state["ended"]:
                break
            time.sleep(0.003)
        else:
            raise RuntimeError("Output transport did not finish within its deadline")
        elapsed = time.monotonic() - start
        if (
            not finished
            or state["rate"] != rate
            or state["total"] != total
            or state["position"] != total
            or device.buffered()
            or not state["physical"]
        ):
            raise RuntimeError("Output stopped without consuming all requested frames at the selected rate")
        # A null sink can drain the entire queue immediately. Allow for driver prebuffering.
        latency = state["output_latency_seconds"]
        if not isinstance(latency, (int, float)) or not math.isfinite(latency) or latency < 0:
            raise RuntimeError("Invalid output latency")
        allowance = min(seconds / 2, latency + 2 * cfg.blocksize / rate + 0.05)
        if elapsed < seconds - allowance:
            raise RuntimeError("Output elapsed time is too short for real-time playback")
        result = {"frames_sent": sent, "elapsed_seconds": elapsed, "state": state}
    finally:
        device.close()
    if loopback:
        if not captured:
            raise RuntimeError("No loopback input")
        result["loopback"] = {
            **routes,
            "input_device": cfg.input_name,
            "channels": measure_return(reference, np.concatenate(captured), offset, rate),
        }
    return result


def audio_test(settings, seconds, require_asio, rate=48000, cycles=1, *, completed=None, loopback=False):
    from app.native_device_io import Settings

    cfg = Settings.model_validate_json(Path(settings).read_bytes())
    if cfg.backend != "portaudio":
        raise ValueError("Select explicit PortAudio routing in the supplied settings")
    results = [] if completed is None else completed
    for _ in range(cycles):
        row = output_stream(cfg, seconds, rate, require_asio, loopback=loopback)
        if results and any(
            row["state"][k] != results[0]["state"][k] for k in ("host_api", "output_device", "output_channels")
        ):
            raise RuntimeError("Selected output changed after reopening")
        results.append(row)
    return {
        "verified": True,
        "test": "stereo duplex loopback" if loopback else "silent PortAudio output stream",
        "physical_device_attested": False,
        "sample_rate": rate,
        "cycles": results,
        "cycles_completed": len(results),
        "frames_sent": sum(r["frames_sent"] for r in results),
        "state": results[-1]["state"],
        "note": (
            "Measured stereo return, including buffering. Virtual routing can also pass. No MIDI proof."
            if loopback
            else "Stream delivery and reopening only. No loopback, input or MIDI proof."
        ),
    }


def midi_test(input_name, output_name):
    """Use a dedicated cable. No Note On, controller, transport, panic or SysEx messages."""
    import rtmidi
    from app.midi_devices import Input, _open

    # Fresh polyphonic key pressure values on channel 16 let us detect stale echoes.
    probes = [[0xAF, i, byte & 127] for i, byte in enumerate(os.urandom(8))]
    incoming = Input(input_name)
    delays = []
    try:
        # The normal playback output sends all-notes-off on shutdown. This
        # measurement never starts notes, so use only its exact port resolver.
        outgoing = rtmidi.MidiOut()
        try:
            _open(outgoing, output_name)
            sent = time.monotonic() * 1000
            for message in probes:
                outgoing.send_message(message)
            deadline = sent + 2000
            quiet_until = None
            while time.monotonic() * 1000 < deadline:
                capture = incoming.capture()
                if not capture["connected"] or capture["dropped"]:
                    raise RuntimeError("MIDI input disconnected or events dropped")
                for event in capture["events"]:
                    index = len(delays)
                    if index >= len(probes) or event["data"] != probes[index] or event["time_ms"] < sent:
                        raise RuntimeError("Unexpected MIDI loopback data or order")
                    delays.append(event["time_ms"] - sent)
                if len(delays) == len(probes):
                    if quiet_until is None:
                        quiet_until = time.monotonic() * 1000 + 50
                    if time.monotonic() * 1000 >= quiet_until:
                        break
                time.sleep(0.002)
            else:
                raise RuntimeError("Incomplete MIDI loopback or no quiet interval before timeout")
            if outgoing.get_ports().count(output_name) != 1 or incoming.port.get_ports().count(input_name) != 1:
                raise RuntimeError("MIDI port identity changed during loopback")
        finally:
            try:
                outgoing.close_port()
            finally:
                outgoing.delete()
    finally:
        incoming.close()
    return {
        "verified": True,
        "test": "MIDI 1.0 poly pressure loopback",
        "input": input_name,
        "output": output_name,
        "messages": len(delays),
        "first_return_ms": delays[0],
        "last_return_ms": delays[-1],
        "physical_device_attested": False,
        "note": "Times include burst serialization. A virtual connection can pass.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--exercise-rocm", action="store_true")
    parser.add_argument(
        "--exercise-midi",
        action="store_true",
        help="Send eight channel 16 pressure events on a dedicated MIDI loopback cable",
    )
    parser.add_argument("--midi-input")
    parser.add_argument("--midi-output")
    parser.add_argument(
        "--exercise-audio", action="store_true", help="Test the selected output with silence by default"
    )
    parser.add_argument(
        "--loopback",
        action="store_true",
        help="Send a short -40 dBFS stereo noise burst and check the named input in memory",
    )
    parser.add_argument("--audio-settings", type=Path)
    parser.add_argument("--require-asio", action="store_true")
    parser.add_argument("--seconds", type=int, choices=range(2, 31), default=10)
    parser.add_argument("--sample-rate", type=int, choices=(44100, 48000, 96000))
    parser.add_argument(
        "--audio-cycles", type=int, choices=range(1, 6), help="Close and reopen the same output each cycle"
    )
    args = parser.parse_args()
    if args.exercise_midi:
        if not args.midi_input or not args.midi_output:
            parser.error("--exercise-midi requires --midi-input and --midi-output")
    elif args.midi_input is not None or args.midi_output is not None:
        parser.error("--midi-input and --midi-output require --exercise-midi")
    if not args.exercise_audio and (args.require_asio or args.sample_rate or args.audio_cycles or args.loopback):
        parser.error("--loopback, --require-asio, --sample-rate and --audio-cycles require --exercise-audio")
    if args.exercise_audio and not args.audio_settings:
        parser.error("--exercise-audio requires --audio-settings JSON exported from Audio I/O")
    result = inventory()
    failed = False
    completed = []
    for name, enabled, operation in [
        ("rocm_compute", args.exercise_rocm, rocm_test),
        ("midi_loopback", args.exercise_midi, lambda: midi_test(args.midi_input, args.midi_output)),
        (
            "physical_audio",
            args.exercise_audio,
            lambda: audio_test(
                args.audio_settings,
                args.seconds,
                args.require_asio,
                args.sample_rate or 48000,
                args.audio_cycles or 1,
                completed=completed,
                loopback=args.loopback,
            ),
        ),
    ]:
        if not enabled:
            result["checks"][name] = {"verified": False, "status": "not_run"}
            continue
        result["physical_tests_run"] = True
        try:
            result["checks"][name] = operation()
        except Exception as exc:
            result["checks"][name] = {"verified": False, "status": "failed", "error": str(exc)[:1000]}
            if name == "physical_audio":
                result["checks"][name].update(cycles=completed, cycles_completed=len(completed))
            failed = True
    data = json.dumps(result, indent=2, ensure_ascii=False).encode()
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(data)
        args.output.with_suffix(args.output.suffix + ".sha256").write_text(
            hashlib.sha256(data).hexdigest() + "  " + args.output.name + "\n"
        )
    else:
        print(data.decode())
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
