# Signed MTA server packages on GitHub Pages

## Publish an early build

The native matrix must pass on the current main commit. It tests the offline
runtimes, installation, upgrades and systemd service. Two paths are available.

1. For a qualified main build, run **Publish signed server packages to GitHub
   Pages** manually on main. Select early and enter the numeric ID of the
   successful **Native server offline runtime matrix** run. The matrix may
   have started from a push or a manual dispatch.
2. The repository owner can request publication in a push to main by starting
   the head commit message with `[server-early] ` followed by a description.
   This requires a change that triggers the native matrix. Only a successful
   first attempt on the same main commit qualifies. A skipped or repeated
   matrix requires the manual path. An ordinary push, a PR or a fork cannot
   request signing this way.

The publisher checks the source repository, workflow path, branch, successful
conclusion and exact SHA before downloading candidates. It checks each new
package before restoring older ones. A DEB now uses
`VERSION~early.REVISION+pkg2.rRUN_ID.aATTEMPT`. This upgrades over
`+pkg1` for the same application revision. RPM releases retain their existing
build, run and attempt fields. Do not mix artifacts from different attempts.

The flat APT feed at [apt/early](https://desalvo.github.io/mta-audio-editor-packages/apt/early/)
uses the Debian 13 amd64 build. The Ubuntu 24.04 Python 3.12 artifact stays
separate. Use [EL9](https://desalvo.github.io/mta-audio-editor-packages/rpm/early/el9/)
or [EL10](https://desalvo.github.io/mta-audio-editor-packages/rpm/early/el10/)
for DNF on x86_64.

## Publisher and verification

Restrict the server-early and server-stable GitHub environments to main.
Keep stable manual with mandatory review and no approval bypass. The current
early packages cannot enter stable. Keep MTA_GPG_PRIVATE_KEY,
MTA_GPG_PASSPHRASE and MTA_PAGES_DEPLOY_KEY in the protected environments.
Use a deploy key scoped to the packages repository. Never share private keys
or passphrases in a ticket, log or source file.

Configure GitHub Pages in desalvo/mta-audio-editor-packages to deploy using
GitHub Actions. Its workflow reads the signed site artifact with the
source repository Actions read permission and checks the manifest digest.
RPM binaries live in the server-packages-early release. The separate
retention archive includes them. Early APT staging reserves the latest DEB per architecture and adds recent versions in Debian version order up to a total of 800,000,000 bytes. If the latest packages alone exceed the budget or the current matrix version is missing, publication stops before signing the indexes. EL9 and EL10 each retain up to 20 RPMs. Previous archives keep their original expiry dates. GitHub Pages checks the entire site against 1,000,000,000 bytes. Keep an independent backup before artifacts expire.

The public key at [mta-archive-key.asc](https://desalvo.github.io/mta-audio-editor-packages/mta-archive-key.asc)
must match the independently pinned fingerprint
`0833A4FCB008ECAC9F98840B4C1D2DD95F5AEDB7`. Keep APT signed-by,
gpgcheck=1 and repo_gpgcheck=1 enabled. After verification of the signed
files on the runner, the publisher checks the public key, InRelease, Release,
Release.gpg, both Packages indexes and both signed repomd.xml files against
the staged bytes. The publisher also checks the compressed DNF metadata and compares every
EL9 and EL10 download link with the staged RPMs. A page with an empty table,
a repeated link or a link to another release blocks cleanup. The check retries
the complete set to allow for CDN propagation. If public verification fails, inspect the Pages
deployment and the channel manifest before trying again.

## Pubblicazione del canale early

Su main il proprietario può richiedere la firma iniziando il messaggio del
commit con `[server-early] ` seguito dalla descrizione. La modifica deve
attivare la matrice server e superarla al primo tentativo sullo stesso SHA.
Per una matrice rilanciata usare il comando manuale da Actions indicando il
numero della matrice completata e il canale early. Per stable rimangono
obbligatori il percorso manuale e l'approvazione prevista.

Il DEB per Debian 13 indica il numero della build e del tentativo anche a
parità di revisione. Ubuntu 24.04 ha un runtime distinto. Per DNF scegliere
il repository EL9 o EL10. Prima di rimuovere i vecchi RPM il publisher
confronta gli indici e le firme pubbliche di APT e DNF con i file verificati
in fase di firma. Controlla anche i metadati compressi di DNF e ogni link di download EL9 ed
EL10. Una tabella vuota, un duplicato o un collegamento a una versione errata
bloccano la pulizia finché il controllo completo non riesce. Verificare sempre
l'impronta della chiave riportata sopra.

Il canale APT Early conserva il DEB più recente per ogni architettura e aggiunge le versioni precedenti in ordine Debian fino a 800.000.000 di byte complessivi. Se le versioni correnti superano il limite o manca la build della matrice, la pubblicazione si ferma prima della firma degli indici. EL9 ed EL10 conservano fino a 20 RPM ciascuno. Gli archivi precedenti mantengono le scadenze originarie.
