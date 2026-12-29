"""Evaluate strict pip-audit results for CI, RC and production builds."""

import json
import subprocess
import sys
import tempfile

ADVISORY = "CVE-2026-137940"
ALIAS = "GHSA-rr9w-vmjp-9cg9"


def review(report, returncode):
    """Only a successful scan with a known, unfixed Pillow finding can be accepted."""
    findings = []
    dependencies = report["dependencies"]
    if not isinstance(dependencies, list) or not dependencies or report.get("fixes") != []:
        raise ValueError("Incomplete audit")
    for package in dependencies:
        if not isinstance(package["vulns"], list) or "skip_reason" in package or not package["version"]:
            raise ValueError("Incomplete dependency")
        for finding in package["vulns"]:
            name, version = package["name"], package["version"]
            accepted = (
                name.lower() == "pillow"
                and version == "13.0.0"
                and finding["id"] in (ADVISORY, ALIAS)
                and finding["fix_versions"] == []
            )
            findings.append((name, version, finding, accepted))
    if returncode != int(bool(findings)):
        raise ValueError("Scanner failure or inconsistent result")
    for name, version, finding, accepted in findings:
        state = "ACCEPTED RISK until a fix is available" if accepted else "BLOCKED"
        print(f"{state} · {name} {version} · {finding['id']} · fixes {finding['fix_versions']}", file=sys.stderr)
        if accepted:
            print(f"::warning::MTA-29 · {ADVISORY} · Pillow {version} · no fix listed. Rechecked on every scan.")
    return int(any(not item[-1] for item in findings))


def main(args):
    if args[:1] != ["pip-audit"] or "--strict" not in args or "-r" not in args:
        return 2
    # Fresh vulnerability metadata on every audit. No permanent suppression.
    with tempfile.TemporaryDirectory() as cache:
        result = subprocess.run(
            [sys.executable, "-m", "pip_audit", *args[1:], "--format", "json", "--cache-dir", cache],
            stdout=subprocess.PIPE,
            check=False,
        )
    try:
        return review(json.loads(result.stdout), result.returncode)
    except (ValueError, KeyError, TypeError, AttributeError) as error:
        print(f"Audit failed · {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
