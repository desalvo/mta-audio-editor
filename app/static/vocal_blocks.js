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
    <button id="vs-copy">${T("Duplicate", "Duplica")}</button><button id="vs-drop">${T("Delete", "Elimina")}</button>
    <button id="vs-listen">▶ ${T("Section", "Sezione")} · 24 s</button>
    </div>
    <div id="vs-lane" class="vs-sequence" role="group" aria-label="${T("Song structure", "Struttura del brano")}"></div>
    <div class="vs-tools">
      ${field("kind", "Section", "Sezione")}
      <label><span id="vs-measure"></span><input id="vs-units" type="number" min="1" max="16" value="1"></label>
      ${field("groove", "Local style", "Stile locale")}
      <label>${T("Intensity", "Intensità")} %<input id="vs-energy" type="number" min="30" max="100"></label>
      <label><input id="vs-lead" type="checkbox">${T("Lead", "Solista")}</label>
      ${field("duet", "Second voice", "Seconda voce")}
      <label><input id="vs-backing" type="checkbox">${T("Choir", "Coro")}</label>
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
function editBlocks({ $, T, clearAudio, selectSinger, layoutChoir, arrange, perform }) {
  const titles = {
    intro: "Intro",
    verse: T("Verse", "Strofa"),
    pre: T("Pre-chorus", "Pre-ritornello"),
    chorus: T("Chorus", "Ritornello"),
    bridge: T("Bridge", "Ponte"),
    solo: T("Instrumental", "Strumentale"),
    outro: T("Outro", "Coda"),
  };
  const roles = ["bass", "keys", "accent"],
    seats = Array.from({ length: 8 }, (_, i) => "seat" + i);
  const make = (kind) => ({
    kind,
    units: ["intro", "outro"].includes(kind) ? 2 : 1,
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
  function draw(scroll = false) {
    $("blocks").hidden = $("form").value !== "blocks";
    if ($("blocks").hidden) return;
    const b = blocks[cursor];
    const tiles = blocks.map((row, i) => {
      const tile = document.createElement("button"),
        title = document.createElement("strong"),
        sub = document.createElement("span");
      tile.className = "vs-tile";
      tile.dataset.kind = row.kind;
      tile.setAttribute("aria-pressed", String(i === cursor));
      title.textContent = i + 1 + " · " + titles[row.kind];
      const cast = row.lead
        ? [
            row.duet !== "off" ? T("Duet", "Duetto") : T("Lead", "Solista"),
            row.choir && $("choir").value !== "none" ? $("choir").value : "",
          ]
            .filter(Boolean)
            .join(" + ")
        : T("Band", "Strumenti");
      sub.textContent = (row.lead ? "×" + row.units : row.units + T(" bars", " batt.")) + " · " + cast;
      const style = document.createElement("small");
      style.textContent = (row.style || $("style").value) + " · " + row.energy + "%";
      tile.append(title, sub, style);
      tile.onclick = () => {
        cursor = i;
        draw();
        $("lane").children[i].focus({ preventScroll: true });
      };
      return tile;
    });
    const pos = $("lane").scrollLeft;
    $("lane").replaceChildren(...tiles);
    $("lane").scrollLeft = pos;
    if (scroll) tiles[cursor].scrollIntoView({ block: "nearest", inline: "nearest" });
    $("left").disabled = cursor === 0;
    $("right").disabled = cursor === blocks.length - 1;
    $("drop").disabled = blocks.length === 1;
    $("new").disabled = $("copy").disabled = blocks.length >= 24;
    for (const k of ["kind", "energy", "units", "duet"]) $(k).value = b[k];
    $("groove").value = b.style;
    $("lead").checked = b.lead;
    $("backing").checked = b.choir;
    $("backing").disabled = $("duet").disabled = !b.lead;
    $("measure").textContent = b.lead ? T("Guide repeats", "Ripetizioni guida") : T("Bars", "Battute");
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
  for (const id of ["units", "energy", "lead", "backing", "duet", "groove", "kind"])
    $(id).onchange = () => {
      const b = blocks[cursor];
      if (id === "kind") Object.assign(b, make($("kind").value));
      else if (id === "units" || id === "energy")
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
      const next = op === "copy" ? { ...blocks[cursor] } : make("chorus");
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
    return a ? { style: a.style, character: a.character } : null;
  }
  function describe() {
    const ref = reference();
    $("suggest").disabled = !ref;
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
      ? { artist: $("artist").value }
      : {
          artist: $("artist").value,
          blocks: blocks.map((b) => ({ ...b })),
          duet_singer: $("partner").value,
          programs: Object.fromEntries(roles.filter((r) => $(r).value !== "").map((r) => [r, +$(r).value])),
        };
  function restore(meta) {
    $("filter").value = "";
    listArtists(meta.artist || "");
    if (meta.form === "blocks") {
      blocks = meta.blocks.map((b) => ({ ...b }));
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
          Object.keys(b).length === 7 &&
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
      if (!file || file.size > 32768) throw Error();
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
  return { config, catalog, restore, draw, reference, initArtists };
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
