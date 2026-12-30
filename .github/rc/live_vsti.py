"""Run the required native and server VSTi paths, failing on missing or skipped cases."""

import os
from pathlib import Path
import subprocess
import sys
from defusedxml import ElementTree as ET

CASES = {
    "test_r210_midi": (
        "test_real_instrument_live_seek_parameters_and_offline",
        "test_real_vsti_server_session_pcm_seek_update_and_cancel",
        "test_real_vsti_native_null_transport_pause_seek_and_stop",
    ),
    "test_r210_midi_live": (
        "test_real_websocket_monitor_notes_panic_transport_and_cleanup",
        "test_websocket_monitor_origin_and_project_ownership",
        "test_native_monitor_null_device_live_input_and_shutdown",
    ),
}


def validate(report):
    expected = {(module, name) for module, names in CASES.items() for name in names}
    seen = set()
    for case in ET.parse(report).iter("testcase"):
        key = (case.get("classname", "").split(".")[-1], case.get("name"))
        if key not in expected:
            continue
        if key in seen or any(child.tag in ("skipped", "failure", "error") for child in case):
            raise ValueError(f"VSTi test incomplete or duplicated: {key}")
        seen.add(key)
    if expected != seen:
        raise ValueError(f"Missing VSTi tests: {sorted(expected - seen)}")
    return len(seen)


if __name__ == "__main__":
    report = Path("vsti-results.xml")
    suite = [f"tests/{module}.py::{name}" for module, names in CASES.items() for name in names]
    subprocess.run([sys.executable, "-m", "pytest", "-ra", "--junitxml=" + str(report), *suite],
                   check=True, timeout=600, env={**os.environ, "MTA_TEST_OFFLINE": "1"})
    count = validate(report)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as out:
            out.write(f"### G6 · Surge XT 1.4.2\n\n{count} VSTi tests passed on Linux with virtual output.\n")
