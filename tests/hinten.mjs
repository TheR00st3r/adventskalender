// Ansicht von hinten (thirdperson.js): Umschalten mit V, Wichtel sichtbar vor der Kamera, Augenansicht danach unverändert; dazu Berggasthof, Schanzenbahn, Skispringen, Snowbike und Eislauf
//   node tests/hinten.mjs        (Screenshots landen in ../screenshots)
import { SPUR } from '../public/js/skisprung.js';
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

  // ---- Skispringen: der Wichtel hat eigene Ski, die Ski der Ich-Ansicht sind nur mit eigenen Augen zu sehen (auch nach V mitten im Flug) ----
  // Fester Takt (40 ms je Bild), damit die Messung nicht davon abhängt, wie schnell der Rechner zeichnet; steht deshalb am Ende
  await W(() => { const raf = window.requestAnimationFrame.bind(window); let now = performance.now(), last = -1; performance.now = () => now; window.requestAnimationFrame = (f) => raf((ts) => { if (ts !== last) { last = ts; now += 40; } f(now); }); });
  await W(() => window.__advent.world.skiJumpStart()); await hinten('Skispringen', 'skijump', { min: 2 });
  const bot = () => W(() => { const j = window.__advent.world.skiJump(), c = (v) => Math.max(-1, Math.min(1, v)); j.setAuto((i) => { const a = {}; if (i.phase === 'ready' || i.phase === 'inrun') { a.f = c((10 * (i.opt - i.h) - 0.3) / 1.7); if (i.phase === 'inrun' && !i.take && i.xr < 1) a.press = true; } if (i.phase === 'flight') { a.s = c(-(3 * i.bal.x + 1.2 * i.bal.vx)); if (i.ttc < 0.05) a.press = true; } return a; }); j.start(); });
  await W(() => { const w = window.__advent.world, j = w.skiJump(), M = window.__sj = { ego: { hinten: 0, augen: 0 }, inrun: [], seite: [], tiefe: [], flug: [], telemark: [], auslauf: [], done: false }; let sc = j.group, ph = '', t = 0, v = 0, last = performance.now(), n = 0; while (sc.parent) sc = sc.parent;
    { const ski = j.tp.mesh, vor = sc.onBeforeRender; sc.onBeforeRender = function (...a) { vor.apply(this, a); let o = ski; while (o?.visible) o = o.parent; if (!o) n++; }; }   // im Moment des Zeichnens eingeblendet? (gezeichnet werden sie gebündelt, buendel.js)
    const V = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', key: 'v', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV', key: 'v', bubbles: true })); };
    const ends = (g) => { const m = g.children[0], P = m.geometry.attributes.position, a = g.position.clone(); let lo = null, hi = null, y = 9; for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i).applyMatrix4(m.matrix); y = Math.min(y, a.y); if (!lo || a.z < lo.z) lo = a.clone(); if (!hi || a.z > hi.z) hi = a.clone(); } lo.x = hi.x = 0; lo.y = hi.y = y; return [lo, hi]; };   // Heck und Spitze, auf Höhe der Lauffläche
    const tick = () => { const q = j.tp, now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), i = w.tpInfo(); last = now; if (q.phase !== ph) { ph = q.phase; t = 0; } else t += dt;
      if (t > 0.15 && (ph !== 'flight' || t < 0.45 || (t > 0.6 && t < 0.95) || t > 1.2)) M.ego[i.active ? 'hinten' : 'augen'] += n; n = 0;
      if (ph === 'flight' && ((v === 0 && t > 0.5) || (v === 1 && t > 1))) { v++; V(); }
      const s = []; if (i.active) sc.traverse((o) => { if (o.name === 'sprungski' && o.visible) s.push(o); });
      if (s.length === 2) { const [a, b] = s.map((g) => { const [lo, hi] = ends(g); return [lo.applyMatrix4(g.matrixWorld), hi.applyMatrix4(g.matrixWorld)]; }), neig = (e) => Math.atan2(e[0].y - e[1].y, Math.hypot(e[1].x - e[0].x, e[1].z - e[0].z)), h = (e) => e.map((p) => p.y - w.heightAt(p.x, p.z));
        if (ph === 'inrun' && t > 0.5) { const rand = (g) => { const m = g.children[0], P = m.geometry.attributes.position, a = g.position.clone(); let i = 9, o = 0; for (let k = 0; k < P.count; k++) { a.fromBufferAttribute(P, k).applyMatrix4(m.matrix).applyMatrix4(g.matrixWorld); i = Math.min(i, Math.abs(a.x - q.x)); o = Math.max(o, Math.abs(a.x - q.x)); } return [i, o]; };   // Innen- und Außenkante
          M.seite.push(...s.flatMap(rand)); for (const e of [a, b]) { const z = (e[0].z + e[1].z) / 2; M.tiefe.push((j.inrun.yAt(-92 - z) - (e[0].y + e[1].y) / 2) * Math.cos(q.pitch)); } }
        if (ph === 'inrun' && t > 0.5) M.inrun.push(Math.max(Math.abs(neig(a) - q.pitch), Math.abs(neig(b) - q.pitch)));
        if (ph === 'flight' && t > 1.8) { const r = Math.sign(a[0].x + a[1].x - b[0].x - b[1].x); M.flug.push([(a[0].x - b[0].x) * r, (a[1].x - b[1].x) * r]); }
        if (ph === 'outrun' && t > 0.3 && t < 1.1) M.telemark.push(Math.abs(a[0].z - b[0].z));
        if ((ph === 'outrun' && t > 0.3) || ph === 'result') M.auslauf.push(...h(a), ...h(b)); }
      if (ph === 'result' && t > 1) M.done = true; else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await bot();
  { const ok = !!await poll(() => W(() => window.__sj.done), 90000), m = await W(() => { const M = window.__sj, mm = (l) => l.length ? [Math.min(...l), Math.max(...l)].map((v) => +v.toFixed(3)) : null; return { bilder: [M.inrun.length, M.flug.length, M.telemark.length], ego: M.ego, inrun: mm(M.inrun), seite: mm(M.seite), tiefe: mm(M.tiefe), heck: mm(M.flug.map((q) => q[0])), spitze: mm(M.flug.map((q) => q[1])), telemark: mm(M.telemark), auslauf: mm(M.auslauf) }; }), x = JSON.stringify(m);
    check('Skispringen: Sprung läuft durch', ok, x); check('Skispringen: von hinten keine Ski der Ich-Ansicht, mit eigenen Augen (V im Flug) sind sie da', m.ego.hinten === 0 && m.ego.augen > 0, JSON.stringify(m.ego));
    check('Anlauf: Ski liegen auf der Bahn', m.inrun?.[1] < 0.05, m.inrun + ''); check('Anlauf: jeder Ski läuft in seiner Rille', m.seite?.[0] > SPUR.x - SPUR.b / 2 && m.seite?.[1] < SPUR.x + SPUR.b / 2 && m.tiefe?.[0] > 0.01 && m.tiefe?.[1] <= SPUR.t + 0.005, 'Kanten ' + m.seite + ', Tiefe ' + m.tiefe); check('Flug: Ski im V, hinten nicht gekreuzt', m.heck?.[0] > 0.02 && m.spitze?.[0] > m.heck[1] + 0.2, m.heck + ' / ' + m.spitze);
    check('Telemark: ein Ski vorn, einer hinten', m.telemark?.[0] > 0.2, m.telemark + ''); check('Auslauf: Ski liegen auf dem Schnee', m.auslauf?.[0] > -0.06 && m.auslauf?.[1] < 0.16, m.auslauf + ''); await shot('skisprung'); }
  await W(() => window.__advent.world.skiJump().setAuto(null)); await p.keyboard.press('KeyX'); await hinten('Nach dem Springen', 'walk', { min: 2 });
  check('Keine Fehler in der Konsole', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { fails++; console.log('FAIL Ausnahme ' + e.stack); } finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'alles bestanden'); process.exit(fails ? 1 : 0);
