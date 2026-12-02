// Türen wackeln (gesperrtes Haus, E): alle 24 Häuser werden geschüttelt, danach müssen alle aufrecht und unverändert orientiert sein
//   node tests/shake.mjs
// Wartezeiten laufen über die Spieluhr (simTime): im Software-Rendering schafft der Browser nur wenige Bilder/s.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3999, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-sh-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), simT = () => W(() => window.__advent.world.simTime()), houseUp = () => W(() => window.__advent.world.houseUp());

  const base = await houseUp();
  check('Alle 24 Häuser vorhanden', base.length === 24);
  const t0 = await simT();
  await W(() => { for (let n = 1; n <= 24; n++) window.__advent.world.shakeDoor(n); });
  const s0 = await houseUp();
  check('Alle 24 Türen wackeln', s0.every((h) => h.shake > 0), s0.filter((h) => !(h.shake > 0)).length + ' ohne Wackeln');

  // Wackeln sichtbar (Kippwinkel der Wackelgruppe) und danach vorbei
  let maxTilt = 0;
  const done = await poll(async () => { const s = await houseUp(); maxTilt = Math.max(maxTilt, ...s.map((h) => h.tilt)); return (await simT()) - t0 >= 0.8 && s.every((h) => !(h.shake > 0)); }, 600000);
  check('Wackeln ist vorbei (Spielzeit)', done);
  check('Wackeln kippt die Häuser sichtbar', maxTilt > 0.01, 'größter Kippwinkel ' + maxTilt.toFixed(3) + ' rad');

  // Danach: aufrecht und Orientierung wie vorher
  await sleep(300);
  const after = await houseUp();
  const upright = after.map((h, i) => [i + 1, h.up]).filter(([, up]) => !(up > 0.999));
  check('Alle Häuser aufrecht', upright.length === 0, upright.length ? 'kaputt: ' + upright.map(([n, up]) => n + ' (up.y ' + up.toFixed(2) + ')').join(', ') : 'kleinster up.y ' + Math.min(...after.map((h) => h.up)).toFixed(4));
  const moved = after.map((h, i) => i + 1).filter((n) => after[n - 1].q.some((v, k) => Math.abs(v - base[n - 1].q[k]) > 1e-6));
  check('Orientierung unverändert', moved.length === 0, moved.length ? 'verändert: ' + moved.join(', ') : '');
  check('Keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
} finally {
  await b.close(); srv.kill();
}
console.log(fails ? fails + ' Fehler' : 'Alle Prüfungen bestanden');
process.exit(fails ? 1 : 0);
