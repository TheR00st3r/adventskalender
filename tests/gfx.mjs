// Testet Grafik-Einstellung und Schatten:  node tests/gfx.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3979, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-gfx-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  b = await chromium.launch({ args: GL });
  const open = async (q) => { const p = await (await b.newContext({ viewport: { width: 900, height: 600 } })).newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.gl = []; p.on('console', (m) => { if (/GL_INVALID|has been removed/.test(m.text())) p.gl.push(m.text()); }); await p.goto(BASE + '/?skipintro' + q); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(800); return p; };
  const info = (p) => p.evaluate(() => ({ ...window.__advent.world.shadowInfo(), gfx: window.__advent.world.getGraphics() }));
  let p = await open('');
  let i = await info(p); check('Automatisch: im Testbrowser ohne Schatten', i.gfx === 'auto' && !i.on, JSON.stringify(i));
  await p.evaluate(() => window.__advent.world.setGraphics('hoch')); await sleep(600); i = await info(p);
  check('Hoch: Schatten an, Lichtquelle wirft, Meshes markiert', i.on && i.light && i.cast > 500 && i.recv > 500 && i.map, JSON.stringify(i));
  { const k = await p.evaluate(() => window.__advent.world.surfaceInfo()); check('Häuser: Schnee, Holz und gestrichenes Holz haben ihre Oberfläche', k[1] > 500 && k[2] > 100 && k[3] > 100, JSON.stringify(k)); }
  check('Hoch: Bodennebel in den Senken, Dorfplatz klar', i.mistOn && i.mist === 3 && i.mistPlaza === 0, JSON.stringify(i));
  const wald = (blick) => p.evaluate((b) => { const w = window.__advent.world; w.setMode('walk'); w.setPlayer(-31, -223, b, 0); return new Promise((r) => setTimeout(() => r(w.forestInfo()), 1200)); }, blick);
  const f = await wald(0), g = await wald(Math.PI); check('Hoch: Wald nah fein, fern einfach, kein Baum fehlt', f.near > 20 && f.far > f.near && f.near + f.far === f.all, JSON.stringify(f));
  check('Hoch: gezeichnet werden nur Bäume in Blickrichtung, nach dem Umdrehen die anderen', f.seen > 0 && g.seen > 0 && f.seen < f.all * 0.7 && g.seen < g.all * 0.7 && f.seen !== g.seen && g.near + g.far === g.all, f.seen + ' / ' + g.seen + ' von ' + f.all);
  check('Hoch: weit entfernte Tannen haben die winzige Form', f.tiny > 200 && f.tiny <= f.far, f.tiny + ' von ' + f.all);
  { const weit = await p.evaluate(async () => { const w = window.__advent.world, S = (ms) => new Promise((r) => setTimeout(r, ms)); w.setPlayer(0, 38, 0, 0); let f; for (let k = 0; k < 150; k++) { await S(200); f = w.farForms(); if (f.ready > 300) break; } return f; });
    check('Weit entfernte Häuser und Bauten zeigen ihre Fernform', weit.ready > 300 && weit.used > 100, JSON.stringify(weit)); }
  await p.evaluate(() => window.__advent.world.setPlayer(0, 12, 0, 0)); await sleep(500);
  check('Hoch: Laternenlicht an, Feuer und Laterne werfen Schatten', i.lampLit > 0 && i.point, JSON.stringify(i));
  await p.evaluate(() => window.__advent.world.setGraphics('gut')); await sleep(600); i = await info(p); check('Gut: Schatten und vier Laternen, ohne Feuerschatten und Eckenschatten', i.on && i.lamps === 4 && !i.point && !i.ao, JSON.stringify(i));
  await p.evaluate(() => window.__advent.world.setGraphics('mittel')); await sleep(600); i = await info(p); check('Mittel: kleine Schatten, zwei Laternen', i.on && i.half < 20 && i.lamps === 2 && i.lampLit <= 2 && !i.point, JSON.stringify(i));
  await p.evaluate(() => window.__advent.world.setGraphics('niedrig')); await sleep(300); i = await info(p); check('Niedrig: Schatten und Laternenlicht aus', !i.on && !i.light && !i.lampLit && i.gfx === 'niedrig', JSON.stringify(i));
  check('Niedrig: kein Bodennebel', !i.mistOn);
  check('Wahl wird gemerkt', await p.evaluate(() => localStorage.getItem('gfx')) === 'niedrig');
  check('Stufenwechsel ohne Treiberfehler (sonst fehlen kurz Häuser und Bäume)', !p.gl.length, p.gl.length + ' ' + (p.gl[0] || '').slice(0, 160));
  await p.evaluate(() => window.__advent.world.setGraphics('quatsch')); i = await info(p); check('Ungültige Wahl ändert nichts', i.gfx === 'niedrig');
  await p.close();
  p = await open('&shadows'); i = await info(p); check('?shadows schaltet Automatik auf Schatten', i.on && i.light, JSON.stringify(i));
  await p.evaluate(() => { document.getElementById('btn-menu')?.click(); document.getElementById('mn-set')?.click(); }); await sleep(500); check('Einstellungen zeigen die Grafikauswahl', await p.evaluate(() => !!document.getElementById('gfx') && document.getElementById('gfx').options.length === 5));
  // Automatik mit vorgegebenen Bildraten: ruckeln = tiefer, flüssig = höher, eine gescheiterte Stufe wird nicht wieder versucht
  { const r = await p.evaluate(() => { const w = window.__advent.world, run = (fps, n, cpu) => { let l; for (let k = 0; k < n; k++) l = w.gfxMeasure(fps, cpu); return l; }; w.setGraphics('auto');
      const start = w.shadowInfo().level, hoch = run(60, 9), zurueck = run(40, 1), bleibt = run(60, 40), gedeckelt = run(32, 20, 5); w.setGraphics('auto'); const zaeh = run(35, 12, 20), tief = run(15, 60), wieder = run(60, 9), gemerkt = JSON.parse(localStorage.getItem('gfxAuto')); w.setGraphics('mittel'); const fest = run(10, 30); return { start, hoch, zurueck, bleibt, gedeckelt, zaeh, tief, wieder, gemerkt, fest }; });
    check('Automatik: flüssig = Stufe höher, Versuch misslungen = zurück und dort bleiben', r.start === 3 && r.hoch === 4 && r.zurueck === 3 && r.bleibt === 3, JSON.stringify(r));
    check('Automatik: bei Ruckeln bis zum Notbetrieb hinunter, Ergebnis gemerkt; feste Wahl bleibt', r.tief === 0 && r.gemerkt.lvl === r.wieder && r.fest === 2, JSON.stringify(r));
    check('Automatik: 35 Bilder je Sekunde sind zu wenig; hält das Gerät die Bildrate selbst niedrig, bleibt die Stufe', r.zaeh === 1 && r.gedeckelt === 3, JSON.stringify(r)); }
  // Offene Seite: Eine gescheiterte Stufe darf nicht alle zehn Minuten wiederkommen (stockte sonst, bis man neu lud)
  { const r = await p.evaluate(() => { const w = window.__advent.world, now = performance.now.bind(performance), run = (fps, n) => { let l; for (let k = 0; k < n; k++) l = w.gfxMeasure(fps, 20); return l; }; let plus = 0; performance.now = () => now() + plus;
      try { w.setGraphics('auto'); while (w.shadowInfo().level > 1) run(15, 1); run(15, 3); plus += 11 * 60000; const einmal = run(60, 12), zurueck = run(40, 1), spaeter = []; for (let k = 0; k < 3; k++) { plus += 11 * 60000; spaeter.push(run(60, 40)); } return { einmal, zurueck, spaeter, gemerkt: JSON.parse(localStorage.getItem('gfxAuto')) }; } finally { delete performance.now; } });
    check('Automatik: nach zehn Minuten ein zweiter Versuch, scheitert er, bleibt es dabei', r.einmal === r.zurueck + 1 && r.spaeter.every((l) => l === r.zurueck) && r.gemerkt.fix === true, JSON.stringify(r)); }
  // Automatik im laufenden Betrieb: Die neue Stufe wird nebenher übersetzt, bis dahin bleibt die alte stehen
  await p.close(); p = await open('&shadows');
  { const lvl = () => p.evaluate(() => window.__advent.world.shadowInfo().level), sofort = await p.evaluate(() => { let l; for (let k = 0; k < 2; k++) l = window.__advent.world.gfxMeasure(35, 20, true); return l; }); let nach = sofort; for (let k = 0; k < 200 && nach === sofort; k++) { await sleep(100); nach = await lvl(); }
    i = await info(p); check('Automatik: Stufe wechselt erst, wenn alles übersetzt ist, ohne Treiberfehler', sofort === 3 && nach === 2 && i.lamps === 2 && !p.gl.length, JSON.stringify({ sofort, nach, lamps: i.lamps }) + ' ' + (p.gl[0] || '').slice(0, 160)); }
  check('Keine Fehler auf der Seite', !p.errs.length, p.errs.slice(0, 3).join(' | '));
} catch (e) { check('Ablauf ohne Abbruch', false, e.message); }
finally { await b?.close(); srv.kill(); }
console.log(fails ? `${fails} FEHLER` : 'Alles gut'); process.exit(fails ? 1 : 0);
