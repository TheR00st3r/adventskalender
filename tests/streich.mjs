// Nordpol wie in der Serie: Rudolph, Elfenkräfte, Elfenflug mit Trixi, die Folge „Grantelbarts Streich“ von Anfang bis Ende
// (ohne Abkürzung: alle Schritte mit Blick und E bzw. G) und der Weihnachtsmann auf seinem Thron.
//   node tests/streich.mjs        (Screenshots landen in ../screenshots, Präfix ST)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { GL } from './gl.mjs';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3976, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-st-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-24' }) });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

const b = zeitraffer(await chromium.launch({ args: GL }));
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 680 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/401|preload/.test(m.text())) errs.push(m.text()); });
  const W = (fn, a) => p.evaluate(fn, a);
  const np = () => W(() => window.__advent.world.npInfo()), act = (k, v) => W(([k, v]) => window.__advent.world.npAct(k, v), [k, v]);
  const shot = (n) => p.screenshot({ path: path.join(shots, 'ST-' + n + '.png') });
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200); await W(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); }); await act('ensure'); await sleep(2500); await act('enter'); await sleep(1800); };
  const at = async (x, z, tx, tz, pitch = -0.1) => { await act('at', { x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch }); await sleep(700); };
  const poll = raffen(async (fn, ms) => { for (let t = 0; t < ms; t += 300) { if (await fn()) return true; await sleep(300); } return false; });
  const label = async () => (await np()).prompt || '';
  const elf = async (n) => (await np()).cast.find((c) => c.name === n);
  // vor eine Figur stellen (von der freien Seite) und sie anschauen
  const face = async (x, z, dx, dz, pitch = -0.12) => { await at(x + dx, z + dz, x, z, pitch); };
  const press = async () => { await p.keyboard.press('KeyE'); await sleep(600); };
  const faceElf = async (n, dx, dz) => { let c = await elf(n); await face(c.x, c.z, dx, dz); c = await elf(n); await face(c.x, c.z, dx, dz); };

  await load();
  check('Beim ersten Besuch: Weihnachtsmann am Pfahl, nicht auf dem Thron', !(await np()).throne);
  check('Folge hat noch nicht begonnen', (await np()).quest.step === 'aus');

  // ---- Rudolph ----
  await at(27.1, -4.3, 27.1, -6, 0.05); check('Rudolph vorn am Schlitten: Knopf', /Rudolph/.test(await label()), await label()); await press(); await shot('rudolph');
  check('Rudolph antwortet', await poll(async () => /Rudolph/.test(await W(() => document.getElementById('bubbles')?.textContent || '')), 4000));

  // ---- Elfenkräfte ----
  await faceElf('Jordi', -0.4, 1.9); check('Jordi ansprechen', /Jordi ansprechen/.test(await label()), await label()); await press();
  await faceElf('Jordi', -0.4, 1.9); check('Danach: „Verwandle dich!“', /Verwandle/.test(await label()), await label()); await press(); await sleep(600); await shot('jordi-tier');
  check('Jordi ist ein Tier', (await elf('Jordi')).power === 'penguin', JSON.stringify(await elf('Jordi')));
  check('… und wird wieder ein Elf', await poll(async () => !(await elf('Jordi')).power, 40000));
  await faceElf('Gilfi', 0.9, 1.7); await press(); await faceElf('Gilfi', 0.9, 1.7); check('Gilfi: „Lass was schweben!“', /schweben/.test(await label()), await label()); await press(); await sleep(1300); await shot('gilfi-schweben');
  check('Päckchen schweben', (await elf('Gilfi')).power === 'float');

  // ---- Elfenflug ----
  await at(8.4, -3.9, 8.4, -5.4, -0.35); check('Funkelkreis: „Mit Trixi um die Kuppel fliegen“', /Trixi um die Kuppel/.test(await label()), await label()); await press();
  check('Elfenflug läuft', (await np()).trixi.on); await act('simulate', { sec: 7 }); await sleep(600); await shot('flug-1'); check('Hoch in der Luft', (await np()).trixi.y > 10, JSON.stringify((await np()).trixi));
  await act('simulate', { sec: 8 }); await sleep(600); await shot('flug-2'); await act('simulate', { sec: 5 }); await sleep(600); await shot('flug-3');
  await act('simulate', { sec: 14 }); await sleep(500); { const i = await np(); check('Wieder gelandet am Funkelkreis', !i.trixi.on && i.pos.y < 2 && Math.hypot(i.pos.x - 8.4, i.pos.z + 3.9) < 1, JSON.stringify(i.pos)); }
  await at(8.4, -3.9, 8.4, -5.4, -0.35); await press(); await sleep(800); await p.keyboard.press('Escape'); await sleep(250); check('Esc: weiches Hinabschweben', (await np()).trixi.landing); await p.waitForFunction(() => !window.__advent.world.npInfo().trixi.on, null, { timeout: 60000 });

  // ---- Grantelbarts Hütte (immer da) ----
  await at(36.2, 5.4, 39, 4.9, 0.05); check('Grantelbart ansprechbar', /Grantelbart/.test(await label()), await label()); await sleep(300); await shot('grantelbart');

  // ---- Die Folge ----
  await act('give'); await act('streich', 'start'); await sleep(1500);
  { const i = await np(); check('Streich beginnt: Grantelbart flieht', i.quest.step === 'trixi' && i.quest.escaping, JSON.stringify(i.quest)); check('Schlitten wartet mit dem Weihnachtsmann', i.sleigh === 'ready' && i.santa === 'seated', i.sleigh + ' ' + i.santa); }
  await at(24, 4, 24, -2, 0); await sleep(800); await shot('flucht');
  await act('wait', 12); await act('animals', 30); await sleep(500); check('Der Schlitten startet nicht ohne Wunschzettel', (await np()).sleigh === 'ready');
  check('Anzeige führt zu Trixi', /Trixi/.test((await np()).hud || ''), (await np()).hud);
  await faceElf('Trixi', -0.7, 1.7); check('Trixi: „um Hilfe bitten“', /❗ Trixi/.test(await label()), await label()); await press();
  check('Schritt: Spuren folgen', (await np()).quest.step === 'briefe'); await at(15.5, 1.5, 6, 6, -0.5); await shot('spuren');
  { const L = (await np()).quest.letters; let ok = 0;
    for (const [x, z] of L) { const q = await act('collideAt', { x, z: z + 1.3 }); await at(q.x, q.z, x, z, -0.45); if (/Wunschzettel aufheben/.test(await label())) { await press(); ok++; } else console.log('   Zettel nicht erreichbar', x, z, await label()); }
    check('Alle sechs Zettel erreichbar und aufgehoben', ok === 6 && (await np()).quest.step === 'gilfi', ok + ' ' + (await np()).quest.step); }
  { const S = (await np()).quest.spots; const bad = [];
    for (const [x, z] of S) { const q = await act('collideAt', { x, z: z + 1.9 }); if (Math.hypot(q.x - x, q.z - z) > 2.3) bad.push([x, z, q]); }
    check('Alle Verstecke sind erreichbar', !bad.length, JSON.stringify(bad)); }
  await faceElf('Gilfi', 0.9, 1.7); await press(); check('Schritt: Gugor suchen', (await np()).quest.step === 'gugor', (await np()).quest.step);
  for (let k = 0; k < 3; k++) {
    const [x, z] = (await np()).quest.spot, q = await act('collideAt', { x: x - Math.sign(x) * 0.4, z: z + 1.9 }); await at(q.x, q.z, x, z, -0.2);
    if (k === 0) await shot('versteck');
    check('Versteck ' + (k + 1) + ': nachsehen', /nachsehen/.test(await label()), await label()); await press(); await act('wait', 5); await sleep(400);
  }
  check('Gugor dreimal gefunden → Jordi', (await np()).quest.step === 'jordi', JSON.stringify((await np()).quest));
  await faceElf('Jordi', -0.4, 1.9); await press(); check('Schritt: Glöckchen läuten', (await np()).quest.step === 'glocke', (await np()).quest.step);
  await at(-3, 8, 20, 5, 0); await p.keyboard.press('KeyG'); await sleep(900); check('Fern von der Hütte zählt das Läuten nicht', (await np()).quest.rings === 0);
  await at(34.6, 5.2, 39, 4.9, 0.05); await sleep(1200); await shot('rocken');
  for (let k = 0; k < 3; k++) { await p.keyboard.press('KeyG'); await sleep(1000); if (k === 1) await shot('ohren'); }
  await act('wait', 7); await sleep(500); check('Grantelbart gibt auf, der Sack liegt da', (await np()).quest.step === 'sack' && !(await np()).quest.boss.visible, JSON.stringify((await np()).quest));
  await at(36.7, 5.3, 38.4, 5.2, -0.35); await shot('sack'); check('Sack nehmen', /sack nehmen/i.test(await label()), await label()); await press();
  await at(19.5, -2.6, 19, -6, -0.05); check('Am Schlitten: Wunschzettel geben', /Wunschzettel geben/.test(await label()), await label()); await press(); await sleep(900); await shot('gerettet');
  { const i = await np(); check('Weihnachten gerettet', i.quest.step === 'fertig' && i.quest.done === 1, JSON.stringify(i.quest)); }
  await at(19.5, -2.6, 19, -6, -0.05); check('Jetzt darf man mitfliegen', /mitfliegen/.test(await label()), await label());
  check('Sticker „Weihnachten gerettet“', (await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')))).includes('hero'));
  await at(39.2, 10.4, 39.2, 8.6, -0.35); check('Bei Gugor: Folge wiederholen', /Streich/.test(await label()), await label());

  // ---- Wiederkommen: Thron; Folge noch offen -> Trixi bittet um Hilfe ----
  await W(() => { localStorage.setItem('nordpol', JSON.stringify({ cer: true, visits: 1 })); localStorage.removeItem('npstreich'); }); await load();
  check('Wiederkommen: Weihnachtsmann auf dem Thron', (await np()).throne && (await np()).santa === 'wait');
  await at(-2.6, -16.9, -3.7, -19.3, 0); check('Am Thron plaudern', /plaudern/.test(await label()), await label()); await sleep(500); await shot('thron');
  await faceElf('Trixi', -0.7, 1.7); check('Trixi bittet um Hilfe', /❗ Trixi/.test(await label()), await label()); await press();
  { const i = await np(); check('Folge startet über Trixi, der Weihnachtsmann sitzt im Schlitten', i.quest.step === 'trixi' && i.santa === 'seated' && !i.throne, i.quest.step + ' ' + i.santa); }
  await load(); { const i = await np(); check('Nach dem Neuladen: Stand gemerkt', i.quest.step === 'trixi' && i.sleigh === 'ready', i.quest.step + ' ' + i.sleigh); }
  check('Keine JavaScript-Fehler', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { check('Ausnahme', false, e.stack || e.message); }
await b.close(); srv.kill();
console.log(fails ? fails + ' fehlgeschlagen' : 'alles bestanden'); process.exit(fails ? 1 : 0);
