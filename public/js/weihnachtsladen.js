// Weihnachtsladen „Nussknacker & Stern“: draußen ein Fachwerkhaus am Rand des Dorfes (Platz in plaetze.js), drinnen eine eigene Szene:
// kleine, niedrige Stuben, die erst hinter der nächsten Ecke auftauchen, enge Stiegen zwischen zwei Wänden, halbe Etage, Dachstube und ganz
// hinten ein Winterzimmer mit Modellbahn. Der Grundriss steht in AREAS; überall, wo keine zwei Flächen aneinanderstoßen, steht eine Wand. Verkauft werden Weihnachtspyramiden, Räuchermännchen,
// Nussknacker, Schwibbögen, Herrnhuter Sterne und Christbaumschmuck. Raumkoordinaten: Ursprung Bodenmitte, Eingang +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pickLooked } from './look.js';
import { buildVillager } from './characters.js';
import { nutcracker, smoker, tree as spanTree, gift, bauble, baubleNest, angel } from './ladenfiguren.js';
import { mergeStatic, snowRoof, lightSpill, firGarland, softSnow, boxGeo } from './geom.js';
import { fabric } from './detail.js';
import { sonnwendNews } from './sonnwend.js';

const EYE = 1.62, R = 0.28, FADE = 0.35, BOB = 0.45, H1 = 1.3, H2 = 2.6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Grundriss [x0, x1, z0, z1]: y = Boden, h = lichte Höhe; Stiegen haben axis / from / to / y0 / y1. Nachbarn teilen sich genau eine Kante.
const AREAS = [
  { id: 'stube', r: [-1.8, 2.4, 2.0, 5.6], y: 0, h: 2.85, wall: 0, shelves: 'nsw' },
  { id: 'gang1', r: [-1.8, -0.2, 0.0, 2.0], y: 0, h: 2.65, wall: 0, shelves: '' },
  { id: 'gang2', r: [-3.6, -1.8, 0.0, 1.5], y: 0, h: 2.65, wall: 0, shelves: '' },
  { id: 'rauch', r: [-6.6, -3.6, -0.9, 2.1], y: 0, h: 2.8, wall: 0x8fae86, shelves: 'nswe' },
  { id: 'stiege1', r: [-5.1, -3.6, -3.5, -0.9], axis: 'z', from: -0.9, to: -3.5, y0: 0, y1: H1, h: 2.8, wall: 0, shelves: '' },
  { id: 'baum', r: [-6.4, -2.9, -6.6, -3.5], y: H1, h: 2.8, wall: 0xb9585a, shelves: 'nswe' },
  { id: 'kamin1', r: [-2.9, -0.1, -6.6, -5.0], y: H1, h: 2.6, wall: 0, shelves: 'n' },
  { id: 'kamin2', r: [-1.6, -0.1, -5.0, -3.9], y: H1, h: 2.6, wall: 0, shelves: '' },
  { id: 'dosen', r: [-1.7, 1.6, -3.9, -1.2], y: H1, h: 2.8, wall: 0x7392bd, shelves: 'nswe' },
  { id: 'stiege2', r: [1.6, 3.8, -3.9, -2.4], axis: 'x', from: 1.6, to: 3.8, y0: H1, y1: H2, h: 2.75, wall: 0, shelves: '' },
  { id: 'dach', r: [3.8, 7.2, -4.6, -1.4], y: H2, h: 2.75, wall: 0, shelves: 'swe', slope: true },
  { id: 'schlupf', r: [5.2, 6.9, -1.4, 0.0], y: H2, h: 2.35, wall: 0, shelves: '' },
  { id: 'winter', r: [3.6, 7.2, 0.0, 3.2], y: H2, h: 2.8, wall: 0x3a4c80, shelves: 'swe' },
];
const E = 1e-6;
const areaAt = (x, z) => AREAS.find((a) => x >= a.r[0] - E && x <= a.r[1] + E && z >= a.r[2] - E && z <= a.r[3] + E) || null;
const heightIn = (a, x, z) => (a.axis ? a.y0 + clamp(((a.axis === 'x' ? x : z) - a.from) / (a.to - a.from), 0, 1) * (a.y1 - a.y0) : a.y);
export function inRoom(x, y, z) { const a = areaAt(x, z), m = 0.14; if (!a || y > heightIn(a, x, z) + a.h - 0.12) return false; return !!(areaAt(x + m, z) && areaAt(x - m, z) && areaAt(x, z + m) && areaAt(x, z - m)); }   // für die Kamera von hinten
export function camBox(p) {   // Kamera von hinten: ganzer Laden als Kasten, auflösen darf sich nur etwas im Bereich, in dem die Figur steht (Trennwände bleiben)
  const a = areaAt(p.x, p.z), box = { id: 'laden', min: [-6.9, -0.15, -6.9], max: [7.5, 5.6, 5.9] }; if (!a) return { box }; const [x0, x1, z0, z1] = a.r, lo = (a.axis ? Math.max(a.y0, a.y1) : a.y) + 0.1, hi = a.axis ? Math.min(a.y0, a.y1) + a.h - 0.15 : a.y + (a.slope ? 1.7 : a.h - 0.15);
  return { box, cut: { x: (x0 + x1) / 2, y: (lo + hi) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2 - 0.12, hy: (hi - lo) / 2, hz: (z1 - z0) / 2 - 0.12 } };
}
export function floorAt(x, z) { const a = areaAt(x, z); return a ? heightIn(a, x, z) : 0; }
// Möbel [x0, x1, z0, z1] (Wandregale sind so flach, dass sie nicht zählen)
const BOXES = [
  [0.8, 2.4, 2.7, 4.5],           // Ladentheke mit Herrn Lametta dahinter
  [-1.8, -1.1, 4.3, 5.1],         // Tisch mit der Pyramide
  [-6.6, -5.95, -0.3, 1.2],       // Räuchermännchen-Tisch
  [-4.45, -3.6, 1.5, 2.1],        // Kachelofen
  [-6.4, -5.45, -6.4, -5.45],     // Christbaum
  [-0.1, 1.0, -3.9, -3.45],       // Truhe mit Spieldose
  [-0.6, 0.8, -1.65, -1.2],       // Schwibbogen-Tisch
  [4.4, 6.5, -4.6, -4.1],         // Nussknacker-Bord
  [4.65, 6.15, 1.15, 2.35],       // Winterdorf mit Modellbahn
];
const LINES = {
  keeper: ['🎅 Herr Lametta: „Willkommen! Alles hier ist von Hand geschnitzt, gedrechselt oder geblasen.“', '🎅 Herr Lametta: „Schau ruhig ums Eck. Der Laden ist größer, als er von draußen aussieht.“', '🎅 Herr Lametta: „Die Stiege knarrt – das gehört so. Sie ist älter als ich.“',
    '🎅 Herr Lametta: „Unterm Dach stehen die Nussknacker. Und dahinter … nein, das verrate ich nicht.“', '🎅 Herr Lametta: „Ein Räuchermännchen ohne Kerzchen ist nur ein Männchen.“'],
  pyramid: ['🕯️ Du stupst die Flügel an – die Weihnachtspyramide dreht sich schneller, die Engel ziehen ihre Runden.', '🕯️ Die Kerzenwärme treibt das Flügelrad. Unten ziehen die Hirten im Kreis.'],
  smoker: ['💨 Ein Räucherkerzchen glimmt. Das Männchen pafft, es duftet nach Weihrauch.', '💨 Jetzt riecht der ganze Laden nach Tanne und Weihrauch.'],
  nut: ['🥜 Knack! Der Nussknacker hat ganze Arbeit geleistet.', '🥜 Knack! „Zu Diensten“, scheint er zu sagen.'],
  arch: ['🕯️ Die Lichter im Schwibbogen gehen an. Warm leuchtet die kleine Bergmannsszene.', '🕯️ Du knipst den Schwibbogen aus.'],
  star: ['✨ Der Herrnhuter Stern strahlt mit all seinen Zacken.', '✨ Der Stern ruht. Nur das Papier schimmert noch.'],
  train: ['🚂 Tuut! Die kleine Bahn dreht ihre Runden um das Winterdorf.', '🚂 Die Bahn hält am Bahnhof. Endstation.'],
  music: ['🎶 Die kleine Spieldose klimpert eine Weise aus alter Zeit.', '🎶 Ping, ping … die Walze dreht sich langsam zu Ende.'],
};
const BAUBLES = [['rote Glaskugel', 0xd42f38], ['goldene Zapfenkugel', 0xe2b34a], ['nachtblaue Sternenkugel', 0x2b4fa8], ['silberne Eiskugel', 0xdfe8f2], ['tannengrüne Kugel', 0x2f8a55], ['rosa Zuckerkugel', 0xe88ab0]];

export function createWeihnachtsladen({ scene, camera, player, things, playerBlockers, figBlockers, audio, glowTex, softTex, planks, heightAt, clearArea, compile, site, onThing, setPrompt, canStart, onStart }) {
  const S = (() => { try { return { visited: false, baubles: 0, ...JSON.parse(localStorage.getItem('laden') || '{}') }; } catch { return { visited: false, baubles: 0 }; } })();
  const save = () => { try { localStorage.setItem('laden', JSON.stringify(S)); } catch { /* egal */ } };
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const warm = (c, k = 0.25) => lam(c, { emissive: new THREE.Color(c).multiplyScalar(k) });
  const lit = (c, k = 1.3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const mesh = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const box = (g, w, h, d, mat, x, y, z) => mesh(g, boxGeo(w, h, d, mat), mat, x, y, z);
  const cyl = (g, r0, r1, h, mat, x, y, z, n = 14) => mesh(g, new THREE.CylinderGeometry(r0, r1, h, n), mat, x, y, z);
  const ball = (g, r, mat, x, y, z) => mesh(g, new THREE.SphereGeometry(r, 12, 9), mat, x, y, z);
  const cone = (g, r, h, mat, x, y, z, n = 14) => mesh(g, new THREE.ConeGeometry(r, h, n), mat, x, y, z);
  const glow = (g, color, size, opacity, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(size, size, 1); s.position.set(x, y, z); g.add(s); return s; };
  const sign = (g, w, h, lines, x, y, z) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const q = c.getContext('2d');
    q.fillStyle = '#4a2416'; q.fillRect(0, 0, c.width, c.height); q.strokeStyle = '#d9b56a'; q.lineWidth = 8; q.strokeRect(6, 6, c.width - 12, c.height - 12);
    q.fillStyle = '#f6e6bd'; q.textAlign = 'center'; q.textBaseline = 'middle';
    lines.forEach((t, i) => { q.font = `bold ${i ? 34 : 50}px Georgia, serif`; q.fillText(t, 256, c.height * (i + 1) / (lines.length + 1), 480); });
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    return mesh(g, new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.3 }), x, y, z);
  };

  // Weihnachtspyramide: Stockwerke mit Säulen und Figuren, oben das Flügelrad; die drehenden Teile liegen in eigenen Gruppen
  function pyramid(g, x, y, z, s, spin) {
    const p = new THREE.Group(); p.position.set(x, y, z); p.scale.setScalar(s); g.add(p);
    const wood = warm(0xc99a5e), dark = warm(0x7a4a26);
    [[0.42, 0.0], [0.31, 0.34], [0.21, 0.64]].forEach(([r, h], lvl) => {
      cyl(p, r, r, 0.04, dark, 0, h + 0.02, 0, 16); for (let i = 0; i < 16 - lvl * 3; i++) { const a = i / (16 - lvl * 3) * 6.283; ball(p, 0.014, wood, Math.cos(a) * r, h + 0.048, Math.sin(a) * r); }
      const ring = new THREE.Group(); ring.position.y = h + 0.04; p.add(ring); spin.push({ o: ring, k: lvl % 2 ? -0.6 : 1 });
      for (let i = 0; i < 5 - lvl; i++) { const a = i / (5 - lvl) * 6.283, px = Math.cos(a) * r * 0.66, pz = Math.sin(a) * r * 0.66; cone(ring, 0.04, 0.12, warm([0xd43a3f, 0x2f6fb3, 0x2f8a55, 0xf3ead6, 0xe2b34a][(i + lvl) % 5]), px, 0.06, pz, 8); ball(ring, 0.028, warm(0xf0c9a0), px, 0.14, pz); ball(ring, 0.009, warm(0xe79a8a), px * 1.11, 0.14, pz * 1.11); cone(ring, 0.026, 0.045, warm([0x4a2a16, 0xc4262e, 0x2f5e42][(i + lvl) % 3]), px, 0.182, pz, 8); }
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; cyl(p, 0.012, 0.012, 0.3, wood, Math.cos(a) * r * 0.9, h + 0.19, Math.sin(a) * r * 0.9, 6); }
    });
    cyl(p, 0.015, 0.015, 1.15, dark, 0, 0.58, 0, 6);
    const wheel = new THREE.Group(); wheel.position.y = 1.15; p.add(wheel); spin.push({ o: wheel, k: 1.6 });
    for (let i = 0; i < 10; i++) { const arm = new THREE.Group(); arm.rotation.y = i * 0.628; wheel.add(arm); box(arm, 0.3, 0.008, 0.085, wood, 0.2, 0, 0).rotation.x = 0.4; }
    for (let i = 0; i < 6; i++) { const a = i * 1.047; cyl(p, 0.032, 0.02, 0.022, wood, Math.cos(a) * 0.46, 0.045, Math.sin(a) * 0.46, 10); cyl(p, 0.008, 0.008, 0.03, dark, Math.cos(a) * 0.43, 0.035, Math.sin(a) * 0.43, 5).rotation.set(Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57); cyl(p, 0.018, 0.018, 0.09, warm(0xf3ead6), Math.cos(a) * 0.46, 0.09, Math.sin(a) * 0.46, 8); cone(p, 0.016, 0.05, lit(0xffc860, 2), Math.cos(a) * 0.46, 0.17, Math.sin(a) * 0.46, 6); }
    glow(p, 0xffc060, 1.0, 0.25, 0, 0.3, 0);
    return p;
  }
  // Herrnhuter Stern: Zacken in alle Richtungen
  function mstar(g, x, y, z, r, mat) {
    const s = new THREE.Group(); s.position.set(x, y, z); g.add(s);
    const dirs = [];
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) if (a || b || c) dirs.push(new THREE.Vector3(a, b, c).normalize());
    const up = new THREE.Vector3(0, 1, 0);
    for (const d of dirs) { const m = cone(s, r * 0.2, r, mat, d.x * r * 0.62, d.y * r * 0.62, d.z * r * 0.62, 5); m.quaternion.setFromUnitVectors(up, d); }
    ball(s, r * 0.3, mat, 0, 0, 0);
    return s;
  }
  // ---------- außen ----------
  const out = new THREE.Group(); out.position.set(site.x, heightAt(site.x, site.z), site.z); out.rotation.y = Math.atan2(-site.x, -site.z); scene.add(out);
  { const g = out, wood = lam(0x4a2a18), plaster = fabric(warm(0xe6cfa6, 0.2), 'plaster'), stone = lam(0x6a6f80), snow = softSnow(lam(0xf6f9ff)), green = lam(0x2f5e42);
    const pane = (w, h, paint) => { const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * h / w); paint(c.getContext('2d'), 256, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t }); };
    const warmth = (q, w, h) => { const gr = q.createRadialGradient(w / 2, h * 0.55, 4, w / 2, h * 0.55, w * 0.75); gr.addColorStop(0, '#ffdf98'); gr.addColorStop(0.55, '#eda94e'); gr.addColorStop(1, '#a35f26'); q.fillStyle = gr; q.fillRect(0, 0, w, h); };
    // Stubenfenster: geraffte Vorhänge, auf der Bank ein Schwibbogen mit Kerzen
    const win = pane(0.8, 0.85, (q, w, h) => { warmth(q, w, h);
      for (const s of [0, 1]) { q.save(); if (s) { q.translate(w, 0); q.scale(-1, 1); } q.fillStyle = 'rgba(150,40,34,.92)'; q.beginPath(); q.moveTo(0, 0); q.lineTo(w * 0.42, 0); q.quadraticCurveTo(w * 0.32, h * 0.42, w * 0.08, h * 0.6); q.lineTo(w * 0.12, h); q.lineTo(0, h); q.fill(); q.strokeStyle = 'rgba(70,14,14,.5)'; q.lineWidth = 3; for (let i = 1; i < 5; i++) { q.beginPath(); q.moveTo(w * 0.085 * i, 0); q.quadraticCurveTo(w * 0.07 * i, h * 0.4, w * 0.02 * i, h * 0.6); q.stroke(); } q.restore(); }
      q.strokeStyle = '#4a2814'; q.lineWidth = 9; q.beginPath(); q.arc(w / 2, h, w * 0.27, Math.PI, 0); q.stroke(); q.lineWidth = 5; q.beginPath(); q.arc(w / 2, h, w * 0.16, Math.PI, 0); q.stroke();
      for (let i = 0; i < 7; i++) { const a = Math.PI * (0.08 + i * 0.14), x = w / 2 - Math.cos(a) * w * 0.27, y = h - Math.sin(a) * w * 0.27; q.fillStyle = '#fff3d8'; q.fillRect(x - 3, y - 20, 6, 17); q.fillStyle = '#fffbe6'; q.beginPath(); q.ellipse(x, y - 27, 4, 8, 0, 0, 7); q.fill(); } });
    // Schaufenster: drei Regale mit Bäumchen, Pyramiden, Sternen und Päckchen
    const shop = (k) => pane(1.7, 1.15, (q, w, h) => { warmth(q, w, h); const C = ['#a8322f', '#2f6e4c', '#2f5f8e', '#e8d9b8', '#b9822f'];
      for (let r = 0; r < 2; r++) { const y = h * (0.62 + r * 0.34); q.fillStyle = '#5a3218'; q.fillRect(0, y, w, 7); for (let i = 0; i < 9; i++) { const x = 16 + i * 28, c = C[(i * 3 + r + k) % 5]; q.fillStyle = c;
        if ((i + r + k) % 4 === 0) { for (let t = 0; t < 3; t++) { q.beginPath(); q.moveTo(x, y - 46 + t * 11); q.lineTo(x - 7 - t * 3, y - 27 + t * 11); q.lineTo(x + 7 + t * 3, y - 27 + t * 11); q.fill(); } }
        else if ((i + r + k) % 4 === 1) { q.fillRect(x - 10, y - 20, 20, 20); q.fillStyle = '#f6e6bd'; q.fillRect(x - 2, y - 20, 4, 20); q.fillRect(x - 10, y - 12, 20, 3); }
        else if ((i + r + k) % 4 === 2) { q.fillRect(x - 6, y - 22, 12, 22); q.fillStyle = '#f0c9a0'; q.beginPath(); q.arc(x, y - 27, 6, 0, 7); q.fill(); q.fillStyle = '#2a1a14'; q.fillRect(x - 6, y - 43, 12, 12); }
        else { q.fillStyle = '#7a4a26'; for (let t = 0; t < 3; t++) q.fillRect(x - 11 + t * 3, y - 4 - t * 12, 22 - t * 6, 3); q.fillRect(x - 1, y - 38, 2, 38); q.fillRect(x - 10, y - 39, 20, 3); } } } });
    box(g, 6.6, 0.3, 5.0, stone, 0, 0.15, 0);
    box(g, 6.4, 2.5, 4.8, planks(0x8a4a30), 0, 1.55, 0);            // Erdgeschoss aus Holz
    box(g, 6.8, 2.0, 5.1, plaster, 0, 3.8, 0).userData.dyn = true;                     // Obergeschoss kragt vor, Fachwerk
    for (const z of [-2.56, 2.56]) { for (const y of [2.86, 4.74]) box(g, 6.9, 0.16, 0.06, wood, 0, y, z); for (const x of [-3.38, -2.0, -0.7, 0.7, 2.0, 3.38]) box(g, 0.14, 1.9, 0.06, wood, x, 3.8, z); for (const [x, a] of [[-2.7, 0.62], [2.7, -0.62]]) box(g, 0.11, 2.2, 0.05, wood, x, 3.8, z).rotation.z = a; }
    for (const x of [-3.41, 3.41]) { for (const y of [2.86, 4.74]) box(g, 0.06, 0.16, 5.15, wood, x, y, 0); for (const z of [-2.54, -0.9, 0.9, 2.54]) box(g, 0.06, 1.9, 0.14, wood, x, 3.8, z); }
    // Satteldach mit Giebel zur Straße
    { const sh = new THREE.Shape(); sh.moveTo(-3.4, 0); sh.lineTo(3.4, 0); sh.lineTo(0, 2.2); sh.closePath(); const gb = mesh(g, new THREE.ExtrudeGeometry(sh, { depth: 5.1, bevelEnabled: false }), plaster, 0, 4.8, -2.55); gb.name = 'giebel'; gb.userData.dyn = true;   // Putz behält sein eigenes Material (nicht zusammenfassen)
      const ang = Math.atan2(2.2, 3.4), len = Math.hypot(3.4, 2.2) + 0.45;
      for (const s of [-1, 1]) { const mx = s * (1.7 + Math.cos(ang) * 0.18), my = 5.9 - Math.sin(ang) * 0.18; box(g, len, 0.14, 5.7, green, mx, my + 0.08, 0).rotation.z = -s * ang; box(g, len, 0.16, 5.6, snow, mx + s * 0.06, my + 0.23, 0).rotation.z = -s * ang; }
      box(g, 0.28, 0.24, 5.7, snow, 0, 7.2, 0); }
    // Tür, zwei Schaufenster, Schild, Fenster oben
    box(g, 1.1, 2.0, 0.1, wood, 0, 1.3, 2.43); box(g, 0.5, 0.55, 0.05, pane(0.5, 0.55, (q, w, h) => { warmth(q, w, h); q.strokeStyle = '#4a2a18'; q.lineWidth = 7; for (let i = -3; i < 7; i++) { q.beginPath(); q.moveTo(i * 64, 0); q.lineTo(i * 64 + h * 0.8, h); q.moveTo(i * 64, h); q.lineTo(i * 64 + h * 0.8, 0); q.stroke(); } q.lineWidth = 16; q.strokeRect(0, 0, w, h); }), 0, 1.75, 2.49);   // Rautenscheiben
    box(g, 0.09, 0.09, 0.07, warm(0xe2b34a), 0.36, 1.2, 2.52); box(g, 1.6, 0.14, 0.7, stone, 0, 0.37, 2.75);
    for (const x of [-2.0, 2.0]) { box(g, 1.9, 1.35, 0.06, wood, x, 1.55, 2.42); box(g, 1.7, 1.15, 0.05, shop(x > 0 ? 1 : 0), x, 1.55, 2.46); box(g, 2.0, 0.12, 0.35, snow, x, 0.83, 2.55);
      for (const k of [-0.28, 0.28]) box(g, 0.04, 1.15, 0.02, wood, x + k * 2, 1.55, 2.5); for (let i = 0; i < 4; i++) ball(g, 0.09, warm(BAUBLES[(i * 2 + (x > 0 ? 1 : 0)) % 6][1], 0.7), x - 0.6 + i * 0.4, 1.85 - (i % 2) * 0.13, 2.56); }
    nutcracker(g, -2.55, 0.9, 2.62, 0.95, 0xc4262e); nutcracker(g, 2.55, 0.9, 2.62, 0.95, 0x2f6fb3);
    sign(g, 3.4, 0.75, ['Nussknacker & Stern', 'Weihnachtsartikel seit 1863'], 0, 2.82, 2.62);
    // Fenster im Obergeschoss, vorn und an beiden Seiten gleich: Rahmen, Sprossenkreuz, verschneite Bank (lokal +z = nach außen)
    for (const [x, z, ry] of [[-2.1, 2.55, 0], [0, 2.55, 0], [2.1, 2.55, 0], [-3.4, -1.55, -1.571], [-3.4, 1.55, -1.571], [3.4, -1.55, 1.571], [3.4, 1.55, 1.571]]) {
      const f = new THREE.Group(); f.position.set(x, 3.8, z); f.rotation.y = ry; g.add(f);
      box(f, 0.95, 1.0, 0.08, wood, 0, 0, 0.05); box(f, 0.8, 0.85, 0.05, win, 0, 0, 0.1); box(f, 0.05, 0.85, 0.03, wood, 0, 0, 0.13); box(f, 0.8, 0.05, 0.03, wood, 0, 0, 0.13); box(f, 1.05, 0.1, 0.22, snow, 0, -0.56, 0.11);
    }
    box(g, 0.55, 1.6, 0.55, stone, -2.0, 6.3, -1.2); box(g, 0.66, 0.14, 0.66, snow, -2.0, 7.15, -1.2);
    g.add(firGarland(-3.2, 3.2, 2.45, 2.62, 5, 0.18));
    mergeStatic(g, true);
    mstar(g, 0, 5.85, 2.75, 0.55, lit(0xffd56a, 1.5)); glow(g, 0xffc860, 2.6, 0.35, 0, 5.85, 2.9);
    glow(g, 0xffb860, 3.6, 0.14, -2.0, 1.5, 2.9); glow(g, 0xffb860, 3.6, 0.14, 2.0, 1.5, 2.9);
    { const front = lightSpill(7.5, 4.2, 0.45); front.position.set(0, 0.07, 2.5); g.add(front); }
  }
  const outSpin = []; pyramid(out, -3.9, 0, 2.6, 1.9, outSpin);   // große Außenpyramide neben dem Eingang
  out.updateMatrixWorld(true);
  const at = (x, z) => out.localToWorld(new THREE.Vector3(x, 0, z));
  clearArea?.(site.x, site.z, 5.2);
  for (const [x, z, r] of [[-1.9, 0, 2.3], [1.9, 0, 2.3], [-3.9, 2.6, 0.85]]) { const p = at(x, z); playerBlockers.push({ x: p.x, z: p.z, r }); figBlockers.push({ x: p.x, z: p.z, r: r + 0.3 }); }
  const door = at(0, 3.2), OUT = { x: door.x, z: door.z, yaw: out.rotation.y + Math.PI };
  const doorThing = { x: door.x, z: door.z, see: at(0, 2.4), w: 1.1, r: 1.8, label: '🎄 In den Weihnachtsladen gehen', action: () => enter() };
  things.push(doorThing);

  // ---------- innen ----------
  const I = new THREE.Scene(); I.background = new THREE.Color(0x0d0805);
  const spin = [], jaws = [], smokes = [], stars = [], arch = [], lanterns = [], lights = [];
  let built = false, keeper = null, mouth = [], tree = null, hung = [], loco = null;
  // Holz und Putz als gemalte Texturen (grau, die Farbe kommt vom Material); die UVs rechnen in Metern, damit nichts verzerrt
  const texture = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const rnd = (n) => () => (n = (n * 75 + 74) % 65537) / 65537;
  let woodTex = null, plasterTex = null; const mats = new Map();
  const surface = (kind, color) => { const key = kind + color; if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, map: kind === 'wood' ? woodTex : plasterTex, emissive: new THREE.Color(color).multiplyScalar(0.05) })); return mats.get(key); };
  const wood = (c) => surface('wood', c), plaster = (c) => surface('plaster', c);
  function paintTextures() {
    woodTex = texture((q) => { const r = rnd(7); for (let b = 0; b < 5; b++) { const y = b * 51.2, v = 190 + r() * 60 | 0; q.fillStyle = `rgb(${v},${v},${v})`; q.fillRect(0, y, 256, 51.2);
        for (let i = 0; i < 14; i++) { q.strokeStyle = `rgba(40,30,20,${0.12 + r() * 0.25})`; q.lineWidth = 0.6 + r() * 1.6; const yy = y + r() * 50, ph = r() * 6; q.beginPath(); for (let x = 0; x <= 256; x += 16) q.lineTo(x, yy + Math.sin(x * 0.03 + ph) * 2.2); q.stroke(); }
        q.fillStyle = 'rgba(25,14,6,0.85)'; q.fillRect(0, y, 256, 2.4); const cut = r() * 256; q.fillRect(cut, y, 2.4, 51.2); for (const dx of [7, -7]) { q.beginPath(); q.arc((cut + dx + 256) % 256, y + 25, 2.2, 0, 6.3); q.fill(); }
        if (r() < 0.6) { const x = r() * 256; for (let k = 3; k > 0; k--) { q.strokeStyle = 'rgba(50,30,14,0.5)'; q.beginPath(); q.ellipse(x, y + 26, k * 4, k * 2, 0, 0, 6.3); q.stroke(); } } } });
    plasterTex = texture((q) => { const r = rnd(31); q.fillStyle = '#e8e8e8'; q.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) { const v = r() < 0.5 ? 90 : 255; q.fillStyle = `rgba(${v},${v},${v},${0.04 + r() * 0.07})`; q.beginPath(); q.arc(r() * 256, r() * 256, 1 + r() * r() * 16, 0, 6.3); q.fill(); } });
  }
  const tbox = (g, w, h, d, mat, x, y, z) => {
    const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / 1.1 + x * 0.37, uv.getY(i) * dims[f][1] / 1.1 + z * 0.29); }
    return mesh(g, geo, mat, x, y, z);
  };
  // Gruppe an einer Wand: x = entlang der Wand, z = in den Raum hinein
  const onWall = (g, a, side, along, y) => {
    const [x0, x1, z0, z1] = a.r, n = new THREE.Group(); g.add(n);
    if (side === 'n') n.position.set(along, y, z0); else if (side === 's') { n.position.set(along, y, z1); n.rotation.y = Math.PI; }
    else if (side === 'w') { n.position.set(x0, y, along); n.rotation.y = Math.PI / 2; } else { n.position.set(x1, y, along); n.rotation.y = -Math.PI / 2; }
    return n;
  };
  // Wandstücke einer Fläche: je Seite die Kante abzüglich der Durchgänge; open = Durchgänge mit der Deckenhöhe des Nachbarn
  function edges(a) {
    const [x0, x1, z0, z1] = a.r;
    return [['n', 0, 1, z0, 3], ['s', 0, 1, z1, 2], ['w', 2, 3, x0, 1], ['e', 2, 3, x1, 0]].map(([side, i0, i1, at, opp]) => {
      const along = side === 'n' || side === 's', open = [];
      for (const b of AREAS) {
        if (b === a || Math.abs(b.r[opp] - at) > E) continue;
        const lo = Math.max(a.r[i0], b.r[i0]), hi = Math.min(a.r[i1], b.r[i1]); if (hi - lo < 0.1) continue;
        const m = (lo + hi) / 2, px = along ? m : at, pz = along ? at : m;
        open.push({ i: AREAS.indexOf(b), lo, hi, ceil: heightIn(b, px, pz) + b.h, mine: heightIn(a, px, pz) + a.h });
      }
      open.sort((p, q) => p.lo - q.lo);
      const solid = []; let c = a.r[i0];
      for (const o of open) { if (o.lo - c > E) solid.push([c, o.lo]); c = Math.max(c, o.hi); }
      if (a.r[i1] - c > E) solid.push([c, a.r[i1]]);
      return { side, solid, open };
    });
  }
  // Ein Regalfeld voller Schnitzwaren: unten Schrank, darüber drei Borde
  function goods(n, len, seed) {
    const board = wood(0x9a6a40), dark = wood(0x6a4426), gold = warm(0xe2b34a);
    tbox(n, len, 0.62, 0.2, board, 0, 0.31, 0.1); tbox(n, len + 0.04, 0.04, 0.23, dark, 0, 0.64, 0.115);
    for (let i = 0, m = Math.max(1, Math.round(len / 0.55)); i < m; i++) { const x = -len / 2 + (i + 0.5) * len / m; tbox(n, len / m - 0.08, 0.46, 0.02, dark, x, 0.31, 0.205); ball(n, 0.022, gold, x + 0.08, 0.34, 0.23); }
    for (const x of [-len / 2 + 0.025, len / 2 - 0.025]) tbox(n, 0.05, 1.3, 0.2, dark, x, 1.31, 0.1);
    for (const y of [1.08, 1.52, 1.94]) tbox(n, len - 0.006, 0.035, 0.21, dark, 0, y, 0.105);
    [0.66, 1.1, 1.54].forEach((y, l) => { const m = Math.max(1, Math.floor((len - 0.1) / 0.23));
      for (let i = 0; i < m; i++) { const x = -len / 2 + (i + 0.5) * len / m, k = (i * 3 + l * 5 + seed) % 7;
        if (k === 0) nutcracker(n, x, y, 0.11, 0.42, [0xc4262e, 0x2f6fb3, 0x2f8a55, 0x7a4a8e, 0xe2b34a][(i + l + seed) % 5]);
        else if (k === 1) smoker(n, x, y, 0.09, [0x2f6e4c, 0x8e2f3a, 0x2f5f8e, 0xa8782f, 0x7a4a8e][(i + l + seed) % 5], [0x4a2a16, 0xc4262e, 0x2f5e42][(i + seed) % 3]);
        else if (k === 2) spanTree(n, x, y, 0.11, i + l + seed);
        else if (k === 3) gift(n, x, y, 0.11, i + l + seed);
        else if (k === 4) { cyl(n, 0.04, 0.048, 0.016, dark, x, y + 0.008, 0.11, 10); cyl(n, 0.006, 0.006, 0.1, dark, x, y + 0.064, 0.11, 6); mstar(n, x, y + 0.19, 0.11, 0.095, warm([0xf6d37a, 0xe0553f, 0xf6f3ec][(l + seed) % 3], 0.6)); }
        else if (k === 5) angel(n, x, y, 0.1, i + l + seed);
        else baubleNest(n, x, y, 0.11, BAUBLES.map((b) => b[1]), i + l + seed);
      } });
  }
  // Wandlampe über den Regalen: Messingplatte, Arm, Glas; sie ragt nur 18 cm vor, man stößt sich nirgends den Kopf
  function sconce(g, a, side, along, y) {
    const n = onWall(g, a, side, along, y), brass = warm(0xb8893a, 0.15);
    box(n, 0.11, 0.2, 0.02, brass, 0, -0.04, 0.05); box(n, 0.025, 0.025, 0.11, brass, 0, -0.1, 0.1);
    cyl(n, 0.05, 0.035, 0.03, brass, 0, -0.085, 0.15, 10); cyl(n, 0.045, 0.038, 0.11, lit(0xffd9a0, 1.25), 0, -0.015, 0.15, 10); cone(n, 0.07, 0.05, brass, 0, 0.065, 0.15, 10);
    n.updateMatrixWorld(true); const at = (d) => n.localToWorld(new THREE.Vector3(0, -0.01, d));
    const gl = at(0.17); glow(I, 0xffc070, 0.55, 0.28, gl.x, gl.y, gl.z); lanterns.push(at(0.45));
  }
  function windowAt(g, a, side, along, y) {
    const n = onWall(g, a, side, along, y), frame = wood(0x3a2012), red = warm(0x8e2630);
    box(n, 0.7, 0.62, 0.02, lit(0x24386e, 1), 0, 0, 0.015); for (let i = 0; i < 9; i++) ball(n, 0.008, lit(0xffffff, 1.3), -0.3 + (i * 0.37) % 0.6, -0.26 + (i * 0.23) % 0.52, 0.03);
    for (const k of [-1, 0, 1]) tbox(n, k ? 0.06 : 0.03, 0.68, 0.05, frame, k * 0.36, 0, 0.035); for (const k of [-1, 0, 1]) tbox(n, 0.774, k ? 0.06 : 0.03, 0.043, frame, 0, k * 0.32, 0.033);
    tbox(n, 0.86, 0.05, 0.14, frame, 0, -0.37, 0.07); box(n, 0.78, 0.09, 0.04, red, 0, 0.36, 0.08); for (const k of [-1, 1]) box(n, 0.13, 0.6, 0.035, red, k * 0.34, 0.02, 0.075);
    cyl(n, 0.018, 0.018, 0.07, warm(0xf3ead6), 0.2, -0.31, 0.09, 8); ball(n, 0.024, lit(0xffc860, 2), 0.2, -0.255, 0.09);
  }
  // Fenster [Fläche, Seite, Stelle entlang der Wand] – dort bleibt das Regal weg
  const WINDOWS = [['stube', 's', -1.25], ['rauch', 's', -5.3], ['baum', 'w', -4.4], ['dosen', 'e', -1.85], ['dach', 'e', -3.0]];
  // Stellen ohne Regal [Fläche, Seite, von, bis]: Ladentür, Möbel an der Wand
  const BARE = [['stube', 's', -0.55, 0.85], ['stube', 'w', 4.2, 5.2], ['rauch', 's', -4.55, -3.6], ['rauch', 'e', 1.4, 2.1], ['rauch', 'w', -0.4, 1.3],
    ['baum', 'n', -6.4, -5.35], ['baum', 'w', -6.4, -5.35], ['dosen', 'n', -0.2, 1.1], ['dosen', 's', -0.7, 0.9], ['dosen', 'w', -1.85, -1.3], ['dach', 'w', -4.6, -4.0], ['dach', 'e', -4.6, -4.0]];
  // Kachelofen in der Räucherkammer (steht in der Ecke, Feuertür nach -z): gemauerter Sockel mit Holzfach, darauf glasierte Schüsselkacheln,
  // Gesims, schmaler Aufsatz mit Bekrönung, gusseiserne Tür mit Bogen und Glut hinter den Schlitzen
  function kachelofen(raum) {
    const g = new THREE.Group(); raum.add(g);
    const glasur = (c) => new THREE.MeshPhongMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.1), specular: 0x56705f, shininess: 45 });
    const gruen = [0x2f7355, 0x347c5c, 0x2a6a4e].map(glasur), sims = glasur(0x245c44), fuge = lam(0x1b3d2f), putz = plaster(0xd8cdb8), eisen = new THREE.MeshPhongMaterial({ color: 0x23232a, emissive: 0x08080a, specular: 0x666670, shininess: 30 }), messing = warm(0xc9973f, 0.2), glut = lit(0xff7a20, 1.5), holz = warm(0x8a5c36, 0.1), schnitt = warm(0xd9ab72, 0.12);
    const X1 = -3.6, X0 = -4.44, Z0 = 1.53, Z1 = 2.1, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    const kachel = (w, h, rel = 0.02) => {   // erhabener Rand, innen eine runde Mulde mit Knopf
      const geo = new THREE.PlaneGeometry(w, h, 12, 12), q = geo.attributes.position;
      for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), rand = Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y)), d = Math.hypot(x / w, y / h) * 2, m = clamp((0.8 - d) / 0.3, 0, 1); q.setZ(i, rel * Math.sqrt(clamp(rand / 0.016, 0, 1)) - rel * 0.85 * m * m * (3 - 2 * m) + rel * 0.7 * Math.max(0, 1 - (d / 0.26) ** 2)); }
      geo.computeVertexNormals(); return geo;
    };
    let n = 0; const setze = (geo, x, y, z, ry) => { mesh(g, geo, gruen[(n++ * 5 + (n >> 2)) % 3], x, y, z).rotation.y = ry; };
    // Kacheln auf der Vorderseite und links; frei = (Spalte, Reihe) bleibt offen
    const mantel = (x0, x1, z0, z1, y0, y1, sp, ti, re, frei = () => false) => {
      box(g, x1 - x0, y1 - y0, z1 - z0, fuge, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      const w = (x1 - x0) / sp, d = (z1 - z0) / ti, h = (y1 - y0) / re, V = kachel(w - 0.008, h - 0.008), L = kachel(d - 0.008, h - 0.008);
      for (let j = 0; j < re; j++) { const y = y0 + h * (j + 0.5); for (let i = 0; i < sp; i++) if (!frei(i, j)) setze(V, x0 + w * (i + 0.5), y, z0 - 0.001, Math.PI); for (let i = 0; i < ti; i++) setze(L, x0 - 0.001, y, z0 + d * (i + 0.5), -Math.PI / 2); }
    };
    // Gesims aus Wulst und Platte, vorn und links überstehend
    const gesims = (x0, z0, y, lagen) => { for (const [h, u, rund] of lagen) { const w = X1 - x0 + u, d = Z1 - z0 + u, bx = X1 - w / 2, bz = Z1 - d / 2; box(g, w, h, d, sims, bx, y + h / 2, bz);
      if (rund) { mesh(g, new THREE.CylinderGeometry(h / 2, h / 2, w, 12).rotateZ(Math.PI / 2), sims, bx, y + h / 2, Z1 - d); mesh(g, new THREE.CylinderGeometry(h / 2, h / 2, d, 12).rotateX(Math.PI / 2), sims, X1 - w, y + h / 2, bz); mesh(g, new THREE.SphereGeometry(h / 2, 12, 8), sims, X1 - w, y + h / 2, Z1 - d); } y += h; } return y; };
    // Bodenblech und Sockel mit Holzfach (Rundbogen)
    box(g, 0.74, 0.012, 0.36, eisen, cx, 0.006, Z0 - 0.17);
    { const w = X1 - X0, sh = new THREE.Shape([[0, 0], [w, 0], [w, 0.4], [0, 0.4]].map((p) => new THREE.Vector2(...p))), loch = new THREE.Path(), m = w / 2; loch.moveTo(m - 0.24, 0.05); loch.lineTo(m + 0.24, 0.05); loch.lineTo(m + 0.24, 0.17); loch.absellipse(m, 0.17, 0.24, 0.15, 0, Math.PI, false); loch.lineTo(m - 0.24, 0.05); sh.holes.push(loch);
      mesh(g, new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 14 }), putz, X0, 0, Z0); box(g, w, 0.4, Z1 - Z0 - 0.3, lam(0x3a3028), cx, 0.2, Z0 + 0.3 + (Z1 - Z0 - 0.3) / 2);
      for (const [x, y, q] of [[-0.17, 0.095, 0.045], [-0.075, 0.093, 0.043], [0.02, 0.096, 0.046], [0.115, 0.092, 0.042], [0.192, 0.088, 0.038], [-0.12, 0.172, 0.042], [-0.03, 0.174, 0.044], [0.066, 0.172, 0.043], [-0.07, 0.247, 0.038], [0.015, 0.248, 0.039]]) { const k = cyl(g, q, q, 0.24, holz, cx + x, y, Z0 + 0.15, 9); k.rotation.x = Math.PI / 2; const e = cyl(g, q * 0.86, q * 0.86, 0.004, schnitt, cx + x, y, Z0 + 0.029, 9); e.rotation.x = Math.PI / 2; } }
    let y = gesims(X0, Z0, 0.4, [[0.05, 0.03, true]]);
    const y1 = y + 0.8; mantel(X0 + 0.02, X1, Z0 + 0.02, Z1, y, y1, 4, 3, 4, (i, j) => (i === 1 || i === 2) && j < 2);
    // Feuertür: Rahmen mit Bogen, Türblatt, glühende Schlitze, Bänder und Griff
    { const tx = X0 + 0.02 + (X1 - X0 - 0.02) / 2, ty = y + 0.02, z = Z0 + 0.02, bogen = (hw, h0, hb, d, mat, zz) => { const sh = new THREE.Shape(); sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(hw, h0); sh.absellipse(0, h0, hw, hb, 0, Math.PI, false); sh.lineTo(-hw, 0); return mesh(g, new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 16 }), mat, tx, ty, zz); };
      bogen(0.185, 0.25, 0.1, 0.02, sims, z - 0.022); bogen(0.155, 0.235, 0.085, 0.02, eisen, z - 0.038).position.y += 0.014;
      for (let k = -2; k <= 2; k++) { const h = 0.17 - Math.abs(k) * 0.016; box(g, 0.022, h, 0.008, glut, tx + k * 0.046, ty + 0.13 + h / 2, z - 0.044); }
      box(g, 0.22, 0.026, 0.008, glut, tx, ty + 0.062, z - 0.044); for (const h of [0.05, 0.25]) { box(g, 0.045, 0.024, 0.018, eisen, tx - 0.16, ty + h, z - 0.05); }
      box(g, 0.016, 0.06, 0.016, messing, tx + 0.135, ty + 0.17, z - 0.054); ball(g, 0.017, messing, tx + 0.135, ty + 0.17, z - 0.07);
      glow(I, 0xff7a30, 0.85, 0.32, tx, ty + 0.2, z - 0.09); }
    y = gesims(X0, Z0, y1, [[0.03, 0.0, false], [0.05, 0.035, true], [0.022, 0.05, false]]);
    // Aufsatz, Kranzgesims und Bekrönung
    const ax = X0 + 0.16, az = Z0 + 0.13, y2 = y + 0.56; mantel(ax, X1, az, Z1, y, y2, 3, 2, 3);
    y = gesims(ax, az, y2, [[0.03, 0.01, false], [0.05, 0.045, true], [0.025, 0.06, false]]);
    { const sh = new THREE.Shape(), w = X1 - ax - 0.02; sh.moveTo(0, 0); sh.lineTo(w, 0); sh.lineTo(w, 0.05); sh.quadraticCurveTo(w * 0.86, 0.05, w * 0.78, 0.1); sh.quadraticCurveTo(w * 0.5, 0.25, w * 0.22, 0.1); sh.quadraticCurveTo(w * 0.14, 0.05, 0, 0.05); sh.lineTo(0, 0);
      mesh(g, new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 12 }), gruen[0], ax + 0.02, y, az + 0.02); mstar(g, ax + 0.01 + w / 2, y + 0.095, az + 0.004, 0.05, messing); }
    // auf dem Absatz: Kupferkessel, der warm bleibt
    { const kupfer = warm(0x9a5232, 0.08), kx = X0 + 0.085, kz = Z0 + 0.36, ky = y1 + 0.102; mesh(g, new THREE.LatheGeometry([[0, 0], [0.058, 0], [0.066, 0.02], [0.062, 0.06], [0.036, 0.086], [0.03, 0.09], [0, 0.098]].map((p) => new THREE.Vector2(...p)), 18), kupfer, kx, ky, kz); ball(g, 0.01, messing, kx, ky + 0.105, kz);
      mesh(g, new THREE.TorusGeometry(0.05, 0.005, 6, 16, Math.PI), eisen, kx, ky + 0.075, kz); const t = cyl(g, 0.008, 0.013, 0.07, kupfer, kx, ky + 0.06, kz - 0.078, 8); t.rotation.x = -0.8; }
    // Glänzendes fasst mergeStatic nicht an: je Material selbst zu einem Netz verbinden
    const je = new Map(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert();
    g.traverse((o) => { if (o.isMesh && o.material.isMeshPhongMaterial) { if (!je.has(o.material)) je.set(o.material, []); je.get(o.material).push(o); } });
    for (const [m, os] of je) { const geos = os.map((o) => { const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q.applyMatrix4(inv.clone().multiply(o.matrixWorld)); }); for (const o of os) o.parent.remove(o); g.add(new THREE.Mesh(mergeGeometries(geos), m)); }
  }
  function buildArea(a, ai) {
    const g = new THREE.Group(); I.add(g);
    const [x0, x1, z0, z1] = a.r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    const beam = wood(0x54361f), floor = wood(a.id === 'winter' ? 0x8a6a58 : 0xa8703f), ceil = wood(0xb08a60), wain = wood(0x94643c), paint = plaster(a.wall || 0xdde2e4);
    const base = a.axis ? a.y0 : a.y, top = (a.axis ? a.y1 : a.y) + a.h;
    if (!a.axis) {
      tbox(g, w, 0.1, d, floor, cx, a.y - 0.05, cz); tbox(g, w, 0.1, d, ceil, cx, a.y + a.h + 0.05, cz);
      const long = w >= d, len = long ? w : d, m = Math.max(1, Math.round(len / 1.4));
      for (let i = 0; i < m; i++) { const t = -len / 2 + (i + 0.5) * len / m; tbox(g, long ? 0.12 : w, 0.1, long ? d : 0.12, beam, long ? cx + t : cx, a.y + a.h - 0.05, long ? cz : cz + t); }
    } else {   // Stiege: Stufen, schräge Decke, Handlauf
      const len = Math.abs(a.to - a.from), steps = 8, dir = Math.sign(a.to - a.from), ax = a.axis === 'x', rise = a.y1 - a.y0;
      for (let i = 0; i < steps; i++) { const h = rise * (i + 1) / steps, t = a.from + dir * len * (i + 0.5) / steps, e = t - dir * (len / steps / 2 - 0.019);
        tbox(g, ax ? len / steps : w, h, ax ? d : len / steps, wood(0x6a4226), ax ? t : cx, a.y0 + h / 2, ax ? cz : t);
        tbox(g, ax ? 0.05 : w, 0.04, ax ? d : 0.05, wood(0xb08050), ax ? e : cx, a.y0 + h, ax ? cz : e); }
      tbox(g, w, 0.1, d, floor, cx, a.y0 - 0.05, cz);
      const slope = Math.atan2(rise, len), run = Math.hypot(len, rise);
      const slant = (m) => { if (ax) m.rotation.z = dir * slope; else m.rotation.x = -dir * slope; };
      slant(tbox(g, ax ? run : w, 0.1, ax ? d : run, ceil, cx, a.y0 + rise / 2 + a.h + 0.05, cz));
      slant(tbox(g, ax ? run : 0.05, 0.06, ax ? 0.05 : run, wood(0xb08050), ax ? cx : x0 + 0.06, a.y0 + rise / 2 + 0.95, ax ? z0 + 0.06 : cz));
    }
    for (const e of edges(a)) {
      const place = (lo, hi, y0, y1, depth, off, mat) => { if (hi - lo < E || y1 - y0 < E) return; const n = onWall(g, a, e.side, (lo + hi) / 2, 0); tbox(n, hi - lo, y1 - y0, depth, mat, 0, (y0 + y1) / 2, off); };
      const sheet = (lo, hi, y0, y1) => { if (hi - lo < E || y1 - y0 < E) return; const n = onWall(g, a, e.side, (lo + hi) / 2, 0), geo = new THREE.PlaneGeometry(hi - lo, y1 - y0), uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (hi - lo) / 1.1 + lo * 0.37, uv.getY(i) * (y1 - y0) / 1.1 + y0 * 0.29); mesh(n, geo, paint, 0, (y0 + y1) / 2, 0); };
      for (const o of e.open) {
        if (o.ceil < o.mine - 0.01) place(o.lo, o.hi, o.ceil - 0.004, o.mine, 0.03, 0.015, paint);   // Sturz: steht 3 cm vor, sonst läge er in einer Ebene mit der Stirnseite der Nachbardecke und würde flackern
        const other = AREAS[o.i];   // der Türstock steht nur einmal (bei der zuerst gebauten ebenen Fläche)
        if (!a.axis && (other.axis || o.i > ai) && o.hi - o.lo < 1.5) { const t = Math.min(o.ceil, o.mine) - 0.006; place(o.lo, o.hi, t - 0.14, t, 0.12, 0, beam); for (const q of [o.lo + 0.03, o.hi - 0.03]) place(q - 0.05, q + 0.05, a.y, t - 0.14, 0.11, 0, beam); }
      }
      for (const [lo, hi] of e.solid) {
        sheet(lo, hi, base, top);
        for (const q of [lo, hi]) place(Math.max(a.r['ns'.includes(e.side) ? 0 : 2], q - 0.05), Math.min(a.r['ns'.includes(e.side) ? 1 : 3], q + 0.05), base, top - 0.003, 0.04, 0.02, beam);
        if (a.axis) continue;
        const up = 'we'.includes(e.side) ? 0.004 : 0;   // Leisten über Eck nicht in derselben Ebene
        place(lo, hi, a.y, a.y + 0.85 - up, 0.02, 0.01, wain); place(lo, hi, a.y + 0.85 - up, a.y + 0.91 - up, 0.05, 0.025, beam); place(lo, hi, a.y + a.h - 0.22 - up, a.y + a.h - 0.14 - up, 0.05, 0.025, beam);
        const win = WINDOWS.find(([id, side, at]) => id === a.id && side === e.side && at > lo && at < hi);
        if (win) windowAt(g, a, e.side, win[2], a.y + 1.45);
        if (!a.shelves.includes(e.side)) continue;
        let free = [[lo, hi]];
        for (const [b0, b1] of [...(win ? [[win[2] - 0.5, win[2] + 0.5]] : []), ...BARE.filter(([id, side]) => id === a.id && side === e.side).map((q) => [q[2], q[3]])])
          free = free.flatMap(([s0, s1]) => [[s0, Math.min(s1, b0)], [Math.max(s0, b1), s1]].filter(([u, v]) => v - u > 0.01));
        if ('we'.includes(e.side)) free = free.map(([s0, s1]) => [a.shelves.includes('n') && s0 - a.r[2] < 0.24 ? a.r[2] + 0.24 : s0, a.shelves.includes('s') && a.r[3] - s1 < 0.24 ? a.r[3] - 0.24 : s1]);
        for (const [s0, s1] of free) if (s1 - s0 > 0.75) {
          const n = Math.ceil((s1 - s0) / 1.5), seg = (s1 - s0) / n;
          for (let i = 0; i < n; i++) goods(onWall(g, a, e.side, s0 + seg * (i + 0.5), a.y), seg - 0.14, ai * 5 + i * 2 + e.side.charCodeAt(0));
        }
      }
    }
    // Schmuck unter der Decke: Kugeln und kleine Sterne an Fäden
    if (!a.axis && a.h > 2.15) for (let i = 0; i < Math.floor(w * d * 1.1); i++) { const x = x0 + 0.3 + (i * 0.618 % 1) * (w - 0.6), z = z0 + 0.3 + (i * 0.414 % 1) * (d - 0.6), y = a.y + a.h - 0.14, drop = 0.03 + (i % 3) * 0.03;
      box(g, 0.005, drop, 0.005, lam(0x8a7a5a), x, y - drop / 2, z); if (i % 4) bauble(g, x, y - drop - 0.062, z, 0.045, BAUBLES[i % 6][1], i); else mstar(g, x, y - drop - 0.08, z, 0.085, warm(0xf6d37a, 0.8)); }
    if (a.slope) for (const [x, k] of [[x0 + 0.25, 1], [x1 - 0.25, -1]]) { tbox(g, 0.72, 0.07, d, wood(0x6a4428), x, a.y + a.h - 0.25, cz).rotation.z = k * 0.62; for (const z of [z0 + 0.5, cz, z1 - 0.5]) tbox(g, 0.76, 0.1, 0.12, beam, x, a.y + a.h - 0.28, z).rotation.z = k * 0.62; }
    return g;
  }
  function build() {
    paintTextures();
    I.add(new THREE.HemisphereLight(0xfff0da, 0x8a6448, 1.15));
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffd29a, 1.8, 6.5, 1.3); I.add(l); lights.push(l); }
    const groups = Object.fromEntries(AREAS.map((a, i) => [a.id, buildArea(a, i)]));
    const sg = (g, w, h, lines, x, y, z, ry = 0) => { sign(g, w, h, lines, x, y, z).rotation.y = ry; };
    const table = (g, x0, x1, z0, z1, y, h) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; tbox(g, x1 - x0, 0.06, z1 - z0, wood(0xb08050), cx, y + h - 0.03, cz); for (const x of [x0 + 0.05, x1 - 0.05]) for (const z of [z0 + 0.05, z1 - 0.05]) tbox(g, 0.07, h - 0.06, 0.07, wood(0x4a2c18), x, y + (h - 0.06) / 2, z); };
    // Ladenstube: Theke mit Kasse, Pyramidentisch, Ladentür
    let g = groups.stube;
    tbox(g, 0.5, 0.95, 1.7, wood(0x7a4e2e), 1.05, 0.475, 3.6); tbox(g, 0.62, 0.07, 1.82, wood(0xc9a06a), 1.05, 0.985, 3.6);
    tbox(g, 0.28, 0.2, 0.34, warm(0x8a6a2a), 1.05, 1.12, 4.15); box(g, 0.24, 0.12, 0.05, warm(0xe2b34a), 1.02, 1.27, 4.1); smoker(g, 0.95, 1.02, 2.85, 0x2f6e4c, 0x8e2f3a); nutcracker(g, 1.0, 1.02, 4.45, 0.4, 0x2f6fb3); tbox(g, 0.55, 0.34, 0.8, wood(0x4a2c18), 1.85, 0.17, 3.5);
    table(g, -1.8, -1.1, 4.3, 5.1, 0, 0.72);
    tbox(g, 1.05, 2.05, 0.06, wood(0x5a3420), 0.15, 1.025, 5.57); box(g, 0.42, 0.42, 0.02, lit(0x24386e, 1), 0.15, 1.5, 5.53); box(g, 0.02, 0.42, 0.02, lam(0x3a2012), 0.15, 1.5, 5.515); ball(g, 0.04, warm(0xe2b34a), -0.24, 1.0, 5.51);
    mesh(g, new THREE.TorusGeometry(0.13, 0.04, 8, 18), warm(0x2f6e3a), 0.15, 1.83, 5.52);
    box(g, 1.7, 0.012, 1.5, warm(0x8e2630), -0.15, 0.007, 4.3); box(g, 1.45, 0.014, 1.25, warm(0x2f5e42, 0.1), -0.15, 0.01, 4.3);
    sg(groups.gang1, 0.86, 0.26, ['☜ Räucherstube'], -1.0, 1.62, 0.06);
    // Räucherkammer: Tisch voller Männchen, Kachelofen
    g = groups.rauch; table(g, -6.6, -5.95, -0.3, 1.2, 0, 0.78);
    mouth = [];
    for (let i = 0; i < 6; i++) mouth.push(smoker(g, -6.34 + (i % 2) * 0.22, 0.78, -0.15 + i * 0.24, [0x2f6e4c, 0x8e2f3a, 0x2f5f8e, 0x7a4a8e, 0xa8782f, 0x4a4a5a][i], i % 2 ? 0x2a1a10 : 0x8e2f3a, 1.57 + (i % 3 - 1) * 0.3));
    kachelofen(g);
    lanterns.push(new THREE.Vector3(-4.1, 0.8, 1.2));
    // Christbaumstube: Baum in der Ecke
    g = groups.baum;
    cyl(g, 0.09, 0.11, 0.3, lam(0x4a2a16), -5.92, H1 + 0.15, -5.92);
    for (const [r, h, y] of [[0.47, 0.7, 0.62], [0.37, 0.62, 1.05], [0.26, 0.52, 1.45]]) cone(g, r, h, warm(0x1f5c38, 0.18), -5.92, H1 + y, -5.92, 14);
    cone(g, 0.05, 0.16, warm(0xf6d37a, 0.9), -5.92, H1 + 1.8, -5.92, 6);
    for (let i = 0; i < 22; i++) { const t = i / 22, a = i * 2.4, r = 0.45 * (1 - t) + 0.07, y = H1 + 0.42 + t * 1.25; bauble(g, -5.92 + Math.cos(a) * r, y, -5.92 + Math.sin(a) * r, 0.038, BAUBLES[i % 6][1], i); }
    // Hinter dem Kamin: gemauerter Schlot, steht vor Leisten und Pfosten der Wand
    { const brick = texture((q) => { const r = rnd(5); q.fillStyle = '#b9a896'; q.fillRect(0, 0, 256, 256); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const v = r() * 40; q.fillStyle = `rgb(${150 + v | 0},${70 + v / 2 | 0},${52 + v / 3 | 0})`; q.fillRect(i * 85 + (j % 2) * 42 + 3, j * 32 + 3, 79, 26); } });
      const h = 2.6 - 0.004, m = mesh(groups.kamin2, new THREE.BoxGeometry(0.09, h, 1.0), new THREE.MeshLambertMaterial({ map: brick, emissive: 0x1c0c08 }), -0.145, H1 + h / 2, -4.45);
      const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2); }
    // Pyramiden und Spieldosen
    g = groups.dosen;
    tbox(g, 1.1, 0.55, 0.45, wood(0x6a3a22), 0.45, H1 + 0.28, -3.67); for (const x of [0.0, 0.9]) box(g, 0.07, 0.58, 0.47, lam(0x2a1a10), x, H1 + 0.29, -3.67);
    box(g, 0.3, 0.15, 0.22, warm(0x8e2630), 0.45, H1 + 0.63, -3.67); cyl(g, 0.065, 0.065, 0.2, warm(0xe2b34a), 0.45, H1 + 0.74, -3.67).rotation.z = Math.PI / 2;
    table(g, -0.6, 0.8, -1.65, -1.2, H1, 0.82);
    for (const x of [-1.35, 1.15]) table(g, x - 0.22, x + 0.22, x < 0 ? -1.75 : -3.65, x < 0 ? -1.4 : -3.3, H1, 0.55);
    { const y = H1 + 0.86, z = -1.45; mesh(g, new THREE.TorusGeometry(0.5, 0.035, 8, 28, Math.PI), warm(0xc99a5e), 0.1, y, z); mesh(g, new THREE.TorusGeometry(0.43, 0.014, 6, 28, Math.PI), warm(0xc99a5e), 0.1, y, z); for (let i = 1; i < 12; i++) ball(g, 0.012, warm(0x8a5a32), 0.1 + Math.cos(i * 0.2618) * 0.465, y + Math.sin(i * 0.2618) * 0.465, z); tbox(g, 1.09, 0.05, 0.12, warm(0xc99a5e), 0.1, y, z);
      for (let i = 0; i < 7; i++) { const a = 0.22 + i * 0.45, x = 0.1 + Math.cos(a) * 0.5, cy = y + Math.sin(a) * 0.5; cyl(g, 0.014, 0.014, 0.08, warm(0xf3ead6), x, cy + 0.06, z, 8); arch.push(cone(I, 0.018, 0.05, lit(0xffc860, 2.2), x, cy + 0.125, z, 7)); }
      angel(g, 0.1, y + 0.02, z, 0); smoker(g, -0.12, y + 0.02, z, 0x2f5f8e, 0x4a2a16); smoker(g, 0.32, y + 0.02, z, 0x2f6e4c, 0x8e2f3a); spanTree(g, -0.27, y + 0.02, z, 1); spanTree(g, 0.47, y + 0.02, z, 2);
      arch.push(glow(I, 0xffb860, 1.3, 0.25, 0.1, y + 0.3, z - 0.05)); }
    // Dachstube: Nussknacker-Parade
    g = groups.dach; table(g, 4.4, 6.5, -4.6, -4.1, H2, 0.8);
    for (let i = 0; i < 6; i++) nutcracker(g, 4.6 + i * 0.34, H2 + 0.8, -4.35, 0.72 + (i % 2) * 0.14, [0xc4262e, 0x2f6fb3, 0x2f8a55, 0xe2b34a, 0x7a4a8e, 0xc4262e][i], jaws);
    nutcracker(g, 4.1, H2, -4.3, 1.55, 0xc4262e); nutcracker(g, 6.85, H2, -4.3, 1.55, 0x2f6fb3);
    // Winterzimmer: verschneites Dorf unter Sternenhimmel, Gleisoval
    g = groups.winter;
    table(g, 4.65, 6.15, 1.15, 2.35, H2, 0.74); box(g, 1.46, 0.02, 1.16, warm(0xeef2fb, 0.2), 5.4, H2 + 0.75, 1.75);
    // Häuser und Bäume stehen im Inneren des Gleisovals (Mitte 5.4 / 1.75, Halbachsen 0.64 / 0.48), mit Abstand zu den Schienen
    [[-0.28, -0.09], [0, -0.19], [0.28, -0.09], [-0.17, 0.14], [0.17, 0.14]].forEach(([dx, dz], i) => { const x = 5.4 + dx, z = 1.75 + dz; box(g, 0.14, 0.11, 0.12, warm([0xc4262e, 0xd9c3a0, 0x2f6fb3, 0x8a5a36, 0xe2b34a][i]), x, H2 + 0.815, z); cone(g, 0.115, 0.085, warm(0xf6f9ff, 0.2), x, H2 + 0.912, z, 4).rotation.y = Math.PI / 4; box(g, 0.028, 0.055, 0.005, warm(0x4a2a16), x, H2 + 0.788, z + 0.063); for (const k of [-1, 1]) { box(g, 0.03, 0.032, 0.005, lit(0xffc860, 1.6), x + k * 0.043, H2 + 0.822, z + 0.063); box(g, 0.038, 0.006, 0.008, warm(0xf3ead6), x + k * 0.043, H2 + 0.803, z + 0.064); box(g, 0.005, 0.032, 0.03, lit(0xffc860, 1.4), x + k * 0.072, H2 + 0.822, z); } box(g, 0.026, 0.06, 0.026, warm(0x8a3a2a), x + 0.038, H2 + 0.925, z - 0.02); box(g, 0.032, 0.01, 0.032, warm(0xf6f9ff), x + 0.038, H2 + 0.958, z - 0.02); });
    for (const [dx, dz] of [[-0.42, 0.05], [0.41, 0.07], [-0.07, -0.01], [0.07, -0.03], [0, 0.07], [-0.01, 0.24], [0.33, 0.11]]) for (let t = 0; t < 3; t++) cone(g, 0.044 - t * 0.01, 0.055, warm(0x1f5c38, 0.2), 5.4 + dx, H2 + 0.792 + t * 0.033, 1.75 + dz, 8);
    for (let i = 0; i < 44; i++) { const k = i / 44 * 6.283; box(g, 0.035, 0.012, 0.11, lam(0x3a2a1a), 5.4 + Math.cos(k) * 0.64, H2 + 0.766, 1.75 + Math.sin(k) * 0.48).rotation.y = -Math.atan2(Math.cos(k) * 0.48, -Math.sin(k) * 0.64); }
    loco = [0, 1, 2].map((i) => { const c = new THREE.Group(); I.add(c); box(c, 0.13, 0.07, 0.08, warm([0xc4262e, 0x2f6fb3, 0x2f8a55][i], 0.4), 0, 0.045, 0); if (!i) { cyl(c, 0.022, 0.022, 0.06, lam(0x1d1a1a), 0.035, 0.105, 0, 8); box(c, 0.05, 0.06, 0.085, lam(0x1d1a1a), -0.04, 0.11, 0); ball(c, 0.014, lit(0xfff0b0, 2), 0.07, 0.05, 0); } else box(c, 0.1, 0.02, 0.07, warm(0xf3ead6), 0, 0.09, 0); for (const dx of [-0.045, 0.045]) for (const dz of [-0.044, 0.044]) cyl(c, 0.018, 0.018, 0.01, lam(0x1d1a1a), dx, 0.018, dz, 10).rotation.x = Math.PI / 2; c.userData.lag = i * 0.27; return c; });
    for (let i = 0; i < 90; i++) ball(I, 0.006 + (i % 3) * 0.003, lit(0xffffff, 1.6), 3.65 + (i * 0.618 % 1) * 3.5, H2 + 2.66 - (i % 4) * 0.015, 0.05 + (i * 0.414 % 1) * 3.1);
    // Wandlampen [Fläche, Seite, Stelle entlang der Wand]; Stiegen: Höhe an ihrer Stelle
    for (const [id, side, along] of [['stube', 'n', 1.2], ['stube', 'w', 3.2], ['stube', 'e', 2.5], ['gang1', 'w', 1.6], ['gang1', 'e', 0.8], ['gang2', 's', -2.7], ['rauch', 'n', -5.8], ['rauch', 'w', 0.45],
      ['stiege1', 'w', -2.2], ['baum', 'n', -4.6], ['baum', 's', -5.6], ['kamin1', 'n', -1.4], ['dosen', 'n', -1.0], ['dosen', 'w', -2.6], ['stiege2', 'n', 2.7], ['dach', 'w', -2.4], ['dach', 's', 4.5], ['schlupf', 'w', -0.7], ['winter', 'n', 4.4]]) {
      const a = AREAS.find((q) => q.id === id), base = a.axis ? heightIn(a, along, along) : a.y;
      sconce(groups[id], a, side, along, base + (id === 'schlupf' ? 1.9 : a.slope && side === 'w' ? 2.05 : 2.2));
    }
    for (const q of Object.values(groups)) mergeStatic(q);
    // bewegliche Teile (nach dem Zusammenfassen)
    pyramid(I, -1.45, 0.72, 4.7, 0.72, spin);
    pyramid(I, -1.35, H1 + 0.55, -1.58, 0.55, spin); pyramid(I, 1.15, H1 + 0.55, -3.47, 0.5, spin);
    stars.push(mstar(I, -4.3, H1 + 2.45, -4.3, 0.15, lit(0xffd56a, 1.1))); stars.push(glow(I, 0xffd070, 0.7, 0.22, -4.3, H1 + 2.45, -4.3));
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xe6e8f0, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 14; I.add(s); smokes.push(s); }
    keeper = buildVillager({ coat: 0x2f5e42, hat: 0xc4262e, scarf: 0xf3d36a, hair: 0xd8d0c0 });
    keeper.position.set(1.85, 0.34, 3.5); keeper.rotation.y = -Math.PI / 2; I.add(keeper);
    // Herr Lametta: langer weißer Bart, der über den Schal fällt, Schnurrbart und runde Brille auf der Nasenspitze
    { const head = keeper.userData.parts.head, white = lam(0xf4f1ea), rim = lam(0xc9a24a), tuft = (x, y, z, r, sx = 1, sy = 1.25) => { ball(head, r, white, x, y, z).scale.set(sx, sy, 0.6); };
      // Maße des Figurenmodells (villager.py): der Kopf dreht am Hals, Nasenspitze bei y 0.07 / z 0.23, der Schal reicht bis z 0.26
      for (const [x, y, z, r] of [[-0.095, 0.01, 0.19, 0.055], [0.095, 0.01, 0.19, 0.055], [0, -0.058, 0.265, 0.08], [-0.062, -0.11, 0.283, 0.075], [0.062, -0.11, 0.283, 0.075], [0, -0.15, 0.3, 0.095], [0, -0.245, 0.295, 0.072], [0, -0.32, 0.285, 0.048]]) tuft(x, y, z, r);
      for (const k of [-1, 1]) { const m = ball(head, 0.032, white, k * 0.042, 0.033, 0.222); m.scale.set(1.7, 0.6, 0.6); m.rotation.z = -k * 0.35;
        mesh(head, new THREE.TorusGeometry(0.042, 0.006, 8, 22), rim, k * 0.051, 0.078, 0.243);
        const arm = box(head, 0.007, 0.007, 0.23, rim, k * 0.147, 0.088, 0.14); arm.rotation.y = -k * 0.47; }
      box(head, 0.022, 0.007, 0.007, rim, 0, 0.086, 0.245); }
    tree = new THREE.Group(); I.add(tree); built = true; hang(Math.min(S.baubles, 24));
  }
  function hang(n) { while (tree && hung.length < n) { const i = hung.length, t = (i % 12) / 12, a = i * 1.9 + 0.7, r = 0.49 * (1 - t) + 0.09; hung.push(bauble(tree, -5.92 + Math.cos(a) * r, H1 + 0.48 + t * 1.2, -5.92 + Math.sin(a) * r, 0.05, BAUBLES[i % 6][1], i + 1)); } }

  // ---------- Tun ----------
  const P = { x: 0, z: 4.9, y: 0, vx: 0, vz: 0, bob: 0, stride: 0 };
  let inside = false, fade = null, prompt = null, spinBoost = 0, smokeT = 0, knack = 0, archOn = false, starOn = true, music = null, trainOn = true, trainK = 0;
  const idx = {}, next = (k) => LINES[k][(idx[k] = (idx[k] ?? -1) + 1) % LINES[k].length];
  const tell = (t) => onThing?.('laden-hint', t);
  const actions = {
    keeper: () => { audio?.silverBell?.(0.2); tell(sonnwendNews('laden') || next('keeper')); },   // um die Sonnwende erzählt er vom Feuer nebenan
    pyramid: () => { spinBoost = 1; audio?.silverBell?.(0.3); tell(next('pyramid')); },
    smoke: () => { smokeT = 20; audio?.pop?.(); tell(next('smoker')); },
    nut: () => { knack = 0.6; audio?.woodStep?.(1); setTimeout(() => audio?.woodStep?.(1), 180); tell(next('nut')); },
    arch: () => { archOn = !archOn; audio?.pop?.(); tell(LINES.arch[archOn ? 0 : 1]); },
    star: () => { starOn = !starOn; audio?.ornament?.('add'); tell(LINES.star[starOn ? 0 : 1]); },
    music: () => { music?.stop?.(); music = audio?.musicbox?.([[784, 0.45, 392], [880, 0.45, 440], [784, 0.45, 392], [659, 0.9, 330], [784, 0.45, 392], [880, 0.45, 440], [784, 0.45, 392], [659, 1.2, 262]], 'sounds/spieluhr-laden.mp3') || null; tell(next('music')); },
    train: () => { trainOn = !trainOn; audio?.silverBell?.(0.25); tell(LINES.train[trainOn ? 0 : 1]); },
    bauble: () => { const [name] = BAUBLES[S.baubles % BAUBLES.length]; S.baubles++; save(); hang(Math.min(S.baubles, 24)); audio?.ornament?.('add'); onThing?.('laden-bauble', { n: S.baubles, name }); },
    exit: () => exit(),
  };
  const act = (label, fn) => ({ label, action: fn });
  const acts = {
    exit: act('🚪 Nach draußen gehen', actions.exit), keeper: act('🎅 Mit Herrn Lametta plaudern', actions.keeper), pyramid: act('🕯️ Pyramide anstupsen', actions.pyramid),
    smoke: act('💨 Räuchermännchen anzünden', actions.smoke), nut: act('🥜 Nuss knacken lassen', actions.nut), arch: act('🕯️ Schwibbogen an- und ausknipsen', actions.arch),
    star: act('✨ Herrnhuter Stern schalten', actions.star), music: act('🎶 Spieldose aufziehen', actions.music), bauble: act('🔴 Christbaumkugel aussuchen', actions.bauble), train: act('🚂 Modellbahn an- und abstellen', actions.train),
  };
  function nearSpot() {   // nur, was auf derselben Ebene liegt, nah ist und angeschaut wird
    const me = { x: P.x, z: P.z, yaw: player.yaw, pitch: player.pitch };
    const on = (y, x, z, r, a) => Math.abs(P.y - y) < 0.4 && Math.hypot(P.x - x, P.z - z) < r && a;
    return pickLooked(me, [
      [on(0, 0.15, 5.6, 1.3, acts.exit), 0.15, 5.6, 0.6], [on(0, 0.55, 3.5, 1.5, acts.keeper), 1.85, 3.5, 0.5], [on(0, -1.45, 4.7, 1.3, acts.pyramid), -1.45, 4.7, 0.4],
      [on(0, -6.2, 0.45, 1.7, acts.smoke), -6.25, 0.45, 0.8],
      [on(H1, -4.3, -4.3, 1.3, acts.star), -4.3, -4.3, 0.4], [on(H1, -5.9, -5.9, 1.7, acts.bauble), -5.9, -5.9, 0.55],
      [on(H1, 0.45, -3.6, 1.3, acts.music), 0.45, -3.67, 0.4], [on(H1, 0.1, -1.45, 1.4, acts.arch), 0.1, -1.45, 0.6],
      [on(H2, 5.45, -4.35, 1.7, acts.nut), 5.45, -4.35, 0.9], [on(H2, 5.4, 1.75, 1.6, acts.train), 5.4, 1.75, 0.8],
    ], prompt);
  }
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }

  // ---------- Gehen: nur auf den Flächen des Grundrisses, Höhenwechsel nur über die Stiegen ----------
  function free(x, z, y) {
    for (let i = 0; i < 8; i++) { const sx = x + Math.cos(i * 0.785398) * R, sz = z + Math.sin(i * 0.785398) * R, a = areaAt(sx, sz); if (!a || Math.abs(heightIn(a, sx, sz) - y) > BOB) return false; }
    return !BOXES.some(([x0, x1, z0, z1]) => x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R && Math.abs(floorAt((x0 + x1) / 2, (z0 + z1) / 2) - y) < 0.6);
  }
  function move(dx, dz) {   // in kleinen Schritten, je Achse, damit man an Wänden entlanggleitet
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
    for (let i = 0; i < n; i++) {
      if (free(P.x + dx / n, P.z, floorAt(P.x, P.z))) P.x += dx / n;
      if (free(P.x, P.z + dz / n, floorAt(P.x, P.z))) P.z += dz / n;
    }
  }
  function eyeCam(bob = 0) { camera.position.set(P.x, P.y + EYE + bob, P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); }
  function walk(dt, kf, ks, run, joy, blocked) {
    if (!inside) return;
    if (fade) { eyeCam(); setP(null); return; }
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    const speed = blocked ? 0 : useKb ? (run ? 3.0 : 2.1) : (len > 0.08 ? 0.7 + Math.min(1, len) * 2.2 : 0);
    const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, ss = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const a = Math.min(1, dt * 10); P.vx += ((-sy * ff + cy * ss) * speed - P.vx) * a; P.vz += ((-cy * ff - sy * ss) * speed - P.vz) * a;
    move(P.vx * dt, P.vz * dt);
    P.y += (floorAt(P.x, P.z) - P.y) * Math.min(1, dt * 14);
    const sp = Math.hypot(P.vx, P.vz); P.bob += sp * dt * 1.9; P.stride += sp * dt; if (P.stride > 0.75) { P.stride = 0; audio?.woodStep?.(Math.min(1, sp / 3) * 0.7); }
    eyeCam(sp > 0.4 ? Math.sin(P.bob * 2) * 0.025 : 0);
    setP(blocked ? null : nearSpot());
  }

  // ---------- Betreten / Verlassen ----------
  const fadeEl = document.getElementById('bk-fade'), fadeTxt = fadeEl?.querySelector('span'), FADE_TEXT = fadeTxt?.textContent || '';
  function enter() {
    if (api.on || !canStart()) return;
    onStart(); api.on = true; setPrompt(null); prompt = null; audio?.door?.(); audio?.silverBell?.(0.25);
    if (fadeTxt) fadeTxt.textContent = '🎄 Die Ladenglocke bimmelt …';
    fade = { dir: 1, k: 0, then: 'in' };
    if (!built) { build(); compile?.(I)?.catch?.(() => {}); }
  }
  function goInside() {
    inside = true; Object.assign(P, { x: 0.15, z: 4.9, y: 0, vx: 0, vz: 0 }); player.yaw = 0.12; player.pitch = -0.04;
    camera.near = 0.05; camera.updateProjectionMatrix(); eyeCam(); document.body.classList.add('bakery', 'ladenin');
    const first = !S.visited; S.visited = true; save(); onThing?.('laden-enter', { first });
  }
  function goOutside() {
    inside = false; music?.stop?.(); music = null;
    player.x = OUT.x; player.z = OUT.z; player.yaw = OUT.yaw; player.pitch = -0.05; player.vx = player.vz = 0;
    camera.near = 0.25; camera.updateProjectionMatrix(); document.body.classList.remove('bakery', 'ladenin'); setPrompt(null); prompt = null;
  }
  function exit(quiet = false) {
    if (!api.on) return;
    if (quiet) { if (inside) goOutside(); fade = null; api.on = false; if (fadeEl) { fadeEl.style.opacity = 0; fadeEl.hidden = true; } if (fadeTxt) fadeTxt.textContent = FADE_TEXT; return; }
    if (fade) return; setPrompt(null); prompt = null; audio?.door?.(); if (fadeTxt) fadeTxt.textContent = ''; fade = { dir: 1, k: 0, then: 'out' };
  }
  function tickFade(dt) {
    if (!fade) return;
    fade.k = clamp(fade.k + fade.dir * dt / FADE, 0, 1);
    if (fade.dir > 0 && fade.k >= 1) { if (fade.then === 'in') goInside(); else goOutside(); fade.dir = -1; }
    else if (fade.dir < 0 && fade.k <= 0) { if (fade.then === 'out') api.on = false; fade = null; if (fadeTxt) fadeTxt.textContent = FADE_TEXT; }
    if (fadeEl) { const o = fade ? fade.k : 0; fadeEl.hidden = !o; fadeEl.style.opacity = o; }
  }

  // ---------- jedes Bild ----------
  function update(dt, blocked) {
    const t = performance.now() / 1000;
    for (const s of outSpin) s.o.rotation.y += dt * 0.7 * s.k;
    tickFade(dt);
    doorThing.x = api.on ? 1e5 : door.x;   // Türknopf draußen ruht, solange man drinnen ist
    if (!inside || blocked || !built) return;
    spinBoost = Math.max(0, spinBoost - dt / 6);
    for (const s of spin) s.o.rotation.y += dt * (0.7 + spinBoost * 4) * s.k;
    smokeT = Math.max(0, smokeT - dt);
    smokes.forEach((s, i) => { const m = mouth[i % mouth.length], ph = (t * 0.28 + s.userData.ph) % 1; s.position.set(m.x + Math.sin(t * 1.3 + i) * 0.05 * ph, m.y + ph * 0.6, m.z + ph * 0.12); s.scale.setScalar(0.05 + ph * 0.2); s.material.opacity = Math.min(1, smokeT / 3) * 0.5 * Math.sin(Math.PI * ph); });
    knack = Math.max(0, knack - dt);
    jaws.forEach((j, i) => { j.position.y = 0.445 - (knack > 0 && i === 2 ? Math.abs(Math.sin(knack * 16)) * 0.06 : 0); });
    for (const a of arch) a.visible = archOn;
    for (const s of stars) s.visible = starOn || s.isGroup;
    if (stars[0]) { stars[0].rotation.y += dt * 0.15; stars[0].scale.setScalar(starOn ? 1 : 0.92); }
    if (trainOn) trainK += dt * 0.9;
    for (const c of loco || []) { const k = trainK - c.userData.lag; c.position.set(5.4 + Math.cos(k) * 0.64, H2 + 0.77, 1.75 + Math.sin(k) * 0.48); c.rotation.y = -Math.atan2(Math.cos(k) * 0.48, -Math.sin(k) * 0.64); }
    // fünf echte Lichter wandern zu den nächsten Laternen
    lanterns.sort((p, q) => p.distanceToSquared(camera.position) - q.distanceToSquared(camera.position));
    lights.forEach((l, i) => { if (lanterns[i]) l.position.copy(lanterns[i]); });
    if (keeper) { const p = keeper.userData.parts, near = Math.hypot(P.x - 1.85, P.z - 3.5) < 2.9 && P.y < 0.5; p.head.rotation.y += ((near ? clamp(Math.atan2(P.z - 3.5, 1.85 - P.x), -0.8, 0.8) : Math.sin(t * 0.5) * 0.4) - p.head.rotation.y) * Math.min(1, dt * 3); }
  }

  const api = {
    on: false, get inside() { return inside; }, inRoom, get camBox() { return camBox(P); }, interior: I, enter, exit, walk, update, escape: () => false, tap: () => false,
    place: { x: site.x, z: site.z, door: { x: door.x, z: door.z } },
    outsidePose: () => ({ x: OUT.x, z: OUT.z, yaw: OUT.yaw, pitch: -0.05 }), fireDist: () => 99,
    // Hilfen für automatische Tests
    info: () => ({ on: api.on, inside, fading: !!fade, pos: { x: P.x, z: P.z, y: P.y }, prompt: prompt?.label || null, baubles: S.baubles, smoke: smokeT, spin: spinBoost, arch: archOn, star: starOn, train: trainOn }),
    act: (k) => actions[k]?.(),
    at: (x, z, yaw = 0, pitch = -0.1) => { Object.assign(P, { x, z, y: floorAt(x, z), vx: 0, vz: 0 }); player.yaw = yaw; player.pitch = pitch; eyeCam(); return { x: P.x, z: P.z, y: P.y }; },
    goto: (x, z) => { const n = Math.ceil(Math.hypot(x - P.x, z - P.z) / 0.1); for (let i = n; i > 0; i--) move((x - P.x) / i, (z - P.z) / i); P.y = floorAt(P.x, P.z); eyeCam(); return { x: P.x, z: P.z, y: P.y }; },
  };
  return api;
}
