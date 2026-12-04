// Feuergeräusch (Lagerfeuer, Backofen): offline gerendert und vermessen (Knisterrate, Unregelmäßigkeit, Pegel, Härte der Anschläge), dazu ein Blick auf das laufende Spiel
//   node tests/fire.mjs [zieldatei.wav]        (ohne Angabe: adv-feuer.wav im Temp-Ordner)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), wav = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'adv-feuer.wav'));
const PORT = 3977, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-fi-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: [...GL, '--autoplay-policy=no-user-gesture-required'] });
try {
  const p = await (await b.newContext()).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // Starts kurzer Klänge im laufenden Spiel mitzählen (Knister-Körnchen sind 50 ms, Plopps 140 ms lang)
  await p.addInitScript(() => { window.__grains = []; const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { const d = this.buffer?.duration; if (d && d < 0.16) window.__grains.push([a[0] || 0, d]); return st.apply(this, a); }; });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());

  const SECONDS = 40;
  const R = await p.evaluate(async (SECONDS) => {
    const { createFire } = await import('/js/audio.js'), sr = 44100;
    const render = async (crackle) => { const ctx = new OfflineAudioContext(1, sr * SECONDS, sr), fire = createFire(ctx, ctx.destination), log = []; if (crackle) fire.schedule(SECONDS - 0.3, log); return { d: (await ctx.startRendering()).getChannelData(0), log }; };
    const full = await render(true), bed = await render(false), d = full.d;
    const rms = (a, i0 = 0, i1 = a.length) => { let s = 0; for (let i = i0; i < i1; i++) s += a[i] * a[i]; return Math.sqrt(s / (i1 - i0)); }, db = (x) => 20 * Math.log10(x + 1e-12);
    let peak = 0, step = 0; for (let i = 0; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); if (i) step = Math.max(step, Math.abs(d[i] - d[i - 1])); }
    // hörbare Knister: oberhalb 1,2 kHz (zweimal Hochpass 1. Ordnung), Hüllkurve in 2-ms-Fenstern; Anschlag = über dem 2,5-fachen des Grundteppichs
    const hp = (a) => { const k = Math.exp(-2 * Math.PI * 1200 / sr), o = Float32Array.from(a); for (let pass = 0; pass < 2; pass++) { let x1 = 0, y = 0; for (let i = 0; i < o.length; i++) { const x = o[i]; y = k * (y + x - x1); x1 = x; o[i] = y; } } return o; };
    const W = Math.round(sr * 0.002), env = (a) => { const e = []; for (let i = 0; i + W <= a.length; i += W) e.push(rms(a, i, i + W)); return e; };
    const e = env(hp(d)), floor = env(hp(bed.d)).sort((x, y) => x - y), thr = floor[Math.floor(floor.length * 0.995)] * 1.5, on = [];
    for (let i = 1, last = -99; i < e.length; i++) if (e[i] > thr && e[i - 1] <= thr && i - last > 6) { on.push(i * 0.002); last = i; }
    const iv = on.slice(1).map((t, i) => t - on[i]), mean = iv.reduce((a, c) => a + c, 0) / iv.length, sd = Math.sqrt(iv.reduce((a, c) => a + (c - mean) ** 2, 0) / iv.length);
    const sorted = iv.slice().sort((x, y) => x - y), q = (f) => sorted[Math.floor(f * (sorted.length - 1))];
    const perSec = Array.from({ length: SECONDS - 1 }, (_, s) => on.filter((t) => t >= s && t < s + 1).length);
    // WAV (16 Bit, mono) zum Anhören: so laut wie im Spiel direkt am Feuer (Gesamtregler 0,9)
    const bytes = new Uint8Array(44 + d.length * 2), v = new DataView(bytes.buffer), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, d.length * 2, true);
    for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * 0.9)) * 32767, true);
    let bin = ''; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    const bedSec = Array.from({ length: SECONDS - 1 }, (_, s) => db(rms(bed.d, (s + 0.5) * sr, (s + 1) * sr)));
    return { wav: btoa(bin), peak: db(peak), rms: db(rms(d)), bed: db(rms(bed.d, sr)), bedMin: Math.min(...bedSec.slice(1)), bedMax: Math.max(...bedSec.slice(1)), step, ticks: full.log.filter((l) => l[1] === 'tick').length / SECONDS, pops: full.log.filter((l) => l[1] === 'pop').length / SECONDS,
      onsets: on.length / SECONDS, mean, cv: sd / mean, p10: q(0.1), p50: q(0.5), p90: q(0.9), secMin: Math.min(...perSec), secMax: Math.max(...perSec) };
  }, SECONDS);
  fs.writeFileSync(wav, Buffer.from(R.wav, 'base64'));
  const f = (x, n = 1) => x.toFixed(n);
  console.log(`geplant: ${f(R.ticks)} Knister/s, ${f(R.pops, 2)} Plopps/s · hörbare Anschläge ${f(R.onsets)}/s (je Sekunde ${R.secMin}–${R.secMax})`);
  console.log(`Abstände: Mittel ${f(R.mean * 1000, 0)} ms, 10 %/50 %/90 % = ${f(R.p10 * 1000, 0)}/${f(R.p50 * 1000, 0)}/${f(R.p90 * 1000, 0)} ms, Variationskoeffizient ${f(R.cv, 2)}`);
  console.log(`Pegel: Spitze ${f(R.peak)} dBFS, Effektivwert ${f(R.rms)} dBFS, Teppich allein ${f(R.bed)} dBFS (${f(R.bedMin)} … ${f(R.bedMax)}), Scheitelfaktor ${f(R.peak - R.rms)} dB, größter Sample-Sprung ${f(R.step, 3)}`);
  console.log('WAV: ' + wav);
  check('Knistern ist unregelmäßig (kein Takt)', R.cv > 0.9 && R.p90 > 4 * R.p10, 'CV ' + f(R.cv, 2));
  check('Dichte stimmt: einige Knister je Sekunde, selten Plopps', R.onsets > 2 && R.onsets < 20 && R.pops > 0.05 && R.pops < 0.7);
  check('Durchgehender Grundklang, atmet leicht', R.bed > -46 && R.bed < -26 && R.bedMax - R.bedMin > 1 && R.bedMax - R.bedMin < 14);
  check('Keine harten Klicks, nichts übersteuert', R.peak < -8 && R.step < 0.2);

  // im Spiel: Ton starten, ans Lagerfeuer stellen, es muss knistern (auch Plopps)
  await p.mouse.click(400, 300); await p.keyboard.press('KeyW');
  const fire = await p.evaluate(() => window.__advent.world.features.fire);
  if (fire) await p.evaluate((f) => window.__advent.world.setPlayer(f.x + 2.5, f.z, Math.PI / 2, -0.2), fire);
  await sleep(1000); await p.evaluate(() => { window.__grains.length = 0; });
  await sleep(12000);
  const live = await p.evaluate(() => ({ n: window.__grains.length, pops: window.__grains.filter((g) => g[1] > 0.1).length }));
  check('Im Spiel knistert und ploppt es', !!fire && live.n > 20 && live.pops > 0, live.n + ' Körnchen, davon ' + live.pops + ' Plopps in 12 s');
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
