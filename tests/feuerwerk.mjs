// Feuerwerk am Dorfplatz (feuerwerk.js): Knopf am Baum, Ablauf mit Eröffnung, Mittelteil und Finale, Sticker + Zähler,
// Blick hebt sich, Extra-Salve bei erneutem Zünden, keine Fehler; Screenshots über den Ablauf verteilt
//   node tests/feuerwerk.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3975, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-fw-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const only = process.argv[2];
const b = await chromium.launch({ args: [...GL, '--autoplay-policy=no-user-gesture-required'] });
try {
  for (const [name, opt] of [['desktop', { viewport: { width: 1100, height: 760 } }], ['hoch', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }]]) {
    if (only && only !== name) continue;
    const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Bildfehler|Shader|WebGLProgram|GL_INVALID/.test(m.text())) errs.push(m.text().slice(0, 600)); });
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.fireworksInfo());
    const shot = (s) => p.screenshot({ path: path.join(shots, `FEUERWERK-${name}-${s}.png`), timeout: 180000 });
    const prompt = () => W(() => { const t = document.getElementById('interact'); return t.hidden ? '' : t.textContent; });
    const press = () => (name === 'desktop' ? p.keyboard.press('KeyE') : p.tap('#interact'));
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2000); await W(() => document.getElementById('admin')?.remove());

    check(name + ': anfangs ruhig', (await info()).shows === 0);
    await W(() => { const w = window.__advent.world; w.setPlayer(0, 4.9, 0, -0.05); w.lookAtThing('Feuerwerk', -0.05); }); await sleep(600);
    check(name + ': Knopf am Dorfplatz', /Feuerwerk zünden/.test(await prompt()), await prompt());
    const pitch0 = (await W(() => window.__advent.world.getPlayer())).pitch;
    await press(); await sleep(300);
    let g = await info();
    check(name + ': Show startet', g.shows === 1 && g.planned > 10 && g.end > 8, JSON.stringify(g));
    const step = (s) => W((s) => window.__advent.world.fireworksStep(s), s);
    for (let i = 0, y0 = NaN; i < 60; i++) { await sleep(1000); const y = (await W(() => window.__advent.world.getPlayer())).yaw; if (Math.abs(y - y0) < 1e-3) break; y0 = y; }   // Blick dreht sich zur Bühne (Spieluhr; im Testbrowser zeichnet SwiftShader langsam, darum die Show selbst vorspulen)
    const marks = name === 'desktop' ? [2.2, 3.4, 5.5, 8, 11] : [3.4, 8];
    let t = 0, peak = 0;
    for (const m of marks) { await step(m - t); t = m; g = await info(); peak = Math.max(peak, g.alive); await shot('t' + String(m).replace('.', '_')); }
    const pitch1 = (await W(() => window.__advent.world.getPlayer())).pitch;
    check(name + ': Blick hebt sich zum Himmel', pitch1 > pitch0 + 0.15, pitch0.toFixed(2) + ' -> ' + pitch1.toFixed(2));
    check(name + ': viele Funken', peak > 300 && peak <= g.max, peak + '/' + g.max);
    // Finale: kurz vor dem Weidenvorhang und mittendrin
    for (let i = 0; i < 80 && (await info()).planned > 6; i++) { await step(0.25); g = await info(); peak = Math.max(peak, g.alive); }
    await step(1.0); await shot('finale1');
    for (let i = 0; i < 40 && (await info()).planned > 0; i++) { await step(0.25); g = await info(); peak = Math.max(peak, g.alive); }
    await step(1.6); g = await info(); peak = Math.max(peak, g.alive);
    await shot('finale2'); console.log('  Spitze', peak, 'Funken');
    check(name + ': Finale abgefeuert', g.planned === 0 && g.bursts >= 25, JSON.stringify(g));
    check(name + ': Sticker', await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').fireworks));
    const ev = (await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json()).events?.fireworks;
    check(name + ': Zähler am Server', ev?.count >= 1, JSON.stringify(ev));
    // nochmal zünden, solange es läuft: Extra-Salve statt zweiter Show
    for (let i = 0; i < 40 && ((g = await info()).end > 0 || g.alive > 0); i++) await step(0.5);
    if (name === 'desktop') {
      await W(() => window.__advent.world.fireworks(0, 0, 5)); await sleep(200); const a = await info();
      await W(() => window.__advent.world.fireworks(0, 0, 5)); await sleep(200); const c = await info();
      check('desktop: erneutes Zünden gibt Extra-Salve', a.shows === 2 && c.shows === 2 && c.planned >= 4, JSON.stringify([a, c]));
      await step(3); await shot('salve');
    }
    for (let i = 0; i < 60 && (await info()).alive > 0; i++) await step(0.5);
    g = await info(); check(name + ': danach wieder still', g.alive === 0 && g.rockets === 0, JSON.stringify(g));
    check(name + ': keine Fehler', !errs.length, errs.slice(0, 3).join(' | '));
    await p.context().close();
  }
} finally { await b.close(); srv.kill(); }
console.log(fails ? `${fails} FEHLER` : 'ALLES OK'); process.exit(fails ? 1 : 0);
