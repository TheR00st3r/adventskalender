// Das eigene Blockhaus etwas außerhalb des Dorfes: draußen mit Veranda, Trampelpfad und kleinen Laternen, drinnen (eigene Szene mit warmem Licht,
// das Dorf wird so lange nicht gezeichnet) eine Stube zum Verweilen: Holz nachlegen, aufs Sofa kuscheln, Kakao für zwei kochen, die Katze kraulen,
// die Baumlichter umschalten und eine Schallplatte auflegen. Raumkoordinaten innen: Ursprung Bodenmitte, Eingang +z, Kamin -z.
// Modelle: assets/blender/blockhaus.py (außen), blockstube.py (innen, erst beim ersten Betreten geladen).
// Der Zufallsstrom `rng` der Welt wird hier nie benutzt; Bäume und Felsen auf dem Bauplatz werden nachträglich weggeräumt (env.clearArea).
import * as THREE from 'three';
import { lookScore, pickLooked } from './look.js';
import { loadModels, hasModel, instance } from './models.js';
import { mergeStatic, tierGeo, tierSnow } from './geom.js';
import { SONGS, hz } from './songs.js';

const EYE = 1.62, R = 0.28, FADE = 0.35, SIPS = 5;
// Hindernisse im Raum [x0, x1, z0, z1]: Kamin, Katzenkorb, Holzkorb, Baum mit Geschenken, Bett, Küche, Fensterbank, Regal, Grammophon, Sofa, Tischchen, Garderobe
const BOXES = [[-1.2, 1.2, -3, -2.15], [1.2, 1.98, -2.82, -2.08], [-1.75, -1.15, -3, -2.4], [-3.5, -2.15, -3, -1.45], [2.1, 3.5, -2.98, -0.85], [2.8, 3.5, 0.62, 2.5],
  [-3.5, -3.0, -1.05, 0.45], [-3.5, -3.1, 1.75, 2.82], [-3.45, -2.75, 0.8, 1.5], [-1.36, 1.36, -0.05, 0.88], [-0.52, 0.52, -1.1, -0.54], [0.85, 2.15, 2.62, 3]];
const SEAT = { x: 0, y: 1.23, z: 0.42, stand: [1.72, 0.36] };
const WINDOW_LINES = ['Draußen schneit es leise. Wie gut, hier drinnen zu sein. ❄️', 'Im Dorf brennen alle Lichter. 🏘️', 'Der Mond schaut kurz herein und zieht weiter. 🌙', 'Irgendwo da hinten pfeift der PolarXpress. 🚂'];
const SHELF_LINES = ['📖 Ein Buch mit Eselsohr: „Die schönsten Wintertage sind die, an denen man nirgends hin muss.“', '📖 Ein altes Rezeptheft. Auf der Zimtstern-Seite klebt noch etwas Teig. 🍪', '📖 Ein Fotoalbum mit lauter leeren Seiten – Platz für alles, was noch kommt. 📷', '📖 Ein Atlas. Beim Nordpol hat jemand ein Herz hingemalt. ❤️'];
const CAT_LINES = ['Prrrrr … 🐈', 'Die Katze blinzelt dich lange an. Das heißt: Ich mag dich.', 'Mrrau. Weitermachen, bitte.', 'Sie rollt sich noch ein bisschen runder zusammen. 💤'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const pick = (a) => a[(Math.random() * a.length) | 0];

function readState() {
  const s = { lights: 0, sips: 0, visited: false };
  try { const r = JSON.parse(localStorage.getItem('cabin') || 'null'); if (r && typeof r === 'object') { s.lights = clamp(r.lights | 0, 0, 2); s.sips = clamp(r.sips | 0, 0, SIPS); s.visited = !!r.visited; } } catch { /* egal */ }
  return s;
}

// ---------- Bauplatz: ruhige, ebene Stelle außerhalb des Dorfes (r 44–62), frei von Bahn, Rennstrecke, Teich, Loipe und Rodelhang, mit freiem Weg zum äußeren Ringweg ----------
export function planCabin(env) {
  const dist = (x, z, p) => Math.hypot(p.x - x, p.z - z), road = env.ringR;
  const laneD = (x, z) => { const l = env.sledLane; if (!l) return 99; const t = clamp((x - l.x) * l.ux + (z - l.z) * l.uz, -6, l.L - 38); return Math.hypot(x - l.x - l.ux * t, z - l.z - l.uz * t); };
  function clearance(x, z) {
    let c = env.pondSd(x, z) - 10;
    for (const h of env.houses) c = Math.min(c, Math.hypot(h.x - x, h.z - z) - 11);
    for (const v of env.circles) c = Math.min(c, dist(x, z, v) - v.r - 6);
    for (const [lx, lz] of env.loop) c = Math.min(c, Math.hypot(lx - x, lz - z) - 7.5);
    for (const p of env.spots) c = Math.min(c, dist(x, z, p) - 11);
    return Math.min(c, laneD(x, z) - 10);
  }
  const flat = (x, z) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < 12; i++) for (const r of [2.2, 4.6]) { const h = env.heightAt(x + Math.cos(i / 12 * 6.283) * r, z + Math.sin(i / 12 * 6.283) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); } return { d: hi - lo, y: (lo + hi) / 2 }; };
  function pathFree(a, b) {
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let s = 1.5; s < L - 0.5; s += 0.8) {
      const x = a.x + (b.x - a.x) * s / L, z = a.z + (b.z - a.z) * s / L;
      if (!env.zonesFree(x, z, 1.1) || env.pondSd(x, z) < 2) return false;
      if (env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 3.4) || env.circles.some((v) => v.r < 7 && dist(x, z, v) < v.r + 0.7)) return false;
    }
    return true;
  }
  let best = null;
  for (let pass = 0; pass < 3 && !best; pass++) {   // erst streng, notfalls etwas großzügiger
    const need = [0, -2, -4][pass], bumpy = [0.45, 0.7, 1.1][pass];
    for (let deg = 0; deg < 360; deg += 2) for (let r = 45; r <= 62; r += 1) {
      const a = deg * Math.PI / 180, x = Math.cos(a) * r, z = Math.sin(a) * r, c = clearance(x, z);
      if (c < need || !env.zonesFree(x, z, 7)) continue;
      const f = flat(x, z); if (f.d > bumpy) continue;
      const s = Math.min(c, 4) - f.d * 3 - Math.abs(r - 48) * 0.22; if (best && s <= best.s) continue;
      const rot = Math.atan2(-x, -z), door = { x: x + Math.sin(rot) * 4.1, z: z + Math.cos(rot) * 4.1 };
      let from = null;
      for (const off of [0, 0.07, -0.07, 0.14, -0.14, 0.21, -0.21]) { const p = { x: Math.cos(a + off) * (road + 0.9), z: Math.sin(a + off) * (road + 0.9) }; if (pathFree(p, door)) { from = p; break; } }
      if (from) best = { s, x, z, y: f.y, r, deg, rot, door, from, clear: c, bumps: f.d, pass };
    }
  }
  return best;
}

export function createCabin({ scene, camera, canvas, player, things, playerBlockers, figBlockers, audio, hearts, onThing, setPrompt, canStart, onStart, heightAt, glowTex, softTex, compile, touch, site, clearArea }) {
  const S = readState(); const save = () => { try { localStorage.setItem('cabin', JSON.stringify(S)); } catch { /* egal */ } };
  const { x: HX, z: HZ, rot: ROT } = site, HY = site.y, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const wx = (lx, lz) => ({ x: HX + lx * cR + lz * sR, z: HZ - lx * sR + lz * cR });   // Hauskoordinaten (+z = Veranda zum Dorf) -> Welt
  const DOOR = wx(0, 4.05), OUT_YAW = Math.atan2(-sR, -cR);

  // ---------- Außen ----------
  clearArea(HX, HZ, 8.5); for (const [lx, lz] of [[0, 6], [-4, 5], [4, 5]]) { const p = wx(lx, lz); clearArea(p.x, p.z, 3); }

  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const glowSprite = (color, size, opacity) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(size, size, 1); return s; };
  const house = new THREE.Group(); house.position.set(HX, HY, HZ); house.rotation.y = ROT; scene.add(house);
  const shine = new THREE.MeshBasicMaterial({ color: hot(0xffd98a, 2.0) }), pane = new THREE.MeshBasicMaterial({ color: hot(0xffc46a, 1.45), vertexColors: true });
  let extDoor = null; const smokeAt = new THREE.Vector3(2.92, 5.6, -0.72), signAt = new THREE.Vector3(0, 2.9, 2.222);
  if (hasModel('blockhaus')) {
    const m = instance('blockhaus'); house.add(m); m.updateMatrixWorld(true);
    m.traverse((o) => { if (!o.isMesh) return; if (o.material.name === 'window') o.material = pane; else if (o.material.name === 'shine') o.material = shine; });
    extDoor = m.getObjectByName('door');
    for (const [n, v] of [['smokeAnchor', smokeAt], ['signAnchor', signAt]]) { const o = m.getObjectByName(n); if (o) v.copy(o.position); }
  } else {   // Rückfall ohne Modell: schlichte Hütte
    const add = (g, mat, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); house.add(o); return o; };
    add(new THREE.BoxGeometry(5.4, 2.7, 4.1), lam(0x7c4c2a), 0, 1.35, 0);
    const roof = add(new THREE.CylinderGeometry(0.01, 4.2, 2, 4, 1), lam(0xeef3ff), 0, 3.7, 0.3); roof.rotation.y = Math.PI / 4;
    for (const x of [-1.6, 1.6]) add(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ color: hot(0xffc46a, 1.4) }), x, 1.45, 2.07);
    extDoor = new THREE.Group(); extDoor.position.set(-0.5, 0.2, 2.1); house.add(extDoor); const d = new THREE.Mesh(new THREE.BoxGeometry(1, 1.9, 0.08), lam(0x5a321a)); d.position.set(0.5, 0.95, 0); extDoor.add(d);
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
    gl.rotation.x = -Math.PI / 2; gl.position.set(0, 0.07, 4.3); house.add(gl);
    for (const [x, y, z, s, o] of [[-1.6, 1.45, 2.4, 2.4, 0.28], [1.6, 1.45, 2.4, 2.4, 0.28], [0.78, 1.8, 2.4, 1.7, 0.38], [-2.9, 1.45, -0.6, 2.0, 0.22]]) { const sp = glowSprite(0xffc070, s, o); sp.position.set(x, y, z); house.add(sp); } }
  const smoke = []; for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe0ea, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 9; house.add(s); smoke.push(s); }

  // Vorgarten (den Weg samt Laternen baut ways.js): Lattenzaun, zwei Schneemänner, die zusammengehören, und ein paar Tannen
  const yard = new THREE.Group(); scene.add(yard);
  const wood = lam(0x6a4326), snowM = lam(0xf2f6ff), greenA = lam(0x1f5c3c);
  const put = (g, mat, x, y, z, parent = yard) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); parent.add(o); return o; };
  const local = (lx, lz) => { const p = wx(lx, lz); return { ...p, y: heightAt(p.x, p.z) }; };
  for (const side of [-1, 1]) {   // Lattenzaun links und rechts vom Weg
    const pts = [[side * 1.5, 6.3], [side * 3.2, 6.3], [side * 4.9, 5.9], [side * 5.6, 4.3]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.42);
      for (let j = 0; j <= n; j++) { if (j === 0 && i) continue; const p = local(ax + (bx - ax) * j / n, az + (bz - az) * j / n), post = j === 0 || j === n; put(new THREE.BoxGeometry(post ? 0.13 : 0.075, post ? 0.72 : 0.52, post ? 0.13 : 0.05), wood, p.x, p.y + (post ? 0.36 : 0.28), p.z).rotation.y = ROT - Math.atan2(bz - az, bx - ax); put(new THREE.SphereGeometry(post ? 0.095 : 0.05, 8, 5), snowM, p.x, p.y + (post ? 0.74 : 0.55), p.z).scale.y = 0.6; if (j % 2 === 0) playerBlockers.push({ x: p.x, z: p.z, r: 0.3 }); }
      const a = local(ax, az), b = local(bx, bz), rail = put(new THREE.BoxGeometry(Math.hypot(b.x - a.x, b.z - a.z), 0.06, 0.04), wood, (a.x + b.x) / 2, (a.y + b.y) / 2 + 0.36, (a.z + b.z) / 2); rail.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    }
  }
  const pair = new THREE.Group(); { const p = local(-3.5, 4.9); pair.position.set(p.x, p.y, p.z); pair.rotation.y = ROT + 0.25; yard.add(pair); }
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
  for (const [lx, lz, sc] of [[-6.2, -1.8, 1.25], [6.0, -2.6, 1.05], [-4.6, -4.6, 0.95], [3.4, -5.1, 1.35], [6.5, 2.4, 0.8], [0.2, -5.8, 1.1]]) {
    const p = local(lx, lz), t = new THREE.Group(); t.position.set(p.x, p.y - 0.05, p.z); t.scale.setScalar(sc); yard.add(t);
    put(new THREE.CylinderGeometry(0.16, 0.2, 0.6, 8), wood, 0, 0.3, 0, t);
    [[1.15, 1.2, 0.95], [0.93, 1.1, 1.6], [0.7, 0.95, 2.18], [0.46, 0.85, 2.72]].forEach(([r, h, y]) => { put(tierGeo(r, h, 9), greenA, 0, y, 0, t).rotation.y = y * 4; put(tierSnow(r, h, 9, Math.round(y * 3 + lx) & 1), snowM, 0, y, 0, t).rotation.y = y * 4; });
    playerBlockers.push({ x: p.x, z: p.z, r: 0.75 * sc });
  }
  mergeStatic(yard);
  figBlockers.push({ x: HX, z: HZ, r: 6.5 });
  const enterThing = { x: DOOR.x, z: DOOR.z, see: { x: HX, z: HZ }, w: 2.5, r: 1.8, label: '🏡 Ins Häuschen gehen', action: () => enter() }; things.push(enterThing);
  function collide() {   // draußen: Kasten um Haus, Veranda, Holzstapel und Kamin
    const dx = player.x - HX, dz = player.z - HZ; if (dx * dx + dz * dz > 40) return;
    const lx = dx * cR - dz * sR, lz = dx * sR + dz * cR, x0 = -4.15, x1 = 3.95, z0 = -2.65, z1 = 3.62;
    if (lx <= x0 || lx >= x1 || lz <= z0 || lz >= z1) return;
    const m = Math.min(lx - x0, x1 - lx, lz - z0, z1 - lz); let nx = lx, nz = lz;
    if (m === lx - x0) nx = x0; else if (m === x1 - lx) nx = x1; else if (m === lz - z0) nz = z0; else nz = z1;
    const p = wx(nx, nz); player.x = p.x; player.z = p.z;
  }

  // ---------- Innen: Szene, Licht, Einrichtung (lazy) ----------
  const I = new THREE.Scene(); I.background = new THREE.Color(0x160e09);
  I.add(new THREE.HemisphereLight(0xffeeda, 0x6a4632, 1.05));
  const fireLight = new THREE.PointLight(0xff8a38, 7, 9, 1.5); fireLight.position.set(0, 0.75, -2.05); I.add(fireLight);
  const lampLight = new THREE.PointLight(0xffd6a0, 4.6, 10, 1.5); lampLight.position.set(0, 2.3, -0.45); I.add(lampLight);
  const treeLight = new THREE.PointLight(0xffc880, 1.4, 4, 1.8); treeLight.position.set(-2.3, 1.4, -1.75); I.add(treeLight);
  const stoveLight = new THREE.PointLight(0xffb070, 1.5, 4.5, 1.7); stoveLight.position.set(2.4, 1.6, 1.4); I.add(stoveLight);
  { const d = new THREE.DirectionalLight(0xffe2bd, 0.55); d.position.set(0.8, 2.4, 2.6); I.add(d); const m = new THREE.DirectionalLight(0x8fa8ff, 0.35); m.position.set(-3, 2, 0.5); I.add(m); }
  const K = {};
  let built = null, ready = false;
  function ensureInterior() { return built ||= (async () => {
    try { if (!hasModel('blockstube')) await loadModels(['blockstube']); } catch { /* Rückfall unten */ }
    build();
    try { await Promise.race([compile(I), new Promise((r) => setTimeout(r, 4000))]); } catch { /* dann eben beim ersten Bild */ }
    ready = true;
  })(); }
  function fallbackRoom() {
    const g = new THREE.Group(), add = (geo, mat, x, y, z, name) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (name) o.name = name; g.add(o); return o; };
    add(new THREE.BoxGeometry(7, 3, 6), lam(0xa8744a, { side: THREE.BackSide }), 0, 1.5, 0);
    add(new THREE.BoxGeometry(2.2, 1.4, 0.7), lam(0x7a766e), 0, 0.7, -2.65); add(new THREE.BoxGeometry(2.4, 0.9, 0.85), lam(0x9c3038), 0, 0.45, 0.4);
    add(new THREE.SphereGeometry(0.2, 12, 8), lam(0xdd8f3e), 1.62, 0.2, -2.45, 'cat'); add(new THREE.ConeGeometry(0.6, 2, 12), lam(0x1f5c3c), -2.72, 1.2, -2.22);
    return g;
  }
  let tongues = [], flames = [], flakes = [], steams = [], notes = [], treeMeshes = [], flameTex = null, glowFire = null;
  const canvasTex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  function build() {
    const room = hasModel('blockstube') ? instance('blockstube') : fallbackRoom(); I.add(room); room.updateMatrixWorld(true);
    K.shine = new THREE.MeshBasicMaterial({ color: hot(0xffd98a, 1.9) }); K.ember = new THREE.MeshBasicMaterial({ color: hot(0xff6a20, 1.5) }); K.treeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    room.traverse((o) => { if (!o.isMesh) return; const n = o.material.name;
      if (n === 'nightview') o.material = K.night ||= new THREE.MeshBasicMaterial({ vertexColors: !!o.geometry.attributes.color });
      else if (n === 'ember') o.material = K.ember;
      else if (n === 'shine') o.material = K.shine; });
    for (const n of ['exitDoor', 'cat', 'catHead', 'mugs', 'kettle', 'record', 'treeLights']) K[n] = room.getObjectByName(n);
    const anchor = (n, x, y, z) => { const o = room.getObjectByName(n); return o ? o.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(x, y, z); };
    K.fire = anchor('fireAnchor', 0, 0.27, -2.69); K.mug = anchor('mugAnchor', 0, 0.56, -0.73); K.spout = anchor('kettleAnchor', 2.78, 1.07, 1.17); K.catAt = anchor('catAnchor', 1.62, 0.45, -2.45); K.horn = anchor('hornAnchor', -2.85, 1.28, 1.32); K.spawn = anchor('spawn', 0, 0, 2.0);
    if (K.treeLights) { K.treeLights.traverse((o) => { if (!o.isMesh) return; o.geometry = o.geometry.clone(); o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 3), 3)); o.material = K.treeMat; treeMeshes.push(o); }); paintTree(); }
    // Flammen: weiche, züngelnde Tropfen vor dem Holz
    flameTex = canvasTex(64, 96, (g) => { const gr = g.createRadialGradient(32, 66, 2, 32, 62, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(46, 34, 62, 48, 60, 66); g.bezierCurveTo(58, 86, 44, 95, 32, 95); g.bezierCurveTo(20, 95, 6, 86, 4, 66); g.bezierCurveTo(2, 48, 18, 34, 32, 2); g.fill(); });
    for (let i = 0; i < 18; i++) { const inner = i >= 12; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: inner ? 0xffd060 : 0xff6014, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); s.userData = { x: (Math.random() - 0.5) * (inner ? 0.45 : 0.72), z: (Math.random() - 0.5) * 0.16 + (inner ? 0.05 : 0), ph: Math.random(), sp: 0.8 + Math.random() * 0.9, s: inner ? 0.13 : 0.2 }; I.add(s); flames.push(s); }
    // Grundflammen: deckend gemalt (gelber Kern, orange, rote Spitzen), damit das Feuer auch vor der warmen Wand leuchtet
    const tongueTex = canvasTex(64, 128, (g) => { const shape = (w, h, c0, c1) => { const gr = g.createLinearGradient(0, 124, 0, 124 - h); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.moveTo(32 + w * 0.15, 124 - h); g.bezierCurveTo(32 + w * 0.1, 124 - h * 0.65, 32 + w, 124 - h * 0.42, 32 + w * 0.85, 124 - h * 0.18); g.bezierCurveTo(32 + w * 0.7, 128, 32 - w * 0.7, 128, 32 - w * 0.85, 124 - h * 0.18); g.bezierCurveTo(32 - w, 124 - h * 0.45, 32 - w * 0.15, 124 - h * 0.55, 32 + w * 0.15, 124 - h); g.fill(); }; g.filter = 'blur(2px)'; shape(28, 118, 'rgba(255,120,20,1)', 'rgba(215,40,10,0)'); shape(19, 84, 'rgba(255,190,40,1)', 'rgba(255,110,15,0.25)'); shape(10, 48, 'rgba(255,250,200,1)', 'rgba(255,205,60,0.5)'); });
    tongues = [[-0.3, 0.2, 0.34, 0], [-0.17, 0.27, 0.48, 0.03], [-0.03, 0.31, 0.58, -0.02], [0.13, 0.26, 0.46, 0.04], [0.28, 0.2, 0.36, 0.01]].map(([x, w, h, z], i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tongueTex, color: hot(0xffffff, 1.18), transparent: true, depthWrite: false })); s.center.set(0.5, 0.06); s.position.set(K.fire.x + x, K.fire.y + 0.04, K.fire.z + z); s.userData = { w, h, ph: i * 2.3 }; I.add(s); return s; });
    glowFire = glowSprite(0xff7a28, 2.1, 0.22); glowFire.position.set(K.fire.x, K.fire.y + 0.3, K.fire.z + 0.3); I.add(glowFire);
    for (const [x, y, z, s, o] of [[0, 2.62, -0.55, 1.9, 0.2], [-2.72, 1.5, -2.0, 1.7, 0.13], [-3.25, 1.16, 0.12, 0.6, 0.3], [-0.34, 0.66, -0.88, 0.55, 0.3]]) { const sp = glowSprite(0xffb060, s, o); sp.position.set(x, y, z); I.add(sp); }
    // Schnee vor den beiden Fenstern
    const dot = softTex();
    for (const [axis, wxw, y0, z0, w, h] of [['x', -3.47, 1.57, -0.3, 1.18, 0.9], ['z', 2.985, 1.57, 3, 0.76, 0.7]]) for (let i = 0; i < (axis === 'x' ? 26 : 14); i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); const sc = 0.018 + Math.random() * 0.022; s.scale.set(sc, sc, 1);
      s.userData = { axis, fix: wxw, y0, c: axis === 'x' ? z0 : -1.85, w, h, u: Math.random(), v: Math.random(), sp: 0.06 + Math.random() * 0.09, ph: Math.random() * 6 }; I.add(s); flakes.push(s);
    }
    const puffs = (n, color) => [...Array(n)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / n; I.add(s); return s; });
    steams = puffs(14, 0xf0ece6);
    const noteTex = canvasTex(64, 64, (g) => { g.fillStyle = '#ffe6a0'; g.font = 'bold 50px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 32, 34); });
    notes = [...Array(6)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, opacity: 0, depthWrite: false })); s.scale.set(0.16, 0.16, 1); s.userData.ph = i / 6; I.add(s); return s; });
    if (K.mugs) K.mugs.visible = S.sips > 0;
  }
  const TREE_MODES = [['Warmes Goldlicht', [0xffd98a]], ['Kunterbunt', [0xff5a4a, 0x5ad06a, 0x5a9aff, 0xffd24a, 0xff7ad0]], ['Rot und Weiß', [0xff4a40, 0xfff4e0]]];
  function paintTree() {
    const cols = TREE_MODES[S.lights][1], c = new THREE.Color();
    for (const o of treeMeshes) { const p = o.geometry.attributes.position, a = o.geometry.attributes.color; for (let i = 0; i < p.count; i++) { const h = Math.abs(Math.round(p.getX(i) * 9) * 7 + Math.round(p.getY(i) * 9) * 13 + Math.round(p.getZ(i) * 9) * 3); c.setHex(p.getY(i) > 2.2 ? 0xffd98a : cols[h % cols.length]).multiplyScalar(1.75); a.setXYZ(i, c.r, c.g, c.b); } a.needsUpdate = true; }
    treeLight.color.setHex([0xffc880, 0xc8a0ff, 0xff9a80][S.lights]);
  }

  // ---------- Tun ----------
  let seated = false, boost = 0, brew = 0, catT = 0, song = null, songT = 0, songNo = 0, windowI = 0, shelfI = 0, catI = 0;
  const tell = (t) => onThing?.('cabin-hint', t);
  function addLog() {
    if (boost > 20) return tell('Das Feuer prasselt schon kräftig. 🔥');
    boost = Math.min(30, boost + 18); audio?.log?.(); onThing?.('cabin-fire');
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
  function petCat() { catT = 4; audio?.purr?.(); hearts3(K.catAt || new THREE.Vector3(1.62, 0.5, -2.45)); onThing?.('cabin-cat', pick(CAT_LINES)); }
  const loveFx = []; let loveTex = null;
  function hearts3(at) {
    loveTex ||= canvasTex(64, 64, (g) => { g.font = '44px "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('❤️', 32, 36); });
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: loveTex, transparent: true, depthWrite: false })); s.scale.set(0.12, 0.12, 1); s.position.set(at.x + (Math.random() - 0.5) * 0.35, at.y + i * 0.05, at.z + 0.1 + Math.random() * 0.15); s.userData.life = 1.4 + i * 0.12; I.add(s); loveFx.push(s); }
  }
  function lights() { S.lights = (S.lights + 1) % 3; save(); paintTree(); audio?.ornament?.('lights'); onThing?.('cabin-hint', '🎄 ' + TREE_MODES[S.lights][0]); }
  function stopSong() { song?.stop(); song = null; songT = 0; }
  function music() {
    if (song) { stopSong(); audio?.pop?.(); return tell('Die Nadel hebt sich. 🎶'); }
    const so = SONGS[songNo++ % SONGS.length], list = [];
    for (const [, mel, low] of so.lines) { const m = mel.split(' '), lo = low.split(' '); for (let i = 0; i < m.length; i += 2) list.push([hz(m[i]), +m[i + 1] * so.beat * 1.25, hz(lo[i / 2])]); }
    song = audio?.musicbox?.(list) || { stop() {} }; songT = list.reduce((a, n) => a + n[1], 0.6); onThing?.('cabin-music', so.title);
  }
  function sit() { if (seated) return; seated = true; cam = { t: 0, dur: 0.8, p0: camera.position.clone(), q0: camera.quaternion.clone(), to: seatPose(0, -0.2) }; player.yaw = 0; player.pitch = -0.2; document.exitPointerLock?.(); onThing?.('cabin-sit', { cocoa: S.sips > 0 }); }
  function standUp() { if (!seated) return false; seated = false; cam = null; P.x = SEAT.stand[0]; P.z = SEAT.stand[1]; P.vx = P.vz = 0; player.yaw = Math.PI * 0.32; player.pitch = -0.2; return true; }
  const seatPose = (yaw, pitch) => ({ pos: new THREE.Vector3(SEAT.x, SEAT.y, SEAT.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')) });

  const acts = {
    exit: { label: '🚪 Nach draußen gehen', action: () => exit() },
    sofa: { label: '🛋️ Aufs Sofa kuscheln', action: () => sit() },
    fire: { label: '🔥 Holz nachlegen', action: () => addLog() },
    cat: { label: '🐈 Katze kraulen', action: () => petCat() },
    tree: { label: '🎄 Baumlichter umschalten', action: () => lights() },
    cocoa: { label: '☕ Kakao für zwei kochen', action: () => makeCocoa() },
    play: { label: '🎶 Schallplatte auflegen', action: () => music() },
    stop: { label: '⏹️ Platte anhalten', action: () => music() },
    window: { label: '🪟 Aus dem Fenster schauen', action: () => tell(WINDOW_LINES[windowI++ % WINDOW_LINES.length]) },
    shelf: { label: '📖 Im Regal stöbern', action: () => tell(SHELF_LINES[shelfI++ % SHELF_LINES.length]) },
    sip: { label: '☕ Einen Schluck Kakao', action: () => sip() },
    seatFire: { label: '🔥 Holz nachlegen', action: () => addLog() },
  };
  const me = () => ({ x: P.x, z: P.z, yaw: player.yaw, pitch: player.pitch });
  function nearSpot() {   // zu Fuß: in Reichweite und angeschaut
    const { x, z } = P, d = (px, pz) => Math.hypot(x - px, z - pz);
    return pickLooked(me(), [
      [z > 2.0 && Math.abs(x) < 1.2 && acts.exit, 0, 3.0, 0.9],
      [d(clamp(x, -1.36, 1.36), clamp(z, -0.05, 0.88)) < 0.85 && acts.sofa, 0, 0.45, 1.4],
      [d(clamp(x, -0.8, 0.8), -1.75) < 0.9 && acts.fire, 0, -2.4, 1.0],
      [d(1.65, -1.85) < 1.1 && acts.cat, 1.65, -1.95, 0.5],
      [d(-2.1, -1.3) < 1.3 && acts.tree, -2.3, -1.75, 0.8],
      [d(2.55, 1.2) < 1.35 && acts.cocoa, 3.15, 1.2, 0.9],
      [d(-2.55, 1.15) < 1.15 && (song ? acts.stop : acts.play), -3.1, 1.15, 0.6],
      [d(-2.7, -0.35) < 1.25 && acts.window, -3.5, -0.35, 0.8],
      [d(-2.75, 2.25) < 1.1 && acts.shelf, -3.3, 2.35, 0.7],
    ], prompt);
  }

  // ---------- Betreten / Verlassen ----------
  const P = { x: 0, z: 2, vx: 0, vz: 0, bob: 0, stride: 0 };
  let inside = false, fade = null, cam = null, prompt = null;
  const fadeEl = document.getElementById('bk-fade'), fadeTxt = fadeEl?.querySelector('span');
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }
  function enter() {
    if (api.on || !canStart()) return;
    onStart(); api.on = true; setPrompt(null); prompt = null; audio?.door?.();
    if (fadeTxt) fadeTxt.textContent = '🏡 Im Häuschen geht das Licht an …';
    fade = { dir: 1, k: 0, then: 'in', wait: 0 }; ensureInterior(); if (extDoor) extDoor.userData.open = 1;
  }
  function goInside() {
    inside = true; seated = false; cam = null; P.x = K.spawn.x; P.z = K.spawn.z; P.vx = P.vz = 0; player.yaw = 0; player.pitch = -0.13;
    camera.near = 0.05; camera.updateProjectionMatrix(); eyeCam(); document.body.classList.add('bakery', 'cabin'); if (extDoor) extDoor.userData.open = 0;
    const first = !S.visited; S.visited = true; save(); onThing?.('cabin-enter', { first, cocoa: S.sips > 0 });
  }
  function goOutside() {
    inside = false; seated = false; cam = null; stopSong(); brew = 0;
    player.x = DOOR.x; player.z = DOOR.z; player.yaw = OUT_YAW; player.pitch = -0.05; player.vx = player.vz = 0;
    camera.near = 0.25; camera.updateProjectionMatrix(); document.body.classList.remove('bakery', 'cabin'); setPrompt(null); prompt = null;
  }
  function exit(quiet = false) {
    if (!api.on) return;
    if (quiet) { if (inside) goOutside(); fade = null; api.on = false; if (extDoor) extDoor.userData.open = 0; if (fadeEl) { fadeEl.style.opacity = 0; fadeEl.hidden = true; } if (fadeTxt) fadeTxt.textContent = FADE_TEXT; return; }
    if (fade) return; setPrompt(null); prompt = null; audio?.door?.(); if (fadeTxt) fadeTxt.textContent = '';
    fade = { dir: 1, k: 0, then: 'out', wait: 0 }; if (K.exitDoor) K.exitDoor.userData.open = 1;
  }
  const FADE_TEXT = fadeTxt?.textContent || '';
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
      P.x = clamp(P.x, -3.4 + R, 3.4 - R); P.z = clamp(P.z, -2.92 + R, 2.92 - R);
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
    if (seated) {   // auf dem Sofa: umschauen; Loslaufen oder Esc steht auf
      if (!blocked && (Math.abs(kf) > 0 || Math.abs(ks) > 0 || Math.hypot(joy.x, joy.y) > 0.35)) { standUp(); return; }
      camera.position.set(SEAT.x, SEAT.y + Math.sin(performance.now() / 1400) * 0.004, SEAT.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
      setP(blocked ? null : S.sips > 0 ? acts.sip : lookScore({ x: SEAT.x, z: SEAT.z, yaw: player.yaw, pitch: player.pitch }, 0, -2.4, { w: 1.1 }) !== null ? acts.seatFire : null); return;
    }
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    const speed = blocked ? 0 : useKb ? (run ? 3.2 : 2.2) : (len > 0.08 ? 0.7 + Math.min(1, len) * 2.4 : 0);
    const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, ss = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const a = Math.min(1, dt * 10); P.vx += ((-sy * ff + cy * ss) * speed - P.vx) * a; P.vz += ((-cy * ff - sy * ss) * speed - P.vz) * a;
    P.x += P.vx * dt; P.z += P.vz * dt; collideInside();
    const sp = Math.hypot(P.vx, P.vz); P.bob += sp * dt * 1.9; P.stride += sp * dt; if (P.stride > 0.75) { P.stride = 0; audio?.woodStep?.(Math.min(1, sp / 3)); }
    camera.position.set(P.x, EYE + (sp > 0.4 ? Math.sin(P.bob * 2) * 0.025 : 0), P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    setP(blocked ? null : nearSpot());
  }
  function update(dt, blocked) {
    tickFade(dt);
    const t = performance.now() / 1000;
    if (!inside) {
      for (const s of smoke) { const ph = (t * 0.13 + s.userData.ph) % 1; s.position.set(smokeAt.x + ph * 0.8 + Math.sin(t * 0.8 + s.userData.ph * 9) * 0.1, smokeAt.y + ph * 3.2, smokeAt.z); const sc = 0.35 + ph * 1.35; s.scale.set(sc, sc, 1); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.45; }
      shine.color.setHex(0xffd98a).multiplyScalar(1.9 + Math.sin(t * 2.3) * 0.18);
      if (extDoor) { const o = extDoor.userData.open ? -1.35 : 0; extDoor.rotation.y += (o - extDoor.rotation.y) * Math.min(1, dt * 6); }
      enterThing.x = api.on ? 1e5 : DOOR.x;
      return;
    }
    if (blocked) return;
    if (K.exitDoor) { const o = K.exitDoor.userData.open ? 1.2 : 0; K.exitDoor.rotation.y += (o - K.exitDoor.rotation.y) * Math.min(1, dt * 6); }
    // Feuer: Flammen steigen, nach dem Nachlegen höher und heller
    boost = Math.max(0, boost - dt); const k = 1 + Math.min(1, boost / 8) * 0.75, flick = Math.sin(t * 11) * 0.5 + Math.sin(t * 23.7) * 0.3 + Math.sin(t * 5.1) * 0.4;
    for (const s of flames) { const u = s.userData, ph = (t * u.sp + u.ph) % 1, sz = u.s * (1 - ph * 0.72) * (0.8 + 0.2 * k);
      s.position.set(K.fire.x + u.x * (1 - ph * 0.5) + Math.sin(t * 6 + u.ph * 20) * 0.025 * ph, K.fire.y + 0.08 + ph * 0.42 * k * (u.s > 0.15 ? 1 : 0.7), K.fire.z + u.z);
      s.scale.set(sz, sz * 1.55, 1); s.material.opacity = Math.min(1, ph * 7) * (1 - ph) * 0.8; }
    for (const s of tongues) { const u = s.userData, a = Math.sin(t * 9.3 + u.ph) * 0.14 + Math.sin(t * 15.7 + u.ph * 3) * 0.09; s.scale.set(u.w * (1 - a * 0.45) * (0.9 + 0.1 * k), u.h * (1 + a) * (0.55 + 0.45 * k), 1); s.material.rotation = Math.sin(t * 4.1 + u.ph) * 0.07; }
    fireLight.intensity = (6.4 + flick * 0.9) * (0.75 + 0.25 * k); if (glowFire) glowFire.material.opacity = (0.17 + flick * 0.025) * k;
    K.ember.color.setHex(0xff6a20).multiplyScalar(1.35 + flick * 0.18 + (k - 1) * 0.6);
    K.shine.color.setHex(0xffd98a).multiplyScalar(1.85 + Math.sin(t * 7.3) * 0.1 + Math.sin(t * 3.1) * 0.08);
    for (const s of flakes) { const u = s.userData; u.v = (u.v + dt * u.sp) % 1; const a = u.c + (u.u - 0.5) * u.w + Math.sin(t + u.ph) * 0.025, y = u.y0 + (0.5 - u.v) * u.h; if (u.axis === 'x') s.position.set(u.fix, y, a); else s.position.set(a, y, u.fix); }
    // Kessel und Becher
    if (brew > 0) { brew -= dt; if (K.kettle) K.kettle.rotation.z = Math.sin(t * 34) * 0.012; if (brew <= 0) { brew = 0; if (K.kettle) K.kettle.rotation.z = 0; S.sips = SIPS; save(); if (K.mugs) K.mugs.visible = true; audio?.pour?.(); onThing?.('cabin-cocoa'); } }
    steams.forEach((s, i) => { const ph = (t * 0.45 + s.userData.ph) % 1, kettle = i < 7, on = kettle ? brew > 0 : S.sips > 0, from = kettle ? K.spout : K.mug;
      s.position.set(from.x + (kettle ? -ph * 0.12 : (i % 2 ? 0.09 : -0.09)) + Math.sin(t * 2 + i) * 0.015, from.y + ph * (kettle ? 0.55 : 0.3), from.z); const sc = (kettle ? 0.08 : 0.045) + ph * (kettle ? 0.22 : 0.09); s.scale.set(sc, sc, 1); s.material.opacity = on ? Math.min(1, ph * 5) * (1 - ph) * (kettle ? 0.55 : 0.3) : 0; });
    // Katze atmet; beim Kraulen hebt sie den Kopf
    catT = Math.max(0, catT - dt);
    if (K.cat) K.cat.scale.set(1, 1 + Math.sin(t * (catT ? 3.4 : 1.8)) * 0.035, 1);
    if (K.catHead) { const to = catT ? 1 : 0; K.catHead.userData.k = (K.catHead.userData.k || 0) + (to - (K.catHead.userData.k || 0)) * Math.min(1, dt * 4); const u = K.catHead.userData.k; K.catHead.userData.y0 ??= K.catHead.position.y; K.catHead.position.y = K.catHead.userData.y0 + u * 0.07 + Math.sin(t * 1.8) * 0.004; K.catHead.rotation.z = -u * 0.28; K.catHead.rotation.x = Math.sin(t * 3) * 0.08 * u; }
    for (let i = loveFx.length - 1; i >= 0; i--) { const s = loveFx[i]; s.userData.life -= dt; s.position.y += dt * 0.28; s.material.opacity = Math.min(1, s.userData.life); if (s.userData.life <= 0) { I.remove(s); s.material.dispose(); loveFx.splice(i, 1); } }
    // Grammophon
    if (song) { songT -= dt; if (K.record) K.record.rotation.y -= dt * 3.4; if (songT <= 0) stopSong(); }
    notes.forEach((s, i) => { const ph = (t * 0.3 + s.userData.ph) % 1; s.position.set(K.horn.x + ph * 0.55 + Math.sin(t * 2 + i * 2) * 0.08, K.horn.y + ph * 0.7, K.horn.z + Math.cos(t * 1.7 + i) * 0.12); s.material.opacity = song ? Math.min(1, ph * 5) * (1 - ph) : 0; });
  }
  const api = {
    on: false, get inside() { return inside; }, interior: I, enter, exit, walk, update, collide, escape: () => standUp(), tap: () => false, station: () => null,
    place: { x: HX, z: HZ, rot: ROT, door: { ...DOOR }, outYaw: OUT_YAW, from: site.from }, house,
    outsidePose: () => ({ x: DOOR.x, z: DOOR.z, yaw: OUT_YAW, pitch: -0.05 }),
    fireDist: () => (inside ? Math.hypot(camera.position.x, camera.position.z + 2.5) * 2.2 : 99),
    // Hilfen für automatische Tests
    info: () => ({ on: api.on, inside, fading: !!fade, seated, sips: S.sips, lights: S.lights, brew, boost, music: !!song, cat: catT, pos: { x: P.x, z: P.z }, prompt: prompt?.label || null, loaded: ready, models: { house: hasModel('blockhaus'), room: hasModel('blockstube') }, mugs: K.mugs ? K.mugs.visible : null, site: { x: HX, z: HZ, y: HY, rot: ROT, deg: site.deg, r: site.r, clear: site.clear, bumps: site.bumps, pass: site.pass } }),
    act: (k) => ({ sit, stand: standUp, fire: addLog, cocoa: makeCocoa, sip, cat: petCat, lights, music, near: () => nearSpot()?.label || null })[k]?.(),
    at: (x, z, yaw = 0, pitch = -0.13) => { seated = false; cam = null; P.x = x; P.z = z; P.vx = P.vz = 0; player.yaw = yaw; player.pitch = pitch; collideInside(); return { x: P.x, z: P.z }; },
  };
  return api;
}
