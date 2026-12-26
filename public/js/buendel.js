// Feste Dinge bündeln: Statt jedes Mesh einzeln zu zeichnen, kommt je Materialart EIN BatchedMesh in die Szene (ein Zeichenaufruf für hunderte Teile).
// Die Meshes selbst bleiben, wo sie sind: Lage, Sichtbarkeit und Farbe werden je Bild abgelesen, anklicken und treffen geht wie bisher. Nur das Zeichnen überspringt sie (sicht.js).
// Was sich nicht bündeln lässt (eigene Shader, verformte Geometrie, Durchscheinendes, das nach Entfernung sortiert sein muss), wird weiter einzeln gezeichnet; ändert sich ein Mesh später so, fällt es heraus.
// Weit weg zeigt jedes Teil eine Fernform mit einem Bruchteil der Dreiecke (fernform.js); bis sie gerechnet ist, bleibt die volle.
import * as THREE from 'three';
import { hidden } from './sicht.js';
import { walkOf, frame, freshAt } from './lauf.js';

const WHITE = new THREE.Color(1, 1, 1);
const MIN = 4, MAX_VERTS = 30000;   // erst ab 4 gleichartigen lohnt sich ein Bündel; Riesiges ist einzeln genauso billig
const ROOM = 1.35;   // Platz im Bündel für später Dazukommendes und für die Fernformen
const PLAIN = THREE.Material.prototype.onBeforeCompile, NOHOOK = THREE.Object3D.prototype.onBeforeRender;
const HOOKS = /^(grain|figure|foliage|bau-mix|bau-snow|fabric-.*|selfLit.*|soft-cone)$/;   // Shader, die ohne modelMatrix auskommen oder batchingMatrix kennen (detail.js, crib.js, world.js)
const EXTRA = { figure: ['aP', 'aEm', 'aSty'], 'bau-mix': ['aSf'] };
const MAPS = ['alphaMap', 'lightMap', 'aoMap', 'envMap', 'specularMap', 'emissiveMap', 'displacementMap', 'normalMap'];
const version = (g) => g.attributes.position.version + (g.attributes.color?.version ?? 0) + (g.index?.version ?? 0);
const whole = (g) => g.drawRange.start === 0 && g.drawRange.count === Infinity;

// Fernform: ab FAR Metern (bei 50° Blickwinkel; beim Heranzoomen später) höchstens ERR Meter daneben, das ist dort ein halber Bildpunkt (bei 3 cm verloren die Laternen ihre Streben). Unter MIN_TRI Dreiecken lohnt es nicht.
const FAR = 45, ERR = 0.015, MIN_TRI = 200, PER_VIEW = Math.tan(25 * Math.PI / 180);
const asked = new Map(); let maker = null, askedNo = 0;
function simplify(msg, then) {
  if (!maker) { maker = new Worker(new URL('./fernform.js', import.meta.url), { type: 'module' }); maker.onmessage = ({ data }) => { const f = asked.get(data.id); asked.delete(data.id); f(data.r); }; }
  asked.set(msg.id = ++askedNo, then); maker.postMessage(msg);
}

/** Welche Attribute braucht das Material? */
const needs = (m, hook) => ['position', 'normal', ...(m.vertexColors ? ['color'] : []), ...(m.map || m.bumpMap ? ['uv'] : []), ...(EXTRA[hook] || [])];

/** Art des Materials: eigener Shader ('' = keiner); null = unbekannt, nicht bündeln */
const hookOf = (m) => { if (m.onBeforeCompile === PLAIN) return ''; const k = m.customProgramCacheKey(); return HOOKS.test(k) ? k : null; };
/** Durchscheinendes nur, wenn die Reihenfolge untereinander egal ist: Lichtflächen (additiv) und kleine Auflagen mit fester Zeichenebene (Flecken, Schneehaufen; große wie Wege überlappen einander, nur Schneehaufen (5) und Hausschatten (-2) sind unter sich gleichfarbig) */
const layered = (o, m) => !m.depthWrite && (m.blending === THREE.AdditiveBlending || (m.blending === THREE.NormalBlending && o.renderOrder !== 0 && (radius(o) < 4 || o.renderOrder === 5 || o.renderOrder === -2)));
const radius = (o) => { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); };

/** In welches Bündel passt ein Mesh? null = einzeln zeichnen */
function kindOf(o) {
  const m = o.material, g = o.geometry;
  if (o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(m) || !(m.isMeshBasicMaterial || m.isMeshLambertMaterial) || !o.frustumCulled || o.onBeforeRender !== NOHOOK || o.layers.mask !== 1) return null;
  const hook = hookOf(m); if (hook === null || (m.transparent ? !layered(o, m) || hook === 'grain' : m.blending !== THREE.NormalBlending || !m.depthWrite || o.renderOrder)) return null;
  if (!m.visible || !m.depthTest || !m.colorWrite || m.alphaTest || m.wireframe || MAPS.some((k) => m[k])) return null;
  if (!g.attributes.position || g.attributes.position.count > MAX_VERTS || Object.keys(g.morphAttributes).length || !whole(g) || o.matrixWorld.determinant() <= 0) return null;
  for (let p = o.parent; p; p = p.parent) if (p.renderOrder) return null;
  const sig = []; for (const n of needs(m, hook)) { const a = g.attributes[n]; if (!a || a.isInterleavedBufferAttribute) return null; sig.push(n + a.itemSize + a.array.constructor.name + a.normalized); }
  const cast = radius(o) <= 40 && !m.transparent && m.isMeshLambertMaterial && !o.userData.noCast;   // wie shadowSweep in world.js
  return { cast, hook, key: [m.type, hook, hook === 'grain' ? JSON.stringify(m.userData.grain) : '', m.side, m.fog, m.flatShading, m.toneMapped, m.map?.uuid, m.bumpMap && m.bumpMap.uuid + m.userData.bump, m.transparent, m.blending, m.premultipliedAlpha, o.renderOrder, m.polygonOffset && [m.polygonOffsetFactor, m.polygonOffsetUnits], cast, sig].join('|') };
}

/** Eigenleuchten je Mesh: eine kleine Textur, ein Bildpunkt je Mesh */
const glowTexOf = (n) => { const s = Math.ceil(Math.sqrt(n)), t = new THREE.DataTexture(new Float32Array(s * s * 4), s, s, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
function bundleMaterial(src, glow) {
  const mat = src.clone(), before = src.onBeforeCompile, key = before === PLAIN ? '' : src.customProgramCacheKey();
  mat.color.set(0xffffff); mat.opacity = 1; mat.onBeforeCompile = before; mat.customProgramCacheKey = () => key + '|buendel';   // clone() verliert fremde Shader-Zusätze
  if (!mat.isMeshLambertMaterial) { if (before === PLAIN) delete mat.customProgramCacheKey; return mat; }
  mat.emissive.set(0); mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r); sh.uniforms.uSelf = glow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D uSelf; varying vec3 vSelf;').replace('#include <batching_vertex>', '#include <batching_vertex>\n{ int i = int(getIndirectIndex(gl_DrawID)), n = textureSize(uSelf, 0).x; vSelf = texelFetch(uSelf, ivec2(i % n, i / n), 0).rgb; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSelf;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vSelf;\n#include <emissivemap_fragment>');
  };
  return mat;
}

export function createBundles(scene, camera) {
  const bundles = new Map(), keys = new WeakMap(), walk = walkOf(scene, camera), view = new THREE.Frustum(), _m = new THREE.Matrix4(), eye = new THREE.Vector3(), wish = []; let swept = -1e9, sweptAt = -1, showing = false;

  function sweep() {   // neu Dazugekommenes einsortieren
    const fresh = new Map();
    scene.traverse((o) => {
      if (!o.isMesh || o.inBundle === scene) return;
      let k = keys.get(o); if (k === undefined) keys.set(o, (k = kindOf(o)));
      if (k) { let l = fresh.get(k.key); if (!l) fresh.set(k.key, (l = [])); l.push(o); }
    });
    for (const [k, list] of fresh) if (bundles.has(k) || list.length >= MIN) add(k, list);
  }

  function add(key, list) {
    let b = bundles.get(key); const src = list[0].material, { hook, cast } = keys.get(list[0]), names = needs(src, hook);
    const geos = new Set(list.map((o) => o.geometry)); let v = b?.verts ?? 0, i = b?.index ?? 0;
    for (const g of geos) if (!b?.ids.has(g)) { v += g.attributes.position.count; i += g.index?.count ?? g.attributes.position.count; }
    const n = (b?.recs.length ?? 0) + list.length;
    if (!b) {
      const cap = Math.ceil(n * 1.25), glow = { value: src.isMeshLambertMaterial ? glowTexOf(cap) : null };
      const mesh = new THREE.BatchedMesh(cap, Math.ceil(v * ROOM), Math.ceil(i * ROOM), bundleMaterial(src, glow));
      mesh.sortObjects = mesh.perObjectFrustumCulled = false; mesh.visible = showing; mesh.raycast = () => {}; Object.assign(mesh.userData, { dyn: true, shDone: true });
      mesh.receiveShadow = !!src.isMeshLambertMaterial; mesh.castShadow = cast; mesh.renderOrder = list[0].renderOrder;
      bundles.set(key, (b = { mesh, glow, recs: [], ids: new Map(), low: new Map(), verts: 0, index: 0, capV: Math.ceil(v * ROOM), capI: Math.ceil(i * ROOM) })); scene.add(mesh); if (showing) walk.late(mesh); guard(b);
    } else {
      if (v > b.capV || i > b.capI) b.mesh.setGeometrySize((b.capV = Math.max(b.capV, Math.ceil(v * 1.5))), (b.capI = Math.max(b.capI, Math.ceil(i * 1.5))));
      if (n > b.mesh.maxInstanceCount) {
        const cap = Math.ceil(n * 1.5); b.mesh.setInstanceCount(cap);
        if (b.glow.value) { const t = glowTexOf(cap); t.image.data.set(b.glow.value.image.data); b.glow.value.dispose(); b.glow.value = t; }   // Reihenfolge = laufende Nummer, unabhängig von der Kantenlänge
      }
    }
    b.verts = v; b.index = i;
    for (const o of list) {
      const g = o.geometry; let id = b.ids.get(g);
      if (id === undefined) {
        const t = new THREE.BufferGeometry(); for (const a of names) t.setAttribute(a, g.attributes[a]);
        t.setIndex(g.index ?? [...Array(g.attributes.position.count).keys()]); b.ids.set(g, (id = b.mesh.addGeometry(t)));
        if (t.index.count >= MIN_TRI * 3 && typeof Worker !== 'undefined') wish.push({ b, g, t, id, n: t.index.count, k: o.matrixWorld.getMaxScaleOnAxis(), per: 1 / radius(o) });
      }
      const at = b.mesh.addInstance(id); b.mesh.setVisibleAt(at, false); b.mesh.setColorAt(at, WHITE); o.inBundle = scene;   // Farbe schon hier: sie bestimmt, welcher Shader vorab übersetzt wird
      b.recs.push({ o, g, m: o.material, map: o.material.map, at, v: version(g), moved: -1, put: false, on: false, main: false, now: false, c: new THREE.Vector4(-1), l: new THREE.Color(0), clear: o.material.transparent, s: new THREE.Sphere(), low: b.low.get(g), far: false });
    }
    wish.sort((x, y) => x.n - y.n);
  }

  function askFar({ b, g, t, id, k, per }) {
    const attrs = {}; for (const n in t.attributes) { const { array, itemSize, normalized } = t.attributes[n]; attrs[n] = { array, itemSize, normalized }; }
    simplify({ index: t.index.array, attrs, err: ERR / k }, (r) => {
      if (!r) return; const v = b.verts + r.attrs.position.array.length / r.attrs.position.itemSize, i = b.index + r.index.length;
      if (v > b.capV || i > b.capI) return;   // Bündel voll: Wachsen hieße alles neu hochladen (Hänger). Die großen Formen waren zuerst dran, es trifft nur kleine
      b.verts = v; b.index = i; const f = new THREE.BufferGeometry(); for (const n in r.attrs) f.setAttribute(n, new THREE.BufferAttribute(r.attrs[n].array, r.attrs[n].itemSize, r.attrs[n].normalized)); f.setIndex(new THREE.BufferAttribute(r.index, 1));
      const low = { id: b.mesh.addGeometry(f), full: id, per }; b.low.set(g, low); for (const q of b.recs) if (q.g === g) q.low = low;
    });
  }

  // Wer im Bild ist, steht nach update() fest (main). Fürs Schattenbild fragt three.js mit dem Blick des Lichts: dann gilt dessen Auswahl, bis das Bündel selbst gezeichnet wird.
  function pick(b, want) { let n = 0; for (const r of b.recs) { const v = want(r); if (v) n++; if (v !== r.now) b.mesh.setVisibleAt(r.at, (r.now = v)); } return n > 0; }
  const isMain = (r) => r.main;
  function guard(b) {
    b.mesh.intersectsFrustum = (f) => { if (!b.asked) { b.asked = true; return b.any; } b.lent = true; return pick(b, (r) => r.on && f.intersectsSphere(r.s)); };
    b.mesh.onBeforeRender = function (...a) { if (b.lent) { b.lent = false; pick(b, isMain); } THREE.BatchedMesh.prototype.onBeforeRender.apply(this, a); };
  }

  function update() {
    const now = performance.now(); if (now - swept > 3000 && freshAt() > sweptAt) { swept = now; sweptAt = frame(); sweep(); }
    view.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const F = frame(), reach = FAR * PER_VIEW * camera.projectionMatrix.elements[5]; eye.setFromMatrixPosition(camera.matrixWorld);
    if (wish.length && asked.size < 3) askFar(wish.pop());   // je Bild eine Form, die größten zuerst
    for (const b of bundles.values()) {
      const M = b.mesh; let gone = false; b.asked = b.lent = b.any = false;
      for (const r of b.recs) {
        const { o, m } = r, w = o.rest; let on = w !== null && w.seen === F;
        if (o.inBundle !== scene) { M.deleteInstance(r.at); r.at = -1; gone = true; sweptAt = -1; continue; }   // war inzwischen in einer anderen Szene und gehört dort in ein Bündel
        if (on && o.material === m) {
          if (r.moved !== w.moved) { r.moved = w.moved; r.put = true; r.s.copy(r.g.boundingSphere).applyMatrix4(o.matrixWorld); }
          on = !hidden(r.s, m) && m.opacity > 0.004 && o.layers.mask === 1;
        }
        if (on) {
          if (o.material !== m || o.geometry !== r.g || m.transparent !== r.clear || m.map !== r.map || version(r.g) !== r.v || !whole(r.g)) { M.deleteInstance(r.at); o.inBundle = false; keys.set(o, null); r.at = -1; gone = true; if (!w.covered) walk.late(o); continue; }   // hat sich verändert: ab jetzt einzeln
          if (r.put) { r.put = false; M.setMatrixAt(r.at, o.matrixWorld); }
          if (r.low) { const far = r.s.center.distanceTo(eye) - r.s.radius > reach * r.s.radius * r.low.per * (r.far ? 0.96 : 1.04); if (far !== r.far) M.setGeometryIdAt(r.at, (r.far = far) ? r.low.id : r.low.full); }   // größer aufgestellt: entsprechend später; etwas Spielraum gegen Hin-und-Her
          const c = m.color, al = r.clear ? m.opacity : 1;
          if (r.c.x !== c.r || r.c.y !== c.g || r.c.z !== c.b || r.c.w !== al) M.setColorAt(r.at, r.c.set(c.r, c.g, c.b, al));
          if (m.emissive) { const q = m.emissive, f = m.emissiveIntensity; if (r.l.r !== q.r * f || r.l.g !== q.g * f || r.l.b !== q.b * f) { r.l.copy(q).multiplyScalar(f); r.l.toArray(b.glow.value.image.data, r.at * 4); b.glow.value.needsUpdate = true; } }
        }
        r.on = on; r.main = on && view.intersectsSphere(r.s); if (r.main) b.any = true;
        if (r.main !== r.now) M.setVisibleAt(r.at, (r.now = r.main));
      }
      if (gone) b.recs = b.recs.filter((r) => r.at >= 0);
    }
  }

  // läuft nach dem Aktualisieren der Weltmatrizen und vor dem Einsammeln der Zeichenaufträge
  const before = scene.onBeforeRender; scene.onBeforeRender = function (...a) { before.apply(this, a); if (showing) { update(); walk.swap(); } }; scene.onAfterRender = walk.restore;
  return {
    sweep,
    show(on) { showing = on; if (!on) walk.restore(); for (const b of bundles.values()) b.mesh.visible = on; },
    info: () => [...bundles].map(([key, b]) => ({ key, meshes: b.recs.length, drawn: b.mesh._multiDrawCount, verts: b.verts, low: b.low.size, far: b.recs.filter((r) => r.far && r.main).length })),
  };
}
