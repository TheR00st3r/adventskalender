// Hintergrundmusik-Schleife (winter.mp3): Pad-Akkorde, Pentatonik-Glocken, Bass. 64 s = 8 Akkorde à 8 s bei 120 bpm (1 s = 960 Ticks).
// Aufruf: node assets/soundcraft/midi-hintergrund.mjs <Zielordner>   (schreibt hintergrund.mid; Spuren: 1 Pad, 3 Glocken, 5 Bass)
import fs from 'fs';
const out = process.argv[2];
const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const be = (n, k) => Array.from({ length: k }, (_, i) => (n >> (8 * (k - 1 - i))) & 255);
const CH = [  // [Pad (eng geführt), Bass]  C – Am – F – G – C – Em – F – G
  [[60, 64, 67], 36], [[57, 60, 64], 33], [[57, 60, 65], 41], [[59, 62, 67], 43],
  [[60, 64, 67], 36], [[59, 64, 67], 40], [[57, 60, 65], 41], [[59, 62, 67], 43]];
const SCALE = [72, 74, 76, 79, 81, 84];   // C-Pentatonik C5 D5 E5 G5 A5 C6: passt über alle Akkorde
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const SEC = 960, CHORD = 8 * SEC;
const track = (name, notes, first) => {
  const ev = []; let last = 0; const push = (at, b) => { ev.push(...vlq(at - last), ...b); last = at; };
  push(0, [0xff, 3, name.length, ...Buffer.from(name)]); if (first) push(0, [0xff, 0x51, 3, 0x07, 0xa1, 0x20]);
  const q = []; for (const [t, d, n, v] of notes) { q.push([t, 0x90, n, v]); q.push([t + d, 0x80, n, 0]); }
  q.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]); for (const [a, st, n, v] of q) push(a, [st, n, v]);
  push(Math.max(last, 8 * CHORD), [0xff, 0x2f, 0]); return [...Buffer.from('MTrk'), ...be(ev.length, 4), ...ev];
};
const pad = [], bells = [], bass = [];
CH.forEach(([ch, root], i) => {
  const t0 = i * CHORD;
  for (const n of ch) pad.push([t0, CHORD + 700, n, 62]);   // überlappt in den nächsten Akkord (weiche Übergänge); der letzte läuft über den Schleifenrand
  bass.push([t0, CHORD - 200, root, 70]);
  let last = -9;
  for (let s = 1; s < 8; s++) if (rnd() < 0.42 && s - last >= 1) { last = s; bells.push([t0 + s * SEC, 600, SCALE[Math.floor(rnd() * SCALE.length)], 48 + Math.floor(rnd() * 26)]); }
});
fs.writeFileSync(`${out}/hintergrund.mid`, Buffer.from([...Buffer.from('MThd'), ...be(6, 4), 0, 1, 0, 3, 1, 0xe0, ...track('Pad', pad, true), ...track('Glocken', bells), ...track('Bass', bass)]));
console.log('Glocken:', bells.length, 'Dauer 64 s');
