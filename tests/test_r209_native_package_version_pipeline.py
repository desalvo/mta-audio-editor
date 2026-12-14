"""Server matrix and release publisher must consume current revision, not stale r208."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_matrix_native_packages_use_current_version_metadata():
    workflow = (ROOT / ".github/workflows/server-native-runtime-validation.yml").read_text()
    assert workflow.count('MTA_RPM_RELEASE="0.$(cat REVISION).2.early.b$(cat BUILD_INFO).r${GITHUB_RUN_ID}.a${GITHUB_RUN_ATTEMPT}"') == 2
    assert workflow.count('MTA_SERVER_VERSION="$(cat VERSION)~early.$(cat REVISION)+pkg2.r${GITHUB_RUN_ID}.a${GITHUB_RUN_ATTEMPT}"') == 2
    assert "MTA_RPM_RELEASE=0.208.1.early" not in workflow


def test_repository_tooling_deb_tracks_revision():
    workflow = (ROOT / ".github/workflows/server-package-repository-validation.yml").read_text()
    assert 'Version | grep -Fxq "$(cat VERSION)~early.$(cat REVISION)+pkg1"' in workflow
    assert "0.3.0~early.208+pkg1" not in workflow


def test_publish_rejects_stale_artifact_versions_before_restore():
    workflow = (ROOT / ".github/workflows/server-pages-publish.yml").read_text()
    assert "Stale RPM from matrix:" in workflow
    assert "Stale DEB from matrix:" in workflow
    assert workflow.index("Stale RPM from matrix:") < workflow.index("Restore previous channel and retain twenty versions")
    assert 'expected_rpm_release="0.$expected_revision.2.early.b${expected_build}.r${RUN_ID}.a${source_attempt}"' in workflow


def test_rpm_release_epoch_advances_legacy_early_release():
    """Build epoch 2 must supersede legacy epoch 1 before the dist suffix."""
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    matrix = (root / ".github/workflows/server-native-runtime-validation.yml").read_text()
    publisher = (root / ".github/workflows/server-pages-publish.yml").read_text()
    assert matrix.count("0.$(cat REVISION).2.early.b") == 2
    assert "0.$expected_revision.2.early.b" in publisher
    assert "0.$(cat REVISION).1.early.b" not in matrix



def test_apt_identifies_each_rebuild_and_preserves_release_order():
    import shutil
    import subprocess

    import pytest
    import yaml

    if not shutil.which("dpkg"):
        pytest.skip("Debian version ordering requires dpkg")
    matrix = (ROOT / ".github/workflows/server-native-runtime-validation.yml").read_text()
    publisher = yaml.safe_load((ROOT / ".github/workflows/server-pages-publish.yml").read_text())
    download = next(step for step in publisher["jobs"]["publish"]["steps"]
                    if step.get("name") == "Download vetted native packages")
    template = matrix.split('MTA_SERVER_VERSION="', 1)[1].split('"', 1)[0]
    version, revision = (ROOT / "VERSION").read_text().strip(), (ROOT / "REVISION").read_text().strip()
    base = f"{version}~early.{revision}"
    assert 'expected_version~early.$expected_revision+pkg2.r${RUN_ID}.a${source_attempt}' in download["run"]
    assert 'dpkg-deb -f "$deb_file" Architecture' in download["run"]
    assert 'dpkg-deb -f "$deb_file" Package' in download["run"]
    versions = [base + "+pkg1"]
    for run, attempt in [(99, 1), (99, 2), (99, 10), (100, 1)]:
        new = template.replace("$(cat VERSION)", version).replace("$(cat REVISION)", revision)
        new = new.replace("${GITHUB_RUN_ID}", str(run)).replace("${GITHUB_RUN_ATTEMPT}", str(attempt))
        assert new == f"{base}+pkg2.r{run}.a{attempt}"
        versions.append(new)
    versions.extend([f"{version}~early.{int(revision) + 1}", version])
    for old, new in zip(versions, versions[1:]):
        subprocess.run(["dpkg", "--compare-versions", old, "lt", new], check=True)
