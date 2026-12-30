// Rekorde im Sammelheft (public/js/rekorde.js): alle Spiele, Datum und Uhrzeit nur bei Änderung, alte Werte ohne Datum, Neuladen, Zurücksetzen, Handy
//   node tests/rekorde.mjs        (Screenshots REK-* landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3974, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-rekorde-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const admin = (p, body) => fetch(BASE + '/api/admin/' + p, { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
await admin('date', { date: '2026-12-20' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const DATE = /^\d\d\.\d\d\.\d{4}, \d\d:\d\d Uhr$/, OLD = 'ohne Datum';

const b = await chromium.launch({ args: GL });
// Gerät mit gespeicherten Werten öffnen (vor dem ersten Laden abgelegt)
const open = async (opt, store = {}) => {
  const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(BASE + '/health'); await p.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, store);
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(800); };
  await load();
  const rows = async () => { if (await p.evaluate(() => document.getElementById('modal').hidden)) await p.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }))); await sleep(150);
    return p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.al-rek > div')].map((d) => [d.querySelector('span').textContent.replace(/^\S+ /, ''), [d.querySelector('b').textContent, ...d.querySelector('small').textContent.split(' · ')]]))); };
  return { p, errs, load, rows, set: (k, v) => p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [k, v]), close: () => p.locator('#modal-close').click() };
};

const J = JSON.stringify, T = new Date(2026, 11, 3, 19, 5).getTime();
const ALL = { skisprung: { best: 87.4, sum: 170, duo: [85, 85], sumT: T, jumps: 3, top: [{ d: 87.4, t: T }, { d: 70, t: T + 1 }] }, ski: { runs: 2, best: 21.034, bestBoard: 65.5, bestRoute: 91.2, bestRidge: 0 }, race: { games: 1, wins: 1, best: 83.44, bestLap: 40.1, track: 2 },
  curling: { games: 2, wins: 1, best: 1, won: { easy: 1, mid: 0, hard: 0 }, lv: 0 }, snowfight: { games: 1, wins: 1, best: 12 }, dosenwerfen: { best: 34 }, glockenspiel: { best: 5 }, huskyrun: { best: 70.25, runs: 2 }, icerace: { bahn: 33.3, races: 1, wins: 0 }, packing: { best: 48, done: 1 }, npslide: { time: 25.5, stars: 3, n: 1 } };

const rechner = async () => {
  const g = await open({ viewport: { width: 1100, height: 800 } }, ALL), { p } = g; let r = await g.rows();
  const want = { 'Skisprung': '🥇 170,0 m', 'Torlauf (Ski)': '🥉 0:21.03', 'Torlauf (Brett)': '1:05.50', 'Um den Berg': '1:31.20', 'Schneemobil-Rennen': '1:23.4', 'Schnellste Rennrunde': '0:40.1', 'Eisstock, höchster Sieg': '🥉 1 Punkt', 'Schneeballschlacht': '🥉 12 Punkte', 'Dosenwerfen': '34 Punkte', 'Glockenspiel': '🥉 5 Töne', 'Huskyrennen': '1:10.3', 'Wettrutschen': '0:33.3', 'Geschenke packen': '🥈 0:48.0', 'Rutsche am Nordpol': '0:25.5' };
  const diff = Object.keys({ ...want, ...r }).filter((k) => want[k] !== r[k]?.[0]); check('Alle Rekorde stehen mit Medaille im Heft, nie Gespieltes („Über den Kamm“) nicht', !diff.length, diff.map((k) => k + ': ' + r[k]).join(' | '));
  check('Alte Werte ohne Datum, Skisprung mit dem Datum der Rekordtafel', Object.entries(r).every(([k, [, t]]) => t === (k === 'Skisprung' ? '03.12.2026, 19:05 Uhr' : OLD)), r.Skisprung?.[1]);
  check('Zugeklappt eine Zeile über den Stickern, mit Platz und Punkten', await p.evaluate(() => { const d = document.querySelector('.al-rek'); return !d.open && d.nextElementSibling.className === 'al-h' && d.querySelector('summary').textContent === '🏆 Dorfmeisterschaft Platz 5 von 7 · 9 Punkte'; }));
  check('Nächstes Ziel je Wettkampf, bei Gold keins mehr, Rennrunde ohne Marke', r['Torlauf (Ski)'][2] === 'Ziel: 🥈 Sepp, 0:20.50' && r.Skisprung[2] === '🥇 Dorfrekord' && r['Eisstock, höchster Sieg'][2] === 'Ziel: 🥈 Herr Eisbein' && r['Schnellste Rennrunde'].length === 2, J([r['Torlauf (Ski)'], r.Skisprung]));
  check('Medaillen für alte Werte kommen ohne Fanfare', await p.locator('#medal').isHidden());
  await p.locator('.al-rek summary').click(); await sleep(200); await p.screenshot({ path: path.join(shots, 'REK-rechner.png') }); await g.close();

  await g.set('huskyrun', { best: 61.5, runs: 3 }); await sleep(2600);   // kein Öffnen des Hefts nötig: läuft im Hintergrund mit
  const t = await p.evaluate(() => JSON.parse(localStorage.getItem('rekorde')).husky); check('Neuer Rekord bekommt von selbst den Zeitpunkt', t.v === 61.5 && Math.abs(Date.now() - t.t) < 10000);
  await g.set('huskyrun', { best: 33, runs: 4 }); await sleep(2600); check('Neue Medaille: Banner nennt Gegner und Platz', await p.locator('#medal').isVisible() && /🥈 Huskyrennen: Pelle geschlagen!Dorfmeisterschaft: Platz 5 von 7/.test(await p.locator('#medal').textContent()), await p.locator('#medal').textContent()); await p.screenshot({ path: path.join(shots, 'REK-medaille.png') }); const t2 = await p.evaluate(() => JSON.parse(localStorage.getItem('rekorde')).husky);
  r = await g.rows(); check('… und nur er', r.Huskyrennen[0] === '🥈 0:33.0' && DATE.test(r.Huskyrennen[1]) && r.Dosenwerfen[1] === OLD, r.Huskyrennen.join(' · '));
  await g.load(); check('Nach dem Neuladen steht derselbe Zeitpunkt da', (await p.evaluate(() => JSON.parse(localStorage.getItem('rekorde')).husky.t)) === t2.t && (await g.rows()).Dosenwerfen[1] === OLD);
  await admin('reset'); await admin('date', { date: '2026-12-20' }); await g.load(); r = await g.rows(); check('Zurücksetzen im Adminpanel löscht alle Rekorde', !Object.keys(r).length && !(await p.locator('.al-rek').count()), Object.keys(r).join());
  check('Rechner: keine Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | '));
};
const handy = async () => {   // neues Gerät: erst nichts, dann mit Datum; Rennen der alten, kürzeren Strecke zählt nicht
  const g = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }, { race: { games: 3, wins: 1, best: 50, bestLap: 20 } }), { p } = g;
  check('Neues Gerät: kein leerer Abschnitt, alte Rennstrecke zählt nicht', !Object.keys(await g.rows()).length); await g.close();
  await g.set('dosenwerfen', { best: 21 }); await g.set('curling', { games: 1, wins: 1, best: 3 }); await g.set('ski', { best: 24.5 }); const r = await g.rows();
  check('Erste Rekorde haben gleich ein Datum', Object.keys(r).length === 3 && Object.values(r).every(([, t]) => DATE.test(t)), J(r));
  await p.locator('.al-rek summary').tap(); await sleep(200); check('Handy: aufgeklappt, nichts ragt seitlich heraus', await p.evaluate(() => { const d = document.querySelector('.al-rek'), m = document.getElementById('modal-body'); return d.open && m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }));
  await p.screenshot({ path: path.join(shots, 'REK-handy.png') });
  check('Handy: keine Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | '));
};
// nacheinander: das Zurücksetzen gilt für alle Geräte und lädt sie neu
try { await handy(); await rechner(); } catch (e) { console.log('FAIL Ausnahme ' + (e.stack || e)); fails++; }
await b.close(); srv.kill();
console.log(fails ? `\n${fails} Fehler` : '\nAlles grün'); process.exit(fails ? 1 : 0);
