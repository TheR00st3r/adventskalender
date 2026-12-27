// Zweites Schneemobil am östlichen Dorfrand: freier Standplatz, blau und getunt (schneller), unabhängig vom ersten, bleibt beim Absteigen stehen, ohne Startrecht beim Rennen
//   node tests/snowmobile2.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3991, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-s2-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-01"}' });   // erster Tag: nichts weiter freigeschaltet
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = [], warns = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Schneemobil/.test(m.text())) warns.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), all = () => W(() => window.__advent.world.smAll());
  const game = async (sec) => { const t0 = await W(() => window.__advent.world.simTime()); await poll(async () => (await W(() => window.__advent.world.simTime())) - t0 >= sec, 600000); };
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const [a, c] = await all();
  check('Erstes und zweites Schneemobil', !!c && !warns.length, c ? `zweites bei ${c.x} / ${c.z}` : warns.join());
  check('Das zweite ist blau, das erste nicht', c.blue === true && a.blue === false);
  const geo = await W(([x, z]) => {
    const w = window.__advent.world, f = w.features, min = (l) => Math.min(...l.map((q) => Math.hypot((q.x ?? q[0]) - x, (q.z ?? q[1]) - z) - (q.r || 0)));
    return { tree: min(w.treeSpots()), rock: min(w.rockSpots()), house: min([...Array(24)].map((_, i) => w.houseInfo(i + 1))), path: w.onPath(x, z, 2), loop: min(f.village.loop), ways: min(f.ways.flat()), rail: min(f.train.pts), race: min(f.race.pts), r: Math.hypot(x, z) };
  }, [c.x, c.z]);
  check('Standplatz frei: Bäume, Felsen, Häuser, Wege, Loipe, Bahn, Rennstrecke', geo.tree >= 4 && geo.rock >= 2 && geo.house >= 5 && !geo.path && geo.loop >= 4 && geo.ways >= 3 && geo.rail >= 7 && geo.race >= 7, JSON.stringify(geo, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));

  // zu Fuß schräg davor: Knopf, Aufsteigen mit E
  const side = [c.x + Math.cos(c.h) * 1.9, c.z - Math.sin(c.h) * 1.9];
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), side); await W(() => window.__advent.world.lookAtThing('Schneemobil', -0.25)); await game(0.4);
  check('Knopf „Blaues Schneemobil fahren“ erscheint', await poll(async () => /Blaues Schneemobil fahren/.test(await btn()), 15000));
  await W(([x, z, h]) => window.__advent.world.setPlayer(x + Math.sin(h) * 5 + Math.cos(h) * 3, z + Math.cos(h) * 5 - Math.sin(h) * 3, h + Math.atan2(3, 5), -0.15), [c.x, c.z, c.h]); await game(0.4); await shot('S1-schneemobil-ostrand');
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), side); await W(() => window.__advent.world.lookAtThing('Schneemobil', -0.25)); await game(0.4);
  await p.keyboard.press('KeyE');
  check('Aufgestiegen auf das zweite', await poll(async () => (await all())[1].on, 5000) && !(await all())[0].on);
  await p.keyboard.down('KeyW'); await game(1.5); await p.keyboard.up('KeyW'); await shot('S2-schneemobil-fahrt'); await p.keyboard.press('KeyE'); await game(0.3);
  let [a1, c1] = await all();
  check('Fährt los und bleibt beim Absteigen stehen', !c1.on && Math.hypot(c1.x - c.x, c1.z - c.z) > 3 && Math.hypot(c1.thing.x - c1.x, c1.thing.z - c1.z) < 0.01, Math.hypot(c1.x - c.x, c1.z - c.z).toFixed(1) + ' m');
  check('Das erste bleibt unberührt', a1.x === a.x && a1.z === a.z && a1.thing.x === a.x);

  // erstes fahren: das zweite bleibt
  await W(([x, z]) => window.__advent.world.setPlayer(x + 1.6, z - 0.6, Math.atan2(1.6, -0.6), -0.3), [a.x, a.z]); await game(0.4);
  await p.keyboard.press('KeyE'); check('Aufgestiegen auf das erste', await poll(async () => (await all())[0].on, 5000));
  await p.keyboard.down('KeyW'); await game(1.0); await p.keyboard.up('KeyW'); await W(() => window.__advent.world.exitSnowmobile());
  const [a2, c2] = await all();
  check('Unabhängig: erstes weitergefahren, zweites steht noch', Math.hypot(a2.x - a.x, a2.z - a.z) > 1 && c2.x === c1.x && c2.z === c1.z && c2.thing.x === c1.x);

  // Tempo: gleiche Ausgangslage, gleiche Zeit – das blaue ist spürbar schneller (mit Turbo auf freier Bahn)
  const top = async () => {
    await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW');
    const v = await W(() => { const w = window.__advent.world, st = w.features.race.start; let v = 0; w.smTo(st.x, st.z, 0, 0); for (let i = 0; i < 200; i++) { w.smTo(st.x, st.z, 0); w.raceSim(1 / 60); v = Math.max(v, w.smInfo().v); } w.smSpeed(0); return v; });
    await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft'); return v;
  };

  // Mit dem blauen kein Rennen: kein Knopf an der Startlinie, E steigt nur ab; es wird nicht versetzt, solange es nicht im Weg steht
  await W(([x, z, h]) => window.__advent.world.smPlace(x, z, h), [a.x, a.z, a.h]);
  const start = await W(() => window.__advent.world.features.race.start);
  await W(([x, z]) => { const w = window.__advent.world; w.setPlayer(x + 1.6, z, Math.PI / 2, -0.45); }, [c1.x, c1.z]); await game(0.4); await p.keyboard.press('KeyE');
  check('Wieder aufs blaue', await poll(async () => (await all())[1].on, 5000));
  await W(([x, z]) => { const w = window.__advent.world; w.smPlace(x + 4, z, 0); w.smSpeed(0); }, [start.x, start.z]); await game(0.6); await shot('S3-blau-an-der-startlinie');
  const label = await btn();
  check('Kein „Rennen starten“ mit dem blauen', !/Rennen/.test(label), label);
  const vb = await top();
  await W(() => window.__advent.world.exitSnowmobile(true)); await W(([x, z]) => window.__advent.world.smPlace(x, z, 0), [c1.x, c1.z]);
  await W(([x, z]) => window.__advent.world.setPlayer(x + 1.6, z, Math.PI / 2, -0.45), [a.x, a.z]); await game(0.4); await W(() => window.__advent.world.lookAtThing('Schneemobil')); await game(0.3);
  await p.keyboard.press('KeyE'); check('Aufs rote an der Startlinie', await poll(async () => (await all())[0].on, 5000));
  const vr = await top();
  check('Blau ist schneller als Rot', vb > vr * 1.15, vb.toFixed(1) + ' gegen ' + vr.toFixed(1) + ' m/s');
  // Rennen mit dem roten: das blaue steht abseits und bleibt dort
  const spot = [c1.x, c1.z];
  await W(([x, z, h]) => window.__advent.world.smPlace(x, z, h), [a.x, a.z, a.h]); await W(([x, z]) => { const w = window.__advent.world; w.smTo(x + 4, z, 0, 0); }, [start.x, start.z]); await game(0.3);
  const prompt = await poll(async () => /Rennen starten/.test(await btn()), 8000);
  check('Rennen startet mit dem roten', prompt && (await p.keyboard.press('KeyE'), await poll(() => W(() => window.__advent.world.raceInfo().on), 5000)));
  const [, c3] = await all();
  check('Das blaue bleibt, wo es steht', Math.hypot(c3.x - spot[0], c3.z - spot[1]) < 0.1, c3.x.toFixed(1) + ' / ' + c3.z.toFixed(1));
  await W(() => window.__advent.world.exitSnowmobile(true));
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
