// Feinschliff: Server-Header/Throttle, Fokus im Dialog, Übersicht, Foto-Vergrößerung, Quiz-Rückmeldung, Tab-Titel
//   node tests/polish.mjs
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3992, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-p-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const adm = (d) => fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: d }) });

// --- Server
const r = await fetch(BASE + '/health');
check('Header nosniff', r.headers.get('x-content-type-options') === 'nosniff');
check('Header Referrer-Policy', r.headers.get('referrer-policy') === 'same-origin');
for (let i = 0; i < 11; i++) await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 'falsch' + i, 'Content-Type': 'application/json' }, body: '{}' });
const locked = await adm('2026-12-05');
check('Token-Raten wird nach 10 Fehlversuchen gebremst', locked.status === 401, 'Status ' + locked.status);
srv.kill();
// neuer Server (Sperre ist nur im Speicher) für den Browser-Teil
const srv2 = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-p-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
check('Datum setzen nach Neustart klappt', (await adm('2026-12-05')).ok);

// --- Browser
const b = await chromium.launch({ args: GL });
const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
await p.evaluate(() => document.getElementById('admin')?.remove());
check('Tab-Titel zählt wartende Türchen', /^🎁 5 · /.test(await p.title()), await p.title());
await p.click('#btn-cal'); await sleep(300);
check('Fokus liegt im geöffneten Dialog', await p.evaluate(() => document.activeElement?.id === 'modal-close'));
check('Übersicht zeigt Zähler', /0 von 24/.test(await p.textContent('.cal-count')));
check('Heutiges Türchen ist markiert', await p.evaluate(() => document.querySelector('.cal-cell.now')?.dataset.n === '5'));
check('Zellen haben Beschriftung', await p.evaluate(() => /Türchen 5, bereit/.test(document.querySelector('.cal-cell[data-n="5"]').getAttribute('aria-label'))));
await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
check('Tab bleibt im Dialog', await p.evaluate(() => !!document.activeElement.closest('#modal')));
await p.keyboard.press('Escape'); await sleep(200);
check('Esc schließt den Dialog', await p.evaluate(() => document.getElementById('modal').hidden));
// Blöcke direkt rendern: Foto-Vergrößerung, Quiz-Rückmeldung, nur ein Lied gleichzeitig
await p.evaluate(async () => {
  const { renderBlocks } = await import('/js/doors.js'); document.getElementById('modal').hidden = false;
  renderBlocks(document.getElementById('modal-body'), [{ type: 'photo', file: 'x.jpg', caption: 'Unser Foto' }, { type: 'quiz', questions: [{ q: 'Frage?', options: ['a', 'b'], answer: 1 }] }], { n: 1, responses: {} });
});
await p.click('#modal-body .photo img'); await sleep(200);
check('Foto öffnet groß mit Unterschrift', await p.evaluate(() => !!document.querySelector('.lightbox img') && document.querySelector('.lb-cap')?.textContent === 'Unser Foto'));
await p.keyboard.press('Escape'); await sleep(150);
check('Esc schließt nur das große Foto', await p.evaluate(() => !document.querySelector('.lightbox') && !document.getElementById('modal').hidden));
await p.click('#modal-body .opt >> nth=0'); await sleep(100);
check('Quiz sagt bei falscher Antwort Bescheid', /Knapp daneben/.test(await p.textContent('.quiz .fb')));
// Tageswechsel bei offener Seite: neues Türchen schaltet sich selbst frei
await p.evaluate(() => document.getElementById('modal').hidden = true);
const m = await (await fetch(BASE + '/manifest.webmanifest')).json();
check('Manifest mit PNG-Symbolen', m.icons.some((i) => i.src === '/icon-192.png') && (await fetch(BASE + '/icon-512.png')).ok && (await fetch(BASE + '/apple-touch-icon.png')).ok);
const p2 = await ctx.newPage(); await p2.goto(BASE + '/?skipintro'); await p2.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(800);
await p.close();
await adm('2026-12-06'); await p2.evaluate(() => window.__checkNewDay()); await sleep(600);
check('Neues Türchen nach Tageswechsel gemeldet', /Ein neues Türchen/.test(await p2.textContent('#toast')) && /^🎁 6 · /.test(await p2.title()), await p2.title());
// Spiel zu knifflig: nach Wartezeit erscheint „trotzdem öffnen“
await adm('2026-12-12');
await p2.evaluate(() => { window.__skipAfter = 500; }); await p2.reload(); await p2.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 });
await p2.evaluate(() => { window.__skipAfter = 800; document.getElementById('admin')?.remove(); });
await p2.evaluate(async () => { const d = await (await fetch('/api/door/6')).json(); const { showDoor } = await import('/js/ui.js'); showDoor(d, { admin: false, onOpen: async (n) => (await fetch('/api/door/' + n + '/open', { method: 'POST' })).json() }); });
await p2.waitForSelector('.mg-skip', { timeout: 8000 });
check('Überspringen-Knopf erscheint nach Wartezeit', true);
await p2.click('.mg-skip'); await p2.waitForSelector('#modal-body .block', { timeout: 15000 });
check('Türchen öffnet sich nach Überspringen', await p2.evaluate(() => document.querySelectorAll('#modal-body .block').length > 0));
// Galerie: im großen Foto blättern
await p2.evaluate(async () => { const { renderBlocks } = await import('/js/doors.js'); document.getElementById('modal').hidden = false; renderBlocks(document.getElementById('modal-body'), [{ type: 'gallery', files: [{ file: 'a.jpg', caption: 'Eins' }, { file: 'b.jpg', caption: 'Zwei' }] }], { n: 1, responses: {} }); });
await p2.click('#modal-body .photo img >> nth=0'); await sleep(200);
check('Galerie: Zähler 1 / 2', await p2.textContent('.lb-count') === '1 / 2');
await p2.keyboard.press('ArrowRight'); await sleep(100);
check('Galerie: Pfeiltaste blättert weiter', await p2.textContent('.lb-count') === '2 / 2' && await p2.textContent('.lb-cap') === 'Zwei');
await p2.click('.lb-prev'); await sleep(100);
check('Galerie: Knopf blättert zurück, schließt nicht', await p2.textContent('.lb-count') === '1 / 2');
await p2.keyboard.press('Escape'); await sleep(100);
check('Galerie: Esc schließt', await p2.evaluate(() => !document.querySelector('.lightbox')));
check('keine JS-Fehler', !errs.length, errs.join('|'));
await b.close(); srv2.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
