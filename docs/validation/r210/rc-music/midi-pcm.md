# G6 · MIDI and PCM / MIDI e PCM

30 December 2026 · Independent AI review · Linux x86_64 · Offline lab

## Esito

Il taglio di una clip poteva lasciare una nota attiva dopo il rilascio del pedale. Una nota già rilasciata ma ancora sostenuta richiede tre messaggi in ordine, pedale premuto, attacco e rilascio del tasto. Il vecchio ordinamento spostava il rilascio davanti all’attacco. Nella prima misura su `291f23e` con F4 applicata il difetto appare al frame 14.112, a 320 ms su 44.100 Hz. La clip inizia a 20 ms e il pedale si alza 300 ms dopo.

Ora la chiusura di una clip precede il ripristino di quella adiacente. I normali riattacchi della stessa nota rilasciano prima il tasto precedente. Python e Web MIDI ripristinano selezione banco MSB, LSB, programma, altri controlli e note. I comandi CC120 e CC123 vengono eseguiti al loro istante e consumati nel calcolo dello stato. Saltando in un punto successivo non si invia di nuovo il comando di arresto.

Tutte le 24 nuove regressioni fallivano con le due sorgenti precedenti. Con la correzione sono passate le 24 nuove prove e sette prove esistenti di clock, pedale, clip, Web MIDI, SysEx, MPE e UMP. I controlli JavaScript usano Node. La verifica su porta fisica resta da eseguire.

## Reproduction and limits

From the repository root, build the local C++ core with `python scripts/build_audio_core.py`. Set `MTA_AUDIO_CORE_PATH` to the absolute library file printed by the build. With Python dependencies and Node installed run

```bash
python -m pytest -q tests/test_r210_midi_clip_chase.py
python .github/rc/midi_pcm.py
```

The diagnostic routes a synthetic on/off signal driven by the MTA MIDI sample clock to the left channel. The right channel carries the C++ timeline's independent clip slices. Both pass through the C++ stereo mixer. Each frame of each channel must match a third reference built directly from the expected sounding intervals. Any discrepancy fails the command before it emits a success report.

The nine cases pair three sample rates with three combinations of channel, key release and delay. The test scans each timeline twice, using fixed and variable block lengths from 1 to 4,096 frames, and reconstructs the clock nine times per scan for 162 restart checks across the cases. A second run with the same core produced an identical JSON report. All 7,019,910 stereo frames matched across 31,287 blocks.

This measures sample positions in memory. Restarting a scheduler from a known frame cannot demonstrate device reopen, deadline compliance or physical round-trip latency. The probe generates no audible output, loads no synthesizer and gives no listening score. Physical audio and MIDI routing, target plugins, GPU and listening tests retain their separate requirements.
