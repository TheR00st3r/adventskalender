// Sternschanze (starjump.js): freier Platz, mit Schwung über die Tanne zum Stern, zu langsam gibt es nichts
// und weiter), Landung mit Rumms, auch das blaue Mobil; die Wellen liegen frei (keine Wege, Rennstrecke, Gleis, Häuser, Bäume, Teich, Skihang);
// Zufallsstrom unverändert (Bäume, Felsen, zweites Mobil an derselben Stelle wie ohne Wellen geplant); Rennen und Schanze laufen weiter.
//   node tests/smjump.mjs        (Screenshots landen in ../screenshots, Präfix SJ)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3987, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-sj-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-01"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; };
const f1 = (v) => +(+v).toFixed(1);

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /Schneewellen/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), w = (k, ...a) => W(([k, a]) => window.__advent.world[k](...a), [k, a]);
  const sim = () => w('simTime'), game = async (s) => { const t = await sim(); await poll(async () => (await sim()) - t >= s, 600000); };
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });

  const J = await W(() => window.__advent.world.features.starJump);
  check('Die Schanze steht im Umland', !!J && Math.hypot(J.x, J.z) > 45 && Math.hypot(J.x, J.z) < 90, J && JSON.stringify({ x: f1(J.x), z: f1(J.z), r: f1(Math.hypot(J.x, J.z)) }));
  const P = (al) => [J.x + J.dx * al, J.z + J.dz * al], h = Math.atan2(J.dx, J.dz);
  const stars = () => W(() => JSON.parse(localStorage.getItem('stars') || '[]'));
  const al = async () => { const s = await w('smInfo'); return (s.x - J.x) * J.dx + (s.z - J.z) * J.dz; };
  const view = async (d, name) => { const [x, z] = P(-d); await w('setPlayer', x, z, Math.atan2(-J.dx, -J.dz), 0.08); await game(0.5); await shot(name); };
  await view(11, 'STERNSCHANZE-anlauf');
  const all = await w('smAll'), red = all.find((m) => !m.blue);
  await w('setPlayer', red.x + 1.6, red.z - 0.6, Math.atan2(1.6, -0.6), -0.3); await game(0.3); await w('enterSnowmobile');
  check('Aufgestiegen', await poll(async () => (await w('smInfo')).on, 5000));

  // zu langsam: kein Stern
  await w('smTo', ...P(-3), h, 6); await game(3);
  check('Zu langsam: kein Stern', !(await stars()).includes(1), 'bei ' + f1(await al()) + ' m');

  for (const [v, boost, label] of [[13, false, 'normales Gas'], [18, true, 'Turbo']]) {
    await W(() => localStorage.setItem('stars', '[]'));
    await p.reload(); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200); await p.evaluate(() => document.getElementById('admin')?.remove());
    await w('setPlayer', red.x + 1.6, red.z - 0.6, Math.atan2(1.6, -0.6), -0.3); await game(0.3); await w('enterSnowmobile');
    await w('smTo', ...P(-14), h, v);
    await p.keyboard.down('KeyW'); if (boost) await p.keyboard.down('ShiftLeft');
    let max = 0, shown = false;
    await poll(async () => { const s = await w('smInfo'), a = await al(); max = Math.max(max, s.lift || 0); if (!shown && a > 7) { shown = true; await shot('STERNSCHANZE-flug-' + v); } return a > 22; }, 120000);
    await p.keyboard.up('KeyW'); if (boost) await p.keyboard.up('ShiftLeft');
    check(label + ': Stern im Flug gesammelt', (await stars()).includes(1), 'Höhe ' + f1(max));
  }
  check('Keine Skriptfehler', !errs.length, errs.join(' | '));
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
