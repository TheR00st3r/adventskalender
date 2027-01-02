// Kontaktschatten: weiche dunkle Flecken unter allem, was im Dorf fest auf dem Boden steht (Bäume, Stände, Laternen, Bänke, Schneemänner ...).
// Ein einziges Mesh (ein Zeichenaufruf), billiger Ersatz für echte Schatten: erdet die Dinge auch auf schwachen Geräten.
// Gesammelt wird aus der Szene selbst: erst Kandidaten merken, kurz später prüfen, ob sie stillstehen (Figuren und Tiere laufen weg), dann bauen.
import * as THREE from 'three';

const _t = new THREE.Box3(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const bad = (m) => !m || m.blending === THREE.AdditiveBlending || (m.transparent && m.depthWrite === false);   // Leuchtflächen und Bodenauflagen zählen nicht zur Grundfläche

export function createContacts({ scene, ground, tex, skip: covered = () => false, winter }) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  if (winter) {
    mat.onBeforeCompile = shader => {
      shader.uniforms.uVillageWinter = winter.amount;
      shader.vertexShader = 'varying vec2 vContactXZ;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvContactXZ = position.xz;');
      shader.fragmentShader = 'uniform float uVillageWinter; varying vec2 vContactXZ;\n' +
        shader.fragmentShader.replace('#include <alphatest_fragment>',
          'diffuseColor.a *= mix(1., smoothstep(32., 36., length(vContactXZ)), uVillageWinter);\n#include <alphatest_fragment>');
    };
    mat.customProgramCacheKey = () => 'village-contact-fade';
  }
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.renderOrder = 4; mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  let cand = [];
  const skip = (o) => !o.visible || o.isLight || o.isSprite || o.isPoints || o.isLine || o.isCamera || o.isSkinnedMesh || o === mesh || o.userData.dyn || o.userData.fig || o.userData.hasContact;
  function boxOf(o) {
    const b = new THREE.Box3(); o.updateWorldMatrix(true, true);
    o.traverse((c) => { if (!c.isMesh || c.isInstancedMesh || !c.visible || bad(Array.isArray(c.material) ? c.material[0] : c.material)) return; if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); b.union(_t.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld)); });
    return b;
  }
  function visit(o, out) {
    if (skip(o)) return;
    if (o.isInstancedMesh) { inst(o, out); return; }
    const b = boxOf(o); if (b.isEmpty()) return;
    const sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
    if (Math.max(sx, sz) > 7) { for (const c of o.children) visit(c, out); return; }   // zu groß für einen Fleck (Markt, ganze Gruppe): in die Teile hineingehen
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, g = ground(cx, cz);
    if (sy < 0.35 || b.min.y > g + 1.2 || b.min.y < g - 1.5 || covered(cx, cz)) return;   // flach, schwebend oder vergraben
    o.getWorldPosition(_p);
    out.push({ x: cx, z: cz, rx: Math.min(3.5, Math.max(0.2, sx / 2 * 1.1 + 0.12)), rz: Math.min(3.5, Math.max(0.2, sz / 2 * 1.1 + 0.12)), a: Math.min(0.55, 0.28 + Math.min(sy, 6) * 0.05), o, px: _p.x, py: _p.y, pz: _p.z });
  }
  function inst(o, out) {   // Bäume, Büsche, Findlinge (instanziert): je Instanz ein Fleck
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox;
    const n = o.userData.all ?? o.count;   // Wald: auch die Bäume, die gerade nicht im Bild sind (waldlod.js)
    if (n > 700 || bb.min.y < -0.2 || bb.min.y > 0.4 || bad(Array.isArray(o.material) ? o.material[0] : o.material)) return;
    const base = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z)), h = bb.max.y - bb.min.y; o.updateWorldMatrix(true, false);
    for (let i = 0; i < n; i++) {
      o.getMatrixAt(i, _m); _m.premultiply(o.matrixWorld).decompose(_p, _q, _s);
      const k = Math.max(_s.x, _s.z); if (k < 0.05 || h * _s.y < 0.35) continue;
      const r = Math.min(3.5, Math.max(0.2, base * k * 0.95 + 0.1)); out.push({ x: _p.x, z: _p.z, rx: r, rz: r, a: 0.45, o: null });
    }
  }
  return {
    mesh,
    // Beides häppchenweise (yield), der Aufrufer verteilt es auf viele Bilder: am Stück stand das Bild auf dem Handy über eine Sekunde
    *collect() { cand = []; for (const c of scene.children.slice()) { visit(c, cand); yield; } },
    *build() {   // nach dem Wartebild: Dinge, die sich bewegt haben (Figuren, Tiere), fallen heraus
      const pos = [], uv = [], col = [], idx = [], groundBlots = []; let n = 0, blots = 0;
      for (const c of cand) {
        yield; if (c.o) { c.o.getWorldPosition(_p); if (Math.hypot(_p.x - c.px, _p.y - c.py, _p.z - c.pz) > 0.02 || !c.o.visible) continue; }
        if (winter) groundBlots.push(c);
        const ex = c.rx * 1.3, ez = c.rz * 1.3;
        const h = (sx, sz) => ground(c.x + sx * ex, c.z + sz * ez), mid = h(0, 0), H = [h(-1, -1), h(1, -1), h(-1, 1), h(1, 1)];
        const N = Math.max(Math.abs(H[0] + H[3] - 2 * mid), Math.abs(H[1] + H[2] - 2 * mid)) > 0.06 ? 6 : 1;   // auf gewölbtem Boden in Felder teilen, sonst verschwindet der Fleck halb im Schnee und zeigt eine harte Kante
        for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, y = N === 1 ? H[j * 2 + i] : h(u * 2 - 1, v * 2 - 1); pos.push(c.x + (u * 2 - 1) * ex, y + 0.07, c.z + (v * 2 - 1) * ez); uv.push(u, 1 - v); col.push(0.03, 0.05, 0.15, c.a); }
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = n + j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        n += (N + 1) ** 2; blots++;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
      mesh.geometry.dispose(); mesh.geometry = g; mesh.visible = n > 0; cand = [];
      winter?.groundContacts(groundBlots);
      return blots;
    },
  };
}
