# Release candidate gate / Criteri per la release candidate (0.3.0-r210)

**RC1 · 40/40 software · Qualifica finale / Final qualification · 40/41 (97.6%) · 6/7**

## MTA-53 · RC1 privata / Private NC · 30 December 2026

**IT** · Dalla RC1 le [prove G6 su dispositivi e l’ascolto](validation/r210/rc-music/G6.md) si svolgono durante il collaudo delle candidate. Restano obbligatorie prima della stabile. Conservare il risultato del laboratorio separato dalle osservazioni sui dispositivi reali. La RC privata richiede CI completa, CodeQL e matrice server riusciti sullo stesso commit. La pubblicazione server Early segue la propria matrice di otto prove. Verificare [i pacchetti DNF](../scripts/server_packages/README.md) negli indici firmati.

**EN** · A main push marked `[private-rc]` runs the [private software check](../.github/rc/private_candidate.py) after full regressions, F4, G6 lab, VST3, security, container, mobile and F5. The report binds the 56 installed checks to the push, run and F5 artifact contents. Look up `private-candidate-<sha>-<attempt>` in Actions. The Early server build uses the same commit and its own matrix run number in the RPM release. The RC designation leaves the Early upgrade path and version ordering intact. Hardware and listening remain open for final qualification.

[Checklist](RC_EXECUTION_STRATEGY_R210.json) · [16 December snapshot / Prove precedenti](RC_TARGETS_20261216_IT_EN.md)

A6 è facoltativo per RC e produzione. Il passaggio da 37/42 a 37/41 deriva dal cambio di perimetro. I collaudi Stripe e PayPal in sandbox restano disponibili e non sono conteggiati fra i successi. Restano vincolanti le verifiche software sui pagamenti. Nessun incasso o cambio di regime viene attivato. Restano aperte le prove fisiche G6.

The owner made A6 optional for RC and production. At that step the numerator stayed at 37. The Stripe and PayPal sandbox checks are reported separately and remain unverified. Keep the software tests for payment readiness. Deployment and live payment activation are separate decisions.

## MTA-52 · G6 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Prove di laboratorio / Lab checks](validation/r210/rc-music/G6.md) · [Misure / Measurements](validation/r210/rc-music/G6.json)

**IT** · Corretto il rilascio del pedale dopo il taglio di una clip, anche in Web MIDI. Tre revisori AI hanno esaminato la sincronizzazione, la voce guida e i plugin VST3. Il cavo virtuale ALSA ha superato 12 prove stereo. G6 richiede ancora dispositivi fisici, ascolto e inferenza ROCm.

**EN** · The MIDI correction passed 162 clock restarts and the offline PCM comparison. The virtual Linux lab, 34 CPU voice probes and real VST3 tests cover software behavior. Repeat the installed checks on the candidate and collect target evidence before closing G6.

## MTA-51 · F4 · 30 December 2026 · PRE-RC · 40/41 (97.6%)

[Review / Verifica](validation/r210/rc-music/F4.md) · [Evidence / Prove](validation/r210/rc-music/F4.json) · [CI on 291f23e](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423)

**IT** · F4 verificato per il profilo privato non commerciale. I quattro worker ammessi hanno generato risultati reali. Il recupero via HTTPS ha restituito gli stessi byte con una sola esecuzione registrata. ACE-Step e gli altri motori privi di un contratto verificato restano esclusi. La configurazione richiede un inventario locale revisionato e una credenziale dedicata per il collegamento remoto. Resta G6 per le prove fisiche.

**EN** · The private service verifies a fixed interpreter, installed libraries, application sources and FFmpeg. Remote clients require an authenticated execution receipt. The previous revision passed 9,545 tests and all 56 installed desktop checks. Repeat full CI and F5 on this revision before release. Keep F6 bound to its approved assets. DNF Early remains unchanged.

## F5 · Desktop

**IT** · La [CI di 28910d2](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197) ha superato otto verifiche per ciascuno dei sette installer. I [risultati per pacchetto](validation/r210/rc-music/native-28910d2.json) includono le impronte del programma installato e dei due campioni audio, locale e remoto. Ogni nuova candidata deve ripetere tutte le verifiche sul proprio commit.

**EN** · The [verification job](https://github.com/desalvo/mta-audio-editor/actions/runs/52645264197/job/162994455582) collected one Windows EXE, two macOS DMGs and four Linux DEB/RPM results on one push. The [evidence record](validation/r210/rc-music/F5.json) identifies the five build jobs and six archives. Recheck all seven packages on the actual candidate.

## Private RC profile / Profilo RC privato

F6 applies to one private installation. [Two independent reviews](validation/r210/rc-music/README.md) cover the inspected OpenVoice V2 converter and FluidR3 GM bank. The admission rule excludes changed or unlisted assets. Reopen F6 before expanding the inventory. G6 still needs real targets.

F6 vale per una sola installazione privata. Le due revisioni indipendenti riguardano il convertitore OpenVoice V2 e il banco FluidR3 GM effettivamente installati. La verifica va riaperta se cambiano i file o l’installazione. Restano le prove fisiche G6.

## Pillow · MTA-29

Il 29 dicembre il titolare ha accettato il rischio residuo di [CVE-2026-137940](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9) per Pillow 13.0.0 in assenza di una versione corretta. Una divisione o un resto intero in ImageMath può causare l’arresto del processo. L’eccezione resta visibile in CI e si rinnova a ogni controllo solo se il rapporto indica zero versioni corrette. Appena ne indica una, aggiornare Pillow e ripetere l’audit. Gli altri problemi e gli errori dello scanner restano bloccanti.

On 29 December the owner accepted the process crash risk in Pillow 13.0.0 for this advisory alone while no fix is reported. The [audit policy](../app/dependency_audit.py) applies to CI, RC, the production check and image build. Every strict audit uses a fresh cache. An available fix, another finding or a failed scan blocks the build. Upgrade and rerun when a fix appears.

## General transition diagnostic / Diagnostica per il passaggio generale

**IT** — Il comando `python -m app.rc_acceptance --output /percorso/nuovo-report.json` genera un rapporto JSON e termina con codice 1 quando la RC è bloccata (2 in caso di errore). Nessuna esecuzione autorizza un cambio regime o la pubblicazione. Una prova dichiarata `passed` in un file JSON non è un'attestazione affidabile: il gate la indica come non verificata. Il report è esclusivamente diagnostico e non deve essere usato per controllare deployment automatici permissivi.

**EN** — `python -m app.rc_acceptance --output /path/new-report.json` emits a machine-readable JSON blockers report and exits 1 while RC remains blocked (2 on errors). It cannot authorize administrative cutover or publication. JSON `passed` declarations are untrusted and never constitute authenticated evidence. Do not wire the diagnostic to a permissive deployment gate.

## Additional diagnostic checks / Controlli diagnostici aggiuntivi

- Webhook retry and inbox/outbox E2E reconciliation
- Distributed AI worker admission/draining, worker fencing and crash/restart E2E
- Administrative transition with cutover, mirror, rollback and guarded reopening E2E
- Billing non-commercial periodic statements and commercial credits/subscriptions E2E
- All AI executor license validation and authenticated remote model rights attestation
- Full CI/regression across migration, DB, concurrency and native apps

These broader checks apply to general commercial transition. The private, non-commercial candidate uses the MTA-53 scope above. Commercial cutover remains disabled.
