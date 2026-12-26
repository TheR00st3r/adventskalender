// Kirchenorgel: am Spieltisch hinsetzen, Tasten fangen, Töne halten, Pfeifen leuchten, Stille Nacht lernen:  node tests/orgel.mjs
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const PORT = 3114, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = path.resolve('screenshots'); fs.mkdirSync(out, { recursive: true });
const srv = spawn(process.execPath, ['server/index.js'], { cwd: process.cwd(), env: { ...process.env, PORT, ADMIN_TOKEN: 'test', CONTENT_DIR: path.join(process.cwd(), 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-o-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1000, height: 680 } })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('gfx', 'niedrig'); } catch {} });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1000);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });
  const W = (f, a) => p.evaluate(f, a), org = () => W(() => window.__advent.world.churchOrgan().info());
  // Tür auf, zum Spieltisch (Ortskoordinate 1,1 / -5,05 im Schiff)
  const c = Math.cos(-0.6283), s = Math.sin(-0.6283), K = 1.15, X = 21.1603 + (1.1 * c + -5.05 * s) * K, Z = -29.1246 + (-1.1 * s + -5.05 * c) * K;
  await W(() => window.__advent.world.churchDoor()); await sleep(1500);
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0, 0), [X + 0.3, Z + 0.3]); await sleep(500);
  check('Orgel: aus', !(await org()).on);
  await W(() => window.__advent.world.churchOrgan().start()); await sleep(400);
  check('Orgel: an, Spieler sitzt am Tisch', (await org()).on && Math.hypot((await W(() => window.__advent.world.getPlayer())).x - X, (await W(() => window.__advent.world.getPlayer())).z - Z) < 0.2);
  await p.keyboard.down('KeyA'); await p.keyboard.down('KeyD'); await sleep(300);
  const h = await org(); check('Orgel: zwei Tasten gleichzeitig (c und e)', h.held.includes(0) && h.held.includes(4), JSON.stringify(h));
  const pp = await W(() => window.__advent.world.getPlayer()); check('Orgel: A/D bewegen den Spieler nicht', Math.hypot(pp.x - X, pp.z - Z) < 0.2, JSON.stringify(pp));
  await p.screenshot({ path: path.join(out, 'ORG1-spielen.png') });
  await p.keyboard.up('KeyA'); await p.keyboard.up('KeyD'); await sleep(200); check('Orgel: Tasten los = still', (await org()).held.length === 0);
  await p.keyboard.press('Digit3'); await p.keyboard.press('ArrowRight'); const r = await org(); check('Orgel: Register Tutti, Oktave +1', r.reg === 2 && r.oct === 1, JSON.stringify(r));
  await W(() => window.__advent.world.churchOrgan().stop()); await sleep(200);
  // Stille Nacht lernen: Knopf, dann die richtigen Tasten
  await W(() => window.__advent.world.churchOrgan().start()); await sleep(200);
  await p.getByText('Stille Nacht lernen').click(); check('Orgel: Lernmodus an', (await org()).song === 0);
  const seq = [7, 9, 7, 4]; for (const n of seq) await W((n) => { const o = window.__advent.world.churchOrgan(); o.down(n); o.up(n); }, n);
  check('Orgel: richtige Töne rücken das Lied vor, falscher nicht', (await org()).song === 4);
  await W(() => { const o = window.__advent.world.churchOrgan(); o.down(1); o.up(1); }); check('Orgel: falscher Ton bremst nicht', (await org()).song === 4);
  await p.keyboard.press('Escape'); await sleep(200); check('Orgel: Esc beendet nichts', (await org()).on); await p.keyboard.press('KeyX'); await sleep(200); check('Orgel: X steht auf', !(await org()).on);
  check('Keine Seitenfehler', !errs.length, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? `\n${fails} FEHLER` : '\nAlles gut.'); process.exit(fails ? 1 : 0);
