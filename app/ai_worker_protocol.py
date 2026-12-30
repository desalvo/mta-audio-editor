"""External AI worker contract. No model weights or inference is bundled.

A trusted administrator installs/configures a worker executable; no user-provided
commands, shell invocation, URLs, or arbitrary output paths are accepted.
"""
from __future__ import annotations
from contextlib import contextmanager
import logging
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave
import stat
import shutil
import re
import time
import signal

MAX_REQUEST_BYTES = 256_000
MAX_WAV_BYTES = 1024 * 1024 * 1024

class WorkerUnavailable(RuntimeError):
    pass


def configured_worker() -> Path | None:
    """An explicit opt-in. Do not infer readiness from a model catalog entry."""
    if os.getenv('MTA_AI_WORKER_ENABLED', '').lower() != 'true':
        return None
    value = os.getenv('MTA_AI_WORKER_EXECUTABLE', '')
    if not value or not Path(value).is_absolute():
        return None
    path = Path(value)
    internal_ace = path == Path(__file__).with_name('ace_step_http_worker.py').resolve()
    if path.is_symlink() or not path.is_file() or (not internal_ace and not os.access(path, os.X_OK)):
        return None
    from .ai_adapter_identity import supported_worker
    return path if supported_worker('ace-step', path) else None


def worker_command(worker: Path) -> list[str]:
    """Only the bundled ACE adapter may use its managed native Python runtime."""
    from .rc_profile import reject_unreviewed_weights
    reject_unreviewed_weights()
    if worker.suffix != '.py':
        return [str(worker)]
    python = sys.executable
    if os.getenv('MTA_NATIVE_SINGLE_USER', '').lower() in ('1','true','yes','on'):
        from .ace_step_desktop_manager import adapter_python
        managed = adapter_python(worker)
        if managed is not None:
            python = str(managed)
        elif getattr(sys, 'frozen', False):
            raise WorkerUnavailable('Native Python worker runtime is not installed')
    return [python, '-I', str(worker)]


def _snapshot_preview_wav(path: Path) -> tuple[bytes, dict]:
    """Validate and return the same bounded, regular-file inode snapshot.

    Never validate a pathname and reopen it later for publication: a worker or
    concurrent filesystem actor could replace the file between those steps.
    """
    flags = os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0)
    try:
        fd = os.open(path, flags)
    except OSError as exc:
        raise ValueError('worker preview cannot be opened safely') from exc
    with os.fdopen(fd, 'rb') as stream:
        before = os.fstat(stream.fileno())
        if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1
                or not 44 <= before.st_size <= MAX_WAV_BYTES):
            raise ValueError('worker preview is not a private regular WAV within limits')
        payload = stream.read(before.st_size + 1)
        after = os.fstat(stream.fileno())
        if (len(payload) != before.st_size or after.st_size != before.st_size
                or after.st_mtime_ns != before.st_mtime_ns
                or after.st_ctime_ns != before.st_ctime_ns):
            raise ValueError('worker preview changed while reading')
    try:
        import io
        with wave.open(io.BytesIO(payload), 'rb') as wav:
            channels, rate, frames = wav.getnchannels(), wav.getframerate(), wav.getnframes()
            width = wav.getsampwidth()
            if channels not in (1, 2) or rate not in (44100, 48000, 96000):
                raise ValueError('unsupported AI preview audio format')
            if width not in (2, 3, 4) or frames == 0 or frames > rate * 60 * 30:
                raise ValueError('invalid AI preview duration or bit depth')
            if len(wav.readframes(frames)) != frames * channels * width:
                raise ValueError('truncated AI preview WAV')
            if wav.getcomptype() != 'NONE':
                raise ValueError('compressed AI preview WAV is unsupported')
    except (EOFError, wave.Error) as exc:
        raise ValueError('invalid AI preview WAV') from exc
    return payload, {'channels': channels, 'sample_rate': rate, 'frames': frames, 'bytes': len(payload)}


def verify_preview_wav(path: Path) -> dict:
    return _snapshot_preview_wav(path)[1]


def _run_supervised_legacy_worker(command: list[str], directory: Path, timeout_seconds: int,
                                  cancel_event=None, *, env=None) -> None:
    """Supervise a legacy worker and reap its process group on every exit path.

    The legacy protocol does not provide trusted CPU/GPU usage and must not be
    promoted to a billable, metered inference execution merely by this runner.
    """
    from .ai_execution_policy import isolated_env
    env=isolated_env(env)
    if sys.platform == 'linux':
        from .ai_process_guard import run
        try:
            result = run(command, cwd=directory, timeout_seconds=timeout_seconds,
                         cancel_check=cancel_event.is_set if cancel_event is not None else None, env=env)
        except RuntimeError as exc:
            raise WorkerUnavailable(str(exc)) from exc
        if result.exit_code:
            raise WorkerUnavailable('AI worker exited unsuccessfully or timed out')
        return
    if cancel_event is not None and cancel_event.is_set():
        raise WorkerUnavailable('AI worker cancelled')
    try:
        process = subprocess.Popen(command, shell=False, cwd=str(directory),
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                   start_new_session=(os.name == 'posix'), env=env)
    except OSError as exc:
        raise WorkerUnavailable('AI worker could not start') from exc
    deadline = time.monotonic() + timeout_seconds
    try:
        while process.poll() is None:
            if cancel_event is not None and cancel_event.is_set():
                raise WorkerUnavailable('AI worker cancelled')
            if time.monotonic() >= deadline:
                raise WorkerUnavailable('AI worker timed out')
            duration = min(0.1, max(0, deadline - time.monotonic()))
            if cancel_event is not None:
                cancel_event.wait(duration)
            else:
                time.sleep(duration)
        if cancel_event is not None and cancel_event.is_set():
            raise WorkerUnavailable('AI worker cancelled')
        if process.returncode:
            raise WorkerUnavailable('AI worker exited unsuccessfully')
    finally:
        # A worker may have spawned long-lived children even after its parent
        # exited. Terminate the whole isolated session, not just the leader.
        if os.name == 'posix':
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        elif process.poll() is None:
            process.kill()
        if process.poll() is None:
            process.wait()


def run_external_worker(plan: dict, *, timeout_seconds: int = 1200,
                        cancel_event=None) -> tuple[bytes, dict]:
    """Invoke an installed worker with cancellable JSON input and WAV output.

    This non-realtime legacy entrypoint is not automatically a metered AI job.
    """
    from .native_ai_routing import require_native
    require_native()
    from .model_license_policy import evaluate
    decision = evaluate('ace-step', plan)
    worker = configured_worker()
    if worker is None:
        raise WorkerUnavailable('No trusted AI inference executable is configured')
    raw = json.dumps(plan, ensure_ascii=False, allow_nan=False).encode('utf-8')
    if len(raw) > MAX_REQUEST_BYTES:
        raise ValueError('AI request exceeds size limit')
    if not 1 <= timeout_seconds <= 3600:
        raise ValueError('invalid worker timeout')
    with tempfile.TemporaryDirectory(prefix='mta-ai-') as folder:
        directory = Path(folder)
        request = directory / 'request.json'
        output = directory / 'preview.wav'
        request.write_bytes(raw)
        request.chmod(0o600)
        command = worker_command(worker) + ['--request', str(request), '--output', str(output)]
        from .ai_execution_policy import admitted_env
        _run_supervised_legacy_worker(command, directory, timeout_seconds, cancel_event,
                                     env={**os.environ, **admitted_env('ace-step', decision)})
        if cancel_event is not None and cancel_event.is_set():
            raise WorkerUnavailable('AI worker cancelled')
        audio, info = _snapshot_preview_wav(output)
        return audio, info



_SAFE_AUDIO_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$")
from .ai_payload_limits import MAX_SOURCE_BYTES
MAX_SOURCE_DURATION_SECONDS = 1800


def _trim_wav_for_ai(path: Path, start_ms: int, end_ms: int) -> None:
    """Replace a rendered, private PCM WAV with exactly the requested sample range.

    Reject out-of-bounds intervals rather than silently supplying the full track.
    The caller must invoke this before marking the input read-only.
    """
    import wave
    if not (isinstance(start_ms, int) and isinstance(end_ms, int) and
            0 <= start_ms < end_ms <= 86_400_000):
        raise ValueError('Invalid AI selection interval')
    temp = path.with_name(path.name + '.selection')
    try:
        with wave.open(str(path), 'rb') as src:
            rate, frames = src.getframerate(), src.getnframes()
            first = start_ms * rate // 1000
            last = end_ms * rate // 1000
            if first >= frames or last > frames or last <= first:
                raise ValueError('AI selection exceeds rendered audio duration')
            src.setpos(first)
            data = src.readframes(last - first)
            if len(data) != (last - first) * src.getnchannels() * src.getsampwidth():
                raise ValueError('Incomplete AI selection audio')
            with wave.open(str(temp), 'wb') as dst:
                dst.setparams(src.getparams())
                dst.writeframes(data)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


@contextmanager
def _ace_remote_cleanup(plan, progress_path):
    """The ACE daemon lives outside the killed adapter's process/cgroup tree."""
    try:
        yield
    except BaseException:
        if plan.get('model_id') == 'ace-step-1.5':
            try:
                path = progress_path()
                if path is not None and Path(path).stat().st_size <= 8192:
                    payload = json.loads(Path(path).read_text())
                    from .ace_step_http_worker import _control_task, endpoint_base
                    confirmed = _control_task(endpoint_base(), payload.get('_ace_task_id'), cancel=True)
                    logging.getLogger(__name__).info('ACE task cancellation delivery: %s',
                        'requested' if confirmed else 'unsupported')
            except (OSError, ValueError, RuntimeError, TypeError):
                logging.getLogger(__name__).warning('ACE task cancellation delivery unavailable')
        raise


def run_worker_with_project_audio(plan: dict, project, resolve_audio, *, timeout_seconds: int | None = None, progress_file=None, cancel_event=None):
    """Run a trusted worker with copied project WAV inputs, not host file paths.

    Source files are discovered from the authenticated project object. The resolver
    must be the server's project-local audio_path, never an HTTP-supplied pathname.
    Worker receives workspace-relative source filenames in request['source_audio'].
    Current protocol supports WAV only; other codecs require a trusted converter.
    """
    from .native_ai_routing import require_native
    require_native()
    from .model_license_policy import evaluate
    decision = evaluate('ace-step', plan)
    worker = configured_worker()
    if worker is None:
        raise WorkerUnavailable('No trusted AI inference executable is configured')
    from .ai_execution_limits import inference_timeout
    timeout_seconds = inference_timeout(plan, timeout_seconds)
    if cancel_event is not None and cancel_event.is_set():
        raise WorkerUnavailable('AI worker cancelled')
    from .audio_engine import render_mix, render_track
    source_mode = plan.get('input_source', 'legacy_tracks')
    if source_mode not in ('master', 'track', 'legacy_tracks'):
        raise ValueError('invalid audio input source')
    input_id = plan.get('input_track_id')
    if source_mode == 'track' and not input_id:
        raise ValueError('input track required')
    if source_mode == 'master' and input_id is not None:
        raise ValueError('master input cannot select a track')
    selection = None
    if plan.get('scope') == 'range':
        start_ms, end_ms = plan.get('start_ms'), plan.get('end_ms')
        if type(start_ms) is not int or type(end_ms) is not int or start_ms >= end_ms:
            raise ValueError('Invalid AI selection interval')
        selection = (start_ms, end_ms)
    selected = ({input_id} if source_mode == 'track' else
                set(plan.get('track_ids') or []) if plan.get('scope') == 'tracks' else None)
    tracks = [t for t in project.tracks if selected is None or t.id in selected]
    if not tracks:
        raise ValueError('No source tracks selected')
    if len(tracks) > 64:
        raise ValueError('Too many input audio tracks')
    with tempfile.TemporaryDirectory(prefix='mta-ai-') as folder, _ace_remote_cleanup(plan, lambda: progress_file):
        directory = Path(folder)
        if progress_file is None:
            progress_file = directory / 'progress.json'
        inputs = directory / 'inputs'
        inputs.mkdir(mode=0o700)
        sources = []
        total = 0
        if cancel_event is not None and cancel_event.is_set():
            raise WorkerUnavailable('AI worker cancelled')
        if source_mode == 'master':
            # Share the exact export mixer: track/master inserts, mute/solo, pan and faders.
            # Never reuse preview-mix, which intentionally neutralizes the master fader.
            master = inputs / 'master.wav'
            render_mix(project, resolve_audio, master, fmt='wav', wav_bit_depth=24)
            if selection is not None:
                _trim_wav_for_ai(master, *selection)
            info = verify_preview_wav(master)
            if info['bytes'] > MAX_SOURCE_BYTES:
                raise ValueError('AI master audio exceeds size limit')
            master.chmod(0o400)
            sources.append({'track_id': None, 'kind': 'master', 'filename': 'inputs/master.wav',
                            'channels': info['channels'], 'sample_rate': info['sample_rate'], 'frames': info['frames'],
                            'rendered_with': 'project_master_mix'})
        for index, track in enumerate(tracks if source_mode in ('track', 'legacy_tracks') else []):
            if cancel_event is not None and cancel_event.is_set():
                raise WorkerUnavailable('AI worker cancelled')
            filename = track.filename
            if not _SAFE_AUDIO_NAME.fullmatch(filename) or not filename.lower().endswith('.wav'):
                raise ValueError('AI worker currently requires WAV source tracks')
            source = Path(resolve_audio(project.id, filename))
            if cancel_event is not None and cancel_event.is_set():
                raise WorkerUnavailable('AI worker cancelled')
            if source.is_symlink() or not source.is_file():
                raise ValueError('AI input track is missing or symbolic link')
            # Render track inserts before presenting it to the model; the input
            # is isolated from other tracks, ignoring their mute/solo status.
            target = inputs / f'{index:03d}.wav'
            if source_mode == 'legacy_tracks':
                shutil.copyfile(source, target)
            else:
                render_track(track, source, target, apply_inserts=True)
            if selection is not None:
                _trim_wav_for_ai(target, *selection)
            info = verify_preview_wav(target)
            total += info['bytes']
            if total > MAX_SOURCE_BYTES:
                raise ValueError('AI project audio exceeds size limit')
            target.chmod(0o400)
            sources.append({'track_id': track.id, 'filename': 'inputs/' + target.name,
                            'channels': info['channels'], 'sample_rate': info['sample_rate'],
                            'frames': info['frames'], 'kind': 'track', 'rendered_with': 'track_inserts'})
        if cancel_event is not None and cancel_event.is_set():
            raise WorkerUnavailable('AI worker cancelled')
        # A plan must never be allowed to spoof the server-created source manifest.
        if any(item['frames'] > item['sample_rate'] * MAX_SOURCE_DURATION_SECONDS for item in sources):
            raise ValueError('AI source audio is too long')
        request_data = dict(plan)
        request_data['source_audio'] = sources
        raw = json.dumps(request_data, ensure_ascii=False, allow_nan=False).encode('utf-8')
        if len(raw) > MAX_REQUEST_BYTES:
            raise ValueError('AI request exceeds size limit')
        request = directory / 'request.json'
        output = directory / 'preview.wav'
        request.write_bytes(raw)
        request.chmod(0o600)
        command = worker_command(worker) + ['--request', str(request), '--output', str(output)]
        from .ai_execution_policy import admitted_env,isolated_env
        # ACE publishes its own CPU/GPU telemetry and private daemon task ID.
        # Another writer could replace that ID before the cancellation path reads it.
        environment = isolated_env({**os.environ, **admitted_env('ace-step', decision),
                       'MTA_AI_SUPERVISOR_CPU_PROGRESS':'0',
                       **({'MTA_AI_PROGRESS_FILE': str(progress_file)} if progress_file else {})})
        # The trusted local process is reaped with wait4, so billed CPU time
        # is observed rather than inferred from elapsed wall time. A worker
        # spawning descendants cannot be billed as fully metered by wait4.
        import time
        metered_usage = None
        metered_source = None
        if sys.platform == 'linux' and os.getenv('MTA_AI_CGROUP_PARENT'):
            # cgroup v2 charges the entire worker tree, including subprocesses.
            # Fail closed when delegation or metering is unavailable: falling
            # back to wait4 would undercount a multiprocessing worker.
            from .ai_cgroup_metering import run_cgroup_process
            try:
                measurement = run_cgroup_process(
                    command, cwd=str(directory), timeout_seconds=timeout_seconds,
                    cancel_event=cancel_event, env=environment,
                )
            except (RuntimeError, TimeoutError, OSError) as exc:
                raise WorkerUnavailable(str(exc)) from exc
            metered_usage = dict(measurement.usage)
            metered_source = "cgroup"
            result = measurement
        elif os.name == 'posix' and hasattr(os, 'wait4'):
            # Use the same bounded supervisor as registered jobs. The former
            # SIGTERM + blocking wait4 could hang forever on a worker ignoring
            # SIGTERM, preventing cancellation and leaving the queue occupied.
            from .ai_metering_agent import run_supervised_process
            try:
                result = run_supervised_process(command, cwd=str(directory), timeout_seconds=timeout_seconds,
                    cancel_check=cancel_event.is_set if cancel_event is not None else None, env=environment)
            except RuntimeError as exc:
                raise WorkerUnavailable(str(exc)) from exc
            if result.exit_code:
                raise WorkerUnavailable('AI worker failed or timed out')
            if result.isolated and sys.platform == 'linux':
                metered_usage = dict(result.usage)
                metered_source = 'worker'
        elif cancel_event is None:
            try:
                result = subprocess.run(command, shell=False, cwd=str(directory), capture_output=True,
                                        timeout=timeout_seconds, check=False, env=environment)
            except subprocess.TimeoutExpired as exc:
                raise WorkerUnavailable('AI worker timed out') from exc
        else:
            with subprocess.Popen(command, shell=False, cwd=str(directory), stdout=subprocess.DEVNULL,
                                  stderr=subprocess.DEVNULL, env=environment, start_new_session=True) as proc:
                deadline = time.monotonic() + timeout_seconds
                while proc.poll() is None:
                    if cancel_event.is_set() or time.monotonic() >= deadline:
                        timed_out = not cancel_event.is_set()
                        proc.terminate()
                        try:
                            proc.wait(timeout=5)
                        except subprocess.TimeoutExpired:
                            proc.kill()
                            proc.wait()
                        raise WorkerUnavailable('AI worker timed out' if timed_out else 'AI worker cancelled')
                    cancel_event.wait(0.2)
                result = proc
        if cancel_event is not None and cancel_event.is_set():
            raise WorkerUnavailable('AI worker cancelled')
        if getattr(result, 'returncode', getattr(result, 'exit_code', 1)):
            raise WorkerUnavailable('AI worker exited unsuccessfully')
        audio, meta = _snapshot_preview_wav(output)
        # A worker output must be derived from a plausible source duration.
        # Allow up to 4x for intentional tempo/style variations, but reject
        # obviously unbounded/incorrect results before exposing them to users.
        max_duration = max(item['frames'] / item['sample_rate'] for item in sources)
        if meta['frames'] / meta['sample_rate'] > max(15.0, max_duration * 4.0):
            raise ValueError('AI preview duration exceeds source limit')
        if metered_usage is not None:
            meta['_trusted_worker_usage'] = metered_usage
            meta['_trusted_worker_source'] = metered_source
        return audio, meta

def probe_worker(*, timeout_seconds: float = 2.0) -> dict:
    """Optional non-realtime executable handshake; never establishes inference readiness.

    Protocol: executable --capabilities must emit one small JSON document.
    Failure is fail-closed. No user-supplied commands or shell are involved.
    """
    path = configured_worker()
    result = {'probe_ok': False, 'declared_models': [], 'supports_audio_input': False}
    if path is None:
        return result
    try:
        from .ai_execution_policy import isolated_env
        completed = subprocess.run(worker_command(path) + ['--capabilities'], shell=False,
            capture_output=True, timeout=timeout_seconds, check=False,env=isolated_env())
        if completed.returncode or len(completed.stdout) > 16_384:
            return result
        payload = json.loads(completed.stdout)
        if not isinstance(payload, dict) or payload.get('protocol') != 'mta.ai.worker.v1':
            return result
        models = payload.get('models')
        if not isinstance(models, list) or len(models) > 16 or not all(
            isinstance(item, str) and item in ('ace-step-1.5', 'diffrhythm-2') for item in models
        ):
            return result
        return {'probe_ok': True, 'declared_models': models,
                'supports_audio_input': payload.get('supports_audio_input') is True}
    except (OSError, subprocess.TimeoutExpired, ValueError, TypeError):
        return result


def worker_capabilities() -> dict:
    """Status is infrastructural, not a claim that ACE-Step inference works."""
    path = configured_worker()
    probe = probe_worker()
    return {
        **probe,
        'worker_configured': path is not None,
        'inference_verified': False,
        'ace_step_ready': False,
        'remix_ready': False,
        'note': ('External worker configured; run an end-to-end audio test before enabling production.'
                 if path else 'No external worker configured.'),
    }
