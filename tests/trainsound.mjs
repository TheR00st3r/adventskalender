// PolarXpress-Klänge offline gerendert und vermessen: Dampfpfeife (Pegel, Spektrum, Tonhöhenverlauf, Zischen) und Wolfsgeheul (Pegel, mehrere Stimmen, Richtung)
// im Vergleich zu den übrigen Zuggeräuschen (Auspuffschlag, Schienenstoß, Zischen, Bremse, Tür). Keine Übersteuerung. WAVs zum Anhören.
//   node tests/trainsound.mjs [zielordner]        (ohne Angabe: Temp-Ordner; Dateien adv-pfeife.wav, adv-wolfsgeheul.wav)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.resolve(process.argv[2] || os.tmpdir());
const PORT = 3978, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-ts-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext()).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/health');
  const R = await p.evaluate(async () => {
    const { createAudio, steamWhistle } = await import('/js/audio.js'), sr = 44100;
    // ein Klang über die echte Spiel-Lautstärkekette (Gesamtregler 0,9), Stereo
    const render = async (secs, play) => { const ctx = new OfflineAudioContext(2, Math.round(sr * secs), sr), a = createAudio({ ctx, bare: true }); a.start(); play(a); const buf = await ctx.startRendering(); return [buf.getChannelData(0), buf.getChannelData(1)]; };
    const mono = ([l, r]) => l.map((x, i) => (x + r[i]) / 2);
    const db = (x) => 20 * Math.log10(x + 1e-12);
    const stats = (ch) => { const m = mono(ch); let pk = 0; for (const c of ch) for (const x of c) pk = Math.max(pk, Math.abs(x));
      const W = Math.round(sr * 0.05), win = []; for (let i = 0; i + W <= m.length; i += W) { let s = 0; for (let k = i; k < i + W; k++) s += m[k] * m[k]; win.push(Math.sqrt(s / W)); }
      const loud = Math.max(...win), act = win.filter((x) => x > loud * 0.1); return { peak: db(pk), rms: db(Math.sqrt(act.reduce((a, x) => a + x * x, 0) / act.length)), loud: db(loud), dur: act.length * 0.05 }; };
    // Spektrum (Hann-Fenster, FFT 8192) ab Sekunde t
    const fft = (re, im) => { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
      for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), x = re[i + k + len / 2], y = im[i + k + len / 2], tr = x * c - y * s, ti = x * s + y * c; re[i + k + len / 2] = re[i + k] - tr; im[i + k + len / 2] = im[i + k] - ti; re[i + k] += tr; im[i + k] += ti; } } };
    const spec = (m, t, N = 8192) => { const re = new Float64Array(N), im = new Float64Array(N), i0 = Math.round(t * sr); for (let i = 0; i < N; i++) re[i] = (m[i0 + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); const mag = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) mag[i] = Math.hypot(re[i], im[i]); return mag; };
    const band = (mag, f0, f1, N = 8192) => { let s = 0; for (let i = Math.round(f0 * N / sr); i < Math.min(mag.length, Math.round(f1 * N / sr)); i++) s += mag[i] * mag[i]; return s; };
    const peaks = (mag, n = 6, N = 8192) => { const out = []; for (let i = 3; i < mag.length - 3; i++) if (mag[i] > mag[i - 1] && mag[i] >= mag[i + 1] && i * sr / N > 150 && i * sr / N < 3000) out.push([i * sr / N, mag[i]]); out.sort((a, c) => c[1] - a[1]); const top = out[0]?.[1] || 1; return out.slice(0, n).map(([f, v]) => [Math.round(f), +(db(v / top)).toFixed(1)]); };
    const centroid = (mag, N = 8192) => { let a = 0, s = 0; for (let i = 1; i < mag.length; i++) { a += i * sr / N * mag[i] ** 2; s += mag[i] ** 2; } return a / s; };   // Leistungs-Schwerpunkt
    const domF = (mag, lo, hi, N = 8192) => { let bi = 0, bv = 0; for (let i = Math.round(lo * N / sr); i < Math.round(hi * N / sr); i++) if (mag[i] > bv) { bv = mag[i]; bi = i; } return bi * sr / N; };
    const wav = (ch) => { const n = ch[0].length, bytes = new Uint8Array(44 + n * 4), v = new DataView(bytes.buffer), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
      for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][i])) * 32767, true);
      let bin = ''; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(bin); };
    const out = {};
    const wh = await render(3.4, (a) => a.whistle(1)), wm = mono(wh);
    out.whistle = stats(wh);
    { const sus = spec(wm, 1.0), att = spec(wm, 0.12, 4096), rel = spec(wm, 2.0, 4096);
      out.whistle.peaks = peaks(sus); out.whistle.centroid = Math.round(centroid(sus));
      out.whistle.toneShare = band(sus, 250, 700) / band(sus, 20, 20000);   // Anteil der Grundtöne
      out.whistle.hissShare = band(sus, 2500, 12000) / band(sus, 20, 20000);
      // Tonhöhenverlauf einer einzelnen Kammer (370 Hz; im Akkord überlagern sich die Obertöne): Anstieg beim Anblasen, Absacken beim Schließen
      const one = mono(await render(3.0, () => {})), solo = await (async () => { const ctx = new OfflineAudioContext(1, sr * 3, sr); steamWhistle(ctx, ctx.destination, { pipes: [370] }); return (await ctx.startRendering()).getChannelData(0); })();
      out.whistle.lowF = [0.1, 0.2, 0.35, 1.2].map((t) => Math.round(domF(spec(solo, t, 4096), 280, 420, 4096)));
      out.whistle.relF = Math.round(domF(spec(solo, 2.1, 4096), 280, 420, 4096)); void one;
      out.whistle.hissFirst = band(att, 2500, 12000, 4096) / band(att, 20, 20000, 4096); out.whistle.tailHiss = band(rel, 2500, 12000, 4096) / band(rel, 20, 20000, 4096); }
    out.wavWhistle = wav(wh);
    const others = { chuff: (a) => a.chuff(1), chuffInCar: (a) => a.chuff(0.35), clack: (a) => a.clack(1), hiss: (a) => a.hiss(0.8), brake: (a) => a.brake(0.7), door: (a) => a.door(), trill: (a) => a.trill() };
    for (const [k, fn] of Object.entries(others)) out[k] = stats(await render(2.2, fn));
    // Wolfsgeheul: wie an der Ansage im Wolfswald (v = 1), Wölfe rechts (pan +0,8)
    const hw = await render(6.5, (a) => a.howl(1, { pan: 0.8, n: 3 })), hm = mono(hw);
    out.howl = stats(hw); { let l = 0, r = 0; for (let i = 0; i < hw[0].length; i++) { l += hw[0][i] ** 2; r += hw[1][i] ** 2; } out.howl.rightOverLeft = db(Math.sqrt(r / l)); }
    { // Stimmen zählen: Spektralspitzen im Bereich 300..900 Hz um Sekunde 2,5 (alle Wölfe heulen)
      const sp = spec(hm, 2.3); out.howl.voices = peaks(sp, 10).filter(([f, d]) => f > 300 && f < 900 && d > -14).length; out.howl.peaks = peaks(sp, 6); }
    out.howlFar = stats(await render(6.5, (a) => a.howl(0.25, { pan: -0.5, n: 2 })));
    out.wavHowl = wav(hw);
    return out;
  });
  fs.writeFileSync(path.join(dir, 'adv-pfeife.wav'), Buffer.from(R.wavWhistle, 'base64')); fs.writeFileSync(path.join(dir, 'adv-wolfsgeheul.wav'), Buffer.from(R.wavHowl, 'base64'));
  const f = (x, n = 1) => x.toFixed(n), line = (k) => console.log(`  ${k.padEnd(11)} Spitze ${f(R[k].peak).padStart(6)} dBFS · Effektivwert (hörbarer Teil) ${f(R[k].rms).padStart(6)} dBFS · lautestes 50-ms-Stück ${f(R[k].loud).padStart(6)} dBFS · ${f(R[k].dur, 2)} s`);
  console.log('Pegel (Gesamtregler 0,9 wie im Spiel):'); for (const k of ['whistle', 'chuff', 'chuffInCar', 'clack', 'hiss', 'brake', 'door', 'trill', 'howl', 'howlFar']) line(k);
  const W = R.whistle;
  console.log(`Pfeife: Spektralspitzen ${JSON.stringify(W.peaks)} (Hz, dB zur stärksten) · Schwerpunkt ${W.centroid} Hz · Anteil 250-700 Hz ${f(W.toneShare * 100, 0)} % · Zischen >2,5 kHz ${f(W.hissShare * 100, 1)} %`);
  console.log(`Pfeife (Kammer 370 Hz allein): bei 0,1/0,2/0,35/1,2 s = ${W.lowF.join('/')} Hz (Anstieg), nach dem Schließen ${W.relF} Hz · Zischanteil im Anblasen ${f(W.hissFirst * 100, 0)} %, im Ausklang ${f(W.tailHiss * 100, 0)} %`);
  console.log(`Geheul: ${R.howl.voices} Stimmen gleichzeitig ${JSON.stringify(R.howl.peaks)}, rechts lauter als links um ${f(R.howl.rightOverLeft)} dB`);
  console.log('WAV: ' + path.join(dir, 'adv-pfeife.wav') + ' · ' + path.join(dir, 'adv-wolfsgeheul.wav'));
  check('Nichts übersteuert (Spitzen unter -1 dBFS)', ['whistle', 'howl', 'chuff', 'clack'].every((k) => R[k].peak < -1), ['whistle', 'howl'].map((k) => f(R[k].peak)).join(' / '));
  check('Pfeife deutlich lauter als ein Auspuffschlag draußen (> +4 dB) und als alle Fahrgeräusche im Wagen (> +12 dB)', W.loud - R.chuff.loud > 4 && W.loud - R.chuffInCar.loud > 12 && W.loud - R.clack.loud > 4, f(W.loud - R.chuff.loud) + ' / ' + f(W.loud - R.chuffInCar.loud) + ' dB');
  check('Pfeife ist ein Akkord aus mehreren Tönen (≥ 4 Spitzen 250-700 Hz)', W.peaks.filter(([fq, d]) => fq > 250 && fq < 700 && d > -20).length >= 4, JSON.stringify(W.peaks));
  check('Pfeife: weiches Spektrum (Schwerpunkt < 1,5 kHz), Hauch/Zischen hörbar, aber unter dem Ton (0,15-25 %)', W.centroid < 1500 && W.hissShare > 0.0015 && W.hissShare < 0.25, W.centroid + ' Hz, ' + f(W.hissShare * 100, 1) + ' %');
  check('Pfeife: Ton steigt beim Anblasen (≥ 6 %) und sackt beim Schließen ab', W.lowF[3] / W.lowF[0] > 1.06 && W.relF < W.lowF[3] - 4, W.lowF.join('/') + ' -> ' + W.relF);
  check('Pfeife: Ventil zischt vor dem Ton und im Ausklang', W.hissFirst > W.hissShare && W.tailHiss > W.hissShare, f(W.hissFirst * 100, 0) + ' / ' + f(W.tailHiss * 100, 0) + ' %');
  check('Geheul laut (lautestes Stück > -22 dBFS), über den Fahrgeräuschen im Wagen (> +10 dB)', R.howl.loud > -22 && R.howl.loud - R.chuffInCar.loud > 10, f(R.howl.loud) + ' dBFS');
  check('Mehrere Wölfe heulen durcheinander', R.howl.voices >= 2, R.howl.voices + ' Stimmen');
  check('Geheul kommt von der Seite der Wölfe (rechts > links um > 6 dB)', R.howl.rightOverLeft > 6, f(R.howl.rightOverLeft) + ' dB');
  check('Keine Skriptfehler', !errs.length, errs.join(' | '));
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
