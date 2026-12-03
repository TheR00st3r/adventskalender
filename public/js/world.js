// Die 3D-Welt: stimmungsvolles Winterdorf mit 24 liebevoll gestalteten Häuschen, Weihnachtsbaum,
// Schnee, Nordlicht, Leuchteffekt (Bloom) und umherlaufenden Figuren.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic } from './geom.js';
import { hasModel, instance } from './models.js';
import { buildVillager, buildSnowman, buildRabbit, buildBird, buildOwl, buildReindeer } from './characters.js';
const _bc = new THREE.Color();
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;   // Wippen beim Gehen aus, wenn das System weniger Bewegung wünscht

const HORIZON = 0x2d3a73;

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rng = mulberry32(1224);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
// Lichtkegel: an der Spitze hell, zum Boden hin ausgeblendet (keine harte Kante, wo der Kegel den Boden schneidet)
function fadeCone(geo) { const p = geo.attributes.position, col = new Float32Array(p.count * 3); geo.computeBoundingBox(); const y0 = geo.boundingBox.min.y, y1 = geo.boundingBox.max.y; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - y0) / (y1 - y0), k = Math.pow(t, 1.6); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; } geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); return geo; }
const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const hot = (hex, k = 1.7) => new THREE.Color(hex).multiplyScalar(k);   // Farbe >1 => leuchtet im Bloom

function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }

// ---------- Gelände ----------
// Das Dorf liegt auf ebenem Grund (r < 46), dahinter steigen sanfte Hügel an.
export function heightAt(x, z) {
  const r = Math.hypot(x, z), m = THREE.MathUtils.smoothstep(r, 46, 74);
  if (m <= 0) return 0;
  const n = Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05 - 0.4) + 0.6 * Math.sin(x * 0.11 + z * 0.09) + 0.35 * Math.sin(z * 0.17 - x * 0.13 + 2);
  return Math.max(0, (2.5 + n * 2.2) * m * (0.5 + Math.min(1.5, (r - 46) / 60)));
}

// weiche Texturen für Wege, Schatten (keine harten Kanten)
let _strip, _edge, _shadow;
const stripTex = () => _strip ||= canvasTex(64, (g, s) => { const im = g.createImageData(s, s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = x / (s - 1), v = y / (s - 1); const a = Math.min(1, Math.sin(Math.PI * u) * 2.2) * Math.min(1, (1 - v) * 3.0); const i = (y * s + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.max(0, a) * 255; } g.putImageData(im, 0, 0); });
const edgeTex = () => _edge ||= canvasTex(64, (g, s) => { const im = g.createImageData(s, s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const a = Math.min(1, Math.sin(Math.PI * (x / (s - 1))) * 2.2); const i = (y * s + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255; } g.putImageData(im, 0, 0); });
const shadowTex = () => _shadow ||= canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#000a'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const PATH_COLOR = 0xa9b7d6;
function softStrip(width, length) {   // Trampelpfad: Anfang deckend, Ende läuft aus
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, length), new THREE.MeshLambertMaterial({ map: stripTex(), color: PATH_COLOR, transparent: true, opacity: 0.85, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; return m;
}
function softRing(r, w, seg = 160) {   // kreisförmiger Dorfweg mit weichen Rändern
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    pos.push(c * (r - w / 2), 0, s * (r - w / 2), c * (r + w / 2), 0, s * (r + w / 2)); uv.push(0, i / seg, 1, i / seg);
    if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: edgeTex(), color: PATH_COLOR, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  m.position.y = 0.03; return m;
}
// ---- Dorfwege: festgetretener Schnee mit Spurrillen und Schneewall an den Rändern; Dorfplatz mit Pflaster ----
let _trod, _cobble;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const trodTex = () => {
  if (_trod) return _trod;
  _trod = canvasTex(128, (g, s) => {
    const im = g.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const u = x / (s - 1), d = Math.min(u, 1 - u), berm = 1 - smooth(0.1, 0.34, d), rut = Math.exp(-Math.pow((d - 0.36) / 0.08, 2)) * 0.045, n = (Math.random() - 0.5) * 22, k = 1 - rut, i = (y * s + x) * 4;
      im.data[i] = (148 + berm * 80) * k + n; im.data[i + 1] = (164 + berm * 72) * k + n; im.data[i + 2] = (206 + berm * 44) * k + n * 0.6;
      im.data[i + 3] = smooth(0, 0.3, d) * 235;   // weiche Ränder: Weg geht ohne harte Kante in den Schnee über
    }
    g.putImageData(im, 0, 0);
  });
  _trod.wrapT = THREE.RepeatWrapping; return _trod;
};
const cobbleTex = () => _cobble ||= canvasTex(1024, (g, s) => {
  const c = s / 2; let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = '#5f6b8c'; g.beginPath(); g.arc(c, c, c * 0.995, 0, 6.2832); g.fill();                       // Fugen
  const rows = 14;
  for (let i = 0; i < rows; i++) {
    const r0 = c * 0.08 + c * 0.9 * (i / rows), r1 = c * 0.08 + c * 0.9 * ((i + 1) / rows), n = Math.max(7, Math.round(2 * Math.PI * ((r0 + r1) / 2) / (r1 - r0) / 1.3)), off = rnd() * 6.28;
    for (let k = 0; k < n; k++) {
      const a0 = off + (k / n) * 6.2832 + 0.012, a1 = off + ((k + 1) / n) * 6.2832 - 0.012, t = 150 + rnd() * 48;
      g.fillStyle = `rgb(${t - 12},${t + 2},${t + 30})`; g.beginPath(); g.arc(c, c, r0 + 1.5, a0, a1); g.arc(c, c, r1 - 1.5, a1, a0, true); g.closePath(); g.fill();
    }
  }
  for (let i = 0; i < 900; i++) {                                                                           // Schneereste, zum Rand hin mehr
    const a = rnd() * 6.2832, rr = c * Math.sqrt(0.05 + rnd() * 0.95), edge = rr / c, p = rnd();
    if (p > 0.25 + edge * 0.75) continue;
    const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr, R = 5 + rnd() * 22, gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, 'rgba(245,249,255,0.62)'); gr.addColorStop(1, 'rgba(245,249,255,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  g.globalCompositeOperation = 'destination-in';                                                            // weicher Rand
  const m = g.createRadialGradient(c, c, c * 0.84, c, c, c); m.addColorStop(0, '#fff'); m.addColorStop(1, '#fff0'); g.fillStyle = m; g.fillRect(0, 0, s, s);
});
function trodMat(opacity = 1) { return new THREE.MeshLambertMaterial({ map: trodTex(), transparent: true, opacity, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); }
// gerader Weg von (x1,z1) nach (x2,z2); fadeStart/fadeEnd: Länge (in Metern), über die der Weg am Anfang/Ende ausläuft
function trodStrip(x1, z1, x2, z2, w, { fadeStart = 0, fadeEnd = 0 } = {}) {
  const len = Math.hypot(x2 - x1, z2 - z1), seg = Math.max(2, Math.ceil(len / 0.5)), pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, wob = 1 + 0.07 * Math.sin(t * len * 1.7 + x1 * 3), a = Math.min(fadeStart ? smooth(0, fadeStart, t * len) : 1, fadeEnd ? smooth(0, fadeEnd, (1 - t) * len) : 1);
    for (const sx of [-0.5, 0.5]) { pos.push(sx * w * wob, 0, (t - 0.5) * len); uv.push(sx + 0.5, t * len / 4); col.push(1, 1, 1, a); }
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, trodMat()); m.position.set((x1 + x2) / 2, 0.035, (z1 + z2) / 2); m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  return m;
}
// Ringwege sind keine perfekten Kreise: Radius und Breite schwanken leicht, die Deckkraft wechselt (mal festgetreten, mal verweht)
const ringOff = (r, a) => 0.3 * Math.sin(3 * a + r) + 0.16 * Math.sin(7 * a + r * 2.1) + 0.08 * Math.sin(13 * a + r * 0.7);
function trodRing(r, w, seg = 360) {   // Ringweg um den Platz
  const pos = [], uv = [], col = [], idx = [], len = 2 * Math.PI * r, reps = Math.max(1, Math.round(len / 4));
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), rc = r + ringOff(r, a), ww = w * (1 + 0.14 * Math.sin(5 * a + r * 1.3) + 0.06 * Math.sin(11 * a + r)), al = 0.86 + 0.14 * Math.sin(4 * a + r * 2.7) * Math.sin(9 * a + r);
    pos.push(c * (rc - ww / 2), 0, s * (rc - ww / 2), c * (rc + ww / 2), 0, s * (rc + ww / 2)); uv.push(0, (i / seg) * reps, 1, (i / seg) * reps); col.push(1, 1, 1, al, 1, 1, 1, al);
    if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, trodMat()); m.position.y = 0.032; return m;
}
function instSet(parent, geo, items, material) {
  const mesh = new THREE.InstancedMesh(geo, material || new THREE.MeshBasicMaterial({ color: 0xffffff }), items.length), q = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3(), tc = new THREE.Color(), proxies = [];
  mesh.frustumCulled = false;
  items.forEach((it, i) => {
    const bs = it.s || 1; m.compose(it.p, q, v.setScalar(bs)); mesh.setMatrixAt(i, m); if (it.c) mesh.setColorAt(i, it.c);
    proxies.push({
      scale: { setScalar(s) { m.compose(it.p, q, v.setScalar(bs * s)); mesh.setMatrixAt(i, m); mesh.instanceMatrix.needsUpdate = true; } },
      material: { color: { setHSL(h, sa, l) { tc.setHSL(h, sa, l); return { multiplyScalar(k) { tc.multiplyScalar(k); mesh.setColorAt(i, tc); mesh.instanceColor.needsUpdate = true; } }; } } },
    });
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  parent.add(mesh); return proxies;
}
function starGeometry(outer = 0.55, inner = 0.24, depth = 0.2) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? inner : outer; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -depth / 2); return g;
}

// Position der Häuschen: drei versetzte Ringe (6 + 8 + 10) um den Weihnachtsbaum, leicht verwackelt.
// Die Ringe sind gegeneinander verdreht, damit von keinem Blickwinkel ein Haus komplett hinter einem anderen steht.
// Die Türchen-Nummern sind über die Ringe verteilt (aufeinanderfolgende Tage liegen nicht nebeneinander).
const SLOTS = (() => {
  const r2 = mulberry32(77), slots = [];
  [[6, 12.5, 0.0], [8, 22, 0.39], [10, 32, 0.15]].forEach(([count, radius, off]) => {
    for (let k = 0; k < count; k++) {
      const a = off + (k / count) * Math.PI * 2 + (r2() - 0.5) * 0.14, r = radius + (r2() - 0.5) * 2.4;
      slots.push({ a, r });
    }
  });
  slots.sort((p, q) => p.a - q.a);
  return slots;
})();
export function doorPosition(n) {
  const s = SLOTS[((n - 1) * 7) % 24];     // 7 und 24 sind teilerfremd: jeder Platz wird genau einmal vergeben
  return new THREE.Vector3(Math.cos(s.a) * s.r, 0, Math.sin(s.a) * s.r);
}

// ---------- Texturen ----------
function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
let _flame, _glow, _soft, _flake;
const glowTex = () => _glow ||= canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#ffffffaa'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const softTex = () => _soft ||= canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#ffffffcc'); gr.addColorStop(0.6, '#ffffff44'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const flameTex = () => _flame ||= canvasTex(128, (g, s) => { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 16; i++) { const k = i / 15, y = s * 0.84 - k * s * 0.74, rad = s * (0.34 - k * 0.27), a = 0.5 - k * 0.28; const gr = g.createRadialGradient(s / 2, y, 0, s / 2, y, rad); const col = k < 0.35 ? '255,236,150' : k < 0.65 ? '255,160,40' : '255,80,20'; gr.addColorStop(0, 'rgba(' + col + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); } });
const flakeTex = () => _flake ||= canvasTex(32, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#ffffffcc'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });

// Türkranz-Schild mit Nummer
function plaqueTexture(n, state) {
  return canvasTex(256, (g) => {
    const [fill, edge, ink] = state === 'opened' ? ['#4fbf85', '#2a7a52', '#ffffff'] : state === 'available' ? ['#ffd25a', '#b9801f', '#4a2c00'] : ['#566083', '#343c58', '#a9b3d3'];
    g.fillStyle = edge; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.fillStyle = fill; g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffffff55'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${n > 9 ? 112 : 132}px Georgia, serif`; g.fillText(String(n), 128, state === 'locked' ? 108 : 134);
    if (state === 'locked') { g.font = '52px sans-serif'; g.fillText('🔒', 128, 188); }
    if (state === 'opened') { g.font = 'bold 44px sans-serif'; g.fillText('✓', 128, 196); }
  });
}

// Schindeldach und Holzwand als Texturen (Farbe kommt vom Material)
let _shingle, _planks;
const shingleTex = () => _shingle ||= (() => { const t = canvasTex(128, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let r = 0; r < 8; r++) for (let c = -1; c < 8; c++) { const x = c * 16 + (r % 2 ? 8 : 0), y = r * 16; g.fillStyle = `rgb(${225 + ((r * 7 + c * 13) % 30)},${225 + ((r * 5 + c * 11) % 30)},${230 + ((r + c) % 25)})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 15, y); g.lineTo(x + 15, y + 9); g.quadraticCurveTo(x + 8, y + 17, x, y + 9); g.closePath(); g.fill(); g.strokeStyle = 'rgba(40,30,50,.38)'; g.lineWidth = 1.5; g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 2); return t; })();
const plankTex = () => _planks ||= (() => { const t = canvasTex(128, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(60,40,20,${0.05 + (i % 3) * 0.03})`; g.fillRect(i * (s / 6), 0, s / 6, s); g.fillStyle = 'rgba(40,25,10,.35)'; g.fillRect(i * (s / 6), 0, 2, s); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(70,45,25,.18)'; g.fillRect(Math.random() * s, Math.random() * s, 1.5, 7 + Math.random() * 10); } }); return t; })();

// Fenster mit Vorhängen und kleinem Motiv dahinter (Pflanze, Kerze, Stern, Tannenbaum)
const _win = [];
function windowTex(v) {
  return _win[v % 4] ||= canvasTex(128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#fff0c8'); gr.addColorStop(0.6, '#ffc873'); gr.addColorStop(1, '#ff9a3c'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(s * 0.5, s * 0.55, s * 0.4, 0, 7); g.fill();
    g.fillStyle = '#b5462e'; [[0, 1], [1, -1]].forEach(([side, dir]) => { g.beginPath(); const x0 = side ? s : 0; g.moveTo(x0, 0); g.quadraticCurveTo(x0 + dir * -s * 0.3, s * 0.5, x0 + dir * -s * 0.18, s); g.lineTo(x0, s); g.closePath(); g.fill(); });
    g.fillStyle = '#6a3a18'; g.fillRect(0, s * 0.9, s, s * 0.1);
    if (v % 4 === 0) { g.fillStyle = '#2f7a4a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(s * 0.5 + (i - 2) * 9, s * 0.78 - Math.abs(i - 2) * 4, 5, 13, (i - 2) * 0.4, 0, 7); g.fill(); } g.fillStyle = '#8a4f2a'; g.fillRect(s * 0.42, s * 0.84, s * 0.16, s * 0.08); }
    if (v % 4 === 1) { g.fillStyle = '#f4ecd6'; g.fillRect(s * 0.47, s * 0.6, s * 0.06, s * 0.3); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s * 0.5, s * 0.55, 5, 9, 0, 0, 7); g.fill(); }
    if (v % 4 === 2) { g.fillStyle = '#7a4a1c'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 9 : 22; g.lineTo(s * 0.5 + Math.cos(a) * r, s * 0.5 + Math.sin(a) * r); } g.closePath(); g.fill(); }
    if (v % 4 === 3) { g.fillStyle = '#2d6a45'; g.beginPath(); g.moveTo(s * 0.5, s * 0.4); g.lineTo(s * 0.62, s * 0.88); g.lineTo(s * 0.38, s * 0.88); g.closePath(); g.fill(); g.fillStyle = '#ffd84a'; g.fillRect(s * 0.48, s * 0.55, 4, 4); g.fillRect(s * 0.53, s * 0.7, 4, 4); }
  });
}

// Katzen-Silhouette für die Fensterbank
let _cat;
const catTex = () => _cat ||= canvasTex(128, (g, w) => {
  g.fillStyle = '#14141c'; g.beginPath(); g.ellipse(64, 98, 30, 28, 0, 0, 7); g.fill();               // Körper
  g.beginPath(); g.arc(64, 58, 20, 0, 7); g.fill();                                                  // Kopf
  for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(64 + sx * 8, 44); g.lineTo(64 + sx * 22, 26); g.lineTo(64 + sx * 20, 52); g.closePath(); g.fill(); }
  g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = '#14141c'; g.beginPath(); g.moveTo(92, 112); g.quadraticCurveTo(122, 108, 112, 78); g.stroke();   // Schwanz
});

// ---------- Häuschen ----------
const WALLS = [0xf0d9b5, 0xe3b79c, 0xcddbe5, 0xefe0b0, 0xc3d1ae, 0xeab8b8, 0xd1c3e0];
const ROOFS = [0xb5483a, 0x3d6b8f, 0x2f7a5a, 0x8a4f7d, 0xc9822b, 0x9a3b4f];
const SHUTTERS = [0x2f7a5a, 0xb5483a, 0x3d6b8f, 0x8a4f7d];
const BULB_COLORS = [0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6];
const WIN_ON = hot(0xffd27a, 1.05), WIN_OFF = new THREE.Color(0x232c4d);
const BULB_OFF = new THREE.Color(0x3a4266);

const roofMats = new Map();
let _icGeo; const _icicleGeo = () => _icGeo ||= new THREE.ConeGeometry(1, 1, 5);
const icicleMats = [new THREE.MeshBasicMaterial({ color: 0xd2ecff, transparent: true, opacity: 0.85 }), new THREE.MeshBasicMaterial({ color: 0xb4dcf6, transparent: true, opacity: 0.75 })];
function buildHouse(n) {
  const g = new THREE.Group(), H = new THREE.Group(); g.add(H);
  const w = 3.0 + rng() * 0.4, d = 2.5 + rng() * 0.4, h = 1.9 + rng() * 0.3;
  const wallMat = lambert(pick(WALLS), { map: plankTex() }), wood = lambert(0x5e402c), snowMat = lambert(0xffffff), roofColor = pick(ROOFS), shutterColor = pick(SHUTTERS);
  const ex = (w + 0.5) / 2, ez = (d + 0.5) / 2;
  const u = { n, w, d, h, windows: [], bulbs: [], glowSprites: [], smoke: [], state: 'locked', on: false, doorAngle: 0, doorTarget: 0, hover: 0, shake: 0 };

  // Sockel, Wände, Fachwerk
  H.add(box(w + 0.12, 0.3, d + 0.12, lambert(0x8a8f9c), 0, 0.15, 0));
  H.add(box(w, h - 0.3, d, wallMat, 0, 0.3 + (h - 0.3) / 2, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) H.add(box(0.12, h, 0.12, wood, sx * w / 2, h / 2, sz * d / 2));
  H.add(box(w + 0.05, 0.1, d + 0.05, wood, 0, h - 0.06, 0));
  H.add(box(w + 0.05, 0.07, d + 0.05, wood, 0, 0.32, 0));

  // Dach mit Schnee, Schneehaufen, Eiszapfen
  const R = Math.max(w, d) * 0.78, rh = 1.2 + rng() * 0.5;
  const sx = (w + 0.5) / (1.414 * R), sz = (d + 0.5) / (1.414 * R);
  if (hasModel('houseroof')) {   // in Blender modelliert (assets/blender/houseroof.py): geschwungenes Walmdach + Schneehaube
    const m = instance('houseroof'); m.position.y = h - 0.03; m.scale.set(w + 0.56, rh, d + 0.56);
    const rm = m.getObjectByName('roof'); rm.material = roofMats.get(roofColor) || roofMats.set(roofColor, lambert(roofColor, { vertexColors: true })).get(roofColor);
    H.add(m);
  } else {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(R, rh, 4), lambert(roofColor, { map: shingleTex() })); roof.rotation.y = Math.PI / 4; roof.scale.set(sx, 1, sz); roof.position.y = h + rh / 2; H.add(roof);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(R * 0.84, rh * 0.84, 4), snowMat); snow.rotation.y = Math.PI / 4; snow.scale.set(sx, 1, sz); snow.position.y = h + rh - rh * 0.42 + 0.06; H.add(snow);
  }
  for (let i = 0; i < 11; i++) {
    const t = i / 10, lump = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), snowMat);
    lump.scale.set(0.24 + rng() * 0.1, 0.11, 0.2); lump.position.set(-ex * 0.92 + t * ex * 1.84, h + 0.06, ez * 0.97); H.add(lump);
  }
  { // Eiszapfen: unregelmäßig verteilt, verschieden lang/dick/schief, nie unter dem Vordach (dort ragten sie durchs Dach)
    let sd = n * 7919 + 13; const r2 = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);   // eigener Zufall: das Aussehen der Häuser bleibt sonst gleich
    let x = -ex * 0.9 + r2() * 0.15;
    while (x < ex * 0.9) {
      if (Math.abs(x) > 1.0) {
        const big = r2() < 0.18, len = (big ? 0.38 : 0.1) + r2() * (big ? 0.22 : 0.2), rad = 0.016 + r2() * 0.02 + (big ? 0.012 : 0);
        const ic = new THREE.Mesh(_icicleGeo(), icicleMats[Math.floor(r2() * 2)]);
        ic.scale.set(rad, len, rad); ic.rotation.set(Math.PI + (r2() - 0.5) * 0.14, r2() * 6, (r2() - 0.5) * 0.16);
        ic.position.set(x, h - len / 2 + 0.02, ez * 0.96 + (r2() - 0.5) * 0.06); H.add(ic);
      }
      x += 0.1 + r2() * 0.3;
    }
  }
  // Lichterkette an der Dachkante (13 Lämpchen als ein InstancedMesh, Farbe je Lämpchen)
  { const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 13), bo = new THREE.Object3D();
    for (let i = 0; i < 13; i++) {
      const t = i / 12, col = BULB_COLORS[i % BULB_COLORS.length];
      bo.position.set(-ex * 0.95 + t * ex * 1.9, h - 0.07 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.07, ez * 1.0 + 0.03); bo.updateMatrix(); inst.setMatrixAt(i, bo.matrix); inst.setColorAt(i, BULB_OFF);
      u.bulbs.push({ on: hot(col, 2.0) });
    }
    inst.instanceColor.needsUpdate = true; H.add(inst); u.bulbInst = inst; }

  // Schornstein mit Rauch
  const chx = ex * 0.45, chz = -d * 0.1, chTop = h + rh * 0.55 + 0.5;
  if (true) {
    H.add(box(0.42, 1.0, 0.42, lambert(0x9a5a4a), chx, h + rh * 0.35 + 0.0, chz));
    H.add(box(0.5, 0.1, 0.5, snowMat, chx, chTop + 0.04, chz));
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe6f5, transparent: true, opacity: 0, depthWrite: false }));
      s.userData = { phase: i / 6, x: chx, z: chz, y0: chTop + 0.1 }; H.add(s); u.smoke.push(s);
    }
  }

  // Gaube (manche Häuser)
  if (rng() > 0.45) {
    const zz = ez * 0.42, ry = h + rh * (1 - zz / ez) * 0.97;
    H.add(box(0.7, 0.55, 0.55, wallMat, 0, ry + 0.1, zz));
    const dr = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.4, 4), lambert(roofColor)); dr.rotation.y = Math.PI / 4; dr.position.set(0, ry + 0.58, zz); H.add(dr);
    const ds = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 4), snowMat); ds.rotation.y = Math.PI / 4; ds.position.set(0, ry + 0.66, zz); H.add(ds);
    const dw = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ color: WIN_OFF, map: windowTex(n + 2) })); dw.position.set(0, ry + 0.12, zz + 0.28); dw.userData.dyn = true; H.add(dw); u.windows.push(dw.material);
  }

  // Fenster mit Läden und Blumenkästen
  for (const s of [-1, 1]) {
    const cx = s * (w / 2 - 0.5), cy = h * 0.58, fz = d / 2;
    H.add(box(0.64, 0.64, 0.05, lambert(0xffffff), cx, cy, fz + 0.01));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: WIN_OFF, map: windowTex(n + (s > 0 ? 1 : 0)) })); glass.position.set(cx, cy, fz + 0.04); glass.userData.dyn = true; H.add(glass); u.windows.push(glass.material);
    if (s < 0 && (n % 3 === 0 || n % 7 === 0)) {   // Hauskatze auf der Fensterbank
      const cat = new THREE.Group(); cat.position.set(cx, cy - 0.03, fz + 0.055); H.add(cat);
      cat.add(new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), new THREE.MeshBasicMaterial({ map: catTex(), transparent: true })));
      u.catEyes = [-1, 1].map((k) => { const e = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.04), new THREE.MeshBasicMaterial({ color: hot(0xffe040, 1.6) })); e.position.set(k * 0.045, 0.026, 0.004); cat.add(e); return e; });
      cat.userData.dyn = true; cat.visible = false; u.cat = cat;
    }
    H.add(box(0.035, 0.5, 0.02, lambert(0xffffff), cx, cy, fz + 0.05)); H.add(box(0.5, 0.035, 0.02, lambert(0xffffff), cx, cy, fz + 0.05));
    for (const k of [-1, 1]) H.add(box(0.17, 0.66, 0.04, lambert(shutterColor), cx + k * 0.42, cy, fz + 0.03));
    H.add(box(0.7, 0.14, 0.2, wood, cx, cy - 0.42, fz + 0.12)); H.add(box(0.7, 0.05, 0.22, snowMat, cx, cy - 0.33, fz + 0.12));
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), basic(i % 2 ? 0xe5484d : 0x2f9e66)); b.position.set(cx - 0.24 + i * 0.12, cy - 0.3, fz + 0.14); H.add(b); }
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc66a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    gl.scale.set(1.6, 1.6, 1); gl.position.set(cx, cy, fz + 0.25); gl.userData.onOpacity = 0.26; H.add(gl); u.glowSprites.push(gl);
  }

  // Eingang: Rahmen, Tür (schwingt auf), Türkranz mit Nummer, Vordach, Laterne
  const fz = d / 2, DW = 1.0, DH = 1.5;
  H.add(box(DW + 0.18, DH + 0.1, 0.1, lambert(0xf3ead6), 0, DH / 2 + 0.05, fz + 0.01));
  const doorway = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ color: 0x2a1c14 })); doorway.position.set(0, DH / 2, fz + 0.07); doorway.userData.dyn = true; H.add(doorway);
  const pivot = new THREE.Group(); pivot.position.set(-DW / 2, 0, fz + 0.1); H.add(pivot);
  const door = box(DW, DH, 0.07, lambert(0x7a4a24), DW / 2, DH / 2, 0); pivot.add(door);
  for (const py of [0.4, 1.1]) pivot.add(box(0.6, 0.42, 0.02, lambert(0x633a1a), DW / 2, py, 0.04));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), basic(0xffd36a)); knob.position.set(DW - 0.13, 0.7, 0.06); pivot.add(knob);
  // Kranz + Schild
  const wreathG = new THREE.Group(); wreathG.position.set(DW / 2, 1.0, 0.06); pivot.add(wreathG);
  wreathG.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.085, 8, 28), lambert(0x2d7a4a)));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3, b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), basic(0xe5484d)); b.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.06); wreathG.add(b); }
  for (const k of [-1, 1]) { const bow = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 4), lambert(0xd43a3f)); bow.position.set(k * 0.07, -0.4, 0.07); bow.rotation.z = k * -1.9; wreathG.add(bow); }
  const plaque = new THREE.Mesh(new THREE.CircleGeometry(0.33, 32), new THREE.MeshBasicMaterial({ map: plaqueTexture(n, 'locked'), transparent: true })); plaque.position.z = 0.05; plaque.userData.dyn = true; wreathG.add(plaque);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd25a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(2.0, 2.0, 1); halo.position.z = 0.04; wreathG.add(halo);
  const rays = new THREE.Mesh(fadeCone(new THREE.ConeGeometry(0.95, 2.2, 18, 1, true)), new THREE.MeshBasicMaterial({ vertexColors: true, color: hot(0xffcf80, 0.9), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  rays.rotation.x = -Math.PI / 2; rays.position.set(0, 0.85, fz + 0.12 + 1.1); H.add(rays); u.rays = rays;
  // Vordach
  const porchY = h - 0.28;
  const pr = box(1.7, 0.07, 0.8, lambert(roofColor), 0, porchY, fz + 0.42); pr.rotation.x = 0.28; H.add(pr);
  const ps = box(1.76, 0.07, 0.85, snowMat, 0, porchY + 0.07, fz + 0.42); ps.rotation.x = 0.28; H.add(ps);
  for (const k of [-1, 1]) H.add(box(0.07, porchY - 0.05, 0.07, wood, k * 0.78, (porchY - 0.05) / 2 + 0.05, fz + 0.78));
  H.add(box(1.2, 0.1, 0.55, lambert(0xb7bfd0), 0, 0.05, fz + 0.4));
  // Laterne am Vordach
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.2, 0.13), new THREE.MeshBasicMaterial({ color: BULB_OFF })); lantern.position.set(-0.55, porchY - 0.42, fz + 0.76); lantern.userData.dyn = true; H.add(lantern);
  H.add(box(0.015, 0.2, 0.015, wood, -0.55, porchY - 0.2, fz + 0.76));
  const lcap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.09, 4), lambert(0x2a2a33)); lcap.position.set(-0.55, porchY - 0.27, fz + 0.76); lcap.rotation.y = Math.PI / 4; H.add(lcap);
  const lg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc66a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  lg.scale.set(1.2, 1.2, 1); lg.position.set(-0.55, porchY - 0.42, fz + 0.8); lg.userData.onOpacity = 0.6; H.add(lg); u.glowSprites.push(lg);

  const gift = new THREE.Group(); gift.position.set(0.38, 0.1, fz + 0.5); H.add(gift);
  const gcol = pick([0xe5484d, 0x4a8bff, 0x3fbf7f, 0xd96bff]);
  gift.add(box(0.3, 0.26, 0.3, lambert(gcol), 0, 0.13, 0)); gift.add(box(0.32, 0.05, 0.07, lambert(0xffd25a), 0, 0.2, 0)); gift.add(box(0.07, 0.27, 0.32, lambert(0xffd25a), 0, 0.13, 0));
  for (const k of [-1, 1]) { const bw = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 10), lambert(0xffd25a)); bw.position.set(k * 0.045, 0.33, 0); bw.rotation.y = k * 0.9; gift.add(bw); }
  const gGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd25a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); gGlow.scale.set(1.1, 1.1, 1); gGlow.position.y = 0.25; gift.add(gGlow);
  mergeStatic(gift); gift.userData.dyn = true; gift.visible = false; u.gift = gift;

  // Lichtschein auf dem Schnee
  g.userData.fz = fz;   // Weg zur Straße wird in der Welt gebaut (siehe ROADS)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffb55a, 1.0), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0.05, fz + 1.5); H.add(ground);

  // Deko: Busch, Brennholz, Schatten
  if (rng() > 0.35) {
    const side = rng() > 0.5 ? 1 : -1, bx = side * (w / 2 + 0.55);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lambert(0x2a7a52)); bush.scale.y = 0.8; bush.position.set(bx, 0.34, fz - 0.1); H.add(bush);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowMat); cap.position.set(bx, 0.46, fz - 0.1); H.add(cap);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), basic(0xe5484d)); const a = rng() * 6; b.position.set(bx + Math.cos(a) * 0.3, 0.3 + rng() * 0.2, fz - 0.1 + Math.sin(a) * 0.3 + 0.1); H.add(b); }
  }
  if (rng() > 0.55) {
    const wx = -(w / 2 + 0.7);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) { const lg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 7), lambert(0x8a5a33)); lg2.rotation.z = Math.PI / 2; lg2.position.set(wx, 0.13 + r * 0.2, -0.3 + c * 0.24 + r * 0.12); H.add(lg2); }
    H.add(box(0.7, 0.07, 0.8, snowMat, wx, 0.66, -0.1).translateY(-0.18));
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(w, d) * 3.0, Math.max(w, d) * 3.0), new THREE.MeshBasicMaterial({ map: shadowTex(), color: 0x050a20, transparent: true, opacity: 0.5, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.025; H.add(blob);

  // Persönliche Dekoration: je Haus zwei von sechs Motiven
  const iron = lambert(0x2a2d3c), goldB = new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.3) });
  const decos = [
    () => { const wv = new THREE.Group(); wv.position.set(0, h + rh - 0.02, 0); H.add(wv); wv.add(box(0.03, 0.7, 0.03, iron, 0, 0.35, 0)); const arrow = new THREE.Group(); arrow.position.y = 0.62; wv.add(arrow); arrow.add(box(0.5, 0.05, 0.02, goldB, 0, 0, 0)); const hd = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), goldB); hd.rotation.z = -Math.PI / 2; hd.position.x = 0.3; arrow.add(hd); const tl = box(0.14, 0.14, 0.02, goldB, -0.27, 0, 0); arrow.add(tl); wv.userData.dyn = true; u.vane = arrow; },
    () => { const sl = new THREE.Group(); sl.position.set(w / 2 + 0.35, 0.55, -0.2); sl.rotation.z = -0.28; H.add(sl); for (const z of [-0.18, 0.18]) sl.add(box(0.05, 0.05, 1.2, lambert(0x8a5a2a), 0, -0.45, z)); for (let i = 0; i < 4; i++) sl.add(box(0.05, 0.05, 0.5, lambert(0xb5483a), 0, -0.4 + i * 0, -0.4 + i * 0.28).translateX(0)); sl.children.slice(2).forEach((m, i) => { m.rotation.y = Math.PI / 2; m.position.set(0, -0.4, -0.45 + i * 0.3); m.scale.set(1, 1, 0.8); }); },
    () => { H.add(box(0.05, 1.6, 0.05, wood, -w / 2 - 0.9, 0.8, fz - 0.2)); const bh = box(0.34, 0.3, 0.3, lambert(0xc9822b), -w / 2 - 0.9, 1.75, fz - 0.2); H.add(bh); const br = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 4), lambert(0x8a4f2a)); br.rotation.y = Math.PI / 4; br.position.set(-w / 2 - 0.9, 2.0, fz - 0.2); H.add(br); const bs = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.1, 4), snowMat); bs.rotation.y = Math.PI / 4; bs.position.set(-w / 2 - 0.9, 2.07, fz - 0.2); H.add(bs); const bw = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), new THREE.MeshBasicMaterial({ color: WIN_ON })); bw.position.set(-w / 2 - 0.9, 1.78, fz - 0.045); bw.rotation.y = Math.PI; H.add(bw); },
    () => { const sm = new THREE.Group(); sm.position.set(-1.25, 0, fz + 1.2); sm.rotation.y = 0.4; H.add(sm); [[0.28, 0.28], [0.2, 0.7], [0.14, 1.0]].forEach(([r, y]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), snowMat); b.position.y = y; sm.add(b); }); const nz = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 5), lambert(0xff7a1a)); nz.rotation.x = Math.PI / 2; nz.position.set(0, 1.0, 0.17); sm.add(nz); const ht = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 8), lambert(0x1c1c24)); ht.position.y = 1.2; sm.add(ht); const sc2 = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 10), lambert(shutterColor)); sc2.rotation.x = Math.PI / 2; sc2.position.y = 0.88; sm.add(sc2); },
    () => { const star = new THREE.Mesh(starGeometry(0.22, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: hot(0xffe08a, 1.5) })); star.position.set(-ex + 0.35, h - 0.55, ez - 0.05); H.add(star); H.add(box(0.01, 0.5, 0.01, iron, -ex + 0.35, h - 0.28, ez - 0.05)); const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); sg.scale.set(0.9, 0.9, 1); sg.position.copy(star.position); H.add(sg); star.userData.dyn = true; u.deco = star; },
    () => { for (let i = 0; i < 3; i++) { const gc = pick([0xe5484d, 0x4a8bff, 0x3fbf7f, 0xd96bff, 0xffc83d]); const sz = 0.3 - i * 0.04; const gb = box(sz, sz * 0.9, sz, lambert(gc), w / 2 + 0.55 + (i % 2) * 0.3, sz * 0.45, fz + 0.5 - i * 0.28); gb.rotation.y = i; H.add(gb); H.add(box(sz + 0.02, 0.04, 0.06, lambert(0xffd25a), gb.position.x, sz * 0.9 + 0.01, gb.position.z).rotateY(i)); } },
  ];
  decos[n % 6](); decos[(n * 5 + 2) % 6]();

  mergeStatic(pivot); pivot.userData.dyn = true; mergeStatic(H);
  Object.assign(u, { rh, pivot, doorway, plaque, halo, lantern, groundGlow: ground, chTop });
  g.userData = u;
  g.traverse((o) => { o.userData.doorN = n; });
  g.userData = u;
  return g;
}

// ---------- Bäume, Figuren ----------
// Drei Baumarten: schlanke Fichte (5 Etagen, leicht schief), pralle Tanne, kahle Birke mit Schneeklumpen
const SNOWM = new THREE.MeshLambertMaterial({ color: 0xffffff });
// Astetage mit durchhängendem, gewelltem Rand (statt glattem Kegel); je Größe einmal berechnet und geteilt
const tierCache = new Map();
function tierGeo(r, hh, lobes = 7, segs = 24) {
  const key = r.toFixed(2) + hh.toFixed(2) + lobes; let g = tierCache.get(key); if (g) return g;
  const pts = [[0, hh / 2], [r * 0.22, hh * 0.2], [r * 0.52, -hh * 0.12], [r * 0.82, -hh * 0.38], [r, -hh / 2 + 0.05], [r * 0.93, -hh / 2], [r * 0.6, -hh / 2 + 0.12], [0, -hh / 2 + 0.25]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
  g = new THREE.LatheGeometry(pts, segs); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rr = Math.hypot(x, z); if (rr < 0.01) continue; const a = Math.atan2(z, x), f = rr / r, w = Math.cos(a * lobes), k = 1 + 0.08 * w * f; p.setXYZ(i, x * k, p.getY(i) - 0.1 * Math.max(0, w) * f * f * r, z * k); }
  g.computeVertexNormals(); tierCache.set(key, g); return g;
}
function buildTree(scale = 1) {
  const g = new THREE.Group(), roll = rng();
  const green = pick([0x1f6b4c, 0x1b5e45, 0x246f50, 0x2a7a55]);
  const kind = roll < 0.62 ? 'spruce' : roll < 0.84 ? 'fir' : 'birch';
  if (kind === 'birch') {
    const bark = lambert(0xe8e6e0), dark = lambert(0x2a2a30), h = 2.6 + rng() * 0.8;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, h, 7), bark); trunk.position.y = h / 2; g.add(trunk);
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.12), dark); m.position.set(0.05, 0.5 + i * 0.45, 0.09); m.rotation.y = i; g.add(m); }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, y = h * (0.55 + 0.07 * i), len = 0.9 - i * 0.07;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, len, 4), bark); br.position.set(Math.cos(a) * len * 0.35, y, Math.sin(a) * len * 0.35); br.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(br);
      if (i % 2 === 0) { const sn = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), SNOWM); sn.scale.set(1.2, 0.5, 1); sn.position.set(Math.cos(a) * len * 0.62, y + 0.06 + len * 0.3, Math.sin(a) * len * 0.62); g.add(sn); }
    }
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.7, 6), lambert(0x6a4326)); trunk.position.y = 0.3; g.add(trunk);
    const layers = kind === 'spruce' ? [[1.0, 1.0, 0.8], [0.88, 1.0, 1.4], [0.74, 0.95, 2.0], [0.6, 0.9, 2.55], [0.42, 0.85, 3.05]] : [[1.3, 1.35, 0.95], [1.05, 1.25, 1.65], [0.72, 1.1, 2.3]];
    layers.forEach(([r, hh, y], i) => {
      const c = new THREE.Mesh(tierGeo(r, hh * 1.05, kind === 'spruce' ? 7 : 9), lambert(green)); c.position.set((rng() - 0.5) * 0.06, y, (rng() - 0.5) * 0.06); c.rotation.y = rng() * 6; g.add(c);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, 0.05, 4, 18), SNOWM); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1, 0.7); rim.position.y = y - hh * 0.43; if (i < layers.length) g.add(rim);   // Schneelast auf dem Astkranz
      const s = new THREE.Mesh(new THREE.ConeGeometry(r * 0.6, hh * 0.46, 16), SNOWM); s.position.y = y + hh * 0.28; s.scale.set(1.04, 1, 1.04); g.add(s);
    });
    g.rotation.z = (rng() - 0.5) * 0.05;
  }
  mergeStatic(g); g.scale.setScalar(scale * (kind === 'birch' ? 1 : 1)); g.userData.sway = 0.4 + rng() * 0.8; g.userData.kind = kind; return g;
}

// Gusseiserne Gaslaterne: Sockel, Zierringe, geschwungener Arm, Glaslaterne mit Käfig, Schneehaube, Lichtkegel
let _lampGeo;
function buildLamp() {
  _lampGeo ||= {
    stone: lambert(0x6b7390), iron: lambert(0x23273a), gold: new THREE.MeshLambertMaterial({ color: 0x8a6a2a }), snow: lambert(0xffffff),
    glass: new THREE.MeshBasicMaterial({ color: hot(0xffc870, 1.35), transparent: true, opacity: 0.62, depthWrite: false }),
    core: new THREE.MeshBasicMaterial({ color: hot(0xffe2a0, 3.0) }),
    beam: new THREE.MeshBasicMaterial({ color: hot(0xffc060, 0.55), vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    g: { base: new THREE.CylinderGeometry(0.2, 0.25, 0.22, 8), base2: new THREE.CylinderGeometry(0.12, 0.17, 0.3, 8), post: new THREE.CylinderGeometry(0.04, 0.06, 1.9, 8), ring: new THREE.TorusGeometry(0.07, 0.022, 6, 12), arm: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 2.15, 0), new THREE.Vector3(0.015, 2.46, 0), new THREE.Vector3(0.16, 2.66, 0), new THREE.Vector3(0.42, 2.68, 0), new THREE.Vector3(0.62, 2.58, 0)]), 28, 0.028, 6), chain: new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), hook: new THREE.TorusGeometry(0.045, 0.014, 6, 12), knob: new THREE.SphereGeometry(0.06, 8, 6), glass: new THREE.CylinderGeometry(0.15, 0.11, 0.38, 6), bar: new THREE.BoxGeometry(0.025, 0.4, 0.025), roof: new THREE.ConeGeometry(0.24, 0.2, 6), cap: new THREE.ConeGeometry(0.16, 0.12, 6), plate: new THREE.CylinderGeometry(0.13, 0.08, 0.05, 6), core: new THREE.SphereGeometry(0.075, 10, 8), fin: new THREE.SphereGeometry(0.035, 6, 6), beam: fadeCone(new THREE.CylinderGeometry(0.17, 1.1, 2.3, 18, 1, true)) },
  };
  const M = _lampGeo, G = M.g, g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(G.base, M.stone, 0, 0.11, 0); add(G.base2, M.stone, 0, 0.37, 0); add(G.post, M.iron, 0, 1.3, 0);
  for (const y of [0.62, 1.55, 2.05]) { const r = add(G.ring, M.gold, 0, y, 0); r.rotation.x = Math.PI / 2; r.scale.setScalar(y > 2 ? 0.85 : 1); }
  add(G.arm, M.iron, 0, 0, 0);     // geschwungener Arm: vom Mast über die Laterne
  add(G.knob, M.gold, 0, 2.3, 0); add(G.chain, M.iron, 0.62, 2.5, 0); add(G.hook, M.gold, 0.62, 2.43, 0).rotation.y = Math.PI / 2;   // Kette + Öse: die Laterne hängt wirklich daran
  const L = new THREE.Group(); L.position.set(0.62, 2.0, 0); g.add(L);
  const lm = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); L.add(m); return m; };
  lm(G.plate, M.iron, 0, -0.2, 0); lm(G.glass, M.glass, 0, 0, 0); lm(G.core, M.core, 0, -0.02, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6, b = lm(G.bar, M.iron, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13); b.rotation.set(Math.sin(a) * 0.06, 0, -Math.cos(a) * 0.06); }
  lm(G.roof, M.iron, 0, 0.29, 0); lm(G.cap, M.snow, 0, 0.35, 0); lm(G.fin, M.gold, 0, 0.46, 0);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffcf80, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(3.4, 3.4, 1); L.add(halo);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff1cf, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })); spark.scale.set(0.75, 0.75, 1); L.add(spark);
  const beam = new THREE.Mesh(G.beam, M.beam); beam.position.set(0, -1.2, 0); L.add(beam);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffb55a, 0.85), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(0.62, 0.05, 0); g.add(pool);
  g.userData.flicker = { halo, spark, pool, ph: Math.random() * 10 };
  mergeStatic(g);
  return g;
}

function buildSleigh() {   // der Weihnachtsmann, der gelegentlich tief über das Dorf fliegt
  const g = new THREE.Group();
  if (hasModel('sleigh')) {   // in Blender modelliert (assets/blender/sleigh.py)
    const m = instance('sleigh'); m.rotation.y = Math.PI / 2; g.add(m);
  } else {
  const red = lambert(0xc4262e), gold = new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.6) });
  g.add(box(1.6, 0.5, 0.9, red, 0, 0.5, 0)); g.add(box(0.15, 0.7, 0.9, red, -0.8, 0.8, 0));
  for (const s of [-1, 1]) { const r = box(2.0, 0.07, 0.08, gold, 0.05, 0.12, s * 0.4); g.add(r); g.add(box(0.07, 0.35, 0.07, gold, -0.4, 0.3, s * 0.4)); g.add(box(0.07, 0.35, 0.07, gold, 0.5, 0.3, s * 0.4)); }
  const santa = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lambert(0xd43a3f)); santa.position.set(-0.15, 1.0, 0); g.add(santa);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), lambert(0xf3c9a5)); head.position.set(-0.15, 1.38, 0); g.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.36, 8), lambert(0xd43a3f)); hat.position.set(-0.15, 1.65, 0); g.add(hat);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), lambert(0xb08a5a)); sack.position.set(-0.55, 0.95, 0); g.add(sack);
  }
  for (let i = 0; i < 3; i++) {
    const d = buildReindeer(i === 2); d.scale.setScalar(0.7); d.rotation.y = Math.PI / 2; d.position.set(2.2 + i * 1.8, 0.0, 0); g.add(d);
    g.userData.deer = (g.userData.deer || []).concat(d);
  }
  // Geschirr: Zügel vom Schlitten bis zum vordersten Rentier, mit goldenen Schellen
  { const rein = lambert(0x5a2a1a), bell = new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.6) });
    for (const s of [-1, 1]) {
      const z = s * 0.24, len = 5.0, r = box(len, 0.03, 0.03, rein, 1.25 + len / 2, 0.8, z); g.add(r);
      const r2 = box(len, 0.03, 0.03, rein, 1.25 + len / 2, 0.62, z * 0.9); g.add(r2);
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), bell); b.position.set(1.8 + i * 0.95, 0.74, z); g.add(b); }
    } }
  { // Funkenschweif: viele kleine, nach hinten kleiner und blasser werdende Lichtpunkte (statt zweier gestreckter Leuchtflecken)
    const tm = glowTex();
    for (let i = 0; i < 16; i++) {
      const k = i / 15, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tm, color: i % 3 ? 0xffd27a : 0xfff1cf, transparent: true, opacity: 0.7 * (1 - k) ** 1.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(0.75 * (1 - k * 0.8)); sp.position.set(-1.6 - k * 7 + Math.sin(i * 12.9) * 0.3, 0.5 + Math.sin(i * 4.1) * 0.35 + k * 0.2, Math.sin(i * 7.7) * 0.45); g.add(sp);
    }
  }
  g.scale.setScalar(1.7);
  return g;
}

export function createWorld(canvas, opts) {
  const _v0 = new THREE.Vector3();
  const { date = '', special = {}, audio, onThing, onDoorClick, onFigureClick, onNearDoor, onModeChange, quotes = [], names = [], getHints = () => [] } = opts;
  const bubblesEl = document.getElementById('bubbles');
  const small = Math.min(innerWidth, innerHeight) < 700;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });   // gezeichnet wird in Zielpuffer des Composers (mit eigenem Tiefenpuffer); der Bildschirmpuffer braucht weder Tiefe noch Schablone
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2));
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());   // Handy hat den Grafikspeicher zurückgefordert: nach Rückkehr neu aufbauen
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  { const an = Math.min(4, renderer.capabilities.getMaxAnisotropy()); for (const t of [cobbleTex(), trodTex(), plankTex()]) t.anisotropy = an; }   // Pflaster und Wege wirken im flachen Blickwinkel (Augenhöhe!) sonst verwaschen
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HORIZON, 42, 115);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.25, 800);
  // Hochformat (Handy): vertikales Sichtfeld vergrößern, damit seitlich genug zu sehen ist (sonst füllt schon der Weihnachtsbaum alles)
  let baseFov = 50;
  // Handy: weiteres Blickfeld als Standard (wirkte sonst "nah und groß"); mit zwei Fingern lässt es sich zusammenziehen/aufziehen, die Wahl wird gemerkt
  const isTouch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches);
  let fovScale = isTouch ? 1.14 : 1; try { const sv = parseFloat(localStorage.getItem('fovScale')); if (sv >= 0.8 && sv <= 1.45) fovScale = sv; } catch { /* egal */ }
  function setFov(f) { baseFov = f; const ff = f * fovScale; let v = ff; if (camera.aspect < 1) v = Math.min(104, Math.max(ff, 2 * Math.atan(Math.tan(ff * (isTouch ? 1.3 : 1.15) * Math.PI / 360) / camera.aspect) * 180 / Math.PI)); camera.fov = v; camera.updateProjectionMatrix(); }
  camera.position.set(0, 30, 40);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 5; controls.maxDistance = 52;
  controls.maxPolarAngle = Math.PI / 2 - 0.06; controls.minPolarAngle = 0.15;
  controls.autoRotate = true; controls.autoRotateSpeed = 0.35; controls.panSpeed = 0.6;
  let idleTimer, tween = null;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idleTimer); tween = null; });
  controls.addEventListener('end', () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => { controls.autoRotate = true; }, 30000); });

  // Nachthimmel mit Farbverlauf
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x040820) }, mid: { value: new THREE.Color(0x14265a) }, hor: { value: new THREE.Color(HORIZON) }, glow: { value: new THREE.Color(0x6a4a8a) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top,mid,hor,glow; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(hor, mid, smoothstep(0.0,0.3,h)); c = mix(c, top, smoothstep(0.25,0.85,h)); c += glow*0.35*(1.0-smoothstep(0.0,0.18,abs(h-0.03))); gl_FragColor = vec4(c,1.0); }',
  }));
  scene.add(dome);

  // Sterne, Mond mit Schein
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) { const a = rng() * Math.PI * 2, e = 0.1 + rng() * 1.35, R = 380; starPos[i * 3] = Math.cos(a) * Math.cos(e) * R; starPos[i * 3 + 1] = Math.sin(e) * R; starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: hot(0xffffff, 1.6), size: 2.2, sizeAttenuation: false, fog: false, map: flakeTex(), transparent: true, depthWrite: false })));
  const [dY, dM, dD] = (date || new Date().toISOString().slice(0, 10)).split('-').map(Number);
  const synodic = 29.530588853, jd = Date.UTC(dY, dM - 1, dD, 20) / 86400000 + 2440587.5;
  const phase = (((jd - 2451550.1) / synodic) % 1 + 1) % 1;           // 0 = Neumond, 0.5 = Vollmond
  const PHASE_NAMES = ['Neumond', 'zunehmende Sichel', 'zunehmender Halbmond', 'zunehmender Mond', 'Vollmond', 'abnehmender Mond', 'abnehmender Halbmond', 'abnehmende Sichel'];
  const phaseName = PHASE_NAMES[Math.round(phase * 8) % 8];
  const moonTexture = canvasTex(256, (g, w) => {
    const R = w * 0.46, cx = w / 2, cy = w / 2, waxing = phase < 0.5, k = Math.cos(phase * 2 * Math.PI);   // k=1 neu, -1 voll
    g.fillStyle = '#2a3358'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();                                         // dunkle Scheibe (Erdlicht)
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.fillStyle = '#fff6dc';
    g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2, !waxing); g.fill();                                     // beleuchtete Halbscheibe
    g.fillStyle = k > 0 ? '#2a3358' : '#fff6dc'; g.beginPath(); g.ellipse(cx, cy, Math.abs(k) * R, R, 0, 0, 7); g.fill(); g.restore();   // Terminator
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(190,180,160,.28)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(cx + (Math.sin(i * 12.9) * 0.5) * R, cy + (Math.cos(i * 7.3) * 0.5) * R, 6 + (i % 3) * 5, 0, 7); g.fill(); }
  });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture, color: hot(0xffffff, 0.85), transparent: true, fog: false, depthWrite: false })); moon.scale.set(34, 34, 1);
  moon.position.set(-170, 150, -210); moon.userData.moon = true; scene.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xaab8ff, transparent: true, opacity: 0.22, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  moonGlow.scale.set(150, 150, 1); moonGlow.position.copy(moon.position); scene.add(moonGlow);

  // Funkelnde Sterne (zweite Lage), Wolken, Sternschnuppen
  const twPos = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) { const a = rng() * Math.PI * 2, e = 0.15 + rng() * 1.3, R = 372; twPos[i * 3] = Math.cos(a) * Math.cos(e) * R; twPos[i * 3 + 1] = Math.sin(e) * R; twPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R; }
  const twGeo = new THREE.BufferGeometry(); twGeo.setAttribute('position', new THREE.BufferAttribute(twPos, 3));
  const twinkle = new THREE.Points(twGeo, new THREE.PointsMaterial({ color: hot(0xdfeaff, 2.4), size: 3.4, sizeAttenuation: false, fog: false, map: flakeTex(), transparent: true, depthWrite: false })); scene.add(twinkle);
  const cloudTex = canvasTex(128, (g, s) => { for (let i = 0; i < 14; i++) { const x = 38 + rng() * 52, y = 46 + rng() * 36, r = 12 + rng() * 17, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); } });
  const clouds = [];
  for (let i = 0; i < 9; i++) { const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0x5b6aa8, transparent: true, opacity: 0.28 + rng() * 0.15, depthWrite: false, fog: false })); const a = rng() * 6.283, R = 300; c.position.set(Math.cos(a) * R, 70 + rng() * 70, Math.sin(a) * R); c.scale.set(150 + rng() * 120, 50 + rng() * 30, 1); c.userData = { a, R, y: c.position.y, sp: 0.004 + rng() * 0.006 }; scene.add(c); clouds.push(c); }
  const streakTex = canvasTex(64, (g, s) => { const gr = g.createLinearGradient(0, 0, s, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, s * 0.45, s, s * 0.1); });
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: hot(0xdfe9ff, 1.8) })); streak.visible = false; scene.add(streak);
  const shoot = { t: -1, next: 6, dir: new THREE.Vector3(), from: new THREE.Vector3() };

  // Herz und Widmung aus Sternen (Easter Egg: lange hinschauen)
  const d0 = new THREE.Vector3(0.42, 0.5, -0.76).normalize(), rightV = new THREE.Vector3().crossVectors(d0, new THREE.Vector3(0, 1, 0)).normalize(), upV = new THREE.Vector3().crossVectors(rightV, d0).normalize();
  const hearts = [];
  { const SC = 1.05, R = 360;
    for (let i = 0; i < 70; i++) { const a = (i / 70) * Math.PI * 2, x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); hearts.push([x * 2.0, y * 2.0 + 30]); }
    const name = String(special.name || 'Für dich'), cvs = document.createElement('canvas'); cvs.width = 640; cvs.height = 140; const cg = cvs.getContext('2d');
    cg.fillStyle = '#fff'; cg.font = 'bold 110px Georgia, serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText(name, 320, 72);
    const im = cg.getImageData(0, 0, 640, 140).data;
    for (let y = 0; y < 140; y += 7) for (let x = 0; x < 640; x += 7) if (im[(y * 640 + x) * 4 + 3] > 140) hearts.push([(x - 320) * 0.32, -(y - 70) * 0.32 - 28]);
    const arr = new Float32Array(hearts.length * 3);
    hearts.forEach(([x, y], i) => { const p = d0.clone().multiplyScalar(R).addScaledVector(rightV, x * SC).addScaledVector(upV, y * SC); arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    scene.add(new THREE.Points(hg, new THREE.PointsMaterial({ color: hot(0xffe2b0, 2.0), size: 4.6, sizeAttenuation: false, fog: false, map: flakeTex(), transparent: true, opacity: 0.85, depthWrite: false })));
  }

  // Nordlicht
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; uniform float t; void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x*0.025 + t*0.25)*18.0; p.y += sin(p.x*0.05 + t*0.4)*5.0*uv.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float t; void main(){ float yy = clamp(vUv.y,0.0,1.0); float v = smoothstep(0.0,0.18,yy)*pow(max(1.0-yy,0.0001),1.4); float b = 0.55+0.45*sin(vUv.x*38.0 + t*0.6 + sin(vUv.x*9.0 + t*0.8)*2.5); float e = smoothstep(0.0,0.12,vUv.x)*(1.0-smoothstep(0.88,1.0,vUv.x)); vec3 c = mix(vec3(0.15,1.0,0.55), vec3(0.45,0.3,1.0), yy); gl_FragColor = vec4(clamp(c*v*b*e*0.55, 0.0, 4.0), 1.0); }',
  });
  [[0, 95, -240, 0, 1], [240, 85, 20, -Math.PI / 2, 0.8], [-200, 90, 130, Math.PI / 2 + 0.6, 0.7]].forEach(([x, y, z, ry, sc]) => {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(320 * sc, 90, 80, 1), auroraMat); a.position.set(x, y, z); a.rotation.y = ry; scene.add(a);
  });

  // Licht
  scene.add(new THREE.HemisphereLight(0x8aa4f0, 0x3b3f66, 1.05));
  const moonLight = new THREE.DirectionalLight(0xc4d4ff, 1.25); moonLight.position.set(-25, 40, 15); scene.add(moonLight);

  // Boden mit leichter Körnung, Schneehügel, Glitzer
  const noise = canvasTex(256, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 2400; i++) { const v = 215 + Math.floor(rng() * 40); g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(rng() * s, rng() * s, 2, 2); } });
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.repeat.set(110, 110); noise.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());   // Schneeboden bleibt auch flach und weit entfernt scharf statt zu verwaschen
  // Boden als ungleichmäßiges Gitter: im ebenen Dorf (|x|,|z| < 30) grob, in der Hügelzone dicht (3 m, wie die Höhenfunktion es braucht), weit draußen im Dunst wieder grob.
  // Das spart gegenüber dem 200x200-Gitter rund 60.000 Dreiecke; die Gitterlinien in der Hügelzone liegen eng genug, dass Objekte auf heightAt() nicht schweben.
  const gAxis = []; for (let v = -220; v < -150; v += 10) gAxis.push(v); for (let v = -150; v < -30; v += 3) gAxis.push(v); for (let v = -30; v < 30; v += 12) gAxis.push(v); for (let v = 30; v < 150; v += 3) gAxis.push(v); for (let v = 150; v <= 220; v += 10) gAxis.push(v);
  const gg = (() => {
    const N = gAxis.length, pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = gAxis[i], z = gAxis[j]; pos[k * 3] = x; pos[k * 3 + 1] = heightAt(x, z); pos[k * 3 + 2] = z; uv[k * 2] = (x + 220) / 440; uv[k * 2 + 1] = 1 - (z + 220) / 440; }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  })();
  const ground = new THREE.Mesh(gg, lambert(0xdce6fa, { map: noise, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 })); scene.add(ground);   // Boden etwas nach hinten schieben: Wege, Eis und Spuren darüber flackern nicht mehr

  // Berge am Horizont (zwei Reihen, Silhouetten im Dunst)
  const mtn = new THREE.Group(); scene.add(mtn);
  [[215, 0x222b5a, 0x414f8c, 18, 0], [280, 0x2b366d, 0x56669f, 14, 0.2]].forEach(([R, col, cap, cnt, off]) => {
    for (let i = 0; i < cnt; i++) {
      const a = off + (i / cnt) * Math.PI * 2 + (rng() - 0.5) * 0.15, hgt = 30 + rng() * 40, rad = 28 + rng() * 26;
      const m = new THREE.Mesh(new THREE.ConeGeometry(rad, hgt, 6 + Math.floor(rng() * 3)), new THREE.MeshBasicMaterial({ color: col, fog: false }));
      m.position.set(Math.cos(a) * R, hgt / 2 - 4, Math.sin(a) * R); m.rotation.y = rng() * 6; mtn.add(m);
      const c = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.45, hgt * 0.42, 6), new THREE.MeshBasicMaterial({ color: cap, fog: false })); c.position.set(m.position.x, hgt * 0.8 - 4 + 0.2, m.position.z); c.rotation.y = m.rotation.y; mtn.add(c);
    }
  });
  mergeStatic(mtn);   // 64 Einzelkegel -> 1 Zeichenaufruf (Farben als Vertexfarben)
  const GL = 700, glPos = new Float32Array(GL * 3);
  for (let i = 0; i < GL; i++) { const a = rng() * 6.283, r = Math.sqrt(rng()) * 40; glPos[i * 3] = Math.cos(a) * r; glPos[i * 3 + 1] = 0.04; glPos[i * 3 + 2] = Math.sin(a) * r; }
  const glGeo = new THREE.BufferGeometry(); glGeo.setAttribute('position', new THREE.BufferAttribute(glPos, 3));
  const glitter = new THREE.Points(glGeo, new THREE.PointsMaterial({ color: hot(0xdfe9ff, 2.2), size: 0.1, transparent: true, opacity: 0.9, map: flakeTex(), depthWrite: false }));
  scene.add(glitter);

  // Weihnachtsbaum in der Mitte: groß, sechs gewellte Etagen mit Schnee auf den Zweigen, Girlanden, bunte Lichter, Kugeln, Baumrock, Geschenke
  const xmas = new THREE.Group();
  const TIERS = [[3.15, 2.5, 2.0], [2.75, 2.4, 3.15], [2.35, 2.3, 4.25], [1.95, 2.1, 5.3], [1.5, 1.9, 6.25], [1.05, 1.7, 7.05]];   // [Radius, Höhe, Mitte-y]
  const tierR = (ti, y) => { const [r, hh, ty] = TIERS[ti], v = (y - (ty - hh / 2)) / hh; return r * Math.pow(Math.max(0, 1 - v), 1.25); };   // Radius der Etage in Höhe y
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.72, 1.7, 10), lambert(0x6a4326)); trunk.position.y = 0.85; xmas.add(trunk);
  const gDark = new THREE.Color(0x0e4a36), gLight = new THREE.Color(0x35a066), gWhite = new THREE.Color(0xf2f7ff), cTmp = new THREE.Color();
  TIERS.forEach(([r, hh, y], ti) => {
    const pts = [[0, hh / 2], [r * 0.2, hh * 0.22], [r * 0.5, -hh * 0.12], [r * 0.82, -hh * 0.38], [r, -hh / 2 + 0.06], [r * 0.93, -hh / 2], [r * 0.6, -hh / 2 + 0.16], [0, -hh / 2 + 0.3]].reverse().map(([x, yy]) => new THREE.Vector2(x, yy));
    const tg = new THREE.LatheGeometry(pts, 72), tp = tg.attributes.position, L = 13 + (ti % 2);
    for (let i = 0; i < tp.count; i++) {
      const px = tp.getX(i), pz = tp.getZ(i), rr = Math.hypot(px, pz); if (rr < 0.01) continue;
      const ang = Math.atan2(pz, px), f = rr / r, lobe = Math.cos(ang * L + ti * 1.7), k = 1 + 0.1 * lobe * f, dy = -0.16 * Math.max(0, lobe) * f * f;   // Zweigspitzen hängen durch
      tp.setXYZ(i, px * k, tp.getY(i) + dy, pz * k);
    }
    tg.computeVertexNormals();
    const nr = tg.attributes.normal, colArr = new Float32Array(tp.count * 3);
    for (let i = 0; i < tp.count; i++) {
      const f = Math.min(1, Math.hypot(tp.getX(i), tp.getZ(i)) / r), ang = Math.atan2(tp.getZ(i), tp.getX(i)), lobe = 0.5 + 0.5 * Math.cos(ang * L + ti * 1.7), up = Math.max(0, nr.getY(i));
      cTmp.copy(gDark).lerp(gLight, Math.min(1, f * 1.15 + rng() * 0.1));
      cTmp.lerp(gWhite, Math.min(0.92, smooth(0.5, 1, f) * (0.25 + 0.75 * lobe) * 0.42 + up * up * smooth(0.25, 1, f) * 0.38));   // Schnee auf Zweigspitzen und Oberseiten
      colArr[i * 3] = cTmp.r; colArr[i * 3 + 1] = cTmp.g; colArr[i * 3 + 2] = cTmp.b;
    }
    tg.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    const c = new THREE.Mesh(tg, lambert(0xffffff, { vertexColors: true })); c.position.y = y; xmas.add(c);
  });
  { const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.0, 24), lambert(0xf4f8ff)); cap.position.y = 7.55; xmas.add(cap); }
  const star = new THREE.Mesh(starGeometry(0.85, 0.36, 0.3), new THREE.MeshBasicMaterial({ color: hot(0xffd84a, 1.5) })); star.position.y = 8.35; xmas.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd84a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); starGlow.scale.set(3.4, 3.4, 1); starGlow.position.y = 8.35; xmas.add(starGlow);

  // Girlanden: pro Etage ein durchhängendes Goldband mit bunten Lichtern darauf
  const treeBulbs = [], bulbData = [], garlandMat = new THREE.MeshBasicMaterial({ color: hot(0xffd27a, 1.0) });
  TIERS.forEach(([r, hh, ty], ti) => {
    const SW = 6 + ti % 2, base = ty - hh / 2 + hh * 0.2, pts = [], bulbs = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2, y = base + 0.1 - 0.3 * Math.abs(Math.sin((a * SW) / 2)), rad = tierR(ti, y) + 0.07;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true); xmas.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.045, 5, true), garlandMat));
    const nb = Math.round(r * 15);
    for (let i = 0; i < nb; i++) { const p = curve.getPointAt(i / nb); p.y -= 0.05; bulbData.push({ p, c: hot(BULB_COLORS[(i + ti) % 5], 1.25) }); }
  });
  treeBulbs.push(...instSet(xmas, new THREE.SphereGeometry(0.075, 8, 6), bulbData));
  // Kugeln am unteren Rand jeder Etage (ein Instanz-Mesh) + goldene Kappen
  const orns = [], ornCols = [0xe5484d, 0xffc83d, 0x4a8bff, 0xf1e4c6, 0xd96bff, 0x3fbf7f], ornData = [], capData = [];
  TIERS.forEach(([r, hh, ty], ti) => {
    const n = Math.round(r * 4.2);
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.6) / n) * Math.PI * 2, big = rng() < 0.25, rad = big ? 0.25 : 0.17, rr = r * (0.97 + rng() * 0.1);
      const p = new THREE.Vector3(Math.cos(a) * rr, ty - hh / 2 - 0.08 - rad, Math.sin(a) * rr);
      ornData.push({ p, s: rad / 0.17, c: hot(pick(ornCols), 0.95) }); capData.push({ p: p.clone().setY(p.y + rad + 0.02) });
    }
  });
  // glänzend und geschattet (Phong) statt flach (Basic): so wirken die Kugeln rund, mit Lichtreflex; mehr Segmente gegen kantige Silhouetten
  orns.push(...instSet(xmas, new THREE.SphereGeometry(0.17, 20, 14), ornData, new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 110, specular: 0xbfc8e0 })));
  instSet(xmas, new THREE.CylinderGeometry(0.035, 0.035, 0.07, 6), capData, lambert(0xd9b24a));
  // Baumrock + Schneehügel am Fuß
  { const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.15, 0.14, 48), lambert(0xb02a30)); skirt.position.y = 0.2; xmas.add(skirt);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.13, 8, 64), lambert(0xf6f3ea)); trim.rotation.x = Math.PI / 2; trim.position.y = 0.22; xmas.add(trim);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), lambert(0xf4f8ff)); mound.scale.set(3.9, 0.34, 3.9); mound.position.y = 0.03; xmas.add(mound); }
  const treeLight = new THREE.PointLight(0xffc27a, 55, 30, 2); treeLight.position.set(0, 4.5, 0); xmas.add(treeLight);
  xmas.scale.setScalar(1.22);
  scene.add(xmas);
  // Geschenke unter dem Baum
  const GIFTCOLS = [0xe5484d, 0x4a8bff, 0xffc83d, 0x3fbf7f, 0xd96bff, 0xff8a3d];
  [[0.2, 3.2, 0, 1], [0.9, 3.9, 1, 0.8], [1.6, 3.4, 2, 1.1], [2.3, 4.0, 3, 0.75], [3.0, 3.3, 4, 0.95], [3.8, 3.9, 5, 0.85], [4.5, 3.3, 0, 0.8], [5.2, 4.0, 1, 1.05], [5.8, 3.5, 2, 0.7]].forEach(([a, rd, ci, s], i) => {
    const c = GIFTCOLS[ci], g = new THREE.Group(); g.position.set(Math.cos(a) * rd, 0.12, Math.sin(a) * rd); g.rotation.y = i * 1.3;
    const bh = (0.5 + (i % 3) * 0.08) * s, bw = 0.65 * s, ribbon = lambert(i % 2 ? 0xffd25a : 0xf4f1e8), dark = new THREE.Color(c).multiplyScalar(0.85);
    g.add(box(bw, bh, bw, lambert(c), 0, bh / 2, 0)); g.add(box(bw * 1.06, 0.12 * s, bw * 1.06, lambert(dark.getHex()), 0, bh - 0.06 * s, 0));
    g.add(box(0.12 * s, bh + 0.01, bw * 1.08, ribbon, 0, bh / 2, 0)); g.add(box(bw * 1.08, bh + 0.01, 0.12 * s, ribbon, 0, bh / 2, 0));
    for (const k of [-1, 1]) { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.1 * s, 0.03 * s, 8, 16), ribbon); bow.position.set(k * 0.1 * s, bh + 0.08 * s, 0); bow.rotation.z = k * 0.9; g.add(bow); }
    g.add(box(0.08 * s, 0.08 * s, 0.08 * s, ribbon, 0, bh + 0.04 * s, 0)); mergeStatic(g); scene.add(g);
  });
  // Laternen im Rund: neben dem inneren Ringweg, nicht mitten auf dem Pflaster
  const lamps = [], lampSpots = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26, x = Math.cos(a) * 10.6, z = Math.sin(a) * 10.6;
    const L = buildLamp(); L.position.set(x, 0, z); L.rotation.y = -a + Math.PI; scene.add(L); lamps.push(L); lampSpots.push({ x, z });   // Arm zeigt zum Platz
  }

  // Häuser
  const houses = {};
  for (let n = 1; n <= 24; n++) { const h = buildHouse(n); h.position.copy(doorPosition(n)); h.lookAt(0, 0, 0); scene.add(h); houses[n] = h; }
  const houseObstacles = Object.values(houses).map((h) => h.position);

  // Schneewehen an den Hauswänden
  { const N = 24 * 14, drift = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), lambert(0xf4f8ff), N), o = new THREE.Object3D(); let k = 0;
    for (let n = 1; n <= 24; n++) {
      const h = houses[n], u = h.userData;
      for (let i = 0; i < 14; i++) {
        let lx, lz;
        if (i < 6) { lx = -u.w / 2 + (i / 5) * u.w; lz = -u.d / 2 - 0.12; }           // Rückwand
        else if (i < 10) { lx = (i % 2 ? 1 : -1) * (u.w / 2 + 0.12); lz = -u.d / 2 + ((i - 6) >> 1) * (u.d * 0.6) + 0.2; }    // Seiten
        else { lx = (i % 2 ? 1 : -1) * (u.w / 2 - 0.1); lz = u.d / 2 + 0.1 + (i - 10) * 0.02; }   // Vorderecken
        const sc = (i >= 10 ? 0.18 : 0.26) + rng() * 0.22; _v0.set(lx + (rng() - 0.5) * 0.3, sc * 0.2, lz).applyQuaternion(h.quaternion).add(h.position);
        o.position.copy(_v0); o.rotation.set(0, rng() * 6, 0); o.scale.set(sc * 1.4, sc * 0.55, sc * 1.1); o.updateMatrix(); drift.setMatrixAt(k++, o.matrix);
      }
    }
    drift.count = k; scene.add(drift); }

  // ---- Dorf-Charakter: Teich, Lagerfeuer, Marktstand, Dorfwege, Laternen, Felsen ----
  const keepClear = [];   // hier stehen keine Bäume
  const treeObs = [];     // Baum-Kollisionskreise (für den Spaziergang)
  const things = [];      // interaktive Dinge: { x, z, r, label, action }
  const extraBlockers = [];
  const trees = [];       // für das Wiegen im Wind
  const blockers = [];    // diese Kreise umgehen die Figuren
  // roadM > 0: Mindestabstand (m) zur Mitte der Ringwege (Weg-Halbbreite + Schwankung + Ausdehnung des Objekts); dann gewinnt bei gleicher Freiheit der Platz näher an der Mitte
  function findClearing(minR, maxR, avoid, roadM = 0) {
    let best = { clear: -1, score: -1e9 };
    for (let r = minR; r <= maxR; r += roadM ? 0.5 : 1) for (let a = 0; a < 6.283; a += 0.04) {
      if (roadM && ROADS.some((rr) => Math.abs(r - rr) < roadM)) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r; let c = Infinity;
      for (const hp of houseObstacles) c = Math.min(c, Math.hypot(hp.x - x, hp.z - z));
      for (const v of avoid) c = Math.min(c, Math.hypot(v.x - x, v.z - z) - v.r);
      const score = roadM ? Math.min(c, 9) - 0.08 * r : c;   // ab 9 m Freiraum zählt mehr Platz nicht mehr, nur noch die Nähe zur Dorfmitte
      if (score > best.score) best = { x, z, clear: c, score };
    }
    return best;
  }
  const ROADS = [8.6, 16.9, 27.0];
  ROADS.forEach((r) => scene.add(trodRing(r, r < 10 ? 2.4 : 2.8)));
  const pathAvoid = [];
  for (let n = 1; n <= 24; n++) {   // Hausweg: Tür → nächste Straße weiter innen; läuft an der Tür aus und geht in die Straße über
    const p = houses[n].position, r = Math.hypot(p.x, p.z), ux = -p.x / r, uz = -p.z / r, road = Math.max(...ROADS.filter((x) => x < r - 2)), a = Math.atan2(p.z, p.x);
    const r0 = r - (houses[n].userData.fz || 1.4) - 0.35, r1 = road + ringOff(road, a) + 0.4;
    if (r0 - r1 < 0.8) continue;
    scene.add(trodStrip(ux * -r0, uz * -r0, ux * -r1, uz * -r1, 1.5 + (n % 3) * 0.12, { fadeStart: 1.6, fadeEnd: 1.4 }));
    for (let q = r1; q <= r0; q += 1.2) pathAvoid.push({ x: ux * -q, z: uz * -q, r: 1.7 });   // Freihalte-Kreise entlang des Hauswegs (für Briefkasten, Wegweiser)
  }
  // Dorfplatz: Pflaster mit Schneeresten rund um den Baum
  { const plaza = new THREE.Mesh(new THREE.CircleGeometry(7.5, 80), new THREE.MeshLambertMaterial({ map: cobbleTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.045; scene.add(plaza);
  }

  // Zugefrorener Teich mit Schilf
  const pondFx = {};
  const pondSpot = findClearing(14, 44, [], 6.4);
  const pondRoad = Math.min(...ROADS.map((q) => Math.abs(Math.hypot(pondSpot.x, pondSpot.z) - q))), pondR = Math.max(3, Math.min(5.8, pondSpot.clear - 4.6, pondRoad - 2.9));   // Ufer endet vor dem Weg
  const pond = { x: pondSpot.x, z: pondSpot.z, r: pondR };
  {
    const S = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
    const base = mk(), bg = base.getContext('2d');
    const gr = bg.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, '#a9dcf5'); gr.addColorStop(0.7, '#86c3e6'); gr.addColorStop(1, '#d9eefb'); bg.fillStyle = gr; bg.fillRect(0, 0, S, S);
    bg.strokeStyle = 'rgba(255,255,255,.55)'; bg.lineCap = 'round';
    for (let i = 0; i < 16; i++) { let x = S / 2 + (rng() - 0.5) * 120, y = S / 2 + (rng() - 0.5) * 120, a = rng() * 6.283; bg.lineWidth = 1 + rng() * 1.6; bg.beginPath(); bg.moveTo(x, y); for (let k = 0; k < 9; k++) { a += (rng() - 0.5) * 0.9; x += Math.cos(a) * 24; y += Math.sin(a) * 24; bg.lineTo(x, y); } bg.stroke(); }
    for (let i = 0; i < 60; i++) { bg.fillStyle = 'rgba(255,255,255,' + (0.08 + rng() * 0.12) + ')'; bg.beginPath(); bg.arc(rng() * S, rng() * S, 4 + rng() * 22, 0, 7); bg.fill(); }
    const trail = mk(), tctx = trail.getContext('2d'), disp = mk(), dctx = disp.getContext('2d');
    const tex = new THREE.CanvasTexture(disp); tex.colorSpace = THREE.SRGBColorSpace; dctx.drawImage(base, 0, 0);
    Object.assign(pondFx, { S, base, trail, tctx, disp, dctx, tex, acc: 0, last: [] });
    const ice = new THREE.Mesh(new THREE.CircleGeometry(pondR, 72), new THREE.MeshPhongMaterial({ map: tex, color: 0xffffff, specular: 0xbfe6ff, shininess: 160, transparent: true, opacity: 0.97, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ice.rotation.x = -Math.PI / 2; ice.position.set(pond.x, 0.08, pond.z); scene.add(ice);
    const rim = softRing(pondR + 0.5, 2.6, 96); rim.material.color.set(0xffffff); rim.material.opacity = 0.95; rim.position.set(pond.x, 0.05, pond.z); scene.add(rim);
    const reedMat = lambert(0x8a7a55);
    for (let i = 0; i < 16; i++) {
      const a = rng() * 6.283, rr = pondR + 0.2 + rng() * 0.6;
      for (let k = 0; k < 3; k++) { const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.9 + rng() * 0.5, 4), reedMat); reed.position.set(pond.x + Math.cos(a) * rr + (rng() - 0.5) * 0.3, 0.5, pond.z + Math.sin(a) * rr + (rng() - 0.5) * 0.3); reed.rotation.z = (rng() - 0.5) * 0.3; scene.add(reed); }
    }
    blockers.push({ x: pond.x, z: pond.z, r: pondR + 0.5 }); keepClear.push({ x: pond.x, z: pond.z, r: pondR + 2.5 });
  }

  // Lagerfeuer mit Baumstamm-Bänken
  const fireSpot = findClearing(7.5, 44, [{ x: pond.x, z: pond.z, r: pondR + 1 }], 4.6);
  const fire = { x: fireSpot.x, z: fireSpot.z, flames: [], light: null, sparks: null };
  {
    const fg = new THREE.Group(); fg.position.set(fire.x, 0, fire.z); scene.add(fg);
    const logMat = lambert(0x5a3a22), stoneMat = lambert(0x7d86a0);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, s = new THREE.Mesh(new THREE.SphereGeometry(0.2 + rng() * 0.08, 6, 5), stoneMat); s.scale.y = 0.7; s.position.set(Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85); fg.add(s); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.0, 6), logMat); l.position.set(Math.cos(a) * 0.25, 0.3, Math.sin(a) * 0.25); l.rotation.z = Math.cos(a) * 0.8; l.rotation.x = -Math.sin(a) * 0.8; fg.add(l); }
    // Flammen: weiche, zueinander gekreuzte Flammenzungen (Teardrop-Textur) statt harter Kegel
    [[0, 0, 0.62, 1.7], [0.22, 0.1, 0.42, 1.2], [-0.2, 0.12, 0.44, 1.3], [0.06, -0.22, 0.38, 1.05], [-0.08, -0.18, 0.34, 0.9]].forEach(([fx, fz, w, h], i) => {
      const t = new THREE.Group(); t.position.set(fx, 0.42, fz);
      for (const ry of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map: flameTex(), transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.rotation.y = ry; t.add(m); }
      t.userData.base = { h, i }; fg.add(t); fire.flames.push(t);
    });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(3.2, 3.2, 1); glow.material.opacity = 0.3; glow.position.y = 1.0; fg.add(glow);
    fire.light = new THREE.PointLight(0xff8a3a, 15, 12, 2); fire.light.position.y = 1.3; fg.add(fire.light);
    const SP = 40, spPos = new Float32Array(SP * 3), spLife = new Float32Array(SP);
    for (let i = 0; i < SP; i++) spLife[i] = rng();
    const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    fire.sparks = { geo: spGeo, life: spLife, pos: spPos, n: SP };
    fg.add(new THREE.Points(spGeo, new THREE.PointsMaterial({ color: hot(0xffa040, 2.0), size: 0.13, map: flakeTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    for (let k = 0; k < 3; k++) {
      const a = 0.5 + k * 2.09, bench = new THREE.Group(); bench.position.set(Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7); bench.rotation.y = -a + Math.PI / 2;
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 8), logMat); seat.rotation.z = Math.PI / 2; seat.position.y = 0.22; bench.add(seat);
      const sn = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.3, 8), lambert(0xffffff)); sn.rotation.z = Math.PI / 2; sn.position.y = 0.4; sn.scale.set(1, 1, 0.8); bench.add(sn); fg.add(bench);
    }
    mergeStatic(fg);   // Steine, Scheite, Bänke zu wenigen Zeichenaufrufen (Flammen sind additiv und bleiben einzeln)
    blockers.push({ x: fire.x, z: fire.z, r: 1.1 }); keepClear.push({ x: fire.x, z: fire.z, r: 4.5 });
  }

  // Weihnachtsmarkt-Stand
  const stallSpot = findClearing(7.5, 44, [{ x: pond.x, z: pond.z, r: pondR + 1 }, { x: fire.x, z: fire.z, r: 6 }], 4.6);
  const stall = { x: stallSpot.x, z: stallSpot.z };
  {
    const sg = new THREE.Group(); sg.position.set(stall.x, 0, stall.z); sg.lookAt(0, 0, 0); scene.add(sg);
    const wood = lambert(0x6a4a2e);
    sg.add(box(2.6, 0.95, 1.0, wood, 0, 0.48, 0.2)); sg.add(box(2.7, 0.08, 1.1, lambert(0xd9c7a0), 0, 0.98, 0.2));
    for (const sx of [-1, 1]) { sg.add(box(0.1, 2.5, 0.1, wood, sx * 1.3, 1.25, -0.25)); sg.add(box(0.1, 2.3, 0.1, wood, sx * 1.3, 1.15, 0.7)); }
    sg.add(box(2.6, 2.2, 0.08, wood, 0, 1.15, -0.28));
    for (let i = 0; i < 9; i++) { const slat = box(0.3, 0.07, 1.6, lambert(i % 2 ? 0xffffff : 0xd43a3f), -1.2 + i * 0.3, 2.45 - 0.0, 0.25); slat.rotation.x = 0.32; sg.add(slat); }
    sg.add(box(2.8, 0.1, 1.7, lambert(0xffffff), 0, 2.72, 0.2).rotateX(0.32));
    for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: hot(BULB_COLORS[i % 5], 2.0) })); b.position.set(-1.3 + i * 0.236, 2.3 - Math.abs(Math.sin(i * 0.9)) * 0.08, 1.0); sg.add(b); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.38), new THREE.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 150; const g = c.getContext('2d'); g.fillStyle = '#5a3a22'; g.fillRect(0, 0, 512, 150); g.strokeStyle = '#d9b56a'; g.lineWidth = 6; g.strokeRect(5, 5, 502, 140); g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 62px Georgia, serif'; g.fillText('Glühwein ☕', 256, 52); g.font = '40px Georgia, serif'; g.fillText('& Plätzchen', 256, 112); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }));
    sign.position.set(0, 2.1, 1.0); sg.add(sign);   // hängt als flaches Schild an der Dachkante: Tresen und Ware bleiben sichtbar
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.17, 8), lambert(pick([0xd43a3f, 0xffffff, 0x4a8bff]))); c.position.set(-0.8 + i * 0.5, 1.1, 0.35); sg.add(c); }
    for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), lambert(0xc98a4a)); p.position.set(0.1 + i * 0.16, 1.06, 0.5); p.scale.y = 0.5; sg.add(p); }
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(6, 4, 1); gl.position.set(0, 1.4, 1.6); sg.add(gl);
    mergeStatic(sg);
    blockers.push({ x: stall.x, z: stall.z, r: 2.4 }); keepClear.push({ x: stall.x, z: stall.z, r: 4 });
  }

  // Verbindungswege zwischen den Häuserringen (nur dort, wo kein Haus, Teich, Feuer oder Stand im Weg ist)
  const spokeList = [];
  { const segClear = (a, r0, r1) => {
      let c = Infinity;
      for (let r = r0; r <= r1; r += 1) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        for (const hp of houseObstacles) c = Math.min(c, Math.hypot(hp.x - x, hp.z - z) - 2.2);
        c = Math.min(c, Math.hypot(pond.x - x, pond.z - z) - pondR - 2.0, Math.hypot(fire.x - x, fire.z - z) - 2.4, Math.hypot(stall.x - x, stall.z - z) - 3.2);
      }
      return c;
    };
    const angDiff = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
    const pick = (r0, r1, n) => {
      const cand = []; for (let a = 0; a < 6.283; a += 0.03) cand.push({ a, c: segClear(a, r0, r1) });
      cand.sort((p, q) => q.c - p.c); const out = [];
      for (const k of cand) { if (k.c < 0.6 || out.length >= n) break; if (out.every((o) => angDiff(o, k.a) > 1.1)) out.push(k.a); }
      return out;
    };
    for (const [r0, r1, n] of [[ROADS[0], ROADS[1], 4], [ROADS[1], ROADS[2], 5]]) {
      for (const a of pick(r0 + 0.5, r1 - 0.5, n)) {
        spokeList.push({ a, r0, r1 });
        scene.add(trodStrip(Math.cos(a) * (r0 + 0.3), Math.sin(a) * (r0 + 0.3), Math.cos(a) * (r1 - 0.3), Math.sin(a) * (r1 - 0.3), 2.0, { fadeStart: 1.5, fadeEnd: 1.5 }));
        for (let r = r0 + 1.5; r < r1; r += 2.5) keepClear.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: 1.7 });   // keine Bäume mitten auf dem Weg
      }
    } }

  // Fußspuren im Schnee entlang der Ring- und Verbindungswege (abwechselnd links/rechts, ein einziges Instanz-Mesh)
  { const prints = [], ok = (x, z) => !houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 2.6) && Math.hypot(pond.x - x, pond.z - z) > pondR + 1.2 && Math.hypot(fire.x - x, fire.z - z) > 2.2 && Math.hypot(stall.x - x, stall.z - z) > 2.8;
    ROADS.forEach((r) => { const n = Math.floor((2 * Math.PI * r) / 1.2); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, s = i % 2 ? 1 : -1, off = s * 0.3 + (rng() - 0.5) * 0.35, x = Math.cos(a) * (r + off), z = Math.sin(a) * (r + off); if (ok(x, z)) prints.push([x, z, Math.PI - a + (rng() - 0.5) * 0.3]); } });
    for (const sp of spokeList) { const len = sp.r1 - sp.r0, n = Math.floor(len / 1.2); for (let i = 0; i < n; i++) { const r = sp.r0 + (i + 0.5) * (len / n), s = i % 2 ? 1 : -1, ca = Math.cos(sp.a), sa = Math.sin(sp.a), off = s * 0.3 + (rng() - 0.5) * 0.3, x = ca * r - sa * off, z = sa * r + ca * off; if (ok(x, z)) prints.push([x, z, Math.atan2(-ca, -sa) + (rng() - 0.5) * 0.3]); } }
    const tex = canvasTex(64, (g, s) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s / 2, s * 0.36, s * 0.2, s * 0.3, 0, 0, 6.2832); g.fill(); g.beginPath(); g.ellipse(s / 2, s * 0.83, s * 0.15, s * 0.13, 0, 0, 6.2832); g.fill(); });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.46), new THREE.MeshBasicMaterial({ map: tex, color: 0x4a5a8a, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), prints.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
    prints.forEach(([x, z, yaw], i) => { o.position.set(x, 0.045, z); o.rotation.set(-Math.PI / 2, yaw, 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    scene.add(mesh); }

  // ---- Adventskranz (Kerzen nach echten Advents-Sonntagen), Wegweiser mit Countdown, Briefkasten für den Weihnachtsmann ----
  const advent = { candles: [], count: 0 }, sign = {};
  {
    const wspot = findClearing(4.4, 5.3, [{ x: fire.x, z: fire.z, r: 3 }]);
    const wg = new THREE.Group(); wg.position.set(wspot.x, 0, wspot.z); scene.add(wg);
    const wood = lambert(0x6a4326);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.85, 10), wood); stand.position.y = 0.43; wg.add(stand);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 20), lambert(0x8a5a2a)); top.position.y = 0.88; wg.add(top);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.15, 10, 30), lambert(0x1f6b45)); ring.rotation.x = Math.PI / 2; ring.position.y = 1.07; wg.add(ring);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), basic(i % 2 ? 0xe5484d : 0xd4a63a)); b.position.set(Math.cos(a) * 0.62, 1.2, Math.sin(a) * 0.62); wg.add(b); }
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 4), lambert(0xd43a3f)); bow.position.set(0, 1.15, 0.78); bow.rotation.x = Math.PI / 2; wg.add(bow);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + 0.4, cx = Math.cos(a) * 0.62, cz = Math.sin(a) * 0.62;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 10), lambert(i === 3 ? 0xf2e6d0 : 0xc93a3a)); c.position.set(cx, 1.42, cz); wg.add(c);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), new THREE.MeshBasicMaterial({ color: hot(0xffc040, 2.2) })); flame.position.set(cx, 1.76, cz); flame.visible = false; flame.userData.dyn = true; wg.add(flame);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(0.9, 0.9, 1); gl.position.set(cx, 1.76, cz); wg.add(gl);
      advent.candles.push({ flame, gl });
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa040, 0.9), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.05; wg.add(pool); advent.pool = pool;
    mergeStatic(wg);
    extraBlockers.push({ x: wspot.x, z: wspot.z, r: 1.1 }); keepClear.push({ x: wspot.x, z: wspot.z, r: 2.5 });
    things.push({ x: wspot.x, z: wspot.z, r: 2.6, label: '🕯️ Adventskranz ansehen', action: () => opts.onThing?.('advent', advent.count) });

    // Wegweiser mit Countdown
    const sspot = findClearing(10.8, 13.5, [{ x: wspot.x, z: wspot.z, r: 2.5 }, { x: fire.x, z: fire.z, r: 3.5 }, ...pathAvoid, ...lampSpots.map((l) => ({ x: l.x, z: l.z, r: 1.6 }))], 2.3);   // außen neben dem inneren Ringweg, nicht auf dem Pflaster
    const sg = new THREE.Group(); sg.position.set(sspot.x, 0, sspot.z); sg.lookAt(0, 0, 0); scene.add(sg);
    const dark = lambert(0x4a2c14), mid = lambert(0x6a4326), snowW = lambert(0xffffff);
    for (const k of [-1, 1]) {   // zwei kräftige Pfosten, das Brett hängt dazwischen
      for (let i = 0; i < 8; i++) sg.add(box(0.15, 0.3, 0.15, i % 2 ? lambert(0xf4efe6) : lambert(0xc6303a), k * 1.07, 0.15 + i * 0.3, 0));   // rot-weiß geringelt wie eine Zuckerstange
      sg.add(box(0.2, 0.06, 0.2, snowW, k * 1.07, 2.43, 0));
    }
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const faceMat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5 });   // Vorder- und Rückseite beschriftet; leicht selbstleuchtend, damit man es nachts lesen kann
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 0.07), [dark, dark, dark, dark, faceMat, faceMat]); board.position.set(0, 1.72, 0); sg.add(board);
    for (const y of [1.72 + 0.5, 1.72 - 0.5]) sg.add(box(2.0, 0.07, 0.11, dark, 0, y, 0));            // Rahmen oben/unten
    for (const k of [-1, 1]) sg.add(box(0.07, 1.07, 0.11, dark, k * 0.985, 1.72, 0));                 // Rahmen links/rechts
    sg.add(box(2.3, 0.1, 0.2, dark, 0, 2.36, 0)); sg.add(box(2.36, 0.08, 0.26, snowW, 0, 2.45, 0));   // Dachleiste mit Schnee
    for (const [nx, ny] of [[-0.9, 0.44], [0.9, 0.44], [-0.9, -0.44], [0.9, -0.44]]) for (const z of [0.045, -0.045]) { const nl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), lambert(0x1c1c22)); nl.position.set(nx, 1.72 + ny, z); sg.add(nl); }
    {   // Weihnachtsschmuck (von vorn wie von hinten)
      const greens = [lambert(0x1f6b45), lambert(0x2a7d52), lambert(0x17553a)], red = lambert(0xd43a3f), bulbCols = [0xff5a5a, 0xffd25a, 0x6ad0ff, 0x7dffa0, 0xffa0e0];
      const gGeo = new THREE.SphereGeometry(0.1, 7, 6), bGeo = new THREE.SphereGeometry(0.035, 6, 5), bellGeo = new THREE.SphereGeometry(0.045, 8, 6);
      const bowM = lambert(0xf0343c, { emissive: 0x5a0a10 }), bowDark = lambert(0xc01f2c, { emissive: 0x3a0508 }), loopGeo = new THREE.SphereGeometry(0.1, 12, 8), knotGeo = new THREE.SphereGeometry(0.06, 8, 6);
      const makeBow = (sc, tails) => {   // rote Schleife: zwei Schlaufen, Knoten, zwei Bänder; von beiden Seiten sichtbar
        const b = new THREE.Group();
        for (const k of [-1, 1]) { const lp = new THREE.Mesh(loopGeo, bowM); lp.position.set(k * 0.12, 0.02, 0); lp.scale.set(1.35, 1.0, 0.55); lp.rotation.z = k * 0.45; b.add(lp); const hi = new THREE.Mesh(loopGeo, bowDark); hi.position.set(k * 0.12, 0.02, 0); hi.scale.set(0.8, 0.55, 0.62); hi.rotation.z = k * 0.45; b.add(hi); }
        const kn = new THREE.Mesh(knotGeo, bowM); kn.scale.set(1, 1, 0.9); b.add(kn);
        if (tails) for (const k of [-1, 1]) { const t = box(0.06, 0.26, 0.025, bowM, k * 0.06, -0.15, 0); t.rotation.z = k * 0.22; b.add(t); }
        b.scale.setScalar(sc); return b;
      };
      let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // eigener Zufall: lässt den Zufallsstrom der Welt unberührt
      for (const side of [1, -1]) {
        const zz = side * 0.13;
        for (let i = 0; i <= 22; i++) {   // Girlande, in der Mitte durchhängend
          const t = i / 22, x = -1.16 + t * 2.32, y = 2.34 - Math.sin(t * Math.PI) * 0.06;
          for (let j = 0; j < 2; j++) { const m = new THREE.Mesh(gGeo, greens[(i + j) % 3]); m.position.set(x + (rnd() - 0.5) * 0.06, y + (rnd() - 0.5) * 0.07, zz + (rnd() - 0.5) * 0.08 * side); m.scale.set(1.15, 0.8, 1); sg.add(m); }
          if (i % 3 === 1) { const berry = new THREE.Mesh(bGeo, red); berry.position.set(x + 0.04, y - 0.06, zz + side * 0.07); sg.add(berry); }
          if (i % 2 === 0) { const bl = new THREE.Mesh(bGeo, new THREE.MeshBasicMaterial({ color: hot(bulbCols[(i / 2) % bulbCols.length], 1.5) })); bl.position.set(x, y - 0.075, zz + side * 0.05); sg.add(bl); }
        }
        for (const k of [-1, 1]) { const cb = makeBow(1.2, true); cb.position.set(k * 0.86, 2.1, side * 0.1); cb.rotation.z = -k * 0.65; sg.add(cb); }   // Schleifen schräg in den oberen Ecken des Bretts
        for (const k of [-1, 1]) { const bell = new THREE.Mesh(bellGeo, new THREE.MeshBasicMaterial({ color: hot(0xffd25a, 1.3) })); bell.position.set(k * 0.5, 2.3, zz + side * 0.07); sg.add(bell); }
      }
      // Stechpalme + Geschenke am Fuß, Schneehäubchen
      for (const k of [-1, 1]) { const mound = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 7), snowW); mound.position.set(k * 1.07, 0.02, 0); mound.scale.set(1.1, 0.4, 1.1); sg.add(mound); }
      for (const [gx, gz, gc, sz] of [[-1.5, 0.28, 0xc6303a, 0.3], [-1.28, 0.52, 0x2f7d5a, 0.22], [1.42, -0.3, 0x3a6fd4, 0.26]]) {
        sg.add(box(sz, sz * 0.9, sz, lambert(gc), gx, sz * 0.45, gz)); sg.add(box(sz * 1.04, sz * 0.14, sz * 0.2, lambert(0xffd25a), gx, sz * 0.5, gz)); sg.add(box(sz * 0.2, sz * 0.92, sz * 1.04, lambert(0xffd25a), gx, sz * 0.45, gz));
      }
      // warmer Schein: macht das Schild nachts gemütlich
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb04a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(4.2, 3.0, 1); glow.position.set(0, 1.8, 0.0); sg.add(glow);
    }
    mergeStatic(sg);   // ~180 Einzelteile (Girlande, Schleifen, Pfosten) -> wenige Zeichenaufrufe; das beschriftete Brett bleibt eigenes Mesh
    sign.cv = cv; sign.tex = tex; sign.days = null;
    extraBlockers.push({ x: sspot.x, z: sspot.z, r: 1.4 });
    things.push({ x: sspot.x, z: sspot.z, r: 3.0, label: '🪧 Wegweiser lesen', action: () => opts.onThing?.('sign', sign.days) });

    // Briefkasten an den Weihnachtsmann
    const mspot = findClearing(10.8, 13.5, [{ x: wspot.x, z: wspot.z, r: 2.5 }, { x: sspot.x, z: sspot.z, r: 2.4 }, { x: fire.x, z: fire.z, r: 3.5 }, ...pathAvoid, ...lampSpots.map((l) => ({ x: l.x, z: l.z, r: 1.6 }))], 2.3);
    const mg = new THREE.Group(); mg.position.set(mspot.x, 0, mspot.z); mg.lookAt(0, 0, 0); scene.add(mg);
    const mpost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 8), wood); mpost.position.y = 0.65; mg.add(mpost);
    mg.add(box(0.62, 0.5, 0.8, lambert(0xc4262e), 0, 1.5, 0)); mg.add(box(0.66, 0.08, 0.84, lambert(0xffffff), 0, 1.78, 0));
    mg.add(box(0.34, 0.05, 0.02, new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.4) }), 0, 1.58, 0.405));
    const flag = box(0.04, 0.3, 0.2, lambert(0xffd25a), 0.33, 1.7, -0.1); mg.add(flag);
    mergeStatic(mg);
    extraBlockers.push({ x: mspot.x, z: mspot.z, r: 0.5 });
    things.push({ x: mspot.x, z: mspot.z, r: 2.8, label: '✉️ Brief an den Weihnachtsmann einwerfen', action: () => opts.onThing?.('mailbox') });
  }
  function paintWood(g, W, H) {
    let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // eigener Zufall: verändert den Zufallsstrom der Welt nicht
    const planks = 4, ph = H / planks;
    for (let i = 0; i < planks; i++) {
      const y0 = i * ph, t = 0.9 + rnd() * 0.2;
      g.fillStyle = `rgb(${Math.round(140 * t)},${Math.round(92 * t)},${Math.round(48 * t)})`; g.fillRect(0, y0, W, ph);
      for (let k = 0; k < 16; k++) {   // Maserung
        const yy = y0 + 4 + rnd() * (ph - 8), amp = 1 + rnd() * 3, fr = 0.004 + rnd() * 0.008, ph0 = rnd() * 6;
        g.strokeStyle = `rgba(60,32,12,${0.12 + rnd() * 0.2})`; g.lineWidth = 1 + rnd() * 2; g.beginPath();
        for (let x = 0; x <= W; x += 16) { const y = yy + Math.sin(x * fr + ph0) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      }
      if (rnd() > 0.35) { const kx = 80 + rnd() * (W - 160), ky = y0 + ph * (0.3 + rnd() * 0.4); for (let r = 4; r >= 1; r--) { g.strokeStyle = `rgba(55,28,10,${0.55 - r * 0.08})`; g.lineWidth = 2; g.beginPath(); g.ellipse(kx, ky, r * 9, r * 4.5, 0, 0, 7); g.stroke(); } }
      g.fillStyle = 'rgba(30,14,4,0.75)'; g.fillRect(0, y0, W, 3);                 // Fuge zwischen den Brettern
      g.fillStyle = 'rgba(255,220,160,0.12)'; g.fillRect(0, y0 + 3, W, 2);         // helle Kante darunter
    }
  }
  function drawSign(days) {
    const g = sign.cv.getContext('2d'), W = 1024, H = 512; paintWood(g, W, H);
    const txt = (str, y, size, col, bold = true) => {
      g.textAlign = 'center'; g.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
      g.fillStyle = 'rgba(30,14,4,0.7)'; g.fillText(str, W / 2 + 4, y + 4);   // aufgemalt: dunkler Schatten, helle Farbe
      g.fillStyle = col; g.fillText(str, W / 2, y);
    };
    txt(days > 0 ? 'Noch' : (days === 0 ? 'Heute ist' : 'Frohe'), 138, 80, '#fbeccb');
    txt(days > 0 ? String(days) : '🎄', 320, 196, '#ffd25a');
    txt(days > 0 ? (days === 1 ? 'Tag bis Heiligabend' : 'Tage bis Heiligabend') : (days === 0 ? 'Heiligabend!' : 'Weihnachten!'), 442, 70, '#fbeccb', false);
    const star5 = (cx, cy, R, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.45 : R; i ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fill(); };
    const flake = (cx, cy, R) => { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(cx - Math.cos(a) * R, cy - Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); } };
    for (const x of [150, W - 150]) star5(x, 120, 26, '#ffd25a');
    flake(110, 330, 30); flake(W - 110, 330, 30); flake(190, 250, 14); flake(W - 190, 250, 14);
    g.strokeStyle = 'rgba(255,210,90,0.7)'; g.lineWidth = 4; g.beginPath(); g.moveTo(250, 372); g.lineTo(W - 250, 372); g.stroke();
    for (const x of [W / 2 - 270, W / 2 + 270]) star5(x, 372, 11, '#ffd25a');
    sign.tex.needsUpdate = true; sign.days = days;
  }
  function setCountdown(days) { if (days !== sign.days) drawSign(days); }   // Brett (1024x512) nur neu malen und hochladen, wenn sich die Zahl wirklich ändert
  function setAdvent(n) {
    advent.count = n;
    advent.candles.forEach((c, i) => { c.flame.visible = i < n; c.gl.material.opacity = i < n ? 0.85 : 0; });
    advent.pool.material.opacity = n ? 0.12 + n * 0.07 : 0;
  }
  drawSign(24);

  // ---- Iglu und Schneemann-Bauplatz ----
  const snowmanBuild = { stage: 0, parts: [], name: '' };
  const iglooPeek = { group: null, igl: null, update: null, front: null };   // Blick ins Iglu: Innenraum ist nur sichtbar, solange man hineinschaut
  {
    const avoid = () => [...blockers, ...extraBlockers].map((b) => ({ x: b.x, z: b.z, r: b.r + 2.2 }));
    const ig = findClearing(24, 46, avoid(), 6.6), igl = new THREE.Group(); igl.position.set(ig.x, 0, ig.z); igl.lookAt(0, 0, 0); scene.add(igl);
    const brick = canvasTex(256, (g, w) => { g.fillStyle = '#e8f1ff'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(120,150,200,.55)'; g.lineWidth = 3; for (let r = 0; r < 8; r++) { const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let c = 0; c < 8; c++) { const x = c * 32 + (r % 2 ? 16 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } });
    brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(3, 1);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 14, 0, 6.283, 0, Math.PI / 2), lambert(0xffffff, { map: brick })); igl.add(dome);
    const tun = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.7, 14, 1, true, Math.PI / 2, Math.PI), lambert(0xffffff, { map: brick, side: THREE.DoubleSide })); tun.rotation.set(0, 0, Math.PI / 2); tun.rotation.order = 'YXZ'; tun.position.set(0, 0, 2.2); tun.rotation.set(Math.PI / 2, 0, 0); igl.add(tun);
    const tcap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 8, 0, 6.283, 0, Math.PI / 2), lambert(0xffffff, { map: brick })); tcap.position.set(0, 0, 2.2); tcap.scale.set(1, 1, 1.0); igl.add(tcap);
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.62, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: hot(0xffb86a, 0.8) })); door.position.set(0, 0.02, 3.05); igl.add(door);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a50, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(4.2, 3.0, 1); glow.position.set(0, 0.6, 3.3); igl.add(glow);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa050, 0.7), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.05, 4.2); igl.add(pool);
    // ---- Innenraum: gemütliches Iglu (wird nur beim Hineinschauen sichtbar) ----
    {
      const I = new THREE.Group(); I.visible = false; igl.add(I); iglooPeek.igl = igl;
      const warm = canvasTex(256, (g, w) => { g.fillStyle = '#ffd9a8'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(150,90,50,.45)'; g.lineWidth = 3; for (let r = 0; r < 8; r++) { const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let c = 0; c < 8; c++) { const x = c * 32 + (r % 2 ? 16 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } });
      warm.wrapS = warm.wrapT = THREE.RepeatWrapping; warm.repeat.set(4, 2);
      const shellG = new THREE.SphereGeometry(2.2, 40, 20, 0, 6.283, 0, Math.PI / 2), sp0 = shellG.attributes.position, sc0 = new Float32Array(sp0.count * 3);
      for (let i = 0; i < sp0.count; i++) {
        const x = sp0.getX(i), y = sp0.getY(i), z = sp0.getZ(i), d = Math.hypot(x, y - 0.5, z + 1.55), k = 1 / (1 + (d / 1.5) * (d / 1.5)), b = (0.22 + 0.95 * k) * (1 - 0.5 * (y / 2.2));
        sc0[i * 3] = 1.0 * b; sc0[i * 3 + 1] = 0.74 * b; sc0[i * 3 + 2] = 0.46 * b;
      }
      shellG.setAttribute('color', new THREE.BufferAttribute(sc0, 3));
      I.add(new THREE.Mesh(shellG, new THREE.MeshBasicMaterial({ map: warm, vertexColors: true, side: THREE.BackSide })));   // Innenwand aus Eisblöcken, vom Ofen warm angeleuchtet
      const plankF = canvasTex(256, (g, w) => { for (let i = 0; i < 8; i++) { const t = 0.85 + ((i * 37) % 10) / 40; g.fillStyle = 'rgb(' + Math.round(160 * t) + ',' + Math.round(108 * t) + ',' + Math.round(62 * t) + ')'; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(40,22,8,.55)'; g.fillRect(0, i * 32, w, 2); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(70,40,15,.25)'; g.fillRect(((i * 53 + k * 71) % w), i * 32 + 6 + k * 4, 30 + k * 12, 1.5); } } });
      const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshLambertMaterial({ map: plankF, color: 0xd8b088 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; I.add(floor);
      const rugTex = canvasTex(256, (g, w) => { g.fillStyle = '#c9a98a'; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 7); g.fill(); g.fillStyle = '#f3e8d4'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 10, 0, 7); g.fill(); let sd = 3; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 900; i++) { const a = rn() * 6.283, r = Math.sqrt(rn()) * (w / 2 - 14); g.strokeStyle = rn() > 0.5 ? 'rgba(255,255,255,.55)' : 'rgba(170,140,110,.35)'; g.lineWidth = 2; g.beginPath(); const x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, d = rn() * 6.283; g.moveTo(x, y); g.lineTo(x + Math.cos(d) * 7, y + Math.sin(d) * 7); g.stroke(); } });
      const rug = new THREE.Mesh(new THREE.CircleGeometry(1.45, 48), new THREE.MeshLambertMaterial({ map: rugTex, color: 0xffd9a8 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.035, -0.15); I.add(rug);
      // Gemütliches Sofa mit Karodecke und Kissen; der Hase kuschelt darauf
      const tartan = canvasTex(128, (g, w) => { g.fillStyle = '#b0302f'; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(20,70,45,.75)'; for (const p of [18, 82]) { g.fillRect(p, 0, 20, w); g.fillRect(0, p, w, 20); } g.fillStyle = 'rgba(245,235,210,.7)'; for (const p of [58, 122]) { g.fillRect(p, 0, 3, w); g.fillRect(0, p, w, 3); } g.fillStyle = 'rgba(20,20,30,.35)'; g.fillRect(48, 0, 6, w); g.fillRect(0, 48, w, 6); });
      const sofa = new THREE.Group(); sofa.position.set(1.12, 0, -0.95); sofa.rotation.y = -1.76; I.add(sofa);   // steht an der rechten Wand und schaut zum Ofen (L-förmige Anordnung statt alles in einer Reihe)
      const fab = lambert(0xd9c3a0), fabD = lambert(0xc6ac86);
      sofa.add(box(1.15, 0.2, 0.64, lambert(0x6a4a30), 0, 0.12, 0)); sofa.add(box(1.0, 0.15, 0.5, fab, 0, 0.29, 0.04)); sofa.add(box(1.15, 0.42, 0.14, fabD, 0, 0.46, -0.28));
      for (const sx of [-1, 1]) sofa.add(box(0.14, 0.3, 0.62, fabD, sx * 0.56, 0.33, 0));
      const th = box(0.66, 0.03, 0.5, new THREE.MeshLambertMaterial({ map: tartan }), 0.18, 0.375, 0.06); th.rotation.y = -0.08; sofa.add(th);
      const thf = box(0.6, 0.3, 0.03, new THREE.MeshLambertMaterial({ map: tartan }), 0.2, 0.22, 0.32); thf.rotation.x = -0.12; sofa.add(thf);
      for (const [px, pc, pr] of [[-0.42, 0xc23b3b, 0.25], [-0.2, 0xf3ead6, -0.2], [0.42, 0x2f7a5a, -0.3]]) { const pl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), lambert(pc)); pl.scale.set(1.15, 0.9, 0.5); pl.position.set(px, 0.54, -0.16); pl.rotation.z = pr; sofa.add(pl); }
      if (hasModel('rabbit')) { const rb = buildRabbit(); rb.position.set(-0.22, 0.38, 0.06); rb.rotation.y = 0.3; rb.scale.setScalar(0.9); if (rb.userData.parts && rb.userData.parts.head) rb.userData.parts.head.rotation.x = 0.5; rb.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshLambertMaterial) { o.material = o.material.clone(); o.material.vertexColors = false; o.material.color.set(o.material.name === 'nose' ? 0xe9a9a9 : 0xfff1de); o.material.needsUpdate = true; } }); sofa.add(rb); }   // hell und flauschig statt grau
      // Tisch aus Baumstumpf: zwei Becher Kakao mit Sahne, Plätzchen
      const tab = new THREE.Group(); tab.position.set(0.12, 0, -0.95); I.add(tab);
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.42, 14), lambert(0x7a5230)); stump.position.y = 0.21; tab.add(stump);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14), lambert(0xb58a52)); top.position.y = 0.44; tab.add(top);
      const steam = [];
      for (const [mx, mz] of [[-0.1, 0.05], [0.14, -0.08]]) {
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.12, 12), lambert(0xf3ead6)); mug.position.set(mx, 0.52, mz); tab.add(mug);
        const co = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.01, 12), lambert(0x5a3320)); co.position.set(mx, 0.575, mz); tab.add(co);
        const cr = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), lambert(0xffffff)); cr.scale.y = 0.6; cr.position.set(mx, 0.6, mz); tab.add(cr);
        for (let k = 0; k < 3; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); sp.userData = { x: mx, z: mz, ph: k / 3 }; tab.add(sp); steam.push(sp); }
      }
      for (let k = 0; k < 4; k++) { const ck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 10), lambert(k % 2 ? 0xc98a4a : 0xe0b070)); ck.position.set(-0.12 + k * 0.09, 0.465 + (k > 2 ? 0.014 : 0), 0.2 - (k % 2) * 0.05); tab.add(ck); }
      // Mini-Tannenbaum mit Lichtern und Stern, Geschenke daneben
      const tr = new THREE.Group(); tr.position.set(-1.55, 0, -0.35); tr.scale.setScalar(0.88); I.add(tr);
      const trunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 8), lambert(0x6a4326)); trunk2.position.y = 0.1; tr.add(trunk2);
      [[0.36, 0.5, 0.38], [0.28, 0.42, 0.68], [0.19, 0.36, 0.95]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), lambert(0x2a7a52)); c.position.y = y; tr.add(c); const sn = new THREE.Mesh(new THREE.ConeGeometry(r * 0.7, h * 0.4, 12), lambert(0xffffff)); sn.position.y = y + h * 0.28; tr.add(sn); });
      const tstar = new THREE.Mesh(starGeometry(0.1, 0.045, 0.05), new THREE.MeshBasicMaterial({ color: hot(0xffd24a, 1.8) })); tstar.position.y = 1.2; tr.add(tstar);
      const tl = []; for (let k = 0; k < 9; k++) { const a = k * 2.4, y = 0.4 + (k / 9) * 0.6, r = 0.32 * (1 - (y - 0.3) / 1.0) + 0.04; const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: hot(BULB_COLORS[k % 5], 2.0) })); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); tr.add(b); tl.push(b); }
      for (const [gx, gz, gc, sz] of [[-1.2, 0.32, 0xc23b3b, 0.22], [-1.0, 0.58, 0x3a6fd4, 0.17], [-1.72, 0.48, 0x2f9e66, 0.2]]) { const g1 = box(sz, sz * 0.9, sz, lambert(gc), gx, sz * 0.45, gz); g1.rotation.y = gx * 2; I.add(g1); const g2 = box(sz * 1.02, sz * 0.14, sz * 0.2, lambert(0xffd25a), gx, sz * 0.5, gz); g2.rotation.y = gx * 2; I.add(g2); }
      // Kleiner Holzofen an der Rückwand: Eisenkorpus, glühende Klappe, Ofenrohr durchs Dach, Kessel, Holzstapel
      const hearth = new THREE.Group(); hearth.position.set(-0.92, 0, -1.3); hearth.rotation.y = 0.75; I.add(hearth);
      const st = new THREE.Group(); hearth.add(st);
      const iron = lambert(0x2b2b33), ironL = lambert(0x3d3d48);
      for (const [lx, lz] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) st.add(box(0.06, 0.16, 0.06, iron, lx, 0.08, lz));
      st.add(box(0.56, 0.5, 0.42, iron, 0, 0.41, 0)); st.add(box(0.62, 0.05, 0.48, ironL, 0, 0.69, 0)); st.add(box(0.6, 0.04, 0.46, ironL, 0, 0.17, 0));
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.24), new THREE.MeshBasicMaterial({ color: hot(0xff8a2a, 1.9) })); door.position.set(0, 0.42, 0.215); st.add(door);
      for (const bx of [-0.1, 0, 0.1]) st.add(box(0.018, 0.25, 0.02, iron, bx, 0.42, 0.222));
      st.add(box(0.34, 0.02, 0.02, iron, 0, 0.42, 0.224)); st.add(box(0.04, 0.05, 0.03, lambert(0xc9a24a), 0.22, 0.48, 0.215));
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 12), iron); pipe.position.set(0, 1.12, -0.05); st.add(pipe); st.add(box(0.2, 0.04, 0.2, ironL, 0, 1.0, -0.05).translateY(0));
      const kettle = new THREE.Group(); kettle.position.set(-0.13, 0.72, 0.02); st.add(kettle);
      const kb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), lambert(0x8a8f9c)); kb.scale.y = 0.85; kb.position.y = 0.09; kettle.add(kb);
      const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.08, 10), lambert(0x8a8f9c)); kn.position.y = 0.2; kettle.add(kn);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.12, 6), lambert(0x8a8f9c)); sp.position.set(0.12, 0.13, 0); sp.rotation.z = -0.8; kettle.add(sp);
      const hd = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 12, Math.PI), lambert(0x2b2b33)); hd.position.y = 0.17; kettle.add(hd);
      for (let k = 0; k < 3; k++) { const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); sm.userData = { x: -0.13 + 0.12 * 0.9, z: 0.02, ph: k / 3 + 0.1, y0: 0.9 }; st.add(sm); steam.push(sm); }
      const fglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); fglow.scale.set(1.6, 1.3, 1); fglow.position.set(0, 0.42, 0.45); st.add(fglow);
      const fpool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.0), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xff8a3a, 0.9), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); fpool.rotation.x = -Math.PI / 2; fpool.position.set(0, 0.05, 0.55); st.add(fpool);
      const wood = new THREE.Group(); wood.position.set(0.66, 0, -0.05); hearth.add(wood);
      [[0, 0.07, 3], [0.15, 0.07, 3], [-0.15, 0.07, 3], [0.075, 0.2, 2], [-0.075, 0.2, 2], [0, 0.32, 1]].forEach(([lx, ly, n], i) => { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 8), lambert(i % 2 ? 0x8a5a33 : 0x7a4f2c)); lg.rotation.z = Math.PI / 2; lg.position.set(0, ly, lx * 1.6); wood.add(lg); const en = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), lambert(0xe0c08a)); en.rotation.y = Math.PI / 2; en.position.set(0.212, ly, lx * 1.6); wood.add(en); });
      // Bord hinter dem Ofenrohr: Strümpfe, Kerzen im Glas, Tannengirlande mit warmen Lichtern
      const HS = new THREE.Group(); HS.position.set(0, 0, 1.55); hearth.add(HS);
      const shelf = box(1.1, 0.07, 0.2, lambert(0x7a5230), 0, 1.02, -1.74); HS.add(shelf);
      const sock = (x, c) => { const g = new THREE.Group(); g.position.set(x, 0.98, -1.6); const cc = lambert(c); g.add(box(0.11, 0.24, 0.04, cc, 0, -0.12, 0)); g.add(box(0.17, 0.08, 0.04, cc, 0.03, -0.26, 0)); g.add(box(0.14, 0.05, 0.05, lambert(0xfaf5ea), 0, -0.01, 0)); HS.add(g); };
      sock(-0.44, 0xc23b3b); sock(-0.27, 0x2f7a5a); sock(0.27, 0xc23b3b); sock(0.44, 0x2f7a5a);
      const cglow = [];
      for (const cx of [-0.42, 0.2, 0.42]) {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), new THREE.MeshBasicMaterial({ color: 0xf5d7a0, transparent: true, opacity: 0.45 })); jar.position.set(cx, 1.1, -1.74); HS.add(jar);
        const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 8), lambert(0xfaf5ea)); cd.position.set(cx, 1.09, -1.74); HS.add(cd);
        const fm = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), new THREE.MeshBasicMaterial({ color: hot(0xffc040, 2.2) })); fm.scale.y = 1.6; fm.position.set(cx, 1.17, -1.74); HS.add(fm);
        const cg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb040, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); cg.scale.set(0.5, 0.5, 1); cg.position.set(cx, 1.17, -1.72); HS.add(cg); cglow.push(cg);
      }
      for (let i = 0; i < 16; i++) { const x = -0.5 + i * 0.067; const gp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), lambert(i % 3 ? 0x2a7a52 : 0x1f6b45)); gp.scale.set(1.2, 0.9, 1); gp.position.set(x, 1.09, -1.64 + Math.sin(i) * 0.01); HS.add(gp);
        if (i % 3 === 1) { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), new THREE.MeshBasicMaterial({ color: hot(0xffd890, 2.0) })); bl.position.set(x, 1.13, -1.58); HS.add(bl); }
        if (i % 4 === 2) { const bb = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), basic(0xe5484d)); bb.position.set(x + 0.03, 1.07, -1.58); HS.add(bb); } }
      // Bilderrahmen an der Wand, gestrickter Pouf am Ofen, Bücherstapel am Sofa
      const frame = (a, e, draw) => { const R = 2.12, g = new THREE.Group(); g.position.set(R * Math.cos(e) * Math.sin(a), R * Math.sin(e), -R * Math.cos(e) * Math.cos(a)); g.lookAt(0, g.position.y, 0.2); I.add(g);   // nur drehen, nicht kippen: Bilder hängen gerade
        g.add(box(0.46, 0.36, 0.04, lambert(0x6a4326), 0, 0, 0)); const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.28), new THREE.MeshBasicMaterial({ map: canvasTex(128, draw), color: hot(0xffe2c0, 0.95) })); pic.position.z = 0.025; g.add(pic); };
      frame(0.84, 0.62, (g, w) => { g.fillStyle = '#1d2a5c'; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; for (let i = 0; i < 14; i++) g.fillRect((i * 37) % w, (i * 53) % 70, 2, 2); g.fillStyle = '#f4f1e8'; g.fillRect(0, 96, w, 40); g.fillStyle = '#2a7a52'; g.beginPath(); g.moveTo(64, 30); g.lineTo(84, 100); g.lineTo(44, 100); g.fill(); g.fillStyle = '#c28a50'; g.fillRect(96, 78, 22, 22); g.fillStyle = '#ffd25a'; g.fillRect(103, 86, 6, 6); });
      frame(0.15, 0.62, (g, w) => { g.fillStyle = '#f3e3c4'; g.fillRect(0, 0, w, w); g.fillStyle = '#c23b3b'; g.font = 'bold 84px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('\u2665', w / 2, 52); g.fillStyle = '#6a4326'; g.font = 'bold 22px Georgia, serif'; g.fillText('Zuhause', w / 2, 104); });
      frame(-1.45, 0.95, (g, w) => { g.fillStyle = '#e8d6b0'; g.fillRect(0, 0, w, w); g.fillStyle = '#2a7a52'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(30 + i * 17, 70 - Math.abs(i - 2) * 8, 6, 22, (i - 2) * 0.4, 0, 7); g.fill(); } g.fillStyle = '#c23b3b'; for (const [x, y] of [[44, 78], [70, 80], [58, 70]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } });
      const pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.26, 16), new THREE.MeshLambertMaterial({ map: canvasTex(64, (g, w) => { g.fillStyle = '#e9dcc4'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(150,110,80,.6)'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 8 + 4, 0); g.lineTo(i * 8 + 4, w); g.stroke(); } }), color: 0xfff0d8 })); pouf.position.set(-0.45, 0.15, -0.65); I.add(pouf);
      const bk = [[0xc23b3b, 0.3, 0.05], [0x2f7a5a, 0.26, 0.05], [0xe5b040, 0.22, 0.045]]; let by = 0.04; bk.forEach(([c, w2, h2], i) => { const bb = box(w2, h2, 0.2, lambert(c), 0.55, by + h2 / 2, -1.62 + i * 0.01); bb.rotation.y = 0.3 + i * 0.25; I.add(bb); by += h2; });
      const lan = new THREE.Group(); lan.position.set(0, 1.55, -0.2); I.add(lan);
      const chain2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 5), lambert(0x2a2a33)); chain2.position.y = 0.5; lan.add(chain2);
      lan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.2, 8), new THREE.MeshBasicMaterial({ color: hot(0xffc870, 1.9) })));
      const lcap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.08, 8), lambert(0x2a2a33)); lcap.position.y = 0.14; lan.add(lcap);
      const lglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); lglow.scale.set(2.2, 2.2, 1); lan.add(lglow);
      const gl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a50, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); gl2.scale.set(4.5, 3, 1); gl2.position.set(0.5, 0.5, -0.4); I.add(gl2);
      I.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshLambertMaterial) { o.material = o.material.clone(); o.material.emissive.set(0x70431f); } });
      iglooPeek.group = I;
      iglooPeek.update = (t) => {
        cglow.forEach((c, i) => { c.material.opacity = 0.62 + Math.sin(t * 9 + i * 2) * 0.1 + Math.sin(t * 21 + i) * 0.06; });
        const fk = 1 + Math.sin(t * 11) * 0.1 + Math.sin(t * 29) * 0.06; fglow.material.opacity = 0.7 * fk; fpool.material.opacity = 0.5 * fk; door.material.color.copy(hot(0xff8a2a, 1.7 + (fk - 1) * 3));
        lglow.material.opacity = 0.7 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.05; lan.rotation.z = Math.sin(t * 0.8) * 0.03;
        tl.forEach((b, i) => b.scale.setScalar(0.8 + 0.4 * Math.sin(t * 4 + i))); tstar.rotation.y = t;
        for (const sp of steam) { const ph = (t * 0.35 + sp.userData.ph) % 1; sp.position.set(sp.userData.x + Math.sin(t * 2 + ph * 6) * 0.015, (sp.userData.y0 || 0.64) + ph * 0.35, sp.userData.z); sp.scale.setScalar(0.07 + ph * 0.13); sp.material.opacity = (1 - ph) * 0.45; }
      };
    }
    extraBlockers.push({ x: ig.x, z: ig.z, r: 2.5 }); keepClear.push({ x: ig.x, z: ig.z, r: 5.2 });
    const frontX = ig.x + igl.getWorldDirection(new THREE.Vector3()).x * 4.3, frontZ = ig.z + igl.getWorldDirection(new THREE.Vector3()).z * 4.3;
    iglooPeek.front = { x: frontX, z: frontZ };
    things.push({ x: frontX, z: frontZ, r: 3.2, label: '🏠 In das Iglu schauen', action: () => startPeek() });

    // Bauplatz: drei Schneebälle, Hut, Schal, Karotte
    const bs = findClearing(12, 40, avoid().concat([{ x: ig.x, z: ig.z, r: 7 }]), 3.4), bg = new THREE.Group(); bg.position.set(bs.x, heightAt(bs.x, bs.z), bs.z); scene.add(bg);
    const sm = lambert(0xffffff);
    const mk = (r, y) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), sm); m.position.y = y; m.scale.setScalar(0.001); bg.add(m); return m; };
    const b1 = mk(0.62, 0.6), b2 = mk(0.45, 1.5), b3 = mk(0.32, 2.1);
    const hat = new THREE.Group(); hat.position.y = 2.38; hat.visible = false; hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12), lambert(0x1c1c24))); const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 14), lambert(0x1c1c24)); hb.position.y = -0.15; hat.add(hb); bg.add(hat);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6), lambert(0xff7a1a)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.1, 0.4); nose.visible = false; bg.add(nose);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 16), lambert(0xe5484d)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.85; scarf.visible = false; bg.add(scarf);
    const eyes = [-1, 1].map((k) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), basic(0x111111)); e.position.set(k * 0.11, 2.18, 0.29); e.visible = false; bg.add(e); return e; });
    // Material liegt bereit: Schlitten mit Hut, Schal und Karotte
    const kit = new THREE.Group(); kit.position.set(1.4, 0, 0.3); bg.add(kit);
    kit.add(box(0.9, 0.06, 0.45, lambert(0x8a5a2a), 0, 0.12, 0)); const khat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 10), lambert(0x1c1c24)); khat.position.set(-0.2, 0.25, 0); kit.add(khat);
    const kscarf = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 12), lambert(0xe5484d)); kscarf.rotation.x = Math.PI / 2; kscarf.position.set(0.1, 0.18, 0); kit.add(kscarf);
    const kn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 6), lambert(0xff7a1a)); kn.rotation.z = Math.PI / 2; kn.position.set(0.3, 0.17, 0.1); kit.add(kn);
    for (const [r, x, z] of [[0.3, -0.8, 0.5], [0.22, -1.2, -0.2]]) { const pile = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), sm); pile.position.set(x, r * 0.7, z); pile.scale.y = 0.8; bg.add(pile); }
    snowmanBuild.parts = [b1, b2, b3, hat, nose, scarf, ...eyes]; snowmanBuild.kit = kit; snowmanBuild.group = bg;
    extraBlockers.push({ x: bs.x, z: bs.z, r: 0.9 }); keepClear.push({ x: bs.x, z: bs.z, r: 3.5 });
    const snowThing = { x: bs.x, z: bs.z, r: 3.4, label: '⛄ Schneemann bauen', action: () => buildSnowmanStep() };
    things.push(snowThing); snowmanBuild.thing = snowThing;
    snowmanBuild.at = { x: bs.x, z: bs.z }; snowmanBuild.ig = { x: ig.x, z: ig.z };
  }
  function setSnowmanStage(n, instant) {
    snowmanBuild.stage = n; const P = snowmanBuild.parts;
    [P[0], P[1], P[2]].forEach((m, i) => { m.userData.grow = i < n ? 1 : 0; if (instant) m.scale.setScalar(i < n ? 1 : 0.001); });
    const done = n >= 3; P.slice(3).forEach((m) => { m.visible = done; }); snowmanBuild.kit.visible = !done;
    snowmanBuild.thing.label = done ? '⛄ Schneemann streicheln' : '⛄ Schneemann bauen (' + n + '/3)';
    try { localStorage.setItem('snowman', String(n)); } catch { /* egal */ }
  }
  function buildSnowmanStep() {
    if (snowmanBuild.stage >= 3) { opts.onThing?.('snowman-done', snowmanBuild.name); puff(new THREE.Vector3(snowmanBuild.at.x, 2.0, snowmanBuild.at.z), 6); return; }
    setSnowmanStage(snowmanBuild.stage + 1); puff(new THREE.Vector3(snowmanBuild.at.x, 1 + snowmanBuild.stage * 0.5, snowmanBuild.at.z), 10); audio?.step?.(0.6);
    if (snowmanBuild.stage === 3) snowmanBuild.name = pick(['Olaf', 'Frosti', 'Schneeflöckchen', 'Herr Eisbein', 'Karotte']);
    opts.onThing?.('snowman-step', { stage: snowmanBuild.stage, name: snowmanBuild.stage === 3 ? snowmanBuild.name : null });
    if (snowmanBuild.stage === 3) opts.onThing?.('snowman-ready', snowmanBuild.name);
  }
  { let st = 0; try { st = Number(localStorage.getItem('snowman') || 0); } catch { /* egal */ } const srv = opts.progress?.snowman; snowmanBuild.name = srv?.name || 'Frosti'; setSnowmanStage(Math.min(3, Math.max(st, srv?.stage || 0)), true); }

  // Laternen entlang der Dorfwege
  {
    [[ROADS[1], 17], [ROADS[2], 24]].forEach(([r, cnt]) => {
      for (let i = 0; i < cnt; i++) {
        const a = ((i + 0.5) / cnt) * 6.283, x = Math.cos(a) * (r + 1.9), z = Math.sin(a) * (r + 1.9);
        if (houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 3.9) || blockers.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 1.2) || keepClear.some((c) => c.r > 2 && Math.hypot(c.x - x, c.z - z) < c.r)) continue;   // nicht neben Feuer, Stand, Teich, Iglu
        const L = buildLamp(); L.position.set(x, 0, z); L.rotation.y = -a + Math.PI / 2 + (i % 2 ? Math.PI : 0); scene.add(L); lamps.push(L); lampSpots.push({ x, z });   // Arm über den Weg
      }
    });
  }

  // Lichterketten, die von Laterne zu Laterne durchhängen
  const strings = { mesh: null, n: 0, cols: [] };
  {
    const pairs = [], P = lampSpots.map((l) => ({ ...l, r: Math.hypot(l.x, l.z) }));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z); if (d > 3.5 && d < 11.2 && Math.abs(P[i].r - P[j].r) < 0.9) pairs.push([P[i], P[j]]); }
    const B = 10, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), pairs.length * B), o = new THREE.Object3D(), wire = [];
    let k = 0;
    pairs.forEach(([a, b]) => {
      let prev = null;
      for (let i = 0; i <= B; i++) {
        const t = i / B, y = 2.38 - Math.sin(t * Math.PI) * (0.1 + 0.012 * Math.hypot(a.x - b.x, a.z - b.z)), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        if (prev) wire.push(prev[0], prev[1], prev[2], x, y, z); prev = [x, y, z];
        if (i > 0 && i < B + 0 && k < pairs.length * B) { o.position.set(x, y - 0.06, z); o.updateMatrix(); bulbs.setMatrixAt(k, o.matrix); strings.cols.push(pick(BULB_COLORS)); bulbs.setColorAt(k, hot(strings.cols[k], 1.05)); k++; }
      }
    });
    bulbs.count = k; strings.mesh = bulbs; strings.n = k; scene.add(bulbs);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x14161f })));
  }

  // Unterholz: Grasbüschel, Baumstümpfe mit Schneehaube, Stechpalmen (alles instanziert)
  {
    const GN = 1500, grass = new THREE.InstancedMesh(new THREE.ConeGeometry(0.03, 0.34, 4), lambert(0xcbbf90), GN), o = new THREE.Object3D(); let k = 0;
    for (let t = 0; t < 900 && k < GN - 3; t++) {
      const a = rng() * 6.283, r = 9 + rng() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 3.6) || keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r) || (r < 40 && ROADS.some((rr) => Math.abs(r - rr) < 1.8))) continue;
      for (let j = 0; j < 3; j++) { o.position.set(x + (rng() - 0.5) * 0.25, heightAt(x, z) + 0.15, z + (rng() - 0.5) * 0.25); o.rotation.set((rng() - 0.5) * 1.1, rng() * 6, (rng() - 0.5) * 1.1); o.scale.setScalar(0.7 + rng() * 0.8); o.updateMatrix(); grass.setMatrixAt(k++, o.matrix); }
    }
    grass.count = k; scene.add(grass);
    const SN = 16, stump = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.36, 0.45, 8), lambert(0x6a4a2e), SN), cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.34, 0.32, 0.1, 8), lambert(0xffffff), SN); let q = 0;
    for (let t = 0; t < 200 && q < SN; t++) {
      const a = rng() * 6.283, r = 12 + rng() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 4.5) || keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r) || (r < 40 && ROADS.some((rr) => Math.abs(r - rr) < 2.2))) continue;
      const y = heightAt(x, z), sc = 0.8 + rng() * 0.7; o.position.set(x, y + 0.22 * sc, z); o.rotation.set(0, rng() * 6, 0); o.scale.setScalar(sc); o.updateMatrix(); stump.setMatrixAt(q, o.matrix);
      o.position.y = y + 0.48 * sc; o.updateMatrix(); cap.setMatrixAt(q, o.matrix); q++;
    }
    stump.count = cap.count = q; scene.add(stump, cap);
    const HN = 34, bush = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 9, 7), lambert(0x246f48), HN), snowc = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 9, 5, 0, 6.283, 0, 1.4), lambert(0xffffff), HN), berry = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: hot(0xff3a3a, 1.3) }), HN * 7); let hb = 0, bb = 0;
    for (let n = 1; n <= 24 && hb < HN; n++) {
      const h = houses[n], u = h.userData;
      for (const side of [-1, 1]) {
        if (hb >= HN || rng() > 0.7) continue;
        _v0.set(side * (u.w / 2 + 1.3 + rng() * 0.6), 0, -u.d * 0.1 + rng() * 0.8).applyQuaternion(h.quaternion).add(h.position);
        const sc = 0.7 + rng() * 0.5; o.position.set(_v0.x, 0.3 * sc, _v0.z); o.rotation.set(0, rng() * 6, 0); o.scale.set(sc * 1.1, sc * 0.75, sc); o.updateMatrix(); bush.setMatrixAt(hb, o.matrix);
        o.position.y = 0.42 * sc; o.scale.set(sc, sc * 0.5, sc * 0.9); o.updateMatrix(); snowc.setMatrixAt(hb, o.matrix);
        for (let j = 0; j < 7; j++) { const a = rng() * 6.283; o.position.set(_v0.x + Math.cos(a) * 0.45 * sc, (0.2 + rng() * 0.3) * sc, _v0.z + Math.sin(a) * 0.45 * sc); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); berry.setMatrixAt(bb++, o.matrix); }
        hb++;
      }
    }
    bush.count = snowc.count = hb; berry.count = bb; scene.add(bush, snowc, berry);
  }

  // Schneebedeckte Felsen (weich verformte Findlinge statt glatter Kristalle)
  {
    const boulder = (amp) => { let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 3.1 + 1.2) * Math.cos(v.y * 2.7 - 0.4) + 0.6 * Math.sin(v.z * 4.3 + v.x * 2.1) + 0.35 * Math.sin(v.y * 7.1 + v.z * 5.3); v.multiplyScalar(1 + n * amp); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
    const N = 70, rockM = new THREE.InstancedMesh(boulder(0.16), lambert(0x7b84a0), N), capM = new THREE.InstancedMesh(boulder(0.1), lambert(0xffffff), N);
    const o = new THREE.Object3D(); let k = 0;
    for (let t = 0; t < 600 && k < N; t++) {
      const a = rng() * 6.283, r = 10 + rng() * 85, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 4.5) || keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r)) continue;
      const s = 0.35 + rng() * 1.0, y = heightAt(x, z);
      o.position.set(x, y + s * 0.25, z); o.rotation.set(rng() * 3, rng() * 3, rng() * 3); o.scale.set(s, s * 0.7, s * 0.9); o.updateMatrix(); rockM.setMatrixAt(k, o.matrix);
      o.position.y = y + s * 0.5; o.rotation.set(0, rng() * 3, 0); o.scale.set(s * 0.8, s * 0.35, s * 0.7); o.updateMatrix(); capM.setMatrixAt(k, o.matrix); k++;
    }
    rockM.count = capM.count = k; scene.add(rockM, capM);
  }

  // Bäume (manche mit Lichterketten)
  const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 700);
  let bi = 0; const tmp = new THREE.Object3D();
  let placed = 0, tries = 0;
  while (placed < 190 && tries++ < 4000) {
    const a = rng() * Math.PI * 2, r = 10 + rng() * 90;
    const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); p.y = heightAt(p.x, p.z);
    if (houseObstacles.some((hp) => hp.distanceTo(p) < 4.8) || keepClear.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r)) continue;
    if (r < 40 && ROADS.some((rr) => Math.abs(r - rr) < 2.2)) continue;
    const sc = 0.8 + rng() * 0.9, t = buildTree(sc); t.position.copy(p); t.rotation.y = rng() * 6; scene.add(t); placed++; treeObs.push({ x: p.x, z: p.z, r: (t.userData.kind === 'birch' ? 0.3 : 0.7) * sc + 0.25 }); trees.push(t);
    if (r < 40 && rng() > 0.55 && bi < 680) {
      for (let k = 0; k < 14; k++) {
        const tt = k / 14, y = (0.8 + tt * 2.2) * sc, rad = ((1 - tt) * 0.95 + 0.1) * sc, ang = tt * 14 + rng();
        tmp.position.set(p.x + Math.cos(ang) * rad, y, p.z + Math.sin(ang) * rad); tmp.updateMatrix();
        bulbInst.setMatrixAt(bi, tmp.matrix); bulbInst.setColorAt(bi, hot(pick(BULB_COLORS), 2.0)); bi++;
      }
    }
  }
  bulbInst.count = bi; bulbInst.instanceMatrix.needsUpdate = true; if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true; scene.add(bulbInst);

  // Schneefall (runde, weiche Flocken)
  const SNOW = 2200, SX = 90, SY = 32;
  const sPos = new Float32Array(SNOW * 3), sSpeed = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) { sPos[i * 3] = (rng() - 0.5) * SX; sPos[i * 3 + 1] = rng() * SY; sPos[i * 3 + 2] = (rng() - 0.5) * SX; sSpeed[i] = 0.5 + rng() * 1.1; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: flakeTex(), transparent: true, opacity: 0.95, depthWrite: false }));
  snowPts.frustumCulled = false; scene.add(snowPts);

  const FSN = 260, FX = 26, FY = 12, fPos = new Float32Array(FSN * 3), fSpd = new Float32Array(FSN);
  for (let i = 0; i < FSN; i++) { fPos[i * 3] = (rng() - 0.5) * FX; fPos[i * 3 + 1] = rng() * FY; fPos[i * 3 + 2] = (rng() - 0.5) * FX; fSpd[i] = 0.35 + rng() * 0.6; }
  const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fSnow = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.36, map: flakeTex(), transparent: true, opacity: 0.45, depthWrite: false })); fSnow.frustumCulled = false; scene.add(fSnow);

  // Figuren
  const coats = [0xc23b3b, 0x2f6fb3, 0x2f9e66, 0x8a4f9e, 0xd98b2b, 0xc2587a, 0x3a9aa6];
  const hats = [0xe5484d, 0x3fbf7f, 0xffc83d, 0x4a8bff, 0xd96bff];
  const figures = [];
  const nameList = names.length ? names : ['Zimt', 'Flocke', 'Nuss'];
  for (let i = 0; i < 12; i++) {
    const snowman = i >= 9;
    const g = snowman ? buildSnowman() : buildVillager({ coat: coats[i % coats.length], hat: pick(hats), scarf: pick(hats), lantern: i % 3 === 1, beard: i % 5 === 3, hair: pick([0x6a4a30, 0x3a2a20, 0xc9a45a]) });
    const start = doorPosition(1 + Math.floor(rng() * 24)); start.multiplyScalar(0.75);
    g.position.copy(start); scene.add(g);
    const f = { g, snowman, name: nameList[i % nameList.length], speed: snowman ? 0.55 : 0.9 + rng() * 0.5, state: 'idle', idle: rng() * 3, target: new THREE.Vector3(), phase: rng() * 10, hop: 0, wave: 0, walkTime: 0, targetHouse: null };
    g.traverse((o) => { o.userData.fig = f; });
    figures.push(f);
  }
  // Schlittschuhläufer auf dem Teich
  for (let i = 0; i < 2; i++) {
    const g = buildVillager({ coat: i ? 0x2f9e66 : 0xc23b3b, hat: pick(hats), scarf: pick(hats) }); scene.add(g);
    const f = { g, snowman: false, name: i ? 'Flocke' : 'Zimt', speed: 1, state: 'walk', idle: 0, target: new THREE.Vector3(), phase: i * 3, hop: 0, wave: 0, walkTime: 0, targetHouse: null,
      orbit: { r: pond.r * (i ? 0.45 : 0.68), speed: (i ? -0.5 : 0.38), a: i * 2.5 }, quotes: ['Wheee! Das Eis ist heute perfekt!', 'Schau mal, eine Pirouette! ... ups.', 'Kommst du mit aufs Eis?'] };
    g.traverse((o) => { o.userData.fig = f; }); figures.push(f);
  }
  // Rentiere (eins mit leuchtender Nase)
  ['Rudolf', 'Blitzen', 'Donner'].forEach((name, i) => {
    const g = buildReindeer(i === 0); const p = doorPosition(1 + i * 7); g.position.set(p.x * 0.6, 0, p.z * 0.6); scene.add(g);
    const f = { g, deer: true, snowman: false, name, speed: 0.7 + rng() * 0.3, state: 'idle', idle: rng() * 3, target: new THREE.Vector3(), phase: rng() * 10, hop: 0, wave: 0, walkTime: 0, targetHouse: null,
      quotes: ['Schnaub! Hast du eine Möhre?', 'Der Weihnachtsmann übt heute schon das Landen.', 'Mmh, hier riecht es nach Plätzchen!', 'Meine Nase leuchtet nur, wenn ich mich freue.'] };
    g.traverse((o) => { o.userData.fig = f; }); figures.push(f);
  });
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

  function chooseTarget(f) {
    const roll = rng(); f.targetHouse = null;
    if (roll < 0.14) { const a = rng() * 6.283; f.target.set(fire.x + Math.cos(a) * 2.2, 0, fire.z + Math.sin(a) * 2.2); f.faceTo = Math.atan2(-Math.cos(a), -Math.sin(a)); f.atFire = true; }
    else if (roll < 0.22) { const a = rng() * 6.283; f.target.set(stall.x, 0, stall.z); const dir = new THREE.Vector3(-stall.x, 0, -stall.z).normalize(); f.target.addScaledVector(dir, 2.8); f.target.x += (rng() - 0.5) * 1.5; }
    else if (roll < 0.28) { const a = rng() * 6.283; f.target.set(pond.x + Math.cos(a) * (pond.r + 1.4), 0, pond.z + Math.sin(a) * (pond.r + 1.4)); }
    else if (roll < 0.55) {
      const n = 1 + Math.floor(rng() * 24), hp = houses[n].position;
      const dir = new THREE.Vector3(-hp.x, 0, -hp.z).normalize();
      f.target.copy(hp).addScaledVector(dir, 3.7); f.target.x += (rng() - 0.5) * 0.8; f.targetHouse = n;
    } else if (roll < 0.8) { const a = rng() * Math.PI * 2, r = 4.2 + rng() * 3; f.target.set(Math.cos(a) * r, 0, Math.sin(a) * r); }
    else { const a = rng() * Math.PI * 2, r = 9 + rng() * 22; f.target.set(Math.cos(a) * r, 0, Math.sin(a) * r); }
    f.state = 'walk'; f.walkTime = 0;
  }

  let allBlockers = null;   // beim ersten Bild einmal zusammengesetzt (alle Hindernisse stehen dann fest)
  function updateFigure(f, dt) {
    const g = f.g, P = g.userData.parts; f.phase += dt;
    if (f.orbit) {   // Schlittschuhläufer: gleiten auf dem Teich im Kreis
      const o = f.orbit; o.a += o.speed * dt;
      g.position.set(pond.x + Math.cos(o.a) * o.r, 0.06, pond.z + Math.sin(o.a) * o.r);
      g.rotation.y = Math.atan2(-Math.sin(o.a) * Math.sign(o.speed), Math.cos(o.a) * Math.sign(o.speed));
      g.rotation.z = Math.sign(o.speed) * -0.12;
      const s = Math.sin(f.phase * 3);
      P.legL.rotation.x = s * 0.25; P.legR.rotation.x = -s * 0.25; P.armL.rotation.z = 0.9; P.armR.rotation.z = -0.9; P.armL.rotation.x = P.armR.rotation.x = 0;
      f.wave = Math.max(0, f.wave - dt); f.hop = Math.max(0, f.hop - dt * 2.2);
      g.position.y += f.hop > 0 ? Math.sin((1 - f.hop) * Math.PI) * 0.5 : 0;
      return;
    }
    if (f.state === 'idle') { f.idle -= dt; if (f.idle <= 0) chooseTarget(f); }
    else {
      f.walkTime += dt;
      const dx = f.target.x - g.position.x, dz = f.target.z - g.position.z, dist = Math.hypot(dx, dz);
      if (dist < 0.35 || f.walkTime > 30) {
        f.state = 'idle'; f.idle = 2 + rng() * 5;
        if (f.targetHouse) { f.wave = 1.6; const hp = houses[f.targetHouse].position; f.faceTo = Math.atan2(hp.x - g.position.x, hp.z - g.position.z); }
        else if (f.atFire) { f.faceTo = Math.atan2(fire.x - g.position.x, fire.z - g.position.z); f.idle = 6 + rng() * 6; }
        f.atFire = false;
      } else {
        const want = Math.atan2(dx, dz); g.rotation.y += angDiff(g.rotation.y, want) * Math.min(1, dt * 6);
        const sp = f.speed * Math.min(1, dist * 2 + 0.3);
        g.position.x += Math.sin(g.rotation.y) * sp * dt; g.position.z += Math.cos(g.rotation.y) * sp * dt;
      }
    }
    if (f.state === 'idle' && f.faceTo !== undefined) g.rotation.y += angDiff(g.rotation.y, f.faceTo) * Math.min(1, dt * 4);
    if (f.state === 'walk') f.faceTo = undefined;
    for (const hp of houseObstacles) {
      const ox = g.position.x - hp.x, oz = g.position.z - hp.z, d = Math.hypot(ox, oz);
      if (d < 2.7 && d > 0.001) { g.position.x = hp.x + (ox / d) * 2.7; g.position.z = hp.z + (oz / d) * 2.7; }
    }
    for (const b of (allBlockers ||= blockers.concat(extraBlockers))) {
      const ox = g.position.x - b.x, oz = g.position.z - b.z, d = Math.hypot(ox, oz);
      if (d < b.r && d > 0.001) { g.position.x = b.x + (ox / d) * b.r; g.position.z = b.z + (oz / d) * b.r; }
    }
    const cd = Math.hypot(g.position.x, g.position.z);
    if (cd < 4.7) { g.position.x *= 4.7 / cd; g.position.z *= 4.7 / cd; }

    const walking = f.state === 'walk', swing = walking ? Math.sin(f.phase * (f.snowman ? 5 : 9)) : 0;
    f.hop = Math.max(0, f.hop - dt * 2.2);
    const hopY = f.hop > 0 ? Math.sin((1 - f.hop) * Math.PI) * 0.45 : 0;
    if (f.deer) {
      g.position.y = (walking ? Math.abs(Math.sin(f.phase * 6)) * 0.04 : 0) + hopY;
      const L = P.legs, s6 = walking ? Math.sin(f.phase * 6) : 0;
      L[0].rotation.x = s6 * 0.6; L[3].rotation.x = s6 * 0.6; L[1].rotation.x = -s6 * 0.6; L[2].rotation.x = -s6 * 0.6;
      P.head.rotation.x = walking ? 0.1 : 0.45 + Math.sin(f.phase * 1.1) * 0.25;   // im Stehen: Kopf senken, schnuppern
    } else if (f.snowman) {
      g.position.y = Math.abs(swing) * 0.05 + hopY; g.rotation.z = swing * 0.06;
      P.armL.rotation.z = 1.0 + (walking ? swing * 0.2 : 0); P.armR.rotation.z = -1.0 + (walking ? swing * 0.2 : 0);
      if (f.wave > 0) P.armR.rotation.z = -2.2 + Math.sin(f.phase * 12) * 0.4;
    } else {
      g.position.y = (walking ? Math.abs(Math.sin(f.phase * 9)) * 0.05 : Math.sin(f.phase * 2) * 0.01) + hopY;
      P.legL.rotation.x = swing * 0.7; P.legR.rotation.x = -swing * 0.7; P.armL.rotation.x = -swing * 0.6; P.armR.rotation.x = swing * 0.6;
      if (f.wave > 0) { P.armR.rotation.x = 0; P.armR.rotation.z = -2.5 + Math.sin(f.phase * 12) * 0.35; } else P.armR.rotation.z = 0;
      P.head.rotation.z = walking ? 0 : Math.sin(f.phase * 1.3) * 0.08;
      if (P.tail) P.tail.rotation.x = 0.25 + (walking ? Math.sin(f.phase * 9) * 0.22 : Math.sin(f.phase * 1.4) * 0.06);
      if (P.breath) { const c = (f.phase * 0.32) % 1, on = c < 0.55; P.breath.material.opacity = on ? (1 - c / 0.55) * 0.5 : 0; P.breath.position.z = 0.26 + c * 0.55; P.breath.position.y = 1.02 + c * 0.12; const bs = 0.1 + c * 0.45; P.breath.scale.set(bs, bs, 1); }
    }
    f.wave = Math.max(0, f.wave - dt);
  }

  // Sprechblasen
  const bubbles = [];
  function say(f, text) {
    bubbles.filter((b) => b.f === f).forEach((b) => { b.el.remove(); bubbles.splice(bubbles.indexOf(b), 1); });
    const el = document.createElement('div'); el.className = 'bubble';
    el.innerHTML = '<b></b>: <span></span>'; el.querySelector('b').textContent = f.name; el.querySelector('span').textContent = text;
    bubblesEl.append(el); requestAnimationFrame(() => el.classList.add('show'));
    bubbles.push({ f, el, until: performance.now() + 4500 });
    f.hop = 1; f.wave = 1.4; f.state = 'idle'; f.idle = 4.5;
  }
  const randomQuote = (f) => { if (f?.quotes && rng() > 0.25) return pick(f.quotes); const all = [...quotes, ...getHints()]; return all.length ? pick(all) : 'Frohe Weihnachten!'; };
  const v = new THREE.Vector3();
  function updateBubbles(now) {
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (now > b.until) { b.el.classList.remove('show'); const el = b.el; setTimeout(() => el.remove(), 300); bubbles.splice(i, 1); continue; }
      v.set(b.f.g.position.x, b.f.g.position.y + (b.f.snowman ? 2.05 : 1.95), b.f.g.position.z).project(camera);
      if (v.z > 1) { b.el.style.opacity = 0; continue; }
      b.el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; b.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px'; b.el.style.opacity = '';
    }
  }

  // Goldener Funkenregen, wenn ein Türchen geöffnet wird
  const sparkPool = [];
  for (let i = 0; i < 90; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: i % 3 ? 0xffd060 : 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sp.visible = false; sp.userData = { life: 0, v: new THREE.Vector3() }; scene.add(sp); sparkPool.push(sp); }
  let sparkIdx = 0;
  function spawnBurst(n) {
    const h = houses[n], u = h.userData; h.updateMatrixWorld(true);
    const o = h.localToWorld(new THREE.Vector3(0, 1.0, u.d / 2 + 0.5)), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(h.quaternion);
    for (let i = 0; i < 60; i++) { const sp = sparkPool[sparkIdx++ % sparkPool.length], d = sp.userData; sp.position.copy(o); d.life = 1; d.v.set((Math.random() - 0.5) * 2.6, 1 + Math.random() * 2.6, (Math.random() - 0.5) * 2.6).addScaledVector(fwd, 1.5 + Math.random() * 2.5); sp.visible = true; const sc = 0.1 + Math.random() * 0.2; sp.scale.set(sc, sc, 1); sp.userData.sc = sc; }
  }

  // Zustand der Häuser: gesperrt (dunkel) / verfügbar (leuchtet) / geöffnet (Tür offen, warmes Licht)
  function setDoorStates(doors) {
    for (const d of doors) {
      const u = houses[d.n].userData, on = d.unlocked;
      const state = d.opened ? 'opened' : on ? 'available' : 'locked';
      if (u.state !== state) {
        u.state = state; u.plaque.material.map.dispose(); u.plaque.material.map = plaqueTexture(d.n, state); u.plaque.material.needsUpdate = true;
      }
      u.on = on;
      u.windows.forEach((m) => m.color.copy(on ? WIN_ON : WIN_OFF));
      u.bulbs.forEach((b, i) => u.bulbInst.setColorAt(i, on ? b.on : BULB_OFF)); u.bulbInst.instanceColor.needsUpdate = true;
      u.lantern.material.color.copy(on ? hot(0xffc66a, 2.0) : BULB_OFF);
      u.glowSprites.forEach((s) => { s.material.opacity = on ? s.userData.onOpacity : 0; s.visible = on; });   // Deckkraft 0 = unsichtbar: gar nicht erst zeichnen
      u.groundGlow.material.opacity = d.opened ? 0.7 : on ? 0.45 : 0; u.groundGlow.visible = on;
      u.halo.visible = state !== 'locked'; u.smoke.forEach((s) => { s.visible = on; });
      u.doorway.material.color.copy(d.opened ? hot(0xffd890, 1.0) : new THREE.Color(0x2a1c14));
      u.doorTarget = d.opened ? -1.75 : 0;
      u.gift.visible = state === 'available';
      if (u.cat) u.cat.visible = on;
      u.rays.material.opacity = d.opened ? 0.06 : 0; u.rays.visible = !!d.opened;
      if (u.state === 'opened' && u.prevState === 'available') spawnBurst(d.n);
      u.prevState = u.state;
    }
  }

  function focusDoor(n, dur = 1.6) {
    if (mode === 'walk') { walkToDoor(n, dur); return; }
    const hp = houses[n].position, inward = new THREE.Vector3(-hp.x, 0, -hp.z).normalize();
    const toTarget = hp.clone().add(new THREE.Vector3(0, 1.3, 0));
    const toPos = hp.clone().addScaledVector(inward, 9).add(new THREE.Vector3(0, 4.6, 0));
    tween = { t: 0, dur, fromT: controls.target.clone(), toT: toTarget, fromP: camera.position.clone(), toP: toPos };
    controls.autoRotate = false;
  }
  const shakeDoor = (n) => { houses[n].userData.shake = 0.5; };

  // ---------- Spaziergang (Ich-Perspektive) ----------
  // Rechner: WASD / Pfeiltasten laufen, Maus ziehen = umschauen, Shift = rennen, E / Klick = Haus öffnen.
  // Handy: Joystick links zum Laufen, rechts wischen = umschauen, Tippen = Haus / Figur.
  let mode = 'walk';
  const EYE = 1.65, WALK_FOV = 68, ORBIT_FOV = 50;
  const player = { x: 0, z: 9, yaw: 0, pitch: -0.05, vx: 0, vz: 0, bob: 0, y: 0, jy: 0, vy: 0, lay: 0 };
  const keys = new Set(), joy = { x: 0, y: 0, id: null };
  const joyEl = document.getElementById('joy'), joyKnob = document.getElementById('joy-knob');
  const lookEl = document.getElementById('look'), lookKnob = document.getElementById('look-knob'), lookPad = { x: 0, y: 0, id: null };
  const touchCapable = (matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches));
  const uiBlocked = () => !document.getElementById('modal').hidden || !document.getElementById('intro').hidden;
  const playerBlockers = [{ x: 0, z: 0, r: 3.9 }, { x: fire.x, z: fire.z, r: 1.2 }, { x: stall.x, z: stall.z, r: 2.3 }, ...extraBlockers];
  Object.values(houses).forEach((h) => { h.updateMatrixWorld(true); h.userData.q = h.quaternion.clone(); h.userData.invQ = h.quaternion.clone().invert(); });
  const _v = new THREE.Vector3();
  let wtween = null, nearN = null, nearT = null, nearLabel = null, peek = null;
  // Blick ins Iglu: man gleitet hinein (niedrige Augenhöhe), Umschauen geht, Loslaufen führt wieder hinaus
  function startPeek() {
    if (peek || mode !== 'walk' || uiBlocked() || !iglooPeek.group) return;
    const ig = iglooPeek.igl; ig.updateMatrixWorld(true);
    const pos = ig.localToWorld(new THREE.Vector3(0, 0, 1.5)), d = new THREE.Vector3(0, 0, -1).applyQuaternion(ig.quaternion);
    peek = { t: 0, x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1: pos.x, z1: pos.z, yaw1: Math.atan2(-d.x, -d.z), pitch1: 0.02 };
    iglooPeek.group.visible = true; wtween = null; player.vx = player.vz = 0; nearN = null; nearT = null; nearLabel = null; onNearDoor?.(null);
    opts.onThing?.('igloo');
  }
  function endPeek() {
    if (!peek) return; peek = null; iglooPeek.group.visible = false;
    const f = iglooPeek.front, ig = iglooPeek.igl, dx = ig.position.x - f.x, dz = ig.position.z - f.z;
    player.x = f.x; player.z = f.z; player.yaw = Math.atan2(-dx, -dz); player.pitch = -0.05; player.vx = player.vz = 0;
  }
  function findNearThing() { let best = null, bd = 1e9; for (const t of things) { const d = Math.hypot(player.x - t.x, player.z - t.z); if (d < t.r && d < bd) { bd = d; best = t; } } return best; }
  function interact() { if (nearN) onDoorClick(nearN); else if (nearT) nearT.action(); }
  // Fußspuren im Schnee (die letzten 160 bleiben liegen)
  const FP = 160, prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.46), new THREE.MeshBasicMaterial({ color: 0x4b5788, map: canvasTex(64, (g, w) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w * 0.5, w * 0.34, w * 0.22, w * 0.3, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(w * 0.5, w * 0.82, w * 0.15, w * 0.14, 0, 0, 7); g.fill(); }), transparent: true, opacity: 0.6, depthWrite: false }), FP);
  prints.count = 0; prints.frustumCulled = false; scene.add(prints);
  let pn = 0, stride = 0, foot = 1; const _po = new THREE.Object3D(); _po.rotation.order = 'YXZ';
  function addPrint() {
    foot = -foot; const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), x = player.x + cy * 0.15 * foot, z = player.z - sy * 0.15 * foot;
    _po.position.set(x, heightAt(x, z) + 0.035, z); _po.rotation.set(-Math.PI / 2, player.yaw, 0); _po.updateMatrix();
    audio?.step(Math.min(1, Math.hypot(player.vx, player.vz) / 7.5)); prints.setMatrixAt(pn % FP, _po.matrix); pn++; prints.count = Math.min(FP, pn); prints.instanceMatrix.needsUpdate = true;
  }

  let colliders = null;   // Bäume + feste Hindernisse, beim ersten Aufruf einmal zusammengesetzt (danach kommt nichts mehr dazu)
  function collidePlayer() {
    for (let it = 0; it < 2; it++) {
      for (let n = 1; n <= 24; n++) {
        const h = houses[n], u = h.userData, dx = player.x - h.position.x, dz = player.z - h.position.z;
        if (dx * dx + dz * dz > 40) continue;
        _v.set(dx, 0, dz).applyQuaternion(u.invQ);
        const hx = u.w / 2 + 0.45, hzB = u.d / 2 + 0.45, hzF = u.d / 2 + 0.95;
        if (Math.abs(_v.x) < hx && _v.z > -hzB && _v.z < hzF) {
          const px = hx - Math.abs(_v.x), pzB = _v.z + hzB, pzF = hzF - _v.z, m = Math.min(px, pzB, pzF);
          if (m === px) _v.x = Math.sign(_v.x || 1) * hx; else if (m === pzB) _v.z = -hzB; else _v.z = hzF;
          _v.applyQuaternion(u.q); player.x = h.position.x + _v.x; player.z = h.position.z + _v.z;
        }
      }
      for (const c of (colliders ||= treeObs.concat(playerBlockers))) {
        const ox = player.x - c.x, oz = player.z - c.z, d = Math.hypot(ox, oz);
        if (d < c.r && d > 0.001) { player.x = c.x + (ox / d) * c.r; player.z = c.z + (oz / d) * c.r; }
      }
    }
    const rr = Math.hypot(player.x, player.z); if (rr > 96) { player.x *= 96 / rr; player.z *= 96 / rr; }
  }

  function findNearDoor() {   // Haus, vor dessen Tür man gerade steht
    let best = null, bd = 1e9;
    for (let n = 1; n <= 24; n++) {
      const h = houses[n], u = h.userData; _v.set(player.x - h.position.x, 0, player.z - h.position.z).applyQuaternion(u.invQ);
      if (_v.z > u.d / 2 + 0.4 && _v.z < u.d / 2 + 3.3 && Math.abs(_v.x) < 2.3) { const d = Math.hypot(_v.x, _v.z); if (d < bd) { bd = d; best = n; } }
    }
    return best;
  }

  function walkToDoor(n, dur = 1.6) {
    const h = houses[n], u = h.userData, front = new THREE.Vector3(0, 0, 1).applyQuaternion(u.q);
    const dist = u.d / 2 + 3.1, x1 = h.position.x + front.x * dist, z1 = h.position.z + front.z * dist;
    wtween = { t: 0, dur: Math.max(dur, 0.01), x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1, z1, yaw1: Math.atan2(front.x, front.z), pitch1: -0.12 };
    player.vx = player.vz = 0;
  }

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    const walk = m === 'walk';
    if (!walk) document.exitPointerLock?.();
    controls.enabled = !walk; setFov(walk ? WALK_FOV : ORBIT_FOV);
    if (walk) { controls.autoRotate = false; tween = null; }
    else {
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      controls.target.set(player.x + fx * 6, 1, player.z + fz * 6); camera.position.set(player.x - fx * 10, 9, player.z - fz * 10); camera.rotation.set(0, 0, 0); controls.update();
    }
    syncUi();
    try { localStorage.setItem('mode', m); } catch { /* egal */ }
  }
  function syncUi() {
    if (joyEl) joyEl.hidden = !(mode === 'walk' && touchCapable);
    if (lookEl) lookEl.hidden = !(mode === 'walk' && touchCapable);
    onModeChange?.(mode);
  }

  function updateWalk(dt) {
    const blocked = uiBlocked();
    if (blocked && document.pointerLockElement === canvas) document.exitPointerLock?.();
    if (sled.on && !blocked) { rideSled(dt); return; }
    if (blocked) { keys.clear(); joy.x = joy.y = 0; }
    // Eingabe
    let kf = 0, ks = 0, run = false;
    if (!blocked) {
      kf = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      ks = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0); player.yaw += turn * 1.9 * dt;
      if (lookPad.x || lookPad.y) { player.yaw -= lookPad.x * Math.abs(lookPad.x) * 2.6 * dt; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch + lookPad.y * Math.abs(lookPad.y) * 1.5 * dt)); }
    }
    const mag = Math.min(1, Math.hypot(kf + joy.x * 0, ks) + Math.hypot(joy.x, joy.y));
    if (peek) {
      peek.t += dt; const k = Math.min(1, peek.t / 1.6), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      if (peek.t > 1.0 && (mag > 0.1 || kf || ks || keys.has('Escape'))) { endPeek(); }
      else {
        if (k < 1) { player.x = peek.x0 + (peek.x1 - peek.x0) * e; player.z = peek.z0 + (peek.z1 - peek.z0) * e; let dy = peek.yaw1 - peek.yaw0; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; player.yaw = peek.yaw0 + dy * e; player.pitch = peek.pitch0 + (peek.pitch1 - peek.pitch0) * e; }
        player.y = 0.95 + (1 - e) * 0.7; camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
        return;
      }
    }
    if (mag > 0.1 && wtween) wtween = null;                  // eigene Bewegung bricht das automatische Hingehen ab
    if (wtween) {
      wtween.t += dt; const k = Math.min(1, wtween.t / wtween.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      player.x = wtween.x0 + (wtween.x1 - wtween.x0) * e; player.z = wtween.z0 + (wtween.z1 - wtween.z0) * e;
      let dy = wtween.yaw1 - wtween.yaw0; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      player.yaw = wtween.yaw0 + dy * e; player.pitch = wtween.pitch0 + (wtween.pitch1 - wtween.pitch0) * e;
      if (wtween.collide) collidePlayer();
      if (k >= 1) wtween = null;
      player.bob += dt * 6 * (1 - Math.abs(2 * k - 1));
    } else {
      const kbLen = Math.hypot(kf, ks);
      const useKb = kbLen > 0, len = useKb ? kbLen : Math.hypot(joy.x, joy.y);
      const speed = useKb ? (run ? 5.2 : 3.0) : (len > 0.08 ? 0.9 + Math.min(1, len) * 3.9 : 0);   // Joystick: stufenlos von Schlendern bis Rennen
      const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, ss = len > 0.01 ? (useKb ? ks : joy.x) / len : 0;
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      const tx = (-sy * ff + cy * ss) * speed, tz = (-cy * ff - sy * ss) * speed;
      const a = Math.min(1, dt * 10); player.vx += (tx - player.vx) * a; player.vz += (tz - player.vz) * a;
      player.x += player.vx * dt; player.z += player.vz * dt; collidePlayer();
      stride += Math.hypot(player.vx, player.vz) * dt; if (stride > 0.85) { stride = 0; addPrint(); }
      player.bob += Math.hypot(player.vx, player.vz) * dt * 1.9;
    }
    const ground = heightAt(player.x, player.z), moving = Math.hypot(player.vx, player.vz) > 0.5 || !!wtween;
    if (player.jy > 0 || player.vy > 0) { player.vy -= 15 * dt; player.jy += player.vy * dt; if (player.jy <= 0) { player.jy = 0; player.vy = 0; audio?.step(0.8); } }
    if (player.lay > 0) player.lay = Math.max(0, player.lay - dt);
    const layDip = player.lay > 0 ? Math.sin(Math.PI * Math.min(1, (1.6 - player.lay) / 1.6)) * 0.95 : 0;
    player.y = ground + EYE + player.jy - layDip + (moving && player.jy === 0 && !REDUCED ? Math.sin(player.bob * 2) * 0.035 : 0);
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    // Steht man vor einer Tür? -> Knopf "Türchen öffnen"
    const nn = blocked ? null : findNearDoor(), nt = (blocked || nn) ? null : findNearThing();
    if (nn !== nearN || nt !== nearT || (nt && nt.label !== nearLabel)) { nearN = nn; nearT = nt; nearLabel = nt ? nt.label : null; onNearDoor?.(nn ? { kind: 'door', n: nn } : nt ? { kind: 'thing', label: nt.label } : null); }
  }

  addEventListener('keydown', (e) => {
    if (mode !== 'walk' || uiBlocked() || e.target.closest?.('input, textarea')) return;
    if (e.code === 'KeyE' || e.code === 'Enter') { interact(); return; }
    if (e.code === 'KeyF') { throwBall(); return; }
    if (e.code === 'KeyX') { angel(); return; }
    if (e.code === 'Space') { jump(); e.preventDefault(); return; }
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Escape)$/.test(e.code)) { keys.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // Umschauen per Ziehen (Maus und Finger)
  let look = null;
  const isMoveSide = (e) => e.pointerType === 'touch' && touchCapable && !!joyEl && e.clientX < innerWidth * 0.5;   // linke Bildschirmhälfte = laufen, rechte = umschauen
  canvas.addEventListener('pointerdown', (e) => { if (mode === 'walk' && !look && !isMoveSide(e)) { look = { id: e.pointerId, x: e.clientX, y: e.clientY }; wtween = null; } });
  const locked = () => document.pointerLockElement === canvas;
  addEventListener('pointermove', (e) => {
    if (mode === 'walk' && locked() && e.pointerType === 'mouse') {   // Maus gefangen: Blickrichtung direkt aus der Mausbewegung
      if (uiBlocked()) { document.exitPointerLock?.(); return; }
      player.yaw -= e.movementX * 0.0024; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch - e.movementY * 0.0024)); wtween = null; return;
    }
    if (!look || e.pointerId !== look.id || mode !== 'walk') return;
    const k = e.pointerType === 'touch' ? 0.0075 : 0.0038;
    player.yaw -= (e.clientX - look.x) * k; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch - (e.clientY - look.y) * k));
    look.x = e.clientX; look.y = e.clientY;
  });
  // Zwei Finger (außerhalb der Steuerknüppel): Blickfeld zoomen
  const tpts = new Map(); let pinch = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || mode !== 'walk' || isMoveSide(e)) return;
    tpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tpts.size === 2) { const [a, b] = [...tpts.values()]; look = null; pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: fovScale }; }
  });
  addEventListener('pointermove', (e) => {
    const p = tpts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
    if (pinch && tpts.size >= 2) { const [a, b] = [...tpts.values()]; fovScale = Math.max(0.8, Math.min(1.45, pinch.s0 * pinch.d0 / (Math.hypot(a.x - b.x, a.y - b.y) || 1))); setFov(baseFov); }
  });
  const endPinch = (e) => { tpts.delete(e.pointerId); if (pinch && tpts.size < 2) { pinch = null; try { localStorage.setItem('fovScale', String(fovScale)); } catch { /* egal */ } } };
  addEventListener('pointerup', endPinch); addEventListener('pointercancel', endPinch);
  const endLook = (e) => { if (look && e.pointerId === look.id) look = null; };
  addEventListener('pointerup', endLook); addEventListener('pointercancel', endLook);

  // Joystick
  if (joyEl) {
    const upd = (e) => {
      const r = joyEl.getBoundingClientRect(), R = r.width / 2;
      let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m; }
      joy.x = dx / R; joy.y = -dy / R; joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; try { joyEl.setPointerCapture(e.pointerId); } catch { /* z. B. synthetische Events */ } upd(e); e.preventDefault(); });
    joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) upd(e); });
    const rel = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyKnob.style.transform = ''; } };
    joyEl.addEventListener('pointerup', rel); joyEl.addEventListener('pointercancel', rel);
    // Schwebender Joystick: erscheint genau dort, wo der Daumen links auf den Bildschirm trifft
    canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'walk' || joy.id != null || !isMoveSide(e)) return;
      const R = joyEl.getBoundingClientRect().width / 2;
      joyEl.style.left = Math.max(R + 6, Math.min(innerWidth * 0.5 - R, e.clientX)) - R + 'px'; joyEl.style.top = Math.max(60, Math.min(innerHeight - R * 2 - 6, e.clientY - R)) + 'px'; joyEl.style.bottom = 'auto';
      joy.id = e.pointerId; joyEl.classList.add('active'); wtween = null; upd(e);
    });
    addEventListener('pointermove', (e) => { if (e.pointerId === joy.id && joyEl.classList.contains('active')) upd(e); });
    const relF = (e) => { if (e.pointerId === joy.id && joyEl.classList.contains('active')) { joy.id = null; joy.x = joy.y = 0; joyKnob.style.transform = ''; joyEl.classList.remove('active'); joyEl.style.left = joyEl.style.top = joyEl.style.bottom = ''; } };
    addEventListener('pointerup', relF); addEventListener('pointercancel', relF);
  }

  // Zweiter Steuerknüppel (rechts unten): Ausschlag = Drehgeschwindigkeit; freies Wischen rechts bleibt zusätzlich möglich
  if (lookEl) {
    const upd = (e) => {
      const r = lookEl.getBoundingClientRect(), R = r.width / 2;
      let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m; }
      lookPad.x = dx / R; lookPad.y = -dy / R; lookKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    lookEl.addEventListener('pointerdown', (e) => { lookPad.id = e.pointerId; lookEl.classList.add('active'); wtween = null; try { lookEl.setPointerCapture(e.pointerId); } catch { /* synthetische Events */ } upd(e); e.preventDefault(); });
    lookEl.addEventListener('pointermove', (e) => { if (e.pointerId === lookPad.id) upd(e); });
    const rel = (e) => { if (e.pointerId === lookPad.id) { lookPad.id = null; lookPad.x = lookPad.y = 0; lookKnob.style.transform = ''; lookEl.classList.remove('active'); } };
    lookEl.addEventListener('pointerup', rel); lookEl.addEventListener('pointercancel', rel);
  }

  // Startzustand: Ich-Perspektive auf dem Dorfplatz mit Blick zum Baum
  { let m0 = 'walk'; try { m0 = localStorage.getItem('mode') || 'walk'; } catch { /* egal */ }
    controls.enabled = false; controls.autoRotate = false; setFov(WALK_FOV);
    if (m0 === 'orbit') { mode = 'walk'; queueMicrotask(() => setMode('orbit')); } }
  queueMicrotask(syncUi);

  // ---- Spaß: Schneeballwurf (F), Hüpfen (Leertaste), Schneeengel (X) ----
  const balls = [], puffs = [];
  for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lambert(0xffffff)); b.visible = false; b.userData = { v: new THREE.Vector3(), life: 0 }; scene.add(b); balls.push(b); }
  for (let i = 0; i < 48; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); p.visible = false; p.userData = { life: 0, v: new THREE.Vector3() }; scene.add(p); puffs.push(p); }
  let puffI = 0, hits = 0, angels = 0, thrown = 0;
  function puff(pos, n = 9) { for (let i = 0; i < n; i++) { const p = puffs[puffI++ % puffs.length]; p.position.copy(pos); p.userData.life = 1; p.userData.v.set((Math.random() - 0.5) * 3, Math.random() * 2.4, (Math.random() - 0.5) * 3); p.visible = true; } }
  const HIT_LINES = ['Hey! Das war kalt! ❄️', 'Na warte, ich krieg dich!', 'Schneeballschlacht! 😄', 'Treffer! Versenkt!', 'Haha, daneben… äh, doch getroffen!', 'Brrr! Mein Kragen!'];
  const _fwd = new THREE.Vector3();
  function throwBall() {
    if (mode !== 'walk' || uiBlocked()) return;
    const b = balls.find((x) => !x.visible); if (!b) return; thrown++;
    camera.getWorldDirection(_fwd); b.position.copy(camera.position).addScaledVector(_fwd, 0.7); b.position.y -= 0.18;
    b.userData.v.copy(_fwd).multiplyScalar(15); b.userData.v.y += 2.6; b.userData.life = 4; b.visible = true; audio?.whoosh?.();
  }
  function updateBalls(dt) {
    for (const b of balls) {
      if (!b.visible) continue; const d = b.userData; d.life -= dt; d.v.y -= 12 * dt; b.position.addScaledVector(d.v, dt);
      let hit = null;
      for (const f of figures) { const g = f.g.position; if (Math.hypot(b.position.x - g.x, b.position.z - g.z) < 0.55 && b.position.y > g.y && b.position.y < g.y + (f.deer ? 1.9 : 1.8)) { hit = f; break; } }
      const ground = heightAt(b.position.x, b.position.z) + 0.1;
      let blocked = false; for (let n = 1; n <= 24 && !blocked; n++) { const h = houses[n], u = h.userData, dx = b.position.x - h.position.x, dz = b.position.z - h.position.z; if (dx * dx + dz * dz > 12) continue; _v.set(dx, 0, dz).applyQuaternion(u.invQ); if (Math.abs(_v.x) < u.w / 2 && _v.z > -u.d / 2 && _v.z < u.d / 2 && b.position.y < u.h + 1) blocked = true; }
      if (hit || blocked || b.position.y < ground || d.life <= 0) {
        puff(b.position, hit ? 14 : 8); b.visible = false; audio?.splat?.();
        if (hit) { hit.hop = 1; hit.wave = 1.2; say(hit, pick(HIT_LINES)); hits++; opts.onThing?.('snowhit'); if (hits === 7) opts.onThing?.('snowking'); }
      }
    }
    for (const p of puffs) { if (!p.visible) continue; const d = p.userData; d.life -= dt * 1.8; if (d.life <= 0) { p.visible = false; continue; } d.v.y -= 3 * dt; p.position.addScaledVector(d.v, dt); p.material.opacity = d.life * 0.8; p.scale.setScalar(0.25 + (1 - d.life) * 0.5); }
  }
  function jump() { if (mode !== 'walk' || uiBlocked() || player.jy > 0 || player.lay > 0) return; player.vy = 5.4; player.jy = 0.001; }
  const angelTex = canvasTex(128, (g, w) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, w * 0.2, w * 0.09, 0, 7); g.fill(); g.beginPath(); g.moveTo(w / 2 - 6, w * 0.3); g.lineTo(w / 2 + 6, w * 0.3); g.lineTo(w / 2 + 22, w * 0.92); g.lineTo(w / 2 - 22, w * 0.92); g.closePath(); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + s * 6, w * 0.34); g.quadraticCurveTo(w / 2 + s * 52, w * 0.3, w / 2 + s * 50, w * 0.62); g.quadraticCurveTo(w / 2 + s * 34, w * 0.5, w / 2 + s * 8, w * 0.5); g.closePath(); g.fill(); } });
  const angelMeshes = [];
  function angel() {
    if (mode !== 'walk' || uiBlocked() || player.jy > 0 || player.lay > 0) return;
    player.lay = 1.6; wtween = null;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: angelTex, color: 0x4b5788, transparent: true, opacity: 0.55, depthWrite: false }));
    m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, player.yaw, 0); m.position.set(player.x - Math.sin(player.yaw) * 0.9, heightAt(player.x, player.z) + 0.04, player.z - Math.cos(player.yaw) * 0.9);
    scene.add(m); angelMeshes.push(m); if (angelMeshes.length > 8) scene.remove(angelMeshes.shift());
    puff(new THREE.Vector3(player.x, 0.3, player.z), 10); audio?.step(0.4); angels++; opts.onThing?.('angel'); if (angels === 3) opts.onThing?.('angels');
  }

  // ---- Tiere: Hasen, Rotkehlchen auf den Dächern, ein Uhu in der Birke ----
  const rabbits = [], birds = [];
  const clearSpot = (minR, maxR) => { for (let k = 0; k < 60; k++) { const a = rng() * 6.283, r = minR + rng() * (maxR - minR), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 4) && !blockers.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 1.5)) return { x, z }; } return { x: 9, z: 9 }; };
  for (let i = 0; i < 6; i++) {
    const g = buildRabbit(), p = clearSpot(14, 48); g.position.set(p.x, heightAt(p.x, p.z), p.z); g.rotation.y = rng() * 6; scene.add(g);
    const fg = { g, name: 'Hase', snowman: false, quotes: ['*mümmel mümmel*', '*schnuppert aufgeregt*', '*zuckt mit der Nase*'], state: 'idle', hop: 0, wave: 0, idle: 0 };
    g.traverse((o) => { o.userData.fig = fg; });
    rabbits.push({ g, fg, state: 'sit', timer: rng() * 3, target: new THREE.Vector3(p.x, 0, p.z), ph: 0 });
  }
  for (let i = 0; i < 9; i++) {
    const g = buildBird(), n = 1 + Math.floor(rng() * 24); scene.add(g);
    const b = { g, home: n, state: 'perch', t: 0, dur: 4, from: new THREE.Vector3(), to: new THREE.Vector3(), cool: 10 + rng() * 25, parts: g.userData.parts };
    birds.push(b); perchOn(b, n);
  }
  function roofSpot(n) { const h = houses[n], u = h.userData, ez = (u.d + 0.5) / 2; h.updateMatrixWorld(true); return h.localToWorld(new THREE.Vector3((rng() - 0.5) * 0.6, u.h + u.rh * 0.62 + 0.04, ez * 0.38)); }
  function perchOn(b, n) { b.home = n; b.from.copy(roofSpot(n)); b.g.position.copy(b.from); b.g.rotation.y = rng() * 6; b.state = 'perch'; b.cool = 12 + rng() * 25; }
  let owlFig = null;
  { // Uhu: sitzt in der Birke, die dem Dorf am nächsten steht
    let best = null, bd = 1e9; for (const t of trees) if (t.userData.kind === 'birch') { const d = Math.hypot(t.position.x, t.position.z); if (d < bd && d > 12) { bd = d; best = t; } }
    const g = buildOwl(), px = best ? best.position.x : 16, pz = best ? best.position.z : -16, sc = best ? best.scale.x : 1;
    g.position.set(px, 2.0 * sc + heightAt(px, pz), pz + 0.18 * sc); g.scale.setScalar(0.9); scene.add(g);
    owlFig = { g, name: 'Uhu', owl: true, snowman: false, quotes: ['Uhu! Schon so spät noch unterwegs?', 'Ich sehe alles – auch dein Türchen.', 'Schuhu… die Sterne sind heute besonders schön.'], state: 'idle', hop: 0, wave: 0, idle: 0, blink: 0 };
    g.traverse((o) => { o.userData.fig = owlFig; });
  }
  let hootT = 12;
  function updateAnimals(t, dt) {
    const px = camera.position.x, pz = camera.position.z;
    for (const r of rabbits) {
      const g = r.g, dx = g.position.x - px, dz = g.position.z - pz, dp = Math.hypot(dx, dz);
      if (dp < 4.5 && r.state !== 'flee') { r.state = 'flee'; r.target.set(g.position.x + (dx / (dp || 1)) * 9, 0, g.position.z + (dz / (dp || 1)) * 9); }
      if (r.state === 'sit') { r.timer -= dt; g.position.y = heightAt(g.position.x, g.position.z); r.g.userData.parts.head.rotation.x = Math.sin(t * 6 + r.ph) * 0.08; if (r.timer <= 0) { const a = rng() * 6.283, d = 3 + rng() * 6; r.target.set(g.position.x + Math.cos(a) * d, 0, g.position.z + Math.sin(a) * d); r.state = 'hop'; } }
      else {
        const tx = r.target.x - g.position.x, tz = r.target.z - g.position.z, td = Math.hypot(tx, tz), sp = r.state === 'flee' ? 6.5 : 2.2;
        if (td < 0.4 || Math.hypot(g.position.x, g.position.z) > 92) { r.state = 'sit'; r.timer = 2 + rng() * 5; }
        else {
          const want = Math.atan2(tx, tz); let dy = want - g.rotation.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; g.rotation.y += dy * Math.min(1, dt * 9);
          r.ph += dt * (r.state === 'flee' ? 13 : 8); g.position.x += Math.sin(g.rotation.y) * sp * dt * Math.max(0, Math.sin(r.ph) + 0.35); g.position.z += Math.cos(g.rotation.y) * sp * dt * Math.max(0, Math.sin(r.ph) + 0.35);
          g.position.y = heightAt(g.position.x, g.position.z) + Math.max(0, Math.sin(r.ph)) * 0.28;
          for (const hp of houseObstacles) { const ox = g.position.x - hp.x, oz = g.position.z - hp.z, d = Math.hypot(ox, oz); if (d < 2.7 && d > 0.001) { g.position.x = hp.x + (ox / d) * 2.7; g.position.z = hp.z + (oz / d) * 2.7; } }
        }
      }
    }
    for (const b of birds) {
      const g = b.g, P = b.parts;
      if (b.state === 'perch') {
        b.cool -= dt; P.wingL.rotation.z = P.wingR.rotation.z = 0; g.position.y = b.from.y + Math.sin(t * 3 + b.home) * 0.004; g.rotation.y += Math.sin(t * 0.7 + b.home) * dt * 0.8;
        if (Math.hypot(g.position.x - px, g.position.z - pz) < 5 || b.cool < 0) { let n; do { n = 1 + Math.floor(rng() * 24); } while (n === b.home); b.to.copy(roofSpot(n)); b.nextHome = n; b.t = 0; b.dur = 2.5 + rng() * 2; b.state = 'fly'; b.from.copy(g.position); audio?.chirp?.(); }
      } else {
        b.t += dt; const k = Math.min(1, b.t / b.dur), e = k * k * (3 - 2 * k);
        g.position.lerpVectors(b.from, b.to, e); g.position.y += Math.sin(k * Math.PI) * 6;
        g.rotation.y = Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z); const fl = Math.sin(t * 38 + b.home) * 0.9; if (g.userData.mb) { P.wingL.rotation.z = -(0.9 + fl); P.wingR.rotation.z = 0.9 + fl; } else { P.wingL.rotation.z = fl; P.wingR.rotation.z = -fl; }
        if (k >= 1) { perchOn(b, b.nextHome); }
      }
    }
    if (owlFig) {
      const g = owlFig.g, P = g.userData.parts, dx = px - g.position.x, dz = pz - g.position.z, dist = Math.hypot(dx, dz);
      { let d0 = Math.atan2(dx, dz) - g.rotation.y; while (d0 > Math.PI) d0 -= 6.283; while (d0 < -Math.PI) d0 += 6.283; if (dist < 40) g.rotation.y += d0 * Math.min(1, dt * 1.6); }   // Körper dreht sich langsam zu dir
      const want = Math.atan2(dx, dz) - g.rotation.y; let dy = want; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; P.head.rotation.y += (Math.max(-1.7, Math.min(1.7, dy)) - P.head.rotation.y) * Math.min(1, dt * 3);
      owlFig.blink -= dt; if (owlFig.blink < 0) owlFig.blink = 2.5 + rng() * 3; const bl = owlFig.blink < 0.14 ? 0.1 : 1; P.eyes.forEach((e) => e.scale.y += (bl - e.scale.y) * Math.min(1, dt * 30));
      hootT -= dt; if (hootT < 0) { hootT = 18 + rng() * 25; if (dist < 38) audio?.hoot?.(Math.max(0.2, 1 - dist / 38)); }
    }
  }

  // ---- Namensschilder über den Dorfbewohnern (erscheinen in der Nähe) ----
  const tags = figures.filter((fg) => !fg.owl).map((fg) => { const el = document.createElement('div'); el.className = 'nametag'; el.textContent = fg.name; bubblesEl.append(el); return { fg, el }; });
  const _tv = new THREE.Vector3();
  function updateTags() {
    for (const t of tags) {
      const g = t.fg.g.position, d = Math.hypot(g.x - camera.position.x, g.z - camera.position.z);
      if (mode !== 'walk' || d > 7.5) { if (t.shown) { t.el.style.opacity = 0; t.shown = false; } continue; }
      _tv.set(g.x, g.y + (t.fg.deer ? 2.1 : t.fg.snowman ? 2.05 : 1.95), g.z).project(camera);
      if (_tv.z > 1) { if (t.shown) { t.el.style.opacity = 0; t.shown = false; } continue; }
      t.shown = true;
      t.el.style.left = ((_tv.x * 0.5 + 0.5) * innerWidth) + 'px'; t.el.style.top = ((-_tv.y * 0.5 + 0.5) * innerHeight) + 'px'; t.el.style.opacity = Math.max(0, Math.min(0.9, (7.5 - d) / 2.5));
    }
  }

  // ---- Chor: drei Dorfbewohner singen vor dem Weihnachtsbaum ----
  const carolers = [], noteSprites = [];
  { const noteTex = canvasTex(64, (g, w) => { g.fillStyle = '#fff'; g.font = 'bold 54px serif'; g.textAlign = 'center'; g.fillText('♪', w / 2, 52); });
    let best = { a: 0, c: -1 }; for (let a = 0; a < 6.283; a += 0.1) { const x = Math.cos(a) * 5.4, z = Math.sin(a) * 5.4; let c = 99; for (const b of extraBlockers.concat(blockers)) c = Math.min(c, Math.hypot(b.x - x, b.z - z) - b.r); if (c > best.c) best = { a, c }; }
    const cx = Math.cos(best.a) * 5.4, cz = Math.sin(best.a) * 5.4, cols = [0x2f6fb3, 0xc23b3b, 0x2f9e66];
    for (let i = 0; i < 3; i++) {
      const a = best.a + (i - 1) * 0.2, g = buildVillager({ coat: cols[i], hat: [0xffc83d, 0xe5484d, 0x3fbf7f][i], scarf: 0xffffff });
      g.position.set(Math.cos(a) * 5.4, 0, Math.sin(a) * 5.4); g.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); scene.add(g); carolers.push(g);
      const bk = box(0.3, 0.04, 0.22, lambert(0xf3ead6), 0, 0.82, 0.3); bk.rotation.x = -0.5; g.add(bk); g.userData.parts.armL.rotation.x = -1.0; g.userData.parts.armR.rotation.x = -1.0;
    }
    extraBlockers.push({ x: cx, z: cz, r: 1.5 }); playerBlockers.push({ x: cx, z: cz, r: 1.5 });
    for (let i = 0; i < 10; i++) { const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false })); n.visible = false; n.userData = { life: 0 }; scene.add(n); noteSprites.push(n); }
    carolers.center = { x: cx, z: cz }; }
  let noteT = 0;
  function updateCarolers(t, dt) {
    const c = carolers.center, d = Math.hypot(camera.position.x - c.x, camera.position.z - c.z), near = d < 14;
    carolers.forEach((g, i) => { const P = g.userData.parts; P.head.rotation.z = Math.sin(t * 2 + i) * 0.12; P.head.rotation.x = Math.sin(t * 3.4 + i * 2) * 0.06 * (near ? 1 : 0); g.position.y = Math.max(0, Math.sin(t * 4 + i * 1.7)) * 0.025 * (near ? 1 : 0); });
    if (near) { audio?.carol?.(Math.max(0.25, 1 - d / 14)); noteT -= dt; if (noteT < 0) { noteT = 0.55; const n = noteSprites.find((x) => !x.visible); if (n) { const g = carolers[Math.floor(Math.random() * 3)]; n.position.set(g.position.x, 1.9, g.position.z); n.userData.life = 1; n.userData.dx = (Math.random() - 0.5) * 0.4; n.visible = true; } } }
    for (const n of noteSprites) { if (!n.visible) continue; n.userData.life -= dt * 0.4; if (n.userData.life <= 0) { n.visible = false; continue; } n.position.y += dt * 0.8; n.position.x += n.userData.dx * dt; n.material.opacity = Math.min(1, n.userData.life * 2) * 0.9; n.scale.setScalar(0.5); }
  }

  // ---- Rodelbahn: Schlitten auf dem Hügel, E = losfahren ----
  const sled = { on: false, v: 0, dx: 0, dz: 0, snd: 0, x: 0, z: 0 };
  { let best = { m: -1, a: 0 };
    for (let a = 0; a < 6.283; a += 0.07) { let m = 99; for (let r = 86; r >= 44; r -= 2) { const x = Math.cos(a) * r, z = Math.sin(a) * r; for (const c of treeObs) m = Math.min(m, Math.hypot(c.x - x, c.z - z) - c.r); } if (m > best.m) best = { m, a }; }
    const sx = Math.cos(best.a) * 84, sz = Math.sin(best.a) * 84, sg = new THREE.Group(); sg.position.set(sx, heightAt(sx, sz), sz); sg.rotation.y = Math.atan2(-sx, -sz); scene.add(sg);
    const wd = lambert(0x8a5a2a), rd = lambert(0xc4262e);
    for (const k of [-1, 1]) { sg.add(box(0.07, 0.07, 1.7, lambert(0x4a4f66), k * 0.32, 0.12, 0)); sg.add(box(0.07, 0.3, 0.07, wd, k * 0.32, 0.27, 0.5)); sg.add(box(0.07, 0.3, 0.07, wd, k * 0.32, 0.27, -0.4)); }
    sg.add(box(0.8, 0.07, 1.3, rd, 0, 0.43, 0.05)); for (let i = 0; i < 4; i++) sg.add(box(0.8, 0.02, 0.1, lambert(0xffffff), 0, 0.48, -0.4 + i * 0.3));
    const sgl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff6a5a, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })); sgl.scale.set(2.6, 2.6, 1); sgl.position.y = 0.7; sg.add(sgl);
    sled.x = sx; sled.z = sz; sled.yaw = Math.atan2(sx, sz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), lambert(0x6a4326)); pole.position.set(sx + 1.2, heightAt(sx, sz) + 1.1, sz); scene.add(pole);
    const flagM = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), new THREE.MeshBasicMaterial({ color: hot(0xff4a4a, 1.0), side: THREE.DoubleSide })); flagM.position.set(sx + 1.55, heightAt(sx, sz) + 2.0, sz); scene.add(flagM); sled.flag = flagM;
    things.push({ x: sx, z: sz, r: 3.4, label: '🛷 Rodeln!', action: () => startSled() }); }
  function startSled() {
    if (mode !== 'walk' || uiBlocked()) return; sled.on = true; sled.v = 1.5; sled.snd = 0; player.x = sled.x; player.z = sled.z; player.yaw = sled.yaw; player.pitch = -0.08; wtween = null; player.vx = player.vz = 0; player.jy = 0; player.vy = 0; player.lay = 0;
    sled.dx = -sled.x / Math.hypot(sled.x, sled.z); sled.dz = -sled.z / Math.hypot(sled.x, sled.z); opts.onThing?.('sled-start');
  }
  function rideSled(dt) {
    sled.v = Math.min(17, sled.v + 8.5 * dt);
    const steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x;
    player.x += sled.dx * sled.v * dt + -sled.dz * steer * 3.2 * dt; player.z += sled.dz * sled.v * dt + sled.dx * steer * 3.2 * dt;
    player.bob += sled.v * dt * 1.2; sled.snd -= dt; if (sled.snd < 0) { sled.snd = 0.22; audio?.whoosh?.(); }
    const r = Math.hypot(player.x, player.z);
    player.y = heightAt(player.x, player.z) + 0.95 + Math.sin(player.bob * 3) * 0.03; player.pitch = -0.1 + Math.sin(player.bob * 2) * 0.012;
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    for (const c of treeObs) { const ox = player.x - c.x, oz = player.z - c.z, d = Math.hypot(ox, oz); if (d < c.r) { player.x = c.x + (ox / d) * c.r; player.z = c.z + (oz / d) * c.r; sled.v *= 0.6; } }
    if (r < 43 || keys.has('Escape')) { sled.on = false; player.vx = sled.dx * sled.v * 0.5; player.vz = sled.dz * sled.v * 0.5; opts.onThing?.('sled-end'); }
  }

  // ---- Heiße Schokolade am Marktstand ----
  { const dir = new THREE.Vector3(-stall.x, 0, -stall.z).normalize();
    things.push({ x: stall.x + dir.x * 2.8, z: stall.z + dir.z * 2.8, r: 2.2, label: '☕ Heiße Schokolade bestellen', action: () => { puff(new THREE.Vector3(stall.x, 2.4, stall.z), 8); audio?.pop?.(); opts.onThing?.('cocoa'); } }); }

  // ---- Sieben goldene Sterne zum Finden ----
  const stars = [], starFound = new Set();
  { let saved = []; try { saved = JSON.parse(localStorage.getItem('stars') || '[]'); } catch { /* egal */ }
    saved = [...new Set([...saved, ...(opts.progress?.stars || [])])]; try { localStorage.setItem('stars', JSON.stringify(saved)); } catch { /* egal */ }   // auf anderem Gerät Gefundenes übernehmen
    const spots = [];
    { const h = houses[13], u = h.userData; spots.push({ x: h.position.x, z: h.position.z, y: u.h + u.rh + 0.55 }); }                                  // auf einem Dachfirst
    { let big = null; for (const t of trees) if (t.userData.kind === 'spruce' && (!big || t.scale.x > big.scale.x) && Math.hypot(t.position.x, t.position.z) < 70) big = t; if (big) spots.push({ x: big.position.x, z: big.position.z, y: big.position.y + 3.5 * big.scale.x + 0.4 }); }   // höchster Baum
    spots.push({ x: snowmanBuild.ig.x + (snowmanBuild.ig.x > 0 ? 3 : -3), z: snowmanBuild.ig.z + 3, y: 0.6 });                                              // hinter dem Iglu
    spots.push({ x: pond.x - (pond.x / (Math.hypot(pond.x, pond.z) || 1)) * (pond.r + 1.0), z: pond.z - (pond.z / (Math.hypot(pond.x, pond.z) || 1)) * (pond.r + 1.0), y: 0.7 });   // am Teichufer
    spots.push({ x: stall.x, z: stall.z, y: 3.2 });                                                                                                         // auf dem Marktstand
    { let best = { h: -1, x: 0, z: 0 }; for (let r = 58; r < 86; r += 2) for (let a = 0; a < 6.283; a += 0.12) { const x = Math.cos(a) * r, z = Math.sin(a) * r, hh = heightAt(x, z); if (hh > best.h) best = { h: hh, x, z }; } spots.push({ x: best.x, z: best.z, y: best.h + 0.8 }); }   // höchster Hügel
    { const o = owlFig.g.position; spots.push({ x: o.x + 1.6, z: o.z + 1.0, y: 0.7 }); }                                                                  // bei der Eule
    spots.forEach((p, i) => {
      const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); scene.add(g);
      const m = new THREE.Mesh(starGeometry(0.34, 0.15, 0.12), new THREE.MeshBasicMaterial({ color: hot(0xffd24a, 1.5) })); g.add(m);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd060, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(2.4, 2.4, 1); g.add(gl);
      const st = { g, m, gl, i, x: p.x, z: p.z, y: p.y, found: saved.includes(i) }; if (st.found) { g.visible = false; starFound.add(i); } stars.push(st);
    });
  }
  function updateStars(t) {
    for (const st of stars) {
      if (st.found) continue; st.m.rotation.y = t * 1.6; st.g.position.y = st.y + Math.sin(t * 2 + st.i) * 0.1; st.gl.material.opacity = 0.55 + Math.sin(t * 3 + st.i * 2) * 0.25;
      if (Math.hypot(camera.position.x - st.x, camera.position.z - st.z) < 3.2 && mode === 'walk') {
        st.found = true; starFound.add(st.i); st.g.visible = false; puff(st.g.position, 14); audio?.pop?.();
        try { localStorage.setItem('stars', JSON.stringify([...starFound])); } catch { /* egal */ }
        opts.onThing?.('star', { i: st.i, found: starFound.size, total: stars.length });
        if (starFound.size === stars.length) { fireworks(0, 0, 7); opts.onThing?.('allstars', special); }
      }
    }
  }

  // ---- Weihnachts-Disco (Konami-Code) ----
  let discoT = 0;
  function disco(sec = 14) { discoT = sec; fireworks(0, 0, 4); }
  function updateDisco(t, dt) {
    if (discoT <= 0) return; discoT -= dt; const hue = (t * 0.6) % 1;
    for (const L of lamps) { const fl = L.userData.flicker; fl.halo.material.color.setHSL((hue + L.position.x * 0.02) % 1, 0.9, 0.6); fl.pool.material.color.setHSL((hue + L.position.z * 0.02) % 1, 0.9, 0.5); }
    orns.forEach((o, i) => o.material.color.setHSL((hue + i * 0.05) % 1, 0.9, 0.55).multiplyScalar(1.0));
    for (const fg of figures) if (!fg.orbit && Math.random() < dt * 0.9) { fg.hop = 1; fg.wave = 1.2; }
    if (discoT <= 0) { for (const L of lamps) { const fl = L.userData.flicker; fl.halo.material.color.set(0xffcf80); fl.pool.material.color.copy(hot(0xffb55a, 0.85)); } }
  }

  // ---- Feuerwerk über dem Dorf ----
  const fwPool = [], fwQueue = [];
  for (let i = 0; i < 320; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sp.visible = false; sp.userData = { life: 0, v: new THREE.Vector3(), rocket: false }; scene.add(sp); fwPool.push(sp); }
  let fwI = 0;
  const FW_COLS = [0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6, 0xffffff];
  function fireworks(x = 0, z = 0, n = 4) { for (let i = 0; i < n; i++) fwQueue.push({ at: clock.elapsedTime + i * 0.7 + 0.1, x: x + (Math.random() - 0.5) * 22, z: z + (Math.random() - 0.5) * 22, y: 22 + Math.random() * 14, col: pick(FW_COLS) }); }
  function updateFireworks(t, dt) {
    for (let i = fwQueue.length - 1; i >= 0; i--) {
      const q = fwQueue[i]; if (t < q.at) continue; fwQueue.splice(i, 1);
      const col = new THREE.Color(q.col), second = new THREE.Color(pick(FW_COLS));
      for (let k = 0; k < 70; k++) { const sp = fwPool[fwI++ % fwPool.length], d = sp.userData, a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1), sp0 = 7 + Math.random() * 6;
        sp.position.set(q.x, q.y, q.z); d.v.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)).multiplyScalar(sp0); d.life = 1; sp.material.color.copy(k % 3 ? col : second).multiplyScalar(1.3); sp.visible = true; }
      audio?.pop?.();
    }
    for (const sp of fwPool) { if (!sp.visible) continue; const d = sp.userData; d.life -= dt * 0.55; if (d.life <= 0) { sp.visible = false; continue; } d.v.multiplyScalar(1 - dt * 1.4); d.v.y -= 4 * dt; sp.position.addScaledVector(d.v, dt); sp.material.opacity = Math.min(1, d.life * 1.5); sp.scale.setScalar(0.55 + d.life * 0.9); }
  }
  things.push({ x: 0, z: 0, r: 5.3, label: '🎆 Feuerwerk zünden', action: () => { fireworks(0, 0, 5); opts.onThing?.('fireworks'); } });

  // Klicken / Tippen
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  const pickables = [...Object.values(houses), ...figures.map((f) => f.g), moon, ...rabbits.map((r) => r.g), owlFig.g];
  function pick3d(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, true).find((h) => h.object.userData.fig || h.object.userData.doorN || h.object.userData.moon);
    return hit ? (hit.object.userData.doorN ? { ...hit.object.userData, dist: hit.distance } : hit.object.userData) : null;
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved > 8 || dt > 600) return;
    const u = locked() ? pick3d(innerWidth / 2, innerHeight / 2) : pick3d(e.clientX, e.clientY);
    if (!u) {
      if (sleigh.visible && ray.intersectObject(sleigh, true).length) { santaHo(); return; }
      if (mode === 'walk' && e.pointerType === 'touch' && !uiBlocked()) {   // Handy: auf den Boden tippen = dorthin gehen
        const gp = new THREE.Vector3(); if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), gp)) {
          const dx = gp.x - player.x, dz = gp.z - player.z, dist = Math.hypot(dx, dz);
          if (dist > 1.2 && dist < 40) { wtween = { t: 0, dur: Math.max(0.6, dist / 3.8), x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1: gp.x, z1: gp.z, yaw1: Math.atan2(-dx, -dz), pitch1: Math.max(-0.1, Math.min(0.1, player.pitch)), collide: true }; player.vx = player.vz = 0; }
        }
        return;
      }
      if (mode === 'walk' && e.pointerType === 'mouse' && !locked() && !uiBlocked()) { try { canvas.requestPointerLock?.(); } catch { /* egal */ } }   // Klick ins Leere: Maus fangen
      return;
    }
    if (u.fig) { if (u.fig.owl) audio?.hoot?.(0.9); say(u.fig, randomQuote(u.fig)); onFigureClick?.(u.fig); } else if (u.doorN) { if (mode !== 'walk' || u.dist < 5.5) onDoorClick(u.doorN); } else if (u.moon) { moonWink = 1; opts.onThing?.('moon', phaseName); }
  });
  let hoverN = null, lastMove = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || locked() || performance.now() - lastMove < 60) return; lastMove = performance.now();
    const u = pick3d(e.clientX, e.clientY); hoverN = u?.doorN || null; canvas.style.cursor = u ? 'pointer' : 'grab';
  });

  // Nachbearbeitung: Leuchten (Bloom)
  // MSAA ist der teuerste Regler (HalfFloat-Ziel): bei hoher Pixeldichte (>= 1.5) sind Kanten ohnehin fein, dort reichen 2 Samples
  const msaa0 = small || renderer.getPixelRatio() >= 1.5 || innerWidth * innerHeight * renderer.getPixelRatio() ** 2 > 2.4e6 ? 2 : 4;   // auch bei sehr großen Fenstern nur 2 Samples
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: msaa0 }));
  const setMsaa = (n) => { for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt.samples !== n) { rt.samples = n; rt.dispose(); } };
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.65, 0.55, 1.0);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  // Shader parallel im Treiber übersetzen lassen, solange der Ladebildschirm noch steht (statt beim ersten Bild nacheinander)
  try { renderer.compileAsync(scene, camera).catch(() => {}); } catch { /* ältere Treiber: dann eben beim ersten Bild */ }

  const PIXEL_BUDGET = 3.2e6;
  function resize() {
    const w = innerWidth, h = innerHeight;
    { const pr = renderer.getPixelRatio(), area = w * h * pr * pr; if (area > PIXEL_BUDGET) renderer.setPixelRatio(Math.max(0.6, pr * Math.sqrt(PIXEL_BUDGET / area))); }   // riesige Fenster (Ultrawide/4K): Pixelmenge deckeln, sonst ist die GPU beim Blick in den (überlappungsreichen) Himmel überlastet
    renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    bloom.setSize(w, h);   // Leuchten rechnet in CSS-Pixeln, nicht in Geräte-Pixeln: wirkt auf jedem Display gleich und spart auf Retina/4K bis zu 3/4 der Bloom-Arbeit
    camera.aspect = w / h; setFov(baseFov);
  }
  let rsz = 0, lastW = 0, lastH = 0;   // Fenster ziehen löst viele resize-Ereignisse aus; jedes baut alle Zielpuffer (Bloom-Stufen, MSAA) neu auf
  const resizeSoon = () => { if (!rsz) rsz = requestAnimationFrame(() => { rsz = 0; if (innerWidth !== lastW || innerHeight !== lastH) { lastW = innerWidth; lastH = innerHeight; resize(); } }); };
  addEventListener('resize', resizeSoon); lastW = innerWidth; lastH = innerHeight; resize();

  function screenPos(n) {
    const p = houses[n].position.clone(); p.y = 1.2; p.project(camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, visible: p.z < 1 };
  }

  const sleigh = buildSleigh(); sleigh.visible = false; scene.add(sleigh);
  let nextSleigh = 14;
  const santaFig = { g: sleigh, name: 'Weihnachtsmann', quotes: ['Ho ho ho! Frohe Weihnachten!', 'Ho ho ho! Ich habe etwas für dich dabei!', 'Schnell, fang das Geschenk!'], snowman: false, state: 'idle', hop: 0, wave: 0, idle: 0 };
  const gifts = []; let giftCool = 0;
  const GIFT_MSGS = special.gifts && special.gifts.length ? special.gifts : ['Ein Gutschein für eine Umarmung 🤗 – jederzeit einlösbar.', 'Ein Wunsch ist frei! ✨ Sag ihn mir heute noch.', 'Eine Tafel Schokolade 🍫 wartet im Küchenschrank auf dich.', 'Ein Abend nur für dich: Du bestimmst, was wir machen. 🎬', 'Ein heißer Kakao mit Sahne ☕ – frisch gemacht.'];
  function santaHo() {
    say(santaFig, pick(santaFig.quotes)); audio?.chirp?.(); if (giftCool > 0) return; giftCool = 25;
    const gm = new THREE.Group(); gm.add(box(0.5, 0.42, 0.5, lambert(0xe5484d), 0, 0.21, 0)); gm.add(box(0.52, 0.07, 0.1, lambert(0xffd25a), 0, 0.3, 0)); gm.add(box(0.1, 0.43, 0.52, lambert(0xffd25a), 0, 0.21, 0));
    const gg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd060, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); gg.scale.set(2, 2, 1); gg.position.y = 0.3; gm.add(gg);
    camera.getWorldDirection(_fwd); let tx = player.x + _fwd.x * 4, tz = player.z + _fwd.z * 4;
    for (const hp of houseObstacles) { const ox = tx - hp.x, oz = tz - hp.z, d = Math.hypot(ox, oz); if (d < 3.4 && d > 0.01) { tx = hp.x + (ox / d) * 3.4; tz = hp.z + (oz / d) * 3.4; } }
    gm.position.copy(sleigh.position); scene.add(gm); gifts.push({ g: gm, from: sleigh.position.clone(), to: new THREE.Vector3(tx, heightAt(tx, tz), tz), t: 0, landed: false, thing: null });
  }
  function updateGifts(dt) {
    giftCool = Math.max(0, giftCool - dt);
    for (const g of gifts) {
      if (g.landed) { g.g.rotation.y += dt * 0.6; continue; }
      g.t += dt / 3.2; const k = Math.min(1, g.t); g.g.position.lerpVectors(g.from, g.to, k * k); g.g.rotation.y += dt * 3;
      if (k >= 1) { g.landed = true; puff(g.to.clone().setY(g.to.y + 0.2), 10);
        g.thing = { x: g.to.x, z: g.to.z, r: 2.6, label: '🎁 Geschenk vom Weihnachtsmann öffnen', action: () => { scene.remove(g.g); things.splice(things.indexOf(g.thing), 1); gifts.splice(gifts.indexOf(g), 1); puff(g.to.clone().setY(g.to.y + 0.6), 16); opts.onThing?.('gift', pick(GIFT_MSGS)); } };
        things.push(g.thing); }
    }
  }

  // Foto speichern (nur die 3D-Szene, ohne Bedienelemente)
  function photo() { return new Promise((res) => { draw(); canvas.toBlob((b) => res(b), 'image/png'); }); }

  // Spielschleife
  const clock = { elapsedTime: 0, _last: null, getDelta() { const n = performance.now(), d = this._last == null ? 0 : (n - this._last) / 1000; this._last = n; this.elapsedTime += d; return d; } };   // eigene Uhr (THREE.Clock ist veraltet)
  const weather = { base: [0.55, 0.85, 1.0, 0.7, 1.25, 0.95, 0.45][(dD || 1) % 7], cur: 1, target: 1, next: 90, storm: false, until: 0 }; weather.target = weather.base; weather.cur = weather.base;
  let gust = 0.5, moonWink = 0, heartLook = 0, heartDone = false;
  // Läuft das Dorf auf einem schwachen Gerät ruckelig, schalten wir nach ein paar Sekunden schrittweise Effekte ab.
  // Leistung: Auflösung passt sich fließend an (zu langsam -> etwas weniger Pixel, wieder schnell -> zurück), erst danach werden Effekte gekürzt
  const perf = { frames: 0, t0: 0, level: 0, bad: 0, warm: 0, auto: !navigator.webdriver, cap: renderer.getPixelRatio(), dpr: renderer.getPixelRatio() };
  const applyDpr = () => { renderer.setPixelRatio(perf.dpr); resize(); };
  function degrade() {
    perf.level++;
    if (perf.level === 1) { setMsaa(Math.min(msaa0, 2)); bloom.strength = 0.4; perf.cap = Math.min(perf.cap, 1.25); perf.dpr = Math.min(perf.dpr, perf.cap); fSnow.visible = false; }
    else if (perf.level === 2) { setMsaa(0); bloom.enabled = false; perf.cap = 1; perf.dpr = Math.min(perf.dpr, 1); snowGeo.setDrawRange(0, 900); }
    else return;
    applyDpr(); console.info('Qualität reduziert auf Stufe', perf.level);
  }
  const _pSph = new THREE.Sphere(), _pFr = new THREE.Frustum(), _pM = new THREE.Matrix4();
  let skip = 0, bulbLast = 0; const modalEl = document.getElementById('modal');
  // Robust: ein Fehler in einem Bild darf die Schleife nicht stilllegen (sonst bleibt nur die Hintergrundfarbe stehen);
  // scheitert die Nachbearbeitung (Bloom/MSAA), wird direkt gezeichnet
  let plain = false, frameErrs = 0;
  const draw = () => { if (plain) { renderer.setRenderTarget(null); renderer.render(scene, camera); } else composer.render(); };
  function frame() {
    try { frameBody(); } catch (e) { if (++frameErrs <= 3) console.error('Bildfehler:', e); }
    requestAnimationFrame(frame);
  }
  function frameBody() {
    // Solange ein Türchen-Fenster offen ist, wird das Dorf dahinter nur sparsam gezeichnet (schont Akku, Minispiele laufen flüssig)
    if (!modalEl.hidden && (skip++ % 10) !== 0) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, now = performance.now();
    if (perf.auto) {   // erst nach 6 s Aufwärmzeit messen; bei offenem Türchen-Fenster nicht messen
      if (!perf.warm) perf.warm = now + 6000;
      if (now > perf.warm && modalEl.hidden) {
        perf.frames++;
        if (now - perf.t0 > 2500) {
          if (perf.t0) {
            const fps = perf.frames / ((now - perf.t0) / 1000);
            if (fps < 30) { if (perf.dpr > 0.85) { perf.dpr = Math.max(0.8, perf.dpr * 0.88); applyDpr(); } else if (fps < 22 && perf.level < 2 && ++perf.bad >= 2) { perf.bad = 0; degrade(); } }
            else { perf.bad = 0; if (fps >= 56 && perf.dpr < perf.cap) { perf.dpr = Math.min(perf.cap, perf.dpr * 1.1); applyDpr(); } }
          }
          perf.t0 = now; perf.frames = 0;
        }
      } else { perf.t0 = 0; perf.frames = 0; }
    }
    if (tween) {
      tween.t += dt; const k = Math.min(1, tween.t / tween.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      controls.target.lerpVectors(tween.fromT, tween.toT, e); camera.position.lerpVectors(tween.fromP, tween.toP, e);
      if (k >= 1) tween = null;
    }
    if (mode === 'orbit') controls.update(); else updateWalk(dt);
    for (const f of figures) updateFigure(f, dt);
    updateBubbles(now);
    auroraMat.uniforms.t.value = t;
    gust = 0.5 + 0.5 * Math.sin(t * 0.13) * Math.sin(t * 0.37 + 1);
    if (!weather.storm && t > weather.next) { weather.storm = true; weather.target = 2.2; weather.until = t + 40; opts.onThing?.('blizzard', true); }
    else if (weather.storm && t > weather.until) { weather.storm = false; weather.target = weather.base; weather.next = t + 170 + rng() * 140; opts.onThing?.('blizzard', false); }
    weather.cur += (weather.target - weather.cur) * Math.min(1, dt * 0.45);
    gust = Math.min(1.7, gust + Math.max(0, weather.cur - 1) * 0.7);
    { const k = Math.max(0, Math.min(1, (weather.cur - 1) / 1.2)); scene.fog.near = 42 - k * 30; scene.fog.far = 115 - k * 62; snowGeo.setDrawRange(0, Math.floor(SNOW * Math.max(0.15, Math.min(1, weather.cur)))); snowPts.material.size = 0.2 + k * 0.1; }
    twinkle.material.opacity = 0.55 + 0.45 * Math.sin(t * 2.3);
    updateBalls(dt); updateFireworks(t, dt); updateAnimals(t, dt); updateTags(); updateCarolers(t, dt); updateGifts(dt); updateStars(t); updateDisco(t, dt); if (iglooPeek.group && iglooPeek.group.visible) iglooPeek.update(t);
    for (let pi = 0; pi < 3; pi++) { const m = snowmanBuild.parts[pi]; if (!m) break; const g = m.userData.grow; if (g !== undefined) m.scale.setScalar(m.scale.x + (g - m.scale.x) * Math.min(1, dt * 7) + (g && m.scale.x < 0.99 ? 0.001 : 0)); }
    if (moonWink > 0) { moonWink = Math.max(0, moonWink - dt * 0.9); const k = 1 + Math.sin(moonWink * Math.PI) * 0.18; moon.scale.setScalar(34 * k); moonGlow.material.opacity = 0.22 + Math.sin(moonWink * Math.PI) * 0.4; }
    if (!heartDone && mode === 'walk') { camera.getWorldDirection(_fwd); heartLook = _fwd.dot(d0) > 0.95 ? heartLook + dt : Math.max(0, heartLook - dt); if (heartLook > 2.5) { heartDone = true; shoot.next = t; opts.onThing?.('heart', special); } }
    for (const sp of sparkPool) { const d = sp.userData; if (!sp.visible) continue; d.life -= dt * 0.55; if (d.life <= 0) { sp.visible = false; continue; } d.v.y -= 2.2 * dt; sp.position.addScaledVector(d.v, dt); sp.material.opacity = Math.min(0.7, d.life * 1.1); sp.scale.setScalar(d.sc * (0.5 + d.life)); }
    if (strings.mesh && Math.floor(t * 8) !== strings.last) { strings.last = Math.floor(t * 8); const cc = new THREE.Color(); for (let i = 0; i < strings.n; i++) { cc.copy(hot(strings.cols[i], 1.05 + 0.7 * (0.5 + 0.5 * Math.sin(t * 3 + i * 0.9)))); strings.mesh.setColorAt(i, cc); } strings.mesh.instanceColor.needsUpdate = true; }
    advent.candles.forEach((c, i) => { if (c.flame.visible) { const k = 1 + Math.sin(t * 11 + i * 2) * 0.12 + Math.sin(t * 27 + i) * 0.08; c.flame.scale.set(1, k, 1); c.gl.material.opacity = 0.7 * k; } });
    audio?.update({ gust, fireDist: Math.hypot(camera.position.x - fire.x, camera.position.z - fire.z), sleighDist: sleigh.visible ? camera.position.distanceTo(sleigh.position) : null });
    for (const c of clouds) { const u = c.userData; u.a += u.sp * dt * (0.5 + gust); c.position.set(Math.cos(u.a) * u.R, u.y, Math.sin(u.a) * u.R); }
    if (shoot.t < 0 && t > shoot.next) {   // Sternschnuppe
      const az = rng() * 6.283, el = 0.5 + rng() * 0.6; shoot.from.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(330);
      shoot.dir.set(-Math.sin(az), -0.35, Math.cos(az)).normalize(); shoot.t = 0; streak.visible = true;
    } else if (shoot.t >= 0) {
      shoot.t += dt; const k = shoot.t / 0.9; streak.position.copy(shoot.from).addScaledVector(shoot.dir, k * 200); streak.lookAt(camera.position); streak.material.opacity = Math.sin(Math.min(1, k) * Math.PI);
      streak.rotation.z = Math.atan2(shoot.dir.y, 1) ; if (k >= 1) { shoot.t = -1; streak.visible = false; shoot.next = t + 9 + rng() * 16; }
    }
    pondFx.acc += dt;
    if (pondFx.acc > 0.1 && pondFx.tctx) {
      pondFx.acc = 0; const { S, tctx } = pondFx;
      _pSph.center.set(pond.x, 0, pond.z); _pSph.radius = pond.r; _pFr.setFromProjectionMatrix(_pM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (!_pFr.intersectsSphere(_pSph)) { pondFx.last.length = 0; }   // Teich nicht im Bild: Eisspuren (3 Leinwände à 512², Textur-Upload) nicht neu malen
      else {
      figures.forEach((fg, i) => { if (!fg.orbit) return; const x = ((fg.g.position.x - pond.x) / pond.r + 1) / 2 * S, y = ((fg.g.position.z - pond.z) / pond.r + 1) / 2 * S, l = pondFx.last[i];
        if (l) { tctx.strokeStyle = 'rgba(255,255,255,.5)'; tctx.lineWidth = 2.2; tctx.lineCap = 'round'; tctx.beginPath(); tctx.moveTo(l[0], l[1]); tctx.lineTo(x, y); tctx.stroke(); } pondFx.last[i] = [x, y]; });
      tctx.globalCompositeOperation = 'destination-out'; tctx.fillStyle = 'rgba(0,0,0,.012)'; tctx.fillRect(0, 0, S, S); tctx.globalCompositeOperation = 'source-over';
      pondFx.dctx.drawImage(pondFx.base, 0, 0); pondFx.dctx.drawImage(pondFx.trail, 0, 0); pondFx.tex.needsUpdate = true; }
    }

    // Lagerfeuer: flackernde Flammen, Funken, Licht
    fire.flames.forEach((fl, i) => {
      const k = 1 + Math.sin(t * (9 + i * 3) + i) * 0.14 + Math.sin(t * 23 + i * 5) * 0.06;
      fl.scale.set(1 + Math.sin(t * 7 + i) * 0.1, k, 1 + Math.cos(t * 8 + i) * 0.1); fl.rotation.y = t * (1 + i);
    });
    fire.light.intensity = 15 + Math.sin(t * 13) * 3 + Math.sin(t * 31) * 2;
    { const S = fire.sparks;
      for (let i = 0; i < S.n; i++) {
        S.life[i] += dt * (0.35 + (i % 5) * 0.08); if (S.life[i] > 1) S.life[i] = 0;
        const l = S.life[i];
        S.pos[i * 3] = Math.sin(i * 7.1 + l * 3) * 0.35 * (1 + l); S.pos[i * 3 + 1] = 0.8 + l * 3.2; S.pos[i * 3 + 2] = Math.cos(i * 5.3 + l * 3) * 0.35 * (1 + l);
      }
      S.geo.attributes.position.needsUpdate = true; }

    // Weihnachtsmann-Schlitten: fliegt alle ~60 s einmal tief über das Dorf
    if (t >= nextSleigh) {
      const p = (t - nextSleigh) / 17;
      if (p > 1) { sleigh.visible = false; nextSleigh = t + 55 + rng() * 30; }
      else {
        sleigh.visible = true;
        sleigh.position.set(-120 + p * 240, 20 + Math.sin(p * 9) * 1.2 + Math.sin(p * Math.PI) * 3, -26 + p * 8);
        sleigh.rotation.set(0, Math.atan2(-8 / 240, 1) * 0 - 0.03, Math.sin(p * 9) * 0.04);
        sleigh.userData.deer.forEach((d, i) => d.userData.parts.legs.forEach((l, k) => { l.rotation.x = Math.sin(t * 8 + i + k) * 0.6; }));
      }
    }

    const bulbTick = t - bulbLast > 0.08; if (bulbTick) bulbLast = t;   // Lichterketten nur ~12x pro Sekunde neu färben (spart Buffer-Uploads)
    for (let n = 1; n <= 24; n++) {
      const h = houses[n], u = h.userData;
      u.doorAngle += (u.doorTarget - u.doorAngle) * Math.min(1, dt * 4); u.pivot.rotation.y = u.doorAngle;
      u.hover += ((hoverN === n ? 1 : 0) - u.hover) * Math.min(1, dt * 10); h.scale.setScalar(1 + u.hover * 0.04);
      // Türschild: pulsierendes Leuchten, wenn das Türchen offen werden darf
      const pulse = 0.5 + Math.sin(t * 3 + n) * 0.5;
      if (u.state !== 'locked') { u.halo.material.opacity = u.state === 'available' ? 0.45 + pulse * 0.45 : 0.18; if (u.haloState !== u.state) { u.haloState = u.state; u.halo.material.color.set(u.state === 'opened' ? 0x6dffb0 : 0xffd25a); } }
      u.plaque.scale.setScalar(u.state === 'available' ? 1 + pulse * 0.06 : 1);
      // Rauch
      if (u.on) for (const s of u.smoke) {
        const ph = (t * 0.18 + s.userData.phase) % 1;
        s.position.set(s.userData.x + ph * 0.5 + Math.sin(t + s.userData.phase * 9) * 0.08, s.userData.y0 + ph * 2.4, s.userData.z);
        const sc = 0.3 + ph * 1.0; s.scale.set(sc, sc, 1); s.material.opacity = u.on ? (1 - ph) * Math.min(1, ph * 6) * 0.4 : 0;
      }
      if (u.gift.visible) { u.gift.position.y = 0.1 + Math.abs(Math.sin(t * 2 + n)) * 0.06; u.gift.rotation.y = Math.sin(t + n) * 0.25; }
      if (u.on && bulbTick) { for (let i = 0; i < u.bulbs.length; i++) { _bc.copy(u.bulbs[i].on).multiplyScalar(0.72 + 0.28 * Math.sin(t * 3 + i * 0.9 + n)); u.bulbInst.setColorAt(i, _bc); } u.bulbInst.instanceColor.needsUpdate = true; }
      if (u.catEyes) { const bl = Math.sin(t * 0.9 + n * 3) > 0.985 ? 0.1 : 1; u.catEyes.forEach((e) => { e.scale.y = bl; }); }
      if (u.vane) u.vane.rotation.y = Math.sin(t * 0.5 + n) * 1.2 + t * 0.15;
      if (u.deco) u.deco.rotation.y = Math.sin(t * 0.9 + n) * 0.5;
      if (u.shake > 0) { u.shake -= dt; h.rotation.z = Math.sin(u.shake * 50) * 0.03; if (u.shake <= 0) h.rotation.z = 0; }
    }

    for (let i = 0; i < trees.length; i++) { const tr = trees[i]; tr.rotation.z = Math.sin(t * 0.7 + i * 1.3) * (0.008 + gust * 0.016) * tr.userData.sway; tr.rotation.x = Math.cos(t * 0.55 + i) * 0.008 * tr.userData.sway; }
    star.rotation.y = Math.atan2(camera.position.x, camera.position.z) + Math.sin(t * 0.9) * 0.25;   // Stern zeigt immer zur Kamera (nie als Balken von der Seite) starGlow.material.opacity = 0.32 + Math.sin(t * 3) * 0.08;
    orns.forEach((o, i) => o.scale.setScalar(0.92 + Math.sin(t * 2 + i) * 0.08));
    treeBulbs.forEach((b, i) => { const k = 0.55 + 0.45 * Math.sin(t * 3.2 - i * 0.35); b.scale.setScalar(0.6 + k * 0.9); });
    for (const L of lamps) { const fl = L.userData.flicker, k = 1 + Math.sin(t * 7 + fl.ph) * 0.04 + Math.sin(t * 19 + fl.ph * 2) * 0.03; fl.halo.material.opacity = 0.55 * k; fl.spark.scale.setScalar(0.75 * k); fl.pool.material.opacity = 0.38 * k; }
    treeLight.intensity = 40 + Math.sin(t * 5) * 3;
    glitter.material.opacity = 0.65 + Math.sin(t * 2.2) * 0.25;

    const arr = snowGeo.attributes.position.array, cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < SNOW; i++) {
      let y = arr[i * 3 + 1] - sSpeed[i] * dt * (0.7 + weather.cur * 0.5); arr[i * 3] += Math.sin(t + i) * 0.003 + gust * dt * 1.6;
      if (y < 0) { y += SY; arr[i * 3] = cx + (rng() - 0.5) * SX; arr[i * 3 + 2] = cz + (rng() - 0.5) * SX; }
      arr[i * 3 + 1] = y;
    }
    snowGeo.attributes.position.needsUpdate = true;
    { const fa = fGeo.attributes.position.array, gx = camera.position.x, gy = Math.max(0, camera.position.y - 5), gz = camera.position.z;
      for (let i = 0; i < FSN; i++) {
        let y = fa[i * 3 + 1] - fSpd[i] * dt; fa[i * 3] += Math.sin(t * 0.8 + i) * 0.006;
        if (y < gy) { y += FY; fa[i * 3] = gx + (rng() - 0.5) * FX; fa[i * 3 + 2] = gz + (rng() - 0.5) * FX; }
        else if (y > gy + FY) y -= FY;
        fa[i * 3 + 1] = y;
      }
      fGeo.attributes.position.needsUpdate = true; }

    try { draw(); } catch (e) { console.error('Nachbearbeitung fehlgeschlagen, zeichne ohne:', e); plain = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; draw(); }
  }
  requestAnimationFrame(frame);

  function figurePos(i) { const f = figures[i].g.position, p = new THREE.Vector3(f.x, f.y + 0.9, f.z).project(camera); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight }; }
  // Hilfen für Tests/Screenshots: Orte im Dorf ansteuern, Schlitten sofort starten
  // Glüh-Sprites, die unten im Boden stecken, würden dort hart abgeschnitten (sichtbare Kante) -> so weit anheben, dass sie auf dem Boden aufliegen
  { const v = new THREE.Vector3(); scene.updateMatrixWorld(true); scene.traverse((o) => { if (!o.isSprite || !o.visible || o.material.blending !== THREE.AdditiveBlending) return; o.getWorldPosition(v); const gh = heightAt(v.x, v.z), clip = gh + 0.02 - (v.y - o.scale.y / 2); if (clip > 0.03 && clip < 2) o.position.y += clip; }); }
  const features = { pond, fire: { x: fire.x, z: fire.z }, stall, lamps: lampSpots, things: things.map((t) => ({ x: t.x, z: t.z, label: t.label })) };
  function lookAtPoint(x, z, dist = 9, height = 5) {
    const inward = new THREE.Vector3(-x, 0, -z).normalize();   // Blick von der Dorfmitte aus auf den Ort
    controls.target.set(x, 1, z); camera.position.set(x + inward.x * dist, height, z + inward.z * dist); controls.autoRotate = false; tween = null; controls.update();
  }
  const callSleigh = () => { nextSleigh = clock.elapsedTime; };
  return { setDoorStates, focusDoor, shakeDoor, controls, screenPos, figurePos, features, lookAtPoint, callSleigh, sleighPos: () => sleigh.position.clone(),
    debug: () => ({ snow: snowmanBuild.stage, jy: player.jy, balls: balls.filter((b) => b.visible).length, angels: angelMeshes.length, lay: player.lay }), owlPos: () => owlFig.g.position.clone(), rabbitXZ: (i) => ({ x: rabbits[i].g.position.x, z: rabbits[i].g.position.z }), birdPos: (i) => birds[i].g.position.clone(), blizzard: () => { weather.next = 0; }, moonPhase: () => ({ phase, name: phaseName }), weatherNow: () => ({ cur: weather.cur, storm: weather.storm, base: weather.base }), photo, startSled, stopSled: () => { sled.on = false; }, sledOn: () => sled.on, callSantaGift: () => santaHo(), carolerPos: () => carolers.center, giftsCount: () => gifts.length, disco, getProgress: () => ({ stars: [...starFound], snowman: snowmanBuild.stage }), getStars: () => ({ found: starFound.size, total: stars.length }), starPos: (i) => ({ x: stars[i].x, z: stars[i].z }), fireworks, throwBall, jump, angel, setCountdown, setAdvent, interact, figureXZ: (i) => ({ x: figures[i].g.position.x, z: figures[i].g.position.z }), hideBeams: () => { let n = 0; scene.traverse((o) => { if (o.isMesh && o.material.side === THREE.DoubleSide && o.material.blending === THREE.AdditiveBlending && o.material.opacity === 0.16) { o.visible = false; n++; } }); return n; }, drawStats: () => { renderer.info.reset(); renderer.render(scene, camera); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }, triAudit: () => { const m = new Map(); scene.traverse((o) => { if (!(o.isMesh || o.isPoints) || !o.visible) return; const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); const key = g.type + ":" + Math.round(t / (o.isInstancedMesh ? o.count : 1)) + (o.isInstancedMesh ? "x" + o.count : ""); const e = m.get(key) || { n: 0, t: 0 }; e.n++; e.t += t; m.set(key, e); }); return [...m.entries()].sort((a, b) => b[1].t - a[1].t).slice(0, 18).map(([k, v]) => k + " meshes=" + v.n + " tris=" + Math.round(v.t)); }, spriteAudit: () => { const out = [], v = new THREE.Vector3(); scene.traverse((o) => { if (!o.isSprite || !o.visible) return; o.getWorldPosition(v); const sy = o.scale.y * (o.material.rotation ? 1 : 1), bottom = v.y - sy / 2, gh = heightAt(v.x, v.z); if (bottom < gh - 0.02 && v.y > -50) out.push({ x: +v.x.toFixed(1), y: +v.y.toFixed(2), z: +v.z.toFixed(1), sy: +sy.toFixed(2), sx: +o.scale.x.toFixed(2), op: +o.material.opacity.toFixed(2), clip: +(gh - bottom).toFixed(2) }); }); return out; }, stats: () => { let m = 0, sp = 0, inst = 0; scene.traverse((o) => { if (o.isMesh) { m++; if (o.isInstancedMesh) inst++; } else if (o.isSprite) sp++; }); return { meshes: m, instanced: inst, sprites: sp }; }, spriteLoad: () => { let v = 0, z = 0, add = 0, mv = 0, mz = 0; scene.traverse((o) => { if (!o.visible) return; let p = o.parent, hid = false; while (p) { if (!p.visible) { hid = true; break; } p = p.parent; } if (hid) return; if (o.isSprite) { v++; if (o.material.opacity < 0.01) z++; if (o.material.blending === THREE.AdditiveBlending) add++; } else if (o.isMesh && !o.isInstancedMesh) { mv++; if (o.material.transparent && o.material.opacity < 0.01) mz++; } }); return { spritesVisible: v, spritesZeroOpacity: z, additive: add, meshesVisible: mv, meshesZeroOpacity: mz }; }, stats0: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geoms: renderer.info.memory.geometries, tex: renderer.info.memory.textures }), setMode, getMode: () => mode, setPlayer: (x, z, yaw, pitch = -0.05) => { player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; wtween = null; }, getPlayer: () => ({ x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch }), nearDoor: () => nearN, houseInfo: (n) => ({ x: houses[n].position.x, z: houses[n].position.z }) };
}
