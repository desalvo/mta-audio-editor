"""Private service receipts. Trust comes from independent installation review.

Both endpoints belong to the same private operator. The dedicated shared key
never comes from a request, a model directory, a URL or the bearer token.
This authenticates that operator's measured service, not a hostile machine.
"""
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import stat
from urllib.parse import urlsplit

from .ai_remote_transport import _unique_pairs
from .rc_execution import canonical
from .rc_profile import locked, require_private

HEADER = "X-MTA-Private-Execution"
_HEX = re.compile("[0-9a-f]{64}")
PLANS = {
    "vocal-harmony": {},
    "vocal-synthesis": {"settings": {"backend": "mta-guide"}},
    "drumsep": {"model": "dsp"},
    "backing-vocals": {"model": "ffmpeg-center-side"},
}


def _credential(origin=None):
    if not locked():
        raise ValueError("Private RC execution required")
    require_private()
    path = Path(os.environ.get("MTA_RC_PEER_FILE", ""))
    if not path.is_absolute() or path.is_symlink() or not path.is_file():
        raise ValueError("Private service credential required")
    with path.open("rb") as stream:
        info = os.fstat(stream.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > 2048
                or (os.name == "posix" and (info.st_uid != os.geteuid() or info.st_mode & 0o077))):
            raise ValueError("Private service credential permissions required")
        data = json.loads(stream.read(2049), object_pairs_hook=_unique_pairs)
    if not isinstance(data, dict) or set(data) != {"origin", "runtime", "key"}:
        raise ValueError("Invalid service identity")
    url = urlsplit(data["origin"])
    if (url.scheme != "https" or not url.hostname or url.username is not None or url.password is not None
            or data["origin"] != "https://" + url.netloc or (origin is not None and origin != data["origin"])
            or not all(isinstance(data[k], str) and _HEX.fullmatch(data[k]) for k in ("key", "runtime"))):
        raise ValueError("Unreviewed private service")
    return data


def _trust(peer):
    return peer["origin"], peer["runtime"], hashlib.sha256(bytes.fromhex(peer["key"])).hexdigest()


def admission(endpoint):
    return _trust(_credential("https://" + urlsplit(endpoint).netloc))


def fingerprint(kind, options, source):
    from .ai_request_dedup import fingerprint as request_hash
    return request_hash(kind, json.dumps(options, sort_keys=True, allow_nan=False).encode(), source)


def _policy(kind):
    from .model_license_policy import authorize_remote_execution

    if kind not in PLANS:
        raise ValueError("No reviewed remote checkpoint contract")
    decision = authorize_remote_execution(kind, PLANS[kind])
    if decision.model_id != "mta-analysis" or decision.billable:
        raise ValueError("Private weightless execution required")
    return decision.policy_sha256


def preflight(kind, runtime):
    _policy(kind)
    if runtime != _credential()["runtime"]:
        raise ValueError("Server runtime differs from private installation review")


def issue(kind, runtime, request, job, source, mime, payload):
    """Called after checked child exit and artifact packaging, never on replay."""
    return _sign(_credential(), kind, runtime, request, job, source, mime, payload)


def _sign(peer, kind, runtime, request, job, source, mime, payload):
    if runtime != peer["runtime"] or not isinstance(source, str) or not _HEX.fullmatch(source):
        raise ValueError("Private execution does not match installation")
    body = {"schema": "mta-private-receipt-1", "origin": peer["origin"], "kind": kind, "runtime": runtime,
            "policy": _policy(kind), "weights": [], "request": request, "job": job, "input": source,
            "type": mime, "output": hashlib.sha256(payload).hexdigest()}
    mac = hmac.digest(bytes.fromhex(peer["key"]), canonical(body), "sha256").hex()
    return canonical(dict(body, mac=mac)).decode("ascii")


def verify(raw, request, job, mime, payload, *, peer=None, expected=None):
    if not isinstance(raw, str) or not raw.isascii() or not 1 <= len(raw) <= 2048:
        raise ValueError("Missing or invalid private execution receipt")
    body = json.loads(raw, object_pairs_hook=_unique_pairs)
    if not isinstance(body, dict):
        raise ValueError("Invalid private execution receipt")
    credential = _credential()
    if peer is not None and _trust(credential) != peer:
        raise ValueError("Private service trust changed during execution")
    if expected is not None and body.get("input") != expected:
        raise ValueError("Unexpected private request content")
    signed = _sign(credential, body.get("kind"), body.get("runtime"), request, job, body.get("input"), mime, payload)
    if not hmac.compare_digest(signed, raw):
        raise ValueError("Private execution receipt mismatch")
