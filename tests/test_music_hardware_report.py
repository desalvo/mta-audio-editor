"""Diagnostic behavior. The simulated stream never counts as physical qualification."""

import hashlib
import json
from types import SimpleNamespace
import sys

import numpy as np
import pytest

from app import native_device_io
from scripts import verify_music_hardware as probe


@pytest.fixture
def lab(tmp_path, monkeypatch):
    cfg = tmp_path / "device.json"
    cfg.write_text('{"backend":"portaudio","host_api":"ASIO","output_name":"fixture"}')
    lab = SimpleNamespace(config=cfg, opened=[], changes={}, clock=0.0, speed=1.0, host="ASIO", swap=False)

    def advance(delay):
        lab.clock += delay

    class Stream:
        def __init__(self, rate, total, settings):
            self.rate = rate
            self.total = total
            self.host_api = lab.host
            self.device = "other" if lab.opened and lab.swap else settings.output_name
            self.sent = self.queued = 0
            self.closed = self.playing = self.finished = False
            lab.opened.append(self)

        def push(self, part):
            assert not self.closed and not self.finished
            assert part.dtype == np.float32 and part.shape[1] == 2 and not part.any()
            self.sent += len(part)
            self.queued += len(part)
            return True

        def buffered(self):
            return self.queued

        def finish(self):
            assert self.sent == self.total and not self.finished
            self.finished = True

        def control(self, action):
            assert action == "play" and self.queued > 0
            self.playing = True

        def status(self):
            assert self.playing and not self.closed
            advance(lab.speed * self.queued / self.rate)
            self.queued = 0
            return (
                dict(
                    rate=self.rate,
                    failed=False,
                    ended=self.finished,
                    underruns=0,
                    position=self.sent,
                    total=self.total,
                    physical=True,
                    output_latency_seconds=0.01,
                    host_api=self.host_api,
                    output_device=self.device,
                    output_channels=2,
                )
                | lab.changes
            )

        def close(self):
            assert not self.closed
            self.closed = True

    monkeypatch.setattr(native_device_io, "PortAudioDevice", Stream)
    monkeypatch.setattr(native_device_io, "devices", lambda: {"devices": []})
    monkeypatch.setattr(probe, "time", SimpleNamespace(monotonic=lambda: lab.clock, sleep=advance))
    return lab


@pytest.mark.parametrize("rate", [44100, 48000, 96000])
def test_three_cycles_reopen_and_flush_every_frame(lab, rate):
    result = probe.audio_test(lab.config, 2, True, rate, 3)
    assert result["cycles_completed"] == len(lab.opened) == 3 and result["verified"]
    assert result["frames_sent"] == 6 * rate
    assert all(stream.closed and stream.sent == 2 * rate for stream in lab.opened)
    assert result["physical_device_attested"] is False


@pytest.mark.parametrize(
    "changes",
    [
        {"failed": True},
        {"position": 120},
        {"total": 123},
        {"physical": False},
        {"rate": 96000},
        {"underruns": 2},
        {"output_latency_seconds": float("nan")},
        {"ended": True},
        {"ended": False},
    ],
)
def test_incomplete_stream_never_verified(lab, changes):
    lab.changes = changes
    with pytest.raises(RuntimeError):
        probe.audio_test(lab.config, 2, False)
    assert len(lab.opened) == 1 and lab.opened[0].closed


def test_non_asio_and_immediate_sink_rejected(lab):
    lab.host = "NotASIO"
    with pytest.raises(ValueError, match="ASIO"):
        probe.audio_test(lab.config, 2, True)
    lab.speed = 0
    with pytest.raises(RuntimeError, match="too short"):
        probe.audio_test(lab.config, 2, False)
    assert all(stream.closed for stream in lab.opened)


def test_failed_reopen_reports_only_successful_cycles_and_valid_digest(lab, tmp_path, monkeypatch):
    lab.swap = True
    target = tmp_path / "report.json"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "probe",
            "--exercise-audio",
            "--audio-settings",
            str(lab.config),
            "--output",
            str(target),
            "--seconds",
            "2",
            "--audio-cycles",
            "3",
        ],
    )
    assert probe.main() == 1
    data = json.loads(target.read_bytes())
    summary = data["checks"]["physical_audio"]
    assert summary["verified"] is False and summary["cycles_completed"] == 1
    assert not data["certified"] and "changed" in summary["error"]
    assert len(lab.opened) == 2 and all(stream.closed for stream in lab.opened)
    assert target.with_suffix(".json.sha256").read_text().split()[0] == hashlib.sha256(target.read_bytes()).hexdigest()


def test_default_inventory_does_not_open_any_stream(lab, monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["probe"])
    assert probe.main() == 0
    data = json.loads(capsys.readouterr().out)
    assert lab.opened == [] and not data["certified"] and not data["physical_tests_run"]


@pytest.mark.parametrize("options", [["--require-asio"], ["--audio-cycles", "0"], ["--sample-rate", "48000"]])
def test_audio_options_do_not_silently_run_inventory(lab, monkeypatch, options):
    monkeypatch.setattr(sys, "argv", ["probe", *options])
    with pytest.raises(SystemExit) as exc:
        probe.main()
    assert exc.value.code == 2 and lab.opened == []


def test_finite_but_incorrect_gpu_values_are_rejected():
    rng = np.random.default_rng(42)
    a = rng.standard_normal((4, 1024), dtype=np.float32)
    b = rng.standard_normal((1024, 4), dtype=np.float32)
    actual = a @ b
    assert probe.verify_product(a, b, actual) < 1e-3
    for value in (0, np.inf, np.nan):
        bad = actual.copy()
        bad[1, 0] = value
        with pytest.raises(RuntimeError):
            probe.verify_product(a, b, bad)


def stereo_settings(**updates):
    return native_device_io.Settings(
        **(dict(backend="portaudio", host_api="ASIO", output_name="Analog", input_name="Analog") | updates)
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"input_name": ""},
        {"output_name": ""},
        {"host_api": ""},
        {"input_matrix": [[1.0, 0.0], [1.0, 0.0]]},
        {"output_matrix": [[1.0, 0.0], [0.2, 1.0]]},
        {"output_matrix": [[1.0, 0.0], [0.0, 2.0]]},
    ],
)
def test_loopback_requires_explicit_one_to_one_routes(lab, changes):
    lab.config.write_text(stereo_settings(**changes).model_dump_json())
    with pytest.raises(ValueError, match="Loopback"):
        probe.audio_test(lab.config, 2, True, loopback=True)
    assert not lab.opened


@pytest.mark.parametrize("rate", [44100, 48000, 96000])
def test_detect_loopback_delay_at_each_supported_rate(rate):
    rng = np.random.default_rng(42)
    source = rng.uniform(-0.01, 0.01, (4096, 2)).astype(np.float32)
    captured = rng.uniform(-0.001, 0.001, (2 * rate, 2)).astype(np.float32)
    first = rate // 4 + 1350
    captured[first : first + len(source)] += 0.6 * source
    result = probe.measure_return(source, captured, rate // 4, rate)
    assert [row["delay_frames"] for row in result] == [1350, 1350]
    assert all(0.9 < row["correlation"] <= 1.0 and row["opposite_channel_correlation"] < 0.12 for row in result)


@pytest.mark.parametrize("damage", ["mono", "swap", "invert", "noise", "mute", "nan", "skew", "clip", "truncate"])
def test_loopback_rejects_bad_returns(damage):
    source = np.random.default_rng(42).uniform(-0.01, 0.01, (4096, 2))
    capture = np.pad(source, ((512, 2048), (0, 0)))
    if damage == "mono":
        capture[:, 1] = capture[:, 0]
    elif damage == "swap":
        capture = capture[:, ::-1]
    elif damage == "invert":
        capture[:, 0] *= -1
    elif damage == "noise":
        capture = np.random.default_rng(123).uniform(-0.01, 0.01, capture.shape)
    elif damage == "mute":
        capture[:] = 0
    elif damage == "nan":
        capture[100] = np.nan
    elif damage == "skew":
        capture[:, 0] = np.roll(capture[:, 0], 1024)
    elif damage == "clip":
        capture[100] = 1
    elif damage == "truncate":
        capture = capture[:512]
    with pytest.raises(RuntimeError):
        probe.measure_return(source, capture, 128, 48000)


def test_loopback_cli_never_runs_without_audio_consent(lab, monkeypatch):
    monkeypatch.setattr(sys, "argv", ["probe", "--loopback", "--audio-settings", str(lab.config)])
    with pytest.raises(SystemExit) as exc:
        probe.main()
    assert exc.value.code == 2 and not lab.opened


def test_compiled_duplex_returns_selected_channels_through_in_memory_cable(
    compiled_audio_core_build, monkeypatch, tmp_path
):
    """Use the production C++ callback and matrices. Substitute only driver and clock."""
    import ctypes as ct
    from app import cpp_audio

    clock = SimpleNamespace(now=0.0, current=None)
    callback_type = ct.CFUNCTYPE(ct.c_int, ct.c_void_p, ct.c_void_p, ct.c_ulong, ct.c_void_p, ct.c_ulong, ct.c_void_p)
    streams = []

    class VirtualCable:
        def __init__(self, *, kind, callback, userdata, channels, blocksize, samplerate, **kwargs):
            self.active = self.closed = False
            self.latency = (0.01, 0.01) if kind == "duplex" else 0.01
            self.rate = samplerate
            self.frames = blocksize
            self.userdata = userdata
            self.callback = callback_type(callback)
            self.delay = np.zeros((blocksize, 4), np.float32)
            if kind == "duplex":
                assert channels == (4, 4)
            streams.append(self)

        def start(self):
            assert not self.closed
            self.active = True
            clock.current = self

        def close(self):
            assert not self.closed
            self.closed = True
            self.active = False
            clock.current = None

    def advance(_):
        stream = clock.current
        output = np.empty_like(stream.delay)
        assert (
            stream.callback(stream.delay.ctypes.data, output.ctypes.data, stream.frames, None, 0, stream.userdata) == 0
        )
        assert np.max(np.abs(output)) <= 0.01 and not output[:, :2].any()
        stream.delay[:] = output
        clock.now += stream.frames / stream.rate

    driver = SimpleNamespace(
        _ffi=SimpleNamespace(cast=lambda _, pointer: pointer),
        _StreamBase=VirtualCable,
        AsioSettings=lambda **kw: kw,
        query_hostapis=lambda: [{"type": 3, "name": "ASIO"}],
        query_devices=lambda index=None: (
            [{"name": "Analog", "max_input_channels": 4, "max_output_channels": 4, "hostapi": 0}]
            if index is None
            else {"name": "Analog", "max_input_channels": 4, "max_output_channels": 4, "hostapi": 0}
        ),
    )
    monkeypatch.setattr(native_device_io, "sounddevice", lambda: driver)
    monkeypatch.setattr(native_device_io, "devices", lambda: {"devices": []})
    monkeypatch.setattr(probe, "time", SimpleNamespace(monotonic=lambda: clock.now, sleep=advance))
    monkeypatch.setenv("MTA_AUDIO_CORE_PATH", str(compiled_audio_core_build))
    cpp_audio._load.cache_clear()
    cfg = stereo_settings(
        output_channels=4,
        input_channels=4,
        output_matrix=[[0, 0], [0, 0], [1, 0], [0, 1]],
        input_matrix=[[0, 0, 1, 0], [0, 0, 0, 1]],
    )
    file = tmp_path / "settings.json"
    file.write_text(cfg.model_dump_json())
    target = tmp_path / "report.json"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "probe",
            "--exercise-audio",
            "--loopback",
            "--audio-settings",
            str(file),
            "--require-asio",
            "--seconds",
            "2",
            "--audio-cycles",
            "3",
            "--output",
            str(target),
        ],
    )
    try:
        assert probe.main() == 0, target.read_text()
    finally:
        cpp_audio._load.cache_clear()
    data = json.loads(target.read_bytes())
    assert not data["certified"] and "pcm" not in target.read_text()
    result = data["checks"]["physical_audio"]
    assert result["cycles_completed"] == 3 and result["verified"] and not result["physical_device_attested"]
    assert len(streams) == 6 and all(stream.closed for stream in streams)
    for cycle in result["cycles"]:
        loop = cycle["loopback"]
        assert loop["inputs"] == loop["outputs"] == [3, 4]
        assert [x["delay_frames"] for x in loop["channels"]] == [512, 512]
        assert cycle["state"]["underruns"] == 0


@pytest.mark.parametrize(
    "fault", ["none", "ambiguous", "disconnected", "timeout", "swap", "duplicate", "changed", "error"]
)
def test_exact_midi_burst_returns_without_notes_or_panic(fault, monkeypatch, tmp_path):
    from app import midi_devices

    clock = SimpleNamespace(now=1.0)
    fake_time = SimpleNamespace(monotonic=lambda: clock.now, sleep=lambda dt: setattr(clock, "now", clock.now + dt))
    sent = []
    closed = []
    receiver = SimpleNamespace()

    class Port:
        def __init__(self, name):
            self.name = name

        def get_ports(self):
            if fault == "disconnected" and sent and self.name == "In":
                return []
            if fault == "ambiguous" and self.name == "Out":
                return ["Out", "Out"]
            if fault == "changed" and sent and self.name == "Out":
                return ["Other"]
            return [self.name]

        def open_port(self, number, name):
            assert number == 0 and name == "MTA Audio Editor"

        def ignore_types(self, **kw):
            assert all(kw.values())

        def set_callback(self, function):
            receiver.receive = function

        def cancel_callback(self):
            receiver.receive = None

        def send_message(self, message):
            assert message[0] == 0xAF and len(message) == 3
            if fault == "error":
                raise OSError("driver error")
            sent.append(message.copy())
            if fault == "timeout":
                return
            clock.now += 0.001
            data = [message[0], 127, message[2]] if fault == "swap" else message
            receiver.receive((data, 0), None)
            if fault == "duplicate" and len(sent) == 8:
                receiver.receive((data, 0), None)

        def close_port(self):
            closed.append(self.name)

        def delete(self):
            assert self.name in closed

    monkeypatch.setitem(sys.modules, "rtmidi", SimpleNamespace(MidiIn=lambda: Port("In"), MidiOut=lambda: Port("Out")))
    monkeypatch.setattr(midi_devices, "time", fake_time)
    monkeypatch.setattr(probe, "time", fake_time)
    monkeypatch.setattr(probe, "inventory", lambda: dict(checks={}, certified=False))
    path = tmp_path / "report.json"
    monkeypatch.setattr(
        sys, "argv", ["probe", "--exercise-midi", "--midi-input", "In", "--midi-output", "Out", "--output", str(path)]
    )
    assert probe.main() == int(fault != "none")
    report = json.loads(path.read_bytes())
    result = report["checks"]["midi_loopback"]
    assert result["verified"] == (fault == "none") and not report["certified"]
    assert closed == ["Out", "In"] and receiver.receive is None
    if fault == "none":
        assert result["messages"] == len(sent) == 8 and not result["physical_device_attested"]
        assert result["first_return_ms"] == pytest.approx(1) and result["last_return_ms"] == pytest.approx(8)
        assert [x[1] for x in sent] == list(range(8))


@pytest.mark.parametrize(
    "args", [["--exercise-midi"], ["--exercise-midi", "--midi-input", "In"], ["--midi-output", "Out"]]
)
def test_midi_requires_opt_in_and_explicit_ports(args, monkeypatch):
    monkeypatch.setattr(sys, "argv", ["probe", *args])
    with pytest.raises(SystemExit) as exc:
        probe.main()
    assert exc.value.code == 2
