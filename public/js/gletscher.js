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
import { createTrailForest } from './gletscherwald.js';
import { createSnowTroll } from './schneetroll.js';
import { createAtmosphere } from './gletscheratmo.js';
import { fabric } from './detail.js';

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
  for (const [list, yf, lim] of [[pts, (n, t) => SM[n - 1] + (SM[n] - SM[n - 1]) * t, -6], [ptsC, (n, t) => YC(n - 1 + t), -7]]) for (let n = 1; n < list.length; n++) { const p = list[n - 1], q = list[n], dx = q.x - p.x, dz = q.z - p.z, l2 = dx * dx + dz * dz || 1, ci = Math.round(p.x - X0), cj = Math.round(p.z - Z0);
    for (let j = cj - PAD; j <= cj + PAD; j++) for (let i = ci - PAD; i <= ci + PAD; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
      const t = Math.max(0, Math.min(1, ((X0 + i - p.x) * dx + (Z0 + j - p.z) * dz) / l2)), d = Math.hypot(X0 + i - p.x - dx * t, Z0 + j - p.z - dz * t), k = j * NX + i;
      if (d < D[k]) { D[k] = d; H[k] = yf(n, t); Q[k] = lim; } } }
  return (_tr = { X0, Z0, NX, NZ, D, H, Q, len: L.at(-1), lc });
}
function trail(x, z, h) {
  if (x < -150 || x > 70 || z > -25 || z < -360) return h;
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
  h += (floorY(C.y, t) - h) * (1 - ss(halfW(t) + 0.5, halfW(t) + 8, d));
  const roof = floorY(C.y, t) + high(t) + 2.3;   // Hügel über der Röhre (nach der Rinne aufgesetzt): der Felsmantel soll nirgends frei im Hang stehen
  return roof > h ? h + (roof - h) * ss(0.07, 0.24, t) * ss(halfW(t) + 0.3, halfW(t) + 1.3, d) * (1 - ss(halfW(t) + 1.2 + 1.3 * ss(0.05, 0.25, t), halfW(t) + 6, d)) : h;   // in der Röhre bleibt der Boden begehbar (Mantel und Eis decken die Rinne ab)
}

// Freizuhaltende Flächen (Höhle samt Mantel, Bach, Weg): der Wald im Skigebiet (skihang.js) und die Welt-Bäume weichen. x / z in Weltkoordinaten
const SEG = []; for (const [pts, m] of [[S.way, 2.4], [S.after, 2.4], [S.top, 2.6], [S.creek, 4.2], [[S.creek.at(-1), [S.pond.x, S.pond.z]], 5]]) for (let i = 1; i < pts.length; i++) SEG.push([...pts[i - 1], ...pts[i], m]);
export function glacierKeep(x, z, r = 0) {
  if (x < -150 || x > 70 || z < -370 || z > -30) return false;
  if (x > C.x - 40 && z < C.z + 14) { const n = nearest(x, z); if (n.d < halfW(n.t) + 4.2 + r && (x - C.x) * FX + (z - C.z) * FZ > -5) return true; }
  if (lifeKeep(x, z, r)) return true;
  return SEG.some(([ax, az, bx, bz, m]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - x, az + dz * t - z) < m + r; });
}

// ---------- Netz der Höhle: Röhre mit halbrundem Querschnitt, um die Mittellinie gezogen ----------
function tube(y0, grow, inward, noise, rnd) {
  const M = 72, N = 24, pos = [], uv = [], idx = [];
  for (let i = 0; i <= M; i++) { const edge = i > 0 && i < M ? 1 : 0; const t = i / M, c = cen(t), hw = halfW(t) + grow, hh = high(t) + grow * 1.2, fy = floorY(y0, t);
    for (let j = 0; j <= N; j++) { const u = -Math.cos(Math.PI * j / N), a = Math.sin(Math.PI * j / N), n = edge * noise * (Math.sin(t * 40 + j * 0.55) + Math.sin(t * 17 - j * 0.9 + 1) + 0.6 * Math.sin(t * 71 + j * 1.3)) * (j === 0 || j === N ? 0.3 : 1);   // weiche, langwellige Beulen statt Zacken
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

export function createGlacier({ scene, player, playerBlockers, ground, clearArea, puff, hearts, audio, glowTex, things, keys = new Set(), joy = { x: 0 }, onThing }) {
  const rnd = seeded(1991), root = new THREE.Group(); scene.add(root);
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.25), ...o });
  const rockL = (c) => fabric(lam(c), 'rock'), woodL = (c) => fabric(lam(c), 'wood');   // Gestein mit Schichten und Rissen, Holz mit Maserung und Moos   // etwas Eigenlicht: nachts nicht tiefschwarz
  const add = (geo, mat, x, y, z, parent = root) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const rec = store.get(); const save = () => store.set(rec);

  // ---- Wege: vom Skiweg bis zum Westufer, vom Ostufer zum Portal ----
  const cr = S.creek, cc = S.cross;
  const P = ([x, z]) => ({ x, z }), wayAll = kotaWay(S.way.map(P)), wayB = kotaWay(S.after.map(P)), wayC = kotaWay(S.top.map(P));
  // unter der Brücke läuft kein Weg weiter: der untere Weg endet vor der Rampe und geht dahinter weiter
  const BR = S.bridge, BLR = 16, cut = (d0, d1, first) => { const o = first ? [first] : []; for (let d = d0; d < d1; d += 2) { const q = wayAll.at(d); o.push([q.x, q.z]); } const q = wayAll.at(d1); o.push([q.x, q.z]); return kotaWay(o.map(P)); };
  let dB = 0, bb = 1e9; for (let d = 0; d <= wayAll.len; d += 0.5) { const q = wayAll.at(d), e = Math.hypot(q.x - BR.x, q.z - BR.z); if (e < bb) { bb = e; dB = d; } }
  const wayA = cut(0, dB - BLR - 0.5), wayA2 = cut(dB + BLR + 0.5, wayAll.len, [BR.x + BR.dx * BLR, BR.z + BR.dz * BLR]);   // der Weg beginnt am Fuß der Treppe (die Brücke ist gerade, der Weg biegt erst dahinter ab)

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
    const rk = add(blob(r), rockL(0x747c8a), x, ground(x, z) + r * 0.3, z); rk.scale.y = 0.7; rk.rotation.y = rnd() * 6;
    add(new THREE.SphereGeometry(r * 0.8, 8, 5), lam(0xf2f6ff), x, ground(x, z) + r * 0.62, z).scale.set(1, 0.4, 1); clearArea?.(x, z, r + 0.2);
  }
  // Felsen mitten im Wasser (Strömung bricht sich) und Eiskristalle am Ufer
  for (let i = 3; i < N - 2; i += 3) { const t = tan(i), o = (rnd() - 0.5) * hw(i) * 1.1, x = pts[i].x - t.z * o, z = pts[i].z + t.x * o, r = 0.22 + rnd() * 0.3;
    const rk = add(blob(r), rockL(0x68717f), x, wy(x, z) + r * 0.2, z); rk.scale.y = 0.75; rk.rotation.y = rnd() * 6; add(new THREE.SphereGeometry(r * 0.75, 7, 4), lam(0xf2f6ff), x, wy(x, z) + r * 0.5, z).scale.set(1, 0.35, 1);
    if (i % 2) { const f = add(new THREE.RingGeometry(r * 1.05, r * 1.6, 12).rotateX(-Math.PI / 2), foamMat, x, wy(x, z) + 0.05, z); f.material = foamMat; } }
  for (let i = 5; i < N - 1; i += 4) for (const sd of [-1, 1]) { const t = tan(i), o = sd * (hw(i) + 0.25 + rnd() * 0.3), x = pts[i].x - t.z * o, z = pts[i].z + t.x * o;
    for (let k = 0; k < 3; k++) { const h = 0.3 + rnd() * 0.55, c = add(new THREE.ConeGeometry(0.07 + rnd() * 0.05, h, 5), iceMat, x + (rnd() - 0.5) * 0.35, ground(x, z) + h / 2 - 0.02, z + (rnd() - 0.5) * 0.35); c.rotation.set((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5); } }
  for (const p of pts.map((p, i) => [p, i]).filter(([, i]) => i % 7 === 3)) clearArea?.(p[0].x, p[0].z, hw(p[1]) + 1.4);

  { // Quelle: Felsen und Eiszapfen am Anfang, am Ende ein paar Steine im Schnee
    const q = pts[0], t0 = tan(0), e = pts[N], t1 = tan(N);
    for (let k = 0; k < 7; k++) { const a = k / 6 * Math.PI - Math.PI / 2, r = 0.9 + rnd() * 0.9, d = 1.3 + rnd() * 0.8, x = q.x - t0.x * d * Math.cos(a) * 1.1 - t0.z * d * Math.sin(a) * 1.6, z = q.z - t0.z * d * Math.cos(a) * 1.1 + t0.x * d * Math.sin(a) * 1.6;
      const rk = add(blob(r), rockL(0x6a7282), x, ground(x, z) + r * 0.45, z); rk.scale.y = 0.85 + rnd() * 0.5; rk.rotation.y = rnd() * 6;
      add(new THREE.SphereGeometry(r * 0.8, 8, 5), lam(0xf2f6ff), x, ground(x, z) + r * 0.95, z).scale.set(1, 0.4, 1);
      if (k % 2) { const h = 0.6 + rnd() * 0.7; add(new THREE.ConeGeometry(0.12, h, 5), iceMat, x + t0.x * r * 0.7, ground(x, z) + r * 0.7 - h / 2, z + t0.z * r * 0.7).rotation.x = Math.PI; } }
    clearArea?.(q.x, q.z, 3.4);
    { // zugefrorener Teich am Ende: Eisscheibe in der Mulde, Felsen und Schnee am Ufer
      const P = S.pond, g = new THREE.CircleGeometry(P.r, 28), pa = g.attributes.position;
      for (let k = 1; k < pa.count; k++) { const a = Math.atan2(pa.getY(k), pa.getX(k)), f = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7); pa.setXY(k, pa.getX(k) * f, pa.getY(k) * f); }
      const rim = cvs(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.86, '#fff'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }); rim.colorSpace = THREE.NoColorSpace;   // Eisscheibe läuft weich aus
      const m = add(g, new THREE.MeshLambertMaterial({ map: iceTex(), color: 0xeef4fa, emissive: 0x10263a, transparent: true, depthWrite: false, alphaMap: rim, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), P.x, P.y + 0.06, P.z); m.rotation.x = -Math.PI / 2; m.material.map.repeat.set(3, 3);
      for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + rnd() * 0.3, d = P.r * (1.12 + rnd() * 0.25), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, r = 0.3 + rnd() * 0.45;
        const rk = add(blob(r), rockL(0x747c8a), x, ground(x, z) + r * 0.3, z); rk.scale.y = 0.7; rk.rotation.y = rnd() * 6;
        add(new THREE.SphereGeometry(r * 0.8, 8, 5), lam(0xf2f6ff), x, ground(x, z) + r * 0.6, z).scale.set(1, 0.4, 1); }
      clearArea?.(P.x, P.z, P.r + 2.5);
    }
  }

  const tc = tan(sc), nrm = { x: -tc.z, z: tc.x }, side = (x, z) => Math.sign((x - pts[sc].x) * nrm.x + (z - pts[sc].z) * nrm.z);
  const westSign = side(S.way.at(-1)[0], S.way.at(-1)[1]);   // auf dieser Seite kommt man an
  const glows = [];
  // ---- Brücklein über den Bach: flacher Holzbogen mit Geländer, Schneehauben und zwei Laternen; Höhe liefert creekLift (zählt zur Augenhöhe) ----
  const BL = hw(sc) + 1.7, cp = pts[sc], pcu = (u, v = 0) => ({ x: cp.x + nrm.x * u + tc.x * v, z: cp.z + nrm.z * u + tc.z * v });
  const cE = [-1, 1].map((sd) => { const q = pcu(sd * BL); return ground(q.x, q.z); });
  const cDeck = (u) => { const k = (Math.max(-BL, Math.min(BL, u)) + BL) / (2 * BL); return cE[0] + (cE[1] - cE[0]) * k + 0.1 + 0.6 * (1 - (u / BL) ** 2); };
  const creekUV = (x, z) => ({ u: (x - cp.x) * nrm.x + (z - cp.z) * nrm.z, v: (x - cp.x) * tc.x + (z - cp.z) * tc.z });
  const creekLift = (x, z) => { const { u, v } = creekUV(x, z); if (Math.abs(v) > 1.25 || Math.abs(u) > BL + 1.2) return 0; return Math.max(0, cDeck(u) - ground(x, z)) * Math.min(1, (BL + 1.2 - Math.abs(u)) / 1.2); };
  const onCreekBridge = (x, z) => { const { u, v } = creekUV(x, z); return Math.abs(v) < 1.7 && Math.abs(u) < BL + 1.4; };
  {
    const wood = woodL(0x9a7448), dark = woodL(0x4a3320), snow = lam(0xf4f8ff), g = new THREE.Group(); g.position.set(cp.x, 0, cp.z); g.rotation.y = Math.atan2(-nrm.z, nrm.x); root.add(g);   // lokal: x = quer über den Bach, z = längs
    const seg = (u0, u1, v, dy, sy, sz, m) => { const a = cDeck(u0) + dy, b = cDeck(u1) + dy, L = Math.hypot(u1 - u0, b - a), me2 = add(new THREE.BoxGeometry(L, sy, sz), m, (u0 + u1) / 2, (a + b) / 2, v, g); me2.rotation.z = Math.atan2(b - a, u1 - u0); return me2; };
    const st = 0.5, n = Math.ceil(2 * BL / st);
    for (let i = 0; i < n; i++) {
      const u0 = -BL + i * 2 * BL / n, u1 = u0 + 2 * BL / n;
      seg(u0, u1, 0, -0.08, 0.1, 2.0, wood);   // Bohlen (kurze Stücke bilden den Bogen)
      if (i % 2) seg(u0, u1, 0, -0.025, 0.03, 2.04, dark);
      for (const sd of [-1, 1]) { seg(u0, u1, sd * 1.0, 0.95, 0.09, 0.09, wood); seg(u0, u1, sd * 1.0, 0.5, 0.05, 0.05, dark); seg(u0, u1, sd * 1.0, 1.0, 0.045, 0.2, snow); seg(u0, u1, sd * 0.85, -0.28, 0.2, 0.14, dark); }
    }
    for (let i = 0; i <= n; i += 2) { const u = -BL + i * 2 * BL / n; for (const sd of [-1, 1]) { add(new THREE.BoxGeometry(0.09, 1.05, 0.09), dark, u, cDeck(u) + 0.45, sd * 1.0, g); if (Math.abs(u) > BL * 0.25) add(new THREE.BoxGeometry(0.06, 0.04, 0.06), snow, u, cDeck(u) + 1.0, sd * 1.0, g); } }
    for (const sd of [-1, 1]) { const u = sd * (BL + 0.1), lq = pcu(u, 1.0); add(new THREE.CylinderGeometry(0.05, 0.06, 1.6, 6), dark, u, cDeck(u) + 0.8, 1.0, g); add(new THREE.BoxGeometry(0.2, 0.26, 0.2), new THREE.MeshBasicMaterial({ color: 0xffd48a }), u, cDeck(u) + 1.75, 1.0, g);
      if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(2.4, 2.4, 1); sp.position.set(u, cDeck(u) + 1.75, 1.0); g.add(sp); glows.push(sp); } clearArea?.(lq.x, lq.z, 1.4); }
    for (let u = -BL; u <= BL; u += 0.6) for (const sd of [-1, 1]) { const q = pcu(u, sd * 1.35); playerBlockers.push({ x: q.x, z: q.z, r: 0.3 }); }   // Geländer: man kann nicht seitlich ins Wasser laufen
  }
  { const f = pts[sc]; for (const sd of [-1, 1]) { const x = f.x + nrm.x * sd * (hw(sc) + 1.2), z = f.z + nrm.z * sd * (hw(sc) + 1.2); clearArea?.(x, z, 1.4); } }

  // ---- Höhle ----
  const y0 = C.y;   // Boden am Portal (die Rinne formt glacierShape)
  const ice = new THREE.MeshPhongMaterial({ map: iceTex(), color: 0xbfe6ff, emissive: 0x174f86, emissiveIntensity: 0.9, shininess: 90, specular: 0x9fd6ff });
  const rock = fabric(new THREE.MeshLambertMaterial({ map: rockTex(), color: 0xffffff, emissive: 0x2c3850 }), 'rock');
  const cave = new THREE.Group(); root.add(cave);
  add(tube(y0, 0, true, 0.1, rnd), ice, 0, 0, 0, cave);
  add(tube(y0, 1.2, false, 0.55, rnd), rock, 0, 0, 0, cave);
  { const p0 = cen(0), M = 24, pos = [], idx = []; const inn = tube(y0, 0, true, 0, rnd).attributes.position, out = tube(y0, 1.2, false, 0, rnd).attributes.position;   // Portalrahmen: Ring zwischen Eis und Fels
    for (let j = 0; j <= M; j++) pos.push(inn.getX(j), inn.getY(j), inn.getZ(j), out.getX(j), out.getY(j), out.getZ(j));
    for (let j = 0; j < M; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); add(g, fabric(new THREE.MeshLambertMaterial({ color: 0xaab4c4, emissive: 0x2a3446, side: THREE.DoubleSide }), 'rock'), 0, 0, 0, cave); void p0; }
  { const e = cen(1), n = 24, pos = [e.x, floorY(y0, 1) + high(1) * 0.5, e.z], idx = [], g = tube(y0, 0, true, 0, rnd).attributes.position, last = 72 * 25;   // Abschlusswand
    for (let j = 0; j <= n; j++) pos.push(g.getX(last + j), g.getY(last + j), g.getZ(last + j));
    for (let j = 1; j <= n; j++) idx.push(0, j, j + 1);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals(); add(cg, new THREE.MeshPhongMaterial({ color: 0x9fdcff, emissive: 0x1b5a96, side: THREE.DoubleSide, shininess: 80 }), 0, 0, 0, cave); }
  // Eisboden: folgt dem gerenderten Gelände (ground), damit nichts durchschaut
  { const M = 72, K = 6, M0 = 7, P = [], I = [], Cc = []; for (let i = -M0; i <= M; i++) { const t = i / M, c = cen(t), w = halfW(Math.max(0, t)) + 1.0 + (t < 0 ? 1.2 * (1 + t * M / M0) : 0); for (let k = 0; k <= K; k++) { const o = (-1 + 2 * k / K) * w, x = c.x + RX * o, z = c.z + RZ * o; P.push(x, Math.min(ground(x, z), t > 0 ? floorY(y0, t) : 1e9) + (t < 0.1 ? 0.14 : 0.06), z);
        const al = ss(-M0 / M, 0.03, t) * (t < 0.1 ? 1 - ss(0.0, 0.55, Math.abs(o) / w) * (1 - ss(0, 0.1, t)) : 1); Cc.push(1, 1, 1, al); }   // Auslauf vor dem Portal: der Eisboden blendet weich in den Schnee aus, keine gerade Kante
      if (i < M) for (let k = 0; k < K; k++) { const q = (i + M0) * (K + 1) + k, r = q + K + 1; I.push(q, r, q + 1, q + 1, r, r + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 4)); g.setIndex(I); g.computeVertexNormals();
    add(g, new THREE.MeshPhongMaterial({ color: 0xcbeaff, vertexColors: true, transparent: true, depthWrite: false, emissive: 0x1d5a8e, shininess: 40, specular: 0x4a7aa0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 0, 0, 0, cave); }
  // Eiszapfen am Portal und Kristalle an den Wänden
  const cone = new THREE.ConeGeometry(1, 1, 6), crysM = new THREE.MeshBasicMaterial({ color: 0xa8e6ff, transparent: true, opacity: 0.85 }), crysW = new THREE.MeshBasicMaterial({ color: 0xff9ad8, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 26; i++) { const t = 0.01 + 0.04 * rnd() + (i % 2) * 0.01, c = cen(t), u = -0.8 + 1.6 * rnd(), a = Math.sqrt(1 - u * u), l = 0.4 + rnd() * 0.6;   // Zapfen hängen von der Decke
    const m = add(cone, new THREE.MeshPhongMaterial({ color: 0xd8f2ff, emissive: 0x2a6aa0, shininess: 100 }), c.x + RX * u * halfW(t), floorY(y0, t) + high(t) * a - l / 2 + 0.05, c.z + RZ * u * halfW(t), cave); m.scale.set(0.09 + rnd() * 0.07, l, 0.09 + rnd() * 0.07); m.rotation.x = Math.PI; }
  for (let i = 0; i < 16; i++) { const t = 0.12 + i * 0.055, c = cen(t), sd = i % 2 ? 1 : -1, w = halfW(t) - 0.05, h = 0.5 + rnd() * 0.9, cluster = i % 5 === 4;
    for (let k = 0; k < 3; k++) { const m = add(cone, cluster ? crysW : crysM, c.x + RX * sd * (w - 0.1 + k * 0.05), floorY(y0, t) + 0.35 + k * 0.2, c.z + RZ * sd * (w - 0.1 + k * 0.05), cave); m.scale.set(0.1 + rnd() * 0.08, h * (1 - k * 0.2), 0.1 + rnd() * 0.08); m.rotation.z = -sd * (0.6 + rnd() * 0.5) * (k - 1) * 0.5 + sd * 0.35; m.rotation.y = rnd() * 6; }
    if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: cluster ? 0xff8ad8 : [0x7fd0ff, 0xffd08a, 0x9ab0ff][i % 3], transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(c.x + RX * sd * (w - 0.3), floorY(y0, t) + 1.1, c.z + RZ * sd * (w - 0.3)); sp.scale.set(1.9, 1.9, 1); cave.add(sp); glows.push(sp); } }
  const light = new THREE.PointLight(0x8fd4ff, 0, 16, 1.6); { const c = cen(0.55); light.position.set(c.x, floorY(y0, 0.55) + 2, c.z); cave.add(light); }
  const hall = cen(0.9); const heart = add(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: 0xbff0ff }), hall.x, floorY(y0, 0.9) + 1.35, hall.z, cave); heart.scale.y = 1.5;   // das Herz des Gletschers
  if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9fe0ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(4, 4, 1); heart.add(sp); }
  const trollAt = (() => { const c = cen(0.88), w = halfW(0.88) - 1.5, f = cen(0.74); return { x: c.x + RX * w, z: c.z + RZ * w, f }; })();   // Brummel sitzt am Rand der Haupthalle und schaut zum Eingang
  let atmoRef = null;
  const troll = createSnowTroll({ parent: cave, x: trollAt.x, y: floorY(y0, 0.88), z: trollAt.z, face: trollAt.f, out: { x: RX, z: RZ }, player, playerBlockers, things, audio, hearts, onThing, toast, glowTex, wisps: () => atmoRef?.info().wisps || 0 });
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
  sign('🧊 Gletscherhöhle', C.x - FX * 7.5 + RX * 3.6, C.z - FZ * 7.5 + RZ * 3.6, Math.atan2(FX, FZ) + Math.PI, 1.6);

  // ---- Brücke über das Gleis: durchgehende Balken (Deck, Geländer), Stützen nur außerhalb der Gleisbreite; Höhe über dem Boden liefert bridgeLift (zählt in world.js zur Augenhöhe) ----
  const Bg = S.bridge, Lr = BLR, FL = 3.2, gB = ground(Bg.x, Bg.z), top = gB + Bg.h, pt = (u, v = 0) => ({ x: Bg.x + Bg.dx * u - Bg.dz * v, z: Bg.z + Bg.dz * u + Bg.dx * v });
  const gE = [-1, 1].map((sd) => { const q = pt(sd * Lr); return ground(q.x, q.z); });
  const deckY = (u) => { const a = Math.abs(u); return a <= FL ? top : a >= Lr ? gE[u < 0 ? 0 : 1] : top + (gE[u < 0 ? 0 : 1] - top) * (a - FL) / (Lr - FL); };
  const bridgeLift = (x, z) => { const u = (x - Bg.x) * Bg.dx + (z - Bg.z) * Bg.dz, v = -(x - Bg.x) * Bg.dz + (z - Bg.z) * Bg.dx; if (Math.abs(v) > 1.55 || Math.abs(u) > Lr + 1.5) return 0; return Math.max(0, deckY(u) - ground(x, z)) * Math.min(1, (Lr + 1.5 - Math.abs(u)) / 1.5); };   // am Ende 1,5 m sanft ausblenden statt Absatz (sonst blockiert die Stufenhöhe)
  {
    const plank = woodL(0x9a7448), dark = woodL(0x4a3320), snow = lam(0xf2f6ff), KU = [-Lr, -FL, FL, Lr];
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
  const E = S.top.at(-1), TOPEND = { x: E[0], z: E[1] }, E1 = S.top.at(-4), SUMYAW = Math.atan2(E1[0] - E[0], E1[1] - E[1]);   // Gipfelschild schaut dem Ankommenden entgegen
  { const g = new THREE.Group(); g.position.set(E[0] + 2.5, ground(E[0] + 2.5, E[1] - 1.5), E[1] - 1.5); root.add(g); const wood = woodL(0x6a4a2c), stone = rockL(0x7d8795), cap = lam(0xf2f6ff);
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, r = 0.5 + rnd() * 0.4, m = add(blob(r), stone, Math.cos(a) * 1.1, r * 0.35, Math.sin(a) * 1.1, g); m.scale.y = 0.75; m.rotation.y = rnd() * 6; if (k % 2) add(new THREE.SphereGeometry(r * 0.8, 8, 5), cap, Math.cos(a) * 1.1, r * 0.78, Math.sin(a) * 1.1, g).scale.set(1, 0.35, 1); }
    add(new THREE.BoxGeometry(0.2, 3.4, 0.2), wood, 0, 1.9, 0, g); add(new THREE.BoxGeometry(1.4, 0.2, 0.2), wood, 0, 2.7, 0, g); add(new THREE.BoxGeometry(0.28, 0.1, 0.28), cap, 0, 3.64, 0, g); playerBlockers.push({ x: g.position.x, z: g.position.z, r: 1.5 });
    for (const sd of [-1, 1]) { const x = E[0] + 2.5 + sd * 4.2, z = E[1] - 1.5 + 1.2, b = new THREE.Group(); b.position.set(x, ground(x, z), z); b.rotation.y = -sd * 0.35; root.add(b); add(new THREE.BoxGeometry(1.7, 0.1, 0.5), wood, 0, 0.5, 0, b); add(new THREE.BoxGeometry(1.7, 0.45, 0.08), wood, 0, 0.8, -0.25, b); for (const px of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.1, 0.5, 0.4), wood, px, 0.25, 0, b); playerBlockers.push({ x, z, r: 0.7 }); clearArea?.(x, z, 1.2); }
    for (let k = 0; k < 7; k++) { const x = E[0] + 2.5 + (rnd() - 0.5) * 11, z = E[1] - 4 - rnd() * 3, r = 0.5 + rnd() * 0.8, m = add(blob(r), stone, x, ground(x, z) + r * 0.3, z); m.scale.y = 0.7; add(new THREE.SphereGeometry(r * 0.8, 8, 5), cap, x, ground(x, z) + r * 0.62, z).scale.set(1, 0.4, 1); }
    clearArea?.(g.position.x, g.position.z, 5);
    sign('🏔 Gipfelplatz – Gletscherpfad geschafft!', E[0] + 0.2, E[1] + 1.4, SUMYAW, 2.2); }

  // ---- Portal: Felsbrocken rahmen den Bogen, sonst sieht der Mantel wie ein glatter Tunnel aus ----
  for (const [R, Y, n, big] of [[2.7, 3.7, 11, 0.45], [3.3, 4.2, 9, 0.6], [4.0, 4.9, 8, 0.75]]) for (let k = 0; k < n; k++) {
    const a = (k + 0.5 * (R > 3)) / (n - 0.001) * Math.PI, r = big * (0.7 + rnd() * 0.55), px = C.x + Math.cos(a) * (R + (rnd() - 0.5) * 0.5), py = C.y - 0.6 + Math.sin(a) * (Y + (rnd() - 0.5) * 0.3), pz = C.z - 0.2 - R * 0.1 + rnd() * 0.5;
    const m = add(blob(r), rockL([0x8d9199, 0x9b978f, 0x82899a, 0xa39f98][k % 4]), px, Math.max(py, ground(px, pz) + r * 0.3), pz); m.scale.set(1.15, 0.9, 0.85); m.rotation.set(rnd() * 0.7, rnd() * 6, rnd() * 0.7);
    if (rnd() < 0.9 && py > C.y + 1.0) add(new THREE.SphereGeometry(r * 0.85, 8, 5), lam(0xf2f6ff), px, py + r * 0.55, pz).scale.set(1.25, 0.36, 0.95);
  }

  // ---- Abgründe: dunkle Felsbrocken an der Kante, Pfosten mit Seil davor, Warnschild am ersten ----
  { const darkRock = rockL(0x6c7584), post = woodL(0x6a4326), rope = lam(0xcfc3a0), lipRock = new THREE.DodecahedronGeometry(1, 0);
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
  let lastGood = null, caveWas = false, time = 0, hintT = -99, wetHits = 0;
  createTrailForest({ root, ground, playerBlockers, keep: glacierKeep });
  const atmo = createAtmosphere({ root, player, ground, audio, puff: (p, n) => puff?.(new THREE.Vector3(p.x, p.y, p.z), n), onThing, glowTex });
  atmoRef = atmo;
  const life = createTrailLife({ scene, player, ground, playerBlockers, clearArea, things, keys, joy, audio, puff: (p, n) => puff?.(new THREE.Vector3(p.x, p.y, p.z), n), onThing, glowTex });
  let mist = 0;
  function tick(t, dt) {
    life.tick(t, dt); atmo.tick(t, dt); troll.tick(t, dt); mist -= dt; if (mist < 0) { mist = 0.7; const e = S.creek.at(-1); if (puff && Math.hypot(player.x - e[0], player.z - e[1]) < 45) puff(new THREE.Vector3(e[0], ground(e[0], e[1]) + 0.3, e[1]), 2); }   // Gischt, wo der Bach in den Teich fällt
    time += dt; waterMat.map.offset.y -= dt * 0.35; foamMat.map.offset.y -= dt * 0.9;
    if (!rec.top && Math.hypot(player.x - TOPEND.x, player.z - TOPEND.z) < 5) { rec.top = true; save(); toast('🏔 Bergstation erreicht – der ganze Gletscherpfad ist geschafft!'); hearts?.({ x: player.x, y: player.y ?? 0, z: player.z }, 8); }
    const dx = player.x - C.x, dz = player.z - C.z, far = Math.hypot(player.x - cc.x, player.z - cc.z) > 40 && Math.hypot(dx, dz) > 45;
    for (const g of glows) g.material.opacity = 0.26 + 0.07 * Math.sin(time * 1.3 + g.position.x);
    heart.rotation.y += dt * 0.8; heart.position.y += Math.sin(time * 1.7) * dt * 0.05;
    if (far) { light.intensity = 0; return; }
    const inside = inCave(player.x, player.z); light.intensity += ((inside ? 9 : 4) - light.intensity) * Math.min(1, dt * 3);
    if (inside !== caveWas) { caveWas = inside; audio?.cave?.(inside); if (inside && !rec.heart) toast('❄️ Die Gletscherhöhle: Das Eis leuchtet – geh bis ganz nach hinten!'); }
    if (inside && !rec.heart && Math.hypot(player.x - hall.x, player.z - hall.z) < 2.2) { rec.heart = true; save(); toast('💙 Du hast das Herz des Gletschers gefunden!'); hearts?.({ x: player.x, y: player.y ?? 0, z: player.z }, 8); }
    if (player.jy > 0.03) return;
    if (nearWater(player.x, player.z) && !onCreekBridge(player.x, player.z)) {   // Wasser ist eisig: zurück ans Ufer, der Hinweis zeigt die Brücke
      if (lastGood) { player.x = lastGood.x; player.z = lastGood.z; } player.vx = player.vz = 0; wetHits++;
      if (time - hintT > 8) { hintT = time; toast('💧 Das Wasser ist eiskalt – nimm das Brücklein.'); }
      return;
    }
    lastGood = { x: player.x, z: player.z };
  }
  return {
    wayA, wayA2, wayB, wayC, tick, rec, life, atmo, troll, place: { x: C.x, z: C.z }, cross: { x: cc.x, z: cc.z }, caveAt: (t) => ({ ...cen(t), y: floorY(y0, t) }), hall,
    bankAt: (sd) => pcu(sd * (BL + 2.2)), blocked: glacierKeep, get lift() { return Math.max(bridgeLift(player.x, player.z), creekLift(player.x, player.z)) + life.lift; }, bridge: { ...Bg, top },
    free: (x, z, r) => !nearWater(x, z) && Math.hypot(x - cc.x, z - cc.z) > 6 + r && nearest(x, z).d > halfW(nearest(x, z).t) + 3 + r,
    info: () => ({ ...rec, wetHits, creekLift: +creekLift(player.x, player.z).toFixed(2), cu: (({ u, v }) => ({ u: +u.toFixed(2), v: +v.toFixed(2) }))(creekUV(player.x, player.z)), bridgeCreek: { x: cp.x, z: cp.z, len: +(2 * BL).toFixed(1) }, inCave: inCave(player.x, player.z), west: westSign, lift: +bridgeLift(player.x, player.z).toFixed(2) }),
  };
}
