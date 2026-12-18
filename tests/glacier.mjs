// Gletscherpfad (Issue #12): Wanderweg an der Außenflanke des Ostkamms, halb zugefrorener Bach mit Trittsteinen (Steinehüpfen), begehbare Gletscherhöhle
//   node tests/glacier.mjs            (startet einen eigenen Server auf PORT 3112; läuft dort schon einer, wird der benutzt)
//   Screenshots landen in ../screenshots (GL*.png)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = +(process.env.PORT || 3112), TOKEN = process.env.ADMIN_TOKEN || 'test', BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let srv = null;
try { if (!(await fetch(BASE + '/health')).ok) throw 0; } catch {
  srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-glacier-')) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
}
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v));
const b = await chromium.launch({ args: GL });
try {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 680 } });
  if (!(process.env.TEST_GPU ? process.env.TEST_GPU !== '0' : process.platform === 'win32')) await ctx.addInitScript(() => { try { localStorage.setItem('gfx', 'niedrig'); } catch {} });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(120000);
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); localStorage.removeItem('glacier'); window.__advent.world.setMode('walk'); });
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.glacierInfo()), shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
  const go = (x, z, tx, tz, pitch = -0.1) => W(([x, z, y, pt]) => window.__advent.world.setPlayer(x, z, y, pt), [x, z, yawTo(x, z, tx, tz), pitch]);
  const me = () => W(() => window.__advent.world.getPlayer());
  const cave = (t) => W((t) => window.__advent.world.glacier().caveAt(t), t), stone = (i) => W((i) => window.__advent.world.glacier().stoneAt(i), i), bank = (sd) => W((sd) => window.__advent.world.glacier().spot(sd), sd);

  // --- Lage ---
  const f = await W(() => window.__advent.world.features.glacier);
  check('Karte: Gletscherhöhle eingetragen, Weg vorhanden', !!f && f.way.length > 40, J({ n: f?.way.length, x: f?.x, z: f?.z }));
  const I0 = await info(); check('Start: nichts gefunden, vier Trittsteine (zwei Felsen, zwei Schollen)', I0.stones.length === 4 && I0.stones.filter((s) => s.kind === 'floe').length === 2 && !I0.heart && !I0.best, J(I0));

  // --- Weg: abgehen (Shift = laufen), Stück für Stück ---
  const pts = f.way, cr0 = await W(() => window.__advent.world.glacier().cross); let stuck = null, maxSlope = 0, worst = null;
  const h = (x, z) => W(([x, z]) => window.__advent.world.groundAt(x, z), [x, z]);
  for (let i = 0; i + 4 < pts.length; i += 4) {
    const a = pts[i], c = pts[i + 4], d = Math.hypot(c.x - a.x, c.z - a.z); if (d > 12 || [a, c].some((q) => Math.hypot(q.x - cr0.x, q.z - cr0.z) < 6)) continue;   // die Furt wird weiter unten geprüft
    { const sl = Math.abs((await h(c.x, c.z)) - (await h(a.x, a.z))) / d; if (sl > maxSlope) { maxSlope = sl; worst = { a, c }; } }
    await go(a.x, a.z, c.x, c.z); await p.keyboard.down('Shift'); await p.keyboard.down('KeyW'); await sleep(Math.max(300, d / 4.6 * 1000)); await p.keyboard.up('KeyW'); await p.keyboard.up('Shift');
    const q = await me(); if (Math.hypot(q.x - c.x, q.z - c.z) > 2.6) { stuck = { from: a, to: c, at: q }; break; }
  }
  check('Weg: lässt sich abgehen (kein Baum, Fels oder Rand im Weg)', !stuck, J(stuck || {}));
  const iTop = await info(); check('Weg: führt bis zur Bergstation (Gipfelplatz erreicht)', !stuck && iTop.top === true && Math.hypot(pts.at(-1).x - 52, pts.at(-1).z + 326) < 8, J({ top: iTop.top, end: pts.at(-1), n: pts.length }));
  check('Weg: nirgends steiler als 100 % (kurze Rampen, sonst Kehren)', maxSlope < 1.0, 'max ' + maxSlope.toFixed(2) + ' ' + J(worst));

  // --- Furt: Steinehüpfen ---
  { const w = await bank(1); await go(w.x, w.z, w.x, w.z); await sleep(500); }   // Test steht sonst noch am Wegende (Ostufer)
  const s0 = await stone(0), s1 = await stone(1), s2 = await stone(2), cr = await W(() => window.__advent.world.glacier().cross);
  await go(s0.x, s0.z, s1.x, s1.z, -0.35); await sleep(600); await shot('GL1-furt');
  let i1 = await info(); check('Furt: auf dem Felsen stehen = trocken, Lauf beginnt', i1.riding && i1.falls === 0, J(i1));
  await go(s1.x, s1.z, s2.x, s2.z, -0.35); await sleep(500);
  i1 = await info(); check('Furt: Scholle trägt kurz', i1.falls === 0 && i1.stones[1].sink < 0.5, J(i1.stones[1]));
  await sleep(2200); const i2 = await info(); const pl = await me();
  check('Furt: Scholle kippt, man fällt hinein und steht wieder am Ufer', i2.falls === 1 && !i2.riding && Math.hypot(pl.x - cr.x, pl.z - cr.z) > 2.5, J({ falls: i2.falls, riding: i2.riding, at: pl }));
  await go(s0.x, s0.z, s2.x, s2.z); await sleep(500); await go(s2.x, s2.z, s2.x, s2.z); await sleep(400);
  const east = await bank(-i2.west); await go(east.x, east.z, east.x, east.z - 1); await sleep(900);
  const i3 = await info(); check('Furt: drüben angekommen – Bestzeit gespeichert', i3.best > 0 && !i3.riding, J(i3));
  const st = await W(() => JSON.parse(localStorage.getItem('glacier') || 'null')); check('Furt: Stand liegt in localStorage', st?.best > 0 && st.falls === 1, J(st));
  const w0 = await bank(i2.west); await go(w0.x, w0.z, cr.x, cr.z);
  await p.keyboard.down('KeyW'); await sleep(1800); await p.keyboard.up('KeyW'); await sleep(300);
  const i4 = await info(); check('Furt: ohne Stein ins Wasser laufen = platsch', i4.falls >= 2, J({ falls: i4.falls }));

  // --- Höhle ---
  const t0 = await cave(0); const q0 = await cave(0.02);
  await go(t0.x - (q0.x - t0.x) * 8, t0.z - (q0.z - t0.z) * 8, t0.x, t0.z, 0); await sleep(1000); await shot('GL2-portal');
  let prev = t0; const noHall = await info(); check('Höhle: draußen nicht „drin“', !noHall.inCave);
  for (let k = 0; k <= 10; k++) {
    const a = await cave(k / 10), n = await cave(Math.min(1, k / 10 + 0.1));
    await go(a.x, a.z, n.x, n.z, 0); await p.keyboard.down('KeyW'); await sleep(k === 0 ? 400 : 600); await p.keyboard.up('KeyW'); prev = a;
    if (k === 3) { await sleep(800); await shot('GL3-gang'); }
  }
  const hall = await W(() => window.__advent.world.glacier().hall);
  await go(hall.x + 1.5, hall.z + 1, hall.x, hall.z, 0); await sleep(1200); await shot('GL4-halle');
  const i5 = await info(); check('Höhle: Gang begehbar, Herz des Gletschers gefunden', i5.inCave && i5.heart, J(i5));
  const pm = await me(); check('Höhle: man bleibt in der Röhre (Wände halten)', Math.hypot(pm.x - hall.x, pm.z - hall.z) < 6, J(pm));
  await go(t0.x - (q0.x - t0.x) * 20, t0.z - (q0.z - t0.z) * 20, t0.x, t0.z, 0.0); await sleep(300);
  await W(([x, z]) => window.__advent.world.setPlayer(x + 14, z + 8, 0.6, -0.12), [f.x, f.z]); await sleep(1200); await shot('GL5-aussen');
  // --- Kletterwand: Felsstufe im Hang ---
  const wl = await W(() => window.__advent.world.glacier().wall), gz = (x, z) => W(([x, z]) => window.__advent.world.groundAt(x, z), [x, z]);
  check('Kletterwand: Stufe ist im Gelände (Fuß tiefer als oben)', wl.h > 6, J(wl));
  await go(wl.foot.x, wl.foot.z + 3, wl.foot.x, wl.foot.z - 5, 0); await sleep(400);
  await p.keyboard.down('KeyW'); await sleep(2600); await p.keyboard.up('KeyW'); await sleep(300);
  const c1 = (await info()).climb; check('Kletterwand: Lauf auf den Fuß startet das Klettern', c1.mode === 1 && c1.up, J(c1));
  await shot('GL6-wand');
  { // Hände abwechselnd (A links, D rechts; an den Ruhegriffen 4 und 9 egal), an den Ruhegriffen erst Kraft tanken
    const nl = (n) => ([4, 9].includes(n) ? 'KeyA' : n % 2 ? 'KeyD' : 'KeyA'); let wrong = false;
    await p.keyboard.press('KeyD', { delay: 120 }); await sleep(300); const w1 = (await info()).climb; wrong = w1.n === 0; check('Klettern: falsche Hand kostet Kraft, kein Griff', wrong, J(w1));
    for (let k = 0; k < 120; k++) { const c = (await info()).climb; if (c.mode !== 1) break; if (c.n >= 1 && [5, 10].includes(c.n) && c.stam < 0.85) { await sleep(250); continue; } await p.keyboard.press(nl(c.n), { delay: 120 }); await sleep(260); }
    await sleep(1500); }
  const c2 = await info(), pt = await me(); check('Kletterwand: oben auf dem Fels angekommen', c2.climb.mode === 0 && Math.hypot(pt.x - wl.top.x, pt.z - wl.top.z) < 1.5, J({ c: c2.climb, pt }));
  await shot('GL6-gipfel');
  await go(wl.top.x, wl.top.z - 2.2, wl.top.x, wl.top.z + 5, 0); await sleep(300);
  await p.keyboard.down('KeyW'); await sleep(1800); await p.keyboard.up('KeyW'); await sleep(400);
  const c3 = (await info()).climb; check('Kletterwand: an der Kante am Seil hinunter', c3.mode === 1, J({ c3, at: await me() }));
  await p.keyboard.down('KeyS'); for (let k = 0; k < 220 && (await info()).climb.mode; k++) await sleep(100); await p.keyboard.up('KeyS'); await sleep(500);
  const c4 = (await info()).climb, pf = await me(); check('Kletterwand: unten wieder zu Fuß', c4.mode === 0 && pf.z > wl.foot.z, J({ c4, pf }));
  check('Keine Seitenfehler', !errs.length, errs.join(' | '));
  await ctx.close();
} finally {
  await b.close(); srv?.kill();
}
console.log(fails ? `\n${fails} FEHLER` : '\nAlles gut.'); process.exit(fails ? 1 : 0);
