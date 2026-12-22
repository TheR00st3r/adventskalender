// Eisstockschießen: Start am Gestell, Startplatz verschieben, Richtung und Kraft stoppen, Reibung, Stöße, ganze Runde mit Wertung, Stufen und Freischaltung, Beenden, Bestwert, Touch
//   node tests/curling.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3987, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-c-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });   // Eisstockschießen ist ab dem 10.12. freigeschaltet (Freischaltung)
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; };

const b = await chromium.launch({ args: GL });
const open = async (opts) => {
  const p = await (await b.newContext(opts)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.curlingInfo()), sim = () => W(() => window.__advent.world.simTime());
  const wait = async (s) => { const t = await sim(); while ((await sim()) - t < s) await sleep(60); };   // Spielzeit
  const phase = (ph, ms = 180000) => poll(async () => (await info()).phase === ph, ms);
  const getP = () => W(() => window.__advent.world.getPlayer()), shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const speed = (k) => W((k) => window.__advent.world.curlingSpeed(k), k);
  return { p, errs, W, info, wait, phase, getP, shot, speed };
};
const toStand = async (g) => {
  const cu = await g.W(() => window.__advent.world.features.curling), dx = cu.start.x - cu.stand.x, dz = cu.start.z - cu.stand.z;
  const L = Math.hypot(dx, dz), out = 1.7 / L;   // neben der Bahn (zwischen Teich und Eisstockbahn) im Schnee stehen und auf das Gestell schauen
  await g.W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.2), [cu.stand.x - dx * out, cu.stand.z - dz * out, Math.atan2(-dx, -dz)]); await sleep(500);
  return cu;
};
try {
  const g = await open({ viewport: { width: 1100, height: 760 } }), { p, W, info, wait, phase, getP, shot, speed } = g;
  const cu = await toStand(g); await shot('C1-stand');
  check('Knopf „Eisstockschießen“ erscheint', await poll(async () => (await p.locator('#interact').isVisible()) && /Eisstockschießen/.test(await p.locator('#interact').innerText()), 15000));
  const before = await getP();
  await p.keyboard.press('KeyE'); check('Start über das Ding (E)', await phase('aim', 10000));
  await wait(0.2); check('Ohne Sieg keine Stufenwahl: es geht gleich auf Leicht los', (await info()).level === 'easy' && (await info()).step === 'place' && !(await p.locator('#curl-levels').isVisible()));
  check('Spielstand und Startplatz-Knöpfe sichtbar, Karte ausgeblendet', await p.locator('#curl-hud').isVisible() && await p.locator('#curl-move').isVisible() && !(await p.locator('#curl-power').isVisible()) && !(await p.locator('#minimap').isVisible()));
  await wait(1.2); await shot('C2-startplatz');
  // Startplatz mit A/D: verschiebt sich und bleibt auf der Bahn
  await p.keyboard.down('KeyD'); await wait(0.5); await p.keyboard.up('KeyD'); const q1 = (await info()).q0;
  await p.keyboard.down('KeyA'); await wait(5); await p.keyboard.up('KeyA'); const q2 = (await info()).q0;
  check('Startplatz mit A/D, bleibt auf der Bahn', q1 > 0.4 && q2 < -cu.halfWidth + 0.5 && q2 >= -cu.halfWidth + 0.19, q1.toFixed(2) + ' / ' + q2.toFixed(2));
  await p.locator('#curl-right').hover(); await p.mouse.down(); await wait(0.6); await p.mouse.up(); const q3 = (await info()).q0;
  check('Startplatz mit dem Knopf ▶', q3 > q2 + 0.5, q3.toFixed(2));
  { const st = (await info()).stocks[0]; check('Stock steht am Startplatz', Math.abs(st.q - q3) < 0.01, st.q.toFixed(2)); }
  await W(() => window.__advent.world.jump()); await W(() => window.__advent.world.throwBall()); await W(() => window.__advent.world.angel()); await wait(0.2);
  { const d = await W(() => window.__advent.world.debug()); check('Während des Spiels kein Hüpfen, Schneeball oder Schneeengel', d.jy === 0 && d.balls === 0 && d.lay === 0); }
  // E = abwerfen → Richtungszeiger pendelt → E stoppt ihn → Kraftbalken pendelt → E wirft
  await p.keyboard.press('KeyE'); check('E: weiter zur Richtung', await poll(async () => (await info()).step === 'dir', 5000) && await p.locator('#curl-dir').isVisible() && !(await p.locator('#curl-move').isVisible()));
  const d1 = (await info()).dirX; await wait(0.6); const d2 = (await info()).dirX; await shot('C3-richtung');
  check('Richtungszeiger wandert', Math.abs(d2 - d1) > 0.3, d1.toFixed(2) + ' → ' + d2.toFixed(2));
  await p.keyboard.press('KeyE'); check('E stoppt die Richtung', await poll(async () => (await info()).step === 'power', 5000) && await p.locator('#curl-power').isVisible());
  const dStop = (await info()).dirX, aStop = (await info()).aim; await wait(0.5);
  check('Richtung bleibt danach stehen', (await info()).dirX === dStop && (await info()).aim === aStop, dStop.toFixed(2));
  const pw1 = (await info()).power; await wait(0.4); const pw = (await info()).power; await shot('C3-kraft');
  check('Kraftbalken pendelt von selbst', Math.abs(pw - pw1) > 0.1, pw1.toFixed(2) + ' → ' + pw.toFixed(2));
  await p.keyboard.press('KeyE'); check('E stoppt die Kraft und wirft', await phase('roll', 10000));
  await wait(1.0); const r1 = (await info()).stocks.find((s) => s.team === 0); await shot('C4-rollt');
  check('Stock gleitet', r1.s > 2 && r1.v > 0.5, 's ' + r1.s.toFixed(2) + ', v ' + r1.v.toFixed(2));
  check('Stock kommt zum Stehen', await phase('look', 120000));
  const r2 = (await info()).stocks.find((s) => s.team === 0); check('… und liegt still auf der Bahn', r2.v === 0 && r2.s > 4 && Math.abs(r2.q) <= cu.halfWidth, 's ' + r2.s.toFixed(2) + ', q ' + r2.q.toFixed(2));
  check('Danach wirft der Schneemann', await phase('cpu', 60000) && await phase('look', 180000) && (await info()).stocks.filter((s) => s.team === 1).length === 1);
  await p.keyboard.press('Escape'); check('Esc beendet das Spiel', await poll(async () => !(await info()).on, 10000));
  await W(() => window.__advent.world.curlingStart()); await phase('aim', 10000); await p.keyboard.press('KeyB'); check('B beendet das Spiel', await poll(async () => !(await info()).on, 10000));
  const after = await getP(); check('Spieler steht wieder wie vorher', Math.hypot(after.x - before.x, after.z - before.z) < 0.1 && Math.abs(after.yaw - before.yaw) < 0.01);
  check('Oberfläche wieder normal', !(await p.locator('#curl-hud').isVisible()) && await p.locator('#minimap').isVisible());
  await p.keyboard.down('KeyS'); await wait(0.7); await p.keyboard.up('KeyS'); const w2 = await getP(); check('Zu Fuß geht es wieder normal weiter', Math.hypot(w2.x - after.x, w2.z - after.z) > 0.8);

  // Härterer Wurf geht weiter
  const one = async (power, aim = 0, setup) => { await W(() => window.__advent.world.curlingStop()); await toStand(g); await W(() => window.__advent.world.curlingStart()); await phase('aim', 10000); if (setup) await setup();
    await W(([p, a]) => window.__advent.world.curlingThrow(p, a), [power, aim]); await speed(4); await phase('look', 120000); await speed(1); return info(); };
  const soft = (await one(0.2)).stocks[0], hard = (await one(0.5)).stocks[0], far = (await one(1, 0.07)).stocks[0];
  check('Härterer Wurf geht weiter', hard.s > soft.s + 3, soft.s.toFixed(2) + ' m < ' + hard.s.toFixed(2) + ' m');
  check('Halbe Kraft erreicht die Daube', Math.abs(hard.s - cu.houseDist) < 1.6, 'Stock bei ' + hard.s.toFixed(2) + ' m, Daube bei ' + cu.houseDist);
  check('Zu weit = aus', far.out && !far.visible && far.s > cu.length, 's ' + far.s.toFixed(2) + ', q ' + far.q.toFixed(2));
  const side = (await one(0.5, 0.2)).stocks[0]; check('Seitenbande hält den Stock auf der Bahn', Math.abs(side.q) <= cu.halfWidth - 0.18, 'q ' + side.q.toFixed(2));
  // Stoß: ein Stock liegt in der Wurflinie
  const hit = await one(0.55, 0, () => W(() => window.__advent.world.curlingPlace(1, 3, 8, 0.03)));
  const mine = hit.stocks.find((s) => s.team === 0), other = hit.stocks.find((s) => s.team === 1);
  check('Zusammenstoß verschiebt den anderen Stock', hit.clacks > 0 && other.s > 8.8 && mine.s < other.s, 'anderer 8,00 → ' + other.s.toFixed(2) + ', eigener ' + mine.s.toFixed(2));

  // Ganze Runde
  await W(() => window.__advent.world.curlingStop()); await toStand(g); await W(() => localStorage.removeItem('curling')); await W(() => window.__advent.world.curlingStart());
  const powers = [0.5, 0.47, 0.53, 0.49], aims = [0, 0.03, -0.03, 0.01]; let k = 0, shotNear = false; await speed(3);
  const t0 = await W(() => window.__advent.world.simTime());
  const done = await poll(async () => { const i = await info(); if (i.phase === 'aim' && W) { await W(([p, a]) => window.__advent.world.curlingThrow(p, a), [powers[k % 4], aims[k % 4]]); k++; }
    if (!shotNear && i.n === 5 && i.phase === 'look') { shotNear = true; await speed(1); await shot('C5-stoecke-an-der-daube'); await speed(3); }
    return i.phase === 'done'; }, 600000);
  const end = await info(); await speed(1);
  check('Ganze Runde: je 4 Würfe, am Ende eine Wertung', done && k === 4 && end.stocks.length === 8 && !!end.result && (end.result.winner === null || end.result.points >= 1 && end.result.points <= 4), JSON.stringify(end.result));
  { // Wertung nachrechnen
    const ins = end.stocks.filter((s) => !s.out).map((s) => ({ team: s.team, d: Math.hypot(s.s - end.daube.s, s.q - end.daube.q) })).sort((a, b) => a.d - b.d);
    const win = ins[0]?.team, lim = ins.find((s) => s.team !== win)?.d ?? Infinity, pts = ins.filter((s) => s.team === win && s.d < lim).length;
    check('Wertung stimmt', ins.length ? end.result.winner === (win ? 'cpu' : 'you') && end.result.points === pts : end.result.winner === null); }
  console.log('Spielzeit der Runde ohne Zielen: ca. ' + (3 * ((await W(() => window.__advent.world.simTime())) - t0)).toFixed(0) + ' s');
  await wait(1.2); await shot('C6-ergebnis');
  const rec = await W(() => JSON.parse(localStorage.getItem('curling')));
  const won = end.result.winner === 'you';
  check('Ergebnis im Browser gespeichert', rec && rec.games === 1 && rec.wins === (won ? 1 : 0) && rec.won.easy === (won ? 1 : 0), JSON.stringify(rec));
  check('Sieg auf Leicht schaltet Mittel frei', won ? end.result.unlocked === 'Mittel' : end.result.unlocked === null, String(end.result.unlocked));
  await p.keyboard.press('KeyE');
  if (won) { check('Nochmal spielen mit E: Stufenwahl, Mittel vorgewählt', await poll(async () => { const i = await info(); return i.phase === 'choose' && i.pick === 1; }, 10000) && await poll(() => p.locator('#curl-levels').isVisible(), 5000)); await wait(0.5); await p.keyboard.press('KeyE'); }   // 0,3 s nach dem Wechsel zählt ein Tipp noch nicht
  check('Nochmal spielen mit E', await poll(async () => { const i = await info(); return i.phase === 'aim' && i.n === 0 && i.stocks.length === 1 && i.level === (won ? 'mid' : 'easy'); }, 10000));
  await p.click('#curl-exit'); check('Knopf ✕ beendet das Spiel', !(await info()).on);

  // Stufen: Freischaltung, Wahl per Taste und Knopf, alte Spielstände
  const startWith = async (rec) => { await W(() => window.__advent.world.curlingStop()); await toStand(g); await W((r) => r ? localStorage.setItem('curling', JSON.stringify(r)) : localStorage.removeItem('curling'), rec); await W(() => window.__advent.world.curlingStart()); await wait(0.4); return info(); };
  { const i = await startWith({ games: 3, wins: 1, best: 2 });
    const dis = await p.locator('#curl-levels button').evaluateAll((bs) => bs.map((b) => b.disabled));
    check('Alter Spielstand mit Sieg: Leicht und Mittel frei, Schwer gesperrt', i.phase === 'choose' && dis.join() === 'false,false,true', dis.join());
    await shot('C5b-stufenwahl');
    await p.keyboard.press('Digit3'); await wait(0.3); check('Gesperrte Stufe lässt sich nicht wählen', (await info()).phase === 'choose');
    await p.keyboard.press('Digit2'); check('Taste 2 wählt Mittel', await poll(async () => { const j = await info(); return j.phase === 'aim' && j.level === 'mid'; }, 5000));
    check('HUD zeigt die Stufe', /Mittel/.test(await p.locator('#curl-cpu-name').innerText())); }
  { await startWith({ games: 5, wins: 2, best: 2, won: { easy: 1, mid: 1, hard: 0 }, lv: 2 });
    check('Zuletzt gewählte Stufe ist vorgewählt', (await info()).pick === 2);
    await p.locator('#curl-levels button[data-lv="easy"]').click(); check('Klick wählt die Stufe', await poll(async () => { const j = await info(); return j.phase === 'aim' && j.level === 'easy'; }, 5000));
    check('Wahl wird gespeichert', (await W(() => JSON.parse(localStorage.getItem('curling')))).lv === 0); }
  { // Schwer trifft im Schnitt deutlich näher als Leicht (nur der Schneemann wird besser)
    const avg = async (lv) => {   // nur der jeweils erste Wurf des Schneemanns (später spielt er auf Schwer auch mal taktisch einen Wächter)
      const ds = []; for (let n = 0; n < 4; n++) { await startWith({ games: 9, wins: 2, best: 2, won: { easy: 1, mid: 1, hard: 0 } }); await W((k) => window.__advent.world.curlingLevel(k), lv); await speed(4);
        await phase('aim', 120000); await W(() => window.__advent.world.curlingThrow(0.2, 0.15)); await phase('cpu', 120000); await phase('look', 120000);
        const i = await info(), s = i.stocks.find((x) => x.team === 1); ds.push(s.out ? 8 : Math.hypot(s.s - i.daube.s, s.q - i.daube.q)); await speed(1); }
      return ds.reduce((a, b) => a + b, 0) / ds.length; };
    const easy = await avg(0), hard = await avg(2);
    check('Schwer wirft genauer als Leicht', hard < easy, 'Leicht ' + easy.toFixed(2) + ' m, Schwer ' + hard.toFixed(2) + ' m'); }
  await W(() => window.__advent.world.curlingStop()); await W(() => localStorage.removeItem('curling'));
  // Ansicht wechseln und „Zum Haus gehen“ beenden das Spiel
  await toStand(g); await W(() => window.__advent.world.curlingStart()); await W(() => window.__advent.world.setMode('orbit')); check('Übersicht beendet das Spiel', !(await info()).on);
  await W(() => window.__advent.world.setMode('walk')); await toStand(g); await W(() => window.__advent.world.curlingStart()); await W(() => window.__advent.world.focusDoor(3, 0.2)); check('Hingehen zu einem Türchen beendet das Spiel', !(await info()).on);
  check('Keine Skriptfehler', g.errs.length === 0, g.errs.join(' | '));
  await p.context().close();

  // Handy: Knopf halten = werfen, wischen = zielen
  for (const [name, dev] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']]]) {
    const m = await open({ ...dev });
    await toStand(m);
    await poll(() => m.p.locator('#interact').isVisible(), 15000); await m.p.locator('#interact').tap(); check(name + ': Start per Antippen', await m.phase('aim', 10000));
    await m.wait(1.2); await m.shot('C7-handy-' + name);
    const cdp = await m.p.context().newCDPSession(m.p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const lb = await m.p.locator('#curl-left').boundingBox();
    await touch('touchStart', lb.x + lb.width / 2, lb.y + lb.height / 2); await m.wait(0.5); await touch('touchEnd'); await m.wait(0.1);
    const qm = (await m.info()).q0; check(name + ': Knopf ◀ halten schiebt den Startplatz nach links', qm < -0.3, qm.toFixed(2));
    const tapBtn = async () => { await m.p.locator('#interact').tap(); await m.wait(0.35); };
    await m.wait(0.3); await tapBtn(); check(name + ': Antippen → Richtung', (await m.info()).step === 'dir' && await m.p.locator('#curl-dir').isVisible());
    await m.wait(0.4); await tapBtn(); check(name + ': Antippen → Kraft', (await m.info()).step === 'power');
    await m.wait(0.3); await m.shot('C8-handy-' + name + '-kraft'); await m.p.locator('#interact').tap();
    check(name + ': Antippen wirft', await m.phase('roll', 10000));
    await m.speed(3); await m.phase('aim', 180000); await m.speed(1); await m.wait(1.0); await m.shot('C9-handy-' + name + '-stand');
    check(name + ': Keine Skriptfehler', m.errs.length === 0, m.errs.join(' | '));
    await m.p.context().close();
  }
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
