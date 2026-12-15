#!/usr/bin/env python3
"""Wait until GitHub Pages serves the exact signed APT and DNF indexes.

Do not permit old GitHub Release RPM assets to be deleted until the signing key, indexes
and signatures are publicly available byte-for-byte. Cache-bust every request
and show useful hashes if Pages has not deployed by the timeout.
"""
import argparse
import hashlib
import http.client
from html.parser import HTMLParser
from pathlib import Path
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit

try:
    from scripts.repositories import _safe_xml as ET
except ModuleNotFoundError:
    import _safe_xml as ET

MAX_RESPONSE_BYTES=16*1024*1024


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch(url: str, token: str, timeout: float) -> bytes:
    parsed=urlsplit(url)
    if parsed.scheme!='https' or not parsed.hostname or parsed.username or parsed.password or parsed.fragment:
        raise ValueError('Public repository verification requires an HTTPS URL without credentials or fragment')
    # A changing query string prevents intermediate caches from returning a
    # previous generation of repomd.xml when the Pages deployment is delayed.
    sep = '&' if parsed.query else '?'
    connection=http.client.HTTPSConnection(parsed.hostname,parsed.port,timeout=timeout)
    try:
        path=(parsed.path or '/')+('?' +parsed.query if parsed.query else '')+sep+urlencode({'mta_verify':token})
        connection.request('GET',path,headers={'Cache-Control':'no-cache','Pragma':'no-cache','User-Agent':'mta-pages-publish-verify'})
        response=connection.getresponse()
        # Verify this exact public URL; never follow redirects to local files,
        # downgraded HTTP or a different host before release-cleanup approval.
        if response.status!=200:raise HTTPError(url,response.status,response.reason,response.headers,None)
        data=response.read(MAX_RESPONSE_BYTES+1)
        if len(data)>MAX_RESPONSE_BYTES:raise OSError('Public repository response exceeds verification limit')
        return data
    finally:connection.close()


def referenced_indexes(root):
    """Only request paths from the signed repomd, after checking them locally."""
    tree = ET.parse(root / 'repodata/repomd.xml')
    indexes = {}
    for entry in tree.findall('{*}data'):
        kind = entry.get('type')
        location = entry.find('{*}location')
        checksum = entry.find('{*}checksum')
        href = location.get('href', '') if location is not None else ''
        if (not kind or kind in indexes or not re.fullmatch(r'repodata/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*', href)
                or href in indexes.values() or checksum is None or checksum.get('type') != 'sha256'):
            raise ValueError(f'Invalid DNF metadata reference for {root.name}')
        path = root / href
        if not path.is_file() or sha256(path.read_bytes()) != checksum.text:
            raise ValueError(f'Invalid staged DNF index: {href}')
        indexes[kind] = href
    if 'primary' not in indexes:
        raise ValueError(f'Missing primary DNF index for {root.name}')
    return indexes.values()


class DownloadLinks(HTMLParser):
    """Only real anchors count. A nonempty HTML shell is not a download list."""

    def __init__(self):
        super().__init__()
        self.links = []
        self.invalid = False

    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        hrefs = [value for key, value in attrs if key == 'href']
        if len(hrefs) != 1 or not hrefs[0]:
            self.invalid = True
        elif hrefs[0] != '/mta-audio-editor-packages/':
            self.links.append(hrefs[0])


def matches_listing(data, expected):
    parser = DownloadLinks()
    try:
        parser.feed(data.decode('utf-8'))
        parser.close()
    except (UnicodeError, ValueError, AssertionError):
        return False
    return (not parser.invalid and bool(expected) and len(parser.links) == len(expected)
            and set(parser.links) == expected)


def verify(staging: Path, base: str, channel: str, run_id: str, max_wait: float = 900,
           interval: float = 15, timeout: float = 20) -> bool:
    paths = ['mta-archive-key.asc']
    paths.extend(f'apt/{channel}/{name}' for name in
                 ('InRelease', 'Release', 'Release.gpg', 'Packages', 'Packages.gz'))
    listings = {}
    release = f'https://github.com/desalvo/mta-audio-editor/releases/download/server-packages-{channel}/'

    for target in ('el9', 'el10'):
        root = f'rpm/{channel}/{target}'
        paths.extend(f'{root}/repodata/{name}' for name in ('repomd.xml', 'repomd.xml.asc'))
        # Repomd alone can be current before its referenced files reach the CDN.
        paths.extend(f'{root}/{href}' for href in referenced_indexes(staging / root))
        # publish_pages_rpm_indexes.populate has already checked these names
        # and the release base URL against the staged primary.xml.
        names = {f.name for f in (staging / root / 'packages').glob('*.rpm') if f.is_file()}
        if not names:
            raise ValueError(f'No staged RPMs for {target}')
        listings[f'{root}/packages/'] = {release + quote(name) for name in names}
    expected = {}
    for path in paths:
        data = (staging / path).read_bytes()
        if not data:
            raise ValueError(f'Empty staged repository file: {path}')
        expected[path] = sha256(data)
        print(f'{path} local SHA-256: {expected[path]}', flush=True)
    deadline = time.monotonic() + max_wait
    attempt = 0
    while True:
        attempt += 1
        good = True
        for path in paths + list(listings):
            try:
                data = fetch(f'{base.rstrip("/")}/{path}', f'{run_id}-{attempt}', timeout)
                if not data:
                    print(f'Pages {path} is empty (attempt {attempt})', flush=True)
                    good = False
                elif path in listings and not matches_listing(data, listings[path]):
                    print(f'Pages {path} does not match the {len(listings[path])} staged RPMs '
                          f'(attempt {attempt})', flush=True)
                    good = False
                elif path in expected and sha256(data) != expected[path]:
                    print(f'Pages {path} not current: public={sha256(data)}, expected={expected[path]} '
                          f'(attempt {attempt})', flush=True)
                    good = False
            except (HTTPError, URLError, TimeoutError, OSError, http.client.HTTPException) as exc:
                print(f'Pages {path} unavailable: {exc} (attempt {attempt})', flush=True)
                good = False
        if good:
            print(f'Public Pages key, signed APT and DNF metadata and EL9/EL10 listings current '
                  f'(attempt {attempt})', flush=True)
            return True
        if time.monotonic() >= deadline:
            print('Public Pages still stale or unavailable; refusing RPM asset cleanup. '
                  'Inspect Pages deployment workflow/status and Pages branch settings.', flush=True)
            return False
        time.sleep(min(interval, max(0, deadline - time.monotonic())))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--staging', type=Path, required=True)
    parser.add_argument('--base', required=True, help='Pages base URL, e.g. https://owner.github.io/repo')
    parser.add_argument('--channel', choices=('early', 'stable'), required=True)
    parser.add_argument('--run-id', required=True)
    parser.add_argument('--max-wait', type=float, default=900)
    args = parser.parse_args()
    if not verify(args.staging, args.base, args.channel, args.run_id, max_wait=args.max_wait):
        raise SystemExit(4)


if __name__ == '__main__':
    main()
