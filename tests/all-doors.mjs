// Öffnet alle 24 Türchen im echten Dorf (Haus anklicken → Spiel lösen → Inhalt prüfen).
// Türchen 7–24 bekommen dafür in einer temporären Content-Kopie je einen Textblock; ihr Standard-Spiel kommt aus config.json.
//   node tests/all-doors.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { players } from './players.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3992, BASE = `http://localhost:${PORT}`, TOKEN = 'alle-tuerchen', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-all-')), content = path.join(tmp, 'content'); fs.cpSync(path.join(root, 'content'), content, { recursive: true });
for (let n = 7; n <= 24; n++) { const d = path.join(content, 'door' + String(n).padStart(2, '0')); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'door.json'), JSON.stringify({ title: 'Testtürchen ' + n, icon: '🎁', blocks: [{ type: 'text', text: 'Inhalt von Türchen ' + n }] })); }
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: content, DATA_DIR: path.join(tmp, 'data') }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const H = { 'x-admin-token': TOKEN, 'Content-Type': 'application/json' };
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: H, body: JSON.stringify({ date: '2026-12-24' }) });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' – ' + x : '')); if (!ok) fails++; };
const SEL = { catch: '.arena', memory: '.mem-grid', sequence: '.simon', slide: '.slide-board', word: '.word-pool', odd: '.odd-grid', numbers: '.num-grid', lightsout: '.lo-grid', timing: '.tm-bar', maze: '.maze', hangman: '.hm-keys', stack: '.stack-arena', runner: '.run-arena', whack: '.whack-grid' };
const CONTENT = '.modal-card .text-block, .modal-card .poem, .modal-card .coupon, .modal-card .quiz, .modal-card .photo, .modal-card .hint-block, .modal-card .input-block';

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const MOBILE = !!process.env.MOBILE, PFX = MOBILE ? 'mdoor' : 'door';
const page = await (await b.newContext(MOBILE ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto(BASE + '/?admin=' + TOKEN + '&skipintro'); await page.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2500);
const modalVisible = () => page.locator('#modal').isVisible();
async function openDoor(n) {
  for (let t = 0; t < 4; t++) {
    await page.evaluate((n) => window.__advent.world.focusDoor(n, 0.05), n); await sleep(800);
    if ((await page.evaluate(() => window.__advent.world.getMode())) === 'walk' && (await page.evaluate((n) => window.__advent.world.nearDoor() === n, n))) { await page.keyboard.press('KeyE'); await sleep(300); if (await modalVisible()) return true; }
    const p = await page.evaluate((n) => window.__advent.world.screenPos(n), n); await page.mouse.click(p.x, p.y); await sleep(600);
    if (await modalVisible()) return true;
  }
  return false;
}
const state0 = await (await fetch(BASE + '/api/state', { headers: H })).json();
check('Alle 24 Türchen sind am 24.12. freigeschaltet', state0.doors.every((d) => d.unlocked));
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
for (let n = 1; n <= 24; n++) {
  if (ONLY.length && !ONLY.includes(n)) continue;
  const info = await (await fetch(BASE + '/api/door/' + n)).json(), type = info.minigame?.type;
  const opened = await openDoor(n);
  if (!opened) { await page.screenshot({ path: path.join(shots, PFX + '-fehler-' + n + '.png') }); console.log(JSON.stringify(await page.evaluate((n) => ({ mode: window.__advent.world.getMode(), near: window.__advent.world.nearDoor(), pos: window.__advent.world.screenPos(n), toast: document.getElementById('toast')?.textContent, hidden: document.getElementById('modal').hidden }), n))); check(`Türchen ${n}: Haus anklicken öffnet das Fenster`, false); continue; }
  const title = (await page.locator('#modal-title').innerText()).trim();
  let ok = title.toLowerCase().includes(info.title.toLowerCase().slice(0, 8)), note = type || 'ohne Spiel';
  if (type) {
    const present = await page.locator('#modal ' + SEL[type].split(',')[0].trim()).first().waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
    ok = ok && present; await sleep(500); await page.screenshot({ path: path.join(shots, `${PFX}-${String(n).padStart(2, '0')}-${type}.png`) });
    if (players[type] && n >= 7) {   // neue Spiele wirklich spielen; die alten (1–6, 12, 16, 19–21) deckt e2e ab → hier Admin-Knopf
      if (info.minigame.word) await page.evaluate((w) => { window.__word = w.toUpperCase(); }, info.minigame.word);
      await page.evaluate(`(${players[type].toString()})()`);
    } else await page.getByText('Admin: Spiel überspringen').click();
  }
  const shown = await page.waitForSelector(CONTENT, { timeout: 240000 }).then(() => true).catch(() => false); await sleep(type ? 3200 : 1200);   // Schreibmaschine abwarten
  const body = await page.locator('.modal-card').innerText();
  ok = ok && shown && (n < 7 || body.includes('Inhalt von Türchen ' + n));
  check(`Türchen ${n}: „${title}“ · ${note} → Inhalt sichtbar`, ok, ok ? '' : body.slice(0, 120).replace(/\n/g, ' '));
  await page.click('#modal-close'); await sleep(400);
  const st = await (await fetch(BASE + '/api/state', { headers: H })).json();
  if (!st.doors[n - 1].opened) check(`Türchen ${n}: als geöffnet gespeichert`, false);
}
const st = await (await fetch(BASE + '/api/state', { headers: H })).json();
if (!ONLY.length) check('Alle 24 Türchen sind als geöffnet gespeichert', st.doors.every((d) => d.opened));
await page.screenshot({ path: path.join(shots, 'door-alle-geoeffnet.png') });
check('Keine JS-Fehler', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
