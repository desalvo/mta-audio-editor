"""Pages must advertise exactly the external assets indexed by DNF."""
import gzip
import hashlib
import importlib.util
import tempfile
import unittest
from pathlib import Path


spec = importlib.util.spec_from_file_location(
    "pages_template", Path(__file__).resolve().parents[1] / "scripts/assemble_pages.py")
assembler = importlib.util.module_from_spec(spec)
spec.loader.exec_module(assembler)
SOURCE = assembler.SOURCE
render_file_indexes = assembler.render_file_indexes


class Listings(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def metadata(self, target, base=None, count=1):
        parent = self.root / "rpm" / "early" / target
        repodata = parent / "repodata"
        repodata.mkdir(parents=True, exist_ok=True)
        url = base or f"https://github.com/{SOURCE}/releases/download/server-packages-early/"
        filename = f"mta-audio-editor-server-0.3.0-0.210.2.early.r123.a1.{target}.x86_64.rpm"
        data = (f'<metadata xmlns="urn:common" packages="{count}"><package>'
                f'<size package="123456"/><location xml:base="{url}" href="{filename}"/>'
                '</package></metadata>').encode()
        raw = gzip.compress(data)
        digest = hashlib.sha256(raw).hexdigest()
        href = f"repodata/{digest}-primary.xml.gz"
        (parent / href).write_bytes(raw)
        (repodata / "repomd.xml").write_text(
            f'<repomd xmlns="urn:repo"><data type="primary"><checksum type="sha256">{digest}</checksum>'
            f'<location href="{href}"/></data></repomd>')
        return parent, url + filename

    def test_external_links_survive_regeneration_without_local_payloads(self):
        entries = [self.metadata(el) for el in ("el9", "el10")]
        apt = self.root / "apt/early/pool"
        apt.mkdir(parents=True)
        (apt / "name+1.deb").write_bytes(b"fixture")
        for _ in range(2):
            render_file_indexes(self.root)
            for parent, link in entries:
                html = (parent / "packages/index.html").read_text()
                self.assertIn(f'href="{link}"', html)
                self.assertIn("123,456 bytes", html)
            self.assertIn('href="name%2B1.deb"', (apt / "index.html").read_text())
            self.assertFalse(list(self.root.rglob("*.rpm")))

    def test_wrong_release_fails_closed(self):
        self.metadata("el9", base="https://invalid.example/")
        with self.assertRaisesRegex(ValueError, "Release asset"):
            render_file_indexes(self.root)

    def test_missing_package_fails_closed(self):
        self.metadata("el9", count=2)
        with self.assertRaisesRegex(ValueError, "Incomplete RPM"):
            render_file_indexes(self.root)

    def test_reject_dtd(self):
        parent, _ = self.metadata("el9")
        index = parent / "repodata/repomd.xml"
        index.write_text("<!DOCTYPE repomd>" + index.read_text())
        with self.assertRaisesRegex(ValueError, "DTDForbidden"):
            render_file_indexes(self.root)

    def test_changed_primary_fails_closed(self):
        parent, _ = self.metadata("el9")
        next(parent.rglob("*.gz")).write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "checksum"):
            render_file_indexes(self.root)


if __name__ == "__main__":
    unittest.main()
