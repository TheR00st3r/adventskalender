// Testet die Admin-/Einrichtungsseite (/admin) und ihre API:  node tests/admin.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3994, BASE = `http://localhost:${PORT}`, TOKEN = 'geheim-test-123', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-admin-')), content = path.join(tmp, 'content');
fs.cpSync(path.join(root, 'content.example'), content, { recursive: true });
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: content, DATA_DIR: path.join(tmp, 'data') }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const api = (m, p, body, tok = TOKEN) => fetch(BASE + p, { method: m, headers: { 'x-admin-token': tok, ...(body !== undefined && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}) }, body: body === undefined ? undefined : body instanceof Buffer ? body : JSON.stringify(body) });
const readJ = (f) => JSON.parse(fs.readFileSync(path.join(content, f), 'utf8'));
// 1×1-PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// ---- API: Schutz
check('API ohne Token → 401', (await api('GET', '/api/admin/content', undefined, 'falsch')).status === 401);
check('Upload ohne Token → 401', (await api('POST', '/api/admin/upload/7?name=a.png', PNG, 'falsch')).status === 401);
check('Upload .exe abgelehnt', (await api('POST', '/api/admin/upload/7?name=virus.exe', PNG)).status === 400);
check('Upload HEIC abgelehnt', (await api('POST', '/api/admin/upload/7?name=foto.heic', PNG)).status === 400);
check('Upload door.json abgelehnt', (await api('POST', '/api/admin/upload/7?name=door.json', PNG)).status === 400);
check('Pfad-Trick beim Upload bleibt im Ordner', await (async () => { const r = await api('POST', '/api/admin/upload/7?name=' + encodeURIComponent('../../evil.png'), PNG); const j = await r.json(); return r.status === 200 && j.name === 'evil.png' && fs.existsSync(path.join(content, 'door07', 'evil.png')) && !fs.existsSync(path.join(tmp, 'evil.png')); })());
check('Ungültiges Türchen → 400', (await api('PUT', '/api/admin/door/7', { blocks: 'nein' })).status === 400);
check('Unbekanntes Spiel → 400', (await api('PUT', '/api/admin/door/7', { minigame: { type: 'xx' }, blocks: [] })).status === 400);
check('Türchen 0 → 404', (await api('PUT', '/api/admin/door/0', {})).status === 404);
check('Datei lesen: door.json gesperrt', (await api('GET', '/api/admin/file/1/door.json')).status === 404);
check('Datei lesen: Pfad-Trick gesperrt', (await api('GET', '/api/admin/file/1/..%2f..%2fconfig.json')).status === 404);
fs.rmSync(path.join(content, 'door07'), { recursive: true, force: true });

// ---- Oberfläche
const b = await chromium.launch({ args: GL });
const ctx = await b.newContext({ viewport: { width: 1100, height: 850 } }); const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/401/.test(m.text()) && errs.push(m.text()));
p.on('dialog', (d) => d.accept());
await p.goto(BASE + '/admin'); await p.waitForSelector('input[type=password]');
await p.screenshot({ path: path.join(out, 'adm-1-login.png') });
await p.fill('input[type=password]', 'falsch'); await p.press('input[type=password]', 'Enter'); await p.waitForSelector('.err-text:not(:empty)');
check('Login: falsches Passwort zeigt Fehler', /stimmt nicht/.test(await p.textContent('.err-text')));
await p.fill('input[type=password]', TOKEN); await p.press('input[type=password]', 'Enter'); await p.waitForSelector('main h2');
check('Login klappt, Startseite sichtbar', /Willkommen/.test(await p.textContent('main h2')));

// Start: Titel ändern -> Autospeichern
const titleIn = p.locator('main input[type=text]').first(); await titleIn.fill('Unser Winterwunderland');
await p.waitForFunction(() => /Gespeichert/.test(document.querySelector('.save-state')?.textContent || ''), null, { timeout: 8000 });
check('Titel automatisch gespeichert', readJ('config.json').title === 'Unser Winterwunderland');
check('Sicherung der alten Config liegt in .backup', fs.existsSync(path.join(content, '.backup', 'config.json')));
await p.screenshot({ path: path.join(out, 'adm-2-start.png') });

// Türchen-Übersicht
await p.click('.step:has-text("Türchen")'); await p.waitForSelector('.dcard');
check('24 Türchen-Karten', (await p.locator('.dcard').count()) === 24);
await p.screenshot({ path: path.join(out, 'adm-3-tuerchen.png') });

// Geöffnete Türchen in der Übersicht
check('Öffnungsstand ohne Token → 401', (await api('GET', '/api/admin/opened', undefined, 'falsch')).status === 401);
const reshow = async () => { await p.click('.step:has-text("Start")'); await p.waitForSelector('h2:has-text("Willkommen")'); await p.click('.step:has-text("Türchen")'); await p.waitForSelector('.dcard'); };
const herOpen = (n) => fetch(BASE + `/api/door/${n}/open`, { method: 'POST' });   // so öffnet sie selbst (ohne Admin-Token)
const getJ = async (p) => (await api('GET', p)).json();
await api('POST', '/api/admin/date', { date: '2026-12-24' });
await api('POST', '/api/door/1/open'); await api('POST', '/api/door/1/response', { key: 'test', value: 'x' });
check('Öffnen und Antworten mit Admin-Token hinterlässt nichts', !(await getJ('/api/admin/opened'))[1] && !(await getJ('/api/admin/responses'))[1]);
await herOpen(1); await reshow();
check('Geöffnetes Türchen 1 ist markiert', /geöffnet\s*\d/.test(await p.locator('.dcard').nth(0).textContent()));
check('Türchen 2 ist nicht markiert', (await p.locator('.dcard').nth(1).locator('.chip.opened').count()) === 0);
check('Übersicht zählt geöffnete Türchen', /1 von 24 Türchen wurde schon geöffnet/.test(await p.textContent('main .lead')));
await p.screenshot({ path: path.join(out, 'adm-3b-geoeffnet.png') });

// Wieder schließen
const close = (n, tok) => api('POST', '/api/admin/close', { n }, tok);
check('Schließen ohne Token → 401', (await close(1, 'falsch')).status === 401);
check('Schließen ungültig → 400', (await close(0)).status === 400 && (await close('1')).status === 400);
for (const n of [1, 2]) { await herOpen(n); await fetch(BASE + `/api/door/${n}/response`, { method: 'POST', body: JSON.stringify({ key: 'wunsch', value: 'Kekse' }) }); }
await reshow();
await p.click('button[aria-label="Türchen 1 wieder schließen"]'); await p.waitForFunction(() => document.querySelectorAll('.chip.opened').length === 1, null, { timeout: 8000 });
const o1 = await getJ('/api/admin/opened'), r1 = await getJ('/api/admin/responses');
check('Schließen entfernt Markierung und Antworten nur von diesem Türchen', !o1[1] && !r1[1] && !!o1[2] && !!r1[2]);
await p.locator('.dcard').nth(1).click(); await p.click('button:has-text("Wieder schließen")'); await p.waitForSelector('button:has-text("Wieder schließen")', { state: 'detached' });
check('Schließen auch im Türchen selbst', !(await getJ('/api/admin/opened'))[2]);
await api('POST', '/api/admin/reset'); await reshow();
check('Nach Zurücksetzen keine Markierung', (await p.locator('.chip.opened').count()) === 0);
await api('POST', '/api/admin/date', { date: '' });

// Türchen 7 neu befüllen
await p.locator('.dcard').nth(6).click(); await p.waitForSelector('h2:has-text("Türchen 7")');
await p.locator('.card input[type=text]').first().fill('Unser erster Winter');
await p.click('button:has-text("Text / Brief")'); await p.waitForSelector('.block');
await p.locator('.block textarea').first().fill('Liebste, schön dass es dich gibt.');
await p.click('button:has-text("Foto")'); await p.waitForFunction(() => document.querySelectorAll('.block').length === 2);
const fileIn = p.locator('.block').nth(1).locator('input[type=file]'); await fileIn.setInputFiles({ name: 'unser foto.png', mimeType: 'image/png', buffer: PNG });
await p.waitForFunction(() => /\.png/.test(document.querySelectorAll('.block')[1]?.querySelector('select')?.value || ''), null, { timeout: 8000 }).catch(async (e) => { await p.screenshot({ path: path.join(out, 'adm-debug.png'), fullPage: true }); console.log(await p.evaluate(() => document.querySelectorAll('.block')[1]?.outerHTML.slice(0, 1200))); throw e; });
check('Foto hochgeladen (Leerzeichen → _)', fs.existsSync(path.join(content, 'door07', 'unser_foto.png')));
await p.click('button:has-text("Quiz")'); await p.waitForFunction(() => document.querySelectorAll('.block').length === 3);
await p.locator('.block').nth(2).locator('.q-card input[type=text]').first().fill('Wo haben wir uns getroffen?');
const opts = p.locator('.block').nth(2).locator('.opt-row input[type=text]'); await opts.nth(0).fill('Im Zug'); await opts.nth(1).fill('Im Café');
await p.locator('.block').nth(2).locator('.opt-row input[type=radio]').nth(1).check();
check('Quiz: nur eine Antwort ist als richtig markiert', (await p.locator('.block').nth(2).locator('.opt-row input[type=radio]:checked').count()) === 1);
await p.waitForFunction(() => /Gespeichert/.test(document.querySelector('.save-state')?.textContent || ''), null, { timeout: 8000 });
const d7 = readJ('door07/door.json');
check('door07.json: Titel, 3 Blöcke', d7.title === 'Unser erster Winter' && d7.blocks.length === 3, JSON.stringify(d7.blocks.map((x) => x.type)));
check('Text-Block gespeichert', d7.blocks[0].text.startsWith('Liebste'));
check('Foto-Block verweist auf Datei', d7.blocks[1].file === 'unser_foto.png');
check('Quiz: richtige Antwort = Index 1', d7.blocks[2].questions[0].answer === 1 && d7.blocks[2].questions[0].options[1] === 'Im Café');
check('Standard-Spiel bleibt (kein minigame-Eintrag)', d7.minigame === undefined);
await p.screenshot({ path: path.join(out, 'adm-4-tuerchen-bearbeiten.png'), fullPage: true });

// Spiel wechseln + ausprobieren
await p.selectOption('.card select', 'hangman'); await p.waitForFunction(() => document.body.textContent.includes('Lösungswort'));
await p.locator('.card:has(h3:text("Minispiel")) input[type=text]').first().fill('schneeflocke');
await p.waitForFunction(() => /Gespeichert/.test(document.querySelector('.save-state')?.textContent || ''), null, { timeout: 8000 });
check('Hangman-Wort groß gespeichert', readJ('door07/door.json').minigame?.word === 'SCHNEEFLOCKE');
await p.click('button:has-text("Spiel ausprobieren")'); await p.waitForSelector('dialog iframe');
const fr = p.frameLocator('dialog iframe'); await fr.locator('.hm-keys button').first().waitFor();
check('Spiel-Vorschau zeigt Wort-Felder', (await fr.locator('.hm-word').textContent()).includes('_'));
await p.screenshot({ path: path.join(out, 'adm-5-spiel-vorschau.png') }); await p.click('dialog button:has-text("Schließen")');
await p.selectOption('.card select', 'none'); await p.waitForFunction(() => /Gespeichert/.test(document.querySelector('.save-state')?.textContent || ''), null, { timeout: 8000 });
check('„Kein Spiel“ speichert minigame:null', readJ('door07/door.json').minigame === null);

// Vorschau im Adminpanel: auch für noch gesperrte Tage, ohne Datum oder Fortschritt anzufassen
await api('POST', '/api/admin/date', { date: '2026-11-28' });
await p.click('main button:has-text("Vorschau")'); await p.waitForSelector('dialog.door-preview iframe');
const pv = p.frameLocator('dialog.door-preview iframe'); await pv.locator('.photo img').waitFor();
check('Vorschau zeigt Text', (await pv.locator('#modal-body').textContent()).includes('schön dass es dich gibt'));
check('Vorschau lädt das Foto eines gesperrten Tages', await pv.locator('.photo img').evaluate((i) => i.decode().then(() => i.naturalWidth > 0, () => false)));
await p.screenshot({ path: path.join(out, 'adm-5b-tuerchen-vorschau.png') });
await p.click('dialog.door-preview button:has-text("Schließen")'); await p.waitForSelector('dialog', { state: 'detached' });
const after = await getJ('/api/admin/content');
check('Vorschau ändert weder Datum noch Fortschritt', after.override === '2026-11-28' && !Object.keys(await getJ('/api/admin/opened')).length);

// Server liefert das Türchen am passenden Tag aus
await api('POST', '/api/admin/date', { date: '2026-12-24' });
const pub = await (await fetch(BASE + '/api/door/7')).json();
check('Öffentliche API liefert Türchen 7 (ohne Spiel)', pub.title === 'Unser erster Winter' && pub.minigame === null);
check('Foto wird ausgeliefert', (await fetch(BASE + '/media/7/unser_foto.png')).status === 200);

// Dorfbewohner / Überraschung / Fertig
await p.click('.step:has-text("Dorfbewohner")'); await p.waitForSelector('h2:has-text("Dorfbewohner")'); await p.locator('main textarea').first().fill('Anna\nBen');
await p.click('.step:has-text("Überraschung")'); await p.waitForSelector('h2:has-text("Überraschung")'); await p.locator('main textarea').nth(1).fill('Ein Kuss\nEine Umarmung');
await p.waitForFunction(() => /Gespeichert/.test(document.querySelector('.save-state')?.textContent || ''), null, { timeout: 8000 });
const cfg = readJ('config.json'); check('Namen + Geschenke gespeichert', cfg.names.join() === 'Anna,Ben' && cfg.special.gifts.length === 2 && !!cfg.minigames[7], JSON.stringify([cfg.names, cfg.special.gifts, !!cfg.minigames]));
// content.example enthält keinen Beispieltext: Türchen 3 bekommt für den Test einen Platzhalter
await api('PUT', '/api/admin/door/3', { title: 'Platzhalter', blocks: [{ type: 'text', text: 'Hier steht dein Text' }] }); await p.reload(); await p.waitForSelector('.step');
await p.click('.step:has-text("Fertig")'); await p.waitForSelector('.todo li');
const todo = await p.textContent('.todo');
check('Fertig: Warnung zu simuliertem Datum', /simuliert/.test(todo));
check('Fertig: erkennt Beispieltext in Türchen 1–6', /Beispieltext/.test(todo));
await p.screenshot({ path: path.join(out, 'adm-6-fertig.png'), fullPage: true });
await p.click('button:has-text("Echtzeit setzen")'); await sleep(500);
check('Echtzeit setzen entfernt Simulation', (await (await api('GET', '/api/admin/content')).json()).override == null);

// Leeren + Reload
await p.goto(BASE + '/admin#door/7'); await p.waitForSelector('h2:has-text("Türchen 7")');
check('Reload bleibt angemeldet und auf Türchen 7', (await p.locator('.card input[type=text]').first().inputValue()) === 'Unser erster Winter');
await p.click('button:has-text("Türchen leeren")'); await p.waitForSelector('.dcard'); await sleep(300);
check('Türchen 7 geleert (Sicherung bleibt)', !fs.existsSync(path.join(content, 'door07', 'door.json')) && fs.existsSync(path.join(content, '.backup', 'door07.json')));

// Tauschen / Verschieben
const swap = (a, b, tok) => api('POST', '/api/admin/swap', { a, b }, tok);
const door = (n) => { try { return readJ(`door${String(n).padStart(2, '0')}/door.json`); } catch { return null; } };
await api('POST', '/api/admin/reset');
check('Tausch ohne Token → 401', (await swap(4, 5, 'falsch')).status === 401);
check('Tausch ungültig → 400', (await swap(4, 4)).status === 400 && (await swap(0, 5)).status === 400 && (await swap('4', 5)).status === 400);
await api('POST', '/api/admin/upload/5?name=nur5.png', PNG);
const t4 = door(4).title, t5 = door(5).title, games = () => readJ('config.json').minigames;
await api('PUT', '/api/admin/config', { ...readJ('config.json'), minigames: { ...games(), 5: { type: 'odd', rounds: 3 } } });
const g4 = JSON.stringify(games()[4]);
check('Tausch 5 ↔ 4', (await swap(5, 4)).status === 200 && door(4).title === t5 && door(5).title === t4);
check('Dateien wandern mit', fs.existsSync(path.join(content, 'door04', 'nur5.png')) && !fs.existsSync(path.join(content, 'door05', 'nur5.png')));
check('Standard-Spiel wandert mit', games()[4]?.type === 'odd' && JSON.stringify(games()[5]) === g4);
check('Verschieben auf leeren Tag', (await swap(4, 7)).status === 200 && door(4) === null && door(7).title === t5 && fs.existsSync(path.join(content, 'door07', 'nur5.png')));
await api('PUT', '/api/admin/door/9', { title: 'Türchen 9', blocks: [] });
check('Automatischer Titel passt sich an', (await swap(9, 10)).status === 200 && door(10).title === 'Türchen 10');
await api('POST', '/api/admin/date', { date: '2026-12-24' }); await herOpen(1);
check('Geöffnetes Türchen → 409', (await swap(1, 2)).status === 409 && (await swap(2, 1)).status === 409);

await p.goto(BASE + '/admin#doors'); await p.reload(); await p.waitForSelector('.dcard.opened');
const card = (n) => p.locator('.dcard').nth(n - 1), title = (n) => card(n).locator('.tt').textContent();
check('Geöffnete Karte ist nicht ziehbar', (await card(1).getAttribute('draggable')) === null);
const u2 = await title(2), u3 = await title(3);
await card(2).dragTo(card(3)); await p.waitForFunction((t) => document.querySelectorAll('.dcard .tt')[2]?.textContent === t, u2, { timeout: 8000 });
check('Drag & Drop tauscht 2 ↔ 3', (await title(2)) === u3 && door(3).title === u2);
await p.screenshot({ path: path.join(out, 'adm-8-nach-tausch.png') });
await card(3).click(); await p.waitForSelector('h2:has-text("Türchen 3")');
const swapBox = p.locator('.card:has(h3:text("Verschieben"))');
await swapBox.locator('select:not([disabled])').waitFor();
check('Auswahl: geöffneter Tag gesperrt', await swapBox.locator('option[value="1"]').evaluate((o) => o.disabled));
await swapBox.locator('select').selectOption('2'); await swapBox.screenshot({ path: path.join(out, 'adm-9-auswahl.png') });
await swapBox.locator('button').click(); await p.waitForSelector('h2:has-text("Türchen 2")');
check('Tausch über Auswahl springt zum Zieltag', door(2).title === u2 && door(3).title === u3);
await api('POST', '/api/admin/reset'); await api('POST', '/api/admin/date', { date: '' });

// Handy-Ansicht
const m = await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true }); const mp = await m.newPage();
await mp.goto(BASE + '/admin'); await mp.fill('input[type=password]', TOKEN); await mp.press('input[type=password]', 'Enter'); await mp.waitForSelector('main h2');
await mp.goto(BASE + '/admin#door/1'); await mp.waitForSelector('.block');
check('Handy: kein seitliches Scrollen', await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
await mp.screenshot({ path: path.join(out, 'adm-7-handy.png') });
check('Keine JS-Fehler', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
