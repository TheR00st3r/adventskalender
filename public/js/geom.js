// Geometrie-Helfer: statische Teile eines Objekts je Material-Art zu wenigen Meshes verschmelzen
// (Vertexfarben statt Einzelmaterialien) – spart sehr viele Zeichenaufrufe.
// Ausgenommen: Meshes/Gruppen mit userData.dyn, Instanzen, additive Materialien.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { bau, powder, surfAttr, isWood, isSnow } from './detail.js';

// Astetagen: je Größe einmal berechnet und geteilt
const tierCache = new Map();
// Eine Astetage = Kern plus einzelne, überhängende Zweige (spitz zulaufend, mit gezacktem Rand). Der Schnee liegt auf denselben Zweigen, daher passen beide immer aufeinander.
// segs < 16: grobe Form für die Ferne (ein Kranz, kurze Zweige); sonst zwei Kränze. segs < 10: winzige Form für ganz weit weg (addStar). Eigene Winkel statt Zufall: die Welt bleibt gleich.
function tierBranches(r, hh, lobes, segs) {
  const far = segs < 16, out = [], ring = (n, r0, y0, r1, y1, w, ph) => { for (let i = 0; i < n; i++) { const j = Math.sin(i * 12.9 + ph * 7.1 + lobes) * 0.5, q = Math.sin(i * 5.3 + ph * 3.7); out.push({ a: (i + 0.28 * j) / n * Math.PI * 2 + ph, r0, y0, r1: r1 * (1 + 0.09 * q), y1: y1 - 0.05 * r * q, w: w * (1 + 0.15 * j), K: far ? 2 : 4 }); } };
  if (far) ring(lobes + 2, r * 0.1, hh * 0.36, r * 1.04, -hh * 0.47, r * 0.44, 0.3);
  else { ring(lobes + 5, r * 0.3, hh * 0.02, r * 1.05, -hh * 0.46, r * 0.3, 0); ring(lobes, r * 0.05, hh * 0.42, r * 0.72, -hh * 0.18, r * 0.27, 0.4); }
  return out;
}
/** Ein Zweig als schmales Dach: Grat in der Mitte, Ränder tiefer. lift/narrow/end formen daraus die Schneeauflage. */
function addBranch(G, b, { lift = 0, narrow = 1, end = 1, under = true, shade = null }) {
  const ca = Math.cos(b.a), sa = Math.sin(b.a), at = [];
  for (let k = 0; k <= b.K; k++) {
    const s = k / b.K * end, tip = k === b.K, R = b.r0 + (b.r1 - b.r0) * s, y = b.y0 + (b.y1 - b.y0) * Math.pow(s, 0.85) + 0.05 * b.r1 * Math.max(0, s - 0.7) / 0.3;
    const w = tip ? 0.012 : b.w * narrow * (0.45 + 0.55 * Math.sin(Math.min(1, s * 1.7) * Math.PI / 2)) * (1 - 0.62 * s * s) * (b.K > 2 && k % 2 ? 1.12 : 0.9);
    at.push([R, y + lift * (tip ? 0.25 : 1), w]);
  }
  const put = (R, y, side) => { G.pos.push(ca * R - sa * side, y, sa * R + ca * side); if (shade) { const f = shade(Math.hypot(R, side)); G.col.push(f, f, f); } return G.pos.length / 3 - 1; };
  const top = at.map(([R, y, w]) => [put(R - w * 0.12, y - w * 0.42, -w), put(R, y, 0), put(R - w * 0.12, y - w * 0.42, w)]);
  for (let k = 0; k < b.K; k++) { const [a, m, c] = top[k], [d, n, e] = top[k + 1]; G.idx.push(a, m, d, m, n, d, m, c, n, c, e, n); }
  if (!under) return;
  const low = at.map(([R, y, w]) => [put(R - w * 0.12, y - w * 0.44, -w), put(R - w * 0.12, y - w * 0.44, w)]);
  for (let k = 0; k < b.K; k++) { const [a, c] = low[k], [d, e] = low[k + 1]; G.idx.push(a, d, c, c, d, e); }
}
function addCore(G, prof, seg, shade) {
  const o = G.pos.length / 3; prof.forEach(([R, y]) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; G.pos.push(Math.cos(a) * R, y, Math.sin(a) * R); if (shade) { const f = shade(R); G.col.push(f, f, f); } } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const p = o + j * (seg + 1) + i, q = p + seg + 1; if (prof[j][0] > 0) G.idx.push(p, p + 1, q); if (prof[j + 1][0] > 0) G.idx.push(p + 1, q + 1, q); }
}
/** Eine ganze Etage als gezackter Kegel: Zacken an den Spitzen der Zweige, dazwischen eingezogen. Schnee: derselbe Kegel, nur kürzer (tip, gap: Anteil bis zur Zacke und bis zur Lücke) und um lift angehoben */
function addStar(G, r, hh, B, { lift = 0, tip = () => 1, gap = 1, shade = null }) {
  const put = (a, R, y, k) => { R *= k; y = hh / 2 + (y - hh / 2) * k + lift; G.pos.push(Math.cos(a) * R, y, Math.sin(a) * R); if (shade) { const f = shade(R); G.col.push(f, f, f); } return G.pos.length / 3 - 1; };
  const peak = put(0, 0, 0, 0), rim = [];
  B.forEach((b, i) => { const next = i + 1 < B.length ? B[i + 1].a : B[0].a + Math.PI * 2; rim.push(put(b.a, b.r1, b.y1, tip(i)), put((b.a + next) / 2, r * 0.75, -hh * 0.3, gap)); });
  rim.forEach((p, i) => G.idx.push(peak, rim[(i + 1) % rim.length], p));
}
function tierDone(G) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(G.pos.length / 3 * 2), 2));
  if (G.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(G.col, 3)); g.setIndex(G.idx); g.computeVertexNormals(); return g;
}
export function tierGeo(r, hh, lobes = 7, segs = 24) {
  const key = r.toFixed(2) + hh.toFixed(2) + lobes + '/' + segs; let g = tierCache.get(key); if (g) return g;
  const G = { pos: [], col: [], idx: [] }, shade = (R) => 0.5 + 0.8 * Math.min(1, R / r) ** 2;   // innen dunkel, Zweigspitzen hell
  if (segs < 10) addStar(G, r, hh, tierBranches(r, hh, lobes, segs), { shade });
  else { addCore(G, [[0, hh / 2], [r * 0.4, hh * 0.04], [r * 0.66, -hh * 0.34], [0, -hh * 0.2]], segs < 16 ? 6 : 10, (R) => 0.8 * shade(R));
    for (const b of tierBranches(r, hh, lobes, segs)) addBranch(G, b, { shade }); }
  g = tierDone(G); g.userData.shade = true;   // mergeStatic rechnet die Helligkeit ein
  tierCache.set(key, g); return g;
}
// Schnee auf einer Astetage: Kappe an der Spitze und je Zweig eine Auflage, die unterschiedlich weit hinausreicht. variant gibt drei verschiedene Verwehungen.
export function tierSnow(r, hh, lobes, variant, SEG = 42) {
  const key = 's' + r.toFixed(2) + hh.toFixed(2) + lobes + variant + '/' + SEG; let g = tierCache.get(key); if (g) return g;
  const G = { pos: [], col: [], idx: [] }, thick = 0.02 + r * 0.035;
  const K = (i) => 0.5 + 0.5 * Math.sin(i * 2.4 + variant * 2.1);
  if (SEG < 10) addStar(G, r, hh, tierBranches(r, hh, lobes, SEG), { lift: thick, tip: (i) => 0.66 + 0.3 * K(i), gap: 0.86, shade: () => 0.65 });
  else addCore(G, [[0, hh / 2 + thick * 1.6], [r * 0.2, hh * 0.3 + thick], [r * 0.36, hh * 0.08]], SEG < 16 ? 6 : 10);
  if (SEG >= 10) tierBranches(r, hh, lobes, SEG).forEach((b, i) => { const k = K(i); addBranch(G, b, { lift: thick, narrow: 0.62 + 0.2 * k, end: 0.6 + 0.32 * k, under: false }); });
  g = tierDone(G); tierCache.set(key, g); return g;
}
/** Lichterketten-Birne: leicht länglich, oben heller, mit dunkler Fassung. Die Helligkeit steckt in den Vertexfarben (userData.shade: mergeStatic rechnet sie mit ein),
 *  damit die Birne aus der Nähe nicht wie eine flache Scheibe aussieht. Einzeln gezeichnete Materialien brauchen vertexColors. */
export function bulbGeometry(r) {
  const glass = new THREE.SphereGeometry(r, 12, 10).scale(1, 1.3, 1), cap = new THREE.CylinderGeometry(r * 0.5, r * 0.6, r * 0.8, 8).translate(0, r * 1.45, 0);
  const paint = (g, k) => { const P = g.attributes.position, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) c.fill(k(P.getY(i) / (r * 1.3)), i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const g = mergeGeometries([paint(glass, (y) => 0.8 + 0.45 * y), paint(cap, () => 0.05)]); g.userData.shade = true; return g;
}

/** Schneewehe an Mauern: ein Band entlang des offenen Linienzugs walls ([x, z] in Hauskoordinaten, von vorn rechts hinten herum nach vorn links), an den Enden und nach außen weich auslaufend.
 *  matrix = Lage des Hauses, shade = Größe [b, t] und Mitte des Hausschattens (footShade) am Boden, high/reach = Höhe und Breite, ground = Bodenhöhe. aFoot: äußerer Rand der Stelle, siehe driftMaterial. */
export function snowDrift(walls, matrix, { seed = 1, shade = null, high: hk = 1, reach: rk = 1, ground = null } = {}) {
  const NZ = 10, path = [], pos = [], idx = [], col = [], wave = (s, a, b) => Math.sin(s * a + seed * b);
  let len = 0; const add = (x, z, nx, nz, step, corner) => { len += step; path.push([x, z, nx, nz, len, corner]); };
  const dirs = walls.slice(1).map(([x, z], i) => { const dx = x - walls[i][0], dz = z - walls[i][1], L = Math.hypot(dx, dz); return { L, nx: -dz / L, nz: dx / L, a: Math.atan2(-dz, dx) }; });
  const bend = dirs.map((d, i) => { const t = i ? d.a - dirs[i - 1].a : 0; return Math.atan2(Math.sin(t), Math.cos(t)); }), sharp = (i) => (i <= 0 || i >= dirs.length ? 1 : Math.min(1, Math.abs(bend[i]) / 1.5));
  dirs.forEach(({ L, nx, nz, a }, w) => {
    const [x0, z0] = walls[w], [x1, z1] = walls[w + 1], n = Math.ceil(L / 0.12), fan = bend[w] > 0 ? Math.round(bend[w] / (Math.PI / 16)) : 0;
    for (let i = 1; i < fan; i++) { const b = a - bend[w] * (1 - i / fan); add(x0, z0, Math.sin(b), Math.cos(b), 0.06, sharp(w)); }   // Außenecke: Fächer um den Eckbalken
    for (let i = 0; i <= n; i++) { const t = i / n; add(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx, nz, i ? L / n : 0, Math.max(0, (1 - t * L / 0.7) * sharp(w), (1 - (1 - t) * L / 0.7) * sharp(w + 1))); }
  });
  for (const [x, z, nx, nz, s, corner] of path) {
    const e = Math.min(1, Math.min(s, len - s) / 0.7), end = e * e * (3 - 2 * e), solid = Math.min(1, end * 20), c = corner * corner * (3 - 2 * corner);
    const reach = rk * (0.95 + 0.12 * wave(s, 1.7, 1) + 0.07 * wave(s, 3.9, 2.1)) * (0.45 + 0.55 * end) * (1 - 0.18 * c), high = hk * (0.33 + 0.07 * wave(s, 1.15, 1.3) + 0.03 * wave(s, 2.7, 1)) * end * (1 - 0.18 * c);   // an den Ecken verweht der Wind
    for (let j = 0; j <= NZ; j++) {
      const k = j / NZ, px = x + nx * k * reach, pz = z + nz * k * reach, f = Math.min(1, (1 - k) * 2.2); pos.push(px, 0.03 * solid + high * (0.5 + 0.5 * Math.cos(Math.PI * k)) ** 1.7, pz);
      const r = shade ? Math.min(1, Math.hypot((px - (shade[2] || 0)) / shade[0], (pz - (shade[3] || 0)) / shade[1]) * 2) : 1, t = 1 - 0.5 * (r < 0.55 ? 1 - r * 0.61 : (1 - r) * 1.48); col.push(t, t, t, f * f * (3 - 2 * f) * solid);   // Rand läuft durchsichtig in den Boden aus; t = der weiche Hausschatten, der dort auf dem Boden liegt
    }
  }
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < NZ; j++) { const a = i * (NZ + 1) + j, b = a + NZ + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx); g.computeVertexNormals(); g.applyMatrix4(matrix);
  const P = g.attributes.position, foot = new Float32Array(P.count * 3);
  if (ground) { const y0 = matrix.elements[13]; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) - y0 + ground(P.getX(i), P.getZ(i))); }
  for (let i = 0; i < P.count; i++) { const o = i - i % (NZ + 1) + NZ; foot.set([P.getX(o), P.getY(o), P.getZ(o)], i * 3); }
  g.setAttribute('aFoot', new THREE.BufferAttribute(foot, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(P.count), 1)); return g;
}
/** Linienzug für runde Mauern: Bogen von Winkel a0 bis a1 (0 = vorn, π/2 = rechts, π = hinten). */
export const arcWall = (r, a0, a1, cz = 0, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.sin(a) * r, cz + Math.cos(a) * r]; });
/** Weicher Hausschatten [b, t, x, z] als Fläche, die dem Boden folgt. */
export function footShade([w, d, cx = 0, cz = 0], matrix, ground) {
  const g = new THREE.PlaneGeometry(w, d, 14, 14).rotateX(-Math.PI / 2).translate(cx, 0, cz).applyMatrix4(matrix), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const h = ground(P.getX(i), P.getZ(i)); P.setY(i, h + (Math.abs(h) < 1e-4 ? 0.004 : 0.03)); }
  return g;
}
/** Schneewehen nehmen den Schatten ihres äußeren Rands: sonst zeichnet die Dachkante dicht an der Wand einen geraden Schattenstreifen hinein.
 *  aGlow = Stärke des warmen Scheins (Farbe glow) an dieser Stelle: die Lichtflächen am Boden enden an der verdeckten Wand, auf der Wehe gäbe das eine Kante. */
export function driftMaterial(m, glow) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey?.();
  m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFoot; attribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;').replace('#include <shadowmap_vertex>', '#define worldPosition vec4(aFoot, 1.0)\n#include <shadowmap_vertex>\n#undef worldPosition');
    sh.uniforms.uGlow = { value: glow }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uGlow; varying float vGlow;')
      .replace('#include <dithering_fragment>', '{ vec4 snow = gl_FragColor; gl_FragColor = vec4(uGlow, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor = vec4(snow.rgb + gl_FragColor.rgb * vGlow, snow.a); }\n#include <dithering_fragment>'); };   // wie eine additive Lichtfläche gerechnet
  m.customProgramCacheKey = () => key + '|drift'; return m;
}
/** Material als Schnee markieren (Ton und Mulden wie der Schneeboden): die Quader-Helfer (boxGeo) bauen daraus weiche Schneedecken statt Klötze. */
export const softSnow = (m) => (m.userData.soft = true, powder(m));
export const boxGeo = (w, h, d, mat) => (mat?.userData.soft ? snowBox(w, h, d) : new THREE.BoxGeometry(w, h, d));
/** Schneedecke mit den Maßen eines Quaders (Mitte im Ursprung): runde Ecken, unregelmäßiger Rand, buckelige Oberseite. Geteilt – vor dem Verformen klonen. */
const slabs = new Map();
export function snowBox(w, h, d) {
  const key = [w, h, d].map((v) => v.toFixed(3)).join(); let g = slabs.get(key); if (g) return g;
  const r = Math.min(h * 1.2, w * 0.45, d * 0.45), ph = (w * 13 + d * 7) % 6.283, amp = Math.min(h * 0.4, 0.035);
  const axis = (len) => { const e = [0, 0.07, 0.25, 0.55, 1].map((k) => k * r - len / 2), n = Math.min(28, Math.ceil((len - 2 * r) / 0.11)); return [...e, ...Array.from({ length: Math.max(0, n - 1) }, (_, i) => e[4] + (len - 2 * r) * (i + 1) / n), ...e.map((v) => -v).reverse()]; };
  const xs = axis(w), zs = axis(d), N = xs.length, pos = [], idx = [], wob = (t) => 0.6 * Math.sin(t * 11 + ph) + 0.4 * Math.sin(t * 23 + ph * 2);
  for (const top of [1, 0]) for (const z0 of zs) for (const x0 of xs) {
    let x = x0, z = z0, dx = w / 2 - Math.abs(x), dz = d / 2 - Math.abs(z), edge = Math.min(dx, dz);
    const R = r * 1.5;
    if (dx < R && dz < R) { let ox = R - dx, oz = R - dz; const L = Math.hypot(ox, oz); if (L > R) { ox *= R / L; oz *= R / L; x = Math.sign(x0) * (w / 2 - R + ox); z = Math.sign(z0) * (d / 2 - R + oz); } edge = R - Math.min(R, L); }
    const prof = Math.sqrt(1 - (1 - Math.min(1, Math.max(0, edge / r))) ** 2), lift = top * prof * (h * 1.12 + Math.min(h * 0.24, 0.04) * (Math.sin(x0 * 3.3 + ph) * Math.sin(z0 * 2.7 + ph * 1.7) + 0.45 * Math.sin((x0 + z0) * 5.9 + ph)));
    pos.push(x + amp * wob(z0) * x0 / (w / 2), lift - h / 2, z + amp * wob(x0 + 1) * z0 / (d / 2));
  }
  for (const [o, up] of [[0, true], [N * zs.length, false]]) for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = o + j * N + i, b = a + 1, c = a + N, e = c + 1; if (up) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c);
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  slabs.set(key, g); return g;
}
/** Schneewulst auf der Traufe: eine durchgehende Rolle mit wechselnder Dicke (Stützwerte radii), an den Enden rund; flat = liegt unten flach auf (Fenstersturz). Entlang x. */
export function snowRoll(len, radii, flat = false) {
  const NX = 44, M = 12, pos = [], idx = [];
  for (let i = 0; i <= NX; i++) {
    const t = i / NX, f = t * (radii.length - 1), a = Math.min(radii.length - 2, Math.floor(f)), r = (radii[a] + (radii[a + 1] - radii[a]) * (f - a)) * Math.max(0.05, 1 - (2 * t - 1) ** 10) ** 0.5;
    for (let j = 0; j <= M; j++) { const an = (j / M) * Math.PI * 2; pos.push((t - 0.5) * len, Math.cos(an) * r * (flat ? (j > M / 4 && j < M * 0.75 ? 0.12 : 0.42) : 0.36) + r * 0.04, Math.sin(an) * r * (0.66 + 0.07 * Math.sin(t * len * 9 + len))); }
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Ein Tannenzweig: Länge 1 entlang +x, gezackter Rand, leicht gefaltet und zur Spitze hängend; obenauf ein Schneefleck. Farben je Ecke.
let frondG = null;
export function firFrond() {
  if (frondG) return frondG;
  const pos = [], col = [], C = (h) => new THREE.Color(h), dark = C(0x0f4a32), mid = C(0x1f7048), tip = C(0x4aa878), snow = C(0xeef4ff), shade = C(0xb9c9e4);
  const tri = (...v) => { for (const [p, c] of v) { pos.push(...p); col.push(c.r, c.g, c.b); } };
  const layer = (t0, t1, n, wk, lift, cBase, cEdge) => {
    const y = (t) => -0.22 * t * t + lift, w = (t) => wk * 0.34 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82)) + 0.012, at = (i) => t0 + (t1 - t0) * i / n;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a = at(i), b = at(i + 1), c = a + (b - a) * 0.95;
      const A = [[a, y(a) + 0.05, 0], cBase], B = [[b, y(b) + 0.05, 0], cBase], I = [[a, y(a), s * w(a) * 0.42], cBase], J = [[b, y(b), s * w(b) * 0.42], cBase], T = [[c + 0.05, y(c) - 0.02, s * w(c)], cEdge];
      if (s > 0) { tri(A, I, T); tri(A, T, B); tri(B, T, J); } else { tri(A, T, I); tri(A, B, T); tri(B, J, T); }
    }
    const e = [[t1 + 0.09, y(t1) - 0.01, 0], cEdge], l = [[t1, y(t1), w(t1) * 0.42], cBase], r = [[t1, y(t1), -w(t1) * 0.42], cBase], m = [[t1, y(t1) + 0.05, 0], cBase];
    tri(m, l, e); tri(m, e, r);
  };
  layer(0, 0.9, 5, 1, 0, dark, tip);
  layer(0.34, 0.74, 3, 0.56, 0.05, snow, shade);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals();
  { const P = g.attributes.position, N = g.attributes.normal, m = new Map(), key = (i) => [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join();   // Normalen über die Kanten mitteln: weicher Schnee statt gefaltetem Papier
    for (let i = 0; i < P.count; i++) { const v = m.get(key(i)) || m.set(key(i), new THREE.Vector3()).get(key(i)); v.x += N.getX(i); v.y += N.getY(i); v.z += N.getZ(i); }
    for (let i = 0; i < P.count; i++) { const v = m.get(key(i)); v.normalize(); N.setXYZ(i, v.x, v.y, v.z); } }
  return frondG = g;
}
let frondM = null;
export const frondMaterial = () => frondM ||= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

/** Girlande aus Tannenzweigen von x0 bis x1 (Höhe y, Tiefe z), in bows Bögen um sag durchhängend; ein einziges Mesh. */
export function firGarland(x0, x1, y, z, bows = 3, sag = 0.15) {
  const n = Math.round((x1 - x0) / 0.06), parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i <= n; i++) for (const side of [-1, 1]) {
    const t = i / n, j = Math.sin(i * 12.9898 + side) * 43758.5453, r = j - Math.floor(j);
    p.set(x0 + (x1 - x0) * t, y - Math.abs(Math.sin(t * Math.PI * bows)) * sag, z);
    e.set(side * (0.5 + r * 0.7), side * (0.55 + r * 0.9) - (side < 0 ? 0 : Math.PI * 0.1), -0.25 + r * 0.5, 'YXZ'); s.setScalar(0.21 + r * 0.08);
    parts.push(firFrond().clone().applyMatrix4(m.compose(p, q.setFromEuler(e), s)));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), frondMaterial()); for (const g of parts) g.dispose();
  return mesh;
}

// Warmer Lichtschein auf dem Schnee vor Fenstern und Buden: oben in der Textur (= an der Wand) hell, nach vorn und zur Seite weich aus.
let spillTex = null;
export function lightSpill(w, d, opacity = 0.34, color = 0xffa850) {
  if (!spillTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.scale(1, 2); const gr = g.createRadialGradient(64, 0, 0, 64, 0, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#ffffff8c'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
    spillTex = new THREE.CanvasTexture(c); spillTex.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, 0, d / 2), new THREE.MeshBasicMaterial({ map: spillTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.renderOrder = 4; return m;   // liegt über Pflaster und Wegen; Ursprung an der Lichtquelle, Schein fällt nach +z
}

/** Berg für den Horizont: unregelmäßige Grate und Rinnen, zerfranste Schneegrenze, Mondseite heller, Dunst am Fuß. Farbe und Licht stecken in den Vertexfarben
 *  (MeshBasic, ohne Nebel). Fuß bei y = 0, Gipfel bei y ≈ h. seed macht jeden Berg anders, ohne den Zufall der Welt zu verbrauchen. */
export function mountainGeometry(r, h, seed, o) {   // jeder Berg anders: Grundriss, Flankenschwung und bei etwa zwei Dritteln ein niedrigerer Nebengipfel
  const f = (k) => (Math.sin((seed + 1) * k) * 43758.5453 % 1 + 1) % 1, main = peakGeometry(r, h, seed, o, 0.95 + f(12.9) * 0.6, 0.7 + f(78.2) * 0.3); if (f(37.7) > 0.68) return main;
  const a = f(51.3) * 6.283, d = r * (0.4 + f(23.1) * 0.2);
  return mergeGeometries([main, peakGeometry(r * 0.62, h * (0.5 + f(91.7) * 0.28), (seed * 7.31 + 0.13) % 1, o, 1.1, 0.85).translate(Math.cos(a) * d, 0, Math.sin(a) * d)]);
}
function peakGeometry(r, h, seed, { rock, snow, haze, light }, bow, flat) {
  const SEG = 46, ROW = 13; let s = (Math.floor(seed * 1e6) % 2147483646) + 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), ph = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3, rnd() * 6.3];
  const ridge = (a) => 0.2 * Math.sin(a * 3 + ph[0]) + 0.13 * Math.sin(a * 5 + ph[1]) + 0.08 * Math.sin(a * 9 + ph[2]);
  const lean = { x: (rnd() - 0.5) * r * 0.3, z: (rnd() - 0.5) * r * 0.3 };   // Gipfel nicht genau über der Mitte
  const rows = [];
  for (let j = 0; j <= ROW; j++) {
    const t = j / ROW, row = [];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2, top = j === ROW, rr = top ? 0 : r * Math.pow(1 - t, bow) * (1 + ridge(a + t * 0.9) * (1 + t * 0.6) + 0.07 * Math.sin(a * 17 + ph[3] + t * 5) * (1 - t * 0.5) + (rnd() - 0.5) * 0.1);
      row.push(new THREE.Vector3(Math.cos(a) * rr + lean.x * t, h * t + (j && !top ? (rnd() - 0.5) * h * 0.05 : 0), Math.sin(a) * rr * flat + lean.z * t));
    }
    rows.push(row);
  }
  const pos = [], col = [], c = new THREE.Color(), n = new THREE.Vector3(), e = new THREE.Vector3(), R = new THREE.Color(rock), S = new THREE.Color(snow), H = new THREE.Color(haze), L = new THREE.Vector3().copy(light).normalize();
  const face = (p, q, o) => {
    n.subVectors(q, p).cross(e.subVectors(o, p)).normalize(); if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) return;
    const y = (p.y + q.y + o.y) / 3 / h, a = Math.atan2((p.z + q.z + o.z) / 3, (p.x + q.x + o.x) / 3);
    const white = y + 0.3 * (n.y - 0.55) > 0.56 + 0.11 * Math.sin(a * 7 + ph[3]) + 0.07 * Math.sin(a * 13 + ph[0]) + (rnd() - 0.5) * 0.09;
    const k = 0.72 + 0.6 * Math.max(0, n.dot(L)) + (rnd() - 0.5) * 0.06 + (white ? 0 : 0.07 * Math.sin(y * 38 + a * 3 + ph[1]));   // Gesteinsbänder im Fels
    for (const v of [p, q, o]) { c.copy(white ? S : R).multiplyScalar(k).lerp(H, Math.pow(Math.max(0, 1 - v.y / (h * 0.75)), 1.5) * 0.85); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
  };
  for (let j = 0; j < ROW; j++) for (let i = 0; i < SEG; i++) { const k = (i + 1) % SEG; face(rows[j][i], rows[j + 1][i], rows[j][k]); face(rows[j][k], rows[j + 1][i], rows[j + 1][k]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// ---- Fernmodell: alles Deckende eines Objekts als EIN Mesh, Texturen durch ihre Durchschnittsfarbe ersetzt (spart Zeichenaufrufe in der Ferne) ----
const means = new Map();
function meanColor(t) {
  let c = means.get(t.uuid); if (c) return c;
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data; c = new THREE.Color().setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace); means.set(t.uuid, c); return c;
}
/** Deckende, unbewegte Meshes unter root (ohne die Teilbäume dyn/skip): genau die, die ein Fernmodell ersetzen kann. */
export function solidParts(root, skip) {
  const out = [];
  root.traverse((o) => {
    const m = o.material; if (!o.isMesh || o.isInstancedMesh || Array.isArray(m) || !(m.isMeshLambertMaterial || m.isMeshBasicMaterial) || m.blending !== THREE.NormalBlending || (m.transparent && (m.map || m.opacity < 0.7))) return;
    for (let p = o; p && p !== root; p = p.parent) if (p.userData.dyn || p === skip) return;
    out.push(o);
  });
  return out;
}
export function farMesh(root, parts, material, minR = 0.08) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), geos = [];
  for (const o of parts) {
    const m = o.material, src = o.geometry; if (!src.boundingSphere) src.computeBoundingSphere();
    const mx = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); if (!m.isMeshBasicMaterial && src.boundingSphere.radius * mx.getMaxScaleOnAxis() < minR) continue;   // Kleinteile fallen weg, leuchtend bunte bleiben (sonst fällt das Umschalten auf)
    const g = new THREE.BufferGeometry(), n = src.attributes.position.count; g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone());
    g.setIndex(src.index ? src.index.clone() : [...Array(n).keys()]); g.applyMatrix4(mx);
    const base = m.color.clone(); if (m.map?.image) base.multiply(meanColor(m.map));
    const vc = (m.vertexColors || src.userData.shade) && src.attributes.color, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = base.r * (vc ? vc.getX(i) : 1); col[i * 3 + 1] = base.g * (vc ? vc.getY(i) : 1); col[i * 3 + 2] = base.b * (vc ? vc.getZ(i) : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // für figureShader (detail.js): unbeleuchtete Teile bleiben auch fern unbeleuchtet
    g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aEm', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSty', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 || !m.isMeshBasicMaterial ? 0 : 4)), 2));
    geos.push(g);
  }
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), material); mesh.userData.dyn = true; mesh.visible = false; return mesh;
}

/** Mesh mit Materialliste (Kasten mit beschrifteter Front, Scheit mit Schnittflächen) als Gruppe mit einem Mesh je Material: three.js zeichnet sonst jede Fläche einzeln, sechs Aufrufe je Kasten */
export function perMaterial(mesh) {
  const g = new THREE.Group(), src = mesh.geometry, ix = src.index?.array, by = new Map(); g.name = mesh.name; g.position.copy(mesh.position); g.quaternion.copy(mesh.quaternion); g.scale.copy(mesh.scale);
  for (const { start, count, materialIndex } of src.groups) { const m = mesh.material[materialIndex]; let l = by.get(m); if (!l) by.set(m, (l = [])); for (let i = start; i < start + count; i++) l.push(ix ? ix[i] : i); }
  for (const [m, l] of by) { const p = new THREE.BufferGeometry(); for (const k in src.attributes) p.setAttribute(k, src.attributes[k]); p.setIndex(l); g.add(new THREE.Mesh(p, m)); }
  return g;
}

const _sc = new THREE.Vector3();
export function mergeStatic(root, build = false) {   // build: Gebautes im Freien – Holz und Schnee bekommen ihre Oberfläche aus bau() (detail.js), nicht für Figuren
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), gone = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dyn) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.userData.dyn) return;
    const m = o.material; if (Array.isArray(m) || m.vertexColors || !(m.isMeshLambertMaterial || m.isMeshBasicMaterial) || m.blending !== THREE.NormalBlending) return;
    if (!o.geometry.attributes.normal || !o.geometry.attributes.position) return;
    const lam = m.isMeshLambertMaterial, snow = m.userData.soft || m.userData.bau === 'snow' || (build && lam && !m.map && isSnow(m.color)), bk = !build || !lam || (m.map && !m.userData.wood) ? -1 : snow ? 1 : m.userData.wood ? 3 : isWood(m.color) ? 2 : 0;
    const key = [bk >= 0 ? 'B' : snow ? 's' : '', m.isMeshBasicMaterial ? 'b' : 'l', m.map ? m.map.uuid : '-', m.bumpMap ? m.bumpMap.uuid + m.userData.bump : '-', bk < 0 && m.userData.grain ? JSON.stringify(m.userData.grain) : '-', m.transparent ? m.opacity : 1, m.side, m.depthWrite, m.emissive ? m.emissive.getHex() + ':' + m.emissiveIntensity : '', m.fog, m.flatShading, o.geometry.attributes.aFade ? 'f' : ''].join('|');   // Materialien mit anderem Leuchten/Nebel nicht in einen Topf werfen
    const geo = o.geometry.clone(); geo.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const n = geo.attributes.position.count, fade = o.geometry.attributes.aFade, C = fade ? 4 : 3, col = new Float32Array(n * C); const sh = o.geometry.userData.shade ? geo.attributes.color : null; for (let i = 0; i < n; i++) { const k = sh ? sh.getX(i) : 1; col[i * C] = m.color.r * k; col[i * C + 1] = m.color.g * k; col[i * C + 2] = m.color.b * k; if (fade) col[i * C + 3] = fade.getX(i); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, C)); if (!m.map) geo.deleteAttribute('uv');
    for (const nm of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(nm)) geo.deleteAttribute(nm);
    if (bk >= 0) geo.setAttribute('aSf', surfAttr(o.geometry, bk, _sc.setFromMatrixScale(o.matrixWorld), gone.length + 1, m.map && o.geometry.attributes.uv));
    let gr = groups.get(key); if (!gr) groups.set(key, (gr = { mat: m, geos: [], bau: bk >= 0, fade })); gr.geos.push(geo); gone.push(o);
  });
  for (const { mat, geos, bau: b, fade } of groups.values()) {
    const list = geos.some((g) => !g.index) ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
    const merged = mergeGeometries(list, false); if (!merged) continue;
    const nm = mat.clone(); nm.color.set(0xffffff); nm.vertexColors = true; nm.needsUpdate = true; if (b) bau(nm);
    const out = new THREE.Mesh(merged, nm); root.add(out);
    if (fade) { out.userData.snowHeap = true; nm.transparent = true; nm.depthWrite = false; out.renderOrder = 5; }   // Schneehaufen: laufen am Rand weich in den Boden aus, gezeichnet nach Lichtflecken und Kontaktschatten (die sonst als Kante hindurchschneiden)
  }
  for (const o of gone) o.parent.remove(o);
}

// Flaches Band (indiziert, mit uv) deckungsgleich auf die Gitter-Bodenfläche legen: jedes Dreieck wird an den Gitterlinien und Zell-Diagonalen zerschnitten,
// jede Ecke bekommt die Höhe der gezeichneten Fläche plus `lift`. So kann der Boden nirgends durchstechen, auch ohne polygonOffset.
// axis = Gitterlinien (aufsteigend, für x und z gleich), height(x, z) = Höhe der gezeichneten Fläche
export function drapeOnGrid(src, axis, height, lift) {
  const P = src.attributes.position, T = src.attributes.uv, I = src.index.array, pos = [], uv = [], idx = [], seen = new Map();
  const cut = (poly, f) => {   // Teil des Vielecks mit f(p) <= 0 (p = [x, z, u, v])
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], fa = f(a), fb = f(b);
      if (fa <= 0) out.push(a);
      if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); out.push(a.map((c, n) => c + (b[n] - c) * t)); }
    }
    return out;
  };
  const vert = (p) => {
    const key = p.map((c) => c.toFixed(4)).join();
    let n = seen.get(key); if (n === undefined) { n = pos.length / 3; seen.set(key, n); pos.push(p[0], height(p[0], p[1]) + lift, p[1]); uv.push(p[2], p[3]); }
    return n;
  };
  const cell = (v) => { let i = 0; while (i < axis.length - 2 && axis[i + 1] <= v) i++; return i; };
  const emit = (poly) => {
    for (let k = 2; k < poly.length; k++) {
      const a = poly[0], b = poly[k - 1], c = poly[k];
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-7) idx.push(vert(a), vert(b), vert(c));
    }
  };
  for (let t = 0; t < I.length; t += 3) {
    const tri = [0, 1, 2].map((k) => { const n = I[t + k]; return [P.getX(n), P.getZ(n), T.getX(n), T.getY(n)]; });
    const xs = tri.map((p) => p[0]), zs = tri.map((p) => p[1]);
    for (let i = cell(Math.min(...xs)); i <= cell(Math.max(...xs)); i++) for (let j = cell(Math.min(...zs)); j <= cell(Math.max(...zs)); j++) {
      const x0 = axis[i], x1 = axis[i + 1], z0 = axis[j], z1 = axis[j + 1];
      let q = cut(tri, (p) => x0 - p[0]); q = cut(q, (p) => p[0] - x1); q = cut(q, (p) => z0 - p[1]); q = cut(q, (p) => p[1] - z1);
      if (q.length < 3) continue;
      const diag = (p) => (p[0] - x0) / (x1 - x0) + (p[1] - z0) / (z1 - z0) - 1;
      emit(cut(q, diag)); emit(cut(q, (p) => -diag(p)));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Schneedecke für ein Schrägdach (Plane/Brettdach): eine durchgehende Decke mit welliger Oberfläche, rund auslaufenden Rändern und leicht unregelmäßigem Saum.
 *  Liegt flach (Unterseite bei y = 0, Mitte im Ursprung); der Aufrufer setzt Position/Neigung auf die Dachfläche. */
export function snowRoof(mat, w, d) {
  const box = new THREE.BoxGeometry(w, 1, d, 40, 4, 24); box.deleteAttribute('uv'); box.deleteAttribute('normal');
  const geo = mergeVertices(box), P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), k = P.getY(i) + 0.5, z = P.getZ(i), u = Math.min(1, Math.abs(x) / (w / 2)), v = Math.min(1, Math.abs(z) / (d / 2));
    const edge = Math.sqrt(Math.max(0, 1 - u ** 10)) * Math.sqrt(Math.max(0, 1 - v ** 8));   // 0 am Rand, 1 in der Fläche
    const wave = 0.5 + 0.28 * Math.sin(x * 4.3 + z * 1.7) + 0.22 * Math.sin(x * 2.1 - z * 5.2 + 1.3);
    const hem = 1 + 0.025 * Math.sin(x * 9 + 2) * v ** 6;   // Saum vorn und hinten nicht wie mit dem Lineal gezogen
    P.setXYZ(i, x, k * (0.07 + edge * (0.04 + 0.075 * wave)), z * hem);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat));
  return g;
}

/** Wie mergeStatic, aber in Kacheln von size Metern: Langgezogenes (Wege) wird nur gezeichnet, soweit es im Blick ist. */
export function mergeCells(root, build = false, size = 24) {
  const cells = new Map();
  for (const o of [...root.children]) { const key = Math.floor(o.position.x / size) + ',' + Math.floor(o.position.z / size); let c = cells.get(key); if (!c) { cells.set(key, (c = new THREE.Group())); root.add(c); } c.add(o); }
  for (const c of cells.values()) mergeStatic(c, build);
}

/** Halbkugel (Radius 1) als unregelmäßiger Schneeklumpen: verbeulter Umriss und buckelige Oberfläche statt glattem Ei. Drei Varianten, geteilt. */
const lumps = [];
export function snowLump(v = 0) {
  v = ((v % 3) + 3) % 3; if (lumps[v]) return lumps[v];
  const g = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position, ph = v * 2.3 + 0.7;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const rim = 1 + (0.13 * Math.sin(a * 3 + ph) + 0.08 * Math.sin(a * 5 + ph * 2.1) + 0.04 * Math.sin(a * 9 + ph)) * Math.hypot(x, z);
    const top = 1 + 0.16 * Math.sin(x * 5.1 + ph) * Math.sin(z * 4.3 + ph * 1.7) + 0.08 * Math.sin((x + z) * 9 + ph);
    p.setXYZ(i, x * rim, y * top, z * rim);
  }
  g.computeVertexNormals(); return (lumps[v] = g);
}

/** Schneehaufen am Boden (Radius 1, Höhe 1, Fuß bei y = 0): Glockenform, die flach in den Boden ausläuft, unregelmäßiger Umriss, Gipfel leicht versetzt. Drei Varianten, geteilt. */
const heaps = [];
export function snowHeap(v = 0) {
  v = ((v % 3) + 3) % 3; if (heaps[v]) return heaps[v];
  const N = 28, M = 9, ph = v * 2.3 + 0.7, pos = [0, 1, 0], uv = [0, 0], fade = [1], idx = [];
  for (let j = 1; j <= M; j++) for (let i = 0; i < N; i++) {
    const k = j / M, a = i / N * Math.PI * 2, r = k * (1 + 0.14 * Math.sin(a * 2 + ph) + 0.09 * Math.sin(a * 3 + ph * 2.1) + 0.04 * Math.sin(a * 5 + ph)), x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x + (1 - k) * k * 0.5 * Math.cos(ph), (0.5 + 0.5 * Math.cos(Math.PI * k)) * (1 + k * 0.45 * Math.sin(x * 3.1 + ph) * Math.sin(z * 2.7 + ph * 1.7)), z); uv.push(0, 0); fade.push(Math.min(1, (1 - k) / 0.45) ** 1.3);
  }
  for (let i = 0; i < N; i++) { const n = (i + 1) % N; idx.push(0, 1 + n, 1 + i); for (let j = 0; j < M - 1; j++) { const a = 1 + j * N + i, b = 1 + j * N + n; idx.push(a, b, a + N, b, b + N, a + N); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1)); g.setIndex(idx); g.computeVertexNormals(); return (heaps[v] = g);
}

/** Viele weich auslaufende Schneehaufen (wie in mergeStatic, nur instanziert). */
export function heapField(v, n) {
  const g = snowHeap(v).clone(), F = g.attributes.aFade, col = new Float32Array(F.count * 4).fill(1); for (let i = 0; i < F.count; i++) col[i * 4 + 3] = F.getX(i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.deleteAttribute('aFade');
  const m = new THREE.InstancedMesh(g, powder(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false })), n); m.renderOrder = 5; return m;
}

const softs = [];
/** Ein einzelner weich auslaufender Schneehaufen (Radius 1, Höhe 1) als eigenes Mesh. */
export function softHeap(v = 0) { v = ((v % 3) + 3) % 3; const h = softs[v] ||= heapField(v, 1), m = new THREE.Mesh(h.geometry, h.material); m.renderOrder = 5; return m; }

/** Schneeschicht über einer gekrümmten Fläche: at(u, v, h) liefert den Punkt in Höhe h über der Fläche (u, v von 0 bis 1), h läuft an den Rändern rund auf null. Rand edges: [u-Rand, v0-Rand, v1-Rand]. */
export function snowSheet(NU, NV, thick, at, { closed = false } = {}) {
  const pos = [], idx = [], fall = (d) => Math.sqrt(1 - (1 - Math.max(0, Math.min(1, d))) ** 2);
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = i / NU, v = 0.5 - 0.5 * Math.cos(Math.PI * j / NV), e = fall(Math.min(v, 1 - v) * 9) * (closed ? 1 : fall(Math.min(u, 1 - u) * 14)); pos.push(...at(u, v, e * thick(u, v) - (1 - e) * 0.02)); }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal, L = NU * (NV + 1); for (let j = 0; j <= NV; j++) { const x = n.getX(j) + n.getX(L + j), y = n.getY(j) + n.getY(L + j), z = n.getZ(j) + n.getZ(L + j), l = Math.hypot(x, y, z) || 1; for (const o of [j, L + j]) n.setXYZ(o, x / l, y / l, z / l); } }   // Naht
  return g;
}

/** Weiche Schneehaube ohne Randwulst: flach gewölbt, leicht überstehend, mit zwei flachen Buckeln. Unterseite bei y = 0, Mitte im Ursprung. */
export function snowMound(mat, w, d, h = 0.1) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(snowLump(Math.round(w * 10)), mat); dome.scale.set(w / 2 + 0.02, h, d / 2 + 0.02); dome.position.y = -h * 0.15; g.add(dome);
  for (const [x, z, k] of [[-0.22, 0.1, 0.55], [0.2, -0.12, 0.45]]) { const b = new THREE.Mesh(snowLump(Math.round(d * 10) + (x > 0 ? 1 : 2)), mat); b.scale.set(w * 0.3 * k + 0.08, h * 0.7, d * 0.3 * k + 0.08); b.position.set(x * w, h * 0.5, z * d); g.add(b); }
  return g;
}
