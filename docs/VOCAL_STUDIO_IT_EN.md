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

## [ACE Music](https://acemusic.ai) V1 Flash · local preview

[Runtime 0.4.3](https://github.com/ACE-Music/ACE-Music-V1-Flash/tree/v0.4.3) · [Installation](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/v0.4.3/docs/INSTALL.md) · [Weights](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash) · [Community License and acceptable use policy](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE)

### English

Open **ACE Music V1 Flash** in Vocal Studio on a local Linux or macOS workstation. Flash is optional and disabled by default. It runs only in the native single-user admin session on loopback or in local standalone. MTA does not bundle the models, sign in, call a paid API or substitute a provider. The feature is unavailable to hosted accounts. The global billing configuration for other MTA services is unchanged.

- **Arrangement + chords** sends the developed lead, chords, key, tempo and section names as a locally generated ABC score. **Melody, new chords** lets Flash reharmonize the lead. **Description only** works without a guide. Select style, BPM and a seed. Use a short original description and lyrics you have rights to use. For vocals choose female or male, IT or EN, and enter unsyllabified words with optional section headings. Vocal and choir attributes in Flash are prompt instructions. They do not select a guaranteed voice.
- The regular 24 s preview is a fast local score demo. **Flash · 24 s** requests a separate 24-second neural generation. **Generate song** uses the arrangement duration or the selected prompt duration (24–600 s). Sampling can change the melody, actual duration, vocals and mix. The ABC export quantizes to 32nd notes in 4/4 and rejects colliding notes. Retain the MIDI version for precise editing.
- Save the stereo WAV or, after a full generation, add it as a new audio track to an audio-capable project. The source remains in place. The model output is a stereo mix. To edit individual parts use **Arrange** and the MIDI import controls.

### Italiano

Apri **ACE Music V1 Flash** in Vocal Studio su Linux o macOS. Flash è opzionale e disattivato all’origine. Funziona in modalità autonoma locale e nella sessione nativa amministrativa a utente singolo su loopback. Non richiede chiavi API e non ha alcun passaggio automatico al servizio commerciale. Non è esposto agli account del server. La configurazione globale degli altri servizi MTA rimane invariata.

- **Arrangiamento e accordi** usa la linea sviluppata, gli accordi, la tonalità, il tempo e le sezioni della partitura ABC prodotta da MTA. **Melodia, nuovi accordi** consente la riarmonizzazione. **Solo descrizione** funziona anche senza guida. Imposta stile, BPM e seed. Usa descrizioni originali e testi per i quali hai i diritti. Per il canto seleziona voce femminile o maschile e lingua IT o EN. Inserisci il testo libero senza sillabazione, anche con titoli di sezione. La voce e i cori di Flash sono indicazioni descrittive.
- **Anteprima 24 s** resta la simulazione immediata della partitura. **Flash · 24 s** richiede una generazione neurale separata, con tempi dipendenti dall’hardware. **Genera brano** segue la durata dell’arrangiamento o quella indicata per la descrizione (24–600 s). Durata effettiva, melodia e timbri possono variare. La conversione ABC quantizza ai trentaduesimi in 4/4 e segnala eventuali sovrapposizioni.
- Puoi salvare il WAV stereo o aggiungere il brano completo come nuova traccia audio nei progetti compatibili. Per modificare le singole parti conserva anche le tracce MIDI prodotte da **Arrangia**.

### Local setup / Configurazione locale

Review the linked license and use policy before enabling private non-commercial use. A hosted music-generation service may require separate written permission even when unmonetized. Use a dedicated interpreter with the upstream acemusic 0.4.3 package and its platform dependencies, separate from the MTA environment. Keep the upstream config, tokenizer and safetensors files in their original subfolders. The following example paths are placeholders.

Verifica licenza e regole d’uso prima di abilitare l’uso privato non commerciale. Un servizio di generazione musicale aperto a terzi può richiedere un’autorizzazione scritta anche se gratuito. Predisponi un interprete separato con il pacchetto ufficiale acemusic 0.4.3 e le dipendenze della piattaforma. Conserva file di configurazione, tokenizer e pesi nelle sottocartelle originali. I percorsi di esempio vanno adattati.

```sh
export MTA_FLASH_PYTHON=/opt/flash/venv/bin/python
export MTA_FLASH_MODELS=/opt/flash/models
export MTA_FLASH_BACKEND=rocm
export MTA_FLASH_LOCAL=noncommercial-reviewed
python -m app.vocal_studio
```

| Backend | LM | Audio | Model folders / Cartelle |
| --- | --- | --- | --- |
| rocm | nano-vLLM (HIP) | PyTorch HIP | lm, dit, decoder |
| cpu | Transformers | PyTorch CPU | lm, dit, decoder |
| mlx | MLX 4-bit | MLX | lm-mlx-4bit, drafter, dit, decoder |

A configured profile indicates file presence. Check weight provenance and integrity separately. ROCm requires a HIP-capable PyTorch build in the Flash environment. The workflow clears credentials from the child environment, enables offline model loading, accepts one job per process and stops after one hour. Unset `MTA_FLASH_LOCAL` to disable.

Il profilo configurato indica la presenza dei file. Verifica separatamente provenienza e integrità dei pesi. ROCm richiede PyTorch HIP nell’ambiente Flash. Il processo dedicato usa un insieme limitato di variabili d’ambiente e carica i modelli in modalità offline. È ammesso un lavoro alla volta per processo con un limite di un’ora. Rimuovi `MTA_FLASH_LOCAL` per disattivare.
