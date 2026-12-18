// Glühwein am Marktstand: erste Becher harmlos, danach schwankt es mit jedem Becher mehr; der siebte führt in den Blackout (Eingaben gesperrt) und nüchtern wieder heraus;
// Kamera bleibt für die Spiellogik normal; klingt auch von selbst ab; „Bewegung reduzieren“
//   node tests/gluehwein.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3971, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-glu-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = zeitraffer(await chromium.launch({ args: GL }));
try {
  for (const [name, opt] of [['desktop', { viewport: { width: 1100, height: 760 } }], ['handy-ruhig', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }], ['quer-ruhig', { viewport: { width: 800, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }]]) {
    const calm = name !== 'desktop';
    const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Bildfehler|Nachbearbeitung/.test(m.text())) errs.push(m.text()); });
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(5000);
    await p.evaluate(() => document.getElementById('admin')?.remove());
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.drunkInfo());
    const label = () => W(() => { const e = document.getElementById('interact'); return e.hidden ? '' : e.textContent; });
    const toast = () => W(() => document.getElementById('toast').textContent);
    const press = async () => { if (calm) await p.locator('#interact').click(); else await p.keyboard.press('KeyE'); await sleep(300); };
    const fx = () => W(() => { const c = document.getElementById('scene'), vis = [...document.querySelectorAll('#scene ~ [aria-hidden]')].slice(0, 2).filter((e) => e.style.display === 'block').map((e) => e.tagName); return { filter: c.style.filter, vis: vis.sort().join() }; });
    // vor den Stand: leicht links = Glühwein, leicht rechts = Schokolade
    const go = (side) => W((side) => { const w = window.__advent.world, s = w.features.stall, dx = s.fx, dz = s.fz, at = (a, o) => [s.x + dx * o + dz * a, s.z + dz * o - dx * a]; const [x, z] = at(side, 2.9), [tx, tz] = at(side, 0.2); w.setPlayer(x, z, Math.atan2(-(tx - x), -(tz - z)), -0.1); }, side);
    await go(0.85); await sleep(600); check(name + ': Schokolade gibt es weiterhin', /Schokolade/.test(await label()), await label()); await press(); check(name + ': Schokolade bestellt', /heiße Schokolade/.test(await toast()) && (await info()).level === 0, await toast() + ' ' + JSON.stringify(await info()));
    await go(-0.85); await sleep(600); check(name + ': Glühwein wird angeboten', /Glühwein/.test(await label()), await label());
    await press(); await press(); await sleep(800); check(name + ': zwei Becher sind harmlos', (await info()).shown === 0 && (await fx()).vis === '', JSON.stringify(await info()));
    const steps = []; for (let i = 3; i <= 6; i++) { await press(); steps.push((await info()).strength); }
    check(name + ': jeder Becher legt nach (3. bis 6.)', steps.every((v, i) => !i || v > steps[i - 1] + 0.2), steps.map((v) => v.toFixed(2)).join(' '));
    await sleep(3500);
    const d = await info(); check(name + ': beim sechsten voll beschwipst, noch wach', d.strength > 1.3 && d.shown > 1.2 && !d.out && /Karussell/.test(await toast()), JSON.stringify(d) + ' ' + await toast());
    const f = await fx(); check(name + (calm ? ': Bewegung reduziert: nur Tönung' : ': Doppelbild und Unschärfe'), calm ? f.vis === 'DIV' && !f.filter : f.vis === 'CANVAS,DIV' && /blur/.test(f.filter), JSON.stringify(f));
    await p.screenshot({ path: path.join(shots, 'GLUEH-' + name + '.png') });
    check(name + ': Knopf bleibt bedienbar', /Glühwein/.test(await label()), await label());
    // 3 s geradeaus laufen: nüchtern geradlinig, beschwipst seitlich versetzt
    const q0 = await W(() => { const w = window.__advent.world; w.setPlayer(0, 12, 0, 0); return w.getPlayer(); });
    let drift = 0; await p.keyboard.down('KeyW'); for (let i = 0; i < 10; i++) { await sleep(250); const q = await W(() => window.__advent.world.getPlayer()); drift = Math.max(drift, Math.abs(q.x - q0.x)); } await p.keyboard.up('KeyW');
    check(name + (calm ? ': Gang bleibt gerade' : ': Gang torkelt'), calm ? drift < 0.05 : drift > 0.2, drift.toFixed(2) + ' m');
    await p.locator('#btn-help').dispatchEvent('click'); await sleep(900); check(name + ': Fenster offen -> klares Bild', (await fx()).vis === '' && !(await fx()).filter, JSON.stringify(await fx())); await p.locator('#modal-close').click();
    await W(() => window.__advent.world.setMode('orbit')); await sleep(900); check(name + ': Übersicht ohne Effekt', (await fx()).vis === ''); await W(() => window.__advent.world.setMode('walk'));
    await W(() => window.__advent.world.drunkSkip(400)); await sleep(1200); await p.waitForFunction(() => window.__advent.world.drunkInfo().shown === 0, null, { timeout: 30000 }).catch(() => {});   // klingt je Bild ab
    check(name + ': klingt ab, alles wieder normal', (await info()).level === 0 && (await info()).shown === 0 && (await fx()).vis === '' && !(await fx()).filter && /klar/.test(await toast()), JSON.stringify(await info()) + ' ' + await toast());
    // siebter Becher, während Taste bzw. Steuerknüppel gehalten werden
    await go(-0.85); await sleep(600); for (let i = 0; i < 6; i++) await press();
    const veil = () => W(() => { const e = document.getElementById('blackout'), s = getComputedStyle(e); return { shown: s.display !== 'none', opacity: +s.opacity, text: e.textContent, w: e.getBoundingClientRect().width === innerWidth && e.getBoundingClientRect().height === innerHeight }; });
    check(name + ': vor dem siebten kein Blackout', !(await veil()).shown && /Glühwein/.test(await label()), await label());
    const at0 = await W((touch) => {   // alles in einem Rutsch, damit vorher niemand vom Stand wegläuft
      const q = window.__advent.world.getPlayer();
      if (touch) { const j = document.getElementById('joy'), r = j.getBoundingClientRect(); j.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 77, clientX: r.left + r.width / 2, clientY: r.top, bubbles: true })); document.getElementById('interact').click(); }
      else for (const code of ['KeyW', 'KeyE']) document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      return q;
    }, calm);
    const hold = (awake) => W(([touch, awake]) => {   // weiter gehalten: Tastenwiederholung, neue Tasten, Fingerbewegung
      if (touch) { const j = document.getElementById('joy'), r = j.getBoundingClientRect(); j.dispatchEvent(new PointerEvent('pointermove', { pointerId: 77, clientX: r.left + r.width / 2, clientY: r.top - 20, bubbles: true })); }
      else for (const code of ['KeyW', 'ArrowLeft', 'KeyE', 'Space']) document.body.dispatchEvent(new KeyboardEvent('keydown', { code, repeat: awake || code === 'KeyW', bubbles: true }));
    }, [calm, !!awake]);
    const moved = async (from) => { const q = await W(() => window.__advent.world.getPlayer()); return Math.hypot(q.x - from.x, q.z - from.z) + Math.abs(q.yaw - from.yaw); };
    for (let i = 0; i < 6; i++) { await hold(); await sleep(300); }
    let v = await veil(); check(name + ': siebter Becher -> schwarzes Bild mit Text', (await info()).out && v.shown && v.opacity > 0.99 && v.w && /Augen zu/.test(v.text), JSON.stringify(v));
    check(name + ': gehalten läuft und dreht nichts', await moved(at0) < 0.05, (await moved(at0)).toFixed(3));
    await p.screenshot({ path: path.join(shots, 'GLUEH-blackout-' + name + '.png') });
    await p.mouse.click(40, 40); await p.keyboard.press('KeyM'); check(name + ': Klick landet auf der Blende', await W(() => document.elementFromPoint(40, 40).id === 'blackout' && document.getElementById('modal').hidden));
    await p.waitForFunction(() => window.__advent.world.drunkInfo().level === 0, null, { timeout: 8000 }); await sleep(900);
    v = await veil(); check(name + ': nach 5 s sanftes Aufwachen', v.shown && v.opacity > 0 && v.opacity < 1 && /Guten Morgen/.test(v.text), JSON.stringify(v));
    await p.screenshot({ path: path.join(shots, 'GLUEH-aufwachen-' + name + '.png') });
    await p.waitForFunction(() => !window.__advent.world.drunkInfo().out, null, { timeout: 8000 }); await sleep(400);
    const e = await info(); check(name + ': danach nüchtern und frei', !(await veil()).shown && e.level === 0 && e.shown === 0 && (await fx()).vis === '' && !(await fx()).filter && /Ausgeschlafen/.test(await toast()), JSON.stringify(e) + ' ' + await toast());
    for (let i = 0; i < 4; i++) { await hold(true); await sleep(250); }
    check(name + (calm ? ': noch gehaltener Finger läuft nicht einfach los' : ': noch gehaltene Taste läuft nicht einfach los'), await moved(at0) < 0.05, (await moved(at0)).toFixed(3));
    await p.keyboard.down('KeyS'); await sleep(900); await p.keyboard.up('KeyS'); check(name + ': neu gedrückt geht es wieder', await moved(at0) > 0.4, (await moved(at0)).toFixed(2));
    check(name + ': keine Skriptfehler', !errs.length, errs.join(' | '));
    await p.context().close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
