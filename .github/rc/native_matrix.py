"""Collect F5 evidence from successful installed-app checks in one main CI run."""

import argparse
import json
import re
import subprocess

REPO = "desalvo/mta-audio-editor"
TARGETS = {
    "Native Windows installer": ("Windows", "win32", "AMD64", (".exe",)),
    "Native macOS installer (x64)": ("macOS", "darwin", "x86_64", (".dmg",)),
    "Native macOS installer (arm64)": ("macOS", "darwin", "arm64", (".dmg",)),
    "Linux native (x86_64) DEB/RPM": ("Linux", "linux", "x86_64", (".deb", ".rpm")),
    "Linux native (arm64) DEB/RPM": ("Linux", "linux", "aarch64", (".deb", ".rpm")),
}
CHECKS = [
    "native-session", "local-free-synthesis", "remote-free-synthesis", "bad-token",
    "bad-digest", "unavailable", "local-denied", "remote-denied",
]
RUNNERS = {
    ("native-windows", "X64"): "Native Windows installer",
    ("native-macos", "X64"): "Native macOS installer (x64)",
    ("native-macos", "ARM64"): "Native macOS installer (arm64)",
    ("native-linux", "X64"): "Linux native (x86_64) DEB/RPM",
    ("native-linux", "ARM64"): "Linux native (arm64) DEB/RPM",
}


def verify_runner(row, environment):
    job = RUNNERS.get((environment.get("GITHUB_JOB"), environment.get("RUNNER_ARCH")))
    sha = environment.get("GITHUB_SHA", "")
    if not job or not re.fullmatch("[a-f0-9]{40}", sha):
        raise ValueError("Unknown installed-app validation runner or commit")
    verify_row(row, job, sha)


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate evidence field")
    return result


def verify_row(row, job_name, commit):
    _, platform, arch, formats = TARGETS[job_name]
    if not isinstance(row, dict) or (
        row.get("installed") is not True or row.get("frozen") is not True
        or row.get("platform") != platform or row.get("arch") != arch
        or row.get("format") not in formats or row.get("commit") != commit
        or row.get("checks") != CHECKS or not isinstance(row.get("os"), str) or not row["os"].strip()
    ):
        raise ValueError("Installed evidence does not match the requested target and commit")
    for key in ("installer", "executable", "local_pcm", "remote_pcm"):
        value = row.get(key)
        if not isinstance(value, str) or not re.fullmatch("[a-f0-9]{64}", value) or value == "0" * 64:
            raise ValueError("Invalid digest for " + key)
    if row["local_pcm"] == row["remote_pcm"]:
        raise ValueError("The two voices must yield distinct audio")


def collect(run_id, sha, get):
    if not re.fullmatch("[a-f0-9]{40}", sha) or type(run_id) is not int or run_id < 1:
        raise ValueError("A full commit and a positive run id are required")
    base = f"actions/runs/{run_id}"
    run = json.loads(get(base))
    if (run["repository"]["full_name"] != REPO or run["head_repository"]["full_name"] != REPO
            or run["id"] != run_id or run["head_sha"] != sha or run["head_branch"] != "main"
            or run["event"] != "push" or run["path"] != ".github/workflows/ci-cd.yml"):
        raise ValueError("Wrong source workflow")
    jobs = json.loads(get(base + "/jobs?filter=latest&per_page=100"))
    if jobs["total_count"] != len(jobs["jobs"]):
        raise ValueError("Incomplete job list")
    result = {"commit": sha, "run_id": run_id, "receipts": [], "missing": []}
    seen = set()
    for name, (system, _, _, formats) in TARGETS.items():
        matches = [job for job in jobs["jobs"] if job["name"] == name]
        if len(matches) > 1:
            raise ValueError("Ambiguous native job")
        if not matches or matches[0]["conclusion"] != "success":
            result["missing"].extend([name + " " + ext for ext in formats])
            continue
        job = matches[0]
        step = f"Validate installed {system} private local and HTTPS modes"
        if (job["head_sha"] != sha or job["run_id"] != run_id or type(job["id"]) is not int
                or [s["conclusion"] for s in job["steps"] if s["name"] == step] != ["success"]):
            raise ValueError("Missing or unrelated installer validation")
        log = get(f"actions/jobs/{job['id']}/logs")
        rows = [json.loads(m[1], object_pairs_hook=unique) for line in log.splitlines()
                if (m := re.fullmatch(r"(?:[0-9T:.-]+Z )?MTA_NC_RESULT (.+)", line))]
        for row in rows:
            verify_row(row, name, sha)
            if row["installer"] in seen:
                raise ValueError("Reused installer")
            seen.add(row["installer"])
            result["receipts"].append({"job_id": job["id"], "target": name, **{
                key: row[key] for key in ("platform", "arch", "format", "os", "installer", "executable",
                                          "local_pcm", "remote_pcm", "checks", "frozen", "installed", "commit")
            }})
        if sorted(row["format"] for row in rows) != sorted(formats):
            raise ValueError("Incomplete or duplicate installer evidence for " + name)
    result["installed"] = len(seen)
    result["checks"] = len(seen) * len(CHECKS)
    result["complete"] = not result["missing"]
    return result


def github(path):
    return subprocess.check_output(
        ["gh", "api", "--hostname", "github.com", f"repos/{REPO}/{path}"], timeout=120
    ).decode("utf-8-sig", errors="replace")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--run", type=int, required=True)
    args = parser.parse_args()
    evidence = collect(args.run, args.commit, github)
    print(json.dumps(evidence, indent=2, sort_keys=True))
    raise SystemExit(0 if evidence["complete"] else 1)
