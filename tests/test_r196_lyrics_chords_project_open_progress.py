from pathlib import Path

JS = Path('app/static/app.js').read_text()


def test_word_level_chords_remain_visible_with_auto_syllables():
    assert "wordLevel=(byAnchor.get(`${li}:word:${wi}:x`)||[]).map(chip).join('')" in JS
    assert "chips=(si===0?wordLevel:'')+syllableChips" in JS
    assert "editorAutoSyllableParts" in JS


def test_project_open_progress_covers_real_open_stages():
    assert "function showProjectOpenProgress" in JS
    assert "project-open-progress" in JS
    assert "Caricamento progetto…" in JS
    assert "Inizializzazione tracce e metadata…" in JS
    assert "Caricamento waveform e interfaccia…" in JS
    assert "Preparazione motore audio…" in JS
    assert "Progetto pronto" in JS


def test_all_project_open_paths_use_progress():
    assert "async function openP(id)" in JS
    assert "async function openRecentNativeProject(id)" in JS
    assert "Selezione e lettura file progetto…" in JS
    recent = JS[JS.index("async function openRecentNativeProject(id)"):JS.index("async function openBoundNativeProject(")]
    archive = JS[JS.index("async function openProjectArchive()"):JS.index("async function deleteProjectFromWorkspace(")]
    native = JS[JS.index("async function openBoundNativeProject("):JS.index("function openLocalProject()")]
    web = JS[JS.index("async function openP(id)"):JS.index("function downloadProjectArchive(")]
    assert "return openBoundNativeProject(id)" in recent
    assert "return openBoundNativeProject()" in archive
    assert "showProjectOpenProgress(" in native
    assert "finishProjectOpenProgress()" in native.split("finally{", 1)[1]
    assert "showProjectOpenProgress(" in web
    success, failure = web.split("catch(e)", 1)
    assert "finishProjectOpenProgress()" in success
    assert "finishProjectOpenProgress()" in failure
