// Tiere am Nordpol: zwei Eisbären, ein Walross und vier Pinguine an einer Eisfläche, ein Husky-Gespann mit Schlitten und Wichtel auf einer
// Runde über das Feld vor der Siedlung und eine Rentierherde mit Schlitten, die hoch am Himmel kreist. Modelle aus assets/blender/arctic.py (Rückfall: schlichte Körper).
// Lokale Koordinaten wie in northpole.js (x + OX in der Welt). Zufall nur über Math.random – das Dorf bleibt unberührt.
import * as THREE from 'three';
import { pickLooked } from './look.js';
import { hasModel, instance } from './models.js';
import { buildVillager, buildReindeer } from './characters.js';
import { mergeStatic } from './geom.js';
import { DEPOT, LOOP } from './huskyrun.js';

export const ARCTIC_MODELS = ['polarbear', 'walrus', 'penguin', 'husky'];
export const ICE = { x: 23, z: 26, r: 6.4 };
const BEARS = [{ x: -31, z: -28, r: 4.5 }, { x: -23, z: -24, r: 4 }];

const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LINES = {
  bear: ['*brummt gemütlich* Hrrrm …', '*stupst dich vorsichtig mit der Nase an*', '*schließt zufrieden die Augen*', 'Brumm. Dein Pelz ist aber dünn!'],
  walrus: ['*prustet in seinen Schnurrbart*', 'Hrrrumpf! Genau da juckt es.', '*klatscht mit der Flosse aufs Eis*', '*gähnt mit wackelnden Stoßzähnen*'],
  penguin: ['Quäk! *flattert mit den Flügeln*', '*verbeugt sich höflich*', 'Gak gak! Magst du mit rutschen?', '*watschelt im Kreis vor Freude*'],
  husky: ['Wuff! *wedelt wie verrückt*', '*leckt dir über den Handschuh*', 'Auuuu-huuu! 🐺', '*lehnt sich fest an dein Bein*'],
};
const NAMES = { bear: ['Eisbär Bruno', 'Eisbär Flocke'], walrus: ['Walross Waldemar'], penguin: ['Pinguin Pip', 'Pinguin Fine', 'Pinguin Oskar', 'Pinguin Mimi'], husky: ['Husky Balto', 'Husky Nanuk', 'Husky Luna', 'Husky Yuki'] };
const ELF_DRIVE = '🛷 Husky-Schlitten selbst lenken';
const ELF_SLED = ['Mush, mush! … ach, sie wollen lieber schmusen.', 'Balto läuft vorne links, der weiß immer den Weg.', 'Diese Pakete müssen heute noch in die Werkstatt!', 'Halt dich gut fest … nein, heute nehmen wir noch niemanden mit.'];
const PET = { bear: '🐻‍❄️ Eisbär streicheln', walrus: '🦭 Walross streicheln', penguin: '🐧 Pinguin streicheln', husky: '🐕 Husky streicheln' };
const SAY_Y = { bear: -0.35, walrus: -0.55, penguin: -1.05, husky: -0.9 };   // Höhe der Sprechblase gegenüber der eines Dorfbewohners
const HEART_Y = { bear: 1.75, walrus: 1.6, penguin: 1.1, husky: 1.25 };

export function createArctic(env) {
  const { scene, OX, player, audio, say, onThing, glow, softTex, CIRC } = env;
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const animals = [], hearts = [], breath = [];
  let team = null, herd = null;
  // Runde des Gespanns in gleichen Abständen (Laufweg s ab der Station)
  const way = (() => { const c = new THREE.CatmullRomCurve3(LOOP.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'); c.arcLengthDivisions = 800; return { len: c.getLength(), P: c.getSpacedPoints(400).slice(0, 400) }; })();

  // ---------- Figuren ----------
  function fallback(kind) {
    const g = new THREE.Group(), parts = { legs: [] };
    const [col, bw, bh, bl, by] = { polarbear: [0xf2eee2, 0.7, 0.7, 1.6, 0.8], walrus: [0x8f6652, 0.95, 0.75, 1.7, 0.42], penguin: [0x232838, 0.38, 0.55, 0.34, 0.36], husky: [0x6a7082, 0.32, 0.34, 0.75, 0.48] }[kind];
    const ball = (p, r, c, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), lam(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); p.add(m); return m; };
    ball(g, 0.5, col, 0, by, 0, bw, bh, bl);
    parts.head = new THREE.Group(); parts.head.position.set(0, by + bh * 0.4, bl * 0.4); g.add(parts.head);
    const hr = bh * (kind === 'penguin' ? 0.28 : 0.35); ball(parts.head, hr, col, 0, hr * 0.5, hr * 0.5); ball(parts.head, hr * 0.25, 0x17141a, 0, hr * 0.45, hr * 1.5);
    if (kind === 'penguin') { ball(g, 0.5, 0xf6f5ef, 0, by - 0.03, 0.07, 0.27, 0.43, 0.2); parts.wingL = new THREE.Group(); parts.wingR = new THREE.Group(); parts.footL = new THREE.Group(); parts.footR = new THREE.Group(); for (const [p, s] of [[parts.wingL, 1], [parts.wingR, -1]]) { p.position.set(s * 0.19, 0.55, 0); ball(p, 0.1, col, s * 0.03, -0.16, 0, 0.3, 1.7, 0.8); g.add(p); } for (const [p, s] of [[parts.footL, 1], [parts.footR, -1]]) { p.position.set(s * 0.09, 0.1, 0); ball(p, 0.07, 0xee8a24, 0, -0.07, 0.08, 0.9, 0.4, 1.7); g.add(p); } }
    if (kind === 'polarbear' || kind === 'husky') for (const [x, z] of [[0.3, 0.32], [-0.3, 0.32], [0.3, -0.32], [-0.3, -0.32]]) { const leg = new THREE.Group(); leg.position.set(x * bw, by - bh * 0.2, z * bl); const m = new THREE.Mesh(new THREE.CylinderGeometry(bw * 0.15, bw * 0.13, by - bh * 0.2, 8), lam(col)); m.position.y = -(by - bh * 0.2) / 2; leg.add(m); g.add(leg); parts.legs.push(leg); }
    g.userData.parts = parts; return g;
  }
  // Abseits der Laternen schluckt die Polarnacht die Farben: das Fell leuchtet ganz leicht von selbst (je Art eigenes Material)
  const SELF = { polarbear: 0x5e5748, walrus: 0x24140e, penguin: 0x101218, husky: 0x1e2028 }, lit = new Map();
  function brighten(g, kind) { g.traverse((o) => { if (!o.isMesh || !o.material.emissive) return; const k = kind + o.material.uuid; let m = lit.get(k); if (!m) { m = o.material.clone(); m.emissive.set(o.material.name === 'fur' ? SELF[kind] : 0x141414); lit.set(k, m); } o.material = m; }); }
  function creature(kind) {
    if (!hasModel(kind)) return fallback(kind);
    const g = new THREE.Group(), m = instance(kind); g.add(m); g.updateMatrixWorld(true);
    const N = (n) => m.getObjectByName(n), head = N('head');
    for (const n of ['nose', 'eyes', 'shine', 'tusks', 'beak', 'face']) { const o = N(n); if (o) head.attach(o); }
    brighten(g, kind);
    g.userData.parts = { head, tail: N('tail'), legs: ['legFL', 'legFR', 'legBL', 'legBR'].map(N).filter(Boolean), wingL: N('wingL'), wingR: N('wingR'), footL: N('footL'), footR: N('footR') };
    return g;
  }
  function animal(kind, i, g, extra) {
    const a = { kind, g, P: g.userData.parts, ph: Math.random() * 6, t: 1 + Math.random() * 4, state: 'idle', pet: 0, hop: 0, pets: 0, name: NAMES[kind][i % NAMES[kind].length], ...extra };
    a.fig = { name: a.name, g: { position: new THREE.Vector3() }, snowman: false, set hop(v) { a.hop = v; }, set wave(v) { /* Tiere winken nicht */ } };
    animals.push(a); return a;
  }

  // ---------- Bau ----------
  function build() {
    // Eisfläche mit Schneerand und ein paar Eisbrocken
    { const ice = new THREE.Mesh(new THREE.CircleGeometry(ICE.r, 44).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ map: iceTex(), color: 0xffffff, specular: 0x1c2c40, shininess: 30, emissive: 0x0e2438, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      ice.position.set(OX + ICE.x, 0.015, ICE.z); scene.add(ice);
      const deco = new THREE.Group(); deco.position.set(OX + ICE.x, 0, ICE.z); scene.add(deco);
      const snowM = lam(0xeef3ff, { flatShading: true }), iceM = lam(0xbfe4ff, { emissive: 0x1b3f5c, flatShading: true });
      for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283; if (Math.abs(angDiff(a, 3.9)) < 0.45) continue;   // Zugang vom Platz her bleibt frei
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34 + (i % 3) * 0.08, 0), snowM); m.position.set(Math.cos(a) * (ICE.r + 0.2), 0.02, Math.sin(a) * (ICE.r + 0.2)); m.scale.y = 0.55; m.rotation.y = i * 2.1; deco.add(m); }
      for (const [x, z, s] of [[4.9, 2.6, 1], [5.4, 1.2, 0.6], [-1.2, 5.6, 0.75]]) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8 * s, 0), iceM); m.position.set(x, 0.4 * s, z); m.scale.y = 1.4; m.rotation.set(0.2, x, 0.15); deco.add(m); CIRC.push([ICE.x + x, ICE.z + z, 0.65 * s]); }
      mergeStatic(deco); }
    // Walross: liegt auf dem Eis, Blick zum Platz
    { const g = creature('walrus'); g.position.set(OX + ICE.x + 1.8, 0.02, ICE.z + 1.4); g.rotation.y = -2.2; scene.add(g);
      animal('walrus', 0, g, { x: ICE.x + 1.8, z: ICE.z + 1.4, yaw: -2.2 });
      for (const [d, r] of [[0.55, 0.75], [-0.55, 0.7]]) CIRC.push([ICE.x + 1.8 + Math.sin(-2.2) * d, ICE.z + 1.4 + Math.cos(-2.2) * d, r]); }
    for (let i = 0; i < 4; i++) { const a = 2.6 + i * 1.05, x = ICE.x + Math.cos(a) * 3.2, z = ICE.z + Math.sin(a) * 3.2, g = creature('penguin'); if (i === 3) g.scale.setScalar(0.72); g.position.set(OX + x, 0.02, z); g.rotation.y = Math.random() * 6; scene.add(g);
      animal('penguin', i, g, { x, z, tx: x, tz: z, area: { x: ICE.x - 0.6, z: ICE.z - 0.4, r: 4.8 }, slide: 0, rad: 0.28 }); }
    BEARS.forEach((A, i) => { const x = A.x + (i ? 1 : -1), z = A.z, g = creature('polarbear'); g.scale.setScalar(i ? 0.88 : 1.05); g.position.set(OX + x, 0, z); g.rotation.y = i ? -0.6 : 1.1; scene.add(g);
      animal('bear', i, g, { x, z, tx: x, tz: z, area: A, rad: i ? 0.75 : 0.9 }); });
    buildTeam(); buildHerd();
    for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex(), transparent: true, opacity: 0, depthWrite: false })); s.scale.set(0.2, 0.2, 1); s.visible = false; s.userData = { life: 0, v: new THREE.Vector3() }; scene.add(s); hearts.push(s); }
  }
  function iceTex() { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), gr = g.createRadialGradient(256, 256, 20, 256, 256, 256); gr.addColorStop(0, '#6fb2dc'); gr.addColorStop(0.7, '#8fc8ea'); gr.addColorStop(0.9, '#c4e4f6'); gr.addColorStop(1, '#eef6ff'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(235,248,255,${0.05 + Math.random() * 0.12})`; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 10 + Math.random() * 60, 4 + Math.random() * 20, Math.random() * 3, 0, 7); g.fill(); }
    g.lineCap = 'round'; for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(255,255,255,${0.18 + Math.random() * 0.35})`; g.lineWidth = 0.7 + Math.random() * 1.2; g.beginPath(); const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 110, a = Math.random() * 6.28; g.arc(x, y, r, a, a + 0.3 + Math.random() * 0.9); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  let _heart = null;
  function heartTex() { if (_heart) return _heart; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#ff5f86'; g.beginPath(); g.moveTo(32, 56); g.bezierCurveTo(-6, 30, 8, 2, 32, 18); g.bezierCurveTo(56, 2, 70, 30, 32, 56); g.fill(); _heart = new THREE.CanvasTexture(c); _heart.colorSpace = THREE.SRGBColorSpace; return _heart; }

  // ---------- Husky-Gespann ----------
  function buildTeam() {
    const wood = lam(0x8a5a32), dark = lam(0x4a2f1c), red = lam(0xb2262e), line = lam(0x5a2a1a);
    const sled = new THREE.Group(); scene.add(sled);
    const box = (p, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
    const body = new THREE.Group(); sled.add(body);
    for (const s of [-1, 1]) { box(body, 0.07, 0.07, 2.2, dark, s * 0.36, 0.06, -0.05); box(body, 0.07, 0.07, 0.4, dark, s * 0.36, 0.17, 1.17).rotation.x = -0.6; for (const z of [-0.45, 0.2, 0.75]) box(body, 0.05, 0.3, 0.05, wood, s * 0.34, 0.24, z); box(body, 0.06, 0.06, 1.5, wood, s * 0.38, 0.62, 0.12); box(body, 0.06, 0.85, 0.06, wood, s * 0.34, 0.7, -0.62).rotation.x = -0.12; }
    box(body, 0.74, 0.07, 1.4, wood, 0, 0.4, 0.14); box(body, 0.76, 0.07, 0.07, dark, 0, 1.12, -0.68); box(body, 0.74, 0.3, 0.05, red, 0, 0.57, 0.82);
    for (const [x, y, z, s, c] of [[-0.14, 0.62, 0.35, 0.34, 0x2f6fb3], [0.18, 0.58, 0.05, 0.27, 0xc4262e], [0.02, 0.6, -0.28, 0.3, 0x2f9e66]]) { box(body, s, s, s, lam(c), x, y, z).rotation.y = x * 3; box(body, s + 0.01, s + 0.01, 0.05, lam(0xffd25a), x, y, z).rotation.y = x * 3; }
    { const sack = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), lam(0x8a6a48)); sack.position.set(0.05, 0.78, 0.5); sack.scale.set(1, 0.85, 0.9); body.add(sack); }
    for (const s of [-1, 1]) { box(body, 0.1, 0.14, 0.1, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc870).multiplyScalar(1.8) }), s * 0.4, 0.78, 0.84); const gl = glow(0xffc070, 0.55, 1.2); gl.position.set(s * 0.4, 0.78, 0.86); body.add(gl); }
    mergeStatic(body);
    const elf = buildVillager({ coat: 0x2f6fb3, hat: 0xc4262e, scarf: 0xffd25a, hair: 0xc9a45a }); elf.scale.setScalar(0.62); elf.position.set(0, 0.13, -0.95); sled.add(elf);
    { const P = elf.userData.parts; if (P.armL) { P.armL.rotation.x = P.armR.rotation.x = -1.15; } }
    const dogs = [[3.15, 0.42], [3.15, -0.42], [1.75, 0.42], [1.75, -0.42]].map(([ahead, side], i) => {
      const g = creature('husky'); const tintC = [0xffffff, 0xffe2c4, 0xdfe8ff, 0xfff6e8][i];
      g.traverse((o) => { if (o.isMesh && o.material.name === 'fur') { o.material = o.material.clone(); o.material.color.set(tintC); } });
      scene.add(g); return animal('husky', i, g, { x: 0, z: 0, ahead, side, rad: 0.38 });
    });
    // Kufenspuren entlang der Runde
    { const pos = [], idx = [], n = way.P.length, q = {}; for (const off of [-0.4, 0.4]) { const b = pos.length / 3; for (let i = 0; i <= n; i++) for (const w of [-0.07, 0.07]) { loopPt(i / n * way.len, off + w, q); pos.push(OX + q.x, 0.02, q.z); } for (let i = 0; i < n; i++) { const a = b + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x97a8d4, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); }
    // Station: Schild am Wegende
    { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#6a4326'; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#e8b13a'; g.lineWidth = 10; g.strokeRect(10, 10, 492, 140); g.fillStyle = '#fbf6ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 62px Georgia, serif'; g.fillText('Husky-Station', 256, 84, 460);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const s = new THREE.Group(), face = new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }); s.position.set(OX + DEPOT.x + 2.4, 0, DEPOT.z - 3.4); s.rotation.y = Math.PI / 2 - 0.25; scene.add(s);
      for (const x of [-0.85, 0.85]) box(s, 0.1, 1.75, 0.1, dark, x, 0.87, 0);
      const b = new THREE.Mesh(new THREE.BoxGeometry(2, 0.62, 0.07), [dark, dark, dark, dark, face, face]); b.position.set(0, 1.35, 0.07); s.add(b);
      box(s, 2.1, 0.1, 0.2, new THREE.MeshLambertMaterial({ color: 0xe9f1ff }), 0, 1.71, 0.05);
      for (const x of [-0.85, 0.85]) CIRC.push([DEPOT.x + 2.4 + Math.cos(s.rotation.y) * x, DEPOT.z - 3.4 - Math.sin(s.rotation.y) * x, 0.3]); }
    const lines = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1), line); m.frustumCulled = false; scene.add(m); return m; });
    team = { sled, elf, dogs, lines, manual: false, s: 0, speed: 0, rest: 14, x: 0, z: 0 };
    placeTeam();
  }
  // Punkt auf der Runde: s = Bogenlänge, side = Versatz nach außen
  function loopPt(s, side, out) {
    const n = way.P.length, f = (((s / way.len) % 1) + 1) % 1 * n, i = Math.floor(f) % n, t = f - Math.floor(f), a = way.P[i], b = way.P[(i + 1) % n], z = way.P[(i + n - 1) % n], c = way.P[(i + 2) % n];
    let tx = (b.x - z.x) * (1 - t) + (c.x - a.x) * t, tz = (b.z - z.z) * (1 - t) + (c.z - a.z) * t; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    out.x = a.x + (b.x - a.x) * t + tz * side; out.z = a.z + (b.z - a.z) * t - tx * side; out.yaw = Math.atan2(tx, tz); return out;
  }
  const _p = {}, _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function stretch(m, a, b) { m.position.addVectors(a, b).multiplyScalar(0.5); m.scale.z = a.distanceTo(b); m.lookAt(b); }
  function placeTeam() {
    const T = team; loopPt(T.s, 0, _p); T.x = _p.x; T.z = _p.z; T.sled.position.set(OX + _p.x, 0, _p.z); T.sled.rotation.y = _p.yaw;
    for (const d of T.dogs) { loopPt(T.s + d.ahead, d.side, _p); d.x = _p.x; d.z = _p.z; d.yaw = _p.yaw; d.g.position.x = OX + _p.x; d.g.position.z = _p.z; d.g.rotation.y = _p.yaw; }
    const mid = (s, out) => { loopPt(s, 0, _p); return out.set(OX + _p.x, 0.5, _p.z); };
    stretch(T.lines[0], mid(T.s + 1.05, _a), mid(T.s + 1.75, _b)); stretch(T.lines[1], mid(T.s + 1.75, _a), mid(T.s + 3.15, _b));
  }
  function animDogs(t, dt, speed) {
    const k = Math.min(1, speed / 1.6);
    for (const [i, d] of team.dogs.entries()) {
      const P = d.P; d.ph += dt * (k > 0.05 ? 5 + speed * 3.4 : 1.5);
      const s = Math.sin(d.ph + (i % 2) * 0.9) * 0.75 * k;
      if (P.legs.length === 4) { P.legs[0].rotation.x = s; P.legs[1].rotation.x = s * 0.7; P.legs[2].rotation.x = -s; P.legs[3].rotation.x = -s * 0.7; }
      d.g.position.y = Math.abs(Math.sin(d.ph)) * 0.05 * k + (d.hop > 0 ? Math.sin((1 - d.hop) * Math.PI) * 0.25 : 0);
      if (P.tail) P.tail.rotation.z = Math.sin(t * (d.pet > 0 ? 17 : k > 0.05 ? 6 : 2.4) + i) * (d.pet > 0 ? 0.55 : 0.2);
      if (P.head) { P.head.rotation.x = d.pet > 0 ? -0.35 : k > 0.05 ? 0.12 + Math.sin(d.ph) * 0.05 : Math.sin(t * 0.7 + i * 2) * 0.12; P.head.rotation.y = k > 0.05 || d.pet > 0 ? 0 : Math.sin(t * 0.45 + i * 1.7) * 0.45; }
    }
  }
  // Selbst lenken (huskyrun.js): das Gespann folgt dem Fahrer statt der Runde, der Wichtel schaut vom Rand zu
  const rig = {
    manual(on) {
      const T = team; T.manual = on;
      if (on) { scene.add(T.elf); T.elf.position.set(OX + DEPOT.x + 1.6, 0, DEPOT.z + 2.6); T.elf.rotation.set(0, -1.8, 0); }
      else { T.s = 0; T.rest = 14; T.speed = 0; T.sled.add(T.elf); T.elf.position.set(0, 0.13, -0.95); T.elf.rotation.set(0, 0, 0); placeTeam(); }
      const P = T.elf.userData.parts; if (P.armL) { P.armL.rotation.x = P.armR.rotation.x = on ? 0 : -1.15; P.armR.rotation.z = 0; }
    },
    place(x, z, h, speed, dt = 0, steer = 0) {
      const T = team; T.x = x; T.z = z; T.speed = speed; T.sled.position.set(OX + x, 0, z); T.sled.rotation.y = h;
      const pos = (ahead, side, out) => { const a = h - steer * 0.28 * (ahead / 3.15); return out.set(OX + x + Math.sin(a) * ahead + Math.cos(a) * side, 0.5, z + Math.cos(a) * ahead - Math.sin(a) * side); };
      for (const d of T.dogs) { pos(d.ahead, d.side, _a); d.x = _a.x - OX; d.z = _a.z; d.yaw = h - steer * 0.35; d.g.position.x = _a.x; d.g.position.z = _a.z; d.g.rotation.y = d.yaw; }
      stretch(T.lines[0], pos(1.05, 0, _a), pos(1.75, 0, _b)); stretch(T.lines[1], pos(1.75, 0, _a), pos(3.15, 0, _b));
      animDogs(performance.now() / 1000, dt, speed);
      const P = T.elf.userData.parts; if (P.armR) { P.armR.rotation.x = 0.55; P.armR.rotation.z = 2.4 + Math.sin(performance.now() / 90) * 0.35; }
    },
    say(text) { const T = team; T.elfFig ||= elfFigure(); T.elf.getWorldPosition(T.elfFig.g.position); T.elfFig.g.position.y -= 0.7; say(T.elfFig, text); },
    bark() { const d = pick(team.dogs); d.fig.g.position.set(d.g.position.x, d.g.position.y + SAY_Y.husky, d.g.position.z); say(d.fig, pick(['Wuff!', 'Wuff wuff!', 'Auuu! 🐺'])); },
  };
  function tickTeam(t, dt) {
    if (team.manual) return;
    const T = team, q = { x: player.x - OX, z: player.z };
    // Steht man nah beim Gespann, hält es an (und lässt sich streicheln); nach jeder Runde wartet es an der Station
    const near = [...T.dogs, T].some((d) => Math.hypot(d.x - q.x, d.z - q.z) < 2.7);
    if (T.rest > 0) T.rest -= dt;
    const left = way.len - T.s % way.len, want = near || T.rest > 0 ? 0 : Math.min(3.2, 0.35 + left * 0.8);
    T.speed += (want - T.speed) * Math.min(1, dt * (want ? 1.2 : 4)); if (T.speed < 0.02) T.speed = 0;
    if (T.speed * dt >= left) { T.s = 0; T.speed = 0; T.rest = 14; } else T.s += T.speed * dt;
    placeTeam();
    animDogs(t, dt, T.speed);
    const P = T.elf.userData.parts; if (P.head) P.head.rotation.y = near ? angDiff(T.sled.rotation.y, Math.atan2(player.x - T.sled.position.x, player.z - T.sled.position.z)) * 0.6 : Math.sin(t * 0.6) * 0.15;
  }

  const elfFigure = () => ({ name: 'Schlittenwichtel Pelle', g: { position: new THREE.Vector3() }, snowman: false, set hop(v) {}, set wave(v) {} });
  function talkElf() {
    const T = team; T.elfFig ||= elfFigure();
    T.elf.getWorldPosition(T.elfFig.g.position); T.elfFig.g.position.y -= 0.7; say(T.elfFig, pick(ELF_SLED)); audio?.pop?.(); env.focus?.(T.elf, 'wave', { dur: 1.8 }); return true;
  }
  const elfDist = () => { if (!team) return 99; team.elf.getWorldPosition(_a); return Math.hypot(_a.x - player.x, _a.z - player.z); };

  // ---------- Fliegende Rentiere mit Schlitten hoch am Himmel ----------
  function buildHerd() {
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; scene.add(g);
    const deer = [[-0.8, 2.9], [0.8, 2.9], [-0.8, 5.2], [0.8, 5.2], [0, 7.6]].map(([x, z], i) => { const d = buildReindeer(i === 4); d.position.set(x, 0, z); g.add(d); return { g: d, P: d.userData.parts, ph: i * 1.3 }; });
    let s = env.part('np_sleigh');
    if (!s) { s = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 3.2), lam(0xc4262e)); m.position.y = 0.8; s.add(m); }
    s.position.z = -0.4; g.add(s);
    const driver = buildVillager({ coat: 0x2f9e66, hat: 0xc4262e, scarf: 0xffffff, hair: 0x6a4a30 }); driver.scale.setScalar(0.75); driver.position.set(0, 0.55, -0.9); g.add(driver);
    const rein = lam(0x5a2a1a); for (const x of [-0.75, 0.75]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 6.4), rein); r.position.set(x, 0.95, 4); g.add(r); }
    const under = glow(0xffdf9a, 0.28, 13); under.position.set(0, 0.6, 3); g.add(under);
    const trail = []; for (let i = 0; i < 22; i++) { const k = i / 21, sp = glow(i % 3 ? 0xffd27a : 0xfff1cf, 0.8 * (1 - k) ** 1.3, 1.5 * (1 - k * 0.65)); scene.add(sp); trail.push(sp); }
    g.scale.setScalar(1.25);
    herd = { g, deer, trail, a: 1.2 };
    placeHerd(0);
  }
  let dip = 0, dipLeft = 0;   // nach dem Läuten: tiefer und enger über den Platz
  const skyPt = (a, out) => out.set(OX + Math.cos(a) * (44 - 14 * dip), 23 + Math.sin(a * 2 + 0.6) * 4 - 13 * dip, -6 + Math.sin(a) * (36 - 12 * dip));
  function placeHerd(t) {
    const H = herd; skyPt(H.a, H.g.position); skyPt(H.a + 0.02, _b); _b.sub(H.g.position).normalize();
    H.g.rotation.set(-Math.asin(_b.y), Math.atan2(_b.x, _b.z), -0.22);
    for (const [i, s] of H.trail.entries()) { skyPt(H.a - 0.07 - i * 0.017, s.position); s.position.y += 0.8 + Math.sin(i * 4.1 + t * 3) * 0.35; s.position.x += Math.sin(i * 12.9 + t * 2) * 0.35; }
  }
  function tickHerd(t, dt) {
    dipLeft = Math.max(0, dipLeft - dt); dip += ((dipLeft > 0 ? 1 : 0) - dip) * Math.min(1, dt * 0.7);
    herd.a += dt * (0.135 + 0.05 * dip); placeHerd(t);
    for (const d of herd.deer) { const s = Math.sin(t * 7 + d.ph); d.g.position.y = Math.sin(t * 3.5 + d.ph) * 0.22; if (d.P.legs) { d.P.legs[0].rotation.x = d.P.legs[1].rotation.x = -0.5 + s * 0.65; d.P.legs[2].rotation.x = d.P.legs[3].rotation.x = 0.5 - s * 0.65; } if (d.P.head) d.P.head.rotation.x = -0.1 + s * 0.06; }
  }

  // ---------- Verhalten ----------
  function tickWalker(a, t, dt) {
    const P = a.P, dx = player.x - OX - a.x, dz = player.z - a.z, dp = Math.hypot(dx, dz), bear = a.kind === 'bear';
    a.t -= dt; let moving = false;
    const close = dp < (bear ? 3.6 : 1.8);
    if (a.pet > 0 || close) { a.state = 'idle'; a.slide = 0; a.t = Math.max(a.t, 1.5); a.yaw = a.g.rotation.y + angDiff(a.g.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * (bear ? 2 : 4)); a.g.rotation.y = a.yaw; }
    else if (a.state === 'idle') {
      if (a.t <= 0) { for (let k = 0; k < 20; k++) { const w = Math.random() * 6.283, r = Math.sqrt(Math.random()) * a.area.r, x = a.area.x + Math.cos(w) * r, z = a.area.z + Math.sin(w) * r; if (!free(x, z, a)) continue; a.tx = x; a.tz = z; a.state = 'walk'; a.t = 14; a.slide = !bear && Math.random() < 0.28 ? 1 : 0; break; } if (a.state === 'idle') a.t = 2; }
    } else {
      const ex = a.tx - a.x, ez = a.tz - a.z, ed = Math.hypot(ex, ez), v = bear ? 0.75 : a.slide ? 2.4 : 0.5;
      if (ed < 0.2 || a.t <= 0) { a.state = 'idle'; a.slide = 0; a.t = 2 + Math.random() * 6; }
      else { a.g.rotation.y += angDiff(a.g.rotation.y, Math.atan2(ex, ez)) * Math.min(1, dt * 3);
        const nx = a.x + Math.sin(a.g.rotation.y) * v * dt, nz = a.z + Math.cos(a.g.rotation.y) * v * dt;
        if (free(nx, nz, a) || !free(a.x, a.z, a)) { a.x = nx; a.z = nz; moving = true; } else { a.state = 'idle'; a.t = 0.6; } }
    }
    a.ph += dt * (moving ? (bear ? 3.4 : 9) : 1.4);
    const sliding = moving && a.slide, hop = a.hop > 0 ? Math.sin((1 - a.hop) * Math.PI) * (bear ? 0.12 : 0.25) : 0;
    a.tilt = (a.tilt || 0) + ((sliding ? 1.38 : 0) - (a.tilt || 0)) * Math.min(1, dt * 6);
    a.g.position.set(OX + a.x, (bear ? 0 : 0.02 + a.tilt * 0.12) + hop, a.z);
    if (bear) {
      const s = moving ? Math.sin(a.ph) * 0.42 : 0;
      if (P.legs.length === 4) { P.legs[0].rotation.x = P.legs[3].rotation.x = s; P.legs[1].rotation.x = P.legs[2].rotation.x = -s; }
      if (P.head) { P.head.rotation.x = a.pet > 0 ? -0.3 + Math.sin(t * 5) * 0.08 : moving ? 0.14 + Math.sin(a.ph) * 0.05 : 0.08 + Math.sin(a.ph * 0.7) * 0.16; P.head.rotation.y = moving || close ? 0 : Math.sin(a.ph * 0.4) * 0.4; P.head.rotation.z = a.pet > 0 ? Math.sin(t * 2.4) * 0.18 : 0; }
    } else {
      a.g.rotation.order = 'YXZ'; a.g.rotation.x = a.tilt; a.g.rotation.z = moving && !sliding ? Math.sin(a.ph) * 0.17 : 0;
      const flap = a.pet > 0 ? 0.7 + Math.sin(t * 19) * 0.55 : sliding ? 0.75 : moving ? 0.22 + Math.sin(a.ph) * 0.1 : Math.max(0, Math.sin(t * 0.9 + a.ph) - 0.8) * 3;
      if (P.wingL) { P.wingL.rotation.z = flap; P.wingR.rotation.z = -flap; }
      if (P.footL) { P.footL.rotation.x = moving && !sliding ? Math.max(0, Math.sin(a.ph)) * -0.5 : 0; P.footR.rotation.x = moving && !sliding ? Math.max(0, -Math.sin(a.ph)) * -0.5 : 0; }
      if (P.head) { P.head.rotation.x = a.pet > 0 ? -0.25 : -a.tilt * 0.75; P.head.rotation.y = moving || close ? 0 : Math.sin(t * 0.8 + a.ph) * 0.5; }
    }
  }
  // frei für ein wanderndes Tier: im eigenen Gebiet, nicht in Hindernissen und nicht in Artgenossen
  function free(x, z, a) {
    if (Math.hypot(x - a.area.x, z - a.area.z) > a.area.r + 0.1) return false;
    if (CIRC.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r + a.rad * 0.8)) return false;
    return !animals.some((o) => o !== a && o.rad && Math.hypot(o.x - x, o.z - z) < o.rad + a.rad && Math.hypot(o.x - x, o.z - z) < Math.hypot(o.x - a.x, o.z - a.z));
  }
  function tickWalrus(a, t, dt) {
    const P = a.P, dx = player.x - OX - a.x, dz = player.z - a.z, near = Math.hypot(dx, dz) < 5;
    a.ph += dt; a.g.scale.set(1 + Math.sin(a.ph * 1.3) * 0.008, 1 + Math.sin(a.ph * 1.3) * 0.022, 1);
    a.g.position.y = 0.02 + (a.hop > 0 ? Math.sin((1 - a.hop) * Math.PI) * 0.07 : 0);
    if (!P.head) return;
    const look = near ? Math.max(-0.75, Math.min(0.75, angDiff(a.yaw, Math.atan2(dx, dz)))) : Math.sin(a.ph * 0.3) * 0.35;
    P.head.rotation.y += (look - P.head.rotation.y) * Math.min(1, dt * 2.5);
    P.head.rotation.x = a.pet > 0 ? -0.28 + Math.sin(t * 6) * 0.12 : near ? -0.06 : 0.12 + Math.sin(a.ph * 0.55) * 0.14;
  }

  const _belly = new THREE.Quaternion(), _side = new THREE.Vector3(1, 0, 0);
  const racers = {
    flap(i, t) { const P = animals.filter((o) => o.kind === 'penguin')[i].P; if (P.wingL) { P.wingL.rotation.z = 0.8 + Math.sin(t * 14 + i) * 0.6; P.wingR.rotation.z = -P.wingL.rotation.z; } },
    begin(n) {
      const P = animals.filter((a) => a.kind === 'penguin');
      P.forEach((a, i) => { a.home = { x: a.x, z: a.z }; a.racing = i < n; a.watching = i >= n; a.state = 'idle'; a.slide = 0; a.pet = 0;
        if (a.watching) { const w = 3.9 + (i === n ? -0.62 : 0.72); a.x = ICE.x + Math.cos(w) * 7.35; a.z = ICE.z + Math.sin(w) * 7.35; a.g.position.set(OX + a.x, 0.02, a.z); a.g.rotation.set(0, Math.atan2(ICE.x - a.x, ICE.z - a.z), 0); } });
    },
    place(i, x, z, yaw, v, t, y = 0, tilt = null) {   // tilt = Lage der Bahn (Quaternion) statt der Blickrichtung yaw
      const a = animals.filter((o) => o.kind === 'penguin')[i]; a.x = x; a.z = z;
      const k = Math.min(1, v / 1.5); a.g.rotation.order = 'YXZ'; if (tilt) a.g.quaternion.copy(tilt).multiply(_belly.setFromAxisAngle(_side, 1.38 * k)); else a.g.rotation.set(1.38 * k, yaw, 0); a.g.position.set(OX + x, y + 0.02 + 0.166 * k, z);
      const P = a.P; if (P.wingL) { P.wingL.rotation.z = 0.7 + Math.sin(t * 17 + i) * 0.45 * k; P.wingR.rotation.z = -P.wingL.rotation.z; } if (P.head) P.head.rotation.set(-1.0 * k, 0, 0);
    },
    end() { for (const a of animals) if (a.kind === 'penguin' && a.home) { a.x = a.home.x; a.z = a.home.z; a.racing = a.watching = false; a.tilt = 0; a.g.rotation.set(0, a.g.rotation.y, 0); a.g.position.set(OX + a.x, 0.02, a.z); a.t = 1; delete a.home; } },
  };
  function cheer(a, t) { const P = a.P; if (P.wingL) { P.wingL.rotation.z = 0.8 + Math.sin(t * 14 + a.ph) * 0.6; P.wingR.rotation.z = -P.wingL.rotation.z; } a.g.position.y = 0.02 + Math.max(0, Math.sin(t * 6 + a.ph)) * 0.12; }

  function update(t, dt) {
    if (!team) return;
    tickTeam(t, dt);
    for (const a of animals) { a.pet = Math.max(0, a.pet - dt); a.hop = Math.max(0, a.hop - dt * 2); if (a.racing) continue; if (a.watching) cheer(a, t); else if (a.kind === 'bear' || a.kind === 'penguin') tickWalker(a, t, dt); else if (a.kind === 'walrus') tickWalrus(a, t, dt); }
    tickHerd(t, dt);
    for (const s of hearts) { if (!s.visible) continue; const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; } s.position.addScaledVector(u.v, dt); s.material.opacity = Math.min(1, u.life * 1.5); }
  }

  // ---------- Streicheln, Glöckchen, Kollision ----------
  const roots = () => (team ? [...animals.map((a) => a.g), team.elf] : []);
  function tap(under, dist) {
    const a = animals.find((x) => under(x.g)); if (a) { if (dist < 7) pet(a); else { a.hop = 1; a.pet = 1; a.fig.g.position.set(a.g.position.x, a.g.position.y + SAY_Y[a.kind], a.g.position.z); say(a.fig, pick(LINES[a.kind])); } return true; }
    return team && under(team.elf) ? talkElf() : false;
  }
  const reach = { bear: 2.3, walrus: 2.4, penguin: 1.4, husky: 1.5 }, wide = { bear: 0.9, walrus: 1.0, penguin: 0.35, husky: 0.45 };
  function nearest() {
    const q = { x: player.x - OX, z: player.z, yaw: player.yaw, pitch: player.pitch };   // in Reichweite und angeschaut
    return pickLooked(q, animals.map((a) => [Math.hypot(a.x - q.x, a.z - q.z) < reach[a.kind] * 1.1 && a, a.x, a.z, wide[a.kind]]));
  }
  function pet(a = nearest()) {
    if (!a) return false;
    a.pet = env.focus?.(a.g, 'pet', { body: a.kind }) ? 4.2 : 3; a.hop = 1; a.pets++;
    a.fig.g.position.set(a.g.position.x, a.g.position.y + SAY_Y[a.kind], a.g.position.z); say(a.fig, pick(LINES[a.kind]));
    let n = 0; for (const s of hearts) { if (s.visible) continue; s.visible = true; s.position.set(a.g.position.x + (Math.random() - 0.5) * 0.5, HEART_Y[a.kind] + n * 0.14, a.g.position.z + (Math.random() - 0.5) * 0.5); s.userData.life = 1.2 + n * 0.25; s.userData.v.set((Math.random() - 0.5) * 0.2, 0.45, (Math.random() - 0.5) * 0.2); if (++n >= 4) break; }
    if (a.kind === 'bear' || a.kind === 'walrus') audio?.from?.('arktis', a.g, () => audio.grunt(a.kind === 'bear' ? 0.55 : 0.4)); else audio?.pop?.();
    onThing?.('np-animal', { kind: a.kind, name: a.name, n: a.pets });
    return true;
  }
  const act = { label: '', action: () => pet() };
  const acts = Object.fromEntries(Object.entries(PET).map(([k, label]) => [k, { ...act, label }]));
  const driveAct = { label: ELF_DRIVE, action: () => env.drive?.() };
  return {
    build, update, pet, roots, tap, rig, racers,
    targets: () => {   // angeschaute Tiere und der Schlitten-Wichtel als [Knopf, x, z, Breite] (Nordpol-Koordinaten)
      const a = nearest(), out = a ? [[acts[a.kind], a.x, a.z, wide[a.kind]]] : [];
      if (team && !team.manual && elfDist() < 2.2) { team.elf.getWorldPosition(_a); out.push([driveAct, _a.x - OX, _a.z, 0.5]); }
      return out;
    },
    setHerd: (on) => { if (herd) { herd.g.visible = on; for (const s of herd.trail) s.visible = on; } },   // aus, solange man selbst im Schlitten fliegt
    ring: () => { for (const a of animals) { a.pet = Math.max(a.pet, 1.2); a.hop = 1; } dipLeft = 9; audio?.bells?.(0.5); },
    collide: (q, circ) => { for (const a of animals) if (a.rad && !(a.kind === 'husky' && team.manual) && !a.racing && !a.watching) circ(q, a.x, a.z, a.rad); if (team && !team.manual) circ(q, team.x, team.z, 0.75); },
    info: () => ({ animals: animals.map((a) => ({ kind: a.kind, name: a.name, x: a.x, z: a.z, pets: a.pets, state: a.state, area: a.area || null, model: hasModel(a.kind === 'bear' ? 'polarbear' : a.kind) })),
      team: team && { x: team.x, z: team.z, s: team.s, len: way.len, speed: team.speed, rest: team.rest, elf: { x: team.elf.getWorldPosition(_a).x - OX, z: _a.z } }, herd: herd && { dip, visible: herd.g.visible, x: herd.g.position.x - OX, y: herd.g.position.y, z: herd.g.position.z } }),
    step: (sec, dt = 0.05) => { for (let s = 0; s < sec; s += dt) update(performance.now() / 1000 + s, dt); },
    rest: (v) => { if (team) { team.rest = v; team.s = 0; } },   // Tests: an die Station stellen, v Sekunden Pause
  };
}
