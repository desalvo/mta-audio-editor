"""Saved native audio routing can be reused by the hardware acceptance tool."""

import base64
import json
from pathlib import Path

import pytest

from app.native_device_io import Settings


STATIC = Path(__file__).resolve().parents[1] / "app/static"


@pytest.mark.parametrize("language,width", [("it", 390), ("en", 1280)])
def test_export_uses_persisted_routing_only(chromium_launch_options, language, width):
    from playwright.sync_api import sync_playwright

    original = Settings(backend="portaudio", host_api="ASIO", output_name="Unità Ä").model_dump()
    payload = {
        "settings": original,
        "host_apis": ["ASIO"],
        "asio_available": True,
        "devices": [{"host_api": "ASIO", "name": "Unità Ä", "outputs": 4, "inputs": 0}],
        "error": "Private diagnostic",
    }
    app = (STATIC / "app.js").read_text(encoding="utf-8")
    helpers = app[
        app.index("async function blobToDataUrl(") : app.index("async function saveGeneratedBlobToNativePath(")
    ]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(**chromium_launch_options)
        page = browser.new_page(viewport={"width": width, "height": 820}, accept_downloads=True)
        page.set_default_timeout(5000)
        page.set_content(f'<html lang="{language}"><body></body></html>')
        page.evaluate(
            """data => {
            window.api = async (path,options) => {
                if(path!='/api/native/audio-io') throw Error('unexpected path');
                if(!options) return structuredClone(data);
                if(options.method!=='PUT') throw Error('unexpected write');
                writes++;
                if(failSave) throw Error('save failed');
                return {settings:JSON.parse(options.body)};
            };
            window.writes=0; window.failSave=false;
            window.showUtilityModal=(_,html)=>document.body.innerHTML=html;
            window.tr=(en,it)=>document.documentElement.lang==='it'?it:en;
            window.toast=()=>{};
            window.MtaPreferences={setItem:()=>{}};
            window.currentUser={native_single_user:true};
            window.showSaveFilePicker=undefined;
        }""",
            payload,
        )
        page.add_script_tag(content=helpers)
        page.add_script_tag(path=str(STATIC / "native_audio_io.js"))
        page.evaluate("openNativeAudioIO()")
        label = "Esporta routing salvato" if language == "it" else "Export saved routing"
        button = page.get_by_role("button", name=label)
        page.locator("#ioBuffer").select_option("256")
        page.locator("#ioOutputMatrix input").first.fill("0.25")
        with page.expect_download() as downloaded:
            button.click()
        assert downloaded.value.suggested_filename == "audio-io.json"
        assert Settings.model_validate_json(downloaded.value.path().read_bytes()).model_dump() == original
        assert page.evaluate("writes") == 0
        # The production desktop uses the pywebview save dialog instead of a download.
        page.evaluate("""() => {
            window.pywebview={api:{save_generated_file:async (...args)=>{
                window.saved=args;return {ok:true,path:'audio-io.json'};
            }}};
        }""")
        for fail in (True, False):
            page.evaluate("flag=>{window.failSave=flag;window.saved=null}", fail)
            page.locator("#ioSave").click()
            button.click()
            page.wait_for_function("window.saved !== null")
            name, ext, url = page.evaluate("saved")
            assert (name, ext) == ("audio-io", "json")
            prefix, encoded = url.split(",", 1)
            assert prefix == "data:application/json;base64"
            raw = base64.b64decode(encoded, validate=True)
            expected = original if fail else dict(original, blocksize=256, output_matrix=[[0.25, 0], [0, 1]])
            assert Settings.model_validate_json(raw).model_dump() == json.loads(raw) == expected
        assert page.evaluate("writes") == 2
        browser.close()
