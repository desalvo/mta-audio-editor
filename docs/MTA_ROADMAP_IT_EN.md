# MTA · Roadmap / Piano di sviluppo

**2026-12-29 · main · baseline 4d7abca** · [Handoff](../HANDOFF.md) · [Vocal Studio](VOCAL_STUDIO_IT_EN.md) · [RC](RC_TARGETS_20261216_IT_EN.md)

Resume here after verifying the current branch, handoff, tests and open issues. Update this document and .handoff together on each checkpoint. The r210 acceptance score is historical and does not measure feature parity.

Ripartire da questa pagina dopo aver verificato ramo, handoff, test e attività aperte. Aggiornare roadmap e handoff insieme a ogni passaggio. I criteri RC storici restano separati dalle nuove funzioni.

## Current cycle / Ciclo corrente

| ID | Deliverable / Risultato | Acceptance / Verifica | State |
| --- | --- | --- | --- |
| MTA-09 | ACE Studio model inventory / Inventario dei modelli | Compare official release, public checkpoints, licenses and restrictions by function | In progress |
| MTA-10 | Private, non-commercial defaults / Uso privato non commerciale | No automatic paid calls. Preserve explicit settings and model rights checks | Pending |
| MTA-11 | Virtual instruments / Strumenti virtuali | Select, audition and export real sounds in the editor and standalone | Pending |
| MTA-12 | IT/EN singers and choirs / Voci e cori | Distinct voices, ranges, polyphony and rendered waveform tests | Pending |
| MTA-13 | Voice cloning / Clonazione vocale | Consented local reference, timbre transfer, negative controls and usable output | Pending |
| MTA-14 | More styles / Altri stili | Preview 24 s, regenerate, validate MIDI, melody and alternate styles | Pending |
| MTA-15 | Integrated tests / Collaudo integrato | Record exact tests, hardware gaps, CI, backup and next steps | Pending |

## Still open / Restano aperti

- MTA-01/02 · A6, F4, F5, F6, G6 and exact-commit CI. No release without separate authorization.
- MTA-04/07 · Physical ROCm, neural singing, Flash and XL listening tests. The earlier Flash integration used a simulated model and real API option validation.
- MTA-08 · [Pillow audit on 4d7abca](https://github.com/desalvo/mta-audio-editor/actions/runs/52534119863/job/162535004536). Keep the security check active.
- Verify voices using authorized reference audio. Never store personal voice data in Git or the handoff. / Usare solo riferimenti autorizzati. Escludere dati vocali personali da Git e dall’handoff.

## Checkpoints

- 4d7abca · IT/EN formant guide, eight styles, six choir modes, MIDI restyling, optional local Flash. 610 local tests passed, 12 skipped.
- 2026-12-29 · Requirements recorded. Start with MTA-09. No new runtime results yet.
