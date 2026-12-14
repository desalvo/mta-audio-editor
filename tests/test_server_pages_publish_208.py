from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_publisher_shell_parses():
    script = ROOT / 'scripts/repositories/prepare_signed_pages_release.sh'
    subprocess.run(['bash', '-n', str(script)], check=True)


def test_publisher_requires_fingerprint_and_key():
    script = (ROOT / 'scripts/repositories/prepare_signed_pages_release.sh').read_text()
    assert 'MTA_GPG_KEY_ID' in script
    assert 'MTA_GPG_PASSPHRASE_FILE' in script
    assert 'rpmsign --addsign' in script
    assert 'gpg --verify' in script
    assert 'Prerelease DEB cannot enter stable' in script


def test_workflow_supports_manual_dispatch_and_protected_environments():
    wf = (ROOT / '.github/workflows/server-pages-publish.yml').read_text()
    assert 'workflow_dispatch:' in wf
    assert "environment: server-${{ github.event_name == 'workflow_run' && 'early' || inputs.channel }}" in wf
    assert '.conclusion' in wf and 'success' in wf
    assert 'GITHUB_SHA' in wf
    assert 'mta-server-rpm-unreleased-test' in wf
    assert 'mta-server-deb-debian13-unreleased-test' in wf
    assert 'MTA_PAGES_DEPLOY_KEY' in wf
    assert 'MTA_GPG_PRIVATE_KEY' in wf
    assert 'MTA_GPG_PASSPHRASE' in wf
    assert 'actions/upload-artifact@v7' in wf
    assert "signed-mta-pages-${{ env.CHANNEL }}" in wf
    assert 'manifests' in wf
    assert '100-MiB' not in wf


def test_runtime_matrix_manual_dispatch_is_allowed_but_main_sha_required():
    workflow = (ROOT / '.github/workflows/server-pages-publish.yml').read_text()
    assert '"$source_event" == push || "$source_event" == workflow_dispatch' in workflow
    assert "'.head_branch'" in workflow
    assert "'.head_sha'" in workflow
    assert '"$GITHUB_SHA"' in workflow
    assert "'.conclusion'" in workflow
    assert "'.name'" in workflow


def test_early_requests_are_bound_to_successful_owner_push_on_current_main():
    import yaml

    wf = yaml.safe_load((ROOT / '.github/workflows/server-pages-publish.yml').read_text())
    assert wf.get('on', wf.get(True))['workflow_run'] == {
        'workflows': ['Native server offline runtime matrix'], 'branches': ['main'], 'types': ['completed'],
    }
    job = wf['jobs']['publish']
    for clause in (
        "github.repository == 'desalvo/mta-audio-editor'", "github.ref == 'refs/heads/main'",
        "github.event.workflow_run.event == 'push'", "github.event.workflow_run.head_branch == 'main'",
        "github.event.workflow_run.actor.login == github.repository_owner",
        "github.event.workflow_run.head_repository.full_name == github.repository",
        "github.event.workflow_run.head_sha == github.sha", "github.event.workflow_run.conclusion == 'success'",
        "github.event.workflow_run.run_attempt == 1",
        "startsWith(github.event.workflow_run.head_commit.message, '[server-early] ')",
    ):
        assert clause in job['if']
    assert job['env']['CHANNEL'] == "${{ github.event_name == 'workflow_run' && 'early' || inputs.channel }}"
    assert job['environment'] == 'server-' + job['env']['CHANNEL']
    assert job['env']['RUN_ID'] == '${{ github.event.workflow_run.id || inputs.verified_run_id }}'
    assert wf['permissions'] == {'contents': 'write', 'actions': 'read'}
    check = job['steps'][1]['run']
    assert '/commits/main' in check and "'.head_repository.full_name'" in check
    assert '.github/workflows/server-native-runtime-validation.yml' in check
    assert all('secrets.' not in str(step) for step in job['steps'][:2])
