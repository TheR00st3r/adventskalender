import {GRAMMOPHON_SONGS as SONGS, midi} from '../../public/js/songs.js';
import fs from 'fs';
const out = process.argv[2];
const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const be = (n, k) => Array.from({ length: k }, (_, i) => (n >> (8 * (k - 1 - i))) & 255);
const GRID = [{ bar: 3, pulse: 1.5, off: 0 }, { bar: 3, pulse: 1, off: 1 }, { bar: 4, pulse: 1, off: 0 }, { bar: 3, pulse: 1, off: 1 }];
SONGS.forEach((so, si) => {
  const g = GRID[si], tk = (u) => Math.round(u * so.beat * 1.25 / 0.5 * 480);

  const notes = []; let tt = 0;   // Melodie noch einmal als Liste, für Glocken und Gesamtlänge
  for (const [, mel] of so.lines) { const m = mel.split(' '); for (let i = 0; i < m.length; i += 2) { notes.push([midi(m[i]), tt, +m[i + 1]]); tt += +m[i + 1]; } }
  const total = tt;
  const raw = (idx, name, fn) => { const ev = []; let last = 0; const push = (at, b) => { ev.push(...vlq(at - last), ...b); last = at; }; push(0, [0xff, 3, name.length, ...Buffer.from(name)]); fn(push, (at, n, v, len, ch) => { push(at, [0x90 + ch, n, v]); push(at + len, [0x80 + ch, n, 0]); }); return ev; };
  const done = (ev, end) => [...Buffer.from('MTrk'), ...be(ev.length + 4, 4), ...ev, 0, 0xff, 0x2f, 0];
  const drums = [], bells = [];
  { const ev = []; const hits = []; for (let u = g.off; u < total; u += g.pulse) { const bi = Math.round((u - g.off) / g.pulse), perBar = Math.round(g.bar / g.pulse); const first = bi % perBar === 0; if (first) hits.push([u, 36, 58]); else if (g.bar === 4 && bi % perBar === 2) hits.push([u, 38, 34]); hits.push([u, 42, first ? 30 : 38]); if (g.bar === 4) hits.push([u + 0.5, 42, 22]); }
    hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let last = 0; const push = (at, b) => { ev.push(...vlq(at - last), ...b); last = at; };
    push(0, [0xff, 3, 6, ...Buffer.from('Drums_')]); const offs = []; for (const [u, n, v] of hits) offs.push([tk(u) + 40, n]);
    const all = [...hits.map(([u, n, v]) => [tk(u), 0x99, n, v]), ...offs.map(([a, n]) => [a, 0x89, n, 0])].sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [a, st, n, v] of all) push(a, [st, n, v]);
    drums.push(...done(ev)); }
  { const ev = []; let last = 0; const push = (at, b) => { ev.push(...vlq(at - last), ...b); last = at; }; push(0, [0xff, 3, 6, ...Buffer.from('Glocke')]);
    const all = []; for (const [n, u, d] of notes) if (d >= 1.5 || (u - g.off) % g.bar === 0) { all.push([tk(u), 0x92, n + 12, 52]); all.push([tk(u) + tk(Math.min(d, 2)), 0x82, n + 12, 0]); }
    all.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [a, st, n, v] of all) push(a, [st, n, v]); bells.push(...done(ev)); }
  const trk = (idx, name) => {
    const ev = []; let t = 0, last = 0;
    const push = (at, bytes) => { ev.push(...vlq(at - last), ...bytes); last = at; };
    push(0, [0xff, 3, name.length, ...Buffer.from(name)]);
    if (idx === 0) push(0, [0xff, 0x51, 3, 0x07, 0xa1, 0x20]); // 120 bpm
    for (const [, mel, low] of so.lines) {
      const m = mel.split(' '), lo = low.split(' ');
      for (let i = 0; i < m.length; i += 2) {
        const d = Math.round(+m[i + 1] * so.beat * 1.25 / 0.5 * 480), n = midi(idx ? lo[i / 2] : m[i]) - (idx ? 12 : 0);
        push(t, [0x90 + idx, n, idx ? 62 : 90]); push(t + Math.max(10, d - 20), [0x80 + idx, n, 0]); t += d;
      }
    }
    push(t, [0xff, 0x2f, 0]); return [...Buffer.from('MTrk'), ...be(ev.length, 4), ...ev];
  };
  fs.writeFileSync(`${out}/song${si}.mid`, Buffer.from([...Buffer.from('MThd'), ...be(6, 4), 0, 1, 0, 4, 1, 0xe0, ...trk(0, 'Melodie'), ...trk(1, 'Unterstimme'), ...drums, ...bells]));
  console.log(si, so.title);
});
