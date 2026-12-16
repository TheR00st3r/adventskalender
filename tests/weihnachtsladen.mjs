// Weihnachtsladen (weihnachtsladen.js): steht frei am Dorfrand (Loipe führt hinten vorbei), drinnen drei Ebenen nur über die Treppen erreichbar,
// Geländer halten, Pyramide, Räuchermännchen, Nussknacker, Schwibbogen, Stern, Spieldose und Kugeln reagieren, hinaus vor die Tür
//   node tests/weihnachtsladen.mjs        (Screenshots landen in ../screenshots, Präfix WL)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3991, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'wl-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-24"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const W = (f, a) => p.evaluate(f, a), info = () => W(() => window.__advent.world.ladenInfo()), shot = (n) => p.screenshot({ path: path.join(shots, 'WL-' + n + '.png') });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(2500);
  await W(() => document.getElementById('admin')?.remove());
  // ---- außen
  const L = await W(() => window.__advent.world.features.laden);
  const near = await W((L) => { const w = window.__advent.world, f = w.features; return { loop: Math.min(...f.village.loop.map(([x, z]) => Math.hypot(x - L.x, z - L.z))), trees: w.treeSpots().filter((t) => Math.hypot(t.x - L.x, t.z - L.z) < 4).length }; }, L);
  check('Haus steht frei: Loipe führt vorbei, keine Bäume darin', near.loop > 4.5 && !near.trees, JSON.stringify(near));
  const stand = (d, side = 0, pitch = 0.05) => W(([L, d, side, pitch]) => { const fx = -L.x, fz = -L.z, l = Math.hypot(fx, fz), ux = fx / l, uz = fz / l, x = L.x + ux * d - uz * side, z = L.z + uz * d + ux * side; window.__advent.world.setPlayer(x, z, Math.atan2(x - L.x, z - L.z), pitch); }, [L, d, side, pitch]);
  await stand(13, 0, 0.12); await sleep(1500); await shot('aussen');
  await stand(9, 6, 0.1); await sleep(800); await shot('aussen-schraeg');
  await W((L) => window.__advent.world.setPlayer(L.door.x, L.door.z, Math.atan2(L.door.x - L.x, L.door.z - L.z), -0.05), L); await sleep(900);
  check('Knopf an der Tür', /Weihnachtsladen/.test(await p.locator('#interact').innerText()));
  await p.keyboard.press('KeyE');
  await p.waitForFunction(() => { const i = window.__advent.world.ladenInfo(); return i.inside && !i.fading; }, null, { timeout: 60000 }); await sleep(1500);
  check('Drinnen', (await info()).inside); await shot('eingang');
  const at = async (x, z, tx, tz, pitch) => { await W(([x, z, tx, tz, pitch]) => window.__advent.world.ladenAt(x, z, Math.atan2(x - tx, z - tz), pitch), [x, z, tx, tz, pitch]); await sleep(500); };
  const go = (x, z) => W(([x, z]) => window.__advent.world.ladenGoto(x, z), [x, z]);
  // ---- Ebenen: nur über die Treppen
  await at(-3.5, 0.3, -3.5, -3, 0); let q = await go(-3.5, -3);
  check('Hochparterre nicht ohne Treppe', q.y < 0.1 && q.z > -1.0, JSON.stringify(q));
  await at(-1.7, 1.4, -1.7, -3, 0.15); await shot('treppe1'); q = await go(-1.7, -2);
  check('Über die erste Treppe nach oben', Math.abs(q.y - 1.25) < 0.05, JSON.stringify(q));
  q = await go(-1.7, -2.0); const side = await go(0.6, -2.0);
  check('Geländer hält am Rand', side.y > 1.2 && side.x < -0.5, JSON.stringify(side));
  await at(-1.4, -2.0, -4.4, -3.4, -0.3); await shot('raeucherstube');
  await at(-1.4, -3.85, 3, -3.85, 0.2); await shot('treppe2'); q = await go(2.6, -3.0);
  check('Über die zweite Treppe auf den Dachboden', Math.abs(q.y - 2.5) < 0.05 && q.x > 2, JSON.stringify(q));
  const rim = await go(2.6, 1.5); check('Dachboden-Geländer hält', rim.y > 2.4 && rim.z < -1.2, JSON.stringify(rim));
  await at(2.2, -1.9, 3.6, -4.2, -0.15); await shot('dachboden');
  await at(2.4, -1.7, -1.5, 2.5, -0.35); await shot('galerieblick');
  // ---- Aktionen
  const spot = async (name, args, word) => { await at(...args); const t = (await info()).prompt || ''; check('Knopf: ' + name, t.includes(word), t); };
  await spot('Kugel', [3.3, -1.7, 3.3, -2.6, -0.1], 'Christbaumkugel'); await p.keyboard.press('KeyE'); await sleep(300); check('Kugel ausgesucht', (await info()).baubles === 1);
  await spot('Nussknacker', [3.0, -3.0, 3.0, -4.3, -0.2], 'Nuss'); await p.keyboard.press('KeyE');
  await spot('Räuchermännchen', [-3.2, -3.0, -4.5, -3.2, -0.4], 'Räucher'); await p.keyboard.press('KeyE'); await sleep(2500); check('Es raucht', (await info()).smoke > 10); await shot('rauch');
  await spot('Schwibbogen', [-2.5, -3.0, -2.5, -4.3, -0.25], 'Schwibbogen'); await p.keyboard.press('KeyE'); await sleep(300); check('Schwibbogen leuchtet', (await info()).arch); await shot('schwibbogen');
  await at(-1.7, -1.6, -1.7, 2, -0.3); q = await go(-1.7, 1.6); check('Wieder hinunter', q.y < 0.05, JSON.stringify(q));
  await spot('Pyramide', [2.0, 3.3, 2.0, 1.7, -0.25], 'Pyramide'); await p.keyboard.press('KeyE'); await sleep(300); check('Pyramide dreht schneller', (await info()).spin > 0.5); await shot('pyramide');
  await spot('Herr Lametta', [2.9, -0.1, 4.55, 0.1, 0], 'Lametta');
  await spot('Spieldose', [0.45, -1.7, 0.45, -2.85, -0.45], 'Spieldose'); await shot('winkel');
  await at(-0.5, 1.0, -4.4, 3.2, 0); await shot('baum');
  await at(-3.0, 3.6, 3, -2, 0.12); await shot('raum');
  await spot('Ausgang', [0, 3.2, 0, 4.5, -0.05], 'Nach draußen'); await p.keyboard.press('KeyE');
  await p.waitForFunction(() => !window.__advent.world.ladenInfo().on, null, { timeout: 60000 }); await sleep(600);
  await W((L) => window.__advent.world.setPlayer(L.door.x, L.door.z, Math.atan2(L.door.x - L.x, L.door.z - L.z), -0.05), L); await sleep(700);
  check('Wieder draußen, Türknopf ist zurück', /Weihnachtsladen/.test(await p.locator('#interact').innerText()));
  check('Keine Skriptfehler', !errs.length, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
