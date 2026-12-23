// Gletscherpfad: Märchenstationen (stehen eben und am Boden, Weg bleibt frei), Felstunnel hinter der Höhle (Durchlaufen in beide Richtungen), Tanz mit Brummel (Musik, Ende beim Hinausgehen)
//   node tests/maerchen.mjs            (startet einen eigenen Server auf PORT 3131; läuft dort schon einer, wird der benutzt)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = +(process.env.PORT || 3131), BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let srv = null;
try { if (!(await fetch(BASE + '/health')).ok) throw 0; } catch {
  srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 'test', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-maerchen-')) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch { /* noch nicht da */ } await sleep(100); }
}
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v));
const b = await chromium.launch({ args: GL });
try {
  const p = await b.newPage({ viewport: { width: 640, height: 420 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Shader Error|Modell nicht geladen/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(800);
  const W = (fn, a) => p.evaluate(fn, a); await W(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });

  // --- Stationen: Platz eben, Gruppe auf Bodenhöhe, Vorderseite zum Weg; das Eistor steht quer über dem Weg ---
  const st = await W(() => { const w = window.__advent.world, G = w.groundAt, g = w.glacier(), way = [g.wayA, g.wayA2, g.wayB, g.wayC].flatMap((v) => v.pts);
    return g.tales.info().spots.map((s) => { const n = way.reduce((m, q) => (Math.hypot(q.x - s.x, q.z - s.z) < Math.hypot(m.x - s.x, m.z - s.z) ? q : m)), y = G(s.x, s.z), i = way.indexOf(n), o = way[i + 1] || way[i - 1];
      let bump = 0; for (let k = 0; k < 16; k++) for (const r of [0.8, 1.5]) bump = Math.max(bump, Math.abs(G(s.x + Math.sin(k * 0.393) * r, s.z + Math.cos(k * 0.393) * r) - y));
      const toWay = Math.atan2(n.x - s.x, n.z - s.z), along = Math.atan2(o.x - n.x, o.z - n.z); return { id: s.id, bump, step: Math.abs(G(n.x, n.z) - y), lift: s.y - y, turn: Math.cos(s.yaw - toWay), across: Math.abs(Math.cos(s.yaw - along)) }; }); });
  const land = st.filter((s) => s.id !== 'eistor'), gate = st.find((s) => s.id === 'eistor');
  check('Stationen: alle zehn da', st.length === 10);
  check('Stationen: Boden ringsum eben und auf Weghöhe', land.every((s) => s.bump < 0.25 && s.step < 0.4), J(land.map((s) => [s.id, s.bump, s.step])));
  check('Stationen: stehen auf dem Boden (nichts schwebt)', st.every((s) => s.lift <= 0.001 && s.lift > -0.1), J(st.map((s) => [s.id, s.lift])));
  check('Stationen: Vorderseite zeigt zum Weg', land.every((s) => s.turn > 0.85), J(land.map((s) => [s.id, s.turn])));
  check('Eistor: spannt sich quer über den Weg', gate.across > 0.9, J(gate));

  // --- Felstunnel: in beide Richtungen durchlaufen (Taste, die Blickrichtung folgt dem Weg) ---
  for (const dir of [1, -1]) {
    const r = await W(async (dir) => { const w = window.__advent.world, C = w.glacier().wayC, a = dir > 0 ? 8 : 29, e = dir > 0 ? 29 : 8, q0 = C.at(a); w.setPlayer(q0.x, q0.z, 0, 0); let d = a, off = 0, jump = 0, y = w.groundAt(q0.x, q0.z);
      const key = (t) => ['KeyW', 'ShiftLeft'].forEach((code) => window.dispatchEvent(new KeyboardEvent(t, { code, key: code === 'KeyW' ? 'w' : 'Shift', shiftKey: true, bubbles: true }))); key('keydown');
      for (const t0 = performance.now(); performance.now() - t0 < 20000 && (e - d) * dir > 0.5;) { await new Promise((r) => setTimeout(r, 40)); const c = w.getPlayer(); let bd = 99; for (let k = d - 2; k < d + 2; k += 0.1) { const q = C.at(Math.max(0, k)), l = Math.hypot(q.x - c.x, q.z - c.z); if (l < bd) { bd = l; a_ = k; } } d = a_; off = Math.max(off, bd); const h = w.groundAt(c.x, c.z); jump = Math.max(jump, Math.abs(h - y)); y = h; const t = C.at(Math.max(0, d + 2.2 * dir)); w.setPlayer(c.x, c.z, Math.atan2(-(t.x - c.x), -(t.z - c.z)), 0); }
      key('keyup'); return { d, off, jump }; var a_; }, dir);
    check('Tunnel: ' + (dir > 0 ? 'bergauf' : 'bergab') + ' ohne Hängenbleiben durchlaufen', (dir > 0 ? r.d > 28 : r.d < 9) && r.off < 1.3 && r.jump < 0.6, J(r));
  }

  // --- Tanz mit Brummel: dauert so lange wie das Stück, endet mit der Musik, wenn man hinausgeht ---
  const T = () => W(() => window.__advent.world.glacier().troll.info());
  await W(() => { localStorage.setItem('troll', JSON.stringify({ met: 1, tea: 1, pet: 1 })); }); await p.reload(); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(800);
  await W(() => { document.getElementById('admin')?.remove(); const w = window.__advent.world, A = window.__advent.audio, d = A.trollDance; w.setMode('walk'); window.tune = []; A.trollDance = (o) => { const r = d(o); window.tune.push('an'); return { stop() { window.tune.push('aus'); r?.stop(); } }; }; const g = w.glacier(), h = g.hall; w.setPlayer(h.x + 1.5, h.z + 1, 0, 0); }); await sleep(800);
  let i = await T(); for (let k = 0; k < 6 && !(i.dance > 0); k++) { await W(() => window.__advent.world.glacier().troll.action()); await sleep(300); i = await T(); }
  check('Tanz: beginnt mit Musik und dauert so lange wie das Stück', i.dance > 15 && i.dance < 19 && J(await W(() => window.tune)) === '["an"]', J({ dance: i.dance }));
  await sleep(1500); const i2 = await T(); check('Tanz: läuft weiter', i2.dance > 0 && i2.dance < i.dance, J(i2.dance));
  await W(() => { const g = window.__advent.world.glacier(), t = g.caveAt(0); window.__advent.world.setPlayer(t.x, t.z, 0, 0); }); await sleep(800);
  check('Tanz: wer hinausgeht, beendet Tanz und Musik', (await T()).dance === 0 && J(await W(() => window.tune)) === '["an","aus"]', J(await W(() => window.tune)));
  check('Keine Seitenfehler', !errs.length, errs.join(' | '));
} finally { await b.close(); srv?.kill(); }
console.log(fails ? `\n${fails} FEHLER` : '\nAlles gut.'); process.exit(fails ? 1 : 0);
