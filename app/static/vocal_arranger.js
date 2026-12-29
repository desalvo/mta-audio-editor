/* Local score development from a supplied monophonic guide. No model or network access. */
"use strict";
const styles = {
  // GM bass, comp, accents; kick, backbeat, bass and comp in 16th-note positions; swing ratio
  funky: [33, 4, 27, [0, 3, 7, 10, 14], [4, 12], [0, 3, 6, 9, 10, 14], [2, 5, 7, 11, 14], 0.54],
  house: [38, 4, 89, [0, 4, 8, 12], [4, 12], [2, 6, 10, 14], [2, 6, 10, 14], 0.5],
  blues: [32, 0, 26, [0, 8], [4, 12], [0, 4, 8, 12], [0, 2, 6, 8, 10, 14], 2 / 3],
  motown: [33, 0, 61, [0, 6, 8, 11], [4, 12], [0, 2, 4, 7, 8, 10, 12, 14], [4, 6, 12, 14], 0.52],
  soul: [33, 4, 16, [0, 7, 10], [4, 12], [0, 6, 8, 11, 14], [0, 7, 10], 0.58],
  dance: [39, 81, 89, [0, 4, 8, 12], [4, 12], [0, 2, 6, 8, 10, 14], [0, 3, 6, 8, 11, 14], 0.5],
  lounge: [32, 4, 24, [0, 10], [6, 12], [0, 7, 10], [0, 6, 11], 0.55],
  jazz: [32, 0, 66, [0, 10], [4, 12], [0, 4, 8, 12], [0, 6, 10, 14], 2 / 3],
  "bossa-nova": [32, 24, 73, [0, 6, 8, 14], [4, 12], [0, 6, 8, 14], [0, 3, 6, 10, 13], 0.5],
  samba: [32, 24, 56, [3, 6, 8, 11, 14], [4, 9, 12], [0, 3, 6, 8, 11, 14], [0, 2, 5, 7, 9, 12, 14], 0.5],
  reggae: [33, 16, 26, [8], [8], [0, 3, 10, 14], [2, 6, 10, 14], 0.53],
  ska: [33, 27, 61, [0, 8], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], [2, 6, 10, 14], 0.5],
  disco: [33, 27, 48, [0, 4, 8, 12], [4, 12], [0, 2, 6, 8, 10, 12, 14], [1, 3, 6, 7, 9, 11, 13, 14], 0.5],
  pop: [33, 0, 48, [0, 6, 8, 10], [4, 12], [0, 6, 8, 12], [0, 6, 8, 14], 0.5],
  rock: [34, 29, 30, [0, 6, 8, 10], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], [0, 4, 8, 12], 0.5],
  "hard-rock": [
    34,
    30,
    29,
    [0, 2, 8, 10, 14],
    [4, 12],
    [0, 2, 4, 6, 7, 8, 10, 12, 14],
    [0, 2, 4, 8, 10, 12],
    0.5,
  ],
  indie: [33, 27, 25, [0, 3, 8, 14], [4, 12], [0, 3, 6, 8, 10, 14], [0, 3, 6, 8, 11], 0.52],
  unplugged: [32, 25, 0, [0, 8], [4, 12], [0, 8], [0, 2, 6, 8, 10, 12, 14], 0.52],
  country: [32, 25, 105, [0, 8], [4, 12], [0, 4, 8, 12], [2, 6, 10, 14], 0.53],
  bluegrass: [32, 105, 40, [0, 8], [4, 12], [0, 8], [2, 4, 6, 10, 12, 14], 0.54],
  orchestral: [43, 48, 60, [0], [14], [0, 8], [0, 8], 0.5],
  synthwave: [38, 89, 81, [0, 4, 8, 12], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], [0, 6, 10], 0.5],
  lofi: [33, 4, 11, [0, 7, 9], [4, 13], [0, 7, 9, 14], [0, 7, 10], 0.61],
  "neo-soul": [35, 4, 16, [0, 3, 9, 14], [4, 12], [0, 3, 7, 9, 11, 14], [0, 3, 7, 10, 14], 0.59],
  gospel: [33, 16, 0, [0, 6, 8, 11], [4, 12], [0, 4, 6, 8, 9, 12, 14], [0, 4, 6, 8, 10, 12, 15], 0.57],
  "latin-jazz": [32, 0, 56, [0, 6, 10], [3, 8, 12], [0, 6, 8, 14], [0, 3, 6, 9, 11, 12], 0.5],
  fusion: [35, 5, 66, [0, 3, 7, 10], [4, 11, 12], [0, 3, 5, 7, 10, 13, 14], [2, 5, 9, 13], 0.51],
  "hip-hop": [38, 4, 50, [0, 7, 10], [4, 12], [0, 7, 10], [0, 10], 0.56],
  trap: [39, 10, 88, [0, 3, 6, 11, 14], [8], [0, 6, 11, 14], [0, 8], 0.5],
  techno: [38, 81, 87, [0, 4, 8, 12], [12], [2, 3, 6, 7, 10, 11, 14, 15], [3, 7, 11, 15], 0.5],
  "drum-and-bass": [39, 89, 81, [0, 10], [4, 12], [0, 6, 10, 13, 14], [0, 6, 11], 0.5],
  afrobeat: [33, 27, 61, [0, 3, 7, 10], [4, 9, 14], [0, 3, 7, 10, 11, 14], [1, 3, 6, 9, 12, 14], 0.5],
};
const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const mod = (n) => ((n % 12) + 12) % 12;
const nearest = (pcs, target, low, high) => {
  let best = null;
  for (let p = low; p <= high; p++)
    if (pcs.includes(p % 12) && (best === null || Math.abs(p - target) < Math.abs(best - target))) best = p;
  if (best === null) throw Error("Voice range exhausted");
  return best;
};
// Autocorrelation-based difference function with cumulative normalization and
// parabolic lag refinement. Fixed 8 kHz input, 10 ms hop, 70–1200 Hz.
function detect(samples) {
  if (!samples.length || samples.length > 4800000) throw Error("Select up to 10 minutes of isolated audio");
  const frames = [],
    d = new Float64Array(117);
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  for (let base = 0; base + 357 <= samples.length; base += 80) {
    let power = 0;
    for (let i = 0; i < 240; i++) power += samples[base + i] ** 2;
    const level = Math.sqrt(power / 240);
    if (level < Math.max(0.0005, peak * 0.023)) {
      frames.push(0);
      continue;
    }
    let sum = 0,
      lag = 0;
    for (let k = 1; k <= 116; k++) {
      let err = 0;
      for (let i = 0; i < 240; i++) err += (samples[base + i] - samples[base + i + k]) ** 2;
      sum += err;
      d[k] = sum ? (err * k) / sum : 1;
      if (k >= 8 && d[k - 1] < 0.18 && d[k] >= d[k - 1]) {
        lag = k - 1;
        break;
      }
    }
    if (!lag) {
      frames.push(0);
      continue;
    }
    const a = d[lag - 1],
      b = d[lag],
      c = d[lag + 1],
      period = lag + (0.5 * (a - c)) / (a - 2 * b + c || 1);
    frames.push(Math.round(69 + 12 * Math.log2(8000 / period / 440)));
  }
  const smooth = frames.map((p, i) =>
    i < 2 || i + 2 >= frames.length ? p : frames.slice(i - 2, i + 3).sort((a, b) => a - b)[2],
  );
  const notes = [];
  for (let i = 0, j; i < smooth.length; i = j) {
    for (j = i + 1; j < smooth.length && smooth[j] === smooth[i]; j++);
    if (!smooth[i] || j - i < 5) continue;
    const last = notes.at(-1),
      start = i * 10,
      end = j * 10;
    if (last && last.pitch === smooth[i] && start - last.start_ms - last.duration_ms <= 40)
      last.duration_ms = end - last.start_ms;
    else notes.push({ pitch: smooth[i], start_ms: start, duration_ms: end - start, velocity: 94 });
  }
  if (!notes.length) throw Error("No stable melody / Nessuna melodia stabile");
  if (notes.length > 10000) throw Error("Select a shorter phrase / Seleziona una frase più breve");
  return notes;
}
function keyFor(notes, key) {
  const weights = new Array(12).fill(0);
  for (const n of notes) weights[n.pitch % 12] += n.duration_ms;
  const candidates = [];
  for (let root = 0; root < 12; root++)
    for (const minor of [false, true]) {
      const scale = (minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((x) => mod(root + x));
      const score =
        scale.reduce((s, p, i) => s + weights[p] * [1.24, 1, 1.08, 1, 1.12, 1, 1][i], 0) +
        (notes.at(-1).pitch % 12 === root ? notes.at(-1).duration_ms * 0.55 : 0);
      candidates.push({ name: names[root] + (minor ? "m" : ""), score, root, scale, minor });
    }
  const found =
    key === "auto" ? candidates.sort((a, b) => b.score - a.score)[0] : candidates.find((c) => c.name === key);
  if (!found) throw Error("Invalid key");
  return found;
}
function harmony(notes, bars, bar, key, style) {
  const extended = [
    "jazz",
    "soul",
    "lounge",
    "funky",
    "neo-soul",
    "latin-jazz",
    "bossa-nova",
    "fusion",
    "lofi",
    "gospel",
  ].includes(style);
  const chords = key.scale.map((root, i) => {
    const pcs = [0, 2, 4, 6].map((k) => key.scale[(i + k) % 7]);
    if (i === 4 && key.minor) pcs[1] = mod(root + 4);
    const quality = mod(pcs[2] - root) === 6 ? "dim" : mod(pcs[1] - root) === 3 ? "m" : "";
    if (style === "blues" && !quality && [0, 3, 4].includes(i)) pcs[3] = mod(root + 10);
    const seventh = extended || style === "blues" || i === 4;
    if (!seventh) pcs.pop();
    const name =
      names[root] +
      quality +
      (seventh ? (mod(pcs[3] - root) === 11 ? "maj7" : quality === "dim" ? "(b7)" : "7") : "");
    return { pcs, name, root };
  });
  // Dynamic programming over a bar-by-bar pitch histogram. Reward sustained
  // chord tones, functional transitions and cadences where the melody allows.
  const transitions = [
    [1, 3, 4, 5],
    [4, 6],
    [3, 5],
    [1, 4, 0],
    [0, 5],
    [1, 3, 4],
    [0, 2],
  ];
  let paths = chords.map((_, i) => ({ cost: i === 0 ? 0 : 0.45, seq: [] }));
  for (let b = 0; b < bars; b++) {
    const here = notes.filter((n) => n.start_ms < (b + 1) * bar && n.start_ms + n.duration_ms > b * bar);
    paths = chords.map((chord, i) => {
      let fit = 0;
      for (const n of here) {
        const length = Math.min(n.start_ms + n.duration_ms, (b + 1) * bar) - Math.max(n.start_ms, b * bar);
        const index = chord.pcs.indexOf(n.pitch % 12);
        fit += (length / bar) * (index < 0 ? 6 : index === 3 ? 1 : 0);
      }
      if (b === bars - 1 && i === 0) fit -= 1.4;
      if (b === bars - 2 && i === 4) fit -= 0.9;
      if (style === "blues" && i === [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4][b % 12]) fit -= 1.4;
      if (i === 6) fit += 0.65;
      return paths
        .map(({ cost, seq }, j) => ({
          cost: cost + fit + (transitions[j].includes(i) ? 0 : i === j ? 0.45 : 0.7),
          seq: [...seq, i],
        }))
        .sort((a, b) => a.cost - b.cost)[0];
    });
  }
  return { sequence: paths.sort((a, b) => a.cost - b.cost)[0].seq.map((i) => chords[i]), chords };
}
// Compare every close inversion in a playable register. A root-position
// chord built upwards from the last voicing can drift an octave on each repeat.
function keyboardVoicing(pcs, previous) {
  let best,
    cost = Infinity;
  for (let bottom = 48; bottom <= 65; bottom++) {
    if (!pcs.includes(mod(bottom))) continue;
    const pitches = pcs.map((pc) => bottom + mod(pc - bottom)).sort((a, b) => a - b);
    const motion = pitches.reduce((sum, p, i) => {
      const centre = 55 + i * 4;
      return sum + Math.abs(p - (previous[i] ?? centre)) + 0.25 * Math.abs(p - centre);
    }, 0);
    if (motion < cost) {
      cost = motion;
      best = pitches;
    }
  }
  return best;
}
function develop({ notes, style, choir, bpm, key, form, lyrics }) {
  if (!Object.hasOwn(styles, style) || !Number.isFinite(bpm) || bpm < 40 || bpm > 240 || !notes.length)
    throw Error("Check style, notes and BPM (40–240)");
  if (
    notes.some(
      (n, i) =>
        !(
          n.duration_ms > 0 &&
          n.start_ms >= 0 &&
          Number.isInteger(n.pitch) &&
          n.pitch >= 16 &&
          n.pitch <= 111
        ) ||
        (i && n.start_ms < notes[i - 1].start_ms + notes[i - 1].duration_ms - 0.01),
    )
  )
    throw Error("Use a monophonic guide / Usa una guida monofonica");
  const [bass, keys, accent, kick, snare, bline, comp, swing] = styles[style];
  const beat = 60000 / bpm,
    bar = beat * 4,
    length = notes.at(-1).start_ms + notes.at(-1).duration_ms;
  const count = Math.ceil(length / bar - 1e-8);
  if (count < 1 || length > 600000) throw Error("Select a shorter guide");
  const k = keyFor(notes, key),
    { sequence, chords } = harmony(notes, count, bar, k, style);
  const sections = [],
    chart = [],
    parts = [];
  const addPart = (id, name, program, channel) => {
    const p = { id, name, program, percussion: channel === 9, notes: [], source_model: "mta-arranger-1" };
    parts.push(p);
    return p;
  };
  const melody = addPart("lead", "Lead · " + style, 53, 0),
    low = addPart("bass", "Bass · " + style, bass, 1),
    piano = addPart("keys", "Keys · " + style, keys, 2),
    drums = addPart("drums", "Drums · " + style, 0, 9),
    hits = addPart("accent", "Accents · " + style, accent, 3);
  const sizes = { none: 0, unison: 2, pop: 2, harmony: 3, gospel: 4, canon: 2, jazz: 4 };
  if (!Object.hasOwn(sizes, choir)) throw Error("Invalid choir");
  const voices = Array.from({ length: sizes[choir] }, (_, i) =>
    addPart("choir" + i, choir + " · " + (i + 1), 52, 4 + i),
  );
  const choirLyrics = Object.fromEntries(voices.map((v) => [v.id, []]));
  const put = (part, pitch, start_ms, duration_ms, velocity, channel) =>
    part.notes.push({ pitch, start_ms, duration_ms, velocity, channel, origin: "generated" });
  const phraseBars = count < 4 ? Math.ceil(4 / count) * count : count;
  const plan =
    form === "develop"
      ? [
          ["Intro", 2, 0.52],
          ["Verse", phraseBars, 0.68],
          ["Chorus", phraseBars, 1],
          ["Verse 2", phraseBars, 0.77],
          ["Chorus 2", phraseBars, 1],
          ["Bridge", Math.min(4, phraseBars), 0.65],
          ["Final chorus", phraseBars, 1],
          ["Outro", 2, 0.55],
        ]
      : [["Guide", count, 1]];
  if (
    plan.reduce((s, item) => s + item[1], 0) * bar > 600000 ||
    notes.length * (form === "develop" ? (5 * phraseBars) / count : 1) > 10000
  )
    throw Error(
      "Use the original form or select a shorter motif / Usa la forma originale o una frase più breve",
    );
  const leadLyrics = [],
    repeats = [],
    lastVoice = [],
    previousKeys = [];
  for (const [name, bars, energy] of plan) {
    const start = chart.length,
      active = !["Intro", "Outro", "Bridge"].includes(name);
    sections.push({ name, start_ms: start * bar, bars });
    for (let j = 0; j < bars; j++) {
      let chord = sequence[j % count];
      if (!active)
        chord = chords[name === "Intro" ? [0, 4][j] : name === "Outro" ? [4, 0][j] : [5, 3, 1, 4][j]];
      chart.push(chord);
    }
    if (active)
      for (let rep = 0; rep < bars; rep += count) {
        const offset = (start + rep) * bar;
        repeats.push(offset);
        notes.forEach((n, index) => {
          const t = offset + n.start_ms,
            chord = chart[Math.min(chart.length - 1, Math.floor(t / bar + 1e-9))];
          put(melody, n.pitch, t, n.duration_ms, n.velocity, 0);
          leadLyrics.push(lyrics?.[index] || "la");
          if (energy < 0.9 && choir !== "harmony" && choir !== "canon") return;
          if (choir === "gospel" && index % 4 === 0 && notes.length > 2) return;
          // Reserve an actual chord tone for every higher singer before
          // choosing the next pitch. Chord tones are not equally spaced.
          let floor = 40,
            ceiling = 84;
          const limits = [],
            pitched = voices.length && !["canon", "unison"].includes(choir);
          let pcs = chord.pcs;
          if (pitched) {
            if (choir === "jazz") pcs = [...pcs, mod(chord.root + 2)];
            const alternatives = pcs.filter((p) => p !== mod(n.pitch));
            if (alternatives.length >= 3) pcs = alternatives;
            for (let i = voices.length - 1; i >= 0; i--) {
              limits[i] = nearest(pcs, ceiling, floor, ceiling);
              ceiling = limits[i] - 2;
            }
          }
          voices.forEach((part, i) => {
            const stop = (start + bars) * bar;
            // Keep both entries audible even for a short phrase with a pickup.
            const delay = Math.min(beat * 2, (bars * bar - notes[0].start_ms) / 3);
            const at = t + (choir === "canon" ? (i + 1) * delay : 0);
            if (stop - at < 1) return;
            let pitch = n.pitch;
            if (pitched) {
              const center = Math.max(46, Math.min(62, n.pitch - 9)) + i * 5;
              const target = lastVoice[i] === undefined ? center : 0.55 * lastVoice[i] + 0.45 * center;
              pitch = nearest(pcs, target, floor, limits[i]);
              floor = pitch + 2;
              lastVoice[i] = pitch;
            }
            const words = choirLyrics[part.id];
            words.push(lyrics?.[index] === "+" && !words.length ? "la" : lyrics?.[index] || "la");
            put(part, pitch, at, Math.min(n.duration_ms, stop - at), choir === "gospel" ? 84 : 64, 4 + i);
          });
        });
      }
    for (let j = 0; j < bars; j++) {
      const idx = start + j,
        t = idx * bar,
        ch = chart[idx],
        ending = name === "Outro" && j === bars - 1;
      const at = (s) => t + beat * (Math.floor(s / 4) + [0, swing / 2, swing, (1 + swing) / 2][s % 4]);
      const vel = (v) => Math.round(v * energy);
      const walk = ["jazz", "blues", "ska", "country", "gospel"].includes(style);
      const pulses = ending ? [0] : bline;
      pulses.forEach((step, i) => {
        const degree = walk ? i % ch.pcs.length : i % 3 === 2 ? 2 : 0;
        const pitch = nearest([ch.pcs[degree]], degree === 0 ? 39 : 45, 30, 54);
        put(
          low,
          pitch,
          at(step),
          (ending ? bar : at(pulses[i + 1] ?? 16) - at(step)) * (walk ? 0.9 : 0.73),
          vel(100 - (i % 2) * 13),
          1,
        );
      });
      const voicing = keyboardVoicing(ch.pcs, previousKeys);
      previousKeys.splice(0, previousKeys.length, ...voicing);
      const stabs = ending ? [0] : energy < 0.7 ? [0, 8] : comp;
      stabs.forEach((step, i) =>
        voicing.forEach((p) =>
          put(
            piano,
            p,
            at(step),
            (at(stabs[i + 1] ?? 16) - at(step)) *
              (["lounge", "orchestral", "synthwave", "drum-and-bass"].includes(style) || ending
                ? 0.94
                : 0.65),
            vel(75),
            2,
          ),
        ),
      );
      if (energy > 0.9 || !active)
        for (const p of voicing.slice(-2)) put(hits, p + 12, at(ending ? 0 : 12), beat * 0.8, vel(64), 3);
      for (const step of ending ? [0] : kick) put(drums, 36, at(step), 85, vel(110), 9);
      if (!ending) {
        for (const step of snare)
          put(
            drums,
            ["house", "dance", "trap", "techno", "disco", "gospel"].includes(style) ? 39 : 38,
            at(step),
            90,
            vel(95),
            9,
          );
        for (
          let s = 0;
          s < 16;
          s += ["funky", "trap", "drum-and-bass", "afrobeat", "samba"].includes(style) ? 1 : 2
        )
          put(
            drums,
            style === "orchestral"
              ? 49
              : ["jazz", "fusion"].includes(style)
                ? 51
                : s % 4 === 2 && style === "house"
                  ? 46
                  : 42,
            at(s),
            55,
            vel(s % 4 === 0 ? 65 : 46),
            9,
          );
        if (j === bars - 1 && form === "develop")
          for (const s of [14, 15]) put(drums, 47, at(s), 80, vel(85), 9);
      }
    }
  }
  const result = parts.filter((p) => p.notes.length);
  for (const part of result) {
    for (const note of part.notes) {
      if (part.percussion) note.duration_ms = Math.min(note.duration_ms, chart.length * bar - note.start_ms);
    }
    part.notes.sort((a, b) => a.start_ms - b.start_ms || a.pitch - b.pitch);
  }
  return {
    parts: result,
    sections,
    chart: chart.map((c) => c.name),
    bar,
    bpm,
    key: k.name,
    leadLyrics,
    choirLyrics,
    repeats,
    length,
    duration: chart.length * bar,
  };
}

function midiFile(song) {
  const u32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255],
    u16 = (n) => [(n >>> 8) & 255, n & 255];
  const chars = (s) => Array.from(s, (c) => (c.codePointAt(0) <= 255 ? c.charCodeAt(0) : 63));
  function vlq(n) {
    const data = [n & 127];
    while ((n >>>= 7)) data.unshift(128 | (n & 127));
    return data;
  }
  const time = (ms) => Math.round((ms * 1920) / song.bar);
  const bytes = [...chars("MThd"), ...u32(6), 0, 1, ...u16(song.parts.length + 1), ...u16(480)];
  function track(events) {
    let last = 0;
    const data = [];
    events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [tick, , message] of events) {
      data.push(...vlq(tick - last), ...message);
      last = tick;
    }
    data.push(...vlq(Math.max(0, time(song.duration) - last)), 255, 47, 0);
    bytes.push(...chars("MTrk"), ...u32(data.length));
    for (const value of data) bytes.push(value);
  }
  const text = (ms, type, value) => {
    const a = chars(value);
    return [time(ms), 1, [255, type, ...vlq(a.length), ...a]];
  };
  track([
    [0, 0, [255, 81, 3, ...u32(Math.round(60000000 / song.bpm)).slice(1)]],
    [0, 0, [255, 88, 4, 4, 2, 24, 8]],
    ...song.sections.map((s) => text(s.start_ms, 6, s.name)),
    ...song.chart.map((c, i) => text(i * song.bar, 1, c)),
  ]);
  for (const p of song.parts) {
    const events = [text(0, 3, p.name)];
    if (!p.percussion) events.push([0, 1, [192 | p.notes[0].channel, p.program]]);
    p.notes.forEach((n, i) => {
      const at = time(n.start_ms);
      if (p.id === "lead") events.push(text(n.start_ms, 5, song.leadLyrics[i]));
      events.push(
        [at, 2, [144 | n.channel, n.pitch, n.velocity]],
        [Math.max(at + 1, time(n.start_ms + n.duration_ms)), 0, [128 | n.channel, n.pitch, 0]],
      );
    });
    track(events);
  }
  return new Uint8Array(bytes);
}
// Dry, local audition. Preserve the input waveform only when its notes are unchanged.
function audition(song, audio, preview = false) {
  const sr = 24000,
    size = Math.ceil(((preview ? 24000 : song.duration) * sr) / 1000),
    mix = new Float32Array(size);
  const tau = 2 * Math.PI;
  let seed = 119;
  for (const part of song.parts) {
    if (part.id === "lead" && audio) continue;
    for (const n of part.notes) {
      const idx = Math.round((n.start_ms * sr) / 1000),
        samples = Math.min(size - idx, Math.round((n.duration_ms * sr) / 1000));
      const freq = 440 * 2 ** ((n.pitch - 69) / 12),
        inc = (tau * freq) / sr;
      const gain = n.velocity / 127;
      const choir = part.id.startsWith("choir");
      for (let i = 0; i < samples; i++) {
        const t = i / sr,
          x = i * inc;
        const fade = Math.min(1, i / 96, (samples - i) / 160);
        let value;
        if (part.percussion) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const noise = seed / 2147483648 - 1;
          value =
            n.pitch === 36
              ? 0.6 * Math.sin(tau * (49 * t + 2.7 * (1 - Math.exp(-45 * t)))) * Math.exp(-25 * t)
              : n.pitch === 47
                ? 0.35 * Math.sin(138 * tau * t) * Math.exp(-24 * t)
                : noise * (n.pitch === 38 || n.pitch === 39 ? 0.5 : 0.23) * Math.exp(-45 * t);
        } else if (part.id === "bass")
          value = 0.34 * (Math.sin(x) + 0.3 * Math.sin(x * 2)) * Math.exp(-2 * t);
        else if (part.id === "keys" || part.id === "accent")
          value = 0.13 * (Math.sin(x + 0.55 * Math.sin(x * 2)) + 0.23 * Math.sin(x * 3)) * Math.exp(-3.2 * t);
        else {
          const y = x + 0.11 * Math.sin(5.2 * tau * t);
          value =
            (choir ? 0.105 : 0.29) *
            (Math.sin(y) + 0.55 * Math.sin(2 * y) + 0.35 * Math.sin(3 * y) + 0.15 * Math.sin(5 * y));
        }
        mix[idx + i] += value * fade * gain;
      }
    }
  }
  if (audio)
    for (const ms of song.repeats) {
      const offset = Math.round((ms * sr) / 1000);
      const length = Math.min(audio.length, Math.ceil((song.length * sr) / 1000) + 480, size - offset);
      for (let i = 0; i < length; i++) mix[offset + i] += audio[i] * Math.min(1, (length - i) / 180);
    }
  if (preview) {
    const cycle = Math.max(1, Math.round((song.duration * sr) / 1000));
    for (let i = cycle; i < size; i++) mix[i] = mix[i % cycle];
    for (let i = 0; i < 2400; i++) mix[size - i - 1] *= i / 2400;
  }
  const out = new ArrayBuffer(44 + size * 2),
    view = new DataView(out);
  const str = (i, s) => [...s].forEach((c, j) => view.setUint8(i + j, c.charCodeAt(0)));
  const n32 = (i, n) => view.setUint32(i, n, true),
    n16 = (i, n) => view.setUint16(i, n, true);
  str(0, "RIFF");
  n32(4, 36 + size * 2);
  str(8, "WAVEfmt ");
  n32(16, 16);
  n16(20, 1);
  n16(22, 1);
  n32(24, sr);
  n32(28, sr * 2);
  n16(32, 2);
  n16(34, 16);
  str(36, "data");
  n32(40, size * 2);
  let peak = 0.85;
  for (const sample of mix) peak = Math.max(peak, Math.abs(sample));
  for (let i = 0; i < size; i++) n16(44 + 2 * i, Math.round((32000 * mix[i]) / peak));
  return out;
}
if (typeof module !== "undefined") module.exports = { detect, develop, midiFile, audition, styles };
else
  self.onmessage = ({ data }) => {
    try {
      if (data.task === "detect") return self.postMessage({ notes: detect(data.samples) });
      if (data.task === "score") return self.postMessage(develop(data));
      if (data.task === "preview") {
        const song = develop(data),
          wav = audition(song, data.audio, true);
        return self.postMessage({ wav, looped: song.duration < 24000 }, [wav]);
      }
      const song = develop(data),
        midi = midiFile(song),
        wav = audition(song, data.audio);
      self.postMessage({ song, midi, wav }, [midi.buffer, wav]);
    } catch (e) {
      self.postMessage({ error: e.message });
    }
  };
