# MTA · Roadmap / Piano di sviluppo

**2026-12-29 · main · baseline f3c64e9** · [Handoff](../HANDOFF.md) · [Vocal Studio](VOCAL_STUDIO_IT_EN.md) · [RC](RC_TARGETS_20261216_IT_EN.md)

Resume here after verifying the current branch, handoff, tests and open issues. Update this document and .handoff together on each checkpoint. The r210 acceptance score is historical and does not measure feature parity.

Ripartire da questa pagina dopo aver verificato ramo, handoff, test e attività aperte. Aggiornare roadmap e handoff insieme a ogni passaggio. I criteri RC storici restano separati dalle nuove funzioni.

## Current cycle / Ciclo corrente

| ID | Deliverable / Risultato | Acceptance / Verifica | State |
| --- | --- | --- | --- |
| MTA-09 | ACE Studio model inventory / Inventario dei modelli | Compare official release, public checkpoints, licenses and restrictions by function | Done |
| MTA-10 | Private, non-commercial defaults / Uso privato non commerciale | No automatic paid calls. Preserve explicit settings and model rights checks | Done |
| MTA-11 | Virtual instruments / Strumenti virtuali | Select, audition and export real sounds in the editor and standalone | Done |
| MTA-12 | IT/EN singers and choirs / Voci e cori | Distinct voices, ranges, polyphony and rendered waveform tests | Done |
| MTA-13 | Voice cloning / Clonazione vocale | Consented local reference, timbre transfer, negative controls and usable output | Done |
| MTA-14 | More styles / Altri stili | Preview 24 s, regenerate, validate MIDI, melody and alternate styles | Done |
| MTA-15 | Integrated tests / Collaudo integrato | Record exact tests, hardware gaps, CI, backup and next steps | In progress |

## Still open / Restano aperti

- MTA-01/02 · A6, F4, F5, F6, G6 and exact-commit CI. No release without separate authorization.
- MTA-04/07 · Physical ROCm, neural singing, Flash and XL listening tests. The earlier Flash integration used a simulated model and real API option validation.
- MTA-08 · [Pillow audit on 4d7abca](https://github.com/desalvo/mta-audio-editor/actions/runs/52534119863/job/162535004536). Keep the security check active.
- Verify voices using authorized reference audio. Never store personal voice data in Git or the handoff. / Usare solo riferimenti autorizzati. Escludere dati vocali personali da Git e dall’handoff.

## Checkpoints

- 4d7abca · IT/EN formant guide, eight styles, six choir modes, MIDI restyling, optional local Flash. 610 local tests passed, 12 skipped.
- 2026-12-29 · f3c64e9 · Scope, privacy constraints and resumable work items recorded.
- Local development · OpenVoice V2 CPU conversion with two synthetic test voices. 36 internal patches and 128 GM programs sounded in range. 32 arrangement styles, 800 stress cases. Integrated the controls and verified the workflows below.

## Verification / Verifiche

- MTA-09–14 · Implemented and tested locally. See the [commercial model comparison and setup](VOCAL_STUDIO_IT_EN.md). / Funzioni implementate e verificate localmente. I pesi commerciali identificati restano esclusi.
- MTA-15 · Local regression 1,319 passed, 14 skipped. GM and OpenVoice separately passed with actual assets. 34 CPU guide renders. OpenVoice V2 reference sensitivity checked on 11.99 s synthetic Italian and English source files including a chunk boundary. Both outputs contain 575,522 frames at 48 kHz. Distinct timbres, 32 unique 24-second preview waveforms and 800 stress cases. Chromium desktop integration used a temporary project and a simulated native save bridge. / Verifica locale ripetibile, senza dati vocali personali.
- [CI f3c64e9](https://github.com/desalvo/mta-audio-editor/actions/runs/52535183418/job/162538715155) · CodeQL passed. Python audit reported CVE-2026-137940. Recheck all workflows on the new implementation SHA. / Controllare i flussi sul commit di sviluppo. Nessuna deroga al controllo delle dipendenze.
- Source pitch is preserved by default. Compare both conversion modes using the [pitch measurements](DEVELOPMENT_STATUS.md). / Confrontare anche il timbro a parità di intonazione.
- MTA-16 · Compare CPU and physical ROCm with both diagnostics, then validate real authorized solo recordings, pitch retention and intelligibility. Persistent singer training remains separate. / Misurare anche intonazione, fraseggio e somiglianza con prove di ascolto. Il trasferimento del timbro non addestra un modello personale.
