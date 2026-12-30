// Der Warteraum im Dorfbahnhof und (mit place/theme) im Häuschen des Bahnhofs Nordpol (northpole.js) (eigene Szene wie Buchhandlung und Café; das Dorf wird so lange nicht gezeichnet):
// Fahrkartenschalter mit Schalterbeamtem, Holzbänke, Kanonenofen, Abfahrtstafel, Bahnhofsuhr, Gepäck und ein Fenster zum Gleis.
// Raumkoordinaten innen: Ursprung Bodenmitte, Eingang +z (Tür rechts, Fenster links) – wie außen: Tür und Fenster zeigen zum Bahnsteig.
// Alles prozedural, erst beim ersten Betreten gebaut.
import * as THREE from 'three';
import { roomBox } from './raumkamera.js';
import { pickLooked } from './look.js';
import { mergeStatic } from './geom.js';
import { buildVillager } from './characters.js';
import { sonnwendNews } from './sonnwend.js';

const EYE = 1.62, R = 0.28, FADE = 0.35;
const DOOR = { lx: -2.16, lz: -3.0 };   // Tür des Stationshauses in Bahnhofskoordinaten (siehe assets/blender/trainscenery.py)
const DOOR_X = 1.5, WIN_X = -1.2;
const TX = 0.45;   // so weit steht der Tresen von der Wand ab in den Raum: dahinter hat der Beamte Platz
const CLERK = { x: -2.32, z: -0.7 }, STOVE = { x: 2.3, z: -1.7 }, BOARD_X = 0.45;
const SEAT = { x: -0.85, y: 1.12, z: -1.92, yaw: Math.PI };
// Hindernisse [x0, x1, z0, z1]: Schalter samt Raum dahinter, Bank hinten, Bank rechts, Gepäckwagen
const BOXES = [[-3, -1.85 + TX, -1.65, 0.45], [-1.85, 0.15, -2.3, -1.72], [2.45, 3, -0.3, 1.2], [-2.95, -1.95, 1.55, 2.3]];
const DORF = { wall: 0xd8c39a, panel: 0x2f5a45, door: 0x2f6e52, clerk: { coat: 0x1f2f5a, hat: 0x1f2f5a, scarf: 0xd9364a, hair: 0x8a8a92 }, clerkScale: 1.15, sign: 'Fahrkarten',
  board: [['Rund ums Dorf', 'laufend'], ['Nordpol', 'ab 24.12.']], enterText: '🚉 Die Tür knarrt …', id: 'station' };
const CLERK_LINES = ['🎫 Grüß Gott! Die Fahrkarte gibt’s beim Schaffner im Zug – und gelocht wird sie auch dort.', '🎫 Der PolarXpress hält, sobald jemand am Bahnsteig wartet. Pünktlich ist er fast immer.', '🎫 Eine Runde ums Dorf? Links sitzen, dann duftet die Backstube herein.', '🎫 Nordpol? Nur an Heiligabend, und nur für gute Nerven.'];
const BOARD_LINES = ['🕰️ Abfahrt: „Rund ums Dorf“ – sobald der Zug am Bahnsteig steht.', '🕰️ Sonderzug zum Nordpol: ab dem 24. Dezember.', '🕰️ Verspätung heute: 3 Minuten. Ein Elch stand auf dem Gleis.'];
const STOVE_LINES = ['🔥 Der Kanonenofen bullert – die Finger tauen auf.', '🔥 Es knackt im Ofen. Draußen kann der Zug ruhig warten.'];
const WINDOW_LINES = ['Draußen liegt der Bahnsteig im Laternenlicht. ❄️', 'Die Schienen glitzern vom Frost.', 'Fern pfeift eine Dampflok. 🚂'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// place (statt site): eigener Eingang { out: { x, z, yaw } } ohne Knopf in things (den Knopf draußen zeigt der Aufrufer und ruft enter())
export function createWaitingRoom({ camera, player, audio, things, onDeck, onThing, setPrompt, canStart, onStart, glowTex, compile, site, place, theme }) {
  const T = { ...DORF, ...theme }, L_ = { clerk: CLERK_LINES, board: BOARD_LINES, stove: STOVE_LINES, window: WINDOW_LINES, ...T.lines };
  let OUT, door, doorAt;
  if (place) { OUT = place.out; door = { x: OUT.x, z: OUT.z }; doorAt = { x: OUT.x, z: OUT.z }; }
  else {
    const c = Math.cos(site.rot), s = Math.sin(site.rot), world = (lx, lz) => ({ x: site.x + lx * c + lz * s, z: site.z - lx * s + lz * c });
    OUT = { ...world(DOOR.lx, -2.35), yaw: site.rot + Math.PI };
    door = { ...world(DOOR.lx, -2.45), see: world(DOOR.lx, DOOR.lz), w: 0.9, r: 1.3, label: '🚉 In den Warteraum gehen', action: () => enter() };
    doorAt = { x: door.x, z: door.z };
    things.push(door);
  }

  const lam = (col, o = {}) => new THREE.MeshLambertMaterial({ color: col, ...o });
  const bas = (col, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) });
  const glow = (color, size, opacity) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(size, size, 1); return sp; };
  const canvasTex = (w, h, fn) => { const el = document.createElement('canvas'); el.width = w; el.height = h; fn(el.getContext('2d'), w, h); const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

  const I = new THREE.Scene(); I.background = new THREE.Color(0x120c08);
  I.add(new THREE.HemisphereLight(0xffe6c8, 0x5a3a26, 1.0));
  const stoveLight = new THREE.PointLight(0xff8a38, 4, 6, 1.5); stoveLight.position.set(STOVE.x - 0.35, 0.6, STOVE.z + 0.35); I.add(stoveLight);
  const hang = new THREE.PointLight(0xffdcae, 6, 9, 1.4); hang.position.set(0, 2.3, 0.1); I.add(hang);
  const desk = new THREE.PointLight(0xffd090, 2, 3.5, 1.6); desk.position.set(-2.4, 1.9, -0.6); I.add(desk);
  { const d = new THREE.DirectionalLight(0xffe2bd, 0.4); d.position.set(1, 2.4, 2.6); I.add(d); }

  const K = {};
  let built = false, ready = false, building = null;
  const ensure = () => building ||= (async () => {
    build(); built = true;
    try { await Promise.race([compile(I), new Promise((r) => setTimeout(r, 4000))]); } catch { /* dann eben beim ersten Bild */ }
    ready = true;
  })();

  function build() {
    const room = new THREE.Group(); I.add(room);
    const add = (geo, mat, x, y, z, parent = room) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
    const box = (w, h, d, mat, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
    const cyl = (r0, r1, h, mat, x, y, z, n = 14, parent) => add(new THREE.CylinderGeometry(r0, r1, h, n), mat, x, y, z, parent);
    const wood = lam(0x6a4226), dark = lam(0x3a2414), brass = lam(0xc89a40, { emissive: 0x2a1a04 }), iron = lam(0x2a2a30), cream = lam(0xefe6d2), red = lam(0x9a2a2a);

    // Dielen, Wände (cremefarben) mit grüner Vertäfelung, Balkendecke
    for (let i = 0; i < 12; i++) box(0.495, 0.04, 5, lam([0x7a4e2c, 0x6e4526, 0x835532][i % 3]), -2.75 + i * 0.5, -0.02, 0);
    const wallM = lam(T.wall), panel = lam(T.panel);
    for (const [w, x, z, ry] of [[6, 0, -2.5, 0], [6, 0, 2.5, Math.PI], [5, -3, 0, Math.PI / 2], [5, 3, 0, -Math.PI / 2]]) {
      add(new THREE.PlaneGeometry(w, 2.9), wallM, x, 1.45, z).rotation.y = ry;
      const p = add(new THREE.PlaneGeometry(w, 0.95), panel, x + Math.sin(ry) * 0.01, 0.475, z + Math.cos(ry) * 0.01); p.rotation.y = ry;
      box(w, 0.07, 0.05, dark, x, 0.98, z).rotation.y = ry;
    }
    add(new THREE.PlaneGeometry(6, 5), lam(0x4a3220), 0, 2.9, 0).rotation.x = Math.PI / 2;
    for (const z of [-1.5, 0, 1.5]) box(6, 0.16, 0.18, dark, 0, 2.82, z);

    // Fahrkartenschalter: Tresen mit Messinggitter und Schild, dahinter der Beamte und ein Fächerregal
    box(0.5, 1.05, 2.1, wood, -2.1 + TX, 0.525, -0.6); box(0.62, 0.06, 2.2, dark, -2.05 + TX, 1.08, -0.6);
    for (let i = 0; i < 4; i++) box(0.02, 0.7, 0.4, dark, -1.84 + TX, 0.52, -1.38 + i * 0.52);
    for (const z of [-1.65, 0.45]) box(0.1, 1.2, 0.1, dark, -2.0 + TX, 1.7, z);
    box(0.1, 0.1, 2.2, dark, -2.0 + TX, 2.3, -0.6);
    for (const z of [-1.45, -1.25, -1.05, -0.15, 0.05, 0.25]) cyl(0.012, 0.012, 1.15, brass, -2.0 + TX, 1.7, z, 6);
    const sign = (text, w, h, x, y, z, ry, bg = '#1e3a2a') => { const t = canvasTex(512, Math.round(512 * h / w), (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#d9b56a'; g.lineWidth = 10; g.strokeRect(5, 5, cw - 10, ch - 10); g.fillStyle = '#f4e4b0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold ' + Math.round(ch * 0.5) + 'px Georgia, serif'; g.fillText(text, cw / 2, ch / 2 + 2, cw - 40); }); add(new THREE.PlaneGeometry(w, h), bas(0xffffff), x, y, z).rotation.y = ry; room.children.at(-1).material.map = t; };
    sign(T.sign, 1.3, 0.3, -1.94 + TX, 2.45, -0.6, Math.PI / 2);
    box(0.1, 1.6, 1.5, dark, -2.95, 1.35, -0.7);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) box(0.02, 0.22, 0.18, lam([0xf4ecd8, 0xe0a0a0, 0xa0c0e0, 0xd8d0a0][(r + k) % 4]), -2.89, 0.85 + r * 0.34, -1.3 + k * 0.24);
    cyl(0.07, 0.09, 0.05, brass, -2.05 + TX, 1.14, -0.1); add(new THREE.SphereGeometry(0.05, 10, 8), brass, -2.05 + TX, 1.2, -0.1);   // Klingel
    box(0.3, 0.1, 0.22, red, -2.05 + TX, 1.16, -1.3);
    { const g = buildVillager(T.clerk); g.position.set(CLERK.x, 0.12, CLERK.z); g.rotation.y = Math.PI / 2; g.scale.setScalar(T.clerkScale); I.add(g); K.clerk = g; }

    // Bänke: hinten an der Wand (zum Hinsetzen) und rechts
    const bench = (x, z, ry, len) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; room.add(g);
      for (const dz of [-0.14, 0, 0.14]) box(len, 0.04, 0.12, wood, 0, 0.48, dz, g);
      for (const y of [0.72, 0.9]) box(len, 0.12, 0.04, wood, 0, y, -0.23, g);
      for (const sx of [-len / 2 + 0.08, 0, len / 2 - 0.08]) { box(0.06, 0.46, 0.4, iron, sx, 0.23, 0, g); box(0.06, 0.52, 0.05, iron, sx, 0.72, -0.24, g); } };
    bench(-0.85, -2.1, 0, 1.9); bench(2.72, 0.45, -Math.PI / 2, 1.4);

    // Kanonenofen mit Ofenrohr, Kohlenkasten
    cyl(0.36, 0.36, 0.05, lam(0x4a4440), STOVE.x, 0.025, STOVE.z, 20);
    cyl(0.24, 0.28, 0.75, iron, STOVE.x, 0.47, STOVE.z, 18); cyl(0.3, 0.26, 0.08, iron, STOVE.x, 0.88, STOVE.z, 18);
    cyl(0.07, 0.07, 1.95, iron, STOVE.x, 1.9, STOVE.z, 12);
    { const m = bas(0xff6a20, 1.6), o = add(new THREE.BoxGeometry(0.2, 0.14, 0.02), m, STOVE.x - 0.17, 0.42, STOVE.z + 0.2); o.rotation.y = -0.7; o.userData.dyn = true; K.ember = m; }
    K.stoveGlow = glow(0xff7a28, 0.9, 0.3); K.stoveGlow.position.set(STOVE.x - 0.25, 0.45, STOVE.z + 0.3); I.add(K.stoveGlow);
    box(0.34, 0.24, 0.28, dark, STOVE.x + 0.45, 0.12, STOVE.z + 0.4);

    // Abfahrtstafel und Bahnhofsuhr an der Rückwand
    { const t = canvasTex(384, 256, (g, w, h) => { g.fillStyle = '#16241c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a5a32'; g.lineWidth = 14; g.strokeRect(0, 0, w, h); g.fillStyle = '#f4f0e4'; g.textAlign = 'center'; g.font = 'bold 40px Georgia, serif'; g.fillText('Abfahrt', w / 2, 54); g.font = '26px Georgia, serif'; g.textAlign = 'left'; T.board.forEach(([a], i) => g.fillText(a, 30, 112 + i * 44)); g.textAlign = 'right'; T.board.forEach(([, b], i) => g.fillText(b, w - 30, 112 + i * 44)); g.font = '32px serif'; g.textAlign = 'center'; g.fillText('❄ 🚂 ❄', w / 2, 216); });
      box(1.04, 0.72, 0.04, dark, BOARD_X, 1.65, -2.47); add(new THREE.PlaneGeometry(0.98, 0.66), bas(0xffffff), BOARD_X, 1.65, -2.445).material.map = t; }
    { const face = canvasTex(256, 256, (g) => { g.fillStyle = '#f6efdc'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = '#2a1c10'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.lineWidth = i % 3 ? 5 : 10; g.beginPath(); g.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); g.lineTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112); g.stroke(); } });
      const ring = cyl(0.3, 0.3, 0.07, brass, BOARD_X, 2.38, -2.46, 24); ring.rotation.x = Math.PI / 2;
      add(new THREE.CircleGeometry(0.265, 28), bas(0xffffff), BOARD_X, 2.38, -2.42).material.map = face;
      const hand = (len, w) => { const g = new THREE.Group(); g.position.set(BOARD_X, 2.38, -2.41); g.userData.dyn = true; room.add(g); box(w, len, 0.008, bas(0x1a1208), 0, len / 2 - 0.02, 0, g); return g; };
      K.hourH = hand(0.15, 0.026); K.minH = hand(0.22, 0.016); }

    // Fenster zum Bahnsteig und Tür
    const night = canvasTex(256, 192, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a1430'); gr.addColorStop(1, '#2a3a66'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#e4ecf8'; g.fillRect(0, 130, w, 62); g.fillStyle = '#8f6038'; g.fillRect(0, 130, w, 16); g.strokeStyle = '#3a2a22'; g.lineWidth = 5; for (const y of [164, 182]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.lineWidth = 4; for (let x = 6; x < w; x += 22) { g.beginPath(); g.moveTo(x, 160); g.lineTo(x - 4, 186); g.stroke(); } g.fillStyle = '#1e2a3a'; g.fillRect(196, 40, 6, 94); g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(199, 40, 11, 0, 7); g.fill(); g.fillStyle = '#ffffffaa'; for (let i = 0; i < 50; i++) g.fillRect((i * 53) % w, (i * 37) % 130, 2, 2); });
    const nightM = new THREE.MeshBasicMaterial({ map: night });
    add(new THREE.PlaneGeometry(1.3, 1.1), nightM, WIN_X, 1.65, 2.485).rotation.y = Math.PI;
    for (const [w, h, x, y] of [[1.46, 0.08, WIN_X, 2.24], [1.46, 0.08, WIN_X, 1.06], [0.08, 1.26, WIN_X - 0.69, 1.65], [0.08, 1.26, WIN_X + 0.69, 1.65], [0.04, 1.14, WIN_X, 1.65], [1.3, 0.04, WIN_X, 1.75]]) box(w, h, 0.06, cream, x, y, 2.47);
    box(1.6, 0.06, 0.28, wood, WIN_X, 1.03, 2.37);
    K.exitDoor = new THREE.Group(); K.exitDoor.position.set(DOOR_X - 0.48, 0, 2.47); K.exitDoor.userData.dyn = true; room.add(K.exitDoor);
    box(0.96, 2.1, 0.06, lam(T.door), 0.48, 1.05, 0, K.exitDoor); add(new THREE.CircleGeometry(0.2, 24), nightM, 0.48, 1.55, -0.035, K.exitDoor).rotation.y = Math.PI;
    add(new THREE.SphereGeometry(0.035, 8, 6), brass, 0.85, 1.05, -0.06, K.exitDoor);
    for (const [w, h, x, y] of [[1.16, 0.1, DOOR_X, 2.15], [0.1, 2.15, DOOR_X - 0.55, 1.07], [0.1, 2.15, DOOR_X + 0.55, 1.07]]) box(w, h, 0.08, cream, x, y, 2.46);
    box(0.9, 0.02, 0.5, red, DOOR_X, 0.01, 2.05);
    sign('Zum Gleis', 0.8, 0.22, DOOR_X, 2.42, 2.47, Math.PI);

    // Gepäckwagen mit Koffern und Päckchen
    { const x = -2.45, z = 1.93; box(0.9, 0.06, 0.62, wood, x, 0.3, z); for (const dx of [-0.34, 0.34]) for (const dz of [-0.3, 0.3]) { const w = cyl(0.13, 0.13, 0.05, iron, x + dx, 0.13, z + dz, 14); w.rotation.x = Math.PI / 2; }
      box(0.6, 0.26, 0.42, lam(0x8a4a2a), x - 0.1, 0.46, z); box(0.5, 0.22, 0.36, lam(0x2f4f6e), x - 0.08, 0.7, z).rotation.y = 0.15; box(0.22, 0.2, 0.22, red, x + 0.32, 0.43, z - 0.1); box(0.23, 0.04, 0.06, brass, x + 0.32, 0.53, z - 0.1); }
    // Hängelampe und Kranz
    cyl(0.006, 0.006, 0.45, dark, 0, 2.66, 0.1, 4); add(new THREE.CylinderGeometry(0.07, 0.3, 0.2, 18, 1, true), lam(0x2a4a3a, { side: THREE.DoubleSide }), 0, 2.36, 0.1); add(new THREE.SphereGeometry(0.07, 10, 8), bas(0xffe2b0, 1.8), 0, 2.28, 0.1);
    { const gl = glow(0xffd8a0, 1.4, 0.25); gl.position.set(0, 2.2, 0.1); I.add(gl); }
    { const w = add(new THREE.TorusGeometry(0.26, 0.07, 8, 22), lam(0x1f5c3c), 2.96, 1.9, 0.45); w.rotation.y = -Math.PI / 2; for (let i = 0; i < 7; i++) add(new THREE.SphereGeometry(0.03, 6, 5), bas(0xff5a4a, 1.4), 2.89, 1.9 + Math.sin(i * 0.9) * 0.27, 0.45 + Math.cos(i * 0.9) * 0.27); }
    mergeStatic(room);
  }

  // ---------- Tun ----------
  let seated = false, n = { clerk: 0, board: 0, stove: 0, window: 0 }, talk = 0;
  const tell = (t) => onThing?.('station-hint', t);
  const say = (key, lines) => tell(lines[n[key]++ % lines.length]);
  const acts = {
    exit: { label: '🚪 Zum Bahnsteig', action: () => exit() },
    clerk: { label: '🎫 Am Schalter fragen', action: () => { talk = 1.6; audio?.silverBell?.(0.2); const s = T.id === 'station' && sonnwendNews('bahnhof'); if (s) tell(s); else say('clerk', L_.clerk); } },
    board: { label: '🕰️ Abfahrtstafel lesen', action: () => say('board', L_.board) },
    bench: { label: '🪑 Auf der Bank warten', action: () => { seated = true; player.yaw = SEAT.yaw; player.pitch = -0.08; audio?.rustle?.(); } },
    stove: { label: '🔥 Am Ofen aufwärmen', action: () => { audio?.log?.(); say('stove', L_.stove); } },
    window: { label: '🪟 Aufs Gleis schauen', action: () => say('window', L_.window) },
    stand: { label: '🧍 Aufstehen', action: () => standUp() },
  };
  function standUp() { if (!seated) return false; seated = false; P.x = SEAT.x; P.z = -1.35; P.vx = P.vz = 0; return true; }
  const me = () => ({ x: P.x, z: P.z, yaw: player.yaw, pitch: player.pitch });
  function nearSpot() {
    const { x, z } = P, d = (px, pz) => Math.hypot(x - px, z - pz);
    return pickLooked(me(), [
      [z > 1.35 && Math.abs(x - DOOR_X) < 0.85 && acts.exit, DOOR_X, 2.6, 0.6],
      [x < -0.8 + TX && d(-2.0 + TX, clamp(z, -1.3, 0.2)) < 1.1 && acts.clerk, CLERK.x, CLERK.z, 0.7],
      [d(BOARD_X, -2.0) < 1.2 && acts.board, BOARD_X, -2.5, 0.6],
      [d(clamp(x, -1.6, -0.1), -1.8) < 0.8 && acts.bench, -0.85, -2.1, 0.8],
      [d(STOVE.x, STOVE.z) < 1.3 && acts.stove, STOVE.x, STOVE.z, 0.5],
      [d(WIN_X, 2.0) < 1.1 && acts.window, WIN_X, 2.6, 0.8],
    ], prompt);
  }

  // ---------- Betreten / Verlassen ----------
  const P = { x: DOOR_X, z: 1.8, vx: 0, vz: 0, bob: 0, stride: 0 };
  let inside = false, fade = null, prompt = null;
  const fadeEl = document.getElementById('bk-fade'), fadeTxt = fadeEl?.querySelector('span'), FADE_TEXT = fadeTxt?.textContent || '';
  const setP = (a) => { if (a === prompt) return; prompt = a; setPrompt(a); };
  function enter() {
    if (api.on || !canStart()) return;
    onStart(); api.on = true; setPrompt(null); prompt = null; audio?.door?.();
    if (fadeTxt) fadeTxt.textContent = T.enterText;
    fade = { dir: 1, k: 0, then: 'in', wait: 0 }; ensure();
  }
  function goInside() {
    inside = true; seated = false; P.x = DOOR_X; P.z = 1.8; P.vx = P.vz = 0; player.yaw = 0.35; player.pitch = -0.08;
    camera.near = 0.05; camera.updateProjectionMatrix(); eyeCam(); document.body.classList.add('bakery', 'waitroom'); onThing?.('station-enter', { id: T.id });
  }
  function goOutside() {
    inside = false; seated = false; onDeck(); player.x = OUT.x; player.z = OUT.z; player.yaw = OUT.yaw; player.pitch = -0.05; player.vx = player.vz = 0;
    camera.near = 0.25; camera.updateProjectionMatrix(); document.body.classList.remove('bakery', 'waitroom'); setPrompt(null); prompt = null;
  }
  function exit(quiet = false) {
    if (!api.on) return;
    if (quiet) { if (inside) goOutside(); fade = null; api.on = false; if (fadeEl) { fadeEl.style.opacity = 0; fadeEl.hidden = true; } if (fadeTxt) fadeTxt.textContent = FADE_TEXT; return; }
    if (fade) return; setPrompt(null); prompt = null; audio?.door?.(); if (fadeTxt) fadeTxt.textContent = '';
    fade = { dir: 1, k: 0, then: 'out', wait: 0 };
  }
  function tickFade(dt) {
    if (!fade) return;
    fade.k = clamp(fade.k + fade.dir * dt / FADE, 0, 1);
    if (fade.dir > 0 && fade.k >= 1) {
      if (fade.then === 'in') { if (ready) { goInside(); fade.dir = -1; } else fade.wait += dt; }
      else { goOutside(); fade.dir = -1; }
    } else if (fade.dir < 0 && fade.k <= 0) { if (fade.then === 'out') api.on = false; fade = null; if (fadeTxt) fadeTxt.textContent = FADE_TEXT; }
    if (fadeEl) { const o = fade ? fade.k : 0; fadeEl.hidden = !o; fadeEl.style.opacity = o; if (fadeTxt) fadeTxt.hidden = !(fade && fade.wait > 0.25); }
  }

  // ---------- jedes Bild ----------
  function eyeCam(y = EYE, x = P.x, z = P.z) { camera.position.set(x, y, z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); }
  function collideInside() {
    for (let it = 0; it < 2; it++) {
      P.x = clamp(P.x, -3 + R, 3 - R); P.z = clamp(P.z, -2.5 + R, 2.5 - R);
      for (const [x0, x1, z0, z1] of BOXES) {
        const a0 = x0 - R, a1 = x1 + R, b0 = z0 - R, b1 = z1 + R; if (P.x <= a0 || P.x >= a1 || P.z <= b0 || P.z >= b1) continue;
        const m = Math.min(P.x - a0, a1 - P.x, P.z - b0, b1 - P.z); if (m === P.x - a0) P.x = a0; else if (m === a1 - P.x) P.x = a1; else if (m === P.z - b0) P.z = b0; else P.z = b1;
      }
      const dx = P.x - STOVE.x, dz = P.z - STOVE.z, d = Math.hypot(dx, dz), r = 0.4 + R; if (d < r && d > 1e-4) { P.x = STOVE.x + dx / d * r; P.z = STOVE.z + dz / d * r; }
    }
  }
  function walk(dt, kf, ks, run, joy, blocked) {
    if (!inside) return;
    if (fade) { eyeCam(); setP(null); return; }
    if (seated) {   // auf der Bank: umschauen; Loslaufen oder X steht auf
      if (!blocked && (Math.abs(kf) > 0 || Math.abs(ks) > 0 || Math.hypot(joy.x, joy.y) > 0.35)) { standUp(); return; }
      eyeCam(SEAT.y, SEAT.x, SEAT.z); setP(blocked ? null : acts.stand); return;
    }
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    const speed = blocked ? 0 : useKb ? (run ? 3.0 : 2.1) : (len > 0.08 ? 0.7 + Math.min(1, len) * 2.2 : 0);
    const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, side = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const a = Math.min(1, dt * 10); P.vx += ((-sy * ff + cy * side) * speed - P.vx) * a; P.vz += ((-cy * ff - sy * side) * speed - P.vz) * a;
    P.x += P.vx * dt; P.z += P.vz * dt; collideInside();
    const sp = Math.hypot(P.vx, P.vz); P.bob += sp * dt * 1.9; P.stride += sp * dt; if (P.stride > 0.75) { P.stride = 0; audio?.woodStep?.(Math.min(1, sp / 3)); }
    eyeCam(EYE + (sp > 0.4 ? Math.sin(P.bob * 2) * 0.025 : 0));
    setP(blocked ? null : nearSpot());
  }
  function update(dt, blocked) {
    tickFade(dt);
    if (!place) door.x = api.on ? 1e5 : doorAt.x;   // Türknopf draußen ruht, solange man drinnen ist
    if (!inside || blocked || !built) return;
    const t = performance.now() / 1000, now = new Date();
    K.minH.rotation.z = -now.getMinutes() / 60 * Math.PI * 2; K.hourH.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2;
    const flick = Math.sin(t * 11) * 0.5 + Math.sin(t * 23.7) * 0.3;
    stoveLight.intensity = 3.8 + flick * 0.6; K.stoveGlow.material.opacity = 0.28 + flick * 0.04; K.ember.color.setHex(0xff6a20).multiplyScalar(1.5 + flick * 0.2);
    talk = Math.max(0, talk - dt);
    K.clerk.position.y = 0.12 + (talk ? Math.abs(Math.sin(t * 7)) * 0.025 : Math.sin(t * 1.4) * 0.006);
  }
  const api = {
    get tp() { return seated ? { at: SEAT, yaw: SEAT.yaw + Math.PI } : null; },   // für die Ansicht von hinten (thirdperson.js)
    on: false, get inside() { return inside; }, camBox: roomBox(I.uuid, 3, 2.5), inRoom: (x, y, z) => Math.abs(x) < 2.86 && Math.abs(z) < 2.36 && y < 2.72, interior: I, enter, exit, walk, update, collide: () => {}, escape: () => standUp(), tap: () => false, station: () => null,
    outsidePose: () => ({ x: OUT.x, z: OUT.z, yaw: OUT.yaw, pitch: -0.05 }),
    fireDist: () => (inside ? Math.hypot(camera.position.x - STOVE.x, camera.position.z - STOVE.z) * 2.2 : 99),
    // Hilfen für automatische Tests
    info: () => ({ on: api.on, inside, seated, loaded: ready, pos: { x: P.x, z: P.z }, prompt: prompt?.label || null, door: doorAt }),
    at: (x, z, yaw = 0, pitch = -0.1) => { standUp(); P.x = x; P.z = z; P.vx = P.vz = 0; player.yaw = yaw; player.pitch = pitch; collideInside(); return { x: P.x, z: P.z }; },
  };
  return api;
}
