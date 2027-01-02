# mta-audio-editor — portable handoff

**UAHP v1.0 • 2027-01-02**

Repository: [desalvo/mta-audio-editor](https://github.com/desalvo/mta-audio-editor)  
Authorized development branch: `ci/google-play`
Baseline source commit: [`64088d7f3ad7f6d588a0f342de061847f97f27f4`](https://github.com/desalvo/mta-audio-editor/commit/64088d7f3ad7f6d588a0f342de061847f97f27f4).

## MTA-58 · [Google Play](https://github.com/desalvo/mta-audio-editor/blob/ci/google-play/docs/GOOGLE_PLAY.md) · 2027-01-02

Move the APK installer to direct builds. The Play build requires HTTPS and a server choice. It excludes the external installer, automatic model updates, ONNX Runtime and model weights.

La variante Play chiede di scegliere un server HTTPS al primo avvio. Esclude il programma di installazione APK, gli aggiornamenti automatici dei modelli, ONNX Runtime e i pesi. La distribuzione diretta mantiene il proprio sistema di aggiornamento.

The baseline CI and CodeQL passed for the private scope. Candidate tests passed locally. Verify the Play workflow on this commit. No Play submission or production approval.

## MTA-57 · Xcode 27 · 2027-01-02

Eleven iOS inputs match the historical Apple acceptance. Independently check the Xcode 27 guard, the current manual workflow and the exact two changes to the earlier workflow. The 32 historical checks remain dated. The optional Apple model rights run still requires explicit dispatch.

Undici file iOS coincidono con la prova storica Apple. La verifica separata del workflow manuale ammette solo il nuovo runner e il controllo degli SDK. I 32 risultati storici restano riferiti alla versione provata. Nessuna pubblicazione.

[CI 9875077](https://github.com/desalvo/mta-audio-editor/actions/runs/53228647549/job/164836205226) · The full run on 9875077 stopped at the F4 historical workflow comparison. Repeat full CI with Intel and Apple Silicon installers and the iOS archive. Keep all publication jobs disabled.

Select Xcode 27 on Apple Silicon for the desktop installer, iPhone and iPad archive and optional model rights checks. Verify the architecture and SDKs before compilation. Keep native Intel and its Python 3.12 dependencies. No release or TestFlight submission.

Xcode 27 su Apple Silicon per installer desktop, archivio iPhone e iPad e prove facoltative dei diritti sui modelli. Il controllo verifica architettura e SDK prima della compilazione. Intel conserva il proprio runner con Python 3.12. Nessuna pubblicazione o richiesta TestFlight.

8beb543 passed the native pipeline and server checks. Verify full CI and the Apple archives on this commit. The optional Apple model rights workflow remains manual.

**[MTA-33–56](docs/MTA_ROADMAP_IT_EN.md)** · **Private RC1 · 40/40 software · Final 40/41 (97.6%)** · [Release gate / Verifiche](docs/R210_RELEASE_CANDIDATE_GATE_IT_EN.md)

## MTA-56 · Signed Early repository · 31 December 2026

**IT** · La pubblicazione Flash [a0e2804](https://github.com/desalvo/mta-audio-editor/commit/a0e280457acf8c5770b8ebdc69d6b48ee509b5b9) ha superato le otto prove server. Gli RPM firmati EL9 ed EL10 della matrice 52864660954 contengono tutti gli 11 file Flash controllati. [Pages](https://github.com/desalvo/mta-audio-editor-packages/actions/runs/52867845650) ha respinto il sito da 1.165.453.531 byte. Il limite di 800 MB si applica ai soli DEB Early prima della generazione degli indici. Nessuna modifica ai dati applicativi o agli archivi precedenti.

**EN** · [Previous quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52864660952/job/163654670752) passed 9,721 tests with 130 skips and 78.32% coverage. Two additional local checks passed for eSpeak IT/EN and 128 GM programs after MTA-55. The new push supersedes the earlier installer run. [Previous publication](https://github.com/desalvo/mta-audio-editor/actions/runs/52866130880) failed public verification. Local retention, package, inventory and RC checks passed (113 tests). Verify full CI, all seven desktop packages, signed APT and public EL9/EL10 indexes on the new commit. G6 physical tests and MTA-07 remain open.

## MTA-55 · Private Early · 31 December 2026

**IT** · Da MTA Arranger, aprire **ACE Music V1 Flash**. L’amministratore installa, aggiorna, disattiva o rimuove il runtime con i pesi. Gli account privati confermati, attivi e approvati possono generare. I 56 stili e i 210 riferimenti compilano il prompt in inglese. I cinque preset modificabili e il testo libero conservano bozze distinte nella sessione. **Arrangia** continua a usare il motore MIDI interno.

**EN** · Verified Linux CPU bootstrap and isolated imports, four F4 adapters, authenticated HTTPS replay, eight native source checks, 433 distinct targeted tests including IT/EN Chromium, security inventories and all 11,760 style/reference pairs. Three optional local checks skipped (FluidR3, OpenVoice and eSpeak loader). Browser generation used fixture weights and a capture worker. MTA-07 real weights and G6 hardware/listening remain open. No new locked RC grants or paid use.

[Previous CI](https://github.com/desalvo/mta-audio-editor/actions/runs/52834470826) lacked the cancelled Apple Silicon installer. [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52834470783), [native server](https://github.com/desalvo/mta-audio-editor/actions/runs/52834470820) and [Early](https://github.com/desalvo/mta-audio-editor/actions/runs/52837146970) passed on ab30a3c. Check the new main SHA, seven installed results and signed Early indexes independently. Keep desktop artifacts in Actions. No tag, stable publication or deployment.

## MTA-54 · RC1 · PortAudio · 30 December 2026

**IT** · Corretto l’arresto nel rilevamento dei dispositivi ALSA. Il dispositivo predefinito del laboratorio usa lo stesso cavo virtuale. Superate 12 prove su ciascuna delle due versioni di PortAudio. Restano 40/40 criteri software e 40/41 (97,6%) per la qualifica finale.

**EN** · [The first run](https://github.com/desalvo/mta-audio-editor/actions/runs/52809377296/job/163466886419) passed F4 and stopped before the first duplex callback. Repeat full CI, CodeQL, the server matrix and signed Early verification at the corrected commit. Hardware and listening are due during RC testing.

## MTA-53 · 0.3.0-rc1 · Early · 30 December 2026

**IT** · RC privata non commerciale. I 40 criteri software sono verificati. La qualifica finale resta a **40/41 (97,6%)**. Le prove G6 su interfacce audio e MIDI, GPU ROCm e ascolto iniziano dalla RC1. La CI completa deve ripetere le verifiche software sul commit della candidata.

**EN** · The private RC requires full CI, CodeQL and the native server matrix on the same commit. Check the private candidate report for all seven installed packages. Signed Early server packages use the native server run ID. Confirm the public indexes before upgrading. No stable release, tag change or deployment.

## MTA-52 · G6 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Prove di laboratorio / Lab checks](docs/validation/r210/rc-music/G6.md) · [Misure / Measurements](docs/validation/r210/rc-music/G6.json)

**IT** · Corretto il rilascio del pedale dopo il taglio di una clip, anche in Web MIDI. Tre revisori AI hanno esaminato la sincronizzazione, la voce guida e i plugin VST3. Il cavo virtuale ALSA ha superato 12 prove stereo. G6 richiede ancora dispositivi fisici, ascolto e inferenza ROCm.

**EN** · The MIDI correction passed 162 clock restarts and the offline PCM comparison. The virtual Linux lab, 34 CPU voice probes and real VST3 tests cover software behavior. Repeat the installed checks on the candidate and collect target evidence before closing G6.

## MTA-51 · F4 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Review / Verifica](docs/validation/r210/rc-music/F4.md) · [Evidence / Prove](docs/validation/r210/rc-music/F4.json) · [CI on 291f23e](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423)

**IT** · F4 verificato per il profilo privato non commerciale. I quattro worker ammessi hanno generato risultati reali. Il recupero via HTTPS ha restituito gli stessi byte con una sola esecuzione registrata. ACE-Step e gli altri motori privi di un contratto verificato restano esclusi. La configurazione richiede un inventario locale revisionato e una credenziale dedicata per il collegamento remoto. Resta G6 per le prove fisiche.

**EN** · The private service verifies a fixed interpreter, installed libraries, application sources and FFmpeg. Remote clients require an authenticated execution receipt. The previous revision passed 9,545 tests and all 56 installed desktop checks. Repeat full CI and F5 on this revision before release. Keep F6 bound to its approved assets. DNF Early remains unchanged.

## MTA-50 · 30 December 2026 · PRE-RC · 39/41 (95.1%)

[Windows](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163015418470) · [Intel Mac](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985537) · [Apple Silicon](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985898) · [Quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/162995222445) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945528) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945524)

**IT** · Su `cb1343b` il test VST3 ha elaborato l’audio su Windows, poi si è fermato sulla chiave `input_gain`. La versione Windows espone il nome con l’unità in dB. Il controllo ora seleziona un solo guadagno d’ingresso e verifica il valore iniziale, la modifica e il ripristino. La prova è riuscita su Mac Intel e Apple Silicon. Verificare la nuova CI completa su main.

**EN** · Quality passed 9,540 tests with 130 skips and 78.42% coverage. CodeQL and eight server jobs passed. The Windows failure prevented a new installer matrix on this revision. The last complete F5 result remains 28910d2. Hardware checks and external model identity remain open. No publication or deployment.

## MTA-46–48 · 30 December 2026 · PRE-RC · 39/41 (95.1%)

[CI · 28910d2](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197) · [F5](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197/job/162994455582) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264468) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264251) · [Evidence / Prove](docs/validation/r210/rc-music/README.md)

**IT** · F5 verificato sul commit `28910d2`. I sette pacchetti installati hanno superato 56 controlli. La CI completa ha superato 9.441 test con 130 esclusioni e il 78,30% di copertura. Il nuovo codice ricontrolla i permessi nel processo di rendering e di conversione vocale. Le prove audio e MIDI in laboratorio lasciano aperto G6. DNF Early EL9/EL10 offre ancora `r52602128723.a1` da `a7f8026`.

**EN** · Check the latest main run separately. The new CI requires CHOW Tape processing and state restoration on both Mac architectures and Windows. F4 still requires external runtime and model identity checks. The fresh OpenVoice dependency tree was rejected by the locked profile. G6 still requires physical routing, MIDI and ROCm work. No release, publication or deployment.

## MTA-43–45 · 30 December 2026 · PRE-RC · 38/41 (92.7%)

[CI · 0ef659b](https://github.com/desalvo/mta-audio-editor/actions/runs/52612414035) · [Installed packages / Installer](docs/validation/r210/rc-music/native-0ef659b.json) · [Reproduction / Verifica](docs/validation/r210/rc-music/README.md)

**IT** · La CI precedente ha superato 9.392 test con 130 esclusioni e il 78,30% di copertura. Il primo tentativo documenta 48 verifiche su sei installer. Entrambi i tentativi si sono fermati per indisponibilità dei runner Apple ARM64 e per i codici di controllo nel log Windows. La CI ora raccoglie i risultati da file JSON e usa macOS 26 per Apple Silicon e iOS. Il client verifica che l’audio recuperato corrisponda al lavoro completato e che il profilo resti valido. Sei prove locali con Surge XT sono ora obbligatorie nella CI completa.

**EN** · Check the latest main push before qualifying the candidate. F4 remains open for external runtime identities, F5 needs all seven installed packages on one commit and G6 needs physical audio and ROCm results. The latest signed Early packages for EL9 and EL10 are still r52602128723.a1 from a7f8026. This development cycle does not publish or deploy.

## MTA-42 · Audio desktop / Desktop audio · 29 December 2026

[Audio tests / Prove audio](docs/validation/r210/rc-music/native-audio.json) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260497) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260477) · [Audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260505/job/162798563239)

**IT** · Il desktop rifiutava la versione 0.5.6 di sounddevice inclusa nell’installer. Il controllo ora ammette 0.5.5 e 0.5.6. Il motore C++ ha completato tre cicli per versione a 48 kHz con PortAudio e ALSA virtuale. La CI Linux verifica il flusso su x64 e ARM64. Il server Early resta alla build firmata `r52602128723.a1`.

**EN** · The Linux lab loaded CHOW Tape Model and Surge XT using the VST3 hosts extracted from the two verified server RPMs. The EL9 host suite passed 68 tests and the EL10 host suite passed 44. Each skipped the native plugin window. Both ran on Debian. Results overlap and cover different selections. G6 still needs physical targets.

## MTA-39–41 · 29 December 2026 · PRE-RC · 38/41 (92.7%)

[Signed Early indexes](https://github.com/desalvo/mta-audio-editor/actions/runs/52604133985) · [Server validation](https://github.com/desalvo/mta-audio-editor/actions/runs/52602128723) · [Quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52602129048/job/162770768853) · [Evidence / Prove](docs/validation/r210/rc-music/README.md)

**IT** · Gli indici firmati EL9 ed EL10 offrono la build Early `r52602128723.a1` da `a7f8026`. La CI di quel commit ha superato 9.350 test, con 130 saltati e copertura del 78,27%. Questo aggiornamento successivo controlla i pesi ammessi dal profilo privato, verifica le risposte HTTPS anche durante il recupero e raccoglie i risultati degli installer per singolo commit. Il server dell’utente resta invariato.

**EN** · The signed RPMs are from `a7f8026`. Later changes require the new CI results. Five installed targets on `83e712e` passed, with both macOS checks incomplete. Keep F4 open for remaining execution identities, F5 for all seven installed packages on one candidate and G6 for real ROCm, audio and VST targets. The separate ONNX test grants no additional F6 rights. A6 remains optional.

**Project → Arrange from guide → Form → Blocks** now supports 9 meters, local tempo, lyric overrides, offline IT/EN directions and section regeneration. Manual chords and explicit melodies take precedence. Check the [reproduction record](docs/validation/r210/rc-music/README.md) for 819 local pytest passes and a standalone Chromium run in both languages.

**Progetto → Arrangia da guida → Struttura → Blocchi**. Manuali IT/EN aggiornati. F6 verificato per i soli file esaminati. Il profilo privato esclude i pesi non approvati. Nessuna equivalenza commerciale o prova ROCm fisica dichiarata. A6 facoltativo. Pillow resta soggetto alla sola eccezione condizionata già autorizzata.

[Previous quality job](https://github.com/desalvo/mta-audio-editor/actions/runs/52557159361/job/162614744209) on a336d02 reported ten failures. Four stale inventories were refreshed on ab1a163. Six failures reproduced locally when legacy tests assumed billable work in the new private default. This checkpoint verifies all three cases through real test databases. 48 additional tests passed locally, 867 total. Verify full CI on the latest HEAD. No changes to production billing, no release or deployment.

## MTA-39 · DNF Early · 2026-12-29

[Upgrade from DNF / Aggiornamento via DNF](scripts/server_packages/README.md) · [Baseline CI](https://github.com/desalvo/mta-audio-editor/actions/runs/52566672261) · [Server validation](https://github.com/desalvo/mta-audio-editor/actions/workflows/server-native-runtime-validation.yml) · [Publication](https://github.com/desalvo/mta-audio-editor/actions/workflows/server-pages-publish.yml)

**EN** · The public signed EL9 and EL10 indexes were verified for r52602128723.a1. No stable release or deployment. On 83e712e the full test job passed 9,350 tests, with 130 skipped and 78.27% coverage. F5 passed eight checks per installed package on Windows x64 and Linux x64 and ARM64 in DEB and RPM format. The RPM runs used Ubuntu dependencies. Apple checks remained incomplete. Recheck all installers on the candidate commit.

**IT** · Il test su 56 stili e 210 profili con una nota sintetica, assolo di sax e ritornello con accordi manuali ha verificato 11.760 esportazioni. Ogni stile produce 153 o 154 sequenze MIDI distinte tra i profili. Con i Toto si ottengono 56 esecuzioni diverse sui 56 stili. Melodia guida e accordi manuali conservati. La qualità artistica richiede ascolto. F4, F5 e G6 restano aperti. Il canale Early non aggiorna automaticamente il server dell’utente.

## Authoritative detailed project records

- [Private music validation](docs/validation/r210/rc-music/README.md)
- [docs/ARRANGER_ARTISTS_IT_EN.md](docs/ARRANGER_ARTISTS_IT_EN.md)
- [docs/VOCAL_STUDIO_IT_EN.md](docs/VOCAL_STUDIO_IT_EN.md)
- [docs/RC_TARGETS_20261216_IT_EN.md](docs/RC_TARGETS_20261216_IT_EN.md)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md)
- [docs/RC_EXECUTION_STRATEGY_R210.json](docs/RC_EXECUTION_STRATEGY_R210.json)

## Next steps / Prossimi passi

- **MTA-34 / F4** · Repeat the private worker lab and review any additional runtime or checkpoint before enabling it.
- **MTA-35 / F5** · Check seven installed NC results in the exact HEAD workflow summaries. Source and build checks alone are insufficient.
- **MTA-36 / F6** · Reopen on any change to the installed inventory or its license evidence. Keep unreviewed components excluded.
- **MTA-37 / G6** · Check CI, real HIP, audio and VST hardware. Compare IT/EN synthesis and authorized voices by ear. Plugin compatibility beyond the supported module format remains a separate follow-up.
- **MTA-02:** Check exact-commit CI, preserve early/stable publication restrictions and update IT/EN evidence.

- **MTA-04:** Qualify physical ROCm, real vocal and instrumental takes, neural voices and ACE-Step XL.

- **MTA-07/08:** Validate physical Flash runtime and upgrade Pillow when fixed.

## Continuing work / Riprendere
Follow [AGENTS.md](AGENTS.md), [protocol](.handoff/PROTOCOL.md), [structured state](.handoff/state.json), [tasks](.handoff/tasks.json), [history](.handoff/history.jsonl) and [resume prompts](AI_RESUME_PROMPTS.md). Always inspect current GitHub branch, commit differences and exact-commit CI before edits. In ChatGPT, refresh `MTA-Audio-Editor-HANDOFF-GitHub.md` from GitHub after verification; never treat it as the source of truth. If another model cannot access ChatGPT Library, defer this refresh and report it.
