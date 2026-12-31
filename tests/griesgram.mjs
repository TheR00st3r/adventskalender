// Griesgram (griesgram.js): Zeitplan, Auftritt von Tanne zu Tanne, Flucht bei Nähe und Schneeball, nur zu Fuß draußen, keine Hinweise
//   node tests/griesgram.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3977, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-gg-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });   // sonst stört ab Heiligabend die Nordpol-Meldung
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = zeitraffer(await chromium.launch({ args: GL }));
try {
  for (const [name, opt] of [['desktop', { viewport: { width: 1100, height: 760 } }], ['handy', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }]]) {
    const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Bildfehler|Modell nicht|Nachbearbeitung/.test(m.text())) errs.push(m.text()); });
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(4000);
    await p.evaluate(() => document.getElementById('admin')?.remove());
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.griesgramInfo());
    const until = raffen((cond, ms = 30000) => p.waitForFunction(cond, null, { timeout: ms, polling: 50 }).then(() => true, () => false));
    // Sammelheft ohne die zufällige Sternschnuppe; Meldungen ebenso (auch den Hinweis auf den Gruß aus dem Norden)
    const quiet = () => W(() => { const t = document.getElementById('toast'), x = t.hidden || /Sternschnuppe|Schneesturm|Der Sturm legt sich|Stern \d von|Trixi ist da|Tatzenspuren|mürrische Nachricht|⭐ /.test(t.textContent) ? '' : t.textContent; return x + '|' + Object.keys(JSON.parse(localStorage.getItem('album') || '{}')).filter((k) => k !== 'shooting').join(); });
    // Blick auf ihn richten (Standort bleibt)
    const look = () => W(() => { const w = window.__advent.world, g = w.griesgramInfo(), q = w.getPlayer(); w.setPlayer(q.x, q.z, Math.atan2(-(g.x - q.x), -(g.z - q.z)), -0.05); });
    const dist = () => W(() => { const w = window.__advent.world, g = w.griesgramInfo(), q = w.getPlayer(); return Math.hypot(g.x - q.x, g.z - q.z); });

    let g = await info();
    check(name + ': Modell geladen, noch nicht da, erster Auftritt in 60–150 s', g.model && !g.on && !g.visible && g.nextIn > 30 && g.nextIn <= 150, JSON.stringify(g));
    await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(500);
    const before = await quiet();
    await W(() => window.__advent.world.griesgramSkip(300)); check(name + ': Zeitplan löst von selbst aus', await until(() => window.__advent.world.griesgramInfo().on, 60000), JSON.stringify(await info()));
    g = await info();
    const d0 = await dist();
    check(name + ': erste Tanne 9–40 m weg, 2–4 Tannen', g.route.length >= 2 && g.route.length <= 4 && d0 > 7 && d0 < 48, d0.toFixed(1) + ' m, ' + g.route.length);
    await look(); await sleep(150); await p.screenshot({ path: path.join(shots, `GG-${name}-versteckt.png`) });
    check(name + ': lugt hervor', await until(() => window.__advent.world.griesgramInfo().phase === 'peek')); await sleep(1000); await look(); await sleep(100);
    await p.screenshot({ path: path.join(shots, `GG-${name}-lugt.png`) });
    check(name + ': schleicht zur nächsten Tanne', await until(() => window.__advent.world.griesgramInfo().phase === 'sneak')); await sleep(500); await look(); await sleep(80);
    await p.screenshot({ path: path.join(shots, `GG-${name}-schleicht.png`) });
    check(name + ': verschwindet am Ende', await until(() => !window.__advent.world.griesgramInfo().on, 60000));
    g = await info();
    check(name + ': danach unsichtbar, nächster Auftritt in 60–150 s', !g.visible && g.nextIn > 55 && g.nextIn <= 150, g.nextIn.toFixed(0) + ' s');
    check(name + ': keine Meldung, kein Sticker', (await quiet()) === before, 'vorher ' + before + ' | nachher ' + await quiet());

    // taucht in Blickrichtung auf: mit Blick zu den Tannen liegt die erste Tanne im Bild
    { const off = []; for (const yaw of [3.1, 4.7]) { off.push(await W((yaw) => { const w = window.__advent.world; w.setPlayer(0, 14, yaw, -0.05); return new Promise((r) => setTimeout(() => { w.griesgramNow(); const t = w.griesgramInfo().route[0], q = w.getPlayer(), dx = t.x - q.x, dz = t.z - q.z; r(Math.round(Math.acos((-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.hypot(dx, dz)) * 180 / Math.PI)); }, 400)); }, yaw)); }
      check(name + ': taucht in Blickrichtung auf', off.every((a) => a < 40), off.join('° ') + '°'); }

    // auch im Umland des Dorfes: von Standorten rundum (35–65 m), Blick nach außen bzw. quer, taucht er im Blickfeld auf
    { const res = []; for (const r of [35, 50, 65]) for (let k = 0; k < 8; k++) res.push(await W(async ([r, a]) => { const w = window.__advent.world, x = Math.sin(a) * r, z = Math.cos(a) * r; let best = null;
        for (const turn of [0, 1.57, -1.57]) { const yaw = a + Math.PI + turn; w.setPlayer(x, z, yaw, -0.05); for (let f = 0; f < 3; f++) await new Promise((d) => requestAnimationFrame(d)); if (!w.griesgramNow()) continue; const t = w.griesgramInfo().route[0], q = w.getPlayer(), dx = t.x - q.x, dz = t.z - q.z, off = Math.acos((-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.hypot(dx, dz)) * 180 / Math.PI; if (best === null || off < best) best = off; }
        return { r, d: best === null ? -1 : Math.round(best) }; }, [r, k / 8 * 6.2832]));
      const ok = res.filter((q) => q.d >= 0 && q.d < 40).length; check(name + ': taucht überall im Umland auf, meist im Blickfeld', res.every((q) => q.d >= 0) && ok >= res.length * 0.5, ok + '/' + res.length + ' ' + res.map((q) => q.r + ':' + q.d).join(' ')); }

    // Nahaufnahme + Flucht bei Annäherung
    check(name + ': Test-Haken löst sofort aus', await W(() => window.__advent.world.griesgramNow()));
    await until(() => window.__advent.world.griesgramInfo().phase === 'peek'); await sleep(900);
    const near = await W(() => { const w = window.__advent.world, g = w.griesgramInfo(), t = g.route[0], dx = g.x - t.x, dz = g.z - t.z; const q = w.getPlayer(), ux = q.x - g.x, uz = q.z - g.z, l = Math.hypot(ux, uz); w.setPlayer(g.x + ux / l * 5.6, g.z + uz / l * 5.6, Math.atan2(ux, uz), -0.12); return [g.x, g.z]; });
    await sleep(120); await p.screenshot({ path: path.join(shots, `GG-${name}-nah.png`) });
    await W(() => { const w = window.__advent.world, g = w.griesgramInfo(), q = w.getPlayer(), ux = q.x - g.x, uz = q.z - g.z, l = Math.hypot(ux, uz); w.setPlayer(g.x + ux / l * 4, g.z + uz / l * 4, Math.atan2(ux, uz), -0.12); });
    check(name + ': flieht bei Annäherung', await until(() => ['start', 'flee'].includes(window.__advent.world.griesgramInfo().phase), 3000), JSON.stringify(near));
    await sleep(500); await look(); await sleep(60); await p.screenshot({ path: path.join(shots, `GG-${name}-flucht.png`) });
    const d1 = await dist(); check(name + ': ist nach der Flucht weg', await until(() => !window.__advent.world.griesgramInfo().on, 8000), d1.toFixed(1) + ' m');

    // Schneeball: aus 8 m gezielt werfen
    await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(300); await W(() => window.__advent.world.griesgramNow()); await sleep(300);   // erst mit nachgezogener Kamera auftreten lassen
    let hit = false;
    for (let i = 0; i < 6 && !hit; i++) {
      await W(() => { const w = window.__advent.world, g = w.griesgramInfo(), q = w.getPlayer(), ux = q.x - g.x, uz = q.z - g.z, l = Math.hypot(ux, uz), x = g.x + ux / l * 7, z = g.z + uz / l * 7; w.setPlayer(x, z, Math.atan2(ux, uz), -0.09); });
      await until(() => window.__advent.world.griesgramInfo().phase === 'peek', 8000); await sleep(800); await W(() => { const w = window.__advent.world, g = w.griesgramInfo(), q = w.getPlayer(); w.setPlayer(q.x, q.z, Math.atan2(-(g.x - q.x), -(g.z - q.z)), -0.09); }); await sleep(250);
      await W(() => { const w = window.__advent.world; w.throwBall(); });
      hit = await until(() => ['start', 'flee'].includes(window.__advent.world.griesgramInfo().phase), 1200);
    }
    check(name + ': Schneeball-Treffer verjagt ihn', hit);
    await until(() => !window.__advent.world.griesgramInfo().on, 8000);

    // Übersicht: weg und kein neuer Auftritt
    await W(() => { const w = window.__advent.world; w.setPlayer(0, 14, 0, -0.05); w.griesgramNow(); w.setMode('orbit'); }); await sleep(600);
    check(name + ': in der Übersicht verschwunden', !(await info()).on && !(await info()).visible);
    await W(() => window.__advent.world.griesgramSkip(300)); await sleep(1500); check(name + ': dort auch kein neuer Auftritt', !(await info()).on);
    await W(() => window.__advent.world.setMode('walk'));
    check(name + ': keine Skriptfehler', !errs.length, errs.join(' | '));
    await p.context().close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
