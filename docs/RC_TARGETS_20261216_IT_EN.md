# MTA Audio Editor 0.3.0-r210 · PRE-RC

**16 dicembre 2026 · 37/42 (88,1%) · 4/7 aree complete**

**16 December 2026 · 37/42 (88.1%) · 4/7 areas complete**

[Checklist](RC_EXECUTION_STRATEGY_R210.json) · [Dati e log / Evidence](validation/r210/targets-20261216/result.json) · [Commit dei collaudi / Tested source](https://github.com/desalvo/mta-audio-editor/commit/b0b4369a69fc652ba05b49dce4244a830b4ed328)

## Italiano

Il punteggio passa da 34 a 37 verifiche superate sullo stesso insieme di 42 criteri con peso unitario. Si chiudono le aree B e C. Il perimetro resta quello precedente all'avvio commerciale, senza migrazione di pagamenti storici. Restano disabilitati il rilascio RC e la transizione finanziaria generale.

| Criterio | Prova | Risultato osservato |
| --- | --- | --- |
| [B6](https://github.com/desalvo/mta-audio-editor/actions/runs/49672920888/job/153001555328) | Armonizzazione vocale, rete interrotta e spegnimento del worker | Durante il blocco dei nuovi lavori il risultato pronto è stato riconsegnato una sola volta. Dopo lo spegnimento forzato durante il secondo lavoro il riavvio ha restituito 78. Il secondo worker ha eseguito zero lavori. |
| [C6](https://github.com/desalvo/mta-audio-editor/actions/runs/49672920888/job/153001555328) | Due client amministrativi HTTPS, arresto dopo commit SQLite e prima di aggiornare la copia del regime | Riapertura prematura respinta con 409. Recupero della prima transizione e ritorno concorrente con un 200 e un 409. Due revisioni, quattro eventi e saldo di prova invariato. |
| [G5](https://github.com/desalvo/mta-audio-editor/actions/runs/49672920751) | Docker, Podman e K3s con Traefik | Progetto, proprietario, traccia Cowbell e contenuto WAV invariati dopo sostituzione. Protetti i dati da accessi anonimi e dai token worker. Revoca verificata. |

### Correzione del volume

Su Docker e Podman la prima prova ha rilevato un errore di scrittura su `/data/shared-media`. L'immagine, Compose e il Deployment Kubernetes ora impostano `MTA_SHARED_MEDIA_DIR=/data/projects/.shared-media` dentro il volume già previsto. Il filesystem di base resta di sola lettura. Il codice nativo mantiene i percorsi esistenti. Se si usa un archivio condiviso personalizzato, mantenere il suo mount e il valore personalizzato. La procedura non sposta né elimina archivi preesistenti.

Per ripetere le verifiche di regressione usare [RC desktop and operator regression](../.github/workflows/rc-regression.yml). Il flusso richiede 44 casi Chromium in italiano e inglese, otto casi su storage, compilazione e DSP, senza salti. Il comando `python -m pytest -q tests/test_r210_rc_progress.py` ricontrolla i 42 criteri, la percentuale, le prove conservate e i due README.

La selezione comprende **1566 casi distinti superati**. In locale ne sono passati 1517. I 49 casi che richiedevano Chromium completo o CMake sono passati [sul runner Linux](https://github.com/desalvo/mta-audio-editor/actions/runs/49674746988/job/153008036741). Tre dei 52 casi del runner erano già passati in locale. Le due prove distribuite e i tre ambienti della matrice G5 sono conteggiati separatamente. Le prove contabili locali usano dati di test isolati e lasciano A6 aperto.

### Limiti e prossime verifiche

I due guest Ubuntu hanno kernel, identificativi di avvio e dischi scrivibili propri su un unico runner temporaneo. Solo l'autorità Linux possiede il database. Il guasto del worker lascia intenzionalmente una richiesta da verificare a mano. Le prove coprono il protocollo ad autorità singola, senza replica attiva o subentro automatico. I container usano il runtime pubblicato identificato dal digest e i sorgenti applicativi di questa revisione, in modalità CPU. Il cluster usa un PVC di prova da 1 GiB e un Ingress HTTP locale. Nessun aggiornamento dei server in esercizio.

| Aperto | Verifica richiesta |
| --- | --- |
| A6 | Cicli completi nelle [sandbox Stripe e PayPal](A6_SANDBOX_PREREQUISITES_R210.md), con riscontro dei movimenti |
| F4 | Verifica dell'identità di interpreti, dipendenze, backend ACE e percorsi di esecuzione residui |
| F5 | Applicazioni installate su tutti i sistemi supportati, incluse esecuzione locale e remota in regime non commerciale e gestione dei guasti |
| F6 | Revisione indipendente dei diritti per tutti i checkpoint facoltativi effettivamente installati |
| G6 | Installazioni native, modelli GPU, plugin VST e ascolto con hardware audio reale |

## English

The pre-commercial checklist advances from 34 to 37 verified criteria. The 42 definitions and unit weights are unchanged. Areas B and C join D and E. Legacy financial migration remains outside the agreed scope. RC promotion and general financial cutover remain blocked.

- **B6.** The built-in vocal harmony adapter ran on an Ubuntu guest. A route failure isolated its connection to the authority during admission drain. The ready result settled exactly once after reconnection. A second job lost power after execution and before the result was saved. The rebooted worker returned 78 and retained the original claim for review. The other guest never executed the job.
- **C6.** Two guest clients used independent authenticated HTTPS sessions. A forced authority process exit between the durable SQLite commit and the regime mirror update left service admission closed. Recovery from the second guest retained the original balance and drain. Concurrent reverse requests produced one success and one conflict. Replay preserved two revisions and four audit events.
- **G5.** The first Docker and Podman runs exposed a write outside the persistent mount. Dockerfile, Compose and Kubernetes now use `/data/projects/.shared-media` while keeping the root filesystem read-only. Keep custom shared-media overrides and volumes on upgrade. Existing archives are left in place. All three deployments recovered the same owner, project, track and WAV bytes. The worker could claim a task but could not read project or administrator data. Revocation took effect immediately.

### Reproduction and limits

[RC desktop and operator regression](../.github/workflows/rc-regression.yml) requires 44 Chromium cases in Italian and English plus eight storage, build and DSP cases with no skips. Run `python -m pytest -q tests/test_r210_rc_progress.py` to check the original definitions, percentage, saved evidence and both README summaries.

**1566 distinct selected cases passed.** Of these, 1517 passed locally. The [Linux job](https://github.com/desalvo/mta-audio-editor/actions/runs/49674746988/job/153008036741) covered all 49 missing Chromium and CMake cases and repeated three local cases. The two distributed tests and three G5 targets are separate. Offline accounting fixtures leave A6 open.

Use the GitHub Actions workflows [RC independent Linux hosts](../.github/workflows/rc-hosts.yml) and [RC deployment acceptance](../.github/workflows/rc-deployment.yml) on disposable hosted runners. The evidence file records exact commands, job links, image IDs, kernel and guest identities, and the Kubernetes manifest digest. The two guests ran on one runner with distinct kernels and writable disks. The single authority alone retained SQLite. This exercise covers the supported single-authority topology. It does not certify multi-leader failover or independent physical failure domains.

The deployment exercise overlays the tested application tree on a pinned runtime and uses CPU mode, a private Traefik HTTP ingress and a 1 GiB test PVC. No GPU sidecar or live cluster was involved. The remaining work covers A6 payment sandbox lifecycles, F4 executor and backend identity, F5 installed native non-commercial guarantees, F6 independent checkpoint rights and G6 native GPU, VST and audio hardware trials.
