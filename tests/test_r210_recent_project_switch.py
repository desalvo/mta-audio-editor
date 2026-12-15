"""Run the real recent-project UI and leave guard with a delayed native bridge."""
from pathlib import Path
import subprocess

import pytest

JS = (Path(__file__).resolve().parents[1] / 'app/static/app.js').read_text()


def section(start, end):
    return JS[JS.index(start):JS.index(end, JS.index(start))]


SOURCE = (
    section('function hasUnsavedProjectChanges()', 'window.mtaRequestNativeClose=')
    + section('function recentProjectIds()', 'function resetProjectUiForOpen()')
    + section('async function openRecentNativeProject(', 'function openLocalProject()')
    + section('async function openProjectArchive()', 'async function deleteProjectFromWorkspace(')
)

SETUP = r"""
const assert=require('node:assert/strict');
let current={id:'old'}, projectDirty=true, projectLeavePending=null, persistedProjectSnapshot=null;
let activeStemJob=null, autosaveTimer=null, autosaveEnabled=false, autosaveBusy=false;
let projectMutationSerial=0,playCursorMs=7000,pendingExportConfig={};
const releaseProjectPreviewCache=()=>{};
let nativeRecentWrite=Promise.resolve(), nativeProjectOpening=false, nativeRecentProjects=['old'];
let currentUser={native_single_user:true}, selectedTrackId=null, answer='save', events=[];
const noop=()=>{}, tr=(en,it)=>en;
const askProjectSave=async()=>{events.push('prompt');return answer};
const save=async()=>{events.push('save');if(answer==='error')throw Error('disk full');projectDirty=false};
const stopPlayback=()=>events.push('stop'), toast=noop;
const showProjectOpenProgress=noop,finishProjectOpenProgress=()=>events.push('finish');
const resetProjectUiForOpen=noop, resetSessionHistory=noop, render=()=>events.push('render');
const offerFlacMigrationOnOpen=noop,refresh=noop,schedulePlaybackPrewarm=noop,focusProjectWorkspace=noop;
const open=async id=>{events.push('read');return {ok:true,project:{id,tracks:[{id:'one'}]}}};
const bridge={open_recent_project:open,open_project:()=>open('archive')};
const waitForNativeApi=async()=>bridge;
"""


def run(body):
    script = SETUP + SOURCE + '\n(async()=>{' + body + '})().catch(e=>{console.error(e);process.exitCode=1})'
    subprocess.run(['node'], input=script, text=True, timeout=15, check=True)


@pytest.mark.parametrize('action', ["openRecentNativeProject('new')", 'openProjectArchive()'])
@pytest.mark.parametrize('choice', ['save', 'discard', 'cancel', 'error', 'auto'])
def test_change_project_only_after_leave_approval(action, choice):
    run(f"answer='{choice}';autosaveEnabled=answer==='auto';const opened=await {action};" + """
    const expected=answer==='auto'?[]:['prompt'];
    if(['save','error','auto'].includes(answer))expected.push('save');
    if(['error','cancel'].includes(answer)){
        assert.equal(opened,false);assert.equal(current.id,'old');assert.equal(projectDirty,true);assert.equal(playCursorMs,7000);
    }else{
        assert.equal(opened,true);assert.notEqual(current.id,'old');assert.equal(selectedTrackId,'one');assert.equal(playCursorMs,0);assert.equal(pendingExportConfig,null);
        expected.push('read','stop','render','finish');
    }
    assert.deepEqual(events,expected);assert.equal(nativeProjectOpening,false);
    """)


def test_separation_double_click_and_stale_response():
    run("""
    activeStemJob={};assert.equal(await openRecentNativeProject('new'),false);
    assert.deepEqual(events,[]);activeStemJob=null;projectDirty=false;
    let release;bridge.open_recent_project=id=>new Promise(resolve=>{release=()=>resolve({ok:true,project:{id}})});
    const first=openRecentNativeProject('new');
    assert.equal(await openProjectArchive(),false);
    await new Promise(resolve=>setImmediate(resolve));
    current={id:'different'};release();assert.equal(await first,false);
    assert.equal(current.id,'different');assert.deepEqual(events,['finish']);
    """)


def test_bridge_error_leaves_current_project_playing_and_retry_works():
    run("""
    projectDirty=false;
    bridge.open_recent_project=async()=>{throw Error('unavailable')};
    assert.equal(await openRecentNativeProject('x'),false);
    assert.equal(current.id,'old');assert.deepEqual(events,['finish']);
    bridge.open_recent_project=open;
    assert.equal(await openRecentNativeProject('x'),true);assert.equal(current.id,'x');
    """)


def test_late_write_cannot_revert_or_drop_newer_recent_entries():
    run("""
    let release;
    bridge.set_recent_projects=async ids=>{
        events.push(ids);
        if(events.length===1)await new Promise(resolve=>{release=resolve});
        return {recent_projects:ids};
    };
    rememberRecentProject('x');
    await new Promise(resolve=>setImmediate(resolve));
    rememberRecentProject('y');rememberRecentProject('z');
    release();await nativeRecentWrite;
    assert.deepEqual(events,[['x','old'],['z','y','x','old']]);
    assert.deepEqual(nativeRecentProjects,['z','y','x','old']);
    """)


def test_edits_made_while_waiting_for_archive_survive():
    run("""
    projectDirty=false;
    bridge.open_project=async()=>{projectMutationSerial++;projectDirty=true;return open('new')};
    assert.equal(await openProjectArchive(),false);
    assert.equal(current.id,'old');assert.equal(projectDirty,true);
    assert.deepEqual(events,['read','finish']);
    """)


def test_cancelled_file_picker_does_not_stop_audio_or_replace_the_project():
    run("""
    projectDirty=false;
    bridge.open_project=async()=>({ok:false,cancelled:true});
    assert.equal(await openProjectArchive(),false);
    assert.equal(current.id,'old');assert.equal(playCursorMs,7000);
    assert.deepEqual(events,['finish']);
    """)
