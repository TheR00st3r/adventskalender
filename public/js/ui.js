// Oberfläche: Intro, Türchen-Fenster, Toasts, Konfetti, Klänge, Admin-Leiste.
import { api, mediaUrl } from './api.js';
import { renderBlocks } from './doors.js';
import { playMinigame } from './minigames.js';

const $ = (id) => document.getElementById(id);

// ---------- Klang ----------
let audioCtx;
export function chime() {
  try { navigator.vibrate?.([25, 40, 25]); } catch { /* egal */ }
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
      const s = t0 + i * 0.11; g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.18, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 1.1);
      o.start(s); o.stop(s + 1.2);
    });
  } catch { /* kein Audio – egal */ }
}

// ---------- Hintergrundmusik ----------
let music, musicVol = 1, duck = 1, duckTo = 1, duckTimer = null;
const MUSIC_DEFAULT = 'sounds/winter.mp3';   // mitgelieferte Schleife; config.music = 'off' schaltet sie ab, ein anderer Wert ersetzt sie
const applyMusicVol = () => { if (music) music.volume = 0.35 * musicVol * duck; };
export function setupMusic(cfg) {
  const btn = $('btn-music'), file = cfg === 'off' ? null : cfg || MUSIC_DEFAULT;
  if (!file) return;
  musicVol = (() => { try { const v = parseFloat(localStorage.getItem('volume')); return v >= 0 && v <= 1 ? v : 1; } catch { return 1; } })();
  music = new Audio(mediaUrl(0, file)); music.loop = true; applyMusicVol();
  btn.hidden = false;
  let on = (() => { try { return localStorage.getItem('music') !== 'off'; } catch { return true; } })();
  const apply = () => { btn.textContent = on ? '🔊' : '🔈'; if (on) music.play().catch(() => {}); else music.pause(); try { localStorage.setItem('music', on ? 'on' : 'off'); } catch { /* egal */ } };
  btn.addEventListener('click', () => { on = !on; apply(); });
  return () => { if (on) music.play().catch(() => {}); };   // nach der ersten Interaktion starten
}
export const musicInfo = () => (music ? { src: music.src, vol: music.volume, duck, paused: music.paused } : null);   // für Tests
export const pauseMusic = () => music?.pause();
export const setMusicVolume = (v) => { musicVol = v; applyMusicVol(); };
// Läuft andere Musik (Grammophon, Spieluhr, Chor, Orgel …), blendet die Hintergrundmusik in ca. 0,8 s aus und danach in ca. 2 s wieder ein
export function duckMusic(on) {
  duckTo = on ? 0 : 1; if (duckTimer) return;
  duckTimer = setInterval(() => { duck = duckTo < duck ? Math.max(duckTo, duck - 0.036) : Math.min(duckTo, duck + 0.015); applyMusicVol(); if (duck === duckTo) { clearInterval(duckTimer); duckTimer = null; } }, 30);   // feine Stufen (kein Knistern beim Blenden)
}

// ---------- Toast ----------
let toastTimer, fadeTimer, queued = null, held = null;
// Während einer Anzeige, die nicht verdeckt werden darf (Skisprung): Meldungen sammeln und danach der Reihe nach zeigen; die gerade sichtbare kommt mit in die Warteschlange
export function holdToasts(on) {
  if (on) { if (held) return; const t = $('toast'); held = t.hidden || !t.textContent || !$('intro').hidden ? [] : [[t.textContent]]; clearTimeout(toastTimer); clearTimeout(fadeTimer); t.hidden = true; return; }
  if (!held) return; const list = held; held = null; const next = () => { if (held || !list.length) { if (held) held.unshift(...list.splice(0)); return; } const [m, ms = Math.max(3500, Math.min(9000, m.length * 55))] = list.shift(); toast(m, ms); if (list.length) setTimeout(next, ms + 250); }; next();
}
export function toast(msg, ms = Math.max(3500, Math.min(9000, msg.length * 55))) {   // ohne Vorgabe: lange Texte bleiben länger stehen
  if (held) { held.push([msg, ms]); if (held.length > 3) held.shift(); return; }
  const t = $('toast'); t.textContent = msg;
  clearTimeout(toastTimer); clearTimeout(fadeTimer); t.classList.remove('out');
  if (!$('intro').hidden) { queued = [msg, ms]; t.hidden = true; return; }   // erst nach dem Intro zeigen
  t.hidden = false;
  fadeTimer = setTimeout(() => t.classList.add('out'), ms - 300);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

// ---------- Konfetti ----------
export function confetti() {
  const c = $('confetti'), g = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const colors = ['#ffc83d', '#e5484d', '#3fbf7f', '#4a8bff', '#ffffff', '#d96bff'];
  const ps = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * 0.45, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4,
    s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: colors[Math.floor(Math.random() * colors.length)],
  }));
  let last = performance.now(), life = 0;
  (function step(now) {
    const dt = Math.min(0.04, (now - last) / 1000) * 60; last = now; life += dt;
    g.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.vy += 0.35 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.vx *= 0.99;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    if (life < 220) requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  })(last);
}

// ---------- Intro ----------
export function showIntro(config, onStart, today) {
  let seen = false;
  try { seen = sessionStorage.getItem('introSeen') === '1'; } catch { /* egal */ }
  if (new URLSearchParams(location.search).has('skipintro')) seen = true;
  if (seen) { onStart(false); return; }
  $('intro-title').textContent = config.title || 'Adventskalender';
  $('intro-text').textContent = config.intro || '';
  if (today) { $('intro-today').textContent = today; $('intro-today').hidden = false; }
  if (!$('toast').hidden) { queued = [$('toast').textContent, 6500]; $('toast').hidden = true; }   // schon Gemeldetes kommt nach dem Intro nochmal
  $('intro').hidden = false; $('intro-start').focus({ preventScroll: true });
  $('intro-start').onclick = () => {
    $('intro').hidden = true; chime();
    try { sessionStorage.setItem('introSeen', '1'); } catch { /* egal */ }
    onStart(true);
    if (queued) { toast(...queued); queued = null; }
  };
}

// ---------- Türchen-Fenster ----------
let cleanup = () => {}, onCloseCb = null;
function closeModal() {
  cleanup(); cleanup = () => {};
  $('modal').hidden = true; $('modal-body').replaceChildren();
  const cb = onCloseCb; onCloseCb = null; cb?.();
}
$('modal-close').addEventListener('click', closeModal);
$('modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal') closeModal(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });
// Handy: die Zurück-Taste/-Geste schließt das Fenster (statt die Seite zu verlassen), Wischen nach unten ebenfalls
{ let pushed = false;
  let lastFocus = null;
  addEventListener('keydown', (e) => {   // Tab bleibt im Fenster (Tastatur/Screenreader)
    if (e.key !== 'Tab' || $('modal').hidden) return;
    const f = [...$('modal').querySelectorAll('button, a[href], input, select, textarea, audio[controls], video[controls], [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
  });
  new MutationObserver(() => {
    const open = !$('modal').hidden;
    if (open) { lastFocus ||= document.activeElement; $('modal-close').focus({ preventScroll: true }); }
    else if (lastFocus) { try { if (lastFocus.isConnected && lastFocus !== document.body) lastFocus.focus({ preventScroll: true }); } catch { /* egal */ } lastFocus = null; }
    if (open && !pushed) { try { history.pushState({ modal: 1 }, ''); pushed = true; } catch { /* egal */ } }
    else if (!open && pushed) { pushed = false; if (history.state?.modal) history.back(); }
  }).observe($('modal'), { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('popstate', () => { if (pushed && !$('modal').hidden) { pushed = false; closeModal(); } });
  const card = document.querySelector('.modal-card'); let sy = null, sx = 0;
  const scroller = $('modal-body');
  card.addEventListener('touchstart', (e) => { sy = (scroller.scrollTop === 0 && !e.target.closest('.arena, .slide-board, .simon, .mem-grid, .maze, .odd-grid, .num-grid, .lo-grid, .tm-bar, .hm-keys, .whack-grid, .dpad, .word-pool, canvas, input, textarea, audio, video')) ? e.touches[0].clientY : null; sx = e.touches[0].clientX; }, { passive: true });
  card.addEventListener('touchend', (e) => { if (sy == null) return; const t = e.changedTouches[0]; if (t.clientY - sy > 120 && Math.abs(t.clientX - sx) < 70) closeModal(); sy = null; }, { passive: true }); }

function frame(door) {
  $('modal-icon').textContent = door.icon || '🎁';
  $('modal-day').textContent = `Türchen ${door.n}`;
  $('modal-title').textContent = door.title || '';
  $('modal').hidden = false;
  $('modal-body').scrollTop = 0;
}

// Zeigt zuerst das Minispiel (falls nötig), danach den Inhalt.
// opts: { admin, onOpen: async (n) => payload, onClose }
export function showDoor(door, opts) {
  closeModal();
  onCloseCb = opts.onClose || null;
  frame(door);
  const body = $('modal-body');

  const showContent = (d, firstOpen) => {
    body.replaceChildren();
    const ctx = { n: d.n, responses: d.responses || {}, firstOpen, confetti, onMediaPlay: pauseMusic };
    cleanup = renderBlocks(body, d.blocks, ctx);
    if (firstOpen) { confetti(); chime(); }
  };

  if (door.opened || !door.minigame) {
    if (!door.opened) { opts.onOpen(door.n).then((d) => showContent(d, true)); } else showContent(door, false);
    return;
  }

  const stage = document.createElement('div');
  body.append(stage);
  // Wer sich zu lange an einem Spiel die Zähne ausbeißt, darf das Türchen trotzdem öffnen (nach 2 Minuten, ohne Schimpfe)
  let skipTimer = null;
  const offerSkip = () => {
    if (body.querySelector('.mg-skip')) return;
    const b = document.createElement('button'); b.className = 'ghost mg-skip'; b.textContent = '🙈 Das ist knifflig – Türchen trotzdem öffnen';
    b.onclick = async () => { clearTimeout(skipTimer); cleanup(); cleanup = () => {}; showContent(await opts.onOpen(door.n), true); };
    body.append(b);
  };
  skipTimer = setTimeout(offerSkip, window.__skipAfter ?? 120000);
  const stopGame = playMinigame(stage, door.minigame, { n: door.n }, async () => {
    clearTimeout(skipTimer);
    cleanup(); cleanup = () => {};
    const win = document.createElement('div'); win.className = 'mg-win'; win.textContent = '🔑 Geschafft! Das Türchen öffnet sich …';
    body.replaceChildren(win);
    const d = await opts.onOpen(door.n);
    setTimeout(() => showContent(d, true), 900);
  });
  cleanup = () => { clearTimeout(skipTimer); stopGame?.(); };
  if (opts.admin) {
    const skip = document.createElement('button'); skip.className = 'ghost'; skip.textContent = 'Admin: Spiel überspringen'; skip.style.marginTop = '14px';
    skip.onclick = async () => { cleanup(); cleanup = () => {}; showContent(await opts.onOpen(door.n), true); };
    body.append(skip);
  }
}

// ---------- Admin-Leiste ----------
export function showAdmin(state, { reload }) {
  const box = $('admin'); box.hidden = false;
  const min = box.dataset.min !== '0' && (box.dataset.min === '1' || matchMedia('(pointer: coarse)').matches);   // am Handy zunächst eingeklappt, damit nichts verdeckt wird
  box.classList.toggle('min', min);
  box.innerHTML = `<button id="adm-tog" title="Admin ein-/ausklappen">⚙ Admin · ${state.today}${state.override ? ' (simuliert)' : ''}</button><div id="adm-body">
    <div class="row"><input type="date" id="adm-date" value="${state.today}">
    <button id="adm-set">Setzen</button><button id="adm-real">Echtzeit</button><button id="adm-all">24.12.</button></div>
    <div class="row"><a id="adm-edit" href="/admin" target="_blank" rel="noopener" class="btn-link">⚙ Einrichten</a><a id="adm-post" href="/admin#wishes" target="_blank" rel="noopener" class="btn-link" title="Wunschpost: Wunschzettel lesen und beantworten">✉️ Post</a><button id="adm-resp">Antworten</button><button id="adm-reset" title="Fortschritt zurücksetzen">Zurücksetzen</button><button id="adm-hide">×</button></div></div>`;
  $('adm-tog').onclick = () => { box.classList.toggle('min'); box.dataset.min = box.classList.contains('min') ? '1' : '0'; };
  const run = async (fn) => { try { await fn(); await reload(); } catch (e) { toast('Fehler: ' + e.message); } };
  $('adm-set').onclick = () => run(() => api.setDate($('adm-date').value));
  $('adm-real').onclick = () => run(() => api.setDate(null));
  $('adm-all').onclick = () => run(() => api.setDate(`${state.year}-12-24`));
  $('adm-reset').onclick = () => { if (confirm('Alle geöffneten Türchen, Antworten, Wunschzettel, Sterne, den Schneemann und die gezählten Aktionen zurücksetzen?')) run(() => api.reset()); };
  $('adm-resp').onclick = async () => { const r = await api.responses(); alert(Object.keys(r).length ? JSON.stringify(r, null, 2) : 'Noch keine Antworten.'); };
  $('adm-hide').onclick = () => { box.hidden = true; };
}
