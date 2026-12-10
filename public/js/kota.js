// Samen-Kota (Lávvu) am Waldrand: ein begehbares Stangenzelt mit Feuerstelle, Rentierfellen, Bank, Kessel am Dreibein und Schlafsack.
// Drinnen wartet die Gastgeberin Máret: Sie grüßt beim Hereinkommen, erzählt auf Knopfdruck ein bisschen und schenkt Kaffee aus dem Kessel aus.
// Zeltkoordinaten: Ursprung Bodenmitte, Eingang +z (die Tür schaut zum Dorf). Alles prozedural; die Kollision sind Kreise in playerBlockers:
// ein Ring für die Zeltwand (mit Lücke an der Tür), dazu Feuer, Bank, Holzstapel, Schlafsack und die Gastgeberin. Kein localStorage.
import * as THREE from 'three';
import { mergeStatic } from './geom.js';
import { buildVillager } from './characters.js';

const R0 = 3.0, HC = 4.8, TOP = 3.9;   // Zeltplane: Radius am Boden, Höhe der gedachten Spitze, oberer Rand (Rauchloch)
const APEX = 5.0, RB = 2.9;            // Stangen: treffen sich in APEX, stehen bei RB im Boden
const DOOR = 0.36, DOOR_H = 1.9;       // halber Türwinkel der Plane, Türhöhe
const WALL = 2.75, WALL_R = 0.85, WALL_GAP = 0.5;   // Kollisionsring: Kreise auf Radius WALL; innen frei bis WALL - WALL_R = 1.9 m
const INSIDE = 1.95;
const HOST = { x: 1.0, z: -1.15 }, BENCH = { x: -1.5, z: -0.6 }, BAG = { x: 0.62, z: -1.7 }, WOOD = { x: -0.72, z: -1.72 };
const GREET = 'Buorre beaivi! Willkommen in meiner Kota. Setz dich ans Feuer – magst du einen Kaffee? ☕';
const TALK = ['„Buorre beaivi“ heißt „Guten Tag“ auf Nordsamisch. 👋', 'Im Winter ziehen die Rentiere übers Fjell – und wir mit ihnen. 🦌',
  'Mein Hut hat vier Zipfel – einen für jeden Wind. 🌬️', 'Pfeif bloß nicht, wenn das Nordlicht tanzt – sonst kommt es näher! 🌌',
  'Hörst du das Feuer knistern? Die Bank ist für Gäste da. 🔥', 'Eine Kota ist schnell aufgebaut: acht Stangen, eine Plane, fertig. ⛺'];
const COFFEE = ['Bitte schön – Kaffee frisch aus dem Kessel, direkt über dem Feuer gekocht. ☕', 'Probier ihn mit einem Stück Kaffeekäse – so trinken wir ihn im Norden. 🧀',
  'Noch eine Tasse? Am Feuer wird jede Geschichte ein bisschen länger. 🔥', 'Giitu – danke, dass du vorbeischaust! Komm wieder, wenn es draußen stürmt. ❄️'];
const pick = (a) => a[(Math.random() * a.length) | 0];
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const hot = (hex, k = 1.7) => new THREE.Color(hex).multiplyScalar(k);
const coverR = (y) => R0 * (1 - Math.pow(Math.max(0, Math.min(HC, y)) / HC, 1.5));   // leicht bauchige Plane (Stangen bleiben innen)

// ---------- Platz: ruhiger, ebener Fleck im Umland, gern am Waldrand, mit freiem Zugang zur Tür ----------
// free(x, z, m): kommt von der Welt (Wege, Loipe, Gleis, Pisten, Teich, Häuser, Plätze, Hindernisse); trees: Stammkreise {x, z, r}
export function planKota({ free, trees = [], ground }) {
  let best = null;
  for (let pass = 0; pass < 2 && !best; pass++) for (let x = -88; x <= 88; x += 2) for (let z = -88; z <= 88; z += 2) {   // notfalls (2. Durchgang) etwas unebener und dichter am Wald
    const r = Math.hypot(x, z); if (r < 44 || r > 80) continue;
    const y = ground(x, z); let lo = y, hi = y;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, h = ground(x + Math.cos(a) * 3.3, z + Math.sin(a) * 3.3); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > (pass ? 0.45 : 0.3)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + (pass ? 2.6 : 4.2))) continue;
    const fx = -x / r, fz = -z / r;   // Tür zum Dorf
    const edge = Math.min(6, trees.filter((t) => Math.hypot(t.x - x, t.z - z) < 12).length);
    const s = Math.abs(r - 56) * 0.15 + (hi - lo) * 6 - edge * 0.6; if (best && s >= best.s) continue;
    if (!free(x, z, 3.8)) continue;
    if (![4.6, 6.2].every((k) => free(x + fx * k, z + fz * k, 0.9) && trees.every((t) => Math.hypot(t.x - x - fx * k, t.z - z - fz * k) > t.r + 0.6))) continue;
    best = { s, x, z, y: (lo + hi) / 2, rot: Math.atan2(fx, fz) };
  }
  return best;
}

function flameTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 66, 2, 32, 62, 30); gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.45, 'rgba(255,150,40,0.75)'); gr.addColorStop(1, 'rgba(255,70,10,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(46, 34, 62, 48, 60, 66); g.bezierCurveTo(58, 86, 44, 95, 32, 95); g.bezierCurveTo(20, 95, 6, 86, 4, 66); g.bezierCurveTo(2, 48, 18, 34, 32, 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createKota({ scene, site, things, playerBlockers, figBlockers, player, say, hearts, puff, audio, glowTex, softTex, ground, onThing }) {
  const X = site.x, Z = site.z, Y = site.y, ROT = site.rot, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const W = (lx, lz) => ({ x: X + lx * cR + lz * sR, z: Z - lx * sR + lz * cR });          // Zelt -> Welt
  const L = (x, z) => { const dx = x - X, dz = z - Z; return { lx: dx * cR - dz * sR, lz: dx * sR + dz * cR }; };   // Welt -> Zelt
  const gy = (lx, lz) => { const w = W(lx, lz); return ground(w.x, w.z) - Y; };              // Bodenhöhe im Zelt
  const root = new THREE.Group(); root.position.set(X, Y, Z); root.rotation.y = ROT; scene.add(root);
  const shell = new THREE.Group(), inner = new THREE.Group(); root.add(shell, inner);
  const put = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const stick = (parent, a, b, r, mat) => {   // Rundholz zwischen zwei Punkten
    const d = new THREE.Vector3().subVectors(b, a), m = put(parent, new THREE.CylinderGeometry(r, r * 1.1, d.length(), 6), mat);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  };
  // Fläche (in x/z, Zeltkoordinaten) auf den Boden legen
  const drape = (geo, lx, lz, ry, lift) => {
    geo.rotateX(-Math.PI / 2); geo.rotateY(ry); geo.translate(lx, 0, lz);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, gy(p.getX(i), p.getZ(i)) + lift);
    geo.computeVertexNormals(); return geo;
  };

  // ---- Plane: außen Segeltuch mit rotbraunem Saum, innen ein warm angeleuchtetes Futter; unten die Türlücke ----
  const prof = (y0, y1, off, n) => { const out = []; for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; out.push(new THREE.Vector2(coverR(y) + off, y)); } return out; };
  const canvasM = lam(0xd8cba9), hemM = lam(0x8e3b26), rimM = lam(0x5b4632), poleM = lam(0x6b4a2e), snowM = lam(0xf4f7ff);
  const liningM = lam(0xbfa57a, { side: THREE.BackSide, emissive: 0x4a2208 });
  put(shell, new THREE.LatheGeometry(prof(-0.3, DOOR_H, 0, 6), 30, DOOR, Math.PI * 2 - 2 * DOOR), canvasM);
  put(shell, new THREE.LatheGeometry(prof(DOOR_H, TOP, 0, 6), 34), canvasM);
  put(shell, new THREE.LatheGeometry(prof(-0.3, 0.42, 0.025, 2), 30, DOOR, Math.PI * 2 - 2 * DOOR), hemM);
  put(shell, new THREE.LatheGeometry(prof(TOP - 0.3, TOP, 0.025, 1), 34), rimM);
  put(shell, new THREE.LatheGeometry(prof(-0.3, DOOR_H, -0.05, 6), 30, DOOR, Math.PI * 2 - 2 * DOOR), liningM);
  put(shell, new THREE.LatheGeometry(prof(DOOR_H, TOP, -0.05, 6), 34), liningM);
  // Türlaibung: zwei Bänder rechts und links, oben die aufgerollte Türplane
  for (const s of [-1, 1]) { const a = s * DOOR, p0 = new THREE.Vector3(Math.sin(a) * coverR(0) + 0.0, -0.1, Math.cos(a) * coverR(0)), p1 = new THREE.Vector3(Math.sin(a) * coverR(DOOR_H), DOOR_H, Math.cos(a) * coverR(DOOR_H)); stick(shell, p0, p1, 0.045, hemM); }
  { const rz = coverR(DOOR_H) + 0.06, half = Math.sin(DOOR) * rz + 0.15, roll = put(shell, new THREE.CylinderGeometry(0.1, 0.1, half * 2, 10), canvasM, 0, DOOR_H + 0.04, rz * Math.cos(DOOR) + 0.05); roll.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) put(shell, new THREE.TorusGeometry(0.11, 0.018, 5, 12), hemM, s * half * 0.6, DOOR_H + 0.04, rz * Math.cos(DOOR) + 0.05).rotation.y = Math.PI / 2; }
  // Stangen: acht Stück, die Tür liegt zwischen zweien; oben kreuzen sie sich über dem Rauchloch
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2, base = new THREE.Vector3(Math.sin(a) * RB, -0.1, Math.cos(a) * RB), dir = new THREE.Vector3(-Math.sin(a) * RB, APEX + 0.1, -Math.cos(a) * RB).normalize(); stick(shell, base, base.clone().addScaledVector(dir, 5.75 + (k % 3) * 0.12), 0.045, poleM); }
  // Rauchklappen links und rechts am Rauchloch, leicht nach außen gestellt
  for (const s of [-1, 1]) { const f = put(shell, new THREE.BoxGeometry(0.85, 1.0, 0.03), canvasM, s * (coverR(TOP) + 0.12), TOP + 0.25, 0); f.rotation.set(0, s * Math.PI / 2, 0); f.rotateX(0.25); }
  // Schneewall rund um den Saum (mit Lücke an der Tür)
  { const g = new THREE.TorusGeometry(R0 + 0.05, 0.2, 5, 40, Math.PI * 2 - 2 * DOOR - 0.2); g.rotateX(-Math.PI / 2); const m = put(shell, g, snowM, 0, gy(0, 0) + 0.02, 0); m.scale.y = 0.45; m.rotation.y = DOOR + 0.1 - Math.PI / 2; }

  // ---- Innen: Reisigboden, Felle, Feuerstelle mit Dreibein und Kessel, Bank, Holz, Schlafsack ----
  put(inner, drape(new THREE.CircleGeometry(R0 - 0.15, 30), 0, 0, 0, 0.035), lam(0x6a5a3a));
  [[-1.2, 0.55, 0.4, 0x8a7660], [1.15, 0.7, -0.5, 0x6e5a48], [0.05, -1.3, 1.6, 0xe6ded0], [-1.0, -1.25, 0.9, 0x5a4a3c], [1.45, -0.3, 1.2, 0xd8ccb8]].forEach(([x, z, ry, c], i) => {
    const g = new THREE.CircleGeometry(0.5, 16), p = g.attributes.position;
    for (let v = 1; v < p.count; v++) { const k = 1 + 0.12 * Math.sin(v * 2.1 + i) + (v % 4 === 0 ? 0.1 : 0); p.setXY(v, p.getX(v) * k * 1.45, p.getY(v) * k * 0.85); }
    put(inner, drape(g, x, z, ry, 0.06 + i * 0.004), lam(c));
  });
  const fireY = gy(0, 0), stoneM = lam(0x6f7486), logM = lam(0x5a3a22), ironM = lam(0x26262b);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, s = put(inner, new THREE.SphereGeometry(0.13 + (i % 3) * 0.025, 7, 5), stoneM, Math.cos(a) * 0.5, fireY + 0.07, Math.sin(a) * 0.5); s.scale.y = 0.65; }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; stick(inner, new THREE.Vector3(Math.cos(a) * 0.42, fireY + 0.04, Math.sin(a) * 0.42), new THREE.Vector3(Math.cos(a) * 0.05, fireY + 0.2, Math.sin(a) * 0.05), 0.05, logM); }
  const emberM = new THREE.MeshBasicMaterial({ color: hot(0xff6a20, 1.6) });
  for (let i = 0; i < 7; i++) { const a = i * 2.4; put(inner, new THREE.SphereGeometry(0.05 + (i % 2) * 0.02, 6, 4), emberM, Math.cos(a) * 0.17 * (i % 3), fireY + 0.06, Math.sin(a) * 0.17 * (i % 3)).scale.y = 0.5; }
  // Dreibein mit Kessel
  const apex = new THREE.Vector3(0, fireY + 1.4, 0);
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.3; stick(inner, new THREE.Vector3(Math.cos(a) * 0.7, gy(Math.cos(a) * 0.7, Math.sin(a) * 0.7), Math.sin(a) * 0.7), apex.clone().add(new THREE.Vector3(-Math.cos(a) * 0.08, 0.1, -Math.sin(a) * 0.08)), 0.025, poleM); }
  stick(inner, apex, new THREE.Vector3(0, fireY + 0.98, 0), 0.008, ironM);
  const KY = fireY + 0.74;
  put(inner, new THREE.SphereGeometry(0.17, 14, 10), ironM, 0, KY, 0).scale.set(1, 0.82, 1);
  put(inner, new THREE.CylinderGeometry(0.08, 0.1, 0.05, 12), ironM, 0, KY + 0.15, 0);
  { const sp = put(inner, new THREE.ConeGeometry(0.035, 0.2, 8), ironM, 0.19, KY + 0.06, 0); sp.rotation.z = -1.0; }
  { const h = put(inner, new THREE.TorusGeometry(0.16, 0.01, 5, 14, Math.PI), ironM, 0, KY + 0.08, 0); h.rotation.y = Math.PI / 2; }
  // Bank: Stamm auf zwei Klötzen, quer zur Mitte
  const tang = (p) => Math.atan2(p.x, p.z);
  { const b = new THREE.Group(); b.position.set(BENCH.x, gy(BENCH.x, BENCH.z), BENCH.z); b.rotation.y = tang(BENCH); inner.add(b);
    for (const s of [-0.45, 0.45]) put(b, new THREE.CylinderGeometry(0.14, 0.15, 0.3, 8), lam(0x7a5434), s, 0.15, 0);
    const log = put(b, new THREE.CylinderGeometry(0.17, 0.17, 1.35, 10), logM, 0, 0.44, 0); log.rotation.z = Math.PI / 2;
    put(b, new THREE.BoxGeometry(0.9, 0.04, 0.5), lam(0xe4dccb), 0, 0.6, 0).rotation.x = 0.05; }   // helles Fell auf der Bank
  // Holzstapel
  { const w = new THREE.Group(); w.position.set(WOOD.x, gy(WOOD.x, WOOD.z), WOOD.z); w.rotation.y = tang(WOOD); inner.add(w);
    [[-0.12, 0.08], [0.12, 0.08], [0, 0.22]].forEach(([x, y]) => { const l = put(w, new THREE.CylinderGeometry(0.08, 0.08, 0.55, 7), logM, x, y, 0); l.rotation.z = Math.PI / 2; }); }
  // Schlafsack, zusammengerollt und verschnürt
  { const s = new THREE.Group(); s.position.set(BAG.x, gy(BAG.x, BAG.z), BAG.z); s.rotation.y = tang(BAG); inner.add(s);
    const roll = put(s, new THREE.CylinderGeometry(0.17, 0.17, 0.75, 12), lam(0x2f5a8a), 0, 0.17, 0); roll.rotation.z = Math.PI / 2;
    for (const x of [-0.22, 0.22]) put(s, new THREE.TorusGeometry(0.175, 0.016, 5, 14), lam(0x7a5434), x, 0.17, 0).rotation.y = Math.PI / 2; }
  mergeStatic(shell); mergeStatic(inner);

  // ---- Feuer, Schein, Dampf und Rauch (bewegt, bleiben einzeln) ----
  const fx = new THREE.Group(); root.add(fx);
  const ftex = flameTex(), flames = [];
  [[0, 0, 0.42, 0.7], [0.1, 0.06, 0.3, 0.5], [-0.09, -0.05, 0.28, 0.45]].forEach(([x, z, w, h], i) => {
    const t = new THREE.Group(); t.position.set(x, fireY + 0.06, z);
    for (const ry of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map: ftex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.rotation.y = ry; t.add(m); }
    t.userData.i = i; fx.add(t); flames.push(t);
  });
  const add = (o) => { fx.add(o); return o; };
  const glow = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.scale.set(2.6, 2.6, 1); glow.position.set(0, fireY + 0.5, 0);
  const haze = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a50, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }))); haze.scale.set(5, 4, 1); haze.position.set(0, fireY + 1.9, 0);
  const pool = add(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa050, 0.8), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  pool.rotation.x = -Math.PI / 2; pool.position.y = fireY + 0.09;
  const door = add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa050, 0.7), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  door.rotation.x = -Math.PI / 2; door.position.set(0, gy(0, 3.6) + 0.06, 3.6);   // Lichtschein vor der Tür
  const steam = [], smoke = [];
  for (let i = 0; i < 3; i++) { const s = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }))); s.userData.ph = i / 3; steam.push(s); }
  for (let i = 0; i < 6; i++) { const s = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe6f5, transparent: true, opacity: 0, depthWrite: false }))); s.userData.ph = i / 6; smoke.push(s); }

  // ---- Gastgeberin: Gákti in Blau mit Rot und Gelb, roter Vierwindhut ----
  const hw = W(HOST.x, HOST.z), g = buildVillager({ coat: 0x2448a8, hat: 0xc8202e, scarf: 0xf2c230, hair: 0x2e2018 });
  const hy = Y + gy(HOST.x, HOST.z); g.position.set(hw.x, hy, hw.z);
  const face = (lx, lz) => { const w = W(lx, lz); return Math.atan2(w.x - hw.x, w.z - hw.z); };
  const rest = face(-0.2, 1.2); g.rotation.y = rest; scene.add(g);
  const fig = { g, name: 'Máret', snowman: false, quotes: TALK, state: 'idle', hop: 0, wave: 0, idle: 0 };
  g.traverse((o) => { o.userData.fig = fig; });
  const P = g.userData.parts || {}, arm0 = { rx: P.armR?.rotation.x || 0, rz: P.armR?.rotation.z || 0, lx: P.armL?.rotation.x || 0 };
  let talkI = 0, cups = 0;
  const greet = () => { say(fig, TALK[talkI++ % TALK.length]); audio?.pop?.(); onThing?.('kota-talk', { n: talkI }); };
  const coffee = () => {
    say(fig, COFFEE[Math.min(cups, COFFEE.length - 1)]); cups++; audio?.pop?.();
    const k = W(0, 0); hearts?.(new THREE.Vector3(k.x, Y + KY + 0.3, k.z), 3); puff?.(new THREE.Vector3(k.x, Y + KY + 0.25, k.z), 4);
    onThing?.('kota-coffee', { cups });
  };
  fig.tap = (dist) => { if (dist < 6) greet(); else say(fig, pick(TALK)); };

  // ---- Dinge (Knopf + Aktion) und Kollision ----
  const kw = W(0, 0);
  things.push({ x: hw.x, z: hw.z, see: { x: hw.x, z: hw.z }, w: 0.45, r: 1.8, label: '👋 Máret begrüßen', action: greet });
  things.push({ x: kw.x, z: kw.z, see: { x: kw.x, z: kw.z }, w: 0.6, r: INSIDE, label: '☕ Kaffee aus dem Kessel', action: coffee });
  const ring = [];
  for (let a = WALL_GAP; a <= Math.PI * 2 - WALL_GAP + 1e-6; a += (Math.PI * 2 - 2 * WALL_GAP) / 30) { const w = W(Math.sin(a) * WALL, Math.cos(a) * WALL); ring.push({ x: w.x, z: w.z, r: WALL_R }); }
  const solid = (p, r) => { const w = W(p.x, p.z); return { x: w.x, z: w.z, r }; };
  const bt = tang(BENCH), bx = Math.cos(bt) * 0.42, bz = -Math.sin(bt) * 0.42;   // Bankenden (lokale x-Achse der Bank)
  playerBlockers.push(...ring, solid({ x: 0, z: 0 }, 0.8), solid({ x: BENCH.x + bx, z: BENCH.z + bz }, 0.36), solid({ x: BENCH.x - bx, z: BENCH.z - bz }, 0.36),
    solid(HOST, 0.42), solid(BAG, 0.34), solid(WOOD, 0.32));
  figBlockers?.push({ x: X, z: Z, r: R0 + 0.7 });   // Dorfbewohner laufen außen herum

  let inside = false, greeted = -1e9, near = true;
  const ctl = {
    place: { x: X, z: Z, y: Y, rot: ROT, door: W(0, R0 + 0.8), host: { x: hw.x, z: hw.z } },
    pick: [g],
    get inside() { return inside; },
    tick(t, dt) {
      const { lx, lz } = L(player.x, player.z), d = Math.hypot(lx, lz);
      const n = d < 45; if (n !== near) { near = n; fx.visible = n; inner.visible = n; }
      const was = inside; inside = d < INSIDE + 0.15;
      if (inside && !was && t - greeted > 25) { greeted = t; say(fig, GREET); onThing?.('kota'); }
      if (!near) return;
      for (const f of flames) { const i = f.userData.i, k = 0.85 + 0.2 * Math.sin(t * (9 + i * 2.3) + i) + 0.08 * Math.sin(t * 23 + i * 4); f.scale.set(1 + 0.08 * Math.sin(t * 7 + i), k, 1); f.rotation.y = Math.sin(t * 0.7 + i) * 0.4; }
      const fl = 0.85 + 0.1 * Math.sin(t * 11) + 0.06 * Math.sin(t * 27);
      glow.material.opacity = 0.5 * fl; pool.material.opacity = 0.45 * fl; door.material.opacity = 0.28 * fl;
      for (const s of steam) { const ph = (t * 0.4 + s.userData.ph) % 1; s.position.set(0.24 + ph * 0.12, KY + 0.12 + ph * 0.45, Math.sin(t * 2 + ph * 6) * 0.03); s.scale.setScalar(0.06 + ph * 0.18); s.material.opacity = (1 - ph) * 0.4; }
      for (const s of smoke) { const ph = (t * 0.16 + s.userData.ph) % 1; s.position.set(ph * 0.6 + Math.sin(t + s.userData.ph * 9) * 0.1, TOP - 0.2 + ph * 3.0, ph * 0.3); const sc = 0.4 + ph * 1.3; s.scale.set(sc, sc, 1); s.material.opacity = (1 - ph) * Math.min(1, ph * 5) * 0.42; }
      // Gastgeberin: hüpft beim Sprechen, winkt, schaut Gäste im Zelt an
      fig.hop = Math.max(0, fig.hop - dt * 2.2); fig.wave = Math.max(0, fig.wave - dt);
      g.position.y = hy + Math.sin(fig.hop * Math.PI) * 0.08;
      const look = d < 4 ? Math.atan2(player.x - hw.x, player.z - hw.z) : rest;
      let dy = Math.atan2(Math.sin(look - g.rotation.y), Math.cos(look - g.rotation.y)); dy = Math.max(-0.9, Math.min(0.9, dy));
      g.rotation.y += dy * Math.min(1, dt * 2.5);
      if (P.armR) { P.armR.rotation.x = fig.wave > 0 ? 0.55 : arm0.rx; P.armR.rotation.z = fig.wave > 0 ? 2.4 + Math.sin(t * 12) * 0.35 : arm0.rz; }
      if (P.armL) P.armL.rotation.x = arm0.lx + Math.sin(t * 1.3) * 0.05;
      if (P.head) P.head.rotation.z = Math.sin(t * 0.9) * 0.05;
    },
  };
  return ctl;
}
