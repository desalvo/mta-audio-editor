"""Run inside the disposable guests only. Never copy the authority database."""
import http.client
import json
import os
from pathlib import Path
import ssl
import sys
import time


def administer():
    path, cookie, body = json.load(sys.stdin)
    tls = ssl.create_default_context(cafile="ca.pem")
    conn = http.client.HTTPSConnection("10.0.2.2", 18443, timeout=40, context=tls)
    headers = {"User-Agent": "testclient", "Cookie": "mta_session=" + cookie,
               "X-MTA-Request": "1", "Content-Type": "application/json"}
    conn.request("GET" if body is None else "POST", path,
                 None if body is None else json.dumps(body), headers)
    response = conn.getresponse()
    print(json.dumps([response.status, json.loads(response.read())]))


def worker():
    from app import ai_pull_worker, ai_metering_agent
    original = ai_metering_agent.run_supervised_process

    def observe(*args, **kwargs):
        # Record every supervised start, including any undesired repeat.
        with open("starts", "ab") as file:
            file.write(b"1")
            file.flush()
            os.fsync(file.fileno())
        measured = original(*args, **kwargs)
        assert measured.isolated and measured.exit_code == 0 and measured.usage["cpu_seconds"] > 0
        # Power loss here leaves dispatch durable but no frozen completion.
        Path("ran").touch()
        deadline = time.monotonic() + 120
        while not Path("continue").exists():
            if time.monotonic() > deadline:
                raise TimeoutError("Controller did not reach fault boundary")
            time.sleep(.1)
        return measured

    ai_metering_agent.run_supervised_process = observe
    raise SystemExit(ai_pull_worker.main(["--config", "worker.json", "--state", "state"]))


if __name__ == "__main__":
    if sys.argv[1] == "admin":
        administer()
    elif sys.argv[1] == "worker":
        worker()
    else:
        raise SystemExit(2)
