"""Check the real Early APT staging path before signing, without touching release assets."""

from pathlib import Path
import shutil
import subprocess
import sys

import pytest

from scripts.repositories import retain_channel_packages as retention

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def dirs(tmp_path):
    source, pool = tmp_path / "input", tmp_path / "site/apt/early/pool"
    source.mkdir()
    pool.mkdir(parents=True)
    return source, pool


def fixture_package(source, filename, version, arch="amd64"):
    directory = source / filename.removesuffix(".deb")
    control = directory / "DEBIAN/control"
    control.parent.mkdir(parents=True)
    control.write_text(
        f"Package: mta-audio-editor-server\nVersion: 0.3.0~early.210+pkg2.r{version}.a1\n"
        f"Architecture: {arch}\nMaintainer: Test <test@example.invalid>\nDescription: Payload budget fixture\n"
    )
    target = source / filename
    subprocess.run(["dpkg-deb", "--build", directory, target], check=True)
    return target


@pytest.mark.skipif(not shutil.which("dpkg-deb"), reason="Debian packaging tools required")
def test_stage_by_real_debian_version_and_index_only_selected_files(dirs):
    source, pool = dirs
    old = fixture_package(source, "z.deb", 9)
    middle = fixture_package(source, "b.deb", 10)
    latest = fixture_package(source, "a.deb", 100)
    rpm = source / "rpm/el10/sample.rpm"
    rpm.parent.mkdir(parents=True)
    rpm.write_bytes(b"untouched")
    budget = middle.stat().st_size + latest.stat().st_size
    retention.stage_early_apt(source, pool, "100", budget)
    assert sorted(p.name for p in pool.iterdir()) == ["a.deb", "b.deb"]
    assert sum(p.stat().st_size for p in pool.iterdir()) == budget
    assert old.is_file() and rpm.read_bytes() == b"untouched"
    assert (pool / latest.name).read_bytes() == latest.read_bytes()
    if shutil.which("dpkg-scanpackages"):
        index = subprocess.check_output(
            ["dpkg-scanpackages", "--multiversion", "pool", "/dev/null"], cwd=pool.parent, text=True
        )
        assert "pool/z.deb" not in index and "pool/a.deb" in index and "pool/b.deb" in index


@pytest.mark.skipif(not shutil.which("dpkg-deb"), reason="Debian packaging tools required")
def test_early_cli_uses_default_cap_and_preserves_input(dirs):
    source, pool = dirs
    newest = fixture_package(source, "current.deb", 12)
    old = fixture_package(source, "old.deb", 11)
    # A sparse input exercises the real decimal ceiling without a large fixture in Git.
    with old.open("ab") as stream:
        stream.truncate(800_000_000)
    subprocess.run(
        [sys.executable, retention.__file__, source, "--stage-early-apt", pool, "--matrix-run", "12"], check=True
    )
    assert [p.name for p in pool.iterdir()] == [newest.name]
    assert old.stat().st_size == 800_000_000


@pytest.mark.skipif(not shutil.which("dpkg-deb"), reason="Debian packaging tools required")
def test_reserve_newest_of_each_architecture_and_reject_stale_matrix(dirs):
    source, pool = dirs
    a = fixture_package(source, "a.deb", 24)
    b = fixture_package(source, "b.deb", 14, "arm64")
    fixture_package(source, "c.deb", 21)
    budget = a.stat().st_size + b.stat().st_size
    with pytest.raises(ValueError, match="newest"):
        retention.stage_early_apt(source, pool, "21", budget)
    with pytest.raises(ValueError, match="exceed"):
        retention.stage_early_apt(source, pool, "24", budget - 1)
    assert not list(pool.iterdir())
    retention.stage_early_apt(source, pool, "24", budget)
    assert sorted(p.name for p in pool.iterdir()) == ["a.deb", "b.deb"]


def test_reject_stable_nonempty_and_symlink(dirs):
    source, pool = dirs
    stable = pool.parent.parent / "stable/pool"
    stable.mkdir(parents=True)
    with pytest.raises(ValueError, match="Early"):
        retention.stage_early_apt(source, stable)
    (pool / "kept").touch()
    with pytest.raises(ValueError, match="empty"):
        retention.stage_early_apt(source, pool)
    (pool / "kept").unlink()
    (source / "bad.deb").symlink_to(source / "absent")
    with pytest.raises(ValueError, match="Unsafe"):
        retention.stage_early_apt(source, pool)


def test_budget_precedes_signed_indexes():
    script = (ROOT / "scripts/repositories/build_indexes.sh").read_text()
    assert script.index("--stage-early-apt") < script.index("dpkg-scanpackages --multiversion")
    assert 'if [[ $MTA_REPO_CHANNEL == early ]]; then' in script
    assert script.index("dpkg-scanpackages --multiversion") < script.index("--clearsign")
