/* Local score development from a supplied monophonic guide. Statistical models fit in memory without remote calls. */
"use strict";
if (typeof importScripts === "function") importScripts("/static/vocal_solos.js?v=1");
const solos = typeof module !== "undefined" ? require("./vocal_solos.js") : MtaSolos;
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
  "progressive-rock": [34, 16, 30, [0, 3, 6, 10, 13], [4, 12], [0, 3, 6, 8, 11, 14], [0, 3, 6, 10, 13], 0.5],
  ballad: [33, 0, 48, [0, 10], [4, 12], [0, 8, 14], [0, 6, 8, 12], 0.51],
  "60s": [32, 26, 16, [0, 8, 10], [4, 12], [0, 4, 8, 10, 12], [2, 6, 10, 14], 0.56],
  "70s": [33, 4, 48, [0, 4, 8, 12], [4, 12], [0, 3, 6, 8, 11, 14], [2, 4, 7, 10, 12, 15], 0.52],
  "80s": [38, 88, 81, [0, 6, 8, 14], [4, 12], [0, 2, 6, 8, 10, 14], [0, 6, 10, 12], 0.5],
  "90s": [39, 4, 89, [0, 3, 9, 10], [4, 12], [0, 3, 7, 10, 14], [0, 3, 8, 11], 0.57],
  "power-ballad": [33, 0, 49, [0, 6, 8, 11], [4, 12], [0, 6, 8, 12], [0, 4, 6, 8, 12, 14], 0.51],
  "pop-rnb": [35, 4, 48, [0, 3, 7, 10, 14], [4, 12], [0, 3, 7, 10, 13], [0, 3, 6, 11, 14], 0.58],
  "funk-pop": [38, 7, 61, [0, 3, 6, 8, 11, 14], [4, 12], [0, 3, 5, 7, 8, 11, 14], [1, 3, 6, 9, 11, 14], 0.52],
  "soul-funk": [36, 4, 61, [0, 3, 8, 10, 13], [4, 12], [0, 3, 6, 7, 10, 13, 15], [2, 5, 7, 10, 13, 15], 0.55],
  "symphonic-rock": [34, 19, 48, [0, 6, 9, 14], [4, 12], [0, 3, 6, 9, 12], [0, 6, 8, 11, 14], 0.5],
  "space-rock": [33, 89, 29, [0, 9], [4, 12], [0, 6, 8, 14], [0, 8], 0.53],
  "new-wave": [34, 81, 27, [0, 4, 8, 11, 14], [4, 12], [0, 2, 4, 6, 8, 11, 14], [0, 3, 6, 8, 12], 0.5],
  "quiet-storm": [35, 4, 65, [0, 7, 10], [4, 12], [0, 7, 10, 14], [0, 6, 11], 0.59],
  "adult-contemporary": [33, 0, 65, [0, 6, 8, 14], [4, 12], [0, 6, 8, 10, 14], [0, 6, 8, 14], 0.52],
  "arena-rock": [
    34,
    29,
    30,
    [0, 2, 6, 8, 10, 14],
    [4, 12],
    [0, 2, 4, 6, 8, 10, 12, 14],
    [0, 4, 6, 8, 12],
    0.5,
  ],
  "2000s": [38, 27, 80, [0, 3, 8, 11], [4, 12], [0, 3, 6, 8, 11], [0, 3, 6, 8, 11, 14], 0.52],
  "2010s": [39, 0, 81, [0, 4, 8, 12], [4, 12], [0, 6, 8, 14], [0, 3, 6, 8, 11, 14], 0.5],
  "2020s": [39, 89, 27, [0, 5, 7, 11, 14], [4, 12], [0, 5, 7, 11, 14], [0, 5, 8, 14], 0.54],
  "latin-pop": [33, 24, 61, [0, 6, 8, 14], [3, 7, 11, 15], [0, 6, 8, 11, 14], [0, 3, 6, 10, 12, 14], 0.51],
  reggaeton: [39, 25, 81, [0, 4, 8, 12], [3, 6, 11, 14], [0, 3, 6, 8, 11, 14], [2, 6, 10, 14], 0.5],
  "italian-pop": [33, 0, 48, [0, 6, 8, 10], [4, 12], [0, 4, 8, 14], [0, 3, 6, 8, 12], 0.52],
  "modern-pop": [38, 4, 88, [0, 4, 7, 10, 12], [4, 12], [0, 3, 7, 10, 12, 15], [0, 3, 6, 10, 14], 0.5],
  "urban-rnb": [39, 4, 91, [0, 3, 7, 10, 15], [4, 12], [0, 3, 7, 10, 15], [0, 3, 7, 11], 0.6],
};
// Generic production choices. No artist identifiers or recordings are needed by the worker.
// Keys, accents, gate, dynamics, accent positions (sixteenths).
const textures = {
  ambient: [89, 29, 0.97, 0.8, [0]],
  organ: [16, 48, 0.85, 0.96, [0, 10]],
  drive: [29, 30, 0.76, 1.08, [0, 6, 12]],
  sync: [7, 27, 0.42, 0.99, [3, 7, 14]],
  guitar: [27, 26, 0.6, 0.95, [2, 6, 10, 14]],
  acoustic: [24, 25, 0.86, 0.78, [0, 8]],
  piano: [0, 48, 0.91, 0.93, [6, 12]],
  lush: [4, 49, 0.97, 0.84, [0, 11]],
  electro: [81, 88, 0.58, 0.98, [0, 3, 8, 11]],
  brass: [4, 61, 0.54, 1.03, [3, 6, 11, 14]],
  strings: [48, 40, 0.98, 0.89, [0, 12]],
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
// Section-specific hidden Markov model. Fit the seven transition rows to
// this melody with regularised forward/backward counts, then decode with Viterbi.
function harmony(notes, bars, bar, key, style, role, reference, period, active, cues = [], revision = 0) {
  const color = reference?.character;
  const jazz = ["jazz", "latin-jazz", "fusion", "bossa-nova", "neo-soul", "lounge", "quiet-storm"].includes(
    style,
  );
  const extended =
    jazz ||
    [
      "soul",
      "funky",
      "lofi",
      "gospel",
      "soul-funk",
      "pop-rnb",
      "urban-rnb",
      "90s",
      "adult-contemporary",
    ].includes(style) ||
    ["lush", "brass", "organ"].includes(color);
  const chords = key.scale.map((root, i) => {
    const pcs = [0, 2, 4, 6].map((k) => key.scale[(i + k) % 7]);
    if (i === 4 && key.minor) pcs[1] = mod(root + 4);
    const dim = mod(pcs[2] - root) === 6,
      minor = mod(pcs[1] - root) === 3;
    const blues = style === "blues" && !minor && [0, 3, 4].includes(i);
    if (blues) pcs[3] = mod(root + 10);
    if (!extended && !blues && i !== 4) pcs.pop();
    let quality = dim ? "dim" : minor ? "m" : "";
    if (pcs.length === 4) quality = dim ? "m7b5" : minor ? "m7" : mod(pcs[3] - root) === 11 ? "maj7" : "7";
    else if (!minor && !dim && ["ambient", "sync", "piano"].includes(color) && [0, 3].includes(i)) {
      pcs.push(mod(root + 2));
      quality = "add9";
    }
    return { root, pcs, name: names[root] + quality };
  });
  const functional = [
    [1, 3, 4, 5],
    [4, 6],
    [3, 5],
    [1, 4, 0],
    [0, 5],
    [1, 3, 4],
    [0, 2],
  ];
  const normalise = (a) => {
    const sum = a.reduce((s, n) => s + n, 0);
    return a.map((v) => v / sum);
  };
  const tonic = role === "chorus" || role === "outro";
  const opening =
    {
      intro: 0,
      verse: 5,
      chorus: 0,
      pre: 1,
      bridge: 3,
      break: 5,
      solo: 1,
      instrumental: 3,
      outro: 4,
      guide: 0,
    }[role] ?? 0;
  const ending = cues.includes("close")
    ? 0
    : cues.includes("open")
      ? 4
      : ["pre", "bridge", "break", "intro", "instrumental", "solo"].includes(role)
        ? 4
        : 0;
  const fav = {
    ambient: 3,
    organ: 1,
    drive: 4,
    sync: 5,
    guitar: 3,
    acoustic: 0,
    piano: 5,
    lush: 1,
    electro: 5,
    brass: 4,
    strings: 3,
  }[color];
  const sparse = ["ballad", "space-rock", "orchestral", "power-ballad"].includes(style);
  const rock = style.endsWith("rock");
  const groove = styles[style][6];
  const offbeat = groove.filter((x) => x % 4 !== 0).length / groove.length;
  const prior = chords.map((_, i) =>
    chords.map((_, j) => {
      let w = functional[i].includes(j) ? 2.6 : i === j ? (sparse ? 1.8 : 0.6) : 0.85;
      if (rock && [0, 3, 4].includes(j)) w *= 1.6;
      if (i === j) w *= 1 + offbeat * 0.7;
      if (j === fav) w *= 1.5;
      if ((i === 4 && j === 0) || (jazz && i === 1 && j === 4)) w *= 1.9;
      if (j === 6) w *= 0.36;
      if (tonic && j === 0) w *= 1.4;
      return w;
    }),
  );
  const counts = Array.from({ length: period }, () => new Float64Array(12));
  for (const n of notes) {
    const end = Math.min(n.start_ms + n.duration_ms, period * bar);
    for (let i = Math.floor(n.start_ms / bar); i < period && i * bar < end; i++)
      counts[i][mod(n.pitch)] += (Math.min(end, (i + 1) * bar) - Math.max(n.start_ms, i * bar)) / bar;
  }
  const obs = Array.from({ length: bars }, (_, b) =>
    chords.map((c, i) => {
      let score = 0;
      for (let pc = 0; pc < 12; pc++) {
        const n = c.pcs.indexOf(pc);
        score +=
          counts[b % period][pc] * (active ? 1 : 0.33) * (n < 0 ? -7 : n === 3 ? -1.5 : n === 0 ? 0.35 : 0);
      }
      if (revision && i === (revision * 5 + b * 3) % 6) score += 1.35;
      if (b === bars - 1 && i === ending && (cues.includes("open") || cues.includes("close"))) score += 4;
      if (!b && i === opening) score += 1.75;
      if (b === bars - 1 && i === ending) score += 1.95;
      if (b === bars - 2 && i === (ending === 0 ? 4 : 1)) score += 1.1;
      if (i === fav) score += 0.37;
      if (i === 6) score -= 1.1;
      if (style === "blues" && i === [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4][b % 12]) score += 2.6;
      return Math.exp(score);
    }),
  );
  const row = prior.map(normalise),
    f = [normalise(obs[0])],
    expected = prior.map((r) => r.map((v) => v * 0.55));
  for (let b = 1; b < bars; b++)
    f.push(normalise(obs[b].map((e, j) => e * f[b - 1].reduce((sum, v, i) => sum + v * row[i][j], 0))));
  let back = Array(7).fill(1);
  for (let b = bars - 1; b > 0; b--) {
    const post = row.map((r) => r.map((v, j) => v * obs[b][j] * back[j]));
    const mass = post.map((r) => r.reduce((a, v) => a + v, 0));
    const total = mass.reduce((sum, v, i) => sum + v * f[b - 1][i], 0);
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 7; j++) expected[i][j] += (f[b - 1][i] * post[i][j]) / total;
    back = normalise(mass);
  }
  const transition = expected.map((r) => normalise(r).map(Math.log));
  let scores = obs[0].map(Math.log);
  const parents = [];
  for (let b = 1; b < bars; b++) {
    const parent = [];
    scores = obs[b].map((e, j) => {
      const values = scores.map((v, i) => v + transition[i][j]),
        peak = Math.max(...values);
      parent.push(values.indexOf(peak));
      return peak + Math.log(e);
    });
    parents.push(parent);
  }
  let state = scores.indexOf(Math.max(...scores));
  const result = Array(bars);
  for (let b = bars - 1; b >= 0; b--) {
    result[b] = chords[state];
    if (b) state = parents[b - 1][state];
  }
  return result;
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
function develop({ notes, style, choir, bpm, key, form, lyrics, blocks, programs, section, reference }) {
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
  if (reference && (!Object.hasOwn(styles, reference.style) || !Object.hasOwn(textures, reference.character)))
    throw Error("Invalid reference");
  const texture = reference && textures[reference.character],
    influence = reference && reference.mode !== "palette" && styles[reference.style];
  const [bass, keys, accent] = styles[style];
  const custom = form === "blocks";
  const patch = (role, defaultPatch) => {
    const value = (custom && programs ? programs[role] : null) ?? defaultPatch;
    if (!Number.isInteger(value) || value < 0 || value > 127) throw Error("Invalid MIDI program");
    return value;
  };
  const beat = 60000 / bpm,
    bar = beat * 4,
    length = notes.at(-1).start_ms + notes.at(-1).duration_ms;
  const count = Math.ceil(length / bar - 1e-8);
  if (count < 1 || length > 600000) throw Error("Select a shorter guide");
  const k = keyFor(notes, key);

  const sections = [],
    chart = [],
    parts = [];
  const addPart = (id, name, program, channel) => {
    const p = { id, name, program, percussion: channel === 9, notes: [], source_model: "mta-arranger-1" };
    parts.push(p);
    return p;
  };
  const melody = addPart("lead", "Lead · " + style, 53, 0),
    low = addPart("bass", "Bass · " + style, patch("bass", influence ? influence[0] : bass), 1),
    piano = addPart("keys", "Keys · " + style, patch("keys", texture?.[0] ?? keys), 2),
    drums = addPart("drums", "Drums · " + style, 0, 9),
    hits = addPart("accent", "Accents · " + style, patch("accent", texture?.[1] ?? accent), 3);
  const sizes = { none: 0, unison: 2, pop: 2, harmony: 3, gospel: 4, canon: 2, jazz: 4 };
  if (!Object.hasOwn(sizes, choir)) throw Error("Invalid choir");
  const voices = Array.from({ length: sizes[choir] }, (_, i) =>
    addPart("choir" + i, choir + " · " + (i + 1), 52, 4 + i),
  );
  const choirLyrics = Object.fromEntries(voices.map((v) => [v.id, []]));
  const put = (part, pitch, start_ms, duration_ms, velocity, channel) =>
    part.notes.push({ pitch, start_ms, duration_ms, velocity, channel, origin: "generated" });
  const phraseBars = count < 4 ? Math.ceil(4 / count) * count : count;
  const names = {
    intro: "Intro",
    verse: "Verse",
    pre: "Pre-chorus",
    chorus: "Chorus",
    bridge: "Bridge",
    solo: "Instrumental",
    instrumental: "Instrumental",
    break: "Break",
    outro: "Outro",
  };
  if (
    custom &&
    (!Array.isArray(blocks) ||
      !blocks.length ||
      blocks.length > 24 ||
      blocks.some(
        (b) =>
          !b ||
          !Object.hasOwn(names, b.kind) ||
          !Number.isInteger(b.units) ||
          b.units < 1 ||
          b.units > 16 ||
          !Number.isInteger(b.energy) ||
          b.energy < 30 ||
          b.energy > 100 ||
          (b.tempo != null && (!Number.isInteger(b.tempo) || b.tempo < 40 || b.tempo > 240)) ||
          typeof b.lead !== "boolean" ||
          typeof b.choir !== "boolean" ||
          !["off", "harmony", "answer"].includes(b.duet) ||
          (b.style && !Object.hasOwn(styles, b.style)),
      ))
  )
    throw Error("Invalid blocks / Blocchi non validi");
  if (custom) {
    if (blocks.reduce((sum, b) => sum + (b.guide?.length || 0), 0) > 4096)
      throw Error("Max 4096 section guide notes");
  }
  const barFor = (b) => (60000 / (b?.tempo ?? bpm)) * solos.meterInfo(b?.meter).quarters;
  const guideCount = (b) => Math.ceil(length / (beat * solos.meterInfo(b?.meter).quarters) - 1e-8);
  const isolate = custom && Number.isInteger(section);
  const plan = custom
    ? blocks
        .map((b, i) => [
          names[b.kind],
          b.units * (b.lead && !b.guide?.length ? guideCount(b) : 1),
          b.energy / 100,
          b,
          i,
        ])
        .filter((_, i) => !isolate || i === section)
    : form === "develop"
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
  if (!plan.length || (custom && !isolate && !plan.some((row) => row[3].lead)))
    throw Error("Enable a lead block / Abilita la voce principale in almeno un blocco");
  const duet = plan.some((row) => row[3]?.lead && row[3].duet !== "off")
    ? addPart("duet", "Duet · " + style, 54, 8)
    : null;
  const duetLyrics = [];
  if (
    plan.reduce((s, item) => s + item[1] * barFor(item[3]), 0) > 600000 ||
    notes.length *
      (custom
        ? plan.reduce((sum, row) => sum + (row[3].lead && !row[3].guide?.length ? row[3].units : 0), 0)
        : form === "develop"
          ? (5 * phraseBars) / count
          : 1) >
      10000
  )
    throw Error(
      "Use the original form or select a shorter motif / Usa la forma originale o una frase più breve",
    );
  const leadLyrics = [],
    repeats = [],
    localRanges = [],
    lastVoice = [],
    previousKeys = [];
  const defaultStyle = style;
  const barStarts = [],
    barMeters = [];
  let elapsed = 0,
    quarters = 0;
  for (const [name, bars, energy, block, slot] of plan) {
    const tempo = block?.tempo ?? bpm,
      beat = 60000 / tempo,
      stretch = bpm / tempo;
    const guide =
      stretch === 1
        ? notes
        : notes.map((n) => ({ ...n, start_ms: n.start_ms * stretch, duration_ms: n.duration_ms * stretch }));
    const meter = solos.meterInfo(block?.meter),
      bar = barFor(block),
      count = guideCount(block);
    const startMs = elapsed;
    for (let i = 0; i < bars; i++) {
      barStarts.push(startMs + i * bar);
      barMeters.push(meter.name);
    }
    elapsed += bars * bar;
    const revision = block?.revision ?? 0,
      cues = solos.cues(block?.direction);
    const localWords = block?.words?.trim().split(/\s+/).filter(Boolean);
    let syllable = 0;
    const style = block?.style || defaultStyle;
    const [, , , kickPattern, snarePattern, bline, comp, ratio] = styles[style];
    const common = meter.name === "4/4";
    const kick = common ? kickPattern : meter.accents.filter((_, i) => i % 2 === 0);
    const snare = common ? snarePattern : meter.accents.filter((_, i) => i % 2 === 1);
    const swing = influence ? (3 * ratio + influence[7]) / 4 : ratio;
    const atStep = (s) =>
      common ? beat * (Math.floor(s / 4) + [0, swing / 2, swing, (1 + swing) / 2][s % 4]) : (s * bar) / 16;
    const progressive = ["progressive-rock", "symphonic-rock"].includes(style);
    const start = chart.length,
      active = block ? block.lead : !["Intro", "Outro", "Bridge"].includes(name);
    const solo = block?.solo;
    const fill = !!solo && block.kind !== "solo";
    const label = solo ? (fill ? name + " / Fill - " : "Solo - ") + solos.instruments[solo.program][0] : name;
    sections.push({
      name: label,
      start_ms: startMs,
      start_quarters: quarters,
      tempo,
      bars,
      meter: meter.name,
      cues,
      revision,
    });
    quarters += bars * meter.quarters;
    const dedicated = block ? solos.guideNotes(block, bars, bar, stretch) : [];
    let changes = solos.parseChords(block?.chords ?? "");
    if (changes.length > bars)
      throw Error(name + " · " + changes.length + " chords / accordi, " + bars + " bars / battute");
    const role =
      block?.kind ||
      name
        .toLowerCase()
        .replace(/^final /, "")
        .split(/[- ]/)[0];
    const localHarmony = dedicated.length > 0 && (!solo || solo.program < 128 || fill);
    if (!changes.length)
      changes = harmony(
        localHarmony ? dedicated : guide,
        bars,
        bar,
        k,
        style,
        role,
        reference,
        localHarmony ? bars : count,
        active || localHarmony,
        cues,
        revision,
      );
    for (let j = 0; j < bars; j++) chart.push(changes[j % changes.length]);
    if (solo) {
      const kit = solo.program >= 128,
        channel = kit ? 9 : 10 + (slot % 6);
      const part = addPart("solo" + slot, label + " · " + (slot + 1), kit ? 0 : solo.program, channel);
      sections.at(-1).method = solos.generate({
        role,
        reference,
        fill,
        leadActive: active,
        period: fill && dedicated.length ? bars : count,
        s:
          revision && solo.mode !== "guide"
            ? { ...solo, variation: 1 + ((solo.variation - 1 + revision) % 32) }
            : solo,
        bars,
        bar,
        atStep,
        guide: dedicated,
        notes: fill && dedicated.length ? dedicated : guide,
        chart: chart.slice(start),
        energy,
        style,
        nearest,
        put,
        part,
        channel,
        offset: startMs,
        accentSteps: Array.from(
          new Set([...comp, ...(texture?.[4] ?? []), ...(influence ? influence[6] : [])]),
        ),
      });
    }
    const phrase = dedicated.length ? dedicated : guide,
      span = dedicated.length ? bars : count;
    if (active && melody.notes.length + (phrase.length * bars) / span > 10000.00001)
      throw Error("Max 10000 lead notes / Massimo 10000 note solista");
    if (active && (dedicated.length || stretch !== 1)) localRanges.push([startMs, elapsed]);
    if (active)
      for (let rep = 0; rep < bars; rep += span) {
        const offset = startMs + rep * bar;
        if (!dedicated.length && stretch === 1) repeats.push(offset);
        phrase.forEach((n, index) => {
          const t = offset + n.start_ms,
            chord = chart[Math.min(chart.length - 1, start + Math.floor((t - startMs) / bar + 1e-9))];
          put(melody, n.pitch, t, n.duration_ms, n.velocity, 0);
          const word = localWords?.length
            ? localWords[syllable++ % localWords.length]
            : lyrics?.[index % notes.length];
          leadLyrics.push(word || "la");
          if (duet && block.duet !== "off") {
            const answer = block.duet === "answer";
            const at = t + (answer ? Math.min(beat, (span * bar - phrase[0].start_ms) / 3) : 0);
            const duration = Math.min(n.duration_ms, offset + span * bar - at);
            if (duration >= 1) {
              const alt = chart[
                Math.min(chart.length - 1, start + Math.floor((at - startMs) / bar + 1e-9))
              ].pcs.filter((p) => p !== mod(n.pitch));
              const pitch = nearest(alt, n.pitch + (answer ? 4 : -4), 40, 84);
              put(duet, pitch, at, duration, Math.round(88 * energy), 8);
              duetLyrics.push(word === "+" && !duetLyrics.length ? "la" : word || "la");
            }
          }
          if (block ? !block.choir : energy < 0.9 && choir !== "harmony" && choir !== "canon") return;
          if (choir === "gospel" && index % 4 === 0 && phrase.length > 2) return;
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
            const stop = elapsed;
            // Keep both entries audible even for a short phrase with a pickup.
            const delay = Math.min(beat * 2, (bars * bar - phrase[0].start_ms) / 3);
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
            words.push(word === "+" && !words.length ? "la" : word || "la");
            put(part, pitch, at, Math.min(n.duration_ms, stop - at), choir === "gospel" ? 84 : 64, 4 + i);
          });
        });
      }
    for (let j = 0; j < bars; j++) {
      const idx = start + j,
        t = barStarts[idx],
        ch = chart[idx],
        ending = (name === "Outro" || cues.includes("stop")) && j === bars - 1;
      const at = (s) => t + atStep(s);
      const phase = bars > 1 ? j / (bars - 1) : 0.5;
      const shape = cues.includes("rise")
        ? 0.55 + phase * 0.65
        : cues.includes("fade")
          ? 1.12 - phase * 0.65
          : 1;
      const light = cues.includes("light"),
        short = ending && cues.includes("stop");
      const pulsesFor = (pattern, comping = false) => {
        if (ending || light) return [0];
        let beats = common ? pattern : meter.accents;
        if (comping && cues.includes("offbeat")) beats = beats.map((s) => s + 1).filter((s) => s < 16);
        if (revision) {
          // Keep the downbeat stable, move the response inside this bar.
          const reply = 1 + ((revision * (comping ? 7 : 11) + j * 3) % 15);
          beats = Array.from(new Set([...beats, reply])).sort((a, b) => a - b);
        }
        return beats;
      };
      const lift = texture ? texture[3] * (name.includes("Chorus") ? 1.09 : 1) : 1;
      const vel = (v) => Math.min(127, Math.round(v * energy * lift * shape));
      const walk = ["jazz", "blues", "ska", "country", "gospel"].includes(style);
      const pulses = pulsesFor(
        ending
          ? [0]
          : progressive && j % 2
            ? [0, 2, 5, 8, 10, 13]
            : influence && j % 2
              ? influence[5]
              : bline,
      );
      if (fill || !solo || solo.program < 32 || solo.program > 39)
        pulses.forEach((step, i) => {
          const degree = walk ? i % ch.pcs.length : i % 3 === 2 ? 2 : 0;
          const pitch = nearest([ch.pcs[degree]], degree === 0 ? 39 : 45, 30, 54);
          put(
            low,
            pitch,
            at(step),
            (short ? beat / 2 : ending ? bar : at(pulses[i + 1] ?? 16) - at(step)) * (walk ? 0.9 : 0.73),
            vel(100 - (i % 2) * 13),
            1,
          );
        });
      const voicing = keyboardVoicing(ch.pcs, previousKeys);
      previousKeys.splice(0, previousKeys.length, ...voicing);
      const arpeggio = cues.includes("arp") && !ending;
      const stabs = arpeggio
        ? [0, 2, 4, 6, 8, 10, 12, 14]
        : pulsesFor(energy < 0.7 ? [0, 8] : influence && !(j % 2) ? influence[6] : comp, true);
      stabs.forEach((step, i) =>
        (arpeggio ? [voicing[(i + revision) % voicing.length]] : voicing).forEach((p) =>
          put(
            piano,
            p,
            at(step),
            (short ? beat / 2 : at(stabs[i + 1] ?? 16) - at(step)) *
              (texture?.[2] ??
                ([
                  "lounge",
                  "orchestral",
                  "synthwave",
                  "drum-and-bass",
                  "space-rock",
                  "ballad",
                  "power-ballad",
                ].includes(style) || ending
                  ? 0.94
                  : 0.65)),
            vel(75),
            2,
          ),
        ),
      );
      if (!solo && !light && !short && (energy > 0.9 || !active || (texture && energy >= 0.65)))
        for (const step of ending ? [0] : (texture?.[4] ?? [12]))
          for (const p of voicing.slice(-2))
            put(
              hits,
              p + 12,
              at(step),
              Math.min(beat * (texture ? 0.68 : 0.8), t + bar - at(step)),
              vel(64),
              3,
            );
      if (!fill && solo?.program === 128) continue;
      for (const step of ending || light ? [0] : kick) put(drums, 36, at(step), 85, vel(110), 9);
      if (!ending && !light) {
        for (const step of snare)
          put(
            drums,
            ["house", "dance", "trap", "techno", "disco", "gospel"].includes(style) ? 39 : 38,
            at(step),
            90,
            vel(95),
            9,
          );
        if (!common) {
          for (let i = 0; i < meter.n; i++)
            put(
              drums,
              42,
              at((i * 16) / meter.n),
              52,
              vel(meter.accents.includes((i * 16) / meter.n) ? 72 : 44),
              9,
            );
        } else
          for (
            let s = 0;
            s < 16;
            s += [
              "funky",
              "trap",
              "drum-and-bass",
              "afrobeat",
              "samba",
              "funk-pop",
              "soul-funk",
              "urban-rnb",
            ].includes(style)
              ? 1
              : 2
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
        if (j === bars - 1 && (form === "develop" || custom))
          for (const s of [14, 15]) put(drums, 47, at(s), 80, vel(85), 9);
      }
    }
  }
  // Kit fills and backing share MIDI channel 10. Let the fill own simultaneous hits.
  const kitHits = new Set(
    parts
      .filter((p) => p.percussion && p !== drums)
      .flatMap((p) => p.notes.map((n) => n.pitch + "@" + Math.round(n.start_ms))),
  );
  if (kitHits.size)
    drums.notes = drums.notes.filter((n) => !kitHits.has(n.pitch + "@" + Math.round(n.start_ms)));
  const result = parts.filter((p) => p.notes.length);
  if (
    result.reduce((sum, p) => sum + p.notes.length, 0) > 75000 ||
    result.some((p) => p.notes.length > 50000)
  )
    throw Error("Too many notes / Riduci il numero di note");
  for (const part of result) {
    for (const note of part.notes) {
      if (part.percussion) note.duration_ms = Math.min(note.duration_ms, elapsed - note.start_ms);
    }
    part.notes.sort((a, b) => a.start_ms - b.start_ms || a.pitch - b.pitch);
  }
  return {
    parts: result,
    sections,
    barStarts,
    barMeters,
    chart: chart.map((c) => c.name),
    bar,
    bpm,
    key: k.name,
    leadLyrics,
    choirLyrics: Object.fromEntries(Object.entries(choirLyrics).filter(([, words]) => words.length)),
    duetLyrics,
    repeats,
    localRanges,
    length,
    duration: elapsed,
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
  const time = (ms) => {
    const s = song.sections.findLast((x) => x.start_ms <= ms) ?? song.sections[0];
    return Math.round(480 * (s.start_quarters + ((ms - s.start_ms) * s.tempo) / 60000));
  };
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
    ...song.sections
      .filter((s, i) => !i || song.sections[i - 1].tempo !== s.tempo)
      .map((s) => [time(s.start_ms), 0, [255, 81, 3, ...u32(Math.round(60000000 / s.tempo)).slice(1)]]),
    ...song.sections
      .filter((s, i) => !i || s.meter !== song.sections[i - 1].meter)
      .map((s) => {
        const { n, d } = solos.meterInfo(s.meter);
        return [time(s.start_ms), 0, [255, 88, 4, n, Math.log2(d), d === 8 && n % 3 === 0 ? 36 : 24, 8]];
      }),
    ...song.sections.map((s) => text(s.start_ms, 6, s.name)),
    ...song.chart.map((c, i) => text(song.barStarts[i], 1, c)),
  ]);
  for (const p of song.parts) {
    const events = [text(0, 3, p.name)];
    if (!p.percussion)
      events.push([
        p.id.startsWith("solo") ? time(p.notes[0].start_ms) : 0,
        1,
        [192 | p.notes[0].channel, p.program],
      ]);
    p.notes.forEach((n, i) => {
      const at = time(n.start_ms);
      if (p.id === "lead") events.push(text(n.start_ms, 5, song.leadLyrics[i]));
      if (p.id === "duet") events.push(text(n.start_ms, 5, song.duetLyrics[i]));
      if (song.choirLyrics[p.id]) events.push(text(n.start_ms, 5, song.choirLyrics[p.id][i]));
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
    for (const n of part.notes) {
      if (
        part.id === "lead" &&
        audio &&
        !song.localRanges.some(([a, b]) => n.start_ms >= a && n.start_ms < b)
      )
        continue;
      const idx = Math.round((n.start_ms * sr) / 1000),
        samples = Math.min(size - idx, Math.round((n.duration_ms * sr) / 1000));
      const freq = 440 * 2 ** ((n.pitch - 69) / 12),
        inc = (tau * freq) / sr;
      const gain = n.velocity / 127;
      const choir = part.id.startsWith("choir");
      // Sketch GM families locally. The MIDI file carries the exact programs.
      const family = Math.floor(part.program / 8),
        brightness = 0.1 + (part.program % 8) * 0.045;
      const decay = [0, 1, 3, 4, 11, 12, 14, 15].includes(family) ? 3.4 : 0.65;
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
              : part.id.startsWith("solo")
                ? (0.32 * Math.sin((100 + (n.pitch - 35) * 9) * tau * t) +
                    noise * (n.pitch === 38 || n.pitch === 49 ? 0.46 : 0.19)) *
                  Math.exp(-24 * t)
                : n.pitch === 47
                  ? 0.35 * Math.sin(138 * tau * t) * Math.exp(-24 * t)
                  : noise * (n.pitch === 38 || n.pitch === 39 ? 0.5 : 0.23) * Math.exp(-45 * t);
        } else if (part.id.startsWith("solo")) {
          const wind = family === 7 || family === 8 || family === 9;
          const y = x + (wind || family === 5 ? 0.12 * Math.sin(5.4 * tau * t) : 0);
          const attack = wind ? Math.min(1, t * 26) : family === 2 ? Math.min(1, t * 90) : 1;
          const colour = 0.15 + brightness + (family === 3 ? 0.33 : 0);
          value =
            0.32 *
            attack *
            (Math.sin(y + colour * Math.sin(y * (1 + (family % 4)))) +
              (family === 2 ? 0.44 : brightness) * Math.sin(2 * y) +
              (family === 7 ? 0.4 : brightness / 2) * Math.sin(3 * y)) *
            Math.exp(-decay * t);
        } else if (part.id === "bass")
          value = 0.34 * (Math.sin(x) + brightness * Math.sin(x * (2 + (family % 3)))) * Math.exp(-decay * t);
        else if (part.id === "keys" || part.id === "accent")
          value =
            0.13 *
            (Math.sin(x + brightness * Math.sin(x * (1 + (family % 4)))) + 0.23 * Math.sin(x * 3)) *
            Math.exp(-decay * t);
        else {
          const y = x + 0.11 * Math.sin(5.2 * tau * t);
          value =
            (choir ? 0.105 : part.id === "duet" ? 0.18 : 0.29) *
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
        return self.postMessage(
          {
            wav,
            looped: song.duration < 24000,
            fallback: song.sections.some((s) => s.method === "fallback"),
          },
          [wav],
        );
      }
      const song = develop(data),
        midi = midiFile(song),
        wav = audition(song, data.audio);
      self.postMessage({ song, midi, wav }, [midi.buffer, wav]);
    } catch (e) {
      self.postMessage({ error: e.message });
    }
  };
