"""Guide arrangement, optional references and installed manuals."""

from collections import Counter
import json
import os
from pathlib import Path
import shutil
import subprocess
from typing import get_args

import pytest
from pydantic import ValidationError

from app.arrangement import ARTISTS, Arrangement, Style
from app import storage
from test_r210_studio_workflows import studio as studio  # noqa: F401

ROOT = Path(__file__).resolve().parents[1]


def test_artist_and_style_catalog():
    assert Counter(entry["era"] for entry in ARTISTS.values()) == {str(y): 30 for y in range(1960, 2030, 10)}
    styles = set(get_args(Style))
    assert len(styles) == 56 and {a["style"] for a in ARTISTS.values()} <= styles
    node = shutil.which("node")
    if node:
        actual = subprocess.check_output(
            [node, "-e", 'console.log(JSON.stringify(Object.keys(require("./app/static/vocal_arranger.js").styles)))'],
            cwd=ROOT,
        )
        assert set(json.loads(actual)) == styles


def test_project_rejects_bad_blocks():
    section = dict(kind="verse", units=2, lead=True, choir=False, duet="off", energy=80)
    params = dict(
        source="melody",
        start=0,
        end=3000,
        bpm=120,
        key="auto",
        form="blocks",
        style="progressive-rock",
        artist="genesis",
        choir="none",
        language="it",
        lyrics=["la"],
        blocks=[section],
    )
    assert Arrangement.model_validate(params).artist == "genesis"
    for changes in (
        dict(artist="unlisted"),
        dict(blocks=[section] * 25),
        dict(blocks=[dict(section, units=0)]),
        dict(blocks=[dict(section, lead=False)]),
        dict(programs=dict(bass=-1)),
        dict(form="keep"),
    ):
        with pytest.raises(ValidationError):
            Arrangement.model_validate({**params, **changes})


@pytest.mark.parametrize("suffix,lang", [("", "it"), ("-en", "en")])
def test_installed_instructions(suffix, lang):
    user = (ROOT / f"app/docs/user{suffix}.html").read_text(encoding="utf-8")
    admin = (ROOT / f"app/docs/admin{suffix}.html").read_text(encoding="utf-8")
    assert 'id="arranger"' in user and 'id="vocal-studio"' in user
    assert "210" in user and "56" in user and "Progressive Rock" in user
    assert (ROOT / f"app/static/docs-assets/arranger-{lang}.png").is_file()
    assert all(
        v in admin
        for v in (
            "MTA_FLASH_MODELS",
            "MTA_OPENVOICE_DIR",
            "MTA_GM_SOUNDFONT_DIR",
            "MTA_DIFFSINGER_PYTHON",
            "--check-clone",
            "MTA_ACE_STEP_URL",
        )
    )


def test_project_arranger_browser(studio):  # noqa: F811
    """Exercise the actual page with local requests and no hosted service."""
    from urllib.parse import urlsplit

    chromium = os.getenv("MTA_TEST_CHROMIUM_EXECUTABLE") or shutil.which("chromium")
    playwright = pytest.importorskip("playwright.sync_api")
    project, client = studio

    def serve(route):
        req = route.request
        url = urlsplit(req.url)
        assert url.hostname == "mta.test"
        response = client.request(
            req.method,
            url.path + ("?" + url.query if url.query else ""),
            headers={"X-MTA-Request": "1", "Content-Type": "application/json"},
            content=req.post_data_buffer,
        )
        route.fulfill(
            status=response.status_code,
            content_type=response.headers.get("content-type", "application/json"),
            body=response.content,
        )

    errors = []
    with playwright.sync_playwright() as pw:
        chromium = chromium or pw.chromium.executable_path
        if not Path(chromium).is_file():
            pytest.skip("Set MTA_TEST_CHROMIUM_EXECUTABLE for integrated arranger acceptance")
        browser = pw.chromium.launch(executable_path=chromium, headless=True, args=["--no-sandbox"])
        page = browser.new_page(locale="it-IT", viewport={"width": 1460, "height": 975})
        page.route("**/*", serve)
        page.on("pageerror", lambda e: errors.append(str(e)))
        # Make the native bridge available before application startup, like the embedded desktop.
        page.add_init_script("window.pywebview={api:{sync_project:async()=>({ok:true})}}")
        page.goto("https://mta.test/?ai_project=" + project.id)
        page.wait_for_function("pid => current?.id === pid && selectedTrackId === 'melody'", arg=project.id)
        page.locator("#openGuideArranger").evaluate("e=>e.click()")
        page.wait_for_selector("#vs-arrange:enabled")
        page.wait_for_selector("#vs-refbar")
        assert page.locator("#vs-style option").count() == 56
        page.fill("#vs-filter", "70s")
        assert page.locator("#vs-artist option").count() == 31
        page.select_option("#vs-artist", "genesis")
        page.click("#vs-suggest")
        assert page.input_value("#vs-style") == "symphonic-rock"
        assert "symphonic rock" in page.input_value("#vs-fprompt")
        page.click("#vs-template")
        page.locator(".vs-tile").nth(2).click()
        page.select_option("#vs-duet", "harmony")
        page.select_option("#vs-partner", "bruno")
        page.select_option("#vs-choir", "pop")
        page.select_option("#vs-keys", "4")
        page.select_option("#vs-refmode", "palette")
        page.click("#vs-detectchords")
        page.wait_for_selector("#vs-changes:enabled")
        assert page.input_value("#vs-changes")
        page.check("#vs-fill")
        assert page.input_value("#vs-changes") == ""
        assert page.input_value("#vs-idea") == "auto"
        page.select_option("#vs-instrument", "16")
        page.fill("#vs-changes", "Dm7 | G7")
        page.select_option("#vs-meter", "7/8")
        page.fill("#vs-tempo", "108")
        page.locator("#vs-tempo").blur()
        page.fill("#vs-direction", "crescendo, arpeggio")
        page.fill("#vs-words", "nuo va lu ce")
        page.locator(".vs-tile").nth(1).click()
        assert page.input_value("#vs-changes") == ""
        page.click("#vs-capture")
        page.wait_for_selector("#vs-resetline:enabled")
        page.locator(".vs-tile").nth(2).click()
        assert page.input_value("#vs-changes") == "Dm7 | G7"
        page.click("#vs-addsolo")
        assert page.input_value("#vs-idea") == "auto"
        page.click("#vs-another")
        page.fill("#vs-changes", "Cmaj7")
        page.click("#vs-hold")
        page.select_option("#vs-artist", "")
        page.click("#vs-swap")
        assert page.input_value("#vs-artist") == "genesis"
        page.click("#vs-work-voice")
        assert page.is_visible("#vs-render") and not page.is_visible("#vs-blocks")
        page.click("#vs-work-arranger")
        page.click("#vs-listen")
        page.wait_for_selector("#vs-audio")
        page.wait_for_selector("#vs-arrange:enabled")
        assert page.locator("#vs-audio").evaluate("e=>e.duration") == 24
        page.click("#vs-arrange")
        page.wait_for_selector("#vs-publish")
        with page.expect_response(lambda r: r.url.endswith("/midi/arrangement")) as published:
            page.click("#vs-publish")
        assert published.value.status == 200, published.value.text()[:300]
        updated = storage.load_project(project.id)
        assert updated.tracks[0].midi_notes == project.tracks[0].midi_notes
        duet = next(t for t in updated.tracks if t.music_part_id == "duet")
        assert duet.music_generation["singer"] == "bruno"
        assert len(duet.music_generation["lyrics"]) == len(duet.midi_notes)
        assert duet.music_generation["artist"] == "genesis"
        assert duet.music_generation["programs"] == {"keys": 4}
        assert len(duet.music_generation["blocks"]) == 9
        tracks = {t.music_part_id: t for t in updated.tracks}
        saved = tracks["lead"].music_generation
        assert saved["reference_mode"] == "palette"
        assert saved["blocks"][1]["guide"] and "guide" not in duet.music_generation["blocks"][1]
        assert saved["blocks"][2]["chords"] == "Dm7 | G7"
        assert saved["blocks"][2]["meter"] == "7/8"
        assert saved["blocks"][2]["direction"] == "crescendo, arpeggio"
        assert "nuo" in saved["lead_lyrics"]
        assert saved["blocks"][3]["solo"] == {"program": 66, "mode": "auto", "variation": 2}
        assert tracks["solo2"].midi_notes and tracks["solo3"].midi_notes
        page.click("#vs-template")
        assert page.locator(".vs-tile").count() == 8
        page.click("#vs-restyle")
        page.wait_for_selector("#vs-action:has(option[value='replace']:checked)")
        assert page.locator(".vs-tile").count() == 9
        page.locator(".vs-tile").nth(2).click()
        assert page.input_value("#vs-meter") == "7/8"
        assert page.input_value("#vs-tempo") == "108"
        assert page.input_value("#vs-words") == "nuo va lu ce"
        page.locator(".vs-tile").nth(3).click()
        assert page.input_value("#vs-changes") == "Cmaj7"
        assert page.input_value("#vs-variation") == "2"
        page.click("#vs-autochords")
        assert not page.input_value("#vs-changes")
        assert not errors
        browser.close()
