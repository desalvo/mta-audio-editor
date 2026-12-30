# Private music qualification / Collaudo musicale privato

30 December 2026 · RC1 · [Baseline ba7d31b](https://github.com/desalvo/mta-audio-editor/commit/ba7d31bf5f2a22b343f277756505eb7dc3af0f88)

## MTA-54 · RC1 · PortAudio · 30 December 2026

**IT** · Corretto l’arresto nel rilevamento dei dispositivi ALSA. Il dispositivo predefinito del laboratorio usa lo stesso cavo virtuale. Superate 12 prove su ciascuna delle due versioni di PortAudio. Restano 40/40 criteri software e 40/41 (97,6%) per la qualifica finale.

**EN** · [The first run](https://github.com/desalvo/mta-audio-editor/actions/runs/52809377296/job/163466886419) passed F4 and stopped before the first duplex callback. Repeat full CI, CodeQL, the server matrix and signed Early verification at the corrected commit. Hardware and listening are due during RC testing.

## MTA-53 · 0.3.0-rc1 · Early · 30 December 2026

**IT** · RC privata non commerciale. I 40 criteri software sono verificati. La qualifica finale resta a **40/41 (97,6%)**. Le prove G6 su interfacce audio e MIDI, GPU ROCm e ascolto iniziano dalla RC1. La CI completa deve ripetere le verifiche software sul commit della candidata.

**EN** · The private RC requires full CI, CodeQL and the native server matrix on the same commit. Check the private candidate report for all seven installed packages. Signed Early server packages use the native server run ID. Confirm the public indexes before upgrading. No stable release, tag change or deployment.

## MTA-52 · G6 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Prove di laboratorio / Lab checks](G6.md) · [Misure / Measurements](G6.json)

**IT** · Corretto il rilascio del pedale dopo il taglio di una clip, anche in Web MIDI. Tre revisori AI hanno esaminato la sincronizzazione, la voce guida e i plugin VST3. Il cavo virtuale ALSA ha superato 12 prove stereo. G6 richiede ancora dispositivi fisici, ascolto e inferenza ROCm.

**EN** · The MIDI correction passed 162 clock restarts and the offline PCM comparison. The virtual Linux lab, 34 CPU voice probes and real VST3 tests cover software behavior. Repeat the installed checks on the candidate and collect target evidence before closing G6.

## MTA-51 · F4 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Review / Verifica](F4.md) · [Evidence / Prove](F4.json) · [CI on 291f23e](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423)

**IT** · F4 verificato per il profilo privato non commerciale. I quattro worker ammessi hanno generato risultati reali. Il recupero via HTTPS ha restituito gli stessi byte con una sola esecuzione registrata. ACE-Step e gli altri motori privi di un contratto verificato restano esclusi. La configurazione richiede un inventario locale revisionato e una credenziale dedicata per il collegamento remoto. Resta G6 per le prove fisiche.

**EN** · The private service verifies a fixed interpreter, installed libraries, application sources and FFmpeg. Remote clients require an authenticated execution receipt. The previous revision passed 9,545 tests and all 56 installed desktop checks. Repeat full CI and F5 on this revision before release. Keep F6 bound to its approved assets. DNF Early remains unchanged.

## MTA-50 · 30 December 2026 · PRE-RC · 39/41 (95.1%)

[Windows](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163015418470) · [Intel Mac](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985537) · [Apple Silicon](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/163014985898) · [Quality](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945517/job/162995222445) · [Server](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945528) · [CodeQL](https://github.com/desalvo/mta-audio-editor/actions/runs/52668945524)

**IT** · Su `cb1343b` il test VST3 ha elaborato l’audio su Windows, poi si è fermato sulla chiave `input_gain`. La versione Windows espone il nome con l’unità in dB. Il controllo ora seleziona un solo guadagno d’ingresso e verifica il valore iniziale, la modifica e il ripristino. La prova è riuscita su Mac Intel e Apple Silicon. Verificare la nuova CI completa su main.

**EN** · Quality passed 9,540 tests with 130 skips and 78.42% coverage. CodeQL and eight server jobs passed. The Windows failure prevented a new installer matrix on this revision. The last complete F5 result remains 28910d2. Hardware checks and external model identity remain open. No publication or deployment.

The upstream Windows file exposes `Input Gain [dB]`. The Linux bundle exposes `Input Gain`. The two host keys are `input_gain_db` and `input_gain`. [The check](../../../../.github/rc/live_effect.py) resolves the native label to the actual parameter key and rejects missing or ambiguous controls. The 90 local regression cases include both labels, three negative cases and a real 16,384-frame Linux render with state restoration. The [earlier lab fingerprints](lab-28910d2.json) describe the files committed at cb1343b.

## MTA-46–48 · 39/41 · F5 verified / F5 verificato

[CI](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197) · [Summary job](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197/job/162994455582) · [Receipts](native-28910d2.json) · [Run, jobs and artifact digests](F5.json) · [Local lab](lab-28910d2.json)

**IT** · Sul push `28910d2` gli installer Windows x64, macOS Intel e Apple Silicon, Linux x86_64 e ARM64 in entrambi i formati DEB/RPM hanno superato tutte le prove. La matrice contiene 56 verifiche, otto per ciascuna installazione. Il file prodotto da GitHub coincide byte per byte con quello ricostruito localmente dagli artefatti. La procedura di ripetizione è nella sezione MTA-43–45. Per una nuova RC va eseguita sul commit candidato.

**EN** · Each installed app passed session creation, local and HTTPS free synthesis, invalid token, digest mismatch, unavailable service and both denial cases. Five successful validation jobs supplied seven distinct installer receipts. The official aggregate was checked against the archive digests and replayed with both the original and updated collector. The updated summary links each passing installer to its job and shows its digest prefix.

**F4** · Before rendering or loading OpenVoice, the private child rechecks the parent’s policy directory, database, interpreter and effective model decision. Another check precedes output and delivery. Ambiguous or linked metadata in managed Python environments is rejected. [Admission tests](../../../../tests/test_rc_voice_admission.py) include policy changes, a different data root and real child processes. External runtimes and remote checkpoint identity remain open.

**G6** · [Audio and MIDI tests](../../../../tests/test_music_hardware_report.py) exercised a compiled C++ callback with simulated four-channel I/O. Three reopen cycles on channels 3 and 4 returned the expected 512-frame delay with no underruns. The MIDI driver was simulated. An ALSA null sink failed as expected. The Linux host processed 16,384 stereo frames through CHOW Tape and restored the stored gain using the plugin state and parameter snapshot. The [new native CI step](../../../../.github/rc/live_effect.py) checks Windows x64 and both Mac architectures on the next full run. Test binaries remain in runner storage. [Hardware instructions IT](../../../MUSIC_ASSETS_AND_LICENSES_R210.md) · [EN](../../../MUSIC_ASSETS_AND_LICENSES_R210_EN.md)

**IT** · Sul codice in sviluppo sono passati 1.391 test locali distinti, compresi 55 controlli Basic Pitch e HTTPS. Una prova richiede un display per l’editor VST. I nove file di OpenVoice e i tre di FluidR3 coincidono con le impronte previste. La conversione CPU è riuscita con voci sintetiche in un ambiente separato. Il profilo RC privato ha rifiutato il nuovo insieme di dipendenze Python. Nessuna estensione di F6 o qualifica fisica deriva da queste prove.

## MTA-43–45 · Results and limits / Risultati e limiti

**F5** · [Attempt 1](https://github.com/desalvo/mta-audio-editor/actions/runs/52612414035/attempts/1) yielded [six installed packages and 48 checks](native-0ef659b.json) when replayed using the exact MTA_NC_RESULT lines. The Windows executable, Intel DMG and both Linux formats on both architectures passed. Both attempts lacked an Apple Silicon runner for the native DMG and iOS archive. The archive is separate from the seven desktop packages. The [old summary](https://github.com/desalvo/mta-audio-editor/actions/runs/52612414035/job/162914286071) failed on ANSI bytes in the Windows build log.

Each installed test now saves a small JSON file. The read-only collector checks the workflow, commit, job, upload attempt, OS, architecture, expected formats and eight results per installer. A successful job inherited in a partial rerun retains its own upload attempt. An incomplete matrix yields a nonempty report and exit code 1. Corrupt evidence yields a diagnostic and exit code 2. A source run cannot supply an installed result.

**F4** · Duplicate status keys, ambiguous result headers, a different completed job or a change to the private profile during a request stop delivery. The status and result paths use GET only. The local launcher passed all eight checks against a temporary HTTPS peer. These checks do not identify external model loaders.

**G6** · Linux x86_64 in the local lab passed 35 MIDI, live monitor and PortAudio tests with virtual output. The six required VSTi cases are a subset, also rerun separately. The dedicated full CI step checks the archive and extracted binary against the [recorded digests](native-audio.json), runs the six cases and rejects skipped or absent cases. The temporary test plugin stays outside all releases. Physical device and ROCm evidence is still required.

**IT** · La tabella F5 identifica ogni pacchetto mancante anche quando un runner non parte. I file delle altre esecuzioni non completano la matrice. Per ripetere il controllo su una nuova CI, scaricare gli artefatti nella stessa cartella, conservando le sottocartelle. I log delle vecchie CI sono leggibili con il comando storico riportato più avanti.

```bash
gh run download "$RUN_ID" --pattern 'f5-receipt-*' --dir "$INPUT_DIR"
python .github/rc/native_matrix.py --run "$RUN_ID" --commit "$COMMIT_SHA" --receipts "$INPUT_DIR" --output f5-installed.json
```

## MTA-42 · PortAudio and VST3 / Audio desktop

[Measurements / Misure](native-audio.json) · [Source / Sorgenti](https://github.com/desalvo/mta-audio-editor/commit/c734c4b49bbe6b5c48a70eea8b129ca855bffec4) · [Package identity / Identità RPM](dnf-52602128723.json)

**IT** · La verifica della versione nell’app desktop bloccava la selezione delle periferiche prima dell’apertura del flusso. Confrontate le due librerie, risultano invariate le interfacce usate da MTA per il callback, le interrogazioni dei dispositivi e ASIO. Provati il flusso C++ da 4.096 frame, pausa e riposizionamento. Le prove con strumento ed effetto VST3 hanno esercitato sintesi, rendering, parametri, sessioni server e desktop. Nessun plugin incluso nei pacchetti.

**EN** · Run the following on an isolated Linux test machine with native requirements, CMake, a C++20 compiler and PortAudio. The explicit local ALSA configuration keeps the test off physical outputs. Keep ASIO, real capture and physical playback pending. The 62 focused regression tests include the native audio test suite. The two plugin runs use independently installed plugins and a virtual transport.

```bash
(
  set -eu
  conf=$(mktemp)
  trap 'rm -f "$conf"' EXIT
  printf '%s\n' 'pcm.!default { type null hint { show on description "MTA virtual default" } }' > "$conf"
  ALSA_CONFIG_PATH="$conf" MTA_TEST_PORTAUDIO_NULL=1 python -m pytest -q tests/test_r210_native_device_io.py
)
```

## MTA-39–41 · Rerun / Riproduzione

[EL9 and EL10 digests](dnf-52602128723.json) · [Publication](https://github.com/desalvo/mta-audio-editor/actions/runs/52604133985) · [Independent worker](basic-pitch-https.json) · [Installed packages](native-83e712e.json)

**IT** · Le firme degli indici, le sei impronte dei metadati per piattaforma e i riferimenti agli RPM corrispondono alla build `r52602128723.a1` di `a7f8026`. Il codice successivo rende obbligatori identificativo della richiesta, SHA-256 e formato dell’artefatto per le risposte private, anche al recupero. Un’etichetta di licenza non autorizza componenti estranei al profilo. La disattivazione rimane possibile.

**IT** · La suite locale ha superato 911 prove, comprese le verifiche di ammissione, identità dell’interprete, trasporto HTTPS e voci IT/EN. Cinque prove aggiuntive coprono catalogo, blocchi, manuali ed editor in Chromium. Il controllo desktop eseguito dai sorgenti ha superato le otto prove locali e HTTPS. Solo le installazioni possono completare F5. I quattro inventari sono aggiornati. Bandit 1.9.4 ha registrato 193 risultati già esaminati su 345 file, nessuno di gravità alta.

**EN** · On Linux CPU the separate ONNX lab passed all 55 tests with a synthetic 440 Hz input. The authenticated loopback worker recovered the original response after simulated loss under both test regimes. A default worker rejected a mismatched policy before reporting CPU time or a load receipt. All authority databases and cost recovery settings were temporary. A valid remote response alone cannot identify every model or runtime. No weights or third-party licenses were added to the private installation.

Use an isolated interpreter containing the verified checkpoint and runtime in [the recorded environment](basic-pitch-https.json). Run from the repository root. The CLI does not download the model.

```bash
MTA_STUDIO_PYTHON="$(command -v python)" python -m pytest -q \
  tests/test_r210_reviewed_checkpoint.py tests/test_r210_pull_model_attestation_real.py \
  tests/test_r210_reviewed_checkpoint_boundaries.py tests/test_r210_reviewed_remote_profile.py
```

**F5** · The read-only job saves `f5-installed.json` in the CI artifacts after Windows, macOS and Linux validation. Each record requires a frozen installed application, the exact commit, platform and architecture, distinct local and remote samples, hashes for both samples, installer and executable, and all eight checks. The CLI needs authenticated GitHub Actions read access. Replace both variables with the target push run ID and its full SHA.

```bash
python .github/rc/native_matrix.py --run "$RUN_ID" --commit "$COMMIT_SHA"
```

**IT** · Il comando restituisce 1 in caso di matrice incompleta. Nella [prova storica](https://github.com/desalvo/mta-audio-editor/actions/runs/52566672261) risultano Windows x64, Linux x64 e ARM64 con DEB e RPM, per 40 controlli. Su Ubuntu le dipendenze degli RPM erano installate via APT. Mancano entrambi i DMG. Occorrono tutti i 56 controlli sul medesimo candidato. I risultati storici non sono cumulabili con quelli del nuovo commit.

## Decision / Esito

| Gate | Evidence / Prove | Scope / Perimetro |
| --- | --- | --- |
| F4 · verified for private NC | [Execution](F4.md) and [evidence](F4.json) | Four sealed worker paths. No private remote neural model, ACE enrollment or external runtime grant. |
| F5 · verified | [Installed packages](native-28910d2.json) and [provenance](F5.json) | 7/7 packages and 56/56 checks at `28910d2`. Repeat on each candidate. |
| F6 · verified | [Review A](f6_first.md), [review B](f6_second.md), [installed files](installed.json), [review digests](F6.json) | Two independent AI reviews of the installed private test set. Reopen for a changed installation, rights or digest. |
| G6 · open | [Three AI reviews and virtual duplex](G6.md), [VST3 and virtual audio](native-audio.json) and [extended lab](lab-28910d2.json) | Physical audio, MIDI, target VST and ROCm results still required. |

**IT.** Le verifiche dei diritti coprono solo i file identificati in questa installazione di prova. Il titolare ha autorizzato due revisori AI separati. Entrambi hanno controllato fonti, licenze e file di OpenVoice V2 e FluidR3 GM. I documenti di licenza del banco sono stati estratti dall’archivio verificato e sono richiesti accanto al banco. Il convertitore copia solo i nove file ammessi. Un file presente in una cache, un nome di modello o il regime non commerciale da soli non autorizzano l’esecuzione. Il consenso per la voce rimane obbligatorio. Nessuna autorizzazione alla redistribuzione o all’uso commerciale è implicita.

**EN.** The owner authorized two separate AI reviewers. Both checked the actual OpenVoice V2 and FluidR3 GM material and its stated terms. The GM notices were extracted from the verified distribution and are required alongside the bank. Only nine pinned files enter the converter. A model name, a cache hit or private use alone cannot grant permission. Consent to use the voice remains mandatory. This review grants no general commercial or redistribution clearance.

## Reproduce / Ripetizione

1. **IT** · In una sessione di prova non commerciale imposta `MTA_RC_PROFILE=private` prima dell’avvio. Anche il file di canale `rc` attiva la restrizione. Per l’arrangiatore interno non servono pesi. **EN** · Set the variable before starting a non-commercial test session. The packaged RC channel also locks the profile. The internal arranger needs no weights.
2. **IT** · Per l’inventario completo configura `MTA_OPENVOICE_DIR`, `MTA_GM_SOUNDFONT_DIR` e `MTA_RC_VOICE_DEPS` con percorsi assoluti. Usa l’interprete corrente e lascia `MTA_OPENVOICE_PYTHON` non impostato. **EN** · Use absolute paths and the running MTA interpreter. Leave the external Python override unset. See the [administrator manual](../../../../app/docs/admin-en.html#private-rc) and [manuale amministratore](../../../../app/docs/admin.html#private-rc).
3. **IT** · Esegui i controlli sotto. Confronta gli hash prima di usare entrambe le risorse. Se mancano o cambiano, mantieni i moduli interessati disabilitati e richiedi una nuova revisione. **EN** · Run the checks below. Keep failed components disabled pending another review. The inventory check requires both optional assets.

```sh
export MTA_RC_PROFILE=private
python -m app.rc_profile
python -m app.vocal_studio --check cpu
python -m app.vocal_studio --check-clone cpu
MTA_TEST_GM=1 MTA_TEST_OPENVOICE=1 python -m pytest -q tests/test_studio_performance.py
```

The OpenVoice lab used Linux x86_64, CPython 3.12 and PyTorch 2.16.0+cpu. The separate read-only import tree contains 16,983 files including NumPy 2.3.5, SciPy 1.17.0, SoundFile 0.14.0, CFFI and native libraries. [Runtime verification](../../../../app/rc_profile.py) sorts relative file names and SHA-256 digests, then hashes the compact JSON representation. Interpreter flags `-I -S -B` exclude user site and startup hooks. An arbitrary pip installation will generally differ. This checkpoint does not ship a portable runtime or authorize its substitution. Native OS libraries and the installed application remain trusted. The private control does not provide kernel confinement.

La cartella delle dipendenze usata nella prova è specifica di questa macchina. Il repository conserva le impronte e i controlli. Non include pesi o un runtime preconfezionato. Un’installazione ROCm, un interprete esterno e una build desktop congelata richiedono una verifica dedicata prima di abilitare la clonazione con questo profilo. Le 17 voci sintetiche interne rimangono indipendenti.

## F4 and F5

- The private profile checks free-only admission and explicit plans before dispatch. Unsupported models, Flash, remote ACE, substituted workers, Demucs prefetch, custom soundbanks and injected component selectors are refused. The current model permission is checked again for conversion. The [F4 review](F4.md) covers the four installed worker paths and authenticated replay. A new external runtime, native dependency or remote model requires a separate identity and rights review.
- Run `python .github/rc/native_nc.py --source` to test the launcher locally. For F5 the workflow installs the Windows EXE, opens and copies the Intel and ARM macOS DMGs, and installs DEB and RPM packages on x86_64 and ARM64 Linux. RPMs use the runner’s existing Ubuntu libraries with dependency resolution skipped. A native RPM distribution remains a separate integration test.
- Each installed run must emit `MTA_NC_RESULT` with the matching commit, installer and executable digests, platform, architecture, `installed=true`, `frozen=true` and eight checks. The disposable loopback HTTPS peer verifies the token, decodes the production request and renders a different internal voice. The diagnostic checks session isolation, local and remote free rendering, token failure, modified digest, HTTP 503 and two rejected model paths. The loopback peer exercises the client protocol. It does not attest a deployed production server. The result belongs to the Actions job summary. Never substitute a source run for the seven installed results.

**IT.** Il [collaudo F4](F4.md) copre il profilo privato non commerciale. I modelli remoti senza verifica restano esclusi. Per F5 servono sette risultati installati sullo stesso commit. La prova locale usa HTTPS su loopback, un certificato temporaneo e il motore reale di MTA. Non viene contattato il server dell’utente. Il test RPM usa dipendenze già presenti su Ubuntu.

## Earlier local checks / Prove locali precedenti

| Group | Passed | Evidence |
| --- | ---: | --- |
| Arrangement, guide voices and Flash interface | 32 | [Worker](../../../../tests/arranger_solos.cjs), [project](../../../../tests/test_arranger_blocks.py), vocal tests |
| Locked private performance | 12 | [17 IT/EN voices, 36 instruments, 128 GM programs, choir, consent and real CPU converter](../../../../tests/test_studio_performance.py) |
| Private profile and legacy rights | 671 | Direct, legacy, separator, selector, opaque adapter, interpreter isolation and remote rights suites |
| Inventories, manuals, audit, RC acceptance and extensions | 80 | [Bandit scan](bandit.json), 859 execution boundaries, 195 service sites, 36 transports |
| Progress calculation | 3 | [Unchanged criteria and historical snapshot](../../../../tests/test_r210_rc_progress.py) |
| Model updater, native desktop and packaging checks | 21 | Native launcher, single user, dependencies, Linux core and VST workflow tests |

The 819 pytest passes above exclude superseded test runs. A separate Chromium session in Italian and English used synthetic material and checked a ten-block preset, 24-second audition, local MIDI and audio guides, 7/8 at 108 BPM, a tempo change and nine exported MIDI tracks including the conductor. The 1,848 style/instrument pairs and 297 meter/instrument pairs are cases inside the worker test. No listening score, artist identity, GPU result or commercial quality parity is inferred.


[CPU IT/EN synthesis](synth-private.json) · [CPU IT/EN converter](clone-private.json). The diagnostic uses synthetic references and checks duration, waveform response and sustained pitch. Le 34 rese vocali e i due confronti di timbro a 48 kHz usano soltanto riferimenti sintetici.
