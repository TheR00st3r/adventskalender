// Grüße aus dem Norden: Erscheinen nach Datum (jeden zweiten Tag ab dem 4.12.), Trixi / Balbo / Grantelbart finden und lesen, der Reihe nach
// nachholen, gemerkt nach Neuladen, Briefkasten, Karte, Sticker.
//   node tests/gruss.mjs        (Screenshots landen in ../screenshots, Präfix GR)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { GL } from './gl.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3961, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-gr-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const setDate = (date) => fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date }) });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 680 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/401|preload/.test(m.text())) errs.push(m.text()); });
  const W = (fn, a) => p.evaluate(fn, a);
  const info = () => W(() => window.__advent.world.greetInfo());
  const shot = (n) => p.screenshot({ path: path.join(shots, 'GR-' + n + '.png') });
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200); await W(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); }); await sleep(600); };
  const visit = async (dist = 2.1, pitch = -0.12) => { const g = await info(); const r = Math.hypot(g.x, g.z); await W(([x, z, tx, tz, pt]) => window.__advent.world.setPlayer(x, z, Math.atan2(-(tx - x), -(tz - z)), pt), [g.x * (1 - dist / r), g.z * (1 - dist / r), g.x, g.z, pitch]); await sleep(900); };
  const label = () => W(() => { const e = document.getElementById('interact'); return e.hidden ? '' : e.textContent; });
  const modal = () => W(() => (document.getElementById('modal').hidden ? '' : document.getElementById('modal-title').textContent + ' | ' + document.getElementById('modal-body').innerText));
  const close = async () => { await p.locator('#modal-close').click(); await sleep(400); };

  await setDate('2026-12-03'); await load();
  check('Vor dem 4.12.: noch kein Gruß', (await info()).i === null, JSON.stringify(await info()));

  await setDate('2026-12-04'); await load();
  check('4.12.: Trixi ist da', (await info()).who === 'trixi', JSON.stringify(await info()));
  check('Meldung: im Dorf funkelt etwas', /funkelt/.test(await W(() => document.getElementById('toast').textContent)), await W(() => document.getElementById('toast').textContent));
  await visit(6.5, -0.02); await shot('trixi-fern'); await visit(); await shot('trixi');
  check('Trixi: Knopf', /Trixi winkt/.test(await label()), await label()); await p.keyboard.press('KeyE'); await sleep(800); await shot('brief');
  check('Brief wird gezeigt', /Nachricht von Trixi/.test(await modal()) && /Dorf alles leuchtet/.test(await modal()), (await modal()).slice(0, 80)); await close();
  check('Gelesen und gemerkt, am 4.12. kein zweiter', (await info()).n === 1 && (await info()).i === null);
  check('Sticker „Post vom Nordpol“', (await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')))).includes('gruss'));
  await W(() => window.__advent.world.greetSkip()); check('Auch nach der Wartezeit nichts Neues', (await info()).i === null);

  // ---- ein paar Tage nicht da gewesen: der Reihe nach nachholen ----
  await setDate('2026-12-08'); await load();
  check('8.12.: zuerst Balbos Zettel (vom 6.)', (await info()).i === 1 && (await info()).who === 'balbo', JSON.stringify(await info()));
  await visit(7, -0.2); await shot('balbo-fern'); await visit(2.1, -0.45); await shot('balbo');
  check('Balbo: Knopf', /Balbos Zettel/.test(await label()), await label()); await p.keyboard.press('KeyE'); await sleep(600); check('Balbos Brief', /Plätzchen/.test(await modal())); await close();
  check('Der nächste kommt nicht sofort', (await info()).i === null && (await info()).wait > 5, JSON.stringify(await info()));
  await W(() => window.__advent.world.greetSkip()); check('Danach Grantelbart (vom 8.)', (await info()).who === 'grantel', JSON.stringify(await info()));
  await visit(6, -0.05); await shot('grantel-fern'); await visit(2.1, -0.15); await shot('grantel');
  check('Grantelbart: Knopf', /mürrische/.test(await label()), await label()); await p.keyboard.press('KeyE'); await sleep(600); await shot('grantel-brief'); check('Grantelbarts Nachricht', /Gebimmel/.test(await modal())); await close();
  await W(() => window.__advent.world.greetSkip()); check('Dann ist für heute Schluss', (await info()).i === null && (await info()).n === 3);

  // ---- Neuladen, Server-Zähler, Briefkasten ----
  await W(() => localStorage.removeItem('npgruss')); await load();
  check('Auch ohne Gerätespeicher gemerkt (Server)', (await info()).n === 3 && (await info()).i === null, JSON.stringify(await info()));
  await W(() => window.__advent.onThing('mailbox-open')); await sleep(900);
  check('Briefkasten zeigt die gelesenen Grüße', /Grüße aus dem Norden/.test(await modal()) && await p.locator('.north-letter').count() === 3, String(await p.locator('.north-letter').count())); await close();

  // ---- alle erreichbar bis Heiligabend ----
  await setDate('2026-12-24'); await load();
  let bad = [], seen = 3;
  while (seen < 10) {
    const g = await info(); if (g.i === null) { await W(() => window.__advent.world.greetSkip()); if ((await info()).i === null) break; continue; }
    await visit(2.1, g.who === 'balbo' ? -0.45 : -0.12); if (!(await label()).includes(g.label.slice(3, 12))) bad.push([g.i, g.who, g.x, g.z, await label()]);
    if (g.i < 6) await shot('ort-' + g.i);
    await W(() => window.__advent.world.interact()); await sleep(400); await close(); seen++;
  }
  check('Alle zehn Fundorte erreichbar', seen === 10 && !bad.length && (await info()).n === 10, seen + ' ' + JSON.stringify(bad));
  check('Sticker „Alle zehn Grüße“', (await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')))).includes('grussalle'));
  check('Keine JavaScript-Fehler', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { check('Ausnahme', false, e.stack || e.message); }
await b.close(); srv.kill();
console.log(fails ? fails + ' fehlgeschlagen' : 'alles bestanden'); process.exit(fails ? 1 : 0);
