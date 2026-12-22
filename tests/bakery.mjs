// Backstube: Lage im Dorf (frei, Schneemobil unverändert), Betreten/Verlassen, Kollision drinnen, ganzer Backablauf (goldbraun und verkohlt), Speichern und Neuladen,
// gemerkte Position bleibt draußen, Plätzchen verschenken, Ansicht wechseln / Türchen / Hilfe von drinnen, Handy hoch und quer
//   node tests/bakery.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3985, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-bk-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });   // Backstube ab dem 8.12. (Freischaltung)
await fetch(BASE + '/api/door/12/open', { method: 'POST' });   // sonst startet man nach dem Neuladen am heutigen Türchen
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; };

const b = await chromium.launch({ args: GL });
const open = async (opts, ctx0) => {
  const ctx = ctx0 || await b.newContext(opts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200); await p.evaluate(() => document.getElementById('admin')?.remove()); };
  await load();
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.bakeryInfo()), sim = () => W(() => window.__advent.world.simTime());
  const wait = async (s) => { const t = await sim(); while ((await sim()) - t < s) await sleep(60); };   // Spielzeit
  const act = (k, v) => W(([k, v]) => window.__advent.world.bakeryAct(k, v), [k, v]), at = (x, z, yaw = 0) => W(([x, z, y]) => window.__advent.world.bakeryAt(x, z, y), [x, z, yaw]);
  const idle = () => poll(async () => !(await info()).busy, 30000), shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const label = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const B = await W(() => window.__advent.world.features.bakery);
  const inside = () => poll(async () => { const i = await info(); return i.inside && !i.fading; }, 120000), outside = () => poll(async () => { const i = await info(); return !i.on; }, 60000);
  const toDoor = () => W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [B.door.x, B.door.z, B.outYaw + Math.PI]);
  return { ctx, p, errs, W, info, wait, act, at, idle, shot, label, B, inside, outside, toDoor, load };
};
try {
  const g = await open({ viewport: { width: 1100, height: 760 } }), { p, W, info, wait, act, at, idle, shot, label, B, inside, outside, toDoor } = g;
  // ---- Lage im Dorf ----
  const deg = (Math.atan2(B.z, B.x) * 180 / Math.PI + 360) % 360, rad = Math.hypot(B.x, B.z);
  check('Backstube am Dorfrand um 325°', deg > 305 && deg < 340 && rad > 36 && rad < 43, deg.toFixed(0) + '°, r ' + rad.toFixed(1));
  const near = await W(([x, z]) => { const w = window.__advent.world, h = [...Array(24)].map((_, i) => w.houseInfo(i + 1)); return { trees: w.treeSpots().filter((t) => Math.hypot(t.x - x, t.z - z) < 4.4 + t.r), rocks: w.rockSpots().filter((t) => Math.hypot(t.x - x, t.z - z) < 4 + t.r), house: Math.min(...h.map((q) => Math.hypot(q.x - x, q.z - z))), sm: w.smInfo(), sf: w.features.snowfight, car: w.carolerPos() }; }, [B.x, B.z]);
  check('Haus frei von Bäumen und Felsen', !near.trees.length && !near.rocks.length, near.trees.length + ' Bäume, ' + near.rocks.length + ' Felsen');
  const onPath = await W(([dx, dz]) => { const w = window.__advent.world, L = Math.hypot(dx, dz), out = new Set(); for (let t = 28 / L; t <= 1; t += 0.05) { const px = dx * t, pz = dz * t; for (const q of [...w.treeSpots(), ...w.rockSpots()]) if (Math.hypot(q.x - px, q.z - pz) < q.r + 0.6) out.add(q); } return out.size; }, [B.door.x, B.door.z]);
  check('Weg zur Tür frei', onPath === 0, onPath + ' Hindernisse');
  check('Abstand zu den Häusern', near.house > 8.5, near.house.toFixed(1) + ' m');
  check('Schneemobil parkt an der Startlinie bei (-42.5, 37.2)', Math.abs(near.sm.x + 42.54) < 0.06 && Math.abs(near.sm.z - 37.23) < 0.06, near.sm.x.toFixed(2) + ' / ' + near.sm.z.toFixed(2));
  check('Abstand zur Schneeballschlacht und zum geplanten Bahnhof', Math.hypot(near.sf.x - B.x, near.sf.z - B.z) > 20 && Math.hypot(B.x - 0, B.z + 42) > 15);
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.02), [B.door.x - Math.sin(B.outYaw + Math.PI) * -7, B.door.z - Math.cos(B.outYaw + Math.PI) * -7, B.outYaw + Math.PI]); await wait(0.6); await shot('BK1-backstube-aussen');
  await W(() => { const w = window.__advent.world; w.setMode('orbit'); }); await W(([x, z]) => window.__advent.world.lookAtPoint(x, z, 13, 7), [B.x, B.z]); await wait(0.4); await shot('BK1b-backstube-uebersicht'); await W(() => window.__advent.world.setMode('walk'));
  // gegen die Hauswand laufen: man bleibt draußen
  await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [B.door.x + Math.sin(B.outYaw) * 0.2, B.door.z + Math.cos(B.outYaw) * 0.2, B.outYaw + Math.PI]);
  await p.keyboard.down('KeyW'); await wait(1.5); await p.keyboard.up('KeyW');
  { const q = await W(() => window.__advent.world.getPlayer()), lx = (q.x - B.x) * Math.cos(B.rot) - (q.z - B.z) * Math.sin(B.rot), lz = (q.x - B.x) * Math.sin(B.rot) + (q.z - B.z) * Math.cos(B.rot);
    check('Hauswand hält auf', lz > 2.0, 'lokal ' + lx.toFixed(2) + ' / ' + lz.toFixed(2)); }

  // ---- Betreten ----
  await toDoor();
  check('Knopf „Backstube betreten“ an der Tür', await poll(async () => /Backstube betreten/.test(await label()), 15000));
  await p.keyboard.press('KeyE'); check('E führt hinein (mit Überblendung)', await inside(), JSON.stringify(await info()));
  check('Drinnen: Schritt-Anzeige, keine Karte', await p.locator('#bk-hud').isVisible() && !(await p.locator('#compass').isVisible()));
  await wait(0.5); await shot('BK2-backstube-innen');
  await sleep(2300);
  { const pos = await W(() => JSON.parse(localStorage.getItem('pos'))); check('Gemerkte Position bleibt die Haustür', pos && Math.hypot(pos.x - B.door.x, pos.z - B.door.z) < 0.5, JSON.stringify(pos)); }
  // Kollision drinnen: gegen Tisch, Wand, Ofen
  await at(0, 1.6, 0); await p.keyboard.down('KeyW'); await wait(2.5); await p.keyboard.up('KeyW');
  let q = (await info()).pos; check('Arbeitstisch hält auf', q.z > 0.6 && q.z < 0.7, q.z.toFixed(2));
  await at(1.5, 1.5, -Math.PI / 2); await p.keyboard.down('KeyW'); await wait(2.5); await p.keyboard.up('KeyW');
  q = (await info()).pos; check('Wand hält auf', q.x < 3.21 && q.x > 3.1, q.x.toFixed(2));
  await at(-0.9, -1.0, 0); await p.keyboard.down('KeyW'); await wait(2); await p.keyboard.up('KeyW');
  q = (await info()).pos; check('Ofen hält auf', q.z > -1.72 && q.z < -1.6, q.z.toFixed(2));
  await W(() => { window.__advent.world.throwBall(); window.__advent.world.jump(); window.__advent.world.angel(); }); await wait(0.2);
  { const d = await W(() => window.__advent.world.debug()); check('Drinnen kein Schneeball, Hüpfen, Schneeengel', d.balls === 0 && d.jy === 0 && d.lay === 0); }

  // ---- 1. Ausrollen ----
  await at(0, 0.8, 0); check('Knopf am Arbeitstisch', await poll(async () => /Teig ausrollen/.test(await label()), 10000));
  await p.keyboard.press('KeyE'); await wait(0.7); check('Station Arbeitstisch', (await info()).station === 'table');
  await p.keyboard.down('KeyE'); await wait(1.6); await shot('BK3-ausrollen');
  const r1 = (await info()).roll; check('E halten rollt aus', r1 > 0.2 && r1 < 1, r1.toFixed(2));
  await poll(async () => (await info()).stage === 'cut', 60000); await p.keyboard.up('KeyE');
  check('Fertig ausgerollt -> Ausstechen', (await info()).stage === 'cut');
  // ---- 2. Ausstechen: Formen wählen, E und Klick auf den Teig ----
  await idle(); await wait(0.3);
  await p.click('#bk-choices button[data-k="shape:heart"]'); await p.keyboard.press('KeyE'); await idle(); await p.keyboard.press('KeyE'); await idle();
  await p.click('#bk-choices button[data-k="shape:tree"]'); await p.keyboard.press('KeyE'); await idle();
  await p.click('#bk-choices button[data-k="shape:moon"]'); { const s = await W(() => window.__advent.world.bakeryScreen('slot', 5)); await p.mouse.click(s.x, s.y); } await idle();
  check('Antippen des Teigs sticht dort aus', (await info()).cuts.some((c) => c.i === 5 && c.s === 'moon'), JSON.stringify((await info()).cuts));
  await p.click('#bk-choices button[data-k="shape:ginger"]'); await p.keyboard.press('KeyE'); await idle(); await p.click('#bk-choices button[data-k="shape:star"]'); await p.keyboard.press('KeyE'); await idle();
  { const i = await info(); check('Sechs Plätzchen in vier Formen', i.cuts.length === 6 && new Set(i.cuts.map((c) => c.s)).size >= 4, JSON.stringify(i.cuts)); }
  await wait(0.3); await shot('BK4-ausgestochen');
  check('Knopf „Aufs Blech“', /Aufs Blech/.test(await label())); await p.keyboard.press('KeyE');
  check('Aufs Blech, Station verlassen', await poll(async () => { const i = await info(); return i.stage === 'tray' && !i.station && !i.busy; }, 30000));
  // ---- 3. Ofen: goldbraun ----
  await at(-0.9, -1.3, 0); check('Knopf am Ofen', await poll(async () => /in den Ofen/.test(await label()), 10000));
  await p.keyboard.press('KeyE'); check('Blech im Ofen, Tür zu', await poll(async () => { const i = await info(); return i.stage === 'bake' && Math.abs(i.ovenDoor) < 0.01; }, 30000));
  await wait(0.4); await shot('BK5-ofen'); const c0 = (await info()).color;
  await W(() => window.__advent.world.bakerySpeed(4)); await poll(async () => (await info()).p >= 0.95, 120000); await W(() => window.__advent.world.bakerySpeed(1));
  { const i = await info(); check('Farbe ändert sich beim Backen', i.color !== c0, c0 + ' -> ' + i.color); check('Hinweis „goldbraun“', /goldbraun/i.test(await p.locator('#bk-status').innerText()), await p.locator('#bk-status').innerText()); }
  await shot('BK6-ofen-goldbraun');
  check('Knopf „herausnehmen“', /herausnehmen/.test(await label())); await p.keyboard.press('KeyE');
  check('Goldbraun herausgenommen', await poll(async () => { const i = await info(); return i.stage === 'deco' && i.grade === 'golden'; }, 20000));
  await poll(async () => { const i = await info(); return !i.busy && !i.station; }, 30000);
  // ---- 4. Verzieren ----
  await at(1.9, 0.2, -Math.PI / 2); check('Knopf am Verziertisch', await poll(async () => /verzieren/.test(await label()), 10000));
  await p.keyboard.press('KeyE'); await wait(0.7); check('Station Verziertisch', (await info()).station === 'deco');
  await p.click('#bk-choices button[data-k="icing:1"]'); await p.click('#bk-choices button[data-k="top:0"]'); await p.keyboard.press('KeyE'); await idle();
  await p.click('#bk-choices button[data-k="icing:0"]'); await p.click('#bk-choices button[data-k="top:1"]'); await p.click('#bk-choices button[data-k="apply:1"]'); await idle();
  { const s = await W(() => window.__advent.world.bakeryScreen('cookie', 4)); await p.mouse.click(s.x, s.y); } await wait(0.2);
  check('Antippen wählt ein Plätzchen', (await info()).sel === 4, String((await info()).sel));
  await p.click('#bk-choices button[data-k="icing:2"]'); await p.click('#bk-choices button[data-k="top:2"]'); await p.keyboard.press('KeyE'); await idle();
  await p.click('#bk-choices button[data-k="icing:-1"]'); await p.click('#bk-choices button[data-k="top:-1"]');
  for (let k = 0; k < 6 && !(await info()).deco.every((d) => d.done); k++) { await p.keyboard.press('KeyE'); await idle(); }
  { const i = await info(); check('Alle verziert (Guss rot/weiß/grün, Streusel/Perlen/Nüsse)', i.deco.every((d) => d.done) && i.deco[0].c === 1 && i.deco[0].t === 0 && i.deco[1].c === 0 && i.deco[1].t === 1 && i.deco[4].c === 2 && i.deco[4].t === 2, JSON.stringify(i.deco)); }
  await wait(0.3); await shot('BK7-verziert');
  // ---- 5. Einpacken ----
  check('Knopf „Einpacken“', /Einpacken/.test(await label())); await p.keyboard.press('KeyE');
  check('Eingepackt: 6 im Beutel, neue Runde', await poll(async () => { const i = await info(); return i.bag.length === 6 && i.stage === 'roll' && !i.busy; }, 30000));
  { const i = await info(); check('Beutel: goldbraun, verziert', i.bag.every((c) => c.g === 'golden') && i.bag.filter((c) => c.d).length === 3, JSON.stringify(i.bag)); }
  await wait(0.6); await shot('BK8-eingepackt');

  // ---- zweite Runde, halb fertig: Speichern und Neuladen ----
  await act('station', 'table'); await wait(0.7); await act('roll', 99); await poll(async () => (await info()).stage === 'cut', 60000); await idle();
  await act('cut'); await idle(); await act('shape', 'tree'); await act('cut'); await idle();
  await W(() => window.__advent.world.bakeryExit()); check('Tür: wieder draußen', await g.outside());
  { const q2 = await W(() => window.__advent.world.getPlayer()); check('Draußen vor der Tür', Math.hypot(q2.x - B.door.x, q2.z - B.door.z) < 0.3); }
  await sleep(2300);
  await g.load();
  { const i = await info(), pos = await W(() => window.__advent.world.getPlayer()); check('Neuladen: Stand gemerkt (2 ausgestochen, 6 im Beutel)', i.stage === 'cut' && i.cuts.length === 2 && i.bag.length === 6 && !i.inside, JSON.stringify({ stage: i.stage, cuts: i.cuts.length, bag: i.bag.length }));
    check('Neuladen: man steht draußen vor der Tür', Math.hypot(pos.x - B.door.x, pos.z - B.door.z) < 1.5, JSON.stringify(pos)); }
  check('Beutel-Zähler draußen', await p.locator('#bk-bag').isVisible() && /6/.test(await p.locator('#bk-bag').innerText()));
  // verkohlt
  await W(() => window.__advent.world.bakeryEnter()); await inside(); await act('station', 'table'); await wait(0.7); await act('tray'); await poll(async () => (await info()).stage === 'tray' && !(await info()).busy, 30000);
  await at(-0.9, -1.3, 0); await act('ovenIn'); await poll(async () => (await info()).stage === 'bake', 30000);
  await W(() => window.__advent.world.bakerySpeed(6)); await poll(async () => (await info()).p >= 1.45, 120000); await W(() => window.__advent.world.bakerySpeed(1)); await wait(0.6);
  check('Hinweis „angebrannt“', /angebrannt|Verkohlt/i.test(await p.locator('#bk-status').innerText())); await shot('BK9-ofen-verkohlt');
  await act('ovenOut'); check('Verkohlt herausgenommen', await poll(async () => { const i = await info(); return i.stage === 'deco' && i.grade === 'burnt' && !i.busy; }, 30000));
  await at(1.9, 0.2, -Math.PI / 2); await act('station', 'deco'); await wait(0.7); await act('pack'); await poll(async () => (await info()).bag.length === 8 && !(await info()).busy, 30000);
  check('Verkohlte im Beutel', (await info()).bag.filter((c) => c.g === 'burnt').length === 2);

  // ---- Ansicht wechseln, Türchen, Hilfe von drinnen ----
  await W(() => window.__advent.world.setMode('orbit')); check('Übersicht: Backstube verlassen', !(await info()).on && await W(() => window.__advent.world.getMode()) === 'orbit');
  check('Übersicht: Oberfläche wieder normal', !(await W(() => document.body.classList.contains('bakery'))) && !(await p.locator('#bk-hud').isVisible()));
  await W(() => window.__advent.world.setMode('walk')); await toDoor(); await W(() => window.__advent.world.bakeryEnter()); await inside();
  await p.locator('#btn-help').dispatchEvent('click'); await sleep(400); check('Hilfe geht drinnen auf', await p.locator('#modal').isVisible() && (await info()).inside && /Backstube/.test(await p.locator('#modal-body').innerText()));
  await p.click('#modal-close'); await sleep(300);
  await p.locator('#btn-menu').click(); await sleep(400); check('Menü geht drinnen auf', await p.locator('#modal').isVisible());
  await p.click('#modal-close'); await W(() => window.__advent.world.focusDoor(3, 1.2));   // früher: Türchen 3 in der Übersicht antippen
  await wait(2); { const pos = await W(() => window.__advent.world.getPlayer()), h = await W(() => window.__advent.world.houseInfo(3)); check('Steht beim Haus 3', Math.hypot(pos.x - h.x, pos.z - h.z) < 6, JSON.stringify(pos)); }
  await toDoor(); await W(() => window.__advent.world.bakeryEnter()); await inside(); await p.locator('#btn-today').dispatchEvent('click'); check('„Heute“ führt hinaus', await poll(async () => !(await info()).on, 10000));

  // ---- Plätzchen verschenken ----
  let gifted = false;
  for (let tries = 0; tries < 8 && !gifted; tries++) {
    const i = tries % 9, f = await W((i) => window.__advent.world.figureXZ(i), i), dir = Math.atan2(f.x, f.z);
    await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.25), [f.x - Math.sin(dir) * 0.9, f.z - Math.cos(dir) * 0.9, dir + Math.PI]);
    if (await poll(async () => /Plätzchen schenken/.test(await label()), 2500)) { if (tries === 0) await shot('BK10-schenken-knopf'); await p.keyboard.press('KeyE'); gifted = await poll(async () => (await info()).given === 1, 5000); }
  }
  check('Plätzchen verschenkt', gifted && (await info()).bag.length === 7, JSON.stringify({ given: (await info()).given, bag: (await info()).bag.length }));
  check('Dank in der Sprechblase', await poll(() => W(() => [...document.querySelectorAll('.bubble')].some((e) => e.textContent.length > 8)), 4000));
  check('Meldung mit Zähler', await poll(async () => /freut sich/.test(await p.locator('#toast').innerText().catch(() => '')), 4000));
  await wait(0.3); await shot('BK11-geschenkt');
  { const i = await info(); check('Geschenk-Knöpfe nur draußen mit vollem Beutel', i.giftThings > 0); }
  check('Keine Skriptfehler', g.errs.length === 0, g.errs.join(' | '));
  await g.ctx.close();

  // ---- Handy hoch und quer: Antippen, Station, Ziehen, Verzieren ----
  const preset = { stage: 'deco', roll: 1, shape: 'heart', cuts: [{ s: 'star', i: 0 }, { s: 'heart', i: 1 }, { s: 'tree', i: 2 }, { s: 'moon', i: 3 }, { s: 'ginger', i: 4 }, { s: 'heart', i: 5 }], p: 1, grade: 'golden', deco: [{ c: 1, t: 0, done: true }, { c: 0, t: 1, done: true }, { c: -1, t: -1, done: false }, { c: -1, t: -1, done: false }, { c: -1, t: -1, done: false }, { c: -1, t: -1, done: false }], bag: [{ s: 'star', g: 'golden', d: 1 }], given: 0, batches: 1 };
  for (const [name, dev] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']]]) {
    const ctx = await b.newContext({ ...dev }); await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('bakery', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(preset));
    const m = await open(null, ctx);
    await m.shot('BK12-handy-' + name + '-draussen');
    await m.toDoor(); await poll(() => m.p.locator('#interact').isVisible(), 15000); await m.p.locator('#interact').tap();
    check(name + ': hinein per Antippen', await m.inside()); await m.wait(0.4); await m.shot('BK13-handy-' + name + '-innen');
    check(name + ': Steuerknüppel drinnen da', await m.p.locator('#joy').isVisible());
    await m.at(1.9, 0.2, -Math.PI / 2); await poll(async () => /verzieren/.test(await m.label()), 10000); await m.p.locator('#interact').tap(); await m.wait(0.7);
    check(name + ': Station Verziertisch per Antippen', (await m.info()).station === 'deco');
    await m.p.locator('#bk-choices button[data-k="icing:2"]').tap(); await m.p.locator('#bk-choices button[data-k="top:1"]').tap(); await m.p.locator('#interact').tap(); await m.idle();
    check(name + ': verziert per Knopf', (await m.info()).deco[2].done && (await m.info()).deco[2].c === 2);
    await m.wait(0.3); await m.shot('BK14-handy-' + name + '-verzieren');
    check(name + ': Knüppel an der Station ausgeblendet', !(await m.p.locator('#joy').isVisible()));
    await m.p.locator('#bk-exit').tap(); await m.wait(0.6); check(name + ': ✕ verlässt die Station', !(await m.info()).station);
    // Ziehen am Nudelholz (neue Runde)
    await m.W(() => window.__advent.world.bakeryReset()); await m.act('station', 'table'); await m.wait(0.8);
    { const s = await m.W(() => window.__advent.world.bakeryScreen('slot', 1)); const cdp = await m.ctx.newCDPSession(m.p);
      const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      await tp('touchStart', s.x, s.y); for (let k = 0; k < 24; k++) { await tp('touchMove', s.x, s.y + (k % 2 ? -90 : 90)); await sleep(40); } await tp('touchEnd'); }
    await m.wait(0.3); { const r = (await m.info()).roll; check(name + ': Ziehen rollt aus', r > 0.15, r.toFixed(2)); }
    await m.shot('BK15-handy-' + name + '-ausrollen');
    check(name + ': Keine Skriptfehler', m.errs.length === 0, m.errs.join(' | '));
    await ctx.close();
  }
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
