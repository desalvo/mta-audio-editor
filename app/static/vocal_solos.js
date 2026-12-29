/* Shared by the block editor and the arranger worker. All phrases are generated
   from the user's material and original rhythmic rules. No audio assets required. */
"use strict";
const MtaSolos = (() => {
  // Zero-based GM program (128 and 129 select percussion maps), labels, playable range.
  const instruments = {
    0: ["Grand piano", "Pianoforte", 48, 86],
    4: ["Electric piano", "Piano elettrico", 48, 82],
    7: ["Clavinet", "Clavinet", 45, 80],
    11: ["Vibraphone", "Vibrafono", 53, 89],
    16: ["Drawbar organ", "Organo a ruote foniche", 48, 84],
    18: ["Rock organ", "Organo rock", 48, 84],
    21: ["Accordion", "Fisarmonica", 52, 83],
    24: ["Nylon guitar", "Chitarra classica", 40, 79],
    25: ["Acoustic guitar", "Chitarra acustica", 40, 81],
    26: ["Jazz guitar", "Chitarra jazz", 42, 80],
    27: ["Clean electric guitar", "Elettrica pulita", 42, 84],
    29: ["Overdrive guitar", "Elettrica overdrive", 45, 86],
    30: ["Distorted guitar", "Elettrica distorta", 45, 86],
    32: ["Double bass", "Contrabbasso", 28, 57],
    33: ["Electric bass", "Basso elettrico", 28, 60],
    35: ["Fretless bass", "Basso fretless", 28, 64],
    36: ["Slap bass", "Basso slap", 28, 64],
    40: ["Violin", "Violino", 55, 93],
    42: ["Cello", "Violoncello", 36, 74],
    56: ["Trumpet", "Tromba", 55, 82],
    57: ["Trombone", "Trombone", 40, 69],
    60: ["Horn", "Corno", 40, 74],
    64: ["Soprano sax", "Sax soprano", 56, 85],
    65: ["Alto sax", "Sax contralto", 49, 80],
    66: ["Tenor sax", "Sax tenore", 44, 76],
    67: ["Baritone sax", "Sax baritono", 37, 68],
    68: ["Oboe", "Oboe", 58, 84],
    70: ["Bassoon", "Fagotto", 34, 72],
    71: ["Clarinet", "Clarinetto", 50, 86],
    73: ["Flute", "Flauto", 60, 92],
    81: ["Synth lead", "Synth solista", 48, 88],
    128: ["Drums", "Batteria"],
    129: ["Percussion", "Percussioni"],
  };
  const intervals = {
    "": [0, 4, 7],
    m: [0, 3, 7],
    7: [0, 4, 7, 10],
    maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10],
    dim: [0, 3, 6],
    m7b5: [0, 3, 6, 10],
    sus2: [0, 2, 7],
    sus4: [0, 5, 7],
    6: [0, 4, 7, 9],
    m6: [0, 3, 7, 9],
    add9: [0, 4, 7, 14],
    9: [0, 4, 7, 10, 14],
    m9: [0, 3, 7, 10, 14],
    maj9: [0, 4, 7, 11, 14],
  };
  function parseChords(value) {
    if (typeof value !== "string" || value.length > 4800)
      throw Error("Invalid chord list / Controlla gli accordi");
    if (!value.trim()) return [];
    const symbols = value
      .trim()
      .split(/[\s,|]+/)
      .filter(Boolean);
    if (!symbols.length || symbols.length > 600) throw Error("1–600 chords / 1–600 accordi");
    return symbols.map((name) => {
      const match = /^([A-G])([b#]?)(.*)$/.exec(name);
      if (!match || !Object.hasOwn(intervals, match[3]))
        throw Error("Invalid chord / Accordo non valido · " + name);
      const root =
        ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[match[1]] +
          (match[2] === "#" ? 1 : match[2] ? -1 : 0) +
          12) %
        12;
      return { name, root, pcs: intervals[match[3]].map((i) => (root + i) % 12) };
    });
  }
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  // The tempo always counts quarter notes. Groups specify the metric accents.
  const meters = {
    "2/4": [1, 1],
    "3/4": [1, 1, 1],
    "4/4": [1, 1, 1, 1],
    "5/4": [3, 2],
    "5/8": [3, 2],
    "6/8": [3, 3],
    "7/8": [2, 2, 3],
    "9/8": [3, 3, 3],
    "12/8": [3, 3, 3, 3],
  };
  function meterInfo(name = "4/4") {
    if (typeof name !== "string" || !Object.hasOwn(meters, name))
      throw Error("Invalid meter / Metro non valido");
    const [n, d] = name.split("/").map(Number);
    let elapsed = 0;
    const accents = meters[name].map((size) => {
      const step = (16 * elapsed) / n;
      elapsed += size;
      return step;
    });
    return { name, n, d, quarters: (n * 4) / d, accents };
  }
  // Controlled vocabulary, shared by the block editor and offline worker.
  function cues(text = "") {
    const terms = new Set(text.toLowerCase().split(/[^\p{L}]+/u));
    const lexicon = {
      rise: ["crescendo", "build"],
      fade: ["diminuendo", "decrescendo", "fade"],
      light: ["sparse", "light", "leggero", "rarefatto"],
      offbeat: ["syncopated", "syncopation", "sincopato", "sincopi"],
      arp: ["arpeggio", "arpeggi", "arpeggiate"],
      stop: ["stop", "stacco"],
      open: ["open", "aperta", "aperto"],
      close: ["resolve", "risolvi", "chiusa", "chiuso"],
    };
    return Object.keys(lexicon).filter((k) => lexicon[k].some((t) => terms.has(t)));
  }
  function validate(block, required = true) {
    meterInfo(block.meter);
    if (block.tempo != null && !int(block.tempo, 40, 240)) throw Error("Section BPM / BPM sezione 40–240");
    const { words = "", direction = "", revision = 0 } = block;
    if (
      !int(revision, 0, 999) ||
      typeof words !== "string" ||
      words.length > 2048 ||
      words
        .trim()
        .split(/\s+/)
        .some((w) => w.length > 64) ||
      words.trim().split(/\s+/)[0] === "+" ||
      typeof direction !== "string" ||
      direction.length > 240
    )
      throw Error("Invalid section text or take / Testo o variante di sezione non validi");
    const { solo: s, guide = [], chords = "" } = block;
    if (
      s != null &&
      ((block.kind === "solo" ? block.lead || block.choir || block.duet !== "off" : s.mode === "guide") ||
        Object.keys(s).length !== 3 ||
        !int(s.program, 0, 129) ||
        !Object.hasOwn(instruments, s.program) ||
        !["auto", "motif", "pattern", "improv", "guide"].includes(s.mode) ||
        !int(s.variation, 1, 32))
    )
      throw Error("Invalid solo / Assolo non valido");
    if (
      !Array.isArray(guide) ||
      guide.length > 1024 ||
      (guide.length && !block.lead && (!s || block.kind !== "solo"))
    )
      throw Error("Invalid section guide / Guida sezione non valida");
    parseChords(chords);
    let end = 0;
    for (const n of guide) {
      if (
        !Array.isArray(n) ||
        n.length !== 4 ||
        !int(n[0], 0, 127) ||
        !int(n[1], end, 95999) ||
        !int(n[2], 1, 96000 - n[1]) ||
        !int(n[3], 1, 127)
      )
        throw Error("Use one melodic line, up to 16 bars / Usa una linea monofonica fino a 16 battute");
      end = n[1] + n[2];
    }
    if (required && s?.mode === "guide" && !end)
      throw Error("Load a solo guide / Carica la guida dell’assolo");
    return end;
  }
  // Loop whole bars. Fit a longer take uniformly within the selected section.
  function guideNotes(block, bars, bar, stretch = 1) {
    const end = validate(block);
    if (!end || (block.kind === "solo" && block.solo && block.solo.mode !== "guide")) return [];
    const ratio = Math.min(stretch, (bars * bar) / end),
      cycle = Math.max(1, Math.ceil((end * stretch) / bar - 1e-6));
    const notes = [];
    for (let b = 0; b < bars; b += cycle) {
      for (const [pitch, start, duration, velocity] of block.guide) {
        const at = b * bar + start * ratio;
        if (at >= bars * bar) break;
        notes.push({
          pitch,
          start_ms: at,
          duration_ms: Math.min(duration * ratio, bars * bar - at),
          velocity,
        });
      }
    }
    return notes;
  }
  // Learn the onsets and interval transitions of this take with smoothed
  // counts. Generate four bounded candidates and keep the strongest response.
  function infer({
    notes,
    chart,
    energy,
    style,
    bar,
    atStep,
    nearest,
    s,
    accentSteps,
    role,
    reference,
    fill,
    kit,
    leadActive,
    period,
  }) {
    const [, , lo, hi] = instruments[s.program],
      drum = s.program >= 128;
    const slow = ["ballad", "power-ballad", "space-rock", "orchestral", "quiet-storm"].includes(style);
    const agile = [
      "funky",
      "soul-funk",
      "jazz",
      "fusion",
      "latin-jazz",
      "progressive-rock",
      "bluegrass",
      "afrobeat",
    ].includes(style);
    const wind = s.program >= 56 && s.program <= 73;
    const centre = drum ? 0 : (lo + hi) / 2 + (fill ? 2 : 0);
    const ref = reference?.character;
    const offsets = {
      ambient: -2,
      organ: 2,
      drive: 3,
      sync: 1,
      guitar: 2,
      acoustic: -2,
      piano: 0,
      lush: 1,
      electro: 4,
      brass: 3,
      strings: -1,
    };
    const colour = offsets[ref] ?? 0;
    const density = {
      intro: -0.07,
      verse: -0.05,
      pre: 0.04,
      chorus: 0.03,
      bridge: 0.06,
      break: 0.1,
      instrumental: 0.08,
      outro: -0.09,
    };
    const onset = Array(16).fill(0);
    const transitions = Array.from({ length: 3 }, () =>
      Array.from({ length: 15 }, (_, j) => Math.exp(-Math.abs(j - 7) / 3)),
    );
    const occupied = Array.from({ length: period }, () => Array(16).fill(false));
    let state = 1;
    notes.forEach((n, i) => {
      const pos = (16 * n.start_ms) / bar;
      onset[Math.round(pos) % 16]++;
      if (i) {
        const d = Math.max(-7, Math.min(7, n.pitch - notes[i - 1].pitch));
        transitions[state][d + 7] += 2;
        state = 1 + Math.sign(d);
      }
      if (fill && leadActive) {
        const end = n.start_ms + n.duration_ms;
        for (let b = Math.floor(n.start_ms / bar); b * bar < end && b < period; b++)
          for (let x = 8; x < 16; x++)
            if (b * bar + atStep(x) < end && b * bar + atStep(x + 1) > n.start_ms) occupied[b][x] = true;
      }
    });
    const maximum = Math.max(1, ...onset);
    let best = null,
      bestScore = -Infinity;
    for (let trial = 0; trial < 4; trial++) {
      let seed = 3617 * s.variation + 103 * s.program + trial * 971 + 53 * (colour + 3),
        last = centre,
        direction = 1;
      const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const events = [];
      let score = 0,
        repetitions = 0;
      for (let b = 0; b < chart.length; b++) {
        const chord = chart[b],
          busy = occupied[b % period];
        const steps = [];
        for (let x = 0; x < 16; x++) {
          const strong = x % 4 === 0;
          const weight =
            (slow ? 0.08 : agile ? 0.27 : 0.16) +
            (strong ? 0.29 : 0) +
            (x % 2 === 0 ? 0.12 : 0) +
            (0.3 * onset[x]) / maximum +
            (accentSteps.includes(x) ? 0.27 : 0) +
            (drum ? 0.17 : 0) +
            (density[role] ?? 0);
          if ((fill && (x < 8 || busy[x])) || (wind && x > 13 && b % 2)) continue;
          if ((!fill && x === 0) || rand() < weight * (0.6 + energy * 0.55)) steps.push(x);
        }
        // Leave crowded bars silent. A take with no usable reply fails the quality check.
        if (!fill && steps.length === 1) steps.push(8);
        for (let i = 0; i < steps.length; i++) {
          const x = steps[i],
            start = b * bar + atStep(x);
          let stop = steps[i + 1] ?? 16;
          if (fill) for (let k = x + 1; k < stop; k++) if (busy[k]) stop = k;
          const span = atStep(stop) - atStep(x);
          const strong = x % 4 === 0;
          let pitch;
          if (drum) {
            pitch = kit[x === 0 ? 0 : Math.floor(rand() * kit.length)];
          } else {
            const row = transitions[direction];
            let sample = rand() * row.reduce((a, v) => a + v, 0);
            const delta = row.findIndex((v) => (sample -= v) <= 0) - 7;
            const contour = notes[(events.length + trial) % notes.length].pitch;
            const motif = nearest([contour % 12], last, lo, hi);
            const target = 0.56 * (last + delta) + 0.26 * motif + 0.18 * (centre + colour) + (b % 2 ? -1 : 1);
            const end = b === chart.length - 1 && i === steps.length - 1;
            const dest = nearest(end ? [chord.root] : chord.pcs, target, lo + 1, hi - 1);
            pitch = !strong && !end && dest !== last && rand() < 0.45 ? dest + Math.sign(last - dest) : dest;

            direction = 1 + Math.sign(pitch - last);
            score += chord.pcs.includes(pitch % 12) ? 0.5 : 0.1;
            score -= Math.max(0, Math.abs(last - pitch) - 7) * 0.45;
          }
          if (pitch === last) repetitions++;
          last = pitch;
          const articulation = ref === "sync" || ref === "brass" ? 0.58 : slow ? 0.96 : wind ? 0.78 : 0.83;
          const velocity = (strong ? 106 : 84) + Math.floor(rand() * 12) + (accentSteps.includes(x) ? 7 : 0);
          events.push([
            pitch,
            start,
            drum ? Math.min(span * 0.86, 155) : span * articulation,
            Math.round(velocity * (fill ? 0.78 : 1)),
          ]);
        }
      }
      const variety = new Set(events.map(([pitch]) => pitch)).size;
      if (variety < 2 || repetitions > events.length * 0.67) continue;
      score = score / events.length + 0.08 * Math.min(6, variety) - repetitions / events.length;
      if (score > bestScore) {
        bestScore = score;
        best = events;
      }
    }
    return best;
  }

  function generate(options) {
    let {
      fill,
      reference,
      s,
      bars,
      bar,
      atStep,
      guide,
      notes,
      chart,
      energy,
      style,
      nearest,
      put,
      part,
      channel,
      offset,
      accentSteps,
    } = options;
    const [, , lo, hi] = instruments[s.program],
      kit = s.program === 128 ? [36, 38, 47, 45, 50, 43, 49, 46] : [64, 63, 62, 60, 61, 75, 70, 69];
    const drum = s.program >= 128;
    const emit = (p, t, len, v) =>
      put(part, p, offset + t, len, Math.max(1, Math.min(127, Math.round(v * energy))), channel);
    let method = s.mode;
    if (s.mode === "auto") {
      const events = infer({ ...options, kit });
      if (events?.length) {
        for (const e of events) emit(...e);
        return "auto";
      }
      method = "fallback";
      s = { ...s, mode: "pattern" };
    }
    if (s.mode === "guide") {
      for (const n of guide) {
        const pitch = !drum || kit.includes(n.pitch) ? n.pitch : kit[n.pitch % kit.length];
        emit(pitch, n.start_ms, n.duration_ms, n.velocity);
      }
      return method;
    }
    const soft = ["ballad", "power-ballad", "lounge", "quiet-storm", "space-rock", "orchestral"].includes(
      style,
    );
    const wind = s.program >= 56 && s.program < 80,
      bass = s.program >= 32 && s.program <= 39;
    const centre = drum ? 0 : (hi + lo) / 2;
    let last = centre,
      index = 0,
      seed = s.variation * 12347 + 31 * s.program;
    function random(n) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    }
    for (let b = 0; b < bars; b++) {
      const c = chart[b],
        close = b === bars - 1,
        answer = b % 2 === 1;
      const shape = (s.variation - 1 + b) % 4;
      const pulse = drum
        ? [0, 2, 4, 6, 8, 10, 11, 12, 14, 15]
        : soft
          ? [0, 4, 7, 10, 12]
          : bass
            ? [0, 3, 6, 8, 10, 14]
            : [0, 2, 5, 6, 8, 11, 12, 14];
      let steps = [...new Set([...pulse, ...(soft ? [] : accentSteps)])].sort((a, b) => a - b);
      if (s.mode === "pattern")
        steps = [
          [0, 3, 4, 7, 8, 12, 14],
          [0, 2, 6, 8, 10, 13],
          [0, 4, 6, 7, 10, 12],
          [0, 2, 5, 8, 11, 14, 15],
        ][shape];
      else if (s.mode === "improv") steps = steps.filter((x) => x === 0 || x === 8 || random(4) !== 0);
      else if (s.mode === "motif") {
        const first = notes[index % notes.length].start_ms;
        const phrase = [];
        for (let i = index % notes.length; i < notes.length && notes[i].start_ms - first < bar; i++)
          phrase.push(Math.min(15, Math.round(((notes[i].start_ms - first) * 16) / bar)));
        if (phrase.length >= 2)
          steps = [...new Set([...phrase, ...steps.filter((x) => x >= 10)])].sort((a, b) => a - b);
      }
      if (s.mode === "pattern")
        steps = [...new Set([...steps, ...accentSteps.filter((x) => !soft || x % 4 === 0)])].sort(
          (a, b) => a - b,
        );
      if (fill) {
        steps = steps.filter((x) => x >= (method === "fallback" ? 12 : 8));
        if (!steps.length || steps[0] > 12) steps.unshift(method === "fallback" ? 12 : 8);
      }
      if (!drum && (close || (wind && answer))) steps = steps.filter((x) => x <= 12);
      for (let i = 0; i < steps.length; i++, index++) {
        const step = steps[i],
          start = b * bar + atStep(step);
        const span = atStep(steps[i + 1] ?? 16) - atStep(step);
        const lastNote = close && i === steps.length - 1;
        const vel =
          ((step % 4 === 0 ? 108 : 88) + random(10) + (accentSteps.includes(step) ? 8 : 0)) *
          (fill ? 0.76 : 1);
        if (drum) {
          const hit =
            s.mode === "motif"
              ? notes[index % notes.length].pitch + shape + i
              : s.mode === "pattern"
                ? i + shape
                : random(kit.length);
          emit(kit[lastNote ? 6 : step === 0 ? 0 : hit % kit.length], start, Math.min(150, span * 0.9), vel);
          continue;
        }
        const src = notes[index % notes.length],
          prev = notes[(index + notes.length - 1) % notes.length];
        let target;
        if (s.mode === "motif") {
          const delta = src.pitch - prev.pitch;
          target =
            last +
            (index === 0
              ? ((src.pitch - Math.round(centre) + 126) % 12) - 6
              : delta
                ? Math.max(-7, Math.min(7, delta)) * (shape === 3 ? -1 : 1)
                : (answer ? -1 : 1) * (2 + shape));
        } else if (s.mode === "improv") target = last + random(13) - 6;
        else target = centre + (answer ? -1 : 1) * (i * 3 - 7 + shape);
        target = target * 0.8 + centre * 0.2;
        const passing = step % 4 !== 0 && !lastNote && i % 2 === 1;
        // Approach a chord tone between accents. Strong beats always land on the local harmony.
        const dest = nearest(lastNote ? [c.root] : c.pcs, target, lo + 1, hi - 1);
        const pitch = passing && dest !== last ? dest + Math.sign(last - dest) : dest;
        const gate = lastNote
          ? 0.98
          : ["sync", "brass"].includes(reference?.character)
            ? 0.55
            : wind
              ? 0.84
              : bass
                ? 0.68
                : soft
                  ? 0.93
                  : 0.78;
        emit(pitch, start, span * gate, vel);
        last = pitch;
      }
    }
    return method;
  }
  return { instruments, meters, meterInfo, cues, parseChords, validate, guideNotes, generate };
})();
if (typeof module !== "undefined") module.exports = MtaSolos;
