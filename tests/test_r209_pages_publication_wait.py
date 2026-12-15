import hashlib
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
    *(f'rpm/early/{el}/repodata/{key}' for el in ('el9', 'el10')
      for key in ('abc-primary.xml.gz', 'def-filelists.xml.gz')),
]
LISTINGS = ['rpm/early/el9/packages/', 'rpm/early/el10/packages/']


@pytest.fixture
def published(tmp_path):
    for name in FILES:
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(name.encode())
    for target in ('el9', 'el10'):
        directory = tmp_path / 'rpm/early' / target / 'repodata'
        entries = []
        for key in ('abc-primary.xml.gz', 'def-filelists.xml.gz'):
            digest = hashlib.sha256((directory / key).read_bytes()).hexdigest()
            kind = key.split('-')[1].split('.')[0]
            entries.append(f'<data type="{kind}"><checksum type="sha256">{digest}</checksum>'
                           f'<location href="repodata/{key}"/></data>')
        (directory / 'repomd.xml').write_text('<repomd>' + ''.join(entries) + '</repomd>')
    responses = {BASE + name: (tmp_path / name).read_bytes() for name in FILES}
    for path in LISTINGS:
        directory = tmp_path / path
        directory.mkdir()
        links = []
        for build in (1, 2):
            name = f"server-{build}.{directory.parent.name}.rpm"
            (directory / name).write_bytes(b"fixture")
            url = "https://github.com/desalvo/mta-audio-editor/releases/download/server-packages-early/" + name
            links.append(f'<a href="{url}">{name}</a>')
        responses[BASE + path] = ('<a href="/mta-audio-editor-packages/">Home</a>' + ''.join(links)).encode()
    return responses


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


@pytest.mark.parametrize('bad', [
    b'<html><table></table></html>', b'<!-- <a href="X">x</a> -->', b'\xff',
    b'<a href="X">x</a><a href="X">x</a>',
    b'<a href="X" href="Y">x</a>', b'<a href="X">x</a><a href="Y">y</a>',
])
def test_invalid_or_duplicate_anchors(bad):
    assert not m.matches_listing(bad, {'X'})


@pytest.mark.parametrize('old,new', [(b'early', b'stable'), (b'el9', b'el10'),
                                     (b'github.com', b'other.example'), (b'server-1', b'server-2')])
def test_wrong_release_blocks_cleanup(tmp_path, published, monkeypatch, old, new):
    key = BASE + LISTINGS[0]
    published[key] = published[key].replace(old, new)
    monkeypatch.setattr(m, 'fetch', lambda url, token, timeout: published[url])
    assert not m.verify(tmp_path, BASE, 'early', '1', max_wait=0)


def test_empty_table_must_be_rechecked(tmp_path, published, monkeypatch):
    seen = []
    def fetch(url, token, timeout):
        seen.append((token, url))
        if token == '123-1' and url.endswith('el10/packages/'):
            return b'<html><table></table></html>'
        return published[url]
    monkeypatch.setattr(m, 'fetch', fetch)
    assert m.verify(tmp_path, BASE, 'early', '123', max_wait=5, interval=0)
    assert {url for token, url in seen if token == '123-2'} == set(published)


@pytest.mark.parametrize('case', ['missing', 'changed', 'wrong-path', 'no-primary', 'no-rpm'])
def test_bad_staging_stops_before_network(tmp_path, published, monkeypatch, case):
    root = tmp_path / 'rpm/early/el10'
    primary = root / 'repodata/abc-primary.xml.gz'
    index = root / 'repodata/repomd.xml'
    if case == 'missing':
        primary.unlink()
    elif case == 'changed':
        primary.write_bytes(b'wrong')
    elif case == 'wrong-path':
        index.write_text(index.read_text().replace('repodata/abc-', 'repodata/../abc-'))
    elif case == 'no-primary':
        index.write_text(index.read_text().replace('type="primary"', 'type="other"'))
    else:
        for path in (root / 'packages').glob('*.rpm'):
            path.unlink()
    monkeypatch.setattr(m, 'fetch', lambda *args: pytest.fail('must validate staging first'))
    with pytest.raises(ValueError):
        m.verify(tmp_path, BASE, 'early', '1', max_wait=0)
