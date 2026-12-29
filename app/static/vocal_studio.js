/* Shared, dependency-free MTA score editor. All user strings use DOM properties. */
(() => {
  "use strict";
  const standalone = document.querySelector("#vocal-standalone");
  const key = standalone ? location.hash.slice(1) : "";
  const T = standalone ? (en, it) => (navigator.language.startsWith("it") ? it : en) : (en, it) => tr(en, it);
  const label = (p) =>
    ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][p % 12] + (Math.floor(p / 12) - 1);
  async function local(path, body) {
    const response = await fetch("/local/" + path, {
      method: body ? "POST" : "GET",
      headers: { "X-MTA-Vocal": key },
      body,
    });
    if (!response.ok) throw Error((await response.json().catch(() => ({}))).detail || response.statusText);
    return path === "render" ? response : response.json();
  }
  function icon(shift) {
    const bars = Array.from({ length: 25 }, (_, i) => {
      const h = 3 + Math.abs(Math.sin(i * 0.8 + shift)) * Math.sin((i / 25) * Math.PI) * 23;
      return `<rect x="${3 * i}" y="${14 - h / 2}" width="1.7" height="${h}" rx="1"/>`;
    }).join("");
    return `<svg aria-hidden="true" viewBox="0 0 75 28" fill="${shift ? "#c2b3ff" : "#b0e8ce"}">${bars}</svg>`;
  }
  function slider(id, title, max, value, unit) {
    return `<label class="vs-slider">${title}<output></output><input type="range" min="0" max="${max}" value="${value}" data-unit="${unit}" id="vs-${id}"></label>`;
  }
  function build() {
    return `<div class="vs">
 <div class="vs-top"><div class="vs-brand"><span class="vs-logo">${[8, 19, 26, 15, 7].map((h) => `<i style="height:${h}px"></i>`).join("")}</span><button id="vs-work-arranger">MTA Arranger</button><button id="vs-work-voice">MTA Vocal Studio</button> <small>${standalone ? "STANDALONE" : "MTA"}</small></div>
 ${standalone ? `<button id="vs-audiofile">${T("Audio guide", "Guida audio")}</button><input id="vs-wave" type="file" accept="audio/*" hidden><button id="vs-file">${T("Import MIDI", "Importa MIDI")}</button><input id="vs-import" type="file" accept=".mid,.midi" hidden>` : `<button id="vs-advanced">${T("Advanced voices", "Voci avanzate")}</button>`}
 ${standalone ? "" : `<a class="vs-credit" href="${T("/docs/user/en", "/docs/user")}#arranger" target="_blank" rel="noopener">${T("Guide", "Guida")}</a>`}
 <a class="vs-credit" href="https://acemusic.ai" target="_blank" rel="noopener noreferrer">ACE Music</a>
 <button class="vs-primary" id="vs-render">${T("Render voice", "Genera voce")}</button>
 ${standalone ? "" : `<button id="vs-close" aria-label="${T("Close", "Chiudi")}">×</button>`}</div>
 <div class="vs-body"><aside class="vs-side">
 <div class="vs-path"><strong>${T("Arrange from guide", "Arrangia da guida")}</strong>
 <ol><li>${T("Choose a solo voice, instrument or MIDI melody in Source.", "In Sorgente scegli una voce, uno strumento solista o una melodia MIDI.")}</li>
 <li>${T("Check pitches, BPM and key. Pick a style and form.", "Verifica note, BPM e tonalità. Scegli stile e struttura.")}</li>
 <li>${T("Try a 24 s preview, then Arrange.", "Ascolta 24 s di anteprima e premi Arrangia.")}</li>
 <li>${standalone ? T("Save WAV and MIDI.", "Salva WAV e MIDI.") : T("Add tracks to a DAW + MIDI project.", "Premi Aggiungi tracce in un progetto DAW + MIDI.")}</li></ol></div>
 <p class="vs-title">${T("Voice library", "Libreria voci")}</p>
 <label>${T("Singing language", "Lingua del canto")}<select id="vs-lang"><option value="it">Italiano</option><option value="en">English</option></select></label>
 <label>${T("Engine", "Motore")}<select id="vs-engine"></select></label>
 <div class="vs-voices" id="vs-profiles">
 <button data-voice="alba" aria-pressed="true">${icon(0)}Alba<small>${T("Female", "Femminile")}</small></button>
 <button data-voice="bruno" aria-pressed="false">${icon(1)}Bruno<small>${T("Male", "Maschile")}</small></button></div>
 <label id="vs-voicepick">${T("Timbre · suggested range", "Timbro · estensione consigliata")}<select id="vs-singer"><option value="alba">Alba</option><option value="bruno">Bruno</option></select></label>
 <label id="vs-devlabel">${T("Processing", "Elaborazione")}<select id="vs-device"><option value="auto">Auto · ROCm / CPU</option><option value="cpu">CPU</option><option value="rocm">AMD ROCm</option></select></label>
 <label id="vs-pronlabel">${T("Pronunciation", "Pronuncia")}<select id="vs-pron"><option value="native">${T("Built-in rules", "Regole integrate")}</option><option value="espeak">eSpeak NG · ${T("optional", "opzionale")}</option></select></label>
 <p class="vs-help" id="vs-desc"></p>
 <hr><p class="vs-title">${T("Expression", "Espressione")}</p>
 ${slider("gain", T("Level", "Livello"), 100, 75, "%")}
 ${slider("vib", "Vibrato", 100, 24, " ct")}
 ${slider("delay", T("Vibrato delay", "Ritardo vibrato"), 600, 180, " ms")}
 ${slider("attack", T("Attack", "Attacco"), 120, 8, " ms")}
 </aside>
 <section class="vs-editor">
 <div class="vs-tabs"><span class="vs-title">${T("Source", "Sorgente")}</span><select id="vs-track" aria-label="${T("Source", "Sorgente")}"></select>
 <span class="vs-gap vs-help" id="vs-count"></span><button id="vs-out" aria-label="Zoom out">−</button><button id="vs-in" aria-label="Zoom in">+</button></div>
 <div id="vs-versions" class="vs-tabs" hidden><label>${T("Existing arrangement", "Arrangiamento esistente")}<select id="vs-version"></select></label>
 <button id="vs-reload">${T("Reload original guide", "Ricarica guida originale")}</button>
 <button id="vs-restyle">${T("Change style", "Cambia stile")}</button>
 <label><select id="vs-action"><option value="">${T("New version", "Nuova versione")}</option><option value="replace">${T("Update in place", "Aggiorna in loco")}</option></select></label></div>
 ${flashPanel(T)}
 <details class="vs-flash vs-session" id="vs-band"><summary>${T("Virtual instruments & choir", "Strumenti virtuali e cori")} · <span id="vs-bstate">MTA</span></summary>
 <div class="vs-flash-grid">
 <label class="wide">${T("Instrument", "Strumento")}<select id="vs-patch"></select></label>
 <label>${T("Articulation", "Articolazione")}<select id="vs-art"><option value="normal">${T("Normal", "Normale")}</option><option value="staccato">Staccato</option><option value="legato">Legato</option><option value="accent">${T("Accent", "Accento")}</option></select></label>
 <label>${T("Dynamics", "Dinamica")} %<input type="number" id="vs-dynamics" min="10" max="150" value="100"></label>
 <button id="vs-playpatch" class="wide" disabled>▶ ${T("Play score with instrument", "Suona lo spartito")}</button>
 <label class="wide">${T("Play part", "Esegui parte")}<select id="vs-line"><option value="score">${T("Guide", "Guida")}</option><option value="lead">${T("Developed melody", "Melodia sviluppata")}</option><option value="bass">${T("Bass", "Basso")}</option><option value="keys">${T("Chords", "Accordi")}</option><option value="accent">${T("Accents", "Accenti")}</option></select></label>
 <span class="wide vs-help" id="vs-binfo"></span>
 <details class="wide vs-packages"><summary>${T("Manage instrument plugins", "Gestisci plugin strumenti")}</summary><div id="vs-packages"></div><div class="vs-help" role="status" id="vs-packstatus"></div></details>
 <label class="wide vs-consent"><input type="checkbox" id="vs-double">${T("Double each choir part", "Raddoppia ogni parte del coro")}</label>
 ${Array.from({ length: 8 }, (_, i) => `<label class="vs-seat" hidden>${T(i >= 4 ? "Double" : "Voice", i >= 4 ? "Raddoppio" : "Voce")} ${(i % 4) + 1}<select id="vs-seat${i}"></select></label>`).join("")}
 <button id="vs-singchoir" class="wide" disabled>▶ ${T("Sing choir", "Genera coro")}</button>
 <span class="vs-help wide" id="vs-choirinfo"></span>
 </div></details>
 <details class="vs-flash vs-session" id="vs-transfer"><summary>${T("Voice cloning", "Clonazione vocale")} · OpenVoice V2</summary>
 <div class="vs-flash-grid">
 <span id="vs-cinfo" class="vs-help wide"></span>
 <label class="wide">${T("Target voice", "Timbro di riferimento")} · 3–30 s<input id="vs-ref" type="file" accept=".wav,.flac"></label>
 <label class="wide">${T("Source file or current vocal render", "File sorgente o voce appena generata")}<input id="vs-from" type="file" accept=".wav,.flac"></label>
 <label>${T("Transfer", "Intensità")} %<input id="vs-strength" type="number" value="100" min="1" max="100"></label>
 <label>${T("Device", "Dispositivo")}<select id="vs-cdevice"><option value="cpu">CPU</option><option value="rocm">AMD ROCm</option></select></label>
 <label class="wide vs-consent"><input type="checkbox" id="vs-intonation" checked>${T("Keep source pitch", "Mantieni l’intonazione della sorgente")}</label>
 <span class="wide vs-help">${T("Switch off to hear the raw model output. Pitch can change.", "Disattiva per ascoltare la conversione diretta. L’intonazione può cambiare.")}</span>
 <label class="wide vs-consent"><input type="checkbox" id="vs-allow">${T("I own these voices or have permission to reproduce them.", "Sono voci mie o ho il permesso di riprodurle.")}</label>
 <button id="vs-clone" class="wide" disabled>▶ ${T("Transfer timbre", "Trasferisci timbro")}</button>
 </div></details>

 <div class="vs-reference vs-tools" id="vs-refbar" hidden>
 <label>${T("Find by name or decade", "Cerca per nome o decennio")}<input type="search" id="vs-filter" placeholder="1970 · Genesis"></label>
 <label>${T("Reference artist · optional", "Artista di riferimento · facoltativo")}<select id="vs-artist" translate="no"></select></label>
 <label>${T("Artist influence", "Influenza artista")}<select id="vs-refmode"><option value="blend">${T("Rhythm and sound", "Ritmo e suoni")}</option><option value="palette">${T("Keep genre rhythm", "Mantieni ritmo del genere")}</option></select></label>
 <button id="vs-suggest" disabled></button><span id="vs-traits" class="vs-help"></span>
 </div>
 <div class="vs-auto">
 <label>${T("Style", "Stile")}<select id="vs-style" translate="no">${["Funky", "House", "Blues", "Motown", "Soul", "Dance", "Lounge", "Jazz", "Bossa-Nova", "Samba", "Reggae", "Ska", "Disco", "Pop", "Rock", "Hard-Rock", "Indie", "Unplugged", "Country", "Bluegrass", "Orchestral", "Synthwave", "Lofi", "Neo-Soul", "Gospel", "Latin-Jazz", "Fusion", "Hip-Hop", "Trap", "Techno", "Drum-And-Bass", "Afrobeat", "Progressive-Rock", "Ballad", "60s", "70s", "80s", "90s", "Power-Ballad", "Pop-R&B", "Funk-Pop", "Soul-Funk", "Symphonic-Rock", "Space-Rock", "New-Wave", "Quiet-Storm", "Adult-Contemporary", "Arena-Rock", "2000s", "2010s", "2020s", "Latin-Pop", "Reggaeton", "Italian-Pop", "Modern-Pop", "Urban-R&B"].map((s) => `<option value="${s.toLowerCase().replace("r&b", "rnb")}">${s.replaceAll("-", " ")}</option>`).join("")}</select></label>
 <label>BPM<input id="vs-bpm" type="number" min="40" max="240" step=".1"></label>
 <label>${T("Key", "Tonalità")}<select id="vs-key"><option value="auto">Auto</option></select></label>
 <label>${T("Form", "Struttura")}<select id="vs-form"><option value="blocks">${T("Blocks", "Blocchi")}</option><option value="keep" selected>${T("Original", "Originale")}</option><option value="develop">${T("Full song", "Brano completo")}</option></select></label>
 <label>${T("Choir", "Cori")}<select id="vs-choir"><option value="none">—</option><option value="pop">Pop</option><option value="gospel">Gospel</option><option value="harmony">${T("Harmony", "Armonici")}</option><option value="unison">${T("Unison", "Unisono")}</option><option value="canon">${T("Canon", "Canone")}</option><option value="jazz">Jazz</option></select></label>
 <button id="vs-preview">▶ ${T("Preview", "Anteprima")} 24 s</button>
 <button id="vs-arrange">${T("Arrange", "Arrangia")}</button>
 </div>
 ${blockPanel(T)}
 <div class="vs-chart" id="vs-map" hidden></div>
 <div class="vs-roll"><div class="vs-grid" id="vs-grid"></div></div>
 <div class="vs-strip"><span class="vs-noteinfo" id="vs-note"></span>
 <label>${T("Pitch", "Nota")}<input type="number" step="1" min="16" max="111" id="vs-pitch"></label>
 <label>${T("Syllable", "Sillaba")}<input id="vs-syl" maxlength="32"></label>
 ${standalone ? `<label>${T("Length", "Durata")} (ms)<input id="vs-length" type="number" min="10" max="30000"></label><button id="vs-add">+ ${T("Note", "Nota")}</button><button id="vs-remove">${T("Delete", "Elimina")}</button>` : ""}
 </div>
 <div class="vs-lyrics"><div class="vs-title">${T("Lyrics", "Testo")}</div>
 <div class="vs-row"><input id="vs-text" aria-label="${T("Lyrics", "Testo")}" maxlength="10000"><button id="vs-assign">${T("Assign", "Assegna")}</button></div>
 <p class="vs-help">${T("One syllable per note. Separate with spaces or hyphens. Use + to extend a vowel in guide mode.", "Una sillaba per nota. Separa con spazi o trattini. Usa + per prolungare una vocale in modalità guida.")}</p>
 </div></section></div>
 <div class="vs-foot"><span id="vs-status" role="status"></span><audio controls hidden id="vs-audio"></audio>
 <a class="vs-link" id="vs-save" download="MTA-Vocal.wav" hidden>${T("Save WAV", "Salva WAV")}</a>
 <a class="vs-link" id="vs-mid" hidden download="MTA-Arrangement.mid">MIDI</a>
 <button id="vs-publish" hidden>${T("Add tracks", "Aggiungi tracce")}</button>
 <button id="vs-fimport" hidden>${T("Add WAV track", "Aggiungi traccia WAV")}</button>
 <button id="vs-stop" hidden>${T("Cancel", "Annulla")}</button></div></div>`;
  }
  async function mount(host, project, arranger = false, sourceId = null) {
    host.innerHTML = build();
    const $ = (name) => host.querySelector("#vs-" + name);
    const status = (text) => ($("status").textContent = text);
    const active = () => host.isConnected && (standalone || current?.id === project);
    const root = "/api/projects/" + project + "/ai-studio";
    const area = standalone ? null : currentExtractionRange();
    let start = Math.max(0, Math.floor(area?.start_ms || 0)),
      end = Math.min(
        start + 600000,
        Math.ceil(area?.end_ms || (!standalone && projectDurationMs()) || 600000),
      );
    let tracks = standalone
      ? [
          {
            name: T("New voice", "Nuova voce"),
            notes: [{ pitch: 60, start_ms: 0, duration_ms: 650, velocity: 96 }],
          },
        ]
      : current.tracks.filter((t) => ["midi", "audio"].includes(t.kind));
    let notes = [],
      lyrics = [],
      voice = "alba",
      selected = 0,
      zoom = 165,
      revision = "",
      media = "",
      sequence = 0,
      cap = {},
      job = "",
      busy = false;

    let flashController,
      flashBlob,
      flashOffset = 0;
    const flashUrl = standalone ? "/local/flash" : "/api/native/vocal-flash";
    const flashHeaders = standalone ? { "X-MTA-Vocal": key } : { "X-MTA-Request": "1" };
    const performanceUrl = standalone ? "/local/performance" : "/api/vocal-performance";
    let vocalBlob,
      cloneReady = false,
      bandReady = false;
    function selectSinger(id) {
      voice = id;
      $("singer").value = id;
      for (const b of host.querySelectorAll("[data-voice]"))
        b.setAttribute("aria-pressed", String(b.dataset.voice === id));
      clearAudio();
    }
    const guideBars = (meter) =>
      Math.max(
        1,
        Math.ceil(
          (((notes.at(-1)?.start_ms || 0) + (notes.at(-1)?.duration_ms || 0)) * Number($("bpm").value)) /
            (60000 * MtaSolos.meterInfo(meter).quarters) -
            1e-8,
        ),
      );
    async function readSection(file, index) {
      if (file) {
        if (/\.midi?$/i.test(file.name)) {
          if (file.size > 8 * 1024 * 1024) throw Error("Max 8 MiB");
          const response = await fetch(performanceUrl + "/section-midi", {
            method: "POST",
            headers: flashHeaders,
            body: file,
            redirect: "error",
          });
          if (!response.ok) throw Error(T("Select a single MIDI melody", "Seleziona una sola melodia MIDI"));
          return await response.json();
        }
        if (file.size > 150 * 1024 * 1024) throw Error("Max 150 MiB");
        return (await decode(await file.arrayBuffer())).notes;
      }
      if (index === "score") return notes;
      const t = tracks[Number(index)];
      if (standalone) return t.notes;
      const data =
        t.kind === "audio"
          ? await analyzeTrack(t)
          : await api(
              root + "/vocal-score?" + new URLSearchParams({ track_id: t.id, start_ms: start, end_ms: end }),
            );
      if (data.revision !== revision)
        throw Error(T("Project changed. Reload the guide.", "Progetto modificato. Ricarica la guida."));
      return data.notes;
    }
    async function autoChords(section) {
      const cfg = board.config();
      const block = cfg.blocks[section];
      block.chords = "";
      if (block.solo?.mode === "guide" && !block.guide?.length) block.solo.mode = "auto";
      const song = await runWorker({
        task: "score",
        notes,
        lyrics,
        section,
        ...cfg,
        form: "blocks",
        key: $("key").value,
        bpm: Number($("bpm").value),
        style: $("style").value,
        choir: $("choir").value,
        reference: board.reference(),
      });
      return song.chart;
    }
    const board = editBlocks({
      $,
      T,
      clearAudio,
      selectSinger,
      layoutChoir,
      arrange,
      perform,
      readSection,
      autoChords,
      guideBars,
    });
    function workspace(isArranger) {
      const shell = host.querySelector(".vs");
      shell.classList.toggle("vs-arranging", isArranger);
      shell.classList.toggle("vs-vocals", !isArranger);
      const title = isArranger ? "MTA Arranger" : "MTA Vocal Studio";
      if (standalone) document.title = title;
      else host.setAttribute("aria-label", title);
      $("work-arranger").setAttribute("aria-pressed", String(isArranger));
      $("work-voice").setAttribute("aria-pressed", String(!isArranger));
      board.draw();
    }
    $("work-arranger").onclick = () => workspace(true);
    $("work-voice").onclick = () => workspace(false);
    if (arranger) $("form").value = "blocks";
    workspace(arranger);
    $("singer").onchange = () => selectSinger($("singer").value);
    function layoutChoir() {
      const n = { pop: 2, unison: 2, gospel: 4, canon: 2, harmony: 3, jazz: 4 }[$("choir").value] || 0;
      for (let i = 0; i < 8; i++)
        $("seat" + i).parentElement.hidden = i % 4 >= n || (i >= 4 && !$("double").checked);
      $("singchoir").disabled = busy || !bandReady || !n;
      $("choirinfo").textContent = n
        ? String(n * ($("double").checked ? 2 : 1)) +
          T(" voices · low to high", " voci · dal grave all’acuto")
        : T("Select a choir in the style bar", "Seleziona un coro nella barra degli stili");
    }
    $("choir").addEventListener("change", layoutChoir);
    $("double").onchange = layoutChoir;
    function resetConsent() {
      $("allow").checked = false;
      $("clone").disabled = true;
    }
    $("ref").onchange = $("from").onchange = resetConsent;
    $("allow").onchange = () => {
      $("clone").disabled = !cloneReady || !$("allow").checked;
    };
    async function loadPerformance() {
      try {
        const response = await fetch(performanceUrl, {
          headers: flashHeaders,
          cache: "no-store",
          redirect: "error",
        });
        if (!response.ok) throw Error(response.statusText);
        const info = await response.json();
        if (!active()) return;
        const defaults = ["ugo", "andrea", "viola", "alba", "aldo", "leo", "mira", "iride"];
        const options = () =>
          info.singers.map(
            (s) => new Option(s.name + " · " + s.register + " · " + label(s.low) + "–" + label(s.high), s.id),
          );
        board.catalog(info, options);
        $("singer").replaceChildren(...options());
        $("singer").value = voice;
        defaults.forEach((id, i) => {
          const list = $("seat" + i);
          list.replaceChildren(...options());
          list.value = id;
        });
        const programs = $("patch");
        for (const engine of ["mta", "gm"]) {
          let index = 0;
          for (const [family, names] of Object.entries(info[engine])) {
            const group = document.createElement("optgroup");
            group.label = engine.toUpperCase() + " · " + family;
            group.disabled = engine === "gm" && !info.gmAvailable;
            for (const name of names) group.append(new Option(name, engine + ":" + index++));
            programs.append(group);
          }
        }
        instrumentPlugins($, T, info, performanceUrl, flashHeaders, active);
        $("bstate").textContent = "36 MTA" + (info.gmAvailable ? " + 128 GM" : "");
        $("binfo").textContent = info.gmAvailable
          ? "FluidR3 GM · 48 kHz"
          : T("Install FluidR3 GM for 128 more programs", "Installa FluidR3 GM per altri 128 programmi");
        $("cinfo").textContent = !info.local
          ? T("Desktop or standalone only", "Solo desktop o standalone")
          : info.clone
            ? T(
                "Private · WAV or FLAC · use an isolated voice",
                "Privato · WAV o FLAC · usa una voce isolata",
              )
            : T("Install OpenVoice V2 locally", "Installa OpenVoice V2 in locale");
        cloneReady = info.clone;
        for (const id of ["ref", "from", "allow", "strength", "cdevice", "intonation"])
          $(id).disabled = !cloneReady;
        bandReady = true;
        $("playpatch").disabled = busy;
        layoutChoir();
      } catch {
        $("bstate").textContent = $("cinfo").textContent = T(
          "Private session required",
          "Sessione privata richiesta",
        );
      }
    }
    $("playpatch").onclick = () => perform("instrument");
    $("singchoir").onclick = () => perform("choir");
    $("clone").onclick = () => perform("clone");
    async function perform(kind) {
      if (busy || !active()) return;
      const clone = kind === "clone",
        choir = kind === "choir" || kind === "duet";
      if (!clone && !notes.length) return status(T("Choose a score", "Seleziona uno spartito"));
      if (choir && !assign()) return;
      const controls = [...host.querySelectorAll("button:not(#vs-close),input,select")].filter(
        (n) => !n.disabled,
      );
      controls.forEach((n) => (n.disabled = true));
      busy = true;
      try {
        const headers = { ...flashHeaders };
        let body, name;
        status(T("Rendering…", "Sintesi in corso…"));
        if (clone) {
          const ref = $("ref").files[0],
            src = $("from").files[0] || vocalBlob;
          if (!cloneReady || !$("allow").checked || !ref || !src)
            throw Error(
              T(
                "Choose a source, a reference and confirm permission",
                "Scegli una sorgente e un riferimento e conferma il permesso",
              ),
            );
          if (ref.size > 24 * 1024 * 1024 || src.size > 150 * 1024 * 1024) throw Error("Max 24 / 150 MiB");
          Object.assign(headers, {
            "X-Voice-Consent": "yes",
            "X-Reference-Bytes": String(ref.size),
            "X-Voice-Strength": String(Number($("strength").value) / 100),
            "X-Voice-Device": $("cdevice").value,
            "X-Voice-Pitch": $("intonation").checked ? "guide" : "raw",
          });
          body = new Blob([ref, src]);
          name = "OpenVoice-V2";
        } else {
          const partId = $("line").value;
          const song =
            choir || partId !== "score"
              ? await runWorker({
                  task: "score",
                  notes,
                  lyrics,
                  bpm: Number($("bpm").value),
                  key: $("key").value,
                  style: $("style").value,
                  choir: $("choir").value,
                  form: $("form").value,
                  ...board.config(),
                  reference: board.reference(),
                })
              : null;
          const [engine, program, plugin] = $("patch").value.split(":");
          let parts;
          if (kind === "duet") {
            const duet = song.parts.find((p) => p.id === "duet");
            if (!duet)
              throw Error(
                T("Enable a second voice on a lead block", "Attiva la seconda voce in un blocco con solista"),
              );
            parts = [
              {
                notes: song.parts.find((p) => p.id === "lead").notes,
                syllables: song.leadLyrics,
                singer: voice,
              },
              { notes: duet.notes, syllables: song.duetLyrics, singer: $("partner").value },
            ];
            name = "Duet-" + voice + "-" + $("partner").value;
          } else if (choir) {
            const backing = song.parts.filter((p) => p.id.startsWith("choir"));
            const singers = (offset) =>
              backing.map((p) => ({
                notes: p.notes,
                syllables: song.choirLyrics[p.id],
                singer: $("seat" + (offset + Number(p.id.slice(5)))).value,
              }));
            parts = singers(0);
            if ($("double").checked) parts.push(...singers(4));
            if (!parts.length) throw Error(T("Select a choir", "Seleziona un coro"));
            name = "Choir-" + $("choir").value + "-" + parts.length;
          } else {
            const line = song ? song.parts.find((p) => p.id === partId)?.notes : notes;
            if (!line?.length) throw Error(T("Empty part", "Parte vuota"));
            parts = [{ notes: line }];
            name = $("patch").selectedOptions[0].textContent + "-" + partId;
          }
          headers["Content-Type"] = "application/json";
          body = JSON.stringify({
            engine: choir ? "choir" : engine,
            program: choir ? 0 : Number(program),
            ...(engine === "plugin" && !choir ? { plugin } : {}),
            parts,
            articulation: choir ? "normal" : $("art").value,
            dynamics: Number($("dynamics").value) / 100,
            language: $("lang").value,
            device: choir ? $("device").value : "cpu",
          });
        }
        const res = await fetch(performanceUrl + (clone ? "/clone" : "/render"), {
          method: "POST",
          headers,
          body,
          redirect: "error",
          cache: "no-store",
        });
        if (!res.ok) throw Error((await res.json().catch(() => ({}))).detail || res.statusText);
        const blob = await res.blob();
        if (!active()) return;
        clearAudio();
        media = URL.createObjectURL(blob);
        $("audio").src = $("save").href = media;
        $("save").download = "MTA-" + name + ".wav";
        $("audio").hidden = $("save").hidden = false;
        flashBlob = blob;
        flashOffset = start;
        $("fimport").hidden = standalone || current.target === "MIDI";
        status(name + " · WAV · 48 kHz / 24 bit");
        await $("audio")
          .play()
          .catch(() => {});
      } catch (error) {
        status(error.message);
      } finally {
        controls.forEach((n) => (n.disabled = false));
        busy = false;
        if (clone) {
          $("ref").value = $("from").value = "";
          resetConsent();
        }
        layoutChoir();
      }
    }

    const flashOff = T(
      "Disabled · configure local weights and runtime",
      "Disattivato · configura pesi e runtime locali",
    );
    $("fstate").textContent = flashOff;
    $("fcancel").onclick = () => flashController?.abort();
    $("fmode").onchange = () => {
      $("ftime").disabled = $("fmode").value !== "prompt";
      clearAudio();
    };
    $("ftime").disabled = true;
    host.querySelector(".vs-flash").ontoggle = async (event) => {
      if (!event.target.open || busy) return;
      try {
        const r = await fetch(flashUrl, { headers: flashHeaders, redirect: "error", cache: "no-store" });
        if (!r.ok) throw Error();
        const state = await r.json();
        $("fstate").textContent = state.configured ? "Flash 0.4.3 · " + state.backend : flashOff;
        $("fgo").disabled = $("fdraft").disabled = !state.configured;
      } catch {
        $("fstate").textContent = T("Local desktop or standalone only", "Solo desktop locale o standalone");
        $("fgo").disabled = $("fdraft").disabled = true;
      }
    };
    $("fgo").onclick = () => generateSong(false);
    $("fdraft").onclick = () => generateSong(true);
    async function generateSong(preview) {
      if (busy) return;
      if (!$("fconsent").checked)
        return status(T("Review and accept the Flash license first", "Leggi e accetta la licenza Flash"));
      const mode = $("fmode").value,
        style = $("style").value,
        singer = $("fvoice").value;
      const instrumental = singer === "instrumental";
      const words = instrumental ? "" : $("flyrics").value.trim();
      if (!instrumental && !words) return status(T("Enter the song lyrics", "Inserisci il testo da cantare"));
      const prompt = $("fprompt").value.trim();
      if (mode === "prompt" && !prompt) return status(T("Describe your song", "Descrivi il brano"));
      if (mode !== "prompt" && !notes.length)
        return status(T("Select a melody first", "Seleziona prima una melodia"));
      const controls = [
        ...host.querySelectorAll("button:not(#vs-close,#vs-fcancel),input,select,textarea"),
      ].filter((n) => !n.disabled);
      clearAudio();
      controls.forEach((n) => (n.disabled = true));
      busy = true;
      const controller = (flashController = new AbortController());
      $("fcancel").hidden = false;
      const startTime = Date.now();
      const elapsed = () =>
        status(
          "Flash · " +
            T("Local synthesis", "Sintesi locale") +
            " · " +
            Math.floor((Date.now() - startTime) / 1000) +
            " s",
        );
      elapsed();
      const timer = setInterval(elapsed, 1000);
      try {
        const bpm = Number($("bpm").value),
          choir = $("choir").value;
        const guide =
          mode === "prompt"
            ? null
            : await runWorker({
                task: "score",
                notes,
                style,
                bpm,
                choir,
                key: $("key").value,
                form: $("form").value,
                ...board.config(),
                reference: board.reference(),
              });
        if (!active() || controller.signal.aborted) return;
        const caption = [
          style,
          bpm + " BPM",
          instrumental ? "instrumental" : singer + " lead vocals",
          !instrumental && choir !== "none" ? choir + " backing vocals" : "",
          prompt,
        ]
          .filter(Boolean)
          .join(", ");
        const duration = preview
          ? 24
          : guide
            ? Math.min(600, guide.duration / 1000)
            : Number($("ftime").value);
        const body = {
          caption,
          duration,
          seed: Number($("fseed").value),
          language: $("lang").value,
          lyrics: words,
          instrumental,
          accepted: true,
          score: guide ? flashScore(guide) : "",
          chords: mode === "score",
        };
        if (caption.length + words.length > 4096)
          throw Error(
            T("Description and lyrics exceed 4096 characters", "Descrizione e testo superano 4096 caratteri"),
          );
        const response = await fetch(flashUrl, {
          method: "POST",
          headers: { ...flashHeaders, "Content-Type": "application/json" },
          signal: controller.signal,
          redirect: "error",
          body: JSON.stringify(body),
        });
        if (!response.ok) throw Error((await response.json()).detail || response.statusText);
        const blob = await response.blob();
        if (!active()) return;
        media = URL.createObjectURL(blob);
        $("audio").src = $("save").href = media;
        $("save").download = "Flash-" + style + "-" + body.seed + ".wav";
        $("audio").hidden = $("save").hidden = false;
        flashBlob = blob;
        flashOffset = guide ? start : 0;
        $("fimport").hidden = standalone || preview || current.target === "MIDI";
        status("Flash · " + style + " · 48 kHz · " + body.seed);
        if (preview)
          await $("audio")
            .play()
            .catch(() => {});
      } catch (err) {
        status(controller.signal.aborted ? T("Cancelled", "Annullato") : err.message);
      } finally {
        clearInterval(timer);
        busy = false;
        flashController = null;
        $("fcancel").hidden = true;
        controls.forEach((n) => (n.disabled = false));
      }
    }
    $("fimport").onclick = async () => {
      if (!flashBlob || standalone || busy || !active()) return;
      if (hasUnsavedProjectChanges() || autosaveBusy)
        return status(T("Save changes first", "Salva prima le modifiche"));
      const fd = new FormData();
      fd.append("file", flashBlob, $("save").download);
      busy = true;
      $("fimport").disabled = true;
      try {
        let j = await api(
          "/api/projects/" + project + "/track-import-jobs?sync_mode=manual&offset_ms=" + flashOffset,
          { method: "POST", body: fd },
        );
        $("fimport").hidden = true;
        while (["running", "queued"].includes(j.status)) {
          status(T("Importing audio", "Importazione audio") + " · " + j.progress + "%");
          await new Promise((resolve) => setTimeout(resolve, 750));
          j = await api("/api/media-jobs/" + j.id);
        }
        if (j.status !== "completed") throw Error(j.message || "Import failed");
        await reconcileAiProject(project);
        if (active()) {
          revision = (await api("/api/projects/" + project + "/midi/revision")).revision;
          status(T("Audio track added", "Traccia audio aggiunta"));
        }
      } catch (err) {
        status(err.message);
      } finally {
        busy = false;
        $("fimport").disabled = false;
      }
    };

    let worker = null,
      midUrl = "",
      songResult = null,
      sourceAudio = null,
      detected = null,
      publication = "";
    function runWorker(data) {
      return new Promise((resolve, reject) => {
        const task = new Worker("/static/vocal_arranger.js?v=5");
        worker = task;
        const finish = () => {
          task.terminate();
          if (worker === task) worker = null;
        };
        task.onmessage = ({ data }) => {
          finish();
          if (data.error) reject(Error(data.error));
          else resolve(data);
        };
        task.onerror = (e) => {
          finish();
          reject(Error(e.message || "Arranger error"));
        };
        task.postMessage(data);
      });
    }
    function invalidArrangement() {
      if (midUrl) URL.revokeObjectURL(midUrl);
      midUrl = "";
      songResult = null;
      $("mid").hidden = $("publish").hidden = $("map").hidden = true;
    }
    async function decode(data, from = 0, to = 600000) {
      if (data.byteLength > 150 * 1024 * 1024) throw Error(T("Audio exceeds 150 MiB", "Audio oltre 150 MiB"));
      const ctx = new OfflineAudioContext(1, 1, 24000);
      const decoded = await ctx.decodeAudioData(data);
      const left = Math.round(from * 24),
        right = Math.min(decoded.length, Math.round(to * 24));
      if (right <= left || right - left > 14400000)
        throw Error(T("Select up to ten minutes", "Seleziona fino a dieci minuti"));
      const mono = new Float32Array(right - left);
      for (let i = 0; i < decoded.numberOfChannels; i++) {
        const channel = decoded.getChannelData(i);
        for (let j = 0; j < mono.length; j++) mono[j] += channel[left + j] / decoded.numberOfChannels;
      }
      const short = new Float32Array(Math.floor(mono.length / 3));
      for (let i = 0; i < short.length; i++) short[i] = (mono[3 * i] + mono[3 * i + 1] + mono[3 * i + 2]) / 3;
      const { notes } = await runWorker({ task: "detect", samples: short });
      return { notes, audio: mono };
    }
    async function analyzeTrack(track) {
      status(T("Detecting melody…", "Rilevamento melodia…"));
      const stamp = (await api("/api/projects/" + project + "/midi/revision")).revision;
      const response = await api(
        "/api/projects/" + project + "/preview-track/" + encodeURIComponent(track.id) + "?render=false",
      );
      const data = await decode(await response.arrayBuffer(), start, end);
      return { ...data, revision: stamp };
    }
    let savedVersions = [];
    function versions() {
      if (standalone) return;
      savedVersions = current.tracks.filter(
        (t) => t.music_part_id === "lead" && t.music_generation?.backend === "mta-arranger-1",
      );
      $("versions").hidden = !savedVersions.length;
      $("version").replaceChildren(
        ...savedVersions.map((v, i) => new Option(v.name + " · " + v.music_result_id.slice(0, 6), String(i))),
      );
      $("version").selectedIndex = savedVersions.length - 1;
      $("action").value = "";
    }
    $("reload").onclick = () => restoreVersion(false);
    $("restyle").onclick = () => restoreVersion(true);
    async function restoreVersion(restyle) {
      const v = savedVersions[$("version").selectedIndex],
        meta = v?.music_generation;
      if (!meta) return;
      const idx = tracks.findIndex((t) => t.id === meta.source);
      if (idx < 0) {
        status(T("Guide not found", "Guida non trovata"));
        return;
      }
      $("action").value = "";
      $("action").onchange();
      start = meta.start;
      end = meta.end;
      $("track").selectedIndex = idx;
      previous = null;
      drafts.delete(tracks[idx]);
      await load();
      if (
        !active() ||
        !notes.length ||
        source()?.id !== meta.source ||
        v !== savedVersions[$("version").selectedIndex]
      )
        return;
      if (restyle) {
        // The first complete lead phrase carries any piano roll corrections.
        // Match timings before applying them to avoid changing a different take.
        const first = meta.blocks?.findIndex((b) => b.lead && !b.guide?.length);
        const bars =
          meta.form === "blocks"
            ? meta.blocks
                .slice(0, Math.max(first, 0))
                .reduce(
                  (sum, b) =>
                    sum +
                    (b.units * MtaSolos.meterInfo(b.meter).quarters * meta.bpm) / (4 * (b.tempo ?? meta.bpm)),
                  0,
                )
            : meta.form === "develop"
              ? 2
              : 0;
        const intro = (bars * 240000) / meta.bpm;
        const localOnly = meta.form === "blocks" && first === -1;
        const scale = meta.bpm / (meta.blocks?.[first]?.tempo ?? meta.bpm);
        const phrase = localOnly
          ? meta.main_guide?.map(([pitch, start_ms, duration_ms]) => ({
              pitch,
              start_ms: start_ms + meta.start + intro,
              duration_ms,
            }))
          : v.midi_notes?.filter((n) => n.start_ms >= meta.start + intro - 0.01).slice(0, notes.length);
        if (
          meta.lyrics?.length !== notes.length ||
          phrase?.length !== notes.length ||
          phrase.some(
            (n, i) =>
              Math.abs(n.start_ms - meta.start - intro - notes[i].start_ms * scale) > 0.1 ||
              Math.abs(n.duration_ms - notes[i].duration_ms * scale) > 0.1,
          )
        ) {
          status(
            T(
              "Guide timing changed. Create a new version.",
              "Tempi della guida modificati. Crea una nuova versione.",
            ),
          );
          return;
        }
        notes.forEach((n, i) => (n.pitch = phrase[i].pitch));
        $("action").value = "replace";
        $("action").onchange();
      }
      for (const field of ["bpm", "style", "choir", "form", "key"]) $(field).value = meta[field];
      board.restore(meta);
      if (meta.singer && bandReady) selectSinger(meta.singer);
      if (Array.isArray(meta.ensemble) && bandReady)
        meta.ensemble.forEach((v, i) => {
          if (i < 8) $("seat" + i).value = v;
        });
      $("double").checked = !!meta.doubled;
      layoutChoir();
      $("lang").value = meta.language;
      engines();
      if (meta.lyrics?.length === notes.length) {
        lyrics = [...meta.lyrics];
        $("text").value = lyrics.join(" ");
      }
      draw();
      status(
        T(
          restyle
            ? "Arrangement loaded. Choose a style and preview."
            : "Original guide restored. Choose a style and preview.",
          restyle
            ? "Arrangiamento caricato. Scegli uno stile e ascolta l’anteprima."
            : "Guida originale ripristinata. Scegli uno stile e ascolta l’anteprima.",
        ),
      );
    }
    $("version").onchange = () => {
      $("action").value = "";
      $("action").onchange();
      clearAudio();
    };
    $("action").onchange = () => {
      $("publish").textContent = $("action").value
        ? T("Update tracks", "Aggiorna tracce")
        : T("Add tracks", "Aggiungi tracce");
    };
    $("preview").onclick = () => arrange(true);
    $("arrange").onclick = () => arrange(false);
    async function arrange(preview, section) {
      if (busy || !assign()) return;
      clearAudio();
      busy = true;
      const controls = [...host.querySelectorAll("button:not(#vs-close),input,select")].filter(
        (n) => !n.disabled,
      );
      controls.forEach((n) => (n.disabled = true));
      try {
        status(T("Building arrangement…", "Arrangiamento in corso…"));
        const original =
          sourceAudio &&
          detected?.length === notes.length &&
          notes.every(
            (n, i) =>
              n.pitch === detected[i].pitch &&
              n.start_ms === detected[i].start_ms &&
              n.duration_ms === detected[i].duration_ms,
          );
        const result = await runWorker({
          task: preview ? "preview" : "full",
          section,
          notes,
          lyrics,
          bpm: Number($("bpm").value),
          key: $("key").value,
          style: $("style").value,
          choir: $("choir").value,
          form: $("form").value,
          ...board.config(),
          reference: board.reference(),
          audio: original ? sourceAudio : null,
        });
        if (!active()) return;
        if (preview) {
          media = URL.createObjectURL(new Blob([result.wav], { type: "audio/wav" }));
          $("audio").src = $("save").href = media;
          $("save").download = "Preview-" + $("style").value + ".wav";
          $("audio").hidden = $("save").hidden = false;
          status(
            (Number.isInteger(section)
              ? T("Section", "Sezione") +
                " " +
                (section + 1) +
                " · " +
                ($("groove").value || $("style").value)
              : $("style").selectedOptions[0].textContent) +
              " · 24 s" +
              (result.looped ? T(" · looped guide", " · guida ripetuta") : "") +
              (result.fallback ? T(" · pattern fallback", " · pattern di riserva") : ""),
          );
          try {
            await $("audio").play();
          } catch {
            status(T("Press Play for the 24 s preview", "Premi Play per l’anteprima di 24 s"));
          }
          return;
        }
        songResult = result.song;
        publication = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        const summary = songResult.sections
          .map(
            (s) =>
              s.name +
              " (" +
              s.bars +
              " · " +
              s.meter +
              " · " +
              s.tempo +
              " BPM" +
              ")" +
              (s.method === "fallback" ? T(" [pattern fallback]", " [pattern di riserva]") : ""),
          )
          .join(" → ");
        $("map").textContent = songResult.key + " · " + summary + "\n" + songResult.chart.join("  ·  ");
        $("map").hidden = false;
        midUrl = URL.createObjectURL(new Blob([result.midi], { type: "audio/midi" }));
        $("mid").href = midUrl;
        $("mid").hidden = false;
        $("publish").hidden = !!standalone;
        media = URL.createObjectURL(new Blob([result.wav], { type: "audio/wav" }));
        $("audio").src = $("save").href = media;
        $("save").download = "MTA-" + $("style").value + ".wav";
        $("audio").hidden = $("save").hidden = false;
        status(
          songResult.parts.length +
            T(" tracks · demo mix · ", " tracce · mix demo · ") +
            (original && songResult.repeats.length
              ? T("original guide", "guida originale")
              : T("synthesized guide", "guida sintetica")),
        );
      } catch (error) {
        status(error.message);
      } finally {
        controls.forEach((n) => (n.disabled = false));
        busy = false;
      }
    }
    $("publish").onclick = async () => {
      if (standalone || !active() || !songResult || busy) return;
      busy = true;
      $("publish").disabled = true;
      const previous = project;
      try {
        if (!["DAW_MIDI", "MIDI"].includes(current.target))
          throw Error(
            T("Choose DAW + MIDI in Project info first", "Seleziona DAW + MIDI in Informazioni progetto"),
          );
        if (hasUnsavedProjectChanges() || autosaveBusy)
          throw Error(T("Save and reopen the project", "Salva e riapri il progetto"));
        const data = {
          publication_id: publication,
          expected_revision: revision,
          result: { parts: songResult.parts, offset_ms: start },
          arrangement: {
            source: source().id,
            start,
            end,
            lyrics,
            language: $("lang").value,
            form: $("form").value,
            ...board.config(),
            ...($("form").value === "blocks" && !board.config().blocks.some((b) => b.lead && !b.guide?.length)
              ? { main_guide: notes.map((n) => [n.pitch, n.start_ms, n.duration_ms]) }
              : {}),
            bpm: Number($("bpm").value),
            key: $("key").value,
            style: $("style").value,
            choir: $("choir").value,
            singer: voice,
            ensemble: bandReady ? Array.from({ length: 8 }, (_, i) => $("seat" + i).value) : [],
            doubled: $("double").checked,
            lead_lyrics: songResult.leadLyrics,
            choir_lyrics: songResult.choirLyrics,
            duet_lyrics: songResult.duetLyrics,
            replace: $("action").value ? savedVersions[$("version").selectedIndex]?.music_result_id : "",
          },
        };
        await api("/api/projects/" + previous + "/midi/arrangement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        await reconcileAiProject(previous);
        if (active()) {
          $("publish").hidden = true;
          revision = (await api("/api/projects/" + project + "/midi/revision")).revision;
          versions();
          $("action").onchange();
          status(
            T(
              data.arrangement.replace
                ? "Arrangement updated."
                : "Tracks added. Reopen Vocal Studio to sing a choir part.",
              data.arrangement.replace
                ? "Arrangiamento aggiornato."
                : "Tracce aggiunte. Riapri Vocal Studio per cantare una parte del coro.",
            ),
          );
        }
      } catch (error) {
        status(error.message);
      } finally {
        busy = false;
        $("publish").disabled = false;
      }
    };
    for (const setting of ["style", "bpm", "choir", "form", "key"]) $(setting).onchange = clearAudio;
    $("bpm").value = standalone ? 100 : Math.max(40, Math.min(240, current.bpm || 120));
    for (const name of ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"])
      for (const suffix of ["", "m"]) $("key").add(new Option(name + suffix, name + suffix));
    if (standalone) {
      $("audiofile").onclick = () => $("wave").click();
      $("wave").onchange = async () => {
        const file = $("wave").files[0];
        if (!file) return;
        try {
          if (file.size > 150 * 1024 * 1024) throw Error("Max 150 MiB");
          status(T("Detecting melody…", "Rilevamento melodia…"));
          const parsed = await decode(await file.arrayBuffer());
          tracks.push({ ...parsed, name: file.name });
          populate();
          $("track").selectedIndex = tracks.length - 1;
          await load();
        } catch (error) {
          status(error.message);
        } finally {
          $("wave").value = "";
        }
      };
    }

    function clearAudio() {
      if (media) status(T("Settings changed. Preview again.", "Impostazioni cambiate. Ripeti l’anteprima."));
      if (vocalBlob) resetConsent();
      vocalBlob = null;
      flashBlob = null;
      $("fimport").hidden = true;
      invalidArrangement();
      $("audio").pause();
      $("audio").removeAttribute("src");
      $("audio").hidden = $("save").hidden = true;
      if (media) URL.revokeObjectURL(media);
      media = "";
      host.querySelector(".vs-playhead")?.remove();
    }
    if (!standalone) {
      host.onclose = () => {
        clearAudio();
        flashController?.abort();
        worker?.terminate();
        host.remove();
      };
      $("close").onclick = () => host.close();
      $("advanced").onclick = () => {
        host.close();
        openVocalSynthesis();
      };
    }
    function profiles() {
      const type = $("engine").value.split(":")[0],
        guide = type === "guide";
      $("voicepick").hidden = $("profiles").hidden = $("devlabel").hidden = $("pronlabel").hidden = !guide;
      for (const id of ["vib", "delay", "attack"]) $(id).disabled = type === "odd";
      $("desc").textContent = guide
        ? T("Formant guide · no recordings", "Guida a formanti · senza campioni")
        : type === "odd"
          ? "OddVoices · CPU"
          : "DiffSinger · " + T("managed bank", "banco gestito");
      clearAudio();
    }
    function engines() {
      const lang = $("lang").value;
      $("engine").replaceChildren(new Option(T("MTA · Guide", "MTA · Guida"), "guide"));
      if (lang === "en")
        for (const v of cap.voicebanks || [])
          if (v.installed) $("engine").add(new Option("OddVoices · " + v.name, "odd:" + v.id));
      for (const v of cap.managed_assets || [])
        if (v.kind === "diffsinger" && v.admitted && v.languages?.includes(lang))
          $("engine").add(new Option("DiffSinger · " + v.name, "neural:" + v.id));
      profiles();
    }
    $("pron").onchange = $("device").onchange = clearAudio;
    $("lang").onchange = engines;
    $("engine").onchange = profiles;
    engines();
    for (const button of host.querySelectorAll("[data-voice]"))
      button.onclick = () => selectSinger(button.dataset.voice);
    for (const slider of host.querySelectorAll("input[type=range]")) {
      slider.oninput = () => {
        slider.previousElementSibling.textContent = slider.value + slider.dataset.unit;
        clearAudio();
      };
      slider.oninput();
    }
    function choose(i) {
      selected = i;
      const n = notes[i];
      if (!n) return;
      $("note").textContent = label(n.pitch) + " · " + ((start + n.start_ms) / 1000).toFixed(2) + " s";
      $("pitch").value = n.pitch;
      $("syl").value = lyrics[i];
      if (standalone) $("length").value = Math.round(n.duration_ms);
      const last = host.querySelector(".vs-cell[aria-pressed=true]");
      last?.setAttribute("aria-pressed", "false");
      $("grid")
        .querySelector('[data-index="' + i + '"]')
        ?.setAttribute("aria-pressed", "true");
    }
    function draw() {
      const g = $("grid");
      g.replaceChildren();
      $("render").disabled = busy || !notes.length || (!standalone && source()?.kind === "audio");
      $("preview").disabled = $("arrange").disabled = busy || !notes.length;
      $("count").textContent = notes.length + T(" notes", " note");
      if (!notes.length) return;
      const max = Math.min(127, Math.max(...notes.map((n) => n.pitch), notes[0].pitch + 5) + 2);
      const min = Math.max(0, Math.min(...notes.map((n) => n.pitch), max - 11) - 2);
      const total = Math.max(...notes.map((n) => n.start_ms + n.duration_ms)) / 1000;
      const w = Math.max(g.parentElement.clientWidth, Math.ceil((total + 0.5) * zoom) + 60);
      g.style.width = w + "px";
      g.style.height = 29 + 24 * (max - min + 1) + 69 + "px";
      const add = (cls, x, y, text = "", tag = "div") => {
        const el = document.createElement(tag);
        el.className = cls;
        el.style.left = x + "px";
        if (y != null) el.style.top = y + "px";
        el.textContent = text;
        g.append(el);
        return el;
      };
      for (let p = max; p >= min; p--) {
        const row = add("vs-key" + (label(p).includes("♯") ? " sharp" : ""), 0, 29 + (max - p) * 24);
        const k = document.createElement("span");
        k.textContent = label(p);
        row.append(k);
      }
      for (let j = 0; (j * zoom) / 2 + 57 < w; j++) {
        const x = 57 + (j * zoom) / 2;
        add("vs-beat", x, null);
        if (!(j % (zoom < 95 ? 4 : 2))) add("vs-tick", x, 0, (start / 1000 + j / 2).toFixed(1) + "s");
      }
      const lane = add("vs-lane", 0, null);
      lane.append(document.createElement("small"));
      lane.firstChild.textContent = "Vel.";
      notes.forEach((n, i) => {
        const x = 57 + (n.start_ms * zoom) / 1000,
          width = Math.max(5, (n.duration_ms * zoom) / 1000 - 2);
        const b = add("vs-cell", x, 30 + (max - n.pitch) * 24, lyrics[i], "button");
        b.dataset.index = i;
        b.title = label(n.pitch) + " · " + lyrics[i];
        b.style.width = width + "px";
        b.onclick = () => choose(i);
        b.onpointerdown = (event) => {
          if (busy || event.button !== 0) return;
          const y = event.clientY;
          b.setPointerCapture(event.pointerId);
          b.onpointermove = (move) => {
            b.style.transform = "translateY(" + Math.round((move.clientY - y) / 24) * 24 + "px)";
          };
          b.onlostpointercapture = () => {
            b.onpointermove = null;
            b.style.transform = "";
          };
          b.onpointerup = (up) => {
            b.onpointermove = null;
            const steps = Math.round((y - up.clientY) / 24);
            if (steps) {
              choose(i);
              changePitch(n.pitch + steps);
            }
          };
        };
        b.ondblclick = () => {
          $("syl").select();
        };
        b.onkeydown = (e) => {
          if (["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            choose(i);
            changePitch(n.pitch + (e.key === "ArrowUp" ? 1 : -1));
            g.querySelector('[data-index="' + i + '"]').focus();
          }
        };
        const v = document.createElement("span");
        v.style.cssText = `left:${x}px;width:${width}px;height:${(n.velocity / 127) * 56}px`;
        lane.append(v);
      });
      choose(selected);
    }
    function changePitch(p) {
      if (!notes.length) return;
      notes[selected].pitch = Math.min(111, Math.max(16, Math.round(p)));
      clearAudio();
      draw();
    }
    $("pitch").onchange = () => changePitch(Number($("pitch").value));
    $("syl").onchange = () => {
      if (!notes.length) return;
      lyrics[selected] = $("syl").value.trim();
      $("text").value = lyrics.join(" ");
      clearAudio();
      draw();
    };
    $("in").onclick = () => {
      zoom = Math.min(640, zoom * 1.25);
      draw();
    };
    $("out").onclick = () => {
      zoom = Math.max(40, zoom / 1.25);
      draw();
    };
    function assign() {
      const values = $("text")
        .value.trim()
        .split(/[\s|-]+/u)
        .filter(Boolean);
      if (!notes.length || values.length !== notes.length) {
        status(T("Syllables / notes", "Sillabe / note") + " · " + values.length + " / " + notes.length);
        return false;
      }
      if (values.some((v, i) => v !== lyrics[i])) clearAudio();
      lyrics = values;
      draw();
      return true;
    }
    $("assign").onclick = () => {
      if (assign()) status(T("Lyrics aligned", "Testo allineato"));
    };
    $("text").oninput = clearAudio;

    function populate() {
      board.refreshSources(tracks);
      $("track").replaceChildren(...tracks.map((t, i) => new Option(t.name, String(i))));
      if (!standalone) {
        const i = tracks.findIndex((t) => t.id === (sourceId || selectedTrackId));
        if (i >= 0) $("track").selectedIndex = i;
      }
    }
    const source = () => tracks[$("track").selectedIndex];
    const drafts = new Map();
    let previous = null;
    async function load() {
      const id = ++sequence,
        track = source();
      if (previous && notes.length)
        drafts.set(previous, {
          lyrics: [...lyrics],
          notes: notes.map((n) => ({ ...n })),
          lang: $("lang").value,
          voice,
          revision,
        });
      previous = track;
      resetConsent();
      $("from").value = "";
      $("ref").value = "";
      clearAudio();
      notes = [];
      selected = 0;
      draw();
      if (!track) {
        status(
          T("Import audio or a MIDI melody first", "Importa prima una traccia audio o una melodia MIDI"),
        );
        return;
      }
      try {
        const score = standalone
          ? track
          : track.kind === "audio"
            ? await analyzeTrack(track)
            : await api(
                root +
                  "/vocal-score?" +
                  new URLSearchParams({ track_id: track.id, start_ms: start, end_ms: end }),
              );
        if (id !== sequence || !active()) return;
        if (
          !score.notes.length ||
          score.notes.length > 10000 ||
          score.notes.some((n) => n.duration_ms + n.start_ms > 600000)
        )
          throw Error(
            T("Select 1–10000 notes, up to 10 minutes", "Seleziona 1–10000 note, massimo 10 minuti"),
          );
        const draft = drafts.get(track);
        sourceAudio = score.audio || null;
        detected = score.notes;
        revision = score.revision;
        if (draft && draft.revision === revision) {
          notes = draft.notes;
          lyrics = draft.lyrics;
          $("lang").value = draft.lang;
          engines();
          selectSinger(draft.voice);
        } else {
          notes = score.notes.map((n) => (standalone ? { ...n } : { ...n, sourcePitch: n.pitch }));
          lyrics = notes.map(() => "la");
        }
        $("text").value = lyrics.join(" ");
        draw();
        if (
          track.music_generation?.backend === "mta-arranger-1" &&
          Array.isArray(track.music_generation.lyrics) &&
          track.music_generation.lyrics.length
        ) {
          const prior = track.music_generation.lead_lyrics?.length
            ? track.music_generation.lead_lyrics
            : track.music_generation.lyrics;
          lyrics = notes.map((n, i) => prior[i % prior.length]);
          $("text").value = lyrics.join(" ");
          if (track.music_generation.singer && bandReady && !draft)
            selectSinger(track.music_generation.singer);
          $("lang").value = track.music_generation.language;
          engines();
          draw();
        }
        status(
          sourceAudio
            ? T(
                "Check detected pitches and BPM before arranging. Import MIDI to edit individual choir parts.",
                "Controlla note e BPM prima di arrangiare. Importa il MIDI per modificare le singole voci.",
              )
            : host.querySelector(".vs-arranging")
              ? T("Choose a style and preview the arrangement", "Scegli lo stile e ascolta l’anteprima")
              : standalone
                ? T("Local session", "Sessione locale")
                : T(
                    "Rendering will add audio and an editable MIDI copy",
                    "Il rendering aggiungerà audio e una copia MIDI modificabile",
                  ),
        );
      } catch (error) {
        status(error.message);
      }
    }
    $("track").onchange = load;
    if (standalone) {
      $("file").onclick = () => $("import").click();
      $("import").onchange = async () => {
        const file = $("import").files[0];
        if (!file) return;
        try {
          const parsed = await local("midi", file);
          if (!parsed.length) throw Error(T("No notes", "Nessuna nota"));
          tracks.push(...parsed);
          populate();
          $("track").selectedIndex = tracks.length - parsed.length;
          await load();
        } catch (error) {
          status(error.message);
        } finally {
          $("import").value = "";
        }
      };
      $("add").onclick = () => {
        if (!notes.length || notes.length >= 10000) return;
        const n = notes.at(-1),
          start_ms = n.start_ms + n.duration_ms;
        if (start_ms + 500 > 600000) return;
        notes.push({ pitch: n.pitch, velocity: 96, start_ms, duration_ms: 500 });
        lyrics.push("la");
        selected = notes.length - 1;
        $("text").value = lyrics.join(" ");
        clearAudio();
        draw();
        $("grid").parentElement.scrollLeft = $("grid").scrollWidth;
      };
      $("remove").onclick = () => {
        if (notes.length <= 1) return;
        notes.splice(selected, 1);
        lyrics.splice(selected, 1);
        selected = Math.max(0, selected - 1);
        $("text").value = lyrics.join(" ");
        clearAudio();
        draw();
      };
      $("length").onchange = () => {
        if (!notes.length) return;
        const n = notes[selected];
        const value = Math.min(30000, Math.max(10, Number($("length").value)));
        const shift = value - n.duration_ms;
        if (notes.at(-1).start_ms + notes.at(-1).duration_ms + shift > 600000) {
          choose(selected);
          return;
        }
        n.duration_ms = value;
        for (const after of notes.slice(selected + 1)) after.start_ms += shift;
        clearAudio();
        draw();
      };
    }
    function options() {
      const [type, bank] = $("engine").value.split(":");
      const base = { language: $("lang").value, syllables: lyrics, gain: Number($("gain").value) / 100 };
      if (type === "odd") return { ...base, backend: "oddvoices", voicebank: bank };
      base.expression = {
        vibrato_cents: Number($("vib").value),
        vibrato_delay_ms: Number($("delay").value),
        attack_ms: Number($("attack").value),
      };
      if (type === "neural")
        return { ...base, backend: "diffsinger", neural_bank: bank, pronunciation: "espeak" };
      return {
        ...base,
        backend: "mta-guide",
        pronunciation: $("pron").value,
        guide_voice: voice,
        guide_device: $("device").value,
      };
    }
    async function integrated(settings) {
      if (projectDirty || autosaveBusy)
        throw Error(T("Save changes and reload the score", "Salva le modifiche e riapri la partitura"));
      if (!active()) throw Error(T("Project closed", "Progetto chiuso"));
      const body = {
        operation: "vocal-synthesis",
        track_ids: [source().id],
        start_ms: start,
        end_ms: end,
        settings,
        vocal_pitches: notes.map((n) => n.pitch),
        vocal_revision: revision,
        auto_import: true,
      };
      const accepted = await api(root + "/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!accepted.accepted)
        throw Error(accepted.job?.message || T("Job not accepted", "Lavoro non accettato"));
      job = root + "/jobs/" + accepted.job_id;
      $("stop").hidden = false;
      while (active()) {
        const state = await api(job),
          j = state.job;
        if (j.state === "completed") {
          if (state.imported && active()) {
            await reconcileAiProject(project);
            if (active()) {
              const score = await api(
                root +
                  "/vocal-score?" +
                  new URLSearchParams({ track_id: source().id, start_ms: start, end_ms: end }),
              );
              if (
                score.notes.length === notes.length &&
                score.notes.every(
                  (n, i) =>
                    n.id === notes[i].id &&
                    n.start_ms === notes[i].start_ms &&
                    n.duration_ms === notes[i].duration_ms &&
                    n.pitch === notes[i].sourcePitch,
                )
              )
                revision = score.revision;
            }
          }
          const result = await api(job + "/result");
          return [await api(job + "/vocal.wav"), state.reason + " · " + (result.warnings?.at(-1) || "")];
        }
        if (["failed", "cancelled", "interrupted"].includes(j.state)) throw Error(j.message || j.state);
        status(j.phase + " · " + Number(j.elapsed_seconds || 0).toFixed(1) + " s");
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    }
    $("stop").onclick = async () => {
      try {
        await api(job + "/cancel", { method: "POST" });
      } catch (e) {
        status(e.message);
      }
    };
    $("render").onclick = async () => {
      if (busy || !assign()) return;
      const cfg = options();
      clearAudio();
      busy = true;
      const controls = [...host.querySelectorAll("button:not(#vs-close,#vs-stop),input,select")].filter(
        (n) => !n.disabled,
      );
      controls.forEach((n) => (n.disabled = true));
      status(T("Rendering…", "Sintesi in corso…"));
      try {
        let response, message;
        if (standalone) {
          response = await local("render", JSON.stringify({ settings: cfg, notes }));
          message = "WAV · 48 kHz / 24 bit · " + response.headers.get("X-MTA-Device").toUpperCase();
        } else {
          const result = await integrated(cfg);
          if (!result || !active()) return;
          [response, message] = result;
        }
        const blob = await response.blob();
        if (!active()) return;
        media = URL.createObjectURL(blob);
        vocalBlob = blob;
        $("save").download = "MTA-Vocal.wav";
        $("audio").src = $("save").href = media;
        $("audio").hidden = $("save").hidden = false;
        status(message);
      } catch (error) {
        status(error.message);
      } finally {
        controls.forEach((n) => (n.disabled = false));
        $("stop").hidden = true;
        busy = false;
      }
    };
    $("audio").ontimeupdate = () => {
      if (!media || flashBlob || songResult || $("save").download.startsWith("Preview-")) return;
      let line = host.querySelector(".vs-playhead");
      if (!line) {
        line = document.createElement("div");
        line.className = "vs-playhead";
        $("grid").append(line);
      }
      line.style.left = 57 + zoom * $("audio").currentTime + "px";
    };
    $("render").disabled = $("arrange").disabled = true;
    try {
      cap = standalone
        ? await local("voices")
        : await api("/api/ai/studio/capabilities?operation=vocal-synthesis");
      engines();
      versions();
      await loadPerformance();
      await board.initArtists();
      populate();
      await load();
    } catch (error) {
      status(error.message);
    }
  }
  if (standalone) mount(standalone, null);
  else {
    window.openMtaArranger = (id) => openScore(true, id);
    window.openMtaVocalStudio = () => openScore(false);
    async function openScore(arranger, sourceId) {
      if (!current) return toast(T("Open a project", "Apri un progetto"));
      const id = current.id;
      try {
        if (hasUnsavedProjectChanges()) await flushAutosave(true);
        if (projectDirty || autosaveBusy) throw Error(T("Save the project first", "Salva prima il progetto"));
        if (current?.id !== id) return;
        const dialog = document.createElement("dialog");
        dialog.className = "vs-shell";
        dialog.setAttribute("aria-label", "MTA Vocal Studio");
        document.body.append(dialog);
        dialog.showModal();
        await mount(dialog, id, arranger, sourceId);
      } catch (error) {
        toast(error.message);
      }
    }
  }
})();
