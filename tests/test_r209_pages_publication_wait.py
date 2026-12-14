import importlib.util
from pathlib import Path
from urllib.error import HTTPError

import pytest

p = Path(__file__).resolve().parent.parent / 'scripts/repositories/verify_public_pages.py'
spec = importlib.util.spec_from_file_location('verify_pages', p)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

BASE = 'https://host/repo/'
FILES = [
    'mta-archive-key.asc',
    *(f'apt/early/{name}' for name in ('Release', 'Release.gpg', 'InRelease', 'Packages', 'Packages.gz')),
    *(f'rpm/early/{el}/repodata/repomd.xml{ext}' for el in ('el9', 'el10') for ext in ('', '.asc')),
]
LISTINGS = ['rpm/early/el9/packages/', 'rpm/early/el10/packages/']


@pytest.fixture
def published(tmp_path):
    for name in FILES:
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(name.encode())
    return {BASE + name: name.encode() for name in FILES + LISTINGS}


def test_all_targets_match(tmp_path, published, monkeypatch):
    def fetch(url, token, timeout):
        return published.pop(url)
    monkeypatch.setattr(m, 'fetch', fetch)
    assert m.verify(tmp_path, BASE, 'early', '1', max_wait=0, interval=0)
    assert not published


@pytest.mark.parametrize('name', FILES + LISTINGS)
def test_stale_index_or_empty_listing_fails_closed(tmp_path, published, monkeypatch, name):
    published[BASE + name] = b'' if name in LISTINGS else b'stale'
    monkeypatch.setattr(m, 'fetch', lambda url, token, timeout: published[url])
    assert not m.verify(tmp_path, BASE, 'early', '1', max_wait=0, interval=0)


def test_unavailable_fails_closed(tmp_path, published, monkeypatch):
    def fail(url, token, timeout):
        raise HTTPError(url, 404, 'not deployed', {}, None)
    monkeypatch.setattr(m, 'fetch', fail)
    assert not m.verify(tmp_path, BASE, 'early', '1', max_wait=0, interval=0)


def test_mixed_generations_require_new_complete_check(tmp_path, published, monkeypatch):
    checked = []
    def fetch(url, token, timeout):
        checked.append((token, url))
        if token == '123-1' and url.endswith('InRelease'):
            return b'previous'
        return published[url]
    monkeypatch.setattr(m, 'fetch', fetch)
    assert m.verify(tmp_path, BASE, 'early', '123', max_wait=5, interval=0)
    assert {url for token, url in checked if token == '123-2'} == set(published)
