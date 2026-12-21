import { SONGS, midi, hz } from '../../public/js/songs.js';
import fs from 'fs';
const out = process.argv[2];
const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const be = (n, k) => Array.from({ length: k }, (_, i) => (n >> (8 * (k - 1 - i))) & 255);
const nn = (f) => Math.round(69 + 12 * Math.log2(f / 440));
// list: [[midi Melodie, Sekunden, midi Unterstimme]]; Zeit 120 bpm => 1 s = 960 Ticks; tail = Nachklang, den die Note ruhig überlappen darf
const write = (name, list, { up = 0, hold = 1 } = {}) => {
  const trk = (idx, label) => {
    const ev = []; let t = 0, last = 0; const push = (at, b) => { ev.push(...vlq(at - last), ...b); last = at; };
    push(0, [0xff, 3, label.length, ...Buffer.from(label)]); if (!idx) push(0, [0xff, 0x51, 3, 0x07, 0xa1, 0x20]);
    const q = [];
    for (const [m, d, l] of list) { const n = (idx ? l : m) + (idx ? 0 : up), dt = Math.round(d * 960); if (n > 0) { q.push([t, 0x90 + idx, n, idx ? 60 : 90]); q.push([t + Math.max(20, Math.round(dt * hold) - 20), 0x80 + idx, n, 0]); } t += dt; }
    q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [a, st, n, v] of q) push(a, [st, n, v]);
    push(t, [0xff, 0x2f, 0]); return [...Buffer.from('MTrk'), ...be(ev.length, 4), ...ev];
  };
  fs.writeFileSync(`${out}/${name}.mid`, Buffer.from([...Buffer.from('MThd'), ...be(6, 4), 0, 1, 0, 2, 1, 0xe0, ...trk(0, 'Melodie'), ...trk(1, 'Unterstimme')]));
};
const songList = (so, lines) => { const l = []; for (const [, mel, low] of lines ?? so.lines) { const m = mel.split(' '), lo = low.split(' '); for (let i = 0; i < m.length; i += 2) l.push([midi(m[i]), +m[i + 1] * so.beat * 1.25, midi(lo[i / 2])]); } return l; };
// Carol: wie audio.carol – die ersten beiden Zeilen von Stille Nacht, beat 0.62 s je Einheit
{ const so = SONGS[0], l = []; for (const [, mel, low] of so.lines.slice(0, 2)) { const m = mel.split(' '), lo = low.split(' '); for (let i = 0; i < m.length; i += 2) l.push([midi(m[i]), +m[i + 1] * 0.62, midi(lo[i / 2])]); } write('carol', l, { hold: 1 }); }
SONGS.forEach((so, i) => write('cafe' + i, songList(so), { up: 12 }));
// Weihnachtsladen: dasselbe Motiv wie bisher
write('laden', [[784, .45, 392], [880, .45, 440], [784, .45, 392], [659, .9, 330], [784, .45, 392], [880, .45, 440], [784, .45, 392], [659, 1.2, 262]].map(([f, d, lo]) => [nn(f), d, nn(lo)]), { up: 0 });
console.log('ok');
