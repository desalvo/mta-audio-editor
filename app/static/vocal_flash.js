/* Local score interchange and song controls. No hosted provider. */
"use strict";
function flashScore(song) {
  const ticks = 32;
  const bars = song.chart.map(() => Array(ticks).fill(null));
  const lead = song.parts.find((p) => p.id === "lead");
  const quantize = (ms) => Math.round((ms * ticks) / song.bar);
  for (const n of lead.notes) {
    const from = quantize(n.start_ms),
      end = Math.max(from + 1, quantize(n.start_ms + n.duration_ms));
    if (end > bars.length * ticks) throw Error("ABC: note outside score");
    for (let i = from; i < end; i++) {
      const bar = bars[Math.floor(i / ticks)];
      if (bar[i % ticks]) throw Error("ABC: increase note spacing / distanzia le note");
      bar[i % ticks] = n;
    }
  }
  const pitch = (p) => {
    const token = ["=C", "^C", "=D", "^D", "=E", "=F", "^F", "=G", "^G", "=A", "^A", "=B"][p % 12],
      octave = Math.floor(p / 12) - 5;
    return token + (octave < 0 ? ",".repeat(-octave) : "'".repeat(octave));
  };
  const lines = [
    "X:1",
    "M:4/4",
    "L:1/32",
    "Q:1/4=" + Math.round(song.bpm),
    'V: Vocal clef=treble name="Vocal Melody"',
    "K:" + song.key,
  ];
  bars.forEach((bar, i) => {
    const section = song.sections.find((s) => quantize(s.start_ms) === i * ticks);
    if (section) lines.push("% " + section.name, "V: Vocal");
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
  return `<details class="vs-flash"><summary>ACE Music V1 Flash · ${T("Local song generation", "Generazione locale di brani")}</summary>
  <div class="vs-flash-grid">
  <label>${T("Source", "Origine")}<select id="vs-fmode"><option value="score">${T("Arrangement + chords", "Arrangiamento e accordi")}</option><option value="melody">${T("Melody, new chords", "Melodia, nuovi accordi")}</option><option value="prompt">${T("Description only", "Solo descrizione")}</option></select></label>
  <label>${T("Vocals", "Canto")}<select id="vs-fvoice"><option value="instrumental">${T("Instrumental", "Strumentale")}</option><option value="female">${T("Female", "Femminile")}</option><option value="male">${T("Male", "Maschile")}</option></select></label>
  <label>${T("Seconds · prompt", "Secondi · descrizione")}<input type="number" id="vs-ftime" min="24" max="600" value="180"></label>
  <label>Seed<input id="vs-fseed" type="number" min="0" max="2147483647" value="42"></label>
  <label class="wide">${T("Arrangement brief", "Descrizione del brano")}<textarea id="vs-fprompt" rows="2" maxlength="950"></textarea></label>
  <label class="wide">${T("Full lyrics with [Verse] and [Chorus]", "Testo libero con [Verse] e [Chorus]")}<textarea id="vs-flyrics" rows="2" maxlength="4096"></textarea></label></div>
  <div class="vs-tabs"><a href="https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">Community License</a>
  <label class="vs-consent"><input type="checkbox" id="vs-fconsent">${T("I accept the license and use policy for my non-commercial use", "Accetto licenza e regole d’uso per uso non commerciale")}</label>
  <button id="vs-fdraft" disabled>Flash · 24 s</button><button id="vs-fgo" disabled>${T("Generate song", "Genera brano")}</button>
  <button id="vs-fcancel" hidden>${T("Cancel", "Annulla")}</button>
  <span id="vs-fstate" class="vs-help"></span></div></details>`;
}
if (typeof module !== "undefined") module.exports = { flashScore };
