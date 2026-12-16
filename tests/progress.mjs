// Testet den Fortschritt aus dem Dorf (API, Dorf, Adminpanel):  node tests/progress.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3993, BASE = `http://localhost:${PORT}`, TOKEN = 'geheim-test-123', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-progress-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const api = (m, p, body, tok) => fetch(BASE + p, { method: m, headers: { ...(tok ? { 'x-admin-token': tok } : {}), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const send = (body, tok) => api('POST', '/api/progress', body, tok);
const get = async () => (await api('GET', '/api/admin/progress', undefined, TOKEN)).json();
let b;
try {
  check('Fortschritt lesen ohne Token → 401', (await api('GET', '/api/admin/progress')).status === 401);
  for (const [n, body] of [['Stern 7', { type: 'star', i: 7 }], ['Schneemann 4', { type: 'snowman', stage: 4 }], ['unbekannte Aktion', { type: 'event', id: 'xx' }], ['__proto__', { type: 'event', id: '__proto__' }], ['null', null]]) check('Ungültig → 400: ' + n, (await send(body)).status === 400);
  await send({ type: 'event', id: 'heart' }); await send({ type: 'event', id: 'snowhit' }); await send({ type: 'event', id: 'snowhit' }); await send({ type: 'event', id: 'snowking' });
  let pr = await get();
  check('Jede Aktion hat ihren eigenen Zähler', pr.events.heart.count === 1 && pr.events.snowhit.count === 2 && pr.events.snowking.count === 1 && !pr.events.cocoa);
  await send({ type: 'event', id: 'cocoa' }, TOKEN); await send({ type: 'star', i: 2 }, TOKEN);
  pr = await get(); check('Admin-Besuch zählt nicht', !pr.events.cocoa && !pr.stars[2]);
  await send({ type: 'snowman', stage: 2 }); await send({ type: 'snowman', stage: 1 });
  check('Schneemann geht nur aufwärts', (await get()).snowman.stage === 2);
  await api('POST', '/api/admin/reset', {}, TOKEN); pr = await get();
  check('Reset leert alles', !Object.keys(pr.events).length && !Object.keys(pr.stars).length && pr.snowman.stage === 0);

  // ---- Dorf
  b = await chromium.launch({ args: GL });
  const ctx = await b.newContext({ viewport: { width: 900, height: 650 } }), p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  const boot = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 90000 }); await sleep(800); };
  await boot();
  await p.evaluate(() => { localStorage.setItem('stars', '[0,4]'); localStorage.setItem('snowman', '1'); });
  await boot(); pr = await get();
  check('Früher Gefundenes wird nachgemeldet', !!pr.stars[0] && !!pr.stars[4] && pr.snowman.stage === 1, JSON.stringify(pr.stars));
  await send({ type: 'star', i: 6 }); await boot();
  check('Serverstand erscheint im Dorf', await p.evaluate(() => window.__advent.world.getProgress().stars.includes(6)));
  await p.evaluate(() => { window.__advent.world.setMode('walk'); window.__advent.world.angel(); });
  await sleep(1500); pr = await get();
  check('Schneeengel aus dem Dorf wird gezählt', pr.events.angel?.count === 1, JSON.stringify(pr.events));

  // ---- Neue Aktivitäten: Ereignis über den echten Dorf-Weg auslösen → Zähler beim Server
  const fire = [['race-end', { rank: 2, total: 90, pen: 0, record: { best: 80 } }], ['race-end', { rank: 1, total: 70, pen: 0, isBest: true, record: { best: 70 } }], ['snowfight-end', { won: false, hits: 1, record: { best: 0 } }], ['snowfight-end', { won: true, hits: 9, record: { best: 0 } }], ['curling-end', { winner: 'you', points: 2, record: { wins: 1, games: 1 } }], ['bake-packed', { n: 3 }], ['bake-gift', { name: 'X', given: 1 }], ['train-depart'], ['np-arrive', {}], ['np-bell', { first: true }], ['ride-end', false], ['ride-end', true], ['fish', { n: 1 }], ['skate-start'], ['grove-felled', {}], ['decor-add', { done: false }], ['decor-add', { done: true }], ['snowmobile-end'], ['race-quit']];
  await p.evaluate((l) => { for (const [id, v] of l) window.__advent.onThing(id, v); }, fire);
  await sleep(1500); pr = await get(); const cnt = (id) => pr.events[id]?.count || 0;
  check('Rennen: 2 gefahren, 1 gewonnen', cnt('race') === 2 && cnt('racewin') === 1, JSON.stringify(pr.events));
  check('Schneeballschlacht: 2 gespielt, 1 gewonnen', cnt('snowfight') === 2 && cnt('snowfightwin') === 1);
  check('Eisstock, Backen, Verschenken, Zug, Nordpol, Glöckchen', ['curling', 'bake', 'bakegift', 'train', 'nordpol', 'bell'].every((k) => cnt(k) === 1));
  check('Rentier nur ganze Runde, Angeln, Schlittschuh, Baum fällen, Prachtbaum', ['reindeer', 'fish', 'skate', 'felled', 'tree'].every((k) => cnt(k) === 1));
  check('Sonstiges (Start, Abbruch, Schneemobil) zählt nicht: 15 neue + Engel', Object.keys(pr.events).length === 16, Object.keys(pr.events).join(','));
  await send({ type: 'event', id: 'racewin' }, TOKEN); check('Admin-Besuch zählt neue Ereignisse nicht', cnt('racewin') === 1);

  // ---- Neues Gerät: Was der Server schon weiß, steht sofort im Sammelheft
  await send({ type: 'event', id: 'cabin' });
  { const fresh = await b.newContext({ viewport: { width: 900, height: 650 } }), q = await fresh.newPage(); q.on('pageerror', (e) => errs.push(e.message));
    await q.goto(BASE + '/?skipintro'); await q.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 90000 }); await sleep(800);
    const got = await q.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')));
    check('Neues Gerät: früher verdiente Sticker sind wieder da', ['angel', 'train', 'np', 'bell', 'tree', 'felled', 'home'].every((k) => got.includes(k)) && !got.includes('heart'), got.join(','));
    const sent = await (await api('GET', '/api/state')).json();
    check('Dorf bekommt nur Zähler, keine Zeiten oder Texte', Object.values(sent.progress.events).every((e) => Object.keys(e).join() === 'count') && !sent.progress.gifts);
    await fresh.close(); }

  // ---- Adminpanel
  const a = await ctx.newPage(); a.on('pageerror', (e) => errs.push(e.message));
  await a.goto(BASE + '/admin'); await a.fill('input[type=password]', TOKEN); await a.press('input[type=password]', 'Enter'); await a.waitForSelector('main h2');
  await p.goto('about:blank');
  await a.setViewportSize({ width: 1100, height: 900 }); await a.goto(BASE + '/admin#progress'); await a.waitForSelector('table.resp');
  const text = await a.textContent('main');
  check('Panel zeigt Sterne, Schneemann, Aktionen', /3 von 7 gefunden/.test(text) && /Stufe 1 von 3/.test(text) && /Schneeengel/.test(text) && /Rennen gewonnen/.test(text) && /Prachtbaum/.test(text));
  await a.screenshot({ path: path.join(out, 'adm-progress.png'), fullPage: true });
  await a.setViewportSize({ width: 390, height: 844 }); await sleep(200);
  check('Handy: kein seitliches Scrollen', await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await a.screenshot({ path: path.join(out, 'adm-progress-handy.png'), fullPage: true });

  await api('POST', '/api/admin/reset', {}, TOKEN); await boot();
  check('Nach Reset ist auch der lokale Stand weg', await p.evaluate(() => { const m = window.__advent.world.getProgress(); return !m.stars.includes(0) && !m.stars.includes(4) && m.snowman === 0; }) && !(await get()).stars[0]);   // der Stern am Startplatz darf sofort neu gefunden werden
  check('Keine Skriptfehler', !errs.length, errs.join(' | '));
} finally { await b?.close(); srv.kill(); }
process.exit(fails ? 1 : 0);
