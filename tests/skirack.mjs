// Ski-Ständer an der Gipfelhütte: beim Anschnallen von der Hütte weg schauen, bei wenig Tempo in den Ständer stellen, später wieder nehmen
//   node tests/skirack.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3972, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-rack-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1200);
await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });
await p.keyboard.press('Escape'); await sleep(500);
const info = () => p.evaluate(() => window.__advent.world.skiInfo());
const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
const waitBtn = async (re) => { for (let i = 0; i < 60; i++) { if (re.test(await btn())) return true; await sleep(150); } return false; };
const H = await p.evaluate(() => { const pl = window.__advent.world.skiPlan(); return { s: pl.HUT.s, w: pl.HUT.w, XC: pl.XC }; });
const W = (lx, lz) => p.evaluate(([H, lx, lz]) => window.__advent.world.skiPlan().W(H.s - lz, H.w + lx), [H, lx, lz]);
for (const side of [-1, 1]) {
  const nm = side < 0 ? 'links' : 'rechts';
  // Ski aus dem Schnee nehmen: Blick von der Hütte weg und talwärts
  const stick = await W(side < 0 ? -8.0 : 8.2, side < 0 ? 3.2 : 4.6);
  await p.evaluate(([q, side]) => window.__advent.world.setPlayer(q.x - side * 0.9, q.z, 0, -0.2), [stick, side]); await sleep(300);
  await p.evaluate(() => window.__advent.world.lookAtThing('Ski ausleihen', -0.3)); 
  check(`${nm}: Knopf „Ski ausleihen“`, await waitBtn(/Ski ausleihen/), await btn());
  await p.keyboard.press('KeyE'); await sleep(500);
  let i = await info(); const fx = -Math.sin(i.hd), fz = -Math.cos(i.hd);
  check(`${nm}: angeschnallt, Blick weg von der Hütte und talwärts`, i.state === 'gear' && fx * side > 0.2 && fz > 0.5, JSON.stringify({ fx: +fx.toFixed(2), fz: +fz.toFixed(2) }));
  await p.screenshot({ path: path.join(shots, `rack-${nm}-blick.png`), timeout: 120000 });
  // am Ständer ablegen
  const rack = await W(side * 8.4, 0.6);
  await p.evaluate(([q, side, H]) => { const w = window.__advent.world; w.skiAt(H.s - 0.6, H.w + side * 9.8, Math.PI, 0); }, [rack, side, H]);
  check(`${nm}: Knopf „in den Ständer stellen“`, await waitBtn(/in den Ständer/), await btn());
  await p.keyboard.press('KeyE'); await sleep(500);
  i = await info(); check(`${nm}: Ski abgelegt, wieder zu Fuß`, i.state === 'off' && !i.gear);
  await p.evaluate(() => window.__advent.world.lookAtThing('vom Ständer nehmen', -0.35)); await sleep(300);
  await p.screenshot({ path: path.join(shots, `rack-${nm}-staender.png`), timeout: 120000 });
  check(`${nm}: Knopf „vom Ständer nehmen“`, await waitBtn(/vom Ständer nehmen/), await btn());
  await p.keyboard.press('KeyE'); await sleep(500);
  i = await info(); check(`${nm}: wieder angeschnallt`, i.state === 'gear' && i.gear === 'ski');
  await p.evaluate(() => window.__advent.world.skiStop());
}
check('keine Fehler', !errs.length, errs.join(' | '));
await b.close(); srv.kill(); process.exit(fails ? 1 : 0);
