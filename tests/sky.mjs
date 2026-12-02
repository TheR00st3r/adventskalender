// Nachthimmel: echte Sternbilder (Horizontkoordinaten für 50° N, 21 Uhr MEZ am Kalendertag) und Sternschnuppen
//   node tests/sky.mjs        (Screenshots landen in ../screenshots)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3993, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-sky-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), sky = () => W(() => window.__advent.world.skyInfo()), simT = () => W(() => window.__advent.world.simTime());
  const gameWait = async (sec) => { const t0 = await simT(); await poll(async () => (await simT()) - t0 >= sec, 120000); };
  const s = await sky(); console.log('Sichtbare Sternbilder: ' + s.constellations.join(', ') + ' – ' + s.stars + ' Sterne, ' + s.lines + ' Linien');
  const must = ['Großer Bär', 'Kleiner Bär', 'Kassiopeia', 'Orion', 'Schwan', 'Stier', 'Zwillinge', 'Perseus', 'Fuhrmann', 'Kleiner Hund', 'Fische', 'Andromeda', 'Pegasus'];
  check('Katalog enthält genau die 13 gewünschten Sternbilder (+ Plejaden)', s.catalog.length === 14 && [...must, 'Plejaden'].every((n) => s.catalog.includes(n)), s.catalog.join(', '));
  check('Alle Sternbilder stehen im Dezember um 21 Uhr über dem Horizont', must.every((n) => s.constellations.includes(n)), 'fehlt: ' + must.filter((n) => !s.constellations.includes(n)).join(', '));
  check('Alle gezeichneten Sternbild-Sterne liegen über dem Horizont', s.minY > 0, 'min. y ' + s.minY.toFixed(3));
  check('Polarstern steht ≈ 50° hoch (geogr. Breite)', Math.abs(s.polaris - 50) < 2, s.polaris.toFixed(2) + '°');
  { const pol = s.centers['Kleiner Bär'], az = (v) => Math.atan2(v[0], -v[2]), north = s.north;   // Polarstern-Gegend liegt im Norden
    check('Kleiner Bär steht im Norden', Math.abs(az(pol) - az(north)) < 0.45); }
  check('Mindestens 14 Sternbilder und 100 Sterne', s.constellations.length >= 14 && s.stars >= 100, s.constellations.length + ' / ' + s.stars);
  // Blickrichtung des Spielers ist (-sin yaw, -cos yaw), pitch > 0 = nach oben
  const lookAt = async (v, dp = 0) => { const yaw = Math.atan2(-v[0], -v[2]), pitch = Math.max(0.12, Math.min(1.2, Math.asin(v[1]) + dp)); await W(([x, z, y, pt]) => window.__advent.world.setPlayer(x, z, y, pt), [-Math.sin(yaw) * 34, -Math.cos(yaw) * 34, yaw, pitch]); };   // am Dorfrand, Blick nach außen (freie Sicht)
  const n = s.north; await lookAt([n[0] * 0.8, 0.6, n[2] * 0.8]); await gameWait(4);   // Linien blenden beim Blick nach oben langsam ein
  await p.screenshot({ path: path.join(shots, 'SKY1-norden.png') });
  { const o = s.centers['Orion'], ta = s.centers['Stier'], m = [o[0] + ta[0], o[1] + ta[1], o[2] + ta[2]], l = Math.hypot(...m); await lookAt(m.map((x) => x / l)); await gameWait(1);
    await p.screenshot({ path: path.join(shots, 'SKY2-orion-stier.png') }); }
  { const c = s.centers['Pegasus'] || s.centers['Schwan']; await lookAt(c); await gameWait(1); await p.screenshot({ path: path.join(shots, 'SKY3-westen.png') }); }
  // Sternschnuppe
  await lookAt(s.centers['Fuhrmann'], -0.25); await gameWait(0.5);
  await poll(async () => !(await sky()).shooting, 60000);   // läuft gerade eine natürliche, wäre das Erzwingen wirkungslos
  const before = (await sky()).shots; await W(() => window.__advent.world.forceShootingStar());
  { const k = await sky(); check('Sternschnuppe startet', k.shooting && k.shots >= before + 1, 'Zähler ' + before + ' → ' + k.shots); }   // >= : eine natürliche Sternschnuppe kann dazwischenkommen
  await gameWait(0.4); const sh = await sky();
  check('Sternschnuppe ist im Blickfeld sichtbar', sh.shooting && sh.headOnScreen && sh.headOpacity > 0.3 && sh.head[1] > 0, JSON.stringify({ on: sh.headOnScreen, op: +sh.headOpacity.toFixed(2) }));
  await p.screenshot({ path: path.join(shots, 'SKY4-sternschnuppe.png') });
  check('Hinweis „Sternschnuppe“ erscheint', await poll(() => W(() => /Sternschnuppe/.test(document.getElementById('toast')?.textContent || '')), 30000));
  check('Sternschnuppe verglüht wieder', await poll(async () => !(await sky()).shooting, 120000));
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
