// Felsen und Baumstümpfe liegen nicht auf Wegen, dem Dorfplatz oder dem Teich
//   node tests/rocks.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3995, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-rocks-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const res = await p.evaluate(() => { const w = window.__advent.world, all = w.rockSpots(), bad = all.filter((c) => w.onPath(c.x, c.z, c.r + 0.5));
    return { n: all.length, rocks: all.filter((c) => !c.stump).length, bad: bad.map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), r: +c.r.toFixed(2), stump: !!c.stump })), probe: [w.onPath(8.6, 0, 0), w.onPath(16.9 + 0.2, 0, 0), w.onPath(60, 60, 0)] }; });
  console.log('Felsen/Stümpfe: ' + res.n + ' (Felsen ' + res.rocks + '), auf Wegen: ' + res.bad.length, JSON.stringify(res.bad));
  check('onPath erkennt Ringweg und lässt Wildnis frei', res.probe[0] && res.probe[1] && !res.probe[2]);
  check('Kein Fels/Stumpf (Radius + 0.5 m) überlappt einen Weg', res.bad.length === 0);
  check('Es gibt weiterhin Felsen', res.rocks >= 20, String(res.rocks));
  // Kein Stein auf einem Weg: Findlinge am Gletscher, Felsen im Gletscherwald und am Skihang gegen Gletscherpfad, Weg zur Höhle und Laternenweg (Trittsteine im Bach zählen nicht)
  const st = await p.evaluate(() => { const w = window.__advent.world, gl = w.glacier(), S = w.steine(), bad = [], ways = [['Gletscherpfad', gl.wayA, 1.4], ['Gletscherpfad', gl.wayA2, 1.4], ['Weg zur Höhle', gl.wayB, 1.4], ['Gipfelweg', gl.wayC, 1.4], ['Laternenweg', w.schanzenweg().way, 1.7]];
    for (const s of S) for (const [n, W, hw] of ways) { let b = 1e9; for (let d = 0; d <= W.len; d += 0.25) { const q = W.at(d); b = Math.min(b, Math.hypot(q.x - s.x, q.z - s.z)); } if (b < s.r + hw + 0.3) bad.push([s.art, n, +s.x.toFixed(1), +s.z.toFixed(1), +b.toFixed(2)]); } return { n: S.length, bad }; });
  check('Kein Stein liegt auf einem Weg (Gletscherpfad, Höhle, Laternenweg)', st.n > 200 && !st.bad.length, st.n + ' Steine ' + JSON.stringify(st.bad.slice(0, 6)));
  // Rodelbahn: entlang der Fahrlinie (Start bis Ende) und am Rand liegt nichts
  const sl = await p.evaluate(() => { const w = window.__advent.world, ln = w.sledLane(); const dist = (c) => { const t = (c.x - ln.x) * ln.ux + (c.z - ln.z) * ln.uz, d = Math.abs(-(c.x - ln.x) * ln.uz + (c.z - ln.z) * ln.ux); return { t, d }; };
    const inLane = (c, extra) => { const q = dist(c); return q.t > -5 && q.t < ln.L - 41 && q.d < c.r + extra; };
    return { lane: ln, rocks: w.rockSpots().filter((c) => inLane(c, ln.edge)).map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), r: +c.r.toFixed(2) })), trees: w.treeSpots().filter((c) => inLane(c, 1.5)).map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), r: +c.r.toFixed(2) })) }; });
  console.log('Rodelbahn: Felsen/Stümpfe im Streifen ' + sl.rocks.length + ', Bäume nahe der Fahrlinie ' + sl.trees.length, JSON.stringify(sl.rocks.concat(sl.trees)));
  check('Rodelbahn: keine Felsen oder Stümpfe auf Fahrlinie und Rand', sl.lane && sl.rocks.length === 0);
  check('Rodelbahn: keine Bäume auf der Fahrlinie (1,5 m Rand)', sl.trees.length === 0);
  { const ln = sl.lane, mx = ln.x + ln.ux * 40, mz = ln.z + ln.uz * 40; await p.evaluate(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw, -0.12), [ln.x + ln.ux * 22, ln.z + ln.uz * 22, Math.atan2(-ln.ux, -ln.uz)]); await sleep(1500); await p.screenshot({ path: path.join(shots, 'ROCKS2-rodelbahn.png') }); }
  // Blick auf einen Ringweg zur Kontrolle
  await p.evaluate(() => window.__advent.world.setPlayer(27, 0, Math.PI / 2, 0.15)); await sleep(1500);
  await p.screenshot({ path: path.join(shots, 'ROCKS1-ringweg.png') });
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
