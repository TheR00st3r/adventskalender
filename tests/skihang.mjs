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
const ELEMS = ['.hud-buttons', '#hud h1', '#stars', '#album-chip', '#compass', '#joy', '#actions', '#interact', '#toast', '#look', '#sk-hud', '#bell'];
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
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 });   // Gipfel mit Hütte: in der CPU-Grafik (SwiftShader) dauert ein Bild länger
  const sim = (sec) => W((s) => window.__advent.world.skiSim(s), sec);
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const pl = await W(() => window.__advent.world.skiPlan()), place = pl.place;

  // --- Lage: alles, was der Hang verformt oder belegt, bleibt fern von Bahn, Wegen, Häusern, Loipe, Rennstrecke, Rodelbahn, Teich ---
  const geo = await W(async () => {
    const { skiMask } = await import('/js/skihang.js'); const w = window.__advent.world, f = w.features, pts = [];
    for (let x = -70; x <= 130; x += 2) for (let z = -330; z <= -40; z += 2) if (skiMask(x, z) > 0.002) pts.push([x, z]);
    const dmin = (list) => { let m = 1e9; for (const [x, z] of pts) for (const q of list) { const d = Math.hypot((q.x ?? q[0]) - x, (q.z ?? q[1]) - z); if (d < m) m = d; } return m; };
    const l = w.sledLane(), laneD = (x, z) => { const t = Math.max(0, Math.min(l.L, (x - l.x) * l.ux + (z - l.z) * l.uz)); return Math.hypot(x - l.x - l.ux * t, z - l.z - l.uz * t); };
    const sp = [f.snowfight, f.bakery, f.grove, f.curling.house, f.fire, f.train.station, { x: f.pond.x0, z: f.pond.z0 }, f.cabin];
    return { n: pts.length, railMask: Math.max(...f.train.pts.map((q) => skiMask(q[0] ?? q.x, q[1] ?? q.z))), rail: dmin(f.train.pts), race: dmin(f.race.pts), loop: dmin(f.village.loop || []), ways: dmin(f.ways.filter((q) => q !== f.skiWay).flat()),
      gate: Math.hypot(f.skiWay.at(-1).x - 30, f.skiWay.at(-1).z + 78), over: Math.min(...f.skiWay.map((q) => Math.min(...f.train.pts.map(([x, z]) => Math.hypot(q.x - x, q.z - z))))),
      houses: dmin([...Array(24)].map((_, i) => w.houseInfo(i + 1))), spots: dmin(sp), lane: Math.min(...pts.map(([x, z]) => laneD(x, z))), onPath: pts.filter(([x, z]) => w.onPath(x, z, 0.5) && f.skiWay.concat(f.glacier?.way || []).every((q) => Math.hypot(q.x - x, q.z - z) > 3)).length };
  });
  check('Lage: Hang verformt die Bahn nirgends (Maske auf den Gleisen 0)', geo.railMask === 0 && geo.n > 2000, J(geo));
  check('Lage: frei von Rennstrecke, Loipe, Wegen, Häusern, Rodelbahn, Teich und Plätzen', geo.race > 20 && geo.loop > 20 && geo.ways > 15 && geo.houses > 25 && geo.spots > 15 && geo.lane > 15 && !geo.onPath);
  check('Weg ins Skigebiet: quert das Gleis und endet am Schild am Zugang', geo.gate < 8 && geo.over < 2, J({ gate: geo.gate, over: geo.over }));
  check('Karte: Skihang mit Piste, Lift und Verleih eingetragen', place.piste?.length > 10 && place.lift?.length === 2 && !!place.shop, J({ base: place.base, shop: place.shop }));
  const terr = await W(() => { const w = window.__advent.world, pl = w.skiPlan(); return { top: w.skiGround(230, -3), base: w.skiGround(-4, -3), plateau: w.skiGround(240, -3) - w.skiGround(226, -3), len: pl.START.s - pl.FINISH.s, sT: pl.LIFT.sT, cab: Array.from({ length: 40 }, (_, i) => -4 + i * 6).map((s) => w.skiCable(s) - w.skiGround(s, 30.6)) }; });
  check('Gelände: lange Abfahrt (Start–Ziel > 130 m), Berg > 35 m hoch, oben flach, Seil überall über dem Boden', terr.len > 130 && terr.top - terr.base > 35 && Math.abs(terr.plateau) < 0.3 && Math.min(...terr.cab) > 2.5, J({ ...terr, cab: Math.min(...terr.cab) }));
  // Platz für die Après-Ski-Hütte (apreski.js): eben, im begehbaren Bereich, ohne Bäume, Masten, Lift und Startbogen
  const hut = await W(() => { const w = window.__advent.world, pl = w.skiPlan(), H = pl.HUT; if (!H) return null; const hs = []; for (let a = -1; a <= 1; a += 0.25) for (let c = -1; c <= 1; c += 0.25) hs.push(w.skiGround(H.s + c * H.halfD, H.w + a * H.halfW));
    const p = pl.W(H.s, H.w), corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, c]) => pl.W(H.s + c * H.halfD, H.w + a * H.halfW));
    return { H, flat: Math.max(...hs) - Math.min(...hs), inside: corners.every((q) => pl.inside(q.x, q.z)), liftGap: H.s - H.halfD - pl.LIFT.sOff, startGap: H.s - H.halfD - pl.START.s, wLift: pl.LIFT.wU - 4 - (H.w + H.halfW), kick: pl.KICK.s0 < H.s - H.halfD }; });
  check('Hüttenplatz: eben, begehbar, frei von Lift und Startbogen', hut && hut.flat < 0.05 && hut.inside && hut.liftGap > 0 && hut.startGap > 5 && hut.wLift > 0 && hut.kick, J(hut));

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
  check('Ski angeschnallt, Anzeige sichtbar, Karte versteckt', I.state === 'gear' && I.gear === 'ski' && await p.locator('#sk-hud').isVisible() && !(await p.locator('#compass').isVisible()), J({ s: I.state, g: I.gear }));

  // --- Fahrphysik ---
  const ride = (o) => W(([o]) => { const w = window.__advent.world; w.skiAuto(null); w.skiAt(o.s, o.w, Math.PI + (o.a || 0), o.v || 0); w.skiForce(o.in); const r = w.skiSim(o.t); return { v: r.v, s: r.s, w: r.w, hd: r.hd, y: r.y, slip: Math.abs(Math.atan2(Math.sin(Math.atan2(-r.vx, -r.vz) - r.hd), Math.cos(Math.atan2(-r.vx, -r.vz) - r.hd))) }; }, [o]);
  const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, wc = (s) => -6 + 8 * ramp(10, 45, s) * Math.sin((s - 8) * 2 * Math.PI / 90);
  const free = await ride({ s: 44, w: wc(44) - 7, in: { f: 0, s: 0 }, t: 4 }), tuck = await ride({ s: 44, w: wc(44) - 7, in: { f: 1, s: 0 }, t: 4 }), brk = await ride({ s: 44, w: wc(44) - 7, in: { f: -1, s: 0 }, t: 4 });
  check('Hangabtrieb: rollt los, Hocke schneller, Bremsen langsamer', free.v > 5 && tuck.v > free.v + 0.3 && brk.v < free.v * 0.6, J({ free: free.v, tuck: tuck.v, brake: brk.v }));
  const stopT = await W(() => { const w = window.__advent.world; w.skiAt(30, -3, Math.PI, 12); w.skiForce({ f: -1, s: 0 }); let t = 0; for (; t < 12; t += 0.1) if (w.skiSim(0.1).v < 0.5) break; return t; });
  check('Bremsen: aus 43 km/h in wenigen Sekunden zum Stehen', stopT < 6, stopT.toFixed(1) + ' s');
  const L = await ride({ s: 40, w: wc(40), v: 8, in: { f: 0, s: -1 }, t: 1 }), Rr = await ride({ s: 40, w: wc(40), v: 8, in: { f: 0, s: 1 }, t: 1 });
  check('Lenken: links und rechts drehen den Kurs (rechts = Blick nach Westen)', L.hd - Math.PI > 0.6 && Math.PI - Rr.hd > 0.6 && L.w > Rr.w + 1, J({ L: [L.hd, L.w], R: [Rr.hd, Rr.w] }));
  const carve = await ride({ s: 44, w: wc(44), a: 1.2, v: 8, in: { f: 0, s: 0 }, t: 1.2 });
  check('Kanten greifen: quer zum Hang fährt man in Blickrichtung, rutscht kaum', carve.v > 6 && carve.slip < 0.12 && carve.w > 4, J(carve));
  const cross = await ride({ s: 12, w: -26, v: 15, a: -0.6, in: { f: 0, s: 0 }, t: 4 });
  check('Rand: Wald/Zone hält einen am Hang', Math.abs(cross.w) < 49 && cross.s > -22, J(cross));
  await W(() => { const w = window.__advent.world; if (w.skiInfo().state === 'off') { w.setPlayer(17, -86, 0, -0.2); w.skiEquip('ski'); } });
  const hop = await W(() => { const w = window.__advent.world; w.skiAt(20, -3, Math.PI, 6); w.skiForce({ f: 0, s: 0 }); w.jump(); const a = w.skiInfo(); const r = w.skiSim(2); return { air: a.air, hops: r.hops, land: !r.air }; });
  check('Springen mit Leertaste: hebt ab und landet', hop.air && hop.hops >= 1 && hop.land, J(hop));

  // --- Sessellift hinauf (Spieler auf Ski an der gelben Linie, Knopf, Sessel nimmt mit) ---
  await W(() => { const w = window.__advent.world; w.skiForce(null); w.skiAt(-3.5, 29, 0, 0); w.skiForce({ f: 0, s: 0 }); w.skiSim(0.2); });
  check('Lift: Knopf „Sessellift fahren“ an der Talstation', /Sessellift fahren/.test((await info()).prompt || ''), (await info()).prompt);
  await W(() => window.__advent.world.skiQueue('up'));
  const up = await W(() => { const w = window.__advent.world; let boarded = -1, t = 0, maxY = 0; for (; t < 70; t += 0.25) { const r = w.skiSim(0.25); if (r.state === 'lift' && boarded < 0) boarded = t; if (r.state === 'lift') maxY = Math.max(maxY, r.y); if (boarded >= 0 && r.state === 'gear') break; } return { boarded, t, ...w.skiInfo(), maxY }; });
  check('Lift: Sessel nimmt einen mit, oben steigt man auf Ski aus (Fahrt unter 62 s)', up.boarded >= 0 && up.boarded < 12 && up.state === 'gear' && up.s > 220 && up.t - up.boarded < 62 && up.lifts >= 1, J({ boarded: up.boarded, t: up.t, s: up.s, w: up.w, st: up.state }));
  await W(() => { const w = window.__advent.world; w.skiAt(20, 30.6, 0, 0); w.skiQueue('up'); w.skiSim(0.1); for (let t = 0; t < 12; t += 0.2) if (w.skiSim(0.2).state === 'lift') break; w.skiSim(4); });
  await shot('SK2-sessellift');

  // --- Torlauf mit Autopilot vom Gipfel: alle zehn Tore, Zeit, Bestzeit, Abfahrt zählt ---
  const run = await W(() => { const w = window.__advent.world, S = w.skiPlan().START.s + 4; for (let t = 0; t < 60 && w.skiInfo().state === 'lift'; t += 0.5) w.skiSim(0.5); w.skiForce(null); w.skiAt(S, -3, Math.PI, 2); w.skiAuto({ gates: true, vmax: 12 }); let r; for (let t = 0; t < 90; t += 0.25) { r = w.skiSim(0.25); if (r.last && r.s < 0) break; } w.skiAuto(null); w.skiForce({ f: -1, s: 0 }); w.skiSim(3); return w.skiInfo(); });
  check('Torlauf: alle 10 Tore, Zeit gemessen, Bestzeit gespeichert, Abfahrt gezählt', run.last && run.last.missed === 0 && run.last.ok === 10 && run.last.time > 10 && run.record?.best > 0 && run.downs >= 1, J({ last: run.last, rec: run.record, downs: run.downs }));
  // Tore mit Tempo: ohne zu bremsen (laufen lassen bzw. Hocke) kommt man durch alle Tore, langsamste Stelle bleibt flott
  const fast = await W(() => { const w = window.__advent.world, S = w.skiPlan().START.s + 4, out = [];
    // Die vier Leute fahren mit (bewegliche Hindernisse): rempelt man einen an, zählt der zweite Versuch
    for (const [kind, f] of [['ski', 0], ['ski', 0.6], ['board', 0], ['board', 0.6]]) for (let k = 0; k < 2; k++) { w.skiEquip(kind); w.skiForce(null); w.skiAt(S, -3, Math.PI, 4); w.skiAuto({ gates: true, f, lmax: 12 }); let r, vmin = 99, vmax = 0, seen = false, sMin = 0; for (let t = 0; t < 90; t += 0.1) { r = w.skiSim(0.1); if (r.run && r.s < 128) { seen = true; if (r.v < vmin) { vmin = r.v; sMin = r.s; } vmax = Math.max(vmax, r.v); } if (r.last && r.s < 0) break; }
      w.skiAuto(null); const q = { kind, f, try: k + 1, missed: r.last?.missed, time: r.last && +r.last.time.toFixed(1), vmin: +(vmin * 3.6).toFixed(0), sMin: +sMin.toFixed(0), vmax: +(vmax * 3.6).toFixed(0), seen }; w.skiForce({ f: -1, s: 0 }); w.skiSim(2); if (q.missed === 0 && q.vmin > 20 || k === 1) { out.push(q); break; } }
    w.skiForce(null); w.skiEquip('ski'); return out; });
  check('Torlauf mit Tempo: ohne Bremsen alle Tore, nach Tor 1 nirgends unter 20 km/h', fast.every((q) => q.missed === 0 && q.vmin > 20 && q.vmax > 45), J(fast));
  const miss = await W(() => { const w = window.__advent.world, S = w.skiPlan().START.s + 4; w.skiForce(null); w.skiAt(S, -3, Math.PI, 2); w.skiAuto({ gates: true, miss: true, vmax: 12 }); let r; for (let t = 0; t < 90; t += 0.25) { r = w.skiSim(0.25); if (r.last && r.s < 0) break; } w.skiAuto(null); w.skiForce({ f: -1, s: 0 }); w.skiSim(3); return w.skiInfo().last; });
  check('Torlauf: verpasste Tore kosten Strafzeit', miss && miss.missed >= 1 && miss.total > miss.time, J(miss));
  // Bildschirm während der Fahrt
  await W(() => { const w = window.__advent.world; w.skiAt(w.skiPlan().START.s + 2, -3, Math.PI, 8); w.skiAuto({ gates: true, vmax: 14 }); w.skiSim(2.2); });
  await sleep(300); await shot('SK3-torlauf'); await W(() => window.__advent.world.skiSim(6)); await sleep(300); await shot('SK3b-torlauf-mitte'); await W(() => window.__advent.world.skiAuto(null));

  // --- Schneller fahren: Shift (Rechner) bzw. 💨 halten ---
  const bst = await W(() => { const w = window.__advent.world, S = w.skiPlan().START.s - 2, go = (b, f) => { w.skiAt(S, w.skiPlan().wc(S), Math.PI, 3); w.skiForce({ f, s: 0, b }); const r = w.skiSim(6); w.skiForce(null); return +(r.v * 3.6).toFixed(0); };
    const out = { plain: go(0, 0), tuck: go(0, 1), boost: go(1, 0) }; w.skiAt(150, 9, Math.PI, 0); w.skiForce({ f: 0, s: 0, b: 1 }); out.flat = +(w.skiSim(3).v * 3.6).toFixed(0); w.skiForce(null); return out; });
  check('Schub: deutlich schneller als laufen lassen und Hocke, schiebt auch in der Ebene an', bst.boost > bst.tuck + 10 && bst.boost > bst.plain * 1.3 && bst.flat > 12, J(bst));
  await W(() => { const w = window.__advent.world; w.skiForce(null); w.skiAuto(null); w.skiAt(120, -3, Math.PI, 8); });
  await p.keyboard.down('Shift'); await sleep(50); const sh = await W(() => { const w = window.__advent.world; w.skiSim(1.2); return { ...w.skiInfo(), hud: document.getElementById('sk-speed').textContent }; }); await p.keyboard.up('Shift'); await sleep(50);
  const sh2 = await W(() => { const w = window.__advent.world; w.skiSim(0.8); return { b: w.skiInfo().boost, hud: document.getElementById('sk-speed').textContent }; });
  check('Shift halten: Schub an (Anzeige 💨), loslassen: aus', sh.boost > 0.9 && /💨/.test(sh.hud) && sh2.b < 0.1 && !/💨/.test(sh2.hud), J({ on: sh.boost, hud: sh.hud, off: sh2 }));

  // --- Lift ins Tal (oben einsteigen) ---
  const dn = await W(() => { const w = window.__advent.world; w.skiForce({ f: 0, s: 0 }); w.skiAt(w.skiPlan().LIFT.sOff, 32.2 + 1.5, Math.PI, 0); w.skiQueue('down'); let b = false; for (let t = 0; t < 70; t += 0.25) { const r = w.skiSim(0.25); if (r.state === 'lift') b = true; if (b && r.state !== 'lift') break; } return { b, ...w.skiInfo() }; });
  check('Lift: auch talwärts, unten steigt man aus', dn.b && dn.state === 'gear' && dn.s < 2, J({ s: dn.s, w: dn.w, st: dn.state }));

  // --- Snowboard: Brett leihen, Schanze ---
  await W(() => { const w = window.__advent.world; w.skiForce(null); w.skiEquip('board'); });
  const air = await W(() => { const w = window.__advent.world, K = w.skiPlan().KICK; w.skiAt(K.s0 + 30, -3, Math.PI, 6); w.skiAuto({ kicker: true, vmax: 14 }); let r; for (let t = 0; t < 40; t += 0.25) { r = w.skiSim(0.25); if (r.s < K.s0 - 60) break; } w.skiAuto(null); return { gear: r.gear, airs: r.airs.map((a) => ({ t: +a.t.toFixed(2), d: +a.dist.toFixed(1), imp: +a.impact.toFixed(1), s: +a.s.toFixed(0) })) }; });
  check('Snowboard: große Schanze, lange in der Luft und weit (> 1,3 s, > 12 m), sanft gelandet', air.gear === 'board' && air.airs.some((a) => a.t > 1.3 && a.d > 12 && a.imp < 8), J(air));
  // Schanze bei verschiedenem Tempo: Landung stets auf der Piste (frei, im steilen Landehang oder später), nie auf der Kante
  const kick = await W(() => { const w = window.__advent.world, pl = w.skiPlan(), K = pl.KICK, out = []; w.skiEquip('ski');
    for (const v of [6, 10, 14, 18]) { let a = null;   // ein Springer-NPC kann gerade am Absprung stehen: dann nach kurzer Pause noch einmal
      for (let tr = 0; tr < 4 && !a; tr++) { w.skiAt(K.s0 + 3, K.w, Math.PI, v); w.skiForce({ f: 0, s: 0 }); const k0 = JSON.stringify(w.skiInfo().airs.at(-1)); let r; for (let t = 0; t < 6; t += 0.05) r = w.skiSim(0.05); a = JSON.stringify(r.airs.at(-1)) !== k0 ? r.airs.at(-1) : null; } out.push(a ? { v, t: +a.t.toFixed(2), d: +a.dist.toFixed(1), imp: +a.impact.toFixed(1), s: +a.s.toFixed(0), w: +(K.w - pl.wc(a.s)).toFixed(1) } : { v, none: true }); }
    w.skiForce(null); w.skiEquip('board'); return out; });
  check('Schanze: je schneller, desto weiter; Landung auf der Piste', kick.every((k) => !k.none && Math.abs(k.w) < 11) && kick[3].d > kick[1].d && kick[3].t > 2, J(kick));
  await W(() => { const w = window.__advent.world, K = w.skiPlan().KICK; w.skiAt(K.s0 + 7, K.w, Math.PI, 13); w.skiForce({ f: 0, s: 0 }); w.skiSim(0.3); w.skiForce(null); });
  await sleep(200); await shot('SK4-schanze-brett');
  await W(() => { const w = window.__advent.world, K = w.skiPlan().KICK; w.skiAt(K.s0 + 3, K.w, Math.PI, 14); w.skiForce({ f: 0, s: 0 }); w.skiSim(0.9); w.skiForce(null); });
  await sleep(200); await shot('SK4b-schanze-flug');
  const brd = await W(() => { const w = window.__advent.world; w.skiAt(w.skiPlan().START.s + 4, -3, Math.PI, 2); w.skiAuto({ vmax: 12 }); for (let t = 0; t < 90; t += 0.25) { if (w.skiSim(0.25).s < -2) break; } w.skiAuto(null); w.skiForce({ f: -1, s: 0 }); w.skiSim(3); w.skiForce(null); return w.skiInfo(); });
  check('Snowboard: ganze Abfahrt zählt', brd.downs >= 2, J({ downs: brd.downs }));

  // --- Leute am Hang ---
  const seen = await W(() => { const w = window.__advent.world, st = {}, airs = {}; for (let i = 0; i < 640; i++) { const r = w.skiSim(0.25); for (const n of r.npcs) { (st[n.name] ||= new Set()).add(n.state); if (n.air) airs[n.name] = 1; } } return { st: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, [...v]])), airs, kinds: w.skiInfo().npcs.map((n) => n.kind) }; });
  const all = Object.values(seen.st);
  check('Leute: 4 fahren Lift und Piste (Ski und Brett), Springer über die Schanze', all.length === 4 && all.every((s) => s.includes('lift') && s.includes('down')) && seen.kinds.includes('ski') && seen.kinds.includes('board') && Object.keys(seen.airs).length >= 1, J(seen));

  // --- Abschnallen, Rückgabe ---
  await p.keyboard.press('Escape'); await sleep(300);
  check('Esc: abgeschnallt, Anzeige weg', (await info()).state === 'off' && !(await p.locator('#sk-hud').isVisible()) && await p.locator('#compass').isVisible());

  // --- Sticker und Zähler ---
  const album = await W(() => JSON.parse(localStorage.getItem('album') || '{}'));
  check('Sticker: Sessellift, Pistenzauber, Brettlfahrer, Torlauf', ['lift', 'piste', 'board', 'slalom'].every((k) => album[k]), Object.keys(album).join(','));
  const ev = await poll(async () => { const pr = await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json(); return ['ski', 'skilift', 'skirun', 'slalom'].every((k) => pr.events?.[k]?.count >= 1); }, 6000);
  check('Zähler: ski, skilift, skirun, slalom beim Server', ev);
  // Übersicht
  await W(() => { const w = window.__advent.world; w.setPlayer(4, -60, -0.4, 0.02); }); await sleep(800); await shot('SK5-hang-ueberblick');
  await W(() => { const w = window.__advent.world; w.setPlayer(30, -78, 0.15, 0.02); }); await sleep(800); await shot('SK6-talstation');
  await W(() => { const w = window.__advent.world, pl = w.skiPlan(), q = pl.W(pl.START.s + 3, -2); w.setPlayer(q.x, q.z, Math.PI, -0.12); }); await sleep(900); await shot('SK7-gipfel-abfahrt');
  await W(() => { const w = window.__advent.world, pl = w.skiPlan(), q = pl.W(pl.START.s - 6, 6); w.setPlayer(q.x, q.z, 0.3, 0.05); }); await sleep(900); await shot('SK8-gipfel-huette');
  await W(() => { const w = window.__advent.world; w.setPlayer(28, -40, 0, 0.18); }); await sleep(900); await shot('SK9-berg-vom-dorf');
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
    await q.screenshot({ path: path.join(shots, `SK-handy-${name}-fahrt.png`), timeout: 120000 });
    // Lenken mit dem Knüppel (Touch) und Springen mit dem Knopf
    const h0 = (await Q(() => window.__advent.world.skiInfo())).hd;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vw * 0.22, y: vh * 0.62, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: vw * 0.22 + 60, y: vh * 0.62, id: 1 }] }); await sleep(900);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const h1 = (await Q(() => window.__advent.world.skiInfo())).hd;
    check(`${name}: Knüppel nach rechts lenkt nach rechts`, h0 - h1 > 0.1, J({ h0, h1 }));   // Echtzeit: in der CPU-Grafik unter Last laufen weniger Bilder
    const hp0 = (await Q(() => window.__advent.world.skiInfo())).hops; await q.locator('#act-jump').tap(); await sleep(150);
    check(`${name}: ⤴️ springt`, (await Q(() => window.__advent.world.skiInfo())).hops > hp0);
    // Umschauen: der Blick schwenkt von selbst zurück in Fahrtrichtung; aus dem Stand fährt man dorthin, wohin man schaut (#30)
    const off = () => Q(() => { const i = window.__advent.world.skiInfo(), a = i.look - i.hd; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); });
    const wipe = async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vw * 0.55, y: vh * 0.4, id: 3 }] }); for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: vw * 0.55 + k * 22, y: vh * 0.4, id: 3 }] }); await sleep(60); const v = await off(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return v; };
    await Q(() => window.__advent.world.skiAt(100, -3, Math.PI, 6)); await sleep(200); const w0 = await wipe(); await Q(() => window.__advent.world.skiSim(1.2)); const w1 = await off();
    check(`${name}: nach dem Umschauen schaut man wieder in Fahrtrichtung`, w0 > 0.25 && w1 < 0.1, J({ w0, w1 }));
    // 💨 gedrückt halten = schneller, loslassen = aus
    const bb = await q.locator('#act-boost').boundingBox();
    let bOn = -1, bOff = -1, hit = null;
    if (bb) { await Q(() => { const w = window.__advent.world; w.skiAt(100, -3, Math.PI, 8); });
      hit = await Q(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.id || e.className || e.tagName : null; }, [bb.x + bb.width / 2, bb.y + bb.height / 2]);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, id: 2 }] }); await sleep(700);
      bOn = (await Q(() => window.__advent.world.skiInfo())).pad;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(700); bOff = (await Q(() => window.__advent.world.skiInfo())).pad; }
    check(`${name}: 💨 halten gibt Schub, loslassen nicht`, bb && Math.min(bb.width, bb.height) >= 40 && hit === 'act-boost' && bOn === true && bOff === false, J({ bb, hit, bOn, bOff }));
    // Toast dazu (wieder ruhig am Hang, Statuszeile abgelaufen)
    await Q(() => { const w = window.__advent.world; w.skiAt(44, -3, Math.PI, 0); w.skiForce({ f: -1, s: 0 }); w.skiSim(3.2); w.skiForce(null); });
    await Q(() => { const t = document.getElementById('toast'); t.textContent = '🏂 Brett angeschnallt! Knüppel = lenken, Hocke, bremsen · 💨 schneller · ⤴️ springen'; t.hidden = false; }); await sleep(300);
    const o2 = await overlaps(q);
    check(`${name}: mit Meldung keine Überlappungen`, !o2.bad.length && !o2.off.length, J(o2.bad));
    await q.screenshot({ path: path.join(shots, `SK-handy-${name}-meldung.png`), timeout: 120000 });
    // im Sessel: Knöpfe weg, nur Umschauen
    await Q(() => { const w = window.__advent.world; w.skiAt(-3.5, 29, 0, 0); w.skiQueue('up'); for (let t = 0; t < 14; t += 0.2) if (w.skiSim(0.2).state === 'lift') break; w.skiSim(3); }); await sleep(500);
    const o3 = await overlaps(q), st = (await Q(() => window.__advent.world.skiInfo())).state;
    check(`${name}: im Sessellift keine Überlappungen, Aktionsknöpfe aus`, st === 'lift' && !o3.bad.length && !o3.off.length && !o3.seen.includes('#actions'), J({ st, ...o3 }));
    await q.screenshot({ path: path.join(shots, `SK-handy-${name}-lift.png`), timeout: 120000 });
    check(`${name}: keine Seitenfehler`, !e2.length, e2.join(' | '));
    await c.close();
  }
} catch (e) { console.log('FAIL Ausnahme ' + (e.stack || e)); fails++; }
await b.close(); srv.kill();
console.log(fails ? `\n${fails} Fehler` : '\nAlles grün'); process.exit(fails ? 1 : 0);
