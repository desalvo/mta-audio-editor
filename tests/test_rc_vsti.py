"""Only the two pinned Linux plugins are loaded by the temporary G6 job."""

import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tarfile
import xml.etree.ElementTree as ET

import pytest
import yaml

from scripts import fetch_live_vsti_test_plugin as plugin

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("live_vsti", ROOT / ".github/rc/live_vsti.py")
suite = importlib.util.module_from_spec(spec)
spec.loader.exec_module(suite)


def test_plugin_matches_lab_and_full_ci_provides_both_fixtures():
    proof = json.loads((ROOT / "docs/validation/r210/rc-music/native-audio.json").read_bytes())["plugins"][1]
    assert (plugin.URL, plugin.ARCHIVE_DIGEST, plugin.BINARY_DIGEST) == (
        proof["source"], proof["archive_sha256"], proof["sha256"])
    steps = yaml.safe_load((ROOT / ".github/workflows/ci-cd.yml").read_text())["jobs"]["quality"]["steps"]
    step, = [s for s in steps if "live_vsti.py" in s.get("run", "")]
    assert "steps.quality_scope.outputs.full_validation" in step["if"]
    assert step["env"]["MTA_TEST_VSTI"].endswith("/Surge XT.vst3")
    assert step["env"]["MTA_TEST_LIVE_VST3"].endswith("/CHOWTapeModel.vst3")


@pytest.mark.parametrize("reason", ["ok", "duplicate", "link", "wrong-path", "binary", "archive", "size"])
def test_unpack_only_one_regular_verified_binary(tmp_path, monkeypatch, reason):
    content = b"test fixture"
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode="w:gz") as archive:
        for index in range(2 if reason == "duplicate" else 1):
            info = tarfile.TarInfo(("../" if reason == "wrong-path" else "./") + plugin.RELATIVE)
            if reason == "link":
                info.type = tarfile.SYMTYPE
                info.linkname = "/outside"
            info.size = len(content)
            archive.addfile(info, io.BytesIO(content))
    raw = stream.getvalue()
    monkeypatch.setattr(plugin, "ARCHIVE_SIZE", len(raw))
    monkeypatch.setattr(plugin, "BINARY_SIZE", len(content) + int(reason == "size"))
    if reason != "archive":
        monkeypatch.setattr(plugin, "ARCHIVE_DIGEST", hashlib.sha256(raw).hexdigest())
    if reason != "binary":
        monkeypatch.setattr(plugin, "BINARY_DIGEST", hashlib.sha256(content).hexdigest())
    if reason == "ok":
        assert plugin.install(raw, tmp_path) == tmp_path / "Surge XT.vst3"
        assert (tmp_path / plugin.RELATIVE).read_bytes() == content
        with pytest.raises(FileExistsError):
            plugin.install(raw, tmp_path)
    else:
        with pytest.raises(ValueError):
            plugin.install(raw, tmp_path)
        assert not list(tmp_path.iterdir())


@pytest.mark.parametrize("change", ["ok", "duplicate", "missing", "skipped", "failure", "error", "wrong-module"])
def test_vsti_requires_six_real_passes(tmp_path, change):
    root = ET.Element("testsuite")
    for module, names in suite.CASES.items():
        for name in names:
            node = ET.SubElement(root, "testcase", classname="tests." + module, name=name)
    if change == "missing":
        root.remove(node)
    elif change == "duplicate":
        root.append(node)
    elif change == "wrong-module":
        node.set("classname", "unrelated")
    elif change != "ok":
        ET.SubElement(node, change)
    report = tmp_path / "pytest.xml"
    ET.ElementTree(root).write(report)
    if change == "ok":
        assert suite.validate(report) == 6
    else:
        with pytest.raises(ValueError):
            suite.validate(report)
