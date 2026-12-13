"""Exercise the Android retry policy and Intel-only Homebrew setup without downloads."""
import os
from pathlib import Path
import shutil
import subprocess
import textwrap

import pytest
import yaml


ROOT = Path(__file__).resolve().parents[1]
JOBS = yaml.safe_load((ROOT / ".github/workflows/ci-cd.yml").read_text())["jobs"]
pytestmark = pytest.mark.skipif(shutil.which("bash") is None or os.name == "nt", reason="Unix CI steps")


def mock_command(folder, name, script):
    f = folder / name
    f.write_text("#!/usr/bin/env bash\nset -eu\n" + textwrap.dedent(script))
    f.chmod(0o755)


@pytest.mark.parametrize("arch", ["arm64", "x64"])
def test_macos_ffmpeg_preserves_runner_python(tmp_path, arch):
    step = next(s for s in JOBS["native-macos"]["steps"] if s.get("name") == "Install FFmpeg")
    script = step["run"].replace("${{ matrix.arch }}", arch)
    mock_command(tmp_path, "brew", 'echo "$*" >> calls\n')
    for binary in ("ffmpeg", "ffprobe"):
        mock_command(tmp_path, binary, 'test "$1" = -version\n')
    env = dict(os.environ, PATH=f"{tmp_path}:{os.environ['PATH']}", GITHUB_ENV=str(tmp_path / "output"))
    subprocess.run(["bash", "-ec", script], cwd=tmp_path, env=env, check=True, timeout=10)
    calls = (tmp_path / "calls").read_text().splitlines()
    expected = ["install --skip-link python@3.15"] if arch == "x64" else []
    assert calls == [*expected, "install ffmpeg"]
    for binary in ("ffmpeg", "ffprobe"):
        assert f"MTA_NATIVE_{binary.upper()}={tmp_path / binary}" in (tmp_path / "output").read_text()


@pytest.mark.parametrize(("scenario", "status", "waits"), [
    ("success", 0, []), ("transient", 0, [30]), ("persistent", 7, [30, 90, 180]),
    ("compiler", 4, []), ("compiler-after-retry", 4, [30]),
])
def test_android_rate_limit_preserves_build_failures(tmp_path, scenario, status, waits):
    mock_command(tmp_path, "sleep", 'echo "$1" >> delays\n')
    mock_command(tmp_path, "gradle", """
        echo "$*" >> calls
        case "$CASE" in
          success) exit 0 ;;
          transient) if [[ -f delays ]]; then exit 0; fi ;;
          compiler|compiler-after-retry)
            if [[ "$CASE" == compiler || -f delays ]]; then echo "compilation failed" >&2; exit 4; fi ;;
        esac
        echo 'Received status code 429 from server: Too Many Requests' >&2
        exit 7
    """)
    env = dict(os.environ, PATH=f"{tmp_path}:{os.environ['PATH']}", CASE=scenario)
    for step in ("Compile Android sources preflight", "Build Android debug APK and release AAB"):
        run = next(s["run"] for s in JOBS["mobile-android"]["steps"] if s.get("name") == step)
        assert "bash scripts/ci_android_gradle.sh" in run
    result = subprocess.run(
        ["bash", str(ROOT / "scripts/ci_android_gradle.sh"), ":app:assembleDebug", ":app:bundleRelease"],
        env=env, cwd=tmp_path, timeout=10, capture_output=True, text=True,
    )
    assert result.returncode == status
    assert (tmp_path / "calls").read_text().splitlines() == [
        "-p mobile/android --max-workers=2 :app:assembleDebug :app:bundleRelease --stacktrace"
    ] * (len(waits) + 1)
    delays = tmp_path / "delays"
    assert (delays.read_text().splitlines() if delays.exists() else []) == list(map(str, waits))
    if status == 4:
        assert "compilation failed" in result.stdout
