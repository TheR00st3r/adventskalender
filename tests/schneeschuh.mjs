// Schneeschuhwanderer (schneeschuh.js), beide Gruppen: Runde frei von Hindernissen und nicht zu steil, eine ganze Runde ohne Hängenbleiben mit allen Rasten,
// Ausweichen vor dem Spieler, keine Fehler in der Konsole
//   node tests/schneeschuh.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3994, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-ss-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /Bildfehler/.test(m.text())) errs.push(m.text().slice(0, 400)); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(2000);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });
  const W = (fn, a) => p.evaluate(fn, a);

  for (const [i, name] of ['Südosten', 'Eisgrotte'].entries()) {
    const r = await W((i) => {
      const w = window.__advent.world, s = w.schneeschuh().gruppe(i), len = s.info().len, trees = w.treeSpots(), rocks = w.rockSpots(); let steil = 0, fest = 0, weg = 0, frei = 99;
      for (let d = 0; d < len; d += 0.5) { const a = s.at(d), c = s.at(d + 2); steil = Math.max(steil, Math.abs(w.groundAt(c.x, c.z) - w.groundAt(a.x, a.z)) / Math.hypot(c.x - a.x, c.z - a.z));
        if (w.solidAt(a.x, a.z)) fest++; if (w.onPath(a.x, a.z, 0)) weg++; for (const t of trees.concat(rocks)) frei = Math.min(frei, Math.hypot(t.x - a.x, t.z - a.z) - t.r); }
      return { len, steil, fest, weg, frei };
    }, i);
    check(name + ': Länge', r.len >= (i ? 100 : 200) && r.len <= 400, r.len.toFixed(0) + ' m');
    check(name + ': ' + 'Steigung höchstens rund 35 %', r.steil <= 0.36, (r.steil * 100).toFixed(0) + ' %');
    check(name + ': ' + 'abseits der Wege und frei begehbar', !r.fest && !r.weg && r.frei > 0.6, JSON.stringify(r));

    const lauf = await W((i) => {
      const s = window.__advent.world.schneeschuh().gruppe(i); let I = s.info(), t = 0, max = 0; const s0 = I.walkers[0].s, still = I.walkers.map(() => 0), rasten = new Set();
      while (I.walkers[0].s - s0 < I.len && t < 900) { s.step(0.2); t += 0.2; I = s.info(); if (I.rast) rasten.add(I.rast); I.walkers.forEach((q, i) => { still[i] = !I.rast && q.v < 0.05 ? still[i] + 0.2 : 0; max = Math.max(max, still[i]); }); }
      return { t, max, rasten: [...rasten], soll: s.rasten.length };
    }, i);
    check(name + ': ' + 'eine Runde ohne Hängenbleiben', lauf.t < 900 && lauf.max < 4, JSON.stringify(lauf));
    check(name + ': alle Rasten', lauf.rasten.length === lauf.soll);

    await W((i) => { const w = window.__advent.world, s = w.schneeschuh().gruppe(i); for (let i = 0; i < 300 && s.info().rast; i++) s.step(0.2); const q = s.at(s.info().walkers[0].s + 3); w.setPlayer(q.x, q.z, Math.atan2(q.tx, q.tz)); window.__q = q; }, i);
    await sleep(800); await p.screenshot({ path: path.join(shots, `SCHNEESCHUH-${i}-nah.png`) });
    const min = await W((i) => new Promise((ok) => { const s = window.__advent.world.schneeschuh().gruppe(i), q = window.__q, t0 = performance.now(); let m = 99; const f = () => { for (const k of s.info().walkers) m = Math.min(m, Math.hypot(k.x - q.x, k.z - q.z)); performance.now() - t0 < 12000 ? requestAnimationFrame(f) : ok(m); }; f(); }), i);
    check(name + ': ' + 'weicht dem Spieler aus', min > 0.7, min.toFixed(2) + ' m');
  }
  check('keine Fehler', !errs.length, errs.slice(0, 3).join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' FEHLER' : 'alles gut'); process.exit(fails ? 1 : 0);
