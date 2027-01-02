# MTA-56 · Signed Early repository · 31 December 2026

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

**IT** · La pubblicazione Flash [a0e2804](https://github.com/desalvo/mta-audio-editor/commit/a0e280457acf8c5770b8ebdc69d6b48ee509b5b9) ha superato le otto prove server. Gli RPM firmati EL9 ed EL10 della matrice 52864660954 contengono tutti gli 11 file Flash controllati. [Pages](https://github.com/desalvo/mta-audio-editor-packages/actions/runs/52867845650) ha respinto il sito da 1.165.453.531 byte. Il limite di 800 MB si applica ai soli DEB Early prima della generazione degli indici. Nessuna modifica ai dati applicativi o agli archivi precedenti.

**EN** · [Previous quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52864660952/job/163654670752) passed 9,721 tests with 130 skips and 78.32% coverage. Two additional local checks passed for eSpeak IT/EN and 128 GM programs after MTA-55. The new push supersedes the earlier installer run. [Previous publication](https://github.com/desalvo/mta-audio-editor/actions/runs/52866130880) failed public verification. Local retention, package, inventory and RC checks passed (113 tests). Verify full CI, all seven desktop packages, signed APT and public EL9/EL10 indexes on the new commit. G6 physical tests and MTA-07 remain open.

# MTA-55 · Private Early · 31 December 2026

**IT** · Da MTA Arranger, aprire **ACE Music V1 Flash**. L’amministratore installa, aggiorna, disattiva o rimuove il runtime con i pesi. Gli account privati confermati, attivi e approvati possono generare. I 56 stili e i 210 riferimenti compilano il prompt in inglese. I cinque preset modificabili e il testo libero conservano bozze distinte nella sessione. **Arrangia** continua a usare il motore MIDI interno.

**EN** · Verified Linux CPU bootstrap and isolated imports, four F4 adapters, authenticated HTTPS replay, eight native source checks, 433 distinct targeted tests including IT/EN Chromium, security inventories and all 11,760 style/reference pairs. Three optional local checks skipped (FluidR3, OpenVoice and eSpeak loader). Browser generation used fixture weights and a capture worker. MTA-07 real weights and G6 hardware/listening remain open. No new locked RC grants or paid use.

[Previous CI](https://github.com/desalvo/mta-audio-editor/actions/runs/52834470826) lacked the cancelled Apple Silicon installer. [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52834470783), [native server](https://github.com/desalvo/mta-audio-editor/actions/runs/52834470820) and [Early](https://github.com/desalvo/mta-audio-editor/actions/runs/52837146970) passed on ab30a3c. Check the new main SHA, seven installed results and signed Early indexes independently. Keep desktop artifacts in Actions. No tag, stable publication or deployment.

# MTA-54 · RC1 · PortAudio · 30 December 2026

**IT** · Corretto l’arresto nel rilevamento dei dispositivi ALSA. Il dispositivo predefinito del laboratorio usa lo stesso cavo virtuale. Superate 12 prove su ciascuna delle due versioni di PortAudio. Restano 40/40 criteri software e 40/41 (97,6%) per la qualifica finale.

**EN** · [The first run](https://github.com/desalvo/mta-audio-editor/actions/runs/52809377296/job/163466886419) passed F4 and stopped before the first duplex callback. Repeat full CI, CodeQL, the server matrix and signed Early verification at the corrected commit. Hardware and listening are due during RC testing.

# MTA-53 · 0.3.0-rc1 · Early · 30 December 2026

**IT** · RC privata non commerciale. I 40 criteri software sono verificati. La qualifica finale resta a **40/41 (97,6%)**. Le prove G6 su interfacce audio e MIDI, GPU ROCm e ascolto iniziano dalla RC1. La CI completa deve ripetere le verifiche software sul commit della candidata.

**EN** · The private RC requires full CI, CodeQL and the native server matrix on the same commit. Check the private candidate report for all seven installed packages. Signed Early server packages use the native server run ID. Confirm the public indexes before upgrading. No stable release, tag change or deployment.

# MTA-52 · G6 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Prove di laboratorio / Lab checks](validation/r210/rc-music/G6.md) · [Misure / Measurements](validation/r210/rc-music/G6.json)

**IT** · Corretto il rilascio del pedale dopo il taglio di una clip, anche in Web MIDI. Tre revisori AI hanno esaminato la sincronizzazione, la voce guida e i plugin VST3. Il cavo virtuale ALSA ha superato 12 prove stereo. G6 richiede ancora dispositivi fisici, ascolto e inferenza ROCm.

**EN** · The MIDI correction passed 162 clock restarts and the offline PCM comparison. The virtual Linux lab, 34 CPU voice probes and real VST3 tests cover software behavior. Repeat the installed checks on the candidate and collect target evidence before closing G6.

# MTA-51 · F4 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Review / Verifica](validation/r210/rc-music/F4.md) · [Evidence / Prove](validation/r210/rc-music/F4.json) · [CI on 291f23e](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423)

**IT** · F4 verificato per il profilo privato non commerciale. I quattro worker ammessi hanno generato risultati reali. Il recupero via HTTPS ha restituito gli stessi byte con una sola esecuzione registrata. ACE-Step e gli altri motori privi di un contratto verificato restano esclusi. La configurazione richiede un inventario locale revisionato e una credenziale dedicata per il collegamento remoto. Resta G6 per le prove fisiche.

**EN** · The private service verifies a fixed interpreter, installed libraries, application sources and FFmpeg. Remote clients require an authenticated execution receipt. The previous revision passed 9,545 tests and all 56 installed desktop checks. Repeat full CI and F5 on this revision before release. Keep F6 bound to its approved assets. DNF Early remains unchanged.

# Earlier checkpoints / Verifiche precedenti

# MTA-50 · 30 December 2026 · PRE-RC · 39/41 (95.1%)

[Windows](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163015418470) · [Intel Mac](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985537) · [Apple Silicon](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985898) · [Quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/162995222445) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945528) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945524)

**IT** · Su `cb1343b` il test VST3 ha elaborato l’audio su Windows, poi si è fermato sulla chiave `input_gain`. La versione Windows espone il nome con l’unità in dB. Il controllo ora seleziona un solo guadagno d’ingresso e verifica il valore iniziale, la modifica e il ripristino. La prova è riuscita su Mac Intel e Apple Silicon. Verificare la nuova CI completa su main.

**EN** · Quality passed 9,540 tests with 130 skips and 78.42% coverage. CodeQL and eight server jobs passed. The Windows failure prevented a new installer matrix on this revision. The last complete F5 result remains 28910d2. Hardware checks and external model identity remain open. No publication or deployment.

# MTA-46–48 · 30 December 2026 · PRE-RC · 39/41 (95.1%)

[CI · 28910d2](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197) · [F5](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197/job/162994455582) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264468) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264251) · [Evidence / Prove](validation/r210/rc-music/README.md)

**IT** · F5 verificato sul commit `28910d2`. I sette pacchetti installati hanno superato 56 controlli. La CI completa ha superato 9.441 test con 130 esclusioni e il 78,30% di copertura. Il nuovo codice ricontrolla i permessi nel processo di rendering e di conversione vocale. Le prove audio e MIDI in laboratorio lasciano aperto G6. DNF Early EL9/EL10 offre ancora `r52602128723.a1` da `a7f8026`.

**EN** · Check the latest main run separately. The new CI requires CHOW Tape processing and state restoration on both Mac architectures and Windows. F4 still requires external runtime and model identity checks. The fresh OpenVoice dependency tree was rejected by the locked profile. G6 still requires physical routing, MIDI and ROCm work. No release, publication or deployment.

# MTA-43–45 · 30 December 2026 · PRE-RC · 38/41 (92.7%)

[CI · 0ef659b](https://github.com/desalvo/mta-audio-editor/actions/runs/52612414035) · [Installed packages / Installer](validation/r210/rc-music/native-0ef659b.json) · [Reproduction / Verifica](validation/r210/rc-music/README.md)

**IT** · La CI precedente ha superato 9.392 test con 130 esclusioni e il 78,30% di copertura. Il primo tentativo documenta 48 verifiche su sei installer. Entrambi i tentativi si sono fermati per indisponibilità dei runner Apple ARM64 e per i codici di controllo nel log Windows. La CI ora raccoglie i risultati da file JSON e usa macOS 26 per Apple Silicon e iOS. Il client verifica che l’audio recuperato corrisponda al lavoro completato e che il profilo resti valido. Sei prove locali con Surge XT sono ora obbligatorie nella CI completa.

**EN** · Check the latest main push before qualifying the candidate. F4 remains open for external runtime identities, F5 needs all seven installed packages on one commit and G6 needs physical audio and ROCm results. The latest signed Early packages for EL9 and EL10 are still r52602128723.a1 from a7f8026. This development cycle does not publish or deploy.

# MTA-42 · Audio desktop / Desktop audio · 29 December 2026

[Audio tests / Prove audio](validation/r210/rc-music/native-audio.json) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260497) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260477) · [Audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52610260505/job/162798563239)

**IT** · Il desktop rifiutava la versione 0.5.6 di sounddevice inclusa nell’installer. Il controllo ora ammette 0.5.5 e 0.5.6. Il motore C++ ha completato tre cicli per versione a 48 kHz con PortAudio e ALSA virtuale. La CI Linux verifica il flusso su x64 e ARM64. Il server Early resta alla build firmata `r52602128723.a1`.

**EN** · The Linux lab loaded CHOW Tape Model and Surge XT using the VST3 hosts extracted from the two verified server RPMs. The EL9 host suite passed 68 tests and the EL10 host suite passed 44. Each skipped the native plugin window. Both ran on Debian. Results overlap and cover different selections. G6 still needs physical targets.

# MTA-39–41 · 29 December 2026 · PRE-RC · 38/41 (92.7%)

[Signed Early indexes](https://github.com/desalvo/mta-audio-editor/actions/runs/52604133985) · [Server validation](https://github.com/desalvo/mta-audio-editor/actions/runs/52602128723) · [Quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52602129048/job/162770768853) · [Evidence / Prove](validation/r210/rc-music/README.md)

**IT** · Gli indici firmati EL9 ed EL10 offrono la build Early `r52602128723.a1` da `a7f8026`. La CI di quel commit ha superato 9.350 test, con 130 saltati e copertura del 78,27%. Questo aggiornamento successivo controlla i pesi ammessi dal profilo privato, verifica le risposte HTTPS anche durante il recupero e raccoglie i risultati degli installer per singolo commit. Il server dell’utente resta invariato.

**EN** · The signed RPMs are from `a7f8026`. Later changes require the new CI results. Five installed targets on `83e712e` passed, with both macOS checks incomplete. Keep F4 open for remaining execution identities, F5 for all seven installed packages on one candidate and G6 for real ROCm, audio and VST targets. The separate ONNX test grants no additional F6 rights. A6 remains optional.

# 29 December 2026 · MTA-38 · 38/41 (92.7%) · PRE-RC

[Quality evidence](https://github.com/desalvo/mta-audio-editor/actions/runs/52557159361/job/162614744209) · [Test baseline](https://github.com/desalvo/mta-audio-editor/commit/ab1a163a07bceb60c024ddd59b1bf2bcb82c41f5)

The earlier run ended with 9,288 passed, 130 skipped and 10 failed. After the four inventory repairs, the remaining six cases reproduced locally. The real harmony worker now exercises a free period and a cost-allocation period with and without provider configuration. The pull flow verifies the exemption and ownership for the private default, the explicitly allowed recovery case and a free-only grant overriding opt-in. The 48 additional tests passed locally, bringing this cycle to 867. No application billing policy changed in MTA-38.

I sei casi residui sono stati riprodotti in locale prima della correzione. Il collaudo usa archivi temporanei e prova sia la gratuità sia il recupero dei costi con attivazione esplicita. Il conteggio RC resta invariato. Controllare la CI sul nuovo commit.

---

# 29 December 2026 · MTA-33–37 · 38/41 (92.7%) · PRE-RC

[Baseline a336d02](https://github.com/desalvo/mta-audio-editor/commit/a336d027228297ddd19a574583d2572008d3fb53) · [Results and reproduction / Prove e ripetizione](validation/r210/rc-music/README.md) · [Roadmap](MTA_ROADMAP_IT_EN.md)

819 local pytest passes. Separate IT/EN Chromium auditions verified 7/8 at 108 BPM within a 4/4 project, section regeneration, preset reload and conductor events. Source diagnostic passed eight checks. The production image workflow, installed desktop matrix and physical targets need separate evidence. Two independent AI reviews accepted the private F6 inventory only. Reopen before changing assets. No tag or deployment.

I manuali utente descrivono **Metro, tempo e rigenerazione** a pagina 7 in italiano e 6 in inglese. Entrambi i manuali amministratore spiegano il profilo privato a pagina 6. Per riprendere verificare F4, F5 e G6 sul commit corrente. I resoconti sotto sono storici.

---

# 29 December 2026 · MTA-26/27/30/31/32 · PRE-RC

[Baseline bdb6a07](https://github.com/desalvo/mta-audio-editor/commit/bdb6a0732625915dda7d4f90a670811aafecad8c) · [Instructions / Istruzioni](VOCAL_STUDIO_IT_EN.md) · [Artist comparisons / Confronto artisti](ARRANGER_ARTISTS_IT_EN.md)

- 81 targeted checks passed with local Chromium, the GM soundfont and CPU OpenVoice V2 on synthetic references. The integrated browser test caught a lost click after chord entry. Updated the selected tile in place and verified the corrected workflow, including replacing the form in memory and recalling nine blocks from the saved project.
- Standalone IT/EN in Chromium with a synthetic source, separate MIDI and audio section guides, organ fill, automatic sax, guided electric guitar, Toto, Ballad and Arena Rock. Verified 24 s section audio, version swap, preset reload and exported MIDI pitches. User PDFs 36 pages IT and 34 EN. Both administrator PDFs 22 pages.
- 33 instruments × 56 styles yielded 1,848 bounded automatic takes. Verified forced pattern and automatic fallback on a sustained line, one chord per bar, isolated and full solo timing, four automatic candidates per take. No external samples or third-party phrases. These checks cover mechanics and reproducibility. Listening quality is ungraded.
- Prove locali superate con 81 test mirati. Il calcolo di accordi e fraseggi usa modelli statistici locali. Gli accordi manuali prevalgono su ogni sezione. Guida monofonica, metro 4/4 e una sigla per battuta. Il confronto sui 210 riferimenti con la stessa guida Pop ha restituito 154 anteprime diverse e 8 sequenze armoniche. I preset contengono le note locali. Nessun caricamento di pesi per queste funzioni.
- Baseline [audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52552858337/job/162599715408), [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52552858293) and [native offline matrix](https://github.com/desalvo/mta-audio-editor/actions/runs/52552858429) passed. Check full CI on the commit containing these changes.

# 29 December 2026 · [MTA-28/29 · RC and production](R210_RELEASE_CANDIDATE_GATE_IT_EN.md)

A6 is optional for RC and production. Risk accepted only for unfixed CVE-2026-137940 on Pillow 13.0.0. Strict audit checked against live package data. 76 focused tests passed on the release scope changes.

37/41 (90,2%) per modifica del perimetro. I quattro criteri aperti sono F4, F5, F6, G6. A6 resta disponibile ma facoltativo. Provato pip-audit 2.10.1 su Pillow 13.0.0 con riscontro reale. Conservati il risultato storico del 16 dicembre e il blocco in presenza di una correzione, altri problemi o errori. Nessun cambio di regime.

# 29 December 2026 · MTA 0.3.0-r210 · PRE-RC

[Source / Sorgenti 3e1dd90](https://github.com/desalvo/mta-audio-editor/commit/3e1dd9092e9e2838e036160feb5d8aa80ac79073) · [Roadmap](MTA_ROADMAP_IT_EN.md) · [Artist comparison / Confronto artisti](ARRANGER_ARTISTS_IT_EN.md#comparison) · [Checklist](RC_TARGETS_20261216_IT_EN.md)

## Stato e prove

La checklist del 16 dicembre contiene 37 verifiche superate su 42, pari all’88,1% con quattro aree complete su sette. Con A6 facoltativo la verifica attuale riporta 37/41 e 5 aree complete su 7. Le prove di Arranger e Vocal Studio sono aggiuntive. Il comando offline `python -m app.rc_acceptance` restituisce `BLOCKED`.

| Ambito | Già disponibile | Limite da considerare |
| --- | --- | --- |
| Editor e mixer | Tracce audio e MIDI, clip, eventi, testi e accordi, metronomo, effetti, esportazione | Prove parziali MTA8 e MTA16 su Merish5+. Restano da verificare i casi con variazioni di tempo |
| Arranger | Guida monofonica audio o MIDI, forma a blocchi, accordi e linee locali, assoli, fraseggi, duetti, cori, versioni, WAV e MIDI | Metro 4/4, il motivo può ripetersi. I 210 riferimenti possono condividere lo stesso accompagnamento |
| Vocal Studio | 17 timbri di guida IT/EN, sei modi di coro fino a otto voci, trasferimento del timbro con OpenVoice V2 | Prove su CPU con sorgenti sintetiche. Restano ascolto su voci autorizzate e confronto su GPU AMD |
| Strumenti ed estensioni | 36 timbri interni, 128 programmi GM opzionali e due moduli installabili con otto timbri | Il banco GM richiede installazione. Il supporto VST3 dipende dal sistema e dal plugin |
| Funzioni AI | Separazione, trascrizione, collegamento ad ACE-Step e integrazione Flash locale opzionale | Trascrizione multistrumento da qualificare. Flash richiede prove con pesi effettivi. Le anteprime standard usano il sintetizzatore locale |
| Server | Account, progetti, code e recupero dei lavori. Prove precedenti su Docker, Podman e Kubernetes | Regime privato predefinito. Nessuna modifica al server in esercizio |

**Per la RC** restano F4 (identità e diritti sui percorsi di esecuzione residui), F5 (app installate in uso non commerciale locale e remoto), F6 (revisione indipendente dei diritti per i pesi opzionali installati) e G6 (app native, GPU, VST e hardware audio). Serve anche una CI completa superata sul commit candidato. I quattro criteri hanno lo stesso peso numerico e richiedono quantità di lavoro diverse.

## Status and checks

The 16 December checklist records 37 of 42 equally weighted checks and four complete areas out of seven. Excluding optional A6 now gives 37/41 and 5/7 complete areas. It makes no prediction about delivery time or feature parity. The offline release check still returns `BLOCKED`. See the [current scope](R210_RELEASE_CANDIDATE_GATE_IT_EN.md) and the [studio workflow](VOCAL_STUDIO_IT_EN.md).

Editing, mixer controls, MIDI, the guide arranger and voice tools are available in source. Use a single melody and 4/4 for arrangements. Full-band transcription, Merish tempo changes, real IT/EN singers, physical ROCm and Flash with actual weights still need qualification. Guide synthesis and timbre transfer have been exercised on CPU. The normal preview is local and synthetic. No production service was changed.

## MTA-25 · Verification / Verifica

- [3e1dd90 CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52548133179) and [all eight offline jobs](https://github.com/desalvo/mta-audio-editor/actions/runs/52548132899) passed. The [Python audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52548132901/job/162583313693) reported Pillow 13.0.0, CVE-2026-137940. The quality job was still running when checked. Recheck all workflows on the next commit.
- The first local editor and RC run had 169 passes, 22 skips and one failure. Expanding the Italian introduction had moved the score beyond the first 850 characters. Both READMEs now put the RC summary directly below the roadmap. The existing test and acceptance definitions are unchanged. The focused documentation, Arranger and RC rerun passed all 24 cases.
- Prima della correzione il riepilogo italiano risultava oltre il limite di 850 caratteri. Ora i due README mostrano lo stato subito sotto la roadmap. Superati i 24 controlli mirati. Il problema segnalato dall’audit delle dipendenze resta aperto.
- Local repeat with Linux, CMake and Chromium on the revised tree. Editor, RC, timeline, mixer, MIDI, stems and export tests recorded 178 passes and 14 skips. The additional CHOW Tape run covered live VST3, server audio, MIDI and mixer controls with 43 passes and 4 skips (three instrument tests, one graphical editor). The expanded documentation and RC selection passed 41 checks. These sets overlap. Playwright reported a pending task at shutdown.
- Due prove Chromium del mixer C++ su otto tracce hanno misurato 0,988 e 0,696 secondi dal fader all’indicatore del segnale. In entrambe il contatore ha registrato un esaurimento del buffer. Pausa, ripresa, pan e trascinamento hanno superato le verifiche. La misura riguarda l’indicatore a schermo. L’uscita su hardware audio fisico resta da collaudare.
- Verificati 178 casi dell’editor e della RC, con 14 saltati. Nel collaudo aggiuntivo con l’effetto reale CHOW Tape sono passati 43 casi. Mancavano uno strumento VSTi per tre prove e un display per l’editor nativo. Verifiche estese della documentazione e della RC superate in 41 casi. Le selezioni si sovrappongono.

# 29 December 2026 · [MTA Arranger, MTA-17–24](MTA_ROADMAP_IT_EN.md)

Worktree based on f6cd484. [Workflow and model review](VOCAL_STUDIO_IT_EN.md) · [210 references](ARRANGER_ARTISTS_IT_EN.md). Source tree validation before commit, no deployment. Editor and standalone share guide state within a session. The new project and track commands open the arrangement workspace directly. Voice synthesis and conversion retain a separate entry point.

| Check / Verifica | Evidence / Evidenza |
| --- | --- |
| Local regression / Regressione locale | 1354 passed, 14 skipped across studio, worker, MIDI, publication, billing, browser, catalog, ACE and manual suites. Additional focused rerun of 27 checks passed. |
| Chromium / Editor | Temporary web server with an authenticated non-admin, plus native mode with simulated desktop save. Bossa Nova to Afrobeat, original guide and corrected lead, cast, duet, Gospel and GM override preserved through an in-place update. 11 tracks including the source. |
| Standalone IT/EN | Local WAV test tone at 220 Hz recognized as MIDI 57. 24 s playback advanced in Chromium. Preset round trip, section changes, duet WAV, plugin install, render, uninstall, file import and Flash brief tested. |
| Score / Partitura | MTA_TEST_PREVIEWS=1 node tests/vocal_arranger.cjs verified 56 distinct 24 s WAV previews, 56 styles × 7 choir settings, 210 references preserving lead notes. Four beats per bar. |
| Voices / Voci | 34 guide renders on CPU. OpenVoice V2 source-pitch check on two 11.99 s synthetic sources at 48 kHz, median 185.33 Hz for IT and EN. No claim about real singers or commercial parity. |
| Plugins | 14 focused performance and package tests passed with optional FluidR3 and OpenVoice assets. Two reviewed DSP modules with eight timbres. Package tampering, unknown IDs, permissions and removal exercised. |
| Manuals / Manuali | Rebuilt all four HTML/PDF manuals with real IT/EN editor screenshots. New material on pages 3–5. User manuals 35 pages IT and 33 EN, administrator manuals 22 pages each. |

La prova tecnica delle voci verifica il funzionamento e l’effetto del riferimento. La somiglianza con persone reali richiede campioni autorizzati e valutazione all’ascolto. Nessuna GPU fisica in questo ambiente. Restano aperti Flash con pesi reali, confronto con Verse e Solo, tempi diversi da 4/4 e riscrittura di segmenti di audio mixato.

[Baseline Python audit](https://github.com/desalvo/mta-audio-editor/actions/runs/52541282249/job/162559456116) failed on Pillow 13.0.0. CodeQL and all eight native offline jobs passed on the baseline. Verify the new SHA independently. The 37/42 RC snapshot remains historical.

# 29 dicembre 2026 · [Vocal Studio, MTA-09–15](MTA_ROADMAP_IT_EN.md)

Prima verifica locale della sintesi guida in italiano e inglese, di OpenVoice V2 con pesi reali e riferimenti sintetici e dei 164 programmi con banco GM installato. Percorso browser integrato e autonomo con Chromium. Anteprima di 24 secondi e passaggio da bossa nova ad Afrobeat con 10 tracce. La sorgente conserva la nota 72 e la parte modificata conserva la nota 71. La prova integrata usa un progetto temporaneo con il salvataggio del contenitore desktop simulato.

Private non-commercial defaults. Standalone and editor tests covered real guide synthesis and tone transfer, the internal violin, GM alto sax and a doubled gospel choir. The editor imported the resulting choir WAV. The full commercial voice training process and physical AMD validation remain outside this evidence. See [instructions and model comparison](VOCAL_STUDIO_IT_EN.md).

Local development runs on the working tree after f3c64e9, before the implementation commit. The broad regression run completed with 1,319 passes and 14 skips. The optional real GM and OpenVoice checks passed separately with the local assets enabled. Other skips cover the optional CC0 bank, native MIDI dependencies, external VST3, default Playwright browser path and Win32. Focused runs overlap and must not be added together. The final pitch correction was checked separately with three passing tests, including actual converter inference. Ruff, the license gate and handoff validation passed. Full CI is requested with publishing excluded.

Collaudo del timbro con conservazione della nota su due sorgenti di 11,99 s in italiano e inglese. Entrambe hanno restituito una frequenza mediana di 185,33 Hz. A parità di sorgente la deviazione standard della differenza fra due conversioni con riferimenti diversi è risultata pari a 0,0553 e 0,0547. È una misura del cambiamento del segnale. La qualità percepita resta da verificare. Un ulteriore collaudo con Chromium ha prodotto un coro gospel a otto voci lungo circa 62 s nella forma completa neo soul.

### Pitch and controls / Intonazione e controlli

A controlled 3.99 s test with Bruno on MIDI 54 and Alba on MIDI 62 found median vowel F0 of 185.33 Hz for the source, 294.48 Hz for the reference, 288.30 Hz for direct conversion and 185.33 Hz with pitch preservation. OpenVoice's own cosine measure on this fixture changed from 0.673 to 0.724 for direct conversion and 0.578 with pitch preservation. These two criteria disagree. Do not equate conversion with perceptual identity, or interpret the measures as percentages. No personal recordings were used.

Sul campione sintetico l’uscita diretta ha favorito la somiglianza misurata dal modello a scapito dell’intonazione. La modalità predefinita ha mantenuto la nota originale. Confrontare entrambe le versioni su registrazioni autorizzate prima di qualificare la fedeltà della clonazione.

A separate race in the ACE-Step project adapter could replace its task identifier with a CPU estimate. The adapter now owns the progress file, as in the managed worker. Ten consecutive cancellation deliveries reached the isolated HTTP fixture. The tests for private and paid jobs explicitly exercise both cases. / Corretto l’annullamento quando due processi scrivevano il medesimo file di avanzamento. I test ora distinguono gli addebiti abilitati dall’uso privato predefinito.

# 29 dicembre 2026 · [ACE Music](https://acemusic.ai) V1 Flash

Generazione locale opzionale da testo o partitura ABC nel desktop a utente singolo e in modalità autonoma. Disattivata per impostazione predefinita. Nessuna API commerciale. Vedi [guida IT/EN](VOCAL_STUDIO_IT_EN.md) per configurazione e termini.

Tested worker planning and option validation against upstream 0.4.3 (d97b8501184b23875ed4c2020cc124cb450aef24) in 24 combinations using fixture model directories. Chromium verified a 24 s score request, a prompt request and real project WAV import using a simulated external model and native file bridge. The model weights, listening quality and hardware performance remain unverified. No model copied or installed.

The [dependency audit on dc8ddf8](https://github.com/desalvo/mta-audio-editor/actions/runs/52532233353/job/162528574459) stopped on [Pillow 13.0.0](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9). No patched version listed when checked. No audit exclusions added. Rerun after upstream remediation.

# 29 dicembre 2026 · [MTA Vocal Studio](VOCAL_STUDIO_IT_EN.md)

Sintesi guida IT/EN, melodia vocale o strumentale, otto stili, sei modalità di coro, anteprima locale di 24 secondi e versioni MIDI. Verifiche locali mirate con Chromium e loopback escluso dal proxy, 384 test superati e uno omesso per banco CC0 assente. Prova fisica ROCm e valutazione dei modelli XL ancora aperte.

Bilingual guide synthesis, vocal or instrumental input, eight styles, six choir modes, 24-second preview and editable MIDI versions. Local targeted tests with Chromium and proxy bypass for loopback passed 384 checks and skipped one optional voicebank. Physical ROCm and XL model evaluation are pending. The historical PRE-RC score is unchanged.

### 29 dicembre · Cambio di stile / Restyling

In Chromium, **Cambia stile** ha mantenuto la nota corretta, **Ricarica guida originale** ha ripristinato la nota sorgente. Verificato il passaggio jazz/gospel → house in un progetto temporaneo con guida MIDI e in uno con WAV sintetico a 220 Hz, con 10 tracce prima e dopo. Il collegamento al salvataggio nativo era simulato. La cache della forma d’onda non viene più scambiata per una modifica al contenuto.

Keyboard inversions and choir bounds were checked with 800 synthetic cases from 40 to 240 BPM across eight styles, with zero register errors, overruns or crossed harmony voices after correction. Local browser tests used a real project API and a simulated native file bridge. Audio quality and a physical workstation still need a separate listening test.

# 15 dicembre 2026 — progetti recenti e verifica del sito dei pacchetti

Apri recenti e Apri file usano la stessa procedura nativa. Con modifiche
in sospeso si applica il salvataggio automatico oppure la scelta esplicita
Salva, Scarta o Annulla. Se il salvataggio fallisce, il progetto resta aperto.
Il lettore si ferma solo dopo che il nuovo progetto è stato letto. Le scritture
della cronologia sono serializzate e la lista conserva al massimo 15 voci.

Native file and recent-project navigation share the same leave guard. A
failed save, a cancelled picker or an edit while waiting for the bridge
keeps the previous project open. Switching projects resets the transport.
The Pages template now renders RPM links from DNF metadata. The publisher
checks all referenced indexes and the exact download lists before cleanup.
See PAGES_SIGNED_SERVER_PUBLISHING.md. RC checklist unchanged at 34/42.

# 14 dicembre 2026 — aggiornamenti APT e DNF del server early

La revisione dell’applicazione rimane 0.3.0-r210 PRE-RC. I DEB includono
ora run e tentativo per consentire aggiornamenti da +pkg1 e fra build della
stessa revisione. Il test systemd prova il ciclo a partire da +pkg1.
Gli indici APT e le firme DNF pubbliche devono corrispondere ai file
verificati sul runner. Procedura e limiti in PAGES_SIGNED_SERVER_PUBLISHING.md.

Server DEBs now have a unique version per build and attempt. The protected
publisher checks public APT and DNF metadata before retiring RPMs. Only
the owner can request early signing via a marked main push. Stable remains
manual. The release checklist stays at 34/42.

# 13 dicembre 2026 — isolamento delle fonti APT dei runner

Un HTTP 403 del repository Microsoft sul runner Ubuntu ha bloccato la prova
systemd prima della costruzione del DEB. Ora i comandi APT delle VM della CI
usano la configurazione Ubuntu del runner, comprese le chiavi e i mirror
della distribuzione, senza modificare il sistema. Restano invariati i test
dei repository firmati nei container e i comandi di installazione degli
utenti. Superati 264 test locali, inclusa la selezione delle fonti tramite
APT in modalità di sola stampa degli URI.

## Ubuntu CI package sources

A Microsoft feed returned HTTP 403 before the systemd test could build
its DEB. The CI virtual machines now use the runner's signed Ubuntu sources
for each APT invocation. This preserves the distribution mirrors and keys.
Container repository tests and end-user installers are unchanged. All 264
targeted local tests passed, including source selection with APT in URI-only
mode.

# 13 dicembre 2026 — build macOS Intel e Android

La suite completa su 4100edd ha superato 9.172 test con copertura del 78,46%.
La matrice server ha superato tutti gli otto job. Due build hanno bloccato
la pubblicazione degli installer. Sul runner Intel la compilazione di FFmpeg
richiedeva Python 3.15 e Homebrew tentava di sostituire i collegamenti del
runner. Ora Homebrew installa questa dipendenza con `--skip-link` e la build
verifica sia FFmpeg sia FFprobe. Android limita i worker di Gradle a due e
riprova il download in caso di HTTP 429 dopo 30, 90 e 180 secondi. I test
dei campioni per i pacchetti server coprono anche frequenza, profondità e
intestazione WAV non valide. Superati 246 test locali mirati.

## macOS Intel and Android builds

All 9,172 executed tests on 4100edd passed with 78.46% coverage. All eight
server jobs passed. The Intel build now installs Homebrew Python 3.15 with
`--skip-link` so FFmpeg dependencies can use it without replacing the runner's
Python links. Both FFmpeg and FFprobe must start. The Android build limits
Gradle to two workers and retries HTTP 429 responses after 30, 90 and 180
seconds. Other failures stop the build. Server package tests also cover
invalid WAV headers, sample rates and bit depths. All 246 targeted local tests
passed.

# 13 dicembre 2026 — verifica della build del metronomo mono

Su 8f3a7e6 tre test hanno bloccato la pubblicazione. Ora il test del ritmo
misura gli accenti nel WAV mono e quello del menu carica anche i comandi
della sonorità. Il test delle statistiche GPU esclude le scritture concorrenti
delle notifiche durante la verifica in sola lettura del database. I controlli
sui DEB e RPM estratti richiedono due campioni Cowbell distinti, mono, PCM16
a 48 kHz. Superati 232 test locali mirati, inclusi i 61 controlli di sicurezza.

## Mono metronome build checks

Three test failures blocked publication on 8f3a7e6. The rhythm test now
checks the accents in the rendered mono WAV and the menu test loads the
sound controls. The GPU statistics test isolates read-only database checks
from concurrent notification writes. Extracted DEB and RPM packages must
contain two distinct mono PCM16 Cowbell samples at 48 kHz. All 232 targeted
local tests passed, including 61 security checks.

# 13 dicembre 2026 — metronomo audio mono, Default e Cowbell

In 0.3.0-r210 il metronomo standard, a zone e adattivo usa Default oppure
Cowbell. La conversione diretta conserva la griglia già renderizzata, i tagli,
il pre-roll, lo shift e il mixer. Per le registrazioni importate di soli click
MTA stima colpi e accenti e conserva la sorgente. Il metronomo e la sua
esportazione singola WAV, FLAC o MP3 sono mono, anche da un input stereo.
I profili dei contenitori MTA e i preset MIDI restano invariati.

## Mono metronome sound

Select Default or Cowbell when creating an audio metronome or convert a
click track from its menu. Rendered pulses keep their sample positions.
Imported isolated hits use onset and accent estimates. Source recordings
are preserved. The two recorded mono hits ship with the application.
Both sound choices produce mono stems at all supported project rates.

Local verification passed 338 functional tests and 61 source review tests,
including 21 cowbell and mono cases. See docs/validation/r210/cowbell/result.json.
The previous GPU cache fix passed full CI 43336092192 on 6e12eb0. This
change keeps the release prefix on the frontend cache key. PRE-RC 34/42.

## Cronologia precedente

# Stato corrente — 13 novembre 2026, correzione CI cache GPU

La full CI 43328653496 su f1c23c4 fallisce un solo controllo: il prefisso
release della chiave cache app.js. Passano 9143 test, 126 skip, copertura
78,36%; matrice server 43328653510, CodeQL 43328653475, SAST e VST3 verdi.
Docker e bundle della run sono bloccati dal Quality fallito.

Ripristinato app.js?v=0.3.0-r210-gpu-job-statistics: conservati prefisso della
release e invalidazione della cache per il contatore GPU. Nessun test o gate
indebolito; nessun cambiamento a metriche, quote o addebiti.
Riprodotto il difetto originale (1 fallito / 4 passati). Dopo la correzione
passano 94 test distinti: identità release e regressioni GPU/coda/report/email.
La nuova full CI va verificata sul commit correttivo.
Dettagli IT/EN: CI_GPU_CACHE_KEY_R210_IT_EN.md.
Versione 0.3.0-r210 PRE-RC, checklist 34/42 = 81,0% invariati.

## Cronologia precedente

# Stato corrente — tempo GPU per job, 12 novembre 2026

Corretti campioni GPU persi dopo aggiornamenti CPU e totali multi-fase fermi
al checkpoint precedente. Job AI, finestra di elaborazione, report ed email
espongono una statistica GPU per job: misurata/osservata quando disponibile,
altrimenti stimata dalla durata di esecuzione con uso GPU non confermato.
Nessuna stima di durata entra in quote o addebiti. Zero misurato e tempi
terminali sono conservati.

244 test distinti passati: 89 mirati, 97 di contabilità/metering e 58 gate.
Quattro prove di processo falliscono
anche sulla base immutata per assenza della prova albero in questo runner e
restano abilitate in full CI. Ruff/JS/compilazione e review sicurezza passano.
Base a77f98b / CI 43300697757 verde; nuova full CI sul commit finale da verificare.
Dettagli IT/EN: GPU_JOB_STATISTICS_R210_IT_EN.md;
validation/r210/gpu-job-statistics/result.json. 0.3.0-r210 / PRE-RC invariati.

## Cronologia precedente

# Stato corrente — 12 novembre 2026, runtime AI e pubblicazione Mega53

Completate correzioni dell’installer AI server (TorchAudio pubblicato, include
annidati, famiglia CUDA/codec coerente) e di Mega53 (acceleratore verificato,
avvio isolato, pubblicazione senza sovrascritture e rollback dei soli file propri).
127 regressioni funzionali passate; installazione completa CPU reale e prova
audio stereo non silenziosa/codec/NMS riuscite. Nessuna inferenza neurale o GPU
certificata. Nuovo job CI esegue l’installazione completa.

Base17e6a8c/fullCI43259970098 verde; nuova full CI da verificare sul commit finale.
Checklist RC **34/42=81,0%**, nessun criterio promosso; restano
A6,B6,C6,F4,F5,F6,G5,G6. Questi includono ancora contratti runtime/backend
e integrazione fra host, oltre a sandbox/diritti/target mancanti. Versione
0.3.0-r210 PRE-RC; precedente stima globale73% non ricalcolata.
Dettagli, prove e limiti: RC_RUNTIME_CLOSEOUT_20261112_IT_EN.md;
validation/r210/rc-runtime-closeout/result.json.

## Cronologia precedente

# Stato corrente — 12 novembre 2026, chiusura PR46/47

Base62c3643 con fullCI43219262885 tutta verde:9084passati,126skip,
copertura78,31%,Docker e bundleearly-main pubblicati.

PR46:Setuptools 84.2.1 verificato in un nuovo ambiente isolato Basic Pitch
con il self-test MTA originale: inferenza ONNXCPU riuscita,hash checkpoint
fissato verificato e notaMIDI 69 sul segnale sinteticoLa 440. Versioni effettive
Basic Pitch0.4.0,NumPy 1.26.4,ONNX Runtime 1.31.1. Nessun runtime esistente attivato
o sostituito. Integrare l'aggiornamento; CI finale da verificare sul nuovoSHA.

PR47 chiusa senza merge: Transformers 5.22.2 richiedeHub>=1.31.0,<3.0 e non
può convivere conHub 0.36.2 della ricetta di conversione. Conservate le ricette
Transformers4.46.3/4.57.6/5.13.1; major soggette a revisione manuale coordinata.
Dettagli/fonti IT/EN: DEPENDABOT_CLOSEOUT_46_47_R210_IT_EN.md.
0.3.0-r210 / PRE-RC 73% invariati; il self-test sintetico non certifica accuratezza
musicale generale,ascolto,GPU o hardware.


Validazione aggiuntiva: 16 test di regressione passati; Ruff completo e
controllo whitespace passano. Nessun esito attribuito alla CI finale prima
del suo completamento.

## Cronologia precedente

# Stato corrente — 12 novembre 2026, CI account e revoca permessi

La fullCI43211317319 su55b98f8 fallisce un solo test browser account
(390px/inglese/permission_disabled):9083 test passati,126skip,copertura78,31%.
Il test richiedeva un controllo di annullamento dopo la revoca dei permessi
che chiude l'abbonamento. Ora verifica il blocco di nuove attivazioni,
rinnovi e acquisto crediti; i controlli di annullamento restano per gli stati
attivi e tutte le32 combinazioni browser sono conservate.

Passano67 regressioni API e5 casi API→DOM con subscriptions.js reale;
Ruff completo e sintassi JS passano. Chromium locale è bloccato dalle
restrizioni sui socket: la verifica browser resta alla nuova fullCI.
Nessun codice applicativo/contabile/permesso del prodotto modificato.
Dettagli IT/EN: CI_43211317319_ACCOUNT_POLICY_R210_IT_EN.md.
Versione0.3.0-r210 e PRE-RC73% invariati.

## Cronologia precedente

# Stato corrente — 12 novembre 2026, revisione nuove major

La full CI43137364247 su main858dea2 è verde:9076 test passati,126skip,
copertura78,31%, tutti gli installer, Docker Hub e pacchetti early-main riusciti.

Riesaminate le nuove PR#41–#45. Integrare PyAV19.0.2,websockets17.4,
smart-open9.0.2 e ReportLab5.1.0. La proposta NumPy#42 è stata chiusa perché
cambiava anche i runtime che richiedono1.26.4: viene estratta soltanto la patch
server2.5.4. Le major NumPy sono soggette a revisione manuale.
Corretta la fixture ACE-Step che poteva annullare prima della pubblicazione
completa del task ID, usando il medesimo os.replace dell'adapter reale.

Passano52 test locali distinti con le nuove librerie, incluse connessioni
WebSocket reali sui due backend Uvicorn, filtri PyAV reali mono/stereo,
metadata gzip e HTTP Range/ETag, PDF reali e cancellazione subprocess/HTTP.
I due casi PyAV passano anche con NumPy1.26.4. Ruff completo passa.
Nuova full CI e installer da verificare sullo SHA finale integrato.
Dettagli/fonti IT/EN: DEPENDABOT_MAJOR_REVIEW_20261112_IT_EN.md.
Versione0.3.0-r210 e PRE-RC73% invariati; prove reali modelli/ascolto aperte.

## Cronologia precedente

# Stato corrente — 12 novembre 2026

## PR Dependabot residue: compatibilità e regressioni

Riesaminate cinque nuove PR #36–#40 sulla base main `9f51f61`, la cui full CI
è verde nel tentativo 2. Il gruppo #36 viene corretto e combinato con il renderer ufficiale PyMuPDF-lite
2.1 (#38), tqdm (#39) e six (#40). #37 non è compatibile: transformers 4.46.3
richiede huggingface-hub<1 nel runtime di conversione; conservato 0.36.2 e
richiesta revisione manuale delle major hub nella policy Dependabot.

La distribuzione lite mantiene i wheel macOS Intel assenti dal pacchetto
PyMuPDF 2.1 completo e offre le API renderer effettivamente usate dall’app.
Allineati msgpack nella convergenza Docker e audio-separator/six nel comando
Windows. Corretti tre test di pin obsoleti, il confronto annidato non supportato
da pytest 9.2 e l'interferenza dei worker nella prova del rilascio del flock.
Passano 44 test mirati, compresi export FFmpeg reali sotto lock SQLite e
anteprima PDF con PyMuPDF-lite 2.1, e Ruff 0.17.4 su app/native/tests.
La CI combinata su 4ea84d1 ha superato 8689 test (58 saltati), copertura
77,81%, sicurezza/CodeQL/VST3 e matrice server 7/7. La build container riuscita
conteneva msgpack 1.2.4; allineato anche il secondo checker CI ancora fermo a
1.2.3, aggiungendo un test di coerenza dei pin. I successivi audit/smoke del
container e gli installer richiedono verifica nella full CI sullo SHA finale.
Dettagli e fonti IT/EN: `DEPENDABOT_REMAINING_R210_IT_EN.md`.
**0.3.0-r210, PRE-RC 73%** invariata; nessuna inferenza/ascolto reale certificati.

## Cronologia precedente

# Stato corrente — 11 novembre 2026

## Revisione PR Dependabot — 11 novembre 2026

Baseline pubblicata `b314301`, full CI verde con 9069 test passati, 126 saltati
e copertura 78,31%; immagine Docker latest e pacchetti pubblicati. Sei PR
riesaminate: h5py #16, beartype #18, Android #28 e Actions #33 integrate insieme
alle correzioni dei test e degli override nativi; Python 3.15 #32 e il gruppo
Python #34 esclusi perché incompatibili con il gate container e le ricette
Intel/evidenze storiche. Dettagli IT/EN: `DEPENDABOT_RECONCILIATION_R210_IT_EN.md`.

Verificati localmente 22 test con h5py 3.16.0 e beartype 0.23.1 reali, inclusi
round-trip HDF5 e rifiuto di callback non valide. Allineati i due smoke nativi
Callable/None, conservati gate di firma e autorizzazione dei workflow.
La policy Dependabot protegge i freeze storici e le famiglie ABI accoppiate.
La verifica locale usa Python 3.12: CI Python 3.14, Android e installer sul
commit integrato restano necessari. **0.3.0-r210, PRE-RC 73%** invariata.

Versione **0.3.0-r210**, **PRE-RC 73%**. Ripresa dalla chat Work #17 e dal cumulativo BS RoFormer verificato; commit, push su main e full CI autorizzati esplicitamente. Contesto, impostazioni e prossimi passi: `CONTINUATION_20261111_R210.md`. Mantenere sempre l'handoff corrente e i cumulativi non ancora pubblicati in ChatGPT Library, come richiesto dall'utente. Le percentuali e le istruzioni delle sezioni storiche restano riferite ai rispettivi checkpoint.

## 11 novembre 2026 — attivazione CPU/GPU e pubblicazione bundle

Completata la verifica tecnica del dispositivo nell'installer BS RoFormer:
`Auto` viene risolto una sola volta per pacchetti, probe e ricevuta. Il programma
isolato verifica backend CPU/CUDA/ROCm, disponibilità GPU, risultato numerico
di un calcolo, sincronizzazione e trasferimento del modello caricato con
`weights_only=True` e `strict=True`. Fallimenti e annullamento prima
dell'attivazione conservano runtime e checkpoint precedenti. La ricevuta registra
la verifica al momento dell'installazione; le vecchie ricevute non la dichiarano.
Dettagli IT/EN: `BS_ROFORMER_DEVICE_VALIDATION_R210_IT_EN.md`.

Verificati **138 test distinti**: 77 per separatore/installer/progetto/probe e
61 per i gate e gli inventari. Nessun fallimento o skip; un warning Starlette.
Ruff completo e `git diff --check` passati. Scansione Bandit e gate live passati:
191 finding (170 LOW, 21 MEDIUM, zero HIGH), senza soppressioni. Riesaminati
il programma fisso e l'argomento dispositivo; tre identità Bandit cambiano
per gli offset, senza nuove categorie o chiamate di processo/rete. Evidenze:
`validation/r210/bass-device-validation.xml` e
`validation/r210/bass-device-validation-result.json`.

La guida `PUBLISH_BUNDLE_R210_IT_EN.md` spiega checksum, importazione dell'ultimo
bundle cumulativo, push fast-forward e controllo full CI sullo SHA pubblicato.
La base remota verificata resta `6dae37ec8128e07aeb59e20798c7e68ea7193daa`.
Nessun push o nuova CI remota eseguiti in questo ciclo: permane il blocco di
pubblicazione già documentato. I commit originali non sono riscritti.

I test del probe usano backend sintetici: nessuna prova hardware CUDA/ROCm,
caricamento dei pesi reali, inferenza neurale o certificazione musicale. Restano
installazione e inferenza sul nodo effettivo, confronto A/B, decisione sui
diritti del deployment e full CI. **PRE-RC 73%** invariata, ciclo software
della verifica del dispositivo completato.

# Default separazione Demucs — 2 novembre 2026

Corretto il ripristino involontario di “Solo percussioni” dalle preferenze: entrambe le finestre partono da tutti gli stem standard Demucs, senza secondo passaggio drums/percussioni. Metodo avanzato inattivo finché non richiesto esplicitamente; checkbox e target vengono sincronizzati anche all'invio. Dettagli, prove e limiti: `STANDARD_STEM_DEFAULT_R210_IT_EN.md` e `validation/r210-standard-stem-default-result.json`. Verifiche: 179 test passati, inclusi 36 nuovi casi; Ruff, sintassi JS e gate correlati superati. Nessuna nuova prova neurale/browser/nativa o CI remota. Baseline utente `f235f4c3ca67af72006bfc6262474ccb0ff0a705`; RC invariata **34/42 = 81,0% PRE-RC**.

# File progetto: tracce, conversione e backup — 2 novembre 2026

La finestra File del progetto mostra le tracce attive e inattive associate alle sorgenti. I file WAV PCM interi a 8/16/24 bit e FLAC possono essere convertiti fra WAV e FLAC: prima della sostituzione vengono verificati canali, frequenza e campioni decodificati, aggiornando tutte le tracce e le clip che condividono il file. Una copia originale rimane nell'area originali; è ripristinabile e manualmente eliminabile, mentre la pulizia automatica la conserva. Il ripristino conserva una copia della versione corrente. Le conversioni sono bloccate in presenza di job di progetto attivi e non coprono PCM floating-point o formati compressi con perdita. Passando a WAV viene disattivata la conversione automatica FLAC del progetto. Dettagli: `docs/PROJECT_MEDIA_CONVERSION_R210_IT.md`.

Sono passati 147 test mirati e altri 19 test mirati su profilo/conversione/UI, con sovrapposizione fra i gruppi; Ruff e sintassi JavaScript passano. Comprendono verifica audio senza perdita, file condivisi, scelta della sorgente da sostituire, ripristino, cancellazione manuale, quota, symlink e job attivi. Playwright e prove native reali non sono disponibili localmente; la CI completa e i registri di sicurezza rimangono da verificare.

# M-Live nel profilo utente — 2 novembre 2026

ID e parametro SYL sono configurati in **Profilo → M-Live**, con un pulsante per importarli da un proprio MTA. I valori predefiniti andrebbero sostituiti con quelli personali. Ogni export usa il profilo dell'utente che lo avvia; un job in background conserva uno snapshot all'avvio. I valori non vengono serializzati nei nuovi progetti. All'apertura di un progetto preesistente, una coppia completa personale può essere adottata nel profilo del proprietario solo se questo non è già stato configurato; in caso di più coppie diverse viene adottata la prima. Le coppie incomplete non vengono trasferite automaticamente. Gli allegati originali conservati da un MTA importato non vengono eliminati.

La CI precedente resta bloccata dalle revisioni sicurezza già documentate. RC **34/42 = 81,0% PRE-RC**.

# Merish: metadati predefiniti e lyrics miste — 2 novembre 2026

I valori predefiniti M-Live sono modificabili e andrebbero sostituiti con quelli personali. Questa versione sposta impostazioni e importazione nel profilo: l'export usa il profilo di chi avvia l'operazione e il progetto serializzato non contiene ID o parametro SYL. I dettagli di verifica e migrazione sono riportati nel checkpoint sopra.

Con righe lyrics a sincronizzazione mista, l'export mantiene tutte le righe, accordi e marker e passa a evidenziazione per riga, avvisando nella finestra di export. La temporizzazione originale delle parole nel progetto rimane intatta. Superati 90 test mirati MTA, compresi export completi MTA8/MTA16 con lyrics miste e marker e controllo del pulsante; Ruff e sintassi JS passano. I file sintetici per righe sono stati provati in precedenza, ma questa nuova combinazione e i metadati di default non sono ancora stati verificati su un nuovo export reale del progetto dell'utente. La CI resta bloccata dai quattro registri sicurezza obsoleti e le ultime modifiche browser non sono state ancora testate in CI. RC **34/42 = 81,0% PRE-RC**.

# CI 41419661058 — 2 novembre 2026

Il run completo sul commit `28b0e0f435de9d9cc2ea1e5d8d7f133dcd6db2ef` segnala 12 test falliti, 8.505 superati e 126 saltati. SAST e compilazione VST3 sono passati; i job dipendenti non sono stati eseguiti. Le correzioni della run precedente hanno ridotto i fallimenti da 24 a 12.

Quattro casi browser Stripe verificavano ancora che il pulsante di verifica scomparisse dopo un errore; ora controllano che la cronologia e il comando di riprova restino disponibili e che il pagamento rimanga sospeso. In quattro casi browser PayPal il pannello dei movimenti poteva essere aperto prima della fine dell'aggiornamento asincrono successivo alla risposta: il test attende ora il messaggio che viene pubblicato dopo il refresh, prima di aprire il pannello. Superati 193 test locali di regressione e Ruff; i 20 casi browser dei due file sono stati raccolti correttamente, ma Playwright/Chromium non sono disponibili nell'ambiente locale: occorre eseguirli in CI.

Restano quattro test di revisione sicurezza source-bound obsoleti. La scansione locale Bandit 1.9.4 ha rilevato zero HIGH, 21 MEDIUM e 150 LOW, con 11 nuove identità rispetto al registro: non sono state approvate automaticamente né sono stati aggiornati i soli hash. L'inventario dei delta è `docs/security/CI_41419661058_REVIEW_DELTA.md`, senza attribuire approvazioni. La CI resta quindi attesa rossa fino a una revisione effettiva dei sorgenti e dei finding. RC **34/42 = 81,0% PRE-RC**.

# CI 41387688751 — 2 novembre 2026

Sul commit `eb37017fb52aee5bac10b080a8a5bafcb6b9160f`, il job Quality fallisce con 24 test: 4 test di selezione/transport/lyrics non aggiornati, 16 test browser PayPal che aspettavano il successo su esiti ambigui, e 4 registri di revisione sicurezza non aggiornati. Altri 8.489 test superati, 126 saltati. I job SAST e VST3 SDK sono passati; i job dipendenti sono stati saltati.

Aggiornati i quattro test al comportamento attuale dell'Inspector, del focus timeline e dello spostamento non distruttivo delle parole. L'interfaccia pagamenti, dopo una verifica fallita, ricarica lo storico e mostra l'errore senza perdere le informazioni sui fondi trattenuti; l'admin ricarica il ledger anche dopo l'errore. I test browser e tre nuovi test API verificano il rifiuto fail-closed e la successiva riconciliazione soltanto con un esito ammissibile. Passano 175 test mirati e un test Node per l'interfaccia, più Ruff e controlli sintattici JavaScript; 4 prove browser del transport sono saltate perché Playwright non è disponibile in questo ambiente. I 16 casi browser PayPal modificati non sono stati eseguiti qui e richiedono CI/Chromium.

La scansione Bandit locale, 1.9.4, riporta zero HIGH, 21 MEDIUM e 150 LOW senza soppressioni; rispetto al registro precedente risultano 11 nuove identità e 8 non più presenti. Le quattro revisioni source-bound restano obsolete e i relativi test falliscono ancora: occorre una revisione effettiva delle differenze e dei nuovi finding, senza aggiornare gli hash come approvazione automatica. La CI non è dichiarata verde. Restano aperti anche i limiti hardware descritti sotto. RC **34/42 = 81,0% PRE-RC**.

# Merish5+ avvio MTA e testo finale — 2 novembre 2026

Riscontro hardware sugli export senza marker generati dall'app: MTA8 e MTA16, con e senza testo, partono da 0 e riproducono correttamente tutti i 12 suoni fino a 12 s; nei file con testo gli accordi cambiano a 0, 3 e 6 s e terminano con SOL. L'evidenziazione termina a 9 s come da dati di prova, ma l'ultima riga tornava bianca intorno a 10 s. L'utente ha confermato che tutte e quattro le prove A/B successive, per entrambi i formati, mantengono l'ultima riga evidenziata fino al termine. Il writer ora adotta la variante A: il terminatore COLORS è portato all'ultimo centesimo rappresentabile della durata audio e il precedente record indica il minuto del terminatore. L'utente conferma che sono a posto anche le quattro prove successive con marker INTRO/STROFA/FINALE, con e senza testo, MTA8 e MTA16. La prova hardware copre file sintetici di 12 s; i salti di minuto e durate molto lunghe sono verificati solo localmente. Restano da verificare il progetto reale Cherish senza compensazione, Xynthia2 e la CI. RC **34/42 = 81,0% PRE-RC**, nessun gate completo aggiuntivo.

L'utente chiarisce che in Cherish aveva spostato le tracce di circa 5 s per compensare un salto all'avvio sul Merish. Il confronto A/B sul suo Merish5+ usa gli stessi flussi e metadati salvo PreCntUSec: con 2000000 il file parte da circa 4 s e si sente solo l'ultima nota bassa; con 0 parte da 0 e tutte le cinque note basse e le sette alte sono udibili. L'export dei profili Merish MTA8/MTA16 imposta ora PreCntUSec=0 anche senza marker. L'eventuale pre-roll è audio sulla traccia click; nessun ritaglio o spostamento automatico della timeline. Le successive verifiche hardware sono riportate sopra. In precedenza sono passati 107 test mirati; per la correzione dell'evidenziazione sono passati altri 87 test mirati e Ruff. Due test MIDI aggiuntivi non sono stati eseguiti perché nel runtime locale manca mido. CI 41367770618 e revisioni di sicurezza restano aperte. RC **34/42 = 81,0% PRE-RC**, nessun commit o deploy.

---

# Editing timeline, metadati e export MTA — 2 novembre 2026

Il pulsante Elimina intervallo ora elimina anche i segmenti selezionati con lo strumento Select; lo split al cursore transport è disponibile con S e nel menu contestuale quando è attivo Split. Cmd/Ctrl+A dalla timeline seleziona tutti i clip; dalla testata tracce continua a selezionare le tracce. L'Inspector segue la selezione e lo slot MTA è modificabile anche sulla testata. Le nuove backing vocals vengono classificate come `choirs`.

Lyrics e chords vengono analizzati sull'audio renderizzato della timeline, quindi rispettano tagli, ritardi e insert della traccia; il worker server riceve PCM stereo 44,1 kHz. Se la traccia cambia durante l'analisi, il risultato non viene pubblicato. Madmom viene rilevato nell'ambiente del worker configurato e rimane soggetto al controllo delle autorizzazioni. Nell'editor combinato sono disponibili import/export JSON e delay cumulativo per lyrics e chords; gli editor singoli includono il delay e conservano la temporizzazione di parole/sillabe quando vengono spostati integralmente. Lo spostamento dei chords sgancia gli ancoraggi manuali, per poterli riallineare alla nuova posizione.

L'export MTA renderizza i clip e gli insert di ciascuna traccia, i livelli/pan/mute/solo, gli effetti temporali supportati e ora anche il volume master. Un insert attivo sul master non può essere applicato alla somma conservando esattamente le tracce separate: l'export lo segnala e richiede il bypass, invece di ignorarlo. I vecchi profili Merish non funzionanti non sono più proposti nell'export; B.Beat/DIVO e Generic restano selezionabili come non verificati. Le prove locali sul flusso audio decodificato iniziano vicino allo zero; il successivo confronto hardware del preconteggio spiega il salto iniziale come indicato nella sezione qui sopra. Nessuna verifica hardware o inferenza reale è stata effettuata in questo ciclo.

La CI 41367770618 e le revisioni di sicurezza restano aperte come indicato di seguito; nessuna nuova CI, nessun commit o deploy. La stima rimane **34/42 = 81,0% PRE-RC**, senza promozione di gate non verificati.

---

# CI 41367770618 e worker AI: correzione in verifica

Il commit a00e3be ha una CI fallita: oltre ai test di compatibilità MTA e waveform, alla contabilità e alle revisioni di sicurezza non aggiornate, vari test Playwright sui pagamenti raggiungono il timeout e un test SAM si è interrotto per un blocco SQLite. Il server segnalato rifiuta i worker AI: l'installatore configura ambienti Python separati, mentre la verifica precedente accettava solo l'interprete del server. Il registry ora ammette gli ambienti audio/SAM installati sotto /opt/mta, con marker e gruppo corrispondente, venv isolato e proprietà root non scrivibile da gruppo/altri. Anche il modulo interno unified può essere eseguito via Python se privo del bit eseguibile. È una fiducia nell'amministratore e nell'ambiente installato, non un'attestazione dei singoli pacchetti o modelli.

Corretti i test non aggiornati per slot MTA, undo waveform e suffisso .mta; la riconciliazione PayPal ora rifiuta prove JSON malformate. La prova della mancata riscossione distingue un GET di recupero dal POST di incasso. Localmente superati 191 test mirati, 81 test cronologia PayPal e 10 test adapter; Ruff dei file interessati passa. Playwright non è disponibile nell'ambiente locale; le quattro revisioni di sicurezza rimangono obsolete e non sono state automaticamente approvate. Serve una revisione esplicita e una nuova CI completa. Il funzionamento reale degli ambienti AI e dei modelli sul server non è ancora verificato. Nessun commit, deploy o intervento sul server. RC **34/42 = 81,0%, PRE-RC**; nessun criterio promosso.

---

# Export Merish con metronomo a zone o adattivo

Su richiesta esplicita dell’utente il metronomo generato come audio non blocca più l’export Merish sperimentale per BPM a zone/adattivi, nemmeno con marker. Il rendering esporta la traccia click presente nel progetto; le posizioni dei marker sono codificate in tempo assoluto con tempo MIDI costante e il metadata BaseBpm rimane quello base. La mappa BPM variabile non viene trasferita come mappa dinamica e la visualizzazione BPM dinamica sul Merish non è dimostrata. L’utente ha confermato il funzionamento di tutti i file dell’ultimo gruppo di prove; il nuovo percorso completo di export a zone/adattivo è verificato localmente e rimane sperimentale. Sono passati 121 test mirati (export MTA e beat sync), inclusi quattro export con click audio a tempo variabile e marker, Ruff del perimetro CI e controllo sintassi JavaScript. I vincoli indipendenti, come le righe con sincronizzazione granulare mista, restano invariati. RC **34/42 = 81,0%**, nessun commit o CI remota.

---

# Marker, testo a righe e MIDI a tempo variabile

Il 2 novembre 2026 l’utente conferma sul proprio Merish5+ per MTA8 e MTA16: nei file TEMPO apertura/play e posizione/salto dei marker sono corretti, ma non sono visibili cambi BPM; nei file RIGHE il testo avanza correttamente. Non è stato confermato il comportamento dei marker nei file RIGHE né che la mappa di tempo controlli la visualizzazione BPM o la sincronizzazione musicale. L’export sperimentale ora ammette marker anche con lyrics a righe, mantenendo il rifiuto per righe con sincronizzazione granulare mista/incompleta; BPM a zone/adattivi restano bloccati per i marker. I quattro originali analizzati contengono tutti un singolo evento MIDI di tempo, per cui non chiariscono la visualizzazione dei cambi BPM. Generati due export diretti MTA8/MTA16 con marker e lyrics a righe: sezioni SYL e XML coincidono con le prove RIGHE precedenti, nelle quali è stato confermato solo l’avanzamento del testo; marker e contenitore completo attendono riscontro. Preparati due file diagnostici da 20 s, MIDI 120→60 BPM a 4 s e marker a 2/10/18 s: se il tempo iniziale fosse applicato per tutta la durata, i tick corrisponderebbero a 2/7/11 s. I toni audio restano a intervalli fissi e non verificano la sincronizzazione musicale. Superati localmente 98 test mirati, Ruff perimetro CI, sintassi JS e decodifica audio dei quattro file. RC **34/42 = 81,0%**. Nessun commit o CI remota.

---

# Conferma marker senza testo

Il 2 novembre 2026 l’utente conferma sul proprio Merish5+ che entrambi gli export MTA8 e MTA16 dell’app, senza testo e con marker e toni ripetuti fino alla fine, funzionano bene. Il caso sintetico senza lyrics è quindi verificato su questo dispositivo; altri progetti, Xynthia2, marker con righe senza sincronizzazione granulare e BPM variabili restano aperti. Implementato generatore interno di prova per mappa MIDI a zone/adattiva usando MusicalClock, con test di conversione dei tempi assoluti; l’export generale resta bloccato per BPM variabili. Preparati quattro file diagnostici MTA8/MTA16 per confrontare marker con cambi di tempo MIDI 120/90/150 BPM e marker con testo solo a righe. I nuovi file attendono prova hardware. Superati 95 test MTA mirati, compresi 4/4 e 6/8, Ruff perimetro CI e controllo sintassi JavaScript. RC **34/42 = 81,0%**, nessun commit o CI remota.

---

# Marker senza testo e audio delle prove

Il 2 novembre 2026 l’utente conferma il funzionamento completo degli export MTA8/MTA16 con marker prodotti dall’app. Nelle due prove senza testo i marker funzionano, mentre l’audio è stato udito fino a circa 5 s. L’analisi locale mostra che nel file MTA16 di prova l’ultimo tono termina a 5,19 s e il resto dell’audio è silenzioso; in MTA8 i toni arrivano fino a 7,69 s su singoli slot. La durata del contenitore è 10,025 s. Non è dunque dimostrata un’interruzione del dispositivo: preparare test con toni ripetuti fino alla fine per entrambi i formati. Abilitato l’export sperimentale dei marker senza lyrics, con chiave importata e tempo fisso; se sono presenti lyrics restano richieste parole sincronizzate. Preparati due nuovi export completi con marker e toni ogni secondo fino al nono: su tutti gli stream sono stati verificati localmente i 10 impulsi e il MIDITK è identico alla prova senza testo che l’utente ha aperto. Resta da verificare il comportamento dei nuovi export completi senza testo e dell’audio sui dispositivi. Superati 90 test MTA mirati, Ruff perimetro CI e controllo sintassi JavaScript. RC **34/42 = 81,0%**. Nessun commit o CI remota.

---

# Marker T2 su MTA8 e MTA16

Il 2 novembre 2026 l’utente conferma sul proprio Merish5+ per entrambi i formati: T1 mostra marker selezionabili a 2/5/8 s e durata 10 s, ma non evidenzia l’ultima parola; T2 mostra marker selezionabili agli stessi tempi, durata 10 s ed evidenzia correttamente l’ultima parola. Implementato nell’export sperimentale T2 con MIDITK e PreCntUSec=0 in presenza di marker. Per evitare perdita silenziosa, occorrono righe tutte con parole sincronizzate, metadati testuali validi e modalità tempo fissa; marker senza testo granulare e con BPM variabili sono bloccati in attesa di prove. Due nuovi export completi dell’app hanno sezioni LYRICS/COLORS/MIDITK/CHORDS e XML identici alle rispettive prove T2 già confermate; l’intero nuovo contenitore richiede prova hardware. Sono stati preparati due export completi diretti dell’app e due ulteriori prove marker senza testo, non ancora verificate sul dispositivo. Verifiche locali: 88 test MTA mirati, inclusi export/import marker MTA8/MTA16, Ruff perimetro CI e sintassi JavaScript. La tonalità TKEY è testata per Dm; BaseKey/trasposizione e Xynthia2 rimangono aperti. RC **34/42 = 81,0%**; nessun commit o CI remota.

---

# Riscontro marker e tonalità Merish

Il 2 novembre 2026 l’utente riferisce sul proprio Merish5+: MTA16 A (solo TKEY Dm) mostra Dm; B (solo BaseKey 21) mostra 21; C (entrambi) mostra Dm. Tutti si aprono e vanno in play. MTA16 D e MTA8 D si aprono e riproducono, con marker selezionabili visualizzati a 4/7/10 s rispetto ai tempi MIDI 2/5/8 s. Il file di prova durava 12 s, come creato, non 10 s. Implementato TKEY dai metadata del progetto per la visualizzazione; il significato di BaseKey e l’effetto sulla trasposizione restano aperti. Export ordinario con marker ancora bloccato. Preparate prove con audio effettivo di 10 s, TKEY Dm e due ipotesi separate: MIDI anticipato di 2 s oppure PreCntUSec zero. La posizione e il comportamento dei marker devono essere verificati sul dispositivo. Verificati localmente codifica dei marker, TKEY negli export MTA8/MTA16, durata e decodifica audio delle prove; 85 test MTA mirati, Ruff perimetro CI e sintassi JavaScript superati. RC **34/42 = 81,0%**. Nessun commit o CI remota.

---

# Conferma hardware export granulare dell’app

Il 2 novembre 2026 l’utente conferma che tutti e tre gli export granulari completi generati dall’app funzionano correttamente sul proprio Merish5+: MTA8 parole, MTA8 lettere e MTA16 parole. È verificato il comportamento di queste prove sintetiche, non la compatibilità di ogni progetto né Xynthia2; sillabe, marker e tonalità rimangono da verificare. Analizzati quattro MTA originali: il campo TKEY e BaseKey differiscono tra brani; non sono sufficienti per ricavare una tabella generale. Implementato un generatore interno di probe MIDITK con marker MIDI e tempi assoluti; l’export ordinario continua a rifiutare marker attivi. Preparati cinque file sintetici: MTA16 con solo TKEY, solo BaseKey, entrambi; MTA16 e MTA8 con marker INTRO/STROFA/FINALE. Test locali di decodifica MIDI, audio e round-trip contenitore superati; mancanti risultati hardware. Superati 84 test MTA mirati, Ruff sul perimetro CI e controllo della sintassi JavaScript. RC **34/42 = 81,0%**. Nessun commit o CI remota.

---

# Evidenziazione granulare MTA8/MTA16

Il 2 novembre 2026 l’utente conferma sul Merish5+ audio e avanzamento a parole con finale nei tempi per le prove sintetiche MTA8 e MTA16, e avanzamento a lettere con finale nei tempi per MTA8. Aggiunti all’export sperimentale COLORS a parole o lettere, scelta nel progetto, uso opzionale dei tempi sillabici per lettere, verifiche di coerenza e conservazione della modalità nei metadata sincronizzati. Le sezioni LYRICS/COLORS/CHORDS dei tre nuovi export completi generati dall’app corrispondono byte per byte ai rispettivi file sintetici confermati; decodifica audio locale verificata. Superati 79 test mirati MTA e verifica del round-trip con ripristino delle parole e della modalità; Ruff perimetro CI e sintassi JavaScript corretti. I tre nuovi file completi attendono ancora riscontro sul dispositivo; sillabe, casi generali, marker, tonalità e Xynthia2 rimangono aperti. RC **34/42 = 81,0%**: non è chiuso il criterio generale di compatibilità. Nessun commit o CI remota.

---

# Conferma hardware export MTA8 e MTA16

Sul Merish5+ dell’utente, entrambi i file sintetici generati dall’export completo dell’app (MTA8 a 8 slot e MTA16 a 10 slot) riproducono tutte le tracce; testo a righe e accordi sono visibili e avanzano. Riscontro utente del 2 novembre 2026. Generate inoltre tre nuove prove private COLORS, con testo e accordi identici ai due export appena confermati: MTA8 con posizioni a parole o lettere, MTA16 con posizioni a parole. Audio decodificabile, sezioni testuali originali invariate e 256 eventi COLORS decodificati localmente; evidenziazione e tempi sul dispositivo sono ancora da accertare. Questo chiude la verifica delle due prove specifiche, non l’intera compatibilità del formato: rimangono sincronizzazione granulare, marker, tonalità, altri contenuti e Xynthia2. **RC 34/42 = 81,0%**; nessun criterio complessivo promosso automaticamente.

---

# Identificativo suggerito Merish

Su richiesta dell’utente l’identificativo osservato `068336` è il valore iniziale dei nuovi progetti e viene suggerito nell’editor dei metadata se il campo è vuoto. È modificabile e non è stato dimostrato universale. L’import di metadati può sostituire il valore iniziale se non ancora abbinato a parametri SYL; mantiene il blocco per conflitti con identità già configurate. I progetti precedenti con campo vuoto devono salvare i metadata per adottare il suggerimento. Nessun altro criterio RC è chiuso: **34/42 = 81,0%**.

---

# Riscontro hardware e export testuale sperimentale

RC **34/42 = 81,0%, PRE-RC**: nessun criterio RC viene chiuso sulla sola base di queste prove. Sul Merish5+ dell’utente i due MTA16 sintetici da 10 e 16 tracce riproducono 12 toni distinti per ciascuna traccia dalla 2 all’ultima e 12 toni più bassi sul click. Nei due MTA8 test 3/4 gli accordi sono corretti fino al SOL finale; il test 3 avanza per righe e il test 4 lettera per lettera. I riscontri precedenti sotto sono cronologici e superati dove contraddicono questo aggiornamento.

Implementati nell’export sperimentale testo a righe e accordi, con importazione esplicita dei soli metadati da un MTA personale; sincronizzazione per parola, marker e allegati originali conservati restano bloccati. Le strutture del test 3 sono riprodotte ma l’export testuale completo dell’app richiede prova hardware; non è stata verificata Xynthia2. Dettagli e limiti in `docs/MERISH5_MTA16_EXPERIMENTAL_IT.md`. Due prove private MTA8/MTA16 esportate dall’app sono state controllate localmente: sezioni LYRICS/CHORDS identiche al test 3 già provato, audio decodificabile, 8 e 10 stream rispettivamente; manca il riscontro hardware sul nuovo insieme. Verifiche: 62 test MTA mirati, Ruff sull’intero perimetro CI e sintassi JavaScript superati. Nessun commit o CI remota effettuati.

---

# Aggiornamento CI e Merish5 / Xynthia2

RC **34/42 = 81,0%, PRE-RC**. Baseline Git confermata `f544db6acb02216b33e0cdc6e69610f7102180c2`; la CI 41340688815 falliva su due import non utilizzati, ora corretti e Ruff completo locale passato. L'export usa `.mta`, CBR 320 kbit/s e stream di durata uguale. **Il caricamento di un MTA16 generato ex novo su Merish5+ rimane aperto**: la prova sintetica generata normalmente non si apriva, mentre un MTA16 originale dell'utente con l'audio interamente sostituito da toni sintetici si apre, riproduce e mostra il testo originale (riscontro utente). Anche due varianti distinte, con modifica a lunghezza invariata rispettivamente dei nomi delle tracce nell'XML e del titolo ID3 nel SYL, si aprono, riproducono e mostrano il testo (riscontro utente). Questi risultati non stabiliscono quali altri elementi del contenitore siano necessari e non validano un writer generico. L'analisi MTA8 è stata riaperta con prove sintetiche; i risultati sono descritti sotto. I file di prova derivati dall'originale sono riservati all'utente e non vanno inclusi nel repository. Nessun commit o CI remota dopo la correzione.

Il Merish5+ dell'utente ha inoltre aperto le due prove con eventi ricodificati: la variante C mostrava `TEST`, la D accordi `DO`; entrambe riproducevano i toni sintetici. La prova privata E, accorciata a 10,448 secondi con durata, indici e intestazioni audio aggiornati, è stata aperta e riprodotta sul Merish5+; la durata visualizzata è 10 secondi e lo spostamento funziona (riscontro utente). I contenuti originali ancora presenti nei metadati rendono E un esperimento privato basato su modello, non un export generico. F (writer di normalizzazione, blocchi audio di E invariati) si apre e permette riproduzione, indicazione durata e spostamento sul dispositivo; G (remux FFmpeg e normalizzazione) non si apre (riscontro utente). F e G differiscono per scala temporale, struttura delle tracce, allegati e disposizione dei cluster: non è ancora nota la causa del rifiuto. Le prove diagnostiche H/I/J/K isolano rispettivamente cluster grandi, scala temporale in millisecondi, descrizioni delle tracce di FFmpeg e allegati riscritti da FFmpeg; sono validate localmente, la loro rigenerazione di controllo è identica a F, ma manca ancora prova hardware.

Correzione writer: i CueClusterPosition vengono ora rimappati per ogni cluster effettivamente riscritto, anche quando il sorgente contiene elementi fra cluster; un riferimento inesistente causa errore anziché produrre indici errati. Test dedicati e di esportazione superati localmente. Il writer generico resta da validare su Merish.

Il Merish5+ apre e riproduce correttamente H, I e J (cluster grandi, scala dei tempi in millisecondi, tracce riscritte da FFmpeg); K (allegati riscritti da FFmpeg) non si apre: riscontro utente. Gli allegati di F e K contengono dati, nomi, MIME e descrizioni identici; cambiano ordine dei campi, UID e presenza del CRC-32. È stata verificata la ricostruzione binaria esatta dell'allegato FFmpeg da quello di F applicando quelle tre modifiche; L/M/N le isolano separatamente. Questi esiti non dimostrano che l'export generico sia già compatibile o che gli allegati generati oggi contengano tutto ciò che serve.

Prove L/M/N sul Merish5+: L (CRC) e N (nuovi UID) si aprono e funzionano; M (FileDescription prima degli altri campi) non si apre, secondo il riscontro dell'utente. Il writer sposta ora FileDescription in fondo a ogni AttachedFile, preservando i dati e verificando/aggiornando gli eventuali CRC dei contenitori interessati. Test unitari, di regressione e con un allegato FFmpeg reale superati localmente. La prova G corretta, con audio identico a G e allegati riordinati, è stata aperta e riprodotta sul Merish5+; durata e navigazione funzionano (riscontro utente). Prove P/Q/R/S: solo S (coppie SYL/XML originali e JSON aggiuntivo) si apre e funziona; P senza allegati, Q con i soli SYL e R con i soli XML non si aprono (riscontro utente). La compatibilità degli MTA generati ex novo e la struttura minima degli allegati restano da verificare. Le prove private T/U/V/W contengono, rispettivamente, XML generato, SYL minimo generato, nomi allegati cambiati e tutte queste modifiche insieme; i controlli locali sono superati; i risultati hardware sono riportati sotto.

Riscontro hardware T/U/V/W: T e W si aprono ma non vanno in play; U con SYL minimale generato funziona senza testo; V con nomi allegati nuovi funziona con testo. Il SYL minimo è quindi utilizzabile nella configurazione U, ma non sono stati verificati testo o accordi generati ex novo. L'XML generato in T/W non è ancora riproducibile: risultati delle prove X1-X5 riportati sotto.

Riscontro hardware X1-X5: X1 (padding XML rimosso), X3 (formattazione diversa) e X5 (NoteOn attivi) funzionano; X2 (XML generato) e X4 (UserId azzerato) si aprono ma non vanno in play. I quattro originali forniti dall'utente hanno lo stesso UserId. Non è ancora stabilito se serva quell'identificativo o un qualsiasi valore valido, né se altri campi dell'XML generato impediscano il play: risultati delle prove Y1-Y4 riportati sotto. Non inserire identificativi dell'utente nel repository o in valori predefiniti pubblici.

Riscontro Y1/Y2: i due valori alternativi sono rifiutati. Y3 (XML generato con l'ID dell'utente) funziona con testo originale; Y4 (XML e SYL generati, nomi nuovi) riproduce l'audio senza testo. Profilo Merish5+ MTA16 **sperimentale, solo audio** implementato per nuovi progetti: genera SYL/XML senza usare contenuti dell'originale, richiede un identificativo per progetto e lo recupera se disponibile senza conflitti importando i propri MTA. Export con lyrics, accordi, marker o allegati SYL/XML conservati è bloccato esplicitamente, per non perdere dati. La tonalità non viene trasferita e i file generati completamente dall'app sono in attesa di prova sul Merish con 10 e 16 tracce. Dettagli e limiti: `docs/MERISH5_MTA16_EXPERIMENTAL_IT.md`. Non promuovere il criterio RC prima della verifica end-to-end.

Ricerca MTA8: il manuale ufficiale Xynthia2 conferma 8 tracce con melodia allo slot 7 e click allo slot 8; non è stato trovato un campione originale pubblicamente scaricabile. Aggiunto profilo separato MTA8 Xynthia2 sperimentale audio-only, che applica la generazione degli allegati e le correzioni comuni e impone l'ordine 7/8; test automatici su stream, allegati e mappatura superati. L'ipotesi deriva dall'MTA16 e non è ancora confrontata con un originale MTA8 né verificata su Xynthia2. Il profilo DIVO/B.Beat ha ordine 7/8 invertito e non è stato modificato.

L'utente ha confermato che la prova MTA8 generata da progetto nuovo si apre e riproduce sul proprio Merish5+ PLUS, senza testo: ha udito due toni sull'uscita principale e un tono sul click. La verifica locale ha rilevato segnali in tutte e otto le tracce, ciascuna a un secondo diverso; non è ancora verificato se ogni slot sia udibile/routato singolarmente sul dispositivo o su Xynthia2. Il campo UserId è in chiaro e non è dimostrato sia una credenziale segreta, ma il suo legame con account o hardware e la portabilità non sono noti. Nessuna conclusione universale né identificativo personale nei sorgenti.

La successiva prova MTA8 con toni ripetuti ha prodotto il riscontro utente «si sentono tutti e 8 i toni per ogni traccia e anche per il click», più acuto. Il chiarimento successivo sull'isolamento SOLO è riportato sotto. Il test locale indipendente conferma otto stream con frequenze distinte e il click più acuto. Nessuna prova su Xynthia2, e le prove MTA16 da 10 e 16 tracce restano in attesa di riscontro separato.

Riscontro successivo: su Merish5+ la modalità SOLO riproduce soltanto la traccia scelta e senza SOLO si sentono tutte insieme. Questa verifica riguarda il file MTA8 sintetico e non dimostra la compatibilità su Xynthia2. Preparati due ulteriori file MTA8 con testi e accordi di prova codificati da zero, senza contenuti originali; il secondo include eventi COLORS. Lettura dei record generati, integrità del contenitore e decodifica audio sono verificate localmente. La visualizzazione e la sincronizzazione sul dispositivo restano da verificare; l'export nell'app continua a bloccare testi/accordi/marker finché non supportati.

Riscontro hardware test testo/accordi: nel test 1 testo e accordi avanzano; nel test 2 il testo si vede ma non avanza e gli accordi avanzano. In entrambi l'ultimo accordo risulta vuoto. In preparazione test 3/4 con evento finale riformulato e, nel 4, eventi COLORS distribuiti nel tempo: ipotesi ancora da verificare sul dispositivo. Export testuale nell'app ancora disabilitato. L'utente ha inoltre provato gli MTA16 da progetti nuovi: nel file da 10 ha udito solo gli slot 9 e 10, nel file da 16 gli slot 10-16; nessun click riferito. L'audio di ciascuno stream è presente localmente ma i toni precedenti duravano solo 0,18 secondi e iniziavano tra 0,55 e 8,05 secondi. Preparati test MTA16 con segnali ripetuti e controllo SOLO/routing; la causa del comportamento riferito non è ancora accertata.

---

# Aggiornamento - sincronizzazione beat r210

RC **34/42 = 81,0%, PRE-RC**. Ripresa: `MTA-0.3.0-r210-pre-RC-beat-sync-cumulative.zip`; dettagli e limiti in `BEAT_SYNC_R210.md`. Rilevamento beat di sorgente e fase riferimento con mappe progetto fisse, a zone e adattive implementato; ascolto reale e UI nativa restano da verificare. Nessuna nuova CI remota, nessun commit.

---

## Checkpoint precedenti (storici)

# Aggiornamento - matching, selezione ed export MTA

RC **34/42 = 81,0%, PRE-RC**. Ripresa: `MTA-0.3.0-r210-pre-RC-sync-export-selection-cumulative.zip`, dettagli in `SYNC_EXPORT_SELECTION_R210.md`. Matching a zone/adattivo con BPM sorgente costante; fase beat e sorgenti a tempo variabile ancora da completare. Select all e normalizzazione MTA implementati. Nessuna nuova CI remota, nessun commit.

# MTA 0.3.0-r210 - stato corrente

**Verso la RC: 34/42 = 81,0%, PRE-RC**, perimetro `precommercial-20261030`; A4/A5 chiusi, nessun criterio promosso in questo checkpoint.

Riprendere da `MTA-0.3.0-r210-pre-RC-editor-workflows-cumulative.zip`, `EDITOR_WORKFLOWS_R210.md` e `validation/r210/editor-workflows/result.json`. Baseline Git `ee4e37fd30c39a72638b303b01ca0cd5b090f272`, ultima full CI nota `41156985339`; commit all'utente, nessuna nuova CI remota.

Implementati matching tempo/pitch a zona costante con riferimento e valori modificabili, guadagno e undo/redo waveform, delay lyrics e protezione PDF chord/lyrics. I tipi progetto, MIDI quantize, transport musicale e le icone erano già presenti e sono stati verificati. La sincronizzazione con fase automatica e BPM sorgente variabile resta incompleta; qualità musicale e zoom Windows/macOS/Linux/Android/iOS richiedono collaudi reali. Manuali utente HTML/PDF IT/EN aggiornati.

Selezione finale 156 passati, 0 skip, zero fallimenti/errori; Ruff e gate di revisione passano. Restano **A6,B6,C6,F4,F5,F6,G5,G6**; accesso SAM gated ancora da verificare sul server. Dettagli e limitazioni nel rapporto.

Commit cumulativo suggerito: `Recover payments and improve AI security, audio editing, and SAM setup`. Versioni precedenti in `development-history/before-editor-workflows-20261101/`.

### Timeline e lyrics — richieste completate

Tracce vuote audio/MIDI da menu contestuale; inserimento dei file del progetto nelle tracce; copia/incolla e trascinamento dei segmenti tra sorgenti diverse. I trasferimenti pubblicano una nuova sorgente PCM e conservano gli originali per undo/redo, riapertura e archivi. Le sovrapposizioni e i trasferimenti obsoleti sono rifiutati prima della pubblicazione.

Divisione delle lyrics >=40 caratteri su import JSON, estrazioni Whisper e recupero remoto, con tempi affidabili conservati oppure stimati e ancoraggi degli accordi rimappati. Avvisi e azione Dividi negli editor. Dettagli e limiti: `TIMELINE_MEDIA_R210.md`.

**RC generale invariata: 34/42 = 81,0%.** Le funzionalità di questo batch sono implementate e verificate localmente; nessun criterio esterno viene promosso senza la relativa evidenza. CI remota, browser grafico e prova hardware nativa restano da verificare.

### Hotfix CI 41473520966 — dopo il commit 8bc97f4

Baseline confermata: `8bc97f4385b609a601da898d51dbb8f07937a1ab`. Corretti i test non aggiornati alle modifiche di menu, slot/ritardo, lyrics e tastiera. Il worker ritenta esclusivamente la lettura originale dei limiti quando SQLite è temporaneamente occupato; nessuna ripetizione di scritture contabili e nessun fallback che ignori limiti/barriere. Danni e contesa persistente conservano il comportamento di arresto.

La suite mirata che comprende tutti i fallimenti del run, guardian/cutover, contesa DB e regressioni di timeline/lyrics passa con 112 test. Le revisioni di sicurezza sono riallineate ai sorgenti senza nuove disposizioni automatiche: i contesti Bandit/AST dei processi e delle chiamate di rete restano identici. Dettagli: `CI_41473520966_R210.md`.

RC **34/42 = 81,0%**, senza promozione di criteri esterni; nuova full CI remota da verificare sul commit successivo. Il messaggio di commit suggerito riguarda soltanto questo hotfix.

### Hotfix CI 41491614671 — revisione dei test di identità gestita

Baseline: `5e9743d1a2938be9689d9e88e1afb98468b4fe77`. Il run ha un solo fallimento: il test di portabilità creava due revisioni dei permessi e ne pretendeva la stessa impronta. La fixture ora trasferisce la stessa revisione ai due host; i test forzano anche uno scarto di 60 secondi e confermano separatamente che una nuova revisione debba cambiare l'impronta. I test authority/worker condividono lo stesso documento di policy quando intendono variare soltanto l'installazione del modello.

Nessuna modifica ai sorgenti applicativi, alle licenze o ai manifest di sicurezza. Rapporto: `CI_41491614671_R210.md`. **RC 34/42 = 81,0%**, nuova CI remota da verificare sul prossimo commit.

Verifica finale hotfix 41491614671: **550 test passati, zero skip/fallimenti/errori**, Ruff superato; 566 sorgenti runtime invariati e revisione di sicurezza coerente.


## 2026-11-03 — normalizzazione MTA e installazione Mega 53

- Normalizzazione MTA: misura e guadagno escludono click, accordi generati e tracce contrassegnate nell’Inspector; slot misti separati fino al ricalcolo, clipping rilevato, tracce mute effettivamente silenziose. Test locali PCM/MP3 per MTA8/MTA16; verifica fisica su Merish ancora necessaria.
- Amministrazione: installazione locale esplicita Mega 53 con commit Git fissato, YAML/checkpoint ufficiali verificati, ambiente separato, caricamento stretto del modello e pubblicazione solo a verifica superata. Job annullabile, esecuzione effettiva e GPU ancora da validare. I test automatici simulano download e installazione.
- Ancora aperto: installazione remota dei worker e installazione web completa di tutti i runtime accessori non già coperti dalle ricette esistenti; non dichiarare chiusa l’area fino a test reali. Nessun server reale è stato modificato.

## CI 41673509118 — correzione permessi eseguibili

Il commit da01cdd ha perso i bit eseguibili su tre file che nel commit precedente erano 100755. Questo ha causato sette test falliti, compreso il controllo dell'adapter Demucs. L'archivio cumulativo conserva ora questi tre file come 100755 e include una patch Git per ripristinare i bit nell'indice anche sui filesystem che non conservano il permesso Unix. I sette test interessati sono stati ripetuti localmente con esito positivo. La full CI deve essere rieseguita dopo il commit; restano aperte le prove reali su hardware e l'installazione AI remota.

## CI 41688455408 — collocazione del rapporto

La CI conferma il ripristino dei permessi. Il solo test fallito riguarda il rapporto Markdown nella radice, riservata ai README. Il rapporto è stato spostato in docs/.

## Messaggistica tra account e pulsanti di export

- La campanella con contatore dei non letti è disponibile nelle pagine dell’editor e dell’account, incluse le sezioni amministrative. Apre una dashboard flottante e richiudibile per conversazioni tra due account attivi e confermati, indipendenti dai progetti. Gli aggiornamenti arrivano entro circa sei secondi a pagina attiva.
- La dashboard gestisce testo, immagini, audio e video. Gli allegati sono verificati lato server, con limite di 20 MiB per file e quota di 512 MiB per mittente. Le conversazioni restano disponibili ai partecipanti finché gli account e i relativi dati sono conservati. Le email sono accodate sul server e contengono un avviso generico e, con URL pubblico configurato, il link alla dashboard. La consegna richiede SMTP configurato.
- Reso esplicito il contrasto e il rendering delle etichette nei pulsanti della scelta formato, dei parametri di export e della mappatura MTA.
- **RC invariata al 73%**. Questo batch aggiunge una funzionalità al perimetro e non chiude un gate esterno. CI remota, verifica visiva nel browser e consegna SMTP su server reale da confermare.

## CI 41717062183 — cutover e revisione sicurezza dopo la messaggistica

- Baseline verificata contro l’albero Git del commit `e54f7113fd26d01592dcb2a11e0895e024e5e799`. La full CI ha riportato 101 test falliti e un falso positivo Gitleaks sul digest pubblico di `app/auth.py`.
- Il cutover riconosce esplicitamente `direct_messages` come tabella di comunicazione. La prova di cutover in entrambe le direzioni conserva i messaggi esistenti e il controllo continua a rifiutare tabelle ignote o storico finanziario inatteso.
- Un nuovo collegamento SQLite può ripetere una sola volta la lettura iniziale della barriera su BUSY/LOCKED. L’errore persistente e le prove mancanti continuano a bloccare l’operazione. Il test browser del profilo aspetta il pulsante di annullamento con un’asserzione Playwright mantenendo il conteggio atteso.
- Il registro Bandit marca i digest pubblici con `sha256:` e li confronta integralmente. La regola Gitleaks responsabile del falso positivo è stata verificata sulla riga originale e su quella corretta. Nessuna allowlist aggiunta. Le disposizioni Bandit restano le stesse e le verifiche degli inventari restano attive.
- **RC 73%**. Le verifiche locali coprono API, cutover, cronologia privata, contesa e inventari. Chromium e lo scanner Gitleaks completo vanno rieseguiti nella prossima full CI.

## Riconoscimento accordi e recupero BTC-HCQT

- Il checkpoint Beatles-FT è stato ritirato dall’autore. I pesi del BTC originale usano un front-end diverso e il modello GGUF disponibile dichiara una licenza non commerciale. MTA non scarica queste alternative come sostituti HCQT.
- Per abilitare un checkpoint HCQT compatibile e autorizzato, l’amministratore imposta `MTA_BTC_HCQT_CHECKPOINT_URL` (HTTPS, senza credenziali o query) e `MTA_BTC_HCQT_CHECKPOINT_SHA256` nel servizio. Nel pannello dei permessi dei modelli registra l’autorizzazione per `btc-hcqt`, con il riferimento HTTPS alla prova e il frammento `#sha256=<digest>`. Dopo il riavvio usa **Scarica modello** per BTC-HCQT. Per sostituire un’installazione precedente, rimuovila esplicitamente dal gestore modelli. Il download usa l’interprete AI configurato e richiede PyTorch ≥ 2.6. I pesi non vengono inclusi nel pacchetto.
- L’installazione usa sorgenti fissati a commit Git, scarica solo i file di codice necessari da BTC-ISMIR19 e controlla SHA-256 e autorizzazione sul checkpoint. Una prova CPU su audio sintetico carica il corpo BTC e il front-end HCQT prima della pubblicazione atomica. Le installazioni esistenti sono conservate. I nuovi checkpoint sono verificati anche in inferenza.
- Il catalogo distingue file presenti, autorizzazione e possibilità di download. Gli errori di download e di uscita del worker mostrano un codice diagnostico senza esporre percorsi del processo o stderr al client. Il proprietario originale del job e i controlli di contabilizzazione restano in vigore.
- La lettura della barriera riprova una sola volta in caso di BUSY/LOCKED e distingue l’indisponibilità persistente. Il worker Chromagram accetta progetti con BPM assente. Rimangono da verificare Chordino e ChordFormer sul server effettivo e un checkpoint HCQT reale autorizzato.
- **RC 73%**. La baseline è il pacchetto del cutover verificato dalla full CI 41730671538. Questo aggiornamento richiede una nuova full CI.

## Gestione completa di modelli e runtime AI · r210

- **Amministrazione → Modelli AI** separa i runtime dai modelli. Le azioni lavorano sull’intero modello. La rimozione BTC-HCQT include pesi, file e metadati della sua directory gestita, anche per una vecchia installazione Beatles-FT incompleta. La manutenzione per singolo file è in una sezione avanzata.
- Download, installazioni e rimozioni aprono una finestra di progresso. I job che pubblicano misure mostrano una percentuale. Gli altri mostrano una barra indeterminata fino alla risposta o allo stato terminale. I job di rimozione usano la stessa protezione contro le modifiche durante l’inferenza.
- Il runtime audio gestito è un unico ambiente per Whisper, accordi, marker, Demucs, DrumSep e backing vocals. L’installazione locale verifica le dipendenze prima di cambiare l’instradamento, senza riavviare il server o modificare `mta.env`. La rimozione elimina il runtime gestito e conserva i pesi. Per un ambiente provisionato fuori dal gestore web, il tasto disattiva l’instradamento. Le installazioni ACE esterne e i worker remoti si gestiscono sul relativo host. Su installazioni prive dell’installer o di accesso alla directory di sistema l’azione non è disponibile.
- Mega 53 ha azioni distinte per il runtime gestito e il checkpoint v1.0.21. Il modello viene installato solo dopo verifica dei byte. La procedura guidata del runtime verifica anche il caricamento stretto.
- I pannelli di diritti e permessi dei modelli sono in **Modelli AI** sul server e nelle **Impostazioni** native. Le conferme e i controlli di licenza preesistenti restano in vigore.
- Nuovi motori accordi **ChordMini BTC distillato** e **ChordMini 2E1D / ChordNet** con codice e checkpoint fissati a commit. L’installazione scarica solo il checkpoint selezionato, controlla la sua identità e prova il caricamento PyTorch weights-only con inferenza CPU prima di pubblicare l’installazione. Richiedono autorizzazione documentata per i pesi e PyTorch ≥2.6. I benchmark pubblicati motivano la valutazione ma non garantiscono un miglioramento per ogni traccia MTA.
- Corretto il parsing dell’output BTC-HCQT in `master` e la distinzione fra `maj7` e dominante. Verificate localmente le azioni amministrative e i gate di sicurezza. Rimangono la full CI e la prova con runtime e pesi reali. **RC 73%**.

## CI 41759036727 · cache frontend e test delle impostazioni licenze

Baseline verificata contro tutti i blob e i permessi del commit `819d13405480289b1e9e83e4df50d4df106e9783`. SAST, dipendenze e compilazione VST3 sono passati. Il job di qualità ha riportato cinque fallimenti, 8913 test passati e copertura 78,31%.

Il riferimento di app.js conserva nuovamente il prefisso della release `0.3.0-r210`, seguito dal suffisso del batch. I quattro casi Chromium IT/EN e server/native verificano ora i permessi nella relativa pagina delle impostazioni. La prova nativa usa l’effettiva funzione showNativeSettings; la prova server controlla il contenitore distribuito nel tab Modelli AI. Restano coperti il consenso al download degli asset, il salvataggio dei permessi e la richiesta di sintesi vocale.

Ruff e 100 test locali passano, inclusi i gate di sicurezza e la gestione completa dei modelli. I quattro casi browser sono stati tentati con Chromium di sistema ma l’ambiente blocca la creazione del socket Unix del browser, prima del caricamento della pagina. Con la configurazione standard sono saltati per assenza del binario Playwright. La loro esecuzione deve essere confermata in full CI. I registri di sicurezza restano coerenti perché questo hotfix modifica soltanto HTML, test e stato sviluppo. **RC 73%**.

## CI 41806860730 · pubblicazione rolling early-main

Baseline verificata contro tutti i blob e i permessi del commit `f8ed2c37f95a08ed1c9b887390ab2fb100503fb3`. La full CI conferma **8918 test passati, 126 saltati e copertura 78,31%**, inclusi i quattro casi Chromium delle impostazioni licenze. Superati anche sicurezza, container, pubblicazione Docker, VST3 e build Windows, macOS, Linux, Android e iOS. Il solo job fallito è la pubblicazione rolling early-main: una chiamata DELETE di un allegato precedente restituisce `unexpected end of JSON input`. Il log non espone lo stato HTTP della risposta fallita.

La cancellazione usa ora `gh api --include --silent`, acquisisce lo stato HTTP e riprova fino a quattro volte con attese di 2, 4 e 6 secondi. Un 404 conferma che l’allegato è già assente, anche dopo una risposta troncata; 401, 403 e 422 interrompono immediatamente il job. Gli errori persistenti bloccano l’upload. Restano la pulizia degli allegati delle revisioni precedenti, l’elenco paginato e la pubblicazione con sostituzione dei nomi esistenti. L’elenco temporaneo usa la directory RUNNER_TEMP del job.

**124 test locali passati**, inclusi 16 casi che eseguono il vero step Bash del workflow con Git e GitHub CLI simulati: risposta vuota 204, errore JSON, 502/429 con recupero, 404 dopo cancellazione, permessi negati, errore persistente, release nuova o già parzialmente ripulita e identificatore non valido. Ruff, parsing YAML, sintassi Bash e gate degli inventari di sicurezza superati. I sorgenti applicativi e i registri di sicurezza sono invariati. Nessuna pubblicazione remota eseguita durante la verifica; il percorso corretto sarà confermato dalla prossima full CI. **RC invariata al 73%**.
## 2026-11-08 · Avvisi sui tempi delle parole nelle lyrics

Baseline verificata contro tutti i blob e i permessi del commit `847c9ffe5c67cd5c2ba930a01d7730835eec6880`, confermato dalla full CI 42284335566. La correzione Demucs nativa fa parte del cumulativo.

In **Edit Lyrics** le righe con problemi di sincronizzazione mostrano un simbolo di pericolo e un avviso espandibile. Il dettaglio identifica numero e testo della parola, inizio, fine e limite violato. Sono rilevati sovrapposizioni, durata non valida o nulla alla risoluzione MTA di 10 ms, parole prima della riga o oltre la riga successiva, la fine esplicita della riga e la fine audio. Sono segnalati anche inizi di riga coincidenti o troppo vicini e, in modalità caratteri, tempi di sillaba non validi. Le righe disabilitate o eliminate sono escluse dal controllo e dai limiti fra righe attive.

Gli avvisi si aggiornano durante le modifiche, l’inserimento, la divisione, la cancellazione, la riconciliazione dei timestamp e il delay generale. La verifica anticipa la stessa conservazione o invalidazione delle parole applicata dal salvataggio dell’editor. Il riepilogo indica quante righe richiedono attenzione. L’editor combinato Lyrics + Chords + Markers mostra gli stessi dettagli accanto alle righe interessate.

Verificati **152 test locali distinti**, Ruff, sintassi JavaScript e gate degli inventari di sicurezza. I nuovi test confrontano i casi di rifiuto con l’encoder Merish effettivo e verificano visualizzazione, traduzioni IT/EN, aggiornamenti e escaping del testo nei normali entry point degli editor. Un test Chromium aggiunto resta saltato per assenza del pacchetto Python Playwright. Il tentativo con Chromium di sistema termina prima del caricamento della pagina perché l’ambiente nega i socket Unix. La prova visiva deve essere eseguita nella prossima full CI. **RC 73%**.



## 2026-11-08 · Correzione automatica dei tempi lyrics

Baseline verificata contro tutti i blob e i permessi del commit `4abc9eeea3ecce09dcee40df3a1501e6c87eb866`. I run 42497190375 (matrice runtime offline) e 42500816485 (pacchetti server firmati) sono conclusi con successo. Il run principale 42497190311 risulta ancora in esecuzione al controllo durante questo batch.

- Ogni problema nell’editor Edit Lyrics e nell’editor combinato Lyrics + Chords + Markers ha un pulsante **Correggi**. Il pulsante **Correggi tutti** applica una correzione globale alla bozza.
- Una parola che supera la fine riga, l’inizio della riga successiva o la fine audio viene accorciata. In caso di sovrapposizione viene prima anticipata la fine della parola precedente, preservando l’inizio della successiva quando possibile. Se i tempi vicini occupano lo spazio necessario, vengono accorciati e ridistribuiti entro i limiti della riga. I segmenti corretti rispettano la risoluzione MTA di 10 ms. I casi gestiti includono durata nulla o invertita, inizio prima della riga, collisioni fra inizi riga e tempi delle sillabe.
- Le correzioni conservano testo, parole e sillabe e aggiornano gli avvisi. Si applicano al progetto con **Salva**. La chiusura senza salvataggio conserva il progetto precedente. Nell’editor combinato ogni correzione è un’operazione Undo/Redo e mantiene gli anchor manuali identificabili. Una combinazione che non può contenere neppure gli intervalli minimi produce un avviso sulla riga e lascia la bozza intatta.
- Verificati **175 test locali distinti**, Ruff, sintassi JavaScript e inventari di sicurezza. I test verificano il passaggio bozza → salvataggio, l’Undo/Redo con anchor, le correzioni individuali e globali contro l’encoder Merish e 300 combinazioni deterministiche di tempi errati. Il test Chromium esteso copre i pulsanti singoli, Correggi tutti e il salvataggio, ma resta saltato localmente per assenza del pacchetto Python Playwright e deve essere eseguito nella prossima full CI. **RC 73%**.


## 2026-11-08 · Leggibilità dei pulsanti Edit Lyrics

Baseline del commit `6cb439f520d285905425a100bb3f00b61b0e10cd`, confermata dai run CI 42508613766, 42508613774, 42508613777 e 42516890572. La full CI precedente ha superato 8976 test con copertura 78,32%.

Il testo chiaro dei pulsanti di Edit Lyrics poteva apparire sullo sfondo chiaro predefinito del browser. Lo stile ora definisce sfondo scuro, bordo, colore del testo e text-fill, dimensione del font e focus. Sono coperti barra, azioni per riga, Correggi, Correggi tutti e pulsanti del footer. Salva ed Elimina mantengono colori distinti. Gli stati disabilitati sono leggibili e i pulsanti con attributo hidden restano nascosti anche in presenza delle regole display del modal. Il riferimento CSS è aggiornato per il caricamento della nuova versione.

Verificati 55 test locali e Ruff. La valutazione della cascata CSS sulle classi dei pulsanti a larghezze 390 e 1000 px restituisce contrasto minimo 6,49:1 per i controlli attivi. Il test Chromium esistente controlla ora colore effettivo, dimensione del testo e visibilità di Correggi tutti. Resta saltato localmente per assenza del pacchetto Python Playwright. Il tentativo con Chromium di sistema termina per mancata autorizzazione ai socket prima del caricamento della pagina, quindi la prova nel browser è demandata alla prossima full CI. **RC 73%**.

## 2026-11-08 · Bootstrap amministratore atomico · CI 42526956652

Baseline `186dc010a034eaecb1d57e14dc91f408278686dd`, verificata contro tutti i blob del repository. I run 42526956672 (CodeQL), 42526956599 (runtime server offline) e 42528439595 (pacchetti server firmati) sono verdi. La full CI 42526956652 termina con 8975 test passati, 126 saltati e un errore di setup: due inizializzazioni concorrenti leggono la tabella utenti vuota e tentano entrambe di inserire l’admin, causando `UNIQUE constraint failed: users.email`. Copertura 78,32%; gli installer dipendenti dal quality gate sono saltati. Il test Chromium dei pulsanti Edit Lyrics è passato in questo run.

Il bootstrap acquisisce ora una transazione SQLite `BEGIN IMMEDIATE` prima di leggere la tabella utenti, serializzando controllo e inserimento anche tra processi diversi. Le inizializzazioni successive conservano l’identità esistente senza cambiarne ruolo o password. Password non configurata, vincoli di integrità, propagazione degli errori e rollback mantengono il comportamento previsto.

Verificati **409 test locali distinti**, inclusi i 304 casi della suite di accettazione diritti coinvolta nel fallimento, nove regressioni del bootstrap (2/8 thread, quattro processi indipendenti, transazione al momento della lettura, account preesistente, password assente ed errore con rollback) e 96 controlli di autenticazione, contesa e inventari di sicurezza. Ruff e scansione Bandit senza soppressioni passati: nessun nuovo finding; inventari aggiornati soltanto per il digest del sorgente e le tre righe di offset dopo il bootstrap. La full CI resta da rieseguire sul prossimo commit. **RC 73%**.

## 2026-11-10 · BS RoFormer basso opzionale e ricerca separazione voci

Baseline verificata contro tutti i blob GitHub del commit `6dae37ec8128e07aeb59e20798c7e68ea7193daa`. I run 42532106166, 42532106179, 42535653364 e 42532106181 sono verdi; la full CI ha superato 8985 test, copertura 78,32%, inclusi bootstrap concorrente e pulsanti lyrics nel browser.

- Aggiunti due profili opzionali dello stesso checkpoint ZFTurbo v1.0.12: basso + accompagnamento e quattro stem. Demucs resta predefinito. Sono selezionabili anche Solo basso e Accompagnamento senza basso. Il residuo è calcolato in float; non avvengono sostituzioni silenziose per cardinalità incompatibili. iOS inoltra questi profili al server.
- Percorso locale/native e adapter server registrato usano la stessa identità del checkpoint e una policy separata, disabilitata per default. Il grant MIT dell’autore riguarda i pesi precisi; non è esteso a SW né interpretato come approvazione automatica delle condizioni dei dati MUSDB18-HQ. Il dossier resta visibile nelle impostazioni delle licenze.
- Installer amministrativo web con scelta CPU/CUDA/ROCm, avanzamento, source commit fissato, hash e dimensioni di YAML/checkpoint, caricamento rigoroso prima della ricevuta di attivazione, rollback e rimozioni separate di runtime e pesi. L’installer agisce sul nodo locale, non configura worker remoti. Nessun download durante inferenza.
- Sulle tracce esistenti vengono renderizzati editing, gain di ingresso e insert prima dell’eventuale ritaglio della selezione timeline; è audio pre-fader. Gli output dell’intervallo conservano il relativo inizio e non sovrascrivono stem precedenti. La sorgente originale rimane disponibile.
- Verificati dalla release ufficiale entrambi i file: checkpoint 527385512 byte, SHA-256 `3e9daecd70aaed5b5a0d1f861cc4d77eaa45afb3fc6301b1cf32c1be0f5868fb`; YAML 4566 byte, SHA-256 `d8afb980318d0c08b9c2e24a7adc00d4f3150320c127a7e4de861800d1321939`. Non è stata caricata/eseguita la rete neurale reale in questo ambiente.
- Passati **516 test funzionali**, 66 controlli di sicurezza/identità e 44 controlli amministrazione/documentazione (alcuni casi sono comuni ai gruppi: non sono sommati come test distinti). Ruff e sintassi JS passati. Bandit: 191 finding, nessuno HIGH; quattro finding LOW nuovi dell’installer a comandi fissi sono stati esaminati individualmente. Inventari aggiornati con i confini e le prove dell’integrazione. Test con processo sintetico, DSP reale e route progetto verificano forma/finitezza audio, residuo, annullamento, revoca, posizione dell’intervallo e conservazione degli originali.
- Aggiornati e rigenerati i manuali amministratore IT/EN, con verifica visiva delle nuove sezioni nei PDF. Il documento `BASS_SEPARATION_AND_VOCAL_CANDIDATES_R210_IT_EN.md` contiene configurazione, identità/licenze e ricerca per cori e duetti: Karaoke lead/backing, Duet BS/Mel RoFormer, Cyru5/MedleyVox, UNMIXX e Male/Female. Sono candidati di ricerca, non nuovi backend attivati. `mel-band-roformer-deux` è voce/strumentale, non un modello per separare un duetto.

Restano da completare: revisione documentata delle condizioni dei dati di training per il deployment, installazione effettiva CPU/GPU sul nodo dell’utente, inferenza neurale reale, ascolto A/B rispetto a Demucs e nuova full CI. L’integrazione del basso è implementata ma non certificata musicalmente. **RC 73%**, invariata fino alle verifiche reali.


## 2026-11-11 · Ripresa Work #17, recupero degli stem e checkpoint persistenti

Recuperati il cumulativo BS RoFormer e le correzioni del runtime dalla conversazione dopo il riavvio dell'ambiente temporaneo. Verificati SHA-256 e CRC dei 5434 elementi, base GitHub `6dae37ec8128e07aeb59e20798c7e68ea7193daa` e conservazione dei file e dei permessi. L'utente ha autorizzato esplicitamente push su main e full CI, con il messaggio `Add optional verified BS RoFormer bass separation [full-ci]`. Il vecchio commit locale 64517cb non è mai stato pubblicato; il ripristino produrrà un nuovo SHA.

I WAV sono preparati prima della pubblicazione. I collegamenti esclusivi impediscono sovrascritture; errori gestiti, annullamento, revoca e callback fallita rimuovono solo i file creati dall'operazione, preservando eventuali sostituzioni. Input vuoto/non finito e overflow del residuo sono rifiutati. Non è dichiarata atomicità dell'intero gruppo in caso di morte del processo o perdita di alimentazione.

Verifica: 214 test distinti (80 basso/default, 134 amministrazione/policy/selettori/inventari), Ruff completo, sintassi JS e controllo whitespace. Bandit corrente: 191 finding, 170 LOW, 21 MEDIUM, zero HIGH, senza soppressioni né nuove identità. Censimento dei confini invariato. La full CI e le prove neurali/hardware/ascolto restano da verificare. RC **73%**, invariata.

Regola di continuità richiesta dall'utente: mantenere sempre in ChatGPT Library l'handoff corrente e i cumulativi con modifiche non ancora pubblicate con commit verificato, prima di fermarsi o chiedere autorizzazioni. Il checkpoint completo e l'handoff sono salvati prima del push; l'handoff viene aggiornato con SHA remoto e CI dopo la pubblicazione.

## 2026-11-11 · Continuità di annullamento e diritti BS RoFormer

Ripresa dal commit locale `a416a2200c4e2e72e762ceff6ebd42df7e84a16c`, ancora non pubblicato; `main` remoto verificato su `6dae37ec8128e07aeb59e20798c7e68ea7193daa`. Un annullamento viene controllato prima e immediatamente dopo il rendering della traccia, evitando di proseguire verso ritaglio o inferenza. Il rendering già avviato non è interrompibile a metà. Dopo il callback di progresso finale si ricontrollano revoca dei diritti e annullamento: in entrambi i casi gli stem pubblicati dall’operazione vengono rimossi, preservando gli altri file. La verifica non rende atomico il gruppo in caso di arresto improvviso.

Passati **54 test** di runtime, progetto e installer, inclusi sei nuovi casi su annullamento prima/durante il rendering e annullamento/revoca dal callback finale; **61 test** degli inventari e dei gate di sicurezza; Ruff sui file modificati. Nuova scansione Bandit: 191 segnalazioni (170 LOW, 21 MEDIUM, nessuna HIGH), zero nuove identità e nessuna soppressione. La full CI su questo lavoro e le prove neurali reali restano aperte. RC **73%** invariata.

## 2026-11-11 · Evidenze diritti BS RoFormer e stato pubblicazione

Riesaminate la risposta dell'autore sul checkpoint esatto, la release e la pagina ufficiale MUSDB18/HQ. Il dossier IT/EN distingue dichiarazione MIT dei pesi, condizioni dei brani di training e diritti sui brani degli utenti; registra gli elementi necessari per la decisione del deployment senza dedurre un divieto o un'autorizzazione automatica per i pesi. Nessun cambiamento alle policy: modello disabilitato per default. Inferenza reale CPU/GPU, ascolto A/B e decisione per il deployment restano aperti.

Checkpoint cumulativo e bundle precedenti verificati con SHA-256. GitHub `main` è ancora `6dae37ec8128e07aeb59e20798c7e68ea7193daa`; i commit locali `a416a22` e `66a5698` non sono pubblicati. Il push diretto richiesto dall'utente è stato respinto dalla revisione automatica, che lo ha giudicato insufficientemente autorizzato e ha vietato vie indirette. Nessuna full CI è stata avviata sui commit locali. Questo aggiornamento è documentale: non sono stati rieseguiti i test funzionali precedenti. **PRE-RC 73%** invariata.
