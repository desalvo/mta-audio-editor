# MTA Vocal Studio · 2026-12-29

## English

Use a **DAW + MIDI** project for combined audio and MIDI. In MTA, open **MIDI → MTA Vocal Studio**. For a local session, run `python -m app.vocal_studio` from the MTA Python environment. The browser opens on loopback with a private session URL. Save your exports before closing the session.

1. Choose a solo instrument, a single sung line or a monophonic MIDI part. In standalone mode import audio or MIDI, or edit notes directly. For mixed sources isolate the melody first. Review the detected pitches, set BPM (40–240) and confirm the key. Drag notes vertically for pitch corrections.
2. Select Funky, House, Blues, Motown, Soul, Dance, Lounge or Jazz. Keep the original form for an existing song or choose **Full song** for a short phrase. The latter builds an intro, two verse/chorus pairs, a bridge, a final chorus and an outro. The arranger scores chords against the melody and uses style-specific grooves, voicing and section dynamics in 4/4. It repeats the motif and syllables. Inspect the chord chart by ear before committing.
3. Choose optional pop, gospel, harmony, unison, canon or jazz backing parts. **Preview 24 s** plays a local demo without changing the project. Short forms loop. If autoplay is blocked use Play. Unedited audio is mixed with the backing. Pitch edits or MIDI use a synthetic lead. The demo uses synthesized instruments and vowel-like choir sounds.
4. **Arrange** builds a full demo WAV and multitrack MIDI. In MTA **Add tracks** adds editable parts. Assign a playback instrument if no GM bank is available. Mute the source or the generated lead as needed to avoid doubling. For sung words, reopen the desired MIDI part, assign one syllable per note with spaces or hyphens, then render. Use + for a sustained vowel in guide mode.
5. To regenerate, select an existing version and **Reload original guide**. This reads the linked project track and time range again, so keep that track unchanged. To reuse pitch corrections instead, select **Change style**. This loads the first lead phrase against the guide timing and preselects in-place editing. Preview another style and choose **New version** to keep both, or **Update in place** to retain track IDs and mixer settings. A stale revision, altered score, missing source or changed part set blocks an unsafe replacement. The standalone session exports files and does not edit an MTA project.

## Italiano

Usa un progetto **DAW + MIDI** per lavorare con audio e MIDI insieme. In MTA apri **MIDI → MTA Vocal Studio**. Per la sessione autonoma esegui `python -m app.vocal_studio` nell’ambiente Python di MTA. L’indirizzo locale di sessione è privato. Salva i file prima della chiusura.

1. Scegli una voce sola, una melodia strumentale o una parte MIDI monofonica. In modalità autonoma puoi importare audio o MIDI e inserire note. Se parti da un mix, isola la melodia. Verifica le note rilevate, correggile trascinandole verticalmente e imposta BPM (40–240) e tonalità.
2. Seleziona Funky, House, Blues, Motown, Soul, Dance, Lounge o Jazz. Per un brano già strutturato usa **Originale**. Per una frase breve usa **Brano completo**. Otterrai introduzione, due coppie strofa/ritornello, ponte, ritornello finale e coda. La scelta degli accordi tiene conto delle note della guida. Ritmi, parti strumentali e dinamiche variano in 4/4. Motivo e sillabe si ripetono. Verifica all’ascolto le armonie proposte.
3. Aggiungi cori pop, gospel, armonici, all’unisono, a canone o jazz. **Anteprima 24 s** avvia l’ascolto locale senza modificare il progetto. Le forme brevi si ripetono. Se il browser blocca la riproduzione premi Play. Il mix demo usa l’audio originale della guida se le note sono invariate, altrimenti una melodia sintetica. Strumenti e cori vocalizzati sono sintetici.
4. **Arrangia** prepara WAV dimostrativo e MIDI multitraccia. In MTA usa **Aggiungi tracce** e assegna uno strumento se manca un banco GM. Silenzia la sorgente o la melodia generata per evitare raddoppi. Per cantare le parole riapri la parte MIDI desiderata, separa le sillabe con spazi o trattini, una per nota, e premi **Genera voce**. In modalità guida usa + per prolungare la vocale.
5. Seleziona la versione e premi **Ricarica guida originale**. MTA rilegge la traccia collegata e l’intervallo salvato, quindi conserva intatta la sorgente. Per conservare le correzioni di intonazione scegli **Cambia stile**. MTA verifica i tempi della prima frase, recupera le note corrette e preseleziona l’aggiornamento in loco. Prova lo stile, poi scegli **Nuova versione** per conservare entrambe o **Aggiorna in loco** per mantenere identificativi e mixer. Una revisione superata, modifiche alle note, sorgente mancante o organico diverso impediscono la sostituzione. La modalità autonoma esporta file.

## Validation / Collaudo

```sh
python -m app.vocal_studio --check cpu
python -m app.vocal_studio --check rocm > mta-vocal-rocm.json
python -m pytest -q tests/test_vocal_studio.py
```

Alba and Bruno are original formant guide voices for IT/EN. Optional eSpeak NG pronunciation depends on the local installation. Auto selects PyTorch HIP when available for harmonic synthesis. Explicit ROCm fails if unavailable. CPU was exercised locally. Physical GPU performance, diction and production-quality neural voices need separate validation. Limits include 10 minutes for the developed score and up to 10,000 lead notes. Use a short motif for development.

Alba e Bruno sono voci guida a formanti IT/EN. La pronuncia opzionale eSpeak NG dipende dall’installazione locale. Auto usa PyTorch HIP per la sintesi armonica quando disponibile. ROCm esplicito segnala l’assenza del dispositivo. CPU provata in locale. Restano da verificare prestazioni su GPU fisica, dizione e voci neurali da produzione. Il risultato deve rientrare in 10 minuti e 10.000 note principali. Per lo sviluppo scegli una frase breve.

## ACE-Step

[ACE-Step 1.5 v0.1.8](https://github.com/ace-step/ACE-Step-1.5/tree/v0.1.8) supports XL profiles. In a separately provisioned runtime the operator can select `MTA_ACE_STEP_DIT` with `acestep-v15-turbo` (default), `acestep-v15-xl-turbo` (8 steps), `acestep-v15-sft` or `acestep-v15-xl-sft` (50 steps). Verify weights, licensing, cover fidelity, VRAM and runtime compatibility before changing the default. No weights are bundled. The local MIDI arranger and preview work independently of ACE-Step.

I profili XL sono selezionabili dall’operatore su un runtime predisposto. Il valore predefinito resta Turbo. Verificare pesi, licenza, fedeltà della melodia, memoria e compatibilità prima di sostituirlo. Nessun peso incluso. Arrangiatore MIDI e anteprima funzionano indipendentemente da ACE-Step.
