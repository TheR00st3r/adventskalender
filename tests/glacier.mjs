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
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Shader Error/.test(m.text())) errs.push(m.text().slice(0, 200)); });   // ein Shaderfehler lässt Objekte still verschwinden p.setDefaultTimeout(120000);
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); localStorage.removeItem('glacier'); window.__advent.world.setMode('walk'); });
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.glacierInfo()), shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
  const go = (x, z, tx, tz, pitch = -0.1) => W(([x, z, y, pt]) => window.__advent.world.setPlayer(x, z, y, pt), [x, z, yawTo(x, z, tx, tz), pitch]);
  const me = () => W(() => window.__advent.world.getPlayer());
  const cave = (t) => W((t) => window.__advent.world.glacier().caveAt(t), t);

  // --- Lage ---
  const f = await W(() => window.__advent.world.features.glacier);
  check('Karte: Gletscherhöhle eingetragen, Weg vorhanden', !!f && f.way.length > 40, J({ n: f?.way.length, x: f?.x, z: f?.z }));
  const I0 = await info(); check('Start: Bergstation noch nicht erreicht', !I0.top, J(I0));

  // --- Weg: abgehen (Shift = laufen), Stück für Stück ---
  const pts = f.way, cr0 = await W(() => window.__advent.world.glacier().cross); let stuck = null, maxSlope = 0, worst = null;
  const h = (x, z) => W(([x, z]) => window.__advent.world.groundAt(x, z), [x, z]);
  for (let i = 0; i + 4 < pts.length; i += 4) {
    const a = pts[i], c = pts[i + 4], d = Math.hypot(c.x - a.x, c.z - a.z); if (d > 12 || [a, c].some((q) => Math.hypot(q.x - cr0.x, q.z - cr0.z) < 6)) continue;   // die Brücke wird weiter unten geprüft
    { const sl = Math.abs((await h(c.x, c.z)) - (await h(a.x, a.z))) / d; if (sl > maxSlope) { maxSlope = sl; worst = { a, c }; } }
    await go(a.x, a.z, c.x, c.z); await sleep(i < 40 ? 700 : 150); await p.keyboard.down('Shift'); await p.keyboard.down('KeyW'); await sleep(Math.max(300, d / 4.6 * 1000)); await p.keyboard.up('KeyW'); await p.keyboard.up('Shift');
    const q = await me(); if (Math.hypot(q.x - c.x, q.z - c.z) > 2.6) { stuck = { from: a, to: c, at: q }; break; }
  }
  check('Weg: lässt sich abgehen (kein Baum, Fels oder Rand im Weg)', !stuck, J(stuck || {}));
  const iTop = await info(); check('Weg: führt bis zur Bergstation (Gipfelplatz erreicht)', !stuck && iTop.top === true && Math.hypot(pts.at(-1).x - 52, pts.at(-1).z + 326) < 8, J({ top: iTop.top, end: pts.at(-1), n: pts.length }));
  check('Weg: nirgends steiler als 100 % (kurze Rampen, sonst Kehren)', maxSlope < 1.0, 'max ' + maxSlope.toFixed(2) + ' ' + J(worst));

  // --- Gleisbrücke: Rampe liegt auf einem Damm, Höhe entlang der Achse ohne Sprung, Weg läuft auf die Rampe ---
  { const Bg = await W(() => window.__advent.world.glacier().bridge), hs = await W((B) => { const o = []; for (let u = -24; u <= 24; u += 1) o.push(window.__advent.world.groundAt(B.x + B.dx * u, B.z + B.dz * u)); return o; }, Bg);
    const jump = Math.max(...hs.slice(1).map((y, i) => Math.abs(y - hs[i]))); check('Gleisbrücke: Gelände entlang der Rampe ohne Sprung', jump < 1.0, 'max ' + jump.toFixed(2));
    for (const sd of [-1, 1]) { const u = sd * 22, x = Bg.x + Bg.dx * u, z = Bg.z + Bg.dz * u; await go(x, z, Bg.x + Bg.dx * sd * 12, Bg.z + Bg.dz * sd * 12, -0.25); await sleep(500); await shot('GL-bruecke' + (sd < 0 ? 'A' : 'B')); } }

  // --- Brücklein über den Bach ---
  const bk = (sd) => W((sd) => window.__advent.world.glacier().bankAt(sd), sd), cr = await W(() => window.__advent.world.glacier().cross);
  { const w = await bk(-1), e = await bk(1); await go(w.x, w.z, e.x, e.z); await sleep(500); await shot('GL1-bruecke');
    let maxLift = 0; await p.keyboard.down('KeyW'); for (let i = 0; i < 40; i++) { await sleep(150); maxLift = Math.max(maxLift, (await info()).creekLift); } await p.keyboard.up('KeyW'); await sleep(300);
    const pe = await me(); const iB = await info();
    check('Brücke: man geht trocken über den Bach (Deck hebt an) und kommt drüben an', maxLift > 0.3 && iB.cu.u > 3 && iB.wetHits === 0, J({ maxLift, pe, cu: iB.cu })); }
  { const w = await bk(-1), v = await W(() => window.__advent.world.glacier().bridgeCreek || null); const ib = await info(), c = ib.bridgeCreek;
    // seitlich neben der Brücke (3,4 m längs des Bachs) ins Wasser laufen: das Ufer hält einen auf
    await go(w.x, w.z, w.x, w.z); const dx = cr.x - w.x, dz = cr.z - w.z, L = Math.hypot(dx, dz) || 1;
    await W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw, -0.1), [w.x - dz / L * 3.4, w.z + dx / L * 3.4, yawTo(w.x - dz / L * 3.4, w.z + dx / L * 3.4, cr.x - dz / L * 3.4, cr.z + dx / L * 3.4)]); await sleep(400);
    await p.keyboard.down('KeyW'); await sleep(2500); await p.keyboard.up('KeyW'); await sleep(300);
    const i4 = await info(); check('Wasser: ohne Brücke nicht durchwaten (Ufer hält auf)', i4.wetHits > 0, J(i4.cu) + ' ' + i4.wetHits); }

  // --- Höhle ---
  { // Boden im Gang: entlang der Mittellinie und beidseits davon steigt er gleichmäßig, keine Stufen (Knick je 0,1 m; das Ende der Steigung vor der Halle macht 1,7 cm)
    const st = await W(() => { const w = window.__advent.world, gl = w.glacier(), N = 330; let m = 0, at = null, n = 0; for (const o of [-1.5, -0.8, 0, 0.8, 1.5]) { const h = Array.from({ length: N }, (_, i) => { const t = i / N, a = gl.caveAt(t), b = gl.caveAt(t + 0.002), l = Math.hypot(b.x - a.x, b.z - a.z), x = a.x - (b.z - a.z) / l * o, z = a.z + (b.x - a.x) / l * o; return [w.heightAt(x, z), x, z]; }); for (let i = 1; i < N - 1; i++) { const k = Math.abs(h[i + 1][0] - 2 * h[i][0] + h[i - 1][0]); if (k > 0.01) n++; if (k > m) { m = k; at = [o, h[i][1], h[i][2]]; } } } return { m, at, n }; });
    check('Höhle: Boden ohne Stufen', st.m < 0.02 && st.n <= 5, J(st)); }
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
  const i5 = await info(); check('Höhle: Gang bis in die Halle begehbar', i5.inCave, J(i5));
  const pm = await me(); check('Höhle: man bleibt in der Röhre (Wände halten)', Math.hypot(pm.x - hall.x, pm.z - hall.z) < 6, J(pm));
  // Bank: hinsetzen (Augenhöhe sinkt, man bleibt sitzen), Bewegung steht wieder auf
  for (const bi of [0, 1]) { const bn = await W((BI) => { const t = window.__advent.world.glacier().life.bench(BI); return { x: t.see.x, z: t.see.z, l: t.label }; }, bi);
    await go(bn.x + 1.5, bn.z + 1.5, bn.x, bn.z); await sleep(400);
    const s1 = await W((BI) => { const g = window.__advent.world.glacier(), t = g.life.bench(BI); t.action(); return { sitting: t.label }; }, bi); await sleep(900);
    const s2 = await W(() => ({ lift: window.__advent.world.glacier().lift })); await p.keyboard.down('KeyW'); await sleep(500); await p.keyboard.up('KeyW'); await sleep(900);
    const s3 = await W((BI) => ({ lift: window.__advent.world.glacier().lift, label: window.__advent.world.glacier().life.bench(BI).label }), bi);
    check('Bank ' + bi + ': man kann sich hinsetzen (Augenhöhe sinkt) und mit Laufen wieder aufstehen', /Aufstehen/.test(s1.sitting) && s2.lift < -0.3 && s3.lift > -0.05 && /Hinsetzen/.test(s3.label), J({ s1, s2, s3 })); }
  // Schneetroll Brummel: begrüßen → Tee → ohne Lichtwesen kein Geschenk → mit fünf Lichtwesen Geschenk → kraulen
  await W(() => localStorage.removeItem('troll'));
  const tr = await W(() => { const g = window.__advent.world.glacier(); const r = { ...g.troll.info(), label: g.troll.thing.label, mush: g.atmo.info().mushrooms }; return r; });
  check('Troll: wartet in der Höhle, noch nicht begrüßt, Pilze am Weg', tr.step === 0 && /begrüßen/.test(tr.label) && tr.mush > 0 && Math.hypot(tr.x - hall.x, tr.z - hall.z) < 8, J(tr));
  const steps = await W(() => { const g = window.__advent.world.glacier(), T = g.troll, out = []; g.atmo.touch(-g.atmo.info().wisps); T.action(); out.push(T.info().step); T.action(); out.push(T.info().step); T.action(); out.push(T.info().step); return out; });
  check('Troll: Tee getrunken, ohne Lichtwesen noch kein Geschenk', J(steps) === '[1,2,2]', J(steps));
  const gift = await W(() => { const g = window.__advent.world.glacier(); g.atmo.touch?.(5); g.troll.action(); return g.troll.info(); });
  check('Troll: nach fünf Lichtwesen gibt es das Geschenk', gift.gift === true && gift.step === 3, J(gift));
  { const a = await cave(0.6), h = await cave(0.78); await go(a.x, a.z, h.x, h.z); await sleep(1500); const q0 = await W(() => window.__advent.world.glacier().troll.info()); let moved = 0;   // Brummel geht in seiner Halle umher
    for (let i = 0; i < 20 && moved < 1; i++) { await sleep(1000); const q = await W(() => window.__advent.world.glacier().troll.info()); moved = Math.hypot(q.x - q0.x, q.z - q0.z); }
    check('Troll: läuft in seiner Halle von Platz zu Platz', moved >= 1, J({ q0, moved })); }
  await go(t0.x - (q0.x - t0.x) * 20, t0.z - (q0.z - t0.z) * 20, t0.x, t0.z, 0.0); await sleep(300);
  await W(([x, z]) => window.__advent.world.setPlayer(x + 14, z + 8, 0.6, -0.12), [f.x, f.z]); await sleep(1200); await shot('GL5-aussen');
  check('Keine Seitenfehler', !errs.length, errs.join(' | '));
  await ctx.close();
} finally {
  await b.close(); srv?.kill();
}
console.log(fails ? `\n${fails} FEHLER` : '\nAlles gut.'); process.exit(fails ? 1 : 0);
