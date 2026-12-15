// Testet den räumlichen Klang (Richtung und Entfernung):  node tests/spatial.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3983, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-spatial-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  b = await chromium.launch({ args: GL });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/health'); await sleep(200);
  // Eine Quelle bei (x, z), Hörer im Ursprung mit Blick nach -z: Energie links/rechts messen
  const measure = (x, z, fz = -1) => p.evaluate(async ([x, z, fz]) => {
    const { createAudio } = await import('/js/audio.js');
    const run = async (play) => {
      let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // gleiches Windrauschen in beiden Läufen
      const ctx = new OfflineAudioContext(2, 44100, 44100), a = createAudio({ ctx }); a.start();
      a.update({ gust: 0, listener: { x: 0, z: 0, fx: 0, fz } });
      const played = play ? a.at('q', x, z, 30, () => a.chimeNote(880)) : false;
      return { played, buf: await ctx.startRendering() };
    };
    const base = await run(false), on = await run(true);   // Sample für Sample abziehen: übrig bleibt nur die Quelle
    const e = (c) => { const u = base.buf.getChannelData(c), v = on.buf.getChannelData(c); return v.reduce((s, q, i) => s + (q - u[i]) ** 2, 0); };
    return { played: on.played, l: e(0), r: e(1) };
  }, [x, z, fz]);
  const right = await measure(8, 0), left = await measure(-8, 0), far = await measure(80, 0), turned = await measure(8, 0, 1), near = await measure(0, -3), mid = await measure(0, -20);
  check('Quelle rechts klingt rechts lauter', right.played && right.r > right.l * 3, JSON.stringify(right));
  check('Quelle links klingt links lauter', left.played && left.l > left.r * 3, JSON.stringify(left));
  check('Nach dem Umdrehen wechselt die Seite', turned.l > turned.r * 3, JSON.stringify(turned));
  check('Weiter weg ist leiser', mid.l > 0 && near.l > mid.l * 3, `${near.l.toFixed(2)} / ${mid.l.toFixed(2)}`);
  check('Außer Hörweite wird nichts abgespielt', !far.played);
  check('Keine Fehler auf der Seite', !errs.filter((m) => !/offline context/.test(m)).length, errs.slice(0, 3).join(' | '));
} catch (e) { check('Ablauf ohne Abbruch', false, e.message); }
finally { await b?.close(); srv.kill(); }
console.log(fails ? `${fails} FEHLER` : 'Alles gut'); process.exit(fails ? 1 : 0);
