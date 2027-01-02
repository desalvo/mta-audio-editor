# MTA · Roadmap / Piano di sviluppo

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

**2027-01-02 · main · baseline 9875077** · [Handoff](../HANDOFF.md) · [Vocal Studio](VOCAL_STUDIO_IT_EN.md) · [RC1 · 40/40 software · 40/41 final](R210_RELEASE_CANDIDATE_GATE_IT_EN.md)

Resume here after verifying the current branch, handoff, tests and open issues. Update this document and .handoff together on each checkpoint. The r210 acceptance score is historical and does not measure feature parity.

Ripartire da questa pagina dopo aver verificato ramo, handoff, test e attività aperte. Aggiornare roadmap e handoff insieme a ogni passaggio. I criteri RC storici restano separati dalle nuove funzioni.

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

[Prove di laboratorio / Lab checks](validation/r210/rc-music/G6.md) · [Misure / Measurements](validation/r210/rc-music/G6.json)

**IT** · Corretto il rilascio del pedale dopo il taglio di una clip, anche in Web MIDI. Tre revisori AI hanno esaminato la sincronizzazione, la voce guida e i plugin VST3. Il cavo virtuale ALSA ha superato 12 prove stereo. G6 richiede ancora dispositivi fisici, ascolto e inferenza ROCm.

**EN** · The MIDI correction passed 162 clock restarts and the offline PCM comparison. The virtual Linux lab, 34 CPU voice probes and real VST3 tests cover software behavior. Repeat the installed checks on the candidate and collect target evidence before closing G6.

## MTA-51 · F4 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Review / Verifica](validation/r210/rc-music/F4.md) · [Evidence / Prove](validation/r210/rc-music/F4.json) · [CI on 291f23e](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423)

**IT** · F4 verificato per il profilo privato non commerciale. I quattro worker ammessi hanno generato risultati reali. Il recupero via HTTPS ha restituito gli stessi byte con una sola esecuzione registrata. ACE-Step e gli altri motori privi di un contratto verificato restano esclusi. La configurazione richiede un inventario locale revisionato e una credenziale dedicata per il collegamento remoto. Resta G6 per le prove fisiche.

**EN** · The private service verifies a fixed interpreter, installed libraries, application sources and FFmpeg. Remote clients require an authenticated execution receipt. The previous revision passed 9,545 tests and all 56 installed desktop checks. Repeat full CI and F5 on this revision before release. Keep F6 bound to its approved assets. DNF Early remains unchanged.

## MTA-50 · 30 December 2026 · PRE-RC · 39/41 (95.1%)

[Windows](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163015418470) · [Intel Mac](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985537) · [Apple Silicon](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985898) · [Quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/162995222445) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945528) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945524)

**IT** · Su `cb1343b` il test VST3 ha elaborato l’audio su Windows, poi si è fermato sulla chiave `input_gain`. La versione Windows espone il nome con l’unità in dB. Il controllo ora seleziona un solo guadagno d’ingresso e verifica il valore iniziale, la modifica e il ripristino. La prova è riuscita su Mac Intel e Apple Silicon. Verificare la nuova CI completa su main.

**EN** · Quality passed 9,540 tests with 130 skips and 78.42% coverage. CodeQL and eight server jobs passed. The Windows failure prevented a new installer matrix on this revision. The last complete F5 result remains 28910d2. Hardware checks and external model identity remain open. No publication or deployment.

## MTA-46–48 · 30 December 2026 · PRE-RC · 39/41 (95.1%)

[CI · 28910d2](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197) · [F5](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197/job/162994455582) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264468) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264251) · [Evidence / Prove](validation/r210/rc-music/README.md)

**IT** · F5 verificato sul commit `28910d2`. I sette pacchetti installati hanno superato 56 controlli. La CI completa ha superato 9.441 test con 130 esclusioni e il 78,30% di copertura. Il nuovo codice ricontrolla i permessi nel processo di rendering e di conversione vocale. Le prove audio e MIDI in laboratorio lasciano aperto G6. DNF Early EL9/EL10 offre ancora `r52602128723.a1` da `a7f8026`.

**EN** · Check the latest main run separately. The new CI requires CHOW Tape processing and state restoration on both Mac architectures and Windows. F4 still requires external runtime and model identity checks. The fresh OpenVoice dependency tree was rejected by the locked profile. G6 still requires physical routing, MIDI and ROCm work. No release, publication or deployment.

## MTA-43–45 · 30 December 2026 · PRE-RC · 38/41 (92.7%)

[CI · 0ef659b](https://github.com/desalvo/mta-audio-editor/actions/runs/52612414035) · [Installed packages / Installer](validation/r210/rc-music/native-0ef659b.json) · [Reproduction / Verifica](validation/r210/rc-music/README.md)

**IT** · La CI precedente ha superato 9.392 test con 130 esclusioni e il 78,30% di copertura. Il primo tentativo documenta 48 verifiche su sei installer. Entrambi i tentativi si sono fermati per indisponibilità dei runner Apple ARM64 e per i codici di controllo nel log Windows. La CI ora raccoglie i risultati da file JSON e usa macOS 26 per Apple Silicon e iOS. Il client verifica che l’audio recuperato corrisponda al lavoro completato e che il profilo resti valido. Sei prove locali con Surge XT sono ora obbligatorie nella CI completa.

**EN** · Check the latest main push before qualifying the candidate. F4 remains open for external runtime identities, F5 needs all seven installed packages on one commit and G6 needs physical audio and ROCm results. The latest signed Early packages for EL9 and EL10 are still r52602128723.a1 from a7f8026. This development cycle does not publish or deploy.

## MTA-42 · Audio desktop / Desktop audio · 29 December 2026

[Audio tests / Prove audio](validation/r210/rc-music/native-audio.json) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260497) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260477) · [Audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260505/job/162798563239)

**IT** · Il desktop rifiutava la versione 0.5.6 di sounddevice inclusa nell’installer. Il controllo ora ammette 0.5.5 e 0.5.6. Il motore C++ ha completato tre cicli per versione a 48 kHz con PortAudio e ALSA virtuale. La CI Linux verifica il flusso su x64 e ARM64. Il server Early resta alla build firmata `r52602128723.a1`.

**EN** · The Linux lab loaded CHOW Tape Model and Surge XT using the VST3 hosts extracted from the two verified server RPMs. The EL9 host suite passed 68 tests and the EL10 host suite passed 44. Each skipped the native plugin window. Both ran on Debian. Results overlap and cover different selections. G6 still needs physical targets.

## MTA-39–41 · 29 December 2026 · PRE-RC · 38/41 (92.7%)

[Signed Early indexes](https://github.com/desalvo/mta-audio-editor/actions/runs/52604133985) · [Server validation](https://github.com/desalvo/mta-audio-editor/actions/runs/52602128723) · [Quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52602129048/job/162770768853) · [Evidence / Prove](validation/r210/rc-music/README.md)

**IT** · Gli indici firmati EL9 ed EL10 offrono la build Early `r52602128723.a1` da `a7f8026`. La CI di quel commit ha superato 9.350 test, con 130 saltati e copertura del 78,27%. Questo aggiornamento successivo controlla i pesi ammessi dal profilo privato, verifica le risposte HTTPS anche durante il recupero e raccoglie i risultati degli installer per singolo commit. Il server dell’utente resta invariato.

**EN** · The signed RPMs are from `a7f8026`. Later changes require the new CI results. Five installed targets on `83e712e` passed, with both macOS checks incomplete. Keep F4 open for remaining execution identities, F5 for all seven installed packages on one candidate and G6 for real ROCm, audio and VST targets. The separate ONNX test grants no additional F6 rights. A6 remains optional.

## MTA-39 · DNF Early · 2026-12-29

[Upgrade from DNF / Aggiornamento via DNF](../scripts/server_packages/README.md) · [Baseline CI](https://github.com/desalvo/mta-audio-editor/actions/runs/52566672261) · [Server validation](https://github.com/desalvo/mta-audio-editor/actions/workflows/server-native-runtime-validation.yml) · [Publication](https://github.com/desalvo/mta-audio-editor/actions/workflows/server-pages-publish.yml)

**EN** · The public signed EL9 and EL10 indexes were verified for r52602128723.a1. No stable release or deployment. On 83e712e the full test job passed 9,350 tests, with 130 skipped and 78.27% coverage. F5 passed eight checks per installed package on Windows x64 and Linux x64 and ARM64 in DEB and RPM format. The RPM runs used Ubuntu dependencies. Apple checks remained incomplete. Recheck all installers on the candidate commit.

**IT** · Il test su 56 stili e 210 profili con una nota sintetica, assolo di sax e ritornello con accordi manuali ha verificato 11.760 esportazioni. Ogni stile produce 153 o 154 sequenze MIDI distinte tra i profili. Con i Toto si ottengono 56 esecuzioni diverse sui 56 stili. Melodia guida e accordi manuali conservati. La qualità artistica richiede ascolto. F4, F5 e G6 restano aperti. Il canale Early non aggiorna automaticamente il server dell’utente.

## Vocal Studio · f6cd484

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

- MTA-01/02 · Physical G6 checks, F5 repeat and exact-commit CI. No release without separate authorization.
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

## Current cycle · MTA Arranger / Ciclo corrente · MTA Arranger · 2026-12-29

Baseline f6cd484. Python audit blocked by Pillow CVE-2026-137940, CodeQL passed. Track the [full run](https://github.com/desalvo/mta-audio-editor/actions/runs/52541282249).

| ID | Deliverable / Risultato | Acceptance / Verifica | State |
| --- | --- | --- | --- |
| MTA-17 | Entry points / Percorsi di accesso | Verify server, desktop, standalone, manual HTML and PDF in English and Italian | Done |
| MTA-18 | Voice quality / Qualità vocale | Compare IT/EN score synthesis, identity and available public models with evidence | In progress |
| MTA-19 | Dynamic plugins / Plugin dinamici | Inventory native VST3, built-ins and external engines. Add a versioned GUI install and remove flow | Done |
| MTA-20 | Arrangement blocks / Blocchi musicali | Editable song sequence, instruments, lead, duet and choir. Preview, export, persistence and recall | Done |
| MTA-21 | Mozart AI and AI Music Factory | Check public features and implement useful local equivalents without paid calls | Done |
| MTA-22 | Validation / Collaudo | Browser workflows, regression suite, manual rendering, CI and handoff | In progress |
| MTA-23 | Styles and references / Stili e riferimenti | Extend arrangements from the 1960s to today. Search by decade and name, optional production changes, no artist vocal imitation | Done |

### Evidence and follow-up / Evidenze e ripresa

- **MTA-17, 19, 20, 21, 23** · [Instructions](VOCAL_STUDIO_IT_EN.md), [artist list](ARRANGER_ARTISTS_IT_EN.md), [browser test](../tests/test_arranger_blocks.py), [DSP modules](../tests/test_studio_extensions.py). The artist list is a set of editorial references, with no samples or impersonation. The built-in filters and sequencer remain part of MTA. Only reviewed DSP modules and supported VST3 packages have an installation lifecycle.
- **MTA-18** · [Model review](VOCAL_STUDIO_IT_EN.md). Compare LAION MIDI Singing, SoulX-Singer and FreeSVC after license and interpreter checks. No demonstrated Verse/Solo parity. Test IT and EN on authorized recordings and physical HIP under MTA-16.
- **MTA-22** · 1354 passed, 14 skipped locally. Two separate optional tests used real GM and OpenVoice V2 assets. Inspect the new main workflow, CodeQL and native offline jobs. [Pillow advisory](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9) remains open. Check for a patched release and keep the audit enabled.
- **MTA-24** · Meter, local tempo and offline section directions implemented in MTA-33. Broader plugin compatibility remains separate.

Percorso verificato su account web non amministratore in un server di prova, interfaccia desktop simulata e modalità autonoma. Per iniziare aprire **Progetto → Arrangia da guida**. Per la parte vocale usare **MIDI → MTA Vocal Studio**. [Manuali e collaudi](DEVELOPMENT_STATUS.md). Nessuna pubblicazione o modifica al server. Restano aperti CI, voci reali, ROCm fisico, Flash e confronto percettivo.

### 29 December 2026 · Artist preview and RC checks / Anteprime e verifica RC

- **MTA-25** · [Results and reproduction steps](ARRANGER_ARTISTS_IT_EN.md#comparison). With the same synthetic guide in Pop, the 210 choices produced 154 different 24 s previews. Chromium verified Toto with the current style and with Arena Rock. The lead stayed fixed. No artist recording was used.
- **MTA-25** · [Risultati e istruzioni](ARRANGER_ARTISTS_IT_EN.md#comparison). A parità di guida sintetica in Pop i 210 riferimenti hanno prodotto 154 anteprime diverse. Provati i Toto mantenendo lo stile e adottando Arena Rock. Melodia invariata. Nessuna registrazione di artisti.
- **MTA-01/02/08** · [RC evidence](RC_TARGETS_20261216_IT_EN.md) unchanged at 37/42. The [Python audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52548132901/job/162583313693) failed on 3e1dd90. Review CI on the follow-up commit. La verifica del riepilogo nei README lascia invariati i criteri e il punteggio. Il rilascio resta bloccato.

## 29 December 2026 · Solo sections and release scope / Assoli e requisiti di rilascio

- **MTA-26** · Instrument solos with optional dedicated guide, original generator, per-section chords and MIDI tracks. Assoli con guida facoltativa, generatore originale, accordi per sezione e tracce MIDI.
- **MTA-27** · Keep the selected artist across global and local styles. Verificati i Toto in Ballad e Arena Rock, con ritmica del genere o combinata.
- **MTA-28** · A6 sandbox testing is optional for RC and production. Keep the payment integrations and account controls. A6 facoltativo per RC e produzione. Mantenere i controlli sui pagamenti.
- **MTA-29** · Conditional risk acceptance for the unpatched Pillow advisory only. Rivalutare a ogni audit e bloccare nuovamente quando è disponibile una correzione.
- **MTA-30** · IT/EN manuals, project and standalone tests, CI and handoff. Manuali IT/EN, collaudo nel progetto e in modalità autonoma, CI e ripresa.
- **MTA-31** · Editable chords and optional independent melody on every section, including Break. Accordi e melodia facoltativa su ogni blocco, inclusi introduzione, strofa, pre-ritornello, ritornello, ponte, break, strumentale, assolo e coda.
- **MTA-32** · Default local statistical AI for harmonic inference and original phrases, guided by the section, melody, artist profile and style. Automatic quality checks with explicit or fallback original patterns. IA statistica locale per armonie e frasi originali, con controllo del risultato e pattern espliciti o di riserva.

### MTA-26–32 · Local verification / Verifiche locali

- **MTA-26, 27, 31, 32** · Implemented in both views. [Worker tests](../tests/arranger_solos.cjs) cover 33 instruments × 56 styles, 9 section roles, manual overrides, guidance, generative fallback and MIDI. [Project tests](../tests/test_arranger_blocks.py) cover publication and recall. Modifiche indipendenti in ogni blocco, con 32 varianti per assoli e fraseggi. [Istruzioni IT/EN](VOCAL_STUDIO_IT_EN.md).
- **MTA-28/29** · [Scope and risk](R210_RELEASE_CANDIDATE_GATE_IT_EN.md) on bdb6a07. [Dependency audit passed](https://github.com/desalvo/mta-audio-editor/actions/runs/52552858337/job/162599715408). Quattro criteri ancora aperti. Il 37/42 sopra è il dato storico prima del cambio di perimetro.
- **MTA-30** · IT/EN HTML and PDF updated, user p. 5 and administrator p. 3. 81 targeted checks passed locally. Resta da controllare la CI sul commit finale. Valutazione di ascolto, ROCm fisico, metrica diversa da 4/4 e prove Flash con pesi reali restano separati.

## 29 December 2026 · Musical development and RC checks / Sviluppo musicale e verifiche RC

- MTA-33 · Meter changes, regeneration and editable musical direction per section / Cambi di metro, rigenerazione e indicazioni musicali per sezione.
- MTA-34 · F4, verify interpreter, dependencies, assets, external executors and ACE admission / Verificare identità dei runtime, risorse e percorsi ACE.
- MTA-35 · F5, test installed native applications in local and remote private modes and failure paths / Applicazioni installate, modalità NC locale e remota, errori.
- MTA-36 · F6, independent review of optional installed weights and banks with digest checks and exclusions / Doppia revisione indipendente di pesi e banchi, integrità ed esclusioni.
- MTA-37 · Reproducible musical acceptance, IT/EN instructions and full CI. Physical GPU/audio remain G6 / Prove musicali riproducibili, guide IT/EN e CI. GPU fisica e hardware audio restano in G6.

### MTA-33–37 · 38/41 · 92.7% · PRE-RC

- **MTA-33** · Done for the local score engine. All nine section types support meter, tempo, independent lyrics, IT/EN keyword directions and repeatable variants. Nine meters, 40–240 quarter notes per minute. Integrated publication and recall, standalone presets, WAV audition, MIDI and ABC tested. [Guide / Istruzioni](VOCAL_STUDIO_IT_EN.md).
- **MTA-34** · F4 remains open. Private profile admission and runtime pinning tested. Complete identity checks for the remaining external interpreters, backend libraries and remote checkpoints.
- **MTA-35** · F5 remains open. Eight source checks passed. Require seven installed results in Actions on the same candidate SHA.
- **MTA-36** · F6 verified only for the reviewed private inventory. Reopen for any new component, changed bytes or rights. [Two reviews, scope and instructions](validation/r210/rc-music/README.md).
- **MTA-37** · 819 local pytest passes across six suites. Inspect the new full CI, including packaging, before claiming acceptance. Physical GPU, VST and audio stay in G6.

**IT.** Metro, tempo, testo e varianti sono nel pannello Blocchi. F6 è verificato solo per OpenVoice V2 e FluidR3 GM dell’installazione privata ispezionata. Restano F4 per la copertura di tutti gli esecutori, F5 per le app installate e G6 per l’hardware. Per la prossima sessione controllare la CI del commit corrente, le sette prove di installazione e le impronte delle risorse prima di estendere il profilo.

### MTA-38 · Non-commercial regression / Regressione non commerciale

48 additional tests passed after reproducing the remaining six quality failures on ab1a163. The application remains private by default. Isolated tests activate cost recovery explicitly and verify that a free-only grant still takes precedence. Total local pytest passes for this cycle · 867. Final full CI pending.

Verificati separatamente uso privato predefinito, recupero dei costi esplicitamente autorizzato nel test e licenza gratuita. La sola configurazione di un fornitore di pagamento non abilita addebiti. Nessuna modifica al regime operativo.
