// Weitere Figuren und Stücke aus „Weihnachtsmann & Co. KG“ (eigene Nachbauten): Grantelbart (Glatze, schwarze Brauen, türkiser Rauschebart,
// schwarzer Mantel mit Nieten, rote Schärpe, gelbgrüne Ärmel, rote Stiefel; mit E-Gitarre), sein Troll Gugor (frei gestaltet), Rudolph
// (graublau, langer Hals, riesige rote Nase), der Lehnstuhl des Weihnachtsmanns und sein geschwungener Schnurrbart.
// Alle Figuren schauen nach +z und stehen mit den Füßen bei y = 0.
import * as THREE from 'three';

const lam = (c, e = 0.24, o = {}) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e), ...o });
const bas = (c) => new THREE.MeshBasicMaterial({ color: c });
function mesh(p, geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; }
function ball(p, r, m, x, y, z, sx = 1, sy = 1, sz = 1) { const o = mesh(p, new THREE.SphereGeometry(r, 18, 14), m, x, y, z); o.scale.set(sx, sy, sz); return o; }
const capsule = (p, r, l, m, x, y, z) => mesh(p, new THREE.CapsuleGeometry(r, l, 5, 12), m, x, y, z);
const box = (p, w, h, d, m, x, y, z) => mesh(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
const cone = (p, r, h, m, x, y, z, seg = 10) => mesh(p, new THREE.ConeGeometry(r, h, seg), m, x, y, z);
function ring(p, R, r, m, x, y, z, rx = Math.PI / 2, arc = Math.PI * 2) { const o = mesh(p, new THREE.TorusGeometry(R, r, 8, 26, arc), m, x, y, z); o.rotation.x = rx; return o; }
const tube = (p, pts, r, m) => mesh(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 20, r, 8), m);
const joint = (p, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); p.add(j); return j; };

export function buildGrantelbart() {
  const g = new THREE.Group(), P = {};
  const skin = lam(0xf6c59c, 0.3), coat = lam(0x23222e, 0.2), red = lam(0xd8262c, 0.3), lime = lam(0xcbdc3c, 0.28), beard = lam(0x3fa59a, 0.28), beardD = lam(0x2f8a82, 0.24);
  const gold = lam(0xe8b13a, 0.35), black = lam(0x141218, 0.05), white = lam(0xf8f6f0, 0.45), stud = bas(0xdfe4f0);
  for (const [k, s] of [['legL', -1], ['legR', 1]]) {
    const j = P[k] = joint(g, s * 0.17, 0.72, 0);
    capsule(j, 0.1, 0.3, coat, 0, -0.22, 0);
    mesh(j, new THREE.CylinderGeometry(0.13, 0.11, 0.3, 16), red, 0, -0.52, 0); ring(j, 0.13, 0.03, red, 0, -0.37, 0);
    ball(j, 0.13, red, 0, -0.65, 0.09, 0.95, 0.62, 1.65); const tip = cone(j, 0.065, 0.17, red, 0, -0.63, 0.34); tip.rotation.x = 1.2;
  }
  ball(g, 0.43, coat, 0, 1.08, 0, 1, 1.08, 0.92); ball(g, 0.34, coat, 0, 1.42, -0.04, 1.05, 0.85, 0.85);
  ring(g, 0.405, 0.07, red, 0, 0.9, 0).scale.y = 0.92;
  box(g, 0.19, 0.17, 0.05, gold, 0, 0.9, 0.43); box(g, 0.09, 0.08, 0.06, black, 0, 0.9, 0.435);
  for (let i = -3; i <= 3; i++) if (i) ball(g, 0.019, stud, i * 0.095, 1.1 - Math.abs(i) * 0.012, 0.4 - i * i * 0.011);
  for (const [k, s] of [['armL', -1], ['armR', 1]]) {
    const j = P[k] = joint(g, s * 0.39, 1.45, 0), a = new THREE.Group(); a.rotation.z = s * 0.34; j.add(a);
    ball(a, 0.14, coat, 0, -0.03, 0); capsule(a, 0.085, 0.32, lime, 0, -0.26, 0); ring(a, 0.09, 0.025, lime, 0, -0.43, 0); ball(a, 0.105, skin, 0, -0.54, 0.01, 0.95, 1, 0.8); ball(a, 0.045, skin, -s * 0.075, -0.51, 0.05, 1, 1.4, 1);
  }
  const head = P.head = joint(g, 0, 1.82, 0.04);
  ball(head, 0.265, skin, 0, 0, 0); ball(head, 0.2, skin, 0, 0.13, -0.02, 0.95, 1.1, 0.95); cone(head, 0.12, 0.17, skin, 0, 0.36, -0.03, 16);   // spitze Glatze
  for (const s of [-1, 1]) {
    ball(head, 0.09, skin, s * 0.275, -0.02, -0.02, 0.5, 1.1, 0.9); ball(head, 0.045, lam(0xe49c80), s * 0.292, -0.02, 0, 0.3, 1.1, 0.8);
    ball(head, 0.062, white, s * 0.095, 0.045, 0.228, 1, 1.12, 0.55); ball(head, 0.025, black, s * 0.083, 0.037, 0.268, 1, 1.1, 0.6);
    const brow = box(head, 0.15, 0.036, 0.035, black, s * 0.105, 0.145, 0.238); brow.rotation.z = s * 0.45; brow.rotation.y = s * 0.28;   // zornige Brauen
    // Schnurrbart: dicke Schwünge mit Spitzen
    ball(head, 0.105, beard, s * 0.1, -0.105, 0.235, 1.35, 0.72, 0.7); ball(head, 0.08, beard, s * 0.23, -0.08, 0.17, 1.2, 0.7, 0.7);
    const end = cone(head, 0.055, 0.2, beard, s * 0.355, -0.035, 0.13); end.rotation.z = -s * 1.2; end.scale.z = 0.6;
    ball(head, 0.1, beard, s * 0.19, -0.2, 0.19, 1, 1.1, 0.7);
  }
  ball(head, 0.078, lam(0xf0a58a, 0.3), 0, -0.035, 0.285, 1.05, 0.95, 1);
  ball(head, 0.082, lam(0x7a1f26, 0.2), 0, -0.2, 0.2, 1.1, 0.75, 0.5); box(head, 0.105, 0.028, 0.02, white, 0, -0.168, 0.245);   // Maul mit Zähnen
  // Der Rauschebart wölbt sich nach vorn über den Bauch (sonst steckt er darin): Spitzen leicht nach vorn gebogen
  ball(head, 0.17, beard, 0, -0.31, 0.22, 1.35, 0.85, 0.72);
  for (const [x, y, l, rz] of [[-0.23, -0.34, 0.2, -0.75], [-0.13, -0.45, 0.27, -0.3], [0, -0.49, 0.3, 0], [0.13, -0.45, 0.27, 0.3], [0.23, -0.34, 0.2, 0.75]]) { const c = cone(head, 0.085, l, Math.abs(x) > 0.2 ? beardD : beard, x, y, Math.abs(x) > 0.2 ? 0.26 : 0.34); c.rotation.set(Math.PI - 0.34, 0, rz); c.scale.z = 0.6; }
  // E-Gitarre (nur beim Rocken sichtbar)
  const guitar = joint(g, 0.02, 1.02, 0.5); guitar.rotation.z = 0.5;
  { const sh = new THREE.Shape(); [[-0.3, -0.24], [0.05, -0.08], [0.36, -0.26], [0.2, 0.04], [0.06, 0.15], [-0.08, 0.13], [-0.24, 0.02], [-0.3, -0.24]].forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x, y));
    mesh(guitar, new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }), lam(0xe8322e, 0.4), 0, 0, -0.03);
    box(guitar, 0.07, 0.56, 0.04, lam(0x6a4326, 0.2), 0, 0.37, 0); box(guitar, 0.12, 0.13, 0.045, black, 0.02, 0.69, 0);
    for (const x of [-0.015, 0.015]) box(guitar, 0.005, 0.74, 0.005, stud, x, 0.3, 0.052);
    for (const y of [-0.05, 0.06]) box(guitar, 0.12, 0.035, 0.015, white, 0, y, 0.05); }
  guitar.visible = false;
  g.userData.parts = P; g.userData.guitar = guitar; return g;
}

export function buildGugor() {   // kleiner Troll (frei gestaltet): großer Kopf, Knollennase, lange Hängeohren, orange Büschel
  const g = new THREE.Group(), P = {};
  const skin = lam(0x93ad78, 0.34), skinD = lam(0x7a9262, 0.3), sack = lam(0x9a7448, 0.26), patch = lam(0xb8504a, 0.3), hair = lam(0xe8752a, 0.4), black = lam(0x141218, 0.05), white = lam(0xf8f6f0, 0.45);
  for (const [k, s] of [['legL', -1], ['legR', 1]]) { const j = P[k] = joint(g, s * 0.1, 0.32, 0); capsule(j, 0.055, 0.13, skinD, 0, -0.12, 0); ball(j, 0.1, skin, 0, -0.27, 0.07, 0.95, 0.55, 1.55); for (const t of [-1, 0, 1]) ball(j, 0.032, skin, t * 0.05, -0.285, 0.2); }
  mesh(g, new THREE.LatheGeometry([[0.02, 0.26], [0.25, 0.28], [0.2, 0.45], [0.18, 0.6], [0.1, 0.68], [0.02, 0.69]].map(([r, y]) => new THREE.Vector2(r, y)), 18), sack);
  box(g, 0.1, 0.1, 0.03, patch, 0.08, 0.42, 0.2).rotation.set(-0.15, 0.35, 0.2); ring(g, 0.19, 0.022, lam(0x5a3a22), 0, 0.46, 0);
  for (const [k, s] of [['armL', -1], ['armR', 1]]) { const j = P[k] = joint(g, s * 0.17, 0.62, 0), a = new THREE.Group(); a.rotation.z = s * 0.4; j.add(a); capsule(a, 0.045, 0.24, skin, 0, -0.17, 0); ball(a, 0.07, skin, 0, -0.36, 0, 1, 1.1, 0.8); }
  const head = P.head = joint(g, 0, 0.9, 0.03);
  ball(head, 0.24, skin, 0, 0, 0, 1.08, 0.95, 0.95);
  for (const s of [-1, 1]) {
    const ear = cone(head, 0.085, 0.34, skin, s * 0.36, 0.01, -0.02); ear.rotation.z = -s * 1.85; ear.scale.z = 0.4;
    ball(head, 0.058, white, s * 0.085, 0.05, 0.2, 1, 1, 0.6); ball(head, 0.024, black, s * 0.067, 0.045, 0.237);
    const brow = box(head, 0.11, 0.028, 0.03, skinD, s * 0.09, 0.125, 0.21); brow.rotation.z = -s * 0.2;
  }
  ball(head, 0.088, skinD, 0, -0.025, 0.25, 1, 0.9, 1.1);
  { const m = ring(head, 0.085, 0.014, lam(0x4a1e1e), 0, -0.09, 0.19, 0.45, Math.PI * 0.8); m.rotation.z = Math.PI * 1.1; }
  box(head, 0.03, 0.045, 0.015, white, 0.045, -0.15, 0.205);
  for (const [x, y, rz, l] of [[0, 0.28, 0, 0.2], [-0.08, 0.25, 0.55, 0.16], [0.085, 0.25, -0.6, 0.15]]) cone(head, 0.045, l, hair, x, y, 0).rotation.z = rz;
  g.userData.parts = P; return g;
}

export function buildRudy(glowSprite) {   // Rudolph wie in der Serie; Schnittstelle wie buildReindeer: parts = { head, legs[4] }
  const g = new THREE.Group(), parts = { legs: [] };
  const fur = lam(0x93a0bc, 0.3), light = lam(0xf4f6fc, 0.42), horn = lam(0xa4622e, 0.32), hoof = lam(0x6a3c22, 0.2), red = lam(0xd8262c, 0.3), black = lam(0x141218, 0.05), white = lam(0xffffff, 0.5), yellow = bas(0xffd25a);
  const body = capsule(g, 0.27, 0.5, fur, 0, 0.98, -0.04); body.rotation.x = Math.PI / 2;
  ball(g, 0.25, light, 0, 0.86, 0.26, 0.92, 0.92, 1); ball(g, 0.22, light, 0, 0.82, -0.05, 0.9, 0.55, 1.9);
  for (const s of [-1, 1]) { const t = cone(g, 0.09, 0.24, light, s * 0.05, 1.18, -0.6); t.rotation.set(-0.7, 0, -s * 0.45); t.scale.z = 0.55; }
  tube(g, [[0, 1.05, 0.34], [0, 1.36, 0.52], [0, 1.68, 0.55], [0, 1.88, 0.62]], 0.12, fur); ball(g, 0.18, fur, 0, 1.05, 0.34);   // langer Hals
  { const band = ring(g, 0.285, 0.05, red, 0, 0.99, 0.17, 0); band.scale.set(0.99, 0.99, 1.6); for (let i = 0; i < 5; i++) { const a = -0.3 + i * 0.95; ball(g, 0.026, yellow, Math.cos(a) * 0.325, 0.99 + Math.sin(a) * 0.325, 0.17); } }
  const head = parts.head = joint(g, 0, 1.94, 0.64);
  ball(head, 0.18, fur, 0, 0.02, 0, 0.98, 1.05, 1); { const m = mesh(head, new THREE.CylinderGeometry(0.1, 0.14, 0.22, 16), fur, 0, -0.06, 0.16); m.rotation.x = Math.PI / 2 + 0.2; } ball(head, 0.1, fur, 0, -0.085, 0.27);
  const nose = ball(head, 0.14, bas(new THREE.Color(0xff2430).multiplyScalar(1.35)), 0, -0.055, 0.38, 1.15, 0.9, 0.95); ball(head, 0.03, bas(0xffd0d0), -0.058, 0.0, 0.487);
  if (glowSprite) { const s = glowSprite(0xff3a30, 0.55, 1.0); s.position.set(0, -0.055, 0.46); head.add(s); g.userData.noseGlow = s; }
  for (const s of [-1, 1]) {
    ball(head, 0.058, white, s * 0.075, 0.09, 0.14, 1, 1.25, 0.6); ball(head, 0.027, black, s * 0.067, 0.08, 0.178, 1, 1.15, 0.6);
    const ear = cone(head, 0.065, 0.26, light, s * 0.26, 0.08, -0.04); ear.rotation.z = -s * 1.32; ear.scale.z = 0.4;
    const beam = [[s * 0.07, 0.16, -0.03], [s * 0.13, 0.34, -0.07], [s * 0.26, 0.47, -0.08], [s * 0.34, 0.66, -0.02]];
    tube(head, beam, 0.032, horn);
    for (const [at, tip] of [[1, [s * 0.1, 0.56, 0.06]], [2, [s * 0.44, 0.53, 0.04]], [2, [s * 0.2, 0.67, -0.1]]]) { tube(head, [beam[at], [(beam[at][0] + tip[0]) / 2, (beam[at][1] + tip[1]) / 2 + 0.01, (beam[at][2] + tip[2]) / 2], tip], 0.024, horn); ball(head, 0.026, horn, ...tip); }
    ball(head, 0.032, horn, ...beam[3]);
  }
  for (const [lx, lz] of [[-0.17, 0.3], [0.17, 0.3], [-0.17, -0.36], [0.17, -0.36]]) {
    const leg = joint(g, lx, 0.86, lz); mesh(leg, new THREE.CylinderGeometry(0.085, 0.042, 0.76, 12), fur, 0, -0.38, 0); mesh(leg, new THREE.CylinderGeometry(0.048, 0.072, 0.11, 10), hoof, 0, -0.805, 0.01); parts.legs.push(leg);
  }
  g.userData.parts = parts; g.userData.nose = nose; return g;
}

export function buildThrone() {   // roter Lehnstuhl mit geschnitzter, goldverzierter Lehne; Sitzfläche bei y = 0.62
  const g = new THREE.Group();
  const red = lam(0xd2401e, 0.3), redD = lam(0xa22c14, 0.26), cushion = lam(0xb01c28, 0.3), gold = lam(0xe8b13a, 0.38);
  box(g, 1.7, 0.12, 1.35, redD, 0, 0.06, 0);
  for (const x of [-0.58, 0.58]) for (const z of [-0.42, 0.42]) { mesh(g, new THREE.CylinderGeometry(0.08, 0.1, 0.42, 10), red, x, 0.32, z); }
  box(g, 1.34, 0.14, 1.06, red, 0, 0.5, 0); box(g, 1.1, 0.09, 0.9, cushion, 0, 0.58, 0.03);
  box(g, 1.24, 1.7, 0.16, red, 0, 1.4, -0.52); box(g, 0.92, 1.3, 0.06, cushion, 0, 1.36, -0.42);
  { const sh = new THREE.Shape(); sh.moveTo(-0.74, 0); sh.lineTo(0.74, 0); sh.lineTo(0.72, 0.12); sh.bezierCurveTo(0.42, 0.14, 0.34, 0.46, 0, 0.5); sh.bezierCurveTo(-0.34, 0.46, -0.42, 0.14, -0.72, 0.12); sh.lineTo(-0.74, 0);
    mesh(g, new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }), redD, 0, 2.23, -0.62); }
  ball(g, 0.1, gold, 0, 2.78, -0.52);
  for (const s of [-1, 1]) {
    box(g, 0.14, 1.75, 0.2, redD, s * 0.68, 1.4, -0.5); ball(g, 0.09, gold, s * 0.68, 2.36, -0.5);
    box(g, 0.2, 0.12, 0.98, red, s * 0.68, 1.0, 0.02); box(g, 0.14, 0.46, 0.14, red, s * 0.68, 0.74, 0.38);
    const roll = mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.24, 14), redD, s * 0.68, 1.0, 0.5); roll.rotation.z = Math.PI / 2; ball(g, 0.045, gold, s * 0.8, 1.0, 0.5);
  }
  return g;
}

// geschwungener weißer Schnurrbart wie in der Serie (an den Kopf eines Dorfbewohners)
export function addMoustache(head) {
  const white = lam(0xfbfaf6, 0.42), at = joint(head, 0, 0.098, 0.066); at.scale.setScalar(0.75); head = at;   // direkt unter der Nase
  for (const s of [-1, 1]) {
    ball(head, 0.055, white, s * 0.05, -0.056, 0.212, 1.35, 0.8, 0.75);
    tube(head, [[s * 0.08, -0.062, 0.212], [s * 0.18, -0.085, 0.19], [s * 0.27, -0.055, 0.15], [s * 0.31, 0.015, 0.12]], 0.022, white);
    ball(head, 0.022, white, s * 0.31, 0.015, 0.12);
  }
}
