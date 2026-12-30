# Private music qualification / Collaudo musicale privato

30 December 2026 · PRE-RC · [Baseline 0ef659b](https://github.com/desalvo/mta-audio-editor/commit/0ef659b7fcaae520253f3eaeec55f8b56a4a3b31)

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
| F4 · open | [Admission tests](../../../../tests/test_rc_private_music.py) and [execution inventory](../../../security/AI_EXECUTION_REVIEW_R210.json) | Private allowlist and negative tests. Other runtime identities and proof of what a remote worker actually loaded remain open. |
| F5 · open | [Source diagnostic](native-source.json) and [installer test](../../../../.github/rc/native_nc.py) | [Six installed packages on 0ef659b](native-0ef659b.json). Require seven on the actual candidate. |
| F6 · verified | [Review A](f6_first.md), [review B](f6_second.md), [installed files](installed.json), [review digests](F6.json) | Two independent AI reviews of the installed private test set. Reopen for a changed installation, rights or digest. |
| G6 · open | [Linux VST3 and virtual audio](native-audio.json) | Physical audio, VST and ROCm still require target evidence. |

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

- The private profile checks free-only admission and explicit plans before dispatch. Unsupported models, Flash, remote ACE, substituted workers, Demucs prefetch, custom soundbanks and injected component selectors are refused. The current model permission is checked again for conversion. External executors outside this profile, native libraries and authenticated identity of remote models still require acceptance under the original F4 definition.
- Run `python .github/rc/native_nc.py --source` to test the launcher locally. For F5 the workflow installs the Windows EXE, opens and copies the Intel and ARM macOS DMGs, and installs DEB and RPM packages on x86_64 and ARM64 Linux. RPMs use the runner’s existing Ubuntu libraries with dependency resolution skipped. A native RPM distribution remains a separate integration test.
- Each installed run must emit `MTA_NC_RESULT` with the matching commit, installer and executable digests, platform, architecture, `installed=true`, `frozen=true` and eight checks. The disposable loopback HTTPS peer verifies the token, decodes the production request and renders a different internal voice. The diagnostic checks session isolation, local and remote free rendering, token failure, modified digest, HTTP 503 and two rejected model paths. The loopback peer exercises the client protocol. It does not attest a deployed production server. The result belongs to the Actions job summary. Never substitute a source run for the seven installed results.

**IT.** F4 resta aperto per l’insieme dei runtime e per la prova dell’identità dei modelli remoti. Per F5 servono sette risultati installati sullo stesso commit. La prova locale usa HTTPS su loopback, un certificato temporaneo e il motore reale di MTA. Non viene contattato il server dell’utente. Il test RPM usa dipendenze già presenti su Ubuntu.

## Local checks / Prove locali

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
