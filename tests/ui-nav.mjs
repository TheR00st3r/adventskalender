// Navigation prüfen: Tippen-zum-Laufen, Position nach Neuladen
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright'; import { spawn } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'), PORT = 3990, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-09"}' });
const b = await chromium.launch({ args: GL });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const ctx = await b.newContext({ ...devices['Pixel 7'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(3500);
await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setPlayer(0, 14, Math.PI, 0); }); await sleep(600);
const P = () => p.evaluate(() => window.__advent.world.getPlayer()); const p0 = await P();
await p.touchscreen.tap(206, 620); await sleep(800); let p1 = await P();
for (let i = 0; i < 40; i++) { await sleep(400); const q = await P(); const still = Math.hypot(q.x - p1.x, q.z - p1.z) < 0.01; p1 = q; if (still) break; }   // warten, bis die Figur angekommen ist (Software-Rendering ist langsam)
check('Tippen auf den Boden läuft dorthin', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1.5, Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) + ' m');
const reload = async () => { await sleep(2500); const at = await P(); await p.reload(); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(4500); return [at, await P()]; };
const toDoor = (q) => p.evaluate((q) => { const h = window.__advent.world.houseInfo(9); return Math.hypot(h.x - q.x, h.z - q.z); }, q);
await p.evaluate(() => { const h = window.__advent.world.houseInfo(9), l = Math.hypot(h.x, h.z); window.__advent.world.setPlayer(-h.x / l * 12, -h.z / l * 12, 0, 0); });   // gegenüber am Platz
{ const [a, q] = await reload(), da = await toDoor(a), dq = await toDoor(q); check('Heutiges Türchen noch zu: Neuladen startet davor', da > 8 && dq < 6, da.toFixed(1) + ' → ' + dq.toFixed(1) + ' m'); }
await fetch(BASE + '/api/door/9/open', { method: 'POST' }); await p.evaluate(() => window.__advent.world.setPlayer(0, 14, Math.PI, 0));   // geöffnet, ältere (1–8) bleiben zu
const [p2, p3] = await reload();
check('Position nach Neuladen erhalten', Math.hypot(p3.x - p2.x, p3.z - p2.z) < 2, JSON.stringify([p2.x.toFixed(1), p2.z.toFixed(1), p3.x.toFixed(1), p3.z.toFixed(1)]));

check('keine JS-Fehler', errs.length === 0, errs.join('|'));
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok');
