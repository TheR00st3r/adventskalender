// Geometrie-Helfer: statische Teile eines Objekts je Material-Art zu wenigen Meshes verschmelzen
// (Vertexfarben statt Einzelmaterialien) – spart sehr viele Zeichenaufrufe.
// Ausgenommen: Meshes/Gruppen mit userData.dyn, Instanzen, additive Materialien.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), gone = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dyn) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.userData.dyn) return;
    const m = o.material; if (Array.isArray(m) || m.vertexColors || !(m.isMeshLambertMaterial || m.isMeshBasicMaterial) || m.blending !== THREE.NormalBlending) return;
    if (!o.geometry.attributes.normal || !o.geometry.attributes.position) return;
    const key = [m.isMeshBasicMaterial ? 'b' : 'l', m.map ? m.map.uuid : '-', m.bumpMap ? m.bumpMap.uuid + m.userData.bump : '-', m.userData.grain ? JSON.stringify(m.userData.grain) : '-', m.transparent ? m.opacity : 1, m.side, m.depthWrite, m.emissive ? m.emissive.getHex() + ':' + m.emissiveIntensity : '', m.fog, m.flatShading].join('|');   // Materialien mit anderem Leuchten/Nebel nicht in einen Topf werfen
    const geo = o.geometry.clone(); geo.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const n = geo.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = m.color.r; col[i * 3 + 1] = m.color.g; col[i * 3 + 2] = m.color.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (!m.map) geo.deleteAttribute('uv');
    for (const nm of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(nm)) geo.deleteAttribute(nm);
    let gr = groups.get(key); if (!gr) groups.set(key, (gr = { mat: m, geos: [] })); gr.geos.push(geo); gone.push(o);
  });
  for (const { mat, geos } of groups.values()) {
    const list = geos.some((g) => !g.index) ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
    const merged = mergeGeometries(list, false); if (!merged) continue;
    const nm = mat.clone(); nm.color.set(0xffffff); nm.vertexColors = true; nm.needsUpdate = true;
    root.add(new THREE.Mesh(merged, nm));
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

/** Schneedecke für ein Schrägdach (Plane/Brettdach): Platte mit rundem Wulst rundum, Eckkugeln und ein paar Haufen.
 *  Liegt flach (Unterseite bei y = 0, Mitte im Ursprung); der Aufrufer setzt Position/Neigung auf die Dachfläche. */
export function snowRoof(mat, w, d) {
  const g = new THREE.Group(), r = 0.065, hx = w / 2 - 0.03, hz = d / 2 - 0.03;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.08, d - 0.06), mat); slab.position.y = 0.04; g.add(slab);
  const bead = (len, rad, x, z, alongX) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 12), mat); if (alongX) m.rotation.z = Math.PI / 2; else m.rotation.x = Math.PI / 2; m.position.set(x, 0.055, z); g.add(m); };
  bead(2 * hx, r, 0, hz, true); bead(2 * hx, r * 0.8, 0, -hz, true); bead(2 * hz, r, -hx, 0, false); bead(2 * hz, r, hx, 0, false);
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const c = new THREE.Mesh(new THREE.SphereGeometry(sz > 0 ? r : r * 0.8, 12, 8), mat); c.position.set(sx * hx, 0.055, sz * hz); g.add(c); }   // runde Ecken statt offener Stirnflächen
  for (let i = 0; i < 6; i++) { const h = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat); h.scale.set(0.2 + (i % 3) * 0.06, 0.06, 0.17); h.position.set((-0.42 + (i + 0.5) / 6 * 0.84) * (w - 0.5), 0.1, (((i * 5) % 7) / 6 - 0.5) * (d - 0.6)); g.add(h); }
  return g;
}

/** Weiche Schneehaube ohne Randwulst: flach gewölbt, leicht überstehend, mit zwei flachen Buckeln. Unterseite bei y = 0, Mitte im Ursprung. */
export function snowMound(mat, w, d, h = 0.1) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat); dome.scale.set(w / 2 + 0.02, h, d / 2 + 0.02); dome.position.y = -h * 0.15; g.add(dome);
  for (const [x, z, k] of [[-0.22, 0.1, 0.55], [0.2, -0.12, 0.45]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat); b.scale.set(w * 0.3 * k + 0.08, h * 0.7, d * 0.3 * k + 0.08); b.position.set(x * w, h * 0.5, z * d); g.add(b); }
  return g;
}
