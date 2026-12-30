"""Process-isolated CPU metering for trusted AI subprocess workers.

Uses wait4 for the exact child PID. Deliberately leaves GPU consumption unset:
process-level GPU telemetry requires a GPU-specific trusted sensor and workload
isolation. Shared host GPU utilisation is NOT attributable to a user.
"""
from __future__ import annotations

from .service_admission import admitted
from .ai_worker_protocol import WorkerUnavailable

import os
import signal
import subprocess
import sys
import time
from pathlib import Path
from dataclasses import dataclass
from typing import Callable


def _worker_has_resource_limits(user_id):
    """Retry only a fresh, read-only policy lookup after transient DB contention.

    Never substitute cached policy, retry a financial write or treat unavailable
    barrier evidence as no limits. Exhaustion reaches the guardian's existing
    cancellation path with the original error.
    """
    import sqlite3
    from .resource_accounts import has_limits
    from .sqlite_availability import BarrierUnavailable, is_busy
    for attempt in range(4):
        try:
            return has_limits(user_id)
        except (BarrierUnavailable, sqlite3.OperationalError) as exc:
            retryable = exc.retryable if isinstance(exc, BarrierUnavailable) else is_busy(exc)
            if not retryable or attempt == 3:
                raise
            time.sleep(.05)


@dataclass(frozen=True)
class Measurement:
    exit_code: int
    elapsed_seconds: float
    usage: dict[str, float]
    source: str
    isolated: bool = True
    gpu_diagnostics: dict[str, float] | None = None
    pid: int | None = None
    tree_complete: bool = False


class WorkerInterrupted(RuntimeError):
    """Cancellation retains the direct child's actual, reaped measurement."""

    def __init__(self, measurement):
        super().__init__('AI worker cancelled during execution; result discarded')
        self.measurement = measurement


class WorkerUncertain(RuntimeError):
    """Unknown worker tree/evidence retains its original ledger and claim."""

    def __init__(self, message, *, job_id=None):
        super().__init__(message)
        self.job_id = job_id


class WorkerProcessFailed(RuntimeError):
    """Supervisor-observed worker exit with a restricted public diagnostic."""


class WorkerNotStarted(WorkerUnavailable):
    """The supervisor proves that no worker process was launched."""

    def __init__(self, message, *, cancelled=False):
        super().__init__(message)
        self.cancelled = cancelled


def require_dispatch_identity(user_id, token_id=None):
    """Recheck original scheduler, active account and optional revocable token.

    The caller has already authenticated the request. Queue waits do not extend
    that authentication indefinitely, and an internal runner is not an owner.
    """
    from .ai_global_execution import active_owner
    from . import auth
    active_owner(user_id)
    with auth.db() as con:
        user = con.execute('SELECT active FROM users WHERE id=?', (user_id,)).fetchone()
        if user is None or user[0] != 1:
            raise ValueError('Active AI execution identity required')
        if token_id is not None:
            if type(token_id) is not int or token_id <= 0:
                raise ValueError('Active AI execution identity required')
            token = con.execute('SELECT user_id,revoked_at FROM ai_access_tokens WHERE id=?',
                                (token_id,)).fetchone()
            if token is None or tuple(token) != (user_id, None):
                raise ValueError('Active AI execution identity required')


def _io(pid: int) -> tuple[int, int] | None:
    """Read Linux /proc per-PID physical block IO, if accessible."""
    try:
        pairs = {}
        from .linux_proc_view import directory
        process = directory(pid)
        if process is None:
            return None
        for line in (process / 'io').read_text().splitlines():
            key, _, value = line.partition(':')
            if key in {'read_bytes', 'write_bytes'}:
                pairs[key] = int(value.strip())
        if len(pairs) != 2:
            return None
        return pairs['read_bytes'], pairs['write_bytes']
    except (OSError, ValueError):
        return None


def _descendants(parent_pid: int) -> set[int]:
    """Return observed descendants using per-PID PPid fields, never host load counters."""
    from .linux_proc_view import directory
    process = directory(parent_pid)
    if process is None:
        # A child may have exited during proc lookup. Observe without reaping;
        # wait4 still collects its exact usage. An alive/unverifiable child
        # never gains an isolation certificate from a missing proc entry.
        try:
            if os.waitid(os.P_PID, parent_pid, os.WEXITED | os.WNOHANG | os.WNOWAIT) is not None:
                return set()
        except (OSError, ChildProcessError):
            pass
        return {parent_pid}  # Unknown proc view cannot certify isolation.
    parent_pid = int(process.name) if process.name != 'self' else int(Path('/proc/self/stat').read_text().split()[0])
    ppid = {}
    for entry in Path('/proc').iterdir():
        if not entry.name.isdigit():
            continue
        try:
            status = (entry / 'status').read_text()
            parent = next(int(line.split(':', 1)[1].strip()) for line in status.splitlines() if line.startswith('PPid:'))
            ppid[int(entry.name)] = parent
        except (OSError, ValueError, StopIteration):
            continue
    found = {parent_pid}
    for _ in range(len(ppid)):
        more = {pid for pid, parent in ppid.items() if parent in found}
        if more <= found:
            break
        found |= more
    found.discard(parent_pid)
    return found


def run_metered_process(argv: list[str], *, cwd: str, timeout_seconds: int = 3600, cancel_check: Callable[[], bool] | None = None, env: dict | None = None) -> Measurement:
    """Run a fixed operator-selected executable and attribute direct-child CPU.

    No shell or user-provided command strings are accepted by this function's
    callers. Worker child processes must be separately instrumented; only the
    directly reaped process is metered. Requires Unix wait4 (Linux server).
    """
    if os.name != 'posix' or not hasattr(os, 'wait4'):
        raise WorkerNotStarted('Linux wait4 metering required')
    if not argv or not isinstance(argv, list) or not all(isinstance(a, str) for a in argv):
        raise ValueError('Invalid process arguments')
    if timeout_seconds <= 0 or timeout_seconds > 86400:
        raise ValueError('Invalid timeout')
    if cancel_check is not None:
        try:
            before_launch_cancelled = cancel_check()
        except Exception as exc:
            raise WorkerNotStarted(str(exc)) from exc
        if before_launch_cancelled:
            raise WorkerNotStarted('AI worker cancelled before execution', cancelled=True)
    from .ai_execution_policy import isolated_env
    env=isolated_env(env)
    started = time.monotonic()
    try:
        proc = subprocess.Popen(argv, cwd=cwd, stdin=subprocess.DEVNULL,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                start_new_session=True, env=env)  # noqa: S603 -- operator-controlled executable only
    except OSError as exc:
        raise WorkerNotStarted('AI worker could not start') from exc
    from .ai_queue_usage import CpuProgress, process_cpu
    live_cpu = CpuProgress(env)
    linux = sys.platform == 'linux'
    max_io = _io(proc.pid) if linux else None
    timed_out = False
    cancelled = False
    reaped = False
    # wait4 exists on macOS too, but /proc-based tree evidence does not. CPU
    # for its direct child never certifies an unobserved native process tree.
    detected_descendants = not linux
    try:
        while True:
            pid, status, rusage = os.wait4(proc.pid, os.WNOHANG)
            if pid == proc.pid:
                reaped = True
                break
            # wait4 and /proc/<pid>/io cover the direct child only. If it
            # creates other processes, do not pretend the account is complete.
            if linux and _descendants(proc.pid):
                detected_descendants = True
            if linux:
                live_cpu.publish(lambda: process_cpu(proc.pid))
            current = _io(proc.pid) if linux else None
            if current:
                max_io = tuple(max(a, b) for a, b in zip(max_io, current)) if max_io else current
            if cancel_check is not None and cancel_check():
                cancelled = True
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                _, status, rusage = os.wait4(proc.pid, 0)
                reaped = True
                break
            if time.monotonic() - started >= timeout_seconds:
                timed_out = True
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                _, status, rusage = os.wait4(proc.pid, 0)
                reaped = True
                break
            time.sleep(0.05)
    finally:
        # The direct child may exit while its descendants remain in the
        # separate process group. Stop those descendants even after a normal
        # parent exit; do not leave unmetered inference running.
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        # If sampling itself raised, reap the leader to avoid zombies.
        if not reaped:
            try:
                _, status, rusage = os.wait4(proc.pid, 0)
                reaped = True
            except ChildProcessError:
                pass
        proc.returncode = os.waitstatus_to_exitcode(status) if reaped else None
    elapsed = max(0.0, time.monotonic() - started)
    usage = {'cpu_seconds': max(0.0, rusage.ru_utime + rusage.ru_stime)}
    if max_io:
        usage['disk_read_bytes'] = float(max_io[0])
        usage['disk_write_bytes'] = float(max_io[1])
    measurement = Measurement(-1 if timed_out else proc.returncode, elapsed, usage,
                              'worker', not detected_descendants, pid=proc.pid)
    if cancelled:
        raise WorkerInterrupted(measurement)
    return measurement


def run_supervised_process(argv, *, cwd, timeout_seconds=3600, cancel_check=None, env=None, owner_receipt=None):
    """Use an independent tree guardian on Linux; retain native OS limitations."""
    if sys.platform == 'linux':
        from .ai_process_guard import run
        return run(argv, cwd=cwd, timeout_seconds=timeout_seconds, cancel_check=cancel_check,
                   env=env, owner_receipt=owner_receipt)
    return run_metered_process(argv, cwd=cwd, timeout_seconds=timeout_seconds,
                               cancel_check=cancel_check, env=env)


def _execute_registered_worker(user_id: int, kind: str, plan: dict, *, token_id=None,
                              timeout_seconds: int = 1200, source_wav: bytes | None = None, source_json: bytes | None = None,
                              cancel_check: Callable[[], bool] | None = None, license_decision=None,
                              _request_key=None, _request_digest=None) -> tuple[bytes, dict]:
    """Run the administrator-installed AI worker and persist measured usage.

    Unsupported GPU/process-tree telemetry is omitted, not guessed. Output is
    returned to the caller without changing billing for model files shared
    by multiple users.
    """
    import json
    import tempfile
    from . import ai_billing
    from .ai_worker_protocol import verify_preview_wav, WorkerUnavailable, MAX_REQUEST_BYTES
    from .ai_worker_registry import resolve_worker
    from .ai_worker_artifacts import package_artifacts

    # Reject user-supplied paths before requiring a live scheduler context too.
    if not isinstance(plan, dict) or plan.get('kind', kind) != kind:
        raise ValueError('AI plan cannot override the registered engine')
    if 'source_score' in plan:
        raise ValueError('Score path must be generated by MTA')
    require_dispatch_identity(user_id, token_id)
    from . import ai_pull_coordinator as pull
    if pull.mode() == 'pull':
        return pull.execute(user_id, kind, plan, token_id=token_id, timeout_seconds=timeout_seconds,
                            source_wav=source_wav, source_json=source_json, cancel_check=cancel_check,
                            request_key=_request_key, request_digest=_request_digest)

    from .ai_worker_protocol import _ace_remote_cleanup as _ace_cleanup
    worker = resolve_worker(kind)
    if plan.get('kind',kind)!=kind:raise ValueError('AI plan cannot override the registered engine')
    plan={**plan,'kind':kind}
    if worker is None:
        raise WorkerUnavailable('No trusted AI worker configured')
    if 'source_score' in plan:raise ValueError('Score path must be generated by MTA')
    if source_json is not None:
        if source_wav is not None or kind not in {'vocal-harmony','vocal-synthesis'}:raise ValueError('Unsupported structured score transport')
        from .studio_score import validate
        validate(source_json)
    if source_wav is not None and ('source_audio' in plan or 'input_path' in plan):
        raise ValueError('Audio path must be generated by MTA')
    if source_wav is not None:
        from .ai_payload_limits import MAX_SOURCE_BYTES
        if not isinstance(source_wav, bytes) or not 0 < len(source_wav) <= MAX_SOURCE_BYTES:
            raise ValueError('AI source audio exceeds size limit or is empty')
        # Verify the exact immutable bytes before creating a ledger/claim.
        from .ai_worker_artifacts import _verify_wav_bytes
        _verify_wav_bytes(source_wav)
    encoded = json.dumps(plan, ensure_ascii=False, allow_nan=False).encode('utf-8')
    if len(encoded) > MAX_REQUEST_BYTES:
        raise ValueError('AI plan exceeds size limit')
    from .ai_global_execution import current_job
    from . import ai_arranger_runtime as queue
    # Freeze policy once. Later administrator changes cannot invalidate a
    # running job between backend publication and server-side packaging.
    artifact_limit_mib = queue.artifact_limit_mib()
    artifact_budget = artifact_limit_mib * 1024 * 1024
    queue_id=current_job.get();defer_settlement=False;job_id=None
    if queue_id:
        with queue._db() as con:queued=con.execute('SELECT operation FROM jobs WHERE job_id=?',(queue_id,)).fetchone()
        if queued and queued[0] in ('arranger','remix'):
            job_id=ai_billing.existing_inference_ledger_job(queue_id,user_id,queued[0])
            defer_settlement=job_id is not None
    from .model_license_policy import evaluate,record_job
    license_decision=license_decision or evaluate(kind,plan)
    from .ai_worker_registry import worker_python
    from . import rc_execution
    launch, runtime = rc_execution.command(kind, worker, worker_python(kind) if worker.suffix == '.py' else None)
    # These fixed adapter routes spawn children by construction. A short-lived
    # child can finish between /proc samples; absence from samples cannot turn
    # direct-child wait4 into complete tree accounting, including cancellation.
    tree_metering_required = worker == Path(__file__).with_name('ai_unified_adapter.py').resolve() and (
        kind == 'demucs'
        or (kind == 'backing-vocals' and license_decision.model_id == 'mta-analysis'))
    job_id=job_id or ai_billing.create_job(user_id,kind,token_id,billing_exemption_reason=('license:'+license_decision.model_id) if not license_decision.billable else '')
    record_job(job_id,license_decision)
    from .ai_execution_policy import admitted_env
    policy_env=admitted_env(kind,license_decision)
    if queue_id:
        with ai_billing.db() as con:
            ai_billing._init(con);con.execute('UPDATE ai_compute_jobs SET queue_job_id=? WHERE id=?',(queue_id,job_id))
    # Only operator-enabled GPU adapters obtain logical slots; neither the
    # request plan nor the remote user may declare GPU eligibility.
    from .ai_gpu_slot_accounting import slot_enabled_for_kind
    gpu_slot_enabled = slot_enabled_for_kind(kind)
    from contextlib import nullcontext
    with tempfile.TemporaryDirectory(prefix='mta-meter-') as folder, (_ace_cleanup(plan, lambda: Path(folder)/'progress.json') if kind=='ace-step' else nullcontext()):
        directory = Path(folder)
        request_path = directory / 'request.json'
        output_path = directory / 'preview.wav'
        if source_wav is not None:
            from .ai_worker_protocol import verify_preview_wav
            input_path = directory / 'source.wav'
            input_path.write_bytes(source_wav)
            verify_preview_wav(input_path)
            input_path.chmod(0o400)
            staged_source = str(input_path)
            if kind=='ace-step':
                (directory/'inputs').mkdir()
                input_path.replace(directory/'inputs'/'source.wav')
                staged_source=[{'filename':'inputs/source.wav'}]
            encoded = json.dumps({**plan, 'source_audio': staged_source}, ensure_ascii=False, allow_nan=False).encode('utf-8')
        if source_json is not None:
            score_path=directory/'score.json';score_path.write_bytes(source_json);score_path.chmod(0o400)
            encoded=json.dumps({**plan,'source_score':str(score_path)},ensure_ascii=False,allow_nan=False).encode('utf-8')
        from .ai_torch_diagnostics import enabled as torch_diagnostics_enabled, read_report
        from .ai_gpu_verified import readiness as gpu_readiness, VERIFIED_KINDS
        from .ai_worker_registry import extensions
        verified_kind=kind in VERIFIED_KINDS or extensions().get(kind,{}).get('metering_method')=='gpu-kernel-union-v1'
        verified_enabled=verified_kind and gpu_readiness()['ready']
        if torch_diagnostics_enabled() or verified_enabled:
            # The server, never the request, assigns diagnostic identity.
            encoded = json.dumps({**json.loads(encoded), 'gpu_profile_task_id': job_id},
                                 ensure_ascii=False, allow_nan=False).encode('utf-8')
        request_path.write_bytes(encoded)
        request_path.chmod(0o600)
        args = list(launch)
        args += ['--request', str(request_path), '--output', str(output_path)]
        # Deferred workers reuse the scheduler's owner; publication and billing
        # outboxes retain that same immutable receipt through recovery.
        if defer_settlement:
            from .deferred_execution_owner import credentials_for
            claim_credentials=credentials_for(job_id)
        else:
            import secrets
            import socket
            from .regime_worker_claims import claim
            claim_credentials={'worker_id':'local:'+socket.gethostname()+':'+str(os.getpid()),
                               'claim_token':secrets.token_hex(32)}
            with ai_billing.db() as con:
                con.execute('BEGIN IMMEDIATE')
                claim(con,job_id,worker_id=claim_credentials['worker_id'],token=claim_credentials['claim_token'])
        result = None
        gpu_slot_acquired = False
        observed_at = float('-inf')
        identity_lost = False
        def diagnostic_checkpoint(*, final=False):
            nonlocal observed_at, identity_lost
            if final or time.monotonic() - observed_at >= 2:
                observed_at = time.monotonic()
                if not final:
                    try:
                        require_dispatch_identity(user_id, token_id)
                    except (ValueError, RuntimeError):
                        identity_lost = True
                        return True
                if claim_credentials and not final:
                    from .regime_worker_claims import heartbeat
                    with ai_billing.db() as con:
                        con.execute('BEGIN IMMEDIATE')
                        heartbeat(con,'job:ledger:'+job_id,worker_id=claim_credentials['worker_id'],token=claim_credentials['claim_token'])
                try:
                    from .ai_torch_diagnostics import store_report
                    report = read_report(directory, job_id)
                    if report:
                        store_report(job_id, report)
                    from .ai_compute_diagnostics import store as store_live_counters
                    counters = dict(report or {})
                    try:
                        raw_progress = json.loads((directory/'progress.json').read_text())
                    except (OSError, ValueError):
                        raw_progress = {}
                    if isinstance(raw_progress, dict):
                        counters = {**raw_progress, **counters}
                    store_live_counters(job_id, counters)
                    if queue_id and counters:
                        from .storage import _atomic_json_write
                        allowed={'phase','message','progress_percent','progress_source','progress_estimated','steps_completed','steps_total','cpu_seconds_estimated','gpu_seconds_estimated','gpu_metrics_status','gpu_metrics_source'}
                        published={k:v for k,v in counters.items() if k in allowed}
                        published['_ledger_job_id']=job_id
                        _atomic_json_write(queue._ROOT/(queue_id+'.progress.json'),published)
                except Exception as exc:
                    import logging
                    logging.getLogger(__name__).warning('GPU diagnostic update failed: %s', type(exc).__name__)
            if not final:
                from .resource_accounts import checkpoint
                if license_decision.billable and _worker_has_resource_limits(user_id) and checkpoint(user_id,job_id,counters if 'counters' in locals() else {}):
                    return True
            return cancel_check() if not final and cancel_check is not None else False
        worker_cancel_check = diagnostic_checkpoint
        try:
            if gpu_slot_enabled:
                from . import ai_gpu_slot_accounting as gpu_slots
                gpu_slots.acquire(job_id, os.getenv('MTA_AI_GPU_LOGICAL_DEVICE', 'gpu0'))
                gpu_slot_acquired = True
            if os.getenv('MTA_AI_CGROUP_PARENT'):
                from .ai_cgroup_metering import run_cgroup_process
                result = run_cgroup_process(args, cwd=folder, timeout_seconds=timeout_seconds, cancel_check=worker_cancel_check, env={**os.environ,**policy_env,'MTA_AI_PROGRESS_FILE':str(directory/'progress.json'),'MTA_AI_SUPERVISOR_CPU_PROGRESS':'0' if kind=='ace-step' else '1','MTA_AI_VERIFIED_REPORT_DIR':str(directory),'MTA_AI_JOB_MAX_ARTIFACT_MIB':str(artifact_limit_mib)}, owner_receipt={'job_id':job_id,**claim_credentials})
            else:
                result = run_supervised_process(args, cwd=folder, timeout_seconds=timeout_seconds, cancel_check=worker_cancel_check, env={**os.environ,**policy_env,'MTA_AI_PROGRESS_FILE':str(directory/'progress.json'),'MTA_AI_SUPERVISOR_CPU_PROGRESS':'0' if kind=='ace-step' else '1','MTA_AI_VERIFIED_REPORT_DIR':str(directory),'MTA_AI_JOB_MAX_ARTIFACT_MIB':str(artifact_limit_mib)}, **({'owner_receipt':{'job_id':job_id,**claim_credentials}} if sys.platform == 'linux' else {}))
            if not result.isolated or (tree_metering_required and result.source != 'cgroup' and not result.tree_complete):
                raise WorkerUncertain('Worker process-tree metering is unverified; original owner retained')
            try:
                require_dispatch_identity(user_id, token_id)
            except (ValueError, RuntimeError) as exc:
                identity_lost = True
                raise WorkerInterrupted(result) from exc
            if cancel_check is not None and cancel_check():
                raise RuntimeError('AI worker cancelled; result discarded')
            diagnostic_checkpoint(final=True)
            if result.exit_code:
                raise WorkerUnavailable('AI worker failed or timed out')
            rc_execution.finish(directory, kind, runtime)
            payload, media_type = package_artifacts(directory, max_bytes=artifact_budget)
            # Packaging may be expensive for multi-stem adapters. A cancellation
            # during this phase must not finalize a successful billed job.
            if cancel_check is not None and cancel_check():
                raise RuntimeError("AI worker cancelled during artifact packaging")
            try:
                require_dispatch_identity(user_id, token_id)
            except (ValueError, RuntimeError) as exc:
                identity_lost = True
                raise WorkerInterrupted(result) from exc
            info = {"format": "wav" if media_type == "audio/wav" else "artifact-zip"}
            usage = {key: value for key, value in result.usage.items() if key not in ('disk_read_bytes', 'disk_write_bytes')}
            # Transient worker I/O is diagnostic only, never billable disk use.
            # The output may already be counted in /proc/<pid>/io. Never add
            # its size a second time as if it were extra physical disk I/O.
            if gpu_slot_acquired:
                gpu_slots.release(job_id)
                gpu_slot_acquired = False
            metered_source=result.source if result.isolated else 'unmetered'
            usage=usage if result.isolated else {}
            if verified_enabled:
                try:
                    from .ai_gpu_verified import consume_report
                    segments=None if kind=='ace-step' else 1
                    usage['gpu_seconds']=consume_report(job_id,directory,ace=kind=='ace-step',expected_segments=segments)
                    metered_source='gpu-kernel-verified'
                except (OSError,ValueError,TypeError,KeyError):
                    pass  # Missing/incomplete evidence can never create a GPU charge.
            diagnostic_checkpoint(final=True)
            from .ai_trusted_estimates import promote
            usage,metered_source=promote(job_id,usage,metered_source)
            if not defer_settlement:ai_billing.finish_job(job_id, 'done', usage or None,source=metered_source,**claim_credentials)
            diagnostics = dict(result.gpu_diagnostics or {})
            profile_report = read_report(directory, job_id)
            if profile_report:
                diagnostics['torch_profile'] = profile_report
                diagnostic_checkpoint(final=True)
            return payload, {'job_id': job_id, 'audio': info, 'usage': usage,
                             'billable':license_decision.billable,'license_model':license_decision.model_id,'license_policy_sha256':license_decision.policy_sha256,
                             'gpu_metered': 'gpu_seconds' in usage, 'metering_source':metered_source,'process_tree_metered': result.isolated,
                             'gpu_diagnostics': diagnostics, 'media_type': media_type,
                             **({'private_runtime':runtime} if runtime else {})}
        except BaseException as exc:
            if isinstance(exc, WorkerInterrupted):
                result = exc.measurement
            if isinstance(exc, WorkerUncertain) or (result is not None and (
                    not result.isolated or (tree_metering_required and result.source != 'cgroup' and not result.tree_complete))):
                raise WorkerUncertain('Worker process-tree metering is unverified; original owner retained', job_id=job_id) from exc
            diagnostic_checkpoint(final=True)
            from .worker_cgroup_recovery import require_quiescent
            with ai_billing.db() as con:require_quiescent(con,job_id)
            if result is None and not isinstance(exc, WorkerNotStarted):
                detail = f"{exc}; original owner retained" if isinstance(exc, WorkerProcessFailed) else (
                    "Worker measurement unavailable; original owner retained"
                )
                raise WorkerUncertain(detail, job_id=job_id) from exc
            terminal_status='cancelled' if identity_lost or isinstance(exc, WorkerInterrupted) or (cancel_check is not None and cancel_check()) else 'failed'
            if gpu_slot_acquired:
                # Do not silently finalize a job if its lease cannot be
                # accounted for. Recovery must reconcile it explicitly.
                gpu_slots.release(job_id, aborted=True)
                gpu_slot_acquired = False
            if result is None:
                ai_billing.finish_job(job_id, terminal_status, source='unmetered',**claim_credentials)
            else:
                ai_billing.finish_job(job_id, terminal_status, result.usage if result.isolated else None,
                                      source=result.source if result.isolated else 'unmetered',**claim_credentials)
            raise


@admitted('registered-inference')
def execute_registered_worker(user_id,kind,plan,*,token_id=None,timeout_seconds=1200,source_wav=None,source_json=None,cancel_check=None,
                              _request_key=None,_request_digest=None):
    from .ai_global_execution import execute
    from .model_license_policy import evaluate
    decision=evaluate(kind,plan)
    return execute(user_id,kind,lambda cancelled:_execute_registered_worker(user_id,kind,plan,license_decision=decision,
        token_id=token_id,timeout_seconds=timeout_seconds,source_wav=source_wav,source_json=source_json,cancel_check=cancelled,
        _request_key=_request_key,_request_digest=_request_digest),cancel_check=cancel_check,license_decision=decision)
