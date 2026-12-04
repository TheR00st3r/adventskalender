// Eisfischen, Rückwärtssalto auf Schlittschuhen, Rentierschlitten-Rundfahrt, Schneemobil
//   node tests/vehicles.mjs        (Screenshots landen in ../screenshots)
// Wartezeiten laufen über die Spieluhr (simTime): im Software-Rendering schafft der Browser nur wenige Bilder/s.
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3990, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-v-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-16"}' });   // Rentierschlitten ab dem 16.12. (Schlittschuhe ab dem 4.12.) (Freischaltung)
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), getP = () => W(() => window.__advent.world.getPlayer());
  const game = async (sec) => { const t0 = await W(() => window.__advent.world.simTime()); await poll(async () => (await W(() => window.__advent.world.simTime())) - t0 >= sec, 600000); };
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const f = await W(() => window.__advent.world.features), pond = f.pond;
  const thing = (re) => f.things.find((t) => re.test(t.label));
  check('Modelle geladen (Schneemobil, Personenschlitten)', await W(() => !!document.querySelector('canvas')) && !errs.some((e) => /Modell/.test(e)));

  // --- Eisfischen
  { const fi = await W(() => window.__advent.world.fishInfo()), th = thing(/Eisfischen/);
    const ht = Math.max(0, Math.min(pond.len, (fi.hole.x - pond.x0) * pond.ax + (fi.hole.z - pond.z0) * pond.az)), hsd = Math.hypot(fi.hole.x - pond.x0 - pond.ax * ht, fi.hole.z - pond.z0 - pond.az * ht) - pond.r;   // Abstand zum Ufer (Stadionform)
    check('Eisloch liegt auf dem Teich', hsd < -0.6, 'Abstand zum Ufer ' + (-hsd).toFixed(2) + ' m');
    await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [th.x + 0.6, th.z]); await W(() => window.__advent.world.lookAtThing('Eisfisch', -0.5)); await game(0.3);
    check('Knopf „Eisfischen“ erscheint', await poll(async () => /Eisfischen/.test(await btn()), 15000));
    await p.keyboard.press('KeyE'); check('Angel ausgeworfen', await poll(() => W(() => window.__advent.world.fishInfo().on), 5000));
    await game(1.0); await shot('V1-eisfischen');
    await W(() => window.__advent.world.forceBite()); await poll(async () => (await W(() => window.__advent.world.fishInfo())).phase === 'bite', 60000);
    check('Biss: Knopf wechselt auf „einholen“', /einholen/.test(await btn()));
    await shot('V2-biss');
    await p.keyboard.press('KeyE'); await game(0.2);
    const toast = await p.locator('.toast, #toast').allInnerTexts().catch(() => []);
    { const fi2 = await W(() => window.__advent.world.fishInfo());
      check('Fang ist Gerümpel mit eigenem Modell, Emoji passt zum Eintrag', fi2.catches === 1 && !!fi2.lastId && fi2.catchIds.includes(fi2.lastId) && /🥾|👟|🩴|🥫|🍪|🥤|🍲|🫖|🛞|🚲|🎄/.test(toast.join(' ')), fi2.lastId + ' | ' + toast.join(' | ').slice(0, 100));
      check('Abgelegtes Modell trägt die Fang-id (Blender-Modell aus catch.glb)', fi2.pileNames.at(-1) === fi2.lastId && fi2.pileModels.at(-1) === true, fi2.pileNames.at(-1)); }
    await game(1.2); await shot('V3-fang');
    await W(() => window.__advent.world.forceBite()); await poll(async () => (await W(() => window.__advent.world.fishInfo())).phase === 'bite', 60000);
    await game(2.0); check('Zu langsam: Biss geht verloren', (await W(() => window.__advent.world.fishInfo())).phase === 'wait' && (await W(() => window.__advent.world.fishInfo())).catches === 1);
    await p.keyboard.down('KeyS'); await game(0.4); await p.keyboard.up('KeyS');
    check('Loslaufen legt die Angel weg', !(await W(() => window.__advent.world.fishInfo().on))); }

  // --- Rückwärtssalto
  { await W(() => window.__advent.world.startSkate()); await game(1.2);
    await p.keyboard.press('KeyQ'); await game(0.45); const midPitch = (await W(() => window.__advent.world.skateInfo())).flipA;
    await shot('V4-salto'); await game(0.8);
    const si = await W(() => window.__advent.world.skateInfo());
    check('Rückwärtssalto mit Q gestanden', si.flips === 1 && midPitch > 1 && midPitch < 5.5 && si.flipA === 0, 'Saltos: ' + si.flips + ', Kamera-Drehung mitten im Salto: ' + midPitch.toFixed(2) + ' rad');
    await W(() => window.__advent.world.stopSkate()); await game(0.2); }

  // --- Rentierschlitten
  { const th = thing(/Rentierschlitten/);
    check('Haltestelle am äußeren Ringweg', Math.abs(Math.hypot(th.x, th.z) - 27) < 3, Math.hypot(th.x, th.z).toFixed(1) + ' m vom Baum');
    // Rentiere streicheln (Schlitten steht an der Haltestelle): Knopf, Zähler, Nicken, Grunzen-Toast, 5. Mal = Sondermeldung
    { const pi = await W(() => window.__advent.world.petInfo()), pt = pi.things[0], hp = pi.pos[0];
      const dx = pt.x - hp[0], dz = pt.z - hp[2], L = Math.hypot(dx, dz);   // Blick aus ~1,5 m vom Kopf, von außen auf das Rentier
      await W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw), [hp[0] + dx / L * 1.5, hp[2] + dz / L * 1.5, Math.atan2(dx / L, dz / L)]); await game(0.3);
      check('Knopf „Komet streicheln“ erscheint', await poll(async () => /Komet streicheln/.test(await btn()), 15000));
      const c0 = (await W(() => window.__advent.world.petInfo())).count;
      await p.keyboard.press('KeyE');
      check('Streicheln zählt hoch', await poll(async () => (await W(() => window.__advent.world.petInfo())).count === c0 + 1, 3000));
      check('Toast nach dem Streicheln', await poll(async () => /Komet/.test(await W(() => document.getElementById('toast')?.textContent || '')), 3000));
      await shot('V6-streicheln');
      check('Kopf nickt', await poll(() => W(() => window.__advent.world.petInfo().nodding), 3000));
      await p.keyboard.press('KeyE'); await game(0.1);
      check('Während des Nickens ignoriert', (await W(() => window.__advent.world.petInfo())).count === c0 + 1);
      const hx = []; for (let k = 0; k < 4; k++) { hx.push((await W(() => window.__advent.world.petInfo())).heads[0]); await game(0.12); }
      check('Kopfbewegung (Nicken)', Math.max(...hx) - Math.min(...hx) > 0.05, hx.map((v) => v.toFixed(2)).join(' '));
      for (let k = 0; k < 4; k++) { await game(1.4); await p.keyboard.press('KeyE'); }   // Nicken vorbei, dann weiter streicheln
      check('Fünfmal gestreichelt: Sondermeldung', await poll(async () => /Fünfmal/.test(await W(() => document.getElementById('toast')?.textContent || '')), 3000) && (await W(() => window.__advent.world.petInfo())).count === c0 + 5);
      await game(1.4); }
    await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [th.x, th.z]); await W(() => window.__advent.world.lookAtThing('Rundfahrt', -0.1)); await game(0.3);
    check('Knopf „Rundfahrt“ erscheint', await poll(async () => /Rundfahrt/.test(await btn()), 15000));
    await p.keyboard.press('KeyE'); check('Fahrt startet', await poll(() => W(() => window.__advent.world.rideInfo().on), 5000));
    await game(3.0); const r1 = await W(() => window.__advent.world.rideInfo()), pl = await getP();
    check('Schlitten fährt auf dem Ringweg', r1.s > 3 && Math.abs(Math.hypot(r1.x, r1.z) - 27) < 1.2, 's=' + r1.s.toFixed(1) + ' m, r=' + Math.hypot(r1.x, r1.z).toFixed(1));
    check('Kamera sitzt im Schlitten', Math.hypot(pl.x - r1.x, pl.z - r1.z) < 1.2);
    check('Knopf „Aussteigen“ während der Fahrt', /Aussteigen/.test(await btn()));
    await shot('V5-schlittenfahrt');
    await W(() => window.__advent.world.rideSkipTo(window.__advent.world.rideInfo().len - 6)); await game(4.0);
    const r2 = await W(() => window.__advent.world.rideInfo()), p2 = await getP();
    check('Runde endet an der Haltestelle, man steigt aus', !r2.active && !r2.on && Math.hypot(p2.x - th.x, p2.z - th.z) < 2.5);
    await W(() => window.__advent.world.startRide()); await game(1.5); await p.keyboard.press('Escape'); await game(0.3);
    const r3 = await W(() => window.__advent.world.rideInfo()); check('Esc: aussteigen, Schlitten fährt leer weiter', !r3.on && r3.active);
    await W(() => window.__advent.world.rideSkipTo(window.__advent.world.rideInfo().len)); await game(0.3); }

  // --- Schneemobil
  { const s0 = await W(() => window.__advent.world.smInfo());
    const rocks = await W(() => window.__advent.world.rockSpots()), rd = Math.min(...rocks.map((c) => Math.hypot(c.x - s0.x, c.z - s0.z) - c.r));
    check('Parkplatz hält Abstand zu Felsen und Stümpfen (>= 2.5 m)', rocks.length > 10 && rd >= 2.5, rocks.length + ' Brocken, Abstand ' + rd.toFixed(2) + ' m');
    check('Im Stand keine Spuren', (await W(() => window.__advent.world.smTracks())) === 0);
    await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [s0.x + Math.cos(s0.h) * 1.8, s0.z - Math.sin(s0.h) * 1.8]); await W(() => window.__advent.world.lookAtThing('Schneemobil')); await game(0.3);
    await shot('V6-schneemobil-geparkt');
    check('Knopf „Schneemobil fahren“ erscheint', await poll(async () => /Schneemobil/.test(await btn()), 15000));
    await p.keyboard.press('KeyE'); check('Aufgestiegen', await poll(() => W(() => window.__advent.world.smInfo().on), 5000));
    await p.keyboard.down('KeyW'); await game(2.0); await p.keyboard.up('KeyW');
    const s1 = await W(() => window.__advent.world.smInfo()), moved = Math.hypot(s1.x - s0.x, s1.z - s0.z), along = (s1.x - s0.x) * Math.sin(s0.h) + (s1.z - s0.z) * Math.cos(s0.h);
    check('W gibt Gas (fährt vorwärts)', along > 4 && s1.v > 5, moved.toFixed(1) + ' m, ' + s1.v.toFixed(1) + ' m/s');
    const t1 = await W(() => window.__advent.world.smTracks());
    check('Beim Fahren entstehen Spuren', t1 >= moved / 0.35 - 3 && t1 > 8, t1 + ' Segmente auf ' + moved.toFixed(1) + ' m');
    await shot('V7-schneemobil-fahrt');
    await p.keyboard.down('KeyW'); await p.keyboard.down('KeyD'); await game(1.0); await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW');
    const s2 = await W(() => window.__advent.world.smInfo()); let dh = s2.h - s1.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    check('D lenkt nach rechts', dh < -0.4, 'Kursänderung ' + dh.toFixed(2) + ' rad');
    check('Knopf „Absteigen“ während der Fahrt', /Absteigen/.test(await btn()));
    await p.keyboard.down('KeyS'); await game(2.5); await p.keyboard.up('KeyS');
    await p.keyboard.press('KeyE'); await game(0.3);
    check('Spuren auch bei Rückwärtsfahrt', (await W(() => window.__advent.world.smTracks())) > t1 + 3);
    const s3 = await W(() => window.__advent.world.smInfo()), p3 = await getP();
    check('Abgestiegen, Schneemobil bleibt am neuen Ort stehen', !s3.on && Math.hypot(s3.x - s0.x, s3.z - s0.z) > 4 && Math.hypot(s3.thing.x - s3.x, s3.thing.z - s3.z) < 0.1 && Math.hypot(p3.x - s3.x, p3.z - s3.z) < 2.5);
    // gegen ein Haus fahren: man kommt nicht hinein, sondern wird gebremst
    const h = await W(() => window.__advent.world.houseInfo(1)), d = Math.hypot(h.x, h.z), ox = h.x / d, oz = h.z / d;
    await W(([x, z, hh]) => window.__advent.world.smPlace(x, z, hh), [h.x - ox * 8, h.z - oz * 8, Math.atan2(ox, oz)]);
    await W(() => window.__advent.world.enterSnowmobile()); await p.keyboard.down('KeyW'); await game(3.0); await p.keyboard.up('KeyW');
    const s4 = await W(() => window.__advent.world.smInfo()), dh4 = Math.hypot(s4.x - h.x, s4.z - h.z);
    check('Haus hält das Schneemobil auf', dh4 > 1.6 && s4.v < 6, 'Abstand zur Hausmitte ' + dh4.toFixed(2) + ' m, ' + s4.v.toFixed(1) + ' m/s');
    await shot('V8-schneemobil-haus'); await W(() => window.__advent.world.exitSnowmobile(true));
  }
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
