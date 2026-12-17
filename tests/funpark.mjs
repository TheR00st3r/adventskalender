// Funpark: auf jede Box und jedes Rail über die Rampe auffahren, Balance halten (Autopilot), ohne Gegenlenken abrutschen, abspringen; Anzeige und Modelle
//   node tests/funpark.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3971, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-park-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1200);
await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); window.__advent.world.skiEquip('ski'); });
await p.keyboard.press('Escape'); await sleep(500); await p.evaluate(() => window.__advent.world.skiEquip('ski'));
console.log('Start', JSON.stringify(await p.evaluate(() => { const i = window.__advent.world.skiInfo(); return { state: i.state, gear: i.gear }; })));
const list = await p.evaluate(() => window.__advent.world.skiPlan().PARKEL.map((e) => ({ kind: e.kind, s0: e.s0, w: e.w, len: e.len })));
// Anfahrt von oben; opt: fall = nicht gegenlenken, hop = auf halbem Weg abspringen
const ride = (e, opt = {}) => p.evaluate(([e, opt]) => {
  const w = window.__advent.world; if (!w.skiInfo().gear) w.skiEquip('ski');   // im selben Schritt wie skiAt: außerhalb des Skigebiets sammelt das Spiel die Ski wieder ein
  const before = w.skiInfo().tricks; w.skiAt(e.s0 + 6, e.w, Math.PI, 7); w.skiAuto({ park: e.w, vmax: 9, fall: opt.fall });
  let r, on = false, max = 0, a = 0, hopped = false;
  for (let t = 0; t < 8; t += 1 / 60) {
    r = w.skiSim(1 / 60);
    if (r.grind) { on = true; max = Math.max(max, Math.abs(r.grind.bal)); a = r.grind.a; if (opt.hop && !hopped && a > e.len / 2) { hopped = true; w.skiHop(); } } else if (on) break;
  }
  w.skiAuto(null); return { on, max: +max.toFixed(2), a: +a.toFixed(1), pts: r.lastTrick?.pts, name: r.lastTrick?.name, got: r.tricks - before, air: r.air };
}, [e, opt]);
for (const e of list) {
  const r = await ride(e); check(`${e.kind} ${e.s0}/${e.w}: bis zum Ende`, r.on && r.got === 1 && r.a > e.len - 0.5, JSON.stringify(r));
  const f = await ride(e, { fall: true }); check(`${e.kind} ${e.s0}/${e.w}: ohne Gegenlenken abgerutscht`, f.on && f.got === 0 && f.a < e.len - 0.5, JSON.stringify(f));
}
const h = await ride(list[1], { hop: true }); check('Abspringen mitten auf dem Rail', h.on && h.got === 1 && h.a < list[1].len * 0.7, JSON.stringify(h));
for (const e of list.slice(0, 2)) {
  await p.evaluate((e) => { const w = window.__advent.world; w.skiAt(e.s0 + 7, e.w, Math.PI, 0); }, e); await sleep(600);
  await p.screenshot({ path: path.join(shots, `park-${e.kind}-davor.png`), timeout: 120000 });
  await p.evaluate((e) => { const w = window.__advent.world; w.skiAt(e.s0 + 4, e.w, Math.PI, 6); w.skiAuto({ park: e.w, vmax: 8 }); for (let t = 0; t < 1.1; t += 1 / 60) w.skiSim(1 / 60); }, e);
  await p.screenshot({ path: path.join(shots, `park-${e.kind}-drauf.png`), timeout: 120000 });
  check(e.kind + ': Balance-Anzeige sichtbar', await p.locator('#sk-bal').isVisible());
  await p.evaluate(() => window.__advent.world.skiAuto(null));
}
check('keine Fehler', !errs.length, errs.join(' | '));
await b.close(); srv.kill(); process.exit(fails ? 1 : 0);
