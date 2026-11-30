// Klangkulisse komplett per WebAudio erzeugt (keine Dateien nötig):
// Wind (böig), knirschende Schritte im Schnee, knisterndes Lagerfeuer (nach Entfernung), ferne Glocken,
// Schlittenglöckchen, Tür-Knarren. Startet erst nach der ersten Berührung/Taste (Browser-Vorgabe).
const rnd = (a, b) => a + Math.random() * (b - a);

export function createAudio() {
  let ctx = null, master = null, windGain = null, windFilt = null, fireGain = null, started = false;
  let vol = 1; try { const v = parseFloat(localStorage.getItem('volume')); if (v >= 0 && v <= 1) vol = v; } catch { /* egal */ }
  let muted = false; try { muted = localStorage.getItem('sound') === 'off'; } catch { /* egal */ }
  let noiseBuf = null, lastJingle = 0, carolUntil = 0, lastUpdate = 0;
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
    // Lagerfeuer-Grundrauschen
    const fs = loopNoise(); const fh = ctx.createBiquadFilter(); fh.type = 'bandpass'; fh.frequency.value = 900; fh.Q.value = 0.5;
    fireGain = ctx.createGain(); fireGain.gain.value = 0; fs.connect(fh).connect(fireGain).connect(master);
    crackleLoop(); bellLoop(); ctx.resume?.();
    listeners.forEach((fn) => fn());
  }

  let fireVol = 0;
  function crackleLoop() {
    setInterval(() => {
      if (!ctx || fireVol < 0.02 || muted) return;
      if (Math.random() < 0.55) burst({ freq: rnd(1500, 4200), q: 1.2, dur: rnd(0.008, 0.03), gain: fireVol * rnd(0.15, 0.5), type: 'highpass' });
    }, 90);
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
    // jeden Frame: Windstärke (0..1), Abstand zum Feuer, Abstand zum Schlitten (null = nicht da)
    update({ gust = 0.5, fireDist = 99, sleighDist = null }) {
      if (!ctx) return;
      const nowMs = performance.now(); if (nowMs - lastUpdate < 90) return; lastUpdate = nowMs;   // Reglerwerte ~11x pro Sekunde reichen (Zeitkonstanten 0,2-0,4 s); jeden Frame würde die Automations-Zeitleiste fluten
      const t = ctx.currentTime;
      windGain.gain.setTargetAtTime(0.045 + gust * 0.12, t, 0.4); windFilt.frequency.setTargetAtTime(220 + gust * 650, t, 0.4);
      fireVol = Math.max(0, 1 - fireDist / 22) ** 1.6; fireGain.gain.setTargetAtTime(fireVol * 0.07, t, 0.2);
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
    splat() { if (!ctx || muted) return; burst({ freq: 420, q: 0.7, dur: 0.14, gain: 0.22 }); burst({ freq: 3000, q: 0.5, dur: 0.06, gain: 0.06, type: 'highpass', when: 0.01 }); },
    hoot(v = 0.6) { if (!ctx || muted) return; tone(392, { dur: 0.45, gain: 0.05 * v, glide: 0.82 }); tone(392, { dur: 0.5, gain: 0.05 * v, glide: 0.8, when: 0.55 }); },
    chirp() { if (!ctx || muted) return; for (let i = 0; i < 3; i++) tone(2800 + Math.random() * 900, { dur: 0.09, gain: 0.025, when: i * 0.11, glide: 1.25, type: 'triangle' }); },
    carol(v = 0.6) {   // "Stille Nacht" (Anfang) als weiche Glockenklänge, solange man beim Chor steht
      if (!ctx || muted || performance.now() < carolUntil) return;
      const N = { G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E4: 330, D4: 294, F4: 349 };
      const m = [['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['D5', 2], ['D5', 1], ['B4', 3], ['C5', 2], ['C5', 1], ['G4', 3]];
      let tt = 0; const beat = 0.62;
      for (const [n, d] of m) { tone(N[n], { when: tt * beat, dur: d * beat + 0.8, gain: 0.04 * v, type: 'sine' }); tone(N[n] * 2, { when: tt * beat, dur: d * beat * 0.6, gain: 0.012 * v, type: 'sine' }); tt += d; }
      carolUntil = performance.now() + (tt * beat + 14) * 1000;
    },
    pop() { tone(880, { dur: 0.25, gain: 0.04 }); },
  };
}
