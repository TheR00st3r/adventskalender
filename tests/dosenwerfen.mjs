// Dosenwerfen am Weihnachtsmarkt: Bude frei und gut zu sehen, werfen (Antippen, Wischen, Maus, Tasten), Runden, Rekord, neu spielen,
// Sticker und Zähler, mit Schwips spielbar, Bedienelemente überlappen nicht und die Dosen bleiben frei (Handy hoch/quer, kleines Handy, Desktop).
//   node tests/dosenwerfen.mjs        (Screenshots landen in ../screenshots, Präfix DW)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3962, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-dw-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms = 30000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(80); } return false; };
const ELEMS = ['.hud-buttons', '#hud h1', '#stars', '#album-chip', '#minimap', '#joy', '#look', '#actions', '#interact', '#bell', '#dw-hud', '#toast'];
const SCREENS = [['desktop', { viewport: { width: 1280, height: 800 } }, false], ['hoch', { ...devices['Pixel 7'] }, true], ['quer', { ...devices['Pixel 7 landscape'] }, true], ['klein', { ...devices['iPhone SE'] }, true], ['klein-quer', { ...devices['iPhone SE landscape'] }, true], ['breit', { viewport: { width: 2576, height: 1400 } }, false]];
const only = process.argv[2];

const b = await chromium.launch({ args: GL });
try {
  for (const [name, opts, touch] of SCREENS.filter((s) => !only || s[0] === only)) {
    const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Dosenwerfen:|Bildfehler|Shader/.test(m.text())) errs.push(m.text()); });
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.dosenInfo()), shot = (n) => p.screenshot({ path: path.join(shots, `DW-${name}-${n}.png`) });
    const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500); await W(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); }); };
    const stand = (d = 2.6, side = 0) => W(([d, side]) => { const w = window.__advent.world, i = w.dosenInfo(), x = i.x + i.fx * d + i.fz * side, z = i.z + i.fz * d - i.fx * side; w.setPlayer(x, z, Math.atan2(x - i.x, z - i.z), -0.05); }, [d, side]);
    const press = async (sel) => { if (touch) await p.locator(sel).tap({ force: true }); else await p.locator(sel).click({ force: true }); };
    const toss = async ([x, y]) => { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); };
    const ready = () => poll(async () => { const i = await info(); return !i.flying && (i.phase !== 'throw' || i.balls > 0); });
    // Ziel: zwischen zwei benachbarte Dosen der untersten stehenden Reihe, sonst auf die einzelne
    const target = async () => {
      const s = (await info()).cans.filter((c) => !c.down), low = Math.min(...s.map((c) => c.y)), row = s.filter((c) => c.y < low + 0.05).sort((a, z) => a.bx - z.bx);
      const pairs = row.slice(1).map((c, i) => [row[i], c]).filter(([a, z]) => z.bx - a.bx < 0.25), mid = pairs[Math.floor((pairs.length - 1) / 2)] || [row[0], row[0]];
      return [(mid[0].screen[0] + mid[1].screen[0]) / 2, (mid[0].screen[1] + mid[1].screen[1]) / 2];
    };
    const playRound = async () => {
      const n = (await info()).round;
      for (let k = 0; k < 3; k++) {
        await ready(); await sleep(900); const i = await info(); if (i.phase !== 'throw' || i.round !== n) break;
        await toss(await target()); await poll(async () => !(await info()).flying, 3000); await sleep(500);
      }
      return poll(async () => (await info()).round === n + 1 && (await info()).phase === 'throw', 8000);
    };
    // ins Leere werfen, bis keine Bälle mehr da sind
    const waste = async () => { for (let k = 0; k < 3; k++) { await ready(); if ((await info()).phase !== 'throw') break; const i = await info(), c = i.cans.find((q) => !q.down); await toss([c.screen[0] + (c.bx > 0 ? -1 : 1) * 4, Math.max(120, c.screen[1] - (name.includes('quer') ? 110 : 220))]); await sleep(300); } return poll(async () => (await info()).phase === 'over', 8000); };
    const layout = () => W((E) => { const out = {}; for (const s of E) { const e = document.querySelector(s); if (!e || e.closest('[hidden]') || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width >= 1) out[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; } return { els: out, vw: innerWidth, vh: innerHeight, cans: window.__advent.world.dosenInfo().cans.filter((c) => !c.down).map((c) => c.screen), top: document.elementFromPoint(...window.__advent.world.dosenInfo().cans.find((c) => !c.down).screen)?.id }; }, ELEMS);
    const judge = (label, m) => {
      const n = Object.keys(m.els), bad = [];
      for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = m.els[n[i]], c = m.els[n[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) bad.push(`${n[i]} × ${n[j]} (${Math.round(ox)}×${Math.round(oy)}px)`); }
      check(`${name}: ${label} ohne Überlappungen`, n.includes('#dw-hud') && !bad.length, bad.join('; '));
      check(`${name}: ${label} im sichtbaren Bereich`, n.every((s) => { const e = m.els[s]; return e.l >= -1 && e.t >= -1 && e.r <= m.vw + 1 && e.b <= m.vh + 1; }), JSON.stringify(m.els['#dw-hud']));
      const free = m.cans.every(([x, y]) => x > 8 && x < m.vw - 8 && y > 8 && y < m.vh - 8 && n.every((s) => { const e = m.els[s]; return x < e.l || x > e.r || y < e.t || y > e.b; }));
      check(`${name}: ${label} alle Dosen frei sichtbar und antippbar`, free && m.top === 'dw-pad', JSON.stringify(m.cans.map((c) => c.map(Math.round))) + ' ' + m.top);
      if (m.cans.length < 2) return;   // am Ende steht manchmal nur noch eine Dose
      const w = Math.hypot(m.cans[1][0] - m.cans[0][0], m.cans[1][1] - m.cans[0][1]);
      check(`${name}: ${label} Dosen groß genug`, w >= 26, Math.round(w) + ' px Abstand');
    };
    await load();
    let i = await info();
    if (name === 'desktop') {
      const free = await W(() => {
        const w = window.__advent.world, i = w.dosenInfo(), f = w.features, near = (list) => Math.min(...list);
        const spots = []; for (const s of [-1.3, 0, 1.3]) for (const d of [0.5, -0.85, 1.6]) spots.push([i.x + i.fz * s + i.fx * d, i.z - i.fx * s + i.fz * d]);
        return { trees: near(w.treeSpots().map((t) => Math.hypot(t.x - i.x, t.z - i.z) - t.r)), paths: spots.filter(([x, z]) => w.onPath(x, z, -0.25)).length,
          other: f.things.filter((t) => !/Dosenwerfen/.test(t.label)).map((t) => [+Math.hypot(t.x - i.x, t.z - i.z).toFixed(2), t.label]).sort((a, b) => a[0] - b[0])[0],
          stall: near([f.stall, ...f.village.stalls].map((s) => Math.hypot(s.x - i.x, s.z - i.z))), market: Math.hypot(f.village.market.x - i.x, f.village.market.z - i.z) };
      });
      check('Platz: am Markt, frei von Bäumen, Aktionen, Wegen und Ständen', free.trees > 1.2 && free.paths === 0 && free.other[0] > 2.6 && free.stall > 3.2 && free.market < 8, JSON.stringify(free) + ' ' + JSON.stringify({ x: i.x.toFixed(1), z: i.z.toFixed(1) }));
      const ride = await W(async () => { const w = window.__advent.world, i = w.dosenInfo(), len = w.rideInfo().len; let d = 1e9; for (let s = 0; s < len; s += 1) { w.rideSkipTo(s); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const q = w.rideInfo(); d = Math.min(d, Math.hypot(q.x - i.x, q.z - i.z)); } w.rideSkipTo(0); return { len, d }; });
      check('Rentierschlitten fährt an der Bude vorbei, nicht hindurch', ride.d > 3, JSON.stringify(ride));
      await W(() => { const w = window.__advent.world, m = w.features.village.market, i = w.dosenInfo(); w.setPlayer(m.x, m.z, Math.atan2(m.x - i.x, m.z - i.z), -0.06); }); await sleep(900); await shot('0-marktmitte');
      await W(() => { const w = window.__advent.world, i = w.dosenInfo(); w.setPlayer(-11.2, 7.6, Math.atan2(-11.2 - i.x, 7.6 - i.z), -0.06); }); await sleep(900); await shot('0-vom-dorf');
    }
    await stand(); await sleep(900);
    check(`${name}: Knopf an der Bude`, await poll(async () => (await p.locator('#interact').isVisible()) && /Dosenwerfen spielen/.test(await p.locator('#interact').innerText())));
    await shot('1-knopf');
    if (touch) await press('#interact'); else await p.keyboard.press('KeyE');
    check(`${name}: Spiel läuft, Runde 1 mit sechs Dosen und drei Bällen`, await poll(async () => { const i = await info(); return i.on && i.round === 1 && i.balls === 3 && i.cans.length === 6; }, 5000));
    await sleep(1500);
    judge('Runde 1', await layout());
    await shot('2-runde1');
    // erster Wurf: Dosen fallen
    await toss(await target());
    check(`${name}: Ball fliegt`, (await info()).balls === 2);
    check(`${name}: Dosen fallen und geben Punkte`, await poll(async () => { const i = await info(); return !i.flying && i.points >= 30 && i.cans.some((c) => c.down); }, 3000), JSON.stringify((await info()).points));
    await sleep(250); await shot('3-fallen');
    check(`${name}: Runde 1 geschafft`, await playRound(), JSON.stringify(await info()));
    check(`${name}: Runde 2 geschafft (wackelt)`, await playRound(), JSON.stringify((await info()).cans));
    i = await info(); check(`${name}: Runde 3 mit zehn Dosen`, i.round === 3 && i.cans.length === 10);
    await sleep(900); await shot('4-runde3'); judge('Runde 3', await layout());
    check(`${name}: Runde 3 geschafft`, await playRound(), JSON.stringify(await info()));
    check(`${name}: Sticker „Dosenkönig“`, await poll(async () => W(() => !!JSON.parse(localStorage.getItem('album') || '{}').cans), 5000));
    i = await info(); check(`${name}: Runde 4 fährt hin und her`, i.round === 4 && i.spec.amp > 0.3);
    const x0 = i.cans[0].x; check(`${name}: das Brett bewegt sich`, await poll(async () => Math.abs((await info()).cans[0].x - x0) > 0.15, 5000));
    await shot('5-faehrt');
    check(`${name}: nach drei Fehlwürfen ist Schluss`, await waste(), JSON.stringify(await info()));
    await sleep(900); await shot('6-ende');
    judge('Am Ende', await layout());
    i = await info(); const best = i.points;
    check(`${name}: Rekord gemerkt`, i.best === best && best > 300 && new RegExp(best + ' Punkte').test(await p.locator('#dw-record').innerText()), String(best));
    await press('#dw-new');
    check(`${name}: sofort neu`, await poll(async () => { const i = await info(); return i.on && i.round === 1 && i.points === 0 && i.balls === 3 && i.cans.every((c) => !c.down); }, 4000));
    if (touch) {   // Wischen: von unten kurz und schnell Richtung Dosen
      await sleep(600);
      const [tx, ty] = await target(), cdp = await ctx.newCDPSession(p), at = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const sy = ty + 70, ex = tx, ey = sy - (sy - ty) / 1.35;
      await at('touchStart', tx, sy); await at('touchMove', ex, (sy + ey) / 2); await at('touchMove', ex, ey); await at('touchEnd');
      check(`${name}: Wischen wirft`, await poll(async () => { const i = await info(); return i.balls === 2 && !i.flying && i.cans.some((c) => c.down); }, 3000), JSON.stringify(await info()));
    } else {   // Tasten: Fadenkreuz schieben, Leertaste wirft
      await sleep(600);
      const pos = () => W(() => { const r = document.getElementById('dw-cross').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await p.mouse.move(640, 300); await sleep(200); const a = await pos();
      await p.keyboard.down('ArrowLeft'); await sleep(250); await p.keyboard.up('ArrowLeft'); await sleep(200); const c = await pos();
      check('Pfeiltasten schieben das Fadenkreuz', c[0] < a[0] - 20, `${a[0] | 0} -> ${c[0] | 0}`);
      const t = await target(); await p.mouse.move(t[0], t[1]); await sleep(200); await p.keyboard.press('Space');
      check('Leertaste wirft', await poll(async () => { const i = await info(); return i.balls === 2 && !i.flying && i.cans.some((q) => q.down); }, 3000));
    }
    if (touch) await press('#dw-exit'); else await p.keyboard.press('Escape');
    i = await info(); check(`${name}: beendet, zurück zum Spaziergang`, !i.on && i.cans.every((c) => !c.down) && !(await W(() => document.body.classList.contains('dosing'))) && !(await p.locator('#dw-pad').isVisible()) && !(await p.locator('#dw-cross').isVisible()), JSON.stringify([i.on, i.cans.filter((c) => c.down).length, await p.locator('#dw-pad').isVisible(), await p.locator('#dw-cross').isVisible()]));
    if (name === 'desktop') {
      await load(); i = await info(); check('Rekord nach dem Neuladen', i.best === best, i.best + ' / ' + best);
      const ev = await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json();
      check('Zähler „dosenwerfen“ im Adminbereich', (ev.events || ev.progress?.events)?.dosenwerfen?.count >= 1, JSON.stringify((ev.events || ev.progress?.events)?.dosenwerfen));
      await stand(3.5); await sleep(800); console.log('Zeichenaufrufe an der Bude:', await W(() => window.__advent.world.drawStats().calls));
      await W(() => { const w = window.__advent.world; w.dosenStart(); w.setMode('orbit'); });
      check('Übersicht beendet das Spiel', !(await info()).on && !(await W(() => document.body.classList.contains('dosing'))));
    }
    if (name === 'desktop' || name === 'klein') {   // mit Schwips: Blick und Fadenkreuz torkeln, treffen geht trotzdem
      await W(() => { window.__advent.world.setMode('walk'); });
      await W(() => { const w = window.__advent.world, s = w.features.stall, dx = s.fx, dz = s.fz; w.setPlayer(s.x + dx * 2.7 - dz * 0.85, s.z + dz * 2.7 + dx * 0.85, Math.atan2(dx, dz), -0.1); });
      for (let k = 0; k < 5; k++) { await sleep(500); await W(() => { const t = document.querySelector('#interact'); if (/Glühwein trinken/.test(t.textContent)) t.click(); }); }
      const lvl = await W(() => window.__advent.world.drunkInfo().level); check(`${name}: beschwipst`, lvl > 3.5, String(lvl));
      await W(() => window.__advent.world.dosenStart()); await sleep(2500); await shot('7-schwips');
      let got = 0;
      for (let k = 0; k < 3; k++) { await ready(); const i = await info(); if (i.phase !== 'throw' || i.round !== 1) { got = 6; break; } await toss(await target()); await poll(async () => !(await info()).flying, 3000); await sleep(900); const j = await info(); got = j.round > 1 || j.phase === 'clear' ? 6 : j.cans.filter((c) => c.down).length; }
      check(`${name}: auch beschwipst treffbar`, got >= 2, got + ' Dosen');
      await W(() => window.__advent.world.dosenStop());
    }
    check(`${name}: keine JS-Fehler`, !errs.length, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
