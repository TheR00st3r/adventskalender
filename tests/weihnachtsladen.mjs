// Weihnachtsladen (weihnachtsladen.js): steht frei am Dorfrand (Loipe führt hinten vorbei), drinnen kleine Stuben, enge Gänge und Stiegen, die man
// zu Fuß der Reihe nach entdeckt; Wände halten, Pyramide, Räuchermännchen, Nussknacker, Schwibbogen, Stern, Spieldose, Kugeln, Modellbahn, hinaus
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
  const lane = await W((L) => { const w = window.__advent.world, p = w.waysInfo().find((q) => q.style === 'laden')?.pts; return p && { from: Math.hypot(p[0].x, p[0].z), door: Math.hypot(p.at(-1).x - L.door.x, p.at(-1).z - L.door.z) }; }, L);
  check('Ein Weg führt vom Ringweg zur Ladentür', !!lane && lane.from < 30 && lane.door < 0.5, JSON.stringify(lane));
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
  // ---- Verwinkelt: von der Tür zu Fuß durch alle Stuben bis ins Winterzimmer und zurück
  const walk = async (pts) => { let q; for (const [x, z] of pts) q = await go(x, z); return q; };
  const there = (q, x, z, y) => Math.hypot(q.x - x, q.z - z) < 0.15 && Math.abs(q.y - y) < 0.08;
  const WAY = [
    ['Räucherstube (ums Eck)', [[-0.2, 4.9], [-0.2, 2.6], [-1.1, 2.4], [-1.1, 0.8], [-2.5, 0.8], [-4.35, 0.6]], -4.35, 0.6, 0],
    ['Christbaumstube (über die Stiege)', [[-4.35, -0.5], [-4.35, -4.2]], -4.35, -4.2, 1.3],
    ['Pyramiden und Spieldosen (hinter dem Kamin)', [[-4.35, -5.85], [-0.95, -5.85], [-0.95, -3.4], [-0.4, -2.4]], -0.4, -2.4, 1.3],
    ['Dachstube (steile Stiege)', [[0.9, -2.6], [0.9, -3.15], [4.6, -3.15]], 4.6, -3.15, 2.6],
    ['Winterzimmer (Durchschlupf)', [[6.15, -2.2], [6.15, 0.7]], 6.15, 0.7, 2.6],
  ];
  await at(-0.2, 4.9, -0.2, 0, 0);
  for (const [name, pts, x, z, y] of WAY) { const q = await walk(pts); check('Zu Fuß: ' + name, there(q, x, z, y), JSON.stringify(q)); }
  const home = await walk([...WAY.flatMap((w) => w[1]).reverse(), [0.15, 4.9]]); check('Zu Fuß zurück zur Tür', there(home, 0.15, 4.9, 0), JSON.stringify(home));
  // ---- Wände und Möbel halten
  const wall = async (name, from, to, ok) => { await at(from[0], from[1], to[0], to[1], 0); const q = await go(to[0], to[1]); check(name, ok(q), JSON.stringify(q)); };
  await wall('Keine Abkürzung durch die Wand in die Räucherstube', [-1.1, 3.0], [-4.5, 3.0], (q) => q.x > -1.6 && q.z > 2.2);
  await wall('Stiege hat Wände an beiden Seiten', [-4.35, -2.2], [-2.0, -2.2], (q) => q.x < -3.8 && q.y > 0.3);
  await wall('Wand zwischen den oberen Stuben', [-0.4, -2.4], [-4.5, -4.5], (q) => q.x > -1.6 && q.z > -4.0);
  await wall('Winterzimmer nur durch den Durchschlupf', [4.3, -2.0], [4.3, 1.0], (q) => q.z < -1.4);
  await wall('Theke hält', [0.2, 3.5], [1.6, 3.5], (q) => q.x < 0.6);
  // ---- Bilder
  const views = [['eingang', 0.15, 4.9, -0.5, 2, -0.1], ['gang', -1.3, 0.8, -3.6, 0.8, -0.1], ['raeucherstube', -3.9, 0.7, -6.4, 0.2, -0.2], ['stiege', -4.35, -0.45, -4.35, -3.5, 0.15], ['baumstube', -3.5, -3.9, -6, -5.8, -0.1],
    ['pyramiden', -0.95, -4.2, 0.2, -2, -0.1], ['dachstube', 4.3, -2, 6.2, -4.4, -0.1], ['winterzimmer', 6.6, 0.5, 5, 2.2, -0.35]];
  for (const [n, ...v] of views) { await at(...v); await sleep(300); await shot(n); }
  // ---- Aktionen
  const spot = async (name, args, word) => { await at(...args); const t = (await info()).prompt || ''; check('Knopf: ' + name, t.includes(word), t); };
  await spot('Kugel', [-5.1, -5.1, -5.9, -5.9, -0.2], 'Christbaumkugel'); await p.keyboard.press('KeyE'); await sleep(300); check('Kugel ausgesucht', (await info()).baubles === 1);
  await spot('Stern', [-4.3, -3.8, -4.3, -4.3, 0.5], 'Stern'); await p.keyboard.press('KeyE'); await sleep(300); check('Stern aus', !(await info()).star);
  await spot('Nussknacker', [5.45, -3.1, 5.45, -4.35, -0.3], 'Nuss'); await p.keyboard.press('KeyE');
  await spot('Modellbahn', [5.4, 0.45, 5.4, 1.75, -0.5], 'Modellbahn'); await p.keyboard.press('KeyE'); await sleep(300); check('Bahn hält', !(await info()).train); await shot('modellbahn');
  await spot('Räuchermännchen', [-5.1, 0.45, -6.25, 0.45, -0.4], 'Räucher'); await p.keyboard.press('KeyE'); await sleep(2500); check('Es raucht', (await info()).smoke > 10); await shot('rauch');
  await spot('Schwibbogen', [0.1, -2.4, 0.1, -1.45, -0.25], 'Schwibbogen'); await p.keyboard.press('KeyE'); await sleep(300); check('Schwibbogen leuchtet', (await info()).arch); await shot('schwibbogen');
  await spot('Spieldose', [0.45, -2.65, 0.45, -3.67, -0.45], 'Spieldose');
  await spot('Pyramide', [-0.55, 4.6, -1.45, 4.7, -0.3], 'Pyramide'); await p.keyboard.press('KeyE'); await sleep(300); check('Pyramide dreht schneller', (await info()).spin > 0.5); await shot('pyramide');
  await spot('Herr Lametta', [0.3, 3.5, 1.5, 3.5, -0.05], 'Lametta'); await shot('theke');
  await spot('Ausgang', [0.15, 4.6, 0.15, 5.6, -0.05], 'Nach draußen'); await p.keyboard.press('KeyE');
  await p.waitForFunction(() => !window.__advent.world.ladenInfo().on, null, { timeout: 60000 }); await sleep(600);
  await W((L) => window.__advent.world.setPlayer(L.door.x, L.door.z, Math.atan2(L.door.x - L.x, L.door.z - L.z), -0.05), L); await sleep(700);
  check('Wieder draußen, Türknopf ist zurück', /Weihnachtsladen/.test(await p.locator('#interact').innerText()));
  check('Keine Skriptfehler', !errs.length, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
