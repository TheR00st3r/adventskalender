// End-to-End-Test mit Playwright: startet den Server, spielt den Kalender durch, macht Screenshots.
// Aufruf: cd tests && node e2e.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const shots = path.join(root, 'screenshots');
fs.mkdirSync(shots, { recursive: true });
// Standard: eigenen Server starten. Gegen laufenden Container testen:
//   TARGET=http://localhost:8099 ADMIN_TOKEN=dockertest node e2e.mjs
const PORT = 3998, TOKEN = process.env.ADMIN_TOKEN || 'testtoken', BASE = process.env.TARGET || `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-'));

const server = process.env.TARGET
  ? { kill() {} }
  : spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: dataDir }, stdio: 'inherit' });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  – ' + info : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitServer() { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* warten */ } await sleep(100); } throw new Error('Server startet nicht'); }
const admin = (p, body) => fetch(BASE + p, { method: 'POST', headers: { 'x-admin-token': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then((r) => r.json());

let browser;
try {
  await waitServer();
  browser = await chromium.launch({ args: GL });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (name) => { await page.screenshot({ path: path.join(shots, name + '.png'), timeout: 120000 }); console.log('  📸 ' + name + '.png'); };
  const modalVisible = () => page.locator('#modal').isVisible();
  const clickHouse = async (n) => {
    const p = await page.evaluate((n) => window.__advent.world.screenPos(n), n);
    await page.mouse.click(p.x, p.y);
  };
  const focusAndClick = async (n) => {
    await page.evaluate((n) => window.__advent.world.focusDoor(n, 0.05), n); await sleep(700);
    // In der Ich-Perspektive öffnet E das Türchen verlässlich (ein Dorfbewohner könnte im Weg stehen); sonst Klick
    if ((await page.evaluate(() => window.__advent.world.getMode())) === 'walk' && (await page.evaluate((n) => window.__advent.world.nearDoor() === n, n))) { await page.keyboard.press('KeyE'); await sleep(200); if (await modalVisible() || (await page.locator('#toast').isVisible())) return; }
    await clickHouse(n);
  };

  // 1) Vor dem 1. Dezember: alles gesperrt
  await admin('/api/admin/date', { date: '2026-11-28' });
  await page.goto(BASE + '/?admin=' + TOKEN);
  await page.waitForSelector('#intro:not([hidden])', { timeout: 120000 });
  check('Intro wird angezeigt', true);
  await sleep(1500); await shot('01-intro');
  await page.click('#intro-start'); await sleep(800);
  check('Ton: Klangkulisse läuft nach der ersten Berührung', await page.evaluate(() => window.__advent.audio.isRunning()));
  await page.locator('#btn-sound').dispatchEvent('click'); check('Ton lässt sich ausschalten', (await page.evaluate(() => window.__advent.audio.isMuted())) && /🔇/.test(await page.locator('#btn-sound').innerText()));
  await page.locator('#btn-sound').dispatchEvent('click'); check('… und wieder einschalten', !(await page.evaluate(() => window.__advent.audio.isMuted())));
  await page.evaluate(() => window.__advent.world.controls.autoRotate = false);
  await shot('02-dorf-vor-dem-1-dezember');
  await focusAndClick(5); await sleep(300);
  const toast = await page.locator('#toast').innerText();
  check('Gesperrtes Türchen zeigt Hinweis', /Dezember|Tage|schlafen/.test(toast), toast);
  check('Gesperrtes Türchen öffnet kein Fenster', !(await modalVisible()));
  await shot('03-gesperrt-hinweis');
  const lockedApi = await fetch(BASE + '/api/door/1');
  check('API verweigert Türchen 1 vor dem 1.12. (403)', lockedApi.status === 403);
  check('Medien gesperrt vor dem Tag (403)', (await fetch(BASE + '/media/3/foto.svg')).status === 403);

  // 2) 6. Dezember: Türchen 1-6 offen
  await admin('/api/admin/date', { date: '2026-12-06' });
  await page.goto(BASE + '/?skipintro'); await page.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2500);
  await page.evaluate(() => window.__advent.world.controls.autoRotate = false);
  await shot('04-dorf-6-dezember-ich-perspektive');
  check('Standardansicht ist der Spaziergang (Ich-Perspektive)', (await page.evaluate(() => window.__advent.world.getMode())) === 'walk');
  await page.locator('#btn-mode').dispatchEvent('click'); await sleep(600);
  check('Umschalten auf Übersicht', (await page.evaluate(() => window.__advent.world.getMode())) === 'orbit' && /Laufen/.test(await page.locator('#btn-mode').innerText()));
  await page.evaluate(() => window.__advent.world.controls.autoRotate = false); await shot('04a-uebersicht');
  await page.locator('#btn-mode').dispatchEvent('click'); await sleep(400);
  check('Zurück zum Spaziergang', (await page.evaluate(() => window.__advent.world.getMode())) === 'walk');

  // Zukünftige Türchen (7-24) dürfen am 6.12. weder per Klick noch per API/Medien/Antwort geöffnet werden
  for (const n of [7, 8, 24]) {
    check(`Türchen ${n} (Zukunft): API 403`, (await fetch(`${BASE}/api/door/${n}`)).status === 403);
    check(`Türchen ${n} (Zukunft): Öffnen per POST 403`, (await fetch(`${BASE}/api/door/${n}/open`, { method: 'POST' })).status === 403);
    check(`Türchen ${n} (Zukunft): Antwort speichern 403`, (await fetch(`${BASE}/api/door/${n}/response`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"value":"x"}' })).status === 403);
    check(`Türchen ${n} (Zukunft): Medien 403`, (await fetch(`${BASE}/media/${n}/foto.svg`)).status === 403);
  }
  const st = await (await fetch(BASE + '/api/state')).json();
  check('State verrät keine Titel/Inhalte künftiger Türchen', st.doors.filter((d) => d.n > 6).every((d) => !d.unlocked && d.title === null));
  await focusAndClick(7); await sleep(400);
  check('Klick auf Zukunfts-Türchen 7 öffnet kein Fenster', !(await modalVisible()));
  check('… und zeigt den Hinweis', /morgen|Dezember|Tage/.test(await page.locator("#toast").innerText()));
  await page.evaluate(() => window.__advent.world.focusDoor(6, 0.05)); await sleep(700);
  await shot('04b-haus-nahaufnahme-offen-und-gesperrt');
  await page.evaluate(() => window.__advent.world.focusDoor(7, 0.05)); await sleep(700);
  await shot('04c-haus-nahaufnahme-gesperrt');
  await page.evaluate(() => window.__advent.world.focusDoor(1, 0.05)); await sleep(600);

  // ---- Spaziergang: Tastatur, Umschauen, Kollision, Tür-Knopf ----
  const W = (fn, ...a) => page.evaluate(fn, ...a);
  const getP = () => W(() => window.__advent.world.getPlayer());
  await W(() => window.__advent.world.setPlayer(0, 9, 0)); await sleep(300);
  const p0 = await getP();
  await page.keyboard.down('KeyW'); await sleep(3000);
  for (let i = 0; i < 60 && Math.hypot((await getP()).x - p0.x, (await getP()).z - p0.z) < 1.5; i++) await sleep(250);
  await page.keyboard.up('KeyW');
  const p1 = await getP();
  check('Taste W: läuft vorwärts', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.7, Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) + ' Einheiten');
  await page.mouse.move(640, 400); await page.mouse.down(); await page.mouse.move(540, 400, { steps: 6 }); await page.mouse.up(); await sleep(200);
  const p2 = await getP();
  check('Maus ziehen: schaut um', Math.abs(p2.yaw - p1.yaw) > 0.2, (p2.yaw - p1.yaw).toFixed(2) + ' rad');
  check('Maus ziehen öffnet kein Haus', !(await modalVisible()));
  await shot('05a-spaziergang-dorfplatz');
  // direkt auf Haus 3 zulaufen: darf nicht hineinlaufen, am Ende steht der Tür-Knopf bereit
  const hi = await W(() => window.__advent.world.houseInfo(3)), hl = Math.hypot(hi.x, hi.z), dir = { x: -hi.x / hl, z: -hi.z / hl };
  await W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw), [hi.x + dir.x * 7, hi.z + dir.z * 7, Math.atan2(dir.x, dir.z)]); await sleep(300);
  await page.keyboard.down('KeyW'); await sleep(3500); await page.keyboard.up('KeyW'); await sleep(300);
  const p3 = await getP(), dHouse = Math.hypot(p3.x - hi.x, p3.z - hi.z);
  check('Kollision: man läuft nicht in das Haus hinein', dHouse > 2.0, dHouse.toFixed(2) + ' vom Hausmittelpunkt');
  check('Vor der Tür erscheint der Knopf „Türchen öffnen“', await page.locator('#interact').isVisible() && /Türchen 3/.test(await page.locator('#interact').innerText()));
  await shot('05b-vor-der-tuer-mit-knopf');
  await page.keyboard.press('KeyE'); await page.waitForSelector('#modal:not([hidden])', { timeout: 5000 });
  check('Taste E öffnet das Türchen', await modalVisible());
  await page.keyboard.down('KeyW'); await sleep(300); await page.keyboard.up('KeyW');
  const p4 = await getP();
  check('Bei offenem Fenster wird nicht gelaufen', Math.hypot(p4.x - p3.x, p4.z - p3.z) < 0.3);
  await page.click('#modal-close'); await sleep(300);
  // Spaß: Hüpfen, Schneeball, Schneeengel
  await W(() => window.__advent.world.setPlayer(0, 10, 0, 0.1)); await sleep(300);
  const poll = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(120); } return false; };
  const dbgNow = () => W(() => window.__advent.world.debug());
  await page.keyboard.press('Space');
  check('Leertaste: Figur hüpft', !!(await poll(async () => (await dbgNow()).jy > 0.03, 8000)));
  await poll(async () => (await dbgNow()).jy === 0);
  await page.keyboard.press('KeyF');
  check('Taste F: Schneeball fliegt', !!(await poll(async () => (await dbgNow()).balls >= 1, 4000)));
  await sleep(500);
  await page.keyboard.press('KeyX');
  check('Taste X: Schneeengel entsteht', !!(await poll(async () => (await dbgNow()).angels === 1, 4000)));
  await poll(async () => (await dbgNow()).lay === 0);
  await sleep(400); await shot('05c-schneeengel-liegen'); await sleep(1500);
  // Schneemann bauen (3 Schritte per E)
  { const th = (await W(() => window.__advent.world.features)).things.find((t) => /Schneeball|Schneemann/.test(t.label));const L = Math.hypot(th.x, th.z), px = th.x - (th.x / L) * 2.4, pz = th.z - (th.z / L) * 2.4;
    await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y), [px, pz, Math.atan2(-th.x / L, -th.z / L)]); await sleep(400);
    check('Schneemann-Bauplatz: Knopf erscheint', await page.locator('#interact').isVisible() && /Schneeball|Schneemann/.test(await page.locator('#interact').innerText()));
    // Neuer Schneemann: 5 Schritte (Kugeln 1-3, Nase & Schal, Hut); Stufe 3 = fertig
    for (let i = 0; i < 5; i++) { await page.keyboard.press('KeyE'); await sleep(400); if (await modalVisible()) await page.click('#modal-close'); }
    check('Schneemann ist nach 5× E fertig gebaut', (await W(() => window.__advent.world.debug())).snow === 3);
    await sleep(900); await shot('05d-schneemann-fertig'); }
  // Foto, Minikarte, Rodeln
  await page.locator('#btn-help').dispatchEvent('click'); check('Hilfe-Fenster zeigt die Steuerung', /Steuerung/.test(await page.locator('#modal-title').innerText()) && /Geheimnisse/.test(await page.locator('#modal-body').innerText())); await shot('05e-hilfe'); await page.click('#modal-close'); await sleep(200);
  { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.locator('#btn-photo').dispatchEvent('click')]);
    check('Foto-Knopf lädt ein PNG herunter', /^adventsdorf-.*.png$/.test(dl.suggestedFilename()), dl.suggestedFilename()); }
  { await page.keyboard.press('KeyM'); await sleep(300); const ok = await page.locator('#bigmap').isVisible(); await page.keyboard.press('KeyM'); await sleep(150);
    check('Taste M öffnet die große Karte, Kompass steht oben', ok && await page.locator('#compass').isVisible() && !(await page.locator('#mapview').isVisible())); }
  { const th = (await W(() => window.__advent.world.features)).things.find((t) => /Rodeln/.test(t.label)); const L = Math.hypot(th.x, th.z);
    await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y), [th.x + (th.x / L) * 2, th.z + (th.z / L) * 2, Math.atan2(th.x / L, th.z / L)]); await sleep(300);
    check('Rodelbahn: Knopf „Rodeln!“ erscheint', !!(await poll(async () => (await page.locator('#interact').isVisible()) && /Rodeln/.test(await page.locator('#interact').innerText()), 15000)));
    await page.keyboard.press('KeyE'); check('Rodeln startet', !!(await poll(() => W(() => window.__advent.world.sledOn()), 8000)));
    const pa = await getP(); await poll(async () => { const q = await getP(); return Math.hypot(q.x, q.z) < Math.hypot(pa.x, pa.z) - 1; }, 25000); const pb = await getP(); check('Schlitten rutscht den Hügel hinab (Richtung Dorf)', Math.hypot(pb.x, pb.z) < Math.hypot(pa.x, pa.z) - 1, (Math.hypot(pa.x, pa.z) - Math.hypot(pb.x, pb.z)).toFixed(1) + ' Einheiten');
    await W(() => window.__advent.world.stopSled()); await sleep(300); }

  // Türchen 1: Schneeflocken fangen
  await focusAndClick(1); await page.waitForSelector('#modal:not([hidden]) .arena'); await sleep(500);
  await shot('05-minispiel-flocken');
  for (let i = 0; i < 240 && !(await page.locator(".mg-win, .text-block").count()); i++) {
    for (const f of await page.locator('.flake:not(.pop)').all()) { await f.dispatchEvent('pointerdown').catch(() => {}); }
    await sleep(250);
  }
  await page.waitForSelector('.text-block', { timeout: 15000 });
  await page.waitForFunction(() => /persönlicher Adventskalender/.test(document.querySelector('.modal-card').innerText), null, { timeout: 30000 }).catch(() => {});   // Schreibmaschinen-Text abwarten (langsam im Software-Rendering)
  check('Türchen 1: Flocken-Spiel gewonnen, Brief erscheint', /persönlicher Adventskalender/.test(await page.locator('.modal-card').innerText()));
  await shot('06-tuerchen-1-brief');
  await page.click('#modal-close'); await sleep(400);
  const door1 = async () => (await (await fetch(BASE + '/api/state')).json()).doors[0];
  check('Öffnen mit Admin-Link markiert Türchen 1 nicht', !(await door1()).opened);
  await fetch(BASE + '/api/door/1/open', { method: 'POST' });
  check('Öffnen ohne Admin-Link markiert Türchen 1', (await door1()).opened);

  // Türchen 2: Memory (Paare anhand der sichtbaren Rückseiten finden)
  await focusAndClick(2); await page.waitForSelector('.mem-grid'); await sleep(400);
  await shot('07-minispiel-memory');
  const faces = await page.locator('.mem-card .back').allInnerTexts();
  const groups = {}; faces.forEach((t, i) => (groups[t] ||= []).push(i));
  const cards = page.locator('.mem-card');
  for (const idx of Object.values(groups)) { await cards.nth(idx[0]).click(); await cards.nth(idx[1]).click(); await sleep(550); if (idx === Object.values(groups)[2]) await shot('08-memory-halb'); }
  await page.waitForSelector('.poem', { timeout: 10000 });
  check('Türchen 2: Memory gelöst, Gedicht erscheint', true);
  await sleep(500); await shot('09-tuerchen-2-gedicht'); await page.click('#modal-close');

  // Türchen 3: Simon (Admin-Überspringen, Spiel selbst wird nur gezeigt) + Foto
  await focusAndClick(3); await page.waitForSelector('.simon'); await sleep(2500);
  await shot('10-minispiel-lichter');
  await page.click('text=Admin: Spiel überspringen'); await page.waitForSelector('.photo img');
  await page.waitForFunction(() => document.querySelector('.photo img')?.naturalWidth > 0);
  check('Türchen 3: Foto wird geladen', true); await sleep(2800); await shot('11-tuerchen-3-foto'); await page.click('#modal-close');

  // Türchen 4: Wort-Spiel + Gutschein
  await focusAndClick(4); await page.waitForSelector('.word-pool'); await sleep(300);
  await shot('12-minispiel-wort');
  for (const ch of 'GLUEHWEIN') { await page.locator('.word-pool button:not([disabled])', { hasText: new RegExp(`^${ch}$`) }).first().click(); }
  await page.waitForSelector('.coupon', { timeout: 10000 });
  check('Türchen 4: Wort gelöst, Gutschein erscheint', true);
  await page.click('.coupon button'); await page.waitForSelector('.stamp'); await sleep(600);
  await shot('13-tuerchen-4-gutschein-eingeloest');
  await page.click('#modal-close');
  await page.goto(BASE + '/?skipintro'); await page.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2000);
  const responses = async () => (await fetch(BASE + '/api/admin/responses', { headers: { 'x-admin-token': TOKEN } })).json();
  check('Gutschein-Test mit Admin-Link wird nicht gespeichert', !(await responses())['4']);
  await fetch(BASE + '/api/door/4/response', { method: 'POST', body: JSON.stringify({ key: (await (await fetch(BASE + '/api/door/4/open', { method: 'POST' })).json()).blocks.find((b) => b.type === 'coupon').key || 'gutschein', value: 'eingelöst' }) });
  await page.reload(); await page.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2000);
  await focusAndClick(4); await page.waitForSelector('.stamp');
  check('Von ihr eingelöster Gutschein bleibt nach Neuladen eingelöst', true); await page.click('#modal-close');

  // Türchen 5: Schiebepuzzle (Admin-Skip) + Quiz
  await focusAndClick(5); await page.waitForSelector('.slide-board'); await sleep(400);
  await shot('14-minispiel-schiebepuzzle');
  const tiles = await page.locator('.slide-tile').count();
  check('Schiebepuzzle zeigt 8 Kacheln', tiles === 8);
  await page.click('text=Admin: Spiel überspringen'); await page.waitForSelector('.quiz');
  const q = page.locator('.quiz .opts').first(); await q.locator('.opt').nth(0).click();
  await page.locator('.quiz .opts').nth(1).locator('.opt').nth(0).click();
  await page.locator('.quiz .opts').nth(2).locator('.opt').nth(2).click();
  await page.waitForSelector('.quiz .result:not(:empty)'); await sleep(800);
  await shot('15-tuerchen-5-quiz'); await page.click('#modal-close');

  // Türchen 6: Wunsch eintragen
  await focusAndClick(6); await page.waitForSelector('.arena');
  await page.click('text=Admin: Spiel überspringen'); await page.waitForSelector('.input-block textarea');
  await page.fill('.input-block textarea', 'Ein Wochenende nur wir zwei ❤️');
  await page.click('.input-block button'); await page.waitForSelector('.saved:not(:empty)');
  await sleep(2800); await shot('16-tuerchen-6-wunsch'); await page.click('#modal-close');
  check('Wunsch-Test mit Admin-Link wird nicht gespeichert', !(await responses())['6']);
  await fetch(BASE + '/api/door/6/response', { method: 'POST', body: JSON.stringify({ key: 'wunsch', value: 'Ein Wochenende nur wir zwei ❤️' }) });
  check('Ihr Wunsch wird serverseitig gespeichert', (await responses())['6']?.wunsch?.value?.includes('Wochenende'));

  // Figuren: antippen -> Sprechblase
  await page.evaluate(() => window.__advent.world.setMode('orbit')); await sleep(300);
  await page.evaluate(() => { const c = window.__advent.world.controls; c.autoRotate = false; c.object.position.set(0, 18, 28); c.target.set(0, 1, 0); c.update(); }); await sleep(800);
  let bubble = false;
  for (let i = 0; i < 12 && !bubble; i++) {
    const p = await page.evaluate((i) => window.__advent.world.figurePos(i), i);
    if (p.x < 20 || p.x > 1260 || p.y < 60 || p.y > 780) continue;
    await page.mouse.click(p.x, p.y); await sleep(150);
    if (await page.locator('.bubble').count()) bubble = true;
    if (await modalVisible()) await page.click('#modal-close');
  }
  await sleep(500); if (bubble) await shot('17-figur-spricht');
  check('Figur antippen zeigt Sprechblase', bubble);

  // Dorf mit geöffneten Türchen + späterer Tag
  await page.evaluate(() => window.__advent.world.focusDoor(3, 0.05)); await sleep(1500);
  await page.evaluate(() => { const c = window.__advent.world.controls; c.autoRotate = false; });
  await shot('18-dorf-tueren-offen');
  await admin('/api/admin/date', { date: '2026-12-24' });
  await page.goto(BASE + '/?skipintro'); await page.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2500);
  await page.evaluate(() => { const w = window.__advent.world; w.controls.autoRotate = false; });
  await shot('19-dorf-24-dezember');
  await focusAndClick(24); await page.waitForSelector('#modal:not([hidden])'); await sleep(500);
  check('Türchen ohne Inhalt zeigt Platzhalter', /Weihnachtsmann/.test(await page.locator('#modal-body').innerText()) || (await page.locator('.arena').count()) === 0);
  await shot('20-leeres-tuerchen'); await page.click('#modal-close');

  // Handy-Ansicht (Desktop-Seite vorher freigeben: zwei WebGL-Kontexte gleichzeitig sprengen Swiftshader)
  await page.goto('about:blank'); await sleep(500);
  const phone = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await phone.newPage(); mp.on('pageerror', (e) => errors.push('mobile: ' + e.message));
  await admin('/api/admin/date', { date: '2026-12-06' });
  await mp.goto(BASE + '/'); await mp.waitForSelector('#intro:not([hidden])', { timeout: 120000 }); await sleep(1500);
  await mp.screenshot({ path: path.join(shots, '21-handy-intro.png') });
  await mp.tap('#intro-start'); await sleep(3500);
  await mp.screenshot({ path: path.join(shots, '22-handy-dorf.png') });
  const mp0 = await mp.evaluate(() => window.__advent.world.getPlayer());
  check('Handy: Joystick ist sichtbar', await mp.locator('#joy').isVisible());
  const jb = await mp.locator('#joy').boundingBox();
  await mp.evaluate(([cx, cy]) => { const j = document.getElementById('joy'); j.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, clientX: cx, clientY: cy - 55, bubbles: true, pointerType: 'touch' })); }, [jb.x + jb.width / 2, jb.y + jb.height / 2]);
  await sleep(2600);
  await mp.screenshot({ path: path.join(shots, '22b-handy-joystick-laeuft.png') });
  await mp.evaluate(() => { document.getElementById('joy').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true, pointerType: 'touch' })); });
  const mp1 = await mp.evaluate(() => window.__advent.world.getPlayer());
  check('Handy: Joystick nach vorn bewegt die Figur', Math.hypot(mp1.x - mp0.x, mp1.z - mp0.z) > 0.8, Math.hypot(mp1.x - mp0.x, mp1.z - mp0.z).toFixed(1) + ' Einheiten');
  await mp.evaluate(() => window.__advent.world.focusDoor(4, 0.05)); await sleep(600);
  const pos = await mp.evaluate(() => window.__advent.world.screenPos(4));
  await mp.touchscreen.tap(pos.x, pos.y); await mp.waitForSelector('#modal:not([hidden])'); await sleep(500);
  await mp.screenshot({ path: path.join(shots, '23-handy-tuerchen.png') });
  console.log('  📸 21-23 Handy');

  check('Keine JavaScript-Fehler in der Konsole', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error('TESTABBRUCH:', e.message);
  results.push({ name: 'Testlauf', ok: false });
  try { const pg = browser?.contexts()[0]?.pages()[0]; await pg?.screenshot({ path: path.join(shots, 'FEHLER.png') }); } catch { /* egal */ }
} finally {
  await browser?.close(); server.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} Prüfungen bestanden`);
  process.exit(failed ? 1 : 0);
}
