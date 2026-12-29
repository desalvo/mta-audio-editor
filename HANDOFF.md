# mta-audio-editor — portable handoff

**UAHP v1.0 • 2026-12-29**

Repository: [desalvo/mta-audio-editor](https://github.com/desalvo/mta-audio-editor)  
Authorized development branch: `main`  
Baseline source commit: [`f3c64e92d24352fe69f1c958a7ebf1af87e47b3f`](https://github.com/desalvo/mta-audio-editor/commit/f3c64e92d24352fe69f1c958a7ebf1af87e47b3f).

**[Roadmap · MTA-09–16](docs/MTA_ROADMAP_IT_EN.md)** · Resume with MTA-15 on the current main SHA. Check full CI and the [Pillow audit on f3c64e9](https://github.com/desalvo/mta-audio-editor/actions/runs/52535183418/job/162538715155). No tag, release or server changes. The implementation and local evidence are summarized in [Vocal Studio](docs/VOCAL_STUDIO_IT_EN.md) and [development status](docs/DEVELOPMENT_STATUS.md).

Private non-commercial defaults, 32 styles, 17 Italian/English guide timbres, up to 8 layered choir singers, 36 internal instruments, 128 optional GM programs and local OpenVoice V2 reference transfer. Tested in the editor and standalone on CPU.

Verifica locale su 1.319 test superati e 14 saltati, inclusi due test con asset opzionali superati separatamente. Collaudo CPU con trasferimento del timbro su sorgenti sintetiche, pesi OpenVoice V2 reali e banco FluidR3 GM. I pesi si installano separatamente. Ripartire dai controlli della CI, poi MTA-16 con voci autorizzate e GPU fisica. Tenere separata la valutazione percettiva dai confronti numerici.

0.3.0-r210 PRE-RC; 37 of 42 criteria on 16 December.

Progress: 88.1% — 37/42 equally weighted RC criteria; 4/7 areas; not a new verification.

MTA Vocal Studio preview with IT/EN guide voices, editable MIDI arrangements, six choir modes, 24 s auditions, guarded restyling and optional ACE-Step XL profiles.

Guida vocale o strumentale, 32 stili, anteprima di 24 secondi e aggiornamento delle parti MIDI con protezione delle modifiche manuali. Local CPU and Chromium validation passed 384 targeted checks with one optional bank skipped. Physical ROCm and XL validation are open. Check CI on the containing commit. Earlier [CI](https://github.com/desalvo/mta-audio-editor/actions/runs/50295502871) failed on four UAHP filenames now recognized by the root Markdown test.

**Change style / Cambia stile** keeps lead pitch corrections. **Reload original guide / Ricarica guida originale** reads the source track. Audio and MIDI guide workflows tested in Chromium with a simulated native file bridge. A local stress run passed 800 synthetic cases. [CodeQL on 894f408](https://github.com/desalvo/mta-audio-editor/actions/runs/52530977518) passed. Verify the follow-up commit separately.

**[ACE Music](https://acemusic.ai) V1 Flash** is opt-in for private local use. Validated 24 option combinations on the 0.4.3 Python package. Browser tests used a simulated model. [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52532233315) passed on dc8ddf8. [Dependency audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52532233353/job/162528574459) failed on Pillow 13.0.0. Verify the new full CI separately.

Generazione locale da descrizione o partitura, disattivata all’origine. Nessun servizio commerciale. Restano da provare i pesi reali e la GPU fisica. Il controllo Pillow rimane attivo.

## Authoritative detailed project records
- [docs/VOCAL_STUDIO_IT_EN.md](docs/VOCAL_STUDIO_IT_EN.md)
- [docs/RC_TARGETS_20261216_IT_EN.md](docs/RC_TARGETS_20261216_IT_EN.md)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md)
- [docs/RC_EXECUTION_STRATEGY_R210.json](docs/RC_EXECUTION_STRATEGY_R210.json)

## Next steps / Prossimi passi
- **MTA-15/16** · Check the exact implementation SHA, verify the upstream advisory and run both HIP diagnostics before claiming hardware readiness.
- **MTA-01:** Complete A6, F4, F5, F6, G6 according to the existing checklist.
- **MTA-02:** Check exact-commit CI, preserve early/stable publication restrictions and update IT/EN evidence.

- **MTA-04:** Qualify physical ROCm, real vocal and instrumental takes, neural voices and ACE-Step XL.

- **MTA-07/08:** Validate physical Flash runtime and resolve the upstream Pillow finding.

## Continuing work / Riprendere
Follow [AGENTS.md](AGENTS.md), [protocol](.handoff/PROTOCOL.md), [structured state](.handoff/state.json), [tasks](.handoff/tasks.json), [history](.handoff/history.jsonl) and [resume prompts](AI_RESUME_PROMPTS.md). Always inspect current GitHub branch, commit differences and exact-commit CI before edits. In ChatGPT, refresh `MTA-Audio-Editor-HANDOFF-GitHub.md` from GitHub after verification; never treat it as the source of truth. If another model cannot access ChatGPT Library, defer this refresh and report it.
