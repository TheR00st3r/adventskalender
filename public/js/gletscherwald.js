// Märchenwald am Westhang des Gletscherpfads: Tannengruppen mit Lichtungen, Felsen mit Schneehaube, Schneebüsche.
// Instanziert (je Sorte ein Zeichenaufruf), feste Startwerte, ohne Wirkung auf den Zufall der übrigen Welt. Wege, Bach, Teich und Wegschmuck bleiben frei (keep).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tierGeo, tierSnow } from './geom.js';
import { PLAETZE } from './plaetze.js';
import { foliage } from './detail.js';
import { nearForest } from './waldlod.js';

const M = PLAETZE.gletscher.massiv, X1 = M.x1 + 22;
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

function bake(parts) {
  const list = parts.map(([g, c]) => {
    g = g.index ? g.toNonIndexed() : g; const sh = g.attributes.color?.array; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = sh ? sh[i * 3] : 1; a[i * 3] = col.r * k; a[i * 3 + 1] = col.g * k; a[i * 3 + 2] = col.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  });
  return mergeGeometries(list, false);
}

/** keep(x, z, r): true, wo etwas frei bleiben muss (Weg, Bach, Teich, Wegschmuck). Gibt { trees, rocks } (Anzahl) und spots (Bäume: x, z, k) und felsen (x, z, r) zurück. */
export function createTrailForest({ root, ground, playerBlockers, keep }) {
  const rnd = seeded(4242), lam = (o = {}) => foliage(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, ...o }));
  const shapes = (seg) => {   // seg: 6 = winzig (ganz weit weg), 12 = grob (Ferne), 24 = fein (Nähe)
  // Tanne: Stamm und drei Etagen mit Schneehauben
  const fir = [[new THREE.CylinderGeometry(0.13, 0.18, 1.0, 6).translate(0, 0.5, 0), 0x5a3a22]];
  [[1.25, 1.8, 1.35], [0.92, 1.7, 2.45], [0.58, 1.5, 3.5]].forEach(([r, h, y], i) => { fir.push([tierGeo(r, h, 6, seg).clone().translate(0, y, 0), 0x1d5a40]); fir.push([tierSnow(r, h, 6, i, seg).clone().translate(0, y, 0), 0xf2f6ff]); });
  // weitere Baumformen: schlanke Fichte (fünf enge Etagen), alter Baum mit langem Stamm und schmaler Krone, Jungtanne, kahler Baumstumpf-Wipfel (Windbruch)
  const tiers = (list, trunk, green) => { const o = [[new THREE.CylinderGeometry(0.11, 0.17, trunk, 6).translate(0, trunk / 2, 0), 0x4f3320]]; list.forEach(([r, h, y], i) => { o.push([tierGeo(r, h, 6, seg).clone().translate(0, y, 0), green]); o.push([tierSnow(r, h, 6, i + 1, seg).clone().translate(0, y, 0), 0xf2f6ff]); }); return o; };
  return [bake(fir), bake(tiers([[0.95, 1.4, 1.2], [0.8, 1.35, 1.95], [0.65, 1.3, 2.7], [0.5, 1.2, 3.4], [0.35, 1.1, 4.05]], 1.0, 0x1a5238)),
    bake(tiers([[0.8, 1.3, 2.4], [0.62, 1.2, 3.2], [0.42, 1.1, 3.95]], 2.4, 0x24604a)), bake(tiers([[0.7, 1.1, 0.75], [0.5, 1.0, 1.3]], 0.6, 0x2a6a4a)),
    bake([[new THREE.CylinderGeometry(0.08, 0.2, 3.6, 5).translate(0, 1.8, 0), 0x6a4a30], [new THREE.CylinderGeometry(0.03, 0.05, 1.1, 4).rotateZ(1.1).translate(0.45, 2.5, 0), 0x6a4a30], [new THREE.CylinderGeometry(0.03, 0.05, 0.9, 4).rotateZ(-1.0).translate(-0.4, 1.8, 0), 0x6a4a30], [tierSnow(0.3, 0.5, 6, 0, seg).clone().translate(0, 3.55, 0), 0xf2f6ff]])];
  };
  const geos = shapes(12), fine = shapes(24), dots = shapes(6);
  const pickV = (r) => (r < 0.44 ? 0 : r < 0.72 ? 1 : r < 0.84 ? 2 : r < 0.96 ? 3 : 4);

  // Verteilung: dichter Wald mit kleinen Lichtungen aus Rauschen; Wege, Furt und Teich bleiben offen
  const spots = [], grid = new Map(), cell = 2.4, key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  const crowded = (x, z, d) => { const i = Math.floor(x / cell), j = Math.floor(z / cell); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const q of grid.get((i + a) + ',' + (j + b)) || []) if (Math.hypot(q.x - x, q.z - z) < d * (q.k + 1) * 0.5 + 0.6) return true; return false; };
  for (let tries = 0; tries < 60000 && spots.length < 1300; tries++) {
    const x = M.x0 + 6 + rnd() * (X1 - M.x0 - 6), z = M.zS - 14 + rnd() * (M.zN - M.zS + 6);   // bis X1: auch am Weg östlich des Westhangs (zur Höhle hin) Wald
    if (x < M.x0 + 4 || z > M.zN + 2) continue;
    const dens = vnoise(x * 0.045, z * 0.045) * 0.7 + vnoise(x * 0.14 + 9, z * 0.14) * 0.3;   // Haine
    if (dens < 0.14 + 0.06 * rnd()) continue;   // nur noch wenige, kleine Lichtungen
    const k = 0.9 + rnd() * rnd() * 1.4 + (rnd() < 0.02 ? 1.2 : 0);
    if (keep(x, z, 1.3 + 0.6 * k)) continue;   // Stamm gut neben dem Weg, die Äste dürfen darüber ragen (Waldweg)
    if (crowded(x, z, 1.9 * k)) continue;
    const g = ground(x, z); if (Math.max(Math.abs(ground(x + 1, z) - ground(x - 1, z)), Math.abs(ground(x, z + 1) - ground(x, z - 1))) > 1.6) continue;   // Gefälle über 80 %: Felswand oder Steilhang, dort stünden Bäume im Nichts
    const q = { x, z, k, a: rnd() * 6.28, h: 0.85 + rnd() * 0.5, y: g, v: pickV(rnd()) };
    spots.push(q); const kk = key(x, z); (grid.get(kk) || grid.set(kk, []).get(kk)).push(q);
  }
  const o = new THREE.Object3D(), c = new THREE.Color(), tm = lam();
  geos.forEach((geo, v) => {
    const list = spots.filter((q) => q.v === v); if (!list.length) return;
    const trees = new THREE.InstancedMesh(geo, tm, list.length);
    list.forEach((q, i) => {
      o.position.set(q.x, q.y - 0.12, q.z); o.rotation.set((rnd() - 0.5) * 0.06, q.a, (rnd() - 0.5) * 0.06); o.scale.set(q.k, q.k * q.h, q.k); o.updateMatrix(); trees.setMatrixAt(i, o.matrix);
      trees.setColorAt(i, c.setScalar(0.8 + rnd() * 0.3));
      playerBlockers?.push({ x: q.x, z: q.z, r: 0.5 * q.k + 0.2 });
    });
    trees.instanceMatrix.needsUpdate = true; if (trees.instanceColor) trees.instanceColor.needsUpdate = true; trees.frustumCulled = false; root.add(nearForest(trees, fine[v], dots[v]));
  });

  // Felsen mit Schneehaube, bevorzugt im Saum und an Lichtungsrändern
  const rg = new THREE.DodecahedronGeometry(1).toNonIndexed(); rg.computeVertexNormals();
  const nr = rg.attributes.normal, col = new Float32Array(nr.count * 3), cc = new THREE.Color();
  for (let i = 0; i < nr.count; i++) { cc.set(nr.getY(i) > 0.35 ? 0xe8eefc : 0x5c6577); col.set([cc.r, cc.g, cc.b], i * 3); }
  rg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const rocks = [];
  for (let tries = 0; tries < 4000 && rocks.length < 90; tries++) {
    const x = M.x0 + 6 + rnd() * (M.x1 - M.x0 - 6), z = M.zS - 10 + rnd() * (M.zN - M.zS), k = 0.5 + rnd() * rnd() * 2.4;
    if (keep(x, z, 2.4 + k) || !keep(x, z, 14) || rocks.some((q) => Math.hypot(q.x - x, q.z - z) < 3 + k)) continue;
    rocks.push({ x, z, k, a: rnd() * 6.28, b: rnd() });
  }
  const rm = new THREE.InstancedMesh(rg, lam({ flatShading: true }), rocks.length);
  rocks.forEach((q, i) => { o.position.set(q.x, ground(q.x, q.z) + q.k * 0.1, q.z); o.rotation.set(q.b * 0.5, q.a, 0); o.scale.set(q.k, q.k * 0.7, q.k * 0.9); o.updateMatrix(); rm.setMatrixAt(i, o.matrix); if (q.k > 0.85) playerBlockers?.push({ x: q.x, z: q.z, r: q.k * 0.8 }); });
  rm.instanceMatrix.needsUpdate = true; rm.frustumCulled = false; root.add(rm);
  return { trees: spots.length, rocks: rocks.length, felsen: rocks.map((q) => ({ x: q.x, z: q.z, r: q.k })), spots };
}
