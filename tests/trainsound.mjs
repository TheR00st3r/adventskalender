// PolarXpress-Klänge offline gerendert und vermessen: Dampfpfeife (Pegel, Spektrum, Obertöne, Hauch, Anblasen, kein Vibrato, Zischen) und Wolfsgeheul
// (Stimmlage, Gleiten, Obertöne, kein Sirenen-Vibrato, mehrere Stimmen, Richtung, Entfernung)
// im Vergleich zu den übrigen Zuggeräuschen (Auspuffschlag, Schienenstoß, Zischen, Bremse, Tür). Keine Übersteuerung. WAVs zum Anhören.
//   node tests/trainsound.mjs [zielordner]        (ohne Angabe: Temp-Ordner; Dateien adv-pfeife.wav, adv-wolfsgeheul.wav)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.resolve(process.argv[2] || os.tmpdir());
const PORT = 3978, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-ts-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext()).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/health');
  const R = await p.evaluate(async () => {
    const { createAudio, steamWhistle, wolfHowl } = await import('/js/audio.js'), sr = 44100;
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
    // Grundton je 10-ms-Schritt (Fenster 4096, stärkste Spitze lo..hi, parabolisch verfeinert)
    const track = (m, lo, hi) => { const N = 4096, res = []; for (let t = 0; t + N / sr < m.length / sr; t += 0.01) { const mag = spec(m, t, N); let bi = 0, bv = 0; for (let i = Math.round(lo * N / sr); i < Math.round(hi * N / sr); i++) if (mag[i] > bv) { bv = mag[i]; bi = i; }
      const a = Math.log(mag[bi - 1] + 1e-12), c0 = Math.log(bv + 1e-12), c = Math.log(mag[bi + 1] + 1e-12), d = 0.5 * (a - c) / (a - 2 * c0 + c); res.push({ t: t + N / sr / 2, f: (bi + d) * sr / N, a: bv }); } return res; };
    // Vibrato-Anteil: Leistungsspektrum des Tonhöhenverlaufs (Cent) zwischen t0 und t1, Anteil im Bereich 3-9 Hz (ein LFO-Vibrato liegt dort, langsame Drift darunter)
    const vibShare = (tr, t0, t1) => { const c = tr.filter((x) => x.t >= t0 && x.t <= t1).map((x) => 1200 * Math.log2(x.f)), mu = c.reduce((a, x) => a + x, 0) / c.length, N = 512, re = new Float64Array(N), im = new Float64Array(N);
      c.forEach((x, i) => { if (i < N) re[i] = (x - mu) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.min(N, c.length))); }); fft(re, im); let v = 0, s = 0; for (let i = 1; i < N / 2; i++) { const e = re[i] ** 2 + im[i] ** 2, f = i * 100 / N; s += e; if (f >= 3 && f <= 9) v += e; } return v / s; };
    const harm2 = (m, t, f0) => { const N = 8192, mag = spec(m, t, N), pk = (f) => { let v = 0; for (let i = Math.round(f * 0.97 * N / sr); i <= Math.round(f * 1.03 * N / sr); i++) v = Math.max(v, mag[i]); return v; }; return db(Math.max(pk(f0 * 2), pk(f0 * 3)) / pk(f0)); };
    const solo1 = async (secs, fn) => { const ctx = new OfflineAudioContext(1, Math.round(sr * secs), sr); fn(ctx); return (await ctx.startRendering()).getChannelData(0); };
    const out = {};
    const wh = await render(3.4, (a) => a.whistle(1)), wm = mono(wh);
    out.whistle = stats(wh);
    { const sus = spec(wm, 1.0);
      out.whistle.peaks = peaks(sus); out.whistle.centroid = Math.round(centroid(sus));
      out.whistle.hissShare = band(sus, 2500, 12000) / band(sus, 20, 20000);
      out.whistle.hissFirst = band(spec(wm, 0.0, 2048), 2500, 12000, 2048) / band(spec(wm, 0.0, 2048), 20, 20000, 2048);   // die ersten 46 ms: nur das Ventil
      out.whistle.tailHiss = band(spec(wm, 2.25, 4096), 2500, 12000, 4096) / band(spec(wm, 2.25, 4096), 20, 20000, 4096);
      // eine Pfeife (880 Hz) allein: Obertöne, Hauch, Anblasen, Tonhöhe beim Schließen, Vibrato?
      const solo = await solo1(3.2, (ctx) => steamWhistle(ctx, ctx.destination, { pipes: [880] })), tr = track(solo, 600, 1100), am = Math.max(...tr.map((x) => x.a)), on = tr.find((x) => x.a > am * 0.1).t;
      const fS = tr.filter((x) => x.t > 0.8 && x.t < 1.7).reduce((a, x, _, l) => a + x.f / l.length, 0);
      out.whistle.solo = { on, f0: tr.find((x) => x.t >= on).f, fS, reach: tr.find((x) => x.t > on && x.f > fS * 0.98).t - on, fEnd: tr.filter((x) => x.t > 2.03 && x.t < 2.1).reduce((a, x, _, l) => a + x.f / l.length, 0),
        h: harm2(solo, 1.0, fS), vib: vibShare(tr, 0.6, 1.85) };
      { const N = 4096, mag = spec(solo, 1.0, N); let bi = 0; for (let i = 1; i < N / 2; i++) if (mag[i] > mag[bi]) bi = i; let a = 0, s2 = 0; for (let i = 1; i < N / 2; i++) { s2 += mag[i] ** 2; if (Math.abs(i - bi) <= 3) a += mag[i] ** 2; } out.whistle.solo.breath = 1 - a / s2; } }
    out.wavWhistle = wav(wh);
    const others = { chuff: (a) => a.chuff(1), chuffInCar: (a) => a.chuff(0.35), clack: (a) => a.clack(1), hiss: (a) => a.hiss(0.8), brake: (a) => a.brake(0.7), door: (a) => a.door(), trill: (a) => a.trill() };
    for (const [k, fn] of Object.entries(others)) out[k] = stats(await render(2.2, fn));
    // ein einzelner Wolf (dreimal, jeder Ruf ist anders): Stimmlage, Gleiten nach oben, Dauer, Abfall, Obertöne, kein Vibrato
    out.wolf = [];
    for (let k = 0; k < 3; k++) {
      const h = await solo1(7, (ctx) => wolfHowl(ctx, ctx.destination, { n: 1 })), tr = track(h, 200, 800), am = Math.max(...tr.map((x) => x.a)), act = tr.filter((x) => x.a > am * 0.1), t0 = act[0].t, t1 = act.at(-1).t, fMax = Math.max(...act.map((x) => x.f));
      out.wolf.push({ dur: t1 - t0, fStart: act[0].f, fMax, rise: act.find((x) => x.f > fMax * 0.95).t - t0, fEnd: act.at(-1).f, h: harm2(h, t0 + (t1 - t0) * 0.45, act[Math.floor(act.length * 0.45)].f), vib: vibShare(tr, t0 + 1.2, t1 - 1.0) });
    }
    // Rudel wie an der Ansage im Wolfswald (v = 1), Wölfe rechts (pan +0,8)
    const hw = await render(8, (a) => a.howl(1, { pan: 0.8, n: 3 })), hm = mono(hw);
    out.howl = stats(hw); { let l = 0, r = 0; for (let i = 0; i < hw[0].length; i++) { l += hw[0][i] ** 2; r += hw[1][i] ** 2; } out.howl.rightOverLeft = db(Math.sqrt(r / l)); }
    { // Stimmen zählen: höchste Zahl gleichzeitiger Spitzen 280..700 Hz (> -14 dB zur stärksten) über die Zeit
      let best = 0, bt = 0; for (let t = 0.5; t < 6.5; t += 0.25) { const v = peaks(spec(hm, t), 10).filter(([f, d]) => f > 280 && f < 700 && d > -14).length; if (v > best) { best = v; bt = t; } } out.howl.voices = best; out.howl.peaks = peaks(spec(hm, bt), 6); }
    const hf = await render(8, (a) => a.howl(0.25, { pan: -0.5, n: 2 })); out.howlFar = stats(hf);
    // Entfernung: dumpfer (Anteil > 1,2 kHz über den ganzen Ruf); Waldhall: nach dem letzten Ruf klingt es noch nach (Pegel 0,15-0,5 s nach dem Ende)
    const hiShare = (ch) => { const m = mono(ch); let a = 0, s2 = 0; for (let t = 0.5; t < 6.5; t += 0.5) { const sp = spec(m, t); a += band(sp, 1200, 8000); s2 += band(sp, 20, 20000); } return a / s2; };
    { // gleiche Wölfe (gleicher Zufall), nur die Entfernung ändert sich
      const seeded = async (far) => { const rr = Math.random; let q = 12345; Math.random = () => ((q = (q * 16807) % 2147483647) / 2147483647); try { const ctx = new OfflineAudioContext(1, sr * 8, sr); wolfHowl(ctx, ctx.destination, { n: 2, far }); const m = (await ctx.startRendering()).getChannelData(0); return [m, m]; } finally { Math.random = rr; } };
      out.howl.hi = hiShare(await seeded(0)); out.howlFar.hi = hiShare(await seeded(1)); }
    { const ctx = new OfflineAudioContext(1, sr * 8, sr), end = wolfHowl(ctx, ctx.destination, { n: 1, far: 0.8 }), m = (await ctx.startRendering()).getChannelData(0), rms = (t0, t1) => { let s2 = 0; const a = Math.round(t0 * sr), b2 = Math.round(t1 * sr); for (let i = a; i < b2; i++) s2 += m[i] ** 2; return Math.sqrt(s2 / (b2 - a)); };
      let mx = 0; for (let t = 0; t < end; t += 0.05) mx = Math.max(mx, rms(t, t + 0.05)); out.howlFar.tail = db(rms(end + 0.15, end + 0.5) / mx); }
    out.wavHowl = wav(hw);
    // Lieder: Töne in der Tonart, zweite Stimme nicht über der Melodie, Dreiertakt ohne eingeschobene Pausen; als WAV zum Anhören
    const { SONGS, songLines, midi } = await import('/js/songs.js');
    out.songs = [];
    for (const song of SONGS) {
      const scale = (song.key === 'G' ? [7, 9, 11, 0, 2, 4, 6] : [0, 2, 4, 5, 7, 9, 11]), odd = [], gaps = [];
      for (const [text, melody, second] of song.lines) { const m = melody.split(' ').filter((_, i) => !(i % 2)).map(midi), s2 = second.split(' ').map(midi);
        if (m.length !== s2.length) odd.push(text + ': Anzahl ' + m.length + '/' + s2.length);
        m.forEach((x, i) => { if (!scale.includes(x % 12) || !scale.includes(s2[i] % 12) || s2[i] > x || x - s2[i] > 9) odd.push(text + ' #' + i); }); }
      const { lines, total } = songLines(song), notes = lines.flatMap((l) => l.notes);
      lines.slice(1).forEach((l, i) => gaps.push(Math.abs(l.at - lines[i].at - lines[i].dur)));
      const au = await render(total + 1, (a) => a.choir(notes, { delay: 0.2 }));
      out.songs.push({ title: song.title, odd, gap: Math.max(...gaps), drift: Math.abs(notes.reduce((x, n) => x + n[1], 0) - total), beats: total / song.beat, ...stats(au), wav: wav(au) });
    }
    return out;
  });
  fs.writeFileSync(path.join(dir, 'adv-pfeife.wav'), Buffer.from(R.wavWhistle, 'base64')); fs.writeFileSync(path.join(dir, 'adv-wolfsgeheul.wav'), Buffer.from(R.wavHowl, 'base64'));
  const f = (x, n = 1) => x.toFixed(n), line = (k) => console.log(`  ${k.padEnd(11)} Spitze ${f(R[k].peak).padStart(6)} dBFS · Effektivwert (hörbarer Teil) ${f(R[k].rms).padStart(6)} dBFS · lautestes 50-ms-Stück ${f(R[k].loud).padStart(6)} dBFS · ${f(R[k].dur, 2)} s`);
  console.log('Pegel (Gesamtregler 0,9 wie im Spiel):'); for (const k of ['whistle', 'chuff', 'chuffInCar', 'clack', 'hiss', 'brake', 'door', 'trill', 'howl', 'howlFar']) line(k);
  const W = R.whistle, So = W.solo;
  console.log(`Pfeife: Spektralspitzen ${JSON.stringify(W.peaks)} (Hz, dB zur stärksten) · Schwerpunkt ${W.centroid} Hz · Zischen >2,5 kHz ${f(W.hissShare * 100, 1)} % (Ventil vorweg ${f(W.hissFirst * 100, 0)} %, Ausklang ${f(W.tailHiss * 100, 0)} %)`);
  console.log(`Pfeife 880 Hz allein: Einsatz ${Math.round(So.f0)} Hz -> ${Math.round(So.fS)} Hz in ${f(So.reach, 2)} s, nach dem Schließen ${Math.round(So.fEnd)} Hz · Obertöne ${f(So.h)} dB · Hauch ${f(So.breath * 100, 0)} % · Vibrato-Anteil (3-9 Hz) ${f(So.vib * 100, 0)} %`);
  for (const w of R.wolf) console.log(`Wolf: ${f(w.dur, 1)} s, ${Math.round(w.fStart)} -> ${Math.round(w.fMax)} Hz in ${f(w.rise, 2)} s, Ende ${Math.round(w.fEnd)} Hz · Obertöne ${f(w.h)} dB · Vibrato-Anteil ${f(w.vib * 100, 0)} %`);
  console.log(`Rudel: bis ${R.howl.voices} Tonspitzen gleichzeitig ${JSON.stringify(R.howl.peaks)}, rechts lauter als links um ${f(R.howl.rightOverLeft)} dB · Höhen >1,2 kHz nah/fern ${f(R.howl.hi * 100, 2)}/${f(R.howlFar.hi * 100, 2)} % · Waldhall nach dem Ruf ${f(R.howlFar.tail)} dB`);
  console.log('WAV: ' + path.join(dir, 'adv-pfeife.wav') + ' · ' + path.join(dir, 'adv-wolfsgeheul.wav'));
  check('Nichts übersteuert (Spitzen unter -1 dBFS)', ['whistle', 'howl', 'chuff', 'clack'].every((k) => R[k].peak < -1), ['whistle', 'howl'].map((k) => f(R[k].peak)).join(' / '));
  check('Pfeife deutlich lauter als ein Auspuffschlag draußen (> +4 dB) und als alle Fahrgeräusche im Wagen (> +12 dB)', W.loud - R.chuff.loud > 4 && W.loud - R.chuffInCar.loud > 12 && W.loud - R.clack.loud > 4, f(W.loud - R.chuff.loud) + ' / ' + f(W.loud - R.chuffInCar.loud) + ' dB');
  check('Pfeife: Dreiklang hoher Pfeifen (≥ 3 Spitzen 600-1200 Hz, keine starke Spitze darunter)', W.peaks.filter(([fq, d]) => fq > 600 && fq < 1200 && d > -12).length >= 3 && !W.peaks.some(([fq, d]) => fq < 550 && d > -20), JSON.stringify(W.peaks));
  check('Pfeife: nahezu sinusförmig (Obertöne < -16 dB), kein Hupen-Spektrum (Schwerpunkt < 1,5 kHz)', So.h < -16 && W.centroid < 1500, f(So.h) + ' dB, ' + W.centroid + ' Hz');
  check('Pfeife: behaucht (Rauschen um den Ton 5-40 %) und Dampfzischen hörbar (0,2-10 %)', So.breath > 0.05 && So.breath < 0.4 && W.hissShare > 0.002 && W.hissShare < 0.1, f(So.breath * 100, 0) + ' / ' + f(W.hissShare * 100, 1) + ' %');
  check('Pfeife schöpft von unten an (Einsatz ≤ 92 %, voller Ton nach 0,1-0,4 s) und fällt beim Schließen ab (≥ 2,5 %)', So.f0 < So.fS * 0.92 && So.reach > 0.1 && So.reach < 0.4 && So.fEnd < So.fS * 0.975, Math.round(So.f0) + ' -> ' + Math.round(So.fS) + ' in ' + f(So.reach, 2) + ' s -> ' + Math.round(So.fEnd));
  check('Pfeife: kein Vibrato (Anteil 3-9 Hz an der Tonhöhenbewegung < 30 %)', So.vib < 0.3, f(So.vib * 100, 0) + ' %');
  check('Pfeife: Ventil zischt vor dem Ton und im Ausklang', W.hissFirst > 0.3 && W.tailHiss > W.hissShare, f(W.hissFirst * 100, 0) + ' / ' + f(W.tailHiss * 100, 0) + ' %');
  check('Wolf: Stimmlage 280-650 Hz, schwache Obertöne (< -12 dB), Ruf 3-6 s', R.wolf.every((w) => w.fMax > 280 && w.fMax < 650 && w.h < -12 && w.dur > 3 && w.dur < 6.2), R.wolf.map((w) => Math.round(w.fMax) + ' Hz/' + f(w.h) + ' dB/' + f(w.dur, 1) + ' s').join(', '));
  check('Wolf: gleitet nach oben (≥ 12 % in 0,3-1,2 s) und fällt am Ende ab', R.wolf.every((w) => w.fMax / w.fStart > 1.12 && w.rise > 0.3 && w.rise < 1.2 && w.fEnd < w.fMax * 0.98), R.wolf.map((w) => f(w.fMax / w.fStart, 2) + 'x/' + f(w.rise, 2) + ' s').join(', '));
  check('Wolf: kein Sirenen-Vibrato (Anteil 3-9 Hz < 30 %)', R.wolf.every((w) => w.vib < 0.3), R.wolf.map((w) => f(w.vib * 100, 0) + ' %').join(', '));
  check('Geheul laut (lautestes Stück > -22 dBFS), über den Fahrgeräuschen im Wagen (> +10 dB)', R.howl.loud > -22 && R.howl.loud - R.chuffInCar.loud > 10, f(R.howl.loud) + ' dBFS');
  check('Mehrere Wölfe heulen durcheinander', R.howl.voices >= 2, R.howl.voices + ' Stimmen');
  check('Geheul kommt von der Seite der Wölfe (rechts > links um > 6 dB)', R.howl.rightOverLeft > 6, f(R.howl.rightOverLeft) + ' dB');
  check('Ferne Wölfe: leiser und dumpfer; Waldhall klingt nach dem Ruf nach (-45..-12 dB)', R.howlFar.loud < R.howl.loud - 6 && R.howlFar.hi < R.howl.hi && R.howlFar.tail > -45 && R.howlFar.tail < -12, f(R.howlFar.loud - R.howl.loud) + ' dB, Hall ' + f(R.howlFar.tail) + ' dB');
  for (const [i, s] of R.songs.entries()) { const file = path.join(dir, 'adv-lied-' + (i + 1) + '.wav'); fs.writeFileSync(file, Buffer.from(s.wav, 'base64'));
    check('Lied „' + s.title + '“: beide Stimmen in der Tonart, zweite darunter', !s.odd.length, s.odd.join(', '));
    check('Lied „' + s.title + '“: Zeilen ohne Zusatzpause, nichts übersteuert', s.gap < 1e-6 && s.drift < 1e-6 && s.peak < -1, s.beats.toFixed(1) + ' Schläge, Spitze ' + f(s.peak) + ' dBFS · ' + file); }
  check('Keine Skriptfehler', !errs.length, errs.join(' | '));
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
