// Ladescreen und Mausfang prüfen
import { GL } from './gl.mjs';
import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'), PORT = 3993, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const b = await chromium.launch({ args: GL });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await p.route('**/models/*', async (r) => { await sleep(3000); r.continue(); }); p.goto(BASE + '/?skipintro'); await sleep(1500); await p.screenshot({ path: path.join(out, 'ui-laden.png') });
console.log('Balken:', await p.evaluate(() => document.getElementById('loading-bar')?.style.width), await p.evaluate(() => document.getElementById('loading-text')?.textContent));
await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setPlayer(0, 14, 0, 0); });
await p.mouse.click(640, 700); await sleep(500);
console.log('Lock:', await p.evaluate(() => !!document.pointerLockElement));
const y0 = await p.evaluate(() => window.__advent.world.getPlayer().yaw);
await p.mouse.move(700, 700); await p.mouse.move(800, 700); await sleep(300);
console.log('yaw-Aenderung:', (await p.evaluate(() => window.__advent.world.getPlayer().yaw)) - y0);
await p.screenshot({ path: path.join(out, 'ui-lock.png') });
await b.close(); srv.kill();
