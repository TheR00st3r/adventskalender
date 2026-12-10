// Testet die Buchhandlung von innen (hinein und hinaus, Regal, Eule, Büchertisch, Kamin, Lampe, Fenster, Lesesessel mit Umblättern, Handyformat):  node tests/bookshop.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3991, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-books-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  b = await chromium.launch({ args: GL });
  const errs = [];
  const open = async (opts) => {
    const p = await (await b.newContext(opts)).newPage(); p.on('pageerror', (e) => errs.push(e.message));
    const W = (fn, a) => p.evaluate(fn, a);
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500);
    await W(() => document.getElementById('admin')?.remove());
    return { p, W, info: () => W(() => window.__advent.world.booksInfo()) };
  };
  const { p, W, info } = await open({ viewport: { width: 1100, height: 760 } });
  const toast = () => W(() => document.getElementById('toast')?.textContent || '');
  const inside = () => p.waitForFunction(() => { const i = window.__advent.world.booksInfo(); return i.inside && !i.fading; }, null, { timeout: 60000 });

  // ---- hinein
  const pl = await W(() => window.__advent.world.booksPlace()); check('Buchhandlung steht', !!pl);
  await W(([d, c]) => window.__advent.world.setPlayer(d.x, d.z, Math.atan2(-(c.x - d.x), -(c.z - d.z))), [pl.door, pl]); await sleep(900);
  const l0 = await p.locator('#interact').textContent(); check('Knopf an der Tür', /In die Buchhandlung/.test(l0), l0);
  await p.keyboard.press('KeyE'); await inside(); await sleep(900);
  check('Drinnen, Willkommen', /Eulenfeder/.test(await toast()) && await W(() => document.body.classList.contains('books')), await toast());
  await p.screenshot({ path: path.join(out, 'books-laden.png') });
  const at = async (x, z, tx, tz, pitch = -0.15) => { await W(([x, z, yaw, pitch]) => window.__advent.world.booksAt(x, z, yaw, pitch), [x, z, Math.atan2(-(tx - x), -(tz - z)), pitch]); await sleep(500); return (await info()).prompt || ''; };
  const spot = async (name, args, word) => { const l = await at(...args); check('Knopf: ' + name, l.includes(word), l); return l; };

  await spot('Regal links', [-1.9, 0.3, -2.8, 0.3], 'Regal');
  await p.keyboard.press('KeyE'); await sleep(400); check('Stöbern zeigt ein Gedicht (Meldung „bookshop“)', /Eichendorff/.test(await toast()) && (await info()).shelves === 1, await toast());
  await p.keyboard.press('KeyE'); await sleep(400); check('Nächstes Gedicht', /Storm/.test(await toast()), await toast());
  await p.screenshot({ path: path.join(out, 'books-regal.png') });
  await spot('Regal hinten', [-1.9, -1.6, -1.9, -2.4], 'Regal');
  await spot('Eule', [1.25, 0.2, 2.2, 0.15, -0.25], 'Eule');
  await p.keyboard.press('KeyE'); await sleep(300); check('Die Eule antwortet', (await info()).owl > 0 && /Schuhu/.test(await toast()), await toast());
  await p.screenshot({ path: path.join(out, 'books-eule.png') });
  await spot('Büchertisch', [0.4, 1.35, 0.4, 0.4, -0.45], 'Büchertisch');
  await p.keyboard.press('KeyE'); await sleep(300); check('Büchertisch: ein Buchtitel', /„/.test(await toast()), await toast());
  await spot('Kamin', [0.1, -1.3, 0, -2.3, -0.35], 'Kamin');
  await p.keyboard.press('KeyE'); await sleep(500); check('Am Kamin aufwärmen', (await info()).boost > 3);
  await p.screenshot({ path: path.join(out, 'books-kamin.png') });
  await spot('Leselampe', [-1.4, -1.75, -2.2, -1.12, -0.1], 'Leselampe');
  const lamp0 = (await info()).lamp; await p.keyboard.press('KeyE'); await sleep(300); check('Lampe schaltet', (await info()).lamp !== lamp0);
  await p.keyboard.press('KeyE'); await sleep(300); check('Lampe wieder an', (await info()).lamp === lamp0);
  await spot('Schaufenster', [-1.25, 1.5, -1.25, 2.6, 0], 'Schaufenster');
  await p.screenshot({ path: path.join(out, 'books-fenster.png') });
  { await at(0.4, 0.4, 0.4, -1); const q = (await info()).pos; check('Der Büchertisch ist kein Durchgang', q.z < 0.06 - 0.27 || q.z > 0.74 + 0.27 || q.x < -0.25 - 0.27 || q.x > 1.05 + 0.27, `${q.x.toFixed(2)} ${q.z.toFixed(2)}`); }
  { await at(2.4, 0.1, 0, 0); const q = (await info()).pos; check('Hinter den Ladentisch geht niemand', q.x < 1.6, q.x.toFixed(2)); }
  // Blick durch den Laden aus der hinteren Ecke
  await at(2.2, -0.75, -1.2, 1.2, -0.12); await p.screenshot({ path: path.join(out, 'books-ueberblick.png') });
  await at(-1.6, 1.6, 1.0, -1.5, -0.12); await p.screenshot({ path: path.join(out, 'books-ueberblick2.png') });

  // ---- Lesesessel
  await spot('Lesesessel', [-0.7, -1.4, -1.55, -0.95, -0.3], 'Lesesessel');
  await p.keyboard.press('KeyE'); await sleep(1500); let c = await info();
  check('Sitzt im Sessel, Buch offen', c.seated && c.book && (c.prompt || '').includes('Umblättern'), JSON.stringify({ seated: c.seated, book: c.book, prompt: c.prompt }));
  check('Lesen meldet das Gedicht', /„/.test(await toast()), await toast());
  await p.screenshot({ path: path.join(out, 'books-lesen.png') });
  const pg = c.page, rd = c.read; await p.keyboard.press('KeyE'); await sleep(350); await p.screenshot({ path: path.join(out, 'books-umblaettern.png') }); await sleep(900);
  c = await info(); check('Umblättern: nächstes Gedicht', c.page === (pg + 1) % c.poems && c.read === rd + 1 && !c.flipping, `${pg} -> ${c.page} (${c.title})`);
  await p.screenshot({ path: path.join(out, 'books-lesen2.png') });
  await p.keyboard.press('Escape'); await sleep(500); c = await info(); check('Esc steht auf, Buch zu', !c.seated && !c.book);
  const album = await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')));
  check('Sammelheft: Sticker „Wintergedicht“', album.includes('books'), album.join(', '));

  // ---- hinaus
  await spot('Tür', [1.6, 1.5, 1.6, 2.6, -0.05], 'draußen');
  await p.keyboard.press('KeyE'); await p.waitForFunction(() => !window.__advent.world.booksInfo().on, null, { timeout: 20000 }); await sleep(600);
  const q = await W(() => window.__advent.world.getPlayer());
  check('Wieder draußen vor der Tür', Math.hypot(q.x - pl.door.x, q.z - pl.door.z) < 0.3 && !(await W(() => document.body.classList.contains('books'))));
  check('Blick vom Laden weg: kein Knopf', await p.locator('#interact').isHidden());
  await W(([d, c]) => window.__advent.world.setPlayer(d.x, d.z, Math.atan2(-(c.x - d.x), -(c.z - d.z))), [pl.door, pl]); await sleep(700);
  check('Umgedreht: wieder der Türknopf', /In die Buchhandlung/.test(await p.locator('#interact').textContent()));
  await W(() => window.__advent.world.booksEnter()); await inside(); await sleep(500);
  await W(() => window.__advent.world.focusDoor(1, 0.4)); await sleep(1200);
  check('Zum Türchen springen verlässt den Laden', !(await info()).on && await W(() => !document.body.classList.contains('books')));

  // ---- Handy hochkant
  const m = await open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  await m.W(() => window.__advent.world.booksEnter()); await m.p.waitForFunction(() => { const i = window.__advent.world.booksInfo(); return i.inside && !i.fading; }, null, { timeout: 60000 });
  await m.p.screenshot({ path: path.join(out, 'books-handy-laden.png') });
  await m.W(() => window.__advent.world.booksAt(-0.7, -1.4, Math.atan2(-(-1.55 + 0.7), -(-0.95 + 1.4)), -0.3)); await sleep(900);
  const box = await m.p.locator('#interact').boundingBox();
  check('Handy: Knopf passt ins Bild', !!box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 760, JSON.stringify(box));
  await m.p.locator('#interact').tap(); await sleep(1600); check('Handy: Antippen setzt in den Sessel', (await m.info()).seated);
  await m.p.screenshot({ path: path.join(out, 'books-handy-lesen.png') });
  await m.p.locator('#interact').tap(); await sleep(1300); check('Handy: Antippen blättert um', (await m.info()).read >= 2);

  check('Keine Skriptfehler', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { console.log('FAIL Abbruch ' + e.message); fails++; }
await b?.close(); srv.kill();
console.log(fails ? fails + ' Fehler' : 'Alles in Ordnung'); process.exit(fails ? 1 : 0);
