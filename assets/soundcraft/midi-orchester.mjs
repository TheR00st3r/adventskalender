// Grammophon-Lieder als kleines Orchester (statt Synth-Melodie): schreibt song0..3.mid. Aufruf: node assets/soundcraft/midi-orchester.mjs <Zielordner>
// Spuren nach dem Import in SoundCraft: 1 Violinen (Melodie), 3 Bratschen (Unterstimme), 5 Flöte (Melodie +12), 7 Celli (Unterstimme −12), 9 Pauke, 11 Glocken
import { GRAMMOPHON_SONGS as SONGS, midi } from '../../public/js/songs.js';
import fs from 'fs';
const out = process.argv[2];
const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const be = (n, k) => Array.from({ length: k }, (_, i) => (n >> (8 * (k - 1 - i))) & 255);
const GRID = [{ bar: 3, off: 0 }, { bar: 3, off: 1 }, { bar: 4, off: 0 }, { bar: 3, off: 1 }];   // Taktlänge in Schlägen, Auftakt (wie in midi-grammophon.mjs)
const track = (name, evs, tempo) => {   // evs: [tick, status, n, v]
  const ev = []; let last = 0; const push = (at, b) => { ev.push(...vlq(at - last), ...b); last = at; };
  push(0, [0xff, 3, name.length, ...Buffer.from(name)]); if (tempo) push(0, [0xff, 0x51, 3, 0x07, 0xa1, 0x20]);   // 120 bpm
  evs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); for (const [a, st, n, v] of evs) push(a, [st, n, v]);
  push(last, [0xff, 0x2f, 0]); return [...Buffer.from('MTrk'), ...be(ev.length, 4), ...ev];
};
SONGS.forEach((so, si) => {
  const g = GRID[si], tk = (u) => Math.round(u * so.beat * 1.25 / 0.5 * 480);
  const mel = [], low = []; let tt = 0;
  for (const [, m, l] of so.lines) { const a = m.split(' '), b = l.split(' '); for (let i = 0; i < a.length; i += 2) { mel.push([midi(a[i]), tt, +a[i + 1]]); low.push([midi(b[i / 2]), tt, +a[i + 1]]); tt += +a[i + 1]; } }
  // over: Überbindung (legato) in Ticks; folgt derselbe Ton noch einmal, endet die Note stattdessen etwas früher (sonst schneidet ihr Ende die nächste, gleich hohe Note ab – der Ton fehlt)
  const on = (arr, ch, off, vel, over = 0, only = () => true) => arr.filter(only).flatMap(([n, u, d], i, a) => [[tk(u), 0x90 + ch, n + off, vel], [tk(u + d) + (over && a[i + 1]?.[0] === n ? -20 : over), 0x80 + ch, n + off, 0]]);
  const bars = []; for (let u = g.off; u < tt; u += g.bar) bars.push(u);
  const timp = bars.flatMap((u) => [[tk(u), 0x99, 41, 56], [tk(u) + 60, 0x89, 41, 0]]);   // Pauke: nur auf der Eins, leise (Tom tief gestimmt)
  const bell = on(mel, 4, 12, 44, 0, ([, u, d]) => d >= 1.5 || (u - g.off) % g.bar === 0);
  const tracks = [track('Violinen', on(mel, 0, 0, 84, 40), true), track('Bratschen', on(low, 1, 0, 64, 40)), track('Floete', on(mel, 2, 12, 52, 0)), track('Celli', on(low, 3, -12, 70, 40)), track('Pauke', timp), track('Glocken', bell)];
  fs.writeFileSync(`${out}/song${si}.mid`, Buffer.from([...Buffer.from('MThd'), ...be(6, 4), 0, 1, 0, tracks.length, 1, 0xe0, ...tracks.flat()]));
  console.log(si, so.title, mel.length, 'Töne');
});
