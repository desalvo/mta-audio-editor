#!/usr/bin/env bash
# Linux lab only. All audio stays inside a private ALSA test plugin.
set -euo pipefail
cd "$(dirname "$0")/../.."
out="${1:?Supply an empty directory for the three reports}"
mkdir -p "$out"
if [ -n "$(ls -A "$out")" ]; then
    echo "Use a fresh output directory" >&2
    exit 1
fi
build="$(mktemp -d)"
trap 'rm -rf -- "$build"' EXIT
cmake -S native/audio_core -B "$build/core" -DCMAKE_BUILD_TYPE=Release
cmake --build "$build/core" --parallel 2
export MTA_AUDIO_CORE_PATH="$build/core/libmta_audio_core.so"
export PYTHONPATH="$PWD"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
cc -std=gnu11 -Wall -Wextra -Werror -O2 -DPIC -fPIC -pthread -shared .github/rc/alsa_loopback.c \
    -o "$build/libasound_module_pcm_mtalab.so" -l:libasound.so.2
timeout 160 python .github/rc/virtual_duplex.py "$build" > "$build/duplex.json"
python .github/rc/midi_pcm.py > "$build/midi-pcm.json"
python .github/rc/guide_voice_lab.py --device no-hip > "$build/guide-no-hip.json"
cp "$build/"{duplex,midi-pcm,guide-no-hip}.json "$out/"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    printf '%s\n' '### G6 · Linux virtual lab' '' \
        'Passed stereo return, MIDI and PCM alignment, and private guide synthesis on CPU.' \
        'Physical devices, listening and ROCm remain unverified.' >> "$GITHUB_STEP_SUMMARY"
fi
