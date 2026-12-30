"""Recompute the recorded lab results. A lab pass cannot sign off hardware."""

from collections import Counter
import hashlib
import json
from pathlib import Path
import runpy

import pytest

ROOT = Path(__file__).resolve().parents[1]
LAB = ROOT / "docs" / "validation" / "r210" / "rc-music"
DUPLEX = runpy.run_path(str(ROOT / ".github" / "rc" / "virtual_duplex.py"))


def evidence(name):
    return json.loads((LAB / name).read_bytes())


def check_sources(sources):
    assert sources
    for name, digest in sources.items():
        path = (ROOT / name).resolve(strict=True)
        assert path.is_relative_to(ROOT)
        assert hashlib.sha256(path.read_bytes()).hexdigest() == digest, name


def test_reports_are_separate_from_hardware_approval():
    plan = json.loads((ROOT / "docs/RC_EXECUTION_STRATEGY_R210.json").read_bytes())
    gate = next(row for row in plan["original_criteria"] if row["id"] == "G6")
    assert gate["weight"] == 1 and gate["state"] == "environment_blocked"
    assert "G6" in plan["remaining_original_criteria"]
    receipt = evidence("G6.json")
    assert receipt["criterion"] == "G6" and receipt["hardware_accepted"] is False
    assert receipt["listening"] is False and receipt["release_candidate"] is False
    assert set(receipt["pending"]) >= {"physical_audio", "physical_midi", "rocm_inference", "listening"}
    assert {str((LAB / name).relative_to(ROOT)) for name in (
        "duplex.json", "midi-pcm.json", "guide-no-hip.json", "g6-vst3.json"
    )} <= set(receipt["files"])
    check_sources(receipt["files"])


@pytest.mark.parametrize(("filename", "version"), [("duplex.json", "V19.6."), ("duplex-19.7.json", "V19.7.")])
def test_duplex_and_clock_results_match_the_measured_core(filename, version):
    audio = evidence(filename)
    assert version in audio["portaudio"]
    assert str((LAB / filename).relative_to(ROOT)) in evidence("G6.json")["files"]
    midi = evidence("midi-pcm.json")
    check_sources(audio["sources"])
    check_sources(midi["sources"])
    assert midi["probe_sha256"] == hashlib.sha256((ROOT / ".github/rc/midi_pcm.py").read_bytes()).hexdigest()
    assert midi["core_sha256"] == audio["core_sha256"]
    assert midi["offline"] and not audio["certified"]
    for result in (audio, midi):
        assert result["physical"] is result["device_latency_measured"] is result["listening"] is False
    assert Counter((c["rate"], c["block"]) for c in audio["cycles"]) == {
        (r, b): 2 for r in (44100, 48000, 96000) for b in (512, 1024)
    }
    assert sum(c["frames"] for c in audio["cycles"]) == audio["frames"] == 1504800
    for c in audio["cycles"]:
        assert c["frames"] == 2 * c["rate"] and c["underruns"] == 0
        assert c["elapsed_seconds"] >= 1.75 and c["delay_frames"] >= 8192
        assert len(c["correlation"]) == len(c["cross_channel"]) == 2
        assert min(c["correlation"]) >= 0.999 and max(c["cross_channel"]) < 0.2
    assert len(midi["cases"]) == 9 and midi["mismatched_frames"] == 0
    for name, expected in (("frames", 7019910), ("blocks", 31287), ("restarts", 162)):
        assert sum(c[name] for c in midi["cases"]) == midi[name] == expected


def test_voice_report_distinguishes_cpu_from_hip():
    voice = evidence("guide-no-hip.json")
    check_sources({"app/" + name: digest for name, digest in voice["source_sha256"].items()})
    assert voice["requested"] == "no-hip" and voice["hip"] is None
    assert voice["explicit_rocm_refused"] and voice["automatic_cpu_identical"]
    assert voice["certified"] is voice["neural_inference"] is voice["listening"] is False
    rows = voice["renders"]
    assert len({c["voice"] for c in rows}) == 17
    assert len({c["cpu"]["pcm_sha256"] for c in rows}) == len(rows) == 34
    assert {(c["voice"], c["language"]) for c in rows} == {
        (c["voice"], lang) for c in rows for lang in ("it", "en")
    }
    for c in rows:
        assert "rocm" not in c and abs(c["cpu"]["error_cents"]) < 1 and 0 < c["cpu"]["peak"] < 1


def test_plugin_state_and_signal_results():
    report = evidence("g6-vst3.json")
    assert report["listening"] is report["physical_hardware"] is False
    lab = report["lab"]
    check_sources(lab["files"])
    assert lab["tampered_fixture_rejected"] and lab["tampered_wheel_rejected"]
    assert len(lab["surge_xt"]["passed"]) == 6 and lab["surge_xt"]["virtual_output"]
    assert len(lab["chow_tape"]) == 2
    outputs = {}
    for build in lab["chow_tape"]:
        cases = build["cases"]
        assert len(cases) == 6
        assert {(r["rate"], r["input_block_frames"]) for r in cases} == {
            (r, b) for r in (44100, 48000, 96000) for b in (128, 512)
        }
        for r in cases:
            assert r["reopened_gain"] == pytest.approx(0.25, abs=1e-4)
            assert r["host_pause_seek"] and r["stereo_frames"] == 16384
            assert min(r["wet_minus_dry_rms"]) > 1e-5 and 0 < r["peak"] < 1
        outputs[build["wheel_origin"]] = {(r["rate"], r["input_block_frames"]): r["output_sha256"] for r in cases}
    assert outputs["el9"] == outputs["el10"]


@pytest.mark.parametrize("damage", ["wrong_device", "missing_frames", "underflow", "too_fast", "crosstalk",
                                    "skew", "nan", "wrong_delay", "missing_channel", "other_driver"])
def test_virtual_cable_rejects_bad_returns(damage):
    state = {"host_api": "ALSA", "output_device": "mtalab", "device_backend": "portaudio",
             "output_channels": 2, "rate": 48000, "position": 96000, "failed": 0, "ended": 1, "underruns": 0}
    channels = [dict(delay_frames=8704, correlation=1.0, opposite_channel_correlation=0.05) for _ in range(2)]
    loop = {"channels": channels, "outputs": [1, 2], "inputs": [1, 2], "input_device": "mtalab"}
    row = {"state": state, "loopback": loop, "elapsed_seconds": 2, "frames_sent": 96000}
    check = DUPLEX["check"]
    assert check(row, 48000, 512)["delay_frames"] == 8704
    if damage == "wrong_device":
        loop["input_device"] = "default"
    elif damage == "other_driver":
        state["host_api"] = "ASIO"
    elif damage == "missing_frames":
        state["position"] -= 1
    elif damage == "underflow":
        state["underruns"] = 1
    elif damage == "too_fast":
        row["elapsed_seconds"] = 0.001
    elif damage == "crosstalk":
        channels[0]["opposite_channel_correlation"] = 0.7
    elif damage == "skew":
        channels[0]["delay_frames"] += 512
    elif damage == "nan":
        channels[1]["correlation"] = float("nan")
    elif damage == "wrong_delay":
        for c in channels:
            c["delay_frames"] = 20
    else:
        channels.pop()
    with pytest.raises(RuntimeError):
        check(row, 48000, 512)
