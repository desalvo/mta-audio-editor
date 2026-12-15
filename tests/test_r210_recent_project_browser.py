"""Use the native archive registry after restart from the actual recent picker."""
from pathlib import Path

import pytest


def test_pick_recent_cancel_then_discard(tmp_path, monkeypatch):
    pw = pytest.importorskip("playwright.sync_api")
    from app import storage
    from native import mta_audio_editor_native as native

    monkeypatch.setattr(storage, "ROOT", tmp_path / "workspace")
    storage.ROOT.mkdir()
    monkeypatch.setattr(native, "_data_root", lambda: tmp_path / "native")
    project = storage.create_project("Caffè & jazz", target="DAW")
    first = native.NativeApi()
    archive = tmp_path / "L'estate & jazz.maeprojz"
    assert first.bind_project_path(project.id, str(archive))["ok"]
    first.set_recent_projects([project.id])
    restarted = native.NativeApi()
    js = Path("app/static/app.js").read_text()

    def section(start, end):
        return js[js.index(start):js.index(end, js.index(start))]

    with pw.sync_playwright() as runtime:
        try:
            browser = runtime.chromium.launch(headless=True)
        except pw.Error as exc:
            pytest.skip(str(exc)[:160])
        page = browser.new_page()
        page.set_default_timeout(5000)
        page.expose_function("recent", restarted.list_recent_projects)
        page.expose_function("loadRecent", restarted.open_recent_project)
        page.expose_function("storeRecent", restarted.set_recent_projects)
        page.set_content('<div id="utilityBackdrop" class="utility-backdrop hidden">'
                         '<div class="utility-modal"><h2 id="utilityTitle"></h2>'
                         '<div id="utilityBody"></div></div></div>')
        page.add_style_tag(path="app/static/app.css")
        page.add_script_tag(content="""
        const $=q=>document.querySelector(q),tr=(en,it)=>it,trDynamic=x=>x;
        const currentUser={native_single_user:true},noop=()=>{};
        const resetUtilityModalGeometry=noop,applyInterfaceLanguage=noop,toast=noop,setMobileBusy=noop;
        const resetProjectUiForOpen=noop,resetSessionHistory=noop,render=noop,offerFlacMigrationOnOpen=noop;
        const schedulePlaybackPrewarm=noop,focusProjectWorkspace=noop,refresh=noop;
        let projectMutationSerial=0,playCursorMs=7000,pendingExportConfig={};
        const releaseProjectPreviewCache=()=>{};
        let nativeRecentWrite=Promise.resolve(),nativeRecentProjects=[],nativeProjectOpening=false;
        let projectLeavePending=null,current={id:'old'},autosaveBusy=false,autosaveEnabled=false;
        let activeStemJob=null,projectDirty=true,selectedTrackId=null,autosaveTimer=null,stops=0;
        const stopPlayback=()=>stops++;
        const waitForNativeApi=async()=>({list_recent_projects:recent,open_recent_project:loadRecent,
          set_recent_projects:storeRecent});
        """ + section('function esc(', 'function toast(')
            + section('function askProjectSave()', 'window.mtaRequestNativeClose=')
            + section('function recentProjectIds()', 'function resetProjectUiForOpen()')
            + section('function showProjectOpenProgress(', 'function openLocalProject()')
            + section('function showUtilityModal(', 'function closeUtilityModal('))
        page.evaluate("openRecentProjects()")
        row = page.locator(".project-picker-row")
        assert "L'estate & jazz" in row.inner_text()
        row.click()
        page.get_by_role("button", name="Annulla", exact=True).and_(
            page.locator(".mta-project-leave button")).click()
        assert page.evaluate("[current.id,stops,nativeProjectOpening]") == ["old", 0, False]
        row.click()
        page.get_by_role("button", name="Scarta modifiche").click()
        page.wait_for_function("!nativeProjectOpening")
        assert page.evaluate("[current.id,current.title,stops]") == [project.id, project.title, 1]
        assert page.locator("#utilityBackdrop").is_hidden()
        page.evaluate("nativeRecentWrite")
        browser.close()
    assert native.NativeApi().get_native_settings()["recent_projects"] == [project.id]
