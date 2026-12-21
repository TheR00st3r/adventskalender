// Testet das Café Zimtstern von innen (hinein und hinaus, bestellen mit Dampf, Fensterplatz mit Trinken, Klingel, Trinkgeld, Spieluhr, Schneekugel,
// Gäste, Kachelofen, Kollision, Sammelheft, Handyformat) und dass der Platz am Tischchen draußen weiter geht:  node tests/cafe.mjs
// Startet einen eigenen Server (PORT, Vorgabe 3101; ADMIN_TOKEN=test) und beendet nur diesen. Screenshots: screenshots/cafe-*.png
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = +(process.env.PORT || 3101), BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 'test', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-cafe-')) }, stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  b = await chromium.launch({ args: GL });
  const errs = [];
  const open = async (opts) => {
    const p = await (await b.newContext(opts)).newPage(); p.on('pageerror', (e) => errs.push(e.message));
    const W = (fn, a) => p.evaluate(fn, a);
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }).catch(async (e) => { await p.screenshot({ path: path.join(out, 'cafe-ladefehler.png') }); throw e; }); await sleep(1500);
    await W(() => document.getElementById('admin')?.remove());
    return { p, W, info: () => W(() => window.__advent.world.cafeInfo()) };
  };
  const { p, W, info } = await open({ viewport: { width: 1100, height: 760 } });
  const toast = () => W(() => document.getElementById('toast')?.textContent || '');
  const inside = () => p.waitForFunction(() => { const i = window.__advent.world.cafeInfo(); return i.inside && !i.fading; }, null, { timeout: 90000 });
  const shot = (n) => p.screenshot({ path: path.join(out, 'cafe-' + n + '.png') });
  // ein paar echte Bilder abwarten (Software-Rendering kann langsam sein, eine feste Pause reicht dann nicht)
  const frames = (P = p, n = 4) => P.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

  // ---- hinein
  const pl = await W(() => window.__advent.world.cafePlace()); check('Café steht', !!pl);
  await W(([d, c]) => window.__advent.world.setPlayer(d.x, d.z, Math.atan2(-(c.x - d.x), -(c.z - d.z))), [pl.door, pl]); await sleep(900);
  const l0 = await p.locator('#interact').textContent(); check('Knopf an der Tür', /Ins Café/.test(l0), l0);
  await p.keyboard.press('KeyE'); await inside(); await sleep(1200);
  let c = await info();
  check('Drinnen, Willkommen (Besuch gemerkt)', await W(() => JSON.parse(localStorage.getItem('cafe') || '{}').visited && document.body.classList.contains('cafein')), await toast());
  check('Modell geladen, Leute da', c.model && c.guests === 5 && c.barista, JSON.stringify({ model: c.model, guests: c.guests }));
  await shot('eingang');
  const at = async (x, z, tx, tz, pitch = -0.2) => { await W(([x, z, yaw, pitch]) => window.__advent.world.cafeAt(x, z, yaw, pitch), [x, z, Math.atan2(-(tx - x), -(tz - z)), pitch]); await frames(); await sleep(200); return (await info()).prompt || ''; };
  const spot = async (name, args, word) => { const l = await at(...args); check('Knopf: ' + name, l.includes(word), l); return l; };

  // ---- bestellen: Frau Zimt brüht, die Maschine dampft, der Becher landet am Fensterplatz
  await spot('Tresen', [1.15, -0.55, 1.15, -1.6, -0.25], 'bestellen');
  await p.keyboard.press('KeyE'); await sleep(900); c = await info();
  check('Bestellt: es wird gebrüht', c.brewing && c.orders === 1 && /kommt sofort/.test(await toast()), await toast());
  await shot('bruehen');
  await p.waitForFunction(() => !window.__advent.world.cafeInfo().brewing, null, { timeout: 60000 }); await sleep(400); c = await info();
  check('Getränk steht am Fensterplatz', c.drink && c.left === 5 && c.mug && /Fensterplatz/.test(await toast()), JSON.stringify({ drink: c.drink, left: c.left, mug: c.mug }) + ' ' + await toast());
  await spot('Kuchenvitrine', [0, -0.55, 0, -1.6, -0.35], 'Kuchenvitrine');
  await p.keyboard.press('KeyE'); await sleep(300); check('Vitrine: Kuchen beschrieben', /🍰|🥧|⭐|🧁/.test(await toast()), await toast());
  await shot('vitrine');
  await spot('Klingel', [2.35, -0.7, 2.35, -1.55, -0.45], 'Tresenglocke');
  await p.keyboard.press('KeyE'); await sleep(300); check('Klingeln: Frau Zimt antwortet', /Frau Zimt/.test(await toast()), await toast());
  await spot('Trinkgeld', [1.85, -0.7, 1.85, -1.48, -0.45], 'Trinkgeld');
  await p.keyboard.press('KeyE'); await sleep(300); check('Trinkgeld gezählt', (await info()).tips === 1 && /Klimper/.test(await toast()), await toast());
  await spot('Spieluhr', [2.95, -0.7, 2.95, -1.6, -0.45], 'Spieluhr');
  await p.keyboard.press('KeyE'); await sleep(600); check('Spieluhr spielt', (await info()).music && /Spieluhr/.test(await toast()), await toast());
  await shot('spieluhr');
  await p.keyboard.press('KeyE'); await sleep(300); check('Spieluhr wieder aus', !(await info()).music);
  for (const f of ['spieluhr-1', 'spieluhr-2', 'spieluhr-laden', 'carol']) check('Aufnahme ' + f + ' erreichbar', (await fetch(BASE + `/sounds/${f}.mp3`)).ok);
  await spot('Kachelofen', [-1.7, -1.55, -2.7, -2.3, -0.3], 'Kachelofen');
  await p.keyboard.press('KeyE'); await sleep(300); check('Am Ofen wärmen', (await info()).warm > 3);
  await shot('ofen');
  await spot('Gäste an der Bank', [-1.25, -0.25, -2.8, -0.8, -0.2], 'plaudern');
  await p.keyboard.press('KeyE'); await sleep(400); check('Gäste erzählen', /💬/.test(await toast()), await toast());
  await shot('gaeste');
  await spot('Zeitungsleser', [1.1, -0.35, 0.3, -0.17, -0.25], 'Zeitungsleser');
  await p.keyboard.press('KeyE'); await sleep(300); check('Leser antwortet', /📰/.test(await toast()), await toast());
  await spot('Herr Brösel', [1.55, 1.45, 2.13, 0.9, -0.25], 'Brösel');
  await p.keyboard.press('KeyE'); await sleep(300); check('Herr Brösel antwortet', /Brösel/.test(await toast()), await toast());
  await spot('Schneekugel', [-2.3, 2.2, -2.15, 2.87, -0.55], 'Schneekugel');
  await p.keyboard.press('KeyE'); await sleep(250); check('Schneekugel geschüttelt', (await info()).globe > 0.5);
  await shot('schneekugel');
  // Kollision: nicht hinter den Tresen, nicht durch Tische
  { await at(1.2, -2.2, 1.2, -3); const q = (await info()).pos; check('Hinter den Tresen geht niemand', q.z > -1.26 + 0.27, q.z.toFixed(2)); }
  { await at(0.3, 0.5, 0.3, -1); const q = (await info()).pos; check('Der Mitteltisch ist kein Durchgang', Math.hypot(q.x - 0.3, q.z - 0.5) > 0.6, `${q.x.toFixed(2)} ${q.z.toFixed(2)}`); }
  { await at(-2.6, 0.0, -2.6, -2, 0); const q = (await info()).pos; check('Die Eckbank ist kein Durchgang', q.z > 0.2 + 0.27, q.x.toFixed(2) + ' ' + q.z.toFixed(2)); }
  // Überblicke
  await at(1.6, 2.2, 0.2, -1.5, -0.12); await shot('ueberblick');
  await at(2.4, -0.6, -2.0, 1.5, -0.12); await shot('ueberblick2');
  await at(-0.6, 1.0, -2.8, -1.8, -0.1); await shot('ueberblick3');

  // ---- Fensterplatz: hinsetzen und trinken
  await spot('Fensterplatz', [-0.75, 1.25, -1.4, 1.9, -0.3], 'Hinsetzen');
  await p.keyboard.press('KeyE'); await p.waitForFunction(() => (window.__advent.world.cafeInfo().prompt || '').includes('Schluck'), null, { timeout: 60000 }).catch(() => {}); c = await info();
  check('Sitzt am Fenster, Knopf = Schluck', c.seated && (c.prompt || '').includes('Schluck'), JSON.stringify({ seated: c.seated, prompt: c.prompt }));
  await shot('fensterplatz');
  await p.keyboard.press('KeyE'); await sleep(600); c = await info();
  check('Ein Schluck', c.left === 4 && c.sips === 1 && /☕/.test(await toast()), await toast());
  for (let i = 0; i < 4; i++) { await p.keyboard.press('KeyE'); await sleep(500); }
  c = await info(); check('Ausgetrunken: Becher weg, Hinweis auf Nachschub', !c.drink && !c.mug && /Leer/.test(c.prompt || ''), JSON.stringify({ drink: c.drink, prompt: c.prompt }));
  await p.keyboard.press('Escape'); await sleep(500); check('Esc steht auf', !(await info()).seated);
  const album = await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')));
  check('Sammelheft: Café und Platz am Fenster', album.includes('cafe') && album.includes('cafesit'), album.join(', '));

  // ---- hinaus
  await spot('Tür', [1.6, 2.2, 1.6, 3, -0.05], 'draußen');
  await p.keyboard.press('KeyE'); await p.waitForFunction(() => !window.__advent.world.cafeInfo().on, null, { timeout: 90000 }); await sleep(600);
  const q = await W(() => window.__advent.world.getPlayer());
  check('Wieder draußen vor der Tür', Math.hypot(q.x - pl.door.x, q.z - pl.door.z) < 0.3 && !(await W(() => document.body.classList.contains('cafein'))));
  // Platz am Tischchen draußen geht weiter
  { const s = (await W(() => window.__advent.world.villageInfo())).seat;
    if (s?.out) { await W(([o, s]) => window.__advent.world.setPlayer(o.x, o.z, Math.atan2(-(s.x - o.x), -(s.z - o.z)), -0.3), [s.out, s]); await sleep(900);
      const l = await p.locator('#interact').textContent(); await p.keyboard.press('KeyE'); await sleep(600);
      check('Draußen: an den Tisch setzen geht noch', /Tisch setzen/.test(l) && (await W(() => window.__advent.world.villageInfo())).seat.on, l);
      await p.keyboard.press('KeyE'); await sleep(400); check('Draußen: Schluck trinken', (await W(() => window.__advent.world.villageInfo())).seat.sips >= 1);
      await p.keyboard.down('KeyW'); await sleep(600); await p.keyboard.up('KeyW'); }
    else check('Draußen: Sitzplatz gefunden', false, JSON.stringify(s)); }
  await W(() => window.__advent.world.cafeEnter()); await inside(); await sleep(400);
  await W(() => window.__advent.world.focusDoor(1, 0.4)); await sleep(1200);
  check('Zum Türchen springen verlässt das Café', !(await info()).on && await W(() => !document.body.classList.contains('cafein')));

  // ---- Handy hochkant
  await p.context().close();   // das große Fenster zu, damit nur ein Software-Renderer läuft
  const m = await open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  await m.W(() => window.__advent.world.cafeEnter()); await m.p.waitForFunction(() => { const i = window.__advent.world.cafeInfo(); return i.inside && !i.fading; }, null, { timeout: 90000 });
  await m.p.screenshot({ path: path.join(out, 'cafe-handy.png') });
  await m.W(() => window.__advent.world.cafeAt(1.15, -0.55, 0, -0.25)); await m.p.waitForSelector('#interact:not([hidden])', { timeout: 15000 }).catch(() => {}); await frames(m.p);
  const box = await m.p.locator('#interact').boundingBox();
  check('Handy: Knopf passt ins Bild', !!box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 760, JSON.stringify(box));
  await m.p.locator('#interact').tap(); await sleep(600); check('Handy: Antippen bestellt', (await m.info()).brewing);
  await m.W(() => window.__advent.world.cafeAct('serve')); await sleep(400);
  await m.W(() => window.__advent.world.cafeAt(-0.75, 1.25, Math.atan2(-(-1.4 + 0.75), -(1.9 - 1.25)), -0.3)); await sleep(700);
  await m.p.locator('#interact').tap(); await sleep(1400); check('Handy: Antippen setzt ans Fenster', (await m.info()).seated);
  await m.p.screenshot({ path: path.join(out, 'cafe-handy-sitzt.png') });
  await m.p.locator('#interact').tap(); await sleep(500); check('Handy: Antippen trinkt', (await m.info()).sips >= 1);

  check('Keine Skriptfehler', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { console.log('FAIL Abbruch ' + e.message); fails++; }
await b?.close(); srv.kill();
console.log(fails ? fails + ' Fehler' : 'Alles in Ordnung'); process.exit(fails ? 1 : 0);
