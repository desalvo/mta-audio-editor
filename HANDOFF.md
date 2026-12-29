# mta-audio-editor — portable handoff

**UAHP v1.0 • 2026-12-29**

Repository: [desalvo/mta-audio-editor](https://github.com/desalvo/mta-audio-editor)  
Authorized development branch: `main`  
Baseline source commit: [`6cc18f44b2c7a4609614a9f1f86fce49a7b04574`](https://github.com/desalvo/mta-audio-editor/commit/6cc18f44b2c7a4609614a9f1f86fce49a7b04574).

**[MTA-26–30](docs/MTA_ROADMAP_IT_EN.md)** · **37/41 (90.2%)** · [Scope / Perimetro](docs/R210_RELEASE_CANDIDATE_GATE_IT_EN.md)

A6 is optional for RC and production. Risk accepted only for unfixed CVE-2026-137940 on Pillow 13.0.0. Strict audit checked against live package data. 76 focused tests passed. Solo sections in progress.

A6 facoltativo e non verificato. Restano F4, F5, F6 e G6. Verificare la CI sul nuovo commit. La prova reale di pip-audit 2.10.1 ha indicato zero versioni corrette. Il rischio resta visibile e sarà rivalutato automaticamente. Nessun pagamento o rilascio attivato.

Separate Arranger and Vocal Studio views share the guide. Editable blocks, duets and choirs, 56 styles, 210 optional references, version recall, 24 s previews, installable DSP modules and bilingual illustrated manuals.

Apri **Progetto → Arrangia da guida** o il menu contestuale della traccia, **Audio e AI → Arrangia da guida**. Per canto e clonazione apri **MIDI → MTA Vocal Studio**. In modalità autonoma usa i due pulsanti in alto. I manuali utente e amministratore IT/EN riportano istruzioni e installazione dei pesi alle pagine 3–5. [Catalogo per decennio](docs/ARRANGER_ARTISTS_IT_EN.md).

Prove locali con 1354 test superati e 14 saltati. Prove aggiuntive con banco GM e pesi reali OpenVoice V2 su riferimenti sintetici. Nessuna equivalenza percettiva certificata. Restano i controlli su hardware AMD e voci autorizzate.

Release remains blocked. [Previous audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52551307461/job/162594298821). Flash remains opt-in and requires real weights for qualification.

## Authoritative detailed project records
- [docs/ARRANGER_ARTISTS_IT_EN.md](docs/ARRANGER_ARTISTS_IT_EN.md)
- [docs/VOCAL_STUDIO_IT_EN.md](docs/VOCAL_STUDIO_IT_EN.md)
- [docs/RC_TARGETS_20261216_IT_EN.md](docs/RC_TARGETS_20261216_IT_EN.md)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md)
- [docs/RC_EXECUTION_STRATEGY_R210.json](docs/RC_EXECUTION_STRATEGY_R210.json)

## Next steps / Prossimi passi
- **MTA-18, 22, 24** · Check full CI, compare singing candidates on approved IT/EN material and scope explicit meter changes. Keep the 4/4 limit visible.
- **MTA-15/16** · Check the exact implementation SHA, verify the upstream advisory and run both HIP diagnostics before claiming hardware readiness.
- **MTA-01:** Complete F4, F5, F6, G6 according to the existing checklist.
- **MTA-02:** Check exact-commit CI, preserve early/stable publication restrictions and update IT/EN evidence.

- **MTA-04:** Qualify physical ROCm, real vocal and instrumental takes, neural voices and ACE-Step XL.

- **MTA-07/08:** Validate physical Flash runtime and upgrade Pillow when fixed.

## Continuing work / Riprendere
Follow [AGENTS.md](AGENTS.md), [protocol](.handoff/PROTOCOL.md), [structured state](.handoff/state.json), [tasks](.handoff/tasks.json), [history](.handoff/history.jsonl) and [resume prompts](AI_RESUME_PROMPTS.md). Always inspect current GitHub branch, commit differences and exact-commit CI before edits. In ChatGPT, refresh `MTA-Audio-Editor-HANDOFF-GitHub.md` from GitHub after verification; never treat it as the source of truth. If another model cannot access ChatGPT Library, defer this refresh and report it.
