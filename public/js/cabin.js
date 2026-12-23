// Das eigene Blockhaus etwas außerhalb des Dorfes: draußen mit Veranda, Trampelpfad und kleinen Laternen, drinnen (nahtlos in der Hauptszene, ohne Abblenden:
// Fenster und Tür sind echte Öffnungen, die Tür geht auf und man läuft hinein) eine Stube zum Verweilen: Holz nachlegen, aufs Sofa kuscheln, Kakao für zwei
// kochen, die Katze kraulen, die Baumlichter umschalten und eine Schallplatte auflegen. Raumkoordinaten (Haus = Stube): Ursprung Bodenmitte, Eingang +z, Kamin -z.
// Modelle: assets/blender/blockhaus.py (außen, mit den Blockwänden), blockstube.py (innen, erst in der Nähe geladen). Die Stube hat keine Lichter, sondern
// eingebackene Vertexfarben (bakeLit): PointLights würden jedes Material im Dorf verteuern. Der Zufallsstrom `rng` der Welt wird hier nie benutzt.
import * as THREE from 'three';
import { lookScore } from './look.js';
import { loadModels, hasModel, instance } from './models.js';
import { mergeStatic, tierGeo, tierSnow } from './geom.js';
import { powder } from './detail.js';
import { GRAMMOPHON_SONGS as SONGS, hz } from './songs.js';
import { woodMats, logGeometry } from './props.js';

const SIPS = 5, PLATE = 5, PLATE_AT = [0.31, -0.84], F = 0.2, FR = F + 0.07, W = 3.64, D = 3.14, MG = 0.28, DOOR_OPEN = 1.35;   // F: Fußboden im Hausmodell; W, D: Stammachsen (blockhaus.py)
// Hindernisse in der Stube [x0, x1, z0, z1]: Kamin, Katzenkorb, Holzkorb, Baum mit Geschenken, Lesesessel mit Stehlampe, Küche, Fensterbank, Regal, Grammophon, Sofa, Tischchen, Garderobe
const BOXES = [[-1.2, 1.2, -3, -2.15], [1.2, 1.98, -2.82, -2.08], [-1.75, -1.15, -3, -2.4], [2.0, 3.4, 1.1, 2.5], [-3.1, -2.1, -2.95, -1.95], [-2.15, -1.85, -2.95, -2.65], [2.7, 3.5, -2.55, -0.75],
  [-3.5, -3.0, -1.05, 0.45], [-3.5, -3.1, -2.82, -1.75], [-3.45, -2.75, 0.8, 1.5], [-1.36, 1.36, -0.05, 0.88], [-0.52, 0.52, -1.1, -0.54], [0.85, 2.15, 2.62, 3]];
// Wände und Außenhindernisse [x0, x1, z0, z1] (Stammwand 0.28 dick plus Abstand zur Kamera): Rückwand, Kamin, Seitenwände, Vorderwand beidseits der Tür, Veranda, Holzstapel, Klotz
const OUTER = [[-4.2, 4.2, -3.56, -2.72], [-0.95 - MG, 0.95 + MG, -4.3, -3.0], [-4.06, -3.22, -3.5, 3.5], [3.22, 4.06, -3.5, 3.5],
  [-4.2, -0.38, 2.72, 3.56], [0.38, 4.2, 2.72, 3.56], [-3.8, -3.24, 3.3, 4.52], [3.24, 3.8, 3.3, 4.52], [0.9, 3.8, 3.96, 4.52], [-3.8, -0.9, 3.96, 4.52], [-3.7, -2.0, 3.56, 4.25], [-4.64, -3.64, -3.0, -1.2], [-4.5, -3.9, 0.9, 1.5],
  // Klohäuschen hinten rechts (blockhaus.py, Mitte 5,8 / 1,5): Rück-, Seiten- und Frontwände mit Türlücke, die offene Tür, die Sitzbank
];
// Klohäuschen: Boxen im eigenen Rahmen (Mitte 5,8 / 1,5), der um KANG zum Haus gedreht ist
const KANG = 25 * Math.PI / 180, kC = Math.cos(KANG), kS = Math.sin(KANG);
const k2h = (fx, fz) => { const dx = fx - 5.8, dy = -(fz - 1.5); return { x: 5.8 + dx * kC + dy * kS, z: 1.5 - (-dx * kS + dy * kC) }; };   // Rahmen -> Haus
const h2k = (x, z) => { const dx = x - 5.8, dy = -(z - 1.5); return { x: 5.8 + dx * kC - dy * kS, z: 1.5 - (dx * kS + dy * kC) }; };   // Haus -> Rahmen
const KLO_WALLS = [[4.7, 6.9, 0.2, 0.8], [4.7, 5.3, 0.2, 2.8], [6.3, 6.9, 0.2, 2.8], [4.7, 5.47, 2.2, 2.8], [6.13, 6.9, 2.2, 2.8], [5.2, 6.4, 0.2, 1.35]];   // 0,3 m Abstand zu Wand und Tür, sonst schneidet die Kamera (near 0,25) hindurch
const KLO_GAP = [5.3, 6.3, 2.2, 2.8], KLO_PANEL = [5.03, 5.63, 2.35, 3.6];   // geschlossene Tür / offene Tür des Klohäuschens
const DOOR_GAP = [-0.4, 0.4, 2.72, 3.56];   // solange die Tür zu ist
// Galerie über der hinteren Hälfte (Boden auf 2,45 m) mit steiler Treppe links; Raumkoordinaten wie oben (Galerie: z < -0.3)
const LOFT_H = 2.65, ST = { x0: -2.1, x1: -1.4, zb: 1.5, zt: -0.3 }, LOFT_X = 1.45, LOFT_Z0 = -2.72;   // LOFT_X: weiter außen stößt man mit dem Kopf ans Dach
const LOFT_BOXES = [[0.84, 2.84, -2.7, -1.4], [0.9, 1.3, -1.35, -1.01], [0.9, 1.3, -3, -2.7], [-0.75, 0.75, -3, -2.58]];   // Bett, zwei Nachttische, Kaminschacht
const SEAT = { x: 0, y: 1.23, z: 0.42, stand: [1.72, 0.36] };
const BEDSPOT = { x: 1.2, y: 3.6, z: -2.05, stand: [0.3, -1.9], pitch: 0.9, yaw: -Math.PI / 2 };   // Kissen im Galeriebett; Blick zum Dachfenster (nach vorn, schräg nach oben)
const BED_LINES = ['Plumps! Das Bett federt kurz nach. Ob man hier die Sterne sieht? ✨', 'Die Flickendecke riecht nach Zimt und Kaminfeuer. 🧵', 'Der Teddy sagt: „Noch fünf Minuten.“ 🧸'], CHEST_LINES = ['Eine Truhe voller Wollsocken, die alle ein Gegenstück suchen. 🧦', 'Ganz unten liegt ein Schlitten-Foto mit Eselsohr. 🛷', 'Ein Stapel Briefe, mit rotem Band verschnürt. ❤️'];
const WINDOW_LINES = ['Draußen schneit es leise. Wie gut, hier drinnen zu sein. ❄️', 'Im Dorf brennen alle Lichter. 🏘️', 'Der Mond schaut kurz herein und zieht weiter. 🌙', 'Irgendwo da hinten pfeift der PolarXpress. 🚂'];
const SHELF_LINES = ['📖 Ein Buch mit Eselsohr: „Die schönsten Wintertage sind die, an denen man nirgends hin muss.“', '📖 Ein altes Rezeptheft. Auf der Zimtstern-Seite klebt noch etwas Teig. 🍪', '📖 Ein Fotoalbum mit lauter leeren Seiten – Platz für alles, was noch kommt. 📷', '📖 Ein Atlas. Beim Nordpol hat jemand ein Herz hingemalt. ❤️'];
// Bretle: je nach Herkunft (Keksdose oder in der Bäckerei selbst gebacken: blass, goldbraun, verbrannt)
const BRETLE_LINES = {
  keks: ['🍪 Knusper … nur noch eins. Wirklich.', '🍪 Mmmh, Zimt und Butter. Schmeckt nach früher.', '🍪 Krümel auf dem Sofa? Das war die Katze.', '🍪 Kalorien zählen im Advent nicht. Steht irgendwo.', '🍪 Wer hat hier heimlich genascht? Ach so. Du.'],
  golden: ['🍪 Selbst gebacken und goldbraun – besser als jede Keksdose! ❤️', '🍪 Außen knusprig, innen zart. Das warst du!'],
  pale: ['🍪 Selbst gebacken, noch ein bisschen weich – fast wie Teig naschen. Also perfekt.'],
  burnt: ['🍪 Kräftiges Röstaroma … mit Liebe gebacken zählt trotzdem. ❤️', '🍪 Knirsch. Außen Kohle, innen Herz.'],
};
const CAT_LINES = ['Prrrrr … 🐈', 'Die Katze blinzelt dich lange an. Das heißt: Ich mag dich.', 'Mrrau. Weitermachen, bitte.', 'Sie rollt sich noch ein bisschen runder zusammen. 💤'];
// Lichtquellen der Stube für die Vertexfarben: x, y, z, Farbe, Stärke, Reichweite
const LIGHTS = [[0, 0.8, -2.0, [1, 0.56, 0.26], 3.2, 3.8], [0, 2.4, 0.9, [1, 0.84, 0.62], 2.0, 5.0], [2.6, 1.5, 1.8, [1, 0.8, 0.5], 1.0, 3.2], [2.4, 1.6, -1.6, [1, 0.72, 0.46], 0.9, 2.6], [-2.0, 1.6, -2.8, [1, 0.85, 0.55], 1.1, 2.6], [-1.55, 3.2, -2.72, [1, 0.8, 0.5], 1.3, 3.4], [0, 3.6, -1.6, [1, 0.8, 0.55], 0.9, 4.2], [-1.0, 4.2, 1.0, [1, 0.8, 0.55], 1.3, 5.0], [1.0, 4.0, -0.5, [1, 0.8, 0.55], 1.0, 4.5], [0, 4.6, 2.0, [1, 0.82, 0.6], 1.0, 4.5]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const pick = (a) => a[(Math.random() * a.length) | 0];

function readState() {
  const s = { lights: 0, sips: 0, visited: false, plate: Array(PLATE).fill('keks') };
  try { const r = JSON.parse(localStorage.getItem('cabin') || 'null'); if (r && typeof r === 'object') { s.lights = clamp(r.lights | 0, 0, 2); s.sips = clamp(r.sips | 0, 0, SIPS); s.visited = !!r.visited; if (Array.isArray(r.plate)) s.plate = r.plate.filter((g) => Object.hasOwn(BRETLE_LINES, g)).slice(0, PLATE); } } catch { /* egal */ }
  return s;
}

/** Warmes Stubenlicht an Punkt p (Raumkoordinaten, Boden y = 0) mit Normale n: Umgebungslicht plus Feuer, Leuchter, Baum und Herd, in out[0..2]. */
function lightAt(p, n, out) {
  // Umgebungslicht schwach und warm; zu Wänden, Ecken und zur Decke hin dunkler (grobe Eckenverschattung), damit Lichtinseln um Feuer, Lampe und Baum entstehen
  const wall = Math.min(clamp((3.5 - Math.abs(p.x)) / 0.55, 0, 1), clamp((3.0 - Math.abs(p.z)) / 0.55, 0, 1)), top = clamp((3.0 - p.y) / 0.8, 0, 1), low = 0.8 + 0.2 * clamp(p.y / 0.25, 0, 1);
  const ao = (0.62 + 0.38 * wall) * (0.88 + 0.12 * top) * low, a = (0.33 + 0.08 * (n.y * 0.5 + 0.5)) * ao; let r = a * 1.06, g = a * 0.84, b = a * 0.62;
  for (const [lx, ly, lz, c, k, range] of LIGHTS) {
    const dx = lx - p.x, dy = ly - p.y, dz = lz - p.z, d = Math.hypot(dx, dy, dz) || 1, nd = Math.max(0, (n.x * dx + n.y * dy + n.z * dz) / d) * 0.75 + 0.25, f = k * nd / (1 + (d / range) * (d / range)) * 0.5;
    r += c[0] * f * (0.55 + 0.45 * ao); g += c[1] * f * (0.55 + 0.45 * ao); b += c[2] * f * (0.55 + 0.45 * ao);
  }
  out[0] = Math.min(1.0, r); out[1] = Math.min(1.0, g); out[2] = Math.min(1.0, b);
  // Außenseiten (Balkenenden, Randstreifen) liegen im Dunkeln: sonst leuchtet die Stube durch die Fugen der Außenwand
  const ox = Math.abs(p.x) > 3.45, oz = Math.abs(p.z) > 2.95, od = (n.x * p.x + n.z * p.z) / (Math.hypot(p.x, p.z) || 1);
  if ((ox || oz) && (od > 0.5 || (n.y > 0.5 && p.y < 0.1) || (Math.abs(p.x) > 3.3 && Math.abs(p.z) > 2.8 && od > -0.3))) { out[0] *= 0.12; out[1] *= 0.12; out[2] *= 0.12; }
}

export function createCabin({ scene, camera, canvas, player, things, playerBlockers, figBlockers, audio, hearts, onThing, setPrompt, canStart, onStart, heightAt, glowTex, softTex, compile, touch, site, clearArea, takeBretle }) {
  const S = readState(); const save = () => { try { localStorage.setItem('cabin', JSON.stringify(S)); } catch { /* egal */ } };
  const { x: HX, z: HZ, rot: ROT } = site, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const wx = (lx, lz) => ({ x: HX + lx * cR + lz * sR, z: HZ - lx * sR + lz * cR });   // Hauskoordinaten (+z = Veranda zum Dorf) -> Welt
  const local = () => { const dx = player.x - HX, dz = player.z - HZ; return { x: dx * cR - dz * sR, z: dx * sR + dz * cR }; };
  const DOOR = wx(0, D + 2.05), OUT_YAW = Math.atan2(-sR, -cR);

  // Boden der Stube knapp über dem höchsten Geländepunkt im Grundriss, damit nichts durch die Dielen ragt (Haus sinkt entsprechend ein)
  let top = site.y; for (let x = -W; x <= W; x += 0.5) for (let z = -D; z <= D; z += 0.5) { const p = wx(x, z); top = Math.max(top, heightAt(p.x, p.z)); }
  const FLOOR_Y = top + 0.1, HY = FLOOR_Y - FR;

  // ---------- Außen ----------
  clearArea(HX, HZ, 11); for (const [lx, lz] of [[0, 8], [-5, 7], [5, 7]]) { const p = wx(lx, lz); clearArea(p.x, p.z, 3.5); }

  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const glowSprite = (color, size, opacity) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(size, size, 1); return s; };
  const house = new THREE.Group(); house.position.set(HX, HY, HZ); house.rotation.y = ROT; scene.add(house);
  const shine = new THREE.MeshBasicMaterial({ color: hot(0xffd98a, 2.0) }), pane = new THREE.MeshBasicMaterial({ color: hot(0xffc46a, 1.45), vertexColors: true });
  let extDoor = null, kDoor = null, houseModel = null; const smokeAt = new THREE.Vector3(0, 6.9, -D - 0.62), signAt = new THREE.Vector3(0, 2.9, D + 0.222);
  if (hasModel('blockhaus')) {
    const m = houseModel = instance('blockhaus'); house.add(m); m.updateMatrixWorld(true);
    m.traverse((o) => { if (!o.isMesh) return; if (o.material.name === 'window') o.material = pane; else if (o.material.name === 'shine') o.material = shine; });
    extDoor = m.getObjectByName('door'); kDoor = m.getObjectByName('kloDoor');
    for (const [n, v] of [['smokeAnchor', smokeAt], ['signAnchor', signAt]]) { const o = m.getObjectByName(n); if (o) v.copy(o.position); }
  } else {   // Rückfall ohne Modell: schlichte Hütte
    const add = (g, mat, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); house.add(o); return o; };
    add(new THREE.BoxGeometry(2 * W, 3, 2 * D), lam(0x7c4c2a), 0, 1.7, 0);
    const roof = add(new THREE.CylinderGeometry(0.01, 6, 2.5, 4, 1), lam(0xeef3ff), 0, 4.4, 0.3); roof.rotation.y = Math.PI / 4;
    extDoor = new THREE.Group(); extDoor.position.set(-0.5, 0.2, D); house.add(extDoor); const d = new THREE.Mesh(new THREE.BoxGeometry(1, 1.9, 0.08), lam(0x5a321a)); d.position.set(0.5, 0.95, 0); extDoor.add(d);
  }
  { // Schild unter dem Giebel
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
    g.font = 'bold 54px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = '#4a2c14'; g.fillStyle = '#fff0c8';
    g.strokeText('Unser Häuschen', 256, 52); g.fillText('Unser Häuschen', 256, 52);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.285), new THREE.MeshLambertMaterial({ map: t, transparent: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.45 }));
    p.position.copy(signAt); p.position.z += 0.006; house.add(p);
  }
  { const gl = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.2), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending }));
    gl.rotation.x = -Math.PI / 2; const p = wx(0, D + 2.3); gl.position.set(0, heightAt(p.x, p.z) + 0.05 - HY, D + 2.3); house.add(gl);   // unter der Oberkante der Trittscheiben (ways.js), sonst glühen sie
    for (const [x, y, z, s, o] of [[-1.85, 1.8, D + 0.5, 2.4, 0.28], [0.78, 1.8, D + 0.5, 1.7, 0.38], [-W - 0.5, 1.8, -0.3, 2.4, 0.22], [k2h(5.8, 1.2).x, 1.95, k2h(5.8, 1.2).z, 1.5, 0.5], [k2h(5.8, 1.2).x, 1.3, k2h(5.8, 1.2).z, 3.2, 0.13]]) { const sp = glowSprite(0xffc070, s, o); sp.position.set(x, y, z); house.add(sp); } }
  const smoke = []; for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe0ea, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 9; house.add(s); smoke.push(s); }

  // Vorgarten (den Weg samt Laternen baut ways.js): Lattenzaun, zwei Schneemänner, die zusammengehören, und ein paar Tannen
  const yard = new THREE.Group(); scene.add(yard);
  const wood = lam(0x6a4326), snowM = powder(lam(0xf2f6ff)), greenA = lam(0x1f5c3c);
  const put = (g, mat, x, y, z, parent = yard) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); parent.add(o); return o; };
  const ground = (lx, lz) => { const p = wx(lx, lz); return { ...p, y: heightAt(p.x, p.z) }; };
  for (const side of [-1, 1]) {   // Lattenzaun links und rechts vom Weg
    const pts = [[side * 1.9, 7.8], [side * 3.9, 7.8], [side * 6.0, 7.4], [side * 6.8, 5.6]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.42);
      for (let j = 0; j <= n; j++) { if (j === 0 && i) continue; const p = ground(ax + (bx - ax) * j / n, az + (bz - az) * j / n), post = j === 0 || j === n; put(new THREE.BoxGeometry(post ? 0.13 : 0.075, post ? 0.72 : 0.52, post ? 0.13 : 0.05), wood, p.x, p.y + (post ? 0.36 : 0.28), p.z).rotation.y = ROT - Math.atan2(bz - az, bx - ax); put(new THREE.SphereGeometry(post ? 0.095 : 0.05, 8, 5), snowM, p.x, p.y + (post ? 0.74 : 0.55), p.z).scale.y = 0.6; if (j % 2 === 0) playerBlockers.push({ x: p.x, z: p.z, r: 0.3 }); }
      const a = ground(ax, az), b = ground(bx, bz), rail = put(new THREE.BoxGeometry(Math.hypot(b.x - a.x, b.z - a.z), 0.06, 0.04), wood, (a.x + b.x) / 2, (a.y + b.y) / 2 + 0.36, (a.z + b.z) / 2); rail.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    }
  }
  const pair = new THREE.Group(); { const p = ground(-4.8, 6.4); pair.position.set(p.x, p.y, p.z); pair.rotation.y = ROT + 0.25; yard.add(pair); }
  for (const [side, col, sc] of [[-1, 0xc4262e, 1], [1, 0x2f7d5a, 0.86]]) {
    const g = new THREE.Group(); g.position.set(side * 0.36, 0, 0); g.rotation.z = side * 0.06; g.scale.setScalar(sc); pair.add(g);
    for (const [r, y] of [[0.36, 0.3], [0.27, 0.77], [0.2, 1.13]]) put(new THREE.SphereGeometry(r, 18, 13), snowM, 0, y, 0, g);
    put(new THREE.TorusGeometry(0.19, 0.055, 8, 18), lam(col), 0, 0.97, 0, g).rotation.x = Math.PI / 2; put(new THREE.BoxGeometry(0.11, 0.3, 0.06), lam(col), side * 0.1, 0.8, 0.24, g);
    put(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 18), lam(0x23232c), 0, 1.29, 0, g); put(new THREE.CylinderGeometry(0.13, 0.14, 0.2, 18), lam(0x23232c), 0, 1.4, 0, g); put(new THREE.CylinderGeometry(0.143, 0.145, 0.05, 18), lam(col), 0, 1.34, 0, g);
    for (const ex of [-0.07, 0.07]) put(new THREE.SphereGeometry(0.027, 8, 6), lam(0x14141a), ex, 1.17, 0.187, g);
    const nose = put(new THREE.ConeGeometry(0.035, 0.17, 8), lam(0xf08a2a), 0, 1.11, 0.27, g); nose.rotation.x = Math.PI / 2;
    for (const y of [0.84, 0.72]) put(new THREE.SphereGeometry(0.027, 8, 6), lam(0x14141a), 0, y, 0.262, g);
    const stick = put(new THREE.CylinderGeometry(0.016, 0.022, 0.5, 5), wood, -side * 0.27, 0.9, 0, g); stick.rotation.z = side * 1.15;   // die inneren Arme treffen sich
  }
  { const p = pair.position; playerBlockers.push({ x: p.x, z: p.z, r: 0.85 }); }
  for (const [lx, lz, sc] of [[-7.6, -1.8, 1.25], [-6.2, -5.6, 0.95], [0.2, -7.4, 1.1], [7.4, -3.2, 1.0]]) {
    const p = ground(lx, lz), t = new THREE.Group(); t.position.set(p.x, p.y - 0.05, p.z); t.scale.setScalar(sc); yard.add(t);
    put(new THREE.CylinderGeometry(0.16, 0.2, 0.6, 8), wood, 0, 0.3, 0, t);
    [[1.15, 1.2, 0.95], [0.93, 1.1, 1.6], [0.7, 0.95, 2.18], [0.46, 0.85, 2.72]].forEach(([r, h, y]) => { put(tierGeo(r, h, 9), greenA, 0, y, 0, t).rotation.y = y * 4; put(tierSnow(r, h, 9, Math.round(y * 3 + lx) & 1), snowM, 0, y, 0, t).rotation.y = y * 4; });
    playerBlockers.push({ x: p.x, z: p.z, r: 0.75 * sc });
  }
  mergeStatic(yard, true);
  figBlockers.push({ x: HX, z: HZ, r: 8.5 });

  // ---------- Tür und Wände ----------
  const Dr = { open: false, k: 0 };   // Haustür: Wunsch und Öffnungsgrad 0..1 (sie schwingt nach außen auf die Veranda)
  function toggleDoor() { if (!canStart()) return; Dr.open = !Dr.open; audio?.door?.(); }
  const doorW = wx(0, D + 0.1), doorOut = { x: DOOR.x, z: DOOR.z, see: { x: doorW.x, z: doorW.z }, w: 0.9, up: 1.1, r: 3.0, label: '🚪 Tür öffnen', action: toggleDoor };
  const dIn = wx(0, D - 0.9), doorIn = { x: dIn.x, z: dIn.z, see: { x: doorW.x, z: doorW.z }, w: 0.9, up: 1.1, r: 2.0, label: '🚪 Tür öffnen', action: toggleDoor };
  doorOut.lvl = doorIn.lvl = 0; things.push(doorOut, doorIn);
  const Kd = { open: false, k: 0 }, toggleKlo = () => { if (!canStart()) return; Kd.open = !Kd.open; audio?.door?.(); };   // Klohäuschen: Tür schließbar
  const kat = (fx, fz) => { const h = k2h(fx, fz); return wx(h.x, h.z); }, kW = kat(5.8, 2.5), kOut = kat(5.9, 3.5), kIn = kat(5.8, 1.7);
  const kloOut = { x: kOut.x, z: kOut.z, see: { x: kW.x, z: kW.z }, w: 0.9, up: 1.1, r: 2.4, label: '🚪 Tür öffnen', action: toggleKlo, lvl: 0 }, kloIn = { x: kIn.x, z: kIn.z, see: { x: kW.x, z: kW.z }, w: 0.9, up: 1.1, r: 1.6, label: '🚪 Tür öffnen', action: toggleKlo, lvl: 0 };
  things.push(kloOut, kloIn);
  // Galerie: lvl 0 unten, 1 oben; auf der Treppe (onSt) steigt die Höhe stetig. Die Treppe ist nur unten (zb) und oben (zt) zu betreten.
  let lvl = 0, onSt = false, liftV = 0;
  const gapX = (x) => x > ST.x0 + 0.15 && x < ST.x1 - 0.15;
  const push = (x, z, x0, x1, z0, z1) => { if (x <= x0 || x >= x1 || z <= z0 || z >= z1) return [x, z]; const m = Math.min(x - x0, x1 - x, z - z0, z1 - z); return m === x - x0 ? [x0, z] : m === x1 - x ? [x1, z] : m === z - z0 ? [x, z0] : [x, z1]; };
  function collide() {
    const dx = player.x - HX, dz = player.z - HZ; if (dx * dx + dz * dz > 120) { lvl = 0; onSt = false; liftV = 0; return; }
    let { x, z } = local();
    if (!onSt && x > ST.x0 && x < ST.x1 && z > ST.zt && z < ST.zb && (lvl ? z < ST.zt + 0.6 : z > ST.zb - 0.5)) onSt = true;
    if (onSt) {
      x = clamp(x, ST.x0 + 0.17, ST.x1 - 0.17);
      if (z > ST.zb) { onSt = false; lvl = 0; } else if (z < ST.zt) { onSt = false; lvl = 1; }
      liftV = onSt ? clamp(LOFT_H * (ST.zb - z) / (ST.zb - ST.zt), 0, LOFT_H) : lvl * LOFT_H;
    } else if (lvl) {
      x = clamp(x, z > -1.4 ? ST.x0 + 0.15 : -LOFT_X, LOFT_X); z = clamp(z, LOFT_Z0, gapX(x) ? ST.zt + 0.25 : -0.3 - MG);
      for (const [x0, x1, z0, z1] of LOFT_BOXES) [x, z] = push(x, z, x0 - MG, x1 + MG, z0 - MG, z1 + MG);
      liftV = LOFT_H;
    } else {
      for (const [x0, x1, z0, z1] of [...OUTER, ...(Dr.k > 0.45 ? [] : [DOOR_GAP]), ...BOXES.map(([a, b, c, d]) => [a - MG, b + MG, c - MG, d + MG]), [ST.x0 - MG, ST.x1 + MG, ST.zt - MG, ST.zb - 0.5]]) [x, z] = push(x, z, x0, x1, z0, z1);
      { let f = h2k(x, z); for (const [x0, x1, z0, z1] of [...KLO_WALLS, ...(Kd.k > 0.45 ? [KLO_PANEL] : [KLO_GAP])]) { const q = push(f.x, f.z, x0, x1, z0, z1); f = { x: q[0], z: q[1] }; } const h = k2h(f.x, f.z); x = h.x; z = h.z; }   // Klohäuschen im gedrehten Rahmen
      liftV = 0;
    }
    const p = wx(x, z); player.x = p.x; player.z = p.z;
  }

  // ---------- Innen: Stube in der Hauptszene, Licht aus den Vertexfarben (lazy) ----------
  const roomG = new THREE.Group(); roomG.position.y = FR; house.add(roomG);
  const K = {};
  let built = null, ready = false;
  function ensureInterior() { return built ||= (async () => {
    try { if (!hasModel('blockstube')) await loadModels(['blockstube']); } catch { /* Rückfall unten */ }
    build(); ready = true;
  })(); }
  function fallbackRoom() {
    const g = new THREE.Group(), add = (geo, mat, x, y, z, name) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (name) o.name = name; g.add(o); return o; };
    add(new THREE.BoxGeometry(2 * W - 0.3, 3, 2 * D - 0.3), lam(0xa8744a, { side: THREE.BackSide }), 0, 1.5, 0);
    add(new THREE.BoxGeometry(2.2, 1.4, 0.7), lam(0x7a766e), 0, 0.7, -2.65); add(new THREE.BoxGeometry(2.4, 0.9, 0.85), lam(0x9c3038), 0, 0.45, 0.4);
    add(new THREE.SphereGeometry(0.2, 12, 8), lam(0xdd8f3e), 1.62, 0.2, -2.45, 'cat'); add(new THREE.ConeGeometry(0.6, 2, 12), lam(0x1f5c3c), -2.72, 1.2, -2.22);
    return g;
  }
  /** Beleuchtung einbacken: Dreiecke (optional nur die mit only(Mittelpunkt) wahr) bekommen warme Vertexfarben und ein unbeleuchtetes Material.
   *  rel: Matrix Mesh -> Raumkoordinaten, dy: Versatz von Hauskoordinaten zu Raumkoordinaten. Gibt das neue Mesh zurück. */
  const litMats = new Map(), c3 = [0, 0, 0], v = new THREE.Vector3(), n = new THREE.Vector3();
  const grainU = { uOrg: { value: new THREE.Vector3(HX, 0, HZ) }, uCs: { value: new THREE.Vector2(cR, sR) } };
  const GRAIN = `varying vec3 vWp; uniform vec3 uOrg; uniform vec2 uCs;
float gh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gh(i), gh(i + vec3(1, 0, 0)), f.x), mix(gh(i + vec3(0, 1, 0)), gh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(gh(i + vec3(0, 0, 1)), gh(i + vec3(1, 0, 1)), f.x), mix(gh(i + vec3(0, 1, 1)), gh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
  const litMat = (m) => { let o = litMats.get(m); if (!o) { o = new THREE.MeshBasicMaterial({ color: m.color, map: m.map || null, vertexColors: true }); o.name = m.name; litMats.set(m, o);
    o.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, grainU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GRAIN).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 d = vWp - uOrg; vec3 lp = vec3(d.x * uCs.x - d.z * uCs.y, d.y, d.x * uCs.y + d.z * uCs.x);
  float px = length(fwidth(lp));
  float ln = gn(vec3(lp.x * 1.4, lp.y * 24.0, lp.z * 1.4)), bl = gn(lp * 2.3), ft = gn(lp * 46.0) * (1.0 - smoothstep(0.012, 0.03, px));
  diffuseColor.rgb *= 1.0 + (ln - 0.5) * 0.36 * (1.0 - smoothstep(0.03, 0.12, px)) + (bl - 0.5) * 0.3 + (ft - 0.5) * 0.14; }`); };
    o.customProgramCacheKey = () => 'stube-grain'; } return o; };
  function bake(g, rel, dy) {
    const pos = g.attributes.position, nor = g.attributes.normal, old = g.attributes.color, col = new Float32Array(pos.count * 3), nm = new THREE.Matrix3().getNormalMatrix(rel);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(rel); v.y += dy; n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); lightAt(v, n, c3);
      const b = old ? [old.getX(i), old.getY(i), old.getZ(i)] : [1, 1, 1]; col[i * 3] = c3[0] * b[0]; col[i * 3 + 1] = c3[1] * b[1]; col[i * 3 + 2] = c3[2] * b[2];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  function bakeRoom(root) {
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (!o.isMesh || ['shine', 'ember', 'sky'].includes(o.material.name)) return; for (let p = o.parent; p; p = p.parent) if (p.name === 'treeLights') return;
      o.geometry = o.geometry.clone(); bake(o.geometry, o.matrixWorld, 0); o.material = litMat(o.material); });
  }
  /** Die Innenseiten der Blockwände (Dreiecke im Raum) aus dem Hausmodell lösen, beleuchten und als eigenes Mesh daneben setzen (sonst zeigt der Mond sie kalt blau). */
  function splitWalls(model) {
    house.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(house.matrixWorld).invert(); const add = [];
    model.traverse((o) => { if (!o.isMesh || o.material.name === 'window' || o.material.name === 'shine') return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), a = [], b = [], p = new THREE.Vector3();
      for (let t = 0; t < (idx ? idx.count : pos.count) / 3; t++) {
        const ix = [0, 1, 2].map((k) => idx ? idx.getX(t * 3 + k) : t * 3 + k); let cx = 0, cy = 0, cz = 0;
        for (const i of ix) { p.fromBufferAttribute(pos, i).applyMatrix4(rel); cx += p.x / 3; cy += p.y / 3; cz += p.z / 3; }
        (Math.abs(cx) < W + 0.04 && Math.abs(cz) < D + 0.04 && cy > F - 0.05 && cy < F + 3.15 ? a : b).push(...ix);
      }
      if (!a.length) return;
      const ig = g.clone(); ig.setIndex(a); bake(ig, rel, -FR); g.setIndex(b);
      const m = new THREE.Mesh(ig, litMat(o.material)); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); add.push([o.parent, m]);
    });
    for (const [parent, m] of add) parent.add(m);
  }
  let tongues = [], flames = [], steams = [], notes = [], treeMeshes = [], flameTex = null, glowFire = null;
  const canvasTex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  function build() {
    const room = hasModel('blockstube') ? instance('blockstube') : fallbackRoom(); room.updateMatrixWorld(true);
    K.shine = new THREE.MeshBasicMaterial({ color: hot(0xffd98a, 1.9) }); K.ember = new THREE.MeshBasicMaterial({ color: hot(0xff6a20, 1.5) }); K.treeMat = new THREE.MeshBasicMaterial({ vertexColors: true }); K.sky = new THREE.MeshBasicMaterial({ vertexColors: true }); K.sky.name = 'sky';   // Name bleibt, damit bakeRoom ihn auslässt
    room.traverse((o) => { if (!o.isMesh) return; const nm = o.material.name; if (nm === 'ember') o.material = K.ember; else if (nm === 'sky') o.material = K.sky; else if (nm === 'shine') o.material = K.shine; });
    for (const nm of ['cat', 'catHead', 'mugs', 'kettle', 'record', 'treeLights', 'tree']) K[nm] = room.getObjectByName(nm);
    K.bretle = [...Array(PLATE)].map((_, i) => room.getObjectByName('bretle_' + i)); K.bretle.forEach((o) => { if (o) o.userData.home = o.position.clone(); }); paintPlate();
    const anchor = (nm, x, y, z) => { const o = room.getObjectByName(nm); return o ? o.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(x, y, z); };
    K.fire = anchor('fireAnchor', 0, 0.27, -2.69); K.mug = anchor('mugAnchor', 0, 0.56, -0.73); K.spout = anchor('kettleAnchor', 2.78, 1.07, 1.17); K.catAt = anchor('catAnchor', 1.62, 0.45, -2.45); K.horn = anchor('hornAnchor', -2.85, 1.28, 1.32);
    if (K.treeLights) { K.treeLights.traverse((o) => { if (!o.isMesh) return; o.geometry = o.geometry.clone(); o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 3), 3)); o.material = K.treeMat; treeMeshes.push(o); }); paintTree(); }
    bakeRoom(room); roomG.add(room); if (houseModel) splitWalls(houseModel);
    // Flammen: weiche, züngelnde Tropfen vor dem Holz
    flameTex = canvasTex(64, 96, (g) => { const gr = g.createRadialGradient(32, 66, 2, 32, 62, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(46, 34, 62, 48, 60, 66); g.bezierCurveTo(58, 86, 44, 95, 32, 95); g.bezierCurveTo(20, 95, 6, 86, 4, 66); g.bezierCurveTo(2, 48, 18, 34, 32, 2); g.fill(); });
    for (let i = 0; i < 18; i++) { const inner = i >= 12; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: inner ? 0xffd060 : 0xff6014, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); s.userData = { x: (Math.random() - 0.5) * (inner ? 0.45 : 0.72), z: (Math.random() - 0.5) * 0.16 + (inner ? 0.05 : 0), ph: Math.random(), sp: 0.8 + Math.random() * 0.9, s: inner ? 0.13 : 0.2 }; roomG.add(s); flames.push(s); }
    // Grundflammen: deckend gemalt (gelber Kern, orange, rote Spitzen), damit das Feuer auch vor der warmen Wand leuchtet
    const tongueTex = canvasTex(64, 128, (g) => { const shape = (w, h, c0, c1) => { const gr = g.createLinearGradient(0, 124, 0, 124 - h); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.moveTo(32 + w * 0.15, 124 - h); g.bezierCurveTo(32 + w * 0.1, 124 - h * 0.65, 32 + w, 124 - h * 0.42, 32 + w * 0.85, 124 - h * 0.18); g.bezierCurveTo(32 + w * 0.7, 128, 32 - w * 0.7, 128, 32 - w * 0.85, 124 - h * 0.18); g.bezierCurveTo(32 - w, 124 - h * 0.45, 32 - w * 0.15, 124 - h * 0.55, 32 + w * 0.15, 124 - h); g.fill(); }; g.filter = 'blur(2px)'; shape(28, 118, 'rgba(255,120,20,1)', 'rgba(215,40,10,0)'); shape(19, 84, 'rgba(255,190,40,1)', 'rgba(255,110,15,0.25)'); shape(10, 48, 'rgba(255,250,200,1)', 'rgba(255,205,60,0.5)'); });
    tongues = [[-0.3, 0.2, 0.34, 0], [-0.17, 0.27, 0.48, 0.03], [-0.03, 0.31, 0.58, -0.02], [0.13, 0.26, 0.46, 0.04], [0.28, 0.2, 0.36, 0.01]].map(([x, w, h, z], i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tongueTex, color: hot(0xffffff, 1.18), transparent: true, depthWrite: false })); s.center.set(0.5, 0.06); s.position.set(K.fire.x + x, K.fire.y + 0.04, K.fire.z + z); s.userData = { w, h, ph: i * 2.3 }; roomG.add(s); return s; });
    glowFire = glowSprite(0xff7a28, 2.1, 0.22); glowFire.position.set(K.fire.x, K.fire.y + 0.3, K.fire.z + 0.3); roomG.add(glowFire);
    for (const [x, y, z, s, o] of [[0, 2.62, 0.9, 1.9, 0.2], [2.7, 1.5, 1.8, 1.7, 0.13], [-3.25, 1.16, 0.12, 0.4, 0.12], [-0.34, 0.66, -0.88, 0.55, 0.3], [-2.0, 1.7, -2.8, 0.9, 0.16], [-1.55, 3.15, -2.72, 0.6, 0.16], [0, 3.7, -1.6, 2.4, 0.1]]) { const sp = glowSprite(0xffb060, s, o); sp.position.set(x, y, z); roomG.add(sp); }
    const dot = softTex();
    const puffs = (cnt, color) => [...Array(cnt)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / cnt; roomG.add(s); return s; });
    steams = puffs(14, 0xf0ece6);
    const noteTex = canvasTex(64, 64, (g) => { g.fillStyle = '#ffe6a0'; g.font = 'bold 50px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 32, 34); });
    notes = [...Array(6)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, opacity: 0, depthWrite: false })); s.scale.set(0.16, 0.16, 1); s.userData.ph = i / 6; roomG.add(s); return s; });
    if (K.mugs) K.mugs.visible = S.sips > 0;
    // Dorfkarte im Holzrahmen an der rechten Wand
    mapCv = document.createElement('canvas'); mapCv.width = mapCv.height = 256; mapTex = new THREE.CanvasTexture(mapCv); mapTex.colorSpace = THREE.SRGBColorSpace; mapTex.anisotropy = 4;
    const mg = new THREE.Group(), fr = lam(0x6a4326), M = 0.7; mg.position.set(MAP_AT.x, MAP_AT.y, MAP_AT.z); mg.rotation.y = -Math.PI / 2;
    mg.add(new THREE.Mesh(new THREE.PlaneGeometry(2 * M, 2 * M), new THREE.MeshBasicMaterial({ map: mapTex, color: 0xd0d0d0 })));
    for (const [x, y, w, h] of [[0, M + 0.04, 2 * M + 0.16, 0.08], [0, -M - 0.04, 2 * M + 0.16, 0.08], [-M - 0.04, 0, 0.08, 2 * M], [M + 0.04, 0, 0.08, 2 * M]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), fr); b.position.set(x, y, 0.01); mg.add(b); }
    roomG.add(mg); paintWall();
  }
  const MAP_AT = { x: 3.3, y: 1.55, z: 0.4 };
  let mapCv = null, mapTex = null, mapPainter = null;
  function paintWall() { if (!mapCv || !mapPainter) return; mapPainter(mapCv.getContext('2d'), mapCv.width); mapTex.needsUpdate = true; }
  const TREE_MODES = [['Warmes Goldlicht', [0xffd98a]], ['Kunterbunt', [0xff5a4a, 0x5ad06a, 0x5a9aff, 0xffd24a, 0xff7ad0]], ['Rot und Weiß', [0xff4a40, 0xfff4e0]]];
  function paintTree() {
    const cols = TREE_MODES[S.lights][1], c = new THREE.Color();
    for (const o of treeMeshes) { const p = o.geometry.attributes.position, a = o.geometry.attributes.color; for (let i = 0; i < p.count; i++) { const h = Math.abs(Math.round(p.getX(i) * 9) * 7 + Math.round(p.getY(i) * 9) * 13 + Math.round(p.getZ(i) * 9) * 3); c.setHex(p.getY(i) > 2.2 ? 0xffd98a : cols[h % cols.length]).multiplyScalar(1.75); a.setXYZ(i, c.r, c.g, c.b); } a.needsUpdate = true; }
  }

  // ---------- Tun ----------
  let seated = false, boost = 0, brew = 0, catT = 0, song = null, songT = 0, songNo = 0, windowI = 0, shelfI = 0, bedI = 0, chestI = 0, here = false, cam = null, prompt = null;
  const tell = (t) => onThing?.('cabin-hint', t);
  // Ein Scheit fliegt im Bogen vom Holzkorb ins Feuer (wie am Lagerfeuer im Dorf); das Aufflammen kommt erst beim Eintreffen
  let toss = -1, logM = null; const BASKET = new THREE.Vector3(-1.45, 0.45, -2.7);
  function addLog() {
    if (toss >= 0) return;
    if (boost > 20) return tell('Das Feuer prasselt schon kräftig. 🔥');
    if (!logM) { logM = new THREE.Mesh(logGeometry(), woodMats()); logM.scale.setScalar(0.55); roomG.add(logM); }
    toss = 0; logM.visible = true;
  }
  function tossTick(dt) {
    if (toss < 0) return; toss += dt / 0.55; const k = Math.min(1, toss), f = K.fire;
    logM.position.set(BASKET.x + (f.x - BASKET.x) * k, BASKET.y + (f.y + 0.1 - BASKET.y) * k + Math.sin(k * Math.PI) * 0.7, BASKET.z + (f.z - BASKET.z) * k); logM.rotation.set(0, 0.5, k * 5);
    if (k >= 1) { toss = -1; logM.visible = false; boost = Math.min(30, boost + 18); audio?.log?.(); audio?.flare?.(); onThing?.('cabin-fire'); }
  }
  function makeCocoa() {
    if (brew > 0) return;
    if (S.sips >= SIPS) return tell('Die zwei Becher stehen schon dampfend auf dem Tischchen. Ab aufs Sofa! ☕☕');
    brew = 3.2; audio?.kettle?.(); onThing?.('cabin-hint', 'Der Kessel summt … ☕');
  }
  function sip() {
    if (S.sips <= 0) return; S.sips--; save(); audio?.sip?.(); if (K.mugs && !S.sips) K.mugs.visible = false;
    onThing?.('cabin-sip', { left: S.sips });
  }
  // Bretle vom Teller: das oberste wandert vor die Kamera und verschwindet in drei Bissen (S.plate: Herkunft je Bretle, von unten nach oben)
  const BITES = 3, LIFT = 0.45, LOOK = 0.35, BITE = 0.65; let eat = null; const _hold = new THREE.Vector3(), _q = new THREE.Quaternion(), _tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.15, 0, 0));
  function paintPlate() { K.bretle?.forEach((o, i) => { if (!o) return; o.visible = i < S.plate.length; o.position.copy(o.userData.home); o.quaternion.identity(); o.scale.setScalar(1); }); }
  function nibble() {
    if (eat) return;
    if (!S.plate.length) return refill();
    const grade = S.plate.pop(); save(); eat = { o: K.bretle?.[S.plate.length], grade, t: 0, bites: 0 };
  }
  function refill() {   // selbst gebackene aus dem Beutel kommen obenauf, der Rest aus der Keksdose
    const own = takeBretle?.(PLATE) || []; S.plate = [...Array(PLATE - own.length).fill('keks'), ...own]; save(); paintPlate(); audio?.rustle?.();
    tell(own.length ? '🍪 Der Teller ist wieder voll – ' + (own.length === 1 ? 'ein selbst gebackenes Bretle liegt' : own.length + ' selbst gebackene Bretle liegen') + ' obenauf!' : '🍪 Aus der Keksdose nachgelegt. Der Teller ist wieder voll.');
  }
  function eatTick(dt) {
    if (!eat) return; eat.t += dt; const { o } = eat, b = (eat.t - LIFT - LOOK) / BITE, n = clamp(Math.floor(b + 0.5), 0, BITES);
    if (n > eat.bites) { eat.bites = n; audio?.crunch?.(); }
    if (o) {   // bei jedem Biss kurz nach unten aus dem Bild zum Mund, kleiner wieder herauf
      const dip = b > 0 ? Math.sin(Math.PI * (b % 1)) : 0; camera.updateMatrixWorld();
      _hold.set(0.07, -0.03 - dip * 0.32, -0.42 + dip * 0.06).applyMatrix4(camera.matrixWorld); o.parent.worldToLocal(_hold); o.position.lerpVectors(o.userData.home, _hold, ease(clamp(eat.t / LIFT, 0, 1)));
      o.parent.getWorldQuaternion(_q).invert().multiply(camera.quaternion).multiply(_tilt); o.quaternion.identity().slerp(_q, clamp(eat.t / LIFT, 0, 1)); o.scale.setScalar(1 - n * 0.27);
    }
    if (n >= BITES) { tell(pick(BRETLE_LINES[eat.grade])); eat = null; paintPlate(); }
  }
  function petCat() { catT = 4; audio?.purr?.(); hearts3(K.catAt || new THREE.Vector3(1.62, 0.5, -2.45)); onThing?.('cabin-cat', pick(CAT_LINES)); }
  const loveFx = []; let loveTex = null;
  function hearts3(at) {
    loveTex ||= canvasTex(64, 64, (g) => { g.font = '44px "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('❤️', 32, 36); });
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: loveTex, transparent: true, depthWrite: false })); s.scale.set(0.12, 0.12, 1); s.position.set(at.x + (Math.random() - 0.5) * 0.35, at.y + i * 0.05, at.z + 0.1 + Math.random() * 0.15); s.userData.life = 1.4 + i * 0.12; roomG.add(s); loveFx.push(s); }
  }
  function lights() { S.lights = (S.lights + 1) % 3; save(); paintTree(); audio?.ornament?.('lights'); onThing?.('cabin-hint', '🎄 ' + TREE_MODES[S.lights][0]); }
  function stopSong() { song?.stop(); song = null; songT = 0; }
  function music() {
    if (song) { stopSong(); audio?.pop?.(); return tell('Die Nadel hebt sich. 🎶'); }
    const so = SONGS[songNo], list = [];
    for (const [, mel, low] of so.lines) { const m = mel.split(' '), lo = low.split(' '); for (let i = 0; i < m.length; i += 2) list.push([hz(m[i]), +m[i + 1] * so.beat * 1.25, hz(lo[i / 2])]); }
    song = audio?.gramophone?.(list, so.file) || { stop() {} }; songT = list.reduce((a, n) => a + n[1], 0.6); onThing?.('cabin-music', so.title);
  }
  function pickSong() { songNo = (songNo + 1) % SONGS.length; if (song) { stopSong(); music(); } else tell('🎵 Gewählt: „' + SONGS[songNo].title + '“'); }
  // Sofa: die Kamera fährt zum Sitzplatz und bleibt dort; Loslaufen steht auf (world.js ruft dann walk() statt der Laufsteuerung)
  const seatW = wx(SEAT.x, SEAT.z), bedW = wx(BEDSPOT.x, BEDSPOT.z); let spot0 = SEAT, spotW = seatW, lying = false, loo = false;   // aktueller Sitz-/Liegeplatz
  const seatQ = (pitch, yaw = ROT) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const seatPos = () => new THREE.Vector3(spotW.x, FLOOR_Y + spot0.y, spotW.z);
  function sit() {
    if (seated || !canStart()) return; onStart(); seated = true; player.vx = player.vz = 0;
    spot0 = SEAT; spotW = seatW; lying = false;
    cam = { t: 0, dur: 0.8, p0: camera.position.clone(), q0: camera.quaternion.clone(), pos: seatPos(), q: seatQ(-0.2) }; player.yaw = ROT; player.pitch = -0.2; document.exitPointerLock?.(); onThing?.('cabin-sit', { cocoa: S.sips > 0 });
  }
  const LOO = { y: 1.18 }, looH = k2h(5.8, 1.1), looW = wx(looH.x, looH.z), looD = (() => { const a = wx(k2h(5.8, 2.5).x, k2h(5.8, 2.5).z), b = wx(k2h(5.8, 1.5).x, k2h(5.8, 1.5).z); return Math.atan2(-(a.x - b.x), -(a.z - b.z)); })();
  function sitLoo() {   // aufs Klo setzen: Blick durch das Herz in der Tür
    if (seated || !canStart()) return; onStart(); seated = true; loo = true; lying = false; spot0 = LOO; spotW = looW; player.vx = player.vz = 0;
    cam = { t: 0, dur: 0.8, p0: camera.position.clone(), q0: camera.quaternion.clone(), pos: seatPos(), q: seatQ(-0.03, looD) }; player.yaw = looD; player.pitch = -0.03; document.exitPointerLock?.(); onThing?.('cabin-hint', '🚽 Durchs Herz in der Tür schauen … Loslaufen = aufstehen.');
  }
  function lie() {   // ins Bett auf der Galerie: Kamera zum Kissen, Blick durchs Dachfenster in den Sternenhimmel
    if (seated || lvl !== 1 || !canStart()) return; onStart(); seated = true; lying = true; spot0 = BEDSPOT; spotW = bedW; player.vx = player.vz = 0;
    cam = { t: 0, dur: 1.4, p0: camera.position.clone(), q0: camera.quaternion.clone(), pos: seatPos(), q: seatQ(BEDSPOT.pitch, ROT + BEDSPOT.yaw) }; player.yaw = ROT + BEDSPOT.yaw; player.pitch = BEDSPOT.pitch; document.exitPointerLock?.(); onThing?.('cabin-hint', '🌠 Durchs Dachfenster funkeln die Sterne. Loslaufen = aufstehen.');
  }
  function standUp() { if (!seated) return false; seated = false; cam = null; const st = loo ? [k2h(5.8, 1.95).x, k2h(5.8, 1.95).z] : lying ? BEDSPOT.stand : SEAT.stand, p = wx(st[0], st[1]); const wasLoo = loo; lying = loo = false; player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.yaw = wasLoo ? looD : ROT + Math.PI * 0.32; player.pitch = wasLoo ? 0 : -0.2; setP(null); return true; }

  const acts = {
    sofa: { label: '🛋️ Aufs Sofa kuscheln', action: () => sit() },
    loo: { label: '🚽 Hinsetzen und durchs Herz schauen', action: () => sitLoo() },
    fire: { label: '🔥 Holz nachlegen', action: () => addLog() },
    cat: { label: '🐈 Katze kraulen', action: () => petCat() },
    cocoa: { label: '☕ Kakao für zwei kochen', action: () => makeCocoa() },
    play: { label: '🎶 Schallplatte auflegen', action: () => music() },
    pick: { label: '🎵 Lied wählen', action: () => pickSong() },
    window: { label: '🪟 Aus dem Fenster schauen', action: () => tell(WINDOW_LINES[windowI++ % WINDOW_LINES.length]) },
    map: { label: '🗺️ Dorfkarte ansehen', action: () => onThing?.('cabin-map') },
    shelf: { label: '📖 Im Regal stöbern', action: () => tell(SHELF_LINES[shelfI++ % SHELF_LINES.length]) },
    sip: { label: '☕ Einen Schluck Kakao', action: () => sip() },
    bed: { label: '🌠 Ins Bett legen und Sterne schauen', action: () => lie() },
    chest: { label: '🧳 In der Truhe stöbern', action: () => tell(CHEST_LINES[chestI++ % CHEST_LINES.length]) },
    bretle: { label: '🍪 Ein Bretle naschen', action: () => nibble() },
    plate: { label: '🍪 Teller auffüllen', action: () => nibble() },
    seatFire: { label: '🔥 Holz nachlegen', action: () => addLog() },
  };
  // Knöpfe in der Stube (x, z in Raumkoordinaten · see: Blickziel · w: halbe Breite · r: Reichweite)
  const spot = (a, x, z, w, r, see = [x, z], lvl = 0) => { const p = wx(x, z), s = wx(see[0], see[1]); const t = { x: p.x, z: p.z, see: { x: s.x, z: s.z }, w, up: 0.9, r, lvl, label: a.label, action: a.action }; things.push(t); return t; };
  spot(acts.sofa, 0.8, 0.5, 1.4, 1.9, [0, 0.45]); spot(acts.fire, 0, -1.6, 1.0, 1.4, [0, -2.4]); spot(acts.cat, 1.2, -1.4, 0.5, 1.2, [1.65, -1.95]); 
  const tBretle = spot(acts.bretle, 0.75, -0.95, 0.4, 0.95, PLATE_AT);
  spot(acts.cocoa, 2.2, -1.5, 0.9, 1.3, [3.15, -1.5]); const tPlay = spot(acts.play, -2.1, 1.15, 0.6, 1.3, [-3.1, 1.15]); const tPick = spot(acts.pick, -2.1, 1.85, 0.5, 1.3, [-3.1, 1.15]); spot(acts.window, -2.6, -0.35, 0.8, 1.4, [-3.5, -0.35]); spot(acts.map, 2.3, 0.4, 0.9, 1.5, [MAP_AT.x, MAP_AT.z]); spot(acts.shelf, -2.4, -2.2, 0.7, 1.3, [-3.3, -2.3]);
  { const p = k2h(5.8, 1.7), s = k2h(5.8, 0.9); spot(acts.loo, p.x, p.z, 0.8, 1.3, [s.x, s.z]); }
  spot(acts.bed, 0.3, -1.9, 1.0, 1.7, [1.5, -2.05], 1); spot(acts.chest, -1.2, -2.2, 0.7, 1.6, [-2.55, -2.37], 1);
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }

  // ---------- jedes Bild ----------
  function walk(dt, kf, ks, run, joy, blocked) {   // nur im Sitzen aufgerufen
    if (cam) { cam.t += dt; const k = Math.min(1, cam.t / cam.dur), e = ease(k); camera.position.lerpVectors(cam.p0, cam.pos, e); camera.quaternion.slerpQuaternions(cam.q0, cam.q, e); if (k >= 1) cam = null; setP(null); return; }
    if (!blocked && (Math.abs(kf) > 0 || Math.abs(ks) > 0 || Math.hypot(joy.x, joy.y) > 0.35)) { standUp(); return; }
    camera.position.set(spotW.x, FLOOR_Y + spot0.y + Math.sin(performance.now() / 1400) * 0.004, spotW.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    if (lying) { setP(null); return; }
    const toFire = lookScore({ x: seatW.x, z: seatW.z, yaw: player.yaw - ROT, pitch: player.pitch }, 0, -2.4, { w: 1.1 }) !== null;   // Blick relativ zum Haus
    const toPlate = player.pitch < -0.32 && Math.abs(Math.atan2(Math.sin(player.yaw - plateYaw), Math.cos(player.yaw - plateYaw))) < (S.sips > 0 ? 0.17 : 0.4);   // links vom Teller stehen die Becher
    setP(blocked ? null : toPlate ? (S.plate.length ? acts.bretle : acts.plate) : S.sips > 0 ? acts.sip : toFire ? acts.seatFire : null);
  }
  const fireW = wx(0, -2.5), plateYaw = ROT + Math.atan2(SEAT.x - PLATE_AT[0], SEAT.z - PLATE_AT[1]);
  function update(dt, blocked) {
    if (K.tree) K.tree.visible = false; if (K.treeLights) K.treeLights.visible = false;   // der Baum der Stube ist der selbst gefällte (world.js, grove.toCabin)
    const t = performance.now() / 1000, near = Math.hypot(player.x - HX, player.z - HZ);
    for (const s of smoke) { const ph = (t * 0.13 + s.userData.ph) % 1; s.position.set(smokeAt.x + Math.sin(t * 0.8 + s.userData.ph * 9) * 0.1, smokeAt.y + ph * 3.2, smokeAt.z + ph * 0.8); const sc = 0.35 + ph * 1.35; s.scale.set(sc, sc, 1); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.45; }
    shine.color.setHex(0xffd98a).multiplyScalar(1.9 + Math.sin(t * 2.3) * 0.18);
    // Tür: sanft auf und zu, Knopf je nach Seite und Zustand
    const to = Dr.open ? 1 : 0; if (Dr.k !== to) Dr.k = clamp(Dr.k + clamp(to - Dr.k, -dt * 1.6, dt * 1.6), 0, 1);
    if (extDoor) extDoor.rotation.y = -ease(Dr.k) * DOOR_OPEN;
    { const to2 = Kd.open ? 1 : 0; if (Kd.k !== to2) Kd.k = clamp(Kd.k + clamp(to2 - Kd.k, -dt * 1.6, dt * 1.6), 0, 1); if (kDoor) kDoor.rotation.y = -ease(Kd.k) * 1.7; kloOut.label = kloIn.label = Kd.open ? '🚪 Tür schließen' : '🚪 Tür öffnen'; }
    doorOut.label = doorIn.label = Dr.open ? '🚪 Tür schließen' : '🚪 Tür öffnen';
    const l = local(), was = here; here = Math.abs(l.x) < 3.3 && Math.abs(l.z) < 2.9;
    if (here && !was) paintWall();
    if (here && !was) { const first = !S.visited; S.visited = true; save(); onThing?.('cabin-enter', { first, cocoa: S.sips > 0 }); }
    if (near < 70 && !built) ensureInterior();
    if (!ready || near > 25) return;
    if (blocked) return;
    eatTick(dt); tBretle.label = (S.plate.length ? acts.bretle : acts.plate).label;
    tPick.label = '🎵 Lied wählen: ' + SONGS[songNo].title;
    tPlay.label = song ? '⏹️ Platte anhalten' : acts.play.label;
    // Feuer: Flammen steigen, nach dem Nachlegen höher und heller
    tossTick(dt); boost = Math.max(0, boost - dt); const k = 1 + Math.min(1, boost / 8) * 0.75, flick = Math.sin(t * 11) * 0.5 + Math.sin(t * 23.7) * 0.3 + Math.sin(t * 5.1) * 0.4;
    for (const s of flames) { const u = s.userData, ph = (t * u.sp + u.ph) % 1, sz = u.s * (1 - ph * 0.72) * (0.8 + 0.2 * k);
      s.position.set(K.fire.x + u.x * (1 - ph * 0.5) + Math.sin(t * 6 + u.ph * 20) * 0.025 * ph, K.fire.y + 0.08 + ph * 0.42 * k * (u.s > 0.15 ? 1 : 0.7), K.fire.z + u.z);
      s.scale.set(sz, sz * 1.55, 1); s.material.opacity = Math.min(1, ph * 7) * (1 - ph) * 0.8; }
    for (const s of tongues) { const u = s.userData, a = Math.sin(t * 9.3 + u.ph) * 0.14 + Math.sin(t * 15.7 + u.ph * 3) * 0.09; s.scale.set(u.w * (1 - a * 0.45) * (0.9 + 0.1 * k), u.h * (1 + a) * (0.55 + 0.45 * k), 1); s.material.rotation = Math.sin(t * 4.1 + u.ph) * 0.07; }
    if (glowFire) glowFire.material.opacity = (0.17 + flick * 0.025) * k;
    K.ember.color.setHex(0xff6a20).multiplyScalar(1.35 + flick * 0.18 + (k - 1) * 0.6);
    K.shine.color.setHex(0xffd98a).multiplyScalar(1.85 + Math.sin(t * 7.3) * 0.1 + Math.sin(t * 3.1) * 0.08);
    K.sky.color.setScalar(0.92 + Math.sin(t * 1.7) * 0.05 + Math.sin(t * 4.3) * 0.03);   // Sterne funkeln leicht
    // Kessel und Becher
    if (brew > 0) { brew -= dt; if (K.kettle) K.kettle.rotation.z = Math.sin(t * 34) * 0.012; if (brew <= 0) { brew = 0; if (K.kettle) K.kettle.rotation.z = 0; S.sips = SIPS; save(); if (K.mugs) K.mugs.visible = true; audio?.pour?.(); onThing?.('cabin-cocoa'); } }
    steams.forEach((s, i) => { const ph = (t * 0.45 + s.userData.ph) % 1, kettle = i < 7, on = kettle ? brew > 0 : S.sips > 0, from = kettle ? K.spout : K.mug;
      s.position.set(from.x + (kettle ? -ph * 0.12 : (i % 2 ? 0.09 : -0.09)) + Math.sin(t * 2 + i) * 0.015, from.y + ph * (kettle ? 0.55 : 0.3), from.z); const sc = (kettle ? 0.08 : 0.045) + ph * (kettle ? 0.22 : 0.09); s.scale.set(sc, sc, 1); s.material.opacity = on ? Math.min(1, ph * 5) * (1 - ph) * (kettle ? 0.55 : 0.3) : 0; });
    // Katze atmet; beim Kraulen hebt sie den Kopf
    catT = Math.max(0, catT - dt);
    if (K.cat) K.cat.scale.set(1, 1 + Math.sin(t * (catT ? 3.4 : 1.8)) * 0.035, 1);
    if (K.catHead) { const to2 = catT ? 1 : 0; K.catHead.userData.k = (K.catHead.userData.k || 0) + (to2 - (K.catHead.userData.k || 0)) * Math.min(1, dt * 4); const u = K.catHead.userData.k; K.catHead.userData.y0 ??= K.catHead.position.y; K.catHead.position.y = K.catHead.userData.y0 + u * 0.07 + Math.sin(t * 1.8) * 0.004; K.catHead.rotation.z = -u * 0.28; K.catHead.rotation.x = Math.sin(t * 3) * 0.08 * u; }
    for (let i = loveFx.length - 1; i >= 0; i--) { const s = loveFx[i]; s.userData.life -= dt; s.position.y += dt * 0.28; s.material.opacity = Math.min(1, s.userData.life); if (s.userData.life <= 0) { roomG.remove(s); s.material.dispose(); loveFx.splice(i, 1); } }
    // Grammophon
    if (song) { songT -= dt; if (K.record) K.record.rotation.y -= dt * 3.4; if (songT <= 0) stopSong(); }
    notes.forEach((s, i) => { const ph = (t * 0.3 + s.userData.ph) % 1; s.position.set(K.horn.x + ph * 0.55 + Math.sin(t * 2 + i * 2) * 0.08, K.horn.y + ph * 0.7, K.horn.z + Math.cos(t * 1.7 + i) * 0.12); s.material.opacity = song ? Math.min(1, ph * 5) * (1 - ph) : 0; });
  }
  const api = {
    get on() { return seated; }, get inside() { return false; }, get seated() { return seated; }, interior: null, enter: () => {}, exit: () => { if (seated) standUp(); lvl = 0; onSt = false; liftV = 0; }, get here() { return here; }, get level() { return lvl; }, get lift() { return liftV; }, walk, update, collide, escape: () => standUp(), covers: (x, z) => { const dx = x - HX, dz = z - HZ; if (dx * dx + dz * dz > 64) return false; const lx = dx * cR - dz * sR, lz = dx * sR + dz * cR; return Math.abs(lx) < W + 0.3 && Math.abs(lz) < D + 0.3; }, tap: () => false, station: () => null, toggleDoor,
    place: { x: HX, z: HZ, floorY: FLOOR_Y, rot: ROT, door: { ...DOOR }, outYaw: OUT_YAW, from: site.from, at: wx, kat, klo: kat(5.8, 2.9) }, house,
    outsidePose: () => ({ x: DOOR.x, z: DOOR.z, yaw: OUT_YAW, pitch: -0.05 }),
    fireDist: () => (here ? Math.hypot(player.x - fireW.x, player.z - fireW.z) * 2.2 : 99),
    // Hilfen für automatische Tests
    info: () => ({ here, seated, lying, lvl, onSt, lift: liftV, door: { open: Dr.open, k: Dr.k, label: doorOut.label }, klo: { open: Kd.open, k: Kd.k }, sips: S.sips, plate: [...S.plate], bretle: K.bretle?.filter((o) => o?.visible).length, eating: !!eat, lights: S.lights, brew, boost, music: !!song, songNo, songs: SONGS.length, cat: catT, at: local(), loaded: ready, models: { house: hasModel('blockhaus'), room: hasModel('blockstube') }, mugs: K.mugs ? K.mugs.visible : null, floorY: FLOOR_Y, site: { x: HX, z: HZ, y: site.y, rot: ROT, deg: site.deg, r: site.r, clear: site.clear, bumps: site.bumps, pass: site.pass } }),
    act: (k) => ({ sit, lie, stand: standUp, fire: addLog, cocoa: makeCocoa, sip, bretle: nibble, cat: petCat, lights, music, pick: pickSong, door: toggleDoor, klo: toggleKlo, loo: sitLoo })[k]?.(),
    at: (x, z, yaw = 0, pitch = -0.13, up = 0) => { lvl = up ? 1 : 0; onSt = false; liftV = lvl * LOFT_H; const p = wx(x, z); player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.yaw = yaw + ROT; player.pitch = pitch; return { x, z }; },
    ensure: ensureInterior, setMapPainter: (fn) => { mapPainter = fn; paintWall(); },
  };
  return api;
}
