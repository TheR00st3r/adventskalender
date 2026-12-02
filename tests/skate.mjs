// Schlittschuhlaufen auf dem Teich: Bank am Ufer, anziehen, gleiten, Ufer, Pirouette, ausziehen
//   node tests/skate.mjs        (Screenshots landen in ../screenshots)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3991, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-s-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  // Spielzeit: dt ist auf 0,05 s begrenzt, im Software-Rendering (wenige Bilder/s) läuft das Spiel also langsamer -> Wartezeiten strecken
  const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
  const slow = 1 / Math.min(1, fps * 0.05), gs = (ms) => sleep(ms * slow); console.log('Bildrate ' + fps.toFixed(1) + '/s, Spielzeit-Faktor ' + slow.toFixed(2));
  const W = (fn, a) => p.evaluate(fn, a), getP = () => W(() => window.__advent.world.getPlayer()), info = () => W(() => window.__advent.world.skateInfo());
  const f = await W(() => window.__advent.world.features), pond = f.pond, th = f.things.find((t) => /Schlittschuh/.test(t.label));
  // Teich ist länglich (Stadionform): sd < 0 = auf dem Eis
  const sd = (x, z) => { const t = Math.max(0, Math.min(pond.len, (x - pond.x0) * pond.ax + (z - pond.z0) * pond.az)); return Math.hypot(x - pond.x0 - pond.ax * t, z - pond.z0 - pond.az * t) - pond.r; };
  check('Teich ist zur Schlittschuhbahn vergrößert', pond.r >= 6.5, 'Breite ' + (2 * pond.r).toFixed(1) + ' m, Länge ' + (2 * pond.L).toFixed(1) + ' m, vorderes Ufer ' + (Math.hypot(pond.x0, pond.z0) - pond.r).toFixed(1) + ' m, hinteres ' + (Math.hypot(pond.x1, pond.z1) + pond.r).toFixed(1) + ' m vom Baum');
  check('Teich ist länger als breit, Längsachse zeigt vom Dorf weg', pond.len >= 3.5 && Math.abs(pond.L - pond.r - pond.len / 2) < 1e-6 && (pond.x * pond.ax + pond.z * pond.az) / Math.hypot(pond.x, pond.z) > 0.99);
  { const r = await W(async () => { const m = await import('/js/world.js'), p = window.__advent.world.features.pond; let hMax = 0, dMax = 0;
      for (let a = -p.L - 3; a <= p.L + 3; a += 0.4) for (let b = -p.r - 3; b <= p.r + 3; b += 0.4) { const x = p.x + p.ax * a - p.az * b, z = p.z + p.az * a + p.ax * b, s = m.pondSd(x, z); if (s < 1.8) hMax = Math.max(hMax, m.heightAt(x, z)); dMax = Math.max(dMax, Math.abs(s - (Math.hypot(Math.max(0, Math.abs(a) - p.len / 2), b) - p.r))); }
      return { hMax, dMax }; });
    check('Eis und Uferstreifen liegen nirgends unter dem Gelände', r.hMax < 0.05, 'max. Geländehöhe ' + r.hMax.toFixed(3) + ' m');
    check('pondSd passt zur Stadionform', r.dMax < 1e-6); }
  check('Bank mit Schlittschuhen steht am Ufer', !!th);
  const dx = th.x - pond.x, dz = th.z - pond.z, L = Math.hypot(dx, dz);
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.25), [th.x + dx / L * 1.3, th.z + dz / L * 1.3, Math.atan2(dx / L, dz / L)]); await sleep(500);
  await p.screenshot({ path: path.join(shots, 'S1-bank.png') });
  check('Knopf „Schlittschuh laufen“ erscheint', await poll(async () => (await p.locator('#interact').isVisible()) && /Schlittschuh laufen/.test(await p.locator('#interact').innerText()), 15000));
  await p.keyboard.press('KeyE'); check('Schlittschuhe an', await poll(() => W(() => window.__advent.world.skateOn()), 5000));
  await gs(1400); const pa = await getP(); check('Spieler steht auf dem Eis', sd(pa.x, pa.z) < 0);
  check('Knopf wechselt auf „ausziehen“', /ausziehen/.test(await p.locator('#interact').innerText()));
  // Gleiten: von der Mitte aus 1,2 s (Spielzeit) abstoßen, dann 0,8 s ausrollen lassen; Zeit wird an der Spieluhr gemessen
  const gameWait = async (sec) => { const t0 = (await info()).t; await poll(async () => (await info()).t - t0 >= sec, 120000); };
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [pond.x, pond.z + 3]);
  await p.keyboard.down('KeyW'); await gameWait(1.2); await p.keyboard.up('KeyW');
  const s1 = await info(), v1 = Math.hypot(s1.vx, s1.vz); await p.screenshot({ path: path.join(shots, 'S2-gleiten.png') });
  await gameWait(0.8); const s2 = await info(), v2 = Math.hypot(s2.vx, s2.vz), pg = await getP();
  check('Gleiten: Schwung bleibt nach dem Loslassen erhalten', v1 > 2 && v2 > v1 * 0.6 && sd(pg.x, pg.z) < -0.6, v1.toFixed(2) + ' → ' + v2.toFixed(2) + ' m/s in ' + (s2.t - s1.t).toFixed(2) + ' s');
  let maxD = -99; await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft');
  for (let i = 0; i < 25; i++) { await gs(200); const q = await getP(); maxD = Math.max(maxD, sd(q.x, q.z)); }
  await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW');
  check('Ufer hält den Läufer auf dem Eis', maxD <= 0, 'Abstand zum Ufer min. ' + (-maxD).toFixed(2) + ' m');
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [pond.x, pond.z + 4]); await p.keyboard.down('KeyW'); await gameWait(1.0); await p.keyboard.up('KeyW');
  const sb = await info(), vb = Math.hypot(sb.vx, sb.vz); await p.keyboard.down('KeyS'); await gameWait(0.35); await p.keyboard.up('KeyS'); const s3 = await info(), vs = Math.hypot(s3.vx, s3.vz);
  check('S bremst (viel stärker als Ausrollen)', vs < vb * 0.5, vb.toFixed(2) + ' → ' + vs.toFixed(2) + ' m/s in ' + (s3.t - sb.t).toFixed(2) + ' s');
  const y0 = (await getP()).yaw; await p.keyboard.press('KeyX'); await gs(1400);
  check('Pirouette mit X (eine volle Drehung)', (await info()).spins === 1 && Math.abs(Math.abs((await getP()).yaw - y0) - Math.PI * 2) < 0.4);
  await p.keyboard.press('Space'); await gs(150); check('Sprung auf dem Eis', (await W(() => window.__advent.world.debug())).jy > 0.05); await gs(1000);
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [pond.x - 2, pond.z]); await gs(300); await p.screenshot({ path: path.join(shots, 'S3-auf-dem-eis.png') });
  await W(() => window.__advent.world.stopSkate()); await gs(300); const pc = await getP();
  check('Schlittschuhe aus: wieder am Ufer', !(await W(() => window.__advent.world.skateOn())) && sd(pc.x, pc.z) > 0);
  check('Zu Fuß geht es wieder normal weiter', await (async () => { await p.keyboard.down('KeyW'); await gs(700); await p.keyboard.up('KeyW'); const q = await getP(); return Math.hypot(q.x - pc.x, q.z - pc.z) > 0.8; })());
  { const ux = pond.x / Math.hypot(pond.x, pond.z), uz = pond.z / Math.hypot(pond.x, pond.z);   // Blick von der Dorfseite über die ganze Bahn
    await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.18), [pond.x - ux * (pond.L + 6), pond.z - uz * (pond.L + 6), Math.atan2(-ux, -uz)]); await gs(500);
    await p.screenshot({ path: path.join(shots, 'S4-teich-uebersicht.png') }); }
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
