// Skihang im Norden: Lage ohne Überschneidungen, Verleih (Ski/Brett), Fahrphysik (lenken, bremsen, Hocke, springen), Sessellift hin und zurück, Torlauf mit Bestzeit, Schanze, Leute am Hang, Sticker, Zähler, Zeichenaufrufe, Handy hoch/quer
//   node tests/skihang.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3966, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-ski-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v));
const open = async (ctx) => {
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1200);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); }); return { p, errs };
};
const ELEMS = ['.hud-buttons', '#hud h1', '#stars', '#album-chip', '#minimap', '#joy', '#actions', '#interact', '#toast', '#look', '#sk-hud', '#bell'];
const overlaps = (p) => p.evaluate((ELEMS) => {
  const els = {}; for (const s of ELEMS) { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; els[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; }
  const n = Object.keys(els), bad = [], off = [];
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = els[n[i]], c = els[n[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) bad.push(`${n[i]} × ${n[j]}`); }
  for (const s of n) { const e = els[s]; if (e.l < -1 || e.t < -1 || e.r > innerWidth + 1 || e.b > innerHeight + 1) off.push(s); }
  const small = [...document.querySelectorAll('#actions button, #interact, #sk-exit')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).map((e) => e.id);
  return { seen: n, bad, off, small };
}, ELEMS);

const b = await chromium.launch({ args: GL });
try {
  // ======== Desktop ========
  const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } }), { p, errs } = await open(ctx);
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.skiInfo());
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const sim = (sec) => W((s) => window.__advent.world.skiSim(s), sec);
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const pl = await W(() => window.__advent.world.skiPlan()), place = pl.place;

  // --- Lage: alles, was der Hang verformt oder belegt, bleibt fern von Bahn, Wegen, Häusern, Loipe, Rennstrecke, Rodelbahn, Teich ---
  const geo = await W(async () => {
    const { skiMask } = await import('/js/skihang.js'); const w = window.__advent.world, f = w.features, pts = [];
    for (let x = -40; x <= 100; x += 1.5) for (let z = -210; z <= -40; z += 1.5) if (skiMask(x, z) > 0.002) pts.push([x, z]);
    const dmin = (list) => { let m = 1e9; for (const [x, z] of pts) for (const q of list) { const d = Math.hypot((q.x ?? q[0]) - x, (q.z ?? q[1]) - z); if (d < m) m = d; } return m; };
    const l = w.sledLane(), laneD = (x, z) => { const t = Math.max(0, Math.min(l.L, (x - l.x) * l.ux + (z - l.z) * l.uz)); return Math.hypot(x - l.x - l.ux * t, z - l.z - l.uz * t); };
    const sp = [f.snowfight, f.bakery, f.grove, f.curling.house, f.fire, f.train.station, { x: f.pond.x0, z: f.pond.z0 }, f.cabin];
    return { n: pts.length, railMask: Math.max(...f.train.pts.map((q) => skiMask(q[0] ?? q.x, q[1] ?? q.z))), rail: dmin(f.train.pts), race: dmin(f.race.pts), loop: dmin(f.village.loop || []), ways: dmin(f.ways.flat()),
      houses: dmin([...Array(24)].map((_, i) => w.houseInfo(i + 1))), spots: dmin(sp), lane: Math.min(...pts.map(([x, z]) => laneD(x, z))), onPath: pts.filter(([x, z]) => w.onPath(x, z, 0.5)).length };
  });
  check('Lage: Hang verformt die Bahn nirgends (Maske auf den Gleisen 0)', geo.railMask === 0 && geo.n > 2000, J(geo));
  check('Lage: frei von Rennstrecke, Loipe, Wegen, Häusern, Rodelbahn, Teich und Plätzen', geo.race > 20 && geo.loop > 20 && geo.ways > 15 && geo.houses > 25 && geo.spots > 15 && geo.lane > 15 && !geo.onPath);
  check('Karte: Skihang mit Piste, Lift und Verleih eingetragen', place.piste?.length > 10 && place.lift?.length === 2 && !!place.shop, J({ base: place.base, shop: place.shop }));
  const terr = await W(() => { const w = window.__advent.world; return { top: w.skiGround(57, -3), base: w.skiGround(-4, -3), plateau: w.skiGround(57, -3) - w.skiGround(54, -3), cab: [0, 20, 40, 57].map((s) => w.skiCable(s) - w.skiGround(s, 15.6)) }; });
  check('Gelände: Hang ~15 m hoch, oben flach, Seil überall über dem Boden', terr.top - terr.base > 12 && Math.abs(terr.plateau) < 0.6 && Math.min(...terr.cab) > 2.5, J(terr));

  // --- Zeichenaufrufe ---
  const dc = await W(async () => { const w = window.__advent.world, sl = (t) => new Promise((r) => setTimeout(r, t)), out = {};
    for (const [k, x, z, h] of [['hang', 30, -80, -0.1], ['dorf', 0, 9, -0.05]]) { w.setPlayer(x, z, 0, h); await sl(400); const a = w.drawStats().calls; w.skiShow(false); const c = w.drawStats().calls; w.skiShow(null); out[k] = [a, c]; }
    return out; });
  check('Zeichenaufrufe: am Hang < 150 mehr, im Dorf < 40 mehr', dc.hang[0] - dc.hang[1] < 150 && dc.dorf[0] - dc.dorf[1] < 40, J(dc));

  // --- Verleih: Knopf, Ski anschnallen ---
  await W(([x, z]) => window.__advent.world.setPlayer(x + 2, z + 1.5, 0, -0.2), [place.shop.x, place.shop.z]); await sleep(300);
  await W(() => window.__advent.world.lookAtThing('Ski ausleihen', -0.3)); await sleep(500);
  check('Verleih: Knopf „Ski ausleihen“', await poll(async () => /Ski ausleihen/.test(await btn()), 8000), await btn());
  await shot('SK1-verleih');
  await p.keyboard.press('KeyE'); await sleep(300);
  let I = await info();
  check('Ski angeschnallt, Anzeige sichtbar, Karte versteckt', I.state === 'gear' && I.gear === 'ski' && await p.locator('#sk-hud').isVisible() && !(await p.locator('#minimap').isVisible()), J({ s: I.state, g: I.gear }));

  // --- Fahrphysik ---
  const ride = (o) => W(([o]) => { const w = window.__advent.world; w.skiAuto(null); w.skiAt(o.s, o.w, Math.PI + (o.a || 0), o.v || 0); w.skiForce(o.in); const r = w.skiSim(o.t); return { v: r.v, s: r.s, w: r.w, hd: r.hd, y: r.y, slip: Math.abs(Math.atan2(Math.sin(Math.atan2(-r.vx, -r.vz) - r.hd), Math.cos(Math.atan2(-r.vx, -r.vz) - r.hd))) }; }, [o]);
  const wc = (s) => -3 + 2.5 * Math.sin(s * 0.085);
  const free = await ride({ s: 44, w: wc(44) - 7, in: { f: 0, s: 0 }, t: 4 }), tuck = await ride({ s: 44, w: wc(44) - 7, in: { f: 1, s: 0 }, t: 4 }), brk = await ride({ s: 44, w: wc(44) - 7, in: { f: -1, s: 0 }, t: 4 });
  check('Hangabtrieb: rollt los, Hocke schneller, Bremsen langsamer', free.v > 5 && tuck.v > free.v + 0.3 && brk.v < free.v * 0.6, J({ free: free.v, tuck: tuck.v, brake: brk.v }));
  const stopT = await W(() => { const w = window.__advent.world; w.skiAt(30, -3, Math.PI, 12); w.skiForce({ f: -1, s: 0 }); let t = 0; for (; t < 12; t += 0.1) if (w.skiSim(0.1).v < 0.5) break; return t; });
  check('Bremsen: aus 43 km/h in wenigen Sekunden zum Stehen', stopT < 6, stopT.toFixed(1) + ' s');
  const L = await ride({ s: 40, w: wc(40), v: 8, in: { f: 0, s: -1 }, t: 1 }), Rr = await ride({ s: 40, w: wc(40), v: 8, in: { f: 0, s: 1 }, t: 1 });
  check('Lenken: links und rechts drehen den Kurs (rechts = Blick nach Westen)', L.hd - Math.PI > 0.6 && Math.PI - Rr.hd > 0.6 && L.w > Rr.w + 1, J({ L: [L.hd, L.w], R: [Rr.hd, Rr.w] }));
  const carve = await ride({ s: 44, w: wc(44), a: 1.2, v: 8, in: { f: 0, s: 0 }, t: 1.2 });
  check('Kanten greifen: quer zum Hang fährt man in Blickrichtung, rutscht kaum', carve.v > 6 && carve.slip < 0.12 && carve.w > 4, J(carve));
  const cross = await ride({ s: 12, w: -26, v: 15, a: -0.6, in: { f: 0, s: 0 }, t: 4 });
  check('Rand: Wald/Zone hält einen am Hang', Math.abs(cross.w) < 34 && cross.s > -22, J(cross));
  await W(() => { const w = window.__advent.world; if (w.skiInfo().state === 'off') { w.setPlayer(17, -86, 0, -0.2); w.skiEquip('ski'); } });
  const hop = await W(() => { const w = window.__advent.world; w.skiAt(20, -3, Math.PI, 6); w.skiForce({ f: 0, s: 0 }); w.jump(); const a = w.skiInfo(); const r = w.skiSim(2); return { air: a.air, hops: r.hops, land: !r.air }; });
  check('Springen mit Leertaste: hebt ab und landet', hop.air && hop.hops >= 1 && hop.land, J(hop));

  // --- Sessellift hinauf (Spieler auf Ski an der gelben Linie, Knopf, Sessel nimmt mit) ---
  await W(() => { const w = window.__advent.world; w.skiForce(null); w.skiAt(-3.5, 14, 0, 0); w.skiForce({ f: 0, s: 0 }); w.skiSim(0.2); });
  check('Lift: Knopf „Sessellift fahren“ an der Talstation', /Sessellift fahren/.test((await info()).prompt || ''), (await info()).prompt);
  await W(() => window.__advent.world.skiQueue('up'));
  const up = await W(() => { const w = window.__advent.world; let boarded = -1, t = 0, maxY = 0; for (; t < 70; t += 0.25) { const r = w.skiSim(0.25); if (r.state === 'lift' && boarded < 0) boarded = t; if (r.state === 'lift') maxY = Math.max(maxY, r.y); if (boarded >= 0 && r.state === 'gear') break; } return { boarded, t, ...w.skiInfo(), maxY }; });
  check('Lift: Sessel nimmt einen mit, oben steigt man auf Ski aus', up.boarded >= 0 && up.boarded < 12 && up.state === 'gear' && up.s > 50 && up.lifts >= 1, J({ boarded: up.boarded, t: up.t, s: up.s, w: up.w, st: up.state }));
  await W(() => { const w = window.__advent.world; w.skiAt(20, 15.6, 0, 0); w.skiQueue('up'); w.skiSim(0.1); for (let t = 0; t < 12; t += 0.2) if (w.skiSim(0.2).state === 'lift') break; w.skiSim(4); });
  await shot('SK2-sessellift');

  // --- Torlauf mit Autopilot vom Gipfel: alle sechs Tore, Zeit, Bestzeit, Abfahrt zählt ---
  const run = await W(() => { const w = window.__advent.world; w.skiForce(null); w.skiAt(57, -3, Math.PI, 2); w.skiAuto({ gates: true, vmax: 12 }); let r; for (let t = 0; t < 40; t += 0.25) { r = w.skiSim(0.25); if (r.last && r.s < 0) break; } w.skiAuto(null); w.skiForce({ f: -1, s: 0 }); w.skiSim(3); return w.skiInfo(); });
  check('Torlauf: alle Tore, Zeit gemessen, Bestzeit gespeichert, Abfahrt gezählt', run.last && run.last.missed === 0 && run.last.time > 4 && run.record?.best > 0 && run.downs >= 1, J({ last: run.last, rec: run.record, downs: run.downs }));
  const miss = await W(() => { const w = window.__advent.world; w.skiForce(null); w.skiAt(57, -3, Math.PI, 2); w.skiAuto({ gates: true, miss: true, vmax: 12 }); let r; for (let t = 0; t < 40; t += 0.25) { r = w.skiSim(0.25); if (r.last && r.s < 0) break; } w.skiAuto(null); w.skiForce({ f: -1, s: 0 }); w.skiSim(3); return w.skiInfo().last; });
  check('Torlauf: verpasste Tore kosten Strafzeit', miss && miss.missed >= 1 && miss.total > miss.time, J(miss));
  // Bildschirm während der Fahrt
  await W(() => { const w = window.__advent.world; w.skiAt(52, -3, Math.PI, 8); w.skiAuto({ gates: true, vmax: 12 }); w.skiSim(2.2); });
  await sleep(300); await shot('SK3-torlauf'); await W(() => window.__advent.world.skiAuto(null));

  // --- Lift ins Tal (oben einsteigen) ---
  const dn = await W(() => { const w = window.__advent.world; w.skiForce({ f: 0, s: 0 }); w.skiAt(54.5, 17.2 + 1.5, Math.PI, 0); w.skiQueue('down'); let b = false; for (let t = 0; t < 70; t += 0.25) { const r = w.skiSim(0.25); if (r.state === 'lift') b = true; if (b && r.state !== 'lift') break; } return { b, ...w.skiInfo() }; });
  check('Lift: auch talwärts, unten steigt man aus', dn.b && dn.state === 'gear' && dn.s < 2, J({ s: dn.s, w: dn.w, st: dn.state }));

  // --- Snowboard: Brett leihen, Schanze ---
  await W(() => { const w = window.__advent.world; w.skiForce(null); w.skiEquip('board'); });
  const air = await W(() => { const w = window.__advent.world; w.skiAt(40, -3, Math.PI, 6); w.skiAuto({ kicker: true, vmax: 14 }); let r; for (let t = 0; t < 30; t += 0.25) { r = w.skiSim(0.25); if (r.s < 5) break; } w.skiAuto(null); return { gear: r.gear, airs: r.airs }; });
  check('Snowboard: über die Schanze, deutlich in der Luft', air.gear === 'board' && air.airs.some((a) => a.t > 0.6 && a.dist > 5), J(air));
  await W(() => { const w = window.__advent.world; w.skiAt(28, -3 + 2.5 * Math.sin(28 * 0.085) - 8.5, Math.PI, 11); w.skiForce({ f: 0, s: 0 }); w.skiSim(0.5); w.skiForce(null); });
  await sleep(200); await shot('SK4-schanze-brett');
  const brd = await W(() => { const w = window.__advent.world; w.skiAt(57, -3, Math.PI, 2); w.skiAuto({ vmax: 12 }); for (let t = 0; t < 40; t += 0.25) { if (w.skiSim(0.25).s < -2) break; } w.skiAuto(null); w.skiForce({ f: -1, s: 0 }); w.skiSim(3); w.skiForce(null); return w.skiInfo(); });
  check('Snowboard: ganze Abfahrt zählt', brd.downs >= 2, J({ downs: brd.downs }));

  // --- Leute am Hang ---
  const seen = await W(() => { const w = window.__advent.world, st = {}, airs = {}; for (let i = 0; i < 400; i++) { const r = w.skiSim(0.25); for (const n of r.npcs) { (st[n.name] ||= new Set()).add(n.state); if (n.air) airs[n.name] = 1; } } return { st: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, [...v]])), airs, kinds: w.skiInfo().npcs.map((n) => n.kind) }; });
  const all = Object.values(seen.st);
  check('Leute: 4 fahren Lift und Piste (Ski und Brett), Springer über die Schanze', all.length === 4 && all.every((s) => s.includes('lift') && s.includes('down')) && seen.kinds.includes('ski') && seen.kinds.includes('board') && Object.keys(seen.airs).length >= 1, J(seen));

  // --- Abschnallen, Rückgabe ---
  await p.keyboard.press('Escape'); await sleep(300);
  check('Esc: abgeschnallt, Anzeige weg', (await info()).state === 'off' && !(await p.locator('#sk-hud').isVisible()) && await p.locator('#minimap').isVisible());

  // --- Sticker und Zähler ---
  const album = await W(() => JSON.parse(localStorage.getItem('album') || '{}'));
  check('Sticker: Sessellift, Pistenzauber, Brettlfahrer, Torlauf', ['lift', 'piste', 'board', 'slalom'].every((k) => album[k]), Object.keys(album).join(','));
  const ev = await poll(async () => { const pr = await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json(); return ['ski', 'skilift', 'skirun', 'slalom'].every((k) => pr.events?.[k]?.count >= 1); }, 6000);
  check('Zähler: ski, skilift, skirun, slalom beim Server', ev);
  // Übersicht
  await W(() => { const w = window.__advent.world; w.setPlayer(4, -60, -0.4, 0.02); }); await sleep(800); await shot('SK5-hang-ueberblick');
  await W(() => { const w = window.__advent.world; w.setPlayer(30, -78, 0.15, 0.02); }); await sleep(800); await shot('SK6-talstation');
  check('Desktop: keine Seitenfehler', !errs.length, errs.join(' | '));
  await ctx.close();

  // ======== Handy: hoch, quer, klein ========
  for (const [name, dev] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']], ['klein', devices['iPhone SE']]]) {
    const c = await b.newContext({ ...dev }), { p: q, errs: e2 } = await open(c), cdp = await c.newCDPSession(q);
    const Q = (fn, a) => q.evaluate(fn, a), vw = dev.viewport.width, vh = dev.viewport.height;
    await Q(([x, z]) => { const w = window.__advent.world; w.setPlayer(x + 2, z + 1.5, 0, -0.2); }, [place.shop.x, place.shop.z]); await sleep(300);
    await Q(() => window.__advent.world.lookAtThing('Snowboard ausleihen', -0.3));
    const ok = await poll(async () => (await q.locator('#interact').isVisible()) && /Snowboard/.test(await q.locator('#interact').innerText()), 8000);
    if (ok) await q.locator('#interact').tap(); await sleep(400);
    const I2 = await Q(() => window.__advent.world.skiInfo());
    check(`${name}: Brett per Knopf ausgeliehen`, ok && I2.state === 'gear' && I2.gear === 'board');
    await Q(() => { const w = window.__advent.world; w.skiAt(44, -3, Math.PI, 5); w.skiForce({ f: 0, s: 0 }); w.skiSim(0.2); w.skiForce(null); }); await sleep(600);
    const o1 = await overlaps(q);
    check(`${name} (${vw}×${vh}) fahrend: keine Überlappungen, alles sichtbar, Ziele ≥ 40 px`, !o1.bad.length && !o1.off.length && !o1.small.length && o1.seen.includes('#sk-hud') && o1.seen.includes('#joy') && o1.seen.includes('#actions'), J(o1));
    await q.screenshot({ path: path.join(shots, `SK-handy-${name}-fahrt.png`) });
    // Lenken mit dem Knüppel (Touch) und Springen mit dem Knopf
    const h0 = (await Q(() => window.__advent.world.skiInfo())).hd;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vw * 0.22, y: vh * 0.62, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: vw * 0.22 + 60, y: vh * 0.62, id: 1 }] }); await sleep(900);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const h1 = (await Q(() => window.__advent.world.skiInfo())).hd;
    check(`${name}: Knüppel nach rechts lenkt nach rechts`, h0 - h1 > 0.3, J({ h0, h1 }));
    const hp0 = (await Q(() => window.__advent.world.skiInfo())).hops; await q.locator('#act-jump').tap(); await sleep(150);
    check(`${name}: ⤴️ springt`, (await Q(() => window.__advent.world.skiInfo())).hops > hp0);
    // Toast dazu
    await Q(() => { const t = document.getElementById('toast'); t.textContent = '🏂 Brett angeschnallt! Knüppel quer = lenken, vor = Hocke/anschieben, zurück = bremsen · ⤴️ = springen'; t.hidden = false; }); await sleep(300);
    const o2 = await overlaps(q);
    check(`${name}: mit Meldung keine Überlappungen`, !o2.bad.length && !o2.off.length, J(o2.bad));
    await q.screenshot({ path: path.join(shots, `SK-handy-${name}-meldung.png`) });
    // im Sessel: Knöpfe weg, nur Umschauen
    await Q(() => { const w = window.__advent.world; w.skiAt(-3.5, 14, 0, 0); w.skiQueue('up'); for (let t = 0; t < 14; t += 0.2) if (w.skiSim(0.2).state === 'lift') break; w.skiSim(3); }); await sleep(500);
    const o3 = await overlaps(q), st = (await Q(() => window.__advent.world.skiInfo())).state;
    check(`${name}: im Sessellift keine Überlappungen, Aktionsknöpfe aus`, st === 'lift' && !o3.bad.length && !o3.off.length && !o3.seen.includes('#actions'), J({ st, ...o3 }));
    await q.screenshot({ path: path.join(shots, `SK-handy-${name}-lift.png`) });
    check(`${name}: keine Seitenfehler`, !e2.length, e2.join(' | '));
    await c.close();
  }
} catch (e) { console.log('FAIL Ausnahme ' + (e.stack || e)); fails++; }
await b.close(); srv.kill();
console.log(fails ? `\n${fails} Fehler` : '\nAlles grün'); process.exit(fails ? 1 : 0);
