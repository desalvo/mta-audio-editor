import json
from pathlib import Path
import subprocess

import pytest

from app import dependency_audit as audit


def payload(name="pillow", version="13.0.0", advisory=audit.ADVISORY, fixes=()):
    return {
        "dependencies": [{"name": name, "version": version, "vulns": [{"id": advisory, "fix_versions": list(fixes)}]}],
        "fixes": [],
    }


def test_only_named_unfixed_issue(capsys):
    assert audit.review(payload(), 1) == 0
    assert "ACCEPTED RISK" in capsys.readouterr().err
    assert audit.review(payload(advisory=audit.ALIAS), 1) == 0
    assert audit.review(payload(fixes=["13.1.0"]), 1) == 1
    assert audit.review(payload(name="other"), 1) == 1
    assert audit.review(payload(version="13.0.1"), 1) == 1
    report = payload()
    report["dependencies"].extend(payload(advisory="other")["dependencies"])
    assert audit.review(report, 1) == 1
    report["dependencies"] = [{"name": "clean", "version": "1", "vulns": []}]
    assert audit.review(report, 0) == 0
    with pytest.raises(ValueError):
        audit.review(report, 1)


@pytest.mark.parametrize("data,code", [({}, 1), (payload(), 2), (payload(), 0), ({"dependencies": [], "fixes": []}, 0)])
def test_bad_scan_does_not_pass(monkeypatch, data, code):
    def run(args, **kw):
        assert "pip_audit" in args and "--strict" in args and "--cache-dir" in args
        return subprocess.CompletedProcess(args, code, stdout=json.dumps(data))

    monkeypatch.setattr(subprocess, "run", run)
    assert audit.main(["pip-audit", "-r", "requirements.txt", "--strict"]) != 0


def test_audit_paths():
    root = Path(__file__).resolve().parents[1]
    command = "python app/dependency_audit.py pip-audit -r"
    assert (root / ".github/workflows/ci-cd.yml").read_text().count(command) == 6
    assert (root / "scripts/production_gate.sh").read_text().count(command) == 2
