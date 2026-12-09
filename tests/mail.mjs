// Testet die Wunschpost (Server, Briefkasten im Dorf, Adminpanel):  node tests/mail.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3988, BASE = `http://localhost:${PORT}`, TOKEN = 'geheim-test-123', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-mail-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const api = (m, p, body, tok) => fetch(BASE + p, { method: m, headers: { ...(tok ? { 'x-admin-token': tok } : {}), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const json = async (m, p, body, tok) => (await api(m, p, body, tok)).json();
const setDate = (date) => api('POST', '/api/admin/date', { date }, TOKEN);
const unread = async () => (await json('GET', '/api/state')).mail.unread;
let b;
try {
  await setDate('2026-12-04');
  check('Admin-Liste ohne Token → 401', (await api('GET', '/api/admin/wishes')).status === 401);
  check('Leerer Brief → 400', (await api('POST', '/api/wishes', { text: '   ' })).status === 400);
  await api('POST', '/api/wishes', { text: 'Test vom Admin' }, TOKEN);
  check('Brief aus der Admin-Ansicht wird nicht gespeichert', (await json('GET', '/api/wishes')).wishes.length === 0);

  // ---- Dorf
  b = await chromium.launch({ args: GL });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 800 } }), p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  const boot = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1200); };
  const info = () => p.evaluate(() => window.__advent.world.mailInfo());
  const open = async () => {
    await p.evaluate(() => { const w = window.__advent.world, m = w.mailInfo(), L = Math.hypot(m.x, m.z); w.setMode('walk'); w.setPlayer(m.x - m.x / L * 2.2, m.z - m.z / L * 2.2, Math.atan2(-m.x / L, -m.z / L), 0.05); });
    await sleep(900); await p.keyboard.press('KeyE'); await p.waitForSelector('#modal-body textarea');
  };
  await boot();
  check('Ohne Post schwebt kein Brief', !(await info()).waiting);
  await open();
  check('Satzanfang steht schon im Brief', /^Lieber Weihnachtsmann,\s+in diesem Jahr wünsche ich mir $/.test(await p.inputValue('#modal-body textarea')));
  await p.fill('#modal-body textarea', 'Lieber Weihnachtsmann, ich wünsche mir Schnee.');
  await p.click('#modal-body button.primary'); await sleep(800);
  check('Brief einwerfen schließt das Fenster', await p.locator('#modal').isHidden());
  let w = (await json('GET', '/api/wishes')).wishes;
  check('Brief ist gespeichert, Antwort erst morgen', w.length === 1 && w[0].reply === null && (await unread()) === 0);
  await open();
  check('Am selben Tag: „Antwort kommt morgen“', /Antwort kommt morgen/.test(await p.textContent('#modal-body')));
  await p.click('#modal-close');
  await setDate('2026-12-05'); await p.evaluate(() => window.__checkNewDay()); await sleep(1500);
  check('Nächster Tag: Meldung und leuchtender Brief', /Post vom Weihnachtsmann/.test(await p.textContent('#toast')) && (await info()).waiting);
  await boot();
  check('Auch nach dem Neuladen liegt die Post da', (await info()).waiting);
  await open(); await p.screenshot({ path: path.join(out, 'mail-antwort.png') });
  check('Antwort wird gezeigt', /Dein Weihnachtsmann/.test(await p.textContent('#modal-body .santa-letter')));
  await p.click('#modal-close'); await sleep(800);
  check('Nach dem Lesen ist der Kasten leer', !(await info()).waiting && (await unread()) === 0);

  // ---- Adminpanel
  const a = await ctx.newPage(); a.on('pageerror', (e) => errs.push(e.message)); a.on('dialog', (d) => d.accept());
  await a.goto(BASE + '/admin'); await a.fill('input[type=password]', TOKEN); await a.press('input[type=password]', 'Enter'); await a.waitForSelector('main h2');
  await p.goto('about:blank');
  await a.goto(BASE + '/admin#wishes'); await a.waitForSelector('main textarea');
  check('Wunschpost zeigt den Brief', /ich wünsche mir Schnee/.test(await a.textContent('main')));
  check('Alle Reiter passen ohne Scrollen', await a.evaluate(() => { const s = document.querySelector('.steps'); return s.scrollWidth <= s.clientWidth; }));
  await a.fill('main textarea', 'Schnee ist bestellt!'); await a.getByRole('button', { name: 'Antwort speichern' }).click(); await sleep(800);
  await a.screenshot({ path: path.join(out, 'mail-admin.png') });
  w = (await json('GET', '/api/wishes')).wishes;
  check('Eigene Antwort ersetzt die vorbereitete und gilt als neu', w[0].reply === 'Schnee ist bestellt!' && (await unread()) === 1);
  await api('DELETE', '/api/admin/wish/' + w[0].id, undefined, TOKEN);
  check('Löschen entfernt den Brief', (await json('GET', '/api/wishes')).wishes.length === 0);
  await api('POST', '/api/wishes', { text: 'Noch ein Wunsch' }); await api('POST', '/api/admin/reset', {}, TOKEN);
  check('Reset leert die Wunschpost', (await json('GET', '/api/wishes')).wishes.length === 0);
  check('Keine Fehler auf den Seiten', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('Ablauf ohne Abbruch', false, e.message); }
finally { await b?.close(); srv.kill(); }
console.log(fails ? `${fails} FEHLER` : 'Alles gut'); process.exit(fails ? 1 : 0);
