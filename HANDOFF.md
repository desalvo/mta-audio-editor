# mta-audio-editor — portable handoff

**UAHP v1.0 • 2026-12-29**

Repository: [desalvo/mta-audio-editor](https://github.com/desalvo/mta-audio-editor)  
Authorized development branch: `main`  
Baseline source commit: [`ab1a163a07bceb60c024ddd59b1bf2bcb82c41f5`](https://github.com/desalvo/mta-audio-editor/commit/ab1a163a07bceb60c024ddd59b1bf2bcb82c41f5).

**[MTA-33–38](docs/MTA_ROADMAP_IT_EN.md)** · **38/41 (92.7%)** · [Release gate / Verifiche](docs/R210_RELEASE_CANDIDATE_GATE_IT_EN.md)

**Project → Arrange from guide → Form → Blocks** now supports 9 meters, local tempo, lyric overrides, offline IT/EN directions and section regeneration. Manual chords and explicit melodies take precedence. Check the [reproduction record](docs/validation/r210/rc-music/README.md) for 819 local pytest passes and a standalone Chromium run in both languages.

**Progetto → Arrangia da guida → Struttura → Blocchi**. Manuali IT/EN aggiornati. F6 verificato per i soli file esaminati. Il profilo privato esclude i pesi non approvati. Nessuna equivalenza commerciale o prova ROCm fisica dichiarata. A6 facoltativo. Pillow resta soggetto alla sola eccezione condizionata già autorizzata.

[Previous quality job](https://github.com/desalvo/mta-audio-editor/actions/runs/52557159361/job/162614744209) on a336d02 reported ten failures. Four stale inventories were refreshed on ab1a163. Six failures reproduced locally when legacy tests assumed billable work in the new private default. This checkpoint verifies all three cases through real test databases. 48 additional tests passed locally, 867 total. Verify full CI on the latest HEAD. No changes to production billing, no release or deployment.

## Authoritative detailed project records

- [Private music validation](docs/validation/r210/rc-music/README.md)
- [docs/ARRANGER_ARTISTS_IT_EN.md](docs/ARRANGER_ARTISTS_IT_EN.md)
- [docs/VOCAL_STUDIO_IT_EN.md](docs/VOCAL_STUDIO_IT_EN.md)
- [docs/RC_TARGETS_20261216_IT_EN.md](docs/RC_TARGETS_20261216_IT_EN.md)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md)
- [docs/RC_EXECUTION_STRATEGY_R210.json](docs/RC_EXECUTION_STRATEGY_R210.json)

## Next steps / Prossimi passi

- **MTA-34 / F4** · Verify outstanding external executor and backend identities, including authenticated remote checkpoint rights. The private profile denies unidentified components.
- **MTA-35 / F5** · Check seven installed NC results in the exact HEAD workflow summaries. Source and build checks alone are insufficient.
- **MTA-36 / F6** · Reopen on any change to the installed inventory or its license evidence. Keep unreviewed components excluded.
- **MTA-37 / G6** · Check CI, real HIP, audio and VST hardware. Compare IT/EN synthesis and authorized voices by ear. Plugin compatibility beyond the supported module format remains a separate follow-up.
- **MTA-02:** Check exact-commit CI, preserve early/stable publication restrictions and update IT/EN evidence.

- **MTA-04:** Qualify physical ROCm, real vocal and instrumental takes, neural voices and ACE-Step XL.

- **MTA-07/08:** Validate physical Flash runtime and upgrade Pillow when fixed.

## Continuing work / Riprendere
Follow [AGENTS.md](AGENTS.md), [protocol](.handoff/PROTOCOL.md), [structured state](.handoff/state.json), [tasks](.handoff/tasks.json), [history](.handoff/history.jsonl) and [resume prompts](AI_RESUME_PROMPTS.md). Always inspect current GitHub branch, commit differences and exact-commit CI before edits. In ChatGPT, refresh `MTA-Audio-Editor-HANDOFF-GitHub.md` from GitHub after verification; never treat it as the source of truth. If another model cannot access ChatGPT Library, defer this refresh and report it.
