"""Recompute the equal-weight precommercial checklist independently of CI."""
from collections import Counter
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "docs" / "RC_EXECUTION_STRATEGY_R210.json"


def test_original_criteria_and_published_percentage_are_consistent():
    plan = json.loads(PLAN.read_bytes())
    rows = plan["original_criteria"]
    assert sorted(row["id"] for row in rows) == [f"{area}{i}" for area in "ABCDEFG" for i in range(1, 7)]
    assert all(row["weight"] == (0 if row["id"] == "A6" else 1) for row in rows)
    assert plan["scope_revision"]["optional"] == ["A6"]
    assert plan["scope_revision"]["applies_to"] == ["RC", "production"]
    assert next(row for row in rows if row["id"] == "A6")["state"] == "optional_unverified"
    # Detect accidental edits to the agreed 42 definitions independently of their status.
    scope = [[row["id"], row["criterion"]] for row in sorted(rows, key=lambda row: row["id"])]
    digest = hashlib.sha256(json.dumps(scope, ensure_ascii=False).encode()).hexdigest()
    assert digest == "d4d7b7efd51226a16d70415cb88563f48c8d03d1895b76a05148cb5d35e1d1a0"
    rows = [row for row in rows if row["weight"]]
    required = Counter(row["id"][0] for row in rows)
    accepted = {row["id"] for row in rows if row["state"] == "verified"}
    assert all(row["evidence"] for row in rows if row["id"] in accepted)
    counts = Counter(key[0] for key in accepted)
    assert plan["progress"] == {
        "verified": len(accepted),
        "total": len(rows),
        "percent": round(100 * len(accepted) / len(rows), 1),
        "whole_macroareas_accepted": sum(counts[group] == total for group, total in required.items()),
    }
    assert sorted(plan["remaining_original_criteria"]) == sorted(row["id"] for row in rows if row["id"] not in accepted)
    assert set(plan["accepted_this_cycle"]) <= accepted


def test_pre_rc_public_summary_matches_evidence():
    plan = json.loads(PLAN.read_bytes())
    proof = json.loads((ROOT / plan["latest_proof"]).read_bytes())
    # The evidence and the original 42 definitions stay immutable across the scope change.
    assert proof["progress"] == {"verified": 37, "total": 42, "percent": 88.1, "whole_macroareas_accepted": 4}
    new = json.loads((ROOT / plan["additional_proof"]).read_bytes())
    assert new["profile"] == "private" and new["criterion"] == "F6"
    assert {Path(item).name for item in new["files"]} == {"installed.json", "f6_first.md", "f6_second.md"}
    for path, digest in new["files"].items():
        assert hashlib.sha256((ROOT / path).read_bytes()).hexdigest() == digest
    assert proof["progress"]["verified"] + 3 == plan["progress"]["verified"]
    assert plan["progress"]["total"] == proof["progress"]["total"] - 1
    assert proof["remaining"] == sorted(["A6", "F4", "F5", "F6"] + plan["remaining_original_criteria"])
    assert sorted(proof["accepted"]) == ["B6", "C6", "G5"]
    assert plan["accepted_this_cycle"] == ["F6", "F5", "F4"]
    assert proof["release_candidate"] is False
    for criterion in proof["accepted"]:
        records = proof["accepted"][criterion]
        assert records
        for record in records:
            assert record["conclusion"] == "success" and record["exit_code"] == 0
            assert len(bytes.fromhex(record["commit"])) == 20
            assert record["job_id"] > 0 and record["run_id"] > 0
    count = plan["progress"]["verified"]
    percent = f'{plan["progress"]["percent"]:.1f}'
    for name in ("README.md", "README_IT.md", plan["latest_handoff"], "docs/KNOWN_BLOCKERS_R210.md",
                 "docs/R210_RELEASE_CANDIDATE_GATE_IT_EN.md", "docs/validation/r210/rc-music/README.md"):
        summary = (ROOT / name).read_text(encoding="utf-8")[:850]
        assert f"{count}/{plan['progress']['total']}" in summary and f"{percent}%" in summary.replace(",", ".")


def test_december_target_evidence_has_independent_runs_and_recovered_audio():
    proof = json.loads((ROOT / "docs/validation/r210/targets-20261216/result.json").read_bytes())
    deployed = proof["accepted"]["G5"]
    assert {row["job"] for row in deployed} == {f"deployment ({name})" for name in ("docker", "podman", "kubernetes")}
    assert len({row["job_id"] for row in deployed}) == len(deployed) == 3
    hashes = set()
    for row in deployed:
        lines = row["observations"]
        for stage in ("create", "recover"):
            digest, = [line.split()[-1] for line in lines if line.startswith(stage + " project ")]
            assert len(bytes.fromhex(digest)) == 32
            hashes.add(digest)
        assert "worker claim, isolation and revocation verified" in lines
        if row["job"] == "deployment (kubernetes)":
            replacement, = [line for line in lines if line.startswith("replacement ")]
            _, before, _, after = replacement.split()
            assert before != after
    assert len(hashes) == 1

    loss, = proof["accepted"]["B6"]
    cutover, = proof["accepted"]["C6"]
    assert loss["run_id"] == cutover["run_id"] and loss["run_id"] != deployed[0]["run_id"]
    assert {row["commit"] for row in [loss, cutover, *deployed]} == {proof["source"]}
    identities = [line.split()[2] for line in loss["observations"] if line.startswith("guest ")]
    assert len(identities) == len(set(identities)) == 3
    assert any("exit=78 starts=2 jobs=2 peer=0 uncertain=1" in line for line in loss["observations"])
    assert any("starts=1 settled=1" in line for line in loss["observations"])
    assert any("premature resume=409 continuity=verified" in line for line in cutover["observations"])
    assert any("revisions=2 events=4" in line for line in cutover["observations"])


def test_private_execution_proof_covers_every_kind_and_the_installed_code():
    from app import ai_worker_registry, rc_execution, rc_peer, studio_catalog

    plan = json.loads(PLAN.read_bytes())
    proof = json.loads((ROOT / plan["private_execution_proof"]).read_bytes())
    assert proof["profile"] == "private" and proof["criterion"] == "F4"
    assert proof["external_checkpoint_grants"] == [] and not proof["release_candidate"]
    assert proof["admitted"] == rc_peer.PLANS
    admitted = set(proof["admitted"])
    denied = set(proof["denied_registered"])
    assert admitted == set(rc_execution.ADAPTERS) == {"vocal-harmony", "vocal-synthesis", "drumsep", "backing-vocals"}
    assert not (admitted & denied) and "ace-step" in denied
    assert (admitted | denied) == set(ai_worker_registry.WORKER_KINDS) | set(studio_catalog.KINDS)
    for path, digest in proof["files"].items():
        assert hashlib.sha256((ROOT / path).read_bytes()).hexdigest() == digest, path
    review = json.loads((ROOT / "docs/security/AI_EXECUTION_REVIEW_R210.json").read_bytes())
    assert proof["families"] == Counter(row["family"] for row in review["entries"])
    assert len(proof["families"]) == 10
    lab = proof["linux"]
    assert lab["app"] == rc_execution.identity({
        path.relative_to(ROOT).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
        for path in (ROOT / "app").rglob("*.py")
    })
    assert set(lab["adapters"]) == admitted and lab["substitution_denied"]
    for result in lab["adapters"].values():
        assert "manifest.json" in result["members"] and len(result["members"]) >= 2
        assert len(bytes.fromhex(result["manifest"])) == 32
    assert lab["https"]["ledger_rows"] == 1 and lab["https"]["identical_replay"]
    for digest in [lab["https"]["output"], lab["runtime"], lab["interpreter"], lab["packages"], lab["ffmpeg"]]:
        assert len(bytes.fromhex(digest)) == 32
    assert len(proof["native_source"]) == 8
    apple = json.loads((ROOT / "docs/validation/r210/ci-40858613243-ios/acceptance.json").read_bytes())
    assert apple["accepted"] and apple["passed"] == proof["apple"]["historical_native_checks"]
    sources = apple["source_sha256"]
    checked = {p: d for p, d in sources.items() if p != proof["apple"]["excluded_workflow"]}
    assert len(checked) == proof["apple"]["same_source_files"] == 12
    # The December record covers 11 unchanged inputs plus the old manual
    # workflow. Check the reviewed runner migration independently, preserving
    # the historical digest and refusing any further changes to either file.
    assert proof["apple"]["excluded_workflow"] == ".github/workflows/ci-cd.yml"
    rights = ".github/workflows/ios-model-rights.yml"
    historical = checked.pop(rights)
    assert len(checked) == 11
    for path, digest in checked.items():
        assert hashlib.sha256((ROOT / path).read_bytes()).hexdigest() == digest, path
    workflow = (ROOT / rights).read_bytes()
    guard = (ROOT / ".github/scripts/check-xcode-27.sh").read_bytes()
    assert _reviewed_xcode_migration(workflow, guard, historical)


def _reviewed_xcode_migration(workflow, guard, historical):
    runner = b"    runs-on: xcode-27\n"
    check = (b"      - name: Verify Xcode 27 and iOS SDK\n"
             b"        run: bash .github/scripts/check-xcode-27.sh macosx iphoneos\n")
    if workflow.count(runner) != 1 or workflow.count(check) != 1:
        return False
    if hashlib.sha256(guard).hexdigest() != "9a46067fcdbed6a59477cd35bad4117d7d45fbd5d132125960135e44cd5fc742":
        return False
    if hashlib.sha256(workflow).hexdigest() != "dfa33fa50e92dfc05e9c0d4b3d7af5010ff887a7f05f83376ad2179f92ef4e83":
        return False
    original = workflow.replace(runner, b"    runs-on: macos-15\n").replace(check, b"")
    return hashlib.sha256(original).hexdigest() == historical


def test_apple_migration_rejects_unreviewed_workflow_or_guard():
    path = ".github/workflows/ios-model-rights.yml"
    workflow = (ROOT / path).read_bytes()
    guard = (ROOT / ".github/scripts/check-xcode-27.sh").read_bytes()
    record = json.loads((ROOT / "docs/validation/r210/ci-40858613243-ios/acceptance.json").read_bytes())
    digest = record["source_sha256"][path]
    assert _reviewed_xcode_migration(workflow, guard, digest)
    for change in (workflow.replace(b"xcode-27", b"macos-15", 1),
                   workflow.replace(b"macosx iphoneos", b"macosx"),
                   workflow.replace(b"contents: read", b"contents: write"),
                   workflow.replace(b"      - name: Actual", b"      - run: true\n      - name: Actual")):
        assert not _reviewed_xcode_migration(change, guard, digest)
    assert not _reviewed_xcode_migration(workflow, guard + b"\n", digest)
    assert not _reviewed_xcode_migration(workflow, guard, "0" * 64)
