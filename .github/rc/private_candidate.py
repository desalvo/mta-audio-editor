"""Record private RC software checks after successful full CI jobs. No publishing."""

import hashlib
import json
import os
from pathlib import Path
import re

from native_matrix import CHECKS, TARGETS, unique, verify_row

ROOT = Path(__file__).resolve().parents[2]
PLAN = ROOT / "docs/RC_EXECUTION_STRATEGY_R210.json"
TARGET_CHECKS = ["physical_audio", "physical_midi", "rocm_inference", "listening"]


def evaluate(plan, installed, commit, run_id):
    policy = plan["private_candidate"]
    if (policy["profile"] != "private-nc" or policy["channel"] != "early"
            or not re.fullmatch(r"0\.3\.0-rc[1-9][0-9]*", policy["version"])
            or policy["during_rc"] != {"G6": TARGET_CHECKS}
            or policy["required_for_stable"] != ["G6"]):
        raise ValueError("Invalid private candidate scope")
    rows = plan["original_criteria"]
    expected = {f"{area}{i}" for area in "ABCDEFG" for i in range(1, 7)}
    if (len(rows) != len(expected) or {r["id"] for r in rows} != expected
            or any(r["weight"] != int(r["id"] != "A6") for r in rows)):
        raise ValueError("Changed original checklist")
    required = expected - {"A6", "G6"}
    passed = {r["id"] for r in rows if r["state"] == "verified" and r["evidence"]}
    if not required <= passed:
        raise ValueError(f"Unverified software criteria: {sorted(required - passed)}")

    if (not re.fullmatch("[0-9a-f]{40}", commit) or run_id < 1
            or installed["commit"] != commit or installed["run_id"] != run_id
            or installed["complete"] is not True or installed["missing"] != []):
        raise ValueError("Missing or unrelated installed package results")
    targets = {(name, ext) for name, spec in TARGETS.items() for ext in spec[-1]}
    receipts = installed["receipts"]
    count = len(targets)
    if (installed["installed"] != count or installed["checks"] != count * len(CHECKS)
            or len(receipts) != count or len({r["installer"] for r in receipts}) != count
            or {(r["target"], r["format"]) for r in receipts} != targets):
        raise ValueError("Incomplete installed matrix")
    for row in receipts:
        verify_row(row, row["target"], commit)

    return {
        "version": policy["version"], "channel": "early", "profile": "private-nc",
        "commit": commit, "run_id": run_id, "software_criteria": sorted(required),
        "installed": count, "checks": installed["checks"], "during_rc": policy["during_rc"],
        "production_open": sorted(expected - {"A6"} - passed), "stable_authorized": False,
    }


def main():
    if os.environ["FULL_VALIDATION"] != "true":
        raise ValueError("Private RC requires full validation")
    raw = Path("f5-installed.json").read_bytes()
    report = evaluate(json.loads(PLAN.read_bytes(), object_pairs_hook=unique),
                      json.loads(raw, object_pairs_hook=unique),
                      os.environ["GITHUB_SHA"], int(os.environ["GITHUB_RUN_ID"]))
    report["installed_sha256"] = hashlib.sha256(raw).hexdigest()
    Path("private-candidate.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as out:
        out.write(f"### {report['version']} · Private NC software checks\n\n"
                  f"Commit `{report['commit']}` · {len(report['software_criteria'])} criteria · "
                  f"{report['checks']} checks on {report['installed']} installed packages.\n\n"
                  "Test physical audio, MIDI, ROCm inference and listening during RC. "
                  "Stable release remains separate.\n")


if __name__ == "__main__":
    main()
