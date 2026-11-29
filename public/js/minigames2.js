// Weitere Minispiele (Türchen 7–24). Gleiche Schnittstelle wie in minigames.js:
// Spiel(container, params, win) -> Aufräum-Funktion. Niemand "verliert" endgültig – Fehler setzen nur zurück oder kosten Zeit.
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = (n) => Math.floor(Math.random() * n);
const shake = (e) => { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); setTimeout(() => e.classList.remove('shake'), 400); };

export const extraGames = {
  // ---- Finde den Außenseiter: ein Symbol sieht fast aus wie die anderen ----
  odd(root, p, win) {
    const rounds = p.rounds || 5;
    const pairs = [['🎅', '🤶'], ['⭐', '🌟'], ['🔔', '🛎️'], ['🎁', '📦'], ['⛄', '☃️'], ['🍪', '🥠'], ['🦌', '🐴'], ['❄️', '🧊'], ['🕯️', '🔥'], ['🧦', '🧤'], ['🎄', '🌲'], ['🍷', '🥛']];
    root.append(el('div', 'mg-intro', p.intro || 'Eines davon ist anders – finde es!'));
    const grid = el('div', 'odd-grid'), status = el('div', 'mg-status', '');
    root.append(grid, status);
    let round = 0, dead = false, timer;
    const order = shuffle([...pairs]);
    function next() {
      if (dead) return;
      if (round >= rounds) { win(); return; }
      const size = [3, 4, 4, 5, 5, 6][Math.min(round, 5)], [a, b] = order[round % order.length], swap = Math.random() < 0.5, oddAt = rnd(size * size);
      status.textContent = `Runde ${round + 1} / ${rounds}`;
      grid.style.gridTemplateColumns = `repeat(${size}, 1fr)`; grid.replaceChildren();
      for (let i = 0; i < size * size; i++) {
        const c = el('button', 'odd-cell', i === oddAt ? (swap ? a : b) : (swap ? b : a));
        c.addEventListener('click', () => {
          if (dead || c.disabled) return;
          if (i === oddAt) { c.classList.add('right'); grid.querySelectorAll('button').forEach((x) => { x.disabled = true; }); round++; timer = setTimeout(next, 450); }
          else { shake(c); c.disabled = true; c.style.opacity = '.3'; status.textContent = 'Nein, das war es nicht!'; }
        });
        grid.append(c);
      }
    }
    next();
    return () => { dead = true; clearTimeout(timer); };
  },

  // ---- Zahlen-Jagd: 1, 2, 3 … der Reihe nach antippen ----
  numbers(root, p, win) {
    const N = p.count || 12;
    root.append(el('div', 'mg-intro', p.intro || `Tippe die Zahlen von 1 bis ${N} der Reihe nach an!`));
    const grid = el('div', 'num-grid'), status = el('div', 'mg-status', 'Als Nächstes: 1');
    root.append(grid, status);
    let next = 1;
    shuffle(Array.from({ length: N }, (_, i) => i + 1)).forEach((v) => {
      const b = el('button', 'num-cell', String(v));
      b.addEventListener('click', () => {
        if (b.disabled) return;
        if (v !== next) { shake(b); status.textContent = `Erst die ${next}!`; return; }
        b.disabled = true; b.classList.add('done'); next++;
        if (next > N) { status.textContent = 'Geschafft! ✨'; setTimeout(win, 350); } else status.textContent = `Als Nächstes: ${next}`;
      });
      grid.append(b);
    });
    return () => {};
  },

  // ---- Lichter an: Tippen schaltet ein Licht und seine Nachbarn um – alle sollen leuchten ----
  lightsout(root, p, win) {
    const n = p.size || 4;
    root.append(el('div', 'mg-intro', p.intro || 'Bringe alle Lichter zum Leuchten! Ein Tipp schaltet das Licht und seine Nachbarn um.'));
    const grid = el('div', 'lo-grid'), status = el('div', 'mg-status', 'Züge: 0');
    grid.style.gridTemplateColumns = `repeat(${n}, 1fr)`; root.append(grid, status);
    const cells = Array(n * n).fill(true), btns = [];
    const press = (i) => { const x = i % n, y = (i / n) | 0; for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && xx < n && yy >= 0 && yy < n) cells[yy * n + xx] = !cells[yy * n + xx]; } };
    do { cells.fill(true); for (let k = 0; k < n * 3; k++) press(rnd(n * n)); } while (cells.every(Boolean));   // aus dem Ziel rückwärts gemischt = immer lösbar
    let moves = 0, done = false;
    const draw = () => cells.forEach((on, i) => { btns[i].classList.toggle('on', on); btns[i].textContent = on ? '💡' : ''; });
    for (let i = 0; i < n * n; i++) { const b = el('button', 'lo-cell'); b.addEventListener('click', () => { if (done) return; press(i); moves++; status.textContent = `Züge: ${moves}`; draw(); if (cells.every(Boolean)) { done = true; status.textContent = 'Alles leuchtet! ✨'; setTimeout(win, 500); } }); btns.push(b); grid.append(b); }
    draw();
    return () => {};
  },

  // ---- Sternschuss: im richtigen Moment tippen, wenn der Stern im grünen Bereich ist ----
  timing(root, p, win) {
    const need = p.hits || 3;
    root.append(el('div', 'mg-intro', p.intro || `Tippe im richtigen Moment, wenn der Stern im grünen Bereich ist! (${need}×)`));
    const bar = el('div', 'tm-bar'), zone = el('div', 'tm-zone'), star = el('div', 'tm-star', '⭐'), status = el('div', 'mg-status', `Treffer: 0 / ${need}`);
    const btn = el('button', 'btn tm-btn', 'Jetzt! ✨');
    bar.append(zone, star); root.append(bar, status, btn);
    let got = 0, x = 0, dir = 1, speed = 0.7, w = 0.28, c = 0.5, raf, last = performance.now(), done = false;
    const place = () => { c = w / 2 + 0.05 + Math.random() * (1 - w - 0.1); zone.style.left = `${(c - w / 2) * 100}%`; zone.style.width = `${w * 100}%`; };
    place();
    const tick = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; x += dir * speed * dt; if (x > 1) { x = 1; dir = -1; } if (x < 0) { x = 0; dir = 1; } star.style.left = `${x * 100}%`; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const hit = () => {
      if (done) return;
      if (Math.abs(x - c) <= w / 2) { got++; status.textContent = `Treffer: ${got} / ${need}`; zone.classList.add('flash'); setTimeout(() => zone.classList.remove('flash'), 250); if (got >= need) { done = true; setTimeout(win, 400); return; } w = Math.max(0.12, w - 0.05); speed *= 1.18; place(); }
      else { shake(bar); status.textContent = 'Knapp daneben – nochmal!'; }
    };
    btn.addEventListener('click', hit);
    bar.addEventListener('pointerdown', hit);
    return () => cancelAnimationFrame(raf);
  },

  // ---- Labyrinth: Weg zum Geschenk (Wischen, Pfeiltasten oder Pfeile) ----
  maze(root, p, win) {
    const n = p.size || 8;
    root.append(el('div', 'mg-intro', p.intro || 'Finde den Weg zum Geschenk! Wische über das Feld oder nutze die Pfeile.'));
    const board = el('div', 'maze'), pad = el('div', 'dpad'), status = el('div', 'mg-status', '');
    board.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    const open = Array(n * n).fill(0), seen = new Set([0]), stack = [0];   // Bits: 1 oben, 2 rechts, 4 unten, 8 links
    while (stack.length) {
      const c = stack[stack.length - 1], x = c % n, y = (c / n) | 0, nb = [];
      if (y > 0 && !seen.has(c - n)) nb.push([c - n, 1, 4]); if (x < n - 1 && !seen.has(c + 1)) nb.push([c + 1, 2, 8]);
      if (y < n - 1 && !seen.has(c + n)) nb.push([c + n, 4, 1]); if (x > 0 && !seen.has(c - 1)) nb.push([c - 1, 8, 2]);
      if (!nb.length) { stack.pop(); continue; }
      const [t, a, b] = nb[rnd(nb.length)]; open[c] |= a; open[t] |= b; seen.add(t); stack.push(t);
    }
    const cells = open.map((o, i) => { const c = el('div', 'mz' + (o & 1 ? '' : ' wt') + (o & 2 ? '' : ' wr') + (o & 4 ? '' : ' wb') + (o & 8 ? '' : ' wl')); board.append(c); return c; });
    let pos = 0, done = false;
    const goal = n * n - 1;
    const draw = () => { cells.forEach((c, i) => { c.textContent = i === pos ? '🎅' : i === goal ? '🎁' : ''; }); cells[pos].classList.add('trail'); };
    const dirs = { up: [1, -n], right: [2, 1], down: [4, n], left: [8, -1] };
    const step = (d) => { if (done) return; const [bit, off] = dirs[d]; if (!(open[pos] & bit)) return; pos += off; draw(); if (pos === goal) { done = true; status.textContent = 'Geschafft! 🎁'; setTimeout(win, 500); } };
    [['up', '▲'], ['left', '◀'], ['down', '▼'], ['right', '▶']].forEach(([d, s]) => { const b = el('button', 'dpad-' + d, s); b.addEventListener('click', () => step(d)); pad.append(b); });
    let sx = 0, sy = 0;
    board.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; board.setPointerCapture?.(e.pointerId); });
    board.addEventListener('pointermove', (e) => {
      if (!(e.buttons || e.pointerType === 'touch')) return;
      const dx = e.clientX - sx, dy = e.clientY - sy, t = 22;
      if (Math.abs(dx) < t && Math.abs(dy) < t) return;
      step(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); sx = e.clientX; sy = e.clientY;
    });
    const key = (e) => { const m = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' }[e.key]; if (m) { e.preventDefault(); step(m); } };
    document.addEventListener('keydown', key);
    root.append(board, status, pad); draw();
    return () => document.removeEventListener('keydown', key);
  },

  // ---- Galgenmännchen mit Schneemann ----
  hangman(root, p, win) {
    const word = String(p.word || 'WEIHNACHTEN').toUpperCase(), lives0 = p.lives || 8;
    root.append(el('div', 'mg-intro', (p.intro || 'Rate das Wort, bevor der Schneemann schmilzt!') + (p.hint ? `<br><i>${p.hint}</i>` : '')));
    const shown = el('div', 'hm-word'), life = el('div', 'mg-status', ''), keys = el('div', 'hm-keys');
    root.append(shown, life, keys);
    let lives = lives0, guessed = new Set(), done = false;
    const btns = {};
    const draw = () => {
      shown.textContent = [...word].map((c) => (c === ' ' || c === '-' || guessed.has(c) ? c : '_')).join(' ');
      life.textContent = '⛄'.repeat(lives) + (lives ? '' : '💧');
    };
    const reset = () => { lives = lives0; guessed = new Set(); Object.values(btns).forEach((b) => { b.disabled = false; b.classList.remove('bad', 'good'); }); draw(); };
    const guess = (ch) => {
      if (done || guessed.has(ch)) return; guessed.add(ch);
      const b = btns[ch]; if (b) b.disabled = true;
      if (word.includes(ch)) { b?.classList.add('good'); } else { b?.classList.add('bad'); lives--; }
      draw();
      if ([...word].every((c) => c === ' ' || c === '-' || guessed.has(c))) { done = true; life.textContent = 'Richtig! ✨'; setTimeout(win, 500); }
      else if (lives <= 0) { life.textContent = 'Der Schneemann ist geschmolzen 💧 – nochmal!'; done = true; setTimeout(() => { done = false; reset(); }, 1400); }
    };
    [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ'].forEach((ch) => { const b = el('button', '', ch); b.addEventListener('click', () => guess(ch)); btns[ch] = b; keys.append(b); });
    const key = (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toUpperCase(); if (btns[k]) guess(k); };
    document.addEventListener('keydown', key);
    draw();
    return () => document.removeEventListener('keydown', key);
  },

  // ---- Geschenke stapeln ----
  stack(root, p, win) {
    const levels = p.levels || 8, H = 28, colors = ['#e5484d', '#3fbf7f', '#4a8bff', '#ffc83d', '#b06bff', '#ff8a3d'];
    root.append(el('div', 'mg-intro', p.intro || `Stapele ${levels} Geschenke übereinander – tippe, wenn das Paket passt!`));
    const arena = el('div', 'arena stack-arena'), status = el('div', 'mg-status', ''), btn = el('button', 'btn tm-btn', 'Fallen lassen 🎁');
    root.append(arena, status, btn);
    let placed, cur, curEl, dir, speed, raf, last = performance.now(), done = false;
    const mk = (b, level, color) => { const e = el('div', 'gift-blk', ''); e.style.cssText = `left:${b.left}%;width:${b.width}%;bottom:${6 + level * H}px;height:${H - 2}px;background:${color}`; arena.append(e); return e; };
    const init = () => { arena.replaceChildren(); placed = [{ left: 30, width: 40 }]; mk(placed[0], 0, '#7d86a0'); spawn(); status.textContent = `Stufe 0 / ${levels}`; };
    const spawn = () => { const prev = placed[placed.length - 1]; cur = { left: 0, width: prev.width }; dir = 1; speed = 48 + placed.length * 6; curEl = mk(cur, placed.length, colors[placed.length % colors.length]); };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!done) { cur.left += dir * speed * dt; if (cur.left + cur.width > 100) { cur.left = 100 - cur.width; dir = -1; } if (cur.left < 0) { cur.left = 0; dir = 1; } curEl.style.left = `${cur.left}%`; }
      raf = requestAnimationFrame(tick);
    };
    const drop = () => {
      if (done) return;
      const prev = placed[placed.length - 1], l = Math.max(cur.left, prev.left), r = Math.min(cur.left + cur.width, prev.left + prev.width), ov = r - l;
      if (ov <= 1) { shake(arena); status.textContent = 'Daneben – von vorn!'; init(); return; }
      const perfect = Math.abs(cur.left - prev.left) < 1.5, b = perfect ? { left: prev.left, width: prev.width } : { left: l, width: ov };
      curEl.style.left = `${b.left}%`; curEl.style.width = `${b.width}%`; placed.push(b);
      status.textContent = `Stufe ${placed.length - 1} / ${levels}${perfect ? ' – perfekt! ✨' : ''}`;
      if (placed.length - 1 >= levels) { done = true; setTimeout(win, 500); return; }
      spawn();
    };
    btn.addEventListener('click', drop); arena.addEventListener('pointerdown', drop);
    init(); raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  },

  // ---- Rentier-Hüpfer: über Hindernisse springen ----
  runner(root, p, win) {
    const need = p.count || 10;
    root.append(el('div', 'mg-intro', p.intro || `Tippe zum Springen! Hüpfe über ${need} Hindernisse.`));
    const arena = el('div', 'arena run-arena'), status = el('div', 'mg-status', `0 / ${need}`), btn = el('button', 'btn tm-btn', 'Hüpfen! 🦌');
    const deer = el('div', 'run-deer', '🦌'); arena.append(deer, el('div', 'run-ground'));
    root.append(arena, status, btn);
    let y = 0, vy = 0, passed = 0, raf, last = performance.now(), spawnIn = 1, hurt = 0, done = false;
    const obs = new Set(), G = 1700, DX = 46, SIZE = 34;
    const jump = () => { if (y === 0 && !done) vy = 610; };
    const spawn = () => { const o = el('div', 'run-obs', ['🎁', '🌲', '⛄', '🪨'][rnd(4)]); o.x = (arena.clientWidth || 320) + 10; o.counted = false; obs.add(o); arena.append(o); };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!done) {
        vy -= G * dt; y = Math.max(0, y + vy * dt); if (y === 0 && vy < 0) vy = 0;
        deer.style.transform = `translateY(${-y}px)`;
        spawnIn -= dt; if (spawnIn <= 0) { spawn(); spawnIn = 1.15 + Math.random() * 0.9; }
        const sp = 210 + passed * 9;
        for (const o of obs) {
          o.x -= sp * dt; o.style.transform = `translateX(${o.x}px)`;
          if (!o.counted && Math.abs(o.x - DX) < SIZE - 8 && y < SIZE - 6 && hurt <= 0) { hurt = 0.9; passed = 0; status.textContent = `Aua! Nochmal – 0 / ${need}`; deer.classList.add('hurt'); setTimeout(() => deer.classList.remove('hurt'), 600); o.counted = true; }
          else if (!o.counted && o.x < DX - SIZE) { o.counted = true; if (hurt <= 0) { passed++; status.textContent = `${passed} / ${need}`; if (passed >= need) { done = true; setTimeout(win, 400); } } }
          if (o.x < -60) { obs.delete(o); o.remove(); }
        }
        hurt -= dt;
      }
      raf = requestAnimationFrame(tick);
    };
    arena.addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); }); btn.addEventListener('click', jump);
    const key = (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); jump(); } };
    document.addEventListener('keydown', key);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('keydown', key); };
  },

  // ---- Schneemann-Wiese: gute Gesellen antippen, Kohle-Grinche in Ruhe lassen ----
  whack(root, p, win) {
    const need = p.count || 10;
    root.append(el('div', 'mg-intro', p.intro || `Tippe ${need} Schneemänner an – aber nicht die Kohle-Grinche! 😈`));
    const grid = el('div', 'whack-grid'), status = el('div', 'mg-status', `0 / ${need}`);
    root.append(grid, status);
    const holes = Array.from({ length: 9 }, () => { const h = el('button', 'hole'); grid.append(h); return h; });
    let score = 0, done = false, spawnT, dur = 1000;
    const timers = new Set(), later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
    holes.forEach((h) => h.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (done || !h.classList.contains('up') || h.hit) return; h.hit = true;
      if (h.bad) { score = Math.max(0, score - 1); h.classList.add('oops'); } else { score++; h.classList.add('got'); }
      status.textContent = `${score} / ${need}`;
      later(() => h.classList.remove('up', 'oops', 'got'), 220);
      if (score >= need) { done = true; later(win, 400); }
    }));
    function pop() {
      if (done) return;
      const free = holes.filter((h) => !h.classList.contains('up')); if (free.length) {
        const h = free[rnd(free.length)]; h.bad = Math.random() < 0.28; h.hit = false; h.textContent = h.bad ? '😈' : '⛄'; h.classList.add('up');
        later(() => { if (!h.hit) h.classList.remove('up'); }, dur);
      }
      dur = Math.max(560, dur - 12);
      spawnT = later(pop, 420 + Math.random() * 300);
    }
    pop();
    return () => { timers.forEach(clearTimeout); };
  },
};
