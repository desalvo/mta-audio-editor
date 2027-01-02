from pathlib import Path


def test_intel_macos_uses_supported_legacy_pytorch_stack():
    root = Path(__file__).resolve().parents[1]
    workflow = (root / ".github/workflows/ci-cd.yml").read_text(encoding="utf-8")
    req = (root / "requirements-stems-macos-x64.txt").read_text(encoding="utf-8")

    assert "runner: macos-15-intel" in workflow
    assert "arch: x64" in workflow
    assert "python: '3.12'" in workflow
    assert "requirements-stems-macos-x64.txt" in workflow
    assert "torch==2.2.2" in req
    assert "torchaudio==2.2.2" in req
    assert "demucs==4.1.0" in req

    assert "runner: xcode-27\n            arch: arm64" in workflow
    assert "arch: arm64" in workflow
    assert "python: '3.14'" in workflow


def test_apple_sdk_checks_before_build():
    root = Path(__file__).resolve().parents[1]
    flows = root / ".github/workflows"
    main = (flows / "ci-cd.yml").read_text(encoding="utf-8")
    rights = (flows / "ios-model-rights.yml").read_text(encoding="utf-8")
    assert "if: matrix.arch == 'arm64'\n        run: bash .github/scripts/check-xcode-27.sh macosx" in main
    for job in (main.split("  mobile-ios:", 1)[1], rights):
        assert "runs-on: xcode-27" in job
        assert "bash .github/scripts/check-xcode-27.sh macosx iphoneos" in job
