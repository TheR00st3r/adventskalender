// Klangkulisse komplett per WebAudio erzeugt (keine Dateien nötig):
// Wind (böig), knirschende Schritte im Schnee, knisterndes Feuer (nach Entfernung), ferne Glocken,
// Schlittenglöckchen, Tür-Knarren. Startet erst nach der ersten Berührung/Taste (Browser-Vorgabe).
const rnd = (a, b) => a + Math.random() * (b - a);
// Schlittenschellen: gestimmt auf den C-Dur-Dreiklang (C7 E7 G7 C8 E8), die Tonart der Dorfmusik winter.mp3; nur ±3 Cent Schwebung
const SCHELLEN = [2093, 2637.02, 3135.96, 4186.01, 5274.04], schelle = (i) => SCHELLEN[i] * 2 ** (rnd(-3, 3) / 1200);

// ---- Feuer (Lagerfeuer und Backofen): tiefes, atmendes Fauchen mit leisem Zischen, darüber unregelmäßiges weiches Knistern in Grüppchen und ab und zu ein dumpfes Plopp.
// Nichts läuft im Takt: Grüppchen, Abstände, Tonhöhe und Lautstärke sind zufällig; jeder Knister hat einen weichen Anschwung (kein hartes Klicken).
// Eigene Funktion, damit sich der Klang auch ohne Lautsprecher (OfflineAudioContext, tests/fire.mjs) prüfen lässt.
export function createFire(ctx, out) {
  const sr = ctx.sampleRate, exp = (mean) => -Math.log(1 - Math.random()) * mean;
  const buffer = (seconds, fill) => { const b = ctx.createBuffer(1, Math.floor(sr * seconds), sr); fill(b.getChannelData(0)); return b; };
  // Rauschschleife ohne Sprung an der Nahtstelle (Ende wird in den Anfang übergeblendet)
  const loop = (seconds, next) => buffer(seconds, (d) => {
    const n = d.length, f = Math.floor(sr * 0.25), raw = new Float32Array(n + f);
    for (let i = 0; i < n + f; i++) raw[i] = next();
    d.set(raw.subarray(0, n)); for (let i = 0; i < f; i++) { const q = i / f; d[i] = raw[i] * Math.sqrt(q) + raw[n + i] * Math.sqrt(1 - q); }
  });
  const play = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
  const filter = (type, freq, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  let brown = 0;
  const roar = gain(0.036), hiss = gain(0.0055);
  play(loop(6.1, () => (brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02) * 3.5)).connect(filter('highpass', 70)).connect(filter('lowpass', 420)).connect(roar).connect(out);
  play(loop(4.7, () => Math.random() * 2 - 1)).connect(filter('bandpass', 2600, 0.6)).connect(hiss).connect(out);
  // Flackern: sehr langsame Zufallskurve, die Fauchen und Zischen an- und abschwellen lässt
  const flicker = play(buffer(11.3, (d) => {
    const pts = [0]; let i = 0, a = 0;
    while (i < d.length) { const len = Math.floor(sr * (0.09 + Math.random() * 0.28)), last = i + len >= d.length, b = last ? pts[0] : Math.random() * 2 - 1; for (let k = 0; k < len && i < d.length; k++, i++) d[i] = a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * k / (last ? d.length - i + k : len))); a = b; }
  }));
  const fr = gain(0.015), fh = gain(0.003); flicker.connect(fr).connect(roar.gain); flicker.connect(fh).connect(hiss.gain);
  // vorbereitete Körnchen: kurzes Rauschen mit weichem Anschwung und schnellem Ausklang
  const grain = (len, attack, tau) => buffer(len, (d) => {
    for (let i = 0; i < d.length; i++) { const t = i / sr, env = t < attack ? 0.5 - 0.5 * Math.cos(Math.PI * t / attack) : Math.exp(-(t - attack) / tau); d[i] = (Math.random() * 2 - 1) * env * Math.min(1, (d.length - i) / (sr * 0.004)); }
  });
  const ticks = Array.from({ length: 24 }, () => grain(0.05, rnd(0.0015, 0.0035), rnd(0.0015, 0.007)));
  const pops = Array.from({ length: 6 }, () => grain(0.14, rnd(0.003, 0.006), rnd(0.012, 0.028)));
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  function spark(buf, t, type, freq, q, level) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rnd(0.8, 1.25);
    s.connect(filter(type, freq, q)).connect(gain(level)).connect(out); s.start(t);
  }
  let nextGroup = 0, nextPop = 1;
  return {
    // alle Knister bis zum Zeitpunkt until einplanen; log (nur für Messungen) bekommt [Zeit, Art, Stärke]
    schedule(until, log) {
      while (nextGroup < until) {
        const strength = Math.random(), n = 1 + Math.min(9, Math.floor(exp(1.8)));   // manche Grüppchen kaum hörbar, andere deutlich
        for (let i = 0, t = nextGroup; i < n; i++, t += 0.008 + exp(0.032)) {
          const level = 0.05 + 0.24 * strength * strength * (0.25 + 0.75 * Math.random());
          spark(any(ticks), Math.max(t, ctx.currentTime), 'bandpass', 900 * Math.pow(4.5, Math.random()), rnd(0.8, 1.8), level); log?.push([t, 'tick', level]);
        }
        nextGroup += 0.04 + exp(0.26);
      }
      while (nextPop < until) {
        const level = rnd(0.12, 0.3);
        spark(any(pops), Math.max(nextPop, ctx.currentTime), 'lowpass', rnd(420, 950), 1.6, level); log?.push([nextPop, 'pop', level]);
        nextPop += 0.9 + exp(3.2);
      }
    },
    skip(now) { nextGroup = Math.max(nextGroup, now); nextPop = Math.max(nextPop, now); },   // Feuer außer Hörweite: nichts nachholen
  };
}

// ---- Gemeinsame Bausteine für Dampfpfeife und Wolfsgeheul: Rauschen, glatte Zufallskurven (unruhig, aber ohne festen Takt), Verläufe als Kurven, Hall ----
const ss01 = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const easeOut = (x) => { const t = Math.max(0, Math.min(1, x)); return 1 - (1 - t) * (1 - t); };
const noiseOf = (ctx, seconds, color = 'white') => {
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let y = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; d[i] = color === 'white' ? w * 0.5 : (y = 0.97 * y + 0.03 * w * 6) * 0.5; }
  return b;
};
// Zufallskurve um 0 (etwa -1..1): Stützpunkte in zufälligen Abständen step0..step1 s, dazwischen weich übergeblendet. Kein Vibrato: keine feste Periode.
function drift(secs, step0, step1) {
  const pts = [[0, Math.random() * 2 - 1]]; for (let t = 0; t <= secs + step1;) { t += step0 + Math.random() * (step1 - step0); pts.push([t, Math.random() * 2 - 1]); }
  return (u) => { let k = 0; while (k < pts.length - 2 && pts[k + 1][0] <= u) k++; const [ta, a] = pts[k], [tb, b] = pts[k + 1], q = Math.max(0, Math.min(1, (u - ta) / (tb - ta))); return a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * q)); };
}
// Verlauf eines Parameters (Tonhöhe, Lautstärke, Filter) ab t über secs Sekunden als Kurve fn(u), 200 Stützwerte je Sekunde
function curve(param, t, secs, fn) { const n = Math.max(2, Math.ceil(secs * 200) + 1), c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = fn(secs * i / (n - 1)); param.setValueCurveAtTime(c, t, secs); }
const src = (ctx, buf, t, stop, offset = 0) => { const s = ctx.createBufferSource(); s.buffer = buf; s.start(t, offset); s.stop(stop); return s; };
const biquad = (ctx, type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
// Hall: Impulsantwort aus abklingendem Stereo-Rauschen (tau = Abklingzeit), das mit der Zeit dumpfer wird (damp); auf Energie 1 normiert, je Kontext und Art einmal berechnet
let irs = null;
function reverb(ctx, key, secs, tau, damp) {
  irs ||= new WeakMap(); let m = irs.get(ctx); if (!m) irs.set(ctx, (m = new Map())); let b = m.get(key);
  if (!b) {
    const sr = ctx.sampleRate, n = Math.floor(sr * secs); b = ctx.createBuffer(2, n, sr); let e = 0;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = Math.min(0.97, 0.15 + damp * t); y = y * k + (Math.random() * 2 - 1) * (1 - k); d[i] = y * Math.min(1, t / 0.006) * Math.exp(-t / tau) * Math.min(1, (n - i) / (sr * 0.05)); e += d[i] * d[i]; } }
    const s = 1 / Math.sqrt(e / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= s; }
    m.set(key, b);
  }
  const cv = ctx.createConvolver(); cv.normalize = false; cv.buffer = b; return cv;
}

// ---- Dampfpfeife (PolarXpress): angeblasene Pfeifen, keine Hupe. Drei Pfeifen als Dreiklang (698/880/1047 Hz), jede nahezu sinusförmig (Obertöne < -20 dB)
// und umhüllt von behauchtem Rauschen genau auf ihrem Ton. Ablauf: das Ventil öffnet (Zischen), dann „schöpft“ jeder Ton von unten an: Tonhöhe (ab 80 %) und
// Lautstärke steigen in 0,2-0,3 s, weil sich der Dampfdruck aufbaut; danach schwankt die Tonhöhe leicht und unregelmäßig mit dem Druck (keine Vibrato-Periode).
// Beim Schließen fällt der Ton um ~9 % ab und das Dampfzischen klingt nach; kurzer Hall dazu. Offline vermessen in tests/trainsound.mjs.
let whistleWave = null, howlWave = null;
const WHISTLE_PIPES = [[698, 0.25, 0], [880, 0.2, 0.025], [1047, 0.16, 0.05]];   // [Hz, Pegel, Verzögerung s]: die höheren Pfeifen sprechen etwas später an
export function steamWhistle(ctx, out, { when = 0, v = 1, dur = 1.9, pipes = null } = {}) {   // pipes: nur für Messungen (einzelne Pfeifen nach Frequenz)
  const t0 = ctx.currentTime + when, ta = t0 + 0.12, t1 = t0 + dur, REL = 0.3, end = t1 + 1.2;
  whistleWave ||= new WeakMap(); let wave = whistleWave.get(ctx);
  if (!wave) { const h = [0, 1, 0.06, 0.025, 0.01]; wave = ctx.createPeriodicWave(new Float32Array(h.length), Float32Array.from(h)); whistleWave.set(ctx, wave); }
  const bus = ctx.createGain(); bus.gain.value = v; bus.connect(out);
  const wet = ctx.createGain(); wet.gain.value = 0.32; bus.connect(reverb(ctx, 'whistle', 1.4, 0.3, 2.5)).connect(wet).connect(out);
  const wn = noiseOf(ctx, dur + 2.2), press = drift(dur + 1, 0.2, 0.45);   // Dampfdruck: gemeinsam für alle Pfeifen
  for (const [f, a, lag] of pipes ? WHISTLE_PIPES.filter((q) => pipes.includes(q[0])) : WHISTLE_PIPES) {
    const ts = ta + lag, secs = t1 + REL - ts, endU = t1 - ts, scoop = 0.25 + lag * 1.4 + Math.random() * 0.06, own = drift(secs, 0.15, 0.4);
    const pitch = (u) => f * (0.8 + 0.2 * ss01(u / scoop)) * (1 + 0.005 * press(u + lag) + 0.0025 * own(u)) * (1 - 0.09 * ss01((u - endU) / REL));
    const level = (u) => a * Math.pow(ss01(u / (scoop * 0.9)), 1.2) * (1 + 0.07 * press(u + lag)) * (1 - ss01((u - endU) / REL));
    const o = ctx.createOscillator(); o.setPeriodicWave(wave); curve(o.frequency, ts, secs, pitch);
    const g = ctx.createGain(); g.gain.value = 0; curve(g.gain, ts, secs, level); o.connect(g).connect(bus); o.start(ts); o.stop(ts + secs + 0.02);
    // Hauch: schmalbandiges Rauschen auf dem Pfeifenton, beim Anblasen stärker (der Ton wächst aus dem Rauschen)
    const bp = biquad(ctx, 'bandpass', f, 8); curve(bp.frequency, ts, secs, pitch);
    const ng = ctx.createGain(); ng.gain.value = 0; curve(ng.gain, ts, secs, (u) => a * 14 * ss01(u / 0.04) * (1 + 1.6 * (1 - ss01(u / scoop))) * (1 + 0.1 * own(u)) * (1 - ss01((u - endU) / REL)));
    src(ctx, wn, ts, ts + secs + 0.02, Math.random() * 0.5).connect(bp).connect(ng).connect(bus);
  }
  // Ventil: breites Dampfzischen vorweg, leise unter dem Ton, beim Schließen kurz stärker und dann ausklingend
  const hg = ctx.createGain(); hg.gain.value = 0; hg.gain.setValueAtTime(0.0001, t0); hg.gain.exponentialRampToValueAtTime(0.16, t0 + 0.03); hg.gain.setValueAtTime(0.16, ta + 0.06);
  hg.gain.exponentialRampToValueAtTime(0.07, ta + 0.45); hg.gain.setValueAtTime(0.07, t1); hg.gain.exponentialRampToValueAtTime(0.15, t1 + 0.07); hg.gain.exponentialRampToValueAtTime(0.05, t1 + 0.55); hg.gain.exponentialRampToValueAtTime(0.0001, end - 0.05);
  src(ctx, wn, t0, end, 0.7).connect(biquad(ctx, 'highpass', 1600, 0.6)).connect(biquad(ctx, 'bandpass', 4800, 0.55)).connect(hg).connect(bus);
  return end;
}

// ---- Wolfsgeheul: jeder Wolf ein fast reiner Ton (eigene Stimmlage 330-600 Hz, Obertöne schwach) mit behauchtem Einsatz. Ein Ruf dauert 3-5 s: weich ansetzen,
// in 0,5-1 s nach oben gleiten, dann halten mit nur langsamer zufälliger Drift (kein LFO, kein gleichmäßiges Auf und Ab), am Ende abfallen, mit kurzem Brechen
// der Stimme. Die Wölfe setzen versetzt ein, manche mit kurzem Vorruf, nie im Gleichtakt. Aus der Richtung der Wölfe (pan -1 links .. 1 rechts);
// far 0..1 (Entfernung): mehr Waldhall, weniger Direktschall, dumpfer.
export function wolfHowl(ctx, out, { when = 0, v = 1, pan = 0, n = 3, far = 0 } = {}) {
  howlWave ||= new WeakMap(); let wave = howlWave.get(ctx);
  if (!wave) { const h = [0, 1, 0.12, 0.045, 0.015]; wave = ctx.createPeriodicWave(new Float32Array(h.length), Float32Array.from(h)); howlWave.set(ctx, wave); }
  const t0 = ctx.currentTime + when, fr = Math.max(0, Math.min(1, far));
  const lp = biquad(ctx, 'lowpass', 5200 - fr * 3700, 0.5), dry = ctx.createGain(), wet = ctx.createGain(); dry.gain.value = v * (1 - fr * 0.5); wet.gain.value = v * (0.3 + fr * 0.35);
  lp.connect(dry).connect(out); lp.connect(reverb(ctx, 'forest', 3.4, 0.75, 2.2)).connect(wet).connect(out);
  const wn = noiseOf(ctx, 6.5), voices = [370, 430, 490, 550, 330, 600].sort(() => Math.random() - 0.5);
  let end = 0;
  function call(t, f, len, k, p, short) {   // ein Ruf: Gleiten nach oben, Halten mit Drift, Abfall mit Brechen
    const rise = short ? 0.3 + Math.random() * 0.15 : 0.7 + Math.random() * 0.5, fall = short ? 0.3 : 0.6 + Math.random() * 0.4, hold = Math.max(0.1, len - rise - fall);
    const from = 0.66 + Math.random() * 0.08, dr = drift(len, 0.35, 0.8), da = drift(len, 0.3, 0.7), brk = len - fall * (0.45 + Math.random() * 0.25), drop = 0.05 + Math.random() * 0.06;
    const pitch = (u) => f * (from + (1 - from) * (easeOut(u / rise) + ss01(u / rise)) / 2 - 0.03 * ss01((u - rise) / hold)) * (1 + 0.016 * dr(u) * ss01(u / rise)) * (1 - 0.16 * ss01((u - len + fall) / fall)) * (1 - drop * ss01((u - brk) / 0.04));
    const env = (u) => Math.pow(ss01(u / (rise * 0.75)), 1.3) * (1 - ss01((u - len + fall * 0.9) / (fall * 0.9)));
    const level = (u) => k * env(u) * (1 + 0.12 * da(u)) * (1 - 0.3 * ss01((u - brk) / 0.05));
    const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (pn) { pn.pan.value = p; pn.connect(lp); }
    const dst = pn || lp;
    const o = ctx.createOscillator(); o.setPeriodicWave(wave); curve(o.frequency, t, len, pitch);
    const g = ctx.createGain(); g.gain.value = 0; curve(g.gain, t, len, level); o.connect(g).connect(dst); o.start(t); o.stop(t + len + 0.02);
    // Atem: Rauschen auf dem Ton, beim Einsatz deutlich (behauchter Beginn), danach leise
    const bp = biquad(ctx, 'bandpass', f, 6); curve(bp.frequency, t, len, pitch);
    const ng = ctx.createGain(); ng.gain.value = 0; curve(ng.gain, t, len, (u) => k * (4 * env(u) + 14 * ss01(u / 0.08) * (1 - ss01(u / (rise * 0.9)))) * (1 - ss01((u - len + fall * 0.8) / (fall * 0.8))));
    src(ctx, wn, t, t + len + 0.02, Math.random() * Math.max(0, wn.duration - len - 0.1)).connect(bp).connect(ng).connect(dst);
    end = Math.max(end, t + len);
  }
  let t = t0;
  voices.slice(0, n).forEach((f0, i) => {
    const f = f0 * (0.97 + Math.random() * 0.06), k = (i === 0 ? 1 : 0.6 + Math.random() * 0.3) * 0.3, p = Math.max(-1, Math.min(1, pan * 0.85 + (Math.random() - 0.5) * 0.35));
    let ts = t;
    if (i > 0 && Math.random() < 0.45) { const l = 0.9 + Math.random() * 0.5; call(ts, f * 0.93, l, k * 0.7, p, true); ts += l + 0.3 + Math.random() * 0.4; }   // kurzer Vorruf
    call(ts, f, (i === 0 ? 3.6 : 2.8) + Math.random() * 1.6, k, p, false);
    t += 0.6 + Math.random() * 1.1;   // der nächste Wolf setzt versetzt ein
  });
  return end;
}

export function createAudio({ ctx: given = null, bare = false } = {}) {   // given/bare: eigener (z. B. Offline-)Kontext ohne Wind, Feuer und Glocken – nur für Messungen
  let ctx = null, master = null, roomSend = null, caveSend = null, windGain = null, windFilt = null, fireGain = null, fire = null, started = false;
  let vol = 1; try { const v = parseFloat(localStorage.getItem('volume')); if (v >= 0 && v <= 1) vol = v; } catch { /* egal */ }
  let fanBus = null;   // Kuhglocken und Ratschen an der Schanze
  let muted = false; try { muted = localStorage.getItem('sound') === 'off'; } catch { /* egal */ }
  let brookG = null, noiseBuf = null, nextAmb = 0, lastJingle = 0, trab = 0, trabAt = 0, carolUntil = 0, lastUpdate = 0, engineNode = null, carveNode = null;
  const listeners = new Set();
  // Räumlicher Klang: jede Quelle hat einen Platz (spots) mit Lautstärke nach Abstand und Links/Rechts nach Blickrichtung; via leitet tone/burst dorthin
  let via = null, ear = null, firePan = null, wall = null;
  const spots = new Map();
  const panner = () => (ctx.createStereoPanner ? ctx.createStereoPanner() : Object.assign(ctx.createGain(), { pan: null }));
  function hear(x, z, range) {   // { v, pan } aus Sicht des Hörers
    if (!ear) return { v: 0, pan: 0 };
    const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz) || 1e-3, front = (dx * ear.fx + dz * ear.fz) / d;
    return { v: Math.max(0, 1 - d / range) ** 1.5 * (0.85 + 0.15 * front), pan: ((dz * ear.fx - dx * ear.fz) / d) * 0.85 * Math.min(1, d / 2.5) };
  }
  function aim(s, t, tc) { const h = hear(s.x, s.z, s.range); s.v = h.v; s.g.gain.setTargetAtTime(h.v, t, tc); s.p.pan?.setTargetAtTime(h.pan, t, tc); }
  function spot(key, x, z, range) {
    let s = spots.get(key);
    if (!s) { s = { x, z, range, v: 0, g: ctx.createGain(), p: panner() }; s.g.gain.value = 0; s.g.connect(s.p).connect(master); spots.set(key, s); aim(s, ctx.currentTime, 0.01); }
    else if (s.x !== x || s.z !== z) { s.x = x; s.z = z; aim(s, ctx.currentTime, 0.05); }
    return s;
  }

  function noise(seconds = 2) {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), fade = Math.floor(ctx.sampleRate * 0.25), raw = new Float32Array(len + fade);
    let b0 = 0, b1 = 0, b2 = 0;   // rosa Rauschen
    for (let i = 0; i < len + fade; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    // Schleifennaht überblenden (sonst knackt es bei jedem Durchlauf, z. B. im Wind)
    d.set(raw.subarray(0, len)); for (let i = 0; i < fade; i++) { const q = i / fade; d[i] = raw[i] * Math.sqrt(q) + raw[len + i] * Math.sqrt(1 - q); }
    return (noiseBuf = buf);
  }
  function loopNoise() { const s = ctx.createBufferSource(); s.buffer = noise(); s.loop = true; s.start(); return s; }

  function start() {
    if (started) { ctx?.resume?.(); return; }
    try { ctx = given || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    started = true;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9 * vol;
    if (bare) { master.connect(ctx.destination); return; }   // Messungen (Offline-Kontext) hören den reinen Klang, ohne Limiter und Raum
    // Ausgang: Limiter (fängt Spitzen ab, wenn viele Klänge zusammenfallen: Fanfare + Glocken + Wind) und Raumhall für Innenräume.
    // Alle Klänge hängen an master; dahinter geht es parallel trocken und über die Hall-Schiene (roomSend, draußen 0) zum Limiter.
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.18;
    // Weicher Begrenzer dahinter: bis 0,8 unverändert, darüber rund an 0,95 anschmiegen (der Kompressor lässt kurze Spitzen durch) – nie Übersteuern
    const sat = ctx.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < curve.length; i++) { const x = (i / 1024) - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= 0.8 ? a : 0.8 + 0.15 * Math.tanh((a - 0.8) / 0.15)); }
    sat.curve = curve; lim.connect(sat).connect(ctx.destination);
    const out = lim;
    master.connect(lim);
    roomSend = ctx.createGain(); roomSend.gain.value = 0; const roomWet = ctx.createGain(); roomWet.gain.value = 0.6;
    master.connect(roomSend); roomSend.connect(reverb(ctx, 'room', 1.1, 0.3, 3)).connect(roomWet).connect(out);   // kurzer, dumpfer Hall (Holzstube, ca. 0,5 s hörbar)
    caveSend = ctx.createGain(); caveSend.gain.value = 0; const caveWet = ctx.createGain(); caveWet.gain.value = 0.7;
    master.connect(caveSend); caveSend.connect(reverb(ctx, 'cave', 3.2, 0.9, 1.2)).connect(caveWet).connect(out);   // Gletscherhöhle: langer, heller Hall
    // Wind
    const ws = loopNoise(); windFilt = ctx.createBiquadFilter(); windFilt.type = 'lowpass'; windFilt.frequency.value = 400; windFilt.Q.value = 0.7;
    windGain = ctx.createGain(); windGain.gain.value = 0.03; ws.connect(windFilt).connect(windGain).connect(master);
    // Feuer: alles läuft über einen Regler (Entfernung)
    fireGain = ctx.createGain(); fireGain.gain.value = 0; firePan = panner(); fireGain.connect(firePan).connect(master); fire = createFire(ctx, fireGain);
    crackleLoop(); ctx.resume?.();
    listeners.forEach((fn) => fn());
  }

  let fireVol = 0;
  function crackleLoop() {   // plant das Knistern jeweils ein Stück im Voraus ein (die Abstände selbst sind zufällig)
    setInterval(() => {
      if (!ctx || !fire) return;
      fire.skip(ctx.currentTime);
      if (fireVol >= 0.02 && !muted && ctx.state === 'running') fire.schedule(ctx.currentTime + 0.3);
    }, 100);
  }
  // Gähnen: vier selbst aufgenommene Dateien, beim Hinlegen und Aufwachen zufällig eine (nie zweimal dieselbe hintereinander), erst bei Bedarf geladen
  const yawns = []; let lastYawn = -1;
  const recs = {};   // geladene Aufnahmen (sounds/…)
  const organWave = [], organVoices = [];   // Orgel: Klangfarben je Register, klingende Stimmen
  // Vordergrundmusik: solange andere Musik läuft (Grammophon, Spieluhr, Chor, Orgel …), meldet onForeground(true), damit die Hintergrundmusik ausblendet
  let fgUntil = 0, fgOn = false, fgCb = null;
  const fg = (sec) => { fgUntil = Math.max(fgUntil, performance.now() + sec * 1000); }, fgStop = () => { fgUntil = 0; };
  const total = (notes) => notes.reduce((a, n) => a + n[1], 0);
  setInterval(() => { const on = performance.now() < fgUntil; if (on !== fgOn) { fgOn = on; fgCb?.(on); } }, 250);
  const loadYawn = (i) => (yawns[i] ||= fetch(`sounds/yawn-${i + 1}.mp3`).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).catch(() => (yawns[i] = null)));
  function fanAus(ort) {   // Ausgang für einen Platz am Auslauf der Schanze: Links/Rechts und Lautstärke nach Abstand wie bei spots, aber über den Bus der Zuschauer
    if (!ort) return fanBus.g; const neu = !spots.has('fan-' + ort.key), s = spot('fan-' + ort.key, ort.x, ort.z, 190); if (neu) { s.p.disconnect(); s.p.connect(fanBus.g); } return s.g;
  }
  function burst({ freq = 1500, q = 1, dur = 0.08, gain = 0.2, type = 'bandpass', attack = 0.004, when = 0 }) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noise(); const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(), t = ctx.currentTime + when; g.gain.value = 0; g.gain.setValueAtTime(0.0001, t);   // value = 0: sonst läuft das erste Sample noch mit Verstärkung 1 durch (hörbarer Knacks)
    g.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(via || master); s.loop = true; s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);   // Schleife: lange Klänge liefen sonst über das Pufferende und brachen abrupt ab
  }
  function tone(freq, { dur = 2.5, gain = 0.05, type = 'sine', when = 0, glide = 0 } = {}) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + when; g.gain.value = 0; o.type = type; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(via || master); o.start(t); o.stop(t + dur + 0.05);
  }
  // Im Hintergrund (Tab/Handy gesperrt) den Ton anhalten, danach weiterlaufen lassen
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend?.(); else ctx.resume?.(); });
  return {
    onForeground(cb) { fgCb = cb; },
    start,
    yawn(delay = 0) {
      if (!ctx || muted || bare) return;
      const t = ctx.currentTime + delay, i = lastYawn < 0 ? Math.floor(Math.random() * 4) : (lastYawn + 1 + Math.floor(Math.random() * 3)) % 4; lastYawn = i;
      loadYawn(i)?.then((buf) => {
        if (!buf || muted) return;
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = 0.7; s.connect(g).connect(master); s.start(Math.max(t, ctx.currentTime));
      });
    },
    isRunning: () => !!ctx && ctx.state === 'running',
    isMuted: () => muted,
    raw: () => (ctx && master ? { ctx, out: master } : null),   // eigener Klang-Bus (Hüttenmusik, apreski.js) hängt am master: Stumm und Lautstärke gelten mit
    onStart: (fn) => { listeners.add(fn); },
    cave(on) { caveSend?.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.5); },   // Eishöhle: langer Hall zu/aus
    setMuted(m) {
      muted = m; try { localStorage.setItem('sound', m ? 'off' : 'on'); } catch { /* egal */ }
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.9 * vol, ctx.currentTime, 0.08);
    },
    getVolume: () => vol,
    setVolume(v) {
      vol = Math.max(0, Math.min(1, v)); try { localStorage.setItem('volume', String(vol)); } catch { /* egal */ }
      if (master && !muted) master.gain.setTargetAtTime(0.9 * vol, ctx.currentTime, 0.05);
    },
    // jeden Frame: Windstärke (0..1), Abstand zum Feuer, Abstand zum Schlitten (null = nicht da); indoor = drinnen (Backstube): Wind nur ganz leise
    update({ gust = 0.5, fireDist = 99, sleighDist = null, indoor = false, listener = null, fireAt = null }) {
      if (!ctx) return;
      const nowMs = performance.now(); if (nowMs - lastUpdate < 90) return; lastUpdate = nowMs;   // Reglerwerte ~11x pro Sekunde reichen (Zeitkonstanten 0,2-0,4 s); jeden Frame würde die Automations-Zeitleiste fluten
      const t = ctx.currentTime;
      ear = listener;   // ohne Hörer (drinnen, Nordpol) schweigen die Quellen im Dorf
      for (const s of spots.values()) aim(s, t, 0.15);
      firePan?.pan?.setTargetAtTime(ear && fireAt ? hear(fireAt.x, fireAt.z, 22).pan : 0, t, 0.15);
      roomSend?.gain.setTargetAtTime(indoor ? 0.55 : 0, t, 0.3);   // drinnen Hall dazu, draußen aus (sanft, kein Sprung beim Betreten)
      windGain.gain.setTargetAtTime(indoor ? 0.0008 : 0.01 + gust * 0.03, t, 0.4); windFilt.frequency.setTargetAtTime(indoor ? 160 : 220 + gust * 650, t, 0.4);
      fireVol = Math.max(0, 1 - fireDist / 22) ** 1.6; fireGain.gain.setTargetAtTime(fireVol, t, 0.2);
      if (!bare && !indoor && !muted && sleighDist === null && nowMs > nextAmb) {   // Nachtstimmung: ab und zu ein Käuzchen weit weg oder ein Ast, der unter Schnee knackt
        nextAmb = nowMs + 22000 + Math.random() * 38000;
        if (nowMs < 3000 + 22000) { /* gleich nach dem Start still */ } else if (Math.random() < 0.6) { const f = rnd(330, 400); [0, 0.38, 0.8].forEach((w, i) => tone(f * (i === 2 ? 0.92 : 1), { dur: i === 2 ? 0.5 : 0.22, gain: 0.012, type: 'sine', glide: 0.9, when: w })); }
        else { burst({ freq: rnd(1200, 2000), q: 4, dur: 0.05, gain: 0.05 }); burst({ freq: rnd(600, 900), q: 3, dur: 0.07, gain: 0.04, when: 0.06 }); }
      }
      if (sleighDist !== null && performance.now() - lastJingle > 340) {
        lastJingle = performance.now(); const v = Math.max(0, 1 - sleighDist / 160) ** 1.4;
        if (v > 0.02 && Math.random() < 0.8) tone(schelle(Math.floor(Math.random() * 4)), { dur: 0.75, gain: 0.024 * v });
      }
    },
    // Dauerquelle mit Ort (Hüttenmusik): Ausgang des Platzes key bei (x, z), dorthin leitet der Aufrufer seinen Klang; null ohne Hörer (drinnen)
    feed(key, x, z, range) { if (!ctx || bare || !ear || !Number.isFinite(x + z)) return null; return spot(key, x, z, range).g; },
    // Klang aus der Richtung (x, z) abspielen (ohne play: Quelle nur nachführen); false = zu weit weg
    at(key, x, z, range, play) {
      if (!ctx || bare || !ear || !Number.isFinite(x + z)) {   // ohne Hörer (drinnen): Außenklang nur gedämpft durch die Wand, sonst ungerichtet
        if (ctx && !bare && !ear && play) { if (!wall) { wall = ctx.createBiquadFilter(); wall.type = 'lowpass'; wall.frequency.value = 450; const wg = ctx.createGain(); wg.gain.value = 0.2; wall.connect(wg).connect(master); } via = wall; try { play(); } finally { via = null; } return true; }
        play?.(); return !!ctx;
      }
      const s = spot(key, x, z, range); if (!play) return true;
      if (s.v < 0.02) return false;
      via = s.g; try { play(); } finally { via = null; }
      return true;
    },
    // Quelle ist ein Objekt der Szene (oder {x, z}); range nur setzen, wenn die Lautstärke nicht schon selbst vom Abstand abhängt
    from(key, o, play, range = Infinity) {
      if (!o) { play?.(); return false; }
      if (o.updateWorldMatrix) { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return this.at(key, e[12], e[14], range, play); }
      const q = o.position || o;   // auch Stellvertreter wie { position } (Figuren an der Krippe)
      return this.at(key, q.x, q.z, range, play);
    },
    murmur(x, z) {   // Stimmengewirr und Tassenklirren am Weihnachtsmarkt; einmal angelegt, läuft es mit
      if (!ctx || bare || spots.get('market')?.loop) return;
      const s = spot('market', x, z, 26);
      const bands = [[330, 2.5], [620, 3], [1100, 3.5]].map(([f, q]) => { const bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.value = 0; loopNoise().connect(bp).connect(g).connect(s.g); return { bp, g, f }; });
      s.loop = setInterval(() => {
        if (muted || s.v < 0.02 || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        for (const b of bands) { b.g.gain.setTargetAtTime(rnd(0.02, 0.22), t, 0.07); b.bp.frequency.setTargetAtTime(b.f * rnd(0.8, 1.25), t, 0.07); }
        if (Math.random() < 0.05) { via = s.g; const f = rnd(2100, 2900); tone(f, { dur: 0.18, gain: 0.03 }); tone(f * 1.5, { dur: 0.1, gain: 0.012, when: 0.07 }); via = null; }
      }, 160);
    },
    step(speed01, surf = 'snow') {   // Schritt: Knirschen im Schnee; auf dem Pflaster dumpfes Klacken, auf festgetretenem Weg dunkleres Knarzen
      if (!ctx || muted) return;
      const v = 0.07 + speed01 * 0.12;
      if (surf === 'stone') { tone(rnd(170, 230), { dur: 0.07, gain: v * 0.9, type: 'sine', glide: 0.6 }); burst({ freq: rnd(2800, 3600), q: 1.2, dur: 0.035, gain: v * 0.5, attack: 0.002 }); burst({ freq: rnd(1700, 2300), q: 0.8, dur: 0.06, gain: v * 0.3, attack: 0.006 }); return; }
      if (surf === 'path') { burst({ freq: rnd(1000, 1500), q: 0.9, dur: 0.08, gain: v * 0.9, attack: 0.006 }); burst({ freq: rnd(3500, 5000), q: 0.6, dur: 0.04, gain: v * 0.3, type: 'highpass', when: 0.01 }); return; }
      // Schnee: Knirschen = viele winzige Eiskristall-Knackser in rascher Folge (körnig, ungleich laut) auf einem weichen, dumpfen Tritt
      burst({ freq: rnd(250, 380), q: 0.9, dur: 0.09, gain: v * 0.45, attack: 0.008 });
      for (let i = 0, n = 9 + Math.round(speed01 * 4); i < n; i++) burst({ freq: rnd(1400, 4200), q: rnd(1.5, 3.5), dur: rnd(0.008, 0.02), gain: v * rnd(0.12, 0.4), attack: 0.001, when: 0.01 + (i / n) ** 1.3 * 0.17 + Math.random() * 0.012 });
    },
    door() {   // Holztür knarrt auf, dazu ein kurzes Klopfen
      if (!ctx || muted) return;
      tone(150, { dur: 0.7, gain: 0.035, type: 'sawtooth', glide: 0.6 }); burst({ freq: 700, q: 3, dur: 0.6, gain: 0.04, attack: 0.1 });
      burst({ freq: 260, q: 2, dur: 0.12, gain: 0.25, when: 0 });
    },
    whoosh() { if (!ctx || muted) return; burst({ freq: 900, q: 0.6, dur: 0.22, gain: 0.06, attack: 0.08, type: 'highpass' }); },
    bells(v = 1) {   // Schlittenschellen: ein Schütteln je Aufruf; dicht hintereinander (Fahrt) im Trab betont: stark, leicht, mittel, leicht
      if (!ctx || muted || v < 0.02) return;
      const now = ctx.currentTime; trab = now - trabAt < 0.8 ? (trab + 1) % 4 : 0; trabAt = now;   // nach einer Pause wieder mit dem betonten Schlag
      const [noten, k] = [[[0, 2], 1], [[1], 0.5], [[0, 1], 0.75], [[2], 0.5]][trab];
      noten.forEach((i, n) => { const w = n * 0.03; tone(schelle(i), { dur: 0.75, gain: 0.017 * v * k, when: w }); tone(schelle(i) / 2, { dur: 0.6, gain: 0.009 * v * k, when: w }); });   // weiche Sinustöne, eine Oktave tiefer unterlegt
      burst({ freq: 7600, q: 0.9, dur: 0.07, gain: 0.007 * v * k, type: 'highpass', attack: 0.012 });   // ganz leises Rasseln der Kügelchen
    },
    engine(v, thr = 0, hell = 1) {   // Schneemobil-Motor: tiefes Sägezahn-Brummen, Drehzahl folgt Tempo und Gas; null = Motor aus
      if (!ctx) return;
      const t = ctx.currentTime;
      if (v === null) { if (engineNode) { engineNode.g.gain.setTargetAtTime(0, t, 0.15); const n = engineNode; engineNode = null; setTimeout(() => { try { n.o.stop(); n.o2.stop(); } catch { /* schon aus */ } }, 800); } return; }
      if (!engineNode) {
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2; g.gain.value = 0;
        o.connect(f); o2.connect(f); f.connect(g).connect(master); o.start(); o2.start(); engineNode = { o, o2, f, g, last: 0 };
      }
      const now = performance.now(); if (now - engineNode.last < 60) return; engineNode.last = now;
      const rpm = (38 + v * 95 + Math.max(0, thr) * 14) * hell;   // hell > 1: höher und kerniger (Snowbike)
      engineNode.o.frequency.setTargetAtTime(rpm, t, 0.12); engineNode.o2.frequency.setTargetAtTime(rpm * 0.5, t, 0.12);
      engineNode.f.frequency.setTargetAtTime((300 + v * 900) * hell * hell, t, 0.15); engineNode.g.gain.setTargetAtTime(muted ? 0 : 0.045 + v * 0.05, t, 0.1);
    },
    skate(speed01) {   // Kufe kratzt übers Eis: helles, langgezogenes Schaben beim Abstoßen
      if (!ctx || muted) return;
      const v = 0.025 + speed01 * 0.045;
      burst({ freq: rnd(3200, 4400), q: 1.4, dur: 0.38, gain: v, attack: 0.06 }); burst({ freq: rnd(7000, 9000), q: 0.7, dur: 0.3, gain: v * 0.45, type: 'highpass', attack: 0.05 });
    },
    chimeNote(f) {   // Glockenspiel: heller Anschlag mit Obertönen, klingt lange aus
      if (!ctx || muted) return;
      fg(3);
      tone(f, { dur: 1.5, gain: 0.13 }); tone(f * 2.0, { dur: 0.9, gain: 0.035 }); tone(f * 2.76, { dur: 0.5, gain: 0.03 }); tone(f * 5.4, { dur: 0.16, gain: 0.014 });
    },
    // Kirchenorgel: Ton hält, solange die Taste gedrückt ist (organOn liefert den Griff, organOff lässt ihn ausklingen); Register 0 Prinzipal, 1 Flöte, 2 Tutti
    organOn(freq, reg = 0) {
      if (!ctx || muted) return null;
      fg(60);   // Taste gehalten: Hintergrundmusik bleibt weg; organOff gibt nach 2,5 s frei
      // Eine Stimme = 2 leicht verstimmte Oszillatoren mit fertiger Klangfarbe (PeriodicWave) statt 5–7 Einzeltönen; Teiltöne wie zuvor, bezogen auf den Grundton der Welle
      organWave[reg] ||= (() => { const [base, parts] = [[0.5, [[1, 0.35], [2, 1], [4, 0.5], [6, 0.3], [8, 0.2]]], [1, [[1, 1], [2, 0.12], [3, 0.05]]], [0.5, [[1, 0.5], [2, 1], [4, 0.7], [6, 0.5], [8, 0.4], [12, 0.25], [16, 0.12]]]][reg] || [1, [[1, 1]]], im = new Float32Array(17); for (const [h, v] of parts) im[h] = v * 0.5; return { base, wave: ctx.createPeriodicWave(new Float32Array(17), im, { disableNormalization: true }) }; })();
      const { base, wave } = organWave[reg], t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), os = [];
      lp.type = 'lowpass'; lp.frequency.value = [3200, 1500, 5200][reg] || 3200; hp.type = 'highpass'; hp.frequency.value = 55;   // nichts unter 55 Hz: Lautsprecher und Limiter kommen mit Tiefstbass nicht klar
      g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.2, t, 0.012);   // weicher Einsatz (ca. 35 ms) ohne Sprung
      for (const det of [-2, 2]) { const o = ctx.createOscillator(), og = ctx.createGain(); o.setPeriodicWave(wave); o.frequency.value = freq * base; o.detune.value = det; og.gain.value = 0.5; o.connect(og).connect(lp); o.start(t); os.push(o); }
      lp.connect(hp).connect(g).connect(master);
      const h = { g, os }; organVoices.push(h); if (organVoices.length > 12) this.organOff(organVoices[0]);   // höchstens 12 Stimmen gleichzeitig
      return h;
    },
    organOff(h) {
      if (!h || !ctx) return; fgUntil = performance.now() + 2500; const t = ctx.currentTime, i = organVoices.indexOf(h); if (i >= 0) organVoices.splice(i, 1);
      h.g.gain.setTargetAtTime(0, t, 0.07);   // läuft vom aktuellen Wert aus weiter, kein Sprung (auch bei kurzen Anschlägen)
      for (const o of h.os) try { o.stop(t + 0.6); } catch { /* schon gestoppt */ }
    },
    chimeOops() { if (!ctx || muted) return; tone(196, { dur: 0.5, gain: 0.06, type: 'triangle', glide: 0.8, when: 0.25 }); },   // daneben: ein sanftes, tiefes „Och“
    canHit(k = 0.5) {   // Dosenwerfen: Blechscheppern, mit mehr Dosen lauter
      if (!ctx || muted) return;
      burst({ freq: rnd(2200, 3200), q: 1.1, dur: 0.18, gain: 0.14 + k * 0.14, attack: 0.001 });
      for (let i = 0; i < 3 + Math.round(k * 4); i++) { const f = rnd(620, 1500), when = i * rnd(0.015, 0.045); tone(f, { dur: 0.22, gain: 0.03, type: 'triangle', when }); tone(f * 2.41, { dur: 0.12, gain: 0.014, type: 'square', when }); }
    },
    canDrop(k = 0.5) { if (!ctx || muted) return; const f = rnd(500, 1100); tone(f, { dur: 0.16, gain: 0.012 + k * 0.025, type: 'triangle' }); tone(f * 2.41, { dur: 0.08, gain: 0.006 + k * 0.008, type: 'square' }); },
    canClonk() { if (!ctx || muted) return; tone(210, { dur: 0.45, gain: 0.09, type: 'triangle' }); tone(210 * 2.76, { dur: 0.2, gain: 0.025 }); burst({ freq: 500, q: 1, dur: 0.1, gain: 0.15, attack: 0.001 }); },
    canWin() { if (!ctx || muted) return; [784, 988, 1175, 1568].forEach((f, i) => tone(f, { dur: 0.6, gain: 0.05, when: i * 0.09 })); },
    iceChip(k = 0) {   // Schnitzeisen im Eis: heller Anschlag, klirrende Splitter; mit dem Fortschritt (k 0..1) etwas höher
      if (!ctx || muted) return;
      const f = 1500 + k * 700 + rnd(-60, 60);
      tone(f, { dur: 0.22, gain: 0.07, type: 'triangle', glide: 0.92 }); tone(f * 2.76, { dur: 0.12, gain: 0.018 });
      burst({ freq: rnd(2800, 3600), q: 1.2, dur: 0.09, gain: 0.16, attack: 0.001 });
      for (let i = 0; i < 4; i++) tone(rnd(3400, 6800), { dur: 0.1, gain: 0.016, when: 0.04 + i * rnd(0.025, 0.05) });
    },
    iceDone() {   // Skulptur fertig: gläserner Dreiklang mit Glitzern
      if (!ctx || muted) return;
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { tone(f, { dur: 1.6, gain: 0.05, when: i * 0.11 }); tone(f * 2.76, { dur: 0.6, gain: 0.008, when: i * 0.11 }); });
      for (let i = 0; i < 10; i++) tone(rnd(3500, 7500), { dur: 0.14, gain: 0.012, when: 0.4 + i * 0.07 });
    },
    curlThrow() {   // Eisstock setzt auf: dumpfes Aufsetzen und anschleifendes Zischen
      if (!ctx || muted) return;
      burst({ freq: 240, q: 1.5, dur: 0.14, gain: 0.2, attack: 0.003 }); burst({ freq: 2600, q: 0.8, dur: 0.5, gain: 0.04, attack: 0.05 });
    },
    carve(speed01, brake = 0) {   // Ski/Brett zischt über den Schnee, beim Bremsen kratzig: durchgehendes Rauschen (einzelne Stöße klangen wie Schritte, #31); ohne neuen Aufruf blendet es nach 0,3 s aus
      if (!ctx) return;
      if (!carveNode) { const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.Q.value = 0.6; g.gain.value = 0; loopNoise().connect(f).connect(g).connect(master); carveNode = { f, g }; }
      const t = ctx.currentTime, { f, g } = carveNode, v = muted || speed01 < 0.04 ? 0 : 0.008 + speed01 * 0.03 + brake * 0.035;
      f.frequency.setTargetAtTime(1800 + speed01 * 900 - brake * 600, t, 0.1);
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, 0.06); g.gain.setTargetAtTime(0, t + 0.3, 0.1);
    },
    curlSlide(speed01) { if (!ctx || muted) return; burst({ freq: rnd(1100, 1500) + speed01 * 900, q: 0.9, dur: 0.24, gain: 0.012 + speed01 * 0.035, attack: 0.07 }); },   // Gleiten auf dem Eis
    curlClack(v = 1) {   // Stock trifft Stock oder Bande: hartes, hölzernes Klacken
      if (!ctx || muted) return;
      tone(rnd(620, 700), { dur: 0.12, gain: 0.03 + v * 0.1, type: 'triangle', glide: 0.7 }); burst({ freq: rnd(1900, 2500), q: 3, dur: 0.05, gain: 0.04 + v * 0.2, attack: 0.001 });
    },
    squeal() {   // Kind quietscht vergnügt: zwei kurze, hohe Gleittöne
      if (!ctx || muted) return;
      const f = rnd(760, 980); tone(f, { dur: 0.16, gain: 0.05, type: 'triangle', glide: 1.6 }); tone(f * 1.35, { dur: 0.22, gain: 0.04, type: 'triangle', glide: 0.8, when: 0.15 });
    },
    snowHit() {   // Schneeball klatscht einem ins Gesicht
      if (!ctx || muted) return;
      burst({ freq: 300, q: 0.7, dur: 0.22, gain: 0.3, attack: 0.002 }); burst({ freq: 4200, q: 0.5, dur: 0.35, gain: 0.07, type: 'highpass', when: 0.02 });
    },
    // Backstube
    woodStep(v = 0.5) { if (!ctx || muted) return; burst({ freq: rnd(170, 240), q: 1.4, dur: 0.07, gain: 0.07 + v * 0.06, attack: 0.003 }); burst({ freq: rnd(900, 1300), q: 2, dur: 0.03, gain: 0.02, when: 0.005 }); },   // Schritt auf Holzdielen
    roll() { if (!ctx || muted) return; burst({ freq: rnd(200, 280), q: 0.6, dur: 0.32, gain: 0.07, attack: 0.06 }); },   // Nudelholz rollt über den Teig
    cut() { if (!ctx || muted) return; burst({ freq: 2200, q: 5, dur: 0.04, gain: 0.1 }); tone(rnd(480, 560), { dur: 0.09, gain: 0.03, type: 'triangle', when: 0.02 }); },   // Ausstecher: kurzes, metallisches Klacken
    ding() { if (!ctx || muted) return; tone(1568, { dur: 1.8, gain: 0.07 }); tone(1568 * 2.76, { dur: 0.9, gain: 0.014 }); tone(1568, { dur: 1.4, gain: 0.04, when: 0.3 }); },   // Küchenwecker: goldbraun!
    burn() { if (!ctx || muted) return; for (let i = 0; i < 3; i++) tone(880, { dur: 0.12, gain: 0.035, type: 'square', when: i * 0.22 }); burst({ freq: 5200, q: 0.4, dur: 0.7, gain: 0.03, type: 'highpass' }); },   // es riecht angebrannt: Warnpiepen und Zischen
    rustle() { if (!ctx || muted) return; for (let i = 0; i < 4; i++) burst({ freq: rnd(2500, 5200), q: 0.8, dur: rnd(0.05, 0.12), gain: 0.05, when: i * 0.07 }); },   // Papiertüte raschelt
    splat() { if (!ctx || muted) return; burst({ freq: 420, q: 0.7, dur: 0.14, gain: 0.22 }); burst({ freq: 3000, q: 0.5, dur: 0.06, gain: 0.06, type: 'highpass', when: 0.01 }); },
    hoot(v = 0.6) { if (!ctx || muted) return; tone(392, { dur: 0.45, gain: 0.05 * v, glide: 0.82 }); tone(392, { dur: 0.5, gain: 0.05 * v, glide: 0.8, when: 0.55 }); },
    marmot() { if (!ctx || muted) return; tone(2350, { dur: 0.16, gain: 0.05, glide: 1.3 }); tone(2500, { dur: 0.26, gain: 0.05, glide: 1.45, when: 0.2 }); },   // Murmeltier pfeift gellend: kurz, dann ein langer Pfiff nach oben
    wisp() { if (!ctx || muted) return; for (const [f, w] of [[1568, 0], [2093, 0.09], [2637, 0.18]]) tone(f, { dur: 0.5, gain: 0.035, when: w, type: 'sine' }); },   // Lichtwesen: drei zarte, steigende Glöckchen
    troll() { if (!ctx || muted) return; tone(147, { dur: 0.6, gain: 0.06, glide: 1.3, type: 'triangle' }); tone(220, { dur: 0.5, gain: 0.03, glide: 1.2, when: 0.08, type: 'sine' }); },   // Brummel brummt: tiefer, weicher Brummton
    glimmer(i = 0) { if (!ctx || muted) return; const f = [1319, 1568, 1760, 2093, 2349][i % 5]; tone(f, { dur: 1.1, gain: 0.018, type: 'sine' }); tone(f * 1.5, { dur: 0.8, gain: 0.006, when: 0.05, type: 'sine' }); },   // Glöckchen im Märchenwald
    brook(v = 0) {   // Bachplätschern: gefiltertes Rauschen, Lautstärke 0..1 nach Nähe zum Wasser
      if (!ctx || muted) return;
      if (!brookG) { const s = loopNoise(), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8; brookG = ctx.createGain(); brookG.gain.value = 0; s.connect(f).connect(brookG).connect(master); }
      brookG.gain.setTargetAtTime(0.03 * v, ctx.currentTime, 0.3);
    },
    eagle(v = 0.6) { if (!ctx || muted) return; for (const [w, f] of [[0, 2300], [0.34, 2100], [0.62, 1900], [0.92, 1750]]) tone(f, { dur: 0.3, gain: 0.03 * v, glide: 0.78, when: w, type: 'triangle' }); },   // Adlerruf: fallende, helle Rufe, klirrend
    chirp() { if (!ctx || muted) return; for (let i = 0; i < 3; i++) tone(2800 + Math.random() * 900, { dur: 0.09, gain: 0.025, when: i * 0.11, glide: 1.25, type: 'triangle' }); },
    grunt(v = 1) {   // zufriedenes Rentier-Grunzen: drei tiefe, gedämpfte Stöße mit Abwärts-Glide, dazu ein leises Schnauben
      if (!ctx || muted) return;
      for (let i = 0; i < 3; i++) {
        const t = ctx.currentTime + Math.max(0, i * 0.42 + rnd(-0.03, 0.03)), f = rnd(92, 130), o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();   // Stöße etwas unregelmäßig
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.32);
        lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 2;   // Tiefpass dämpft das Sägezahn-Summen zu einem Grunzen
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * v, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + 0.38);
      }
      burst({ freq: 180, q: 0.8, dur: 0.9, gain: 0.04 * v, type: 'lowpass', attack: 0.15, when: 0.1 });   // leises tiefes Schnauben
    },
    animal(kind) {   // Tiere an der Krippe: Schaf meckert, Ochse muht tief, Esel ruft I-ah
      if (!ctx || muted) return;
      const voice = (f0, f1, when, dur, cut, gain, vib = 0) => {
        const t = ctx.currentTime + when, o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        if (vib) { const l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = vib; a.gain.value = f0 * 0.06; l.connect(a).connect(o.frequency); l.start(t); l.stop(t + dur); }
        lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 4;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.07); g.gain.setValueAtTime(gain, t + dur * 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(lp).connect(g).connect(via || master); o.start(t); o.stop(t + dur + 0.05);
      };
      // Stimme aus Kehlton (Sägezahn + Atemrauschen) und drei wandernden Formanten (Vokalklang); pitch/form = [[Anteil 0..1, Werte …]]
      const vocal = ({ when = 0, dur, pitch, form, gain, breath = 0.1, rough = 0, rate = 30, attack = 0.08, release = 0.25 }) => {
        const t = ctx.currentTime + when, o = ctx.createOscillator(), ns = ctx.createBufferSource(), ng = ctx.createGain(), src = ctx.createGain(), env = ctx.createGain(), am = ctx.createGain();
        o.type = 'sawtooth'; pitch.forEach(([k, f], i) => o.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](f, t + k * dur));
        ns.buffer = noise(); ns.loop = true; ng.gain.value = breath; o.connect(src); ns.connect(ng).connect(src);
        [[7, 1], [9, 0.6], [11, 0.3]].forEach(([q, level], n) => {
          const bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = q; g.gain.value = level * 2.2;
          form.forEach(([k, ...f], i) => bp.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](f[n], t + k * dur));
          src.connect(bp).connect(g).connect(env);
        });
        const body = ctx.createBiquadFilter(), bg = ctx.createGain(); body.type = 'lowpass'; body.frequency.value = pitch[0][1] * 2.5; bg.gain.value = 0.5; src.connect(body).connect(bg).connect(env);   // Brustton
        env.gain.value = 0; env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(gain, t + attack); env.gain.setValueAtTime(gain, t + Math.max(attack, dur - release)); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        am.gain.value = 1 - rough / 2;
        if (rough) { const l = ctx.createOscillator(), d = ctx.createGain(); l.type = 'triangle'; l.frequency.value = rate; d.gain.value = rough / 2; l.connect(d).connect(am.gain); l.start(t); l.stop(t + dur); }   // Knarren der Stimme
        env.connect(am).connect(via || master); o.start(t); o.stop(t + dur + 0.05); ns.start(t, Math.random()); ns.stop(t + dur + 0.05);
      };
      if (kind === 'sheep') voice(rnd(330, 370), 300, 0, 0.7, 1500, 0.05, 11);
      else if (kind === 'ox') {   // „mmm-uuuh“: erst mit fast geschlossenem Maul, dann offen, am Ende sinkt der Ton
        const f = rnd(105, 125), dur = rnd(1.7, 2.2);
        vocal({ dur, gain: 0.11, breath: 0.12, rough: 0.25, rate: 26, attack: 0.3, release: 0.6,
          pitch: [[0, f * 0.85], [0.2, f], [0.55, f * 1.25], [0.8, f * 1.12], [1, f * 0.78]],
          form: [[0, 220, 600, 2100], [0.22, 250, 700, 2200], [0.45, 420, 900, 2400], [0.8, 380, 820, 2300], [1, 260, 650, 2100]] });
      } else {   // „i-ah, i-ah“: hohes gepresstes Einziehen, dann ein tiefes, raues Röhren
        const k = rnd(0.92, 1.08);
        for (let n = 0; n < 3; n++) {
          const w = n * 1.05, g = [1, 0.9, 0.65][n];
          vocal({ when: w, dur: 0.38, gain: 0.05 * g, breath: 0.7, rough: 0.35, rate: 48, attack: 0.07, release: 0.08,
            pitch: [[0, 430 * k], [1, 720 * k]], form: [[0, 320, 2000, 2900], [1, 420, 2300, 3200]] });
          vocal({ when: w + 0.42, dur: n === 2 ? 0.8 : 0.55, gain: 0.12 * g, breath: 0.35, rough: 0.75, rate: 34, attack: 0.03, release: n === 2 ? 0.45 : 0.15,
            pitch: [[0, 290 * k], [0.25, 260 * k], [1, 150 * k]], form: [[0, 750, 1300, 2600], [0.4, 700, 1150, 2500], [1, 450, 850, 2300]] });
        }
      }
    },
    hushCarol(s) { carolUntil = Math.max(carolUntil, performance.now() + s * 1000); },   // während des Laternenumzugs singt sonst niemand dazwischen
    carol(v = 0.6) {   // "Stille Nacht" (Anfang) als weiche Glockenklänge, solange man beim Chor steht
      if (!ctx || muted || performance.now() < carolUntil) return;
      carolUntil = performance.now() + 28000;   // Länge der Aufnahme (ca. 14 s) plus Pause; bei der Synth-Fassung unten genauer
      if (recs['sounds/carol.mp3'] !== null) { this.recPlay('sounds/carol.mp3', () => this.carolSynth(v), { gain: v / 0.6 }); return; }
      this.carolSynth(v);
    },
    carolSynth(v) {   // Ersatz ohne Aufnahme
      const N = { G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E4: 330, D4: 294, F4: 349 };
      const m = [['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['D5', 2], ['D5', 1], ['B4', 3], ['C5', 2], ['C5', 1], ['G4', 3]];
      let tt = 0; const beat = 0.62; fg(24 * beat + 1);
      for (const [n, d] of m) { tone(N[n], { when: tt * beat, dur: d * beat + 0.8, gain: 0.04 * v, type: 'sine' }); tone(N[n] * 2, { when: tt * beat, dur: d * beat * 0.6, gain: 0.012 * v, type: 'sine' }); tt += d; }
      carolUntil = performance.now() + (tt * beat + 14) * 1000;
    },
    chop() {   // Axthieb: dumpfes "Tock" (tiefer Ton mit Abwärts-Glide) + kurzes Holzknacken
      if (!ctx || muted) return;
      tone(rnd(150, 175), { dur: 0.16, gain: 0.16, type: 'triangle', glide: 0.55 }); burst({ freq: 520, q: 1.2, dur: 0.12, gain: 0.32, attack: 0.002 });
      burst({ freq: rnd(2200, 3000), q: 2, dur: 0.04, gain: 0.07, attack: 0.002, when: 0.004 });
    },
    saw(dir = 0) {   // ein Sägezug: raspelndes, gefiltertes Rauschen, hin und zurück etwas anders gestimmt
      if (!ctx || muted) return;
      const f = dir ? rnd(2300, 2700) : rnd(1700, 2000);
      for (let i = 0; i < 5; i++) burst({ freq: f * (1 + i * 0.04), q: 4, dur: 0.07, gain: 0.05, attack: 0.01, when: i * 0.075 });   // einzelne Zähne
      burst({ freq: 5200, q: 0.8, dur: 0.38, gain: 0.018, type: 'highpass', attack: 0.06 });
    },
    creak() {   // der Baum ächzt und knackt, bevor er kippt
      if (!ctx || muted) return;
      tone(95, { dur: 1.4, gain: 0.035, type: 'sawtooth', glide: 0.6 }); tone(143, { dur: 1.1, gain: 0.015, type: 'sawtooth', glide: 0.5, when: 0.25 });
      for (let i = 0; i < 7; i++) burst({ freq: rnd(1200, 2600), q: 1.5, dur: rnd(0.02, 0.05), gain: rnd(0.08, 0.2), attack: 0.002, when: 0.1 + i * rnd(0.1, 0.22) });
    },
    thud() {   // Aufprall im Schnee: tiefes Wummern und ein weiches Stäuben
      if (!ctx || muted) return;
      tone(62, { dur: 0.5, gain: 0.2, glide: 0.7 }); burst({ freq: 260, q: 0.7, dur: 0.55, gain: 0.45, type: 'lowpass', attack: 0.01 });
      burst({ freq: 1400, q: 0.5, dur: 0.6, gain: 0.07, attack: 0.08, when: 0.05 });
    },
    pop() { tone(880, { dur: 0.25, gain: 0.04 }); },
    flare() {   // Holz nachgelegt: dumpfes Auffauchen und ein Schwung Knacken
      if (!ctx || muted) return;
      burst({ freq: 520, q: 0.5, dur: 1.5, gain: 0.16, attack: 0.3, type: 'lowpass' });
      for (let i = 0; i < 12; i++) burst({ freq: 1600 + Math.random() * 2600, q: 3, dur: 0.02 + Math.random() * 0.03, gain: 0.05 + Math.random() * 0.07, when: 0.05 + Math.random() * 1.3 });
    },
    rock(v = 1) {   // Grantelbarts E-Gitarre: ein schräger Dreier-Riff aus Quinten, rau und kurz
      if (!ctx || muted || v < 0.03) return;
      for (const [f, w, d] of [[82.4, 0, 0.22], [82.4, 0.28, 0.16], [98, 0.56, 0.22], [110, 0.9, 0.2], [103.8, 1.18, 0.55]]) for (const [m, g] of [[1, 0.05], [1.498, 0.035], [2.01, 0.025]]) tone(f * m, { dur: d, gain: g * v, type: m > 2 ? 'square' : 'sawtooth', when: w });
      burst({ freq: 1800, q: 0.8, dur: 0.12, gain: 0.04 * v });
    },
    giggle(v = 1) { if (!ctx || muted || v < 0.03) return; for (let i = 0; i < 5; i++) tone(620 + (i % 2) * 190 + i * 28, { dur: 0.1, gain: 0.04 * v, type: 'triangle', glide: 1.25, when: i * 0.12 }); },   // Trollkichern
    raceBeep(go = false) {   // Startampel: kurzer tiefer Piepton je rotem Licht, bei Grün ein langer heller
      if (!ctx || muted) return;
      if (go) { tone(880, { dur: 0.75, gain: 0.07, type: 'square' }); tone(1320, { dur: 0.6, gain: 0.03, type: 'triangle', when: 0.02 }); } else tone(440, { dur: 0.22, gain: 0.07, type: 'square' });
    },
    gate(ok = true) {   // Tor durchfahren: helles Ding; ausgelassen: dumpfes Brummen nach unten
      if (!ctx || muted) return;
      if (ok) { tone(1318, { dur: 0.22, gain: 0.04, type: 'triangle' }); tone(1760, { dur: 0.3, gain: 0.035, type: 'triangle', when: 0.08 }); } else tone(190, { dur: 0.4, gain: 0.07, type: 'sawtooth', glide: 0.6 });
    },
    cheer(v = 1) {   // Zuschauer an der Schanze: Klatschen und ein paar Juhu-Rufe
      if (!ctx || muted) return;
      for (let i = 0; i < 46; i++) burst({ freq: rnd(900, 2100), q: 1.6, dur: 0.03, gain: rnd(0.02, 0.07) * v, when: i * 0.055 * rnd(0.7, 1.3) });
      for (const [f, w] of [[392, 0.05], [494, 0.2], [440, 0.42], [587, 0.75]]) { tone(f, { dur: 0.55, gain: 0.03 * v, type: 'triangle', glide: 1.35, when: w }); tone(f * 2.02, { dur: 0.4, gain: 0.008 * v, type: 'sine', glide: 1.3, when: w + 0.03 }); }
    },
    // Anfeuern an der Schanze (schanzenweg.js): Kuhglocken und Holzratschen laufen über einen eigenen Bus am master (Stumm und Lautstärke gelten mit).
    // laut = 0 … 1, nah = 0 … 1 (weit weg dumpf); laut 0 blendet sofort aus, auch schon angesetzte Schläge
    anfeuern(laut, nah = 1) {
      if (!ctx || !master) return; if (!fanBus) { if (laut <= 0) return; const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 800 + 9000 * nah; g.gain.value = 0; g.connect(f).connect(master); fanBus = { f, g }; }
      const t = ctx.currentTime; fanBus.g.gain.setTargetAtTime(laut, t, laut > 0 ? 0.12 : 0.05); fanBus.f.frequency.setTargetAtTime(800 + 9000 * nah, t, 0.2);
    },
    kuhglocke(f0 = 560, v = 1, ort = null) {   // ort { key, x, z } = wo geläutet wird; blecherner Schlag: zwei verstimmte Grundtöne mit unharmonischen Obertönen, kurz und trocken
      if (!ctx || muted || !fanBus) return; const f = f0 * rnd(0.985, 1.015); via = fanAus(ort);
      try { for (const [r, a, d] of [[1, 0.085, 0.42], [1.48, 0.06, 0.34], [2.67, 0.022, 0.18], [3.9, 0.012, 0.1]]) tone(f * r, { dur: d, gain: a * v, type: r < 2 ? 'triangle' : 'sine' }); burst({ freq: f * 4.2, q: 2, dur: 0.025, gain: 0.12 * v }); } finally { via = null; }
    },
    ratsche(dur = 1, v = 1, ort = null) {   // Holzratsche: dichte Folge harter Klicks, läuft an und wieder aus
      if (!ctx || muted || !fanBus) return; via = fanAus(ort);
      try { for (let t = 0; t < dur;) { const u = t / dur, k = Math.min(1, u * 6, (1 - u) * 5 + 0.3); burst({ freq: rnd(1500, 2300), q: 2.4, dur: 0.018, attack: 0.001, gain: 0.55 * v * k, when: t }); t += 1 / (17 + 13 * k) * rnd(0.92, 1.08); } } finally { via = null; }
    },
    fanfare(win = true) {   // Ziel: kleine Fanfare (Sieg) oder zwei freundliche Töne
      if (!ctx || muted) return;
      (win ? [523.25, 659.25, 783.99, 1046.5] : [440, 523.25]).forEach((f, i) => tone(f, { dur: 0.5, gain: 0.05, type: 'triangle', when: i * 0.14 }));
    },
    silverBell(v = 1) {   // silbernes Glöckchen: heller Klöppel-Anschlag, unharmonische Teiltöne einer kleinen Handglocke (leicht schwebend), langes Ausklingen, drei Schläge
      if (!ctx || muted) return; const f0 = rnd(1290, 1330);
      for (const [w, k] of [[0, 1], [0.21, 0.72], [0.44, 0.5]]) {
        for (const [r, a, d] of [[1, 1, 2.8], [2.32, 0.45, 1.7], [3.98, 0.3, 1.1], [5.93, 0.16, 0.65], [8.2, 0.07, 0.35]]) {
          tone(f0 * r, { when: w, dur: d * (0.7 + k * 0.4), gain: 0.05 * v * k * a }); tone(f0 * r * 1.0035, { when: w, dur: d, gain: 0.025 * v * k * a });
        }
        burst({ freq: 7200, q: 1.4, dur: 0.025, gain: 0.05 * v * k, when: w, type: 'highpass' });
      }
    },
    churchBell(n = 1) {   // Kirchenglocke im Dorf (Puppenspiel): wie die ferne Glocke im Hintergrund, nur nah und kräftig – tiefer Schlag mit Unterton und Obertönen
      if (!ctx || muted) return;
      for (let i = 0; i < n; i++) { const w = i * 1.7; tone(392, { when: w, dur: 5.5, gain: 0.08 }); tone(196, { when: w, dur: 6.5, gain: 0.035 }); tone(392 * 2.76, { when: w, dur: 2.4, gain: 0.022 }); tone(392 * 5.4, { when: w, dur: 0.8, gain: 0.008 }); }
    },
    magic() {   // Zauber-Übergang: aufsteigendes, glitzerndes Arpeggio (Pentatonik) mit leisem Rauschen
      if (!ctx || muted) return;
      [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 1975.53, 2349.32, 2637.02].forEach((f, i) => { tone(f, { when: i * 0.09, dur: 1.4, gain: 0.022, type: 'triangle' }); tone(f * 2.01, { when: i * 0.09 + 0.02, dur: 0.6, gain: 0.006 }); });
      burst({ freq: 3000, q: 0.4, dur: 1.6, gain: 0.03, attack: 0.6, type: 'highpass' });
    },
    hammer(v = 1) { if (!ctx || muted || v < 0.03) return; tone(rnd(640, 820), { dur: 0.07, gain: 0.05 * v, type: 'triangle' }); burst({ freq: 2400, q: 3, dur: 0.03, gain: 0.08 * v }); },   // Wichtelhammer: helles Tock auf Holz
    takeoff() {   // Schlitten hebt ab: Schellen werden dichter und heller, ein Wusch
      if (!ctx || muted) return;
      for (let i = 0; i < 26; i++) tone(schelle(Math.min(4, Math.floor(i / 6) + i % 2)), { when: i * 0.11, dur: 0.35, gain: 0.03 + i * 0.0012, type: 'triangle' });
      burst({ freq: 900, q: 0.5, dur: 1.2, gain: 0.07, attack: 0.5, type: 'highpass', when: 1.2 });
    },
    // ---- PolarXpress ----
    whistle(v = 1) {   // Dampfpfeife (Einfahrt, Abfahrt, Pfeife ziehen): siehe steamWhistle oben
      if (!ctx || muted || v < 0.02) return;
      steamWhistle(ctx, via || master, { v: 0.4 * v });
    },
    chuff(v = 1) { if (!ctx || muted || v < 0.02) return; burst({ freq: rnd(300, 420), q: 0.7, dur: 0.2, gain: 0.22 * v, type: 'lowpass', attack: 0.01 }); burst({ freq: 2600, q: 0.5, dur: 0.16, gain: 0.04 * v, type: 'highpass', attack: 0.02, when: 0.02 }); },   // Auspuffschlag der Dampflok
    clack(v = 1) { if (!ctx || muted || v < 0.02) return; for (const w of [0, 0.11, 0.62, 0.73]) burst({ freq: rnd(1700, 2300), q: 2.5, dur: 0.035, gain: 0.09 * v, attack: 0.002, when: w }); },   // Ta-tamm an den Schienenstößen
    brake(v = 1) { if (!ctx || muted) return; tone(2300, { dur: 1.3, gain: 0.012 * v, type: 'triangle', glide: 0.88 }); burst({ freq: 4200, q: 0.5, dur: 1.6, gain: 0.05 * v, type: 'highpass', attack: 0.2 }); },   // Bremsen quietschen leise, Dampf zischt
    hiss(v = 1) { if (!ctx || muted) return; burst({ freq: 3400, q: 0.4, dur: 1.4, gain: 0.07 * v, type: 'highpass', attack: 0.05 }); },
    trill() { if (!ctx || muted) return; for (let i = 0; i < 9; i++) tone(i % 2 ? 2950 : 3150, { dur: 0.06, gain: 0.03, type: 'sine', when: i * 0.055 }); },   // Trillerpfeife des Schaffners
    howl(v = 1, { pan = 0, n = 3 } = {}) {   // Wolfsgeheul: einige Wölfe durcheinander, aus ihrer Richtung (siehe wolfHowl oben); kleines v = weiter weg (mehr Hall, dumpfer)
      if (!ctx || muted || v < 0.03) return;
      wolfHowl(ctx, master, { v: 0.66 * v, pan, n, far: (1 - Math.min(1, v)) / 0.75 });
    },
    log() { if (!ctx || muted) return; burst({ freq: 220, q: 2, dur: 0.14, gain: 0.22 }); burst({ freq: 380, q: 2.5, dur: 0.1, gain: 0.14, when: 0.16 }); for (let i = 0; i < 14; i++) burst({ freq: rnd(1400, 4200), q: 2.5, dur: 0.018, gain: rnd(0.03, 0.12), attack: 0.001, when: 0.3 + Math.random() * 1.4 }); },   // Scheit aufs Feuer, dann Prasseln
    kettle() { if (!ctx || muted) return; burst({ freq: 2600, q: 0.7, dur: 2.8, gain: 0.035, attack: 1.8, type: 'highpass' }); tone(1500, { dur: 1.2, gain: 0.012, when: 2.0, glide: 1.35 }); },   // Wasser rauscht, der Kessel pfeift leise
    meow(v = 1) {   // Miau: Tonhöhe steigt kurz und fällt lang, der Mund geht dabei auf und zu (wanderndes Bandfilter)
      if (!ctx || muted) return;
      const t = ctx.currentTime, d = 0.55 + Math.random() * 0.3, f = 560 + Math.random() * 120, o = ctx.createOscillator(), m = biquad(ctx, 'bandpass', 900, 2.2), g = ctx.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.85, t); o.frequency.linearRampToValueAtTime(f * 1.25, t + d * 0.3); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + d);
      m.frequency.setValueAtTime(800, t); m.frequency.linearRampToValueAtTime(2300, t + d * 0.35); m.frequency.exponentialRampToValueAtTime(700, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v, t + 0.07); g.gain.setValueAtTime(0.16 * v, t + d * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(m).connect(g).connect(via || master); o.start(t); o.stop(t + d + 0.05);
    },
    purr() { if (!ctx || muted) return; for (let i = 0; i < 44; i++) burst({ freq: 110 + (i % 2) * 25, q: 1.4, dur: 0.045, gain: 0.16 * Math.sin(Math.PI * ((i % 22) + 0.5) / 22), type: 'lowpass', when: i * 0.055 }); },   // zwei Atemzüge Schnurren
    musicbox(notes, url) { return ctx && url ? this.recPlay(url, () => this.musicboxSynth(notes), { hold: total(notes) + 1 }) : this.musicboxSynth(notes); },   // mit url: Aufnahme aus SoundCraft, sonst Synth
    musicboxSynth(notes) {   // Schallplatte: Spieldose mit zwei Stimmen und leisem Knistern; notes = [[Frequenz, Dauer s, Frequenz zweite Stimme]]; Rückgabe { stop }
      if (!ctx) return null;
      const bus = ctx.createGain(); bus.gain.value = muted ? 0 : 1; bus.connect(master);
      fg(total(notes) + 1.5); let t = ctx.currentTime + 0.35;
      const ping = (f, at, gain, dur) => { for (const [mul, k] of [[2, 1], [4.01, 0.22]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * mul; g.gain.value = 0; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain * k, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(g).connect(bus); o.start(at); o.stop(at + dur + 0.05); } };
      for (const [f, d, low] of notes) { if (f > 0) ping(f, t, 0.05, Math.min(2.2, d + 0.9)); if (low > 0) ping(low / 2, t, 0.025, Math.min(2.2, d + 0.7)); t += d; }
      const ns = ctx.createBufferSource(); ns.buffer = noise(); ns.loop = true; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4200; const ng = ctx.createGain(); ng.gain.value = 0.006; ns.connect(hp).connect(ng).connect(bus); ns.start(); ns.stop(t + 1.2);
      return { stop: () => { fgStop(); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.06); setTimeout(() => { try { ns.stop(); bus.disconnect(); } catch { /* schon aus */ } }, 500); } };
    },
    // Aufnahme aus SoundCraft (sounds/…): lädt einmal, spielt mit Verstärkung gain (und optional Plattenknistern); schlägt das Laden fehl, läuft fallback() (Synth-Fassung). Rückgabe { stop }
    recPlay(url, fallback, { gain = 1, crackle = false, hold = 30 } = {}) {
      fg(hold);
      const bus = ctx.createGain(); bus.gain.value = muted ? 0 : gain; bus.connect(master);
      let src = null, fb = null, dead = false, pops = 0;
      (recs[url] ||= fetch(url).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).catch(() => (recs[url] = null))).then((buf) => {
        if (dead) return;
        if (!buf) { fb = fallback(); return; }
        src = ctx.createBufferSource(); src.buffer = buf; src.connect(bus); src.start(ctx.currentTime + 0.3); fgStop(); fg(buf.duration + 0.8);
        if (crackle) { const ns = ctx.createBufferSource(); ns.buffer = noise(); ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000; bp.Q.value = 0.6; const ng = ctx.createGain(); ng.gain.value = 0.002 / gain; ns.connect(bp).connect(ng).connect(bus); ns.start(); ns.stop(ctx.currentTime + buf.duration + 0.5); pops = setInterval(() => { if (ctx.state === 'running' && !muted) burst({ freq: rnd(1500, 3500), q: 2, dur: 0.012, gain: rnd(0.01, 0.03), attack: 0.001 }); }, 1100 + Math.random() * 600); }   // statt gleichmäßigem Rauschen: seltene einzelne Plattenknacker
      });
      return { stop: () => { dead = true; clearInterval(pops); fgStop(); fb?.stop(); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.06); setTimeout(() => { try { src?.stop(); bus.disconnect(); } catch { /* schon aus */ } }, 500); } };
    },
    gramophone(notes, url) { return ctx && url ? this.recPlay(url, () => this.gramophoneSynth(notes), { gain: 1.6, crackle: true, hold: total(notes) + 1 }) : this.gramophoneSynth(notes); },   // Grammophon: Aufnahme mit Plattenknistern, sonst Synth-Fassung
    gramophoneSynth(notes) {   // Ersatz ohne Aufnahme: warme Töne durch Trichter-Filter, leichtes Echo, Knistern mit Plopps; notes wie bei musicbox; Rückgabe { stop }
      if (!ctx) return null;
      const bus = ctx.createGain(); bus.gain.value = muted ? 0 : 1; bus.connect(master);
      fg(total(notes) + 1.5);
      const horn = ctx.createBiquadFilter(); horn.type = 'lowpass'; horn.frequency.value = 2600; horn.Q.value = 1.4;
      const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 900; body.gain.value = 5;
      const dly = ctx.createDelay(0.5); dly.delayTime.value = 0.19; const fb = ctx.createGain(); fb.gain.value = 0.28; const wet = ctx.createGain(); wet.gain.value = 0.35;
      horn.connect(body); body.connect(bus); body.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(bus);
      let t = ctx.currentTime + 0.4;
      const voice = (f, at, d, gain) => {
        const end = at + d + 0.25, lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.value = f * 0.004; lfo.connect(lg); lfo.start(at); lfo.stop(end + 0.05);
        for (const [mul, k, type] of [[1, 1, 'triangle'], [2, 0.32, 'sine'], [3, 0.1, 'sine']]) {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f * mul; lg.connect(o.frequency);
          g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain * k, at + 0.03); g.gain.setTargetAtTime(gain * k * 0.55, at + 0.05, 0.25); g.gain.setTargetAtTime(0.0001, at + d, 0.07);
          o.connect(g).connect(horn); o.start(at); o.stop(end);
        }
      };
      for (const [f, d, low] of notes) { if (f > 0) voice(f, t, d, 0.07); if (low > 0) voice(low, t, d, 0.035); t += d; }
      const ns = ctx.createBufferSource(); ns.buffer = noise(); ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000; bp.Q.value = 0.6; const ng = ctx.createGain(); ng.gain.value = 0.003; ns.connect(bp).connect(ng).connect(bus); ns.start(); ns.stop(t + 1.5);
      const pops = setInterval(() => { if (ctx.state === 'running') burst({ freq: rnd(1500, 4000), q: 2, dur: 0.012, gain: rnd(0.005, 0.015), attack: 0.001 }); }, 1400);
      return { stop: () => { clearInterval(pops); fgStop(); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.06); setTimeout(() => { try { ns.stop(); bus.disconnect(); } catch { /* schon aus */ } }, 500); } };
    },
    trollDance({ notes, beats, bass, total }) {   // Tanz in der Eishalle (TROLL_DANCE in songs.js): Fagott und Eiszapfen-Glockenspiel, Zupfbass, Stampfen und Klatschen; dabei mehr Höhlenhall; Rückgabe { stop }
      if (!ctx) return null;
      const bus = ctx.createGain(); bus.connect(master); fg(total + 2.5);
      const echo = (k, at) => caveSend?.gain.setTargetAtTime(k, at, 0.3); echo(1.1, ctx.currentTime); echo(0.6, ctx.currentTime + total + 1);
      const reed = biquad(ctx, 'lowpass', 1100, 1.2); reed.connect(bus);
      for (const [f, at, d, turn] of notes) {
        via = reed; tone(f, { dur: d * 0.95 + 0.06, gain: 0.1 + 0.02 * turn, type: 'sawtooth', when: at }); via = bus;
        if (turn) tone(f * 4, { dur: 1.1, gain: 0.028 + 0.012 * turn, when: at }); if (turn > 1) tone(f * 2, { dur: d + 0.1, gain: 0.05, type: 'triangle', when: at });
      }
      for (const [f, at] of bass) tone(f, { dur: 0.4, gain: 0.16, type: 'triangle', when: at });
      beats.forEach((at, k) => { const end = k === 48; if (k > 48) return;
        if (!(k % 2)) { tone(end ? 62 : 74, { dur: 0.3, gain: end ? 0.4 : 0.22, glide: 0.5, when: at }); burst({ freq: 170, q: 0.8, dur: 0.12, gain: 0.25, type: 'lowpass', when: at }); }
        else if (k > 16) burst({ freq: 1700, q: 1.4, dur: 0.07, gain: 0.1, attack: 0.002, when: at }); });
      for (const n of [123.47, 246.94, 493.88, 987.77]) tone(n, { dur: 1.8, gain: 0.06, type: 'triangle', when: beats[48] });   // Schlusston
      via = null;
      return { stop: () => { fgStop(); caveSend?.gain.cancelScheduledValues(ctx.currentTime); echo(0.6, ctx.currentTime); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.12); setTimeout(() => bus.disconnect(), 900); } };
    },
    cup() { if (!ctx || muted) return; tone(rnd(1750, 1950), { dur: 0.18, gain: 0.03, type: 'triangle' }); burst({ freq: 900, q: 2, dur: 0.05, gain: 0.08, attack: 0.002 }); },   // Becher auf Holz abgestellt: kurzes Klonk
    punch() { if (!ctx || muted) return; burst({ freq: 3200, q: 3, dur: 0.03, gain: 0.25, attack: 0.001 }); tone(820, { dur: 0.06, gain: 0.03, type: 'square', when: 0.01 }); },   // Fahrkartenzange: Knips!
    hicks() { if (!ctx || muted) return; tone(330, { dur: 0.07, gain: 0.07, type: 'triangle' }); tone(620, { dur: 0.09, gain: 0.06, type: 'triangle', when: 0.07 }); },   // Schluckauf
    pour() { if (!ctx || muted) return; for (let i = 0; i < 10; i++) burst({ freq: rnd(500, 900), q: 3, dur: 0.12, gain: 0.05, attack: 0.02, when: i * 0.1 }); },   // Kakao gluckert in den Becher
    sip() { if (!ctx || muted) return; burst({ freq: 1200, q: 1.2, dur: 0.35, gain: 0.08, attack: 0.08 }); tone(240, { dur: 0.12, gain: 0.02, when: 0.4, glide: 0.8 }); },   // Schlürfen, dann ein zufriedenes „mmh“
    crunch() { if (!ctx || muted) return; for (let i = 0; i < 7; i++) burst({ freq: rnd(1100, 3200), q: 1.4, dur: rnd(0.02, 0.05), gain: rnd(0.05, 0.14), attack: 0.002, when: i * 0.028 + rnd(0, 0.015) }); burst({ freq: 420, q: 1.5, dur: 0.09, gain: 0.1, attack: 0.003 }); },   // Biss in ein Bretle
    // Chor der Fahrgäste: notes = [[Frequenz Melodie (0 = Pause), Dauer s, Frequenz zweite Stimme], ...] (songs.js), zwei Stimmen, „Aah“-Formanten; Rückgabe: { stop, vol }
    choir(notes, { delay = 0, vol = 1 } = {}) {
      if (!ctx) return null;
      if (vol >= 0.3) fg(2);   // nur ducken, wenn man den Chor auch hört (vol folgt dem Abstand)
      const bus = ctx.createGain(); bus.gain.value = muted ? 0 : vol; bus.connect(via || master);
      const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.frequency.value = 760; f2.frequency.value = 1180; f1.Q.value = f2.Q.value = 2.2; f1.connect(bus); f2.connect(bus);
      let t = ctx.currentTime + delay; const nodes = [];
      for (const [f, d, low] of notes) {
        if (f > 0) for (const [fq, gain] of [[f, 0.11], [low, 0.06]]) for (const det of [-7, 6]) {
          if (!fq) continue;
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = fq; o.detune.value = det;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.07); g.gain.setValueAtTime(gain, t + Math.max(0.08, d - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
          o.connect(g); g.connect(f1); g.connect(f2); o.start(t); o.stop(t + d + 0.1); nodes.push(o);
        }
        t += d;
      }
      return { stop: () => { fgStop(); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => { try { bus.disconnect(); } catch { /* schon weg */ } }, 400); }, vol: (v) => { if (v >= 0.3) fg(2); if (!muted) bus.gain.setTargetAtTime(v, ctx.currentTime, 0.2); } };
    },
    join(notes, { delay = 0 } = {}) {   // die eigene Stimme beim Mitsingen: heller, etwas lauter, mit Vibrato
      if (!ctx || muted) return;
      fg(total(notes) + delay + 1); let t = ctx.currentTime + delay;
      const bus = ctx.createGain(); bus.connect(master);
      for (const [f, d] of notes) {
        if (f > 0) { const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; lfo.frequency.value = 5; lg.gain.value = f * 0.012; lfo.connect(lg).connect(o.frequency);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.06); g.gain.setValueAtTime(0.09, t + Math.max(0.07, d - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.04);
          o.connect(g).connect(bus); o.start(t); lfo.start(t); o.stop(t + d + 0.1); lfo.stop(t + d + 0.1); }
        t += d;
      }
      return { stop: () => { bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => bus.disconnect(), 400); } };
    },
    crowd(kind = 'jubel') {   // Publikum an der Sprungschanze: „Zieeeh!“ im Flug, Klatschen mit Kuhglocken, ein „Oh“ beim Sturz
      if (!ctx || muted) return;
      const voices = (f, to, dur, gain) => { for (let i = 0; i < 7; i++) { const k = rnd(0.8, 1.35); tone(f * k, { dur: dur * rnd(0.8, 1.1), gain: gain * rnd(0.6, 1), type: 'triangle', when: rnd(0, 0.18), glide: to }); } };
      if (kind === 'spannung') { voices(240, 1.7, 2.6, 0.028); burst({ freq: 2100, q: 0.9, dur: 2.8, gain: 0.035, attack: 0.9 }); return; }
      if (kind === 'oh') { voices(330, 0.55, 1.1, 0.035); return; }
      voices(420, 1.5, 0.7, 0.03);
      for (let i = 0; i < 70; i++) burst({ freq: rnd(900, 2500), q: 1.4, dur: 0.05, gain: rnd(0.04, 0.09), when: Math.pow(Math.random(), 1.4) * 3.6 });
      for (let i = 0; i < 9; i++) { const f = [610, 740, 880][i % 3], when = 0.2 + i * 0.27 + rnd(0, 0.06); tone(f, { dur: 0.28, gain: 0.03, type: 'square', when }); tone(f * 1.51, { dur: 0.2, gain: 0.018, type: 'square', when }); }
    },
    ornament(kind = 'add') {   // Christbaumschmuck: helles Glas-Klingeln beim Anhängen, Lichterkette mit kleinem Funkeln, Abnehmen abwärts, Gurke mit Augenzwinkern
      if (!ctx || muted) return;
      if (kind === 'remove') { tone(1320, { dur: 0.3, gain: 0.03, glide: 0.6 }); tone(990, { dur: 0.3, gain: 0.02, when: 0.08, glide: 0.6 }); return; }
      if (kind === 'pickle') { tone(330, { dur: 0.18, gain: 0.05, type: 'triangle', glide: 1.6 }); tone(2640, { dur: 0.6, gain: 0.03, when: 0.16 }); tone(3520, { dur: 0.5, gain: 0.02, when: 0.22 }); return; }
      const f = rnd(1800, 2300), n = kind === 'lights' ? 5 : 2;
      for (let i = 0; i < n; i++) tone(f * [1, 1.5, 1.26, 2, 1.68][i], { dur: 0.7 - i * 0.08, gain: 0.03 - i * 0.004, when: i * 0.07 });
    },
  };
}
