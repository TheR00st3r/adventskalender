// Das Café Zimtstern von innen (eigene Szene wie Backstube, Blockhaus und Buchhandlung; das Dorf wird so lange nicht gezeichnet):
// Tresen mit Kuchenvitrine, Kaffeemaschine mit Dampf, Frau Zimt hinter dem Tresen, Gäste an den Tischen, Kachelofen, Christbaum, Hängelampen.
// Am Tresen bestellen (Frau Zimt brüht, der Becher kommt an den Fensterplatz), am Fensterplatz sitzen und trinken, klingeln, Trinkgeld geben,
// die Spieluhr aufziehen, die Schneekugel schütteln, mit den Gästen plaudern, sich am Ofen wärmen.
// Raumkoordinaten innen: Ursprung Bodenmitte, Eingang +z (Tür rechts, Schaufenster links), Tresen -z. Modell: assets/blender/cafe.py (erst beim ersten Betreten geladen).
import * as THREE from 'three';
import { roomBox } from './raumkamera.js';
import { pickLooked } from './look.js';
import { loadModels, hasModel, instance } from './models.js';
import { buildVillager } from './characters.js';
import { SONGS, hz } from './songs.js';
import { sonnwendNews } from './sonnwend.js';

const EYE = 1.62, R = 0.28, FADE = 0.35, SIPS = 5, BREW = 3.2;
const DOOR_X = 1.6, CH = 1.05;
const SEAT = { x: -1.4, y: 1.2, z: 1.62, yaw: Math.PI, chair: { x: -1.4, z: 1.6 }, stand: { x: -0.65, z: 1.35 } };
const MUG = { x: -1.4, y: 0.76, z: 2.1 };
const STOVE = { x: -2.7, z: -2.0 };
// Hindernisse [x0, x1, z0, z1]: Tresen samt Raum dahinter, Kachelofen mit Ofenbank und Holz, Eckbank mit Tisch, Garderobe mit Schirmständer.
// Kästen an der Wand reichen über sie hinaus, damit man immer zur Raumseite hinausgeschoben wird.
const BOXES = [[-0.94, 9, -9, -1.26], [-9, -1.25, -9, -2.16], [-9, -2.24, -1.8, 0.2], [0.1, 0.88, 2.46, 9]];
// runde Hindernisse: Tische, Stühle, Christbaum
const CIRCLES = [{ x: -1.4, z: 2.25, r: 0.4 }, { x: -1.4, z: 1.6, r: 0.24 }, { x: -1.9, z: -0.8, r: 0.28 }, { x: 0.3, z: 0.5, r: 0.4 }, { x: 0.3, z: -0.15, r: 0.28 }, { x: 0.3, z: 1.15, r: 0.26 },
  { x: 2.8, z: 0.9, r: 0.36 }, { x: 2.15, z: 0.9, r: 0.28 }, { x: 2.8, z: 1.55, r: 0.26 }, { x: 2.88, z: 2.42, r: 0.62 }];
export const DRINKS = [
  { n: 'Heiße Schokolade mit Sahne', cup: 0xd43a3f, fill: 0x5a3320, cream: true, cake: 'einen Zimtstern' },
  { n: 'Zimtstern-Latte', cup: 0xf4f0e6, fill: 0xc8945a, cream: true, cake: 'ein Stück Schwarzwälder Kirsch' },
  { n: 'Kinderpunsch', cup: 0x2f6e4a, fill: 0x9a1a22, cream: false, cake: 'ein Stück Apfelstrudel' },
  { n: 'Tee mit Honig', cup: 0x2f5f8e, fill: 0xb07020, cream: false, cake: 'ein Lebkuchenherz' },
  { n: 'Kakao mit Zimt', cup: 0xe8b13a, fill: 0x6a3a22, cream: true, cake: 'eine Zimtschnecke' },
];
const BARISTA = ['☕ Frau Zimt: „Grüß dich! Was darf’s sein? Die Tafel hängt rechts.“', '☕ Frau Zimt: „Die Zimtsterne sind heute ganz frisch – noch warm vom Blech!“', '☕ Frau Zimt: „Setz dich ruhig ans Fenster, da sieht man den Schnee am schönsten.“', '☕ Frau Zimt: „Die Kaffeemaschine ist älter als ich. Aber sie zischt noch wie am ersten Tag!“', '☕ Frau Zimt: „Bimmel nicht so viel, sonst wacht der alte Herr Brösel auf.“ 😄'];
const CAKE_LINES = ['🍰 Schwarzwälder Kirsch mit Sahnetupfen und Kirschen obendrauf.', '🍰 Käsekuchen, goldgelb und noch lauwarm.', '🥧 Apfelstrudel mit Puderzucker – der duftet bis zur Tür.', '⭐ Zimtsterne, Lebkuchenherzen, Zimtschnecken … das obere Fach ist gefährlich.', '🧁 Drei Muffins mit Sahnehäubchen. Einer schielt dich an.'];
const GROUP_LINES = ['💬 „… und dann ist der Schneemann einfach umgekippt! Mitten auf den Marktplatz!“ – Gelächter am Tisch.', '💬 „Probier mal den Kinderpunsch, der ist heute besonders gut.“', '💬 „Hast du schon den PolarXpress gesehen? Der fährt bis zum Nordpol, sagt man!“', '💬 „Psst – ich glaube, der Griesgram hinter den Tannen mag heimlich Zimtsterne.“', '💬 „Noch eine Runde Kakao für alle!“ – „Jaaa!“ 🎉'];
const READER_LINES = ['📰 „Dorfzeitung: Rekord-Schneemann am Teich – 3 Meter hoch!“', '📰 „Hm? Ach, nur das Wetter: Schnee, Schnee und … noch mehr Schnee.“ ❄️', '📰 „Hier steht, die Eisstockbahn ist frisch gezogen. Gehst du mal hin?“', '📰 „Rätselecke: Was ist weiß und fliegt nach oben? … Eine Schneeflocke mit Heimweh.“ 😄'];
const OLD_LINES = ['👴 Herr Brösel: „Früher hatten wir mehr Schnee. Viel mehr. Bis zum Dach!“', '👴 Herr Brösel: „Den Platz hier hab ich seit 40 Wintern. Mein Stammtisch!“', '👴 Herr Brösel: „Die Spieluhr da hinten – die hab ich Frau Zimt geschenkt.“', '👴 Herr Brösel: „Mmh … Zimt. Das ist der Geruch von Weihnachten.“'];
const STOVE_LINES = ['🔥 Die grünen Kacheln sind herrlich warm. Ahh, die Finger tauen auf.', '🔥 Auf dem Ofen brutzeln drei Bratäpfel. Es riecht nach Zimt und Vanille.', '🔥 Hinter der kleinen Ofentür knistert das Feuer.'];
const GLOBE_LINES = ['🔮 Du schüttelst die Schneekugel – drinnen wirbelt der Schnee um ein winziges Haus.', '🔮 Schnee-Gestöber in der Kugel! Ganz wie draußen.', '🔮 Langsam rieseln die Flocken auf das kleine Dach. Schön.'];
const TIP_LINES = ['🪙 Klimper! Frau Zimt: „Oh, danke dir! Du bist ein Schatz.“ ❤️', '🪙 Klimper! Frau Zimt: „Dafür gibt’s beim nächsten Mal extra Sahne!“', '🪙 Klimper! Frau Zimt winkt dir fröhlich zu.'];
const SIP_LINES = ['☕ Mmmh … heiß und süß.', '☕ Die Sahne kitzelt an der Nase.', '☕ Draußen schneit es, drinnen ist es warm. Perfekt.', '☕ Ein Bissen Kuchen dazu – herrlich.', '☕ Der letzte Schluck. Am Tresen gibt es Nachschub!'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

function readState() {
  const s = { visited: false, orders: 0, sips: 0, drink: -1, left: 0, tips: 0 };
  try { const r = JSON.parse(localStorage.getItem('cafe') || 'null'); if (r && typeof r === 'object') {
    s.visited = !!r.visited; s.orders = Math.max(0, r.orders | 0); s.sips = Math.max(0, r.sips | 0); s.tips = Math.max(0, r.tips | 0);
    s.drink = r.drink >= 0 && r.drink < DRINKS.length ? r.drink | 0 : -1; s.left = s.drink >= 0 ? clamp(r.left | 0, 0, SIPS) : 0; if (!s.left) s.drink = -1;
  } } catch { /* egal */ }
  return s;
}

export function createCafe({ camera, player, audio, onThing, setPrompt, canStart, onStart, glowTex, softTex, compile, site, door: outDoor }) {
  const S = readState(); const save = () => { try { localStorage.setItem('cafe', JSON.stringify(S)); } catch { /* egal */ } };
  const OUT = { x: site.door.x, z: site.door.z, yaw: site.rot + Math.PI };
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const glowSprite = (color, size, opacity) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(size, size, 1); return s; };
  const puffSprite = (color = 0xffffff) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = Math.random(); return s; };

  // ---------- Szene und Licht ----------
  const I = new THREE.Scene(); I.background = new THREE.Color(0x150d08);
  I.add(new THREE.HemisphereLight(0xffe8cc, 0x6a3a26, 1.0));
  // Lichter etwas über den Lampenschirmen und nicht zu stark: helle Mützenränder und Schürzen sollen nicht überstrahlen
  const lights = [[1.3, 2.6, -0.9, 2.2, 6], [0.3, 2.45, 0.5, 1.8, 6], [-1.4, 2.4, 2.0, 1.5, 5], [-2.5, 2.4, -0.8, 1.5, 5], [2.7, 2.45, 0.9, 1.3, 5]];
  for (const [x, y, z, i, d] of lights) { const l = new THREE.PointLight(0xffd29a, i, d, 1.5); l.position.set(x, y, z); I.add(l); }
  const stoveLight = new THREE.PointLight(0xff7a30, 1.6, 3.5, 1.6); stoveLight.position.set(-2.6, 0.6, -1.9); I.add(stoveLight);
  { const d = new THREE.DirectionalLight(0xffe2bd, 0.35); d.position.set(1, 2.4, 2.6); I.add(d); const m = new THREE.DirectionalLight(0x8fa8ff, 0.25); m.position.set(-2, 2, 3); I.add(m); }

  const K = {};
  let built = false, ready = false, building = null;
  function ensureInterior() { return building ||= (async () => {
    try { if (!hasModel('cafe')) await loadModels(['cafe']); } catch { /* Rückfall unten */ }
    build(); built = true;
    try { await Promise.race([compile(I), new Promise((r) => setTimeout(r, 4000))]); } catch { /* dann eben beim ersten Bild */ }
    ready = true;
  })(); }

  // Rückfall ohne Modell: schlichter Raum mit Tresen, Tischen und denselben Knoten
  function fallbackRoom() {
    const g = new THREE.Group(), add = (geo, mat, x, y, z, p = g, name) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (name) o.name = name; p.add(o); return o; };
    add(new THREE.BoxGeometry(7, 3, 6), lam(0xe7c9a0, { side: THREE.BackSide }), 0, 1.5, 0);
    add(new THREE.BoxGeometry(4.4, 1.05, 0.6), lam(0x7a1c22), 1.3, 0.525, -1.6); add(new THREE.BoxGeometry(4.4, 0.95, 0.55), lam(0x8a5a32), 1.3, 0.475, -2.72);
    add(new THREE.BoxGeometry(1.4, 1.9, 0.8), lam(0x2f6e52), -2.8, 0.95, -2.6);
    for (const [x, z] of [[-1.4, 2.25], [0.3, 0.5], [2.8, 0.9]]) add(new THREE.CylinderGeometry(0.36, 0.36, 0.76, 16), lam(0xece6dc), x, 0.38, z);
    add(new THREE.PlaneGeometry(2, 1.3), new THREE.MeshBasicMaterial({ color: 0x1a2a5a, name: 'nightview' }), -1.4, 1.48, 2.98).rotation.y = Math.PI;
    const ex = new THREE.Group(); ex.name = 'exitDoor'; ex.position.set(DOOR_X - 0.5, 0, 2.95); g.add(ex); add(new THREE.BoxGeometry(1, 2.1, 0.06), lam(0x6a2a22), 0.5, 1.05, 0, ex);
    const bell = new THREE.Group(); bell.name = 'bell'; bell.position.set(2.35, CH, -1.55); g.add(bell); add(new THREE.SphereGeometry(0.045, 10, 6, 0, 6.3, 0, 1.6), lam(0xe0c070), 0, 0.02, 0, bell);
    const car = new THREE.Group(); car.name = 'carousel'; car.position.set(2.95, CH + 0.13, -1.6); g.add(car); add(new THREE.ConeGeometry(0.1, 0.1, 8), lam(0xc4303a), 0, 0.2, 0, car);
    const glb = new THREE.Group(); glb.name = 'globe'; glb.position.set(-2.15, 1.08, 2.87); g.add(glb); add(new THREE.SphereGeometry(0.075, 12, 8), lam(0xdfeef5, { transparent: true, opacity: 0.3 }), 0, 0.135, 0, glb);
    for (const [n, x, y, z] of [['steamAnchor', 0.62, 1.11, -2.51], ['menuAnchor', 2.6, 2.45, -2.93], ['globeAnchor', -2.15, 1.13, 2.87], ['stoveAnchor', -2.7, 0.6, -2.0]]) { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); g.add(o); }
    return g;
  }

  // ---------- Einrichtung ----------
  const steam = [], mugSteam = [], cupSteam = [], flakes = [], globeSnow = [], fx = [];
  let figs = [];
  function build() {
    const room = hasModel('cafe') ? instance('cafe') : fallbackRoom(); I.add(room);
    const mats = {};
    room.traverse((o) => { if (!o.isMesh) return; const n = o.material.name, vc = !!o.geometry.attributes.color;
      if (n === 'nightview') o.material = mats.nv ||= new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: vc });
      else if (n === 'shine') o.material = mats.shine ||= new THREE.MeshBasicMaterial({ color: hot(0xffd98a, 1.45) });
      else if (n === 'ember') o.material = K.ember = mats.ember ||= new THREE.MeshBasicMaterial({ color: hot(0xff7a30, 1.5) });
      else if (n === 'glass') { o.material = mats.glass ||= new THREE.MeshLambertMaterial({ color: 0xe4f2f8, transparent: true, opacity: 0.18, depthWrite: false, emissive: 0x223038 }); o.renderOrder = 2; } });
    for (const n of ['exitDoor', 'bell', 'carousel', 'globe', 'globeGlass', 'doorBell']) K[n] = room.getObjectByName(n);
    room.updateMatrixWorld(true);
    const anchor = (n, d) => { const o = room.getObjectByName(n); return o ? o.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(...d); };
    K.steamAt = anchor('steamAnchor', [0.62, 1.11, -2.51]); K.menuAt = anchor('menuAnchor', [2.6, 2.45, -2.93]); K.globeAt = anchor('globeAnchor', [-2.15, 1.13, 2.87]); K.stoveAt = anchor('stoveAnchor', [-2.7, 0.6, -2.0]);
    // Angebotstafel (Kreide)
    { const c = document.createElement('canvas'); c.width = 512; c.height = 336; const g = c.getContext('2d');
      g.fillStyle = '#25332c'; g.fillRect(0, 0, 512, 336); g.fillStyle = '#f4f0e4'; g.textAlign = 'center'; g.font = 'italic bold 40px Georgia, serif'; g.fillText('Café Zimtstern', 256, 50);
      g.font = '22px Georgia, serif'; g.textAlign = 'left'; DRINKS.forEach((d, i) => { g.fillStyle = ['#ffb0a8', '#f4e2c0', '#ff8a8a', '#a8d0ff', '#ffd27a'][i]; g.fillText('☕ ' + d.n, 34, 98 + i * 36); });
      g.fillStyle = '#f4f0e4'; g.font = 'italic 20px Georgia, serif'; g.textAlign = 'center'; g.fillText('dazu ein Stück Kuchen – aufs Haus!', 256, 300);
      g.strokeStyle = '#f4f0e488'; g.lineWidth = 2; g.beginPath(); g.moveTo(90, 66); g.lineTo(422, 66); g.stroke();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.58), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 })); m.position.copy(K.menuAt); m.position.z += 0.003; I.add(m); }
    // Lampenschein, Kerzen
    for (const [x, y, z, s, o] of [[-1.4, 2.0, 2.25, 0.9, 0.1], [0.3, 2.1, 0.5, 0.9, 0.1], [-2.6, 1.95, -0.8, 0.9, 0.1], [2.8, 2.05, 0.9, 0.9, 0.1], [0.1, 2.2, -1.6, 0.8, 0.1], [2.2, 2.2, -1.6, 0.8, 0.1], [2.88, 1.3, 2.42, 1.4, 0.1]]) { const g = glowSprite(0xffc878, s, o); g.position.set(x, y, z); I.add(g); }
    K.candles = []; for (const [x, y, z] of [[-2.62 + 0.085, 0.93, -0.8 + 0.085], [-2.62 - 0.085, 0.93, -0.8 + 0.085], [-2.62 + 0.085, 0.93, -0.8 - 0.085], [-2.62 - 0.085, 0.93, -0.8 - 0.085], [-0.64, 1.15, 2.86]]) { const f = glowSprite(0xffb050, 0.12, 0.85); f.position.set(x, y, z); I.add(f); K.candles.push(f); }
    K.stoveGlow = glowSprite(0xff7a28, 1.0, 0.25); K.stoveGlow.position.set(K.stoveAt.x, K.stoveAt.y, K.stoveAt.z - 0.1); I.add(K.stoveGlow);
    // Dampf der Kaffeemaschine (beim Brühen), der Gästetassen und des eigenen Bechers
    for (let i = 0; i < 10; i++) { const s = puffSprite(); I.add(s); steam.push(s); }
    for (const [x, z] of [[-2.82, -1.15], [-2.82, -0.4], [-2.32, -0.85], [0.2, 0.3], [2.6, 0.95]]) for (let i = 0; i < 2; i++) { const s = puffSprite(); s.userData.at = new THREE.Vector3(x, 0.86, z); s.userData.ph = i / 2 + Math.random() * 0.2; I.add(s); cupSteam.push(s); }
    // Schnee vor den Fenstern (hinter dem Glas) und in der Schneekugel
    const dot = softTex();
    for (let i = 0; i < 46; i++) { const side = i >= 34, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })); const sc = 0.016 + Math.random() * 0.02; s.scale.set(sc, sc, 1);
      s.userData = { side, u: Math.random(), v: Math.random(), sp: 0.06 + Math.random() * 0.08, ph: Math.random() * 6 }; I.add(s); flakes.push(s); }
    if (K.globe) for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false })); s.scale.setScalar(0.008 + Math.random() * 0.006); s.renderOrder = 3;
      const a = Math.random() * 6.283, r = Math.random() * 0.05; s.userData = { p: new THREE.Vector3(Math.cos(a) * r, 0.085 + Math.random() * 0.01, Math.sin(a) * r), v: new THREE.Vector3() }; K.globe.add(s); globeSnow.push(s); }
    makeMug();
    makePeople();
    paintMug();
  }

  // ---------- eigener Becher am Fensterplatz (Farbe je Getränk) ----------
  function makeMug() {
    const g = new THREE.Group(); g.position.set(MUG.x, MUG.y, MUG.z); I.add(g); K.mug = g;
    K.cupMat = lam(0xd43a3f, { emissive: 0x2a0a0a }); K.fillMat = lam(0x5a3320, { emissive: 0x140804 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.12, 18), K.cupMat); c.position.y = 0.06; g.add(c);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.011, 8, 14), K.cupMat); h.position.set(0.064, 0.062, 0); g.add(h);
    K.fill = new THREE.Mesh(new THREE.CircleGeometry(0.052, 18).rotateX(-Math.PI / 2), K.fillMat); K.fill.position.y = 0.112; g.add(K.fill);
    K.cream = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 8), lam(0xfffaf0, { emissive: 0x403c36 })); K.cream.position.set(0.006, 0.12, -0.004); K.cream.scale.y = 0.75; g.add(K.cream);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.014, 20), lam(0xf6f2ea, { emissive: 0x302e2a })); plate.position.set(-0.17, 0.007, 0.04); g.add(plate); K.plate = plate;
    K.cake = new THREE.Group(); K.cake.position.set(-0.17, 0.014, 0.04); g.add(K.cake);
    { const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.018 : 0.04, a = Math.PI / 2 + i * Math.PI / 5; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const geo = new THREE.ExtrudeGeometry(star, { depth: 0.016, bevelEnabled: false }).rotateX(-Math.PI / 2);
      for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(geo, lam(0xb8783e, { emissive: 0x2a1406 })); m.position.set(i * 0.04 - 0.02, i * 0.012, i * 0.02); m.rotation.y = i; K.cake.add(m); const ic = new THREE.Mesh(geo, lam(0xfbfaf4, { emissive: 0x3a3a36 })); ic.scale.set(0.85, 0.3, 0.85); ic.position.set(i * 0.04 - 0.02, i * 0.012 + 0.016, i * 0.02); ic.rotation.y = i; K.cake.add(ic); } }
    for (let i = 0; i < 5; i++) { const s = puffSprite(); g.add(s); mugSteam.push(s); }
  }
  function paintMug() {
    if (!K.mug) return; const d = S.drink >= 0 ? DRINKS[S.drink] : null;
    K.mug.visible = !!d; if (!d) return;
    K.cupMat.color.setHex(d.cup); K.fillMat.color.setHex(d.fill);
    const k = S.left / SIPS; K.cream.visible = d.cream && S.left >= SIPS - 1; K.fill.visible = S.left > 0; K.fill.position.y = 0.03 + 0.082 * k;
    K.cake.visible = S.left > 2;
  }

  // ---------- Leute: Frau Zimt hinter dem Tresen, Gäste an den Tischen ----------
  function person(colors, x, z, face, seated, scale = 1) {
    const g = buildVillager(colors), p = g.userData.parts || {};
    g.scale.setScalar(scale); g.position.set(x, seated ? 0.5 - 0.28 * scale : 0, z); g.rotation.y = Math.atan2(face[0], face[1]); I.add(g);
    if (seated) for (const l of [p.legL, p.legR]) if (l) l.rotation.x = -1.35;
    return { g, p, ph: Math.random() * 6, base: g.rotation.y, seated };
  }
  function makePeople() {
    const B = person({ coat: 0x7a1c22, hat: 0x2d6e4a, scarf: 0xe8b13a, hair: 0x8a4a28 }, 1.1, -2.17, [0, 1], false, 1.08);
    { const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.46, 18, 1, true, -1.0, 2.0), lam(0xf8f4ec, { side: THREE.DoubleSide })); apron.position.y = 0.55; B.g.add(apron);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.014, 6, 24), lam(0xf8f4ec)); band.rotation.x = Math.PI / 2; band.position.y = 0.76; B.g.add(band); }
    K.barista = B;
    const G = [
      person({ coat: 0x2f6fb3, hat: 0xc4262e, scarf: 0xffd25a, hair: 0x6a4a30 }, -3.2, -1.2, [1, 0], true),
      person({ coat: 0x8a4ab0, hat: 0x2f9e66, scarf: 0xf6f4ee, hair: 0xc9a45a }, -3.2, -0.4, [1, 0.12], true),
      person({ coat: 0x2f9e66, hat: 0xd8343c, scarf: 0x6cc0ff, hair: 0x3a2a20 }, -1.92, -0.8, [-1, 0], true),
      person({ coat: 0xa8782f, hat: 0x1f3f6e, scarf: 0xc4262e, hair: 0x5a3a22 }, 0.3, -0.17, [0, 1], true),
      person({ coat: 0x4a4a5a, hat: 0x7a1c22, scarf: 0x2f6e4a, hair: 0xf2f2f2 }, 2.13, 0.9, [1, 0], true),
    ];
    // Zeitung des Lesers: zwei Blätter Rücken an Rücken. Die Titelseite zeigt zu ihm, außen ist die Rückseite; oben leicht von ihm weg gekippt
    { const page = (draw) => { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#efe9da'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#2a2a2a'; draw(g);
        g.fillRect(127, 0, 2, 160); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), new THREE.MeshLambertMaterial({ map: t })); };
      const lines = (g, x, y0, n) => { for (let i = 0; i < n; i++) g.fillRect(x, y0 + i * 18, 104, 6); };
      const front = page((g) => { g.font = 'bold 22px Georgia, serif'; g.fillText('Dorfzeitung', 12, 28); lines(g, 12, 44, 6); lines(g, 140, 30, 7); });
      const back = page((g) => { g.fillRect(14, 16, 102, 58); g.fillStyle = '#efe9da'; g.fillRect(18, 20, 94, 50); g.fillStyle = '#2a2a2a'; g.font = 'bold 15px Georgia, serif'; g.textAlign = 'center'; g.fillText('Punsch & Plätzchen', 65, 50, 88);
        lines(g, 14, 90, 4); lines(g, 140, 20, 8); });
      front.rotation.y = Math.PI;
      const paper = new THREE.Group(); paper.position.set(0, 0.95, 0.42); paper.rotation.x = 0.25; paper.add(front, back); G[3].g.add(paper);
      for (const a of [G[3].p.armL, G[3].p.armR]) if (a) a.rotation.x = -1.2; }
    figs = G; K.group = G.slice(0, 3); K.reader = G[3]; K.old = G[4];
  }

  // ---------- Tun ----------
  let brew = null, bellT = 0, ring = 0, carT = 0, song = null, songT = 0, songNo = 0, globeT = 0, laughT = 0, warmT = 0, seated = false;
  let bI = 0, cakeI = 0, groupI = 0, readI = 0, oldI = 0, stoveI = 0, globeI = 0, tipI = 0;
  const tell = (t) => onThing?.('cafe-hint', t);
  function sparkle(at, emoji = '✨', n = 3) {
    K.tex ||= {}; const t = K.tex[emoji] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.font = '44px "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 32, 36); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return x; })();
    for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(0.12, 0.12, 1); s.position.set(at.x + (Math.random() - 0.5) * 0.3, at.y + i * 0.05, at.z + (Math.random() - 0.5) * 0.3); s.userData.life = 1.3 + i * 0.12; I.add(s); fx.push(s); }
  }
  function order() {
    if (brew) return;
    const i = S.orders % DRINKS.length, d = DRINKS[i]; brew = { t: 0, i }; S.orders++; save();
    audio?.silverBell?.(0.15); audio?.hiss?.(0.8); setTimeout(() => audio?.pour?.(), 1400);
    onThing?.('cafe', '☕ Frau Zimt: „Eine ' + d.n + ', kommt sofort!“ Die Maschine zischt …');
  }
  function served() {
    const d = DRINKS[brew.i]; S.drink = brew.i; S.left = SIPS; save(); brew = null; paintMug(); audio?.cup?.();
    sparkle(new THREE.Vector3(MUG.x, MUG.y + 0.25, MUG.z), '✨', 3);
    tell('☕ ' + d.n + ' und ' + d.cake + ' stehen an deinem Fensterplatz. Setz dich!');
  }
  function sip() {
    if (S.drink < 0 || S.left <= 0) return;
    S.left--; S.sips++; const k = SIPS - S.left; const d = DRINKS[S.drink]; if (!S.left) S.drink = -1; save(); audio?.sip?.(); sipT = 1; paintMug();
    onThing?.('cafe-sip', { n: S.sips, inside: true, drink: d.n, text: SIP_LINES[Math.min(SIP_LINES.length - 1, k - 1)] });
  }
  let sipT = 0;
  function bell() { bellT = 0.35; audio?.silverBell?.(0.4); tell(sonnwendNews('cafe') || BARISTA[bI++ % BARISTA.length]); K.barista && (K.barista.wave = 1.6); }
  function tip() { S.tips++; save(); audio?.cup?.(); setTimeout(() => audio?.cup?.(), 120); sparkle(new THREE.Vector3(1.85, CH + 0.35, -1.48), '❤️', 3); tell(TIP_LINES[tipI++ % TIP_LINES.length]); K.barista && (K.barista.wave = 1.6); }
  function music() {
    if (song) { song.stop(); song = null; songT = 0; tell('🎶 Die Spieluhr verstummt.'); return; }
    const k = songNo++ % SONGS.length, so = SONGS[k], list = [];
    for (const [, mel, low] of so.lines) { const m = mel.split(' '), lo = low.split(' '); for (let i = 0; i < m.length; i += 2) list.push([hz(m[i]), +m[i + 1] * so.beat * 1.25, hz(lo[i / 2])]); }
    song = audio?.musicbox?.(list, `sounds/spieluhr-${k + 1}.mp3`) || { stop() {} }; songT = list.reduce((a, n) => a + n[1], 0.6); onThing?.('cafe-music', so.title);
  }
  function shake() {
    globeT = 1.2; audio?.ornament?.('add'); tell(GLOBE_LINES[globeI++ % GLOBE_LINES.length]);
    for (const s of globeSnow) s.userData.v.set((Math.random() - 0.5) * 0.25, 0.15 + Math.random() * 0.25, (Math.random() - 0.5) * 0.25);
  }
  function chat(who) {
    if (who === 'group') { laughT = 1.6; audio?.giggle?.(); tell(GROUP_LINES[groupI++ % GROUP_LINES.length]); sparkle(new THREE.Vector3(-2.7, 1.75, -0.8), '😄', 2); }
    else if (who === 'reader') { audio?.rustle?.(); tell(sonnwendNews('zeitung') || READER_LINES[readI++ % READER_LINES.length]); K.reader.look = 1.8; }
    else { tell(OLD_LINES[oldI++ % OLD_LINES.length]); K.old.look = 1.8; }
  }
  function warm() { warmT = 5; audio?.log?.(); tell(STOVE_LINES[stoveI++ % STOVE_LINES.length]); }
  function sit() {
    if (seated) return; seated = true; cam = { t: 0, dur: 0.8, p0: camera.position.clone(), q0: camera.quaternion.clone(), to: { pos: new THREE.Vector3(SEAT.x, SEAT.y, SEAT.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.38, SEAT.yaw, 0, 'YXZ')) } };
    player.yaw = SEAT.yaw; player.pitch = -0.38; document.exitPointerLock?.(); audio?.cup?.();
    onThing?.('cafe-in-sit', { drink: S.drink >= 0 ? DRINKS[S.drink].n : null });
  }
  function standUp() { if (!seated) return false; seated = false; cam = null; P.x = SEAT.stand.x; P.z = SEAT.stand.z; P.vx = P.vz = 0; player.yaw = -Math.PI / 2 + 0.4; player.pitch = -0.1; return true; }

  const acts = {
    exit: { label: '🚪 Nach draußen gehen', action: () => exit() },
    order: { label: '☕ Am Tresen bestellen', action: () => order() },
    brewing: { label: '⏳ Frau Zimt brüht gerade …', action: () => {} },
    cake: { label: '🍰 In die Kuchenvitrine schauen', action: () => tell(CAKE_LINES[cakeI++ % CAKE_LINES.length]) },
    bell: { label: '🔔 Tresenglocke läuten', action: () => bell() },
    tip: { label: '🪙 Trinkgeld ins Glas', action: () => tip() },
    music: { label: '🎶 Spieluhr aufziehen', action: () => music() },
    musicOff: { label: '🎶 Spieluhr anhalten', action: () => music() },
    globe: { label: '🔮 Schneekugel schütteln', action: () => shake() },
    group: { label: '💬 Mit den Gästen plaudern', action: () => chat('group') },
    reader: { label: '📰 Den Zeitungsleser fragen', action: () => chat('reader') },
    old: { label: '👴 Herrn Brösel grüßen', action: () => chat('old') },
    stove: { label: '🔥 Am Kachelofen aufwärmen', action: () => warm() },
    seat: { label: '🪑 An den Fensterplatz setzen', action: () => sit() },
    seatDrink: { label: '🪑 Hinsetzen – dein Getränk wartet', action: () => sit() },
    sip: { label: '☕ Einen Schluck trinken', action: () => sip() },
    empty: { label: '☕ Leer – am Tresen gibt es mehr', action: () => { standUp(); tell('☕ Frau Zimt freut sich auf deine nächste Bestellung.'); } },
  };
  const me = () => ({ x: P.x, z: P.z, yaw: player.yaw, pitch: player.pitch });
  function nearSpot() {   // zu Fuß: in Reichweite und angeschaut
    const { x, z } = P, d = (px, pz) => Math.hypot(x - px, z - pz), atCounter = z > -1.3 && z < -0.2;
    return pickLooked(me(), [
      [z > 1.9 && Math.abs(x - DOOR_X) < 0.85 && acts.exit, DOOR_X, 3.0, 0.6],
      [atCounter && x > 0.5 && x < 2.3 && (brew ? acts.brewing : acts.order), 1.15, -1.6, 0.55],
      [atCounter && x > -1.1 && x < 1.0 && acts.cake, 0, -1.6, 0.7],
      [atCounter && d(2.35, -1.55) < 1.0 && acts.bell, 2.35, -1.55, 0.2],
      [atCounter && d(1.85, -1.48) < 1.0 && acts.tip, 1.85, -1.48, 0.2],
      [atCounter && d(2.95, -1.6) < 1.1 && (song ? acts.musicOff : acts.music), 2.95, -1.6, 0.25],
      [d(K.globeAt?.x ?? -2.15, K.globeAt?.z ?? 2.87) < 1.0 && acts.globe, K.globeAt?.x ?? -2.15, K.globeAt?.z ?? 2.87, 0.2],
      [x < -1.2 && z > -1.9 && z < 0.4 && acts.group, -2.8, -0.8, 0.8],
      [d(0.3, -0.17) < 1.15 && acts.reader, 0.3, -0.17, 0.35],
      [d(2.13, 0.9) < 1.15 && acts.old, 2.13, 0.9, 0.35],
      [z < -1.2 && x < -0.95 && x > -2.4 && acts.stove, STOVE.x, -2.3, 0.6],
      [d(SEAT.chair.x, SEAT.chair.z) < 1.15 && (S.drink >= 0 ? acts.seatDrink : acts.seat), SEAT.chair.x, SEAT.chair.z + 0.3, 0.5],
    ], prompt);
  }
  function seatSpot() {   // im Sitzen: trinken, die Schneekugel ist in Reichweite
    const ga = K.globeAt || { x: -2.15, z: 2.87 };
    return pickLooked({ x: SEAT.x, z: SEAT.z, yaw: player.yaw, pitch: player.pitch }, [
      [S.drink >= 0 ? acts.sip : acts.empty, MUG.x, MUG.z, 0.45],
      [acts.globe, ga.x, ga.z, 0.15],
    ], prompt) || (S.drink >= 0 ? acts.sip : acts.empty);
  }

  // ---------- Betreten / Verlassen ----------
  const P = { x: DOOR_X, z: 2.2, vx: 0, vz: 0, bob: 0, stride: 0 };
  let inside = false, fade = null, cam = null, prompt = null;
  const fadeEl = document.getElementById('bk-fade'), fadeTxt = fadeEl?.querySelector('span'), FADE_TEXT = fadeTxt?.textContent || '';
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }
  function enter() {
    if (api.on || !canStart()) return;
    onStart(); api.on = true; setPrompt(null); prompt = null; audio?.door?.(); ring = 1.2; audio?.silverBell?.(0.25);
    if (fadeTxt) fadeTxt.textContent = '☕ Es duftet nach Zimt …';
    fade = { dir: 1, k: 0, then: 'in', wait: 0 }; ensureInterior();
  }
  function goInside() {
    inside = true; seated = false; cam = null; P.x = DOOR_X; P.z = 2.2; P.vx = P.vz = 0; player.yaw = 0.35; player.pitch = -0.08;
    camera.near = 0.05; camera.updateProjectionMatrix(); eyeCam(); document.body.classList.add('bakery', 'cafein');
    const first = !S.visited; S.visited = true; save(); onThing?.('cafe-enter', { first, drink: S.drink >= 0 ? DRINKS[S.drink].n : null });
  }
  function goOutside() {
    inside = false; seated = false; cam = null; if (song) { song.stop(); song = null; }
    player.x = OUT.x; player.z = OUT.z; player.yaw = OUT.yaw; player.pitch = -0.05; player.vx = player.vz = 0;
    camera.near = 0.25; camera.updateProjectionMatrix(); document.body.classList.remove('bakery', 'cafein'); setPrompt(null); prompt = null;
  }
  function exit(quiet = false) {
    if (!api.on) return;
    if (quiet) { if (inside) goOutside(); fade = null; api.on = false; if (fadeEl) { fadeEl.style.opacity = 0; fadeEl.hidden = true; } if (fadeTxt) fadeTxt.textContent = FADE_TEXT; return; }
    if (fade) return; seated = false; setPrompt(null); prompt = null; audio?.door?.(); if (fadeTxt) fadeTxt.textContent = '';
    fade = { dir: 1, k: 0, then: 'out', wait: 0 }; if (K.exitDoor) K.exitDoor.userData.open = 1; ring = 1.2;
  }
  function tickFade(dt) {
    if (!fade) return;
    fade.k = clamp(fade.k + fade.dir * dt / FADE, 0, 1);
    if (fade.dir > 0 && fade.k >= 1) {
      if (fade.then === 'in') { if (ready) { goInside(); fade.dir = -1; } else fade.wait += dt; }
      else { goOutside(); fade.dir = -1; if (K.exitDoor) { K.exitDoor.userData.open = 0; K.exitDoor.rotation.y = 0; } }
    } else if (fade.dir < 0 && fade.k <= 0) { if (fade.then === 'out') api.on = false; fade = null; if (fadeTxt) fadeTxt.textContent = FADE_TEXT; }
    if (fadeEl) { const o = fade ? fade.k : 0; fadeEl.hidden = !o; fadeEl.style.opacity = o; if (fadeTxt) fadeTxt.hidden = !(fade && fade.wait > 0.25); }
  }

  // ---------- jedes Bild ----------
  function eyeCam() { camera.position.set(P.x, EYE, P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); }
  function collideInside() {
    for (let it = 0; it < 2; it++) {
      for (const c of CIRCLES) { let dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz); const r = c.r + R; if (d >= r) continue; if (d < 1e-4) { dx = 0; dz = 1; d = 1; } { P.x = c.x + dx / d * r; P.z = c.z + dz / d * r; } }
      // Wände, Tresen und Bank zuletzt: die gewinnen immer
      P.x = clamp(P.x, -3.5 + R, 3.5 - R); P.z = clamp(P.z, -3 + R, 3 - R);
      for (const [x0, x1, z0, z1] of BOXES) {
        const a0 = x0 - R, a1 = x1 + R, b0 = z0 - R, b1 = z1 + R; if (P.x <= a0 || P.x >= a1 || P.z <= b0 || P.z >= b1) continue;
        const m = Math.min(P.x - a0, a1 - P.x, P.z - b0, b1 - P.z); if (m === P.x - a0) P.x = a0; else if (m === a1 - P.x) P.x = a1; else if (m === P.z - b0) P.z = b0; else P.z = b1;
      }
    }
  }
  function walk(dt, kf, ks, run, joy, blocked) {
    if (!inside) return;
    if (cam) { cam.t += dt; const k = Math.min(1, cam.t / cam.dur), e = ease(k); camera.position.lerpVectors(cam.p0, cam.to.pos, e); camera.quaternion.slerpQuaternions(cam.q0, cam.to.q, e); if (k >= 1) cam = null; setP(null); return; }
    if (fade) { eyeCam(); setP(null); return; }
    if (seated) {   // am Fensterplatz: umschauen und trinken; Loslaufen oder Esc steht auf
      if (!blocked && (Math.abs(kf) > 0 || Math.abs(ks) > 0 || Math.hypot(joy.x, joy.y) > 0.35)) { standUp(); return; }
      const k = sipT > 0 ? Math.sin(Math.PI * (1 - sipT)) : 0;   // beim Trinken kurz zurücklehnen
      camera.position.set(SEAT.x, SEAT.y + Math.sin(performance.now() / 1500) * 0.003 + k * 0.02, SEAT.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + k * 0.2, player.yaw, 0);
      setP(blocked ? null : seatSpot()); return;
    }
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    const speed = blocked ? 0 : useKb ? (run ? 3.0 : 2.1) : (len > 0.08 ? 0.7 + Math.min(1, len) * 2.2 : 0);
    const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, ss = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const a = Math.min(1, dt * 10); P.vx += ((-sy * ff + cy * ss) * speed - P.vx) * a; P.vz += ((-cy * ff - sy * ss) * speed - P.vz) * a;
    P.x += P.vx * dt; P.z += P.vz * dt; collideInside();
    const sp = Math.hypot(P.vx, P.vz); P.bob += sp * dt * 1.9; P.stride += sp * dt; if (P.stride > 0.75) { P.stride = 0; audio?.woodStep?.(Math.min(1, sp / 3) * 0.7); }
    camera.position.set(P.x, EYE + (sp > 0.4 ? Math.sin(P.bob * 2) * 0.025 : 0), P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    setP(blocked ? null : nearSpot());
  }
  const _v = new THREE.Vector3();
  function animatePeople(t, dt) {
    const B = K.barista; if (!B) return;
    // Frau Zimt: beim Brühen zur Maschine gedreht, sonst den Gästen zugewandt; winkt nach Klingeln und Trinkgeld
    B.wave = Math.max(0, (B.wave || 0) - dt);
    const want = brew && brew.t < BREW - 0.4 ? Math.PI : Math.atan2(camera.position.x - B.g.position.x, camera.position.z - B.g.position.z) * 0.35;
    B.g.rotation.y += (Math.atan2(Math.sin(want - B.g.rotation.y), Math.cos(want - B.g.rotation.y))) * Math.min(1, dt * 4);
    B.g.position.x = 1.1 + (brew ? Math.sin(Math.min(1, brew.t / 0.6) * Math.PI / 2) * -0.25 : 0);
    const p = B.p; if (p.armR) p.armR.rotation.x = brew ? -1.1 + Math.sin(t * 6) * 0.15 : B.wave ? -2.6 : Math.sin(t * 1.3) * 0.05;
    if (p.armR) p.armR.rotation.z = B.wave ? Math.sin(t * 12) * 0.35 : 0;
    if (p.armL) p.armL.rotation.x = brew ? -1.0 + Math.sin(t * 6 + 1) * 0.1 : Math.sin(t * 1.3 + 1) * 0.05;
    if (p.head) p.head.rotation.z = Math.sin(t * 0.9) * 0.05;
    B.g.position.y = Math.abs(Math.sin(t * 1.6)) * 0.006;
    // Gäste: Köpfe wenden sich zum Gespräch, ab und zu ein Schluck, beim Lachen wippen sie
    laughT = Math.max(0, laughT - dt);
    figs.forEach((f, i) => {
      const q = f.p, ph = f.ph + t;
      if (q.head) {
        let yaw = Math.sin(ph * 0.4) * 0.35, nod = Math.sin(ph * 0.7) * 0.05;
        if (f.look > 0) { f.look -= dt; _v.set(camera.position.x - f.g.position.x, 0, camera.position.z - f.g.position.z); yaw = clamp(Math.atan2(Math.sin(Math.atan2(_v.x, _v.z) - f.g.rotation.y), Math.cos(Math.atan2(_v.x, _v.z) - f.g.rotation.y)), -1.1, 1.1); nod = 0.08; }
        if (i < 3 && laughT > 0) nod = Math.sin(t * 16) * 0.12;
        q.head.rotation.y += (yaw - q.head.rotation.y) * Math.min(1, dt * 3); q.head.rotation.x = nod;
      }
      if (f !== K.reader && q.armR) { const c = (ph * 0.23) % 1, lift = c > 0.85 ? Math.sin((c - 0.85) / 0.15 * Math.PI) : 0; q.armR.rotation.x = -0.5 - lift * 1.3; }
      if (f === K.reader && f.paper) f.paper.rotation.z = Math.sin(t * 0.5) * 0.03;
      f.g.position.y = 0.22 + (i < 3 && laughT > 0 ? Math.abs(Math.sin(t * 16 + i)) * 0.02 : 0);
    });
  }
  function update(dt, blocked) {
    tickFade(dt);
    if (outDoor) outDoor.x = api.on ? 1e5 : site.door.x;   // Türknopf draußen ruht, solange man drinnen ist
    if (!inside || blocked || !built) return;
    const t = performance.now() / 1000;
    if (K.exitDoor) { const o = K.exitDoor.userData.open ? 1.2 : 0; K.exitDoor.rotation.y += (o - K.exitDoor.rotation.y) * Math.min(1, dt * 6); }
    ring = Math.max(0, ring - dt); if (K.doorBell) K.doorBell.rotation.x = Math.sin(t * 22) * 0.35 * ring;
    bellT = Math.max(0, bellT - dt); if (K.bell) K.bell.position.y = CH - (bellT > 0.2 ? 0.012 : 0);
    sipT = Math.max(0, sipT - dt * 1.1);
    // Brühen: Dampf aus der Lanze, danach steht der Becher am Fensterplatz
    if (brew) { brew.t += dt; if (brew.t >= BREW) served(); }
    const st = brew ? 1 : 0;
    for (const s of steam) { const u = s.userData, ph = (t * 0.9 + u.ph) % 1; s.position.set(K.steamAt.x + Math.sin(t * 3 + u.ph * 9) * 0.03, K.steamAt.y + ph * 0.6, K.steamAt.z + ph * 0.1); s.scale.setScalar(0.06 + ph * 0.3); s.material.opacity += ((1 - ph) * Math.min(1, ph * 5) * 0.5 * st - s.material.opacity) * Math.min(1, dt * 6); }
    for (const s of cupSteam) { const u = s.userData, ph = (t * 0.3 + u.ph) % 1; s.position.set(u.at.x + Math.sin(t * 1.5 + u.ph * 7) * 0.02, u.at.y + ph * 0.3, u.at.z); s.scale.setScalar(0.04 + ph * 0.12); s.material.opacity = (1 - ph) * Math.min(1, ph * 5) * 0.22; }
    const hotMug = S.drink >= 0 ? S.left / SIPS : 0;
    for (const s of mugSteam) { const u = s.userData, ph = (t * 0.35 + u.ph) % 1; s.position.set(Math.sin(t * 1.7 + u.ph * 9) * 0.025, 0.14 + ph * 0.32, 0); s.scale.setScalar(0.05 + ph * 0.13); s.material.opacity = (1 - ph) * Math.min(1, ph * 5) * 0.34 * hotMug; }
    // Ofen, Kerzen
    warmT = Math.max(0, warmT - dt); const fl = Math.sin(t * 11) * 0.5 + Math.sin(t * 23.7) * 0.3 + Math.sin(t * 5.1) * 0.4, wk = 1 + Math.min(1, warmT / 2) * 0.6;
    stoveLight.intensity = (1.6 + fl * 0.25) * wk; if (K.ember) K.ember.color.setHex(0xff6a20).multiplyScalar((1.3 + fl * 0.15) * wk); if (K.stoveGlow) K.stoveGlow.material.opacity = (0.22 + fl * 0.03) * wk;
    for (const c of K.candles || []) { const f = 0.85 + Math.sin(t * 13 + c.position.x * 9) * 0.1 + Math.sin(t * 7.1 + c.position.z) * 0.06; c.scale.set(0.11 * f, 0.15 * f, 1); }
    // Schnee hinter den Fenstern
    for (const s of flakes) { const u = s.userData; u.v = (u.v + dt * u.sp) % 1;
      if (u.side) s.position.set(-3.475, 1.68 + (0.5 - u.v) * 1.0, -0.8 + (u.u - 0.5) * 1.25 + Math.sin(t + u.ph) * 0.02);
      else s.position.set(-1.4 + (u.u - 0.5) * 1.95 + Math.sin(t + u.ph) * 0.02, 1.72 + (0.5 - u.v) * 1.05, 2.975); }
    // Spieluhr: Karussell dreht sich, solange sie spielt
    if (song) { songT -= dt; carT += dt; if (K.carousel) K.carousel.rotation.y += dt * 1.2; if (songT <= 0) { song = null; } }
    // Schneekugel: wackeln, Flocken wirbeln und sinken
    globeT = Math.max(0, globeT - dt); if (K.globe) { K.globe.rotation.z = Math.sin(t * 30) * 0.12 * globeT; if (K.globeGlass) K.globeGlass.rotation.z = K.globe.rotation.z; }
    for (const s of globeSnow) { const u = s.userData; u.v.multiplyScalar(Math.pow(0.4, dt)); u.v.y -= dt * 0.03; u.p.addScaledVector(u.v, dt);
      const c = _v.set(u.p.x, u.p.y - 0.135, u.p.z), L = c.length(); if (L > 0.062) { c.multiplyScalar(0.062 / L); u.p.set(c.x, c.y + 0.135, c.z); u.v.multiplyScalar(-0.3); }
      if (u.p.y < 0.088) { u.p.y = 0.088; u.v.set(0, 0, 0); } s.position.copy(u.p); }
    animatePeople(t, dt);
    for (let i = fx.length - 1; i >= 0; i--) { const s = fx[i]; s.userData.life -= dt; s.position.y += dt * 0.25; s.material.opacity = Math.min(1, s.userData.life); if (s.userData.life <= 0) { I.remove(s); s.material.dispose(); fx.splice(i, 1); } }
  }
  const api = {
    get tp() { return { seat: seated ? { at: SEAT, yaw: SEAT.yaw + Math.PI } : null, mug: S.drink >= 0, sip: sipT > 0 ? Math.sin(Math.PI * (1 - sipT)) : 0 }; },   // für die Ansicht von hinten (thirdperson.js)
    on: false, get inside() { return inside; }, camBox: roomBox(I.uuid, 3.5, 3), inRoom: (x, y, z) => Math.abs(x) < 3.36 && Math.abs(z) < 2.86 && y < 2.72, interior: I, enter, exit, walk, update, collide: () => {}, escape: () => standUp(), tap: () => false, station: () => null,
    place: { x: site.x, z: site.z, door: { ...site.door } },
    outsidePose: () => ({ x: OUT.x, z: OUT.z, yaw: OUT.yaw, pitch: -0.05 }),
    fireDist: () => (inside ? Math.hypot(camera.position.x - STOVE.x, camera.position.z - STOVE.z) * 2.6 : 99),
    // Hilfen für automatische Tests
    info: () => ({ on: api.on, inside, fading: !!fade, seated, brewing: !!brew, drink: S.drink >= 0 ? DRINKS[S.drink].n : null, left: S.left, orders: S.orders, sips: S.sips, tips: S.tips, music: !!song, globe: globeT, warm: warmT,
      pos: { x: P.x, z: P.z }, prompt: prompt?.label || null, loaded: ready, model: hasModel('cafe'), mug: !!K.mug?.visible, guests: figs.length, barista: !!K.barista }),
    act: (k) => ({ order, sit, stand: standUp, sip, bell, tip, music, globe: shake, warm, group: () => chat('group'), reader: () => chat('reader'), old: () => chat('old'), serve: () => { if (brew) brew.t = BREW; }, near: () => nearSpot()?.label || null })[k]?.(),
    at: (x, z, yaw = 0, pitch = -0.13) => { standUp(); P.x = x; P.z = z; P.vx = P.vz = 0; player.yaw = yaw; player.pitch = pitch; collideInside(); return { x: P.x, z: P.z }; },
    reset: () => { Object.assign(S, { orders: 0, sips: 0, drink: -1, left: 0, tips: 0 }); save(); paintMug(); },
  };
  return api;
}
