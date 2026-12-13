"""Guard the extracted native package offline test against incomplete payloads."""
import importlib.util
from pathlib import Path
import pytest

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/server_packages/smoke_offline_payload.py'
spec = importlib.util.spec_from_file_location('mta_offline_smoke', SCRIPT)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def test_absent_payload_rejected(tmp_path):
    with pytest.raises(ValueError, match='entrypoints'):
        mod.smoke(tmp_path)


def test_missing_wheels_rejected(tmp_path):
    app = tmp_path / 'usr/lib/mta-audio-editor-server'
    app.mkdir(parents=True)
    (app / 'requirements.txt').write_text('')
    (app / 'app').mkdir()
    (app / 'app/main.py').write_text('')
    with pytest.raises(ValueError, match='offline wheels'):
        mod.smoke(tmp_path)


@pytest.mark.parametrize('damage', [None, 'accent', 'beat', 'stereo', 'same', 'truncated', 'silent', 'rate', 'depth', 'invalid'])
def test_cowbell_payload(tmp_path, damage):
    import shutil
    import wave
    files = Path('app/static/metronome')
    folder = tmp_path / files
    shutil.copytree(Path(__file__).resolve().parents[1] / files, folder)
    beat = folder / 'cowbell-beat.wav'
    if damage is None:
        mod.check_metronome_samples(tmp_path)
        return
    if damage in ('accent', 'beat'):
        (folder / f'cowbell-{damage}.wav').unlink()
    elif damage == 'same':
        shutil.copyfile(folder / 'cowbell-accent.wav', beat)
    elif damage == 'invalid':
        beat.write_bytes(b'not a wave')
    elif damage == 'truncated':
        beat.write_bytes(beat.read_bytes()[:-100])
    else:
        with wave.open(str(beat), 'wb') as stream:
            stream.setnchannels(2 if damage == 'stereo' else 1)
            stream.setsampwidth(1 if damage == 'depth' else 2)
            stream.setframerate(44100 if damage == 'rate' else 48000)
            stream.writeframes(bytes(200) if damage == 'silent' else bytes([1]) * 200)
    with pytest.raises(ValueError, match='[Mm]etronome'):
        mod.check_metronome_samples(tmp_path)
