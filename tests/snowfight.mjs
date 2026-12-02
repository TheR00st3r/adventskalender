// Schneeballschlacht: Start am Schild, Kinder tauchen auf und werfen, Treffer, Deckung hinter Mauern, Runde und Bestwert, Beenden, freie Arena, Touch
//   node tests/snowfight.mjs        (Screenshots landen in ../screenshots)
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3986, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-sf-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; };

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async (opts) => {
  const p = await (await b.newContext(opts)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.snowfightInfo()), sim = () => W(() => window.__advent.world.simTime());
  const wait = async (s) => { const t = await sim(); while ((await sim()) - t < s) await sleep(60); };   // Spielzeit
  const phase = (ph, ms = 180000) => poll(async () => (await info()).phase === ph, ms);
  const getP = () => W(() => window.__advent.world.getPlayer()), shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const speed = (k) => W((k) => window.__advent.world.snowfightSpeed(k), k);
  const A = await W(() => window.__advent.world.features.snowfight);
  const at = (u, v) => ({ x: A.x + A.ux * u - A.uz * v, z: A.z + A.uz * u + A.ux * v });
  const put = async (u, v, tu, tv, pitch = -0.07) => { const a = at(u, v), t = at(tu, tv); await W(([x, z, y, pt]) => window.__advent.world.setPlayer(x, z, y, pt), [a.x, a.z, Math.atan2(a.x - t.x, a.z - t.z), pitch]); };
  const local = async () => { const q = await getP(), dx = q.x - A.x, dz = q.z - A.z; return { u: dx * A.ux + dz * A.uz, v: dz * A.ux - dx * A.uz }; };
  // auf ein (aufgetauchtes) Kind schauen
  const lookAt = async (i) => { const k = (await info()).kids[i], q = await getP(), dx = k.x - q.x, dz = k.z - q.z; await W(([x, z, y, pt]) => window.__advent.world.setPlayer(x, z, y, pt), [q.x, q.z, Math.atan2(-dx, -dz), Math.atan2(k.y + 0.8 - 1.65, Math.hypot(dx, dz))]); await wait(0.15); };
  return { p, errs, W, info, wait, phase, getP, shot, speed, A, at, put, local, lookAt };
};
try {
  const g = await open({ viewport: { width: 1100, height: 760 } }), { p, W, info, wait, phase, getP, shot, speed, A, put, local, lookAt } = g;
  // Arena: Lage, keine Bäume/Felsen, Abstand zu anderen Orten
  const deg = (Math.atan2(A.z, A.x) * 180 / Math.PI + 360) % 360, rad = Math.hypot(A.x, A.z);
  check('Arena im Südwesten am Dorfrand', deg > 205 && deg < 225 && rad > 36 && rad < 41, deg.toFixed(0) + '°, r ' + rad.toFixed(1));
  const trees = (await W(() => window.__advent.world.treeSpots())).filter((t) => Math.hypot(t.x - A.x, t.z - A.z) < 9.5), rocks = (await W(() => window.__advent.world.rockSpots())).filter((t) => Math.hypot(t.x - A.x, t.z - A.z) < 9.5);
  check('Arena frei von Bäumen und Felsen', !trees.length && !rocks.length, trees.length + ' Bäume, ' + rocks.length + ' Felsen');
  const far = await W(() => { const w = window.__advent.world, f = w.features; return { things: f.things.filter((t) => !/Schneeballschlacht/.test(t.label)), sm: w.smInfo() }; });
  const near = far.things.filter((t) => Math.hypot(t.x - A.x, t.z - A.z) < 13); check('Keine anderen Dinge in der Arena', !near.length, near.map((t) => t.label).join(', '));
  for (const [n, d, r] of [['Bahnhof', 270, 42], ['Bäckerei', 325, 38]]) check('Abstand zum Platz für ' + n, Math.hypot(A.x - Math.cos(d * Math.PI / 180) * r, A.z - Math.sin(d * Math.PI / 180) * r) > 22);
  check('Schneemobil parkt woanders', Math.hypot(far.sm.x - A.x, far.sm.z - A.z) > 18, far.sm.x.toFixed(1) + ' / ' + far.sm.z.toFixed(1));

  await put(-11, 0, 0, 0, -0.1); await wait(0.5); await shot('SF1-arena');
  await put(-9.6, -3.4, -7.4, -3.4, -0.12);
  check('Knopf „Schneeballschlacht“ am Schild', await poll(async () => (await p.locator('#interact').isVisible()) && /Schneeballschlacht/.test(await p.locator('#interact').innerText()), 15000));
  await shot('SF2-schild');
  const before = await getP();
  await p.keyboard.press('KeyE'); check('Start über das Schild (E)', await poll(async () => (await info()).on, 10000));
  await wait(0.2);
  check('Spielstand sichtbar, Karte ausgeblendet', await p.locator('#sf-hud').isVisible() && !(await p.locator('#minimap').isVisible()) && (await info()).hearts === 3);
  check('Kinder sind da', (await info()).kids.filter((k) => k.visible).length >= 3);
  await phase('play', 30000);
  check('Kinder tauchen auf', await poll(async () => (await info()).kids.some((k) => k.exposed), 60000)); await shot('SF3-spiel');
  check('Kinder werfen', await poll(async () => (await info()).throws > 0, 90000));

  // Bewegung bleibt in der Arena, Hüpfen und Schneeengel sind aus
  await W(() => window.__advent.world.snowfightAI(false));
  await put(-4.6, 0, 5, 0); await p.keyboard.down('KeyS'); await wait(2.5); await p.keyboard.up('KeyS'); await p.keyboard.down('KeyD'); await wait(3); await p.keyboard.up('KeyD');
  const lim = await local(); check('Man bleibt in der Arena', lim.u >= -8.25 && lim.v <= 5.85 && (lim.u < -7 || lim.v > 5), lim.u.toFixed(2) + ' / ' + lim.v.toFixed(2));
  await W(() => { window.__advent.world.jump(); window.__advent.world.angel(); }); await wait(0.2);
  { const d = await W(() => window.__advent.world.debug()); check('Während des Spiels kein Hüpfen oder Schneeengel', d.jy === 0 && d.lay === 0); }

  // Wurf eines Kindes trifft im Freien, die Mauer fängt ihn ab
  await put(-4.6, 2.0, 2.6, 1.5); await wait(0.2);
  await W(() => { window.__advent.world.snowfightForce(2, 'after'); window.__advent.world.snowfightEnemyThrow(2); }); await wait(0.5); await shot('SF4-ball-kommt');
  check('Treffer kostet ein Herz', await poll(async () => (await info()).hearts === 2, 30000), JSON.stringify((await info()).hearts));
  check('Schneeflash beim Treffer', await W(() => document.getElementById('sf-flash').classList.contains('go')));
  await W(() => { const f = document.getElementById('sf-flash'); f.style.animation = 'none'; f.style.opacity = '0.9'; }); await shot('SF5-getroffen');   // Flash für das Foto anhalten
  await W(() => { const f = document.getElementById('sf-flash'); f.style.animation = f.style.opacity = ''; f.classList.remove('go'); });
  await wait(2);
  const w0 = (await info()).wallStops;
  await put(-4.0, 0, 4.0, -1.4); await wait(0.2);
  await W(() => { window.__advent.world.snowfightForce(1, 'after'); window.__advent.world.snowfightEnemyThrow(1); });
  check('Mauer hält den Ball ab', await poll(async () => (await info()).wallStops > w0, 30000) && (await info()).hearts === 2, 'Mauertreffer ' + (await info()).wallStops);

  // Eigener Wurf trifft ein Kind, ein geducktes nicht
  await W(() => window.__advent.world.snowfightAI(false));
  await put(-4.6, 0, 5, 0); await wait(0.2);
  await W(() => window.__advent.world.snowfightForce(2, 'after')); await lookAt(2);
  await p.keyboard.press('KeyF');
  check('Eigener Ball trifft und zählt', await poll(async () => (await info()).hits === 1, 30000)); await wait(0.15); await shot('SF6-treffer');
  check('Kind quietscht', await poll(() => W(() => [...document.querySelectorAll('.bubble')].some((e) => /Lilly/.test(e.textContent))), 5000));
  await wait(2); await lookAt(1); const h0 = (await info()).hits;
  await p.keyboard.press('KeyF'); await wait(1.5); check('Geducktes Kind ist sicher', (await info()).hits === h0);
  await W(() => window.__advent.world.snowfightForce(0, 'after')); await put(-4.6, -1.2, 2.2, -3.9); await lookAt(0); await p.keyboard.press('KeyE');
  check('Werfen auch mit E', await poll(async () => (await info()).hits === h0 + 1, 30000));
  // Klick auf ein Kind
  await W(() => window.__advent.world.snowfightForce(3, 'after')); await put(-4.6, 0, 5, 0, -0.1); await wait(0.4);
  { const k = (await info()).kids[3], q = await getP(), cam = { f: 760 / 2 / Math.tan(68 * Math.PI / 360) };   // grobe Projektion für den Klickpunkt
    const dx = k.x - q.x, dz = k.z - q.z, fwd = -Math.sin(q.yaw) * dx - Math.cos(q.yaw) * dz, right = Math.cos(q.yaw) * dx - Math.sin(q.yaw) * dz, dy = k.y + 0.8 - 1.65;
    const c = Math.cos(q.pitch), s = Math.sin(q.pitch), depth = fwd * c + dy * s, up = dy * c - fwd * s;
    await p.mouse.click(550 + right / depth * cam.f, 380 - up / depth * cam.f); }
  check('Klick auf ein Kind wirft dorthin', await poll(async () => (await info()).hits === h0 + 2, 30000));

  // Runde zu Ende, Rekord
  await W(() => window.__advent.world.snowfightAI(false)); await W(() => window.__advent.world.snowfightLeft(1)); await speed(4);
  check('Runde endet nach Ablauf der Zeit', await phase('done', 60000)); await speed(1);
  const end = await info();
  check('Ergebnis: gewonnen mit Treffern', end.result?.won === true && end.result.hits === h0 + 2 && end.result.hearts === 2, JSON.stringify(end.result));
  const rec = await W(() => JSON.parse(localStorage.getItem('snowfight')));
  check('Rekord im Browser gespeichert', rec && rec.games === 1 && rec.wins === 1 && rec.best === h0 + 2, JSON.stringify(rec));
  await wait(1.2); check('Knopf „Nochmal“', /Nochmal/.test(await p.locator('#interact').innerText())); await shot('SF7-ergebnis');
  await p.keyboard.press('KeyE'); check('Nochmal mit E', await poll(async () => { const i = await info(); return i.phase !== 'done' && i.hits === 0 && i.hearts === 3 && i.left === 60; }, 10000));
  await p.keyboard.press('Escape'); check('Esc beendet das Spiel', await poll(async () => !(await info()).on, 10000));
  const after = await getP(); check('Spieler steht wieder wie vorher', Math.hypot(after.x - before.x, after.z - before.z) < 0.1);
  check('Oberfläche wieder normal, Kinder weg', !(await p.locator('#sf-hud').isVisible()) && await p.locator('#minimap').isVisible() && !(await info()).kids.some((k) => k.visible));
  await p.keyboard.down('KeyS'); await wait(0.7); await p.keyboard.up('KeyS'); const w2 = await getP(); check('Zu Fuß geht es wieder normal weiter', Math.hypot(w2.x - after.x, w2.z - after.z) > 0.8);

  // Drei Treffer = Runde verloren
  await W(() => window.__advent.world.snowfightStart()); await phase('play', 30000); await W(() => window.__advent.world.snowfightAI(false));
  for (let i = 0; i < 3; i++) { await put(-4.6, 2.0, 2.6, 1.5); await wait(0.2); await W(() => { window.__advent.world.snowfightForce(2, 'after'); window.__advent.world.snowfightEnemyThrow(2); }); await poll(async () => (await info()).hearts === 2 - i, 30000); }
  check('Nach drei Treffern ist Schluss', (await info()).phase === 'done' && (await info()).result.won === false);
  await p.click('#sf-exit'); check('Knopf ✕ beendet das Spiel', !(await info()).on);

  // Ganze Runde mit werfenden Kindern, ohne Eingreifen: steht man hinter der Mauer, bleibt man meist verschont
  await W(() => window.__advent.world.snowfightStart()); await speed(3); await phase('done', 600000); await speed(1);
  { const i = await info(); console.log('Runde hinter der mittleren Mauer ohne Eingreifen: ' + i.throws + ' Würfe der Kinder, ' + i.wallStops + ' an Mauern, ' + i.hurt + ' getroffen, Ende ' + (i.result.won ? 'durchgehalten' : 'durchgefroren'));
    check('Kinder werfen über die ganze Runde', i.throws >= 6); }
  await W(() => window.__advent.world.snowfightStop());

  // Ansicht wechseln und „Zum Haus gehen“ beenden das Spiel
  await W(() => window.__advent.world.snowfightStart()); await W(() => window.__advent.world.setMode('orbit')); check('Übersicht beendet das Spiel', !(await info()).on);
  await W(() => window.__advent.world.setMode('walk')); await W(() => window.__advent.world.snowfightStart()); await W(() => window.__advent.world.focusDoor(3, 0.2)); check('Hingehen zu einem Türchen beendet das Spiel', !(await info()).on);
  check('Keine Skriptfehler', g.errs.length === 0, g.errs.join(' | '));
  await p.context().close();

  // Handy: Antippen und ❄️-Knopf
  for (const [name, dev] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']]]) {
    const m = await open({ ...dev });
    await m.put(-9.6, -3.4, -7.4, -3.4, -0.12);
    await poll(() => m.p.locator('#interact').isVisible(), 15000); await m.p.locator('#interact').tap(); check(name + ': Start per Antippen', await poll(async () => (await m.info()).on, 10000));
    await m.phase('play', 60000); await m.W(() => window.__advent.world.snowfightAI(false));
    check(name + ': ❄️-Knopf und Steuerknüppel sichtbar, Hüpfen ausgeblendet', await m.p.locator('#act-throw').isVisible() && await m.p.locator('#joy').isVisible() && !(await m.p.locator('#act-jump').isVisible()) && !(await m.p.locator('#interact').isVisible()));
    await m.put(-4.6, 0, 5, 0); await m.W(() => { window.__advent.world.snowfightForce(2, 'after'); window.__advent.world.snowfightForce(1, 'wind'); }); await m.wait(0.5); await m.shot('SF8-handy-' + name);
    await m.W(() => window.__advent.world.snowfightForce(2, 'after')); await m.lookAt(2);
    await m.p.locator('#act-throw').tap(); check(name + ': ❄️-Knopf trifft', await poll(async () => (await m.info()).hits === 1, 30000));
    await m.wait(0.2); await m.shot('SF9-handy-' + name + '-treffer');
    check(name + ': Keine Skriptfehler', m.errs.length === 0, m.errs.join(' | '));
    await m.p.context().close();
  }
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
