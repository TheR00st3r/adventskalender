// Backstube: begehbares Backhaus am Dorfrand. Drinnen (eigene Szene mit eigenem, warmem Licht – kein Schnee, kein Nebel, das Dorf wird so lange nicht gezeichnet)
// wird gebacken: Teig ausrollen, Plätzchen ausstechen, im Ofen backen (im goldenen Moment herausnehmen!), am Verziertisch mit Guss und Streuseln verzieren und in
// den Geschenkbeutel packen. Mit vollem Beutel lassen sich draußen Dorfbewohnern und Schneemännern Plätzchen schenken. Der Stand bleibt im Browser (localStorage).
// Raumkoordinaten innen: Ursprung Bodenmitte, Eingang +z, Ofen -z. Die Modelle für innen (backstube.glb, cookies.glb) werden erst beim ersten Betreten geladen.
// Der Zufallsstrom `rng` der Welt wird hier nie benutzt (nur Math.random).
import * as THREE from 'three';
import { roomBox } from './raumkamera.js';
import { pickLooked } from './look.js';
import { loadModels, hasModel, instance } from './models.js';

const SHAPES = ['star', 'tree', 'heart', 'moon', 'ginger'];
const SHAPE_UI = { star: ['⭐', 'Stern'], tree: ['🎄', 'Baum'], heart: ['❤️', 'Herz'], moon: ['🌙', 'Mond'], ginger: ['🧍', 'Männchen'] };
const ICING = [['⚪', 'Weiß', 0xf7f2e6], ['🔴', 'Rot', 0xd8343c], ['🟢', 'Grün', 0x3aa35a]], TOPS = [['🌈', 'Streusel'], ['✨', 'Perlen'], ['🌰', 'Nüsse']];
const BAKE_T = 12, GOLD0 = 0.85, GOLD1 = 1.2, BLACK = 1.6, ROLL_LEN = 2.4, EYE = 1.62, R = 0.3, FADE = 0.35, MAX = 6;   // Backzeit bis goldbraun (s), goldenes Fenster, Rollweg (m)
const RAW = new THREE.Color(0xecd29a), BAKED = new THREE.Color(0xc8873c), BURNT = new THREE.Color(0x3a2416);
// Hindernisse im Raum [x0, x1, z0, z1]: Arbeitstisch, Ofen, Kommode, Verziertisch, Regal, Säcke, Holzstapel, Hocker
const BOXES = [[-0.95, 0.95, -0.55, 0.35], [-1.83, 0.03, -3, -1.99], [1.14, 2.96, -3, -2.45], [2.55, 3.35, -0.98, 0.58], [-3.5, -3.11, -1.87, 0.47], [-3.35, -2.18, -2.92, -1.72], [0.26, 0.82, -2.93, -2.51], [2.07, 2.43, -0.73, -0.37]];
const SHEET = [-0.4, 0.1], TRAY0 = [0.5, 0.14];   // Teigplatte und Blech auf dem Arbeitstisch (relativ zur Tischplatte)
const SHEET_SLOTS = [[-0.24, -0.12], [0, -0.12], [0.24, -0.12], [-0.24, 0.12], [0, 0.12], [0.24, 0.12]], TRAY_SLOTS = [[-0.21, -0.1], [0, -0.1], [0.21, -0.1], [-0.21, 0.1], [0, 0.1], [0.21, 0.1]];
const DOTS = [[0.034, 0.004], [-0.03, 0.026], [0.004, -0.038], [-0.034, -0.022], [0.016, 0.036], [0.03, -0.03]];
const STATIONS = {   // Stand beim Herantreten, Blickrichtung, Kamera an der Station
  table: { x: 0, z: 0.8, yaw: 0, pos: [0, 1.7, 0.74], look: [0.04, 0.88, -0.14] },
  oven: { x: -0.9, z: -1.32, yaw: 0, pos: [-0.86, 1.5, -0.92], look: [-0.9, 1.08, -2.2] },
  deco: { x: 1.9, z: 0.2, yaw: -Math.PI / 2, pos: [2.2, 1.56, -0.2], look: [2.98, 0.84, -0.2] },
};
const THANKS = {
  golden: ['Mmmh, goldbraun und knusprig – wie bei Oma! 🍪', 'Die duften ja herrlich! Vielen Dank!', 'Selbst gebacken? Du bist ein Schatz! ❤️', 'Perfekt gebacken – die heb ich mir für Heiligabend auf!'],
  pale: ['Oh, noch ganz weich … aber lecker! 😊', 'Ein bisschen blass, aber mit Liebe gemacht. Danke!', 'Teigig-gut! So mag ich sie am liebsten.'],
  burnt: ['Knusprig … sehr knusprig. Fast schon Holzkohle! 😅', 'Ah, Räucherplätzchen! Eine Spezialität des Hauses? 🔥', 'Danke! Die … nehm ich für den Kamin. 😄', 'Schwarz wie die Winternacht – sehr stilvoll! 🌑'],
  snow: ['Ein Plätzchen für mich? Ich schmelze gleich vor Freude! ⛄', 'Danke! Das heb ich mir für den Frühling auf. ⛄', 'Lecker! Leider hab ich keinen Magen … aber trotzdem danke! ⛄'],
};
const lineFor = (f, c) => { const g = c.g === 'golden' || c.g === 'pale' || c.g === 'burnt' ? c.g : 'golden', L = f.snowman ? (g === 'burnt' ? ['Schwarz wie meine Kohleknöpfe – wir passen zusammen! ⛄'] : THANKS.snow) : THANKS[g];
  return L[(Math.random() * L.length) | 0] + (c.d ? (g === 'burnt' ? ' Aber der Guss ist hübsch!' : [' Und so hübsch verziert!', ' Mit Zuckerguss – wie fein!', ''][(Math.random() * 3) | 0]) : ''); };
const gradeOf = (p) => p < GOLD0 ? 'pale' : p < GOLD1 ? 'golden' : 'burnt';
const doughColor = (p, out) => p <= 1 ? out.copy(RAW).lerp(BAKED, Math.max(0, p)) : out.copy(BAKED).lerp(BURNT, Math.min(1, (p - 1) / (BLACK - 1)));
const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fresh = () => ({ stage: 'roll', roll: 0, shape: 'star', cuts: [], p: 0, grade: null, deco: [], bag: [], given: 0, batches: 0 });
function readState() {
  const s = fresh();
  try { const r = JSON.parse(localStorage.getItem('bakery') || 'null'); if (r && typeof r === 'object') {
    if (['roll', 'cut', 'tray', 'bake', 'deco'].includes(r.stage)) s.stage = r.stage; s.roll = clamp(+r.roll || 0, 0, 1); if (SHAPES.includes(r.shape)) s.shape = r.shape;
    s.cuts = (Array.isArray(r.cuts) ? r.cuts : []).filter((c) => c && SHAPES.includes(c.s) && c.i >= 0 && c.i < MAX).slice(0, MAX).map((c) => ({ s: c.s, i: c.i | 0 }));
    s.p = clamp(+r.p || 0, 0, 2); s.grade = ['pale', 'golden', 'burnt'].includes(r.grade) ? r.grade : null; s.deco = (Array.isArray(r.deco) ? r.deco : []).slice(0, MAX).map((d) => ({ c: clamp(d?.c | 0, -1, 2), t: clamp(d?.t | 0, -1, 2), done: !!d?.done }));
    s.bag = (Array.isArray(r.bag) ? r.bag : []).slice(0, 60).filter((c) => c && typeof c === 'object').map((c) => ({ s: SHAPES.includes(c.s) ? c.s : 'star', g: ['pale', 'golden', 'burnt'].includes(c.g) ? c.g : 'golden', d: c.d ? 1 : 0 }));
    s.given = Math.max(0, r.given | 0); s.batches = Math.max(0, r.batches | 0);
    if (s.stage !== 'roll' && s.stage !== 'cut' && !s.cuts.length) s.stage = 'roll';   // kaputter Stand: von vorn
    if (s.stage === 'deco' && !s.grade) s.grade = gradeOf(s.p);
  } } catch { /* egal */ }
  return s;
}

export function createBakery({ scene, camera, canvas, player, things, figures, blockers, audio, say, hearts, onThing, setPrompt, canStart, onStart, held, geo, glowTex, softTex, compile, touch, heightAt }) {
  const S = readState(); let saveT = 0;
  const save = () => { saveT = 0; try { localStorage.setItem('bakery', JSON.stringify({ stage: S.stage, roll: +S.roll.toFixed(3), shape: S.shape, cuts: S.cuts, p: +S.p.toFixed(3), grade: S.grade, deco: S.deco, bag: S.bag, given: S.given, batches: S.batches })); } catch { /* egal */ } };
  const { x: HX, z: HZ, rot: ROT } = geo, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const wx = (lx, lz) => ({ x: HX + lx * cR + lz * sR, z: HZ - lx * sR + lz * cR });   // Hauskoordinaten (+z = Vorderseite zum Dorf) -> Welt
  const DOOR = wx(1.15, 2.75), OUT_YAW = Math.atan2(-sR, -cR);   // draußen vor der Tür, Blick vom Haus weg ins Dorf

  // ---------- Außen: das Backhaus im Dorf ----------
  const house = new THREE.Group(); house.position.set(HX, heightAt(HX, HZ), HZ); house.rotation.y = ROT; scene.add(house);
  let extDoor = null, sign = null;
  const glowMat = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), vertexColors: true });
  if (hasModel('bakery')) {
    const m = instance('bakery'), mats = {}; house.add(m);
    m.traverse((o) => { if (!o.isMesh) return; const n = o.material.name;   // Fenster leuchten warm (unbeleuchtet, über 1 = Schein im Bloom), Lämpchen ebenso
      if (n === 'window' || n === 'shopwindow') o.material = mats[n] ||= glowMat(o.material.color, n === 'window' ? 1.7 : 1.35);
      else if (n === 'shine') o.material = mats[n] ||= new THREE.MeshBasicMaterial({ color: o.material.color.clone().multiplyScalar(2.1) }); });
    extDoor = m.getObjectByName('door'); sign = m.getObjectByName('sign');
  } else {   // Rückfall ohne Modell: schlichtes Lebkuchenhaus
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c }), add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); house.add(o); return o; };
    add(new THREE.BoxGeometry(4.2, 3.2, 3.4), lam(0xb8763c), -0.2, 1.6, 0);
    const roof = add(new THREE.CylinderGeometry(0.01, 3.1, 1.8, 4, 1), lam(0x7a3a24), -0.2, 4.1, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.8);
    add(new THREE.BoxGeometry(1.6, 1.0, 0.05), glowMat(0xffb04a, 1.35), -0.8, 1.35, 1.72).material.vertexColors = false;
    extDoor = new THREE.Group(); extDoor.position.set(0.65, 0.08, 1.745); house.add(extDoor); const d = new THREE.Mesh(new THREE.BoxGeometry(1, 1.85, 0.08), lam(0x6a3a1e)); d.position.set(0.5, 0.92, 0); extDoor.add(d);
  }
  { const gl = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.2), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));   // warmer Schein vor der Tür
    gl.rotation.x = -Math.PI / 2; gl.position.set(0.1, 0.05, 2.9); house.add(gl);
    for (const [x, y, z, s, o] of [[-0.8, 1.35, 1.95, 2.8, 0.3], [1.15, 1.2, 1.95, 1.8, 0.2]]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc070, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(s, s, 1); sp.position.set(x, y, z); house.add(sp); } }
  const smoke = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe0ea, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 6; house.add(s); smoke.push(s); }
  blockers.push({ x: HX, z: HZ, r: 3.7 });   // Dorfbewohner gehen außen herum
  const enterThing = { x: DOOR.x, z: DOOR.z, see: { x: HX, z: HZ }, w: 2.5, r: 1.7, label: '🍪 Backstube betreten', action: () => enter() }; things.push(enterThing);
  // Kollision außen: Kasten in Hauskoordinaten (x -2.5…2.1, z ±1.77) plus Körperbreite
  function collide() {
    const dx = player.x - HX, dz = player.z - HZ; if (dx * dx + dz * dz > 30) return;
    const lx = dx * cR - dz * sR, lz = dx * sR + dz * cR, x0 = -2.85, x1 = 2.55, z0 = -2.2, z1 = 2.42;
    if (lx <= x0 || lx >= x1 || lz <= z0 || lz >= z1) return;
    const m = Math.min(lx - x0, x1 - lx, lz - z0, z1 - lz); let nx = lx, nz = lz;
    if (m === lx - x0) nx = x0; else if (m === x1 - lx) nx = x1; else if (m === lz - z0) nz = z0; else nz = z1;
    const p = wx(nx, nz); player.x = p.x; player.z = p.z;
  }

  // ---------- Geschenke verteilen: Dorfbewohner und Schneemänner in der Nähe ----------
  const giftThings = figures.filter((f) => !f.deer && !f.orbit).map((f) => { const t = { x: 1e5, z: 1e5, r: 1.7, label: '🍪 Plätzchen schenken', f, action: () => give(f) }; things.push(t); return t; });
  function addGiftTarget(f) { const t = { x: 1e5, z: 1e5, r: 1.7, label: '🍪 Plätzchen schenken', f, action: () => give(f) }; things.push(t); giftThings.push(t); }   // auch für später dazugekommene Figuren (Skiläufer)
  function give(f) {
    if (!S.bag.length || api.on || locked || !canStart()) return;
    const c = S.bag.pop(); S.given++; save();
    say(f, lineFor(f, c)); hearts(new THREE.Vector3(f.g.position.x, f.g.position.y + (f.snowman ? 2.0 : 1.9), f.g.position.z), c.g === 'burnt' ? 2 : 4);
    audio?.rustle?.(); audio?.pop?.(); paintBag();
    onThing?.('bake-gift', { name: f.name, grade: c.g, decorated: !!c.d, left: S.bag.length, given: S.given, snowman: !!f.snowman });
  }
  function take(n) { const out = S.bag.splice(-n).map((c) => c.g); if (out.length) { save(); paintBag(); } return out; }   // fürs Naschen im Häuschen (cabin.js)
  const bagEl = document.getElementById('bk-bag');
  let locked = false;   // Freischaltung: gesperrt = Tür zu, kein Verschenken, Beutel-Zähler ausgeblendet (der Inhalt bleibt gespeichert)
  function paintBag() { if (!bagEl) return; const n = S.bag.length; bagEl.hidden = !n || locked; bagEl.textContent = '🍪 ' + n; bagEl.title = n + (n === 1 ? ' Plätzchen' : ' Plätzchen') + ' im Geschenkbeutel – Dorfbewohnern schenken!'; }
  paintBag();

  // ---------- Innen: Szene, Licht, Möbel (lazy) ----------
  const I = new THREE.Scene(); I.background = new THREE.Color(0x1d130c);
  I.add(new THREE.HemisphereLight(0xfff0dc, 0x8a6048, 1.35));
  { const l = new THREE.PointLight(0xffd9a0, 4.8, 9, 1.6); l.position.set(0, 2.15, -0.1); I.add(l); const d = new THREE.DirectionalLight(0xffe6c0, 0.5); d.position.set(1, 3, 2); I.add(d); }
  const ovenLight = new THREE.PointLight(0xff7a30, 2.5, 4, 1.8); ovenLight.position.set(-0.9, 1.2, -1.9); I.add(ovenLight);
  const K = {};   // Teile innen, nach dem Aufbau
  let built = null, ready = false;
  function ensureInterior() { return built ||= (async () => {
    try { await loadModels(['backstube', 'cookies'].filter((n) => !hasModel(n))); } catch { /* Rückfall unten */ }
    buildInterior();
    try { await Promise.race([compile(I), new Promise((r) => setTimeout(r, 4000))]); } catch { /* dann eben beim ersten Bild */ }
    ready = true;
  })(); }
  function fallbackRoom() {
    const g = new THREE.Group(), lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o }), add = (p, geo, mat, x, y, z, name) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (name) o.name = name; p.add(o); return o; };
    add(g, new THREE.BoxGeometry(7, 3, 6), lam(0xd9b48a, { side: THREE.BackSide }), 0, 1.5, 0, 'room');
    add(g, new THREE.BoxGeometry(1.9, 0.9, 0.9), lam(0x8a5a32), 0, 0.45, -0.1, 'worktable');
    add(g, new THREE.BoxGeometry(0.8, 0.85, 1.56), lam(0x8a5a32), 2.95, 0.425, -0.2, 'decotable');
    const oven = new THREE.Group(); oven.name = 'oven'; oven.position.set(-0.9, 0, -2.55); g.add(oven); add(oven, new THREE.BoxGeometry(1.86, 3, 1.0), lam(0xb06a4a), 0, 1.5, 0);
    const od = new THREE.Group(); od.name = 'ovenDoor'; od.position.set(-0.44, 0.905, 0.505); oven.add(od); add(od, new THREE.BoxGeometry(0.87, 0.58, 0.06), lam(0x3a3a40), 0.435, 0.29, 0.03);
    add(oven, new THREE.BoxGeometry(0.8, 0.6, 0.1), new THREE.MeshBasicMaterial({ color: 0xff7a30, name: 'ovenglow' }), 0, 1.2, -0.2, 'ovenGlow').material.name = 'ovenglow';
    for (const [n, x, y, z, p] of [['ovenSlot', 0, 0.9, 0.18, oven], ['tableTop', 0, 0.9, -0.1, g], ['decoTop', 2.95, 0.85, -0.2, g], ['spawn', 0, 0, 1.9, g], ['exitAnchor', 0, 0, 2.45, g]]) { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); p.add(o); }
    const ex = new THREE.Group(); ex.name = 'exitDoor'; ex.position.set(-0.5, 0, 2.95); g.add(ex); add(ex, new THREE.BoxGeometry(1, 2.1, 0.08), lam(0x6a3a1e), 0.5, 1.05, -0.04);
    return g;
  }
  function fallbackCookies() {
    const g = new THREE.Group(), dough = new THREE.MeshLambertMaterial({ color: 0xd6a35a, name: 'dough' }), icing = new THREE.MeshLambertMaterial({ color: 0xf7f2e6, name: 'icing' }), metal = new THREE.MeshLambertMaterial({ color: 0xc8ccd4 }), wood = new THREE.MeshLambertMaterial({ color: 0xb07a44 });
    const add = (name, geo, mat) => { const o = new THREE.Mesh(geo, mat); o.name = name; g.add(o); return o; }, cyl = (r, h, y = h / 2, n = 18) => new THREE.CylinderGeometry(r, r, h, n).translate(0, y, 0);
    for (const s of SHAPES) { add('cookie_' + s, cyl(0.085, 0.016), dough); add('cutter_' + s, cyl(0.088, 0.04), metal); add('icing_' + s, cyl(0.075, 0.006, 0.018), icing); add('sprinkles_' + s, cyl(0.06, 0.004, 0.022), new THREE.MeshLambertMaterial({ color: 0xff7ab0 })); }
    add('pearl', new THREE.SphereGeometry(0.007, 8, 6).translate(0, 0.006, 0), new THREE.MeshLambertMaterial({ color: 0xdfe4f0, name: 'pearl' })); add('hazelnut', new THREE.SphereGeometry(0.01, 8, 6).translate(0, 0.01, 0), wood);
    add('tray', new THREE.BoxGeometry(0.68, 0.012, 0.46).translate(0, 0.006, 0), metal); add('rollingPin', new THREE.CylinderGeometry(0.035, 0.035, 0.57, 14).rotateZ(Math.PI / 2), wood);
    add('doughBall', new THREE.SphereGeometry(0.12, 16, 12).translate(0, 0.07, 0), dough); add('doughSheet', new THREE.BoxGeometry(0.755, 0.016, 0.55).translate(0, 0.008, 0), dough); add('giftBag', new THREE.BoxGeometry(0.18, 0.23, 0.13).translate(0, 0.115, 0), new THREE.MeshLambertMaterial({ color: 0xc4262e }));
    for (const [n, c] of [['icingWhite', 0xf7f2e6], ['icingRed', 0xd8343c], ['icingGreen', 0x3aa35a], ['bowlSprinkles', 0xff7ab0], ['bowlPearls', 0xdfe4f0], ['bowlNuts', 0x8a5a2a]]) add(n, cyl(n.startsWith('bowl') ? 0.07 : 0.04, n.startsWith('bowl') ? 0.05 : 0.17), new THREE.MeshLambertMaterial({ color: c }));
    add('flour', new THREE.CircleGeometry(0.25, 20).rotateX(-Math.PI / 2).translate(0, 0.002, 0), new THREE.MeshLambertMaterial({ color: 0xf4f1ea }));
    return g;
  }
  let T = null;   // Vorlage mit allen Plätzchen-Teilen
  const tpl = (n) => { const o = T.getObjectByName(n).clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); return o; };
  const mats = {};
  function buildInterior() {
    const room = hasModel('backstube') ? instance('backstube') : fallbackRoom(); I.add(room);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a30).multiplyScalar(1.2) }); mats.glow = glow;
    room.traverse((o) => { if (!o.isMesh) return; const n = o.material.name;   // Nachtblick durchs Fenster und Ofenglut: unbeleuchtet
      if (n === 'nightview') o.material = new THREE.MeshBasicMaterial({ color: o.material.color, vertexColors: !!o.geometry.attributes.color });
      else if (n === 'ovenglow') o.material = glow; });
    for (const n of ['ovenDoor', 'ovenSlot', 'tableTop', 'decoTop', 'exitDoor', 'spawn', 'exitAnchor']) K[n] = room.getObjectByName(n);
    room.updateMatrixWorld(true);
    T = hasModel('cookies') ? instance('cookies') : fallbackCookies(); T.updateMatrixWorld(true);
    const findMat = (n) => { let m = null; T.traverse((o) => { if (o.isMesh && o.material.name === n) m ||= o.material; }); return m || new THREE.MeshLambertMaterial({ color: 0xffffff }); };
    mats.raw = findMat('dough').clone(); mats.raw.color.copy(RAW); mats.bake = mats.raw.clone();
    mats.icing = ICING.map(([, , c]) => { const m = findMat('icing').clone(); m.color.set(c); return m; });
    const top = K.tableTop.getWorldPosition(new THREE.Vector3()), dtop = K.decoTop.getWorldPosition(new THREE.Vector3());
    K.top = top; K.dtop = dtop; K.slot = K.ovenSlot.getWorldPosition(new THREE.Vector3());
    const put = (n, x, y, z, ry = 0) => { const o = tpl(n); o.position.set(x, y, z); o.rotation.y = ry; I.add(o); return o; };
    // Arbeitstisch: Mehl, Teigkugel/-platte, Nudelholz, Ausstecher, Blech
    put('flour', top.x + SHEET[0], top.y + 0.001, top.z + SHEET[1]);
    K.ball = put('doughBall', top.x + SHEET[0], top.y, top.z + SHEET[1]); K.ball.traverse((o) => { if (o.isMesh) o.material = mats.raw; });
    K.sheet = put('doughSheet', top.x + SHEET[0], top.y + 0.002, top.z + SHEET[1]); K.sheet.traverse((o) => { if (o.isMesh) o.material = mats.raw; });
    K.pin = put('rollingPin', top.x + 0.52, top.y + 0.04, top.z - 0.4); K.pinRest = K.pin.position.clone();
    K.cutters = {}; SHAPES.forEach((s, i) => { const c = put('cutter_' + s, top.x - 0.78 + i * 0.2, top.y, top.z - 0.33); c.userData.rest = c.position.clone(); K.cutters[s] = c; });
    K.tray = new THREE.Group(); K.tray.add(tpl('tray')); I.add(K.tray); K.trayHome = new THREE.Vector3(top.x + TRAY0[0], top.y, top.z + TRAY0[1]);
    put('whisk', top.x + 0.3, top.y, top.z - 0.17, 0.15);
    // Verziertisch: Gussflaschen, Schälchen, Geschenkbeutel
    ['icingWhite', 'icingRed', 'icingGreen'].forEach((n, i) => put(n, dtop.x - 0.22 + i * 0.13, dtop.y, dtop.z - 0.62));
    ['bowlSprinkles', 'bowlPearls', 'bowlNuts'].forEach((n, i) => put(n, dtop.x - 0.24 + i * 0.16, dtop.y, dtop.z + 0.42));
    K.bag = put('giftBag', dtop.x + 0.24, dtop.y, dtop.z + 0.6, -Math.PI / 2);
    // Auswahlpfeil über dem Plätzchen, das gerade verziert wird; Rauch aus dem Ofen, wenn es anbrennt
    { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#ffd25a'; g.strokeStyle = '#5a3200'; g.lineWidth = 5; g.beginPath(); g.moveTo(10, 14); g.lineTo(54, 14); g.lineTo(32, 54); g.closePath(); g.fill(); g.stroke();
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; K.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); K.mark.scale.set(0.06, 0.06, 1); K.mark.renderOrder = 5; K.mark.visible = false; I.add(K.mark); }
    K.fumes = []; for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0x55504c, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; s.userData.life = 0; I.add(s); K.fumes.push(s); }
    K.cookies = []; restore();
  }
  // Plätzchen: Teig, Guss (umgefärbt), Streusel, Perlen/Nüsse
  function makeCookie(s) {
    const g = new THREE.Group(), body = tpl('cookie_' + s), ic = tpl('icing_' + s), sp = tpl('sprinkles_' + s), dots = new THREE.Group();
    body.traverse((o) => { if (o.isMesh) o.material = mats.raw; }); ic.visible = sp.visible = false; g.add(body, ic, sp, dots); g.userData = { s, body, ic, sp, dots }; I.add(g); return g;
  }
  function decorate(c, d) {
    const u = c.userData; u.ic.visible = d.c >= 0; if (d.c >= 0) u.ic.traverse((o) => { if (o.isMesh) o.material = mats.icing[d.c]; });
    u.sp.visible = d.t === 0; u.dots.clear();
    if (d.t > 0) for (const [x, z] of DOTS.slice(0, d.t === 1 ? 6 : 4)) { const o = tpl(d.t === 1 ? 'pearl' : 'hazelnut'); o.position.set(x, d.c >= 0 ? 0.02 : 0.016, z); o.rotation.y = x * 40; u.dots.add(o); }
  }
  const sheetPos = (i, out) => out.set(K.top.x + SHEET[0] + SHEET_SLOTS[i][0], K.top.y + 0.008, K.top.z + SHEET[1] + SHEET_SLOTS[i][1]);
  // Zustand aus dem Speicher sichtbar machen (ohne Animation)
  function restore() {
    for (const c of K.cookies) c.removeFromParent(); K.cookies = []; anims.length = 0;
    const st = S.stage; doughColor(st === 'bake' || st === 'deco' ? S.p : 0, mats.bake.color);
    K.ball.visible = st === 'roll'; K.sheet.visible = st === 'roll' ? S.roll > 0.02 : st === 'cut'; dough();
    K.pin.position.copy(K.pinRest); K.pin.rotation.set(0, 0, 0); pinPh = -Math.PI / 2; pinPrev = -0.2; if (st === 'roll') placePin(-0.2); for (const s of SHAPES) K.cutters[s].position.copy(K.cutters[s].userData.rest);
    K.tray.position.copy(K.trayHome); K.tray.rotation.set(0, 0, 0);
    if (st === 'bake') K.tray.position.copy(K.slot); else if (st === 'deco') { K.tray.position.copy(K.dtop); K.tray.rotation.y = -Math.PI / 2; }
    K.ovenDoor.rotation.y = st === 'bake' ? 0 : -1.7;
    for (const cu of S.cuts) {
      const c = makeCookie(cu.s); K.cookies.push(c);
      if (st === 'cut') sheetPos(cu.i, c.position);
      else { K.tray.add(c); c.position.set(TRAY_SLOTS[cu.i][0], 0.012, TRAY_SLOTS[cu.i][1]); c.userData.body.traverse((o) => { if (o.isMesh) o.material = mats.bake; }); }
    }
    if (st === 'deco') S.cuts.forEach((cu, k) => { const d = S.deco[k]; if (d?.done) decorate(K.cookies[k], d); });
    sel = Math.max(0, S.deco.findIndex((d) => !d?.done)); if (st === 'deco' && S.deco.length && S.deco.every((d) => d?.done)) sel = 0;
  }
  function placePin(z) {   // Nudelholz auf dem Teig: über der Kugel höher
    const b = K.ball, r = 0.13 * b.scale.x, hb = b.visible ? 0.14 * b.scale.y * Math.max(0, 1 - (z / r) ** 2) : 0;
    K.pin.position.set(K.top.x + SHEET[0], K.top.y + 0.04 + Math.max(0.018 * S.roll, hb), K.top.z + SHEET[1] + z); K.pin.rotation.x = -z / 0.04;
  }
  function dough() { if (!K.ball) return; const q = S.roll; K.ball.scale.set(1 - 0.45 * q, Math.max(0.12, 1 - 0.9 * q), 1 - 0.45 * q); const k = 0.3 + 0.7 * q; K.sheet.scale.set(k, 1, k); }

  // ---------- kleine Animationen (laufen nacheinander) ----------
  const anims = [];
  const anim = (dur, fn, done) => anims.push({ t: 0, dur, fn, done });
  const busy = () => anims.length > 0;
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
  function hop(o, to, dur, h = 0.12, done) { let from = null; anim(dur, (k) => { from ||= o.position.clone(); const e = ease(k); o.position.lerpVectors(from, to, e); o.position.y += Math.sin(Math.PI * k) * h; }, done); }   // Start erst beim Loslaufen merken (Animationen laufen nacheinander)

  // ---------- Stationen ----------
  let st = null, sel = 0, icingSel = 0, topSel = 0, cam = null, kick = 0, pinPh = -Math.PI / 2, pinPrev = -0.2, rollDir = 0, drag = null, cutQ = [], poses = {};
  const P = { x: 0, z: 1.9, bob: 0, stride: 0, vx: 0, vz: 0 };
  const lookQ = (pos, look) => { const m = new THREE.Matrix4().lookAt(_a.set(...pos), _b.set(...look), _c.set(0, 1, 0)); return new THREE.Quaternion().setFromRotationMatrix(m); };
  function stationPose(n) {   // im Hochformat etwas zurück und höher, damit der ganze Tisch ins Bild passt
    const key = n + camera.aspect.toFixed(3) + innerHeight; if (poses[key]) return poses[key];
    const s = STATIONS[n], back = camera.aspect < 1 ? clamp(0.9 / Math.max(0.42, camera.aspect) - 0.9, 0, 1.2) * 0.42 : 0;
    const pos = [...s.pos], fx = s.look[0] - s.pos[0], fz = s.look[2] - s.pos[2], L = Math.hypot(fx, fz); pos[0] -= fx / L * back; pos[2] -= fz / L * back; pos[1] += back * 0.55;
    const look = [...s.look]; if (camera.aspect > 1 && innerHeight < 560) look[1] += 0.26;   // Handy quer: höher zielen, damit der Tisch unter der Anzeige liegt
    return (poses[key] = { pos: new THREE.Vector3(...pos), q: lookQ(pos, look) });
  }
  function eyePose() { const e = new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'); return { pos: new THREE.Vector3(P.x, EYE, P.z), q: new THREE.Quaternion().setFromEuler(e) }; }
  function tweenCam(to, dur, after) { cam = { t: 0, dur, p0: camera.position.clone(), q0: camera.quaternion.clone(), to, after }; }
  function enterStation(n) {
    if (st || !S.inside) return false; st = n; drag = null; const s = STATIONS[n]; P.x = s.x; P.z = s.z; P.vx = P.vz = 0; player.yaw = s.yaw; player.pitch = -0.2;
    document.exitPointerLock?.(); document.body.classList.add('bk-station'); tweenCam(stationPose(n), 0.55); paint(true); return true;
  }
  function leaveStation() {
    if (!st) return false; const s = STATIONS[st]; st = null; drag = null; P.x = s.x; P.z = s.z; player.yaw = s.yaw; player.pitch = -0.2;
    document.body.classList.remove('bk-station'); K.mark && (K.mark.visible = false); tweenCam(eyePose(), 0.45); paint(true); return true;
  }
  const hint = (t) => onThing?.('bake-hint', t);
  const HINTS = { roll: 'Zuerst den Teig am Arbeitstisch ausrollen. 🪵', cut: 'Am Arbeitstisch warten die Ausstecher. ✂️', tray: 'Das Blech steht auf dem Arbeitstisch – ab damit in den Ofen! 🔥', bake: 'Der Ofen backt gerade – schau nach, ob die Plätzchen schon goldbraun sind! 🔥', deco: 'Die Plätzchen warten auf dem Verziertisch rechts. 🎨' };
  // Was E an welcher Stelle tut (Beschriftung + Aktion)
  const acts = {
    exit: { label: '🚪 Backstube verlassen', action: () => exit() },
    table: () => S.stage === 'roll' ? { label: '🪵 Teig ausrollen', action: () => enterStation('table') } : S.stage === 'cut' ? { label: '✂️ Plätzchen ausstechen', action: () => enterStation('table') } : { label: '🪵 Arbeitstisch', action: () => hint(HINTS[S.stage]) },
    oven: () => S.stage === 'tray' ? { label: '🔥 Blech in den Ofen schieben', action: () => ovenIn() } : S.stage === 'bake' ? { label: '🔥 Zum Ofen', action: () => enterStation('oven') } : { label: '🔥 Backofen', action: () => hint(S.stage === 'deco' ? HINTS.deco : 'Der Ofen ist heiß – aber erst brauchst du ein Blech mit Plätzchen. 🍪') },
    deco: () => S.stage === 'deco' ? { label: '🎨 Plätzchen verzieren', action: () => enterStation('deco') } : { label: '🎨 Verziertisch', action: () => hint('Hier wird verziert – sobald die Plätzchen gebacken sind. ' + HINTS[S.stage]) },
    inTable: () => S.stage === 'roll' ? { label: touch ? '🪵 Ausrollen (gedrückt halten)' : '🪵 Ausrollen (E halten)', action: () => { kick = Math.max(kick, 0.4); } }
      : S.stage === 'cut' ? (S.cuts.length < MAX ? { label: '✂️ Ausstechen (' + S.cuts.length + '/' + MAX + ')', action: () => cut() } : { label: '🍪 Aufs Blech legen', action: () => toTray() }) : null,
    inOven: () => S.stage === 'bake' ? { label: '🧤 Blech herausnehmen', action: () => ovenOut() } : null,
    inDeco: () => S.stage !== 'deco' ? null : S.deco.every((d) => d?.done) ? { label: '🎁 Einpacken', action: () => pack() } : { label: '🎨 Verzieren (' + (sel + 1) + '/' + S.cuts.length + ')', action: () => applyDeco() },
  };
  let prompt = null;
  function setP(a) { if (a?.label === prompt?.label && a?.action === prompt?.action) return; prompt = a; setPrompt(a); }
  const sticky = {};   // gleiche Objekte, damit der Knopf nicht jedes Bild neu gesetzt wird
  const keep = (a) => { if (!a) return null; const k = a.label; const o = sticky[k] ||= { label: k, action: null }; o.action = a.action; return o; };
  function nearStation() {
    const { x, z } = P;
    const a = pickLooked({ x, z, yaw: player.yaw, pitch: player.pitch }, [   // in Reichweite und angeschaut
      [z > 1.9 && Math.abs(x) < 1.2 && (() => acts.exit), 0, 3.0, 0.9],
      [Math.hypot(x, z - K.top.z) < 1.75 && acts.table, K.top.x, K.top.z, 0.9],
      [Math.hypot(x + 0.9, z + 1.35) < 1.2 && acts.oven, K.slot.x, K.slot.z, 0.8],
      [x > 1.1 && z > -1.4 && z < 1.1 && acts.deco, K.dtop.x, K.dtop.z, 0.8],
    ]);
    return a ? a() : null;
  }

  // Ausrollen (gehalten: Nudelholz rollt hin und her; ziehen geht auch)
  function rollStep(dt) {
    if (S.stage !== 'roll' || st !== 'table') return;
    let z = pinPrev;
    if (drag) z = drag.z;
    else if (held() || kick > 0) { kick = Math.max(0, kick - dt); pinPh += dt * 4.2; z = Math.sin(pinPh) * 0.2; }
    else return;
    const d = Math.abs(z - pinPrev), dir = Math.sign(z - pinPrev); if (dir && dir !== rollDir) { rollDir = dir; audio?.roll?.(); }
    pinPrev = z; S.roll = Math.min(1, S.roll + d / ROLL_LEN); K.sheet.visible = S.roll > 0.02; dough(); placePin(z); saveT += dt;
    if (S.roll >= 1) { S.stage = 'cut'; S.roll = 1; drag = null; K.ball.visible = false; save(); hop(K.pin, K.pinRest, 0.4, 0.06, () => K.pin.rotation.set(0, 0, 0)); audio?.pop?.(); paint(true); onThing?.('bake-step', 'cut'); }
  }
  function cut(slot) {
    if (S.stage !== 'cut' || st !== 'table' || S.cuts.length >= MAX) return;
    if (busy()) { if (cutQ.length < MAX - S.cuts.length) cutQ.push(slot); return; }   // schnelles Drücken: der Reihe nach
    const used = new Set(S.cuts.map((c) => c.i)); let i = slot !== undefined && !used.has(slot) ? slot : [...Array(MAX).keys()].find((k) => !used.has(k)); if (i === undefined) return;
    const s = S.shape, ct = K.cutters[s], rest = ct.userData.rest, at = sheetPos(i, new THREE.Vector3()); S.cuts.push({ s, i }); save(); paint(true);
    const c = makeCookie(s); c.position.copy(at); c.visible = false; K.cookies.push(c);
    const up = at.clone(), low = K.top.y + 0.001; up.y += 0.14;
    hop(ct, up, 0.22, 0.08); anim(0.1, (k) => { ct.position.y = up.y + (low - up.y) * ease(k); }, () => { c.visible = true; audio?.cut?.(); });
    anim(0.1, (k) => { ct.position.y = low + (up.y - low) * ease(k); }); hop(ct, rest, 0.22, 0.05, () => { if (cutQ.length) cut(cutQ.shift()); });
  }
  function toTray() {
    if (S.stage !== 'cut' || !S.cuts.length || busy()) return;
    cutQ.length = 0; S.stage = 'tray'; S.deco = []; save(); paint(true);
    K.tray.updateMatrixWorld(true); K.cookies.forEach((c, k) => { const i = S.cuts[k].i; c.userData.body.traverse((o) => { if (o.isMesh) o.material = mats.bake; }); const to = K.tray.localToWorld(new THREE.Vector3(TRAY_SLOTS[i][0], 0.012, TRAY_SLOTS[i][1])); hop(c, to, 0.22, 0.1, () => K.tray.attach(c)); });
    anim(0.2, (k) => { K.sheet.scale.setScalar(1 - k * 0.999); }, () => { K.sheet.visible = false; K.sheet.scale.set(1, 1, 1); audio?.pop?.(); leaveStation(); onThing?.('bake-step', 'tray'); });
  }
  function ovenIn() {
    if (S.stage !== 'tray' || busy() || !enterStation('oven')) return;
    const front = new THREE.Vector3(K.slot.x, K.slot.y, K.slot.z + 0.75);
    hop(K.tray, front, 0.7, 0.25); hop(K.tray, K.slot.clone(), 0.45, 0);
    anim(0.45, (k) => { K.ovenDoor.rotation.y = -1.7 * (1 - ease(k)); }, () => { S.stage = 'bake'; S.p = 0; save(); audio?.door?.(); paint(true); onThing?.('bake-step', 'bake'); });
  }
  function ovenOut() {
    if (S.stage !== 'bake' || busy()) return;
    S.grade = gradeOf(S.p); S.stage = 'deco'; S.deco = S.cuts.map(() => ({ c: -1, t: -1, done: false })); sel = 0; save(); paint(true); audio?.door?.();
    const front = new THREE.Vector3(K.slot.x, K.slot.y, K.slot.z + 0.75), to = K.dtop.clone(), g = S.grade;
    anim(0.35, (k) => { K.ovenDoor.rotation.y = -1.7 * ease(k); }); hop(K.tray, front, 0.45, 0);
    anim(0.9, (k) => { const e = ease(k); K.tray.position.lerpVectors(front, to, e); K.tray.position.y += Math.sin(Math.PI * k) * 0.3; K.tray.rotation.y = -Math.PI / 2 * e; }, () => { leaveStation(); });
    onThing?.('bake-out', { grade: g, n: S.cuts.length, p: S.p });
  }
  function applyDeco() {
    if (S.stage !== 'deco' || st !== 'deco' || busy() || !K.cookies[sel]) return;
    const d = S.deco[sel] = { c: icingSel, t: topSel, done: true }; decorate(K.cookies[sel], d); audio?.pop?.(); save();
    const c = K.cookies[sel]; anim(0.25, (k) => { c.scale.setScalar(1 + Math.sin(Math.PI * k) * 0.25); });
    const next = S.deco.findIndex((x, k) => k > sel && !x.done), first = S.deco.findIndex((x) => !x.done); sel = next >= 0 ? next : first >= 0 ? first : sel; paint(true);
    if (S.deco.every((x) => x.done)) onThing?.('bake-step', 'pack');
  }
  function pack() {
    if (S.stage !== 'deco' || busy()) return;
    const add = S.cuts.map((cu, k) => ({ s: cu.s, g: S.grade || 'golden', d: S.deco[k]?.done && (S.deco[k].c >= 0 || S.deco[k].t >= 0) ? 1 : 0 })), n = add.length, g = S.grade;
    S.bag.push(...add); S.batches++; S.stage = 'roll'; S.roll = 0; S.cuts = []; S.deco = []; S.p = 0; S.grade = null; save(); paintBag(); K.mark.visible = false;
    const bagTop = K.bag.position.clone(); bagTop.y += 0.2;
    K.cookies.forEach((c) => { I.attach(c); hop(c, bagTop, 0.3, 0.15, () => { c.visible = false; audio?.rustle?.(); }); });
    anim(0.4, (k) => { K.bag.scale.setScalar(1 + Math.sin(Math.PI * k) * 0.25); }, () => { restore(); leaveStation(); paint(true); onThing?.('bake-packed', { n, bag: S.bag.length, grade: g, batches: S.batches }); });
    paint(true);
  }

  // ---------- Anzeige (Schritt, Hinweis, Auswahl, Balken) ----------
  const $ = (id) => document.getElementById(id);
  const hud = $('bk-hud'), elTitle = $('bk-title'), elStatus = $('bk-status'), elChoices = $('bk-choices'), bar = $('bk-bar'), barFill = bar?.querySelector('i'), fadeEl = $('bk-fade'), fadeTxt = fadeEl?.querySelector('span');
  const exitBtn = $('bk-exit'); exitBtn?.addEventListener('click', () => leaveStation());
  let choiceKey = '', shown = {};
  const put = (el, k, v) => { if (el && shown[k] !== v) { el.textContent = v; shown[k] = v; } };
  elChoices?.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const [k, v] = b.dataset.k.split(':');
    if (k === 'shape') { S.shape = v; save(); for (const s of SHAPES) K.cutters[s].position.copy(K.cutters[s].userData.rest); }
    else if (k === 'icing') icingSel = +v; else if (k === 'top') topSel = +v;
    else if (k === 'tray') toTray(); else if (k === 'pack') pack(); else if (k === 'apply') applyDeco();
    else if (k === 'sel') { const n = S.cuts.length; sel = (sel + (+v) + n) % n; }
    paint(true); b.blur?.();
  });
  function paint(force) {
    if (!hud) return;
    if (!S.inside) { hud.hidden = true; return; }
    hud.hidden = false; const stg = S.stage, n = S.cuts.length;
    const STEP = { roll: '1/5 Teig ausrollen', cut: '2/5 Ausstechen', tray: '3/5 Ab in den Ofen', bake: '3/5 Backen', deco: S.deco.every((d) => d?.done) ? '5/5 Einpacken' : '4/5 Verzieren' }[stg];
    put(elTitle, 't', '🍪 ' + STEP);
    let s;
    if (!st) s = { roll: 'Geh zum Arbeitstisch in der Mitte.', cut: 'Am Arbeitstisch geht es weiter.', tray: 'Trag das Blech zum Ofen (links hinten).', bake: S.p >= GOLD1 ? '💨 Es riecht angebrannt – schnell zum Ofen!' : 'Im Ofen backen die Plätzchen. Nicht vergessen!', deco: 'Rechts am Verziertisch verzieren.' }[stg] + (S.bag.length ? ' · 🎁 ' + S.bag.length + ' im Beutel' : '');
    else if (st === 'table') s = stg === 'roll' ? (touch ? 'Knopf gedrückt halten oder das Nudelholz ziehen.' : 'E halten oder das Nudelholz mit der Maus ziehen.') : stg === 'cut' ? (n < MAX ? 'Form wählen, dann ' + (touch ? 'Knopf drücken oder auf den Teig tippen' : 'E drücken oder auf den Teig klicken') + ' (' + n + '/' + MAX + ').' : 'Alle ausgestochen – ab aufs Blech!') : 'Fertig hier.';
    else if (st === 'oven') s = stg === 'bake' ? (S.p < GOLD0 ? 'Warten … im goldenen Bereich herausnehmen!' : S.p < GOLD1 ? '✨ Goldbraun! Jetzt herausnehmen!' : S.p < BLACK ? '💨 Es riecht angebrannt!' : '🔥 Verkohlt … raus damit!') : 'Das Blech kommt …';
    else s = stg === 'deco' ? (S.deco.every((d) => d?.done) ? 'Alles verziert – ab in den Geschenkbeutel!' : 'Guss und Deko wählen, ' + (touch ? 'Knopf' : 'E') + ' = verzieren. Plätzchen antippen = auswählen.') : '';
    put(elStatus, 's', s);
    // Auswahlknöpfe
    let key = '', html = '';
    const btn = (k, label, on, title) => '<button data-k="' + k + '"' + (on ? ' class="on"' : '') + (title ? ' title="' + title + '" aria-label="' + title + '"' : '') + '>' + label + '</button>';
    if (st === 'table' && stg === 'cut') { key = 'cut' + S.shape + (n > 0) + (n >= MAX); html = '<div>' + SHAPES.map((sh) => btn('shape:' + sh, SHAPE_UI[sh][0] + '<span class="l"> ' + SHAPE_UI[sh][1] + '</span>', sh === S.shape, SHAPE_UI[sh][1])).join('') + '</div>' + (n ? '<div>' + btn('tray:1', '➡️<span class="l"> Aufs Blech</span>', false, 'Aufs Blech') + '</div>' : ''); }
    else if (st === 'deco' && stg === 'deco') { key = 'deco' + icingSel + topSel + S.deco.every((d) => d?.done);
      html = '<div><b>Guss</b>' + ICING.map(([e, t], i) => btn('icing:' + i, e, icingSel === i, t)).join('') + btn('icing:-1', '✖', icingSel === -1, 'kein Guss') + '</div>'
        + '<div><b>Deko</b>' + TOPS.map(([e, t], i) => btn('top:' + i, e, topSel === i, t)).join('') + btn('top:-1', '✖', topSel === -1, 'keine Deko') + '</div>'
        + '<div>' + btn('sel:-1', '◀', false, 'vorheriges Plätzchen') + btn('apply:1', '🎨<span class="l"> Verzieren</span>', false, 'Verzieren') + btn('sel:1', '▶', false, 'nächstes Plätzchen') + btn('pack:1', '🎁<span class="l"> Einpacken</span>', false, 'Einpacken') + '</div>'; }
    if (key !== choiceKey) { choiceKey = key; if (elChoices) { elChoices.innerHTML = html; elChoices.hidden = !html; } }
    // Balken: Ausrollen bzw. Bräunung mit goldenem Bereich
    const showBar = (st === 'table' && stg === 'roll') || (st === 'oven' && stg === 'bake');
    if (bar) { bar.hidden = !showBar; bar.classList.toggle('oven', stg === 'bake');
      if (showBar && barFill) { const v = stg === 'bake' ? Math.min(1, S.p / BLACK) : S.roll; barFill.style.width = (v * 100).toFixed(1) + '%'; barFill.style.background = stg === 'bake' ? '#' + mats.bake.color.getHexString(THREE.SRGBColorSpace) : ''; } }
    if (exitBtn) exitBtn.hidden = !st;
  }

  // ---------- Betreten / Verlassen mit kurzer Überblendung ----------
  let fade = null;   // { dir: 1 = abdunkeln, -1 = aufhellen, k, then, wait }
  function enter() {
    if (api.on || locked || !canStart()) return;
    onStart(); api.on = true; setPrompt(null); prompt = null; audio?.door?.();
    fade = { dir: 1, k: 0, then: 'in', wait: 0 }; ensureInterior();
    if (extDoor) extDoor.userData.open = 1;
  }
  function goInside() {
    S.inside = true; st = null; cam = null; drag = null; const sp = K.spawn ? K.spawn.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0, 1.9);
    P.x = sp.x; P.z = sp.z; P.vx = P.vz = 0; player.yaw = 0; player.pitch = -0.12; camera.near = 0.05; camera.updateProjectionMatrix(); eyeCam();
    document.body.classList.add('bakery'); restore(); paint(true); if (extDoor) extDoor.userData.open = 0;
    if (!S.visited) { S.visited = true; onThing?.('bakery-enter', { first: !readVisited(), bag: S.bag.length }); try { localStorage.setItem('bakery-visit', '1'); } catch { /* egal */ } }
  }
  const readVisited = () => { try { return localStorage.getItem('bakery-visit') === '1'; } catch { return false; } };
  function goOutside() {
    if (st) { st = null; document.body.classList.remove('bk-station'); }
    S.inside = false; cam = null; drag = null; anims.length = 0; cutQ.length = 0; if (K.tray) restore();   // halbe Animationen sauber beenden
    player.x = DOOR.x; player.z = DOOR.z; player.yaw = OUT_YAW; player.pitch = -0.05; player.vx = player.vz = 0;
    camera.near = 0.25; camera.updateProjectionMatrix(); document.body.classList.remove('bakery', 'bk-station'); paint(); setPrompt(null); prompt = null; save();
  }
  function exit(quiet = false) {
    if (!api.on) return;
    if (quiet) { if (S.inside) goOutside(); fade = null; api.on = false; if (fadeEl) { fadeEl.style.opacity = 0; fadeEl.hidden = true; } return; }
    if (fade) return; leaveStation(); cam = null; setPrompt(null); prompt = null; audio?.door?.();
    fade = { dir: 1, k: 0, then: 'out', wait: 0 }; if (K.exitDoor) K.exitDoor.userData.open = 1;
  }
  function tickFade(dt) {
    if (!fade) return;
    fade.k = clamp(fade.k + fade.dir * dt / FADE, 0, 1);
    if (fade.dir > 0 && fade.k >= 1) {
      if (fade.then === 'in') { if (ready) { goInside(); fade.dir = -1; } else fade.wait += dt; }
      else { goOutside(); fade.dir = -1; if (K.exitDoor) { K.exitDoor.userData.open = 0; K.exitDoor.rotation.y = 0; } }
    } else if (fade.dir < 0 && fade.k <= 0) { if (fade.then === 'out') api.on = false; fade = null; }
    if (fadeEl) { const o = fade ? fade.k : 0; fadeEl.hidden = !o; fadeEl.style.opacity = o; if (fadeTxt) fadeTxt.hidden = !(fade && fade.wait > 0.25); }
  }

  // ---------- jedes Bild ----------
  const _col = new THREE.Color();
  function walk(dt, kf, ks, run, joy, blocked) {   // aus updateWalk, solange man drinnen ist (oder hineinblendet)
    if (!S.inside) return;
    if (cam) {
      cam.t += dt; const k = Math.min(1, cam.t / cam.dur), e = ease(k); camera.position.lerpVectors(cam.p0, cam.to.pos, e); camera.quaternion.slerpQuaternions(cam.q0, cam.to.q, e);
      if (k >= 1) { const a = cam.after; cam = null; a?.(); } setP(null); return;
    }
    if (fade) { eyeCam(); setP(null); return; }
    if (st) {
      const v = stationPose(st); camera.position.copy(v.pos); camera.quaternion.copy(v.q);
      if (!blocked && (kf || ks)) { leaveStation(); return; }   // Loslaufen verlässt die Station
      setP(keep(st === 'table' ? acts.inTable() : st === 'oven' ? acts.inOven() : acts.inDeco())); return;
    }
    // Gehen im Raum
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    const speed = blocked ? 0 : useKb ? (run ? 3.2 : 2.2) : (len > 0.08 ? 0.7 + Math.min(1, len) * 2.4 : 0);
    const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, ss = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const a = Math.min(1, dt * 10); P.vx += ((-sy * ff + cy * ss) * speed - P.vx) * a; P.vz += ((-cy * ff - sy * ss) * speed - P.vz) * a;
    P.x += P.vx * dt; P.z += P.vz * dt; collideInside();
    const sp = Math.hypot(P.vx, P.vz); P.bob += sp * dt * 1.9; P.stride += sp * dt; if (P.stride > 0.75) { P.stride = 0; audio?.woodStep?.(Math.min(1, sp / 3)); }
    camera.position.set(P.x, EYE + (sp > 0.4 ? Math.sin(P.bob * 2) * 0.025 : 0), P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    setP(blocked ? null : keep(nearStation()));
  }
  function eyeCam() { camera.position.set(P.x, EYE, P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); }
  function collideInside() {
    for (let it = 0; it < 2; it++) {
      P.x = clamp(P.x, -3.5 + R, 3.5 - R); P.z = clamp(P.z, -3 + R, 3 - R);
      for (const [x0, x1, z0, z1] of BOXES) {
        const a0 = x0 - R, a1 = x1 + R, b0 = z0 - R, b1 = z1 + R; if (P.x <= a0 || P.x >= a1 || P.z <= b0 || P.z >= b1) continue;
        const m = Math.min(P.x - a0, a1 - P.x, P.z - b0, b1 - P.z); if (m === P.x - a0) P.x = a0; else if (m === a1 - P.x) P.x = a1; else if (m === P.z - b0) P.z = b0; else P.z = b1;
      }
    }
  }
  let ding = 0, fumeT = 0;
  function update(dt, blocked) {
    tickFade(dt);
    if (!S.inside) {   // draußen: Rauch, Schild, Tür, Geschenk-Knöpfe an den Figuren
      const t = performance.now() / 1000;
      for (const s of smoke) { const ph = (t * 0.17 + s.userData.ph) % 1; s.position.set(-2.26 + ph * 0.6 + Math.sin(t + s.userData.ph * 9) * 0.08, 5.35 + ph * 2.6, -0.32); const sc = 0.35 + ph * 1.1; s.scale.set(sc, sc, 1); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.42; }
      if (sign) sign.rotation.x = Math.sin(t * 1.3) * 0.05;
      if (extDoor) { const o = extDoor.userData.open ? 1.35 : 0; extDoor.rotation.y += (o - extDoor.rotation.y) * Math.min(1, dt * 6); }
      const on = S.bag.length > 0 && !api.on; enterThing.x = api.on ? 1e5 : DOOR.x;
      for (const g of giftThings) { const p = g.f.g.position; g.x = on ? p.x : 1e5; g.z = on ? p.z : 1e5; }
      return;
    }
    if (blocked) return;
    if (K.exitDoor) { const o = K.exitDoor.userData.open ? 1.2 : 0; K.exitDoor.rotation.y += (o - K.exitDoor.rotation.y) * Math.min(1, dt * 6); }
    for (let i = 0; i < api.speed; i++) step(dt);
    if (saveT > 1) save();
    paint();
  }
  function step(dt) {
    // Animationen der Reihe nach
    if (anims.length) { const a = anims[0]; a.t += dt; const k = Math.min(1, a.t / a.dur); a.fn(k); if (k >= 1) { anims.shift(); a.done?.(); } }
    rollStep(dt);
    // Ofen: backen, Farbe, Glut, Hinweise
    const t = performance.now() / 1000;
    if (S.stage === 'bake') {
      const p0 = S.p; S.p = Math.min(2, S.p + dt / BAKE_T); saveT += dt; doughColor(S.p, mats.bake.color);
      if (p0 < GOLD0 && S.p >= GOLD0) { audio?.ding?.(); ding = 1; onThing?.('bake-golden'); }
      if (p0 < GOLD1 && S.p >= GOLD1) { audio?.burn?.(); onThing?.('bake-burning'); }
      if (S.p >= GOLD1) { fumeT -= dt; if (fumeT < 0) { fumeT = S.p >= BLACK ? 0.12 : 0.3; const f = K.fumes.find((s) => !s.visible); if (f) { f.visible = true; f.userData.life = 1; f.position.set(-0.9 + (Math.random() - 0.5) * 0.5, 1.55, -1.98); } } }
    }
    for (const f of K.fumes) if (f.visible) { const l = f.userData.life -= dt * 0.45; f.position.y += dt * 0.35; f.position.z += dt * 0.12; f.scale.setScalar(0.25 + (1 - l) * 0.7); f.material.opacity = Math.max(0, l) * 0.55; if (l <= 0) f.visible = false; }
    ding = Math.max(0, ding - dt * 0.8);
    const baking = S.stage === 'bake', burn = baking && S.p >= GOLD1;
    _col.set(burn ? 0xff4a18 : 0xff7a30).multiplyScalar((baking ? 1.6 : 1.1) + Math.sin(t * 7) * 0.08 + Math.sin(t * 17) * 0.05 + ding * 0.8); mats.glow?.color.copy(_col);
    ovenLight.intensity = (baking ? 3.6 : 2.4) + Math.sin(t * 9) * 0.25 + ding * 2; ovenLight.color.set(burn ? 0xff5a20 : 0xff7a30);
    // Auswahlpfeil beim Verzieren
    if (K.mark) { const c = st === 'deco' && S.stage === 'deco' && !busy() ? K.cookies[sel] : null; K.mark.visible = !!c; if (c) { c.getWorldPosition(K.mark.position); K.mark.position.y += 0.09 + Math.sin(t * 5) * 0.01; } }
    // ausgewählter Ausstecher hebt sich leicht
    if (st === 'table' && S.stage === 'cut' && !busy()) for (const s of SHAPES) { const c = K.cutters[s]; c.position.y = c.userData.rest.y + (s === S.shape ? 0.025 + Math.sin(t * 4) * 0.006 : 0); }
  }

  // Ziehen (Nudelholz) und Antippen (Platz zum Ausstechen, Plätzchen zum Verzieren)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const setRay = (cx, cy) => { const r = canvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  canvas.addEventListener('pointerdown', (e) => { if (S.inside && st === 'table' && S.stage === 'roll' && !cam) { drag = { id: e.pointerId, y: e.clientY, x: e.clientX, z: pinPrev }; } });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return; const dy = e.clientY - drag.y, dx = e.clientX - drag.x; drag.y = e.clientY; drag.x = e.clientX;
    drag.z = clamp(drag.z + (Math.abs(dx) > Math.abs(dy) ? dx : dy) / Math.min(innerWidth, innerHeight) * 0.9, -0.22, 0.22);
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; }; addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  function tap(cx, cy) {   // true = verarbeitet
    if (!S.inside || !st || cam) return !!st;
    camera.updateMatrixWorld(); setRay(cx, cy);
    if (st === 'table' && S.stage === 'cut') { plane.constant = -(K.top.y + 0.01); const p = ray.ray.intersectPlane(plane, _a); if (p) { let best = -1, bd = 0.15; const used = new Set(S.cuts.map((c) => c.i)); for (let i = 0; i < MAX; i++) { if (used.has(i)) continue; const d = sheetPos(i, _b).distanceTo(_c.set(p.x, _b.y, p.z)); if (d < bd) { bd = d; best = i; } } if (best >= 0) cut(best); } return true; }
    if (st === 'deco' && S.stage === 'deco') { const h = ray.intersectObjects(K.cookies, true)[0]; if (h) { const i = K.cookies.findIndex((c) => { let o = h.object; while (o) { if (o === c) return true; o = o.parent; } return false; }); if (i >= 0) { sel = i; paint(true); } } return true; }
    return true;
  }

  const api = {
    get tp() { return { hide: !!st || !!cam }; },   // für die Ansicht von hinten (thirdperson.js)
    addGiftTarget, take,
    on: false, speed: 1, camBox: roomBox(I.uuid, 3.5, 3), inRoom: (x, y, z) => Math.abs(x) < 3.36 && Math.abs(z) < 2.86 && y < 2.72, interior: I, enter, exit, walk, update, collide, tap, place: { x: HX, z: HZ, rot: ROT, door: { ...DOOR }, outYaw: OUT_YAW }, house,
    setLocked: (on) => { locked = !!on; if (locked && api.on) { exit(true); if (extDoor) extDoor.userData.open = 0; } paintBag(); }, get locked() { return locked; },
    get inside() { return !!S.inside; }, station: () => st, escape: () => leaveStation(),
    outsidePose: () => ({ x: DOOR.x, z: DOOR.z, yaw: OUT_YAW, pitch: -0.05 }),
    // Hilfen für automatische Tests
    info: () => ({ on: api.on, inside: !!S.inside, fading: !!fade, station: st, stage: S.stage, roll: S.roll, shape: S.shape, cuts: S.cuts.map((c) => ({ ...c })), p: S.p, grade: S.grade, deco: S.deco.map((d) => ({ ...d })), bag: S.bag.map((c) => ({ ...c })), given: S.given, batches: S.batches, busy: busy(), sel, pos: { x: P.x, z: P.z }, prompt: prompt?.label || null,
      loaded: !!K.tray, models: { room: hasModel('backstube'), cookies: hasModel('cookies'), house: hasModel('bakery') }, ovenDoor: K.ovenDoor ? K.ovenDoor.rotation.y : null, color: mats.bake ? '#' + mats.bake.color.getHexString(THREE.SRGBColorSpace) : null,
      giftThings: giftThings.filter((g) => g.x < 1e4).length, tray: K.tray ? K.tray.position.toArray() : null }),
    act: (k, v) => ({ station: () => enterStation(v), leave: () => leaveStation(), roll: () => { kick = Math.max(kick, v || 0.4); }, cut: () => cut(v), shape: () => { S.shape = v; paint(true); }, tray: () => toTray(), ovenIn: () => ovenIn(), ovenOut: () => ovenOut(),
      icing: () => { icingSel = v; paint(true); }, top: () => { topSel = v; paint(true); }, sel: () => { sel = v; paint(true); }, apply: () => applyDeco(), pack: () => pack(), setP: () => { S.p = v; }, near: () => nearStation()?.label || null })[k]?.(),
    screen: (what, i) => {   // Bildschirmpunkt eines Platzes auf dem Teig ('slot') bzw. eines Plätzchens ('cookie')
      camera.updateMatrixWorld(); const v = what === 'slot' ? sheetPos(i, new THREE.Vector3()) : K.cookies[i]?.getWorldPosition(new THREE.Vector3()); if (!v) return null; v.y += 0.012; v.project(camera);
      const r = canvas.getBoundingClientRect(); return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
    },
    at: (x, z, yaw = 0) => { P.x = x; P.z = z; P.vx = P.vz = 0; player.yaw = yaw; collideInside(); return { x: P.x, z: P.z }; },
    reset: () => { Object.assign(S, fresh(), { inside: S.inside }); save(); paintBag(); if (K.tray) restore(); },
  };
  return api;
}
