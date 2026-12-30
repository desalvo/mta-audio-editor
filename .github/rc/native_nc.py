"""Run a real installed binary against a disposable authenticated Studio HTTPS peer."""

import argparse
import hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import secrets
import ssl
import subprocess
import sys
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))


def acceptance(root, program, source):
    os.environ["MTA_RC_PROFILE"] = "private"
    os.environ["MTA_DATA_DIR"] = str(root / "peer")
    from app import rc_peer
    from app.ai_remote_transport import decode_audio_options
    from app.model_license_policy import evaluate
    from app.studio_score import validate
    from app.vocal_studio import Take, generate

    token = secrets.token_urlsafe(32)
    calls = []

    class Peer(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_POST(self):
            if self.path != "/api/ai-jobs/execute-audio/vocal-synthesis":
                return self.send_error(404)
            length = int(self.headers["Content-Length"])
            if not 0 < length < 65536:
                return self.send_error(413)
            data = self.rfile.read(length)
            if not secrets.compare_digest(self.headers.get("Authorization", ""), "Bearer " + token):
                calls.append(401)
                return self.send_error(401)
            if len(calls) == 3:
                calls.append(503)
                return self.send_error(503)
            opts = decode_audio_options(self.headers["X-MTA-AI-Options"])
            if opts["settings"]["backend"] != "mta-guide" or evaluate("vocal-synthesis", opts).billable:
                return self.send_error(403)
            notes = validate(data).music.parts[0].notes
            audio, _ = generate(Take(notes=notes, **opts))
            signature = hashlib.sha256(audio).hexdigest()
            calls.append(signature)
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(audio)))
            job = secrets.token_hex(8)
            request = self.headers["X-MTA-AI-Idempotency-Key"]
            self.send_header("X-MTA-AI-Job-ID", job)
            self.send_header(rc_peer.HEADER, rc_peer.issue(
                "vocal-synthesis", runtime, request, job, rc_peer.fingerprint("vocal-synthesis", opts, data),
                "audio/wav", audio))
            self.send_header("X-MTA-AI-Request-ID", self.headers["X-MTA-AI-Idempotency-Key"])
            self.send_header("X-MTA-AI-Result-SHA256", signature if len(calls) == 1 else "0" * 64)
            self.end_headers()
            self.wfile.write(audio)

    cert, key = root / "ca.pem", root / "key.pem"
    config = root / "test.cnf"
    config.write_text(
        "[req]\nprompt=no\ndistinguished_name=subject\nx509_extensions=extensions\n"
        "[subject]\nCN=localhost\n[extensions]\nsubjectAltName=IP:127.0.0.1\n"
        "basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,digitalSignature,keyEncipherment\n"
        "subjectKeyIdentifier=hash\n",
        encoding="ascii",
    )
    subprocess.run(
        [
            "openssl",
            "req",
            "-x509",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-days",
            "1",
            "-config",
            str(config),
            "-keyout",
            str(key),
            "-out",
            str(cert),
        ],
        check=True,
        stderr=subprocess.PIPE,
    )
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    with HTTPServer(("127.0.0.1", 0), Peer) as server:
        # Test-only HTTPS peer running the actual in-process guide. A separate
        # F4 acceptance run exercises the sealed registered service and replay.
        runtime = hashlib.sha256(b"".join((ROOT / "app" / f).read_bytes() for f in
                                 ("guide_singer.py", "vocal_synthesis.py", "vocal_studio.py"))).hexdigest()
        credential = root / "peer.json"
        credential.write_text(json.dumps({"origin": f"https://127.0.0.1:{server.server_port}",
                                          "runtime": runtime, "key": secrets.token_hex(32)}))
        credential.chmod(0o600)
        os.environ["MTA_RC_PEER_FILE"] = str(credential)
        server.socket = ctx.wrap_socket(server.socket, server_side=True)
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        folder = root / "desktop"
        env = {k: v for k, v in os.environ.items() if not k.startswith(("MTA_", "PYTHON"))}
        env.update(
            MTA_NATIVE_DATA_DIR=str(folder),
            MTA_RC_PROFILE="private",
            MTA_NC_PORT=str(server.server_port),
            MTA_NC_TOKEN=token,
            MTA_RC_PEER_FILE=str(credential),
            SSL_CERT_FILE=str(cert),
            NO_PROXY="127.0.0.1,localhost",
            no_proxy="127.0.0.1,localhost",
        )
        try:
            subprocess.run([*program, "--native-nc-check"], env=env, cwd=root, timeout=220, check=True)
        finally:
            server.shutdown()
            worker.join()
    outcome = json.loads((folder / "nc-result.json").read_text())
    if not source and not outcome["frozen"]:
        raise RuntimeError("Only installed builds qualify for F5")
    if len(calls) != 4 or calls[0] != outcome["remote_pcm"] or calls[1] != 401 or calls[3] != 503:
        raise RuntimeError("Unexpected NC admission, failure handling or retry")
    if outcome["checks"] != [
        "native-session",
        "local-free-synthesis",
        "remote-free-synthesis",
        "bad-token",
        "bad-digest",
        "unavailable",
        "local-denied",
        "remote-denied",
    ]:
        raise RuntimeError("Missing NC evidence")
    return outcome


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", action="store_true")
    parser.add_argument("--exe", type=Path)
    parser.add_argument("--installer", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="mta-native-nc-") as raw:
        program = (
            [sys.executable, str(ROOT / "native/mta_audio_editor_native.py")]
            if args.source
            else [str(args.exe.resolve(strict=True))]
        )
        outcome = acceptance(Path(raw), program, args.source)
        if not args.source:
            with args.installer.open("rb") as file:
                outcome["installer"] = hashlib.file_digest(file, "sha256").hexdigest()
            outcome["format"] = args.installer.suffix.lower()
            if hashlib.sha256(args.exe.read_bytes()).hexdigest() != outcome["executable"]:
                raise RuntimeError("Installed executable mismatch")
        outcome.update(commit=os.environ.get("GITHUB_SHA"), installed=not args.source)
        if not args.source and os.environ.get("GITHUB_ACTIONS") == "true":
            from native_matrix import save_receipt

            save_receipt(outcome, os.environ)
        print("MTA_NC_RESULT", json.dumps(outcome, sort_keys=True))
        if not args.source and os.environ.get("GITHUB_STEP_SUMMARY"):
            with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as summary:
                summary.write("### F5 · " + outcome["format"] + " · " + outcome["arch"] + "\n\n")
                summary.write("```json\n" + json.dumps(outcome, sort_keys=True, indent=2) + "\n```\n")
