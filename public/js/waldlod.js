// Wälder nah fein, fern einfach: Der ursprüngliche InstancedMesh bleibt unsichtbar als Vorlage (seine Matrizen gelten weiter, auch wenn später Bäume verschwinden).
// Gezeichnet werden vier Meshes: die nächsten Bäume rund um die Kamera mit feiner Form, die übrigen mit der groben, ganz weit weg mit einer winzigen. Den Umkreis gibt die Grafikstufe vor.
// Dazwischen liegt ein Übergang, damit kein Baum umspringt: Dort stehen beide Formen ineinander. Erst wächst die grobe aus dem Inneren der feinen heraus, dann zieht sich die feine in die grobe zurück (je Baum nach seiner Entfernung).
// Gezeichnet wird nur, was im Blickfeld liegt (mit Rand, damit nicht jede Kopfbewegung neu rechnet). Bäume daneben und dahinter stehen in der Liste weiter hinten und zählen nur fürs Schattenbild mit.
// Die groben sind geteilt: Nur die bis SHADOW Meter (mid) werfen Schatten, der Rest (far) liegt außerhalb des Schattenfensters und würde dort nur mitgerechnet. Ab TINY (tiny) genügt eine winzige Form: Dort ist ein Baum höchstens rund 50 Bildpunkte hoch.
import * as THREE from 'three';

const PER_M = 4, MAX = 440, BAND = 0.65, SLACK = 2, SHADOW = 60, TINY = 150, EDGE = 12 * Math.PI / 180, TURN = Math.cos(2.5 * Math.PI / 180), forests = [], _c = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _s = new THREE.Sphere(), _f = new THREE.Frustum(), _view = new THREE.Matrix4(), _m = new THREE.Matrix4(), last = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion(); let lastKey = '';   // je Meter Umkreis höchstens 4 feine Bäume je Wald

export function nearForest(base, fine, dot) { forests.push({ base, fine, dot, tiny: null, far: null, mid: null, near: null, both: 0, fade: { value: new THREE.Vector2(-2, -1) } }); return base; }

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
  f.far = make(base.geometry, coarse, n); f.far.userData.noCast = true; f.tiny = make(f.dot, coarse, n); f.tiny.userData.noCast = true; f.mid = make(base.geometry, coarse, n); f.mid.frustumCulled = false; f.near = make(f.fine, fading(base.material, f.fade, true), Math.min(n, MAX)); f.near.frustumCulled = false; f.far.frustumCulled = f.tiny.frustumCulled = base.frustumCulled;
  for (const m of [f.mid, f.near]) { m.onBeforeShadow = () => { m.count = m.userData.cast; }; m.onAfterShadow = () => { m.count = m.userData.seen; }; }
  if (!f.fine.boundingSphere) f.fine.computeBoundingSphere(); if (!base.geometry.boundingSphere) base.geometry.computeBoundingSphere(); f.size = Math.max(...[f.fine, base.geometry].map((g) => g.boundingSphere.center.length() + g.boundingSphere.radius));
  base.computeBoundingSphere(); f.far.boundingSphere = f.tiny.boundingSphere = base.boundingSphere; base.visible = false;
}
/** D: Umkreis in Metern (0 = überall einfach), reach: so weit neben und hinter der Kamera werfen Bäume noch Schatten ins Bild. Rechnet nur, wenn sich die Kamera merklich bewegt oder gedreht hat. */
export function updateForests(scene, camera, D, reach = 0, winterFir = null) {
  const cam = camera.position, key = [scene.id, D, reach, !!winterFir, camera.fov.toFixed(0), camera.aspect.toFixed(2)].join();
  if (key === lastKey && cam.distanceToSquared(last) < 2.25 && Math.abs(lastQ.dot(camera.quaternion)) > TURN) return; last.copy(cam); lastQ.copy(camera.quaternion); lastKey = key;
  { const v = Math.min(1.5, camera.fov * Math.PI / 360 + EDGE), h = Math.min(1.5, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + EDGE), t = Math.tan(v) * 0.1, r = Math.tan(h) * 0.1; _view.compose(cam, camera.quaternion, _one).invert().premultiply(_m.makePerspective(-r, r, t, -t, 0.1, camera.far)); }
  const cap = Math.min(MAX, D * PER_M);
  for (const f of forests) {
    if (!f.base.parent) continue; if (!f.scene) { let q = f.base; while (q.parent) q = q.parent; f.scene = q; } if (f.scene !== scene) continue; if (!f.far) build(f);
    if (winterFir && !f.round) {
      // Die verschiedenen Wälder verwenden unterschiedliche lokale Maße.
      const source = f.base.geometry;
      source.computeBoundingBox();
      const size = source.boundingBox.getSize(new THREE.Vector3());
      const shape = segments => {
        const geo = winterFir(true, 1, segments);
        geo.computeBoundingBox();
        const dim = geo.boundingBox.getSize(new THREE.Vector3());
        return geo.scale(size.x/dim.x,size.y/dim.y,size.z/dim.z).translate(0,source.boundingBox.min.y,0);
      };
      f.round = { near:shape(24), mid:shape(9) };
    }
    if (f.round) {
      f.near.geometry = winterFir ? f.round.near : f.fine;
      f.mid.geometry = winterFir ? f.round.mid : f.base.geometry;
    }
    f.base.updateWorldMatrix(true, false); const c = f.base.worldToLocal(_c.copy(cam)), B = f.base.instanceMatrix.array, C = f.base.instanceColor?.array, n = f.base.count, dist = f.dist ||= new Float32Array(n), out = f.out ||= new Uint8Array(n); _f.setFromProjectionMatrix(_m.multiplyMatrices(_view, f.base.matrixWorld)); let b = 0;
    const inside = []; for (let i = 0; i < n; i++) { const o = i * 16; dist[i] = Math.hypot(B[o + 12] - c.x, B[o + 13] - c.y, B[o + 14] - c.z); if (D && dist[i] < D + SLACK) inside.push(dist[i]); }
    // dichter Wald: der Umkreis schrumpft, bis die Höchstzahl reicht – so sind es immer die nächsten Bäume
    const R = inside.length > cap ? inside.sort((x, y) => x - y)[cap] - SLACK : D, r0 = R * BAND; f.fade.value.set(D ? r0 : -2, D ? R : -1);
    const put = (m, k, i) => { for (let q = 0; q < 16; q++) m.instanceMatrix.array[k * 16 + q] = B[i * 16 + q]; if (C) for (let q = 0; q < 3; q++) m.instanceColor.array[k * 3 + q] = C[i * 3 + q]; };
    const A = [], M = [], N = [], T = [], tiny = Math.max(SHADOW, D && R + SLACK, TINY * Math.tan(25 * Math.PI / 180) * camera.projectionMatrix.elements[5]);   // TINY gilt bei 50° Blickwinkel
    for (let i = 0; i < n; i++) {   // SLACK: so weit darf die Kamera bis zur nächsten Rechnung wandern
      const o = i * 16; _s.center.set(B[o + 12], B[o + 13], B[o + 14]); _s.radius = f.size * Math.max(Math.hypot(B[o], B[o + 1], B[o + 2]), Math.hypot(B[o + 4], B[o + 5], B[o + 6])) + SLACK;
      out[i] = _f.intersectsSphere(_s) ? 0 : dist[i] < reach ? 1 : 2;   // 0 im Bild, 1 nur sein Schatten, 2 gar nicht
      const near = D > 0 && dist[i] < R + SLACK && b < cap; if (near) { N.push(i); b++; }
      if (!near || dist[i] > r0 - SLACK) (dist[i] < SHADOW ? M : dist[i] < tiny ? A : T).push(i);
    }
    for (const [m, L] of [[f.tiny, T], [f.far, A], [f.mid, M], [f.near, N]]) {
      let k = 0; const d = m.userData; for (let w = 0; w < 3; w++) { for (const i of L) if (out[i] === w) put(m, k++, i); if (w === 0) d.seen = k; if (w === 1) d.cast = k; }
      d.all = k; m.count = d.seen; m.visible = d.cast > 0;
      for (const [q, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (q && d.cast) { q.clearUpdateRanges(); q.addUpdateRange(0, d.cast * w); q.needsUpdate = true; }
    }
    f.both = T.length + A.length + M.length + b - n;
  }
}
export const forestInfo = () => ({ forests: forests.length, all: forests.reduce((s, f) => s + (f.far ? f.base.count : 0), 0), near: forests.reduce((s, f) => s + (f.near?.userData.all || 0), 0), far: forests.reduce((s, f) => s + (f.far ? f.tiny.userData.all + f.far.userData.all + f.mid.userData.all - f.both : 0), 0), seen: forests.reduce((s, f) => s + (f.far ? f.tiny.count + f.far.count + f.mid.count + f.near.count : 0), 0), tiny: forests.reduce((s, f) => s + (f.far ? f.tiny.userData.all : 0), 0), radius: forests.map((f) => +f.fade.value.y.toFixed(1)) });
