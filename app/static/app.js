async function downloadDrumSepModel(){try{toast(tr('Downloading DrumSep ONNX (335 MB)…','Download DrumSep ONNX (335 MB)…'));const res=await api('/api/drumsep/models/download',{method:'POST'});toast(tr('DrumSep model installed at: ','Modello DrumSep installato in: ')+res.path)}catch(err){toast(err.message)}}
function isPercussionStemTarget(value){return ['percussions','drums_without_percussions','kick','snare','toms','cymbals'].includes(value)}
function stemTargetControl(prefix){return $(prefix==='track'?'#trackStemTargets':'#stemWorkflowTargets')}
function syncStemPercussionSelection(prefix,source){
  const checkbox=$(`#${prefix}SplitPercussions`),target=stemTargetControl(prefix);
  if(!checkbox||!target)return;
  // A saved extraction target must never opt a new job into extra processing.
  if(source==='reset'){checkbox.checked=false;target.value='all'}
  else if(source==='target')checkbox.checked=isPercussionStemTarget(target.value);
  if(!checkbox.checked&&isPercussionStemTarget(target.value))target.value='all';
  $(`#${prefix}PercussionMethodRow`)?.classList.toggle('hidden',!checkbox.checked);
  const method=$(`#${prefix}PercussionMethod`);if(method)method.disabled=!checkbox.checked;
  const download=$(`#${prefix}DrumsepDownload`),help=$(`#${prefix}Mega53Help`);
  if(download)download.hidden=method?.value!=='drumsep-onnx';
  if(help)help.hidden=method?.value!=='mvsep-mega53';
}
function stemSeparationSelection(prefix){
  // Also normalize at submission, so an unchecked checkbox cannot hide a
  // selective percussion request in the target field.
  syncStemPercussionSelection(prefix,'checkbox');
  const splitPercussions=!!$(`#${prefix}SplitPercussions`)?.checked;
  return {stemTargets:stemTargetControl(prefix)?.value||'all',splitPercussions,
    percussionMethod:splitPercussions?($(`#${prefix}PercussionMethod`)?.value||'dsp'):'dsp'};
}
function rememberPercussionMethod(value){try{MtaPreferences.setItem('mta.percussion.method',value)}catch(e){}}
function restorePercussionMethod(id){const element=document.getElementById(id);if(!element)return;try{const choice=MtaPreferences.getItem('mta.percussion.method');if(choice&&Array.from(element.options).some(o=>o.value===choice))element.value=choice}catch(e){}}

function controlName(el){
  const explicit=el.getAttribute('aria-label')||el.dataset.tooltip||el.getAttribute('data-label');
  if(explicit)return explicit.trim();
  if(el.matches('input[type="file"]'))return '';
  const text=(el.textContent||'').replace(/\s+/g,' ').trim();
  if(text)return text.replace(/^[^\p{L}\p{N}]+/u,'').trim()||text;
  const value=(el.value||'').trim();
  return value;
}
function ensureControlTooltips(root=document){
  const selector='button,a.nav-item,a.header-link,label.nav-item,.new-project,.tool,.toolbar-action,.tiny-btn,.dock-tab,.format-option,.analysis-btn,.preview-master';
  const controls=[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
  controls.forEach(el=>{
    if(!el.getAttribute('title')){
      const name=controlName(el);
      if(name)el.setAttribute('title',name);
    }
    if(!el.getAttribute('aria-label')){
      const name=controlName(el);
      if(name && !el.textContent.trim())el.setAttribute('aria-label',name);
    }
  });
}
const tooltipObserver=new MutationObserver(records=>{
  for(const record of records){
    for(const node of record.addedNodes){
      if(node.nodeType===1){
        ensureControlTooltips(node);
      }
    }
  }
});
document.addEventListener('DOMContentLoaded',()=>{
  ensureControlTooltips();
  tooltipObserver.observe(document.body,{childList:true,subtree:true});
});

let current=null, currentUser=null, pluginInfo={inserts:{},schemas:{},custom:{},stem_splitter:{available:false}}, pxPerSec=70;
const DEFAULT_ZOOM_PX_PER_SEC=70,MIN_ZOOM_PX_PER_SEC=25,MAX_ZOOM_PX_PER_SEC=1200;
let zoomPreviewState=null;
let zoomCommitSerial=0;
let sel={a:0,b:0}, dragging=false, audioCtx=null, playAudio=null, selectedTrackId=null, exportFormat='mta';
let selectedTimelineSegments=new Set(), segmentSelectionProject=null, timelineAudioDirty=false, timelineAudioRevision=0;
let timelineSelectionOnly=false, selectedTrackIdSet=new Set(), timelineTool='range', rippleEnabled=false, timelineClipDrag=null;
let projectMutationSerial=0;
let persistedProjectSnapshot=null, projectLeavePending=null, projectNavigationApproved=false;
let autosaveTimer=null, autosaveBusy=false, autosaveQueued=false, autosaveEnabled=true, projectDirty=false, stemPollTimer=null, activeStemJob=null, activeStemProjectId=null;
let lyricsPdfPreviewObjectUrl=null;
let nativeRecentProjects=[];
let nativeRecentWrite=Promise.resolve(), nativeProjectOpening=false;
let preferredStemCount=Number(MtaPreferences.getItem('mtaStemCount')||0);if(preferredStemCount!==0&&(preferredStemCount<2||preferredStemCount>64))preferredStemCount=0;
function setPreferredStemCount(value){const n=Number(value||0);preferredStemCount=(n===0||(n>=2&&n<=64))?n:0;MtaPreferences.setItem('mtaStemCount',String(preferredStemCount));}
let preferredStemExecution=MtaPreferences.getItem('mtaStemExecution')||'auto';if(!['auto','local','server'].includes(preferredStemExecution))preferredStemExecution='auto';
function setPreferredStemExecution(value){preferredStemExecution=['auto','local','server'].includes(value)?value:'auto';MtaPreferences.setItem('mtaStemExecution',preferredStemExecution);}
let undoStack=[],redoStack=[],historyProjectId=null,lastHistoryState=null,timelineClipboard=null;
let playCursorMs=0, playRaf=null, mediaProgressTimer=null;
let uiState={trackTop:0,timelineTop:0,timelineLeft:0,mixerLeft:0};
let mixerResizeState=null;
let waveformJobs={}, waveformValidationProjectId=null, trackPlaybacks=[], meterRaf=null, meterRunToken=0, playbackToken=0, masterMeterAnalysers=null, masterPlaybackGainNode=null;
let renderedMasterPlayback=false, renderedStemPlayback=false, renderedMasterDirty=false, renderedMasterRefreshPromise=null, renderedMasterRefreshQueued=false, renderedMasterBaseVolumeDb=0, renderedMasterAudio=null;
let dynamicSyncClock=null, dynamicSyncTimer=null, playbackBuffering=false;
let transportClockStartCtx=0, transportClockCursorMs=0, transportClockRunning=false;
let playbackWarmCache=new Map(), playbackWarmProjectId=null, playbackWarmSignature='', playbackWarmTimer=null;
const liveFxRefreshTimers={};
let lastSelectedAudioFile=null, playbackPaused=false, mixerMetaTab='lyrics', pendingExportConfig=null, pendingNewProjectPath=null;
const metaMultiSelection={lyrics:new Set(),chords:new Set()};
let sampleEditorRangeHint=null;
let sampleEditor=null,sampleEditorPreviewAbort=null,sampleEditorPreviewTimer=null,sampleEditorBusy=false,serverProjects=[];
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const TRACK_COLORS=['#2f81f7','#28b463','#f0a52b','#8a58db','#e9506c','#8395a7','#24b8d4','#b26ff2','#e67e22','#16a085','#d35400','#7f8c8d'];

const UI_TEXT_PAIRS=[
['MIDI metronome','Metronomo MIDI'],['Metronome tempo graph','Grafico tempo metronomo'],['Import MIDI','Importa MIDI'],['Export multitrack MIDI','Esporta MIDI multitraccia'],['Project','Progetto'],['No project loaded','Nessun progetto caricato'],['New project','Nuovo progetto'],['Open project','Apri progetto'],['Open recent','Apri recenti'],['Close project','Chiudi progetto'],['Delete project','Elimina progetto'],['Project files','File progetto'],['Share project','Condividi progetto'],['Info progetto','Info progetto'],['Save','Salva'],['Save as','Salva con nome'],['Save project','Salva progetto'],['Save project as…','Salva progetto con nome…'],['Save project locally','Salva progetto localmente'],['Open local project','Apri progetto locale'],['Open recent','Apri recenti'],['Export','Esporta'],['Settings','Impostazioni'],['About','Informazioni'],['Docs & Help','Documentazione e aiuto'],['Account','Account'],['Esci','Esci'],['View','Vista'],['VIEW','VISTA'],['Tracks','Tracce'],['Mixer','Mixer'],['Piano / Chord Lab','Piano / Chord Lab'],['Mostra/nascondi Piano / Chord Lab','Show/hide Piano / Chord Lab'],['Plugins','Plugin'],['Lyrics','Testo'],['Chords','Accordi'],['Markers','Marker'],['Select','Seleziona'],['Split','Dividi'],['Range','Intervallo'],['Ripple','Ripple'],['Bars','Battute'],['Beats','Quarti'],['Off','Disattivato'],['Import Audio Track','Importa traccia audio'],['Import Audio','Importa audio'],['Copia e incolla l’URL del video. Prima di importare, apri il video nel browser e avviane la riproduzione audio: senza questo passaggio l’importazione potrebbe fallire.','Copy and paste the video URL. Before importing, open the video in your browser and start audio playback: otherwise the import may fail.'],['Import YouTube','Importa YouTube'],['Import & Separate','Importa e separa'],['Metronomo','Metronomo'],['Adattivo','Adaptive'],['Metronomo adattivo','Adaptive metronome'],['Undo','Annulla'],['Redo','Ripristina'],['Cut','Taglia'],['Copy','Copia'],['Paste','Incolla'],['Remove','Rimuovi'],['Delete tracks','Elimina tracce'],['Delete selected range','Elimina intervallo selezionato'],['Show Lyrics','Mostra testo'],['Show Chords','Mostra accordi'],['Follow','Segui'],['Render','Render'],['Setup','Impostazioni progetto'],['Maximum import/upload size (MB)','Dimensione massima import/upload (MB)'],['Auto-save project changes','Salvataggio automatico modifiche progetto'],['Show previous and next chords','Mostra accordo precedente e successivo'],['Show previous and next lyrics','Mostra testo precedente e successivo'],['Update channel','Canale aggiornamenti'],['Stable · GitHub tags/releases only','Stabile · solo tag/release GitHub'],['Early release · include latest main packages','Early release · include gli ultimi pacchetti main'],['Check for updates','Controlla aggiornamenti'],['Manage Demucs models','Gestisci modelli Demucs'],['Manage Lyrics / Chords models','Gestisci modelli Lyrics / Chords'],['Cancel','Annulla'],['Annulla','Annulla'],['Apply','Applica'],['Applica','Applica'],['Reset','Ripristina'],['Ripristina','Ripristina'],['Normal','Normale'],['Bold','Grassetto'],['Italic','Corsivo'],['Title','Titolo'],['Subtitle','Sottotitolo'],['Tap tempo · press repeatedly to set BPM','Tap tempo · premi ripetutamente per impostare i BPM'],['BPM','BPM'],['Time signature','Metrica'],['Artist / performer','Artista / interprete'],['Original title','Titolo originale'],['Authors / composers','Autori / compositori'],['Key','Tonalità'],['Project type','Tipo progetto'],['MTA profile','Profilo MTA'],['Rights societies','Società repertorio'],['Edit project metadata','Modifica metadata progetto'],['Save project manually','Salva progetto manualmente'],['Check for updates','Controlla aggiornamenti'],['Language','Lingua'],['Auto (system)','Auto (sistema)'],['Italian','Italiano'],['English','Inglese'],['selected','selezionate'],['TRACKS','TRACCE'],['Inspector','Inspector'],['Stems','Stem'],['Metadata','Metadata'],['Volume','Volume'],['Pan','Pan'],['Type','Tipo'],['Replace','Sostituisci'],['Track export','Export traccia'],['Advanced','Avanzate'],['Send','Send'],['Track Automation','Automazione traccia'],['Rinomina','Rinomina'],['Separa','Separa'],['Estrai lyrics','Estrai testo'],['Estrai chords','Estrai accordi'],['Sincronizza metronomo','Sincronizza metronomo'],['Delay / anticipo traccia…','Ritardo / anticipo traccia…'],['Modifica metadata progetto','Modifica metadata progetto'],['Titolo','Titolo'],['Titolo originale','Titolo originale'],['Autori / compositori','Autori / compositori'],['Artista / interprete','Artista / interprete'],['Tonalità / Key','Tonalità'],['Tipo progetto','Tipo progetto'],['Profilo MTA','Profilo MTA'],['Società repertorio','Società repertorio'],['Salva','Salva'],['Version','Versione'],['Revision','Revisione'],['Release','Release'],['Build','Build'],['Creator','Creatore'],['License','Licenza'],['Repository','Progetto'],['Early Access','Accesso anticipato'],['Close','Chiudi'],['Chiudi menu','Chiudi menu'],['Menu','Menu']
];
let uiLanguage=window.MtaLocale?.language||null;
window.addEventListener('mta:language',event=>{uiLanguage=event.detail.language});
const UI_EN_IT=new Map(UI_TEXT_PAIRS),UI_IT_EN=new Map(UI_TEXT_PAIRS.map(([en,it])=>[it,en]));
const UI_IT_EN_PHRASES=[
['Separa traccia','Separate track'],['Scarica modello','Download model'],['Avvia separazione','Start separation'],['Separa anche voce principale e backing vocals','Also separate lead and backing vocals'],['Separa anche voce principale e backing vocals (secondo passaggio AI)','Also separate lead and backing vocals (second AI pass)'],['Modello Lead / Backing Vocals','Lead / Backing Vocals model'],['Modello AI','AI model'],['Numero stem','Number of stems'],['Annulla','Cancel'],['Sorgente:','Source:'],['La separazione partirà solo dopo la conferma dei parametri.','Separation starts only after confirming the settings.'],['Modello scaricato localmente','Model downloaded locally'],['Modello scaricato sul server','Model downloaded on server'],['Download modello in corso…','Downloading model…'],['Il fallback DSP non richiede modelli','The DSP fallback does not require a model'],
['Aggiornamento disponibile','Update available'],['Aggiornamento live FX traccia fallito','Live track FX update failed'],['Aggiornamento live del master renderizzato fallito','Rendered master live update failed'],['Aggiornamento live master fallito','Live master update failed'],['Annullamento richiesto…','Cancellation requested…'],['Anteprima in riproduzione…','Preview playing…'],['Anteprima interrotta','Preview stopped'],['Anteprima renderizzata non disponibile','Rendered preview unavailable'],['Apertura progetto fallita','Project open failed'],['Apertura progetto recente fallita','Recent project open failed'],['Applicare il processing in-place alla selezione?','Apply processing in-place to the selection?'],['Apri la release GitHub per scegliere il pacchetto.','Open the GitHub release to choose the package.'],['Attendi il completamento della separazione prima di chiudere il progetto.','Wait for separation to finish before closing the project.'],['Attendi il completamento della separazione prima di creare un altro progetto.','Wait for separation to finish before creating another project.'],['Audio del progetto','Project audio'],['Autori e interpreti inseriti nelle informazioni del progetto','Authors and performers added to project information'],['Autosave fallito','Autosave failed'],['Avvio aggiornamento fallito','Update launch failed'],['Avvio non riuscito','Start failed'],['Bridge nativo non ancora disponibile. Riprova tra un istante.','Native bridge is not ready yet. Try again in a moment.'],['Bridge nativo non disponibile. Riprova tra un istante.','Native bridge unavailable. Try again in a moment.'],['Bridge nativo non disponibile','Native bridge unavailable'],['Campioni copiati','Samples copied'],['Cerca clip per nome…','Search clips by name…'],['Clipboard timeline vuota','Timeline clipboard is empty'],['Clipboard vuota o non accessibile','Clipboard is empty or unavailable'],['Colore sezione (#RRGGBB)','Section color (#RRGGBB)'],['Colore traccia','Track color'],['Condivisione progetto','Project sharing'],['Controllo aggiornamenti fallito','Update check failed'],['Controllo aggiornamenti non riuscito','Update check unsuccessful'],['Crea una traccia click per tutta la durata corrente del progetto','Create a click track for the current project duration'],['Dati repertorio salvati','Catalog data saved'],['Demucs non è disponibile in questo runtime','Demucs is unavailable in this runtime'],['Dimensione massima import/upload (MB)','Maximum import/upload size (MB)'],['Dividi la riga dopo questa parola','Split the line after this word'],['Download aggiornamento in corso…','Downloading update…'],['Download del file','File download'],['Download modello in corso…','Downloading model…'],['Editor Lyrics + Chords salvato: override applicati anche agli eventi MTA','Lyrics + Chords editor saved: overrides also applied to MTA events'],['Elimina intervallo selezionato','Delete selected range'],['Elimina tracce','Delete tracks'],['Errore di rete durante upload','Network error during upload'],['Escludi chord selezionato','Exclude selected chord'],['Espandi in finestra dedicata','Expand in dedicated window'],['Estrazione annullata','Extraction cancelled'],['File caricato','File uploaded'],['File del progetto','Project files'],['File già presente: nessuna copia aggiunta','File already present: no copy added'],['Filesystem mobile non disponibile','Mobile filesystem unavailable'],['Generazione anteprima PDF reale','Generating actual PDF preview'],['Gestisci insert Master','Manage Master inserts'],['Gestisci insert','Manage inserts'],['Il browser chiederà dove salvare il file secondo le impostazioni di download del browser.','The browser will ask where to save the file according to its download settings.'],['Il motore selezionato non richiede un modello','The selected engine does not require a model'],['Il nome della clip non può essere vuoto','Clip name cannot be empty'],['Il nome non può essere vuoto','Name cannot be empty'],['Il progetto non contiene chords attivi','The project contains no active chords'],['Il progetto non contiene lyrics','The project contains no lyrics'],['Il titolo del progetto non può essere vuoto','Project title cannot be empty'],['Import MTA fallito','MTA import failed'],['Import progetto fallito','Project import failed'],['Importa almeno una traccia audio per definire la durata del progetto','Import at least one audio track to define the project duration'],['Importa brano e separa strumenti','Import song and separate instruments'],['Importa solo audio da un singolo video YouTube','Import audio only from a single YouTube video'],['Impossibile aggiungere la clip','Unable to add clip'],['Impossibile aprire il progetto','Unable to open project'],['Impossibile leggere le impostazioni native','Unable to read native settings'],['Impossibile rinominare la clip','Unable to rename clip'],['Impossibile salvare le note','Unable to save notes'],['Impostazione offset fallita','Offset setting failed'],['Inizio sezione strumentale (secondi)','Instrumental section start (seconds)'],['Inserisci il nome del nuovo progetto','Enter the new project name'],['Inserisci un URL YouTube','Enter a YouTube URL'],['Inserisci un nome file','Enter a file name'],['Inserisci un nome per il progetto','Enter a project name'],['Inserisci un valore intero tra 1 e 10240 MB','Enter an integer value between 1 and 10240 MB'],['Intervallo eliminato con ripple sulle tracce selezionate','Range deleted with ripple on selected tracks'],['Intervallo eliminato dalle tracce selezionate','Range deleted from selected tracks'],['Segmento spostato sulla timeline','Segment moved on timeline'],['Segmenti della traccia spostati sulla timeline','Track segments moved on timeline'],['Segmenti delle tracce selezionate spostati sulla timeline','Selected-track segments moved on timeline'],['La scelta del percorso è disponibile nell’app desktop nativa','Path selection is available in the native desktop app'],['La selezione non contiene audio nelle tracce selezionate','The selection contains no audio on the selected tracks'],['La separazione è in corso: la barra di progresso rimane visibile fino al completamento.','Separation is in progress: the progress bar stays visible until completion.'],['La separazione è in corso: resta nel progetto corrente fino al completamento.','Separation is in progress: stay in the current project until completion.'],['La separazione è in corso: usa Annulla separazione se vuoi interromperla.','Separation is in progress: use Cancel separation to stop it.'],['Le clip audio importate appariranno qui e resteranno riutilizzabili nel progetto.','Imported audio clips appear here and remain reusable in the project.'],['L’estrazione automatica delle sezioni può richiedere molto tempo a seconda della durata del brano e dell’hardware. Continuare?','Automatic section extraction may take a long time depending on song duration and hardware. Continue?'],['Marker / sezioni','Markers / sections'],['Metadata progetto salvati','Project metadata saved'],['Metadata salvati; ricalcolo BPM non riuscito','Metadata saved; BPM recalculation failed'],['Modello locale non disponibile: uso il server.','Local model unavailable: using server.'],['Modello pronto','Model ready'],['Modello scaricato localmente','Model downloaded locally'],['Modello scaricato sul server','Model downloaded on server'],['Mostra/nascondi browser clip','Show/hide clip browser'],['Mute attivato su tutte le tracce','Mute enabled on all tracks'],['Mute rimosso da tutte le tracce','Mute removed from all tracks'],['Nascondi Lyrics/Chords/Markers','Hide Lyrics/Chords/Markers'],['Nessun clip attraversa il punto di split nelle tracce selezionate','No clip crosses the split point on the selected tracks'],['Nessun plugin configurato','No plugin configured'],['Nessun progetto attivo sul server.','No active project on the server.'],['Nessuna operazione da annullare','Nothing to undo'],['Nessuna operazione da ripristinare','Nothing to redo'],['Nome sezione / marker','Section / marker name'],['Nome sezione','Section name'],['Nome traccia','Track name'],['Non ancora associato a un file','Not yet associated with a file'],['Non ci sono parole lyrics disponibili','No lyric words are available'],['Non puoi eliminare il progetto mentre è in corso la separazione.','You cannot delete the project while separation is in progress.'],['Note della clip salvate','Clip notes saved'],['Note sulla clip…','Clip notes…'],['Nuova lyric (usa "." per una sezione strumentale senza testo)','New lyric (use "." for an instrumental section without text)'],['Nuovo nome della clip','New clip name'],['Offset traccia azzerato','Track offset reset'],['Operazione fallita','Operation failed'],['Ordine tracce aggiornato','Track order updated'],['Override Lyrics/Chords/Markers salvati e applicati agli eventi MTA','Lyrics/Chords/Markers overrides saved and applied to MTA events'],['Parte di traccia rimossa','Track segment removed'],['Percorso non disponibile','Path unavailable'],['Preparazione del progetto e verifica del modello…','Preparing project and checking model…'],['Preview aggiornata','Preview updated'],['Preview clip non disponibile','Clip preview unavailable'],['Prima traccia: stima automatica BPM in corso.','First track: automatic BPM estimation in progress.'],['Processing applicato','Processing applied'],['Progetto aperto dal filesystem','Project opened from filesystem'],['Progetto chiuso','Project closed'],['Progetto completo importato','Complete project imported'],['Progetto condiviso','Project shared'],['Progetto e relativi file eliminati dal workspace','Project and related files deleted from workspace'],['Progetto recente aperto','Recent project opened'],['Progetto recente non disponibile','Recent project unavailable'],['Progetto salvato manualmente','Project saved manually'],['Questo motore non richiede un modello','This engine does not require a model'],['Reincludi chord selezionato','Re-include selected chord'],['Ricalcolo waveform dopo modifica insert…','Recalculating waveform after insert change…'],['Ricalcolo waveform fallito','Waveform recalculation failed'],['Ridimensiona Tracks','Resize Tracks'],['Rimuovere la selezione?','Remove the selection?'],['Rimuovi insert','Remove insert'],['Ripple attivo sulle tracce selezionate','Ripple enabled on selected tracks'],['Salva PDF Lyrics + Chords','Save Lyrics + Chords PDF'],['Salva PDF Lyrics','Save Lyrics PDF'],['Salvataggio fallito','Save failed'],['Salvataggio impostazioni fallito','Settings save failed'],['Salvataggio nativo fallito','Native save failed'],['Scelta destinazione progetto fallita','Project destination selection failed'],['Seleziona almeno un file','Select at least one file'],['Seleziona almeno una società','Select at least one society'],['Seleziona almeno una traccia','Select at least one track'],['Seleziona modello AI e numero di stem prima di procedere','Select an AI model and stem count before continuing'],['Seleziona prima un intervallo nella timeline','Select a range on the timeline first'],['Seleziona un file MP3','Select an MP3 file'],['Seleziona un insert','Select an insert'],['Seleziona una traccia da analizzare','Select a track to analyze'],['Seleziona una traccia per visualizzare i plugin','Select a track to view plugins'],['Selezione copiata','Selection copied'],['Selezione incollata','Selection pasted'],['Selezione tagliata con ripple','Selection cut with ripple'],['Selezione tagliata','Selection cut'],['Separazione annullata','Separation cancelled'],['Separazione completata e progetto salvato','Separation completed and project saved'],['Separazione fallita','Separation failed'],['Separazione locale','Local separation'],['Separazione strumenti','Instrument separation'],['Sincronizzazione metronomo fallita','Metronome synchronization failed'],['Solo attivato su tutte le tracce','Solo enabled on all tracks'],['Solo rimosso da tutte le tracce','Solo removed from all tracks'],['Sostituzione traccia','Replace track'],['Sottotitolo / artista / tonalità','Subtitle / artist / key'],['Stile PDF salvato nel progetto','PDF style saved in project'],['Tagliare la selezione?','Cut the selection?'],['Tempo aggiornato; ricalcolo BPM non riuscito','Time signature updated; BPM recalculation failed'],['Tempo chord (secondi)','Chord time (seconds)'],['Tempo iniziale (secondi)','Start time (seconds)'],['Tempo iniziale in secondi','Start time in seconds'],['Tempo iniziale non valido','Invalid start time'],['Tempo marker (secondi)','Marker time (seconds)'],['Tempo marker in secondi','Marker time in seconds'],['Testo lyrics','Lyric text'],['Titolo originale / opera','Original title / work'],['Torna alla dimensione standard','Return to standard size'],['Tracce eliminate','Tracks deleted'],['Traccia aggiornata','Track updated'],['Traccia eliminata','Track deleted'],['Traccia non trovata','Track not found'],['Traccia sostituita','Track replaced'],['Trascina per modificare l\'altezza della traccia','Drag to change track height'],['Trascina per ridimensionare il mixer','Drag to resize mixer'],['Upload della traccia','Track upload'],['Usa il titolo YouTube','Use YouTube title'],['Verifica / riscarica','Verify / redownload'],['Waveform fallita','Waveform failed'],['Waveform non disponibile','Waveform unavailable'],['Workspace interno · file progetto non ancora associato','Internal workspace · project file not yet associated'],['Workspace interno · locazione esterna non disponibile','Internal workspace · external location unavailable'],['Sample rate progetto','Project sample rate'],['Impostazione fissa dopo l’aggiunta della prima traccia.','Fixed after the first track is added.'],['Modificabile solo quando il progetto non contiene tracce attive o conservate.','Editable only when the project has no active tracks.'],['MP3 + CDG','MP3 + CDG'],['Lyrics richieste','Lyrics required']
];
for(const [it,en] of UI_IT_EN_PHRASES){if(!UI_IT_EN.has(it))UI_IT_EN.set(it,en);if(!UI_EN_IT.has(en))UI_EN_IT.set(en,it)}
// Late-created contextual menus and dialog headings must share the active locale.
const UI_LATE_TRANSLATIONS=[
['Estrai lyrics','Extract lyrics'],['Estrai chords','Extract chords'],['Estrai marker','Extract markers'],
['Estrai testo','Extract lyrics'],['Estrai accordi','Extract chords'],['Separa','Separate'],
['Rinomina','Rename'],['Modifica metadata progetto','Edit project metadata'],
['Sincronizza metronomo','Synchronize metronome'],['Ritardo / anticipo traccia…','Track delay / advance…'],
['Elaborazione','Processing'],['Auto · locale se possibile','Auto · local if available'],
['Locale · Core ML','Local · Core ML'],['Server cloud','Cloud server'],
['Separazione locale','Local separation'],['Preparazione modello locale…','Preparing local model…'],
['Annulla separazione','Cancel separation'],['Modello','Model'],['Scarica modello','Download model'],
['Motore','Engine'],['Stato','Status'],['Azioni','Actions'],['Installato','Installed'],
['Verifica / riscarica','Verify / download again'],['Elimina','Delete'],
['Scarica','Download'],['Nella web app i modelli sono conservati sul server; nelle applicazioni native sono conservati localmente.','In the web app models are stored on the server; in native applications they are stored locally.'],
['Con le opzioni previous/next attive, la vista sopra la timeline scorre mostrando l\'evento precedente e successivo attenuati e quello corrente evidenziato.','With previous/next enabled, the view above the timeline scrolls, dimming neighboring events and highlighting the current one.'],
['Separa più cantanti','Separate multiple singers'],['Cantante','Singer'],['Cantanti','Singers'],
['Voce principale','Lead vocals'],['Percussioni','Percussions'],['Batteria','Drums'],
['Cerca dati brano online','Search song information online'],['Successivi','Next'],['Precedenti','Previous'],
['Usa','Use'],['Dettagli','Details'],['Titolo','Title'],['Risultati','Results'],
['Chiudi menu','Close menu'],['Informazioni','About'],['Esci','Exit'],
['Aggiorna metronomo','Update metronome'],['Aggiungi marker','Add marker'],
['Aggiungi chord','Add chord'],['Disabilita','Disable'],['Riabilita','Enable'],
['Nuovo progetto','New project'],['Apri progetto','Open project'],['Salva con nome','Save as'],
['Impostazioni','Settings'],['Tracce','Tracks'],['Accordi','Chords'],['Testo','Lyrics']
];
for(const [it,en] of UI_LATE_TRANSLATIONS){UI_IT_EN.set(it,en);if(!UI_EN_IT.has(en))UI_EN_IT.set(en,it)}


function tr(en,it){if(uiLanguage==='it')return it;if(uiLanguage==='en')return en;return en}
function trDynamic(value){if(window.MtaLocale)return window.MtaLocale.translate(value);const raw=String(value??'');if(!uiLanguage)return raw;const lead=(raw.match(/^\s*/)||[''])[0],trail=(raw.match(/\s*$/)||[''])[0],core=raw.trim();if(!core)return raw;const map=uiLanguage==='it'?UI_EN_IT:UI_IT_EN;if(map.has(core))return lead+map.get(core)+trail;
  const prefixes=uiLanguage==='en'?[['Sorgente:','Source:'],['Impossibile aprire il progetto:','Cannot open project:']]:[['Source:','Sorgente:'],['Cannot open project:','Impossibile aprire il progetto:']];
  for(const [a,b] of prefixes)if(core.startsWith(a+' '))return lead+b+core.slice(a.length)+trail;
  const patterns=uiLanguage==='it'?[[/^(\d+) selected$/,'$1 selezionate'],[/^Settings saved$/,'Impostazioni salvate'],[/^Project saved$/,'Progetto salvato'],[/^No project open$/,'Nessun progetto aperto'],[/^Open a project first$/,'Apri prima un progetto']]:[[/^(\d+) selezionat[ae]$/,'$1 selected'],[/^Impostazioni salvate$/,'Settings saved'],[/^Progetto salvato(?: manualmente)?$/,'Project saved'],[/^Nessun progetto aperto$/,'No project open'],[/^Apri prima un progetto$/,'Open a project first']];
  for(const [re,repl] of patterns)if(re.test(core))return lead+core.replace(re,repl)+trail;return raw}
function applyInterfaceLanguage(root=document){if(window.MtaLocale&&window.MtaLocale.language!==uiLanguage)window.MtaLocale.setChoice(uiLanguage);if(!uiLanguage||!root)return;if(window.MtaLocale){window.MtaLocale.localize(root);ensureControlTooltips(root);return}document.documentElement.lang=uiLanguage;const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);for(const n of nodes){if(n.parentElement?.closest('script,style,textarea,input,pre,code,[translate="no"],[data-i18n-preserve],[data-track-name],.channel-name,.track-name,.meta-value,.lyric-word'))continue;const x=trDynamic(n.nodeValue);if(x!==n.nodeValue)n.nodeValue=x}root.querySelectorAll?.('[title],[aria-label],[placeholder]').forEach(el=>{for(const a of ['title','aria-label','placeholder']){if(el.hasAttribute(a)){const original=el.getAttribute(a),translated=trDynamic(original);if(translated!==original)el.setAttribute(a,translated)}}});ensureControlTooltips(root)}
// Localize only the inserted nodes. A document-wide translation on every
// mutation makes settings and tool dialogs stall in large multitrack projects.
let localizationObserver=null,localizationScheduled=false,localizationPending=new Set();
function ensureLiveLocalization(){
  // The shared runtime already observes every page; avoid a second translator.
  if(window.MtaLocale)return;
  if(localizationObserver||typeof MutationObserver==='undefined'||!document.body)return;
  localizationObserver=new MutationObserver(changes=>{
    if(!uiLanguage)return;
    for(const change of changes){
      if(change.type==='childList'){
        change.addedNodes.forEach(node=>{
          if(node.nodeType===Node.ELEMENT_NODE||node.nodeType===Node.TEXT_NODE)localizationPending.add(node);
        });
      }else if(change.type==='characterData')localizationPending.add(change.target);
      else if(change.type==='attributes'&&change.target?.nodeType===Node.ELEMENT_NODE){
        const element=change.target,attribute=change.attributeName;
        if(attribute&&element.hasAttribute(attribute)){
          const original=element.getAttribute(attribute),translated=trDynamic(original);
          if(translated!==original)element.setAttribute(attribute,translated);
        }
      }
    }
    if(localizationScheduled||!localizationPending.size)return;
    localizationScheduled=true;
    queueMicrotask(()=>{
      localizationScheduled=false;
      const pending=[...localizationPending];localizationPending.clear();
      for(const node of pending){
        if(!node.isConnected)continue;
        if(node.nodeType===Node.TEXT_NODE){
          if(node.parentElement?.closest('script,style,textarea,input,pre,code,[translate="no"],[data-i18n-preserve],[data-track-name],.channel-name,.track-name,.meta-value,.lyric-word'))continue;
          const translated=trDynamic(node.nodeValue);
          if(translated!==node.nodeValue)node.nodeValue=translated;
        }else if(node.nodeType===Node.ELEMENT_NODE){
          // A subtree added in a single update is translated once; tiny
          // attribute changes do not cause whole-page traversals.
          applyInterfaceLanguage(node);
        }
      }
    });
  });
  localizationObserver.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder']});
}
const _nativeConfirm=window.confirm.bind(window),_nativeAlert=window.alert.bind(window);window.confirm=(m)=>_nativeConfirm(trDynamic(m));window.alert=(m)=>_nativeAlert(trDynamic(m));

function mobilePlatform(){
  try{return window.MtaMobile?.getPlatform?.()||''}catch(e){return ''}
}
function isMobileClient(){return ['android','ios'].includes(mobilePlatform())}
function supportsLocalIosStems(){return mobilePlatform()==='ios'&&!!window.MtaMobile?.startLocalStemSeparation}
function nativeApi(){return window.pywebview?.api||null}
function isNativeDesktop(){return !!nativeApi()||!!currentUser?.native_single_user}
function forceNativeViewportTop(){if(!currentUser?.native_single_user&&!document.body.classList.contains('native-single-user'))return;requestAnimationFrame(()=>{window.scrollTo(0,0);document.documentElement.scrollTop=0;document.body.scrollTop=0})}
function installNativeViewportGuard(){if(!currentUser?.native_single_user)return;document.body.classList.add('native-single-user');const guard=()=>{if(window.scrollY||document.documentElement.scrollTop||document.body.scrollTop)forceNativeViewportTop()};window.addEventListener('scroll',guard,{passive:true});window.addEventListener('focus',forceNativeViewportTop);document.addEventListener('focusin',()=>setTimeout(forceNativeViewportTop,0));forceNativeViewportTop()}
let nativeBridgeReadyPromise=null;
function waitForPywebviewReadyEvent(timeoutMs){
  if(nativeApi())return Promise.resolve(nativeApi());
  if(!nativeBridgeReadyPromise){
    nativeBridgeReadyPromise=new Promise(resolve=>{
      let settled=false;
      const finish=()=>{if(settled)return;settled=true;resolve(nativeApi())};
      window.addEventListener('pywebviewready',finish,{once:true});
      setTimeout(finish,timeoutMs);
    }).finally(()=>{nativeBridgeReadyPromise=null});
  }
  return nativeBridgeReadyPromise;
}
async function waitForNativeApi(timeoutMs=15000){
  if(nativeApi())return nativeApi();
  if(!currentUser?.native_single_user)return null;
  const deadline=Date.now()+timeoutMs;
  // pywebview on macOS/ARM can finish injecting js_api after the HTTP UI is
  // already interactive. Listen for its readiness event and also poll because
  // some WebKit versions can dispatch the event before this bundle attaches.
  while(Date.now()<deadline){
    const bridge=nativeApi();
    if(bridge)return bridge;
    await Promise.race([
      waitForPywebviewReadyEvent(Math.min(1000,Math.max(1,deadline-Date.now()))),
      new Promise(resolve=>setTimeout(resolve,100)),
    ]);
  }
  return nativeApi();
}

function setMobileBusy(value){try{window.MtaMobile?.setBusy?.(!!value)}catch(e){}}
function mobileSaveRemoteFile(url,filename,mime='application/octet-stream',share=false){
  if(!isMobileClient())return false;
  try{
    if(share&&window.MtaMobile?.shareRemoteFile)window.MtaMobile.shareRemoteFile(url,filename,mime);
    else window.MtaMobile?.saveRemoteFile?.(url,filename,mime);
    return true;
  }catch(e){toast('Filesystem mobile non disponibile: '+e.message);return false}
}

async function fetchReadWithBusyRetry(url,opt={}){
  const method=(opt.method||'GET').toUpperCase(),safe=method==='GET'||method==='HEAD';
  for(let attempt=0;;attempt++){
    const response=await fetch(url,opt);
    if(!safe||response.status!==503||attempt>=3)return response;
    let data;try{data=await response.clone().json()}catch(_){return response}
    if(data.code!=='database_busy'||data.retryable!==true)return response;
    const seconds=Number(response.headers.get('retry-after'));
    const delay=Number.isFinite(seconds)&&seconds>0?Math.min(5000,seconds*1000):1000;
    try{await response.body?.cancel()}catch(_){}
    await new Promise(resolve=>setTimeout(resolve,delay));
  }
}
async function apiFailure(response,method='GET'){
  let message=await response.text(),data=null;
  try{data=JSON.parse(message);if(typeof data.detail==='string')message=data.detail}catch(_){}
  const error=new Error(message);error.status=response.status;error.code=data?.code;
  error.retryableRead=response.status===503&&data?.code==='database_busy'&&data?.retryable===true&&['GET','HEAD'].includes(method);
  return error;
}
async function api(url,opt={}){const origin=document.querySelector('#utilityBody')?.firstElementChild;opt.headers=opt.headers||{};if((opt.method||'GET').toUpperCase()!=='GET')opt.headers['X-MTA-Request']='1';const r=await fetchReadWithBusyRetry(url,opt);if(!r.ok)throw await apiFailure(r,(opt.method||'GET').toUpperCase());const ct=r.headers.get('content-type')||'';if(!ct.includes('json'))return r;const data=await r.json();if((opt.method||'GET').toUpperCase()==='PUT')window.MtaEditorLayout?.audioPublished(data);if((opt.method||'GET').toUpperCase()==='PUT'&&current?.id===data?.id&&url==='/api/projects/'+data.id)persistedProjectSnapshot=JSON.parse(JSON.stringify(data));const accepted=data?.job_id?data:data?.job?.id?{...data.job,job_id:data.job.id}:data?.id&&data.project_id&&data.status?{...data,job_id:data.id}:null;if((opt.method||'GET').toUpperCase()==='POST'&&accepted){const origins=window.mtaAiJobOrigins||=new Map();if(!origins.has(accepted.job_id))origins.set(accepted.job_id,origin);window.dispatchEvent(new CustomEvent('mta:ai-job-accepted',{detail:{...accepted,origin}}));}return data}
function esc(s){return String(s??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function toast(s){const t=$('#toast');t.textContent=trDynamic(s);t.style.display='block';clearTimeout(t._timer);t._timer=setTimeout(()=>t.style.display='none',4200)}
function setRenderPlaybackPreparing(active){const b=$('#playMaster'),t=$('#toast');if(active){if(b){b.dataset.prepareText=b.textContent||'▶';b.textContent='…';b.title='Preparazione render in corso';b.classList.add('preparing')}if(t){clearTimeout(t._timer);t.textContent='Preparazione del render in corso, attendere…';t.style.display='block'}}else{if(b){if(b.classList.contains('preparing'))b.textContent='▶';b.classList.remove('preparing');b.title='Play / Preview';MtaPlaybackPrep.transportButton(window.playbackActuallyRunning()?'playing':playbackPaused||waPlaybackPaused?'paused':'stopped')}if(t&&t.textContent==='Preparazione del render in corso, attendere…')t.style.display='none'}}
function fmtTime(sec,ms=false){sec=Math.max(0,sec);const m=Math.floor(sec/60),s=sec-m*60;return ms?`${String(m).padStart(2,'0')}:${String(Math.floor(s)).padStart(2,'0')}.${String(Math.floor((s%1)*1000)).padStart(3,'0')}`:`${m}:${String(Math.floor(s)).padStart(2,'0')}`}
function trackDelayMs(t){return Number(t?.delay_ms||0)||0}
function effectiveClipStartMs(t,c){return Number(c?.timeline_start_ms||0)+trackDelayMs(t)}
function projectEnd(){return Math.max(10000,current?MtaTimelineRules.duration(current):0)}
function widthPx(){return Math.max(980,projectEnd()/1000*pxPerSec+180)}
function trackById(id){return current?.tracks?.find(t=>t.id===id)}
function selectedTrack(){return trackById(selectedTrackId)||current?.tracks?.[0]||null}
function ensureTrackSelection(){
  if(!current){selectedTrackIdSet.clear();return}
  const known=new Set((current.tracks||[]).map(t=>t.id));
  selectedTrackIdSet=new Set([...selectedTrackIdSet].filter(id=>known.has(id)));
  if(selectedTrackId&&!known.has(selectedTrackId))selectedTrackId=null;
  if(!timelineSelectionOnly&&!selectedTrackIdSet.size&&current.tracks?.length){const id=selectedTrackId||current.tracks[0].id;selectedTrackId=id;selectedTrackIdSet.add(id)}
  if(selectedTrackId&&!selectedTrackIdSet.has(selectedTrackId))selectedTrackId=[...selectedTrackIdSet][0]||null;
}
function selectedTrackIds(){ensureTrackSelection();return (current?.tracks||[]).filter(t=>selectedTrackIdSet.has(t.id)).map(t=>t.id)}
function selectAllTracks(){
  if(!current?.tracks?.length)return;
  timelineSelectionOnly=false;
  selectedTrackIdSet=new Set(current.tracks.map(t=>t.id));
  if(!selectedTrackIdSet.has(selectedTrackId))selectedTrackId=current.tracks[0].id;
  $$('.track-head').forEach(el=>{const id=el.id.replace(/^head-/,'');el.classList.toggle('selected',selectedTrackIdSet.has(id));el.classList.toggle('primary-selected',id===selectedTrackId)});
  $$('.lane').forEach(el=>el.classList.toggle('edit-selected',selectedTrackIdSet.has(el.dataset.track)));
  updateSel();
}
function selectAllTimelineSegments(){
  if(!current?.tracks?.length)return;
  selectedTimelineSegments=new Set(current.tracks.flatMap(t=>(t.clips||[]).map(c=>MtaTimelineRules.key(t,c))));
  timelineSelectionOnly=true;selectedTrackIdSet.clear();selectedTrackId=null;
  $$('.track-head').forEach(el=>el.classList.remove('selected','primary-selected'));
  $$('.lane').forEach(el=>el.classList.remove('edit-selected'));
  updateSel();paintSegmentSelection();$('#timelinePane')?.focus({preventScroll:true});
}
function trackHeightPx(t){return Math.max(78,Math.min(420,Math.round(Number(t?.height_px)||78)))}
function linesToText(a,b){return(a||[]).map(x=>`${(x.time_ms/1000).toFixed(3)}\t${x[b]}`).join('\n')}
function textToLines(v,key){return v.split(/\n/).map(x=>x.trim()).filter(Boolean).map(line=>{const [t,...rest]=line.split(/\t|\s{2,}/);return{time_ms:Math.max(0,Math.round(parseFloat(t)*1000)||0),[key]:rest.join(' ').trim()}})}

async function init(){restoreSidebarPanels();if(isMobileClient())document.body.classList.add('mobile-client');try{currentUser=await api('/api/session');const a=$('#adminNav');if(a)a.hidden=!!currentUser.native_single_user||currentUser.role!=='admin';const sb=$('#nativeSettingsButton');if(sb)sb.hidden=false;const recentBtn=$('#openRecentProjectBtn'),localBtn=$('#openLocalProjectBtn'),manualSave=$('#saveProjectManualNav'),localSave=$('#saveProjectLocalNav');if(currentUser.native_single_user){document.body.classList.add('native-single-user');if(recentBtn)recentBtn.hidden=false;if(localBtn)localBtn.hidden=true;if(manualSave)manualSave.hidden=false;if(localSave)localSave.hidden=true}else{if(recentBtn)recentBtn.hidden=false;if(localBtn)localBtn.hidden=false;if(manualSave)manualSave.hidden=true;if(localSave)localSave.hidden=false}}catch(e){}if(currentUser?.native_single_user){installNativeViewportGuard();aiAceRefresh();}if(currentUser&&!currentUser.native_single_user)autosaveEnabled=MtaPreferences.getItem('mtaWebAutosaveEnabled')!=='false';let nativeBridge=null;if(currentUser?.native_single_user){nativeBridge=await waitForNativeApi();if(nativeBridge?.get_native_settings){try{const cfg=await nativeBridge.get_native_settings();nativeAudioEngineIdentity=cfg.audio_engine?.requested==='cpp'?'cpp':'current';if(nativeAudioEngineIdentity==='cpp'&&!cfg.audio_engine?.cpp_available)toast(tr('C++ runtime unavailable. Select the current engine in Settings.','Runtime C++ non disponibile. Seleziona il motore corrente nelle impostazioni.'));autosaveEnabled=cfg.autosave_enabled!==false;nativeRecentProjects=Array.isArray(cfg.recent_projects)?cfg.recent_projects.map(String).filter(Boolean):[];const pref=['it','en'].includes(cfg.language)?cfg.language:'auto';uiLanguage=pref==='auto'?(String(navigator.language||'en').toLowerCase().startsWith('it')?'it':'en'):pref;applyInterfaceLanguage();ensureLiveLocalization()}catch(e){}}if(window.mtaNativeZoom)void window.mtaNativeZoom.init(nativeBridge,{language:()=>uiLanguage,notify:toast});setTimeout(()=>checkNativeAppUpdate(false),1200)}try{pluginInfo=await api('/api/plugins')}catch(e){}if(nativeBridge?.consume_startup_project){try{const startup=await nativeBridge.consume_startup_project();if(startup?.project?.id){rememberRecentProject(startup.project.id);await openP(startup.project.id);return}if(startup&&!startup.ok&&startup.error)toast('Impossibile aprire il progetto: '+startup.error)}catch(e){toast('Impossibile aprire il progetto: '+e.message)}}await refresh();const requestedAiProject=new URLSearchParams(location.search).get('ai_project');if(requestedAiProject)await openP(requestedAiProject);else await restoreActiveWebProject()}

// Per-user sidebar state, outside the project. DB persistence is lazy.
const SIDEBAR_PREF_KEY='mta.sidebar.collapsed.v1';
function restoreSidebarPanels(){
  let state={};try{state=JSON.parse(MtaPreferences.getItem(SIDEBAR_PREF_KEY)||'{}')||{}}catch(e){}
  for(const [name,panelId,chevronId] of [['project','projectToolsPanel','projectToolsChevron'],['editing','editingToolsPanel','editingToolsChevron'],['view','viewToolsPanel','viewToolsChevron'],['midi','midiToolsPanel','midiToolsChevron']]){
    const panel=$('#'+panelId);if(!panel)continue;
    const collapsed=typeof state[name]==='boolean'?state[name]:true;
    panel.classList.toggle('collapsed',collapsed);
    const chevron=$('#'+chevronId);if(chevron)chevron.textContent=collapsed?'▸':'▾';
    panel.querySelector('.sidebar-tools-toggle')?.setAttribute('aria-expanded',String(!collapsed));
  }
}
function toggleSidebarPanel(name,panelId,chevronId){
  const panel=$('#'+panelId);if(!panel)return;
  const collapsed=panel.classList.toggle('collapsed');
  const chevron=$('#'+chevronId);if(chevron)chevron.textContent=collapsed?'▸':'▾';
  panel.querySelector('.sidebar-tools-toggle')?.setAttribute('aria-expanded',String(!collapsed));
  try{const state=JSON.parse(MtaPreferences.getItem(SIDEBAR_PREF_KEY)||'{}')||{};state[name]=collapsed;MtaPreferences.setItem(SIDEBAR_PREF_KEY,JSON.stringify(state))}catch(e){}
}
function toggleMidiToolsPanel(){toggleSidebarPanel('midi','midiToolsPanel','midiToolsChevron')}
function toggleViewToolsPanel(){toggleSidebarPanel('view','viewToolsPanel','viewToolsChevron')}
function toggleEditingToolsPanel(){toggleSidebarPanel('editing','editingToolsPanel','editingToolsChevron')}
function toggleProjectToolsPanel(){toggleSidebarPanel('project','projectToolsPanel','projectToolsChevron')}

function toggleMobileSidebar(){
  const sidebar=$('.sidebar');if(!sidebar)return;
  const expanded=sidebar.classList.toggle('mobile-expanded');
  document.body.classList.toggle('mobile-nav-expanded',expanded);
  const button=$('#mobileSidebarToggle');
  if(button){button.setAttribute('aria-expanded',String(expanded));button.querySelector('.mobile-menu-label').textContent=expanded?'Chiudi menu':'Menu'}
}
function releaseProjectPreviewCache(projectId){
  if(!projectId)return;
  fetch(`/api/projects/${projectId}/preview-cache`,{method:'DELETE',credentials:'same-origin',keepalive:true}).catch(()=>{});
}

// Reconcile only server AI additions; conflicting annotation edits remain unsaved.
function mergeAiProjectResults(local,remote,base){
  const merged=JSON.parse(JSON.stringify(local));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  for(const key of ['tracks','clip_library']){
    const ids=new Set((merged[key]||[]).map(item=>item.id));
    const known=new Set((base?.[key]||[]).map(item=>item.id));
    for(const item of remote[key]||[])if(!ids.has(item.id)&&!known.has(item.id)){(merged[key]||=[]).push(item);ids.add(item.id);}
  }
  for(const key of ['lyrics','chords','markers','lyrics_engine','lyrics_model','chords_engine','chords_model']){
    if(same(local[key],remote[key]))continue;
    if(base&&same(local[key],base[key]))merged[key]=remote[key];
    else if(!base||!same(remote[key],base[key]))throw Error(tr('AI results conflict with unsaved annotations. Save a project copy before reconciling.','I risultati AI sono in conflitto con annotazioni non salvate. Salva una copia prima di riconciliare.'));
  }
  merged.recovered_ai_imports=[...new Set([...(local.recovered_ai_imports||[]),...(remote.recovered_ai_imports||[])])];
  merged.ai_publication_token=remote.ai_publication_token;
  return merged;
}
let aiReconcilePending=null;
async function reconcileAiProject(projectId){
  if(current?.id!==projectId){await syncNativeProjectFile(projectId,true);return;}
  if(aiReconcilePending){await aiReconcilePending;if(current?.id!==projectId)return;}
  const work=(async()=>{
    const remote=await api('/api/projects/'+encodeURIComponent(projectId));
    if(current?.id!==projectId)return;
    projectDirty=hasUnsavedProjectChanges();
    if(!projectDirty){current=remote;persistedProjectSnapshot=projectSnapshot();}
    else{collect();current=mergeAiProjectResults(current,remote,persistedProjectSnapshot);persistedProjectSnapshot=JSON.parse(JSON.stringify(remote));}
    projectMutationSerial++;
    render();
    await syncNativeProjectFile(projectId,true);
  })();
  aiReconcilePending=work;
  try{await work;}finally{if(aiReconcilePending===work)aiReconcilePending=null;}
}
function askProjectSave(){
  return new Promise(resolve=>{
    const overlay=document.createElement('div');overlay.className='mta-project-leave';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
    const card=document.createElement('div');const title=document.createElement('h3');title.textContent=tr('Unsaved project changes','Modifiche del progetto non salvate');card.append(title);
    const text=document.createElement('p');text.textContent=tr('Save your changes before closing this project?','Vuoi salvare le modifiche prima di chiudere questo progetto?');card.append(text);
    for(const [value,en,it] of [['save','Save','Salva'],['discard','Discard changes','Scarta modifiche'],['cancel','Cancel','Annulla']]){
      const button=document.createElement('button');button.textContent=tr(en,it);button.onclick=()=>{overlay.remove();resolve(value)};card.append(button);
    }
    overlay.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();overlay.remove();resolve('cancel')}};
    overlay.append(card);document.body.append(overlay);card.querySelector('button').focus();
  });
}
function hasUnsavedProjectChanges(){
  // Background waveform jobs refresh derived caches during playback and imports.
  // Ignore only those track fields, retaining the regular edit and draft guards.
  const comparable=project=>JSON.stringify({...project,tracks:project.tracks?.map(({waveform_peaks,waveform_revision,...track})=>track)});
  return !!current&&(projectDirty||!!(persistedProjectSnapshot?.id===current.id&&comparable(current)!==comparable(persistedProjectSnapshot))||(typeof lyricsChordsEditorHasChanges==='function'&&lyricsChordsEditorHasChanges()));
}
async function prepareProjectLeave(){
  if(projectLeavePending)return projectLeavePending;
  projectLeavePending=(async()=>{
    if(!current)return true;
    const pid=current.id;
    while(autosaveBusy)await new Promise(r=>setTimeout(r,25));
    if(!hasUnsavedProjectChanges())return true;
    projectDirty=true;
    const answer=autosaveEnabled?'save':await askProjectSave();
    if(answer==='cancel')return false;
    if(answer==='discard'){clearTimeout(autosaveTimer);autosaveTimer=null;if(typeof lyricsChordsEditorOriginalDraft!=='undefined')lyricsChordsEditorOriginalDraft=null;return current?.id===pid;}
    try{
      // Commit an open annotation editor before saving/closing the whole project.
      if(typeof lyricsChordsEditorHasChanges==='function'&&lyricsChordsEditorHasChanges()){await saveLyricsChordsEditor();if(lyricsChordsEditorHasChanges())return false;}
      // Strict save: failures keep the current project open, unlike best-effort autosave.
      await save();
      return current?.id===pid&&!projectDirty;
    }catch(_){return false;}
  })();
  try{return await projectLeavePending;}finally{projectLeavePending=null;}
}
window.mtaRequestNativeClose=async()=>{if(await prepareProjectLeave()){projectNavigationApproved=true;await window.pywebview?.api?.confirm_project_close?.();}};
async function navigateAway(url){if(await prepareProjectLeave()){projectNavigationApproved=true;location.href=url;}}
document.addEventListener('click',event=>{
  const link=event.target?.closest?.('a[href]');
  if(!link||link.target==='_blank'||link.download||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const url=new URL(link.href,location.href);
  if(url.origin!==location.origin||url.pathname.startsWith('/api/')||url.hash||!hasUnsavedProjectChanges())return;
  event.preventDefault();navigateAway(url.href);
},true);
window.addEventListener('beforeunload',event=>{
  if(!projectNavigationApproved&&hasUnsavedProjectChanges()){if(autosaveEnabled&&!autosaveBusy)save().catch(()=>{});event.preventDefault();event.returnValue='';}
});

async function closeCurrentProject(){
  if(!current)return toast('Nessun progetto aperto');
  if(activeStemJob&&activeStemProjectId===current.id)return toast('Attendi il completamento della separazione prima di chiudere il progetto.');
  if(!await prepareProjectLeave())return;
  const closingProjectId=current.id;
  forgetActiveWebProject(closingProjectId);
  stopPlayback();
  clearTimedPlaybackOverlay();
  clearTimeout(autosaveTimer);autosaveTimer=null;
  releaseProjectPreviewCache(closingProjectId);
  current=null;selectedTrackId=null;pendingExportConfig=null;playCursorMs=0;
  if($('#headerProjectName'))$('#headerProjectName').textContent='No project loaded';
  if($('#transportTime'))$('#transportTime').value='00:00.000';
  render();refresh();
  toast('Progetto chiuso');
}

window.addEventListener('pagehide',()=>{
  const pid=current?.id;if(!pid)return;
  releaseProjectPreviewCache(pid);
});

function activeWebProjectKey(){return currentUser&&!currentUser.native_single_user&&currentUser.id!=null?`mta.openProject.${currentUser.id}`:null}
function rememberActiveWebProject(){
  const key=activeWebProjectKey();if(!key||!current?.id)return;
  try{sessionStorage.setItem(key,current.id)}catch(_){}
}
function forgetActiveWebProject(id=null){
  const key=activeWebProjectKey();if(!key)return;
  try{if(id==null||sessionStorage.getItem(key)===id)sessionStorage.removeItem(key)}catch(_){}
}
async function restoreActiveWebProject(){
  const key=activeWebProjectKey();if(!key)return;
  let id;try{id=sessionStorage.getItem(key)}catch(_){return}
  if(!id)return;
  if(!/^[A-Za-z0-9_-]{1,160}$/.test(id)){forgetActiveWebProject();return}
  await openP(id);
}

function recentProjectIds(){
  if(currentUser?.native_single_user)return [...nativeRecentProjects];
  try{return JSON.parse(MtaPreferences.getItem('mtaRecentProjects')||'[]').filter(Boolean)}catch(e){return[]}
}
function persistNativeRecentProjects(){
  if(!currentUser?.native_single_user)return;
  // Bridge calls run on separate threads. Never let an old reply undo a later selection.
  const pending=nativeRecentProjects;
  nativeRecentWrite=nativeRecentWrite.then(async()=>{
    const bridge=await waitForNativeApi();
    if(pending!==nativeRecentProjects||!bridge?.set_recent_projects)return;
    const result=await bridge.set_recent_projects(nativeRecentProjects);
    if(pending===nativeRecentProjects&&Array.isArray(result?.recent_projects)){
      nativeRecentProjects=result.recent_projects.map(String).filter(Boolean).slice(0,15);
    }
  }).catch(e=>console.warn('Persist recent projects failed',e));
  return nativeRecentWrite;
}
function rememberRecentProject(id){
  if(!id)return;const ids=[String(id),...recentProjectIds().filter(x=>String(x)!==String(id))].slice(0,15);
  if(currentUser?.native_single_user){nativeRecentProjects=ids;void persistNativeRecentProjects()}
  else MtaPreferences.setItem('mtaRecentProjects',JSON.stringify(ids));
}
function forgetRecentProject(id){
  forgetActiveWebProject(id);
  const ids=recentProjectIds().filter(x=>String(x)!==String(id));
  if(currentUser?.native_single_user){nativeRecentProjects=ids;void persistNativeRecentProjects()}
  else MtaPreferences.setItem('mtaRecentProjects',JSON.stringify(ids));
}
function resetProjectUiForOpen(){clipBrowserExpanded=false;clipBrowserQuery='';clipBrowserPage=1;expandedProjectClipDetails=new Set();uiState={trackTop:0,timelineTop:0,timelineLeft:0,mixerLeft:0};mixerResizeState=null;if(currentUser?.native_single_user)forceNativeViewportTop()}
async function refresh(){
  try{serverProjects=await api('/api/projects')}catch(e){serverProjects=[]}
  return serverProjects;
}
function showProjectOpenProgress(pct,message){
  const p=Math.max(0,Math.min(100,Number(pct)||0));
  setMobileBusy(p<100);
  showUtilityModal('Apertura progetto',`<div class="stem-progress-card project-open-progress"><div class="stem-progress-head"><b>Apertura progetto</b><span>${p}%</span></div><div class="stem-progress"><div class="stem-progress-fill" style="width:${p}%"></div></div><div class="stem-progress-message">${esc(message||'')}</div></div>`);
}
function finishProjectOpenProgress(){setMobileBusy(false);if(document.querySelector('.utility-modal .project-open-progress'))$('#utilityBackdrop')?.classList.add('hidden')}
function projectPickerRows(projects,emptyMessage){
  return projects.length?`<div class="project-picker-list">${projects.map(p=>{const shared=(p.shared_with_user_ids||[]).length>0||(currentUser&&p.owner_user_id&&p.owner_user_id!==currentUser.id);return `<button class="project-picker-row" data-project-id="${esc(p.id)}" onclick="openProjectFromPicker(this.dataset.projectId)"><span><b>${shared?'⌘ ':''}${esc(p.title)}</b><small>${shared?'Shared · ':''}${esc(p.target||'DAW')}</small></span><strong>Apri ›</strong></button>`}).join('')}</div>`:`<p class="hint">${esc(emptyMessage)}</p>`;
}
async function openProjectFromPicker(id){closeUtilityModal();await openP(id)}
async function openProjectSelector(){
  if(currentUser?.native_single_user)return openProjectArchive();
  const projects=await refresh();
  showUtilityModal('Open project',`${projectPickerRows(projects,'Nessun progetto attivo sul server.')}<div class="utility-actions"><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div>`);
}
async function openRecentProjects(){
  if(!currentUser?.native_single_user){
    try{
      const available=await refresh();
      const ids=recentProjectIds();
      const recent=ids.map(id=>available.find(p=>String(p.id)===String(id))).filter(Boolean);
      showUtilityModal('Open recent',`${projectPickerRows(recent,'Nessun progetto recente ancora disponibile nel workspace.')}<div class="utility-actions"><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div>`);
    }catch(e){toast('Impossibile leggere i progetti recenti: '+e.message)}
    return;
  }
  const bridge=await waitForNativeApi();
  if(!bridge?.list_recent_projects)return toast('Bridge nativo non disponibile. Riprova tra un istante.');
  try{
    await nativeRecentWrite;
    const result=await bridge.list_recent_projects();
    if(result?.ok===false)throw new Error(result.error||tr('Cannot read recent projects','Lettura dei progetti recenti fallita'));
    const recent=Array.isArray(result?.projects)?result.projects:[];
    const body=recent.length?`<div class="project-picker-list">${recent.map(p=>`<button class="project-picker-row" data-project-id="${esc(p.id)}" onclick="openRecentNativeProject(this.dataset.projectId)"><span><b>${esc(p.name||'Project')}</b><small>${esc(p.path||'')}</small></span><strong>Apri ›</strong></button>`).join('')}</div>`:'<p class="hint">Nessun progetto recente ancora disponibile.</p>';
    showUtilityModal('Open recent',`${body}<div class="utility-actions"><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div>`);
  }catch(e){toast('Impossibile leggere i progetti recenti: '+e.message)}
}
async function openRecentNativeProject(id){
  if(!id)return false;
  return openBoundNativeProject(id);
}
async function openBoundNativeProject(id=null){
  if(nativeProjectOpening)return false;
  if(activeStemJob){toast(tr('Wait for separation to finish.','Attendi la fine della separazione.'));return false}
  nativeProjectOpening=true;
  const previousId=current?.id;
  let progress=false;
  try{
    const bridge=await waitForNativeApi();
    if(!(id===null?bridge?.open_project:bridge?.open_recent_project)){
      toast(tr('Native bridge unavailable. Try again.','Bridge nativo non disponibile. Riprova tra un istante.'));
      return false;
    }
    if(current?.id!==previousId||activeStemJob||!await prepareProjectLeave())return false;
    if(current?.id!==previousId||activeStemJob)return false;
    const approved=current, approvedSerial=projectMutationSerial;
    progress=true;
    showProjectOpenProgress(8,id===null?'Selezione e lettura file progetto…':'Apertura progetto recente…');
    const result=id===null?await bridge.open_project():await bridge.open_recent_project(id);
    if(result?.cancelled||current!==approved||current?.id!==previousId||activeStemJob)return false;
    if(projectMutationSerial!==approvedSerial){
      toast(tr('Project changed while opening. Try again.','Il progetto è cambiato durante l’apertura. Riprova.'));
      return false;
    }
    if(!result?.ok||!result?.project?.id)throw new Error(result?.error||tr('Project unavailable','Progetto non disponibile'));
    stopPlayback();
    if(previousId&&previousId!==result.project.id)releaseProjectPreviewCache(previousId);
    playCursorMs=0;pendingExportConfig=null;
    showProjectOpenProgress(42,'Inizializzazione tracce e metadata…');
    current=result.project;
    await offerFlacMigrationOnOpen();
    rememberRecentProject(current.id);
    selectedTrackId=current.tracks?.[0]?.id||null;
    resetProjectUiForOpen();resetSessionHistory();render();
    showProjectOpenProgress(70,'Caricamento waveform e interfaccia…');
    await refresh();
    showProjectOpenProgress(88,'Preparazione motore audio…');
    schedulePlaybackPrewarm(40);focusProjectWorkspace();
    showProjectOpenProgress(100,'Progetto pronto');
    toast(id===null?'Progetto aperto dal filesystem':'Progetto recente aperto');
    return true;
  }catch(e){
    toast(tr('Could not open project','Apertura progetto fallita')+': '+e.message);
    return false;
  }finally{
    nativeProjectOpening=false;
    if(progress)finishProjectOpenProgress();
  }
}
function openLocalProject(){
  if(currentUser?.native_single_user)return openProjectArchive();
  $('#projectArchiveFile')?.click();
}
async function newProject(){
  if(activeStemJob)return toast('Attendi il completamento della separazione prima di creare un altro progetto.');
  pendingNewProjectPath=null;pendingNativeProjectCreation=null;
  showUtilityModal('Nuovo progetto',`
    <div class="stem-workflow">
      <label class="workflow-field"><span>Nome progetto</span><input id="newProjectTitle" maxlength="200" value="Nuovo progetto" autofocus></label>
      <label class="workflow-field"><span>Tipo progetto</span><select id="newProjectTarget"><option value="DAW">Multitrack DAW (audio)</option><option value="DAW_MIDI">Multitrack DAW + MIDI</option><option value="MIDI">MIDI</option><option value="MTA8">MTA8</option><option value="MTA16">MTA16</option></select></label>
      <label class="workflow-field"><span>Sample rate progetto</span><select id="newProjectSampleRate"><option value="44100" selected>44.1 kHz</option><option value="48000">48 kHz</option><option value="96000">96 kHz</option></select><small>Impostazione fissa dopo l'aggiunta della prima traccia.</small></label>
      <p id="newProjectStatus" class="hint" role="status" aria-live="polite" hidden></p>
      <div class="utility-actions">
        <button id="createProjectButton" class="utility-btn primary" type="button" onclick="createProjectFromDialog()">Crea progetto</button>
        <button class="utility-btn secondary" type="button" onclick="closeUtilityModal()">Annulla</button>
      </div>
    </div>`);
}
let projectCreationPending=false,pendingNativeProjectCreation=null;
function setNewProjectStatus(message,failed=false){
  const status=$('#newProjectStatus');if(!status)return;
  status.hidden=!message;status.textContent=message;
  status.setAttribute('role',failed?'alert':'status');
}
async function createProjectFromDialog(){
  if(projectCreationPending)return;
  const title=$('#newProjectTitle')?.value?.trim()||'';
  const target=$('#newProjectTarget')?.value||'DAW';
  const sampleRate=Number($('#newProjectSampleRate')?.value||44100);
  if(!title)return toast('Inserisci un nome per il progetto');
  const storageMode=appDisplayPreference('useFlacStorage')?'flac':'wav';
  const signature=JSON.stringify([title,target,sampleRate,storageMode]);
  projectCreationPending=true;
  const button=$('#createProjectButton');if(button)button.disabled=true;
  let bridge=null,draft=null;
  try{
    if(!await prepareProjectLeave())return;
    if(currentUser?.native_single_user){
      bridge=await waitForNativeApi();
      if(!bridge?.choose_project_save_path||!bridge?.bind_project_path)throw Error(tr('Native save dialog is unavailable. Please try again.','La finestra di salvataggio nativa non è disponibile. Riprova.'));
      draft=pendingNativeProjectCreation?.signature===signature?pendingNativeProjectCreation:null;
      if(!draft){
        setNewProjectStatus(tr('Choose the project destination…','Scegli la destinazione del progetto…'));
        const chosen=await bridge.choose_project_save_path(title);
        if(chosen?.cancelled===true){setNewProjectStatus('');return;}
        if(!chosen?.ok)throw Error(chosen?.error||tr('No save destination was selected','Nessuna destinazione di salvataggio selezionata'));
        if(typeof chosen.path!=='string'||!chosen.path.trim())throw Error(tr('No save destination was selected','Nessuna destinazione di salvataggio selezionata'));
        draft=pendingNativeProjectCreation={signature,path:chosen.path,id:null,bound:false};
      }
      pendingNewProjectPath=draft.path;
    }
    setNewProjectStatus(tr('Creating the project…','Creazione del progetto…'));
    const created=draft?.id?draft:await api('/api/projects?title='+encodeURIComponent(title)+'&target='+encodeURIComponent(target)+'&sample_rate='+encodeURIComponent(sampleRate)+'&audio_storage_mode='+storageMode,{method:'POST'});
    if(currentUser?.native_single_user){
      draft.id=created.id;
      if(!draft.bound){
        setNewProjectStatus(tr('Saving the project file…','Salvataggio del file progetto…'));
        const bound=await bridge.bind_project_path(created.id,pendingNewProjectPath);
        if(!bound?.ok)throw Error(bound?.error||tr('Project could not be saved to the selected destination','Impossibile salvare il progetto nella destinazione selezionata'));
        draft.bound=true;
      }
    }
    const createdId=created.id;
    setNewProjectStatus(tr('Opening the project…','Apertura del progetto…'));
    // Keep the dialog and retry state until the saved project can be loaded.
    current=await api('/api/projects/'+createdId);
    closeUtilityModal();
    rememberRecentProject(current.id);
    selectedTrackId=current.tracks?.[0]?.id||null;
    resetProjectUiForOpen();resetSessionHistory();render();
    pendingNativeProjectCreation=null;
    await refresh();schedulePlaybackPrewarm(40);focusProjectWorkspace();
    toast(currentUser?.native_single_user?`Progetto ${target} creato in ${pendingNewProjectPath}`:`Progetto ${target} creato e salvato nel workspace`);
    pendingNewProjectPath=null;
  }catch(e){
    const message=tr('Project creation failed','Creazione del progetto fallita')+': '+(e.message||String(e));
    setNewProjectStatus(trDynamic(message),true);toast(message);
  }finally{projectCreationPending=false;if(!pendingNativeProjectCreation)pendingNewProjectPath=null;if(button?.isConnected)button.disabled=false;}
}
async function offerFlacMigrationOnOpen(){
  if(!current || current.audio_storage_mode==='flac' || !appDisplayPreference('useFlacStorage'))return;
  if(!confirm('Il progetto utilizza WAV. Vuoi migrare i file audio interni a FLAC lossless? Il progetto non viene modificato senza conferma. I WAV floating-point non saranno convertiti.'))return;
  try{const result=await api('/api/projects/'+current.id+'/migrate-flac',{method:'POST'});current=result.project;toast('Migrazione FLAC completata: '+result.converted+' file convertiti'+(result.skipped?.length?', '+result.skipped.length+' non convertibili':''));}
  catch(e){toast('Migrazione FLAC non completata: '+e.message)}
}
async function openP(id){
  if(activeStemJob&&activeStemProjectId&&id!==activeStemProjectId)return toast('La separazione è in corso: resta nel progetto corrente fino al completamento.');
  if(!await prepareProjectLeave())return false;
  showProjectOpenProgress(5,'Preparazione apertura…');
  try{stopPlayback();showProjectOpenProgress(18,'Caricamento progetto…');current=await api('/api/projects/'+id);await offerFlacMigrationOnOpen();showProjectOpenProgress(42,'Inizializzazione tracce e metadata…');rememberRecentProject(current.id);selectedTrackId=current.tracks[0]?.id||null;resetProjectUiForOpen();resetSessionHistory();render();showProjectOpenProgress(68,'Caricamento waveform e interfaccia…');await refresh();showProjectOpenProgress(86,'Preparazione motore audio…');schedulePlaybackPrewarm(40);focusProjectWorkspace();showProjectOpenProgress(100,'Progetto pronto');finishProjectOpenProgress()}catch(e){finishProjectOpenProgress();toast('Impossibile aprire il progetto: '+e.message)}
}
function downloadProjectArchive(id){window.location.href=`/api/projects/${id}/archive`}
async function saveAsProject(){
  if(!current)return toast('Apri prima un progetto');
  await flushAutosave();
  const suggested=(current.title||'project').replace(/[^A-Za-z0-9._ -]+/g,'_');
  if(currentUser?.native_single_user&&window.pywebview?.api?.save_project_copy){
    try{
      const result=await window.pywebview.api.save_project_copy(current.id,suggested);
      if(result?.ok)toast(`Copia del progetto salvata in ${result.path}`);
      return;
    }catch(e){toast('Save as fallito: '+e.message);return}
  }
  const title=window.prompt('Nome della copia nel workspace / Save copy as:',suggested+' copy');
  if(title===null)return;
  if(!title.trim()||title.trim().length>200)return toast('Nome progetto non valido');
  try{
    const copy=await api(`/api/projects/${encodeURIComponent(current.id)}/save-as?title=${encodeURIComponent(title.trim())}`,{method:'POST'});
    if(!copy?.id)throw new Error('Il server non ha restituito il nuovo progetto');
    rememberRecentProject(copy.id);
    await openP(copy.id);
    toast('Copia salvata nel workspace / Project copy saved');
  }catch(e){toast('Save as fallito: '+e.message)}
}

async function saveProjectLocal(){
  if(!current)return toast('Apri prima un progetto');
  await flushAutosave();
  if(currentUser?.native_single_user&&window.pywebview?.api?.save_project){
    try{
      const suggested=(current.title||'project').replace(/[^A-Za-z0-9._ -]+/g,'_');
      const result=await window.pywebview.api.save_project(current.id,suggested);
      if(result?.ok)toast(`Progetto salvato in ${result.path}`);return;
    }catch(e){toast('Salvataggio nativo fallito: '+e.message);return}
  }
  window.location.href=`/api/projects/${current.id}/archive`;
}
async function openProjectArchive(){
  if(currentUser?.native_single_user)return openBoundNativeProject();
  $('#projectArchiveFile')?.click();
}
async function deleteProjectFromWorkspace(id,title){
  if(activeStemJob&&activeStemProjectId===id)return toast('Non puoi eliminare il progetto mentre è in corso la separazione.');
  if(!confirm(`Sei sicuro di voler eliminare il progetto "${title}" e tutti i file contenuti?`))return;
  if(!confirm(`Questa operazione è irreversibile. Eliminare definitivamente "${title}"?`))return;
  try{
    stopPlayback();
    await api(`/api/projects/${id}`,{method:'DELETE'});
    forgetRecentProject(id);
    if(current?.id===id){current=null;selectedTrackId=null;render()}
    await refresh();toast('Progetto e relativi file eliminati dal workspace');
  }catch(e){toast(e.message)}
}

function captureUiState(){
  const tc=$('#trackColumn'),tp=$('#timelinePane'),mx=$('#mixer');
  if(tc)uiState.trackTop=tc.scrollTop;
  if(tp){uiState.timelineTop=tp.scrollTop;uiState.timelineLeft=tp.scrollLeft}
  if(mx)uiState.mixerLeft=mx.scrollLeft;
}
function restoreUiState(){
  requestAnimationFrame(()=>{
    const tc=$('#trackColumn'),tp=$('#timelinePane'),mx=$('#mixer');
    if(tc)tc.scrollTop=uiState.trackTop||0;
    if(tp){tp.scrollTop=uiState.timelineTop||0;tp.scrollLeft=uiState.timelineLeft||0}
    if(mx)mx.scrollLeft=uiState.mixerLeft||0;
  });
}
let lastMetronomeZoneProjectId=null;
let previousRenderedTrackState={projectId:null,count:0};
function render(){
  globalThis.MtaCollaboration?.sync(current,currentUser,{isDirty:()=>projectDirty,isBusy:()=>autosaveBusy||timelineMediaBusy||!!timelineClipDrag,applyRemote:applySharedRemoteProject,toast,revoked:sharedAccessEnded,left:sharedAccessEnded});
  if(segmentSelectionProject!==current?.id){selectedTimelineSegments.clear();segmentSelectionProject=current?.id}
  const validSegments=new Set((current?.tracks||[]).flatMap(t=>(t.clips||[]).map(c=>MtaTimelineRules.key(t,c))));
  for(const key of selectedTimelineSegments)if(!validSegments.has(key))selectedTimelineSegments.delete(key);
  rememberActiveWebProject();
  if(current?.id!==lastMetronomeZoneProjectId){lastMetronomeZoneProjectId=current?.id||null;lastMetronomeZoneSignature=metronomeZoneSignature(current)}
  if(current?.chords?.some(ch=>ch?.deleted))current.chords=current.chords.filter(ch=>!ch?.deleted);
  if(current?.markers?.some(marker=>marker?.deleted))current.markers=current.markers.filter(marker=>!marker?.deleted);
  if(current){pxPerSec=Number(current.timeline_zoom_px_per_sec||70);mixerMetaTab=current.mixer_meta_tab||'lyrics';exportFormat=current.export_format||'mta';}
  const firstTracksAdded=!!current&&previousRenderedTrackState.projectId===current.id&&previousRenderedTrackState.count===0&&(current.tracks?.length||0)>0;
  captureUiState();
  if(firstTracksAdded){uiState.trackTop=0;uiState.timelineTop=0;}
  previousRenderedTrackState={projectId:current?.id||null,count:current?.tracks?.length||0};
  if(!current){$('#emptyState').classList.remove('hidden');$('#editor').hidden=true;$('#mixerDock').hidden=true;return}
  $('#emptyState').classList.add('hidden');$('#editor').hidden=false;$('#mixerDock').hidden=false;
  $('#headerProjectName').textContent=current.title;
  $('#transportBpm').textContent=formatProjectBpm(current.bpm||120);
  if($('#transportBpmInput'))$('#transportBpmInput').value=formatProjectBpm(current.bpm||120);
  if($('#transportTimeSignature'))$('#transportTimeSignature').value=current.time_signature||'4/4';
  if($('#transportDisplayMode'))$('#transportDisplayMode').value=current.transport_time_mode||'auto';
  updateTransportPositionDisplay();
  if($('#transportPitchInput'))$('#transportPitchInput').value=Number(current.pitch_semitones||0).toFixed(1);
  updateTransportToggleButtons();
  if(!selectedTrackId||!trackById(selectedTrackId))selectedTrackId=current.tracks[0]?.id||null;
  ensureTrackSelection();
  const W=widthPx(),trackWidth=Math.max(projectIsMta()?210:160,Math.min(520,Number(current.track_panel_width_px)||225));
  $('#editor').innerHTML=`
    ${toolbarHtml()}
    ${clipBrowserHtml()}
    <div class="editor-grid ${current.inspector_visible===false?'inspector-hidden':''}" id="editorGrid" style="--track-column-width:${trackWidth}px">
      <div class="track-column" id="trackColumn" oncontextmenu="openProjectTimelineMenu(event)"><div class="track-column-head">TRACKS</div>${current.tracks.map((t,i)=>trackHead(t,i)).join('')}</div>
      <div class="track-resizer" id="trackResizer" title="Ridimensiona Tracks"></div>
      <div class="timeline-pane" id="timelinePane" oncontextmenu="openProjectTimelineMenu(event)"><div class="ruler"><canvas id="ruler" width="${W}" height="30"></canvas></div><div class="lanes" id="lanes" style="width:${W}px"><div class="timeline-chord-lane ${current.show_chords_playback?'':'hidden'}" id="timelineChordLane">${timelineChordLaneHtml(W)}</div>${current.tracks.map((t,i)=>lane(t,W,i)).join('')}${timelineMarkersHtml()}<div class="playhead" id="playhead" style="left:${playCursorMs/1000*pxPerSec}px"></div></div></div>
      ${inspectorHtml()}
    </div>`;
  $('#mixerDock').innerHTML=mixerHtml();
  syncZoomControls(pxPerSec);
  updateMixerDockLayout();updatePanelMenuButtons();bindMixerResizer();bindPianoLabResizer();
  refreshTimelineToolControls();drawRuler();bindTimeline();bindProjectClipDrop();bindTrackTimelineScroll();bindTrackResizer();
  current.tracks.forEach(drawWave);if(waveformValidationProjectId!==current.id){waveformValidationProjectId=current.id;ensureWaveforms(true)}else ensureWaveforms(false);updateSel();bindModelInputs();updateMuteSoloVisuals();restoreUiState();if(firstTracksAdded)requestAnimationFrame(()=>{const tracks=$('#trackColumn'),timeline=$('#timelinePane');if(tracks)tracks.scrollTop=0;if(timeline)timeline.scrollTop=0;});ensureSessionHistory();updateEditActionState();applyInterfaceLanguage();forceNativeViewportTop();schedulePlaybackPrewarm(180);
}
function isGeneratedChordsTrack(track){const name=String(track?.name||'').trim().toLowerCase(),filename=String(track?.filename||'').toLowerCase();return ['chords','accordi','chords piano','accordi piano'].includes(name)||filename.startsWith('chords-piano-')}
function hasGeneratedChordsTrack(){return !!current?.tracks?.some(isGeneratedChordsTrack)}
function chordTrackAudioSignature(ch){return JSON.stringify({time_ms:Math.max(0,Math.round(Number(ch?.time_ms||0))),chord:String(ch?.chord||''),excluded:!!ch?.excluded})}
function chordTrackRefreshBounds(before,after){
  const a=(before||[]).filter(ch=>!ch?.deleted),b=(after||[]).filter(ch=>!ch?.deleted),counts=new Map(),changed=[];
  for(const ch of a){const k=chordTrackAudioSignature(ch);counts.set(k,(counts.get(k)||0)+1)}
  for(const ch of b){const k=chordTrackAudioSignature(ch),n=counts.get(k)||0;if(n)counts.set(k,n-1);else changed.push(Number(ch.time_ms||0))}
  const reverse=new Map();for(const ch of b){const k=chordTrackAudioSignature(ch);reverse.set(k,(reverse.get(k)||0)+1)}
  for(const ch of a){const k=chordTrackAudioSignature(ch),n=reverse.get(k)||0;if(n)reverse.set(k,n-1);else changed.push(Number(ch.time_ms||0))}
  if(!changed.length)return null;return {oldTimeMs:Math.max(0,Math.round(Math.min(...changed))),newTimeMs:Math.max(0,Math.round(Math.max(...changed)))}
}
let chordsRefreshQueue=Promise.resolve();
function enqueueChordsRefresh(oldMs,newMs,reason){
  const projectId=current?.id;
  chordsRefreshQueue=chordsRefreshQueue.catch(()=>{}).then(()=>{
    if(current?.id!==projectId)return null;
    return refreshGeneratedChordsTrack(oldMs,newMs,reason);
  });
  return chordsRefreshQueue;
}
async function refreshGeneratedChordsTrack(oldTimeMs,newTimeMs,reason='modifica'){
  if(!current||!hasGeneratedChordsTrack())return null;
  const editorialState={
    lyrics:JSON.parse(JSON.stringify(current.lyrics||[])),
    chords:JSON.parse(JSON.stringify(current.chords||[])),
    markers:JSON.parse(JSON.stringify(current.markers||[]))
  };
  showMediaProgress('Refresh traccia Chords',-1,'Attendere: aggiornamento della traccia Chords in corso…',`Aggiornamento dopo ${reason}. Viene usata di preferenza la rigenerazione fast della sola porzione interessata.`);document.querySelector('.utility-modal')?.classList.add('chords-refresh-progress-modal');await new Promise(requestAnimationFrame);
  try{
    const q=new URLSearchParams({old_time_ms:String(Math.max(0,Math.round(oldTimeMs||0))),new_time_ms:String(Math.max(0,Math.round(newTimeMs||0)))});
    const result=await api(`/api/projects/${current.id}/chords-track/refresh?${q}`,{method:'POST'});
    if(result?.project){
      result.project.lyrics=editorialState.lyrics;
      result.project.chords=editorialState.chords;
      result.project.markers=editorialState.markers;
      current=result.project;
    }
    const refreshedTrack=result?.track;if(refreshedTrack)invalidateTrackAudioCache(refreshedTrack.id);
    render();closeUtilityModal();
    if(result?.refreshed)toast(result.mode==='fast'?'Traccia Chords aggiornata · refresh fast':'Traccia Chords aggiornata · rigenerazione completa');
    return result;
  }catch(e){closeUtilityModal();toast('Refresh traccia Chords fallito: '+e.message);throw e}
}
async function refreshGeneratedChordsTrackForMutation(before,after,reason='modifica'){
  if(!current||!hasGeneratedChordsTrack())return null;const bounds=chordTrackRefreshBounds(before,after);if(!bounds)return null;
  return refreshGeneratedChordsTrack(bounds.oldTimeMs,bounds.newTimeMs,reason)
}

let chordsTrackCreatePending=false;
async function createChordsTrack(){
  if(chordsTrackCreatePending)return toast('Creazione/aggiornamento traccia Chords già in corso…');
  if(!current)return toast('Apri prima un progetto');
  if(!(current.chords||[]).some(ch=>!ch.excluded&&!ch.deleted))return toast('Il progetto non contiene chords attivi');
  try{
    chordsTrackCreatePending=true;
    await flushAutosave();
    const result=await api(`/api/projects/${current.id}/chords-track`,{method:'POST'});
    current=result.project;
    selectedTrackId=result.track.id;
    render();
    await refresh();
    toast(`${result.reused?'Traccia Chords aggiornata':'Traccia Chords creata'} · ${result.chord_count} accordi · piano digitale`);
  }catch(e){toast(e.message)}finally{chordsTrackCreatePending=false}
}

function isAudioMetronome(t){return t?.kind!=='midi'&&t?.type==='click'}
function metronomeSoundLabel(t){
  if(!t.metronome_sound&&!t.filename?.startsWith('metronome-'))return tr('Imported','Importato');
  return t.metronome_sound==='cowbell'?'Cowbell':'Default';
}
function metronomeSoundMenu(t){
  if(!isAudioMetronome(t))return '';
  const known=t.metronome_sound||t.filename?.startsWith('metronome-');
  const options=known?[t.metronome_sound==='cowbell'?'default':'cowbell']:['default','cowbell'];
  return options.map(sound=>`<button type="button" onclick="closeTrackContextMenu();changeMetronomeSound('${t.id}','${sound}')">♩ <span>${tr('Convert metronome to','Converti metronomo in')} ${sound==='cowbell'?'Cowbell':'Default'}</span></button>`).join('');
}
async function changeMetronomeSound(id,sound){
  if(!isAudioMetronome(trackById(id))||metronomeCreatePending)return;
  metronomeCreatePending=true;
  try{
    stopPlayback();
    showMediaProgress(tr('Metronome','Metronomo'),-1,tr('Changing sound…','Cambio sonorità…'));
    const result=await metronomeProjectRequest(`/api/projects/${current.id}/tracks/${encodeURIComponent(id)}/metronome-sound?sound=${encodeURIComponent(sound)}`,{method:'POST'});
    timingAudioChanged([id]);
    render();
    await syncNativeProjectFile(current.id,true);
    toast(tr('Metronome','Metronomo')+' · '+metronomeSoundLabel(result.track));
  }catch(e){toast(e.message)}
  finally{metronomeCreatePending=false;closeUtilityModal()}
}
function openMetronomeSettings(insertionMs=null){
  if(!current)return toast('Apri prima un progetto');
  if(current.target==='MIDI')return openMidiMetronome(insertionMs);
  const mode=current.metronome_mode||'fixed', sensitivity=Number(current.metronome_sensitivity??0.35);
  const click=current.tracks?.find(isAudioMetronome);
  const sound=click?.metronome_sound||current.metronome_sound||'default';
  const soundField=`<label class="workflow-field"><span>${tr('Sound','Sonorità')}</span><select id="metronomeSound"><option value="default" ${sound==='default'?'selected':''}>Default</option><option value="cowbell" ${sound==='cowbell'?'selected':''}>Cowbell</option></select></label>`;
  const convert=click?`<button type="button" onclick="changeMetronomeSound('${click.id}',document.getElementById('metronomeSound').value)">${tr('Change sound only','Cambia solo sonorità')}</button>`:'';
  showUtilityModal('Impostazioni metronomo',`<div class="workflow-grid"><label class="workflow-field"><span>Tipo di metronomo</span><select id="metronomeMode" onchange="metronomeModeFieldsChanged()"><option value="fixed" ${mode==='fixed'?'selected':''}>Standard · intero progetto</option><option value="zones" ${mode==='zones'?'selected':''}>A zone · tra marker</option><option value="adaptive" ${mode==='adaptive'?'selected':''}>Adattivo · analisi ritmica</option></select></label>${soundField}${metronomeGridFields('insertGrid',mode==='adaptive')}<label class="workflow-field"><span>${tr('Insertion position (ms)','Posizione di inserimento (ms)')}</span><input id="metronomeStartMs" type="number" min="0" step="1" value="${Math.round(insertionMs??current.metronome_insertion_ms??current.metronome_start_ms??0)}"></label><label class="workflow-field"><span>Stop (ms) · ${tr('blank = end of project','vuoto = fine progetto')}</span><input id="metronomeStopMs" type="number" min="0" step="1" placeholder="${tr('End of project','Fine progetto')}" value="${current.metronome_stop_ms==null?'':Number(current.metronome_stop_ms)}"></label><label class="workflow-field"><span>${tr('Pre-roll (bars) · extends the project when needed','Pre-roll (battute) · estende il progetto se necessario')}</span><input id="metronomePreRollBars" type="number" min="0" max="64" step="1" value="${current.metronome_pre_roll_bars||0}"></label><label class="workflow-field"><span>Sensibilità adattiva (0 stabile – 1 reattiva)</span><input id="metronomeSensitivity" type="range" min="0" max="1" step="0.05" value="${sensitivity}"></label></div><p class="muted">I marker attivi delimitano le zone; la griglia riparte a ogni marker. Le opzioni sono salvate nel progetto.</p><div class="modal-actions metronome-modal-actions"><button type="button" onclick="closeUtilityModal()">Annulla</button>${convert}<button type="button" class="primary metronome-generate-button" onclick="applyMetronomeSettings()">Genera metronomo</button></div>`);
}
async function applyMetronomeSettings(){
  if(!current)return;
  const sound=$('#metronomeSound')?.value||'default';
  const mode=$('#metronomeMode')?.value||'fixed';
  const sensitivity=Number($('#metronomeSensitivity')?.value||0.35);
  const start=Number($('#metronomeStartMs')?.value||0);
  const rawStop=String($('#metronomeStopMs')?.value||'').trim();
  const stop=rawStop===''?null:Number(rawStop);
  if(!Number.isInteger(start)||start<0||start>86400000||stop!==null&&(!Number.isInteger(stop)||stop<=start||stop>86400000))return toast(tr('Invalid metronome start/stop times','Intervallo start/stop metronomo non valido'));
  if(mode!=='adaptive'){const bpm=Number($('#insertGridBpm').value),signature=$('#insertGridSignature').value;if(!Number.isFinite(bpm)||bpm<20||bpm>400)return toast(tr('Invalid metronome BPM','BPM metronomo non valido'));current.metronome_bpm=bpm;current.metronome_time_signature=signature}
  current.metronome_start_ms=start;current.metronome_stop_ms=stop;
  current.metronome_mode=mode;current.metronome_sensitivity=sensitivity;
  const bars=Number($('#metronomePreRollBars')?.value||0);if(!Number.isInteger(bars)||bars<0||bars>64)return toast(tr('Invalid pre-roll','Pre-roll non valido'));
  try{markDirty();showMediaProgress(tr('Metronome','Metronomo'),-1,tr('Generating…','Generazione…'));
    const result=await metronomeProjectRequest(`/api/projects/${current.id}/metronome-insert`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({start_ms:start,pre_roll_bars:bars,sound})});
    current=result.project;await syncNativeProjectFile(current.id,true);selectedTrackId=result.track.id;invalidateTrackAudioCache(result.track.id);clearPlaybackWarmCache();render();closeUtilityModal();
    timingAudioChanged(current.tracks.map(t=>t.id));
  }catch(e){closeUtilityModal();toast(e.message)}
}
async function persistMetronomeSettings(){
  const projectId=current?.id;
  while(autosaveBusy)await new Promise(resolve=>setTimeout(resolve,25));
  if(!projectId||current?.id!==projectId)throw Error(tr('Project changed','Progetto cambiato'));
  clearTimeout(autosaveTimer);autosaveTimer=null;autosaveBusy=true;
  try{await persistCurrentProject(false);await syncNativeProjectFile(projectId,true)}
  finally{autosaveBusy=false;if(autosaveQueued){autosaveQueued=false;markDirty(50)}}
  if(current?.id!==projectId||projectDirty)throw Error(tr('Save the tempo before regenerating','Salva il tempo prima di rigenerare'));
}
async function metronomeProjectRequest(url,options){
  await persistMetronomeSettings();
  // Keep queued autosaves from publishing a pre-generation track list after
  // the new metronome has been returned. Native project sync uses this state.
  const projectId=current.id;clearTimeout(autosaveTimer);autosaveTimer=null;autosaveBusy=true;
  try{const result=await api(url,options);if(current?.id!==projectId)throw Error(tr('Project changed','Progetto cambiato'));current=result.project;return result}
  finally{autosaveBusy=false;if(autosaveQueued){autosaveQueued=false;markDirty(50)}}
}
async function refreshGeneratedTrackFromContext(id){
  if(!current)return;
  const t=trackById(id);if(!t)return;
  try{
    if(t.type==='click'||String(t.name||'').toLowerCase().includes('metronom')){
      const result=await metronomeProjectRequest(`/api/projects/${current.id}/metronome-track/refresh?time_ms=${Math.max(0,Math.round(playCursorMs||0))}`,{method:'POST'});
      current=result.project;invalidateTrackAudioCache(result.track.id);render();timingAudioChanged(result.track?[result.track.id]:current.tracks.filter(t=>t.midi_metronome).map(t=>t.id));await syncNativeProjectFile(current.id,true);toast(tr('Metronome regenerated','Metronomo rigenerato'));
    }else if(isGeneratedChordsTrack(t)){
      await persistMetronomeSettings();await enqueueChordsRefresh(0,Math.round((current?.tracks||[]).reduce((m,t)=>Math.max(m,Number(t.duration_ms||0)),0)),'refresh manuale');await syncNativeProjectFile(current.id,true);
    }
  }catch(e){toast('Refresh fallito: '+e.message)}
}
let metronomeRefreshQueue=Promise.resolve();
function metronomeZoneSignature(project=current){return (project?.markers||[]).filter(m=>!m.deleted&&!m.disabled).map(m=>Math.round(Number(m.time_ms)||0)).filter(t=>t>0).sort((a,b)=>a-b).join(',')}
let lastMetronomeZoneSignature=null;
function enqueueMetronomeZoneRefresh(sourceId='',timeMs=playCursorMs){
  const projectId=current?.id;
  metronomeRefreshQueue=metronomeRefreshQueue.catch(()=>{}).then(async()=>{
    if(!current||current.id!==projectId||current.metronome_mode!=='zones'||!(current.tracks||[]).some(t=>t.type==='click'))return;
    showMediaProgress('Aggiornamento metronomo a zone',-1,'Analisi della zona selezionata e aggiornamento audio…');
    try{
      const q=new URLSearchParams({time_ms:String(Math.max(0,Math.round(timeMs||0))),track_id:sourceId||current.metronome_reference_track_id||''});
      const response=await metronomeProjectRequest(`/api/projects/${projectId}/metronome-track/refresh?${q}`,{method:'POST'});
      if(current?.id===projectId){current=response.project;invalidateTrackAudioCache(response.track.id);render();timingAudioChanged([response.track.id]);await syncNativeProjectFile(projectId,true);toast(`Metronomo a zone aggiornato · ${fmtTime((response.zone_start_ms||0)/1000)}–${fmtTime((response.zone_end_ms||0)/1000)}`)}
    }catch(e){toast('Aggiornamento metronomo non riuscito: '+e.message)}finally{closeUtilityModal()}
  });return metronomeRefreshQueue;
}
async function updateMetronomeFromAudioTrack(id){
  if(!current||!(current.tracks||[]).some(t=>t.type==='click'))return toast('Crea prima una traccia metronomo');
  if(selectedTrackIdSet.size!==1||!selectedTrackIdSet.has(id))return toast('Seleziona una sola traccia audio per aggiornare il metronomo');
  const reference=trackById(id);
  if(!reference||reference.type==='click'||isGeneratedChordsTrack(reference))return toast('Seleziona una traccia audio valida');
  if(current.metronome_mode==='zones')return enqueueMetronomeZoneRefresh(id,playCursorMs);
  showMediaProgress('Aggiornamento metronomo',-1,'Analisi ritmica della traccia selezionata…');
  try{await createMetronomeTrack(current.metronome_mode||'fixed',id)}finally{closeUtilityModal()}
}
let metronomeCreatePending=false;
async function createMetronomeTrack(mode='fixed',referenceTrackId=''){
  if(current?.target==='MIDI')return openMidiMetronome();
  if(metronomeCreatePending)return toast('Creazione/aggiornamento metronomo già in corso…');
  if(!current)return toast('Apri prima un progetto');
  if(!current.tracks.length)return toast('Importa almeno una traccia audio per definire la durata del progetto');
  const adaptive=mode==='adaptive';
  try{
    metronomeCreatePending=true;
    if(adaptive)showUtilityModal('Metronomo adattivo',`<div class="stem-progress-card"><div class="stem-progress-head"><b>Analisi completa delle variazioni di tempo…</b><span>…</span></div><div class="stem-progress indeterminate"><div class="stem-progress-fill"></div></div><div class="stem-progress-message">La tempo map precedente non viene riutilizzata: tutti i beat e tutte le variazioni vengono ricalcolati sul brano corrente.</div></div>`);
    const reference=referenceTrackId?trackById(referenceTrackId):null;
    const query=`mode=${encodeURIComponent(mode)}&sensitivity=${encodeURIComponent(current.metronome_sensitivity??0.35)}${referenceTrackId?`&track_id=${encodeURIComponent(referenceTrackId)}`:''}`;
    const result=await metronomeProjectRequest(`/api/projects/${current.id}/metronome-track?${query}`,{method:'POST'});
    current=result.project;
    await syncNativeProjectFile(current.id,true);
    selectedTrackId=result.track.id;
    invalidateTrackAudioCache(result.track.id);clearPlaybackWarmCache();timingAudioChanged(result.track?[result.track.id]:current.tracks.filter(t=>t.midi_metronome).map(t=>t.id));
    if(adaptive)closeUtilityModal();
    render();
    await refresh();
    if(adaptive){
      const values=(result.tempo_map||[]).map(p=>Number(p.bpm)).filter(Number.isFinite);
      const range=values.length?` · ${Math.min(...values).toFixed(1)}–${Math.max(...values).toFixed(1)} BPM`:'';
      const ref=result.reference_track_name?` · riferimento: ${result.reference_track_name}`:'';
      toast(`${result.reused?'Metronomo adattivo aggiornato':'Metronomo adattivo creato'} · ${values.length} beat ricalcolati${range}${ref}`);
    }else{const ref=result.reference_track_name?` · sincronizzato a ${result.reference_track_name}`:'';toast(`${result.reused?'Traccia metronomo aggiornata':'Traccia metronomo creata'} a ${formatProjectBpm(current.metronome_bpm??current.bpm)} BPM${ref}`);}
  }catch(e){if(adaptive)closeUtilityModal();toast(e.message)}finally{metronomeCreatePending=false}
}

async function applyAdaptiveMetronomeShift(){const value=Number($('#adaptiveShiftValue')?.value||0),unit=$('#adaptiveShiftUnit')?.value||'ms';if(!Number.isFinite(value))return toast('Valore shift non valido');try{showProgressModal('Shift metronomo adattivo','Rigenerazione click dalla tempo map…',45,true);const result=await api(`/api/projects/${current.id}/metronome-shift?value=${encodeURIComponent(value)}&unit=${encodeURIComponent(unit)}`,{method:'POST'});current=result.project;const t=result.track;if(t)invalidateTrackAudioCache(t.id);render();closeUtilityModal();toast(`Shift adattivo applicato: ${result.shift_ms>=0?'+':''}${result.shift_ms} ms`)}catch(e){closeUtilityModal();toast(e.message)}}
function openAdaptiveMetronomeShift(){if(!current||current.metronome_mode!=='adaptive'||!(current.adaptive_tempo_map||[]).length)return toast('Crea prima un metronomo adattivo');const currentShift=Number(current.metronome_shift_ms||0);showUtilityModal('Shift metronomo adattivo',`<div class="workflow-grid"><label class="workflow-field"><span>Shift</span><input id="adaptiveShiftValue" type="number" step="0.001" value="${currentShift}"></label><label class="workflow-field"><span>Unità</span><select id="adaptiveShiftUnit"><option value="ms">ms</option><option value="beat">beat</option></select></label></div><p class="muted">Lo shift non ricalcola la tempo map: sposta il click già analizzato. Con unità beat il valore viene convertito usando la durata mediana dei beat della mappa corrente.</p><div class="modal-actions"><button onclick="closeUtilityModal()">Annulla</button><button class="primary" onclick="applyAdaptiveMetronomeShift()">Applica shift</button></div>`)}

function toolbarHtml(){
  const refs=current.tracks.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');
  const stem=pluginInfo.stem_splitter||{};
  return `<div class="editor-toolbar">
    <button id="toolSelect" class="tool ${timelineTool==='select'?'active':''}" onclick="setTimelineTool('select')"><strong>➤</strong>Select</button><button id="toolSplit" class="tool ${timelineTool==='split'?'active':''}" onclick="setTimelineTool('split')"><strong>✂</strong>Split</button><button id="toolJoin" class="tool" onclick="joinSelectedTimelineSegments()" ${timelineJoinPair()?'':'disabled'} title="${tr('Join two adjacent selected audio segments','Unisci due segmenti audio selezionati adiacenti')}" aria-label="${tr('Join two adjacent selected audio segments','Unisci due segmenti audio selezionati adiacenti')}"><strong aria-hidden="true">⋈</strong></button><button id="toolRange" class="tool ${timelineTool==='range'?'active':''}" onclick="setTimelineTool('range')"><strong>▭</strong>Range</button><button id="toolRipple" class="tool ${rippleEnabled?'active':''}" onclick="toggleRippleTool()" aria-pressed="${rippleEnabled?'true':'false'}"><strong>↔</strong>Ripple</button>
    <div class="toolbar-sep destructive-sep"></div><div class="toolbar-destructive-group"><button class="toolbar-action danger compact-delete" onclick="deleteSelection(false)">Delete tracks</button><button class="toolbar-action danger compact-delete" onclick="deleteSelection(true)">Delete selected range</button></div>
    <div class="toolbar-sep"></div><div class="toolbar-group"><label>Snap</label><select id="timelineSnap" onchange="current.timeline_snap=this.value;markDirty()">${['bars','beats','off'].map(x=>`<option value="${x}" ${(current.timeline_snap||'off')===x?'selected':''}>${x==='bars'?tr('Bars','Battute'):x==='beats'?tr('Beats','Battiti'):'Off'}</option>`).join('')}</select></div>
    <button class="toolbar-action ${current.timeline_magnetic?'active':''}" aria-pressed="${!!current.timeline_magnetic}" onclick="current.timeline_magnetic=!current.timeline_magnetic;markDirty();render()" title="${tr('Magnetic segment edges','Bordi magnetici dei segmenti')}">🧲 ${tr('Magnet','Magnete')}</button>
    <button class="toolbar-action" onclick="trimProjectTimeline('left')" title="${tr('Remove leading silence','Elimina silenzio iniziale')}">LTrim</button><button class="toolbar-action" onclick="trimProjectTimeline('right')" title="${tr('Remove trailing silence','Elimina silenzio finale')}">RTrim</button><button class="toolbar-action ${current.master_fade_enabled?'active':''}" onclick="openProjectFade()">Fade In / Out</button>
    <button class="toolbar-action emphasis" onclick="openStemWorkflow()">▥ Import &amp; Separate</button>
    <button class="toolbar-action" onclick="openYoutubeImport()" title="Importa solo audio da un singolo video YouTube">▶ Import YouTube</button>
    <button class="toolbar-action" onclick="openMetronomeSettings()" title="Configura e crea metronomo">♩ Metronomo</button><button class="toolbar-action" onclick="openMetronomeGridSettings()" ${current.metronome_mode==='adaptive'?'disabled':''} title="${tr('Set BPM and time signature without changing audio speed','Imposta BPM e misura senza cambiare velocità audio')}">♩ ${tr('Grid','Griglia')}</button><button class="toolbar-action" onclick="openAdaptiveMetronomeShift()" title="Sposta il metronomo adattivo in millisecondi o beat">↔ Shift adattivo</button><button class="toolbar-action" onclick="createChordsTrack()" title="Crea o rigenera una sola traccia Chords con piano digitale sincronizzato agli accordi del progetto">♬ Chords</button>
    <div class="toolbar-group"><input id="newTrackFile" type="file" hidden accept=".mp3,.wav,.flac,.m4a,audio/*" onchange="addTrack()"><select id="newSync"><option value="manual">Manual sync</option><option value="auto">Auto sync</option></select><input id="newOffset" type="number" value="0" title="Offset ms" style="width:72px"><select id="newRef" style="max-width:115px">${refs}</select></div>
    <button type="button" id="bounceProjectButton" class="toolbar-action" onclick="bounceToTrack()" title="${tr('Bounce project to track','Bounce progetto su traccia')}" aria-label="${tr('Bounce project to track','Bounce progetto su traccia')}"><span aria-hidden="true">⇥</span></button>
    <div class="toolbar-sep"></div><button id="undoBtn" class="toolbar-action" onclick="undoEdit()">↶ Undo</button><button id="redoBtn" class="toolbar-action" onclick="redoEdit()">↷ Redo</button><button class="toolbar-action" onclick="cutTimelineSelection()">✂ Cut</button><button class="toolbar-action" onclick="copyTimelineSelection()">⧉ Copy</button><button id="pasteBtn" class="toolbar-action" onclick="pasteTimelineSelection()">▣ Paste</button><button class="toolbar-action danger" onclick="removeTimelineSelection()">⌫ Remove</button><div class="toolbar-grow"></div><span class="selected-track-count" id="selectedTrackCount">${selectedTrackIds().length} selected</span><span class="selection-info" id="selectionInfo">0.000 → 0.000 s</span>
  </div>`
}

let clipBrowserExpanded=false;
let clipBrowserQuery='';
let clipBrowserPage=1;
const CLIP_BROWSER_PAGE_SIZE=10;
let draggedLibraryClipId=null;
let clipPointerDrag=null;
let clipPreviewAudio=null;
let clipPreviewId=null;
let expandedProjectClipDetails=new Set();

function clipDurationHms(ms){
  const total=Math.max(0,Math.floor((Number(ms)||0)/1000));
  const h=Math.floor(total/3600),m=Math.floor((total%3600)/60),sec=total%60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
}
function clipBytesLabel(value){
  const n=Math.max(0,Math.round(Number(value)||0));
  return `${n.toLocaleString('it-IT')} bytes`;
}
function clipMetadataHtml(item){
  const entries=Object.entries(item.embedded_metadata||{});
  if(!entries.length)return '<span class="clip-meta-empty">Nessun metadato embedded rilevato</span>';
  return `<dl class="clip-embedded-meta">${entries.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl>`;
}
function toggleProjectClipDetails(id){
  if(expandedProjectClipDetails.has(id))expandedProjectClipDetails.delete(id);else expandedProjectClipDetails.add(id);
  render();
}
async function saveProjectClipNotes(id){
  if(!current||!id)return;
  const field=document.querySelector(`[data-clip-notes="${id}"]`);if(!field)return;
  try{
    await flushAutosave();
    const result=await api(`/api/projects/${current.id}/clip-library/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({notes:String(field.value||'')})});
    current=result.project;expandedProjectClipDetails.add(id);render();toast('Note della clip salvate');
  }catch(e){toast('Impossibile salvare le note: '+e.message)}
}
function clipBrowserHtml(){
  const all=current?.clip_library||[];
  const q=String(clipBrowserQuery||'').trim().toLocaleLowerCase();
  const filtered=q?all.filter(item=>String(item.name||'').toLocaleLowerCase().includes(q)):all;
  const pageCount=Math.max(1,Math.ceil(filtered.length/CLIP_BROWSER_PAGE_SIZE));
  clipBrowserPage=Math.min(Math.max(1,clipBrowserPage),pageCount);
  const start=(clipBrowserPage-1)*CLIP_BROWSER_PAGE_SIZE;
  const items=filtered.slice(start,start+CLIP_BROWSER_PAGE_SIZE);
  const body=items.length?items.map(item=>{
    const expanded=expandedProjectClipDetails.has(item.id);
    const bitrate=Number(item.bitrate_bps)||0;
    return `<div class="project-clip-card ${expanded?'details-open':''}" draggable="true" data-project-clip="${item.id}" ondragstart="beginProjectClipDrag(event,'${item.id}')" ondragend="endProjectClipDrag()">
      <div class="project-clip-summary">
        <button class="clip-drag-handle" title="Trascina sulla timeline" aria-label="Trascina ${esc(item.name)} sulla timeline" onpointerdown="beginProjectClipPointer(event,'${item.id}')">⠿</button>
        <div class="project-clip-info"><strong title="${esc(item.name)}">${esc(item.name)}</strong><span>${esc(item.type||'other')} · ${clipDurationHms(item.duration_ms)}${item.channels?` · ${item.channels===1?'mono':item.channels===2?'stereo':`${item.channels} ch`}`:''}</span></div>
        <div class="project-clip-actions">
          <button class="clip-preview-btn ${clipPreviewId===item.id?'active':''}" onclick="previewProjectClip('${item.id}')" title="Preview audio">${clipPreviewId===item.id?'■':'▶'}</button>
          <button class="clip-rename-btn" onclick="renameProjectClip('${item.id}')" title="Rinomina clip">✎</button>
          <button class="clip-add-btn" onclick="instantiateProjectClip('${item.id}',playCursorMs)" title="Aggiungi alla posizione del cursore">＋</button>
          <button class="clip-details-btn" onclick="toggleProjectClipDetails('${item.id}')" title="${expanded?'Nascondi':'Mostra'} dettagli clip">${expanded?'⌃':'⌄'}</button>
        </div>
      </div>
      ${expanded?`<div class="project-clip-details" onclick="event.stopPropagation()" ondragstart="event.preventDefault();event.stopPropagation()">
        <dl class="clip-detail-grid">
          <div><dt>Tipo clip</dt><dd>${esc(item.type||'other')}</dd></div>
          <div><dt>Formato</dt><dd>${esc(item.format||'—')}</dd></div>
          <div><dt>Bitrate</dt><dd>${bitrate?`${Math.round(bitrate/1000)} kb/s (${bitrate.toLocaleString('it-IT')} bps)`:'—'}</dd></div>
          <div><dt>Durata</dt><dd>${clipDurationHms(item.duration_ms)}</dd></div>
          <div><dt>Dimensione</dt><dd>${clipBytesLabel(item.size_bytes)}</dd></div>
          <div><dt>Provenienza</dt><dd>${esc(item.provenance||'Audio del progetto')}</dd></div>
          <div class="wide"><dt>Locazione attuale</dt><dd><code>${esc(item.current_location||`audio/${item.filename||''}`)}</code></dd></div>
          <div class="wide"><dt>Metadati clip</dt><dd>${clipMetadataHtml(item)}</dd></div>
          <div class="wide clip-notes-field"><dt>Note</dt><dd><textarea data-clip-notes="${item.id}" maxlength="4000" placeholder="Note sulla clip…">${esc(item.notes||'')}</textarea><button onclick="saveProjectClipNotes('${item.id}')">Salva note</button></dd></div>
        </dl>
      </div>`:''}
    </div>`;
  }).join(''):`<div class="clip-browser-empty">${q?'Nessuna clip corrisponde alla ricerca.':'Le clip audio importate appariranno qui e resteranno riutilizzabili nel progetto.'}</div>`;
  return `<section class="clip-browser ${clipBrowserExpanded?'':'collapsed'}" id="clipBrowser">
    <button class="clip-browser-toggle" onclick="clipBrowserExpanded=!clipBrowserExpanded;render()" title="Mostra/nascondi browser clip"><span>▦ CLIP DEL PROGETTO</span><b>${all.length}</b><i>${clipBrowserExpanded?'⌃':'⌄'}</i></button>
    ${clipBrowserExpanded?`<div class="clip-browser-main">
      <div class="clip-browser-controls">
        <input class="clip-browser-search" type="search" placeholder="Cerca clip per nome…" value="${esc(clipBrowserQuery)}" oninput="setClipBrowserQuery(this.value)">
        <span>${filtered.length} risultat${filtered.length===1?'o':'i'}</span>
        <button ${clipBrowserPage<=1?'disabled':''} onclick="setClipBrowserPage(${clipBrowserPage-1})">‹</button>
        <b>${clipBrowserPage}/${pageCount}</b>
        <button ${clipBrowserPage>=pageCount?'disabled':''} onclick="setClipBrowserPage(${clipBrowserPage+1})">›</button>
      </div>
      <div class="clip-browser-items">${body}</div>
    </div>`:''}
  </section>`;
}

function setClipBrowserQuery(value){clipBrowserQuery=String(value||'');clipBrowserPage=1;render()}
function setClipBrowserPage(page){clipBrowserPage=Math.max(1,Number(page)||1);render()}

async function renameProjectClip(id){
  if(!current||!id)return;
  const asset=(current.clip_library||[]).find(item=>item.id===id);if(!asset)return;
  const name=prompt('Nuovo nome della clip',asset.name||'');
  if(name===null)return;
  const trimmed=String(name).trim();if(!trimmed)return toast('Il nome della clip non può essere vuoto');
  try{
    await flushAutosave();
    const result=await api(`/api/projects/${current.id}/clip-library/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({name:trimmed})});
    current=result.project;render();toast('Clip rinominata. Le tracce associate restano collegate tramite ID.');
  }catch(e){toast('Impossibile rinominare la clip: '+e.message)}
}

function stopProjectClipPreview(){
  if(clipPreviewAudio){try{clipPreviewAudio.pause();clipPreviewAudio.currentTime=0}catch(_e){}}
  clipPreviewAudio=null;clipPreviewId=null;render();
}
function previewProjectClip(id){
  if(!current||!id)return;
  if(clipPreviewId===id){stopProjectClipPreview();return}
  if(clipPreviewAudio){try{clipPreviewAudio.pause()}catch(_e){}}
  const asset=(current.clip_library||[]).find(item=>item.id===id);if(!asset)return;
  const audio=new Audio(`/api/projects/${current.id}/audio/${encodeURIComponent(asset.filename)}?t=${Date.now()}`);
  clipPreviewAudio=audio;clipPreviewId=id;render();
  audio.addEventListener('ended',()=>{if(clipPreviewAudio===audio){clipPreviewAudio=null;clipPreviewId=null;render()}});
  audio.addEventListener('error',()=>{if(clipPreviewAudio===audio){clipPreviewAudio=null;clipPreviewId=null;render();toast('Preview clip non disponibile')}});
  audio.play().catch(e=>{clipPreviewAudio=null;clipPreviewId=null;render();toast('Impossibile avviare il preview: '+e.message)});
}

function beginProjectClipDrag(event,id){
  draggedLibraryClipId=id;
  event.dataTransfer.effectAllowed='copy';
  event.dataTransfer.setData('application/x-mta-project-clip',id);
  event.dataTransfer.setData('text/plain',id);
  event.currentTarget.classList.add('dragging');
  $('#timelinePane')?.classList.add('clip-drop-ready');
}
function endProjectClipDrag(){
  draggedLibraryClipId=null;
  $$('.project-clip-card').forEach(x=>x.classList.remove('dragging'));
  $('#timelinePane')?.classList.remove('clip-drop-ready','clip-drop-active');
}
function timelineMsFromClientX(clientX){
  const pane=$('#timelinePane');if(!pane)return playCursorMs;
  const r=pane.getBoundingClientRect();
  return Math.max(0,Math.round((clientX-r.left+pane.scrollLeft)/pxPerSec*1000));
}
async function instantiateProjectClip(id,timelineStartMs=0){
  if(!current||!id)return;
  try{
    await flushAutosave();
    const result=await api(`/api/projects/${current.id}/clip-library/${encodeURIComponent(id)}/instantiate`,{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({timeline_start_ms:Math.max(0,Math.round(Number(timelineStartMs)||0))})
    });
    current=result.project;selectedTrackId=result.track.id;render();await refresh();
    toast(`Clip aggiunta come nuova traccia a ${fmtTime((Number(timelineStartMs)||0)/1000,true)}`);
  }catch(e){toast('Impossibile aggiungere la clip: '+e.message)}
}
function bindProjectClipDrop(){
  const pane=$('#timelinePane');if(!pane)return;
  pane.addEventListener('dragover',event=>{
    const id=draggedLibraryClipId||event.dataTransfer?.getData('application/x-mta-project-clip');
    if(!id)return;event.preventDefault();event.dataTransfer.dropEffect='copy';pane.classList.add('clip-drop-active');
  });
  pane.addEventListener('dragleave',event=>{if(!pane.contains(event.relatedTarget))pane.classList.remove('clip-drop-active')});
  pane.addEventListener('drop',event=>{
    const id=draggedLibraryClipId||event.dataTransfer?.getData('application/x-mta-project-clip')||event.dataTransfer?.getData('text/plain');
    if(!id)return;event.preventDefault();const ms=timelineMsFromClientX(event.clientX);endProjectClipDrag();instantiateProjectClip(id,ms);
  });
}
function beginProjectClipPointer(event,id){
  if(event.pointerType==='mouse')return;
  event.preventDefault();
  const handle=event.currentTarget;handle.setPointerCapture?.(event.pointerId);
  clipPointerDrag={id,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,active:false,handle,ghost:null};
  const move=e=>{
    if(!clipPointerDrag||e.pointerId!==clipPointerDrag.pointerId)return;
    clipPointerDrag.x=e.clientX;clipPointerDrag.y=e.clientY;
    if(!clipPointerDrag.active&&Math.hypot(e.clientX-clipPointerDrag.startX,e.clientY-clipPointerDrag.startY)>8){
      clipPointerDrag.active=true;
      const asset=(current?.clip_library||[]).find(x=>x.id===id);
      const ghost=document.createElement('div');ghost.className='clip-touch-ghost';ghost.textContent=asset?.name||'Clip';document.body.appendChild(ghost);clipPointerDrag.ghost=ghost;
      $('#timelinePane')?.classList.add('clip-drop-ready');
    }
    if(clipPointerDrag.active&&clipPointerDrag.ghost){clipPointerDrag.ghost.style.left=(e.clientX+12)+'px';clipPointerDrag.ghost.style.top=(e.clientY+12)+'px';const pane=$('#timelinePane');pane?.classList.toggle('clip-drop-active',!!document.elementFromPoint(e.clientX,e.clientY)?.closest?.('#timelinePane'))}
  };
  const end=e=>{
    if(!clipPointerDrag||e.pointerId!==clipPointerDrag.pointerId)return;
    const state=clipPointerDrag;clipPointerDrag=null;state.ghost?.remove();
    const over=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('#timelinePane');
    $('#timelinePane')?.classList.remove('clip-drop-ready','clip-drop-active');
    window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',cancel);
    if(state.active&&over)instantiateProjectClip(state.id,timelineMsFromClientX(e.clientX));
  };
  const cancel=e=>{if(!clipPointerDrag||e.pointerId!==clipPointerDrag.pointerId)return;clipPointerDrag.ghost?.remove();clipPointerDrag=null;$('#timelinePane')?.classList.remove('clip-drop-ready','clip-drop-active');window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',cancel)};
  window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',end);window.addEventListener('pointercancel',cancel);
}

function setTrackColor(id,value){
  const t=trackById(id);if(!t||!/^#[0-9A-Fa-f]{6}$/.test(String(value||'')))return;
  t.color=value;render();markDirty(100);
}
let draggingTrackId=null;
function beginTrackDrag(event,id){draggingTrackId=id;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);event.currentTarget.closest('.track-head')?.classList.add('dragging')}
function endTrackDrag(){draggingTrackId=null;$$('.track-head').forEach(x=>x.classList.remove('dragging','drag-target'))}
function trackDragOver(event,id){if(!draggingTrackId||draggingTrackId===id)return;event.preventDefault();event.dataTransfer.dropEffect='move';$$('.track-head').forEach(x=>x.classList.toggle('drag-target',x.id===`head-${id}`))}
function dropTrack(event,targetId){
  event.preventDefault();const sourceId=draggingTrackId||event.dataTransfer.getData('text/plain');endTrackDrag();if(!current||!sourceId||sourceId===targetId)return;
  const from=current.tracks.findIndex(t=>t.id===sourceId),to=current.tracks.findIndex(t=>t.id===targetId);if(from<0||to<0)return;
  const [moved]=current.tracks.splice(from,1);current.tracks.splice(to,0,moved);render();markDirty(100);toast('Ordine tracce aggiornato');
}
function beginTrackHeightResize(event,id){
  const t=trackById(id);if(!t)return;
  event.preventDefault();event.stopPropagation();
  const startY=event.clientY,startH=trackHeightPx(t);document.body.classList.add('resizing-track-height');
  const move=e=>{
    const h=Math.max(78,Math.min(420,Math.round(startH+(e.clientY-startY))));if(h===trackHeightPx(t))return;t.height_px=h;
    const head=$(`#head-${id}`),ln=$(`#lane-${id}`),canvas=$(`#wave-${id}`);
    if(head)head.style.height=`${h}px`;if(ln)ln.style.height=`${h}px`;if(canvas){canvas.height=h;drawWave(t)}
  };
  const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);document.body.classList.remove('resizing-track-height');markDirty(80)};
  window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
}
const NOTE_PC={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11};
const SHARP_NOTES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],FLAT_NOTES=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
function transposeNoteName(note,shift){const pc=NOTE_PC[note];if(pc===undefined)return note;const names=note.includes('b')?FLAT_NOTES:SHARP_NOTES;return names[(pc+Math.round(Number(shift||0))+120)%12]}
function transposeChordLabel(label,shift){const n=Math.round(Number(shift||0));if(!n)return label;const m=String(label||'').match(/^([A-G](?:#|b)?)(.*)$/);if(!m)return label;let suffix=m[2].replace(/\/([A-G](?:#|b)?)/g,(_,x)=>'/'+transposeNoteName(x,n));return transposeNoteName(m[1],n)+suffix}
function effectiveProjectKey(){const key=String(current?.key||'');const m=key.match(/^\s*([A-G](?:#|b)?)(.*)$/);return m?transposeNoteName(m[1],current?.pitch_semitones||0)+m[2]:key}

function metronomeTrackModeLabel(t){
  if(t?.type!=='click')return '';
  const mode=String(current?.metronome_mode||'fixed').toLowerCase();
  const sound=isAudioMetronome(t)?' · '+metronomeSoundLabel(t):'';
  if(mode==='adaptive')return tr('Adaptive metronome','Metronomo adattivo')+sound;
  if(mode==='zones')return tr('Zone metronome','Metronomo a zone')+sound;
  return tr('Standard metronome','Metronomo standard')+sound;
}
function trackHead(t,i){
  const color=t.color||TRACK_COLORS[i%TRACK_COLORS.length],anySolo=current.tracks.some(x=>x.solo),inaudible=t.mute||(anySolo&&!t.solo);
  const audioMode=t.channels===2?'STEREO':(t.channels===1?'MONO':(t.channel_layout?String(t.channel_layout).toUpperCase():''));
  const height=trackHeightPx(t);
  return `<div class="track-head ${selectedTrackIdSet.has(t.id)?'selected':''} ${t.id===selectedTrackId?'primary-selected':''} ${inaudible?'audibly-muted':''}" id="head-${t.id}" data-track-context-id="${t.id}" style="--track-color:${color};height:${height}px" onclick="selectTrack('${t.id}',event)" oncontextmenu="openTrackContextMenu(event,'${t.id}')" ondragover="trackDragOver(event,'${t.id}')" ondrop="dropTrack(event,'${t.id}')">
    <div class="track-color"></div>
    <div class="track-num">${i+1}</div>
    <div class="track-info">
      <div class="track-title-row">
        <input class="track-name model-input" data-i="${i}" data-k="name" value="${esc(t.name)}" title="Rinomina traccia" onchange="renameTrackInline('${t.id}',this.value)">
        <span class="track-type">${esc(t.type)}${audioMode?` · ${esc(audioMode)}`:''}</span>
      </div>
      <div class="track-buttons">
        <span class="track-drag-handle" draggable="true" title="Trascina per riordinare" ondragstart="event.stopPropagation();beginTrackDrag(event,'${t.id}')" ondragend="endTrackDrag()" onclick="event.stopPropagation()">⋮⋮</span>
        <input class="track-color-picker" type="color" value="${color}" title="Colore traccia" onclick="event.stopPropagation()" onchange="event.stopPropagation();setTrackColor('${t.id}',this.value)">
        <button class="tiny-btn" title="Rinomina traccia" onclick="event.stopPropagation();renameTrack('${t.id}')">✎</button>
        <button data-mute-track="${t.id}" class="tiny-btn mute ${t.mute?'on':''}" onclick="event.stopPropagation();toggleBool(this,'${t.id}','mute')">M</button>
        <button data-solo-track="${t.id}" class="tiny-btn solo ${t.solo?'on':''}" onclick="event.stopPropagation();toggleBool(this,'${t.id}','solo')">S</button>
        <button class="tiny-btn preview" onclick="event.stopPropagation();previewTrack('${t.id}')">▶</button>
        <button class="tiny-btn track-more-menu" type="button" title="Menu traccia" aria-label="Apri menu contestuale di ${esc(t.name)}" onclick="event.stopPropagation();openTrackContextMenu(event,'${t.id}')">⋯</button>
        <input class="track-mini-slider track-volume-range" data-volume-track="${t.id}" type="range" min="-60" max="12" step="0.5" value="${t.volume_db}" oninput="setTrackVolume('${t.id}',this.value)">
        <input class="track-db-input volume-number" id="db-${t.id}" data-volume-number="${t.id}" type="number" min="-60" max="12" step="0.1" value="${Number(t.volume_db).toFixed(1)}" oninput="setTrackVolume('${t.id}',this.value)" aria-label="Volume ${esc(t.name)} in dB" title="Volume in dB">
      </div>
      <div class="track-delay-row ${projectIsMta()?'has-mta-slot':''}" onclick="event.stopPropagation()">
        ${projectIsMta()?`<label class="track-mta-slot"><span>MTA Slot</span><select aria-label="MTA Slot ${esc(t.name)}" onchange="setTrackMtaSlot('${t.id}',this.value)"><option value="">Auto</option>${Array.from({length:mtaSlotLimit()},(_,n)=>`<option value="${n+1}" ${Number(t.mta_slot)===n+1?'selected':''}>${n+1}</option>`).join('')}</select></label>`:''}
        <label for="track-delay-${t.id}">${esc(tr('Delay','Ritardo'))}</label>
        <input id="track-delay-${t.id}" class="track-delay-input" data-delay-track="${t.id}" type="${trackDelayUnit(t)==='bars_beats'?'text':'number'}" step="${trackDelayUnit(t)==='ms'?'1':'0.001'}" value="${trackDelayInputValue(t)}" onkeydown="if(event.key==='Enter'){this.blur()}" onchange="setTrackDelayFromInput('${t.id}',this.value)" title="${esc(tr('Track delay (positive or negative)','Ritardo traccia (positivo o negativo)'))}">
        <select class="track-delay-unit" aria-label="${tr('Track delay unit','Unità delay traccia')}" onchange="setTrackDelayUnit('${t.id}',this.value)">${delayUnitOptions(trackDelayUnit(t))}</select>
      </div>
      ${t.type==='click'?`<div class="track-metronome-kind" title="${esc(metronomeTrackModeLabel(t))}" aria-label="${esc(metronomeTrackModeLabel(t))}">${esc(metronomeTrackModeLabel(t))}</div>`:''}
    </div>
    <div class="track-height-resizer" title="Trascina per modificare l'altezza della traccia" onpointerdown="beginTrackHeightResize(event,'${t.id}')"></div>
  </div>`;
}
function closeTrackContextMenu(){
  const menu=$('#trackContextMenu');
  if(menu)menu.remove();
}
async function duplicateTrack(id){
  if(!current)return;
  const pid=current.id;
  try{
    await save();
    if(current?.id!==pid)return;
    const result=await api(`/api/projects/${encodeURIComponent(pid)}/tracks/${encodeURIComponent(id)}/duplicate`,{method:'POST'});
    if(current?.id!==pid)return;
    current=result.project;selectedTrackId=result.track_id;selectedTrackIdSet=new Set([result.track_id]);
    render();toast('Traccia duplicata');
  }catch(e){toast('Duplicazione fallita: '+e.message)}
}
let bouncePending=false;
async function bounceToTrack(id=null){
  if(!current||bouncePending)return;
  const pid=current.id;bouncePending=true;
  try{
    await save();if(current?.id!==pid)return;
    const route=id?`/api/projects/${pid}/tracks/${id}/bounce`:`/api/projects/${pid}/bounce`;
    showUtilityModal(tr('Bounce to track','Bounce su traccia'),`<p role="status">${tr('Rendering audio…','Rendering audio…')}</p>`);
    const accepted=await api(route,{method:'POST'});
    let job;
    do{
      await new Promise(resolve=>setTimeout(resolve,600));
      job=await api('/api/media-jobs/'+accepted.bounce_job_id);
    }while(['queued','running'].includes(job.status));
    if(job.status!=='completed')throw Error(job.error||tr('Bounce failed','Bounce fallito'));
    await syncNativeProjectFile(pid,true);
    if(current?.id===pid){current=await api('/api/projects/'+pid);selectedTrackId=job.result.track_id;selectedTrackIdSet=new Set([selectedTrackId]);render();await refresh();}
    closeUtilityModal();toast(tr('Bounce added as a muted track','Bounce aggiunto come traccia muta'));
  }catch(e){closeUtilityModal();toast(tr('Bounce failed','Bounce fallito')+': '+e.message)}
  finally{bouncePending=false;}
}
function handleBounceShortcut(event){
  const el=event.target;
  if(event.defaultPrevented||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.key.toLowerCase()!=='b'||!current)return false;
  if(el?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]')||document.querySelector('.utility-backdrop:not(.hidden)'))return false;
  const track=trackById(selectedTrackId);if(!track)return false;
  event.preventDefault();event.stopPropagation();closeTrackContextMenu();void bounceToTrack(track.id);return true;
}
function openTrackContextMenuAt(id,clientX,clientY,fromTimeline=false){
  closeTrackContextMenu();
  const track=trackById(id);if(!track)return;
  if(!fromTimeline){timelineSelectionOnly=false;if(!selectedTrackIdSet.has(id)){selectedTrackIdSet=new Set([id])}
  selectedTrackId=id;refreshSelectedTrackInspector();
  $$('.track-head').forEach(el=>{const tid=el.id.replace(/^head-/,'');el.classList.toggle('selected',selectedTrackIdSet.has(tid));el.classList.toggle('primary-selected',tid===id)});}
  if(fromTimeline)timelineTargetTrackId=id;
  const stem=pluginInfo.stem_splitter||{};
  const disabled=stem.available?'':'disabled';
  const menu=document.createElement('div');
  menu.id='trackContextMenu';
  menu.className='track-context-menu';
  menu.setAttribute('role','menu');
  menu.tabIndex=-1;
  menu.innerHTML=`<details class="context-category" open><summary>${tr('Track','Traccia')}</summary><div role="group">
    ${metronomeSoundMenu(track)}
    ${timelineCreationMenu(id)}
    ${track.kind!=='midi'?`<button type="button" onclick="closeTrackContextMenu();openInsertProjectFileDialog('${id}')">＋ ${tr('Insert project file in this track…','Inserisci file del progetto nella traccia…')}</button><button type="button" ${timelineClipboard?.parts?.length?'':'disabled'} onclick="closeTrackContextMenu();pasteTimelineSelection('${id}')">${tr('Paste segments here','Incolla segmenti qui')}</button>`:''}
    <button type="button" aria-keyshortcuts="Control+A Meta+A" onclick="closeTrackContextMenu();${fromTimeline?'selectAllTimelineSegments()':'selectAllTracks()'}">☑ <span>${fromTimeline?tr('Select all timeline segments','Seleziona tutti i segmenti della timeline'):tr('Select all tracks','Seleziona tutte le tracce')}</span><kbd class="context-shortcut">Ctrl/⌘ A</kbd></button>
    ${timelineTool==='split'?`<button type="button" aria-keyshortcuts="S" onclick="closeTrackContextMenu();splitSelectedTracksAt(playCursorMs)">✂ <span>${tr('Split selected segments at transport','Dividi segmenti selezionati alla posizione del transport')}</span><kbd class="context-shortcut">S</kbd></button>`:''}
    ${fromTimeline?`<button type="button" ${timelineJoinPair()?'':'disabled'} onclick="closeTrackContextMenu();joinSelectedTimelineSegments()">⋈ ${tr('Join adjacent segments','Unisci segmenti adiacenti')}</button>`:''}
    ${track.kind==='midi'?`<button type="button" onclick="closeTrackContextMenu();openMidiEditor('${id}')">♬ <span>${tr('MIDI / VST instrument','MIDI / Strumento VST')}</span></button>`:''}
    <button type="button" onclick="closeTrackContextMenu();duplicateTrack('${id}')">⧉ <span>Duplica traccia</span></button>
    <button type="button" onclick="closeTrackContextMenu();renameTrack('${id}')">✎ <span>Rinomina</span></button>
    <button type="button" aria-keyshortcuts="B" onclick="closeTrackContextMenu();bounceToTrack('${id}')">⇥ <span class="context-menu-label">${tr('Bounce to track','Bounce su traccia')}</span><kbd class="context-shortcut">B</kbd></button>
    </div></details><details class="context-category"><summary>${tr('Audio and AI','Audio e AI')}</summary><div role="group">
    <button type="button" ${disabled} onclick="closeTrackContextMenu();openTrackStemWorkflow('${id}')">▥ <span>Separa</span></button>
    ${['audio','midi'].includes(track.kind)?`<button type="button" onclick="closeTrackContextMenu();openMtaArranger('${id}')">▦ <span>${tr('Arrange from guide','Arrangia da guida')}</span></button>`:''}
    <button type="button" onclick="closeTrackContextMenu();openAiRemixPanel('${id}')">✧ <span>AI Arranger / Remix · traccia</span></button>
    <button type="button" onclick="closeTrackContextMenu();openSampleEditor('${id}')">⌁ <span>Editor waveform / campioni</span></button>
    <button type="button" onclick="closeTrackContextMenu();openTrackMatchDialog('${id}')">♬ <span>Allinea BPM e tonalità…</span></button>
    <button type="button" onclick="closeTrackContextMenu();recalculateBpmFromTrack('${id}')">♩ <span>Ricalcola BPM da questa traccia</span></button>


    <button type="button" onclick="closeTrackContextMenu();openTextAnalysisChooser('${id}','lyrics')">≡ <span>Estrai lyrics</span></button>
    <button type="button" onclick="closeTrackContextMenu();openTextAnalysisChooser('${id}','chords')">♬ <span>Estrai chords</span></button>
    <button type="button" onclick="closeTrackContextMenu();extractMarkersFromTrack('${id}')">⚑ <span>Estrai marker</span></button>
    </div></details><details class="context-category"><summary>${tr('Tempo and annotations','Tempo e annotazioni')}</summary><div role="group">
    <button type="button" onclick="closeTrackContextMenu();openMetronomeSettings(playCursorMs)">♩ <span>${tr('Insert metronome at transport position','Inserisci metronomo dalla posizione del transport')}</span></button>
    ${(track.type==='click'||isGeneratedChordsTrack(track))?`<button type="button" aria-keyshortcuts="r" onclick="closeTrackContextMenu();refreshGeneratedTrackFromContext('${id}')">⟳ <span class="context-menu-label">${tr('Regenerate track','Rigenera traccia')}</span><kbd class="context-shortcut">R</kbd></button>`:''}
    ${!(track.type==='click'||isGeneratedChordsTrack(track))&&(current.tracks||[]).some(t=>t.type==='click')?`<button type="button" onclick="closeTrackContextMenu();updateMetronomeFromAudioTrack('${id}')">♩ <span>Aggiorna metronomo</span></button>`:''}
    <button type="button" onclick="closeTrackContextMenu();openTrackDelayDialog('${id}')">↔ <span>Delay / anticipo traccia…</span></button>
    <button type="button" onclick="closeTrackContextMenu();addTimelineChordAtPlayhead()">♬ <span class="context-menu-label">Aggiungi chord</span><kbd class="context-shortcut">C</kbd></button>
    <button type="button" onclick="closeTrackContextMenu();addTimelineMarkerAtPlayhead()">⚑ <span class="context-menu-label">Aggiungi marker</span><kbd class="context-shortcut">M</kbd></button>
    </div></details><details class="context-category"><summary>${tr('Delete','Elimina')}</summary><div role="group">
    <button type="button" class="danger" onclick="closeTrackContextMenu();deleteSelection(true)">⌫ <span>Delete selected range</span></button>
    <button type="button" class="danger" onclick="closeTrackContextMenu();deleteTracksByIds(['${id}'])">× <span>Rimuovi</span></button>
    </div></details>
  `;
  menu.addEventListener('keydown',event=>{
    if(['Enter',' ','ArrowLeft','ArrowRight'].includes(event.key)){
      event.stopPropagation();
      const category=event.target.closest?.('details.context-category');
      if(category&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();category.open=event.key==='ArrowRight';}
    }
  });
  document.body.appendChild(menu);
  menu.focus({preventScroll:true});
  const pad=8,r=menu.getBoundingClientRect();
  const x=Number.isFinite(Number(clientX))?Number(clientX):window.innerWidth/2;
  const y=Number.isFinite(Number(clientY))?Number(clientY):window.innerHeight/2;
  menu.style.left=`${Math.max(pad,Math.min(x,window.innerWidth-r.width-pad))}px`;
  menu.style.top=`${Math.max(pad,Math.min(y,window.innerHeight-r.height-pad))}px`;
}
function openTrackContextMenu(event,id){
  event?.preventDefault?.();event?.stopPropagation?.();
  let x=event?.clientX,y=event?.clientY;
  if((!x&&!y)&&event?.currentTarget?.getBoundingClientRect){const b=event.currentTarget.getBoundingClientRect();x=b.right;y=b.bottom}
  openTrackContextMenuAt(id,x,y,!!event?.currentTarget?.closest?.('#timelinePane'));
}

async function syncMetronomeToTrack(id){
  const track=trackById(id);if(!track)return;
  try{
    toast(`Sincronizzazione metronomo con ${track.name}…`);
    const result=await api(`/api/projects/${current.id}/tracks/${id}/sync-metronome`,{method:'POST'});
    current=result.project;
    render();markDirty(0);
    const sign=Number(result.delta_ms)>=0?'+':'';
    toast(`Metronomo sincronizzato: ${sign}${Number(result.delta_ms)} ms`);
  }catch(e){toast(e.message||'Sincronizzazione metronomo fallita')}
}
function trackDelayUnit(track){return track?.delay_unit||(musicalTransportMode()?'beats':'ms')}
function trackDelayGrid(track=null){const anchor=Math.min(...(track?.clips||[]).map(c=>Number(c.timeline_start_ms||0)),Infinity);return MtaTimelineRules.gridAt(current||{},Number.isFinite(anchor)?anchor:playCursorMs||0)}
function delayMsFromUnit(value,unit,track=null){
  if(unit==='quarters')unit='beats';
  if(!['ms','beats','bars','bars_beats'].includes(unit))return NaN;
  const grid=trackDelayGrid(track);let beats;
  if(unit==='bars_beats'){const match=String(value).trim().match(/^([+-]?)(\d+):([0-9]+(?:[.,][0-9]+)?)$/);if(!match)return NaN;const part=Number(match[3].replace(',','.'));if(part>=grid.beats)return NaN;beats=(Number(match[2])*grid.beats+part)*(match[1]==='-'?-1:1)}
  else{const n=Number(String(value).replace(',','.'));if(!Number.isFinite(n))return NaN;if(unit==='ms')return Math.round(n);beats=n*(unit==='bars'?grid.beats:1)}
  return Math.round(beats*60000/Math.max(1,grid.bpm));
}
function delayValueFromMs(ms,unit,track=null){
  if(unit==='quarters')unit='beats';
  if(unit==='ms')return Number(ms);const grid=trackDelayGrid(track),beats=Number(ms)*grid.bpm/60000;
  if(unit==='bars_beats'){const value=Math.round(Math.abs(beats)*1000)/1000,bars=Math.floor(value/grid.beats),rest=Math.round((value-bars*grid.beats)*1000)/1000;return `${beats<0?'-':''}${bars}:${rest}`}
  return unit==='bars'?beats/grid.beats:beats;
}
function delayUnitOptions(value){return [['ms','ms'],['beats',tr('Beats','Battiti')],['bars',tr('Bars','Misure')],['bars_beats',tr('Bars:Beats','Misure:Beats')]].map(([k,label])=>`<option value="${k}" ${value===k?'selected':''}>${label}</option>`).join('')}
function setTrackDelayUnit(id,unit){const track=trackById(id);if(!track||!['ms','beats','bars','bars_beats'].includes(unit))return;track.delay_unit=unit;markDirty();render()}
function trackDelayInputValue(track){const unit=trackDelayUnit(track),value=delayValueFromMs(trackDelayMs(track),unit,track);return typeof value==='string'?value:String(Math.round(value*1000)/1000)}
async function setTrackDelayFromInput(id,value){
  const track=trackById(id);if(!track)return;
  const ms=delayMsFromUnit(value,trackDelayUnit(track),track);
  if(!String(value).trim()||!Number.isFinite(ms)){
    toast(tr('Invalid delay: use a signed value, or bars:beats with zero-based beats','Delay non valido: usa un valore con segno oppure misure:beats con beats da zero'));
    const input=$(`[data-delay-track="${id}"]`);if(input)input.value=trackDelayInputValue(track);return;
  }
  await setTrackDelay(id,value,trackDelayUnit(track));
}
function updateTrackDelayUnitDisplay(){
  $$('.track-delay-row').forEach(row=>{const input=row.querySelector('[data-delay-track]');if(!input)return;const track=trackById(input.dataset.delayTrack);if(!track)return;const unit=trackDelayUnit(track);input.type=unit==='bars_beats'?'text':'number';input.step=unit==='ms'?'1':'0.001';input.value=trackDelayInputValue(track);const selector=row.querySelector('.track-delay-unit');if(selector)selector.value=unit});
}
function openTrackDelayDialog(id){
 const track=trackById(id);if(!track)return;const unit=trackDelayUnit(track),grid=trackDelayGrid(track);
 showUtilityModal(tr('Track delay / advance','Delay / anticipo traccia'),`<div class="form-grid"><b>${esc(track.name)}</b><p>${tr('Positive = delay, negative = advance. Bars:beats is a duration starting at 0:0, e.g. 1:2 = one bar plus two beats.','Positivo = ritardo, negativo = anticipo. Misure:beats è una durata da 0:0, ad esempio 1:2 = una misura più due beats.')}</p><label>${tr('Unit','Unità')}<select id="trackDelayUnit" onchange="trackDelayUnitChanged('${esc(id)}')">${delayUnitOptions(unit)}</select></label><label>${tr('Value','Valore')}<input id="trackDelayValue" type="${unit==='bars_beats'?'text':'number'}" value="${trackDelayInputValue(track)}" step="${unit==='ms'?'1':'0.001'}" oninput="updateTrackDelayComputed('${esc(id)}')"></label><p>${tr('Grid at track start','Griglia all’inizio della traccia')}: ${grid.bpm} BPM · ${grid.signature}. <b id="trackDelayComputed">${trackDelayMs(track)} ms</b></p><button onclick="applyTrackDelayDialog('${esc(id)}')">${tr('Apply','Applica')}</button><button onclick="setTrackDelay('${esc(id)}',0,'ms')">${tr('Reset','Azzera')}</button></div>`);
}
function trackDelayUnitChanged(id){const track=trackById(id);if(!track)return;const unit=$('#trackDelayUnit').value,input=$('#trackDelayValue');input.type=unit==='bars_beats'?'text':'number';input.step=unit==='ms'?'1':'0.001';input.value=delayValueFromMs(trackDelayMs(track),unit,track);updateTrackDelayComputed(id)}
function updateTrackDelayComputed(id){const ms=delayMsFromUnit($('#trackDelayValue')?.value||0,$('#trackDelayUnit')?.value||'ms',trackById(id));const el=$('#trackDelayComputed');if(el)el.textContent=Number.isFinite(ms)?`${ms>=0?'+':''}${ms} ms`:tr('Invalid value','Valore non valido')}
async function applyTrackDelayDialog(id){const unit=$('#trackDelayUnit')?.value||'ms',value=$('#trackDelayValue')?.value||0;const track=trackById(id);if(!Number.isFinite(delayMsFromUnit(value,unit,track)))return toast(tr('Invalid delay','Delay non valido'));track.delay_unit=unit;markDirty();await setTrackDelay(id,value,unit)}
async function setTrackDelay(id,value,unit='ms'){
  const ms=delayMsFromUnit(value,unit,trackById(id));
  if(!Number.isFinite(ms))return toast(tr('Invalid delay','Delay non valido'));
  try{
    await flushAutosave();
    const result=await api(`/api/projects/${current.id}/tracks/${id}/delay`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({delay_ms:ms})});
    current=result.project;clearPlaybackWarmCache();closeUtilityModal();render();markDirty(0);timingAudioChanged([id]);
    toast(ms?`Offset traccia impostato a ${ms>=0?'+':''}${ms} ms`:'Offset traccia azzerato');
  }catch(e){toast(e.message||'Impostazione offset fallita')}
}

const TRACK_CONTEXT_LONG_PRESS_MS=600,TRACK_CONTEXT_MOVE_PX=12;
let trackContextPress=null,trackContextSuppressClickUntil=0;
function cancelTrackContextLongPress(){
  if(trackContextPress?.timer)clearTimeout(trackContextPress.timer);
  trackContextPress=null;
}
function trackContextPointerDown(event){
  if(event.pointerType!=='touch'&&event.pointerType!=='pen')return;
  const target=event.target.closest?.('[data-track-context-id]');
  if(!target||event.target.closest?.('button,input,select,textarea,a,[draggable="true"]'))return;
  cancelTrackContextLongPress();
  const state={pointerId:event.pointerId,id:target.dataset.trackContextId,x:event.clientX,y:event.clientY,target,timer:null};
  state.timer=setTimeout(()=>{
    if(trackContextPress!==state)return;
    trackContextSuppressClickUntil=Date.now()+800;
    if(navigator.vibrate)navigator.vibrate(12);
    openTrackContextMenuAt(state.id,state.x,state.y,!!state.target.closest?.('#timelinePane'));
    trackContextPress=null;
  },TRACK_CONTEXT_LONG_PRESS_MS);
  trackContextPress=state;
}
function trackContextPointerMove(event){
  const state=trackContextPress;if(!state||state.pointerId!==event.pointerId)return;
  if(Math.hypot(event.clientX-state.x,event.clientY-state.y)>TRACK_CONTEXT_MOVE_PX)cancelTrackContextLongPress();
}
function trackContextPointerEnd(event){
  if(trackContextPress?.pointerId===event.pointerId)cancelTrackContextLongPress();
}
document.addEventListener('pointerdown',trackContextPointerDown,{passive:true});
document.addEventListener('pointermove',trackContextPointerMove,{passive:true});
document.addEventListener('pointerup',trackContextPointerEnd,{passive:true});
document.addEventListener('pointercancel',trackContextPointerEnd,{passive:true});
document.addEventListener('click',event=>{
  if(Date.now()<trackContextSuppressClickUntil&&event.target.closest?.('[data-track-context-id]')){event.preventDefault();event.stopPropagation()}
},true);
function textModelCatalog(){return pluginInfo.text_models||{lyrics:{models:[]},chords:{engines:[],models:[]}}}
function currentExtractionRange(){const [a,b]=selectionBounds();return b-a>=2?{start_ms:a,end_ms:b,duration_ms:b-a}:null}
function extractionRangeHtml(){const r=currentExtractionRange();if(!r)return '<div class="workflow-note">Nessun intervallo selezionato: verrà analizzata l’intera traccia.</div>';return `<div class="workflow-note selected-analysis-range"><b>Solo intervallo selezionato</b> · ${lyricsChordsEditorPosition(r.start_ms)} → ${lyricsChordsEditorPosition(r.end_ms)}</div><div class="hint">È presente una Range attiva: l’analisi è vincolata a questa porzione e sostituirà soltanto Lyrics/Chords dentro l’intervallo; gli eventi prima e dopo resteranno invariati.</div>`}
function openTextAnalysisChooser(id,kind){
  const cat=textModelCatalog(),track=trackById(id);if(!track)return toast('Traccia non trovata');
  if(kind==='lyrics'){const c=cat.lyrics||{},opts=(c.models||[]).map(m=>`<option value="${esc(m.id)}" ${m.id===c.default_model?'selected':''}>${esc(m.display_name)} · ${m.installed?'installato':(c.storage==='local'?'download locale':'download server')}</option>`).join('');showUtilityModal('Estrai lyrics',`<div class="form-grid"><p><b>Motore:</b> OpenAI Whisper</p><label>Modello<select id="textAnalysisChoice">${opts}</select></label><label class="workflow-check"><input id="lyricsAdvancedAlignment" type="checkbox"> Allineamento avanzato parola / sillaba</label>${extractionRangeHtml()}<p class="hint">Pipeline opzionale: Whisper → word timestamps → forced alignment acustico → suddivisione sillabica → timeline MTA. Migliora il posizionamento di lyrics e chords. Se esiste una Range selezionata, viene analizzata automaticamente ed esclusivamente quella porzione; altrimenti l’intera traccia. Il testo parziale non viene mostrato durante la generazione per evitare duplicati o frasi spezzate.</p><p class="hint">Il modello viene scaricato on-demand (download modello al primo uso) e conservato ${c.storage==='local'?'localmente nell’app nativa':'sul server'}.</p><div class="workflow-note warning"><b>Attenzione:</b> l’estrazione può richiedere molto tempo. La durata dipende dalla lunghezza della traccia, dal modello scelto e dall’hardware CPU/GPU disponibile. Durante l’analisi evita di chiudere l’app o interrompere il dispositivo.</div><div class="form-actions"><button class="utility-btn secondary model-download-btn" type="button" onclick="downloadTextAnalysisSelection('lyrics')">Scarica modello</button><button class="utility-btn primary accent" type="button" onclick="startTrackTextAnalysis('${esc(id)}','lyrics',$('#textAnalysisChoice').value)">Estrai lyrics</button></div></div>`);return}
  const c=cat.chords||{},models=Object.fromEntries((c.models||[]).map(x=>[x.id,x])),opts=(c.engines||[]).map(e=>{const m=models[e.model_id]||{};let state;if(e.model_id)state=m.download_available===false&&!m.installed?'checkpoint da configurare':e.license_mode==='disabled'?'autorizzazione richiesta':m.installed?'modello installato':(c.storage==='local'?'modello scaricabile localmente':'modello scaricabile sul server');else if(e.id==='chordino'){const r=e.runtime||{};const reason={ 'chordino-plugin-missing':'host Vamp presente · plugin Chordino non rilevato','vamp-host-missing':'host Vamp incluso non trovato nel bundle','vamp-host-failed':'host Vamp trovato ma non avviabile'}[r.reason]||'runtime Chordino non disponibile';state=e.available?`nessun modello AI · Chordino incluso (${r.host_kind||'Vamp host'} · ${r.host||'bundle'})`:`${reason}${r.host?` · ${r.host}`:''}`;}else state='nessun modello AI richiesto';return `<option value="${esc(e.id)}" ${e.id===c.default_engine?'selected':''} ${e.available?'':'disabled'}>${esc(e.display_name)} · ${esc(state)}</option>`}).join(''),presets=(c.presets||[]).map(x=>`<option value="${esc(x.id)}">${esc(x.display_name)}</option>`).join('');showUtilityModal('Estrai chords',`<div class="form-grid chord-extraction-config"><p><b>Motore che verrà usato:</b> <span id="chordEngineLabel"></span></p><label>Motore / modello<select id="textAnalysisChoice" onchange="updateChordEngineDisclosure()">${opts}</select></label><div id="chordEngineDisclosure" class="workflow-note"></div>${extractionRangeHtml()}<label>Profilo del risultato<select id="chordPipelinePreset" onchange="applyChordPipelinePreset(this.value)">${presets}</select></label><div id="chordPresetDescription" class="hint"></div><label>Sensibilità ai cambi accordo <span id="chordSensitivityValue">45</span>/100<input id="chordSensitivity" type="range" min="0" max="100" step="1" value="45" oninput="$('#chordSensitivityValue').textContent=this.value"></label><div class="workflow-note"><b>Meno sensibilità</b> = meno accordi, segmenti più lunghi e maggiore soppressione dei transitori. <b>Più sensibilità</b> = segue cambi armonici più brevi.</div><details class="workflow-note"><summary><b>Pipeline avanzata / stadi opzionali</b></summary><div class="form-grid compact"><label class="workflow-check"><input id="chordHarmonicRefinement" type="checkbox"> Refinement chroma armonica</label><label class="workflow-check"><input id="chordDetectSevenths" type="checkbox"> 7 / maj7 / m7</label><label class="workflow-check"><input id="chordDetectSus" type="checkbox"> sus2 / sus4</label><label class="workflow-check"><input id="chordDetectDimAug" type="checkbox"> dim / aug</label><label class="workflow-check"><input id="chordDetectSlashBass" type="checkbox"> Inversioni / slash bass</label><label class="workflow-check"><input id="chordTemporalSmoothing" type="checkbox"> Stabilizzazione temporale</label><label class="workflow-check"><input id="chordBeatSync" type="checkbox"> Quantizza cambi ai beat del progetto</label><label>Durata minima accordo (ms)<input id="chordMinDuration" type="number" min="0" max="10000" step="100" value="1800"></label><label>Massimo cambi/minuto<input id="chordMaxChanges" type="number" min="0" max="240" step="1" value="24"></label></div></details><div class="workflow-note warning">l’analisi degli accordi può richiedere molto tempo, soprattutto con modelli AI o ensemble.</div><div class="workflow-note warning"><b>Suggerimento:</b> per una progressione leggibile usa Songbook/Stabile. “Solo recognizer / Raw” salta refinement e filtri MTA; è utile per confrontare il risultato originale del motore.</div><div class="form-actions"><button class="utility-btn secondary model-download-btn" type="button" onclick="downloadTextAnalysisSelection('chords')">Scarica modello selezionato</button><button class="utility-btn primary accent" type="button" onclick="startTrackTextAnalysis('${esc(id)}','chords',$('#textAnalysisChoice').value)">Estrai chords</button></div></div>`);updateChordEngineDisclosure();restoreChordExtractionSettings()}
const CHORD_EXTRACTION_SETTINGS_KEY='mta.chordExtractionSettings.v1';
function defaultChordExtractionSettings(){return {engine:'mta-chromagram',preset:'balanced',sensitivity:45,harmonic_refinement:true,detect_sevenths:true,detect_sus:true,detect_dim_aug:true,detect_slash_bass:true,temporal_smoothing:true,beat_sync:false,min_chord_ms:1100,max_changes_per_minute:36}}
function loadChordExtractionSettings(){const defaults=defaultChordExtractionSettings();try{const saved=JSON.parse(MtaPreferences.getItem(CHORD_EXTRACTION_SETTINGS_KEY)||'null');if(!saved||typeof saved!=='object')return defaults;const migrated={...defaults,...saved};if(migrated.preset==='default-complete')migrated.preset='balanced';return migrated}catch(e){return defaults}}
function captureChordExtractionSettings(){const val=(sel,def='')=>$(sel)?.value??def,check=sel=>!!$(sel)?.checked;return {engine:val('#textAnalysisChoice','mta-chromagram'),preset:val('#chordPipelinePreset','balanced'),sensitivity:Number(val('#chordSensitivity','45')),harmonic_refinement:check('#chordHarmonicRefinement'),detect_sevenths:check('#chordDetectSevenths'),detect_sus:check('#chordDetectSus'),detect_dim_aug:check('#chordDetectDimAug'),detect_slash_bass:check('#chordDetectSlashBass'),temporal_smoothing:check('#chordTemporalSmoothing'),beat_sync:check('#chordBeatSync'),min_chord_ms:Number(val('#chordMinDuration','1100')),max_changes_per_minute:Number(val('#chordMaxChanges','36'))}}
function saveChordExtractionSettings(){try{MtaPreferences.setItem(CHORD_EXTRACTION_SETTINGS_KEY,JSON.stringify(captureChordExtractionSettings()))}catch(e){}}
function applyChordExtractionSettings(settings){const s={...defaultChordExtractionSettings(),...(settings||{})},engine=$('#textAnalysisChoice'),preset=$('#chordPipelinePreset');if(engine){const requested=[...engine.options].find(o=>o.value===s.engine&&!o.disabled);const fallback=[...engine.options].find(o=>o.value==='mta-chromagram'&&!o.disabled)||[...engine.options].find(o=>!o.disabled);if(requested||fallback)engine.value=(requested||fallback).value}if(preset){const option=[...preset.options].find(o=>o.value===s.preset)||[...preset.options].find(o=>o.value==='balanced');if(option)preset.value=option.value}const set=(sel,v)=>{const el=$(sel);if(el)el.checked=!!v};if($('#chordSensitivity')){$('#chordSensitivity').value=String(Math.max(0,Math.min(100,Number(s.sensitivity)||45)));$('#chordSensitivityValue').textContent=$('#chordSensitivity').value}set('#chordHarmonicRefinement',s.harmonic_refinement);set('#chordDetectSevenths',s.detect_sevenths);set('#chordDetectSus',s.detect_sus);set('#chordDetectDimAug',s.detect_dim_aug);set('#chordDetectSlashBass',s.detect_slash_bass);set('#chordTemporalSmoothing',s.temporal_smoothing);set('#chordBeatSync',s.beat_sync);if($('#chordMinDuration'))$('#chordMinDuration').value=String(Math.max(0,Number(s.min_chord_ms)||0));if($('#chordMaxChanges'))$('#chordMaxChanges').value=String(Math.max(0,Number(s.max_changes_per_minute)||0));updateChordEngineDisclosure();const spec=chordPipelinePresetSpec(preset?.value||s.preset);if($('#chordPresetDescription'))$('#chordPresetDescription').textContent=spec.description||''}
function restoreChordExtractionSettings(){applyChordExtractionSettings(loadChordExtractionSettings())}
function chordPipelinePresetSpec(id){const normalized=id==='default-complete'?'balanced':id;return (textModelCatalog().chords?.presets||[]).find(x=>x.id===normalized)||{id:'balanced',sensitivity:45,harmonic_refinement:true,detect_sevenths:true,detect_sus:true,detect_dim_aug:true,detect_slash_bass:true,temporal_smoothing:true,beat_sync:false,min_chord_ms:1100,max_changes_per_minute:36}}
function applyChordPipelinePreset(id){const p=chordPipelinePresetSpec(id);if($('#chordPresetDescription'))$('#chordPresetDescription').textContent=p.description||'';const set=(sel,v)=>{const el=$(sel);if(el)el.checked=!!v};if($('#chordSensitivity')){$('#chordSensitivity').value=p.sensitivity??25;$('#chordSensitivityValue').textContent=$('#chordSensitivity').value}set('#chordHarmonicRefinement',p.harmonic_refinement);set('#chordDetectSevenths',p.detect_sevenths);set('#chordDetectSus',p.detect_sus);set('#chordDetectDimAug',p.detect_dim_aug);set('#chordDetectSlashBass',p.detect_slash_bass);set('#chordTemporalSmoothing',p.temporal_smoothing);set('#chordBeatSync',p.beat_sync);if($('#chordMinDuration'))$('#chordMinDuration').value=p.min_chord_ms??0;if($('#chordMaxChanges'))$('#chordMaxChanges').value=p.max_changes_per_minute??0}
function chordPipelineQuery(){const val=(sel,def='')=>$(sel)?.value??def,check=sel=>!!$(sel)?.checked;return [`preset=${encodeURIComponent(val('#chordPipelinePreset','balanced'))}`,`sensitivity=${encodeURIComponent(val('#chordSensitivity','45'))}`,`harmonic_refinement=${check('#chordHarmonicRefinement')}`,`detect_sevenths=${check('#chordDetectSevenths')}`,`detect_sus=${check('#chordDetectSus')}`,`detect_dim_aug=${check('#chordDetectDimAug')}`,`detect_slash_bass=${check('#chordDetectSlashBass')}`,`temporal_smoothing=${check('#chordTemporalSmoothing')}`,`beat_sync=${check('#chordBeatSync')}`,`min_chord_ms=${encodeURIComponent(val('#chordMinDuration','1100'))}`,`max_changes_per_minute=${encodeURIComponent(val('#chordMaxChanges','36'))}`]}
function updateChordEngineDisclosure(){const c=textModelCatalog().chords||{},id=$('#textAnalysisChoice')?.value,e=(c.engines||[]).find(x=>x.id===id),m=(c.models||[]).find(x=>x.id===e?.model_id),models=Object.fromEntries((c.models||[]).map(x=>[x.id,x]));if($('#chordEngineLabel'))$('#chordEngineLabel').textContent=e?.display_name||id||'—';let html='';if(e?.profile==='stable')html='<b>Songbook / Stable:</b> priorità Madmom Deep Chroma + CRF (major/minor e transizioni regolarizzate), poi Chordino/MTA come fallback. Pensato per una progressione leggibile con pochi falsi cambi.';else if(e?.profile==='fast')html='<b>Fast:</b> usa Chordino se disponibile, altrimenti MTA Chromagram; gli stadi successivi dipendono dal profilo pipeline scelto.';else if(e?.profile==='accurate')html=`<b>Accurate:</b> priorità ChordFormer → BTC-HCQT → Madmom → Chordino. ChordFormer: ${models.chordformer?.installed?'installato':'non installato'}; BTC-HCQT: ${models['btc-hcqt']?.installed?'installato':'non installato'}.`;else if(e?.profile==='maximum')html=`<b>Maximum accuracy:</b> ensemble dei recognizer disponibili (ChordFormer, BTC-HCQT, Chordino, Madmom) con voto pesato + bass-chroma/refinement. ChordFormer: ${models.chordformer?.installed?'installato':'non installato'}; BTC-HCQT: ${models['btc-hcqt']?.installed?'installato':'non installato'}.`;else if(e?.model_id)html=`Modello: <b>${esc(m?.display_name||e.model_id)}</b> · ${m?.installed?'installato':m?.download_available===false?esc(m.download_reason||'checkpoint da configurare'):'scaricabile dal gestore modelli'}${m?.license?`<br>Licenza/pesi: ${esc(m.license)}`:''}`;else html='Questo motore non richiede un modello AI scaricabile.';if($('#chordEngineDisclosure'))$('#chordEngineDisclosure').innerHTML=html}
async function downloadTextAnalysisSelection(kind){const cat=textModelCatalog(),choice=$('#textAnalysisChoice')?.value;try{let modelId=choice;if(kind==='chords'){const e=(cat.chords?.engines||[]).find(x=>x.id===choice);if(!e?.model_id)return toast('Il motore selezionato non richiede un modello');modelId=e.model_id}await startModelDownload(kind,modelId,async()=>{pluginInfo=await api('/api/plugins');toast(currentUser?.native_single_user?tr('Model downloaded locally','Modello scaricato localmente'):tr('Model downloaded on server','Modello scaricato sul server'));if(kind==='chords')updateChordEngineDisclosure()})}catch(e){toast(e.message)}}
async function startTrackTextAnalysis(id,kind,choice=''){
  if(!current)return;
  const track=trackById(id);if(!track)return toast('Traccia non trovata');
  const label=kind==='lyrics'?'Lyrics':'Chords';
  const startButton=$('#utilityBody .form-actions .primary');
  const cancelButton=$('#utilityBody .form-actions .secondary:not(.model-download-btn)');
  const previousStartText=startButton?.textContent||'';
  if(startButton){startButton.disabled=true;startButton.textContent='Preparazione…'}
  if(cancelButton)cancelButton.disabled=true;
  let status=$('#textAnalysisLaunchStatus');
  if(!status){status=document.createElement('div');status.id='textAnalysisLaunchStatus';status.className='workflow-note';$('#utilityBody .form-grid')?.appendChild(status)}
  if(status)status.textContent='Preparazione del progetto e verifica del modello…';
  const chordsBeforeExtraction=kind==='chords'?JSON.parse(JSON.stringify(current.chords||[])):null;
  try{
    await flushAutosave();
    if(status)status.textContent='Avvio del job di estrazione…';
    const param=kind==='lyrics'?'model':'engine';
    let query=[];if(choice)query.push(`${param}=${encodeURIComponent(choice)}`);if(kind==='lyrics'&&$('#lyricsAdvancedAlignment')?.checked)query.push('advanced_alignment=true');if(kind==='chords'){saveChordExtractionSettings();query.push(...chordPipelineQuery());}const range=currentExtractionRange();if(range){query.push(`range_start_ms=${range.start_ms}`,`range_end_ms=${range.end_ms}`)}const suffix=query.length?'?'+query.join('&'):'';
    const job=await api(`/api/projects/${current.id}/tracks/${id}/extract-${kind}-jobs${suffix}`,{method:'POST'});
    // Only now replace the chooser: the progress dialog is already backed by a real job.
    showMediaProgress(`Estrazione ${label}`,job.progress,job.message||'Job avviato','',job.id);
    pollMediaJob(job.id,`Estrazione ${label}`,async()=>{
      await reconcileAiProject(job.project_id);
      if(current?.id!==job.project_id)return;
      mixerMetaTab=kind;current.mixer_meta_tab=kind;
      // Render the freshly loaded timed-text state before persisting UI metadata.
      // collect() reads the hidden lyrics/chords fields; persisting before render
      // would overwrite newly extracted events with the stale pre-job DOM values.
      render();
      await persistCurrentProject(false);
      await syncNativeProjectFile(current.id,true);
      render();if(chordsBeforeExtraction)await refreshGeneratedChordsTrackForMutation(chordsBeforeExtraction,current.chords,'estrazione chords');toast(`${label} estratti e sincronizzati nel progetto`);
    });
  }catch(e){
    if(startButton){startButton.disabled=false;startButton.textContent=previousStartText||`Estrai ${kind}`}
    if(cancelButton)cancelButton.disabled=false;
    if(status)status.textContent='Avvio non riuscito: '+e.message;
    toast(e.message);
  }
}


function openTrackStemWorkflow(id){
  const track=trackById(id);if(!track)return toast('Traccia non trovata');
  const stem=pluginInfo.stem_splitter||{};if(!stem.available)return toast('Demucs non è disponibile in questo runtime');
  const profiles=stem.model_profiles||[],profileMap=Object.fromEntries(profiles.map(p=>[p.model,p]));
  const recommended=stem.recommended_model||(stem.models||['htdemucs_6s'])[0];
  const models=(stem.models||['htdemucs_6s']).map(x=>{const p=profileMap[x]||{};return `<option value="${esc(x)}" ${x===recommended?'selected':''}>${esc(p.display_name||x)}${p.stem_count?' · '+p.stem_count+' stem':''}</option>`}).join('');
  const counts=[...new Set((stem.supported_stem_counts||[2,4,6]).map(Number).filter(n=>n>=2&&n<=64))].sort((a,b)=>a-b);
  const recommendedCount=Number(profileMap[recommended]?.stem_count)||counts[0]||4;
  const countOptions=counts.map(n=>{const p=profiles.find(x=>Number(x.stem_count)===n),labels=p?.stem_labels||[];const detail=labels.length&&labels.length<=8?' · '+labels.join(' / '):(p?.display_name?' · '+p.display_name:'');return `<option value="${n}" ${n===recommendedCount?'selected':''}>${n} stem${esc(detail)}</option>`}).join('');
  const leadBacking=stem.lead_backing||{},backingModels=(leadBacking.models||[]).map(m=>`<option value="${esc(m.id)}" ${m.id===leadBacking.default_model?'selected':''}>${esc(m.display_name)} · ${m.installed?'installato':(leadBacking.storage==='local'?'download locale':'download server')}</option>`).join('');
  showUtilityModal('Separa traccia',`<div class="stem-workflow"><p class="hint">Sorgente: <b>${esc(track.name)}</b>. La separazione partirà solo dopo la conferma dei parametri.</p><div class="workflow-grid"><label class="workflow-field"><span>Modello AI</span><select id="trackStemModel" onchange="syncTrackStemModelCount('model')">${models}</select></label><label class="workflow-field"><span>Numero stem</span><select id="trackStemCount" onchange="syncTrackStemModelCount('count')">${countOptions}</select></label></div><label class="workflow-check"><input id="trackSplitBackingVocals" type="checkbox" onchange="$('#trackBackingModelRow').classList.toggle('hidden',!this.checked)"> Separa anche voce principale e backing vocals</label><label class="workflow-field hidden" id="trackBackingModelRow"><span>Modello Lead / Backing Vocals</span><select id="trackBackingVocalModel">${backingModels}<option value="ffmpeg-center-side">Fallback DSP center/side</option></select><button class="backing-model-download utility-btn primary" type="button" onclick="downloadTrackBackingModel()">Scarica modello</button></label><label class="workflow-check"><input id="trackSplitPercussions" type="checkbox" onchange="syncStemPercussionSelection('track','checkbox')"> ${tr('Separate drums and percussions','Separa drums e percussioni')}</label><label class="workflow-field hidden" id="trackPercussionMethodRow"><span>${tr('Percussion separation method','Metodo separazione percussioni')}</span><select id="trackPercussionMethod" disabled onchange="rememberPercussionMethod(this.value);syncStemPercussionSelection('track','method')"><option value="dsp">DSP (fallback)</option><option value="mvsep-mega53">MVSep Mega 53 AI (Kick / Snare / Toms / Hi-hat / Percussion)</option><option value="drumsep-onnx">DrumSep ONNX (Kick / Snare / Toms / Cymbals)</option></select><button id="trackDrumsepDownload" class="utility-btn" type="button" hidden onclick="downloadDrumSepModel()">${tr('Download DrumSep model','Scarica modello DrumSep')}</button><span id="trackMega53Help" class="hint" hidden>${tr('Mega 53 requires the upstream runtime, YAML and verified checkpoint on the executing worker. Ask the administrator to configure it; see the administrator guide.','Mega 53 richiede runtime upstream, YAML e checkpoint verificato sul worker che esegue il modello. Chiedi all’amministratore di configurarli; consulta la guida amministratore.')}</span></label><label class="workflow-field"><span>${tr('Stems to extract','Stem da estrarre')}</span><select id="trackStemTargets" onchange="syncStemPercussionSelection('track','target')"><option value="all">${tr('All standard stems (Demucs)','Tutti gli stem standard (Demucs)')}</option><option value="lead_vocals">${tr('Lead vocals only (no backing vocals)','Solo voce principale (senza backing vocals)')}</option><option value="percussions">${tr('Percussions only','Solo percussioni')}</option><option value="drums_without_percussions">${tr('Drums without percussions','Drums senza percussioni')}</option><option value="bass">${tr('Bass only','Solo basso')}</option><option value="accompaniment">${tr('Accompaniment without bass','Accompagnamento senza basso')}</option><option value="other">${tr('Everything else (Other)','Tutto il resto (Other)')}</option><option value="kick">Kick</option><option value="snare">Snare</option><option value="toms">Toms</option><option value="cymbals">Cymbals</option></select></label><label class="workflow-check"><input id="trackStemRange" type="checkbox" ${sel.a!==sel.b?'checked':'disabled'}> ${tr('BS RoFormer: use selected timeline interval','BS RoFormer: usa intervallo selezionato sulla timeline')}</label><div id="trackStemDisclosure" class="workflow-note"></div><div class="utility-actions"><button class="utility-btn primary" type="button" onclick="startTrackStemSplit('${esc(id)}')">Avvia separazione</button><button class="utility-btn secondary" type="button" onclick="closeUtilityModal()">Annulla</button></div></div>`);
  restorePercussionMethod('trackPercussionMethod');
  syncStemPercussionSelection('track','reset');
  syncTrackStemModelCount('model');
}
function syncTrackStemModelCount(source){
  const stem=pluginInfo.stem_splitter||{},profiles=stem.model_profiles||[],modelEl=$('#trackStemModel'),countEl=$('#trackStemCount');if(!modelEl||!countEl)return;
  if(source==='model'){const p=profiles.find(x=>x.model===modelEl.value);if(p?.stem_count)countEl.value=String(p.stem_count)}
  else{const n=Number(countEl.value),advanced=modelEl.value.startsWith('bs-roformer-'),p=profiles.find(x=>Number(x.stem_count)===n&&x.model.startsWith('bs-roformer-')===advanced);if(p)modelEl.value=p.model}
  const p=profiles.find(x=>x.model===modelEl.value),labels=p?.stem_labels||[],el=$('#trackStemDisclosure');if(el)el.textContent=`Parametri selezionati: ${p?.display_name||modelEl.value} · ${countEl.value} stem${labels.length?' · '+labels.join(' / '):''}`+(modelEl.value.startsWith('bs-roformer-')?tr(' · Install in AI Models on the executing worker; review checkpoint and training-data rights.',' · Installa in Modelli AI sul worker effettivo; verifica diritti del checkpoint e dei dati di addestramento.'):'');
}
async function downloadTrackBackingModel(){const id=$('#trackBackingVocalModel')?.value;if(!id||id==='ffmpeg-center-side')return toast(tr('The DSP fallback does not require a model','Il fallback DSP non richiede modelli'));try{await api(`/api/vocal-separation/models/${encodeURIComponent(id)}/download`,{method:'POST'});pluginInfo=await api('/api/plugins');toast(currentUser?.native_single_user?tr('Model downloaded locally','Modello scaricato localmente'):tr('Model downloaded on server','Modello scaricato sul server'))}catch(e){toast(e.message)}}
async function startTrackStemSplit(id){
  if(!current)return;const track=trackById(id);if(!track)return toast('Traccia non trovata');const stem=pluginInfo.stem_splitter||{};if(!stem.available)return toast('Demucs non è disponibile in questo runtime');
  const model=$('#trackStemModel')?.value,stemCount=Number($('#trackStemCount')?.value||0),splitBackingVocals=!!$('#trackSplitBackingVocals')?.checked,backingVocalModel=$('#trackBackingVocalModel')?.value||'uvr_mdxnet_kara_2';
  if(!model||!stemCount)return toast('Seleziona modello AI e numero di stem prima di procedere');
  await flushAutosave();
  try{const {stemTargets,splitPercussions,percussionMethod}=stemSeparationSelection('track');
  const q=new URLSearchParams({model,stem_count:String(stemCount),split_backing_vocals:String(splitBackingVocals),backing_vocal_model:backingVocalModel,split_percussions:String(splitPercussions),percussion_method:percussionMethod,stem_targets:stemTargets});if(model.startsWith('bs-roformer-')&&$('#trackStemRange')?.checked){q.set('range_start_ms',String(Math.round(Math.min(sel.a,sel.b))));q.set('range_end_ms',String(Math.round(Math.max(sel.a,sel.b))))}const job=await api(`/api/projects/${current.id}/tracks/${id}/stem-jobs?${q}`,{method:'POST'});closeUtilityModal();activeStemJob=job.id;activeStemProjectId=job.project_id;showStemProgress(job);pollStemJob(job.id)}catch(e){toast(e.message)}
}
// Track renaming must never force a full DAW render: that destroys mixer editors,
// timeline canvases and can defer the visible label until unrelated UI work.
function applyTrackName(id,value){
  const t=trackById(id);if(!t)return false;
  const name=String(value??'').trim().slice(0,200);
  if(!name){toast('Il nome non può essere vuoto');return false}
  const changed=t.name!==name;
  t.name=name;
  document.querySelectorAll('.channel-name[data-track-name]').forEach(host=>{
    if(host.dataset.trackName!==id||host.querySelector('input'))return;
    host.textContent=name;
  });
  document.querySelectorAll('.track-name.model-input').forEach(input=>{
    if(current?.tracks?.[Number(input.dataset.i)]?.id===id&&document.activeElement!==input)input.value=name;
  });
  document.querySelectorAll(`[data-track-context-id] .track-more-menu`).forEach(button=>{
    if(button.closest('[data-track-context-id]')?.dataset.trackContextId===id)
      button.setAttribute('aria-label',`Apri menu contestuale di ${name}`);
  });
  if(changed)markDirty(100);
  return true;
}
function renameTrackInline(id,value){
  const input=Array.from(document.querySelectorAll('.track-name.model-input')).find(el=>current?.tracks?.[Number(el.dataset.i)]?.id===id);
  if(!String(value??'').trim()){if(input)input.value=trackById(id)?.name||'';toast('Il nome non può essere vuoto');return}
  applyTrackName(id,value);
}
function renameTrack(id){const t=trackById(id);if(!t)return;const value=prompt('Nome traccia',t.name);if(value!==null)applyTrackName(id,value)}
function beginMixerTrackNameEdit(id){
  const host=Array.from(document.querySelectorAll('.channel-name[data-track-name]')).find(el=>el.dataset.trackName===id),t=trackById(id);
  if(!host||!t||host.querySelector('input'))return;
  const input=document.createElement('input');
  input.className='channel-name-editor';input.maxLength=200;input.value=t.name||'';input.setAttribute('aria-label','Track name');
  host.dataset.originalName=t.name||'';
  host.replaceChildren(input);host.classList.add('editing');
  // Register handlers on the actual input, not on its non-input parent.
  input.addEventListener('keydown',event=>mixerTrackNameEditorKey(event,id));
  input.addEventListener('blur',()=>{if(input.isConnected&&host.contains(input))commitMixerTrackNameEdit(id,input.value)});
  input.addEventListener('click',event=>event.stopPropagation());
  input.addEventListener('dblclick',event=>event.stopPropagation());
  input.focus({preventScroll:true});input.select();
}
function commitMixerTrackNameEdit(id,forceValue){
  const host=Array.from(document.querySelectorAll('.channel-name[data-track-name]')).find(el=>el.dataset.trackName===id);
  const t=trackById(id);if(!host||!t)return;
  const input=host.querySelector('input');if(!input)return;
  const name=String(forceValue??input.value).trim();
  if(!name){cancelMixerTrackNameEdit(id);toast('Il nome non può essere vuoto');return}
  // Replace first, so applyTrackName can update the mixer label in place.
  host.classList.remove('editing');host.replaceChildren(document.createTextNode(t.name||''));
  applyTrackName(id,name);
}
function cancelMixerTrackNameEdit(id){
  const host=Array.from(document.querySelectorAll('.channel-name[data-track-name]')).find(el=>el.dataset.trackName===id);
  if(!host)return;
  host.classList.remove('editing');host.replaceChildren(document.createTextNode(trackById(id)?.name||host.dataset.originalName||''));
}
function mixerTrackNameEditorKey(event,id){
  if(event.key==='Enter'){event.preventDefault();commitMixerTrackNameEdit(id,event.currentTarget.value)}
  else if(event.key==='Escape'){event.preventDefault();cancelMixerTrackNameEdit(id)}
}

function projectFormatLabel(target=current?.target){return target==='DAW'?'Multitrack DAW (audio)':target==='DAW_MIDI'?'Multitrack DAW + MIDI':target}
function projectIsMta(target=current?.target){return ['MTA8','MTA16'].includes(target)}
function mtaSlotLimit(target=current?.target){return target==='MTA8'?8:16}
function setTrackMtaNormalizationExempt(id,value){const t=trackById(id);if(!t)return;checkpointHistory();t.mta_normalization_exempt=Boolean(value);markDirty(100)}
function setTrackMtaSlot(id,value){const t=trackById(id);if(!t)return;const n=Number(value||0),limit=mtaSlotLimit();t.mta_slot=n>=1&&n<=limit?n:null;markDirty(100);render()}
function metronomeZoneDescriptors(){
  if(!current || current.metronome_mode!=='zones')return [];
  const duration=MtaTimelineRules.duration(current);
  const markers=(current.markers||[]).filter(m=>!m.disabled&&!m.deleted&&m.time_ms>0&&m.time_ms<duration).sort((a,b)=>a.time_ms-b.time_ms);
  const points=[{time_ms:0,id:'START'},...markers,{time_ms:duration,id:'END'}],manual=current.metronome_manual_zone_bpms||{};
  return points.slice(0,-1).map((m,i)=>{
    const right=points[i+1],key=`${m.id}|${right.id}`,matches=Object.entries(manual).filter(([k])=>k.split('|')[0]===m.id||k.split('|')[1]===right.id);
    const manualBpm=manual[key]??(matches.length===1?matches[0][1]:null);
    const grid=MtaTimelineRules.gridAt(current,m.time_ms);return {start:m.time_ms,end:right.time_ms,bpm:grid.bpm,signature:grid.signature,manual:manualBpm!==null||!!current.metronome_manual_zone_signatures?.[key]};
  });
}
async function editMetronomeZoneBpm(start,reset=false){
 const zone=metronomeZoneDescriptors().find(z=>z.start===start);if(!zone)return;
 if(reset)return applyMetronomeZoneGrid(start,true);
 showUtilityModal(tr('Zone metronome grid','Griglia metronomo della zona'),`<div class="form-grid"><p>${fmtTime(zone.start/1000)} – ${fmtTime(zone.end/1000)} · ${tr('Audio speed stays unchanged.','La velocità dell’audio resta invariata.')}</p><label>BPM<input id="zoneGridBpm" type="number" min="20" max="400" step="0.01" value="${zone.bpm}"></label><label>${tr('Time signature','Misura')}<select id="zoneGridSignature">${metronomeSignatureOptions(zone.signature)}</select></label><div class="form-actions zone-grid-actions"><button class="accent" onclick="applyMetronomeZoneGrid(${start},false)">${tr('Apply and regenerate zone','Applica e rigenera zona')}</button><button onclick="applyMetronomeZoneGrid(${start},true)">${tr('Return to Auto','Riporta in Auto')}</button></div></div>`);
}
async function applyMetronomeZoneGrid(start,reset=false){
 const bpm=Number($('#zoneGridBpm')?.value),signature=$('#zoneGridSignature')?.value;
 if(!reset&&(!Number.isFinite(bpm)||bpm<20||bpm>400))return toast(tr('BPM must be between 20 and 400','BPM tra 20 e 400'));
 const id=current.id;try{await flushAutosave();showMediaProgress(tr('Updating metronome zone','Aggiornamento zona metronomo'),-1,tr('Regenerating zone audio…','Rigenerazione audio della zona…'));
 const q=new URLSearchParams({time_ms:String(start),automatic:String(reset)});if(!reset){q.set('bpm',String(bpm));q.set('time_signature',signature)}
 const result=await api(`/api/projects/${id}/metronome-zone-bpm?${q}`,{method:'POST'});if(current?.id===id){current=result.project;render();timingAudioChanged(result.track?[result.track.id]:current.tracks.filter(t=>t.midi_metronome).map(t=>t.id))}
 }catch(e){toast(e.message)}finally{closeUtilityModal()}
}

function openMetronomeBpmContext(event,start){
  event.preventDefault();event.stopPropagation();closeTrackContextMenu();
  const zone=metronomeZoneDescriptors().find(z=>z.start===start);if(!zone)return;
  const menu=document.createElement('div');menu.id='trackContextMenu';menu.className='track-context-menu';menu.setAttribute('role','menu');
  const button=document.createElement('button');button.type='button';button.textContent=zone.manual?tr('Return to Auto','Riporta in Auto'):tr('Edit BPM and time signature','Modifica BPM e misura');
  button.addEventListener('click',()=>{closeTrackContextMenu();editMetronomeZoneBpm(start,zone.manual)});menu.appendChild(button);
  document.body.appendChild(menu);menu.style.left=Math.min(event.clientX,window.innerWidth-220)+'px';menu.style.top=Math.min(event.clientY,window.innerHeight-80)+'px';
}
function metronomeZoneLabelsHtml(t){if(t.type!=='click'||current.metronome_mode!=='zones')return '';
  return metronomeZoneDescriptors().map(z=>`<div class="metronome-zone-label" style="left:${z.start/1000*pxPerSec+6}px" ondblclick="event.stopPropagation();editMetronomeZoneBpm(${z.start})" oncontextmenu="openMetronomeBpmContext(event,${z.start})" title="${z.manual?'Manual · '+tr('Right-click for Auto','Tasto destro per Auto'):'Auto'} · ${tr('Double-click to edit BPM and time signature','Doppio click per modificare BPM e misura')}">${formatProjectBpm(z.bpm)} BPM · ${z.signature} <small>${z.manual?'Manual':'Auto'}</small></div>`).join('');
}
function lane(t,W,i){
  const color=t.color||TRACK_COLORS[i%TRACK_COLORS.length];
  const anySolo=current.tracks.some(x=>x.solo),inaudible=t.mute||(anySolo&&!t.solo),height=trackHeightPx(t);
  return `<div class="lane ${inaudible?'audibly-muted':''} ${selectedTrackIdSet.has(t.id)?'edit-selected':''}" id="lane-${t.id}" data-track="${t.id}" data-track-context-id="${t.id}" style="width:${W}px;--track-color:${color};height:${height}px" oncontextmenu="openTrackContextMenu(event,'${t.id}')"><canvas class="wave" id="wave-${t.id}" width="${W}" height="${height}" ondblclick="event.stopPropagation();openSampleEditor('${t.id}',false,true)" title="Doppio click: editor waveform/campioni"></canvas><div class="waveform-progress ${t.waveform_peaks?.length?'hidden':''}" id="wave-progress-${t.id}"><div class="waveform-progress-bar" id="wave-progress-bar-${t.id}" style="width:2%"></div><span id="wave-progress-label-${t.id}">Waveform…</span></div><div class="selection lane-selection" data-selection-track="${t.id}" style="display:none"></div>${(t.clips||[]).map((c,j)=>{const effective=effectiveClipStartMs(t,c),l=Math.max(0,effective)/1000*pxPerSec,w=Math.max(0,c.source_end_ms-c.source_start_ms+Math.min(0,effective))/1000*pxPerSec;if(w<=0)return '';return `<div class="clip-block ${selectedTimelineSegments.has(MtaTimelineRules.key(t,c))?'segment-selected':''}" data-track-id="${t.id}" data-clip-id="${c.id}" style="left:${l}px;width:${Math.max(2,w)}px" onpointerdown="beginTimelineClipDrag(event,'${t.id}','${c.id}')" ondblclick="event.stopPropagation();openSampleEditor('${t.id}',false,true)" title="${tr('Select: click / drag · Ctrl, Cmd or Shift: multiple selection · arrows: move','Select: click / trascina · Ctrl, Cmd o Shift: selezione multipla · frecce: sposta')}"><span class="clip-label">${esc(t.name)}_${String(j+1).padStart(2,'0')}</span></div>`}).join('')}${metronomeZoneLabelsHtml(t)}</div>`
}


function popularProjectChords(limit=8){
  const stats=new Map();
  const recentManual=current?.chord_manual_recency||[];
  for(const ch of current?.chords||[]){
    if(!ch||ch.deleted)continue;const label=String(ch.chord||'').trim();if(!label)continue;
    const key=label.toLowerCase(),prev=stats.get(key)||{label,count:0,last:-1};prev.count+=1;prev.last=Math.max(prev.last,Number(ch.time_ms||0));prev.manual=(prev.manual||0)+(ch.manual_override||ch.manual_anchor?1:0);prev.recent=Math.max(prev.recent??-1,recentManual.lastIndexOf(key));stats.set(key,prev);
  }
  return [...stats.values()].sort((a,b)=>(b.recent||0)-(a.recent||0)||(b.manual||0)-(a.manual||0)||b.count-a.count||b.last-a.last||a.label.localeCompare(b.label)).slice(0,Math.max(1,Number(limit)||8)).map(x=>x.label);
}
function chordShortcutHtml(handlerName=''){const chords=popularProjectChords();if(!chords.length)return '';return `<div class="chord-shortcuts"><span>Usati spesso</span>${chords.map(ch=>`<button type="button" data-chord-shortcut="${esc(ch)}" ${handlerName?`onclick="${handlerName}(this.dataset.chordShortcut)"`:''}>${esc(ch)}</button>`).join('')}</div>`}
function attachChordShortcutPopover(input,anchor,onSelect,onCloseCommit){
  document.querySelector('#chordShortcutPopover')?.remove();const chords=popularProjectChords();if(!input||!anchor||!chords.length)return null;
  const pop=document.createElement('div');pop.id='chordShortcutPopover';pop.className='chord-shortcuts-popover';pop.innerHTML=`<div class="chord-shortcuts-title"><span>Accordi più usati</span><button type="button" class="chord-shortcuts-close" aria-label="Chiudi e salva modifica" title="Chiudi e salva modifica">×</button></div><div class="chord-shortcuts">${chords.map(ch=>`<button type="button" data-chord-shortcut="${esc(ch)}">${esc(ch)}</button>`).join('')}</div>`;document.body.appendChild(pop);
  const r=anchor.getBoundingClientRect();pop.style.left=`${Math.max(8,Math.min(r.left,window.innerWidth-pop.offsetWidth-8))}px`;pop.style.top=`${Math.min(window.innerHeight-pop.offsetHeight-8,r.bottom+6)}px`;
  pop.querySelector('.chord-shortcuts-close')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation()});pop.querySelector('.chord-shortcuts-close')?.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();onCloseCommit?.()});
  pop.querySelectorAll('[data-chord-shortcut]').forEach(btn=>{btn.addEventListener('pointerdown',e=>e.preventDefault());btn.addEventListener('click',()=>{input.value=btn.dataset.chordShortcut||'';input.focus();input.select();onSelect?.(input.value)})});return pop;
}
function closeChordShortcutPopover(){document.querySelector('#chordShortcutPopover')?.remove()}
function createTimelineChordDragGuide(timeMs){const lanes=$('#lanes');if(!lanes)return null;document.querySelector('#timelineChordDragGuide')?.remove();const guide=document.createElement('div');guide.id='timelineChordDragGuide';guide.className='timeline-chord-drag-guide';guide.innerHTML='<div class="timeline-chord-drag-line"></div><div class="timeline-chord-drag-time"></div>';lanes.appendChild(guide);updateTimelineChordDragGuide(guide,timeMs);return guide}
function updateTimelineChordDragGuide(guide,timeMs){if(!guide)return;guide.style.left=`${Math.max(0,Number(timeMs||0))/1000*pxPerSec}px`;const label=guide.querySelector('.timeline-chord-drag-time');if(label)label.textContent=lyricsChordsEditorPosition(timeMs)}
function removeTimelineChordDragGuide(){document.querySelector('#timelineChordDragGuide')?.remove()}
let timelineChordSelectedIndices=new Set();
function normalizeTimelineChordSelection(){const n=current?.chords?.length||0;timelineChordSelectedIndices=new Set([...timelineChordSelectedIndices].filter(i=>Number.isInteger(i)&&i>=0&&i<n&&!current.chords[i]?.deleted));}
function timelineMarkersHtml(){
  if(!current?.show_markers_playback)return '';
  return (current.markers||[]).map((m,index)=>({m,index})).filter(({m})=>!m.deleted).map(({m,index})=>`<div class="project-marker-line ${m.disabled?'marker-disabled':''}" data-marker-index="${index}" style="left:${Math.max(0,Number(m.time_ms||0))/1000*pxPerSec}px;--marker-color:${esc(m.color||'#204A87')}" onpointerdown="beginTimelineMarkerDrag(event,${index})" ondblclick="return beginTimelineMarkerInlineEdit(event,${index})" oncontextmenu="return openTimelineMarkerContextMenu(event,${index})" title="${esc(m.label||'Marker')} · ${esc(lyricsChordsEditorPosition(m.time_ms||0))}"><span class="project-marker-caption" ondblclick="return beginTimelineMarkerInlineEdit(event,${index})">${esc(m.label||'Marker')}</span><span class="project-marker-handle" aria-hidden="true">◆</span></div>`).join('');
}
function refreshTimelineMarkers(){
  const lanes=$('#lanes');if(!lanes)return;
  lanes.querySelectorAll('.project-marker-line').forEach(node=>node.remove());
  if(!current?.show_markers_playback)return;
  const playhead=lanes.querySelector('#playhead'),tmp=document.createElement('div');tmp.innerHTML=timelineMarkersHtml();
  while(tmp.firstChild)lanes.insertBefore(tmp.firstChild,playhead||null);
}
let timelineMarkerDrag=null;
function beginTimelineMarkerInlineEdit(event,index){
  event?.preventDefault?.();event?.stopPropagation?.();closeTimelineMarkerContextMenu();
  const marker=current?.markers?.[index],target=event?.currentTarget,host=target?.matches?.('.project-marker-caption')?target:target?.querySelector?.('.project-marker-caption');
  if(!marker||marker.deleted||!host)return false;
  const input=document.createElement('input');input.className='timeline-marker-inline';input.value=String(marker.label||'');
  host.replaceChildren(input);input.focus();input.select();
  const cancel=()=>refreshTimelineMarkers();
  const commit=async()=>{if(input.dataset.committed==='1')return;input.dataset.committed='1';
    const label=String(input.value||'').trim();if(!label||!current?.markers?.includes(marker)){cancel();return;}
    if(label!==marker.label){checkpointHistory();ensureEventSnapshot(marker);marker.label=label;projectDirty=true;refreshTimelineMarkers();refreshMetaPanels();await saveMetaQuickEdit(null,'modifica nome marker');}
    else refreshTimelineMarkers();
  };
  input.addEventListener('pointerdown',e=>e.stopPropagation());
  input.addEventListener('dblclick',e=>e.stopPropagation());
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}else if(e.key==='Escape'){e.preventDefault();input.dataset.committed='1';cancel()}});
  input.addEventListener('blur',commit,{once:true});return false;
}

function beginTimelineMarkerDrag(event,index){
  if(!current?.show_markers_playback||event.button!==0)return;
  const marker=current?.markers?.[index],el=event.currentTarget;if(!marker||marker.deleted||!el)return;
  // Editing the caption must not initiate a drag (or replace its DOM node).
  if(event.target?.closest?.('.project-marker-caption, .timeline-marker-inline'))return;
  event.preventDefault();event.stopPropagation();
  const drag={index,item:marker,startX:event.clientX,startTime:Number(marker.time_ms||0),lastTime:Number(marker.time_ms||0),pointerId:event.pointerId,el,moved:false};
  timelineMarkerDrag=drag;el.setPointerCapture?.(event.pointerId);el.classList.add('dragging');
  const move=ev=>{if(timelineMarkerDrag!==drag||ev.pointerId!==drag.pointerId)return;
    drag.moved ||= Math.abs(ev.clientX-drag.startX)>2;
    drag.lastTime=Math.max(0,Math.round(drag.startTime+(ev.clientX-drag.startX)*1000/Math.max(1,pxPerSec)));
    el.style.left=`${drag.lastTime/1000*pxPerSec}px`;
    el.title=`${marker.label||'Marker'} · ${lyricsChordsEditorPosition(drag.lastTime)}`;
  };
  const clean=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);el.classList.remove('dragging');timelineMarkerDrag=null;};
  const finish=async ev=>{if(timelineMarkerDrag!==drag||ev.pointerId!==drag.pointerId)return;clean();
    if(!drag.moved||drag.startTime===drag.lastTime){return;}
    if(!current?.markers?.includes(drag.item))return;
    checkpointHistory();ensureEventSnapshot(drag.item);drag.item.time_ms=drag.lastTime;
    current.markers.sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));projectDirty=true;
    refreshTimelineMarkers();refreshMetaPanels();updateEditActionState();
    await saveMetaQuickEdit(null,'spostamento marker');refreshTimelineMarkers();
  };
  const cancel=ev=>{if(timelineMarkerDrag!==drag||ev.pointerId!==drag.pointerId)return;clean();refreshTimelineMarkers()};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);
}
async function addTimelineMarkerAtPlayhead(){
  if(!current)return;
  const label=prompt(tr('Section / marker name','Nome sezione / marker'),'Marker');
  if(label===null||!label.trim())return;
  checkpointHistory();
  current.markers=current.markers||[];
  current.markers.push({time_ms:Math.max(0,Math.round(Number(playCursorMs)||0)),label:label.trim(),disabled:false,deleted:false});
  current.markers.sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));
  projectDirty=true;refreshTimelineMarkers();refreshMetaPanels();
  await saveMetaQuickEdit(null,'aggiunta marker timeline');refreshTimelineMarkers();
}
function closeTimelineMarkerContextMenu(){document.querySelector('#timelineMarkerContextMenu')?.remove()}
function openTimelineMarkerContextMenu(event,index){
  event?.preventDefault?.();event?.stopPropagation?.();closeTimelineMarkerContextMenu();
  if(!current?.show_markers_playback)return false;
  const marker=current?.markers?.[index];if(!marker||marker.deleted)return false;
  const menu=document.createElement('div');menu.id='timelineMarkerContextMenu';menu.className='lc-context-menu timeline-marker-context-menu';
  menu.innerHTML=`<div class="lc-context-title">Marker · ${esc(marker.label||'Marker')}</div><button type="button" data-action="add">${esc(tr('Add marker','Aggiungi marker'))}</button><button type="button" data-action="disable" ${marker.disabled?'disabled':''}>${esc(tr('Disable','Disabilita'))}</button><button type="button" data-action="enable" ${!marker.disabled?'disabled':''}>${esc(tr('Enable','Riabilita'))}</button><button type="button" class="danger-action" data-action="delete">${esc(tr('Delete','Elimina'))}</button>`;
  document.body.appendChild(menu);
  for(const btn of menu.querySelectorAll('[data-action]'))btn.addEventListener('click',()=>{const action=btn.dataset.action;closeTimelineMarkerContextMenu();void timelineMarkerContextAction(action,marker)});
  menu.style.left=`${Math.max(8,Math.min(event.clientX,window.innerWidth-menu.offsetWidth-8))}px`;
  menu.style.top=`${Math.max(8,Math.min(event.clientY,window.innerHeight-menu.offsetHeight-8))}px`;return false;
}
async function timelineMarkerContextAction(action,marker){
  if(!current?.show_markers_playback)return;
  if(action==='add'){
    const label=prompt(tr('Section / marker name','Nome sezione / marker'),'Marker');if(label===null||!label.trim())return;
    checkpointHistory();current.markers.push({time_ms:Math.max(0,Math.round(Number(playCursorMs)||0)),label:label.trim(),disabled:false,deleted:false});
  }else{
    if(!current.markers.includes(marker))return;
    checkpointHistory();ensureEventSnapshot(marker);
    if(action==='delete')current.markers.splice(current.markers.indexOf(marker),1);
    else if(action==='disable')marker.disabled=true;
    else if(action==='enable'){marker.disabled=false;marker.deleted=false;}
  }
  current.markers.sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));projectDirty=true;
  refreshTimelineMarkers();refreshMetaPanels();await saveMetaQuickEdit(null,'modifica marker timeline');refreshTimelineMarkers();
}
document.addEventListener('pointerdown',event=>{if(!event.target.closest?.('#timelineMarkerContextMenu, .project-marker-line'))closeTimelineMarkerContextMenu()});
function timelineChordLaneHtml(W=widthPx()){
  if(!current?.show_chords_playback)return '';
  normalizeTimelineChordSelection();
  return (current.chords||[]).map((ch,index)=>({ch,index})).filter(({ch})=>!ch?.deleted).map(({ch,index})=>{
    const left=Math.max(0,Number(ch.time_ms||0))/1000*pxPerSec;
    const inactive=!!ch.excluded;
    const label=transposeChordLabel(ch.chord||'?',current.pitch_semitones||0);
    return `<button type="button" class="timeline-chord-marker ${inactive?'inactive':''} ${timelineChordSelectedIndices.has(index)?'multi-selected':''}" data-chord-index="${index}" style="left:${left}px" onpointerdown="beginTimelineChordDrag(event,${index})" ondblclick="return beginTimelineChordInlineEdit(event,${index})" oncontextmenu="return openTimelineChordContextMenu(event,${index})" title="${esc(lyricsChordsEditorPosition(ch.time_ms||0))} · trascina per cambiare timing · doppio click per modificare">${esc(label)}</button>`;
  }).join('');
}
function refreshTimelineChordLane(){
  const lane=$('#timelineChordLane');if(!lane)return;
  lane.classList.toggle('hidden',!current?.show_chords_playback);
  lane.innerHTML=timelineChordLaneHtml();
}
let timelineChordDrag=null;
function paintTimelineChordSelection(){
  document.querySelectorAll('.timeline-chord-marker[data-chord-index]').forEach(el=>{
    el.classList.toggle('multi-selected',timelineChordSelectedIndices.has(Number(el.dataset.chordIndex)));
  });
}
function selectTimelineChordIndex(index,additive=false){
  index=Number(index);
  if(!Number.isInteger(index)||!current?.chords?.[index]||current.chords[index]?.deleted)return;
  if(additive){
    if(timelineChordSelectedIndices.has(index))timelineChordSelectedIndices.delete(index);
    else timelineChordSelectedIndices.add(index);
  }else timelineChordSelectedIndices=new Set([index]);
  // Avoid replacing the DOM node: pointer capture and double-click editing depend on it.
  paintTimelineChordSelection();
}
function clearTimelineChordSelection(){
  if(!timelineChordSelectedIndices.size)return;
  timelineChordSelectedIndices.clear();
  paintTimelineChordSelection();
}
// A click outside the chord markers clears selection, without cancelling inline editing.
document.addEventListener('pointerdown',event=>{
  if(event.button!==0||event.target.closest?.('.timeline-chord-marker, #timelineChordContextMenu, #chordShortcutPopover'))return;
  clearTimelineChordSelection();
});
function beginTimelineChordDrag(event,index){
  if(event.button!==0)return;event.preventDefault();event.stopPropagation();
  if(event.ctrlKey||event.metaKey){selectTimelineChordIndex(index,true);return}
  const item=current?.chords?.[Number(index)],pane=$('#timelinePane'),el=event.currentTarget;if(!item||!pane||!el)return;
  selectTimelineChordIndex(index,false);
  const startTime=Number(item.time_ms||0),startX=event.clientX,pointerId=event.pointerId;
  timelineChordDrag={index:Number(index),startTime,startX,pointerId,el,moved:false,lastTime:startTime,guide:createTimelineChordDragGuide(startTime)};
  el.setPointerCapture?.(pointerId);el.classList.add('dragging');
  const move=ev=>{const d=timelineChordDrag;if(!d||ev.pointerId!==d.pointerId)return;const delta=(ev.clientX-d.startX)/Math.max(1,pxPerSec)*1000;d.lastTime=Math.max(0,Math.round(d.startTime+delta));d.moved=d.moved||Math.abs(ev.clientX-d.startX)>2;d.el.style.left=`${d.lastTime/1000*pxPerSec}px`;d.el.title=`${lyricsChordsEditorPosition(d.lastTime)} · rilascio per salvare`;updateTimelineChordDragGuide(d.guide,d.lastTime);};
  const finish=async ev=>{const d=timelineChordDrag;if(!d||ev.pointerId!==d.pointerId)return;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);d.el.classList.remove('dragging');removeTimelineChordDragGuide();timelineChordDrag=null;if(!d.moved)return;const chord=current?.chords?.[d.index];if(!chord)return;const oldTime=d.startTime,newTime=d.lastTime,refreshTrack=hasGeneratedChordsTrack();checkpointHistory();ensureEventSnapshot(chord);chord.time_ms=d.lastTime;current.chords.sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));projectDirty=true;refreshTimelineChordLane();updateEditActionState();await saveMetaQuickEdit(null,'spostamento chord',refreshTrack?{oldTimeMs:oldTime,newTimeMs:newTime}:null);};
  const cancel=ev=>{const d=timelineChordDrag;if(!d||ev.pointerId!==d.pointerId)return;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);d.el.classList.remove('dragging');removeTimelineChordDragGuide();timelineChordDrag=null;refreshTimelineChordLane();};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);
}
function beginTimelineChordInlineEdit(event,index){
  event?.preventDefault?.();event?.stopPropagation?.();const item=current?.chords?.[Number(index)],host=event?.currentTarget;if(!item||!host)return false;
  const input=document.createElement('input');input.className='timeline-chord-inline';input.value=String(item.chord||'');host.replaceChildren(input);input.focus();input.select();
  const cancel=()=>{closeChordShortcutPopover();refreshTimelineChordLane()};
  const commit=async()=>{if(input.dataset.committed==='1')return;input.dataset.committed='1';const value=String(input.value||'').trim();if(!value){input.dataset.committed='0';toast('Il chord non può essere vuoto');input.focus();return}const chordsBefore=JSON.parse(JSON.stringify(current.chords||[]));checkpointHistory();ensureEventSnapshot(item);item.chord=value;projectDirty=true;closeChordShortcutPopover();await saveMetaQuickEdit(chordsBefore,'modifica chord');refreshTimelineChordLane();markDirty(0)};
  attachChordShortcutPopover(input,host,null,commit);
  input.addEventListener('pointerdown',e=>e.stopPropagation());input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void commit()}else if(e.key==='Escape'){e.preventDefault();input.dataset.committed='1';cancel()}});input.addEventListener('blur',()=>{setTimeout(()=>{if(!document.querySelector('#chordShortcutPopover:hover'))void commit()},0)});return false;
}
function closeTimelineChordContextMenu(){document.querySelector('#timelineChordContextMenu')?.remove()}
function openTimelineChordContextMenu(event,index){
  event?.preventDefault?.();event?.stopPropagation?.();closeTimelineChordContextMenu();index=Number(index);const item=current?.chords?.[index];if(!item)return false;
  if(event?.ctrlKey||event?.metaKey){timelineChordSelectedIndices.has(index)?timelineChordSelectedIndices.delete(index):timelineChordSelectedIndices.add(index)}else if(!timelineChordSelectedIndices.has(index)){timelineChordSelectedIndices=new Set([index])}
  if(!timelineChordSelectedIndices.size)timelineChordSelectedIndices.add(index);refreshTimelineChordLane();
  const selected=[...timelineChordSelectedIndices].sort((a,b)=>a-b),multi=selected.length>1,allInactive=selected.every(i=>!!current.chords[i]?.excluded),allActive=selected.every(i=>!current.chords[i]?.excluded),menu=document.createElement('div');menu.id='timelineChordContextMenu';menu.className='lc-context-menu timeline-chord-context-menu';
  const shortcut=(label,key)=>`<span class="context-menu-label">${label}</span><kbd class="context-shortcut">${key}</kbd>`;
  menu.innerHTML=`<div class="lc-context-title">${multi?`${selected.length} Chords selezionati`:`Chord · ${esc(item.chord||'')}`}</div><button type="button" data-action="edit" ${multi?'disabled':''}><span class="context-menu-label">Modifica</span></button><button type="button" data-action="disable" ${allInactive?'disabled':''}><span class="context-menu-label">${multi?'Disabilita selezionati':'Disabilita'}</span></button><button type="button" class="danger-action" data-action="delete">${shortcut(multi?`Cancella ${selected.length} selezionati`:'Cancella','⌫')}</button><button type="button" data-action="enable" ${allActive?'disabled':''}><span class="context-menu-label">${multi?'Riabilita selezionati':'Riabilita'}</span></button>`;document.body.appendChild(menu);
  menu.querySelectorAll('[data-action]').forEach(btn=>btn.addEventListener('click',()=>{if(btn.disabled)return;const action=btn.dataset.action;closeTimelineChordContextMenu();timelineChordContextAction(action,index)}));const x=Math.max(8,Math.min(Number(event?.clientX||0),window.innerWidth-menu.offsetWidth-8)),y=Math.max(8,Math.min(Number(event?.clientY||0),window.innerHeight-menu.offsetHeight-8));menu.style.left=`${x}px`;menu.style.top=`${y}px`;return false;
}
async function timelineChordContextAction(action,index){
  const selected=timelineChordSelectedIndices.size?[...timelineChordSelectedIndices].sort((a,b)=>a-b):[Number(index)];if(!selected.length)return;
  if(action==='edit'){if(selected.length!==1)return;const marker=document.querySelector(`.timeline-chord-marker[data-chord-index="${selected[0]}"]`);if(marker)return beginTimelineChordInlineEdit({preventDefault(){},stopPropagation(){},currentTarget:marker},selected[0]);return}
  const chordsBefore=JSON.parse(JSON.stringify(current.chords||[]));checkpointHistory();
  if(action==='delete'){for(const i of [...selected].sort((a,b)=>b-a))if(current.chords?.[i])current.chords.splice(i,1);timelineChordSelectedIndices.clear()}
  else for(const i of selected){const chord=current.chords?.[i];if(!chord)continue;ensureEventSnapshot(chord);if(action==='disable')chord.excluded=true;else if(action==='enable')chord.excluded=false}
  projectDirty=true;await saveMetaQuickEdit(chordsBefore,action==='delete'?'eliminazione chords':action==='disable'?'disabilitazione chords':'riabilitazione chords');refreshTimelineChordLane();markDirty(0);
}
async function deleteSelectedTimelineChords(){if(!timelineChordSelectedIndices.size)return false;await timelineChordContextAction('delete',[...timelineChordSelectedIndices][0]);return true}
function openAddTimelineChordDialog(){
  if(!current)return;
  const timeMs=Math.max(0,Math.round(playCursorMs||0));
  showUtilityModal('Aggiungi chord',`<div class="form-grid add-timeline-chord-dialog"><div class="workflow-note">Posizione corrente: <b>${esc(lyricsChordsEditorPosition(timeMs))}</b></div><label>Chord<input id="addTimelineChordValue" value="" autocomplete="off" spellcheck="false" placeholder="Es. C, Am7, F#maj7"></label>${chordShortcutHtml('setAddTimelineChordShortcut')}<div class="utility-actions"><button class="utility-btn primary" type="button" onclick="confirmAddTimelineChord(${timeMs})">Aggiungi</button><button class="utility-btn secondary" type="button" onclick="closeUtilityModal()">Annulla</button></div></div>`);
  const input=$('#addTimelineChordValue');
  input?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();confirmAddTimelineChord(timeMs)}});
  requestAnimationFrame(()=>input?.focus());
}
function setAddTimelineChordShortcut(value){const input=$('#addTimelineChordValue');if(input){input.value=String(value||'');input.focus();input.select()}}
async function confirmAddTimelineChord(timeMs){
  if(!current)return;const input=$('#addTimelineChordValue'),value=String(input?.value||'').trim();if(!value)return toast('Il chord non può essere vuoto');const chordsBefore=JSON.parse(JSON.stringify(current.chords||[]));checkpointHistory();current.chords=current.chords||[];current.chords.push({time_ms:Math.max(0,Math.round(Number(timeMs)||0)),chord:value,excluded:false,manual_override:true});current.chords.sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));projectDirty=true;await saveMetaQuickEdit(chordsBefore,'aggiunta chord');closeUtilityModal();refreshTimelineChordLane();markDirty(0);toast(`Chord aggiunto a ${lyricsChordsEditorPosition(timeMs||0)}`);
}
function addTimelineChordAtPlayhead(){openAddTimelineChordDialog()}
document.addEventListener('click',e=>{if(!e.target.closest?.('#timelineChordContextMenu'))closeTimelineChordContextMenu()});

function inspectorHtml(){
  if(current?.inspector_visible===false)return '';
  const close='<button class="inspector-close" type="button" onclick="closeInspectorPanel()" title="Chiudi pannello Plugins" aria-label="Chiudi pannello Plugins">×</button>';
  const t=selectedTrack();
  if(!t)return `<aside class="inspector" id="inspector"><div class="inspector-tabs"><button class="inspector-tab active">Inspector</button><button class="inspector-tab">Stems</button><button class="inspector-tab">Metadata</button>${close}</div><div class="inspector-body"><p class="hint">Import a track to open the inspector.</p></div></aside>`;
  const i=current.tracks.indexOf(t);
  return `<aside class="inspector" id="inspector"><div class="inspector-tabs"><button class="inspector-tab active">Inspector</button><button class="inspector-tab">Stems</button><button class="inspector-tab">Metadata</button>${close}</div><div class="inspector-body"><div class="inspector-track-title"><span>◉</span>${esc(t.name)}<label class="tool" style="margin-left:auto;min-width:auto;height:28px">Replace<input type="file" accept="audio/*,.mp3,.wav" hidden onchange="replaceTrack('${t.id}',this)"></label></div><div class="inspector-row"><label>Volume</label><input class="track-volume-range" data-volume-track="${t.id}" type="range" min="-60" max="12" step="0.5" value="${t.volume_db}" oninput="setTrackVolume('${t.id}',this.value)"><input class="valuebox volume-number" id="ins-db-${t.id}" data-volume-number="${t.id}" type="number" min="-60" max="12" step="0.1" value="${Number(t.volume_db).toFixed(1)}" oninput="setTrackVolume('${t.id}',this.value)" aria-label="Volume ${esc(t.name)} in dB" title="Volume in dB"></div><div class="inspector-row"><label>Pan</label><input type="range" min="-1" max="1" step="0.01" value="${t.pan||0}" oninput="setTrackPan('${t.id}',this.value)"><div class="valuebox" id="pan-${t.id}">${Number(t.pan||0).toFixed(2)}</div></div><div class="inspector-row"><label>Type</label><select class="model-input" data-i="${i}" data-k="type">${['drums','bass','guitars','keyboards','orchestra','winds','melody','click','choirs','other'].map(x=>`<option ${x===t.type?'selected':''}>${x}</option>`).join('')}</select><div class="valuebox">${t.duration_ms?fmtTime(t.duration_ms/1000):'--'}</div></div><div class="inspector-row"><label>MTA Slot</label><select onchange="setTrackMtaSlot('${t.id}',this.value)"><option value="" ${!t.mta_slot?'selected':''}>Auto</option>${Array.from({length:mtaSlotLimit()},(_,n)=>`<option value="${n+1}" ${Number(t.mta_slot)===n+1?'selected':''}>${n+1}</option>`).join('')}</select><div class="valuebox">${t.mta_slot?`Slot ${t.mta_slot}`:'Auto'}</div></div><label class="inspector-row"><input type="checkbox" ${t.mta_normalization_exempt?'checked':''} onchange="setTrackMtaNormalizationExempt('${t.id}',this.checked)">${tr('Exclude from MTA normalization','Escludi dalla normalizzazione MTA')}</label>${insertPanelHtml(t,false,t.id)}<div class="panel-section"><div class="section-title">Track export</div><div class="track-export-actions"><button onclick="exportTrack('${t.id}','wav')">WAV</button><button onclick="exportTrack('${t.id}','mp3')">MP3</button><button onclick="exportTrack('${t.id}','flac')">FLAC</button></div></div><div class="panel-section"><div class="collapsed-row">› Send</div><div class="collapsed-row">› Track Automation</div><div class="collapsed-row">› Advanced</div></div></div></aside>`;
}
function closeInspectorPanel(){if(!current)return;current.inspector_visible=false;render();markDirty(80)}

function insertPanelHtml(owner,isMaster,trackId=''){const inserts=owner.inserts||owner.master_inserts||[];return `<div class="panel-section"><div class="panel-section-title"><span>⌄ Inserts</span><span>${inserts.length}/16</span></div><div class="insert-list">${inserts.map((x,n)=>insertHtml(x,n,isMaster,trackId)).join('')||'<div class="hint" style="padding:7px">No inserts configured.</div>'}</div>${insertAddHtml(isMaster,trackId)}</div>`}
function pluginLabel(x){if(x==='reverb_lexicon')return 'Lexicon-style reverb';return x==='vst3'?(currentUser?.native_single_user?'VST3':tr('VST3 (server)','VST3 (server)')):x.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())}
function insertHtml(x,n,isMaster,trackId=''){
  const presets=pluginInfo.inserts?.[x.plugin]||['default'];
  const all=x.plugin==='vst3'?['Installed plugin']:(x.params&&Object.keys(x.params).length&&!presets.includes(x.preset))?[...presets,x.preset]:presets;
  const icons={normalizer:'↕',compressor:'◫',limiter:'│',delay:'↝',reverb_lexicon:'◌',room_ambience:'⌂',graphic_eq_32:'▥',amplify:'＋',stereo_imager:'↔',maximizer_loudness:'▲',mastering_wizard:'✦',denoise:'≈',crackle_cleaner:'⌁'};
  const tid=trackId||'';
  return `<div class="insert">
    <div class="insert-icon">${icons[x.plugin]||'◇'}</div>
    <div><div class="insert-name">${n+1} · ${esc(pluginLabel(x.plugin))}</div>
      <select onchange="changeInsertPreset(${isMaster},'${x.id}',this.value,'${tid}')">${all.map(p=>`<option ${p===x.preset?'selected':''}>${esc(p)}</option>`).join('')}</select>
    </div>
    <button class="insert-edit" title="Configura" onclick="openInsertEditor(${isMaster},'${x.id}','${tid}')">⚙</button>
    <button class="insert-power ${x.enabled?'':'off'}" title="Attiva/disattiva" onclick="toggleInsert(${isMaster},'${x.id}','${tid}')">⏻</button>
    <button class="insert-remove" title="Rimuovi insert" onclick="removeInsert(${isMaster},'${x.id}','${tid}')">×</button>
  </div>`;
}
function insertAddHtml(isMaster,trackId=''){
  const kinds=[...Object.keys(pluginInfo.inserts||{}),'vst3'];
  const suffix=isMaster?'master':(trackId?`mix-${trackId}`:'track');
  return `<div class="insert-add">
    <select id="${suffix}PluginType" onchange="refreshPresetSelect(${isMaster},'${trackId}')">${kinds.map(x=>`<option value="${x}">${esc(pluginLabel(x))}</option>`).join('')}</select>
    <select id="${suffix}PluginPreset"></select>
    <button onclick="addInsert(${isMaster},'${trackId}')">＋</button>
  </div>`;
}
function insertArray(isMaster,trackId=''){
  if(isMaster)return current.master_inserts;
  const t=trackId?trackById(trackId):selectedTrack();
  return t?.inserts||[];
}
function refreshMixerInsertBadges(){
  if(!current)return;
  const update=(button,items)=>{
    if(!button)return;
    const count=items.length,enabled=items.filter(x=>x.enabled!==false).length;
    button.classList.toggle('has-inserts',count>0);
    button.classList.toggle('active',enabled>0);
    button.classList.toggle('all-bypassed',count>0&&enabled===0);
    button.textContent=`Insert${count?` ${count}`:''}`;
    button.title=count?`${count} insert(s) · ${enabled} enabled`:'No inserts · click to add';
  };
  for(const track of current.tracks||[]){
    const channel=[...document.querySelectorAll('[data-channel-track]')].find(el=>el.dataset.channelTrack===track.id);
    update(channel?.querySelector('.channel-insert-action'),track.inserts||[]);
  }
  update(document.querySelector('.channel.master .channel-insert-action'),current.master_inserts||[]);
}
function insertControlPrefix(isMaster,trackId=''){return isMaster?'master':(trackId?`mix-${trackId}`:'track')}
const insertWaveformTimers={};
function queueInsertWaveformRefresh(trackId){
  if(!trackId||!current)return;
  clearTimeout(insertWaveformTimers[trackId]);
  insertWaveformTimers[trackId]=setTimeout(async()=>{
    delete insertWaveformTimers[trackId];
    const track=trackById(trackId);if(!track)return;
    try{
      await flushAutosave();
      track.waveform_peaks=[];
      track.waveform_revision='';
      updateWaveProgress(trackId,3,'Ricalcolo waveform dopo modifica insert…');
      const job=await api(`/api/projects/${current.id}/tracks/${trackId}/waveform-jobs?force=true`,{method:'POST'});
      if(job.status==='completed'&&job.result){
        track.waveform_peaks=job.result.peaks||[];
        track.waveform_revision=job.result.revision||'';
        drawWave(track);
        $(`#wave-progress-${trackId}`)?.classList.add('hidden');
        return;
      }
      waveformJobs[trackId]=job.id;
      pollWaveformJob(trackId,job.id);
    }catch(e){
      updateWaveProgress(trackId,0,'Ricalcolo waveform fallito');
    }
  },180);
}

function refreshPresetSelect(isMaster,trackId=''){
  const pre=insertControlPrefix(isMaster,trackId),kind=$(`#${pre}PluginType`)?.value,el=$(`#${pre}PluginPreset`);
  if(!el)return;
  el.innerHTML=(kind==='vst3'?['Select installed plugin']:(pluginInfo.inserts?.[kind]||['default'])).map(x=>`<option>${esc(x)}</option>`).join('');
}
function addInsert(isMaster,trackId=''){
  const pre=insertControlPrefix(isMaster,trackId),kind=$(`#${pre}PluginType`)?.value,preset=$(`#${pre}PluginPreset`)?.value||'default',arr=insertArray(isMaster,trackId);
  if(!kind)return toast('Seleziona un insert');
  if(!arr||arr.length>=16)return toast('Maximum 16 inserts per chain');
  if(kind==='vst3'){
    return addVst3Insert(isMaster?'master':trackId);
  }
  arr.push({id:crypto.randomUUID().replaceAll('-','').slice(0,10),plugin:kind,preset,enabled:true,params:{}});
  markDirty(100);queueLiveFxRefresh(isMaster,trackId);refreshMixerInsertBadges();
  if(!isMaster)queueInsertWaveformRefresh(trackId||selectedTrack()?.id||'');
  if(trackId||isMaster)openMixerInsertManager(trackId||'master');else render();
}
async function addVst3Insert(trackId){
  try{
    const catalog=await api('/api/vst3/plugins');
    if(!catalog.available)return toast(tr('The VST3 runtime is missing. Update the application or ask the server administrator to update the server package.','Il runtime VST3 non è installato. Aggiornare l’applicazione o chiedere all’amministratore di aggiornare il package del server.'));
    if(!catalog.plugins?.length)return toast(currentUser?.native_single_user?tr('No installed VST3 plugins found.','Nessun plugin VST3 installato trovato.'):tr('No server VST3 plugins found. Ask the administrator to install Linux plugins in /opt/mta/vst3.','Nessun plugin VST3 sul server. Chiedere all’amministratore di installare plugin Linux in /opt/mta/vst3.'));
    const arr=insertArray(trackId==='master',trackId==='master'?'':trackId);if(!arr||arr.length>=16)return toast('Maximum 16 inserts');
    const list=catalog.plugins.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('');
    showUtilityModal(tr('Add VST3 insert','Aggiungi insert VST3'),`<div class="form-grid"><label>${tr('Installed VST3','VST3 installati')}<select id="vst3PluginChoice">${list}</select></label><p class="hint">${currentUser?.native_single_user?tr('Plugins stay on this computer. Select C++ in application Settings for live playback.','I plugin restano su questo computer. Selezionare C++ nelle impostazioni dell’app per il live.'):tr('Plugins run on the server, not on this computer. The administrator installs compatible Linux plugins and selects C++ in Web App settings for live playback. The browser provides parameter controls.','I plugin vengono eseguiti sul server. L’amministratore installa plugin Linux compatibili e seleziona C++ nelle impostazioni Web App per il live. I parametri sono controllabili dal browser.')}</p><div class="form-actions"><button onclick="closeUtilityModal()">${tr('Cancel','Annulla')}</button><button class="accent" onclick="confirmVst3Insert('${trackId}')">${tr('Add VST3','Aggiungi VST3')}</button></div></div>`);
    window._vst3Catalog=catalog.plugins;
  }catch(e){toast(e.message)}
}
function confirmVst3Insert(trackId){
  const i=Number($('#vst3PluginChoice')?.value),p=window._vst3Catalog?.[i];if(!p)return;
  const master=trackId==='master';const arr=insertArray(master,master?'':trackId);if(!arr)return;
  arr.push({id:crypto.randomUUID().replaceAll('-','').slice(0,10),plugin:'vst3',preset:'default',enabled:true,params:{path:p.path}});
  markDirty(100);refreshMixerInsertBadges();queueLiveFxRefresh(master,master?'':trackId);closeUtilityModal();openMixerInsertManager(master?'master':trackId);if(!master)queueInsertWaveformRefresh(trackId);
}
async function openVst3Config(isMaster,id,trackId=''){
  const x=insertArray(isMaster,trackId)?.find(p=>p.id===id);if(!x)return;
  showUtilityModal('VST3 insert',`<div class="form-grid"><p><b>${esc(x.params?.path||'')}</b></p><p class="hint">Loading plugin parameters…</p></div>`);
  try{
    const info=await api('/api/vst3/parameters?path='+encodeURIComponent(x.params.path));
    const fields=(info.parameters||[]).map((p,i)=>`<label class="plugin-field"><span>${esc(p.name)}</span><input class="vst3-parameter" data-name="${esc(p.name)}" type="range" min="0" max="1" step="0.001" value="${Number(x.params[p.name]??p.value)}" oninput="this.nextElementSibling.textContent=Number(this.value).toFixed(3);liveVst3Parameter('${id}','${trackId}',this.dataset.name,this.value)"><output>${Number(x.params[p.name]??p.value).toFixed(3)}</output></label>`).join('');
    const native=!!currentUser?.native_single_user;
    const help=native?tr('With C++, parameters and the original editor control the live effect. State is saved to the project.','Con C++ i parametri e l’editor originale controllano l’effetto live. Lo stato viene salvato nel progetto.'):tr('With the server C++ engine, these controls update the running effect. Exports use the same saved parameters. The Original plugin editor button opens its authentic interface in a private server session.','Con il motore C++ del server, questi controlli aggiornano l’effetto in esecuzione. Gli export usano gli stessi parametri salvati. Il pulsante Editor originale apre la sua interfaccia autentica in una sessione privata del server.');
    const aux=(info.sidechain_inputs||[]).length?`<fieldset class="form-grid"><legend>${tr('External sidechain','Sidechain esterna')}</legend><label>${tr('Pre-insert source track','Traccia sorgente prima degli insert')}<select id="vstSidechainTrack"><option value="">${tr('Off','Disattivato')}</option>${current.tracks.map(t=>`<option value="${esc(t.id)}" ${x.sidechain_track_id===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label><label>Bus<select id="vstSidechainBus">${info.sidechain_inputs.map(b=>`<option value="${b.index}" ${Number(x.sidechain_bus||1)===b.index?'selected':''}>${esc(b.name||String(b.index))}</option>`).join('')}</select></label><label>Gain (dB)<input id="vstSidechainGain" type="number" min="-120" max="24" step="0.1" value="${Number(x.sidechain_gain_db||0)}"></label><p class="hint">${tr('The source is tapped after input gain, before its inserts and fader. C++ is required for both playback and export.','La sorgente viene prelevata dopo il gain d’ingresso, prima degli insert e del fader. C++ è necessario per riproduzione ed export.')}</p></fieldset>`:'';
    const editor=`<button onclick="openOriginalVst3Editor('${id}','${trackId}')">${tr('Original plugin editor','Editor originale del plugin')}</button>`;
    showUtilityModal('VST3 · '+(x.params.path?.split(/[\\/]/).pop()||''),`<div class="insert-plugin-setup insert-theme-vst3"><div class="insert-setup-hero">${insertSetupIcon('vst3')}<div class="insert-setup-overline">VST3 insert</div><div class="insert-setup-title">${esc(x.params.path?.split(/[\\/]/).pop()||'VST3')}</div></div><div class="insert-setup-panel"><p class="hint">${esc(x.params.path||'')}</p>${aux}<div class="plugin-param-grid">${fields||'<p class="hint">'+tr('No adjustable parameters exposed.','Nessun parametro regolabile esposto.')+'</p>'}</div><p class="hint">${help}</p><div class="modal-actions insert-setup-actions">${editor}<button onclick="saveVst3Parameters('${id}','${trackId}')">${tr('Save parameters','Salva parametri')}</button><button onclick="openMixerInsertManager('${trackId||'master'}')">${tr('Cancel','Annulla')}</button></div></div></div>`);
  }catch(e){showUtilityModal('VST3 insert',`<div class="form-grid"><p>${esc(e.message)}</p><button onclick="openMixerInsertManager('${trackId||'master'}')">Close</button></div>`)}
}
function liveVst3Parameter(id,trackId,name,value){
 if(currentUser?.native_single_user&&nativeAudioEngineIdentity!=='cpp')return;
 const x=insertArray(!trackId,trackId)?.find(p=>p.id===id);if(!x)return;
 x.params[name]=Number(value);markDirty(100);queueLiveFxRefresh(!trackId,trackId);
}
function saveVst3Parameters(id,trackId=''){
  const x=insertArray(!trackId,trackId)?.find(p=>p.id===id);if(!x)return;
  for(const el of $$('.vst3-parameter'))x.params[el.dataset.name]=Number(el.value);
  if($('#vstSidechainTrack')){x.sidechain_track_id=$('#vstSidechainTrack').value||null;x.sidechain_bus=Number($('#vstSidechainBus').value);x.sidechain_gain_db=Number($('#vstSidechainGain').value)}
  markDirty(100);refreshMixerInsertBadges();queueLiveFxRefresh(!trackId,trackId);if(trackId)queueInsertWaveformRefresh(trackId);openMixerInsertManager(trackId||'master');
}
function removeInsert(isMaster,id,trackId=''){
  const arr=insertArray(isMaster,trackId);if(!arr)return;
  const idx=arr.findIndex(x=>x.id===id);if(idx<0)return;
  arr.splice(idx,1);markDirty(100);queueLiveFxRefresh(isMaster,trackId);refreshMixerInsertBadges();
  if(!isMaster)queueInsertWaveformRefresh(trackId||selectedTrack()?.id||'');
  if(trackId||isMaster)openMixerInsertManager(trackId||'master');else render();
}
function toggleInsert(isMaster,id,trackId=''){
  const x=insertArray(isMaster,trackId)?.find(p=>p.id===id);if(!x)return;
  x.enabled=!x.enabled;markDirty(100);queueLiveFxRefresh(isMaster,trackId);refreshMixerInsertBadges();
  if(!isMaster)queueInsertWaveformRefresh(trackId||selectedTrack()?.id||'');
  if(trackId||isMaster)openMixerInsertManager(trackId||'master');else render();
}
function presetParamsFor(plugin,preset){
  if(String(preset||'').startsWith('user:'))return structuredClone(pluginInfo.custom?.[plugin]?.[String(preset).slice(5)]||{});
  return structuredClone(pluginInfo.factory_params?.[plugin]?.[preset]||defaultPluginParams(plugin));
}
function changeInsertPreset(isMaster,id,preset,trackId=''){
  const x=insertArray(isMaster,trackId)?.find(p=>p.id===id);if(!x)return;
  x.preset=preset;x.params=presetParamsFor(x.plugin,preset);markDirty(100);queueLiveFxRefresh(isMaster,trackId);refreshMixerInsertBadges();
  if(!isMaster)queueInsertWaveformRefresh(trackId||selectedTrack()?.id||'');
}
function editorPresetChanged(isMaster,id,preset,trackId=''){
  changeInsertPreset(isMaster,id,preset,trackId);
  setTimeout(()=>openInsertEditor(isMaster,id,trackId),30);
}
function defaultPluginParams(kind){const schema=pluginInfo.schemas?.[kind]||{};return Object.fromEntries(Object.entries(schema).map(([k,v])=>[k,Number(v.default??0)]))}
function graphicEqEditorFields(schema,params,isMaster,id,trackId){
  return `<div class="geq-editor">
    <div class="geq-scale"><span>+12</span><span>0</span><span>-12</span></div>
    <div class="geq-bands">${Object.entries(schema).map(([k,v])=>{
      const freq=k.slice(1),value=Number(params[k]??v.default);
      return `<label class="geq-band" title="${freq} Hz · ${value.toFixed(1)} dB">
        <span class="geq-value" id="geq-val-${k}">${value.toFixed(1)}</span>
        <input class="plugin-param geq-slider" data-key="${k}" type="range" min="${v.min}" max="${v.max}" step="${v.step}" value="${value}" oninput="$('#geq-val-${k}').textContent=Number(this.value).toFixed(1);scheduleLivePluginParamCommit(${isMaster},'${id}','${trackId}')">
        <span class="geq-freq">${Number(freq)>=1000?(Number(freq)/1000).toFixed(Number(freq)%1000?1:0)+'k':freq}</span>
      </label>`;
    }).join('')}</div>
  </div>`;
}
function commitPluginEditorParams(isMaster,id,trackId=''){
  const x=insertArray(isMaster,trackId)?.find(p=>p.id===id);if(!x)return;
  const params={};$$('.plugin-param').forEach(el=>params[el.dataset.key]=Number(el.value));
  x.preset='custom';x.params=params;markDirty(80);queueLiveFxRefresh(isMaster,trackId);
  if(!isMaster)queueInsertWaveformRefresh(trackId||selectedTrack()?.id||'');
}
function pluginNumberKey(event,isMaster,id,trackId=''){if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur();commitPluginEditorParams(isMaster,id,trackId)}}
function scheduleLivePluginParamCommit(isMaster,id,trackId=''){
  const key=`param:${isMaster?'master':trackId}:${id}`;
  clearTimeout(liveFxRefreshTimers[key]);
  liveFxRefreshTimers[key]=setTimeout(()=>{delete liveFxRefreshTimers[key];commitPluginEditorParams(isMaster,id,trackId)},65);
}
function livePluginControlChanged(key,value,source,isMaster,id,trackId=''){
  syncPluginControl(key,value,source);
  scheduleLivePluginParamCommit(isMaster,id,trackId);
}
function syncPluginControl(key,value,source){
  const number=$(`#plugin-param-${CSS.escape(key)}`),knob=document.querySelector(`[data-knob-key="${CSS.escape(key)}"]`);
  if(source!=='number'&&number)number.value=value;
  if(source!=='knob'&&knob)knob.value=value;
  const target=knob?.closest('.plugin-knob-shell');if(target){const min=Number(knob.min),max=Number(knob.max),v=Number(value),pct=max>min?(v-min)/(max-min):0;target.style.setProperty('--knob-turn',`${-135+pct*270}deg`)}
}
function pluginSetupTheme(plugin=''){
  const key=String(plugin||'').toLowerCase();
  if(key.includes('eq')||key.includes('filter')||key.includes('tone'))return 'eq';
  if(key.includes('comp')||key.includes('limiter')||key.includes('gate'))return 'dynamics';
  if(key.includes('reverb')||key.includes('room')||key.includes('plate')||key.includes('hall'))return 'space';
  if(key.includes('delay')||key.includes('echo')||key.includes('slap'))return 'delay';
  if(key.includes('satur')||key.includes('drive')||key.includes('distort')||key.includes('tube'))return 'saturation';
  if(key.includes('chorus')||key.includes('flanger')||key.includes('phaser')||key.includes('widener'))return 'modulation';
  return 'studio';
}
function insertSetupIcon(theme){
  const paths={eq:`<path d="M4 18V8M10 18V4M16 18v-9M22 18v-5"/><path d="M2 18h24"/>`,dynamics:`<path d="M3 19h22M3 19V3"/><path d="m5 16 5-6 4-2 4-1 6-1"/><circle cx="14" cy="8" r="2"/>`,space:`<circle cx="14" cy="12" r="3"/><path d="M7 5a11 11 0 0 0 0 14M21 5a11 11 0 0 1 0 14M3 1a17 17 0 0 0 0 22M25 1a17 17 0 0 1 0 22"/>`,delay:`<path d="M3 7h13a7 7 0 1 1-7 7"/><path d="m12 11-3 3 3 3"/><circle cx="20" cy="7" r="2"/>`,saturation:`<path d="M3 14c3-16 5 16 9 0s6-12 12 0"/><path d="M3 3v22M3 14h22"/>`,modulation:`<path d="M2 16q3-12 6 0t6 0t6 0t6 0"/><path d="M2 23q3-12 6 0t6 0t6 0t6 0"/>`,studio:`<rect x="4" y="4" width="20" height="20" rx="4"/><circle cx="14" cy="14" r="6"/><circle cx="14" cy="14" r="2"/>`,vst3:`<rect x="3" y="4" width="22" height="20" rx="4"/><path d="M8 11h12M8 17h12M11 8v12M17 8v12"/>`};
  return `<span class="insert-setup-icon" aria-hidden="true"><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[theme]||paths.studio}</svg></span>`;
}
function insertSetupArtwork(theme){
  const curves={
    space:Array.from({length:9},(_,i)=>`<ellipse cx="360" cy="88" rx="${35+i*31}" ry="${12+i*7}" opacity="${.85-i*.07}" transform="rotate(${i*9-35} 360 88)"/>`).join(''),
    delay:Array.from({length:12},(_,i)=>`<path d="M${35+i*58} 132v-${100*Math.exp(-i/5)}" opacity="${1-i*.06}" stroke-width="${7-i*.3}"/>`).join(''),
    eq:'<path d="M15 112C100 115 105 60 155 73S240 141 300 97S390 24 440 63S520 117 565 87S653 40 705 58"/>',
    dynamics:'<path d="M30 140L260 87Q330 66 405 56L695 23"/><path d="M30 140L695 10" opacity=".16" stroke-dasharray="4 8"/>',
    saturation:'<path d="M10 90C50-35 65-35 100 90S150 215 190 90S240-35 280 90S330 215 370 90S420-35 460 90S510 215 550 90S600-35 640 90S690 215 730 90"/>',
    modulation:'<path d="M0 85Q45 10 90 85T270 85T450 85T630 85T810 85"/><path d="M0 105Q45 30 90 105T270 105T450 105T630 105T810 105" opacity=".3"/>',
    studio:'<circle cx="360" cy="88" r="65"/><circle cx="360" cy="88" r="40"/><path d="M60 88H265M455 88H660"/>'
  };
  return `<div class="fx-artwork" aria-hidden="true"><svg viewBox="0 0 720 176" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path class="fx-art-grid" d="M0 44H720M0 88H720M0 132H720M120 0V176M240 0V176M360 0V176M480 0V176M600 0V176"/>${curves[theme]||curves.studio}</svg></div>`;
}
function openInsertEditor(isMaster,id,trackId=''){
  const x=insertArray(isMaster,trackId)?.find(p=>p.id===id);if(!x)return;
  if(x.plugin==='vst3'){openVst3Config(isMaster,id,trackId);return;}
  const schema=pluginInfo.schemas?.[x.plugin]||{},custom=x.preset.startsWith('user:')?pluginInfo.custom?.[x.plugin]?.[x.preset.slice(5)]:null;
  const presets=pluginInfo.inserts?.[x.plugin]||['default'];
  const params=Object.keys(x.params||{}).length?x.params:(custom||presetParamsFor(x.plugin,x.preset));
  const theme=pluginSetupTheme(x.plugin),pluginTitle=pluginLabel(x.plugin),ownerLabel=isMaster?'Master channel':((trackById(trackId)?.name)||'Track channel');
  const fields=x.plugin==='graphic_eq_32'
    ?graphicEqEditorFields(schema,params,isMaster,id,trackId)
    :Object.entries(schema).map(([k,v])=>{const value=Number(params[k]??v.default);return `<label class="plugin-field plugin-field-knob"><span>${esc(k.replaceAll('_',' '))}</span><div class="plugin-control-pair"><div class="plugin-knob-shell" style="--knob-turn:${-135+((value-Number(v.min))/(Number(v.max)-Number(v.min)||1))*270}deg" title="${esc(k.replaceAll('_',' '))}"><input class="plugin-knob" data-knob-key="${k}" type="range" min="${v.min}" max="${v.max}" step="${v.step}" value="${value}" oninput="livePluginControlChanged('${k}',this.value,'knob',${isMaster},'${id}','${trackId}')"></div><input class="plugin-param plugin-number" id="plugin-param-${k}" data-key="${k}" type="number" min="${v.min}" max="${v.max}" step="${v.step}" value="${value}" oninput="livePluginControlChanged('${k}',this.value,'number',${isMaster},'${id}','${trackId}')" onblur="commitPluginEditorParams(${isMaster},'${id}','${trackId}')" onkeydown="pluginNumberKey(event,${isMaster},'${id}','${trackId}')"></div><small>${v.min} … ${v.max}</small></label>`}).join('');
  const editorInner=`${insertSetupArtwork(theme)}<div class="insert-setup-hero">${insertSetupIcon(theme)}<div class="insert-setup-overline">Insert FX</div><div class="insert-setup-title">${esc(pluginTitle)}</div><div class="insert-setup-subtitle">${esc(ownerLabel)} · setup</div></div><div class="insert-setup-panel"><label class="plugin-preset-row"><span>Preset</span><select onchange="editorPresetChanged(${isMaster},'${id}',this.value,'${trackId}')">${presets.map(p=>`<option value="${esc(p)}" ${p===x.preset?'selected':''}>${esc(p)}</option>`).join('')}</select></label><p class="hint">Il preset selezionato viene applicato realmente alla catena audio. I controlli sotto servono per creare una configurazione custom.</p><p class="hint">${x.plugin==='graphic_eq_32'?'Trascina graficamente i 32 fader di banda.':'Custom values are validated server-side.'}</p><div class="${x.plugin==='graphic_eq_32'?'':'plugin-param-grid'}">${fields||'<p class="hint">This processor currently exposes factory presets only.</p>'}</div><label class="preset-save-name"><span>Custom preset name</span><input id="customPresetName" maxlength="80" placeholder="My preset"></label><div class="modal-actions insert-setup-actions"><button onclick="applyInsertConfig(${isMaster},'${id}',false,'${trackId}')">Apply custom</button><button onclick="applyInsertConfig(${isMaster},'${id}',true,'${trackId}')">Save preset & apply</button><button onclick="${trackId||isMaster?`openMixerInsertManager('${trackId||'master'}')`:'closeExportMapping()'}">Cancel</button></div></div>`;
  const editorHtml=`<div class="insert-plugin-setup insert-theme-${theme}">${editorInner}</div>`;
  if(trackId||isMaster){
    showUtilityModal(`${pluginTitle} configuration`,editorHtml);
  }else{
    const m=$('#exportMapModal');if(!m)return;
    m.innerHTML=`<h3>${esc(pluginTitle)} configuration</h3>${editorHtml}`;m.classList.remove('hidden');
  }
}
async function applyInsertConfig(isMaster,id,savePreset,trackId=''){
  const x=insertArray(isMaster,trackId)?.find(p=>p.id===id);if(!x)return;
  const params={};$$('.plugin-param').forEach(el=>params[el.dataset.key]=Number(el.value));
  if(savePreset){
    const name=$('#customPresetName')?.value?.trim();if(!name)return toast('Enter a custom preset name');
    try{const r=await api('/api/presets',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({plugin:x.plugin,name,params})});pluginInfo=await api('/api/plugins');x.preset=r.preset;x.params={};toast('Custom preset saved')}catch(e){return toast(e.message)}
  }else{x.preset='custom';x.params=params}
  closeExportMapping();markDirty(100);queueLiveFxRefresh(isMaster,trackId);refreshMixerInsertBadges();
  if(!isMaster)queueInsertWaveformRefresh(trackId||selectedTrack()?.id||'');
  if(trackId||isMaster)openMixerInsertManager(trackId||'master');else render();
}
function openMixerInsertManager(owner){
  if(!current)return;
  const isMaster=owner==='master',track=isMaster?null:trackById(owner);
  if(!isMaster&&!track)return;
  const arr=isMaster?current.master_inserts:(track.inserts||[]);
  const title=isMaster?'MASTER inserts':`${track.name} · Inserts`;
  showUtilityModal(title,`<div class="mixer-insert-manager">
    <div class="insert-list">${arr.map((x,n)=>insertHtml(x,n,isMaster,isMaster?'':track.id)).join('')||'<div class="hint" style="padding:8px">No inserts configured.</div>'}</div>
    ${insertAddHtml(isMaster,isMaster?'':track.id)}
    <div class="utility-actions"><button class="utility-btn secondary" onclick="closeUtilityModal()">Chiudi</button></div>
  </div>`);
  requestAnimationFrame(()=>refreshPresetSelect(isMaster,isMaster?'':track.id));
}
function mixerHtml(){
  const limit=!projectIsMta()?null:mtaSlotLimit(),over=limit!==null&&current.tracks.length>limit;
  const metaPane=current.metadata_panel_visible?metaPaneHtml():'';
  const pianoPane=current.piano_panel_visible&&!pianoLabDetached?pianoChordLabHtml():'';
  return `<div class="mixer-resizer" id="mixerResizer" title="Trascina per ridimensionare il mixer" role="separator" aria-orientation="horizontal" tabindex="0"><span></span></div><div class="mixer-pane" id="mixer">
    <div class="dock-tabs"><button class="dock-tab active">Mixer</button><button id="realtimeBtn" class="dock-tab realtime-toggle ${current.realtime_meter_enabled?'active':''}" onclick="toggleRealtimeMeters()">RealTime</button>
      <button class="dock-tab" onclick="toggleMuteAll()">${current.tracks.length&&current.tracks.every(t=>t.mute)?'Unmute all':'Mute all'}</button><button class="dock-tab" onclick="toggleSoloAll()">${current.tracks.length&&current.tracks.every(t=>t.solo)?'Unsolo all':'Solo all'}</button><button class="dock-tab" onclick="toggleAllPlugins()">${[...(current.master_inserts||[]),...current.tracks.flatMap(t=>t.inserts||[])].some(x=>x.enabled)?'Bypass all FX':'Enable all FX'}</button>
      <div class="automix-control"><label class="switch"><input type="checkbox" ${current.auto_mix_enabled?'checked':''} onchange="setAutoMix(this.checked)"><span></span></label><b>Auto Mix</b><select id="autoMixStyle" onchange="changeAutoMixStyle(this.value)"><option value="balanced" ${current.auto_mix_style==='balanced'?'selected':''}>Balanced</option><option value="studio" ${current.auto_mix_style==='studio'?'selected':''}>Studio</option><option value="live" ${current.auto_mix_style==='live'?'selected':''}>Live</option><option value="gentle" ${current.auto_mix_style==='gentle'?'selected':''}>Gentle</option></select><button onclick="showAutoMixInfo()">?</button></div>
      <span class="capacity-badge ${over?'over':''}">${!projectIsMta()?`${current.tracks.length} project tracks · unrestricted DAW project`:`${current.tracks.length} project tracks · ${limit} ${current.target} output slots`}</span>
    </div>
    <div class="channels">${current.tracks.map((t,i)=>channelHtml(t,i)).join('')}<div class="master-divider" aria-hidden="true"></div>${masterChannelHtml()}</div>
  </div>${metaPane}${pianoPane}<div id="exportMapModal" class="modal-card export-map-modal hidden"></div>`;
}

const PIANO_NOTE_NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const PIANO_QUALITY_INTERVALS={maj:[0,4,7],min:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],dim:[0,3,6],dim7:[0,3,6,9],aug:[0,4,8],sus2:[0,2,7],sus4:[0,5,7]};
let pianoChordNotes=new Set(),pianoShiftCollecting=false,pianoAudioCtx=null,pianoResizeState=null;
function pianoEnsureAudio(){pianoAudioCtx=pianoAudioCtx||new(window.AudioContext||window.webkitAudioContext)();pianoAudioCtx.resume?.();return pianoAudioCtx}
function pianoMidiName(midi){const n=Number(midi);return `${PIANO_NOTE_NAMES[((n%12)+12)%12]}${Math.floor(n/12)-1}`}
function pianoPlayMidi(midi,duration=.75){try{const ctx=pianoEnsureAudio(),now=ctx.currentTime,master=ctx.createGain(),o1=ctx.createOscillator(),o2=ctx.createOscillator();const f=440*Math.pow(2,(Number(midi)-69)/12);o1.type='triangle';o2.type='sine';o1.frequency.value=f;o2.frequency.value=f*2;master.gain.setValueAtTime(.0001,now);master.gain.exponentialRampToValueAtTime(.16,now+.012);master.gain.exponentialRampToValueAtTime(.0001,now+duration);o1.connect(master);o2.connect(master);master.connect(ctx.destination);o1.start(now);o2.start(now);o1.stop(now+duration+.03);o2.stop(now+duration+.03)}catch(e){}}
function pianoRecognizeChord(notes){const pcs=[...new Set([...notes].map(n=>((Number(n)%12)+12)%12))].sort((a,b)=>a-b);if(pcs.length<2)return pcs.length?PIANO_NOTE_NAMES[pcs[0]]:'—';const qualities=[['maj7','maj7'],['m7','m7'],['dim7','dim7'],['7','7'],['maj',''],['min','m'],['dim','dim'],['aug','aug'],['sus2','sus2'],['sus4','sus4']];for(const root of pcs){const rel=pcs.map(p=>(p-root+12)%12).sort((a,b)=>a-b);for(const [q,label] of qualities){const ints=PIANO_QUALITY_INTERVALS[q];if(rel.length===ints.length&&rel.every((v,i)=>v===ints[i]))return PIANO_NOTE_NAMES[root]+label}}return pcs.map(p=>PIANO_NOTE_NAMES[p]).join(' · ')}
function pianoUpdateDisplay(){const name=$('#pianoChordName'),notes=$('#pianoChordNotes');if(name)name.textContent=pianoShiftCollecting?(pianoChordNotes.size?'…':'—'):pianoRecognizeChord(pianoChordNotes);if(notes)notes.textContent=[...pianoChordNotes].sort((a,b)=>a-b).map(pianoMidiName).join('  ')||'—';$$('.piano-key').forEach(k=>k.classList.toggle('active',pianoChordNotes.has(Number(k.dataset.midi))));if(pianoFloatingLab){const chord=pianoFloatingLab.querySelector('#detachedChord'),notesOut=pianoFloatingLab.querySelector('#detachedNotes');if(chord)chord.textContent=pianoRecognizeChord(pianoChordNotes);if(notesOut)notesOut.textContent=[...pianoChordNotes].sort((a,b)=>a-b).map(pianoMidiName).join('  ')||'—'}if(pianoLabPopup&&!pianoLabPopup.closed){const d=pianoLabPopup.document;const chord=d.getElementById('detachedChord'),notesOut=d.getElementById('detachedNotes');if(chord)chord.textContent=pianoRecognizeChord(pianoChordNotes);if(notesOut)notesOut.textContent=[...pianoChordNotes].sort((a,b)=>a-b).map(pianoMidiName).join('  ')||'—';d.querySelectorAll('.piano-key').forEach(k=>k.classList.toggle('active',pianoChordNotes.has(Number(k.dataset.midi))))}}
function pianoKeyClick(event,midi){if(event.shiftKey||pianoShiftCollecting){event.preventDefault();pianoChordNotes.add(Number(midi));pianoPlayMidi(midi,1.0);pianoUpdateDisplay();return}pianoChordNotes=new Set([Number(midi)]);pianoPlayMidi(midi,.7);pianoUpdateDisplay()}
function pianoShiftDown(e){if(e.key==='Shift'&&!pianoShiftCollecting){pianoShiftCollecting=true;pianoChordNotes.clear();pianoUpdateDisplay()}}
function pianoShiftUp(e){if(e.key==='Shift'&&pianoShiftCollecting){pianoShiftCollecting=false;pianoUpdateDisplay()}}
window.addEventListener('keydown',pianoShiftDown);window.addEventListener('keyup',pianoShiftUp);
function pianoPlayPreset(root,quality){const rootPc=PIANO_NOTE_NAMES.indexOf(root),base=60+rootPc,ints=PIANO_QUALITY_INTERVALS[quality]||PIANO_QUALITY_INTERVALS.maj;pianoChordNotes=new Set(ints.map(i=>base+i));ints.forEach((i,n)=>setTimeout(()=>pianoPlayMidi(base+i,1.1),n*18));pianoUpdateDisplay()}
function pianoClearChord(){pianoChordNotes.clear();pianoUpdateDisplay()}
function pianoKeyboardHtml(){
  const whiteMidis=[];let html='<div class="piano-keys">';
  for(let midi=48;midi<=71;midi++)if(![1,3,6,8,10].includes(midi%12))whiteMidis.push(midi);
  for(const midi of whiteMidis)html+=`<button type="button" class="piano-key white" data-midi="${midi}" onclick="pianoKeyClick(event,${midi})" title="${pianoMidiName(midi)}">${PIANO_NOTE_NAMES[midi%12]}</button>`;
  for(let midi=49;midi<=70;midi++){
    if(![1,3,6,8,10].includes(midi%12))continue;
    const previousWhite=whiteMidis.filter(n=>n<midi).length;
    // A black key straddles precisely two adjacent white keys; E-F and B-C have none.
    const x=previousWhite*30;
    html+=`<button type="button" class="piano-key black" style="left:${x-9}px" data-midi="${midi}" onclick="pianoKeyClick(event,${midi})" title="${pianoMidiName(midi)}"></button>`;
  }
  return html+'</div>';
}
let pianoLabDetached=false,pianoLabPopup=null,pianoFloatingLab=null;
function pianoOpenDetached(){
  if(pianoFloatingLab){pianoFloatingLab.focus();return}
  if(pianoLabPopup&&!pianoLabPopup.closed){pianoLabPopup.focus();return}
  let popup=null;try{popup=window.open('','mtaPianoChordLab','popup=yes,width=720,height=420,resizable=yes,scrollbars=yes')}catch(e){popup=null}
  if(!popup){pianoOpenFloating();return}
  pianoLabPopup=popup;pianoLabDetached=true;
  const popupCss=`body{background:#091620;color:#eaf8ff;font:13px system-ui;margin:12px}button,select{cursor:pointer} .piano-keys{position:relative;display:flex;width:480px;height:112px} .piano-key.white{box-sizing:border-box;flex:none;width:30px;height:110px;background:linear-gradient(white,#dce3e7);border:1px solid #80919c;border-radius:0 0 3px 3px;font-size:9px;display:flex;align-items:end;justify-content:center;padding-bottom:5px}.piano-key.black{position:absolute;z-index:2;top:0;width:18px;height:67px;border:1px solid #000;background:linear-gradient(#25313b,#030609);border-radius:0 0 3px 3px}.piano-key.active.white{background:#75bff3}.piano-key.active.black{background:#1479bf}.keys-scroll{overflow:auto;padding:12px 0}.presets{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.presets button{background:#193c54;color:white;border:1px solid #4d788c;border-radius:4px;padding:8px}.readout{font-size:21px}button:focus-visible{outline:2px solid #38bafa}`;
  const keyboard=pianoKeyboardHtml().replaceAll('onclick="pianoKeyClick(event,','onclick="window.opener.pianoDetachedKeyClick(event,');
  const qualities=[['maj','Maj'],['min','Min'],['7','7'],['maj7','Maj7'],['m7','m7'],['dim','Dim'],['dim7','Dim7'],['aug','Aug'],['sus2','Sus2'],['sus4','Sus4']];
  popup.document.open();popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Piano / Chord Lab</title><style>${popupCss}</style></head><body><div class="readout" id="detachedChord">—</div><small id="detachedNotes">—</small><p>Click: nota singola · Shift+click: costruisci un accordo</p><div class="presets"><select id="root">${PIANO_NOTE_NAMES.map(n=>`<option>${n}</option>`).join('')}</select>${qualities.map(([q,label])=>`<button onclick="opener.pianoPlayPreset(document.getElementById('root').value,'${q}')">${label}</button>`).join('')}<button onclick="opener.pianoClearChord()">Pulisci</button></div><div class="keys-scroll">${keyboard}</div><button onclick="window.close()">Ritorna al pannello</button><script>window.addEventListener('keydown',e=>{if(e.key==='Shift')opener.pianoShiftDown(e)});window.addEventListener('keyup',e=>{if(e.key==='Shift')opener.pianoShiftUp(e)});window.addEventListener('beforeunload',()=>opener.pianoPopupClosed());<\/script></body></html>`);popup.document.close();
  pianoUpdateDisplay();render();
}
function pianoOpenFloating(){
  if(pianoFloatingLab){pianoFloatingLab.focus();return}
  const floating=document.createElement('section');
  floating.id='pianoFloatingLab';floating.className='piano-floating-lab';floating.tabIndex=-1;
  const qualities=[['maj','Maj'],['min','Min'],['7','7'],['maj7','Maj7'],['m7','m7'],['dim','Dim'],['dim7','Dim7'],['aug','Aug'],['sus2','Sus2'],['sus4','Sus4']];
  floating.innerHTML=`<header class="piano-floating-head"><strong>Piano / Chord Lab</strong><button type="button" title="Chiudi finestra Piano / Chord Lab" aria-label="Chiudi finestra Piano / Chord Lab" onclick="pianoCloseDetached()">×</button></header><div class="piano-floating-body"><div class="piano-readout"><strong id="detachedChord">—</strong><small id="detachedNotes">—</small></div><p class="hint">Click: nota singola · Shift+click: accordo</p><div class="piano-preset-row"><select id="floatingPianoRoot" aria-label="Nota fondamentale">${PIANO_NOTE_NAMES.map(n=>`<option>${n}</option>`).join('')}</select><div class="piano-quality-grid">${qualities.map(([q,label])=>`<button type="button" onclick="pianoPlayPreset($('#floatingPianoRoot').value,'${q}')">${label}</button>`).join('')}</div></div><div class="piano-keyboard-scroll">${pianoKeyboardHtml()}</div><button type="button" class="utility-btn secondary" onclick="pianoClearChord()">Pulisci</button></div>`;
  document.body.appendChild(floating);pianoFloatingLab=floating;pianoLabDetached=true;
  const head=floating.querySelector('.piano-floating-head');let move=null;
  head.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;move={x:e.clientX,y:e.clientY,left:floating.offsetLeft,top:floating.offsetTop};head.setPointerCapture(e.pointerId)});
  head.addEventListener('pointermove',e=>{if(!move)return;floating.style.left=`${Math.max(0,move.left+e.clientX-move.x)}px`;floating.style.top=`${Math.max(0,move.top+e.clientY-move.y)}px`;floating.style.right='auto'});
  for(const eventName of ['pointerup','pointercancel'])head.addEventListener(eventName,()=>{move=null});
  floating.focus();render();pianoUpdateDisplay();
}
function pianoDetachedKeyClick(event,midi){pianoKeyClick(event,midi)}
function pianoPopupClosed(){pianoLabDetached=false;pianoLabPopup=null;if(current)render()}
function pianoCloseDetached(){if(pianoLabPopup&&!pianoLabPopup.closed)pianoLabPopup.close();if(pianoFloatingLab){pianoFloatingLab.remove();pianoFloatingLab=null}pianoPopupClosed()}
function pianoChordLabHtml(){const roots=PIANO_NOTE_NAMES.map(n=>`<option value="${n}">${n}</option>`).join('');const qs=[['maj','Maj'],['min','Min'],['7','7'],['maj7','Maj7'],['m7','m7'],['dim','Dim'],['dim7','Dim7'],['aug','Aug'],['sus2','Sus2'],['sus4','Sus4']];return `<aside class="piano-lab" id="pianoLab" style="--piano-lab-width:${Number(current.piano_panel_width_px||360)}px"><div class="piano-lab-resize left" data-piano-resize="left"></div><div class="piano-lab-resize right" data-piano-resize="right"></div><div class="dock-tabs piano-lab-head"><button class="dock-tab active">Piano / Chord Lab</button><button class="dock-close" onclick="pianoOpenDetached()" title="Apri in finestra separata e ridimensionabile">↗</button><button class="dock-close" onclick="togglePianoPanel()" title="Chiudi">×</button></div><div class="piano-lab-scroll"><div class="piano-readout"><strong id="pianoChordName">${esc(pianoRecognizeChord(pianoChordNotes))}</strong><small id="pianoChordNotes">${[...pianoChordNotes].sort((a,b)=>a-b).map(pianoMidiName).join('  ')||'—'}</small></div><p class="hint">Click: prova una nota. Tieni premuto <b>Shift</b> e fai click su più tasti per costruire un accordo; al rilascio di Shift viene mostrato il nome riconosciuto.</p><div class="piano-preset-row"><select id="pianoRoot">${roots}</select><div class="piano-quality-grid">${qs.map(([q,l])=>`<button type="button" onclick="pianoPlayPreset($('#pianoRoot').value,'${q}')">${l}</button>`).join('')}</div></div><div class="piano-keyboard-scroll">${pianoKeyboardHtml()}</div><div class="piano-lab-actions"><button class="utility-btn secondary" onclick="pianoClearChord()">Pulisci</button></div></div></aside>`}
function togglePianoPanel(){if(!current)return;if(pianoLabDetached){pianoCloseDetached();current.piano_panel_visible=false;render();markDirty(100);return}current.piano_panel_visible=!current.piano_panel_visible;render();markDirty(100)}
function bindPianoLabResizer(){
 const lab=$('#pianoLab');if(!lab||!current)return;
 $$('[data-piano-resize]').forEach(handle=>{
  handle.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType!=='touch')return;e.preventDefault();handle.setPointerCapture(e.pointerId);const box=lab.getBoundingClientRect();pianoResizeState={startX:e.clientX,startWidth:box.width,side:handle.dataset.pianoResize};document.body.classList.add('piano-lab-resizing')});
  handle.addEventListener('pointermove',e=>{if(!pianoResizeState||!handle.hasPointerCapture(e.pointerId))return;const delta=e.clientX-pianoResizeState.startX;const w=Math.max(250,Math.min(620,pianoResizeState.startWidth+(pianoResizeState.side==='left'?-delta:delta)));lab.style.setProperty('--piano-lab-width',`${w}px`);current.piano_panel_width_px=Math.round(w);updateMixerDockLayout()});
  const end=()=>{if(!pianoResizeState)return;pianoResizeState=null;document.body.classList.remove('piano-lab-resizing');markDirty(180)};handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
 })
}

function exportWindowHtml(){
  const limit=!projectIsMta()?null:mtaSlotLimit(),over=limit!==null&&current.tracks.length>limit;
  return `<div class="export-dialog"><div class="export-title">Final output</div>${over?`<div class="export-warning">Project has more tracks than ${current.target}. MTA export will ask how to merge tracks into ${limit} output slots.</div>`:''}<div class="export-format-grid"><button class="format-option" onclick="doExport('mta')"><span>▧ MTA (${!projectIsMta()?'MTA8 / MTA16':current.target})</span><span>Configura ›</span></button><button class="format-option" onclick="doExport('wav')"><span>♫ WAV</span><span>24 bit / PCM ›</span></button><button class="format-option" onclick="doExport('mp3')"><span>♫ MP3</span><span>Configura bitrate ›</span></button><button class="format-option" onclick="doExport('mlive_mp3')"><span>♫ MP3 M-Live / Merish</span><span>Lyrics + Chords + Marker ›</span></button><button class="format-option ${current.lyrics?.length?'':'disabled'}" ${current.lyrics?.length?'onclick="doExport(\'mp3g\')"':'disabled'}><span>▣ MP3+G</span><span>${current.lyrics?.length?'MP3 + CDG ›':'Lyrics richieste'}</span></button><button class="format-option" onclick="doExport('flac')"><span>♫ FLAC</span><span>Lossless ›</span></button><button class="format-option ${current.lyrics?.length?'':'disabled'}" ${current.lyrics?.length?'onclick="openKaraokeExport()"':'disabled'}><span>▣ MP4 Karaoke</span><span>${current.lyrics?.length?'Configura ›':'Lyrics richieste'}</span></button></div><div class="export-dialog-tools"><button id="exportPreviewStart" class="utility-btn secondary" onclick="previewExportMaster()">▶ Render &amp; Preview Master</button><button id="exportPreviewStop" class="utility-btn secondary export-preview-stop" onclick="stopExportPreview()" disabled>■ Stop anteprima</button><button class="utility-btn secondary" onclick="showMtaAnalysis()">⌁ MTA format analysis</button></div><div class="utility-actions"><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div></div>`;
}
let lyricsChordsEditorDraft=null;
let lyricsChordsEditorLyricsDraft=null;
let lyricsChordsEditorSelected=-1;
function editorDraftLyrics(){return lyricsChordsEditorLyricsDraft||current?.lyrics||[]}
function editorLineWords(line,lineIndex){
  const actual=(line?.words||[]).filter(w=>String(w.text||'').trim());
  if(actual.length)return actual.map((w,i)=>({...JSON.parse(JSON.stringify(w)),text:String(w.text||'').trim(),start_ms:Number(w.start_ms??line.time_ms??0),end_ms:Number(w.end_ms??w.start_ms??line.time_ms??0),index:i}));
  const lyrics=editorDraftLyrics(),tokens=String(line?.text||'').trim().split(/\s+/).filter(Boolean),next=lyrics?.[lineIndex+1];
  const start=Number(line?.time_ms||0),end=Number(line?.end_ms||next?.time_ms||start+Math.max(1200,tokens.length*420)),span=Math.max(1,end-start);
  return tokens.map((text,i)=>({text,start_ms:Math.round(start+span*i/Math.max(1,tokens.length)),end_ms:Math.round(start+span*(i+1)/Math.max(1,tokens.length)),syllables:[],index:i}));
}
function editorAutoAnchor(chord){
  const lyrics=editorDraftLyrics();if(!lyrics.length)return{line:0,word:0};
  let li=0;
  for(let i=0;i<lyrics.length;i++){const next=lyrics[i+1]?.time_ms??(lyrics[i].end_ms||Infinity);if(chord.time_ms>=lyrics[i].time_ms&&chord.time_ms<next){li=i;break}if(chord.time_ms>=lyrics[i].time_ms)li=i}
  const words=editorLineWords(lyrics[li],li);if(!words.length)return{line:li,word:0};
  let wi=0,best=Infinity;
  words.forEach((w,i)=>{const mid=(Number(w.start_ms)+Number(w.end_ms))/2,d=Math.abs(mid-Number(chord.time_ms||0));if(d<best){best=d;wi=i}});
  return{line:li,word:wi};
}
function editorChordAnchor(chord){
  const lyrics=editorDraftLyrics();
  if(chord?.manual_anchor&&chord.anchor_line_time_ms!=null&&chord.anchor_word_index!=null){const li=lyrics.findIndex(l=>Number(l.time_ms)===Number(chord.anchor_line_time_ms));if(li>=0)return{line:li,word:Number(chord.anchor_word_index)}}
  return editorAutoAnchor(chord);
}
function lyricsChordsEditorHtml(){
  const lyrics=editorDraftLyrics(),chords=lyricsChordsEditorDraft||[];
  const byLine=new Map();chords.forEach((ch,ci)=>{const a=editorChordAnchor(ch);const key=`${a.line}:${a.word}`;if(!byLine.has(key))byLine.set(key,[]);byLine.get(key).push({ch,ci})});
  const rows=lyrics.map((line,li)=>{const words=editorLineWords(line,li);const wordHtml=words.map((w,wi)=>{const chips=(byLine.get(`${li}:${wi}`)||[]).map(({ch,ci})=>`<button type="button" draggable="true" class="lc-chord ${lyricsChordsEditorSelected===ci?'selected':''} ${ch.manual_anchor?'manual':'auto'} ${ch.excluded?'excluded':''}" data-chord-index="${ci}" onclick="event.stopPropagation();selectLyricsChord(${ci})" ondragstart="dragLyricsChord(event,${ci})" title="${ch.excluded?'Escluso dall’output':(ch.manual_anchor?'Associazione manuale':'Posizione automatica')} · ${fmtTime(Number(ch.time_ms||0)/1000)}">${esc(transposeChordLabel(ch.chord,current.pitch_semitones||0))}</button>`).join('');const split=wi<words.length-1?`<button type="button" class="lc-split-word" onclick="event.stopPropagation();splitLyricsEditorLine(${li},${wi+1})" title="Dividi la riga dopo questa parola">↵</button>`:'';return `<span class="lc-word" data-line-index="${li}" data-word-index="${wi}" ondragover="event.preventDefault()" ondrop="dropLyricsChord(event,${li},${wi})" onclick="assignSelectedLyricsChord(${li},${wi})"><span class="lc-chord-slot">${chips}</span><span class="lc-token">${esc(w.text)}</span>${split}</span>`}).join('');const merge=li<lyrics.length-1?`<button type="button" class="utility-btn compact secondary lc-merge" onclick="mergeLyricsEditorLine(${li})" title="Accorpa con la riga successiva">Accorpa ↓</button>`:'';return `<div class="lc-line"><div class="lc-time">${fmtTime(Number(line.time_ms||0)/1000)}</div><div class="lc-words">${wordHtml}</div><div class="lc-line-actions">${merge}</div></div>`}).join('');
  const selected=lyricsChordsEditorSelected>=0?chords[lyricsChordsEditorSelected]:null;
  const excludeLabel=selected?.excluded?'Reincludi chord selezionato':'Escludi chord selezionato';
  return `<div class="lyrics-chords-editor"><div class="workflow-note"><b>Editor Lyrics + Chords</b><br>Trascina un accordo sopra una parola o selezionalo e fai clic sulla parola. Il simbolo ↵ divide una riga dopo quella parola; <b>Accorpa ↓</b> unisce la riga con la successiva. Gli accordi esclusi restano recuperabili nel progetto ma non vengono usati in playback, PDF o eventi sincronizzati MTA.</div><div class="lc-toolbar"><button type="button" class="utility-btn secondary" onclick="resetLyricsChordAnchors()">Ripristina posizioni automatiche</button><button type="button" class="utility-btn secondary" onclick="toggleSelectedLyricsChordExcluded()" ${selected?'':'disabled'}>${excludeLabel}</button><button type="button" class="utility-btn secondary" onclick="includeAllLyricsChords()">Reincludi tutti</button><button type="button" class="utility-btn primary accent" onclick="saveLyricsChordsEditor()">Salva editor e sincronizzazione MTA</button></div><div class="lc-scroll">${rows||'<div class="hint">Lyrics non disponibili.</div>'}</div></div>`;
}
function openLyricsChordsEditor(){if(!current?.lyrics?.length||!current?.chords?.length)return toast('Servono sia lyrics sia chords');lyricsChordsEditorLyricsDraft=JSON.parse(JSON.stringify(current.lyrics));lyricsChordsEditorDraft=JSON.parse(JSON.stringify(current.chords));lyricsChordsEditorSelected=-1;showUtilityModal('Editor Lyrics + Chords',lyricsChordsEditorHtml());document.querySelector('.utility-modal')?.classList.add('lyrics-chords-editor-modal')}
function refreshLyricsChordsEditor(){const body=document.querySelector('.utility-modal .lyrics-chords-editor');if(!body)return;body.outerHTML=lyricsChordsEditorHtml()}
function selectLyricsChord(index){lyricsChordsEditorSelected=Number(index);refreshLyricsChordsEditor()}
function dragLyricsChord(event,index){lyricsChordsEditorSelected=Number(index);event.dataTransfer?.setData('text/plain',String(index));if(event.dataTransfer)event.dataTransfer.effectAllowed='move'}
function assignLyricsChord(index,lineIndex,wordIndex){const ch=lyricsChordsEditorDraft?.[Number(index)],line=editorDraftLyrics()?.[Number(lineIndex)],word=editorLineWords(line||{},Number(lineIndex))[Number(wordIndex)];if(!ch||!line||!word)return;ch.excluded=false;ch.manual_anchor=true;ch.anchor_line_time_ms=Number(line.time_ms||0);ch.anchor_word_index=Number(wordIndex);ch.anchor_word_text=String(word.text||'');lyricsChordsEditorSelected=Number(index);refreshLyricsChordsEditor()}
function assignSelectedLyricsChord(lineIndex,wordIndex){if(lyricsChordsEditorSelected<0)return;assignLyricsChord(lyricsChordsEditorSelected,lineIndex,wordIndex)}
function dropLyricsChord(event,lineIndex,wordIndex){event.preventDefault();const raw=event.dataTransfer?.getData('text/plain'),idx=raw!==''?Number(raw):lyricsChordsEditorSelected;if(Number.isFinite(idx))assignLyricsChord(idx,lineIndex,wordIndex)}
function toggleSelectedLyricsChordExcluded(){if(lyricsChordsEditorSelected<0||!lyricsChordsEditorDraft?.[lyricsChordsEditorSelected])return;const ch=lyricsChordsEditorDraft[lyricsChordsEditorSelected];ch.excluded=!ch.excluded;refreshLyricsChordsEditor()}
function includeAllLyricsChords(){if(!lyricsChordsEditorDraft)return;lyricsChordsEditorDraft.forEach(ch=>ch.excluded=false);refreshLyricsChordsEditor()}
function chooseLyricsChordAnchor(index){
  const ch=lyricsChordsEditorDraft?.[Number(index)];if(!ch)return;
  const options=[];(editorDraftLyrics()||[]).forEach((line,li)=>{if(line.deleted||line.disabled)return;editorLineWords(line,li).forEach((w,wi)=>options.push(`<option value="${li}:${wi}">${li+1}. ${esc(w.text)} · ${fmtTime(Number(line.time_ms||0)/1000)}</option>`))});
  if(!options.length)return toast('Non ci sono parole lyrics disponibili');
  showUtilityModal('Associa chord a parola',`<div class="form-grid"><p>Puoi associare il chord <b>${esc(ch.chord)}</b> a una parola di qualsiasi linea lyrics.</p><label>Parola<select id="lcAnchorChoice">${options.join('')}</select></label><div class="form-actions"><button class="utility-btn primary" onclick="applyLyricsChordAnchorChoice(${Number(index)})">Associa</button><button class="utility-btn secondary" onclick="openLyricsChordsEditor()">Annulla</button></div></div>`);
}
function applyLyricsChordAnchorChoice(index){const raw=$('#lcAnchorChoice')?.value||'';const [li,wi]=raw.split(':').map(Number);openLyricsChordsEditor();setTimeout(()=>assignLyricsChord(index,li,wi),0)}
function resetLyricsChordAnchors(){if(!lyricsChordsEditorDraft)return;lyricsChordsEditorDraft.forEach(ch=>{ch.manual_anchor=false;ch.anchor_line_time_ms=null;ch.anchor_word_index=null;ch.anchor_word_text=''});lyricsChordsEditorSelected=-1;refreshLyricsChordsEditor()}
function editorWordPayload(word){return{text:String(word?.text||''),start_ms:Number(word?.start_ms||0),end_ms:Number(word?.end_ms??word?.start_ms??0),syllables:JSON.parse(JSON.stringify(word?.syllables||[]))}}
function splitLyricsEditorLine(lineIndex,splitIndex){
  const lyrics=editorDraftLyrics(),li=Number(lineIndex),line=lyrics?.[li];if(!line)return;
  const words=editorLineWords(line,li),cut=Number(splitIndex);if(!Number.isFinite(cut)||cut<=0||cut>=words.length)return toast('Scegli un punto interno alla riga');
  const left=words.slice(0,cut).map(editorWordPayload),right=words.slice(cut).map(editorWordPayload),oldTime=Number(line.time_ms||0),nextTime=Number(lyrics[li+1]?.time_ms||Infinity);
  let newTime=Math.max(oldTime+1,Number(right[0]?.start_ms||oldTime+1));if(Number.isFinite(nextTime))newTime=Math.min(newTime,Math.max(oldTime+1,nextTime-1));
  const originalEnd=line.end_ms!=null?Number(line.end_ms):null;
  const first={...JSON.parse(JSON.stringify(line)),text:left.map(w=>w.text).join(' '),words:left,end_ms:Math.max(oldTime,newTime-1)};
  const second={...JSON.parse(JSON.stringify(line)),time_ms:newTime,text:right.map(w=>w.text).join(' '),words:right,end_ms:originalEnd!=null?Math.max(newTime,originalEnd):null};
  lyrics.splice(li,1,first,second);
  (lyricsChordsEditorDraft||[]).forEach(ch=>{if(!ch.manual_anchor||Number(ch.anchor_line_time_ms)!==oldTime)return;const wi=Number(ch.anchor_word_index||0);if(wi>=cut){ch.anchor_line_time_ms=newTime;ch.anchor_word_index=wi-cut;ch.anchor_word_text=String(right[Math.max(0,Math.min(wi-cut,right.length-1))]?.text||'')}else ch.anchor_word_text=String(left[Math.max(0,Math.min(wi,left.length-1))]?.text||'')});
  refreshLyricsChordsEditor();
}
function mergeLyricsEditorLine(lineIndex){
  const lyrics=editorDraftLyrics(),li=Number(lineIndex),a=lyrics?.[li],b=lyrics?.[li+1];if(!a||!b)return;
  const aw=editorLineWords(a,li).map(editorWordPayload),bw=editorLineWords(b,li+1).map(editorWordPayload),aTime=Number(a.time_ms||0),bTime=Number(b.time_ms||0),offset=aw.length;
  lyrics.splice(li,2,{...JSON.parse(JSON.stringify(a)),text:[a.text,b.text].filter(Boolean).join(' ').replace(/\s+/g,' ').trim(),words:[...aw,...bw],end_ms:b.end_ms!=null?Number(b.end_ms):(a.end_ms!=null?Number(a.end_ms):null)});
  (lyricsChordsEditorDraft||[]).forEach(ch=>{if(!ch.manual_anchor)return;if(Number(ch.anchor_line_time_ms)===bTime){const wi=Number(ch.anchor_word_index||0);ch.anchor_line_time_ms=aTime;ch.anchor_word_index=offset+wi;ch.anchor_word_text=String(bw[Math.max(0,Math.min(wi,bw.length-1))]?.text||ch.anchor_word_text||'')}else if(Number(ch.anchor_line_time_ms)===aTime){const wi=Number(ch.anchor_word_index||0);ch.anchor_word_text=String(aw[Math.max(0,Math.min(wi,aw.length-1))]?.text||ch.anchor_word_text||'')}});
  refreshLyricsChordsEditor();
}
async function saveLyricsChordsEditor(){
  if(!current||!lyricsChordsEditorDraft||!lyricsChordsEditorLyricsDraft)return;
  current.lyrics=JSON.parse(JSON.stringify(lyricsChordsEditorLyricsDraft)).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));
  current.chords=JSON.parse(JSON.stringify(lyricsChordsEditorDraft)).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));
  try{const saved=await api('/api/projects/'+current.id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(current)});current=saved;projectDirty=false;lastHistoryState=projectSnapshot();await syncNativeProjectFile(saved.id);closeUtilityModal();render();toast('Editor Lyrics + Chords salvato: override applicati anche agli eventi MTA')}catch(e){toast(e.message)}
}

function metaPanelBodyHtml(expanded=false){
  const config={lyrics:['text','Lyrics'],chords:['chord','Chords'],markers:['label','Markers']},[key,label]=config[mixerMetaTab]||config.lyrics,rows=current[mixerMetaTab]||[];const displayValue=x=>mixerMetaTab==='chords'?transposeChordLabel(x[key],current.pitch_semitones||0):x[key];
  const resetButton=mixerMetaTab==='lyrics'?`<button class="tool danger" onclick="resetTimedData('lyrics')">Reset lyrics</button>`:mixerMetaTab==='chords'?`<button class="tool danger" onclick="resetTimedData('chords')">Reset chords</button>`:'';
  const hasLyrics=!!(current.lyrics||[]).length,hasChords=(current.chords||[]).some(ch=>!ch.excluded);
  const lyricsExports=mixerMetaTab==='lyrics'&&hasLyrics?`<button class="tool" onclick="downloadProjectLyrics(false)">TXT Lyrics</button>${hasChords?`<button class="tool" onclick="downloadProjectLyrics(true)">TXT Lyrics + Chords</button><button class="tool" onclick="downloadProjectChordPro()">ChordPro Lyrics + Chords</button><button class="tool accent" onclick="openLyricsChordsEditor()">Editor Lyrics + Chords</button>`:''}<label class="tool meta-color-tool" title="Colore chords nel PDF"><span>Chord color</span><input id="lyricsPdfChordColor${expanded?'Expanded':''}" type="color" value="#7B1FA2"></label><button class="tool" onclick="previewProjectLyricsPdf()">Anteprima PDF ${hasChords?'Lyrics + Chords':'Lyrics'}</button><button class="tool" onclick="downloadProjectLyricsPdf()">Scarica PDF ${hasChords?'Lyrics + Chords':'Lyrics'}</button>`:'';
  return `<div class="meta-tabs-content ${expanded?'meta-expanded-content':''}"><div class="meta-list">${rows.map(x=>`<div class="meta-line"><time>${fmtTime(x.time_ms/1000)}</time><span>${esc(displayValue(x))}</span></div>`).join('')||`<div class="hint">No synchronized ${label.toLowerCase()} yet.</div>`}</div><div class="meta-actions"><button class="tool" onclick="editTimed('${mixerMetaTab}')">Edit ${label.toLowerCase()}</button>${resetButton}${lyricsExports}</div>${expanded?'':`<textarea id="lyrics" hidden>${esc(linesToText(current.lyrics,'text'))}</textarea><textarea id="chords" hidden>${esc(linesToText(current.chords,'chord'))}</textarea><textarea id="markers" hidden>${esc(linesToText(current.markers,'label'))}</textarea>`}</div>`;
}
function metaPaneHtml(){
  return `<div class="meta-pane" id="metaPane"><div class="dock-tabs meta-dock-tabs"><button class="dock-tab ${mixerMetaTab==='lyrics'?'active':''}" onclick="showMetaPanel('lyrics')">Lyrics</button><button class="dock-tab ${mixerMetaTab==='chords'?'active':''}" onclick="showMetaPanel('chords')">Chords</button><button class="dock-tab ${mixerMetaTab==='markers'?'active':''}" onclick="showMetaPanel('markers')">Markers</button><button class="dock-expand" onclick="openExpandedMetaPanel()" title="Espandi in finestra dedicata">⛶</button><button class="dock-close" onclick="toggleMixerPanel('meta')" title="Nascondi Lyrics/Chords/Markers">×</button></div>${metaPanelBodyHtml(false)}</div>`;
}
function openExpandedMetaPanel(){
  if(!current)return;
  const label={lyrics:'Lyrics',chords:'Chords',markers:'Markers'}[mixerMetaTab]||'Lyrics';
  showUtilityModal(`Lyrics / Chords / Markers · ${label}`,`<div class="expanded-meta-window"><div class="dock-tabs meta-dock-tabs"><button class="dock-tab ${mixerMetaTab==='lyrics'?'active':''}" onclick="showExpandedMetaTab('lyrics')">Lyrics</button><button class="dock-tab ${mixerMetaTab==='chords'?'active':''}" onclick="showExpandedMetaTab('chords')">Chords</button><button class="dock-tab ${mixerMetaTab==='markers'?'active':''}" onclick="showExpandedMetaTab('markers')">Markers</button><button class="dock-close" onclick="closeUtilityModal()" title="Torna alla dimensione standard">↙</button></div><div id="expandedMetaBody">${metaPanelBodyHtml(true)}</div></div>`);
  document.querySelector('.utility-modal')?.classList.add('meta-expanded-modal');
}
function showExpandedMetaTab(tab){mixerMetaTab=tab;if(current){current.mixer_meta_tab=tab;markDirty(250)};const body=$('#expandedMetaBody');if(body)body.innerHTML=metaPanelBodyHtml(true);}

function mixerHeightBounds(){
  const main=document.querySelector('.main-area');
  const available=Math.max(180,Math.floor(main?.getBoundingClientRect().height||window.innerHeight||700));
  const min=180;
  const editorMin=Math.min(260,Math.max(120,Math.floor(available*.28)));
  const max=Math.max(min,Math.min(900,available-editorMin));
  return{min,max};
}
function applyMixerHeight(value,{persist=false}={}){
  if(!current)return;
  const {min,max}=mixerHeightBounds();
  const requested=Number(value||current.mixer_height_px||320);
  const height=Math.max(min,Math.min(max,Number.isFinite(requested)?requested:320));
  const main=document.querySelector('.main-area');
  if(main)main.style.setProperty('--mixer-height',`${height}px`);
  const dock=$('#mixerDock');if(dock)dock.style.height=`${height}px`;
  if(persist&&Number(current.mixer_height_px)!==height){current.mixer_height_px=Math.round(height);markDirty(180)}
  return height;
}
function updateMixerDockLayout(){
  const dock=$('#mixerDock');if(!dock||!current)return;
  const meta=!!current.metadata_panel_visible,piano=!!current.piano_panel_visible&&!pianoLabDetached;
  dock.classList.toggle('meta-hidden',!meta);
  dock.classList.toggle('piano-hidden',!piano);
  dock.classList.toggle('sidepanels-hidden',!meta&&!piano);
  const cols=['minmax(0,1fr)'];if(meta)cols.push('320px');if(piano)cols.push(`${Number(current.piano_panel_width_px||360)}px`);dock.style.gridTemplateColumns=cols.join(' ');
  applyMixerHeight(current.mixer_height_px||320);
  const mixer=$('#mixer');if(mixer)mixer.style.width='100%';
}
function bindMixerResizer(){
  const handle=$('#mixerResizer');if(!handle||!current)return;
  const finish=()=>{
    if(!mixerResizeState)return;
    document.body.classList.remove('mixer-resizing');
    const height=applyMixerHeight(mixerResizeState.height,{persist:true});
    mixerResizeState=null;
    if(height)current.mixer_height_px=Math.round(height);
  };
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0&&e.pointerType!=='touch')return;
    e.preventDefault();handle.setPointerCapture?.(e.pointerId);
    mixerResizeState={startY:e.clientY,startHeight:applyMixerHeight(current.mixer_height_px||320)||262,height:Number(current.mixer_height_px||320)};
    document.body.classList.add('mixer-resizing');
  });
  handle.addEventListener('pointermove',e=>{
    if(!mixerResizeState)return;
    mixerResizeState.height=mixerResizeState.startHeight-(e.clientY-mixerResizeState.startY);
    mixerResizeState.height=applyMixerHeight(mixerResizeState.height)||mixerResizeState.height;
  });
  handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
  handle.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    e.preventDefault();const {min,max}=mixerHeightBounds();let next=Number(current.mixer_height_px||320);
    if(e.key==='ArrowUp')next+=20;else if(e.key==='ArrowDown')next-=20;else if(e.key==='Home')next=min;else next=max;
    const height=applyMixerHeight(next,{persist:true});if(height)current.mixer_height_px=Math.round(height);
  });
}
window.addEventListener('resize',()=>{if(current)requestAnimationFrame(()=>applyMixerHeight(current.mixer_height_px||320))});
function updatePanelMenuButtons(){
  $('#metaPanelMenuBtn')?.classList.toggle('panel-hidden',!current?.metadata_panel_visible);
  $('#pianoPanelMenuBtn')?.classList.toggle('panel-hidden',!current?.piano_panel_visible);
}
// r281: Updating the dock must not rebuild all track lanes, waveforms and plugins.
// The full-screen editor already uses a local update; keep the dock just as cheap.
function updateDockMetadataPanel(){
  const dock=$('#mixerDock');if(!dock||!current)return false;
  const existing=$('#metaPane');
  if(!current.metadata_panel_visible){existing?.remove();updatePanelMenuButtons();updateMixerDockLayout();return true}
  const wrapper=document.createElement('div');wrapper.innerHTML=metaPaneHtml();
  const replacement=wrapper.firstElementChild;
  if(!replacement)return false;
  if(existing)existing.replaceWith(replacement);
  else{const piano=dock.querySelector('.piano-chord-lab, .piano-pane');if(piano)dock.insertBefore(replacement,piano);else{const exportMap=dock.querySelector('#exportMapModal');if(exportMap)dock.insertBefore(replacement,exportMap);else dock.appendChild(replacement)}}
  applyInterfaceLanguage(replacement);
  updatePanelMenuButtons();updateMixerDockLayout();
  return true;
}
function toggleMixerPanel(which){
  if(!current)return;
  if(which==='export'){openExportPanel();return}
  current.metadata_panel_visible=!current.metadata_panel_visible;
  if(!updateDockMetadataPanel())render();
  markDirty(100);focusMixer();
}
function showMetaPanel(kind='lyrics'){
  if(!current||!['lyrics','chords','markers'].includes(kind))return;
  mixerMetaTab=kind;current.mixer_meta_tab=kind;current.metadata_panel_visible=true;
  if(!updateDockMetadataPanel())render();
  markDirty(100);
}
function effectiveTrackChannels(t){
  if(Number(t?.channels)===1){
    const stereoFx=(t.inserts||[]).some(x=>x.enabled&&x.plugin==='stereo_imager');
    return stereoFx?2:1;
  }
  return 2;
}
function clampPan(v){const n=Number(v);return Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0}
function panLabel(v){const n=clampPan(v);if(Math.abs(n)<0.005)return 'C';return n<0?`L${Math.round(Math.abs(n)*100)}`:`R${Math.round(n*100)}`}
function updatePanUi(id,value){
  const n=clampPan(value),angle=n*55;
  const knob=$(`#pan-knob-${id}`),input=$(`#pan-input-${id}`),label=$(`#pan-label-${id}`);
  if(knob)knob.style.setProperty('--pan-angle',`${angle}deg`);
  if(input&&document.activeElement!==input)input.value=n.toFixed(2);
  if(label)label.textContent=panLabel(n);
}
function startPanDrag(event,id){
  if(event.button!==0&&event.pointerType!=='touch')return;
  event.preventDefault();event.stopPropagation();
  const t=trackById(id);if(!t)return;
  const startX=event.clientX,start=clampPan(t.pan);
  const move=ev=>setTrackPan(id,start+(ev.clientX-startX)/70);
  const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);markDirty(100)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});
}
function resetTrackPan(id){setTrackPan(id,0)}

function normalizeTrackGain(value){
  const text=String(value??'').trim().replace(',','.');if(!text)return null;
  const n=Number(text);return Number.isFinite(n)?Math.round(Math.max(-24,Math.min(24,n))*10)/10:null;
}
function trackGainDb(track){return normalizeTrackGain(track?.gain_db)??0}
function trackGainBaked(track,renderFilters){return !!renderFilters&&(track?.inserts||[]).some(x=>x.enabled)}
function updateTrackGainUi(id,value){
  const n=normalizeTrackGain(value)??0,knob=$(`#gain-knob-${id}`),input=$(`#gain-input-${id}`);
  if(knob){knob.style.setProperty('--pan-angle',`${n/24*135}deg`);knob.setAttribute('aria-valuenow',n.toFixed(1));knob.setAttribute('aria-valuetext',`${n.toFixed(1)} dB`)}
  if(input)input.value=n.toFixed(1);
}
function setTrackGain(id,value){
  const track=trackById(id),n=normalizeTrackGain(value);if(!track)return;
  if(n===null){updateTrackGainUi(id,trackGainDb(track));return}
  track.gain_db=n;updateTrackGainUi(id,n);markDirty(120);
  invalidateTrackAudioCache(id);clearPlaybackWarmCache();updatePlaybackGains();
  if(renderedMasterPlayback)queueRenderedMasterRefresh();
  else if(trackPlaybacks.some(item=>item.trackId===id&&item.gainBaked))queueLiveFxRefresh(false,id);
}
function resetTrackGain(id){setTrackGain(id,0)}
function trackGainKey(event,id){
  const track=trackById(id);if(!track||event.ctrlKey||event.metaKey||event.altKey)return;
  const step=event.shiftKey?1:0.1,delta={ArrowUp:step,ArrowRight:step,ArrowDown:-step,ArrowLeft:-step};
  if(event.key in delta){event.preventDefault();event.stopPropagation();setTrackGain(id,trackGainDb(track)+delta[event.key])}
  else if(['Home','End','0'].includes(event.key)){event.preventDefault();event.stopPropagation();setTrackGain(id,event.key==='End'?24:event.key==='Home'?-24:0)}
}
function startTrackGainDrag(event,id){
  if(event.button!==0&&event.pointerType!=='touch')return;
  const track=trackById(id);if(!track)return;
  event.preventDefault();event.stopPropagation();event.currentTarget?.focus?.({preventScroll:true});
  const x=event.clientX,y=event.clientY,start=trackGainDb(track),projectId=current.id,pointerId=event.pointerId;
  const move=ev=>{if(ev.pointerId!==pointerId)return;if(current?.id!==projectId){up();return}setTrackGain(id,start+(ev.clientX-x+y-ev.clientY)/5)};
  const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
}
function stepMixerNumber(kind,id,step){const input=$(`#${kind}-input-${id}`);if(!input)return;const value=Number(input.value)+step;if(kind==='gain')setTrackGain(id,value);else setTrackPan(id,value);input.focus({preventScroll:true})}
function trackGainControlHtml(t){
  const gain=trackGainDb(t),help=tr('Input gain before inserts · drag; double click = 0 dB','Gain di ingresso prima degli insert · trascina; doppio click = 0 dB');
  return `<div class="pan-control gain-control"><div id="gain-knob-${t.id}" class="pan-knob interactive gain-knob" style="--pan-angle:${gain/24*135}deg" role="slider" tabindex="0" aria-label="Gain ${esc(t.name)}" aria-valuemin="-24" aria-valuemax="24" aria-valuenow="${gain.toFixed(1)}" aria-valuetext="${gain.toFixed(1)} dB" title="${help}" onpointerdown="startTrackGainDrag(event,'${t.id}')" onkeydown="trackGainKey(event,'${t.id}')" ondblclick="resetTrackGain('${t.id}')"></div><div class="gain-readout"><span class="gain-label">Gain · dB</span><span class="mixer-number"><input id="gain-input-${t.id}" class="pan-value-input gain-value-input" type="number" min="-24" max="24" step="0.1" value="${gain.toFixed(1)}" onchange="setTrackGain('${t.id}',this.value)" onkeydown="if(event.key==='Enter')this.blur()" aria-label="Gain ${esc(t.name)} in dB" title="${help}"><span class="mixer-stepper"><button type="button" tabindex="-1" aria-label="Gain +" onclick="stepMixerNumber('gain','${t.id}',0.1)">▴</button><button type="button" tabindex="-1" aria-label="Gain −" onclick="stepMixerNumber('gain','${t.id}',-0.1)">▾</button></span></span></div></div>`;
}

function channelHtml(t,i){
  const anySolo=current.tracks.some(x=>x.solo),inaudible=t.mute||(anySolo&&!t.solo);
  const color=t.color||TRACK_COLORS[i%TRACK_COLORS.length],pan=clampPan(t.pan),angle=pan*55;
  const outChannels=effectiveTrackChannels(t),stereoByFx=Number(t.channels)===1&&outChannels===2;
  return `<div class="channel ${inaudible?'audibly-muted':''}" data-channel-track="${t.id}" style="--track-color:${color}">
    <div class="channel-name" data-track-name="${t.id}" title="Double click to rename track" ondblclick="beginMixerTrackNameEdit('${t.id}')">${esc(t.name)}</div>
    ${trackGainControlHtml(t)}
    <div class="pan-control">
      <span class="mixer-pan-title">Pan</span>
      <div id="pan-knob-${t.id}" class="pan-knob interactive" style="--pan-angle:${angle}deg" title="Pan ${pan.toFixed(2)} · trascina, doppio click = center" onpointerdown="startPanDrag(event,'${t.id}')" ondblclick="resetTrackPan('${t.id}')" role="slider" tabindex="0" aria-valuemin="-1" aria-valuemax="1" aria-valuenow="${pan.toFixed(2)}"></div>
      <span class="mixer-number"><input id="pan-input-${t.id}" class="pan-value-input" type="number" min="-1" max="1" step="0.01" value="${pan.toFixed(2)}" onchange="setTrackPan('${t.id}',this.value)" onkeydown="if(event.key==='Enter')this.blur()" aria-label="Pan ${esc(t.name)}"><span class="mixer-stepper"><button type="button" tabindex="-1" aria-label="Pan +" onclick="stepMixerNumber('pan','${t.id}',0.01)">▴</button><button type="button" tabindex="-1" aria-label="Pan −" onclick="stepMixerNumber('pan','${t.id}',-0.01)">▾</button></span></span>
      <span id="pan-label-${t.id}" class="pan-label">${panLabel(pan)}</span>
    </div>
    <div class="channel-buttons"><button data-mute-track="${t.id}" class="${t.mute?'on':''}" onclick="toggleBool(this,'${t.id}','mute')">M</button><button data-solo-track="${t.id}" class="${t.solo?'on':''}" onclick="toggleBool(this,'${t.id}','solo')">S</button><button class="channel-fx channel-insert-action ${t.inserts?.some(x=>x.enabled!==false)?'active':''} ${t.inserts?.length?'has-inserts':''} ${t.inserts?.length&&!t.inserts.some(x=>x.enabled!==false)?'all-bypassed':''}" onclick="openMixerInsertManager('${t.id}')" title="Manage channel inserts" aria-label="Manage inserts ${esc(t.name)}">FX${t.inserts?.length?` ${t.inserts.length}`:''}</button></div>
    <div class="channel-mode">${outChannels===1?'MONO':(stereoByFx?'STEREO · FX':'STEREO')}</div>
    <div class="channel-fader-area">
      <div class="fader-column"><input class="v-fader track-volume-range" data-volume-track="${t.id}" type="range" min="-60" max="12" step="0.5" value="${t.volume_db}" oninput="setTrackVolume('${t.id}',this.value)" ondblclick="resetTrackVolumeToUnity('${t.id}',event)" title="Volume · doppio click = 0 dB"></div>
      <div class="db-scale" aria-hidden="true"><span>+12</span><span>+6</span><span>0</span><span>-6</span><span>-12</span><span>-24</span><span>-36</span><span>-48</span><span>-60</span></div>
      <div class="meter-stack"><div id="peak-${t.id}" class="peak-led ${current.realtime_meter_enabled?'':'hidden'}" title="Peak 0 dBFS">PEAK</div><div class="meter-pair">${outChannels===1?`<div class="meter meter-realtime ${current.realtime_meter_enabled?'':'hidden'}" title="VU mono"><span id="vu-${t.id}-M" style="height:0%"></span><em>M</em></div>`:`<div class="meter meter-realtime ${current.realtime_meter_enabled?'':'hidden'}" title="VU Left"><span id="vu-${t.id}-L" style="height:0%"></span><em>L</em></div><div class="meter meter-realtime ${current.realtime_meter_enabled?'':'hidden'}" title="VU Right"><span id="vu-${t.id}-R" style="height:0%"></span><em>R</em></div>`}</div></div>
    </div>
    <input class="channel-value volume-number" id="mix-db-${t.id}" data-volume-number="${t.id}" type="number" min="-60" max="12" step="0.1" value="${Number(t.volume_db).toFixed(1)}" onchange="setTrackVolume('${t.id}',this.value)" onkeydown="if(event.key==='Enter')this.blur()" aria-label="Volume ${esc(t.name)} in dB" title="Volume in dB">
  </div>`;
}
function masterChannelHtml(){
  const v=current.master_volume_db||0,fx=current.master_inserts||[];
  return `<div class="channel master" style="--track-color:#644ce5"><div class="channel-name">MASTER</div><div class="gain-control-spacer" aria-hidden="true"></div><div class="pan-knob"></div><div class="channel-buttons"><button class="channel-fx master-fx channel-insert-action ${fx.some(x=>x.enabled!==false)?'active':''} ${fx.length?'has-inserts':''} ${fx.length&&!fx.some(x=>x.enabled!==false)?'all-bypassed':''}" onclick="openMixerInsertManager('master')" title="Manage master inserts" aria-label="Manage master inserts">FX${fx.length?` ${fx.length}`:''}</button></div><div class="channel-fader-area"><div class="fader-column"><input id="master-volume-range" class="v-fader" type="range" min="-60" max="12" step="0.5" value="${v}" oninput="setMasterVolume(this.value)" ondblclick="resetMasterVolumeToUnity(event)" title="Master volume · doppio click = 0 dB"></div><div class="db-scale" aria-hidden="true"><span>+12</span><span>+6</span><span>0</span><span>-6</span><span>-12</span><span>-24</span><span>-36</span><span>-48</span><span>-60</span></div><div class="meter-stack"><div id="peak-master" class="peak-led ${current.realtime_meter_enabled?'':'hidden'}" title="Master peak 0 dBFS">PEAK</div><div class="meter-pair master-meter-pair"><div class="meter meter-realtime ${current.realtime_meter_enabled?'':'hidden'}" title="Master Left"><span id="vu-master-L" style="height:0%"></span><em>L</em></div><div class="meter meter-realtime ${current.realtime_meter_enabled?'':'hidden'}" title="Master Right"><span id="vu-master-R" style="height:0%"></span><em>R</em></div></div></div></div><input class="channel-value volume-number" id="master-db" type="number" min="-60" max="12" step="0.1" value="${Number(v).toFixed(1)}" onchange="setMasterVolume(this.value)" onkeydown="if(event.key==='Enter')this.blur()" aria-label="Master volume in dB" title="Master volume in dB"></div>`;
}
async function setAutoMix(enabled){if(!current)return;try{collect();await api('/api/projects/'+current.id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(current)});const style=$('#autoMixStyle')?.value||current.auto_mix_style||'balanced';current=await api(`/api/projects/${current.id}/auto-mix`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled,style})});render();toast(enabled?'Auto Mix applied. Toggle off to restore your previous mix.':'Auto Mix removed; previous mix restored.')}catch(e){toast(e.message);render()}}
async function changeAutoMixStyle(style){current.auto_mix_style=style;if(current.auto_mix_enabled)await setAutoMix(true)}
function showAutoMixInfo(){alert('Auto Mix is reversible. It snapshots the current mix, applies conservative type-based headroom, panning, EQ/dynamics/space rules and a master preparation chain. Turning it off restores the snapshot. Always audition the result before export.')}

function bindModelInputs(){$$('.model-input').forEach(el=>el.addEventListener('change',()=>{if(el.dataset.k==='name')return;const t=current.tracks[+el.dataset.i];if(t){t[el.dataset.k]=el.value;markDirty()}}));refreshPresetSelect(false);refreshPresetSelect(true)}
function collect(){if(!current)return;$$('.model-input').forEach(el=>{const t=current.tracks[+el.dataset.i];if(t&&el.dataset.k!=='name')t[el.dataset.k]=el.value});/* Timed lyrics/chords/markers are structured project events. Hidden legacy textareas are display mirrors only and must never overwrite word timing, manual anchors, disabled/deleted flags, snapshots or MTA overrides. */}
function projectSnapshot(){return current?JSON.parse(JSON.stringify(current)):null}
function resetSessionHistory(){timelineTargetTrackId=null;persistedProjectSnapshot=projectSnapshot();projectDirty=false;undoStack=[];redoStack=[];historyProjectId=current?.id||null;lastHistoryState=projectSnapshot();timelineClipboard=null;updateEditActionState()}
function ensureSessionHistory(){if((current?.id||null)!==historyProjectId)resetSessionHistory();else if(!lastHistoryState&&current)lastHistoryState=projectSnapshot()}
function checkpointHistory(){if(!current)return;ensureSessionHistory();if(JSON.stringify(current)!==JSON.stringify(lastHistoryState)){undoStack.push(lastHistoryState);if(undoStack.length>100)undoStack.shift();redoStack=[];lastHistoryState=projectSnapshot();updateEditActionState()}}
async function persistCurrentProject(showToast=false){
  if(!current)return;
  if(current.collaboration_access_revoked)throw new Error('Condivisione terminata: conserva le modifiche locali e apri un progetto accessibile.');
  collect();
  globalThis.MtaCollaboration?.beforeSave(current);
  const projectId=current.id,mutationAtStart=projectMutationSerial;
  const payload=JSON.stringify(current);
  let saved;
  try{saved=await api('/api/projects/'+projectId,{method:'PUT',headers:{'content-type':'application/json'},body:payload});}
  catch(error){
    if(error.message==='PROJECT_COLLABORATION_CONFLICT')globalThis.MtaCollaboration?.conflict();
    if(error.message!=='PROJECT_AI_RESULTS_CHANGED')throw error;
    await reconcileAiProject(projectId);
    // Recollect after merging; a newer edit must never be replaced by the old payload.
    return persistCurrentProject(showToast);
  }
  if(!current||current.id!==projectId)return;
  if(projectMutationSerial!==mutationAtStart){
    globalThis.MtaCollaboration?.saved(saved);
    if(globalThis.MtaCollaboration?.mergeSaved)current=globalThis.MtaCollaboration.mergeSaved(JSON.parse(payload),current,saved);
    globalThis.MtaCollaboration?.saved(current);
    // A newer user edit happened in flight: never overwrite it with old server data.
    projectDirty=true;
    autosaveQueued=true;
    return;
  }
  current=saved;
  projectDirty=false;
  persistedProjectSnapshot=JSON.parse(JSON.stringify(saved));
  lastHistoryState=projectSnapshot();
  // A pending live update can settle only after the direct save is clean.
  globalThis.MtaCollaboration?.saved(current);
  $('#headerProjectName').textContent=current?.title||'—';
  if(showToast)toast('Progetto salvato');
}
async function restoreHistorySnapshot(snapshot,label){if(!snapshot||!current)return;const live=current,media=live.clip_library||[];current=JSON.parse(JSON.stringify(snapshot));for(const field of ['collaboration_revision','owner_user_id','shared_with_user_ids','collaboration_access_revoked']){if(Object.prototype.hasOwnProperty.call(live,field))current[field]=JSON.parse(JSON.stringify(live[field]));else delete current[field]}const known=new Set((current.clip_library||[]).map(x=>x.id));current.clip_library=[...(current.clip_library||[]),...media.filter(x=>!known.has(x.id))];selectedTrackId=current.tracks.some(t=>t.id===selectedTrackId)?selectedTrackId:(current.tracks[0]?.id||null);projectDirty=true;render();timingAudioChanged(new Set((current.tracks||[]).map(t=>t.id)));await persistCurrentProject(false);lastHistoryState=projectSnapshot();updateEditActionState();toast(label)}
async function undoEdit(){ensureSessionHistory();checkpointHistory();if(!undoStack.length)return toast('Nessuna operazione da annullare');const target=undoStack.pop();redoStack.push(projectSnapshot());await restoreHistorySnapshot(target,'Undo')}
async function redoEdit(){ensureSessionHistory();if(!redoStack.length)return toast('Nessuna operazione da ripristinare');undoStack.push(projectSnapshot());const target=redoStack.pop();await restoreHistorySnapshot(target,'Redo')}
function editTrackIds(){let ids=selectedTrackIds();if(!ids.length&&selectedTrackId)ids=[selectedTrackId];return ids}
function selectionBounds(){return[Math.round(Math.min(sel.a,sel.b)),Math.round(Math.max(sel.a,sel.b))]}
function clipId(){return'clip_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9)}
function selectedClipFragments(){if(!current)return[];const[a,b]=selectionBounds();if(b-a<2)return[];const ids=new Set(editTrackIds()),out=[];for(const t of current.tracks){if(!ids.has(t.id))continue;const delay=trackDelayMs(t);for(const c of t.clips||[]){const cs=Number(c.timeline_start_ms||0)+delay,ce=cs+(c.source_end_ms-c.source_start_ms),is=Math.max(a,cs),ie=Math.min(b,ce);if(ie>is)out.push({track_id:t.id,filename:t.filename,offset_ms:is-a,source_start_ms:c.source_start_ms+(is-cs),source_end_ms:c.source_start_ms+(ie-cs)})}}return out}
function removeRangeFromTracks(a,b,trackIds,ripple=false){
  const ids=new Set(trackIds),duration=Math.max(0,b-a);
  for(const t of current.tracks){
    if(!ids.has(t.id))continue;
    const delay=trackDelayMs(t),next=[];
    for(const c of t.clips||[]){
      const raw=Number(c.timeline_start_ms||0),cs=raw+delay,ce=cs+(c.source_end_ms-c.source_start_ms);
      if(ce<=a){next.push(c);continue}
      if(cs>=b){next.push(ripple?{...c,timeline_start_ms:raw-duration}:c);continue}
      if(cs<a)next.push({...c,id:clipId(),source_end_ms:c.source_start_ms+(a-cs)});
      if(ce>b){
        const visibleStart=ripple?a:b;
        next.push({...c,id:clipId(),source_start_ms:c.source_start_ms+(b-cs),timeline_start_ms:visibleStart-delay});
      }
    }
    t.clips_initialized=true;
    t.clips=next.sort((x,y)=>x.timeline_start_ms-y.timeline_start_ms);
  }
}
function splitSelectedTracksAt(ms){
  if(!current)return;
  const selected=selectedSegmentItems(),keys=new Set(selected.map(({track,clip})=>MtaTimelineRules.key(track,clip)));
  const ids=keys.size?new Set(selected.map(x=>x.track.id)):new Set(selectedTrackIds());
  if(!ids.size)return toast(tr('Select at least one timeline segment or track','Seleziona almeno un segmento della timeline o una traccia'));
  const at=Number(ms);if(!Number.isFinite(at))return;
  const point=Math.max(0,Math.round(at)),plans=[],nextSelection=new Set(selectedTimelineSegments);let count=0;
  for(const t of current.tracks){
    if(!ids.has(t.id)||t.kind==='midi')continue;
    const delay=trackDelayMs(t),out=[];
    for(const c of t.clips||[]){
      const key=MtaTimelineRules.key(t,c),raw=Number(c.timeline_start_ms||0),cs=raw+delay,ce=cs+(c.source_end_ms-c.source_start_ms);
      if((keys.size&&!keys.has(key))||point<=cs||point>=ce){out.push(c);continue}
      const sourceCut=c.source_start_ms+(point-cs),left={...c,id:clipId(),source_end_ms:sourceCut},right={...c,id:clipId(),source_start_ms:sourceCut,timeline_start_ms:point-delay};
      out.push(left,right);if(keys.has(key)){nextSelection.delete(key);nextSelection.add(MtaTimelineRules.key(t,left));nextSelection.add(MtaTimelineRules.key(t,right))}count++;
    }
    plans.push({track:t,clips:out.sort((x,y)=>x.timeline_start_ms-y.timeline_start_ms)});
  }
  if(!count)return toast(tr('No selected segment crosses the transport position','Nessun segmento selezionato attraversa la posizione del transport'));
  checkpointHistory();for(const plan of plans){plan.track.clips=plan.clips;plan.track.clips_initialized=true}
  selectedTimelineSegments=nextSelection;projectDirty=true;render();markDirty();timingAudioChanged(ids);toast(tr('Segments split: ','Segmenti divisi: ')+count);
}
function timelineJoinPair(){
  const items=selectedSegmentItems();if(items.length!==2||items[0].track.id!==items[1].track.id||items[0].track.kind==='midi')return null;
  items.sort((a,b)=>Number(a.clip.timeline_start_ms)-Number(b.clip.timeline_start_ms));
  const [left,right]=items;if(left.clip.source_end_ms<=left.clip.source_start_ms||right.clip.source_end_ms<=right.clip.source_start_ms||Number(left.clip.timeline_start_ms)+left.clip.source_end_ms-left.clip.source_start_ms!==Number(right.clip.timeline_start_ms))return null;
  return items;
}
async function joinSelectedTimelineSegments(){
  const pair=timelineJoinPair();if(!pair)return toast(tr('Select exactly two adjacent audio segments on the same track','Seleziona esattamente due segmenti audio adiacenti della stessa traccia'));
  return commitTimelineMedia('timeline/join',{track_id:pair[0].track.id,parts:pair.map(({track,clip})=>({track_id:track.id,clip_id:clip.id,filename:track.filename,source_start_ms:clip.source_start_ms,source_end_ms:clip.source_end_ms,expected_start_ms:MtaTimelineRules.start(track,clip)}))});
}


function paintSegmentSelection(){
  for(const el of document.querySelectorAll('.clip-block'))el.classList.toggle('segment-selected',selectedTimelineSegments.has(`${el.dataset.trackId}:${el.dataset.clipId}`));
  const joinButton=$('#toolJoin');if(joinButton)joinButton.disabled=!timelineJoinPair();
}
function selectedSegmentItems(){return (current?.tracks||[]).flatMap(t=>(t.clips||[]).filter(c=>selectedTimelineSegments.has(MtaTimelineRules.key(t,c))).map(c=>({track:t,clip:c})))}
function timingAudioChanged(ids){
  timelineAudioRevision++;
  for(const id of ids)invalidateTrackAudioCache(id);clearPlaybackWarmCache();timelineAudioDirty=true;
  if(waPlaybackActive&&!waPlaybackPaused)void rebuildTimelinePlayback();
}
async function rebuildTimelinePlayback(){
  const cursor=waProjectCursorMs(),renderFilters=waRenderFilters;stopPlayback();playCursorMs=cursor;
  try{await startWebAudioProjectPlayback(renderFilters,cursor);timelineAudioDirty=false}catch(e){toast(e.message)}
}
function moveSelectedSegments(wanted,anchor=null,free=false){
  const rulesProject=free?{...current,timeline_snap:'off',timeline_magnetic:false}:current;
  const delta=MtaTimelineRules.delta(rulesProject,selectedTimelineSegments,wanted,pxPerSec,anchor);if(!delta)return;
  const items=selectedSegmentItems(),ids=new Set(items.map(x=>x.track.id));checkpointHistory();
  for(const item of items)item.clip.timeline_start_ms+=delta;
  for(const t of current.tracks||[])if(ids.has(t.id))t.clips.sort((a,b)=>a.timeline_start_ms-b.timeline_start_ms);
  projectDirty=true;render();markDirty(80);timingAudioChanged(ids);
}
function beginTimelineClipDrag(event,trackId,clipId){
  if(timelineTool!=='select'||event.button!==0)return;
  const track=trackById(trackId),clip=track?.clips?.find(c=>String(c.id)===String(clipId));if(!clip)return;
  event.preventDefault();event.stopPropagation();cancelTrackContextLongPress();
  const key=MtaTimelineRules.key(track,clip),multiple=event.shiftKey||event.ctrlKey||event.metaKey;
  if(multiple&&selectedTimelineSegments.has(key)){selectedTimelineSegments.delete(key);paintSegmentSelection();return}
  if(!multiple&&!selectedTimelineSegments.has(key))selectedTimelineSegments.clear();
  timelineTargetTrackId=trackId;selectedTimelineSegments.add(key);sel={a:0,b:0};updateSel();paintSegmentSelection();$('#timelinePane')?.focus({preventScroll:true});
  const items=selectedSegmentItems().map(x=>({...x,el:document.querySelector(`.clip-block[data-track-id="${CSS.escape(x.track.id)}"][data-clip-id="${CSS.escape(x.clip.id)}"]`)}));
  const pid=event.pointerId,startX=event.clientX,pane=$('#timelinePane'),clickMs=pane?Math.max(0,(startX-pane.getBoundingClientRect().left+pane.scrollLeft)/pxPerSec*1000):playCursorMs;let delta=0,moved=false,destinationTrackId=trackId;
  timelineClipDrag={pointerId:pid};document.body.classList.add('moving-timeline-clip');
  const move=ev=>{if(ev.pointerId!==pid)return;ev.preventDefault();const over=document.elementFromPoint(ev.clientX,ev.clientY)?.closest?.('.lane[data-track]');destinationTrackId=over?.dataset.track||trackId;const cross=destinationTrackId!==trackId;if(Math.abs(ev.clientX-startX)<3&&!cross&&!moved)return;moved=true;delta=cross?crossTrackDragDelta(items,(ev.clientX-startX)/pxPerSec*1000,destinationTrackId,key):MtaTimelineRules.delta(current,selectedTimelineSegments,(ev.clientX-startX)/pxPerSec*1000,pxPerSec,key);
    $$('.lane').forEach(el=>el.classList.toggle('clip-transfer-target',cross&&el.dataset.track===destinationTrackId));
    for(const x of items)if(x.el)x.el.style.transform=`translateX(${delta/1000*pxPerSec}px)`;
    for(const t of current.tracks||[]){const copy={...t,clips:(t.clips||[]).map(c=>selectedTimelineSegments.has(MtaTimelineRules.key(t,c))?{...c,timeline_start_ms:c.timeline_start_ms+delta}:c)};drawWave(copy)}
  };
  const cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);timelineClipDrag=null;$$('.clip-transfer-target').forEach(el=>el.classList.remove('clip-transfer-target'));document.body.classList.remove('moving-timeline-clip');for(const x of items)if(x.el)x.el.style.transform='';};
  const finish=ev=>{if(ev.pointerId!==pid)return;cleanup();if(!moved)goToTimestamp(clickMs);if(moved&&destinationTrackId!==trackId)void transferSelectedSegmentsToTrack(destinationTrackId,delta);else if(moved&&delta)moveSelectedSegments(delta,key);else for(const t of current.tracks||[])drawWave(t)};
  const cancel=ev=>{if(ev.pointerId!==pid)return;cleanup();for(const t of current.tracks||[])drawWave(t)};
  window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);
}
function refreshTimelineToolControls(){
  document.body.classList.toggle('timeline-select-tool',timelineTool==='select');
  for(const [id,active] of [['toolSelect',timelineTool==='select'],['toolSplit',timelineTool==='split'],['toolRange',timelineTool==='range'],['toolRipple',rippleEnabled]]){
    const button=$('#'+id);
    if(!button)continue;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  }
}
function setTimelineTool(tool){
  if(!['select','split','range'].includes(tool))return;
  timelineTool=tool;
  refreshTimelineToolControls();
}
function toggleRippleTool(){
  rippleEnabled=!rippleEnabled;
  refreshTimelineToolControls();
  toast(rippleEnabled?'Ripple attivo sulle tracce selezionate':'Ripple disattivato');
}

let timelineTargetTrackId=null,timelineMediaBusy=false;
function projectAllowsTrackKind(kind){return current?.target==='DAW_MIDI'||(kind==='midi'?current?.target==='MIDI':['DAW','MTA8','MTA16'].includes(current?.target))}
function timelineCreationMenu(afterId=null){
 const arg=afterId?`'${afterId}'`:'null';
 return `${projectAllowsTrackKind('audio')?`<button type="button" onclick="closeTrackContextMenu();createEmptyTimelineTrack('audio',${arg})">＋ ${tr('Empty audio track','Traccia audio vuota')}</button>`:''}${projectAllowsTrackKind('midi')?`<button type="button" onclick="closeTrackContextMenu();createEmptyTimelineTrack('midi',${arg})">＋ ${tr('Empty MIDI track','Traccia MIDI vuota')}</button>`:''}`;
}
function openProjectTimelineMenu(event){
 if(!current)return;event.preventDefault();event.stopPropagation();closeTrackContextMenu();
 const menu=document.createElement('div');menu.id='trackContextMenu';menu.className='track-context-menu';menu.setAttribute('role','menu');menu.tabIndex=-1;
 menu.innerHTML=timelineCreationMenu()+`<button type="button" onclick="closeTrackContextMenu();selectAllTimelineSegments()">${tr('Select all timeline segments','Seleziona tutti i segmenti della timeline')}</button>${timelineTool==='split'?`<button type="button" aria-keyshortcuts="S" onclick="closeTrackContextMenu();splitSelectedTracksAt(playCursorMs)">✂ ${tr('Split selected segments at transport','Dividi segmenti selezionati alla posizione del transport')}<kbd>S</kbd></button>`:''}<button type="button" ${timelineJoinPair()?'':'disabled'} onclick="closeTrackContextMenu();joinSelectedTimelineSegments()">⋈ ${tr('Join adjacent segments','Unisci segmenti adiacenti')}</button>`;
 document.body.appendChild(menu);menu.focus({preventScroll:true});const r=menu.getBoundingClientRect();menu.style.left=`${Math.max(8,Math.min(event.clientX,window.innerWidth-r.width-8))}px`;menu.style.top=`${Math.max(8,Math.min(event.clientY,window.innerHeight-r.height-8))}px`;
}
async function commitTimelineMedia(path,body){
 if(!current||timelineMediaBusy)return null;const pid=current.id;timelineMediaBusy=true;let ownsAutosave=false;document.body.classList.add('timeline-media-busy');
 showUtilityModal(tr('Timeline edit','Modifica timeline'),`<p role="status">${tr('Preparing audio…','Preparazione audio…')}</p>`);
 try{
  while(autosaveBusy){await new Promise(resolve=>setTimeout(resolve,20));if(current?.id!==pid)return null}
  await flushAutosave();if(current?.id!==pid)return null;
  if(projectDirty)throw Error(tr('Save the project before retrying','Salva il progetto prima di riprovare'));
  clearTimeout(autosaveTimer);autosaveBusy=true;ownsAutosave=true;
  const before=projectSnapshot(),result=await api(`/api/projects/${encodeURIComponent(pid)}/${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(current?.id!==pid)return null;
  current=result.project;
  const known=new Set((before.clip_library||[]).map(x=>x.id));before.clip_library=[...(before.clip_library||[]),...(current.clip_library||[]).filter(x=>!known.has(x.id))];
  undoStack.push(before);if(undoStack.length>100)undoStack.shift();redoStack=[];
  projectDirty=false;persistedProjectSnapshot=projectSnapshot();lastHistoryState=projectSnapshot();
  timelineSelectionOnly=true;selectedTrackIdSet.clear();selectedTrackId=null;
  timelineTargetTrackId=result.track_id;selectedTimelineSegments=new Set((result.clip_ids||[]).map(id=>`${result.track_id}:${id}`));
  render();updateEditActionState();timingAudioChanged(new Set(result.changed_track_ids||[result.track_id]));closeUtilityModal();$('#timelinePane')?.focus({preventScroll:true});
  await syncNativeProjectFile(pid,true);return result;
 }catch(error){closeUtilityModal();toast(error.message);return null}
 finally{timelineMediaBusy=false;document.body.classList.remove('timeline-media-busy');if(ownsAutosave)autosaveBusy=false;if(ownsAutosave&&autosaveQueued){autosaveQueued=false;markDirty(50)}}
}
async function createEmptyTimelineTrack(kind='audio',afterId=null){
 const name=prompt(tr('New track name','Nome della nuova traccia'),kind==='midi'?tr('MIDI track','Traccia MIDI'):tr('Audio track','Traccia audio'));if(name===null||!name.trim())return;
 await commitTimelineMedia('tracks/empty',{name:name.trim(),kind,after_track_id:afterId});
}
function openInsertProjectFileDialog(trackId){
 const track=trackById(trackId);if(!track||track.kind==='midi')return toast(tr('Choose an audio track','Scegli una traccia audio'));
 const files=(current.clip_library||[]).filter(x=>x.duration_ms>0);if(!files.length)return toast(tr('No audio files in this project','Nessun file audio nel progetto'));
 const start=Math.max(0,Math.round(playCursorMs||0));
 showUtilityModal(tr('Insert project audio','Inserisci audio del progetto'),`<p>${esc(track.name)} · ${fmtTime(start/1000,true)}</p><label>${tr('Project file','File del progetto')}<select id="timelineProjectFile">${files.map(x=>`<option value="${esc(x.id)}">${esc(x.name)} · ${esc(x.filename)}</option>`).join('')}</select></label><div class="utility-actions"><button class="utility-btn primary" onclick="insertProjectFileIntoTrack('${trackId}',document.getElementById('timelineProjectFile').value,${start})">${tr('Insert at transport','Inserisci al transport')}</button><button class="utility-btn secondary" onclick="closeUtilityModal()">${tr('Cancel','Annulla')}</button></div>`);
}
async function insertProjectFileIntoTrack(trackId,assetId,start){
 const asset=(current?.clip_library||[]).find(x=>x.id===assetId);if(!asset?.duration_ms)return;
 return commitTimelineMedia('timeline/transfer',{destination_track_id:trackId,start_ms:start,action:'copy',parts:[{filename:asset.filename,source_start_ms:0,source_end_ms:asset.duration_ms,offset_ms:0}]});
}
async function transferSelectedSegmentsToTrack(trackId,delta=0){
 const items=selectedSegmentItems();if(!items.length)return;
 const origin=Math.min(...items.map(x=>MtaTimelineRules.start(x.track,x.clip)));
 return commitTimelineMedia('timeline/transfer',{destination_track_id:trackId,start_ms:Math.max(0,Math.round(origin+delta)),action:'move',parts:items.map(({track,clip})=>({track_id:track.id,clip_id:clip.id,filename:track.filename,source_start_ms:clip.source_start_ms,source_end_ms:clip.source_end_ms,offset_ms:MtaTimelineRules.start(track,clip)-origin,expected_start_ms:MtaTimelineRules.start(track,clip)}))});
}
function crossTrackDragDelta(items,wanted,trackId,anchorKey){
 const target=trackById(trackId),origin=Math.min(...items.map(x=>MtaTimelineRules.start(x.track,x.clip))),anchor=items.find(x=>MtaTimelineRules.key(x.track,x.clip)===anchorKey)||items[0];
 let delta=Math.round(wanted),desired=MtaTimelineRules.start(anchor.track,anchor.clip)+delta;
 if(current.timeline_snap&&current.timeline_snap!=='off'){const grid=MtaTimelineRules.gridAt(current,desired),step=MtaTimelineRules.step(current,desired);delta=Math.round(grid.origin+Math.round((desired-grid.origin)/step)*step-MtaTimelineRules.start(anchor.track,anchor.clip))}
 return Math.max(Math.max(0,trackDelayMs(target))-origin,delta);
}

function copyTimelineSelection(){if(selectedSegmentItems().length)return editSelectedSegments('copy');const[a,b]=selectionBounds(),parts=selectedClipFragments();if(b-a<2)return toast('Seleziona prima un intervallo nella timeline');if(!parts.length)return toast('La selezione non contiene audio nelle tracce selezionate');timelineClipboard={duration_ms:b-a,parts};updateEditActionState();toast('Selezione copiata')}
function cutTimelineSelection(){if(selectedSegmentItems().length)return editSelectedSegments('cut');const[a,b]=selectionBounds(),ids=editTrackIds(),parts=selectedClipFragments();if(b-a<2)return toast('Seleziona prima un intervallo nella timeline');if(!ids.length||!parts.length)return toast('La selezione non contiene audio nelle tracce selezionate');checkpointHistory();timelineClipboard={duration_ms:b-a,parts};removeRangeFromTracks(a,b,ids,rippleEnabled);projectDirty=true;render();markDirty();updateEditActionState();toast(rippleEnabled?'Selezione tagliata con ripple':'Selezione tagliata')}
async function pasteTimelineSelection(destinationTrackId=timelineTargetTrackId){
 if(!current||!timelineClipboard?.parts?.length)return toast('Clipboard timeline vuota');
 const target=trackById(destinationTrackId)||(selectedTrackIdSet.size===1?trackById(selectedTrackId):null);
 if(!target)return toast(tr('Click the destination track on the timeline first','Fai prima click sulla traccia di destinazione nella timeline'));
 return commitTimelineMedia('timeline/transfer',{destination_track_id:target.id,start_ms:Math.max(0,Math.round(playCursorMs||0)),action:'copy',parts:timelineClipboard.parts});
}
function editSelectedSegments(action){
 const items=selectedSegmentItems();if(!items.length)return;const origin=Math.min(...items.map(x=>MtaTimelineRules.start(x.track,x.clip)));
 if(action!=='remove'){const parts=items.map(({track,clip})=>({track_id:track.id,filename:track.filename,clip_id:clip.id,offset_ms:MtaTimelineRules.start(track,clip)-origin,source_start_ms:clip.source_start_ms,source_end_ms:clip.source_end_ms}));timelineClipboard={duration_ms:Math.max(...parts.map(x=>x.offset_ms+x.source_end_ms-x.source_start_ms)),parts};updateEditActionState()}
 if(action==='copy')return;checkpointHistory();const ids=new Set(items.map(x=>x.track.id));for(const t of current.tracks||[])if(ids.has(t.id)){t.clips=t.clips.filter(c=>!selectedTimelineSegments.has(MtaTimelineRules.key(t,c)));t.clips_initialized=true}selectedTimelineSegments.clear();projectDirty=true;render();markDirty();timingAudioChanged(ids);
}

function removeTimelineSelection(){if(!current)return;if(timelineTool==='select'&&selectedSegmentItems().length)return editSelectedSegments('remove');const[a,b]=selectionBounds(),ids=editTrackIds();if(b-a<2)return toast('Seleziona prima un intervallo nella timeline');if(!ids.length)return toast('Seleziona almeno una traccia');checkpointHistory();removeRangeFromTracks(a,b,ids,rippleEnabled);projectDirty=true;render();markDirty();toast(rippleEnabled?'Parte rimossa con ripple':'Parte di traccia rimossa')}
function updateEditActionState(){const set=(id,v)=>{const e=$(id);if(e)e.disabled=!!v};set('#undoBtn',!undoStack.length);set('#redoBtn',!redoStack.length);set('#pasteBtn',!timelineClipboard?.parts?.length);set('#toolJoin',!timelineJoinPair())}
function markDirty(delay=650){
  if(!current)return;projectMutationSerial++;ensureSessionHistory();checkpointHistory();projectDirty=true;clearTimeout(autosaveTimer);if(!autosaveEnabled){updateEditActionState();return}autosaveTimer=setTimeout(()=>flushAutosave(false),delay);
}
async function syncNativeProjectFile(projectId,strict=false){
  if(!projectId||!currentUser?.native_single_user)return;
  try{
    const bridge=window.pywebview?.api||await waitForNativeApi();
    if(!bridge?.sync_project){if(strict)throw Error(tr('Native save bridge unavailable. Retry before closing.','Salvataggio nativo non disponibile. Riprova prima di chiudere.'));return;}
    const result=await bridge.sync_project(projectId);
    // Unbound native projects are durably stored in the workspace already.
    if(strict&&result?.ok===false&&result.bound!==false)throw Error(result.error||'Native project sync failed');
  }catch(e){if(strict){if(current?.id===projectId)projectDirty=true;throw e;}console.warn('Native project sync failed',e)}
}
async function flushAutosave(showToast=false){
  clearTimeout(autosaveTimer);autosaveTimer=null;
  if(!current)return;
  if(autosaveBusy){autosaveQueued=true;return}
  autosaveBusy=true;
  try{
    await persistCurrentProject(showToast);
    await syncNativeProjectFile(current?.id,true);
  }catch(e){projectDirty=true;if(showToast)toast(e.message);else toast('Autosave fallito: '+e.message)}
  finally{
    autosaveBusy=false;
    if(autosaveQueued){autosaveQueued=false;markDirty(50)}
  }
}
async function save(){
  if(!current)return toast('Nessun progetto aperto');
  clearTimeout(autosaveTimer);autosaveTimer=null;
  while(autosaveBusy)await new Promise(r=>setTimeout(r,25));
  collect();
  autosaveBusy=true;
  try{
    await persistCurrentProject(false);
    await syncNativeProjectFile(current.id,true);
    await refresh();
    toast('Progetto salvato manualmente');
  }catch(e){projectDirty=true;toast('Salvataggio fallito: '+e.message);throw e}
  finally{autosaveBusy=false}
}
function focusTrackShortcuts(id,event=null){
  const target=event?.target;
  if(target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
  const head=document.getElementById('head-'+id);if(!head)return;
  head.tabIndex=-1;head.focus({preventScroll:true});
}
function handleGeneratedTrackShortcut(event){
  if(!current||event.defaultPrevented||event.repeat||event.ctrlKey||event.metaKey||event.altKey||String(event.key).toLowerCase()!=='r')return false;
  const target=event.target,tag=String(target?.tagName||'').toLowerCase();
  const control=tag==='input'&&!['range','checkbox','radio','button','submit','reset','color'].includes(String(target.type).toLowerCase());
  if(control||tag==='textarea'||tag==='select'||target?.isContentEditable||target?.closest?.('[role="dialog"],dialog,.utility-modal'))return false;
  const track=trackById(selectedTrackId);if(!track||!(track.type==='click'||isGeneratedChordsTrack(track)))return false;
  event.preventDefault();closeTrackContextMenu();void refreshGeneratedTrackFromContext(track.id);return true;
}
function selectTrack(id,event=null){
  timelineTargetTrackId=id;timelineSelectionOnly=false;
  if(!trackById(id))return;
  const multi=!!(event&&(event.ctrlKey||event.metaKey));
  if(multi){
    if(selectedTrackIdSet.has(id)){
      if(selectedTrackIdSet.size>1)selectedTrackIdSet.delete(id);
    }else selectedTrackIdSet.add(id);
    selectedTrackId=selectedTrackIdSet.has(id)?id:([...selectedTrackIdSet][0]||id);
  }else{selectedTrackIdSet=new Set([id]);selectedTrackId=id}
  // Selection is a CSS/state-only change. Never rebuild canvases, waveforms,
  // mixer or plugin editors just because the user clicked a track.
  $$('.track-head').forEach(el=>{
    const tid=el.id.replace(/^head-/,'');
    el.classList.toggle('selected',selectedTrackIdSet.has(tid));
    el.classList.toggle('primary-selected',tid===selectedTrackId);
  });
  $$('.lane').forEach(el=>el.classList.toggle('edit-selected',selectedTrackIdSet.has(el.dataset.track)));
  refreshSelectedTrackInspector();
  updateSel();
  focusTrackShortcuts(selectedTrackId,event);
}
function refreshSelectedTrackInspector(){const panel=$('#inspector');if(!panel)return;const body=panel.querySelector('.inspector-body'),scroll=body?.scrollTop||0;panel.outerHTML=inspectorHtml();const next=$('#inspector .inspector-body');if(next){next.scrollTop=scroll;next.querySelectorAll('.model-input').forEach(el=>el.addEventListener('change',()=>{if(el.dataset.k==='name')return;const track=current.tracks[+el.dataset.i];if(track){track[el.dataset.k]=el.value;markDirty()}}))}}
function trackAudibleNow(track){
  if(!track||track.mute)return false;
  const anySolo=(current?.tracks||[]).some(t=>t.solo);
  return !anySolo||!!track.solo;
}
function playbackGainForTrack(track,item=null){
  if(!track)return 0;
  if(item?.respectMuteSolo!==false&&!trackAudibleNow(track))return 0;
  return dbToGain(Number(track.volume_db||0)+(item?.gainBaked?0:trackGainDb(track))+Number(current?.master_volume_db||0));
}
function updatePlaybackGains(){
  const now=audioCtx?.currentTime||0;
  for(const item of trackPlaybacks){
    const track=trackById(item.trackId);if(!track||!item.gainNode)continue;
    // Mixer controls are applied downstream of the media decoder. Never wait for
    // buffering or a new server preview before changing volume/mute/solo.
    item.gainNode.gain.cancelScheduledValues(now);
    item.gainNode.gain.setValueAtTime(playbackGainForTrack(track,item),now);
  }
}
function refreshRenderedMasterForMixState(){
  if(!renderedMasterPlayback)return;
  if(playbackPaused||!playAudio||playAudio.paused){renderedMasterDirty=true;return}
  if(renderedMasterRefreshPromise){renderedMasterRefreshQueued=true;return}
  renderedMasterRefreshQueued=false;
  renderedMasterRefreshPromise=(async()=>{
    const previous=playAudio,cursor=playCursorMs,token=++playbackToken;
    try{
      collect();
      await persistCurrentProject(false);
      const audio=new Audio(`/api/projects/${current.id}/preview-mix?t=${Date.now()}`);
      await new Promise((resolve,reject)=>{audio.addEventListener('loadedmetadata',resolve,{once:true});audio.addEventListener('error',()=>reject(new Error('Anteprima renderizzata non disponibile')),{once:true});audio.load()});
      if(token!==playbackToken){setRenderPlaybackPreparing(false);return}
      audio.currentTime=Math.min(cursor/1000/tempoRatio(),Math.max(0,(audio.duration||0)-0.01));
      renderedMasterBaseVolumeDb=Number(current?.master_volume_db||0);
      const graph=await attachPlaybackGraph(audio,{volume_db:0,pan:0},2,false,true,false);
      graph.gainNode.gain.setValueAtTime(1,audioCtx?.currentTime||0);
      await audio.play();
      try{previous.pause();previous.src=''}catch(e){}
      playAudio=audio;renderedMasterAudio=audio;masterPlaybackGainNode=graph.gainNode;masterMeterAnalysers=graph.analysers;
      renderedMasterDirty=false;
      if(current?.follow_playback_enabled)followPlayhead(playCursorMs/1000*pxPerSec,true);
      if(!playRaf)playRaf=requestAnimationFrame(movePlayhead);
    }catch(e){
      renderedMasterDirty=true;
      console.warn('Aggiornamento live del master renderizzato fallito',e);
    }finally{
      renderedMasterRefreshPromise=null;
      if(renderedMasterRefreshQueued){renderedMasterRefreshQueued=false;setTimeout(()=>refreshRenderedMasterForMixState(),0)}
    }
  })();
}
function applyLiveMuteSolo(){
  updatePlaybackGains();
  refreshRenderedMasterForMixState();
}
function queueRenderedMasterRefresh(delay=90){
  if(!renderedMasterPlayback)return;
  clearTimeout(liveFxRefreshTimers.master);
  liveFxRefreshTimers.master=setTimeout(()=>{
    delete liveFxRefreshTimers.master;
    refreshRenderedMasterForMixState();
  },delay);
}
async function refreshDynamicTrackPlayback(trackId){
  if(renderedMasterPlayback||playbackPaused||!playbackActuallyRunning())return;
  const track=trackById(trackId);if(!track)return;
  const oldIndex=trackPlaybacks.findIndex(item=>item.trackId===trackId);
  if(oldIndex<0)return;
  const oldItem=trackPlaybacks[oldIndex],wasClock=playAudio===oldItem.audio;
  try{
    collect();
    await persistCurrentProject(false);
    // Keep the old decoder audible while the processed replacement is built.
    // The replacement joins the central transport clock muted, then crossfades.
    const replacement=await makeTrackPlayback(track,true,false,true,true);installPlaybackRecovery(replacement);
    const expected=transportClockRunning?transportMediaSeconds():playCursorMs/1000/tempoRatio();
    replacement.audio.currentTime=Math.min(expected,Math.max(0,(replacement.audio.duration||0)-0.01));
    await waitForMediaBuffer(replacement.audio,track.name,1600);
    await replacement.audio.play();
    const locked=transportClockRunning?transportMediaSeconds():expected;
    try{replacement.audio.currentTime=Math.min(locked,Math.max(0,(replacement.audio.duration||locked)-0.005))}catch(e){}
    const now=audioCtx?.currentTime||0,target=playbackGainForTrack(track,replacement);
    replacement.gainNode.gain.cancelScheduledValues(now);replacement.gainNode.gain.setValueAtTime(0,now);replacement.gainNode.gain.linearRampToValueAtTime(target,now+.018);
    if(oldItem.gainNode){const oldNow=audioCtx?.currentTime||now,oldValue=oldItem.gainNode.gain.value;oldItem.gainNode.gain.cancelScheduledValues(oldNow);oldItem.gainNode.gain.setValueAtTime(oldValue,oldNow);oldItem.gainNode.gain.linearRampToValueAtTime(0,oldNow+.018)}
    trackPlaybacks.splice(oldIndex,1,replacement);
    if(wasClock)playAudio=replacement.audio;
    setTimeout(()=>{try{oldItem.audio.pause();oldItem.audio.removeAttribute('src');oldItem.audio.load()}catch(e){}},24);
  }catch(e){console.warn('Aggiornamento live FX traccia fallito',trackId,e)}
}
function queueLiveFxRefresh(isMaster,trackId='',delay=70){
  if(waPlaybackActive&&(isMaster||waMasterMixMode)){queueWebAudioMasterRefresh();return;}
  if(!playAudio&&!trackPlaybacks.length)return;
  if(renderedMasterPlayback){queueRenderedMasterRefresh(delay);return}
  if(isMaster){
    // Master inserts operate on the summed signal. In stem-render mode keep the
    // transport running and rebuild processed stems without stopping playback;
    // track controls themselves remain fully live in WebAudio.
    if(renderedStemPlayback){
      for(const t of current?.tracks||[]){
        clearTimeout(liveFxRefreshTimers[t.id]);
        liveFxRefreshTimers[t.id]=setTimeout(()=>{delete liveFxRefreshTimers[t.id];refreshDynamicTrackPlayback(t.id)},delay);
      }
    }
    return;
  }
  const id=trackId||selectedTrack()?.id||'';
  if(!id)return;
  clearTimeout(liveFxRefreshTimers[id]);
  liveFxRefreshTimers[id]=setTimeout(()=>{
    delete liveFxRefreshTimers[id];
    refreshDynamicTrackPlayback(id);
  },delay);
}
function toggleBool(btn,id,k){const t=trackById(id);if(!t)return;t[k]=!t[k];updateMuteSoloVisuals();applyLiveMuteSolo();markDirty();toast(k==='mute'?(t[k]?'Mute attivato':'Mute disattivato'):(t[k]?'Solo attivato':'Solo disattivato'))}
function toggleMuteAll(){
  if(!current?.tracks?.length)return;
  const next=!current.tracks.every(t=>t.mute);
  current.tracks.forEach(t=>{t.mute=next});updateMuteSoloVisuals();applyLiveMuteSolo();markDirty();render();toast(next?'Mute attivato su tutte le tracce':'Mute rimosso da tutte le tracce');
}
function toggleSoloAll(){
  if(!current?.tracks?.length)return;
  const next=!current.tracks.every(t=>t.solo);
  current.tracks.forEach(t=>{t.solo=next});updateMuteSoloVisuals();applyLiveMuteSolo();markDirty();render();toast(next?'Solo attivato su tutte le tracce':'Solo rimosso da tutte le tracce');
}
function toggleAllPlugins(){
  if(!current)return;
  const plugins=[...(current.master_inserts||[]),...current.tracks.flatMap(t=>t.inserts||[])];
  if(!plugins.length)return toast('Nessun plugin configurato');
  const enable=!plugins.some(x=>x.enabled);
  plugins.forEach(x=>{x.enabled=enable});
  for(const t of current.tracks){if(t.inserts?.length){queueInsertWaveformRefresh(t.id);queueLiveFxRefresh(false,t.id)}}
  if((current.master_inserts||[]).length)queueLiveFxRefresh(true,'');
  markDirty(100);refreshMixerInsertBadges();render();toast(enable?'Tutti i plugin abilitati':'Bypass di tutti i plugin attivato');
}
function updateMuteSoloVisuals(){
  if(!current)return;const anySolo=current.tracks.some(t=>t.solo);
  for(const t of current.tracks){
    const inaudible=t.mute||(anySolo&&!t.solo);
    $(`#head-${t.id}`)?.classList.toggle('audibly-muted',inaudible);
    $(`#lane-${t.id}`)?.classList.toggle('audibly-muted',inaudible);
    const ch=$(`[data-channel-track="${t.id}"]`);ch?.classList.toggle('audibly-muted',inaudible);
    $$(`[data-mute-track="${t.id}"]`).forEach(b=>b.classList.toggle('on',!!t.mute));
    $$(`[data-solo-track="${t.id}"]`).forEach(b=>b.classList.toggle('on',!!t.solo));
  }
}
function normalizeVolume(v){const n=Number(v);if(!Number.isFinite(n))return null;return Math.max(-60,Math.min(12,n))}
function setTrackVolume(id,v){
  const t=trackById(id),n=normalizeVolume(v);if(!t||n===null)return;
  t.volume_db=n;
  updatePlaybackGains();
  if(renderedMasterPlayback)queueRenderedMasterRefresh();
  $$(`[data-volume-track="${id}"]`).forEach(el=>{if(Number(el.value)!==n)el.value=n});
  $$(`[data-volume-number="${id}"]`).forEach(el=>{if(document.activeElement!==el||String(el.value)!==String(v))el.value=n.toFixed(1)});
  markDirty();
}
function dbToGain(db){return Math.pow(10,Number(db||0)/20)}
function resetTrackVolumeToUnity(id,event){
  event?.preventDefault();event?.stopPropagation();setTrackVolume(id,0);markDirty();
}
function resetMasterVolumeToUnity(event){
  event?.preventDefault();event?.stopPropagation();setMasterVolume(0);markDirty();
}
function setMasterVolume(v){
  const n=normalizeVolume(v);if(!current||n===null)return;
  current.master_volume_db=n;
  if($('#master-volume-range')&&Number($('#master-volume-range').value)!==n)$('#master-volume-range').value=n;
  if($('#master-db')&&document.activeElement!==$('#master-db'))$('#master-db').value=n.toFixed(1);
  updatePlaybackGains();
  if(waPlaybackActive&&waMasterMixMode){queueWebAudioMasterRefresh();}
  else if(waPlaybackActive){scheduleMasterFades(waProjectCursorMs(),audioCtx.currentTime)}
  else if(masterPlaybackGainNode){
    const liveDb=renderedMasterPlayback?n-renderedMasterBaseVolumeDb:n;
    masterPlaybackGainNode.gain.setValueAtTime(dbToGain(liveDb),audioCtx?.currentTime||0);
  }
  markDirty();
}
function setTrackPan(id,v){
  if(waPlaybackActive&&waMasterMixMode)queueWebAudioMasterRefresh();
  const t=trackById(id);if(!t)return;
  const n=clampPan(v);t.pan=n;updatePanUi(id,n);
  const item=trackPlaybacks.find(x=>x.trackId===id);
  if(item?.panner){const now=audioCtx?.currentTime||0;item.panner.pan.cancelScheduledValues(now);item.panner.pan.setValueAtTime(n,now);}
  if(renderedMasterPlayback)queueRenderedMasterRefresh();
  markDirty(120);
}


function bindTrackTimelineScroll(){
  const tracks=$('#trackColumn'),timeline=$('#timelinePane');if(!tracks||!timeline)return;
  let syncing=false;
  tracks.onscroll=()=>{if(syncing)return;syncing=true;timeline.scrollTop=tracks.scrollTop;uiState.trackTop=uiState.timelineTop=tracks.scrollTop;requestAnimationFrame(()=>syncing=false)};
  timeline.onscroll=()=>{uiState.timelineLeft=timeline.scrollLeft;if(syncing)return;syncing=true;tracks.scrollTop=timeline.scrollTop;uiState.trackTop=uiState.timelineTop=timeline.scrollTop;requestAnimationFrame(()=>syncing=false)};
}
function bindTrackResizer(){
  const handle=$('#trackResizer'),grid=$('#editorGrid');if(!handle||!grid)return;
  handle.onmousedown=e=>{
    e.preventDefault();const startX=e.clientX,startWidth=grid.getBoundingClientRect().width?$('#trackColumn').getBoundingClientRect().width:(Number(current.track_panel_width_px)||225);
    document.body.classList.add('resizing-tracks');
    const move=ev=>{const width=Math.max(projectIsMta()?210:160,Math.min(520,startWidth+ev.clientX-startX));current.track_panel_width_px=Math.round(width);grid.style.setProperty('--track-column-width',`${width}px`)};
    const up=()=>{window.removeEventListener('mousemove',move);window.removeEventListener('mouseup',up);document.body.classList.remove('resizing-tracks');markDirty(150)};
    window.addEventListener('mousemove',move);window.addEventListener('mouseup',up);
  };
}
// Waveform renderer is defined later with zoom-aware high-resolution envelope support.
function updateWaveProgress(trackId,pct,message){
  const box=$(`#wave-progress-${trackId}`),bar=$(`#wave-progress-bar-${trackId}`),label=$(`#wave-progress-label-${trackId}`);
  if(!box)return;box.classList.remove('hidden');if(bar)bar.style.width=`${Math.max(2,Math.min(100,Number(pct)||0))}%`;if(label)label.textContent=message||'Waveform…';
}
async function ensureWaveforms(validateExisting=false){
  // Selection/rerender must not trigger waveform work. Existing persisted peaks are
  // validated once when a project is opened; later renders only request missing peaks.
  // This keeps project opening fast while guaranteeing stale/missing waveforms are regenerated and saved.
  for(const t of current?.tracks||[]){
    if(t.kind==='midi'){drawWave(t);continue}
    if(t.waveform_peaks?.length){drawWave(t);if(!validateExisting)continue}
    if(waveformJobs[t.id])continue;
    try{
      const job=await api(`/api/projects/${current.id}/tracks/${t.id}/waveform-jobs`,{method:'POST'});
      if(job.status==='completed'&&job.result){t.waveform_peaks=job.result.peaks||[];t.waveform_revision=job.result.revision||'';drawWave(t);$(`#wave-progress-${t.id}`)?.classList.add('hidden');continue}
      waveformJobs[t.id]=job.id;pollWaveformJob(t.id,job.id);
    }catch(e){if(!t.waveform_peaks?.length)updateWaveProgress(t.id,0,'Waveform non disponibile')}
  }
}
async function pollWaveformJob(trackId,jobId){
  try{
    const job=await api(`/api/media-jobs/${jobId}`);updateWaveProgress(trackId,job.progress,job.message);
    if(job.status==='completed'){
      const t=trackById(trackId);if(t&&job.result){t.waveform_peaks=job.result.peaks||[];t.waveform_revision=job.result.revision||'';drawWave(t)}
      delete waveformJobs[trackId];$(`#wave-progress-${trackId}`)?.classList.add('hidden');return;
    }
    if(job.status==='failed'){delete waveformJobs[trackId];updateWaveProgress(trackId,0,'Waveform fallita');return}
    setTimeout(()=>pollWaveformJob(trackId,jobId),450);
  }catch(e){setTimeout(()=>pollWaveformJob(trackId,jobId),1000)}
}

function drawRuler(){const c=$('#ruler');if(!c)return;const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);x.fillStyle='#0b141e';x.fillRect(0,0,c.width,c.height);x.strokeStyle='#334b5e';x.fillStyle='#8298aa';x.font='9px sans-serif';const end=c.width/pxPerSec,step=end>300?30:end>120?10:end>60?5:1;for(let s=0;s<=end;s+=step){const p=s*pxPerSec;x.beginPath();x.moveTo(p,18);x.lineTo(p,30);x.stroke();x.fillText(fmtTime(s),p+3,12)}}
function projectBeatsPerBar(){return current?MtaTimelineRules.gridAt(current,playCursorMs||0).beats:4}
function shiftedAdaptiveBeatTimes(){const shift=Number(current?.metronome_shift_ms||0);return (current?.adaptive_tempo_map||[]).map(p=>Number(p.time_ms||0)+shift).filter(Number.isFinite).sort((a,b)=>a-b)}
function musicalTransportMode(){const known=current?.tempo_known||(current?.tempo_known!==false&&current?.base_bpm)||current?.original_bpm||current?.metronome_bpm||current?.musical_origin_ms!=null||current?.adaptive_tempo_map?.length||(Number(current?.bpm)>0&&Number(current.bpm)!==120);return current?.transport_time_mode==='musical'||(!['time','musical'].includes(current?.transport_time_mode)&&!!known)}
function transportMusicalPosition(ms){return new MtaMusicalClock.Clock(current||{}).position(ms)}
function formatMusicalPosition(ms){return new MtaMusicalClock.Clock(current||{}).format(ms)}
function parseMusicalPosition(text){return new MtaMusicalClock.Clock(current||{}).parse(text)}
function transportPositionText(ms=playCursorMs){return musicalTransportMode()?formatMusicalPosition(ms):fmtTime(ms/1000,true)}
function updateTransportSeekSlider(){
  const slider=$('#transportSeek'),label=$('#transportSeekLabel');if(!slider)return;
  const duration=projectDurationMs(),fraction=duration>0?Math.max(0,Math.min(1,playCursorMs/duration)):0;
  slider.disabled=!current||duration<=0;slider.value=String(Math.round(fraction*1000));
  const percentage=Math.round(fraction*100);if(label)label.textContent=percentage+'%';
  slider.setAttribute('aria-valuetext',percentage+'% · '+transportPositionText(playCursorMs));
}
function seekProjectFromSlider(value){
  if(!current)return;const duration=projectDurationMs();if(duration<=0)return;
  const fraction=Math.max(0,Math.min(1,Number(value)/1000));goToTimestamp(Math.round(duration*fraction));
}
function updateTransportPositionDisplay(){if($('#transportTime'))$('#transportTime').value=transportPositionText(playCursorMs);updateTransportSeekSlider()}
async function setTransportDisplayMode(mode){if(!current)return;mode=['time','musical'].includes(mode)?mode:'auto';current.transport_time_mode=mode;updateTransportPositionDisplay();updateTrackDelayUnitDisplay();updateTrackDelayUnitDisplay();try{await api(`/api/projects/${current.id}/transport-time-mode?mode=${mode}`,{method:'POST'})}catch(e){markDirty(100)}}
function setPlayCursor(ms){
  playCursorMs=Math.max(0,Math.round(ms));
  const playheadX=playCursorMs/1000*pxPerSec;
  if($('#playhead'))$('#playhead').style.left=playheadX+'px';
  followPlayhead(playheadX); updateTransportPositionDisplay();
}
// Only explicit positioning increments this revision; clock painting never does.
let transportPositionRevision=0;
function requestTransportPosition(ms){const value=Number(ms),target=Number.isFinite(value)?Math.max(0,Math.round(value)):0;++transportPositionRevision;setPlayCursor(target);return target}
function goToTimestamp(ms){const target=requestTransportPosition(ms);if(waPlaybackActive){const wasRunning=!waPlaybackPaused;waStopSources();waStartCursorMs=target;playCursorMs=target;if(wasRunning)waScheduleAll(target)}else{reanchorTransportClock(target);alignDynamicTracks(true)}updateTimedPlaybackOverlay(target)}
function setTransportTime(value){const ms=musicalTransportMode()?parseMusicalPosition(value):parseLyricsChordsEditorPosition(String(value||''));if(!Number.isFinite(ms)){toast(musicalTransportMode()?'Posizione non valida: usa Bar:Beats:Division:Ticks':'Timestamp non valido: usa m:ss.mmm o mm:ss.mmm');updateTransportPositionDisplay();return false}goToTimestamp(ms);return true}
function transportTimeKeydown(event){if(event.key==='Enter'){event.preventDefault();setTransportTime(event.currentTarget.value);event.currentTarget.blur()}else if(event.key==='Escape'){event.preventDefault();updateTransportPositionDisplay();event.currentTarget.blur()}}
function bindTimeline(){
  const el=$('#lanes'),pane=$('#timelinePane'),ruler=$('#ruler');
  if(!el||!pane)return;
  pane.tabIndex=0;
  el.addEventListener('pointerdown',e=>{if(e.button===0&&!e.target.closest?.('input,select,textarea,button'))pane.focus({preventScroll:true})},true);
  el.addEventListener('pointerdown',rememberSampleRange,true);
  let downX=0,downMs=0,moved=false;
  el.onpointerdown=e=>{
    if(timelineTool!=='select'||e.button!==0||e.target.closest?.('.clip-block'))return;
    const lane=e.target.closest?.('.lane[data-track]'),track=lane&&trackById(lane.dataset.track);if(!track)return;timelineTargetTrackId=track.id;
    const rect=pane.getBoundingClientRect(),time=(e.clientX-rect.left+pane.scrollLeft)/pxPerSec*1000;
    const clip=(track.clips||[]).find(c=>time>=effectiveClipStartMs(track,c)&&time<effectiveClipStartMs(track,c)+c.source_end_ms-c.source_start_ms);
    if(clip)beginTimelineClipDrag(e,track.id,clip.id);
  };
  el.onmousedown=e=>{
    if(e.button!==0)return;
    const lane=e.target?.closest?.('.lane[data-track]');if(lane)timelineTargetTrackId=lane.dataset.track;
    const r=pane.getBoundingClientRect();
    downX=e.clientX; moved=false;
    downMs=Math.max(0,(e.clientX-r.left+pane.scrollLeft)/pxPerSec*1000);
    if(timelineTool==='split'){e.preventDefault();splitSelectedTracksAt(downMs);goToTimestamp(downMs);return}
    if(timelineTool==='select'){if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey)selectedTimelineSegments.clear();paintSegmentSelection();sel={a:0,b:0};updateSel();goToTimestamp(downMs);return}
    dragging=true;sel.a=sel.b=downMs;updateSel();
  };
  window.onmousemove=e=>{
    if(!dragging||!$('#lanes'))return;
    const r=pane.getBoundingClientRect();
    if(Math.abs(e.clientX-downX)>3)moved=true;
    sel.b=Math.max(0,(e.clientX-r.left+pane.scrollLeft)/pxPerSec*1000);updateSel();
  };
  window.onmouseup=e=>{
    if(!dragging)return;
    dragging=false;
    if(!moved){sel={a:0,b:0};updateSel();goToTimestamp(downMs)}
  };
  if(ruler)ruler.onclick=e=>{
    pane.focus({preventScroll:true});
    selectedTimelineSegments.clear();paintSegmentSelection();
    const r=pane.getBoundingClientRect();
    goToTimestamp(Math.max(0,(e.clientX-r.left+pane.scrollLeft)/pxPerSec*1000));
  };
}
function updateSel(){const a=Math.min(sel.a,sel.b),b=Math.max(sel.a,sel.b),ids=new Set(selectedTrackIds()),visible=Math.abs(b-a)>2;$$('.lane-selection').forEach(s=>{const active=visible&&ids.has(s.dataset.selectionTrack);s.style.display=active?'block':'none';s.style.left=`${a/1000*pxPerSec}px`;s.style.width=`${Math.max(1,(b-a)/1000*pxPerSec)}px`});if($('#selectionInfo'))$('#selectionInfo').textContent=`${(a/1000).toFixed(3)} → ${(b/1000).toFixed(3)} s`;if($('#selectedTrackCount'))$('#selectedTrackCount').textContent=tr(`${ids.size} selected`,`${ids.size} selezionat${ids.size===1?'a':'e'}`)}

async function deleteTracksByIds(ids){
  if(!current||!ids?.length)return;
  const names=ids.map(id=>trackById(id)?.name).filter(Boolean);
  if(!confirm(`Eliminare ${ids.length===1?'la traccia':'le tracce'} ${names.join(', ')} dal progetto?`))return;
  clearTimeout(autosaveTimer);autosaveTimer=null;
  collect();
  const before=JSON.parse(JSON.stringify(current));
  const wanted=new Set(ids.map(String));
  current.tracks=(current.tracks||[]).filter(t=>!wanted.has(String(t.id)));
  selectedTrackIdSet=new Set([...selectedTrackIdSet].filter(id=>!wanted.has(String(id))));
  if(selectedTrackId&&wanted.has(String(selectedTrackId)))selectedTrackId=current.tracks[0]?.id||null;
  if(selectedTrackId&&!selectedTrackIdSet.size)selectedTrackIdSet=new Set([selectedTrackId]);
  render();
  try{
    const saved=await api(`/api/projects/${before.id}/delete-tracks`,{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({track_ids:ids,project:before})
    });
    current=saved;projectDirty=false;lastHistoryState=projectSnapshot();
    if(selectedTrackId&&!current.tracks.some(t=>t.id===selectedTrackId))selectedTrackId=current.tracks[0]?.id||null;
    render();
    void syncNativeProjectFile(saved.id);
    void refresh();
    toast(ids.length===1?'Traccia eliminata':'Tracce eliminate');
  }catch(e){
    current=before;selectedTrackId=current.tracks?.[0]?.id||null;selectedTrackIdSet=selectedTrackId?new Set([selectedTrackId]):new Set();render();toast('Cancellazione tracce fallita: '+e.message);
  }
}

async function deleteSelection(wholeSong){
  if(!current)return;
  if(wholeSong&&selectedSegmentItems().length){editSelectedSegments('remove');return}
  if(!wholeSong){
    let ids=selectedTrackIds();
    if(!ids.length&&selectedTrackId)ids=[selectedTrackId];
    if(!ids.length)return toast('Seleziona almeno una traccia');
    await deleteTracksByIds(ids);
    return;
  }
  const a=Math.round(Math.min(sel.a,sel.b)),b=Math.round(Math.max(sel.a,sel.b)),ids=selectedTrackIds();
  if(b-a<2)return toast('Seleziona prima un intervallo nella timeline');
  if(!ids.length)return toast('Seleziona almeno una traccia');
  await save();
  current=await api(`/api/projects/${current.id}/delete-range`,{
    method:'POST',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({start_ms:a,end_ms:b,track_ids:ids,ripple:rippleEnabled})
  });
  sel={a:0,b:0};render();toast(rippleEnabled?'Intervallo eliminato con ripple sulle tracce selezionate':'Intervallo eliminato dalle tracce selezionate');
}

function showMediaProgress(title,pct,message,detail='',cancelJobId=''){
  const raw=Number(pct),indeterminate=Number.isFinite(raw)&&raw<0,p=indeterminate?35:Math.max(0,Math.min(100,raw||0));
  setMobileBusy(indeterminate||p<100);
  const cancel=cancelJobId?`<div class="utility-actions"><button class="utility-btn danger-action ai-model-action-btn" onclick="cancelMediaJob('${esc(cancelJobId)}')">Annulla estrazione</button></div>`:'';
  const partial=detail?`<div class="workflow-note media-live-output">${esc(detail)}</div>`:'';
  showUtilityModal(title,`<div class="stem-progress-card"><div class="stem-progress-head"><b>${esc(title)}</b><span>${indeterminate?'…':p+'%'}</span></div><div class="stem-progress ${indeterminate?'indeterminate':''}"><div class="stem-progress-fill" style="width:${p}%"></div></div><div class="stem-progress-message">${esc(message||'')}</div>${partial}${cancel}</div>`);
  if(cancelJobId&&typeof window!=='undefined')window.mtaAiJobs?.origin?.(cancelJobId,$('#utilityBody')?.firstElementChild);
}
function mediaPartialText(job){
  const p=job?.partial;if(!p?.items?.length)return '';
  if(p.kind==='lyrics')return p.items.map(x=>x.text||'').filter(Boolean).join('\n');
  if(p.kind==='chords')return p.items.map(x=>{const ms=Number(x.time_ms||0),m=Math.floor(ms/60000),sec=Math.floor(ms/1000)%60;return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}  ${x.chord||''}`}).join('\n');
  return '';
}
async function cancelMediaJob(jobId){try{await api(`/api/media-jobs/${jobId}/cancel`,{method:'POST'});toast('Annullamento richiesto…')}catch(e){toast(e.message)}}
function uploadWithProgress(url,formData,title){
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('POST',url);
    xhr.setRequestHeader('X-MTA-Request','1');
    xhr.upload.onprogress=e=>{if(e.lengthComputable)showMediaProgress(title,Math.min(54,Math.round(e.loaded/e.total*54)),title==='Import MTA'?'Upload MTA':'Upload della traccia')};
    xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300){try{resolve(JSON.parse(xhr.responseText))}catch(e){reject(e)}}else reject(new Error(xhr.responseText||`HTTP ${xhr.status}`))};
    xhr.onerror=()=>reject(new Error('Errore di rete durante upload'));
    xhr.send(formData);
  });
}
async function pollMediaJob(jobId,title,onDone,onFinish=null,origin=null,retryCompletedRead=false){
  origin ||= $('#utilityBody')?.firstElementChild;
  window.mtaAiJobs?.origin?.(jobId,origin);
  clearTimeout(mediaProgressTimer);
  let completing=false;
  try{
    const job=await api(`/api/media-jobs/${jobId}`);
    if(['failed','cancelled'].includes(job.status))window.mtaAiJobs?.terminal?.(jobId);
    const live=mediaPartialText(job);
    const visible=!!(origin?.isConnected&&!origin.closest('.hidden'));
    if(visible){showMediaProgress(title,job.progress,job.message,live||job.error||'',job.cancel_supported&&['queued','running'].includes(job.status)?jobId:'');origin=$('#utilityBody')?.firstElementChild;window.mtaAiJobs?.origin?.(jobId,origin);}
    if(job.status==='completed'){completing=true;await onDone(job,visible);window.mtaAiJobs?.terminal?.(jobId);setMobileBusy(false);if(visible&&typeof window!=='undefined')window.mtaAiJobs?.handled?.(jobId);if(onFinish)onFinish(job);return}
    if(job.status==='failed'||job.status==='cancelled'){setMobileBusy(false);if(visible&&typeof window!=='undefined')window.mtaAiJobs?.handled?.(jobId);if(onFinish)onFinish(job);toast(job.status==='cancelled'?'Estrazione annullata':(job.error||'Operazione fallita'));return}
    mediaProgressTimer=setTimeout(()=>pollMediaJob(jobId,title,onDone,onFinish,origin,retryCompletedRead),500);
  }catch(e){
    if(e.retryableRead&&(!completing||retryCompletedRead)){
      const visible=!!(origin?.isConnected&&!origin.closest('.hidden'));
      if(visible){showMediaProgress(title,-1,tr('Waiting for the server database; the original job is retained','Database occupato: attesa sul job originale'));origin=$('#utilityBody')?.firstElementChild;window.mtaAiJobs?.origin?.(jobId,origin);}
      mediaProgressTimer=setTimeout(()=>pollMediaJob(jobId,title,onDone,onFinish,origin,retryCompletedRead),1000);
      return;
    }
    setMobileBusy(false);if(onFinish)onFinish(null);toast(e.message)
  }
}
async function blobToDataUrl(blob){return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(reader.error||new Error('Impossibile leggere il file generato'));reader.readAsDataURL(blob)})}
async function saveGeneratedBlob(blob,filename,mime='application/octet-stream'){
  const dot=filename.lastIndexOf('.'),ext=(dot>=0?filename.slice(dot+1):'').toLowerCase();
  const saveableExts=['pdf','txt','cho','json','wav','mp3','flac'];
  if(currentUser?.native_single_user&&window.pywebview?.api?.save_generated_file&&saveableExts.includes(ext)){
    const dataUrl=await blobToDataUrl(blob);
    const saved=await window.pywebview.api.save_generated_file(filename.replace(/\.[^.]+$/,''),ext,dataUrl);
    if(saved?.ok){toast(`File salvato in ${saved.path}`);return true}
    if(saved?.cancelled)return true;
  }
  if(typeof window.showSaveFilePicker==='function'&&saveableExts.includes(ext)){
    try{
      const labels={pdf:'PDF Document',cho:'ChordPro',txt:'Text File',json:'JSON',wav:'WAV Audio',mp3:'MP3 Audio',flac:'FLAC Audio'};
      const handle=await window.showSaveFilePicker({suggestedName:filename,types:[{description:labels[ext]||'Generated file',accept:{[mime||'application/octet-stream']:[`.${ext}`]}}]});
      const writable=await handle.createWritable();await writable.write(blob);await writable.close();toast(`File salvato: ${filename}`);return true;
    }catch(e){if(e?.name==='AbortError')return true;throw e}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500);return true;
}
async function saveGeneratedBlobToNativePath(blob,path){
  if(!path||!window.pywebview?.api?.save_generated_file_to_path)return false;
  const dataUrl=await blobToDataUrl(blob);
  const saved=await window.pywebview.api.save_generated_file_to_path(path,dataUrl);
  if(!saved?.ok)throw new Error('Salvataggio file nativo non riuscito');
  return true;
}
async function downloadWithProgress(url,filename,title,share=false,mime='application/octet-stream',nativeOutputPath=''){
  showMediaProgress(title,2,'Preparazione download');
  if(isMobileClient()&&mobileSaveRemoteFile(url,filename,mime,share)){
    setMobileBusy(false);$('#utilityBackdrop')?.classList.add('hidden');return;
  }
  const response=await fetchReadWithBusyRetry(url);
  if(!response.ok)throw await apiFailure(response);
  const total=Number(response.headers.get('content-length')||0),reader=response.body?.getReader(),chunks=[];let loaded=0,blob;
  if(reader){
    while(true){const {done,value}=await reader.read();if(done)break;chunks.push(value);loaded+=value.length;if(total)showMediaProgress(title,90+Math.round(loaded/total*10),'Download del file')}
    blob=new Blob(chunks,{type:mime||response.headers.get('content-type')||'application/octet-stream'});
  }else blob=await response.blob();
  if(nativeOutputPath){
    const saved=await saveGeneratedBlobToNativePath(blob,nativeOutputPath);
    if(!saved)await saveGeneratedBlob(blob,filename,mime||response.headers.get('content-type')||'application/octet-stream');
  }else await saveGeneratedBlob(blob,filename,mime||response.headers.get('content-type')||'application/octet-stream');
  setMobileBusy(false);$('#utilityBackdrop')?.classList.add('hidden');
}

async function addTrack(){
  const f=$('#newTrackFile')?.files?.[0];if(!f)return toast('Choose an MP3/WAV/audio file');lastSelectedAudioFile=f;
  await save();
  const fd=new FormData();fd.append('file',f);
  const mode=$('#newSync').value,off=parseInt($('#newOffset').value)||0,ref=$('#newRef').value;
  const q=`name=${encodeURIComponent(f.name.replace(/\.[^.]+$/,''))}&sync_mode=${mode}&offset_ms=${off}&reference_track_id=${encodeURIComponent(ref)}`;
  try{
    const job=await uploadWithProgress(`/api/projects/${current.id}/track-import-jobs?${q}`,fd,'Import traccia');
    showMediaProgress('Import traccia',job.progress,job.message,current.tracks.length===0?'Prima traccia: stima automatica BPM in corso.':'');
    pollMediaJob(job.id,'Import traccia',async completed=>{
      current=await api(`/api/projects/${current.id}`);
      selectedTrackId=current.tracks.at(-1)?.id;render();await refresh();
      $('#utilityBackdrop').classList.add('hidden');
      if($('#newTrackFile'))$('#newTrackFile').value='';
      toast(`Traccia importata${current.tracks.length===1?` · BPM ${current.bpm}`:''}`);
    });
  }catch(e){if($('#newTrackFile'))$('#newTrackFile').value='';toast(e.message)}
}
async function replaceTrack(id,input){
  const f=input.files[0];if(!f)return;
  const mode=prompt('Synchronization: keep, manual or auto','keep')||'keep';
  let off=0;if(mode==='manual')off=parseInt(prompt('Offset in milliseconds (+ later, - earlier)','0'))||0;
  const ref=current.tracks.find(t=>t.id!==id)?.id||'';
  const fd=new FormData();fd.append('file',f);
  try{
    showMediaProgress('Sostituzione traccia',1,'Preparazione upload');
    const url=`/api/projects/${current.id}/tracks/${id}/replace?sync_mode=${encodeURIComponent(mode)}&offset_ms=${off}&reference_track_id=${encodeURIComponent(ref)}`;
    current=await uploadWithProgress(url,fd,'Sostituzione traccia');
    showMediaProgress('Sostituzione traccia',100,'Traccia sostituita');
    render();await refresh();setTimeout(()=>$('#utilityBackdrop').classList.add('hidden'),350);
    toast('Track replaced');
  }catch(e){toast(e.message)}
}
function openStemWorkflow(){
  const stem=pluginInfo.stem_splitter||{};
  const textModels=pluginInfo.text_models||{},lyricsModels=textModels.lyrics||{},chordModels=textModels.chords||{};
  const lyricsModelOptions=(lyricsModels.models||[]).map(m=>`<option value="${esc(m.id)}" ${m.id===lyricsModels.default_model?'selected':''}>${esc(m.display_name)} · ${m.installed?'installato':'on-demand'}</option>`).join('');
  const chordModelMap=Object.fromEntries((chordModels.models||[]).map(m=>[m.id,m]));const chordEngineOptions=(chordModels.engines||[]).map(e=>`<option value="${esc(e.id)}" ${e.id===chordModels.default_engine?'selected':''} ${e.available?'':'disabled'}>${esc(e.display_name)}${e.model_id?' · '+(chordModelMap[e.model_id]?.installed?'installato':'on-demand'):' · no model'}</option>`).join('');
  const leadBacking=stem.lead_backing||{};const backingModels=(leadBacking.models||[]).map(m=>`<option value="${esc(m.id)}" ${m.id===leadBacking.default_model?'selected':''}>${esc(m.display_name)} · ${m.installed?'installato':(leadBacking.storage==='local'?'download locale':'download server')}</option>`).join('');
  const defaultName=current?.title||'Nuovo progetto da MP3';
  const profileMap=Object.fromEntries((stem.model_profiles||[]).map(p=>[p.model,p]));const models=(stem.models||['htdemucs_6s']).map(x=>{const p=profileMap[x]||{};return `<option value="${esc(x)}" ${x===stem.recommended_model?'selected':''}>${esc(p.display_name||x)}${p.stem_count?' · '+p.stem_count+' stem':''}</option>`}).join('');
  const stemCounts=[...new Set((stem.supported_stem_counts||[2,4,6]).map(Number).filter(n=>n>=2&&n<=64))].sort((a,b)=>a-b);
  const profiles=stem.model_profiles||[];
  const stemCountOptions=['<option value="0" '+(preferredStemCount===0?'selected':'')+'>Auto · model-driven</option>',...stemCounts.map(n=>{const p=profiles.find(x=>Number(x.stem_count)===n),labels=(p?.stem_labels||[]);const detail=labels.length&&labels.length<=8?' · '+labels.join(' / '):(p?.display_name?' · '+p.display_name:'');return `<option value="${n}" ${preferredStemCount===n?'selected':''}>${n} stem${esc(detail)}</option>`;})].join('');
  const rememberedFile=lastSelectedAudioFile&&/\.mp3$/i.test(lastSelectedAudioFile.name)?lastSelectedAudioFile:null;
  const remembered=rememberedFile?.name?`<div class="workflow-note">File MP3 già selezionato: <b>${esc(rememberedFile.name)}</b>. Verrà usato se non ne scegli un altro.</div>`:'';
  showUtilityModal('Importa brano e separa strumenti',`
    <div class="stem-workflow">
      <p class="hint"><span class="status-dot ${stem.available?'ok':'bad'}"></span>${stem.available?'Demucs disponibile. Il brano viene salvato subito nel progetto; la separazione continua in background.':'Demucs non è disponibile nel runtime corrente.'}</p>
      <label class="workflow-field"><span>Destinazione</span><select id="stemProjectMode" onchange="updateStemWorkflowMode()"><option value="existing" ${current?'selected':''}>Progetto corrente${current?`: ${esc(current.title)}`:''}</option><option value="new" ${current?'':'selected'}>Nuovo progetto persistente</option></select></label>
      <label class="workflow-field" id="stemProjectNameRow"><span>Nome nuovo progetto</span><input id="stemProjectTitle" maxlength="200" value="${esc(defaultName)}"></label>
      <div class="workflow-grid">
        <label class="workflow-field"><span>Tipo progetto</span><select id="stemProjectTarget"><option value="DAW">Multitrack DAW (audio)</option><option value="DAW_MIDI">Multitrack DAW + MIDI</option><option value="MTA8">MTA8</option><option value="MTA16">MTA16</option></select></label>
        <label class="workflow-field"><span>Modello AI</span><select id="stemWorkflowModel" onchange="const p=(pluginInfo.stem_splitter?.model_profiles||[]).find(p=>p.model===this.value);if(p)$('#stemWorkflowCount').value=String(p.stem_count)">${models}</select></label>
        <label class="workflow-field"><span>Numero stem</span><select id="stemWorkflowCount" onchange="setPreferredStemCount(this.value)">${stemCountOptions}</select></label>
        ${supportsLocalIosStems()?`<label class="workflow-field"><span>Elaborazione</span><select id="stemExecutionMode" onchange="setPreferredStemExecution(this.value)"><option value="auto" ${preferredStemExecution==='auto'?'selected':''}>Auto · locale se possibile</option><option value="local" ${preferredStemExecution==='local'?'selected':''}>Locale · Core ML</option><option value="server" ${preferredStemExecution==='server'?'selected':''}>Server cloud</option></select></label>`:''}
      </div>
      <label class="workflow-field"><span>Brano completo MP3</span><input id="stemWorkflowFile" type="file" accept=".mp3,audio/mpeg"></label>
      ${remembered}
      <label class="workflow-check"><input id="stemKeepOriginal" type="checkbox" checked> Mantieni anche la traccia “Original Mix” nel progetto</label>
      <label class="workflow-check"><input id="stemExtractLyrics" type="checkbox" onchange="$('#stemLyricsModelRow').classList.toggle('hidden',!this.checked)"> Estrai anche le lyrics</label>
      <label class="workflow-field hidden" id="stemLyricsModelRow"><span>Motore lyrics · OpenAI Whisper</span><select id="stemLyricsModel">${lyricsModelOptions}</select><button type="button" onclick="downloadStemTextModel('lyrics')">Scarica modello</button></label>
      <label class="workflow-check"><input id="stemExtractChords" type="checkbox" onchange="$('#stemChordsEngineRow').classList.toggle('hidden',!this.checked);updateStemChordEngineDisclosure()"> Estrai anche i chords</label>
      <label class="workflow-field hidden" id="stemChordsEngineRow"><span>Motore chords</span><select id="stemChordsEngine" onchange="updateStemChordEngineDisclosure()">${chordEngineOptions}</select><small id="stemChordEngineDisclosure"></small><button type="button" onclick="downloadStemTextModel('chords')">Scarica modello</button></label>
      <div class="workflow-note warning"><b>Nota sui tempi di elaborazione:</b> separazione stem, estrazione lyrics e analisi chords possono richiedere parecchio tempo in base alla durata del brano, ai modelli scelti e all’hardware disponibile.</div><label class="workflow-check"><input id="stemSplitBackingVocals" type="checkbox" onchange="updateBackingModelRow()"> Separa anche voce principale e backing vocals (secondo passaggio AI)</label><label class="workflow-field hidden" id="backingModelRow"><span>Modello Lead / Backing Vocals</span><select id="stemBackingVocalModel">${backingModels}<option value="ffmpeg-center-side">Fallback DSP center/side</option></select><button class="backing-model-download utility-btn primary" type="button" onclick="downloadSelectedBackingModel()">Scarica modello</button></label>
      <label class="workflow-check"><input id="stemSplitPercussions" type="checkbox" onchange="syncStemPercussionSelection('stem','checkbox')"> ${tr('Separate drums and percussions','Separa drums e percussioni')}</label>
      <label class="workflow-field hidden" id="stemPercussionMethodRow"><span>${tr('Percussion separation method','Metodo separazione percussioni')}</span><select id="stemPercussionMethod" disabled onchange="rememberPercussionMethod(this.value);syncStemPercussionSelection('stem','method')"><option value="dsp">DSP (fallback)</option><option value="mvsep-mega53">MVSep Mega 53 AI (Kick / Snare / Toms / Hi-hat / Percussion)</option><option value="drumsep-onnx">DrumSep ONNX (Kick / Snare / Toms / Cymbals)</option></select><button id="stemDrumsepDownload" class="utility-btn" type="button" hidden onclick="downloadDrumSepModel()">${tr('Download DrumSep model','Scarica modello DrumSep')}</button><span id="stemMega53Help" class="hint" hidden>${tr('Mega 53 requires the upstream runtime, YAML and verified checkpoint on the executing worker. Ask the administrator to configure it; see the administrator guide.','Mega 53 richiede runtime upstream, YAML e checkpoint verificato sul worker che esegue il modello. Chiedi all’amministratore di configurarli; consulta la guida amministratore.')}</span></label><label class="workflow-field"><span>${tr('Stems to extract','Stem da estrarre')}</span><select id="stemWorkflowTargets" onchange="syncStemPercussionSelection('stem','target')"><option value="all">${tr('All standard stems (Demucs)','Tutti gli stem standard (Demucs)')}</option><option value="lead_vocals">${tr('Lead vocals only (no backing vocals)','Solo voce principale (senza backing vocals)')}</option><option value="percussions">${tr('Percussions only','Solo percussioni')}</option><option value="drums_without_percussions">${tr('Drums without percussions','Drums senza percussioni')}</option><option value="bass">${tr('Bass only','Solo basso')}</option><option value="accompaniment">${tr('Accompaniment without bass','Accompagnamento senza basso')}</option><option value="other">${tr('Everything else (Other)','Tutto il resto (Other)')}</option><option value="kick">Kick</option><option value="snare">Snare</option><option value="toms">Toms</option><option value="cymbals">Cymbals</option></select></label>
      
      <div class="workflow-note">Il file originale viene sempre conservato in <b>Originals</b>. Il progetto viene salvato dopo l’import e dopo ogni stem aggiunto. Su iPhone/iPad, <b>Auto</b> usa Core ML sul dispositivo quando il modello richiesto è disponibile e ricade automaticamente sul server negli altri casi. I modelli locali vengono scaricati una sola volta e restano disponibili offline. 8 stem richiede un modello compatibile.</div>
      <div class="utility-actions">
        <button class="utility-btn primary" type="button" onclick="startStemWorkflow()" ${stem.available?'':'disabled'}><span>Importa e separa</span></button>
        <button class="utility-btn secondary" type="button" onclick="closeUtilityModal()"><span>Annulla</span></button>
      </div>
    </div>`);
  restorePercussionMethod('stemPercussionMethod');
  syncStemPercussionSelection('stem','reset');
  updateStemWorkflowMode();
}
function updateBackingModelRow(){const row=$('#backingModelRow'),on=$('#stemSplitBackingVocals')?.checked;if(row)row.classList.toggle('hidden',!on)}
async function downloadSelectedBackingModel(){const id=$('#stemBackingVocalModel')?.value;if(!id||id==='ffmpeg-center-side')return toast(tr('The DSP fallback does not require a model','Il fallback DSP non richiede modelli'));try{toast(tr('Downloading model…','Download modello in corso…'));await api(`/api/vocal-separation/models/${encodeURIComponent(id)}/download`,{method:'POST'});pluginInfo=await api('/api/plugins');toast(currentUser?.native_single_user?tr('Model downloaded locally','Modello scaricato localmente'):tr('Model downloaded on server','Modello scaricato sul server'))}catch(e){toast(e.message)}}

function updateStemChordEngineDisclosure(){const c=textModelCatalog().chords||{},id=$('#stemChordsEngine')?.value,e=(c.engines||[]).find(x=>x.id===id),m=(c.models||[]).find(x=>x.id===e?.model_id),el=$('#stemChordEngineDisclosure');if(el)el.textContent=e?`${e.display_name}${e.model_id?' · modello '+(m?.display_name||e.model_id)+(m?.installed?' · installato':' · download on-demand'): ' · nessun modello AI'}`:''}
async function downloadStemTextModel(kind){const cat=textModelCatalog();try{let modelId;if(kind==='lyrics'){modelId=$('#stemLyricsModel')?.value;if(!modelId)return}else{const id=$('#stemChordsEngine')?.value,e=(cat.chords?.engines||[]).find(x=>x.id===id);if(!e?.model_id)return toast('Questo motore non richiede un modello');modelId=e.model_id}await startModelDownload(kind,modelId,async()=>{pluginInfo=await api('/api/plugins');toast(currentUser?.native_single_user?tr('Model downloaded locally','Modello scaricato localmente'):tr('Model downloaded on server','Modello scaricato sul server'));updateStemChordEngineDisclosure()})}catch(e){toast(e.message)}}
function updateStemWorkflowMode(){
  const mode=$('#stemProjectMode')?.value;
  const row=$('#stemProjectNameRow'),target=$('#stemProjectTarget');
  if(row)row.style.display=mode==='new'?'grid':'none';
  if(target){
    target.disabled=mode!=='new';
    if(mode==='existing'&&current?.target&&['DAW','DAW_MIDI','MTA8','MTA16'].includes(current.target))target.value=current.target;
  }
}

async function runTextAnalysisAndWait(projectId,trackId,kind,choice=""){
  if(!trackId)return null;
  const label=kind==='lyrics'?'Lyrics':'Chords',param=kind==='lyrics'?'model':'engine';let query=[];if(choice)query.push(`${param}=${encodeURIComponent(choice)}`);if(kind==='lyrics'&&$('#lyricsAdvancedAlignment')?.checked)query.push('advanced_alignment=true');const suffix=query.length?'?'+query.join('&'):'';const job=await api(`/api/projects/${projectId}/tracks/${trackId}/extract-${kind}-jobs${suffix}`,{method:'POST'});
  for(;;){
    const state=await api(`/api/media-jobs/${job.id}`);
    showMediaProgress(`Estrazione ${label}`,state.progress,state.message,mediaPartialText(state),state.cancel_supported&&['queued','running'].includes(state.status)?job.id:'');
    if(state.status==='completed')return state;
    if(state.status==='failed'||state.status==='cancelled')throw new Error(state.error||(state.status==='cancelled'?`Estrazione ${kind} annullata`:`Estrazione ${kind} non riuscita`));
    await new Promise(resolve=>setTimeout(resolve,500));
  }
}

async function startIosLocalStemWorkflow({projectId,stemCount,modelId,keep,extractLyrics=false,extractChords=false,lyricsModel='',chordsEngine=''}){
  showUtilityModal('Separazione locale',`<div class="stem-progress-card"><div class="stem-progress-head"><b>Demucs Core ML</b><span id="localStemPct">0%</span></div><div class="stem-progress"><div id="localStemFill" class="stem-progress-fill" style="width:0%"></div></div><div id="localStemMessage" class="stem-progress-message">Preparazione modello locale…</div><div class="utility-actions"><button class="danger-action" onclick="window.MtaMobile?.cancelLocalStemSeparation?.()">Annulla separazione</button></div></div>`);
  const onProgress=e=>{const pct=Math.max(0,Math.min(100,Number(e.detail?.progress)||0));if($('#localStemPct'))$('#localStemPct').textContent=pct+'%';if($('#localStemFill'))$('#localStemFill').style.width=pct+'%';if($('#localStemMessage'))$('#localStemMessage').textContent=e.detail?.message||'Separazione locale'};
  window.addEventListener('mtaLocalStemProgress',onProgress);
  try{
    const result=await window.MtaMobile.startLocalStemSeparation(projectId,stemCount,modelId||"",keep);
    await refresh();
    current=await api(`/api/projects/${projectId}`);selectedTrackId=current.tracks.at(-1)?.id||null;render();
    if(extractLyrics||extractChords){
      const vocal=current.tracks.find(t=>t.type==='melody'||/vocals?/i.test(t.name||''));
      const original=current.tracks.find(t=>/original mix/i.test(t.name||''))||current.tracks[0];
      if(extractLyrics){if($('#localStemMessage'))$('#localStemMessage').textContent='Estrazione lyrics ad alta accuratezza…';await runTextAnalysisAndWait(projectId,vocal?.id||original?.id,'lyrics',lyricsModel)}
      if(extractChords){if($('#localStemMessage'))$('#localStemMessage').textContent='Analisi chords ad alta accuratezza…';await runTextAnalysisAndWait(projectId,original?.id||vocal?.id,'chords',chordsEngine)}
      current=await api(`/api/projects/${projectId}`);render();
    }
    toast(`Separazione locale completata · ${result.stemCount} stem`);
    closeUtilityModal();return true;
  }finally{window.removeEventListener('mtaLocalStemProgress',onProgress)}
}

async function startStemWorkflow(){
  const f=$('#stemWorkflowFile')?.files?.[0]||(lastSelectedAudioFile&&/\.mp3$/i.test(lastSelectedAudioFile.name)?lastSelectedAudioFile:null);
  if(!f)return toast('Seleziona un file MP3');
  const mode=$('#stemProjectMode').value;
  const title=$('#stemProjectTitle')?.value?.trim()||'';
  if(mode==='new'&&!title)return toast('Inserisci il nome del nuovo progetto');
  await flushAutosave();
  const fd=new FormData();fd.append('file',f);
  let projectId=mode==='existing'&&current?current.id:'';
  const target=mode==='existing'?(current?.target||'MTA8'):$('#stemProjectTarget').value;
  const model=$('#stemWorkflowModel').value;
  const keep=$('#stemKeepOriginal').checked;
  const stemCount=Number($('#stemWorkflowCount')?.value||preferredStemCount||0);setPreferredStemCount(stemCount);
  let nativeProjectPath=null;
  if(mode==='new'&&currentUser?.native_single_user){
    const apiBridge=await waitForNativeApi();
    if(!apiBridge?.choose_project_save_path)return toast('Bridge nativo non disponibile: impossibile scegliere dove salvare il nuovo progetto.');
    try{
      const chosen=await apiBridge.choose_project_save_path(title||'Nuovo progetto');
      if(!chosen?.ok)return;
      nativeProjectPath=chosen.path;
    }catch(e){return toast('Scelta destinazione progetto fallita: '+e.message)}
  }
  const extractLyrics=!!$('#stemExtractLyrics')?.checked,extractChords=!!$('#stemExtractChords')?.checked;
  const lyricsModel=$('#stemLyricsModel')?.value||textModelCatalog().lyrics?.default_model||'turbo';
  const chordsEngine=$('#stemChordsEngine')?.value||textModelCatalog().chords?.default_engine||'madmom-deep-chroma';
  const {stemTargets,splitPercussions,percussionMethod}=stemSeparationSelection('stem');
  const splitBackingVocals=!!$('#stemSplitBackingVocals')?.checked;
  const backingVocalModel=$('#stemBackingVocalModel')?.value||'uvr_mdxnet_kara_2';
  let execution=$('#stemExecutionMode')?.value||preferredStemExecution||'server';
  if((model.startsWith('bs-roformer-')||splitBackingVocals||splitPercussions||stemTargets!=='all')&&execution!=='server'){execution='server';toast('La separazione Lead/Backing Vocals richiede il secondo passaggio sul server.');}
  if(supportsLocalIosStems()&&execution!=='server'){
    let localProjectId=projectId;
    if(!localProjectId){
      const created=await api(`/api/projects?title=${encodeURIComponent(title||f.name.replace(/\.mp3$/i,''))}&target=${encodeURIComponent(target)}`,{method:'POST'});
      localProjectId=created.id;current=created;selectedTrackId=null;render();
    }
    try{
      const caps=await window.MtaMobile.localStemCapabilities();
      const installedCounts=(caps.installedStemCounts||[]).map(Number).sort((a,b)=>b-a);
      const hardwareRecommended=Number(caps.recommendedStemCount)||4;
      const requested=stemCount||installedCounts.find(n=>n<=hardwareRecommended)||hardwareRecommended;
      const installed=installedCounts.includes(requested);
      if(execution==='local'||installed){
        setMobileBusy(true);
        try{return await startIosLocalStemWorkflow({projectId:localProjectId,stemCount:stemCount,modelId:model,keep,extractLyrics,extractChords,lyricsModel,chordsEngine})}finally{setMobileBusy(false)}
      }
      // Auto: native layer may download a model from the configured server. If it
      // cannot, fall through to the established server-side Demucs workflow.
      try{
        setMobileBusy(true);
        return await startIosLocalStemWorkflow({projectId:localProjectId,stemCount:stemCount,modelId:model,keep,extractLyrics,extractChords,lyricsModel,chordsEngine});
      }catch(localError){
        setMobileBusy(false);
        toast('Modello locale non disponibile: uso il server.');
        if(!projectId)projectId=localProjectId;
      }
    }catch(localError){
      if(execution==='local')return toast(localError.message);
    }
  }
  try{
    if(mobilePlatform()==='android'&&window.MtaMobile?.ensureLocalStemModel){
      try{const raw=window.MtaMobile.ensureLocalStemModel(model,stemCount||0);const state=typeof raw==='string'?JSON.parse(raw):raw;if(state&&!state.ok)console.warn('Android local model prefetch:',state.error)}catch(e){console.warn('Android local model prefetch failed',e)}
    }
    const r=await api(`/api/stems/jobs?project_id=${encodeURIComponent(projectId)}&project_title=${encodeURIComponent(title)}&target=${encodeURIComponent(target)}&model=${encodeURIComponent(model)}&stem_count=${stemCount}&keep_original_track=${keep}&extract_lyrics=${extractLyrics}&extract_chords=${extractChords}&lyrics_model=${encodeURIComponent(lyricsModel)}&chords_engine=${encodeURIComponent(chordsEngine)}&split_backing_vocals=${splitBackingVocals}&backing_vocal_model=${encodeURIComponent(backingVocalModel)}&split_percussions=${splitPercussions}&percussion_method=${encodeURIComponent(percussionMethod)}&stem_targets=${encodeURIComponent(stemTargets)}`,{method:'POST',body:fd});
    if(nativeProjectPath&&window.pywebview?.api?.bind_project_path){
      await window.pywebview.api.bind_project_path(r.project.id,nativeProjectPath);
    }
    activeStemJob=r.job.id;setMobileBusy(true);
    activeStemProjectId=r.job.project_id;
    current=r.project;
    selectedTrackId=current.tracks.at(-1)?.id||null;
    render();await refresh();
    showStemProgress(r.job);pollStemJob(r.job.id);
  }catch(e){toast(e.message)}
}
function showStemProgress(job){
  const done=['completed','failed','cancelled'].includes(job.status);
  const pct=Math.max(0,Math.min(100,Number(job.progress)||0));
  showUtilityModal('Separazione strumenti',`
    <div class="stem-progress-card">
      <div class="stem-progress-head"><b>${esc(job.filename)}</b><span>${pct}%</span></div>
      <div class="stem-progress"><div class="stem-progress-fill" style="width:${pct}%"></div></div>
      <div class="stem-progress-message">${esc(job.message||job.status)}</div>
      ${job.split_backing_vocals?`<div class="workflow-note">Backing vocals: ${esc(job.vocal_split_method || (job.backing_vocal_model==='ffmpeg-center-side'?'DSP FFmpeg center/side':'AI audio-separator · '+String(job.backing_vocal_model||'modello predefinito')))}</div>`:''}
      ${job.error?`<pre class="stem-error">${esc(job.error)}</pre>`:''}
      ${job.analysis&&Object.keys(job.analysis).length?`<div class="workflow-note">${Object.entries(job.analysis).map(([k,v])=>`${k==='lyrics'?'Lyrics':'Chords'}: ${v.ok?`OK · ${v.count||0} eventi`:`errore · ${esc(v.error||'analisi non riuscita')}`}`).join('<br>')}</div>`:''}
      <div class="utility-actions">
        ${!done?`<button class="danger-action" onclick="cancelStemJob('${job.id}')">Annulla separazione</button>`:''}
        ${done?`<button onclick="closeUtilityModal()">Chiudi</button>`:''}
      </div>
    </div>`,true);
  if(typeof window!=='undefined')window.mtaAiJobs?.origin?.(job.id,$('#utilityBody')?.firstElementChild);
}
async function pollStemJob(jobId){
  clearTimeout(stemPollTimer);
  try{
    const job=await api(`/api/stems/jobs/${jobId}`);
    if(!current||current.id!==job.project_id){
      current=await api(`/api/projects/${job.project_id}`);
      selectedTrackId=job.source_track_id&&current.tracks.some(t=>t.id===job.source_track_id)?job.source_track_id:(current.tracks[0]?.id||null);
      render();await refresh();
    }
    showStemProgress(job);
    if(job.status==='completed'){
      await reconcileAiProject(job.project_id);
      const preferred=job.source_track_id&&current.tracks.some(t=>t.id===job.source_track_id)?job.source_track_id:null;
      selectedTrackId=preferred||selectedTrackId||current.tracks[0]?.id||null;
      render();await refresh();
      await syncNativeProjectFile(job.project_id,true);
      showStemProgress(job);
      activeStemJob=null;
      activeStemProjectId=null;setMobileBusy(false);
      const failedAnalysis=Object.entries(job.analysis||{}).filter(([,v])=>!v.ok);
      toast(failedAnalysis.length?`Separazione completata; analisi ${failedAnalysis.map(([k])=>k).join(', ')} non riuscita`:'Separazione completata e progetto salvato');
      return;
    }
    if(job.status==='failed'||job.status==='cancelled'){
      activeStemJob=null;activeStemProjectId=null;setMobileBusy(false);
      showStemProgress(job);
      toast(job.status==='cancelled'?'Separazione annullata':'Separazione fallita');
      return;
    }
    stemPollTimer=setTimeout(()=>pollStemJob(jobId),700);
  }catch(e){toast(e.message);stemPollTimer=setTimeout(()=>pollStemJob(jobId),1500)}
}
async function cancelStemJob(jobId){
  try{
    const job=await api(`/api/stems/jobs/${jobId}/cancel`,{method:'POST'});
    showStemProgress(job);pollStemJob(jobId);
  }catch(e){toast(e.message)}
}
function toggleStemCard(){openStemWorkflow()}

async function drawWave(t){
  const c=$('#wave-'+t.id);if(!c)return;
  if(t.kind==='midi'&&window.drawMidiLane){window.drawMidiLane(t,c);return}
  const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
  const peaks=Array.isArray(t.waveform_peaks)?t.waveform_peaks:[];
  if(!peaks.length){ctx.fillStyle='#6d8294';ctx.fillText('waveform unavailable',10,Math.max(16,c.height/2));return}
  const color=t.color||'#2f81f7',mid=c.height/2,scale=Math.max(4,c.height*.43);
  // r207 signed min/max cache: [min0,max0,min1,max1,...]. Legacy projects
  // contain positive absolute peaks only and remain fully drawable until their
  // waveform revision causes an automatic high-resolution regeneration.
  const signedEnvelope=peaks.length>=4096&&peaks.length%2===0&&peaks.some(v=>Number(v)<0);
  const bins=signedEnvelope?peaks.length/2:peaks.length;
  const durationMs=Math.max(1,Number(t.duration_ms||0));
  const sampleBin=(position,fromBin,toBin)=>{
    const a=Math.max(fromBin,Math.min(toBin-1,Math.floor(position)));
    const b=Math.max(fromBin,Math.min(toBin-1,a+1));
    const f=Math.max(0,Math.min(1,position-a));
    if(signedEnvelope){
      return [Number(peaks[a*2]||0)*(1-f)+Number(peaks[b*2]||0)*f,Number(peaks[a*2+1]||0)*(1-f)+Number(peaks[b*2+1]||0)*f];
    }
    const v=Number(peaks[a]||0)*(1-f)+Number(peaks[b]||0)*f;return[-v,v];
  };
  for(const clip of t.clips||[]){
    const sourceStart=Math.max(0,Number(clip.source_start_ms||0))+Math.max(0,-effectiveClipStartMs(t,clip));
    const sourceEnd=Math.max(sourceStart+1,Number(clip.source_end_ms||durationMs));
    const tl=Math.max(0,effectiveClipStartMs(t,clip))/1000*pxPerSec;
    const tw=(sourceEnd-sourceStart)/1000*pxPerSec;if(tw<=0)continue;
    const firstBin=Math.max(0,Math.min(bins-1,Math.floor(sourceStart/durationMs*bins)));
    const lastBin=Math.max(firstBin+1,Math.min(bins,Math.ceil(sourceEnd/durationMs*bins)));
    const sourceBins=Math.max(1,lastBin-firstBin);
    // Match visible detail to the screen: zoomed out pixels aggregate all extrema
    // falling in the pixel; zoomed in columns interpolate between cached bins.
    const columns=Math.max(1,Math.ceil(tw));
    const xStep=tw/columns,tops=[],bottoms=[];
    for(let col=0;col<columns;col++){
      const from=firstBin+col*sourceBins/columns,to=firstBin+(col+1)*sourceBins/columns;
      let lo=0,hi=0;
      if(to-from>=1){
        const a=Math.max(firstBin,Math.floor(from)),b=Math.min(lastBin,Math.max(a+1,Math.ceil(to)));
        lo=1;hi=-1;
        for(let i=a;i<b;i++){
          if(signedEnvelope){lo=Math.min(lo,Number(peaks[i*2]||0));hi=Math.max(hi,Number(peaks[i*2+1]||0))}
          else{const v=Math.max(0,Number(peaks[i]||0));lo=Math.min(lo,-v);hi=Math.max(hi,v)}
        }
        if(lo>hi){lo=hi=0}
      }else [lo,hi]=sampleBin(from,firstBin,lastBin);
      // Tiny visual interpolation avoids staircase edges without altering transient height.
      if(col>0){lo=lo*.82+bottoms[col-1].v*.18;hi=hi*.82+tops[col-1].v*.18}
      const x=tl+(col+.5)*xStep;
      tops.push({x,y:mid-Math.max(-1,Math.min(1,hi))*scale,v:hi});
      bottoms.push({x,y:mid-Math.max(-1,Math.min(1,lo))*scale,v:lo});
    }
    if(!tops.length)continue;
    ctx.save();
    ctx.globalAlpha=.28;ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(tops[0].x,tops[0].y);
    for(let i=1;i<tops.length;i++)ctx.lineTo(tops[i].x,tops[i].y);
    for(let i=bottoms.length-1;i>=0;i--)ctx.lineTo(bottoms[i].x,bottoms[i].y);
    ctx.closePath();ctx.fill();
    ctx.globalAlpha=.9;ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(tops[0].x,tops[0].y);
    for(let i=1;i<tops.length;i++)ctx.lineTo(tops[i].x,tops[i].y);ctx.stroke();
    ctx.globalAlpha=.62;ctx.beginPath();ctx.moveTo(bottoms[0].x,bottoms[0].y);
    for(let i=1;i<bottoms.length;i++)ctx.lineTo(bottoms[i].x,bottoms[i].y);ctx.stroke();ctx.restore();
  }
}
function clampZoom(v){return Math.max(MIN_ZOOM_PX_PER_SEC,Math.min(MAX_ZOOM_PX_PER_SEC,Number(v)||DEFAULT_ZOOM_PX_PER_SEC))}
function zoomPercent(v=pxPerSec){return Math.round(clampZoom(v)/DEFAULT_ZOOM_PX_PER_SEC*100)}
function syncZoomControls(v=pxPerSec,presetValue=null){
  const z=clampZoom(v),slider=$('#topZoom'),display=$('#zoomDisplay'),preset=$('#zoomPreset');
  if(slider)slider.value=String(Math.round(z));
  if(display)display.textContent=`${zoomPercent(z)}%`;
  if(preset){
    if(presetValue!==null)preset.value=presetValue;
    else preset.value=Math.abs(z-DEFAULT_ZOOM_PX_PER_SEC)<.5?'pct:100':'custom';
  }
}
function beginZoomPreview(){
  if(!current)return;if(zoomPreviewState?.projectId!==current.id)zoomPreviewState=null;if(zoomPreviewState)return;
  const pane=$('#timelinePane'),lanes=$('#lanes'),ruler=$('#ruler');
  zoomPreviewState={baseZoom:pxPerSec,baseWidth:widthPx(),scrollLeft:pane?.scrollLeft||0,projectId:current.id,anchorSeconds:((pane?.scrollLeft||0)+(pane?.clientWidth||0)/2)/pxPerSec,anchorX:(pane?.scrollLeft||0)+(pane?.clientWidth||0)/2};
  if(lanes)lanes.classList.add('zoom-preview-active');if(ruler)ruler.classList.add('zoom-preview-active');
}
function previewZoom(v,presetValue=null){
  if(!current)return;const next=clampZoom(v);if(!zoomPreviewState||zoomPreviewState.projectId!==current.id)beginZoomPreview();const st=zoomPreviewState;if(!st)return;
  const scale=next/st.baseZoom,newWidth=Math.max(980,projectEnd()/1000*next+180),lanes=$('#lanes'),pane=$('#timelinePane'),ruler=$('#ruler');
  if(lanes){lanes.style.width=`${newWidth}px`;$$('.lane').forEach(l=>{l.style.width=`${st.baseWidth}px`;l.style.transformOrigin='left top';l.style.transform=`scaleX(${scale})`})}
  if(ruler){ruler.style.transformOrigin='left top';ruler.style.transform=`scaleX(${scale})`}
  const playhead=$('#playhead');if(playhead)playhead.style.left=`${playCursorMs/1000*next}px`;
  if(pane){pane.scrollLeft=Math.max(0,st.anchorSeconds*next-pane.clientWidth/2);uiState.timelineLeft=pane.scrollLeft}
  syncZoomControls(next,presetValue);
}
function commitZoom(v,presetValue=null){
  if(!current)return;
  const pane=$('#timelinePane'),projectId=current.id,serial=++zoomCommitSerial;
  const anchorSeconds=zoomPreviewState?.projectId===projectId?zoomPreviewState.anchorSeconds:((pane?.scrollLeft||0)+(pane?.clientWidth||0)/2)/pxPerSec;
  const next=clampZoom(v);pxPerSec=next;current.timeline_zoom_px_per_sec=pxPerSec;zoomPreviewState=null;
  render();syncZoomControls(next,presetValue);
  // Rendering rebuilds the pane and schedules scroll restoration. Reapply the
  // captured time anchor after that callback; never read the new pane at zero.
  const restoreAnchor=()=>{if(current?.id!==projectId||serial!==zoomCommitSerial)return;const target=$('#timelinePane');if(target){target.scrollLeft=Math.max(0,anchorSeconds*next-target.clientWidth/2);uiState.timelineLeft=target.scrollLeft}};
  restoreAnchor();requestAnimationFrame(restoreAnchor);markDirty(150);
}
function setZoom(v){commitZoom(v)}
function stepZoom(direction){
  if(!current)return;const factor=direction>0?1.12:1/1.12;const next=clampZoom(pxPerSec*factor);previewZoom(next,'custom');requestAnimationFrame(()=>commitZoom(next,'custom'));
}
function resetZoomDefault(event){event?.preventDefault?.();event?.stopPropagation?.();previewZoom(DEFAULT_ZOOM_PX_PER_SEC,'pct:100');requestAnimationFrame(()=>commitZoom(DEFAULT_ZOOM_PX_PER_SEC,'pct:100'))}
function zoomPaneWidth(){return Math.max(320,$('#timelinePane')?.clientWidth||980)}
function timeSignatureParts(){const [n,d]=String(current?.time_signature||'4/4').split('/').map(Number);return [Math.max(1,n||4),Math.max(1,d||4)]}
function zoomForVisibleSeconds(seconds){return clampZoom(zoomPaneWidth()/Math.max(.05,Number(seconds)||1))}
function zoomPresetValue(spec){
  if(spec==='fit')return zoomForVisibleSeconds(Math.max(1,projectEnd()/1000));
  const [kind,raw]=String(spec||'').split(':'),n=Math.max(.01,Number(raw)||1);
  if(kind==='pct')return clampZoom(DEFAULT_ZOOM_PX_PER_SEC*n/100);
  if(kind==='seconds')return zoomForVisibleSeconds(n);
  const bpm=Math.max(1,Number(current?.bpm||120)),quarter=60/bpm;
  if(kind==='beats')return zoomForVisibleSeconds(quarter*n);
  if(kind==='bars'){const [num,den]=timeSignatureParts(),barSeconds=quarter*num*4/den;return zoomForVisibleSeconds(barSeconds*n)}
  return pxPerSec;
}
function applyZoomPreset(spec){if(!current||spec==='custom')return;const next=zoomPresetValue(spec);previewZoom(next,spec);requestAnimationFrame(()=>commitZoom(next,spec))}

function tempoRatio(){const base=Number(current?.base_bpm||current?.bpm||120);return Math.max(.25,Math.min(4,Number(current?.bpm||base)/base))}
// Four or more taps establish a rolling median period; long pauses start a fresh series.
let tempoTapTimestamps=[];
function tapProjectTempo(){
  if(!current)return;
  const now=performance.now();
  if(tempoTapTimestamps.length && now-tempoTapTimestamps.at(-1)>2500)tempoTapTimestamps=[];
  tempoTapTimestamps.push(now);
  tempoTapTimestamps=tempoTapTimestamps.slice(-7);
  if(tempoTapTimestamps.length<2)return;
  const gaps=tempoTapTimestamps.slice(1).map((t,i)=>t-tempoTapTimestamps[i]).filter(v=>v>=200&&v<=2000).sort((a,b)=>a-b);
  if(!gaps.length)return;
  const mid=Math.floor(gaps.length/2);
  const period=gaps.length%2?gaps[mid]:(gaps[mid-1]+gaps[mid])/2;
  const bpm=Math.max(30,Math.min(300,Math.round(60000/period*100)/100));
  setManualProjectBpm(bpm);
}
let metronomeTempoRegenerationTimer=null;
function scheduleMetronomeTempoRegeneration(){
  if(metronomeTempoRegenerationTimer!==null)clearTimeout(metronomeTempoRegenerationTimer);
  if(!current?.tracks?.some(t=>t.type==='click'))return;
  const projectId=current.id;
  metronomeTempoRegenerationTimer=setTimeout(async()=>{
    metronomeTempoRegenerationTimer=null;
    if(current?.id!==projectId)return;
    try{await createMetronomeTrack(current.metronome_mode||'fixed',current.metronome_reference_track_id||'');}
    catch(e){toast(tr('Metronome regeneration failed','Rigenerazione metronomo fallita')+': '+e.message)}
  },450);
}
function parseProjectBpm(value){
  const text=String(value??'').trim().replace(',','.');
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))return null;
  const number=Number(text);
  return Number.isFinite(number)&&number>=30&&number<=300?Math.round(number*100)/100:null;
}
function formatProjectBpm(value){const number=Number(value);return Number.isFinite(number)?String(Math.round(number*100)/100):'120'}
function setMetronomeManualTempo(bpm){current.tempo_known=true;current.metronome_bpm=bpm;current.metronome_zone_bpms={};}
function projectOriginalBpm(){
  return Number(current?.original_bpm||current?.base_bpm||current?.bpm||120);
}
function setManualProjectBpm(value){
  if(!current)return;
  const bpm=parseProjectBpm(value);
  if(bpm===null)return toast(tr('BPM must be between 30 and 300; decimals are allowed','BPM tra 30 e 300; sono ammessi decimali'));
  if(!current.original_bpm)current.original_bpm=projectOriginalBpm();
  // The reference tempo and displayed tempo move together: audio playback stays at 1x.
  current.base_bpm=bpm;
  current.bpm=bpm;
  setMetronomeManualTempo(bpm);
  const input=$('#transportBpmInput');if(input)input.value=String(bpm);
  const label=$('#transportBpm');if(label)label.textContent=String(bpm);
  markDirty();stopPlayback();scheduleMetronomeTempoRegeneration();
}
function resetProjectBpm(){
  if(!current)return;
  const original=projectOriginalBpm();
  current.base_bpm=original;
  current.bpm=original;
  setMetronomeManualTempo(original);
  const input=$('#transportBpmInput');if(input)input.value=formatProjectBpm(original);
  const label=$('#transportBpm');if(label)label.textContent=formatProjectBpm(original);
  markDirty();stopPlayback();scheduleMetronomeTempoRegeneration();
}
function closeBpmContextMenu(){document.querySelector('#bpmContextMenu')?.remove()}
function openBpmContextMenu(event){
  if(!current)return false;
  event.preventDefault();event.stopPropagation();closeBpmContextMenu();
  const menu=document.createElement('div');menu.id='bpmContextMenu';menu.className='lc-context-menu';
  const manual=document.createElement('button');manual.type='button';manual.textContent=tr('Manual BPM','BPM manuali');
  const reset=document.createElement('button');reset.type='button';reset.textContent=tr('Reset BPM','Reset BPM');
  manual.addEventListener('click',()=>{
    closeBpmContextMenu();const entry=$('#transportBpmInput');
    const proposal=entry?.value||String(current?.bpm||120);
    const answer=window.prompt(tr('Manual BPM (audio speed unchanged)','BPM manuali (velocità audio invariata)'),proposal);
    if(answer!==null&&answer.trim()!=='')setManualProjectBpm(answer);
  });
  reset.addEventListener('click',()=>{closeBpmContextMenu();resetProjectBpm()});
  menu.append(manual,reset);document.body.appendChild(menu);
  menu.style.left=Math.max(8,Math.min(event.clientX,window.innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=Math.max(8,Math.min(event.clientY,window.innerHeight-menu.offsetHeight-8))+'px';
  const outside=(ev)=>{if(!menu.contains(ev.target)){closeBpmContextMenu();document.removeEventListener('pointerdown',outside,true)}};
  setTimeout(()=>document.addEventListener('pointerdown',outside,true),0);
  return false;
}
function setProjectBpm(v){
  if(!current)return;const n=parseProjectBpm(v);if(n===null){render();return toast(tr('Invalid BPM','BPM non validi'))}
  if(!current.base_bpm)current.base_bpm=current.bpm||n;
  current.bpm=n;setMetronomeManualTempo(n);$('#transportBpm').textContent=String(n);if($('#transportBpmInput'))$('#transportBpmInput').value=String(n);markDirty();stopPlayback();scheduleMetronomeTempoRegeneration();
}
async function setProjectTimeSignature(value,recalculate=true){
  if(!current)return;const allowed=['2/4','3/4','4/4','5/4','6/8','7/8','9/8','12/8'];const sig=allowed.includes(String(value))?String(value):'4/4';
  if(current.time_signature===sig&&!recalculate)return;current.time_signature=sig;markDirty(20);
  if(!recalculate){render();scheduleMetronomeTempoRegeneration();return}
  const track=(current.tracks||[]).find(t=>t.type!=='metronome')||(current.tracks||[])[0];
  if(!track){render();scheduleMetronomeTempoRegeneration();return}
  showMediaProgress('Ricalcolo BPM',10,`Tempo impostato a ${sig}. Ricalcolo BPM…`);
  try{const result=await api(`/api/projects/${current.id}/tracks/${track.id}/estimate-bpm?time_signature=${encodeURIComponent(sig)}`,{method:'POST'});current.bpm=Number(result.bpm);current.base_bpm=Number(result.bpm);current.original_bpm=Number(result.bpm);current.time_signature=sig;render();markDirty(20);scheduleMetronomeTempoRegeneration();$('#utilityBackdrop')?.classList.add('hidden');toast(`Tempo ${sig} · BPM ${formatProjectBpm(current.bpm)}`)}catch(e){$('#utilityBackdrop')?.classList.add('hidden');render();scheduleMetronomeTempoRegeneration();toast('Tempo aggiornato; ricalcolo BPM non riuscito: '+e.message)}
}
function setProjectPitch(v){
  if(!current)return;const n=Math.max(-6,Math.min(6,Number(v)||0));current.pitch_semitones=n;if($('#transportPitchInput'))$('#transportPitchInput').value=n.toFixed(1);markDirty();stopPlayback();
}
function toggleRenderPreview(){
  if(!current)return;current.render_preview_enabled=!current.render_preview_enabled;updateTransportToggleButtons();markDirty();stopPlayback();
}

function toggleFollowPlayback(){
  if(!current)return;
  current.follow_playback_enabled=!current.follow_playback_enabled;
  updateTransportToggleButtons();
  markDirty();
  if(current.follow_playback_enabled)followPlayhead(playCursorMs/1000*pxPerSec,true);
}
function followPlayhead(x,force=false){
  if(!current?.follow_playback_enabled)return;
  const pane=$('#timelinePane');if(!pane)return;
  const left=pane.scrollLeft,right=left+pane.clientWidth;
  const margin=Math.max(60,pane.clientWidth*.18);
  if(force||x>right-margin||x<left+margin){
    pane.scrollLeft=Math.max(0,x-pane.clientWidth*.35);
    uiState.timelineLeft=pane.scrollLeft;
  }
}

function togglePlaybackLyrics(){if(!current)return;current.show_lyrics_playback=!current.show_lyrics_playback;updateTransportToggleButtons();markDirty();updateTimedPlaybackOverlay(playCursorMs)}
function togglePlaybackMarkers(){if(!current)return;current.show_markers_playback=!current.show_markers_playback;render();markDirty()}
function togglePlaybackChords(){if(!current)return;current.show_chords_playback=!current.show_chords_playback;updateTransportToggleButtons();refreshTimelineChordLane();markDirty();updateTimedPlaybackOverlay(playCursorMs)}
function appDisplayPreference(key,defaultValue=false){const value=MtaPreferences.getItem(`mta.${key}`);return value==null?defaultValue:value==='true'}
function setAppDisplayPreference(key,value){MtaPreferences.setItem(`mta.${key}`,value?'true':'false')}
function timedItemTriplet(items,timeMs){
  const visible=(items||[]).filter(item=>item&&!item.excluded&&!item.disabled&&!item.deleted).slice().sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));
  if(!visible.length)return {previous:null,current:null,next:null,index:-1};
  let index=-1;for(let i=0;i<visible.length;i++){if(Number(visible[i].time_ms||0)<=timeMs)index=i;else break}
  return {previous:index>0?visible[index-1]:null,current:index>=0?visible[index]:null,next:index+1<visible.length?visible[index+1]:null,index};
}
function activeTimedItem(items,timeMs){return timedItemTriplet(items,timeMs).current}
function timedOverlayTripletHtml(previous,current,next,formatter){
  const item=(value,role)=>`<span class="timed-overlay-item ${role}">${esc(value?formatter(value):'')}</span>`;
  return `${item(previous,'previous')}${item(current,'current')}${item(next,'next')}`;
}
function clearTimedPlaybackOverlay(){
  const overlay=$('#liveTimedOverlay'),lyricBox=$('#liveLyricBox'),chordBox=$('#liveChordBox');
  if(lyricBox){lyricBox.textContent='';lyricBox.innerHTML='';lyricBox.classList.add('hidden');lyricBox.classList.remove('with-neighbors')}
  if(chordBox){chordBox.textContent='';chordBox.innerHTML='';chordBox.classList.add('hidden');chordBox.classList.remove('with-neighbors')}
  overlay?.classList.add('hidden');
}
function updateTimedPlaybackOverlay(timeMs){
  syncTimedMetaPanel(timeMs);
  const overlay=$('#liveTimedOverlay'),lyricBox=$('#liveLyricBox'),chordBox=$('#liveChordBox');if(!overlay||!lyricBox||!chordBox)return;
  const running=playbackActuallyRunning()||playbackPaused;const showL=!!current?.show_lyrics_playback&&running,showC=!!current?.show_chords_playback&&running;
  if(!showL&&!showC){overlay.classList.add('hidden');lyricBox.classList.add('hidden');chordBox.classList.add('hidden');return}
  overlay.classList.remove('hidden');
  if(showC){
    const t=timedItemTriplet(current?.chords,timeMs),showNeighbors=appDisplayPreference('showPreviousNextChords',false),format=c=>transposeChordLabel(c.chord,current?.pitch_semitones||0);
    chordBox.innerHTML=showNeighbors?timedOverlayTripletHtml(t.previous,t.current,t.next,format):esc(t.current?format(t.current):'—');
    chordBox.classList.toggle('with-neighbors',showNeighbors);chordBox.classList.remove('hidden');
  }else chordBox.classList.add('hidden');
  if(showL){
    const t=timedItemTriplet(current?.lyrics,timeMs);let lyric=t.current;if(lyric&&lyric.end_ms!=null&&timeMs>Number(lyric.end_ms)+350)lyric=null;
    const showNeighbors=appDisplayPreference('showPreviousNextLyrics',false);
    if(showNeighbors){const previous=lyric?t.previous:null,next=lyric?t.next:(t.current?t.next:null);lyricBox.innerHTML=timedOverlayTripletHtml(previous,lyric,next,l=>l.text||' ')}else lyricBox.textContent=lyric?.text||' ';
    lyricBox.classList.toggle('with-neighbors',showNeighbors);lyricBox.classList.remove('hidden');
  }else lyricBox.classList.add('hidden');
}
function toggleRealtimeMeters(){
  if(!current)return;current.realtime_meter_enabled=!current.realtime_meter_enabled;$('#realtimeBtn')?.classList.toggle('active',current.realtime_meter_enabled);$$('.meter-realtime,.peak-led').forEach(x=>x.classList.toggle('hidden',!current.realtime_meter_enabled));markDirty();
  if(!current.realtime_meter_enabled)resetVuMeters();
  if(playAudio||trackPlaybacks.length){const pos=playCursorMs;stopPlayback();setPlayCursor(pos);previewMaster()}
}
function updateTransportToggleButtons(){
  $('#renderBtn')?.classList.toggle('active',!!current?.render_preview_enabled);
  $('#followBtn')?.classList.toggle('active',!!current?.follow_playback_enabled);
  $('#showLyricsBtn')?.classList.toggle('active',!!current?.show_lyrics_playback);
  $('#showChordsBtn')?.classList.toggle('active',!!current?.show_chords_playback);
  $('#showMarkersBtn')?.classList.toggle('active',!!current?.show_markers_playback);
  updateTimedPlaybackOverlay(playCursorMs);
}
function resetVuMeters(){
  $$('[id^="vu-"]').forEach(x=>x.style.height='0%');
  $$('.peak-led').forEach(x=>x.classList.remove('active'));
}
function playbackActuallyRunning(){
  const masterRunning=!!(playAudio&&!playAudio.paused&&!playAudio.ended);
  const trackRunning=trackPlaybacks.some(item=>item.audio&&!item.audio.paused&&!item.audio.ended);
  return masterRunning||trackRunning;
}
function startVuMeterLoop(){
  if(meterRaf){cancelAnimationFrame(meterRaf);meterRaf=null}
  const token=++meterRunToken;
  const tick=()=>{
    if(token!==meterRunToken)return;
    updateVuMeters(token);
  };
  meterRaf=requestAnimationFrame(tick);
}
function analyserLevel(analyser,cacheOwner,key){
  if(!analyser)return 0;
  cacheOwner.meterData=cacheOwner.meterData||{};
  const data=cacheOwner.meterData[key]||(cacheOwner.meterData[key]=new Uint8Array(analyser.fftSize));
  analyser.getByteTimeDomainData(data);
  let sum=0;
  for(const value of data){const x=(value-128)/128;sum+=x*x}
  const rms=Math.sqrt(sum/Math.max(1,data.length));
  const db=20*Math.log10(Math.max(1e-5,rms));
  return Math.max(0,Math.min(100,(db+60)/60*100));
}
function setVu(id,pct){const el=$(id);if(el)el.style.height=`${pct}%`}
function latchPeak(id,pct){if(pct>=99.5)$(id)?.classList.add('active')}
function waveformMeterLevel(track,timeMs){
  const peaks=Array.isArray(track?.waveform_peaks)?track.waveform_peaks:[];if(!peaks.length)return 0;
  const duration=Math.max(1,Number(track.duration_ms||projectDurationMs()||1));
  const local=Math.max(0,Number(timeMs)-Number(track.delay_ms||0));
  const index=Math.max(0,Math.min(peaks.length-1,Math.floor(local/duration*peaks.length)));
  let peak=0;for(let i=Math.max(0,index-2);i<=Math.min(peaks.length-1,index+2);i++)peak=Math.max(peak,Math.abs(Number(peaks[i]||0)));
  const db=20*Math.log10(Math.max(1e-4,peak*dbToGain(Number(track.volume_db||0)+Number(current?.master_volume_db||0))));
  return Math.max(0,Math.min(100,(db+60)/60*100));
}
function updateVuMeters(token=meterRunToken){
  if(token!==meterRunToken)return;
  if(!current?.realtime_meter_enabled||!playbackActuallyRunning()){
    resetVuMeters();
    meterRaf=null;
    return;
  }
  let masterLeftEnergy=0,masterRightEnergy=0;
  const seenTrackMeters=new Set();
  for(const item of trackPlaybacks){
    const analysers=item.analysers||[];
    if(!analysers.length)continue;
    seenTrackMeters.add(item.trackId);
    if(item.channels===1){
      const mono=analyserLevel(analysers[0],item,'m');
      setVu(`#vu-${item.trackId}-M`,mono);latchPeak(`#peak-${item.trackId}`,mono);
      masterLeftEnergy+=mono*mono;masterRightEnergy+=mono*mono;
    }else{
      const left=analyserLevel(analysers[0],item,'l');
      const right=analyserLevel(analysers[1],item,'r');
      setVu(`#vu-${item.trackId}-L`,left);setVu(`#vu-${item.trackId}-R`,right);latchPeak(`#peak-${item.trackId}`,Math.max(left,right));
      masterLeftEnergy+=left*left;masterRightEnergy+=right*right;
    }
  }
  // Render mode intentionally has no per-track media elements (to prevent
  // doubled/echoed playback). Drive track meters from saved waveform envelopes
  // at the transport cursor; this also provides a robust fallback if a native
  // WebView fails to feed an analyser for an individual track.
  for(const track of current?.tracks||[]){
    if(seenTrackMeters.has(track.id))continue;
    const level=trackAudibleNow(track)?waveformMeterLevel(track,playCursorMs):0;
    if(Number(track.channels)===1){setVu(`#vu-${track.id}-M`,level)}else{setVu(`#vu-${track.id}-L`,level);setVu(`#vu-${track.id}-R`,level)}
    latchPeak(`#peak-${track.id}`,level);masterLeftEnergy+=level*level;masterRightEnergy+=level*level;
  }
  if(masterMeterAnalysers?.length===2){
    const holder=masterMeterAnalysers;
    holder.meterData=holder.meterData||{};
    const masterL=analyserLevel(holder[0],holder,'l'),masterR=analyserLevel(holder[1],holder,'r');
    setVu('#vu-master-L',masterL);setVu('#vu-master-R',masterR);latchPeak('#peak-master',Math.max(masterL,masterR));
  }else{
    const masterL=Math.min(100,Math.sqrt(masterLeftEnergy)),masterR=Math.min(100,Math.sqrt(masterRightEnergy));
    setVu('#vu-master-L',masterL);setVu('#vu-master-R',masterR);latchPeak('#peak-master',Math.max(masterL,masterR));
  }
  meterRaf=requestAnimationFrame(()=>{
    if(token===meterRunToken)updateVuMeters(token);
  });
}
async function attachPlaybackGraph(audio,track,channels=2,silent=false,masterRendered=false,respectMuteSolo=true,gainBaked=false){
  audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();
  await audioCtx.resume();
  const source=audioCtx.createMediaElementSource(audio);
  const gainNode=audioCtx.createGain();
  const panner=audioCtx.createStereoPanner();
  const db=masterRendered
    ? Number(current?.master_volume_db||0)
    : Number(track?.volume_db||0)+(gainBaked?0:trackGainDb(track))+Number(current?.master_volume_db||0);
  const audible=masterRendered||!respectMuteSolo||trackAudibleNow(track);
  // Meter-only playback keeps the real level up to the analysers and is
  // silenced only at the destination sink below.
  gainNode.gain.value=!audible?0:dbToGain(db);
  panner.pan.value=clampPan(track?.pan||0);
  source.connect(gainNode);gainNode.connect(panner);
  const zero=audioCtx.createGain();zero.gain.value=0;zero.connect(audioCtx.destination);
  if(silent)panner.connect(zero);else panner.connect(audioCtx.destination);
  const analysers=[];
  if(current.realtime_meter_enabled){
    if(channels===1){
      const analyser=audioCtx.createAnalyser();analyser.fftSize=512;
      panner.connect(analyser);analyser.connect(zero);analysers.push(analyser);
    }else{
      const splitter=audioCtx.createChannelSplitter(2),left=audioCtx.createAnalyser(),right=audioCtx.createAnalyser();
      left.fftSize=512;right.fftSize=512;
      panner.connect(splitter);splitter.connect(left,0);splitter.connect(right,1);
      left.connect(zero);right.connect(zero);analysers.push(left,right);
    }
  }
  return {analysers,gainNode,panner};
}
function canDirectPlayTrack(track,renderFilters=true){
  if(!track||!track.filename)return false;
  if(trackDelayMs(track)!==0)return false;
  if(renderFilters&&(track.inserts||[]).some(x=>x.enabled))return false;
  if(Math.abs(Number(current?.pitch_semitones||0))>.001)return false;
  const base=Number(current?.base_bpm||current?.bpm||120),bpm=Number(current?.bpm||base);if(Math.abs(bpm-base)>.01)return false;
  const clips=track.clips||[];if(!clips.length)return !track.clips_initialized;if(clips.length!==1)return false;
  const c=clips[0],dur=Number(track.duration_ms||0);return Number(c.timeline_start_ms||0)===0&&Number(c.source_start_ms||0)===0&&(!dur||Math.abs(Number(c.source_end_ms||0)-dur)<100);
}
function playbackSourceForTrack(track,renderFilters=false){
  const direct=canDirectPlayTrack(track,renderFilters);
  // Keep local VST3 paths/parameters out of URLs and avoid oversized query strings.
  const fxSignature=JSON.stringify([nativeAudioEngineIdentity,trackGainBaked(track,renderFilters)?trackGainDb(track):0,track.delay_ms,track.clips,track.clips_initialized,renderFilters?(track.inserts||[]).map(x=>[x.id,x.plugin,x.enabled,x.params]):[]]);
  let fxHash=2166136261;for(let i=0;i<fxSignature.length;i++){fxHash=Math.imul(fxHash^fxSignature.charCodeAt(i),16777619)}
  const fxKey=(fxHash>>>0).toString(36);
  return {direct,url:direct?`/api/projects/${current.id}/audio/${encodeURIComponent(track.filename)}`:`/api/projects/${current.id}/preview-track/${track.id}?render=${renderFilters?'true':'false'}&fx=${fxKey}`};
}
function playbackWarmStateSignature(){
  if(!current)return '';
  return JSON.stringify({engine:nativeAudioEngineIdentity,id:current.id,bpm:current.bpm,base:current.base_bpm,pitch:current.pitch_semitones,tracks:(current.tracks||[]).map(t=>[t.id,t.filename,t.duration_ms,t.delay_ms||0,t.clips])});
}
function clearPlaybackWarmCache(){
  clearTimeout(playbackWarmTimer);playbackWarmTimer=null;
  for(const entry of playbackWarmCache.values())try{entry.audio.pause();entry.audio.removeAttribute('src');entry.audio.load()}catch(e){}
  playbackWarmCache.clear();playbackWarmProjectId=null;playbackWarmSignature='';
}
function schedulePlaybackPrewarm(delay=120){
  clearTimeout(playbackWarmTimer);
  if(!current||playAudio||trackPlaybacks.length||playbackBuffering)return;
  playbackWarmTimer=setTimeout(()=>{playbackWarmTimer=null;void prewarmPlaybackSources()},delay);
}
async function prewarmPlaybackSources(){
  // WebAudio uses decoded buffers, not these HTMLAudioElements. Do not start
  // competing full downloads/render requests at project open.
  if(typeof MtaPlaybackPrep!=='undefined')return;
  if(!current||playAudio||trackPlaybacks.length||playbackBuffering)return;
  const sig=playbackWarmStateSignature();
  if(playbackWarmProjectId===current.id&&playbackWarmSignature===sig&&playbackWarmCache.size===(current.tracks||[]).length)return;
  clearPlaybackWarmCache();playbackWarmProjectId=current.id;playbackWarmSignature=sig;
  for(const track of current.tracks||[]){
    const source=playbackSourceForTrack(track,false),audio=new Audio(source.url);audio.preload='auto';
    playbackWarmCache.set(track.id,{audio,url:source.url,direct:source.direct});
    try{audio.load()}catch(e){}
  }
}
function takeWarmPlaybackAudio(track,renderFilters){
  const source=playbackSourceForTrack(track,renderFilters),entry=!renderFilters?playbackWarmCache.get(track.id):null;
  if(entry&&entry.url===source.url){playbackWarmCache.delete(track.id);return {audio:entry.audio,direct:entry.direct,url:entry.url}}
  const audio=new Audio(source.url);audio.preload='auto';return {audio,direct:source.direct,url:source.url};
}
function ensureTransportAudioContext(){audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();return audioCtx}
function transportMediaSeconds(){
  const base=transportClockCursorMs/1000/tempoRatio();
  if(!transportClockRunning||!audioCtx)return base;
  return Math.max(0,base+(audioCtx.currentTime-transportClockStartCtx));
}
function startTransportClock(cursorMs=playCursorMs){const ctx=ensureTransportAudioContext();transportClockCursorMs=cursorMs;transportClockStartCtx=ctx.currentTime;transportClockRunning=true}
function pauseTransportClock(){if(transportClockRunning){playCursorMs=transportMediaSeconds()*1000*tempoRatio();transportClockCursorMs=playCursorMs;transportClockRunning=false}}
function reanchorTransportClock(cursorMs=playCursorMs){transportClockCursorMs=cursorMs;if(audioCtx)transportClockStartCtx=audioCtx.currentTime}
async function makeTrackPlayback(track,renderFilters,silent=false,respectMuteSolo=true,startupMuted=false){
  const warm=takeWarmPlaybackAudio(track,renderFilters),audio=warm.audio,direct=warm.direct;
  const channels=direct?(Number(track.channels)===1?1:2):(renderFilters?effectiveTrackChannels(track):(Number(track.channels)===1?1:2));
  const gainBaked=trackGainBaked(track,renderFilters);
  const graph=await attachPlaybackGraph(audio,track,channels,silent,false,respectMuteSolo,gainBaked);
  const targetGain=playbackGainForTrack(track,{respectMuteSolo,gainBaked});
  if(startupMuted)graph.gainNode.gain.setValueAtTime(0,audioCtx?.currentTime||0);
  await new Promise((resolve,reject)=>{const ready=()=>resolve();audio.addEventListener('loadedmetadata',ready,{once:true});audio.addEventListener('error',()=>reject(new Error(`Preview non disponibile: ${track.name}`)),{once:true});audio.load();if(audio.readyState>=1)resolve()});
  audio.currentTime=Math.min(playCursorMs/1000/tempoRatio(),Math.max(0,(audio.duration||0)-0.01));
  audio.addEventListener('ended',()=>requestAnimationFrame(()=>{if(!playbackActuallyRunning())resetVuMeters()}));
  return {trackId:track.id,audio,gainBaked,analysers:graph.analysers,channels,silent,respectMuteSolo,meterData:{},gainNode:graph.gainNode,panner:graph.panner,direct,targetGain,startupMuted};
}
function waitForMediaBuffer(audio,label='traccia',timeoutMs=2600){
  // Low-latency transport only waits for a decodable frame near the cursor.
  // Deep buffering happens in the background and must never gate Play.
  const enough=()=>{if(audio.readyState<2)return false;try{const pos=audio.currentTime||0;for(let i=0;i<audio.buffered.length;i++){if(audio.buffered.start(i)<=pos+.03&&audio.buffered.end(i)-pos>=Math.min(.40,Math.max(.12,(audio.duration||.40)-pos)))return true}}catch(e){}return audio.readyState>=3};
  if(enough())return Promise.resolve();
  return new Promise((resolve,reject)=>{let done=false;const finish=()=>{if(done)return;done=true;cleanup();resolve()},fail=()=>{if(done)return;done=true;cleanup();audio.readyState>=2?resolve():reject(new Error(`Buffering non riuscito: ${label}`))},check=()=>{if(enough())finish()},cleanup=()=>{clearTimeout(timer);clearInterval(poll);audio.removeEventListener('canplay',check);audio.removeEventListener('progress',check);audio.removeEventListener('error',fail)},poll=setInterval(check,35),timer=setTimeout(fail,timeoutMs);audio.addEventListener('canplay',check);audio.addEventListener('progress',check);audio.addEventListener('error',fail,{once:true});audio.load()});
}
function stopDynamicSyncMonitor(){
  if(dynamicSyncTimer){clearInterval(dynamicSyncTimer);dynamicSyncTimer=null}
  dynamicSyncClock=null;
}
function dynamicClockAudio(){
  if(renderedMasterPlayback&&renderedMasterAudio)return renderedMasterAudio;
  const active=trackPlaybacks.find(item=>item.audio&&!item.audio.paused&&!item.audio.ended&&item.audio.readyState>=2);
  return active?.audio||playAudio||trackPlaybacks[0]?.audio||null;
}
function alignDynamicTracks(force=false){
  if(renderedMasterPlayback||playbackPaused||!trackPlaybacks.length||!transportClockRunning)return;
  const ref=transportMediaSeconds();
  for(const item of trackPlaybacks){
    const audio=item.audio;if(audio.paused||audio.ended)continue;
    audio.playbackRate=1;
    // Never perform periodic corrective seeks during healthy playback: they are
    // audible as regular drop-outs. Re-lock only at explicit transport events or
    // after the decoder reported a real stall/underrun.
    if(!force&&!item.needsRelock)continue;
    if(audio.readyState<2||audio.seeking)continue;
    try{
      const drift=audio.currentTime-ref;
      if(force||Math.abs(drift)>.060){audio.currentTime=Math.min(ref,Math.max(0,(audio.duration||ref)-0.005))}
      item.needsRelock=false;
    }catch(e){}
  }
}
function installPlaybackRecovery(item){
  if(!item?.audio||item.recoveryInstalled)return;
  item.recoveryInstalled=true;
  const mark=()=>{item.needsRelock=true};
  const recover=()=>{if(item.needsRelock&&!playbackPaused&&transportClockRunning)requestAnimationFrame(()=>alignDynamicTracks(false))};
  item.audio.addEventListener('waiting',mark);
  item.audio.addEventListener('stalled',mark);
  item.audio.addEventListener('suspend',()=>{if(item.audio.readyState<3)mark()});
  item.audio.addEventListener('canplay',recover);
  item.audio.addEventListener('playing',recover);
}
function startDynamicSyncMonitor(){
  // The AudioContext transport clock is authoritative. No polling/periodic seeks.
  stopDynamicSyncMonitor();dynamicSyncClock=trackPlaybacks.find(x=>x.audio&&!x.audio.ended)||null;
}
function releaseStartupMute(items){
  const now=audioCtx?.currentTime||0;
  for(const item of items){if(!item.gainNode)continue;const track=trackById(item.trackId),target=playbackGainForTrack(track,item);item.gainNode.gain.cancelScheduledValues(now);item.gainNode.gain.setValueAtTime(0,now);item.gainNode.gain.linearRampToValueAtTime(target,now+.008);item.startupMuted=false}
}
function queueInitialTrackFxUpgrades(){
  if(renderedMasterPlayback||renderedStemPlayback)return;
  for(const track of current?.tracks||[]){if((track.inserts||[]).some(x=>x.enabled))setTimeout(()=>refreshDynamicTrackPlayback(track.id),20)}
}
async function startDynamicTrackPreview(renderFilters=false,silentMeters=false,token=playbackToken){
  playbackBuffering=true;const tracks=current.tracks||[],slowTimer=setTimeout(()=>{if(token===playbackToken)showMediaProgress('Preparazione audio',18,'Avvio decoder…')},220);
  try{
    const items=await Promise.all(tracks.map(t=>makeTrackPlayback(t,renderFilters,silentMeters,true,true)));if(token!==playbackToken)return null;items.forEach(installPlaybackRecovery);
    await Promise.all(items.map((item,i)=>waitForMediaBuffer(item.audio,tracks[i]?.name||`traccia ${i+1}`,1600)));if(token!==playbackToken)return null;
    const sec=playCursorMs/1000/tempoRatio();
    for(const item of items){item.audio.pause();item.audio.playbackRate=1;item.needsRelock=false;item.lastHardSync=0;item.audio.currentTime=Math.min(sec,Math.max(0,(item.audio.duration||0)-0.01))}
    trackPlaybacks.push(...items);if(audioCtx?.state==='suspended')try{await audioCtx.resume()}catch(e){}
    // Start all muted, establish one AudioContext transport epoch, then reveal
    // audio only after the first hard lock. This avoids audible start skew.
    startTransportClock(playCursorMs);
    const starts=items.map(item=>item.audio.play());
    await Promise.all(starts);if(token!==playbackToken){for(const item of items)try{item.audio.pause()}catch(e){};return null}
    alignDynamicTracks(true);releaseStartupMute(items);
    dynamicSyncClock=items.find(x=>x.audio&&!x.audio.ended)||items[0]||null;startDynamicSyncMonitor();$('#utilityBackdrop')?.classList.add('hidden');if(current.realtime_meter_enabled&&!meterRaf)startVuMeterLoop();
    if(!renderFilters)queueInitialTrackFxUpgrades();
    return dynamicSyncClock?.audio||null;
  }finally{clearTimeout(slowTimer);if(token===playbackToken)playbackBuffering=false}
}

function stopPlayback(){
  ++playbackToken;
  playbackBuffering=false;
  playbackPaused=false;
  transportClockRunning=false;transportClockCursorMs=playCursorMs;
  meterRunToken++;
  if(playRaf){cancelAnimationFrame(playRaf);playRaf=null}
  if(meterRaf){cancelAnimationFrame(meterRaf);meterRaf=null}
  if(playAudio){playAudio.pause();playAudio.currentTime=0;playAudio=null}
  for(const item of trackPlaybacks){try{item.audio.pause();item.audio.currentTime=0;item.audio.removeAttribute('src');item.audio.load()}catch(e){}}
  trackPlaybacks=[];masterMeterAnalysers=null;masterPlaybackGainNode=null;
  renderedMasterPlayback=false;renderedStemPlayback=false;renderedMasterDirty=false;renderedMasterRefreshPromise=null;renderedMasterRefreshQueued=false;renderedMasterBaseVolumeDb=0;renderedMasterAudio=null;
  stopDynamicSyncMonitor();
  for(const key of Object.keys(liveFxRefreshTimers)){clearTimeout(liveFxRefreshTimers[key]);delete liveFxRefreshTimers[key]}
  resetVuMeters();
  requestAnimationFrame(resetVuMeters);
  if($('#playMaster')){$('#playMaster').textContent='▶';$('#playMaster').title='Play / Preview'}
  updateTimedPlaybackOverlay(playCursorMs);
  schedulePlaybackPrewarm(120);
}
function pausePlayback(){
  if(!playAudio&&!trackPlaybacks.length)return;
  pauseTransportClock();
  if(playAudio)playAudio.pause();
  for(const item of trackPlaybacks)try{item.audio.pause()}catch(e){}
  playbackPaused=true;
  if(playRaf){cancelAnimationFrame(playRaf);playRaf=null}
  if(meterRaf){cancelAnimationFrame(meterRaf);meterRaf=null}
  if($('#playMaster')){$('#playMaster').textContent='▶';$('#playMaster').title='Riprendi'}
}
async function resumePlayback(){
  if(renderedMasterPlayback&&renderedMasterDirty)return previewMaster();
  const audios=[...new Set([playAudio,...trackPlaybacks.map(item=>item.audio)].filter(Boolean))];
  if(!audios.length)return previewMaster();
  const ref=playCursorMs/1000/tempoRatio();
  for(const audio of audios)try{audio.currentTime=Math.min(ref,Math.max(0,(audio.duration||0)-0.01))}catch(e){}
  startTransportClock(playCursorMs);
  await Promise.all(audios.map(audio=>audio.play()));
  playbackPaused=false;
  if(!renderedMasterPlayback){alignDynamicTracks(true);startDynamicSyncMonitor()}
  if($('#playMaster')){$('#playMaster').textContent='❚❚';$('#playMaster').title='Pausa'}
  playRaf=requestAnimationFrame(movePlayhead);
  if(current?.realtime_meter_enabled&&!meterRaf)meterRaf=requestAnimationFrame(updateVuMeters);
}
async function togglePlayback(){
  if(waPlaybackActive)return waPlaybackPaused?resumePlayback():pausePlayback();
  if(playbackPaused)return resumePlayback();
  if(playAudio&&!playAudio.paused)return pausePlayback();
  return previewMaster();
}
function seekTransport(deltaMs){
  setPlayCursor(Math.max(0,playCursorMs+deltaMs));reanchorTransportClock(playCursorMs);
  const sec=playCursorMs/1000/tempoRatio();
  if(renderedMasterAudio)try{renderedMasterAudio.currentTime=sec}catch(e){}
  if(playAudio)try{playAudio.currentTime=sec}catch(e){}
  for(const item of trackPlaybacks)try{item.audio.currentTime=sec}catch(e){}
  alignDynamicTracks(true);
  if(current?.follow_playback_enabled)followPlayhead(playCursorMs/1000*pxPerSec,true);
  updateTimedPlaybackOverlay(playCursorMs);
}
function syncExportPreviewControls(){
  const start=$('#exportPreviewStart'),stop=$('#exportPreviewStop');
  const active=!!(playAudio||trackPlaybacks.length||playbackPaused||playbackBuffering);
  if(start){start.disabled=active;start.textContent=active?'Anteprima in riproduzione…':'▶ Render & Preview Master'}
  if(stop)stop.disabled=!active;
}
async function previewExportMaster(){
  syncExportPreviewControls();
  try{await previewMaster()}finally{syncExportPreviewControls()}
}
function stopExportPreview(){
  stopPlayback();
  syncExportPreviewControls();
  toast('Anteprima interrotta');
}

async function previewTrack(id){
  const t=trackById(id);if(!t)return;stopPlayback();
  try{const item=await makeTrackPlayback(t,true,false,false);trackPlaybacks=[item];playAudio=item.audio;await item.audio.play();requestAnimationFrame(movePlayhead);if(current.realtime_meter_enabled)startVuMeterLoop()}catch(e){toast(e.message)}
}
async function previewMaster(){
  if(!current||!current.tracks.length)return;
  try{
    collect();stopPlayback();const token=++playbackToken;
    const needsRenderedMaster=!!current.render_preview_enabled;
    if(needsRenderedMaster){
      // Render mode uses one processed stem per track rather than one immutable
      // master file. Track inserts are server-rendered, while fader/pan/mute/solo
      // stay downstream in WebAudio and therefore react immediately during play.
      setRenderPlaybackPreparing(true);
      renderedMasterPlayback=false;renderedStemPlayback=true;renderedMasterDirty=false;renderedMasterAudio=null;
      playAudio=await startDynamicTrackPreview(true,false,token);if(token!==playbackToken)return;
      setRenderPlaybackPreparing(false);
    }else{
      renderedMasterPlayback=false;renderedStemPlayback=false;renderedMasterDirty=false;renderedMasterAudio=null;
      playAudio=await startDynamicTrackPreview(false,false,token);if(token!==playbackToken)return;
    }
    if(!playAudio)return;playbackPaused=false;$('#playMaster').textContent='❚❚';$('#playMaster').title='Pausa';
    if(current?.follow_playback_enabled)followPlayhead(playCursorMs/1000*pxPerSec,true);
    requestAnimationFrame(movePlayhead);
    toast(needsRenderedMaster?'Anteprima Master: volume e insert applicati':'Anteprima dinamica tracce');
  }catch(e){setRenderPlaybackPreparing(false);stopPlayback();toast(e.message)}
}
function movePlayhead(){
  const clock=dynamicClockAudio();
  if(!clock||clock.paused)return;
  playCursorMs=(renderedMasterPlayback?clock.currentTime:transportMediaSeconds())*1000*tempoRatio();
  const playheadX=playCursorMs/1000*pxPerSec;
  if($('#playhead'))$('#playhead').style.left=playheadX+'px';
  followPlayhead(playheadX);
  updateTransportPositionDisplay();
  updateTimedPlaybackOverlay(playCursorMs);
  playRaf=requestAnimationFrame(movePlayhead);
}
function selectExport(format){exportFormat=format;if(current){current.export_format=format;markDirty(150)}}
function openTrackMp3ExportDialog(id){
  if(!current)return;
  const track=trackById(id);if(!track)return;
  const artist=current.artist||'';
  const composer=(current.authors||[]).join(', ');
  showUtilityModal('Export traccia MP3',`
    <div class="stem-workflow track-mp3-export-config export-settings">
      <div class="workflow-grid">
        <label class="workflow-field"><span>Bitrate</span><select id="trackMp3Bitrate"><option value="128">128 kbps</option><option value="192">192 kbps</option><option value="256">256 kbps</option><option value="320" selected>320 kbps</option></select></label>
        <label class="workflow-field"><span>Sample rate</span><select id="trackMp3SampleRate"><option value="44100" selected>44.1 kHz</option><option value="48000">48 kHz</option></select></label>
      </div>
      <div class="section-title">Metadata MP3 / ID3</div>
      <div class="workflow-grid">
        <label class="workflow-field"><span>Titolo</span><input id="trackMp3Title" maxlength="300" value="${esc(track.name||current.title||'')}"></label>
        <label class="workflow-field"><span>Artista</span><input id="trackMp3Artist" maxlength="300" value="${esc(artist)}"></label>
        <label class="workflow-field"><span>Album / progetto</span><input id="trackMp3Album" maxlength="300" value="${esc(current.title||'')}"></label>
        <label class="workflow-field"><span>Autore / compositore</span><input id="trackMp3Composer" maxlength="300" value="${esc(composer)}"></label>
        <label class="workflow-field"><span>Genere</span><input id="trackMp3Genre" maxlength="120" value=""></label>
        <label class="workflow-field"><span>Anno / data</span><input id="trackMp3Date" maxlength="40" placeholder="2026"></label>
      </div>
      <label class="workflow-field"><span>Commento</span><textarea id="trackMp3Comment" maxlength="1000" rows="3"></textarea></label>
      <div class="workflow-note">I metadata sono precompilati dai dati disponibili nel progetto e possono essere modificati prima dell'export. Dopo Conferma verrà chiesto dove salvare il file.</div>
      <div class="utility-actions"><button class="utility-btn primary" onclick="confirmTrackMp3Export('${id}')">Conferma e scegli destinazione</button><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div>
    </div>`);
}
function confirmTrackMp3Export(id){
  const metadata={
    title:$('#trackMp3Title')?.value||'',artist:$('#trackMp3Artist')?.value||'',album:$('#trackMp3Album')?.value||'',
    composer:$('#trackMp3Composer')?.value||'',genre:$('#trackMp3Genre')?.value||'',date:$('#trackMp3Date')?.value||'',comment:$('#trackMp3Comment')?.value||''
  };
  const options={format:'mp3',mp3_bitrate_kbps:Number($('#trackMp3Bitrate')?.value||320),sample_rate:Number($('#trackMp3SampleRate')?.value||44100),metadata};
  closeUtilityModal();void exportTrack(id,'mp3',options);
}
async function exportTrack(id,format,options=null){
  if(!current)return;
  const track=trackById(id);
  const ext=String(format||'wav').toLowerCase();
  if(ext==='mp3'&&!options){openTrackMp3ExportDialog(id);return}
  const safeTrackName=String(track?.name||'track').replace(/[^A-Za-z0-9._ -]+/g,'_').trim()||'track';
  let nativeOutputPath='';
  try{
    // Ask for the destination only after codec/metadata configuration has been confirmed.
    if(currentUser?.native_single_user&&window.pywebview?.api?.choose_export_save_path){
      const chosen=await window.pywebview.api.choose_export_save_path(safeTrackName,ext);
      if(!chosen?.ok)return;
      nativeOutputPath=chosen.path||'';
    }
    await save();
    const requestBody=options||{format:ext};
    const job=await api(`/api/projects/${current.id}/tracks/${encodeURIComponent(id)}/track-export-jobs`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(requestBody)});
    showMediaProgress('Export traccia',job.progress,job.message);
    pollMediaJob(job.id,'Export traccia',async completed=>{
      const result=completed.result||{};
      const mime={wav:'audio/wav',mp3:'audio/mpeg',flac:'audio/flac'}[ext]||'application/octet-stream';
      await downloadWithProgress(result.download_url,result.filename||`${safeTrackName}.${ext}`,'Export traccia',false,mime,nativeOutputPath);
      toast(nativeOutputPath?`Export traccia salvato in ${nativeOutputPath}`:'Export traccia completato');
    },null,null,true);
  }catch(e){setMobileBusy(false);toast(e.message)}
}

async function doExport(format=exportFormat){
  if(!current)return;
  exportFormat=format;
  current.export_format=format;
  markDirty(100);
  const safe=(current.title||'project').replace(/[^A-Za-z0-9._ -]+/g,'_').trim()||'project';
  const targetExt='mta';
  const ext=format==='mta'?targetExt:(format==='mlive_mp3'?'mp3':format==='mp3g'?'zip':format);
  const target=projectIsMta()?current.target:'MTA16';
  const profilesForTarget=target==='MTA8'?['merish5_xynthia2_experimental','bbeat_divo','generic']:['merish5_plus_mta16','generic'];
  const mtaProfile=profilesForTarget.includes(current.mta_device_profile)?current.mta_device_profile:(target==='MTA8'?'merish5_xynthia2_experimental':'merish5_plus_mta16');
  const mtaTargetField=format==='mta'&&!projectIsMta()?`<label class="workflow-field"><span>Formato MTA di destinazione</span><select id="exportMtaTarget" onchange="updateMerishExportProfile()"><option value="MTA8">MTA8</option><option value="MTA16" selected>MTA16</option></select></label>`:'';
  const mtaProfileField=format==='mta'?`<label class="workflow-field"><span>Profilo dispositivo MTA</span><select id="exportMtaProfile">
    <option value="merish5_xynthia2_experimental" ${mtaProfile==='merish5_xynthia2_experimental'?'selected':''}>Merish5+ PLUS · MTA8 sperimentale (Xynthia2 da verificare)</option>
    <option value="merish5_plus_mta16" ${mtaProfile==='merish5_plus_mta16'?'selected':''}>Merish5+ PLUS · MTA16 sperimentale</option>
    <option value="bbeat_divo" ${mtaProfile==='bbeat_divo'?'selected':''}>B.Beat / DIVO · MTA8 (non verificato)</option>
    <option value="generic" ${mtaProfile==='generic'?'selected':''}>Generic MTA · ordine manuale (non verificato)</option>
  </select></label>`:'';
  const audioParams=format==='wav'
    ?`<div class="workflow-grid"><label class="workflow-field"><span>Sample rate</span><select id="exportSampleRate"><option value="44100">44.1 kHz</option><option value="48000">48 kHz</option><option value="96000">96 kHz</option></select></label><label class="workflow-field"><span>Bit depth</span><select id="exportWavBits"><option value="24" selected>24 bit PCM</option><option value="32">32 bit float</option></select></label></div>`
    :['mp3','mlive_mp3','mp3g'].includes(format)
      ?`<div class="workflow-grid"><label class="workflow-field"><span>Sample rate</span><select id="exportSampleRate"><option value="44100">44.1 kHz</option><option value="48000">48 kHz</option></select></label><label class="workflow-field"><span>Bitrate</span><select id="exportMp3Bitrate"><option value="128">128 kbps</option><option value="192">192 kbps</option><option value="256">256 kbps</option><option value="320" selected>320 kbps</option></select></label></div>`
      :format==='flac'
        ?`<div class="workflow-grid"><label class="workflow-field"><span>Sample rate</span><select id="exportSampleRate"><option value="44100">44.1 kHz</option><option value="48000">48 kHz</option><option value="96000">96 kHz</option></select></label><label class="workflow-field"><span>Compressione</span><select id="exportFlacCompression">${Array.from({length:13},(_,i)=>`<option value="${i}" ${i===8?'selected':''}>${i}</option>`).join('')}</select></label></div>`
        :`<div class="workflow-note">Formato progetto: <b>${esc(current.target)}</b>. L'export MTA userà l'estensione <b>.${ext}</b>.</div>`;
  const normalizeParams=['mta','wav','mp3','mlive_mp3','mp3g','flac'].includes(format)?`<div class="export-normalize-panel"><label class="workflow-check"><input id="exportNormalize" type="checkbox" onchange="toggleExportNormalizeTarget()"><span>Normalizza prima dell’export</span></label><label id="exportNormalizeTargetRow" class="workflow-field export-normalize-target" hidden><span>Picco target (dBFS)</span><input id="exportNormalizeDb" type="number" min="-30" max="0" step="0.1" value="-1.0"><small>${format==='mta'?'Il picco è misurato sulla somma degli slot prima della codifica MP3; tutti gli slot ricevono lo stesso fattore. Il dispositivo e la codifica possono variare il picco.':'0 dBFS è il massimo digitale; -1 dBFS è un valore tipico per evitare clipping.'}</small></label></div>`:'';
  showUtilityModal('Esporta progetto',`
    <div class="stem-workflow export-settings">
      <label class="workflow-field"><span>Formato</span><input value="${format==='mta'?current.target:(format==='mlive_mp3'?'MP3 M-Live / Merish':(format==='mp3g'?'MP3+G (ZIP MP3 + CDG)':format.toUpperCase()))}" disabled></label>
      <label class="workflow-field"><span>Nome file</span><div class="export-name-row"><input id="exportFileName" maxlength="180" value="${esc(safe)}"><span>.${ext}</span></div></label>
      ${mtaTargetField}
      ${mtaProfileField}
      ${audioParams}
      ${normalizeParams}
      ${format==='mta'?`<div class="export-warning">${tr('MTA export uses the .mta extension. Experimental Merish profiles require your M-Live identifier. M-Live export settings can be edited or imported in your user profile. Word or character highlighting uses timed words; the project key is included as display metadata. Merish pre-count is zero to preserve the beginning; include the generated click track for audio pre-roll. An already generated zoned or adaptive metronome is exported as audio when its track is mapped; BPM metadata stays fixed and the variable tempo map is not transferred. Lyrics may advance by line, or by timed words when every active line includes them. Synthetic granular probes were verified on one Merish5+; three generated granular exports were verified on one Merish5+; other projects and devices require validation.','L’export MTA usa l’estensione .mta. I profili Merish sperimentali richiedono il tuo identificativo M-Live. Le impostazioni di export M-Live si modificano o importano nel profilo utente. L’evidenziazione per parola o lettera usa i tempi delle parole; la tonalità viene inclusa come metadato visualizzabile. Il preconteggio Merish è zero per preservare l’inizio; includi la traccia click generata per il pre-roll audio. Un metronomo a zone o adattivo già generato viene esportato come audio se la sua traccia è mappata; i metadata BPM restano fissi e la mappa variabile non viene trasferita. Le lyrics possono avanzare per righe oppure per parole se tutte le righe attive sono sincronizzate. Le prove sintetiche granulari sono state verificate su un Merish5+; tre export granulari generati sono stati verificati sul Merish5+; altri progetti e dispositivi richiedono verifica.')}</div>`:''}
      ${format==='mta'&&(()=>{const lines=(current.lyrics||[]).filter(x=>!x.disabled&&!x.deleted&&String(x.text||'').trim());return lines.some(x=>(x.words||[]).length)&&lines.some(x=>!(x.words||[]).length)})()?`<div class="export-warning" role="status">${tr('Some lyrics lack word timings: Merish export will advance all lyrics by line. The project timings remain unchanged.','Alcune lyrics non hanno parole sincronizzate: nell’export Merish tutte le lyrics avanzeranno per righe. I tempi nel progetto restano invariati.')}</div>`:''}
      <div class="workflow-note">${format==='mta'?'Il profilo MTA controlla l’ordine fisico delle tracce Click/Melody nel file. MTA8 mantiene le posizioni specifiche del dispositivo; per MTA16 il default derivato dal corpus è Click 1 / Melody 9. Se servono stream intermedi vengono creati slot silenziosi. ':''}${currentUser?.native_single_user?'Dopo Conferma verrà aperto il selettore del filesystem per scegliere la cartella di destinazione.':isMobileClient()?'L’app mobile userà il selettore file del sistema operativo. Puoi anche condividere direttamente l’output.':'Il browser chiederà dove salvare il file secondo le impostazioni di download del browser.'}</div>
      <div class="utility-actions">
        <button class="utility-btn primary" onclick="confirmConfiguredExport('${format}',false)">Conferma export</button>
        ${isMobileClient()?`<button class="utility-btn secondary" onclick="confirmConfiguredExport('${format}',true)">Condividi…</button>`:''}
        <button class="utility-btn secondary" type="button" onclick="closeUtilityModal()">Annulla</button>
      </div>
    </div>`);
  setTimeout(()=>{const sr=$('#exportSampleRate');if(sr){const wanted=String(current.sample_rate||44100);sr.value=[...sr.options].some(o=>o.value===wanted)?wanted:'44100'}},0);
}
function updateMerishExportProfile(){const target=$('#exportMtaTarget')?.value,profile=$('#exportMtaProfile');if(profile)profile.value=target==='MTA8'?'merish5_xynthia2_experimental':'merish5_plus_mta16'}
function toggleExportNormalizeTarget(){const enabled=!!$('#exportNormalize')?.checked;const row=$('#exportNormalizeTargetRow');if(row)row.hidden=!enabled}
async function confirmConfiguredExport(format,share=false){
  if(!current)return;
  const name=($('#exportFileName')?.value||'project').trim();
  if(!name)return toast('Inserisci un nome file');
  const config={
    format,
    filename:name,
    mp3_bitrate_kbps:Number($('#exportMp3Bitrate')?.value||320),
    sample_rate:Number($('#exportSampleRate')?.value||current.sample_rate||44100),
    wav_bit_depth:Number($('#exportWavBits')?.value||24),
    flac_compression:Number($('#exportFlacCompression')?.value||8),
    normalize_audio:!!$('#exportNormalize')?.checked,
    normalize_peak_db:Number($('#exportNormalizeDb')?.value??-1),
    mta_target:$('#exportMtaTarget')?.value||(!projectIsMta()?'MTA16':current.target),
    mta_device_profile:$('#exportMtaProfile')?.value||current.mta_device_profile||'auto',
    slots:[],
    output_path:null,
    share:!!share
  };
  if(format==='mta'){
    current.mta_device_profile=config.mta_device_profile;
    markDirty(50);
  }
  pendingExportConfig=config;
  closeUtilityModal();
  if(format==='mta'){
    try{
      const plan=await api(`/api/projects/${current.id}/export-plan?profile=${encodeURIComponent(config.mta_device_profile)}&target=${encodeURIComponent(config.mta_target||current.target)}`);
      if(plan.requires_mapping){openExportMapping(plan,config);return}
    }catch(e){return toast(e.message)}
  }
  await executeConfiguredExport(config,[]);
}
async function executeConfiguredExport(config,slots=[]){
  if(!current)return;
  try{
    const ext=config.format==='mta'?'mta':(config.format==='mlive_mp3'?'mp3':config.format==='mp3g'?'zip':config.format);
    const safeName=(config.filename||'project').replace(/[^A-Za-z0-9._ -]+/g,'_').trim()||'project';
    let nativeOutputPath='';
    if(currentUser?.native_single_user&&window.pywebview?.api?.choose_export_save_path){
      const chosen=await window.pywebview.api.choose_export_save_path(safeName,ext);
      if(!chosen?.ok)return;
      nativeOutputPath=chosen.path||'';
    }
    showMediaProgress('Export progetto',2,'Preparazione progetto per l’export');
    await new Promise(requestAnimationFrame);
    await flushAutosave();
    const job=await api(`/api/projects/${current.id}/configured-export-jobs`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...config,slots,output_path:null})});
    showMediaProgress('Export progetto',job.progress,job.message);
    pollMediaJob(job.id,'Export progetto',async completed=>{
      const result=completed.result||{};
      const mime=result.media_type||({wav:'audio/wav',mp3:'audio/mpeg',flac:'audio/flac',zip:'application/zip'}[config.format]||'application/octet-stream');
      const filename=result.filename||`${safeName}.${ext}`;
      if(isMobileClient())mobileSaveRemoteFile(result.download_url,filename,mime,!!config.share);
      else await downloadWithProgress(result.download_url,filename,'Export progetto',false,mime,nativeOutputPath);
      $('#utilityBackdrop')?.classList.add('hidden');pendingExportConfig=null;toast(config.share?'Output pronto per la condivisione':'Export completato');
    },null,null,true);
  }catch(e){setMobileBusy(false);toast(e.message)}
}
function openExportMapping(plan,config=pendingExportConfig){
  pendingExportConfig=config||pendingExportConfig;
  const m=$('#exportMapModal');const options=Array.from({length:plan.max_output_slots},(_,i)=>`<option value="${i+1}">Slot ${i+1}</option>`).join('');
  const suggested={};for(const slot of plan.suggested_slots||[])for(const id of slot.track_ids||[])suggested[id]=slot.slot;
  const warning=plan.mta16_default_roles?'<p class="workflow-note"><b>Default MTA16:</b> Click/Metronomo nello slot 1 e Melody nello slot 9, ricavati dal corpus MTA disponibile. Il mapping resta modificabile prima dell’export.</p>':'';
  m.innerHTML=`<h3>${plan.target} export mapping</h3>${warning}<p class="hint">Assign every project track to an output slot. Tracks assigned to the same slot are mixed together before the MTA is generated.</p><div class="mapping-grid">${plan.tracks.map((t,i)=>{const wanted=Number(suggested[t.id]||Math.min(i+1,plan.max_output_slots));return`<label><span>${esc(t.name)} <small>${esc(t.type)}</small></span><select class="slot-map" data-track="${t.id}">${options.replace(`value=\"${wanted}\"`,`value=\"${wanted}\" selected`)}</select></label>`}).join('')}</div><div class="modal-actions"><button onclick="submitExportMapping('${plan.target}')">Merge &amp; export MTA</button><button onclick="closeExportMapping()">Cancel</button></div>`;m.classList.remove('hidden')
}
function closeExportMapping(){$('#exportMapModal')?.classList.add('hidden')}
async function submitExportMapping(target){
  const grouped={};$$('.slot-map').forEach(x=>{(grouped[x.value]??=[]).push(x.dataset.track)});
  const profile=pendingExportConfig?.mta_device_profile||current.mta_device_profile||'auto';
  const profileTypes=profile==='merish5_xynthia2'
    ?['drums','bass','guitars','keyboards','orchestra','winds','melody','click']
    :['drums','bass','guitars','keyboards','orchestra','winds','click','melody'];
  const slots=Object.entries(grouped).map(([slot,ids])=>{const ts=ids.map(trackById).filter(Boolean);for(const t of ts)t.mta_slot=Number(slot);return{slot:Number(slot),name:ts.map(t=>t.name).join(' + ').slice(0,200),type:ts.length===1?ts[0].type:(target==='MTA8'&&Number(slot)<=8?profileTypes[Number(slot)-1]:'other'),track_ids:ids}});
  markDirty(50);
  closeExportMapping();
  const config=pendingExportConfig||{format:'mta',filename:current.title||'project',mp3_bitrate_kbps:320,sample_rate:current?.sample_rate||44100,wav_bit_depth:24,flac_compression:8,output_path:null};
  await executeConfiguredExport(config,slots);
}
async function showMtaAnalysis(){try{const r=await api(`/api/projects/${current.id}/mta-analysis`);const a=r.attachments||[];alert(`Container: ${r.observations?.container_is_matroska?'Matroska':'unknown'}\nAudio streams: ${(r.audio_streams||[]).length}\nAttachments: ${a.length}\nSYL candidates: ${(r.observations?.syl_candidates||[]).join(', ')||'none detected'}\n\nDetailed analysis is available from the API and project data.`)}catch(e){toast(e.message)}}


async function showProjectSetup(){
  if(!current)return toast('Apri prima un progetto');
  let savePath='';
  let storageMode=currentUser?.native_single_user?'Native filesystem':'Server workspace';
  if(currentUser?.native_single_user&&window.pywebview?.api?.get_project_path){
    try{
      const info=await window.pywebview.api.get_project_path(current.id);
      savePath=info?.bound?info.path:'Non ancora associato a un file';
    }catch(e){savePath='Percorso non disponibile'}
  }else{
    savePath=`Workspace gestito · project id ${current.id}`;
  }
  const stereo=current.tracks.filter(t=>Number(t.channels)===2).length;
  const mono=current.tracks.filter(t=>Number(t.channels)===1).length;
  const unknown=current.tracks.length-stereo-mono;
  const trackInserts=current.tracks.reduce((n,t)=>n+(t.inserts?.length||0),0);
  const maxDuration=Math.max(0,...current.tracks.map(t=>Number(t.duration_ms)||0));
  showUtilityModal('Project setup',`
    <div class="project-setup-card">
      <div class="setup-grid">
        <div><span>Nome</span><b>${esc(current.title)}</b></div>
        <div><span>Formato</span><b>${esc(projectFormatLabel())}</b><button class="utility-btn secondary" onclick="openProjectTypeConversion()">${tr("Convert project type","Converti tipo progetto")}</button></div>
        <div><span>${tr("Preserved inactive tracks","Tracce conservate inattive")}</span><b>${(current.archived_tracks||[]).length}</b></div>
        <div><span>Profilo MTA</span><b>${esc(current.mta_device_profile||'auto')}</b></div>
        <div><span>Project ID</span><b>${esc(current.id)}</b></div>
        <div><span>Storage</span><b>${esc(storageMode)}</b></div>
        <div class="setup-wide"><span>Path di salvataggio</span><b>${esc(savePath)}</b></div>
        <div><span>Tracce</span><b>${current.tracks.length}</b></div>
        <div><span>Canali</span><b>${stereo} stereo · ${mono} mono${unknown?` · ${unknown} n/d`:''}</b></div>
        <div><span>Durata max</span><b>${fmtTime(maxDuration/1000,true)}</b></div>
        <div><span>BPM</span><b>${Number(current.bpm||120).toFixed(1)}</b></div>
        <div><span>Pitch</span><b>${Number(current.pitch_semitones||0).toFixed(1)} st</b></div>
        <div><span>Insert tracce</span><b>${trackInserts}</b></div>
        <div><span>Insert Master</span><b>${current.master_inserts?.length||0}</b></div>
        <div><span>Auto Mix</span><b>${current.auto_mix_enabled?`Attivo · ${esc(current.auto_mix_style||'balanced')}`:'Disattivato'}</b></div>
        <div><span>Preview</span><b>${current.render_preview_enabled?'Render':'Dynamic'}</b></div>
        <div><span>Follow</span><b>${current.follow_playback_enabled?'Attivo':'Disattivato'}</b></div>
        <div><span>RealTime meters</span><b>${current.realtime_meter_enabled?'Attivi':'Disattivati'}</b></div>
      </div>
      <div class="utility-actions">
        ${currentUser?.native_single_user?`<button class="utility-btn primary" onclick="closeUtilityModal();saveProjectLocal()">Cambia percorso / Salva con nome</button>`:''}
        <button class="utility-btn secondary" onclick="closeUtilityModal()">Chiudi</button>
      </div>
    </div>`);
}

async function showAbout(){
  try{
    const info=await api('/api/about');
    const channel=String(info.release_channel||'stable').toLowerCase()==='early'?'early':'stable';
    const revisionLabel=channel==='early'?`r${info.revision||''}`:'stable';
    const releaseLabel=channel==='early'?(info.release||`${info.version||''}-r${info.revision||''}`):(info.version||'');
    showUtilityModal('Informazioni',`
      <div class="about-card">
        <div class="about-photo" aria-hidden="true"></div>
        <div class="about-info-panel">
          <a href="https://acemusic.ai" target="_blank" rel="noopener noreferrer">ACE Music</a>
          <img src="/static/logo.svg" alt="MTA Audio Editor" class="about-logo">
          <h3>${esc(info.name||'MTA Audio Editor')}</h3>
          <dl>
            <dt>Versione</dt><dd>${esc(info.version||'')}</dd>
            <dt>Revisione</dt><dd>${esc(revisionLabel)}</dd>
            <dt>Release</dt><dd>${esc(releaseLabel)}</dd>
            <dt>Build</dt><dd>${esc(info.build||'')}</dd>
            <dt>Installazione</dt><dd>${esc(info.installation||'Unknown')}</dd>
            <dt>GPU</dt><dd>${esc(info.acceleration||'Not detected')}</dd>
            <dt>Creatore</dt><dd>${esc(info.creator||'')}</dd>
            <dt>Licenza</dt><dd>${esc(info.license||'')}</dd>
            <dt>Progetto</dt><dd><a href="${esc(info.repository||'#')}" target="_blank" rel="noopener">${esc(info.repository||'')}</a></dd>
          </dl>
          <div class="utility-actions"><a class="utility-btn secondary" href="/service-terms/${typeof lang!=='undefined'&&lang==='en'?'en':'it'}" target="_blank" rel="noopener">${typeof lang!=='undefined'&&lang==='en'?'Service Terms':'Regolamento del servizio'}</a><button class="utility-btn primary" onclick="closeUtilityModal()">Chiudi</button></div>
        </div>
      </div>`);
  }catch(e){toast(e.message)}
}

function openExportPanel(){if(!current)return toast('Apri prima un progetto');showUtilityModal('Export',exportWindowHtml())}
function requireOpenProject(action){if(current)return true;toast(`Apri o crea un progetto per ${action}`);return false}
function focusProjectWorkspace(){if(!current){$('#emptyState')?.scrollIntoView({behavior:'smooth',block:'center'});return}$('#editor')?.scrollIntoView({behavior:'smooth',block:'start'})}
function focusTracks(){if(!requireOpenProject('visualizzare le tracce'))return;const el=$('.tracks-scroll')||$('.tracks')||$('#editor');el?.scrollIntoView({behavior:'smooth',block:'start'});el?.classList.add('nav-focus-pulse');setTimeout(()=>el?.classList.remove('nav-focus-pulse'),900)}
function focusMixer(){if(!requireOpenProject('aprire il mixer'))return;const el=$('#mixerDock');if(el){el.hidden=false;el.scrollIntoView({behavior:'smooth',block:'nearest'});el.classList.add('nav-focus-pulse');setTimeout(()=>el.classList.remove('nav-focus-pulse'),900)}}
function focusInspector(){if(!requireOpenProject('aprire i plugin'))return;if(current.inspector_visible===false){current.inspector_visible=true;const grid=$('#editorGrid');grid?.classList.remove('inspector-hidden');if(!$('#inspector'))render();markDirty(80)}const el=$('#inspector');if(!el)return toast('Seleziona una traccia per visualizzare i plugin');el.scrollIntoView({behavior:'smooth',block:'nearest'});el.classList.add('nav-focus-pulse');setTimeout(()=>el.classList.remove('nav-focus-pulse'),900)}

async function readSystemClipboard(){
  let value='';
  try{value=String(await navigator.clipboard?.readText?.()||'')}catch(_e){}
  if(value)return value;
  if(currentUser?.native_single_user){
    try{const bridge=await waitForNativeApi();const result=await bridge?.read_clipboard?.();value=String(result?.text||'')}catch(e){console.warn('Native clipboard read failed',e)}
  }
  return value;
}
async function pasteSystemClipboardTo(id){
  const input=$(id);if(!input)return;
  const text=await readSystemClipboard();
  if(!text)return toast('Clipboard vuota o non accessibile');
  const start=Number.isFinite(input.selectionStart)?input.selectionStart:input.value.length,end=Number.isFinite(input.selectionEnd)?input.selectionEnd:start;
  input.value=input.value.slice(0,start)+text+input.value.slice(end);
  const pos=start+text.length;try{input.setSelectionRange(pos,pos)}catch(_e){}
  input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
}
function openYoutubeImport(){
  if(!current)return toast('Apri prima un progetto');
  const refs=current.tracks.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');
  showUtilityModal('Import audio da YouTube',`<div class="youtube-import-dialog">
    <section class="youtube-import-section">
      <div class="youtube-import-section-title"><b>1. Sorgente</b><span>Importa solo l'audio di un singolo video YouTube.</span></div>
      <p class="hint youtube-playback-hint">Copia e incolla l’URL del video. Prima di importare, apri il video nel browser e avviane la riproduzione audio: senza questo passaggio l’importazione potrebbe fallire.</p>
      <label class="workflow-field"><span>URL YouTube</span><div class="youtube-input-row"><input id="youtubeImportUrl" type="url" inputmode="url" autocomplete="off" placeholder="https://www.youtube.com/watch?v=…"><button class="utility-btn secondary youtube-paste-btn" type="button" onclick="pasteSystemClipboardTo('#youtubeImportUrl')">Incolla</button></div></label>
      <label class="workflow-field"><span>Nome traccia <small>(opzionale)</small></span><div class="youtube-input-row"><input id="youtubeImportName" type="text" maxlength="200" placeholder="Usa il titolo YouTube"><button class="utility-btn secondary youtube-paste-btn" type="button" onclick="pasteSystemClipboardTo('#youtubeImportName')">Incolla</button></div></label>
    </section>
    <section class="youtube-import-section">
      <div class="youtube-import-section-title"><b>2. Posizionamento</b><span>Imposta sincronizzazione e posizione nella timeline.</span></div>
      <div class="youtube-options-grid">
        <label class="workflow-field"><span>Sincronizzazione</span><select id="youtubeImportSync"><option value="manual">Manuale</option><option value="auto">Automatica</option></select></label>
        <label class="workflow-field"><span>Offset</span><div class="youtube-offset-row"><input id="youtubeImportOffset" type="number" value="0"><span>ms</span></div></label>
      </div>
      <label class="workflow-field"><span>Traccia di riferimento</span><select id="youtubeImportRef"><option value="">Prima traccia disponibile</option>${refs}</select></label>
    </section>
    <section class="youtube-import-section youtube-rights-section">
      <label class="youtube-rights-check"><input id="youtubeImportRights" type="checkbox"><span>Confermo di essere autorizzato a scaricare/importare l'audio di questo contenuto.</span></label>
      <p class="hint">Playlist non supportate. Il server deve poter raggiungere YouTube.</p>
    </section>
    <div class="utility-actions youtube-import-actions"><button class="utility-btn secondary" type="button" onclick="closeUtilityModal()">Annulla</button><button class="utility-btn primary" type="button" onclick="startYoutubeImport()">▶ Importa audio</button></div>
  </div>`);
  document.querySelector('.utility-modal')?.classList.add('youtube-import-modal');
  setTimeout(()=>$('#youtubeImportUrl')?.focus(),50);
}
async function startYoutubeImport(){
  if(!current)return;
  const url=String($('#youtubeImportUrl')?.value||'').trim();
  if(!url)return toast('Inserisci un URL YouTube');
  if(!$('#youtubeImportRights')?.checked)return toast('Devi confermare di disporre dei diritti necessari');
  const body={url,name:String($('#youtubeImportName')?.value||'').trim(),sync_mode:$('#youtubeImportSync')?.value||'manual',offset_ms:parseInt($('#youtubeImportOffset')?.value||'0')||0,reference_track_id:$('#youtubeImportRef')?.value||'',confirm_rights:true};
  const button=document.querySelector('.youtube-import-actions .primary');
  const previousText=button?.textContent||'Importa audio';
  if(button){button.disabled=true;button.textContent='Avvio import…'}
  try{
    await save();
    const job=await api(`/api/projects/${current.id}/youtube-import-jobs`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    showMediaProgress('Import YouTube',job.progress,job.message,'Download ed estrazione della sola traccia audio.');
    pollMediaJob(job.id,'Import YouTube',async completed=>{
      current=await api(`/api/projects/${current.id}`);selectedTrackId=completed.result?.track_id||current.tracks.at(-1)?.id;render();await refresh();
      $('#utilityBackdrop').classList.add('hidden');toast(`Audio YouTube importato${current.tracks.length===1?` · BPM ${current.bpm}`:''}`);
    });
  }catch(e){if(button){button.disabled=false;button.textContent=previousText}toast(e.message)}
}
function focusImport(){$('#newTrackFile')?.click()}

function openProjectTypeConversion(){
  if(!current)return;
  editProjectMeta();
  const target=$('#projectMetaTarget');target?.focus();target?.scrollIntoView?.({block:'nearest'});
}
function updateProjectKindPreview(){
  const output=$('#projectKindPreview'),target=$('#projectMetaTarget')?.value||current?.target;
  if(!output||!current)return;
  const pool=[...(current.tracks||[]),...(current.archived_tracks||[])];
  const active=pool.filter(t=>target==='DAW_MIDI'||(target==='MIDI'?(t.kind==='midi'):(t.kind!=='midi'))).length;
  output.textContent=`${tr('After conversion:','Dopo la conversione:')} ${active} ${tr('active tracks,','tracce attive,')} ${pool.length-active} ${tr('preserved inactive. Switching back restores compatible tracks; no audio/MIDI transcription or rendering is performed.','conservate inattive. Tornando a un tipo compatibile le tracce vengono ripristinate; non si eseguono trascrizioni o rendering audio/MIDI.')}`;
}

function editProjectMeta(){
  if(!current)return;
  const signatures=['2/4','3/4','4/4','5/4','6/8','7/8','9/8','12/8'];
  const targets=['DAW','DAW_MIDI','MIDI','MTA8','MTA16'];
  const profiles=[['auto','Auto'],['merish5_xynthia2','Merish5 / Xynthia2'],['merish5_xynthia2_experimental','Merish5 / Xynthia2 MTA8 sperimentale'],['bbeat_divo','B.Beat / Divo'],['mlive_mta16_default','M-Live MTA16'],['merish5_plus_mta16','Merish5+ MTA16'],['generic','Generic']];
  const row=(label,control)=>`<tr><th>${esc(label)}</th><td>${control}</td></tr>`;
  const input=(id,value,max=300,type='text')=>`<input id="${id}" type="${type}" value="${esc(value??'')}" maxlength="${max}" class="project-meta-input">`;
  const select=(id,value,options)=>`<select id="${id}" class="project-meta-input">${options.map(([v,l])=>`<option value="${esc(v)}" ${String(value)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
  showUtilityModal('Modifica metadata progetto',`<div class="table-scroll"><table class="users-table project-meta-editor"><tbody>${[
    row('Titolo',input('projectMetaTitle',current.title,200)),
    row('Titolo originale',input('projectMetaOriginalTitle',current.original_title||'',300)),
    row('Autori / compositori',input('projectMetaAuthors',(current.authors||[]).join(', '),1000)),
    row('Artista / interprete',input('projectMetaArtist',current.artist||'',200)),
    row('Tonalità / Key',input('projectMetaKey',current.key||'',40)),
    row('BPM',`<input id="projectMetaBpm" oninput="this.dataset.tempoEdited='1'" type="number" min="30" max="300" step="0.01" value="${esc(formatProjectBpm(current.bpm||120))}" class="project-meta-input">`),
    row('Time signature',select('projectMetaTimeSignature',current.time_signature||'4/4',signatures.map(x=>[x,x]))),
    row('Sample rate progetto',`<select id="projectMetaSampleRate" class="project-meta-input" ${((current.tracks||[]).length||(current.archived_tracks||[]).length)?'disabled':''}><option value="44100" ${Number(current.sample_rate||44100)===44100?'selected':''}>44.1 kHz</option><option value="48000" ${Number(current.sample_rate||44100)===48000?'selected':''}>48 kHz</option><option value="96000" ${Number(current.sample_rate||44100)===96000?'selected':''}>96 kHz</option></select>${(current.tracks||[]).length?'<small>Modificabile solo quando il progetto non contiene tracce attive o conservate.</small>':''}`),
    row('Tipo progetto',select('projectMetaTarget',current.target||'MTA8',targets.map(x=>[x,projectFormatLabel(x)])).replace('id="projectMetaTarget"','id="projectMetaTarget" onchange="updateProjectKindPreview()"')+`<small id="projectKindPreview">${tr('Incompatible tracks are preserved inactive and restored when switching back. Preserved tracks:','Le tracce incompatibili vengono conservate inattive e ripristinate tornando a un tipo compatibile. Tracce conservate:')} ${(current.archived_tracks||[]).length}</small>`),
    row('Profilo MTA',select('projectMetaDeviceProfile',current.mta_device_profile||'auto',profiles)),
    row('Evidenziazione testo Merish',select('projectMetaMerishHighlight',current.merish_lyric_highlight||'word',[['word','Per parola'],['character','Per lettera']])+`<small>Usa i tempi delle parole; per lettera usa anche i tempi delle sillabe disponibili.</small>`),
    row('Società repertorio',input('projectMetaRightsSocieties',(current.rights_societies||[]).join(', '),500)),
  ].join('')}</tbody></table></div><p class="hint">Tutti i campi vengono salvati insieme nel progetto. Se modifichi il time signature, i BPM vengono ricalcolati usando la nuova metrica.</p><div class="utility-actions"><button class="utility-btn primary" onclick="saveProjectMetaEditor()">Save</button><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div>`);
  updateProjectKindPreview();
}
async function saveProjectMetaEditor(){
  if(!current)return;
  const title=($('#projectMetaTitle')?.value||'').trim();
  if(!title){toast('Il titolo del progetto non può essere vuoto');return}
  clearTimeout(autosaveTimer);autosaveTimer=null;
  while(autosaveBusy)await new Promise(resolve=>setTimeout(resolve,25));
  autosaveBusy=true;
  try{if(projectDirty){collect();await persistCurrentProject(false)}}catch(e){autosaveBusy=false;toast(e.message);return}
  const draft=JSON.parse(JSON.stringify(current));
  const newSig=$('#projectMetaTimeSignature')?.value||'4/4',oldSig=draft.time_signature||'4/4';
  draft.title=title.slice(0,200);
  draft.original_title=($('#projectMetaOriginalTitle')?.value||'').trim().slice(0,300);
  draft.authors=($('#projectMetaAuthors')?.value||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean).slice(0,64);
  draft.artist=($('#projectMetaArtist')?.value||'').trim().slice(0,200);
  draft.key=($('#projectMetaKey')?.value||'').trim().slice(0,40);
  const bpm=Math.max(30,Math.min(300,Number($('#projectMetaBpm')?.value)||Number(draft.bpm)||120));
  if($('#projectMetaBpm')?.dataset?.tempoEdited==='1'||bpm!==Number(draft.bpm))draft.tempo_known=true;
  draft.bpm=bpm;if(!draft.base_bpm)draft.base_bpm=draft.bpm;
  if(!(draft.tracks||[]).length&&!(draft.archived_tracks||[]).length)draft.sample_rate=Number($('#projectMetaSampleRate')?.value||draft.sample_rate||44100);
  draft.target=$('#projectMetaTarget')?.value||draft.target||'MTA8';
  draft.mta_device_profile=$('#projectMetaDeviceProfile')?.value||'auto';
  draft.merish_lyric_highlight=$('#projectMetaMerishHighlight')?.value||'word';
  draft.rights_societies=($('#projectMetaRightsSocieties')?.value||'').split(/[,;\n]/).map(x=>x.trim().toUpperCase()).filter(Boolean).slice(0,16);
  draft.time_signature=newSig;
  try{
    if(newSig!==oldSig){
      const track=(draft.tracks||[]).find(t=>t.kind!=='midi'&&t.type!=='click'&&t.type!=='metronome');
      if(track){
        showMediaProgress('Ricalcolo BPM',10,`Tempo impostato a ${newSig}. Ricalcolo BPM…`);
        try{const result=await api(`/api/projects/${draft.id}/tracks/${track.id}/estimate-bpm?time_signature=${encodeURIComponent(newSig)}`,{method:'POST'});draft.bpm=Number(result.bpm)||draft.bpm;draft.base_bpm=draft.bpm;draft.original_bpm=draft.bpm}catch(e){toast('Metadata salvati; ricalcolo BPM non riuscito: '+e.message)}
      }
    }
    current=await api('/api/projects/'+draft.id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(draft)});
    projectDirty=false;closeUtilityModal();render();toast('Metadata progetto salvati');
  }catch(e){toast(e.message)}
  finally{autosaveBusy=false;if(autosaveQueued){autosaveQueued=false;markDirty(50)}}
}
async function downloadProjectLyrics(withChords=false){if(!current)return;if(!(current.lyrics||[]).length)return toast('Il progetto non contiene lyrics');if(withChords&&!(current.chords||[]).some(ch=>!ch.excluded))return toast('Il progetto non contiene chords attivi');const ext='txt';const safeName=(current.title||'lyrics').replace(/[\/:*?"<>|]+/g,'_').trim()||'lyrics';try{await downloadWithProgress(`/api/projects/${current.id}/lyrics.txt?chords=${withChords?'true':'false'}`,`${safeName}.${ext}`,withChords?'Download lyrics + chords':'Download lyrics',false,'text/plain')}catch(e){toast(e.message)}}
async function downloadProjectChordPro(){if(!current)return;if(!(current.lyrics||[]).length)return toast('Il progetto non contiene lyrics');if(!(current.chords||[]).some(ch=>!ch.excluded))return toast('Il progetto non contiene chords attivi');const safeName=(current.title||'lyrics').replace(/[\/:*?"<>|]+/g,'_').trim()||'lyrics';try{await downloadWithProgress(`/api/projects/${current.id}/lyrics.chordpro`,`${safeName}.cho`,'Download ChordPro',false,'text/plain')}catch(e){toast(e.message)}}
function lyricsPdfUrl(preview=false){const color=$('#lyricsPdfChordColorExpanded')?.value||$('#lyricsPdfChordColor')?.value||'#7B1FA2';return `/api/projects/${current.id}/lyrics.pdf?chord_color=${encodeURIComponent(color)}${preview?'&preview=true':''}`}
async function downloadProjectLyricsPdf(){
  if(!current)return;if(!(current.lyrics||[]).length)return toast('Il progetto non contiene lyrics');
  const safeName=(current.title||'lyrics').replace(/[\/:*?"<>|]+/g,'_').trim()||'lyrics';
  try{await downloadWithProgress(lyricsPdfUrl(false),`${safeName}.pdf`,(current.chords||[]).some(ch=>!ch.excluded)?'Salva PDF Lyrics + Chords':'Salva PDF Lyrics',false,'application/pdf')}catch(e){toast(e.message)}
}
async function previewProjectLyricsPdf(){
  if(!current)return;if(!(current.lyrics||[]).length)return toast('Il progetto non contiene lyrics');
  const hasChords=(current.chords||[]).some(ch=>!ch.excluded),title=hasChords?'Anteprima PDF · Lyrics + Chords + Markers':'Anteprima PDF · Lyrics + Markers';
  try{
    showMediaProgress(title,12,'Generazione del PDF reale…');
    const color=$('#lyricsPdfChordColorExpanded')?.value||$('#lyricsPdfChordColor')?.value||'#7B1FA2';
    const previewUrl=`/api/projects/${current.id}/lyrics.pdf.preview?chord_color=${encodeURIComponent(color)}&t=${Date.now()}`;
    const probe=await fetch(previewUrl,{credentials:'same-origin'});if(!probe.ok)throw new Error(await probe.text());
    const previewHtml=await probe.text(),parsed=new DOMParser().parseFromString(previewHtml,'text/html');
    const pages=parsed.querySelector('.pages');if(!pages||!pages.querySelector('img'))throw new Error('Anteprima PDF vuota');
    showUtilityModal(title,`<div class="pdf-preview-toolbar"><button class="utility-btn secondary pdf-preview-return" type="button" onclick="closeLyricsPdfPreview()">← Torna all'editor</button><button class="utility-btn primary pdf-preview-save" type="button" onclick="downloadProjectLyricsPdf()">Salva PDF Lyrics + Chords + Markers</button></div><div class="pdf-preview-wrap"><div class="pdf-rendered-pages">${pages.innerHTML}</div></div><div class="utility-actions pdf-preview-actions"><button class="utility-btn secondary pdf-preview-return" type="button" onclick="closeLyricsPdfPreview()">← Torna all'editor</button><button class="utility-btn primary pdf-preview-save" type="button" onclick="downloadProjectLyricsPdf()">Salva PDF Lyrics + Chords + Markers</button></div>`);
    document.querySelector('.utility-modal')?.classList.add('pdf-real-preview-modal');
    hideMediaProgress();
  }catch(e){hideMediaProgress();toast(e.message)}
}
function closeLyricsPdfPreview(){
  const backdrop=$('#utilityBackdrop');if(backdrop)backdrop.classList.add('hidden');
  document.querySelector('.utility-modal')?.classList.remove('pdf-real-preview-modal');
  if(lyricsPdfPreviewObjectUrl){URL.revokeObjectURL(lyricsPdfPreviewObjectUrl);lyricsPdfPreviewObjectUrl=null}
  forceNativeViewportTop();
  requestAnimationFrame(()=>{forceNativeViewportTop();$('#mixer')?.focus?.({preventScroll:true});document.querySelector('.main')?.scrollTo?.({top:0,left:0,behavior:'instant'})});
}

async function resetTimedData(kind){
  if(!current||!['lyrics','chords'].includes(kind))return;
  const label=kind==='lyrics'?'lyrics':'chords';
  if(!confirm(`Azzerare completamente ${label}? Potrai riscriverli o estrarli nuovamente.`))return;
  const chordsBefore=kind==='chords'?JSON.parse(JSON.stringify(current.chords||[])):null;
  try{
    const result=await api(`/api/projects/${current.id}/${kind}/reset`,{method:'POST'});
    current[kind]=[];
    if(kind==='lyrics'){current.lyrics_engine=result.lyrics_engine||'';current.lyrics_model=result.lyrics_model||''}
    else{current.chords_engine=result.chords_engine||'';current.chords_model=result.chords_model||''}
    render();if(chordsBefore)await refreshGeneratedChordsTrackForMutation(chordsBefore,current.chords,'reset chords');toast(`${kind==='lyrics'?'Lyrics':'Chords'} azzerati`);
  }catch(e){toast(e.message)}
}

let rightsCandidateRecords=[];
function rightsRecordKey(r){return `${r.society||''}|${r.uid||''}|${r.original_title||r.title||''}|${JSON.stringify(r.identifiers||{})}`}
function rightsRecordSummary(r){const ids=Object.entries(r.identifiers||{}).map(([k,v])=>`${k}: ${v}`).join(', ');return [r.title?`Titolo: ${r.title}`:'',r.original_title?`Titolo originale: ${r.original_title}`:'',(r.authors||[]).length?`Autori: ${(r.authors||[]).join(', ')}`:'',(r.performers||[]).length?`Interpreti: ${(r.performers||[]).join(', ')}`:'',(r.publishers||[]).length?`Editori: ${(r.publishers||[]).join(', ')}`:'',ids?`ID: ${ids}`:'',r.source_url?`Fonte: ${r.source_url}`:''].filter(Boolean).join(' · ')}
let metadataSearchCandidates=[];
let metadataSearchPage=0;
const metadataSearchPageSize=10;
const metadataSearchDetailCache=new Map();
function metadataCandidateBasicDetails(r){
  const ids=[];(r.isrcs||[]).forEach(x=>ids.push(`ISRC: ${x}`));if(r.mbid)ids.push(`MusicBrainz: ${r.mbid}`);
  return [r.title?`Titolo: ${r.title}`:'',(r.performers||[]).length?`Interprete/i: ${(r.performers||[]).join(', ')}`:'',r.first_release_date?`Prima pubblicazione: ${r.first_release_date}`:'',r.disambiguation?`Note: ${r.disambiguation}`:'',ids.join(' · ')].filter(Boolean).join('\n');
}
function metadataCandidateDetailHtml(r,full=null){
  const data=full||r,ids={...(full?.identifiers||{})};if(!full)(r.isrcs||[]).forEach((x,i)=>ids[`ISRC${i?` ${i+1}`:''}`]=x);if(r.mbid&&!ids.MUSICBRAINZ_RECORDING)ids.MUSICBRAINZ_RECORDING=r.mbid;
  const row=(label,value)=>value?`<div><b>${esc(label)}</b><span>${esc(String(value))}</span></div>`:'';
  return `<div class="metadata-hover-card">${row('Titolo',data.title||r.title)}${row('Titolo originale',data.original_title)}${row('Autori / compositori',(data.authors||[]).join(', '))}${row('Interpreti',(data.performers||r.performers||[]).join(', '))}${row('Prima pubblicazione',r.first_release_date)}${row('IS / identificativi',Object.entries(ids).map(([k,v])=>`${k}: ${v}`).join(' · '))}${row('Note',r.disambiguation)}<div class="metadata-hover-hint">Dettagli MusicBrainz caricati al passaggio del mouse.</div></div>`;
}
function renderProjectMetadataSearchPage(){
  const el=$('#metadataSearchResults');if(!el)return;const total=metadataSearchCandidates.length;if(!total){el.innerHTML='<p class="hint">Nessun risultato trovato. Puoi verificare anche i repertori SIAE e Soundreef/LEA dal pannello repertorio.</p>';return}
  const pages=Math.max(1,Math.ceil(total/metadataSearchPageSize));metadataSearchPage=Math.max(0,Math.min(metadataSearchPage,pages-1));const from=metadataSearchPage*metadataSearchPageSize,rows=metadataSearchCandidates.slice(from,from+metadataSearchPageSize);
  el.innerHTML=`<div class="metadata-results-scroll"><table class="users-table metadata-results-table"><thead><tr><th>Azioni</th><th>Titolo</th><th>Interprete</th><th>Dettagli rapidi</th></tr></thead><tbody>${rows.map((r,offset)=>{const i=from+offset;return `<tr class="metadata-result-row" tabindex="0" onmouseenter="showMetadataCandidateDetails(${i},this)" onfocus="showMetadataCandidateDetails(${i},this)" onmouseleave="hideMetadataCandidateDetails(this)" onblur="hideMetadataCandidateDetails(this)"><td><button class="utility-btn compact primary" onclick="event.stopPropagation();applyProjectMetadataCandidate(${i})">Usa</button> <button type="button" class="utility-btn compact secondary metadata-info-btn" title="Dettagli del risultato" aria-label="Informazioni sulla riga ${i+1}" onclick="event.stopPropagation();toggleMetadataCandidateInfo(${i})">ⓘ</button></td><td><b>${esc(r.title||'')}</b></td><td>${esc((r.performers||[]).join(', '))}</td><td>${esc([r.first_release_date,r.disambiguation,(r.isrcs||[]).join(', ')].filter(Boolean).join(' · '))}<div class="metadata-hover-host">${metadataCandidateDetailHtml(r,metadataSearchDetailCache.get(r.mbid))}</div></td></tr>`}).join('')}</tbody></table></div><div id="metadataCandidateInfoPanel" class="metadata-info-panel" hidden aria-live="polite"></div><div class="metadata-pagination"><span>Risultati ${from+1}–${Math.min(total,from+metadataSearchPageSize)} di ${total}</span>${pages>1?`<button class="utility-btn compact secondary" ${metadataSearchPage<=0?'disabled':''} onclick="changeMetadataSearchPage(-1)">← Precedenti</button><b>Pagina ${metadataSearchPage+1}/${pages}</b><button class="utility-btn compact secondary" ${metadataSearchPage>=pages-1?'disabled':''} onclick="changeMetadataSearchPage(1)">Successivi →</button>`:''}</div>`;
}
let metadataSelectedInfoIndex=-1;
async function toggleMetadataCandidateInfo(index){
  const panel=$('#metadataCandidateInfoPanel'),candidate=metadataSearchCandidates?.[Number(index)];
  if(!panel||!candidate)return;
  if(!panel.hidden&&metadataSelectedInfoIndex===Number(index)){panel.hidden=true;metadataSelectedInfoIndex=-1;return}
  metadataSelectedInfoIndex=Number(index);panel.hidden=false;
  const update=(full,hint)=>{if(metadataSelectedInfoIndex!==Number(index)||!panel.isConnected)return;panel.innerHTML=`<div class="metadata-info-heading"><strong>Dettagli risultato ${Number(index)+1}</strong><button type="button" class="utility-btn compact secondary" onclick="toggleMetadataCandidateInfo(${index})">Chiudi ×</button></div>${metadataCandidateDetailHtml(candidate,full).replace('Dettagli MusicBrainz caricati al passaggio del mouse.',hint)}`};
  const cached=metadataSearchDetailCache.get(candidate.mbid);update(cached||null,cached?'Dettagli MusicBrainz':'Caricamento dettagli MusicBrainz…');
  if(cached)return;
  try{const full=await api(`/api/projects/${current.id}/metadata-resolve/${encodeURIComponent(candidate.mbid)}`);metadataSearchDetailCache.set(candidate.mbid,full);update(full,'Dettagli MusicBrainz')}
  catch(e){update(null,'Dettagli estesi non disponibili.')}
}
function changeMetadataSearchPage(delta){metadataSelectedInfoIndex=-1;metadataSearchPage+=Number(delta)||0;renderProjectMetadataSearchPage()}
function hideMetadataCandidateDetails(row){row?.classList.remove('show-metadata-details');const host=row?.querySelector('.metadata-hover-host');if(host){host.style.top='';host.style.left='';host.style.right='';}}
async function showMetadataCandidateDetails(index,row){
  const candidate=metadataSearchCandidates?.[Number(index)];if(!candidate||!row)return;row.classList.add('show-metadata-details');const host=row.querySelector('.metadata-hover-host');if(!host)return;
  // Position relative to the hovered row and viewport, not the scrollable table.
  const rect=row.getBoundingClientRect(),width=Math.min(560,Math.max(260,window.innerWidth-24));
  host.style.width=width+'px';host.style.left=Math.max(8,Math.min(window.innerWidth-width-8,rect.left+24))+'px';
  const height=Math.min(300,Math.max(120,window.innerHeight-24));
  const below=window.innerHeight-rect.bottom,above=rect.top;
  host.style.top=(below>=Math.min(height,180)||below>=above?Math.min(window.innerHeight-height-8,rect.bottom+4):Math.max(8,rect.top-height-4))+'px';
  const cached=metadataSearchDetailCache.get(candidate.mbid);if(cached){host.innerHTML=metadataCandidateDetailHtml(candidate,cached);return}host.innerHTML=metadataCandidateDetailHtml(candidate,null).replace('Dettagli MusicBrainz caricati al passaggio del mouse.','Caricamento autori e identificativi…');
  try{const full=await api(`/api/projects/${current.id}/metadata-resolve/${encodeURIComponent(candidate.mbid)}`);metadataSearchDetailCache.set(candidate.mbid,full);if(row.classList.contains('show-metadata-details'))host.innerHTML=metadataCandidateDetailHtml(candidate,full)}catch(e){if(row.classList.contains('show-metadata-details'))host.innerHTML=metadataCandidateDetailHtml(candidate,null).replace('Dettagli MusicBrainz caricati al passaggio del mouse.','Dettagli estesi non disponibili.')}
}
async function openProjectMetadataSearch(){
  if(!current)return;metadataSearchCandidates=[];metadataSearchPage=0;metadataSelectedInfoIndex=-1;metadataSearchDetailCache.clear();
  showUtilityModal('Cerca dati brano online',`<div class="stem-workflow"><div class="workflow-note">Ricerca per titolo nei cataloghi online. MusicBrainz fornisce risultati strutturati; premi ⓘ accanto a Usa per vedere autori, interpreti e identificativi di ogni risultato.</div><label class="workflow-field"><span>Titolo</span><input id="metadataSearchTitle" value="${esc(current.title||'')}"></label><label class="workflow-field"><span>Interprete opzionale</span><input id="metadataSearchArtist" value="${esc(current.artist||'')}"></label><div class="utility-actions"><button class="utility-btn primary" onclick="performProjectMetadataSearch()">Cerca</button><button class="utility-btn secondary" onclick="closeUtilityModal()">Chiudi</button></div><div id="metadataSearchResults"></div></div>`);
}
async function performProjectMetadataSearch(){
  try{const data=await api(`/api/projects/${current.id}/metadata-search`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:$('#metadataSearchTitle')?.value||'',artist:$('#metadataSearchArtist')?.value||''})});metadataSearchCandidates=data.results||[];metadataSearchPage=0;metadataSelectedInfoIndex=-1;metadataSearchDetailCache.clear();renderProjectMetadataSearchPage()}catch(e){toast(e.message)}
}
async function applyProjectMetadataCandidate(index){
  const row=metadataSearchCandidates?.[Number(index)];if(!row)return;try{const full=metadataSearchDetailCache.get(row.mbid)||await api(`/api/projects/${current.id}/metadata-resolve/${encodeURIComponent(row.mbid)}`);metadataSearchDetailCache.set(row.mbid,full);current.title=full.title||row.title||current.title;current.original_title=full.original_title||current.original_title||current.title;current.artist=(full.performers||row.performers||[]).join(', ')||current.artist;current.authors=full.authors||current.authors||[];const rec={uid:`MUSICBRAINZ:${full.mbid||row.mbid}`,society:'MUSICBRAINZ',title:full.title||row.title||'',original_title:full.original_title||'',authors:full.authors||[],performers:full.performers||row.performers||[],publishers:[],identifiers:full.identifiers||{},source_url:full.source_url||row.source_url||''};current.rights_records=[...(current.rights_records||[]).filter(x=>x.uid!==rec.uid),rec].slice(0,32);await api('/api/projects/'+current.id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(current)});projectDirty=false;closeUtilityModal();render();toast('Autori e interpreti inseriti nelle informazioni del progetto');}catch(e){toast(e.message)}
}
async function openRightsSearch(){
  if(!current)return;
  rightsCandidateRecords=[...(current.rights_records||[])];
  let catalog={providers:[{id:'SIAE',name:'SIAE',active_by_default:true},{id:'SOUNDREEF',name:'Soundreef',active_by_default:true}]};
  try{catalog=await api('/api/rights-providers')}catch(e){}
  const checks=(catalog.providers||[]).map(p=>`<label class="workflow-check"><input class="rights-provider-check" type="checkbox" value="${esc(p.id)}" ${(current.rights_societies||['SIAE','SOUNDREEF']).includes(p.id)?'checked':''}> ${esc(p.name)}${p.structured_search?'':' · portale ufficiale'}</label>`).join('');
  showUtilityModal('Ricerca repertorio / diritti',`<div class="stem-workflow">
    <div class="workflow-note">Ricerca usando i metadata del progetto. SIAE e Soundreef sono attivi per default. Lo stesso brano può avere registrazioni in più provider: tutte le registrazioni selezionate vengono conservate insieme nel progetto ed esportate integralmente sia nel PDF Lyrics + Chords sia nel ChordPro.</div>
    <label class="workflow-field"><span>Titolo</span><input id="rightsTitle" value="${esc(current.title||'')}"></label>
    <label class="workflow-field"><span>Titolo originale</span><input id="rightsOriginalTitle" value="${esc(current.original_title||'')}"></label>
    <label class="workflow-field"><span>Autori / compositori</span><input id="rightsAuthors" value="${esc((current.authors||[]).join(', '))}"></label>
    <label class="workflow-field"><span>Interprete / artista</span><input id="rightsArtist" value="${esc(current.artist||'')}"></label>
    <div>${checks}</div>
    <div class="utility-actions"><button class="utility-btn primary" onclick="performRightsSearch()">Cerca nei repertori</button><button class="utility-btn secondary" onclick="addManualRightsRecord()">Aggiungi risultato verificato</button></div>
    <div id="rightsProviderStatus"></div><div id="rightsResults"></div>
    <div class="utility-actions"><button class="utility-btn primary" onclick="saveRightsSelection()">Salva selezione nel progetto</button><button class="utility-btn secondary" onclick="closeUtilityModal()">Chiudi</button></div>
  </div>`);
  renderRightsCandidates();
}
function renderRightsCandidates(){
  const el=$('#rightsResults');if(!el)return;
  el.innerHTML=rightsCandidateRecords.length?`<div class="table-scroll"><table class="users-table"><thead><tr><th>Usa</th><th>Società</th><th>Opera</th><th>Dettagli</th></tr></thead><tbody>${rightsCandidateRecords.map((r,i)=>`<tr><td><input class="rights-result-check" type="checkbox" data-index="${i}" ${r._new===false?'checked':'checked'}></td><td>${esc(r.society||'')}</td><td><b>${esc(r.original_title||r.title||'—')}</b></td><td>${esc(rightsRecordSummary(r))}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hint">Nessun risultato selezionato.</p>';
}
async function performRightsSearch(){
  if(!current)return;
  const societies=$$('.rights-provider-check:checked').map(x=>x.value);if(!societies.length)return toast('Seleziona almeno una società');
  try{
    const data=await api(`/api/projects/${current.id}/rights-search`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({societies,title:$('#rightsTitle')?.value||'',original_title:$('#rightsOriginalTitle')?.value||'',authors:$('#rightsAuthors')?.value||'',artist:$('#rightsArtist')?.value||''})});
    const existing=new Set(rightsCandidateRecords.map(rightsRecordKey));for(const r of data.results||[]){if(!existing.has(rightsRecordKey(r))){rightsCandidateRecords.push(r);existing.add(rightsRecordKey(r))}}
    $('#rightsProviderStatus').innerHTML=(data.providers||[]).map(p=>`<div class="workflow-note"><b>${esc(p.name||p.provider)}</b>: ${p.mode==='api'?'ricerca strutturata':'ricerca strutturata non configurata'}${p.message?` · ${esc(p.message)}`:''}${p.portal_url?` · <a href="${esc(p.portal_url)}" target="_blank" rel="noopener">Apri repertorio ufficiale</a>`:''}</div>`).join('');
    renderRightsCandidates();
  }catch(e){toast(e.message)}
}
function addManualRightsRecord(){
  const society=prompt('Società (es. SIAE o SOUNDREEF)','SIAE');if(!society)return;const title=prompt('Titolo originale / opera',$('#rightsOriginalTitle')?.value||$('#rightsTitle')?.value||'');if(!title)return;const authors=prompt('Autori / compositori',$('#rightsAuthors')?.value||'')||'';const performers=prompt('Interpreti',$('#rightsArtist')?.value||'')||'';const idType=prompt('Tipo identificativo (es. ISWC, IPI, WORK_ID)','ISWC')||'';const idValue=prompt('Valore identificativo','')||'';rightsCandidateRecords.push({uid:`${society.toUpperCase()}:manual:${Date.now()}`,society:society.toUpperCase(),title,original_title:title,authors:authors.split(/[,;]/).map(x=>x.trim()).filter(Boolean),performers:performers.split(/[,;]/).map(x=>x.trim()).filter(Boolean),publishers:[],identifiers:idType&&idValue?{[idType.toUpperCase()]:idValue}:{},source_url:''});renderRightsCandidates();
}
async function saveRightsSelection(){
  if(!current)return;
  const selected=$$('.rights-result-check:checked').map(x=>rightsCandidateRecords[Number(x.dataset.index)]).filter(Boolean);
  const societies=$$('.rights-provider-check:checked').map(x=>x.value);
  try{
    const d=await api(`/api/projects/${current.id}/rights-records`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({records:selected,societies})});
    current.rights_records=d.rights_records||selected;
    current.rights_societies=d.rights_societies||societies;
    markDirty(50);toast('Dati repertorio salvati');showProjectInfo();
  }catch(e){toast(e.message)}
}
function openKaraokeExport(){
  if(!current)return;
  if(!(current.lyrics||[]).length)return toast('L’export MP4 richiede lyrics sincronizzate');
  showUtilityModal('Esporta MP4 Karaoke',`<div class="stem-workflow export-settings">
    <div class="workflow-note">Il video usa l’audio completo del progetto e le lyrics sincronizzate. Quando sono disponibili timestamp parola-per-parola, il testo viene evidenziato in stile karaoke.</div>
    <label class="workflow-check"><input id="karaokeIncludeChords" type="checkbox" ${(current.chords||[]).length?'checked':''} ${(current.chords||[]).length?'':'disabled'}> Mostra anche i chords sincronizzati sopra alle lyrics</label>
    <label class="workflow-field"><span>Background opzionale</span><input id="exportKaraokeBackground" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"></label>
    <div class="workflow-note">Senza immagine verrà usato uno sfondo nero. L’immagine viene adattata a 1920×1080 senza deformazioni.</div>
    <div class="utility-actions"><button class="utility-btn primary" onclick="startKaraokeExport()">Esporta MP4</button><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div>
  </div>`);
}
let karaokeExportPending=false;
async function startKaraokeExport(){
  if(karaokeExportPending)return toast('Export MP4 già in corso…');
  if(!current||(current.lyrics||[]).length)return toast('L’export MP4 richiede lyrics sincronizzate');
  const fd=new FormData(),bg=$('#exportKaraokeBackground')?.files?.[0];if(bg)fd.append('background',bg);
  let nativeOutputPath='';
  try{
    karaokeExportPending=true;
    if(currentUser?.native_single_user&&window.pywebview?.api?.choose_export_save_path){
      const chosen=await window.pywebview.api.choose_export_save_path((current.title||'karaoke').replace(/[^A-Za-z0-9._ -]+/g,'_'),'mp4');
      if(!chosen?.ok){karaokeExportPending=false;return}
      nativeOutputPath=chosen.path||'';
    }
    showMediaProgress('Export MP4 Karaoke',2,'Preparazione audio e sottotitoli karaoke');
    await new Promise(requestAnimationFrame);
    await flushAutosave();
    const includeChords=!!$('#karaokeIncludeChords')?.checked;
    const job=await api(`/api/projects/${current.id}/karaoke-export-jobs?include_chords=${includeChords}`,{method:'POST',body:fd});
    showMediaProgress('Export MP4 Karaoke',job.progress,job.message);
    pollMediaJob(job.id,'Export MP4 Karaoke',async completed=>{
      const result=completed.result||{};
      const filename=result.filename||'karaoke.mp4';
      if(isMobileClient())mobileSaveRemoteFile(result.download_url,filename,'video/mp4',false);
      else await downloadWithProgress(result.download_url,filename,'Export MP4 Karaoke',false,'video/mp4',nativeOutputPath);
      toast('MP4 karaoke esportato');
    },()=>{karaokeExportPending=false},null,true);
  }catch(e){karaokeExportPending=false;setMobileBusy(false);toast('Export MP4 fallito: '+e.message)}
}
async function recalculateBpmFromTrack(trackId){
  if(!current)return;const track=trackById(trackId);if(!track)return;
  showMediaProgress('Ricalcolo BPM',10,`Analisi ritmica di ${track.name}…`);
  try{const result=await api(`/api/projects/${current.id}/tracks/${trackId}/estimate-bpm`,{method:'POST'});current.bpm=Number(result.bpm);current.base_bpm=Number(result.bpm);current.original_bpm=Number(result.bpm);render();markDirty(50);$('#utilityBackdrop')?.classList.add('hidden');if(result.time_signature)current.time_signature=result.time_signature;toast(`BPM ricalcolati da ${track.name}: ${formatProjectBpm(result.bpm)} · ${current.time_signature||'4/4'}`)}catch(e){$('#utilityBackdrop')?.classList.add('hidden');toast('Ricalcolo BPM: '+e.message)}
}
function lyricsTimingIssueText(issue, lines) {
  const line = lines[issue.lineIndex];
  const word = issue.wordIndex == null ? null : line?.words?.[issue.wordIndex];
  const time = value => Number.isFinite(value) ? timedEditorTime(value) : '—';
  const prefix = word
    ? `${tr('Word', 'Parola')} ${issue.wordIndex + 1} “${word.text || ''}” (${time(issue.start)} – ${time(issue.end)}). `
    : '';
  const other = issue.otherLineIndex == null ? '' : String(issue.otherLineIndex + 1);
  const limit = time(issue.limit);
  const messages = {
    line_start: tr('Invalid line start.', 'Inizio della riga non valido.'),
    line_duration: tr('The line end must follow its start.', 'La fine della riga deve seguire il suo inizio.'),
    line_after_audio: tr(`The line starts at or after the audio end (${limit}).`, `La riga inizia alla fine dell’audio o oltre (${limit}).`),
    line_duplicate: tr(`Same start as line ${other}.`, `Inizio coincidente con la riga ${other}.`),
    line_precision: tr(`Too close to line ${other} for the MTA 10 ms clock.`, `Troppo vicina alla riga ${other} per la risoluzione MTA di 10 ms.`),
    word_duration: tr('Invalid duration or zero duration on the MTA 10 ms clock.', 'Durata non valida o nulla con la risoluzione MTA di 10 ms.'),
    word_before_line: tr(`Starts before the line (${limit}).`, `Inizia prima della riga (${limit}).`),
    word_overlap: tr(`Overlaps word ${Number(issue.previousWordIndex) + 1}, ending at ${limit}.`, `Si sovrappone alla parola ${Number(issue.previousWordIndex) + 1}, che termina a ${limit}.`),
    word_after_line: tr(`Ends after the line end (${limit}).`, `Termina oltre la fine della riga (${limit}).`),
    word_after_next_line: tr(`Ends after the MTA boundary of line ${other} (${limit}).`, `Termina oltre il limite MTA della riga ${other} (${limit}).`),
    word_after_audio: tr(`Ends after the audio (${limit}).`, `Termina oltre la fine dell’audio (${limit}).`),
    syllable_timing: tr(`Syllable ${Number(issue.syllableIndex) + 1} has invalid or overlapping timing, or exceeds the word.`, `La sillaba ${Number(issue.syllableIndex) + 1} ha tempi non validi, sovrapposti o oltre la parola.`),
  };
  return prefix + (messages[issue.code] || issue.code);
}

function lyricsTimingWarningHtml(issues, lines, editor = 'timed') {
  if (!issues.length) return '';
  const messages = issues.map(issue => lyricsTimingIssueText(issue, lines));
  const items = issues.map((issue, index) => `<li><span>${esc(messages[index])}</span><button type="button" class="utility-btn secondary lyrics-timing-fix" data-timing-fix onclick="event.stopPropagation();fixLyricsTimingIssue('${editor}',${issue.lineIndex},${issue.wordIndex ?? 'null'},'${issue.code}',${issue.syllableIndex ?? 'null'})">${tr('Fix', 'Correggi')}</button></li>`).join('');
  return `<details class="lyrics-timing-warning"><summary title="${esc(messages.join('\n'))}">⚠ ${tr('Timing problems', 'Problemi di sincronizzazione')} (${issues.length})</summary><ul>${items}</ul></details>`;
}

function timedLyricsTimingState() {
  const rows = [...document.querySelectorAll('#timedEditorRows .timed-editor-row')];
  const lines = rows.map(row => {
    const rawIndex = row.dataset.originalIndex;
    const original = row._lyricsTimingDraft || (rawIndex === '' ? null : current?.lyrics?.[Number(rawIndex)]);
    const endRaw = String(row.querySelector('.timed-end')?.value || '').trim();
    return MtaLyricsTiming.previewLine(original, timedRowStart(row), endRaw ? timedRowEnd(row) : null,
      String(row.querySelector('.timed-value')?.value || '').trim());
  });
  return {rows, lines};
}

function fixLyricsTimingIssue(editor, lineIndex, wordIndex, code, syllableIndex = null) {
  return applyLyricsTimingRepair(editor, {lineIndex, wordIndex, code, syllableIndex});
}

function applyLyricsTimingRepair(editor, selected = null) {
  const combined = editor === 'combined';
  const state = combined ? {lines: editorDraftLyrics()} : timedLyricsTimingState();
  const result = MtaLyricsTiming.repair(state.lines, projectDurationMs(), current?.merish_lyric_highlight, selected);
  if (!result.ok) {
    const line = Number(result.reason.lineIndex) + 1;
    toast(tr(`Line ${line}: not enough time for words or syllables at 10 ms resolution. Adjust the line boundaries or neighbouring timings.`,
      `Riga ${line}: spazio insufficiente per parole o sillabe con risoluzione di 10 ms. Modifica i limiti della riga o i tempi vicini.`));
    return false;
  }
  if (!result.changedLines.length) return true;
  if (combined) lcCommitHistory();
  result.changedLines.forEach(index => {
    const before = state.lines[index];
    const after = result.lines[index];
    const draft = JSON.parse(JSON.stringify(before));
    ensureEventSnapshot(draft);
    draft.time_ms = after.time_ms;
    draft.end_ms = after.end_ms;
    draft.words = after.words;
    if (combined) {
      if (before.time_ms !== after.time_ms && state.lines.filter(line => line.time_ms === before.time_ms).length === 1) {
        updateLyricsLineAnchors(before.time_ms, after.time_ms);
      }
      lyricsChordsEditorLyricsDraft[index] = draft;
    } else {
      const row = state.rows[index];
      row._lyricsTimingDraft = draft;
      row.querySelector('.timed-start').value = timedEditorTime(draft.time_ms);
      row.querySelector('.timed-end').value = draft.end_ms == null ? '' : timedEditorTime(draft.end_ms);
    }
  });
  if (combined) refreshLyricsChordsEditor();
  else refreshTimedLyricsTimingWarnings();
  toast(tr('Timing corrected in the editor draft. Save to apply.', 'Tempi corretti nella bozza dell’editor. Premi Salva per applicare.'));
  return true;
}


function refreshTimedLyricsTimingWarnings() {
  if (document.querySelector('.timed-editor')?.dataset.kind !== 'lyrics') return;
  const {rows, lines} = timedLyricsTimingState();
  const issues = MtaLyricsTiming.issues(lines, projectDurationMs(), current?.merish_lyric_highlight);
  const byLine = new Map();
  issues.forEach(issue => {
    if (!byLine.has(issue.lineIndex)) byLine.set(issue.lineIndex, []);
    byLine.get(issue.lineIndex).push(issue);
  });
  rows.forEach((row, index) => {
    const warnings = byLine.get(index) || [];
    row.classList.toggle('lyrics-timing-problem', warnings.length > 0);
    const host = row.querySelector('.timed-timing-warning');
    if (host) host.innerHTML = lyricsTimingWarningHtml(warnings, lines);
  });
  const summary = document.getElementById('lyricsTimingSummary');
  if (summary) {
    summary.hidden = !issues.length;
    const fixAll = document.getElementById('lyricsTimingFixAll');
    if (fixAll) fixAll.hidden = !issues.length;
    summary.textContent = `⚠ ${tr('Lyrics timing problems in', 'Problemi di sincronizzazione lyrics in')} ${byLine.size} ${tr('line(s). Open the warning on each row for word numbers and times.', 'righe. Apri l’avviso sulla riga per vedere parole e tempi da correggere.')}`;
  }
}

function timedEditorConfig(kind){return {lyrics:{key:'text',label:'Lyrics',end:true,valueLabel:'Testo'},chords:{key:'chord',label:'Chords',end:true,valueLabel:'Accordo'},markers:{key:'label',label:'Markers',end:true,valueLabel:'Etichetta'}}[kind]||null}
function timedEditorTime(ms){const n=Math.max(0,Number(ms)||0),m=Math.floor(n/60000),s=(n%60000)/1000;return `${m}:${s.toFixed(3).padStart(6,'0')}`}
function shiftTimedEditorRows(){
  const raw=prompt(tr('Delay in milliseconds (negative advances)','Delay in millisecondi (negativo anticipa)'),'0');if(raw===null)return;
  const delta=Number(raw.trim());if(!/^[+-]?\d+$/.test(raw.trim())||!Number.isSafeInteger(delta)||Math.abs(delta)>86400000)return toast('Delay non valido');
  const fields=[];for(const row of document.querySelectorAll('#timedEditorRows .timed-editor-row')){for(const input of row.querySelectorAll('.timed-start,.timed-end')){if(!input.value.trim())continue;const value=parseTimedEditorTime(input.value);if(!Number.isFinite(value)||value+delta<0||value+delta>86400000)return toast('Delay fuori dall’intervallo del progetto');fields.push([input,value+delta])}if(document.querySelector('.timed-editor')?.dataset.kind==='lyrics'&&row.dataset.originalIndex!==''){const line=current.lyrics?.[Number(row.dataset.originalIndex)],start=timedRowStart(row),shift=start+delta-Number(line?.time_ms||0);if(line&&(line.words||[]).some(w=>Number(w.start_ms)+shift<0||Number(w.end_ms)+shift<0||(w.syllables||[]).some(x=>Number(x.start_ms)+shift<0||Number(x.end_ms)+shift<0)))return toast('Delay fuori dall’intervallo del progetto')}}
  for(const [input,value] of fields)input.value=timedEditorTime(value);
  refreshTimedLyricsTimingWarnings();
}
function shiftTimedLyricsAnchors(old, updated, repairs = []) {
  const moves = new Map();
  const delta = old.length && old.length === updated.length ? Number(updated[0].time_ms) - Number(old[0].time_ms) : 0;
  if (delta && old.every((line, index) => Number(updated[index].time_ms) - Number(line.time_ms) === delta)) {
    old.forEach(line => moves.set(Number(line.time_ms), Number(line.time_ms) + delta));
  } else {
    repairs.forEach(move => {
      if (move.from !== move.to && old.filter(line => Number(line.time_ms) === move.from).length === 1) moves.set(move.from, move.to);
    });
  }
  for (const [events, field, manual] of [[current.chords || [], 'anchor_line_time_ms', 'manual_anchor'],
    [current.markers || [], 'anchor_lyric_time_ms', 'manual_lyric_anchor']]) {
    events.forEach(event => {
      if (event[manual] && event[field] != null && moves.has(Number(event[field]))) {
        ensureEventSnapshot(event);
        event[field] = moves.get(Number(event[field]));
      }
    });
  }
}

function parseTimedEditorTime(value){const raw=String(value??'').trim();if(!raw)return 0;if(raw.includes(':')){const parts=raw.split(':').map(x=>x.trim());if(parts.length===2){const m=Number(parts[0]),s=Number(parts[1]);if(Number.isFinite(m)&&Number.isFinite(s)&&m>=0&&s>=0)return Math.max(0,Math.round((m*60+s)*1000))}if(parts.length===3){const h=Number(parts[0]),m=Number(parts[1]),s=Number(parts[2]);if([h,m,s].every(Number.isFinite)&&h>=0&&m>=0&&s>=0)return Math.max(0,Math.round((h*3600+m*60+s)*1000))}}const seconds=Number(raw.replace(',','.'));return Number.isFinite(seconds)&&seconds>=0?Math.round(seconds*1000):NaN}
function timedEditorRow(kind,item={},idx=0,originalIndex=null){const cfg=timedEditorConfig(kind),start=timedEditorTime(item.time_ms||0),end=cfg.end?(item.end_ms==null?'':timedEditorTime(item.end_ms)):'';const original=originalIndex==null?'':String(originalIndex);const split=(kind==='lyrics'||kind==='chords'||kind==='markers')?`<button class="timed-row-action" type="button" onclick="splitTimedEditorRow(this,'${kind}')" title="Dividi riga">Dividi</button>`:'';return `<tr class="timed-editor-row" data-index="${idx}" data-original-index="${original}"><td class="timed-editor-index">${idx+1}</td><td><input class="timed-start" value="${esc(start)}" inputmode="decimal" aria-label="Tempo iniziale" oncontextmenu="return openTimedTimestampMenu(event,this,'start')"></td>${cfg.end?`<td><input class="timed-end" value="${esc(end)}" inputmode="decimal" placeholder="auto" aria-label="Tempo finale" oncontextmenu="return openTimedTimestampMenu(event,this,'end')"></td>`:''}<td class="timed-editor-value ${kind==='lyrics'&&String(item[cfg.key]||'').length>=40?'lyrics-too-long':''}"><textarea class="timed-value" rows="2" oninput="this.parentElement.classList.toggle('lyrics-too-long',${kind==='lyrics'} &amp;&amp; this.value.length>=40)" aria-label="${esc(cfg.valueLabel)}">${esc(item[cfg.key]||'')}</textarea>${kind==='lyrics'?'<small class="lyrics-long-warning">⚠ Riga lyrics lunga: dividila</small><div class="timed-timing-warning"></div>':''}</td><td class="timed-row-actions"><button class="timed-row-action" type="button" onclick="insertTimedEditorRow(this,'${kind}','above')" title="Inserisci riga sopra">＋ sopra</button><button class="timed-row-action" type="button" onclick="insertTimedEditorRow(this,'${kind}','below')" title="Inserisci riga sotto">＋ sotto</button>${split}<button class="timed-row-delete" type="button" onclick="removeTimedEditorRow(this)" title="Elimina riga">Elimina</button></td></tr>`}
function renumberTimedEditorRows(){document.querySelectorAll('#timedEditorRows .timed-editor-row').forEach((row,i)=>{row.dataset.index=String(i);const cell=row.querySelector('.timed-editor-index');if(cell)cell.textContent=String(i+1)});refreshTimedLyricsTimingWarnings()}
function timedRowStart(row){return parseTimedEditorTime(row?.querySelector('.timed-start')?.value)}
function timedRowEnd(row){const raw=String(row?.querySelector('.timed-end')?.value||'').trim();return raw?parseTimedEditorTime(raw):NaN}
function suggestedTimedRow(kind,row,where){const cfg=timedEditorConfig(kind),prev=where==='above'?row?.previousElementSibling:row,next=where==='above'?row:row?.nextElementSibling;const prevStart=timedRowStart(prev),prevEnd=timedRowEnd(prev),nextStart=timedRowStart(next);let left=Number.isFinite(prevEnd)?prevEnd:(Number.isFinite(prevStart)?prevStart:0),right=Number.isFinite(nextStart)?nextStart:left+2000;if(right<left)right=left+1000;let start=Math.max(0,Math.round((left+right)/2));if(where==='above'&&!prev)start=Math.max(0,Number.isFinite(nextStart)?nextStart-1000:0);if(where==='below'&&!next)start=Math.max(0,Number.isFinite(prevEnd)?prevEnd:(Number.isFinite(prevStart)?prevStart+1000:0));const item={time_ms:start};if(cfg?.end)item.end_ms=Number.isFinite(nextStart)&&nextStart>start?nextStart:start+1000;return item}
function insertTimedEditorRow(button,kind,where='below'){const row=button?.closest('.timed-editor-row'),body=$('#timedEditorRows');if(!row||!body)return;const item=suggestedTimedRow(kind,row,where),html=timedEditorRow(kind,item,0,null);if(where==='above')row.insertAdjacentHTML('beforebegin',html);else row.insertAdjacentHTML('afterend',html);renumberTimedEditorRows();const inserted=where==='above'?row.previousElementSibling:row.nextElementSibling;inserted?.querySelector('.timed-value')?.focus();inserted?.scrollIntoView({block:'nearest'})}
function addTimedEditorRow(kind){const body=$('#timedEditorRows');if(!body)return;if(body.lastElementChild){const fake=body.lastElementChild.querySelector('.timed-row-action');if(fake)return insertTimedEditorRow(fake,kind,'below')}body.insertAdjacentHTML('beforeend',timedEditorRow(kind,{time_ms:0},0,null));renumberTimedEditorRows();body.lastElementChild?.querySelector('.timed-value')?.focus()}
function reconcileTimedTimestamp(input,edge){
  const row=input?.closest('.timed-editor-row');if(!row)return false;
  const neighbor=edge==='start'?row.previousElementSibling:row.nextElementSibling;
  if(!neighbor||!neighbor.classList?.contains('timed-editor-row')){toast(edge==='start'?'Nessuna riga precedente':'Nessuna riga successiva');return false}
  const value=edge==='start'?timedRowEnd(neighbor):timedRowStart(neighbor);
  if(!Number.isFinite(value)){toast(edge==='start'?'Fine della riga precedente non definita':'Inizio della riga successiva non valido');return false}
  if(edge==='start'){
    const ownEnd=timedRowEnd(row);if(Number.isFinite(ownEnd)&&value>ownEnd){toast('La fine della riga è precedente al nuovo inizio');return false}
  }else{const ownStart=timedRowStart(row);if(Number.isFinite(ownStart)&&value<ownStart){toast('Il nuovo termine precede l’inizio della riga');return false}}
  input.value=timedEditorTime(value);input.dispatchEvent(new Event('change',{bubbles:true}));return true
}
function openTimedTimestampMenu(event,input,edge){
  event.preventDefault();event.stopPropagation();document.getElementById('timedTimestampContextMenu')?.remove();
  const menu=document.createElement('div');menu.id='timedTimestampContextMenu';menu.className='lc-context-menu';
  const button=document.createElement('button');button.type='button';button.textContent=tr('Reconcile timestamp','Riconcilia timestamp');button.setAttribute('role','menuitem');
  menu.appendChild(button);document.body.appendChild(menu);
  const x=Math.max(8,Math.min(event.clientX,window.innerWidth-menu.offsetWidth-8));
  const y=Math.max(8,Math.min(event.clientY,window.innerHeight-menu.offsetHeight-8));menu.style.left=`${x}px`;menu.style.top=`${y}px`;
  button.addEventListener('click',()=>{reconcileTimedTimestamp(input,edge);menu.remove()});
  const dismiss=e=>{if(!menu.contains(e.target)){menu.remove();document.removeEventListener('pointerdown',dismiss,true)}};
  setTimeout(()=>document.addEventListener('pointerdown',dismiss,true),0);return false
}
function splitTimedEditorRow(button,kind){
  const cfg=timedEditorConfig(kind);if(!cfg)return;const row=button?.closest('.timed-editor-row');if(!row)return;
  const start=timedRowStart(row),rawEnd=timedRowEnd(row),nextStart=timedRowStart(row.nextElementSibling);
  if(!Number.isFinite(start))return toast('Tempo iniziale non valido');
  let end=Number.isFinite(rawEnd)?rawEnd:(Number.isFinite(nextStart)&&nextStart>start?nextStart:start+2000);
  if(end<=start)return toast('La durata della riga deve essere positiva');
  if(kind==='lyrics'){
    const text=row.querySelector('.timed-value')?.value||'',chunks=splitImportedLyrics([{time_ms:start,end_ms:end,text,words:[]}]);
    if(chunks.length>1){row.querySelector('.timed-value').value=chunks[0].text;row.querySelector('.timed-start').value=timedEditorTime(chunks[0].time_ms);if(row.querySelector('.timed-end'))row.querySelector('.timed-end').value=timedEditorTime(chunks[0].end_ms);row.querySelector('.timed-editor-value')?.classList.remove('lyrics-too-long');row.insertAdjacentHTML('afterend',chunks.slice(1).map(x=>timedEditorRow(kind,x,0,null)).join(''));renumberTimedEditorRows();return}
  }
  const middle=start+Math.floor((end-start)/2);if(middle<=start||middle>=end)return toast('Intervallo troppo breve da dividere');
  const endInput=row.querySelector('.timed-end');if(endInput)endInput.value=timedEditorTime(middle);
  row.insertAdjacentHTML('afterend',timedEditorRow(kind,{time_ms:middle,end_ms:end,[cfg.key]:''},0,null));
  renumberTimedEditorRows();const inserted=row.nextElementSibling;inserted?.querySelector('.timed-value')?.focus();inserted?.scrollIntoView({block:'nearest'})
}
function removeTimedEditorRow(button){const row=button?.closest('.timed-editor-row');if(!row)return;const value=String(row.querySelector('.timed-value')?.value||'').trim();if(value&&!window.confirm('Eliminare questa riga? La modifica sarà applicata solo premendo Salva.'))return;row.remove();renumberTimedEditorRows()}
function saveTimedEditor(kind){if(!current)return;const cfg=timedEditorConfig(kind);if(!cfg)return;const old=current[kind]||[],out=[],timingRepairs=[];for(const [i,row] of [...document.querySelectorAll('#timedEditorRows .timed-editor-row')].entries()){const start=parseTimedEditorTime(row.querySelector('.timed-start')?.value);if(!Number.isFinite(start))return toast(`Tempo non valido alla riga ${i+1}`);let end=null;if(cfg.end){const raw=String(row.querySelector('.timed-end')?.value||'').trim();if(raw){end=parseTimedEditorTime(raw);if(!Number.isFinite(end)||end<start)return toast(`Tempo finale non valido alla riga ${i+1}`)}}const value=String(row.querySelector('.timed-value')?.value||'').trim();if(!value)continue;const item={...(row._lyricsTimingDraft||((String(row.dataset.originalIndex||'').trim()!==''&&Number.isInteger(Number(row.dataset.originalIndex))&&Number(row.dataset.originalIndex)>=0)?(old[Number(row.dataset.originalIndex)]||{}):{})),time_ms:start,[cfg.key]:value};if(cfg.end)item.end_ms=end;const originalIndex=Number(row.dataset.originalIndex),prev=row._lyricsTimingDraft||(Number.isInteger(originalIndex)&&originalIndex>=0?old[originalIndex]:null);if(kind==='lyrics'&&row._lyricsTimingDraft&&String(row.dataset.originalIndex||'').trim()!==''&&old[originalIndex])timingRepairs.push({from:Number(old[originalIndex].time_ms),to:start});if(kind==='lyrics'&&prev&&String(prev.text||'')===value){const delta=start-Number(prev.time_ms),sameEnd=prev.end_ms==null?end==null:end!=null&&end-Number(prev.end_ms)===delta;const words=JSON.parse(JSON.stringify(prev.words||[]));if(sameEnd&&words.every(w=>Number(w.start_ms)+delta>=0&&Number(w.end_ms)+delta>=0&&(w.syllables||[]).every(x=>Number(x.start_ms)+delta>=0&&Number(x.end_ms)+delta>=0))){for(const w of words){w.start_ms+=delta;w.end_ms+=delta;for(const x of w.syllables||[]){x.start_ms+=delta;x.end_ms+=delta}}item.words=words}else item.words=[]}else if(kind==='lyrics')item.words=[];out.push(item)}out.sort((a,b)=>a.time_ms-b.time_ms);if(kind==='lyrics')shiftTimedLyricsAnchors(old,out,timingRepairs);current[kind]=out;render();markDirty(50);closeUtilityModal();toast(`${cfg.label} aggiornati`)}
function focusTimedEditorAtTimeline(){const rows=[...document.querySelectorAll('#timedEditorRows .timed-editor-row')];if(!rows.length)return;const targetMs=Math.max(0,Number(playCursorMs||0));let best=null,bestDistance=Infinity;for(const row of rows){const ms=parseTimedEditorTime(row.querySelector('.timed-start')?.value);if(!Number.isFinite(ms))continue;const distance=Math.abs(ms-targetMs);if(distance<bestDistance){bestDistance=distance;best=row}}if(!best)return;rows.forEach(row=>row.classList.remove('timed-current-row'));best.classList.add('timed-current-row');requestAnimationFrame(()=>best.scrollIntoView({block:'center',inline:'nearest'}))}
function editTimed(kind){if(!current)return;const cfg=timedEditorConfig(kind);if(!cfg)return;const rows=(current[kind]||[]).map((item,i)=>timedEditorRow(kind,item,i,i)).join('');showUtilityModal(`Edit ${cfg.label}`,`<div class="timed-editor" data-kind="${kind}"><div class="timed-editor-toolbar"><p>Modifica separatamente i tempi e ${kind==='lyrics'?'il testo':'il valore'}. I tempi accettano <code>mm:ss.mmm</code> oppure secondi. Usa <b>+ sopra</b>/<b>+ sotto</b> per inserire righe in qualsiasi punto oppure <b>Dividi</b> per spezzare temporalmente un segmento. Click destro sui timecode: <b>Riconcilia timestamp</b>.</p><button class="utility-btn secondary timed-add-bottom" type="button" onclick="addTimedEditorRow('${kind}')">＋ Aggiungi in fondo</button>${kind==='lyrics'||kind==='chords'?`<button class="utility-btn secondary" type="button" onclick="shiftTimedEditorRows()">Delay ${cfg.label} (ms)</button>`:''}</div>${kind==='lyrics'?'<div id="lyricsTimingSummary" class="lyrics-timing-summary" role="status" aria-live="polite" hidden></div><button id="lyricsTimingFixAll" class="utility-btn secondary" type="button" onclick="applyLyricsTimingRepair(\'timed\')" hidden>'+tr('Fix all','Correggi tutti')+'</button>':''}<div class="timed-editor-table-wrap"><table class="timed-editor-table"><thead><tr><th>#</th><th>Inizio</th>${cfg.end?'<th>Fine</th>':''}<th>${esc(cfg.valueLabel)}</th><th>Azioni</th></tr></thead><tbody id="timedEditorRows" oninput="refreshTimedLyricsTimingWarnings()" onchange="refreshTimedLyricsTimingWarnings()">${rows||timedEditorRow(kind,{time_ms:0},0,null)}</tbody></table></div>${kind==='lyrics'?'<p class="hint">Le righe possono essere inserite, divise o eliminate prima di Salva. Se modifichi testo o timing di una riga, il timing parola-per-parola di quella sola riga viene rimosso per evitare un karaoke incoerente.</p>':kind==='chords'?'<p class="hint">Gli accordi possono essere inseriti, divisi o eliminati prima di Salva. Dividi crea un nuovo punto accordo a metà dell’intervallo corrente.</p>':''}<div class="utility-actions timed-editor-actions"><button class="utility-btn primary" type="button" onclick="saveTimedEditor('${kind}')">Salva</button><button class="utility-btn secondary" type="button" onclick="closeUtilityModal()">Annulla</button></div></div>`);document.querySelector('.utility-modal')?.classList.add('timed-editor-modal');refreshTimedLyricsTimingWarnings();requestAnimationFrame(focusTimedEditorAtTimeline)}




window.addEventListener('pointerdown',e=>{
  const menu=$('#trackContextMenu');
  if(menu&&!menu.contains(e.target))closeTrackContextMenu();
});
window.addEventListener('keydown',e=>{
  if(timelineMediaBusy){e.preventDefault();e.stopPropagation();return}
  if(handleBounceShortcut(e)||handleGeneratedTrackShortcut(e))return;
  if(e.target?.closest?.('.gain-knob')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','0'].includes(e.key))return;
  const target=e.target;
  const editable=target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement||target instanceof HTMLSelectElement||target?.isContentEditable;
  if((e.ctrlKey||e.metaKey)&&!e.altKey){
    // Preserve native editing shortcuts (Cmd/Ctrl+C/X/V/A/Z) inside form fields,
    // including the YouTube URL/name inputs. Outside fields they remain DAW shortcuts.
    if(editable)return;
    const key=e.key.toLowerCase();if(key==='a'&&!e.shiftKey&&current&&!target?.closest?.('[role="dialog"],dialog,.utility-modal,.utility-backdrop')){e.preventDefault();closeTrackContextMenu();if(target?.closest?.('#timelinePane'))selectAllTimelineSegments();else selectAllTracks();return}if(key==='z'){e.preventDefault();if(e.shiftKey)redoEdit();else undoEdit();return}if(key==='y'){e.preventDefault();redoEdit();return}if(key==='x'){e.preventDefault();cutTimelineSelection();return}if(key==='c'){e.preventDefault();copyTimelineSelection();return}if(key==='v'){e.preventDefault();pasteTimelineSelection();return}if(key==='s'){e.preventDefault();save();return}
  }
  if(!editable&&current&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&timelineTool==='select'&&selectedSegmentItems().length&&target?.closest?.('#timelinePane')&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();const first=selectedSegmentItems()[0],amount=e.shiftKey?10:(current.timeline_snap&&current.timeline_snap!=='off'?MtaTimelineRules.step(current,Math.max(0,MtaTimelineRules.start(first.track,first.clip))):100);moveSelectedSegments((e.key==='ArrowRight'?1:-1)*amount,null,e.shiftKey);return}
  if(!editable&&current&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')&&(document.activeElement?.closest?.('#timelinePane')||document.activeElement?.closest?.('#timeline')||document.activeElement?.closest?.('.timeline')||document.activeElement===document.body)){e.preventDefault();const increment=e.shiftKey?100:Math.max(1,Math.round(4/Math.max(0.01,pxPerSec)*1000));goToTimestamp(playCursorMs+(e.key==='ArrowRight'?increment:-increment));return}
  if(!editable&&current&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&(e.key==='Delete'||e.key==='Backspace')&&selectedSegmentItems().length&&target?.closest?.('#timelinePane')){e.preventDefault();e.stopPropagation();editSelectedSegments('remove');return}
  if(e.key==='Escape'){closeTrackContextMenu();return}
  if(!editable&&current&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!e.repeat&&e.key.toLowerCase()==='s'&&!target?.closest?.('[role="dialog"],dialog,.utility-modal,.utility-backdrop')&&!document.querySelector('.utility-backdrop:not(.hidden)')){e.preventDefault();e.stopPropagation();splitSelectedTracksAt(playCursorMs);return}
  if(!editable&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&(e.key==='Backspace'||e.key==='Delete')&&timelineChordSelectedIndices.size){e.preventDefault();e.stopPropagation();deleteSelectedTimelineChords();return}
  if(!editable&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!e.repeat&&e.key.toLowerCase()==='m'&&current){e.preventDefault();e.stopPropagation();void addTimelineMarkerAtPlayhead();return}
  if(!editable&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!e.repeat&&e.key.toLowerCase()==='c'&&current?.show_chords_playback){e.preventDefault();e.stopPropagation();openAddTimelineChordDialog();return}

  if(!(e.code==='Space'||e.key===' '||e.key==='Spacebar'))return;
  if(editable)return;
  if(e.repeat)return;e.preventDefault();e.stopPropagation();
  if(playbackBuffering)window.stopPlayback();else void window.togglePlayback();
},true);

$('#mtafile').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  let nativeProjectPath=null;
  try{
    if(currentUser?.native_single_user){
      const bridge=await waitForNativeApi();
      if(!bridge?.choose_project_save_path){
        toast('Bridge nativo non disponibile: impossibile scegliere dove salvare il progetto importato.');
        return;
      }
      const suggested=(f.name||'progetto').replace(/\.(mta|mta8|mta16)$/i,'')||'progetto';
      const chosen=await bridge.choose_project_save_path(suggested);
      if(!chosen?.ok)return;
      nativeProjectPath=chosen.path;
    }
    const fd=new FormData();fd.append('file',f);
    showMediaProgress('Import MTA',1,'Preparazione upload');
    const job=await uploadWithProgress('/api/import-jobs',fd,'Import MTA');
    showMediaProgress('Import MTA',job.progress,job.message);
    pollMediaJob(job.id,'Import MTA',async completed=>{
      const projectId=completed.result.project_id;
      if(nativeProjectPath){
        const bridge=await waitForNativeApi();
        if(!bridge?.bind_project_path)throw new Error('Bridge nativo non disponibile durante il salvataggio del progetto importato');
        await bridge.bind_project_path(projectId,nativeProjectPath);
      }
      current=await api(`/api/projects/${projectId}`);
      selectedTrackId=current.tracks[0]?.id||null;
      render();await refresh();
      $('#utilityBackdrop').classList.add('hidden');
      toast(nativeProjectPath
        ?`MTA importato · ${completed.result.track_count} tracce · progetto salvato in ${nativeProjectPath}`
        :`MTA importato · ${completed.result.track_count} tracce`);
    });
  }catch(err){
    $('#utilityBackdrop').classList.add('hidden');
    toast('Import MTA fallito: '+err.message);
  }finally{
    e.target.value='';
  }
});
init();



function seSel(){if(!sampleEditor)return[0,0];const s=sampleEditor;let a=seClamp(Math.min(s.a,s.b)),b=seClamp(Math.max(s.a,s.b));if(b<=a){a=s.viewStart;b=s.viewEnd}return[a,b]}
function rememberSampleRange(event){if(event.button!==0||Math.abs(sel.b-sel.a)<=2)return;const lane=event.target.closest?.('.lane[data-track]'),id=lane?.dataset.track,pane=$('#timelinePane');if(!id||!pane||!selectedTrackIds().includes(id))return;const rect=pane.getBoundingClientRect(),time=(event.clientX-rect.left+pane.scrollLeft)/pxPerSec*1000;if(time>=Math.min(sel.a,sel.b)&&time<=Math.max(sel.a,sel.b))sampleEditorRangeHint={trackId:id,range:{...sel},at:performance.now()};else sampleEditorRangeHint=null}
function seScope(info,range){const rate=info.sample_rate,total=info.total_samples,offset=Number(info.timeline_offset_ms)||0;if(!range)return{start:0,end:total,restricted:false};const start=Math.max(0,Math.min(total,Math.round((Math.min(range.a,range.b)-offset)/1000*rate))),end=Math.max(0,Math.min(total,Math.round((Math.max(range.a,range.b)-offset)/1000*rate)));if(end<=start)throw Error(tr('The selected range contains no track audio','Il range selezionato non contiene audio della traccia'));return{start,end,restricted:true}}
function seInitialWindow(info,scope,width,zoom,leftMs){const span=Math.max(1,Math.min(scope.end-scope.start,Math.round(Math.max(1,width-64)/Math.max(1,zoom)*info.sample_rate))),wanted=scope.restricted?scope.start:Math.round((leftMs-(Number(info.timeline_offset_ms)||0))/1000*info.sample_rate),start=Math.max(scope.start,Math.min(scope.end-span,wanted));return{start,end:start+span}}
function seZoomValue(s){const max=s.scope.end-s.scope.start,min=Math.min(max,Math.max(1,Math.round(s.info.sample_rate*.004))),span=s.viewEnd-s.viewStart;return max<=min?100:Math.max(0,Math.min(100,100*(1-Math.log(span/min)/Math.log(max/min))))}
function seClamp(value,s=sampleEditor){return Math.max(s.scope.start,Math.min(s.scope.end,Math.round(Number(value)||0)))}
function seExtrema(s,a,b){a=Math.max(s.scope.start,Math.floor(a));b=Math.min(s.scope.end,Math.ceil(b));let lo=Infinity,hi=-Infinity;const e=s.env,spp=b-a;for(let channel=0;channel<s.buffer.numberOfChannels;channel++){const data=s.buffer.getChannelData(channel),scan=(start,end)=>{for(let i=start;i<end&&i<data.length;i++){lo=Math.min(lo,data[i]);hi=Math.max(hi,data[i])}};if(spp>=e.block*.75){const first=Math.ceil(a/e.block),last=Math.floor(b/e.block);if(first>=last)scan(a,b);else{scan(a,first*e.block);for(let i=first;i<last&&i<e.channels[channel].mn.length;i++){lo=Math.min(lo,e.channels[channel].mn[i]);hi=Math.max(hi,e.channels[channel].mx[i])}scan(last*e.block,b)}}else scan(a,b)}return Number.isFinite(lo)?{lo,hi}:{lo:0,hi:0}}
function seDefaults(effect,preset){if(effect==='gain')return{gain_db:0};if(effect==='pitch')return{semitones:0,cents:0};if(effect==='autotune')return{key:(current?.key||'C').split(/\s+/)[0]||'C',scale:/min/i.test(current?.key||'')?'minor':'major',strength:preset==='hard'?1:preset==='gentle'?.45:.75};if(effect==='normalizer'){const x={streaming:[-14,-1],broadcast:[-23,-2],music:[-12,-1],gentle:[-16,-1.5]}[preset]||[-14,-1];return{target_lufs:x[0],true_peak_db:x[1]}}if(effect==='maximizer'){const x={gentle:[1.5,-1],balanced:[3,-1],loud:[6,-.8],live:[2,-1.5]}[preset]||[3,-1];return{drive_db:x[0],ceiling_db:x[1]}}if(effect==='eq32')return{gains:Array(32).fill(0)};return{}}
function seEffectHtml(){const e=sampleEditor.effect,p=sampleEditor.preset,q=sampleEditor.params||seDefaults(e,p),presets=sampleEditor.info.presets[e]||[];let f='';if(e==='gain')f=`<div class="sample-param-grid"><label>Gain (dB)<input id="seGain" type="number" min="-60" max="24" step="0.1" value="${q.gain_db??0}" oninput="seParam()"></label></div>`;if(e==='pitch')f=`<div class="sample-param-grid"><label>Semitoni<input id="seSemi" type="number" min="-12" max="12" step="0.01" value="${q.semitones||0}" oninput="seParam()"></label><label>Centesimi<input id="seCents" type="number" min="-100" max="100" step="1" value="${q.cents||0}" oninput="seParam()"></label></div>`;if(e==='autotune')f=`<div class="sample-param-grid"><label>Tonalità<select id="seKey" onchange="seParam()">${['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].map(x=>`<option ${x===q.key?'selected':''}>${x}</option>`).join('')}</select></label><label>Scala<select id="seScale" onchange="seParam()"><option value="major" ${q.scale==='major'?'selected':''}>Major</option><option value="minor" ${q.scale==='minor'?'selected':''}>Minor</option></select></label><label>Strength<input id="seStrength" type="range" min="0" max="1" step="0.05" value="${q.strength??.75}" oninput="seParam()"></label></div>`;if(e==='normalizer')f=`<div class="sample-param-grid"><label>Target LUFS<input id="seLufs" type="number" min="-30" max="-5" step="0.5" value="${q.target_lufs??-14}" oninput="seParam()"></label><label>True Peak dB<input id="sePeak" type="number" min="-6" max="-.1" step=".1" value="${q.true_peak_db??-1}" oninput="seParam()"></label></div>`;if(e==='maximizer')f=`<div class="sample-param-grid"><label>Drive dB<input id="seDrive" type="number" min="0" max="12" step=".1" value="${q.drive_db??3}" oninput="seParam()"></label><label>Ceiling dB<input id="seCeil" type="number" min="-6" max="-.1" step=".1" value="${q.ceiling_db??-1}" oninput="seParam()"></label></div>`;if(e==='eq32'){const bands=sampleEditor.info.eq_bands,g=q.gains||Array(32).fill(0);f=`<div class="sample-eq32">${bands.map((x,i)=>`<label><span>${x>=1000?(x/1000)+'k':x}</span><input class="seEq" type="range" min="-18" max="18" step=".5" value="${g[i]||0}" oninput="seParam()"><em>${Number(g[i]||0).toFixed(1)}</em></label>`).join('')}</div>`}return `<div class="sample-effect-head"><label>Processore<select id="seEffect" onchange="seEffectChange(this.value)"><option value="gain" ${e==='gain'?'selected':''}>Amplifica / attenua (dB)</option><option value="pitch" ${e==='pitch'?'selected':''}>Pitch correction</option><option value="autotune" ${e==='autotune'?'selected':''}>Auto-Tune</option><option value="normalizer" ${e==='normalizer'?'selected':''}>Normalizer</option><option value="maximizer" ${e==='maximizer'?'selected':''}>Maximizer</option><option value="eq32" ${e==='eq32'?'selected':''}>EQ grafico 32 bande</option></select></label><label>Preset<select id="sePreset" onchange="sePresetChange(this.value)">${presets.map(x=>`<option ${x===p?'selected':''}>${x}</option>`).join('')}</select></label></div>${f}<div class="sample-effect-actions"><button onclick="sePlayOriginal()">A · Originale</button><button onclick="sePreview(false)">B · Preview</button><button class="accent" onclick="seApply()">Applica in-place</button><span id="seStatus" class="hint"></span></div>`}
function seEffectChange(v){sampleEditor.effect=v;sampleEditor.preset=(sampleEditor.info.presets[v]||[])[0]||'default';sampleEditor.params=seDefaults(v,sampleEditor.preset);$('#sampleFx').innerHTML=seEffectHtml();seSchedule()}
function sePresetChange(v){sampleEditor.preset=v;sampleEditor.params=seDefaults(sampleEditor.effect,v);$('#sampleFx').innerHTML=seEffectHtml();seSchedule()}
function seParam(){const e=sampleEditor.effect,p={};if(e==='gain')p.gain_db=Number($('#seGain')?.value??0);if(e==='pitch'){p.semitones=Number($('#seSemi')?.value||0);p.cents=Number($('#seCents')?.value||0)}if(e==='autotune'){p.key=$('#seKey')?.value||'C';p.scale=$('#seScale')?.value||'major';p.strength=Number($('#seStrength')?.value||.75)}if(e==='normalizer'){p.target_lufs=Number($('#seLufs')?.value||-14);p.true_peak_db=Number($('#sePeak')?.value||-1)}if(e==='maximizer'){p.drive_db=Number($('#seDrive')?.value||3);p.ceiling_db=Number($('#seCeil')?.value||-1)}if(e==='eq32')p.gains=$$('.seEq').map(x=>{const v=Number(x.value);x.parentElement.querySelector('em').textContent=v.toFixed(1);return v});sampleEditor.params=p;seSchedule()}
function seReq(){const[a,b]=seSel();return{effect:sampleEditor.effect,start_sample:a,end_sample:b,preset:sampleEditor.preset,params:sampleEditor.params||{}}}
function seSchedule(){clearTimeout(sampleEditorPreviewTimer);sampleEditorPreviewTimer=setTimeout(()=>sePreview(true),350)}
async function sePreview(auto=false){const source=sampleEditor;if(sampleEditorPreviewAbort)sampleEditorPreviewAbort.abort();sampleEditorPreviewAbort=new AbortController();const st=$('#seStatus');if(st)st.textContent='Rendering…';try{const r=await fetch(`/api/projects/${current.id}/tracks/${sampleEditor.trackId}/sample-editor/effect-preview`,{method:'POST',headers:{'content-type':'application/json','X-MTA-Request':'1'},body:JSON.stringify(seReq()),signal:sampleEditorPreviewAbort.signal});if(!r.ok)throw new Error(await r.text());const b=await r.blob();if(sampleEditor!==source)return;if(sampleEditor.preview)URL.revokeObjectURL(sampleEditor.preview);sampleEditor.preview=URL.createObjectURL(b);const a=$('#sampleAudio');if(a){a.src=sampleEditor.preview;if(!auto)await a.play().catch(()=>{})}if(st)st.textContent='Preview aggiornata'}catch(e){if(e.name!=='AbortError'&&st)st.textContent=e.message}}
function sePlayOriginal(){const a=$('#sampleAudio');if(a){const[start,end]=seSel();a.src=sampleEditor.info.audio_url+'?start_sample='+start+'&end_sample='+end+'&v='+Date.now();a.currentTime=0;a.play().catch(()=>{})}}
async function seCommit(path,body){
 if(sampleEditorBusy||!current||!sampleEditor)return;
 sampleEditorBusy=true;const projectId=current.id,trackId=sampleEditor.trackId;
 try{
  clearTimeout(autosaveTimer);autosaveTimer=null;
  while(autosaveBusy)await new Promise(resolve=>setTimeout(resolve,25));
  autosaveBusy=true;
  ensureSessionHistory();checkpointHistory();
  if(projectDirty){await persistCurrentProject(false);if(projectDirty)throw Error('Attendere il salvataggio delle modifiche in corso')}
  if(current?.id!==projectId||sampleEditor?.trackId!==trackId)return;
  const before=projectSnapshot();
  const result=await api(`/api/projects/${projectId}/tracks/${trackId}/sample-editor/${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(current?.id!==projectId||sampleEditor?.trackId!==trackId)return;
  if(path==='edit'&&body.action==='copy'){toast('Campioni copiati');return}
  current=result.project;
  // Keep newly published and original media reachable while project undo/redo
  // snapshots can still refer to either source.
  const known=new Set((before.clip_library||[]).map(item=>item.id));
  before.clip_library=[...(before.clip_library||[]),...(current.clip_library||[]).filter(item=>!known.has(item.id))];
  undoStack.push(before);if(undoStack.length>100)undoStack.shift();redoStack=[];
  projectDirty=false;persistedProjectSnapshot=projectSnapshot();lastHistoryState=projectSnapshot();
  render();updateEditActionState();await openSampleEditor(trackId,true);
  try{await syncNativeProjectFile(projectId,true)}catch(error){toast('Traccia aggiornata; sincronizzazione file nativo non riuscita: '+error.message);return}
  toast('Traccia aggiornata');
 }catch(error){toast('Editor waveform: '+error.message)}finally{
  autosaveBusy=false;sampleEditorBusy=false;
  if(autosaveQueued){autosaveQueued=false;markDirty(50)}
 }
}
async function seApply(){if(!confirm('Applicare il processing in-place alla selezione?'))return;await seCommit('effect-apply',seReq())}
async function seEdit(action){const[a,b]=seSel();if(['cut','delete'].includes(action)&&!confirm(action==='cut'?'Tagliare la selezione?':'Rimuovere la selezione?'))return;await seCommit('edit',{action,start_sample:a,end_sample:b,cursor_sample:seClamp(sampleEditor.cursor??a)})}
let trackMatchAnalyzedReference=null;
function invalidateTrackMatch(){trackMatchAnalyzedReference=null;const status=$('#matchStatus');if(status)status.textContent='Analizza la traccia di riferimento selezionata.'}
async function openTrackMatchDialog(trackId){
 trackMatchAnalyzedReference=null;
 const refs=(current?.tracks||[]).filter(t=>t.id!==trackId&&t.kind!=='midi');
 if(!refs.length)return toast('Aggiungi una traccia audio di riferimento');
 await openSampleEditor(trackId);
 if(!sampleEditor||sampleEditor.trackId!==trackId)return;
 const scope=sampleEditor.scope,opts=refs.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
 showUtilityModal('Allinea BPM e tonalità',`<div class="form-grid"><p>${scope.restricted?'Intervallo selezionato':'Traccia intera'} · ${tr('Analysis is an estimate: check the suggested values before applying.','Analisi indicativa: controlla i valori proposti prima di applicare.')}</p><label>Traccia di riferimento<select id="matchReference" onchange="invalidateTrackMatch()">${opts}</select></label><button onclick="analyzeTrackMatch()">Analizza riferimento e BPM</button><p id="matchStatus" role="status"></p><label>BPM sorgente iniziali<input id="matchSourceBpm" type="number" min="40" max="300" step="0.01"></label><label>BPM iniziali del progetto (prima della velocità globale)<input id="matchTargetBpm" type="number" min="10" max="500" step="0.01" value="${Number(current.bpm||120)}" readonly></label><label>Pitch (semitoni, modificabile)<input id="matchPitch" type="number" min="-12" max="12" step="0.01" value="0"></label><p>Rileva i beat della sorgente e del riferimento, allinea la fase e segue i cambi BPM della mappa di progetto. Se il ritmo è ambiguo o il riferimento non segue la mappa progetto, la sincronizzazione viene fermata; controlla sempre il risultato. Il cambio di durata sposta il materiale successivo.</p><button class="accent" onclick="applyTrackMatch()">Applica a ${scope.restricted?'intervallo':'traccia'}</button></div>`);
}
async function analyzeTrackMatch(){
 if(!sampleEditor||!current)return;const editor=sampleEditor,projectId=current.id,status=$('#matchStatus'),referenceId=$('#matchReference').value;trackMatchAnalyzedReference=null;
 if(status)status.textContent='Analisi in corso…';
 try{const data=await api(`/api/projects/${projectId}/tracks/${editor.trackId}/sample-editor/match-analysis`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reference_track_id:referenceId,start_sample:editor.scope.start,end_sample:editor.scope.end})});
  if(sampleEditor!==editor||current?.id!==projectId||!$('#matchStatus')||$('#matchReference')?.value!==referenceId)return;trackMatchAnalyzedReference=referenceId;
  $('#matchSourceBpm').value=data.source_bpm??'';$('#matchTargetBpm').value=data.target_bpm;$('#matchPitch').value=data.pitch_semitones??0;
  status.textContent=data.warning+' BPM udibili nella zona: '+data.target_bpm_audible+'.'+(data.source_bpm?'':' BPM sorgente non stimati: inserirli manualmente.')+(data.beat_sync?' Beat rilevati: '+data.beat_sync.source_beats+'; correzione iniziale: '+data.beat_sync.first_shift_ms+' ms.'+(data.beat_sync.reference_covers_output?'':' Il riferimento termina prima della selezione trasformata: il resto segue la griglia progetto.'):(' '+(data.beat_warning||'')));
 }catch(e){if(status)status.textContent=e.message}
}
async function applyTrackMatch(){
 if(!sampleEditor)return;if(!trackMatchAnalyzedReference||$('#matchReference')?.value!==trackMatchAnalyzedReference)return toast('Analizza prima la traccia di riferimento');const source=Number($('#matchSourceBpm')?.value),target=Number($('#matchTargetBpm')?.value),pitch=Number($('#matchPitch')?.value);
 if(!Number.isFinite(source)||!Number.isFinite(target)||source<=0||target<=0||!Number.isFinite(pitch)||pitch< -12||pitch>12||target/source<.25||target/source>4)return toast('Inserisci BPM validi e pitch tra -12 e +12 semitoni');
 if(!confirm('Applicare velocità e pitch? La durata dell’intervallo può cambiare.'))return;
 await seCommit('effect-apply',{effect:'match',start_sample:sampleEditor.scope.start,end_sample:sampleEditor.scope.end,preset:'default',params:{source_bpm:source,target_bpm:target,semitones:pitch,reference_track_id:trackMatchAnalyzedReference}});
}
async function seHistory(action){
 if(sampleEditorBusy||!sampleEditor)return;const trackId=sampleEditor.trackId;
 sampleEditorBusy=true;
 try{if(action==='undo')await undoEdit();else await redoEdit();if(trackById(trackId))await openSampleEditor(trackId,true);else closeUtilityModal();await syncNativeProjectFile(current?.id,true)}
 catch(error){toast('Editor waveform: '+error.message)}finally{sampleEditorBusy=false}
}
function seEnvelope(buf,block=256){const out=[];for(let ch=0;ch<buf.numberOfChannels;ch++){const d=buf.getChannelData(ch),n=Math.ceil(d.length/block),mn=new Float32Array(n),mx=new Float32Array(n);for(let i=0;i<n;i++){let lo=1,hi=-1;for(let j=i*block;j<Math.min(d.length,(i+1)*block);j++){const v=d[j];if(v<lo)lo=v;if(v>hi)hi=v}mn[i]=lo;mx[i]=hi}out.push({mn,mx})}return{block,channels:out}}
function seDraw(){const s=sampleEditor,c=$('#sampleCanvas');if(!s||!c)return;const w=Math.max(100,c.clientWidth),h=Math.max(180,c.clientHeight),dpr=devicePixelRatio||1;c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);const x=c.getContext('2d'),left=56,right=w-8,plot=right-left,mid=(h-20)/2,scale=(h-44)/2/1.12,span=s.viewEnd-s.viewStart,spp=span/plot;x.setTransform(dpr,0,0,dpr,0,0);x.fillStyle='#07131d';x.fillRect(0,0,w,h);x.font='10px ui-monospace,monospace';x.textAlign='right';for(const db of [0,-6,-12,-24]){const amplitude=Math.pow(10,db/20);for(const sign of [-1,1]){const y=mid-sign*amplitude*scale;x.strokeStyle=db===0?'#ffb04a':'#2b465b';x.lineWidth=db===0?1.5:1;x.beginPath();x.moveTo(left,y);x.lineTo(right,y);x.stroke();x.fillStyle=db===0?'#ffb04a':'#8aa8bd';x.fillText(db===0?'0 dBFS':db+' dB',left-5,y+3)}}x.fillStyle='#8aa8bd';x.fillText('−∞',left-5,mid+3);x.strokeStyle='#34536a';x.beginPath();x.moveTo(left,mid);x.lineTo(right,mid);x.stroke();let peak=0;for(let px=0;px<plot;px++){const{lo,hi}=seExtrema(s,s.viewStart+px*spp,s.viewStart+(px+1)*spp);peak=Math.max(peak,Math.abs(lo),Math.abs(hi));x.strokeStyle=Math.max(Math.abs(lo),Math.abs(hi))>=1-1/8388608?'#ff6969':'#47b8ff';x.beginPath();x.moveTo(left+px+.5,Math.max(4,mid-hi*scale));x.lineTo(left+px+.5,Math.min(h-24,mid-lo*scale));x.stroke()}const[a,b]=seSel(),sx=left+(a-s.viewStart)/span*plot,ex=left+(b-s.viewStart)/span*plot;x.fillStyle='rgba(68,170,255,.16)';x.fillRect(Math.max(left,sx),4,Math.max(0,Math.min(right,ex)-Math.max(left,sx)),h-28);x.fillStyle='#a9c0d2';for(let i=0;i<=4;i++){const time=(s.viewStart+span*i/4)/s.info.sample_rate+(Number(s.info.timeline_offset_ms)||0)/1000;x.textAlign=i===0?'left':i===4?'right':'center';x.fillText(time.toFixed(3)+' s',left+plot*i/4,h-5)}$('#seStart').value=a;$('#seEnd').value=b;$('#seRead').textContent=`${(a/s.info.sample_rate).toFixed(6)}s → ${(b/s.info.sample_rate).toFixed(6)}s · ${(b-a).toLocaleString(window.MtaLocale?.language)} campioni`;$('#sePos').value=s.viewStart;$('#sePos').min=s.scope.start;$('#sePos').max=Math.max(s.scope.start,s.scope.end-span);$('#seZoom').value=seZoomValue(s);if($('#sePeakRead'))$('#sePeakRead').textContent=tr('Visible peak','Picco visibile')+': '+(peak? (20*Math.log10(peak)).toFixed(2):'−∞')+' dBFS'+(peak>=1-1/8388608?' · '+tr('Full scale reached: possible clipping','Fondo scala raggiunto: possibile clipping'):'')}
function seBind(){const c=$('#sampleCanvas'),at=e=>{const r=c.getBoundingClientRect(),width=c.clientWidth,plot=Math.max(1,width-64),pixel=(e.clientX-r.left)/r.width*width;return seClamp(sampleEditor.viewStart+Math.max(0,Math.min(plot,pixel-56))/plot*(sampleEditor.viewEnd-sampleEditor.viewStart))};let down=false;c.onpointerdown=e=>{if(e.button!==0)return;down=true;c.setPointerCapture(e.pointerId);sampleEditor.a=sampleEditor.b=sampleEditor.cursor=at(e);seDraw()};c.onpointermove=e=>{if(down){sampleEditor.b=sampleEditor.cursor=at(e);seDraw()}};c.onpointerup=e=>{if(!down)return;down=false;sampleEditor.b=sampleEditor.cursor=at(e);seDraw();seSchedule()};c.onpointercancel=()=>{down=false};c.onwheel=e=>{e.preventDefault();const value=seZoomValue(sampleEditor)+(e.deltaY<0?5:-5);seZoom(Math.max(0,Math.min(100,value)))}}
function seZoom(v){const s=sampleEditor,max=s.scope.end-s.scope.start,min=Math.min(max,Math.max(1,Math.round(s.info.sample_rate*.004))),span=Math.max(1,Math.min(max,Math.round(min*Math.pow(max/min,1-Number(v)/100)))),center=(s.viewStart+s.viewEnd)/2;s.viewStart=Math.max(s.scope.start,Math.min(s.scope.end-span,Math.round(center-span/2)));s.viewEnd=s.viewStart+span;seDraw()}
function sePosition(v){const s=sampleEditor,span=s.viewEnd-s.viewStart;s.viewStart=Math.max(s.scope.start,Math.min(s.scope.end-span,Math.round(Number(v)||0)));s.viewEnd=s.viewStart+span;seDraw()}
function seInputs(){sampleEditor.a=seClamp($('#seStart').value);sampleEditor.b=seClamp($('#seEnd').value);sampleEditor.cursor=sampleEditor.a;seDraw();seSchedule()}
async function openSampleEditor(trackId,reopen=false,fromDoubleClick=false){if(trackById(trackId)?.kind==='midi')return openMidiEditor(trackId);try{sampleEditorPreviewAbort?.abort();sampleEditor?.resizeObserver?.disconnect();if(sampleEditor?.preview)URL.revokeObjectURL(sampleEditor.preview);const previous=reopen&&sampleEditor?.trackId===trackId?sampleEditor:null,range=!reopen&&selectedTrackIds().includes(trackId)&&Math.abs(sel.b-sel.a)>2?{...sel}:fromDoubleClick&&sampleEditorRangeHint?.trackId===trackId&&performance.now()-sampleEditorRangeHint.at<700?sampleEditorRangeHint.range:null,pane=$('#timelinePane'),leftMs=(pane?.scrollLeft||0)/pxPerSec*1000;sampleEditorRangeHint=null;if(!reopen)showUtilityModal('Editor waveform / campioni','<p class="hint">Preparazione audio…</p>');const info=await api(`/api/projects/${current.id}/tracks/${trackId}/sample-editor`),audioUrl=info.audio_url+'?v='+Date.now(),r=await fetch(audioUrl);if(!r.ok)throw Error(await r.text());const ab=await r.arrayBuffer(),ctx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();audioCtx=ctx;const buf=await ctx.decodeAudioData(ab.slice(0));info.total_samples=Math.min(info.total_samples,buf.length);let scope=seScope(info,range);if(previous){const delta=info.total_samples-previous.info.total_samples;scope={...previous.scope,start:Math.min(previous.scope.start,Math.max(0,info.total_samples-1)),end:Math.min(info.total_samples,Math.max(previous.scope.start+1,previous.scope.end+delta))}}sampleEditor={trackId,info,scope,buffer:buf,env:seEnvelope(buf),audioUrl,preview:null,viewStart:scope.start,viewEnd:scope.end,a:scope.start,b:scope.end,cursor:scope.start,effect:previous?.effect||'pitch',preset:previous?.preset||'subtle',params:previous?.params||seDefaults('pitch','subtle')};showUtilityModal(`Editor waveform / campioni · ${esc(info.name)}`,`<div class="sample-editor"><div class="sample-toolbar"><button onclick="seHistory('undo')" ${undoStack.length?'':'disabled'}>↶ Undo</button><button onclick="seHistory('redo')" ${redoStack.length?'':'disabled'}>↷ Redo</button><button onclick="seEdit('cut')">✂ Taglia</button><button onclick="seEdit('copy')">⧉ Copia</button><button onclick="seEdit('paste')">▣ Incolla</button><button class="danger" onclick="seEdit('delete')">⌫ Rimuovi</button><span class="sample-rate">${info.sample_rate.toLocaleString(window.MtaLocale?.language)} Hz · ${info.total_samples.toLocaleString(window.MtaLocale?.language)} campioni</span></div><p id="sePeakRead" class="hint" role="status"></p><p class="hint">${scope.restricted?tr('Editing selected range only','Editing limitato al range selezionato'):tr('Entire track','Traccia intera')} · ${tr('Pre-gain / pre-insert samples; orange lines: 0 dBFS','Campioni pre-gain / pre-insert; linee arancioni: 0 dBFS')}</p><canvas id="sampleCanvas" class="sample-editor-wave"></canvas><div class="sample-nav"><label>Zoom<input id="seZoom" type="range" min="0" max="100" value="42" oninput="seZoom(this.value)"></label><label>Posizione<input id="sePos" type="range" min="0" max="${scope.end}" value="0" oninput="sePosition(this.value)"></label></div><div class="sample-selection"><label>Campione iniziale<input id="seStart" type="number" min="${scope.start}" max="${scope.end}" step="1" onchange="seInputs()"></label><label>Campione finale<input id="seEnd" type="number" min="${scope.start}" max="${scope.end}" step="1" onchange="seInputs()"></label><strong id="seRead"></strong></div><audio id="sampleAudio" controls ></audio><section id="sampleFx" class="sample-effect-panel">${seEffectHtml()}</section><p class="hint">La vista iniziale segue lo zoom della timeline; usa rotella/Zoom per arrivare al dettaglio dei campioni. Il processing è pre-insert e il commit crea una nuova sorgente solo per questa traccia.</p></div>`);const canvas=$('#sampleCanvas'),view=seInitialWindow(info,scope,canvas.clientWidth,pxPerSec,leftMs);sampleEditor.viewStart=view.start;sampleEditor.viewEnd=view.end;seBind();seDraw();const original=$('#sampleAudio');if(original)original.src=info.audio_url+'?start_sample='+scope.start+'&end_sample='+scope.end;sampleEditor.resizeObserver?.disconnect();if(typeof ResizeObserver!=='undefined'){sampleEditor.resizeObserver=new ResizeObserver(()=>{if(sampleEditor?.trackId===trackId)seDraw()});sampleEditor.resizeObserver.observe(canvas)}}catch(e){toast('Editor waveform: '+e.message)}}

const UTILITY_MODAL_TRANSIENT_CLASSES=['sample-editor-modal','meta-expanded-modal','pdf-html-preview-modal','pdf-real-preview-modal','timed-editor-modal','youtube-import-modal','lyrics-chords-editor-modal','chords-refresh-progress-modal'];
function resetUtilityModalGeometry(){const modal=document.querySelector('.utility-modal');if(!modal)return;modal.classList.remove(...UTILITY_MODAL_TRANSIENT_CLASSES);for(const prop of ['width','height','minWidth','minHeight','maxWidth','maxHeight','resize','overflow'])modal.style[prop]='';}
function showUtilityModal(title,html,stemProgress=false){
  if(activeStemJob&&!stemProgress){
    toast('La separazione è in corso: la barra di progresso rimane visibile fino al completamento.');
    return;
  }
  resetUtilityModalGeometry();
  $('#utilityTitle').textContent=trDynamic(title);$('#utilityBody').innerHTML=html;$('#utilityBackdrop').classList.remove('hidden');applyInterfaceLanguage($('#utilityBackdrop'));
}
function closeUtilityModal(){if(document.querySelector('.utility-modal.lyrics-chords-editor-modal')&&lyricsChordsEditorHasChanges())return closeLyricsChordsEditor();if(activeStemJob){toast('La separazione è in corso: usa Annulla separazione se vuoi interromperla.');return}if(document.querySelector('.utility-modal .export-dialog')&&(playAudio||trackPlaybacks.length||playbackPaused||playbackBuffering))stopPlayback();window.mtaAiJobs?.closeOrigin?.($('#utilityBody')?.firstElementChild);$('#utilityBackdrop').classList.add('hidden');resetUtilityModalGeometry();sampleEditor?.resizeObserver?.disconnect();sampleEditorPreviewAbort?.abort();if(sampleEditor?.preview)URL.revokeObjectURL(sampleEditor.preview);sampleEditor=null;sampleEditorState=null;clearTimeout(sampleEditorPreviewTimer);sampleEditorPreviewTimer=null;forceNativeViewportTop()}
function exportProjectArchive(){if(!current){toast('Apri prima un progetto');return}window.location.href=`/api/projects/${current.id}/archive`}
async function deleteCurrentProject(){if(!current){toast('Apri prima un progetto');return}await deleteProjectFromWorkspace(current.id,current.title)}
$('#projectArchiveFile').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;if(!await prepareProjectLeave()){e.target.value='';return}const fd=new FormData();fd.append('file',f);try{current=await api('/api/project-archives/import',{method:'POST',body:fd});rememberRecentProject(current.id);selectedTrackId=current.tracks[0]?.id||null;resetProjectUiForOpen();resetSessionHistory();render();await refresh();toast('Progetto completo importato')}catch(err){toast('Import progetto fallito: '+err.message)}finally{e.target.value=''}})
function projectDurationMs(){return current?MtaTimelineRules.duration(current):0}

function formatProjectDuration(ms){
  const total=Math.max(0,Math.round(Number(ms)||0));
  const h=Math.floor(total/3600000),m=Math.floor((total%3600000)/60000),s=Math.floor((total%60000)/1000),x=total%1000;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(x).padStart(3,'0')}`;
}
async function showProjectInfo(){
  if(!current)return toast('Apri prima un progetto');
  let location='Workspace server',home='Workspace applicativo';
  if(currentUser?.native_single_user){
    const bridge=await waitForNativeApi();
    if(bridge?.get_project_path){
      try{
        const info=await bridge.get_project_path(current.id);
        home=info?.home||'Application Support / MTA Audio Editor';
        location=info?.bound&&info?.path?info.path:'Workspace interno · file progetto non ancora associato';
      }catch(e){
        location='Workspace interno · locazione esterna non disponibile';
      }
    }
  }
  const duration=formatProjectDuration(projectDurationMs());
  const rows=[
    ['Nome',current.title||'—'],
    ['ID progetto',current.id||'—'],
    ['Home / workspace',home],
    ['Locazione',location],
    ['Tipo',projectFormatLabel()||'—'],
    [tr('Preserved inactive tracks','Tracce conservate inattive'),String((current.archived_tracks||[]).length)],
    ['Profilo MTA',current.mta_device_profile||'auto'],
    ['Durata',duration],
    ['Tracce',String((current.tracks||[]).length)],
    ['Titolo originale',current.original_title||'—'],
    ['Autori / compositori',(current.authors||[]).join(', ')||'—'],
    ['Artista / interprete',current.artist||'—'],
    ['Registrazioni repertorio',String((current.rights_records||[]).length)],
    ['BPM',String(Math.round(Number(current.bpm||0)))],
    ['Time signature',current.time_signature||'4/4'],
    ['Tonalità',effectiveProjectKey()||'—'],
    ['Auto-save',autosaveEnabled?'Attivo':'Disattivato'],
  ];
  const rights=(current.rights_records||[]);
  const rightsRows=rights.length?`<h4>Dati repertorio / provider diritti</h4><div class="table-scroll"><table class="users-table"><thead><tr><th>Provider</th><th>Opera</th><th>Dati registrati</th></tr></thead><tbody>${rights.map(r=>`<tr><td><b>${esc(r.society||'—')}</b></td><td>${esc(r.original_title||r.title||'—')}</td><td>${esc(rightsRecordSummary(r))}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hint">Nessun dato repertorio registrato nel progetto.</p>';
  showUtilityModal('Info progetto',`<div class="utility-actions"><button class="utility-btn" onclick="editProjectMeta()">Modifica titolo / autore / BPM e metadata</button><button class="utility-btn secondary" onclick="openProjectTypeConversion()">${tr("Convert project type","Converti tipo progetto")}</button><button class="utility-btn secondary" onclick="openProjectMetadataSearch()">Cerca autori/interpreti online</button><button class="utility-btn secondary" onclick="openRightsSearch()">Cerca repertorio autori</button></div><div class="table-scroll"><table class="users-table project-info-table"><tbody>${rows.map(([k,v])=>`<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>${rightsRows}`);
}
async function manageProjectFiles(){
  if(!current){toast('Apri prima un progetto');return}
  try{
    const files=await api(`/api/projects/${current.id}/files`);
    const backupTargets=files.filter(f=>f.category==='audio'&&!f.pending_job&&(f.timeline||f.reusable));
    const rows=files.map((f,i)=>{
      const deletable=!f.referenced&&f.category!=='source';
      return `<tr>
        <td>${deletable?`<input class="project-file-check" type="checkbox" data-category="${esc(f.category)}" data-name="${encodeURIComponent(f.name)}">`:''}</td>
        <td>${esc(f.category)}</td><td>${esc(f.name)}</td><td>${(f.size/1024/1024).toFixed(2)} MB</td><td>${f.pending_job?tr('Pending job / publication','Job o pubblicazione in attesa'):f.timeline?tr('Used on timeline','Usato nella timeline'):f.reusable?tr('Reusable library · removable','Libreria riutilizzabile · eliminabile'):f.backup_id?'Backup di '+esc(f.backup_for||''):''}</td>
        <td>${(f.tracks||[]).map(t=>esc(t.name)+(t.inactive?' (inattiva)':'')).join(', ')||'—'}</td>
        <td><a class="mini-link" href="/api/projects/${current.id}/files/${encodeURIComponent(f.category)}/${encodeURIComponent(f.name)}">Scarica</a>${f.category==='audio'&&!f.pending_job&&(f.timeline||f.reusable)&&/\.(wav|flac)$/i.test(f.name)?` <button type="button" onclick="convertProjectMedia('${encodeURIComponent(f.name)}','${/\.wav$/i.test(f.name)?'flac':'wav'}')">Converti ${/\.wav$/i.test(f.name)?'FLAC':'WAV'}</button>`:''}${f.backup_id&&!f.pending_job?` <label>Assegna a <select id="backupTarget-${esc(f.backup_id)}" aria-label="File da sostituire con il backup">${backupTargets.map(t=>`<option value="${encodeURIComponent(t.name)}" ${t.name===f.backup_for?'selected':''}>${esc(t.name)}${(t.tracks||[]).length?' · '+esc(t.tracks.map(x=>x.name).join(', ')):''}</option>`).join('')}</select></label> <button type="button" ${backupTargets.length?'':'disabled'} onclick="restoreProjectMedia('${esc(f.backup_id)}')">Ripristina</button>`:''}${deletable?` <button onclick="deleteProjectFile('${esc(f.category)}','${encodeURIComponent(f.name)}')">Elimina</button>`:''}</td>
      </tr>`;
    }).join('');
    showUtilityModal('File del progetto',`
      <div class="utility-actions">
        <label class="utility-upload">Carica file originale<input id="extraProjectFile" type="file" hidden></label>
        <button class="utility-btn secondary" onclick="toggleAllProjectFiles(true)">Seleziona tutti</button>
        <button class="utility-btn secondary" onclick="toggleAllProjectFiles(false)">Deseleziona</button>
        <button class="utility-btn danger-action" onclick="deleteSelectedProjectFiles()">Elimina selezionati</button>
        <button class="utility-btn" onclick="cleanupUnusedProjectMedia()">${tr('Clean unused media','Pulisci media inutilizzati')}</button>
      </div>
      <div class="table-scroll"><table class="users-table"><thead><tr><th></th><th>Tipo</th><th>File</th><th>Dimensione</th><th>Stato</th><th>Tracce</th><th>Azioni</th></tr></thead><tbody>${rows||'<tr><td colspan="7">Nessun file.</td></tr>'}</tbody></table></div>
      <p class="hint">I media della timeline, dei job e il source MTA non sono selezionabili. Le clip riutilizzabili sono eliminabili insieme al relativo file. La pulizia automatica conserva originali e allegati. I dump completi includono project.json, audio, attachment, source MTA e originali.</p>`);
    $('#extraProjectFile').addEventListener('change',uploadExtraProjectFile);
  }catch(e){toast(e.message)}
}
async function convertProjectMedia(encodedName,format){
 if(!current)return;if(playbackActuallyRunning())return toast('Ferma la riproduzione prima di convertire il file');
 const name=decodeURIComponent(encodedName);if(!confirm(`Convertire ${name} in ${format.toUpperCase()}? Verrà conservato un backup.`))return;
 try{await save();const result=await api(`/api/projects/${current.id}/files/convert`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({filename:name,format})});current=result.project;for(const t of current.tracks||[])invalidateTrackAudioCache(t.id);clearPlaybackWarmCache();resetSessionHistory();render();await syncNativeProjectFile(current.id);await manageProjectFiles();toast('Conversione completata; backup conservato.')}catch(e){toast(e.message)}
}
async function restoreProjectMedia(backupId){
 if(!current)return;if(playbackActuallyRunning())return toast('Ferma la riproduzione prima di ripristinare il backup');
 const selected=$(`#backupTarget-${backupId}`)?.value;if(!selected)return toast('Seleziona il file da sostituire');const target=decodeURIComponent(selected);
 if(!confirm(`Ripristinare il backup al posto di ${target} su tutte le tracce associate? Verrà conservata anche una copia del file corrente.`))return;
 try{await save();const result=await api(`/api/projects/${current.id}/files/restore-backup`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({backup_id:backupId,target_filename:target})});current=result.project;for(const t of current.tracks||[])invalidateTrackAudioCache(t.id);clearPlaybackWarmCache();resetSessionHistory();render();await syncNativeProjectFile(current.id);await manageProjectFiles();toast('Backup ripristinato.')}catch(e){toast(e.message)}
}
function toggleAllProjectFiles(value){$$('.project-file-check').forEach(x=>x.checked=!!value)}
async function deleteSelectedProjectFiles(){
  const selected=$$('.project-file-check:checked').map(x=>({category:x.dataset.category,name:decodeURIComponent(x.dataset.name)}));
  if(!selected.length)return toast('Seleziona almeno un file');
  if(!confirm(`Eliminare ${selected.length} file selezionati?`))return;
  try{
    const result=await api(`/api/projects/${current.id}/files/batch-delete`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(selected)});
    current=await api(`/api/projects/${current.id}`);if(result.deleted?.some(f=>f.category==='audio'))resetSessionHistory();render();await syncNativeProjectFile(current.id);
    await manageProjectFiles();
    toast(result.ok?`${selected.length} file eliminati`:`Eliminati ${result.deleted.length} file; ${result.errors.length} non eliminati`);
  }catch(e){toast(e.message)}
}
async function uploadExtraProjectFile(e){const f=e.target.files[0];if(!f)return;const fd=new FormData();fd.append('file',f);try{const r=await api(`/api/projects/${current.id}/files/upload`,{method:'POST',body:fd});await manageProjectFiles();toast(r.duplicate?'File già presente: nessuna copia aggiunta':'File caricato')}catch(err){toast(err.message)}}
async function deleteProjectFile(category,name){name=decodeURIComponent(name);if(!confirm(`Eliminare ${name}?`))return;try{await api(`/api/projects/${current.id}/files/${encodeURIComponent(category)}/${encodeURIComponent(name)}`,{method:'DELETE'});current=await api(`/api/projects/${current.id}`);if(category==='audio')resetSessionHistory();render();await syncNativeProjectFile(current.id);await manageProjectFiles()}catch(e){toast(e.message)}}
async function cleanupUnusedProjectMedia(){
 if(!current||!confirm(tr('Remove unused library clips, orphan audio and stale temporary files? Timeline and pending-job media, originals and attachments are kept.','Rimuovere clip di libreria inutilizzate, audio orfani e temporanei obsoleti? Media della timeline e dei job, originali e allegati vengono conservati.')))return;
 try{await save();const r=await api(`/api/projects/${current.id}/files/cleanup`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({remove_unused_library:true})});current=await api(`/api/projects/${current.id}`);if(r.library_removed||r.deleted)resetSessionHistory();render();await syncNativeProjectFile(current.id);await manageProjectFiles();toast(tr('Cleanup complete: ','Pulizia completata: ')+r.deleted+' audio · '+r.library_removed+' clip · '+r.temporary_deleted+' temp');}catch(e){toast(e.message)}
}
function rebaseSharedProjectHistory(previous,remote){
  const merge=globalThis.MtaCollaboration?.mergeSaved;if(!merge)return;
  const rebase=snapshot=>{
    // History changes are replayed onto the received snapshot. Remote changes
    // win conflicts, so Undo cannot erase another participant's newer edit.
    const result=merge(previous,remote,snapshot);
    for(const field of ['collaboration_revision','owner_user_id','shared_with_user_ids','collaboration_access_revoked']){
      if(Object.prototype.hasOwnProperty.call(remote,field))result[field]=JSON.parse(JSON.stringify(remote[field]));else delete result[field];
    }
    return result;
  };
  undoStack=undoStack.map(rebase);redoStack=redoStack.map(rebase);
}
function applySharedRemoteProject(project,force=false){
  if(!current||current.id!==project?.id||autosaveBusy||timelineMediaBusy||timelineClipDrag||(projectDirty&&!force))return false;
  const previous=current,ids=new Set();
  for(const track of [...(previous.tracks||[]),...(project.tracks||[])]){
    const before=(previous.tracks||[]).find(t=>t.id===track.id),after=(project.tracks||[]).find(t=>t.id===track.id);
    const sound=t=>t?JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k])=>!['name','color','waveform_peaks','height_px','mta_slot'].includes(k)))):'';
    if(sound(before)!==sound(after))ids.add(track.id);
  }
  const projectSound=p=>JSON.stringify(Object.fromEntries(Object.entries(p||{}).filter(([key])=>key.startsWith('master_')||['pitch_semitones','sample_rate','bpm','base_bpm','tempo_known'].includes(key))));
  if(projectSound(previous)!==projectSound(project))for(const track of project.tracks||[])ids.add(track.id);
  current=project;projectDirty=false;clearTimeout(autosaveTimer);autosaveTimer=null;
  persistedProjectSnapshot=JSON.parse(JSON.stringify(project));lastHistoryState=projectSnapshot();
  if(force)resetSessionHistory();else if(globalThis.MtaCollaboration?.mergeSaved)rebaseSharedProjectHistory(previous,project);if(ids.size)timingAudioChanged(ids);render();return true;
}
function sharedAccessEnded(){
  if(!current)return;current.shared_with_user_ids=[];
  const owner=Number(current.owner_user_id)===Number(currentUser?.id);
  if(owner)delete current.collaboration_access_revoked;
  else{current.collaboration_access_revoked=true;clearTimeout(autosaveTimer);autosaveTimer=null;autosaveQueued=false;}
  toast(tr('Sharing ended. Unsaved local changes are retained.','Condivisione terminata. Le modifiche locali non salvate sono conservate.'));
}
async function refreshProjectShareState(){
  if(!current)return;const pid=current.id,remote=await api('/api/projects/'+pid);if(current?.id!==pid)return;
  if(projectDirty){current.owner_user_id=remote.owner_user_id;current.shared_with_user_ids=remote.shared_with_user_ids;}
  else current=remote;
  render();
}
async function manageProjectSharing(){
  if(!current){toast('Apri prima un progetto');return}
  try{
    const shares=await api(`/api/projects/${current.id}/shares`);
    showUtilityModal('Condivisione progetto',`<div class="share-form"><input id="shareIdentifier" placeholder="Username o email"><button onclick="addProjectShare()">Condividi</button></div><div class="share-list">${shares.map(u=>`<div><span><b>${esc(u.display_name||u.username)}</b><small>${esc(u.username)} · ${esc(u.email)}</small></span><button onclick="removeProjectShare(${u.id})">Rimuovi</button></div>`).join('')||'<p class="hint">Il progetto non è condiviso con altri utenti.</p>'}</div><p class="hint">Gli utenti condivisi possono aprire e modificare il progetto; solo il proprietario o un amministratore possono cambiarne le condivisioni o eliminarlo.</p>`);
  }catch(e){toast(e.message)}
}
async function addProjectShare(){const identifier=$('#shareIdentifier').value.trim();if(!identifier)return;try{await api(`/api/projects/${current.id}/shares`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({identifier})});await refreshProjectShareState();await manageProjectSharing();toast('Progetto condiviso')}catch(e){toast(e.message)}}
async function removeProjectShare(userId){try{await api(`/api/projects/${current.id}/shares/${userId}`,{method:'DELETE'});await refreshProjectShareState();await manageProjectSharing()}catch(e){toast(e.message)}}

async function showSettings(){
  if(!currentUser){try{currentUser=await api('/api/session')}catch(e){return toast('Impossibile caricare la sessione: '+e.message)}}
  if(currentUser?.native_single_user)return showNativeSettings();
  return showWebSettings();
}
function showWebSettings(){
  const enabled=MtaPreferences.getItem('mtaWebAutosaveEnabled')!=='false';
  const showChordNeighbors=appDisplayPreference('showPreviousNextChords',false),showLyricNeighbors=appDisplayPreference('showPreviousNextLyrics',false);
  showUtilityModal('Settings',`<div class="form-grid web-settings"><button type="button" onclick="MtaEditorLayout.configure()">${tr('Toolbar layout','Organizza barra strumenti')}</button><label class="workflow-check"><input id="webAutosaveEnabled" type="checkbox" ${enabled?'checked':''}> Auto-save project changes</label><label class="workflow-check"><input id="useFlacStorage" type="checkbox" ${appDisplayPreference('useFlacStorage')?'checked':''}> Use FLAC for new projects; ask before migrating WAV projects</label><label class="workflow-check"><input id="showPreviousNextChords" type="checkbox" ${showChordNeighbors?'checked':''}> Show previous and next chords</label><label class="workflow-check"><input id="showPreviousNextLyrics" type="checkbox" ${showLyricNeighbors?'checked':''}> Show previous and next lyrics</label><p class="hint">Quando abilitate, le viste Lyrics/Chords sopra la timeline mostrano precedente, corrente e successivo; l'evento corrente resta evidenziato. Le preferenze dell'editor sono salvate in questa app/browser.</p><div class="form-actions"><button type="button" onclick="openAiModelManager()">Manage Lyrics / Chords models</button><button type="button" onclick="rescanSharedMedia()">Rescan / GC shared media</button><button type="button" onclick="navigateAway('/account')">Account / Profile</button>${currentUser?.role==='admin'?`<button type="button" onclick="navigateAway('/settings')">Server administration</button><button type="button" onclick="MtaBenchmark.open()">${tr('AI benchmark and validation','Benchmark e validazione AI')}</button>`:''}<button class="accent" onclick="saveWebSettings()">Save</button></div></div>`);
}
async function rescanSharedMedia(){try{const r=await api('/api/storage/shared/rescan?delete_unreferenced=true',{method:'POST'});toast(`Shared media: ${r.assets||0} asset, ${r.deleted||0} eliminati, ${r.references||0} riferimenti`)}catch(e){toast('Rescan shared media fallito: '+e.message)}}
function saveWebSettings(){setAppDisplayPreference('useFlacStorage',$('#useFlacStorage')?.checked===true);const enabled=$('#webAutosaveEnabled')?.checked!==false;MtaPreferences.setItem('mtaWebAutosaveEnabled',enabled?'true':'false');setAppDisplayPreference('showPreviousNextChords',$('#showPreviousNextChords')?.checked===true);setAppDisplayPreference('showPreviousNextLyrics',$('#showPreviousNextLyrics')?.checked===true);autosaveEnabled=enabled;if(autosaveEnabled&&projectDirty)markDirty(50);closeUtilityModal();if(playbackActuallyRunning()||playbackPaused)updateTimedPlaybackOverlay(playCursorMs);toast('Settings salvati')}
async function openNativeVst3Manager(){
  if(!currentUser?.native_single_user)return;
  showUtilityModal('VST3 plugins','<p class="hint">Scanning installed VST3 plugins…</p>');
  try{
    const result=await api('/api/vst3/plugins');
    const rows=(result.plugins||[]).map(p=>`<tr><td>${esc(p.name)}</td><td class="hint">${esc(p.path)}</td></tr>`).join('');
    showUtilityModal('VST3 plugins',`<div class="form-grid"><p><b>Audio host:</b> ${result.available?(result.engine==='cpp'?tr('C++ live / offline','C++ live / offline'):tr('Prepared audio / offline','Audio preparato / offline')):tr('Unavailable · install optional runtime','Non disponibile · installare runtime opzionale')}</p><p class="hint">Original editors, live hosting and MIDI instruments are supported by the C++ engine. The current engine uses prepared audio. Plug-ins are third-party executables: install only trusted software.</p><div class="table-scroll"><table><thead><tr><th>Plugin</th><th>Path</th></tr></thead><tbody>${rows||'<tr><td colspan="2">No installed plugins detected</td></tr>'}</tbody></table></div><div class="form-actions"><button onclick="openNativeVst3Manager()">Rescan</button><button onclick="openOptionalVst3()">${tr('Install optional open-source plugins','Installa plugin open-source opzionali')}</button><button onclick="showNativeSettings()">Settings</button></div></div>`);
  }catch(e){showUtilityModal('VST3 plugins',`<p>${esc(e.message)}</p><button onclick="showNativeSettings()">Settings</button>`)}
}
async function showNativeSettings(){
  if(!currentUser?.native_single_user){if(currentUser?.role==='admin'){await navigateAway('/settings');return}return}
  showUtilityModal('Settings','<p class="hint">Loading settings…</p>');
  const apiBridge=await waitForNativeApi();
  if(!apiBridge?.get_native_settings){toast('Bridge nativo non disponibile. Riprova tra un istante.');return}
  try{
    const cfg=await apiBridge.get_native_settings();
    const showChordNeighbors=appDisplayPreference('showPreviousNextChords',false),showLyricNeighbors=appDisplayPreference('showPreviousNextLyrics',false);
    showUtilityModal('Settings',`<div class="form-grid native-settings"><button type="button" onclick="MtaEditorLayout.configure()">${tr('Toolbar layout','Organizza barra strumenti')}</button><button type="button" onclick="openNativeAudioIO()">${tr('Audio devices / ASIO / routing','Dispositivi audio / ASIO / routing')}</button><fieldset class="native-audio-engine"><legend>${tr('Audio engine','Motore audio')}</legend><label>${tr('Processing engine','Motore di elaborazione')}<select id="nativeAudioEngine"><option value="current" ${cfg.audio_engine?.requested!=='cpp'?'selected':''}>${tr('Current engine (default)','Motore corrente (predefinito)')}</option><option value="cpp" ${cfg.audio_engine?.requested==='cpp'?'selected':''} ${cfg.audio_engine?.cpp_available?'':'disabled'}>${tr('C++ DSP (experimental)','DSP C++ (sperimentale)')}</option></select></label><p class="hint">${tr('C++ uses the system default or the device selected in Audio I/O settings. VST3 audio effects run live in an isolated worker with a short output buffer, including track and master inserts. The device callback never waits for Python or plugins. Current engine remains available.','Il C++ usa il dispositivo predefinito o quello selezionato nelle impostazioni I/O audio. Gli effetti audio VST3 elaborano il segnale live in un worker isolato con un breve buffer di uscita, per tracce e master. La callback del dispositivo non attende Python o plugin. Il motore corrente resta disponibile.')}</p><p role="status">${cfg.audio_engine?.cpp_available?tr('C++ runtime verified · ABI 1','Runtime C++ verificato · ABI 1'):tr('C++ runtime unavailable in this build; the current engine remains selectable.','Runtime C++ non disponibile in questa build; il motore corrente resta selezionabile.')}</p>${cfg.audio_engine?.requested==='cpp'&&!cfg.audio_engine?.cpp_available?'<p role="alert">'+tr('The saved C++ engine is unavailable. Select the current engine to continue rendering.','Il motore C++ salvato non è disponibile. Seleziona il motore corrente per continuare a renderizzare.')+'</p>':''}</fieldset><label>Maximum import/upload size (MB)<input id="nativeMaxUploadMb" type="number" min="1" max="10240" step="1" value="${Number(cfg.max_upload_mb)||1024}"></label><label class="workflow-check"><input id="nativeAutosaveEnabled" type="checkbox" ${cfg.autosave_enabled!==false?'checked':''}> Auto-save project changes</label><label class="workflow-check"><input id="useFlacStorage" type="checkbox" ${appDisplayPreference('useFlacStorage')?'checked':''}> Use FLAC for new projects; ask before migrating WAV projects</label><label class="workflow-check"><input id="showPreviousNextChords" type="checkbox" ${showChordNeighbors?'checked':''}> Show previous and next chords</label><label class="workflow-check"><input id="showPreviousNextLyrics" type="checkbox" ${showLyricNeighbors?'checked':''}> Show previous and next lyrics</label><label>Language<select id="nativeLanguage"><option value="auto" ${!['it','en'].includes(cfg.language)?'selected':''}>Auto (browser) · ${esc(navigator.language||'en')}</option><option value="it" ${cfg.language==='it'?'selected':''}>Italiano</option><option value="en" ${cfg.language==='en'?'selected':''}>English</option></select></label><label>Update channel<select id="nativeUpdateChannel"><option value="stable" ${cfg.update_channel!=='early'?'selected':''}>Stable · GitHub tags/releases only</option><option value="early" ${cfg.update_channel==='early'?'selected':''}>Early release · include latest main packages</option></select></label><p>Stable checks only tagged GitHub releases. Early release also checks the rolling <b>early-main</b> package produced from main.</p><p class="hint">Con le opzioni previous/next attive, la vista sopra la timeline scorre mostrando l'evento precedente e successivo attenuati e quello corrente evidenziato.</p><div class="form-actions"><button type="button" onclick="checkNativeAppUpdate(true)">Check for updates</button><button type="button" onclick="openNativeVst3Manager()">VST3 plugins / status</button><button type="button" onclick="openNativeModelManager()">Manage Demucs models</button><button type="button" onclick="openNativeRemoteWorkers()">AI local / remote workers</button><button type="button" onclick="openAiModelManager()">Manage Lyrics / Chords models</button><button type="button" onclick="rescanSharedMedia()">Rescan / GC shared media</button><button class="accent" onclick="saveNativeSettings()">Save</button></div><div data-native-model-licenses></div></div>`);
    void window.mtaModelLicenses?.mount(document.querySelector('[data-native-model-licenses]'),'/api/native/ai/studio',api);
  }catch(err){toast('Impossibile leggere le impostazioni native: '+err.message)}
}
// Settings save never scans the full timeline or rebuilds track DOM.
let nativeSettingsSaveInProgress=false;
let nativeAudioEngineIdentity='current';
async function saveNativeSettings(){
  if(nativeSettingsSaveInProgress)return;
  const value=Number($('#nativeMaxUploadMb')?.value);
  if(!Number.isInteger(value)||value<1||value>10240){toast('Inserisci un valore intero tra 1 e 10240 MB');return}
  // Capture controls before awaiting the native bridge. Never query removed modal
  // nodes after the native operation completes.
  const preferences={
    flac:$('#useFlacStorage')?.checked===true,
    chords:$('#showPreviousNextChords')?.checked===true,
    lyrics:$('#showPreviousNextLyrics')?.checked===true,
    autosave:$('#nativeAutosaveEnabled')?.checked!==false,
    channel:$('#nativeUpdateChannel')?.value==='early'?'early':'stable',
    language:['it','en'].includes($('#nativeLanguage')?.value)?$('#nativeLanguage').value:'auto',
    audioEngine:$('#nativeAudioEngine')?.value==='cpp'?'cpp':'current',
  };
  nativeSettingsSaveInProgress=true;
  const saveButton=document.querySelector('.native-settings .form-actions button.accent');
  if(saveButton)saveButton.disabled=true;
  try{
    const apiBridge=await waitForNativeApi(3000);
    if(!apiBridge?.set_native_settings)throw new Error('Native settings bridge unavailable');
    const previousEngine=apiBridge.get_audio_engine?await apiBridge.get_audio_engine():{requested:'current'};
    if(previousEngine.requested!==preferences.audioEngine&&(playbackActuallyRunning()||playbackPaused||waPlaybackPaused))throw new Error(tr('Stop playback before changing the audio engine','Ferma la riproduzione prima di cambiare motore audio'));
    if(previousEngine.requested!==preferences.audioEngine){
      if(!apiBridge.set_audio_engine)throw new Error(tr('Audio engine bridge unavailable','Bridge del motore audio non disponibile'));
      await apiBridge.set_audio_engine(preferences.audioEngine);
      // Browser decoded buffers must not retain audio rendered with the old DSP.
      waDecodedBuffers.clear();
      nativeAudioEngineIdentity=preferences.audioEngine;
      clearPlaybackWarmCache();
    }
    const result=await Promise.race([
      apiBridge.set_native_settings(value,preferences.autosave,preferences.channel,preferences.language),
      new Promise((_,reject)=>setTimeout(()=>reject(new Error('Native settings save timed out')),8000)),
    ]);
    if(!result||result.ok===false)throw new Error(result?.error||'Native settings save failed');
    setAppDisplayPreference('useFlacStorage',preferences.flac);
    setAppDisplayPreference('showPreviousNextChords',preferences.chords);
    setAppDisplayPreference('showPreviousNextLyrics',preferences.lyrics);
    autosaveEnabled=result.autosave_enabled!==false;
    const nextLanguage=result.language==='auto'?(String(navigator.language||'en').toLowerCase().startsWith('it')?'it':'en'):result.language;
    const languageChanged=nextLanguage!==uiLanguage;
    uiLanguage=nextLanguage;
    closeUtilityModal();
    toast(`Impostazioni salvate · limite import/upload ${result.max_upload_mb} MB`);
    // A language change is rare. Yield to the UI and translate the interface
    // outside the Save event rather than locking the modal on large projects.
    if(languageChanged)setTimeout(()=>applyInterfaceLanguage(),0);
    if((playbackActuallyRunning()||playbackPaused)&&current)setTimeout(()=>updateTimedPlaybackOverlay(playCursorMs),0);
    if(autosaveEnabled&&projectDirty)markDirty(50);
  }catch(err){toast('Salvataggio impostazioni fallito: '+err.message)}
  finally{nativeSettingsSaveInProgress=false;if(saveButton?.isConnected)saveButton.disabled=false}
}

async function checkNativeAppUpdate(manual=false){
  if(!currentUser?.native_single_user)return;
  const bridge=await waitForNativeApi();
  if(!bridge?.check_for_updates)return;
  try{
    const info=await bridge.check_for_updates();
    if(!info?.ok){if(manual)toast('Controllo aggiornamenti non riuscito: '+(info?.error||'errore sconosciuto'));return}
    if(!info.available){if(manual)toast(`MTA Audio Editor è aggiornato (${info.current_display||info.current_version})`);return}
    const channel=info.channel==='early'?'Early release':'Stable';
    showUtilityModal('Aggiornamento disponibile',`<div class="form-grid"><p><b>${esc(info.latest_display||info.latest_version)}</b> è disponibile sul canale ${channel}. Versione installata: ${esc(info.current_display||info.current_version)}.</p><p>${info.asset_name?`Installer: <b>${esc(info.asset_name)}</b>`:'Apri la release GitHub per scegliere il pacchetto.'}</p><div class="form-actions"><button onclick="closeUtilityModal()">Più tardi</button><button class="accent" onclick="installNativeAppUpdate('${esc(info.asset_url)}','${esc(info.asset_name)}','${esc(info.release_url)}')">Aggiorna</button></div></div>`);
  }catch(err){if(manual)toast('Controllo aggiornamenti fallito: '+err.message)}
}
async function installNativeAppUpdate(assetUrl,assetName,releaseUrl){
  try{
    const bridge=await waitForNativeApi();
    if(assetUrl&&bridge?.install_update){
      const result=await bridge.install_update(assetUrl,assetName);
      if(result?.ok===false)throw new Error(result.error||'Download non avviato');
      const body=document.querySelector('#utilityModal .modal-body')||document.querySelector('#utilityModalBody')||document.querySelector('.utility-modal .modal-body');
      const markup=`<div id="nativeUpdateProgress" role="status" aria-live="polite"><p id="nativeUpdateProgressText">Download aggiornamento…</p><progress id="nativeUpdateProgressBar" max="100" style="width:100%;height:20px"></progress><p id="nativeUpdateProgressBytes" class="hint"></p></div>`;
      if(body)body.innerHTML=markup;else showUtilityModal('Download aggiornamento',markup);
      if(!bridge.update_download_status){toast('Download avviato');return}
      const sizeText=n=>(n/1048576).toFixed(1)+' MB';
      for(;;){
        const status=await bridge.update_download_status();
        const progress=document.getElementById('nativeUpdateProgressBar');
        const label=document.getElementById('nativeUpdateProgressText');
        const bytes=document.getElementById('nativeUpdateProgressBytes');
        if(!progress||!label||!bytes)break;
        if(status.total>0){progress.value=Math.min(100,Math.round(status.received*100/status.total));bytes.textContent=`${sizeText(status.received)} / ${sizeText(status.total)}`;label.textContent=`Download aggiornamento: ${progress.value}%`}
        else{progress.removeAttribute('value');bytes.textContent=`${sizeText(status.received||0)} scaricati`;}
        if(status.state==='complete'){progress.value=100;label.textContent='Download completato. Apertura installer…';break}
        if(status.state==='error')throw new Error(status.error||'Download non riuscito');
        await new Promise(resolve=>setTimeout(resolve,250));
      }
      return;
    }
    if(releaseUrl)window.open(releaseUrl,'_blank','noopener');
  }catch(err){toast('Avvio aggiornamento fallito: '+err.message)}
}

function exposeNativeSettings(){
  const b=$('#nativeSettingsButton');if(b)b.hidden=false;
}
window.addEventListener('pywebviewready',exposeNativeSettings);

async function openAiModelManager(){try{const d=await api('/api/ai-models'),l=d.lyrics||{},c=d.chords||{};const btn=(kind,id,label,action='download',danger=false)=>`<button class="utility-btn ai-model-action-btn ${danger?'danger-action':'secondary'}" onclick="manageAiModel('${kind}','${esc(id)}','${action}')">${esc(label)}</button>`;const lrows=(l.models||[]).map(m=>`<tr><td>${esc(m.display_name)}</td><td>OpenAI Whisper</td><td>${m.installed?'Installato':'On-demand'}</td><td><div class="ai-model-actions">${btn('lyrics',m.id,m.installed?'Verifica / riscarica':'Scarica')}${m.installed?btn('lyrics',m.id,'Elimina','delete',true):''}</div></td></tr>`).join('');const crows=(c.models||[]).map(m=>`<tr><td>${esc(m.display_name)}</td><td>${esc(m.engine)}</td><td>${m.installed?'Installato':m.installation_present?'Installazione incompleta':'On-demand'}</td><td><div class="ai-model-actions">${m.download_available===false||m.installation_present?'':btn('chords',m.id,m.installed?'Verifica / riscarica':'Scarica')}${m.installed||m.installation_present?btn('chords',m.id,'Elimina','delete',true):''}</div><small>${esc(m.license||'')}</small></td></tr>`).join('');showUtilityModal(`AI models · ${d.storage==='local'?'locale':'server'}`,`<h3>Lyrics</h3><div class="table-scroll"><table><thead><tr><th>Modello</th><th>Motore</th><th>Stato</th><th>Azioni</th></tr></thead><tbody>${lrows}</tbody></table></div><h3>Chords</h3><div class="table-scroll"><table><thead><tr><th>Modello</th><th>Motore</th><th>Stato</th><th>Azioni</th></tr></thead><tbody>${crows}</tbody></table></div><p class="hint">Nella web app i modelli sono conservati sul server; nelle applicazioni native sono conservati localmente. I profili Fast/Accurate/Maximum scelgono automaticamente i recognizer disponibili. ChordFormer è scaricabile previa autorizzazione documentata. BTC-HCQT può installare un checkpoint sostitutivo autorizzato e configurato dall’amministratore. Chordino e MTA Chromagram non richiedono pesi AI.${d.accelerator?.device?`<br>Acceleratore AI: <b>${esc(d.accelerator.device)}</b>${d.accelerator.hardware_accelerated?' · attivo':' · CPU fallback'}`:''}</p>`)}catch(e){toast(e.message)}}
async function pollModelDownloadJob(jobId,title,onDone){
  return pollMediaJob(jobId,title,onDone);
}
async function startModelDownload(kind,id,onDone){
  if(kind==='chords'&&id==='btc-hcqt'){
    const model=(textModelCatalog().chords?.models||[]).find(item=>item.id===id);
    if(model?.download_available===false)throw new Error(model.download_reason||'BTC-HCQT: configura un checkpoint autorizzato');
  }
  const title=`Download modello ${kind==='lyrics'?'Lyrics':'Chords'}`;
  const job=await api(`/api/ai-models/${kind}/${encodeURIComponent(id)}/download-jobs`,{method:'POST'});
  showMediaProgress(title,job.progress,job.message);pollModelDownloadJob(job.id,title,onDone||(()=>{}));
}
async function manageAiModel(kind,id,action){try{if(action==='delete'){if(!confirm(tr('Remove this model?','Rimuovere questo modello?')))return;const title=tr('Removing model','Rimozione modello');showMediaProgress(title,-1,title);const origin=$('#utilityBody')?.firstElementChild;try{await api(`/api/ai-models/${kind}/${encodeURIComponent(id)}`,{method:'DELETE'});pluginInfo=await api('/api/plugins');if(origin?.isConnected&&!$('#utilityBackdrop')?.classList.contains('hidden'))await openAiModelManager();toast(tr('Model removed','Modello rimosso'));}finally{setMobileBusy(false)}return}await startModelDownload(kind,id,async(job,visible)=>{pluginInfo=await api('/api/plugins');if(visible)openAiModelManager();toast('Modello pronto')})}catch(e){toast(e.message)}}
async function openNativeModelManager(){
 const b=await waitForNativeApi();if(!b?.list_local_models)return toast(tr('Native model manager unavailable','Gestione modelli nativi non disponibile'));
 try{
  const [d,v]=await Promise.all([b.list_local_models(),api('/api/vocal-separation/models')]);
  const profiles=d.catalog?.model_profiles||[], local=new Set((d.local||[]).map(x=>x.id.replace(/\.server-model$/,'')));
  const demucsBase=d.storage_path||d.model_directory||d.local_repo||'—';
  const demucs=profiles.map(p=>`<tr><td>Demucs</td><td>${esc(p.display_name||p.model)}</td><td>${local.has(p.model)?tr('Installed','Installato'):tr('On demand','Su richiesta')}</td><td><code>${esc(demucsBase)}</code></td><td><button onclick="nativeModelUpdate('${esc(p.model)}')">${tr('Download / Update','Scarica / Aggiorna')}</button>${local.has(p.model)?` <button onclick="nativeModelDelete('${esc(p.model)}')">${tr('Delete','Elimina')}</button>`:''}</td></tr>`).join('');
  const vocals=(v.models||[]).map(m=>`<tr><td>${tr('Backing vocals','Cori')}</td><td>${esc(m.display_name)}</td><td>${m.installed?tr('Installed','Installato'):tr('On demand','Su richiesta')}</td><td><code>${esc(m.path||v.model_directory||'—')}</code></td><td><button onclick="manageBackingModel('${esc(m.id)}','download')">${tr('Download / Update','Scarica / Aggiorna')}</button>${m.installed?` <button onclick="manageBackingModel('${esc(m.id)}','delete')">${tr('Delete','Elimina')}</button>`:''}</td></tr>`).join('');
  showUtilityModal(tr('Local audio models','Modelli audio locali'),`<div class="table-scroll"><table><thead><tr><th>${tr('Type','Tipo')}</th><th>${tr('Model','Modello')}</th><th>${tr('Status','Stato')}</th><th>${tr('Filesystem location','Posizione nel filesystem')}</th><th>${tr('Actions','Azioni')}</th></tr></thead><tbody>${demucs}${vocals}</tbody></table></div><p class="hint">${tr('Models are stored in the indicated application-data directories.','I modelli sono salvati nelle directory dati dell’app indicate.')}</p>`);
 }catch(e){toast(e.message)}
}
async function manageBackingModel(id,action){
 try{if(action==='delete'){if(!confirm(tr('Delete this backing-vocal model?','Eliminare questo modello per i cori?')))return;await api(`/api/vocal-separation/models/${encodeURIComponent(id)}`,{method:'DELETE'});}else{toast(tr('Downloading model…','Download modello in corso…'));await api(`/api/vocal-separation/models/${encodeURIComponent(id)}/download`,{method:'POST'});}await openNativeModelManager();}
 catch(e){toast(e.message)}
}
async function nativeModelUpdate(id){const b=await waitForNativeApi();try{await b.update_local_model(id);toast('Model updated: '+id);openNativeModelManager()}catch(e){toast(e.message)}}
async function nativeModelDelete(id){const b=await waitForNativeApi();try{await b.delete_local_model(id);toast('Local model deleted: '+id);openNativeModelManager()}catch(e){toast(e.message)}}

// ---------------------------------------------------------------------------
// r167: authoritative synchronized-event editor, PDF typography and render-live
// ---------------------------------------------------------------------------
let lyricsChordsEditorMarkersDraft=null;
let lyricsChordsEditorOriginalDraft=null;
let renderLiveFallbackActive=false;

function eventIsActive(ev,kind='lyrics'){
  if(!ev||ev.deleted)return false;
  if(kind==='chords')return !ev.excluded;
  return !ev.disabled;
}
function activeTimedItem(items,timeMs){let active=null;for(const item of items||[]){if(!eventIsActive(item,item?.chord!=null?'chords':'lyrics'))continue;if(Number(item.time_ms||0)>timeMs)break;active=item}return active}
function ensureEventSnapshot(ev){
  if(!ev)return;
  if(!ev.source_snapshot){const snap=JSON.parse(JSON.stringify(ev));delete snap.source_snapshot;snap.manual_override=false;ev.source_snapshot=snap}
  ev.manual_override=true;
}
function newOverrideEvent(payload){return {...payload,manual_override:true,source_snapshot:{__new__:true}}}
function restoreDraftEvent(kind,index){
  const arrays={lyrics:lyricsChordsEditorLyricsDraft,chords:lyricsChordsEditorDraft,markers:lyricsChordsEditorMarkersDraft},arr=arrays[kind],i=Number(index),ev=arr?.[i];if(!ev)return;
  const snap=ev.source_snapshot;
  if(snap?.__new__){arr.splice(i,1)}
  else if(snap){arr[i]={...JSON.parse(JSON.stringify(snap)),source_snapshot:null,manual_override:false}}
  else if(kind==='chords'){ev.manual_anchor=false;ev.anchor_line_time_ms=null;ev.anchor_word_index=null;ev.anchor_word_text='';ev.excluded=false;ev.deleted=false;ev.manual_override=false}
  else{ev.disabled=false;ev.deleted=false;ev.manual_override=false}
  if(kind==='chords')lyricsChordsEditorSelected=-1;
  refreshLyricsChordsEditor();
}
function lyricsChordsEditorPosition(ms){const n=Math.max(0,Math.round(Number(ms)||0)),m=Math.floor(n/60000),sec=Math.floor((n%60000)/1000),msec=n%1000;return `${m}:${String(sec).padStart(2,'0')}.${String(msec).padStart(3,'0')}`}
function parseLyricsChordsEditorPosition(value){const raw=String(value??'').trim().replace(',','.');const m=raw.match(/^(\d+):([0-5]\d)(?:\.(\d{1,3}))?$/);if(!m)return NaN;const minutes=Number(m[1]),seconds=Number(m[2]),fraction=(m[3]||'0').padEnd(3,'0');return Math.max(0,minutes*60000+seconds*1000+Number(fraction))}
function restoreLyricsChordsEditorModal(){showUtilityModal('Editor Lyrics + Chords + Markers',lyricsChordsEditorHtml());const modal=document.querySelector('.utility-modal');modal?.classList.remove('meta-expanded-modal');modal?.classList.add('lyrics-chords-editor-modal')}
function lyricsChordsEditorArrays(kind){return {lyrics:lyricsChordsEditorLyricsDraft,chords:lyricsChordsEditorDraft,markers:lyricsChordsEditorMarkersDraft}[kind]||null}
function lyricsChordsEditorEvent(kind,index){return lyricsChordsEditorArrays(kind)?.[Number(index)]||null}
function closeLyricsChordsContextMenu(){document.querySelector('#lyricsChordsContextMenu')?.remove()}
function openLyricsChordsContextMenu(event,kind,index){
  event?.preventDefault?.();event?.stopPropagation?.();closeLyricsChordsContextMenu();
  const ev=kind==='editor'?{}:lyricsChordsEditorEvent(kind,index);if(!ev)return false;
  const disabled=kind==='chords'?!!ev.excluded:!!ev.disabled,deleted=!!ev.deleted;
  const labels={editor:'editor',lyrics:'linea lyrics',chords:'chord',markers:'marker'},menu=document.createElement('div');menu.id='lyricsChordsContextMenu';menu.className='lc-context-menu';menu.setAttribute('role','menu');
  const items=kind==='editor'?[['add-marker','+ Marker']]:[
    ['edit','Modifica'],
    ['toggle',disabled?'Abilita':'Disabilita'],
    ['merge','Accorpa con il successivo'],
    ['delete','Elimina'],
    ['restore','Ripristina'],
  ];
  if(kind==='lyrics')items.splice(3,0,['add-marker','+ Marker']);
  menu.innerHTML=`<div class="lc-context-title">${labels[kind]||'Evento'}</div>${items.map(([a,l])=>`<button type="button" role="menuitem" class="${a==='delete'?'danger-action':''}" data-lc-action="${a}">${l}</button>`).join('')}`;
  document.body.appendChild(menu);menu.querySelectorAll('[data-lc-action]').forEach(btn=>btn.addEventListener('click',()=>{const a=btn.dataset.lcAction;closeLyricsChordsContextMenu();lyricsChordsContextAction(a,kind,Number(index))}));
  const x=Math.max(8,Math.min(Number(event?.clientX||0),window.innerWidth-menu.offsetWidth-8)),y=Math.max(8,Math.min(Number(event?.clientY||0),window.innerHeight-menu.offsetHeight-8));menu.style.left=`${x}px`;menu.style.top=`${y}px`;return false;
}
function lyricsChordsContextAction(action,kind,index){
  if(action==='goto'){const ev=lyricsChordsEditorArrays(kind)?.[Number(index)];if(ev)goToTimestamp(ev.time_ms);return}
  if(action==='edit')return editDraftEvent(kind,index);
  if(action==='toggle')return toggleDraftEvent(kind,index);
  if(action==='merge')return mergeDraftEvent(kind,index);
  if(action==='delete')return deleteDraftEvent(kind,index);
  if(action==='restore')return restoreDraftEvent(kind,index);
  if(action==='add-marker')return addMarkerEditorEvent(kind==='lyrics'?index:null);
}
document.addEventListener('click',e=>{if(!e.target.closest?.('#lyricsChordsContextMenu'))closeLyricsChordsContextMenu()});
function editDraftEvent(kind,index){
  const arr=lyricsChordsEditorArrays(kind),ev=arr?.[Number(index)];if(!ev)return;
  const labels={lyrics:'Lyrics',chords:'Chord',markers:'Marker'},key=kind==='lyrics'?'text':kind==='chords'?'chord':'label';
  const value=String(ev[key]||'');
  const markerOptions=kind==='markers'?`<div class="lc-marker-options"><label class="field lc-marker-color-edit">Colore marker<input id="lcEventEditColor" type="color" value="${esc(ev.color||'#204A87')}"></label><label class="field lc-marker-indent-toggle"><span>Indenta la sezione</span><input id="lcEventEditIndentEnabled" type="checkbox" ${ev.section_indent_enabled?'checked':''} onchange="const x=$('#lcEventEditIndentMm');if(x)x.disabled=!this.checked"></label><label class="field lc-marker-indent-mm">Indentazione sezione (mm)<input id="lcEventEditIndentMm" type="number" min="0" max="100" step="0.5" value="${Number(ev.section_indent_mm||0)}" ${ev.section_indent_enabled?'':'disabled'}></label><span class="hint">L'indentazione viene applicata al marker e a lyrics/chords della sezione fino al marker successivo, sia in anteprima sia nel PDF.</span></div>`:'';
  showUtilityModal(`Modifica ${labels[kind]||'evento'}`,`<div class="lc-event-edit-dialog"><div class="workflow-note"><b>Formato posizione:</b> <code>m:ss.mmm</code> oppure <code>mm:ss.mmm</code>. Il primo zero dei minuti è facoltativo; i millisecondi accettano da 1 a 3 cifre.</div><div class="lc-event-edit-table-wrap"><table class="lc-event-edit-table"><thead><tr><th>Posizione</th><th>Testo</th></tr></thead><tbody><tr><td><input id="lcEventEditPosition" value="${esc(lyricsChordsEditorPosition(ev.time_ms||0))}" inputmode="decimal" aria-label="Posizione"></td><td><textarea id="lcEventEditText" rows="3" aria-label="Testo" ${kind==='markers'?`onblur="applyPreviousMarkerOptionsToEditForm(${Number(index)})"`:''}>${esc(value)}</textarea></td></tr></tbody></table></div>${kind==='chords'?chordShortcutHtml('setDraftChordShortcut'):''}${markerOptions}<div class="utility-actions"><button class="utility-btn primary" onclick="applyDraftEventEdit('${kind}',${Number(index)})">Salva modifica</button><button class="utility-btn secondary" onclick="restoreLyricsChordsEditorModal()">Annulla</button></div></div>`);
}
function setDraftChordShortcut(value){const el=$('#lcEventEditText');if(el){el.value=String(value||'');el.focus();el.select()}}
function applyDraftEventEdit(kind,index){
  const arr=lyricsChordsEditorArrays(kind),ev=arr?.[Number(index)];if(!ev)return restoreLyricsChordsEditorModal();
  const ms=parseLyricsChordsEditorPosition($('#lcEventEditPosition')?.value),text=String($('#lcEventEditText')?.value??'').trim();if(!Number.isFinite(ms))return toast('Posizione non valida: usa m:ss.mmm o mm:ss.mmm, con 1-3 cifre per i millisecondi');if(!text)return toast('Il testo non può essere vuoto');
  const oldTime=Number(ev.time_ms||0);ensureEventSnapshot(ev);ev.time_ms=ms;if(kind==='lyrics'){if(String(ev.text||'')!==text)ev.words=[];ev.text=text;updateLyricsLineAnchors(oldTime,ms)}else if(kind==='chords')ev.chord=text;else{ev.label=text;const color=String($('#lcEventEditColor')?.value||ev.color||'#204A87');if(/^#[0-9a-fA-F]{6}$/.test(color))ev.color=color;ev.section_indent_enabled=!!$('#lcEventEditIndentEnabled')?.checked;ev.section_indent_mm=Math.max(0,Math.min(100,Number($('#lcEventEditIndentMm')?.value||0)||0))}arr.sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));restoreLyricsChordsEditorModal();
}
function editLyricsLineTime(index){
  const ev=lyricsChordsEditorEvent('lyrics',index);if(!ev)return;
  showUtilityModal('Modifica posizione linea',`<div class="lc-event-edit-dialog"><div class="workflow-note"><b>Formato posizione:</b> <code>m:ss.mmm</code> oppure <code>mm:ss.mmm</code>; millisecondi da 1 a 3 cifre.</div><label class="field">Posizione<input id="lcLineTimePosition" value="${esc(lyricsChordsEditorPosition(ev.time_ms||0))}" inputmode="decimal" autofocus></label><div class="utility-actions"><button class="utility-btn primary" onclick="applyLyricsLineTime(${Number(index)})">Salva posizione</button><button class="utility-btn secondary" onclick="restoreLyricsChordsEditorModal()">Annulla</button></div></div>`)
}
function updateLyricsMarkerAnchors(oldTime,newTime){if(Number(oldTime)===Number(newTime))return;(lyricsChordsEditorMarkersDraft||[]).forEach(m=>{if(m.manual_lyric_anchor&&Number(m.anchor_lyric_time_ms)===Number(oldTime)){ensureEventSnapshot(m);m.anchor_lyric_time_ms=Number(newTime);}});}
function updateLyricsLineAnchors(oldTime,newTime){updateLyricsMarkerAnchors(oldTime,newTime);if(Number(oldTime)===Number(newTime))return;(lyricsChordsEditorDraft||[]).forEach(ch=>{if(ch.manual_anchor&&Number(ch.anchor_line_time_ms)===Number(oldTime)){ensureEventSnapshot(ch);ch.anchor_line_time_ms=Number(newTime)}})}
function applyLyricsLineTime(index){const ev=lyricsChordsEditorEvent('lyrics',index),ms=parseLyricsChordsEditorPosition($('#lcLineTimePosition')?.value);if(!ev)return restoreLyricsChordsEditorModal();if(!Number.isFinite(ms))return toast('Posizione non valida: usa m:ss.mmm o mm:ss.mmm');const oldTime=Number(ev.time_ms||0);ensureEventSnapshot(ev);ev.time_ms=ms;updateLyricsLineAnchors(oldTime,ms);(lyricsChordsEditorLyricsDraft||[]).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));restoreLyricsChordsEditorModal()}
function toggleDraftEvent(kind,index){
  const arr=lyricsChordsEditorArrays(kind),ev=arr?.[Number(index)];if(!ev)return;ensureEventSnapshot(ev);
  if(kind==='chords')ev.excluded=!ev.excluded;else ev.disabled=!ev.disabled;
  refreshLyricsChordsEditor();
}
function deleteDraftEvent(kind,index){
  const arr=lyricsChordsEditorArrays(kind),i=Number(index),ev=arr?.[i];if(!ev)return;if(kind==='chords'||kind==='markers'){arr.splice(i,1);if(kind==='chords')lyricsChordsEditorSelected=-1}else{ensureEventSnapshot(ev);ev.deleted=true}refreshLyricsChordsEditor();
}
function mergeDraftEvent(kind,index){
  if(kind==='lyrics')return mergeLyricsEditorLine(index);
  const arr=lyricsChordsEditorArrays(kind),i=Number(index),ev=arr?.[i];if(!ev||ev.deleted)return;
  let j=i+1;while(j<arr.length&&arr[j]?.deleted)j++;const next=arr[j];if(!next)return toast(`Nessun ${kind==='chords'?'chord':'marker'} successivo da accorpare`);
  ensureEventSnapshot(ev);ensureEventSnapshot(next);
  if(kind==='chords'){
    ev.chord=[String(ev.chord||'').trim(),String(next.chord||'').trim()].filter(Boolean).join(' / ');ev.excluded=!!ev.excluded&&!!next.excluded;arr.splice(j,1);
  }else{
    ev.label=[String(ev.label||'').trim(),String(next.label||'').trim()].filter(Boolean).join(' / ');const ends=[ev.end_ms,next.end_ms,next.time_ms].filter(v=>v!=null&&Number.isFinite(Number(v))).map(Number);if(ends.length)ev.end_ms=Math.max(...ends);ev.disabled=!!ev.disabled&&!!next.disabled;arr.splice(j,1);
  }
  refreshLyricsChordsEditor();
}
function addLyricsEditorLine(){
  const text=prompt('Nuova lyric (usa "." per una sezione strumentale senza testo)','');if(text===null)return;
  const raw=prompt('Tempo iniziale (m:ss.mmm / mm:ss.mmm)',lyricsChordsEditorPosition(Math.max(0,playCursorMs||0)));if(raw===null)return;
  const timeMs=parseLyricsChordsEditorPosition(raw);if(!Number.isFinite(timeMs))return toast('Timestamp non valido: usa m:ss.mmm o mm:ss.mmm');
  lyricsChordsEditorLyricsDraft=lyricsChordsEditorLyricsDraft||[];lyricsChordsEditorLyricsDraft.push(newOverrideEvent({time_ms:timeMs,end_ms:null,text:text||'.',words:[],disabled:false,deleted:false}));lyricsChordsEditorLyricsDraft.sort((a,b)=>a.time_ms-b.time_ms);refreshLyricsChordsEditor();
}
function addChordEditorEvent(){
  const chord=prompt('Nuovo chord','C');if(!chord)return;const t=prompt('Tempo chord in secondi',String(Math.max(0,playCursorMs||0)/1000));if(t===null||!Number.isFinite(Number(t)))return;
  lyricsChordsEditorDraft=lyricsChordsEditorDraft||[];lyricsChordsEditorDraft.push(newOverrideEvent({time_ms:Math.max(0,Math.round(Number(t)*1000)),chord,manual_anchor:false,anchor_line_time_ms:null,anchor_word_index:null,anchor_word_text:'',excluded:false,deleted:false}));lyricsChordsEditorDraft.sort((a,b)=>a.time_ms-b.time_ms);refreshLyricsChordsEditor();
}
function markerOptionsTemplateByName(name,timeMs,excludeIndex=null){
  const wanted=String(name||'').trim().toLocaleLowerCase();if(!wanted)return null;
  const target=Number(timeMs);let matches=(lyricsChordsEditorMarkersDraft||[]).map((m,i)=>({m,i})).filter(({m,i})=>i!==Number(excludeIndex)&&!m?.deleted&&String(m?.label||'').trim().toLocaleLowerCase()===wanted);
  if(!matches.length)return null;
  if(Number.isFinite(target)){const previous=matches.filter(({m})=>Number(m.time_ms||0)<target);if(previous.length)matches=previous}
  matches.sort((a,b)=>Number(b.m.time_ms||0)-Number(a.m.time_ms||0));const src=matches[0]?.m;if(!src)return null;
  return {color:String(src.color||'#204A87'),section_indent_enabled:!!src.section_indent_enabled,section_indent_mm:Math.max(0,Math.min(100,Number(src.section_indent_mm||0)||0))};
}
function applyMarkerOptionsTemplateToFields(template,colorId,enabledId,mmId){if(!template)return false;const color=$(`#${colorId}`),enabled=$(`#${enabledId}`),mm=$(`#${mmId}`);if(color&&/^#[0-9a-fA-F]{6}$/.test(template.color))color.value=template.color;if(enabled)enabled.checked=!!template.section_indent_enabled;if(mm){mm.value=String(template.section_indent_mm||0);mm.disabled=!template.section_indent_enabled}return true}
function applyPreviousMarkerOptionsToNewForm(){const label=String($('#lcMarkerLabel')?.value||'').trim(),start=parseLyricsChordsEditorPosition($('#lcMarkerStart')?.value);return applyMarkerOptionsTemplateToFields(markerOptionsTemplateByName(label,start),'lcMarkerColor','lcMarkerIndentEnabled','lcMarkerIndentMm')}
function applyPreviousMarkerOptionsToEditForm(index){const label=String($('#lcEventEditText')?.value||'').trim(),start=parseLyricsChordsEditorPosition($('#lcEventEditPosition')?.value);return applyMarkerOptionsTemplateToFields(markerOptionsTemplateByName(label,start,index),'lcEventEditColor','lcEventEditIndentEnabled','lcEventEditIndentMm')}
function addMarkerEditorEvent(lineIndex=null){
  const line=lineIndex==null?null:editorDraftLyrics()?.[Number(lineIndex)],def=line?Number(line.time_ms||0):Math.max(0,playCursorMs||0),color=current?.lyrics_pdf_style?.markers?.color||'#204A87';
  showUtilityModal('Nuovo marker',`<div class="lc-event-edit-dialog"><div class="workflow-note"><b>Formato tempo:</b> <code>m:ss.mmm</code> o <code>mm:ss.mmm</code>. Il tempo di inizio è obbligatorio; quello di fine è opzionale.</div><div class="lc-marker-edit-grid"><label>Inizio<input id="lcMarkerStart" value="${esc(lyricsChordsEditorPosition(def))}" inputmode="decimal"></label><label>Fine (opzionale)<input id="lcMarkerEnd" value="" placeholder="es. 1:24.500" inputmode="decimal"></label><label>Testo<input id="lcMarkerLabel" value="Instrumental" onblur="applyPreviousMarkerOptionsToNewForm()"></label><label>Colore<input id="lcMarkerColor" type="color" value="${esc(color)}"></label><label class="lc-marker-indent-toggle"><span>Indenta la sezione</span><input id="lcMarkerIndentEnabled" type="checkbox" onchange="const x=$('#lcMarkerIndentMm');if(x)x.disabled=!this.checked"></label><label>Indentazione sezione (mm)<input id="lcMarkerIndentMm" type="number" min="0" max="100" step="0.5" value="0" disabled></label></div><div class="hint">L'indentazione riguarda l'intera sezione fino al marker successivo e viene applicata in anteprima/PDF.</div><div class="utility-actions"><button class="utility-btn primary" onclick="applyNewMarkerEditorEvent()">Aggiungi marker</button><button class="utility-btn secondary" onclick="restoreLyricsChordsEditorModal()">Annulla</button></div></div>`)
}
function applyNewMarkerEditorEvent(){
  const start=parseLyricsChordsEditorPosition($('#lcMarkerStart')?.value),endRaw=String($('#lcMarkerEnd')?.value||'').trim(),end=endRaw?parseLyricsChordsEditorPosition(endRaw):null,label=String($('#lcMarkerLabel')?.value||'').trim(),color=String($('#lcMarkerColor')?.value||'#204A87');
  if(!Number.isFinite(start))return toast('Tempo iniziale non valido');if(endRaw&&!Number.isFinite(end))return toast('Tempo finale non valido');if(end!=null&&end<start)return toast('Il tempo finale non può precedere quello iniziale');if(!label)return toast('Inserisci il testo del marker');
  const indentEnabled=!!$('#lcMarkerIndentEnabled')?.checked,indentMm=Math.max(0,Math.min(100,Number($('#lcMarkerIndentMm')?.value||0)||0));lyricsChordsEditorMarkersDraft=lyricsChordsEditorMarkersDraft||[];lyricsChordsEditorMarkersDraft.push(newOverrideEvent({time_ms:start,end_ms:end,label,color:/^#[0-9a-fA-F]{6}$/.test(color)?color:'#204A87',section_indent_enabled:indentEnabled,section_indent_mm:indentMm,disabled:false,deleted:false}));lyricsChordsEditorMarkersDraft.sort((a,b)=>a.time_ms-b.time_ms);restoreLyricsChordsEditorModal();
}
function addInstrumentalSection(){
  const t=prompt('Inizio sezione strumentale (secondi)',String(Math.max(0,playCursorMs||0)/1000));if(t===null||!Number.isFinite(Number(t)))return;const ms=Math.max(0,Math.round(Number(t)*1000));const label=prompt('Nome sezione','Instrumental')||'Instrumental';
  lyricsChordsEditorLyricsDraft=lyricsChordsEditorLyricsDraft||[];lyricsChordsEditorMarkersDraft=lyricsChordsEditorMarkersDraft||[];
  const color=prompt('Colore sezione (#RRGGBB)',current?.lyrics_pdf_style?.markers?.color||'#204A87')||'#204A87';
  lyricsChordsEditorLyricsDraft.push(newOverrideEvent({time_ms:ms,end_ms:null,text:'.',words:[],disabled:false,deleted:false}));lyricsChordsEditorMarkersDraft.push(newOverrideEvent({time_ms:ms,end_ms:null,label,color:/^#[0-9a-fA-F]{6}$/.test(color)?color:'#204A87',disabled:false,deleted:false}));lyricsChordsEditorLyricsDraft.sort((a,b)=>a.time_ms-b.time_ms);lyricsChordsEditorMarkersDraft.sort((a,b)=>a.time_ms-b.time_ms);refreshLyricsChordsEditor();
}
function splitLyricsEditorLine(lineIndex,splitIndex){
  const lyrics=editorDraftLyrics(),li=Number(lineIndex),line=lyrics?.[li];if(!line)return;const words=editorLineWords(line,li),cut=Number(splitIndex);if(cut<=0||cut>=words.length)return toast('Scegli un punto interno alla riga');ensureEventSnapshot(line);
  const left=words.slice(0,cut).map(editorWordPayload),right=words.slice(cut).map(editorWordPayload),oldTime=Number(line.time_ms||0),nextTime=Number(lyrics[li+1]?.time_ms||Infinity);let newTime=Math.max(oldTime+1,Number(right[0]?.start_ms||oldTime+1));if(Number.isFinite(nextTime))newTime=Math.min(newTime,Math.max(oldTime+1,nextTime-1));const originalEnd=line.end_ms!=null?Number(line.end_ms):null;
  line.text=left.map(w=>w.text).join(' ');line.words=left;line.end_ms=Math.max(oldTime,newTime-1);line.manual_override=true;
  const second=newOverrideEvent({time_ms:newTime,end_ms:originalEnd!=null?Math.max(newTime,originalEnd):null,text:right.map(w=>w.text).join(' '),words:right,disabled:false,deleted:false});lyrics.splice(li+1,0,second);
  (lyricsChordsEditorDraft||[]).forEach(ch=>{if(!ch.manual_anchor||Number(ch.anchor_line_time_ms)!==oldTime)return;ensureEventSnapshot(ch);const wi=Number(ch.anchor_word_index||0);if(wi>=cut){ch.anchor_line_time_ms=newTime;ch.anchor_word_index=wi-cut;ch.anchor_word_text=String(right[Math.max(0,Math.min(wi-cut,right.length-1))]?.text||'')}else ch.anchor_word_text=String(left[Math.max(0,Math.min(wi,left.length-1))]?.text||'')});refreshLyricsChordsEditor();
}
function mergeLyricsEditorLine(lineIndex){
  const lyrics=editorDraftLyrics(),li=Number(lineIndex),a=lyrics?.[li];if(!a||a.deleted)return;let bi=li+1;while(bi<lyrics.length&&lyrics[bi]?.deleted)bi++;const b=lyrics?.[bi];if(!b)return toast('Nessuna linea lyrics successiva da accorpare');ensureEventSnapshot(a);ensureEventSnapshot(b);
  const aw=editorLineWords(a,li).map(editorWordPayload),bw=editorLineWords(b,bi).map(editorWordPayload),aTime=Number(a.time_ms||0),bTime=Number(b.time_ms||0),offset=aw.length;
  a.text=[a.text,b.text].filter(Boolean).join(' ').replace(/\s+/g,' ').trim();a.words=[...aw,...bw];a.end_ms=b.end_ms!=null?Number(b.end_ms):(a.end_ms!=null?Number(a.end_ms):null);a.manual_override=true;b.deleted=true;b.manual_override=true;
  (lyricsChordsEditorDraft||[]).forEach(ch=>{if(!ch.manual_anchor)return;if(Number(ch.anchor_line_time_ms)===bTime){ensureEventSnapshot(ch);const wi=Number(ch.anchor_word_index||0);ch.anchor_line_time_ms=aTime;ch.anchor_word_index=offset+wi;ch.anchor_word_text=String(bw[Math.max(0,Math.min(wi,bw.length-1))]?.text||ch.anchor_word_text||'')}});refreshLyricsChordsEditor();
}
function assignLyricsChord(index,lineIndex,wordIndex){const ch=lyricsChordsEditorDraft?.[Number(index)],line=editorDraftLyrics()?.[Number(lineIndex)],word=editorLineWords(line||{},Number(lineIndex))[Number(wordIndex)];if(!ch||!line||!word)return;ensureEventSnapshot(ch);ch.manual_anchor=true;ch.anchor_line_time_ms=Number(line.time_ms||0);ch.anchor_word_index=Number(wordIndex);ch.anchor_word_text=String(word.text||'');ch.excluded=false;ch.deleted=false;lyricsChordsEditorSelected=Number(index);refreshLyricsChordsEditor()}
function assignSelectedLyricsChord(lineIndex,wordIndex){if(lyricsChordsEditorSelected<0)return;assignLyricsChord(lyricsChordsEditorSelected,lineIndex,wordIndex)}
function selectLyricsChord(index){lyricsChordsEditorSelected=Number(index);refreshLyricsChordsEditor()}
function dragLyricsChord(event,index){lyricsChordsEditorSelected=Number(index);event.dataTransfer?.setData('text/plain',String(index));if(event.dataTransfer)event.dataTransfer.effectAllowed='move'}
function dropLyricsChord(event,lineIndex,wordIndex){event.preventDefault();const idx=Number(event.dataTransfer?.getData('text/plain')||lyricsChordsEditorSelected);if(Number.isInteger(idx))assignLyricsChord(idx,lineIndex,wordIndex)}
function toggleSelectedLyricsChordExcluded(){if(lyricsChordsEditorSelected<0)return;toggleDraftEvent('chords',lyricsChordsEditorSelected)}
function includeAllLyricsChords(){(lyricsChordsEditorDraft||[]).forEach(ch=>{if(ch.excluded){ensureEventSnapshot(ch);ch.excluded=false}});refreshLyricsChordsEditor()}
function openLyricsChordAnchorDialog(index){const ch=lyricsChordsEditorDraft?.[Number(index)],lyrics=editorDraftLyrics();if(!ch||!lyrics?.length)return toast('Nessuna lyric disponibile');const options=[];lyrics.forEach((line,li)=>editorLineWords(line,li).forEach((w,wi)=>options.push(`<option value="${li}:${wi}">${esc(lyricsChordsEditorPosition(line.time_ms))} · ${esc(w.text)}</option>`)));showUtilityModal('Associa chord a una parola',`<div class="form-grid"><p><b>${esc(ch.chord)}</b></p><label>Parola<select id="lcAnchorChoice">${options.join('')}</select></label><div class="form-actions"><button class="utility-btn primary" onclick="applyLyricsChordAnchorChoice(${Number(index)})">Associa</button><button class="utility-btn secondary" onclick="openLyricsChordsEditor()">Annulla</button></div></div>`)}
function applyLyricsChordAnchorChoice(index){const raw=$('#lcAnchorChoice')?.value||'';const [li,wi]=raw.split(':').map(Number);openLyricsChordsEditor();setTimeout(()=>assignLyricsChord(index,li,wi),0)}
function resetLyricsChordAnchors(){if(!lyricsChordsEditorDraft)return;lyricsChordsEditorDraft.forEach(ch=>{if(ch.manual_anchor){ensureEventSnapshot(ch);ch.manual_anchor=false;ch.anchor_line_time_ms=null;ch.anchor_word_index=null;ch.anchor_word_text=''}});lyricsChordsEditorSelected=-1;refreshLyricsChordsEditor()}

function lyricsChordsEditorHtml(){
  const lyrics=editorDraftLyrics()||[],chords=lyricsChordsEditorDraft||[],markers=lyricsChordsEditorMarkersDraft||[];
  const byLine=new Map();chords.forEach((ch,ci)=>{const a=editorChordAnchor(ch);const key=`${a.line}:${a.word}`;if(!byLine.has(key))byLine.set(key,[]);byLine.get(key).push({ch,ci})});
  const markerForLine=li=>{const line=lyrics[li],prev=li?Number(lyrics[li-1]?.time_ms||-1):-1;return markers.map((m,mi)=>({m,mi})).filter(x=>Number(x.m.time_ms)>prev&&Number(x.m.time_ms)<=Number(line?.time_ms||0))};
  const rows=lyrics.map((line,li)=>{const lineCtx=`oncontextmenu="return openLyricsChordsContextMenu(event,'lyrics',${li})"`;if(line.deleted)return `<div class="lc-line lc-deleted" ${lineCtx}><button type="button" class="lc-time lc-time-edit" onclick="event.stopPropagation();editLyricsLineTime(${li})" title="Modifica posizione">${esc(lyricsChordsEditorPosition(line.time_ms||0))}</button><div class="lc-words"><del>${esc(line.text||'')}</del></div></div>`;const words=editorLineWords(line,li);const markersHere=markerForLine(li).map(({m,mi})=>`<span class="lc-marker-chip ${m.disabled?'disabled':''} ${m.deleted?'deleted':''}" style="border-color:${esc(m.color||'#204A87')};color:${esc(m.color||'#204A87')}" draggable="true" ondragstart="dragLyricsMarker(event,${mi})" ondblclick="event.stopPropagation();lcRememberScroll();editDraftEvent('markers',${mi})" oncontextmenu="return openLyricsChordsContextMenu(event,'markers',${mi})" title="Trascina su una riga lyrics per associare · Doppio click: modifica · Click destro: menu marker">⚑ ${esc(m.label)}${m.manual_lyric_anchor?' · Manual':''}${m.end_ms!=null?` · ${esc(lyricsChordsEditorPosition(m.time_ms))}–${esc(lyricsChordsEditorPosition(m.end_ms))}`:''}</span>`).join('');const wordHtml=words.map((w,wi)=>{const chips=(byLine.get(`${li}:${wi}`)||[]).map(({ch,ci})=>`<span class="lc-chord-wrap ${ch.excluded?'excluded':''} ${ch.deleted?'deleted':''}"><button type="button" draggable="${ch.deleted?'false':'true'}" class="lc-chord ${lyricsChordsEditorSelected===ci?'selected':''} ${ch.manual_anchor?'manual':'auto'} ${ch.excluded?'excluded':''} ${ch.deleted?'deleted':''}" onclick="event.stopPropagation();${ch.deleted?'':'selectLyricsChord('+ci+')'}" oncontextmenu="return openLyricsChordsContextMenu(event,'chords',${ci})" ondragstart="dragLyricsChord(event,${ci})" title="Click destro: menu chord">${esc(transposeChordLabel(ch.chord,current.pitch_semitones||0))}</button></span>`).join('');const split=wi<words.length-1?`<button type="button" class="lc-split-word" onclick="event.stopPropagation();splitLyricsEditorLine(${li},${wi+1})" title="Dividi qui">↵</button>`:'';return `<span class="lc-word ${line.disabled?'disabled':''}" ondragover="event.preventDefault()" ondrop="dropLyricsChord(event,${li},${wi})" onclick="assignSelectedLyricsChord(${li},${wi})"><span class="lc-chord-slot">${chips}</span><span class="lc-token">${esc(w.text)}</span>${split}</span>`}).join('');return `<div class="lc-line ${line.disabled?'lc-disabled':''}" ${lineCtx}><div class="lc-marker-row">${markersHere}</div><button type="button" class="lc-time lc-time-edit" onclick="event.stopPropagation();editLyricsLineTime(${li})" title="Modifica posizione">${esc(lyricsChordsEditorPosition(line.time_ms||0))}</button><div class="lc-words">${wordHtml||`<span class="lc-token">${esc(line.text||'.')}</span>`}</div></div>`}).join('');
  const selected=lyricsChordsEditorSelected>=0?chords[lyricsChordsEditorSelected]:null;
  return `<div class="lyrics-chords-editor"><div class="lc-editor-fixed-toolbar"><div class="workflow-note"><b>Editor Lyrics + Chords + Markers</b><br>Questa vista contiene solo l'editor combinato Lyrics + Chords + Markers. Click destro su una linea lyrics, su un singolo chord o su un marker per Modifica, Disabilita/Abilita, Accorpa, Elimina e Ripristina. Dal menu contestuale di una linea puoi anche aggiungere un marker. Clicca direttamente sul tempo della linea per modificarlo nel formato <code>m:ss.mmm</code>/<code>mm:ss.mmm</code>.</div><div class="lc-toolbar"><button class="utility-btn primary lc-save-btn" onclick="saveLyricsChordsEditor()">Salva</button><button class="utility-btn secondary" onclick="addLyricsEditorLine()">+ Lyrics</button><button class="utility-btn secondary" onclick="addChordEditorEvent()">+ Chord</button><button class="utility-btn secondary" onclick="addInstrumentalSection()">+ Instrumental</button><button class="utility-btn secondary" onclick="resetLyricsChordAnchors()">Reset anchor automatici</button><button class="utility-btn secondary" onclick="openLyricsPdfStylePanel()">Stile PDF</button></div></div><div class="lc-editor-scroll" oncontextmenu="if(event.target===this)return openLyricsChordsContextMenu(event,'editor',-1)"><div class="lc-grid">${rows||'<div class="workflow-note">Nessuna lyric: aggiungi una lyric o una sezione instrumental. I marker si inseriscono dal menu contestuale delle linee.</div>'}</div>${selected?`<div class="workflow-note">Chord selezionato: <b>${esc(selected.chord)}</b>. Clicca una parola per ancorarlo.</div>`:''}</div><div class="utility-actions lc-editor-footer"><button class="utility-btn primary lc-save-btn" onclick="saveLyricsChordsEditor()">Salva</button><button class="utility-btn secondary" onclick="closeLyricsChordsEditor()">Annulla</button></div></div>`;
}
function openLyricsChordsEditor(){if(!current)return;lyricsChordsEditorLyricsDraft=JSON.parse(JSON.stringify(current.lyrics||[]));lyricsChordsEditorDraft=JSON.parse(JSON.stringify(current.chords||[]));lyricsChordsEditorMarkersDraft=JSON.parse(JSON.stringify(current.markers||[]));lyricsChordsEditorOriginalDraft={lyrics:JSON.parse(JSON.stringify(current.lyrics||[])),chords:JSON.parse(JSON.stringify(current.chords||[])),markers:JSON.parse(JSON.stringify(current.markers||[]))};lyricsChordsEditorSelected=-1;restoreLyricsChordsEditorModal()}
function lyricsChordsEditorHasChanges(){if(!lyricsChordsEditorOriginalDraft)return false;const compact=v=>JSON.stringify(v||[]);return compact(lyricsChordsEditorLyricsDraft)!==compact(lyricsChordsEditorOriginalDraft.lyrics)||compact(lyricsChordsEditorDraft)!==compact(lyricsChordsEditorOriginalDraft.chords)||compact(lyricsChordsEditorMarkersDraft)!==compact(lyricsChordsEditorOriginalDraft.markers)}
function closeLyricsChordsEditor(){if(!lyricsChordsEditorHasChanges()){lyricsChordsEditorOriginalDraft=null;return closeUtilityModal()}showLyricsChordsClosePrompt()}
function showLyricsChordsClosePrompt(){const host=document.querySelector('.lyrics-chords-editor');if(!host){restoreLyricsChordsEditorModal();return setTimeout(showLyricsChordsClosePrompt,0)}host.querySelector('.lc-close-confirm')?.remove();const box=document.createElement('div');box.className='lc-close-confirm';box.innerHTML=`<div class="lc-close-confirm-card"><h3>Modifiche non salvate</h3><p>Salvare le modifiche a Lyrics + Chords + Markers prima di chiudere?</p><div class="utility-actions"><button class="utility-btn primary" onclick="saveLyricsChordsEditor()">Sì, salva</button><button class="utility-btn danger-action" onclick="discardLyricsChordsEditorChanges()">No, scarta</button><button class="utility-btn secondary" onclick="cancelLyricsChordsEditorClose()">Annulla</button></div></div>`;host.appendChild(box)}
function cancelLyricsChordsEditorClose(){document.querySelector('.lc-close-confirm')?.remove()}
function discardLyricsChordsEditorChanges(){lyricsChordsEditorOriginalDraft=null;closeUtilityModal()}

async function saveLyricsChordsEditor(){if(!current)return;current.lyrics=JSON.parse(JSON.stringify(lyricsChordsEditorLyricsDraft||[])).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));current.chords=JSON.parse(JSON.stringify(lyricsChordsEditorDraft||[])).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));for(const ch of current.chords){if(ch.manual_override&&!ch.deleted){const label=String(ch.chord||'').trim().toLowerCase();if(label&&!current.chord_manual_recency?.includes(label))current.chord_manual_recency=[...(current.chord_manual_recency||[]),label].slice(-80)}}current.markers=JSON.parse(JSON.stringify(lyricsChordsEditorMarkersDraft||[])).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));try{const saved=await api('/api/projects/'+current.id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(current)});current=saved;projectDirty=false;lastHistoryState=projectSnapshot();lyricsChordsEditorOriginalDraft=null;await syncNativeProjectFile(saved.id);closeUtilityModal();render();toast('Override Lyrics/Chords/Markers salvati e applicati agli eventi MTA')}catch(e){toast(e.message)}}


// ---------------------------------------------------------------------------
// r183: granular Lyrics + Chords + Markers editing / resilient PDF preview
// ---------------------------------------------------------------------------
let lyricsChordsEditorScrollTop=0;
let lyricsChordsEditorUndoStack=[];
let lyricsChordsEditorRedoStack=[];
let lyricsChordsEditorHistoryState='';
let lyricsChordsEditorClipboard=null;
let lyricsChordsEditorFocus=null;
let lyricsChordsSaving=false;

function lcSnapshot(){return JSON.stringify({lyrics:lyricsChordsEditorLyricsDraft||[],chords:lyricsChordsEditorDraft||[],markers:lyricsChordsEditorMarkersDraft||[]})}
function shiftLyricsDraft(delta){
  if(!Number.isSafeInteger(delta)||Math.abs(delta)>86400000||!Array.isArray(lyricsChordsEditorLyricsDraft))return false;
  const lyrics=lyricsChordsEditorLyricsDraft, anchors=new Set(lyrics.map(line=>Number(line.time_ms)));
  const fields=[];
  const add=(obj,key)=>{if(obj&&obj[key]!=null)fields.push([obj,key])};
  for(const line of lyrics){add(line,'time_ms');add(line,'end_ms');for(const word of line.words||[]){add(word,'start_ms');add(word,'end_ms');for(const part of word.syllables||[]){add(part,'start_ms');add(part,'end_ms')}}}
  const anchoredChords=(lyricsChordsEditorDraft||[]).filter(ch=>ch.manual_anchor&&ch.anchor_line_time_ms!=null&&anchors.has(Number(ch.anchor_line_time_ms)));
  const anchoredMarkers=(lyricsChordsEditorMarkersDraft||[]).filter(m=>m.manual_lyric_anchor&&m.anchor_lyric_time_ms!=null&&anchors.has(Number(m.anchor_lyric_time_ms)));
  for(const ch of anchoredChords)add(ch,'anchor_line_time_ms');
  for(const marker of anchoredMarkers)add(marker,'anchor_lyric_time_ms');
  if(fields.some(([obj,key])=>!Number.isSafeInteger(Number(obj[key]))||Number(obj[key])+delta<0||Number(obj[key])+delta>86400000))return false;
  if(!delta||!lyrics.length)return true;
  for(const event of [...lyrics,...anchoredChords,...anchoredMarkers])ensureEventSnapshot(event);
  for(const [obj,key] of fields)obj[key]=Number(obj[key])+delta;
  refreshLyricsChordsEditor();return true;
}
function promptLyricsShift(){
  const raw=prompt(tr('Cumulative lyrics delay in milliseconds (negative advances)','Delay cumulativo lyrics in millisecondi (negativo anticipa)'),'0');
  if(raw===null)return;
  if(!/^[+-]?\d+$/.test(raw.trim())||!shiftLyricsDraft(Number(raw)))return toast(tr('Invalid delay or lyrics would be outside the project range','Delay non valido o lyrics fuori dall’intervallo del progetto'));
}
function shiftChordsDraft(delta){
  if(!Number.isSafeInteger(delta)||Math.abs(delta)>86400000||!Array.isArray(lyricsChordsEditorDraft))return false;
  const fields=[];for(const ch of lyricsChordsEditorDraft){for(const key of ['time_ms','end_ms'])if(ch[key]!=null)fields.push([ch,key])}
  if(fields.some(([obj,key])=>!Number.isSafeInteger(Number(obj[key]))||Number(obj[key])+delta<0||Number(obj[key])+delta>86400000))return false;
  if(!delta)return true;
  for(const ch of lyricsChordsEditorDraft){ensureEventSnapshot(ch);if(ch.manual_anchor){ch.manual_anchor=false;ch.anchor_line_time_ms=null;ch.anchor_word_index=null;ch.anchor_word_text='';ch.anchor_kind='word';ch.anchor_syllable_index=null;ch.anchor_char_offset=null;ch.anchor_order=0}}
  for(const [obj,key] of fields)obj[key]=Number(obj[key])+delta;
  refreshLyricsChordsEditor();return true;
}
function promptChordsShift(){const raw=prompt(tr('Cumulative chord delay in milliseconds (negative advances)','Delay cumulativo chords in millisecondi (negativo anticipa)'),'0');if(raw===null)return;if(!/^[+-]?\d+$/.test(raw.trim())||!shiftChordsDraft(Number(raw)))toast(tr('Invalid delay or chords would be outside the project range','Delay non valido o chords fuori dall’intervallo del progetto'))}
async function exportLyricsChordsJson(){
  const data={schema:'mta-lyrics-chords-v1',lyrics:lyricsChordsEditorLyricsDraft||[],chords:lyricsChordsEditorDraft||[]};
  const filename=((current?.title||'lyrics-chords').replace(/[^A-Za-z0-9._ -]+/g,'_').trim()||'lyrics-chords')+'.json';
  await saveGeneratedBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),filename,'application/json');
}
// Break long imported lyrics at word boundaries, preferring punctuation and conjunctions.
function lyricTextGroups(tokens,limit=40){
 const text=tokens.join(' ');if(text.length<limit||tokens.length<2)return [tokens];let split=1,best=Infinity;
 for(let i=1;i<tokens.length;i++){const left=tokens.slice(0,i).join(' '),right=tokens.slice(i).join(' ');const score=Math.abs(left.length-text.length/2)-(/[,.!?;:]$/.test(left)?5:0)-(/^(e|ma|o|però|perché|quando|mentre|che|and|but|or|because|when|et|mais|ou)$/i.test(tokens[i])?3:0)+(Math.min(left.length,right.length)<4?10:0);if(score<best){best=score;split=i}}
 return [...lyricTextGroups(tokens.slice(0,split),limit),...lyricTextGroups(tokens.slice(split),limit)];
}
function splitImportedLyrics(lines,chords=[]){
 const result=[];
 for(let index=0;index<lines.length;index++){
  const line=lines[index],tokens=String(line.text||'').trim().split(/\s+/).filter(Boolean),groups=lyricTextGroups(tokens);
  if(groups.length<2){result.push(line);continue}
  const start=Number(line.time_ms||0),next=Number(lines[index+1]?.time_ms),rawEnd=Number(line.end_ms),end=Number.isFinite(rawEnd)&&rawEnd>start?rawEnd:(Number.isFinite(next)&&next>start?next:start+Math.max(2000,tokens.length*300)),originalWords=Array.isArray(line.words)?line.words:[];
  const reliable=originalWords.length===tokens.length&&originalWords.every((w,i)=>String(w.text||'').trim()===tokens[i]&&Number.isFinite(Number(w.start_ms))&&Number.isFinite(Number(w.end_ms))&&w.end_ms>=w.start_ms&&w.start_ms>=start&&(!i||originalWords[i-1].end_ms<=w.start_ms));
  const words=reliable?originalWords:tokens.map((text,i)=>({text,start_ms:Math.round(start+(end-start)*i/tokens.length),end_ms:Math.round(start+(end-start)*(i+1)/tokens.length),syllables:[]}));let offset=0;
  for(let g=0;g<groups.length;g++){const from=offset;offset+=groups[g].length;const chunk=words.slice(from,offset),begin=g===0?start:Number(chunk[0].start_ms),finish=g===groups.length-1?Math.max(Number(chunk.at(-1).end_ms),end):Number(chunk.at(-1).end_ms);result.push({...line,text:groups[g].join(' '),time_ms:begin,end_ms:finish,words:JSON.parse(JSON.stringify(chunk))});
   for(const ch of chords)if(ch.manual_anchor&&Number(ch.anchor_line_time_ms)===start){const wi=Number(ch.anchor_word_index||0),kind=ch.anchor_kind||'word';if((kind==='start'&&g===0)||(kind==='end'&&g===groups.length-1)||(kind==='word'&&wi>=from&&wi<offset)){ch.anchor_line_time_ms=begin;ch.anchor_word_index=kind==='end'?chunk.length-1:Math.max(0,wi-from);if(!reliable){ch.anchor_syllable_index=null;ch.anchor_char_offset=null}ch.__lyricSplitHandled=true}}
  }
  for(const ch of chords)if(ch.__lyricSplitHandled)delete ch.__lyricSplitHandled;
 }
 return result;
}
function splitLongLyricsEditorLine(index){
 const line=lyricsChordsEditorLyricsDraft?.[Number(index)];if(!line)return;ensureEventSnapshot(line);
 const next=lyricsChordsEditorLyricsDraft[Number(index)+1],source={...line,end_ms:line.end_ms??next?.time_ms??null};const chunks=splitImportedLyrics([source],lyricsChordsEditorDraft||[]);if(chunks.length<2)return toast(tr('This line has no word boundary to split','Questa riga non ha spazi in cui dividerla'));
 for(const [i,chunk] of chunks.entries()){chunk.manual_override=true;if(i)chunk.source_snapshot={__new__:true}}
 lyricsChordsEditorLyricsDraft.splice(Number(index),1,...chunks);refreshLyricsChordsEditor();
}
async function importLyricsChordsJson(input){
  const file=input?.files?.[0];if(!file)return;
  try{
    if(file.size>5*1024*1024)throw Error('File JSON troppo grande');
    const doc=JSON.parse(await file.text());
    if(!doc||typeof doc!=='object'||Array.isArray(doc)||(!Array.isArray(doc.lyrics)&&!Array.isArray(doc.chords))||(doc.lyrics!==undefined&&!Array.isArray(doc.lyrics))||(doc.chords!==undefined&&!Array.isArray(doc.chords)))throw Error('JSON lyrics/chords non valido');
    for(const kind of ['lyrics','chords'])if(doc[kind]){if(doc[kind].length>100000||doc[kind].some(x=>!x||typeof x!=='object'||!Number.isSafeInteger(x.time_ms)||x.time_ms<0||typeof x[kind==='lyrics'?'text':'chord']!=='string'))throw Error('Evento '+kind+' non valido')}
    if(!confirm(tr('Replace the annotations present in the file?','Sostituire le annotazioni presenti nel file?')))return;
    if(doc.chords)lyricsChordsEditorDraft=doc.chords;if(doc.lyrics)lyricsChordsEditorLyricsDraft=splitImportedLyrics(doc.lyrics,lyricsChordsEditorDraft||[]);
    lyricsChordsEditorSelected=-1;lyricsChordsEditorFocus=null;refreshLyricsChordsEditor();
  }catch(e){toast('Import JSON: '+e.message)}finally{input.value=''}
}
function lcApplySnapshot(raw){const x=JSON.parse(raw);lyricsChordsEditorLyricsDraft=x.lyrics||[];lyricsChordsEditorDraft=x.chords||[];lyricsChordsEditorMarkersDraft=x.markers||[];lyricsChordsEditorHistoryState=lcSnapshot()}
function lcCommitHistory(){const now=lcSnapshot();if(lyricsChordsEditorHistoryState&&now!==lyricsChordsEditorHistoryState){lyricsChordsEditorUndoStack.push(lyricsChordsEditorHistoryState);if(lyricsChordsEditorUndoStack.length>100)lyricsChordsEditorUndoStack.shift();lyricsChordsEditorRedoStack=[]}lyricsChordsEditorHistoryState=now}
function undoLyricsChordsEditor(){if(!lyricsChordsEditorUndoStack.length)return toast('Nessuna operazione da annullare');const now=lcSnapshot(),prev=lyricsChordsEditorUndoStack.pop();lyricsChordsEditorRedoStack.push(now);lcApplySnapshot(prev);refreshLyricsChordsEditor()}
function redoLyricsChordsEditor(){if(!lyricsChordsEditorRedoStack.length)return toast('Nessuna operazione da ripristinare');const now=lcSnapshot(),next=lyricsChordsEditorRedoStack.pop();lyricsChordsEditorUndoStack.push(now);lcApplySnapshot(next);refreshLyricsChordsEditor()}
function lcRememberScroll(){const el=document.querySelector('.lc-editor-scroll');if(el)lyricsChordsEditorScrollTop=el.scrollTop}
function lcRestoreScroll(){requestAnimationFrame(()=>{const el=document.querySelector('.lc-editor-scroll');if(el)el.scrollTop=lyricsChordsEditorScrollTop})}
function lcEditorArray(kind){return {lyrics:lyricsChordsEditorLyricsDraft,chords:lyricsChordsEditorDraft,markers:lyricsChordsEditorMarkersDraft}[kind]}
function copyLyricsChordsItem(){const f=lyricsChordsEditorFocus;if(!f)return toast('Seleziona una linea, un chord o un marker');const ev=lcEditorArray(f.kind)?.[f.index];if(!ev)return;lyricsChordsEditorClipboard={kind:f.kind,event:JSON.parse(JSON.stringify(ev))};toast('Elemento copiato')}
function cutLyricsChordsItem(){const f=lyricsChordsEditorFocus;if(!f)return toast('Seleziona una linea, un chord o un marker');copyLyricsChordsItem();const arr=lcEditorArray(f.kind),ev=arr?.[f.index];if(!ev)return;if(f.kind==='chords'||f.kind==='markers')arr.splice(f.index,1);else{ensureEventSnapshot(ev);ev.deleted=true}refreshLyricsChordsEditor()}
function pasteLyricsChordsItem(){if(!lyricsChordsEditorClipboard)return toast('Clipboard editor vuota');const {kind,event}=lyricsChordsEditorClipboard,arr=lcEditorArray(kind);if(!arr)return;const x=JSON.parse(JSON.stringify(event));x.time_ms=Math.max(0,Number(x.time_ms||0)+1);x.deleted=false;if(kind==='chords')x.excluded=false;else x.disabled=false;x.source_snapshot={__new__:true};x.manual_override=true;arr.push(x);arr.sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));lyricsChordsEditorFocus={kind,index:arr.indexOf(x)};refreshLyricsChordsEditor()}

function editorWordUnits(word){const syll=(word?.syllables||[]).filter(s=>String(s.text||'').trim());if(syll.length)return syll.map((s,i)=>({text:String(s.text),syllable:i,start_ms:Number(s.start_ms??word.start_ms??0),end_ms:Number(s.end_ms??s.start_ms??word.end_ms??0)}));return [{text:String(word?.text||''),syllable:null,start_ms:Number(word?.start_ms||0),end_ms:Number(word?.end_ms||word?.start_ms||0)}]}
function editorChordAnchor(chord){
  const lyrics=editorDraftLyrics();
  if(chord?.manual_anchor&&chord.anchor_line_time_ms!=null){const li=lyrics.findIndex(l=>Number(l.time_ms)===Number(chord.anchor_line_time_ms));if(li>=0)return{line:li,word:Number(chord.anchor_word_index||0),syllable:chord.anchor_syllable_index==null?null:Number(chord.anchor_syllable_index),charOffset:chord.anchor_char_offset==null?null:Number(chord.anchor_char_offset),kind:String(chord.anchor_kind||'word'),order:Number(chord.anchor_order||0)}}
  const a=editorAutoAnchor(chord);return{...a,syllable:null,charOffset:null,kind:'word',order:0};
}
function assignLyricsChord(index,lineIndex,wordIndex,syllableIndex=null,kind='word',order=null,charOffset=null){const ch=lyricsChordsEditorDraft?.[Number(index)],line=editorDraftLyrics()?.[Number(lineIndex)];if(!ch||!line)return;const words=editorLineWords(line,Number(lineIndex)),word=words[Math.max(0,Math.min(Number(wordIndex)||0,Math.max(0,words.length-1)))];ensureEventSnapshot(ch);ch.manual_anchor=true;ch.anchor_line_time_ms=Number(line.time_ms||0);ch.anchor_kind=kind;ch.anchor_word_index=kind==='end'?Math.max(0,words.length-1):Math.max(0,Number(wordIndex)||0);ch.anchor_word_text=word?String(word.text||''):'';ch.anchor_syllable_index=kind==='word'&&syllableIndex!=null?Number(syllableIndex):null;ch.anchor_char_offset=kind==='word'&&syllableIndex==null&&charOffset!=null?Math.max(0,Number(charOffset)||0):null;ch.anchor_order=order==null?Number(ch.anchor_order||0):Math.max(0,Number(order)||0);ch.excluded=false;ch.deleted=false;lyricsChordsEditorSelected=Number(index);lyricsChordsEditorFocus={kind:'chords',index:Number(index)};refreshLyricsChordsEditor()}
function assignSelectedLyricsChord(lineIndex,wordIndex,syllableIndex=null,kind='word',charOffset=null){if(lyricsChordsEditorSelected<0)return;assignLyricsChord(lyricsChordsEditorSelected,lineIndex,wordIndex,syllableIndex,kind,null,charOffset)}
function lcWordCharOffset(event){const el=event.currentTarget?.querySelector?.('.lc-lyrics-inline')||event.currentTarget;if(!el)return null;const text=String(el.textContent||''),r=el.getBoundingClientRect?.();if(!text||!r||!r.width)return null;const x=Math.max(0,Math.min(r.width,Number(event.clientX||r.left)-r.left));return Math.max(0,Math.min(text.length,Math.round(text.length*x/r.width)))}
function assignSelectedLyricsChordPart(event,lineIndex,wordIndex,syllableIndex=null){if(lyricsChordsEditorSelected<0)return;event.preventDefault();event.stopPropagation();const charOffset=syllableIndex==null?lcWordCharOffset(event):null;assignLyricsChord(lyricsChordsEditorSelected,lineIndex,wordIndex,syllableIndex,'word',null,charOffset)}
function dropLyricsChord(event,lineIndex,wordIndex,syllableIndex=null,kind='word'){event.preventDefault();event.stopPropagation();const raw=event.dataTransfer?.getData('text/plain'),idx=raw!==''?Number(raw):lyricsChordsEditorSelected;if(Number.isFinite(idx)){const charOffset=kind==='word'&&syllableIndex==null?lcWordCharOffset(event):null;assignLyricsChord(idx,lineIndex,wordIndex,syllableIndex,kind,null,charOffset)}}
function dropLyricsChordOnChord(event,targetIndex){event.preventDefault();event.stopPropagation();const raw=event.dataTransfer?.getData('text/plain'),idx=raw!==''?Number(raw):lyricsChordsEditorSelected,target=lyricsChordsEditorDraft?.[Number(targetIndex)];if(!Number.isFinite(idx)||!target||idx===Number(targetIndex))return;const a=editorChordAnchor(target),targetOrder=Number(target.anchor_order||0);(lyricsChordsEditorDraft||[]).forEach((ch,ci)=>{if(ci===idx||ci===Number(targetIndex))return;const ca=editorChordAnchor(ch);if(lcAnchorKey(ca)===lcAnchorKey(a)&&Number(ch.anchor_order||0)>targetOrder){ensureEventSnapshot(ch);ch.anchor_order=Number(ch.anchor_order||0)+1}});assignLyricsChord(idx,a.line,a.word,a.syllable,a.kind,targetOrder+1)}
function lcAnchorKey(a){return `${a.line}:${a.kind}:${a.word}:${a.syllable==null?'x':a.syllable}`}
function openLyricsWordContextMenu(event,lineIndex,wordIndex){event.preventDefault();event.stopPropagation();closeLyricsChordsContextMenu();lyricsChordsEditorFocus={kind:'lyrics',index:Number(lineIndex)};const menu=document.createElement('div');menu.id='lyricsChordsContextMenu';menu.className='lc-context-menu';menu.innerHTML=`<div class="lc-context-title">Parola</div><button type="button" role="menuitem" onclick="closeLyricsChordsContextMenu();splitLyricsEditorLine(${Number(lineIndex)},${Number(wordIndex)+1})">Dividi qui</button>`;document.body.appendChild(menu);const x=Math.max(8,Math.min(event.clientX,window.innerWidth-menu.offsetWidth-8)),y=Math.max(8,Math.min(event.clientY,window.innerHeight-menu.offsetHeight-8));menu.style.left=`${x}px`;menu.style.top=`${y}px`;return false}


function lyricsInlineKey(event){if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur();return false}if(event.key==='Escape'){event.preventDefault();event.currentTarget.textContent=event.currentTarget.dataset.originalText||'';event.currentTarget.blur();return false}return true}
function lcReanchorDeletedUnit(line,wordIndex,syllableIndex,remainingSyllables,remainingWords){
  const lineTime=Number(line.time_ms||0), wi=Number(wordIndex), si=syllableIndex==null?null:Number(syllableIndex);
  (lyricsChordsEditorDraft||[]).forEach(ch=>{
    if(!ch.manual_anchor||Number(ch.anchor_line_time_ms)!==lineTime||String(ch.anchor_kind||'word')!=='word')return;
    let cwi=Number(ch.anchor_word_index||0), csi=ch.anchor_syllable_index==null?null:Number(ch.anchor_syllable_index);
    ensureEventSnapshot(ch);
    if(si!=null&&cwi===wi){
      if(csi!=null&&csi>si)ch.anchor_syllable_index=csi-1;
      else if(csi===si){
        if(remainingSyllables>0)ch.anchor_syllable_index=si>0?si-1:0;
        else if(wi>0){ch.anchor_word_index=wi-1;ch.anchor_syllable_index=null;ch.anchor_word_text=String(remainingWords[wi-1]?.text||'')}
        else if(remainingWords.length>1){ch.anchor_word_index=1;ch.anchor_syllable_index=null;ch.anchor_word_text=String(remainingWords[1]?.text||'')}
        else {ch.anchor_kind='start';ch.anchor_word_index=0;ch.anchor_syllable_index=null;ch.anchor_word_text=''}
      }
      return;
    }
    if(si==null){
      if(cwi>wi)ch.anchor_word_index=cwi-1;
      else if(cwi===wi){
        if(wi>0){ch.anchor_word_index=wi-1;ch.anchor_syllable_index=null;ch.anchor_word_text=String(remainingWords[wi-1]?.text||'')}
        else if(remainingWords.length){ch.anchor_word_index=0;ch.anchor_syllable_index=null;ch.anchor_word_text=String(remainingWords[0]?.text||'')}
        else {ch.anchor_kind='start';ch.anchor_word_index=0;ch.anchor_syllable_index=null;ch.anchor_word_text=''}
      }
    }
  })
}
function commitLyricsInlineUnit(lineIndex,wordIndex,syllableIndex,value){
  const line=lyricsChordsEditorLyricsDraft?.[Number(lineIndex)];if(!line)return;
  let words=(line.words||[]).filter(w=>String(w.text||'').trim()).map(w=>JSON.parse(JSON.stringify(w)));
  if(!words.length)words=editorLineWords(line,Number(lineIndex)).map(w=>JSON.parse(JSON.stringify(w)));
  const wi=Number(wordIndex),word=words[wi];if(!word)return;const text=String(value??'').replace(/\s+/g,' ').trim();
  const original=syllableIndex==null?String(word.text||''):String(word.syllables?.[Number(syllableIndex)]?.text||'');if(text===original)return;
  ensureEventSnapshot(line);
  if(syllableIndex!=null&&Array.isArray(word.syllables)&&word.syllables.length){
    const si=Number(syllableIndex);if(text){word.syllables[si].text=text}else{word.syllables.splice(si,1);lcReanchorDeletedUnit(line,wi,si,word.syllables.length,words)}
    word.text=word.syllables.length?word.syllables.map(x=>String(x.text||'')).join(''):String(word.text||'');
    if(!word.syllables.length&&!text){words.splice(wi,1);lcReanchorDeletedUnit(line,wi,null,0,words)}
  }else if(text){word.text=text;word.syllables=[]}else{words.splice(wi,1);lcReanchorDeletedUnit(line,wi,null,0,words)}
  line.words=words;line.text=words.map(w=>String(w.text||'').trim()).filter(Boolean).join(' ');if(!line.text)line.text='.';
  lyricsChordsEditorFocus={kind:'lyrics',index:Number(lineIndex)};refreshLyricsChordsEditor();
}
function openLyricsChordsContextMenu(event,kind,index){event?.preventDefault?.();event?.stopPropagation?.();lcRememberScroll();closeLyricsChordsContextMenu();const ev=kind==='editor'?{}:lyricsChordsEditorEvent(kind,index);if(!ev)return false;if(kind!=='editor')lyricsChordsEditorFocus={kind,index:Number(index)};const disabled=kind==='chords'?!!ev.excluded:!!ev.disabled,labels={editor:'editor',lyrics:'linea lyrics',chords:'chord',markers:'marker'},menu=document.createElement('div');menu.id='lyricsChordsContextMenu';menu.className='lc-context-menu';const items=kind==='editor'?[['add-marker','+ Marker'],['paste','Incolla']]:[['goto','Go-To'],['edit','Modifica'],['copy','Copia'],['cut','Taglia'],['paste','Incolla'],['toggle',disabled?'Abilita':'Disabilita'],['merge','Accorpa con il successivo'],['delete','Elimina'],['restore','Ripristina']];if(kind==='lyrics')items.splice(6,0,['add-marker','+ Marker']);if(kind==='markers'&&ev.manual_lyric_anchor)items.splice(1,0,['marker-auto',tr('Restore automatic lyric placement','Ripristina posizione automatica')]);menu.innerHTML=`<div class="lc-context-title">${labels[kind]||'Evento'}</div>${items.map(([a,l])=>`<button type="button" role="menuitem" class="${a==='delete'?'danger-action':''}" data-lc-action="${a}">${l}</button>`).join('')}`;document.body.appendChild(menu);menu.querySelectorAll('[data-lc-action]').forEach(btn=>btn.addEventListener('click',()=>{const a=btn.dataset.lcAction;closeLyricsChordsContextMenu();if(a==='marker-auto')return restoreLyricsMarkerAutomatic(Number(index));if(a==='copy')return copyLyricsChordsItem();if(a==='cut')return cutLyricsChordsItem();if(a==='paste')return pasteLyricsChordsItem();lyricsChordsContextAction(a,kind,Number(index))}));const x=Math.max(8,Math.min(Number(event?.clientX||0),window.innerWidth-menu.offsetWidth-8)),y=Math.max(8,Math.min(Number(event?.clientY||0),window.innerHeight-menu.offsetHeight-8));menu.style.left=`${x}px`;menu.style.top=`${y}px`;return false}

let draggingLyricsMarkerIndex=-1;
function dragLyricsMarker(event,index){draggingLyricsMarkerIndex=Number(index);event.dataTransfer?.setData('application/x-mta-lyrics-marker',String(index));if(event.dataTransfer)event.dataTransfer.effectAllowed='move';event.stopPropagation();}
function allowLyricsMarkerDrop(event){if(draggingLyricsMarkerIndex>=0||event.dataTransfer?.types?.includes('application/x-mta-lyrics-marker'))event.preventDefault();}
function dropLyricsMarker(event,lineIndex){const raw=event.dataTransfer?.getData('application/x-mta-lyrics-marker');if(raw===''&&draggingLyricsMarkerIndex<0)return;event.preventDefault();event.stopPropagation();const index=raw!==''?Number(raw):draggingLyricsMarkerIndex;draggingLyricsMarkerIndex=-1;const marker=lyricsChordsEditorMarkersDraft?.[index],line=editorDraftLyrics()?.[Number(lineIndex)];if(!marker||!line||line.deleted)return;ensureEventSnapshot(marker);marker.manual_lyric_anchor=true;marker.anchor_lyric_time_ms=Number(line.time_ms||0);lyricsChordsEditorFocus={kind:'markers',index};refreshLyricsChordsEditor();}
function restoreLyricsMarkerAutomatic(index){const marker=lyricsChordsEditorMarkersDraft?.[Number(index)];if(!marker)return;ensureEventSnapshot(marker);marker.manual_lyric_anchor=false;marker.anchor_lyric_time_ms=null;refreshLyricsChordsEditor();}
function lyricsChordsEditorHtml(){
  const lyrics=editorDraftLyrics(),chords=lyricsChordsEditorDraft||[],byAnchor=new Map();
  chords.forEach((ch,ci)=>{const a=editorChordAnchor(ch),key=lcAnchorKey(a);if(!byAnchor.has(key))byAnchor.set(key,[]);byAnchor.get(key).push({ch,ci,a})});
  for(const list of byAnchor.values())list.sort((x,y)=>Number(x.ch.anchor_order||0)-Number(y.ch.anchor_order||0)||Number(x.ch.time_ms||0)-Number(y.ch.time_ms||0));
  const chip=({ch,ci})=>`<span class="lc-chord-wrap ${ch.excluded?'excluded':''} ${ch.deleted?'deleted':''}"><button type="button" draggable="${ch.deleted?'false':'true'}" class="lc-chord ${lyricsChordsEditorSelected===ci?'selected':''} ${ch.manual_anchor?'manual':'auto'}" onclick="event.stopPropagation();selectLyricsChord(${ci})" oncontextmenu="return openLyricsChordsContextMenu(event,'chords',${ci})" ondragstart="dragLyricsChord(event,${ci})" ondragover="event.preventDefault()" ondrop="dropLyricsChordOnChord(event,${ci})" ondblclick="event.stopPropagation();lcRememberScroll();editDraftEvent('chords',${ci})" title="Doppio click: modifica chord · Click destro: menu chord · trascina qui per sequenza">${esc(transposeChordLabel(ch.chord,current.pitch_semitones||0))}</button></span>`;
  // Editor/PDF share this rule: insert every active marker immediately before
  // the first lyric whose START timestamp is >= the marker's timestamp.
  // Explicit lyric anchors override only the visual association, not marker time.
  const markersFor=(li)=>{
    const times=lyrics.map(l=>Number(l.time_ms||0));
    return (lyricsChordsEditorMarkersDraft||[]).map((m,mi)=>({m,mi})).filter(({m})=>{
      if(m.deleted||m.disabled)return false;
      if(m.manual_lyric_anchor){
        return Number(m.anchor_lyric_time_ms)===times[li];
      }
      const target=times.findIndex(t=>t>=Number(m.time_ms||0));
      return target===li;
    }).sort((a,b)=>Number(a.m.time_ms||0)-Number(b.m.time_ms||0)||a.mi-b.mi);
  };
  const timingIssues=MtaLyricsTiming.issues(lyrics,projectDurationMs(),current?.merish_lyric_highlight);
  const rows=lyrics.map((line,li)=>{const words=editorLineWords(line,li),lineCtx=`oncontextmenu="return openLyricsChordsContextMenu(event,'lyrics',${li})"`;const startCh=(byAnchor.get(`${li}:start:0:x`)||[]).map(chip).join(''),endKey=`${li}:end:${Math.max(0,words.length-1)}:x`,endCh=(byAnchor.get(endKey)||[]).map(chip).join('');const markers=markersFor(li).map(({m,mi})=>`<span class="lc-marker-chip ${m.disabled?'disabled':''} ${m.deleted?'deleted':''}" draggable="true" ondragstart="dragLyricsMarker(event,${mi})" ondblclick="event.stopPropagation();lcRememberScroll();editDraftEvent('markers',${mi})" oncontextmenu="return openLyricsChordsContextMenu(event,'markers',${mi})" title="Trascina su una riga lyrics per associare · Doppio click: modifica · Click destro: menu marker">⚑ ${esc(m.label)}${m.manual_lyric_anchor?' · Manual':''}</span>`).join('');const wordHtml=words.map((w,wi)=>{const units=editorWordUnits(w),wordLevel=(byAnchor.get(`${li}:word:${wi}:x`)||[]).map(chip).join(''),unitHtml=units.map((u,si)=>{const syll=u.syllable==null?null:si,key=`${li}:word:${wi}:${syll==null?'x':syll}`,syllableChips=(byAnchor.get(key)||[]).map(chip).join(''),chips=(si===0?wordLevel:'')+syllableChips;return `<span class="lc-syllable-anchor" ondragover="event.preventDefault()" ondrop="if(draggingLyricsMarkerIndex<0)dropLyricsChord(event,${li},${wi},${syll==null?'null':syll},'word')" onclick="assignSelectedLyricsChordPart(event,${li},${wi},${syll==null?'null':syll})"><span class="lc-chord-slot">${chips}</span><span class="lc-syllable lc-lyrics-inline" contenteditable="true" spellcheck="false" data-original-text="${esc(u.text)}" onclick="if(lyricsChordsEditorSelected>=0){assignSelectedLyricsChordPart(event,${li},${wi},${syll==null?'null':syll})}else event.stopPropagation()" ondblclick="event.stopPropagation();lcRememberScroll();editDraftEvent('lyrics',${li})" onkeydown="return lyricsInlineKey(event)" onblur="commitLyricsInlineUnit(${li},${wi},${syll==null?'null':syll},this.textContent)">${esc(u.text)}</span></span>`}).join('');return `<span class="lc-word" ondblclick="event.stopPropagation();lcRememberScroll();editDraftEvent('lyrics',${li})" oncontextmenu="return openLyricsWordContextMenu(event,${li},${wi})">${unitHtml}</span>`}).join('');return `<div class="lc-line ${line.disabled?'lc-disabled':''} ${line.deleted?'lc-deleted':''}" ${lineCtx} ondragover="allowLyricsMarkerDrop(event)" ondrop="dropLyricsMarker(event,${li})"><div class="lc-marker-row">${markers}${lyricsTimingWarningHtml(timingIssues.filter(issue=>issue.lineIndex===li),lyrics,'combined')}${String(line.text||'').length>=40?`<span class="lc-long-line-warning" role="status">⚠ ${tr('Long lyric: split this line','Riga lyrics lunga: dividila')} <button type="button" onclick="event.stopPropagation();splitLongLyricsEditorLine(${li})">${tr('Split','Dividi')}</button></span>`:''}</div><button type="button" class="lc-time lc-time-edit" onclick="event.stopPropagation();lcRememberScroll();editLyricsLineTime(${li})">${esc(lyricsChordsEditorPosition(line.time_ms||0))}</button><div class="lc-content"><div class="lc-edge-anchor lc-edge-start" ondragover="event.preventDefault()" ondrop="dropLyricsChord(event,${li},0,null,'start')" onclick="assignSelectedLyricsChord(${li},0,null,'start')"><span class="lc-chord-slot">${startCh}</span><span>◂</span></div><div class="lc-words">${wordHtml||`<span class="lc-token">${esc(line.text||'.')}</span>`}</div><div class="lc-edge-anchor lc-edge-end" ondragover="event.preventDefault()" ondrop="dropLyricsChord(event,${li},${Math.max(0,words.length-1)},null,'end')" onclick="assignSelectedLyricsChord(${li},${Math.max(0,words.length-1)},null,'end')"><span class="lc-chord-slot">${endCh}</span><span>▸</span></div></div></div>`}).join('');
  const selected=lyricsChordsEditorSelected>=0?chords[lyricsChordsEditorSelected]:null;
  return `<div class="lyrics-chords-editor"><div class="lc-editor-fixed-toolbar"><div class="workflow-note"><b>Editor Lyrics + Chords + Markers</b> · questa vista contiene solo l'editor combinato Lyrics + Chords + Markers. Formato tempo: <code>m:ss.mmm</code>/<code>mm:ss.mmm</code>. Gli anchor ◂/▸ rappresentano inizio/fine riga. Trascina/clicca un chord su una sillaba o su una posizione interna della parola, oppure su un anchor o un altro chord. Click destro su una parola: <b>Dividi qui</b>.</div><div class="lc-toolbar">${timingIssues.length?`<button type="button" class="utility-btn secondary" data-timing-fix-all onclick="applyLyricsTimingRepair('combined')">${tr('Fix all timing problems','Correggi tutti i tempi')}</button>`:''}<button class="utility-btn" onclick="undoLyricsChordsEditor()" ${lyricsChordsEditorUndoStack.length?'':'disabled'}>Undo</button><button class="utility-btn" onclick="redoLyricsChordsEditor()" ${lyricsChordsEditorRedoStack.length?'':'disabled'}>Redo</button><button class="utility-btn" onclick="cutLyricsChordsItem()">Taglia</button><button class="utility-btn" onclick="copyLyricsChordsItem()">Copia</button><button class="utility-btn" onclick="pasteLyricsChordsItem()">Incolla</button><button class="utility-btn primary lc-save-btn" onclick="saveLyricsChordsEditor()">Salva</button><button class="utility-btn secondary" onclick="addLyricsEditorLine()">+ Lyrics</button><button class="utility-btn secondary" onclick="promptLyricsShift()">Delay lyrics (ms)</button><button class="utility-btn secondary" onclick="promptChordsShift()">Delay chords (ms)</button><button class="utility-btn secondary" onclick="exportLyricsChordsJson()">Esporta JSON</button><label class="utility-btn secondary">Importa JSON<input type="file" accept=".json,application/json" hidden onchange="importLyricsChordsJson(this)"></label><button class="utility-btn secondary" onclick="addChordEditorEvent()">+ Chord</button><button class="utility-btn secondary" onclick="addInstrumentalSection()">+ Instrumental</button><button class="utility-btn secondary" onclick="resetLyricsChordAnchors()">Reset anchor</button><button class="utility-btn secondary" onclick="openLyricsPdfStylePanel()">Stile PDF</button></div></div><div class="lc-editor-scroll" oncontextmenu="if(event.target===this)return openLyricsChordsContextMenu(event,'editor',-1)"><div class="lc-grid">${rows||'<div class="workflow-note">Nessuna lyric.</div>'}</div>${selected?`<div class="workflow-note">Chord selezionato: <b>${esc(selected.chord)}</b></div>`:''}</div><div class="utility-actions lc-editor-footer"><button class="utility-btn primary" onclick="saveLyricsChordsEditor()">Salva</button><button class="utility-btn secondary" onclick="closeLyricsChordsEditor()">Chiudi</button></div></div>`
}
function refreshLyricsChordsEditor(){lcRememberScroll();lcCommitHistory();const body=document.querySelector('.utility-modal .lyrics-chords-editor');if(!body)return restoreLyricsChordsEditorModal();body.outerHTML=lyricsChordsEditorHtml();lcRestoreScroll()}
function restoreLyricsChordsEditorModal(){lcCommitHistory();showUtilityModal('Editor Lyrics + Chords + Markers',lyricsChordsEditorHtml());const modal=document.querySelector('.utility-modal');modal?.classList.remove('meta-expanded-modal');modal?.classList.add('lyrics-chords-editor-modal');lcRestoreScroll()}
function openLyricsChordsEditor(){if(!current)return;lyricsChordsEditorLyricsDraft=JSON.parse(JSON.stringify(current.lyrics||[]));lyricsChordsEditorDraft=JSON.parse(JSON.stringify(current.chords||[]));lyricsChordsEditorMarkersDraft=JSON.parse(JSON.stringify(current.markers||[]));lyricsChordsEditorOriginalDraft={lyrics:JSON.parse(JSON.stringify(current.lyrics||[])),chords:JSON.parse(JSON.stringify(current.chords||[])),markers:JSON.parse(JSON.stringify(current.markers||[]))};lyricsChordsEditorSelected=-1;lyricsChordsEditorFocus=null;lyricsChordsEditorScrollTop=0;lyricsChordsEditorUndoStack=[];lyricsChordsEditorRedoStack=[];lyricsChordsEditorHistoryState=lcSnapshot();restoreLyricsChordsEditorModal()}
function selectLyricsChord(index){const next=Number(index);if(lyricsChordsEditorSelected===next){lyricsChordsEditorSelected=-1;if(lyricsChordsEditorFocus?.kind==='chords'&&Number(lyricsChordsEditorFocus.index)===next)lyricsChordsEditorFocus=null}else{lyricsChordsEditorSelected=next;lyricsChordsEditorFocus={kind:'chords',index:next}}refreshLyricsChordsEditor()}
function resetLyricsChordAnchors(){(lyricsChordsEditorDraft||[]).forEach(ch=>{if(ch.manual_anchor){ensureEventSnapshot(ch);ch.manual_anchor=false;ch.anchor_line_time_ms=null;ch.anchor_word_index=null;ch.anchor_word_text='';ch.anchor_kind='word';ch.anchor_syllable_index=null;ch.anchor_char_offset=null;ch.anchor_order=0}});lyricsChordsEditorSelected=-1;refreshLyricsChordsEditor()}

function closeLyricsChordsEditor(){if(lyricsChordsSaving)return toast('Salvataggio in corso… attendere');if(!lyricsChordsEditorHasChanges()){lyricsChordsEditorOriginalDraft=null;return closeUtilityModal()}showLyricsChordsClosePrompt()}
function showLyricsChordsSaving(){const host=document.querySelector('.lyrics-chords-editor')||document.querySelector('.utility-card');if(!host)return;host.querySelector('.lc-saving-overlay')?.remove();const x=document.createElement('div');x.className='lc-saving-overlay';x.innerHTML='<div class="lc-saving-card"><div class="lc-saving-spinner"></div><b>Salvataggio in corso…</b><p>Attendere: Lyrics, Chords e Markers vengono persistiti nel progetto.</p></div>';host.appendChild(x)}
async function saveLyricsChordsEditor(){if(!current||lyricsChordsSaving)return;lyricsChordsSaving=true;lcRememberScroll();showLyricsChordsSaving();const chordsBefore=JSON.parse(JSON.stringify(current.chords||[]));current.lyrics=JSON.parse(JSON.stringify(lyricsChordsEditorLyricsDraft||[])).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));current.chords=JSON.parse(JSON.stringify(lyricsChordsEditorDraft||[])).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));for(const ch of current.chords){if(ch.manual_override&&!ch.deleted){const label=String(ch.chord||'').trim().toLowerCase();if(label&&!current.chord_manual_recency?.includes(label))current.chord_manual_recency=[...(current.chord_manual_recency||[]),label].slice(-80)}}current.markers=JSON.parse(JSON.stringify(lyricsChordsEditorMarkersDraft||[])).sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));try{const saved=await api('/api/projects/'+current.id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(current)});await syncNativeProjectFile(saved.id);current=saved;projectDirty=false;lastHistoryState=projectSnapshot();lyricsChordsEditorOriginalDraft=null;closeUtilityModal();render();await refreshGeneratedChordsTrackForMutation(chordsBefore,current.chords,'modifiche editor Chords');toast('Lyrics/Chords/Markers salvati nel progetto')}catch(e){document.querySelector('.lc-saving-overlay')?.remove();toast('Salvataggio non riuscito: '+e.message)}finally{lyricsChordsSaving=false}}

function defaultLyricsPdfStyle(){return {title:{style:'bold',size:18,color:'#111111'},subtitle:{style:'normal',size:11,color:'#333333'},bpm:{style:'normal',size:11,color:'#333333'},lyrics:{style:'normal',size:11,color:'#111111'},chords:{style:'bold',size:9,color:'#7B1FA2'},markers:{style:'bold',size:12,color:'#204A87'},line_spacing:8,marker_section_spacing:10}}
function normalizeLyricsPdfStyle(){current.lyrics_pdf_style=current.lyrics_pdf_style||defaultLyricsPdfStyle();const d=defaultLyricsPdfStyle();for(const k of ['title','subtitle','bpm','lyrics','chords','markers'])current.lyrics_pdf_style[k]={...d[k],...(current.lyrics_pdf_style[k]||{})};current.lyrics_pdf_style.line_spacing=Math.max(0,Math.min(48,Number(current.lyrics_pdf_style.line_spacing??d.line_spacing)||0));current.lyrics_pdf_style.marker_section_spacing=Math.max(0,Math.min(72,Number(current.lyrics_pdf_style.marker_section_spacing??d.marker_section_spacing)||0));return current.lyrics_pdf_style}
function pdfStyleRow(key,label){const s=normalizeLyricsPdfStyle()[key];return `<div class="pdf-style-row"><b>${label}</b><label>Tipo<select data-pdf-style="${key}" data-field="style"><option value="normal" ${s.style==='normal'?'selected':''}>Normal</option><option value="bold" ${s.style==='bold'?'selected':''}>Bold</option><option value="italic" ${s.style==='italic'?'selected':''}>Italic</option></select></label><label>Size<input type="number" min="6" max="48" step="0.5" value="${Number(s.size)}" data-pdf-style="${key}" data-field="size"></label><label>Colore<input type="color" value="${esc(s.color)}" data-pdf-style="${key}" data-field="color"></label></div>`}
function openLyricsPdfStylePanel(){if(!current)return;const style=normalizeLyricsPdfStyle();showUtilityModal('Stile PDF Lyrics + Chords',`<div class="pdf-style-panel"><div class="workflow-note">Le impostazioni vengono salvate nel progetto e sono condivise da anteprima e PDF finale.</div>${pdfStyleRow('title','Titolo')}${pdfStyleRow('subtitle','Sottotitolo / artista / tonalità')}${pdfStyleRow('bpm','BPM')}${pdfStyleRow('lyrics','Lyrics')}${pdfStyleRow('chords','Chords')}${pdfStyleRow('markers','Markers / sezioni')}<div class="pdf-style-row pdf-line-spacing"><b>Interlinea lyrics</b><label>Distanza tra una riga di lyrics e gli accordi/lyrics della riga successiva<input id="lyricsPdfLineSpacing" type="number" min="0" max="48" step="1" value="${Number(style.line_spacing)}"></label><span class="hint">0 = compatta · 8 = default · valori maggiori aumentano lo spazio verticale.</span></div><div class="pdf-style-row pdf-line-spacing"><b>Distanza sezioni marker</b><label>Spazio verticale tra una sezione marker e la sezione successiva<input id="lyricsPdfMarkerSectionSpacing" type="number" min="0" max="72" step="1" value="${Number(style.marker_section_spacing)}"></label><span class="hint">0 = nessuno spazio extra · 10 = default · aumenta la separazione visiva tra le sezioni.</span></div><div class="utility-actions"><button class="utility-btn primary" onclick="saveLyricsPdfStylePanel()">Salva stile</button><button class="utility-btn secondary" onclick="closeUtilityModal()">Annulla</button></div></div>`)}
async function saveLyricsPdfStylePanel(){if(!current)return;const style=normalizeLyricsPdfStyle();$$('[data-pdf-style]').forEach(el=>{const k=el.dataset.pdfStyle,f=el.dataset.field;if(!style[k])return;style[k][f]=f==='size'?Math.max(6,Math.min(48,Number(el.value)||11)):el.value});style.line_spacing=Math.max(0,Math.min(48,Number($('#lyricsPdfLineSpacing')?.value??style.line_spacing)||0));style.marker_section_spacing=Math.max(0,Math.min(72,Number($('#lyricsPdfMarkerSectionSpacing')?.value??style.marker_section_spacing)||0));current.lyrics_pdf_style=style;markDirty(20);try{await save();closeUtilityModal();toast('Stile PDF salvato nel progetto')}catch(e){toast(e.message)}}
async function extractMarkersFromTrack(trackId){if(!current)return;const t=trackById(trackId)||(selectedTrack()||current.tracks?.[0]);if(!t)return toast('Seleziona una traccia da analizzare');if(!confirm(`Analizzare automaticamente "${t.name}" e creare i marker delle sezioni musicali rilevate? I marker esistenti vicini verranno preservati evitando duplicati.`))return;try{const state=await runTextAnalysisAndWait(current.id,t.id,'markers','');current=await api(`/api/projects/${current.id}`);render();toast(`Marker estratti: ${state?.result?.count||current.markers?.length||0}`)}catch(e){toast(e.message)}}
async function extractMarkersFromSelectedTrack(){const t=selectedTrack()||current?.tracks?.[0];return extractMarkersFromTrack(t?.id||'')}
async function runTextAnalysisAndWait(projectId,trackId,kind,choice=""){
  if(!trackId)return null;const labels={lyrics:'Lyrics',chords:'Chords',markers:'Markers / sezioni'},label=labels[kind]||kind;let query=[];if(choice&&kind!=='markers')query.push(`${kind==='lyrics'?'model':'engine'}=${encodeURIComponent(choice)}`);if(kind==='lyrics'&&$('#lyricsAdvancedAlignment')?.checked)query.push('advanced_alignment=true');const suffix=query.length?'?'+query.join('&'):'';const job=await api(`/api/projects/${projectId}/tracks/${trackId}/extract-${kind}-jobs${suffix}`,{method:'POST'});for(;;){const state=await api(`/api/media-jobs/${job.id}`);showMediaProgress(`Estrazione ${label}`,state.progress,state.message,mediaPartialText(state),state.cancel_supported&&['queued','running'].includes(state.status)?job.id:'');if(state.status==='completed')return state;if(state.status==='failed'||state.status==='cancelled')throw new Error(state.error||(state.status==='cancelled'?`Estrazione ${kind} annullata`:`Estrazione ${kind} non riuscita`));await new Promise(resolve=>setTimeout(resolve,500))}}

let metaPlaybackScrollIndex={lyrics:-1,chords:-1,markers:-1};
function metaSelectionSet(kind){return metaMultiSelection[kind]||null}
function metaEventClick(event,kind,index){
  // Never replace list nodes between clicks: doing so cancels dblclick/inline edit,
  // blurs the last lyric row and resets scrollTop to zero.
  const set=metaSelectionSet(kind);if(!set||event?.target?.closest?.('[data-meta-inline]'))return;
  const n=Number(index);
  if(event?.metaKey||event?.ctrlKey){event.preventDefault();event.stopPropagation();set.has(n)?set.delete(n):set.add(n)}
  else if(set.size){set.clear();set.add(n)}
  document.querySelectorAll(`.meta-line[data-meta-kind="${kind}"]`).forEach(row=>row.classList.toggle('meta-multi-selected',set.has(Number(row.dataset.eventIndex))));
}
function clearMetaMultiSelection(kind=null){if(kind){metaSelectionSet(kind)?.clear();return}Object.values(metaMultiSelection).forEach(set=>set.clear())}
function metaKindLabel(kind,count=1){if(kind==='chords')return 'chords';if(kind==='markers')return count===1?'marker':'markers';return count===1?'lyric':'lyrics'}
async function deleteSelectedMetaEvents(kind){const set=metaSelectionSet(kind);if(!set?.size)return;const indexes=[...set].map(Number).filter(Number.isFinite).sort((a,b)=>b-a),count=indexes.length,label=metaKindLabel(kind,count);if(!confirm(`Cancellare ${count} ${label} selezionati?`))return;const chordsBefore=kind==='chords'?JSON.parse(JSON.stringify(current.chords||[])):null;checkpointHistory();for(const index of indexes){if(index>=0&&index<(current[kind]||[]).length)current[kind].splice(index,1)}set.clear();const reason=kind==='chords'?'eliminazione batch chords':kind==='markers'?'eliminazione batch markers':'eliminazione batch lyrics';await saveMetaQuickEdit(chordsBefore,reason);if(kind==='chords')refreshTimelineChordLane();toast(`${count} ${label} eliminati`)}
async function setSelectedMetaEventsEnabled(kind,enabled){const set=metaSelectionSet(kind);if(!set?.size)return;const indexes=[...set].map(Number).filter(Number.isFinite).sort((a,b)=>a-b),count=indexes.length,label=metaKindLabel(kind,count),chordsBefore=kind==='chords'?JSON.parse(JSON.stringify(current.chords||[])):null;checkpointHistory();for(const index of indexes){const item=current?.[kind]?.[index];if(!item)continue;ensureEventSnapshot(item);if(kind==='chords')item.excluded=!enabled;else{item.deleted=false;item.disabled=!enabled}}await saveMetaQuickEdit(chordsBefore,`${enabled?'riabilitazione':'disabilitazione'} batch ${label}`);if(kind==='chords')refreshTimelineChordLane();refreshMetaPanels();toast(`${count} ${label} ${enabled?'riabilitati':'disabilitati'}`)}
function metaEventInactive(kind,item){return !!item?.deleted||(kind==='chords'?!!item?.excluded:!!item?.disabled)}
function metaEventStateClass(kind,item){return `${kind==='lyrics'||kind==='chords'?' meta-editable':''}${item?.deleted?' meta-deleted':''}${kind==='chords'&&item?.excluded?' meta-disabled':''}${kind==='lyrics'&&item?.disabled?' meta-disabled':''}`}
function refreshMetaPanels(){
  const scrolls=[...document.querySelectorAll('#metaPane .meta-list,#expandedMetaBody .meta-list')].map(el=>el.scrollTop);
  const normal=document.querySelector('#metaPane .meta-tabs-content');if(normal)normal.outerHTML=metaPanelBodyHtml(false);
  const expanded=$('#expandedMetaBody');if(expanded)expanded.innerHTML=metaPanelBodyHtml(true);
  [...document.querySelectorAll('#metaPane .meta-list,#expandedMetaBody .meta-list')].forEach((el,i)=>{el.scrollTop=scrolls[i]||0});
  syncTimedMetaPanel(playCursorMs)
}
async function saveMetaQuickEdit(chordsBefore=null,chordReason='modifica chord',refreshBounds=null){if(!current)return;try{const projectId=current.id;const previousZoneSignature=lastMetronomeZoneSignature;const newZoneSignature=metronomeZoneSignature(current);const saved=await api('/api/projects/'+projectId,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(current)});if(current?.id!==projectId)return;current=saved;projectDirty=false;lastHistoryState=projectSnapshot();refreshMetaPanels();refreshTimelineMarkers();const bounds=refreshBounds||(chordsBefore?chordTrackRefreshBounds(chordsBefore,saved.chords):null);if(bounds&&hasGeneratedChordsTrack()){await enqueueChordsRefresh(bounds.oldTimeMs,bounds.newTimeMs,chordReason)}lastMetronomeZoneSignature=newZoneSignature;if(saved.metronome_mode==='zones'&&previousZoneSignature!==null&&previousZoneSignature!==newZoneSignature){
      render();
    }void syncNativeProjectFile(projectId)}catch(e){toast(e.message||'Salvataggio non riuscito')}}
function metaRawValue(kind,item){return kind==='chords'?String(item?.chord||''):kind==='markers'?String(item?.label||''):String(item?.text||'')}
function metaDisplayValue(kind,item){return kind==='chords'?transposeChordLabel(item?.chord||'',current?.pitch_semitones||0):kind==='markers'?String(item?.label||''):String(item?.text||'')}
function beginMetaInlineEdit(event,kind,index,field='value'){
  event?.preventDefault?.();event?.stopPropagation?.();if(!['lyrics','chords','markers'].includes(kind))return false;const item=current?.[kind]?.[Number(index)],host=event?.currentTarget;if(!item||!host)return false;
  const input=document.createElement('input');input.className=field==='time'?'meta-inline-input meta-inline-time':'meta-inline-input';input.dataset.metaInline='1';input.value=field==='time'?lyricsChordsEditorPosition(item.time_ms||0):metaRawValue(kind,item);host.replaceChildren(input);input.focus();input.select();if(kind==='chords'&&field==='value')attachChordShortcutPopover(input,host);
  const cancel=()=>{closeChordShortcutPopover();refreshMetaPanels()};const commit=async()=>{if(input.dataset.committed==='1')return;input.dataset.committed='1';if(!input.isConnected)return;const chordsBefore=kind==='chords'?JSON.parse(JSON.stringify(current.chords||[])):null,oldTime=Number(item.time_ms||0),value=String(input.value??'').trim();if(field==='time'){const ms=parseLyricsChordsEditorPosition(value);if(!Number.isFinite(ms)){toast('Timestamp non valido: usa m:ss.mmm o mm:ss.mmm');return cancel()}ensureEventSnapshot(item);item.time_ms=ms;if(kind==='lyrics'&&oldTime!==ms)(current.chords||[]).forEach(ch=>{if(ch.manual_anchor&&Number(ch.anchor_line_time_ms)===oldTime){ensureEventSnapshot(ch);ch.anchor_line_time_ms=ms}})}else{if(!value){toast(kind==='chords'?'Il chord non può essere vuoto':'La lyric non può essere vuota');return cancel()}ensureEventSnapshot(item);if(kind==='chords'){item.chord=value;item.manual_override=true;const history=(current.chord_manual_recency||[]).filter(x=>x!==value.toLowerCase());history.push(value.toLowerCase());current.chord_manual_recency=history.slice(-80)}else if(kind==='markers')item.label=value;else{if(String(item.text||'')!==value)item.words=[];item.text=value}}current[kind].sort((a,b)=>Number(a.time_ms||0)-Number(b.time_ms||0));closeChordShortcutPopover();await saveMetaQuickEdit(chordsBefore,field==='time'?'spostamento chord':'modifica chord')};
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}else if(e.key==='Escape'){e.preventDefault();input.dataset.committed='1';cancel()}});input.addEventListener('blur',commit,{once:true});return false
}
function closeMetaContextMenu(){document.querySelector('#metaContextMenu')?.remove()}
function openMetaContextMenu(event,kind,index){if(!['lyrics','chords','markers'].includes(kind))return false;event?.preventDefault?.();event?.stopPropagation?.();closeMetaContextMenu();const item=current?.[kind]?.[Number(index)];if(!item)return false;const set=metaSelectionSet(kind);if(set&&(event?.metaKey||event?.ctrlKey)){set.has(Number(index))?set.delete(Number(index)):set.add(Number(index));refreshMetaPanels()}else if(set&&set.size&&!set.has(Number(index))){set.clear();set.add(Number(index));refreshMetaPanels()}if(set&&!set.size)set.add(Number(index));const selected=[...(set||new Set([Number(index)]))].map(Number).filter(i=>current?.[kind]?.[i]),multiCount=selected.length,inactive=metaEventInactive(kind,item),allInactive=selected.length>0&&selected.every(i=>metaEventInactive(kind,current[kind][i])),allActive=selected.length>0&&selected.every(i=>!metaEventInactive(kind,current[kind][i])),menu=document.createElement('div');menu.id='metaContextMenu';menu.className='lc-context-menu meta-context-menu';const shortcut=(label,key)=>`<span class="context-menu-label">${label}</span><kbd class="context-shortcut">${key}</kbd>`;menu.innerHTML=`<div class="lc-context-title">${kind==='chords'?'Chord':kind==='markers'?'Marker':'Lyrics'}${multiCount>1?` · ${multiCount} selezionati`:''}</div><button type="button" data-meta-action="goto">Go-To</button><button type="button" data-meta-action="edit" ${multiCount>1?'disabled':''}>Modifica</button><button type="button" data-meta-action="disable-selected" ${multiCount>1?(allInactive?'disabled':''):'hidden'}>Disabilita selezionati</button><button type="button" data-meta-action="disable" ${multiCount>1||inactive?'disabled':''}>Disabilita</button>${multiCount>1&&set?`<button type="button" class="danger-action" data-meta-action="delete-selected">${shortcut(`Cancella ${multiCount} selezionati`,'⌫')}</button>`:`<button type="button" class="danger-action" data-meta-action="delete">${shortcut('Cancella','⌫')}</button>`}<button type="button" data-meta-action="enable-selected" ${multiCount>1?(allActive?'disabled':''):'hidden'}>Riabilita selezionati</button><button type="button" data-meta-action="enable" ${multiCount>1||!inactive?'disabled':''}>Riabilita</button>`;document.body.appendChild(menu);menu.querySelectorAll('[data-meta-action]').forEach(btn=>btn.addEventListener('click',()=>{if(btn.disabled)return;const action=btn.dataset.metaAction;closeMetaContextMenu();if(action==='delete-selected')return deleteSelectedMetaEvents(kind);if(action==='disable-selected')return setSelectedMetaEventsEnabled(kind,false);if(action==='enable-selected')return setSelectedMetaEventsEnabled(kind,true);metaContextAction(action,kind,Number(index),event)}));const x=Math.max(8,Math.min(Number(event?.clientX||0),window.innerWidth-menu.offsetWidth-8)),y=Math.max(8,Math.min(Number(event?.clientY||0),window.innerHeight-menu.offsetHeight-8));menu.style.left=`${x}px`;menu.style.top=`${y}px`;return false}
async function metaContextAction(action,kind,index,event){const item=current?.[kind]?.[Number(index)];if(!item)return;if(action==='goto'){goToTimestamp(item.time_ms);return}if(action==='edit'){const row=document.querySelector(`.meta-line[data-meta-kind="${kind}"][data-event-index="${Number(index)}"] .meta-value`);if(row)return beginMetaInlineEdit({preventDefault(){},stopPropagation(){},currentTarget:row},kind,index,'value');return}const chordsBefore=kind==='chords'?JSON.parse(JSON.stringify(current.chords||[])):null;if(action==='delete'&&(kind==='chords'||kind==='markers')){checkpointHistory();current[kind].splice(Number(index),1);await saveMetaQuickEdit(chordsBefore,kind==='chords'?'eliminazione chord':'eliminazione marker');if(kind==='chords')refreshTimelineChordLane();return}ensureEventSnapshot(item);if(action==='disable'){if(kind==='chords')item.excluded=true;else{item.deleted=false;item.disabled=true}}else if(action==='delete'){item.deleted=true}else if(action==='enable'){if(kind==='chords')item.excluded=false;else{item.deleted=false;item.disabled=false}}await saveMetaQuickEdit(chordsBefore,action==='disable'?'disabilitazione chord':action==='enable'?'riabilitazione chord':'modifica chord')}
document.addEventListener('click',e=>{if(!e.target.closest?.('#metaContextMenu'))closeMetaContextMenu()});
function syncTimedMetaPanel(timeMs){
  if(!current)return;
  const running=playbackActuallyRunning()||(typeof waPlaybackActive!=='undefined'&&waPlaybackActive&&!waPlaybackPaused);
  for(const kind of ['lyrics','chords','markers']){
    const enabled=kind==='lyrics'?!!current.show_lyrics_playback:kind==='chords'?!!current.show_chords_playback:!!current.show_markers_playback;
    const rows=[...document.querySelectorAll(`.meta-line[data-meta-kind="${kind}"]`)];
    rows.forEach(row=>row.classList.remove('active-playback'));
    if(!enabled||!running){metaPlaybackScrollIndex[kind]=-1;continue}
    const arr=current[kind]||[];let idx=-1;
    for(let i=0;i<arr.length;i++){if(!eventIsActive(arr[i],kind))continue;if(Number(arr[i].time_ms||0)<=Number(timeMs||0))idx=i;else break}
    if(idx<0)continue;
    const active=rows.filter(row=>Number(row.dataset.eventIndex)===idx);
    active.forEach(row=>row.classList.add('active-playback'));
    if(metaPlaybackScrollIndex[kind]!==idx){active.forEach(row=>row.scrollIntoView({block:'nearest',behavior:'auto'}));metaPlaybackScrollIndex[kind]=idx}
  }
  const markerLines=[...document.querySelectorAll('.project-marker-line[data-marker-index]')];
  let activeIndex=-1;
  if(running&&current.show_markers_playback){
    (current.markers||[]).forEach((marker,i)=>{if(!marker.deleted&&!marker.disabled&&Number(marker.time_ms||0)<=Number(timeMs||0))activeIndex=i});
  }
  markerLines.forEach(el=>{
    const i=Number(el.dataset.markerIndex),marker=current.markers?.[i];
    el.classList.toggle('marker-playback-active',i===activeIndex);
    el.classList.toggle('marker-playback-exact',running&&!!marker&&!marker.deleted&&!marker.disabled&&Math.abs(Number(timeMs||0)-Number(marker.time_ms||0))<=90);
  });
}
function metaPanelBodyHtml(expanded=false){
  const config={lyrics:['text','Lyrics'],chords:['chord','Chords'],markers:['label','Markers']},[key,label]=config[mixerMetaTab]||config.lyrics,source=current[mixerMetaTab]||[],rows=source.map((x,index)=>({x,index}));const editable=['lyrics','chords','markers'].includes(mixerMetaTab);const displayValue=x=>mixerMetaTab==='chords'?transposeChordLabel(x[key],current.pitch_semitones||0):x[key];const resetButton=mixerMetaTab==='lyrics'?`<button class="tool danger" onclick="resetTimedData('lyrics')">Reset lyrics</button>`:mixerMetaTab==='chords'?`<button class="tool danger" onclick="resetTimedData('chords')">Reset chords</button>`:'';const hasLyrics=(current.lyrics||[]).some(x=>eventIsActive(x,'lyrics')),hasChords=(current.chords||[]).some(x=>eventIsActive(x,'chords'));const editor=`<button class="tool accent" onclick="openLyricsChordsEditor()">Editor Lyrics + Chords + Markers</button>`;const exports=mixerMetaTab==='lyrics'&&hasLyrics?`<button class="tool" onclick="downloadProjectLyrics(false)">TXT Lyrics</button>${hasChords?`<button class="tool" onclick="downloadProjectLyrics(true)">TXT Lyrics + Chords</button><button class="tool" onclick="downloadProjectChordPro()">ChordPro</button>`:''}<button class="tool" onclick="openLyricsPdfStylePanel()">Stile PDF</button><button class="tool" onclick="previewProjectLyricsPdf()">Anteprima PDF</button><button class="tool" onclick="downloadProjectLyricsPdf()">Salva PDF</button>`:'';const markerExtract=mixerMetaTab==='markers'?`<button class="tool" onclick="extractMarkersFromSelectedTrack()">Estrai markers</button>`:'';const lineHtml=rows.map(({x,index})=>`<div class="meta-line${metaEventStateClass(mixerMetaTab,x)} ${metaSelectionSet(mixerMetaTab)?.has(index)?'meta-multi-selected':''}" data-meta-kind="${mixerMetaTab}" data-event-index="${index}" data-time-ms="${Number(x.time_ms||0)}" ${editable?`onclick="metaEventClick(event,'${mixerMetaTab}',${index})" oncontextmenu="return openMetaContextMenu(event,'${mixerMetaTab}',${index})"`:''}><time ${editable?`ondblclick="return beginMetaInlineEdit(event,'${mixerMetaTab}',${index},'time')" title="Doppio click per modificare il timestamp"`:''}>${fmtTime(x.time_ms/1000)}</time><span class="meta-value" ${editable?`ondblclick="return beginMetaInlineEdit(event,'${mixerMetaTab}',${index},'value')" title="Doppio click per modificare"`:''}>${esc(displayValue(x))}</span></div>`).join('');return `<div class="meta-tabs-content ${expanded?'meta-expanded-content':''}"><div class="meta-list">${lineHtml||`<div class="hint">No synchronized ${label.toLowerCase()} yet.</div>`}</div><div class="meta-actions"><button class="tool" onclick="editTimed('${mixerMetaTab}')">Edit ${label.toLowerCase()}</button>${resetButton}${markerExtract}${editor}${exports}</div>${expanded?'':`<textarea id="lyrics" hidden>${esc(linesToText(current.lyrics,'text'))}</textarea><textarea id="chords" hidden>${esc(linesToText(current.chords,'chord'))}</textarea><textarea id="markers" hidden>${esc(linesToText(current.markers,'label'))}</textarea>`}</div>`;
}

/* r189 deterministic WebAudio transport: one AudioContext clock, one scheduled source per track. */
let waPlaybackActive=false,waPlaybackPaused=false,waRenderFilters=false,waStartCtxTime=0,waStartCursorMs=0,waMasterBus=null,waDecodedBuffers=new MtaPlaybackPrep.BufferCache(),waMasterMixMode=false,waMasterRefreshTimer=null;
function waProjectCursorMs(){
  if(!waPlaybackActive||!audioCtx)return playCursorMs;
  if(waPlaybackPaused)return waStartCursorMs;
  return Math.max(0,waStartCursorMs+(audioCtx.currentTime-waStartCtxTime)*1000*tempoRatio());
}
function waMediaOffsetSeconds(cursorMs){return Math.max(0,Number(cursorMs||0)/1000/Math.max(.0001,tempoRatio()))}
function waTrackGain(track,item=null){return trackAudibleNow(track)?dbToGain(Number(track?.volume_db||0)+(item?.gainBaked?0:trackGainDb(track))):0}
function waDisconnectItem(item,stop=true){
  if(!item)return;
  for(const source of item.sourceNodes||[item.sourceNode]){try{if(stop)source?.stop();source?.disconnect()}catch(e){}}
  for(const node of [item.sourceNode,item.gainNode,item.panner,item.splitter,...(item.analysers||[])])try{node?.disconnect()}catch(e){}
  item.sourceNode=null;
}
function waStopSources(){for(const item of trackPlaybacks)if(item.wa){for(const node of item.sourceNodes||[item.sourceNode])try{node?.stop();node?.disconnect()}catch(e){}item.sourceNodes=[];item.sourceNode=null}}
function waCreateTrackGraph(track,buffer,renderFilters=false){
  const gainBaked=trackGainBaked(track,renderFilters);
  const gainNode=audioCtx.createGain(),panner=audioCtx.createStereoPanner();
  gainNode.gain.value=waTrackGain(track,{gainBaked});panner.pan.value=clampPan(track?.pan||0);
  gainNode.connect(panner);panner.connect(waMasterBus);
  const analysers=[];let splitter=null;
  if(current?.realtime_meter_enabled){
    if(Number(track?.channels||buffer?.numberOfChannels||2)===1){const a=audioCtx.createAnalyser();a.fftSize=1024;panner.connect(a);analysers.push(a)}
    else{splitter=audioCtx.createChannelSplitter(2);const l=audioCtx.createAnalyser(),r=audioCtx.createAnalyser();l.fftSize=r.fftSize=1024;panner.connect(splitter);splitter.connect(l,0);splitter.connect(r,1);analysers.push(l,r)}
  }
  return {trackId:track.id,wa:true,rawTimeline:waRawTimelineBuffers.has(buffer),gainBaked,buffer,gainNode,panner,analysers,splitter,channels:Number(track?.channels||buffer?.numberOfChannels||2),respectMuteSolo:true,meterData:{}};
}
function invalidateTrackAudioCache(trackId){const needle=`:${trackId}:`;for(const key of [...waDecodedBuffers.keys()])if(String(key).includes(needle)&&!String(key).includes(':raw:'))waDecodedBuffers.delete(key)}
function waSourceForTrack(track,renderFilters){
  const dry=track.kind!=='midi'&&track.filename&&!(renderFilters&&(track.inserts||[]).some(x=>x.enabled))&&Math.abs(Number(current?.pitch_semitones||0))<.001&&Math.abs(tempoRatio()-1)<.000001;
  return dry?{direct:true,rawTimeline:true,url:`/api/projects/${current.id}/audio/${encodeURIComponent(track.filename)}`}:{...playbackSourceForTrack(track,renderFilters),rawTimeline:false};
}
const waRawTimelineBuffers=new WeakSet();
let waPreparation=null;
function waPrepUpdate(phase,track='',done=null,total=null){
  const p=waPreparation;if(!p)return;
  if(done!==null)p.done=done;if(total!==null)p.total=total;
  p.phase=phase;p.track=track;
  const elapsed=Math.round((performance.now()-p.started)/1000),count=p.total?`${p.done}/${p.total}`:'';
  MtaPlaybackPrep.showProgress(p,tr('Preparing audio','Preparazione audio'),p.total?Math.min(95,5+p.done/p.total*88):-1,phase+(track?' · '+track:''),`${count} · ${elapsed}s`);
}
async function waDecodeTrack(track,renderFilters,cacheBust=false){
  const info=waSourceForTrack(track,renderFilters),revision=String(track?.waveform_revision||'0'),key=`${current.id}:${track.id}:${info.rawTimeline?'raw':renderFilters?1:0}:${revision}:${info.url}`;
  if(cacheBust)waDecodedBuffers.delete(key);
  const buffer=await waDecodedBuffers.get(key,async()=>{
    const url=info.url+(info.url.includes('?')?'&':'?')+`wa=${encodeURIComponent(cacheBust?Date.now():revision)}`;
    waPrepUpdate(info.rawTimeline?tr('Loading source audio','Caricamento sorgente audio'):tr('Rendering timeline / inserts on server','Rendering timeline / insert sul server'),track.name);
    const resp=await fetch(url);if(!resp.ok)throw new Error(`Audio ${track.name}: ${resp.status}`);
    const ab=await resp.arrayBuffer();waPrepUpdate(tr('Decoding audio','Decodifica audio'),track.name);
    // decodeAudioData takes ownership: cloning large PCM payloads doubles RAM.
    return audioCtx.decodeAudioData(ab);
  });
  if(info.rawTimeline)waRawTimelineBuffers.add(buffer);
  return buffer;
}
let waMasterRefreshBusy=false,waMasterRefreshQueued=false;
function queueWebAudioMasterRefresh(){
  if(!waPlaybackActive)return;
  clearTimeout(waMasterRefreshTimer);
  waMasterRefreshTimer=setTimeout(()=>{waMasterRefreshTimer=null;void refreshWebAudioMasterMix();},180);
}
async function refreshWebAudioMasterMix(){
  if(!waPlaybackActive)return;
  if(waPlaybackPaused){timelineAudioDirty=true;return;}
  if(waMasterRefreshBusy){waMasterRefreshQueued=true;return;}
  if(!waMasterMixMode||(!(current.master_inserts||[]).some(x=>x.enabled)&&!(current.tracks||[]).some(t=>t.master_bypass))){
    await rebuildTimelinePlayback();return;
  }
  waMasterRefreshBusy=true;
  const previous=trackPlaybacks[0],pid=current.id;
  try{
    const buffer=await waDecodeMasterMix(waRenderFilters);
    if(!waPlaybackActive||waPlaybackPaused||current?.id!==pid||!trackPlaybacks.includes(previous)){timelineAudioDirty=true;return;}
    const item=waCreateTrackGraph({id:'__master_mix__',channels:2,volume_db:0,pan:0},buffer,false);
    item.masterMix=true;
    const startAt=audioCtx.currentTime+.025,cursor=waProjectCursorMs()+25*tempoRatio();
    waScheduleItem(item,startAt,cursor,true);
    previous.gainNode.gain.cancelScheduledValues(startAt);previous.gainNode.gain.setValueAtTime(previous.gainNode.gain.value,startAt);
    previous.gainNode.gain.linearRampToValueAtTime(0,startAt+.012);trackPlaybacks=[item];
    setTimeout(()=>waDisconnectItem(previous,true),45);
  }catch(error){toast(tr('Master processing failed','Processing master fallito')+': '+error.message);}
  finally{waMasterRefreshBusy=false;if(waMasterRefreshQueued){waMasterRefreshQueued=false;queueWebAudioMasterRefresh();}}
}
async function waDecodeMasterMix(renderFilters){
  const pid=current.id;if(projectDirty)await persistCurrentProject(false);
  const response=await fetch(`/api/projects/${pid}/preview-mix?format=wav&full_master=true&render_tracks=${renderFilters?'true':'false'}`);
  if(!response.ok)throw Error(tr('Master processing failed','Processing master fallito'));
  const buffer=await audioCtx.decodeAudioData(await response.arrayBuffer());
  if(current?.id!==pid)throw Error(tr('Project changed during audio preparation','Progetto cambiato durante la preparazione audio'));
  return buffer;
}
function waBuildMasterGraph(){
  waMasterBus=audioCtx.createGain();masterPlaybackGainNode=audioCtx.createGain();masterPlaybackGainNode.gain.value=waMasterMixMode?1:dbToGain(Number(current?.master_volume_db||0));
  waMasterBus.connect(masterPlaybackGainNode);masterPlaybackGainNode.connect(audioCtx.destination);
  masterMeterAnalysers=null;
  if(current?.realtime_meter_enabled){const split=audioCtx.createChannelSplitter(2),l=audioCtx.createAnalyser(),r=audioCtx.createAnalyser();l.fftSize=r.fftSize=1024;masterPlaybackGainNode.connect(split);split.connect(l,0);split.connect(r,1);masterMeterAnalysers=[l,r];masterMeterAnalysers.meterData={};masterMeterAnalysers.splitter=split}
}
function waScheduleItem(item,startAt,cursorMs,fadeIn=false){
  const raw=!item.masterMix&&item.rawTimeline;
  const segments=raw?MtaPlaybackPrep.clipPlan(trackById(item.trackId),item.buffer.duration,waMediaOffsetSeconds(cursorMs)):[{when:0,offset:waMediaOffsetSeconds(cursorMs),duration:item.buffer.duration-waMediaOffsetSeconds(cursorMs)}];
  item.sourceNodes=[];
  const offset=waMediaOffsetSeconds(cursorMs);if(!raw&&offset>=item.buffer.duration)return;
  const target=item.masterMix?1:waTrackGain(trackById(item.trackId),item);
  if(fadeIn){item.gainNode.gain.cancelScheduledValues(startAt);item.gainNode.gain.setValueAtTime(0,startAt);item.gainNode.gain.linearRampToValueAtTime(target,startAt+.012)}
  else item.gainNode.gain.setValueAtTime(target,startAt);
  for(const segment of segments){if(segment.duration<=0)continue;const source=audioCtx.createBufferSource();source.buffer=item.buffer;source.connect(item.gainNode);item.sourceNode=source;item.sourceNodes.push(source);source.start(startAt+segment.when,segment.offset,segment.duration)}
}
function waScheduleAll(cursorMs){
  const startAt=audioCtx.currentTime+.035;waStartCursorMs=Number(cursorMs||0);waStartCtxTime=startAt;waPlaybackPaused=false;
  if(!waMasterMixMode)scheduleMasterFades(cursorMs,startAt);
  for(const item of trackPlaybacks)if(item.wa)waScheduleItem(item,startAt,cursorMs,false);
}
async function prepareTimelinePlaybackBuffers(renderFilters){
  const projectId=current.id;let revision,tracks,buffers;
  do{
    revision=timelineAudioRevision;waPrepUpdate(tr('Saving project changes','Salvataggio modifiche progetto'));if(projectDirty)await persistCurrentProject(false);
    if(current?.id!==projectId)throw Error(tr('Project changed during audio preparation','Progetto cambiato durante la preparazione audio'));
    tracks=current.tracks||[];let done=0;waPrepUpdate(tr('Preparing tracks','Preparazione tracce'),'',0,tracks.length);
    buffers=await MtaPlaybackPrep.mapLimit(tracks,2,async t=>{const buffer=await waDecodeTrack(t,renderFilters,false);waPrepUpdate(tr('Track ready','Traccia pronta'),t.name,++done,tracks.length);return buffer});
    if(current?.id!==projectId)throw Error(tr('Project changed during audio preparation','Progetto cambiato durante la preparazione audio'));
  }while(revision!==timelineAudioRevision);
  return {tracks,buffers};
}
async function startWebAudioProjectPlayback(renderFilters=false,cursorMs=playCursorMs){
  const requestToken=++playbackToken,positionRevision=transportPositionRevision,projectId=current.id;
  audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();await audioCtx.resume();
  if(requestToken!==playbackToken||current?.id!==projectId)return;
  waStopSources();for(const item of trackPlaybacks)if(item.wa)for(const n of [item.gainNode,item.panner,item.splitter,...(item.analysers||[])])try{n?.disconnect()}catch(e){}
  trackPlaybacks=[];waMasterMixMode=(current.master_inserts||[]).some(x=>x.enabled)||(current.tracks||[]).some(t=>t.master_bypass);
  try{waMasterBus?.disconnect()}catch(e){};try{masterPlaybackGainNode?.disconnect()}catch(e){};waBuildMasterGraph();
  playbackBuffering=true;const preparation=waPreparation={started:performance.now(),done:0,total:0,phase:'',track:''};
  const prepTimer=setInterval(()=>{if(waPreparation===preparation)waPrepUpdate(waPreparation.phase,waPreparation.track)},1000);
  waPrepUpdate(tr('Preparing playback','Preparazione riproduzione'));
  try{
  if(waMasterMixMode){
    waPrepUpdate(tr('Rendering master inserts and mix on server','Rendering insert master e mix sul server'));
    const buffer=await waDecodeMasterMix(renderFilters);
    const item=waCreateTrackGraph({id:'__master_mix__',channels:2,volume_db:0,pan:0},buffer,false);
    item.masterMix=true;item.gainNode.gain.value=1;trackPlaybacks=[item];
  }else{
    const {tracks,buffers}=await prepareTimelinePlaybackBuffers(renderFilters);
    trackPlaybacks=tracks.map((t,i)=>waCreateTrackGraph(t,buffers[i],renderFilters));
  }
  if(requestToken!==playbackToken)throw Error(tr('Audio preparation cancelled','Preparazione audio annullata'));
  waPlaybackActive=true;waPlaybackPaused=false;waRenderFilters=!!renderFilters;renderedStemPlayback=!!renderFilters;renderedMasterPlayback=false;playAudio={waClock:true,paused:false,ended:false};
  waScheduleAll(positionRevision===transportPositionRevision?cursorMs:playCursorMs);playbackBuffering=false;MtaPlaybackPrep.hideProgress(preparation);
  if(current?.realtime_meter_enabled)startVuMeterLoop();
  if($('#playMaster')){$('#playMaster').textContent='❚❚';$('#playMaster').title='Pausa'}
  if(playRaf)cancelAnimationFrame(playRaf);playRaf=requestAnimationFrame(movePlayhead);
  return playAudio;
  }finally{clearInterval(prepTimer);if(waPreparation===preparation)waPreparation=null;MtaPlaybackPrep.hideProgress(preparation);playbackBuffering=false}
}
function updatePlaybackGains(){
  if(waPlaybackActive&&waMasterMixMode){queueWebAudioMasterRefresh();return;}
  if(waPlaybackActive){const now=audioCtx?.currentTime||0;for(const item of trackPlaybacks){if(!item.wa)continue;const t=trackById(item.trackId);item.gainNode?.gain.cancelScheduledValues(now);item.gainNode?.gain.setTargetAtTime(waTrackGain(t,item),now,.006)}return}
  const now=audioCtx?.currentTime||0;for(const item of trackPlaybacks){const track=trackById(item.trackId);if(!track||!item.gainNode)continue;item.gainNode.gain.cancelScheduledValues(now);item.gainNode.gain.setValueAtTime(playbackGainForTrack(track,item),now)}
}
async function refreshDynamicTrackPlayback(trackId){
  if(waPlaybackActive&&waMasterMixMode){queueWebAudioMasterRefresh();return;}
  if(!waPlaybackActive||waPlaybackPaused){return}
  const track=trackById(trackId),idx=trackPlaybacks.findIndex(x=>x.trackId===trackId&&x.wa);if(!track||idx<0)return;
  try{collect();await persistCurrentProject(false);const buffer=await waDecodeTrack(track,true,true);if(!waPlaybackActive)return;const old=trackPlaybacks[idx],replacement=waCreateTrackGraph(track,buffer,true),cursor=waProjectCursorMs(),startAt=audioCtx.currentTime+.025;waScheduleItem(replacement,startAt,cursor,true);const now=startAt,targetOld=old.gainNode?.gain.value||0;if(old.gainNode){old.gainNode.gain.cancelScheduledValues(now);old.gainNode.gain.setValueAtTime(targetOld,now);old.gainNode.gain.linearRampToValueAtTime(0,now+.012)}trackPlaybacks.splice(idx,1,replacement);setTimeout(()=>waDisconnectItem(old,true),45)}catch(e){console.warn('Aggiornamento live FX traccia fallito',trackId,e)}
}
function playbackActuallyRunning(){if(waPlaybackActive)return !waPlaybackPaused;const masterRunning=!!(playAudio&&!playAudio.paused&&!playAudio.ended);return masterRunning||trackPlaybacks.some(item=>item.audio&&!item.audio.paused&&!item.audio.ended)}
function stopPlayback(){
  waPreparation=null;if(typeof MtaPlaybackPrep!=='undefined')MtaPlaybackPrep.hideProgress();
  clearTimeout(waMasterRefreshTimer);waMasterRefreshTimer=null;
  if(waPlaybackActive){playCursorMs=waProjectCursorMs();waStopSources();for(const item of trackPlaybacks)for(const n of [item.gainNode,item.panner,item.splitter,...(item.analysers||[])])try{n?.disconnect()}catch(e){};trackPlaybacks=[];try{waMasterBus?.disconnect()}catch(e){};try{masterPlaybackGainNode?.disconnect()}catch(e){};waMasterBus=null;masterPlaybackGainNode=null;masterMeterAnalysers=null;waPlaybackActive=false;waPlaybackPaused=false;playAudio=null;meterRunToken++;if(playRaf){cancelAnimationFrame(playRaf);playRaf=null}if(meterRaf){cancelAnimationFrame(meterRaf);meterRaf=null}resetVuMeters();if($('#playMaster')){$('#playMaster').textContent='▶';$('#playMaster').title='Play / Preview'};clearTimedPlaybackOverlay();return}
  ++playbackToken;playbackBuffering=false;playbackPaused=false;transportClockRunning=false;transportClockCursorMs=playCursorMs;meterRunToken++;if(playRaf){cancelAnimationFrame(playRaf);playRaf=null}if(meterRaf){cancelAnimationFrame(meterRaf);meterRaf=null}if(playAudio){playAudio.pause();playAudio.currentTime=0;playAudio=null}for(const item of trackPlaybacks){try{item.audio.pause();item.audio.currentTime=0;item.audio.removeAttribute('src');item.audio.load()}catch(e){}}trackPlaybacks=[];masterMeterAnalysers=null;masterPlaybackGainNode=null;renderedMasterPlayback=false;renderedStemPlayback=false;resetVuMeters();clearTimedPlaybackOverlay()
}
function pausePlayback(){if(waPlaybackActive){playCursorMs=waProjectCursorMs();waStartCursorMs=playCursorMs;waPlaybackPaused=true;waStopSources();if(playRaf){cancelAnimationFrame(playRaf);playRaf=null}if($('#playMaster')){$('#playMaster').textContent='▶';$('#playMaster').title='Riprendi'};return}if(!playAudio&&!trackPlaybacks.length)return;pauseTransportClock();if(playAudio)playAudio.pause();for(const item of trackPlaybacks)try{item.audio.pause()}catch(e){};playbackPaused=true}
async function resumePlayback(){if(waPlaybackActive&&timelineAudioDirty){await rebuildTimelinePlayback();return}if(waPlaybackActive){await audioCtx.resume();waScheduleAll(playCursorMs);if($('#playMaster')){$('#playMaster').textContent='❚❚';$('#playMaster').title='Pausa'};if(!playRaf)playRaf=requestAnimationFrame(movePlayhead);if(current?.realtime_meter_enabled&&!meterRaf)startVuMeterLoop();return}return previewMaster()}
function seekTransport(deltaMs){return goToTimestamp(playCursorMs+deltaMs)}
function goTransportStart(){return goToTimestamp(Math.max(0,MtaMusicalClock.origin(current||{})))}
async function previewMaster(){if(!current||!current.tracks.length)return;try{collect();if(waPlaybackActive)stopPlayback();else if(playAudio||trackPlaybacks.length)stopPlayback();const render=!!current.render_preview_enabled;setRenderPlaybackPreparing(render);await startWebAudioProjectPlayback(render,playCursorMs);setRenderPlaybackPreparing(false);toast(render?'Playback WebAudio sincronizzato · FX renderizzati per traccia':'Playback WebAudio sincronizzato')}catch(e){setRenderPlaybackPreparing(false);stopPlayback();toast(e.message)}}
function movePlayhead(){if(waPlaybackActive){if(waPlaybackPaused)return;playCursorMs=waProjectCursorMs();const x=playCursorMs/1000*pxPerSec;if($('#playhead'))$('#playhead').style.left=x+'px';followPlayhead(x);updateTransportPositionDisplay();updateTimedPlaybackOverlay(playCursorMs);playRaf=requestAnimationFrame(movePlayhead);return}const clock=dynamicClockAudio();if(!clock||clock.paused)return;playCursorMs=(renderedMasterPlayback?clock.currentTime:transportMediaSeconds())*1000*tempoRatio();playRaf=requestAnimationFrame(movePlayhead)}
function updateVuMeters(token=meterRunToken){
  if(token!==meterRunToken)return;if(!current?.realtime_meter_enabled||!playbackActuallyRunning()){resetVuMeters();meterRaf=null;return}
  if(waPlaybackActive){for(const item of trackPlaybacks){const a=item.analysers||[];if(item.channels===1){const m=analyserLevel(a[0],item,'m');setVu(`#vu-${item.trackId}-M`,m);latchPeak(`#peak-${item.trackId}`,m)}else{const l=analyserLevel(a[0],item,'l'),r=analyserLevel(a[1],item,'r');setVu(`#vu-${item.trackId}-L`,l);setVu(`#vu-${item.trackId}-R`,r);latchPeak(`#peak-${item.trackId}`,Math.max(l,r))}}if(masterMeterAnalysers?.length===2){const l=analyserLevel(masterMeterAnalysers[0],masterMeterAnalysers,'l'),r=analyserLevel(masterMeterAnalysers[1],masterMeterAnalysers,'r');setVu('#vu-master-L',l);setVu('#vu-master-R',r);latchPeak('#peak-master',Math.max(l,r))}meterRaf=requestAnimationFrame(()=>{if(token===meterRunToken)updateVuMeters(token)});return}
  meterRaf=requestAnimationFrame(()=>{if(token===meterRunToken)updateVuMeters(token)})
}

/* r189 editor-only automatic syllabification. The persisted lyric text is unchanged. */
function editorAutoSyllableParts(token){
  const raw=String(token||'');if(!raw.trim())return [raw];const letters=/[A-Za-zÀ-ÖØ-öø-ÿ]/;let first=0,last=raw.length-1;while(first<raw.length&&!letters.test(raw[first]))first++;while(last>=first&&!letters.test(raw[last]))last--;if(first>last)return[raw];const prefix=raw.slice(0,first),core=raw.slice(first,last+1),suffix=raw.slice(last+1),vowels='aeiouyàèéìòóùAEIOUYÀÈÉÌÒÓÙ';const parts=[];let start=0,seen=false;for(let i=0;i<core.length;i++){const ch=core[i];if(vowels.includes(ch)){seen=true;continue}if(seen&&i+1<core.length&&vowels.includes(core[i+1])){parts.push(core.slice(start,i+1));start=i+1;seen=false}}if(start<core.length)parts.push(core.slice(start));if(!parts.length)parts.push(core);parts[0]=prefix+parts[0];parts[parts.length-1]+=suffix;return parts.filter(Boolean)
}
function editorWordUnits(word){
  const existing=(word?.syllables||[]).filter(s=>String(s.text||'').trim());if(existing.length)return existing.map((s,i)=>({text:String(s.text),syllable:i,start_ms:Number(s.start_ms??word.start_ms??0),end_ms:Number(s.end_ms??s.start_ms??word.end_ms??0),auto:false}));
  const parts=editorAutoSyllableParts(String(word?.text||''));const start=Number(word?.start_ms||0),end=Math.max(start,Number(word?.end_ms||start)),span=Math.max(1,end-start);return parts.map((text,i)=>({text,syllable:i,start_ms:Math.round(start+span*i/parts.length),end_ms:Math.round(start+span*(i+1)/parts.length),auto:true}))
}

/* r189 stable RMS meters with attack/release smoothing; prevents flashing and inert meters. */
function analyserLevel(analyser,cacheOwner,key){
  if(!analyser)return 0;cacheOwner.meterData=cacheOwner.meterData||{};cacheOwner.meterSmooth=cacheOwner.meterSmooth||{};
  const data=cacheOwner.meterData[key]||(cacheOwner.meterData[key]=new Float32Array(analyser.fftSize));analyser.getFloatTimeDomainData(data);
  let sum=0,peak=0;for(const x of data){sum+=x*x;peak=Math.max(peak,Math.abs(x))}const rms=Math.sqrt(sum/Math.max(1,data.length));const db=20*Math.log10(Math.max(1e-6,rms));let pct=Math.max(0,Math.min(100,(db+60)/60*100));
  if(peak>.98)pct=Math.max(pct,99.5);const prev=Number(cacheOwner.meterSmooth[key]||0),coef=pct>prev?.58:.16,smoothed=prev+(pct-prev)*coef;cacheOwner.meterSmooth[key]=smoothed;return smoothed
}

/* Materialize editor-only automatic syllables when a syllable is edited inline. */
function commitLyricsInlineUnit(lineIndex,wordIndex,syllableIndex,value){
  const line=lyricsChordsEditorLyricsDraft?.[Number(lineIndex)];if(!line)return;let words=(line.words||[]).filter(w=>String(w.text||'').trim()).map(w=>JSON.parse(JSON.stringify(w)));if(!words.length)words=editorLineWords(line,Number(lineIndex)).map(w=>JSON.parse(JSON.stringify(w)));const wi=Number(wordIndex),word=words[wi];if(!word)return;
  if(syllableIndex!=null&&(!Array.isArray(word.syllables)||!word.syllables.length)){word.syllables=editorWordUnits(word).map(x=>({start_ms:x.start_ms,end_ms:x.end_ms,text:x.text}))}
  const text=String(value??'').replace(/\s+/g,' ').trim(),si=syllableIndex==null?null:Number(syllableIndex),original=si==null?String(word.text||''):String(word.syllables?.[si]?.text||'');if(text===original)return;ensureEventSnapshot(line);
  if(si!=null&&word.syllables?.length){if(text)word.syllables[si].text=text;else{word.syllables.splice(si,1);lcReanchorDeletedUnit(line,wi,si,word.syllables.length,words)}word.text=word.syllables.map(x=>String(x.text||'')).join('');if(!word.syllables.length&&!text){words.splice(wi,1);lcReanchorDeletedUnit(line,wi,null,0,words)}}else if(text){word.text=text;word.syllables=[]}else{words.splice(wi,1);lcReanchorDeletedUnit(line,wi,null,0,words)}
  line.words=words;line.text=words.map(w=>String(w.text||'').trim()).filter(Boolean).join(' ');if(!line.text)line.text='.';lyricsChordsEditorFocus={kind:'lyrics',index:Number(lineIndex)};refreshLyricsChordsEditor()
}

// r176: AI Arranger / Remix planning UX. This UI never claims that audio has been generated.
async function openAiRemixPanel(contextTrackId=null){
  if(!current?.id){toast(tr('Open a project first','Apri prima un progetto'));return;}
  let catalog;
  try{catalog=await api('/api/ai-arranger/catalog')}catch(e){toast(e.message);return;}
  const presets=catalog.presets.map(x=>`<option value="${esc(x.id)}">${esc(uiLanguage==='it'?x.it:x.en)}</option>`).join('');
  const models=catalog.models.map(x=>`<option value="${esc(x.id)}">${esc(x.name)} · ${x.available?tr('ready','pronto'):tr('not installed','non installato')}</option>`).join('');
  const tracks=(current.tracks||[]).map(x=>`<option value="${esc(x.id)}" ${x.id===contextTrackId?'selected':''}>${esc(x.name)}</option>`).join('');
  const sourceTrack=contextTrackId&&trackById(contextTrackId)?contextTrackId:null;
  showUtilityModal('AI Arranger / Remix',`<div class="ai-arranger"><div class="arranger-tabs" role="tablist" aria-label="Impostazioni Arranger"><button id="aiTab-source" role="tab" aria-selected="true" aria-controls="aiPane-source" onclick="aiArrangerTab('source')">${tr('Source','Sorgente')}</button><button id="aiTab-arrangement" role="tab" aria-selected="false" aria-controls="aiPane-arrangement" onclick="aiArrangerTab('arrangement')">${tr('Arrangement','Arrangiamento')}</button><button id="aiTab-execution" role="tab" aria-selected="false" aria-controls="aiPane-execution" onclick="aiArrangerTab('execution')">${tr('Execution','Esecuzione')}</button></div>${currentUser?.native_single_user?`<div class="ace-summary"><strong id="aiAceSummary">${tr('Checking ACE-Step…','Verifica ACE-Step…')}</strong><progress id="aiAceSummaryProgress" hidden></progress><button onclick="aiArrangerTab('execution')">${tr('Setup','Configura')}</button></div>`:''}<div class="arranger-options"><section id="aiPane-source" role="tabpanel" aria-labelledby="aiTab-source">
    <fieldset><legend>${tr("1 · Source and interval","1 · Sorgente e intervallo")}</legend><div class="arranger-grid">
    <label>${tr("Input audio","Sorgente audio")}<select id="aiInputSource" onchange="document.getElementById('aiInputTrackWrap').hidden=this.value!=='track'"><option value="master" ${sourceTrack?'':'selected'}>Master Out (mute / solo / FX)</option><option value="track" ${sourceTrack?'selected':''}>${tr("Single track","Traccia singola")}</option></select></label>
    <label id="aiInputTrackWrap" ${sourceTrack?'':'hidden'}>${tr("Input track","Traccia sorgente")}<select id="aiInputTrack">${(current.tracks||[]).map(x=>`<option value="${esc(x.id)}" ${x.id===sourceTrack?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label>${tr("Processing scope","Intervallo")}<select id="aiRemixScope" onchange="document.getElementById('aiRemixRangeWrap').hidden=this.value!=='range'"><option value="range" selected>${tr("Time range","Intervallo temporale")}</option><option value="project">${tr("Entire source","Sorgente intera")}</option></select></label>
    <div id="aiRemixRangeWrap" class="arranger-grid arranger-wide"><label>${tr("Start (seconds)","Inizio (secondi)")}<input id="aiRemixStartSec" type="number" min="0" max="86400" step="0.001" value="0"></label><label>${tr("End (seconds)","Fine (secondi)")}<input id="aiRemixEndSec" type="number" min="0" max="86400" step="0.001" value="10"></label><small class="arranger-wide hint">${tr("Only the selected interval is sent to AI","Solo l’intervallo selezionato viene inviato all’AI")}</small></div>
    </div></fieldset>
    </section><section id="aiPane-arrangement" role="tabpanel" aria-labelledby="aiTab-arrangement" hidden><fieldset><legend>${tr("2 · Arrangement","2 · Arrangiamento")}</legend><div class="arranger-grid">
    <label>${tr("Mode","Modalità")}<select id="aiRemixMode" onchange="document.getElementById('aiSwapOptions').hidden=this.value!=='instrument_swap'"><option value="rearrange">AI Arranger</option><option value="auto_remix">Auto-Remix</option><option value="instrument_swap">Instrument Swap</option></select></label>
    <div id="aiSwapOptions" class="arranger-grid arranger-wide" hidden><label>${tr("Source track","Traccia sorgente")}<select id="aiSwapTrack">${tracks}</select></label><label>${tr("Target instrument","Strumento sostitutivo")}<input id="aiSwapTarget" type="text" maxlength="100" value="Saxophone"></label></div>
    <label>${tr("AI model","Modello AI")}<select id="aiRemixModel">${models}</select></label>
    <label>Preset<select id="aiRemixPreset">${presets}</select></label>
    <label class="arranger-wide">${tr("Style description","Descrizione dello stile")}<textarea id="aiRemixPrompt" rows="3" maxlength="3000" placeholder="Describe your target arrangement or remix..."></textarea></label>

    <label class="arranger-wide">${tr('Intensity','Intensità')} <button type="button" class="arranger-info" aria-label="${tr('About intensity','Informazioni sull’intensità')}" aria-controls="aiIntensityHelp" aria-expanded="false" onclick="aiIntensityHelpToggle(this)">i</button><output id="aiRemixStrengthValue">60%</output><input id="aiRemixStrength" type="range" min="0" max="100" value="60" oninput="document.getElementById('aiRemixStrengthValue').textContent=this.value+'%'"></label>
    <p id="aiIntensityHelp" class="hint arranger-wide" hidden>${tr('Intensity controls how strongly ACE reinterprets the source: lower values stay closer to the original; higher values allow larger changes in style and arrangement. It is not volume or a guarantee of musical preservation.','L’intensità regola quanto ACE reinterpreta la sorgente: valori bassi restano più vicini all’originale; valori alti consentono maggiori cambiamenti di stile e arrangiamento. Non è il volume e non garantisce la conservazione degli elementi musicali.')}</p></div></fieldset>
    <fieldset><legend>${tr("3 · Preserve","3 · Elementi da mantenere")}</legend><div class="arranger-checks">
    <label><input id="aiKeepChords" type="checkbox" checked> ${tr("Preserve chords","Preserva accordi")}</label>
    <label><input id="aiKeepStructure" type="checkbox" checked> ${tr("Preserve sections","Preserva struttura")}</label>
    <label><input id="aiKeepTempo" type="checkbox" checked> ${tr("Preserve tempo","Preserva BPM")}</label>
    <label><input id="aiKeepMelody" type="checkbox" checked> ${tr("Preserve melody","Preserva melodia")}</label>
    <label><input id="aiKeepVoice" type="checkbox"> ${tr("Preserve vocals","Preserva voce")}</label>
    </div><p class="hint">${tr("Preservation is best effort.","La conservazione degli elementi musicali non è garantita.")}</p></fieldset>
    </section><section id="aiPane-execution" role="tabpanel" aria-labelledby="aiTab-execution" hidden><fieldset><legend>${tr("4 · Execution","4 · Esecuzione")}</legend><div class="arranger-grid">
    <label>${tr("Maximum processing time (minutes)","Tempo massimo di elaborazione (minuti)")}<input id="aiInferenceTimeoutMinutes" type="number" min="1" max="240" step="1" value="60"></label>
    <p class="hint">${tr("Default: 60 min; adjustable from 1 to 240 min. Processing timeout, not audio duration. Remote service limits may apply.","Predefinito: 60 min; modificabile da 1 a 240 min. È il limite di elaborazione, non la durata del brano. Restano applicabili i limiti del servizio remoto.")}</p></div></fieldset>
    ${currentUser?.native_single_user?`<section id="aiAceNativeTools"><h3>ACE-Step</h3><p id="aiAceState" role="status"></p>
    <p class="hint">${tr('Choosing Local installs official ACE-Step and its dependencies and starts the server. Model weights may download automatically (several GB).','Selezionando Locale si installano ACE-Step ufficiale e le dipendenze e si avvia il server. I modelli possono essere scaricati automaticamente (diversi GB).')}</p>
    <div class="arranger-grid"><label>${tr('Execution','Esecuzione')}<select id="aiAceMode" onchange="aiAceModeChanged()"><option value="">${tr('Choose…','Scegli…')}</option><option value="local">${tr('Local','Locale')}</option><option value="remote">${tr('MTA server','Server MTA')}</option></select></label>
    <label>${tr('MTA server HTTPS URL','URL HTTPS server MTA')}<input id="aiAceRemoteUrl" type="url" placeholder="https://mta.example.org" autocomplete="off"></label></div>
    <input id="aiAceRemoteToken" type="hidden" value=""><button onclick="aiAceSaveConnection()">${tr('Connect / retry','Collega / riprova')}</button>
    <div id="aiAceProgressPanel" hidden role="status" aria-live="polite"><label id="aiAceProgressLabel" for="aiAceProgress"></label><progress id="aiAceProgress" style="width:100%"></progress><small id="aiAceProgressDetail"></small></div>
    <div id="aiAccountApproval" role="status"></div><div class="form-actions"><button id="aiAceInstallButton" onclick="aiAceInstall()">${tr('Install / repair','Installa / ripara')}</button><button id="aiAceStartButton" onclick="aiAceStart()">${tr('Start','Avvia')}</button><button id="aiAceStopButton" onclick="aiAceStop()">${tr('Stop','Ferma')}</button><button onclick="aiAceRefresh()">${tr('Refresh','Aggiorna')}</button><button onclick="aiAceTest()">${tr('Test generation','Prova generazione')}</button></div></section>`:''}
    </section></div>
<p class="hint">${tr("Generated audio is added as a new track. The original is preserved.","L’audio generato viene aggiunto come nuova traccia. L’originale resta conservato.")}</p>
    <div class="form-actions"><button class="utility-btn" onclick="testAiArrangerWorker()">${tr("Test worker","Verifica worker")}</button><button class="utility-btn" onclick="planAiRemix()">${tr("Plan","Pianifica")}</button><button id="aiRemixGenerateButton" class="utility-btn primary" onclick="generateAndAddAiRemix()">${tr("Generate + Add track","Genera + aggiungi traccia")}</button></div>
    <div id="aiRemixJobProgress" class="arranger-status" hidden role="status" aria-live="polite"><label id="aiRemixJobLabel">${tr("Preparing AI job…","Preparazione del job AI…")}</label><progress style="display:block;width:100%" aria-label="AI generation in progress"></progress><div class="arranger-meters"><div><small>${tr("Elapsed time","Tempo trascorso")}</small><strong id="aiMeterElapsed">—</strong></div><div><small>CPU</small><strong id="aiMeterCpu">—</strong><small id="aiMeterCpuNote"></small></div><div><small>GPU</small><strong id="aiMeterGpu">—</strong><small id="aiMeterGpuNote"></small></div></div><small id="aiRemixJobElapsed" class="arranger-detail"></small><p id="aiRemixJobHint" class="hint"></p></div>
    <div class="form-actions"><button class="utility-btn" onclick="window.mtaAiJobs?.open()">${tr("AI jobs · status and controls","Job AI · elenco e controlli")}</button><button class="utility-btn" onclick="closeUtilityModal()">${tr("Close and continue in background","Chiudi e continua in background")}</button></div><pre id="aiRemixPlanResult" style="white-space:pre-wrap;max-height:4rem;overflow:auto"></pre></div>`);
  aiArrangerTab('source');
  if(currentUser?.native_single_user)aiAceRefresh();
  aiArrangerWatchActive();
}
function aiArrangerTab(name){
  for(const key of ['source','arrangement','execution']){
    const tab=document.getElementById('aiTab-'+key),pane=document.getElementById('aiPane-'+key);
    if(tab){tab.setAttribute('aria-selected',String(key===name));tab.tabIndex=key===name?0:-1;}
    if(pane)pane.hidden=key!==name;
  }
}
async function planAiRemix(action="plan"){
  if(!current?.id)return;
  const val=id=>document.getElementById(id)?.value;
  const yes=id=>!!document.getElementById(id)?.checked;
  const timeoutMinutes=Number(val('aiInferenceTimeoutMinutes')??60);
  if(!Number.isInteger(timeoutMinutes)||timeoutMinutes<1||timeoutMinutes>240){
    const output=document.getElementById('aiRemixPlanResult');
    if(output)output.textContent='Maximum processing time must be 1–240 minutes / Il tempo massimo deve essere tra 1 e 240 minuti';
    return;
  }
  const mode=val('aiRemixMode');
  const body={inference_timeout_seconds:timeoutMinutes*60,input_source:val('aiInputSource')||'master',...(val('aiInputSource')==='track'?{input_track_id:val('aiInputTrack')}:{}),model_id:val('aiRemixModel'),preset_id:val('aiRemixPreset'),prompt:val('aiRemixPrompt')||'',strength:Number(val('aiRemixStrength')),preserve_chords:yes('aiKeepChords'),preserve_structure:yes('aiKeepStructure'),preserve_tempo:yes('aiKeepTempo'),preserve_melody:yes('aiKeepMelody'),preserve_voice:yes('aiKeepVoice')};
  if(val('aiRemixScope')==='range'){
    const start=Number(val('aiRemixStartSec')),end=Number(val('aiRemixEndSec'));
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>86400){
      const output=document.getElementById('aiRemixPlanResult');
      if(output)output.textContent=tr('Invalid time interval','Intervallo temporale non valido');
      return;
    }
    body.scope='range';body.start_ms=Math.round(start*1000);body.end_ms=Math.round(end*1000);
    if(body.end_ms<=body.start_ms)return;
  }
  if(mode!=='rearrange'){body.mode=mode;body.instrument_swaps=mode==='instrument_swap'?[{track_id:val('aiSwapTrack'),target_instrument:val('aiSwapTarget')}]:[];}
  const route=(mode==='rearrange'?'ai-arranger/':'remix/')+(action==='generate-and-add'?'start-generation':action);
  const output=document.getElementById('aiRemixPlanResult');
  const generating=action==='generate-and-add';
  const progress=document.getElementById('aiRemixJobProgress');
  const button=document.getElementById('aiRemixGenerateButton');
  let elapsedTimer=null;
  if(generating){
    if(button?.disabled)return;
    if(button)button.disabled=true;
    if(progress)progress.hidden=false;
    aiArrangerRenderProgress({state:'submitting',message:'Submitting AI job / Invio richiesta AI'});
    output.textContent='';
    const since=Date.now();
    const updateElapsed=()=>{
      const elapsed=document.getElementById('aiRemixJobElapsed');
      if(elapsed)elapsed.textContent=`Elapsed / Trascorso: ${Math.floor((Date.now()-since)/1000)} s`;
    };
    updateElapsed();
    elapsedTimer=setInterval(updateElapsed,1000);
  }
  try{const plan=await api(`/api/projects/${encodeURIComponent(current.id)}/${route}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(action==='generate-and-add'){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('mta:ai-job-accepted',{detail:plan}));if(output.isConnected)output.textContent=tr('Job accepted: ','Job accettato: ')+plan.job_id+' · '+tr('Awaiting current server status','In attesa dello stato corrente');await aiArrangerWatchActive(true);}else{output.textContent=JSON.stringify({status:plan.status,mode:plan.mode||'rearrange',prompt:plan.prompt,input_source:plan.input_source,input_track_id:plan.input_track_id,constraints:plan.constraints,backend_available:plan.backend_available,warnings:plan.warnings},null,2)}}catch(e){if(output.isConnected)output.textContent=`${tr('AI generation failed','Generazione AI fallita')}: ${aiFriendlyError(e.message)}`;if(generating)aiArrangerRenderProgress({state:'failed',message:e.message},true); }finally{if(elapsedTimer!==null)clearInterval(elapsedTimer);if(!generating){if(progress?.isConnected)progress.hidden=true;if(button?.isConnected)button.disabled=false;}}
}

let aiArrangerWatchTimer=null;
let aiArrangerElapsedTimer=null;
let aiArrangerLastSnapshot=null;
let aiArrangerPolling=false;
let aiArrangerWatchEpoch=0;
let aiArrangerPollFailures=0;
let aiArrangerCancelPending=false;
function aiFriendlyError(message){
 const value=String(message||'');
 if(value==='ACE_SETUP_IN_PROGRESS')return tr('ACE-Step is installing or starting. Follow its progress in Execution.','ACE-Step si sta installando o avviando. Segui l’avanzamento in Esecuzione.');
 if(value==='ACE_SETUP_REQUIRED')return tr('Start or repair local ACE-Step in Execution.','Avvia o ripara ACE-Step locale in Esecuzione.');
 if(value==='MTA_ACCOUNT_REQUIRED')return tr('Connect your MTA server account first.','Collega prima il tuo account sul server MTA.');
 if(value.includes('No trusted AI inference executable'))return tr('ACE-Step is not ready. Select Local in Execution to install and start it, or connect an MTA server.','ACE-Step non è pronto. Seleziona Locale in Esecuzione per installarlo e avviarlo, oppure collega un server MTA.');
 const stages={'Preparing / Preparazione':tr('Preparing','Preparazione'),'Encoding / Codifica':tr('Encoding','Codifica'),'DiT diffusion / Diffusione DiT':tr('DiT diffusion','Diffusione DiT'),'Decoding / Decodifica':tr('Decoding','Decodifica'),'Finalizing / Finalizzazione':tr('Finalizing','Finalizzazione')};
 if(stages[value])return stages[value];
 return value.replace(/AI generation failed \/ Generazione fallita:/g,tr('AI generation failed:','Generazione AI fallita:'));
}
function aiIntensityHelpToggle(button){const help=document.getElementById('aiIntensityHelp');if(help){help.hidden=!help.hidden;button.setAttribute('aria-expanded',String(!help.hidden));}}
function aiArrangerRenderProgress(job,showTerminal=false){
  const active=['submitting','running','busy','queued','blocked'].includes(job.state);
  const panel=document.getElementById('aiRemixJobProgress');
  const button=document.getElementById('aiRemixGenerateButton');
  const label=document.getElementById('aiRemixJobLabel');
  const hint=document.getElementById('aiRemixJobHint');
  const bar=panel?.querySelector('progress');
  if(button){
    button.dataset ||= {};
    button.dataset.jobId=active&&job.job_id?job.job_id:'';
    button.dataset.projectId=current?.id||'';
    const cancelling=aiArrangerCancelPending||job.cancel_requested||job.phase==='cancelling';
    button.disabled=active&&(!job.job_id||job.state==='submitting'||cancelling);
    button.textContent=active?(cancelling?tr('Cancelling job…','Annullamento in corso…'):tr('Cancel job','Annulla job')):tr('Generate + Add track','Genera + aggiungi traccia');
  }
  if(panel){panel.hidden=!active&&!showTerminal;panel.setAttribute?.('aria-busy',String(active));}
  if(label)label.textContent=(job.state==='cancelled'?tr('Job cancelled','Job annullato'):aiFriendlyError(job.message))||(active?'AI inference in progress':`AI generation: ${job.state}`);
  if(bar){
    bar.hidden=!active&&job.state!=='completed';
    if(job.state==='completed'){bar.max=100;bar.value=100;}
    else if(active&&Number.isFinite(job.progress_percent)){bar.max=100;bar.value=Math.max(0,Math.min(100,job.progress_percent));}
    else bar.removeAttribute('value');
  }
  if(hint)hint.textContent=(active&&(job.cancel_requested||job.phase==='cancelling'))?tr('Cancellation requested; waiting for worker exit. GPU work stops at a safe checkpoint.','Annullamento richiesto; attesa uscita del worker. Arresto GPU al prossimo checkpoint utile.'):({
    submitting:tr('Submitting the request.','Invio della richiesta.'),
    queued:tr('Waiting in the queue.','In attesa in coda.'),
    blocked:tr('Waiting for an available worker.','In attesa di un worker disponibile.'),
    completed:tr("Generation completed.","Generazione completata."),
    failed:tr("Generation failed. You can retry.","Generazione fallita. Puoi riprovare."),
    interrupted:tr("Generation interrupted.","Generazione interrotta."),
    cancelled:tr('Cancellation completed: worker exited, no track added.','Annullamento completato: worker terminato, nessuna traccia aggiunta.')
  })[job.state]||(active?tr('Processing. You can close this window and follow the job in AI jobs. The overall progress is an estimate of ACE stages.','Elaborazione in corso. Puoi chiudere questa finestra e seguire il job da Job AI. La percentuale complessiva, se disponibile, è una stima delle fasi ACE.'):'No running AI job / Nessuna generazione in corso.');
}
function aiGpuStatusLabel(status){
  return ({profiling:'profilazione GPU in corso; dato al prossimo checkpoint',profiled_kernels_diagnostic:'consumo GPU raccolto',diagnostic_estimate_trusted:'consumo accettato',accounted:'consumo contabilizzato',
    profiler_unavailable:'profiler ROCm non disponibile',profiler_no_gpu_events:'profiler senza eventi kernel GPU',profiler_failed:'raccolta profiler GPU fallita',host_agent_not_configured:'socket agente host non visibile nel container',
    host_agent_socket_missing:'socket assente: verificare servizio host e mount',
    host_agent_socket_missing_in_mount:'socket assente nel mount: agente fermo o mount obsoleto',
    host_agent_socket_access_denied:'accesso al socket agente host negato',
    host_agent_auth_unavailable:'credenziale agente host non accessibile',
    host_agent_unavailable:'agente host non disponibile',
    host_agent_mapping_unavailable:'agente host: identità processo non correlabile',
    host_agent_counter_unavailable:'agente host: contatore processo assente',pid_unavailable:'processo ACE non individuato',remote_endpoint:'backend remoto',
    process_unreadable:'processo ACE non accessibile',process_changed:'processo ACE riavviato',
    baseline_only:'raccolta campione iniziale',amd_smi_missing:'amd-smi non disponibile',
    amd_smi_failed:'lettura amd-smi fallita',amd_smi_timeout:'lettura amd-smi scaduta',
    amd_smi_invalid_json:'risposta amd-smi non valida',counter_unavailable:'contatore di processo assente',
    counter_reset:'contatore GPU azzerato',zero_counter_unverified:'contatore fermo a zero, non verificato'
  })[status]||'telemetria non disponibile';
}
function aiGpuSourceLabel(source){
  return ({'ace-torch-profiler':'ACE-Step / profiler kernel HIP','proxmox-host-drm':'host Proxmox / DRM','proxmox-host-amd-smi':'host Proxmox / AMD-SMI',
    'diagnostic-estimate':'consumo accettato dal server','drm-fdinfo':'processo locale / DRM','amd-smi-process':'processo locale / AMD-SMI'})[source]||'';
}
function aiProfilerTimeLabel(job){
  return job.gpu_metrics_status==='profiling'?tr(' s (collection in progress)',' s (raccolta in corso)'):tr(' s (collected consumption)',' s (consumo raccolto)');
}
function aiArrangerRenderElapsed(){
  const job=aiArrangerLastSnapshot;
  const elapsed=document.getElementById('aiRemixJobElapsed');
  if(!elapsed||!job)return;
  const active=['running','busy','queued','blocked'].includes(job.state);
  const seconds=job.state==='queued'?0:active&&job.started_at?Math.max(0,Math.floor(Date.now()/1000-Number(job.started_at))):Math.max(0,Math.floor(Number(job.elapsed_seconds)||0));
  const prefix=job.state==='queued'?`Queued / In coda: ${job.jobs_ahead??0} ahead · Position ${job.queue_position??'?'} · `:`Elapsed / Trascorso: ${seconds}s · `;
  const stat=job.gpu_statistics;
  const statSeconds=stat?.source==='job-duration'&&active?Math.max(Number(stat.seconds)||0,seconds):Number(stat?.seconds)||0;
  const gpuValue=stat?((stat.estimated?'~':'')+statSeconds.toFixed(1)+' s'):null;
  const gpuNote=stat?(stat.source==='job-duration'?tr('Job duration estimate · GPU use unconfirmed','Stima durata job · uso GPU non confermato'):stat.source==='not-started'?tr('Not started','Non avviato'):stat.estimated?tr('Statistical estimate','Stima statistica'):tr('Measured consumption','Consumo misurato')):null;
  const connection=aiArrangerPollFailures?` · Reconnecting / Riconnessione (${aiArrangerPollFailures})`:'';
  elapsed.textContent=prefix+`${job.phase||job.state} · Job ${job.job_id||''} · CPU: ${job.cpu_seconds!=null?Number(job.cpu_seconds).toFixed(1)+' s':job.cpu_seconds_estimated!=null?'~'+Number(job.cpu_seconds_estimated).toFixed(1)+' s (ACE process)':'N/A'} · GPU: ${stat?gpuValue+' ('+gpuNote+')':job.gpu_seconds!=null?Number(job.gpu_seconds).toFixed(1)+' s':job.gpu_seconds_estimated!=null?'~'+Number(job.gpu_seconds_estimated).toFixed(1)+aiProfilerTimeLabel(job):`N/A (${aiGpuStatusLabel(job.gpu_metrics_status)}${aiGpuSourceLabel(job.gpu_metrics_source)?' · fonte: '+aiGpuSourceLabel(job.gpu_metrics_source):''})`}${connection}`;
  const values={aiMeterElapsed:seconds+' s',aiMeterCpu:job.cpu_seconds!=null?Number(job.cpu_seconds).toFixed(1)+' s':job.cpu_seconds_estimated!=null?'~'+Number(job.cpu_seconds_estimated).toFixed(1)+' s':'—',aiMeterGpu:stat?gpuValue:job.gpu_seconds!=null?Number(job.gpu_seconds).toFixed(1)+' s':job.gpu_seconds_estimated!=null?'~'+Number(job.gpu_seconds_estimated).toFixed(1)+' s':'—',aiMeterCpuNote:job.cpu_seconds!=null?(job.resources_accounted?tr('Accounted consumption','Consumo contabilizzato'):tr('Measured consumption','Consumo misurato')):job.cpu_seconds_estimated!=null?tr('ACE process · collection in progress','Processo ACE · raccolta in corso'):tr('Unavailable','Non disponibile'),aiMeterGpuNote:stat?gpuNote:job.gpu_seconds!=null?(job.resources_accounted?tr('Accounted consumption','Consumo contabilizzato'):tr('Measured consumption','Consumo misurato')):job.gpu_seconds_estimated!=null?tr('Collected consumption','Consumo raccolto')+(active?' · '+tr('partial collection','raccolta parziale'):''):aiGpuStatusLabel(job.gpu_metrics_status)};
  for(const [id,text] of Object.entries(values)){const node=document.getElementById(id);if(node)node.textContent=text;}
  if(job.steps_total){const hint=document.getElementById('aiRemixJobHint');if(hint&&active&&!job.cancel_requested)hint.textContent=job.steps_completed+'/'+job.steps_total+' valutazioni DiT osservate · avanzamento complessivo stimato ~'+Math.round(job.progress_percent||0)+'%. Puoi chiudere la finestra: Job AI resta disponibile.';}
  if(!active&&aiArrangerElapsedTimer!==null){clearInterval(aiArrangerElapsedTimer);aiArrangerElapsedTimer=null;}
}
async function aiArrangerWatchActive(waitForFinish=false){
  const pid=current?.id;
  if(!pid)return;
  if(aiArrangerWatchTimer!==null){clearTimeout(aiArrangerWatchTimer);aiArrangerWatchTimer=null;}
  if(aiArrangerElapsedTimer!==null){clearInterval(aiArrangerElapsedTimer);aiArrangerElapsedTimer=null;}
  aiArrangerLastSnapshot=null;
  aiArrangerPollFailures=0;
  // Invalidate callbacks from a previous modal/job observer.
  const watchEpoch=++aiArrangerWatchEpoch;
  const poll=async()=>{
    if(watchEpoch!==aiArrangerWatchEpoch||current?.id!==pid)return;
    if(aiArrangerPolling){aiArrangerWatchTimer=setTimeout(poll,2000);return;}
    aiArrangerPolling=true;
    let shouldContinue=false;
    let delay=2000;
    try{
      const job=await api(`/api/projects/${encodeURIComponent(pid)}/ai-arranger/active-generation`);
      if(watchEpoch!==aiArrangerWatchEpoch||current?.id!==pid)return;
      aiArrangerPollFailures=0;
      aiArrangerLastSnapshot=job;
      const active=['running','busy','queued','blocked'].includes(job.state);
      aiArrangerRenderProgress(job,waitForFinish||job.gpu_metrics_source==='ace-torch-profiler');
      if(active){
        const output=document.getElementById('aiRemixPlanResult');
        if(output)output.textContent=`Job ${job.job_id||''} · ${job.state}${job.phase&&job.phase!==job.state?' · '+job.phase:''}${job.message?' · '+job.message:''}`;
        if(aiArrangerElapsedTimer===null)aiArrangerElapsedTimer=setInterval(aiArrangerRenderElapsed,1000);
        aiArrangerRenderElapsed();
      }else{
        aiArrangerRenderElapsed();
        if(!waitForFinish&&job.state==='completed'){
          const output=document.getElementById('aiRemixPlanResult');
          if(output)output.textContent='Latest AI generation completed; generated track is in the project.';
        }
        if(waitForFinish&&job.state==='completed'){
          const output=document.getElementById('aiRemixPlanResult');
          if(output)output.textContent='AI generation complete; new track added.';
          await reconcileAiProject(pid);
          if(watchEpoch===aiArrangerWatchEpoch&&current?.id===pid){
            // Close only the still-open AI dialog, never an unrelated modal.
            if(document.getElementById('aiRemixJobProgress') &&
               document.getElementById('aiRemixPlanResult') &&
               !document.getElementById('utilityBackdrop')?.classList.contains('hidden')){
              window.mtaAiJobs?.handled?.(job.job_id);
              closeUtilityModal();
              toast('AI generation complete; new track added.'+(job.gpu_metrics_source==='ace-torch-profiler'&&job.gpu_seconds_estimated!=null?' GPU kernel: '+Number(job.gpu_seconds_estimated).toFixed(2)+' s (consumo raccolto).':''));
            }
          }
        }else if(waitForFinish&&['failed','interrupted','cancelled'].includes(job.state)){
          const output=document.getElementById('aiRemixPlanResult');
          if(output)output.textContent='AI generation '+job.state+': '+(job.message||'Unknown error');
        }
      }
      shouldContinue=active;
    }catch(e){
      // Network/proxy failures are not terminal job states. Preserve the latest
      // server snapshot and retry; never claim fabricated CPU/GPU accounting.
      if(watchEpoch!==aiArrangerWatchEpoch||current?.id!==pid)return;
      aiArrangerPollFailures++;
      const output=document.getElementById('aiRemixPlanResult');
      if(output)output.textContent='Connection interrupted; retrying AI job status automatically: '+e.message;
      aiArrangerRenderElapsed();
      shouldContinue=true;
      delay=Math.min(15000,2000*Math.pow(2,Math.min(aiArrangerPollFailures-1,3)));
    }finally{
      aiArrangerPolling=false;
      if(shouldContinue&&watchEpoch===aiArrangerWatchEpoch&&current?.id===pid){aiArrangerWatchTimer=setTimeout(poll,delay);}
    }
  };
  await poll();
}

async function generateAndAddAiRemix(){
  const button=document.getElementById('aiRemixGenerateButton');
  if(button?.disabled)return;
  const jobId=button?.dataset?.jobId,pid=button?.dataset?.projectId;
  if(jobId&&pid===current?.id){
    if(aiArrangerCancelPending)return;
    aiArrangerCancelPending=true;
    aiArrangerRenderProgress({...aiArrangerLastSnapshot,state:'running',job_id:jobId,phase:'cancelling',message:'Cancellation requested / Annullamento richiesto'},true);
    try{
      await api(`/api/projects/${encodeURIComponent(pid)}/ai-arranger/generations/${encodeURIComponent(jobId)}/cancel`,{method:'POST'});
    }catch(e){
      const output=document.getElementById('aiRemixPlanResult');
      if(output)output.textContent='Cancellation failed / Annullamento fallito: '+e.message;
    }finally{
      aiArrangerCancelPending=false;
      if(current?.id===pid)await aiArrangerWatchActive(true);
    }
    return;
  }
  return planAiRemix('generate-and-add');
}

// r193: native-only setup; polling continues after the Arranger is closed.
let aiAcePollTimer=null,aiAceWasReady=false,aiAccountPollTimer=null;
async function aiAceRefresh(){
 if(!currentUser?.native_single_user)return;
 const el=document.getElementById('aiAceState');
 try{
 const info=await api('/api/ai-arranger/desktop-ace/status'),desktop=info.desktop,task=desktop.task||{},conn=desktop.connection||{};
 const mode=document.getElementById('aiAceMode');if(mode&&!mode.dataset.loaded){mode.value=conn.configured?conn.mode:'';document.getElementById('aiAceRemoteUrl').value=conn.url||'';mode.dataset.loaded='1';}
 const active=['installing','starting_server'].includes(task.state);
 const labels={checking_prerequisites:tr('Checking runtime','Verifica runtime'),clone:tr('Downloading ACE-Step','Download ACE-Step'),dependencies:tr('Installing dependencies','Installazione dipendenze'),model_initialization:tr('Starting API / preparing models','Avvio API / preparazione modelli')};
 const state=conn.mode==='remote'?tr('MTA remote server selected','Server MTA remoto selezionato'):desktop.server_ready?tr('ACE-Step server ready','Server ACE-Step pronto'):task.state==='failed'?tr('ACE-Step setup failed','Configurazione ACE-Step fallita'):active?(labels[task.phase]||tr('Preparing ACE-Step','Preparazione ACE-Step')):tr('ACE-Step server stopped','Server ACE-Step fermo');
 const text=state+' · '+tr('Installed','Installato')+': '+(desktop.installed?tr('yes','sì'):tr('no','no'))+' · '+tr('Running','In esecuzione')+': '+(desktop.server_running?tr('yes','sì'):tr('no','no'))+(task.state==='failed'?' · '+aiSetupError(task.error):'');
 if(el)el.textContent=text;const summary=document.getElementById('aiAceSummary');if(summary)summary.textContent=text;
 for(const id of ['aiAceProgressPanel','aiAceSummaryProgress']){const node=document.getElementById(id);if(node)node.hidden=!active;}
 for(const id of ['aiAceProgress','aiAceSummaryProgress']){const bar=document.getElementById(id);if(bar){if(Number.isFinite(task.progress_percent)){bar.max=100;bar.value=task.progress_percent}else bar.removeAttribute('value');}}
 const label=document.getElementById('aiAceProgressLabel');if(label)label.textContent=labels[task.phase]||state;
 const detail=document.getElementById('aiAceProgressDetail');if(detail)detail.textContent=(Number.isFinite(task.progress_percent)?task.progress_percent+'%':tr('Total unknown','Totale non disponibile'))+(task.message?' · '+task.message:'');
 if(desktop.server_ready&&!aiAceWasReady)toast(tr('ACE-Step is ready. You can generate audio.','ACE-Step è pronto. Puoi generare audio.'));
 aiAceWasReady=!!desktop.server_ready;
 for(const id of ['aiAceInstallButton','aiAceStartButton','aiAceStopButton']){const node=document.getElementById(id);if(node)node.disabled=conn.mode==='remote'||(active&&id!=='aiAceStopButton');}
 if(active&&!aiAcePollTimer)aiAcePollTimer=setInterval(aiAceRefresh,1500);
 if(!active&&aiAcePollTimer){clearInterval(aiAcePollTimer);aiAcePollTimer=null;}
 }catch(e){if(el)el.textContent=tr('Unable to read ACE status: ','Impossibile leggere lo stato ACE: ')+aiFriendlyError(e.message);}
}
function aiSetupError(code){
 if(/PREREQUISITES|UV_MISSING/.test(code||''))return tr('The packaged uv runtime is missing. Reinstall the updated native application.','Manca il runtime uv del pacchetto. Reinstalla l’app nativa aggiornata.');
 if(/EXITED/.test(code||''))return tr('The ACE process exited; check its local server.log.','Il processo ACE è terminato; controlla il file server.log locale.');
 return code||tr('Unknown setup error','Errore di configurazione sconosciuto');
}
async function aiAceModeChanged(){
 if(document.getElementById('aiAceMode').value==='local')await aiAceSaveConnection();
 else document.getElementById('aiAceRemoteUrl')?.focus();
}
async function aiAceSaveConnection(){
 const mode=document.getElementById('aiAceMode').value;
 try{
 if(mode==='remote'){await aiAccountConnect(document.getElementById('aiAceRemoteUrl').value.trim(),true);return;}
 if(mode!=='local')return;
 await api('/api/ai-arranger/desktop-ace/connection',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'local',start:true})});
 aiAceWasReady=false;delete document.getElementById('aiAceMode').dataset.loaded;await aiAceRefresh();
 }catch(e){toast(aiFriendlyError(e.message));}
}
async function aiAceInstall(){return aiAceSaveConnection();}
async function aiAceStart(){return aiAceSaveConnection();}
async function aiAceStop(){try{await api('/api/ai-arranger/desktop-ace/stop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({disable_auto_start:true})});await aiAceRefresh();}catch(e){toast(aiFriendlyError(e.message));}}
async function aiAceTest(){try{await api('/api/ai-arranger/desktop-ace/test',{method:'POST'});toast(tr('Generation test started','Test di generazione avviato'));await aiAceRefresh();}catch(e){toast(aiFriendlyError(e.message));}}
async function aiAccountConnect(server,ace=false){
 const state=await api('/api/native/ai-account/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({server,label:'MTA '+(navigator.platform||'native')})});
 const area=document.getElementById('aiAccountApproval')||document.getElementById('nativeSharedAccountStatus');
 if(area){area.replaceChildren();const text=document.createElement('p');text.textContent=tr('Authorize this code in your browser: ','Autorizza questo codice nel browser: ')+state.user_code;const link=document.createElement('a');link.href=state.verification_uri;link.textContent=tr('Sign in / register and authorize','Accedi / registrati e autorizza');link.target='_blank';link.rel='noopener';area.append(text,link);}
 if(window.pywebview?.api?.open_external_url)window.pywebview.api.open_external_url(state.verification_uri);
 else window.open(state.verification_uri,'_blank','noopener');
 if(aiAccountPollTimer)clearInterval(aiAccountPollTimer);
 aiAccountPollTimer=setInterval(async()=>{try{
 const current=await api('/api/native/ai-account/poll',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ace})});
 if(current.connected){clearInterval(aiAccountPollTimer);aiAccountPollTimer=null;if(area?.isConnected)area.textContent=tr('Connected. One token for all AI engines.','Collegato. Un token per tutti i motori AI.');toast(tr('MTA account connected','Account MTA collegato'));await aiAceRefresh();}
 else if(['expired','denied'].includes(current.state)){clearInterval(aiAccountPollTimer);aiAccountPollTimer=null;if(area?.isConnected)area.textContent=tr('Request expired or denied. Connect again.','Richiesta scaduta o rifiutata. Ripeti il collegamento.');}
 }catch(e){if(area?.isConnected)area.textContent=tr('Retrying authorization…','Nuovo tentativo di autorizzazione…');}},5000);
}

// Per-worker optional native remote routing. Never reveal saved tokens to the UI.
async function openNativeRemoteWorkers(){
 try{
  const data=await api('/api/native/ai-workers/settings');
  const policyNote=data.remote_policy?.state==='model_review_required'?tr('Each new remote request requires model rights review. A configured connection does not authorize inference.','Ogni nuova richiesta remota richiede la verifica dei diritti del modello. Una connessione configurata non autorizza l’inferenza.'):tr('New remote inference is blocked: model identity and rights cannot be verified. Existing request recovery and cancellation remain subject to owner authorization.','Nuove inferenze remote bloccate: identità e diritti del modello non verificabili. Recupero e cancellazione delle richieste esistenti richiedono l’autorizzazione del proprietario.');
  const labels={'whisper':'Whisper / Lyrics','chords-ml':'Chord analysis','demucs':'Demucs / stems','drumsep':'DrumSep','backing-vocals':'Backing vocals','markers':'Structural markers'};
  Object.keys(data.workers||{}).forEach(key=>{if(!labels[key]&&/^[a-z][a-z0-9-]{0,63}$/.test(key))labels[key]=key;});
  const rows=Object.entries(labels).map(([key,label])=>{const cfg=data.workers?.[key]||{};return `<div class="form-grid" style="border-bottom:1px solid var(--border,#8884);padding:8px"><strong>${label}</strong><label>Processing<select id="nativeRemoteMode-${key}"><option value="local" ${cfg.mode!=='remote'?'selected':''}>Local / Locale</option><option value="remote" ${cfg.mode==='remote'?'selected':''}>Remote / Remoto</option></select></label><input id="nativeRemoteUrl-${key}" type="hidden" value="${esc(cfg.url||'')}"><input id="nativeRemoteToken-${key}" type="hidden" value=""><button type="button" onclick="saveNativeRemoteWorker('${key}')">Save / Salva</button></div>`}).join('');
  showUtilityModal(tr('Native AI processing','Elaborazioni AI native'),`<p role="status" data-remote-rights>${esc(policyNote)}</p><div class="settings-form"><label>${tr('MTA server for all remote AI engines','Server MTA per tutti i motori AI remoti')}<input id="nativeSharedServer" type="url" placeholder="https://mta.example.org"></label><button onclick="aiAccountConnect(document.getElementById('nativeSharedServer').value.trim()).catch(e=>toast(e.message))">${tr('Connect account','Collega account')}</button><div id="nativeSharedAccountStatus"></div></div><p>Select the execution location for each model. In remote mode an unavailable server causes an error; models do not run locally as fallback.</p>${rows}<hr><h3>Pending remote AI requests / Richieste remote pendenti</h3><div id="nativeRemotePending">Loading...</div><button type="button" onclick="refreshNativePending()">Refresh pending / Aggiorna</button><hr><h3>Server request history / Storico richieste sul server</h3><div id="nativeRemoteHistory">Select a worker / Seleziona un worker</div><button type="button" onclick="refreshNativeRemoteHistory()">Discover on server / Cerca sul server</button><hr><h3>Recovered stem orphans / Stem orfani recuperati</h3><p>Review preserved files and quarantine or restore them without deleting data / Esamina i file conservati e gestisci la quarantena senza cancellazioni.</p><button type="button" onclick="refreshNativeStemOrphans()">Review orphan files / Esamina file orfani</button><div id="nativeStemOrphanInventory" role="status" aria-live="polite"></div>`);
  await refreshNativePending();
 }catch(e){toast(e.message)}
}

// Explicit operator workflow for preserved remote-stem artifacts. The UI never
// converts a review into delete authority and binds every action to its project.
let nativeStemOrphanActionBusy=false;
async function refreshNativeStemOrphans(){
 const target=document.getElementById('nativeStemOrphanInventory');
 if(!target)return;
 const pid=current?.id;
 if(!pid){target.textContent='Open a destination project / Apri un progetto';return;}
 target.textContent='Checking preserved files / Verifica in corso…';
 try{
  const [preserved,quarantine]=await Promise.all([
   api(`/api/projects/${encodeURIComponent(pid)}/recovered-stem-orphans`),
   api(`/api/projects/${encodeURIComponent(pid)}/recovered-stem-orphans/quarantine`)
  ]);
  if(current?.id!==pid){target.textContent='Project changed / Progetto cambiato';return;}
  const safeRows=Array.isArray(preserved.items)?preserved.items:[];
  const quarantined=Array.isArray(quarantine.items)?quarantine.items:[];
  target.replaceChildren();
  const heading=document.createElement('p');
  heading.textContent=`Preserved / Conservati: ${safeRows.length} · Quarantine / Quarantena: ${quarantined.length}`;
  target.appendChild(heading);
  for(const item of safeRows){
   const line=document.createElement('div');line.className='form-grid';
   const label=document.createElement('span');
   label.textContent=`${item.file} · ${item.reason} · ${item.present?'present / presente':'not present / assente'}`;
   line.appendChild(label);
   if(item.present){
    const button=document.createElement('button');button.type='button';
    button.textContent='Quarantine / Metti in quarantena';
    button.onclick=()=>operateNativeStemOrphan(pid,'quarantine',{receipt:item.receipt,file:item.file});
    line.appendChild(button);
   }
   target.appendChild(line);
  }
  for(const item of quarantined){
   const line=document.createElement('div');line.className='form-grid';
   const label=document.createElement('span');
   label.textContent=`${item.file} · ${item.status} · ${item.present?'present / presente':'not present / assente'}`;
   line.appendChild(label);
   if(item.status==='quarantined'&&item.present){
    const button=document.createElement('button');button.type='button';
    button.textContent='Restore / Ripristina';
    button.onclick=()=>operateNativeStemOrphan(pid,'restore',{quarantine_name:item.quarantine_name});
    line.appendChild(button);
   }
   target.appendChild(line);
  }
 }catch(e){if(target.isConnected)target.textContent=e.message;}
}
async function operateNativeStemOrphan(pid,action,payload){
 if(nativeStemOrphanActionBusy||current?.id!==pid)return;
 if(!confirm(action==='restore'?'Restore this quarantined stem without overwriting existing data? / Ripristinare lo stem senza sovrascrivere dati?':'Move this preserved stem into quarantine? / Spostare lo stem conservato in quarantena?'))return;
 nativeStemOrphanActionBusy=true;
 try{
  await api(`/api/projects/${encodeURIComponent(pid)}/recovered-stem-orphans/${action}`,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
  });
  if(current?.id===pid)await refreshNativeStemOrphans();
  toast('Stem operation completed / Operazione completata');
 }catch(e){toast(e.message);}
 finally{nativeStemOrphanActionBusy=false;}
}

// Server discovery is read-only and separate from local pending receipts.
// Never display a token. Explicit import independently verifies remote ownership,
// WAV integrity and the operator-selected destination project.
// History pagination is per-worker; only immutable, escaped text is displayed.
// A new discovery invalidates late responses from previous discovery sessions.
let nativeRemoteHistoryGeneration=0;
async function appendNativeRemoteHistory(kind,offset,section,generation){
 if(generation!==nativeRemoteHistoryGeneration)return;
 const summary=section.querySelector('.remote-history-summary');
 const control=section.querySelector('.remote-history-more');
 if(control)control.remove();
 try{
  const data=await api(`/api/native/ai-workers/remote-history/${encodeURIComponent(kind)}?limit=50&offset=${offset}`);
  if(generation!==nativeRemoteHistoryGeneration||!section.isConnected)return;
  const entries=Array.isArray(data.items)?data.items:[];
  const total=Number(data.total);
  if(!Number.isSafeInteger(total)||total<0||entries.length>50)throw Error('Invalid remote request page');
  summary.textContent=`${total} server requests / Richieste sul server`;
  for(const item of entries){
   const line=document.createElement('p');
   line.textContent=`${item.request_key} · ${item.state} · ${item.job_id||'-'}`;
   if(item.state==='completed' && /^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/.test(item.request_key)){
    const download=document.createElement('button');download.type='button';
    download.textContent='Download verified result / Scarica risultato';
    download.addEventListener('click',()=>downloadNativeDiscoveredArtifact(kind,item.request_key,download));
    line.appendChild(document.createTextNode(' '));line.appendChild(download);
    if(/^[0-9a-f]{32}$/.test(item.request_key)){
     const add=document.createElement('button');add.type='button';
     add.textContent='Import WAV into open project / Importa WAV nel progetto aperto';
     add.addEventListener('click',()=>importNativeDiscoveredWav(kind,item.request_key,add));
     line.appendChild(document.createTextNode(' '));line.appendChild(add);
     const format=['whisper','chords-ml'].includes(kind)?'json':(['demucs','drumsep','backing-vocals'].includes(kind)?'stems':null);
     if(format){
      const apply=document.createElement('button');apply.type='button';
      apply.textContent=format==='json'?'Apply JSON / Applica JSON':'Import stems / Importa stem';
      apply.addEventListener('click',()=>importNativeDiscoveredResult(kind,item.request_key,format,apply));
      line.appendChild(document.createTextNode(' '));line.appendChild(apply);
     }
    }
   }
   section.appendChild(line);
  }
  const next=offset+entries.length;
  if(entries.length && next<total){
   const more=document.createElement('button');more.type='button';more.className='remote-history-more';
   more.textContent=`More / Altri (${next}/${total})`;
   more.addEventListener('click',()=>{more.disabled=true;appendNativeRemoteHistory(kind,next,section,generation);});
   section.appendChild(more);
  }
 }catch(e){if(generation===nativeRemoteHistoryGeneration&&section.isConnected)summary.textContent=e.message;}
}
async function refreshNativeRemoteHistory(){
 const target=document.getElementById('nativeRemoteHistory');if(!target)return;
 const generation=++nativeRemoteHistoryGeneration;
 const kinds=['whisper','chords-ml','demucs','drumsep','backing-vocals','markers'];
 target.textContent='Discovering / Ricerca in corso...';
 const active=kinds.filter(kind=>document.getElementById(`nativeRemoteMode-${kind}`)?.value==='remote');
 if(!active.length){target.textContent='No remote workers selected / Nessun worker remoto selezionato';return;}
 target.replaceChildren();
 const pending=[];
 for(const kind of active){
  const section=document.createElement('section');
  const head=document.createElement('strong');head.textContent=kind;section.appendChild(head);
  const summary=document.createElement('p');summary.className='remote-history-summary';summary.textContent='Loading...';
  section.appendChild(summary);target.appendChild(section);
  pending.push(appendNativeRemoteHistory(kind,0,section,generation));
 }
 await Promise.all(pending);
}
async function downloadNativeDiscoveredArtifact(kind,id,button){
 if(!/^[a-z0-9-]+$/.test(kind)||!/^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/.test(id))return;
 button.disabled=true;
 try{
  const response=await fetch(`/api/native/ai-workers/remote-history/${encodeURIComponent(kind)}/artifact/${encodeURIComponent(id)}`,{credentials:'same-origin',cache:'no-store'});
  if(!response.ok){let message=`HTTP ${response.status}`;try{message=(await response.json()).detail||message;}catch(_){}throw Error(message);}
  const mime=(response.headers.get('content-type')||'').split(';')[0].trim();
  const ext={'application/json':'json','audio/wav':'wav','application/zip':'zip'}[mime];
  if(!ext)throw Error('Unsupported recovered artifact type');
  const blob=await response.blob();const url=URL.createObjectURL(blob);
  try{const link=document.createElement('a');link.href=url;link.download=`mta-discovered-${id}.${ext}`;document.body.appendChild(link);link.click();link.remove();}
  finally{URL.revokeObjectURL(url);}
  // Downloads remain read-only; explicit project import is a separate operation.
 }catch(e){toast(e.message);}
 finally{button.disabled=false;}
}
async function refreshNativePending(){
 const target=document.getElementById('nativeRemotePending');
 if(!target)return;
 try{
  const data=await api('/api/native/ai-workers/pending');
  const records=data.pending||[];
  target.innerHTML=records.length?records.map(item=>{
   if(item.damaged)return '<p>Damaged request journal / Registro danneggiato: automatic retry disabled</p>';
   const id=esc(item.request_id||'');
   const label=esc(item.kind||'Legacy');
   return `<div class="form-grid"><code>${id}</code><span>${label}</span>${item.recoverable?`<button type="button" onclick="checkNativePendingStatus('${id}')">Check status / Verifica</button><button type="button" onclick="downloadNativePendingArtifact('${id}')">Recover result / Recupera risultato</button><button type="button" onclick="importNativePendingAudio('${id}')">Import recovered WAV / Importa WAV</button>${['demucs','drumsep','backing-vocals'].includes(item.kind)?`<button type="button" onclick="importNativePendingStems('${id}')">Import recovered stems / Importa stem</button>`:''}${['whisper','chords-ml'].includes(item.kind)?`<button type="button" onclick="importNativePendingJson('${id}')">Apply recovered JSON / Applica JSON</button>`:''}`:'<span>Manual recovery required</span>'}<span id="nativePendingStatus-${id}"></span></div>`;
  }).join(''):'<p>No pending requests / Nessuna richiesta pendente</p>';
 }catch(e){target.textContent=e.message;}
}
async function checkNativePendingStatus(id){
 const target=document.getElementById(`nativePendingStatus-${id}`);
 try{const state=await api(`/api/native/ai-workers/pending/${id}/status`);if(target)target.textContent=JSON.stringify(state.remote);}
 catch(e){if(target)target.textContent=e.message;}
}
async function downloadNativePendingArtifact(id){
 const target=document.getElementById(`nativePendingStatus-${id}`);
 try{
  if(!/^[0-9a-f]{32}$/.test(id))throw Error('Invalid pending request identifier');
  const response=await fetch(`/api/native/ai-workers/pending/${encodeURIComponent(id)}/artifact`,{credentials:'same-origin',cache:'no-store'});
  if(!response.ok){let message=`HTTP ${response.status}`;try{const data=await response.json();message=data.detail||message;}catch(_){}throw Error(message);}
  const mime=(response.headers.get('content-type')||'').split(';')[0].trim();
  const ext={'application/json':'json','audio/wav':'wav','application/zip':'zip'}[mime];
  if(!ext)throw Error('Unsupported recovered artifact');
  const blob=await response.blob();
  const url=URL.createObjectURL(blob);
  try{const link=document.createElement('a');link.href=url;link.download=`mta-recovered-${id}.${ext}`;document.body.appendChild(link);link.click();link.remove();}
  finally{URL.revokeObjectURL(url);}
  if(target)target.textContent='Recovered artifact downloaded; pending journal preserved';
 }catch(e){if(target)target.textContent=e.message;}
}
// Imports recovered WAV through the existing project track pipeline. The pending
// journal is deliberately retained: a later native retry must remain read-only.
const nativePendingImportsInFlight=new Set();
async function importNativePendingAudio(id){
 const target=document.getElementById(`nativePendingStatus-${id}`);
 if(!/^[0-9a-f]{32}$/.test(id)){if(target)target.textContent='Invalid pending request';return;}
 if(nativePendingImportsInFlight.has(id))return;
 if(!current?.id){if(target)target.textContent='Open a project before importing recovered audio';return;}
 const projectId=current.id;
 nativePendingImportsInFlight.add(id);
 try{
  const updated=await api(`/api/native/ai-workers/pending/${encodeURIComponent(id)}/import-wav/${encodeURIComponent(projectId)}`,{method:'POST'});
  if(current?.id!==projectId)throw Error('Active project changed during recovery');
  current=updated;
  selectedTrackId=updated.tracks?.find(track=>track.name===`Recovered AI ${id}`)?.id||selectedTrackId;
  render();await refresh();
  if(target?.isConnected)target.textContent='Recovered audio imported into project; original pending journal preserved';
 }catch(e){if(target?.isConnected)target.textContent=e.message;}
 finally{nativePendingImportsInFlight.delete(id);}
}
async function importNativePendingJson(id){
 const target=document.getElementById(`nativePendingStatus-${id}`);
 if(!/^[0-9a-f]{32}$/.test(id)||!current?.id){if(target)target.textContent='Open a project / Apri un progetto';return;}
 if(nativePendingImportsInFlight.has(id))return;
 const projectId=current.id;
 nativePendingImportsInFlight.add(id);
 try{
  const result=await api(`/api/native/ai-workers/pending/${encodeURIComponent(id)}/import-json/${encodeURIComponent(projectId)}`,{method:'POST'});
  if(current?.id!==projectId)throw Error('Active project changed during import');
  await refresh();
  if(target?.isConnected)target.textContent=`${result.count} ${result.kind} annotations imported. Journal preserved.`;
 }catch(e){if(target?.isConnected)target.textContent=e.message;}
 finally{nativePendingImportsInFlight.delete(id);}
}
async function importNativePendingStems(id){
 const target=document.getElementById(`nativePendingStatus-${id}`);
 if(!/^[0-9a-f]{32}$/.test(id)||!current?.id){if(target)target.textContent='Open a project / Apri un progetto';return;}
 if(nativePendingImportsInFlight.has(id))return;
 const projectId=current.id;
 nativePendingImportsInFlight.add(id);
 try{
  const result=await api(`/api/native/ai-workers/pending/${encodeURIComponent(id)}/import-stems/${encodeURIComponent(projectId)}`,{method:'POST'});
  if(current?.id!==projectId)throw Error('Active project changed during import');
  await refresh();
  if(target?.isConnected)target.textContent=`${result.count} recovered stems imported. Journal preserved.`;
 }catch(e){if(target?.isConnected)target.textContent=e.message;}
 finally{nativePendingImportsInFlight.delete(id);}
}
async function saveNativeRemoteWorker(kind){
 const mode=document.getElementById(`nativeRemoteMode-${kind}`)?.value;
 const url=document.getElementById(`nativeRemoteUrl-${kind}`)?.value.trim()||'';
 const token=document.getElementById(`nativeRemoteToken-${kind}`)?.value||'';
 try{await api('/api/native/ai-workers/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,mode,url,token})});document.getElementById(`nativeRemoteToken-${kind}`).value='';toast('AI worker setting saved / Impostazione salvata');}catch(e){toast(e.message)}
}

async function importNativeDiscoveredWav(kind,id,button){
 if(!/^[a-z0-9-]+$/.test(kind)||!/^[0-9a-f]{32}$/.test(id))return;
 const projectId=current?.id;
 if(!projectId){toast('Open the destination project first / Apri prima il progetto di destinazione');return;}
 if(!confirm(`Import the verified remote WAV ${id} into the currently open project?\nImportare il WAV remoto verificato nel progetto aperto?`))return;
 const key=`discovered:${kind}:${id}:wav`;
 if(nativePendingImportsInFlight.has(key))return;
 nativePendingImportsInFlight.add(key);button.disabled=true;
 try{
  await api(`/api/native/ai-workers/remote-history/${encodeURIComponent(kind)}/import-wav/${encodeURIComponent(id)}/${encodeURIComponent(projectId)}`,{method:'POST'});
  if(current?.id===projectId)await refresh();
  toast('Remote WAV imported / WAV remoto importato');
 }catch(e){toast(e.message);}
 finally{nativePendingImportsInFlight.delete(key);button.disabled=false;}
}
async function importNativeDiscoveredResult(kind,id,format,button){
 if(!/^[a-z0-9-]+$/.test(kind)||!/^[0-9a-f]{32}$/.test(id)||!['json','stems'].includes(format))return;
 const projectId=current?.id;
 if(!projectId){toast('Open the destination project first / Apri il progetto di destinazione');return;}
 if(!confirm(`Import the verified remote ${format} result ${id} into this project? Existing lyrics and chords will not be overwritten.\nImportare il risultato remoto ${format} nel progetto aperto?`))return;
 const key=`discovered:${kind}:${id}:${format}`;
 if(nativePendingImportsInFlight.has(key))return;
 nativePendingImportsInFlight.add(key);button.disabled=true;
 try{
  const result=await api(`/api/native/ai-workers/remote-history/${encodeURIComponent(kind)}/import-${format}/${encodeURIComponent(id)}/${encodeURIComponent(projectId)}`,{method:'POST'});
  if(current?.id===projectId)await refresh();
  toast(`${result.count} ${format} imported / importati`);
 }catch(e){toast(e.message);}
 finally{nativePendingImportsInFlight.delete(key);button.disabled=false;}
}
async function testAiArrangerWorker(){
  const result=document.getElementById('aiRemixPlanResult');
  if(result)result.textContent='Checking trusted AI worker configuration...';
  try{
    const state=await api('/api/ai-arranger/worker-status');
    if(result)result.textContent='Worker configuration test (does not generate audio):\n'+JSON.stringify(state,null,2);
  }catch(e){if(result)result.textContent='Worker verification failed: '+e.message;}
}

// Job monitor stays active after closing the Arranger.
document.addEventListener('keydown',event=>{
  if(!event.target?.id?.startsWith('aiTab-'))return;
  const keys=['source','arrangement','execution'],index=keys.indexOf(event.target.id.slice(6));
  if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
  event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?2:(index+(event.key==='ArrowLeft'?2:1))%3;
  aiArrangerTab(keys[next]);document.getElementById('aiTab-'+keys[next])?.focus();
});
window.mtaPrepareAiTerminal=async job=>{
  if(job.state!=='completed'||String(job.operation).startsWith('download-')||!job.project_id)return;
  await reconcileAiProject(job.project_id);
};

function scheduleMasterFades(cursorMs,startAt){
  if(!masterPlaybackGainNode||!audioCtx)return;const gain=masterPlaybackGainNode.gain,base=dbToGain(Number(current.master_volume_db||0)),end=MtaTimelineRules.duration(current),ratio=Math.max(.0001,tempoRatio());
  gain.cancelScheduledValues(audioCtx.currentTime);gain.setValueAtTime(base*MtaTimelineRules.fade(current,cursorMs),startAt);
  if(!current.master_fade_enabled)return;
  const points=new Set([end]);for(const ms of [Number(current.master_fade_in_ms||0),Number(current.master_fade_out_ms||0)])if(ms)for(let i=0;i<=64;i++){points.add(Math.min(end,ms*i/64));points.add(Math.max(0,end-ms*i/64))}
  for(const ms of [...points].filter(ms=>ms>cursorMs).sort((a,b)=>a-b))gain.linearRampToValueAtTime(base*MtaTimelineRules.fade(current,ms),startAt+(ms-cursorMs)/1000/ratio);
}
function openProjectFade(){
  showUtilityModal(tr('Project master fades','Fade del master del progetto'),`<div class="form-grid"><label><input id="projectFadeEnabled" type="checkbox" ${current.master_fade_enabled?'checked':''}> ${tr('Enable master fade automation','Abilita automazione fade del master')}</label><label>Fade-in (ms)<input id="projectFadeIn" type="number" min="0" max="86400000" step="1" value="${current.master_fade_in_ms||0}"></label><label>Fade-out (ms)<input id="projectFadeOut" type="number" min="0" max="86400000" step="1" value="${current.master_fade_out_ms||0}"></label><p>${tr('Applied during playback and export. Set zero to disable one side.','Applicato durante ascolto ed esportazione. Imposta zero per disabilitare un lato.')}</p><button onclick="applyProjectFade()">${tr('Apply','Applica')}</button></div>`);
}
function applyProjectFade(){const a=Number($('#projectFadeIn').value),b=Number($('#projectFadeOut').value);if(![a,b].every(x=>Number.isInteger(x)&&x>=0&&x<=86400000))return toast(tr('Invalid fade duration','Durata fade non valida'));checkpointHistory();current.master_fade_enabled=$('#projectFadeEnabled').checked;current.master_fade_in_ms=a;current.master_fade_out_ms=b;markDirty();if(waPlaybackActive&&waMasterMixMode)queueWebAudioMasterRefresh();else if(waPlaybackActive)scheduleMasterFades(waProjectCursorMs(),audioCtx.currentTime);closeUtilityModal();render()}
async function trimProjectTimeline(side){
 if(!current)return;try{await flushAutosave();checkpointHistory();showMediaProgress(tr('Trim silence','Rimozione silenzio'),-1,tr('Analyzing audio…','Analisi audio…'));const response=await api(`/api/projects/${current.id}/timeline-trim`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({side})});stopPlayback();current=response.project;playCursorMs=Math.max(0,playCursorMs-response.removed_start_ms);selectedTimelineSegments.clear();waDecodedBuffers.clear();clearPlaybackWarmCache();render();closeUtilityModal();markDirty();toast(tr('Project trimmed','Progetto ritagliato'))}catch(e){closeUtilityModal();toast(e.message)}
}

function metronomeSignatureOptions(value){return ['2/4','3/4','4/4','5/4','6/8','7/8','9/8','12/8'].map(x=>`<option ${x===value?'selected':''}>${x}</option>`).join('')}
function metronomeGridFields(prefix,disabled=false){const grid=MtaTimelineRules.gridAt({...current,metronome_mode:'fixed'},0);return `<label class="workflow-field"><span>${tr('Metronome BPM','BPM metronomo')}</span><input id="${prefix}Bpm" type="number" min="20" max="400" step="0.01" value="${grid.bpm}" ${disabled?'disabled':''}></label><label class="workflow-field"><span>${tr('Metronome time signature','Misura metronomo')}</span><select id="${prefix}Signature" ${disabled?'disabled':''}>${metronomeSignatureOptions(grid.signature)}</select></label>`}
function openMetronomeGridSettings(){
 if(!current)return;if(current.metronome_mode==='adaptive')return toast(tr('Adaptive grid is determined by audio analysis','La griglia adattiva è determinata dall’analisi audio'));
 const zones=metronomeZoneDescriptors();showUtilityModal(tr('Metronome grid · audio unchanged','Griglia metronomo · audio invariato'),`<div class="workflow-grid">${metronomeGridFields('grid')}</div><p>${tr('Changes only the metronome, musical grid, snap and delay display. Audio BPM, pitch and segment positions remain unchanged. Zone overrides are preserved.','Modifica solo metronomo, griglia musicale, snap e visualizzazione del delay. BPM audio, tonalità e posizioni dei segmenti restano invariati. Le impostazioni delle singole zone sono conservate.')}</p>${zones.length?`<div class="form-grid">${zones.map(z=>`<button onclick="editMetronomeZoneBpm(${z.start})">${fmtTime(z.start/1000)} – ${fmtTime(z.end/1000)} · ${z.bpm} BPM · ${z.signature}</button>`).join('')}</div>`:''}<button class="primary" onclick="applyMetronomeGridSettings()">${tr('Apply and regenerate metronome','Applica e rigenera metronomo')}</button>`);
}
async function applyMetronomeGridSettings(){const bpm=Number($('#gridBpm').value),signature=$('#gridSignature').value;if(!Number.isFinite(bpm)||bpm<20||bpm>400)return toast(tr('BPM must be between 20 and 400','BPM tra 20 e 400'));try{await flushAutosave();showMediaProgress(tr('Metronome grid','Griglia metronomo'),-1,tr('Regenerating…','Rigenerazione…'));const result=await api(`/api/projects/${current.id}/metronome-grid`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({bpm,time_signature:signature})});current=result.project;render();if(result.track)timingAudioChanged(result.track?[result.track.id]:current.tracks.filter(t=>t.midi_metronome).map(t=>t.id));closeUtilityModal()}catch(e){closeUtilityModal();toast(e.message)}}
function metronomeModeFieldsChanged(){const disabled=$('#metronomeMode')?.value==='adaptive';for(const id of ['insertGridBpm','insertGridSignature'])if($('#'+id))$('#'+id).disabled=disabled}

async function openOriginalVst3Editor(id,trackId){
 const pid=current?.id,find=()=>{if(id==='instrument'&&trackId)return trackById(trackId)?.instrument;const list=trackId?(trackById(trackId)?.inserts||[]):current?.master_inserts||[];return list.find(x=>x.id===id)};
 const insert=find();if(!insert)return;
 try{const b=await waitForNativeApi();if(!b?.open_vst3_editor)throw Error(tr('Update the native app to open plugin windows','Aggiornare l’app nativa per aprire le finestre dei plugin'));
  const opened=await b.open_vst3_editor(insert.params,pid,trackId||'master',id);toast(tr('Close the plugin window to save its state','Chiudere la finestra del plugin per salvarne lo stato'));
  for(;;){await new Promise(r=>setTimeout(r,500));const state=await b.poll_vst3_editor(opened.editor_id);if(state.state==='running')continue;
   if(current?.id!==pid||!find()){toast(tr('Plugin state discarded: the project or insert was closed','Stato del plugin scartato: progetto o insert chiuso'));return}
   const x=find();x.params={path:x.params.path,...state.params};markDirty();await persistCurrentProject(false);queueLiveFxRefresh(!trackId,trackId);if(id==='instrument')await openMidiEditor(trackId);else await openVst3Config(!trackId,id,trackId);return;
  }
 }catch(e){toast(e.message)}
}
