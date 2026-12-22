// Wälder nah fein, fern einfach: Der ursprüngliche InstancedMesh bleibt unsichtbar als Vorlage (seine Matrizen gelten weiter, auch wenn später Bäume verschwinden).
// Gezeichnet werden zwei Meshes: die Bäume im Umkreis der Kamera mit feiner Form, alle übrigen mit der groben. Den Umkreis gibt die Grafikstufe vor.
import * as THREE from 'three';

const NEAR_MAX = 160, forests = [], _c = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0); let lastD = -1;

export function nearForest(base, fine) { forests.push({ base, fine, far: null, near: null }); return base; }

function build(f) {
  const { base } = f, n = base.count, make = (geo, cap) => { const m = new THREE.InstancedMesh(geo, base.material, cap); if (base.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.position.copy(base.position); m.quaternion.copy(base.quaternion); m.scale.copy(base.scale); base.parent.add(m); return m; };
  f.far = make(base.geometry, n); f.near = make(f.fine, Math.min(n, NEAR_MAX)); f.near.frustumCulled = false; f.far.frustumCulled = base.frustumCulled;
  base.computeBoundingSphere(); f.far.boundingSphere = base.boundingSphere; base.visible = false;
}
/** cam: Weltposition der Kamera, D: Umkreis in Metern (0 = überall einfach). Rechnet nur, wenn sich die Kamera merklich bewegt hat. */
export function updateForests(cam, D, force = false) {
  if (!force && D === lastD && cam.distanceToSquared(last) < 2.25) return; last.copy(cam); lastD = D;
  for (const f of forests) {
    if (!f.base.parent) continue; if (!f.far) build(f);
    f.base.updateWorldMatrix(true, false); const c = f.base.worldToLocal(_c.copy(cam)), B = f.base.instanceMatrix.array, C = f.base.instanceColor?.array; let a = 0, b = 0;
    for (let i = 0; i < f.base.count; i++) {
      const o = i * 16, dx = B[o + 12] - c.x, dy = B[o + 13] - c.y, dz = B[o + 14] - c.z, near = b < NEAR_MAX && dx * dx + dy * dy + dz * dz < D * D, m = near ? f.near : f.far, k = near ? b++ : a++;
      for (let q = 0; q < 16; q++) m.instanceMatrix.array[k * 16 + q] = B[o + q];
      if (C) for (let q = 0; q < 3; q++) m.instanceColor.array[k * 3 + q] = C[i * 3 + q];
    }
    f.far.count = a; f.near.count = b; f.near.visible = b > 0; for (const m of [f.far, f.near]) { m.instanceMatrix.needsUpdate = true; if (C) m.instanceColor.needsUpdate = true; }
  }
}
export const forestInfo = () => ({ forests: forests.length, all: forests.reduce((s, f) => s + f.base.count, 0), near: forests.reduce((s, f) => s + (f.near?.count || 0), 0), far: forests.reduce((s, f) => s + (f.far?.count || 0), 0) });
