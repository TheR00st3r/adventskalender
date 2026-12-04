// Testet die Blicksteuerung (Knöpfe nur für das, was man aus der Nähe anschaut):  node tests/gaze.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3989, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-gaze-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-24' }) });
  b = await chromium.launch({ args: GL });
  const p = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1200);
  const W = (fn, a) => p.evaluate(fn, a);
  await W(() => window.__advent.world.setMode('walk'));
  const prompt = () => W(() => (document.getElementById('interact').hidden ? '' : document.getElementById('interact').innerText.trim()));
  // an (x, z) stellen und zu (tx, tz) schauen; turn = Blick um so viel wegdrehen
  const at = async (x, z, tx, tz, { pitch = -0.1, turn = 0 } = {}) => { await W(([x, z, y, pt]) => window.__advent.world.setPlayer(x, z, y, pt), [x, z, Math.atan2(-(tx - x), -(tz - z)) + turn, pitch]); await sleep(700); return prompt(); };

  // ---- Türchen
  await W(() => window.__advent.world.focusDoor(1, 0.01)); await sleep(900);
  const stand = await W(() => window.__advent.world.getPlayer()), house = await W(() => window.__advent.world.houseInfo(1));
  const L = Math.hypot(stand.x - house.x, stand.z - house.z), fx = (stand.x - house.x) / L, fz = (stand.z - house.z) / L;   // Richtung vor die Tür
  const door = (o) => at(stand.x, stand.z, house.x, house.z, o);
  let t = await door(); check('Vor der Tür mit Blick darauf: Türchen öffnen', /Türchen 1 öffnen/.test(t), t);
  await p.screenshot({ path: path.join(out, 'GAZE-tuer.png') });
  t = await door({ turn: Math.PI }); check('Rücken zur Tür: kein Knopf', !/Türchen/.test(t), t);
  t = await door({ turn: 1.4 }); check('Zur Seite schauen: kein Knopf', !/Türchen 1 /.test(t), t);
  t = await door({ pitch: 1.2 }); check('In den Himmel schauen: kein Knopf', !/Türchen/.test(t), t);
  await door({ turn: Math.PI }); await p.keyboard.press('KeyE'); await sleep(500);
  check('E ohne Blick öffnet nichts', await p.locator('#modal').isHidden());
  const side = { x: house.x + fx * (L - 1) - fz * 4.2, z: house.z + fz * (L - 1) + fx * 4.2 };
  t = await at(side.x, side.z, house.x, house.z); check('Seitlich vom Haus (nicht vor der Tür): kein Knopf', !/Türchen 1 /.test(t), t);
  await door(); await p.keyboard.press('KeyE');
  check('E vor der Tür mit Blick öffnet das Türchen', await p.locator('#modal').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false));
  await p.click('#modal-close'); await sleep(500);

  // ---- Dinge im Dorf: von der Standfläche aus anschauen bzw. wegschauen
  const V = await W(() => window.__advent.world.villageInfo()), F = await W(() => window.__advent.world.features), M = await W(() => window.__advent.world.mailInfo());
  const both = async (name, re, x, z, tx, tz, o) => {
    const on = await at(x, z, tx, tz, o), off = await at(x, z, tx, tz, { ...o, turn: Math.PI });
    check(name + ': Knopf nur beim Hinschauen', re.test(on) && !re.test(off), JSON.stringify({ on, off }));
  };
  const st = V.stalls[0]; await both('Marktstand', /./, st.front.x, st.front.z, st.x, st.z);
  { const l = Math.hypot(M.x, M.z); await both('Briefkasten', /Brief/, M.x - M.x / l * 2.2, M.z - M.z / l * 2.2, M.x, M.z); }
  await both('Café-Tür', /Café/, V.cafe.door.x, V.cafe.door.z, V.cafe.x, V.cafe.z);
  { const R = await W(() => window.__advent.world.rideInfo()), lx = Math.cos(R.h), lz = -Math.sin(R.h);
    await both('Rentierschlitten', /Rundfahrt/, R.x + lx * 2.4, R.z + lz * 2.4, R.x + Math.sin(R.h) * 0.6, R.z + Math.cos(R.h) * 0.6); }

  // ---- Unser Häuschen (innen)
  { const c = F.cabin, dx = c.door.x - c.x, dz = c.door.z - c.z, l = Math.hypot(dx, dz);
    await both('Häuschen-Tür', /Häuschen/, c.door.x, c.door.z, c.x, c.z); }
  check('Keine Fehler auf der Seite', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('Ablauf ohne Abbruch', false, e.message); }
finally { await b?.close(); srv.kill(); }
console.log(fails ? `${fails} FEHLER` : 'Alles gut'); process.exit(fails ? 1 : 0);
