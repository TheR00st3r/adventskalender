// Weihnachtsladen „Nussknacker & Stern“: draußen ein Fachwerkhaus am Rand des Dorfes (Platz in plaetze.js), drinnen eine eigene Szene
// auf drei versetzten Ebenen mit zwei Treppen, Galerien und einem Winkel dazwischen. Verkauft werden Weihnachtspyramiden, Räuchermännchen,
// Nussknacker, Schwibbögen, Herrnhuter Sterne und Christbaumschmuck. Raumkoordinaten: Ursprung Bodenmitte, Eingang +z.
import * as THREE from 'three';
import { pickLooked } from './look.js';
import { buildVillager } from './characters.js';
import { mergeStatic, snowRoof, lightSpill, firGarland } from './geom.js';

const EYE = 1.62, R = 0.28, FADE = 0.35, W = 5, D = 4.5, TOP = 5.0, H1 = 1.25, H2 = 2.5, BOB = 0.45;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Ebenen und Treppen [x0, x1, z0, z1, Höhe(x, z)]; alles andere ist das Erdgeschoss
const FLOORS = [
  [-W, -0.5, -D, -1.0, () => H1],                                    // Hochparterre: Räuchermännchen
  [1.4, W, -D, -1.2, () => H2],                                      // Dachboden: Christbaumschmuck
  [-2.4, -1.0, -1.0, 0.9, (x, z) => (0.9 - z) / 1.9 * H1],           // Treppe 1
  [-0.5, 1.4, -D, -3.2, (x) => H1 + (x + 0.5) / 1.9 * (H2 - H1)],    // Treppe 2
];
export function floorAt(x, z) { for (const [x0, x1, z0, z1, h] of FLOORS) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return h(x, z); return 0; }
// Möbel [x0, x1, z0, z1, Ebene]
const BOXES = [
  [1.3, 2.7, 1.0, 2.4, 0],        // Tisch mit der großen Pyramide
  [3.5, W, -0.7, 0.9, 0],         // Ladentheke
  [-W, -4.0, 2.4, 3.9, 0],        // Christbaum
  [4.4, W, 1.7, D, 0],            // Regal rechts
  [-W, -4.55, -0.4, 1.9, 0],      // Regal links
  [-0.3, 1.2, -3.1, -2.6, 0],     // Truhe im Winkel
  [-W, -3.9, -D, -2.0, H1],       // Räuchermännchen-Tisch
  [-3.4, -1.6, -D, -4.0, H1],     // Fensterbank mit Schwibbogen
  [2.0, 4.4, -D, -3.9, H2],       // Nussknacker-Bord
  [4.4, W, -3.4, -1.9, H2],       // Kugelregal
];
const LINES = {
  keeper: ['🎅 Herr Lametta: „Willkommen! Alles hier ist von Hand geschnitzt, gedrechselt oder geblasen.“', '🎅 Herr Lametta: „Die Treppe knarrt – das gehört so. Sie ist älter als ich.“',
    '🎅 Herr Lametta: „Oben unterm Dach hängen die schönsten Kugeln. Vorsicht, Kopf!“', '🎅 Herr Lametta: „Ein Räuchermännchen ohne Kerzchen ist nur ein Männchen.“'],
  pyramid: ['🕯️ Du stupst die Flügel an – die Weihnachtspyramide dreht sich schneller, die Engel ziehen ihre Runden.', '🕯️ Die Kerzenwärme treibt das Flügelrad. Unten ziehen die Hirten im Kreis.'],
  smoker: ['💨 Ein Räucherkerzchen glimmt. Das Männchen pafft, es duftet nach Weihrauch.', '💨 Jetzt riecht der ganze Laden nach Tanne und Weihrauch.'],
  nut: ['🥜 Knack! Der Nussknacker hat ganze Arbeit geleistet.', '🥜 Knack! „Zu Diensten“, scheint er zu sagen.'],
  arch: ['🕯️ Die Lichter im Schwibbogen gehen an. Warm leuchtet die kleine Bergmannsszene.', '🕯️ Du knipst den Schwibbogen aus.'],
  star: ['✨ Der Herrnhuter Stern strahlt mit all seinen Zacken.', '✨ Der Stern ruht. Nur das Papier schimmert noch.'],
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
  const box = (g, w, h, d, mat, x, y, z) => mesh(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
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

  // ---------- Figuren aus Holz ----------
  function nutcracker(g, x, y, z, s, coat, jaws) {
    const n = new THREE.Group(); n.position.set(x, y, z); n.scale.setScalar(s); g.add(n);
    const skin = warm(0xf0c9a0), black = lam(0x1d1a1a), gold = warm(0xe2b34a), body = warm(coat);
    for (const k of [-1, 1]) { box(n, 0.07, 0.2, 0.09, black, k * 0.055, 0.1, 0); box(n, 0.05, 0.18, 0.06, body, k * 0.14, 0.34, 0); }
    box(n, 0.21, 0.24, 0.14, body, 0, 0.32, 0); box(n, 0.22, 0.035, 0.15, gold, 0, 0.23, 0);
    box(n, 0.17, 0.17, 0.14, skin, 0, 0.53, 0); for (const k of [-1, 1]) ball(n, 0.017, black, k * 0.04, 0.56, 0.072);
    box(n, 0.12, 0.025, 0.02, lam(0xffffff), 0, 0.49, 0.075);
    cyl(n, 0.11, 0.11, 0.16, black, 0, 0.69, 0); cyl(n, 0.115, 0.115, 0.03, gold, 0, 0.63, 0); ball(n, 0.03, warm(0xd43a3f), 0, 0.79, 0);
    const jaw = box(jaws ? new THREE.Group() : n, 0.13, 0.05, 0.05, warm(0xffffff, 0.12), 0, 0.445, 0.075);
    if (jaws) { jaw.parent.userData.dyn = true; n.add(jaw.parent); jaws.push(jaw); }   // bleibt beim Zusammenfassen einzeln
    return n;
  }
  function smoker(g, x, y, z, coat, hat) {
    cyl(g, 0.065, 0.085, 0.2, warm(coat), x, y + 0.1, z); ball(g, 0.062, warm(0xf0c9a0), x, y + 0.25, z);
    cone(g, 0.085, 0.12, warm(hat), x, y + 0.36, z); ball(g, 0.018, lam(0x2a1c14), x, y + 0.235, z + 0.062);   // offener Mund, hier kommt der Rauch heraus
    cyl(g, 0.012, 0.012, 0.11, lam(0x4a2a16), x + 0.05, y + 0.2, z + 0.07).rotation.x = 1.2;
    return new THREE.Vector3(x, y + 0.24, z + 0.08);
  }
  // Weihnachtspyramide: Stockwerke mit Säulen und Figuren, oben das Flügelrad; die drehenden Teile liegen in eigenen Gruppen
  function pyramid(g, x, y, z, s, spin) {
    const p = new THREE.Group(); p.position.set(x, y, z); p.scale.setScalar(s); g.add(p);
    const wood = warm(0xc99a5e), dark = warm(0x7a4a26);
    [[0.42, 0.0], [0.31, 0.34], [0.21, 0.64]].forEach(([r, h], lvl) => {
      cyl(p, r, r, 0.04, dark, 0, h + 0.02, 0, 16);
      const ring = new THREE.Group(); ring.position.y = h + 0.04; p.add(ring); spin.push({ o: ring, k: lvl % 2 ? -0.6 : 1 });
      for (let i = 0; i < 5 - lvl; i++) { const a = i / (5 - lvl) * 6.283, px = Math.cos(a) * r * 0.66, pz = Math.sin(a) * r * 0.66; cone(ring, 0.04, 0.12, warm([0xd43a3f, 0x2f6fb3, 0x2f8a55, 0xf3ead6, 0xe2b34a][(i + lvl) % 5]), px, 0.06, pz, 8); ball(ring, 0.028, warm(0xf0c9a0), px, 0.14, pz); }
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; cyl(p, 0.012, 0.012, 0.3, wood, Math.cos(a) * r * 0.9, h + 0.19, Math.sin(a) * r * 0.9, 6); }
    });
    cyl(p, 0.015, 0.015, 1.15, dark, 0, 0.58, 0, 6);
    const wheel = new THREE.Group(); wheel.position.y = 1.15; p.add(wheel); spin.push({ o: wheel, k: 1.6 });
    for (let i = 0; i < 10; i++) { const arm = new THREE.Group(); arm.rotation.y = i * 0.628; wheel.add(arm); box(arm, 0.3, 0.008, 0.085, wood, 0.2, 0, 0).rotation.x = 0.4; }
    for (let i = 0; i < 6; i++) { const a = i * 1.047; cyl(p, 0.018, 0.018, 0.09, warm(0xf3ead6), Math.cos(a) * 0.46, 0.09, Math.sin(a) * 0.46, 8); cone(p, 0.016, 0.05, lit(0xffc860, 2), Math.cos(a) * 0.46, 0.17, Math.sin(a) * 0.46, 6); }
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
  const baubles = (g, x0, x1, y, z, n, seed) => { for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * i / Math.max(1, n - 1), c = BAUBLES[(i * 5 + seed) % BAUBLES.length][1], drop = 0.04 + ((i * 7 + seed) % 4) * 0.035;
    box(g, 0.006, drop, 0.006, lam(0x8a7a5a), x, y - drop / 2, z); ball(g, 0.065 + ((i + seed) % 3) * 0.012, warm(c, 0.45), x, y - drop - 0.06, z); } };
  const shelf = (g, len, levels, seed) => {   // Wandregal entlang x, voller Schnitzwaren
    const wood = planks(0x6a4428);
    for (const k of [-1, 1]) box(g, 0.07, levels * 0.5 + 0.2, 0.42, wood, k * len / 2, (levels * 0.5 + 0.2) / 2, 0);
    for (let l = 0; l < levels; l++) { const y = 0.3 + l * 0.5; box(g, len, 0.05, 0.44, wood, 0, y, 0);
      for (let i = 0; i < Math.floor(len / 0.28); i++) { const x = -len / 2 + 0.2 + i * 0.28, k = (i * 3 + l + seed) % 5;
        if (k === 0) nutcracker(g, x, y + 0.02, 0, 0.44, [0xc4262e, 0x2f6fb3, 0x2f8a55][(i + l) % 3]);
        else if (k === 1) smoker(g, x, y + 0.02, 0, [0x2f6e4c, 0x8e2f3a, 0x2f5f8e][(i + l) % 3], 0x4a2a16);
        else if (k === 2) { cone(g, 0.09, 0.3, warm(0x2f7d4f), x, y + 0.2, 0, 10); cyl(g, 0.015, 0.015, 0.05, lam(0x4a2a16), x, y + 0.05, 0, 6); }
        else if (k === 3) { box(g, 0.18, 0.16, 0.16, warm([0xc4262e, 0x2f6fb3, 0xe2b34a][i % 3]), x, y + 0.105, 0); box(g, 0.035, 0.17, 0.17, warm(0xf3ead6), x, y + 0.11, 0); }
        else mstar(g, x, y + 0.17, 0, 0.12, warm([0xf6d37a, 0xe0553f, 0xf6f3ec][l % 3], 0.6)); } }
  };

  // ---------- außen ----------
  const out = new THREE.Group(); out.position.set(site.x, heightAt(site.x, site.z), site.z); out.rotation.y = Math.atan2(-site.x, -site.z); scene.add(out);
  { const g = out, wood = lam(0x4a2a18), plaster = warm(0xd9c3a0, 0.08), stone = lam(0x6a6f80), snow = lam(0xf6f9ff), green = lam(0x2f5e42), win = lit(0xffc870, 1.05);
    box(g, 6.6, 0.3, 5.0, stone, 0, 0.15, 0);
    box(g, 6.4, 2.5, 4.8, planks(0x8a4a30), 0, 1.55, 0);            // Erdgeschoss aus Holz
    box(g, 6.8, 2.0, 5.1, plaster, 0, 3.8, 0);                     // Obergeschoss kragt vor, Fachwerk
    for (const z of [-2.56, 2.56]) { for (const y of [2.86, 4.74]) box(g, 6.9, 0.16, 0.06, wood, 0, y, z); for (const x of [-3.38, -2.0, -0.7, 0.7, 2.0, 3.38]) box(g, 0.14, 1.9, 0.06, wood, x, 3.8, z); for (const [x, a] of [[-2.7, 0.62], [2.7, -0.62]]) box(g, 0.11, 2.2, 0.05, wood, x, 3.8, z).rotation.z = a; }
    for (const x of [-3.41, 3.41]) { for (const y of [2.86, 4.74]) box(g, 0.06, 0.16, 5.15, wood, x, y, 0); for (const z of [-2.54, -0.9, 0.9, 2.54]) box(g, 0.06, 1.9, 0.14, wood, x, 3.8, z); }
    // Satteldach mit Giebel zur Straße
    { const sh = new THREE.Shape(); sh.moveTo(-3.4, 0); sh.lineTo(3.4, 0); sh.lineTo(0, 2.2); sh.closePath(); const gb = mesh(g, new THREE.ExtrudeGeometry(sh, { depth: 5.1, bevelEnabled: false }), plaster, 0, 4.8, -2.55); gb.name = 'giebel';
      const ang = Math.atan2(2.2, 3.4), len = Math.hypot(3.4, 2.2) + 0.45;
      for (const s of [-1, 1]) { const mx = s * (1.7 + Math.cos(ang) * 0.18), my = 5.9 - Math.sin(ang) * 0.18; box(g, len, 0.14, 5.7, green, mx, my + 0.08, 0).rotation.z = -s * ang; box(g, len, 0.16, 5.6, snow, mx + s * 0.06, my + 0.23, 0).rotation.z = -s * ang; }
      box(g, 0.28, 0.24, 5.7, snow, 0, 7.2, 0); }
    // Tür, zwei Schaufenster, Schild, Fenster oben
    box(g, 1.1, 2.0, 0.1, wood, 0, 1.3, 2.43); box(g, 0.5, 0.55, 0.05, win, 0, 1.75, 2.49); box(g, 0.09, 0.09, 0.07, warm(0xe2b34a), 0.36, 1.2, 2.52); box(g, 1.6, 0.14, 0.7, stone, 0, 0.37, 2.75);
    for (const x of [-2.0, 2.0]) { box(g, 1.9, 1.35, 0.06, wood, x, 1.55, 2.42); box(g, 1.7, 1.15, 0.05, lit(0xd89a48, 0.8), x, 1.55, 2.46); box(g, 2.0, 0.12, 0.35, snow, x, 0.83, 2.55);
      for (const k of [-0.28, 0.28]) box(g, 0.04, 1.15, 0.02, wood, x + k * 2, 1.55, 2.5); for (let i = 0; i < 4; i++) ball(g, 0.09, warm(BAUBLES[(i * 2 + (x > 0 ? 1 : 0)) % 6][1], 0.7), x - 0.6 + i * 0.4, 1.85 - (i % 2) * 0.13, 2.56); }
    nutcracker(g, -2.55, 0.9, 2.62, 0.95, 0xc4262e); nutcracker(g, 2.55, 0.9, 2.62, 0.95, 0x2f6fb3);
    sign(g, 3.4, 0.75, ['Nussknacker & Stern', 'Weihnachtsartikel seit 1863'], 0, 2.82, 2.62);
    for (const x of [-2.1, 0, 2.1]) { box(g, 0.95, 1.0, 0.08, wood, x, 3.8, 2.6); box(g, 0.8, 0.85, 0.05, win, x, 3.8, 2.65); box(g, 0.05, 0.85, 0.03, wood, x, 3.8, 2.68); box(g, 0.8, 0.05, 0.03, wood, x, 3.8, 2.68); box(g, 1.05, 0.1, 0.22, snow, x, 3.24, 2.66); }
    for (const [x, ry] of [[-3.44, -1.571], [3.44, 1.571]]) for (const z of [-1.4, 1.4]) { const m = box(g, 0.8, 0.85, 0.06, win, x, 3.8, z); m.rotation.y = ry; }
    box(g, 0.55, 1.6, 0.55, stone, -2.0, 6.3, -1.2); box(g, 0.66, 0.14, 0.66, snow, -2.0, 7.15, -1.2);
    g.add(firGarland(-3.2, 3.2, 2.45, 2.62, 5, 0.18));
    mergeStatic(g);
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
  const I = new THREE.Scene(); I.background = new THREE.Color(0x140c07);
  const spin = [], jaws = [], smokes = [], stars = [], arch = [], fx = [];
  let built = false, keeper = null, mouth = [], tree = null, hung = [];
  function build() {
    I.add(new THREE.HemisphereLight(0xffe6c4, 0x5a3220, 0.95));
    for (const [x, y, z, i, d] of [[1.0, 3.6, 2.0, 3.0, 9], [-3.0, 3.6, -2.6, 2.4, 7], [3.2, 4.4, -2.8, 2.2, 6], [-3.2, 2.6, 2.6, 1.6, 6], [0.4, 2.2, -2.2, 1.3, 4]]) { const l = new THREE.PointLight(0xffcf90, i, d, 1.4); l.position.set(x, y, z); I.add(l); }
    const g = new THREE.Group(); I.add(g);
    const floor = planks(0x8a5c36), beam = lam(0x3a2012), plaster = warm(0xd8bd92, 0.06), rail = planks(0x6a4428), red = warm(0x8e2630);
    box(g, W * 2, 0.1, D * 2, floor, 0, -0.05, 0);
    for (const [x, z, w, d] of [[0, -D - 0.1, W * 2 + 0.4, 0.2], [0, D + 0.1, W * 2 + 0.4, 0.2], [-W - 0.1, 0, 0.2, D * 2], [W + 0.1, 0, 0.2, D * 2]]) { box(g, w, TOP, d, plaster, x, TOP / 2, z); box(g, w === 0.2 ? 0.24 : w, 1.0, d === 0.2 ? 0.24 : d, planks(0x5a3820), x, 0.5, z); }
    box(g, W * 2, 0.1, D * 2, planks(0x4a2c18), 0, TOP + 0.05, 0);
    for (const z of [-3.2, -1.2, 0.8, 2.8]) box(g, W * 2, 0.22, 0.2, beam, 0, TOP - 0.15, z);
    for (const x of [-W + 0.06, W - 0.06]) for (const z of [-3.2, -1.2, 0.8, 2.8]) box(g, 0.14, TOP, 0.18, beam, x, TOP / 2, z);
    // Ebenen: Holzboden, Unterbau, Stützbalken
    const deck = (x0, x1, z0, z1, h) => { box(g, x1 - x0, 0.16, z1 - z0, floor, (x0 + x1) / 2, h - 0.08, (z0 + z1) / 2); box(g, x1 - x0, 0.2, 0.14, beam, (x0 + x1) / 2, h - 0.2, z1 - 0.07); };
    deck(-W, -0.5, -D, -1.0, H1); deck(1.4, W, -D, -1.2, H2);
    box(g, 4.5, H1 - 0.16, 0.08, planks(0x6e4a2c), -2.75, (H1 - 0.16) / 2, -1.08);   // Front unter dem Hochparterre (mit Türchen)
    for (const x of [-4.2, -3.2]) { box(g, 0.7, 0.75, 0.05, rail, x, 0.45, -1.02); ball(g, 0.03, warm(0xe2b34a), x + 0.24, 0.48, -0.98); }
    for (const [x, z] of [[1.5, -1.3], [4.9, -1.3], [1.5, -3.1]]) box(g, 0.18, H2 - 0.16, 0.18, beam, x, (H2 - 0.16) / 2, z);
    box(g, 0.1, H2 - 0.16, 1.0, planks(0x5a3820), 1.45, (H2 - 0.16) / 2, -3.95);
    // Treppen: Stufen mit Wangen
    for (let i = 0; i < 7; i++) { const h = H1 * (i + 1) / 7; box(g, 1.4, h, 1.9 / 7, i % 2 ? floor : rail, -1.7, h / 2, 0.9 - 1.9 * (i + 0.5) / 7); }
    for (let i = 0; i < 7; i++) { const h = H1 + (H2 - H1) * (i + 1) / 7; box(g, 1.9 / 7, h, 1.3, i % 2 ? floor : rail, -0.5 + 1.9 * (i + 0.5) / 7, h / 2, -3.85); }
    // Geländer
    const railing = (x0, z0, x1, z1, y0, y1 = y0) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 0.45));
      for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t; box(g, 0.07, 0.92, 0.07, rail, x, y + 0.46, z); if (i % 2 === 0) ball(g, 0.055, rail, x, y + 0.98, z); }
      const top = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), m = box(g, top.length(), 0.08, 0.1, beam, (x0 + x1) / 2, (y0 + y1) / 2 + 0.92, (z0 + z1) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), top.normalize()); };
    railing(-4.95, -1.03, -2.45, -1.03, H1); railing(-0.95, -1.03, -0.53, -1.03, H1); railing(-0.53, -1.03, -0.53, -3.2, H1);
    railing(1.43, -1.23, 4.95, -1.23, H2); railing(1.43, -1.23, 1.43, -3.2, H2);
    railing(-2.42, 0.9, -2.42, -1.0, 0, H1); railing(-0.98, 0.9, -0.98, -1.0, 0, H1); railing(-0.5, -3.17, 1.4, -3.17, H1, H2);
    for (const [x, y, z, ry] of [[-2.7, 3.0, -D + 0.02, 0], [-W + 0.02, 2.2, 1.6, 1.571], [W - 0.02, 2.0, 2.9, -1.571], [3.2, 4.0, -D + 0.02, 0]]) {   // Fenster zur Nacht
      const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry; g.add(f);
      box(f, 1.3, 1.0, 0.03, lit(0x24386e, 1), 0, 0, 0); for (let i = 0; i < 14; i++) ball(f, 0.012, lit(0xffffff, 1.2), -0.55 + (i * 0.37) % 1.1, -0.4 + (i * 0.23) % 0.8, 0.02);
      for (const k of [-1, 0, 1]) box(f, 0.07, 1.08, 0.06, beam, k * 0.66, 0, 0.03); for (const k of [-1, 1]) box(f, 1.4, 0.07, 0.06, beam, 0, k * 0.52, 0.03); box(f, 1.5, 0.07, 0.2, rail, 0, -0.58, 0.08);
      for (const k of [-1, 1]) box(f, 0.22, 1.05, 0.05, red, k * 0.82, 0, 0.07); }
    // Ausgang
    box(g, 1.2, 2.15, 0.08, planks(0x5a3420), 0, 1.075, D - 0.02); box(g, 0.45, 0.45, 0.02, lit(0x24386e, 1), 0, 1.55, D - 0.07); ball(g, 0.045, warm(0xe2b34a), -0.4, 1.0, D - 0.09);
    for (const [x, y, z, ry, len] of [[0, 3.2, D - 0.12, Math.PI, 9], [0, 4.45, -D + 0.12, 0, 9]]) { const a = new THREE.Group(); a.position.set(x, y, z); a.rotation.y = ry; a.add(firGarland(-len / 2, len / 2, 0, 0, 7, 0.16)); g.add(a); }
    // Teppich
    box(g, 3.2, 0.012, 2.4, red, 0.6, 0.008, 1.9); box(g, 2.8, 0.014, 2.0, warm(0x2f5e42, 0.1), 0.6, 0.012, 1.9);
    // Erdgeschoss: Pyramidentisch, Theke, Regale, Truhe
    box(g, 1.4, 0.08, 1.4, rail, 2.0, 0.72, 1.7); for (const dx of [-0.6, 0.6]) for (const dz of [-0.6, 0.6]) box(g, 0.1, 0.72, 0.1, beam, 2.0 + dx, 0.36, 1.7 + dz);
    box(g, 0.75, 1.0, 1.6, planks(0x7a4e2e), 3.95, 0.5, 0.1); box(g, 0.9, 0.08, 1.7, planks(0xc9a06a), 3.95, 1.04, 0.1);
    box(g, 0.3, 0.22, 0.4, warm(0x8a6a2a), 3.9, 1.19, 0.55); smoker(g, 3.8, 1.08, -0.35, 0x2f6e4c, 0x8e2f3a); nutcracker(g, 3.85, 1.08, -0.05, 0.6, 0x2f6fb3);
    { const s = new THREE.Group(); s.position.set(4.72, 0, 3.05); s.rotation.y = -1.571; g.add(s); shelf(s, 2.5, 4, 1); }
    { const s = new THREE.Group(); s.position.set(-4.76, 0, 0.75); s.rotation.y = 1.571; g.add(s); shelf(s, 2.2, 3, 3); }
    box(g, 1.4, 0.55, 0.48, planks(0x6a3a22), 0.45, 0.28, -2.85); for (const x of [-0.1, 1.0]) box(g, 0.08, 0.58, 0.5, lam(0x2a1a10), x, 0.29, -2.85);
    box(g, 0.3, 0.16, 0.22, warm(0x8e2630), 0.45, 0.63, -2.85); cyl(g, 0.07, 0.07, 0.2, warm(0xe2b34a), 0.45, 0.74, -2.85).rotation.z = 1.571;   // Spieldose
    sign(g, 1.6, 0.42, ['Winkel der Spieldosen'], 0.45, 1.75, -D + 0.04);
    sign(g, 1.7, 0.38, ['Räucherstube'], -2.7, 4.0, -D + 0.14); sign(g, 2.0, 0.38, ['Christbaumboden →'], 0.1, 3.75, -D + 0.14);
    sign(g, 2.2, 0.55, ['Nussknacker & Stern', 'seit 1863'], 0, 2.75, D - 0.08).rotation.y = Math.PI;
    // Christbaum
    cyl(g, 0.12, 0.14, 0.4, lam(0x4a2a16), -4.45, 0.2, 3.15);
    for (const [r, h, y] of [[0.75, 0.9, 0.8], [0.6, 0.8, 1.35], [0.42, 0.7, 1.85]]) cone(g, r, h, warm(0x1f5c38, 0.18), -4.45, y, 3.15, 16);
    for (let i = 0; i < 22; i++) { const t = i / 22, a = i * 2.4, r = 0.7 * (1 - t) + 0.08, y = 0.55 + t * 1.6; ball(g, 0.055, warm(BAUBLES[i % 6][1], 0.6), -4.45 + Math.cos(a) * r, y, 3.15 + Math.sin(a) * r); }
    // Hochparterre: Räuchermännchen und Schwibbogen
    box(g, 1.0, 0.07, 2.4, rail, -4.4, H1 + 0.74, -3.2); for (const z of [-4.3, -2.1]) box(g, 0.9, 0.72, 0.08, beam, -4.4, H1 + 0.36, z);
    mouth = [];
    for (let i = 0; i < 6; i++) mouth.push(smoker(g, -4.5 + (i % 2) * 0.28, H1 + 0.78, -4.15 + i * 0.37, [0x2f6e4c, 0x8e2f3a, 0x2f5f8e, 0x7a4a8e, 0xa8782f, 0x4a4a5a][i], i % 2 ? 0x2a1a10 : 0x8e2f3a));
    box(g, 1.8, 0.07, 0.45, rail, -2.5, H1 + 0.82, -4.22); for (const x of [-3.3, -1.7]) box(g, 0.08, 0.8, 0.4, beam, x, H1 + 0.4, -4.22);
    { const y = H1 + 0.86; mesh(g, new THREE.TorusGeometry(0.62, 0.04, 8, 28, Math.PI), warm(0xc99a5e), -2.5, y, -4.22); box(g, 1.34, 0.05, 0.14, warm(0xc99a5e), -2.5, y, -4.22);
      for (let i = 0; i < 7; i++) { const a = 0.22 + i * 0.45, x = -2.5 + Math.cos(a) * 0.62, cy = y + Math.sin(a) * 0.62; cyl(g, 0.018, 0.018, 0.1, warm(0xf3ead6), x, cy + 0.07, -4.22, 8); const f = cone(I, 0.022, 0.06, lit(0xffc860, 2.2), x, cy + 0.15, -4.22, 7); arch.push(f); }
      for (const [x, c] of [[-2.8, 0x2f5f8e], [-2.5, 0x8e2f3a], [-2.2, 0x2f6e4c]]) { cone(g, 0.07, 0.22, warm(c), x, y + 0.14, -4.22, 9); ball(g, 0.042, warm(0xf0c9a0), x, y + 0.29, -4.22); }
      arch.push(glow(I, 0xffb860, 1.7, 0.22, -2.5, y + 0.4, -4.1)); }
    { const s = new THREE.Group(); s.position.set(-W + 0.25, H1, -1.55); s.rotation.y = 1.571; g.add(s); shelf(s, 0.9, 3, 4); }
    // Dachboden: Nussknacker-Parade, Kugeln, Sterne
    box(g, 2.4, 0.07, 0.5, rail, 3.2, H2 + 0.78, -4.2); for (const x of [2.1, 4.3]) box(g, 0.08, 0.76, 0.46, beam, x, H2 + 0.38, -4.2);
    for (let i = 0; i < 6; i++) nutcracker(g, 2.2 + i * 0.4, H2 + 0.82, -4.2, 0.82 + (i % 2) * 0.16, [0xc4262e, 0x2f6fb3, 0x2f8a55, 0xe2b34a, 0x7a4a8e, 0xc4262e][i], jaws);
    { const s = new THREE.Group(); s.position.set(4.74, H2, -2.65); s.rotation.y = -1.571; g.add(s); shelf(s, 1.4, 2, 2); }
    for (const [z, seed] of [[-3.3, 0], [-2.4, 2], [-1.6, 4]]) { box(g, 2.8, 0.04, 0.05, beam, 3.3, TOP - 0.13, z); baubles(g, 2.1, 4.5, TOP - 0.15, z, 9, seed); }
    for (let i = 0; i < 9; i++) { const x = -3.9 + i * 0.93, z = -0.2 + (i % 3) * 1.05; box(g, 0.008, 0.5 + (i % 3) * 0.18, 0.008, lam(0x6a5a3a), x, TOP - 0.45, z); if (i !== 4) mstar(g, x, TOP - 0.75 - (i % 3) * 0.18, z, 0.17, warm([0xf6d37a, 0xe0553f, 0xf6f3ec][i % 3], 0.75)); }
    mergeStatic(g);
    // bewegliche Teile (nach dem Zusammenfassen)
    pyramid(I, 2.0, 0.76, 1.7, 1.15, spin);
    stars.push(mstar(I, 0.6, 3.5, 1.0, 0.45, lit(0xffd56a, 1.3))); stars.push(glow(I, 0xffd070, 2.6, 0.3, 0.6, 3.5, 1.0));
    box(I, 0.01, 1.2, 0.01, lam(0x6a5a3a), 0.6, 4.35, 1.0);
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xe6e8f0, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 14; I.add(s); smokes.push(s); }
    keeper = buildVillager({ coat: 0x2f5e42, hat: 0xc4262e, scarf: 0xf3d36a, hair: 0xd8d0c0, beard: true });
    keeper.position.set(4.55, 0, 0.1); keeper.rotation.y = -1.571; I.add(keeper);
    tree = new THREE.Group(); I.add(tree); built = true; hang(Math.min(S.baubles, 24));
  }
  function hang(n) { while (tree && hung.length < n) { const i = hung.length, t = (i % 12) / 12, a = i * 1.9 + 0.7, r = 0.74 * (1 - t) + 0.12; hung.push(ball(tree, 0.075, warm(BAUBLES[i % 6][1], 0.8), -4.45 + Math.cos(a) * r, 0.62 + t * 1.55, 3.15 + Math.sin(a) * r)); } }

  // ---------- Tun ----------
  const P = { x: 0, z: 3.5, y: 0, vx: 0, vz: 0, bob: 0, stride: 0 };
  let inside = false, fade = null, prompt = null, spinBoost = 0, smokeT = 0, knack = 0, archOn = false, starOn = true, music = null;
  const idx = {}, next = (k) => LINES[k][(idx[k] = (idx[k] ?? -1) + 1) % LINES[k].length];
  const tell = (t) => onThing?.('laden-hint', t);
  const actions = {
    keeper: () => { audio?.silverBell?.(0.2); tell(next('keeper')); },
    pyramid: () => { spinBoost = 1; audio?.silverBell?.(0.3); tell(next('pyramid')); },
    smoke: () => { smokeT = 20; audio?.pop?.(); tell(next('smoker')); },
    nut: () => { knack = 0.6; audio?.woodStep?.(1); setTimeout(() => audio?.woodStep?.(1), 180); tell(next('nut')); },
    arch: () => { archOn = !archOn; audio?.pop?.(); tell(LINES.arch[archOn ? 0 : 1]); },
    star: () => { starOn = !starOn; audio?.ornament?.('add'); tell(LINES.star[starOn ? 0 : 1]); },
    music: () => { music?.stop?.(); music = audio?.musicbox?.([[784, 0.45, 392], [880, 0.45, 440], [784, 0.45, 392], [659, 0.9, 330], [784, 0.45, 392], [880, 0.45, 440], [784, 0.45, 392], [659, 1.2, 262]]) || null; tell(next('music')); },
    bauble: () => { const [name] = BAUBLES[S.baubles % BAUBLES.length]; S.baubles++; save(); hang(Math.min(S.baubles, 24)); audio?.ornament?.('add'); onThing?.('laden-bauble', { n: S.baubles, name }); },
    exit: () => exit(),
  };
  const act = (label, fn) => ({ label, action: fn });
  const acts = {
    exit: act('🚪 Nach draußen gehen', actions.exit), keeper: act('🎅 Mit Herrn Lametta plaudern', actions.keeper), pyramid: act('🕯️ Pyramide anstupsen', actions.pyramid),
    smoke: act('💨 Räuchermännchen anzünden', actions.smoke), nut: act('🥜 Nuss knacken lassen', actions.nut), arch: act('🕯️ Schwibbogen an- und ausknipsen', actions.arch),
    star: act('✨ Herrnhuter Stern schalten', actions.star), music: act('🎶 Spieldose aufziehen', actions.music), bauble: act('🔴 Christbaumkugel aussuchen', actions.bauble),
  };
  function nearSpot() {   // nur, was auf derselben Ebene liegt, nah ist und angeschaut wird
    const me = { x: P.x, z: P.z, yaw: player.yaw, pitch: player.pitch };
    const on = (y, x, z, r, a) => Math.abs(P.y - y) < 0.4 && Math.hypot(P.x - x, P.z - z) < r && a;
    return pickLooked(me, [
      [on(0, 0, D, 1.5, acts.exit), 0, D, 0.7], [on(0, 4.3, 0.1, 1.9, acts.keeper), 4.55, 0.1, 0.5], [on(0, 2.0, 1.7, 1.8, acts.pyramid), 2.0, 1.7, 0.6],
      [on(0, 0.45, -2.85, 1.4, acts.music), 0.45, -2.85, 0.4], [on(0, 0.6, 1.0, 1.1, acts.star), 0.6, 1.0, 0.6],
      [on(H1, -4.4, -3.2, 1.9, acts.smoke), -4.4, -3.2, 0.9], [on(H1, -2.5, -4.2, 1.6, acts.arch), -2.5, -4.2, 0.6],
      [on(H2, 3.2, -4.2, 1.8, acts.nut), 3.2, -4.2, 1.0], [on(H2, 3.3, -2.4, 1.5, acts.bauble), 3.3, -2.4, 0.9],
    ], prompt);
  }
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }

  // ---------- Gehen: Ebenenwechsel nur über die Treppen ----------
  function free(x, z, y) {
    if (Math.abs(x) > W - R || Math.abs(z) > D - R) return false;
    for (let i = 0; i < 8; i++) if (Math.abs(floorAt(clamp(x + Math.cos(i * 0.785) * R, -W, W), clamp(z + Math.sin(i * 0.785) * R, -D, D)) - y) > BOB) return false;
    const fy = floorAt(x, z);
    return !BOXES.some(([x0, x1, z0, z1, h]) => Math.abs(fy - h) < 0.6 && x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R);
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
    inside = true; Object.assign(P, { x: 0, z: 3.5, y: 0, vx: 0, vz: 0 }); player.yaw = 0.1; player.pitch = 0.02;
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
    if (keeper) { const p = keeper.userData.parts, near = Math.hypot(P.x - 4.55, P.z - 0.1) < 2.6 && P.y < 0.5; p.head.rotation.y += ((near ? clamp(Math.atan2(P.z - 0.1, 4.55 - P.x), -0.8, 0.8) : Math.sin(t * 0.5) * 0.4) - p.head.rotation.y) * Math.min(1, dt * 3); }
  }

  const api = {
    on: false, get inside() { return inside; }, interior: I, enter, exit, walk, update, escape: () => false, tap: () => false,
    place: { x: site.x, z: site.z, door: { x: door.x, z: door.z } },
    outsidePose: () => ({ x: OUT.x, z: OUT.z, yaw: OUT.yaw, pitch: -0.05 }), fireDist: () => 99,
    // Hilfen für automatische Tests
    info: () => ({ on: api.on, inside, fading: !!fade, pos: { x: P.x, z: P.z, y: P.y }, prompt: prompt?.label || null, baubles: S.baubles, smoke: smokeT, spin: spinBoost, arch: archOn, star: starOn }),
    act: (k) => actions[k]?.(),
    at: (x, z, yaw = 0, pitch = -0.1) => { Object.assign(P, { x, z, y: floorAt(x, z), vx: 0, vz: 0 }); player.yaw = yaw; player.pitch = pitch; eyeCam(); return { x: P.x, z: P.z, y: P.y }; },
    goto: (x, z) => { const n = Math.ceil(Math.hypot(x - P.x, z - P.z) / 0.1); for (let i = n; i > 0; i--) move((x - P.x) / i, (z - P.z) / i); P.y = floorAt(P.x, P.z); eyeCam(); return { x: P.x, z: P.z, y: P.y }; },
  };
  return api;
}
