# G6 · Revisione indipendente IA della voce guida e del percorso HIP

30 dicembre 2026 · MTA 0.3.0-r210 · Base GitHub `291f23e` con patch locale F4. [Misure](guide-no-hip.json)

## Esito

La sintesi MTA su CPU ha superato la prova. G6 rimane aperto. Il laboratorio non esponeva dispositivi AMD e l’interprete non aveva PyTorch. Ho verificato la gestione dell’indisponibilità di ROCm, senza simulare una GPU.

- Ho eseguito `app.vocal_synthesis.render` nel profilo privato. Per ciascuno dei 17 profili vocali, ho sintetizzato la vocale isolata “a” in italiano e inglese sulla nota centrale del registro dichiarato. Ogni WAV mono a 48 kHz PCM 24 bit comprende 60 ms di silenzio, 720 ms di nota e 30 ms di coda silenziosa. Ogni nota attraversa il confine dei blocchi del sintetizzatore a 500 ms.
- I 34 segnali PCM erano distinti. Entrambi gli intervalli di silenzio sono rimasti a zero. I picchi erano compresi tra 0,184387 e 0,379196 rispetto al fondo scala. Nella regione centrale il livello RMS era compreso tra 0,112204 e 0,112436. L’errore assoluto massimo stimato sulla fondamentale era 0,0079 cent. Una seconda esecuzione CPU ha riprodotto tutte le misure e le impronte del PCM decodificato.
- Per Alba IT la richiesta esplicita di ROCm ha restituito l’errore previsto senza creare artefatti. La selezione automatica ha dichiarato CPU e restituito gli stessi campioni della richiesta CPU. La prova positiva con `--device rocm` si è fermata con codice 1 e senza rapporto di successo.
- Undici test separati verificano il misuratore e il controllo del rifiuto. I casi simulati coprono anche un errore d’ottava, clipping, valori non finiti, ritorno silenzioso su CPU e file incompleti.

## Metodo e limiti

Il misuratore usa il primo picco locale oltre il 4% del massimo dello spettro, con finestra di Hann e interpolazione parabolica. Confronta la stima con il MIDI soltanto dopo la misura. Ho scelto una tolleranza di 5 cent, RMS sopra 0,01 e picco sotto 0,99 per questi segnali sintetici. Sono soglie di regressione del laboratorio. I valori stimati dipendono anche dalla finestra e dall’algoritmo. Restano da verificare la comprensibilità su testo, il timbro all’ascolto e l’inferenza dei modelli autorizzati sull’hardware di destinazione.

## Riproduzione

Dalla radice del progetto in un interprete con le dipendenze MTA, su host privo di HIP, eseguire

```sh
PYTHONPATH=. python .github/rc/guide_voice_lab.py --device no-hip
python -m pytest -q tests/test_guide_voice_lab.py
```

Per la sola misura CPU usare `--device cpu`. Sul target con PyTorch HIP usare `--device rocm`. Questa modalità richiede che il tensore del seno con 48 armoniche sia sul dispositivo HIP selezionato per tutti i campioni della nota. Sincronizza il dispositivo e confronta i PCM con il riferimento CPU. Scarta errori massimi assoluti o relativi in norma L2 pari o superiori a 0,0001. Il percorso positivo resta da eseguire. Il rapporto riguarda il sintetizzatore a formanti e non certifica un modello neurale, la contabilità GPU o l’hardware fisico.
