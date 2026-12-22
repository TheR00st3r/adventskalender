// Verlorene Geschenke (lostgift.js): fällt beim Verscheuchen aus dem Sack, liegt frei im Schnee, aufheben, tragen, der richtige Dorfbewohner holt es ab,
// übersteht Neuladen, nur eines, Sticker + Zähler
//   node tests/lostgift.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3991, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-lost-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
for (const d of (await (await fetch(BASE + '/api/state')).json()).doors.filter((d) => d.unlocked)) await fetch(`${BASE}/api/door/${d.n}/open`, { method: 'POST' });   // sonst startet man nach dem Neuladen am heutigen Türchen im Dorf und der Empfänger kommt schon beim Laden
const b = zeitraffer(await chromium.launch({ args: GL }));
try {
  for (const [name, opt] of [['desktop', { viewport: { width: 1100, height: 760 } }], ['handy', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }]]) {
    const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Bildfehler|Modell nicht|Nachbearbeitung/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.lostInfo());
    const until = raffen((cond, ms = 30000, a) => p.waitForFunction(cond, a, { timeout: ms, polling: 50 }).then(() => true, () => false));
    const load = async () => { await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2500); await W(() => document.getElementById('admin')?.remove()); };
    const shot = (s) => p.screenshot({ path: path.join(shots, `GESCHENK-${name}-${s}.png`) });
    // d Meter vor (x, z) in Richtung Dorf stehen und hinschauen
    const stand = (x, z, d, pitch) => W(([x, z, d, pitch]) => { const w = window.__advent.world, l = Math.hypot(x, z) || 1, px = x - x / l * d, pz = z - z / l * d; w.setPlayer(px, pz, Math.atan2(-(x - px), -(z - pz)), pitch); }, [x, z, d, pitch]);
    // von der freiesten Seite aus ansehen (nicht durch eine Tanne hindurch)
    const view = (x, z, d, pitch) => W(([x, z, d, pitch]) => { const w = window.__advent.world, T = w.treeSpots(); let best = null, bc = -1e9;
      for (let a = 0; a < 6.28; a += 0.4) { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; let c = 99; for (let k = 0.2; k <= 1; k += 0.2) for (const t of T) c = Math.min(c, Math.hypot(x + (px - x) * k - t.x, z + (pz - z) * k - t.z) - t.r * 1.8); if (c > bc) { bc = c; best = [px, pz]; } }
      w.setPlayer(best[0], best[1], Math.atan2(-(x - best[0]), -(z - best[1])), pitch); }, [x, z, d, pitch]);
    const toast = () => W(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
    const prompt = () => W(() => { const t = document.getElementById('interact'); return t.hidden ? '' : t.textContent; });
    const press = () => name === 'handy' ? p.tap('#interact') : p.keyboard.press('KeyE');

    await p.goto(BASE + '/?skipintro'); await load();
    let g = await info();
    check(name + ': anfangs nichts verloren', g.state === '' && !g.visible && !g.held && !g.runner, JSON.stringify(g.state));

    // ohne Glück kein Geschenk
    const scare = async () => {
      await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(500);
      await W(() => window.__advent.world.griesgramNow());
      await until(() => window.__advent.world.griesgramInfo().phase === 'peek');
      await W(() => { const w = window.__advent.world, g = w.griesgramInfo(), q = w.getPlayer(), ux = q.x - g.x, uz = q.z - g.z, l = Math.hypot(ux, uz); w.setPlayer(g.x + ux / l * 4, g.z + uz / l * 4, Math.atan2(ux, uz), -0.2); });
      await until(() => ['start', 'flee'].includes(window.__advent.world.griesgramInfo().phase), 5000);
    };
    await W(() => window.__advent.world.lostChance(0)); await scare();
    check(name + ': nicht jedes Mal fällt etwas', (await info()).state === '');
    await until(() => !window.__advent.world.griesgramInfo().on, 8000);

    await W(() => window.__advent.world.lostChance(1)); const before = await toast(); await scare(); await sleep(250);
    g = await info();
    check(name + ': beim Verscheuchen fällt ein Geschenk', g.state === 'lie' && !!g.to, JSON.stringify({ s: g.state, to: g.to, x: g.x, z: g.z }));
    await shot('faellt'); await sleep(900);
    check(name + ': still, ohne Meldung', (await toast()) === before || !/Geschenk/.test(await toast()), await toast());
    check(name + ': liegt', !(await info()).falling && (await info()).visible);
    await until(() => !window.__advent.world.griesgramInfo().on, 8000);
    check(name + ': nur eines gleichzeitig', !(await W(() => window.__advent.world.lostDrop(5, 14))));
    const spot = { x: g.x, z: g.z };
    await view(g.x, g.z, 11, -0.1); await sleep(900); await shot('liegt-fern');
    await view(g.x, g.z, 3.4, -0.4); await sleep(900); await shot('liegt-nah');

    await p.reload(); await load(); g = await info();
    check(name + ': liegt nach dem Neuladen noch dort', g.state === 'lie' && g.visible && g.x === spot.x && g.z === spot.z, JSON.stringify([g.x, g.z, spot]));

    await view(g.x, g.z, 1.7, -0.6);
    check(name + ': Knopf „aufheben“', await until(() => /Geschenk aufheben/.test(document.getElementById('interact').textContent) && !document.getElementById('interact').hidden, 5000), await prompt());
    await sleep(300); await shot('aufheben'); await press(); await sleep(500);
    g = await info();
    check(name + ': aufgehoben und sichtbar getragen', g.state === 'carry' && g.held && !g.visible, JSON.stringify({ s: g.state, h: g.held }));
    check(name + ': Meldung nennt den Namen vom Anhänger', (await toast()).includes('„Gehört ' + g.to + '“'), await toast());
    await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(700); await shot('getragen');

    await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(600);
    await W(() => window.__advent.world.setMode('orbit')); await sleep(500);
    check(name + ': in der Übersicht verstaut', !(await info()).held && !(await info()).runner);
    await W(() => window.__advent.world.setMode('walk'));
    await W(() => window.__advent.world.startSled()); await sleep(500); check(name + ': auf dem Schlitten verstaut', !(await info()).held);
    await W(() => window.__advent.world.stopSled());

    const owner = g.to;
    await p.reload(); await load(); await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(600); g = await info();
    check(name + ': nach dem Neuladen noch in der Hand, gleicher Name', g.state === 'carry' && g.held && g.to === owner, JSON.stringify({ s: g.state, to: g.to }));
    check(name + ': Empfänger kommt angelaufen', await until(() => window.__advent.world.lostInfo().runner, 5000));
    const run = (await info()).runner;
    check(name + ': es ist der Richtige', run?.name === owner, JSON.stringify(run));
    await sleep(700); await shot('angelaufen');
    check(name + ': holt es selbst ab', await until(() => window.__advent.world.lostInfo().state === '', 60000));
    await sleep(450); await shot('dank');
    g = await info();
    check(name + ': zurückgegeben', g.state === '' && !g.held && g.n === 1 && !g.runner, JSON.stringify({ s: g.state, n: g.n }));
    const bubble = await W(() => [...document.querySelectorAll('.bubble')].map((e) => e.textContent).join(' | '));
    check(name + ': Dankeszeile', bubble.startsWith(owner + ':') && bubble.includes('❤'), bubble);
    check(name + ': Meldung und Sticker', (await toast()).includes(owner) && await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').finder), await toast());
    await sleep(600);
    const ev = (await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json()).events?.lostgift;
    check(name + ': Zähler am Server', ev?.count >= 1, JSON.stringify(ev));
    await p.reload(); await load(); g = await info();
    check(name + ': danach bleibt es weg', g.state === '' && !g.visible && !g.held && g.n === 1);
    // auch ohne Verscheuchen: unterwegs beim Weiterschleichen
    await W(() => window.__advent.world.lostChance(1)); await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(500);
    await W(() => window.__advent.world.griesgramNow());
    check(name + ': fällt auch beim Schleichen', await until(() => window.__advent.world.lostInfo().state === 'lie', 40000), JSON.stringify((await info()).state));
    check(name + ': keine Skriptfehler', !errs.length, errs.join(' | '));
    await p.context().close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
