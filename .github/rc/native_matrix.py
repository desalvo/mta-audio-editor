"""Collect F5 evidence from successful installed-app checks in one main CI run."""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys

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


def save_receipt(row, env):
    """Emit one file per installer after checking the actual installed process."""
    verify_runner(row, env)
    job = RUNNERS[env["GITHUB_JOB"], env["RUNNER_ARCH"]]
    if not all(re.fullmatch("[1-9][0-9]*", env[k]) for k in ("GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT")):
        raise ValueError("Invalid run identity")
    envelope = dict(schema=1, run_id=int(env["GITHUB_RUN_ID"]), attempt=int(env["GITHUB_RUN_ATTEMPT"]),
                    target=job, row=row)
    dest = Path(env["RUNNER_TEMP"]) / "mta-f5"
    dest.mkdir(exist_ok=True)
    file = dest / (row["format"][1:] + ".json")
    with file.open("x", encoding="utf-8") as out:
        json.dump(envelope, out, sort_keys=True)
    return file


def read_receipts(root, job, run_id):
    # A partial rerun inherits successful jobs. Use their actual upload step,
    # not the attempt number of the current summarizer or the newest directory.
    name = job["name"]
    uploads = [match[1] for step in job["steps"] if step["conclusion"] == "success"
               and (match := re.fullmatch(r"Save F5 receipts \(attempt ([1-9][0-9]*)\)", step["name"]))]
    if len(uploads) != 1:
        raise ValueError("Missing or ambiguous receipt upload for " + name)
    attempt = int(uploads[0])
    key, arch = next(key for key, title in RUNNERS.items() if title == name)
    folder = root / f"f5-receipt-{key}-{arch}-{attempt}"
    formats = TARGETS[name][-1]
    if (folder.is_symlink() or not folder.is_dir()
            or {p.name for p in folder.iterdir()} != {ext[1:] + ".json" for ext in formats}):
        raise ValueError("Missing or unexpected receipt files for " + name)
    rows = []
    for ext in formats:
        path = folder / (ext[1:] + ".json")
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 16384:
            raise ValueError("Invalid receipt file for " + name)
        envelope = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique)
        if (not isinstance(envelope, dict)
                or any(type(envelope.get(k)) is not int for k in ("schema", "run_id", "attempt"))
                or envelope["schema"] != 1 or envelope["run_id"] != run_id or envelope["attempt"] != attempt
                or envelope.get("target") != name or not isinstance(envelope.get("row"), dict)
                or envelope["row"].get("format") != ext):
            raise ValueError("Wrong receipt identity for " + name)
        rows.append(envelope["row"])
    return rows


def collect(run_id, sha, get, receipts=None):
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
    native_jobs = set()
    for name, (system, _, _, formats) in TARGETS.items():
        matches = [job for job in jobs["jobs"] if job["name"] == name]
        if len(matches) > 1:
            raise ValueError("Ambiguous native job")
        if not matches or matches[0]["conclusion"] != "success":
            result["missing"].extend([name + " " + ext for ext in formats])
            continue
        job = matches[0]
        if type(job["id"]) is not int or job["id"] < 1 or job["id"] in native_jobs:
            raise ValueError("Invalid or reused installer job")
        native_jobs.add(job["id"])
        step = f"Validate installed {system} private local and HTTPS modes"
        if (job["head_sha"] != sha or job["run_id"] != run_id
                or [s["conclusion"] for s in job["steps"] if s["name"] == step] != ["success"]):
            raise ValueError("Missing or unrelated installer validation")
        if receipts is not None:
            rows = read_receipts(receipts, job, run_id)
        else:
            # Historical runs predate receipt uploads.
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
    args = ["gh", "api", "--hostname", "github.com", f"repos/{REPO}/{path}"]
    try:
        data = subprocess.check_output(args, timeout=120, stderr=subprocess.PIPE)
    except subprocess.CalledProcessError as exc:
        # Keep terminal control bytes in a private pipe and parse only exact
        # markers. Never relax gh's default guard for metadata or other errors.
        if (not re.fullmatch(r"actions/jobs/[0-9]+/logs", path)
                or b"the response contains terminal escape sequences" not in (exc.stderr or b"")):
            raise
        data = subprocess.check_output([*args, "--allow-escape-sequences"], timeout=120, stderr=subprocess.PIPE)
    return data.decode("utf-8-sig", errors="replace")


def write_summary(evidence):
    destination = os.environ.get("GITHUB_STEP_SUMMARY")
    if not destination:
        return
    with Path(destination).open("a", encoding="utf-8") as out:
        out.write("### F5 · Installed desktop checks\n\n")
        if evidence is None:
            out.write("Collection failed. No installation count was certified. Check the job diagnostics.\n")
            return
        total = sum(len(t[-1]) for t in TARGETS.values())
        out.write(f"**{evidence['installed']}/{total} packages · {evidence['checks']}/{total * len(CHECKS)} checks**")
        out.write(f" on `{evidence['commit']}`\n\n")
        run = f"https://github.com/{REPO}/actions/runs/{evidence['run_id']}"
        verified = {(row["target"], row["format"]): row for row in evidence["receipts"]}
        out.write("| Target | Package | Result | Checks | Job | Installer SHA-256 (prefix) |\n")
        out.write("|---|---|---|---|---|---|\n")
        for name, (_, _, _, formats) in TARGETS.items():
            for ext in formats:
                row = verified.get((name, ext))
                if row is None:
                    out.write(f"| {name} | {ext} | Missing | — | [Run]({run}) | — |\n")
                else:
                    job_id = row["job_id"]
                    out.write(f"| {name} | {ext} | Passed | {len(row['checks'])}/{len(CHECKS)} "
                              f"| [{job_id}]({run}/job/{job_id}) | `{row['installer'][:12]}` |\n")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--run", type=int, required=True)
    parser.add_argument("--receipts", type=Path, help="Artifact directory. Disables the legacy log reader.")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args(argv)
    try:
        evidence = collect(args.run, args.commit, github, args.receipts)
        encoded = json.dumps(evidence, indent=2, sort_keys=True, allow_nan=False) + "\n"
        if args.output:
            pending = args.output.with_suffix(".tmp")
            pending.write_text(encoded, encoding="utf-8")
            pending.replace(args.output)
        else:
            sys.stdout.write(encoded)
    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError) as error:
        write_summary(None)
        print("F5 collection failed:", ascii(str(error)), file=sys.stderr)
        return 2
    write_summary(evidence)
    return 0 if evidence["complete"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
