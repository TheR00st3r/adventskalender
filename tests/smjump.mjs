// Schneemobil springt über Kuppen und Schneewellen im Dorf-Umland: abhängig von der Geschwindigkeit (langsam bleibt man unten, schneller fliegt höher
// und weiter), Landung mit Rumms, auch das blaue Mobil; die Wellen liegen frei (keine Wege, Rennstrecke, Gleis, Häuser, Bäume, Teich, Skihang);
// Zufallsstrom unverändert (Bäume, Felsen, zweites Mobil an derselben Stelle wie ohne Wellen geplant); Rennen und Schanze laufen weiter.
//   node tests/smjump.mjs        (Screenshots landen in ../screenshots, Präfix SJ)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3987, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-sj-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-01"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; };
const f1 = (v) => +(+v).toFixed(1);

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /Schneewellen/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), w = (k, ...a) => W(([k, a]) => window.__advent.world[k](...a), [k, a]);
  const sim = () => w('simTime'), game = async (s) => { const t = await sim(); await poll(async () => (await sim()) - t >= s, 600000); };
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });

  // ---- Lage der Wellen ----
  const waves = await W(() => window.__advent.world.features.waves);
  check('Ein paar Schneewellen im Umland', waves.length >= 4, waves.map((q) => f1(q.x) + '/' + f1(q.z) + ' H' + q.H).join(', '));
  const geo = await W(async (waves) => {
    const m = await import('/js/world.js'), w = window.__advent.world, f = w.features, min = (l, x, z) => Math.min(...l.map((q) => Math.hypot((q.x ?? q[0]) - x, (q.z ?? q[1]) - z) - (q.r || 0)));
    return waves.map(({ x, z, R }) => ({ r: Math.hypot(x, z), tree: min(w.treeSpots(), x, z) - R, rock: min(w.rockSpots(), x, z) - R, house: min([...Array(24)].map((_, i) => w.houseInfo(i + 1)), x, z) - R,
      path: w.onPath(x, z, R), loop: min(f.village.loop, x, z) - R, ways: min(f.ways.flat(), x, z) - R, rail: min(f.train.pts, x, z) - R, race: min(f.race.pts, x, z) - R, things: min(f.things, x, z) - R, ice: m.pondSd(x, z) - R }));
  }, waves);
  const bad = geo.map((g, i) => [i, g]).filter(([, g]) => g.r > 90 || g.tree < 0.5 || g.rock < 0.5 || g.house < 4 || g.path || g.loop < 2 || g.ways < 1.5 || g.rail < 5 || g.race < 3 || g.things < 1.5 || g.ice < 3);
  check('Wellen liegen frei (Bäume, Felsen, Häuser, Wege, Loipe, Gleis, Rennstrecke, Dinge, Eis)', !bad.length, JSON.stringify(bad, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));

  // ---- Fahren: zuerst das rote Mobil ----
  const all = await w('smAll'), red = all.find((m) => !m.blue);
  await w('setPlayer', red.x + 1.6, red.z - 0.6, Math.atan2(1.6, -0.6), -0.3); await game(0.3); await w('enterSnowmobile');
  check('Aufgestiegen', await poll(async () => (await w('smInfo')).on, 5000));
  let wv = waves[0];
  const run = async (v, gas, label, shotName) => {   // aus 16 m Abstand vom Dorf her gerade über die Welle
    const ang = wv.lanes.slice().sort((u, v2) => Math.abs(Math.cos(u - Math.atan2(wv.z, wv.x))) - Math.abs(Math.cos(v2 - Math.atan2(wv.z, wv.x))))[0], a = Math.atan2(Math.cos(ang), Math.sin(ang)), sx = wv.x - Math.sin(a) * 16, sz = wv.z - Math.cos(a) * 16;
    await w('smTo', sx, sz, a, v); await game(0.15); await w('smTo', sx, sz, a, v);
    const j0 = (await w('smInfo')).jumps; let maxL = 0, shot1 = false, best = null;
    if (gas) { await p.keyboard.down('KeyW'); if (gas === 'turbo') await p.keyboard.down('ShiftLeft'); }
    const t0 = await sim();
    while ((await sim()) - t0 < 3.2) { const s = await w('smInfo'); maxL = Math.max(maxL, s.lift); if (s.lastAir && s.jumps > j0 && (!best || s.lastAir.t > best.t)) best = s.lastAir; if (shotName && s.crest && !shot1 && s.lift > 0.5) { await w('smCam', { dx: -Math.cos(a) * 9, dy: 2.2, dz: Math.sin(a) * 9 }); await shot(shotName); await w('smCam', null); shot1 = true; } await sleep(30); }
    if (gas) { await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft'); }
    const s0 = await w('smInfo'), jumped = s0.jumps > j0; if (jumped && (!best || s0.lastAir.t > best.t)) best = s0.lastAir; const s = { ...s0, lastAir: best };
    console.log('   ' + label + ': v0 ' + v + ' → gesprungen ' + jumped + ', Höhe ' + f1(maxL) + ' m' + (jumped ? ', ' + f1(s.lastAir.t) + ' s, ' + f1(s.lastAir.dist) + ' m bei ' + f1(s.lastAir.v) + ' m/s, Absprung ' + f1(s.lastAir.vy) + ' m/s, ' + f1(s.lastAir.up) + ' m über Absprung' : ''));
    return { jumped, maxL, air: jumped ? s.lastAir : null, s };
  };
  for (const q of waves.slice(1)) { wv = q; await run(13.5, true, 'Welle ' + f1(q.x) + '/' + f1(q.z)); }
  wv = waves[0];
  const slow = await run(4.5, false, 'langsam');
  check('Langsam über die Welle: bleibt am Boden', !slow.jumped && slow.maxL < 0.05, 'Höhe ' + f1(slow.maxL));
  const mid = await run(11, true, 'zügig', 'SJ1-sprung-rot');
  check('Zügig über die Welle: hebt ab und landet', mid.jumped && mid.maxL > 0.2 && !mid.s.air, f1(mid.maxL) + ' m');
  const fast = await run(17, 'turbo', 'Turbo');
  check('Schneller = höher und weiter', fast.jumped && mid.jumped && fast.air.max > mid.air.max && fast.air.dist > mid.air.dist, f1(fast.air.max) + ' > ' + f1(mid.air?.max) + ' m, ' + f1(fast.air.dist) + ' > ' + f1(mid.air?.dist) + ' m');
  check('Flug bleibt im Rahmen', fast.air.max < 4 && fast.air.dist < 45, f1(fast.air.max) + ' m hoch, ' + f1(fast.air.dist) + ' m weit');
  await w('smSpeed', 0); await game(0.3); await w('smCam', { dx: -6, dy: 3, dz: -6, ly: 0.5 }); await w('smTo', wv.x - 8, wv.z - 8, Math.PI / 4, 0); await game(0.3); await shot('SJ2-welle'); await w('smCam', null);

  // ---- das blaue springt auch ----
  await w('exitSnowmobile', true); await game(0.2);
  const blue = (await w('smAll')).find((m) => m.blue);
  await w('setPlayer', blue.x + 1.7, blue.z, Math.PI / 2, -0.45); await game(0.4); await p.keyboard.press('KeyE');
  check('Aufs blaue Mobil', await poll(async () => (await w('smInfo')).on && (await w('smInfo')).blue, 5000));
  const bl = await run(14, true, 'blau', 'SJ3-sprung-blau');
  check('Das blaue springt auch', bl.jumped && bl.maxL > 0.2, f1(bl.maxL) + ' m');
  await w('exitSnowmobile', true);

  check('Keine Skriptfehler', errs.length === 0, errs.slice(0, 4).join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
