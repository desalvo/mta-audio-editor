#!/usr/bin/env python3
"""Test the *actual* native-package payload in an isolated venv, without network.

The caller extracts the DEB/RPM to --root first. This is a payload runtime
smoke test, not an OS package lifecycle or migration test.
"""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave


def smoke(root: Path) -> None:
    app = root / 'usr/lib/mta-audio-editor-server'
    wheels = root / 'usr/share/mta-audio-editor-server/wheelhouse'
    if not (app / 'app/main.py').is_file() or not (app / 'requirements.txt').is_file():
        raise ValueError('Package lacks application entrypoints or requirements')
    if not wheels.is_dir() or not list(wheels.glob('*.whl')):
        raise ValueError('Package lacks offline wheels')
    check_metronome_samples(app)
    with tempfile.TemporaryDirectory(prefix='mta-offline-payload-') as tmp:
        venv = Path(tmp) / 'venv'
        subprocess.run([sys.executable, '-m', 'venv', str(venv)], check=True)
        python = venv / 'bin/python'
        env = {**os.environ, 'PIP_NO_INDEX': '1', 'PIP_DISABLE_PIP_VERSION_CHECK': '1'}
        subprocess.run([str(python), '-m', 'pip', 'install', '--no-index',
                        '--find-links', str(wheels), '-r', str(app / 'requirements.txt')],
                       env=env, check=True)
        subprocess.run([str(python), '-m', 'pip', 'check'], env=env, check=True)
        subprocess.run([str(python), '-c',
                        'import app.main; import app.ai_cgroup_launcher; import pedalboard,av,mido; assert all(hasattr(pedalboard.VST3Plugin,n) for n in ("_mta_set_transport","_mta_set_musical_position","_mta_process_sidechain")); from app.cpp_audio import runtime; runtime(); print("OFFLINE_PAYLOAD_OK: C++ DSP ABI 1 and VST3/MIDI runtime")'],
                       cwd=app, env=env, check=True)


def check_metronome_samples(app: Path) -> None:
    """Check both recorded voices in the extracted DEB or RPM before installing."""
    samples = []
    for name in ('cowbell-accent.wav', 'cowbell-beat.wav'):
        path = app / 'app/static/metronome' / name
        if not path.is_file() or path.is_symlink():
            raise ValueError(f'Missing metronome sample {name}')
        try:
            with wave.open(str(path), 'rb') as stream:
                frames = stream.getnframes()
                if (stream.getnchannels(), stream.getsampwidth(), stream.getframerate()) != (1, 2, 48000):
                    raise ValueError(f'Expected mono 16-bit 48 kHz metronome sample {name}')
                data = stream.readframes(48000)
                if len(data) != frames * 2 or not any(data):
                    raise ValueError(f'Truncated or silent metronome sample {name}')
                samples.append(data)
        except (wave.Error, EOFError) as exc:
            raise ValueError(f'Invalid metronome sample {name}') from exc
    if samples[0] == samples[1]:
        raise ValueError('Metronome accent and beat must be distinct')
    print('OFFLINE_PAYLOAD_OK: mono cowbell accent and beat')


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, required=True)
    args = parser.parse_args()
    try:
        smoke(args.root.resolve())
    except (ValueError, subprocess.CalledProcessError, OSError) as exc:
        print(f'OFFLINE_PAYLOAD_FAILED: {exc}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
