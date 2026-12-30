"""Private RC software evidence must be complete, current and distinct from stable."""

import json
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
CI = ROOT / ".github" / "workflows"


@pytest.fixture
def candidate(monkeypatch):
    monkeypatch.syspath_prepend(str(ROOT / ".github" / "rc"))
    import private_candidate as rc

    plan = json.loads(rc.PLAN.read_bytes())
    # Historical data exercises the validator only, never the CI delivery path.
    matrix = json.loads((ROOT / "docs/validation/r210/rc-music/native-28910d2.json").read_bytes())
    return rc, plan, matrix


def test_private_candidate_reports_residual_work_and_binds_receipts(candidate, tmp_path, monkeypatch):
    rc, plan, matrix = candidate
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("GITHUB_RUN_ID", str(matrix["run_id"]))
    monkeypatch.setenv("GITHUB_SHA", matrix["commit"])
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", "summary.md")
    Path("f5-installed.json").write_text(json.dumps(matrix))
    monkeypatch.setenv("FULL_VALIDATION", "false")
    with pytest.raises(ValueError):
        rc.main()
    assert not Path("private-candidate.json").exists()
    monkeypatch.setenv("FULL_VALIDATION", "true")
    rc.main()
    report = json.loads(Path("private-candidate.json").read_bytes())
    assert report["version"] == plan["private_candidate"]["version"] == "0.3.0-rc1"
    assert report["channel"] == "early" and report["profile"] == "private-nc"
    assert len(report["software_criteria"]) == 40
    assert {"F4", "F5", "F6"} <= set(report["software_criteria"])
    assert report["production_open"] == ["G6"] and report["stable_authorized"] is False
    assert report["during_rc"] == {"G6": ["physical_audio", "physical_midi", "rocm_inference", "listening"]}
    assert report["commit"] == matrix["commit"] and report["run_id"] == matrix["run_id"]
    assert "56 checks on 7 installed packages" in Path("summary.md").read_text()


@pytest.mark.parametrize("change", ["run", "commit", "receipt", "duplicate", "omission", "checks"])
def test_candidate_rejects_mixed_incomplete_or_reused_evidence(candidate, change):
    rc, plan, matrix = candidate
    commit, run = matrix["commit"], matrix["run_id"]
    rows = matrix["receipts"]
    if change == "run":
        run += 1
    elif change == "commit":
        commit = "e" * 40
    elif change == "receipt":
        rows[0]["commit"] = "e" * 40
    elif change == "duplicate":
        rows[0] = rows[1]
    elif change == "omission":
        rows.pop()
    elif change == "checks":
        rows[1]["checks"].pop()
    with pytest.raises(ValueError):
        rc.evaluate(plan, matrix, commit, run)


@pytest.mark.parametrize("change", ["F4", "F5", "F6", "G5", "waiver", "stable", "profile", "channel"])
def test_deferral_cannot_hide_software_failures_or_drop_final_checks(candidate, change):
    rc, plan, matrix = candidate
    scope = plan["private_candidate"]
    if change == "waiver":
        scope["during_rc"]["G6"].append("plugin_software")
    elif change == "stable":
        scope["required_for_stable"].clear()
    elif change in {"profile", "channel"}:
        scope[change] = "stable"
    else:
        next(r for r in plan["original_criteria"] if r["id"] == change)["state"] = "pending"
    with pytest.raises(ValueError):
        rc.evaluate(plan, matrix, matrix["commit"], matrix["run_id"])


def test_rc_job_needs_software_checks_and_has_no_publish_permission():
    jobs = yaml.safe_load((CI / "ci-cd.yml").read_bytes())["jobs"]
    job = jobs["private-candidate"]
    assert "[private-rc]" in job["if"] and "refs/heads/main" in job["if"]
    assert job["permissions"] == {"contents": "read"}
    assert set(job["needs"]) == {"quality", "security", "vst3-sdk-compile", "container",
                                 "mobile-ios", "mobile-android", "native-nc-evidence"}
    assert job["steps"][1]["with"]["name"] == jobs["native-nc-evidence"]["steps"][-1]["with"]["name"]
    assert "needs.quality.outputs.full_validation" in job["steps"][2]["env"]["FULL_VALIDATION"]
    runs = [step.get("run", "") for step in jobs["quality"]["steps"]]
    for script in ("private_workers.py", "g6_lab.sh", "live_vsti.py"):
        assert any(script in run for run in runs)
    for name in ("native-macos", "native-windows"):
        assert any("Verify native VST3 processing" in s.get("name", "") for s in jobs[name]["steps"])
    server = yaml.safe_load((CI / "server-native-runtime-validation.yml").read_bytes())
    events = server.get("on", server.get(True))
    for event in ("push", "pull_request"):
        assert "docs/RC_EXECUTION_STRATEGY_R210.json" in events[event]["paths"]
