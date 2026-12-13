"""Verify the APT scope for disposable GitHub runners and leave installer tests intact."""
from pathlib import Path
import shutil
import subprocess

import pytest
import yaml


ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / ".github/scripts/ubuntu-apt.sh"


@pytest.mark.parametrize("workflow", [
    "ci-cd", "server-package-repository-validation", "server-native-runtime-validation", "server-pages-publish",
])
def test_host_jobs_scope_apt_to_ubuntu(workflow):
    config = yaml.safe_load((ROOT / f".github/workflows/{workflow}.yml").read_text())
    used = False
    for job in config["jobs"].values():
        for step in job["steps"]:
            script = step.get("run", "")
            assert "sudo apt-get " not in script
            if "bash .github/scripts/ubuntu-apt.sh " in script:
                assert "container" not in job
                used = True
    assert used


@pytest.mark.skipif(not Path("/usr/bin/apt-get").is_file() or not shutil.which("bash"), reason="Linux APT required")
def test_ubuntu_source_selection_and_fail_closed(tmp_path):
    # Exercise the actual apt parser in URI-only mode against local fixtures.
    etc = tmp_path / "apt"
    parts = etc / "sources.list.d"
    parts.mkdir(parents=True)
    (parts / "vendor.list").write_text("deb https://vendor.invalid/feed noble main\n")
    lists = tmp_path / "lists"
    (lists / "partial").mkdir(parents=True)
    script = SCRIPT.read_text().replace("/etc/apt/", f"{etc}/")
    script = script.replace("exec sudo apt-get", f'exec /usr/bin/apt-get --print-uris -o "Dir::State::lists={lists}"')
    sources = parts / "ubuntu.sources"
    sources.write_text("Types: deb\nURIs: https://archive.ubuntu.com/ubuntu/\nSuites: noble\nComponents: main\n"
                       "Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n")
    legacy = etc / "sources.list"
    legacy.write_text("deb https://security.ubuntu.com/ubuntu noble-security main\n")
    for mirror in ("archive.ubuntu.com", "security.ubuntu.com"):
        result = subprocess.run(["bash", "-c", script, "ci", "update"], capture_output=True, text=True, timeout=15)
        assert result.returncode == 0, result.stderr
        assert mirror in result.stdout and "vendor.invalid" not in result.stdout
        sources.unlink(missing_ok=True)
    legacy.unlink()
    assert subprocess.run(["bash", "-c", script, "ci", "update"], timeout=15).returncode == 2
