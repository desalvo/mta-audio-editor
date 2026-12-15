"""Destructive only to private, disposable guests managed by lab.py."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import signal
from uuid import UUID

import pytest

from app import ai_billing, ai_pull_coordinator as pull, auth, resource_accounts, service_admission as gate
from app.regime_balance_continuity import snapshot
from app.regime_operation_fence import FenceBlocked
from app.studio_score import Score
from app.music_interchange import MusicPart, MusicResult
from app.models import MidiNote
from lab import BOOT, guests as guests, tls as tls, serve
from test_r210_admin_cutover_e2e import BASE, ready as ready
from test_r210_legal_documents import cookie
from test_r210_pull_coordinator import economic, task
from test_r210_subscriptions import account as account


def journal(node):
    return json.loads(node.run("cat rc/state/active.json"))["phase"]


def check_peer(node):
    assert node.start_worker().wait(timeout=45) == 0
    assert journal(node) == "idle"
    node.run("test ! -e rc/starts")


def test_partition_drain_and_hard_power_loss(guests, tls, monkeypatch):
    folder = tls / "authority"
    monkeypatch.setenv("MTA_DATA_DIR", str(folder))
    monkeypatch.setenv("MTA_AI_EXECUTION_MODE", "pull")
    monkeypatch.setenv("MTA_AI_WORKER_ENABLED", "true")
    monkeypatch.setenv("MTA_AI_JOB_STATE_DIR", str(folder / "queue"))
    from app import ai_arranger_runtime as queue
    monkeypatch.setattr(queue, "_ROOT", folder / "queue")
    auth.init_auth_db()
    with auth.db() as con:
        uid = con.execute("INSERT INTO users(username,email,password_hash,active,role,created_at,updated_at) "
                          "VALUES('listener','unused@example.invalid','unused',1,'user',1,1)").lastrowid
    ai_billing.set_user_billing_enabled(uid, True)
    ai_billing.set_price("cpu_seconds", 1000000, valid_from="2025-01-01")
    primary, peer = guests
    for node in guests:
        entry = pull.register("node-" + str(node.number), ["vocal-harmony"])
        config = dict(url="https://10.0.2.2:18443", ca_file="ca.pem", credential=entry["credential"])
        node.run("umask 077; cat >rc/worker.json", json.dumps(config).encode())
    score = Score(music=MusicResult(parts=[MusicPart(id="lead", name="Lead", notes=[
        MidiNote(id="n", pitch=60, start_ms=0, duration_ms=500)])])).model_dump_json().encode()

    def enqueue():
        return pull.enqueue(uid, "vocal-harmony", {}, source_json=score, timeout_seconds=90)

    with serve(tls):
        first = enqueue()
        worker = primary.start_worker()
        primary.wait_ran(worker)
        assert journal(primary) == "dispatched"
        status = pull.drain(accepting=False, expected_generation=0)
        assert status["pending"] == 1 and not status["accepting"]
        with pytest.raises(FenceBlocked, match="draining"):
            enqueue()
        # Isolate only this guest's route to the test authority. SSH stays up.
        rule = " priority 51 to 10.0.2.2/32 ipproto tcp dport 18443 unreachable"
        primary.run("sudo ip -4 rule add" + rule + " && touch rc/continue")
        try:
            assert worker.wait(timeout=45) == 1
            assert journal(primary) == "ready"
            assert economic(first) == ("running", "running", "open")
            check_peer(peer)
        finally:
            primary.run("sudo ip -4 rule del priority 51")
        assert primary.start_worker().wait(timeout=45) == 0
        assert journal(primary) == "done"
        payload, meta = pull.recover(first)
        assert payload and meta["usage"]["cpu_seconds"] > 0 and meta["pull_status"] == "done"
        assert pull.recover(first) == (payload, meta)
        assert economic(first) == ("done", "finished", "closed")
        assert primary.run("cat rc/starts") == "1"
        assert pull.drain(accepting=True, expected_generation=1)["pending"] == 0
        print("B6 partition drain resume starts=1 settled=1 cpu=", meta["usage"]["cpu_seconds"],
              "artifact=", sha256(payload).hexdigest(), flush=True)

        primary.run("rm rc/continue rc/ran")
        second = enqueue()
        worker = primary.start_worker()
        primary.wait_ran(worker)
        assert journal(primary) == "dispatched"
        original = task(second)
        old = UUID(primary.run("sync && cat " + BOOT))
        primary.stop()
        assert worker.wait(timeout=30) != 0
        check_peer(peer)
        primary.boot()
        new = primary.wait()
        assert old != new
        assert primary.start_worker().wait(timeout=45) == 78
        assert journal(primary) == "dispatched"
        assert primary.run("cat rc/starts") == "11"
        check_peer(peer)
        assert task(second) == original and economic(second) == ("running", "running", "open")
        status = pull.drain(accepting=False, expected_generation=2)
        assert status["pending"] == 1 and not status["quiescence_verified"]
        print("B6 hard power loss", old, "->", new, "exit=78 starts=2 jobs=2 peer=0 uncertain=1", flush=True)


ADMISSION = "/api/admin/service-admission"


def finances(uid):
    with gate.control(), auth.db() as con:
        con.execute("BEGIN IMMEDIATE")
        return snapshot(con), resource_accounts._balance(con, uid)


def test_remote_cutover_recovery_and_race(guests, tls, ready, monkeypatch):
    _, uid, admin = ready
    sessions = {node: cookie(admin)["mta_session"] for node in guests}
    monkeypatch.setenv("MTA_SERVICE_ADMISSION", gate.MODE)
    one, two = guests

    def request(node, path, body=None, expected=200):
        data = json.dumps([path, sessions[node], body]).encode()
        response = node.run("cd rc && python3 node.py admin", data)
        status, result = json.loads(response)
        if expected is not None:
            assert status == expected, (status, result)
            return result
        return status, result

    def preview(node, target, key):
        data = request(node, BASE + "/preview?target=" + target)
        assert data["transition_enabled"] and data["readiness"]["service_admission"]["generation"] == 1
        return dict(request_id=key, target=target, confirm=True,
                    expected_revision=data["source_revision"], preview_sha256=data["preview_sha256"])

    drain = dict(identifier="remote-drain-1", draining=True, expected_generation=0, confirm=True)
    resume = dict(drain, draining=False, expected_generation=1)
    with serve(tls, "crash") as proc:
        assert request(one, ADMISSION)["phase"] == "open"
        assert request(one, ADMISSION + "/change", drain)["drained"]
        original = finances(uid)
        assert original[1] == 1_000_000
        forward = preview(one, "NON_COMMERCIAL", "remote-forward")
        with pytest.raises(RuntimeError, match="RemoteDisconnected|ConnectionResetError|SSLEOFError"):
            request(one, BASE, forward)
        assert proc.wait(timeout=15) == -signal.SIGKILL

    with serve(tls):
        pending = request(two, ADMISSION)
        assert pending["pending"]["by_kind"]["cutover_recovery"] == 1
        assert pending["drain_id"] == drain["identifier"]
        request(two, ADMISSION + "/change", resume, 409)
        result = request(two, BASE + "/remote-forward/recover", dict(expected_revision=1, confirm=True))
        assert result["phase"] == "finalized" and result["revision"] == 1
        assert finances(uid) == original
        contenders = [preview(node, "COMMERCIAL", "remote-return-" + str(node.number)) for node in guests]
        assert contenders[0]["preview_sha256"] == contenders[1]["preview_sha256"]
        print("C6 remote SIGKILL recovery revision=1 premature resume=409 continuity=verified", flush=True)

    with serve(tls, "race"), ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(lambda node, body: request(node, BASE, body, None), guests, contenders))
        codes = [item[0] for item in responses]
        assert sorted(codes) == [200, 409], responses
        winner = contenders[codes.index(200)]
        assert responses[codes.index(200)][1]["revision"] == 2

    with serve(tls):
        assert request(two, BASE, winner)["phase"] == "finalized"
        assert request(one, BASE, forward)["revision"] == 1
        history = request(two, BASE)
        assert history["total"] == 2
        for row in history["items"]:
            assert [event["phase"] for event in row["events"]] == ["committed", "finalized"]
        assert finances(uid) == original
        assert request(one, ADMISSION)["drained"]
        assert request(two, ADMISSION + "/change", resume)["phase"] == "open"
        assert request(one, "/api/service-regime")["regime"] == "COMMERCIAL"
        print("C6 competing clients", codes, "revisions=2 events=4 credits=1000000 resumed=COMMERCIAL", flush=True)
