// Testet die Kirche mit echter Tür und echten Fenstern (nahtlos, ohne Abblenden):  node tests/church.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3991, BASE = `http://localhost:${PORT}`, TOKEN = 'geheim-test-123', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-church-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-04' }) });
  b = await chromium.launch({ args: GL });
  const errs = [];
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const W = (fn, a) => p.evaluate(fn, a);
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500);
  const f = await W(() => window.__advent.world.features.church), info = () => W(() => window.__advent.world.churchInfo());
  const c = Math.cos(f.rot), s = Math.sin(f.rot), K = 1.15, wx = (lx, lz) => ({ x: f.x + (lx * c + lz * s) * K, z: f.z + (-lx * s + lz * c) * K });
  const loc = (q) => { const dx = q.x - f.x, dz = q.z - f.z; return { x: (dx * c - dz * s) / K, z: (dx * s + dz * c) / K }; };
  const put = async (lx, lz, tx, tz, pitch = -0.05) => { const a = wx(lx, lz), t = wx(tx, tz); await W(([x, z, yaw, pitch]) => { const w = window.__advent.world; w.setMode('walk'); w.setPlayer(x, z, yaw, pitch); }, [a.x, a.z, Math.atan2(-(t.x - a.x), -(t.z - a.z)), pitch]); await sleep(500); };
  const here = async () => loc(await W(() => window.__advent.world.getPlayer()));
  const hold = async (secs, key = 'KeyW') => { const track = []; await p.keyboard.down(key); for (let t = 0; t < secs; t += 0.25) { await sleep(250); track.push(await here()); } await p.keyboard.up(key); return track; };
  const shot = async (name) => { await p.screenshot({ path: path.join(out, 'church-' + name + '.png') }); };
  await W(() => { for (const s of ['#hud', '#minimap', '#bubbles', '#toast']) { const e = document.querySelector(s); if (e) e.style.display = 'none'; } });

  const i0 = await info();
  check('Kirche steht, Tür zu', !!f && i0.door.open === false && i0.door.k === 0);

  // Die drei Entfernungen liegen auch bei niedriger Qualität außerhalb der Umschaltbereiche.
  const geometry = [];
  for (const z of [65, 32, 10]) {
    await put(0, z, 0, 0);
    geometry.push((await info()).geometry);
  }
  const [far, mid, near] = geometry;
  check('Kirche wechselt mit der Kamera die Detailstufe', geometry.map(g => g.level).join() === 'far,mid,near', JSON.stringify(geometry));
  check('Fernmodell spart mindestens 90 % der Dreiecke', far.triangles < near.triangles * .1 && far.triangles < mid.triangles && mid.triangles < near.triangles);

  // ---- Tür zu: man kommt nicht hinein
  await put(0, 7.5, 0, 4.3); await shot('aussen-zu');
  let tr = await hold(3);
  check('Tür zu sperrt den Weg', tr.at(-1).z > 4.45, 'z ' + tr.at(-1).z.toFixed(2));
  check('Knopf an der Tür', (await p.locator('#interact').textContent()).includes('Tür öffnen'), await p.locator('#interact').textContent());

  // ---- Tür auf, zu Fuß hinein bis ins Schiff, ohne Abblenden und ohne Sprung
  await p.keyboard.press('KeyE'); await sleep(1800);
  const i1 = await info(); check('Tür steht offen', i1.door.open && i1.door.k === 1 && i1.door.label.includes('schließen'), JSON.stringify(i1.door));
  await shot('aussen-offen');
  await put(0, 7.5, 0, 0);
  const fadeShown = []; let all = [];
  await p.keyboard.down('KeyW'); for (let t = 0; t < 9; t += 0.25) { await sleep(250); all.push(await here()); fadeShown.push(await W(() => { const e = document.getElementById('bk-fade'); return !!e && !e.hidden && +e.style.opacity > 0; })); } await p.keyboard.up('KeyW');
  const end = all.at(-1);
  check('Durch die offene Tür bis ins Schiff gelaufen', end.z < 1.2 && Math.abs(end.x) < 1.0, `x ${end.x.toFixed(2)} z ${end.z.toFixed(2)}`);
  check('Unterwegs kein Abblenden', !fadeShown.some(Boolean));
  const step = Math.max(...all.slice(1).map((q, k) => Math.hypot(q.x - all[k].x, q.z - all[k].z)));
  check('Unterwegs kein Sprung (größter Schritt je 0,25 s)', step < 1.6, step.toFixed(2));
  check('Kirchenbänke blockieren', await (async () => { await put(-0.3, -0.5, -2.5, -0.5); const t2 = await hold(2); return t2.at(-1).x > -0.62 - 0.05; })());
  await put(0, 0.9, 0, -2.0, -0.02); await shot('schiff');
  await put(0, 2.9, 0, 6, -0.02); await shot('halle-zur-tuer');
  await put(0, 0.9, 0, -2.0, 0.5); await shot('gewoelbe');
  await put(0, -2.4, 0, -4.5, -0.15); await shot('altar');
  { const o = wx(8.5, 3.0), t = wx(0, 0); await W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw, 0.12), [o.x, o.z, Math.atan2(-(t.x - o.x), -(t.z - o.z))]); await sleep(600); await shot('seite'); }
  { const o = wx(5, 11), t = wx(0, 2); await W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw, 0.2), [o.x, o.z, Math.atan2(-(t.x - o.x), -(t.z - o.z))]); await sleep(600); await shot('schraeg'); }
  for (const [n, ox, oz, tx, tz, pitch] of [['v-front', 3, 8, 0, 3, 0.25], ['v-apsis', -4, -9, 0, -4, 0.3], ['v-seitennah', 7, -1, 2.3, -1, 0.05], ['v-turm', 0, 14, 0, 4.3, 0.75], ['v-spitze', 5, 9, 0, 3, 0.95], ['v-spitze2', 8, 3, 0, 3, 0.75]]) { const o = wx(ox, oz), t = wx(tx, tz); await W(([x, z, yaw, pi]) => window.__advent.world.setPlayer(x, z, yaw, pi), [o.x, o.z, Math.atan2(-(t.x - o.x), -(t.z - o.z)), pitch]); await sleep(600); await shot(n); }
  await put(0, 2.9, 0, 1.0, -0.2); await shot('v-schwelle');
  await put(0, 2.9, 0, 1.0, -0.02); await shot('halle-zum-schiff');
  // ---- Durch ein Fenster hinaus und hinein
  await put(1.2, -0.6, 3.0, -0.6, 0.02); await shot('fenster-von-innen');
  { const o = wx(5.0, -0.6); const t = wx(2.2, -0.6); await W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw, -0.02), [o.x, o.z, Math.atan2(-(t.x - o.x), -(t.z - o.z))]); await sleep(600); await shot('fenster-von-aussen'); }

  // ---- Tür von innen wieder schließen
  await put(0, 3.0, 0, 4.3); check('Knopf zum Schließen von innen', (await p.locator('#interact').textContent()).includes('Tür schließen'), await p.locator('#interact').textContent());
  await p.keyboard.press('KeyE'); await sleep(1800);
  check('Tür ist wieder zu', !(await info()).door.open);
  tr = await hold(2); check('Zu: man kommt nicht hinaus', tr.at(-1).z < 4.2, 'z ' + tr.at(-1).z.toFixed(2));
  check('Keine Skriptfehler', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { console.log('FAIL Abbruch ' + e.message); fails++; }
await b?.close(); srv.kill();
console.log(fails ? fails + ' Fehler' : 'Alles in Ordnung'); process.exit(fails ? 1 : 0);
