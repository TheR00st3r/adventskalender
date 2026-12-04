// UI-Kontrolle: Türchen-Übersicht (Desktop) und Handy-Kopfzeile
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright'; import { spawn } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'), PORT = 3994, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-09"}' });
const b = await chromium.launch({ args: GL });
const d = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await d.goto(BASE + '/?skipintro'); await sleep(3500); await d.evaluate(() => document.getElementById('admin')?.remove());
await d.click('#btn-cal'); await sleep(500); await d.screenshot({ path: path.join(out, 'ui-kalender.png') });
await d.click('.cal-cell.todo >> nth=0'); await sleep(2500); console.log('Modal zu:', await d.evaluate(() => document.getElementById('modal').hidden), 'Spieler:', JSON.stringify(await d.evaluate(() => window.__advent.world.getPlayer())));
const m = await (await b.newContext({ ...devices['Pixel 7'] })).newPage();
await m.goto(BASE + '/?skipintro'); await sleep(3500); await m.evaluate(() => document.getElementById('admin')?.remove()); await sleep(800); await m.screenshot({ path: path.join(out, 'ui-handy.png') });
await b.close(); srv.kill();
