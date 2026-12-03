// Klangkulisse komplett per WebAudio erzeugt (keine Dateien nötig):
// Wind (böig), knirschende Schritte im Schnee, knisterndes Feuer (nach Entfernung), ferne Glocken,
// Schlittenglöckchen, Tür-Knarren. Startet erst nach der ersten Berührung/Taste (Browser-Vorgabe).
const rnd = (a, b) => a + Math.random() * (b - a);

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
  const roar = gain(0.085), hiss = gain(0.011);
  play(loop(6.1, () => (brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02) * 3.5)).connect(filter('highpass', 70)).connect(filter('lowpass', 420)).connect(roar).connect(out);
  play(loop(4.7, () => Math.random() * 2 - 1)).connect(filter('bandpass', 2600, 0.6)).connect(hiss).connect(out);
  // Flackern: sehr langsame Zufallskurve, die Fauchen und Zischen an- und abschwellen lässt
  const flicker = play(buffer(11.3, (d) => {
    const pts = [0]; let i = 0, a = 0;
    while (i < d.length) { const len = Math.floor(sr * (0.09 + Math.random() * 0.28)), last = i + len >= d.length, b = last ? pts[0] : Math.random() * 2 - 1; for (let k = 0; k < len && i < d.length; k++, i++) d[i] = a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * k / (last ? d.length - i + k : len))); a = b; }
  }));
  const fr = gain(0.035), fh = gain(0.006); flicker.connect(fr).connect(roar.gain); flicker.connect(fh).connect(hiss.gain);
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

export function createAudio() {
  let ctx = null, master = null, windGain = null, windFilt = null, fireGain = null, fire = null, started = false;
  let vol = 1; try { const v = parseFloat(localStorage.getItem('volume')); if (v >= 0 && v <= 1) vol = v; } catch { /* egal */ }
  let muted = false; try { muted = localStorage.getItem('sound') === 'off'; } catch { /* egal */ }
  let noiseBuf = null, lastJingle = 0, carolUntil = 0, lastUpdate = 0, engineNode = null;
  const listeners = new Set();

  function noise(seconds = 2) {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;   // rosa Rauschen
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    return (noiseBuf = buf);
  }
  function loopNoise() { const s = ctx.createBufferSource(); s.buffer = noise(); s.loop = true; s.start(); return s; }

  function start() {
    if (started) { ctx?.resume?.(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    started = true;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9 * vol; master.connect(ctx.destination);
    // Wind
    const ws = loopNoise(); windFilt = ctx.createBiquadFilter(); windFilt.type = 'lowpass'; windFilt.frequency.value = 400; windFilt.Q.value = 0.7;
    windGain = ctx.createGain(); windGain.gain.value = 0.08; ws.connect(windFilt).connect(windGain).connect(master);
    // Feuer: alles läuft über einen Regler (Entfernung)
    fireGain = ctx.createGain(); fireGain.gain.value = 0; fireGain.connect(master); fire = createFire(ctx, fireGain);
    crackleLoop(); bellLoop(); ctx.resume?.();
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
  function burst({ freq = 1500, q = 1, dur = 0.08, gain = 0.2, type = 'bandpass', attack = 0.004, when = 0 }) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noise(); const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(), t = ctx.currentTime + when; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  function tone(freq, { dur = 2.5, gain = 0.05, type = 'sine', when = 0, glide = 0 } = {}) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + when; o.type = type; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function bellLoop() {   // ferne Kirchenglocke, selten und leise
    const ring = () => {
      if (ctx && !muted) { const base = [392, 523.25, 440][Math.floor(Math.random() * 3)]; [0, 1.1, 2.2].forEach((w, i) => { tone(base * (i === 1 ? 0.75 : 1), { when: w, dur: 5, gain: 0.018 }); tone(base * (i === 1 ? 0.75 : 1) * 2.76, { when: w, dur: 2.2, gain: 0.006 }); }); }
      setTimeout(ring, rnd(45000, 90000));
    };
    setTimeout(ring, rnd(15000, 30000));
  }

  // Im Hintergrund (Tab/Handy gesperrt) den Ton anhalten, danach weiterlaufen lassen
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend?.(); else ctx.resume?.(); });
  return {
    start,
    isRunning: () => !!ctx && ctx.state === 'running',
    isMuted: () => muted,
    onStart: (fn) => { listeners.add(fn); },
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
    update({ gust = 0.5, fireDist = 99, sleighDist = null, indoor = false }) {
      if (!ctx) return;
      const nowMs = performance.now(); if (nowMs - lastUpdate < 90) return; lastUpdate = nowMs;   // Reglerwerte ~11x pro Sekunde reichen (Zeitkonstanten 0,2-0,4 s); jeden Frame würde die Automations-Zeitleiste fluten
      const t = ctx.currentTime;
      windGain.gain.setTargetAtTime(indoor ? 0.008 : 0.045 + gust * 0.12, t, 0.4); windFilt.frequency.setTargetAtTime(indoor ? 160 : 220 + gust * 650, t, 0.4);
      fireVol = Math.max(0, 1 - fireDist / 22) ** 1.6; fireGain.gain.setTargetAtTime(fireVol, t, 0.2);
      if (sleighDist !== null && performance.now() - lastJingle > 130) {
        lastJingle = performance.now(); const v = Math.max(0, 1 - sleighDist / 160) ** 1.4;
        if (v > 0.02 && Math.random() < 0.8) tone(rnd(2400, 5200), { dur: 0.35, gain: 0.05 * v, type: 'triangle' });
      }
    },
    step(speed01) {   // Schritt im Schnee: Knirschen
      if (!ctx || muted) return;
      const v = 0.07 + speed01 * 0.12;
      burst({ freq: rnd(1700, 2600), q: 0.8, dur: 0.1, gain: v, attack: 0.006 }); burst({ freq: rnd(5000, 7500), q: 0.6, dur: 0.05, gain: v * 0.5, type: 'highpass', when: 0.01 });
    },
    door() {   // Holztür knarrt auf, dazu ein kurzes Klopfen
      if (!ctx || muted) return;
      tone(150, { dur: 0.7, gain: 0.035, type: 'sawtooth', glide: 0.6 }); burst({ freq: 700, q: 3, dur: 0.6, gain: 0.04, attack: 0.1 });
      burst({ freq: 260, q: 2, dur: 0.12, gain: 0.25, when: 0 });
    },
    whoosh() { if (!ctx || muted) return; burst({ freq: 900, q: 0.6, dur: 0.22, gain: 0.06, attack: 0.08, type: 'highpass' }); },
    bells(v = 1) {   // Schlittenschellen: ein paar helle, leicht verstimmte Glöckchen
      if (!ctx || muted || v < 0.02) return;
      for (let i = 0; i < 2; i++) if (Math.random() < 0.8) tone(rnd(2600, 5400), { dur: 0.3, gain: 0.035 * v, type: 'triangle', when: i * 0.05 + Math.random() * 0.03 });
    },
    engine(v, thr = 0) {   // Schneemobil-Motor: tiefes Sägezahn-Brummen, Drehzahl folgt Tempo und Gas; null = Motor aus
      if (!ctx) return;
      const t = ctx.currentTime;
      if (v === null) { if (engineNode) { engineNode.g.gain.setTargetAtTime(0, t, 0.15); const n = engineNode; engineNode = null; setTimeout(() => { try { n.o.stop(); n.o2.stop(); } catch { /* schon aus */ } }, 800); } return; }
      if (!engineNode) {
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2; g.gain.value = 0;
        o.connect(f); o2.connect(f); f.connect(g).connect(master); o.start(); o2.start(); engineNode = { o, o2, f, g, last: 0 };
      }
      const now = performance.now(); if (now - engineNode.last < 60) return; engineNode.last = now;
      const rpm = 38 + v * 95 + Math.max(0, thr) * 14;
      engineNode.o.frequency.setTargetAtTime(rpm, t, 0.12); engineNode.o2.frequency.setTargetAtTime(rpm * 0.5, t, 0.12);
      engineNode.f.frequency.setTargetAtTime(300 + v * 900, t, 0.15); engineNode.g.gain.setTargetAtTime(muted ? 0 : 0.045 + v * 0.05, t, 0.1);
    },
    skate(speed01) {   // Kufe kratzt übers Eis: helles, langgezogenes Schaben beim Abstoßen
      if (!ctx || muted) return;
      const v = 0.025 + speed01 * 0.045;
      burst({ freq: rnd(3200, 4400), q: 1.4, dur: 0.38, gain: v, attack: 0.06 }); burst({ freq: rnd(7000, 9000), q: 0.7, dur: 0.3, gain: v * 0.45, type: 'highpass', attack: 0.05 });
    },
    curlThrow() {   // Eisstock setzt auf: dumpfes Aufsetzen und anschleifendes Zischen
      if (!ctx || muted) return;
      burst({ freq: 240, q: 1.5, dur: 0.14, gain: 0.2, attack: 0.003 }); burst({ freq: 2600, q: 0.8, dur: 0.5, gain: 0.04, attack: 0.05 });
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
    chirp() { if (!ctx || muted) return; for (let i = 0; i < 3; i++) tone(2800 + Math.random() * 900, { dur: 0.09, gain: 0.025, when: i * 0.11, glide: 1.25, type: 'triangle' }); },
    grunt(v = 1) {   // zufriedenes Rentier-Grunzen: drei tiefe, gedämpfte Stöße mit Abwärts-Glide, dazu ein leises Schnauben
      if (!ctx || muted) return;
      for (let i = 0; i < 3; i++) {
        const t = ctx.currentTime + i * 0.42 + rnd(-0.03, 0.03), f = rnd(92, 130), o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();   // Stöße etwas unregelmäßig
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.32);
        lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 2;   // Tiefpass dämpft das Sägezahn-Summen zu einem Grunzen
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * v, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + 0.38);
      }
      burst({ freq: 180, q: 0.8, dur: 0.9, gain: 0.04 * v, type: 'lowpass', attack: 0.15, when: 0.1 });   // leises tiefes Schnauben
    },
    carol(v = 0.6) {   // "Stille Nacht" (Anfang) als weiche Glockenklänge, solange man beim Chor steht
      if (!ctx || muted || performance.now() < carolUntil) return;
      const N = { G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E4: 330, D4: 294, F4: 349 };
      const m = [['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['D5', 2], ['D5', 1], ['B4', 3], ['C5', 2], ['C5', 1], ['G4', 3]];
      let tt = 0; const beat = 0.62;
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
    silverBell(v = 1) {   // silbernes Glöckchen: heller Klöppel-Anschlag, unharmonische Teiltöne einer kleinen Handglocke (leicht schwebend), langes Ausklingen, drei Schläge
      if (!ctx || muted) return; const f0 = rnd(1290, 1330);
      for (const [w, k] of [[0, 1], [0.21, 0.72], [0.44, 0.5]]) {
        for (const [r, a, d] of [[1, 1, 2.8], [2.32, 0.45, 1.7], [3.98, 0.3, 1.1], [5.93, 0.16, 0.65], [8.2, 0.07, 0.35]]) {
          tone(f0 * r, { when: w, dur: d * (0.7 + k * 0.4), gain: 0.05 * v * k * a }); tone(f0 * r * 1.0035, { when: w, dur: d, gain: 0.025 * v * k * a });
        }
        burst({ freq: 7200, q: 1.4, dur: 0.025, gain: 0.05 * v * k, when: w, type: 'highpass' });
      }
    },
    magic() {   // Zauber-Übergang: aufsteigendes, glitzerndes Arpeggio (Pentatonik) mit leisem Rauschen
      if (!ctx || muted) return;
      [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 1975.53, 2349.32, 2637.02].forEach((f, i) => { tone(f, { when: i * 0.09, dur: 1.4, gain: 0.022, type: 'triangle' }); tone(f * 2.01, { when: i * 0.09 + 0.02, dur: 0.6, gain: 0.006 }); });
      burst({ freq: 3000, q: 0.4, dur: 1.6, gain: 0.03, attack: 0.6, type: 'highpass' });
    },
    hammer(v = 1) { if (!ctx || muted || v < 0.03) return; tone(rnd(640, 820), { dur: 0.07, gain: 0.05 * v, type: 'triangle' }); burst({ freq: 2400, q: 3, dur: 0.03, gain: 0.08 * v }); },   // Wichtelhammer: helles Tock auf Holz
    takeoff() {   // Schlitten hebt ab: Schellen werden dichter und heller, ein Wusch
      if (!ctx || muted) return;
      for (let i = 0; i < 26; i++) tone(rnd(2600, 5400) * (1 + i / 60), { when: i * 0.11, dur: 0.35, gain: 0.03 + i * 0.0012, type: 'triangle' });
      burst({ freq: 900, q: 0.5, dur: 1.2, gain: 0.07, attack: 0.5, type: 'highpass', when: 1.2 });
    },
    // ---- PolarXpress ----
    whistle(v = 1) {   // Dampfpfeife: drei leicht verstimmte Pfeifentöne (Akkord), weich angeblasen, mit Dampfrauschen
      if (!ctx || muted || v < 0.02) return;
      const t = ctx.currentTime, dur = 1.6, out = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.075 * v, t + 0.12); out.gain.setValueAtTime(0.075 * v, t + dur - 0.35); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      lp.connect(out).connect(master);
      for (const f of [370, 466, 554]) for (const d of [-4, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.linearRampToValueAtTime(f, t + 0.18); o.detune.value = d; const g = ctx.createGain(); g.gain.value = 0.16; o.connect(g).connect(lp); o.start(t); o.stop(t + dur + 0.05); }
      burst({ freq: 3800, q: 0.6, dur: dur + 0.2, gain: 0.05 * v, type: 'highpass', attack: 0.08 });
    },
    chuff(v = 1) { if (!ctx || muted || v < 0.02) return; burst({ freq: rnd(300, 420), q: 0.7, dur: 0.2, gain: 0.22 * v, type: 'lowpass', attack: 0.01 }); burst({ freq: 2600, q: 0.5, dur: 0.16, gain: 0.04 * v, type: 'highpass', attack: 0.02, when: 0.02 }); },   // Auspuffschlag der Dampflok
    clack(v = 1) { if (!ctx || muted || v < 0.02) return; for (const w of [0, 0.11, 0.62, 0.73]) burst({ freq: rnd(1700, 2300), q: 2.5, dur: 0.035, gain: 0.09 * v, attack: 0.002, when: w }); },   // Ta-tamm an den Schienenstößen
    brake(v = 1) { if (!ctx || muted) return; tone(2300, { dur: 1.3, gain: 0.012 * v, type: 'triangle', glide: 0.88 }); burst({ freq: 4200, q: 0.5, dur: 1.6, gain: 0.05 * v, type: 'highpass', attack: 0.2 }); },   // Bremsen quietschen leise, Dampf zischt
    hiss(v = 1) { if (!ctx || muted) return; burst({ freq: 3400, q: 0.4, dur: 1.4, gain: 0.07 * v, type: 'highpass', attack: 0.05 }); },
    trill() { if (!ctx || muted) return; for (let i = 0; i < 9; i++) tone(i % 2 ? 2950 : 3150, { dur: 0.06, gain: 0.03, type: 'sine', when: i * 0.055 }); },   // Trillerpfeife des Schaffners
    howl(v = 1) {   // Wolfsheulen: langer Gleitton mit Vibrato, ein zweiter Wolf fällt versetzt ein
      if (!ctx || muted || v < 0.03) return;
      for (const [w, f0, k] of [[0, 330, 1], [0.9, 290, 0.7]]) {
        const t = ctx.currentTime + w, o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), bp = ctx.createBiquadFilter();
        o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.75, t + 0.8); o.frequency.setValueAtTime(f0 * 1.75, t + 1.7); o.frequency.linearRampToValueAtTime(f0 * 1.25, t + 2.7);
        lfo.frequency.value = 5.5; lg.gain.value = 7; lfo.connect(lg).connect(o.frequency); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * v * k, t + 0.4); g.gain.setValueAtTime(0.06 * v * k, t + 2.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
        o.connect(bp).connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + 2.9); lfo.stop(t + 2.9);
      }
    },
    punch() { if (!ctx || muted) return; burst({ freq: 3200, q: 3, dur: 0.03, gain: 0.25, attack: 0.001 }); tone(820, { dur: 0.06, gain: 0.03, type: 'square', when: 0.01 }); },   // Fahrkartenzange: Knips!
    pour() { if (!ctx || muted) return; for (let i = 0; i < 10; i++) burst({ freq: rnd(500, 900), q: 3, dur: 0.12, gain: 0.05, attack: 0.02, when: i * 0.1 }); },   // Kakao gluckert in den Becher
    sip() { if (!ctx || muted) return; burst({ freq: 1200, q: 1.2, dur: 0.35, gain: 0.08, attack: 0.08 }); tone(240, { dur: 0.12, gain: 0.02, when: 0.4, glide: 0.8 }); },   // Schlürfen, dann ein zufriedenes „mmh“
    // Chor der Fahrgäste: notes = [[Frequenz (0 = Pause), Dauer s], ...], zwei Stimmen (Melodie und Terz darunter), „Aah“-Formanten; Rückgabe: { stop, vol }
    choir(notes, { delay = 0, vol = 1 } = {}) {
      if (!ctx) return null;
      const bus = ctx.createGain(); bus.gain.value = muted ? 0 : vol; bus.connect(master);
      const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.frequency.value = 760; f2.frequency.value = 1180; f1.Q.value = f2.Q.value = 2.2; f1.connect(bus); f2.connect(bus);
      let t = ctx.currentTime + delay; const nodes = [];
      for (const [f, d] of notes) {
        if (f > 0) for (const [m, gain] of [[1, 0.11], [0.8, 0.06]]) for (const det of [-7, 6]) {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f * m; o.detune.value = det;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.07); g.gain.setValueAtTime(gain, t + Math.max(0.08, d - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
          o.connect(g); g.connect(f1); g.connect(f2); o.start(t); o.stop(t + d + 0.1); nodes.push(o);
        }
        t += d;
      }
      return { stop: () => { bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => { try { bus.disconnect(); } catch { /* schon weg */ } }, 400); }, vol: (v) => { if (!muted) bus.gain.setTargetAtTime(v, ctx.currentTime, 0.2); } };
    },
    join(notes, { delay = 0 } = {}) {   // die eigene Stimme beim Mitsingen: heller, etwas lauter, mit Vibrato
      if (!ctx || muted) return;
      let t = ctx.currentTime + delay;
      for (const [f, d] of notes) {
        if (f > 0) { const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; lfo.frequency.value = 5; lg.gain.value = f * 0.012; lfo.connect(lg).connect(o.frequency);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.06); g.gain.setValueAtTime(0.09, t + Math.max(0.07, d - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.04);
          o.connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + d + 0.1); lfo.stop(t + d + 0.1); }
        t += d;
      }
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
