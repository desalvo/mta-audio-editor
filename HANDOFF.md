# mta-audio-editor — portable handoff

**UAHP v1.0 • 2026-12-29**

Repository: [desalvo/mta-audio-editor](https://github.com/desalvo/mta-audio-editor)  
Authorized development branch: `main`  
Baseline source commit: [`bdb6a0732625915dda7d4f90a670811aafecad8c`](https://github.com/desalvo/mta-audio-editor/commit/bdb6a0732625915dda7d4f90a670811aafecad8c).

**[MTA-26–32](docs/MTA_ROADMAP_IT_EN.md)** · **37/41 (90.2%)** · [Scope / Perimetro](docs/R210_RELEASE_CANDIDATE_GATE_IT_EN.md)

A6 is optional for RC and production. Risk accepted only for unfixed CVE-2026-137940 on Pillow 13.0.0. Strict audit checked against live package data. 76 focused tests passed.

A6 facoltativo e non verificato. Restano F4, F5, F6 e G6. Verificare la CI sul nuovo commit. La prova reale di pip-audit 2.10.1 ha indicato zero versioni corrette. Il rischio resta visibile e sarà rivalutato automaticamente. Nessun pagamento o rilascio attivato.

**Arranger → Form → Blocks** now offers manual or inferred chords, section-specific melodies and 33 instruments for solos or fills. Local statistical AI is the default. Original patterns are explicit or automatic on rejected takes. Artist production and genre are independent. Separate Arranger and Vocal Studio views share the guide. Editable blocks, duets and choirs, 56 styles, 210 optional references, version recall, 24 s previews, installable DSP modules and bilingual illustrated manuals.

Apri **Progetto → Arrangia da guida** o il menu contestuale della traccia, **Audio e AI → Arrangia da guida**. Per canto e clonazione apri **MIDI → MTA Vocal Studio**. In modalità autonoma usa i due pulsanti in alto. In **Struttura → Blocchi** usa **+ Assolo** o **Fraseggio strumentale**. Lascia vuoti gli accordi per il calcolo locale senza pesi. Manuali IT/EN, utente pagine 3–6 e amministratore 3–5. [Catalogo per decennio](docs/ARRANGER_ARTISTS_IT_EN.md).

In questo ciclo 81 test mirati superati. Verificate 1.848 combinazioni di strumento e stile, confronto Pop fra 210 riferimenti, ripristino di 9 blocchi in MTA e prova standalone IT/EN con 10 blocchi. Le prove precedenti con 1.354 test superati e 14 saltati appartengono alla versione precedente. Prove aggiuntive con banco GM e pesi reali OpenVoice V2 su riferimenti sintetici. Nessuna equivalenza percettiva certificata. Restano i controlli su hardware AMD e voci autorizzate.

Release remains blocked. Baseline bdb6a07 passed the [audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52552858337/job/162599715408), [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52552858293) and [offline matrix](https://github.com/desalvo/mta-audio-editor/actions/runs/52552858429). Recheck full CI on the current SHA. Flash remains opt-in and requires real weights for qualification.

## Authoritative detailed project records
- [docs/ARRANGER_ARTISTS_IT_EN.md](docs/ARRANGER_ARTISTS_IT_EN.md)
- [docs/VOCAL_STUDIO_IT_EN.md](docs/VOCAL_STUDIO_IT_EN.md)
- [docs/RC_TARGETS_20261216_IT_EN.md](docs/RC_TARGETS_20261216_IT_EN.md)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md)
- [docs/RC_EXECUTION_STRATEGY_R210.json](docs/RC_EXECUTION_STRATEGY_R210.json)

## Next steps / Prossimi passi

- **MTA-30** · Check the final full CI and retry only if needed. Review actual performances on authorized material. MIDI, preset and PCM comparisons establish behavior only.
- **MTA-18, 22, 24** · Check full CI, compare singing candidates on approved IT/EN material and scope explicit meter changes. Keep the 4/4 limit visible.
- **MTA-15/16** · Check the exact implementation SHA, verify the upstream advisory and run both HIP diagnostics before claiming hardware readiness.
- **MTA-01:** Complete F4, F5, F6, G6 according to the existing checklist.
- **MTA-02:** Check exact-commit CI, preserve early/stable publication restrictions and update IT/EN evidence.

- **MTA-04:** Qualify physical ROCm, real vocal and instrumental takes, neural voices and ACE-Step XL.

- **MTA-07/08:** Validate physical Flash runtime and upgrade Pillow when fixed.

## Continuing work / Riprendere
Follow [AGENTS.md](AGENTS.md), [protocol](.handoff/PROTOCOL.md), [structured state](.handoff/state.json), [tasks](.handoff/tasks.json), [history](.handoff/history.jsonl) and [resume prompts](AI_RESUME_PROMPTS.md). Always inspect current GitHub branch, commit differences and exact-commit CI before edits. In ChatGPT, refresh `MTA-Audio-Editor-HANDOFF-GitHub.md` from GitHub after verification; never treat it as the source of truth. If another model cannot access ChatGPT Library, defer this refresh and report it.
