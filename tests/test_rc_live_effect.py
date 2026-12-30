"""Use the native host and pin the Windows file and every macOS bundle member."""

import hashlib
import importlib.util
import io
import os
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("live_effect", ROOT / ".github/rc/live_effect.py")
effect = importlib.util.module_from_spec(spec)
spec.loader.exec_module(effect)


@pytest.mark.parametrize("job", ["native-windows", "native-macos"])
def test_full_ci_runs_effect_with_native_host(job):
    steps = yaml.safe_load((ROOT / ".github/workflows/ci-cd.yml").read_text())["jobs"][job]["steps"]
    (probe,) = [s for s in steps if "live_effect.py" in s.get("run", "")]
    assert "needs.quality.outputs.full_validation" in probe["if"]
    assert not probe.get("continue-on-error")
    assert any("build_vst3_runtime.py" in s.get("run", "") for s in steps[: steps.index(probe)])
    assert effect.COMMIT == "05e8f0b3c4851e77485d7e842dc0355b44106471"


@pytest.mark.parametrize("system", ["Windows", "Darwin"])
@pytest.mark.parametrize("damage", ["none", "corrupt", "truncate", "extend", "reuse"])
def test_accept_only_exact_native_files(tmp_path, monkeypatch, system, damage):
    files = effect.FILES[system]
    assert len(files) == (5 if system == "Darwin" else 1)
    assert all(size > 0 and len(bytes.fromhex(sha)) == 32 for size, sha in files.values())
    fixture = {name: (name + "effect").encode() for name in files}
    monkeypatch.setitem(
        effect.FILES, system, {name: (len(data), hashlib.sha256(data).hexdigest()) for name, data in fixture.items()}
    )
    requests = []

    def fetch(url, timeout):
        base = f"https://raw.githubusercontent.com/spotify/pedalboard/{effect.COMMIT}/tests/plugins/effect/{system}/CHOWTapeModel.vst3"
        assert url.startswith(base) and timeout == 60
        suffix = url[len(base) :]
        requests.append(suffix)
        data = fixture[suffix]
        if suffix == list(files)[-1]:
            data = {"corrupt": b"X" * len(data), "truncate": data[:-1], "extend": data + b"X"}.get(damage, data)
        return io.BytesIO(data)

    dest = tmp_path / "fixture"
    if damage == "reuse":
        dest.mkdir()
        with pytest.raises(FileExistsError):
            effect.prepare(dest, system, fetch)
        assert not requests
    elif damage != "none":
        with pytest.raises(ValueError, match="mismatch"):
            effect.prepare(dest, system, fetch)
        assert not (dest / (effect.PLUGIN + requests[-1])).exists()
    else:
        path = effect.prepare(dest, system, fetch)
        assert path.parent == dest and requests == list(files)
        for suffix, data in fixture.items():
            assert Path(str(path) + suffix).read_bytes() == data


@pytest.mark.skipif(not os.getenv("MTA_TEST_LIVE_VST3"), reason="Requires the real CI effect")
def test_real_live_effect_snapshot_and_transport(monkeypatch):
    path = Path(os.environ["MTA_TEST_LIVE_VST3"]).resolve(strict=True)
    monkeypatch.setenv("MTA_NATIVE_SINGLE_USER", "true")
    monkeypatch.setenv("MTA_VST3_PATHS", str(path.parent))
    result = effect.exercise(path)
    assert result["rate"] == 48000 and result["transport"] and result["state_restored"]
    assert 8192 <= result["frames"] <= 16384
    assert len(bytes.fromhex(result["output_sha256"])) == 32


@pytest.mark.parametrize("label,key", [("Input Gain", "input_gain"), ("Input Gain [dB]", "input_gain_db")])
def test_select_input_gain_by_native_label_including_windows_units(label, key):
    from types import SimpleNamespace
    from pedalboard._pedalboard import to_python_parameter_name

    control = SimpleNamespace(name=label, label="")
    assert to_python_parameter_name(control) == key
    controls = {"output_gain": SimpleNamespace(name="Output Gain"), key: control}
    assert effect.input_gain_key(controls) == key


@pytest.mark.parametrize("labels", [[], ["Output Gain"], ["Input Gain", "Input Gain [dB]"]])
def test_never_restore_an_unrelated_or_ambiguous_control(labels):
    from types import SimpleNamespace

    parameters = {str(i): SimpleNamespace(name=name) for i, name in enumerate(labels)}
    with pytest.raises(RuntimeError, match="Expected one CHOW Tape input gain"):
        effect.input_gain_key(parameters)
