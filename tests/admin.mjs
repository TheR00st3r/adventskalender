// Testet die Admin-/Einrichtungsseite (/admin) und ihre API:  node tests/admin.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3994, BASE = `http://localhost:${PORT}`, TOKEN = 'geheim-test-123', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-admin-')), content = path.join(tmp, 'content');
fs.cpSync(path.join(root, 'content'), content, { recursive: true });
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
const b = await chromium.launch();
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
await api('POST', '/api/admin/date', { date: '2026-12-24' }); await api('POST', '/api/door/1/open'); await reshow();
check('Geöffnetes Türchen 1 ist markiert', /geöffnet\s*\d/.test(await p.locator('.dcard').nth(0).textContent()));
check('Türchen 2 ist nicht markiert', (await p.locator('.dcard').nth(1).locator('.chip.opened').count()) === 0);
check('Übersicht zählt geöffnete Türchen', /1 von 24 Türchen wurde schon geöffnet/.test(await p.textContent('main .lead')));
await p.screenshot({ path: path.join(out, 'adm-3b-geoeffnet.png') });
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

// Handy-Ansicht
const m = await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true }); const mp = await m.newPage();
await mp.goto(BASE + '/admin'); await mp.fill('input[type=password]', TOKEN); await mp.press('input[type=password]', 'Enter'); await mp.waitForSelector('main h2');
await mp.goto(BASE + '/admin#door/1'); await mp.waitForSelector('.block');
check('Handy: kein seitliches Scrollen', await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
await mp.screenshot({ path: path.join(out, 'adm-7-handy.png') });
check('Keine JS-Fehler', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
