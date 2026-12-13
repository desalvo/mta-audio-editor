"""Audio-level coverage of metronome creation, conversion and editing."""
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from app.audio_engine import generate_adaptive_metronome_wav, generate_metronome_wav
from app.metronome_sounds import convert_metronome_audio, metronome_clicks
from app.models import AdaptiveTempoPoint, Clip, Project, Track
from test_r210_zones_layout import editor as editor


def audio(storage, pid, track):
    return sf.read(storage.audio_path(pid, track["filename"]), dtype="int16")


def post(client, route, **kwargs):
    response = client.post(route, **kwargs)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("rate", [44100, 48000, 96000])
def test_legacy_default_and_sample_exact_conversion(tmp_path, rate):
    p = Project(id="song", title="Song", timeline_end_ms=8730, sample_rate=rate,
                bpm=127.37, base_bpm=127.37, metronome_grid_origin_ms=31, time_signature="6/8")
    a, b, c = tmp_path / "a.wav", tmp_path / "b.flac", tmp_path / "c.wav"
    generate_metronome_wav(p, a)
    before, _ = sf.read(a, dtype="int16")
    start = round(.031 * rate)
    t = np.arange(round(.045 * rate)) / rate
    original = np.sin(2 * np.pi * 1320 * t) * np.exp(-t * 55.)
    original = (original / np.max(abs(original)) * 32767).astype("int16")
    np.testing.assert_array_equal(before[start:start + len(t)], original)
    convert_metronome_audio(a, b, "cowbell", None)
    converted, _ = sf.read(b, dtype="int16")
    p.metronome_sound = "cowbell"
    generate_metronome_wav(p, c)
    np.testing.assert_array_equal(converted, sf.read(c, dtype="int16")[0])
    peaks = []
    for i in range(7):
        pos = start + round(i * (60 / p.bpm * rate))
        peaks.append(max(abs(converted[pos:pos + rate // 10])))
    assert peaks[0] == peaks[6] > peaks[3] > peaks[1] == peaks[2] == peaks[4] == peaks[5]
    convert_metronome_audio(b, c, "default", None)
    np.testing.assert_array_equal(before, sf.read(c, dtype="int16")[0])


@pytest.mark.parametrize("start", [500, 507, 544])
def test_window_inside_pulse_preserves_only_audible_part(tmp_path, start):
    from app.main import _limit_metronome_wav
    project = Project(id="song", title="Song", timeline_end_ms=2200, sample_rate=44100)
    times = [0, 500, 1000, 1500, 2000]
    source, target, expected = tmp_path / "source.wav", tmp_path / "out.wav", tmp_path / "expected.wav"
    generate_adaptive_metronome_wav(project, source, times)
    _limit_metronome_wav(source, start, 1520)
    convert_metronome_audio(source, target, "cowbell", 1520, start_ms=start)
    project.metronome_sound = "cowbell"
    generate_adaptive_metronome_wav(project, expected, times)
    _limit_metronome_wav(expected, start, 1520)
    np.testing.assert_array_equal(sf.read(target)[0], sf.read(expected)[0])
    convert_metronome_audio(target, expected, "default", 1520, start_ms=start)
    np.testing.assert_array_equal(sf.read(source)[0], sf.read(expected)[0])


def test_adjacent_marker_is_accented_and_splits_the_tail(tmp_path):
    p = Project(id="song", title="Song", timeline_end_ms=4000, sample_rate=48000, metronome_sound="cowbell")
    times = [0, 490, 1010, 1030, 1550, 2730, 3100, 3990]
    wav, other = tmp_path / "a.wav", tmp_path / "b.wav"
    generate_adaptive_metronome_wav(p, wav, times, accent_reset_ms=[1030])
    data, rate = sf.read(wav, dtype="int16")
    accent, _, beat = metronome_clicks("cowbell", rate)
    np.testing.assert_array_equal(data[1010 * 48:1030 * 48], beat[:960])
    np.testing.assert_array_equal(data[1030 * 48:1110 * 48], accent)
    convert_metronome_audio(wav, other, "default", None)
    convert_metronome_audio(other, wav, "cowbell", None)
    np.testing.assert_array_equal(sf.read(wav, dtype="int16")[0], data)


@pytest.mark.parametrize("mode", ["wav", "flac"])
def test_create_edit_zone_and_convert_preserves_project(editor, mode):
    client, storage, p = editor
    base = f"/api/projects/{p.id}"
    p.metronome_stop_ms = 5050
    p.audio_storage_mode = mode
    storage.save_project(p)
    result = post(client, base + "/metronome-insert",
                  json={"sound": "cowbell", "start_ms": 2500, "pre_roll_bars": 1})
    track = result["track"]
    assert track["metronome_sound"] == result["project"]["metronome_sound"] == "cowbell"
    before, rate = audio(storage, p.id, track)
    accent, _, beat = metronome_clicks("cowbell", rate)
    assert not before[:rate // 2].any()
    np.testing.assert_array_equal(before[rate // 2:rate // 2 + len(accent)], accent)
    np.testing.assert_array_equal(before[rate:rate + len(beat)], beat)
    result = post(client, base + "/metronome-zone-bpm?time_ms=3500&bpm=100&time_signature=3/4")
    edited, _ = audio(storage, p.id, result["track"])
    np.testing.assert_array_equal(before[:rate * 3], edited[:rate * 3])
    np.testing.assert_array_equal(edited[rate * 3:rate * 3 + len(accent)], accent)
    np.testing.assert_array_equal(edited[round(rate * 3.6):round(rate * 3.6) + len(beat)], beat)
    assert not edited[round(rate * 5.05):].any()
    project = storage.load_project(p.id)
    click = project.tracks[-1]
    click.name, click.delay_ms, click.volume_db, click.mute = "My click", -20, -8, True
    click.clips = [Clip(id="left", source_end_ms=1100), Clip(id="right", source_start_ms=1400,
                                                          source_end_ms=5555, timeline_start_ms=1600)]
    storage.save_project(project)
    route = base + f"/tracks/{click.id}/metronome-sound"
    converted = post(client, route, params={"sound": "default"})
    default, _ = audio(storage, p.id, converted["track"])
    assert not np.array_equal(default, edited)
    assert converted["track"]["waveform_revision"] != click.waveform_revision
    returned = post(client, route, params={"sound": "cowbell"})
    assert returned["track"]["filename"].endswith("." + mode)
    np.testing.assert_array_equal(audio(storage, p.id, returned["track"])[0], edited)
    after = storage.load_project(p.id)
    assert len(after.tracks) == 2 and after.tracks[0] == project.tracks[0]
    for key in ("id", "name", "delay_ms", "volume_db", "mute", "clips", "duration_ms"):
        assert getattr(after.tracks[-1], key) == getattr(click, key)
    for key in type(after).model_fields:
        if key.startswith("metronome_"):
            assert getattr(after, key) == getattr(project, key)
    new = post(client, base + "/metronome-track?mode=zones")
    assert sf.info(storage.audio_path(p.id, new["track"]["filename"])).format == mode.upper()
    assert new["track"]["metronome_sound"] == "cowbell"


def test_adaptive_conversion_uses_rendered_hits_and_keeps_shift(editor, monkeypatch):
    from app import main
    client, storage, p = editor
    base = f"/api/projects/{p.id}"
    times = [10, 620, 1250, 1830, 2550, 3160, 3660, 4070, 4600, 5050]
    p.metronome_mode = "adaptive"
    p.metronome_stop_ms = 5100
    p.adaptive_tempo_map = [AdaptiveTempoPoint(time_ms=t, bpm=100, beat_index=i) for i, t in enumerate(times)]
    p.tracks.append(Track(id="old", name="Legacy", type="click", filename="metronome-old.wav", duration_ms=6000))
    path = storage.audio_path(p.id, "metronome-old.wav")
    generate_adaptive_metronome_wav(p, path, times)
    storage.save_project(p)
    monkeypatch.setattr(main, "estimate_adaptive_tempo_map", lambda *_: pytest.fail("unexpected analysis"))
    shifted = post(client, base + "/metronome-shift?value=70")
    result = post(client, base + "/tracks/old/metronome-sound?sound=cowbell")
    data, rate = audio(storage, p.id, result["track"])
    assert result["project"]["adaptive_tempo_map"] == shifted["project"]["adaptive_tempo_map"]
    assert result["project"]["metronome_shift_ms"] == 70
    accent, _, beat = metronome_clicks("cowbell", rate)
    for i, at in enumerate(times[:-1]):
        start = round((at + 70) * rate / 1000)
        np.testing.assert_array_equal(data[start:start + len(beat)], accent if i % 4 == 0 else beat)
    assert not data[round(rate * 5.1):].any()
    shifted_again = post(client, base + "/metronome-shift?value=90")
    data, _ = audio(storage, p.id, shifted_again["track"])
    np.testing.assert_array_equal(data[rate // 10:rate // 10 + len(accent)], accent)


def test_imported_stereo_click_with_real_accents_retains_source(editor):
    client, storage, p = editor
    rate = 44100
    data = np.zeros((rate * 6, 2))
    hits = [2000, 22750, 44100, 62600, 83200, 104500, 125000, 144980]
    for i, at in enumerate(hits):
        data[at:at + 300, :] = .85 if i % 4 == 0 else .42
    src = storage.audio_path(p.id, "import.wav")
    sf.write(src, data, rate, subtype="PCM_24")
    p.tracks.append(Track(id="click", name="Import", type="click", filename="import.wav", channels=2, duration_ms=6000))
    storage.save_project(p)
    route = f"/api/projects/{p.id}/tracks/click/metronome-sound"
    for sound in ("cowbell", "default"):
        result = post(client, route, params={"sound": sound})
        data, _ = audio(storage, p.id, result["track"])
        accent, _, beat = metronome_clicks(sound, rate)
        assert data.ndim == 1
        assert result["track"]["channels"] == 1 and result["track"]["channel_layout"] == "mono"
        clip = next(c for c in result["project"]["clip_library"] if c["id"] == result["track"]["source_clip_id"])
        assert clip["channels"] == 1 and clip["channel_layout"] == "mono"
        for i, at in enumerate(hits):
            np.testing.assert_array_equal(data[at:at + len(beat)], accent if i % 4 == 0 else beat)
    assert src.exists() and sf.info(src).channels == 2
    assert any(c.filename == src.name for c in storage.load_project(p.id).clip_library)


def test_validation_and_failed_conversion_leave_source_untouched(editor, monkeypatch):
    from app import main
    client, storage, p = editor
    base = f"/api/projects/{p.id}"
    assert client.post(base + "/metronome-insert", json={"sound": [], "pre_roll_bars": 4}).status_code == 400
    assert client.post(base + "/metronome-track?sound=unknown").status_code == 400
    assert client.post(base + "/tracks/music/metronome-sound?sound=cowbell").status_code == 400
    assert client.post(base + "/tracks/unknown/metronome-sound?sound=cowbell").status_code == 404
    assert len(storage.load_project(p.id).tracks) == 1
    track = post(client, base + "/metronome-track?sound=cowbell")["track"]
    path = storage.audio_path(p.id, track["filename"])
    old = path.read_bytes()
    files = set(path.parent.iterdir())
    route = base + f"/tracks/{track['id']}/metronome-sound"
    assert post(client, route + "?sound=cowbell")["track"]["filename"] == track["filename"]
    def fail(_):
        raise OSError("disk full")
    monkeypatch.setattr(main, "save_project", fail)
    with pytest.raises(OSError, match="disk full"):
        client.post(route + "?sound=default")
    assert path.read_bytes() == old
    assert set(path.parent.iterdir()) == files
    assert storage.load_project(p.id).metronome_sound == "cowbell"


def test_declines_continuous_audio_without_overwriting(editor):
    client, storage, p = editor
    path = storage.audio_path(p.id, "music.wav")
    sf.write(path, np.full(44100 * 6, .35), 44100)
    p.tracks[0].type = "click"
    storage.save_project(p)
    before = path.read_bytes()
    response = client.post(f"/api/projects/{p.id}/tracks/music/metronome-sound?sound=cowbell")
    assert response.status_code == 409
    assert path.read_bytes() == before and list(path.parent.iterdir()) == [path]
    assert storage.load_project(p.id).tracks[0].metronome_sound is None


def test_marker_move_keeps_cowbell_and_shared_source_is_not_overwritten(editor):
    client, storage, p = editor
    base = f"/api/projects/{p.id}"
    result = post(client, base + "/metronome-track?mode=zones&sound=cowbell")
    project = result["project"]
    project["markers"][0]["time_ms"] = 3090
    saved = client.put(base, json=project)
    assert saved.status_code == 200
    updated = storage.load_project(p.id)
    track = updated.tracks[-1]
    src = storage.audio_path(p.id, track.filename)
    data, rate = sf.read(src, dtype="int16")
    accent = metronome_clicks("cowbell", rate)[0]
    start = round(rate * 3.09)
    np.testing.assert_array_equal(data[start:start + len(accent)], accent)
    original = src.read_bytes()
    updated.tracks.append(track.model_copy(deep=True, update={"id": "copy", "type": "other", "name": "Copy"}))
    storage.save_project(updated)
    response = post(client, base + f"/tracks/{track.id}/metronome-sound?sound=default")
    assert src.read_bytes() == original
    assert response["project"]["tracks"][-1]["filename"] == track.filename
    assert response["track"]["filename"] != track.filename


@pytest.mark.parametrize("fmt", ["wav", "flac", "mp3"])
@pytest.mark.parametrize("sound", ["default", "cowbell"])
def test_single_track_export_is_mono(tmp_path, fmt, sound):
    from app.audio_engine import render_track_export
    p = Project(id="p", title="Song", timeline_end_ms=2200, metronome_sound=sound)
    src, out = tmp_path / "click.wav", tmp_path / ("export." + fmt)
    generate_metronome_wav(p, src)
    click = Track(id="c", name="Click", type="click", filename=src.name, channels=1,
                  duration_ms=2200, pan=.7, clips=[Clip(id="c", source_end_ms=2200)])
    render_track_export(click, src, out, fmt=fmt, project=p)
    assert sf.info(out).channels == 1
    assert np.max(abs(sf.read(out)[0])) > .3


def test_browser_sound_selector_and_conversions():
    api = pytest.importorskip("playwright.sync_api")
    src = Path("app/static/app.js").read_text()
    functions = src[src.index("function isAudioMetronome("):src.index("async function persistMetronomeSettings(")]
    with api.sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(headless=True, args=["--no-sandbox"])
        except api.Error as exc:
            pytest.skip(str(exc)[:160])
        page = browser.new_page(viewport={"width": 420, "height": 720})
        page.set_default_timeout(4000)
        page.set_content('<main id="dialog"></main><div id="menu"></div>')
        page.add_script_tag(content="""
        const currentProject={id:'p',tracks:[]},calls=[];
        let current=currentProject,metronomeCreatePending=false,selectedTrackId;
        const tr=(en,it)=>it, $=q=>document.querySelector(q), trackById=id=>current.tracks.find(t=>t.id===id);
        const showUtilityModal=(title,html)=>$('#dialog').innerHTML=html;
        const metronomeGridFields=()=>'<input id="insertGridBpm" value="120"><input id="insertGridSignature" value="4/4">';
        function noop(){}
        const stopPlayback=noop,showMediaProgress=noop,markDirty=noop,render=noop,syncNativeProjectFile=noop,
          invalidateTrackAudioCache=noop,clearPlaybackWarmCache=noop,closeTrackContextMenu=noop,timingAudioChanged=noop,
          closeUtilityModal=noop,toast=noop;
        async function metronomeProjectRequest(url,opts){
          const sound=opts.body?JSON.parse(opts.body).sound:new URL(url,'https://editor.invalid').searchParams.get('sound');
          calls.push([url,sound]);const track={id:'m',type:'click',kind:'audio',metronome_sound:sound};
          current.tracks=[track];return {project:current,track};
        }
        """ + functions)
        page.evaluate("openMetronomeSettings()")
        assert page.locator("#metronomeSound").input_value() == "default"
        assert not page.get_by_text("Cambia solo sonorità").count()
        page.select_option("#metronomeSound", "cowbell")
        page.click(".metronome-generate-button")
        page.evaluate("openMetronomeSettings()")
        assert page.locator("#metronomeSound").input_value() == "cowbell"
        page.select_option("#metronomeSound", "default")
        page.get_by_text("Cambia solo sonorità").click()
        page.evaluate("document.getElementById('menu').innerHTML=metronomeSoundMenu(current.tracks[0])")
        page.get_by_text("Converti metronomo in Cowbell").click()
        assert page.evaluate("calls") == [
            ["/api/projects/p/metronome-insert", "cowbell"],
            ["/api/projects/p/tracks/m/metronome-sound?sound=default", "default"],
            ["/api/projects/p/tracks/m/metronome-sound?sound=cowbell", "cowbell"]]
        assert page.evaluate("metronomeSoundMenu({kind:'midi',type:'click'})") == ""
        assert page.evaluate("metronomeSoundMenu({kind:'audio',type:'drums'})") == ""
        browser.close()
