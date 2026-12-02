// Felsen und Baumstümpfe liegen nicht auf Wegen, dem Dorfplatz oder dem Teich
//   node tests/rocks.mjs        (Screenshots landen in ../screenshots)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3995, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-rocks-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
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
  // Blick auf einen Ringweg zur Kontrolle
  await p.evaluate(() => window.__advent.world.setPlayer(27, 0, Math.PI / 2, 0.15)); await sleep(1500);
  await p.screenshot({ path: path.join(shots, 'ROCKS1-ringweg.png') });
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
