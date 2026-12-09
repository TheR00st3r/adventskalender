// Mitmachen am Nordpol: Goldenes Buch, Postamt (Abstempeln bleibt gemerkt), Geschenke packen (Fehlgriff, fünf Päckchen, Bestzeit),
// Mitfliegen im Schlitten (Einladung, Runde übers Dorf, Päckchen abwerfen, Landung, Abbruch), Sticker, keine Fehler.
//   node tests/npfun.mjs        (Screenshots landen in ../screenshots, Präfix NPF)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { GL } from './gl.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3975, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-npf-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-24' }) });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 680 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/401|preload/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500);
  const W = (fn, a) => p.evaluate(fn, a);
  const np = () => W(() => window.__advent.world.npInfo()), act = (k, v) => W(([k, v]) => window.__advent.world.npAct(k, v), [k, v]);
  const shot = (n) => p.screenshot({ path: path.join(shots, 'NPF-' + n + '.png') });
  const at = async (x, z, tx, tz, pitch = -0.1) => { await act('at', { x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch }); await sleep(900); };
  const label = async () => (await np()).prompt || '';
  const album = () => W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')));
  await W(() => fetch('/api/wishes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'Ein Winter mit viel Schnee und Kakao.' }) }).then((r) => r.json()));
  await W(() => window.__advent.world.setMode('walk')); await act('ensure'); await sleep(2500); await act('enter'); await sleep(1500);

  // ---- Goldenes Buch ----
  await at(-2.9, -0.9, -2.9, -2.6, -0.35); check('Buch: Knopf am Pult', /Goldene Buch/.test(await label()), await label());
  await p.locator('#interact').click(); await sleep(1200); await shot('buch');
  check('Buch: Seite mit Eintrag und Widmung', await p.locator('.gold-book li').count() >= 1 && await p.locator('.gold-ded').count() === 1);
  await p.locator('#modal-close').click(); await sleep(400);

  // ---- Postamt ----
  await at(7.4, 17.8, 10.5, 17.4, -0.2); check('Postamt: Knopf am Schalter', /Postamt/.test(await label()), await label()); check('Postamt: Brief liegt auf dem Schalter', (await np()).letters === 1);
  await p.locator('#interact').click(); await sleep(1500); check('Postamt: Brief wird gezeigt', /viel Schnee/.test(await p.locator('#modal-body').innerText()));
  await p.locator('#modal-body .post-foot button').first().click(); await sleep(900); await shot('post');
  await p.locator('#modal-close').click(); await sleep(300); await p.locator('#interact').click(); await sleep(1200);
  check('Postamt: Stempel bleibt gemerkt', await p.locator('.postmark').count() === 1 && await p.locator('.post-foot button').count() === 0);
  await p.locator('#modal-close').click(); await sleep(400);

  // ---- Geschenke packen ----
  await at(3.9, -22, 3.9, -24, -0.4); check('Packtisch: Knopf', /packen/.test(await label()), await label());
  await p.locator('#interact').click(); await sleep(1600); check('Packen läuft, nur der Wunschzettel zu sehen', (await np()).pack.on && await p.locator('#np-pack .pk-card').isVisible() && await p.locator('#np-pack button').count() === 1);
  const aimAt = async (i) => { await act('packLook', i); await sleep(350); };
  for (let n = 0; n < 5; n++) {
    const o = (await np()).pack.order;
    if (n === 0) {
      await aimAt((o.toy + 1) % 4); check('Anvisieren zeigt den Knopf', /nehmen/.test(await label()), await label()); await shot('packen');
      await p.keyboard.press('KeyE'); await sleep(300); check('Fehlgriff zählt', (await np()).pack.mistakes === 1);
      const at2 = (await act('packScreen'))[o.toy]; await p.mouse.click(at2[0], at2[1]); await sleep(500); check('Antippen im Regal nimmt das Spielzeug', (await np()).pack.step === 'paper', (await np()).pack.step);
    } else { await aimAt(o.toy); await p.keyboard.press('KeyE'); await sleep(500); }
    await aimAt(o.paper); if (n === 0) await shot('packen-papier'); await p.locator('#interact').click(); await sleep(700);
    await aimAt(o.ribbon); if (n === 0) await shot('packen-band'); await p.keyboard.press('KeyE'); await sleep(600);
    await aimAt(0); if (n === 0) await shot('packen-schleife');
    for (let k = 0; k < 3; k++) { await p.keyboard.press('KeyE'); await sleep(250); }
    await sleep(2100);
  }
  const k = (await np()).pack; check('Fünf Päckchen gepackt, Bedienfeld weg', !k.on && k.done === 1 && await p.locator('#np-pack').isHidden(), JSON.stringify({ on: k.on, n: k.n, done: k.done }));

  // ---- Mitfliegen ----
  await at(1.9, 0.8, 1.9, -1.7, 0); await act('talk'); await sleep(600); await p.keyboard.press('Escape'); await sleep(4500); await act('closeCard');
  for (let i = 0; i < 40; i++) { if ((await np()).sleigh === 'ready') break; await sleep(2000); }
  await sleep(1500); await at(18.2, -3.4, 21, -6, -0.2); check('Schlitten: Einladung zum Mitfliegen', /mitfliegen/.test(await label()), await label());
  await p.locator('#interact').click(); await sleep(2600); check('Abgehoben', (await np()).flight.on); await act('rideSkip', 23);
  await p.waitForFunction(() => window.__advent.world.npInfo().flight.phase === 'dorf', null, { timeout: 60000 }); await sleep(3000);
  check('Über dem Dorf: Knopf zum Abwerfen', /abwerfen/.test(await label()), await label());
  await p.keyboard.press('KeyE'); await sleep(1500); check('Päckchen abgeworfen', (await np()).flight.drops === 1); await shot('flug');
  await act('rideSkip', 29); await p.waitForFunction(() => window.__advent.world.npInfo().flight.phase === 'home', null, { timeout: 60000 }); await act('rideSkip', 15);
  await p.waitForFunction(() => !window.__advent.world.npInfo().flight.on, null, { timeout: 60000 }); await sleep(800);
  const i = await np(); check('Gelandet: Schlitten geparkt, Weihnachtsmann am Pfahl', i.sleigh === 'parked' && i.santa === 'wait', i.sleigh + ' ' + i.santa);
  await at(18.2, -3.4, 21, -6, -0.2); await p.locator('#interact').click(); await sleep(3000); await p.keyboard.press('Escape'); await sleep(500);
  const j = await np(); check('Esc bricht den Flug ab', !j.flight.on && j.sleigh === 'parked', j.sleigh);

  const a = await album(); check('Sticker: Buch, Stempel, Packen, Flug', ['gold', 'stamp', 'packer', 'flyer'].every((s) => a.includes(s)), a.join());
  check('Keine JS-Fehler', !errs.length, errs.slice(0, 4).join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
