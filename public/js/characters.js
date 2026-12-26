// Figuren: Dorfbewohner, Schneemann, Hase, Rotkehlchen, Uhu, Rentier, Schneefuchs, Eichhörnchen – weich modelliert
// (Lathe-/Capsule-Körper, höhere Segmentzahlen, Fell-/Federtexturen, Gesichtsdetails).
// Bewegliche Teile (Arme, Beine, Kopf, Flügel …) bekommen userData.dyn und bleiben einzeln; der Rest wird verschmolzen.
import * as THREE from 'three';
import { mergeStatic } from './geom.js';
import { hasModel, instance } from './models.js';
import { fabric, grain } from './detail.js';
import { compactFigure } from './figmerge.js';

const recolor = (o, c) => { const ud = o.material.userData; o.material = o.material.clone(); o.material.color.set(c); o.material.userData = ud; };   // vor compactFigure: die Farbe wird dort eingebacken
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const bas = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const hotc = (hex, k = 1.7) => new THREE.Color(hex).multiplyScalar(k);
const dyn = (o) => { o.userData.dyn = true; return o; };

function tex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
let _glow, _soft, _feather, _fur;
const glowTex = () => _glow ||= tex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#ffffffaa'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const softTex = () => _soft ||= tex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#ffffffcc'); gr.addColorStop(0.6, '#ffffff44'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
// Federmuster: überlappende Schuppen, hell/dunkel abgestuft (Farbe kommt vom Material)
const featherTex = () => _feather ||= (() => { const t = tex(128, (g, s) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, s, s); for (let r = 0; r < 10; r++) for (let c = -1; c < 9; c++) { const x = c * 16 + (r % 2 ? 8 : 0), y = r * 13; g.fillStyle = `rgb(${215 + ((r * 7 + c * 5) % 40)},${215 + ((r * 3 + c * 11) % 40)},${215 + ((r + c * 3) % 40)})`; g.beginPath(); g.arc(x + 8, y + 3, 9, 0.05, Math.PI - 0.05); g.fill(); g.strokeStyle = 'rgba(40,25,10,.28)'; g.lineWidth = 1.4; g.stroke(); } }); t.repeat.set(3, 3); return t; })();
const furTex = () => _fur ||= (() => { const t = tex(128, (g, s) => { g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, s, s); for (let i = 0; i < 1100; i++) { g.strokeStyle = `rgba(${40 + (i % 5) * 8},25,10,${0.025 + (i % 4) * 0.015})`; g.lineWidth = 1; g.beginPath(); const x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 4, y + 5 + Math.random() * 6); g.stroke(); } }); t.repeat.set(2, 2); return t; })();

const put = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
const sph = (parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 20) => { const m = put(parent, new THREE.SphereGeometry(r, seg, Math.max(10, (seg * 0.75) | 0)), mat, x, y, z); m.scale.set(sx, sy, sz); return m; };
const cap = (parent, r, len, mat, x, y, z) => put(parent, new THREE.CapsuleGeometry(r, len, 6, 14), mat, x, y, z);
const tor = (parent, R, r, mat, x, y, z, rx = Math.PI / 2) => { const m = put(parent, new THREE.TorusGeometry(R, r, 10, 28), mat, x, y, z); m.rotation.x = rx; return m; };
function bendZ(geo, k) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) - k * y * y); } geo.computeVertexNormals(); return geo; }
function eye(parent, x, y, z, r = 0.028) { const e = sph(parent, r, bas(0x16161c), x, y, z, 1, 1.1, 0.8, 12); sph(parent, r * 0.38, bas(0xffffff), x + r * 0.3, y + r * 0.35, z + r * 0.55, 1, 1, 1, 8); return e; }
function tube(pts, r, mat) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 12, r, 7), mat); }

// ---------- Dorfbewohner ----------
function attachLantern(arm) {
  const ln = new THREE.Group(); ln.position.set(0, -0.5, 0.05);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 12, Math.PI), lam(0x2a2a33)); handle.position.y = 0.09; ln.add(handle);
  ln.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.17, 6), new THREE.MeshBasicMaterial({ color: hotc(0xffc870, 1.8) })));
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.07, 6), lam(0x2a2a33)); top.position.y = 0.12; ln.add(top);
  const lh = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffcf80, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); lh.scale.set(1.0, 1.0, 1); ln.add(lh);
  arm.add(ln);
}
const tints = new Map();
const CLOTH = { coat: 'folds', hat: 'knit', scarf: 'knit' };
const tint = (src, hex) => { const k = src.name + hex; let m = tints.get(k); if (!m) { m = src.clone(); m.color.setHex(hex); if (CLOTH[src.name]) fabric(m, CLOTH[src.name]); tints.set(k, m); } return m; };
let fur = null;   // Fellbesatz (Mützenrand, Bommel, Manschetten, Bart): gemeinsames Material mit grobem Korn

// in Blender modelliert (assets/blender/villager.py): weich verschmolzene Körperteile, Gelenkknoten für die Animation
function modelVillager(colors) {
  const g = new THREE.Group(), m = instance('villager'); g.add(m); g.updateMatrixWorld(true);
  const N = (n) => m.getObjectByName(n);
  const col = { coat: colors.coat, hat: colors.hat, scarf: colors.scarf, hair: colors.hair || 0x6a4a30 };
  m.traverse((o) => { if (!o.isMesh) return; const name = o.material.name; if (col[name] !== undefined) o.material = tint(o.material, col[name]); else if (name === 'trim' && !colors.plain) o.material = fur ||= grain(o.material.clone(), { scale: 34, amount: 1.6 }); });
  const head = N('head'); for (const n of ['face', 'shine', 'hat', 'hatTrim', 'hair', 'beard']) head.attach(N(n));
  N('beard').visible = !!colors.beard;
  const parts = { head, tail: N('tail') };
  for (const s of ['L', 'R']) {
    const arm = N('arm' + s); arm.attach(N('arm' + s + '_cuff')); arm.attach(N('arm' + s + '_mitt'));
    const leg = N('leg' + s); leg.attach(N('leg' + s + '_boot')); leg.attach(N('leg' + s + '_cuff'));
    parts['arm' + s] = arm; parts['leg' + s] = leg;
  }
  const breath = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xeaf1ff, transparent: true, opacity: 0, depthWrite: false })); breath.userData.air = true; breath.position.set(0, 1.02, 0.26); breath.visible = false; g.add(breath); parts.breath = breath;   // sichtbar erst beim Ausatmen (world.js)
  if (colors.lantern) attachLantern(parts.armL);
  parts.body = g; g.userData.parts = parts;
  if (colors.noHat) N('hat').visible = N('hatTrim').visible = false;
  if (colors.noHair) N('hair').visible = false;   // unter dem Helm
  return colors.raw ? g : compactFigure(g, [head, parts.tail, parts.armL, parts.armR, parts.legL, parts.legR]);
}

export function buildVillager(colors) {
  if (hasModel('villager')) return modelVillager(colors);
  const g = new THREE.Group(), parts = {};
  const coat = lam(colors.coat), trim = lam(0xf6f3ec), skin = lam(0xf3c9a5), pink = lam(0xee9c9c), dark = lam(0x2b3050), boot = lam(0x4a2f22), scarfM = lam(colors.scarf);
  // Mantel: weich ausgestellter Drehkörper
  const prof = [[0.0, 0.27], [0.31, 0.28], [0.33, 0.36], [0.30, 0.54], [0.255, 0.76], [0.21, 0.89], [0.16, 0.96], [0.0, 0.98]].map(([r, y]) => new THREE.Vector2(r, y));
  put(g, new THREE.LatheGeometry(prof, 26), coat);
  tor(g, 0.315, 0.042, trim, 0, 0.3, 0); tor(g, 0.265, 0.026, dark, 0, 0.56, 0);
  put(g, new THREE.BoxGeometry(0.07, 0.055, 0.02), lam(0xd4a63a), 0, 0.56, 0.272);
  [[0.43, 0.31], [0.66, 0.265], [0.82, 0.21]].forEach(([y, r]) => sph(g, 0.022, lam(0x3a2a22), 0, y, r - 0.004, 1, 1, 0.7, 10));
  // Schal
  tor(g, 0.2, 0.06, scarfM, 0, 0.955, 0); sph(g, 0.07, scarfM, 0.1, 0.92, 0.17, 1, 1, 0.8);
  const tail = new THREE.Group(); tail.position.set(0.1, 0.92, -0.17); g.add(tail); put(tail, new THREE.CapsuleGeometry(0.055, 0.22, 5, 10), scarfM, 0, -0.15, 0).scale.set(1, 1, 0.45); put(tail, new THREE.BoxGeometry(0.115, 0.035, 0.03), trim, 0, -0.3, 0); parts.tail = dyn(tail);
  // Kopf mit Gesicht, Mütze (hängende Spitze), Ohren, Haarsträhnen
  const head = new THREE.Group(); head.position.y = 1.1; g.add(head); parts.head = dyn(head);
  sph(head, 0.2, skin, 0, 0, 0, 1, 1.02, 1, 26);
  for (const s of [-1, 1]) { sph(head, 0.045, skin, s * 0.2, -0.005, 0, 0.6, 1, 1, 10); sph(head, 0.036, pink, s * 0.115, -0.055, 0.158, 1, 0.8, 0.5, 12); eye(head, s * 0.072, 0.03, 0.182); const br = put(head, new THREE.CapsuleGeometry(0.008, 0.06, 3, 6), lam(0x5a3a22), s * 0.075, 0.097, 0.183); br.rotation.z = Math.PI / 2 + s * 0.22; }
  sph(head, 0.03, pink, 0, -0.025, 0.2, 1, 0.85, 0.9, 12);
  { const mo = put(head, new THREE.TorusGeometry(0.044, 0.01, 6, 14, Math.PI), bas(0x8a3a3a), 0, -0.07, 0.185); mo.rotation.z = Math.PI; }
  for (const [x, y, z, r] of [[-0.11, 0.13, 0.15, 0.055], [0, 0.15, 0.185, 0.06], [0.11, 0.13, 0.15, 0.055]]) sph(head, r, lam(colors.hair || 0x6a4a30), x, y, z, 1, 0.8, 0.8, 12);
  if (colors.beard) { for (const [x, y, z, r] of [[0, -0.15, 0.13, 0.08], [-0.08, -0.11, 0.12, 0.06], [0.08, -0.11, 0.12, 0.06], [0, -0.23, 0.1, 0.06]]) sph(head, r, trim, x, y, z, 1, 1, 0.8, 12); }
  const hatGeo = bendZ(new THREE.LatheGeometry([[0.225, 0], [0.215, 0.07], [0.18, 0.2], [0.13, 0.34], [0.08, 0.46], [0.04, 0.55], [0, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)), 22), 0.95);
  put(head, hatGeo, lam(colors.hat), 0, 0.1, -0.005);
  tor(head, 0.222, 0.05, trim, 0, 0.115, 0); sph(head, 0.065, trim, 0, 0.1 + 0.6, -0.95 * 0.36 - 0.005, 1, 1, 1, 14);
  // Arme: Kapsel, Fellmanschette, Fäustling mit Daumen
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.285, 0.88, 0); g.add(arm);
    cap(arm, 0.072, 0.2, coat, 0, -0.17, 0); tor(arm, 0.072, 0.026, trim, 0, -0.3, 0); sph(arm, 0.082, scarfM, 0, -0.4, 0, 1, 1.1, 0.95); sph(arm, 0.036, scarfM, -s * 0.07, -0.385, 0.035, 1, 1.2, 1, 10);
    const leg = new THREE.Group(); leg.position.set(s * 0.105, 0.3, 0); g.add(leg);
    cap(leg, 0.078, 0.1, dark, 0, -0.1, 0); sph(leg, 0.095, boot, 0, -0.265, 0.035, 1, 0.78, 1.5, 16); tor(leg, 0.088, 0.02, trim, 0, -0.19, 0);
    parts[s < 0 ? 'armL' : 'armR'] = dyn(arm); parts[s < 0 ? 'legL' : 'legR'] = dyn(leg);
  }
  const breath = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xeaf1ff, transparent: true, opacity: 0, depthWrite: false })); breath.userData.air = true; breath.position.set(0, 1.02, 0.26); g.add(breath); parts.breath = breath;
  if (colors.lantern) attachLantern(parts.armL);
  parts.body = g; mergeStatic(g); g.userData.parts = parts; return g;
}

// ---------- Arme heben mit „Daumen hoch“ ----------
// Der Daumen am Fäustling zeigt am hängenden Arm nach innen/vorn (buildVillager und villager.py). Wird der Arm nur gehoben (rotation.x/z), zeigt er
// dabei nach unten. Wie ein echter Arm dreht sich dieser hier beim Heben um die eigene Achse, sodass der Daumen oben liegt.
// side: -1 = armL, 1 = armR; x/z wie bisher (x < 0 nach vorn, z vom Körper weg: links negativ, rechts positiv).
export function raiseArm(arm, side, x, z) {
  const kz = THREE.MathUtils.smoothstep(side * z, 0.2, 0.9), kx = THREE.MathUtils.smoothstep(-x, 0.3, 1.1);
  arm.rotation.set(x, side * Math.PI * (0.92 * kz + 0.5 * kx * (1 - kz)), z, 'XZY');   // XZY: zuerst um die Armachse drehen, dann heben
}
// ---------- Schneemann ----------
export function buildSnowman(scarf) {   // scarf = eigene Farbe für Schal und Hutband
  if (hasModel('snowman')) {   // in Blender modelliert (assets/blender/snowman.py)
    const g = new THREE.Group(), m = instance('snowman'); g.add(m); if (scarf !== undefined) for (const n of ['scarf', 'band']) recolor(m.getObjectByName(n), scarf);
    g.userData.snowman = true; g.userData.parts = { armL: m.getObjectByName('armL'), armR: m.getObjectByName('armR') };
    g.userData.parts.armL.rotation.z = 1; g.userData.parts.armR.rotation.z = -1;   // im Modell zeigen die Astarme senkrecht nach oben: Grundhaltung schräg zur Seite
    return compactFigure(g, Object.values(g.userData.parts));
  }
  const g = new THREE.Group(), parts = {}, snow = lam(0xffffff), coal = lam(0x16161c), red = lam(0xe5484d);
  sph(g, 0.4, snow, 0, 0.37, 0, 1, 0.92, 1, 30); sph(g, 0.3, snow, 0, 0.98, 0, 1, 0.95, 1, 28); sph(g, 0.22, snow, 0, 1.44, 0, 1, 1, 1, 26);
  for (const s of [-1, 1]) { sph(g, 0.03, coal, s * 0.085, 1.5, 0.19, 1, 1.1, 0.7, 10); sph(g, 0.03, lam(0xf2a0a0), s * 0.14, 1.4, 0.16, 1, 0.7, 0.5, 10); }
  for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; sph(g, 0.014, coal, Math.sin(a) * 0.1, 1.36 - Math.cos(a) * 0.04 + 0.04, 0.2, 1, 1, 0.7, 8); }
  for (let i = 0; i < 3; i++) sph(g, 0.03, coal, 0, 1.1 - i * 0.15, 0.29 - i * 0.012, 1, 1, 0.7, 10);
  const nose = put(g, new THREE.ConeGeometry(0.04, 0.3, 12), lam(0xff7a1a), 0, 1.44, 0.33); nose.rotation.x = Math.PI / 2 + 0.12;
  put(g, new THREE.CylinderGeometry(0.15, 0.16, 0.26, 24), lam(0x1c1c24), 0, 1.74, 0); put(g, new THREE.CylinderGeometry(0.26, 0.26, 0.035, 28), lam(0x1c1c24), 0, 1.63, 0); tor(g, 0.155, 0.02, red, 0, 1.66, 0);
  tor(g, 0.2, 0.065, red, 0, 1.22, 0); sph(g, 0.06, red, 0.12, 1.16, 0.17); const tl = put(g, new THREE.CapsuleGeometry(0.05, 0.28, 4, 10), red, 0.12, 0.96, 0.2); tl.scale.set(1, 1, 0.5);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.27, 1.0, 0); arm.rotation.z = -s * 1.0; g.add(arm);
    const bark = lam(0x6a4326); put(arm, new THREE.CylinderGeometry(0.012, 0.024, 0.6, 7), bark, 0, 0.3, 0);
    for (const [y, a] of [[0.38, 0.6], [0.5, -0.7]]) { const tw = put(arm, new THREE.CylinderGeometry(0.006, 0.014, 0.17, 5), bark, 0.05 * Math.sign(a), y, 0); tw.rotation.z = -a; }
    parts[s < 0 ? 'armL' : 'armR'] = dyn(arm);
  }
  g.userData.snowman = true; mergeStatic(g); g.userData.parts = parts; return g;
}

// ---------- Hase ----------
export function buildRabbit(coat) {   // coat = Fellfarbe (sonst weiß)
  if (hasModel('rabbit')) {   // in Blender modelliert (assets/blender/rabbit.py)
    const g = new THREE.Group(), m = instance('rabbit'); g.add(m); g.updateMatrixWorld(true); if (coat !== undefined) for (const n of ['body', 'head']) recolor(m.getObjectByName(n), coat);
    const head = m.getObjectByName('head'); head.attach(m.getObjectByName('eyes')); head.attach(m.getObjectByName('shine'));
    g.userData.parts = { head }; return compactFigure(g, [head]);
  }
  const g = new THREE.Group(), parts = {}, fur = lam(0xf1ede4, { map: furTex() }), light = lam(0xfff8ee), pink = lam(0xe9a9a9);
  const body = put(g, new THREE.CapsuleGeometry(0.15, 0.2, 8, 16), fur, 0, 0.22, -0.02); body.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { sph(g, 0.115, fur, s * 0.1, 0.19, -0.13, 1, 1, 1.15, 16); sph(g, 0.04, fur, s * 0.11, 0.04, 0.0, 0.8, 0.8, 2.3, 10); cap(g, 0.032, 0.1, fur, s * 0.06, 0.1, 0.17).rotation.x = 0.12; sph(g, 0.034, light, s * 0.06, 0.03, 0.2, 1, 0.8, 1.4, 10); }
  sph(g, 0.1, light, 0, 0.2, 0.15, 1, 1, 0.9, 14);
  const tail = sph(g, 0.075, lam(0xffffff), 0, 0.26, -0.3, 1, 1, 1, 14); sph(g, 0.04, lam(0xffffff), 0.03, 0.3, -0.33, 1, 1, 1, 10);
  const head = new THREE.Group(); head.position.set(0, 0.36, 0.27); g.add(head); parts.head = dyn(head);
  sph(head, 0.125, fur, 0, 0, 0, 1, 0.95, 1.1, 20); sph(head, 0.07, light, 0, -0.045, 0.1, 1, 0.8, 0.9, 14); sph(head, 0.022, bas(0xd98a8a), 0, -0.02, 0.17, 1, 0.8, 0.8, 8);
  for (const s of [-1, 1]) {
    sph(head, 0.062, light, s * 0.07, -0.045, 0.07, 1, 0.9, 0.9, 12); eye(head, s * 0.075, 0.035, 0.1, 0.021);
    for (const k of [-1, 0, 1]) { const w = put(head, new THREE.CylinderGeometry(0.002, 0.002, 0.13, 3), bas(0xffffff), s * 0.12, -0.03 + k * 0.025, 0.14); w.rotation.z = Math.PI / 2 + k * 0.2 * s; }
    const ear = new THREE.Group(); ear.position.set(s * 0.055, 0.1, -0.03); ear.rotation.set(-0.25, 0, -s * 0.22); head.add(ear);
    const e1 = cap(ear, 0.034, 0.17, fur, 0, 0.12, 0); e1.scale.set(1, 1, 0.55); const e2 = cap(ear, 0.02, 0.14, pink, 0, 0.12, 0.014); e2.scale.set(1, 1, 0.4);
  }
  g.userData.parts = parts; mergeStatic(g); return g;
}

// ---------- Rotkehlchen ----------
export function buildBird() {
  if (hasModel('bird')) {   // in Blender modelliert (assets/blender/bird.py)
    const g = new THREE.Group(), m = instance('bird'); g.add(m); g.scale.setScalar(1.15);
    g.userData.mb = true; g.userData.parts = { wingL: m.getObjectByName('wingL'), wingR: m.getObjectByName('wingR') };
    return compactFigure(g, Object.values(g.userData.parts));
  }
  const g = new THREE.Group(), parts = {}, brown = lam(0x8a6a4a), orange = lam(0xe5603a);
  sph(g, 0.1, brown, 0, 0.11, 0, 0.9, 0.88, 1.2, 18); sph(g, 0.082, orange, 0, 0.095, 0.045, 0.95, 0.95, 1.0, 16); sph(g, 0.064, brown, 0, 0.215, 0.08, 1, 1, 1, 16); sph(g, 0.052, orange, 0, 0.205, 0.105, 1, 0.9, 0.85, 14);
  put(g, new THREE.ConeGeometry(0.017, 0.055, 8), lam(0x2f2f34), 0, 0.208, 0.17).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { eye(g, s * 0.036, 0.232, 0.135, 0.014); put(g, new THREE.CylinderGeometry(0.004, 0.004, 0.07, 4), lam(0x7a6a64), s * 0.03, 0.035, 0.0); }
  const tail = sph(g, 0.05, lam(0x6a4a2a), 0, 0.12, -0.15, 0.55, 0.16, 1.7, 12); tail.rotation.x = 0.35;
  for (const s of [-1, 1]) { const wing = new THREE.Group(); wing.position.set(s * 0.085, 0.14, 0); g.add(wing); sph(wing, 0.075, lam(0x6e5236), s * 0.06, 0, 0, 1.0, 0.18, 0.85, 12); parts[s < 0 ? 'wingL' : 'wingR'] = dyn(wing); }
  g.userData.parts = parts; g.scale.setScalar(1.15); mergeStatic(g); return g;
}

// ---------- Uhu ----------
export function buildOwl() {
  if (hasModel('owl')) {   // in Blender modelliert (assets/blender/owl.py)
    const g = new THREE.Group(), m = instance('owl'); g.add(m); g.updateMatrixWorld(true);
    const head = m.getObjectByName('head'); for (const n of ['beak', 'eyeL', 'eyeR']) head.attach(m.getObjectByName(n));   // Gesicht dreht mit dem Kopf
    g.userData.parts = { head, eyes: [m.getObjectByName('eyeL'), m.getObjectByName('eyeR')] };
    return compactFigure(g, [head, ...g.userData.parts.eyes]);
  }
  const g = new THREE.Group(), parts = {}, ft = featherTex();
  const brown = lam(0x8a6a4a, { map: ft }), dark = lam(0x5e4630, { map: ft }), cream = lam(0xf0e0c4, { map: ft }), flat = lam(0x8a6a4a), amber = lam(0xd9a03a);
  put(g, new THREE.LatheGeometry([[0.0, 0.02], [0.16, 0.04], [0.28, 0.2], [0.33, 0.42], [0.29, 0.62], [0.2, 0.76], [0.0, 0.8]].map(([r, y]) => new THREE.Vector2(r, y)), 26), brown);
  sph(g, 0.23, cream, 0, 0.36, 0.1, 0.92, 1.25, 0.6, 22);
  for (const s of [-1, 1]) {   // gefaltete Flügel
    const w = sph(g, 0.22, dark, s * 0.28, 0.4, -0.03, 0.3, 1.25, 0.72, 20); w.rotation.z = s * 0.08;
    for (let k = 0; k < 3; k++) sph(g, 0.06, dark, s * (0.3 + k * 0.01), 0.1 + k * 0.03, -0.1 - k * 0.035, 0.6, 1.3, 0.8, 8);
    for (let k = 0; k < 3; k++) { const t = sph(g, 0.03, amber, s * (0.1 + k * 0.045), 0.015, 0.2 + k * 0.03, 0.6, 0.45, 1.8, 8); t.rotation.y = s * (0.18 - k * 0.18); }
  }
  const tail = sph(g, 0.16, dark, 0, 0.12, -0.26, 0.9, 0.25, 1.7, 14); tail.rotation.x = 0.55;
  const head = new THREE.Group(); head.position.y = 0.9; g.add(head); parts.head = dyn(head);
  sph(head, 0.27, flat, 0, 0, 0, 1.14, 0.95, 1.0, 26);
  for (const s of [-1, 1]) {
    sph(head, 0.15, lam(0xf5e8d2), s * 0.085, -0.005, 0.185, 1, 1.05, 0.38, 20);                                  // Gesichtsschleier (herzförmig)
    const br = put(head, new THREE.TorusGeometry(0.1, 0.017, 6, 16, Math.PI * 0.8), dark, s * 0.095, 0.045, 0.2); br.rotation.set(0.1, s * 0.25, s > 0 ? 0.35 : Math.PI - 0.35);
    const tuft = put(head, new THREE.ConeGeometry(0.055, 0.22, 10), dark, s * 0.17, 0.27, -0.015); tuft.rotation.z = -s * 0.45; sph(head, 0.03, amber, s * 0.205, 0.37, -0.015, 0.8, 1.3, 0.8, 8);
  }
  parts.eyes = [];
  for (const s of [-1, 1]) {
    const e = sph(head, 0.083, new THREE.MeshBasicMaterial({ color: hotc(0xffbe2e, 1.15) }), s * 0.098, 0.02, 0.2, 1, 1, 0.9, 20); dyn(e); parts.eyes.push(e);
    sph(head, 0.047, bas(0x0a0a10), s * 0.098, 0.02, 0.272, 1, 1, 0.5, 14); sph(head, 0.016, bas(0xffffff), s * 0.098 + 0.02, 0.045, 0.285, 1, 1, 1, 8);
  }
  const beak = put(head, new THREE.ConeGeometry(0.036, 0.1, 10), amber, 0, -0.065, 0.27); beak.rotation.x = Math.PI / 2 + 0.55; sph(head, 0.022, amber, 0, -0.095, 0.3, 1, 1, 1.2, 8);
  g.userData.parts = parts; mergeStatic(g); return g;
}

// ---------- Rentier ----------
export function buildReindeer(rudolf, raw) {
  if (hasModel('reindeer')) {   // in Blender modelliert (assets/blender/reindeer.py)
    const g = new THREE.Group(), m = instance('reindeer'); g.add(m); g.updateMatrixWorld(true);
    const head = m.getObjectByName('head'), nose = m.getObjectByName('nose');
    for (const n of ['nose', 'eyes', 'shine', 'antlers']) head.attach(m.getObjectByName(n));
    if (rudolf) {
      nose.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: hotc(0xff2a2a, 2.4) }); });
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff3030, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(0.9, 0.9, 1); gl.position.set(0, 0.06, 0.4); nose.add(gl);
    }
    g.userData.parts = { head, legs: ['legFL', 'legFR', 'legBL', 'legBR'].map((n) => m.getObjectByName(n)) };
    return raw ? g : compactFigure(g, [head, ...g.userData.parts.legs]);   // raw: Vorlage der Herde (liest die Einzelteile)
  }
  const g = new THREE.Group(), parts = { legs: [] }, fur = lam(0x9a6a40, { map: furTex() }), light = lam(0xefdcbc, { map: furTex() }), horn = lam(0xd9c7a0), dark = lam(0x2a1c14);
  const body = put(g, new THREE.CapsuleGeometry(0.27, 0.55, 10, 22), fur, 0, 1.0, 0); body.rotation.x = Math.PI / 2; body.scale.set(1, 1, 0.95);
  sph(g, 0.24, light, 0, 0.86, 0.32, 1, 1.05, 0.95, 20); sph(g, 0.23, light, 0, 0.82, -0.02, 0.9, 0.5, 2.0, 18);
  for (const s of [-1, 1]) { sph(g, 0.19, fur, s * 0.15, 0.96, 0.4, 1, 1.15, 1.1, 18); sph(g, 0.21, fur, s * 0.15, 0.92, -0.4, 1, 1.2, 1.2, 18); }   // Schulter- und Keulenmuskeln
  const neck = put(g, new THREE.CapsuleGeometry(0.13, 0.32, 8, 14), fur, 0, 1.3, 0.56); neck.rotation.x = 0.62; sph(g, 0.15, light, 0, 1.28, 0.52, 1, 1.15, 1, 16);
  sph(g, 0.1, lam(0xf6f0e4), 0, 1.0, -0.63, 1, 1, 1, 14);
  const head = new THREE.Group(); head.position.set(0, 1.56, 0.78); g.add(head); parts.head = dyn(head);
  sph(head, 0.17, fur, 0, 0, 0, 0.92, 0.9, 1.2, 22); sph(head, 0.105, lam(0xe8d4b2), 0, -0.075, 0.18, 0.95, 0.85, 1.05, 16);
  const noseM = rudolf ? new THREE.MeshBasicMaterial({ color: hotc(0xff2a2a, 2.4) }) : lam(0x2a1c14);
  sph(head, 0.05, noseM, 0, -0.045, 0.285, 1, 0.9, 0.9, 14);
  if (rudolf) { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff3030, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(0.9, 0.9, 1); gl.position.set(0, -0.045, 0.33); head.add(gl); }
  for (const s of [-1, 1]) {
    eye(head, s * 0.105, 0.04, 0.14, 0.026);
    const ear = sph(head, 0.062, fur, s * 0.17, 0.1, -0.04, 0.4, 1.35, 0.32, 12); ear.rotation.z = -s * 1.0; sph(head, 0.04, lam(0xe8b0a0), s * 0.17 - s * 0.006, 0.1, -0.025, 0.25, 1.0, 0.2, 8).rotation.z = -s * 1.0;
    const beam = [[0, 0.13, -0.02], [s * 0.05, 0.27, -0.06], [s * 0.13, 0.42, -0.1], [s * 0.17, 0.58, -0.03], [s * 0.15, 0.72, 0.05]];
    head.add(tube(beam, 0.02, horn));
    for (const [at, tip] of [[2, [s * 0.17, 0.62, 0.15]], [3, [s * 0.26, 0.74, 0.0]], [1, [s * 0.04, 0.4, 0.16]]]) head.add(tube([beam[at], [(beam[at][0] + tip[0]) / 2, (beam[at][1] + tip[1]) / 2 + 0.02, (beam[at][2] + tip[2]) / 2], tip], 0.013, horn));
  }
  for (const [lx, lz] of [[-0.18, 0.48], [0.18, 0.48], [-0.18, -0.48], [0.18, -0.48]]) {
    const leg = new THREE.Group(); leg.position.set(lx, 0.8, lz); g.add(leg);
    put(leg, new THREE.CylinderGeometry(0.095, 0.045, 0.74, 14), fur, 0, -0.37, 0); sph(leg, 0.052, fur, 0, -0.35, 0, 1, 1, 1.1, 10);
    put(leg, new THREE.CylinderGeometry(0.046, 0.054, 0.09, 10), dark, 0, -0.77, 0.005); parts.legs.push(dyn(leg));
  }
  g.userData.parts = parts; g.scale.setScalar(1.05); mergeStatic(g); return g;
}

// ---------- Schneefuchs ----------
let foxFur;
export function buildFox() {
  if (hasModel('fox')) {   // in Blender modelliert (assets/blender/fox.py)
    const g = new THREE.Group(), m = instance('fox'); g.add(m); g.updateMatrixWorld(true);
    const head = m.getObjectByName('head'); for (const n of ['nose', 'iris', 'eyes', 'shine']) head.attach(m.getObjectByName(n));
    // weißes Fell leuchtet ganz leicht von selbst, sonst wird der Fuchs in der blauen Nacht grau
    g.traverse((o) => { if (o.isMesh && o.material.name === 'fur') o.material = foxFur ||= Object.assign(o.material.clone(), { emissive: new THREE.Color(0x56545e) }); });
    g.userData.parts = { head, tail: m.getObjectByName('tail'), legs: ['legFL', 'legFR', 'legBL', 'legBR'].map((n) => m.getObjectByName(n)) };
    return compactFigure(g, [head, g.userData.parts.tail, ...g.userData.parts.legs]);
  }
  const g = new THREE.Group(), parts = { legs: [] }, fur = lam(0xf4f2ee, { map: furTex() });
  const body = put(g, new THREE.CapsuleGeometry(0.13, 0.3, 8, 16), fur, 0, 0.31, 0); body.rotation.x = Math.PI / 2;
  const head = new THREE.Group(); head.position.set(0, 0.44, 0.27); g.add(head); parts.head = dyn(head);
  sph(head, 0.1, fur, 0, 0.05, 0.06); put(head, new THREE.ConeGeometry(0.045, 0.15, 10), fur, 0, 0.025, 0.18).rotation.x = Math.PI / 2; sph(head, 0.018, bas(0x16141a), 0, 0.025, 0.26);
  for (const s of [-1, 1]) { put(head, new THREE.ConeGeometry(0.04, 0.12, 10), fur, s * 0.065, 0.16, 0.04).rotation.z = -s * 0.3; eye(head, s * 0.046, 0.07, 0.145, 0.014); }
  const tail = new THREE.Group(); tail.position.set(0, 0.33, -0.25); g.add(tail); parts.tail = dyn(tail); const t = put(tail, new THREE.CapsuleGeometry(0.075, 0.2, 6, 12), fur, 0, 0.04, -0.17); t.rotation.x = Math.PI / 2 + 0.22;
  for (const [x, z] of [[0.07, 0.17], [-0.07, 0.17], [0.072, -0.17], [-0.072, -0.17]]) { const leg = new THREE.Group(); leg.position.set(x, 0.26, z); g.add(leg); cap(leg, 0.028, 0.18, fur, 0, -0.13, 0); parts.legs.push(dyn(leg)); }
  g.userData.parts = parts; mergeStatic(g); return g;
}

// ---------- Graue Katze ----------
let catFur;
export function buildCat() {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';   // Körper neigt sich im Sprung
  if (!hasModel('cat')) return null;   // in Blender modelliert (assets/blender/cat.py)
  const m = instance('cat'); g.add(m); g.updateMatrixWorld(true);
  const head = m.getObjectByName('head'); for (const n of ['nose', 'iris', 'eyes', 'shine', 'hair', 'lid']) head.attach(m.getObjectByName(n));
  g.traverse((o) => { if (o.isMesh && o.material.name === 'fur') o.material = catFur ||= Object.assign(o.material.clone(), { emissive: new THREE.Color(0x3c3b42) }); });   // etwas Eigenleuchten wie beim Fuchs
  g.userData.parts = { head, tail: m.getObjectByName('tail'), legs: ['legFL', 'legFR', 'legBL', 'legBR'].map((n) => m.getObjectByName(n)) };
  return compactFigure(g, [head, g.userData.parts.tail, ...g.userData.parts.legs]);
}

// ---------- Eichhörnchen ----------
// Rotbraun mit hellem Bauch, Pinselohren und buschigem, über den Rücken gebogenem Schwanz. Beweglich: Oberkörper (aufrichten zum Knabbern),
// Kopf, Vorderpfoten und Schwanz; parts.nut ist die Nuss zwischen den Pfoten (sichtbar nur beim Fressen).
let squirrelFur;
export function buildSquirrel() {
  if (hasModel('squirrel')) {   // in Blender modelliert (assets/blender/squirrel.py)
    const g = new THREE.Group(), m = instance('squirrel'); g.add(m); g.updateMatrixWorld(true); g.rotation.order = 'YXZ';
    const N = (n) => m.getObjectByName(n), torso = N('torso'), head = N('head'), arms = [N('armL'), N('armR')], nut = N('nut');
    for (const n of ['nose', 'eyes', 'shine']) head.attach(N(n));
    for (const o of [head, nut, ...arms]) torso.attach(o);
    const glow = new Map();   // etwas Eigenleuchten, sonst wird das Rotbraun in der blauen Nacht schwarz
    g.traverse((o) => { if (o.isMesh && o.material.name === 'fur') { let k = glow.get(o.material); if (!k) glow.set(o.material, (k = squirrelFur ||= Object.assign(o.material.clone(), { emissive: new THREE.Color(0x2a1408) }))); o.material = k; } });
    nut.visible = false;
    g.userData.parts = { torso, head, arms, nut, tail: N('tail') }; g.scale.setScalar(1.35);
    nut.visible = true; compactFigure(g, [torso, head, ...arms, nut, g.userData.parts.tail]); nut.visible = false; return g;
  }
  const g = new THREE.Group(), parts = { arms: [] };
  const fur = lam(0xb4562a, { map: furTex(), emissive: new THREE.Color(0x2a1206) }), belly = lam(0xf2e4cc, { emissive: new THREE.Color(0x3a332a) }), tuft = lam(0x6a2c12, { emissive: new THREE.Color(0x1a0a04) });
  g.rotation.order = 'YXZ';
  const torso = new THREE.Group(); torso.position.set(0, 0.07, -0.05); g.add(torso); parts.torso = dyn(torso);   // Drehpunkt an der Hüfte
  sph(torso, 0.075, fur, 0, 0.045, 0.08, 1, 1.05, 1.4, 16);
  sph(torso, 0.05, belly, 0, 0.02, 0.13, 0.85, 0.9, 1.05, 14);
  const head = new THREE.Group(); head.position.set(0, 0.1, 0.18); torso.add(head); parts.head = dyn(head);
  sph(head, 0.056, fur, 0, 0.012, 0, 1, 0.95, 1.12, 16); sph(head, 0.032, belly, 0, -0.012, 0.042, 1, 0.8, 1, 12); sph(head, 0.01, bas(0x2a1a14), 0, 0.004, 0.074, 1, 1, 1, 8);
  for (const s of [-1, 1]) {
    eye(head, s * 0.03, 0.024, 0.04, 0.012);
    const ear = put(head, new THREE.ConeGeometry(0.017, 0.05, 8), fur, s * 0.028, 0.068, -0.01); ear.rotation.z = -s * 0.2;
    const tp = put(head, new THREE.ConeGeometry(0.009, 0.034, 6), tuft, s * 0.033, 0.104, -0.012); tp.rotation.z = -s * 0.25;   // Pinselohren
    const arm = new THREE.Group(); arm.position.set(s * 0.034, 0.03, 0.15); torso.add(arm); parts.arms.push(dyn(arm));
    cap(arm, 0.012, 0.045, fur, 0, -0.03, 0.01);
    sph(g, 0.042, fur, s * 0.048, 0.055, -0.06, 0.8, 1.1, 1.25, 12);   // Keulen
    sph(g, 0.017, fur, s * 0.05, 0.012, -0.01, 0.9, 0.55, 1.9, 10);    // Hinterpfoten
  }
  const nut = new THREE.Group(); nut.position.set(0, 0.0, 0.185); torso.add(nut); parts.nut = dyn(nut);
  sph(nut, 0.019, lam(0x9a6230), 0, 0, 0, 1, 1.2, 1, 10); put(nut, new THREE.CylinderGeometry(0.02, 0.02, 0.012, 10), lam(0x5a3a1e), 0, 0.016, 0);
  nut.visible = false;
  const tail = new THREE.Group(); tail.position.set(0, 0.08, -0.12); g.add(tail); parts.tail = dyn(tail);
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.07, -0.08], [0, 0.19, -0.08], [0, 0.27, -0.01], [0, 0.25, 0.05]].map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i <= 9; i++) { const u = i / 9, p = curve.getPoint(u); sph(tail, 0.034 + Math.sin(u * Math.PI) * 0.03, fur, p.x, p.y, p.z, 1.05, 1, 1, 12); }
  for (const o of [head, torso, tail, g]) mergeStatic(o);   // auch die beweglichen Teile in sich verschmelzen (wenige Zeichenaufrufe)
  g.userData.parts = parts; g.scale.setScalar(1.35); return g;
}
