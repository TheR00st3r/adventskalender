// Verbesserungsrunden: macht Standard-Ansichten (Ich-Perspektive + Übersicht) mit Präfix, z. B.  node rounds.mjs r1
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { sleep, zeitraffer } from './warp.mjs';
const pre = process.argv[2] || 'r', only = process.argv[3];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3996, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const b = zeitraffer(await chromium.launch({ args: GL }));
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: process.env.DATE || '2026-12-24' }) });
await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(3500);
const W = (fn, ...a) => p.evaluate(fn, ...a);
const shot = async (n) => { if (only && !n.includes(only)) return; await sleep(1100); await p.screenshot({ path: path.join(out, `${pre}-${n}.png`) }); console.log('📸', `${pre}-${n}`); };
await W(() => { document.getElementById('admin')?.remove(); });
const f = await W(() => window.__advent.world.features);
const face = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
// 1 Dorfplatz
await W(() => window.__advent.world.setPlayer(0, 10.5, 0, 0.12)); await shot('1-dorfplatz');
// 1b Fußspuren: ein Stück laufen, dann zurückschauen
await p.keyboard.down('KeyW'); await sleep(3500); await p.keyboard.up('KeyW'); await sleep(300);
{ const pl = await W(() => window.__advent.world.getPlayer()); await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y + Math.PI, -0.55), [pl.x, pl.z, pl.yaw]); await shot('1b-spuren'); }
// 2 Laterne nah (Ich-Perspektive)
const L = f.lamps[2], dx = -L.x, dz = -L.z, dl = Math.hypot(dx, dz);
const px = L.x + (dx / dl) * 4.2 + (dz / dl) * 1.0, pz = L.z + (dz / dl) * 4.2 - (dx / dl) * 1.0;
await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, 0.28), [px, pz, face(px, pz, L.x, L.z)]); await shot('2-laterne');
// 3 Haustür nah
await W(() => { window.__advent.world.focusDoor(6, 0.05); }); await sleep(600); await shot('3-haustuer');
// 4 Strasse entlang
const a0 = Math.atan2(f.lamps[8]?.z ?? 5, f.lamps[8]?.x ?? 5);
await W(([x, z, yw]) => window.__advent.world.setPlayer(x, z, yw, 0.02), [Math.cos(a0) * 17.2, Math.sin(a0) * 17.2, Math.atan2(Math.sin(a0), -Math.cos(a0)) ]); await shot('4-dorfstrasse');
// 6 Dorfbewohner nah (Laternenträger Nr. 1)
{ const q = await W(() => window.__advent.world.figureXZ(1)); const L = Math.hypot(q.x, q.z) || 1, ux = q.x / L, uz = q.z / L; const px = q.x - ux * 2.6, pz = q.z - uz * 2.6;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.08), [px, pz, Math.atan2(-(q.x - px), -(q.z - pz))]); await shot('6-figuren');
  for (const [k, ang] of [['e', 1.57], ['w', -1.57], ['s', 3.14]]) { const q2 = await W(() => window.__advent.world.figureXZ(1)); const bx = Math.atan2(q2.x, q2.z) + ang; const px2 = q2.x + Math.sin(bx) * 2.4, pz2 = q2.z + Math.cos(bx) * 2.4;
    await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.08), [px2, pz2, Math.atan2(-(q2.x - px2), -(q2.z - pz2))]); await shot('6' + k + '-figur'); } }
// 7 Teich (Eis, Spuren) und Himmel
{ const pd = f.pond, L = Math.hypot(pd.x, pd.z) || 1, ux = pd.x / L, uz = pd.z / L; const px = pd.x - ux * (pd.L + 3.2), pz = pd.z - uz * (pd.L + 3.2);
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.38), [px, pz, Math.atan2(-(pd.x - px), -(pd.z - pz))]); await sleep(9000); await shot('7-teich'); }
await W(() => window.__advent.world.setPlayer(0, 10.5, Math.PI * 0.9, 0.75)); await shot('7-himmel');
// 9 Tür öffnen: Funkenregen + Lichtstrahl
await W(() => { const w = window.__advent.world; w.focusDoor(8, 0.05); }); await sleep(900);
await W(() => { const w = window.__advent.world; w.setDoorStates([{ n: 8, unlocked: true, opened: false }]); w.setDoorStates([{ n: 8, unlocked: true, opened: true }]); }); await sleep(1500); await shot('9-oeffnen');
await sleep(2500); await shot('9-offen-danach');
// T interaktive Dinge: jeweils davor stellen
for (let k = 0; k < f.things.length; k++) { const th = f.things[k], L = Math.hypot(th.x, th.z) || 1, ux = th.x / L, uz = th.z / L, px = th.x - ux * 3.4 + uz * 0.4, pz = th.z - uz * 3.4 - ux * 0.4;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.12), [px, pz, face(px, pz, th.x, th.z)]); await sleep(500); await shot('T-thing' + k); }
// F Himmelsherz + Feuerwerk
await W(() => window.__advent.world.setPlayer(0, 10.5, 0, 0.5)); await shot('F-herz');
await W(() => { const w = window.__advent.world; w.setPlayer(0, 11, 0, 0.55); w.fireworks(0, 0, 6); }); await sleep(2600); await shot('F-feuerwerk');
// Z Tiere: Uhu, Hase, Rotkehlchen
{ const o = await W(() => window.__advent.world.owlPos()), L = Math.hypot(o.x, o.z) || 1, px = o.x - (o.x / L) * 3.0, pz = o.z - (o.z / L) * 3.0;
  await W(([x, z, y, h]) => window.__advent.world.setPlayer(x, z, y, h), [px, pz, face(px, pz, o.x, o.z), 0.12]); await sleep(9000); await shot('Z-owl'); }
{ const r = await W(() => window.__advent.world.rabbitXZ(0)), L = Math.hypot(r.x, r.z) || 1, px = r.x - (r.x / L) * 7, pz = r.z - (r.z / L) * 7;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.2), [px, pz, face(px, pz, r.x, r.z)]); await shot('Z-rabbit'); }
{ const b = await W(() => window.__advent.world.birdPos(0)), L = Math.hypot(b.x, b.z) || 1, px = b.x - (b.x / L) * 7.5, pz = b.z - (b.z / L) * 7.5;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, 0.15), [px, pz, face(px, pz, b.x, b.z)]); await shot('Z-bird'); }
// K Goldener Stern + Disco
{ const sp = await W(() => window.__advent.world.starPos(0)); const L = Math.hypot(sp.x, sp.z) || 1, px = sp.x + (sp.x / L) * 7, pz = sp.z + (sp.z / L) * 7;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, 0.32), [px, pz, face(px, pz, sp.x, sp.z)]); await shot('K-star-suche'); }
await W(() => window.__advent.world.setPlayer(0, 10.5, 0, 0.1)); await W(() => window.__advent.world.disco(10)); await sleep(1500); await shot('K-disco');
// W Mond + Schneesturm
await W(() => window.__advent.world.setPlayer(0, 10.5, 0.68, 0.48)); await shot('W-mond');
await W(() => { const w = window.__advent.world; w.setPlayer(0, 10.5, 0, 0.1); w.blizzard(); }); await sleep(14000); await shot('W-sturm');
// C Chor + Namensschild
{ const c = await W(() => window.__advent.world.carolerPos()), L = Math.hypot(c.x, c.z) || 1, px = c.x + (c.x / L) * 3.6, pz = c.z + (c.z / L) * 3.6;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.02), [px, pz, face(px, pz, c.x, c.z)]); await sleep(2500); await shot('C-chor'); }
// M Minikarte + Rodeln
await W(() => window.__advent.world.setPlayer(0, 10.5, 0.3, -0.05)); await shot('M-map');
{ const th = (await W(() => window.__advent.world.features)).things.find((t) => /Rodeln/.test(t.label)); const L = Math.hypot(th.x, th.z), px = th.x + (th.x / L) * 2.5, pz = th.z + (th.z / L) * 2.5;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.1), [px, pz, Math.atan2(th.x / L, th.z / L)]); await sleep(300); await shot('M-sled-start');
  await W(() => window.__advent.world.startSled()); await sleep(5000); await shot('M-sled-ride'); }
console.log('STATS', JSON.stringify(await W(() => window.__advent.world.stats())));
// R Figuren nah: Dorfbewohner, Schneemann, Rentier
for (const [idx, tag] of [[0, 'a'], [9, 'b'], [14, 'c']]) { const q = await W((i) => window.__advent.world.figureXZ(i), idx); const bx = Math.atan2(q.x, q.z) + 2.7; const px = q.x + Math.sin(bx) * 2.7, pz = q.z + Math.cos(bx) * 2.7;
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.02), [px, pz, Math.atan2(-(q.x - px), -(q.z - pz))]); await shot('R-fig-' + tag); }
// 5 Übersicht
await W(() => { const w = window.__advent.world; w.setMode('orbit'); w.controls.autoRotate = false; }); await shot('5-uebersicht');
console.log(errs.length ? 'FEHLER: ' + errs.slice(0, 4).join(' | ') : 'keine JS-Fehler');
await b.close(); srv.kill();
