// Glockenspiel am Weihnachtsmarkt: Platz frei, zuhören und nachspielen (Maus, Ziffern, Touch), Fehler und Neustart, Rekord, auch ohne Ton,
// Sticker und Zähler, mit Schwips spielbar, Bedienelemente überlappen nicht (Handy hoch/quer, kleines Handy, Desktop).
//   node tests/glockenspiel.mjs        (Screenshots landen in ../screenshots, Präfix GL)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3961, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-gl-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms = 30000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(80); } return false; };
const ELEMS = ['.hud-buttons', '#hud h1', '#stars', '#album-chip', '#minimap', '#joy', '#look', '#actions', '#interact', '#bell', '#gl-hud', '#toast', ...[0, 1, 2, 3, 4, 5].map((i) => `#gl-bells button[data-b="${i}"]`)];
const SCREENS = [['desktop', { viewport: { width: 1280, height: 800 } }, false], ['hoch', { ...devices['Pixel 7'] }, true], ['quer', { ...devices['Pixel 7 landscape'] }, true], ['klein', { ...devices['iPhone SE'] }, true], ['klein-quer', { ...devices['iPhone SE landscape'] }, true], ['breit', { viewport: { width: 2576, height: 1400 } }, false]];
const only = process.argv[2];

const b = await chromium.launch({ args: GL });
try {
  for (const [name, opts, touch] of SCREENS.filter((s) => !only || s[0] === only)) {
    const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Glockenspiel|Bildfehler|Shader/.test(m.text())) errs.push(m.text()); });
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.glockenInfo()), shot = (n) => p.screenshot({ path: path.join(shots, `GL-${name}-${n}.png`) });
    const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500); await W(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); }); };
    const stand = (d = 2.8, side = 0) => W(([d, side]) => { const w = window.__advent.world, i = w.glockenInfo(), x = i.x + i.fx * d + i.fz * side, z = i.z + i.fz * d - i.fx * side; w.setPlayer(x, z, Math.atan2(x - i.x, z - i.z), -0.05); }, [d, side]);
    const press = async (sel) => { if (touch) await p.locator(sel).tap({ force: true }); else await p.locator(sel).click({ force: true }); };
    const bell = async (i) => { const r = await p.locator(`#gl-bells button[data-b="${i}"]`).boundingBox(); if (touch) await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); else await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
    const turn = () => poll(async () => (await info()).phase === 'repeat');
    const playRound = async (viaKeys) => { await turn(); const { seq } = await info(); for (let k = 0; k < seq.length; k++) { if (viaKeys) await p.keyboard.press('Digit' + (seq[k] + 1)); else await bell(seq[k]); await sleep(120); } return seq; };
    const elements = () => W((E) => { const out = {}; for (const s of E) { const e = document.querySelector(s); if (!e || e.closest('[hidden]') || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width >= 1) out[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; } return { els: out, vw: innerWidth, vh: innerHeight }; }, ELEMS);
    const judge = async (label, m) => {
      const n = Object.keys(m.els), bad = [];
      for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = m.els[n[i]], c = m.els[n[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) bad.push(`${n[i]} × ${n[j]} (${Math.round(ox)}×${Math.round(oy)}px)`); }
      const bells = n.filter((s) => s.startsWith('#gl-bells')), min = Math.min(...bells.map((s) => m.els[s].r - m.els[s].l));
      check(`${name}: ${label} ohne Überlappungen`, n.includes('#gl-hud') && bells.length === 6 && !bad.length, bad.join('; '));
      check(`${name}: ${label} im sichtbaren Bereich`, n.every((s) => { const e = m.els[s]; return e.l >= -1 && e.t >= -1 && e.r <= m.vw + 1 && e.b <= m.vh + 1; }), JSON.stringify(m.els['#gl-hud']));
      check(`${name}: ${label} Glocken mindestens 56 px`, min >= 56, Math.round(min) + ' px');
      if (!touch) { const mid = await W(() => { const r = [...document.querySelectorAll('#gl-bells button')].map((e) => e.getBoundingClientRect()); return (Math.min(...r.map((q) => q.left)) + Math.max(...r.map((q) => q.right))) / 2 / innerWidth; }); check(`${name}: ${label} Glocken mittig im Fenster`, Math.abs(mid - 0.5) < 0.04, mid.toFixed(2)); }
    };
    await load();
    let i = await info();
    if (name === 'desktop') {
      const free = await W(() => { const w = window.__advent.world, i = w.glockenInfo(), f = w.features, trees = Math.min(...w.treeSpots().map((t) => Math.hypot(t.x - i.x, t.z - i.z) - t.r)), other = f.things.filter((t) => !/Glockenspiel/.test(t.label)).map((t) => [+Math.hypot(t.x - i.x, t.z - i.z).toFixed(2), t.label]).sort((a, b) => a[0] - b[0])[0]; return { trees, other, stall: Math.hypot(f.stall.x - i.x, f.stall.z - i.z), ring: Math.abs(Math.hypot(i.x, i.z) - 16.9) }; });
      check('Platz: am Markt, frei von Bäumen, Aktionen, Ringweg und Glühweinstand', free.trees > 0.4 && free.other[0] > 2.4 && free.stall > 3.2 && free.stall < 13 && free.ring > 1.8, JSON.stringify(free) + ' ' + JSON.stringify({ x: i.x.toFixed(1), z: i.z.toFixed(1) }));
      await stand(8, 3); await sleep(900); await shot('0-markt');
      await W(() => { const w = window.__advent.world, f = w.features, i = w.glockenInfo(), s = f.stall, d = Math.hypot(s.x, s.z), x = s.x / d * (d - 14), z = s.z / d * (d - 14); w.setPlayer(x, z, Math.atan2(x - s.x, z - s.z), -0.08); }); await sleep(900); await shot('0-vom-dorf');
    }
    await stand(); await sleep(900);
    check(`${name}: Knopf am Glockenspiel`, await poll(async () => (await p.locator('#interact').isVisible()) && /Glockenspiel spielen/.test(await p.locator('#interact').innerText())));
    await shot('1-knopf');
    if (touch) await press('#interact'); else await p.keyboard.press('KeyE');
    check(`${name}: Spiel läuft, erst zuhören`, await poll(async () => (await info()).phase === 'listen', 5000));
    check(`${name}: eine Glocke leuchtet beim Vorspielen`, await poll(async () => (await W(() => !!document.querySelector('#gl-bells button.lit'))), 15000));
    await sleep(80); await shot('2-zuhoeren');
    check(`${name}: nach dem Vorspielen ist man dran`, await turn());
    await sleep(700);
    i = await info(); check(`${name}: erste Runde drei Töne`, i.len === 3 && i.seq.length === 3, JSON.stringify(i.seq));
    await judge('Nachspielen', await elements());
    await shot('3-dran');
    // Runde 1 durch Antippen/Klicken, danach auch Ziffern
    await playRound(false);
    check(`${name}: Runde 1 geschafft, ein Ton mehr`, await poll(async () => (await info()).len === 4));
    await playRound(!touch);
    check(`${name}: Runde 2 geschafft`, await poll(async () => (await info()).len === 5));
    if (name === 'desktop') {
      await turn(); const before = (await info()).again; await p.keyboard.press('KeyR');
      check('Nochmal hören spielt erneut vor', before === 1 && await poll(async () => (await info()).phase === 'listen', 2000));
      await turn(); await p.keyboard.press('KeyR'); await sleep(200); check('… nur einmal je Runde', (await info()).phase === 'repeat');
    }
    await playRound(false);
    check(`${name}: Sticker „Glockenspieler“ nach fünf Tönen`, await poll(async () => W(() => !!JSON.parse(localStorage.getItem('album') || '{}').chime), 5000));
    // Fehler
    await turn(); i = await info(); await bell((i.seq[0] + 1) % 6);
    check(`${name}: falsche Glocke beendet die Runde`, await poll(async () => (await info()).phase === 'fail', 3000));
    await sleep(900); await shot('4-fehler');
    await judge('Nach dem Fehler', await elements());
    check(`${name}: Rekord 5 gemerkt`, (await info()).best === 5 && /5 Töne/.test(await p.locator('#gl-record').innerText()));
    await press('#gl-new');
    check(`${name}: sofort neu`, await poll(async () => { const i = await info(); return i.on && i.len === 3 && i.phase !== 'fail'; }, 4000));
    if (touch) await press('#gl-exit'); else await p.keyboard.press('Escape');
    i = await info(); check(`${name}: beendet, zurück zum Spaziergang`, !i.on && !(await W(() => document.body.classList.contains('chiming'))) && !(await p.locator('#gl-bells button').first().isVisible()));
    if (name === 'desktop') {
      await load(); i = await info(); check('Rekord nach dem Neuladen', i.best === 5, JSON.stringify(i.best));
      const ev = await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json();
      check('Zähler „glockenspiel“ im Adminbereich', (ev.events || ev.progress?.events)?.glockenspiel?.count === 1, JSON.stringify((ev.events || ev.progress?.events)?.glockenspiel));
      await stand(3.5); await sleep(800); console.log('Zeichenaufrufe am Glockenspiel:', await W(() => window.__advent.world.drawStats().calls));
      await W(() => { const w = window.__advent.world; w.glockenStart(); w.setMode('orbit'); });
      check('Übersicht beendet das Spiel', !(await info()).on && !(await W(() => document.body.classList.contains('chiming'))));
    }
    if (name === 'desktop' || name === 'klein') {   // mit Schwips: Blick schwankt, die Antippkreise gehen mit, lösbar bleibt es
      await W(() => { window.__advent.world.setMode('walk'); });
      await stand(3.2, 0);
      await W(() => { const w = window.__advent.world, f = w.features, s = f.stall, dx = s.fx, dz = s.fz; w.setPlayer(s.x + dx * 2.7 - dz * 0.85, s.z + dz * 2.7 + dx * 0.85, Math.atan2(dx, dz), -0.1); });
      for (let k = 0; k < 5; k++) { await sleep(500); await W(() => { const t = document.querySelector('#interact'); if (/Glühwein trinken/.test(t.textContent)) t.click(); }); }
      const lvl = await W(() => window.__advent.world.drunkInfo().level); check(`${name}: beschwipst`, lvl > 3.5, String(lvl));
      await W(() => window.__advent.world.glockenStart()); await turn(); await sleep(1500);
      await shot('5-schwips');
      const n = (await info()).len; await playRound(false);
      check(`${name}: auch beschwipst treffbar`, await poll(async () => (await info()).len === n + 1, 6000), JSON.stringify(await info()));
      await W(() => window.__advent.world.glockenStop());
    }
    check(`${name}: keine JS-Fehler`, !errs.length, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
