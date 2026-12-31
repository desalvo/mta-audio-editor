# Updating the native MTA server on EL9 and EL10

[Early EL10](https://desalvo.github.io/mta-audio-editor-packages/rpm/early/el10/packages/) · [Early EL9](https://desalvo.github.io/mta-audio-editor-packages/rpm/early/el9/packages/) · [Publishing and trust](../../docs/PAGES_SIGNED_SERVER_PUBLISHING.md)

## Existing RPM installation · Installazione RPM esistente

**EN** · Save open projects and wait for active jobs to finish. Back up your configuration and data. Check the installed server and the signed Early repository. Use the complete release string, including the run number after `.r`. Several different builds use revision 210. Early is a test channel.

**IT** · Salva i progetti, attendi il termine delle elaborazioni e conserva una copia di configurazione e dati. Confronta la release installata e quelle offerte dal canale firmato Early. Controlla il numero dopo `.r`, perché la sola revisione 210 identifica più build di prova.

```bash
rpm -q mta-audio-editor-server
grep '^baseurl=' /etc/yum.repos.d/mta-audio-editor.repo
sudo dnf --refresh --disablerepo='*' --enablerepo=mta-audio-editor list --showduplicates mta-audio-editor-server
```

**EN** · For an existing Rocky 10 Early installation the URL ends in `/rpm/early/el10`. On EL9 the suffix is `/rpm/early/el9`. When the desired build is listed, review the transaction before confirming. The package restarts MTA. It does not reinstall ACE-Step or download weights.

**IT** · Su Rocky 10 con Early già configurato l’URL termina con `/rpm/early/el10`. Su EL9 termina con `/rpm/early/el9`. Quando appare la build desiderata controlla la transazione prima di confermare. Il pacchetto riavvia MTA. ACE-Step e i pesi restano separati.

```bash
sudo dnf --refresh upgrade mta-audio-editor-server
rpm -q mta-audio-editor-server
systemctl is-active mta-server.service
```

**EN** · If the service is inactive, inspect `sudo journalctl -u mta-server.service -n 80 --no-pager` locally. Keep signature checks enabled. For a legacy installation follow the [migration guide](../../docs/NATIVE_SERVER_PACKAGING.md). Open a DAW + MIDI project, refresh the browser and choose **Project → Arrange from guide → Form → Blocks**. Try a monophonic voice or instrument. The internal arranger works without ACE weights.

**IT** · Se il servizio non è attivo, controlla in locale `sudo journalctl -u mta-server.service -n 80 --no-pager`. Mantieni attive le verifiche GPG. Per una vecchia installazione gestita da Git segui la [procedura di migrazione](../../docs/NATIVE_SERVER_PACKAGING.md). Ricarica il browser, apri un progetto DAW + MIDI e scegli **Progetto → Arrangia da guida → Struttura → Blocchi**. Prova con una melodia monofonica cantata o strumentale. Il motore interno non richiede pesi ACE.

## Early package history · Versioni disponibili su Early

Early APT staging reserves the latest DEB per architecture and adds recent versions in Debian version order up to a total of 800,000,000 bytes. If the latest packages alone exceed the budget or the current matrix version is missing, publication stops before signing the indexes. EL9 and EL10 each retain up to 20 RPMs. Previous archives keep their original expiry dates.

Il canale APT Early conserva il DEB più recente per ogni architettura e aggiunge le versioni precedenti in ordine Debian fino a 800.000.000 di byte complessivi. Se le versioni correnti superano il limite o manca la build della matrice, la pubblicazione si ferma prima della firma degli indici. EL9 ed EL10 conservano fino a 20 RPM ciascuno. Gli archivi precedenti mantengono le scadenze originarie.
