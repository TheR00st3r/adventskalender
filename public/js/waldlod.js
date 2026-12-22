// Wälder nah fein, fern einfach: Der ursprüngliche InstancedMesh bleibt unsichtbar als Vorlage (seine Matrizen gelten weiter, auch wenn später Bäume verschwinden).
// Gezeichnet werden drei Meshes: die nächsten Bäume rund um die Kamera mit feiner Form, die übrigen mit der groben. Den Umkreis gibt die Grafikstufe vor.
// Dazwischen liegt ein Übergang, damit kein Baum umspringt: Dort stehen beide Formen ineinander. Erst wächst die grobe aus dem Inneren der feinen heraus, dann zieht sich die feine in die grobe zurück (je Baum nach seiner Entfernung).
// Die groben sind geteilt: Nur die bis SHADOW Meter (mid) werfen Schatten, der Rest (far) liegt außerhalb des Schattenfensters und würde dort nur mitgerechnet.
import * as THREE from 'three';

const PER_M = 4, MAX = 440, BAND = 0.65, SLACK = 2, SHADOW = 60, forests = [], _c = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0); let lastD = -1;   // je Meter Umkreis höchstens 4 feine Bäume je Wald

export function nearForest(base, fine) { forests.push({ base, fine, far: null, mid: null, near: null, both: 0, fade: { value: new THREE.Vector2(-2, -1) } }); return base; }

function fading(src, fade, fine) {   // fade: Beginn und Ende des Übergangs in Metern
  const m = src.clone(), own = src.onBeforeCompile, key = src.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r); sh.uniforms.uLod = fade;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uLod;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float k = clamp((distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition) - uLod.x) / (uLod.y - uLod.x), 0.0, 1.0);\n  transformed.xz *= mix(0.55, 1.0, ${fine ? 'min(1.0, 2.0 - 2.0 * k)' : 'min(1.0, 2.0 * k)'}); }`);
  };
  m.customProgramCacheKey = () => key + '|lod' + fine; return m;
}
function build(f) {
  const { base } = f, n = base.count, make = (geo, mat, cap) => { const m = new THREE.InstancedMesh(geo, mat, cap); if (base.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.position.copy(base.position); m.quaternion.copy(base.quaternion); m.scale.copy(base.scale); base.parent.add(m); return m; };
  const coarse = fading(base.material, f.fade, false);
  f.far = make(base.geometry, coarse, n); f.far.userData.noCast = true; f.mid = make(base.geometry, coarse, n); f.mid.frustumCulled = false; f.near = make(f.fine, fading(base.material, f.fade, true), Math.min(n, MAX)); f.near.frustumCulled = false; f.far.frustumCulled = base.frustumCulled;
  base.computeBoundingSphere(); f.far.boundingSphere = base.boundingSphere; base.visible = false;
}
/** cam: Weltposition der Kamera, D: Umkreis in Metern (0 = überall einfach). Rechnet nur, wenn sich die Kamera merklich bewegt hat. */
export function updateForests(cam, D, force = false) {
  if (!force && D === lastD && cam.distanceToSquared(last) < 2.25) return; last.copy(cam); lastD = D;
  const cap = Math.min(MAX, D * PER_M);
  for (const f of forests) {
    if (!f.base.parent) continue; if (!f.far) build(f);
    f.base.updateWorldMatrix(true, false); const c = f.base.worldToLocal(_c.copy(cam)), B = f.base.instanceMatrix.array, C = f.base.instanceColor?.array, n = f.base.count, dist = f.dist ||= new Float32Array(n); let a = 0, b = 0, e = 0;
    const inside = []; for (let i = 0; i < n; i++) { const o = i * 16; dist[i] = Math.hypot(B[o + 12] - c.x, B[o + 13] - c.y, B[o + 14] - c.z); if (D && dist[i] < D + SLACK) inside.push(dist[i]); }
    // dichter Wald: der Umkreis schrumpft, bis die Höchstzahl reicht – so sind es immer die nächsten Bäume
    const R = inside.length > cap ? inside.sort((x, y) => x - y)[cap] - SLACK : D, r0 = R * BAND; f.fade.value.set(D ? r0 : -2, D ? R : -1);
    const put = (m, k, i) => { for (let q = 0; q < 16; q++) m.instanceMatrix.array[k * 16 + q] = B[i * 16 + q]; if (C) for (let q = 0; q < 3; q++) m.instanceColor.array[k * 3 + q] = C[i * 3 + q]; };
    for (let i = 0; i < n; i++) {   // SLACK: so weit darf die Kamera bis zur nächsten Rechnung wandern
      const near = D > 0 && dist[i] < R + SLACK && b < cap; if (near) put(f.near, b++, i);
      if (!near || dist[i] > r0 - SLACK) { if (dist[i] < SHADOW) put(f.mid, e++, i); else put(f.far, a++, i); }
    }
    f.both = a + b + e - n; f.far.count = a; f.near.count = b; f.near.visible = b > 0; f.mid.count = e; f.mid.visible = e > 0; for (const m of [f.far, f.mid, f.near]) { m.instanceMatrix.needsUpdate = true; if (C) m.instanceColor.needsUpdate = true; }
  }
}
export const forestInfo = () => ({ forests: forests.length, all: forests.reduce((s, f) => s + f.base.count, 0), near: forests.reduce((s, f) => s + (f.near?.count || 0), 0), far: forests.reduce((s, f) => s + (f.far ? f.far.count + f.mid.count - f.both : 0), 0), radius: forests.map((f) => +f.fade.value.y.toFixed(1)) });
