"use strict";
const assert = require("node:assert/strict");
const { develop, audition, midiFile, styles } = require("../app/static/vocal_arranger.js");
const { instruments, parseChords } = require("../app/static/vocal_solos.js");
const { toto, genesis } = require("../app/static/arranger_artists.json");
// Synthetic notes. No excerpts or external samples.
const tone = { pitch: 60, start_ms: 0, duration_ms: 890, velocity: 85 };
const base = {
  notes: [tone],
  style: "ballad",
  bpm: 120,
  choir: "none",
  form: "blocks",
  key: "C",
  reference: toto,
};
const verse = { kind: "verse", lead: true, energy: 85, units: 1, choir: false, duet: "off" };
const option = (program = 66, mode = "auto", variation = 1) => ({ program, mode, variation });
const solo = { ...verse, lead: false, kind: "solo", solo: option(), units: 4 };
const run = (block, options = {}) => develop({ ...base, blocks: [verse, block], ...options });
const part = (song, id = "solo1") => song.parts.find((p) => p.id === id);
const line = (song) => part(song).notes;
const programs = Object.keys(instruments).map(Number);
assert.equal(programs.length, 33);
let generated = 0;
for (const program of programs) {
  const [, , low, high] = instruments[program];
  for (const style of Object.keys(styles)) {
    const song = run({ ...solo, style, solo: option(program) });
    assert.equal(song.sections[1].method, "auto");
    assert.equal(part(song).program, program >= 128 ? 0 : program);
    assert.ok(line(song).length > 1);
    assert.equal(part(song).percussion, program >= 128);
    parseChords(song.chart.join(" "));
    for (const n of line(song)) {
      assert.ok(n.start_ms >= 2000 && n.start_ms + n.duration_ms <= 10000.01);
      assert.ok(Number.isInteger(n.pitch) && n.velocity >= 1 && n.velocity <= 127);
      assert.equal(n.channel, program >= 128 ? 9 : 11);
      if (program < 128) assert.ok(n.pitch >= low && n.pitch <= high);
    }
    generated++;
  }
}
const a = run(solo);
assert.deepEqual(a, run(solo));
for (const other of [
  run({ ...solo, style: "arena-rock" }),
  run(solo, { reference: genesis }),
  run(solo, { reference: null }),
  run({ ...solo, solo: option(66, "auto", 2) }),
]) {
  assert.notDeepEqual(line(a), line(other));
  assert.deepEqual(part(a, "lead"), part(other, "lead"));
  assert.notDeepEqual(midiFile(a), midiFile(other));
}
const local = run({ ...solo, style: "arena-rock" }, { reference: { ...toto, mode: "palette" } });
assert.notDeepEqual(line(local), line(a));
assert.notDeepEqual(Buffer.from(audition(local, null, true)), Buffer.from(audition(a, null, true)));
assert.equal(audition(local, null, true).byteLength, 44 + 24 * 24000 * 2);
const custom = run({ ...solo, solo: option(29, "guide"), guide: [[69, 0, 275, 93]] });
assert.deepEqual(
  line(custom).map((n) => n.pitch),
  [69, 69, 69, 69],
);
assert.equal(custom.sections[1].method, "guide");
for (const mode of ["pattern", "motif", "improv"]) {
  const song = run({ ...solo, solo: option(66, mode) });
  assert.equal(song.sections[1].method, mode);
  assert.ok(line(song).length);
}
const fill = { ...verse, solo: option(16), guide: [[72, 0, 625, 88]], units: 4 };
const filled = run(fill);
assert.equal(filled.sections[1].method, "auto");
assert.equal(part(filled, "lead").notes[1].pitch, 72);
assert.ok(line(filled).every((n) => n.start_ms % 2000 >= 1000));
const busy = run({ ...fill, guide: [[72, 0, 2000, 89]] });
assert.equal(busy.sections[1].method, "fallback");
assert.ok(line(busy).length);
const roles = ["intro", "verse", "pre", "chorus", "bridge", "break", "instrumental", "solo", "outro"];
const changes = ["F#m7b5", "Bb7", "Abmaj7", "Gm9", "D6", "E9", "Csus2", "C#dim", "Gadd9"];
const blocks = roles.map((kind, i) => ({
  ...(kind === "solo" ? solo : verse),
  kind,
  units: 2,
  chords: changes[i],
}));
const manual = develop({ ...base, blocks });
assert.deepEqual(
  manual.chart,
  changes.flatMap((c) => [c, c]),
);
assert.deepEqual(manual.chart, develop({ ...base, blocks, style: "jazz", reference: genesis }).chart);
assert.ok(new Set(roles.map((kind) => run({ ...verse, units: 4, kind }).chart.join(" "))).size > 1);
assert.notDeepEqual(a.chart, run(solo, { reference: genesis }).chart);
assert.notDeepEqual(a.chart, run({ ...solo, style: "jazz" }).chart);
assert.notDeepEqual(filled.chart, run({ ...fill, guide: [[71, 0, 1780, 82]] }).chart);
const manualA = run({ ...solo, chords: "Dm7 | G7" }),
  manualB = run({ ...solo, chords: "F#" });
assert.deepEqual(manualA.chart.slice(1), ["Dm7", "G7", "Dm7", "G7"]);
for (const id of ["bass", "keys", "solo1"])
  assert.notDeepEqual(part(manualA, id).notes, part(manualB, id).notes);
const isolated = run({ ...solo, chords: "Dm7 | G7" }, { section: 1 });
const timed = (notes, offset) => notes.map((n) => ({ ...n, start_ms: (n.start_ms - offset).toFixed(6) }));
assert.deepEqual(timed(line(isolated), 0), timed(line(manualA), 2000));
for (const invalid of [
  { ...solo, chords: "H7" },
  { ...solo, chords: "D D D D D" },
  { ...solo, solo: option(66, "guide") },
  { ...solo, solo: option(12) },
  { ...fill, solo: option(66, "guide") },
  {
    ...fill,
    guide: [
      [60, 0, 300, 90],
      [64, 100, 200, 99],
    ],
  },
])
  assert.throws(() => run(invalid));
console.log(JSON.stringify({ generated, programs }));
