// Messung: Zeichenaufrufe, Dreiecke, Geometrien/Texturen und Bildzeit (Software-Rendering, nur als Vergleichswert)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3996, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 960, height: 600 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });
const t0 = Date.now();
await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 });
console.log('Ladezeit ms', Date.now() - t0); await sleep(3000);
const w = (fn, ...a) => p.evaluate(fn, ...a);
const views = { start: null };
const r = await w(() => { const x = window.__advent.world; x.setMode('orbit'); x.controls.autoRotate = false; return { load: x.spriteLoad(),  stats: x.stats(), s0: x.stats0(), draw: x.drawStats(), tri: x.triAudit() }; });
console.log(JSON.stringify(r, null, 1));
const f = await w(() => window.__advent.world.features);
for (const [n, pt, d, h] of [['teich', f.pond, 14, 8], ['feuer', f.fire, -8, 4], ['stand', f.stall, 8, 3.5]]) {
  const v = await w(([pt, d, h]) => { const x = window.__advent.world; x.lookAtPoint(pt.x, pt.z, d, h); return x.drawStats(); }, [pt, d, h]);
  console.log(n, JSON.stringify(v));
}
// Bildzeit: 60 Bilder
const ms = await w(async () => { const t = performance.now(); for (let i = 0; i < 40; i++) await new Promise((r) => requestAnimationFrame(r)); return (performance.now() - t) / 40; });
console.log('ms/Bild (swiftshader)', ms.toFixed(1));
console.log(errs.length ? 'FEHLER: ' + errs.slice(0, 4).join(' | ') : 'keine JS-Fehler');
await b.close(); srv.kill();
