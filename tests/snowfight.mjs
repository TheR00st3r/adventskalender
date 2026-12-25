// Schneeballschlacht: Start am Schild, Kinder tauchen auf und werfen, Treffer, Deckung hinter Mauern, Runde und Bestwert, Beenden, freie Arena, Touch
//   node tests/snowfight.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3986, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-sf-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });   // Schneeballschlacht ab dem 12.12. (Freischaltung)
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = raffen(async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; });

const b = zeitraffer(await chromium.launch({ args: GL }));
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
  await p.keyboard.press('KeyF'); await wait(1.5); { const i = await info(); check('Geducktes Kind ist sicher, der Fehlwurf beendet die Serie', i.hits === h0 && i.row === 0, 'Serie ' + i.row); }
  await W(() => window.__advent.world.snowfightForce(0, 'after')); await put(-4.6, -1.2, 2.2, -3.9); await lookAt(0); await p.keyboard.press('KeyE');
  check('Werfen auch mit E', await poll(async () => (await info()).hits === h0 + 1, 30000));
  // Klick auf ein Kind
  await W(() => window.__advent.world.snowfightForce(3, 'after')); await put(-4.6, 0, 5, 0, -0.1); await wait(0.4);
  { const k = (await info()).kids[3], q = await getP(), cam = { f: 760 / 2 / Math.tan(68 * Math.PI / 360) };   // grobe Projektion für den Klickpunkt
    const dx = k.x - q.x, dz = k.z - q.z, fwd = -Math.sin(q.yaw) * dx - Math.cos(q.yaw) * dz, right = Math.cos(q.yaw) * dx - Math.sin(q.yaw) * dz, dy = k.y + 0.8 - 1.65;
    const c = Math.cos(q.pitch), s = Math.sin(q.pitch), depth = fwd * c + dy * s, up = dy * c - fwd * s;
    await p.mouse.click(550 + right / depth * cam.f, 380 - up / depth * cam.f); }
  check('Klick auf ein Kind wirft dorthin', await poll(async () => (await info()).hits === h0 + 2, 30000));
  const vor = await info(); await put(-4.6, 0, 5, 0); await wait(0.5); await W(() => window.__advent.world.snowfightForce(2, 'after')); await lookAt(2); await p.keyboard.press('KeyF'); await poll(async () => (await info()).hits === h0 + 3, 30000);
  const nach = await info(); check('Der dritte Treffer in Folge zählt doppelt', vor.row === 2 && nach.row === 3 && nach.points === vor.points + 2, JSON.stringify([vor.points, nach.points, nach.row])); await shot('SF6b-serie');

  // Runde zu Ende, Rekord
  await W(() => window.__advent.world.snowfightAI(false)); await W(() => window.__advent.world.snowfightLeft(1)); await speed(4);
  check('Runde endet nach Ablauf der Zeit', await phase('done', 60000)); await speed(1);
  const end = await info();
  check('Ergebnis: gewonnen mit Treffern', end.result?.won === true && end.result.hits === h0 + 3 && end.result.points === nach.points && end.result.hearts === 2, JSON.stringify(end.result));
  const rec = await W(() => JSON.parse(localStorage.getItem('snowfight')));
  check('Rekord im Browser gespeichert', rec && rec.games === 1 && rec.wins === 1 && rec.best === nach.points, JSON.stringify(rec));
  await wait(1.2); check('Knopf „Nochmal“ und „Verlassen“ sichtbar', /Nochmal/.test(await p.locator('#sf-again').innerText()) && await p.locator('#sf-again').isVisible() && await p.locator('#sf-exit').isVisible()); await shot('SF7-ergebnis');
  await p.click('#sf-again'); check('Nochmal per Knopf', await poll(async () => { const i = await info(); return i.phase !== 'done' && i.hits === 0 && i.hearts === 3 && i.left === 60; }, 10000)); check('Nochmal-Knopf wieder versteckt', !(await p.locator('#sf-again').isVisible()));
  await W(() => window.__advent.world.snowfightAI(false)); await W(() => window.__advent.world.snowfightLeft(1)); await speed(4); await phase('done', 60000); await speed(1); await wait(1.2);
  await p.keyboard.press('KeyE'); check('Nochmal mit E', await poll(async () => { const i = await info(); return i.phase !== 'done' && i.hits === 0 && i.hearts === 3 && i.left === 60; }, 10000));
  await p.keyboard.press('Escape'); check('Esc beendet das Spiel', await poll(async () => !(await info()).on, 10000));
  await W(() => window.__advent.world.snowfightStart()); await phase('play', 30000); await p.keyboard.press('KeyB'); check('B beendet das Spiel', await poll(async () => !(await info()).on, 10000));
  const after = await getP(); check('Spieler steht wieder wie vorher', Math.hypot(after.x - before.x, after.z - before.z) < 0.1);
  check('Oberfläche wieder normal, Kinder weg', !(await p.locator('#sf-hud').isVisible()) && await p.locator('#minimap').isVisible() && !(await info()).kids.some((k) => k.visible));
  await p.keyboard.down('KeyS'); await wait(0.7); await p.keyboard.up('KeyS'); const w2 = await getP(); check('Zu Fuß geht es wieder normal weiter', Math.hypot(w2.x - after.x, w2.z - after.z) > 0.8);

  // Drei Treffer = Runde verloren
  await W(() => window.__advent.world.snowfightStart()); await phase('play', 30000); await W(() => window.__advent.world.snowfightAI(false));
  for (let i = 0; i < 3; i++) { await put(-4.6, 2.0, 2.6, 1.5); await wait(0.2); await W(() => { window.__advent.world.snowfightForce(2, 'after'); window.__advent.world.snowfightEnemyThrow(2); }); await poll(async () => (await info()).hearts === 2 - i, 30000); }
  check('Nach drei Treffern ist Schluss', (await info()).phase === 'done' && (await info()).result.won === false);
  await p.click('#sf-exit'); check('Knopf „Verlassen“ beendet das Spiel (Ende-Bildschirm)', !(await info()).on);
  await W(() => window.__advent.world.snowfightStart()); await phase('play', 30000); check('Kein Warnmarker mehr (kein ❗, keine Randpfeile)', await W(() => !document.getElementById('sf-warn-l') && !document.getElementById('sf-warn-r')));
  await p.click('#sf-exit'); check('Knopf „Verlassen“ beendet das Spiel (mitten im Spiel)', !(await info()).on && !(await p.locator('#sf-hud').isVisible()));
  await W(() => window.__advent.world.snowfightStart()); check('Nach Verlassen erneut startbar', await poll(async () => (await info()).on && (await info()).hearts === 3, 10000)); await W(() => window.__advent.world.snowfightStop());

  // Ganze Runde mit werfenden Kindern, ohne Eingreifen: steht man hinter der Mauer, bleibt man meist verschont
  await W(() => window.__advent.world.snowfightStart()); await speed(3); await phase('done', 600000); await speed(1);
  { const i = await info(); console.log('Runde hinter der mittleren Mauer ohne Eingreifen: ' + i.throws + ' Würfe der Kinder, ' + i.wallStops + ' an Mauern, ' + i.hurt + ' getroffen, Ende ' + (i.result.won ? 'durchgehalten' : 'durchgefroren'));
    check('Kinder werfen über die ganze Runde', i.throws >= 6); }
  await W(() => window.__advent.world.snowfightStop());

  // Bogenwurf: roter Zielring, kommt auch hinter die Mauer
  await W(() => window.__advent.world.snowfightStart()); await phase('play', 30000); await W(() => window.__advent.world.snowfightAI(false));
  await put(-4.0, 0, 4.0, 0, 0.02); await wait(0.2);
  await W(() => window.__advent.world.snowfightForce(2, 'wind', true)); await wait(0.1); await shot('NB1-bogenwurf-zeichen');
  check('Bogenwurf wird angekündigt', (await info()).kids[2].lob && (await info()).kids[2].state === 'wind');
  await W(() => { window.__advent.world.snowfightForce(2, 'after', true); window.__advent.world.snowfightEnemyThrow(2); });
  { const inc = (await info()).incoming[0]; check('Bogenwurf: lange Flugzeit und roter Zielring', inc?.lob && inc.ring && inc.T >= 1.7, JSON.stringify(inc)); }
  await wait(0.9); await shot('NB2-bogenwurf-warnung');
  check('Warnung „Von oben“, solange man im Zielring steht', await p.locator('#sf-lob').isVisible());
  await put(-5.8, 0, 4.0, 0, -0.62); await wait(0.15); await shot('NB3-bogenwurf-ring');
  check('Zur Seite getreten: Warnung weg', !(await p.locator('#sf-lob').isVisible()));
  await put(-4.0, 0, 4.0, 0, 0.02);
  check('Bogenwurf trifft auch hinter der Mauer', await poll(async () => (await info()).hearts === 2, 30000), JSON.stringify({ hearts: (await info()).hearts, wallStops: (await info()).wallStops }));
  await W(() => window.__advent.world.snowfightStop());

  // Messung (ohne Bilder vorgespult): Würfe je 10 s und Trefferquoten für stehend, versteckt und ausweichend
  const measure = (mode, rounds) => W(([mode, rounds]) => {
    const w = window.__advent.world, A = w.features.snowfight, DT = 1 / 30;
    const at = (u, v) => ({ x: A.x + A.ux * u - A.uz * v, z: A.z + A.uz * u + A.ux * v });
    const loc = (x, z) => ({ u: (x - A.x) * A.ux + (z - A.z) * A.uz, v: (z - A.z) * A.ux - (x - A.x) * A.uz });
    const bins = [0, 0, 0, 0, 0, 0], hits = [0, 0, 0, 0, 0, 0]; let throws = 0, hurt = 0;
    for (let n = 0; n < rounds; n++) {
      w.snowfightStart(); w.snowfightGod(true);   // Treffer zählen, ohne dass die Runde vorzeitig endet
      const pos = mode === 'stehend' ? { u: -4.6, v: 2.0 } : { u: -4.0, v: 0 }, q = at(pos.u, pos.v), look = at(5, 0), yaw = Math.atan2(q.x - look.x, q.z - look.z);
      let last = 0, lastHurt = 0;
      for (let s = 0; s < 3000; s++) {
        if (mode === 'ausweichend') {   // reagiert 0,35 s nach dem Abwurf und geht (3 m/s) aus der Flugbahn
          let av = 0;
          for (const bl of w.snowfightInfo().incoming) { if (bl.age < 0.35) continue; const L = loc(bl.x, bl.z), dv = pos.v - L.v; if (Math.hypot(pos.u - L.u, dv) < 0.65) av += Math.abs(dv) > 0.04 ? Math.sign(dv) : (pos.v > 0 ? -1 : 1); }
          if (av) pos.v = Math.max(-5.5, Math.min(5.5, pos.v + Math.sign(av) * 3.0 * DT));
        }
        const c = at(pos.u, pos.v); w.setPlayer(c.x, c.z, yaw, -0.07);
        const go = w.snowfightStep(DT), i = w.snowfightInfo(), bin = Math.min(5, Math.floor((60 - i.left) / 10));
        if (i.throws > last) { bins[bin] += i.throws - last; last = i.throws; }
        if (i.hurt > lastHurt) { hits[bin] += i.hurt - lastHurt; lastHurt = i.hurt; }
        if (!go) break;
      }
      throws += w.snowfightInfo().throws; hurt += w.snowfightInfo().hurt; w.snowfightGod(false); w.snowfightStop();
    }
    return { per10: bins.map((x) => +(x / rounds).toFixed(1)), hits10: hits.map((x) => +(x / rounds).toFixed(2)), rate: hurt / throws, early: (hits[0] + hits[1]) / rounds, lateRate: (hits[4] + hits[5]) / (bins[4] + bins[5]) };
  }, [mode, rounds]);
  const M = {};
  for (const mode of ['stehend', 'versteckt', 'ausweichend']) { M[mode] = await measure(mode, 15); console.log('Messung ' + mode.padEnd(12) + ' Würfe je 10 s ' + M[mode].per10.join(' / ') + ' · Treffer je 10 s ' + M[mode].hits10.join(' / ') + ' · Quote ' + (M[mode].rate * 100).toFixed(1) + ' % (letzte 20 s: ' + (M[mode].lateRate * 100).toFixed(1) + ' %)'); }
  { const p10 = M.stehend.per10; check('Wurffrequenz steigt deutlich', p10[0] <= 3.6 && p10[5] >= 9.5 && p10.every((v, i) => !i || v > p10[i - 1] - 0.3), p10.join(' / ')); }
  check('Versteckt: in den ersten 20 s fast sicher, am Ende muss man ausweichen', M.versteckt.early < 0.7 && M.versteckt.lateRate > 0.15 && M.versteckt.rate < 0.4, 'früh ' + M.versteckt.early.toFixed(2) + ' Treffer, spät ' + (M.versteckt.lateRate * 100).toFixed(0) + ' %');
  check('Ausweichen bleibt möglich', M.ausweichend.rate < 0.09 && M.ausweichend.lateRate < 0.14, (M.ausweichend.rate * 100).toFixed(1) + ' %');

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
