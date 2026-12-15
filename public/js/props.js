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
