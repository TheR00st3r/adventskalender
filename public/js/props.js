// Kleine Dekoration mit echtem Material statt glatter Zylinder und Kugeln: Holzstapel (Rinde, Jahresringe) und buschige Sträucher.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowMound } from './geom.js';
import { bumped } from './detail.js';

const tex = (s, fn) => { const c = document.createElement('canvas'); c.width = c.height = s; fn(c.getContext('2d'), s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const rand = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;   // eigener Zufall: die Weltgenerierung bleibt unberührt

let logMats = null;
function woodMats() {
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
let logGeo = null;
const logGeometry = () => logGeo || (logGeo = new THREE.CylinderGeometry(0.105, 0.115, 0.6, 14, 1).rotateZ(Math.PI / 2));

/** Gestapelter Brennholzstapel (Scheite quer zur x-Achse) mit aufliegender Schneehaube. Ursprung am Boden, Mitte des Stapels. */
export function logPile(snowMat, rows = [3, 2, 3]) {
  const g = new THREE.Group(), r = rand(5), mats = woodMats();
  rows.forEach((n, ri) => { for (let c = 0; c < n; c++) {
    const m = new THREE.Mesh(logGeometry(), mats); m.position.set((r() - 0.5) * 0.05, 0.115 + ri * 0.19, (c - (n - 1) / 2) * 0.23); m.rotation.set((r() - 0.5) * 0.06, (r() - 0.5) * 0.08, 0); m.scale.x = 0.9 + r() * 0.2; g.add(m);
  } });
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
let bushG = null, bushS = null;
export function bushGeometry() {
  if (bushG) return bushG;
  const parts = LUMPS.map(([x, y, z, rad], i) => { const g = noisy(new THREE.IcosahedronGeometry(rad, 2), 0.1, i + 3); g.translate(x, y, z); g.deleteAttribute('uv'); return g; });
  const m = mergeGeometries(parts, false); bushG = mergeVertices(m, 1e-3); bushG.computeVertexNormals(); return bushG;   // verschweißt: weiche Schattierung statt Facetten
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
    const s = new THREE.Mesh(smooth(noisy(new THREE.IcosahedronGeometry(1, 3), 0.07, 20 + i)), rm);
    s.scale.set(k * (1.25 + r() * 0.35), k * (0.5 + r() * 0.15), k * (0.95 + r() * 0.2)); s.rotation.set((r() - 0.5) * 0.25, -a + (r() - 0.5) * 0.5, (r() - 0.5) * 0.25);
    s.position.set(Math.cos(a) * 0.88, k * 0.3, Math.sin(a) * 0.88); g.add(s);
  }
  for (let i = 0; i < 6; i++) { const a = ((i + 0.3) / 6) * 6.283, k = 0.11 + r() * 0.04; const s = new THREE.Mesh(smooth(noisy(new THREE.IcosahedronGeometry(1, 2), 0.08, 70 + i)), rm); s.scale.set(k * 1.2, k * 0.55, k); s.rotation.set(0, -a + (r() - 0.5) * 0.6, 0); s.position.set(Math.cos(a) * 0.8, 0.2, Math.sin(a) * 0.8); g.add(s); }
  const burnt = mats.map((m) => { const c = m.clone(); c.color.set(0x6b625c); return c; });
  for (let i = 0; i < 6; i++) {   // verkohlte Scheite im Tipi
    const a = (i / 6) * 6.283 + 0.4, pv = new THREE.Group(); pv.position.set(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5); pv.rotation.y = -(a + Math.PI);
    const l = new THREE.Mesh(logGeometry(), burnt); l.scale.set(1.5 + r() * 0.3, 0.8, 0.8); const t = 0.95 + r() * 0.2; l.rotation.z = t; l.position.set(Math.cos(t) * 0.45, Math.sin(t) * 0.45, 0); pv.add(l); g.add(pv);
  }
  for (let k = 0; k < 3; k++) {   // Sitzstämme: dicker Stamm mit Rinde, Stirnseiten mit Jahresringen, leicht eingegraben, Schneehaube
    const a = 0.5 + k * 2.09, bench = new THREE.Group(); bench.position.set(Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7); bench.rotation.y = -a + Math.PI / 2 + (r() - 0.5) * 0.15;
    const seat = new THREE.Mesh(logGeometry(), mats); seat.scale.set(2.5, 1.85, 1.85); seat.position.y = 0.2; seat.rotation.x = (r() - 0.5) * 0.05; bench.add(seat);
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(smooth(noisy(new THREE.IcosahedronGeometry(1, 1), 0.2, 90 + k * 2 + sx)), rm); w.scale.set(0.13, 0.1, 0.16); w.position.set(sx * 0.55, 0.05, 0.1); bench.add(w); }   // Keilsteine unter dem Stamm
    const sn = snowMound(snowMat, 1.3, 0.3, 0.09); sn.position.y = 0.36; bench.add(sn); g.add(bench);
  }
  return g;
}
