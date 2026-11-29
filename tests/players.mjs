// Auto-Spieler für die Minispiele (laufen im Browser; per page.evaluate eingespeist). Genutzt von minigames.mjs und all-doors.mjs.
export const players = {
  odd: () => { const iv = setInterval(() => { const cs = [...document.querySelectorAll('.odd-cell')]; if (!cs.length || cs[0].disabled) return; const cnt = {}; cs.forEach((c) => { cnt[c.textContent] = (cnt[c.textContent] || 0) + 1; }); const o = cs.find((c) => cnt[c.textContent] === 1); o?.click(); }, 150); return () => clearInterval(iv); },
  numbers: () => { const cs = [...document.querySelectorAll('.num-cell')].sort((a, c) => a.textContent - c.textContent); cs.forEach((c) => c.click()); return () => {}; },
  lightsout: () => {
    const g = document.querySelector('.lo-grid'), cells = [...g.children], N = cells.length, n = Math.round(Math.sqrt(N));
    const state = cells.map((c) => (c.classList.contains('on') ? 0 : 1));   // 1 = muss umgeschaltet werden
    // Gleichungssystem über GF(2): A x = state (A: Drücken von j schaltet i um)
    const A = Array.from({ length: N }, (_, i) => { const r = Array(N + 1).fill(0), x = i % n, y = (i / n) | 0; for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && xx < n && yy >= 0 && yy < n) r[yy * n + xx] = 1; } r[N] = state[i]; return r; });
    const piv = []; let row = 0;
    for (let col = 0; col < N && row < N; col++) { let s = -1; for (let r = row; r < N; r++) if (A[r][col]) { s = r; break; } if (s < 0) continue; [A[row], A[s]] = [A[s], A[row]]; for (let r = 0; r < N; r++) if (r !== row && A[r][col]) for (let k = col; k <= N; k++) A[r][k] ^= A[row][k]; piv.push(col); row++; }
    const x = Array(N).fill(0); piv.forEach((col, r) => { x[col] = A[r][N]; });
    x.forEach((v, i) => { if (v) cells[i].click(); }); return () => {};
  },
  timing: () => { const iv = setInterval(() => { const bar = document.querySelector('.tm-bar'), z = document.querySelector('.tm-zone'), s = document.querySelector('.tm-star'); if (!bar) return; const W = bar.clientWidth, zl = z.offsetLeft, zw = z.offsetWidth, sx = parseFloat(s.style.left) / 100 * W; if (Math.abs(sx - (zl + zw / 2)) < zw * 0.25) document.querySelector('.tm-btn').click(); }, 8); return () => clearInterval(iv); },
  maze: () => {
    const cells = [...document.querySelector('.maze').children], n = Math.round(Math.sqrt(cells.length)), wall = (i, c) => cells[i].classList.contains(c);
    const prev = new Map([[0, -1]]), q = [0];
    while (q.length) { const i = q.shift(), x = i % n; const nb = []; if (!wall(i, 'wt') && i >= n) nb.push([i - n, 'up']); if (!wall(i, 'wr') && x < n - 1) nb.push([i + 1, 'right']); if (!wall(i, 'wb') && i < n * n - n) nb.push([i + n, 'down']); if (!wall(i, 'wl') && x > 0) nb.push([i - 1, 'left']); for (const [j, d] of nb) if (!prev.has(j)) { prev.set(j, [i, d]); q.push(j); } }
    const path = []; for (let c = n * n - 1; c !== 0; c = prev.get(c)[0]) path.push(prev.get(c)[1]); path.reverse();
    path.forEach((d) => document.querySelector('.dpad-' + d).click()); return () => {};
  },
  hangman: () => { const w = window.__word; [...new Set(w)].forEach((ch) => [...document.querySelectorAll('.hm-keys button')].find((k) => k.textContent === ch)?.click()); return () => {}; },
  stack: () => { const iv = setInterval(() => { const arena = document.querySelector('.stack-arena'); if (!arena) return; const bl = [...arena.querySelectorAll('.gift-blk')]; if (bl.length < 2) return; const cur = bl[bl.length - 1], prev = bl[bl.length - 2]; if (Math.abs(parseFloat(cur.style.left) - parseFloat(prev.style.left)) < 0.8) document.querySelector('.tm-btn').click(); }, 4); return () => clearInterval(iv); },
  runner: () => { const iv = setInterval(() => { const a = document.querySelector('.run-arena'); if (!a) return; for (const o of a.querySelectorAll('.run-obs')) { const m = /translateX\(([-\d.]+)px/.exec(o.style.transform); if (!m) continue; const d = parseFloat(m[1]) - 46; if (d > 20 && d < 100) { document.querySelector('.tm-btn').click(); break; } } }, 10); return () => clearInterval(iv); },
  whack: () => { const iv = setInterval(() => { document.querySelectorAll('.hole.up').forEach((h) => { if (h.textContent === '⛄' && !h.hit) h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); }, 40); return () => clearInterval(iv); },
  catch: () => { const iv = setInterval(() => { document.querySelectorAll('.flake').forEach((f) => { if (f.textContent !== '🪨') f.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }); }, 60); return () => clearInterval(iv); },
};
