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


def artifacts(root):
    data = fixture()
    jobs = json.loads(data[JOBS])
    for job in jobs["jobs"]:
        key, arch = next(key for key, name in matrix.RUNNERS.items() if name == job["name"])
        # Successful Windows job inherited from the first attempt.
        attempt = 1 if job["id"] == 1 else 2
        job["run_attempt"] = 2
        job["steps"].append(dict(name=f"Save F5 receipts (attempt {attempt})", conclusion="success"))
        env = dict(GITHUB_JOB=key, RUNNER_ARCH=arch, GITHUB_SHA=SHA, GITHUB_RUN_ID="42",
                   GITHUB_RUN_ATTEMPT=str(attempt), RUNNER_TEMP=str(root))
        for line in data.pop(f"actions/jobs/{job['id']}/logs").splitlines()[1:]:
            matrix.save_receipt(json.loads(line.split("MTA_NC_RESULT ")[1]), env)
        (root / "mta-f5").rename(root / f"f5-receipt-{key}-{arch}-{attempt}")
    data[JOBS] = json.dumps(jobs)
    return data


def test_artifacts_match_legacy_evidence_across_attempts(tmp_path):
    data = artifacts(tmp_path)
    (tmp_path / "f5-receipt-native-windows-X64-2").mkdir()
    assert matrix.collect(42, SHA, data.__getitem__, tmp_path) == matrix.collect(42, SHA, fixture().__getitem__)


@pytest.mark.parametrize("change", ["target", "run_id", "attempt", "schema", "file", "missing", "extra",
                                    "duplicate", "oversize", "swapped", "link", "no-step", "failed-step"])
def test_corrupt_artifact_never_falls_back_to_logs(tmp_path, change):
    data = artifacts(tmp_path)
    folder = tmp_path / "f5-receipt-native-windows-X64-1"
    path = folder / "exe.json"
    payload = json.loads(path.read_text())
    if change == "missing":
        path.unlink()
    elif change == "file":
        path.rename(folder / "dmg.json")
    elif change == "extra":
        (folder / "extra.json").touch()
    elif change == "link":
        moved = path.rename(tmp_path / "real")
        path.symlink_to(moved)
    elif change == "duplicate":
        path.write_text('{"schema":1,' + path.read_text()[1:])
    elif change == "oversize":
        path.write_text(path.read_text() + " " * 16384)
    elif change == "swapped":
        payload["row"]["format"] = ".dmg"
        path.write_text(json.dumps(payload))
    elif change.endswith("-step"):
        jobs = json.loads(data[JOBS])
        steps = jobs["jobs"][0]["steps"]
        if change == "no-step":
            steps.pop()
        else:
            steps[-1]["conclusion"] = "failure"
        data[JOBS] = json.dumps(jobs)
    else:
        payload[change] = dict(target="other", run_id=43, attempt=2, schema=True)[change]
        path.write_text(json.dumps(payload))
    with pytest.raises(ValueError):
        matrix.collect(42, SHA, data.__getitem__, tmp_path)


def test_cli_partial_and_invalid_runs_have_nonempty_summary(tmp_path, monkeypatch):
    data = artifacts(tmp_path)
    jobs = json.loads(data[JOBS])
    jobs["jobs"][2]["conclusion"] = "cancelled"
    data[JOBS] = json.dumps(jobs)
    output = tmp_path / "f5-installed.json"
    summary = tmp_path / "summary.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
    monkeypatch.setattr(matrix, "github", data.__getitem__)
    args = ["--run", "42", "--commit", SHA, "--receipts", str(tmp_path), "--output", str(output)]
    assert matrix.main(args) == 1
    assert json.loads(output.read_text())["installed"] == 6
    assert "6/7 packages · 48/56 checks" in summary.read_text() and ".dmg | Missing" in summary.read_text()
    output.unlink()
    data[JOBS] = "invalid"
    assert matrix.main(args) == 2 and not output.exists()
    assert "Collection failed" in summary.read_text()


def test_legacy_escape_retry_keeps_terminal_data_private(monkeypatch, capsys):
    data = fixture()
    calls = []

    def command(args, **kwargs):
        calls.append(args)
        path = args[4].split(matrix.REPO + "/")[1]
        if path == "actions/jobs/1/logs":
            if "--allow-escape-sequences" not in args:
                raise matrix.subprocess.CalledProcessError(
                    1, args, stderr=b"the response contains terminal escape sequences; pass --allow-escape-sequences")
            return b"\x1b[31mWindows build\x1b[0m\n" + data[path].encode()
        return data[path].encode()

    monkeypatch.setattr(matrix.subprocess, "check_output", command)
    assert matrix.main(["--run", "42", "--commit", SHA]) == 0
    captured = capsys.readouterr()
    assert "\x1b" not in captured.out + captured.err and json.loads(captured.out)["checks"] == 56
    assert sum("--allow-escape-sequences" in args for args in calls) == 1


@pytest.mark.parametrize("path,error", [(BASE, b"the response contains terminal escape sequences"),
                                         ("actions/jobs/1/logs", b"access denied")])
def test_never_retry_unrelated_errors(path, error, monkeypatch):
    def command(args, **kwargs):
        assert "--allow-escape-sequences" not in args
        raise matrix.subprocess.CalledProcessError(1, args, stderr=error)
    monkeypatch.setattr(matrix.subprocess, "check_output", command)
    with pytest.raises(matrix.subprocess.CalledProcessError):
        matrix.github(path)


def test_workflow_uses_structured_files_instead_of_redirected_job_logs():
    jobs = yaml.safe_load((ROOT / ".github/workflows/ci-cd.yml").read_text())["jobs"]
    job = jobs["native-nc-evidence"]
    for key in job["needs"]:
        save, = [s for s in jobs[key]["steps"] if s.get("name", "").startswith("Save F5 receipts")]
        assert save["with"]["name"] == "f5-receipt-${{ github.job }}-${{ runner.arch }}-${{ github.run_attempt }}"
        assert save["with"]["if-no-files-found"] == "error"
    download, = [s for s in job["steps"] if s.get("uses", "").startswith("actions/download-artifact")]
    assert download["with"]["merge-multiple"] is False
    assert download["with"]["pattern"] == "f5-receipt-*"
    cli, = [s["run"] for s in job["steps"] if "native_matrix.py" in s.get("run", "")]
    assert "--receipts" in cli and "--output f5-installed.json" in cli and ">" not in cli


@pytest.mark.parametrize('bad_id', [-1, 0, True, '123', 2])
def test_installed_jobs_must_be_distinct_positive_integers(bad_id):
    data = fixture()
    jobs = json.loads(data[JOBS])
    jobs['jobs'][-1]['id'] = bad_id
    data[JOBS] = json.dumps(jobs)
    with pytest.raises(ValueError, match='installer job'):
        matrix.collect(42, SHA, data.__getitem__)


def test_automatic_summary_exposes_only_checked_job_links_and_digests(tmp_path, monkeypatch):
    data = artifacts(tmp_path)
    summary = tmp_path / 'summary.md'
    monkeypatch.setenv('GITHUB_STEP_SUMMARY', str(summary))
    monkeypatch.setattr(matrix, 'github', data.__getitem__)
    output = tmp_path / 'result.json'
    assert matrix.main(['--run', '42', '--commit', SHA, '--receipts', str(tmp_path), '--output', str(output)]) == 0
    evidence = json.loads(output.read_bytes())
    markdown = summary.read_text(encoding='utf-8')
    assert '7/7 packages · 56/56 checks' in markdown
    assert markdown.count('| Passed | 8/8 |') == 7
    assert 'MTA_NC_RESULT' not in markdown and '\x1b' not in markdown
    for row in evidence['receipts']:
        assert f"https://github.com/{matrix.REPO}/actions/runs/42/job/{row['job_id']}" in markdown
        assert row['installer'][:12] in markdown
        assert row['local_pcm'] not in markdown and row['remote_pcm'] not in markdown


def test_archived_f5_report_covers_one_verified_main_push():
    plan = json.loads((ROOT / "docs/RC_EXECUTION_STRATEGY_R210.json").read_bytes())
    proof = json.loads((ROOT / plan["native_proof"]).read_bytes(), object_pairs_hook=matrix.unique)
    run = proof["run"]
    assert run["repository"]["full_name"] == run["head_repository"]["full_name"] == matrix.REPO
    assert (run["head_branch"], run["event"], run["path"]) == ("main", "push", ".github/workflows/ci-cd.yml")
    sha = "28910d2fc9515278ab8b4a147957b48ccc23c250"
    assert (run["id"], run["run_attempt"], run["head_sha"]) == (52645264197, 1, sha)
    assert proof["criterion"] == "F5" and proof["conclusion"] == "success"
    assert proof["path"] == "docs/validation/r210/rc-music/native-28910d2.json"
    raw = (ROOT / proof["path"]).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == proof["sha256"]
    report = json.loads(raw, object_pairs_hook=matrix.unique)
    assert report["commit"] == sha and report["run_id"] == run["id"]
    assert report["complete"] is True and not report["missing"]
    assert report["installed"] == len(report["receipts"]) == 7 and report["checks"] == 56
    assert len({r["installer"] for r in report["receipts"]}) == 7
    jobs = {job["name"]: job for job in proof["jobs"]}
    assert len(proof["jobs"]) == len(jobs) == 5 and jobs.keys() == matrix.TARGETS.keys()
    job_ids = [j["id"] for j in jobs.values()] + [proof["summary_job_id"]]
    assert len(set(job_ids)) == 6 and all(type(i) is int and i > 0 for i in job_ids)
    for name, (system, _, _, formats) in matrix.TARGETS.items():
        job = jobs[name]
        assert (job["head_sha"], job["run_id"], job["conclusion"]) == (sha, run["id"], "success")
        assert [(step["name"], step["conclusion"]) for step in job["steps"]] == [
            (f"Validate installed {system} private local and HTTPS modes", "success"),
            ("Save F5 receipts (attempt 1)", "success"),
        ]
        rows = [r for r in report["receipts"] if r["target"] == name]
        assert sorted(r["format"] for r in rows) == sorted(formats)
        for row in rows:
            assert row["job_id"] == job["id"]
            matrix.verify_row(row, name, sha)
    artifacts = proof["artifacts"]
    assert len({a["id"] for a in artifacts}) == len(artifacts) == 6
    expected = {f"f5-receipt-{name}-{arch}-1" for name, arch in matrix.RUNNERS}
    assert {a["name"] for a in artifacts} == expected | {f"f5-installed-{sha}-1"}
    for record in artifacts:
        assert record["size_in_bytes"] > 0 and record["digest"].startswith("sha256:")
        assert len(bytes.fromhex(record["digest"][7:])) == 32
