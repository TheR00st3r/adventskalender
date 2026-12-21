// Kirchenorgel (Bedienung und Klang; Gehäuse und Pfeifen baut church.js): Am Spieltisch (Knopf / E) setzt man sich hin, dann spielen die Buchstabentasten wie ein
// Klavier (untere Reihe A S D F G H J K L Ö Ä = weiße Tasten, W E T Z U O P darüber = schwarze). Ton hält, solange die Taste gedrückt ist; 1 / 2 / 3 = Register
// (Prinzipal, Flöte, Tutti), Pfeil links / rechts = Oktave, Esc oder Q = aufstehen. Die Bildschirmtasten gehen auch per Maus und Touch.
// „Stille Nacht lernen“ leuchtet die nächste Taste auf. Die Pfeife zur gespielten Taste leuchtet. Tastenbelegung nach Tastenposition (event.code), nicht nach Beschriftung.

// 18 Töne = Halbtöne ab c; weiße Tasten (Halbtonabstand) und schwarze (Halbton, steht zwischen weißer Taste a und a + 1)
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17], BLACK = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5], [13, 7], [15, 8]];
const CODES = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17 };
const LABEL = { KeyY: 'Z', Semicolon: 'Ö', Quote: 'Ä' };
export const NOTES = 18, STILLE_NACHT = [7, 9, 7, 4, 7, 9, 7, 4, 14, 14, 11, 12, 12, 7, 9, 9, 12, 11, 9, 7, 9, 7, 4, 9, 9, 12, 11, 9, 7, 9, 7, 4, 14, 14, 17, 14, 11, 12, 16, 12, 7, 4, 7, 5, 2, 0];
const REG = ['Prinzipal', 'Flöte', 'Tutti'];
const BASE = 130.81;   // c

export function createOrgan({ player, audio, pipes, stand, yaw, onThing, onStart, onStop }) {
  const S = { on: false, reg: 0, oct: 0, held: new Map(), song: -1, played: 0, told: false, lit: pipes.map(() => 0) };
  let hud = null, keyEls = [], regEls = [], songBtn = null, msg = null;
  const freq = (n) => BASE * 2 ** ((n + 12 * S.oct) / 12);

  function build() {
    hud = document.createElement('div'); hud.hidden = true;
    hud.style.cssText = 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);width:min(96vw,780px);z-index:30;font:600 13px system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000;user-select:none;touch-action:none';
    hud.innerHTML = '<div data-r="bar" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px"></div><div data-r="keys" style="position:relative;height:clamp(96px,22vh,150px);border-radius:6px;overflow:hidden;background:#2a1a0e;padding:3px 3px 0"></div><div data-r="msg" style="text-align:center;margin-top:4px;min-height:1.2em"></div>';
    const bar = hud.querySelector('[data-r=bar]'), keys = hud.querySelector('[data-r=keys]'); msg = hud.querySelector('[data-r=msg]');
    const btn = (txt, fn, title) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (title) b.title = title; b.style.cssText = 'background:#3b2a1a;color:#fff;border:1px solid #d9a640;border-radius:14px;padding:4px 10px;font:inherit;cursor:pointer'; b.addEventListener('click', fn); bar.append(b); return b; };
    regEls = REG.map((n, i) => btn((i + 1) + ' ' + n, () => setReg(i)));
    btn('◀ Oktave', () => setOct(S.oct - 1), 'Pfeil links'); btn('Oktave ▶', () => setOct(S.oct + 1), 'Pfeil rechts');
    songBtn = btn('🎶 Stille Nacht lernen', () => learn()); btn('✕ Aufstehen', () => stop(), 'Esc oder Q').style.marginLeft = 'auto';
    const lab = (n) => { const c = Object.keys(CODES).find((k) => CODES[k] === n); return LABEL[c] || c.replace('Key', ''); };
    keyEls = Array(NOTES);
    const press = (el, n) => { el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* egal */ } down(n, 'p' + e.pointerId); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, (e) => up('p' + e.pointerId)); };
    WHITE.forEach((n, i) => { const k = document.createElement('div'); k.style.cssText = `position:absolute;top:3px;bottom:0;left:calc(3px + (100% - 6px) * ${i} / 11);width:calc((100% - 6px) / 11 - 2px);background:#f4ecd8;border-radius:0 0 5px 5px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5px;color:#5a381e;text-shadow:none;box-sizing:border-box`; k.textContent = lab(n); press(k, n); keys.append(k); keyEls[n] = k; });
    BLACK.forEach(([n, a]) => { const k = document.createElement('div'); k.style.cssText = `position:absolute;top:3px;height:60%;left:calc(3px + (100% - 6px) * ${a + 1} / 11 - (100% - 6px) / 11 * 0.3 - 1px);width:calc((100% - 6px) / 11 * 0.6);background:#1c1109;border-radius:0 0 4px 4px;z-index:2;display:flex;align-items:flex-end;justify-content:center;padding-bottom:4px;color:#d9c9a8;font-size:11px;text-shadow:none`; k.textContent = lab(n); press(k, n); keys.append(k); keyEls[n] = k; });
    document.body.append(hud); paintBar();
  }
  const say = (t) => { if (msg) msg.textContent = t; };
  const paintBar = () => regEls.forEach((b, i) => { b.style.background = i === S.reg ? '#d9a640' : '#3b2a1a'; b.style.color = i === S.reg ? '#2a1a0e' : '#fff'; });
  function setReg(i) { S.reg = i; paintBar(); say('Register: ' + REG[i]); }
  function setOct(o) { S.oct = Math.max(-1, Math.min(1, o)); say('Oktave ' + (S.oct > 0 ? '+1 (heller)' : S.oct < 0 ? '−1 (tiefer)' : 'normal')); }
  function mark() { keyEls.forEach((k, n) => { if (!k) return; const on = [...S.held.values()].some((h) => h.n === n), next = S.song >= 0 && STILLE_NACHT[S.song] === n; k.style.background = on ? '#ffd23a' : next ? '#9fe0ff' : WHITE.includes(n) ? '#f4ecd8' : '#1c1109'; }); }
  function learn() { S.song = S.song >= 0 ? -1 : 0; songBtn.textContent = S.song >= 0 ? '⏹ Lernen beenden' : '🎶 Stille Nacht lernen'; say(S.song >= 0 ? 'Die blaue Taste ist als Nächstes dran.' : ''); mark(); }

  function down(n, id) {
    if (!S.on || S.held.has(id)) return;
    S.held.set(id, { n, h: audio?.organOn?.(freq(n), S.reg) || null }); S.lit[n] = 1; S.played++;
    if (S.song >= 0 && STILLE_NACHT[S.song] === n) { S.song++; if (S.song >= STILLE_NACHT.length) { S.song = -1; songBtn.textContent = '🎶 Stille Nacht lernen'; say('🎄 Das ganze Lied – wunderschön!'); onThing?.('organ-song'); } else say(''); }
    if (S.played === 12) { onThing?.('organ-play'); }
    mark();
  }
  function up(id) { const h = S.held.get(id); if (!h) return; S.held.delete(id); audio?.organOff?.(h.h); mark(); }

  const onKey = (e) => {
    if (!S.on) return;
    e.stopImmediatePropagation(); if (e.code !== 'F5' && e.code !== 'F12') e.preventDefault();
    if (e.type === 'keyup') { up(e.code); return; }
    if (e.repeat) return;
    if (e.code === 'Escape') { stop(); return; }
    if (e.code in CODES) { if (!e.ctrlKey && !e.metaKey && !e.altKey) down(CODES[e.code], e.code); return; }
    if (e.code === 'KeyQ') { stop(); return; }   // E ist schon eine Taste (d♯): zum Aufstehen Esc, Q oder der Knopf
    const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code); if (m) setReg(+m[1] - 1); else if (e.code === 'ArrowLeft') setOct(S.oct - 1); else if (e.code === 'ArrowRight') setOct(S.oct + 1);
  };

  function start() {
    if (S.on) return false;
    if (!hud) build();
    onStart?.(); document.exitPointerLock?.();
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'KeyE']) window.dispatchEvent(new KeyboardEvent('keyup', { code }));   // gedrückte Lauftasten lösen, bevor die Orgel alle Tasten fängt
    player.x = stand.x; player.z = stand.z; player.yaw = yaw; player.pitch = 0.2; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0;
    S.on = true; S.held.clear(); S.song = -1; S.played = 0; hud.hidden = false; mark();
    window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKey, true);
    say('Spiel mit A S D F … und W E T Z U darüber · Esc oder Q = aufstehen');
    onThing?.('organ-start'); return true;
  }
  function stop() {
    if (!S.on) return; S.on = false;
    for (const h of S.held.values()) audio?.organOff?.(h.h); S.held.clear(); S.song = -1; mark();
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true);
    if (hud) hud.hidden = true; onStop?.();
  }
  function update(dt) {   // Pfeifen leuchten kurz auf
    for (let i = 0; i < pipes.length; i++) {
      const held = [...S.held.values()].some((h) => h.n === i); S.lit[i] = held ? 1 : Math.max(0, S.lit[i] - dt * 3);
      pipes[i].material.color.copy(pipes[i].userData.base).lerp(pipes[i].userData.hot, S.lit[i]);
    }
  }
  return { get on() { return S.on; }, start, stop, update, down: (n) => down(n, 'api' + n), up: (n) => up('api' + n), info: () => ({ on: S.on, reg: S.reg, oct: S.oct, held: [...S.held.values()].map((h) => h.n), song: S.song, played: S.played }) };
}
