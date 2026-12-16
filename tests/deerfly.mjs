// Rentierflug (deerfly.js): Tasse am Glühweinstand mitnehmen (nicht beschwipst), einem Rentier geben (Herde, Komet/Tänzer, Rudolf & Co.), trinken,
// aufsteigen, selbst steuern (Tempo, lenken, Höhe), Funken, Geschenke abwerfen (begrenzt), Rand, Pause bei Fenstern, landen, Heimflug; kein anderer
// Schlitten am Himmel; Übersicht/Versetzen/Neuladen; mit Schwips kein Flug; Tasse drinnen verstaut; Sticker; Handy hoch und quer ohne Überlappungen
//   node tests/deerfly.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3994, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-fly-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-20"}' });   // Schlitten (Komet/Tänzer) ist offen
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = zeitraffer(await chromium.launch({ args: GL }));

async function open(opt) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Bildfehler|Nachbearbeitung|Shader|WebGL/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  return { p, errs };
}
const W = (p, fn, a) => p.evaluate(fn, a);
const fi = (p) => W(p, () => window.__advent.world.flyInfo());
const toast = (p) => W(p, () => document.getElementById('toast').textContent);
const stall = (p, side) => W(p, (side) => { const w = window.__advent.world, s = w.features.stall, dx = s.fx, dz = s.fz, at = (a, o) => [s.x + dx * o + dz * a, s.z + dz * o - dx * a]; const [x, z] = at(side, 2.9), [tx, tz] = at(side, 0.2); w.setPlayer(x, z, Math.atan2(-(tx - x), -(tz - z)), -0.1); }, side);
const label = (p) => W(p, () => { const e = document.getElementById('interact'); return e.hidden ? '' : e.textContent; });
// neben ein erwachsenes Herdentier stellen, es still halten und hinschauen
const nearHerd = (p, id) => W(p, (id) => { const w = window.__advent.world, d = w.herd.deer[id]; d.state = 'look'; d.t = 60; d.cool = 60; const q = d.g.position, a = d.g.rotation.y + Math.PI / 2, px = q.x + Math.sin(a) * 1.8, pz = q.z + Math.cos(a) * 1.8; w.setPlayer(px, pz, Math.atan2(-(q.x - px), -(q.z - pz)), -0.25); return { x: q.x, z: q.z }; }, id);
const box = (p, sels) => W(p, (sels) => { const out = {}; for (const s of sels) { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') continue; const r = e.getBoundingClientRect(); if (r.width >= 1) out[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; } return { els: out, vw: innerWidth, vh: innerHeight }; }, sels);
function overlaps(m) { const n = Object.keys(m.els), bad = []; for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = m.els[n[i]], c = m.els[n[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) bad.push(`${n[i]} × ${n[j]} (${Math.round(ox)}×${Math.round(oy)})`); } return bad; }
const offscreen = (m) => Object.keys(m.els).filter((s) => { const e = m.els[s]; return e.l < -1 || e.t < -1 || e.r > m.vw + 1 || e.b > m.vh + 1; });
const UI = ['.hud-buttons', '#fl-hud', '#fl-pad', '#joy', '#minimap', '#toast', '#album-chip', '#stars', '#look', '#actions', '#interact', '#bell'];

try {
  // ================= Rechner =================
  { const { p, errs } = await open({ viewport: { width: 1100, height: 760 } }); const shot = (s) => p.screenshot({ path: path.join(shots, `FLUG-desktop-${s}.png`) });
    // --- Tasse mitnehmen: eigener Knopf in der Mitte, nicht beschwipst, in der Hand ---
    await stall(p, 0); await sleep(600);
    check('Knopf „Tasse mitnehmen“ in der Mitte', /Tasse für ein Rentier mitnehmen/.test(await label(p)), await label(p));
    await stall(p, -0.85); await sleep(500); check('links weiterhin Glühwein', /Glühwein trinken/.test(await label(p)), await label(p));
    await stall(p, 0.85); await sleep(500); check('rechts weiterhin Schokolade', /Schokolade/.test(await label(p)), await label(p));
    await stall(p, 0); await sleep(500); await p.keyboard.press('KeyE'); await sleep(700);
    let f = await fi(p), dr = await W(p, () => window.__advent.world.drunkInfo());
    check('Tasse in der Hand, kein Schwips', f.mug && f.hand && dr.level === 0 && /Punsch/.test(await toast(p)), JSON.stringify({ mug: f.mug, hand: f.hand, dr }));
    check('Knopf wird zu „Tasse zurückgeben“', /Tasse zurückgeben/.test(await label(p)), await label(p));
    await shot('tasse');
    await p.keyboard.press('KeyE'); await sleep(400); f = await fi(p); check('zurückgeben geht', !f.mug && !f.hand, JSON.stringify({ mug: f.mug }));
    await p.keyboard.press('KeyE'); await sleep(400);
    // --- Tasse drinnen verstaut ---
    await W(p, () => window.__advent.world.cabinEnter()); await p.waitForFunction(() => window.__advent.world.cabinInfo().inside, null, { timeout: 60000 }); await sleep(500); f = await fi(p); check('im Blockhaus verstaut', f.mug && !f.hand, JSON.stringify({ mug: f.mug, hand: f.hand }));
    await W(p, () => window.__advent.world.cabinExit(true)); await p.waitForFunction(() => !window.__advent.world.cabinInfo().inside, null, { timeout: 20000 }); await sleep(800); f = await fi(p); check('draußen wieder in der Hand', f.mug && f.hand);
    // --- Herdentier: Knopf, trinken, aufsteigen ---
    check('Kälber nehmen keine Tasse, Erwachsene schon', f.mounts.filter((m) => /Wildes/.test(m.name)).length === 5 && f.mounts.some((m) => m.name === 'Komet') && f.mounts.some((m) => m.name === 'Rudolf'), f.mounts.map((m) => m.name).join());
    const home = await nearHerd(p, 1); await sleep(700);
    check('Rentier: „Tasse geben“', /Tasse an Wildes Rentier geben/.test(await label(p)), await label(p));
    await p.keyboard.press('KeyE'); await sleep(900);
    f = await fi(p); check('es trinkt', f.on && f.phase === 'drink' && !f.mug, f.phase);
    await shot('trinken');
    await p.waitForFunction(() => window.__advent.world.flyInfo().phase === 'fly', null, { timeout: 9000 });
    f = await fi(p); check('aufgestiegen und in der Luft', f.alt > 4 && /Festhalten/.test(await toast(p)), f.alt.toFixed(1) + ' m');
    check('Sticker im Sammelheft', await W(p, () => !!JSON.parse(localStorage.getItem('album') || '{}').skydeer));
    check('HUD sichtbar, Knöpfe am Blick weg', await W(p, () => !document.getElementById('fl-hud').hidden && document.getElementById('interact').hidden && document.body.classList.contains('deerfly')));
    await shot('abflug');
    // --- steuern: Tempo, lenken, steigen, sinken ---
    const f0 = await fi(p);
    await p.keyboard.down('KeyW'); await sleep(1500); await p.keyboard.up('KeyW');
    let f1 = await fi(p); check('W macht schneller', f1.v > f0.v + 3, f0.v.toFixed(1) + ' → ' + f1.v.toFixed(1));
    await p.keyboard.down('KeyS'); await sleep(900); await p.keyboard.up('KeyS'); const f2 = await fi(p); check('S bremst', f2.v < f1.v - 2, f1.v.toFixed(1) + ' → ' + f2.v.toFixed(1));
    await p.keyboard.down('KeyD'); await sleep(1200); await p.keyboard.up('KeyD'); f1 = await fi(p);
    check('D lenkt nach rechts', Math.atan2(Math.sin(f1.h - f2.h), Math.cos(f1.h - f2.h)) < -0.4, (f1.h - f2.h).toFixed(2));
    await p.keyboard.down('Space'); await sleep(1600); await p.keyboard.up('Space'); const f3 = await fi(p); check('Leertaste steigt', f3.y > f1.y + 4, f1.y.toFixed(1) + ' → ' + f3.y.toFixed(1));
    await p.keyboard.down('ShiftLeft'); await sleep(1000); await p.keyboard.up('ShiftLeft'); f1 = await fi(p); check('Shift sinkt', f1.y < f3.y - 2, f3.y.toFixed(1) + ' → ' + f1.y.toFixed(1));
    await shot('flug');
    check('Funken sprühen hinten', f1.sparks > 10, f1.sparks);
    // kein anderer Schlitten am Himmel, auch wenn er gerufen wird
    await W(p, () => window.__advent.world.callSleigh()); await sleep(1500); check('kein Weihnachtsmann-Schlitten während des Flugs', !(await fi(p)).sleigh);
    // --- tief über Dächer: hebt sanft an ---
    const roof = await W(p, () => { const w = window.__advent.world, h = w.houseInfo(7); w.fly.at(h.x, h.z, 1, 0); return h; }); await sleep(800);
    f1 = await fi(p); check('über einem Haus bleibt Abstand', f1.alt > 5, f1.alt.toFixed(1) + ' m');
    // --- Geschenke: fallen, landen, begrenzt ---
    await W(p, () => window.__advent.world.fly.at(-30, 30, 14, 0.5)); await sleep(300);
    for (let i = 0; i < 3; i++) { await p.keyboard.press('KeyE'); await sleep(600); }
    f1 = await fi(p); check('Geschenke fallen', f1.gifts === 3 && f1.falling >= 1, JSON.stringify({ g: f1.gifts, fall: f1.falling }));
    await W(p, () => window.__advent.world.flyLook(Math.PI, -0.45)); await sleep(500); await shot('zurueck');   // nach hinten geschaut: Funken und fallende Geschenke
    check('nach hinten: Funken sichtbar', (await fi(p)).sparks > 10);
    await W(p, () => window.__advent.world.flyLook(0, -0.12));
    await p.waitForFunction(() => window.__advent.world.flyInfo().landed.length >= 3, null, { timeout: 8000 });
    f1 = await fi(p);
    check('Geschenke liegen im Schnee', f1.landed.length >= 3 && f1.landed.every((q) => q.y < 20), JSON.stringify(f1.landed.map((q) => q.y.toFixed(1))));
    for (let i = 0; i < 24; i++) { await W(p, () => window.__advent.world.fly.drop()); await sleep(470); }
    await sleep(2500); f1 = await fi(p); check('Anzahl begrenzt (Vorrat wird wiederverwendet)', f1.landed.length <= 10 && f1.falling <= 6 && f1.pool.gifts === 16, JSON.stringify({ landed: f1.landed.length, fall: f1.falling, pool: f1.pool }));
    // --- Rand: dreht sanft um ---
    await W(p, () => { const w = window.__advent.world; w.fly.at(104, 0, 20, Math.PI / 2); }); await sleep(2500);
    f1 = await fi(p); check('am Rand dreht es um', f1.edge && Math.hypot(f1.x, f1.z) < 120 && /zu kalt/.test(await toast(p)), Math.hypot(f1.x, f1.z).toFixed(1) + ' ' + f1.h.toFixed(2));
    // --- Fenster offen: Flug ruht ---
    await p.locator('#btn-cal').click(); await sleep(400); const pa = await fi(p); await sleep(1200); const pb = await fi(p);
    check('Türchen-Übersicht offen: Flug ruht', Math.hypot(pa.x - pb.x, pa.z - pb.z) < 0.01 && pb.on, (Math.hypot(pa.x - pb.x, pa.z - pb.z)).toFixed(3));
    await p.locator('#modal-close').click(); await sleep(600); check('danach geht es weiter', Math.hypot((await fi(p)).x - pb.x, (await fi(p)).z - pb.z) > 1);
    // --- landen (L), absteigen, Heimflug ---
    await W(p, () => window.__advent.world.fly.at(-20, 20, 18, 0)); await sleep(200);
    await p.keyboard.press('KeyL'); await sleep(300); check('L: Landeanflug', (await fi(p)).phase === 'land');
    await p.waitForFunction(() => !window.__advent.world.flyInfo().on, null, { timeout: 9000 }); await sleep(300);
    f1 = await fi(p); const me = await W(p, () => window.__advent.world.getPlayer());
    check('gelandet und abgestiegen, Rentier fliegt heim', f1.homing.length === 1 && /gelandet/.test(await toast(p)) && !(await W(p, () => document.body.classList.contains('deerfly'))), JSON.stringify(f1.homing) + ' ' + await toast(p));
    const spot = await W(p, (me) => { const w = window.__advent.world, q = w.wallProbe([me.x, me.z], [me.x + 0.01, me.z]); return Math.hypot(q.x - me.x, q.z - me.z); }, me);
    check('Absteigeplatz ist frei', spot < 0.05, spot.toFixed(3));
    await shot('gelandet');
    await p.keyboard.down('KeyW'); await sleep(600); await p.keyboard.up('KeyW'); const me2 = await W(p, () => window.__advent.world.getPlayer()); check('zu Fuß geht es weiter', Math.hypot(me2.x - me.x, me2.z - me.z) > 0.5);
    await p.waitForFunction(() => !window.__advent.world.flyInfo().homing.length, null, { timeout: 25000 });
    const hd = (await W(p, () => window.__advent.world.herdInfo())).deer[1];
    check('Rentier wieder an seinem Platz in der Herde', !hd.held && hd.walkable && Math.hypot(hd.x - home.x, hd.z - home.z) < 3, JSON.stringify({ x: hd.x, z: hd.z, home }));

    // --- Komet am Schlitten; Übersicht beendet den Flug sicher; Schlitten fährt erst, wenn Komet zurück ist ---
    await W(p, () => window.__advent.world.flyMug(true)); const ki = (await fi(p)).mounts.findIndex((m) => m.name === 'Komet');
    await W(p, (i) => { const w = window.__advent.world, m = w.flyInfo().mounts[i]; w.setPlayer(m.x + 1.5, m.z, Math.PI / 2, -0.2); }, ki); await sleep(300);
    await W(p, (i) => window.__advent.world.flyGive(i), ki); await p.waitForFunction(() => window.__advent.world.flyInfo().phase === 'fly', null, { timeout: 9000 });
    check('Komet fliegt, Schlitten wartet', (await fi(p)).rideAway === 1 && (await fi(p)).name === 'Komet');
    await shot('komet');
    await W(p, () => window.__advent.world.startRide()); check('Rundfahrt startet nicht ohne Komet', !(await W(p, () => window.__advent.world.rideInfo().on)));
    await W(p, () => window.__advent.world.setMode('orbit')); await sleep(600); f1 = await fi(p);
    check('Übersicht: Flug endet sofort sicher', !f1.on && f1.homing.length === 1, JSON.stringify(f1.homing));
    await W(p, () => window.__advent.world.setMode('walk'));
    await p.waitForFunction(() => !window.__advent.world.flyInfo().homing.length, null, { timeout: 25000 });
    const pi = await W(p, () => window.__advent.world.petInfo()); f1 = await fi(p);
    check('Komet zurück im Geschirr', f1.rideAway === 0 && pi.things.every((t) => Math.abs(t.x) < 1e4), JSON.stringify(pi.things));

    // --- Rudolf im Dorf; Versetzen beendet; Neuladen ---
    await W(p, () => window.__advent.world.flyMug(true)); const ri = (await fi(p)).mounts.findIndex((m) => m.name === 'Rudolf');
    await W(p, (i) => { const w = window.__advent.world, m = w.flyInfo().mounts[i]; w.setPlayer(m.x + 1.5, m.z, Math.PI / 2, -0.2); }, ri); await sleep(400);
    await W(p, (i) => window.__advent.world.flyGive(i), ri); await p.waitForFunction(() => window.__advent.world.flyInfo().phase === 'fly', null, { timeout: 9000 });
    check('Rudolf fliegt', (await fi(p)).name === 'Rudolf');
    const take = await W(p, () => window.__advent.world.getPlayer());
    await W(p, () => window.__advent.world.fly.at(10, 10, 25, 0)); await sleep(2500);   // gemerkt wird der Startplatz am Boden
    const saved = await W(p, () => JSON.parse(localStorage.getItem('pos') || 'null'));
    check('gemerkte Position bleibt am Boden (Startplatz)', saved && Math.hypot(saved.x - take.x, saved.z - take.z) < 0.01, JSON.stringify(saved));
    await p.reload(); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2500);
    f1 = await fi(p); const me3 = await W(p, () => window.__advent.world.getPlayer());
    check('nach dem Neuladen: zu Fuß am Startplatz, keine Tasse', !f1.on && !f1.mug && f1.mounts.find((m) => m.name === 'Rudolf').ok && Math.hypot(me3.x - take.x, me3.z - take.z) < 1, JSON.stringify(me3));
    await W(p, () => document.getElementById('admin')?.remove());
    await W(p, () => window.__advent.world.flyMug(true)); const ri2 = (await fi(p)).mounts.findIndex((m) => m.name === 'Rudolf');
    await W(p, (i) => { const w = window.__advent.world, m = w.flyInfo().mounts[i]; w.setPlayer(m.x + 1.5, m.z, Math.PI / 2, -0.2); }, ri2); await sleep(300);
    await W(p, (i) => window.__advent.world.flyGive(i), ri2); await p.waitForFunction(() => window.__advent.world.flyInfo().phase === 'fly', null, { timeout: 9000 });
    await W(p, () => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(500); f1 = await fi(p);
    check('Versetzen: Flug endet, man steht am Ziel', !f1.on && Math.hypot((await W(p, () => window.__advent.world.getPlayer())).x, (await W(p, () => window.__advent.world.getPlayer())).z - 14) < 0.5);
    await p.waitForFunction(() => !window.__advent.world.flyInfo().homing.length, null, { timeout: 25000 });

    // --- mit Schwips kein Flug ---
    await stall(p, -0.85); await sleep(500); for (let i = 0; i < 4; i++) { await p.keyboard.press('KeyE'); await sleep(250); } await sleep(3000);
    await W(p, () => window.__advent.world.flyMug(true)); const r3 = (await fi(p)).mounts.findIndex((m) => m.name === 'Rudolf');
    await W(p, (i) => { const w = window.__advent.world, m = w.flyInfo().mounts[i]; w.setPlayer(m.x + 1.5, m.z, Math.PI / 2, -0.2); }, r3); await sleep(300);
    await W(p, (i) => window.__advent.world.flyGive(i), r3); await sleep(400); f1 = await fi(p);
    check('beschwipst: das Rentier will nicht', !f1.on && f1.mug && /Schwips/.test(await toast(p)), await toast(p));
    await W(p, () => window.__advent.world.drunkSkip(400)); await sleep(800);
    check('Rechner: keine Skriptfehler', !errs.length, errs.join(' | '));
    await p.context().close();
  }

  // ================= Handy hoch und quer =================
  for (const [name, opt] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']], ['klein', devices['iPhone SE']]]) {
    const { p, errs } = await open(opt); const shot = (s) => p.screenshot({ path: path.join(shots, `FLUG-${name}-${s}.png`) });
    await stall(p, 0); await sleep(600); await p.locator('#interact').tap(); await sleep(500);
    check(name + ': Tasse per Knopf', (await fi(p)).mug);
    await nearHerd(p, 2); await sleep(600);
    check(name + ': Knopf „Tasse geben“', /Tasse an/.test(await label(p)), await label(p));
    await p.locator('#interact').tap();
    await p.waitForFunction(() => window.__advent.world.flyInfo().phase === 'fly', null, { timeout: 9000 }); await sleep(400);
    const m = await box(p, UI); const bad = overlaps(m), off = offscreen(m);
    check(name + ': Flugknöpfe da, Blick-Knüppel und Spaßknöpfe weg', !!m.els['#fl-pad'] && !!m.els['#joy'] && !!m.els['#fl-hud'] && !m.els['#look'] && !m.els['#actions'] && !m.els['#interact'], Object.keys(m.els).join(' '));
    check(name + ': keine Überlappungen', !bad.length, bad.join('; '));
    check(name + ': alles im Bild', !off.length, off.join());
    const small = await W(p, () => [...document.querySelectorAll('#fl-pad button')].filter((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) < 44; }).length);
    check(name + ': Knöpfe groß genug', !small);
    await shot('flug');
    // ⬆️ halten = steigen, ⬇️ = sinken
    const y0 = (await fi(p)).y; const up = await p.locator('#fl-up').boundingBox();
    await W(p, (r) => { const e = document.getElementById('fl-up'); e.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, clientX: r.x + 20, clientY: r.y + 20, bubbles: true })); }, up); await sleep(1500);
    await W(p, () => document.getElementById('fl-up').dispatchEvent(new PointerEvent('pointerup', { pointerId: 5, bubbles: true })));
    const y1 = (await fi(p)).y; check(name + ': ⬆️ steigt', y1 > y0 + 3 && (await fi(p)).pad === 0, y0.toFixed(1) + ' → ' + y1.toFixed(1));
    await W(p, () => document.getElementById('fl-down').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 6, bubbles: true }))); await sleep(1000);
    await W(p, () => document.getElementById('fl-down').dispatchEvent(new PointerEvent('pointerup', { pointerId: 6, bubbles: true })));
    check(name + ': ⬇️ sinkt', (await fi(p)).y < y1 - 1.5);
    // Knüppel: rechts = lenken, vor = schneller
    await W(p, () => window.__advent.world.fly.at(0, 20, 20, 0)); await sleep(200);   // mitten überm Dorf, weit weg vom Rand
    const h0 = (await fi(p)).h, v0 = (await fi(p)).v;
    await W(p, () => { const j = document.getElementById('joy'), r = j.getBoundingClientRect(); j.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.15, bubbles: true })); });
    await sleep(1300); await W(p, () => document.getElementById('joy').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true })));
    const fj = await fi(p); check(name + ': Knüppel lenkt und gibt Gas', Math.atan2(Math.sin(fj.h - h0), Math.cos(fj.h - h0)) < -0.3 && fj.v > v0 + 2, (fj.h - h0).toFixed(2) + ' ' + v0.toFixed(1) + '→' + fj.v.toFixed(1));
    await p.locator('#fl-gift').tap(); await sleep(300); check(name + ': 🎁 wirft ab', (await fi(p)).gifts === 1);
    await p.locator('#fl-land').tap(); await sleep(200); check(name + ': 🛬 landet', (await fi(p)).phase === 'land');
    await p.waitForFunction(() => !window.__advent.world.flyInfo().on, null, { timeout: 9000 }); await sleep(500);
    const m2 = await box(p, UI);
    check(name + ': nach dem Landen normale Knöpfe zurück', !m2.els['#fl-pad'] && !m2.els['#fl-hud'] && !!m2.els['#look'] && !!m2.els['#actions'], Object.keys(m2.els).join(' '));
    await shot('gelandet');
    check(name + ': keine Skriptfehler', !errs.length, errs.join(' | '));
    await p.context().close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
