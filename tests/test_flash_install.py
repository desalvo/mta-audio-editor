"""Private Early installer tests. No production weights or network calls."""

import hashlib
import io
import json
from pathlib import Path
import threading
import time

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from app import auth, flash_install as fi, flash_local as api

URL = "/api/vocal-flash"
CHANGE = URL + "/manage"
INSTALL = {"action": "install", "backend": "cpu", "accepted": True}
REQUEST = {"caption": "test", "language": "it", "duration": 24, "instrumental": True, "seed": 0, "accepted": True}


@pytest.fixture
def web(tmp_path, monkeypatch):
    monkeypatch.setenv("MTA_DATA_DIR", str(tmp_path))
    for key in ("MTA_NATIVE_SINGLE_USER", "MTA_RC_PROFILE", "MTA_FLASH_LOCAL", "MTA_ALLOW_INSECURE_NO_AUTH"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(auth, "DATA_ROOT", tmp_path)
    monkeypatch.setattr(fi, "system", lambda: "Linux-x86_64")
    row = dict(id=14, active=True, role="admin", email_confirmed=True, approved_at=12, approved_by=4)
    monkeypatch.setattr(auth, "session_user", lambda req: row)
    monkeypatch.setattr(auth, "get_user", lambda uid: row if uid == row["id"] else None)
    app = FastAPI()
    api.register(app, lambda r: row)
    return TestClient(app, headers={"X-MTA-Request": "1"}), row


@pytest.fixture
def fake(monkeypatch):
    def stage(slot, backend, tick):
        tick("packages", 0)
        path = fi.interpreter(slot)
        path.parent.mkdir(parents=True)
        path.write_bytes(b"fixture")

    def get(url, dest, size, digest, progress):
        assert url.startswith(fi.WEIGHTS + fi.catalog()["revision"] + "/")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(b"test")
        progress(4)

    monkeypatch.setattr(fi, "required", lambda backend: 500)
    monkeypatch.setattr(fi, "models", lambda backend: {"lm/tokenizer.json": (4, hashlib.sha256(b"test").hexdigest())})
    monkeypatch.setattr(fi, "install_runtime", stage)
    monkeypatch.setattr(fi, "fetch", get)


def finish(root):
    deadline = time.monotonic() + 6
    while fi.busy(root):
        if time.monotonic() > deadline:
            pytest.fail("installation did not finish")
        time.sleep(0.01)
    return fi.read(root / "job.json")


def install(client):
    assert client.post(CHANGE, json=INSTALL).status_code == 200
    root = fi.location(False)
    assert not finish(root)
    return root


def test_private_server_lifecycle_and_demotion(web, fake, monkeypatch):
    client, row = web
    assert client.get(URL).json()["admin"]
    assert client.post(CHANGE, json={**INSTALL, "accepted": False}).status_code == 422
    assert client.post(CHANGE, json={**INSTALL, "url": "https://example.org"}).status_code == 422
    assert client.post(CHANGE, json={**INSTALL, "accepted": 1}).status_code == 422
    root = install(client)
    python, folder, backend = fi.setting(root, verify=True)
    assert backend == "cpu" and python.is_file()
    assert fi.read(root / "install.json")["admin"] == 14
    row.update(id=17, role="user")
    state = client.get(URL).json()
    assert state["configured"] and not state["admin"] and not {"free", "plans", "job", "reports"} & state.keys()
    for change in (INSTALL, *({"action": a} for a in ("disable", "enable", "remove", "cancel"))):
        assert client.post(CHANGE, json=change).status_code == 403
    assert client.post(URL, json={**REQUEST, "accepted": False}).status_code == 422
    calls = []

    async def render(req, song, selected):
        calls.append(selected)
        assert client.post(CHANGE, json={"action": "remove"}).status_code == 403
        return b"fixture"

    monkeypatch.setattr(api, "render", render)
    response = client.post(URL, json=REQUEST)
    assert response.content == b"fixture" and response.headers["cache-control"] == "no-store"
    assert calls == [(python, folder, "cpu")]
    row.update(role="admin", id=14)
    for action, expected in (("disable", False), ("enable", True)):
        assert client.post(CHANGE, json={"action": action}).is_success
        assert client.get(URL).json()["configured"] is expected
        assert folder.is_dir()
    (folder / "lm/tokenizer.json").write_bytes(b"edit")
    assert client.post(URL, json=REQUEST).status_code == 409
    assert len(calls) == 1
    assert client.post(CHANGE, json={"action": "remove"}).is_success
    assert not folder.exists() and not python.exists() and not client.get(URL).json()["configured"]


@pytest.mark.parametrize(
    "change",
    [
        {"active": False},
        {"email_confirmed": False},
        {"id": 0},
        {"approved_at": None},
        {"approved_by": None},
        {"role": "guest"},
    ],
)
def test_account_and_request_marker(web, change):
    client, row = web
    assert client.get(URL, headers={"X-MTA-Request": "0"}).status_code == 403
    row.update(role="user")
    row.update(change)
    assert client.get(URL).status_code == 403
    assert client.post(URL, json=REQUEST).status_code == 403


def test_no_manual_backend_leaks_or_auth_bypass(web, monkeypatch):
    client, row = web
    monkeypatch.setattr(api, "config", lambda: ("secret-path", "/hidden", "cpu"))
    assert not client.get(URL).json()["configured"]
    assert client.post(URL, json=REQUEST).status_code == 403
    monkeypatch.setattr(auth, "session_user", lambda req: None)
    assert client.get(URL).status_code == 401
    assert client.post(CHANGE, json=INSTALL).status_code == 401


def test_repair_is_atomic_and_rechecks_private_approval(web, fake, monkeypatch):
    client, row = web
    root = install(client)
    previous = fi.setting(root, verify=True)
    ready, proceed = threading.Event(), threading.Event()

    def hold(slot, backend, tick):
        ready.set()
        proceed.wait(4)
        tick("probe", 0)

    monkeypatch.setattr(fi, "install_runtime", hold)
    assert client.post(CHANGE, json=INSTALL).is_success and ready.wait(2)
    assert client.get(URL).json()["job"]["phase"] == "starting"
    assert client.post(CHANGE, json={"action": "remove"}).status_code == 409
    assert client.post(URL, json=REQUEST).status_code == 409
    assert client.post(CHANGE, json={"action": "cancel"}).is_success
    proceed.set()
    assert finish(root)["error"] == "cancelled"
    assert fi.setting(root) == previous
    monkeypatch.setattr(auth, "get_user", lambda uid: None)
    assert client.post(CHANGE, json=INSTALL).is_success
    assert finish(root)["error"] == "policy"
    assert fi.setting(root) == previous


def test_denied_in_rc_or_commercial_installation(web, fake, monkeypatch):
    client, _ = web
    root = install(client)
    from app import model_license_policy

    for key in ("private", "invalid"):
        monkeypatch.setenv("MTA_RC_PROFILE", key)
        assert not fi.setting(root)
        assert client.post(CHANGE, json=INSTALL).status_code == 409
    monkeypatch.delenv("MTA_RC_PROFILE")
    monkeypatch.setattr(model_license_policy, "commercial_service_enabled", lambda: True)
    assert not client.get(URL).json()["configured"]
    assert client.post(URL, json=REQUEST).status_code == 403
    assert client.post(CHANGE, json={"action": "remove"}).is_success


def test_reports_are_private(web):
    client, row = web
    row.update(id=51, role="user")
    assert client.post(URL + "/reports", json={"message": "review this"}).is_success
    assert "reports" not in client.get(URL).json()
    assert client.delete(URL + "/reports/51").status_code == 403
    row.update(id=14, role="admin")
    assert client.get(URL).json()["reports"][0]["message"] == "review this"
    assert client.delete(URL + "/reports/51").is_success
    assert not client.get(URL).json()["reports"]


def test_integrity_and_redirect_filter(tmp_path, monkeypatch):
    class Source:
        def open(self, url, timeout):
            return io.BytesIO(b"0123")

    monkeypatch.setattr(fi, "build_opener", lambda *a: Source())
    for bad in [
        "http://huggingface.co/a",
        "https://example.org/a",
        "https://huggingface.co.example.org/a",
        "https://user@huggingface.co/a",
        "https://huggingface.co:81/a",
    ]:
        with pytest.raises(fi.InstallError):
            fi.check(bad)
    for size in (2, 4, 6):
        with pytest.raises(fi.InstallError, match="integrity"):
            fi.fetch(fi.SOURCE, tmp_path / str(size), size, "0" * 64, lambda n: None)


def test_pinned_runtime_recipes():
    data = json.loads(fi.MANIFEST.read_bytes())
    assert len(data["revision"]) == 40
    assert set(fi.PLANS) == set(data["uv"])
    for machine, backends in fi.PLANS.items():
        for backend in backends:
            lines = list(fi.requirements(machine, backend))
            assert all(line.startswith("https://") and len(line.split("--hash=sha256:")[1]) == 64 for line in lines)
            assert all("nvidia" not in line and "cuda" not in line for line in lines)
            assert any("torch-" in line for line in lines) == (backend != "mlx")
            assert any("triton_rocm" in line for line in lines) == (backend == "rocm")
            files = fi.models(backend)
            assert {
                "LICENSE",
                "LICENSE-APACHE-2.0.txt",
                "dit/weights.safetensors",
                "decoder/weights.safetensors",
            } <= set(files)
            assert ("lm/model.safetensors" in files) == (backend != "mlx")
            assert ("drafter/model.safetensors" in files) == (backend == "mlx")
            assert all(
                size and len(digest) == 64 and ".." not in Path(name).parts for name, (size, digest) in files.items()
            )
            assert fi.required(backend) > 10**10


@pytest.mark.parametrize("locale", ["it-IT", "en-US"])
def test_flash_panel_in_browser(web, fake, locale, monkeypatch):
    import os
    from urllib.parse import urlsplit
    from app.vocal_studio import build_app

    pw = pytest.importorskip("playwright.sync_api")
    chromium = os.getenv("MTA_TEST_CHROMIUM_EXECUTABLE")
    delivered = []

    async def capture(request, song, selected):
        delivered.append(song.options())
        return b"fixture"

    monkeypatch.setattr(api, "render", capture)
    server = TestClient(build_app("session", 7654), base_url="http://127.0.0.1:7654")
    client, row = web

    def serve(route):
        request = route.request
        url = urlsplit(request.url)
        assert url.hostname == "127.0.0.1"
        response = server.request(request.method, url.path, headers=request.headers, content=request.post_data_buffer)
        route.fulfill(
            status=response.status_code, content_type=response.headers.get("content-type"), body=response.content
        )

    with pw.sync_playwright() as driver:
        chromium = chromium or driver.chromium.executable_path
        if not Path(chromium).is_file():
            pytest.skip("Chromium required")
        browser = driver.chromium.launch(executable_path=chromium, headless=True, args=["--no-sandbox"])
        page = browser.new_page(locale=locale, viewport={"width": 1360, "height": 850})
        page.set_default_timeout(10000)
        page.route("**/*", serve)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:7654/#session")
        page.click("#vs-work-arranger")
        page.click("#vs-flash > summary")
        page.wait_for_selector("#vs-fadmin")
        assert page.is_disabled("#vs-finstall")
        assert page.inner_text("#vs-finstall") == ("Installa Flash" if locale == "it-IT" else "Install Flash")
        page.check("#vs-faccept")
        page.click("#vs-finstall")
        page.wait_for_selector("#vs-fcompose")
        assert not page.is_disabled("#vs-fdraft")
        assert client.get(URL).json()["configured"]
        page.wait_for_selector("#vs-refbar")
        prompt = page.locator("#vs-fprompt")
        assert "100 BPM" in prompt.input_value()
        page.select_option("#vs-style", "ballad")
        page.select_option("#vs-artist", "toto")
        original = prompt.input_value()
        assert "ballad" in original and "1980s arena rock groove" in original and "Toto" not in original
        page.select_option("#vs-refmode", "palette")
        assert "Keep the ballad groove" in prompt.input_value()
        page.fill("#vs-bpm", "84")
        page.select_option("#vs-key", "Am")
        page.select_option("#vs-fvoice", "female")
        page.select_option("#vs-choir", "gospel")
        assert "84 BPM, Am, female lead vocals, gospel backing vocals" in prompt.input_value()
        page.fill("#vs-flyrics", "[Verse]\nLuce sulla strada")
        page.select_option("#vs-fpreset", "live")
        assert "live feel" in prompt.input_value()
        prompt.fill("A solo piano under the first verse")
        page.select_option("#vs-style", "jazz")
        assert "swinging ride" in prompt.input_value()
        page.select_option("#vs-style", "ballad")
        assert prompt.input_value() == "A solo piano under the first verse"
        page.select_option("#vs-artist", "genesis")
        assert "symphonic rock" in prompt.input_value()
        page.select_option("#vs-artist", "toto")
        assert prompt.input_value() == "A solo piano under the first verse"
        page.once("dialog", lambda dialog: dialog.accept())
        page.click("#vs-freset")
        assert "live feel" in prompt.input_value()
        page.select_option("#vs-form", "blocks")
        page.fill("#vs-direction", "Soft percussion")
        page.fill("#vs-changes", "Am")
        assert "Soft percussion" in prompt.input_value() and ", Am, Soft percussion" in prompt.input_value()
        page.select_option("#vs-fmode", "melody")
        assert ", Am, Soft percussion" not in prompt.input_value()
        page.click("#vs-addsolo")
        assert "Solos:" in prompt.input_value()
        page.select_option("#vs-fmode", "prompt")
        page.check("#vs-fconsent")
        auto = prompt.input_value()
        page.click("#vs-fgo")
        page.wait_for_selector("#vs-fgo:enabled")
        assert delivered[-1]["caption"] == auto and not delivered[-1]["score"]
        assert delivered[-1]["lyrics"] == "[Verse]\nLuce sulla strada"
        page.select_option("#vs-fpreset", "free")
        assert prompt.input_value() == ""
        prompt.fill("Solo chitarra acustica")
        page.select_option("#vs-style", "funky")
        page.select_option("#vs-artist", "")
        page.select_option("#vs-fvoice", "instrumental")
        page.select_option("#vs-fpreset", "studio")
        assert "studio mix" in prompt.input_value() and "vocals" not in prompt.input_value()
        page.select_option("#vs-fpreset", "free")
        page.click("#vs-fgo")
        page.wait_for_selector("#vs-fgo:enabled")
        assert delivered[-1]["caption"] == "Solo chitarra acustica" and delivered[-1]["lyrics"] == ""
        assert page.input_value("#vs-flyrics") == "[Verse]\nLuce sulla strada"
        page.click("#vs-ftoggle")
        page.wait_for_selector("#vs-fcompose", state="hidden")
        assert not client.get(URL).json()["configured"]
        page.click("#vs-ftoggle")
        page.wait_for_selector("#vs-fcompose")
        page.once("dialog", lambda dialog: dialog.accept())
        page.click("#vs-fremove")
        page.wait_for_selector("#vs-ftoggle", state="hidden")
        assert not fi.setting(fi.location(True)) and not errors
        browser.close()


def test_real_session_approval_and_revocation(tmp_path, fake, monkeypatch):
    from starlette.requests import Request

    for key in ("MTA_NATIVE_SINGLE_USER", "MTA_RC_PROFILE", "MTA_ALLOW_INSECURE_NO_AUTH", "MTA_ADMIN_PASSWORD"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(fi, "system", lambda: "Linux-x86_64")
    monkeypatch.setattr(auth, "DATA_ROOT", tmp_path)
    auth.init_auth_db()
    with auth.db() as con:
        for i, role in enumerate(("admin", "user"), start=1):
            con.execute(
                """INSERT INTO users (id, username, email, password_hash, role, active, email_confirmed,
                created_at, updated_at) VALUES (?, ?, ?, '', ?, 1, 1, 1, 1)""",
                (i, role, role + "@example.invalid", role),
            )
    app = FastAPI()
    api.register(app, auth.session_user)
    client = TestClient(app, headers={"X-MTA-Request": "1"})
    request = Request({"type": "http", "headers": []})
    client.cookies.set(auth.SESSION_COOKIE, auth.create_session(1, request))
    install(client)
    client.cookies.set(auth.SESSION_COOKIE, auth.create_session(2, request))
    assert client.get(URL).status_code == 403
    with auth.db() as con:
        con.execute("UPDATE users SET approved_at=1,approved_by=1 WHERE id=2")
    assert client.get(URL).json()["configured"]

    async def disable_during_render(request, song, selected):
        with auth.db() as con:
            con.execute("UPDATE users SET active=0 WHERE id=2")
        return b"unreleased"

    monkeypatch.setattr(api, "render", disable_during_render)
    response = client.post(URL, json=REQUEST)
    assert response.status_code == 401 and b"unreleased" not in response.content
    assert client.get(URL).status_code == 401


def test_flash_preset_catalog():
    import shutil
    import subprocess

    node = shutil.which("node")
    if not node:
        pytest.skip("Node required for the preset catalog")
    subprocess.run(
        [
            node,
            "-e",
            """
            const assert = require("node:assert/strict");
            const { flashStyles, flashPrompt } = require("./app/static/vocal_flash.js");
            const { styles } = require("./app/static/vocal_arranger.js");
            const artists = Object.values(require("./app/static/arranger_artists.json"));
            assert.deepEqual(Object.keys(flashStyles).sort(), Object.keys(styles).sort());
            assert.equal(artists.length, 210);
            const base = { voice: "instrumental", choir: "none", key: "auto", bpm: 96, instruments: [] };
            for (const style of Object.keys(styles)) {
              for (const artist of artists) {
                const {caption, shortened} = flashPrompt({...base, style, artist});
                assert.ok(!shortened && !caption.includes("undefined") && caption.includes(flashStyles[style]));
                assert.ok(caption.includes(artist.era + "s"));
              }
            }
            const blocks = Array.from({length: 24}, () => ({
              kind: "verse", energy: 82, direction: "a".repeat(240), meter: "6/8",
            }));
            const long = flashPrompt({...base, style: "jazz", preset: "cinematic", blocks});
            assert.ok(long.shortened && long.caption.length <= 1200 && long.caption.includes("6/8"));
            assert.equal(long.caption.split("→").length, 24);
            """,
        ],
        cwd=Path(__file__).resolve().parents[1],
        check=True,
        timeout=30,
    )
