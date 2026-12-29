# mta-audio-editor — portable handoff

**UAHP v1.0 • 2026-12-29**

Repository: [desalvo/mta-audio-editor](https://github.com/desalvo/mta-audio-editor)  
Authorized development branch: `main`  
Baseline source commit: [`894f408b6e4eb276e416e65449d979d2b8720780`](https://github.com/desalvo/mta-audio-editor/commit/894f408b6e4eb276e416e65449d979d2b8720780).

0.3.0-r210 PRE-RC; 37 of 42 criteria on 16 December.

Progress: 88.1% — 37/42 equally weighted RC criteria; 4/7 areas; not a new verification.

MTA Vocal Studio preview with IT/EN guide voices, editable MIDI arrangements, six choir modes, 24 s auditions, guarded restyling and optional ACE-Step XL profiles.

Guida vocale o strumentale, otto stili, anteprima di 24 secondi e aggiornamento delle parti MIDI con protezione delle modifiche manuali. Local CPU and Chromium validation passed 384 targeted checks with one optional bank skipped. Physical ROCm and XL validation are open. Check CI on the containing commit. Earlier [CI](https://github.com/desalvo/mta-audio-editor/actions/runs/50295502871) failed on four UAHP filenames now recognized by the root Markdown test.

**Change style / Cambia stile** keeps lead pitch corrections. **Reload original guide / Ricarica guida originale** reads the source track. Audio and MIDI guide workflows tested in Chromium with a simulated native file bridge. A local stress run passed 800 synthetic cases. [CodeQL on 894f408](https://github.com/desalvo/mta-audio-editor/actions/runs/52530977518) passed. Verify the follow-up commit separately.

## Authoritative detailed project records
- [docs/VOCAL_STUDIO_IT_EN.md](docs/VOCAL_STUDIO_IT_EN.md)
- [docs/RC_TARGETS_20261216_IT_EN.md](docs/RC_TARGETS_20261216_IT_EN.md)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md)
- [docs/RC_EXECUTION_STRATEGY_R210.json](docs/RC_EXECUTION_STRATEGY_R210.json)

## Next steps / Prossimi passi
- **MTA-01:** Complete A6, F4, F5, F6, G6 according to the existing checklist.
- **MTA-02:** Check exact-commit CI, preserve early/stable publication restrictions and update IT/EN evidence.

- **MTA-04:** Qualify physical ROCm, real vocal and instrumental takes, neural voices and ACE-Step XL.

## Continuing work / Riprendere
Follow [AGENTS.md](AGENTS.md), [protocol](.handoff/PROTOCOL.md), [structured state](.handoff/state.json), [tasks](.handoff/tasks.json), [history](.handoff/history.jsonl) and [resume prompts](AI_RESUME_PROMPTS.md). Always inspect current GitHub branch, commit differences and exact-commit CI before edits. In ChatGPT, refresh `MTA-Audio-Editor-HANDOFF-GitHub.md` from GitHub after verification; never treat it as the source of truth. If another model cannot access ChatGPT Library, defer this refresh and report it.
