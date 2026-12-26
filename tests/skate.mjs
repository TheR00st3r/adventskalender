// Schlittschuhlaufen auf dem Teich: Bank am Ufer, anziehen, gleiten, Ufer, Pirouette, ausziehen
//   node tests/skate.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3991, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-s-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });   // Schlittschuhe ab dem 4.12., das Gestell der Eisstockbahn ab dem 10.12. (Freischaltung)
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  // Spielzeit: dt ist auf 0,05 s begrenzt, im Software-Rendering (wenige Bilder/s) läuft das Spiel also langsamer -> Wartezeiten strecken
  const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
  const slow = 1 / Math.min(1, fps * 0.05), gs = (ms) => sleep(ms * slow); console.log('Bildrate ' + fps.toFixed(1) + '/s, Spielzeit-Faktor ' + slow.toFixed(2));
  const W = (fn, a) => p.evaluate(fn, a), getP = () => W(() => window.__advent.world.getPlayer()), info = () => W(() => window.__advent.world.skateInfo());
  const f = await W(() => window.__advent.world.features), pond = f.pond, sa = f.skateArea, rk = f.rink, cu = f.curling, th = f.things.find((t) => /Schlittschuh/.test(t.label));
  // Teich ist länglich (Stadionform): sd < 0 = auf dem Eis; der ganze Teich ist Schlittschuhbahn (sa = pond), daneben auf eigenem Eis mit Bande die Eisstockbahn rk
  const sdOf = (p) => (x, z) => { const t = Math.max(0, Math.min(p.len, (x - p.x0) * p.ax + (z - p.z0) * p.az)); return Math.hypot(x - p.x0 - p.ax * t, z - p.z0 - p.az * t) - p.r; }, sd = sdOf(sa), sdRink = sdOf(rk);
  const area = (p) => Math.PI * p.r * p.r + 2 * p.r * p.len, front = Math.hypot(pond.x0, pond.z0) - pond.r, back = Math.hypot(pond.x1, pond.z1) + pond.r;
  check('Teich ist deutlich größer geworden (früher 18 x 22,5 m Schlittschuhbahn)', pond.r >= 10.5 && area(pond) >= 2 * (Math.PI * 81 + 18 * 4.5), 'Breite ' + (2 * pond.r).toFixed(1) + ' m, Länge ' + (2 * pond.L).toFixed(1) + ' m, Fläche ' + area(pond).toFixed(0) + ' m², vorderes Ufer ' + front.toFixed(1) + ' m, hinteres ' + back.toFixed(1) + ' m vom Baum');
  check('Teich ist länger als breit, Längsachse zeigt vom Dorf weg', pond.len >= 15 && Math.abs(pond.L - pond.r - pond.len / 2) < 1e-6 && (pond.x * pond.ax + pond.z * pond.az) / Math.hypot(pond.x, pond.z) > 0.99);
  check('Der ganze Teich ist Schlittschuhbahn', ['x0', 'z0', 'x1', 'z1', 'r', 'len', 'ax', 'az'].every((k) => sa[k] === pond[k]));
  check('Ufer: vorne Abstand zum Ringweg (r 27), hinten vor der Bahnstrecke', front >= 27 + 2.5 && back <= 72.01, 'vorne ' + front.toFixed(1) + ' m, hinten ' + back.toFixed(1) + ' m');
  { const gap = Math.min(...Array.from({ length: 41 }, (_, i) => { const t = rk.len * i / 40, x = rk.x0 + rk.ax * t, z = rk.z0 + rk.az * t; return sd(x, z) - rk.r; }));
    check('Eisstockbahn liegt auf eigenem Eis neben dem Teich, hinten vor der Bahnstrecke', gap >= 4 && Math.hypot(rk.x1, rk.z1) + rk.r <= 72.01 && rk.r >= 2.5, 'Abstand der Ufer ' + gap.toFixed(1) + ' m, Eis ' + (2 * rk.r) + ' x ' + (2 * rk.L).toFixed(1) + ' m'); }
  { const r = await W(async ([cu]) => { const m = await import('/js/world.js'); let inRink = true, flat = 0, lane = 0, front = 0;
      for (let s = -0.7; s <= cu.length + 1e-6; s += 0.25) for (let q = -cu.halfWidth; q <= cu.halfWidth + 1e-6; q += 0.25) { const p = m.rinkXZ(s, q); if (!(m.rinkSd(p.x, p.z) < -0.05)) inRink = false; lane = Math.max(lane, m.heightAt(p.x, p.z)); }
      for (let i = 0; i < 4000; i++) { const x = cu.house.x + (Math.random() - 0.5) * 50, z = cu.house.z + (Math.random() - 0.5) * 50; if (m.rinkSd(x, z) < 0.5) flat = Math.max(flat, m.heightAt(x, z)); if (m.rinkSd(x, z) < 0 && m.skateSd(x, z) < 0) front++; }
      const L = m.rinkLane(cu.house.x, cu.house.z), st = m.rinkLane(cu.start.x, cu.start.z), en = m.rinkLane(cu.end.x, cu.end.z);
      return { inRink, flat, lane, front, house: L, st, en, standSd: m.pondSd(cu.stand.x, cu.stand.z), standH: m.heightAt(cu.stand.x, cu.stand.z), throwSd: m.rinkSd(cu.throw.x, cu.throw.z) }; }, [cu]);
    check('Bahn liegt ganz auf dem Eis der Eisstockbahn (nicht auf dem Teich)', r.inRink && r.front === 0 && r.throwSd < 0, 'Bahn ' + cu.width + ' x ' + cu.length.toFixed(1) + ' m, Daube ' + cu.houseDist + ' m hinter der Abwurflinie');
    check('Eisstockbahn ist eben', r.flat < 0.02 && r.lane < 1e-6, 'max. Geländehöhe ' + r.flat.toFixed(3) + ' m');
    check('Bahnkoordinaten passen (Abwurflinie s = 0, Daube auf der Mittellinie, Zielkreise in der Bahn)', Math.abs(r.st.s) < 1e-9 && Math.abs(r.house.s - cu.houseDist) < 1e-9 && Math.abs(r.house.q) < 1e-9 && Math.abs(r.en.s - cu.length) < 1e-9 && cu.rings.at(-1) < cu.halfWidth && cu.houseDist + cu.rings.at(-1) < cu.length && cu.length >= 15);
    check('Eisstock-Stand liegt zu Fuß erreichbar am Ufer', r.standSd > 1 && r.standSd < 2.5 && r.standH < 0.05, 'Abstand zum Ufer ' + r.standSd.toFixed(2) + ' m'); }
  { const r = await W(async () => { const m = await import('/js/world.js'), i = window.__advent.world.fishInfo(); return { rink: m.rinkSd(i.hole.x, i.hole.z), skate: m.skateSd(i.hole.x, i.hole.z) }; });
    check('Eisloch liegt auf der Schlittschuhbahn, nicht auf der Eisstockbahn', r.rink > 0.5 && r.skate < -0.6, 'Abstand zur Bande ' + (-r.skate).toFixed(2) + ' m'); }
  { const r = await W(async () => { const m = await import('/js/world.js'), F = window.__advent.world.features; let hMax = 0, dMax = 0, uMax = 0;
      for (const [p, fn] of [[F.pond, m.skateSd], [F.rink, m.rinkSd]]) for (let a = -p.L - 3; a <= p.L + 3; a += 0.4) for (let b = -p.r - 3; b <= p.r + 3; b += 0.4) {
        const x = p.x + p.ax * a - p.az * b, z = p.z + p.az * a + p.ax * b, s = fn(x, z); if (s < 1.8) hMax = Math.max(hMax, m.heightAt(x, z));
        dMax = Math.max(dMax, Math.abs(s - (Math.hypot(Math.max(0, Math.abs(a) - p.len / 2), b) - p.r))); uMax = Math.max(uMax, Math.abs(m.pondSd(x, z) - Math.min(m.skateSd(x, z), m.rinkSd(x, z)))); }
      return { hMax, dMax, uMax }; });
    check('Eis und Uferstreifen (Teich und Eisstockbahn) liegen nirgends unter dem Gelände', r.hMax < 0.05, 'max. Geländehöhe ' + r.hMax.toFixed(3) + ' m');
    check('skateSd/rinkSd passen zur Stadionform, pondSd = nächstes Eis', r.dMax < 1e-6 && r.uMax < 1e-9); }
  // Zu Fuß auf dem Eis (ohne Schlittschuhe): schlittern wie am Nordpol – Tempo kommt nur träge, ohne Eingabe rutscht man weiter; auf Schnee bleibt man sofort stehen
  { const simW = async (sec) => { const t0 = await W(() => window.__advent.world.simTime()); await poll(async () => (await W(() => window.__advent.world.simTime())) - t0 >= sec, 120000); };
    const vel = async () => { const s = await info(); return Math.hypot(s.vx, s.vz); };
    const walk = async (x, z, yaw) => { await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [x, z, yaw]); await gs(300); await p.keyboard.down('KeyW'); await simW(0.35); const v1 = await vel(); await simW(0.9); await p.keyboard.up('KeyW'); const v2 = await vel(); await simW(0.5); return [v1, v2, await vel()]; };
    const ice = await walk(sa.x - sa.ax * 6, sa.z - sa.az * 6, Math.atan2(-sa.ax, -sa.az)), snowV = await walk(th.x - sa.ax * 4 + 6 * sa.az, th.z - sa.az * 4 - 6 * sa.ax, Math.atan2(sa.az, -sa.ax));
    const toast = await p.locator('#toast').innerText().catch(() => '');
    check('Ohne Schlittschuhe: auf dem Eis kommt man nur träge in Fahrt', ice[0] < 1.6 && snowV[0] > 2.5, 'nach 0,35 s ' + ice[0].toFixed(2) + ' m/s (auf Schnee ' + snowV[0].toFixed(2) + ')');
    check('Ohne Schlittschuhe: nach dem Loslassen schlittert man weiter', ice[2] > 0.6 && snowV[2] < 0.1, '0,5 s nach dem Loslassen ' + ice[2].toFixed(2) + ' m/s (auf Schnee ' + snowV[2].toFixed(2) + ')');
    console.log('  Meldung beim Betreten des Eises: ' + toast);
    // Bande der Eisstockbahn: seitlich kommt man nicht drüber, vorne durch den Durchgang schon
    const into = async (x, z, yaw) => { await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [x, z, yaw]); await gs(200); await p.keyboard.down('KeyW'); await simW(1.6); await p.keyboard.up('KeyW'); await gs(200);
      return W(async () => { const m = await import('/js/world.js'), q = window.__advent.world.getPlayer(); return m.rinkSd(q.x, q.z); }); };
    const nx = -rk.az * rk.side, nz = rk.ax * rk.side, mx = rk.x + nx * (rk.r + 2), mz = rk.z + nz * (rk.r + 2);   // außen an der Längsseite (abseits vom Teich)
    const side = await into(mx, mz, Math.atan2(nx, nz));
    const fx = rk.x0 - rk.ax * (rk.r + 2.5), fz = rk.z0 - rk.az * (rk.r + 2.5), gate = await into(fx, fz, Math.atan2(-rk.ax, -rk.az));
    await p.screenshot({ path: path.join(shots, 'S0-eisstockbahn-durchgang.png') });
    check('Bande: seitlich kein Weg aufs Eis der Eisstockbahn, vorne durch den Durchgang schon', side > 0.2 && gate < -0.3, 'seitlich ' + side.toFixed(2) + ' m, Durchgang ' + gate.toFixed(2) + ' m'); }
  check('Bank mit Schlittschuhen steht am Ufer', !!th);
  const dx = th.x - sa.x, dz = th.z - sa.z, L = Math.hypot(dx, dz);
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.25), [th.x + dx / L * 1.3, th.z + dz / L * 1.3, Math.atan2(dx / L, dz / L)]); await sleep(500);
  await p.screenshot({ path: path.join(shots, 'S1-bank.png') });
  check('Knopf „Schlittschuh laufen“ erscheint', await poll(async () => (await p.locator('#interact').isVisible()) && /Schlittschuh laufen/.test(await p.locator('#interact').innerText()), 15000));
  await p.keyboard.press('KeyE'); check('Schlittschuhe an', await poll(() => W(() => window.__advent.world.skateOn()), 5000));
  await gs(1400); const pa = await getP(); check('Spieler steht auf dem Eis', sd(pa.x, pa.z) < 0);
  check('Knopf wechselt auf „ausziehen“', /ausziehen/.test(await p.locator('#interact').innerText()));
  // Gleiten: von der Mitte aus 1,2 s (Spielzeit) abstoßen, dann 0,8 s ausrollen lassen; Zeit wird an der Spieluhr gemessen
  const gameWait = async (sec) => { const t0 = (await info()).t; await poll(async () => (await info()).t - t0 >= sec, 120000); };
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [sa.x, sa.z + 3]);
  await p.keyboard.down('KeyW'); await gameWait(1.2); await p.keyboard.up('KeyW');
  const s1 = await info(), v1 = Math.hypot(s1.vx, s1.vz); await p.screenshot({ path: path.join(shots, 'S2-gleiten.png') });
  await gameWait(0.8); const s2 = await info(), v2 = Math.hypot(s2.vx, s2.vz), pg = await getP();
  check('Gleiten: Schwung bleibt nach dem Loslassen erhalten', v1 > 2 && v2 > v1 * 0.6 && sd(pg.x, pg.z) < -0.6, v1.toFixed(2) + ' → ' + v2.toFixed(2) + ' m/s in ' + (s2.t - s1.t).toFixed(2) + ' s');
  let maxD = -99; await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft');
  for (let i = 0; i < 25; i++) { await gs(200); const q = await getP(); maxD = Math.max(maxD, sd(q.x, q.z)); }
  await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW');
  check('Ufer hält den Läufer auf dem Eis', maxD <= 0, 'Abstand zum Ufer min. ' + (-maxD).toFixed(2) + ' m');
  // Mit Schwung quer über den Teich geradewegs auf die Eisstockbahn zu – der Läufer prallt am Ufer ab und bleibt auf dem Teich
  { const dx = rk.x - sa.x, dz = rk.z - sa.z, L = Math.hypot(dx, dz);
    await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [sa.x, sa.z, Math.atan2(-dx / L, -dz / L)]); let mx = -99, rmin = 99;
    await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft');
    for (let i = 0; i < 20; i++) { await gs(150); const q = await W(async () => { const m = await import('/js/world.js'), q = window.__advent.world.getPlayer(); return { s: m.skateSd(q.x, q.z), r: m.rinkSd(q.x, q.z) }; }); mx = Math.max(mx, q.s); rmin = Math.min(rmin, q.r); }
    await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW'); await p.screenshot({ path: path.join(shots, 'S3b-ufer.png') });
    check('Ufer: Läufer bleibt auf dem Teich, nicht auf der Eisstockbahn', mx <= 0 && rmin > 0, 'Abstand zum Ufer min. ' + (-mx).toFixed(2) + ' m'); }
  // Zimt und Flocke (und alle anderen Figuren) bleiben auf der Schlittschuhbahn
  { let bad = 0, onIce = 0; for (let k = 0; k < 12; k++) { const r = await W(async () => { const m = await import('/js/world.js'), out = []; for (let i = 0; i < 400; i++) { let q; try { q = window.__advent.world.figureXZ(i); } catch { break; } out.push([m.pondSd(q.x, q.z), m.skateSd(q.x, q.z)]); } return out; });
      for (const [ps, ss] of r) if (ps < 0) { onIce++; if (ss > -0.3) bad++; } await gs(250); }
    check('Schlittschuhläufer drehen ihre Runden nur auf der Schlittschuhbahn', onIce > 0 && bad === 0, onIce + ' Proben auf dem Eis, ' + bad + ' außerhalb'); }
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [sa.x, sa.z + 4]); await p.keyboard.down('KeyW'); await gameWait(1.0); await p.keyboard.up('KeyW');
  const sb = await info(), vb = Math.hypot(sb.vx, sb.vz); await p.keyboard.down('KeyS'); await gameWait(0.35); await p.keyboard.up('KeyS'); const s3 = await info(), vs = Math.hypot(s3.vx, s3.vz);
  check('S bremst (viel stärker als Ausrollen)', vs < vb * 0.5, vb.toFixed(2) + ' → ' + vs.toFixed(2) + ' m/s in ' + (s3.t - sb.t).toFixed(2) + ' s');
  const y0 = (await getP()).yaw; await p.keyboard.press('KeyC'); await gs(1400);
  check('Pirouette mit C (eine volle Drehung)', (await info()).spins === 1 && Math.abs(Math.abs((await getP()).yaw - y0) - Math.PI * 2) < 0.4);
  await p.keyboard.press('Space'); await gs(150); check('Sprung auf dem Eis', (await W(() => window.__advent.world.debug())).jy > 0.05); await gs(1000);
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [sa.x - 2, sa.z]); await gs(300); await p.screenshot({ path: path.join(shots, 'S3-auf-dem-eis.png') });
  await W(() => window.__advent.world.stopSkate()); await gs(300); const pc = await getP();
  check('Schlittschuhe aus: wieder am Ufer', !(await W(() => window.__advent.world.skateOn())) && sd(pc.x, pc.z) > 0);
  check('Zu Fuß geht es wieder normal weiter', await (async () => { await p.keyboard.down('KeyW'); await gs(700); await p.keyboard.up('KeyW'); const q = await getP(); return Math.hypot(q.x - pc.x, q.z - pc.z) > 0.8; })());
  { const ux = pond.x / Math.hypot(pond.x, pond.z), uz = pond.z / Math.hypot(pond.x, pond.z);   // Blick von der Dorfseite über die ganze Bahn
    await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.18), [pond.x - ux * (pond.L + 6), pond.z - uz * (pond.L + 6), Math.atan2(-ux, -uz)]); await gs(500);
    await p.screenshot({ path: path.join(shots, 'S4-teich-uebersicht.png') }); }
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
