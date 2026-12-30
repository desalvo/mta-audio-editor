/* Local score interchange and song controls. No hosted provider. */
"use strict";
function flashScore(song) {
  const quantize = (ms) => {
    const s = song.sections.findLast((x) => x.start_ms <= ms);
    return Math.round(
      8 *
        (s?.start_quarters == null
          ? (ms * song.bpm) / 60000
          : s.start_quarters + ((ms - s.start_ms) * s.tempo) / 60000),
    );
  };
  const offsets = song.chart.map((_, i) => quantize(song.barStarts?.[i] ?? i * song.bar));
  const timeline = Array(quantize(song.duration ?? song.chart.length * song.bar)).fill(null);
  const lead = song.parts.find((p) => p.id === "lead");
  for (const n of lead.notes) {
    const from = quantize(n.start_ms),
      end = Math.max(from + 1, quantize(n.start_ms + n.duration_ms));
    if (end > timeline.length) throw Error("ABC: note outside score");
    for (let i = from; i < end; i++) {
      if (timeline[i]) throw Error("ABC: increase note spacing / distanzia le note");
      timeline[i] = n;
    }
  }
  const bars = offsets.map((from, i) => timeline.slice(from, offsets[i + 1] ?? timeline.length));
  const pitch = (p) => {
    const token = ["=C", "^C", "=D", "^D", "=E", "=F", "^F", "=G", "^G", "=A", "^A", "=B"][p % 12],
      octave = Math.floor(p / 12) - 5;
    return token + (octave < 0 ? ",".repeat(-octave) : "'".repeat(octave));
  };
  const lines = [
    "X:1",
    "M:" + (song.barMeters?.[0] ?? "4/4"),
    "L:1/32",
    "Q:1/4=" + Math.round(song.sections[0]?.tempo ?? song.bpm),
    'V: Vocal clef=treble name="Vocal Melody"',
    "K:" + song.key,
  ];
  bars.forEach((bar, i) => {
    const ticks = bar.length;
    const section = song.sections.find((s) => quantize(s.start_ms) === offsets[i]);
    if (section) lines.push("% " + section.name, "V: Vocal");
    if (i && song.barMeters?.[i] !== song.barMeters?.[i - 1]) lines.push("M:" + song.barMeters[i]);
    if (i && section?.tempo) lines.push("Q:1/4=" + Math.round(section.tempo));
    let row = '"' + song.chart[i] + '"';
    for (let j = 0, k; j < ticks; j = k) {
      const note = bar[j];
      for (k = j + 1; k < ticks && bar[k] === note; k++);
      row += (note ? pitch(note.pitch) : "z") + (k - j === 1 ? "" : k - j);
      if (note && k === ticks && bars[i + 1]?.[0] === note) row += "-";
    }
    lines.push(row + "|");
  });
  return lines.join("\n");
}
function flashPanel(T) {
  return `<details class="vs-flash" id="vs-flash"><summary>ACE Music V1 Flash · ${T("Neural audio", "Audio neurale")} <span id="vs-fbadge"></span></summary>
  <div class="vs-fsetup">
  <p>${T("Arrange and Preview use MTA’s built-in MIDI engine. Flash creates a separate WAV and may vary the melody.", "Arrangia e Anteprima usano il motore MIDI di MTA. Flash crea un WAV separato e può variare la melodia.")}</p>
  <div class="vs-fbar"><strong id="vs-fstate" role="status"></strong>
  <button id="vs-frefresh">${T("Refresh", "Aggiorna stato")}</button>
  <a href="https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/24af681c6be59f85cca8213a898de2e0b854ea04/LICENSE" target="_blank" rel="noopener noreferrer">${T("Community License and use policy", "Licenza e regole d’uso")}</a></div>
  <div id="vs-fadmin" hidden>
    <div class="vs-fbar" id="vs-fsettings">
      <label>${T("Device", "Dispositivo")} <select id="vs-fbackend"></select></label>
      <span class="vs-help" id="vs-fspace"></span>
    </div>
    <label class="vs-consent" id="vs-fagreement"><input type="checkbox" id="vs-faccept">
    ${T("I accept the license for this private installation, including use by approved accounts. I will review abuse reports.", "Accetto la licenza per questa installazione privata e per l’uso degli account approvati. Esaminerò le segnalazioni.")}</label>
    <div class="vs-fbar">
      <button id="vs-finstall" disabled class="vs-primary">${T("Install Flash", "Installa Flash")}</button>
      <button id="vs-ftoggle" hidden></button>
      <button id="vs-fremove" hidden>${T("Remove runtime and weights", "Rimuovi runtime e pesi")}</button>
      <button id="vs-fabort" hidden>${T("Cancel installation", "Annulla installazione")}</button>
      <progress id="vs-fprogress" hidden aria-label="Flash"></progress>
    </div>
    <div id="vs-finbox"></div>
  </div>
  <span id="vs-fnotice" role="alert"></span>
  <details id="vs-freporting" hidden><summary>${T("Report an output to the administrator", "Segnala un risultato all’amministratore")}</summary>
    <label>${T("Describe the issue without personal data. This replaces your open report.", "Descrivi il problema senza dati personali. Sostituisce la tua segnalazione aperta.")}<textarea id="vs-freport" rows="2" maxlength="1000"></textarea></label>
    <button id="vs-fsend">${T("Send report", "Invia segnalazione")}</button>
  </details>
  </div>
  <div class="vs-feditor">
  <div class="vs-flash-grid">
  <label>${T("Source", "Origine")}<select id="vs-fmode"><option value="score">${T("Arrangement + chords", "Arrangiamento e accordi")}</option><option value="melody">${T("Melody, new chords", "Melodia, nuovi accordi")}</option><option value="prompt">${T("Description only", "Solo descrizione")}</option></select></label>
  <label>${T("Vocals", "Canto")}<select id="vs-fvoice"><option value="instrumental">${T("Instrumental", "Strumentale")}</option><option value="female">${T("Female", "Femminile")}</option><option value="male">${T("Male", "Maschile")}</option></select></label>
  <label>${T("Seconds · prompt", "Secondi · descrizione")}<input type="number" id="vs-ftime" min="24" max="600" value="180"></label>
  <label>Seed<input id="vs-fseed" type="number" min="0" max="2147483647" value="42"></label>
  <label class="wide">${T("Prompt preset", "Preset del prompt")}<select id="vs-fpreset">
    <option value="arranger">MTA Arranger · Auto</option>
    <option value="studio">Studio</option><option value="live">Live</option>
    <option value="intimate">${T("Intimate", "Intimo")}</option>
    <option value="cinematic">${T("Cinematic", "Cinematografico")}</option>
    <option value="free">${T("Free text", "Testo libero")}</option>
  </select></label>
  <div class="wide vs-fbar"><button id="vs-freset">${T("Reset from Arranger", "Ripristina da Arranger")}</button><output id="vs-fpcount" for="vs-fprompt"></output></div>
  <div class="vs-fhint" id="vs-fphint" role="status"></div>
  <label class="wide">${T("Arrangement prompt", "Prompt di arrangiamento")}<textarea id="vs-fprompt" rows="5" maxlength="1200" aria-describedby="vs-fphint"></textarea></label>
  <label class="wide">${T("Full lyrics with [Verse] and [Chorus]", "Testo libero con [Verse] e [Chorus]")}<textarea id="vs-flyrics" rows="5" maxlength="4096"></textarea></label></div></div>
  <div id="vs-fcompose" hidden>
  <div class="vs-tabs">
  <label class="vs-consent"><input type="checkbox" id="vs-fconsent">${T("I accept the license and use policy for my non-commercial use", "Accetto licenza e regole d’uso per uso non commerciale")}</label>
  <button id="vs-fdraft" disabled>Flash · 24 s</button><button id="vs-fgo" disabled>${T("Generate song", "Genera brano")}</button>
  <button id="vs-fcancel" hidden>${T("Cancel", "Annulla")}</button>
  </div></div></details>`;
}
// Production vocabulary only. Never copy a reference name, vocal identity or guide notes into the caption.
const flashStyles = {
  funky: "A tight syncopated bass line, muted rhythm guitar and clipped electric piano.",
  house: "Four-on-the-floor kick, offbeat hats, pulsing synth bass and piano stabs.",
  blues: "A relaxed shuffle with walking bass and call-and-response guitar fills.",
  motown: "A driving tambourine backbeat, melodic electric bass and punchy horns.",
  soul: "A deep pocket with warm organ swells and answering brass.",
  dance: "A steady kick and bright synth layers that build into a wide refrain.",
  lounge: "Soft brushed drums, mellow electric piano and spacious bass.",
  jazz: "A swinging ride cymbal, walking upright bass and open piano voicings.",
  "bossa-nova": "Quiet nylon guitar syncopation over a gentle bass pulse and brushes.",
  samba: "Rolling hand percussion, syncopated guitar and buoyant bass.",
  reggae: "A laid-back one-drop rhythm with deep bass and short offbeat chords.",
  ska: "Brisk upstroke guitar, walking bass and sharp brass replies.",
  disco: "A four-beat kick under octave bass, crisp guitar and sweeping strings.",
  pop: "Clear melodic hooks, a tight backbeat and a fuller chorus.",
  rock: "Live kit, electric bass and layered rhythm guitars with open choruses.",
  "hard-rock": "Heavy guitar riffs, a firm snare and driving bass in unison.",
  indie: "Chiming guitar arpeggios, melodic bass and a dry live drum sound.",
  unplugged: "Natural acoustic strings, subtle percussion and room for the melody.",
  country: "Acoustic strumming, alternating bass and clean twangy guitar fills.",
  bluegrass: "Fast acoustic picking, upright bass, rolling banjo and fiddle replies.",
  orchestral: "Evolving string sections, woodwind responses and a broad brass crescendo.",
  synthwave: "Analog arpeggios, wide pads, gated snare and a round synth bass.",
  lofi: "A loose dusty beat, mellow keys and softly textured background layers.",
  "neo-soul": "Behind-the-beat drums, extended keyboard chords and elastic bass.",
  gospel: "Expressive piano, warm organ swells and a rising rhythmic build.",
  "latin-jazz": "Interlocking clave and congas with syncopated piano and brass.",
  fusion: "Agile electric bass, intricate drum accents and colorful keyboard voicings.",
  "hip-hop": "A head-nodding breakbeat, deep bass and sparse keyboard figures.",
  trap: "Sliding sub bass, rapid hi-hat variations and spacious half-time drums.",
  techno: "A relentless kick with evolving sequenced pulses and metallic percussion.",
  "drum-and-bass": "Fast chopped breaks against sustained sub bass and airy pads.",
  afrobeat: "Interlocking guitars and percussion around a repeating bass groove and brass hits.",
  "progressive-rock": "Shifting rhythmic accents, melodic bass, organ and evolving guitar passages.",
  ballad: "A gentle piano opening that gradually unfolds into a warm string arrangement.",
  "60s": "Bright clean guitars, melodic bass and compact vintage drum fills.",
  "70s": "A live rhythm section, warm electric keys and rounded tape-like transients.",
  "80s": "Layered analog synthesizers, punchy bass and a gated snare.",
  "90s": "A dry drum loop, warm keyboards and clean rhythmic guitar accents.",
  "power-ballad": "A quiet piano opening building to sustained guitars and powerful drums.",
  "pop-rnb": "Smooth electric keys, syncopated bass and crisp programmed drums.",
  "funk-pop": "A tight bass hook with percussive keys and offbeat guitar.",
  "soul-funk": "A deep bass pocket, clipped rhythm guitar and bright horn punches.",
  "symphonic-rock": "Orchestral strings and organ over a dynamic electric rhythm section.",
  "space-rock": "Slowly evolving pads, spacious guitar echoes and a hypnotic pulse.",
  "new-wave": "Taut bass, angular clean guitars and bright synthesizer replies.",
  "quiet-storm": "Soft electric piano, rounded bass and restrained saxophone fills.",
  "adult-contemporary": "Warm piano, polished rhythm guitars and understated orchestral layers.",
  "arena-rock": "Wide electric guitars, a strong backbeat and a soaring refrain.",
  "2000s": "Punchy programmed beats with clipped guitar figures and bright synth hooks.",
  "2010s": "A clean electronic pulse, layered keys and a wide dynamic lift.",
  "2020s": "Tight low end, close percussion and contrasting sparse and dense textures.",
  "latin-pop": "Acoustic guitar, syncopated percussion and bright brass responses.",
  reggaeton: "A steady dembow pattern, deep sub bass and short melodic synth figures.",
  "italian-pop": "Lyrical piano lines and expressive strings over a measured pop groove.",
  "modern-pop": "Precise electronic drums, clear piano hooks and broad synth layers.",
  "urban-rnb": "A relaxed syncopated beat, sub bass and airy electric keys.",
};

function flashPrompt({ style, bpm, key, form, choir, voice, mode, preset, artist, influence, instruments, blocks }) {
  const name = (id) => id.replaceAll("-", " ").replace("rnb", "R&B");
  const character = {
    ambient: "wide pads and sustained chords", organ: "organ and symphonic accents",
    drive: "forceful electric guitars", sync: "clipped keys and offbeat guitar",
    guitar: "bright guitars with offbeat accents", acoustic: "gentle acoustic guitars",
    piano: "piano with string accents", lush: "electric piano and layered strings",
    electro: "lead synthesizer and pads", brass: "syncopated brass and electric piano",
    strings: "long, layered string voicings",
  };
  const treatment = {
    studio: "Use a polished studio mix with clear separation and controlled dynamics.",
    live: "Give the band a live feel with natural room sound, breathing dynamics and energetic fills.",
    intimate: "Keep it intimate with close microphones, soft attacks and plenty of space.",
    cinematic: "Build a cinematic arc with wide textures, gradual transitions and a dramatic climax.",
  };
  const vocal = voice !== "instrumental";
  const lines = [
    [name(style), bpm && bpm + " BPM", key !== "auto" && key, vocal ? voice + " lead vocals" : "instrumental",
      vocal && choir !== "none" && (!blocks || blocks.some(b => b.choir && b.lead)) && choir + " backing vocals"]
      .filter(Boolean).join(", ") + ".",
    flashStyles[style], treatment[preset],
  ];
  if (artist) {
    const sound = artist.era + "s " + name(artist.style);
    lines.push(influence === "palette"
      ? "Keep the " + name(style) + " groove. Add " + sound + " colors with " + character[artist.character] + "."
      : "Blend in a " + sound + " groove with " + character[artist.character] + ".");
  }
  if (instruments.length) lines.push("Feature " + instruments.join(", ") + ".");
  if (blocks) {
    lines.push("Form: " + blocks.map(b => b.kind === "pre" ? "pre-chorus" : b.kind).join(" → ") + ".");
    const solos = [...new Set(blocks.filter(b => b.solo).map(b => MtaSolos.instruments[b.solo.program][0]))];
    if (solos.length) lines.push("Solos: " + solos.join(", ") + ".");
    blocks.forEach((b, i) => {
      const row = [i + 1 + ". " + b.kind, b.meter, b.tempo && b.tempo + " BPM", b.style && name(b.style),
        "energy " + b.energy + "%", mode !== "melody" && b.chords, b.direction,
        vocal && !b.lead && "instrumental", vocal && b.lead && b.duet !== "off" && "duet " + b.duet,
        vocal && b.lead && b.choir && choir !== "none" && choir + " choir"];
      lines.push(row.filter(Boolean).join(", "));
    });
  } else if (form === "develop") {
    lines.push("Develop a full song with an intro, verses, rising pre-choruses, choruses, a bridge and an outro.");
  } else if (mode !== "prompt") lines.push("Keep the original guide form.");
  // Keep the entire sequence and solo list ahead of optional section details. Never trim a user's edits.
  let caption = "", shortened = false;
  for (const line of lines.filter(Boolean)) {
    const next = caption ? caption + "\n" + line : line;
    if (next.length <= 1200) caption = next;
    else shortened = true;
  }
  return { caption, shortened };
}

function editFlashPrompt($, T, board, clearAudio) {
  const field = $("fprompt"), preset = $("fpreset"), drafts = new Map();
  let selected, suggestion;
  function refresh() {
    const free = preset.value === "free";
    selected = free ? "free" : [preset.value, $("style").value, $("artist").value].join("/");
    suggestion = free ? { caption: "" } : flashPrompt({
      ...board.promptData(), style: $("style").value, bpm: $("bpm").value, key: $("key").value,
      form: $("form").value, choir: $("choir").value, voice: $("fvoice").value,
      mode: $("fmode").value, preset: preset.value, influence: $("refmode").value,
    });
    const text = drafts.get(selected) ?? suggestion.caption;
    if (field.value !== text) field.value = text;
    $("freset").hidden = free;
    $("flyrics").disabled = $("fvoice").value === "instrumental";
    $("fphint").textContent = free
      ? T("Free text. No style is added at generation.", "Testo libero. Non verrà aggiunto alcuno stile.")
      : drafts.has(selected)
      ? T("Edited for this style and artist. Reset to use current settings.", "Modificato per questo stile e artista. Ripristina per usare i parametri attuali.")
      : suggestion.shortened
      ? T("Long form. Some section details were omitted.", "Struttura lunga. Alcuni dettagli delle sezioni sono stati omessi.")
      : T("From Arranger. Edit directly or choose Free text.", "Da Arranger. Modifica il prompt o scegli Testo libero.");
    $("fpcount").textContent = field.value.length + " / 1200";
  }
  field.oninput = () => {
    if (field.value === suggestion.caption) drafts.delete(selected);
    else drafts.set(selected, field.value);
    clearAudio();
  };
  $("freset").onclick = () => {
    if (drafts.has(selected) && !confirm(T("Replace your edits with the current preset?", "Sostituire le tue modifiche con il preset attuale?"))) return;
    drafts.delete(selected);
    clearAudio();
  };
  $("brief").onclick = () => {
    if (preset.value === "free") preset.value = "arranger";
    refresh();
    $("flash").open = true;
    field.focus();
  };
  preset.onchange = $("fvoice").onchange = $("bpm").oninput = clearAudio;
  $("flyrics").oninput = $("fseed").oninput = $("ftime").oninput = clearAudio;
  refresh();
  return refresh;
}

if (typeof module !== "undefined") module.exports = { flashScore, flashPrompt, flashStyles };

function setupFlash($, T, url, headers, active, busy) {
  let timer, state, serial = 0, pending = false;
  const gib = (n) => (n / 1073741824).toFixed(1) + " GiB";
  const labels = {
    starting: T("Preparing installation", "Preparazione"),
    python: T("Setting up isolated Python", "Installazione di Python isolato"),
    packages: T("Installing dependencies", "Installazione delle dipendenze"),
    engine: T("Installing Flash", "Installazione di Flash"),
    probe: T("Testing runtime and device", "Prova del runtime e del dispositivo"),
    weights: T("Downloading weights", "Download dei pesi"),
    verify: T("Verifying installation", "Verifica dell’installazione"),
    space: T("Insufficient free space", "Spazio insufficiente"),
    busy: T("Another operation is running", "È in corso un’altra operazione"),
    interrupted: T("Installation interrupted. Retry.", "Installazione interrotta. Riprova."),
    cancelled: T("Installation cancelled", "Installazione annullata"),
    integrity: T("File verification failed. Reinstall.", "Verifica non riuscita. Reinstalla."),
    policy: T("Private mode and approved account required", "Servono uso privato e account approvato"),
    dependencies: T("Runtime check failed. Check connectivity and device support.", "Controlla la rete e la compatibilità del dispositivo."),
    failed: T("Installation failed. Check disk and network, then retry.", "Installazione fallita. Controlla disco e rete e riprova."),
  };
  const error = (e) => {
    $("fnotice").textContent = labels[e.message] || T("Operation unavailable. Refresh and retry.", "Operazione non disponibile. Aggiorna lo stato e riprova.");
  };
  async function call(suffix = "", method = "GET", data) {
    const response = await fetch(url + suffix, {
      method, headers: { ...headers, "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined, redirect: "error", cache: "no-store",
    });
    if (!response.ok) throw Error((await response.json().catch(() => ({}))).detail || "policy");
    return response.json();
  }
  function space() {
    const needed = state?.plans?.[$("fbackend").value];
    $("fspace").textContent = needed
      ? T("Allow ", "Prevedi ") + gib(needed) + T(" · free ", " · liberi ") + gib(state.free)
      : T("No supported runtime for this platform", "Runtime non disponibile su questa piattaforma");
    $("finstall").disabled = pending || !needed || !$("faccept").checked || !!state?.job?.phase ||
      !state?.allowed || state.free < needed;
  }
  function inbox(reports) {
    $("finbox").replaceChildren();
    for (const report of reports || []) {
      const row = document.createElement("p"), done = document.createElement("button");
      row.textContent = T("Report", "Segnalazione") + " #" + report.user + " · " +
        new Date(report.at * 1000).toLocaleString() + " · " + report.message + " ";
      done.textContent = T("Resolve", "Risolvi");
      done.onclick = async () => {
        if (!confirm(T("Close and delete this report?", "Chiudere ed eliminare la segnalazione?"))) return;
        try {
          await call("/reports/" + report.user, "DELETE");
          await refresh();
        } catch (e) { error(e); }
      };
      row.append(done);
      $("finbox").append(row);
    }
  }
  async function refresh() {
    const seq = ++serial;
    clearTimeout(timer);
    if (!active() || busy() || !$("flash").open) return;
    try {
      const info = await call();
      if (seq !== serial || !active() || busy()) return;
      state = info;
      const job = state.job || {}, running = !!job.phase;
      const ready = state.configured && !running;
      $("fcompose").hidden = !ready;
      $("fdraft").disabled = $("fgo").disabled = !ready;
      $("fadmin").hidden = !state.admin;
      $("freporting").hidden = !state.shared;
      $("fbadge").textContent = ready ? " · " + state.backend.toUpperCase() : "";
      $("fstate").textContent = running
        ? (labels[job.phase] || labels.starting) +
          (job.phase === "weights" ? " · " + gib(job.downloaded) + " / " + gib(job.total) : "")
        : ready ? "Flash 0.4.3 · " + state.backend.toUpperCase()
        : !state.allowed ? T("Unavailable in this profile", "Non disponibile in questo profilo")
        : !state.admin ? T("Ask your administrator to enable Flash", "Chiedi all’amministratore di abilitare Flash")
        : state.installed ? (state.enabled ? labels.integrity : T("Disabled", "Disattivato"))
        : T("Not installed", "Da installare");
      $("fnotice").textContent = job.error ? labels[job.error] || labels.failed : "";
      if (!state.admin) return;
      const previous = $("fbackend").value;
      $("fbackend").replaceChildren();
      for (const key of Object.keys(state.plans)) {
        const name = { cpu: "CPU", rocm: "AMD ROCm · Linux", mlx: "Apple Silicon · MLX" }[key];
        $("fbackend").append(new Option(name, key));
      }
      const selected = previous || job.backend || state.backend;
      if (selected in state.plans) $("fbackend").value = selected;
      $("fsettings").hidden = running || !state.allowed;
      $("fagreement").hidden = $("finstall").hidden = running || !state.allowed || !Object.keys(state.plans).length;
      $("finstall").textContent = state.installed ? T("Reinstall Flash", "Reinstalla Flash") : T("Install Flash", "Installa Flash");
      $("ftoggle").hidden = running || !state.installed || (!state.enabled && !state.allowed);
      $("ftoggle").textContent = state.enabled ? T("Disable", "Disattiva") : T("Enable", "Riattiva");
      $("fremove").hidden = running || !state.installed;
      $("fabort").hidden = $("fprogress").hidden = !running;
      if (job.phase === "weights") {
        $("fprogress").max = job.total;
        $("fprogress").value = job.downloaded;
      } else $("fprogress").removeAttribute("value");
      space();
      inbox(state.reports);
      if (running) timer = setTimeout(refresh, 1800);
    } catch (e) {
      if (seq !== serial || !active()) return;
      $("fadmin").hidden = $("fcompose").hidden = $("freporting").hidden = true;
      $("fstate").textContent = T("Flash unavailable", "Flash non disponibile");
      error(e);
    }
  }
  async function change(action) {
    if (pending || busy()) return;
    const body = { action };
    if (action === "install") {
      if (!$("faccept").checked) return;
      body.backend = $("fbackend").value;
      body.accepted = true;
    }
    if (action === "remove" && !confirm(T("Remove Flash and its managed weights? Your projects are preserved.", "Rimuovere Flash e i pesi gestiti? I progetti verranno conservati."))) return;
    pending = true;
    ++serial;
    clearTimeout(timer);
    try {
      await call("/manage", "POST", body);
      $("faccept").checked = false;
      await refresh();
    } catch (e) { error(e); }
    finally { pending = false; if (active()) space(); }
  }
  $("fbackend").onchange = $("faccept").onchange = space;
  $("finstall").onclick = () => change("install");
  $("ftoggle").onclick = () => change(state.enabled ? "disable" : "enable");
  $("fremove").onclick = () => change("remove");
  $("fabort").onclick = () => change("cancel");
  $("frefresh").onclick = refresh;
  $("fsend").onclick = async () => {
    if (!$("freport").value.trim()) return;
    try {
      await call("/reports", "POST", { message: $("freport").value.trim() });
      $("freport").value = "";
      $("fnotice").textContent = T("Report sent", "Segnalazione inviata");
    } catch (e) { error(e); }
  };
  $("flash").ontoggle = refresh;
  return refresh;
}
