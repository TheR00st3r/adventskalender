// Die Ware im Weihnachtsladen (weihnachtsladen.js): Nussknacker, Räuchermännchen, Spanbäume, Geschenke, Christbaumkugeln und Engel.
// Gedrechselte Formen (LatheGeometry) und kleine Einzelteile; alles steht still und wird je Raum mit mergeStatic zusammengefasst.
// Ursprung jeder Figur unten in der Mitte, Blickrichtung +z. Geometrien und Materialien werden geteilt.
import * as THREE from 'three';

const geos = new Map(), mats = new Map();
const geo = (key, make) => { let g = geos.get(key); if (!g) geos.set(key, g = make()); return g; };
const mat = (c, k = 0.22) => { const key = c + ':' + k; let m = mats.get(key); if (!m) mats.set(key, m = new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(k) })); return m; };
const UP = new THREE.Vector3(0, 1, 0);
const SKIN = 0xf0c9a0, WHITE = 0xf4f1ea, BLACK = 0x1d1a1a, GOLD = 0xe2b34a, WOOD = 0xc99a5e, DARK = 0x6a4426;

function put(g, geometry, m, x, y, z) { const o = new THREE.Mesh(geometry, m); o.position.set(x, y, z); g.add(o); return o; }
const box = (g, w, h, d, c, x, y, z) => put(g, geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat(c), x, y, z);
const cyl = (g, r0, r1, h, c, x, y, z, n = 10) => put(g, geo(`c${r0},${r1},${h},${n}`, () => new THREE.CylinderGeometry(r0, r1, h, n)), mat(c), x, y, z);
const ball = (g, r, c, x, y, z, n = 8) => put(g, geo(`s${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.max(4, n - 2))), mat(c), x, y, z);
const cone = (g, r, h, c, x, y, z, n = 10) => put(g, geo(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n)), mat(c), x, y, z);
const ring = (g, r, t, c, x, y, z, flat = true) => { const o = put(g, geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 5, 14)), mat(c), x, y, z); if (flat) o.rotation.x = Math.PI / 2; return o; };
// gedrechselt: Profil [Radius, Höhe] von unten nach oben
const turned = (g, profile, c, x, y, z, n = 14) => put(g, geo(`l${profile}:${n}`, () => new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), n)), mat(c), x, y, z);
// Stab von Punkt a nach b (Arme, Pfeifenstiel, Stöcke)
function rod(g, a, b, r, c) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const o = cyl(g, r, r, +len.toFixed(3), c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 7);
  o.quaternion.setFromUnitVectors(UP, d.normalize()); return o;
}
const group = (g, x, y, z, s = 1) => { const n = new THREE.Group(); n.position.set(x, y, z); n.scale.setScalar(s); g.add(n); return n; };

// Nussknacker: Sockel, Stiefel, Uniform mit Tressen und Knöpfen, Arme am Körper, Gesicht mit Schnurrbart und Zähnen, Bart, Mütze oder Krone.
// jaws (Liste): die Kinnlade bleibt beweglich und wird dort eingetragen
export function nutcracker(g, x, y, z, s, coat, jaws) {
  const n = group(g, x, y, z, s), king = coat === 0x7a4a8e || coat === 0xe2b34a, trim = coat === GOLD ? 0x8e2f3a : GOLD;
  turned(n, [[0, 0], [0.15, 0], [0.155, 0.012], [0.13, 0.022], [0.13, 0.035], [0, 0.035]], 0x2f5e42, 0, 0, 0);
  for (const k of [-1, 1]) { cyl(n, 0.038, 0.042, 0.075, BLACK, k * 0.052, 0.072, 0); ball(n, 0.042, BLACK, k * 0.052, 0.052, 0.022).scale.set(1, 0.7, 1.3); cyl(n, 0.036, 0.033, 0.11, WHITE, k * 0.052, 0.163, 0); ring(n, 0.038, 0.007, GOLD, k * 0.052, 0.11, 0); }
  turned(n, [[0, 0.215], [0.108, 0.215], [0.098, 0.27], [0.092, 0.3], [0.112, 0.39], [0.1, 0.43], [0.045, 0.445], [0, 0.445]], coat, 0, 0, 0);
  ring(n, 0.097, 0.012, BLACK, 0, 0.29, 0); box(n, 0.038, 0.032, 0.012, GOLD, 0, 0.29, 0.108);
  for (const h of [0.33, 0.365, 0.4]) { ball(n, 0.012, GOLD, 0, h, 0.11 - Math.abs(h - 0.39) * 0.12, 6); for (const k of [-1, 1]) rod(n, [0, h, 0.106], [k * 0.048, h + 0.012, 0.092], 0.004, trim); }
  for (const k of [-1, 1]) {
    cyl(n, 0.042, 0.042, 0.018, GOLD, k * 0.116, 0.425, 0); for (const dz of [-0.022, 0, 0.022]) cyl(n, 0.005, 0.005, 0.035, GOLD, k * 0.148, 0.405, dz, 5);   // Schulterstücke mit Fransen
    rod(n, [k * 0.122, 0.41, 0], [k * 0.142, 0.27, 0.012], 0.028, coat); ring(n, 0.028, 0.009, trim, k * 0.14, 0.285, 0.011); ball(n, 0.027, SKIN, k * 0.144, 0.248, 0.014);
  }
  rod(n, [0.152, 0.035, 0.05], [0.152, 0.36, 0.035], 0.008, DARK); ball(n, 0.017, GOLD, 0.152, 0.372, 0.035);   // Stab
  cyl(n, 0.082, 0.082, 0.17, SKIN, 0, 0.53, 0, 14);
  for (const k of [-1, 1]) {
    ball(n, 0.02, WHITE, k * 0.033, 0.563, 0.074, 7); ball(n, 0.01, BLACK, k * 0.033, 0.561, 0.092, 6);
    box(n, 0.042, 0.011, 0.012, WHITE, k * 0.036, 0.593, 0.08).rotation.z = -k * 0.25;
    ball(n, 0.017, 0xe79a8a, k * 0.056, 0.522, 0.064, 6);
    const m = ball(n, 0.022, WHITE, k * 0.028, 0.502, 0.086, 7); m.scale.set(1.8, 0.6, 0.7); m.rotation.z = -k * 0.4;
    ball(n, 0.036, WHITE, k * 0.072, 0.53, -0.032);   // Haare
  }
  ball(n, 0.06, WHITE, 0, 0.53, -0.04); ball(n, 0.019, 0xe79a8a, 0, 0.527, 0.09, 7);
  box(n, 0.062, 0.018, 0.012, BLACK, 0, 0.481, 0.08); box(n, 0.052, 0.009, 0.008, WHITE, 0, 0.486, 0.087);   // Mund mit Zähnen
  const lever = jaws ? new THREE.Group() : group(n, 0, 0, 0);
  const jaw = put(lever, geo('jaw', () => new THREE.BoxGeometry(0.08, 0.036, 0.04)), mat(SKIN), 0, 0.445, 0.085);
  if (jaws) { lever.userData.dyn = true; n.add(lever); jaws.push(jaw); }
  for (const [dx, dy, r] of [[-0.035, 0.44, 0.026], [0.035, 0.44, 0.026], [0, 0.418, 0.03], [0, 0.39, 0.02]]) ball(n, r, WHITE, dx, dy, 0.103, 7).scale.set(1, 1.2, 0.5);
  if (king) {
    cyl(n, 0.092, 0.092, 0.05, GOLD, 0, 0.63, 0, 14);
    for (let i = 0; i < 8; i++) { const a = i * 0.785; cone(n, 0.022, 0.06, GOLD, Math.cos(a) * 0.075, 0.68, Math.sin(a) * 0.075, 5); ball(n, 0.009, i % 2 ? 0xd43a3f : 0x2f6fb3, Math.cos(a) * 0.092, 0.63, Math.sin(a) * 0.092, 5); }
    turned(n, [[0, 0.65], [0.068, 0.65], [0.055, 0.69], [0, 0.705]], 0x8e2f3a, 0, 0, 0); ball(n, 0.015, GOLD, 0, 0.715, 0);
  } else {
    turned(n, [[0, 0.61], [0.1, 0.61], [0.092, 0.625], [0.088, 0.75], [0.078, 0.765], [0, 0.765]], BLACK, 0, 0, 0);
    ring(n, 0.091, 0.008, GOLD, 0, 0.632, 0); ball(n, 0.022, GOLD, 0, 0.685, 0.087).scale.set(1, 1.2, 0.5); box(n, 0.11, 0.008, 0.045, BLACK, 0, 0.616, 0.1);
    ball(n, 0.022, 0xd43a3f, 0, 0.788, 0.045); ball(n, 0.015, WHITE, 0, 0.81, 0.045);   // Federbusch
  }
  return n;
}

// Räuchermännchen: gedrechselter Körper, beide Hände halten vor dem Bauch den Kopf der langen Pfeife, die vom Mund herunterhängt.
// Arme liegen eng an (nichts steht zur Seite oder nach vorn ab). Rückgabe: Mund (dort steigt der Rauch auf), in Koordinaten von g.
export function smoker(g, x, y, z, coat, hat, turn = 0) {
  const n = group(g, x, y, z), kind = (coat >> 4) % 3, apron = kind === 1 ? 0xf3ead6 : kind === 2 ? 0x8a6a48 : null;
  n.rotation.y = turn;
  turned(n, [[0, 0], [0.092, 0], [0.095, 0.01], [0.082, 0.018], [0, 0.018]], WOOD, 0, 0, 0);
  for (const k of [-1, 1]) ball(n, 0.024, BLACK, k * 0.03, 0.028, 0.055).scale.set(1, 0.7, 1.4);
  turned(n, [[0, 0.018], [0.074, 0.018], [0.072, 0.04], [0.056, 0.105], [0.052, 0.125], [0.062, 0.17], [0.052, 0.198], [0.028, 0.208], [0, 0.208]], coat, 0, 0, 0);
  ring(n, 0.055, 0.007, BLACK, 0, 0.115, 0); box(n, 0.018, 0.016, 0.008, GOLD, 0, 0.115, 0.063);
  if (apron) box(n, 0.05, 0.072, 0.006, apron, 0, 0.072, 0.066).rotation.x = -0.14;
  for (const h of [0.14, 0.158, 0.176]) ball(n, 0.0065, GOLD, 0, h, 0.063, 5);
  ring(n, 0.035, 0.011, hat, 0, 0.202, 0);   // Halstuch
  ball(n, 0.053, SKIN, 0, 0.25, 0, 12);
  for (const k of [-1, 1]) {
    ball(n, 0.008, BLACK, k * 0.019, 0.264, 0.048, 6); box(n, 0.022, 0.006, 0.008, WHITE, k * 0.02, 0.279, 0.047).rotation.z = -k * 0.2;
    ball(n, 0.01, 0xe79a8a, k * 0.033, 0.244, 0.04, 5);
    const m = ball(n, 0.013, WHITE, k * 0.016, 0.233, 0.05, 6); m.scale.set(1.8, 0.65, 0.7); m.rotation.z = -k * 0.45;
    ball(n, 0.022, WHITE, k * 0.04, 0.232, -0.012);
  }
  ball(n, 0.011, 0xe79a8a, 0, 0.247, 0.055, 6);
  ball(n, 0.011, 0x2a1c14, 0, 0.219, 0.048, 7);   // offener Mund: hier kommt der Rauch heraus
  for (const [dx, dy, r] of [[-0.022, 0.209, 0.019], [0.022, 0.209, 0.019], [0, 0.19, 0.024]]) ball(n, r, WHITE, dx, dy, 0.043, 7).scale.set(1, 1.1, 0.55);
  // Arme: Oberarm außen nach unten, Unterarm zur Mitte, Hände an den Pfeifenkopf
  for (const k of [-1, 1]) {
    rod(n, [k * 0.052, 0.185, 0], [k * 0.07, 0.125, 0.015], 0.017, coat); ball(n, 0.018, coat, k * 0.07, 0.125, 0.015, 7);
    rod(n, [k * 0.07, 0.125, 0.015], [k * 0.024, 0.12, 0.078], 0.015, coat); ball(n, 0.015, SKIN, k * 0.018, 0.12, 0.083, 7);
  }
  rod(n, [0, 0.218, 0.055], [0, 0.175, 0.088], 0.0045, DARK); rod(n, [0, 0.175, 0.088], [0, 0.132, 0.086], 0.0045, DARK);
  turned(n, [[0, 0], [0.012, 0], [0.019, 0.018], [0.017, 0.03], [0.011, 0.028], [0, 0.028]], DARK, 0, 0.108, 0.086, 10);
  if (kind === 0) {   // Zipfelmütze mit Bommel
    turned(n, [[0, 0], [0.066, 0], [0.058, 0.012], [0.048, 0.04], [0.026, 0.085], [0.008, 0.108], [0, 0.11]], hat, 0, 0.282, 0); ring(n, 0.056, 0.01, WHITE, 0, 0.29, 0); ball(n, 0.015, WHITE, 0, 0.394, 0);
  } else if (kind === 1) {   // Hut mit Krempe und Band
    turned(n, [[0, 0], [0.078, 0], [0.078, 0.008], [0.046, 0.014], [0.044, 0.062], [0.034, 0.072], [0, 0.072]], hat, 0, 0.286, 0); ring(n, 0.046, 0.007, GOLD, 0, 0.306, 0); cone(n, 0.008, 0.045, 0x2f7d4f, 0.04, 0.34, 0.01, 5);
  } else {   // Kappe mit Schirm
    turned(n, [[0, 0], [0.056, 0], [0.058, 0.025], [0.04, 0.046], [0, 0.052]], hat, 0, 0.283, 0); box(n, 0.07, 0.007, 0.034, BLACK, 0, 0.289, 0.06); ball(n, 0.01, GOLD, 0, 0.308, 0.056, 6);
  }
  if (kind === 2) { turned(n, [[0, 0], [0.026, 0], [0.036, 0.075], [0.03, 0.075], [0, 0.06]], 0x8a6a48, 0, 0.1, -0.078, 10); ring(n, 0.035, 0.005, DARK, 0, 0.174, -0.078); for (const k of [-1, 1]) ball(n, 0.014, 0x2f7d4f, k * 0.012, 0.183, -0.078, 6); }   // Kiepe
  return new THREE.Vector3(x + Math.sin(turn) * 0.062, y + 0.22, z + Math.cos(turn) * 0.062);
}

// Spanbaum: gestufte Zweigkränze mit Schneespitzen auf gedrechseltem Fuß, oben ein Stern
export function tree(g, x, y, z, seed = 0) {
  const n = group(g, x, y, z), green = [0x2f7d4f, 0x25694a, 0x3d8a4a][seed % 3];
  turned(n, [[0, 0], [0.042, 0], [0.038, 0.012], [0.014, 0.024], [0.012, 0.06], [0, 0.06]], WOOD, 0, 0, 0, 10);
  for (let i = 0; i < 5; i++) {
    const r = 0.092 - i * 0.015, h = 0.05 + i * 0.048;
    turned(n, [[0, 0], [+r.toFixed(3), 0], [+(r * 0.45).toFixed(3), 0.028], [0.008, 0.058], [0, 0.058]], green, 0, h, 0, 9).rotation.y = i * 0.35;
    for (let k = 0; k < 6; k++) { const a = k * 1.047 + i * 0.5 + seed; if ((k + i) % 2) ball(n, 0.008, WHITE, Math.cos(a) * r * 0.9, h + 0.006, Math.sin(a) * r * 0.9, 5); else if (i < 4 && k % 3 === 0) ball(n, 0.012, [0xd42f38, 0xe2b34a, 0x2b4fa8][(seed + i) % 3], Math.cos(a) * r * 0.82, h + 0.012, Math.sin(a) * r * 0.82, 6); }
  }
  for (const a of [0, 1.047, 2.094]) box(n, 0.05, 0.01, 0.006, GOLD, 0, 0.318, 0).rotation.z = a;   // Stern
  return n;
}

// Geschenke: zwei Päckchen übereinander, Schleifenband über Kreuz und Schleife
export function gift(g, x, y, z, seed = 0) {
  const n = group(g, x, y, z), C = [0xc4262e, 0x2f6fb3, 0x2f8a55, 0x7a4a8e], paper = C[seed % 4], paper2 = C[(seed + 1) % 4], tie = seed % 2 ? GOLD : 0xf3ead6;
  const parcel = (w, h, d, c, py, turn) => { const p = group(n, 0, py, 0); p.rotation.y = turn; box(p, w, h, d, c, 0, h / 2, 0); box(p, 0.022, h + 0.006, d + 0.006, tie, 0, h / 2, 0); box(p, w + 0.008, h + 0.002, 0.022, tie, 0, h / 2, 0); };
  parcel(0.16, 0.1, 0.13, paper, 0, 0.12);
  parcel(0.1, 0.075, 0.09, paper2, 0.104, -0.3);
  for (const k of [-1, 1]) { const loop = ring(n, 0.018, 0.006, tie, k * 0.018, 0.192, 0, false); loop.rotation.set(0.3, 0, k * 0.7); }
  ball(n, 0.009, tie, 0, 0.184, 0, 6);
  return n;
}

// Eine Christbaumkugel: Aufhängekappe, Öse und je nach Sorte ein Zierband, Punkte oder ein Zapfen
export function bauble(g, x, y, z, r, color, kind = 0) {
  const n = group(g, x, y, z, r / 0.05);
  const b = ball(n, 0.05, color, 0, 0, 0, 12);
  cyl(n, 0.014, 0.016, 0.014, GOLD, 0, 0.054, 0, 8); ring(n, 0.008, 0.0022, GOLD, 0, 0.068, 0, false);
  if (kind % 3 === 0) { ring(n, 0.0495, 0.0045, WHITE, 0, 0.008, 0); ring(n, 0.046, 0.003, GOLD, 0, -0.018, 0); }
  else if (kind % 3 === 1) for (let i = 0; i < 9; i++) { const a = i * 2.4, h = -0.034 + i * 0.0085, rr = Math.sqrt(0.05 * 0.05 - h * h); ball(n, 0.007, i % 2 ? WHITE : GOLD, Math.cos(a) * rr, h, Math.sin(a) * rr, 5); }
  else { b.scale.y = 1.18; ring(n, 0.0495, 0.004, GOLD, 0, 0, 0); cone(n, 0.012, 0.022, GOLD, 0, -0.068, 0, 6).rotation.x = Math.PI; }
  return n;
}

// Körbchen mit Kugeln
export function baubleNest(g, x, y, z, colors, seed = 0) {
  const n = group(g, x, y, z);
  turned(n, [[0, 0], [0.072, 0], [0.095, 0.04], [0.088, 0.045], [0.068, 0.012], [0, 0.012]], 0x8a6a48, 0, 0, 0, 12); ring(n, 0.092, 0.007, DARK, 0, 0.044, 0);
  [[-0.042, 0.052, 0.01], [0.042, 0.052, 0.01], [0, 0.052, -0.035], [0, 0.112, 0]].forEach(([dx, dy, dz], i) => bauble(n, dx, dy, dz, 0.042, colors[(seed + i) % colors.length], seed + i));
  return n;
}

// Weihnachtsengel: weiter Rock, Flügel, Heiligenschein, Kerze in den Händen (Erzgebirgsart)
export function angel(g, x, y, z, seed = 0) {
  const n = group(g, x, y, z), dress = [0xf3ead6, 0xbfd4ec, 0xf0c2c8][seed % 3];
  turned(n, [[0, 0], [0.07, 0], [0.066, 0.012], [0.038, 0.09], [0.026, 0.14], [0.032, 0.168], [0.018, 0.182], [0, 0.182]], dress, 0, 0, 0);
  ring(n, 0.068, 0.005, GOLD, 0, 0.006, 0); ring(n, 0.028, 0.005, GOLD, 0, 0.135, 0);
  ball(n, 0.038, SKIN, 0, 0.214, 0, 11); ball(n, 0.042, 0xd8a64a, 0, 0.222, -0.012, 10); ring(n, 0.028, 0.004, GOLD, 0, 0.272, -0.008);
  for (const k of [-1, 1]) {
    ball(n, 0.006, BLACK, k * 0.014, 0.218, 0.035, 5); ball(n, 0.008, 0xe79a8a, k * 0.023, 0.202, 0.03, 5);
    const w = ball(n, 0.042, WHITE, k * 0.052, 0.156, -0.032); w.scale.set(0.75, 1.3, 0.2); w.rotation.z = -k * 0.55;
    rod(n, [k * 0.028, 0.16, 0], [k * 0.036, 0.12, 0.028], 0.01, dress); rod(n, [k * 0.036, 0.12, 0.028], [k * 0.008, 0.125, 0.052], 0.009, dress); ball(n, 0.009, SKIN, k * 0.007, 0.126, 0.055, 6);
  }
  cyl(n, 0.008, 0.008, 0.06, WHITE, 0, 0.152, 0.058, 7); ball(n, 0.009, 0xffc860, 0, 0.19, 0.058, 6).scale.y = 1.6;
  return n;
}
