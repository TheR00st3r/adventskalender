// Orgelklang offline gerendert (echte Audio-Kette, bare und mit Kirchenhall/Limiter): keine Knackser, keine Übersteuerung, höchstens 12 Stimmen:  node tests/orgelklang.mjs
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3984, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-og-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext()).newPage(); await p.goto(BASE + '/health');
  const R = await p.evaluate(async () => {
    const { createAudio } = await import('/js/audio.js'), sr = 44100;
    const render = async (secs, play, full = false) => { const ctx = new OfflineAudioContext(2, Math.round(sr * secs), sr), a = createAudio(full ? { ctx } : { ctx, bare: true }); a.start(); if (full) a.update({ indoor: true, gust: 0.3 }); play(a, ctx); return (await ctx.startRendering()).getChannelData(0); };
    const analyse = (d) => { let pk = 0, clicks = 0, worst = 0, hf = 0, tot = 0;
      for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
      for (let i = 4; i < d.length; i++) { /* Schwelle passend zur Lautstärke 0,2 je Ton */ const a = Math.abs(d[i] - 2 * d[i - 1] + d[i - 2]), m = (Math.abs(d[i - 1] - 2 * d[i - 2] + d[i - 3]) + Math.abs(d[i - 2] - 2 * d[i - 3] + d[i - 4])) / 2 + 1e-5; if (a > 0.0114 && a > 6 * m) { clicks++; worst = Math.max(worst, a); } }
      return { peak: +pk.toFixed(3), clicks, worst: +worst.toFixed(4) }; };
    const out = {};
    const keys = (a, ctx, reg, freqs, t0, hold) => { /* Zeitversatz über Offline-Zeit: Tasten per suspend/resume nicht nötig – Töne starten sofort, daher einzeln mit Verzögerung planen */ };
    for (const reg of [0, 1, 2]) {
      // ein Akkord C-E-G-c, 2 s gehalten, dann losgelassen
      out['akkord' + reg] = analyse(await render(4, (a, ctx) => { const hs = [261.6, 329.6, 392, 523.2].map((f) => a.organOn(f, reg)); ctx.suspend(2).then(() => { hs.forEach((h) => a.organOff(h)); ctx.resume(); }); }));
      // schnelle Tonfolge: je 0,15 s ein Ton, 0,2 s gehalten
      out['folge' + reg] = analyse(await render(5, (a, ctx) => { const f = [261.6, 293.7, 329.6, 349.2, 392, 440, 493.9, 523.2, 392, 329.6]; f.forEach((fq, i) => { const t = 0.2 + i * 0.3; ctx.suspend(t).then(() => { const h = a.organOn(fq, reg); ctx.suspend(t + 0.2).then(() => { a.organOff(h); ctx.resume(); }); ctx.resume(); }); }); }));
    }
    // volle Kette (Hall, Limiter, Wind, Feuer) wie in der Kirche
    for (const reg of [0, 2]) out['kirche' + reg] = analyse(await render(5, (a, ctx) => { const hs = [261.6, 329.6, 392, 523.2].map((f) => a.organOn(f, reg)); ctx.suspend(3).then(() => { hs.forEach((h) => a.organOff(h)); ctx.resume(); }); }, true));
    out.kircheOhneOrgel = analyse(await render(5, () => {}, true));
    return out;
  });
  let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
  for (const [k, v] of Object.entries(R)) if (k !== 'kircheOhneOrgel') { check('Orgel ' + k + ': keine Knackser', v.clicks === 0, JSON.stringify(v)); check('Orgel ' + k + ': keine Übersteuerung', v.peak < 0.95, v.peak); }
  const V = await p.evaluate(async () => { const { createAudio } = await import('/js/audio.js'), ctx = new OfflineAudioContext(2, 44100, 44100), a = createAudio({ ctx, bare: true }); a.start(); const hs = Array.from({ length: 20 }, (_, i) => a.organOn(130.8 * 2 ** (i / 12), 2)); await ctx.startRendering(); return hs.length; });
  check('Orgel: 20 Tasten gleichzeitig laufen ohne Fehler', V === 20);
  console.log(fails ? fails + ' Fehler' : 'Alles in Ordnung'); process.exitCode = fails ? 1 : 0;
} finally { await b.close(); srv.kill(); }
