# mta-audio-editor — portable handoff

**UAHP v1.0 • 2026-12-29**

Repository: [desalvo/mta-audio-editor](https://github.com/desalvo/mta-audio-editor)  
Authorized development branch: `main`  
Baseline source commit: [`3e1dd9092e9e2838e036160feb5d8aa80ac79073`](https://github.com/desalvo/mta-audio-editor/commit/3e1dd9092e9e2838e036160feb5d8aa80ac79073).

**[Roadmap · MTA-25](docs/MTA_ROADMAP_IT_EN.md)** · [Checkpoint](docs/DEVELOPMENT_STATUS.md) · [Artist A/B results](docs/ARRANGER_ARTISTS_IT_EN.md#comparison)

On 3e1dd90, all 210 optional references changed the Pop backing on a fixed test tone, with 154 different 24 s results. In Chromium, selecting Toto and applying the suggested style were two separate changes verified by comparing WAV samples. No listening panel or artist recordings. Both README files now show the 37/42 summary above the studio paragraph. The 24 focused checks passed.

Per provare i Toto cerca **Toto** o **1980**. Confronta Pop senza riferimento, Pop con Toto e infine **Usa Arena Rock**. Cambiano le parti di accompagnamento. A stile fisso le note della guida e gli accordi restano invariati. [Prova ripetibile](docs/ARRANGER_ARTISTS_IT_EN.md#comparison).

CodeQL and all eight offline jobs passed on 3e1dd90. The [dependency audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52548132901/job/162583313693) failed. Recheck full CI and the advisory on the new main SHA under MTA-22/08. Nessuna modifica applicativa, pubblicazione o intervento sul server in questo passaggio.

Separate Arranger and Vocal Studio views share the guide. Editable blocks, duets and choirs, 56 styles, 210 optional references, version recall, 24 s previews, installable DSP modules and bilingual illustrated manuals.

Apri **Progetto → Arrangia da guida** o il menu contestuale della traccia, **Audio e AI → Arrangia da guida**. Per canto e clonazione apri **MIDI → MTA Vocal Studio**. In modalità autonoma usa i due pulsanti in alto. I manuali utente e amministratore IT/EN riportano istruzioni e installazione dei pesi alle pagine 3–5. [Catalogo per decennio](docs/ARRANGER_ARTISTS_IT_EN.md).

Prove locali con 1354 test superati e 14 saltati. Prove aggiuntive con banco GM e pesi reali OpenVoice V2 su riferimenti sintetici. Nessuna equivalenza percettiva certificata. Restano i controlli su hardware AMD e voci autorizzate.

0.3.0-r210 PRE-RC; 37 of 42 criteria on 16 December.

Progress: 88.1% — 37/42 equally weighted RC criteria; 4/7 areas; not a new verification.

MTA Vocal Studio preview with IT/EN guide voices, editable MIDI arrangements, six choir modes, 24 s auditions, guarded restyling and optional ACE-Step XL profiles.

Guida vocale o strumentale, 56 stili, anteprima di 24 secondi e aggiornamento delle parti MIDI con protezione delle modifiche manuali. Local CPU and Chromium validation passed 384 targeted checks with one optional bank skipped. Physical ROCm and XL validation are open. Check CI on the containing commit. Earlier [CI](https://github.com/desalvo/mta-audio-editor/actions/runs/50295502871) failed on four UAHP filenames now recognized by the root Markdown test.

**Change style / Cambia stile** keeps lead pitch corrections. **Reload original guide / Ricarica guida originale** reads the source track. Audio and MIDI guide workflows tested in Chromium with a simulated native file bridge. A local stress run passed 800 synthetic cases. [CodeQL on 894f408](https://github.com/desalvo/mta-audio-editor/actions/runs/52530977518) passed. Verify the follow-up commit separately.

**[ACE Music](https://acemusic.ai) V1 Flash** is opt-in for private local use. Validated 24 option combinations on the 0.4.3 Python package. Browser tests used a simulated model. [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52532233315) passed on dc8ddf8. [Dependency audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52532233353/job/162528574459) failed on Pillow 13.0.0. Verify the new full CI separately.

Generazione locale da descrizione o partitura, disattivata all’origine. Nessun servizio commerciale. Restano da provare i pesi reali e la GPU fisica. Il controllo Pillow rimane attivo.

## Authoritative detailed project records
- [docs/ARRANGER_ARTISTS_IT_EN.md](docs/ARRANGER_ARTISTS_IT_EN.md)
- [docs/VOCAL_STUDIO_IT_EN.md](docs/VOCAL_STUDIO_IT_EN.md)
- [docs/RC_TARGETS_20261216_IT_EN.md](docs/RC_TARGETS_20261216_IT_EN.md)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md)
- [docs/RC_EXECUTION_STRATEGY_R210.json](docs/RC_EXECUTION_STRATEGY_R210.json)

## Next steps / Prossimi passi
- **MTA-18, 22, 24** · Check full CI, compare singing candidates on approved IT/EN material and scope explicit meter changes. Keep the 4/4 limit visible.
- **MTA-15/16** · Check the exact implementation SHA, verify the upstream advisory and run both HIP diagnostics before claiming hardware readiness.
- **MTA-01:** Complete A6, F4, F5, F6, G6 according to the existing checklist.
- **MTA-02:** Check exact-commit CI, preserve early/stable publication restrictions and update IT/EN evidence.

- **MTA-04:** Qualify physical ROCm, real vocal and instrumental takes, neural voices and ACE-Step XL.

- **MTA-07/08:** Validate physical Flash runtime and resolve the upstream Pillow finding.

## Continuing work / Riprendere
Follow [AGENTS.md](AGENTS.md), [protocol](.handoff/PROTOCOL.md), [structured state](.handoff/state.json), [tasks](.handoff/tasks.json), [history](.handoff/history.jsonl) and [resume prompts](AI_RESUME_PROMPTS.md). Always inspect current GitHub branch, commit differences and exact-commit CI before edits. In ChatGPT, refresh `MTA-Audio-Editor-HANDOFF-GitHub.md` from GitHub after verification; never treat it as the source of truth. If another model cannot access ChatGPT Library, defer this refresh and report it.
