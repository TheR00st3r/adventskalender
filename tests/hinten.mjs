// Ansicht von hinten (thirdperson.js): Umschalten mit V, Wichtel sichtbar vor der Kamera, Augenansicht danach unverändert; dazu Berggasthof, Schanzenbahn, Snowbike und Eislauf
//   node tests/hinten.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3937, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-hinten-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 640, height: 420 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /Bildfehler/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 });
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); }); await sleep(1500);
  const W = (fn, a) => p.evaluate(fn, a), tp = () => W(() => window.__advent.world.tpInfo()), shot = (n) => p.screenshot({ path: path.join(shots, 'HI-' + n + '.png') });
  const poll = async (fn, ms = 40000) => { const end = Date.now() + ms; let r; while (Date.now() < end) { r = await fn(); if (r) return r; await sleep(150); } return null; };
  // Wichtel im Bild: sichtbar, richtige Haltung, Kamera steht hinter ihm auf Abstand
  const hinten = async (name, pose, { karte = false, min = 0.9 } = {}) => { const ok = await poll(async () => { const t = await tp(); return t.active && t.visible && t.pose === pose && t.d >= min && (!karte || t.room.on) && t; }); const t = ok || await tp(); await shot(name.replace(/\W+/g, '-')); check(name, !!ok, JSON.stringify({ an: t.active, sicht: t.visible, pose: t.pose, d: t.d, karte: t.room.on })); };
  const augen = async (name) => check(name + ': eigene Augen', !!await poll(async () => !(await tp()).active));
  const at = (x, z, tx, tz) => W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [x, z, Math.atan2(-(tx - x), -(tz - z))]);

  // ---- Umschalten ----
  await at(0, 14, 0, 0); check('Standard sind die eigenen Augen', !(await tp()).on);
  await p.keyboard.press('KeyV'); await hinten('Dorfplatz', 'walk', { min: 2 });
  { const t = await tp(), me = await W(() => window.__advent.world.getPlayer()); check('Kamera steht hinter dem Wichtel', t.cam[2] > me.z + 1.5 && Math.hypot(t.at[0] - me.x, t.at[2] - me.z) < 0.3, JSON.stringify({ cam: t.cam.map((v) => +v.toFixed(1)), at: t.at.map((v) => +v.toFixed(1)) })); }
  await p.keyboard.press('KeyV'); await augen('V schaltet zurück');
  { const c = (await tp()).cam; await sleep(400); const d = (await tp()).cam, me = await W(() => window.__advent.world.getPlayer()); check('Danach steht die Kamera wieder auf Augenhöhe beim Spieler', Math.hypot(d[0] - me.x, d[2] - me.z) < 0.05 && Math.abs(c[1] - d[1]) < 0.1, d.map((v) => v.toFixed(2)).join(' ')); }
  await p.keyboard.press('KeyV');

  // ---- Schlittschuhe: C dreht, X zieht aus ----
  { const on = () => W(() => window.__advent.world.skateOn()), dreh = () => W(() => window.__advent.world.skateInfo().spins); const b = await W(() => window.__advent.world.features.things.find((t) => /Schlittschuh/.test(t.label))), m = await W(() => window.__advent.world.features.skateArea), l = Math.hypot(b.x - m.x, b.z - m.z);
    await at(b.x + (b.x - m.x) / l * 1.2, b.z + (b.z - m.z) / l * 1.2, b.x, b.z); await sleep(600); await p.keyboard.press('KeyE'); check('Schlittschuhe an', !!await poll(on, 8000)); await hinten('Eislauf', 'skate');
    const n = await dreh(); await p.keyboard.press('KeyC'); check('C = Pirouette', !!await poll(async () => await dreh() > n, 8000)); await sleep(1500); await p.keyboard.press('KeyX'); check('X = ausziehen', !!await poll(async () => !await on(), 8000)); }

  // ---- Berggasthof ----
  const gast = (a, b, zu, og = 0) => W((q) => window.__advent.world.gasthof().at(...q), [a, b, zu, og]), act = (k) => W((k) => window.__advent.world.gasthof().act(k), k);
  await gast(3.4, 6.5, [3.6, 9]); check('Stube geladen', !!await poll(async () => (await W(() => window.__advent.world.gasthof().info())).eg, 60000));
  await hinten('Gasthof Schankraum', 'walk', { karte: true }); await gast(-5.4, 10.05, [-9, 10.05], 1); await hinten('Gasthof Stiege', 'walk', { karte: true }); await gast(14, 4, [14, 8], 1); await hinten('Gasthof Matratzenlager', 'walk', { karte: true });
  await act('lager'); await augen('Liegen'); await act('ende'); await gast(-3.6, 3.7, [-3.45, 4.5]); await act('ofen'); await hinten('Gasthof Ofenbank', 'sit', { karte: true }); await act('ende');
  await gast(-10.4, 5.6, [-11.8, 5.6], 1); await act('rutsche'); await hinten('Reifenrutsche', 'sit', { min: 2 }); await act('ende');

  // ---- Schanzenbahn ----
  await W(() => { const w = window.__advent.world, g = w.gondel(), s = g.spots[0], c = g.plan.ends[0]; w.setPlayer(s.x, s.z, Math.atan2(-(c.x - s.x), -(c.z - s.z)), -0.05); }); await hinten('Gondelsteig', 'walk'); check('Steig: Füße auf dem Deck', await W(() => { const w = window.__advent.world, t = w.tpInfo(), me = w.getPlayer(); return t.at[1] - w.groundAt(me.x, me.z) > 0.15; }));
  await W(() => window.__advent.world.gondelStart(0)); await augen('In der Gondel');
  await W(() => { const w = window.__advent.world; w.setMode('orbit'); w.setMode('walk'); }); await sleep(500);

  // ---- Snowbike ----
  { const m = await W(() => window.__advent.world.smAll().find((q) => q.bike)); await at(m.x, m.z + 1.7, m.x, m.z); await sleep(900); await p.keyboard.press('KeyE'); await hinten('Snowbike', 'sit', { min: 2 });
    const sitz = () => W(() => { const w = window.__advent.world, t = w.tpInfo(), s = w.smInfo(); return Math.hypot(t.at[0] - s.x, t.at[2] - s.z); }); check('Snowbike: Wichtel sitzt auf dem Sattel', !!await poll(async () => await sitz() < 0.15, 15000), (await sitz()).toFixed(2) + ' m'); await p.keyboard.press('KeyX'); check('X = absteigen', !!await poll(async () => !(await W(() => window.__advent.world.smInfo())).on, 8000)); }
  check('Keine Fehler in der Konsole', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { fails++; console.log('FAIL Ausnahme ' + e.stack); } finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'alles bestanden'); process.exit(fails ? 1 : 0);
