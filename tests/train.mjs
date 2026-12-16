// PolarXpress: Lage (Lichtraum frei von Häusern, Dingen, Bäumen, Felsen, Teich und anderen Spielen), Schneemobil und Rodelbahn unverändert und benutzbar,
// Treppe und Bahnsteig begehbar, Einfahrt, Einsteigen, Sitzen, durch beide Wagen gehen, Kakao, Pfeife, Singen, ganze Runde mit Lochung, Fahrkarte nach dem
// Neuladen, vorzeitig aussteigen (auch am Viadukt), Übersicht / „Heute“ / Türchen / Hilfe während der Fahrt, gemerkte Position, Handy hoch und quer
//   node tests/train.mjs        (Screenshots landen in ../screenshots, Präfix PX)
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { GL } from './gl.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3984, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-px-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-06"}' });
// Abfragen warten großzügig (x6): im Software-Rendering dauert ein Bild oft eine halbe Sekunde
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms * 6; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: GL });
const open = async (opts, ctx0) => {
  const ctx = ctx0 || await b.newContext(opts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { const real = performance.now.bind(performance); window.__skew = 0; performance.now = () => real() + window.__skew; });
  const warp = (n) => p.evaluate((n) => { window.__warp = n; }, n), WARP = Number(process.env.WARP || 10);
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1000); await p.evaluate(() => document.getElementById('admin')?.remove()); };
  await load();
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.trainInfo()), sim = () => W(() => window.__advent.world.simTime());
  const wait = async (s) => { const t = await sim(); if (s >= 3) await warp(WARP); while ((await sim()) - t < s) await sleep(s >= 3 ? 20 : 60); if (s >= 3) await warp(1); };   // Spielzeit
  const act = (k, v) => W(([k, v]) => window.__advent.world.trainAct(k, v), [k, v]), speed = (k) => W((k) => window.__advent.world.trainSpeed(k), k);
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const label = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const built = () => poll(async () => { await W(() => window.__advent.world.trainEnsure()); return (await info()).built; }, 120000);
  const F = await W(() => window.__advent.world.features.train), st = F.station;
  const S = (lx, lz) => ({ x: st.x + lx * Math.cos(st.rot) + lz * Math.sin(st.rot), z: st.z - lx * Math.sin(st.rot) + lz * Math.cos(st.rot) });   // Bahnhofs-Koordinaten -> Welt (+x Fahrtrichtung, +z Gleis)
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const state = async (s, ms = 240000) => { await warp(WARP); const ok = await poll(async () => (await info()).state === s, ms); await warp(1); return ok; };
  // Zug herholen und an der offenen Tür einsteigen (schnell)
  const arriveNow = async () => { await built(); await act('arrive'); await poll(async () => { const i = await info(); if (i.state === 'arriving' || i.state === 'return') await act('now'); return i.state === 'waiting'; }, 120000); };
  const boardNow = async (ci = 0) => { const bt = (await info()).board[ci]; await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [bt.x, bt.z, st.rot + Math.PI]); await wait(0.3); await act('board', ci); return poll(async () => (await info()).on, 10000); };
  return { ctx, p, errs, W, info, wait, act, speed, shot, label, built, F, st, S, yawTo, state, arriveNow, boardNow, load };
};
try {
  const g = await open({ viewport: { width: 1000, height: 640 } }), { p, W, info, wait, act, speed, shot, label, built, F, st, S, yawTo, state, arriveNow, boardNow } = g;
  // ---- Lage ----
  const deg = (Math.atan2(st.z, st.x) * 180 / Math.PI + 360) % 360, rad = Math.hypot(st.x, st.z);
  check('Bahnhof am Dorfrand (hinten, zwischen Rodelhang und Backstube)', deg > 285 && deg < 310 && rad > 45 && rad < 58, deg.toFixed(0) + '°, r ' + rad.toFixed(1));
  check('Strecke ist eine geschlossene Runde ums Dorf (500-560 m)', F.len > 500 && F.len < 560 && Math.hypot(F.pts[0][0] - F.pts.at(-1)[0], F.pts[0][1] - F.pts.at(-1)[1]) < 4, F.len.toFixed(1) + ' m');
  const geo = await W(() => { const w = window.__advent.world, f = w.features, env = w.trainEnvelope(1.8), hs = [...Array(24)].map((_, i) => w.houseInfo(i + 1)), sled = f.things.find((t) => /Rodeln/.test(t.label)), sr = Math.hypot(sled.x, sled.z);
    const pond = f.pond, pl = Math.hypot(pond.x1 - pond.x0, pond.z1 - pond.z0), pondSd = (x, z) => { const t = Math.max(0, Math.min(pl, ((x - pond.x0) * (pond.x1 - pond.x0) + (z - pond.z0) * (pond.z1 - pond.z0)) / pl)); return Math.hypot(x - pond.x0 - (pond.x1 - pond.x0) / pl * t, z - pond.z0 - (pond.z1 - pond.z0) / pl * t) - pond.r; };
    const obs = [...hs.map((h) => ({ n: 'Haus', x: h.x, z: h.z, r: 4.2 })), ...w.treeSpots().map((t) => ({ n: 'Baum', ...t })), ...w.rockSpots().map((t) => ({ n: 'Fels', ...t })), ...f.lamps.map((l) => ({ n: 'Laterne', x: l.x, z: l.z, r: 0.4 })),
      ...f.things.filter((t) => Math.abs(t.x) < 500 && !/Einsteigen/.test(t.label)).map((t) => ({ n: t.label, x: t.x, z: t.z, r: 2.0 })), { n: 'Schneeballschlacht', x: f.snowfight.x, z: f.snowfight.z, r: 10 }, { n: 'Backstube', x: f.bakery.x, z: f.bakery.z, r: 4.6 },
      { n: 'Wäldchen', x: f.grove.x, z: f.grove.z, r: 8.6 }, { n: 'Feuer', ...f.fire, r: 2 }, { n: 'Stand', ...f.stall, r: 2.6 }, { n: 'Schneemobil', x: w.smInfo().x, z: w.smInfo().z, r: 1.3 }];
    for (let r = 43; r <= sr; r += 1) obs.push({ n: 'Rodelbahn', x: sled.x / sr * r, z: sled.z / sr * r, r: 2.2 });
    const hits = new Map(); let pondMin = 99, sledMin = 99;
    for (const e of env) { for (const o of obs) { const d = Math.hypot(e.x - o.x, e.z - o.z) - o.r; if (d < 0) hits.set(o.n + '@' + e.s, d.toFixed(2)); if (o.n === 'Rodelbahn') sledMin = Math.min(sledMin, d); } pondMin = Math.min(pondMin, pondSd(e.x, e.z)); }
    return { hits: [...hits.entries()].slice(0, 8), pondMin, sledMin, n: env.length, sled, sm: w.smInfo() }; });
  check('Lichtraum (±1,8 m) der ganzen Runde frei von Häusern, Dingen, Bäumen, Felsen, Laternen, Spielen', !geo.hits.length, geo.n + ' Punkte ' + JSON.stringify(geo.hits));
  check('Lichtraum bleibt vom Teich (Eis) weg', geo.pondMin > 3, 'Abstand ' + geo.pondMin.toFixed(1) + ' m');
  check('Rodelbahn bleibt unberührt (Strecke führt außen um den Start)', geo.sledMin > 1 && Math.abs(geo.sled.x + 30.6) < 0.2 && Math.abs(geo.sled.z + 78.2) < 0.2, 'Abstand ' + geo.sledMin.toFixed(1) + ' m');
  { const sl = await W(() => window.__advent.world.raceSite().slots.player); check('Schneemobil parkt an der Startlinie des Rennens (nicht mehr bei 8.2 / -43.2)', Math.abs(geo.sm.x - sl.x) < 0.06 && Math.abs(geo.sm.z - sl.z) < 0.06); }
  check('Modelle (Bahnhof, Strecke, Zug) nachgeladen', await built() && Object.values((await info()).models).every(Boolean), JSON.stringify((await info()).models));
  // ---- Wolfswald: weit weg vom Dorf, Wald und Wölfe auf der dorfabgewandten Seite, nichts auf Bäumen/Felsen; Heulen nur im Zug am Wald oder zu Fuß dicht dran ----
  await W(() => { const a = window.__advent.audio, o = a.howl; window.__howls = 0; a.howl = function (...x) { window.__howls++; return o.apply(this, x); }; });
  const howls = () => W(() => window.__howls);
  { const wf = await W(() => { const w = window.__advent.world, wo = w.trainAct('wolves'), hs = [...Array(24)].map((_, i) => w.houseInfo(i + 1)), obs = w.treeSpots().concat(w.rockSpots()), r = (q) => Math.hypot(q.x, q.z);
      const mh = (q) => Math.min(...hs.map((h) => Math.hypot(h.x - q.x, h.z - q.z))), near = hs.reduce((a, h) => (Math.min(...wo.list.map((q) => Math.hypot(h.x - q.x, h.z - q.z))) < Math.min(...wo.list.map((q) => Math.hypot(a.x - q.x, a.z - q.z))) ? h : a));
      return { n: wo.firs.length, nw: wo.list.length, wolf: Math.min(...wo.list.map(mh)), fir: Math.min(...wo.firs.map(mh)), outer: wo.firs.filter((q) => r(q) > 86).length, rW: wo.list.map(r), rMax: Math.max(...wo.firs.map(r)),
        clash: wo.firs.filter((q) => obs.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 0.3)).length + wo.list.filter((q) => obs.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 1.2)).length, near: { x: near.x, z: near.z } }; });
    check('Wolfswald: Wölfe draußen hinter dem Gleis (r 92-106), > 55 m vom nächsten Haus', wf.nw === 4 && wf.rW.every((x) => x > 92 && x < 106) && wf.wolf > 55, wf.rW.map((x) => x.toFixed(0)).join('/') + ', Haus ' + wf.wolf.toFixed(1) + ' m');
    check('Wolfswald: Tannen vor allem dorfabgewandt (≥ 75 %), > 38 m vom nächsten Haus, im Dunst (r ≤ 116), nicht auf Bäumen/Felsen', wf.outer / wf.n >= 0.75 && wf.fir > 38 && wf.rMax <= 116.5 && !wf.clash, `${wf.outer}/${wf.n} außen, Haus ${wf.fir.toFixed(1)} m, r bis ${wf.rMax.toFixed(0)}, Überschneidungen ${wf.clash}`);
    const h0 = await howls(); await W(([x, z]) => window.__advent.world.setPlayer(x * 0.9, z * 0.9, 0, 0), [wf.near.x, wf.near.z]); await wait(4); await W(() => window.__advent.world.setPlayer(0, 6, 0, 0)); await wait(4);
    check('Im Dorf (Dorfmitte und Haus am nächsten zum Wald) heulen keine Wölfe', (await howls()) === h0, ((await howls()) - h0) + ' Aufrufe'); }
  // ---- Schneemobil und Rodeln weiter benutzbar ----
  await W(() => { const w = window.__advent.world, s = w.smInfo(); w.setPlayer(s.x + 1.2, s.z, 0); }); await wait(0.3); await W(() => window.__advent.world.enterSnowmobile());
  check('Schneemobil: aufsteigen', (await W(() => window.__advent.world.smInfo())).on);
  await p.keyboard.down('KeyW'); await wait(1.2); await p.keyboard.up('KeyW'); await W(() => window.__advent.world.exitSnowmobile());
  check('Schneemobil: fahren und absteigen', !(await W(() => window.__advent.world.smInfo())).on);
  await W(() => window.__advent.world.smPlace(8.206544254592911, -43.22791495547071, Math.atan2(-8.206544254592911, 43.22791495547071)));
  await W(([x, z]) => window.__advent.world.setPlayer(x + 1, z, 0), [geo.sled.x, geo.sled.z]); await W(() => window.__advent.world.startSled());
  check('Rodeln startet', await poll(() => W(() => window.__advent.world.sledOn()), 5000)); await wait(1.0); await W(() => window.__advent.world.stopSled());
  await speed(1);

  // ---- Bahnhof: vom Dorf aus, Treppe, Bahnsteig, Kanten ----
  await W(() => window.__advent.world.setMode('walk'));
  { const a = S(9, -15); await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, 0.02), [a.x, a.z, yawTo(st.x - a.x, st.z - a.z)]); await wait(0.6); await shot('PX1-bahnhof-vom-dorf'); }
  // Treppe am Westende (lokal +x) hinauf, neben dem Dachpfosten in der Treppenmitte vorbei
  const foot = S(8.3, -1.9), fwd = S(-1, -1.9); await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.15), [foot.x, foot.z, yawTo(fwd.x - foot.x, fwd.z - foot.z)]);
  await p.keyboard.down('KeyW'); await wait(1.6); await p.keyboard.up('KeyW'); await wait(0.3);
  { const fl = await act('floor'), cy = (await info()).cam[1]; check('Treppe hinauf auf den Bahnsteig (Höhe 1 m)', fl === 1 && cy > 2.5, 'Boden ' + fl + ', Augenhöhe ' + cy.toFixed(2)); }
  await shot('PX2-bahnsteig');
  // von hinten (Dorfseite) gegen die Bahnsteigkante: bleibt unten
  { const a = S(2, -5.2), t = S(2, 0); await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y), [a.x, a.z, yawTo(t.x - a.x, t.z - a.z)]); await wait(0.2);
    await p.keyboard.down('KeyW'); await wait(1.2); await p.keyboard.up('KeyW'); const q = await W(() => window.__advent.world.getPlayer()), lz = (q.x - st.x) * Math.sin(st.rot) + (q.z - st.z) * Math.cos(st.rot);
    check('Bahnsteig-Rückseite ist eine Mauer (nur über die Treppe hinauf)', (await act('floor')) === 0 && lz < -3.3, 'lokal z ' + lz.toFixed(2)); }
  { const a = S(-3, -9); const t = S(-3, -4); await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y), [a.x, a.z, yawTo(t.x - a.x, t.z - a.z)]); await p.keyboard.down('KeyW'); await wait(1.5); await p.keyboard.up('KeyW');
    const q = await W(() => window.__advent.world.getPlayer()), lz = (q.x - st.x) * Math.sin(st.rot) + (q.z - st.z) * Math.cos(st.rot); check('Bahnhofshaus hält auf', lz < -6.2, 'lokal z ' + lz.toFixed(2)); }

  // ---- Einfahrt ----
  { const a = S(0.9, -1.2), t = S(-30, 1.8); await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.02), [a.x, a.z, yawTo(t.x - a.x, t.z - a.z)]); }
  await built(); await speed(1);
  check('Zug kommt, sobald man am Bahnhof ist', await poll(async () => ['arriving', 'waiting'].includes((await info()).state), 20000), (await info()).state);
  await wait(4); await shot('PX3-einfahrt');
  await speed(4); check('Zug hält am Bahnsteig, Türen offen', await state('waiting', 180000) && (await info()).doors); await speed(1);
  check('Schaffner ruft „Alle einsteigen!“', await poll(async () => /Alle einsteigen/.test(await W(() => document.getElementById('bubbles').innerText)), 8000));
  check('Schaffner weist auf die Nordpolfahrt am 24. hin', await poll(async () => /24\. Dezember.*Nordpol/.test(await W(() => document.getElementById('bubbles').innerText)), 12000), await W(() => document.getElementById('bubbles').innerText));
  { const vs = await act('vehicles'), sx = vs.map((v) => { const dx = v.x - st.x, dz = v.z - st.z; return { n: v.n, lx: dx * Math.cos(st.rot) - dz * Math.sin(st.rot), lz: dx * Math.sin(st.rot) + dz * Math.cos(st.rot) }; });
    check('Personenwagen stehen gerade am Bahnsteig (Gleismitte 1,8 m vor der Kante)', sx.filter((v) => /car|choco/i.test(v.n)).every((v) => Math.abs(v.lz - 1.8) < 0.05), JSON.stringify(sx.map((v) => v.n + ':' + v.lx.toFixed(1) + '/' + v.lz.toFixed(2)))); }
  await shot('PX4-schaffner');
  // beide Treppen frei: von jedem Treppenfuß in mehreren Spuren hinauf, bis weit auf den Bahnsteig (an Dachpfosten, Uhr, Geschenken, Laterne, Bäumchen vorbei)
  const lzOf = (q) => (q.x - st.x) * Math.sin(st.rot) + (q.z - st.z) * Math.cos(st.rot), lxOf = (q) => (q.x - st.x) * Math.cos(st.rot) - (q.z - st.z) * Math.sin(st.rot);
  for (const [side, lanes] of [[1, [-0.75, -1.35, -1.9]], [-1, [-1.35, -1.55]]]) for (const lane of lanes) {
    await act('setFloor', 0); const end = side > 0 ? 5.6 : 25.6, a = S(side * (end + 3), lane), t = S(side * (end - 3.1), lane); await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.1), [a.x, a.z, yawTo(t.x - a.x, t.z - a.z)]); await wait(0.2);
    await p.keyboard.down('KeyW'); const ok = await poll(async () => side * lxOf(await W(() => window.__advent.world.getPlayer())) < end - 2.2, 4000); await p.keyboard.up('KeyW'); await wait(0.2);
    const q = await W(() => window.__advent.world.getPlayer()), fl = await act('floor');
    check('Treppe ' + (side > 0 ? '+x (links vom Dorf aus)' : '-x (rechts vom Dorf aus)') + ', Spur ' + lane + ': frei hinauf bis auf den Bahnsteig', ok && fl === 1, 'lokal x ' + lxOf(q).toFixed(2) + ' z ' + lzOf(q).toFixed(2) + ' Boden ' + fl);
    if (side > 0 && lane === -1.35) { await W(([x, z]) => { const w = window.__advent.world, q = w.getPlayer(); w.setPlayer(q.x, q.z, Math.atan2(-(x - q.x), -(z - q.z)), -0.1); }, [S(9, -1.35).x, S(9, -1.35).z]); await wait(0.4); await shot('PY1-treppe-links-frei'); }
  }
  // Werbetafel: beidseitig beschriftet, vom Bahnsteig, von der Dorfseite und von weitem lesbar
  { const bi = await W(() => window.__advent.world.trainBoard()); check('Werbetafel: Schrift auf beiden Seiten', bi.planes === 2 && bi.now === false, JSON.stringify(bi)); }
  const view = async (name, lx, lz, tx, tz, pitch = 0, fl = 0) => { await act('setFloor', fl); const a = S(lx, lz), t = S(tx, tz); await W(([x, z, y, pi]) => window.__advent.world.setPlayer(x, z, y, pi), [a.x, a.z, yawTo(t.x - a.x, t.z - a.z), pitch]); await wait(0.6); await shot(name); };
  await view('PY2-tafel-vom-bahnsteig', 2.3, -1.8, 2.3, -4.45, 0, 1);
  await view('PY3-tafel-bahnsteig-schraeg', 0.2, -1.6, 2.3, -4.45, 0, 1);
  await view('PY4-tafel-dorfseite', 2.3, -11, 2.3, -4.45, 0.1);
  await view('PY5-tafel-von-weitem', -6, -30, 2.3, -4.45, 0.06);
  await W(() => window.__advent.world.setDay('2026-12-24')); await wait(0.3);
  check('Ab dem 24.: Tafel sagt „heute“ (ohne Neuladen)', (await W(() => window.__advent.world.trainBoard())).now === true);
  await view('PY6-tafel-am-24', 2.3, -1.8, 2.3, -4.45, 0, 1);
  await W(() => window.__advent.world.setDay('2026-12-06')); await wait(0.3); check('Zurück auf den 6.: Ankündigung', (await W(() => window.__advent.world.trainBoard())).now === false);
  await act('setFloor', 0);
  // ---- Einsteigen ----
  { const bt = (await info()).board[0]; await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [bt.x, bt.z, st.rot + Math.PI]); }
  check('Knopf „Einsteigen“ an der offenen Tür', await poll(async () => /Einsteigen/.test(await label()), 8000));
  await p.keyboard.press('KeyE'); check('E: eingestiegen', await poll(async () => (await info()).on, 5000));
  check('Anzeige im Zug (Ansage + Knöpfe), keine Sterne', await p.locator('#tr-hud').isVisible() && !(await p.locator('#stars').isVisible()));
  await sleep(2300); { const pos = await W(() => JSON.parse(localStorage.getItem('pos'))), lx = (pos.x - st.x) * Math.cos(st.rot) - (pos.z - st.z) * Math.sin(st.rot), lz = (pos.x - st.x) * Math.sin(st.rot) + (pos.z - st.z) * Math.cos(st.rot);
    check('Gemerkte Position im Zug = sicherer Platz auf dem Bahnsteig', Math.abs(lx) < 5.5 && lz < -0.4 && lz > -3.2, lx.toFixed(2) + ' / ' + lz.toFixed(2)); }
  // ---- Sitzen ----
  await wait(0.8); await act('sit', 9); await wait(0.4); check('Fensterplatz: sitzen, E = Pfeife', !!(await info()).seat && /Pfeife/.test(await label()));
  await shot('PX5-sitzplatz');
  await act('depart'); check('Abfahrt', await state('ride', 30000)); await wait(3); await shot('PX6-fensterblick');
  // ---- Pfeife (Q), Lied (L) ----
  { const w0 = (await info()).whistles; await p.keyboard.press('KeyQ'); await wait(0.2); check('Q zieht die Pfeife', (await info()).whistles === w0 + 1); }
  await act('song', 0); await wait(0.5); check('Fahrgäste singen „Stille Nacht“', (await info()).singing?.title === 'Stille Nacht');
  await p.keyboard.press('KeyL'); await wait(0.3); check('L: mitsingen', (await info()).singing?.joined === true && (await info()).songs >= 1);
  check('Liedzeile in der Anzeige', await poll(async () => /„/.test(await p.locator('#tr-status').innerText()), 15000), await p.locator('#tr-status').innerText());
  // ---- Lieder abschalten ----
  await p.locator('#tr-btns button[data-k="songs"]').click(); await wait(0.3);
  { const i = await info(); check('Lieder aus: das laufende Lied verstummt, Wahl gemerkt', i.autoSongs === false && !i.singing && (await W(() => localStorage.getItem('trainSongs'))) === 'off', JSON.stringify(i.singing)); }
  await act('songT', 0); await wait(1); check('Lieder aus: die Fahrgäste fangen nicht von selbst an', !(await info()).singing);
  await act('song', 0); await wait(0.3); check('Lieder aus: von Hand anstimmen geht weiter', !!(await info()).singing);
  await p.locator('#tr-btns button[data-k="songs"]').click(); await wait(0.3); check('Lieder wieder an', (await info()).autoSongs === true);
  // ---- Aufstehen, durch die Wagen gehen ----
  await p.keyboard.down('KeyW'); await wait(0.4); await p.keyboard.up('KeyW'); check('Loslaufen = aufstehen', !(await info()).seat);
  await act('at', { car: 0, x: 0, z: 2.5 }); await act('look', 0);   // Blick nach hinten (lokal -z) zum Kakaowagen
  await p.keyboard.down('KeyW'); const walked = await poll(async () => (await info()).car === 1, 60000); await p.keyboard.up('KeyW');
  { const j = await info(); check('Durch den Gang in den Kakaowagen gehen (Übergang zwischen den Wagen)', walked && j.car === 1, 'Wagen ' + j.car + ' z ' + j.z.toFixed(2)); }
  { await act('at', { car: 0, x: 1.0, z: 0 }); const i = await info(); check('Kollision im Wagen: Bänke nicht betretbar (Gang)', Math.abs(i.x) <= 0.31, 'x ' + i.x.toFixed(2)); }
  // Bühnen: an den Zugenden geschlossen (begehbar bis zum Geländer), zwischen den Wagen offen
  { await act('at', { car: 0, x: 0, z: 4.9 }); const a = await info(); await act('at', { car: 0, x: 0, z: 5.35 }); const b2 = await info();
    check('Vordere Bühne des ersten Wagens begehbar, Geländer hält auf', a.car === 0 && Math.abs(a.z - 4.9) < 0.01 && b2.car === 0 && b2.z <= 5.02, 'z ' + a.z.toFixed(2) + ' / ' + b2.z.toFixed(2)); }
  { await act('at', { car: 1, x: 0, z: -5.5 }); const i = await info(); check('Hinter dem Kakaowagen geht es in den Schlafwagen', i.car === 2 && i.z > 5, 'Wagen ' + i.car + ' z ' + i.z.toFixed(2)); }
  { await act('at', { car: 2, x: 0, z: -5.35 }); const i = await info(); check('Hintere Bühne des Schlafwagens (Zugende): Endgeländer hält auf', i.car === 2 && i.z >= -5.02, 'z ' + i.z.toFixed(2)); }
  { await act('at', { car: 2, x: 0.3, z: 0.3 }); await act('look', { yaw: -1.3, pitch: -0.4 }); await wait(0.3); await act('lie'); await wait(0.3); const lies = !!(await info()).bed; await act('getUp'); check('Schlafwagen: ins Bett legen und wieder aufstehen', lies && !(await info()).bed); }
  { await act('at', { car: 0, x: 1.3, z: -4.9 }); const i = await info(); check('Bühne: Seitengeländer hält auf', Math.abs(i.x) <= 1.14, 'x ' + i.x.toFixed(2)); }
  { await act('at', { car: 0, x: 0.9, z: 4.35 }); const i = await info(); check('Stirnwand neben der Tür nicht begehbar', Math.abs(i.x) <= 0.26 || Math.abs(i.z) <= 4.01 || Math.abs(i.z) >= 4.69, JSON.stringify([i.x, i.z])); }
  { await act('at', { car: 0, x: 0.8, z: -5.2 }); const i = await info(); check('Offene Bühne: außen Geländer, Durchgang nur in der Mitte', i.car === 0 && (Math.abs(i.x) <= 0.26 || Math.abs(i.z) <= 4.99), JSON.stringify([i.x, i.z])); }
  // vom Kakaowagen zurück über beide Bühnen nach vorn in den Personenwagen
  await act('at', { car: 1, x: 0, z: 2.2 }); await act('look', Math.PI); await p.keyboard.down('KeyW'); const back = await poll(async () => (await info()).car === 0, 60000); await p.keyboard.up('KeyW');
  check('Zurück über die offenen Bühnen in den Personenwagen', back, JSON.stringify(await info().then((i) => [i.car, i.x, i.z])));
  { const sw = await act('sweep'); check('Bühnen-Ecken bleiben im Lichtraum (Viadukt-Brüstung 1,89 m, Tunnelwand 2,25 m)', sw.viaduct < 1.85 && sw.tunnel < 2.2 && sw.all < 2.0, JSON.stringify(sw)); }
  await shot('PX7-gang');
  // ---- Kakao ----
  const toRight = { yaw: -Math.PI / 2, pitch: -0.4 }, toLeft = { yaw: Math.PI / 2, pitch: -0.4 };   // Blick quer zum Wagen: Theke und Tische
  await act('at', { car: 1, x: 0.2, z: 1.7 }); await act('look', { yaw: Math.PI / 2, pitch: -0.2 }); await wait(0.3);
  check('An der Theke mit Blick weg: keine Bestellung', !/Schokolade/.test(await label()), await label());
  await act('look', toRight); await wait(0.3);
  check('An der Theke: „Heiße Schokolade bestellen“', /Schokolade/.test(await label()), await label());
  await p.keyboard.press('KeyE'); check('Becher in der Hand', await poll(async () => (await info()).mug === 1, 10000)); await wait(0.6);
  await shot('PX8-kakao');
  // Becher abstellen (Tisch, Stehtisch), wieder nehmen (E und B), an der Theke zurückgeben (die Fahrt dafür an den Anfang zurücksetzen, sonst ist der Zug vor den Sehenswürdigkeiten schon am Bahnhof)
  await act('skip', 10);
  await act('at', { car: 1, x: 0, z: -0.875 }); await act('look', toRight); await wait(0.3);
  check('Am Tisch: „Becher abstellen“', /abstellen/.test(await label()), await label());
  await p.keyboard.press('KeyE'); await wait(0.3);
  { const i = await info(); check('E: Becher steht auf dem Tisch', i.mug === 0 && i.mugs.length === 1 && Math.abs(Math.abs(i.mugs[0].x) - 0.84) < 0.01, JSON.stringify(i.mugs)); }
  await act('look', { yaw: -Math.PI / 2 + 0.25, pitch: -0.55 }); await wait(0.4); await shot('PY10-becher-auf-dem-tisch'); await act('look', toRight); await wait(0.3);
  check('Daneben: „Becher nehmen“', /nehmen/.test(await label()), await label());
  await p.keyboard.press('KeyB'); await wait(0.3); { const i = await info(); check('B: Becher wieder in der Hand', i.mug === 1 && i.mugs.length === 0, JSON.stringify({ mug: i.mug, mugs: i.mugs })); }
  await act('at', { car: 1, x: -0.4, z: 1.35 }); await wait(0.3); await p.keyboard.press('KeyB'); await wait(0.3);
  { const i = await info(); check('B: auf den Stehtisch gestellt', i.mug === 0 && i.mugs.length === 1 && i.mugs[0].x < -0.8, JSON.stringify(i.mugs)); }
  await act('look', toLeft); await wait(0.3); await p.keyboard.press('KeyE'); await wait(0.3); check('E: vom Stehtisch genommen', (await info()).mug === 1);
  await act('at', { car: 1, x: 0.2, z: 1.7 }); await act('look', toRight); await wait(0.3); check('An der Theke mit Becher: „Becher zurückgeben“', /zurückgeben/.test(await label()), await label());
  await p.keyboard.press('KeyE'); await wait(0.3);
  { const i = await info(); check('Zurückgegeben: Becher auf der Theke, Wirt bedankt sich', i.mug === 0 && i.mugs.some((m) => m.counter) && /[Dd]anke/.test(await W(() => document.getElementById('bubbles').innerText)), JSON.stringify(i.mugs)); }
  await act('look', { yaw: -Math.PI / 2, pitch: -0.35 }); await wait(0.3); await shot('PY11-becher-zurueck-auf-der-theke'); await act('look', 0);
  check('Wirt räumt den Becher ab', await poll(async () => (await info()).mugs.length === 0, 6000));
  // sitzend: T stellt ab, E nimmt
  await act('order'); await poll(async () => (await info()).mug === 1, 10000); await act('at', { car: 1, x: 0, z: -2.0 }); await act('sit', 4); await wait(0.3);
  { await p.keyboard.press('KeyB'); await wait(0.3); const i = await info(); check('Sitzend: B stellt den Becher auf den Fenstertisch', !!i.seat && i.mug === 0 && i.mugs.length === 1, JSON.stringify({ seat: i.seat, mugs: i.mugs })); }
  check('Sitzend ohne Becher: E = „Becher nehmen“', /nehmen/.test(await label()), await label()); await p.keyboard.press('KeyE'); await wait(0.3); check('Sitzend: Becher genommen', (await info()).mug === 1);
  await act('stand'); await act('skip', 10);
  for (let i = 0; i < 5; i++) { await act('sip'); await wait(1.25); }
  check('Fünf Schlucke, Becher leer', await poll(async () => (await info()).mug === 0 && (await info()).sips >= 5, 8000), JSON.stringify({ mug: (await info()).mug, sips: (await info()).sips }));
  // ---- Sehenswürdigkeiten: Viadukt, Wolfswald, Tunnel ----
  await act('at', { car: 0, x: 0, z: 0.6 }); await act('sit', 9);
  await act('skip', 128); await wait(0.5);
  check('Ansage am Viadukt', /Viadukt/.test(await p.locator('#tr-status').innerText()), await p.locator('#tr-status').innerText());
  { const y = (await act('vehicles'))[2].y; check('Zug fährt hoch über der Senke (Viadukt)', y > 4, 'Wagen-y ' + y.toFixed(2)); }
  await act('skip', 143); await act('look', { yaw: -1.35, pitch: -0.42 }); await wait(0.4); await shot('PX9-viadukt');
  // auf der offenen Bühne zwischen den Wagen über das Viadukt
  await act('stand'); await act('at', { car: 0, x: 0, z: -5.0 }); await act('skip', 150); await act('look', { yaw: -1.2, pitch: -0.35 }); await wait(0.5);
  { const i = await info(); check('Auf der offenen Bühne stehen (Viadukt)', i.car === 0 && i.z < -4.7, JSON.stringify([i.car, i.x, i.z])); } await shot('PY7-buehne-viadukt');
  await act('at', { car: 0, x: 0, z: 4.95 }); await act('look', { yaw: 0.35, pitch: -0.12 }); await wait(0.4); await shot('PY8-buehne-vorn-zum-tender');
  await act('at', { car: 0, x: 0, z: 0.6 }); await act('sit', 9);
  { const h0 = await howls(); await act('skip', 200); await wait(0.5); check('Ansage im Wolfswald', /Wolf/.test(await p.locator('#tr-status').innerText()));
    check('Im Zug am Wolfswald heulen die Wölfe', await poll(async () => (await howls()) > h0, 4000), ((await howls()) - h0) + ' Aufrufe'); }
  await act('skip', 212); await act('look', { yaw: 1.6, pitch: -0.06 }); await wait(0.4); await shot('PX10-woelfe');   // Wald und Wölfe draußen (dorfabgewandt), über den Gang hinweg
  await act('stand'); await act('at', { car: 0, x: 0, z: 0 }); await act('skip', 370); await wait(1.0);
  check('Im Tunnel ist es dunkel', await poll(async () => (await info()).tunnel > 0.6, 20000), 'k ' + (await info()).tunnel.toFixed(2)); await shot('PX11-tunnel');
  await act('at', { car: 1, x: 0.2, z: 5.1 }); await act('look', { yaw: -Math.PI / 2 + 0.2, pitch: 0.05 }); await wait(0.5); await shot('PY9-buehne-im-tunnel');
  await act('at', { car: 0, x: 0, z: 0 });
  // ---- während der Fahrt: Hilfe, Türchen-Übersicht ----
  await p.locator('#btn-help').click(); check('Hilfe während der Fahrt (mit PolarXpress-Abschnitt)', await p.locator('#modal').isVisible() && /PolarXpress/.test(await p.locator('#modal-body').innerText()));
  await p.locator('#modal-close').click(); check('Nach der Hilfe weiter im Zug', (await info()).on);
  // ---- ganze Runde zurück zum Bahnhof, Lochung ----
  await act('sit', 9); await act('skip', 470); await speed(6);
  check('Zurück am Bahnhof: Halt', await state('arrived', 240000)); await speed(1);
  { const i = await info(); check('Schaffner knipst den ersten Buchstaben', i.holes === 1 && i.rides === 1 && i.ticket, JSON.stringify({ holes: i.holes, rides: i.rides, ticket: i.ticket })); }
  check('Fahrkarte zeigt „W“ gelocht', (await p.locator('#tk-word span.hole').count()) === 1 && (await p.locator('#tk-word span.hole').innerText()) === 'W');
  await wait(0.4); await shot('PX12-fahrkarte');
  await act('hideTicket');
  // „Noch eine Runde“ ist möglich; dann über die Tür aussteigen
  check('Knopf „Noch eine Runde“', await p.locator('#tr-btns button[data-k="again"]').isVisible());
  await act('stand'); await act('at', { car: 0, x: 1.1, z: -3.9 }); await act('look', toRight); await wait(0.3); check('An der Tür: „Aussteigen“', /Aussteigen/.test(await label()), await label());
  await p.keyboard.press('KeyE'); await wait(0.3);
  { const i = await info(), fl = await act('floor'); check('Ausgestiegen auf den Bahnsteig', !i.on && fl === 1, JSON.stringify({ on: i.on, fl })); }

  // ---- Neuladen: Fahrkarte bleibt ----
  await g.load(); check('Buchstaben bleiben nach dem Neuladen', (await info()).holes === 1);
  { const pos = await W(() => window.__advent.world.getPlayer()); check('Nach dem Neuladen auf dem Bahnsteig', Math.hypot(pos.x - st.x, pos.z - st.z) < 8, JSON.stringify(pos)); }
  // ---- vorzeitig aussteigen (freie Strecke) ----
  await arriveNow(); check('Wieder einsteigen', await boardNow(0)); await act('depart'); await state('ride', 20000);
  await act('skip', 60); await act('at', { car: 1, x: 0.2, z: 1.7 }); await act('order'); await poll(async () => (await info()).mug === 1, 10000); await act('at', { car: 1, x: 0, z: 0.5 });
  await wait(0.5); await act('off'); check('Aussteigen unterwegs: Zug bremst', (await info()).state === 'stopping');
  await speed(3); check('Zug hält, man steht neben dem Gleis', await poll(async () => !(await info()).on, 60000)); await speed(1);
  { const i = await info(); check('Mit Becher ausgestiegen: Becher bleibt im Zug auf einem Tisch, Hinweis', i.mug === 0 && i.mugs.length === 1 && await poll(async () => /Kakao/.test(await p.locator('#toast').innerText().catch(() => '')), 12000), JSON.stringify(i.mugs)); }
  { const q = await W(() => window.__advent.world.getPlayer()), e = await W(() => window.__advent.world.trainEnvelope(0)); let d = 99; for (const x of e) d = Math.min(d, Math.hypot(x.x - q.x, x.z - q.z)); check('Ausstiegsstelle neben dem Gleis, frei vom Zug', d > 2.2 && d < 5, d.toFixed(2) + ' m'); }
  await speed(6); check('Leerer Zug fährt zum Bahnhof zurück', await poll(async () => ['waiting', 'leaving', 'away'].includes((await info()).state), 180000), (await info()).state); await speed(1);
  // ---- vorzeitig aussteigen am Viadukt: hält erst dahinter ----
  await arriveNow(); await boardNow(1); await act('depart'); await state('ride', 20000); await act('skip', 120); await wait(0.3); await act('off');
  await speed(3); await poll(async () => !(await info()).on, 90000); await speed(1);
  { const q = await W(() => window.__advent.world.getPlayer()), vd = Math.hypot(q.x - F.viaduct.x, q.z - F.viaduct.z); check('Am Viadukt: Halt erst hinter dem Viadukt', vd > 24, vd.toFixed(1) + ' m vom Viadukt'); }
  // ---- Übersicht, „Heute“, Türchen während der Fahrt ----
  for (const [name, fn] of [['Übersicht', async () => { await p.locator('#btn-mode').click(); }], ['„Heute“', async () => { await p.locator('#btn-today').click(); }], ['Türchen-Kalender', async () => { await p.locator('#btn-cal').click(); await p.locator('.cal-cell.todo, .cal-cell.now').first().click(); }]]) {
    await W(() => window.__advent.world.setMode('walk')); await arriveNow(); await boardNow(0); await act('depart'); await state('ride', 20000); await wait(1);
    await fn(); await wait(0.8);
    const i = await info(), pos = await W(() => window.__advent.world.getPlayer());
    check(name + ' während der Fahrt: sauber ausgestiegen', !i.on && !(await p.locator('#tr-hud').isVisible()) && !(await W(() => document.body.classList.contains('train'))), JSON.stringify({ on: i.on, state: i.state }));
    if (name === 'Übersicht') { await W(([x, z]) => window.__advent.world.lookAtPoint(x, z, 50, 40), [st.x * 0.4, st.z * 0.4]); await wait(0.5); await shot('PX13-uebersicht'); }
    await p.locator('#modal-close').click({ timeout: 1500 }).catch(() => {});
  }
  await W(() => window.__advent.world.setMode('walk'));
  // Viadukt und Tunnel von außen
  await W(() => window.__advent.world.setMode('orbit')); await W(([x, z]) => window.__advent.world.lookAtPoint(x, z, 26, 9), [F.viaduct.x, F.viaduct.z]); await wait(0.5); await shot('PX14-viadukt-aussen');
  await W(([x, z]) => window.__advent.world.lookAtPoint(x, z, 26, 10), [F.tunnel.x, F.tunnel.z]); await wait(0.5); await shot('PX15-tunnel-aussen');
  await W(() => window.__advent.world.setMode('walk'));
  check('Desktop: keine JS-Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | '));
  await g.ctx.close();

  // ---- Handy hoch und quer: alles per Antippen ----
  for (const [name, dev] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']]]) {
    const h = await open({ ...dev }), { p: q } = h;
    await h.arriveNow(); const bt = (await h.info()).board[0]; await h.W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [bt.x, bt.z, h.st.rot + Math.PI]);
    check(name + ': Knopf „Einsteigen“', await poll(async () => /Einsteigen/.test(await h.label()), 10000));
    await q.locator('#interact').tap(); check(name + ': Antippen = einsteigen', await poll(async () => (await h.info()).on, 8000));
    const small = await q.evaluate(() => [...document.querySelectorAll('#tr-btns button, #interact')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).length);
    check(name + ': Knöpfe im Zug mindestens 40 px, Steuerknüppel da', !small && await q.locator('#joy').isVisible() && await q.locator('#look').isVisible(), small + ' zu klein');
    await q.locator('#tr-btns button[data-k="whistle"]').tap(); check(name + ': 📣 antippen = pfeifen', (await h.info()).whistles >= 1);
    await h.act('sit', 9); await h.wait(0.3); check(name + ': sitzen per Knopf möglich, 🚶 Aufstehen da', await q.locator('#tr-btns button[data-k="stand"]').isVisible());
    await h.act('depart'); await h.state('ride', 20000); await q.locator('#tr-btns button[data-k="sing"]').tap(); await h.wait(0.3);
    check(name + ': 🎵 antippen = Lied anstimmen', !!(await h.info()).singing);
    await h.wait(2); await h.shot('PX16-handy-' + name);
    // Becher per Antippen abstellen und wieder nehmen
    await h.act('stand'); await h.act('at', { car: 1, x: 0.2, z: 1.7 }); await h.act('order'); await poll(async () => (await h.info()).mug === 1, 10000);
    await h.act('at', { car: 1, x: 0, z: -0.875 }); await h.wait(0.3);
    await q.locator('#tr-btns button[data-k="put"]').tap(); await h.wait(0.2); check(name + ': 🍽️ antippen = Becher abstellen', (await h.info()).mug === 0 && (await h.info()).mugs.length === 1);
    if (name === 'hoch') { await h.act('look', { yaw: -Math.PI / 2 + 0.3, pitch: -0.5 }); await h.wait(0.3); await h.shot('PY12-handy-becher-abgestellt'); }
    await q.locator('#tr-btns button[data-k="take"]').tap(); await h.wait(0.2); check(name + ': ☕ antippen = Becher nehmen', (await h.info()).mug === 1 && (await h.info()).mugs.length === 0);
    await q.locator('#tr-btns button[data-k="ticket"]').tap(); check(name + ': 🎫 zeigt die Fahrkarte', await q.locator('#tr-ticket').isVisible()); await h.shot('PX17-handy-' + name + '-fahrkarte');
    await q.locator('#tr-ticket').tap(); check(name + ': Fahrkarte schließt per Antippen', !(await q.locator('#tr-ticket').isVisible()));
    await q.locator('#tr-btns button[data-k="off"]').tap(); check(name + ': 🛑 Aussteigen', await poll(async () => !(await h.info()).on, 60000));
    const over = await q.evaluate(() => { const els = ['#tr-hud', '#interact', '#joy', '#look', '#minimap', '.hud-buttons'].map((s) => document.querySelector(s)).filter((e) => e && !e.hidden && getComputedStyle(e).display !== 'none'); return els.length; });
    check(name + ': keine JS-Fehler', !h.errs.length, h.errs.slice(0, 3).join(' | '));
    await h.ctx.close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
