// Spielt jedes neue Minispiel automatisch durch (ohne die 3D-Welt) und prüft, dass es gewonnen werden kann.
//   node tests/minigames.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3996, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'content.example', 'config.json'), 'utf8')).minigames;
const b = await chromium.launch({ args: GL });
const ctx = await b.newContext({ viewport: { width: 420, height: 860 }, hasTouch: true, isMobile: true });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

// Auto-Spieler, die im Browser laufen
import { players } from './players.mjs';

const run = async (n) => {
  const params = cfg[n], page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto(BASE + '/health'); await page.addStyleTag({ url: BASE + '/style.css' });
  await page.evaluate(async ([params, BASE]) => {
    const { games } = await import(BASE + '/js/minigames.js');
    const r = document.createElement('div'); r.style.cssText = 'position:fixed;inset:0;z-index:9;background:#16244d;overflow:auto;padding:14px;color:#eee;font-family:sans-serif'; document.body.append(r);
    window.__won = false; window.__word = params.word ? params.word.toUpperCase() : ''; window.__cleanup = games[params.type](r, params, () => { window.__won = true; }, { n: 1 });
  }, [params, BASE]);
  await sleep(400); await page.screenshot({ path: path.join(out, `mg-${String(n).padStart(2, '0')}-${params.type}.png`) });
  if (players[params.type]) await page.evaluate(`(${players[params.type].toString()})()`);
  let won = false; for (let i = 0; i < 160 && !won; i++) { await sleep(250); won = await page.evaluate(() => window.__won); }
  await page.screenshot({ path: path.join(out, `mg-${String(n).padStart(2, '0')}-${params.type}-gewonnen.png`) });
  await page.evaluate(() => window.__cleanup && window.__cleanup());
  check(`Türchen ${n}: ${params.type} lösbar`, won && !errs.length, errs.slice(0, 2).join(' | ')); await page.close();
};
const only = process.argv.slice(2).map(Number);
for (const n of Object.keys(cfg).map(Number)) { if (only.length && !only.includes(n)) continue; if (['memory', 'sequence', 'slide', 'word'].includes(cfg[n].type)) continue; await run(n); }
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
