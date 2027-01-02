"""Check the real App Bundle and bundletool's locally generated XML."""
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree

PACKAGE = "com.desalvo.mtaaudioeditor.mobile"
ANDROID = "{http://schemas.android.com/apk/res/android}"


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def check_manifest(xml, code):
    require(len(xml) <= 2_000_000 and b"<!" not in xml and b"\0" not in xml, "unsafe XML")
    root = ElementTree.fromstring(xml)
    require(root.tag == "manifest" and root.get("package") == PACKAGE, "wrong application")
    require(re.fullmatch(r"[1-9][0-9]{0,9}", code) and int(code) <= 2100000000
            and root.get(ANDROID + "versionCode") == code, "wrong version")
    sdk = root.find("uses-sdk")
    require(sdk is not None and sdk.get(ANDROID + "minSdkVersion") == "26"
            and int(sdk.get(ANDROID + "targetSdkVersion", "0")) >= 36, "unsupported SDK")
    app = root.find("application")
    require(app is not None and app.get(ANDROID + "debuggable", "false") == "false"
            and app.get(ANDROID + "testOnly", "false") == "false"
            and app.get(ANDROID + "allowBackup") == "false"
            and app.get(ANDROID + "usesCleartextTraffic") == "false", "unsafe application")
    permissions = {item.get(ANDROID + "name", "") for item in root
                   if item.tag.startswith("uses-permission")}
    require("android.permission.INTERNET" in permissions and
            "android.permission.REQUEST_INSTALL_PACKAGES" not in permissions, "unexpected access")
    print(PACKAGE, code, sorted(permissions))


def check_alignment(headers):
    loads = [line.split()[-1] for line in headers.splitlines() if line.strip().startswith("LOAD ")]
    require(loads and all(int(value, 16) >= 16384 for value in loads), "invalid 16 KB alignment")


def check_bundle(path):
    with zipfile.ZipFile(path) as bundle, tempfile.TemporaryDirectory() as work:
        names = bundle.namelist()
        require(len(names) == len(set(names)) and "base/dex/classes.dex" in names and
                "base/manifest/AndroidManifest.xml" in names and "BundleConfig.pb" in names,
                "unexpected bundle layout")
        for item in bundle.infolist():
            name = item.filename
            require(not re.fullmatch(r"META-INF/[^/]+\.(SF|RSA|DSA|EC)", name, re.I),
                    "expected an unsigned bundle")
            require(not name.lower().endswith((".apk", ".onnx", ".jks", ".p12", ".keystore")),
                    "forbidden embedded payload")
            if name.endswith(".dex"):
                require(item.file_size <= 150_000_000, "oversized DEX")
                data = bundle.read(item)
                require(not any(marker in data for marker in
                                (b"GitHubUpdateManager", b"application/vnd.android.package-archive",
                                 b"android.permission.REQUEST_INSTALL_PACKAGES")), "APK updater in DEX")
            if name.endswith(".so") and ("/arm64-v8a/" in name or "/x86_64/" in name):
                require(item.file_size <= 150_000_000, "oversized library")
                library = Path(work) / "library.so"
                library.write_bytes(bundle.read(item))
                print("Checking", name)
                check_alignment(subprocess.check_output(["readelf", "-lW", library], text=True))


if __name__ == "__main__":
    check_manifest(Path(sys.argv[1]).read_bytes(), sys.argv[2])
    check_bundle(sys.argv[3])
