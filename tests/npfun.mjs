// Mitmachen am Nordpol: Goldenes Buch, Postamt (Abstempeln bleibt gemerkt), Geschenke packen (Fehlgriff, fünf Päckchen, Bestzeit),
// Mitfliegen im Schlitten (Einladung, Runde übers Dorf, Päckchen abwerfen, Landung, Abbruch), Sticker, keine Fehler.
//   node tests/npfun.mjs        (Screenshots landen in ../screenshots, Präfix NPF)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { GL } from './gl.mjs';
import { sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3975, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-npf-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-24' }) });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

const b = zeitraffer(await chromium.launch({ args: GL }));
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
  for (let i = 0; i < 40; i++) { if ((await np()).quest.step === 'trixi') break; await sleep(2000); }
  await act('streich', 'fertig');   // vor dem Start kommt Grantelbarts Streich (prüft streich.mjs)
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

  // Glasschiebetür der Werkstatt
  { const door = async () => (await np()).land.door;
    const closed = async () => { for (let i = 0; i < 60; i++) { if ((await door()).k < 0.05) return true; await sleep(500); } return false; };   // Wichtel laufen auch hindurch
    await at(0, -2.5, 0, -27, 0.05); check('Schiebetür: aus der Ferne zu', await closed(), JSON.stringify(await door())); await shot('tuer-zu');
    await at(0, -11.4, 0, -27, 0.08); await sleep(1800); check('Schiebetür: öffnet beim Näherkommen', (await door()).k > 0.95, JSON.stringify(await door())); await shot('tuer-offen');
    await at(0, -2.5, 0, -27, 0); check('Schiebetür: schließt wieder', await closed(), JSON.stringify(await door())); }
  // Figuren aus der Serie
  for (const name of ['Trixi', 'Jordi', 'Gilfi', 'Balbo']) {
    const off = name === 'Jordi' ? [-0.4, 1.9] : name === 'Balbo' ? [0, 2.2] : [0, 1.8];
    let ok = false, text = '';
    for (let k = 0; k < 4 && !ok; k++) { const c = (await np()).cast.find((c) => c.name === name); await at(c.x + off[0], c.z + off[1], c.x, c.z, -0.1); await sleep(500); text = await label(); ok = text.includes(name); }
    await p.keyboard.press('KeyE'); await sleep(300);
    check(name + ': ansprechbar', ok && (await np()).cast.find((c) => c.name === name).talks > 0, text);
  }
  // Springen: Leertaste hebt ab und man landet wieder
  await at(0, 20, 0, 0, 0); await sleep(400); { const y = (await np()).pos.y; await p.keyboard.press('Space'); await sleep(300); const up = (await np()).pos.y; await sleep(1300); const down = (await np()).pos.y; check('Springen am Nordpol', up > y + 0.4 && Math.abs(down - y) < 0.15, [y, up, down].map((v) => v.toFixed(2)).join(' ')); }
  // Große Rutsche: mit dem Korblift hinauf, hinunter und durch den Geschenkkasten
  await at(-9.4, -10.7, -10.2, -12.6, 0.05); await sleep(700); check('Rutsche: Knopf am Korblift', /Korblift/.test(await label()), await label());
  await p.keyboard.press('KeyE'); await sleep(600); check('Rutsche gestartet', (await np()).slide.on);
  await p.waitForFunction(() => window.__advent.world.npInfo().slide.phase === 'lift', null, { timeout: 60000 }); await sleep(2500);
  { const i = await np(); check('Korblift: es geht hinauf', i.slide.phase === 'lift' && i.pos.y > 3.5 && i.slide.lift.ridden, JSON.stringify(i.pos)); check('Korblift: beim ersten Mal kein Überspringen', !/nach oben/.test(await label()), await label()); await shot('korblift'); }
  await act('simulate', { sec: 14.4 }); await p.waitForFunction(() => window.__advent.world.npInfo().slide.phase === 'ride', null, { timeout: 60000 }); await sleep(1500);
  { const s = (await np()).slide; check('Rutsche: es geht bergab', s.s > 4 && s.v > 4, JSON.stringify(s)); }
  await p.keyboard.down('KeyA'); await sleep(900); await p.keyboard.up('KeyA'); check('Rutsche: lenken', (await np()).slide.x < -0.2, String((await np()).slide.x)); await shot('rutsche');
  await act('simulate', { sec: 60 }); await p.waitForFunction(() => !window.__advent.world.npInfo().slide.on, null, { timeout: 60000 }); await sleep(500);
  { const i = await np(); check('Rutsche: unten vor dem Geschenkkasten', Math.hypot(i.pos.x + 13.2, i.pos.z + 12.3) < 0.5 && i.pos.y < 2.2, JSON.stringify(i.pos)); }
  // ohne Ladebild; der andere Korb steht jetzt unten, und auch das Abbrechen ist ein Flug statt ein Sprung
  check('Rutsche: keine Überblendung', await p.evaluate(() => document.getElementById('np-fade').hidden));
  const side = (await np()).slide.lift.side; await at(-9.4, -10.7, -10.2, -12.6, 0.05); await sleep(700); await p.keyboard.press('KeyE'); await sleep(300); await act('simulate', { sec: 7 });
  { const i = await np(); check('Korblift: der andere Korb fährt wieder hinauf', i.slide.phase === 'lift' && i.slide.lift.side === -side && i.pos.y > 8, JSON.stringify(i.slide.lift)); check('Korblift: ab dem zweiten Mal Knopf zum Überspringen', /nach oben/.test(await label()), await label()); await shot('rutsche-hinauf'); }
  await p.keyboard.press('KeyE'); await sleep(300); { const i = await np(); check('Korblift: übersprungen', i.slide.phase !== 'lift' && !i.slide.lift.ridden, i.slide.phase); }
  await p.waitForFunction(() => window.__advent.world.npInfo().slide.phase === 'ride', null, { timeout: 60000 }); await sleep(1200); await p.keyboard.press('Escape'); await sleep(250);
  { const i = await np(); check('Esc: man schwebt zurück statt zu springen', i.slide.on && i.slide.phase === 'out' && i.pos.y > 3, i.slide.phase + ' ' + JSON.stringify(i.pos)); }
  await p.waitForFunction(() => !window.__advent.world.npInfo().slide.on, null, { timeout: 60000 }); await sleep(400);
  { const i = await np(); check('Esc bricht die Rutschfahrt ab', !i.slide.on && i.pos.y < 2.2, JSON.stringify(i.pos)); }

  const a = await album(); check('Sticker: Buch, Stempel, Packen, Flug', ['gold', 'stamp', 'packer', 'flyer'].every((s) => a.includes(s)), a.join());
  check('Keine JS-Fehler', !errs.length, errs.slice(0, 4).join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
