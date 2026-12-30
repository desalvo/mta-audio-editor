# Release candidate gate / Criteri per la release candidate (0.3.0-r210)

**30 dicembre 2026 · 39/41 (95,1%) · 5/7 aree** · **30 December 2026 · 39/41 (95.1%) · 5/7 areas**

[Checklist](RC_EXECUTION_STRATEGY_R210.json) · [16 December snapshot / Prove precedenti](RC_TARGETS_20261216_IT_EN.md)

A6 è facoltativo per RC e produzione. Il passaggio da 37/42 a 37/41 deriva dal cambio di perimetro. I collaudi Stripe e PayPal in sandbox restano disponibili e non sono conteggiati fra i successi. Restano vincolanti le verifiche software sui pagamenti. Nessun incasso o cambio di regime viene attivato. Restano aperti F4 e G6.

The owner made A6 optional for RC and production. At that step the numerator stayed at 37. The Stripe and PayPal sandbox checks are reported separately and remain unverified. Keep the software tests for payment readiness. Deployment and live payment activation are separate decisions.

## F5 · Desktop

**IT** · La [CI di 28910d2](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197) ha superato otto verifiche per ciascuno dei sette installer. I [risultati per pacchetto](validation/r210/rc-music/native-28910d2.json) includono le impronte del programma installato e dei due campioni audio, locale e remoto. Ogni nuova candidata deve ripetere tutte le verifiche sul proprio commit.

**EN** · The [verification job](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197/job/162994455582) collected one Windows EXE, two macOS DMGs and four Linux DEB/RPM results on one push. The [evidence record](validation/r210/rc-music/F5.json) identifies the five build jobs and six archives. Recheck all seven packages on the actual candidate.

## Private RC profile / Profilo RC privato

F6 applies to one private installation. [Two independent reviews](validation/r210/rc-music/README.md) cover the inspected OpenVoice V2 converter and FluidR3 GM bank. The admission rule excludes changed or unlisted assets. Reopen F6 before expanding the inventory. F4 requires proof for the other executors and runtimes. G6 still needs real targets.

F6 vale per una sola installazione privata. Le due revisioni indipendenti riguardano il convertitore OpenVoice V2 e il banco FluidR3 GM effettivamente installati. La verifica va riaperta se cambiano i file o l’installazione. Restano F4 per l’insieme degli esecutori e G6 per le prove fisiche.

## Pillow · MTA-29

Il 29 dicembre il titolare ha accettato il rischio residuo di [CVE-2026-137940](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9) per Pillow 13.0.0 in assenza di una versione corretta. Una divisione o un resto intero in ImageMath può causare l’arresto del processo. L’eccezione resta visibile in CI e si rinnova a ogni controllo solo se il rapporto indica zero versioni corrette. Appena ne indica una, aggiornare Pillow e ripetere l’audit. Gli altri problemi e gli errori dello scanner restano bloccanti.

On 29 December the owner accepted the process crash risk in Pillow 13.0.0 for this advisory alone while no fix is reported. The [audit policy](../app/dependency_audit.py) applies to CI, RC, the production check and image build. Every strict audit uses a fresh cache. An available fix, another finding or a failed scan blocks the build. Upgrade and rerun when a fix appears.

## Diagnostic / Diagnostica

**IT** — Il comando `python -m app.rc_acceptance --output /percorso/nuovo-report.json` genera un rapporto JSON e termina con codice 1 quando la RC è bloccata (2 in caso di errore). Nessuna esecuzione autorizza un cambio regime o la pubblicazione. Una prova dichiarata `passed` in un file JSON non è un'attestazione affidabile: il gate la indica come non verificata. Il report è esclusivamente diagnostico e non deve essere usato per controllare deployment automatici permissivi.

**EN** — `python -m app.rc_acceptance --output /path/new-report.json` emits a machine-readable JSON blockers report and exits 1 while RC remains blocked (2 on errors). It cannot authorize administrative cutover or publication. JSON `passed` declarations are untrusted and never constitute authenticated evidence. Do not wire the diagnostic to a permissive deployment gate.

## Additional diagnostic checks / Controlli diagnostici aggiuntivi

- Webhook retry and inbox/outbox E2E reconciliation
- Distributed AI worker admission/draining, worker fencing and crash/restart E2E
- Administrative transition with cutover, mirror, rollback and guarded reopening E2E
- Billing non-commercial periodic statements and commercial credits/subscriptions E2E
- All AI executor license validation and authenticated remote model rights attestation
- Full CI/regression across migration, DB, concurrency and native apps

**Do not call this build a release candidate until these have been verified.** Keep cutover disabled and the version unchanged.
