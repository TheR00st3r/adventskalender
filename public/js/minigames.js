// Minispiele: jedes Spiel bekommt (container, params, win) und gibt eine Aufräum-Funktion zurück.
// Neues Spiel hinzufügen = einfach ein weiterer Eintrag in `games` + in door.json "minigame": {"type": "..."}.
import { mediaUrl } from './api.js';
import { extraGames } from './minigames2.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const baseGames = {
  // ---- Schneeflocken fangen ----
  catch(root, p, win) {
    const need = p.count || 10;
    root.append(el('div', 'mg-intro', p.intro || `Fange ${need} Schneeflocken!`));
    const status = el('div', 'mg-status', `0 / ${need}`);
    const arena = el('div', 'arena');
    root.append(arena, status);
    let caught = 0, done = false, raf, last = performance.now(), spawnIn = 0;
    const flakes = new Set();
    const symbols = p.symbols || ['❄️', '❄️', '❄️', '⭐'], bad = p.bad || [];   // bad: z. B. ["🪨"] = Kohle, die man NICHT antippen soll (-1)

    function spawn() {
      const isBad = bad.length && Math.random() < (p.badChance ?? 0.28), f = el('div', 'flake', isBad ? bad[Math.floor(Math.random() * bad.length)] : symbols[Math.floor(Math.random() * symbols.length)]);
      const w = arena.clientWidth || 300;
      f.x = 10 + Math.random() * (w - 60); f.y = -40;
      f.vy = 70 + Math.random() * 70 + caught * 4; f.vx = (Math.random() - .5) * 40;
      f.addEventListener('pointerdown', (ev) => {
        ev.preventDefault(); if (done || f.dead) return;
        if (isBad) { f.dead = true; flakes.delete(f); f.classList.add('pop'); setTimeout(() => f.remove(), 200); caught = Math.max(0, caught - 1); status.textContent = `Autsch, Kohle! ${caught} / ${need}`; return; }
        f.dead = true; flakes.delete(f); f.classList.add('pop'); f.style.transform += ' scale(1.8)';
        setTimeout(() => f.remove(), 200);
        status.textContent = `${++caught} / ${need}`;
        if (caught >= need) { done = true; win(); }
      });
      flakes.add(f); arena.append(f);
    }
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!done) {
        spawnIn -= dt; if (spawnIn <= 0) { spawn(); spawnIn = 0.55 + Math.random() * 0.4; }
        const h = arena.clientHeight || 320;
        for (const f of flakes) {
          f.y += f.vy * dt; f.x += f.vx * dt;
          f.style.transform = `translate(${f.x}px, ${f.y}px)`;
          if (f.y > h) { flakes.delete(f); f.remove(); }
        }
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  },

  // ---- Memory ----
  memory(root, p, win, ctx) {
    root.append(el('div', 'mg-intro', p.intro || 'Finde alle Paare!'));
    const pairs = p.pairs || 6;
    let faces;
    if (p.images?.length) faces = p.images.slice(0, pairs).map((f) => ({ img: mediaUrl(ctx.n, f) }));
    else faces = (p.symbols || ['🎄', '⭐', '🎁', '🦌', '🔔', '⛄', '🍪', '🕯️', '🧦', '🍷']).slice(0, pairs).map((s) => ({ txt: s }));
    const cards = shuffle([...faces, ...faces].map((f, i) => ({ ...f, id: i })));
    const grid = el('div', 'mem-grid');
    const status = el('div', 'mg-status', 'Versuche: 0');
    root.append(grid, status);
    let open = [], lock = false, matched = 0, tries = 0;
    cards.forEach((c) => {
      const b = el('button', 'mem-card');
      b.innerHTML = `<div class="in"><div class="face front">❄️</div><div class="face back">${c.img ? `<img src="${c.img}" alt="">` : c.txt}</div></div>`;
      b.addEventListener('click', () => {
        if (lock || b.classList.contains('flipped') || b.classList.contains('matched')) return;
        b.classList.add('flipped'); open.push({ c, b });
        if (open.length === 2) {
          tries++; status.textContent = `Versuche: ${tries}`; lock = true;
          const [a, d] = open;
          const same = (a.c.img || a.c.txt) === (d.c.img || d.c.txt);
          setTimeout(() => {
            if (same) { a.b.classList.add('matched'); d.b.classList.add('matched'); matched++; if (matched === pairs) win(); }
            else { a.b.classList.remove('flipped'); d.b.classList.remove('flipped'); }
            open = []; lock = false;
          }, same ? 350 : 800);
        }
      });
      grid.append(b);
    });
    return () => {};
  },

  // ---- Lichter-Reihenfolge merken (Simon) ----
  sequence(root, p, win) {
    root.append(el('div', 'mg-intro', p.intro || 'Merke dir die Reihenfolge und tippe sie nach!'));
    const rounds = p.rounds || 4;
    const pad = el('div', 'simon');
    const status = el('div', 'mg-status', '');
    const buttons = [0, 1, 2, 3].map((i) => { const b = el('button'); b.dataset.i = i; pad.append(b); return b; });
    root.append(pad, status);
    const seq = Array.from({ length: rounds }, () => Math.floor(Math.random() * 4));
    let level = 1, pos = 0, accepting = false, dead = false;
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
    const flash = (i, ms = 420) => { buttons[i].classList.add('lit'); later(() => buttons[i].classList.remove('lit'), ms); };

    function play() {
      accepting = false; pos = 0; status.textContent = `Runde ${level} / ${rounds} – schau genau hin …`;
      seq.slice(0, level).forEach((v, k) => later(() => flash(v), 700 + k * 650));
      later(() => { accepting = true; status.textContent = 'Du bist dran!'; }, 700 + level * 650);
    }
    buttons.forEach((b, i) => b.addEventListener('pointerdown', () => {
      if (!accepting || dead) return;
      flash(i, 200);
      if (i !== seq[pos]) { accepting = false; status.textContent = 'Oh, falsch – nochmal von vorn!'; pad.classList.add('shake'); later(() => pad.classList.remove('shake'), 400); later(play, 1200); return; }
      if (++pos === level) {
        accepting = false;
        if (level === rounds) { dead = true; later(win, 400); return; }
        level++; later(play, 800);
      }
    }));
    later(play, 500);
    return () => { dead = true; timers.forEach(clearTimeout); };
  },

  // ---- Schiebepuzzle 3x3 ----
  slide(root, p, win, ctx) {
    root.append(el('div', 'mg-intro', p.intro || 'Schiebe die Kacheln in die richtige Reihenfolge!'));
    const N = 3;
    const board = el('div', 'slide-board' + (p.image ? ' has-image' : ''));
    const status = el('div', 'mg-status', 'Züge: 0');
    root.append(board, status);
    const img = p.image ? mediaUrl(ctx.n, p.image) : null;
    // Ziel: 0..7 + Lücke (8). Gemischt durch zufällige gültige Züge -> immer lösbar.
    let tiles = Array.from({ length: N * N }, (_, i) => i);
    let blank = N * N - 1, prev = -1;
    const nb = (b) => [b - N, b + N, (b % N) ? b - 1 : -1, (b % N !== N - 1) ? b + 1 : -1].filter((x) => x >= 0 && x < N * N);
    for (let k = 0; k < 120; k++) {
      const opts = nb(blank).filter((x) => x !== prev);
      const m = opts[Math.floor(Math.random() * opts.length)];
      [tiles[blank], tiles[m]] = [tiles[m], tiles[blank]]; prev = blank; blank = m;
    }
    const els = {};
    let moves = 0, finished = false, drag = null, swiped = false;
    for (let v = 0; v < N * N - 1; v++) {
      const t = el('div', 'slide-tile'); const inner = el('div', '', img ? '' : String(v + 1));
      if (img) { inner.style.backgroundImage = `url(${img})`; inner.style.backgroundSize = `${N * 100}% ${N * 100}%`; inner.style.backgroundPosition = `${(v % N) * 100 / (N - 1)}% ${Math.floor(v / N) * 100 / (N - 1)}%`; inner.textContent = ''; }
      t.append(inner); t.addEventListener('click', () => { if (!swiped) move(v); });
      // Ziehen/Wischen Richtung Lücke schiebt die Kachel; Antippen geht weiterhin
      t.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, v }; swiped = false; });
      t.addEventListener('pointermove', (e) => {
        if (!drag || drag.v !== v || swiped) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) < 12) return;
        const i = tiles.indexOf(v), d = blank - i;
        const want = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : -1) : (dy > 0 ? N : -N);
        swiped = true; if (d === want) move(v);
      });
      t.addEventListener('pointerup', () => { drag = null; setTimeout(() => { swiped = false; }, 0); });
      t.addEventListener('pointercancel', () => { drag = null; swiped = false; });
      els[v] = t; board.append(t);
    }
    function layout() {
      tiles.forEach((v, idx) => { if (v === N * N - 1) return; const t = els[v]; t.style.left = `${(idx % N) * 100 / N}%`; t.style.top = `${Math.floor(idx / N) * 100 / N}%`; });
    }
    function move(v) {
      if (finished) return;
      const idx = tiles.indexOf(v);
      if (!nb(idx).includes(blank)) return;
      [tiles[idx], tiles[blank]] = [tiles[blank], tiles[idx]]; blank = idx; moves++;
      status.textContent = `Züge: ${moves}`; layout();
      if (tiles.every((x, i) => x === i)) { finished = true; setTimeout(win, 500); }
    }
    layout();
    return () => {};
  },

  // ---- Wort aus Buchstaben bilden ----
  word(root, p, win) {
    const word = String(p.word || 'WEIHNACHT').toUpperCase();
    root.append(el('div', 'mg-intro', (p.intro || 'Bringe die Buchstaben in die richtige Reihenfolge!') + (p.hint ? `<br><i>${p.hint}</i>` : '')));
    const slots = el('div', 'word-slots'); const pool = el('div', 'word-pool');
    root.append(slots, pool);
    const letters = [...word];
    letters.forEach(() => slots.append(el('span')));
    let pos = 0;
    let order = shuffle(letters.map((c, i) => ({ c, i })));
    if (letters.length > 1 && order.every((o, k) => o.i === k)) order = order.reverse();
    order.forEach((o) => {
      const b = el('button', '', o.c);
      b.addEventListener('click', () => {
        if (o.c === letters[pos]) {
          const s = slots.children[pos]; s.textContent = o.c; s.classList.add('filled'); b.disabled = true;
          if (++pos === letters.length) setTimeout(win, 400);
        } else { b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); }
      });
      pool.append(b);
    });
    return () => {};
  },
};

// Startet das passende Spiel; unbekannte Typen zählen als "gewonnen".
export const games = { ...baseGames, ...extraGames };

export function playMinigame(root, cfg, ctx, onWin) {
  const game = games[cfg?.type];
  let won = false;
  const win = () => { if (won) return; won = true; onWin(); };
  if (!game) { win(); return () => {}; }
  return game(root, cfg, win, ctx) || (() => {});
}
