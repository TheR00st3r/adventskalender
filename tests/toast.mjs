// Prüft, dass Meldungen (Toasts) oben erscheinen und keine Bedienelemente verdecken (Handy hoch/quer, Desktop).
//   node tests/toast.mjs
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots');
const PORT = 3991, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-t-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-11-20"}' });   // vor dem 1. Dezember: „Heute“ liefert eine Meldung
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
const rect = (sel) => (document.querySelector(sel) && !document.querySelector(sel).hidden && getComputedStyle(document.querySelector(sel)).display !== 'none') ? (({ left, right, top, bottom }) => ({ left, right, top, bottom }))(document.querySelector(sel).getBoundingClientRect()) : null;
const overlap = (a, c) => a && c && a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top;
for (const [name, ctxOpts, touch] of [['hoch', { ...devices['Pixel 7'] }, true], ['quer', { ...devices['Pixel 7 landscape'] }, true], ['desktop', { viewport: { width: 1280, height: 800 } }, false]]) {
  const ctx = await b.newContext(ctxOpts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });
  if (touch) await p.locator('#btn-today').dispatchEvent('click'); else await p.locator('#btn-today').dispatchEvent('click');
  await p.waitForSelector('#toast:not([hidden])'); await sleep(450);
  const r = await p.evaluate(() => { const q = (s) => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const { left, right, top, bottom } = e.getBoundingClientRect(); return { left, right, top, bottom }; }; return { toast: q('#toast'), hud: q('.hud-buttons'), help: q('#help.show'), joy: q('#joy'), actions: q('#actions'), interact: q('#interact'), minimap: q('#minimap'), vh: innerHeight, vw: innerWidth }; });
  check(`${name}: Meldung erscheint im oberen Drittel`, r.toast.bottom < r.vh * 0.34, `top ${Math.round(r.toast.top)} bottom ${Math.round(r.toast.bottom)} von ${r.vh}`);
  check(`${name}: Meldung passt in die Breite`, r.toast.left >= 0 && r.toast.right <= r.vw, `${Math.round(r.toast.left)}–${Math.round(r.toast.right)} von ${r.vw}`);
  for (const k of ['hud', 'help', 'joy', 'actions', 'interact', 'compass']) check(`${name}: Meldung verdeckt ${k} nicht`, !overlap(r.toast, r[k]));
  check(`${name}: Meldung fängt keine Berührungen ab`, await p.evaluate(() => getComputedStyle(document.getElementById('toast')).pointerEvents === 'none'));
  await p.screenshot({ path: path.join(out, `toast-${name}.png`) });
  check(`${name}: keine JS-Fehler`, !errs.length, errs.join('|')); await ctx.close();
}
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
