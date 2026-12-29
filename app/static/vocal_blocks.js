/* Arrangement editing is shared by the standalone and project score views. */
"use strict";
function blockPanel(T) {
  const field = (id, en, it) => `<label>${T(en, it)}<select id="vs-${id}"></select></label>`;
  return `<section class="vs-blocks" id="vs-blocks" hidden>
    <div class="vs-tools"><strong>${T("Arrange from guide", "Arrangia da guida")}</strong>
    <button id="vs-template">${T("Build song form", "Crea struttura brano")}</button>
    <button id="vs-left" aria-label="${T("Move earlier", "Sposta prima")}">←</button>
    <button id="vs-right" aria-label="${T("Move later", "Sposta dopo")}">→</button>
    <button id="vs-new">＋ ${T("Section", "Sezione")}</button>
    <button id="vs-addsolo">＋ ${T("Solo", "Assolo")}</button><button id="vs-copy">${T("Duplicate", "Duplica")}</button><button id="vs-drop">${T("Delete", "Elimina")}</button>
    <button id="vs-listen">▶ ${T("Section", "Sezione")} · 24 s</button>
    </div>
    <div id="vs-lane" class="vs-sequence" role="group" aria-label="${T("Song structure", "Struttura del brano")}"></div>
    <div class="vs-tools">
      ${field("kind", "Section", "Sezione")}
      <label><span id="vs-measure"></span><input id="vs-units" type="number" min="1" max="16" value="1"></label>
      <label>${T("Local BPM", "BPM locali")}<input type="number" id="vs-tempo" min="40" max="240" placeholder="Auto"></label>
      ${field("meter", "Meter", "Metro")}
      ${field("groove", "Local style", "Stile locale")}
      <label>${T("Intensity", "Intensità")} %<input id="vs-energy" type="number" min="30" max="100"></label>
      <label><input id="vs-lead" type="checkbox">${T("Lead", "Solista")}</label>
      ${field("duet", "Second voice", "Seconda voce")}
      <label><input id="vs-fill" type="checkbox">${T("Instrumental fill", "Fraseggio strumentale")}</label>
      <label><input id="vs-backing" type="checkbox">${T("Choir", "Coro")}</label>
    </div>
    <div class="vs-tools">
      <label class="vs-chordfield">${T("Section chords · one per bar", "Accordi sezione · uno per battuta")}<input type="text" id="vs-changes" maxlength="4800" autocomplete="off" spellcheck="false" placeholder="${T("AI or e.g. Dm7 G7 Cmaj7", "AI o ad es. Dm7 G7 Cmaj7")}"></label>
      <button id="vs-detectchords">${T("Edit suggestion", "Modifica proposta")}</button>
      <button id="vs-autochords">${T("AI chords", "Accordi AI")}</button>
      <span class="vs-help" id="vs-chordinfo" aria-live="polite"></span>
    </div>
    <div class="vs-tools">
      <label class="vs-chordfield">${T("Local syllables · optional", "Sillabe locali · facoltative")}<input id="vs-words" type="text" maxlength="2048" placeholder="la + la"></label>
      <label class="vs-chordfield">${T("Direction", "Indicazioni")}<input id="vs-direction" type="text" maxlength="240" placeholder="${T("build, syncopated, open", "crescendo, sincopato, aperta")}"></label>
      <button id="vs-regenerate"></button>
      <span class="vs-help" id="vs-cues" aria-live="polite"></span>
    </div>
    <div class="vs-tools vs-solo" id="vs-solo" hidden>
      ${field("instrument", "Solo instrument", "Strumento solista")}${field("idea", "Phrasing", "Fraseggio")}
      <label>${T("Variation", "Variante")}<input id="vs-variation" type="number" min="1" max="32"></label>
      <button id="vs-another">${T("New take", "Nuova frase")}</button>
    </div>
    <div class="vs-tools vs-take">
      ${field("sectiontrack", "Section melody", "Melodia sezione")}
      <button id="vs-capture">${T("Use line", "Usa linea")}</button>
      <button id="vs-openline">${T("Audio / MIDI file", "File audio / MIDI")}</button>
      <input id="vs-takefile" type="file" accept="audio/*,.mid,.midi" hidden>
      <button id="vs-resetline">${T("Remove line", "Rimuovi linea")}</button>
      <span class="vs-help" id="vs-lineinfo"></span>
    </div>
    <div class="vs-tools">
      ${field("bass", "Bass", "Basso")}${field("keys", "Chords", "Accordi")}${field("accent", "Accents", "Accenti")}
      ${field("partner", "Duet singer", "Voce duetto")}
      <button id="vs-singpair" disabled>▶ ${T("Sing duet", "Genera duetto")}</button>
    </div>
    <div class="vs-tools">
      <button id="vs-hold">${T("Store A", "Memorizza A")}</button><button id="vs-swap" disabled>⇄ ${T("Swap A/B", "Scambia A/B")}</button>
      <button id="vs-export">${T("Save preset", "Salva preset")}</button>
      <button id="vs-loadpreset">${T("Load preset", "Apri preset")}</button><input id="vs-preset" hidden type="file" accept=".json">
      <button id="vs-brief">${T("Copy form to Flash brief", "Copia struttura nella descrizione Flash")}</button>
      <span class="vs-help" id="vs-hint" aria-live="polite"></span>
    </div>
  </section>`;
}
function editBlocks({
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
}) {
  const titles = {
    intro: "Intro",
    verse: T("Verse", "Strofa"),
    pre: T("Pre-chorus", "Pre-ritornello"),
    chorus: T("Chorus", "Ritornello"),
    bridge: T("Bridge", "Ponte"),
    break: "Break",
    instrumental: T("Instrumental", "Strumentale"),
    solo: T("Solo", "Assolo"),
    outro: T("Outro", "Coda"),
  };
  const roles = ["bass", "keys", "accent"],
    seats = Array.from({ length: 8 }, (_, i) => "seat" + i);
  const make = (kind) => ({
    kind,
    ...(kind === "solo" ? { solo: { program: 66, mode: "auto", variation: 1 } } : {}),
    meter: "4/4",
    direction: "",
    words: "",
    revision: 0,
    chords: "",
    guide: [],
    units: kind === "solo" ? 4 : ["intro", "outro"].includes(kind) ? 2 : 1,
    energy: kind === "chorus" ? 100 : kind === "verse" ? 76 : 60,
    style: "",
    lead: ["pre", "verse", "chorus"].includes(kind),
    duet: "off",
    choir: kind === "chorus",
  });
  let blocks = [{ ...make("verse"), choir: true }],
    cursor = 0,
    held;
  const entries = (id, map) => Object.entries(map).forEach(([v, label]) => $(id).add(new Option(label, v)));
  const hint = (text) => ($("hint").textContent = text);
  entries("kind", titles);
  const labelFor = (p) => T(...MtaSolos.instruments[p].slice(0, 2));
  for (const id of Object.keys(MtaSolos.instruments)) $("instrument").add(new Option(labelFor(id), id));
  entries("idea", {
    auto: T("Automatic AI", "AI automatica"),
    motif: T("Develop song melody", "Sviluppa melodia"),
    pattern: T("Rhythmic pattern", "Pattern ritmico"),
    improv: T("Improvise on chords", "Improvvisa sugli accordi"),
    guide: T("Dedicated guide", "Guida dedicata"),
  });
  function refreshSources(tracks) {
    $("sectiontrack").replaceChildren(
      new Option(T("Current notes", "Note attuali"), "score"),
      ...tracks.map((t, i) => new Option(t.name, String(i))),
    );
  }
  function chordInfo(b, expand = false) {
    try {
      const names = MtaSolos.parseChords(b.chords || "");
      const unit = b.lead && !b.guide?.length ? guideBars(b.meter) : 1;
      if (expand && names.length > unit * b.units && names.length <= unit * 16)
        b.units = Math.ceil(names.length / unit);
      if (names.length > unit * b.units)
        throw Error(T("Increase section length", "Aumenta la durata della sezione"));
      $("chordinfo").textContent = names.length
        ? names.length + T(" bars · loop", " batt. · ripeti")
        : T("AI · melody and section", "AI · melodia e sezione");
      $("changes").removeAttribute("aria-invalid");
    } catch (error) {
      $("chordinfo").textContent = error.message;
      $("changes").setAttribute("aria-invalid", "true");
    }
  }
  $("changes").oninput = () => {
    const b = blocks[cursor];
    b.chords = $("changes").value;
    clearAudio();
    chordInfo(b);
    refreshTile(b, cursor);
  };
  $("changes").onchange = () => {
    const b = blocks[cursor];
    chordInfo(b, true);
    $("units").value = b.units;
    refreshTile(b, cursor);
  };
  $("autochords").onclick = () => {
    blocks[cursor].chords = "";
    changed();
  };
  async function sectionAction(action) {
    const b = blocks[cursor];
    const controls = [
      ...$("blocks").closest(".vs").querySelectorAll("button:not(#vs-close),input,select"),
    ].filter((n) => !n.disabled);
    controls.forEach((n) => (n.disabled = true));
    let error;
    try {
      await action(b);
    } catch (e) {
      error = e.message;
    } finally {
      controls.forEach((n) => (n.disabled = false));
      changed();
      if (error) hint(error);
    }
  }
  $("detectchords").onclick = async () => {
    let proposed;
    await sectionAction(async () => {
      proposed = (await autoChords(cursor)).join(" ");
    });
    if (proposed) {
      $("changes").value = proposed;
      $("changes").select();
      $("chordinfo").textContent = T("AI draft · edit to apply", "Proposta AI · modifica per applicare");
    }
  };
  $("changes").onblur = () => {
    $("changes").value = blocks[cursor].chords || "";
    chordInfo(blocks[cursor]);
  };
  $("fill").onchange = () => {
    const b = blocks[cursor];
    if ($("fill").checked) b.solo = { program: 66, mode: "auto", variation: 1 };
    else delete b.solo;
    changed();
  };
  function take(file) {
    return sectionAction(async (b) => {
      const line = await readSection(file, $("sectiontrack").value);
      if (!line.length || line.length > 1024) throw Error(T("Select 1–1024 notes", "Seleziona 1–1024 note"));
      const time = line[0].start_ms;
      const guide = line.map((n) => [
        n.pitch,
        Math.round(n.start_ms - time),
        Math.max(1, Math.round(n.start_ms - time + n.duration_ms) - Math.round(n.start_ms - time)),
        n.velocity ?? 96,
      ]);
      const next = { ...b, guide, lead: b.kind !== "solo" };
      if (b.kind === "solo") next.solo = { ...b.solo, mode: "guide" };
      const length = MtaSolos.validate(next);
      if (blocks.reduce((sum, o) => sum + (o === b ? guide.length : o.guide?.length || 0), 0) > 4096)
        throw Error("Max 4096 notes");
      next.units = Math.min(
        16,
        Math.max(
          1,
          Math.ceil((length * Number($("bpm").value)) / (60000 * MtaSolos.meterInfo(b.meter).quarters)),
        ),
      );
      chordInfo(next, true);
      Object.assign(b, next);
    });
  }
  $("capture").onclick = () => take();
  $("openline").onclick = () => $("takefile").click();
  $("takefile").onchange = () => {
    const f = $("takefile").files[0];
    $("takefile").value = "";
    if (f) take(f);
  };
  $("resetline").onclick = () => {
    const b = blocks[cursor];
    b.guide = [];
    if (b.solo?.mode === "guide") b.solo.mode = "auto";
    if (b.kind !== "solo") b.lead = make(b.kind).lead;
    if (!b.lead) {
      b.duet = "off";
      b.choir = false;
    }
    changed();
  };
  for (const [id, k] of [
    ["instrument", "program"],
    ["idea", "mode"],
    ["variation", "variation"],
  ]) {
    $(id).onchange = () => {
      const v = $(id).value;
      blocks[cursor].solo[k] =
        id === "idea" ? v : id === "variation" ? Math.max(1, Math.min(32, Math.round(+v) || 1)) : +v;
      changed();
    };
  }
  for (const name of Object.keys(MtaSolos.meters)) $("meter").add(new Option(name, name));
  const terms = {
    rise: "crescendo",
    fade: "diminuendo",
    light: T("sparse", "leggero"),
    offbeat: T("syncopated", "sincopato"),
    arp: "arpeggio",
    stop: "stop",
    open: T("open", "aperta"),
    close: T("resolve", "chiusa"),
  };
  function showCues(b) {
    const labels = MtaSolos.cues(b.direction).map((k) => terms[k]);
    $("cues").textContent = labels.length
      ? labels.join(" · ")
      : (b.direction?.trim() ? T("No keyword matched. ", "Nessuna parola riconosciuta. ") : "") +
        Object.values(terms).join(", ");
  }
  for (const id of ["words", "direction"])
    $(id).oninput = () => {
      const b = blocks[cursor];
      b[id] = $(id).value;
      clearAudio();
      showCues(b);
    };
  $("regenerate").onclick = () => {
    const b = blocks[cursor];
    b.revision = ((b.revision || 0) + 1) % 1000;
    changed();
    return arrange(true, cursor);
  };
  $("another").onclick = () => {
    const s = blocks[cursor].solo;
    s.variation = 1 + (s.variation % 32);
    changed();
  };
  $("addsolo").onclick = () => {
    blocks.splice(++cursor, 0, make("solo"));
    changed();
  };

  entries("duet", { off: "—", harmony: T("Harmony", "Armonia"), answer: T("Answer", "Risposta") });
  $("groove").add(new Option(T("Follow style", "Segui stile"), ""));
  for (const opt of $("style").options) $("groove").add(opt.cloneNode(true));
  for (const role of roles) $(role).add(new Option(T("Automatic", "Automatico"), ""));
  $("partner").add(new Option("Leo", "leo"));
  function catalog(info, options) {
    $("partner").replaceChildren(...options());
    $("partner").value = "leo";
    $("singpair").disabled = false;
    for (const role of roles) {
      const names = Object.values(info.gm).flat();
      names.forEach((name, program) => $(role).add(new Option(name, String(program))));
    }
  }
  function refreshTile(row, i) {
    const tile = $("lane").children[i] || document.createElement("button"),
      title = document.createElement("strong"),
      sub = document.createElement("span");
    tile.className = "vs-tile";
    tile.dataset.kind = row.kind;
    tile.setAttribute("aria-pressed", String(i === cursor));
    title.textContent = i + 1 + " · " + titles[row.kind];
    const cast = row.solo
      ? (row.lead ? T("Lead + ", "Solista + ") : "") + labelFor(row.solo.program)
      : row.lead
        ? [
            row.duet !== "off" ? T("Duet", "Duetto") : T("Lead", "Solista"),
            row.choir && $("choir").value !== "none" ? $("choir").value : "",
          ]
            .filter(Boolean)
            .join(" + ")
        : T("Band", "Strumenti");
    sub.textContent =
      (row.lead && !row.guide?.length ? "×" + row.units : row.units + T(" bars", " batt.")) +
      " · " +
      (row.meter || "4/4") +
      " · " +
      cast;
    const style = document.createElement("small");
    style.textContent = (row.style || $("style").value) + " · " + row.energy + "%";
    tile.replaceChildren(title, sub, style);
    if (row.chords?.trim() || row.guide?.length) {
      const detail = document.createElement("small");
      detail.textContent = (row.guide?.length ? "♫ " : "") + (row.chords || T("Auto", "Auto"));
      detail.title = detail.textContent;
      tile.append(detail);
    }
    tile.onclick = () => {
      cursor = i;
      draw();
      $("lane").children[i].focus({ preventScroll: true });
    };
    return tile;
  }
  function draw(scroll = false) {
    $("blocks").hidden = $("form").value !== "blocks";
    if ($("blocks").hidden) return;
    const b = blocks[cursor];
    const tiles = blocks.map(refreshTile);
    const pos = $("lane").scrollLeft;
    if ($("lane").children.length !== tiles.length) $("lane").replaceChildren(...tiles);
    $("lane").scrollLeft = pos;
    if (scroll) tiles[cursor].scrollIntoView({ block: "nearest", inline: "nearest" });
    $("left").disabled = cursor === 0;
    $("right").disabled = cursor === blocks.length - 1;
    $("drop").disabled = blocks.length === 1;
    $("addsolo").disabled = $("new").disabled = $("copy").disabled = blocks.length >= 24;
    for (const k of ["kind", "energy", "units", "duet"]) $(k).value = b[k];
    $("groove").value = b.style;
    $("tempo").value = b.tempo ?? "";
    $("meter").value = b.meter || "4/4";
    $("words").disabled = !b.lead;
    $("words").value = b.words || "";
    $("direction").value = b.direction || "";
    $("regenerate").textContent =
      T("Regenerate section", "Rigenera sezione") + " · " + ((b.revision || 0) + 1);
    showCues(b);
    $("lead").checked = b.lead;
    $("backing").checked = b.choir;
    $("backing").disabled = $("duet").disabled = !b.lead;
    $("changes").value = b.chords || "";
    chordInfo(b);
    $("fill").parentElement.hidden = b.kind === "solo";
    $("fill").checked = !!b.solo && b.kind !== "solo";
    $("idea").querySelector('option[value="guide"]').disabled = b.kind !== "solo";
    $("solo").hidden = !b.solo;
    if (b.solo) {
      $("instrument").value = b.solo.program;
      $("idea").value = b.solo.mode;
      $("variation").value = b.solo.variation;
      $("another").disabled = $("variation").disabled = b.solo.mode === "guide";
    }
    $("lead").disabled = b.kind === "solo" || !!b.guide?.length;
    $("resetline").disabled = !b.guide?.length;
    $("lineinfo").textContent = b.guide?.length
      ? b.guide.length +
        T(" local notes", " note locali") +
        (b.kind === "solo" && b.solo && b.solo.mode !== "guide" ? T(" · inactive", " · inattive") : "")
      : b.solo?.mode === "guide"
        ? T("Import a melody", "Importa una melodia")
        : b.kind === "solo" && b.solo
          ? T("Generated solo", "Assolo generato")
          : b.lead
            ? T("Main guide", "Guida principale")
            : T("Backing only", "Solo accompagnamento");
    $("measure").textContent =
      b.lead && !b.guide?.length ? T("Guide repeats", "Ripetizioni guida") : T("Bars", "Battute");
    hint(
      b.lead && b.choir && $("choir").value === "none"
        ? T("Select a choir above to hear it.", "Scegli un coro nella barra degli stili per ascoltarlo.")
        : T(
            "Lead uses Timbre. GM patches apply to the entire MIDI score.",
            "Il solista usa Timbro. I programmi GM valgono per tutto il MIDI.",
          ),
    );
  }
  function changed() {
    clearAudio();
    draw(true);
  }
  for (const id of ["form", "style", "choir"]) $(id).addEventListener("change", () => draw());
  for (const id of [...roles, "partner"]) $(id).onchange = clearAudio;
  for (const id of ["units", "energy", "tempo", "meter", "lead", "backing", "duet", "groove", "kind"])
    $(id).onchange = () => {
      const b = blocks[cursor];
      if (id === "kind") {
        const next = make($("kind").value);
        for (const k of ["tempo", "meter", "words", "direction", "revision"])
          if (b[k] !== undefined) next[k] = b[k];
        next.chords = b.chords || "";
        if (b.guide?.length) {
          next.guide = b.guide;
          next.lead = !next.solo;
          if (next.solo) next.solo.mode = "guide";
        }
        if (next.chords || next.guide.length) next.units = b.units;
        blocks[cursor] = next;
      } else if (id === "tempo" && !$(id).value) b.tempo = null;
      else if (id === "tempo" || id === "units" || id === "energy")
        b[id] = Math.max(+$(id).min, Math.min(+$(id).max, Math.round(+$(id).value)));
      else if (id === "lead" || id === "backing") b[id === "lead" ? "lead" : "choir"] = $(id).checked;
      else b[id === "groove" ? "style" : id] = $(id).value;
      if (!b.lead) {
        b.choir = false;
        b.duet = "off";
      }
      changed();
    };
  $("template").onclick = () => {
    blocks = ["intro", "verse", "chorus", "verse", "chorus", "bridge", "chorus", "outro"].map(make);
    cursor = 1;
    changed();
  };
  for (const dir of [-1, 1])
    $(dir < 0 ? "left" : "right").onclick = () => {
      const other = cursor + dir;
      [blocks[cursor], blocks[other]] = [blocks[other], blocks[cursor]];
      cursor = other;
      changed();
    };
  $("drop").onclick = () => {
    blocks.splice(cursor, 1);
    cursor = Math.min(cursor, blocks.length - 1);
    changed();
  };
  for (const op of ["new", "copy"])
    $(op).onclick = () => {
      const next = op === "copy" ? structuredClone(blocks[cursor]) : make("chorus");
      blocks.splice(++cursor, 0, next);
      changed();
    };
  $("listen").onclick = () => arrange(true, cursor);
  $("singpair").onclick = () => perform("duet");
  let artists = {};
  const traits = {
    ambient: T("Wide pads, sustained chords", "Pad ampi, accordi tenuti"),
    organ: T("Organ and symphonic accents", "Organo e accenti sinfonici"),
    drive: T("Rock guitars, stronger attack", "Chitarre rock, attacco deciso"),
    sync: T("Short keys, offbeat guitar", "Tastiere corte, chitarra in levare"),
    guitar: T("Guitars and offbeats", "Chitarre e levare"),
    acoustic: T("Soft acoustic guitars", "Chitarre acustiche morbide"),
    piano: T("Piano and string accents", "Pianoforte e accenti di archi"),
    lush: T("Electric piano and layered strings", "Piano elettrico e archi sovrapposti"),
    electro: T("Synth lead and pads", "Synth solista e pad"),
    brass: T("Syncopated brass and electric piano", "Fiati sincopati e piano elettrico"),
    strings: T("Long string voicings", "Archi tenuti"),
  };
  function reference() {
    const a = artists[$("artist").value];
    return a ? { style: a.style, character: a.character, mode: $("refmode").value } : null;
  }
  function describe() {
    const ref = reference();
    $("refmode").disabled = $("suggest").disabled = !ref;
    $("suggest").textContent = ref
      ? T("Use ", "Usa ") + [...$("style").options].find((o) => o.value === ref.style)?.textContent
      : T("Use suggested style", "Usa stile suggerito");
    $("traits").textContent = ref
      ? traits[ref.character]
      : T(
          "Arrangement only. Voice and melody stay yours.",
          "Solo arrangiamento. Voce e melodia restano le tue.",
        );
  }
  function listArtists(selected = "") {
    const clean = (value) =>
      value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "");
    const query = clean($("filter").value)
      .replace(/^(60|70|80|90)s?$/, "19$1")
      .replace(/^(00|10|20)s?$/, "20$1")
      .replace(/^(19[6-9]0|20[012]0)s$/, "$1");
    const groups = new Map();
    const list = $("artist");
    list.replaceChildren(new Option(T("None", "Nessuno"), ""));
    for (const [id, a] of Object.entries(artists)) {
      if (id !== selected && !clean(a.name).includes(query) && !a.era.includes(query)) continue;
      if (!groups.has(a.era)) {
        const group = document.createElement("optgroup");
        group.label = a.era + "–" + (+a.era + 9);
        groups.set(a.era, group);
        list.append(group);
      }
      groups.get(a.era).append(new Option(a.name, id));
    }
    list.value = selected;
    describe();
  }
  async function initArtists() {
    try {
      const data = await fetch("/static/arranger_artists.json?v=1", { redirect: "error", cache: "no-store" });
      if (!data.ok) throw Error();
      artists = await data.json();
      listArtists();
      $("refbar").hidden = false;
    } catch {
      hint(T("Artist list unavailable", "Elenco artisti non disponibile"));
    }
  }
  $("filter").oninput = () => listArtists($("artist").value);
  $("refmode").onchange = clearAudio;
  $("artist").onchange = () => {
    clearAudio();
    describe();
  };
  $("suggest").onclick = () => {
    $("style").value = reference().style;
    $("style").dispatchEvent(new Event("change"));
  };

  const config = () =>
    $("form").value !== "blocks"
      ? { artist: $("artist").value, reference_mode: $("refmode").value }
      : {
          artist: $("artist").value,
          reference_mode: $("refmode").value,
          blocks: structuredClone(blocks),
          duet_singer: $("partner").value,
          programs: Object.fromEntries(roles.filter((r) => $(r).value !== "").map((r) => [r, +$(r).value])),
        };
  function restore(meta) {
    $("filter").value = "";
    $("refmode").value = meta.reference_mode || "blend";
    listArtists(meta.artist || "");
    if (meta.form === "blocks") {
      blocks = structuredClone(meta.blocks);
      for (const b of blocks) if (b.kind === "solo" && !b.solo) b.kind = "instrumental";
      cursor = 0;
      $("partner").value = meta.duet_singer;
      for (const r of roles) $(r).value = String(meta.programs?.[r] ?? "");
    }
    draw();
  }
  const fields = ["style", "choir", "singer", ...seats];
  const snapshot = () => ({
    version: 1,
    form: "blocks",
    ...config(),
    ...Object.fromEntries(fields.map((k) => [k, $(k).value])),
    double: $("double").checked,
  });
  const valid = (id, v) => typeof v === "string" && Array.from($(id).options).some((o) => o.value === v);
  function recall(data) {
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    if (
      data?.version !== 1 ||
      (data.reference_mode !== undefined && !valid("refmode", data.reference_mode)) ||
      (data.artist !== undefined &&
        data.artist !== "" &&
        (typeof data.artist !== "string" || !Object.hasOwn(artists, data.artist))) ||
      data.form !== "blocks" ||
      !fields.every((k) => valid(k, data[k])) ||
      !valid("partner", data.duet_singer) ||
      typeof data.double !== "boolean" ||
      !data.programs ||
      Array.isArray(data.programs) ||
      typeof data.programs !== "object" ||
      !Object.entries(data.programs).every(
        ([k, v]) => roles.includes(k) && int(v, 0, 127) && valid(k, String(v)),
      ) ||
      !Array.isArray(data.blocks) ||
      !int(data.blocks.length, 1, 24) ||
      !data.blocks.every(
        (b) =>
          b &&
          Object.keys(b).every((k) =>
            [
              "kind",
              "style",
              "lead",
              "choir",
              "duet",
              "energy",
              "units",
              "solo",
              "chords",
              "guide",
              "meter",
              "tempo",
              "words",
              "direction",
              "revision",
            ].includes(k),
          ) &&
          MtaSolos.validate(b, false) >= 0 &&
          valid("kind", b.kind) &&
          int(b.units, 1, 16) &&
          int(b.energy, 30, 100) &&
          valid("groove", b.style) &&
          valid("duet", b.duet) &&
          typeof b.choir === "boolean" &&
          typeof b.lead === "boolean",
      )
    )
      throw Error(T("Incompatible arrangement preset", "Preset di arrangiamento incompatibile"));
    if (data.blocks.reduce((n, b) => n + (b.guide?.length || 0), 0) > 4096) throw Error("Max 4096 notes");
    for (const k of fields) $(k).value = data[k];
    $("double").checked = data.double;
    selectSinger(data.singer);
    layoutChoir();
    restore(data);
  }
  $("hold").onclick = () => {
    held = snapshot();
    $("swap").disabled = false;
    hint(T("A saved. Edit B, then swap.", "A salvata. Modifica B, poi scambia."));
  };
  $("swap").onclick = () => {
    const current = snapshot();
    const selected = cursor;
    recall(held);
    cursor = Math.min(selected, blocks.length - 1);
    draw();
    held = current;
    hint(T("Versions exchanged", "Versioni scambiate"));
  };
  $("export").onclick = () => {
    const link = document.createElement("a");
    link.download = "MTA-arrangement.json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  $("loadpreset").onclick = () => $("preset").click();
  $("preset").onchange = async () => {
    try {
      const file = $("preset").files[0];
      if (!file || file.size > 1024 * 1024) throw Error();
      const data = JSON.parse(await file.text());
      if ($("form").value === "blocks" && !$("loadpreset").disabled) recall(data);
    } catch {
      hint(T("Invalid preset", "Preset non valido"));
    } finally {
      $("preset").value = "";
    }
  };
  $("brief").onclick = () => {
    const brief = [
      $("style").value,
      reference() ? traits[reference().character] : "",
      ...roles.filter((r) => $(r).value !== "").map((r) => $(r).selectedOptions[0].textContent),
      ...blocks.map((b) =>
        [
          b.kind,
          b.solo ? MtaSolos.instruments[b.solo.program][0] : "",
          b.chords,
          b.meter,
          b.tempo ? b.tempo + " BPM" : "",
          b.direction,
          b.style,
          b.lead ? "lead" : "instrumental",
          b.lead && b.duet !== "off" ? "duet " + b.duet : "",
          b.lead && b.choir && $("choir").value !== "none" ? $("choir").value + " choir" : "",
        ]
          .filter(Boolean)
          .join(" "),
      ),
    ].join(", ");
    const field = $("fprompt"),
      next = [field.value, brief].filter(Boolean).join("\n");
    if (next.length > field.maxLength) return hint(T("Brief too long", "Descrizione troppo lunga"));
    field.value = next;
    field.closest("details").open = true;
    field.focus();
  };
  return { config, refreshSources, catalog, restore, draw, reference, initArtists };
}

function instrumentPlugins($, T, info, base, headers, active) {
  const panel = $("packages"),
    state = $("packstatus"),
    select = $("patch");
  let updating = false;
  async function change(plugin, op, body) {
    if (updating) return;
    updating = true;
    state.textContent = "…";
    try {
      const response = await fetch(base + "/plugins/" + plugin.id + (op ? "/" + op : ""), {
        method: op ? "POST" : "GET",
        headers,
        redirect: "error",
        cache: "no-store",
        body,
      });
      if (!response.ok) throw Error((await response.json()).detail || response.statusText);
      if (!active()) return;
      if (op) {
        show(await response.json());
        if (op !== "remove") select.value = "plugin:0:" + plugin.id;
      } else {
        const a = document.createElement("a");
        a.download = plugin.id + ".mtaplug";
        a.href = URL.createObjectURL(await response.blob());
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
      state.textContent = plugin.title + " · " + T("Done", "Fatto");
    } catch (error) {
      state.textContent = error.message;
    } finally {
      updating = false;
    }
  }
  function show(plugins) {
    const value = select.value;
    panel.replaceChildren();
    select.querySelectorAll("optgroup[data-package]").forEach((group) => group.remove());
    for (const plugin of plugins) {
      const installed = plugin.state === "installed";
      if (installed) {
        const group = document.createElement("optgroup");
        group.label = plugin.title;
        group.dataset.package = plugin.id;
        plugin.programs.forEach((name, i) => group.append(new Option(name, "plugin:" + i + ":" + plugin.id)));
        select.append(group);
      }
      const row = document.createElement("div");
      row.className = "vs-tools";
      row.dataset.plugin = plugin.id;
      const title = document.createElement("span");
      title.textContent =
        plugin.title +
        " " +
        plugin.version +
        " · " +
        (installed
          ? T("Installed", "Installato")
          : plugin.state === "invalid"
            ? T("Invalid", "Non valido")
            : T("Available", "Disponibile"));
      row.append(title);
      const button = (label, fn) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = fn;
        row.append(b);
      };
      button(T("Download", "Scarica"), () => change(plugin, ""));
      if (info.managePlugins) {
        if (!installed) {
          button(T("Install", "Installa"), () => change(plugin, "install"));
          const file = document.createElement("input");
          file.hidden = true;
          file.type = "file";
          file.accept = ".mtaplug";
          file.onchange = () => {
            const data = file.files[0];
            file.value = "";
            if (data?.size > 0 && data.size <= 32768) change(plugin, "import", data);
            else state.textContent = T("Invalid file", "File non valido");
          };
          row.append(file);
          button(T("From file", "Da file"), () => file.click());
        }
        if (plugin.state !== "available")
          button(T("Uninstall", "Disinstalla"), () => change(plugin, "remove"));
      }
      panel.append(row);
    }
    if ([...select.options].some((o) => o.value === value)) select.value = value;
    else select.selectedIndex = 0;
  }
  show(info.plugins || []);
  state.textContent = info.managePlugins
    ? T(
        "Only reviewed .mtaplug packages. Changes apply to all users on this installation.",
        "Solo pacchetti .mtaplug verificati. Le modifiche valgono per tutti gli utenti dell’installazione.",
      )
    : T(
        "Ask the administrator to change installed plugins.",
        "L’amministratore gestisce i plugin installati.",
      );
}
