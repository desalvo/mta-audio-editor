const assert = require("node:assert/strict");
const { detect, develop, midiFile, audition, styles } = require("../app/static/vocal_arranger.js");
const samples = Float32Array.from({ length: 8000 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 8000));
const guide = detect(samples);
assert.equal(guide.length, 1);
assert.equal(guide[0].pitch, 57);
assert.throws(() => detect(new Float32Array(4000)));
const input = {
  notes: guide,
  style: "funky",
  key: "auto",
  bpm: 110,
  form: "develop",
  choir: "pop",
  lyrics: ["la"],
};
const patterns = new Set();
for (const style of Object.keys(styles)) {
  for (const choir of ["none", "pop", "gospel", "harmony", "canon", "jazz", "unison"]) {
    const song = develop({ ...input, style, choir });
    assert.equal(song.sections.length, 8);
    assert.equal(song.sections.at(-1).name, "Outro");
    assert.equal(song.parts[0].notes.length, song.repeats.length);
    for (const [i, n] of song.parts[0].notes.entries()) {
      assert.equal(n.pitch, guide[0].pitch);
      assert.equal(n.start_ms, song.repeats[i] + guide[0].start_ms);
      assert.equal(n.duration_ms, guide[0].duration_ms);
    }
    for (const p of song.parts) {
      assert.ok(p.notes.length);
      for (const n of p.notes) {
        assert.ok(n.start_ms >= 0 && n.start_ms + n.duration_ms <= song.duration + 1e-4);
        assert.ok(n.pitch >= 0 && n.pitch < 128 && n.velocity <= 127);
      }
    }
    const backing = song.parts.filter((p) => p.id.startsWith("choir"));
    assert.equal(
      backing.length,
      { none: 0, pop: 2, gospel: 4, harmony: 3, canon: 2, jazz: 4, unison: 2 }[choir],
    );
    for (const v of backing) assert.equal(song.choirLyrics[v.id].length, v.notes.length);
    if (choir === "unison") assert.ok(backing.every((p) => p.notes.every((n) => n.pitch === 57)));
    if (choir === "canon") assert.ok(backing[1].notes[0].start_ms > backing[0].notes[0].start_ms);
    if (choir === "jazz")
      assert.ok(backing.slice(1).every((p, i) => p.notes[0].pitch > backing[i].notes[0].pitch));
    patterns.add(
      JSON.stringify(
        song.parts.slice(1, 5).map((p) => [p.program, p.notes.map((n) => [n.pitch, n.start_ms])]),
      ),
    );
  }
}
assert.equal(patterns.size, 56);
const song = develop({ ...input, form: "keep", choir: "gospel" });
assert.equal(song.parts[0].notes.length, 1);
const wav = audition(song, null);
assert.equal(Buffer.from(wav).toString("ascii", 0, 4), "RIFF");
assert.ok(new Int16Array(wav, 44).some((x) => Math.abs(x) > 100));
assert.throws(() => develop({ ...input, notes: [...guide, ...guide] }));
assert.throws(() => develop({ ...input, bpm: 0 }));
process.stdout.write(
  JSON.stringify({ midi: Buffer.from(midiFile(song)).toString("base64"), parts: song.parts }),
);
const preview = audition(song, null, true);
assert.equal(preview.byteLength, 24 * 24000 * 2 + 44);
assert.ok(new Int16Array(preview, 44 + 21 * 24000 * 2).some((x) => Math.abs(x) > 100));

// Multiple repetitions with both triads and sevenths used to exhaust the key range.
for (const style of Object.keys(styles)) {
  for (const bpm of [50, 83, 93, 179, 240]) {
    const notes = Array.from({ length: 48 }, (_, j) => ({
      pitch: 36 + ((j * 7 + (bpm - 40)) % 45),
      start_ms: (j * 60000) / bpm,
      duration_ms: 54000 / bpm,
      velocity: 90,
    }));
    const long = develop({ ...input, notes, style, bpm, choir: "jazz" });
    assert.ok(long.parts.find((p) => p.id === "keys").notes.every((n) => n.pitch >= 48 && n.pitch <= 76));
    assert.ok(
      long.parts.every((p) =>
        p.notes.every((n) => n.duration_ms > 0 && n.start_ms + n.duration_ms <= long.duration + 1e-5),
      ),
    );
  }
}
const pickup = develop({
  ...input,
  notes: [{ ...guide[0], start_ms: 1600, duration_ms: 300 }],
  form: "keep",
  choir: "canon",
});
const echoes = pickup.parts.filter((p) => p.id.startsWith("choir"));
assert.equal(echoes.length, 2);
assert.ok(echoes[1].notes[0].start_ms > echoes[0].notes[0].start_ms);
const { flashScore } = require("../app/static/vocal_flash.js");
const held = develop({
  ...input,
  form: "keep",
  bpm: 120,
  notes: [{ pitch: 61, start_ms: 1500, duration_ms: 1000, velocity: 80 }],
});
const abc = flashScore(held);
assert.ok(abc.includes("L:1/32") && abc.includes("Q:1/4=120"));
assert.ok(abc.includes("z24^C8-|") && abc.includes("^C8z24|"));
assert.equal(abc.split("|").length - 1, 2);

// Optional longer waveform qualification. Keep the regular fixture fast on CI.
if (process.env.MTA_TEST_PREVIEWS === "1") {
  const renders = new Set();
  for (const style of Object.keys(styles)) {
    const take = develop({ ...input, style, form: "keep", choir: "jazz" });
    const data = audition(take, null, true);
    assert.equal(data.byteLength, 24 * 24000 * 2 + 44);
    const pcm = new Int16Array(data, 44);
    assert.ok(pcm.subarray(21 * 24000).some((x) => Math.abs(x) > 100));
    renders.add(require("node:crypto").createHash("sha256").update(Buffer.from(data)).digest("hex"));
  }
  assert.equal(renders.size, 56);
}

const block = { kind: "verse", lead: true, energy: 78, style: "", units: 2, choir: false, duet: "off" };
const blockSong = {
  ...input,
  form: "blocks",
  choir: "gospel",
  lyrics: ["lu"],
  programs: { bass: 35, keys: 10, accent: 40 },
  blocks: [
    { ...block, kind: "intro", lead: false, units: 5 },
    block,
    { ...block, kind: "chorus", style: "jazz", choir: true, duet: "answer", energy: 98 },
    { ...block, kind: "outro", lead: false, units: 3 },
  ],
};
const custom = develop(blockSong);
const part = (id) => custom.parts.find((p) => p.id === id);
assert.equal(custom.sections.length, 4);
assert.equal(custom.repeats.length, 4);
assert.equal(part("lead").notes[0].start_ms, 5 * custom.bar + guide[0].start_ms);
assert.equal(part("duet").notes.length, 2);
assert.ok(part("duet").notes[0].start_ms > part("lead").notes[2].start_ms);
assert.equal(part("duet").notes[0].channel, 8);
assert.equal(part("keys").program, 10);
assert.equal(part("bass").program, 35);
assert.deepEqual(custom.duetLyrics, ["lu", "lu"]);
assert.equal(custom.choirLyrics.choir0.length, 2);
assert.equal(develop({ ...blockSong, section: 0 }).repeats.length, 0);
assert.deepEqual(develop({ ...blockSong, section: 1 }).choirLyrics, {});
assert.ok(midiFile(custom).length > 300);
assert.notDeepEqual(
  audition(custom, null, true),
  audition(develop({ ...blockSong, programs: {} }), null, true),
);
assert.throws(() => develop({ ...blockSong, blocks: [] }));
assert.throws(() => develop({ ...blockSong, blocks: [{ ...block, lead: false }] }));
assert.throws(() => develop({ ...blockSong, blocks: [{ ...block, units: 17 }] }));
assert.throws(() => develop({ ...blockSong, programs: { bass: 128 } }));
assert.throws(() => develop({ ...blockSong, blocks: Array(25).fill(block) }));

const artists = require("../app/static/arranger_artists.json");
assert.equal(Object.keys(artists).length, 210);
const source = develop({ ...input, form: "keep", choir: "none" });
for (const { style, character, name } of Object.values(artists)) {
  const withReference = develop({ ...input, form: "keep", choir: "none", reference: { style, character } });
  assert.deepEqual(withReference.parts[0], source.parts[0]);
  assert.notDeepEqual(withReference.parts.slice(1), source.parts.slice(1));
  assert.ok(!JSON.stringify(withReference).includes(name));
  assert.ok(
    withReference.parts.every((p) =>
      p.notes.every(
        (n) =>
          n.duration_ms > 0 &&
          n.velocity <= 127 &&
          n.start_ms + n.duration_ms <= withReference.duration + 1e-4,
      ),
    ),
  );
}
assert.throws(() => develop({ ...input, reference: { style: "rock", character: "unknown" } }));
const manual = develop({ ...blockSong, reference: artists["pink-floyd"] });
assert.equal(manual.parts.find((p) => p.id === "keys").program, 10);
assert.equal(manual.parts.find((p) => p.id === "bass").program, 35);
