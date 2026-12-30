"""Install one pinned Linux VSTi binary in a temporary test directory only."""

import argparse
import hashlib
import io
from pathlib import Path
import tarfile
import urllib.request

URL = "https://github.com/surge-synthesizer/surge/releases/download/v1.4.2/surge-xt-linux-1.4.2-pluginsonly.tar.gz"
ARCHIVE_SIZE = 76948734
ARCHIVE_DIGEST = "39d142c334c88f444339934a10546f6526e8de8ea1011cb8c02b6717d6ece89a"
BINARY_SIZE = 28718480
BINARY_DIGEST = "7f389d805836f806676c1403340c5ac4c1ee9d0982d70bf5608c022395aa5999"
RELATIVE = "Surge XT.vst3/Contents/x86_64-linux/Surge XT.so"


def install(data, destination):
    if len(data) != ARCHIVE_SIZE or hashlib.sha256(data).hexdigest() != ARCHIVE_DIGEST:
        raise ValueError("Surge XT archive checksum or length mismatch")
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        rows = [entry for entry in archive if entry.name == "./" + RELATIVE]
        if len(rows) != 1 or not rows[0].isfile() or rows[0].size != BINARY_SIZE:
            raise ValueError("Invalid or ambiguous Surge XT binary")
        with archive.extractfile(rows[0]) as source:
            binary = source.read(BINARY_SIZE + 1)
    if len(binary) != BINARY_SIZE or hashlib.sha256(binary).hexdigest() != BINARY_DIGEST:
        raise ValueError("Surge XT binary checksum mismatch")
    target = Path(destination) / RELATIVE
    # Create a fresh bundle, never unpack arbitrary archive paths or overwrite user files.
    target.parents[2].mkdir(parents=True, exist_ok=False)
    target.parent.mkdir(parents=True)
    with target.open("xb") as file:
        file.write(binary)
    return target.parents[2]


def fetch(destination):
    with urllib.request.urlopen(URL, timeout=120) as response:  # noqa: S310
        return install(response.read(ARCHIVE_SIZE + 1), destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    print(fetch(parser.parse_args().destination))
