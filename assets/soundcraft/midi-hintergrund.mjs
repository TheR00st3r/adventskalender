// Hintergrundmusik-Schleife (winter.mp3): „Stille Nacht“ (Gruber, gemeinfrei) sehr langsam als Spieluhr über weichen Pad-Akkorden, Bass und leisen Schlittenschellen.
// 6/8-Takte à 6 Einheiten, 1 Einheit = 0,85 s (bei 120 bpm sind 960 Ticks = 1 s). Aufruf: node assets/soundcraft/midi-hintergrund.mjs <Zielordner>
// Spuren nach dem Import in SoundCraft: 1 Pad, 3 Glocken (Melodie), 5 Bass, 7 Schellen
import fs from 'fs';
import { SONGS, midi } from '../../public/js/songs.js';
const out = process.argv[2];
const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const be = (n, k) => Array.from({ length: k }, (_, i) => (n >> (8 * (k - 1 - i))) & 255);
const U = 0.85, TK = (s) => Math.round(s * 960), BAR = 6 * U, END = TK(64);
// Akkord je Takt: C C | G C | F C | F C | G C | C C   (Pad eng geführt, Bass = Grundton)
const C = [[60, 64, 67], 36], G = [[59, 62, 67], 43], F = [[57, 60, 65], 41];
const CH = [C, C, G, C, F, C, F, C, G, C, C, C];
const track = (name, notes, first) => {
  const ev = []; let last = 0; const push = (at, b) => { ev.push(...vlq(at - last), ...b); last = at; };
  push(0, [0xff, 3, name.length, ...Buffer.from(name)]); if (first) push(0, [0xff, 0x51, 3, 0x07, 0xa1, 0x20]);
  const q = []; for (const [t, d, n, v] of notes) { q.push([t, 0x90, n, v]); q.push([t + d, 0x80, n, 0]); }
  q.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); for (const [a, st, n, v] of q) push(a, [st, n, v]);
  push(Math.max(last, END), [0xff, 0x2f, 0]); return [...Buffer.from('MTrk'), ...be(ev.length, 4), ...ev];
};
const pad = [], bass = [], bells = [], sleigh = [];
CH.forEach(([ch, root], i) => {
  const t0 = TK(i * BAR);
  for (const n of ch) pad.push([t0, TK(BAR) + TK(0.7), n, 58]);   // überlappt in den nächsten Takt: weiche Übergänge
  bass.push([t0, TK(BAR) - 200, root, 62]);
  for (const [u, v] of [[0, 46], [1.5, 28], [3, 38], [4.5, 26]]) for (const [k, n] of [96, 100, 103].entries()) sleigh.push([t0 + TK(u * U) + k * 34, 120, n, Math.round(v * (1 - k * 0.25))]);   // Schellen: kurzes Klingeln aus drei Tönen
});
let u = 0; for (const [, mel] of SONGS[0].lines) { const m = mel.split(' '); for (let i = 0; i < m.length; i += 2) { const d = +m[i + 1]; bells.push([TK((u + 0.5) * U), TK(Math.min(d, 2) * U), midi(m[i]) + 12, 62]); u += d; } }
fs.writeFileSync(`${out}/hintergrund.mid`, Buffer.from([...Buffer.from('MThd'), ...be(6, 4), 0, 1, 0, 4, 1, 0xe0, ...track('Pad', pad, true), ...track('Glocken', bells), ...track('Bass', bass), ...track('Schellen', sleigh)]));
console.log('Takte', CH.length, 'Melodie-Töne', bells.length, 'Dauer der Melodie', (u * U).toFixed(1), 's');
