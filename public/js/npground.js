// Boden am Nordpol: Schneestruktur für die weite Fläche, gemalte Wege (Pflaster unter festgetretenem Schnee, Fußspuren, Schlittenspuren,
// verzierter Platz um den Pfahl) und Randschmuck (Schneewälle, Zuckerstangen, kleine Tannen). Koordinaten lokal wie in northpole.js.
// Alles fest aus einem eigenen Zufall (verrutscht nichts); der Randschmuck hat keine Kollision (flach bzw. abseits der Wege).
import * as THREE from 'three';
import { sparkle, powder } from './detail.js';
import { heapField, tierGeo, tierSnow } from './geom.js';

const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const texOf = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// weicher Tupfer
function dab(g, x, y, r, col, a) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

// kachelbare Schneestruktur (fast weiß, wird mit der Bodenfarbe multipliziert): Verwehungen, Dellen, Körner
export function snowTexture(rep) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), rnd = seeded(91);
  g.fillStyle = '#f1f3f8'; g.fillRect(0, 0, S, S);
  const wrap = (x, y, r, draw) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) draw(x + dx, y + dy); };
  for (let i = 0; i < 90; i++) { const x = rnd() * S, y = rnd() * S, r = 22 + rnd() * 60, up = rnd() < 0.5; wrap(x, y, r, (px, py) => dab(g, px, py, r, up ? '255,255,255' : '170,188,225', up ? 0.5 : 0.22)); }
  for (let i = 0; i < 260; i++) { const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 6; wrap(x, y, r + 3, (px, py) => { dab(g, px, py, r, '140,160,205', 0.3); dab(g, px - r * 0.35, py - r * 0.4, r * 0.8, '255,255,255', 0.75); }); }
  for (let i = 0; i < 3500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(150,170,215,.28)' : 'rgba(255,255,255,.9)'; g.fillRect(rnd() * S, rnd() * S, 1.5, 1.5); }
  const t = texOf(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  return t;
}

const AREA = { x0: -44, x1: 48, z0: -30, z1: 41 }, PX = 24;   // gemalter Bereich, Bildpunkte je Meter
const PLAZA = 13.5;
// Wege: [Breite, Pflaster?, Punkte …]
const PATHS = [
  [4.4, true, [0, 40], [0, 26], [0, 12]],
  [4.6, true, [0, -12], [0, -20]],
  [1.9, false, [0, 17], [4, 18.6], [8.6, 17.6]],                 // Postamt
  [1.3, false, [0, 20], [-4, 18.6], [-6, 19]],                   // Häuser am Weg
  [1.3, false, [0, 24], [3.4, 23], [5.4, 23.4]],
  [1.8, false, [-10, 9], [-17, 13], [-26.4, 14.8]],
  [1.5, false, [-17, 13], [-21.5, 17.5], [-26.5, 21], [-33, 22.2], [-40, 23]],   // zur Husky-Station
  [1.8, false, [10.5, 9], [20, 13], [30.4, 14.8]],
  [2.4, true, [12.6, -3], [16.5, -5], [19, -6]],                 // zum Schlitten
  [2.0, false, [-12, -5], [-14.5, -3.5], [-16, -2]],             // zum Baum
  [1.7, false, [-10, -9], [-11.6, -10.6], [-13.3, -12.2]],       // zum Rutschenkasten
  [1.6, false, [-7.6, -8.6], [-8.8, -9.8], [-9.6, -11]],         // zum Korblift
  [1.8, false, [19, -6], [22, -11], [23.6, -13.4]],              // zur Krippe
  [1.6, false, [13, 1], [24, 0], [33, 3], [37.6, 4.6]],          // zu Grantelbart
];

function smoothPath(pts) {   // Punkte entlang eines weichen Zugs, etwa alle 25 cm
  const cur = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), n = Math.ceil(cur.getLength() * 4);
  return cur.getSpacedPoints(n);
}

function paintGround() {
  const W = (AREA.x1 - AREA.x0) * PX, H = (AREA.z1 - AREA.z0) * PX, c = canvas(W, H), g = c.getContext('2d'), rnd = seeded(2512);
  const X = (x) => (x - AREA.x0) * PX, Y = (z) => (z - AREA.z0) * PX;
  const lines = PATHS.map(([w, stone, ...p]) => ({ w, stone, pts: smoothPath(p) }));
  // 1) weicher, ausgefranster Rand: bläulicher Schatten um jeden Weg und den Platz
  for (const l of lines) for (const p of l.pts) dab(g, X(p.x) + (rnd() - 0.5) * 8, Y(p.z) + (rnd() - 0.5) * 8, (l.w / 2 + 0.75) * PX, '92,116,172', 0.13);
  dab(g, X(0), Y(0), (PLAZA + 1.4) * PX, '92,116,172', 0.2);
  // 2) festgetretener Schnee
  g.lineCap = g.lineJoin = 'round';
  const stroke = (l, w, col) => { g.strokeStyle = col; g.lineWidth = w * PX; g.beginPath(); l.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p.x), Y(p.z))); g.stroke(); };
  for (const l of lines) { stroke(l, l.w + 0.25, 'rgba(150,170,214,.85)'); stroke(l, l.w - 0.15, '#bccbea'); }
  g.fillStyle = '#bccbea'; g.beginPath(); g.arc(X(0), Y(0), PLAZA * PX, 0, 7); g.fill();
  // 3) Pflaster, das durch den Schnee schaut
  const cobble = (x, z, r, a) => {   // unregelmäßiger Pflasterstein mit Schneerand
    if (rnd() < 0.16) return;   // unter dem Schnee verschwunden
    const n = 5 + ((rnd() * 3) | 0), t0 = rnd() * 6, q = Array.from({ length: n }, (_, k) => { const t = t0 + (k + (rnd() - 0.5) * 0.5) / n * Math.PI * 2, rr = r * (0.85 + rnd() * 0.45) * PX; return [Math.cos(t) * rr, Math.sin(t) * rr]; });
    const poly = (dx, dy, col) => { g.fillStyle = col; g.beginPath(); q.forEach(([px, py], k) => g[k ? 'lineTo' : 'moveTo'](X(x) + px + dx, Y(z) + py + dy)); g.closePath(); g.fill(); };
    poly(-1.5, -2, `rgba(238,244,255,${a * 1.1})`);
    poly(0, 0, `rgba(${[112, 122, 134][(rnd() * 3) | 0]},${128 + ((rnd() * 22) | 0)},166,${a * (0.55 + rnd() * 0.45)})`);
  };
  for (const l of lines) {
    if (!l.stone) continue;
    for (let i = 0; i < l.pts.length - 1; i += 2) {
      const p = l.pts[i], q = l.pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, n = Math.floor((l.w - 0.5) / 0.46);
      for (let k = 0; k <= n; k++) { const s = (k - n / 2) * 0.46 + ((i / 2) % 2) * 0.2; if (Math.abs(s) < l.w / 2 - 0.2) cobble(p.x + nx * s + (rnd() - 0.5) * 0.08, p.z + nz * s + (rnd() - 0.5) * 0.08, 0.2 + rnd() * 0.04, 0.34 + rnd() * 0.26); }
    }
  }
  // 4) Platz: Steinringe und Schneeflocken (Zuckerstangen-Band und Kompassstern sind scharfkantige Geometrie, siehe plazaInlay)
  for (let r = 2.9; r < PLAZA - 1.1; r += 0.52) { const n = Math.floor(2 * Math.PI * r / 0.56); for (let k = 0; k < n; k++) { const a = (k + rnd() * 0.3) / n * Math.PI * 2; cobble(Math.cos(a) * r, Math.sin(a) * r, 0.21, 0.24 + rnd() * 0.24); } }
  for (let k = 0; k < 12; k++) { const t = (k + 0.5) / 12 * Math.PI * 2, x = X(Math.cos(t) * 9.6), y = Y(Math.sin(t) * 9.6); g.strokeStyle = 'rgba(245,248,255,.85)'; g.lineWidth = 0.09 * PX; for (let i = 0; i < 6; i++) { const u = i / 6 * Math.PI * 2, dx = Math.cos(u) * 0.75 * PX, dy = Math.sin(u) * 0.75 * PX; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.moveTo(x + dx * 0.55, y + dy * 0.55); g.lineTo(x + dx * 0.55 + Math.cos(u + 0.8) * 0.22 * PX, y + dy * 0.55 + Math.sin(u + 0.8) * 0.22 * PX); g.moveTo(x + dx * 0.55, y + dy * 0.55); g.lineTo(x + dx * 0.55 + Math.cos(u - 0.8) * 0.22 * PX, y + dy * 0.55 + Math.sin(u - 0.8) * 0.22 * PX); g.stroke(); } }
  // 5) darüber lockerer Schnee in Flecken
  for (let i = 0; i < 1500; i++) {
    const l = lines[(rnd() * lines.length) | 0], p = rnd() < 0.55 ? l.pts[(rnd() * l.pts.length) | 0] : { x: Math.cos(i) * Math.sqrt(rnd()) * PLAZA, z: Math.sin(i) * Math.sqrt(rnd()) * PLAZA };
    dab(g, X(p.x + (rnd() - 0.5) * 2), Y(p.z + (rnd() - 0.5) * 2), (0.15 + rnd() * 0.55) * PX, '236,242,255', 0.28 + rnd() * 0.3);
  }
  // 6) Fußspuren (auch kleine Wichtelfüße), Schlittenkufen und Rentierhufe
  const print = (x, z, a, s) => { g.save(); g.translate(X(x), Y(z)); g.rotate(a); g.fillStyle = 'rgba(78,100,156,.42)'; g.beginPath(); g.ellipse(0, 0, 0.14 * s * PX, 0.075 * s * PX, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(245,250,255,.55)'; g.beginPath(); g.ellipse(0, 0.055 * s * PX, 0.12 * s * PX, 0.025 * s * PX, 0, 0, 7); g.fill(); g.restore(); };
  const walk = (pts, off, s) => { for (let i = 2, k = 0; i < pts.length - 2; i += s < 1 ? 1 : 2, k++) { const p = pts[i], q = pts[i + 1], a = Math.atan2(q.z - p.z, q.x - p.x), side = (k % 2 ? 1 : -1) * 0.13 * s + off; print(p.x - Math.sin(a) * side, p.z + Math.cos(a) * side, a + (rnd() - 0.5) * 0.2, s); } };
  for (const l of lines) { const m = Math.min(0.8, l.w / 2 - 0.35); walk(l.pts, (rnd() - 0.5) * m, 1); walk(l.pts.slice().reverse(), (rnd() - 0.5) * m * 2, 0.7); }
  for (const loop of [[[-10, 4], [-4, 8.6], [5, 8], [9, 3], [8.4, -6]], [[-3, -9], [-9, -4], [-11, 2]], [[-14, 24], [-9, 27], [-3, 27.5]], [[18, 24], [11, 28], [3, 30]]]) walk(smoothPath(loop), 0, 0.7);
  const sled = smoothPath([[30, -4], [19, -4.4], [11, -9], [1, -10.4], [-9, -6], [-10.6, 3], [-6, 10], [-1, 14], [0.6, 26], [-1, 39]]);
  for (const off of [-0.55, 0.55]) {
    const q = sled.map((p, i) => { const n = sled[Math.min(sled.length - 1, i + 1)], m = sled[Math.max(0, i - 1)], dx = n.x - m.x, dz = n.z - m.z, L = Math.hypot(dx, dz) || 1; return { x: p.x - dz / L * off, z: p.z + dx / L * off }; });
    stroke({ pts: q }, 0.17, 'rgba(84,108,166,.34)'); stroke({ pts: q.map((p) => ({ x: p.x + 0.07, z: p.z + 0.07 })) }, 0.06, 'rgba(244,248,255,.6)');
  }
  for (let i = 6; i < sled.length - 6; i += 5) { const p = sled[i]; print(p.x + (rnd() - 0.5) * 0.5, p.z + (rnd() - 0.5) * 0.3, rnd() * 6, 0.75); }
  // 7) Glitzerkörner
  for (let i = 0; i < 9000; i++) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = rnd() < 0.6 ? 'rgba(255,255,255,.75)' : 'rgba(92,116,176,.3)'; g.fillRect(rnd() * W, rnd() * H, 2, 2); }
  g.globalCompositeOperation = 'source-over';
  return { c, lines };
}

// Einlegearbeit auf dem Platz: als Flächen gebaut, damit die Kanten auch aus der Nähe scharf bleiben (gemalt wären sie nur 24 px je Meter)
function plazaInlay(scene, OX) {
  const layer = (col, level, opacity = 0.92) => new THREE.MeshLambertMaterial({ color: col, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 - level, polygonOffsetUnits: -1 - level });
  const add = (geo, mat, level) => { const m = new THREE.Mesh(geo, mat); m.position.set(OX, 0.013 + level * 0.001, 0); m.renderOrder = level * 0.1; scene.add(m); };
  const ring = (r, w, from = 0, len = Math.PI * 2) => new THREE.RingGeometry(r - w / 2, r + w / 2, Math.max(3, Math.ceil(len * r * 6)), 1, from, len).rotateX(-Math.PI / 2);
  const white = layer(0xe6ebfa, 1), red = layer(0xb23646, 2), gold = layer(0xd9a63a, 3), goldDark = layer(0xa87a2c, 3), blue = layer(0x4a64a6, 1, 0.75), pale = layer(0x98aee2, 1, 0.8);
  for (const [r, w] of [[PLAZA - 0.6, 0.55], [6.6, 0.42]]) {
    add(ring(r, w), white, 1);
    const n = Math.floor(r * 5.2);
    for (let k = 0; k < n; k += 2) add(ring(r, w, k / n * Math.PI * 2, 0.9 / n * Math.PI * 2), red, 2);
    add(ring(r - w / 2, 0.06), gold, 3); add(ring(r + w / 2, 0.06), gold, 3);
  }
  const star = (n, ro, ri, turn, a, b, level) => {   // jede Zacke aus zwei Hälften, hell und dunkel
    for (const [s, mat] of [[-1, a], [1, b]]) {
      const pos = [];
      for (let k = 0; k < n; k++) { const t = turn + k / n * Math.PI * 2, u = t + s * Math.PI / n; pos.push(0, 0, 0, Math.cos(t) * ro, 0, Math.sin(t) * ro, Math.cos(u) * ri, 0, Math.sin(u) * ri); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); add(g, mat, level);
    }
  };
  star(8, 4.6, 1.7, Math.PI / 8, blue, pale, 1);
  star(8, 5.9, 1.9, 0, gold, goldDark, 3);
  add(ring(2.5, 0.16), gold, 4);
}

export function buildNpGround({ scene, OX, CIRC, houses, runway }) {
  const rnd = seeded(612), lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const { c, lines } = paintGround();
  const w = AREA.x1 - AREA.x0, d = AREA.z1 - AREA.z0;
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), sparkle(lam(0xffffff, { map: texOf(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { scale: 14, density: 0.04 }));
  art.position.set(OX + AREA.x0 + w / 2, 0.012, AREA.z0 + d / 2); art.renderOrder = -1; scene.add(art);
  plazaInlay(scene, OX);

  const inst = (geo, mat, list, m = new THREE.InstancedMesh(geo, mat, list.length)) => {   // list: [x, y, z, sx, sy, sz, ry]
    const o = new THREE.Object3D();
    list.forEach(([x, y, z, sx, sy, sz, ry = 0], i) => { o.position.set(OX + x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(0, ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.computeBoundingSphere(); scene.add(m); return m;
  };
  const near = (x, z, pad) => lines.some((l) => l.pts.some((p) => Math.hypot(p.x - x, p.z - z) < l.w / 2 + pad)) || Math.hypot(x, z) < PLAZA - 0.3;
  const taken = (x, z, pad) => CIRC.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r + pad);

  // Schneewälle an Wegen und Platz: flache, unregelmäßige Haufen
  const banks = [];
  const bank = (x, z, s) => { if (!taken(x, z, 0.1)) banks.push([x, -0.015, z, 2.1 * s * (1 + rnd() * 0.5), 1.5 * s * (0.26 + rnd() * 0.16), 1.8 * s * (0.8 + rnd() * 0.4), rnd() * 6]); };
  for (const l of lines) for (let i = 1; i < l.pts.length - 1; i += 2) for (const s of [-1, 1]) {
    const p = l.pts[i], q = l.pts[i + 1], a = Math.atan2(q.z - p.z, q.x - p.x), off = s * (l.w / 2 + 0.32 + rnd() * 0.2), x = p.x - Math.sin(a) * off, z = p.z + Math.cos(a) * off;
    if (z < 39.4 && !near(x, z, -0.02) && rnd() < 0.7) bank(x, z, 0.17 + rnd() * 0.11);
  }
  for (let a = 0; a < Math.PI * 2; a += 0.037) { const r = PLAZA + 0.25 + rnd() * 0.3, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!lines.some((l) => l.pts.some((p) => Math.hypot(p.x - x, p.z - z) < l.w / 2 + 0.35))) bank(x, z, 0.19 + rnd() * 0.14); }
  // Schneewehen an den Hauswänden (die Haustür bleibt frei) und flache Wälle um die Startbahn
  const wall = (x, z, s, flat = 1) => { if (!near(x, z, -0.1)) banks.push([x, -0.015, z, 2.1 * s * (1 + rnd() * 0.5), 1.5 * s * (0.34 + rnd() * 0.2) * flat, 1.8 * s * (0.8 + rnd() * 0.4), rnd() * 6]); };
  for (const [hx, hz, ry] of houses) for (let k = 0; k < 46; k++) {
    const u = k / 46 * 4, e = u | 0, t = (u - e) * 2 - 1, [lx, lz] = [[t * 2.6, 2.35], [2.6, t * 2.3], [t * 2.6, -2.35], [-2.6, t * 2.3]][e]; if (e === 0 && Math.abs(lx) < 1.05) continue;
    wall(hx + Math.cos(ry) * lx + Math.sin(ry) * lz, hz - Math.sin(ry) * lx + Math.cos(ry) * lz, 0.24 + rnd() * 0.2);
  }
  runway.forEach(([x0, z0], i) => { const [x1, z1] = runway[(i + 1) % runway.length], n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.42); if (i === runway.length - 1) return;   // hinten offen: hier geht man zum Schlitten
    const side = z0 + z1 < 2 * runway[7][1] ? 1 : -1, L = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / L * side, nz = -(x1 - x0) / L * side;
    for (let k = 0; k < n; k++) { const t = (k + rnd()) / n, o = 0.34 + rnd() * 0.25; wall(x0 + (x1 - x0) * t + nx * o, z0 + (z1 - z0) * t + nz * o, 0.17 + rnd() * 0.12, 0.8); } });
  inst(null, null, banks, heapField(1, banks.length)).material.color.set(0xe2eafc);

  // Zuckerstangen entlang des Wegs vom Bahnsteig und um den Platz
  // Rohr-UV: u läuft längs der Stange, v einmal herum -> schräge Streifen ergeben die Spirale (Versatz = eine Periode, damit die Naht passt)
  const stripes = canvas(288, 32), sg = stripes.getContext('2d'); sg.fillStyle = '#f7f4ee'; sg.fillRect(0, 0, 288, 32); sg.fillStyle = '#cc2b38';
  for (let x = -32; x < 320; x += 32) { sg.beginPath(); sg.moveTo(x, 0); sg.lineTo(x + 15, 0); sg.lineTo(x + 47, 32); sg.lineTo(x + 32, 32); sg.fill(); }
  const cane = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.45, 0], [0, 0.8, 0], [0.07, 0.95, 0], [0.19, 0.96, 0], [0.25, 0.84, 0]].map((p) => new THREE.Vector3(...p))), 30, 0.045, 8);
  const canes = [];
  for (let z = 14.5; z < 39; z += 3) for (const s of [-1, 1]) if (!taken(s * 2.75, z, 0.45)) canes.push([s * 2.75, 0, z, 1, 1, 1, s > 0 ? Math.PI : 0]);
  for (let k = 0; k < 20; k++) { const a = (k + 0.5) / 20 * Math.PI * 2, x = Math.cos(a) * (PLAZA + 0.9), z = Math.sin(a) * (PLAZA + 0.9); if (!near(x, z, 0.3) && !taken(x, z, 0.4)) canes.push([x, 0, z, 1.1, 1.1, 1.1, -a + Math.PI]); }
  inst(cane, lam(0xffffff, { map: texOf(stripes), emissive: 0x241012 }), canes);
  inst(null, null, canes.map(([x, , z]) => [x, -0.015, z, 0.42, 0.12, 0.42, x + z]), heapField(2, canes.length));

  // kleine verschneite Tannen und Grasbüschel abseits der Wege
  const onRun = (x, z) => runway.reduce((c, [x0, z0], i) => { const [x1, z1] = runway[(i + 1) % runway.length]; return (z0 > z) !== (z1 > z) && x < (x1 - x0) * (z - z0) / (z1 - z0) + x0 ? !c : c; }, false);   // die Startbahn bleibt frei
  const firs = [], tufts = [];
  for (const [x, z] of [[-6.5, 31], [6.2, 30.5], [-11.5, 27], [12, 25.5], [-16, 17], [15.5, 33], [-19.5, 9], [17, 6], [-21, -13], [15, -17], [-12, 34], [22, 8], [-20, 31], [24, 27], [-33, 2], [31, -6], [8.5, 34.5], [-7, 13.8], [13, 12.5], [-27, -6]]) {
    if (near(x, z, 0.6) || taken(x, z, 0.7)) continue;
    for (let k = 0; k < 3; k++) {
      const px = x + (k ? (rnd() - 0.5) * 2 : 0), pz = z + (k ? (rnd() - 0.5) * 2 : 0), s = k ? 0.35 + rnd() * 0.25 : 0.75 + rnd() * 0.3;
      for (const [r, h, y] of [[0.55, 0.8, 0.5], [0.42, 0.7, 0.95], [0.28, 0.6, 1.36]]) { firs.push([px, y * s, pz, r * s, h * s, r * s, rnd()]); }
    }
  }
  inst(tierGeo(1, 1, 7, 24), lam(0x1f5c42, { emissive: 0x06140e, vertexColors: true }), firs.filter((f) => !onRun(f[0], f[2]))); inst(tierSnow(1, 1, 7, 1, 24), powder(lam(0xffffff)), firs.filter((f) => !onRun(f[0], f[2])));
  for (let i = 0; i < 900 && tufts.length < 260; i++) { const x = -36 + rnd() * 74, z = -16 + rnd() * 54; if (near(x, z, 0.5) || taken(x, z, 0.4)) continue; for (let k = 0; k < 3; k++) tufts.push([x + (rnd() - 0.5) * 0.3, 0.07, z + (rnd() - 0.5) * 0.3, 0.018, 0.12 + rnd() * 0.16, 0.018, rnd() * 6]); }
  inst(new THREE.ConeGeometry(1, 1, 4), lam(0x8d8a76, { emissive: 0x141410 }), tufts.filter((f) => !onRun(f[0], f[2])));
  // sanfte Buckel auf der freien Fläche
  const hump = [];
  for (let i = 0; i < 400 && hump.length < 90; i++) { const x = -40 + rnd() * 84, z = -20 + rnd() * 58, s = 0.7 + rnd() * 1.4; if (!near(x, z, s * 1.2) && !taken(x, z, s)) hump.push([x, -0.04, z, s * 1.4, s * 0.16, s, rnd() * 6]); }
  const dome = new THREE.RingGeometry(0.001, 1, 28, 7).rotateX(-Math.PI / 2), D = dome.attributes.position, alpha = [];   // flache Kuppe, läuft durchsichtig in den Boden aus
  for (let i = 0; i < D.count; i++) { const x = D.getX(i), z = D.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), k = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5); D.setXYZ(i, x * k, 0.45 + 0.5 * Math.cos(Math.PI * r) * (1 - 0.1 * r), z * k); alpha.push(1, 1, 1, Math.min(1, (1 - r) * 2)); }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(alpha, 4)); dome.computeVertexNormals();
  inst(dome, powder(lam(0xffffff, { vertexColors: true, transparent: true, depthWrite: false })), hump.filter((f) => !onRun(f[0], f[2])).map(([x, , ...v]) => [x, 0.02, ...v]));
}
