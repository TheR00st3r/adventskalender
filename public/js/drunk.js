// Zu viel Glühwein (Marktstand): ab dem dritten Becher schwankt der Blick, der Gang torkelt und man sieht doppelt – mit jedem Becher mehr, beim siebten geht kurz das Licht aus.
// Danach (oder nach ein paar Minuten Warten) ist alles wieder normal.
// Die Kamera wird nur für das Zeichnen verdreht und sofort zurückgesetzt: Spiellogik, Blicksteuerung, Zug, Innenräume und Fahrzeuge merken davon nichts.
export const SOBER_S = 45;   // so lange (Sekunden) baut sich ein Becher ab
const FREE = 2, LAST = 7;   // bis 2 Becher harmlos, danach legt jeder Becher nach; mit dem LAST-ten kommt der Blackout
const HOLD_S = 20;          // so lange wirkt ein frischer Becher voll, erst dann baut er sich ab (sonst verzählt sich, wer gemächlich trinkt)
const FALL_S = 1.1, DARK_S = 5, WAKE_S = 2;   // Blackout: schwarzes Bild, dann sanftes Aufwachen (so lange bleiben Eingaben gesperrt)

export function createDrunk({ canvas, camera, reduced }) {
  let level = 0, hold = 0, since = 0, woke = false, k = 0, t = 0, last = performance.now(), nextHic = 0, tipsy = false, frame = 0, calm = false;
  const el = (tag, css) => { const e = document.createElement(tag); e.setAttribute('aria-hidden', 'true'); e.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;' + css; canvas.after(e); return e; };
  const tint = el('div', 'background:radial-gradient(ellipse at center,#0000 35%,#b0305066 100%)'), ghost = el('canvas', ''), g = ghost.getContext('2d');
  const strength = () => Math.max(0, Math.min(1.4, (level - FREE) * 0.35));   // 3. bis 6. Becher: 0,35 · 0,7 · 1,05 · 1,4
  const decay = (s) => { const wait = Math.min(hold, s); hold -= wait; level = Math.max(0, level - (s - wait) / SOBER_S); };

  // ---- Blackout: schwarze Blende über allem (fängt auch Maus und Finger ab); Tasten werden vorher abgefangen ----
  const veil = document.createElement('div'); veil.id = 'blackout'; veil.setAttribute('role', 'status');
  veil.style.cssText = 'position:fixed;inset:0;z-index:45;display:none;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:#000;color:#ffe9b0;font:clamp(18px,5vmin,28px)/1.6 Georgia,serif;text-align:center;white-space:pre-line;touch-action:none;user-select:none;-webkit-user-select:none;opacity:0';
  document.body.append(veil);
  const stuck = new Set();   // während des Blackouts gedrückte Tasten: ihre Wiederholungen zählen auch danach nicht, erst neu drücken
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || /^F\d/.test(e.code)) return;   // Neuladen & Co. bleiben
    if (since) stuck.add(e.code); else if (!e.repeat || !stuck.has(e.code)) { stuck.delete(e.code); return; }
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  function blackout() {
    since = performance.now(); woke = false; document.activeElement?.blur?.();
    veil.textContent = '💫 Huch … nur ganz kurz die Augen zu …\n💤'; veil.style.display = 'flex'; veil.style.opacity = 0;
  }
  function wake() {
    woke = true; level = hold = k = 0; tipsy = false;
    veil.textContent = '☀️ Guten Morgen!';
  }

  // ein Becher; null, solange man schläft
  function drink() {
    if (since) return null;
    level = Math.min(LAST, level + 1); hold = HOLD_S; if (strength() > 0) { tipsy = true; nextHic = t + 6; }
    const cups = Math.ceil(level - 0.25), out = cups >= LAST; if (out) blackout();
    return { cups, blackout: out };
  }
  // jeden Frame; isCalm = Fenster offen, Übersicht oder Fingerspitzengefühl gefragt: dann klares Bild. Liefert 'hicks', 'nuechtern', 'aufgewacht' oder null
  function update(isCalm) {
    const now = performance.now(), dt = Math.min(5, (now - last) / 1000), step = Math.min(0.05, dt); last = now; t += step; calm = isCalm && !since;
    if (since) {   // im Blackout ruht der Abbau; beim Abblenden schwankt das Bild noch weiter
      const s = (now - since) / 1000;
      // Blende je Bild selbst rechnen: CSS-Übergänge sind bei „Bewegung reduzieren“ abgeschaltet, sanft soll sie trotzdem sein
      veil.style.opacity = Math.max(0, Math.min(1, s / FALL_S, (DARK_S + WAKE_S - s) / WAKE_S));
      if (!woke && s >= DARK_S) { wake(); return 'aufgewacht'; }
      if (s >= DARK_S + WAKE_S) { since = 0; veil.style.display = 'none'; }
    } else decay(dt);
    const want = calm ? 0 : strength(); k = calm ? 0 : k + (want - k) * Math.min(1, step * 1.2); if (Math.abs(want - k) < 0.005) k = want;
    const see = k > 0, double = see && !reduced;
    tint.style.display = see ? 'block' : 'none'; tint.style.opacity = Math.min(1, k);
    ghost.style.display = double ? 'block' : 'none';
    canvas.style.filter = double && k > 0.35 ? `blur(${(k * (0.7 + 0.6 * Math.sin(t * 0.9))).toFixed(2)}px)` : '';
    if (double) { ghost.style.opacity = Math.min(0.56, 0.42 * k).toFixed(3); ghost.style.transform = `translate(${(Math.sin(t * 1.3) * 26 * k).toFixed(1)}px, ${(Math.cos(t * 1.9) * 9 * k).toFixed(1)}px) scale(${1 + 0.05 * k})`; }
    if (tipsy && !strength()) { tipsy = false; return 'nuechtern'; }
    if (tipsy && !calm && !since && t > nextHic) { nextHic = t + 14 + Math.random() * 12; return 'hicks'; }
    return null;
  }
  // fn() sieht die Kamera so verdreht, wie sie gerade gezeichnet wird (auch fürs Platzieren von Knöpfen über Dingen im Bild); danach steht sie wieder exakt wie vorher
  function swayed(fn) {
    if (!k || reduced) return fn();
    const q = camera.quaternion.clone();
    camera.rotateZ(Math.sin(t * 1.1) * 0.085 * k); camera.rotateY(Math.sin(t * 0.7) * 0.05 * k); camera.rotateX(Math.sin(t * 1.7) * 0.028 * k); camera.updateMatrixWorld();
    try { return fn(); } finally { camera.quaternion.copy(q); camera.updateMatrixWorld(); }
  }
  // render() zeichnet die Szene; dabei schwankt die Kamera
  function render(draw) {
    if (!k || reduced) return draw();
    swayed(() => {
      draw();
      if (frame++ % 2 === 0) {   // Doppelbild: kleine (und damit weiche) Kopie des gerade gezeichneten Bilds
        const w = Math.max(1, canvas.width / 4 | 0), h = Math.max(1, canvas.height / 4 | 0); if (ghost.width !== w || ghost.height !== h) { ghost.width = w; ghost.height = h; }
        g.drawImage(canvas, 0, 0, w, h);
      }
    });
  }
  return {
    drink, update, render, swayed, out: () => since > 0,
    stagger: () => (reduced ? 0 : (Math.sin(t * 1.4) * 0.55 + Math.sin(t * 3.1) * 0.2) * k),   // Winkel (rad), um den der Schritt vom Ziel abweicht
    info: () => ({ level, strength: strength(), shown: k, out: since > 0 }), skip: (s) => { hold = 0; decay(s); },   // für Tests
  };
}
