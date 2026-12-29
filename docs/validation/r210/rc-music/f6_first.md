# F6 · Independent AI review A / Revisione AI indipendente A

29 December 2026 · MTA `a336d027228297ddd19a574583d2572008d3fb53` · private, local, non-commercial evaluation / prova privata, locale, non commerciale

## Decision / Esito

**EN.** Two distinct optional assets used by the local MTA test profile have matching license evidence. Admit only the OpenVoice V2 converter and FluidR3 GM 3.1 identified below, with the matching configuration and notices. This conclusion covers the inspected bytes, their stated use and the local snapshot. It does not certify training data provenance, rights in recordings, individual voices, public distribution, external machines or future installations.

**IT.** Per i due componenti opzionali del profilo di prova locale ho riscontrato le licenze e verificato i file. Ammettere esclusivamente il convertitore OpenVoice V2 e FluidR3 GM 3.1 identificati sotto, con configurazione e avvisi corrispondenti. L’esito riguarda i file esaminati per questo uso locale. Restano fuori la provenienza dei dati di addestramento, i diritti sulle registrazioni e sulle identità vocali, la distribuzione pubblica, altri computer e le installazioni future.

| Asset / Componente | Bytes | SHA-256 |
| --- | ---: | --- |
| OpenVoice V2 converter, checkpoint.pth | 131320490 | `9652c27e92b6b2a91632590ac9962ef7ae2b712e5c5b7f4c34ec55ee2b37ab9e` |
| OpenVoice V2 converter, config.json | 838 | `9dfff60350b8c63f2c664efd92a61b2516efb22671466960f0e5dfebd881fa47` |
| OpenVoice LICENSE | 1057 | `bb3541f421e6273d3a3e3dd5bdba2bd3b79a3c2eadca65cde9c62c2467903ac0` |
| FluidR3_GM.sf2 | 148398306 | `74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0` |
| Fluid 3.1 COPYING | 1086 | `8ef830b65c97a976b86e34bb5fde08d99dfb1db13c4149b5b20bc837ac6c4568` |
| Fluid 3.1 source archive / archivio sorgente | 134835922 | `2621acaa1c78e4abdb24bdd163230cc577e61276936d6aa6e3180582142f0343` |

### OpenVoice V2 · MIT

**EN.** The [publisher’s model card](https://huggingface.co/myshell-ai/OpenVoiceV2) identifies the model as MIT. The [checkpoint file page](https://huggingface.co/myshell-ai/OpenVoiceV2/blob/main/converter/checkpoint.pth) shows the same SHA-256 as both local copies. MTA pins model revision `f36e7edfe1684461a8343844af60babc2efbb727`. The online hash was visible on main. The fixed-revision web page was unavailable for this check. All nine files specified by `app/tone_clone.py` matched. The six selected Python files and [MIT notice](https://github.com/myshell-ai/OpenVoice/blob/main/LICENSE) also matched the clean source checkout at `74a1d147b17a8c3092dd5430504bd83ef6c7eb23`. Keep the 2024 MyShell.ai copyright and permission notice. Use authorized recordings and identities only. Ancillary source files outside the selected set are excluded.

**IT.** Il produttore indica MIT per il modello. La pagina del file mostra lo stesso SHA-256 di entrambe le copie locali. L’hash pubblico è stato letto su main, poiché la pagina della revisione fissata non era accessibile durante la verifica. Corrispondono i nove file selezionati da MTA. I sei sorgenti Python utilizzati e l’avviso MIT coincidono anche con il repository sorgente indicato sopra. Conservare copyright e permesso di MyShell.ai del 2024. Limitare l’uso alle registrazioni e alle identità autorizzate. Sono esclusi i sorgenti accessori fuori dall’elenco.

### FluidR3 GM 3.1 · MIT

**EN.** I hashed the installed bank and independently streamed the matching GM member from the [source archive](https://deb.debian.org/debian/pool/main/f/fluid-soundfont/fluid-soundfont_3.1.orig.tar.gz). The archive matched the size and digest in `app/gm_installer.py`. The [author’s README](https://sources.debian.org/src/fluid-soundfont/3.1-6/README/) and [COPYING](https://sources.debian.org/src/fluid-soundfont/3.1-6/COPYING/) grant MIT terms. The [Debian record](https://sources.debian.org/src/fluid-soundfont/3.1-6/debian/copyright/) distinguishes the bank from packaging. Preserve Frank Wen’s notice and applicable credits. The test archive contains COPYING, an exact match for `validation/r210-acceptance-FluidR3-COPYING.txt`. Retain the accompanying notice when making any copy. The installer stores it as `FluidR3-COPYING.txt`.

**IT.** Ho confrontato il banco installato con il membro GM letto dall’archivio sorgente e verificato dimensione e hash dell’archivio rispetto all’installatore. README e COPYING dell’autore confermano MIT. Debian distingue il banco dai file di pacchettizzazione. Conservare l’avviso di Frank Wen e gli altri crediti applicabili. Il file COPYING nell’archivio di prova coincide con quello versionato, da mantenere accanto alle copie del banco.

## Scope and exclusions / Perimetro ed esclusioni

**EN.** I checked tracked paths, large files and model extensions, app data and managed model directories, local native data, standard Torch, Hugging Face and Whisper caches, model locations from `app/model_storage.py`, local conversion and GM fixtures, and the ACE source checkouts. I did not contact the user’s server. The tracked MR-MT3 validation NPZ contains tokens and frame times. MIDI and audio validation outputs are outside this model inventory. The iOS bundled rights list is empty. Source manifests and catalog entries alone are insufficient evidence of installation.

**IT.** Ho controllato i percorsi versionati, i file di grandi dimensioni e le estensioni dei modelli, i dati applicativi e nativi, le cartelle gestite e le cache standard indicate sopra, i percorsi di `app/model_storage.py`, i file di prova GM e di conversione vocale e i sorgenti ACE. Nessun accesso al server dell’utente. Il file NPZ di convalida MR-MT3 contiene token e tempi. I risultati MIDI e audio restano fuori dall’inventario dei modelli. Il registro iOS dei modelli inclusi è vuoto. Un catalogo da solo non prova l’installazione.

| Excluded / Escluso | Reason / Motivo |
| --- | --- |
| FluidR3_GS.sf2 · `aadb5597fb95ea5f7d336999e3c68ad32aa6357027aed7d4d9ff0ac75f2988e6` | Archive member only, outside GM installer selection. Solo nell’archivio, escluso dall’installatore GM. |
| TimGM6mb.sf2 · `c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854` | Host default bank and alias default-GM.sf2. [GPL-2](https://metadata.ftp-master.debian.org/changelogs/main/t/timgm6mb-soundfont/timgm6mb-soundfont_1.3-5_copyright). Outside MTA’s selected bank. Banco di sistema esterno alla selezione MTA. |
| ACE Music V1 Flash | Source v0.4.3 at `d97b8501184b23875ed4c2020cc124cb450aef24`. No model weights found. [The publisher](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash) distinguishes Apache 2.0 code from the [community license for weights](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE). Solo codice. Occorre una verifica distinta dei pesi e delle loro condizioni. |
| ACE-Step, DiffSinger, RVC, Seed-VC, OddVoices and other optional assets / altri componenti | No installed weights or banks identified in this profile. Require independent evidence for each additional file. Nessun peso o banco installato individuato nel profilo. Richiedere prove indipendenti per ogni aggiunta. |

Recheck inventory and rights before adding models, changing a digest or enabling a remote endpoint. A private-use switch or an operator statement does not establish model rights. / Ripetere inventario e verifica prima di aggiunte, cambi di hash o attivazioni remote. La modalità privata e le dichiarazioni dell’operatore da sole non dimostrano i diritti.
