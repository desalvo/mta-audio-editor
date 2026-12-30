# G6 · Verifica indipendente dei plugin VST3 / Independent VST3 review

30 dicembre 2026 · [Misure / Measurements](g6-vst3.json) · [Procedura / Probe](../../../../.github/rc/g6_vst3.py)

## Osservazioni

Ho confrontato i log della [CI di 291f23e](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423) con le condizioni di successo dei programmi di verifica. I tre job desktop hanno emesso ciascuno una ricevuta con il commit esatto, 16.384 frame stereo a 48 kHz, sincronizzazione del trasporto e ripristino dello stato di CHOW Tape. I risultati precedono la creazione dei pacchetti.

| Ambiente | Prova osservata |
| --- | --- |
| [Windows AMD64](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423/job/163039002479) | Controllo del guadagno con il nome `input_gain_db` |
| [macOS Intel](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423/job/163038619386) e [Apple Silicon](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423/job/163038619338) | Controllo del guadagno con il nome `input_gain` |
| [Linux, host MTA](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423/job/163021677618) | Sei casi con Surge XT e uscita virtuale, modulo CHOW Tape con 18 test superati |
| [Linux, SDK Steinberg](https://github.com/desalvo/mta-audio-editor/actions/runs/52676952423/job/163021677742) | ADelay su 128 blocchi, catena di due insert, sei casi di sessione persistente, sei di eventi e due di interfaccia C |

## Laboratorio Linux sulla copia candidata

Le due build di Pedalboard MTA provengono dagli [RPM Early](dnf-52602128723.json). Ho verificato la dimensione e il digest di ogni RPM e le [impronte dei componenti](native-audio.json), poi eseguito le due wheel separatamente su Debian 13 x86_64. EL9 ed EL10 identificano la provenienza dei file. Il sistema operativo di prova è lo stesso per entrambe.

Ho ripetuto la prova di CI e a parte ho eseguito dodici casi con CHOW Tape. Ciascuno usa solo rumore stereo sintetico riproducibile, con blocchi in ingresso da 128 o 512 frame a 44,1, 48 o 96 kHz. Ho salvato lo stato con guadagno normalizzato a 0,25, portato il controllo a 0,75 e riaperto lo stato in una seconda istanza. La seconda istanza ha mantenuto 0,25 fino al termine. Durante l’elaborazione il cursore dell’host si ferma al frame 4.096 e riparte da 1.024 dopo 8.192 frame elaborati. Questo verifica il trasporto comunicato dal programma al plugin. Il flusso audio continua durante la pausa del cursore.

I dodici casi hanno prodotto 196.608 frame stereo finiti, senza perdite né saturazione. Su ogni canale l’RMS del risultato e della differenza rispetto all’ingresso ha superato 0,00001. Le due wheel hanno generato risultati identici byte per byte per ciascuna combinazione di parametri. Il confronto non si estende a blocchi o sistemi operativi diversi. Due prove con byte aggiunti rispettivamente alla wheel e al plugin hanno confermato il rifiuto prima del caricamento.

Con la wheel EL9 e la correzione MIDI locale ho rieseguito i sei casi di [Surge XT](../../../../.github/rc/live_vsti.py) su una copia di lavoro isolata. I sei casi hanno superato la verifica del rapporto JUnit, senza esclusioni. Coprono rendering ed esportazione, riposizionamento e aggiornamento via server, trasporto nativo virtuale, monitoraggio WebSocket, autorizzazioni e chiusura del monitor nativo.

## Repeat the checks

Use a disposable Linux x86_64 environment with CPython 3.12 and the MTA test dependencies. Extract the wheel named in [native-audio.json](native-audio.json) from each previously verified Early RPM without installing the RPM. Supply the corresponding absolute paths in `EL9_WHEEL` and `EL10_WHEEL`. The two fixture downloaders verify the project pins. Keep all plugin binaries outside the checkout and all distributions.

```bash
set -eu
lab="$(mktemp -d)"
python scripts/fetch_live_vst3_test_plugin.py "$lab/effect"
export MTA_TEST_LIVE_VST3="$lab/effect/CHOWTapeModel.vst3"
for wheel in "$EL9_WHEEL" "$EL10_WHEEL"
do
  python .github/rc/g6_vst3.py --wheel "$wheel" --plugin "$MTA_TEST_LIVE_VST3"
done
python scripts/fetch_live_vsti_test_plugin.py "$lab/instrument"
export MTA_TEST_VSTI="$lab/instrument/Surge XT.vst3"
python -m zipfile -e "$EL9_WHEEL" "$lab/host"
export PYTHONPATH="$lab/host:$PWD" MTA_DATA_DIR="$lab/data" MTA_AI_JOB_STATE_DIR="$lab/jobs"
export MTA_TEST_OFFLINE=1 MTA_ALLOW_INSECURE_NO_AUTH=false
python .github/rc/live_vsti.py
```

## Limiti / Limits

La revisione AI copre le misure e i log, senza certificare l’ascolto o il comportamento dei dispositivi fisici. Il criterio G6 rimane aperto. Ripetere i controlli desktop e le prove hardware sulla revisione destinata alla distribuzione.

These checks cover in-memory signal processing and virtual transport. They do not measure an audio interface, MIDI wiring, latency on a physical device, the interactive plugin editor, perceptual quality or ROCm. Repeat the native CI and target-device checks on the actual candidate.
