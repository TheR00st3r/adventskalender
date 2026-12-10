// Laternenumzug (lantern.js): Start am Laternenständer, Weg ohne Häuser/Stände, Krippe bzw. (vor der Freischaltung) Weihnachtsmarkt, Laterne nehmen,
// mitsingen, ankommen (Sticker + Zähler), heimkehren, automatischer Start
//   node tests/lantern.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3993, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-lantern-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  for (const [name, opt] of [['desktop', { viewport: { width: 1100, height: 760 } }], ['hoch', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }], ['quer', { viewport: { width: 800, height: 390 }, hasTouch: true, isMobile: true }]]) {
    const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Bildfehler|Modell nicht|Nachbearbeitung|Shader|WebGLProgram/.test(m.text())) errs.push(m.text().slice(0, 600)); });
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.lanternInfo()), step = (s) => W((s) => window.__advent.world.lanternStep(s), s);
    const shot = (s) => p.screenshot({ path: path.join(shots, `LATERNE-${name}-${s}.png`) });
    const prompt = () => W(() => { const t = document.getElementById('interact'); return t.hidden ? '' : t.textContent; });
    const toast = () => W(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
    const press = () => (name === 'desktop' ? p.keyboard.press('KeyE') : p.tap('#interact'));
    const look = (px, pz, x, z, pitch = -0.12) => W(([px, pz, x, z, pitch]) => window.__advent.world.setPlayer(px, pz, Math.atan2(-(x - px), -(z - pz)), pitch), [px, pz, x, z, pitch]);
    const mid = (list) => ({ x: list.reduce((a, m) => a + m.x, 0) / list.length, z: list.reduce((a, m) => a + m.z, 0) / list.length });
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2000); await W(() => document.getElementById('admin')?.remove());
    await W(() => { const t = document.getElementById('toast'); window.__toasts = []; new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });

    let g = await info();
    check(name + ': anfangs kein Umzug', g.phase === 'idle' && !g.carrying && !g.held);
    const s = g.stand;
    await look(s.front.x - (s.x - s.front.x) * 0.9, s.front.z - (s.z - s.front.z) * 0.9, s.x, s.z, -0.05); await sleep(700);
    check(name + ': Knopf am Laternenständer', /Laternenumzug starten/.test(await prompt()), await prompt());
    await shot('staender');
    await press(); await sleep(500); g = await info();
    check(name + ': startet auf Knopfdruck zur Krippe', g.phase === 'gather' && g.dest === 'krippe', JSON.stringify([g.phase, g.dest]));
    check(name + ': Weg gefunden', g.route.len > 15, g.route.len.toFixed(1));
    // der ganze Weg führt an Häusern, Läden, Ständen und Bäumen vorbei: ein Fußgänger wird nirgends weggeschoben
    const bumps = await W((pts) => { const w = window.__advent.world, keep = w.getPlayer(); let n = []; for (const q of pts) { w.setPlayer(q.x, q.z, 0, 0); w.lanternStep(0.01); const a = w.getPlayer(); if (Math.hypot(a.x - q.x, a.z - q.z) > 0.05) n.push(q); } w.setPlayer(keep.x, keep.z, keep.yaw, keep.pitch); return n; }, g.route.pts);
    check(name + ': Weg frei', !bumps.length, JSON.stringify(bumps.slice(0, 4)));

    check(name + ': Laterne nehmen am Ständer', /Laterne nehmen/.test(await prompt()), await prompt());
    await press(); await sleep(600); g = await info();
    check(name + ': trägt sichtbar eine Laterne', g.carrying && g.held);
    await step(8); await sleep(600); g = await info();
    check(name + ': alle aufgestellt', g.marchers.every((m) => m.on) && g.marchers.length >= 6 && g.marchers.some((m) => m.size < 0.8), String(g.marchers.length));
    { const c = mid(g.marchers), r = Math.hypot(c.x, c.z); await look(c.x * (r - 6) / r, c.z * (r - 6) / r, c.x, c.z); await sleep(900); await shot('aufstellung'); }
    await step(7); await sleep(400); g = await info();
    // unterwegs lässt sich die Laterne auch direkt bei der Reihe nehmen (erst zurückhängen)
    if (g.phase === 'out') {
      await look(s.front.x, s.front.z, s.x, s.z, -0.05); await sleep(500); await press(); await sleep(400);
      check(name + ': Laterne zurückhängen', !(await info()).carrying);
      const m = (await info()).marchers[5], r = Math.hypot(m.x, m.z); await look(m.x * (r - 2) / r, m.z * (r - 2) / r, m.x, m.z, -0.3); await sleep(250);
      check(name + ': Knopf „mitlaufen“ unterwegs', /mitlaufen|Laterne nehmen/.test(await prompt()), await prompt());
      await press(); await sleep(400); check(name + ': mitgelaufen mit Laterne', (await info()).carrying);
    }
    check(name + ': unterwegs und singt', g.phase === 'out' && !!g.singing, JSON.stringify([g.phase, g.singing]));
    check(name + ': Liedzeile und Mitsingen-Knopf', await W(() => !document.getElementById('lz-hud').hidden && /„/.test(document.getElementById('lz-line').textContent)), await W(() => document.getElementById('lz-line').textContent));
    // neben dem Zug mitlaufen
    { const m = g.marchers[3], r = Math.hypot(m.x, m.z), t = g.marchers[1]; await look(m.x * (r - 3) / r, m.z * (r - 3) / r, t.x, t.z); await sleep(900); await shot('unterwegs'); }
    if (name === 'desktop') await p.keyboard.press('KeyL'); else await p.tap('#lz-sing');
    await sleep(300);
    check(name + ': mitsingen', (await info()).joined && /singst mit/.test(await W(() => document.getElementById('lz-sing').textContent)));
    let off = 0; for (let i = 0; i < 80 && (await info()).phase === 'out'; i++) { await step(1); off = Math.max(off, 1); }
    await sleep(300); g = await info();
    check(name + ': an der Krippe angekommen', g.phase === 'stay', g.phase);
    const c = g.center;
    check(name + ': stehen vor der Krippe', g.marchers.every((m) => { const d = Math.hypot(m.x - c.x, m.z - c.z); return d > 2 && d < 6; }), g.marchers.map((m) => Math.hypot(m.x - c.x, m.z - c.z).toFixed(1)).join(' '));
    { const m = mid(g.marchers), l = Math.hypot(m.x - c.x, m.z - c.z), d = name === 'hoch' ? 8.5 : 7.5; await look(c.x + (m.x - c.x) / l * d, c.z + (m.z - c.z) / l * d, c.x, c.z); await step(0.3); await sleep(900); await shot('krippe'); }
    check(name + ': Meldung angekommen', await W(() => window.__toasts.some((x) => /Angekommen/.test(x))));
    await sleep(700);
    check(name + ': Sticker', await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').lantern));
    const ev = (await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json()).events?.lantern;
    check(name + ': Zähler am Server', ev?.count >= 1, JSON.stringify(ev));
    for (let i = 0; i < 40 && (await info()).phase === 'stay'; i++) await step(1);
    await step(12); g = await info();
    check(name + ': Heimweg', g.phase === 'back', g.phase);
    for (let i = 0; i < 100 && (await info()).phase !== 'idle'; i++) await step(1);
    await sleep(400); g = await info();
    check(name + ': daheim, Laterne weg', g.phase === 'idle' && !g.carrying && !g.held && await W(() => document.getElementById('lz-hud').hidden), g.phase);

    // vor der Freischaltung der Krippe: zum Weihnachtsmarkt
    await W(() => window.__advent.world.setDay('2026-11-28', {})); await W(() => window.__advent.world.lanternStart()); g = await info();
    check(name + ': ohne Krippe zum Weihnachtsmarkt', g.phase === 'gather' && g.dest === 'markt', JSON.stringify([g.phase, g.dest]));
    for (let i = 0; i < 90 && (await info()).phase !== 'stay'; i++) await step(1);
    g = await info();
    check(name + ': am Markt angekommen', g.phase === 'stay' && g.marchers.every((m) => Math.hypot(m.x - g.center.x, m.z - g.center.z) < 5.5), g.marchers.map((m) => Math.hypot(m.x - g.center.x, m.z - g.center.z).toFixed(1)).join(' '));
    { const m = g.center, l = Math.hypot(m.x, m.z); await look(m.x - m.z / l * 6, m.z + m.x / l * 6, m.x, m.z, -0.15); await step(0.3); await sleep(900); await shot('markt'); }
    for (let i = 0; i < 200 && (await info()).phase !== 'idle'; i++) await step(1);
    // von selbst
    await W(() => { window.__advent.world.setPlayer(0, 14, 0, -0.05); window.__advent.world.lanternNext(1); }); await sleep(2500); g = await info();
    check(name + ': startet auch von selbst, dezent angekündigt', g.phase === 'gather' && /Laternenumzug/.test(await toast()), JSON.stringify([g.phase, await toast()]));
    check(name + ': keine Skriptfehler', !errs.length, errs.join(' | '));
    await p.context().close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
