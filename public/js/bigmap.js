// Dorfkarte als gemalte Landkarte (Norden oben): großes Fenster im Spiel und Bild an der Wand im Häuschen.
const TAU = Math.PI * 2;
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const SERIF = 'Georgia, "Palatino Linotype", serif';

// o: { world, doors, today, pin, player, big }  ·  liefert { spots, toWorld } für Antippen
export function drawMap(g, S, o) {
  const { world, doors } = o, feat = world.features, op = world.isOpen, C = S / 2, k = S / 900, kb = k * (o.boost || 1), big = !!o.big, v = feat.village;
  // Ausschnitt: das ganze Land (Piste, Rennstrecke, Bahn …) soll innerhalb der Berge liegen
  const ext = [feat.cabin, feat.apreski, feat.herd, feat.schanze, feat.ski?.base, feat.ski?.jump, ...(feat.ski ? [...feat.ski.piste.flat(), ...(feat.ski.extra || []).flat(2)].map((q) => (Array.isArray(q) ? { x: q[0], z: q[1] } : q)) : []), ...(feat.race?.pts || []).map(([x, z]) => ({ x, z })), ...(feat.train?.pts || []).map(([x, z]) => ({ x, z })), ...(v?.loop || []).map(([x, z]) => ({ x, z })), ...doors.map((d) => world.houseInfo(d.n))].filter((q) => q && Number.isFinite(q.x));
  ext.push({ x: -32, z: -32 }, { x: 32, z: 32 });
  const x0 = Math.min(...ext.map((q) => q.x)), x1 = Math.max(...ext.map((q) => q.x)), z0 = Math.min(...ext.map((q) => q.z)), z1 = Math.max(...ext.map((q) => q.z));
  const RA = Math.max(x1 - x0, z1 - z0) / 2 / 0.7, cxA = (x0 + x1) / 2, czA = (z0 + z1) / 2, vw = o.view || { cx: cxA, cz: czA, R: RA }, cx = vw.cx, cz = vw.cz, R = vw.R, sc = S / (2 * R), scA = S / (2 * RA), ms = sc / scA;
  const M = (px, py) => P(cxA + (px - C) / scA, czA + (py - C) / scA);   // Bild der „ganzen Karte“ (Land, Berge) in die aktuelle Ansicht
  const P = (x, z) => [C + (x - cx) * sc, C + (z - cz) * sc];
  const poly = (pts, close) => { g.beginPath(); pts.forEach(([x, z], i) => { const [px, pz] = P(x, z); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); if (close) g.closePath(); };
  const road = (pts, close, col, w, edge = 'rgba(160,125,75,.55)') => { poly(pts, close); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = edge; g.lineWidth = w + 3 * k; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.lineCap = 'butt'; };
  const halo = (txt, x, y, size, col = '#4a2f14', weight = 'bold') => { if (!big) return; g.font = weight + ' ' + size * kb + 'px ' + SERIF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 4 * kb; g.strokeStyle = '#fffaf0e6'; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); };
  const sign = (x, z, fill, icon, label, r = 13) => { const [px, pz] = P(x, z); const gl = g.createRadialGradient(px, pz, 0, px, pz, r * 1.25 * kb); gl.addColorStop(0, 'rgba(255,255,255,.92)'); gl.addColorStop(0.55, 'rgba(255,255,255,.7)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(px, pz, r * 1.25 * kb, 0, TAU); g.fill(); g.font = r * 1.65 * kb + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fill; g.fillText(icon, px, pz + kb); if (label && Math.hypot(x, z) > 32) halo(label, px, pz + (r + 11) * kb, 15); };
  const tree = (px, pz, s, snow = true) => {   // weiche, tief verschneite Tanne
    g.fillStyle = 'rgba(90,110,160,.16)'; g.beginPath(); g.ellipse(px + s, pz + 3.6 * s, 3.2 * s, 1.2 * s, 0, 0, TAU); g.fill();
    g.fillStyle = '#7a5a3c'; g.fillRect(px - 0.7 * s, pz + 2 * s, 1.4 * s, 1.5 * s); g.lineJoin = 'round';
    for (const [dy, w, c] of [[1.5, 3.9, '#5f9c80'], [-0.2, 3.1, '#6aa98b'], [-1.8, 2.2, '#78b698']]) { const y = pz + dy * s, hw = w * s * 0.6; g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 0.9 * s; g.beginPath(); g.moveTo(px, y - 2.2 * s); g.lineTo(px + hw, y + 1.1 * s); g.lineTo(px - hw, y + 1.1 * s); g.closePath(); g.fill(); g.stroke();
      if (snow) { g.fillStyle = 'rgba(255,255,255,.93)'; g.beginPath(); g.moveTo(px, y - 2.5 * s); g.lineTo(px + hw * 0.78, y + 0.2 * s); g.quadraticCurveTo(px + hw * 0.3, y + 0.75 * s, px, y + 0.1 * s); g.quadraticCurveTo(px - hw * 0.3, y + 0.75 * s, px - hw * 0.78, y + 0.2 * s); g.closePath(); g.fill(); } } };
  const spots = [];

  g.clearRect(0, 0, S, S);
  // ---- Papier
  { const gr = g.createRadialGradient(C, C, S * 0.2, C, C, S * 0.75); gr.addColorStop(0, '#f1e4c0'); gr.addColorStop(1, '#cfb383'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const r = rng(7); g.fillStyle = 'rgba(110,80,35,.07)'; for (let i = 0; i < (big ? 700 : 150); i++) { g.beginPath(); g.arc(r() * S, r() * S, (0.6 + r() * 1.6) * k, 0, TAU); g.fill(); } }
  // ---- Land: Schneefläche mit unregelmäßigem Rand
  const edge = (a) => 0.8 * C * (1 + 0.035 * Math.sin(3 * a + 1) + 0.025 * Math.sin(5 * a + 2) + 0.015 * Math.sin(11 * a));
  const blob = (grow = 0) => { g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU, rr = edge(a) + grow, [x, y] = M(C + Math.cos(a) * rr, C + Math.sin(a) * rr); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  blob(); g.shadowColor = 'rgba(110,85,50,.4)'; g.shadowBlur = 28 * k; g.shadowOffsetY = 7 * k; g.fillStyle = '#eef4fb'; g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  blob(); { const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#fdfeff'); gr.addColorStop(1, '#e1ecf9'); g.fillStyle = gr; g.fill(); } g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 7 * k; g.stroke();
  g.save(); blob(); g.clip();
  { const r = rng(21); g.strokeStyle = 'rgba(150,180,220,.35)'; g.lineWidth = 2 * k; g.lineCap = 'round'; for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S, l = (14 + r() * 26) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 6 * k, x + l, y); g.stroke(); } g.lineCap = 'butt'; }
  // ---- Relief: Höhen aus dem Gelände selbst (Berge, Kämme, Pistenmulden ergeben sich daraus), Schummerung mit Licht von links oben
  if (world.heightAt) { const T = reliefOf(world, cxA, czA, RA); if (T) { const [rx, rz] = P(cxA - RA, czA - RA), rw = 2 * RA * sc; g.save(); g.globalAlpha = 0.95; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(T, rx, rz, rw, rw); g.restore(); } }
  // ---- Gewässer
  for (const fp of [feat.pond, feat.rink].filter(Boolean)) { const [a, b] = P(fp.x0, fp.z0), [c, d] = P(fp.x1, fp.z1); g.lineCap = 'round'; for (const [w, col] of [[fp.r * 2 * sc + 10 * k, '#ffffff'], [fp.r * 2 * sc, '#86bfe8'], [fp.r * 1.2 * sc, '#a6d3f2']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } g.lineCap = 'butt'; }
  if (big) for (const fp of [feat.pond, feat.rink].filter(Boolean)) for (const [t, o2] of [[0.15, -0.4], [0.4, 0.5], [0.62, -0.2], [0.85, 0.35]]) { const [x, z] = P(fp.x0 + (fp.x1 - fp.x0) * t + o2 * fp.r * 0.7, fp.z0 + (fp.z1 - fp.z0) * t - o2 * fp.r * 0.4), s2 = (4 + t * 3) * k; g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.moveTo(x, z - s2); g.quadraticCurveTo(x, z, x + s2, z); g.quadraticCurveTo(x, z, x, z + s2); g.quadraticCurveTo(x, z, x - s2, z); g.quadraticCurveTo(x, z, x, z - s2); g.fill(); }   // Eisglitzern
  // ---- Wege, Plätze, Strecken
  g.fillStyle = '#ecdcb6'; g.strokeStyle = '#b89a62'; g.lineWidth = 3 * k; for (const r of [27, 16.9, 8.6]) { const [ox, oz] = P(0, 0); g.beginPath(); g.arc(ox, oz, r * sc, 0, TAU); if (r === 27) { g.fillStyle = 'rgba(236,220,182,.45)'; g.fill(); } g.setLineDash(r === 27 ? [] : [3 * k, 6 * k]); g.stroke(); g.setLineDash([]); }
  if (feat.ways) for (const w of feat.ways) road(w.map((q) => [q.x, q.z]), false, '#e6cf9d', 6 * k);
  if (v?.loop) { poly(v.loop, true); g.lineCap = 'round'; g.strokeStyle = 'rgba(115,155,215,.6)'; g.lineWidth = 3 * k; g.setLineDash([0.1, 8 * k]); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; }
  if (feat.train) { const t = feat.train; poly(t.pts, true); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(125,100,75,.28)'; g.lineWidth = 9 * k; g.stroke(); g.strokeStyle = 'rgba(110,90,72,.75)'; g.lineWidth = 2.6 * k; g.stroke(); g.strokeStyle = 'rgba(255,250,238,.85)'; g.lineWidth = 1.2 * k; g.setLineDash([1, 7 * k]); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; }
  if (feat.race) { poly(feat.race.pts, true); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(165,178,205,.5)'; g.lineWidth = 8 * k; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2 * k; g.setLineDash([1, 9 * k]); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; }
  if (feat.ski) { const s = feat.ski; for (const band of [s.piste, ...(s.extra || [])]) { const mid = band.map(([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), wd = band.reduce((t, [a, b]) => t + Math.hypot(a[0] - b[0], a[1] - b[1]), 0) / band.length * sc;   // weiche Piste: Mittellinie in drei Lagen, runde Enden
      poly(mid, false); g.lineCap = g.lineJoin = 'round'; for (const [m, col] of [[1.25, 'rgba(160,190,235,.12)'], [0.9, 'rgba(255,255,255,.38)']]) { g.strokeStyle = col; g.lineWidth = wd * m; g.stroke(); } g.lineCap = 'butt'; }
    const [l0x, l0z] = P(s.lift[0].x, s.lift[0].z), [l1x, l1z] = P(s.lift[1].x, s.lift[1].z); g.strokeStyle = 'rgba(90,70,55,.6)'; g.lineWidth = 1.6 * k; g.beginPath(); g.moveTo(l0x, l0z); g.lineTo(l1x, l1z); g.stroke(); g.fillStyle = 'rgba(90,70,55,.75)'; for (let i = 0; i <= 6; i++) { g.beginPath(); g.arc(l0x + (l1x - l0x) * i / 6, l0z + (l1z - l0z) * i / 6, 2.2 * k, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(232,90,60,.7)'; for (const [a, b] of s.piste.filter((_, i) => i % 4 === 0)) for (const q of [a, b]) { const [px, pz] = P(q[0], q[1]); g.beginPath(); g.arc(px, pz, 1.2 * k, 0, TAU); g.fill(); }   // Pistenstangen
    if (s.jump?.k) { poly(s.jump.k, false); g.strokeStyle = 'rgba(216,52,60,.9)'; g.lineWidth = 2.4 * k; g.stroke(); poly(s.jump.tower, false); g.lineCap = 'round'; g.strokeStyle = 'rgba(92,100,121,.9)'; g.lineWidth = 4 * k; g.stroke(); g.lineCap = 'butt'; }   // K-Punkt (rot) und Anlauf mit Turm
    if (s.gondel) { poly(s.gondel.line, false); g.strokeStyle = 'rgba(90,70,55,.6)'; g.lineWidth = 1.6 * k; g.stroke(); for (const q of [...s.gondel.line, ...s.gondel.masts]) { const [px, pz] = P(q[0], q[1]); g.fillStyle = 'rgba(90,70,55,.75)'; g.beginPath(); g.arc(px, pz, 2.2 * k, 0, TAU); g.fill(); }   // Schanzenbahn: Seil, Stützen, zwei rote Kabinen
      const [a, b] = s.gondel.line; for (const t of [0.36, 0.64]) { const [px, pz] = P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); g.fillStyle = '#b3262c'; g.strokeStyle = '#fff'; g.lineWidth = 1.2 * k; g.beginPath(); g.roundRect(px - 3.6 * k, pz - 2.8 * k, 7.2 * k, 5.6 * k, 1.6 * k); g.fill(); g.stroke(); } }
    if (s.slift) { poly(s.slift.line, false); g.strokeStyle = 'rgba(90,70,55,.6)'; g.lineWidth = 1.3 * k; g.stroke(); for (const q of [...s.slift.line, ...s.slift.masts]) { const [px, pz] = P(q[0], q[1]); g.fillStyle = 'rgba(90,70,55,.75)'; g.beginPath(); g.arc(px, pz, 1.8 * k, 0, TAU); g.fill(); } }   // Springerlift neben dem Sprunghang
    if (feat.schanze) { poly(feat.schanze.auslauf, true); g.fillStyle = '#e6eefc'; g.fill(); g.strokeStyle = '#c4262e'; g.lineWidth = 1.4 * k; g.stroke(); poly(feat.schanze.tribuene, true); g.fillStyle = '#8a5a34'; g.fill(); }   // Tribüne am Auslauf
    const mid = s.piste[Math.floor(s.piste.length / 2)], [mx, mz] = P((mid[0][0] + mid[1][0]) / 2, (mid[0][1] + mid[1][1]) / 2); halo('Skipiste', mx, mz, 17, '#1f4a9a'); halo('Sessellift', (l0x + l1x) / 2 + 36 * k, (l0z + l1z) / 2, 13, '#4a3a2a', 'italic'); if (s.gondel) { const [a, b] = s.gondel.line, [px, pz] = P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); halo('Schanzenbahn', px, pz - 15 * k, 13, '#4a3a2a', 'italic'); } if (s.slift) { const [a, b] = s.slift.line, [px, pz] = P(a[0], (a[1] + b[1]) / 2); halo('Springerlift', px + 40 * k, pz, 12, '#4a3a2a', 'italic'); } }
  // ---- Bäume: nur dort, wo nichts anderes steht
  { const avoid = [[0, 0, 33], ...doors.map((d) => { const h = world.houseInfo(d.n); return [h.x, h.z, 9]; })]; for (const f of [feat.cabin, feat.fire, feat.grove, feat.bakery, feat.curling?.house, feat.snowfight, feat.apreski, feat.herd, feat.schanze, feat.ski?.base, feat.train?.station, v?.cafe, v?.bookshop, v?.crib, ...(v?.stalls || [])]) if (f) avoid.push([f.x, f.z, 9]); if (feat.schanze) { for (const [x, z] of feat.schanze.way) avoid.push([x, z + 2, 6]); avoid.push([198, -84, 18]); for (let z = -110; z > -256; z -= 10) avoid.push([203, z + 2, 11]); }   // Laternenweg, Schanze, Auslauf und Tribüne bleiben frei (Bäume ragen nach oben)
    const pts = [feat.pond, feat.rink].filter(Boolean); const near = (x, z) => avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar) || pts.some((p) => { const dx = p.x1 - p.x0, dz = p.z1 - p.z0, t = Math.max(0, Math.min(1, ((x - p.x0) * dx + (z - p.z0) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p.x0 - dx * t, z - p.z0 - dz * t) < p.r + 4; });
    const r = rng(99), list = [], grove = (gx, gz) => { const n = 2 + Math.floor(r() * 5); for (let j = 0; j < n; j++) { const q = r() * TAU, e = r() * 6.5, x = gx + Math.cos(q) * e, z = gz + Math.sin(q) * e; if (!near(x, z) && Math.hypot(x - cxA, z - czA) < RA * 0.74) list.push([x, z]); } };   // kleine Wäldchen statt Streuung
    for (let c = 0; c < 70; c++) { const a = r() * TAU, d = Math.sqrt(r()) * RA * 0.72; grove(cxA + Math.cos(a) * d, czA + Math.sin(a) * d); }
    for (let c = 0; c < 46; c++) { const a = r() * TAU, d = 34 + r() * 40; grove(Math.cos(a) * d, Math.sin(a) * d); }   // dichter um das Dorf
    list.sort((a, b) => a[1] - b[1]); for (const [x, z] of list) { const [px, pz] = P(x, z); if (px < -30 || pz < -30 || px > S + 30 || pz > S + 30) continue; tree(px, pz, k * Math.min(2.6, 1.7 + 0.9 * ms) * (0.85 + ((x * 7 + z * 3) % 5) / 14), true); } }
  g.restore();
  // ---- Berge als weicher Kartenrand (Nebel am Fuß, kein harter Umriss)
  { const r = rng(5), peaks = []; for (const [rad, n, sz, tone] of [[0.945, 40, 1, 0], [0.87, 34, 0.85, 1]]) for (let i = 0; i < n; i++) { const a = (i + r() * 0.7) / n * TAU, rr = C * (rad + (r() - 0.5) * 0.03), [x, y] = M(C + Math.cos(a) * rr, C + Math.sin(a) * rr); peaks.push({ x, y, w: (52 + r() * 34) * k * sz * ms, h: (46 + r() * 40) * k * sz * ms, tone }); }
    peaks.sort((p, q) => p.y - q.y);
    for (const p of peaks) { if (p.x < -p.w || p.x > S + p.w || p.y < -p.h * 2 || p.y > S + p.h) continue; const bx = p.x, by = p.y + p.h * 0.18, tx = p.x + p.w * 0.06, ty = p.y - p.h * 0.82, gr = g.createLinearGradient(0, ty, 0, by); gr.addColorStop(0, p.tone ? '#e4ebf7' : '#dbe4f4'); gr.addColorStop(1, p.tone ? '#b6c4e0' : '#a4b4d6');
      g.fillStyle = gr; g.beginPath(); g.moveTo(bx - p.w / 2, by); g.quadraticCurveTo(bx - p.w * 0.18, by - p.h * 0.55, tx, ty); g.quadraticCurveTo(bx + p.w * 0.2, by - p.h * 0.55, bx + p.w / 2, by); g.closePath(); g.fill();
      g.fillStyle = 'rgba(95,115,170,.26)'; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(bx + p.w * 0.2, by - p.h * 0.55, bx + p.w / 2, by); g.lineTo(bx + p.w * 0.05, by); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(bx + p.w * 0.1, ty + p.h * 0.18, bx + p.w * 0.16, ty + p.h * 0.34); g.quadraticCurveTo(bx + p.w * 0.08, ty + p.h * 0.28, bx + p.w * 0.02, ty + p.h * 0.4); g.quadraticCurveTo(bx - p.w * 0.06, ty + p.h * 0.3, bx - p.w * 0.16, ty + p.h * 0.34); g.quadraticCurveTo(bx - p.w * 0.09, ty + p.h * 0.18, tx, ty); g.fill();
      g.save(); g.translate(bx, by); g.scale(1, 0.32); const mg = g.createRadialGradient(0, 0, 0, 0, 0, p.w * 0.75); mg.addColorStop(0, 'rgba(246,249,255,.85)'); mg.addColorStop(1, 'rgba(246,249,255,0)'); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, p.w * 0.75, 0, TAU); g.fill(); g.restore(); } }

  // ---- Mitte: Weihnachtsbaum mit Stern
  { const [ox, oz] = P(0, 0); tree(ox, oz + 2 * k, 7.5 * k, false); g.fillStyle = '#ffd84a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = (i % 2 ? 3 : 7) * k; g.lineTo(ox + Math.cos(a) * rr, oz - 33 * k + Math.sin(a) * rr); } g.closePath(); g.fill(); }
  if (feat.fire) { const [fx, fz] = P(feat.fire.x, feat.fire.z); g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(fx, fz - 8 * k); g.quadraticCurveTo(fx + 7 * k, fz, fx, fz + 5 * k); g.quadraticCurveTo(fx - 7 * k, fz, fx, fz - 8 * k); g.fill(); g.fillStyle = '#d6481f'; g.beginPath(); g.arc(fx, fz + 2 * k, 3 * k, 0, TAU); g.fill(); }
  if (feat.grove) { const [gx, gz] = P(feat.grove.x, feat.grove.z); for (const [dx, dy] of [[-9, 3], [0, -5], [9, 4]]) tree(gx + dx * k, gz + dy * k, 3.8 * k); halo('Tannenwäldchen', gx, gz + 20 * k, 13, '#245a3e', 'italic'); }
  for (const s of v?.stalls || []) { const [px, pz] = P(s.x, s.z); g.fillStyle = '#d43a3f'; g.fillRect(px - 6 * k, pz - 5 * k, 12 * k, 10 * k); g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) g.fillRect(px - 6 * k + i * 4 * k, pz - 5 * k, 2 * k, 4 * k); }
  if (feat.curling && op('curling')) { const [cx, cz] = P(feat.curling.house.x, feat.curling.house.z); for (const [r, col] of [[11.25, '#3a72d8'], [7.3, '#fff'], [3.4, '#d03038']]) { g.fillStyle = col; g.beginPath(); g.arc(cx, cz, r * k, 0, TAU); g.fill(); } halo('Eisstockbahn', cx, cz + 24 * k, 14); }
  if (feat.snowfight && op('snowfight')) sign(feat.snowfight.x, feat.snowfight.z, '#3a72d8', '❄️', 'Schneeballschlacht');
  if (feat.bakery && op('bakery')) sign(feat.bakery.x, feat.bakery.z, '#c8873c', '🍪', 'Backstube');
  if (feat.train && op('train')) sign(feat.train.station.x, feat.train.station.z, '#8e1d26', '🚂', 'Bahnhof');
  if (v?.cafe) sign(v.cafe.x, v.cafe.z, '#8a3b2a', '☕', 'Café');
  if (v?.bookshop) sign(v.bookshop.x, v.bookshop.z, '#2f5f8e', '📖', 'Buchhandlung');
  if (v?.crib && op('krippe')) sign(v.crib.x, v.crib.z, '#1d2f63', '⭐', 'Krippe');
  if (feat.ski) sign(feat.ski.base.x, feat.ski.base.z, '#2a3a6e', '⛷️', 'Skihang');
  if (feat.ski?.jump) { sign(feat.ski.jump.x, feat.ski.jump.z, '#2a3a6e', '🎿', 'Skisprung'); }
  if (feat.schanze) sign(feat.schanze.platz.x - 6, feat.schanze.platz.z, '#444b5c', '🏍️', 'Zuschauer', 9);
  if (feat.glacier) sign(feat.glacier.x, feat.glacier.z, '#1d4a72', '🧊', 'Gletscherhöhle');
  if (feat.apreski) sign(feat.apreski.x, feat.apreski.z, '#7a4a2a', '🎉', 'Berggasthof');
  if (feat.herd) sign(feat.herd.x, feat.herd.z, '#6a4a2e', '🦌', 'Rentiere');
  if (feat.race) sign(feat.race.start.x, feat.race.start.z, '#444b5c', '🏁', 'Rennstrecke');
  if (feat.pond) { const [px, pz] = P((feat.pond.x0 + feat.pond.x1) / 2, (feat.pond.z0 + feat.pond.z1) / 2); halo('Teich', px, pz, 16, '#2a5a8a', 'italic'); }

  // ---- Häuschen (Türchen): Dach nach Zustand, Nummernschild davor
  for (const d of doors) {
    const h = world.houseInfo(d.n), [x, z] = P(h.x, h.z), u = 11 * kb, roof = d.opened ? '#3fae75' : d.unlocked ? '#f0b429' : '#8b93aa', wall = d.unlocked ? '#f6ead0' : '#d8d6d0', today = d.n === o.today && !d.opened;
    if (today) { const t = (Date.now() % 1400) / 1400; g.strokeStyle = 'rgba(255,200,60,' + (0.8 - t * 0.7) + ')'; g.lineWidth = 4 * kb; g.beginPath(); g.arc(x, z, (22 + t * 16) * kb, 0, TAU); g.stroke(); }
    if (d.unlocked) { const gl = g.createRadialGradient(x, z, 2, x, z, 30 * kb); gl.addColorStop(0, 'rgba(255,205,110,.5)'); gl.addColorStop(1, 'rgba(255,205,110,0)'); g.fillStyle = gl; g.beginPath(); g.arc(x, z, 30 * kb, 0, TAU); g.fill(); }   // warmes Fensterlicht
    g.fillStyle = '#0003'; g.beginPath(); g.ellipse(x + 2 * kb, z + 11 * kb, 15 * kb, 5 * kb, 0, 0, TAU); g.fill();
    g.fillStyle = wall; g.strokeStyle = '#8a6a46'; g.lineWidth = 1.6 * kb; g.fillRect(x - u, z - 3 * kb, 2 * u, 12 * kb); g.strokeRect(x - u, z - 3 * kb, 2 * u, 12 * kb);
    g.fillStyle = roof; g.beginPath(); g.moveTo(x - u - 4 * kb, z - 3 * kb); g.lineTo(x, z - 17 * kb); g.lineTo(x + u + 4 * kb, z - 3 * kb); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - u - 4 * kb, z - 3 * kb); g.quadraticCurveTo(x - 8 * kb, z - 8 * kb, x, z - 9 * kb); g.quadraticCurveTo(x + 8 * kb, z - 8 * kb, x + u + 4 * kb, z - 3 * kb); g.quadraticCurveTo(x, z - 5 * kb, x - u - 4 * kb, z - 3 * kb); g.fill();   // Schneehaube
    g.fillStyle = '#6b4423'; g.fillRect(x - 2.5 * kb, z + 2 * kb, 5 * kb, 7 * kb);
    if (d.unlocked && big) { g.fillStyle = '#8a6a4a'; g.fillRect(x + 5 * kb, z - 16 * kb, 4 * kb, 6 * kb); for (let q = 0; q < 3; q++) { g.fillStyle = 'rgba(255,255,255,' + (0.7 - q * 0.2) + ')'; g.beginPath(); g.arc(x + 8 * kb + q * 3 * kb, z - 20 * kb - q * 6 * kb, (2.4 + q * 1.1) * kb, 0, TAU); g.fill(); } }   // Kaminrauch
    g.fillStyle = d.opened ? '#1f7a4d' : today ? '#3a2400' : '#4a5270'; g.beginPath(); g.arc(x, z + 20 * kb, 10.5 * kb, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * kb; g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold ' + 13 * kb + 'px ' + SERIF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(d.n), x, z + 20.5 * kb);
    if (!d.unlocked && big) { g.font = 9 * kb + 'px system-ui, sans-serif'; g.fillText('🔒', x + 12 * kb, z + 12 * kb); }
    spots.push({ x, z: z + 3 * kb, r: 24 * kb, door: d });
  }
  if (feat.cabin) { const [x, z] = P(feat.cabin.x, feat.cabin.z), u = 14 * kb;
    g.fillStyle = '#0003'; g.beginPath(); g.ellipse(x + 2 * kb, z + 13 * kb, 19 * kb, 6 * kb, 0, 0, TAU); g.fill();
    g.fillStyle = '#9a6a3c'; g.strokeStyle = '#4a2f14'; g.lineWidth = 2.5 * kb; g.fillRect(x - u, z - 4 * kb, 2 * u, 15 * kb); g.strokeRect(x - u, z - 4 * kb, 2 * u, 15 * kb);
    g.fillStyle = '#6a4a2e'; g.fillRect(x + 6 * kb, z - 22 * kb, 5 * kb, 10 * kb); g.strokeRect(x + 6 * kb, z - 22 * kb, 5 * kb, 10 * kb);
    g.fillStyle = '#b8402f'; g.beginPath(); g.moveTo(x - u - 5 * kb, z - 4 * kb); g.lineTo(x, z - 21 * kb); g.lineTo(x + u + 5 * kb, z - 4 * kb); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - u - 5 * kb, z - 4 * kb); g.quadraticCurveTo(x - 10 * kb, z - 11 * kb, x, z - 12 * kb); g.quadraticCurveTo(x + 10 * kb, z - 11 * kb, x + u + 5 * kb, z - 4 * kb); g.quadraticCurveTo(x, z - 7 * kb, x - u - 5 * kb, z - 4 * kb); g.fill();
    g.fillStyle = '#ffd25a'; g.fillRect(x - 3 * kb, z + 3 * kb, 6 * kb, 8 * kb); g.font = 11 * kb + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff5a6a'; g.fillText('❤', x, z - 8 * kb);
    halo('Unser Häuschen', x, z - 33 * kb, 16, '#8a2a20'); spots.push({ x, z: z - 4 * kb, r: 26 * kb, cabin: true }); }

  // ---- Punkt, Spieler
  if (o.pin) { const [px, pz] = P(o.pin.x, o.pin.z), s = kb * (big ? 1.25 : 1); g.fillStyle = '#0004'; g.beginPath(); g.ellipse(px, pz, 7 * s, 3 * s, 0, 0, TAU); g.fill(); g.fillStyle = '#e03a4a'; g.strokeStyle = '#fff'; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(px, pz); g.bezierCurveTo(px - 16 * s, pz - 14 * s, px - 11 * s, pz - 32 * s, px, pz - 32 * s); g.bezierCurveTo(px + 11 * s, pz - 32 * s, px + 16 * s, pz - 14 * s, px, pz); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px, pz - 21 * s, 4.5 * s, 0, TAU); g.fill(); }
  if (o.player) { const [px, pz] = P(o.player.x, o.player.z); g.save(); g.translate(px, pz); g.fillStyle = 'rgba(58,114,216,.25)'; g.beginPath(); g.arc(0, 0, 17 * kb, 0, TAU); g.fill(); g.rotate(-o.player.yaw); g.fillStyle = '#3a72d8'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * kb; g.beginPath(); g.moveTo(0, -14 * kb); g.lineTo(9 * kb, 10 * kb); g.lineTo(0, 5 * kb); g.lineTo(-9 * kb, 10 * kb); g.closePath(); g.fill(); g.stroke(); g.restore(); if (big) halo('Du', px, pz + 29 * kb, 13, '#1f4a9a'); }

  if (big) { const r = rng(3); for (let i = 0; i < 110; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.45 + r() * 0.45) + ')'; g.beginPath(); g.arc(r() * S, r() * S, (1.2 + r() * 2.6) * k, 0, TAU); g.fill(); }   // leise fallender Schnee
    const vg = g.createRadialGradient(C, C, S * 0.42, C, C, S * 0.74); vg.addColorStop(0, 'rgba(70,45,20,0)'); vg.addColorStop(1, 'rgba(70,45,20,.28)'); g.fillStyle = vg; g.fillRect(0, 0, S, S); }
  // ---- Rahmenwerk (nur groß): Titel, Kompassrose, Legende
  if (big) {
    g.strokeStyle = '#7a5530'; g.lineWidth = 3 * k; g.strokeRect(14 * k, 14 * k, S - 28 * k, S - 28 * k); g.lineWidth = 1.2 * k; g.strokeRect(22 * k, 22 * k, S - 44 * k, S - 44 * k);
    const tw = 330 * k, tx = C - tw / 2, ty = 34 * k; g.fillStyle = '#9b2a2a'; g.strokeStyle = '#ffd77a'; g.lineWidth = 2.5 * k; g.beginPath(); g.moveTo(tx - 22 * k, ty + 6 * k); g.lineTo(tx, ty + 6 * k); g.lineTo(tx, ty + 46 * k); g.lineTo(tx - 22 * k, ty + 46 * k); g.lineTo(tx - 8 * k, ty + 26 * k); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(tx + tw + 22 * k, ty + 6 * k); g.lineTo(tx + tw, ty + 6 * k); g.lineTo(tx + tw, ty + 46 * k); g.lineTo(tx + tw + 22 * k, ty + 46 * k); g.lineTo(tx + tw + 8 * k, ty + 26 * k); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#b8352f'; g.fillRect(tx, ty, tw, 52 * k); g.strokeRect(tx, ty, tw, 52 * k); g.font = 'bold ' + 30 * k + 'px ' + SERIF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffeab0'; g.fillText('Unser Adventsdorf', C, ty + 27 * k);
    { const cx = S - 92 * k, cz = S - 92 * k, r = 46 * k; g.save(); g.translate(cx, cz); g.fillStyle = 'rgba(255,250,235,.85)'; g.strokeStyle = '#7a5530'; g.lineWidth = 2.5 * k; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.stroke();
      for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillStyle = i === 0 ? '#c1342c' : '#4a3a2a'; g.beginPath(); g.moveTo(0, -r + 4 * k); g.lineTo(7 * k, 0); g.lineTo(-7 * k, 0); g.closePath(); g.fill(); } g.restore(); halo('N', cx, cz - r - 12 * k, 20, '#c1342c'); }
  }
  return { RA, cxA, czA, toScreen: (x, z) => P(x, z), spots, toWorld: (px, pz) => ({ x: cx + (px - C) / sc, z: cz + (pz - C) / sc }) };
}

// Runde Karte in der Ecke (Norden oben): das gemalte Kartenbild entsteht nur bei Änderungen neu, je Bild wird es bloß verschoben und bekommt Pfeil und bewegliche Zeichen
export function startMiniMap({ world, state, todayDoor, getPin, active }) {
  const cv = document.getElementById('minimap'), g = cv.getContext('2d'), S = cv.width, C = S / 2, SEE = 29, sc = C / SEE, sheet = document.createElement('canvas'), feat = world.features;   // SEE: Meter von der Mitte bis zum Rand
  let key = null, map = null;
  const paint = () => {
    const now = state.doors.map((d) => +d.unlocked + +d.opened).join('') + world.unlocks().upTo + Object.keys(feat).length; if (now === key) return; key = now;
    const o = { world, doors: state.doors }; sheet.width = sheet.height = 8; map = drawMap(sheet.getContext('2d'), 8, o);   // winzig vorweg: liefert nur die Größe des Landes (RA)
    const N = Math.round(2 * map.RA * sc); sheet.width = sheet.height = N; map = drawMap(sheet.getContext('2d'), N, { ...o, boost: 0.95 * 900 / N });
  };
  const draw = () => {
    requestAnimationFrame(draw);
    cv.hidden = !active() || world.getMode() !== 'walk'; if (cv.hidden || document.hidden || !cv.offsetWidth) return;
    paint();
    const pl = world.mapPlayer?.() || world.getPlayer(), [px, pz] = map.toScreen(pl.x, pl.z), beat = Math.sin(Date.now() / 260);
    g.save(); g.beginPath(); g.arc(C, C, C, 0, TAU); g.clip(); g.fillStyle = '#cfb383'; g.fillRect(0, 0, S, S); g.drawImage(sheet, C - px, C - pz);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const at = (q, rim, paintAt) => { let x = (q.x - pl.x) * sc, y = (q.z - pl.z) * sc; const d = Math.hypot(x, y), max = C - 20; if (d > max) { if (!rim) return; x *= max / d; y *= max / d; } paintAt(C + x, C + y, d > max); };   // rim: außerhalb am Rand als Wegweiser
    const disc = (x, y, r, fill, txt, col, size) => { g.fillStyle = fill; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke(); g.fillStyle = col; g.font = `bold ${size}px system-ui, sans-serif`; g.fillText(txt, x, y + 1); };
    const icon = (txt, size) => (x, y) => { g.font = size + 'px system-ui, sans-serif'; g.fillStyle = '#000'; g.fillText(txt, x, y); };
    const train = world.trainPos?.(); if (train) at(train, false, icon('🚂', 21));
    const lamp = world.lanternMark?.(); if (lamp?.head) at(lamp.head, false, icon('🏮', 21));
    if (feat.cabin) at(feat.cabin, true, (x, y, far) => { if (far) icon('🏡', 25)(x, y); });
    const pin = getPin(); if (pin) at(pin, true, icon('📍', 28));
    const post = world.greetMark?.(); if (post) at(post, true, (x, y) => disc(x, y, 13 + beat * 1.5, '#c2587a', '✉', '#fff', 17));
    const t = todayDoor(), door = t && state.doors.find((d) => d.n === t); if (door && !door.opened) at(world.houseInfo(t), true, (x, y) => disc(x, y, 15 + beat * 1.5, '#ffd25a', String(t), '#3a2400', 17));
    g.fillStyle = '#c1342c'; g.font = 'bold 19px ' + SERIF; g.lineWidth = 4; g.strokeStyle = '#fffaf0'; g.strokeText('N', C, 13); g.fillText('N', C, 13);
    g.translate(C, C); g.rotate(-pl.yaw); g.fillStyle = '#3a72d8'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -17); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.stroke(); g.fill(); g.restore();
  };
  draw();
}

let view = null;
export const closeBigMap = () => { const m = document.getElementById('mapview'); if (m) m.hidden = true; clearInterval(view?.timer); };
export const isMapOpen = () => { const m = document.getElementById('mapview'); return !!m && !m.hidden; };

// Fenster ohne Knöpfe: ziehen = verschieben · Mausrad / zwei Finger = zoomen · Tippen ins Freie = Punkt (nochmal = weg) · geöffnetes Häuschen oder 🏡 = hinspringen · Esc, M oder Tippen daneben = schließen
export function openBigMap({ world, state, todayDoor, getPin, setPin, goDoor, goCabin }) {
  const mv = document.getElementById('mapview'), cv = document.getElementById('bigmap'), g = cv.getContext('2d'), S = cv.width;
  let hit, drawn = null, RAll = 100; const vw = { cx: 0, cz: 0, R: 62 };   // Start: aufs Dorf gezoomt
  const paint = () => { hit = drawMap(g, S, { boost: Math.max(1, Math.min(2.6, 700 / cv.getBoundingClientRect().width)), view: vw, world, doors: state.doors, today: todayDoor(), pin: getPin(), player: world.mapPlayer?.() || world.getPlayer(), big: true }); RAll = hit.RA; };
  const px2 = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * S / r.width, y: (e.clientY - r.top) * S / r.height, f: S / r.width }; };
  const clampView = () => { vw.R = Math.max(20, Math.min(RAll, vw.R)); const lim = RAll * 0.8; vw.cx = Math.max(hit.cxA - lim, Math.min(hit.cxA + lim, vw.cx)); vw.cz = Math.max(hit.czA - lim, Math.min(hit.czA + lim, vw.cz)); };
  const zoomAt = (p, R2) => { const w = hit.toWorld(p.x, p.y); vw.R = R2; clampView(); const sc = S / (2 * vw.R); vw.cx = w.x - (p.x - S / 2) / sc; vw.cz = w.z - (p.y - S / 2) / sc; clampView(); paint(); };
  const at = (p) => ({ s: hit.spots.find((s) => Math.hypot(s.x - p.x, s.z - p.y) < s.r) });
  const canGo = (s) => s && (s.cabin || s.door.opened);
  cv.onwheel = (e) => { e.preventDefault(); zoomAt(px2(e), vw.R * Math.exp(e.deltaY * 0.0015)); };
  const ptr = new Map(); let moved = 0, pinch0 = null;
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, px2(e)); moved = 0; pinch0 = ptr.size === 2 ? { d: Math.hypot(...[...ptr.values()].reduce((a, q, i) => (i ? [q.x - a[0], q.y - a[1]] : [q.x, q.y]), [0, 0])), R: vw.R } : null; };
  cv.onpointermove = (e) => { const p = px2(e), q = ptr.get(e.pointerId);
    if (!q) { const { s } = at(p); cv.style.cursor = canGo(s) ? 'pointer' : 'grab'; return; }
    ptr.set(e.pointerId, p);
    if (ptr.size === 2 && pinch0) { const [a, c] = [...ptr.values()], d = Math.hypot(a.x - c.x, a.y - c.y) || 1; moved = 99; zoomAt({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 }, pinch0.R * pinch0.d / d); return; }
    if (ptr.size === 1) { moved += Math.hypot(p.x - q.x, p.y - q.y) / p.f; if (moved > 6) { const sc = S / (2 * vw.R); vw.cx -= (p.x - q.x) / sc; vw.cz -= (p.y - q.y) / sc; clampView(); paint(); } } };
  cv.onpointerup = cv.onpointercancel = (e) => { const p = px2(e), had = ptr.delete(e.pointerId); pinch0 = null; if (!had || moved > 6 || e.type === 'pointercancel') return;
    const { s } = at(p); if (canGo(s)) { closeBigMap(); if (s.cabin) goCabin(); else goDoor(s.door.n); return; } if (s) return;
    const pin = getPin(), ps = pin && hit.toScreen(pin.x, pin.z);
    if (ps && Math.hypot(ps[0] - p.x, ps[1] - 16 * S / 900 - p.y) < 26 * S / 900) setPin(null); else setPin(hit.toWorld(p.x, p.y)); paint(); };
  mv.onpointerdown = (e) => { if (e.target === mv) closeBigMap(); };
  document.exitPointerLock?.(); paint(); clampView(); paint(); mv.hidden = false; clearInterval(view?.timer); view = { timer: setInterval(paint, 150) };
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && isMapOpen()) closeBigMap(); });

// Geländebild der Karte: einmal je Welt aus heightAt gerechnet (N × N über das Quadrat cx ± R), weiche Schummerung plus Höhentönung; Zwischenspeicher
let _relief = null;
function reliefOf(world, cx, cz, R) {
  const key = world.heightAt && [cx, cz, R].map((v) => v.toFixed(1)).join(); if (_relief?.key === key) return _relief.cv;
  const N = 256, st = 2 * R / N, H = new Float32Array((N + 2) * (N + 2));
  for (let j = 0; j < N + 2; j++) for (let i = 0; i < N + 2; i++) H[j * (N + 2) + i] = world.heightAt(cx - R + (i - 0.5) * st, cz - R + (j - 0.5) * st);
  const M2 = N + 2, tmp = new Float32Array(H.length);   // Gelände glätten (Kleinwellen des Bodens sollen nicht als Streifen erscheinen): dreimal Kastenfilter, Radius 6
  for (let pass = 0; pass < 3; pass++) { for (const [src, dst, step, line] of [[H, tmp, 1, M2], [tmp, H, M2, 1]]) for (let j = 0; j < M2; j++) for (let i = 0; i < M2; i++) { let s = 0, n = 0; for (let d = -6; d <= 6; d++) { const ii = (step === 1 ? i : j) + d; if (ii < 0 || ii >= M2) continue; s += src[step === 1 ? j * M2 + ii : ii * M2 + i]; n++; } dst[j * M2 + i] = s / n; } }
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), im = c.createImageData(N, N), L = [-0.6, 0.7, -0.5], ln = Math.hypot(...L);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = (j + 1) * (N + 2) + i + 1, h = H[a], dx = (H[a + 1] - H[a - 1]) / (2 * st), dz = (H[a + N + 2] - H[a - N - 2]) / (2 * st), nl = Math.hypot(dx, 1, dz);
    const lit = (-dx * L[0] + L[1] - dz * L[2]) / (nl * ln);
    const dl = lit - 0.67, e = Math.min(1, Math.max(0, h) / 60), s = Math.max(-0.6, Math.min(1, dl * Math.abs(dl) / (Math.abs(dl) + 0.06) * 4.5)), o = (j * N + i) * 4;   // 0,67 = flach
    const e2 = e * e * (3 - 2 * e), base = [240 - 40 * e2, 245 - 32 * e2, 253 - 14 * e2], k = 1 + 0.3 * Math.min(0, s) + 0.07 * Math.max(0, s);
    im.data[o] = Math.min(255, base[0] * k - (s < 0 ? -s * 10 : 0)); im.data[o + 1] = Math.min(255, base[1] * k - (s < 0 ? -s * 6 : 0)); im.data[o + 2] = Math.min(255, base[2] * (s < 0 ? 1 + 0.2 * s : 1)); im.data[o + 3] = 255;
  }
  c.putImageData(im, 0, 0); _relief = { key, cv }; return cv;
}
