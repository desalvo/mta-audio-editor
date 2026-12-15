"""Private TLS endpoint, with optional fault injection at durable boundaries."""
import asyncio
import os
import signal
import sys

import uvicorn

from app import main, regime_admin_cutover as cutover


async def race(scope, receive, send):
    # Both independent connections must have arrived before either may commit.
    if scope["method"] == "POST" and scope["path"] == "/api/admin/service-regime/cutovers":
        async with asyncio.timeout(30):
            position = await barrier.wait()
        print("concurrent HTTPS arrival", position, flush=True)
    await main.app(scope, receive, send)


def crash(*args, **kwargs):
    print("SIGKILL at committed SQLite / pending mirror", flush=True)
    os.kill(os.getpid(), signal.SIGKILL)


if __name__ == "__main__":
    mode, folder = sys.argv[1:]
    if mode == "crash":
        cutover.reconcile_mirror = crash
    barrier = asyncio.Barrier(2)
    uvicorn.run(race if mode == "race" else main.app, host="127.0.0.1", port=18443,
                ssl_keyfile=folder + "/private.pem", ssl_certfile=folder + "/ca.pem",
                lifespan="off", log_level="warning", access_log=False, proxy_headers=False)
