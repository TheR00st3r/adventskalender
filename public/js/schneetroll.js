// Der Schneetroll Brummel wohnt in der runden Haupthalle hinten in der Gletscherhöhle: weiches Fell (Schalen-Fell: mehrere leicht aufgeblähte, ausgestanzte Hüllen),
// Teestube in der Mitte, Bett, Regal, Truhe und Holz an der Wand. Er geht zwischen seinen Plätzen umher, kommt neuem Besuch entgegen und schenkt am Tisch Tee ein. Ablauf: begrüßen → Tee trinken → (fünf Lichtwesen am Weg berührt) Geschenk → kraulen.
// Ereignisse (Album): troll, trolltea, trollgift. Fortschritt in localStorage 'troll'.
import * as THREE from 'three';
import { TROLL_DANCE } from './songs.js';

const SHELLS = 7;
let _noise; const noiseTex = () => _noise ||= (() => {   // Fellhärchen: viele helle Punkte auf dunklem Grund, die Schalen stanzen sie aus
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'lighten';
  let s = 12345; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {   // Haarbüschel: weiche Punkte unterschiedlicher Höhe; mit steigender Schale bleiben nur die hohen, schmaler werdenden übrig (spitz auslaufende, unterschiedlich lange Strähnen)
    const x = r() * 256, y = r() * 256, R = 2 + r() * 2.6, v = 105 + r() * 150 | 0;
    for (const [dx, dy] of [[0, 0], [-256, 0], [256, 0], [0, -256], [0, 256]]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); q.addColorStop(0, `rgb(${v},${v},${v})`); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(x + dx - R, y + dy - R, 2 * R, 2 * R); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
let _lock; const lockTex = () => _lock ||= (() => {   // Zottelsträhnen (Troll): große, senkrecht gestreckte, sich überlappende Büschel statt feiner Punkte, dicht und ohne Körnung
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'lighten';
  let s = 4242; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    const x = r() * 256, y = r() * 256, R = 4 + r() * 5, L = 1.6 + r() * 1.6, v = 90 + r() * 165 | 0, tilt = (r() - 0.5) * 0.5;
    for (const [dx, dy] of [[0, 0], [-256, 0], [256, 0], [0, -256], [0, 256]]) { g.save(); g.translate(x + dx, y + dy); g.rotate(tilt); g.scale(1, L); const q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, `rgb(${v},${v},${v})`); q.addColorStop(0.6, `rgb(${v * 0.55 | 0},${v * 0.55 | 0},${v * 0.55 | 0})`); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(-R, -R, 2 * R, 2 * R); g.restore(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
let _mot; const mottleTex = () => _mot ||= (() => {   // Fellzeichnung: weiche dunkle und helle Flecken, dazu feine Strähnen (jede Schale zeigt dasselbe Muster, so bleibt es beim Fell stehen)
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 128, 128);
  let s = 777; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const x = r() * 128, y = r() * 128, R = 6 + r() * 16, v = r() < 0.55 ? 185 : 255; for (const [dx, dy] of [[0, 0], [-128, 0], [128, 0], [0, -128], [0, 128]]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); q.addColorStop(0, `rgba(${v},${v},${v},0.3)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } }
  for (let i = 0; i < 900; i++) { const v = r() < 0.5 ? 150 + r() * 40 : 225 + r() * 30; g.strokeStyle = `rgba(${v},${v},${v},0.35)`; g.lineWidth = 0.8; const x = r() * 128, y = r() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 3 + r() * 5); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const _mats = {}, shells = [];   // shells: alle Haar-Hüllen, nur in der Nähe sichtbar (Bildrate)
const shellMat = (color, k, len, ao, open) => _mats[color + '_' + k + '_' + len + '_' + ao + '_' + open] ||= (() => {   // k 0 = Haut, bis 1 = Haarspitzen; ao: dunkle Haarwurzeln, helle Spitzen (Tiefe statt Watte); open: vorn (+z) wird das Fell zum Gesicht hin kürzer und liegt flach an
  const c = new THREE.Color(color), m = new THREE.MeshLambertMaterial({ map: mottleTex(), color: c.clone().multiplyScalar(ao ? 0.78 + 0.42 * k : (0.92 + 0.25 * k) * 1.2), emissive: c.clone().multiplyScalar(ao ? 0.12 + 0.1 * k : 0.3), alphaMap: k ? (ao ? lockTex() : noiseTex()) : null, alphaTest: k ? (ao ? 0.06 + 0.6 * k * k : 0.12 + 0.5 * k) : 0 });   // ao: innen fast geschlossen (dicht), erst außen lichten sich die Strähnen
  if (k) { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n float fm = ${open ? '1.0 - smoothstep(0.6, 0.88, normal.z)' : '1.0'};\n transformed += normal * (${(len * k).toFixed(4)} * fm - (1.0 - fm) * 0.03) + vec3(0.0, -${(len * k * k * (ao ? 1.15 : 0.9)).toFixed(4)} * fm, 0.0);`); }; m.customProgramCacheKey = () => 'fur' + k + '_' + len + '_' + ao + '_' + open; }
  return m;
})();
export function fur(parent, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, uv = 5, len = 0.11, reg = shells, ao = 0, open = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.set(sx, sy, sz);
  const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * uv * 2, u.getY(i) * uv);
  const n = ao ? 10 : SHELLS;   // Troll: mehr Schalen, damit lange Strähnen nicht in Scheiben zerfallen
  for (let k = 0; k <= n; k++) { const m = new THREE.Mesh(geo, shellMat(color, k / n, len, ao, open)); g.add(m); if (k) reg.push(m); }
  parent.add(g); return g;
}
const smooth = (parent, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, extra = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, ...extra })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m; };
const sph = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
const pawGeo = (s) => {   // Bärentatze: breit, unten drei herausgeformte Fingerballen, innen (Richtung -s) ein Daumen; alles eine Fläche
  const g = new THREE.SphereGeometry(1, 48, 36), P = g.attributes.position, v = new THREE.Vector3(), n = new THREE.Vector3(), A = 0.11, B = 0.115, C = 0.085;
  const G = (x, y, z, bx, by, bz, w) => Math.exp(-((x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2) / (2 * w * w));
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); n.set(v.x / A, v.y / B, v.z / C).normalize(); v.set(v.x * A, v.y * B, v.z * C);
    let d = 0.065 * G(v.x, v.y, v.z, -s * 0.1, -0.035, 0.055, 0.032);   // Daumen vorn innen
    for (const k of [-1, 0, 1]) d += 0.045 * G(v.x, v.y, v.z, s * 0.01 + k * 0.06, -0.11, 0.03, 0.028);   // Fingerballen nebeneinander, von vorn sichtbar
    for (const k of [-0.5, 0.5]) d -= 0.02 * G(v.x, v.y, v.z, s * 0.01 + k * 0.06, -0.1, 0.04, 0.013);   // Furchen zwischen den Fingern
    v.addScaledVector(n, d); P.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
};

export function createSnowTroll({ parent, hall, player, playerBlockers, things, audio, hearts, onThing, toast, glowTex, wisps }) {
  // hall: Mitte und Boden der Haupthalle, yaw dreht den Hallenraum (+z zeigt zum Eingang), r = Radius bis zur Wand
  const den = new THREE.Group(); den.position.set(hall.x, hall.y, hall.z); den.rotation.y = hall.yaw; parent.add(den);
  const cy = Math.cos(hall.yaw), sy = Math.sin(hall.yaw);
  const toW = (x, z) => ({ x: hall.x + cy * x + sy * z, z: hall.z - sy * x + cy * z }), toL = (x, z) => { const dx = x - hall.x, dz = z - hall.z; return { x: cy * dx - sy * dz, z: sy * dx + cy * dz }; };
  const root = new THREE.Group(); den.add(root);
  const T = new THREE.Group(); root.add(T);
    // ---- Körper: gedrungener, leicht gebeugter Eistroll mit kurzem, dichtem, anliegendem Fell, hellem Gesicht mit großen Augen und rosa Backen, zwei runden Hörnchen ----
  const FUR = 0xc4d6e8, LIGHT = 0xeef6fc, SKIN = 0xc4d8f0, HORN = 0xf3e6cf;
  const F = (p, geo, c, x, y, z, sx, sy, sz, uv, len, open = 0) => fur(p, geo, c, x, y, z, sx, sy, sz, Math.min(uv, 3), len * 0.4, shells, 1, open);   // kurzes Fell dicht am Körper, schattierte Wurzeln
  const hunch = new THREE.Group(); hunch.rotation.x = 0.08; T.add(hunch);
  const body = F(hunch, sph(0.62), FUR, 0, 0.72, 0.0, 1.1, 1.05, 0.84, 5, 0.16);   // in der Tiefe flacher: kein runder Ball hinter dem Kopf
  F(hunch, sph(0.45), LIGHT, 0, 0.6, 0.3, 1, 1.15, 0.6, 4, 0.12);   // heller Bauch
  F(hunch, sph(0.4), FUR, 0, 0.98, -0.14, 1.3, 0.7, 0.62, 5, 0.16);   // breiter Rücken zwischen den Schultern (liegt im Körper, kein Höcker)
  const head = new THREE.Group(); head.position.set(0, 1.28, 0.3); hunch.add(head);   // Kopf sitzt tief und vorn zwischen den Schultern
  // Kopf aus einem Stück: Ellipsoid, vorn nackte Gesichtshaut mit herausgeformtem Stirnwulst, Augenhöhlen, Backen, Knollennase und Schnauze.
  // Mund und Nasenlöcher sind in die Haut eingeformt (Vertiefung + dunkle Farbe), hinten und seitlich wächst das Fell aus derselben Fläche.
  const sk = { emissive: 0x6a7698, emissiveIntensity: 0.45 };
  const HA = 0.5, HB = 0.42, HC = 0.44, HZ = -0.02, SS = THREE.MathUtils.smoothstep;   // Halbachsen und Mitte des Kopfes
  const G = (x, y, bx, by, w) => Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (2 * w * w));
  const smile = (x) => -0.225 + 2.6 * x * x;   // Mundlinie
  const sculpt = (x, y) => {   // Höhe über dem Ellipsoid und Farbanteile an (x, y) im Kopfraum
    const no = G(x, y, 0, -0.03, 0.05), m = Math.exp(-((y - smile(x)) ** 2) / (2 * 0.0125 ** 2)) * (1 - SS(Math.abs(x), 0.125, 0.145));
    let d = 0.1 * G(x, y, 0, -0.03, 0.055) + 0.05 * G(x, y, 0, -0.13, 0.1) - 0.018 * m, ch = 0, br = 0, so = 0;
    for (const s of [-1, 1]) { const c = G(x, y, s * 0.235, -0.1, 0.06), b = G(x, y, s * 0.16, 0.17, 0.06), e = G(x, y, s * 0.17, 0.06, 0.055); d += 0.04 * c + 0.008 * b - 0.035 * e; ch = Math.max(ch, c); br = Math.max(br, b); so = Math.max(so, e); }
    return { d, no, ch, br, so, dark: m };
  };
  const surf = (x, y) => HZ + HC * Math.sqrt(Math.max(0, 1 - (x / HA) ** 2 - (y / HB) ** 2)) + sculpt(x, y).d;   // Tiefe der Haut an (x, y), zum Einsetzen von Augen und Hauern
  { const g = new THREE.SphereGeometry(1, 112, 80), P = g.attributes.position, cols = [], v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(), K = (h) => new THREE.Color(h);
    const furC = K(FUR).multiplyScalar(0.78), skin = K(SKIN), nose = K(0xf08aa2), blush = K(0xff9fb6), brow = K(0xe6f0fa), sock = K(0xa9c2e2), dark = K(0x4a2038);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.set(v.x / HA, v.y / HB, v.z / HC).normalize(); v.set(v.x * HA, v.y * HB, v.z * HC);
      const fm = SS(n.z, 0.6, 0.88), q = sculpt(v.x, v.y), front = SS(n.z, 0.2, 0.5);   // fm wie beim Fell („open“): 1 = Haut, 0 = Fell
      v.addScaledVector(n, q.d * front); P.setXYZ(i, v.x, v.y, v.z);
      c.copy(skin).lerp(nose, Math.min(1, q.no * 1.3)).lerp(blush, q.ch * 0.75).lerp(brow, q.br * 0.35).lerp(sock, q.so * 0.3).lerp(dark, Math.min(1, q.dark * 1.8));
      c.lerp(furC, 1 - fm); cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
    smooth(head, g, 0xffffff, 0, 0, HZ, 1, 1, 1, { ...sk, vertexColors: true });
    const fg = sph(1, 40, 28); fg.scale(HA, HB, HC);
    F(head, fg, FUR, 0, 0, HZ, 1, 1, 1, 5, 0.15, 1).children[0].removeFromParent(); }   // Fell wächst aus der Kopfhaut (eigene Grundschicht unnötig), zum Gesicht hin kürzer
  for (const s of [-1, 1]) {
    const ear = smooth(head, sph(0.13, 16, 12), FUR, s * 0.5, 0.12, -0.04, 1.35, 0.8, 0.4); ear.rotation.set(0, -s * 0.35, s * 0.3);   // runde, abstehende Ohren (keine Stacheln: nur die Hörner sind spitz)
    smooth(ear, sph(0.09, 14, 10), SKIN, 0, -0.01, 0.075, 1, 1, 0.6, sk);   // Ohrmuschel: sitzt vorn im Ohr (Kind des Ohrs, dreht und skaliert mit)
    const hn = smooth(head, new THREE.CapsuleGeometry(0.055, 0.09, 6, 14), HORN, s * 0.2, 0.44, 0.06, 1, 1, 1, { emissive: 0x4a4030 }); hn.rotation.z = -s * 0.35;   // runde Hörnchen
    const br = smooth(head, new THREE.CapsuleGeometry(0.022, 0.075, 4, 10), LIGHT, s * 0.175, 0.21, surf(s * 0.175, 0.21) + 0.012, 1, 1, 1, { emissive: 0x8fa6c4 }); br.rotation.set(-0.35, 0, Math.PI / 2 - s * 0.12);   // hochgezogene, weiche Brauen
  }
  const eyes = [], lids = [];   // große runde Augen mit viel Pupille; beim Blinzeln und Freuen werden daraus kleine Bögen
  for (const s of [-1, 1]) {
    const ex = s * 0.17, ey = 0.055, R = 0.105, e = new THREE.Group(); e.position.set(ex, ey, surf(ex, ey) - R + 0.055); head.add(e); eyes.push(e);
    smooth(e, sph(R, 28, 20), 0xffffff, 0, 0, 0, 1, 1, 1, { emissive: 0xc8dcf0, emissiveIntensity: 0.3 });
    smooth(e, sph(0.08, 24, 14), 0x5aa9e6, -s * 0.008, -0.004, R - 0.022, 1, 1, 0.4, { emissive: 0x2a6aa0, emissiveIntensity: 0.5 });
    smooth(e, sph(0.06, 20, 12), 0x141c30, -s * 0.008, -0.004, R - 0.004, 1, 1, 0.4);   // Pupille deutlich vor der Iris (sonst flimmert sie aus der Ferne)
    for (const [x, y, r] of [[0.022, 0.026, 0.02], [-0.022, -0.024, 0.01]]) smooth(e, sph(r, 10, 8), 0xffffff, -s * 0.008 + x, y, R + 0.016, 1, 1, 0.5, { emissive: 0xffffff });
    const lid = smooth(head, new THREE.TorusGeometry(0.062, 0.011, 6, 18, Math.PI), 0x5a4058, ex, ey - 0.025, surf(ex, ey) + 0.03); lid.rotation.x = -0.1; lid.visible = false; lids.push(lid);
  }
  // lange Arme mit großen Pranken, breite Füße
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.62, 1.02, 0.06); hunch.add(a); F(hunch, sph(0.3), FUR, s * 0.5, 1.0, 0.0, 1, 0.95, 1, 4, 0.14); a.rotation.x = -0.3; F(a, sph(0.18), FUR, s * 0.09, -0.24, 0.05, 1.1, 1.7, 1.1, 4, 0.08);
    F(a, sph(0.13), FUR, s * 0.1, -0.55, 0.08, 1.1, 0.55, 1.1, 3, 0.1);   // Fellmanschette: Arm geht ohne Absatz in die Tatze über
    const h = new THREE.Group(); h.position.set(s * 0.1, -0.7, 0.1); h.rotation.x = 0.35; a.add(h);   // Tatze aus einem Stück, Finger leicht nach vorn gekrümmt
    smooth(h, pawGeo(s), SKIN, 0, 0, 0, 1, 1, 1, sk);
    a.rotation.z = s * 0.05; return a; });
  const feet = [-1, 1].map((s) => { const g = new THREE.Group(); T.add(g); F(g, sph(0.26), FUR, s * 0.32, 0.14, 0.18, 1, 0.6, 1.4, 3, 0.1); for (const k of [-1, 0, 1]) smooth(g, sph(0.05, 10, 8), SKIN, s * 0.32 + k * 0.09, 0.06, 0.52, 1, 0.7, 1.2, sk); return g; });   // Füße mit Zehen
  T.scale.setScalar(1.18);

  // ---- Wohnung in der Halle (Hallenraum: +z zum Eingang, Wand bei R): Teestube in der Mitte, Fellbett, Regal, Truhe, Holzvorrat an der Wand ----
  const wy = (x, z) => Math.atan2(x, z);   // Möbel an der Wand: lange Seite (x) entlang der Wand, +z zur Wand
  const put = (g, x, y, z, yaw = wy(x, z)) => { g.position.set(x, y, z); g.rotation.y = yaw; den.add(g); return g; };
  const grp = () => new THREE.Group();
  const blocks = [];   // Möbel, an denen der Besucher nicht vorbeiläuft (Weltkoordinaten)
  const block = (x, z, r) => { const p = toW(x, z); blocks.push({ x: p.x, z: p.z, r }); };
  const TABLE = { x: 0, z: 0.2 };
  const set = put(grp(), TABLE.x, 0, TABLE.z, 0);
  smooth(set, new THREE.CylinderGeometry(1.6, 1.6, 0.03, 32), 0x8a2f3a, 0, 0.02, -0.4, 1, 1, 1);   // Teppich
  smooth(set, new THREE.TorusGeometry(1.45, 0.03, 6, 32), 0xe8c872, 0, 0.04, -0.4, 1, 1, 1).rotation.x = Math.PI / 2;
  smooth(set, new THREE.CylinderGeometry(0.42, 0.38, 0.04, 18), 0x7a5432, 0, 0.42, 0, 1, 1, 1);
  smooth(set, new THREE.CylinderGeometry(0.05, 0.07, 0.4, 8), 0x7a5432, 0, 0.22, 0, 1, 1, 1);
  const kettle = new THREE.Group(); kettle.position.set(0.05, 0.44, -0.1); set.add(kettle);   // Kessel: kippt beim Einschenken zur Tasse des Besuchers
  smooth(kettle, new THREE.SphereGeometry(0.15, 14, 10), 0xb8c0c8, 0, 0.14, 0, 1, 0.9, 1, { emissive: 0x20262c });
  smooth(kettle, new THREE.CylinderGeometry(0.02, 0.035, 0.14, 6), 0xb8c0c8, 0.17, 0.16, 0, 1, 1, 1).rotation.z = -0.9;   // Tülle
  smooth(kettle, new THREE.TorusGeometry(0.1, 0.012, 6, 12, Math.PI), 0x3a3a3a, 0, 0.26, 0, 1, 1, 1);
  const cups = [-1, 1].map((s) => { const c = grp(); c.position.set(s * 0.24, 0.48, 0.1); set.add(c); smooth(c, new THREE.LatheGeometry([[0, -0.04], [0.045, -0.04], [0.06, 0.036], [0.058, 0.04], [0.053, 0.038], [0.049, 0], [0, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 16), 0xf2ece0, 0, 0, 0, 1, 1, 1);   // offener Becher mit Rand, der Tee steht sichtbar darunter
    smooth(c, new THREE.CircleGeometry(0.0525, 16).rotateX(-Math.PI / 2), 0xc4793a, 0, 0.026, 0, 1, 1, 1); return c; });
  [[-0.95, 0.55, 0x3f6f8f], [0, 1.0, 0xe0b050], [0.95, 0.55, 0x6f8f5a]].forEach(([x, z, c]) => smooth(set, new THREE.CylinderGeometry(0.24, 0.26, 0.13, 14), c, x, 0.09, z));   // Sitzkissen für Besuch
  const SEAT = { x: 0, z: -1.25 };   // Brummels großes Fellkissen, gegenüber dem Besuch
  fur(den, sph(1, 18, 10), 0x9a7a5a, SEAT.x, 0.1, SEAT.z, 0.62, 0.2, 0.55, 4, 0.08);
  block(TABLE.x, TABLE.z, 0.55);
  const BED = { x: -4.4, z: -2.9 };
  { const g = put(grp(), BED.x, 0, BED.z);
    smooth(g, sph(1, 20, 10), 0x6b4a34, 0, 0.12, 0, 1.25, 0.22, 0.8); fur(g, sph(1, 18, 10), 0xa9805a, 0, 0.17, 0, 1.2, 0.24, 0.75, 4, 0.08);
    [[0xb5483f, -0.55], [0x3f6f8f, 0], [0xe0b050, 0.55]].forEach(([c, d], i) => { smooth(g, sph(0.22, 12, 8), c, d, 0.4, 0.42, 1.2, 0.55, 1).rotation.y = i; });   // Kissen an der Wandseite
    smooth(g, new THREE.BoxGeometry(1.1, 0.07, 0.7), 0x7a3b4a, 0.25, 0.38, -0.1).rotation.set(0.05, 0.3, 0.04);   // Decke
    smooth(g, new THREE.CylinderGeometry(0.9, 0.9, 0.02, 20), 0xd8c8b0, 0, 0.015, -1.2, 1.3, 1, 0.7); }   // Bettvorleger
  block(BED.x, BED.z, 1.15);
  const SHELF = { x: 1.8, z: -5.6 };
  { const sh = put(grp(), SHELF.x, 0, SHELF.z);
    for (const y of [0.05, 0.6, 1.15]) smooth(sh, new THREE.BoxGeometry(1.6, 0.05, 0.32), 0x7a5432, 0, y, 0);
    smooth(sh, new THREE.BoxGeometry(1.6, 1.25, 0.03), 0x5a3c24, 0, 0.6, 0.16); [-0.78, 0.78].forEach((x) => smooth(sh, new THREE.BoxGeometry(0.05, 1.22, 0.3), 0x6a4628, x, 0.6, 0));
    [0x8a2f3a, 0x2f5a7a, 0xc9a24a, 0x4f7a4a, 0x6a4a8a, 0x8a5a2a].forEach((c, i) => smooth(sh, new THREE.BoxGeometry(0.08, 0.3 - (i % 2) * 0.05, 0.2), c, -0.68 + i * 0.1, 0.22 - (i % 2) * 0.025, 0));   // Bücher
    smooth(sh, new THREE.BoxGeometry(0.28, 0.06, 0.2), 0x2f5a7a, 0.1, 0.11, 0).rotation.y = 0.3;
    [[0.25, 0xffb347], [0.45, 0x9be08a], [0.65, 0xff8ad8]].forEach(([x, c]) => smooth(sh, new THREE.CylinderGeometry(0.08, 0.08, 0.16, 10), c, x, 0.16, 0, 1, 1, 1, { emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));   // Gläser mit Eisblumen-Sirup
    [[-0.5, 0xf2ece0], [-0.2, 0xb8c0c8]].forEach(([x, c]) => smooth(sh, new THREE.CylinderGeometry(0.06, 0.07, 0.16, 8), c, x, 0.71, 0));
    smooth(sh, sph(0.14, 12, 8), 0xf4f8ff, 0.4, 0.77, 0, 1, 1, 1); smooth(sh, sph(0.1, 12, 8), 0xf4f8ff, 0.4, 0.96, 0, 1, 1, 1); smooth(sh, new THREE.ConeGeometry(0.02, 0.08, 6), 0xff8a3a, 0.4, 0.97, -0.1).rotation.x = -Math.PI / 2;   // kleiner Schneemann
    smooth(sh, new THREE.TorusGeometry(0.12, 0.03, 6, 14), 0xc9a24a, -0.3, 1.3, 0.1); }   // Kranz obendrauf
  block(SHELF.x, SHELF.z, 0.9);
  const CHEST = { x: 4.0, z: -3.9 };
  { const ch = put(grp(), CHEST.x, 0, CHEST.z); smooth(ch, new THREE.BoxGeometry(0.8, 0.42, 0.46), 0x6a4628, 0, 0.21, 0);
    const lid = smooth(ch, new THREE.CylinderGeometry(0.23, 0.23, 0.8, 12, 1, false, 0, Math.PI), 0x7a5432, 0, 0.42, 0); lid.rotation.set(0, 0, Math.PI / 2);
    smooth(ch, new THREE.BoxGeometry(0.82, 0.05, 0.1), 0xc9a24a, 0, 0.32, -0.23); }
  block(CHEST.x, CHEST.z, 0.6);
  const WOOD = { x: 5.4, z: -0.6 };
  { const lg = put(grp(), WOOD.x, 0, WOOD.z); for (let i = 0; i < 12; i++) smooth(lg, new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8), i % 3 ? 0x7a5432 : 0x8a6440, (i % 4) * 0.21 - 0.32, 0.11 + Math.floor(i / 4) * 0.19, 0).rotation.x = Math.PI / 2; }
  block(WOOD.x, WOOD.z, 0.6);
  // kein eigenes Licht: eine wechselnde Lichterzahl ließe alle Shader neu übersetzen. Das Höhlenlicht wird hier warm (gletscher.js)
  if (glowTex) {   // Lichterkette in drei Bögen an der Rückwand, Hängelaternen über dem Tisch, Kerzen
    const gl = (c, x, y, z, sc, op, p = den) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(sc); sp.position.set(x, y, z); p.add(sp); return sp; };
    const cols = [0xffd08a, 0xff9ab0, 0x9ad0ff, 0xb8f0a0];
    for (let i = 0; i <= 36; i++) { const u = i / 36, a = -1.35 + u * 2.7, x = 6.2 * Math.sin(a), z = -6.2 * Math.cos(a), y = 2.7 - 0.4 * Math.sin((u * 3 % 1) * Math.PI); gl(cols[i % 4], x, y, z, 0.3, 0.9); smooth(den, sph(0.03, 6, 4), cols[i % 4], x, y, z, 1, 1, 1, { emissive: cols[i % 4] }); }
    for (const q of [-1, 1]) { const g = put(grp(), q * 2.2, 2.4, 0.8, 0); smooth(g, new THREE.CylinderGeometry(0.008, 0.008, 3, 4), 0x333333, 0, 1.6, 0); smooth(g, new THREE.CylinderGeometry(0.11, 0.14, 0.24, 6), 0x6a5a48, 0, 0, 0, 1, 1, 1, { emissive: 0x3a2a18 }); smooth(g, sph(0.09, 8, 6), 0xffd9a0, 0, 0, 0, 1, 1, 1, { emissive: 0xffb050 }); gl(0xffb870, 0, 0, 0, 1.1, 0.5, g); }
    for (const [dx, dz] of [[-0.15, -0.15], [0.02, 0.27], [0.25, -0.12]]) { smooth(set, new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6), 0xf2ece0, dx, 0.49, dz); gl(0xffcf80, dx, 0.59, dz, 0.18, 0.7, set); }
  }
  const steam = [];
  if (glowTex) for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff4e0, transparent: true, opacity: 0, depthWrite: false })); set.add(sp); steam.push(sp); }
  const me = { x: 0, z: 0, r: 0.75 }; playerBlockers?.push(...blocks, me);

  // ---- Tagesablauf: Brummel geht zwischen seinen Plätzen hin und her (Wege um den Tisch herum) und tut dort etwas ----
  const SPOTS = { seat: { ...SEAT, look: TABLE }, shelf: { x: 1.6, z: -4.6, look: SHELF }, bed: { x: -3.2, z: -2.1, look: BED }, wood: { x: 4.3, z: -0.4, look: WOOD }, chest: { x: 3.2, z: -3.0, look: CHEST } };
  const HUB = { x: 0, z: -3.1 };
  const segD = (a, b, p) => { const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)); return Math.hypot(a.x + dx * k - p.x, a.z + dz * k - p.z); };
  const route = (to) => (segD(pos, to, TABLE) < 1.3 && Math.hypot(to.x - HUB.x, to.z - HUB.z) > 0.5 ? [HUB, to] : [to]);
  const pos = { x: SPOTS.seat.x, z: SPOTS.seat.z };
  let yaw = 0, path = [], task = 'seat', doT = 6, walkPh = 0, sit = 1, busy = null;

  // ---- Gespräch ----
  const rec = (() => { try { return JSON.parse(localStorage.getItem('troll') || '{}'); } catch { return {}; } })();
  const save = () => { try { localStorage.setItem('troll', JSON.stringify(rec)); } catch { /* privat */ } };
  let wave = 0, happy = 0, tea = 0, pour = 0, dance = 0, tune = null, beat = 0, noticed = false, wasIn = false, fun = 0, chat = 0;
  const step = () => (rec.pet ? 3 : rec.tea ? 2 : rec.met ? 1 : 0);
  const thing = { x: 0, z: 0, see: { x: 0, z: 0 }, r: 3.2, w: 1.2, label: '', action };
  const CHAT = [
    '🧌 „Weißt du, warum das Eis hier leuchtet? Es hat das Polarlicht von tausend Wintern gespeichert. Nachts summt es manchmal.“',
    '🧌 „Die Murmeltiere draußen schnarchen lauter als ich. Behaupten sie jedenfalls.“',
    '🧌 „Im Regal steht mein Lieblingsbuch: ‚Hundert Arten, Schnee zu kuscheln‘. Ich bin bei Art siebenundachtzig.“',
    '🧌 „Früher war ich ein ganz griesgrämiger Troll. Dann hat mir jemand Tee gebracht. Seitdem koche ich ihn selbst.“',
    '🧌 „Wenn du ganz leise bist, hörst du den Gletscher wandern. Ganz langsam. Wie ich morgens.“',
    '🧌 „In der Truhe? Nur Socken. Sehr große Socken. Und ein Geheimnis. Vor allem Socken.“',
  ];
  const FUN = ['🤗 Brummel kraulen', '💃 Mit Brummel tanzen', '💬 Mit Brummel plaudern'];
  const label = () => { const s = step(); thing.label = s === 0 ? '👋 Schneetroll begrüßen' : s === 1 ? '🍵 Tee trinken' : s === 2 ? (wisps() >= 5 ? '🎁 Geschenk annehmen' : '💬 Mit dem Schneetroll reden') : FUN[fun % 3]; };
  const heart = (n) => { const p = toW(pos.x, pos.z); hearts?.({ x: p.x, y: hall.y + 1.6, z: p.z }, n); };
  function action() {
    const s = step();
    if (s === 0) { rec.met = 1; save(); wave = 2.5; busy = null; audio?.troll?.(); onThing?.('troll'); toast('🧌 „Brrrummel! Ein Besucher! Ich bin Brummel. Hier unten ist es kuschelig – komm, setz dich zu mir. Ich mache uns Tee.“', 7000); }
    else if (s === 1) { rec.tea = 1; save(); busy = 'tea'; task = 'seat'; doT = 12; path = route(SPOTS.seat); onThing?.('trolltea'); toast('🍵 Brummel stapft zu seinem Kissen und schenkt Eisblumentee ein. Er duftet nach Zimt und Tannennadeln – und wärmt bis in die Zehenspitzen.', 7000); }
    else if (s === 2) {
      if (wisps() >= 5) { rec.pet = 1; save(); audio?.wisp?.(); heart(10); happy = 4; busy = null; onThing?.('trollgift'); toast('🎁 „Du hast meine Lichtfreunde besucht! Hier, ein Stück Gletscherherz – es leuchtet, wenn dir kalt ist.“ Brummel strahlt.', 8000); }
      else { wave = 1.5; toast('🧌 „Draußen am Weg tanzen kleine Lichtwesen. Sie sind meine Freunde – berühre fünf von ihnen, dann habe ich ein Geschenk für dich.“ (' + wisps() + '/5)', 7000); }
    } else {
      const k = fun++ % 3;
      if (k === 0) { audio?.troll?.(); heart(5); happy = 2.5; toast('🧌 „Brrr… genau da, hinter dem Ohr.“ Brummel brummt so tief, dass die Eiszapfen klingeln.', 4000); }
      else if (k === 1) { tune?.stop(); dance = TROLL_DANCE.total; beat = 0; path = []; tune = audio?.trollDance?.(TROLL_DANCE); heart(4); toast('💃 Brummel stampft im Takt, und die Eiszapfen klingen mit. „Brumm-di-brumm, links herum!“', 5000); }
      else { wave = 1; toast(CHAT[chat++ % CHAT.length], 7000); }
    }
    label();
  }
  label(); things?.push(thing);

  // ---- Bewegung ----
  const SPEED = 1.1, turn = (want, dt, k = 4) => { let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * k); return Math.abs(d); };
  let blink = 2, furOn = true, show = true;
  function tick(t, dt) {
    const pw = toL(player.x, player.z), dh = Math.hypot(pw.x, pw.z), far = Math.hypot(player.x - hall.x, player.z - hall.z);
    if (dance > 0 && far > hall.r + 6) { dance = 0; tune?.stop(); }   // wer hinausgeht, beendet den Tanz
    show = far < 32; den.visible = show; if (!show) return;
    const dP = Math.hypot(pw.x - pos.x, pw.z - pos.z), near = dP < 8; if (near !== furOn) { furOn = near; for (const m of shells) m.visible = near; }
    const inHall = dh < hall.r + 0.5;
    if (inHall && !wasIn) {   // Besucher kommt herein: zuerst neugierig entgegen, später ein Winken
      if (!rec.met && !noticed) { noticed = true; busy = 'meet'; toast('🧌 „Hm? Wer stapft denn da durch meine Höhle?“', 3500); audio?.troll?.(); }
      else if (rec.met) { wave = 2; toast(['🧌 „Da bist du ja wieder!“', '🧌 „Brummel freut sich! Komm rein, es ist warm.“', '🧌 „Oh, Besuch! Der Tee ist noch heiß.“'][Math.floor(t) % 3], 3000); }
    }
    wasIn = inHall;
    // nächstes Ziel
    if (busy === 'meet') { const k = Math.max(0, dP - 1.9) / (dP || 1), g = { x: pos.x + (pw.x - pos.x) * k, z: pos.z + (pw.z - pos.z) * k }, r = Math.hypot(g.x, g.z); if (r > 5) { g.x *= 5 / r; g.z *= 5 / r; } path = dP > 2.2 ? [g] : []; if (dP <= 2.2) { busy = null; wave = 2.5; task = 'stand'; doT = 8; } }
    else if (!path.length && !busy) { doT -= dt; if (doT < 0 && dP > 3.5) { const ks = Object.keys(SPOTS).filter((k) => k !== task); task = ks[Math.floor(Math.random() * ks.length)]; path = route(SPOTS[task]); doT = 7 + Math.random() * 6; } }
    const hold = !busy && dP < 2.6 && path.length;   // steht der Besucher dicht davor, bleibt Brummel stehen und schaut ihn an
    let moving = false;
    if (path.length && !hold && dance <= 0) {
      const g = path[0], dx = g.x - pos.x, dz = g.z - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.08) path.shift();
      else { sit = Math.max(0, sit - dt * 2); if (sit <= 0 && turn(Math.atan2(dx, dz), dt, 5) < 1.2) { const s = Math.min(d, SPEED * dt); pos.x += dx / d * s; pos.z += dz / d * s; moving = true; } }
    }
    const at = !path.length && (busy === 'tea' || task === 'seat') && Math.hypot(pos.x - SEAT.x, pos.z - SEAT.z) < 0.2;
    if (busy === 'tea' && at && pour <= 0 && tea <= 0) { pour = 2.6; tea = 6; happy = 2; audio?.glimmer?.(2); }
    if (busy === 'tea' && tea > 0 && pour <= 0 && tea < 3) busy = null;
    sit += ((at ? 1 : 0) - sit) * Math.min(1, dt * 3);
    // Blickrichtung: unterwegs nach vorn, sonst zum Besucher (nah) oder zu dem, was er gerade tut
    if (!moving) { const sp = SPOTS[task], lk = dP < 6 && !(pour > 0) ? pw : sp && !path.length && Math.hypot(pos.x - sp.x, pos.z - sp.z) < 0.3 ? sp.look : pw; turn(at ? 0 : Math.atan2(lk.x - pos.x, lk.z - pos.z), dt, at ? 3 : 2.5); }
    let hop = 0, sway = 0;
    if (dance > 0) {   // im Takt der Musik: je Viertel ein Hüpfer, nach acht Schlägen andersherum
      const at = TROLL_DANCE.total - dance, B = TROLL_DANCE.beats; while (beat < 48 && B[beat + 1] <= at) { beat++; if (beat % 16 === 8) heart(3); }
      hop = beat < 48 ? Math.sin(Math.min(1, (at - B[beat]) / (B[beat + 1] - B[beat])) * Math.PI) : 0; sway = beat % 2 ? hop : -hop; yaw += dt * (beat % 16 < 8 ? 2.2 : -2.2);
      dance -= dt; if (dance <= 0) { tune = null; happy = 2.5; }
    }
    root.position.set(pos.x, sit * -0.22 + (moving ? Math.abs(Math.sin(walkPh)) * 0.06 : 0) + hop * 0.2, pos.z);
    T.rotation.y = yaw; T.rotation.z = moving ? Math.sin(walkPh) * 0.06 : sway * 0.13;
    { const p = toW(pos.x, pos.z), f = toW(pos.x + Math.sin(yaw) * 1.2, pos.z + Math.cos(yaw) * 1.2); me.x = p.x; me.z = p.z; thing.see.x = p.x; thing.see.z = p.z; thing.x = f.x; thing.z = f.z; }
    label();
    // Gliedmaßen
    if (moving) walkPh += dt * 7;
    const sw = moving ? Math.sin(walkPh) : 0; feet.forEach((f, i) => { f.position.z = (i ? -sw : sw) * 0.16; f.position.y = moving ? Math.max(0, (i ? -1 : 1) * Math.cos(walkPh)) * 0.06 : 0; });
    const br = Math.sin(t * 1.6); body.scale.y = 1.05 + br * 0.015; head.position.y = 1.28 + br * 0.012;
    { let hy = Math.atan2(pw.x - pos.x, pw.z - pos.z) - yaw; hy = Math.atan2(Math.sin(hy), Math.cos(hy)); head.rotation.y += ((dP < 6 ? Math.max(-0.6, Math.min(0.6, hy)) : 0) - head.rotation.y) * Math.min(1, dt * 4); }
    head.rotation.z = Math.sin(t * 0.7) * 0.05 + (happy > 0 ? Math.sin(t * 6) * 0.08 : 0);
    blink -= dt; const closed = blink < 0.12 && blink > 0; for (const e of eyes) e.visible = !(closed || happy > 0); for (const l of lids) l.visible = closed || happy > 0; if (blink < 0) blink = 2.5 + Math.random() * 3;
    const busyArm = !moving && !path.length && dance <= 0 && SPOTS[task] && Math.hypot(pos.x - SPOTS[task].x, pos.z - SPOTS[task].z) < 0.3 ? task : '';   // was er am Platz tut: Bücher sortieren, Holz stapeln, in der Truhe kramen, Kissen klopfen
    const swing = (a, i) => { const wantX = moving ? -0.3 + (i ? sw : -sw) * 0.45 : dance > 0 ? -1.5 - sway * (i ? 0.6 : -0.6)
      : busyArm === 'shelf' && i ? -1.9 + Math.sin(t * 2) * 0.25 : busyArm === 'wood' || busyArm === 'chest' ? -0.9 + Math.sin(t * 3 + i * 2) * 0.35 : busyArm === 'bed' ? -0.8 + Math.abs(Math.sin(t * 5 + i)) * -0.5 : -0.3;
      a.rotation.x += (wantX - a.rotation.x) * Math.min(1, dt * 6); };
    arms.forEach(swing);
    if (wave > 0) { wave -= dt; arms[1].rotation.z = 2.3 + Math.sin(t * 10) * 0.35; } else arms[1].rotation.z += (0.05 - arms[1].rotation.z) * Math.min(1, dt * 5);
    arms[0].rotation.z += ((pour > 0 ? -0.9 : tea > 0 ? -0.5 + Math.sin(t * 2) * 0.1 : -0.05) - arms[0].rotation.z) * Math.min(1, dt * 5);
    if (pour > 0) pour -= dt; kettle.rotation.z += ((pour > 0.3 && pour < 2.3 ? -0.7 : 0) - kettle.rotation.z) * Math.min(1, dt * 4);   // Kessel kippt zur Tasse
    cups[1].position.y = 0.48 + (tea > 0 && pour <= 0 ? Math.sin(Math.min(1, (6 - tea) / 0.6) * Math.PI) * 0.06 : 0);
    if (happy > 0) happy -= dt; if (tea > 0) tea -= dt;
    steam.forEach((sp, i) => { const u = ((t * 0.35 + i / steam.length) % 1); sp.position.set(0.25 + Math.sin(u * 6 + i) * 0.03, 0.62 + u * 0.9 + (pour > 0 ? 0.1 : 0), -0.1); sp.scale.setScalar(0.12 + u * 0.35); sp.material.opacity = (pour > 0 ? 0.5 : 0.32) * Math.sin(u * Math.PI); });
  }
  const info = () => { const p = toW(pos.x, pos.z); return { step: step(), met: !!rec.met, tea: !!rec.tea, gift: !!rec.pet, x: p.x, z: p.z, task, walking: path.length > 0, busy, dance }; };
  return { tick, info, action, thing };
}
