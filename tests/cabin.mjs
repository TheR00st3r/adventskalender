// Testet das Blockhaus (Standort, Weg, hinein und hinaus, alles im Innenraum, Handyformat):  node tests/cabin.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3989, BASE = `http://localhost:${PORT}`, TOKEN = 'geheim-test-123', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-cabin-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-04' }) });
  b = await chromium.launch({ args: GL });
  const errs = [];
  const open = async (opts) => {
    const p = await (await b.newContext(opts)).newPage(); p.on('pageerror', (e) => errs.push(e.message));
    const W = (fn, a) => p.evaluate(fn, a);
    const boot = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500); };
    await boot();
    return { p, W, boot, info: () => W(() => window.__advent.world.cabinInfo()) };
  };
  const { p, W, boot, info } = await open({ viewport: { width: 1100, height: 760 } });

  // ---- Standort und Weg
  const i = await info(), s = i.site, pl = await W(() => window.__advent.world.cabinPlace());
  check('Blockhaus steht', !!pl && i.models.house);
  check('Außerhalb des Dorfes (45–62 m vom Baum)', s.r >= 45 && s.r <= 62, s.r.toFixed(1));
  check('Freier, ebener Bauplatz', s.clear > 0.5 && s.bumps < 0.8, `frei ${s.clear.toFixed(1)} · uneben ${s.bumps.toFixed(2)}`);
  const near = await W(([x, z]) => Math.min(...[...Array(24)].map((_, n) => { const h = window.__advent.world.houseInfo(n + 1); return Math.hypot(h.x - x, h.z - z); })), [s.x, s.z]);
  check('Abstand zu den Türchen-Häusern', near > 10, near.toFixed(1));
  const boards = await W(() => window.__advent.world.villageInfo().ways.boards);
  check('Dorfwegweiser zeigt zum Häuschen', boards.includes('Unser Häuschen'), boards.join(', '));
  const walkTo = async (tx, tz, secs) => { for (let n = 0; n < secs * 3; n++) { const q = await W(() => window.__advent.world.getPlayer()); if (Math.hypot(tx - q.x, tz - q.z) < 0.7) return 0; await W(([tx, tz]) => { const w = window.__advent.world, q = w.getPlayer(); w.setPlayer(q.x, q.z, Math.atan2(-(tx - q.x), -(tz - q.z))); }, [tx, tz]); await p.keyboard.down('KeyW'); await sleep(330); await p.keyboard.up('KeyW'); } const q = await W(() => window.__advent.world.getPlayer()); return Math.hypot(tx - q.x, tz - q.z); };
  const ways = await W(() => window.__advent.world.waysInfo()), home = ways.find((w) => w.style === 'cabin'), rail = ways.find((w) => w.style === 'station'), trunk = ways.find((w) => w.style === 'stamm');
  check('Geschwungene Wege zum Häuschen und zum Bahnhof', [home, rail].every((w) => { if (!w) return false; const a = w.pts[0], b = w.pts[w.pts.length - 1], dx = b.x - a.x, dz = b.z - a.z; return Math.max(...w.pts.map((q) => Math.abs((q.x - a.x) * dz - (q.z - a.z) * dx) / Math.hypot(dx, dz))) > 0.8; }), ways.map((w) => w.style + ' ' + w.len.toFixed(1) + ' m').join(', '));
  const follow = async (w) => { await W(([x, z]) => { const wd = window.__advent.world; wd.setMode('walk'); wd.setPlayer(x, z, 0); }, [w.pts[0].x, w.pts[0].z]); await sleep(400); let worst = 0; for (let n = 2; n < w.pts.length; n += 2) worst = Math.max(worst, await walkTo(w.pts[n].x, w.pts[n].z, 5)); return worst; };
  const r0 = await follow(trunk); check('Stammweg bis zur Gabelung frei begehbar', r0 < 0.8, r0.toFixed(2));
  const r1 = await follow(rail); check('Bahnhofsweg frei begehbar', r1 < 0.8, r1.toFixed(2));
  const rest = Math.max(await follow(home), await walkTo(pl.door.x, pl.door.z, 8));
  check('Zu Fuß vom Ringweg bis zur Tür', rest < 0.8, rest.toFixed(2));
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [pl.x, pl.z]); await sleep(500);
  const pushed = await W(([x, z]) => { const q = window.__advent.world.getPlayer(); return Math.hypot(q.x - x, q.z - z); }, [pl.x, pl.z]);
  check('Durch die Wände geht niemand', pushed > 2.4, pushed.toFixed(1));
  await W(([d, c]) => window.__advent.world.setPlayer(d.x + (d.x - c.x) * 1.6, d.z + (d.z - c.z) * 1.6, Math.atan2(-(c.x - d.x), -(c.z - d.z)), 0.08), [pl.door, pl]); await sleep(1200);
  await p.screenshot({ path: path.join(out, 'cabin-aussen.png') });

  // ---- hinein
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [pl.door.x, pl.door.z]); await sleep(900);
  check('Knopf an der Tür', (await p.locator('#interact').textContent()).includes('Häuschen'));
  await p.keyboard.press('KeyE'); await p.waitForFunction(() => window.__advent.world.cabinInfo().inside && !window.__advent.world.cabinInfo().fading, null, { timeout: 60000 }); await sleep(800);
  check('Drinnen, Innenraum-Modell geladen', (await info()).models.room);
  await p.screenshot({ path: path.join(out, 'cabin-stube.png') });
  const at = async (x, z, tx, tz, pitch = -0.2) => { await W(([x, z, yaw, pitch]) => window.__advent.world.cabinAt(x, z, yaw, pitch), [x, z, Math.atan2(-(tx - x), -(tz - z)), pitch]); await sleep(600); return (await info()).prompt || ''; };
  const spot = async (name, args, word) => { const l = await at(...args); check('Knopf: ' + name, l.includes(word), l); };

  await spot('Küche', [1.7, 1.5, 3.4, 1.3], 'Kakao');
  await p.keyboard.press('KeyE'); await sleep(4200);
  let c = await info(); check('Kakao gekocht, Becher stehen da', c.sips === 5 && c.mugs === true, 'Schlücke ' + c.sips);
  await spot('Katze', [1.65, -1.55, 1.65, -2.45, -0.6], 'Katze');
  await p.keyboard.press('KeyE'); await sleep(400); check('Katze wacht auf', (await info()).cat > 0);
  await spot('Christbaum', [-1.5, -0.7, -2.72, -2.2], 'Baumlichter');
  const l0 = (await info()).lights; await p.keyboard.press('KeyE'); await sleep(400); check('Baumlichter schalten um', (await info()).lights !== l0);
  await spot('Kamin', [0.85, -1.55, 0, -2.8, -0.35], 'Holz');
  await p.keyboard.press('KeyE'); await sleep(700); check('Feuer lodert auf', (await info()).boost > 5);
  await p.screenshot({ path: path.join(out, 'cabin-kamin.png') });
  await spot('Fenster', [-2.1, -0.4, -3.5, -0.3], 'Fenster');
  await spot('Grammophon', [-2.2, 1.7, -3.1, 1.15], 'Schallplatte');
  await p.keyboard.press('KeyE'); await sleep(800); check('Platte spielt', (await info()).music);
  await p.keyboard.press('KeyE'); await sleep(400); check('Platte hält an', !(await info()).music);
  await spot('Regal', [-2.55, 2.25, -3.4, 2.25], 'Regal');
  await at(0, -0.4, 0, 0.4); let q = (await info()).pos; check('Das Sofa ist kein Durchgang', q.z < -0.2 || q.z > 1.1 || Math.abs(q.x) > 1.4, `${q.x.toFixed(2)} ${q.z.toFixed(2)}`);
  await spot('Sofa', [1.8, 0.4, 0, 0.4, -0.3], 'Sofa');
  await p.keyboard.press('KeyE'); await sleep(1400); c = await info(); check('Sitzt auf dem Sofa', c.seated && (c.prompt || '').includes('Schluck'), c.prompt || '');
  await p.screenshot({ path: path.join(out, 'cabin-sofa.png') });
  await p.keyboard.press('KeyE'); await sleep(500); check('Ein Schluck weniger', (await info()).sips === 4);
  await p.keyboard.press('Escape'); await sleep(500); check('Esc steht auf', !(await info()).seated);
  const album = await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')));
  check('Sammelheft merkt sich Häuschen, Katze und Sofa', ['home', 'cat', 'sofa'].every((k) => album.includes(k)), album.join(', '));
  await spot('Tür', [0.2, 2.4, 0, 3], 'draußen');
  await p.keyboard.press('KeyE'); await p.waitForFunction(() => !window.__advent.world.cabinInfo().on, null, { timeout: 20000 }); await sleep(600);
  check('Wieder draußen, Blick vom Haus weg: kein Knopf', await p.locator('#interact').isHidden());
  await W(() => window.__advent.world.lookAtThing('Häuschen', -0.05)); await sleep(500);
  check('Wieder draußen vor der Tür (umgedreht)', (await p.locator('#interact').textContent()).includes('Häuschen'));

  // ---- Zustand bleibt; „Türchen ansteuern“ holt sauber heraus
  const lights = (await info()).lights;
  await boot(); c = await info(); check('Kakao und Baumlichter bleiben gespeichert', c.sips === 4 && c.lights === lights, `Schlücke ${c.sips}`);
  await W(() => window.__advent.world.cabinEnter()); await p.waitForFunction(() => window.__advent.world.cabinInfo().inside, null, { timeout: 60000 }); await sleep(900);
  await W(() => window.__advent.world.focusDoor(1, 0.4)); await sleep(1200);
  check('Zum Türchen springen verlässt das Häuschen', !(await info()).on && await W(() => !document.body.classList.contains('cabin')));

  // ---- Handy hochkant
  const m = await open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  await m.W(() => window.__advent.world.cabinEnter()); await m.p.waitForFunction(() => window.__advent.world.cabinInfo().inside && !window.__advent.world.cabinInfo().fading, null, { timeout: 60000 });
  await m.W(() => window.__advent.world.cabinAt(1.8, 0.4, Math.PI / 2, -0.3)); await sleep(900);
  const box = await m.p.locator('#interact').boundingBox();
  check('Handy: Knopf passt ins Bild', !!box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 760);
  await m.p.locator('#interact').tap(); await sleep(1500); check('Handy: Antippen setzt aufs Sofa', (await m.info()).seated);
  await m.p.screenshot({ path: path.join(out, 'cabin-handy.png') });

  check('Keine Skriptfehler', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { console.log('FAIL Abbruch ' + e.message); fails++; }
await b?.close(); srv.kill();
console.log(fails ? fails + ' Fehler' : 'Alles in Ordnung'); process.exit(fails ? 1 : 0);
