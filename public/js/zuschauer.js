// Publikum auf den Tribünen der Sprungschanze (schanzenanlage.js): Dorfleute wie im Rest des Spiels – Mantel mit Pelzsaum, Zipfelmütze mit Bommel, Schal, Gesicht, Fäustlinge –, aber als wenige Instanz-Netze,
// damit rund hundert von ihnen nur eine Handvoll Zeichenaufrufe kosten. Manche haben eine Kuhglocke oder ein Fähnchen dabei.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const farbig = (parts) => mergeGeometries(parts.map(([g, c]) => {
  g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}), false);
const kugel = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 8) => new THREE.SphereGeometry(r, n, Math.max(4, n - 2)).scale(sx, sy, sz).translate(x, y, z), ring = (R, r, x, y, z, n = 10) => new THREE.TorusGeometry(R, r, 3, n).rotateX(Math.PI / 2).translate(x, y, z);
const dreh = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), pick = (a) => a[(Math.random() * a.length) | 0];
const MANTEL = [0xc4483a, 0x3b4a6b, 0xd9a637, 0x2f6b3a, 0x7a4a8a, 0x2f7de0, 0xa8553a, 0x3f8f8a, 0xe08a9a], MUETZE = [0xf6f1e6, 0xc4262e, 0x2a3a6e, 0xffc83d, 0x2f9e66, 0x8a4ad8], SCHAL = [0xffc83d, 0xf6f1e6, 0xc4262e, 0x3fbf7f, 0x2f7de0], PELZ = 0xf6f3ec;

/** leute: [{ x, y, z, yaw }]; tick(dt, mood) mit mood { kind: ruhe | spannung | jubel | oh, up: 0 … 1 (Arme hoch) } */
export function createZuschauer(grp, leute) {
  const N = leute.length; leute.forEach((f, i) => Object.assign(f, { k: i % 6 === 2 ? 0.72 + Math.random() * 0.1 : 0.9 + Math.random() * 0.12, ph: Math.random() * 6.3, v: 0.7 + Math.random() * 0.6, art: ['glocke', '', 'fahne', '', '', 'fahne'][(Math.random() * 6) | 0] }));
  const netz = (geo, n, bunt) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: !!bunt, emissive: 0x100d14 }), n); m.frustumCulled = false; m.userData.dyn = true; grp.add(m); return m; };
  const koerper = netz(farbig([[kugel(0.2, 0, 1.1, 0, 1, 1.02, 1, 9), 0xf3c9a5], [kugel(0.03, 0, 1.075, 0.2, 1, 0.9, 0.9, 5), 0xee9c9c],
    ...[-1, 1].flatMap((s) => [[kugel(0.024, s * 0.072, 1.13, 0.183, 1, 1.25, 0.6, 5), 0x1c1c24], [kugel(0.036, s * 0.115, 1.045, 0.158, 1, 0.8, 0.5, 5), 0xee9c9c], [new THREE.CylinderGeometry(0.075, 0.08, 0.2, 6, 1, true).translate(s * 0.105, 0.2, 0), 0x2b3050], [kugel(0.1, s * 0.105, 0.05, 0.035, 1, 0.75, 1.45, 6), 0x4a2f22]]),
    [new THREE.TorusGeometry(0.044, 0.011, 3, 6, Math.PI).rotateZ(Math.PI).translate(0, 1.03, 0.185), 0x8a3a3a], [ring(0.315, 0.04, 0, 0.3, 0), PELZ], [ring(0.265, 0.024, 0, 0.56, 0), 0x2b3050], [ring(0.216, 0.048, 0, 1.215, 0), PELZ], [kugel(0.065, 0, 1.64, 0, 1, 1, 1, 6), PELZ]]), N, true);
  const mantel = netz(dreh([[0.31, 0.28], [0.33, 0.36], [0.3, 0.54], [0.255, 0.76], [0.21, 0.89], [0.16, 0.96], [0, 0.98]], 12), N), muetze = netz(dreh([[0.225, 0], [0.18, 0.2], [0.11, 0.34], [0.05, 0.41], [0, 0.43]], 10).translate(0, 1.2, 0), N);
  const schal = netz(mergeGeometries([ring(0.2, 0.058, 0, 0.955, 0), new THREE.BoxGeometry(0.1, 0.27, 0.045).translate(0.1, 0.8, 0.235)].map((q) => { q = q.toNonIndexed(); q.deleteAttribute('uv'); return q; })), N);
  const arm = netz(farbig([[new THREE.CapsuleGeometry(0.072, 0.2, 2, 6).translate(0, -0.17, 0), 0xffffff], [ring(0.07, 0.024, 0, -0.3, 0, 6), 0xffffff], [kugel(0.08, 0, -0.4, 0, 1, 1.1, 0.95, 6), 0x6a6a78]]), 2 * N, true);
  const zahl = (a) => { const L = leute.filter((f) => f.art === a); L.forEach((f, i) => { f.ai = i; }); return Math.max(1, L.length); };
  const TEIL = {
    glocke: netz(farbig([[new THREE.CylinderGeometry(0.05, 0.095, 0.17, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.66).translate(0, -0.15, 0), 0xc9963a], [new THREE.CylinderGeometry(0.1, 0.1, 0.02, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.66).translate(0, -0.235, 0), 0xe0b659], [new THREE.TorusGeometry(0.045, 0.014, 4, 6).translate(0, -0.045, 0), 0xc4262e]]), zahl('glocke'), true),
    fahne: netz(farbig([[new THREE.CylinderGeometry(0.012, 0.012, 0.75, 4).translate(0, 0.3, 0), 0x8a5a34], [new THREE.BoxGeometry(0.36, 0.12, 0.015).translate(0.18, 0.6, 0), 0xc4262e], [new THREE.BoxGeometry(0.36, 0.12, 0.015).translate(0.18, 0.48, 0), PELZ]]), zahl('fahne'), true),
  };
  for (const [a, m] of Object.entries(TEIL)) if (!leute.some((f) => f.art === a)) m.count = 0;
  { const c = new THREE.Color(); leute.forEach((f, i) => { const h = pick(MANTEL); mantel.setColorAt(i, c.setHex(h)); for (const o of [0, 1]) arm.setColorAt(2 * i + o, c); muetze.setColorAt(i, c.setHex(pick(MUETZE))); schal.setColorAt(i, c.setHex(pick(SCHAL))); }); }
  mantel.instanceMatrix = muetze.instanceMatrix = schal.instanceMatrix = koerper.instanceMatrix;   // gleiche Lage: nur einmal rechnen und hochladen
  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), e = new THREE.Euler(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), EINS = new THREE.Vector3(1, 1, 1);
  let t = 0;
  function tick(dt, mood) {
    t += dt; const up = mood.up, jubel = mood.kind === 'jubel';
    leute.forEach((f, i) => {
      const hop = jubel ? Math.abs(Math.sin(t * 6 * f.v + f.ph)) * 0.2 * up : 0, w = Math.sin(t * 9 * f.v + f.ph), glocke = f.art === 'glocke';
      M.compose(p.set(f.x, f.y + hop, f.z), q.setFromEuler(e.set(mood.kind === 'oh' ? 0.14 : 0, f.yaw + Math.sin(t * 0.7 * f.v + f.ph) * 0.12, Math.sin(t * 1.1 + f.ph) * 0.03 + w * 0.04 * up, 'YXZ')), s.setScalar(f.k)); koerper.setMatrixAt(i, M);
      for (const o of [0, 1]) {   // links Glocke oder Fähnchen, rechts wird gewinkt
        const x = o ? 1 : -1, laut = !o && glocke, auf = laut ? 0 : up;
        e.set(laut ? -0.1 - 1.5 * up + w * 0.25 * up : -0.1, 0, x * (0.12 + 2.5 * auf + w * 0.28 * auf + (laut ? 0.6 * up : 0)), 'XYZ'); A.compose(p.set(x * 0.285, 0.88, 0), q.setFromEuler(e), EINS).premultiply(M); arm.setMatrixAt(2 * i + o, A);
        if (!o && f.art) { p.set(0, -0.42, 0.04).applyMatrix4(A); B.compose(p, q.setFromEuler(e.set(glocke ? w * 0.75 * up : 0, f.yaw, glocke ? 0 : w * 0.3 * up, 'YXZ')), s.setScalar(f.k)); TEIL[f.art].setMatrixAt(f.ai, B); }
      }
    });
    for (const m of [koerper, arm, TEIL.glocke, TEIL.fahne]) m.instanceMatrix.needsUpdate = true;
  }
  return { tick, n: N };
}
