// Feste Dinge bündeln: Statt jedes Mesh einzeln zu zeichnen, kommt je Materialart EIN BatchedMesh in die Szene (ein Zeichenaufruf für hunderte Teile).
// Die Meshes selbst bleiben, wo sie sind, anklicken und treffen geht wie bisher; nur das Zeichnen überspringt sie (sicht.js). Lage und Sichtbarkeit meldet der Durchgang (lauf.js), wenn sie sich ändern; Farbe und Form werden je Bild abgelesen, aber nur bei dem, was im Bild ist.
// Was sich nicht bündeln lässt (eigene Shader, verformte Geometrie, Durchscheinendes, das nach Entfernung sortiert sein muss), wird weiter einzeln gezeichnet; ändert sich ein Mesh später so, fällt es heraus.
// Weit weg zeigt jedes Teil eine Fernform mit einem Bruchteil der Dreiecke (fernform.js); bis sie gerechnet ist, bleibt die volle.
import * as THREE from 'three';
import { hidden } from './sicht.js';
import { walkOf, wake, stir, nearOf, frame, freshAt } from './lauf.js';

const WHITE = new THREE.Color(1, 1, 1);
const MIN = 4, MAX_VERTS = 30000;   // erst ab 4 gleichartigen lohnt sich ein Bündel; Riesiges ist einzeln genauso billig
const ROOM = 1.35;   // Platz im Bündel für später Dazukommendes und für die Fernformen
const PLAIN = THREE.Material.prototype.onBeforeCompile, NOHOOK = THREE.Object3D.prototype.onBeforeRender;
const HOOKS = /^(grain|figure|foliage|bau-mix|bau-snow|rockskin|sparkle-drifts-terrain|fabric-.*|selfLit.*|soft-cone)$/;   // Shader, die ohne modelMatrix auskommen oder batchingMatrix kennen (detail.js, crib.js, world.js); Geländestücke liegen ohnehin im Ursprung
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
/** Durchscheinendes nur, wenn die Reihenfolge untereinander egal ist: Lichtflächen (additiv) und kleine Auflagen mit fester Zeichenebene (Flecken, Schneehaufen; große wie Wege überlappen einander, nur Schneehaufen (5), Hausschatten (-2) und was mit userData.flat dafür freigegeben ist, sind unter sich gleichfarbig) */
const layered = (o, m) => !m.depthWrite && (m.blending === THREE.AdditiveBlending || (m.blending === THREE.NormalBlending && o.renderOrder !== 0 && (radius(o) < 4 || o.renderOrder === 5 || o.renderOrder === -2 || o.userData.flat)));
const radius = (o) => { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); };

/** In welches Bündel passt ein Mesh? null = einzeln zeichnen */
function kindOf(o) {
  const m = o.material, g = o.geometry; if (o.userData.solo) return null;   // soll einzeln bleiben (raumkamera.js)
  if (o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(m) || !(m.isMeshBasicMaterial || m.isMeshLambertMaterial) || !o.frustumCulled || o.onBeforeRender !== NOHOOK || o.layers.mask !== 1) return null;
  const hook = hookOf(m); if (hook === null || (m.transparent ? !layered(o, m) || hook === 'grain' : m.blending !== THREE.NormalBlending || !m.depthWrite || o.renderOrder)) return null;
  if (!m.visible || !m.depthTest || !m.colorWrite || m.alphaTest || m.wireframe || MAPS.some((k) => m[k])) return null;
  if (!g.attributes.position || g.attributes.position.count > MAX_VERTS || Object.keys(g.morphAttributes).length || !whole(g) || o.matrixWorld.determinant() <= 0) return null;
  for (let p = o.parent; p; p = p.parent) if (p.renderOrder) return null;
  const sig = []; for (const n of needs(m, hook)) { const a = g.attributes[n]; if (!a || a.isInterleavedBufferAttribute) return null; sig.push(n + a.itemSize + a.array.constructor.name + a.normalized); }
  const cast = radius(o) <= 40 && !m.transparent && m.isMeshLambertMaterial && !o.userData.noCast;   // wie shadowSweep in world.js
  return { cast, hook, key: [m.type, hook, hook === 'grain' ? JSON.stringify(m.userData.grain) : '', m.side, m.fog, m.flatShading, m.toneMapped, m.map?.uuid, m.bumpMap && m.bumpMap.uuid + m.userData.bump, m.transparent, m.blending, m.premultipliedAlpha, o.renderOrder, m.polygonOffset && [m.polygonOffsetFactor, m.polygonOffsetUnits], cast, sig].join('|') };
}

// Texturbogen: Schilder und Fenster mit je eigener kleiner Leinwand kommen auf eine gemeinsame, dann lassen auch sie sich bündeln. Wird eine neu bemalt, fällt ihr Mesh heraus (touch).
const SHEET = 2048, TALL = 4096, PAD = 8, SMALL = 512 * 256;
/** Schlüssel ohne die eigene Textur; null = passt auf keinen Bogen */
function sheetKey(o, key) {
  const m = o.material, t = m.map, c = t?.image, uv = o.geometry.attributes.uv; if (!c?.getContext || c.width > 1024 || c.width * c.height > SMALL || m.bumpMap || !t.flipY || t.rotation || t.repeat.x !== 1 || t.repeat.y !== 1 || t.offset.x || t.offset.y) return null;
  for (let i = 0; i < uv.count; i++) { const x = uv.getX(i), y = uv.getY(i); if (x < -1e-3 || x > 1.001 || y < -1e-3 || y > 1.001) return null; }
  return key.replace(t.uuid, 'Bogen' + [t.colorSpace, t.minFilter, t.magFilter, t.premultiplyAlpha]);
}
/** Bogen mit den Bildern dieser Meshes; form(o) = Geometrie mit den Texturkoordinaten auf dem Bogen, null = kein Platz mehr */
function sheetOf(list) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), place = new Map(), forms = new Map(); let x = 0, y = 0, row = 0;
  for (const t of [...new Set(list.map((o) => o.material.map))].sort((a, b) => b.image.height - a.image.height)) {
    const w = t.image.width + 2 * PAD, h = t.image.height + 2 * PAD; if (x + w > SHEET) { x = 0; y += row; row = 0; } if (y + h > TALL) break;
    place.set(t, { x: x + PAD, y: y + PAD }); x += w; row = Math.max(row, h);
  }
  c.width = SHEET; c.height = y + row;
  for (const [t, p] of place) { const i = t.image; g.drawImage(i, p.x - PAD, p.y - PAD, i.width + 2 * PAD, i.height + 2 * PAD); g.clearRect(p.x, p.y, i.width, i.height); g.drawImage(i, p.x, p.y); }   // Rand mit den Farben des Bildes, sonst scheint in der Ferne der Nachbar durch
  const src = list[0].material.map, tex = new THREE.CanvasTexture(c); for (const k of ['colorSpace', 'minFilter', 'magFilter', 'premultiplyAlpha']) tex[k] = src[k]; tex.anisotropy = Math.max(...[...place.keys()].map((t) => t.anisotropy));
  const H = c.height; tex.onUpdate = () => { tex.onUpdate = null; c.width = c.height = 1; };   // liegt auf der Grafikkarte: die 2048er Leinwand freigeben
  return { tex, form(o) {
    const s = o.geometry, t = o.material.map, p = place.get(t), k = s.id + '/' + t.id; if (!p) return null; if (forms.has(k)) return forms.get(k);
    const f = new THREE.BufferGeometry(), uv = s.attributes.uv, a = new Float32Array(uv.count * 2); for (let i = 0; i < uv.count; i++) { a[i * 2] = (p.x + uv.getX(i) * t.image.width) / SHEET; a[i * 2 + 1] = 1 - (p.y + (1 - uv.getY(i)) * t.image.height) / H; }
    for (const n in s.attributes) f.setAttribute(n, s.attributes[n]); f.setAttribute('uv', new THREE.BufferAttribute(a, 2)); f.setIndex(s.index); forms.set(k, f); return f;
  } };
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
  const bundles = new Map(), keys = new WeakMap(), walk = walkOf(scene, camera), view = new THREE.Frustum(), _m = new THREE.Matrix4(), eye = new THREE.Vector3(), ball = new THREE.Sphere(), P = new Float64Array(24), todo = [], wish = []; let swept = -1e9, sweptAt = -1, showing = false, near = 0;

  function sweep() {   // neu Dazugekommenes einsortieren
    const fresh = new Map();
    scene.traverse((o) => {
      if (!o.isMesh || o.inBundle) return;
      let k = keys.get(o); if (k === undefined) keys.set(o, (k = kindOf(o)));
      if (k) { let l = fresh.get(k.key); if (!l) fresh.set(k.key, (l = [])); l.push(o); }
    });
    const own = new Map();
    for (const [k, list] of fresh) if (bundles.has(k) || list.length >= MIN) add(k, list);
    else for (const o of list) { const s = sheetKey(o, k); if (s) { let l = own.get(s); if (!l) own.set(s, (l = [])); l.push(o); } }
    for (const [k, list] of own) if (list.length >= MIN) { const sheet = sheetOf(list); add(k + '#' + bundles.size, list.filter(sheet.form), sheet); }   // Nachzügler bekommen einen eigenen Bogen, der alte müsste sonst ganz neu hochgeladen werden
  }

  function add(key, list, sheet = null) {
    const form = sheet?.form ?? ((o) => o.geometry);
    let b = bundles.get(key); const src = list[0].material, { hook, cast } = keys.get(list[0]), names = needs(src, hook);
    const geos = new Set(list.map(form)); let v = b?.verts ?? 0, i = b?.index ?? 0;
    for (const g of geos) if (!b?.ids.has(g)) { v += g.attributes.position.count; i += g.index?.count ?? g.attributes.position.count; }
    const n = (b?.recs.length ?? 0) + list.length;
    if (!b) {
      const cap = Math.ceil(n * 1.25), glow = { value: src.isMeshLambertMaterial ? glowTexOf(cap) : null };
      const mesh = new THREE.BatchedMesh(cap, Math.ceil(v * ROOM), Math.ceil(i * ROOM), bundleMaterial(src, glow)); if (sheet) mesh.material.map = sheet.tex;
      mesh.sortObjects = mesh.perObjectFrustumCulled = false; mesh.visible = showing; mesh.raycast = () => {}; Object.assign(mesh.userData, { dyn: true, shDone: true });
      mesh.receiveShadow = !!src.isMeshLambertMaterial; mesh.castShadow = cast; mesh.renderOrder = list[0].renderOrder;
      bundles.set(key, (b = { mesh, glow, recs: [], by: [], S: new Float32Array(cap * 4).fill(-1), main: new Uint8Array(cap), now: new Uint8Array(cap), busy: new Int32Array(cap), ids: new Map(), low: new Map(), verts: 0, index: 0, capV: Math.ceil(v * ROOM), capI: Math.ceil(i * ROOM) })); scene.add(mesh); if (showing) walk.late(mesh); guard(b);
    } else {
      if (v > b.capV || i > b.capI) b.mesh.setGeometrySize((b.capV = Math.max(b.capV, Math.ceil(v * 1.5))), (b.capI = Math.max(b.capI, Math.ceil(i * 1.5))));
      if (n > b.mesh.maxInstanceCount) {
        const cap = Math.ceil(n * 1.5), more = (A, k) => { const a = new A.constructor(cap * k).fill(k > 1 ? -1 : 0); a.set(A); return a; }; b.mesh.setInstanceCount(cap); b.S = more(b.S, 4); b.main = more(b.main, 1); b.now = more(b.now, 1); b.busy = more(b.busy, 1);
        if (b.glow.value) { const t = glowTexOf(cap); t.image.data.set(b.glow.value.image.data); b.glow.value.dispose(); b.glow.value = t; }   // Reihenfolge = laufende Nummer, unabhängig von der Kantenlänge
      }
    }
    b.verts = v; b.index = i;
    for (const o of list) {
      const g = form(o); let id = b.ids.get(g);
      if (id === undefined) {
        const t = new THREE.BufferGeometry(); for (const a of names) t.setAttribute(a, g.attributes[a]);
        t.setIndex(g.index ?? [...Array(g.attributes.position.count).keys()]); b.ids.set(g, (id = b.mesh.addGeometry(t)));
        if (t.index.count >= MIN_TRI * 3 && !sheet && hook !== 'sparkle-drifts-terrain' && typeof Worker !== 'undefined') wish.push({ b, g, t, id, n: t.index.count, k: o.matrixWorld.getMaxScaleOnAxis(), per: 1 / radius(o) });
      }
      const at = b.mesh.addInstance(id); b.mesh.setVisibleAt(at, false); b.mesh.setColorAt(at, WHITE);   // Farbe schon hier: sie bestimmt, welcher Shader vorab übersetzt wird
      const e = { scene, leave: () => drop(e), b, o, g: o.geometry, m: o.material, map: o.material.map, drawn: sheet ? o.material.map.version : -1, at, v: version(o.geometry), dirty: true, todo, put: false, fitAt: 0, pace: 9, c: new THREE.Vector4(-1), l: new THREE.Color(0), clear: o.material.transparent, low: b.low.get(g), far: false };
      b.recs.push(e); b.by[at] = e; b.now[at] = b.main[at] = 0; todo.push(e); o.inBundle = e; wake(o);   // ab jetzt kein Kopf mehr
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

  // Hüllkugeln als Zahlen (Mitte, Halbmesser; -1 = nicht zu sehen): der Sichttest geht je Bild über alle und soll dabei kein Objekt anfassen
  function fit(e) {
    const { o, b } = e, k = e.at * 4; e.dirty = false; if (e.at < 0) return; if (!o.rest?.shown) { b.S[k + 3] = -1; return; }
    ball.copy(e.g.boundingSphere).applyMatrix4(o.matrixWorld); const F = frame(), { x, y, z } = ball.center; e.pace = Math.hypot(x - b.S[k], y - b.S[k + 1], z - b.S[k + 2]) / (F - e.fitAt || 1); e.fitAt = F;
    b.S[k] = x; b.S[k + 1] = y; b.S[k + 2] = z; b.S[k + 3] = ball.radius; e.put = true; if (b.busy[e.at] < F) b.busy[e.at] = F;
  }
  const inside = (S, k, R) => { const x = S[k], y = S[k + 1], z = S[k + 2]; for (let i = 0; i < 24; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -R) return false; return true; };
  const aim = (f) => { for (let i = 0; i < 6; i++) { const { normal: n, constant: c } = f.planes[i]; P[i * 4] = n.x; P[i * 4 + 1] = n.y; P[i * 4 + 2] = n.z; P[i * 4 + 3] = c; } };
  const lit = (e, S, k) => { ball.center.fromArray(S, k); ball.radius = S[k + 3]; return e.m.opacity > 0.004 && e.o.layers.mask === 1 && !hidden(ball, e.m); };   // lässt die Kugel in ball stehen
  /** Gezeichnetes, das sich bewegt, bleibt in jedem Bild dran; weit weg nur, wenn es dabei mehr als ein Drittel Bildpunkt je Bild wandert (Bäume im Wind, Atmen und Nicken also nicht) */
  const keep = (e, d) => { if (d < near || e.pace * near > d * 0.02) stir(e.o, d - ball.radius); };
  const put = (e) => { e.put = false; e.b.mesh.setMatrixAt(e.at, e.o.matrixWorld); };
  const turn = (b, at, v) => { if (v !== b.now[at] && b.by[at]) b.mesh.setVisibleAt(at, !!(b.now[at] = v)); };   // main: 0 = nicht im Blickfeld, 1 = wird gezeichnet, 2 = im Blickfeld, aber zu klein oder im Nebel

  // Wer im Bild ist, steht nach update() fest (main). Fürs Schattenbild fragt three.js mit dem Blick des Lichts: dann gilt dessen Auswahl, bis das Bündel selbst gezeichnet wird.
  function guard(b) {
    b.mesh.intersectsFrustum = (f) => {
      if (!b.asked) { b.asked = true; return b.any; }
      b.lent = true; aim(f); let any = false;
      for (let at = 0, k = 0; at < b.by.length; at++, k += 4) { const e = b.by[at]; if (!e) continue; const R = b.S[k + 3], v = R >= 0 && inside(b.S, k, R) && lit(e, b.S, k) ? 1 : 0; if (v) { any = true; keep(e, ball.center.distanceTo(eye)); if (e.put) put(e); } turn(b, at, v); }
      return any;
    };
    b.mesh.onBeforeRender = function (...a) { if (b.lent) { b.lent = false; for (let at = 0; at < b.by.length; at++) turn(b, at, b.main[at] & 1); } THREE.BatchedMesh.prototype.onBeforeRender.apply(this, a); };
  }

  const drop = (e) => { const { b, at } = e; b.mesh.deleteInstance(at); b.recs.splice(b.recs.indexOf(e), 1); b.by[at] = null; b.S[at * 4 + 3] = -1; e.at = -1; e.o.inBundle = false; };   // austragen
  /** Liegt im Blickfeld: noch dasselbe Mesh wie beim Bündeln? Dann Lage, Form und Farbe nachziehen. Ergebnis: wird gezeichnet.
   *  Wer schon im Blickfeld war, stillsteht und seit einer Weile die Farbe hält (busy), kommt nur jedes vierte Bild dran. */
  function touch(e, k, F, reach) {
    const { o, m, b, at } = e, M = b.mesh;
    if (o.userData.solo || o.material !== m || o.geometry !== e.g || m.transparent !== e.clear || m.map !== e.map || (e.drawn >= 0 && m.map.version !== e.drawn) || (!((F + at) & 12) && (version(e.g) !== e.v || !whole(e.g)))) {   // hat sich verändert: ab jetzt einzeln
      drop(e); keys.set(o, null); wake(o); if (!o.rest.covered) walk.late(o); return false;
    }
    if (!lit(e, b.S, k)) return false;
    const d = ball.center.distanceTo(eye); keep(e, d); if (e.put) put(e);
    if (e.low) { const far = d - ball.radius > reach * ball.radius * e.low.per * (e.far ? 0.96 : 1.04); if (far !== e.far) M.setGeometryIdAt(at, (e.far = far) ? e.low.id : e.low.full); }   // größer aufgestellt: entsprechend später; etwas Spielraum gegen Hin-und-Her
    const c = m.color, al = e.clear ? m.opacity : 1;
    if (e.c.x !== c.r || e.c.y !== c.g || e.c.z !== c.b || e.c.w !== al) { b.busy[at] = F + 60; M.setColorAt(at, e.c.set(c.r, c.g, c.b, al)); }
    if (m.emissive) { const q = m.emissive, f = m.emissiveIntensity; if (e.l.r !== q.r * f || e.l.g !== q.g * f || e.l.b !== q.b * f) { b.busy[at] = F + 60; e.l.copy(q).multiplyScalar(f); e.l.toArray(b.glow.value.image.data, at * 4); b.glow.value.needsUpdate = true; } }
    return true;
  }

  function update() {
    const now = performance.now(); if (now - swept > 3000 && freshAt() > sweptAt) { swept = now; sweptAt = frame(); sweep(); }
    aim(view.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)));
    const F = frame(), reach = FAR * PER_VIEW * camera.projectionMatrix.elements[5]; eye.setFromMatrixPosition(camera.matrixWorld); near = nearOf(camera);
    if (wish.length && asked.size < 3) askFar(wish.pop());   // je Bild eine Form, die größten zuerst
    for (const e of todo) fit(e); todo.length = 0;
    for (const b of bundles.values()) {
      const { S, by, main, busy } = b; b.asked = b.lent = b.any = false;
      for (let at = 0, k = 0; at < by.length; at++, k += 4) {
        const R = S[k + 3]; let v = 0; if (R >= 0 && inside(S, k, R)) v = main[at] && busy[at] < F && (F + at) & 3 ? main[at] : touch(by[at], k, F, reach) ? 1 : 2;
        main[at] = v; if (v & 1) b.any = true; turn(b, at, v & 1);
      }
    }
  }

  // läuft nach dem Aktualisieren der Weltmatrizen und vor dem Einsammeln der Zeichenaufträge
  const before = scene.onBeforeRender; scene.onBeforeRender = function (...a) { before.apply(this, a); if (showing) { update(); walk.swap(); } }; scene.onAfterRender = walk.restore;
  return {
    sweep,
    show(on) { showing = on; if (!on) walk.restore(); for (const b of bundles.values()) b.mesh.visible = on; },
    info: () => [...bundles].map(([key, b]) => ({ key, meshes: b.recs.length, drawn: b.mesh._multiDrawCount, verts: b.verts, low: b.low.size, far: b.recs.filter((e) => e.far && b.main[e.at] === 1).length })),
  };
}
