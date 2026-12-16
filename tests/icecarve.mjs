// Eisschnitzerei am Teich: Platz frei, Motiv wählen und schnitzen (Maus, Tastatur, Touch), Skulptur bleibt nach dem Neuladen, Sticker und Zähler,
// Bedienelemente überlappen nicht (Handy hoch/quer, kleines Handy, Desktop).
//   node tests/icecarve.mjs        (Screenshots landen in ../screenshots, Präfix IC)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3989, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-ic-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = raffen(async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; });
const ELEMS = ['.hud-buttons', '#hud h1', '#stars', '#album-chip', '#minimap', '#joy', '#look', '#actions', '#interact', '#bell', '#ic-hud', '#ic-spot', '#toast'];
const SCREENS = [['desktop', { viewport: { width: 1280, height: 800 } }, false], ['hoch', { ...devices['Pixel 7'] }, true], ['quer', { ...devices['Pixel 7 landscape'] }, true], ['klein', { ...devices['iPhone SE'] }, true], ['klein-quer', { ...devices['iPhone SE landscape'] }, true]];

const b = zeitraffer(await chromium.launch({ args: GL }));
try {
  for (const [name, opts, touch] of SCREENS) {
    const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Eisschnitzerei|Bildfehler|Shader/.test(m.text())) errs.push(m.text()); });
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.carveInfo()), shot = (n) => p.screenshot({ path: path.join(shots, `IC-${name}-${n}.png`) });
    const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500); await W(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); }); };
    const stand = (d = 2.6, side = 0) => W(([d, side]) => { const w = window.__advent.world, i = w.carveInfo(), x = i.x + i.fx * d + i.fz * side, z = i.z + i.fz * d - i.fx * side; w.setPlayer(x, z, Math.atan2(x - i.x, z - i.z), -0.2); }, [d, side]);
    const press = async (sel) => { if (touch) await p.locator(sel).tap({ force: true }); else await p.locator(sel).click({ force: true }); };
    const elements = () => W((E) => { const out = {}; for (const s of E) { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width >= 1) out[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; } return { els: out, vw: innerWidth, vh: innerHeight }; }, ELEMS);
    const judge = (label, m, need) => {
      const n = Object.keys(m.els), bad = [];
      for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { if ((n[i] === '#toast' && n[j] === '#ic-spot') || (n[i] === '#ic-spot' && n[j] === '#toast')) continue; const a = m.els[n[i]], c = m.els[n[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) bad.push(`${n[i]} × ${n[j]} (${Math.round(ox)}×${Math.round(oy)}px)`); }
      check(`${name}: ${label} ohne Überlappungen`, need.every((s) => n.includes(s)) && !bad.length, bad.join('; ') || n.join(' '));
      check(`${name}: ${label} im sichtbaren Bereich`, n.every((s) => { const e = m.els[s]; return e.l >= -1 && e.t >= -1 && e.r <= m.vw + 1 && e.b <= m.vh + 1; }), JSON.stringify(m.els['#ic-hud']));
    };
    await load();
    let i = await info();
    check(`${name}: Block am Teich, noch nichts geschnitzt`, !i.on && i.block && !i.figure && !i.saved, JSON.stringify({ x: i.x.toFixed(1), z: i.z.toFixed(1), fx: i.fx.toFixed(2), fz: i.fz.toFixed(2) }));
    if (name === 'desktop') {
      const free = await W(() => { const w = window.__advent.world, i = w.carveInfo(), f = w.features, trees = Math.min(...w.treeSpots().map((t) => Math.hypot(t.x - i.x, t.z - i.z) - t.r)), other = f.things.filter((t) => !/Eis(skulptur|schnitzerei)|Skulptur/.test(t.label)).map((t) => [Math.hypot(t.x - i.x, t.z - i.z), t.label]).sort((a, b) => a[0] - b[0])[0]; return { trees, other }; });
      check('Platz: frei von Bäumen und anderen Aktionen (Bank, Angelloch, Eisstock)', free.trees > 0.8 && free.other[0] > 3, JSON.stringify(free));
      await stand(7, 3); await sleep(900); await shot('0-ecke');
    }
    await stand(); await sleep(900);
    check(`${name}: Knopf an der Schnitzecke`, await poll(async () => (await p.locator('#interact').isVisible()) && /Eisskulptur schnitzen/.test(await p.locator('#interact').innerText())));
    await shot('1-block');
    if (touch) await press('#interact'); else await p.keyboard.press('KeyE');
    check(`${name}: Motivauswahl offen`, await poll(async () => (await info()).phase === 'pick'));
    await sleep(900); await shot('2-motive');
    judge('Motivauswahl', await elements(), ['#ic-hud', '#toast']);
    const small = await W(() => [...document.querySelectorAll('#ic-hud button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).map((e) => e.id || e.textContent));
    if (touch) check(`${name}: Touch-Ziele mindestens 40 px`, !small.length, small.join());
    const motif = { desktop: 'swan', hoch: 'deer', quer: 'owl', klein: 'tree', 'klein-quer': 'star' }[name];
    await press(`#ic-motifs button[data-m="${motif}"]`);
    check(`${name}: Motiv gewählt, Block steht`, await poll(async () => { const i = await info(); return i.phase === 'carve' && i.block && i.motif === motif; }));
    check(`${name}: Hinweis verdeckt die Schlagstelle nicht`, await W(() => document.getElementById('toast').hidden));
    await sleep(900); await shot('3-start');
    judge('Schnitzen', await elements(), ['#ic-hud', '#ic-spot']);
    for (let k = 0; k < 8; k++) {
      await sleep(260);
      if (!touch && k % 2) await p.keyboard.press(k % 4 === 1 ? 'KeyE' : 'Space');
      else if (touch && k % 3 === 2) await press('#ic-hit');
      else { const r = await p.locator('#ic-spot').boundingBox(); if (touch) await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); else await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); }
      await poll(async () => (await info()).hits === k + 1, 5000);
      if (k === 3) { check(`${name}: vier Schläge gezählt`, (await info()).hits === 4); await sleep(100); await shot('4-halb'); }
    }
    i = await info();
    check(`${name}: fertig und gespeichert`, i.phase === 'done' && i.figure && !i.block && i.saved?.m === motif, JSON.stringify(i.saved));
    await sleep(1500); await shot('5-fertig');
    judge('Fertig', await elements(), ['#ic-hud']);
    await press('#ic-ok');
    check(`${name}: zurück zum Spaziergang`, await poll(async () => !(await info()).on && !(await W(() => document.body.classList.contains('carving')))));
    check(`${name}: Sticker „Eiskünstler“`, await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').carve));
    await load(); await stand(2.8, 0.4); await sleep(1500);
    i = await info();
    check(`${name}: nach dem Neuladen steht die Skulptur noch`, i.figure && !i.block && i.saved?.m === motif && /Neue Skulptur/.test(i.label), JSON.stringify(i.saved));
    await W(() => { document.getElementById('toast').hidden = true; }); await shot('6-neuladen');
    // Ersetzen: abbrechen lässt die alte stehen, fertig schnitzen ersetzt sie
    await W(() => { const w = window.__advent.world; w.carveStart(); w.carveChoose('heart'); }); await sleep(400);
    if (touch) await press('#ic-exit'); else await p.keyboard.press('Escape');
    i = await info(); check(`${name}: Abbrechen lässt die alte Skulptur stehen`, !i.on && i.figure && !i.block && i.saved.m === motif);
    if (name === 'desktop') {
      for (const m of ['star', 'swan', 'tree', 'deer', 'owl', 'heart']) {
        await W((m) => { const w = window.__advent.world; w.carveStop(); w.carveStart(); w.carveChoose(m); }, m);
        await sleep(200); for (let k = 0; k < 8; k++) { await sleep(300); await W(() => window.__advent.world.carveHit()); }
        await sleep(2200); await W(() => { document.getElementById('toast').hidden = true; }); await shot('motiv-' + m);
      }
      i = await info(); check('Neue Skulptur ersetzt die alte', i.saved.m === 'heart' && i.saved.n === 7, JSON.stringify(i.saved));
      await W(() => window.__advent.world.carveStop());
      await stand(4.5, 0); await sleep(900);
      const calls = await W(() => window.__advent.world.drawStats()); console.log('Zeichenaufrufe an der Ecke:', calls.calls);
      await shot('7-abstand');
      // Beenden über die Übersicht
      await W(() => { const w = window.__advent.world; w.carveStart(); w.setMode('orbit'); });
      check('Übersicht beendet das Schnitzen', !(await info()).on && !(await W(() => document.body.classList.contains('carving'))));
      const ev = await (await fetch(BASE + '/api/admin/progress', { headers: { 'x-admin-token': 't' } })).json();
      check('Zähler „icecarve“ im Adminbereich', (ev.events || ev.progress?.events)?.icecarve?.count === 7, JSON.stringify((ev.events || ev.progress?.events)?.icecarve));
    }
    check(`${name}: keine JS-Fehler`, !errs.length, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
