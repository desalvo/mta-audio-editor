"""Deployment regression for immutable images with a single persistent volume."""
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
MEDIA = "/data/projects/.shared-media"


def test_media_location_is_the_same_in_each_read_only_deployment():
    image = (ROOT / "Dockerfile").read_text()
    compose = (ROOT / "docker-compose.yml").read_text().split("\n  ace-step:")[0]
    k8s = (ROOT / "k8s/base/deployment.yaml").read_text().split("        - name: ace-step\n")[0]
    assert f"MTA_SHARED_MEDIA_DIR={MEDIA} " in image
    assert 'VOLUME ["/data/projects"]' in image
    assert f"MTA_SHARED_MEDIA_DIR: {MEDIA}\n" in compose
    assert "mta-data:/data/projects\n" in compose and "read_only: true" in compose
    assert re.search(r"name: MTA_SHARED_MEDIA_DIR\s+value: " + re.escape(MEDIA) + r"\s", k8s)
    assert "mountPath: /data/projects\n" in k8s and "readOnlyRootFilesystem: true" in k8s


def test_nested_shared_store_survives_independent_process_gc(tmp_path):
    projects = tmp_path / "projects"
    media = projects / Path(MEDIA).name
    env = dict(os.environ, MTA_DATA_DIR=str(projects), MTA_SHARED_MEDIA_DIR=str(media),
               MTA_AI_JOB_STATE_DIR=str(projects / ".ai-jobs"))
    setup = """
from app import storage as store
from app.models import Project, Track
for pid in ('aaaaaaaaaaaa', 'bbbbbbbbbbbb'):
    audio = store.pdir(pid) / 'audio'
    audio.mkdir(parents=True)
    (audio / 'click.wav').write_bytes(b'RIFF-audio')
    track = Track(id='t1', name='Click', filename='click.wav', duration_ms=1000)
    store.save_project(Project(id=pid, title='Click', tracks=[track]))
    store.maintain_project_storage(pid)
assert store.rescan_shared_media(delete_unreferenced=True)['references'] == 2
"""
    recover = """
from app import storage as store
store.delete_project('aaaaaaaaaaaa')
result = store.rescan_shared_media(delete_unreferenced=True)
assert result['assets'] == result['references'] == 1
assert store.audio_path('bbbbbbbbbbbb','click.wav').read_bytes() == b'RIFF-audio'
"""
    for script in (setup, recover):
        subprocess.run([sys.executable, "-c", script], check=True, env=env, cwd=ROOT, timeout=60)
        assert (media / "index.json").is_file()
        blob, = (media / "audio").rglob("*.wav")
        assert blob.read_bytes() == b"RIFF-audio"
    assert not (tmp_path / "shared-media").exists()
