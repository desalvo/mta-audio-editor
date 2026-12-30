# MTA Arranger & Vocal Studio · 2026-12-29

**Private RC / RC privata** · [Installed assets and activation / Risorse ammesse e attivazione](validation/r210/rc-music/README.md). The optional external model instructions below apply outside the restricted installation. Le procedure per altri pesi si riferiscono ad ambienti separati.

## English

Use a **DAW + MIDI** project for combined audio and MIDI. In MTA, open **Project → Arrange from guide**. Use **MIDI → MTA Vocal Studio** for voices. For a local session, run `python -m app.vocal_studio` from the MTA Python environment. The browser opens on loopback with a private session URL. Save your exports before closing the session.

1. Choose a solo instrument, a single sung line or a monophonic MIDI part. In standalone mode import audio or MIDI, or edit notes directly. For mixed sources isolate the melody first. Review the detected pitches, set BPM (40–240) and confirm the key. Drag notes vertically for pitch corrections.
2. Select one of 56 styles. Keep the original form for an existing song or choose **Full song** for a short phrase. The latter builds an intro, two verse/chorus pairs, a bridge, a final chorus and an outro. The arranger scores chords against the melody and uses style-specific grooves, voicing and section dynamics in 4/4. It repeats the motif and syllables. Inspect the chord chart by ear before committing.
3. Choose optional pop, gospel, harmony, unison, canon or jazz backing parts. **Preview 24 s** plays a local demo without changing the project. Short forms loop. If autoplay is blocked use Play. Unedited audio is mixed with the backing. Pitch edits or MIDI use a synthetic lead. The demo uses synthesized instruments and vowel-like choir sounds.
4. **Arrange** builds a full demo WAV and multitrack MIDI. In MTA **Add tracks** adds editable parts. Assign a playback instrument if no GM bank is available. Mute the source or the generated lead as needed to avoid doubling. For sung words, reopen the desired MIDI part, assign one syllable per note with spaces or hyphens, then render. Use + for a sustained vowel in guide mode.
5. To regenerate, select an existing version and **Reload original guide**. This reads the linked project track and time range again, so keep that track unchanged. To reuse pitch corrections instead, select **Change style**. This loads the first lead phrase against the guide timing and preselects in-place editing. Preview another style and choose **New version** to keep both, or **Update in place** to retain track IDs and mixer settings. A stale revision, altered score, missing source or changed part set blocks an unsafe replacement. The standalone session exports files and does not edit an MTA project.

## Italiano

Usa un progetto **DAW + MIDI** per lavorare con audio e MIDI insieme. In MTA apri **Progetto → Arrangia da guida**. Per le voci scegli **MIDI → MTA Vocal Studio**. Per la sessione autonoma esegui `python -m app.vocal_studio` nell’ambiente Python di MTA. L’indirizzo locale di sessione è privato. Salva i file prima della chiusura.

1. Scegli una voce sola, una melodia strumentale o una parte MIDI monofonica. In modalità autonoma puoi importare audio o MIDI e inserire note. Se parti da un mix, isola la melodia. Verifica le note rilevate, correggile trascinandole verticalmente e imposta BPM (40–240) e tonalità.
2. Seleziona uno dei 56 stili. Per un brano già strutturato usa **Originale**. Per una frase breve usa **Brano completo**. Otterrai introduzione, due coppie strofa/ritornello, ponte, ritornello finale e coda. La scelta degli accordi tiene conto delle note della guida. Ritmi, parti strumentali e dinamiche variano in 4/4. Motivo e sillabe si ripetono. Verifica all’ascolto le armonie proposte.
3. Aggiungi cori pop, gospel, armonici, all’unisono, a canone o jazz. **Anteprima 24 s** avvia l’ascolto locale senza modificare il progetto. Le forme brevi si ripetono. Se il browser blocca la riproduzione premi Play. Il mix demo usa l’audio originale della guida se le note sono invariate, altrimenti una melodia sintetica. Strumenti e cori vocalizzati sono sintetici.
4. **Arrangia** prepara WAV dimostrativo e MIDI multitraccia. In MTA usa **Aggiungi tracce** e assegna uno strumento se manca un banco GM. Silenzia la sorgente o la melodia generata per evitare raddoppi. Per cantare le parole riapri la parte MIDI desiderata, separa le sillabe con spazi o trattini, una per nota, e premi **Genera voce**. In modalità guida usa + per prolungare la vocale.
5. Seleziona la versione e premi **Ricarica guida originale**. MTA rilegge la traccia collegata e l’intervallo salvato, quindi conserva intatta la sorgente. Per conservare le correzioni di intonazione scegli **Cambia stile**. MTA verifica i tempi della prima frase, recupera le note corrette e preseleziona l’aggiornamento in loco. Prova lo stile, poi scegli **Nuova versione** per conservare entrambe o **Aggiorna in loco** per mantenere identificativi e mixer. Una revisione superata, modifiche alle note, sorgente mancante o organico diverso impediscono la sostituzione. La modalità autonoma esporta file.

## Building an arrangement / Costruire un arrangiamento

[User manual](../app/docs/MTA-Audio-Editor-User-Manual-EN.pdf) · [Manuale utente](../app/docs/MTA-Audio-Editor-User-Manual-IT.pdf) · [Administrator manual](../app/docs/MTA-Audio-Editor-Administrator-Manual-EN.pdf) · [Manuale amministratore](../app/docs/MTA-Audio-Editor-Administrator-Manual-IT.pdf). User pp. 3–6, administrator pp. 3–5. / Utente pagg. 3–6, amministratore pagg. 3–5.

| Goal / Obiettivo | Web or desktop / Server o app | Standalone |
| --- | --- | --- |
| Guide to tracks / Dalla guida alle tracce | Project → Arrange from guide / Progetto → Arrangia da guida. Track context menu → Audio and AI / Menu traccia → Audio e AI | MTA Arranger → Audio guide or Import MIDI / Guida audio o Importa MIDI |
| Voices / Voci | MIDI → MTA Vocal Studio | MTA Vocal Studio |
| Instruments / Strumenti | Both workspaces → Virtual instruments & choir / Entrambi gli ambienti → Strumenti virtuali e cori | Same / Idem |
| ACE-Step | AI Arranger / Remix → Execution / Esecuzione | Use the editor / Usare l’editor |
| ACE Music V1 Flash | Private Early · desktop and server / Early privato · desktop e server | MTA Arranger → ACE Music V1 Flash |

**Private RC / RC privata** · [Installed assets and activation / Risorse ammesse e attivazione](validation/r210/rc-music/README.md). The optional external model instructions below apply outside the restricted installation. Le procedure per altri pesi si riferiscono ad ambienti separati.

## English

Open **Form → Blocks**. With the default verse you can play a whole song once. For a short motif, **Build song form** replaces the sequence with eight sections. Select a tile to change its role, style or intensity. Use +, arrows, duplicate and delete to edit the order. The lead can be instrumental. A lead tile without a local line repeats the entire guide. With Lead off, length counts backing bars. At least one tile must contain the guide. The limits are 24 sections, 16 units each, 10,000 lead notes and 10 minutes. A section audition plays that tile on its own for 24 seconds, looping short material. The full preview starts at the beginning.

Select **Second voice → Harmony** for a chord-based line or **Answer** for a delayed reply. Select **Timbre** and **Duet singer**, then **Sing duet** for a stereo guide render. Enable the choir in the style bar and on individual lead tiles. The quick preview uses synthesized sounds. Render the cast for syllables or use editable MIDI. Manual GM patch overrides for bass, chords and accents apply across sections.

**Reference artist** is optional. Search for a name, 70s or 1970. Choose **Use** to adopt the recommended genre as well, or keep the current genre. The 210 names are editorial shortcuts, grouped by one representative decade each. They map to combinations of 56 styles and 11 production treatments. Several artists share a treatment. Suggestions affect automatic harmony, phrasing, accompaniment rhythms, articulation, instruments and dynamics. They contain no recordings, songs, voice models or artist prompts. Selecting **None** removes the influence and keeps the selected genre. **Store A → Swap A/B** exchanges settings in memory. **Save preset** writes a reusable JSON with section notes and chords. The main guide and lyrics stay in the project. A project version also stores its guide range, tempo, lyrics and pitch corrections. **Copy form to Flash brief** appends descriptive tags to the local text box. Generation still requires a separate explicit action.

### Italiano

Con **Struttura → Blocchi** puoi usare la strofa iniziale per l’intera guida. Se hai un motivo breve seleziona **Crea struttura brano** per sostituire la sequenza con otto sezioni. Seleziona un blocco e cambia tipo, stile o intensità. Per modificare l’ordine usa +, frecce, Duplica ed Elimina. **Solista** può essere uno strumento. Con Solista attivo e senza linea locale si contano ripetizioni complete della guida, altrimenti battute. Almeno un blocco deve includere la guida. Massimo 24 sezioni, 16 unità ciascuna, 10.000 note principali e 10 minuti. **Sezione · 24 s** isola il blocco e lo ripete se è breve. L’anteprima generale parte dall’inizio.

Scegli **Seconda voce → Armonia** per una parte basata sugli accordi o **Risposta** per un ingresso ritardato. Seleziona **Timbro** e **Voce duetto**, poi **Genera duetto** per il WAV stereo delle due voci guida. Attiva il coro nella barra degli stili e nei blocchi desiderati. L’anteprima usa suoni sintetici. Per le sillabe genera le voci o usa il MIDI modificabile. I programmi GM manuali per basso, accordi e accenti valgono per tutto il brano.

**Artista di riferimento** è facoltativo. Cerca un nome, 70s o 1970. Puoi mantenere il genere corrente o adottare quello suggerito con **Usa**. I 210 nomi, associati ciascuno a un decennio rappresentativo, orientano fra 56 stili e 11 combinazioni di timbri, articolazioni, accenti e dinamiche. Alcuni condividono le stesse scelte. La selezione orienta anche accordi automatici e fraseggi. Non incorpora registrazioni, brani, modelli vocali degli artisti né invia il loro nome a Flash. **Nessuno** rimuove il profilo e conserva il genere attivo. **Memorizza A → Scambia A/B** confronta due configurazioni in memoria. **Salva preset** esporta un JSON con note locali e accordi. Guida principale e testo restano nel progetto. La versione nel progetto conserva anche l’intervallo della guida, il tempo, le sillabe e le correzioni. **Copia struttura nella descrizione Flash** aggiunge indicazioni alla casella di testo locale. Per generare il brano occorre un comando separato.

![MTA Arranger](../app/static/docs-assets/arranger-it.png)

## Section editing / Modifica delle sezioni

**Private RC / RC privata** · [Installed assets and activation / Risorse ammesse e attivazione](validation/r210/rc-music/README.md). The optional external model instructions below apply outside the restricted installation. Le procedure per altri pesi si riferiscono ad ambienti separati.

## English

1. **Project → Arrange from guide → Form → Blocks**. Select a tile. Intro, verse, pre-chorus, chorus, bridge, break, instrumental, solo and outro have independent harmony. Duplicate a chorus and edit just its second occurrence.
2. **Section chords** defaults to automatic. **Edit suggestion** opens a draft. Edit at least one character to apply it. Leaving the field untouched preserves its previous state. One chord per bar in the selected meter. A short sequence repeats. On leaving the field the editor can extend the block to fit, up to 16 units. **AI chords** removes only this override. Recheck length after changing guide, BPM or role.
3. **Section melody → Use line** copies the current piano roll or a project track. **Audio / MIDI file** reads a single line from a file. The editor stores notes relative to the first onset. A local line uses bars, repeats shorter takes by whole bars and compresses long takes. Select **Remove line** to restore the default role. The global key still comes from the main guide or your key selection.
4. **+ Solo** inserts a new instrumental section. Choose a patch and bars. For fills alongside a lead, enable **Instrumental fill** on another section. A local melody on that tile remains the lead. **Automatic AI** proposes a phrase. **New take** steps through 32 repeatable variants. Select **Rhythmic pattern** to bypass inference. **Develop song melody** and **Improvise on chords** are separate rule-based choices. Import a line on a solo to use **Dedicated guide**. Switch modes without deleting the take.
5. For a Toto ballad, select **Ballad**, then **Toto**. Leave **Use Arena Rock** untouched. **Keep genre rhythm** retains the style’s bass and keyboard groove and swing, while the reference colors instruments, harmony, accents and phrasing. **Rhythm and sound** also blends rhythmic patterns. Try **Arena Rock** on the next tile and compare **Section · 24 s**. **Arrange** exports markers, chord symbols and separate solo/fill parts in MIDI. The demo approximates patches. Flash can receive a text brief. It is a separate generation path with no guarantee of exact instrumental notes.

### Italiano

1. Apri **Progetto → Arrangia da guida → Struttura → Blocchi**. Seleziona un riquadro. Intro, strofa, pre-ritornello, ritornello, ponte, break, strumentale, assolo e coda hanno armonie indipendenti. Duplica un ritornello per modificare soltanto la seconda occorrenza.
2. **Accordi sezione** è automatico se vuoto. Con **Modifica proposta** ottieni una bozza. Cambia almeno un carattere per applicarla. Uscendo senza modifiche conservi l’impostazione precedente. Ogni accordo dura una battuta nel metro selezionato. Un giro corto si ripete. All’uscita dal campo il blocco può estendersi fino a 16 unità. **Accordi AI** elimina soltanto questa modifica. Ricontrolla la durata se cambi guida, BPM o tipo di sezione.
3. **Melodia sezione → Usa linea** copia il piano roll corrente o una traccia del progetto. **File audio / MIDI** legge una singola linea da file. Le note partono dal primo attacco. In presenza di una guida locale la durata si misura in battute. Le frasi più brevi si ripetono per battute intere, quelle lunghe vengono compresse. **Rimuovi linea** ripristina il ruolo iniziale. La tonalità globale deriva dalla guida principale o dalla scelta esplicita.
4. **+ Assolo** inserisce un blocco strumentale. Scegli timbro e battute. Per rispondere alla melodia attiva **Fraseggio strumentale** in un altro blocco. L’eventuale linea locale resta la melodia principale di quel blocco. **AI automatica** propone una frase. **Nuova frase** scorre 32 varianti riproducibili. **Pattern ritmico** passa direttamente ai pattern. **Sviluppa melodia** e **Improvvisa sugli accordi** usano regole dedicate. Importando una linea in un assolo attivi **Guida dedicata**. Puoi cambiare modalità senza cancellare la linea.
5. Per provare i Toto in una ballad seleziona **Ballad**, poi **Toto**, lasciando invariato **Usa Arena Rock**. **Mantieni ritmo del genere** conserva il ritmo di basso e tastiere e lo swing dello stile. Il riferimento orienta suoni, armonia, accenti e fraseggi. **Ritmo e suoni** mescola anche i ritmi. Prova **Arena Rock** sul blocco successivo e confronta con **Sezione · 24 s**. **Arrangia** esporta nel MIDI marker, accordi e parti separate per assoli e fraseggi. La demo approssima i timbri. Flash può ricevere la descrizione testuale e genera separatamente, senza garanzia sulle singole note.

![Accordi e assoli nel progetto](../app/static/docs-assets/solos-it.png)

### Meter, tempo and direction / Metro, tempo e indicazioni

1. **Project → Arrange from guide → Form → Blocks**. Choose **Meter** and **Local BPM** on the active tile. Blank inherits the main tempo. Use 40–240 quarter notes per minute. A 6/8 bar lasts 1.5 s at 120 BPM. Use 7/8 at 108 for a contrasting solo. The MIDI conductor track and ABC score carry changes at section boundaries. Timing is applied to notes in the project. Original audio stays intact and retimed sections use a synthesized lead for preview.
2. **Local syllables** follows the notes of this section in order, repeating short text. Use spaces and extend a syllable with `+`. Clear to follow the main guide. **Direction** recognizes `build, diminuendo, sparse, syncopated, arpeggio, stop, open, resolve`. Other text has no effect. Prefer one direction per pair. **Regenerate section** auditions a new take for 24 seconds. Use **Arrange** for the full song. Entered chords and explicit melodies take precedence.
3. **Progetto → Arrangia da guida → Struttura → Blocchi**. Seleziona un riquadro, scegli **Metro** e imposta **BPM locali** fra 40 e 240 semiminime al minuto. Con il campo vuoto vale il tempo principale. A 120 BPM una battuta in 6/8 dura 1,5 s. Prova un assolo in 7/8 a 108 BPM. Il MIDI e lo spartito ABC contengono i cambi. Il progetto conserva gli istanti delle note. Quando il tempo cambia la demo risuona la linea sintetica lasciando intatto l’audio originale.
4. **Sillabe locali** segue le note della sezione e ripete i testi brevi. Separa le sillabe con spazi e prolunga con `+`. Lascia vuoto per seguire la guida. In **Indicazioni** usa `crescendo, diminuendo, leggero, sincopato, arpeggio, stop, aperta, chiusa`. Il vocabolario locale ignora parole sconosciute. Evita richieste opposte. **Rigenera sezione** propone una variante e la fa ascoltare per 24 s. Con **Arrangia** ricrea il brano. Le guide esplicite e gli accordi scritti restano prioritari.

### Limits and model / Limiti e modello

- Chord roots / Fondamentali **A–G**, optional / facoltativi **#** or / o **b**. Suffixes / Suffissi `m 7 maj7 m7 dim m7b5 sus2 sus4 6 m6 add9 9 m9 maj9`. A bare root is major. Una sigla senza suffisso è maggiore. Example / Esempio `Dm7 | G7 | Cmaj7 | Am7`. Spaces, vertical bars and commas work. Sono ammessi spazi, barre verticali e virgole.
- Section limits / Limiti per sezione · 8 MiB MIDI, 150 MiB audio, 1,024 notes and 96 s per take, 4,096 local notes overall. Up to 16 bars for a local line. Max 1.024 note e 96 s per linea, 4.096 note locali complessive e 16 battute per linea. Automatic rendering uses a playable register. Guided drums and percussion use a kit map. Batteria e percussioni guidate usano una mappa di suoni.
- A seven-state hidden Markov model estimates chord transitions from the guide and musical priors, then decodes a path with Viterbi. A separate transition model learns intervals and onset statistics. Four seeded candidates are scored on chord fit, range of motion and variety. An empty, single-pitch or excessively repetitive set triggers a visible **pattern fallback**. Only original, bundled rules are used. No weight download, artist recording or commercial service is needed.
- Il modello di Markov nascosto stima transizioni fra sette accordi della tonalità e sceglie la sequenza con Viterbi. Un secondo modello apprende intervalli e attacchi. Confronta quattro proposte per aderenza agli accordi, salti e varietà. Se restano solo frasi vuote, monotone o troppo ripetitive compare **pattern di riserva**. I pattern sono originali e locali. Nessun peso da scaricare, registrazione di artista o servizio commerciale. La valutazione musicale finale resta all’ascolto.

### Reference choices / Esempi di riferimento

| Artist / Artista | Suggested style / Stile suggerito | Production / Accompagnamento |
| --- | --- | --- |
| Pink Floyd | Space Rock | Wide pads / Pad tenuti |
| Genesis | Symphonic Rock | Organ, strings / Organo, archi |
| Yes | Progressive Rock | Guitar accents / Accenti di chitarra |
| Whitney Houston | Power Ballad | Piano, strings / Pianoforte, archi |
| Mariah Carey | Pop R&B | Electric piano, strings / Piano elettrico, archi |
| Michael Jackson | Funk Pop | Short keys, offbeat guitar / Tastiere corte, chitarra in levare |
| Earth, Wind & Fire | Soul Funk | Syncopated brass / Fiati sincopati |

[Full catalog / Catalogo completo](ARRANGER_ARTISTS_IT_EN.md) · [JSON](../app/static/arranger_artists.json). Editorial selection across decades, independent of rankings or endorsements. / Selezione redazionale per epoca, senza graduatorie o affiliazioni. Context / Contesto · [IFPI](https://www.ifpi.org/our-industry/global-charts/) · [FIMI](https://www.fimi.it/wp-content/uploads/2026/03/Report-FIMI-2026.pdf).

### Plugins / Plugin

- **Studio DSP** · Virtual instruments & choir → Manage instrument plugins / Strumenti virtuali e cori → Gestisci plugin strumenti. Install Tines or Reeds, pick one of four patches per module, render a part, download the approved .mtaplug, uninstall and reinstall from file. A fresh worker loads the checked package on every render. Server writes require admin rights. Other clients reopen the editor. / Installa Tines o Reeds, scegli uno dei quattro timbri per modulo e suona una parte. Scarica il pacchetto .mtaplug, disinstallalo e reimportalo da file. Solo i pacchetti approvati possono essere caricati dal processo audio. Sul server installa l’amministratore. Gli altri utenti riaprono l’editor.
- **VST3** · Separate managed binaries for MVerb, Dragonfly, CHOW Tape and Surge XT, subject to platform availability. Use the desktop VST3 manager or server administration. / Plugin binari separati secondo la piattaforma. Usa il gestore VST3 desktop o l’amministrazione server.
- **Built-ins** · The sequencer, core filters, guide singers and 36 internal patches remain part of MTA. External weights, SoundFonts and voicebanks are data or separate runtimes. / Sequencer, filtri di base, voci guida e 36 timbri interni restano nel codice. Pesi, SoundFont e banchi usano dati o ambienti separati.

### Other products and model quality / Altri prodotti e qualità dei modelli

- [Mozart Studio](https://mozartai.com/studio) and [section editing](https://mozartai.com/tools/ai-music-editor). MTA implements section edits, auditions, version alternatives and MIDI from the guide. Text-driven inpainting of arbitrary mixed recordings remains separate work. / In MTA puoi modificare e ascoltare sezioni, confrontare alternative e generare MIDI dalla guida. È ancora da sviluppare la riscrittura su richiesta testuale di un segmento audio mixato.
- [AI Music Factory](https://aimusicfactory.ai/create-music) and [tools](https://aimusicfactory.ai/more-tools). Local reusable arrangement and cast presets, Flash brief generation and existing stem tools cover parts of the workflow. No external service, proprietary persona, instrument recording or trained voice has been imported. / Preset di arrangiamento e voci, descrizione Flash e strumenti di separazione coprono parte del flusso. Nessun servizio, profilo, campione o modello vocale proprietario è stato importato.
- [LAION MIDI Singing V2 DPO](https://huggingface.co/laion/ACE-Step-1.5-XL-25Hz-MIDI-Singing-V2-DPO) is an experimental score-conditioned candidate. Its five-language comparison includes English and excludes Italian. [SoulX-Singer](https://github.com/Soul-AILab/SoulX-Singer) reports training on Mandarin, English and Cantonese. [FreeSVC](https://huggingface.co/alefiury/free-svc) lists Italian speech but no Italian singing hours. None of these candidates has passed MTA qualification. / I tre candidati richiedono prove e revisione delle licenze. La comparazione LAION include inglese e altre quattro lingue, senza italiano. SoulX-Singer documenta addestramento in mandarino, inglese e cantonese. FreeSVC riporta parlato italiano, senza ore di canto italiano dichiarate.
- **A/B** · Compare authorized IT/EN material with the same MIDI, text, register, tempo and loudness. Separate blinded listener ratings for identity, pronunciation and phrasing from pitch deviation, timing, failed notes and CPU/HIP runtime. / Confrontare materiale autorizzato IT/EN a parità di MIDI, testo, registro, tempo e volume percepito. Valutare alla cieca identità, pronuncia e fraseggio e misurare a parte intonazione, tempi, note mancanti e prestazioni CPU/HIP. La parità con Verse 2.7 o Solo è da dimostrare.

## Instruments and singers / Strumenti e voci

The **Timbre** menu offers 17 original Italian and English guide profiles, from bass to soprano. The suggested range does not transpose your melody. Select **Virtual instruments & choir** to render the guide, developed lead, chords, bass or accents. Choose a patch, articulation and dynamics, then play the score. Only the selected part is bounced. The quick arrangement demo uses the lightweight browser synth. To obtain sung backing tracks select a choir mode, assign each part from low to high, optionally double it and use **Sing choir**. Two to four independent lines can use up to eight singers with different pitch offsets, vibrato and stereo positions. Export 48 kHz, 24-bit WAV or add the track to a DAW + MIDI project. Re-render after editing the score.

Il menu **Timbro** offre 17 profili guida originali per italiano e inglese, dal basso al soprano. L’estensione consigliata lascia invariata la melodia. Apri **Strumenti virtuali e cori**, scegli la guida oppure melodia sviluppata, accordi, basso o accenti. Imposta strumento, articolazione e dinamica, quindi premi **Suona lo spartito**. Il WAV contiene la parte selezionata. L’anteprima rapida dell’arrangiamento usa il sintetizzatore leggero del browser. Per una traccia cantata scegli un coro nella barra degli stili, assegna le voci dal grave all’acuto, abilita gli eventuali raddoppi e premi **Genera coro**. Da due a quattro linee indipendenti possono usare fino a otto voci con accordatura fine, vibrato e posizione stereo diversi. Esporta il WAV a 48 kHz e 24 bit o aggiungilo a un progetto DAW + MIDI. Dopo una modifica allo spartito rigenera la parte.

- 36 MTA patches use FM and additive synthesis. The six groups cover keyboards, strings, winds, brass, guitars and bass, synthesizers and mallets. / I 36 timbri interni usano sintesi FM e additiva. Comprendono tastiere, archi, fiati, ottoni, chitarre, bassi, sintetizzatori e percussioni intonate.
- 128 optional General MIDI programs include effects and variants. Install the [reviewed GM bank](AI_STUDIOS_IMPLEMENTATION_R210_EN.md) and FluidSynth or the portable engine. Set `MTA_GM_SOUNDFONT_DIR` to an absolute directory containing FluidR3_GM.sf2 version 3.1. Some instruments only sound in range. / Per i 128 programmi GM opzionali, inclusi varianti ed effetti, installa il [banco verificato](AI_STUDIOS_IMPLEMENTATION_R210.md) con FluidSynth o il motore portatile. Imposta la variabile sul percorso assoluto della cartella del banco. Prova il contrabbasso nel registro grave.
- 56 styles, 4/4 default / 56 stili, 4/4 predefinito — funky, house, blues, Motown, soul, dance, lounge, jazz, bossa nova, samba, reggae, ska, disco, pop, rock, hard rock, indie, unplugged, country, bluegrass, orchestral, synthwave, lo-fi, neo soul, gospel, Latin jazz, fusion, hip hop, trap, techno, drum and bass, Afrobeat, progressive rock, ballad, 60s, 70s, 80s, 90s, power ballad, pop R&B, funk pop, soul funk, symphonic rock, space rock, new wave, quiet storm, adult contemporary, arena rock, 2000s, 2010s, 2020s, Latin pop, reggaeton, Italian pop, modern pop, urban R&B.

The arrangement stores your singer, choir assignments, doublings and note-aligned backing lyrics. Use **Change style** to recall them. / L’arrangiamento conserva il solista, le voci assegnate al coro, i raddoppi e le sillabe associate alle note. **Cambia stile** ripristina le scelte.

## Local voice cloning / Clonazione locale

**OpenVoice V2** transfers the tone colour of an authorized isolated reference onto a sung or spoken source. It does not train a persistent custom singer. Run on the same machine as the standalone app or the single-user native editor. No reference upload to hosted services. Use **Voice cloning** after rendering a voice or supply a source file. Select a clean 3–30 second reference and confirm permission for this conversion. The source must be 0.3–600 seconds. Use mono or stereo WAV/FLAC at 8–96 kHz, up to 24 MiB for the reference and 150 MiB for the source. Review the WAV before importing. The worker deletes its temporary directory on completion. Exported audio and project tracks remain with you.

**OpenVoice V2** trasferisce il timbro di una voce isolata autorizzata su una sorgente cantata o parlata. Non addestra un cantante permanente. La funzione è locale, nella modalità autonoma o nell’editor desktop a utente singolo. Dopo aver generato la voce apri **Clonazione vocale**, oppure seleziona un file sorgente. Fornisci un riferimento pulito di 3–30 secondi e conferma l’autorizzazione per questa conversione. La sorgente può durare da 0,3 a 600 secondi. Usa WAV/FLAC mono o stereo a 8–96 kHz, massimo 24 MiB per il riferimento e 150 MiB per la sorgente. Ascolta il WAV prima di importarlo. Il processo rimuove la cartella temporanea al termine. I file esportati e le tracce aggiunte al progetto rimangono disponibili.

**Keep source pitch** is on by default. It applies the changing spectral envelope estimated from the converted signal to the source excitation. This prioritizes the melody and can reduce similarity. Switch it off for direct model output, which can shift the notes. Compare both by ear.

**Mantieni l’intonazione della sorgente** è attivo per impostazione predefinita. Il programma applica alla sorgente l’inviluppo spettrale ricavato dalla conversione. Questo preserva meglio la melodia e può attenuare la somiglianza. Disattiva l’opzione per ascoltare l’uscita diretta del modello, che può modificare le note.

### Install / Installazione

Use the MTA environment for the commands below. Set the interpreter to a dedicated Python 3.12 environment containing NumPy, SciPy, SoundFile and the appropriate PyTorch CPU or HIP build. The external environment can differ from the one used for MTA guide synthesis. No model is downloaded when launching the editor.

Usa l’ambiente di MTA per i comandi sotto. Indica un interprete Python 3.12 dedicato con NumPy, SciPy, SoundFile e PyTorch per CPU o HIP. Può essere diverso dall’ambiente della sintesi guida. L’avvio dell’editor non scarica modelli.

```sh
export MTA_OPENVOICE_PYTHON="$HOME/.venvs/openvoice/bin/python"
export MTA_OPENVOICE_DIR="$HOME/.local/share/mta/openvoice-v2"
python -m app.tone_clone --install
python -m app.vocal_studio --check-clone cpu
python -m app.vocal_studio --check-clone rocm
python -m app.vocal_studio
```

Install once into an absent directory. The installer and worker verify the [source revision](https://github.com/myshell-ai/OpenVoice/tree/74a1d147b17a8c3092dd5430504bd83ef6c7eb23) and [converter files](https://huggingface.co/myshell-ai/OpenVoiceV2/tree/f36e7edfe1684461a8343844af60babc2efbb727/converter) by SHA-256. A detected installation still needs a successful runtime test. Each check uses synthetic IT/EN material and compares two references with identical source audio. The result measures response to the reference, not perceptual quality.

Installa una sola volta in una cartella ancora inesistente. Installazione e inferenza verificano le impronte SHA-256 di codice e pesi. Il rilevamento dei file va confermato con una prova di esecuzione. Ogni controllo confronta due riferimenti diversi a parità di sorgente sintetica IT/EN. La misura indica la risposta al riferimento. Per valutare la qualità occorre una prova di ascolto.

## Commercial model review / Verifica dei modelli commerciali

[ACE Studio 2.3.0, 28 December 2026](https://docs.acestudio.ai/getting-started/whats-new) · [model list](https://docs.acestudio.ai/ai-vocal-synth/voice-library/vocal-synth-models) · [custom singing](https://docs.acestudio.ai/voice-cloning/cloning-a-voice-for-vocal-synth) · [voice changer](https://docs.acestudio.ai/voice-cloning/cloning-a-voice-for-voice-changer) · [instruments](https://acestudio.ai/ai-instruments/)

| Function / Funzione | ACE Studio public information / Informazioni pubbliche | MTA local implementation / Soluzione locale |
| --- | --- | --- |
| Singing / Canto | Verse 2.7 includes IT/EN. Earlier Verse24, Verse23B and Verse23 | Formant guides IT/EN. Optional managed OddVoices and DiffSinger banks have separate language coverage |
| Voice cloning / Clonazione | Solo24, Solo_D and Solo23 belong to V1. Custom singing and voice changer have separate workflows | [OpenVoice V2](https://github.com/myshell-ai/OpenVoice) MIT, reference-based timbre transfer |
| Instruments / Strumenti | Chorus25 announced for strings. Wind and brass instruments also listed. Exact model per instrument not disclosed in the material reviewed | MTA synthesis and optional FluidR3 GM |
| Songs / Brani | ACE Music V1 Flash is separately distributed | Optional explicit local activation, separate score and prompt modes |

No public downloads for the exact commercial Verse, Solo or Chorus25 checkpoints were identified in the sources reviewed. New installations start with private non-commercial inference. Existing explicit operator choices, restrictions, disable switches and model reviews remain in force. No automatic hosted fallback.

Nelle fonti esaminate non sono emersi pesi pubblici dei modelli commerciali Verse, Solo o Chorus25. Le installazioni senza configurazione usano l’inferenza privata non commerciale. Restano validi le scelte esplicite dell’amministratore, le restrizioni, i blocchi e le verifiche di licenza. Nessun passaggio automatico a servizi esterni.


## Validation / Collaudo

```sh
python -m app.vocal_studio --check cpu
python -m app.vocal_studio --check rocm > mta-vocal-rocm.json
python -m pytest -q tests/test_vocal_studio.py tests/test_studio_performance.py tests/test_arranger_blocks.py tests/test_arranger_solos.py tests/test_studio_extensions.py
MTA_TEST_GM=1 MTA_TEST_OPENVOICE=1 python -m pytest -q tests/test_studio_performance.py
MTA_TEST_PREVIEWS=1 node tests/vocal_arranger.cjs > /dev/null
```

The 17 IT/EN guide voices include Alba and Bruno. Optional eSpeak NG pronunciation depends on the local installation. Auto selects PyTorch HIP when available for harmonic synthesis. Explicit ROCm fails if unavailable. CPU was exercised locally. Physical GPU performance, diction and production-quality neural voices need separate validation. Limits include 10 minutes for the developed score and up to 10,000 lead notes. Use a short motif for development.

Le 17 voci guida a formanti IT/EN includono Alba e Bruno. La pronuncia opzionale eSpeak NG dipende dall’installazione locale. Auto usa PyTorch HIP per la sintesi armonica quando disponibile. ROCm esplicito segnala l’assenza del dispositivo. CPU provata in locale. Restano da verificare prestazioni su GPU fisica, dizione e voci neurali da produzione. Il risultato deve rientrare in 10 minuti e 10.000 note principali. Per lo sviluppo scegli una frase breve.

## ACE-Step

[ACE-Step 1.5 v0.1.8](https://github.com/ace-step/ACE-Step-1.5/tree/v0.1.8) supports XL profiles. In a separately provisioned runtime the operator can select `MTA_ACE_STEP_DIT` with `acestep-v15-turbo` (default), `acestep-v15-xl-turbo` (8 steps), `acestep-v15-sft` or `acestep-v15-xl-sft` (50 steps). Verify weights, licensing, cover fidelity, VRAM and runtime compatibility before changing the default. No weights are bundled. The local MIDI arranger and preview work independently of ACE-Step.

I profili XL sono selezionabili dall’operatore su un runtime predisposto. Il valore predefinito resta Turbo. Verificare pesi, licenza, fedeltà della melodia, memoria e compatibilità prima di sostituirlo. Nessun peso incluso. Arrangiatore MIDI e anteprima funzionano indipendentemente da ACE-Step.

## [ACE Music](https://acemusic.ai) V1 Flash · Early

[Runtime 0.4.3](https://github.com/ACE-Music/ACE-Music-V1-Flash/tree/v0.4.3) · [Installation](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/v0.4.3/docs/INSTALL.md) · [Weights](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash) · [Community License and acceptable use policy](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE)

**Private RC / RC privata** · [Installed assets and activation / Risorse ammesse e attivazione](validation/r210/rc-music/README.md). The optional external model instructions below apply outside the restricted installation. Le procedure per altri pesi si riferiscono ad ambienti separati.

## English

Open **Project → Arrange from guide → ACE Music V1 Flash**. In standalone mode select **MTA Arranger** first. As administrator, choose a device, check available space, review the license and use policy, then click **Install Flash**. MTA installs Python, the runtime and verified weights in its data directory. You can close the panel and return to check progress. Keep the application or server running.

Allow 14 GiB free for CPU on Linux x64, Linux ARM64 or Windows x64, 34 GiB for AMD ROCm on Linux x64 or 15 GiB for MLX on Apple Silicon. Reinstallation needs the same space again until activation succeeds. GPU drivers and device access must already work. CPU generation may take a long time. No commercial API fallback.

On a private server, one installation serves active accounts with a confirmed email and administrator approval. Users confirm the terms in the panel before generating. They can report an output to the administrator. The panel retains the latest open report per account. Administrators review and resolve reports there, and can disable, re-enable, reinstall or remove Flash. Removing it preserves projects and imported WAVs. The restricted RC test profile, anonymous sessions and commercial mode exclude Flash.

**Prompt preset** offers **MTA Arranger · Auto**, Studio, Live, Intimate and Cinematic. Try Ballad and then Toto. The English prompt combines style, era, rhythm, instruments, BPM, key, voices and form. **Blocks** also includes section directions and solos. Check for an alert about omitted details on long forms.

Edit the prompt directly. In the same session, return to a preset, style and artist to recover your draft. **Reset from Arranger** rebuilds the prompt from the current settings after confirmation. **Free text** keeps its own draft even if you switch artists. Flash receives only the visible description, up to 1,200 characters. For vocals, enter your lyrics separately. The combined limit is 4,096 characters.

- **Arrangement + chords** sends the developed lead, chords, key, tempo and section names as a locally generated ABC score. **Melody, new chords** lets Flash reharmonize the lead. **Description only** works without a guide. Select style, BPM and a seed. Use a short original description and lyrics you have rights to use. For vocals choose female or male, IT or EN, and enter unsyllabified words with optional section headings. Vocal and choir attributes in Flash are prompt instructions. They do not select a guaranteed voice.
- The regular 24 s preview is a fast local score demo. **Flash · 24 s** requests a separate 24-second neural generation. **Generate song** uses the arrangement duration or the selected prompt duration (24–600 s). Sampling can change the melody, actual duration, vocals and mix. The ABC export quantizes to 32nd notes in 4/4 and rejects colliding notes. Retain the MIDI version for precise editing.
- Save the stereo WAV or, after a full generation, add it as a new audio track to an audio-capable project. The source remains in place. The model output is a stereo mix. To edit individual parts use **Arrange** and the MIDI import controls.

### Italiano

Apri **Progetto → Arrangia da guida → ACE Music V1 Flash**. In modalità autonoma scegli prima **MTA Arranger**. Come amministratore scegli il dispositivo, controlla lo spazio libero, leggi e accetta licenza e regole d’uso e premi **Installa Flash**. MTA installa Python, il runtime e i pesi verificati nella cartella dati. Puoi chiudere il pannello e riaprirlo per controllare l’avanzamento. Lascia in esecuzione l’applicazione o il server.

Prevedi 14 GiB liberi per CPU su Linux x64, Linux ARM64 o Windows x64, 34 GiB per AMD ROCm su Linux x64 o 15 GiB per MLX su Apple Silicon. Per reinstallare occorre ancora lo stesso spazio fino alla nuova attivazione. Driver e accesso alla GPU devono essere già funzionanti. La generazione su CPU può richiedere molto tempo. Nessun ripiego su API commerciali.

Sul server privato l’installazione è condivisa dagli account attivi con email confermata e approvazione dell’amministratore. Prima di generare, ciascun utente conferma le condizioni nel pannello. Può segnalare un risultato all’amministratore. Il pannello conserva l’ultima segnalazione aperta di ciascun account. L’amministratore può esaminarla e chiuderla, disattivare, riattivare, reinstallare o rimuovere Flash. La rimozione conserva i progetti e i WAV importati. Il profilo RC di collaudo ristretto, le sessioni anonime e il regime commerciale escludono Flash.

**Preset del prompt** propone **MTA Arranger · Auto**, Studio, Live, Intimo e Cinematografico. Prova Ballad e poi Toto. Il prompt in inglese combina stile, epoca, ritmo, strumenti, BPM, tonalità, voci e struttura. Con **Blocchi** comprende anche indicazioni locali e assoli. Se la struttura è lunga, controlla l’avviso sui dettagli omessi.

Modifica il prompt direttamente. Nella stessa sessione MTA ritrova la bozza quando torni allo stesso preset, stile e artista. **Ripristina da Arranger** ricalcola il prompt con i parametri attuali, dopo conferma. **Testo libero** conserva una bozza separata anche se cambi artista. Puoi scrivere in italiano. Flash riceve solo la descrizione visibile, fino a 1.200 caratteri. Per il canto inserisci il tuo testo nel campo separato. Il limite complessivo è di 4.096 caratteri.

- **Arrangiamento e accordi** usa la linea sviluppata, gli accordi, la tonalità, il tempo e le sezioni della partitura ABC prodotta da MTA. **Melodia, nuovi accordi** consente la riarmonizzazione. **Solo descrizione** funziona anche senza guida. Imposta stile, BPM e seed. Usa descrizioni originali e testi per i quali hai i diritti. Per il canto seleziona voce femminile o maschile e lingua IT o EN. Inserisci il testo libero senza sillabazione, anche con titoli di sezione. La voce e i cori di Flash sono indicazioni descrittive.
- **Anteprima 24 s** resta la simulazione immediata della partitura. **Flash · 24 s** richiede una generazione neurale separata, con tempi dipendenti dall’hardware. **Genera brano** segue la durata dell’arrangiamento o quella indicata per la descrizione (24–600 s). Durata effettiva, melodia e timbri possono variare. La conversione ABC quantizza ai trentaduesimi in 4/4 e segnala eventuali sovrapposizioni.
- Puoi salvare il WAV stereo o aggiungere il brano completo come nuova traccia audio nei progetti compatibili. Per modificare le singole parti conserva anche le tracce MIDI prodotte da **Arrangia**.

### Installation details / Dettagli tecnici

[License and use policy / Licenza e regole d’uso](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/24af681c6be59f85cca8213a898de2e0b854ea04/LICENSE) · [Pinned inputs / File verificati](../app/flash_assets.json)

The optional installer downloads the verified uv bootstrap and Python, pinned binary wheels, the ACE Music 0.4.3 source archive and the selected files from Hugging Face. It keeps two alternating directories under `.mta-flash` in the data root to protect the working copy during replacement. The server requires outbound HTTPS for installation. It never accepts a user-supplied executable, URL or model path. A long render needs an HTTP connection that remains open until the WAV arrives. An installer probe checks imports and device availability, while full inference requires actual weights and separate testing.

Il pannello mostra la fase di installazione e i byte dei pesi scaricati. Se un aggiornamento fallisce, riprova dopo aver verificato rete, dispositivo e spazio libero. La nuova copia diventa attiva solo al termine dei controlli. I pesi vengono verificati di nuovo prima di ogni generazione. L’installazione richiede HTTPS in uscita. Durante una generazione lunga la connessione HTTP deve restare aperta fino alla consegna del WAV. La prova d’avvio del runtime e il collaudo con pesi reali sono verifiche distinte.

| Device / Dispositivo | Language model / Modello linguistico | Audio | Model folders / Cartelle |
| --- | --- | --- | --- |
| ROCm 7.2 | nano-vLLM (HIP) | PyTorch HIP | lm, dit, decoder |
| CPU | Transformers | PyTorch CPU | lm, dit, decoder |
| MLX | MLX 4-bit | MLX | lm-mlx-4bit, drafter, dit, decoder |
