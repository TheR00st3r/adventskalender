// Schnelle Ansicht: Screenshots einzelner Orte im Dorf (ohne den ganzen E2E-Lauf)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3997, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });
await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(3000);
const W = (fn, ...a) => p.evaluate(fn, ...a);
const shot = async (n) => { await sleep(900); await p.screenshot({ path: path.join(out, n + '.png') }); console.log('📸', n); };
await W(() => { window.__advent.world.setMode('orbit'); window.__advent.world.controls.autoRotate = false; });
await shot('L1-uebersicht');
const f = await W(() => window.__advent.world.features);
await W((f) => window.__advent.world.lookAtPoint(f.pond.x, f.pond.z, 14, 8), f); await shot('L2-teich');
await W((f) => window.__advent.world.lookAtPoint(f.fire.x, f.fire.z, -8, 4), f); await shot('L3-lagerfeuer');
await W((f) => window.__advent.world.lookAtPoint(f.stall.x, f.stall.z, 8, 3.5), f); await shot('L4-marktstand');
await W(() => { const w = window.__advent.world; w.callSleigh(); });
await sleep(6500); await W(() => { const w = window.__advent.world, s = w.sleighPos(); const c = w.controls; c.object.position.set(s.x + 3, s.y + 2.5, s.z + 11); c.target.set(s.x, s.y, s.z); c.update(); }); await shot("L5-schlitten");
console.log(errs.length ? 'FEHLER: ' + errs.slice(0, 4).join(' | ') : 'keine JS-Fehler');
await b.close(); srv.kill();
