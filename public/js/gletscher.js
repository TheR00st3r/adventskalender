// Gletscherpfad an der Außenflanke des Ostkamms (Issue #12): Wanderweg vom Ende des Skiwegs hinauf, ein halb zugefrorener Bergbach mit Trittsteinen
// (Steinehüpfen: Felsen sind sicher, Eisschollen kippen nach gut einer Sekunde) und die begehbare Gletscherhöhle mit leuchtendem Eis und einer Eishalle am Ende.
// Plätze und Wegpunkte stehen in plaetze.js (PLAETZE.gletscher). Alles prozedural, eigene Zufallsfolge (feste Startwerte): das übrige Dorf verschiebt sich nicht.
// Höhle: glacierShape() ebnet im Gelände eine Rinne mit leicht ansteigendem Boden (die Höhe kommt wie spurShape schon beim Aufbau ins Gelände), darüber liegen
// Eisröhre (innen) und Felsmantel (außen) als Netz. Kollision: Kreise an beiden Wänden. Der Bach ist ein Band (Wasser + Eisränder) knapp über dem Boden.
import * as THREE from 'three';
import { PLAETZE } from './plaetze.js';
import { kotaWay } from './kota.js';
import { toast } from './ui.js';
import { createTrailLife, lifeKeep } from './gletscherleben.js';

const S = PLAETZE.gletscher, C = S.cave;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const cvs = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };

// ---------- Höhle: Mittellinie, Boden und Querschnitt als Funktion des Wegs t (0 Portal … 1 Ende) ----------
const dl = Math.hypot(C.dx, C.dz), FX = C.dx / dl, FZ = C.dz / dl, RX = -FZ, RZ = FX;   // Vorwärts und rechts (rechts = Vorwärts × Hoch)
const cen = (t) => { const b = C.bend * Math.sin(t * Math.PI * 2) * ss(0, 0.2, t); return { x: C.x + FX * C.len * t + RX * b, z: C.z + FZ * C.len * t + RZ * b }; };
const floorY = (y0, t) => y0 + C.rise * t;
const halfW = (t) => 2.0 + 1.7 * ss(0.7, 0.88, t);
const high = (t) => 3.0 + 1.9 * ss(0.7, 0.88, t);
const SAMP = Array.from({ length: 41 }, (_, i) => ({ t: i / 40, ...cen(i / 40) }));
function nearest(x, z) {   // nächster Punkt der Mittellinie (feiner um das beste Stück herum)
  let b = SAMP[0], d = 1e9; for (const p of SAMP) { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; b = p; } }
  let t = b.t; for (const k of [0.02, 0.005]) for (const u of [t - k, t + k]) { const c = cen(Math.max(0, Math.min(1, u))), q = Math.hypot(c.x - x, c.z - z); if (q < d) { d = q; t = Math.max(0, Math.min(1, u)); } }
  return { t, d };
}
const ABG = S.abgrund;   // Abgründe außen neben den Kehren: das größte Absenken der Kapseln gilt
function abgrund(x, z, h) {
  if (x < -70 || x > -35 || z > -120 || z < -240) return h;
  let drop = 0; for (const [ax, az, bx, bz, r, D] of ABG) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(ax + dx * t - x, az + dz * t - z) + 0.5 * Math.sin(z * 0.9 + x * 0.5) + 0.3 * Math.sin(z * 2.3 - x * 0.7 + 2); if (d < r) drop = Math.max(drop, D * (0.8 + 0.2 * Math.sin(z * 0.37)) * (1 - ss(r - 3.6, r, d))); }
  return h - drop;
}
// Trasse: Mittellinie des Weges mit gleichmäßigem Gefälle (Anker: Start, Furt, Höhle). Das Gelände wird darum eingeebnet (1-m-Raster: Abstand und Bettshöhe),
// hangseitig entsteht ein Einschnitt, talseitig ein Damm – das ergibt die Kehren mit Stützmauern. Wird beim ersten Aufruf berechnet.
let _tr = null;
function trasse() {
  if (_tr) return _tr;
  const P = ([x, z]) => ({ x, z }), A = kotaWay(S.way.map(P)), B = kotaWay(S.after.map(P)), pts = [], L = [];
  const push = (p) => { pts.push(p); L.push(pts.length > 1 ? L.at(-1) + Math.hypot(p.x - pts.at(-2).x, p.z - pts.at(-2).z) : 0); };
  for (let d = 0; d <= A.len; d += 1) push(A.at(d)); for (let d = 0; d <= B.len; d += 1) push(B.at(d));
  const Cw = kotaWay(S.top.map(P)), ptsC = []; for (let d = 0; d <= Cw.len; d += 1) ptsC.push(Cw.at(d));
  const YC = (d) => { const f = Math.min(S.topY.length - 1.001, d / 3), i = Math.floor(f); return S.topY[i] + (S.topY[i + 1] - S.topY[i]) * (f - i); };
  let lc = 0, bd = 1e9; pts.forEach((p, i) => { const q = Math.hypot(p.x - S.cross.x, p.z - S.cross.z); if (q < bd) { bd = q; lc = L[i]; } });
  // Höhe der Trasse: folgt der Rampe des Westhangs (Höhe nach z), über ±12 m geglättet, nie fallend; vor dem Hang linear vom Start
  const M = S.massiv, rampY = (z) => M.y0 + (M.y1 - M.y0) * Math.max(0, Math.min(1, (M.zN - z) / (M.zN - M.zS)));
  const iN = pts.findIndex((p) => p.z <= M.zN), lN = L[Math.max(1, iN)];
  const R = pts.map((p, i) => (i < iN ? S.y0 + (M.y0 - S.y0) * L[i] / lN : rampY(p.z))), W = 12, SM = R.map((_, i) => { let a = 0, n = 0; for (let j = Math.max(0, i - W); j <= Math.min(R.length - 1, i + W); j++) { a += R[j]; n++; } return a / n; });
  for (let i = 1; i < SM.length; i++) SM[i] = Math.max(SM[i], SM[i - 1]); const off = C.y - SM.at(-1); for (let i = 0; i < SM.length; i++) SM[i] += off * L[i] / L.at(-1);
  const PAD = 9, all = pts.concat(ptsC), X0 = Math.floor(Math.min(...all.map((p) => p.x))) - PAD, Z0 = Math.floor(Math.min(...all.map((p) => p.z))) - PAD;
  const NX = Math.ceil(Math.max(...all.map((p) => p.x))) + PAD - X0 + 1, NZ = Math.ceil(Math.max(...all.map((p) => p.z))) + PAD - Z0 + 1;
  const D = new Float32Array(NX * NZ).fill(99), H = new Float32Array(NX * NZ), Q = new Float32Array(NX * NZ).fill(-3.5);   // Q: größter Einschnitt
  for (const [list, yf, lim] of [[pts, (n, t) => SM[n - 1] + (SM[n] - SM[n - 1]) * t, -3.5], [ptsC, (n, t) => YC(n - 1 + t), -7]]) for (let n = 1; n < list.length; n++) { const p = list[n - 1], q = list[n], dx = q.x - p.x, dz = q.z - p.z, l2 = dx * dx + dz * dz || 1, ci = Math.round(p.x - X0), cj = Math.round(p.z - Z0);
    for (let j = cj - PAD; j <= cj + PAD; j++) for (let i = ci - PAD; i <= ci + PAD; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
      const t = Math.max(0, Math.min(1, ((X0 + i - p.x) * dx + (Z0 + j - p.z) * dz) / l2)), d = Math.hypot(X0 + i - p.x - dx * t, Z0 + j - p.z - dz * t), k = j * NX + i;
      if (d < D[k]) { D[k] = d; H[k] = yf(n, t); Q[k] = lim; } } }
  return (_tr = { X0, Z0, NX, NZ, D, H, Q, len: L.at(-1), lc });
}
function trail(x, z, h) {
  if (x < -135 || x > 70 || z > -25 || z < -360) return h;
  const T = trasse(), fx = x - T.X0, fz = z - T.Z0; if (fx < 0 || fz < 0 || fx >= T.NX - 1 || fz >= T.NZ - 1) return h;
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = j * T.NX + i, at = (A) => (A[a] * (1 - tx) + A[a + 1] * tx) * (1 - tz) + (A[a + T.NX] * (1 - tx) + A[a + T.NX + 1] * tx) * tz;
  const d = at(T.D); if (d >= 8) return h;
  return h + Math.max(at(T.Q), Math.min(3.5, at(T.H) - h)) * (1 - ss(2.2, 6.5, d));   // der Weg folgt dem Hang: Einschnitt in den Hang ja, aber kaum Aufschüttung (kein Damm)
}
export const trassenInfo = () => { const T = trasse(); return { len: T.len, lc: T.lc }; };
// Westhang: Rampe vom Tiefland (Nord) hinauf zur Kronenhöhe des Westkamms (Süd); der Kamm bleibt als Schirm zum Funpark
function massiv(x, z, h) {
  const M = S.massiv; if (x < M.x0 - 4 || x > M.x1 + 10 || z > M.zN + 12 || z < M.zS - 22) return h;
  const t = Math.max(0, Math.min(1, (M.zN - z) / (M.zN - M.zS))), wave = 1.4 * Math.sin(x * 0.11 + z * 0.07) * Math.sin(z * 0.13 + 1) * ss(0.05, 0.3, t);
  const tgt = M.y0 + (M.y1 - M.y0) * t + wave, w = ss(M.x0, M.x0 + 16, x) * (1 - ss(M.x1, M.x1 + 8, x)) * (1 - ss(M.zN, M.zN + 12, z));
  return h + Math.max(0, tgt - h) * w * ss(M.zS - 18, M.zS - 2, z);
}
export function glacierShape(x, z, h) {
  h = massiv(x, z, h);
  { const B = S.bridge, f = ss(12, 22, Math.hypot(x - B.x, z - B.z)); h = h + (trail(x, z, abgrund(x, z, h)) - h) * f; }   // am Gleis bleibt das Gleisbett, wie es ist
  { const P = S.pond, d = Math.hypot(x - P.x, z - P.z), R = P.r * 1.3 + 0.6; if (d < R + 2.2) h += (P.y - 0.05 - h) * (1 - ss(R, R + 2, d)); }   // Eisscheibe (bis 1,19 r) liegt ganz in der ebenen Mulde   // Mulde für den Teich
  if (x < C.x - 40 || x > C.x + 25 || z < C.z - 38 || z > C.z + 14) return h;
  const { t, d } = nearest(x, z); if (d > 20) return h;
  const roof = floorY(C.y, t) + high(t) + 2.3;   // Hügel über der Röhre: der Felsmantel soll nirgends frei im Hang stehen
  if (roof > h) h += (roof - h) * ss(0.03, 0.14, t) * (1 - ss(halfW(t) + 2.5, halfW(t) + 8, d)) * (1 - ss(-1, 2.5, x - cen(t).x));   // nur auf der Westseite (dort fällt der Hang ab)
  return h + (floorY(C.y, t) - h) * (1 - ss(halfW(t) + 0.5, halfW(t) + 4.5, d));
}

// Freizuhaltende Flächen (Höhle samt Mantel, Bach, Weg): der Wald im Skigebiet (skihang.js) und die Welt-Bäume weichen. x / z in Weltkoordinaten
const SEG = []; for (const [pts, m] of [[S.way, 2.4], [S.after, 2.4], [S.top, 2.6], [S.creek, 4.2], [[[S.wall.x - 5, S.wall.z], [S.wall.x + 5, S.wall.z - 6]], 4], [[S.creek.at(-1), [S.pond.x, S.pond.z]], 5]]) for (let i = 1; i < pts.length; i++) SEG.push([...pts[i - 1], ...pts[i], m]);
export function glacierKeep(x, z, r = 0) {
  if (x < -70 || x > 70 || z < -370 || z > -30) return false;
  if (x > C.x - 40 && z < C.z + 14) { const n = nearest(x, z); if (n.d < halfW(n.t) + 4.2 + r && (x - C.x) * FX + (z - C.z) * FZ > -5) return true; }
  if (lifeKeep(x, z, r)) return true;
  return SEG.some(([ax, az, bx, bz, m]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - x, az + dz * t - z) < m + r; });
}

// ---------- Netz der Höhle: Röhre mit halbrundem Querschnitt, um die Mittellinie gezogen ----------
function tube(y0, grow, inward, noise, rnd) {
  const M = 72, N = 24, pos = [], uv = [], idx = [];
  for (let i = 0; i <= M; i++) { const edge = i > 0 && i < M ? 1 : 0; const t = i / M, c = cen(t), hw = halfW(t) + grow, hh = high(t) + grow * 1.2, fy = floorY(y0, t);
    for (let j = 0; j <= N; j++) { const u = -1 + 2 * j / N, a = Math.sqrt(Math.max(0, 1 - u * u)), n = edge * noise * (Math.sin(t * 40 + j * 0.55) + Math.sin(t * 17 - j * 0.9 + 1) + 0.6 * Math.sin(t * 71 + j * 1.3)) * (j === 0 || j === N ? 0.3 : 1);   // weiche, langwellige Beulen statt Zacken
      pos.push(c.x + RX * u * (hw + n), fy + hh * a + n * a, c.z + RZ * u * (hw + n)); uv.push(j / N * 2, t * C.len / 4); } }
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; if (inward) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const BLOB = [0, 1, 2, 3].map((v) => { const g = new THREE.SphereGeometry(1, 14, 10), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.16 * Math.sin(2.3 * x + v * 1.7) * Math.cos(2.1 * z + v) + 0.1 * Math.sin(3.7 * y + 4.1 * x - v); P.setXYZ(i, x * k, y * k * 0.92, z * k); } g.computeVertexNormals(); return g; });
let _bi = 0; const blob = (r) => BLOB[_bi++ % 4].clone().scale(r, r, r);   // rundlicher Fels statt Würfelbrocken

function iceTex() {
  const r = seeded(31);
  return cvs(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#4fa6e0'); gr.addColorStop(0.5, '#8fd2f7'); gr.addColorStop(1, '#5ab4ea'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${200 + r() * 55 | 0},240,255,${0.08 + r() * 0.18})`; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x + (r() - 0.5) * 70, y + (r() - 0.5) * 70); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.2; for (let i = 0; i < 16; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 40; y += (r() - 0.3) * 36; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.3})`; g.beginPath(); g.arc(r() * w, r() * h, 0.8 + r() * 2.4, 0, 7); g.fill(); }   // eingefrorene Luftblasen
  }, [2, 3]);
}
function rockTex() {
  const r = seeded(77);
  return cvs(128, 128, (g, w, h) => { g.fillStyle = '#6f7684'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const v = 90 + r() * 70 | 0; g.fillStyle = `rgba(${v},${v + 4},${v + 14},0.5)`; g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 9, 0, 7); g.fill(); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(240,246,255,0.7)'; g.fillRect(r() * w, r() * h, 6 + r() * 14, 2 + r() * 3); } }, [3, 4]);
}
function waterTex() {
  const r = seeded(5);
  return cvs(64, 256, (g, w, h) => { g.fillStyle = '#1f5f8c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(150,210,245,${0.05 + r() * 0.13})`; g.lineWidth = 1 + r() * 2; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (r() - 0.5) * 10, y + 14, x + (r() - 0.5) * 10, y + 28, x, y + 30 + r() * 14); g.stroke(); } }, [1, 1]);
}

function foamTex() {
  const r = seeded(9);
  return cvs(64, 256, (g, w, h) => { for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(255,255,255,${0.2 + r() * 0.35})`; g.lineWidth = 1 + r() * 2.5; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (r() - 0.5) * 12, y + 12, x + (r() - 0.5) * 12, y + 26, x + (r() - 0.5) * 6, y + 20 + r() * 30); g.stroke(); }
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.4})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2.4, 0, 7); g.fill(); } }, [1, 1]);
}

const store = { get() { try { const o = JSON.parse(localStorage.getItem('glacier') || 'null'); if (o) return { tries: o.tries | 0, falls: o.falls | 0, best: +o.best || 0, heart: !!o.heart }; } catch { /* egal */ } return { tries: 0, falls: 0, best: 0, heart: false }; }, set(v) { try { localStorage.setItem('glacier', JSON.stringify(v)); } catch { /* egal */ } } };

export function createGlacier({ scene, player, playerBlockers, ground, clearArea, puff, hearts, audio, glowTex, keys = new Set(), joy = { x: 0 }, onThing }) {
  const rnd = seeded(1991), root = new THREE.Group(); scene.add(root);
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.25), ...o });   // etwas Eigenlicht: nachts nicht tiefschwarz
  const add = (geo, mat, x, y, z, parent = root) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const rec = store.get(); const save = () => store.set(rec);

  // ---- Wege: vom Skiweg bis zum Westufer, vom Ostufer zum Portal ----
  const cr = S.creek, cc = S.cross;
  const P = ([x, z]) => ({ x, z }), wayAll = kotaWay(S.way.map(P)), wayB = kotaWay(S.after.map(P)), wayC = kotaWay(S.top.map(P));
  // unter der Brücke läuft kein Weg weiter: der untere Weg endet vor der Rampe und geht dahinter weiter
  const BR = S.bridge, BLR = 16, cut = (d0, d1) => { const o = []; for (let d = d0; d < d1; d += 2) { const q = wayAll.at(d); o.push([q.x, q.z]); } const q = wayAll.at(d1); o.push([q.x, q.z]); return kotaWay(o.map(P)); };
  let dB = 0, bb = 1e9; for (let d = 0; d <= wayAll.len; d += 0.5) { const q = wayAll.at(d), e = Math.hypot(q.x - BR.x, q.z - BR.z); if (e < bb) { bb = e; dB = d; } }
  const wayA = cut(0, dB - BLR - 0.5), wayA2 = cut(dB + BLR + 0.5, wayAll.len);

  // ---- Bach: Mittellinie als Bogen, Breite wächst zur Furt hin (Stauteich) ----
  const cv = new THREE.CatmullRomCurve3(cr.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), N = Math.ceil(cv.getLength() / 1.2), pts = cv.getSpacedPoints(N);
  let sc = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p.x - cc.x, p.z - cc.z); if (d < bd) { bd = d; sc = i; } });
  const hw = (i) => (1.15 + 1.75 * Math.exp(-(((i - sc) * 1.2) ** 2) / 14)) * (0.1 + 0.9 * ss(0, 9, i)) * (1 - 0.5 * ss(N - 8, N, i));   // am Anfang schmal (Quelle), unten mündet er in den Teich
  const tan = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; };
  const wy = (x, z) => ground(x, z) + 0.07;
  function ribbon(inner, outer, mat, lift = 0) {   // Streifen zwischen zwei Abständen zur Mittellinie (beide Seiten), Abstände in Bruchteilen der halben Breite
    const P = [], U = [], I = [];
    for (let s = -1; s <= 1; s += 2) { const base = P.length / 3;
      for (let i = 0; i <= N; i++) { const t = tan(i), nx = -t.z * s, nz = t.x * s, w = hw(i), j = 1 + 0.08 * Math.sin(i * 1.9 + s * 3);
        for (const f of [inner, outer]) { const o = f * w * (f > 0.9 ? j : 1), x = pts[i].x + nx * o, z = pts[i].z + nz * o; P.push(x, wy(x, z) + lift, z); U.push(f === inner ? 0 : 1, i * 0.3); } }
      for (let i = 0; i < N; i++) { const a = base + i * 2; if (s > 0) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); root.add(m); return m;
  }
  const fade = (from) => { const t = cvs(64, 4, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(from, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return { transparent: true, depthWrite: false, alphaMap: t }; };   // weicher Rand statt scharfer Kante
  const waterMat = new THREE.MeshBasicMaterial({ map: waterTex(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...fade(0.55) });
  const iceMat = new THREE.MeshLambertMaterial({ map: iceTex(), color: 0xcfe0ee, emissive: 0x16304a, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  ribbon(0, 0.62, waterMat);
  const foamMat = new THREE.MeshBasicMaterial({ map: foamTex(), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); foamMat.map.repeat.set(1, 2);
  ribbon(0.02, 0.58, foamMat, 0.02);   // Schaum und Gischt, läuft schneller als das Wasser
  ribbon(0.55, 1.05, new THREE.MeshLambertMaterial({ color: 0xe9f1f8, emissive: 0x0e1c2e, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...fade(0.2) }), 0.04);   // Eisrand: matt-weißer Raureif statt blauem Teppich
  for (let i = 4; i < N; i += 3) for (const s of [-1, 1]) {   // Felsen und Schneehauben am Ufer
    const t = tan(i), x = pts[i].x - t.z * s * (hw(i) + 0.9 + rnd()), z = pts[i].z + t.x * s * (hw(i) + 0.9 + rnd()), r = 0.35 + rnd() * 0.5;
    const rk = add(blob(r), lam(0x747c8a), x, ground(x, z) + r * 0.3, z); rk.scale.y = 0.7; rk.rotation.y = rnd() * 6;
    add(new THREE.SphereGeometry(r * 0.8, 8, 5), lam(0xf2f6ff), x, ground(x, z) + r * 0.62, z).scale.set(1, 0.4, 1); clearArea?.(x, z, r + 0.2);
  }
  // Felsen mitten im Wasser (Strömung bricht sich) und Eiskristalle am Ufer
  for (let i = 3; i < N - 2; i += 3) { const t = tan(i), o = (rnd() - 0.5) * hw(i) * 1.1, x = pts[i].x - t.z * o, z = pts[i].z + t.x * o, r = 0.22 + rnd() * 0.3;
    const rk = add(blob(r), lam(0x68717f), x, wy(x, z) + r * 0.2, z); rk.scale.y = 0.75; rk.rotation.y = rnd() * 6; add(new THREE.SphereGeometry(r * 0.75, 7, 4), lam(0xf2f6ff), x, wy(x, z) + r * 0.5, z).scale.set(1, 0.35, 1);
    if (i % 2) { const f = add(new THREE.RingGeometry(r * 1.05, r * 1.6, 12).rotateX(-Math.PI / 2), foamMat, x, wy(x, z) + 0.05, z); f.material = foamMat; } }
  for (let i = 5; i < N - 1; i += 4) for (const sd of [-1, 1]) { const t = tan(i), o = sd * (hw(i) + 0.25 + rnd() * 0.3), x = pts[i].x - t.z * o, z = pts[i].z + t.x * o;
    for (let k = 0; k < 3; k++) { const h = 0.3 + rnd() * 0.55, c = add(new THREE.ConeGeometry(0.07 + rnd() * 0.05, h, 5), iceMat, x + (rnd() - 0.5) * 0.35, ground(x, z) + h / 2 - 0.02, z + (rnd() - 0.5) * 0.35); c.rotation.set((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5); } }
  for (const p of pts.map((p, i) => [p, i]).filter(([, i]) => i % 7 === 3)) clearArea?.(p[0].x, p[0].z, hw(p[1]) + 1.4);

  { // Quelle: Felsen und Eiszapfen am Anfang, am Ende ein paar Steine im Schnee
    const q = pts[0], t0 = tan(0), e = pts[N], t1 = tan(N);
    for (let k = 0; k < 7; k++) { const a = k / 6 * Math.PI - Math.PI / 2, r = 0.9 + rnd() * 0.9, d = 1.3 + rnd() * 0.8, x = q.x - t0.x * d * Math.cos(a) * 1.1 - t0.z * d * Math.sin(a) * 1.6, z = q.z - t0.z * d * Math.cos(a) * 1.1 + t0.x * d * Math.sin(a) * 1.6;
      const rk = add(blob(r), lam(0x6a7282), x, ground(x, z) + r * 0.45, z); rk.scale.y = 0.85 + rnd() * 0.5; rk.rotation.y = rnd() * 6;
      add(new THREE.SphereGeometry(r * 0.8, 8, 5), lam(0xf2f6ff), x, ground(x, z) + r * 0.95, z).scale.set(1, 0.4, 1);
      if (k % 2) { const h = 0.6 + rnd() * 0.7; add(new THREE.ConeGeometry(0.12, h, 5), iceMat, x + t0.x * r * 0.7, ground(x, z) + r * 0.7 - h / 2, z + t0.z * r * 0.7).rotation.x = Math.PI; } }
    clearArea?.(q.x, q.z, 3.4);
    { // zugefrorener Teich am Ende: Eisscheibe in der Mulde, Felsen und Schnee am Ufer
      const P = S.pond, g = new THREE.CircleGeometry(P.r, 28), pa = g.attributes.position;
      for (let k = 1; k < pa.count; k++) { const a = Math.atan2(pa.getY(k), pa.getX(k)), f = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7); pa.setXY(k, pa.getX(k) * f, pa.getY(k) * f); }
      const rim = cvs(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.86, '#fff'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }); rim.colorSpace = THREE.NoColorSpace;   // Eisscheibe läuft weich aus
      const m = add(g, new THREE.MeshLambertMaterial({ map: iceTex(), color: 0xeef4fa, emissive: 0x10263a, transparent: true, depthWrite: false, alphaMap: rim, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), P.x, P.y + 0.06, P.z); m.rotation.x = -Math.PI / 2; m.material.map.repeat.set(3, 3);
      for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + rnd() * 0.3, d = P.r * (1.12 + rnd() * 0.25), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, r = 0.3 + rnd() * 0.45;
        const rk = add(blob(r), lam(0x747c8a), x, ground(x, z) + r * 0.3, z); rk.scale.y = 0.7; rk.rotation.y = rnd() * 6;
        add(new THREE.SphereGeometry(r * 0.8, 8, 5), lam(0xf2f6ff), x, ground(x, z) + r * 0.6, z).scale.set(1, 0.4, 1); }
      clearArea?.(P.x, P.z, P.r + 2.5);
    }
  }

  // ---- Trittsteine: vier Stück quer durch den Stauteich ----
  const tc = tan(sc), nrm = { x: -tc.z, z: tc.x }, side = (x, z) => Math.sign((x - pts[sc].x) * nrm.x + (z - pts[sc].z) * nrm.z);
  const westSign = side(S.way.at(-1)[0], S.way.at(-1)[1]);   // auf dieser Seite kommt man an
  const rockG = blob(1), floeG = new THREE.CylinderGeometry(1, 0.92, 0.18, 14), rockM = lam(0x7c8592), capM = lam(0xf4f8ff), floeC = new THREE.Color(0xe6f4ff), warnC = new THREE.Color(0xff8a78);
  const stones = [[-2.8, 'rock', 0.55], [-0.95, 'floe', 0.62], [0.95, 'rock', 0.55], [2.8, 'floe', 0.62]].map(([u, kind, r], i) => {
    const x = pts[sc].x + nrm.x * u * westSign + tc.x * (i % 2 ? 0.3 : -0.3), z = pts[sc].z + nrm.z * u * westSign + tc.z * (i % 2 ? 0.3 : -0.3), y = wy(x, z), g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
    if (kind === 'rock') { const m = add(rockG, rockM, 0, 0.05, 0, g); m.scale.set(r, 0.3, r); m.rotation.y = rnd() * 6; add(new THREE.SphereGeometry(r * 0.82, 10, 5), capM, 0, 0.27, 0, g).scale.set(1, 0.22, 1); }
    else add(floeG, new THREE.MeshLambertMaterial({ color: 0xe6f4ff, emissive: 0x2d5878 }), 0, 0.12, 0, g).scale.set(r, 1, r);
    return { x, z, bx: x, bz: z, ph: i * 1.7, y, r, kind, g, top: kind === 'rock' ? 0.34 : 0.22, stand: 0, sink: 0, down: 0 };
  });
  { const f = pts[sc]; for (const sd of [-1, 1]) { const x = f.x + nrm.x * sd * (hw(sc) + 1.2), z = f.z + nrm.z * sd * (hw(sc) + 1.2); clearArea?.(x, z, 1.4); } }

  // ---- Höhle ----
  const y0 = C.y;   // Boden am Portal (die Rinne formt glacierShape)
  const ice = new THREE.MeshPhongMaterial({ map: iceTex(), color: 0xbfe6ff, emissive: 0x174f86, emissiveIntensity: 0.9, shininess: 90, specular: 0x9fd6ff });
  const rock = new THREE.MeshLambertMaterial({ map: rockTex(), color: 0xe4ebf6, emissive: 0x2c3f60 });
  const cave = new THREE.Group(); root.add(cave);
  add(tube(y0, 0, true, 0.1, rnd), ice, 0, 0, 0, cave);
  add(tube(y0, 1.2, false, 0.3, rnd), rock, 0, 0, 0, cave);
  { const p0 = cen(0), M = 16, pos = [], idx = []; const inn = tube(y0, 0, true, 0, rnd).attributes.position, out = tube(y0, 1.2, false, 0, rnd).attributes.position;   // Portalrahmen: Ring zwischen Eis und Fels
    for (let j = 0; j <= M; j++) pos.push(inn.getX(j), inn.getY(j), inn.getZ(j), out.getX(j), out.getY(j), out.getZ(j));
    for (let j = 0; j < M; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); add(g, new THREE.MeshLambertMaterial({ color: 0x8a92a0, side: THREE.DoubleSide }), 0, 0, 0, cave); void p0; }
  { const e = cen(1), n = 16, pos = [e.x, floorY(y0, 1) + high(1) * 0.5, e.z], idx = [], g = tube(y0, 0, true, 0, rnd).attributes.position, last = 36 * 17;   // Abschlusswand
    for (let j = 0; j <= 16; j++) pos.push(g.getX(last + j), g.getY(last + j), g.getZ(last + j));
    for (let j = 1; j <= n; j++) idx.push(0, j, j + 1);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals(); add(cg, new THREE.MeshPhongMaterial({ color: 0x9fdcff, emissive: 0x1b5a96, side: THREE.DoubleSide, shininess: 80 }), 0, 0, 0, cave); }
  // Eisboden: folgt dem gerenderten Gelände (ground), damit nichts durchschaut
  { const M = 72, K = 6, P = [], I = []; for (let i = 0; i <= M; i++) { const t = i / M, c = cen(t), w = halfW(t) + 1.0; for (let k = 0; k <= K; k++) { const o = (-1 + 2 * k / K) * w, x = c.x + RX * o, z = c.z + RZ * o; P.push(x, ground(x, z) + 0.06, z); }
      if (i < M) for (let k = 0; k < K; k++) { const q = i * (K + 1) + k, r = q + K + 1; I.push(q, r, q + 1, q + 1, r, r + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    add(g, new THREE.MeshPhongMaterial({ color: 0xcbeaff, emissive: 0x1d5a8e, shininess: 40, specular: 0x4a7aa0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 0, 0, 0, cave); }
  // Eiszapfen am Portal und Kristalle an den Wänden
  const cone = new THREE.ConeGeometry(1, 1, 6), crysM = new THREE.MeshBasicMaterial({ color: 0xa8e6ff, transparent: true, opacity: 0.85 }), crysW = new THREE.MeshBasicMaterial({ color: 0xff9ad8, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 26; i++) { const t = 0.01 + 0.04 * rnd() + (i % 2) * 0.01, c = cen(t), u = -0.95 + 1.9 * rnd(), a = Math.sqrt(1 - u * u), l = 0.5 + rnd() * 0.9;   // Zapfen hängen von der Decke
    const m = add(cone, new THREE.MeshPhongMaterial({ color: 0xd8f2ff, emissive: 0x2a6aa0, shininess: 100 }), c.x + RX * u * halfW(t), floorY(y0, t) + high(t) * a - l / 2 + 0.05, c.z + RZ * u * halfW(t), cave); m.scale.set(0.09 + rnd() * 0.07, l, 0.09 + rnd() * 0.07); m.rotation.x = Math.PI; }
  const glows = [];
  for (let i = 0; i < 16; i++) { const t = 0.12 + i * 0.055, c = cen(t), sd = i % 2 ? 1 : -1, w = halfW(t) - 0.05, h = 0.5 + rnd() * 0.9, cluster = i % 5 === 4;
    for (let k = 0; k < 3; k++) { const m = add(cone, cluster ? crysW : crysM, c.x + RX * sd * (w - 0.1 + k * 0.05), floorY(y0, t) + 0.35 + k * 0.2, c.z + RZ * sd * (w - 0.1 + k * 0.05), cave); m.scale.set(0.1 + rnd() * 0.08, h * (1 - k * 0.2), 0.1 + rnd() * 0.08); m.rotation.z = -sd * (0.6 + rnd() * 0.5) * (k - 1) * 0.5 + sd * 0.35; m.rotation.y = rnd() * 6; }
    if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: cluster ? 0xff8ad8 : [0x7fd0ff, 0xffd08a, 0x9ab0ff][i % 3], transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(c.x + RX * sd * (w - 0.3), floorY(y0, t) + 1.1, c.z + RZ * sd * (w - 0.3)); sp.scale.set(1.9, 1.9, 1); cave.add(sp); glows.push(sp); } }
  const light = new THREE.PointLight(0x8fd4ff, 0, 16, 1.6); { const c = cen(0.55); light.position.set(c.x, floorY(y0, 0.55) + 2, c.z); cave.add(light); }
  const hall = cen(0.9); const heart = add(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: 0xbff0ff }), hall.x, floorY(y0, 0.9) + 1.35, hall.z, cave); heart.scale.y = 1.5;   // das Herz des Gletschers
  if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9fe0ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(4, 4, 1); heart.add(sp); }
  // Kollision: Kreise entlang beider Wände (innen frei) und eine Wand am Ende
  const blk = [];
  for (let i = 0; i <= 22; i++) { const t = i / 22, c = cen(t), w = halfW(t) + 1.15; for (const s of [-1, 1]) blk.push({ x: c.x + RX * s * w, z: c.z + RZ * s * w, r: 1.25 }); }
  { const e = cen(1), w = halfW(1) + 0.9; for (let k = -2; k <= 2; k++) blk.push({ x: e.x + FX * 1.6 + RX * k * w * 0.5, z: e.z + FZ * 1.6 + RZ * k * w * 0.5, r: 1.3 }); }
  playerBlockers.push(...blk);
  for (let i = 0; i <= 12; i++) { const c = cen(i / 12); clearArea?.(c.x, c.z, halfW(i / 12) + 3.2); }
  const inCave = (x, z) => { const { t, d } = nearest(x, z); return d < halfW(t) + 0.3 && (x - C.x) * FX + (z - C.z) * FZ > 0; };

  // ---- Schilder ----
  const sign = (text, x, z, yaw, w = 1.5) => {
    const g = new THREE.Group(); g.position.set(x, ground(x, z), z); g.rotation.y = yaw; root.add(g);
    const t = cvs(512, 128, (c) => { c.fillStyle = '#1d4a72'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#d8f0ff'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 116); c.fillStyle = '#fff'; c.font = 'bold 54px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 256, 66); });
    add(new THREE.BoxGeometry(0.11, 1.5, 0.11), lam(0x7a5432), 0, 0.75, 0, g); add(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t }), 0, 1.35, 0.065, g);
    playerBlockers.push({ x, z, r: 0.2 }); clearArea?.(x, z, 1.2); return g;
  };
  const a0 = wayA.at(5);   // Startschild kurz hinter dem Abzweig
  sign('🥾 Gletscherpfad', a0.x - a0.nx * 1.5, a0.z - a0.nz * 1.5, Math.atan2(-a0.tx, -a0.tz));
  { const w = pts[sc]; sign('Furt – Steine hüpfen!', w.x + nrm.x * westSign * (hw(sc) + 2.4) + tc.x * 1.8, w.z + nrm.z * westSign * (hw(sc) + 2.4) + tc.z * 1.8, Math.atan2(-nrm.x * westSign, -nrm.z * westSign), 1.7); }
  sign('🧊 Gletscherhöhle', C.x - FX * 7.5 + RX * 3.6, C.z - FZ * 7.5 + RZ * 3.6, Math.atan2(FX, FZ) + Math.PI, 1.6);

  // ---- Brücke über das Gleis: durchgehende Balken (Deck, Geländer), Stützen nur außerhalb der Gleisbreite; Höhe über dem Boden liefert bridgeLift (zählt in world.js zur Augenhöhe) ----
  const Bg = S.bridge, Lr = BLR, FL = 3.2, gB = ground(Bg.x, Bg.z), top = gB + Bg.h, pt = (u, v = 0) => ({ x: Bg.x + Bg.dx * u - Bg.dz * v, z: Bg.z + Bg.dz * u + Bg.dx * v });
  const gE = [-1, 1].map((sd) => { const q = pt(sd * Lr); return ground(q.x, q.z); });
  const deckY = (u) => { const a = Math.abs(u); return a <= FL ? top : a >= Lr ? gE[u < 0 ? 0 : 1] : top + (gE[u < 0 ? 0 : 1] - top) * (a - FL) / (Lr - FL); };
  const bridgeLift = (x, z) => { const u = (x - Bg.x) * Bg.dx + (z - Bg.z) * Bg.dz, v = -(x - Bg.x) * Bg.dz + (z - Bg.z) * Bg.dx; if (Math.abs(v) > 1.55 || Math.abs(u) > Lr + 1.5) return 0; return Math.max(0, deckY(u) - ground(x, z)) * Math.min(1, (Lr + 1.5 - Math.abs(u)) / 1.5); };   // am Ende 1,5 m sanft ausblenden statt Absatz (sonst blockiert die Stufenhöhe)
  {
    const plank = lam(0x9a7448), dark = lam(0x4a3320), snow = lam(0xf2f6ff), KU = [-Lr, -FL, FL, Lr];
    const beam = (a, b2, sx, sy, mat) => { const A = new THREE.Vector3(a.x, a.y, a.z), B2 = new THREE.Vector3(b2.x, b2.y, b2.z), m = add(new THREE.BoxGeometry(sx, sy, A.distanceTo(B2)), mat, (A.x + B2.x) / 2, (A.y + B2.y) / 2, (A.z + B2.z) / 2); m.lookAt(B2); return m; };
    const at3 = (u, v, dy) => { const p = pt(u, v); return { x: p.x, y: deckY(u) + dy, z: p.z }; };
    for (let i = 0; i < 3; i++) {
      beam(at3(KU[i], 0, -0.12), at3(KU[i + 1], 0, -0.12), 2.7, 0.24, dark);   // Deck
      for (const sd of [-1, 1]) { beam(at3(KU[i], sd * 1.25, 1.0), at3(KU[i + 1], sd * 1.25, 1.0), 0.09, 0.09, plank); beam(at3(KU[i], sd * 1.25, 0.5), at3(KU[i + 1], sd * 1.25, 0.5), 0.06, 0.06, dark); beam(at3(KU[i], sd * 1.4, -0.05), at3(KU[i + 1], sd * 1.4, -0.05), 0.12, 0.3, dark); }
    }
    for (let u = -Lr + 0.5; u < Lr - 0.3; u += 1.1) { const y = deckY(u); if (y < ground(pt(u).x, pt(u).z) + 0.05) continue; beam(at3(u - 0.25, 0, 0.0), at3(u + 0.25, 0, 0.0), 2.4, 0.03, plank); }
    for (let u = -Lr + 0.2; u <= Lr; u += 1.8) { const y = deckY(u); for (const sd of [-1, 1]) { const q = pt(u, sd * 1.25); add(new THREE.BoxGeometry(0.1, 1.05, 0.1), dark, q.x, y + 0.5, q.z); if (Math.abs(y - ground(q.x, q.z)) > 0.4) { const b = pt(u, sd * 1.55); playerBlockers.push({ x: b.x, z: b.z, r: 0.22 }); } } }
    for (let u = -Lr; u <= Lr; u += 0.6) for (const sd of [-1, 1]) { const q = pt(u, sd * 1.6); if (deckY(u) - ground(q.x, q.z) > 0.4) playerBlockers.push({ x: q.x, z: q.z, r: 0.3 }); }   // durchgehendes Geländer: man kann nicht seitlich hinunterlaufen
    for (const sd of [-1, 1]) { const u = sd * (FL + 2.2); for (const vv of [-1.45, 1.45]) { const q = pt(u, vv), g = ground(q.x, q.z), h = deckY(u) - 0.25 - g; if (h > 0.6) add(new THREE.BoxGeometry(0.28, h + 0.4, 0.28), dark, q.x, g + (h - 0.4) / 2, q.z); } const l = pt(u, -1.45), r = pt(u, 1.45), y = deckY(u) - 0.3; beam({ x: l.x, y, z: l.z }, { x: r.x, y, z: r.z }, 0.22, 0.26, dark); }   // Stützen stehen weit vom Gleis weg: der Zug fährt zwischen ihnen durch
    const sp = pt(-Lr - 1.5, 1.8); clearArea?.(Bg.x, Bg.z, 8);
  }

  // ---- Gipfelplatz am Ende des Weges (Bergstation): Kreuz auf Steinhaufen, Bänke, Schild; das Ankommen wird gemerkt ----
  const E = S.top.at(-1), TOPEND = { x: E[0], z: E[1] };
  { const g = new THREE.Group(); g.position.set(E[0] + 2.5, ground(E[0] + 2.5, E[1] - 1.5), E[1] - 1.5); root.add(g); const wood = lam(0x6a4a2c), stone = lam(0x7d8795), cap = lam(0xf2f6ff);
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, r = 0.5 + rnd() * 0.4, m = add(blob(r), stone, Math.cos(a) * 1.1, r * 0.35, Math.sin(a) * 1.1, g); m.scale.y = 0.75; m.rotation.y = rnd() * 6; if (k % 2) add(new THREE.SphereGeometry(r * 0.8, 8, 5), cap, Math.cos(a) * 1.1, r * 0.78, Math.sin(a) * 1.1, g).scale.set(1, 0.35, 1); }
    add(new THREE.BoxGeometry(0.2, 3.4, 0.2), wood, 0, 1.9, 0, g); add(new THREE.BoxGeometry(1.4, 0.2, 0.2), wood, 0, 2.7, 0, g); add(new THREE.BoxGeometry(0.28, 0.1, 0.28), cap, 0, 3.64, 0, g); playerBlockers.push({ x: g.position.x, z: g.position.z, r: 1.5 });
    for (const sd of [-1, 1]) { const x = E[0] + 2.5 + sd * 4.2, z = E[1] - 1.5 + 1.2, b = new THREE.Group(); b.position.set(x, ground(x, z), z); b.rotation.y = -sd * 0.35; root.add(b); add(new THREE.BoxGeometry(1.7, 0.1, 0.5), wood, 0, 0.5, 0, b); add(new THREE.BoxGeometry(1.7, 0.45, 0.08), wood, 0, 0.8, -0.25, b); for (const px of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.1, 0.5, 0.4), wood, px, 0.25, 0, b); playerBlockers.push({ x, z, r: 0.7 }); clearArea?.(x, z, 1.2); }
    for (let k = 0; k < 7; k++) { const x = E[0] + 2.5 + (rnd() - 0.5) * 11, z = E[1] - 4 - rnd() * 3, r = 0.5 + rnd() * 0.8, m = add(blob(r), stone, x, ground(x, z) + r * 0.3, z); m.scale.y = 0.7; add(new THREE.SphereGeometry(r * 0.8, 8, 5), cap, x, ground(x, z) + r * 0.62, z).scale.set(1, 0.4, 1); }
    clearArea?.(g.position.x, g.position.z, 5);
    sign('🏔 Gipfelplatz – Gletscherpfad geschafft!', E[0] + 0.2, E[1] + 1.4, Math.PI, 2.2); sign('Gletscherpfad ⟵ Westkamm, Höhle, Furt', E[0] - 2.4, E[1] + 1.8, Math.PI, 2); }

  // ---- Furt-Cup: Wertungstafel mit Rivalen, die eigene Bestzeit rutscht in die Rangliste ----
  const RIV = [['Bene', 4.2], ['Mia', 5.1], ['Sepp', 6.4], ['Opa Heinz', 9]];
  const rank = (t) => 1 + RIV.filter(([, v]) => v < t).length;
  const boardTex = cvs(512, 400, () => {}), bctx = boardTex.image.getContext('2d');
  function drawBoard() {
    const rows = RIV.map(([n, v]) => [n, v, false]); if (rec.best) rows.push(['Du', rec.best, true]); rows.sort((a, b) => a[1] - b[1]);
    bctx.fillStyle = '#1d4a72'; bctx.fillRect(0, 0, 512, 400); bctx.strokeStyle = '#d8f0ff'; bctx.lineWidth = 8; bctx.strokeRect(6, 6, 500, 388);
    bctx.fillStyle = '#fff'; bctx.font = 'bold 44px Georgia, serif'; bctx.textAlign = 'center'; bctx.fillText('🏆 Furt-Cup', 256, 62);
    bctx.font = 'bold 32px Georgia, serif'; rows.forEach(([n, v, me], i) => { bctx.fillStyle = me ? '#ffd23a' : '#e6f4ff'; bctx.textAlign = 'left'; bctx.fillText((['🥇', '🥈', '🥉'][i] || (i + 1) + '.') + ' ' + n, 40, 120 + i * 44); bctx.textAlign = 'right'; bctx.fillText(v.toFixed(1) + ' s', 470, 120 + i * 44); });
    bctx.fillStyle = '#9fd6ff'; bctx.font = '22px Georgia, serif'; bctx.textAlign = 'center'; bctx.fillText(rec.best ? 'Stürze: ' + rec.falls + ' · Versuche: ' + rec.tries : 'Hüpf von Ufer zu Ufer – so schnell du kannst!', 256, 372);
    boardTex.needsUpdate = true;
  }
  drawBoard();
  { // Tafel am Ankunftsufer (nicht überm Wasser), mit der Vorderseite zum ankommenden Weg
    const w = pts[sc], wp = S.way.at(-1); let best = null;
    for (const off of [3.4, 4.2]) for (const al of [-3.4, -4.4, 3.6, 4.6, -2.4]) { const x = w.x + nrm.x * westSign * (hw(sc) + off) + tc.x * al, z = w.z + nrm.z * westSign * (hw(sc) + off) + tc.z * al;
      if (side(x, z) !== westSign || pts.some((p, i) => Math.hypot(p.x - x, p.z - z) < hw(i) + 2.2)) continue; best = best || { x, z }; }
    const { x, z } = best || { x: w.x + nrm.x * westSign * (hw(sc) + 3.4) - tc.x * 3.4, z: w.z + nrm.z * westSign * (hw(sc) + 3.4) - tc.z * 3.4 }, g = new THREE.Group(); g.position.set(x, ground(x, z), z); g.rotation.y = Math.atan2(wp[0] - x, wp[1] - z); root.add(g);
    for (const px of [-0.9, 0.9]) add(new THREE.BoxGeometry(0.12, 2.1, 0.12), lam(0x7a5432), px, 1.05, 0, g); add(new THREE.PlaneGeometry(2.2, 1.72), new THREE.MeshBasicMaterial({ map: boardTex }), 0, 1.55, 0.07, g); playerBlockers.push({ x, z, r: 0.5 }); clearArea?.(x, z, 1.4); }

  // ---- Portal: Felsbrocken rahmen den Bogen, sonst sieht der Mantel wie ein glatter Tunnel aus ----
  for (const [R, Y, n, big] of [[3.3, 4.2, 9, 0.6], [4.0, 4.9, 8, 0.75]]) for (let k = 0; k < n; k++) {
    const a = (k + 0.5 * (R > 3)) / (n - 0.001) * Math.PI, r = big * (0.7 + rnd() * 0.55), px = C.x + Math.cos(a) * (R + (rnd() - 0.5) * 0.5), py = C.y - 0.6 + Math.sin(a) * (Y + (rnd() - 0.5) * 0.3), pz = C.z - 0.2 - R * 0.1 + rnd() * 0.5;
    const m = add(blob(r), lam([0x707988, 0x7d8694, 0x646d7b][k % 3]), px, Math.max(py, ground(px, pz) + r * 0.3), pz); m.scale.set(1.15, 0.9, 0.85); m.rotation.set(rnd() * 0.7, rnd() * 6, rnd() * 0.7);
    if (rnd() < 0.7 && py > C.y + 1.5) add(new THREE.SphereGeometry(r * 0.8, 8, 5), lam(0xf2f6ff), px, py + r * 0.55, pz).scale.set(1.2, 0.32, 0.9);
  }

  // ---- Abgründe: dunkle Felsbrocken an der Kante, Pfosten mit Seil davor, Warnschild am ersten ----
  { const darkRock = lam(0x6c7584), post = lam(0x6a4326), rope = lam(0xcfc3a0), lipRock = new THREE.DodecahedronGeometry(1, 0);
    ABG.forEach(([ax, az, bx, bz, r], k) => {
      const lx = ax + r + 0.3, z0 = Math.min(az, bz), z1 = Math.max(az, bz), ps = [];
      for (let z = z0 + 0.5; z <= z1 - 0.5; z += 1.8) ps.push({ x: lx, z });
      ps.forEach((p, i) => { const y = ground(p.x, p.z); add(new THREE.CylinderGeometry(0.05, 0.07, 1.15, 6), post, p.x, y + 0.55, p.z); playerBlockers.push({ x: p.x - 0.2, z: p.z, r: 0.75 }); clearArea?.(p.x, p.z, 0.8);
        if (i) { const q = ps[i - 1], y2 = ground(q.x, q.z), len = Math.hypot(p.x - q.x, p.z - q.z, y - y2), m = add(new THREE.CylinderGeometry(0.018, 0.018, len, 5), rope, (p.x + q.x) / 2, (y + y2) / 2 + 0.98, (p.z + q.z) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.x - q.x, y - y2, p.z - q.z).normalize()); } });
      for (let z = z0 - 1; z <= z1 + 1; z += 2.2 + rnd()) { const x = lx - 1.2 - rnd() * 2.6, sc = 0.45 + rnd() * 0.75, m = add(lipRock, darkRock, x, ground(x, z) + sc * 0.15, z); m.scale.set(sc, sc * 0.7, sc * 1.1); m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); if (rnd() < 0.6) add(new THREE.SphereGeometry(sc * 0.8, 8, 5), lam(0xf2f6ff), x, ground(x, z) + sc * 0.5, z).scale.set(1, 0.35, 1); }
      if (!k) sign('⚠ Absturzgefahr', lx + 0.2, z1 - 0.3, Math.PI / 2, 1.3);
    }); }

  // ---- Lauf ----
  const nearWater = (x, z, m = 0) => { let b = 1e9, w = 1; for (let i = 0; i <= N; i++) { const d = Math.hypot(pts[i].x - x, pts[i].z - z); if (d < b) { b = d; w = hw(i); } } return b < w * (m ? 1.2 : 0.8) + m; };
  let lastSide = westSign, lastGood = null, riding = false, rideT = 0, caveWas = false, time = 0;
  const spot = (sd) => { const o = hw(sc) + 1.6; return { x: pts[sc].x + nrm.x * sd * o, z: pts[sc].z + nrm.z * sd * o }; };
  function splash(x, z) { puff?.(new THREE.Vector3(x, ground(x, z) + 0.2, z), 14); audio?.pop?.(); }
  function fall() {
    rec.falls++; save(); splash(player.x, player.z); const p = spot(lastSide); player.x = p.x; player.z = p.z; player.vx = player.vz = 0; riding = false;
    toast('Platsch! 💦 Zurück ans Ufer – die Eisschollen kippen, die Felsen halten.');
  }
  // ---- Kletterwand: Felsstufe im Hang (formt glacierShape); am Fuß auf sie zulaufen = hinaufsteigen, oben zur Kante laufen = am Seil hinunter ----
  const Wl = S.wall, WF = { x: Wl.x, z: Wl.z + 1.9 }, g0 = ground(WF.x, WF.z), cl = { mode: 0, lift: 0, cool: 0, up: false, n: 0, stam: 1, cp: 0, goal: 0, pL: false, pR: false, sT: 0, msg: 0, mt: 0, mx: 0, mz: 0 };
  const HOLDS = 14, LEDGE = [4, 9], holdM = [];   // Griffe k = 0 … 13: gerade links (A), ungerade rechts (D); zwei große Ruhegriffe (grün) in der Mitte
  const faceZ = (x, y) => { let z = Wl.z + 1; while (z > Wl.z - 6 && ground(x, z) < y) z -= 0.05; return z; };
  const zTop = faceZ(Wl.x, g0 + Wl.h * 0.97), WT = { x: Wl.x, z: zTop - 1.3 }, LM = ground(WT.x, WT.z) - g0;
  const holdY = (k) => 0.9 + k * (LM - 1.8) / (HOLDS - 1), wallBlk = [];
  for (let x = Wl.x - 6; x <= Wl.x + 6.01; x += 1.2) wallBlk.push({ x, z: Wl.z + 0.3, r: 0.9 }, { x, z: zTop - 0.4, r: 0.6 }); playerBlockers.push(...wallBlk);   // nicht den Fels hochlaufen, oben nicht abstürzen
  clearArea?.(Wl.x, Wl.z - 3, 5);
  {
    // Felsbrocken, halb im Hang eingegraben und gestaffelt: so wirkt die Stufe wie gewachsener Fels mit Schneeauflage
    const tints = [0x7d8795, 0x8993a1, 0x717b8a, 0x939dab], capM = lam(0xf2f6ff);
    for (let y = g0 + 0.4, row = 0; y < g0 + LM + 0.6; y += 1.25, row++) for (let x = Wl.x - 5.5 + (row % 2) * 0.8; x < Wl.x + 5.6; x += 1.6) {
      const xx = x + (rnd() - 0.5) * 0.6, yy = y + (rnd() - 0.5) * 0.5, z = faceZ(xx, yy); if (z > Wl.z + 1.2 || z < Wl.z - 6) continue;
      const r = 0.85 + rnd() * 0.65, m = add(blob(r), lam(tints[(rnd() * 4) | 0]), xx, yy, z - 0.05); m.scale.set(1.1 + rnd() * 0.3, 0.8 + rnd() * 0.2, 0.75); m.rotation.set(rnd() * 0.6, rnd() * 6, rnd() * 0.6);
      if (rnd() < 0.55) { const c = add(new THREE.SphereGeometry(r * 0.78, 8, 5), capM, xx, yy + r * 0.62, z + 0.05); c.scale.set(1.15, 0.3, 0.8); }
    }
    for (let k = 0; k < 9; k++) { const x = Wl.x + (k - 4) * 1.35 + (rnd() - 0.5) * 0.5, z = Wl.z + 0.9 + rnd() * 0.8, r = 0.35 + rnd() * 0.45, m = add(blob(r), lam(tints[k % 4]), x, ground(x, z) + r * 0.3, z); m.scale.y = 0.7; m.rotation.y = rnd() * 6; add(new THREE.SphereGeometry(r * 0.8, 8, 5), capM, x, ground(x, z) + r * 0.62, z).scale.set(1, 0.4, 1); }   // Geröll am Fuß
    const hold = [0xd94a3a, 0xe8b32c, 0x3a8fd9, 0x56b85a];
    for (let k = 0; k < HOLDS; k++) { const rest = LEDGE.includes(k), x = Wl.x + (rest ? 0 : k % 2 ? 0.5 : -0.5), y = g0 + holdY(k), m = add(new THREE.BoxGeometry(rest ? 1.3 : 0.26, rest ? 0.18 : 0.15, 0.34), lam(rest ? 0x3fae5c : hold[k % 4]), x, y, faceZ(x, y) + 0.62); m.rotation.y = rest ? 0 : (rnd() - 0.5) * 0.4; holdM.push(m); }
    const ax = Wl.x + 1.4, top = new THREE.Vector3(ax, ground(ax, faceZ(ax, g0 + LM * 0.97)) + 0.1, faceZ(ax, g0 + LM * 0.97) + 0.7), bot = new THREE.Vector3(ax, g0 + 0.05, WF.z - 0.1), d = top.clone().sub(bot);
    const rope = add(new THREE.CylinderGeometry(0.035, 0.035, d.length(), 6), lam(0xd9c07a), (top.x + bot.x) / 2, (top.y + bot.y) / 2, (top.z + bot.z) / 2); rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    add(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), lam(0x5a4632), Wl.x - 1.6, ground(Wl.x - 1.6, WT.z) + 0.8, WT.z - 0.4); add(new THREE.PlaneGeometry(0.7, 0.4), new THREE.MeshBasicMaterial({ color: 0xd8402e, side: THREE.DoubleSide }), Wl.x - 1.25, ground(Wl.x - 1.6, WT.z) + 1.4, WT.z - 0.4);
    sign('🧗 Kletterwand', WF.x + 1.6, WF.z + 0.9, 0, 1.5);
  }
  // Klettern (angelehnt an „The Climb“): Griffe liegen abwechselnd links (A) und rechts (D); auf den nächsten (leuchtenden) Griff mit der richtigen Hand greifen.
  // Jeder Griff und das Hängen kosten Kraft, an den grünen Ruhegriffen erholt man sich. Ist die Kraft weg, rutscht man zum letzten Ruhegriff zurück.
  const wallR = wallBlk.map((b) => b.r), wallOff = (on) => wallBlk.forEach((b, i) => { b.r = on ? 0 : wallR[i]; });
  const holdLift = (n) => Math.max(0, n <= 0 ? 0 : holdY(n - 1) - 1.0), restAt = (n) => n > 0 && LEDGE.includes(n - 1);
  const hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);display:none;z-index:20;font:600 15px system-ui,sans-serif;color:#fff;text-align:center;text-shadow:0 1px 3px #000;pointer-events:none';
  hud.innerHTML = '<div style="font-size:28px;margin-bottom:6px"></div><div style="width:220px;height:12px;border:2px solid #fff;border-radius:8px;background:#0006;overflow:hidden"><div style="height:100%;width:100%"></div></div><div style="margin-top:4px;font-size:12px;opacity:.9">Kraft · grüne Griffe: verschnaufen · S = abklettern</div>';
  document.body.appendChild(hud); const hKey = hud.children[0], hBar = hud.children[1].firstChild;
  function climbTick(dt) {
    cl.cool = Math.max(0, cl.cool - dt); cl.msg = Math.max(0, cl.msg - dt);
    const fw = -player.vx * Math.sin(player.yaw) - player.vz * Math.cos(player.yaw);
    if (!cl.mode) {
      if (cl.cool > 0 || player.jy > 0.05) return;
      if (Math.hypot(player.x - WF.x, player.z - WF.z) < 1.1 && player.vz < -0.25 && fw > 0.25) { cl.up = true; cl.n = 0; cl.cp = 0; cl.goal = 0; cl.lift = 0; cl.stam = 1; cl.sT = 0.6; toast('🧗 Hände abwechselnd: nächster Griff links = A, rechts = D. Auf den grünen Griffen Kraft tanken.', 5000); }
      else if (Math.hypot(player.x - WT.x, player.z - WT.z) < 1.3 && player.vz > 0.25 && fw > 0.25) { cl.up = false; cl.lift = LM - 0.3; cl.arm = false; toast('🧗 Am Seil hinunter: zurück mit S, weiter mit W.'); }
      else return;
      cl.mode = 1; wallOff(true); player.x = WF.x; player.z = WF.z; player.vx = player.vz = 0; player.yaw = 0; player.pitch = 0.45; audio?.step?.(0.6);
    }
    let sway = 0;
    if (cl.mode === 2) {   // oben über die Kante hieven
      cl.mt = Math.min(1, cl.mt + dt / 0.9); const e = cl.mt * cl.mt * (3 - 2 * cl.mt);
      player.x = cl.mx + (WT.x - cl.mx) * e; player.z = cl.mz + (WT.z - cl.mz) * e; player.vx = player.vz = 0; player.jy = 0; player.vy = 0;
      if (cl.mt >= 1) { cl.mode = 0; cl.lift = 0; cl.cool = 1; wallOff(false); hud.style.display = 'none'; player.pitch = -0.12; toast('🧗 Geschafft – Gipfelblick! Zum Seil an der Kante geht es wieder hinunter.'); hearts?.({ x: WT.x, y: ground(WT.x, WT.z) + 1.5, z: WT.z }, 5); }
      return;
    }
    const startMantle = () => { cl.mode = 2; cl.mt = 0; cl.mx = player.x; cl.mz = player.z; cl.lift = LM; hud.style.display = 'none'; };
    if (cl.up) {
      const L = keys.has('KeyA') || keys.has('ArrowLeft') || joy.x < -0.5, R = keys.has('KeyD') || keys.has('ArrowRight') || joy.x > 0.5, pL = L && !cl.pL, pR = R && !cl.pR; cl.pL = L; cl.pR = R;
      const moving = Math.abs(cl.goal - cl.lift) > 0.12, fell = cl.fall > 0; cl.fall = Math.max(0, (cl.fall || 0) - dt);
      const need = LEDGE.includes(cl.n) ? 0 : cl.n % 2 ? 1 : -1;
      if ((pL || pR) && !moving && !fell && cl.n < HOLDS) {
        const got = pR ? 1 : -1;
        if (!need || need === got) { cl.n++; cl.stam -= 0.05; cl.goal = cl.n >= HOLDS ? LM : holdLift(cl.n); cl.hand = got; audio?.step?.(0.5); if (LEDGE.includes(cl.n - 1)) cl.cp = cl.n; }
        else { cl.stam -= 0.09; if (!cl.msg) { cl.msg = 4; toast('Andere Hand! Links = A, rechts = D.'); } }
      }
      if (fw < -0.25 && !fell) { cl.sT -= dt; if (cl.sT <= 0) { cl.sT = 0.45; if (cl.n <= 0) { cl.mode = 0; cl.cool = 1; wallOff(false); hud.style.display = 'none'; player.z = WF.z + 0.6; player.vx = player.vz = 0; return; } cl.n--; cl.goal = holdLift(cl.n); } } else cl.sT = 0;
      if (!moving && cl.n >= HOLDS) { startMantle(); return; }
      cl.stam = Math.min(1, cl.stam + (cl.n === 0 || restAt(cl.n) ? 0.3 : -0.06) * dt * (moving ? 0 : 1));
      if (cl.stam <= 0 && cl.n > 0) { cl.n = cl.cp; cl.goal = holdLift(cl.n); cl.stam = 0.5; cl.fall = 0.9; cl.cool = 0; toast(cl.cp ? '💦 Kraft weg – zum letzten Ruhegriff abgerutscht!' : '💦 Kraft weg – abgerutscht! Noch mal von unten.'); audio?.pop?.(); }
      cl.lift += (cl.goal - cl.lift) * Math.min(1, dt * (cl.fall > 0 ? 5 : 8)); sway = (cl.hand || 0) * 0.25;
      hud.style.display = 'block'; hBar.style.width = Math.max(0, cl.stam * 100) + '%'; hBar.style.background = cl.stam < 0.25 ? '#e0483a' : cl.stam < 0.5 ? '#e8b32c' : '#4fd36a';
      hKey.textContent = restAt(cl.n) ? '😮‍💨 verschnaufen … ' + (need ? (need < 0 ? 'weiter: A' : 'weiter: D') : '') : need === 0 ? 'A oder D' : need < 0 ? '◀ A' : 'D ▶';
      holdM.forEach((m, i) => { const nx = i === cl.n; m.scale.setScalar(nx ? 1.25 + 0.2 * Math.sin(time * 8) : 1); m.material.emissive.setHex(nx ? 0x666666 : 0); });
    } else {   // am Seil: W / S
      if (Math.abs(fw) < 0.25) cl.arm = true;   // oben erst loslassen, sonst steigt man gleich wieder hinauf
      cl.lift = Math.max(0, Math.min(LM, cl.lift + (!cl.arm ? 0 : fw > 0.25 ? 1 : fw < -0.25 ? -1 : 0) * dt * 1.5));
      if (cl.lift >= LM) { startMantle(); return; }
      if (cl.lift <= 0) { cl.mode = 0; cl.cool = 1; wallOff(false); player.z = WF.z + 0.6; player.vx = player.vz = 0; return; }
    }
    player.jy = 0; player.vy = 0; player.vx = player.vz = 0;   // die Wand ist ein Hang, kein Lot: Abstand zum Fels folgt der Wandfläche
    player.x += (WF.x + sway - player.x) * Math.min(1, dt * 8); player.z = Math.min(WF.z + 0.3, faceZ(WF.x, g0 + cl.lift + 1.3) + 0.95);
  }

  const life = createTrailLife({ scene, player, ground, playerBlockers, clearArea, audio, puff: (p, n) => puff?.(new THREE.Vector3(p.x, p.y, p.z), n), onThing, glowTex });
  let mist = 0;
  function tick(t, dt) {
    life.tick(t, dt); mist -= dt; if (mist < 0) { mist = 0.7; const e = S.creek.at(-1); if (puff && Math.hypot(player.x - e[0], player.z - e[1]) < 45) puff(new THREE.Vector3(e[0], ground(e[0], e[1]) + 0.3, e[1]), 2); }   // Gischt, wo der Bach in den Teich fällt
    time += dt; waterMat.map.offset.y -= dt * 0.35; foamMat.map.offset.y -= dt * 0.9; climbTick(dt);
    if (!rec.top && Math.hypot(player.x - TOPEND.x, player.z - TOPEND.z) < 5) { rec.top = true; save(); toast('🏔 Bergstation erreicht – der ganze Gletscherpfad ist geschafft!'); hearts?.({ x: player.x, y: player.y ?? 0, z: player.z }, 8); }
    const dx = player.x - C.x, dz = player.z - C.z, far = Math.hypot(player.x - cc.x, player.z - cc.z) > 40 && Math.hypot(dx, dz) > 45;
    for (const g of glows) g.material.opacity = 0.26 + 0.07 * Math.sin(time * 1.3 + g.position.x);
    heart.rotation.y += dt * 0.8; heart.position.y += Math.sin(time * 1.7) * dt * 0.05;
    if (far) { light.intensity = 0; return; }
    const inside = inCave(player.x, player.z); light.intensity += ((inside ? 9 : 4) - light.intensity) * Math.min(1, dt * 3);
    if (inside !== caveWas) { caveWas = inside; if (inside && !rec.heart) toast('❄️ Die Gletscherhöhle: Das Eis leuchtet – geh bis ganz nach hinten!'); }
    if (inside && !rec.heart && Math.hypot(player.x - hall.x, player.z - hall.z) < 2.2) { rec.heart = true; save(); toast('💙 Du hast das Herz des Gletschers gefunden!'); hearts?.({ x: player.x, y: player.y ?? 0, z: player.z }, 8); }
    // Trittsteine
    let on = null; const air = player.jy > 0.03;
    for (const s of stones) {
      const k = s.kind === 'floe' ? s.sink : 0; s.g.rotation.z = k * 0.9; s.g.rotation.x = s.kind === 'floe' && s.stand > 0.4 && s.down <= 0 ? Math.sin(time * 38) * 0.05 : 0; s.g.position.y = s.y - k * 0.5;
      if (s.down > 0) { s.down -= dt; if (s.down <= 0) { s.sink = 0; s.stand = 0; } else s.sink = Math.min(1, s.sink + dt * 2); }
      else if (s.stand > 0.9 && s.kind === 'floe') { s.down = 3; }
      if (s.kind === 'floe') {   // Schollen treiben quer zur Strömung hin und her: Sprung will getimt sein; sie färben sich rot, bevor sie kippen
        const nx = s.bx + tc.x * Math.sin(time * 0.9 + s.ph) * 0.45, nz = s.bz + tc.z * Math.sin(time * 0.9 + s.ph) * 0.45;
        if (s.carry && !air) { player.x += nx - s.x; player.z += nz - s.z; } s.x = nx; s.z = nz; s.g.position.x = nx; s.g.position.z = nz;
        s.g.children[0].material.color.copy(floeC).lerp(warnC, Math.min(1, s.stand / 0.9));
      }
      const here = !air && Math.hypot(player.x - s.x, player.z - s.z) < s.r + 0.12 && s.sink < 0.4;
      s.carry = here; if (here) { on = s; if (s.kind === 'floe') s.stand += dt; } else if (s.kind === 'floe' && s.down <= 0) s.stand = Math.max(0, s.stand - dt);
    }
    if (air) return;
    if (on) { if (!riding) { riding = true; rideT = time; rec.tries++; save(); } return; }
    if (nearWater(player.x, player.z)) { if (riding || Math.hypot(player.x - cc.x, player.z - cc.z) < 8) fall(); else if (lastGood) { player.x = lastGood.x; player.z = lastGood.z; } return; }
    lastGood = { x: player.x, z: player.z };
    const sd = side(player.x, player.z);
    if (Math.hypot(player.x - cc.x, player.z - cc.z) < 9) {
      if (riding && sd !== lastSide) { const dt2 = time - rideT; riding = false; const nb = !rec.best || dt2 < rec.best; if (nb) rec.best = +dt2.toFixed(1); save(); drawBoard(); const rk = rank(dt2); toast(`🪨 Drüben! ${dt2.toFixed(1)} s – ${['🥇 Platz 1', '🥈 Platz 2', '🥉 Platz 3'][rk - 1] || 'Platz ' + rk} im Furt-Cup${nb ? ' · neue Bestzeit!' : ' (Bestzeit ' + rec.best + ' s)'}`); hearts?.({ x: player.x, y: player.y ?? 0, z: player.z }, 5); }
      riding = false; lastSide = sd;
    }
  }
  return {
    wayA, wayA2, wayB, wayC, tick, rec, life, spot, place: { x: C.x, z: C.z }, cross: { x: cc.x, z: cc.z }, caveAt: (t) => ({ ...cen(t), y: floorY(y0, t) }), stoneAt: (i) => stones[i] && { x: stones[i].x, z: stones[i].z }, hall,
    blocked: glacierKeep, get lift() { return (cl.mode ? cl.lift + g0 - ground(player.x, player.z) : 0) + bridgeLift(player.x, player.z); }, bridge: { ...Bg, top }, wall: { foot: WF, top: WT, h: LM },
    free: (x, z, r) => !nearWater(x, z) && Math.hypot(x - cc.x, z - cc.z) > 6 + r && nearest(x, z).d > halfW(nearest(x, z).t) + 3 + r,
    info: () => ({ ...rec, riding, stones: stones.map((s) => ({ kind: s.kind, sink: +s.sink.toFixed(2) })), inCave: inCave(player.x, player.z), west: westSign, lift: +((cl.mode ? cl.lift + g0 - ground(player.x, player.z) : 0) + bridgeLift(player.x, player.z)).toFixed(2), climb: { mode: cl.mode, up: cl.up, n: cl.n, stam: +cl.stam.toFixed(2), cp: cl.cp, lift: +cl.lift.toFixed(2), max: +LM.toFixed(2) } }),
  };
}
