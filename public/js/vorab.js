// Vorarbeit in Häppchen, damit das Bild nicht stehen bleibt:
// - Formen und Texturen der Umgebung kommen auf die Grafikkarte, bevor man zum ersten Mal hinsieht (sonst stockt es beim Umdrehen und Weitergehen).
// - Die Shader einer neuen Grafikstufe werden übersetzt, bevor umgeschaltet wird (sonst steht das Bild rund zwei Sekunden).
import * as THREE from 'three';

const NEAR = 70, MAPS = ['map', 'bumpMap', 'normalMap', 'emissiveMap', 'alphaMap', 'lightMap'];
const lit = (m) => m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial || m.lights === true;   // nur deren Shader hängen von den Lichtern ab
const mats = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);

export function createPrep(renderer, scene, camera, target) {
  const tiny = new THREE.Scene(), dummy = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial()), dot = new THREE.WebGLRenderTarget(1, 1), done = new WeakSet(), at = new THREE.Vector3(), ball = new THREE.Sphere();
  dummy.frustumCulled = false; tiny.add(dummy);
  const into = (rt, fn) => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); try { fn(); } finally { renderer.setRenderTarget(old); } };
  const bytes = (g) => { let n = g.index?.array.byteLength ?? 0; for (const k in g.attributes) n += g.attributes[k].array?.byteLength ?? 0; return n; };
  let list = [], looked = -1e9, job = null, then = null;

  /** drawables: was einzeln gezeichnet wird (lauf.js). Merkt vor, was in der Nähe steht und noch nie dran war, Großes zuerst. */
  function look(drawables) {
    const now = performance.now(); if (list.length || now - looked < 2000) return; looked = now; at.setFromMatrixPosition(camera.matrixWorld);
    for (const o of drawables) { const g = o.geometry; if (!g?.attributes.position || o.isSprite || done.has(o)) continue;
      if (!g.boundingSphere) g.computeBoundingSphere(); ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (ball.center.distanceTo(at) - ball.radius > NEAR) continue;
      done.add(o); list.push([bytes(g), o]); }
    list.sort((a, b) => a[0] - b[0]);
  }
  function upload(o) {
    for (const m of mats(o)) for (const k of MAPS) if (m[k]?.image) renderer.initTexture(m[k]);
    dummy.geometry = o.geometry; renderer.render(tiny, camera);   // ein Bildpunkt genügt: three.js lädt dabei alles hoch
  }

  function* shaders(state) {
    const lamps = [], todo = [], later = [], seen = new Set();
    state(true); try { scene.traverseVisible((o) => { if (o.isLight) lamps.push(o); }); } finally { state(false); }
    const collect = (to) => (o) => { if (o.inBundle || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return; for (const m of mats(o)) { if (!lit(m)) continue; const k = m.uuid + !!o.isInstancedMesh + !!o.instanceColor + !!o.isBatchedMesh; if (!seen.has(k)) { seen.add(k); to.push(o); } } };
    scene.children.filter((o) => o.isBatchedMesh).forEach(collect(todo)); scene.traverseVisible(collect(todo)); scene.traverse(collect(later));   // Bündel sind außerhalb des Zeichnens unsichtbar
    // Stellvertreter der Szene mit eigenem Lichtstand: sonst müsste three.js nach jedem Häppchen alle Materialien im Bild neu prüfen
    const thin = Object.create(scene); thin.traverseVisible = (f) => lamps.forEach(f);
    const one = (o) => into(target, () => renderer.compile({ traverse: (f) => f(o), traverseVisible() {} }, camera, thin));
    for (const o of todo) { state(true); try { one(o); } finally { state(false); } yield; }
    for (const p of [...renderer.info.programs]) { while (!p.isReady()) yield 'warten'; p.getUniforms(); yield; }
    yield 'umschalten';
    for (const o of later) { one(o); yield; }   // gerade Unsichtbares hat Zeit
  }

  return {
    look,
    /** Häufchen abarbeiten, höchstens ms Millisekunden */
    step(ms) {
      const end = performance.now() + ms;
      if (list.length) into(dot, () => { do upload(list.pop()[1]); while (list.length && performance.now() < end); });
      while (job && performance.now() < end + 5) { const r = job.next(); if (r.done) job = null; else if (r.value === 'warten') break; else if (r.value) { const f = then, j = job; then = null; f(); job ||= j; } }
    },
    /** state(true) stellt die Lichter der neuen Stufe ein, state(false) die der jetzigen; go() schaltet um, sobald alles übersetzt ist */
    shaders(state, go) { job = shaders(state); then = go; },
    busy: () => !!then, cancel() { job = then = null; },
    finish() { const f = then; job = then = null; f?.(); },   // Tests: sofort umschalten
  };
}
