// Handy-Steuerung prüfen: schwebender Joystick (echte Touch-Events per CDP), Umschauen, Vollbild-Knopf, Hoch- und Querformat
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright'; import { spawn } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'), PORT = 3992, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-09"}' });
const b = await chromium.launch({ args: GL });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
for (const [name, dev] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']]]) {
  const ctx = await b.newContext({ ...dev }); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setPlayer(0, 14, 0, 0); });
  const touch = (type, x, y, id = 1) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
  const vw = dev.viewport.width, vh = dev.viewport.height, P = () => p.evaluate(() => window.__advent.world.getPlayer());
  const p0 = await P();
  await touch('touchStart', vw * 0.25, vh * 0.55); await touch('touchMove', vw * 0.25, vh * 0.55 - 70); await sleep(1500);
  const active = await p.evaluate(() => document.getElementById('joy').classList.contains('active'));
  await p.screenshot({ path: path.join(out, `ui-touch-${name}-joy.png`) });
  await touch('touchEnd'); await sleep(400);
  const p1 = await P(); const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  check(`${name}: schwebender Joystick erscheint und läuft`, active && moved > 1, `(${moved.toFixed(1)} m)`);
  check(`${name}: Joystick springt zurück`, !(await p.evaluate(() => document.getElementById('joy').classList.contains('active'))));
  const y0 = (await P()).yaw; await touch('touchStart', vw * 0.75, vh * 0.5, 2); await touch('touchMove', vw * 0.75 - 90, vh * 0.5, 2); await touch('touchEnd'); await sleep(300);
  const dy = (await P()).yaw - y0; check(`${name}: rechts wischen dreht den Blick`, Math.abs(dy) > 0.3, `(${dy.toFixed(2)} rad)`);
  check(`${name}: Vollbild-Knopf sichtbar`, await p.evaluate(() => { const r = document.getElementById('btn-full').getBoundingClientRect(); return r.width > 20 && r.right <= innerWidth && r.left >= 0; }));
  await p.screenshot({ path: path.join(out, `ui-touch-${name}.png`) });
  check(`${name}: keine JS-Fehler`, errs.length === 0, errs.join('|'));
  await ctx.close();
}
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok');
