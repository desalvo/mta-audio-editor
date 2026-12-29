"""F5 must refer to the installed artifacts of the exact push under review."""

import hashlib
import importlib.util
import json
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("matrix", ROOT / ".github/rc/native_matrix.py")
matrix = importlib.util.module_from_spec(spec)
spec.loader.exec_module(matrix)
SHA = "1" * 40
BASE = "actions/runs/42"
JOBS = BASE + "/jobs?filter=latest&per_page=100"


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def fixture():
    identity = {"full_name": matrix.REPO}
    run = dict(repository=identity, head_repository=identity, head_sha=SHA, head_branch="main",
               event="push", path=".github/workflows/ci-cd.yml", id=42)
    jobs = []
    data = {BASE: json.dumps(run)}
    for number, (name, (system, platform, arch, formats)) in enumerate(matrix.TARGETS.items(), 1):
        steps = [dict(name=f"Validate installed {system} private local and HTTPS modes", conclusion="success")]
        jobs.append(dict(id=number, name=name, head_sha=SHA, conclusion="success", run_id=42, steps=steps))
        rows = []
        for ext in formats:
            row = dict(installer=digest(name + ext), executable=digest(name), local_pcm=digest("local"),
                       remote_pcm=digest("remote"), installed=True, frozen=True, os=system, checks=matrix.CHECKS,
                       commit=SHA, arch=arch, format=ext, platform=platform)
            rows.append("2026-12-29T11:10:00.001Z MTA_NC_RESULT " + json.dumps(row))
        data[f"actions/jobs/{number}/logs"] = "Build logs\n" + "\n".join(rows)
    data[JOBS] = json.dumps(dict(total_count=len(jobs), jobs=jobs))
    return data


def test_seven_distinct_installed_results():
    report = matrix.collect(42, SHA, fixture().__getitem__)
    assert report["complete"] and (report["checks"], report["installed"]) == (56, 7)
    assert not report["missing"]


def test_incomplete_apple_validation_is_explicit():
    data = fixture()
    jobs = json.loads(data[JOBS])
    for job in jobs["jobs"]:
        if "macOS" in job["name"]:
            job["conclusion"] = "cancelled"
    data[JOBS] = json.dumps(jobs)
    report = matrix.collect(42, SHA, data.__getitem__)
    assert not report["complete"] and report["installed"] == 5 and len(report["missing"]) == 2


@pytest.mark.parametrize("field,value", [
    ("head_sha", "a" * 40), ("id", 1), ("event", "workflow_dispatch"), ("head_branch", "feature"),
    ("path", ".github/workflows/other.yml"), ("head_repository", {"full_name": "other/repo"}),
])
def test_wrong_run(field, value):
    data = fixture()
    data[BASE] = json.dumps({**json.loads(data[BASE]), field: value})
    with pytest.raises(ValueError):
        matrix.collect(42, SHA, data.__getitem__)


@pytest.mark.parametrize("field,value", [
    ("installed", 1), ("frozen", False), ("commit", "b" * 40), ("checks", matrix.CHECKS[:-1]),
    ("platform", "darwin"), ("arch", "x86_64"), ("format", ".rpm"), ("installer", "0" * 64),
    ("local_pcm", digest("remote")), ("executable", "bad"),
])
def test_tampered_result(field, value):
    data = fixture()
    key = "actions/jobs/1/logs"
    row = json.loads(data[key].split("MTA_NC_RESULT ")[1])
    env = dict(GITHUB_JOB="native-windows", RUNNER_ARCH="X64", GITHUB_SHA=SHA)
    matrix.verify_runner(row, env)
    row[field] = value
    with pytest.raises(ValueError):
        matrix.verify_runner(row, env)
    data[key] = "MTA_NC_RESULT " + json.dumps(row)
    with pytest.raises(ValueError):
        matrix.collect(42, SHA, data.__getitem__)


def test_ambiguous_evidence_is_refused():
    for change in (lambda s: s + "\n" + s, lambda s: s.replace('{"installer"', '{"installed":false,"installer"'), lambda s: ""):
        data = fixture()
        key = "actions/jobs/1/logs"
        data[key] = change(data[key])
        with pytest.raises(ValueError):
            matrix.collect(42, SHA, data.__getitem__)


def test_refuse_unrelated_or_incomplete_validation_steps():
    for change in ({"steps": []}, {"run_id": 43}, {"head_sha": "b" * 40}):
        data = fixture()
        jobs = json.loads(data[JOBS])
        jobs["jobs"][0].update(change)
        data[JOBS] = json.dumps(jobs)
        with pytest.raises(ValueError):
            matrix.collect(42, SHA, data.__getitem__)


def test_read_only_collection_after_installed_checks():
    jobs = yaml.safe_load((ROOT / ".github/workflows/ci-cd.yml").read_text())["jobs"]
    job = jobs["native-nc-evidence"]
    assert job["permissions"] == {"actions": "read", "contents": "read"}
    assert set(job["needs"]) == {"native-linux", "native-macos", "native-windows"}
    for key in job["needs"]:
        system = {"native-linux": "Linux", "native-macos": "macOS", "native-windows": "Windows"}[key]
        assert any(step.get("name") == f"Validate installed {system} private local and HTTPS modes"
                   for step in jobs[key]["steps"])
