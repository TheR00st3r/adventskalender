// Kleine Dekoration mit echtem Material statt glatter Zylinder und Kugeln: Holzstapel (Rinde, Jahresringe) und buschige Sträucher.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowMound, perMaterial } from './geom.js';
import { bumped } from './detail.js';

const tex = (s, fn) => { const c = document.createElement('canvas'); c.width = c.height = s; fn(c.getContext('2d'), s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const rand = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;   // eigener Zufall: die Weltgenerierung bleibt unberührt

let logMats = null;
export function woodMats() {
  if (logMats) return logMats;
  const r = rand(77);
  const barkT = tex(128, (g, s) => {   // Rinde: längs verlaufende Furchen und helle Grate
    g.fillStyle = '#5e3d22'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) { const x = r() * s, w = 1 + r() * 3, y = r() * s, l = 14 + r() * 50; g.globalAlpha = 0.5; g.fillStyle = r() < 0.55 ? '#3a2412' : '#86592f'; g.fillRect(x, y, w, l); g.fillRect(x, y - s, w, l); g.fillRect(x, y + s, w, l); }
    g.globalAlpha = 1;
  });
  barkT.repeat.set(3, 1);
  const endT = tex(128, (g, s) => {   // Stirnseite: Jahresringe, Kern, ein paar Risse
    g.fillStyle = '#d8b07a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#b98c55' : '#c89f68'; g.lineWidth = 2 + r() * 2; g.beginPath(); g.ellipse(s / 2 + (r() - 0.5) * 4, s / 2 + (r() - 0.5) * 4, 6 + i * 6.4, 6 + i * 6.2, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#8f6236'; g.beginPath(); g.arc(s / 2, s / 2, 4, 0, 7); g.fill();
    g.strokeStyle = '#7a5230'; g.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const a = r() * 6.28; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * 40, s / 2 + Math.sin(a) * 40); g.stroke(); }
  });
  logMats = [bumped(new THREE.MeshLambertMaterial({ map: barkT }), barkT, 1.4), new THREE.MeshLambertMaterial({ map: endT }), new THREE.MeshLambertMaterial({ map: endT })];
  return logMats;
}
// Trockenes Wintergras und Schilf: flache, gebogene Halme mit Raureif. Alle Normalen zeigen nach oben, damit sie im Mondlicht so hell sind wie der Schnee
// darunter (dünne Kegel wurden seitlich beleuchtet fast schwarz und wirkten wie Stöckchen). Vorder- und Rückseite sind eigene Dreiecke.
function sprig(build) {
  const pos = [], col = [];
  const tri = (a, b, c) => { for (const [p, k] of [a, b, c, a, c, b]) { pos.push(...p); col.push(k.r, k.g, k.b); } };
  const C = (h) => new THREE.Color(h);
  // Halm von (x0, y0) zur Spitze (dx, h) seitwärts gebogen in Richtung a; base/tip = Farben
  const blade = (a, x0, z0, y0, dx, h, w, base, tip) => {
    const c = Math.cos(a), s = Math.sin(a), at = (t, side) => [x0 + c * dx * t * t - s * side * w * (1 - t), y0 + h * (t - 0.15 * t * t) / 0.85, z0 + s * dx * t * t + c * side * w * (1 - t)];
    const B = C(base), T = C(tip), M = B.clone().lerp(T, 0.45), l0 = [at(0, -1), B], r0 = [at(0, 1), B], l1 = [at(0.55, -1), M], r1 = [at(0.55, 1), M], top = [at(1, 0), T];
    tri(l0, r0, r1); tri(l0, r1, l1); tri(l1, r1, top);
  };
  build({ blade, tri, C });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}
export const sprigMaterial = () => new THREE.MeshLambertMaterial({ vertexColors: true });
/** Grasbüschel, 0,34 hoch, Mitte im Ursprung (Fuß bei y = -0,17) mit kleinem Schneehäufchen. */
export function grassTuft() {
  return sprig(({ blade, tri, C }) => {
    for (let i = 0; i < 6; i++) { const a = i * 2.4; blade(a, Math.cos(a) * 0.018, Math.sin(a) * 0.018, -0.17, 0.05 + (i % 3) * 0.035, 0.2 + ((i * 5) % 6) * 0.03, 0.007, 0xa8976a, i % 2 ? 0xf0ecdc : 0xd9cda6); }
    const snow = C(0xf6f9ff), top = [[0, -0.115, 0], snow];
    for (let i = 0; i < 6; i++) { const p = (k) => [[Math.cos(k * 1.047) * 0.085, -0.165, Math.sin(k * 1.047) * 0.085], snow]; tri(p(i + 1), p(i), top); }
  });
}
/** Schilfhalm mit Rohrkolben, 1 hoch, Mitte im Ursprung (über die Höhe skalieren). */
export function reedGeometry() {
  return sprig(({ blade, tri, C }) => {
    for (const a of [0, 1.57]) blade(a, 0, 0, -0.5, 0.015, 0.99, 0.011, 0x9a8657, 0xd8c99c);
    blade(2.6, 0.01, 0, -0.5, 0.2, 0.62, 0.018, 0x94845a, 0xe4ddc4); blade(5.4, -0.01, 0.01, -0.5, 0.14, 0.45, 0.016, 0x94845a, 0xd9cda6);
    const brown = C(0x8a5530), snow = C(0xf2f5fc), ring = (y, r, k) => [[Math.cos(k * 1.047) * r, y, Math.sin(k * 1.047) * r], y > 0.39 ? snow : brown];
    for (let k = 0; k < 6; k++) for (const [y0, r0, y1, r1] of [[0.24, 0.006, 0.26, 0.024], [0.26, 0.024, 0.39, 0.024], [0.39, 0.024, 0.425, 0.004]]) { tri(ring(y0, r0, k), ring(y1, r1, k + 1), ring(y0, r0, k + 1)); tri(ring(y0, r0, k), ring(y1, r1, k), ring(y1, r1, k + 1)); }
  });
}

let logGeo = null;
export const logGeometry = () => logGeo || (logGeo = new THREE.CylinderGeometry(0.105, 0.115, 0.6, 14, 1).rotateZ(Math.PI / 2));

/** Gestapelter Brennholzstapel (Scheite quer zur x-Achse) mit aufliegender Schneehaube. Ursprung am Boden, Mitte des Stapels. */
export function logPile(snowMat, rows = [3, 2, 3]) {
  const g = new THREE.Group(), r = rand(5), mats = woodMats(), parts = [[], [], []];
  rows.forEach((n, ri) => { for (let c = 0; c < n; c++) {
    const m = new THREE.Object3D(); m.position.set((r() - 0.5) * 0.05, 0.115 + ri * 0.19, (c - (n - 1) / 2) * 0.23); m.rotation.set((r() - 0.5) * 0.06, (r() - 0.5) * 0.08, 0); m.scale.x = 0.9 + r() * 0.2; m.updateMatrix();
    const log = logGeometry().clone().applyMatrix4(m.matrix);
    log.groups.forEach((gr) => { const part = log.clone(); part.setIndex([...log.index.array.slice(gr.start, gr.start + gr.count)]); part.clearGroups(); parts[gr.materialIndex].push(part); });
  } });
  parts.forEach((list, i) => g.add(new THREE.Mesh(mergeGeometries(list), mats[i])));   // ein Mesh je Material statt je Scheit drei Zeichenaufrufe
  const top = 0.115 + (rows.length - 1) * 0.19 + 0.11, w = Math.max(...rows) * 0.23 + 0.04;
  const sn = snowMound(snowMat, 0.64, w, 0.13); sn.position.y = top - 0.02; g.add(sn);   // Schnee liegt als weiche Haube auf der obersten Scheitreihe
  return g;
}

// ---- Strauch: mehrere weich verformte Ballen statt einer Kugel (Einheitsgröße wie eine Kugel mit Radius 0,5) ----
const LUMPS = [[0, 0, 0, 0.5], [0.3, -0.06, 0.12, 0.34], [-0.3, -0.08, 0.04, 0.36], [0.06, 0.0, -0.3, 0.34], [-0.06, -0.02, 0.3, 0.32], [0.14, 0.26, 0.04, 0.3], [-0.16, 0.22, -0.1, 0.27]];
function noisy(geo, amp, seed) {
  const p = geo.attributes.position, r = rand(seed);
  const ph = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amp * (Math.sin(x * 9 + ph[0]) * Math.sin(y * 8 + ph[1]) + Math.sin(z * 9 + ph[2]) * 0.6); p.setXYZ(i, x * k, y * k, z * k); }
  return geo;
}
const bushG = new Map(); let bushS = null, bushB = null;
export function bushGeometry(small = false) {   // small: kleine Büsche am Wegrand, ein Drittel der Dreiecke
  if (bushG.has(small)) return bushG.get(small);
  const parts = LUMPS.map(([x, y, z, rad], i) => { const g = noisy(new THREE.IcosahedronGeometry(rad, small ? 1 : 2), 0.1, i + 3); g.translate(x, y, z); g.deleteAttribute('uv'); return g; });
  const m = mergeGeometries(parts, false), core = mergeVertices(m, 1e-3); core.computeVertexNormals();   // verschweißt: weiche Schattierung statt Facetten
  // Spitze Blätter rundherum: sie brechen den runden Umriss auf; Normalen wie die Kugel darunter, damit sie nicht schwarz wirken
  const r = rand(57), pos = [], nrm = [], col = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [x, y, z, rad] of LUMPS) for (let i = 0; i < (small ? 60 : 130); i++) {
    n.set(r() * 2 - 1, r() * 1.6 - 0.5, r() * 2 - 1); if (n.lengthSq() > 1 || n.lengthSq() < 0.05) continue; n.normalize();
    c.set(x, y, z).addScaledVector(n, rad * (0.96 + r() * 0.12));
    a.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); b.crossVectors(n, a); a.addScaledVector(n, 0.45).normalize();   // Blatt steht schräg ab
    const l = (0.09 + r() * 0.07) * (small ? 1.45 : 1), w = l * 0.38, p = [c.clone().addScaledVector(a, -l * 0.5), c.clone().addScaledVector(b, w), c.clone().addScaledVector(a, l), c.clone().addScaledVector(b, -w)];
    const s = 0.65 + r() * r() * 1.5;   // Blätter verschieden hell: so liest sich auch die Fläche als Laub
    for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { pos.push(p[k].x, p[k].y, p[k].z); nrm.push(n.x, n.y + 0.25, n.z); const t = s * (k === 2 ? 1.35 : 1); col.push(t, t, t * 0.9); }
  }
  const leaves = new THREE.BufferGeometry(); leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const inner = core.toNonIndexed(); inner.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(inner.attributes.position.count * 3).fill(0.6), 3));   // Kern dunkler: Tiefe zwischen den Blättern
  const out = mergeGeometries([inner, leaves], false); out.userData.shade = true; bushG.set(small, out); return out;   // shade: beim Zusammenfassen (mergeStatic) bleibt die Helligkeit der Blätter erhalten
}
/** Rote Beeren in Dreiergruppen auf den Ballen des Strauchs. */
export function bushBerryGeometry() {
  if (bushB) return bushB;
  const r = rand(91), parts = [], n = new THREE.Vector3();
  for (const [x, y, z, rad] of LUMPS) for (let i = 0; i < 2; i++) {
    const a = r() * 6.283; n.set(Math.cos(a), 0.1 + r() * 0.6, Math.sin(a)).normalize();
    for (let k = 0; k < 3; k++) parts.push(new THREE.IcosahedronGeometry(0.045 + r() * 0.012, 1).translate(x + n.x * rad * 1.1 + (r() - 0.5) * 0.12, y + n.y * rad * 1.1 + (r() - 0.5) * 0.12, z + n.z * rad * 1.1 + (r() - 0.5) * 0.12));
  }
  return bushB = mergeGeometries(parts, false);
}
export function bushSnowGeometry() {
  if (bushS) return bushS;
  const parts = LUMPS.map(([x, y, z, rad], i) => { const g = noisy(new THREE.SphereGeometry(rad * 0.93, 14, 7, 0, Math.PI * 2, 0, 1.0), 0.1, i + 3); g.translate(x, y + rad * 0.22, z); g.deleteAttribute('uv'); return g; });
  bushS = mergeGeometries(parts, false); return bushS;
}

// ---- Lagerfeuer: Steinkranz aus unregelmäßigen Felsbrocken, verkohlte Scheite im Tipi, Baumstammbänke mit Schneehaube ----
let rockM = null;
function rockMat() {
  if (rockM) return rockM;
  const r = rand(31), t = tex(128, (g, s) => {
    g.fillStyle = '#8a92a8'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) { g.globalAlpha = 0.28; g.fillStyle = r() < 0.5 ? '#5d647a' : '#aab2c6'; g.beginPath(); g.arc(r() * s, r() * s, 1 + r() * 5, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  });
  return rockM = bumped(new THREE.MeshLambertMaterial({ map: t }), t, 2.2);
}
const smooth = (geo) => { const g = mergeVertices(geo.deleteAttribute('uv') || geo, 1e-4); g.computeVertexNormals(); return g; };
export function campfire(snowMat) {
  const g = new THREE.Group(), r = rand(11), mats = woodMats(), rm = rockMat();
  // Aufgetauter Boden: dunkle, feuchte Erde und Asche, weich auslaufend in den Schnee (Feuer schmilzt ein Stück rundherum)
  const rms = [rm, ...[0x8d8a92, 0xa9a39c].map((c) => { const m = rm.clone(); m.color.set(c); return m; })];
  const melt = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 5.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, map: tex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(26,22,20,1)'); gr.addColorStop(0.5, 'rgba(34,28,25,1)'); gr.addColorStop(0.68, 'rgba(50,44,41,0.88)'); gr.addColorStop(0.86, 'rgba(84,80,86,0.4)'); gr.addColorStop(1, 'rgba(120,120,130,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) { const a = r() * 6.283, d = 14 + r() * 36; g.globalAlpha = 0.25; g.fillStyle = r() < 0.5 ? '#14110f' : '#4a403a'; g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1 + r() * 3, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }) }));
  melt.position.y = 0.04; melt.renderOrder = 2; g.add(melt);
  // Aschebett mit Glut: grauer Aschehügel, dazwischen glühende und schwarz verkohlte Brocken, darüber ein warmer Lichtfleck am Boden
  const ashM = new THREE.Mesh(smooth(noisy(new THREE.SphereGeometry(1, 14, 8), 0.1, 5)), new THREE.MeshLambertMaterial({ color: 0x585250 }));
  ashM.scale.set(0.6, 0.09, 0.6); ashM.position.y = 0.04; g.add(ashM);
  const coalHot = new THREE.MeshBasicMaterial({ color: 0xff6a22 }), coalMid = new THREE.MeshBasicMaterial({ color: 0xc23a12 }), coalDark = new THREE.MeshLambertMaterial({ color: 0x1d1715 });
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.5, k = 0.05 + r() * 0.05, m = i % 4 === 0 ? coalDark : i % 4 === 1 ? coalMid : coalHot;
    const c = new THREE.Mesh(smooth(noisy(new THREE.IcosahedronGeometry(1, 1), 0.25, 120 + i)), m); c.scale.set(k * 1.3, k * 0.8, k); c.rotation.set(r() * 3, r() * 6, r() * 3); c.position.set(Math.cos(a) * d, 0.1 + r() * 0.03, Math.sin(a) * d); g.add(c);
  }
  const emberGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, map: tex(64, (gc, sz) => {
    const gr = gc.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2); gr.addColorStop(0, 'rgba(255,120,40,0.85)'); gr.addColorStop(0.5, 'rgba(255,80,20,0.3)'); gr.addColorStop(0.92, 'rgba(255,60,10,0)'); gc.fillStyle = gr; gc.fillRect(0, 0, sz, sz);
  }) }));
  emberGlow.position.y = 0.08; emberGlow.renderOrder = 3; g.add(emberGlow);
  const N = 16;
  for (let i = 0; i < N; i++) {   // Steinkranz: viele mittelgroße, flache, abgerundete Steine – kein Schnee, das Feuer taut ihn weg
    const a = (i / N) * 6.283 + (r() - 0.5) * 0.12, k = 0.14 + r() * 0.07;
    const s = new THREE.Mesh(smooth(noisy(new THREE.IcosahedronGeometry(1, 3), 0.11, 20 + i)), rms[(i * 2) % 3]);
    s.scale.set(k * (1.25 + r() * 0.35), k * (0.5 + r() * 0.15), k * (0.95 + r() * 0.2)); s.rotation.set((r() - 0.5) * 0.25, -a + (r() - 0.5) * 0.5, (r() - 0.5) * 0.25);
    s.position.set(Math.cos(a) * 0.88, k * 0.3, Math.sin(a) * 0.88); g.add(s);
  }
  for (let i = 0; i < 6; i++) { const a = ((i + 0.3) / 6) * 6.283, k = 0.11 + r() * 0.04; const s = new THREE.Mesh(smooth(noisy(new THREE.IcosahedronGeometry(1, 2), 0.12, 70 + i)), rms[(i + 1) % 3]); s.scale.set(k * 1.2, k * 0.55, k); s.rotation.set(0, -a + (r() - 0.5) * 0.6, 0); s.position.set(Math.cos(a) * 0.8, 0.2, Math.sin(a) * 0.8); g.add(s); }
  const burnt = mats.map((m) => { const c = m.clone(); c.color.set(0x55504c); return c; });
  { let sd = 5; const k = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), cracks = tex(128, (g, s) => {   // Glutrisse: unten am Feuer dicht, zickzack quer durch die Kohle
      g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.lineCap = 'round';
      for (let i = 0; i < 42; i++) { let x = k() * s, y = k() * s; g.strokeStyle = k() < 0.3 ? '#ffb040' : '#d8420c'; g.lineWidth = 1 + k() * 2.5; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (k() - 0.5) * 14; y += 3 + k() * 7; g.lineTo(x, y); } g.stroke(); }
    });
    cracks.repeat.set(2, 1); burnt[0].emissiveMap = cracks; burnt[0].emissive.set(0xffffff); }
  for (let i = 0; i < 6; i++) {   // verkohlte Scheite im Tipi
    const a = (i / 6) * 6.283 + 0.4, pv = new THREE.Group(); pv.position.set(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5); pv.rotation.y = -(a + Math.PI);
    const l = new THREE.Mesh(logGeometry(), burnt); l.scale.set(1.5 + r() * 0.3, 0.8, 0.8); const t = 0.95 + r() * 0.2; l.rotation.z = t; l.position.set(Math.cos(t) * 0.45, Math.sin(t) * 0.45, 0); pv.add(perMaterial(l)); g.add(pv);
  }
  for (let k = 0; k < 3; k++) {   // Sitzstämme: dicker Stamm mit Rinde, Stirnseiten mit Jahresringen, leicht eingegraben, Schneehaube
    const a = 0.5 + k * 2.09, bench = new THREE.Group(); bench.position.set(Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7); bench.rotation.y = -a + Math.PI / 2 + (r() - 0.5) * 0.15;
    const seat = new THREE.Mesh(logGeometry(), mats); seat.scale.set(2.5, 1.85, 1.85); seat.position.y = 0.2; seat.rotation.x = (r() - 0.5) * 0.05; bench.add(perMaterial(seat));
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(smooth(noisy(new THREE.IcosahedronGeometry(1, 1), 0.2, 90 + k * 2 + sx)), rm); w.scale.set(0.13, 0.1, 0.16); w.position.set(sx * 0.55, 0.05, 0.1); bench.add(w); }   // Keilsteine unter dem Stamm
    const sn = snowMound(snowMat, 1.3, 0.3, 0.09); sn.position.y = 0.36; bench.add(sn); g.add(bench);
  }
  return g;
}

// ---- Adventskranz aus Edeltanne: flache Zweige mit feinen, kurzen Nadeln beidseitig am Stiel, dazwischen Goldkugeln, bereifte Zapfen und rote Schleife (Mittelkreis 0,62 m, Oberkante ~1,25 m) ----
export function adventWreath() {
  const g = new THREE.Group(), r = rand(909), geos = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), C = new THREE.Color();
  const R = 0.62, Y = 1.07, tint = ['#2c6e46', '#347a4e', '#25623e', '#3f8a58', '#4c9764'];
  const put = (geo, x, y, z, dx, dy, dz, sx, sy, sz, col) => {   // Geometrie (Achse +Y) in Richtung d, mit Farbe
    q.setFromUnitVectors(UP, D.set(dx, dy, dz).normalize()); M.compose(P.set(x, y, z), q, S.set(sx, sy, sz));
    const c = geo.clone().applyMatrix4(M), n = c.attributes.position.count, a = new Float32Array(n * 3); C.set(col);
    for (let k = 0; k < n; k++) { a[k * 3] = C.r; a[k * 3 + 1] = C.g; a[k * 3 + 2] = C.b; } c.setAttribute('color', new THREE.BufferAttribute(a, 3)); c.deleteAttribute('uv'); geos.push(c);
  };
  const needle = new THREE.ConeGeometry(0.0085, 0.1, 3, 1, true).translate(0, 0.05, 0), stem = new THREE.CylinderGeometry(0.004, 0.007, 0.34, 4, 1, true).translate(0, 0.17, 0);
  put(new THREE.TorusGeometry(R, 0.115, 8, 30).rotateX(Math.PI / 2), 0, Y, 0, 0, 1, 0, 1, 1, 1, '#1d4a33');
  const N = 250;
  for (let i = 0; i < N; i++) {   // Zweig: Stiel läuft schräg um den Ring, links und rechts sitzen kurze Nadeln in zwei Reihen (kammartig, flach)
    const a = (i / N) * 6.283 + r() * 0.04, tx = -Math.sin(a), tz = Math.cos(a), ox = Math.cos(a), oz = Math.sin(a), ph = (i * 2.399 + r() * 0.5) % 6.283, nx = Math.cos(ph), ny = Math.sin(ph);   // Goldener Winkel: Zweige verteilen sich rund um den Ringquerschnitt (oben, außen, innen, unten)
    const rr = R + nx * 0.085, cx = rr * ox, cz = rr * oz, cy = Y + ny * 0.085;
    const nv = new THREE.Vector3(ox * nx, ny, oz * nx), sd = new THREE.Vector3(tx * 0.85, 0, tz * 0.85).addScaledVector(nv, 0.4).normalize();
    const side = new THREE.Vector3().crossVectors(sd, nv).normalize(), up2 = new THREE.Vector3().crossVectors(side, sd).normalize();
    put(stem, cx, cy, cz, sd.x, sd.y, sd.z, 1, 1, 1, '#6a4a2c');
    const len = 0.2 + r() * 0.15, col = tint[(r() * tint.length) | 0];
    for (let k = 0; k < 15; k++) {
      const t = 0.015 + (k / 14) * len, taper = 0.55 + 0.45 * Math.sin((k / 14) * 2.6 + 0.3), bx = cx + sd.x * t, by = cy + sd.y * t, bz = cz + sd.z * t;
      for (const sg of [-1, 1]) {
        const j = (r() - 0.5) * 0.25;
        put(needle, bx, by, bz, sd.x * 0.55 + side.x * sg * 0.85 + up2.x * (0.35 + j), sd.y * 0.55 + side.y * sg * 0.85 + up2.y * (0.35 + j), sd.z * 0.55 + side.z * sg * 0.85 + up2.z * (0.35 + j), 1, taper * (0.8 + r() * 0.4), 1, col);
      }
    }
  }
  g.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ vertexColors: true })));
  const gold = new THREE.MeshLambertMaterial({ color: 0xd8aa44, emissive: 0x3a2806 }), gold2 = new THREE.MeshLambertMaterial({ color: 0xf0cc70, emissive: 0x4a3408 }), red = new THREE.MeshLambertMaterial({ color: 0xc8283a, emissive: 0x3a0508 });
  const ball = new THREE.SphereGeometry(1, 12, 9);
  for (let i = 0; i < 4; i++) {   // je Kerze eine Gruppe aus Goldkugeln, dazwischen ein Zapfen
    const a = (i / 4) * 6.283 + 0.4;
    for (let k = 0; k < 4; k++) {
      const b = a + (k - 1.5) * 0.28 + 0.7, rr = k % 2 ? 0.045 : 0.065, m = new THREE.Mesh(ball, k === 2 ? red : k % 2 ? gold2 : gold); m.scale.setScalar(rr);
      m.position.set(Math.cos(b) * (R + (k % 2 ? 0.07 : -0.06)), Y + 0.125 + rr * 0.4, Math.sin(b) * (R + (k % 2 ? 0.07 : -0.06))); g.add(m);
    }
    const pa = a + 0.78 + 0.5, cone = new THREE.Group(), body = new THREE.Mesh(ball, new THREE.MeshLambertMaterial({ color: 0x5b3a22 })); body.scale.set(0.05, 0.075, 0.05); cone.add(body);
    const sc = new THREE.SphereGeometry(1, 6, 4), scaleMat = new THREE.MeshLambertMaterial({ color: 0x7a4d2c }), frost = new THREE.MeshLambertMaterial({ color: 0xe9dcd0 });
    for (let row = 0; row < 5; row++) for (let k = 0; k < 7; k++) {   // Schuppen: kleine, nach außen geneigte Plättchen mit hellem Rand
      const ang = (k / 7) * 6.283 + row * 0.45, yy = -0.055 + row * 0.027, rad = 0.047 * (1 - Math.abs(row - 1.7) * 0.18);
      const m = new THREE.Mesh(sc, row > 2 ? frost : scaleMat); m.scale.set(0.017, 0.012, 0.007); m.position.set(Math.cos(ang) * rad, yy, Math.sin(ang) * rad); m.rotation.set(0, -ang + Math.PI / 2, -0.5); cone.add(m);
    }
    cone.position.set(Math.cos(pa) * R, Y + 0.145, Math.sin(pa) * R); cone.rotation.set(0.5 + r() * 0.5, r() * 6, 1.1 + r() * 0.4); g.add(cone);
  }
  const brass = new THREE.MeshLambertMaterial({ color: 0xc9a040, emissive: 0x2a1c04 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; const h = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.035, 14), brass); h.position.set(Math.cos(a) * R, 1.2, Math.sin(a) * R); g.add(h); }   // Messing-Kerzenteller
  const ribbon = new THREE.MeshLambertMaterial({ color: 0xc92a35, side: THREE.DoubleSide });
  const bowG = new THREE.Group(); bowG.position.set(0, Y + 0.02, R + 0.11);
  for (const sg of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 14, Math.PI * 1.6).scale(1, 1.3, 0.6), ribbon); loop.position.x = sg * 0.09; loop.rotation.set(0, 0, sg > 0 ? 0.3 : Math.PI - 0.3); bowG.add(loop); const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.24), ribbon); tail.position.set(sg * 0.05, -0.15, 0.02); tail.rotation.z = sg * 0.25; bowG.add(tail); }
  bowG.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), ribbon)); g.add(bowG);
  return g;
}

// ---- Türkranz (Ebene x/y, schaut nach +z, Ringradius 0,25 m): gebundene Tannenzweige, Beeren, Goldkugeln, Zapfen, Lichtlein und rote Samtschleife unten ----
export function doorWreath() {
  const g = new THREE.Group(), r = rand(417), R = 0.25, L = { gruen: [], rot: [], gold: [], licht: [] }, UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), q = new THREE.Quaternion(), M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const put = (wo, geo, x, y, z, d, sx, sy, sz, col) => {   // Achse +Y der Form in Richtung d
    q.setFromUnitVectors(UP, D.set(...d).normalize()); M.compose(P.set(x, y, z), q, S.set(sx, sy, sz)); const c = geo.clone().applyMatrix4(M), n = c.attributes.position.count, a = new Float32Array(n * 3); C.set(col);
    for (let k = 0; k < n; k++) a.set([C.r, C.g, C.b], k * 3); c.setAttribute('color', new THREE.BufferAttribute(a, 3)); c.deleteAttribute('uv'); L[wo].push(c);
  };
  const nadel = new THREE.ConeGeometry(0.0062, 0.062, 3, 1, true).translate(0, 0.031, 0), kugel = new THREE.SphereGeometry(1, 10, 8), tint = ['#2c6e46', '#347a4e', '#25623e', '#3f8a58', '#4c9764'];
  put('gruen', new THREE.TorusGeometry(R, 0.042, 7, 28), 0, 0, 0, [0, 1, 0], 1, 1, 1, '#1d4a33');
  for (let i = 0; i < 120; i++) {   // Zweige laufen im Uhrzeigersinn schräg nach außen, rundum und vorn; hinten liegt die Tür
    const a = i / 120 * 6.283 + r() * 0.05, ph = -0.5 + ((i * 0.618) % 1) * 4.14, nx = Math.cos(ph), nz = Math.sin(ph), ox = Math.cos(a), oy = Math.sin(a), n = [ox * nx, oy * nx, nz], sd = new THREE.Vector3(oy + n[0] * 0.5, -ox + n[1] * 0.5, n[2] * 0.35).normalize(), side = new THREE.Vector3().crossVectors(sd, D.set(...n)).normalize();
    const x = ox * (R + nx * 0.032), y = oy * (R + nx * 0.032), z = nz * 0.032, len = 0.1 + r() * 0.06, col = tint[(r() * tint.length) | 0];
    for (let k = 0; k < 10; k++) { const t = k / 9 * len, h = 1 - k / 9 * 0.35; for (const s of [-1, 0, 1]) put('gruen', nadel, x + sd.x * t, y + sd.y * t, z + sd.z * t, [sd.x * 0.75 + side.x * s * 0.8 + n[0] * (0.25 + r() * 0.3), sd.y * 0.75 + side.y * s * 0.8 + n[1] * (0.25 + r() * 0.3), sd.z * 0.75 + side.z * s * 0.8 + n[2] * (0.25 + r() * 0.3)], 1, h * (0.8 + r() * 0.4), 1, col); }
  }
  const auf = (a, dr, z) => [Math.cos(a) * (R + dr), Math.sin(a) * (R + dr), z];
  for (let i = 0; i < 7; i++) {   // rundum verteilt, unten bleibt Platz für die Schleife
    const a = -1.05 + (i + 0.5) / 7 * 5.24;   // Winkel ab unten rechts gegen den Uhrzeigersinn
    if (i % 2) { const [x, y, z] = auf(a, 0, 0.075), d = [Math.cos(a + 0.9), Math.sin(a + 0.9), 0.55];   // Zapfen mit Schuppenreihen
      for (let k = 0; k < 5; k++) { const t = k * 0.017 - 0.034, w = [0.021, 0.03, 0.029, 0.022, 0.012][k], v = D.set(...d).normalize().clone(); put('gold', new THREE.ConeGeometry(1, 1, 8, 1), x + v.x * t, y + v.y * t, z + v.z * t, [-d[0], -d[1], -d[2]], w, 0.026, w, k % 2 ? '#8a5c38' : '#6e4629'); } }
    else { const [x, y, z] = auf(a, -0.012, 0.082); put('gold', kugel, x, y, z, [0, 1, 0], 0.036, 0.036, 0.036, '#e0b04c'); }
    for (let k = 0; k < 3; k++) { const [x, y, z] = auf(a + 0.27 + k * 0.075, k === 1 ? 0.028 : -0.016, 0.076 + (k === 1 ? 0.006 : 0)); put('rot', kugel, x, y, z, [0, 1, 0], 0.0165, 0.0165, 0.0165, '#e0303c'); }
  }
  for (let i = 0; i < 14; i++) { const a = -1.15 + (i + 0.5) / 14 * 5.44, [x, y, z] = auf(a, i % 2 ? 0.055 : -0.05, 0.062); put('licht', kugel, x, y, z, [0, 1, 0], 0.0085, 0.0085, 0.0085, '#ffffff'); }
  // Schleife: Band als gewölbte Fläche entlang einer Linie, Breite quer dazu in der Tiefe und leicht gekippt
  const band = (pts, w, kipp, col) => {
    const kurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = 18, pos = [], idx = [];
    for (let i = 0; i <= n; i++) { const p = kurve.getPoint(i / n), t = kurve.getTangent(i / n), b = new THREE.Vector3(-t.y, t.x, 0).multiplyScalar(kipp).add(new THREE.Vector3(0, 0, 1 - Math.abs(kipp))).normalize(), ww = typeof w === 'function' ? w(i / n) : w; for (const s of [-0.5, 0, 0.5]) pos.push(p.x + b.x * s * ww, p.y + b.y * s * ww, p.z + b.z * s * ww + (s ? 0 : 0.006)); if (i) for (const j of [0, 1]) { const o = (i - 1) * 3 + j; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } }
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setIndex(idx); f.computeVertexNormals(); f.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); put('rot', f, 0, -R - 0.005, 0.105, [0, 1, 0], 1, 1, 1, col);
  };
  for (const s of [-1, 1]) {
    band([[0, 0, 0], [s * 0.07, 0.055, 0.012], [s * 0.14, 0.05, 0.004], [s * 0.15, 0.0, 0], [s * 0.1, -0.03, 0.014], [0, 0, 0.012]], 0.062, 0.62, '#c8222f');
    band([[s * 0.006, 0, 0.004], [s * 0.035, -0.07, 0.014], [s * 0.05, -0.14, 0.002], [s * 0.085, -0.215, 0.012]], (t) => 0.03 + 0.034 * t, 0.9, '#b81d2a');
  }
  put('rot', kugel, 0, -R - 0.003, 0.122, [0, 1, 0], 0.025, 0.028, 0.02, '#d62a38');
  const mat = { gruen: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x0a2416 }), rot: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a060a, side: THREE.DoubleSide }), gold: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a1a08 }), licht: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd28a).multiplyScalar(1.5) }) };
  for (const k in L) g.add(new THREE.Mesh(mergeGeometries(L[k].map((x) => (x.index ? x.toNonIndexed() : x))), mat[k]));
  return g;
}
