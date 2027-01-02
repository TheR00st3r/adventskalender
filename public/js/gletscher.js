// Gletscherpfad an der Außenflanke des Ostkamms (Issue #12): Wanderweg vom Ende des Skiwegs hinauf, ein halb zugefrorener Bergbach mit Trittsteinen
// (Steinehüpfen: Felsen sind sicher, Eisschollen kippen nach gut einer Sekunde) und die begehbare Gletscherhöhle mit leuchtendem Eis und einer Eishalle am Ende.
// Plätze und Wegpunkte stehen in plaetze.js (PLAETZE.gletscher). Alles prozedural, eigene Zufallsfolge (feste Startwerte): das übrige Dorf verschiebt sich nicht.
// Höhle: glacierShape() ebnet im Gelände eine Rinne mit leicht ansteigendem Boden (die Höhe kommt wie spurShape schon beim Aufbau ins Gelände), darüber liegen
// Eisröhre (innen) und Felsmantel (außen) als Netz. Kollision: Kreise an beiden Wänden. Der Bach ist ein Band (Wasser + Eisränder) knapp über dem Boden.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAETZE } from './plaetze.js';
import { kotaWay } from './kota.js';
import { toast } from './ui.js';
import { createTrailLife, lifeKeep } from './gletscherleben.js';
import { createTales, taleKeep, taleSites } from './gletschermaerchen.js';
import { createTrailForest } from './gletscherwald.js';
import { createSnowTroll } from './schneetroll.js';
import { createAtmosphere } from './gletscheratmo.js';
import { fabric, FN, U as DETAIL, powder } from './detail.js';
import { modelPart } from './models.js';

const S = PLAETZE.gletscher, C = S.cave;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const cvs = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };

// ---------- Höhle: Mittellinie, Boden und Querschnitt als Funktion des Wegs t (0 Portal … 1 Ende) ----------
const dl = Math.hypot(C.dx, C.dz), FX = C.dx / dl, FZ = C.dz / dl, RX = -FZ, RZ = FX;   // Vorwärts und rechts (rechts = Vorwärts × Hoch)
const cen = (t) => { const b = C.bend * Math.sin(t * Math.PI * 2) * ss(0, 0.2, t) * (1 - ss(0.4, 0.55, t)); return { x: C.x + FX * C.len * t + RX * b, z: C.z + FZ * C.len * t + RZ * b }; };   // die Halle liegt gerade
// Gang (2 m breit, 3 m hoch) bis t ≈ 0,56, dahinter die runde Haupthalle: Kuppel um t = TC mit Radius HR, die sich am Ende (t = 1) schließt.
// g: Aufmaß der Außenhaut (deren Kuppel schließt erst bei 1 + g / len, so bleibt auch sie hinten zu)
const TC = 0.78, RT = 0.22, HR = 7, HH = 6.3;
const bump = (t, g = 0) => { const k = (t - TC) / (RT + g / C.len); return Math.sqrt(Math.max(0, 1 - k * k)); };
const halfW = (t, g = 0) => { const d = (HR + g) * bump(t, g); return t < TC ? Math.max(2 + g, d) : d; };
const high = (t, g = 0) => { const d = (HH + 1.2 * g) * bump(t, g); return t < TC ? Math.max(3 + 1.2 * g, d) : d; };
const floorY = (y0, t) => y0 + C.rise * Math.min(1, t / (TC - RT));   // der Gang steigt, die Halle ist eben
const SAMP = Array.from({ length: 41 }, (_, i) => ({ t: i / 40, ...cen(i / 40) }));
function nearest(x, z) {   // nächster Punkt der Mittellinie; t ist stetig (Scheitel der Parabel durch drei Abstände, zweimal), sonst stiege der Boden im Gang in Stufen
  let b = SAMP[0], d = 1e9; for (const p of SAMP) { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; b = p; } }
  const q2 = (t) => { const c = cen(t); return (c.x - x) ** 2 + (c.z - z) ** 2; }; let t = b.t;
  for (const k of [0.02, 0.006, 0.002]) { const m = Math.max(k, Math.min(1 - k, t)), q0 = q2(m - k), q1 = q2(m), q3 = q2(m + k), n = q0 - 2 * q1 + q3; if (n > 1e-9) t = Math.max(0, Math.min(1, m + Math.max(-0.03, Math.min(0.03, k * (q0 - q3) / (2 * n))))); }
  return { t, d: Math.sqrt(q2(t)) };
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
  return (_tr = { X0, Z0, NX, NZ, D, H, Q, C: ptsC, len: L.at(-1), lc });
}
function trail(x, z, h) {
  if (x < -150 || x > 70 || z > -25 || z < -360) return h;
  const T = trasse(), fx = x - T.X0, fz = z - T.Z0; if (fx < 0 || fz < 0 || fx >= T.NX - 1 || fz >= T.NZ - 1) return h;
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = j * T.NX + i, at = (A) => (A[a] * (1 - tx) + A[a + 1] * tx) * (1 - tz) + (A[a + T.NX] * (1 - tx) + A[a + T.NX + 1] * tx) * tz;
  const d = at(T.D); if (d >= 8) return h;
  // der Weg folgt dem Hang: Einschnitt ja, Aufschüttung abseits nur bis 3,5 m (kein hoher Damm) – unter dem Weg selbst (bis 2,8 m) aber voll und mit
  // weicher Böschung, sonst hängt seine Talseite am Steilhang (z. B. an der Flanke des Höhlenhügels)
  const fill = at(T.H) > h;
  return h + Math.max(at(T.Q), Math.min(3.5 + 8 * (1 - ss(2.8, 7, d)), at(T.H) - h)) * (fill ? 1 - ss(2.6, 8, d) : 1 - ss(2.2, 6.5, d));
}
// Terrassen der Märchenstationen: jede steht auf ebenem Schnee in Höhe des Weges davor, der Hang läuft ringsum weich aus. Der Weg selbst (auch benachbarte Kehren) bleibt, wie er ist.
let _ter = null;
function terraces(x, z, h) {
  const T = trasse(), at = (A, x, z) => { const fx = x - T.X0, fz = z - T.Z0, i = Math.floor(fx), j = Math.floor(fz), a = j * T.NX + i, tx = fx - i, tz = fz - j; return i < 0 || j < 0 || i >= T.NX - 1 || j >= T.NZ - 1 ? 99 : (A[a] * (1 - tx) + A[a + 1] * tx) * (1 - tz) + (A[a + T.NX] * (1 - tx) + A[a + T.NX + 1] * tx) * tz; };
  _ter ||= taleSites.map((s) => ({ ...s, y: at(T.H, s.px, s.pz) }));
  for (const s of _ter) { if (Math.abs(x - s.x) > 13 || Math.abs(z - s.z) > 13) continue;
    const dx = s.px - s.x, dz = s.pz - s.z, t = Math.max(0, Math.min(1, ((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz))), d = Math.hypot(s.x + dx * t - x, s.z + dz * t - z), R = s.r + 0.7;
    if (d < R + 4) h += (s.y - h) * (1 - ss(R, R + 4, d)) * ss(1.7, 3.2, at(T.D, x, z)); }
  return h;
}
/** Feine Bodenstücke unter den Terrassen (Kästen auf dem 3-m-Gitter), soweit dort nicht schon feiner Boden liegt */
export const taleGround = () => { const out = [], hit = (a, b) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
  for (const s of taleSites) { const R = s.r + 2.6, b = [Math.floor((s.x - R) / 3) * 3, Math.ceil((s.x + R) / 3) * 3, Math.floor((s.z - R) / 3) * 3, Math.ceil((s.z + R) / 3) * 3]; for (const o of PLAETZE.gletscherBoden.concat(out)) if (hit(b, o)) { if (b[0] >= o[0] && b[1] <= o[1] && b[2] >= o[2] && b[3] <= o[3]) b[1] = b[0];   // liegt schon ganz in einem feinen Kasten
      else [[1, o[0]], [0, o[1]], [3, o[2]], [2, o[3]]].map(([k, v]) => [Math.abs(b[k] - v), k, v]).sort((p, q) => p[0] - q[0])[0].slice(1).reduce((k, v) => { b[k] = v; }); }   // sonst an der nächsten Kante abschneiden
    if (b[1] > b[0] && b[3] > b[2]) out.push(b); }
  return out; };
// Felstunnel: hinter der Höhle quert der obere Weg den Hügel über der Eisröhre. Dort bleibt im Gelände ein Einschnitt für den Weg offen, darüber wölbt sich ein Fels (siehe createGlacier).
const TUN = { a: 12.5, b: 24.5, w: 1.75, h: 2.8 };   // Anfang und Ende auf dem oberen Weg in Metern, halbe Breite und Höhe innen
function onTop(x, z) {   // Abstand zum oberen Weg im Bereich des Tunnels (d), Weghöhe dort (y) und Lage auf dem Weg in Metern (at)
  const o = { d: 99, y: 0, at: 0 }; if (x < -45 || x > -8 || z < -245 || z > -215) return o; const C = trasse().C;
  for (let i = 0; i < 40; i++) { const p = C[i], q = C[i + 1], dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz))), d = Math.hypot(p.x + dx * t - x, p.z + dz * t - z); if (d < o.d) { o.d = d; o.at = i + t; } }
  const f = o.at / 3, k = Math.floor(f); o.y = S.topY[k] + (S.topY[k + 1] - S.topY[k]) * (f - k); return o;
}
export const trassenInfo = () => { const T = trasse(); return { len: T.len, lc: T.lc }; };
// Westhang: Rampe vom Tiefland (Nord) hinauf zur Kronenhöhe des Westkamms (Süd); der Kamm bleibt als Schirm zum Funpark
function massiv(x, z, h) {
  const M = S.massiv; if (x < M.x0 - 4 || x > M.x1 + 10 || z > M.zN + 12 || z < M.zS - 6 - (M.y1 + 4) / 0.8) return h;
  const t = Math.max(0, Math.min(1, (M.zN - z) / (M.zN - M.zS))), wave = 1.4 * Math.sin(x * 0.11 + z * 0.07) * Math.sin(z * 0.13 + 1) * ss(0.05, 0.3, t);
  // hinter der Krone (südlich zS): 6 m eben, dann eine gleichmäßige Flanke (80 %) ins Tiefland statt einer Abbruchkante neben dem oberen Weg
  const tgt = M.y0 + (M.y1 - M.y0) * t + wave - 0.8 * Math.max(0, M.zS - 6 - z), w = ss(M.x0, M.x0 + 16, x) * (1 - ss(M.x1, M.x1 + 8, x)) * (1 - ss(M.zN, M.zN + 12, z));
  return h + Math.max(0, tgt - h) * w;
}
// Brückenrampen: Damm unter dem Deck, Böschung seitlich; Endhöhen kommen aus dem Gelände vor der Rampe (base), nicht aus ground() (sonst Kreislauf)
const BRL = S.bridge.halfLength, BFL = 3.2;
let _br = null;
function bridgeY(base) {
  if (_br || !base) return _br;
  const B = S.bridge, at = (u) => { const x = B.x + B.dx * u, z = B.z + B.dz * u; return glacierBody(x, z, base(x, z)); };
  const yc = at(0); return (_br = { top: yc + B.h, e: [at(-BRL), at(BRL)] });
}
export const resetBridge = () => { _br = null; };   // world.js ruft das, sobald Gleis und Skiweg im Gelände sind (frühere Höhenabfragen kennen sie noch nicht)
export const bridgeDeckY =(u) => { const a = Math.abs(u), { top, e } = _br, g = e[u < 0 ? 0 : 1]; return a <= BFL ? top : a >= BRL ? g : top + (g - top) * (a - BFL) / (BRL - BFL); };
export function glacierShape(x, z, h, base) {
  h = glacierBody(x, z, h); bridgeY(base);
  const B = S.bridge, dx = x - B.x, dz = z - B.z; if (Math.abs(dx) > 40 || Math.abs(dz) > 40) return h;
  const u = dx * B.dx + dz * B.dz, v = -dx * B.dz + dz * B.dx, a = Math.abs(u); if (a > BRL + 5 || Math.abs(v) > 6) return h;
  const wu = ss(BFL + 2, BFL + 6, a) * (1 - ss(BRL, BRL + 5, a)), wv = 1 - ss(2.2, 5.8, Math.abs(v));
  return h + (bridgeDeckY(Math.min(a, BRL) * Math.sign(u)) - 0.45 * (1 - ss(BRL - 3, BRL + 1, a)) - h) * wu * wv;
}
function glacierBody(x, z, h) {
  h = massiv(x, z, h);
  { const B = S.bridge, f = ss(12, 22, Math.hypot(x - B.x, z - B.z)); h = h + (terraces(x, z, trail(x, z, abgrund(x, z, h))) - h) * f; }   // am Gleis bleibt das Gleisbett, wie es ist
  { const P = S.pond, d = Math.hypot(x - P.x, z - P.z), R = P.r * 1.3 + 0.6; if (d < R + 2.2) h += (P.y - 0.05 - h) * (1 - ss(R, R + 2, d)); }   // Eisscheibe (bis 1,19 r) liegt ganz in der ebenen Mulde   // Mulde für den Teich
  if (x < C.x - 40 || x > C.x + 25 || z < C.z - 56 || z > C.z + 14) return h;
  const { t, d } = nearest(x, z); if (d > 24) return h;
  // Boden bis 4,5 m hinter der Wand eben: das gezeichnete Gelände ist ein 3-m-Raster, jedes Dreieck mit einer Ecke im Anstieg ragt sonst innen durch den Eisboden
  h += (floorY(C.y, t) - h) * (1 - ss(halfW(t) + 4.5, halfW(t) + 10, d));
  const T = onTop(x, z); h += (T.y - h) * (1 - ss(2.6, 3.8, T.d)) * ss(TUN.a - 2.5, TUN.a, T.at) * (1 - ss(TUN.b, TUN.b + 2.5, T.at));   // Tunnelboden eben, die Kanten liegen im Fels
  const roof = floorY(C.y, t) + high(t) + 2.3;   // Hügel über der Röhre (nach der Rinne aufgesetzt): der Felsmantel soll nirgends frei im Hang stehen
  if (roof > h) h += (roof - h) * ss(0.07, 0.24, t) * ss(halfW(t) + 4.5, halfW(t) + 6.5, d) * ss(3, 4.2, T.d) * (1 - ss(halfW(t) + 7 + 1.3 * ss(0.05, 0.25, t), halfW(t) + 11, d));   // in der Röhre bleibt der Boden begehbar
  // Haupthalle: rund um die Kuppel eben, dahinter ein Wall, der in den Hang übergeht (nach der Mittellinie allein läge hinter dem Ende eine Grube)
  const hc = cen(TC), r = Math.hypot(x - hc.x, z - hc.z), fl = floorY(C.y, 1);
  if (r < HR + 16 && !(t < TC && d < halfW(t) + 4.5)) { const hv = fl + (HH + 1.5) * ss(HR + 4.5, HR + 7, r), hm = hv + (h - hv) * ss(HR + 8, HR + 16, r); h = r < HR + 4.5 ? fl : Math.max(h, hm); }
  return h;
}

// Freizuhaltende Flächen (Höhle samt Mantel, Bach, Weg): der Wald im Skigebiet (skihang.js) und die Welt-Bäume weichen. x / z in Weltkoordinaten
const SEG = []; for (const [pts, m] of [[S.way, 2.4], [S.after, 2.4], [S.top, 2.6], [S.creek, 4.2], [[S.creek.at(-1), [S.pond.x, S.pond.z]], 5]]) for (let i = 1; i < pts.length; i++) SEG.push([...pts[i - 1], ...pts[i], m]);
{ const B = S.bridge, e = 16 + 7; SEG.push([B.x - B.dx * e, B.z - B.dz * e, B.x + B.dx * e, B.z + B.dz * e, 7]); }   // Brücke samt Rampenfüßen und Wegbogen dahinter (BRL = 16)
{ const C = kotaWay(S.top.map(([x, z]) => ({ x, z }))); for (let d = TUN.a; d < TUN.b; d += 4) { const p = C.at(d), q = C.at(Math.min(TUN.b, d + 4)); SEG.push([p.x, p.z, q.x, q.z, 5.5]); } }
export function glacierKeep(x, z, r = 0) {
  if (x < -150 || x > 70 || z < -370 || z > -30) return false;
  if (x > C.x - 40 && z < C.z + 14) { const n = nearest(x, z); if (n.d < halfW(n.t) + 4.2 + r && (x - C.x) * FX + (z - C.z) * FZ > -5) return true; }
  if (lifeKeep(x, z, r) || taleKeep(x, z, r)) return true;
  return SEG.some(([ax, az, bx, bz, m]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - x, az + dz * t - z) < m + r; });
}

// ---------- Netz der Höhle: Röhre mit halbrundem Querschnitt, um die Mittellinie gezogen ----------
function tube(y0, grow, inward, noise, rnd) {   // der Wandfuß (j = 0, N) reicht 0,7 m unter den Boden: keine Spalte, wo das Gelände etwas tiefer liegt
  const M = 128, N = 32, pos = [], uv = [], idx = [], tmax = 1 + grow / C.len;   // läuft bis zum Kuppelscheitel hinten: die Röhre ist dort geschlossen
  for (let i = 0; i <= M; i++) { const t = i / M * tmax, edge = i > 0 && i < M ? Math.min(1, halfW(t, grow) / 1.5) : 0, c = cen(t), hw = halfW(t, grow), hh = high(t, grow), fy = floorY(y0, t);
    for (let j = 0; j <= N; j++) { const u = -Math.cos(Math.PI * j / N), a = Math.sin(Math.PI * j / N), n = edge * noise * (Math.sin(t * 53 + j * 0.55) + Math.sin(t * 23 - j * 0.9 + 1) + 0.6 * Math.sin(t * 95 + j * 1.3)) * (j === 0 || j === N ? 0.3 : 1);   // weiche, langwellige Beulen statt Zacken
      pos.push(c.x + RX * u * (hw + n), fy + hh * a + n * a - (j === 0 || j === N ? 0.7 : 0), c.z + RZ * u * (hw + n)); uv.push(j / N * 2, t * C.len / 4); } }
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
// ---------- Leuchtendes Gletschereis (Shader, Weltraum): Auswaschungsmulden (Zellen mit hellen Graten), wellige Jahresschichten, langsam wandernde
// Polarlicht-Tönung, darüber huschende Lichtadern (Kaustik) und ein heller Saum an streifenden Flächen. cells = Mulden (Wände), sonst glatter (Boden).
const ICE_T = { value: 0 };
const ICE_FN = FN + /* glsl */`
uniform float uIceT; varying vec3 vIw, vIn;
vec3 iH3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
vec2 iCells(vec3 p) { vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(float(x), float(y), float(z)); float d = length(g + iH3(i + g) - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return vec2(d1, d2); }`;
const ICE_FRAG = /* glsl */`{
  vec3 p = vIw; float T = uIceT;
  float strata = fN(vec3(p.x * 0.35, p.y * 2.6 + fN(p * 0.45) * 3.5, p.z * 0.35));
  float ceilF = smoothstep(0.1, -0.9, vIn.y);
#ifdef ICE_CELLS
  vec2 c = iCells(p * 0.95 + fN(p * 0.5) * 0.9); float dimple = smoothstep(0.0, 0.9, c.x), rim = (1.0 - smoothstep(0.0, 0.18, c.y - c.x)) * 0.5;
#else
  float dimple = 0.5 + 0.5 * fN(p * 0.9), rim = 0.0;
#endif
  vec3 deep = vec3(0.03, 0.2, 0.52), mid = vec3(0.14, 0.58, 0.9), pale = vec3(0.7, 0.95, 1.0);
  vec3 base = mix(deep, mid, dimple * dimple * 0.8 + strata * 0.2); base = mix(base, pale, rim * 0.3 + ceilF * 0.12 + smoothstep(0.7, 0.95, strata) * 0.25);
  float a = fN(p * 0.16 + vec3(0.0, T * 0.05, T * 0.035));
  base *= mix(vec3(1.0), mix(vec3(0.35, 1.05, 0.85), vec3(0.95, 0.6, 1.05), smoothstep(0.4, 0.72, a)), 0.4);
  float cau = smoothstep(0.58, 0.9, fN(p * 0.55 + vec3(T * 0.12, T * 0.05, T * 0.09))) * (0.6 + 0.4 * sin(T * 0.8 + p.y));
  float fres = pow(clamp(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.5);
  diffuseColor.rgb = base * 0.18;
  totalEmissiveRadiance = uIceGlow * (base * (0.26 + 0.14 * strata) + vec3(0.5, 0.88, 1.0) * (cau * 0.28 + fres * 0.08));
}`;
function iceGlow(mat, cells = true, glow = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uIceT = ICE_T; sh.uniforms.uIceGlow = { value: glow };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIw, vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIw = (modelMatrix * vec4(transformed, 1.0)).xyz; vIn = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uIceGlow;\n' + (cells ? '#define ICE_CELLS\n' : '') + ICE_FN).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + ICE_FRAG);
  };
  mat.customProgramCacheKey = () => 'iceglow-' + cells; mat.needsUpdate = true; return mat;
}
// Gletschereis von außen (Shader, Weltraum): gewellte Jahresschichten, senkrechte Spalten, in denen es tiefblau wird, Schneeleisten auf den Absätzen und raue Oberfläche. Was snowCap weiß färbt, bleibt Schnee.
function iceSkin(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDet = DETAIL;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIw, vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIw = (modelMatrix * vec4(transformed, 1.0)).xyz; vIn = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIw, vIn; uniform float uDet; float iceH = 0.0;\n' + FN).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 p = vIw; float ice = 1.0 - smoothstep(0.6, 0.85, vColor.r), wave = fN(p * 0.4) * 3.0;
  float strata = fN(vec3(p.x * 0.3, p.y * 2.4 + wave, p.z * 0.3)), big = fN(p * 0.55 + 7.0);
  float crack = 1.0 - smoothstep(0.0, 0.09, abs(fN(vec3(p.x * 1.5, p.y * 0.45, p.z * 1.5) + 3.0) - 0.5));
  float fine = fN(p * 7.0), ledge = max(smoothstep(0.62, 0.74, strata + (fN(p * 1.7) - 0.5) * 0.3) * smoothstep(-0.35, 0.25, vIn.y), smoothstep(0.02, 0.2, vIn.y + (fN(p * 1.4 + 2.0) - 0.5) * 0.9 - 0.12));   // Schneeleisten auf den Schichten, oben zieht die Wechte in Zungen herunter
  vec3 c = mix(vec3(0.05, 0.22, 0.46), vec3(0.6, 0.86, 0.98), smoothstep(0.2, 0.85, strata * 0.6 + big * 0.4)) * (0.86 + 0.28 * fine);
  c = mix(c, vec3(0.01, 0.1, 0.3), crack * 0.85);
  c = mix(c, vec3(0.9, 0.94, 1.0), ledge * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, c, ice); iceH = (strata * 0.3 - crack * 0.22 + big * 0.25 + fine * 0.035 + ledge * 0.1) * (0.25 + 0.75 * ice); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uDet > 0.5) { float h = iceH * (1.0 - smoothstep(25.0, 60.0, length(vViewPosition)));
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }`);
  };
  mat.customProgramCacheKey = () => 'iceskin'; return mat;
}
// Gewachsener Fels des Tunnels: schräge Schichten, kantige Brocken (Zellen) und Korn mit Relief; aLit = Laternenschein, der die Wand auch auf der Schattenseite trifft
function tunnelRock(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDet = DETAIL;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; varying float vLit; varying vec3 vIw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIw = transformed; vLit = aLit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIw; varying float vLit; uniform float uDet; float rkH = 0.0;\n' + ICE_FN.replace(/uniform float uIceT.*\n/, '')).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 p = vIw; float k = 1.0 - smoothstep(0.6, 0.85, vColor.r), lay = fN(vec3(p.x * 0.8, (p.y + p.x * 0.25) * 2.8 + fN(p * 0.7) * 2.2, p.z * 0.8)), fine = fN(p * 14.0), mid = fN(p * 4.5 + 3.0);
  vec2 c = iCells(p * vec3(1.1, 1.7, 1.1) + (fN(p * 1.3) - 0.5) * 0.9); float gap = (1.0 - smoothstep(0.0, 0.16, c.y - c.x)) * smoothstep(0.42, 0.62, fN(p * 1.9 + 8.0));
  rkH = (lay * 0.2 + (1.0 - c.x) * 0.17 - gap * 0.05 + mid * 0.1 + fine * 0.022) * k;
  diffuseColor.rgb *= mix(1.0, (0.55 + 0.5 * lay + 0.2 * mid + 0.22 * fine) * (1.0 - 0.35 * gap), k); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uDet > 0.5) { float h = rkH * (1.0 - smoothstep(14.0, 40.0, length(vViewPosition)));
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.6, 0.26) * vLit * rkH * 2.6;');
  };
  mat.customProgramCacheKey = () => 'tunnelrock'; return mat;
}
// Findlinge vor dem Portal: Schichten, Risse und Korn nur auf dem Gestein, der Schnee obendrauf bleibt glatt
function rockSkin(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;\n' + FN).replace('#include <color_fragment>', `#include <color_fragment>
{ float k = 1.0 - smoothstep(0.6, 0.85, vColor.r), s = fN(vFp * vec3(1.6, 6.0, 1.6)), cr = 1.0 - smoothstep(0.0, 0.05, abs(fN(vFp * 3.4 + 4.0) - 0.5)), f = fN(vFp * 19.0);
  diffuseColor.rgb *= mix(1.0, (0.6 + 0.45 * s + 0.35 * f) * (1.0 - 0.45 * cr), k); }`);
  };
  mat.customProgramCacheKey = () => 'rockskin'; return mat;
}
// Färbt ein Netz nach seinen Normalen: Flächen, die nach oben schauen, tragen Schnee, steile sind Fels bzw. Eis (low-poly Kanten bleiben sichtbar)
function snowCap(g, side, lim = [0.35, 0.6], tone = () => 1, snow = [0.94, 0.97, 1.0]) {
  const N = g.attributes.normal, P = g.attributes.position, col = [];
  for (let i = 0; i < N.count; i++) { const k = ss(lim[0], lim[1], N.getY(i)), v = tone(P.getX(i), P.getY(i), P.getZ(i)); for (let c = 0; c < 3; c++) col.push(side[c] * v * (1 - k) + snow[c] * k); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
// Findling: unregelmäßig verbeulter Ikosaeder (Facetten), oben verschneit; eigene Zufallsfolge je Stein
function boulder(seed) {
  const r = seeded(seed), g = mergeVertices(new THREE.IcosahedronGeometry(1, 5).deleteAttribute('normal').deleteAttribute('uv')), P = g.attributes.position, f = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.22 * Math.sin(x * 2.1 + f[0]) * Math.cos(z * 1.8 + f[1]) + 0.14 * Math.sin(y * 3.1 + x * 1.3 + f[2]) - 0.13 * Math.abs(Math.sin(x * 3.3 + y * 1.9 + f[2]) * Math.cos(z * 3.7 - y * 1.3 + f[0])) + 0.035 * Math.sin(x * 9 + f[1]) * Math.sin(y * 11 + z * 8); P.setXYZ(i, x * k, Math.max(-0.35, y) * k * 0.75, z * k); }
  g.computeVertexNormals(); return snowCap(g, [0.42, 0.45, 0.52], [0.45, 0.7], (x, y, z) => 0.8 + 0.3 * Math.sin(x * 4 + z * 3 + f[0]));
}
function foamTex() {
  const r = seeded(9);
  return cvs(64, 256, (g, w, h) => { for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(255,255,255,${0.2 + r() * 0.35})`; g.lineWidth = 1 + r() * 2.5; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (r() - 0.5) * 12, y + 12, x + (r() - 0.5) * 12, y + 26, x + (r() - 0.5) * 6, y + 20 + r() * 30); g.stroke(); }
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.4})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2.4, 0, 7); g.fill(); } }, [1, 1]);
}

const store = { get() { try { const o = JSON.parse(localStorage.getItem('glacier') || 'null'); if (o) return { tries: o.tries | 0, falls: o.falls | 0, best: +o.best || 0, top: !!o.top }; } catch { /* egal */ } return { tries: 0, falls: 0, best: 0, top: false }; }, set(v) { try { localStorage.setItem('glacier', JSON.stringify(v)); } catch { /* egal */ } } };

export function createGlacier({ scene, player, playerBlockers, ground, clearArea, puff, hearts, audio, glowTex, things, keys = new Set(), joy = { x: 0 }, onThing, focus }) {
  const rnd = seeded(1991), root = new THREE.Group(); scene.add(root);
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.25), ...o });
  const rockL = (c) => fabric(lam(c), 'rock'), woodL = (c) => fabric(lam(c), 'wood');   // Gestein mit Schichten und Rissen, Holz mit Maserung und Moos   // etwas Eigenlicht: nachts nicht tiefschwarz
  const add = (geo, mat, x, y, z, parent = root) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const rec = store.get(); const save = () => store.set(rec);

  // ---- Wege: vom Skiweg bis zum Westufer, vom Ostufer zum Portal ----
  const cr = S.creek, cc = S.cross;
  const P = ([x, z]) => ({ x, z }), wayAll = kotaWay(S.way.map(P)), wayB = kotaWay(S.after.map(P)), wayC = kotaWay(S.top.map(P));
  // unter der Brücke läuft kein Weg weiter: der untere Weg endet vor der Rampe und geht dahinter weiter
  const BR = S.bridge, BLR = BRL, foot = (s) => [BR.x + BR.dx * BLR * s, BR.z + BR.dz * BLR * s];
  const near = (p, d0, d1) => { let dm = d0, bb = 1e9; for (let d = d0; d <= d1; d += 0.5) { const q = wayAll.at(d), e = Math.hypot(q.x - p[0], q.z - p[1]); if (e < bb) { bb = e; dm = d; } } return dm; };
  const dB = near([BR.x, BR.z], 0, wayAll.len);
  // die Wege enden genau am Fuß der Rampe, in Richtung der Brücke: der letzte Wegpunkt davor liegt mindestens 3 m vor dem Fuß, sonst knickt der Weg seitlich weg
  const cut = (d0, d1, first = [], last) => { const o = [...first]; for (let d = d0; d <= d1; d += 2) { const q = wayAll.at(d); o.push([q.x, q.z]); } if (last) o.push(last); return kotaWay(o.map(P)); };
  const fA = foot(-1), fB = foot(1), dA = near(fA, 0, dB), dC = near(fB, dB, wayAll.len);
  // drüben läuft der Weg quer zur Brücke weiter: vom Fuß im Viertelkreis (Radius = Abstand des Wegs vom Fuß) auf ihn einbiegen, statt im Knick
  const uv = (q) => { const dx = q.x - BR.x, dz = q.z - BR.z; return [dx * BR.dx + dz * BR.dz, -dx * BR.dz + dz * BR.dx]; }, xz = (u, v) => [BR.x + BR.dx * u - BR.dz * v, BR.z + BR.dz * u + BR.dx * v];
  let dE = dC; while (dE < wayAll.len && Math.hypot(wayAll.at(dE).x - fB[0], wayAll.at(dE).z - fB[1]) < 14) dE += 0.5;
  const [uE, vE] = uv(wayAll.at(dE)), sv = Math.sign(vE) || 1, rr = Math.max(3, Math.min(8, uE - BLR)), arc = [];
  for (let k = 0; k <= 4; k++) { const t = k / 4 * Math.PI / 2; arc.push(xz(BLR + rr * Math.sin(t), sv * rr * (1 - Math.cos(t)))); }
  while (dE < wayAll.len && uv(wayAll.at(dE))[1] * sv < rr + 2.5) dE += 0.5;
  const wayA = cut(0, dA - 3, [], fA), wayA2 = cut(dE, wayAll.len, arc);   // der Weg beginnt am Fuß der Treppe (die Brücke ist gerade, der Weg biegt erst dahinter ab)

  // ---- Bach: Mittellinie als Bogen, Breite wächst zur Furt hin (Stauteich) ----
  const cv = new THREE.CatmullRomCurve3(cr.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), N = Math.ceil(cv.getLength() / 1.2), pts = cv.getSpacedPoints(N);
  let sc = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p.x - cc.x, p.z - cc.z); if (d < bd) { bd = d; sc = i; } });
  const hw = (i) => (1.15 + 1.75 * Math.exp(-(((i - sc) * 1.2) ** 2) / 14)) * (0.1 + 0.9 * ss(0, 9, i)) * (1 - 0.5 * ss(N - 8, N, i));   // am Anfang schmal (Quelle), unten mündet er in den Teich
  const tan = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; };
  const stoneM = rockSkin(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x161c28 })); let _st = 0;   // Findlinge am Bach und vor dem Portal
  const steine = [], stein = (x, z, r) => { steine.push({ x, z, r }); return r; };   // alle Findlinge neben dem Wasser (Prüfung: keiner liegt auf einem Weg)
  const wy = (x, z) => ground(x, z) + 0.07, steep = (x, z) => Math.hypot(ground(x + 0.5, z) - ground(x - 0.5, z), ground(x, z + 0.5) - ground(x, z - 0.5)) > 0.9;   // an der Felswand sitzt kein Stein im Bach
  // Fein abgetastete Mittellinie: das Band liegt entlang der Geländenormalen über dem Boden, an der Felswand weiter davor – so taucht es nirgends im Fels unter
  const flen = cv.getLength(), FN2 = Math.ceil(flen / 0.12), fpts = cv.getSpacedPoints(FN2);
  function sheet(us, mat, lift, wall) {   // us = Stützstellen quer (-1..1, in halben Breiten); uv.x = Lage quer, uv.y = Fließweg in Metern (auch den Fall hinunter), aSt = Steilheit
    const P = [], U = [], T = [], I = [], K = us.length; let way = 0, py = null;
    for (let j = 0; j <= FN2; j++) {
      const p = fpts[j], a = fpts[Math.max(0, j - 2)], b = fpts[Math.min(FN2, j + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, w = hw(j / FN2 * N), y0 = ground(p.x, p.z);
      if (py !== null) way += Math.hypot(flen / FN2, y0 - py); py = y0;
      for (const u of us) {
        const o = u * w * (1 + 0.07 * Math.sin(way * 1.6 + Math.sign(u) * 3)), x = p.x - tz * o, z = p.z + tx * o, e = 0.3, gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e), n = Math.hypot(gx, 1, gz), st = 1 - 1 / n, h = lift + wall * ss(0.15, 0.6, st);
        P.push(x - gx / n * h, ground(x, z) + h / n, z - gz / n * h); U.push(u, way); T.push(st);
      } }
    for (let j = 0; j < FN2; j++) for (let k = 0; k < K - 1; k++) { const q = j * K + k; I.push(q, q + 1, q + K, q + 1, q + K + 1, q + K); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aSt', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); root.add(m); return m;
  }
  const rimMat = powder(new THREE.MeshLambertMaterial({ color: 0xe9f1f8, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, alphaMap: (() => { const t = cvs(64, 4, (q, w, h) => { const gr = q.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, '#000'); q.fillStyle = gr; q.fillRect(0, 0, w, h); }); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.set(0.95, 0); return t; })() }));   // weicher Rand statt scharfer Kante, spiegelt sich um die Mittellinie
  // Wasser: dunkel und klar, wo es flach ist, weiße Strähnen und Gischt am Fall; der Rand franst aus
  const flowT = { value: 0 }, waterMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  waterMat.onBeforeCompile = (sh) => { sh.uniforms.uFlow = flowT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSt; varying vec3 vFl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFl = vec3(uv, aSt);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFl; uniform float uFlow; float wFoam = 0.0;\n' + FN).replace('#include <map_fragment>', `#include <map_fragment>
{ float st = smoothstep(0.12, 0.5, vFl.z), u = vFl.x, v = vFl.y - uFlow * mix(0.8, 2.6, st), wob = fN(vec3(u * 2.0, v * 0.5, 1.0)) - 0.5;
  float a = fN(vec3(u * 7.0 + wob * 2.0, v * 0.55, uFlow * 0.15)), b = fN(vec3(u * 17.0 + wob * 3.0, v * 1.1, 5.0)), c = fN(vec3(u * 9.0, v * 3.5, uFlow * 0.4 + 9.0));
  float calm = smoothstep(0.66, 0.86, a * 0.6 + b * 0.4) * 0.45, fall = smoothstep(0.26, 0.72, a * 0.5 + b * 0.35 + c * 0.25);
  wFoam = max(mix(calm, fall, st), smoothstep(0.55, 0.95, abs(u) + (c - 0.5) * 0.35) * 0.35);
  diffuseColor.rgb = mix(mix(vec3(0.02, 0.07, 0.13), vec3(0.08, 0.22, 0.32), a), vec3(0.86, 0.93, 1.0), wFoam);
  diffuseColor.a = (1.0 - smoothstep(0.72, 1.0, abs(u) + (b - 0.5) * 0.4)) * mix(0.96, 0.82 + 0.18 * wFoam, st); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.1 + 0.24 * wFoam);'); };
  waterMat.customProgramCacheKey = () => 'bach';
  const foamMat = new THREE.MeshBasicMaterial({ map: foamTex(), transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const iceMat = new THREE.MeshLambertMaterial({ map: iceTex(), color: 0xcfe0ee, emissive: 0x16304a, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  sheet([-1.05, -0.8, -0.55], rimMat, 0.05, 0.1); sheet([0.55, 0.8, 1.05], rimMat, 0.05, 0.1);   // Eisrand: matt-weißer Raureif
  sheet([-0.75, -0.55, -0.35, -0.15, 0, 0.15, 0.35, 0.55, 0.75], waterMat, 0.08, 0.16).renderOrder = 1;
  for (let i = 4; i < N; i += 3) for (const s of [-1, 1]) {   // Felsen und Schneehauben am Ufer
    const t = tan(i), x = pts[i].x - t.z * s * (hw(i) + 0.9 + rnd()), z = pts[i].z + t.x * s * (hw(i) + 0.9 + rnd()), r = 0.35 + rnd() * 0.5; if ([wayA2, wayB].some((w) => w.pts.some((p) => Math.hypot(p.x - x, p.z - z) < r * 1.15 + 1.6))) { _st++; rnd(); continue; }   // wo der Weg den Bach quert, bleibt er frei
    stein(x, z, r * 1.15); const rk = add(boulder(60 + _st++ % 6), stoneM, x, ground(x, z) + r * 0.3, z); rk.scale.set(r * 1.15, r * 1.25 * (0.7), r); rk.rotation.y = rnd() * 6; clearArea?.(x, z, r + 0.2);
  }
  // Felsen mitten im Wasser (Strömung bricht sich) und Eiskristalle am Ufer
  for (let i = 3; i < N - 2; i += 3) { const t = tan(i), o = (rnd() - 0.5) * hw(i) * 1.1, x = pts[i].x - t.z * o, z = pts[i].z + t.x * o, r = 0.22 + rnd() * 0.3; if (steep(x, z)) continue;
    const rk = add(boulder(60 + _st++ % 6), stoneM, x, wy(x, z) + r * 0.2, z); rk.scale.set(r * 1.15, r * 1.25 * (0.75), r); rk.rotation.y = rnd() * 6;
    if (i % 2) { const f = add(new THREE.RingGeometry(r * 1.05, r * 1.6, 12).rotateX(-Math.PI / 2), foamMat, x, wy(x, z) + 0.05, z); f.material = foamMat; } }
  for (let i = 5; i < N - 1; i += 4) for (const sd of [-1, 1]) { const t = tan(i), o = sd * (hw(i) + 0.25 + rnd() * 0.3), x = pts[i].x - t.z * o, z = pts[i].z + t.x * o, wall = steep(x, z);
    for (let k = 0; k < 3; k++) { const h = 0.3 + rnd() * 0.55; if (wall) { rnd(); rnd(); rnd(); rnd(); rnd(); continue; } const c = add(new THREE.ConeGeometry(0.07 + rnd() * 0.05, h, 5), iceMat, x + (rnd() - 0.5) * 0.35, ground(x, z) + h / 2 - 0.02, z + (rnd() - 0.5) * 0.35); c.rotation.set((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5); } }
  for (const p of pts.map((p, i) => [p, i]).filter(([, i]) => i % 7 === 3)) clearArea?.(p[0].x, p[0].z, hw(p[1]) + 1.4);

  { // Quelle: Felsen und Eiszapfen am Anfang, am Ende ein paar Steine im Schnee
    const q = pts[0], t0 = tan(0), e = pts[N], t1 = tan(N);
    for (let k = 0; k < 7; k++) { const a = k / 6 * Math.PI - Math.PI / 2, r = 0.9 + rnd() * 0.9, d = 1.3 + rnd() * 0.8, x = q.x - t0.x * d * Math.cos(a) * 1.1 - t0.z * d * Math.sin(a) * 1.6, z = q.z - t0.z * d * Math.cos(a) * 1.1 + t0.x * d * Math.sin(a) * 1.6;
      stein(x, z, r * 1.15); const rk = add(boulder(60 + _st++ % 6), stoneM, x, ground(x, z) + r * 0.45, z); rk.scale.set(r * 1.15, r * 1.25 * (0.85 + rnd() * 0.5), r); rk.rotation.y = rnd() * 6;
      if (k % 2) { const h = 0.6 + rnd() * 0.7; add(new THREE.ConeGeometry(0.12, h, 5), iceMat, x + t0.x * r * 0.7, ground(x, z) + r * 0.7 - h / 2, z + t0.z * r * 0.7).rotation.x = Math.PI; } }
    clearArea?.(q.x, q.z, 3.4);
    { // zugefrorener Teich am Ende: Eisscheibe in der Mulde, Felsen und Schnee am Ufer
      const P = S.pond, g = new THREE.CircleGeometry(P.r, 28), pa = g.attributes.position;
      for (let k = 1; k < pa.count; k++) { const a = Math.atan2(pa.getY(k), pa.getX(k)), f = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7); pa.setXY(k, pa.getX(k) * f, pa.getY(k) * f); }
      const rim = cvs(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.86, '#fff'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }); rim.colorSpace = THREE.NoColorSpace;   // Eisscheibe läuft weich aus
      const m = add(g, new THREE.MeshLambertMaterial({ map: iceTex(), color: 0xeef4fa, emissive: 0x10263a, transparent: true, depthWrite: false, alphaMap: rim, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), P.x, P.y + 0.06, P.z); m.rotation.x = -Math.PI / 2; m.material.map.repeat.set(3, 3);
      for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + rnd() * 0.3, d = P.r * (1.12 + rnd() * 0.25), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, r = 0.3 + rnd() * 0.45;
        stein(x, z, r * 1.15); const rk = add(boulder(60 + _st++ % 6), stoneM, x, ground(x, z) + r * 0.3, z); rk.scale.set(r * 1.15, r * 1.25 * (0.7), r); rk.rotation.y = rnd() * 6; }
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
    const wood = woodL(0x9a7448), dark = woodL(0x4a3320), snow = powder(lam(0xf4f8ff)), g = new THREE.Group(); g.position.set(cp.x, 0, cp.z); g.rotation.y = Math.atan2(-nrm.z, nrm.x); root.add(g);   // lokal: x = quer über den Bach, z = längs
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
  const ice = iceGlow(new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 70, specular: 0x6fa8d0, side: THREE.DoubleSide }));   // beidseitig: schräg am Gletschermund vorbei sieht man die Rückseite statt ins Freie
  const cave = new THREE.Group(); root.add(cave);
  add(tube(y0, 0, true, 0.16, rnd), ice, 0, 0, 0, cave);
  // Außenhaut: Gletschereis, oben verschneit (statt glattem Felsrohr); verschwindet weiter hinten im Hügel
  add(snowCap(tube(y0, 1.2, false, 0.6, rnd), [0.55, 0.74, 0.88], [0.3, 0.62], (x, y, z) => 0.85 + 0.15 * Math.sin(y * 3.1 + x * 0.7)), iceSkin(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x10233a, side: THREE.DoubleSide })), 0, 0, 0, cave);
  { // Gletschermund: dicker, unregelmäßiger Wulst um den Eingang (innen blaues Eis, oben eine überhängende Schneewechte), deckt die Kanten von Eis und Außenhaut ab
    const c = cen(0), fy = floorY(y0, 0), hw0 = halfW(0), hh0 = high(0), NA = 96, NB = 26, lump = (x, y) => Math.abs(Math.sin(x * 1.7 + Math.sin(y * 1.3) * 1.2)) * 0.6 + Math.abs(Math.sin(x * 4.1 - y * 2.0 + 1.3)) * 0.4, pos = [], idx = [];
    for (let j = 0; j <= NA; j++) { const a = Math.PI * j / NA, u = -Math.cos(a), s = Math.sin(a), top = ss(0.35, 0.95, s), r0 = 0.45 + 0.4 * top + 0.08 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9 + 1);
      for (let k = 0; k <= NB; k++) { const b = Math.PI * 2 * k / NB, wob = 0.72 + 0.62 * lump(a * 4.2 + 0.4, b) + 0.08 * Math.sin(a * 23 + b * 3), ro = 0.6 + Math.cos(b) * r0 * wob, ax = -0.25 + Math.sin(b) * r0 * 0.85 * wob;   // vorn (zum Hang hin) hängt die Wechte weiter über
        pos.push(c.x + RX * u * (hw0 + ro) + FX * ax, fy + s * (hh0 + ro * 1.2), c.z + RZ * u * (hw0 + ro) + FZ * ax); } }
    for (let j = 0; j < NA; j++) for (let k = 0; k < NB; k++) { const q = j * (NB + 1) + k, r = q + NB + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(snowCap(g, [0.42, 0.72, 0.92], [0.15, 0.5], (x, y) => 0.75 + 0.25 * ss(fy, fy + hh0, y)), iceSkin(new THREE.MeshPhongMaterial({ vertexColors: true, emissive: 0x0b1f36, shininess: 40, specular: 0x355570 })), 0, 0, 0, cave);
    // Findlinge an den Flanken und vor dem Eingang, halb im Schnee
    [[-1, 1.2, -0.4, 1.25], [-1, 2.6, 0.9, 0.85], [-1, 1.6, -2.6, 0.6], [1, 1.3, -0.2, 1.1], [1, 2.9, -1.4, 0.75], [1, 1.9, 1.3, 0.95], [-1, 4.2, -4.5, 0.5], [1, 3.8, -5.2, 0.45]].forEach(([sd, ro, ax, r], k) => {
      const ort = (o, v) => [c.x + RX * sd * (hw0 + o) + FX * v, c.z + RZ * sd * (hw0 + o) + FZ * v], frei = (o, v) => { const [x, z] = ort(o, v); return ![wayB, wayC].some((w) => { for (let d = 0; d <= w.len; d += 0.5) { const p = w.at(d); if (Math.hypot(p.x - x, p.z - z) < r * 1.35 + 1.9) return true; } return false; }); };
      if (!frei(ro, ax)) { let best = 1e9, no = ro, nv = ax; for (let o = 1; o <= 9; o += 0.25) for (let v = -10; v <= 4; v += 0.25) { const q = Math.hypot(o - ro, v - ax); if (q < best && frei(o, v)) { best = q; no = o; nv = v; } } ro = no; ax = nv; }   // keiner liegt auf dem Weg, der hier quer vor dem Eingang ankommt: er rückt an die nächste freie Stelle
      const x = c.x + RX * sd * (hw0 + ro) + FX * ax, z = c.z + RZ * sd * (hw0 + ro) + FZ * ax, m = add(boulder(400 + k * 17), stoneM, x, ground(x, z) - r * 0.12, z, cave);
      m.scale.set(r * 1.35, r, r * 1.05); m.rotation.y = k * 1.9; playerBlockers.push({ x, z, r: r * 1.1 }); stein(x, z, r * 1.35); clearArea?.(x, z, r * 1.4); });
  }
  // Eisboden: folgt dem gerenderten Gelände (ground), damit nichts durchschaut
  { const M = 128, K = 10, M0 = 12, P = [], I = [], Cc = []; for (let i = -M0; i <= M; i++) { const t = i / M, c = cen(t), w = halfW(Math.max(0, t)) + 1.0 + (t < 0 ? 1.2 * (1 + t * M / M0) : 0); for (let k = 0; k <= K; k++) { const o = (-1 + 2 * k / K) * w, x = c.x + RX * o, z = c.z + RZ * o; P.push(x, ground(x, z) + (t < 0.1 ? 0.14 : 0.09), z);   // folgt dem Gelände (das ist bis 4,5 m hinter der Wand eben)
        const al = ss(-M0 / M, 0.03, t) * (t < 0.1 ? 1 - ss(0.0, 0.55, Math.abs(o) / w) * (1 - ss(0, 0.1, t)) : 1); Cc.push(1, 1, 1, al); }   // Auslauf vor dem Portal: der Eisboden blendet weich in den Schnee aus, keine gerade Kante
      if (i < M) for (let k = 0; k < K; k++) { const q = (i + M0) * (K + 1) + k, r = q + K + 1; I.push(q, r, q + 1, q + 1, r, r + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 4)); g.setIndex(I); g.computeVertexNormals();
    add(g, iceGlow(new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, shininess: 60, specular: 0x6a9ac0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), false, 0.75), 0, 0, 0, cave); }
  // Eiszapfen am Portal und Kristalle an den Wänden
  // Gradient von dunkler Wurzel zu leuchtender Spitze (Farbwerte über 1 lassen die Spitzen im Bloom glühen)
  const tipGlow = (g, lo, hi) => { const P = g.attributes.position, col = []; g.computeBoundingBox(); const { min, max } = g.boundingBox; for (let i = 0; i < P.count; i++) { const k = (P.getY(i) - min.y) / (max.y - min.y); col.push(lo + (hi - lo) * k, lo + (hi - lo) * k, lo + (hi - lo) * k); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
  const zapf = tipGlow(new THREE.ConeGeometry(1, 1, 6), 0.55, 1.25);   // Zapfen hängen kopfüber: die Spitze (nach dem Drehen unten) leuchtet
  const crys = tipGlow(new THREE.LatheGeometry([[0, 0], [0.85, 0.06], [1, 0.7], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 6).translate(0, -0.5, 0), 0.35, 1.5);   // Sechskantprisma mit Spitze
  const zapfM = new THREE.MeshBasicMaterial({ color: 0xbfeaff, vertexColors: true, transparent: true, opacity: 0.88 });
  const crysM = new THREE.MeshBasicMaterial({ color: 0x9fe4ff, vertexColors: true, transparent: true, opacity: 0.9 }), crysW = new THREE.MeshBasicMaterial({ color: 0xffa6e0, vertexColors: true, transparent: true, opacity: 0.9 }), crysG = new THREE.MeshBasicMaterial({ color: 0xa6ffd8, vertexColors: true, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 40; i++) { const t = i < 28 ? 0.005 + 0.05 * rnd() : 0.15 + 0.7 * rnd(), c = cen(t), u = -0.85 + 1.7 * rnd(), a = Math.sqrt(1 - u * u), l = (i < 28 ? 0.35 + rnd() * 0.85 : 0.2 + rnd() * 0.4) * (0.6 + 0.4 * a);   // am Eingang ein Vorhang aus Zapfen, im Gang vereinzelte
    const m = add(zapf, zapfM, c.x + RX * u * halfW(t) * 0.97, floorY(y0, t) + high(t) * a - l / 2 + 0.08, c.z + RZ * u * halfW(t) * 0.97, cave); const w = 0.05 + rnd() * 0.06; m.scale.set(w, l, w); m.rotation.x = Math.PI; }
  for (let i = 0; i < 16; i++) { const t = 0.12 + i * 0.055, c = cen(t), sd = i % 2 ? 1 : -1, w = halfW(t) - 0.05, h = 0.5 + rnd() * 0.9, kind = i % 5 === 4 ? 1 : i % 7 === 3 ? 2 : 0, mat = [crysM, crysW, crysG][kind];
    for (let k = 0; k < 4; k++) { const m = add(crys, mat, c.x + RX * sd * (w - 0.12 + k * 0.04) + FX * (k - 1.5) * 0.12, floorY(y0, t) + 0.3 + (k === 1 ? 0.15 : 0), c.z + RZ * sd * (w - 0.12 + k * 0.04) + FZ * (k - 1.5) * 0.12, cave); m.scale.set(0.09 + rnd() * 0.06, h * (1 - Math.abs(k - 1) * 0.22), 0.09 + rnd() * 0.06); m.rotation.z = sd * (0.25 + (k - 1.5) * 0.3); m.rotation.y = rnd() * 6; }
    if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: [0x7fd0ff, 0xff8ad8, 0x7fffc8][kind], transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(c.x + RX * sd * (w - 0.3), floorY(y0, t) + 0.8, c.z + RZ * sd * (w - 0.3)); sp.scale.set(1.9, 1.9, 1); cave.add(sp); glows.push(sp); } }
  // Lichtschächte: aus leuchtenden Spalten in der Decke fällt sanftes Licht schräg herab (offene Kegel, nach unten ausgeblendet, additiv)
  const shafts = [];
  for (const [t, u, col] of [[0.24, 0.62, 0x9fe8ff], [0.46, -0.6, 0xb8ffe6], [0.66, 0.6, 0xd9c4ff], [0.8, -0.62, 0x9fe8ff], [0.95, 0.55, 0xffe2b8]]) {
    const c = cen(t), x = c.x + RX * u * halfW(t), z = c.z + RZ * u * halfW(t), top = floorY(y0, t) + high(t) * Math.sqrt(1 - u * u) - 0.1, h = top - floorY(y0, t);
    const g = new THREE.CylinderGeometry(0.15, 0.6, h, 14, 4, true).translate(0, -h / 2, 0), P = g.attributes.position, cc = [];
    for (let i = 0; i < P.count; i++) { const k = 1 + P.getY(i) / h; cc.push(k, k, k); }   // oben hell, unten 0
    g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    const m = add(g, new THREE.MeshBasicMaterial({ color: col, vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), x, top, z, cave); m.rotation.set(0, 0, -0.12 * u);   // unten leicht zur Mitte geneigt, der Weg bleibt frei
    shafts.push(m);
    if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(1.6, 1.6, 1); sp.position.set(x, top - 0.1, z); cave.add(sp); glows.push(sp); }
  }
  // Eisstaub: glitzernde Kristalle schweben langsam durch Gang und Halle (Punkte, im Shader bewegt und funkelnd)
  (() => { const n = 220, P = [], Ph = [];
    for (let i = 0; i < n; i++) { const t = 0.02 + 0.96 * rnd(), c = cen(t), u = (rnd() * 2 - 1) * 0.85, a = rnd() * Math.sqrt(1 - u * u) * 0.9; P.push(c.x + RX * u * halfW(t), floorY(y0, t) + 0.2 + a * high(t), c.z + RZ * u * halfW(t)); Ph.push(rnd() * 6.283); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(Ph, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { uIceT: ICE_T }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float uIceT; attribute float aPh; varying float vA; void main() { vec3 p = position + vec3(sin(uIceT * 0.3 + aPh) * 0.25, sin(uIceT * 0.21 + aPh * 2.0) * 0.18, cos(uIceT * 0.27 + aPh) * 0.25); vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = pow(0.5 + 0.5 * sin(uIceT * 2.2 + aPh * 5.0), 3.0); gl_PointSize = (18.0 + 30.0 * vA) / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); float s = max(0.0, 1.0 - d * 2.0); s = s * s + 0.6 * max(0.0, 1.0 - abs(gl_PointCoord.x - 0.5) * 14.0) * max(0.0, 1.0 - d * 2.0) + 0.6 * max(0.0, 1.0 - abs(gl_PointCoord.y - 0.5) * 14.0) * max(0.0, 1.0 - d * 2.0); gl_FragColor = vec4(vec3(0.75, 0.93, 1.0) * s * (0.25 + 0.95 * vA), 1.0); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; cave.add(pts); return pts; })();
  const light = new THREE.PointLight(0x8fd4ff, 0, 22, 1.4); { const c = cen(TC - 0.06); light.position.set(c.x, floorY(y0, 1) + 4, c.z); cave.add(light); }
  const lightY = light.position.y, WARM = new THREE.Color(0xffb878); let cosy = 0;
  const hall = cen(TC);   // Mitte der Haupthalle (dort wohnt Brummel)
  let atmoRef = null;
  const troll = createSnowTroll({ parent: cave, hall: { x: hall.x, y: floorY(y0, 1), z: hall.z, yaw: Math.atan2(-FX, -FZ), r: HR }, player, playerBlockers, things, audio, hearts, onThing, toast, glowTex, wisps: () => atmoRef?.info().wisps || 0 });
  // Kollision: Kreise entlang beider Wände (innen frei) und eine Wand am Ende
  const blk = [];
  for (let i = 0; i <= 22; i++) { const t = i / 22, c = cen(t), w = halfW(t) + 1.15; for (const s of [-1, 1]) blk.push({ x: c.x + RX * s * w, z: c.z + RZ * s * w, r: 1.25 }); }
  { const e = cen(1), w = halfW(1) + 0.9; for (let k = -2; k <= 2; k++) blk.push({ x: e.x + FX * 1.6 + RX * k * w * 0.5, z: e.z + FZ * 1.6 + RZ * k * w * 0.5, r: 1.3 }); }
  playerBlockers.push(...blk);
  for (let i = 0; i <= 12; i++) { const c = cen(i / 12); clearArea?.(c.x, c.z, halfW(i / 12) + 3.2); }
  const inCave = (x, z) => { const { t, d } = nearest(x, z); return d < halfW(t) + 0.3 && (x - C.x) * FX + (z - C.z) * FZ > 0; };
  // In der Röhre: glatte Wand statt der Kreise (zwischen denen kam man bis hinter das Eis – die Kamera ruckelte und sah nach draußen).
  // Abstand 0,75 m: Beulen der Eiswand (bis 0,4 m nach innen) plus Nahebene der Kamera
  const e1 = cen(1), e0 = cen(0.98), el = Math.hypot(e1.x - e0.x, e1.z - e0.z), ET = { x: (e1.x - e0.x) / el, z: (e1.z - e0.z) / el };
  const collide = () => {
    if ((player.x - C.x) * FX + (player.z - C.z) * FZ <= 0.3) return;
    const { t, d } = nearest(player.x, player.z), lim = Math.max(0, halfW(t) - 0.75); if (d > halfW(t) + 1.5) return;
    if (d > lim) { const c = cen(t), k = lim / d; player.x = c.x + (player.x - c.x) * k; player.z = c.z + (player.z - c.z) * k; }
    const s = (player.x - e1.x) * ET.x + (player.z - e1.z) * ET.z; if (s > -0.8) { player.x -= (s + 0.8) * ET.x; player.z -= (s + 0.8) * ET.z; }   // Abschlusswand
  };

  // ---- Felstunnel auf dem oberen Weg: ein Netz, innen Gang, an beiden Enden über eine dicke Lippe nach außen gestülpt; außen wächst es in den Hügel, talseitig steht es auf dem Steilhang ----
  {
    const g3 = new THREE.Group(); root.add(g3); const L = TUN.b - TUN.a, M = 36, rows = [], pos = [], idx = [], col = [], lamps = [0.24, 0.76];
    for (let i = 0; i <= 16; i++) rows.push([i / 16, 0]);   // innen: Lage entlang des Gangs, Dicke 0
    for (let i = 1; i <= 7; i++) { const a = i / 7 * Math.PI / 2; rows.push([1 + 0.05 * Math.sin(a * 2), 0.9 * Math.sin(a) ** 1.5]); }   // Lippe
    for (let i = 1; i < 26; i++) { const q = 1 - i / 26; rows.push([q, 0.9 + 1.9 * Math.sin(Math.PI * q) ** 0.6]); }
    for (let i = 7; i >= 0; i--) { const a = i / 7 * Math.PI / 2; rows.push([-0.05 * Math.sin(a * 2), 0.9 * Math.sin(a) ** 1.5]); }
    const V = new THREE.Vector3(), lump = (x, y, z) => Math.sin(x * 1.1 + z * 0.7) * Math.cos(y * 1.2 + z * 0.9) + 0.55 * Math.abs(Math.sin(x * 2.3 - y * 1.7 + 1) * Math.cos(z * 2.1 + y * 0.8)) + 0.25 * Math.sin(x * 5.1 + y * 4.3) * Math.sin(z * 4.7 - y * 2.9);
    rows.forEach(([q, o], i) => { const d = TUN.a + q * L, p = wayC.at(d), py = ground(p.x, p.z), inner = i <= 16;
      for (let j = 0; j <= M; j++) { const a = Math.PI * j / M, u = -Math.cos(a), s = Math.sin(a), w = TUN.w + o, h = TUN.h + o * 1.15; V.set(p.x + p.nx * u * w, py + s ** 0.85 * h, p.z + p.nz * u * w);
        const n = lump(V.x, V.y, V.z) * (inner ? 0.13 : 0.13 + 0.17 * Math.min(1, o)), k = u * (w + n), x = p.x + p.nx * k, z = p.z + p.nz * k;
        let y = py + s ** 0.85 * (h + n); if (j === 0 || j === M) y = Math.min(py - 0.6, ground(x, z) - 0.8);
        pos.push(x, y, z); } });
    const T = M + 1; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * T + j, b = a + T; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY((16 + 7 + 13) * T + M / 2) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
    snowCap(g, [0.4, 0.43, 0.5], [0.5, 0.75], (x, y, z) => 0.8 + 0.25 * Math.sin(x * 1.7 + z * 1.3 + y));
    // innen gibt es keinen Schatten vom Himmel: Dunkelheit und Laternenschein stecken in den Farben
    const Co = g.attributes.color, Li = new Float32Array(Co.count); g.setAttribute('aLit', new THREE.BufferAttribute(Li, 1)); rows.forEach(([q], i) => { if (i > 16) return; const dark = 1 - 0.72 * ss(0, 0.16, Math.min(q, 1 - q)); for (let j = 0; j < T; j++) { const v = i * T + j, a = j / M, lit = Math.max(...lamps.map((l) => Math.exp(-(((q - l) * L) ** 2) / 2.6 - ((a - 0.5) * 3) ** 2 / 1.7))); Co.setXYZ(v, Co.getX(v) * dark, Co.getY(v) * dark, Co.getZ(v) * dark); Li[v] = 0.5 * lit * ss(0, 0.13, Math.min(q, 1 - q)); } });
    add(g, tunnelRock(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x0d1018, side: THREE.DoubleSide })), 0, 0, 0, g3);
    // Bodenschatten im Gang (blendet an den Eingängen aus) und Lichtflecken unter den Laternen
    { const P = [], A = [], I = [], n = 24; for (let i = 0; i <= n; i++) { const q = i / n, p = wayC.at(TUN.a + q * L); for (const v of [-1, 0, 1]) { const x = p.x + p.nx * v * 2, z = p.z + p.nz * v * 2; P.push(x, ground(x, z) + 0.1, z); A.push(0.03, 0.04, 0.09, 0.62 * ss(0, 0.2, Math.min(q, 1 - q))); } if (i < n) for (const c of [i * 3, i * 3 + 1]) I.push(c, c + 1, c + 3, c + 1, c + 4, c + 3); }
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(A, 4)); f.setIndex(I);
      add(f, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 0, 0, 0, g3).renderOrder = 3; }
    for (const q of lamps) { const p = wayC.at(TUN.a + q * L), y = ground(p.x, p.z), l = new THREE.Group(); l.position.set(p.x, y + 2.22, p.z); g3.add(l);   // Laterne an der Decke
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), lam(0x1c1c20), 0, 0.42, 0, l); add(new THREE.ConeGeometry(0.14, 0.12, 6), lam(0x33241a), 0, 0.17, 0, l); add(new THREE.CylinderGeometry(0.085, 0.07, 0.22, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc766).multiplyScalar(1.6) }), 0, 0, 0, l); add(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 6), lam(0x33241a), 0, -0.12, 0, l);
      if (glowTex) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(1.2, 1.2, 1); l.add(sp);
        const fl = add(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }), p.x, y + 0.13, p.z, g3); fl.renderOrder = 4; } }
    for (const i of [0, 1, 16, 17]) for (let k = 0; k < 8; k++) { const v = (i * T + 8 + ((k * 5 + i * 3) % 21)) * 3, l = 0.14 + 0.34 * Math.abs(Math.sin(k * 2.7 + i)), w = 0.025 + l * 0.05, m = add(zapf, zapfM, pos[v], pos[v + 1] - l / 2 + 0.05, pos[v + 2], g3); m.scale.set(w, l, w); m.rotation.x = Math.PI; }   // Eiszapfen an beiden Eingängen, sitzen auf Netzpunkten
    for (let d = TUN.a - 0.4; d <= TUN.b + 0.4; d += 0.5) { const p = wayC.at(d); for (const s of [-1, 1]) for (const [v, r] of [[2.05, 0.55], [3.2, 0.9]]) playerBlockers.push({ x: p.x + p.nx * v * s, z: p.z + p.nz * v * s, r }); if (Math.round(d * 2) % 4 === 0) clearArea?.(p.x, p.z, 4.8); }   // Wände; der Fels ist auch von außen fest
  }
  const inTunnel = (x, z, r = 0) => { for (let d = TUN.a - 0.6; d <= TUN.b + 0.6; d += 0.5) { const p = wayC.at(d); if (Math.hypot(p.x - x, p.z - z) < 4 + r) return true; } return false; };

  // ---- Schilder ----
  const sign = (text, x, z, yaw, w = 1.5) => {
    const g = new THREE.Group(); g.position.set(x, ground(x, z), z); g.rotation.y = yaw; root.add(g);
    const t = cvs(512, 128, (c) => { c.fillStyle = '#1d4a72'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#d8f0ff'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 116); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const rows = text.split(' – '), font = (s) => { c.font = `bold ${s}px Georgia, serif`; }; font(54); const s = Math.min(54, 96 / rows.length, 54 * 470 / Math.max(...rows.map((r) => c.measureText(r).width))); font(s); rows.forEach((r, i) => c.fillText(r, 256, 66 + (i - (rows.length - 1) / 2) * s * 1.1)); });   // lange Texte zweizeilig und so groß, dass sie aufs Schild passen
    add(new THREE.BoxGeometry(0.11, 1.5, 0.11), lam(0x7a5432), 0, 0.75, 0, g); add(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t }), 0, 1.35, 0.065, g);
    playerBlockers.push({ x, z, r: 0.2 }); clearArea?.(x, z, 1.2); return g;
  };
  const a0 = wayA.at(5);   // Startschild kurz hinter dem Abzweig
  sign('🥾 Gletscherpfad', a0.x - a0.nx * 1.5, a0.z - a0.nz * 1.5, Math.atan2(-a0.tx, -a0.tz));
  sign('🧊 Gletscherhöhle', C.x - FX * 7.5 + RX * 3.6, C.z - FZ * 7.5 + RZ * 3.6, Math.atan2(FX, FZ) + Math.PI, 1.6);

  // ---- Brücke über das Gleis: durchgehende Balken (Deck, Geländer), Stützen nur außerhalb der Gleisbreite; Höhe über dem Boden liefert bridgeLift (zählt in world.js zur Augenhöhe) ----
  const Bg = S.bridge, Lr = BLR, FL = BFL, top = _br.top, pt = (u, v = 0) => ({ x: Bg.x + Bg.dx * u - Bg.dz * v, z: Bg.z + Bg.dz * u + Bg.dx * v });
  const deckY = bridgeDeckY;
  const bridgeLift = (x, z) => { const u = (x - Bg.x) * Bg.dx + (z - Bg.z) * Bg.dz, v = -(x - Bg.x) * Bg.dz + (z - Bg.z) * Bg.dx; if (Math.abs(v) > 1.55 || Math.abs(u) > Lr + 1.5) return 0; return Math.max(0, deckY(u) - ground(x, z)) * Math.min(1, (Lr + 1.5 - Math.abs(u)) / 1.5); };   // am Ende 1,5 m sanft ausblenden statt Absatz (sonst blockiert die Stufenhöhe)
  {
    const plank = woodL(0x9a7448), dark = woodL(0x4a3320), snow = powder(lam(0xf2f6ff)), KU = [-Lr, -FL, FL, Lr];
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
  { const g = new THREE.Group(); g.position.set(E[0] + 2.5, ground(E[0] + 2.5, E[1] - 1.5), E[1] - 1.5); root.add(g); const stone = rockL(0x7d8795), cap = powder(lam(0xf2f6ff));
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, r = 0.5 + rnd() * 0.4, m = add(blob(r), stone, Math.cos(a) * 1.1, r * 0.35, Math.sin(a) * 1.1, g); m.scale.y = 0.75; m.rotation.y = rnd() * 6; if (k % 2) add(new THREE.SphereGeometry(r * 0.8, 8, 5), cap, Math.cos(a) * 1.1, r * 0.78, Math.sin(a) * 1.1, g).scale.set(1, 0.35, 1); }
    { const k = modelPart('maerchen', 'gipfelkreuz'); k.rotation.y = SUMYAW + Math.PI / 2; g.add(k); } playerBlockers.push({ x: g.position.x, z: g.position.z, r: 1.5 });
    for (const sd of [-1, 1]) { const x = E[0] + 2.5 + sd * 4.2, z = E[1] - 1.5 + 1.2, b = new THREE.Group(); b.position.set(x, ground(x, z), z); b.rotation.y = -sd * 0.35; root.add(b); b.add(modelPart('maerchen', 'wegbank')); playerBlockers.push({ x, z, r: 0.7 }); clearArea?.(x, z, 1.2); }
    for (let k = 0; k < 7; k++) { const x = E[0] + 2.5 + (rnd() - 0.5) * 11, z = E[1] - 4 - rnd() * 3, r = 0.5 + rnd() * 0.8, m = add(blob(r), stone, x, ground(x, z) + r * 0.3, z); m.scale.y = 0.7; add(new THREE.SphereGeometry(r * 0.8, 8, 5), cap, x, ground(x, z) + r * 0.62, z).scale.set(1, 0.4, 1); }
    clearArea?.(g.position.x, g.position.z, 5);
    sign('🏔 Gipfelplatz – Gletscherpfad geschafft!', E[0] - 6.6, E[1] - 5, SUMYAW, 2.2); }   // links am Weg: rechts stünde es vor dem Wegweiser zu Umfahrung, Kammweg und Gondel

  // ---- Abgründe: dunkle Felsbrocken an der Kante, Pfosten mit Seil davor, Warnschild am ersten ----
  { const darkRock = rockL(0x6c7584), post = woodL(0x6a4326), rope = lam(0xcfc3a0), lipRock = new THREE.DodecahedronGeometry(1, 0);
    ABG.forEach(([ax, az, bx, bz, r], k) => {
      const lx = ax + r + 0.3, z0 = Math.min(az, bz), z1 = Math.max(az, bz), ps = [];
      for (let z = z0 + 0.5; z <= z1 - 0.5; z += 1.8) ps.push({ x: lx, z });
      ps.forEach((p, i) => { const y = ground(p.x, p.z); add(new THREE.CylinderGeometry(0.05, 0.07, 1.15, 6), post, p.x, y + 0.55, p.z); playerBlockers.push({ x: p.x - 0.2, z: p.z, r: 0.75 }); clearArea?.(p.x, p.z, 0.8);
        if (i) { const q = ps[i - 1], y2 = ground(q.x, q.z), len = Math.hypot(p.x - q.x, p.z - q.z, y - y2), m = add(new THREE.CylinderGeometry(0.018, 0.018, len, 5), rope, (p.x + q.x) / 2, (y + y2) / 2 + 0.98, (p.z + q.z) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.x - q.x, y - y2, p.z - q.z).normalize()); } });
      for (let z = z0 - 1; z <= z1 + 1; z += 2.2 + rnd()) { const x = lx - 1.2 - rnd() * 2.6, sc = 0.45 + rnd() * 0.75, m = add(lipRock, darkRock, x, ground(x, z) + sc * 0.15, z); m.scale.set(sc, sc * 0.7, sc * 1.1); m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); if (rnd() < 0.6) add(new THREE.SphereGeometry(sc * 0.8, 8, 5), powder(lam(0xf2f6ff)), x, ground(x, z) + sc * 0.5, z).scale.set(1, 0.35, 1); }
      if (!k) sign('⚠ Absturzgefahr', lx + 0.2, z1 - 0.3, Math.PI / 2, 1.3);
    }); }

  // ---- Lauf ----
  const nearWater = (x, z, m = 0) => { let b = 1e9, w = 1; for (let i = 0; i <= N; i++) { const d = Math.hypot(pts[i].x - x, pts[i].z - z); if (d < b) { b = d; w = hw(i); } } return b < w * (m ? 1.2 : 0.8) + m; };
  let lastGood = null, caveWas = false, time = 0, hintT = -99, wetHits = 0;
  const forest = createTrailForest({ root, ground, playerBlockers, keep: glacierKeep });
  const atmo = createAtmosphere({ trees: forest.spots, skipFog: (x, z) => Math.hypot(x - C.x, z - C.z) < C.len + 18, root, player, ground, audio, puff: (p, n) => puff?.(new THREE.Vector3(p.x, p.y, p.z), n), onThing, glowTex });
  atmoRef = atmo;
  const tales = createTales({ scene, player, ground, playerBlockers, clearArea, audio, glowTex, things, onThing, focus, puff: (p, n) => puff?.(new THREE.Vector3(p.x, p.y, p.z), n) });   // Märchenstationen am Weg
  const life = createTrailLife({ scene, player, ground, playerBlockers, clearArea, things, keys, joy, audio, puff: (p, n) => puff?.(new THREE.Vector3(p.x, p.y, p.z), n), onThing, glowTex });
  let mist = 0;
  function tick(t, dt) {
    life.tick(t, dt); tales.tick(t, dt); atmo.tick(t, dt); troll.tick(t, dt); mist -= dt; if (mist < 0) { mist = 0.7; const e = S.creek.at(-1); if (puff && Math.hypot(player.x - e[0], player.z - e[1]) < 45) puff(new THREE.Vector3(e[0], ground(e[0], e[1]) + 0.3, e[1]), 2); }   // Gischt, wo der Bach in den Teich fällt
    time += dt; flowT.value = time; foamMat.map.offset.y -= dt * 0.9;
    if (!rec.top && Math.hypot(player.x - TOPEND.x, player.z - TOPEND.z) < 5) { rec.top = true; save(); toast('🏔 Bergstation erreicht – der ganze Gletscherpfad ist geschafft!'); hearts?.({ x: player.x, y: player.y ?? 0, z: player.z }, 8); }
    const dx = player.x - C.x, dz = player.z - C.z, far = Math.hypot(player.x - cc.x, player.z - cc.z) > 40 && Math.hypot(dx, dz) > 45;
    for (const g of glows) g.material.opacity = 0.26 + 0.07 * Math.sin(time * 1.3 + g.position.x);
    if (far) { light.intensity = 0; return; }
    ICE_T.value = time; for (let i = 0; i < shafts.length; i++) shafts[i].material.opacity = 0.16 + 0.06 * Math.sin(time * 0.7 + i * 1.9);
    const inside = inCave(player.x, player.z); cosy = Math.max(0, Math.min(1, cosy + (inside && Math.hypot(player.x - hall.x, player.z - hall.z) < HR + 1 ? dt : -dt) * 0.8));   // in Brummels Halle: warmes Licht tief über dem Teetisch
    light.intensity += ((inside ? 3.5 + cosy * 0.5 : 2.5) - light.intensity) * Math.min(1, dt * 3); light.color.set(0x8fd4ff).lerp(WARM, cosy * 0.75); light.position.y = lightY - cosy * 0.5;
    if (inside !== caveWas) { caveWas = inside; audio?.cave?.(inside); if (inside && !troll.info().met) toast('❄️ Die Gletscherhöhle: Das Eis leuchtet – geh bis ganz nach hinten!'); }   // bis Brummel begrüßt ist
    if (player.jy > 0.03) return;
    if (nearWater(player.x, player.z) && !onCreekBridge(player.x, player.z)) {   // Wasser ist eisig: zurück ans Ufer, der Hinweis zeigt die Brücke
      if (lastGood) { player.x = lastGood.x; player.z = lastGood.z; } player.vx = player.vz = 0; wetHits++;
      if (time - hintT > 8) { hintT = time; toast('💧 Das Wasser ist eiskalt – nimm das Brücklein.'); }
      return;
    }
    lastGood = { x: player.x, z: player.z };
  }
  return {
    steine, wayA, wayA2, wayB, wayC, tales, forest: { trees: forest.trees, rocks: forest.rocks, felsen: forest.felsen }, tick, rec, life, atmo, troll, place: { x: C.x, z: C.z }, cross: { x: cc.x, z: cc.z }, caveAt: (t) => ({ ...cen(t), y: floorY(y0, t) }), hall, cave,
    collide, bankAt: (sd) => pcu(sd * (BL + 2.2)), blocked: glacierKeep, deckLift: (x, z) => Math.max(bridgeLift(x, z), creekLift(x, z)), get lift() { return Math.max(bridgeLift(player.x, player.z), creekLift(player.x, player.z)) + life.lift; }, bridge: { ...Bg, top },
    free: (x, z, r) => !inTunnel(x, z, r) && !taleKeep(x, z, r, false) && !nearWater(x, z) && Math.hypot(x - cc.x, z - cc.z) > 6 + r && nearest(x, z).d > halfW(nearest(x, z).t) + 3 + r,
    info: () => ({ ...rec, wetHits, creekLift: +creekLift(player.x, player.z).toFixed(2), cu: (({ u, v }) => ({ u: +u.toFixed(2), v: +v.toFixed(2) }))(creekUV(player.x, player.z)), bridgeCreek: { x: cp.x, z: cp.z, len: +(2 * BL).toFixed(1) }, inCave: inCave(player.x, player.z), west: westSign, lift: +bridgeLift(player.x, player.z).toFixed(2) }),
  };
}
