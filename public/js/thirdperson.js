// Verfolgerkamera: die Spielfigur (ein Wichtel) von hinten statt der Ich-Ansicht. Umschalten mit V oder dem Knopf im Menü, Standard ist die Ich-Ansicht.
//
// Das Spiel selbst merkt davon nichts: jede Fortbewegung (zu Fuß, Schlittschuh, Ski, Fahrzeuge, Räume …) setzt wie immer die Kamera auf Augenhöhe.
//   begin()  am Anfang des Bildes: stellt die Ich-Kamera vom letzten Bild wieder her (nur wenn zuletzt von hinten gezeigt wurde)
//   apply()  nach allen Bewegungen: merkt sich die Ich-Kamera, stellt den Wichtel darunter und rückt die Kamera nach hinten
//   held()   direkt vor dem Zeichnen: blendet aus, was in der Ich-Ansicht vor der Kamera hängt (Axt, Tasse, Laterne …)
// Welche Haltung gerade gilt, sagt world.js über state() (siehe tpState dort).
import * as THREE from 'three';
import { winter } from './schneelicht.js';
import { outfit } from './handwerk.js';
import { buildVillager } from './characters.js';
import { gearGeo, poleGeo } from './skihang.js';
import { createRoomCam } from './raumkamera.js';
import { SPUR } from './skisprung.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
/** weich anfahren und abbremsen, ohne überzuschwingen: [neuer Wert, neue Geschwindigkeit]; T: etwa die Dauer, vmax: höchstens so schnell */
const damp = (x, to, v, T, dt, vmax) => { const w = 2 / T, h = w * dt, e = 1 / (1 + h + 0.48 * h * h + 0.235 * h * h * h), c = Math.max(-vmax * T, Math.min(vmax * T, x - to)), t = (v + w * c) * dt, n = x - c + (c + t) * e; return (to > x) === (n > to) ? [to, 0] : [n, (v - w * t) * e]; };
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const EYE = 1.65;
const UP = new THREE.Vector3(0, 1, 0);

// ---------- Maße des Wichtels (Blick nach +z, linke Seite = +x) ----------
const HIP = 0.52, THIGH = 0.235, SHIN = 0.225, ANKLE = 0.065, HIPX = 0.095, BALL = 0.1, SHY = 0.41, SHX = 0.215, UPPER = 0.2, FORE = 0.185, HEADY = 0.685;

function buildWichtel() {
  const lam = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, metalness: 0, ...o });
  const M = { coat: lam(0xb3262e), dark: lam(0x7f1a22), trim: lam(0xf3eee2), pants: lam(0x39513d), boot: lam(0x4a2f22, { roughness: 0.7 }), belt: lam(0x33221a, { roughness: 0.6 }), brass: lam(0xd9a93c, { roughness: 0.35, metalness: 0.6 }), mitt: lam(0x39513d), sole: lam(0x2b1d15, { roughness: 1 }), scarf: lam(0xe0a83a), skin: lam(0xf3c9a5), bag: lam(0x8a5a34) };
  const add = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
  const grp = (p, x, y, z, order = 'YXZ') => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.order = order; p.add(g); return g; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14), sph = (r, a = 18) => new THREE.SphereGeometry(r, a, Math.round(a * 0.7)), tor = (r, t) => new THREE.TorusGeometry(r, t, 10, 26);

  const root = new THREE.Group(), tilt = grp(root, 0, 0, 0);   // root: Füße am Boden, Blickrichtung; tilt: Kippen um die Hüfte (Salto, Kurvenlage)
  const hips = grp(tilt, 0, HIP, 0), chest = grp(hips, 0, 0.03, 0);
  add(hips, sph(0.17), M.pants, 0, 0, 0).scale.set(1, 0.72, 0.86);
  // Kittel: ausgestellter Drehkörper mit Pelzsaum, Gürtel und Knöpfen
  const prof = [[0.0, -0.07], [0.235, -0.075], [0.25, -0.03], [0.222, 0.08], [0.205, 0.2], [0.197, 0.32], [0.165, 0.42], [0.09, 0.475], [0, 0.48]].map(([r, y]) => new THREE.Vector2(r, y));
  add(chest, new THREE.LatheGeometry(prof, 30), M.coat).scale.z = 0.88;
  for (const [r, t, y, m] of [[0.243, 0.036, -0.055, M.trim], [0.214, 0.022, 0.1, M.belt]]) { const o = add(chest, tor(r, t), m, 0, y, 0); o.rotation.x = PI / 2; o.scale.y = 0.88; }
  add(chest, new THREE.BoxGeometry(0.075, 0.06, 0.02), M.brass, 0, 0.1, 0.205);
  for (const y of [0.2, 0.29]) add(chest, sph(0.017, 10), M.brass, 0, y, 0.178);
  // Rucksack: macht den Rücken interessant, den sieht man die ganze Zeit
  const pack = grp(chest, 0, 0.23, -0.235);
  add(pack, new THREE.CapsuleGeometry(0.105, 0.09, 6, 16), M.bag).scale.set(1.12, 1, 0.72);
  { const flap = add(pack, sph(0.118, 18), M.dark, 0, 0.055, -0.004); flap.scale.set(1.08, 0.66, 0.78); add(pack, new THREE.BoxGeometry(0.03, 0.045, 0.015), M.brass, 0, -0.012, -0.088); const roll = add(pack, cap(0.045, 0.2), M.scarf, 0, 0.16, 0.0); roll.rotation.z = PI / 2; }
  for (const s of [-1, 1]) { const st = add(chest, tor(0.115, 0.014), M.bag, s * 0.11, 0.29, -0.02); st.rotation.y = PI / 2; st.scale.set(1.45, 1.1, 1); }
  // Schal mit zwei Enden, die im Fahrtwind wehen
  add(chest, new THREE.CylinderGeometry(0.062, 0.076, 0.2, 18), M.skin, 0, 0.53, 0);   // Hals
  { const o = add(chest, tor(0.108, 0.042), M.scarf, 0, 0.455, 0); o.rotation.x = PI / 2; }
  const tails = [-1, 1].map((s) => { const a = grp(chest, s * 0.045 + 0.05, 0.45, -0.125), t1 = add(a, cap(0.036, 0.13), M.scarf, 0, -0.08, 0); t1.scale.z = 0.45; const b = grp(a, 0, -0.17, 0), t2 = add(b, cap(0.038, 0.11), M.scarf, 0, -0.07, 0); t2.scale.z = 0.42; add(b, new THREE.BoxGeometry(0.075, 0.025, 0.03), M.trim, 0, -0.14, 0); return { a, b, s }; });
  // Kopf samt Gesicht und Zipfelmütze stammt vom Dorfbewohner (gleiches Modell wie die Nachbarn)
  const head = grp(chest, 0, HEADY, 0), vill = buildVillager({ coat: 0xb3262e, hat: 0xb3262e, scarf: 0xe0a83a, hair: 0x8a5a30, beard: false }), vh = vill.userData.parts.head;
  if (vh) { vh.position.set(0, 0, 0); vh.rotation.set(0, 0, 0); vh.removeFromParent(); head.add(vh); vh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); }
  // Arme und Beine mit Ellenbogen und Knien
  const limb = {};
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    const sh = grp(chest, s * SHX, SHY - 0.03, 0, 'ZXY'), el = grp(sh, 0, -UPPER, 0), hand = grp(el, 0, -FORE - 0.03, 0);
    add(sh, sph(0.078), M.coat); add(sh, cap(0.064, UPPER - 0.03), M.coat, 0, -UPPER / 2, 0); add(el, sph(0.063), M.coat); add(el, cap(0.058, FORE - 0.06), M.coat, 0, -FORE / 2 + 0.01, 0);
    { const c = add(el, tor(0.058, 0.022), M.trim, 0, -FORE + 0.02, 0); c.rotation.x = PI / 2; }
    add(hand, sph(0.066), M.mitt).scale.set(0.9, 1.1, 1); add(hand, sph(0.028, 10), M.mitt, -s * 0.045, 0.012, 0.035).scale.set(1, 1.35, 1);
    const hip = grp(hips, s * HIPX, 0, 0, 'ZXY'), kn = grp(hip, 0, -THIGH, 0), ft = grp(kn, 0, -SHIN, 0, 'XYZ');
    add(hip, cap(0.082, THIGH - 0.06), M.pants, 0, -THIGH / 2, 0); add(kn, sph(0.074), M.pants); add(kn, cap(0.066, SHIN - 0.1), M.pants, 0, -SHIN / 2 + 0.02, 0);
    add(kn, new THREE.CylinderGeometry(0.075, 0.07, 0.13, 16), M.boot, 0, -SHIN + 0.05, 0); { const c = add(kn, tor(0.074, 0.02), M.trim, 0, -SHIN + 0.12, 0); c.rotation.x = PI / 2; }
    add(ft, sph(0.08), M.boot, 0, -0.012, 0.045).scale.set(0.95, 0.66, 1.62); add(ft, new THREE.CylinderGeometry(0.066, 0.06, 0.022, 20), M.sole, 0, -ANKLE + 0.011, 0.045).scale.z = 1.72;
    limb[k] = { sh, el, hand, hip, kn, ft, s };
  }
  root.traverse((o) => { o.userData.tpFigure = true; if (o.isMesh) o.frustumCulled = false; });
  // Weicher Fleck unter den Füßen: ohne ihn schwebt die Figur (die Schattenkarte zeichnet nicht jedes Gerät)
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; { const g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(12,16,44,.62)'); q.addColorStop(0.55, 'rgba(12,16,44,.34)'); q.addColorStop(1, 'rgba(12,16,44,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); blob.userData.tpFigure = true; blob.renderOrder = 2;
  return { blob, pack, root, tilt, hips, chest, head, tails, ...limb };
}

// ---------- Haltung als Zahlenreihe, damit sich zwei Haltungen überblenden lassen ----------
// Hüfte: y (Versatz), z, Kippen vor/seitlich/drehen; Brust: vor/seitlich/drehen; Kopf: nicken/drehen/neigen; Arm: vor(−)/seitlich ab(+)/Ellenbogen/Drehung; Bein: vor(−)/seitlich ab(+)/Knie/Fuß; Fuß zusätzlich: nach außen drehen(+)/Außenkante hoch(+)
const N = 31, I = { hy: 0, hz: 1, tx: 2, tz: 3, ty: 4, cx: 5, cz: 6, cy: 7, nx: 8, ny: 9, nz: 10, aL: 11, aR: 15, bL: 19, bR: 23, fL: 27, fR: 29 };
const P = () => new Float32Array(N);
const arm = (p, k, x, z, e, y = 0) => { const i = I['a' + k]; p[i] = x; p[i + 1] = z; p[i + 2] = e; p[i + 3] = y; };
const leg = (p, k, x, z, kn, f = 0) => { const i = I['b' + k]; p[i] = x; p[i + 1] = z; p[i + 2] = kn; p[i + 3] = f; };
const foot = (p, k, out, roll) => { const i = I['f' + k]; p[i] = out; p[i + 1] = roll; };
// Bein auf einen Fußpunkt richten (zweigliedrig): dz nach vorn, dy vom Hüftgelenk nach unten (positiv), toe = Fußneigung zum Boden
function reach(p, k, dz, dy, toe = 0, side = 0) {
  const t = p[I.tx], cz = Math.cos(t), sz = Math.sin(t); [dz, dy] = [dy * sz + dz * cz, dy * cz - dz * sz]; toe -= t;   // Oberkörper gekippt: der Fuß bleibt trotzdem auf seinem Punkt
  const d = clamp(Math.hypot(dz, dy), 0.12, THIGH + SHIN - 0.004), a = Math.atan2(dz, dy);
  const kn = PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1)), h = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
  leg(p, k, -(a + h), side, kn, (a + h) - kn + toe);
}
/** Seitlicher Beinwinkel, damit der Fuß dx weiter außen steht als die Hüfte; bei gebeugtem Knie zählt nur, was in Richtung des Oberschenkels liegt */
const spreiz = (dx, dy, dz) => Math.asin(clamp(dx / (THIGH + (dy * dy + dz * dz - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH)), -1, 1));

// ---------- Gegenstände, die es im Dorf nicht als Modell gibt ----------
const bx = (g, w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
export const GEAR = {
  sled: () => {   // Rodel: zwei Kufen mit Hörnern, Streben, Lattensitz
    const g = new THREE.Group(), w = new THREE.MeshLambertMaterial({ color: 0xa8713c }), d = new THREE.MeshLambertMaterial({ color: 0x7a4a22 }), m = new THREE.MeshLambertMaterial({ color: 0x9aa4b0 });
    for (const x of [-0.24, 0.24]) { bx(g, 0.045, 0.05, 1.05, d, x, 0.05, 0.12); bx(g, 0.05, 0.015, 1.05, m, x, 0.02, 0.12); bx(g, 0.045, 0.05, 0.34, d, x, 0.14, 0.75, -0.75); for (const z of [-0.2, 0.36]) bx(g, 0.04, 0.2, 0.045, d, x * 0.95, 0.15, z); }
    for (const z of [-0.2, 0.36]) bx(g, 0.5, 0.04, 0.05, d, 0, 0.235, z); for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) bx(g, 0.075, 0.025, 0.95, w, x, 0.265, 0.08); bx(g, 0.52, 0.035, 0.04, d, 0, 0.26, 0.84); return g;
  },
  mallet: () => { const g = new THREE.Group(); bx(g, 0.03, 0.3, 0.03, new THREE.MeshLambertMaterial({ color: 0x9a6434 }), 0, 0.1, 0); bx(g, 0.1, 0.1, 0.17, new THREE.MeshLambertMaterial({ color: 0x7a4a22 }), 0, 0.27, 0); return g; },
  chisel: () => { const g = new THREE.Group(); bx(g, 0.035, 0.13, 0.035, new THREE.MeshLambertMaterial({ color: 0xb03a2e }), 0, 0, 0); bx(g, 0.03, 0.17, 0.012, new THREE.MeshLambertMaterial({ color: 0xc4ccd4 }), 0, 0.14, 0); return g; },
  lantern: () => { const g = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: 0xffc766 }), d = new THREE.MeshLambertMaterial({ color: 0x5a3820 }); bx(g, 0.02, 0.02, 0.55, d, 0, 0, 0.22); const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), glow); b.position.set(0, -0.27, 0.46); b.scale.y = 1.12; g.add(b); bx(g, 0.012, 0.14, 0.012, d, 0, -0.07, 0.46); bx(g, 0.1, 0.02, 0.1, d, 0, -0.13, 0.46); bx(g, 0.1, 0.02, 0.1, d, 0, -0.42, 0.46); return g; },
  gift: () => { const g = new THREE.Group(), r = new THREE.MeshLambertMaterial({ color: 0xe8b53a }); bx(g, 0.34, 0.26, 0.28, new THREE.MeshLambertMaterial({ color: 0x2f7d4f }), 0, 0, 0); bx(g, 0.05, 0.27, 0.29, r, 0, 0, 0); bx(g, 0.35, 0.27, 0.05, r, 0, 0, 0); return g; },
  book: () => { const g = new THREE.Group(), c = new THREE.MeshLambertMaterial({ color: 0x7a2230 }), p = new THREE.MeshLambertMaterial({ color: 0xf3ead6 }); for (const q of [-1, 1]) { const a = bx(g, 0.15, 0.012, 0.21, c, q * 0.073, 0, 0); a.rotation.z = q * 0.16; const b = bx(g, 0.138, 0.016, 0.195, p, q * 0.07, 0.012, 0); b.rotation.z = q * 0.16; } return g; },
};

export function createThirdPerson({ scene, camera, player, heightAt, trees, state, keep = [], reduced = false, warm = null }) {
  const S = { on: false, active: false, d: 0, yaw: 0, ph: 0, sp: 0, ext: 0, key: '', from: P(), blend: 1, floor: null, land: 0, air: 0, throwT: 9, turn: 0, lastTurn: 0, idle: 0, sway: 0, wind: 0, gx: 0, gz: 0, br: 0, tk: 0, pu: 0, pp: 0, gr: 0, airK: 0, lean: 0, edge: 0 };
  try { S.on = localStorage.getItem('thirdPerson') === '1'; } catch { /* egal */ }
  let W = null;                                         // die Figur, erst beim ersten Einschalten gebaut
  const cur = P(), tgt = P(), fp = { pos: new THREE.Vector3(), rot: new THREE.Euler(0, 0, 0, 'YXZ'), near: 0.25, saved: false, roomed: null };
  const last = new THREE.Vector3(), piv = new THREE.Vector3(), dir = new THREE.Vector3(), v3 = new THREE.Vector3(), hidden = [];
  let props = null, hadLast = false, lastSpace = null, cands = [], candAt = 0, candScene = null;
  const viewCam = new THREE.PerspectiveCamera(), slideR = new THREE.Vector3(), slideP = new THREE.Vector3(), shownR = new THREE.Vector3(), shownP = new THREE.Vector3(); let slideT = 1, slideY = 0, shownY = 0;   // sanfter Übergang beim Hinsetzen und Aufsteigen
  const candPos = new THREE.Vector3(), ray = new THREE.Raycaster(); ray.layers.enableAll();

  // ---------- Gegenstände in der Hand ----------
  function prop(k, make) { if (!props[k]) { const g = make(); g.traverse((o) => { o.userData.tpFigure = true; if (o.isMesh) o.frustumCulled = false; }); props[k] = g; } return props[k]; }
  function setProps(list) {   // list: [{ key, make, hand: 'L'|'R'|'foot'|'chest', at: (g) => … }]
    for (const k in props) props[k].visible = false;
    for (const it of list || []) { const g = prop(it.key, it.make); if (!g) continue; const par = it.on === 'L' || it.on === 'R' ? W[it.on].hand : it.on === 'footL' ? W.L.ft : it.on === 'footR' ? W.R.ft : it.on === 'chest' ? W.chest : W.root; if (g.parent !== par) par.add(g); g.visible = true; it.at?.(g); }
  }

  // ---------- Ski, Brett und Stöcke am Wichtel: passend zu seiner Größe, ohne Schuhe und mit kleiner Bindung ----------
  const MGEAR = (geo) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, transparent: true })); m.renderOrder = 1; m.castShadow = true; const g = new THREE.Group(); g.add(m); return g; };   // nach der durchscheinenden Pistenschicht zeichnen (wie in skihang.js)
  const POLE = 0.7, GRIP = 1.2 * POLE, _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _t = new THREE.Vector3(), _u = new THREE.Vector3();
  const mkSki = () => { const g = MGEAR(gearGeo('ski', 0xe5484d, 0xffffff, { single: true, small: true })); g.scale.setScalar(0.84); return g; };
  const inRoot = (o, out) => W.root.worldToLocal(o.getWorldPosition(out));
  function pole(sg) {   // Richtung des Stocks im Raum der Figur, nicht der Hand: so zeigt die Spitze immer dorthin, wo sie hingehört
    return (g) => {
      const h = inRoot(W[sg > 0 ? 'L' : 'R'].hand, _t), t = S.tk, p = S.pu, k0 = 0.5 - 0.5 * Math.cos(S.pp * 2 * PI), lift = S.pp > 0.5 ? Math.sin((S.pp - 0.5) * 2 * PI) : 0;
      if (S.key === 'sit') _u.set(-sg * 0.1, 0.35, -1); else {
        _u.set(-sg * mix(0.16, 0.03, t), mix(Math.max(0.1, h.y - 0.05) * 1.2, 0.16, Math.max(t, S.airK)), mix(0.75, 1, t)).normalize();   // Spitzen nach hinten, in der Hocke fast waagrecht
        if (p > 0) { v3.set(sg * 0.3, 0.02 + lift * 0.2, mix(0.12, -0.75, k0)); _u.lerp(v3.sub(h).negate().normalize(), p); }                       // Stockschub: Spitze neben dem Fuß einstechen, nach hinten durchdrücken
      }
      _u.normalize(); W[sg > 0 ? 'L' : 'R'].hand.getWorldQuaternion(_q).invert(); W.root.getWorldQuaternion(_q2); g.quaternion.copy(_q).multiply(_q2).multiply(_q2.setFromUnitVectors(UP, _u)); g.position.copy(v3.set(0, -GRIP, 0).applyQuaternion(g.quaternion));
    };
  }
  const footSki = (g) => { g.position.set(0, -ANKLE - 0.03, 0.05); g.rotation.set(0, PI, 0); };
  const onBoard = (g) => {   // Brett unter beiden Füßen (Spitze rechts, Zehenkante vorn); folgt den Füßen auch in der Luft und im Lift
    inRoot(W.L.ft, _t); inRoot(W.R.ft, _u); g.position.set((_t.x + _u.x) / 2, (_t.y + _u.y) / 2 - ANKLE - BOARD_Y + 0.004, (_t.z + _u.z) / 2 + 0.03); g.rotation.set(0, PI / 2, 0);
  };
  // Sprungski: länger als die Pistenski, ohne Stöcke. Sie liegen immer in der Ebene der Figur (= Hang bzw. Flugbahn), der Fußballen steht in der Bindung, die Ferse darf sich heben.
  const mkJumpSki = () => { const g = MGEAR(gearGeo('ski', 0xe5484d, 0xffffff, { single: true, nobind: true })), m = g.children[0], b = new THREE.MeshLambertMaterial({ color: 0x30343f }); m.rotation.y = PI; m.position.z = 0.16; m.scale.x = 1.15; bx(g, 0.075, 0.009, 0.25, b, 0, 0.0305, 0.045); bx(g, 0.08, 0.045, 0.03, b, 0, 0.045, 0.185); g.name = 'sprungski'; return g; };
  const _jQ = new THREE.Quaternion(), _jE = new THREE.Euler(0, 0, 0, 'YXZ');
  const jumpSki = (sg) => (g) => {
    const k = sg > 0 ? 'L' : 'R', ft = W[k].ft, q = S.jp; if (!q) return;
    W.root.getWorldQuaternion(_q2).invert(); ft.getWorldQuaternion(_jQ).premultiply(_q2);                          // Fuß, wie ihn die Haltung stellt (nur im Sturz gültig)
    g.quaternion.setFromEuler(_jE.set(0, sg * q.v, 0)).slerp(_jQ, q.cr); _q.setFromEuler(_jE.set(q['h' + k] * (1 - q.cr), 0, 0)).premultiply(g.quaternion);
    ft.quaternion.copy(ft.parent.getWorldQuaternion(_jQ).premultiply(_q2).invert()).multiply(_q);
    inRoot(ft, g.position).add(_t.set(0, -ANKLE, BALL).applyQuaternion(_q)).add(_t.set(0, -SKI_Y, -BALL).applyQuaternion(g.quaternion));
  };
  const JUMP_SET = [{ key: 'jumpL', on: 'root', make: mkJumpSki, at: jumpSki(1) }, { key: 'jumpR', on: 'root', make: mkJumpSki, at: jumpSki(-1) }];
  const SKI_SET = [{ key: 'skiL', on: 'footL', make: mkSki, at: footSki }, { key: 'skiR', on: 'footR', make: mkSki, at: footSki }, { key: 'poleL', on: 'L', make: () => mkPole(), at: pole(1) }, { key: 'poleR', on: 'R', make: () => mkPole(), at: pole(-1) }];
  const mkPole = () => { const g = MGEAR(poleGeo(0xe5484d)); g.children[0].scale.setScalar(POLE); g.rotation.order = 'YXZ'; return g; };
  const BOARD_SET = [{ key: 'board', on: 'root', make: () => { const g = MGEAR(gearGeo('board', 0x2a62d6, 0xffc83d, { look: 1, small: true })); g.scale.setScalar(0.84); return g; }, at: onBoard }];
  function rideState(s, dt, v) {   // Bremsen, Hocke, Stockschub und Kantenlage weich nachführen
    const on = s.gear && s.pose !== 'sit', bd = s.gear === 'board', to = (k, x, r) => { S[k] += ((on ? x : 0) - S[k]) * ease(r, dt); };
    const push = s.push && !s.air && !s.brake ? 1 : 0; to('br', s.across ? 1 : s.air ? 0 : (s.brake || 0) * ss(0.2, 1.2, v), 7); to('pu', push, 6); to('tk', s.push || s.air || s.brake ? 0 : (s.tuck || 0) * ss(2, 5, v), 5); to('gr', s.air && s.grab ? 1 : 0, 9); to('airK', s.air ? 0.6 : 0, 8);
    to('lean', s.air ? 0 : (s.steer || 0) * ss(1, 7, v) * (bd ? 0.55 : 0.34) * (1 - S.br * 0.7), 8);
    if (S.pu > 0.02) S.pp = (S.pp + dt * mix(0.75, 1.15, clamp(v / 9, 0, 1))) % 1; else S.pp = 0;
    S.edge = bd ? -S.lean - (s.across ? 0 : S.br * 0.34) : 0;   // Brett: Kippen um die Längsachse, minus = Fersenkante
  }

  // ---------- Gang: Füße folgen der wirklich zurückgelegten Strecke, darum rutscht kein Fuß ----------
  function gait(p, s, dt, v, look) {
    const w = ss(0.12, 0.7, v), r = ss(2.0, 4.4, v);                       // w: geht überhaupt, r: 0 = gehen, 1 = rennen
    const step = mix(0.36, 0.62, ss(0.3, 2.2, v)) + r * 0.42;              // Schrittlänge in Metern
    S.ph = (S.ph + v * dt / (2 * step) * (S.rev ? -1 : 1) + 1) % 1;                               // eine Runde = zwei Schritte
    const duty = Math.min(mix(0.62, 0.36, r), 0.57 / (2 * step)), S2 = step * duty, lift = mix(0.07, 0.2, r);
    const bob = mix(0.018, 0.05, r) * w, two = S.ph * 4 * PI, one = S.ph * 2 * PI;
    p[I.hy] = -0.022 * w - r * 0.035 + bob * Math.cos(two + (r > 0.5 ? PI * 0.55 : PI * 0.15));
    p[I.tx] = w * mix(0.03, 0.2, r); p[I.ty] = Math.cos(one) * 0.1 * w; p[I.tz] = Math.sin(one) * 0.045 * w * (1 - r * 0.5);
    p[I.cx] = w * mix(0.02, 0.08, r); p[I.cy] = -Math.cos(one) * mix(0.14, 0.26, r) * w; p[I.cz] = -p[I.tz] * 0.8;
    const br = Math.sin(S.idle * 1.7);                                     // im Stand: Atmen, Gewicht verlagern
    if (w < 1) { const i = 1 - w, sw = Math.sin(S.idle * 0.45); p[I.cx] += (0.012 + br * 0.012) * i; p[I.tz] += sw * 0.03 * i; p[I.cz] -= sw * 0.035 * i; p[I.hy] -= Math.abs(sw) * 0.004 * i; }
    for (const [k, off, sg] of [['L', 0, 1], ['R', 0.5, -1]]) {
      const f = (S.ph + off) % 1; let z, y, toe = 0;
      if (f < duty) { const u = f / duty; z = mix(S2, -S2, u); y = 0; if (u > 0.72) { const q = (u - 0.72) / 0.28; toe = q * mix(0.5, 0.8, r); y = q * 0.035; } else if (u < 0.12) toe = -(1 - u / 0.12) * mix(0.3, 0.12, r); }
      else { const u = (f - duty) / (1 - duty), e = u * u * (3 - 2 * u); z = mix(-S2, S2, e); y = Math.sin(PI * Math.pow(u, mix(0.8, 0.62, r))) * lift + (1 - u) * 0.035; toe = mix(mix(0.5, 0.9, r), -0.25, ss(0, 0.8, u)); }
      const hipDrop = HIP - ANKLE + p[I.hy], gr = footGround(s, k, z * w);
      const stand = 1 - w;
      reach(p, k, z * w + stand * sg * 0.012, hipDrop - y * w - gr, toe * w, 0.02 + stand * 0.035);
      // Armschwung gegengleich zum Bein, beim Rennen mit angewinkelten Ellenbogen
      const a = Math.cos(one + (off ? PI : 0) + 0.15);                     // +: Bein dieser Seite vorn
      arm(p, k, a * mix(0.45, 0.85, r) * w - 0.05 - r * 0.1 - p[I.tx] * 0.7, mix(0.15, 0.2, r) + stand * (0.02 + br * 0.012), -mix(mix(0.22, 0.42, w), 1.45, r) - (a < 0 ? -a * 0.25 * w : 0), 0);
    }
    if (S.turn > 0) { const q = Math.sin(S.turn * PI * 2); p[S.turn > 0.5 ? I.bL : I.bR] -= Math.abs(q) * 0.3; p[(S.turn > 0.5 ? I.bL : I.bR) + 2] += Math.abs(q) * 0.55; }   // kleine Schritte beim Drehen auf der Stelle
    headLook(p, look, 1);
  }
  const _fg = { L: 0, R: 0 };
  function footGround(s, k, z) {   // Hang: jeder Fuß steht auf dem Boden unter ihm
    if (!s.slope) return 0;
    const sg = k === 'L' ? 1 : -1, sy = Math.sin(S.yaw), cy = Math.cos(S.yaw), x = root().position.x + sy * z + cy * HIPX * sg, zz = root().position.z + cy * z - sy * HIPX * sg;
    const h = clamp(heightAt(x, zz) - heightAt(root().position.x, root().position.z), -0.16, 0.2); _fg[k] += (h - _fg[k]) * 0.35; return _fg[k];
  }
  const root = () => W.root;
  function headLook(p, l, k) { p[I.ny] += clamp(l.yaw, -1.15, 1.15) * k; p[I.nx] += clamp(-l.pitch, -0.6, 0.55) * 0.8 * k - (p[I.tx] + p[I.cx]) * 0.7; }

  // ---------- Haltungen ----------
  const SKI_Y = 0.034, BOARD_Y = 0.05;   // Sohle über dem Schnee: Ski- bzw. Brettdicke samt Bindungsplatte
  const legsStand = (p, bend = 0, wide = 0.05, dz = 0) => { p[I.hy] -= bend; for (const k of ['L', 'R']) reach(p, k, dz, HIP - ANKLE + p[I.hy], 0, wide); };
  const POSES = {
    walk: (p, s, dt, v, l) => {
      gait(p, s, dt, v, l);
      if (s.carry) { arm(p, 'L', -1.0, 0.05, -1.0, 0.35); arm(p, 'R', -1.0, 0.05, -1.0, 0.35); }              // Paket vor dem Bauch
      if (s.handR) arm(p, 'R', -0.55 + p[I.aR] * 0.12, 0.16, s.handR === 'cup' ? -1.35 : -1.0);                 // Werkzeug oder Tasse ruhig halten
      if (s.handL) arm(p, 'L', -0.75 + p[I.aL] * 0.1, 0.22, -0.75);                                             // Laterne
      if (s.sip > 0) { const q = s.sip; arm(p, 'R', mix(-0.55, -1.25, q), 0.05, mix(-1.35, -2.1, q), 0.5 * q); p[I.nx] -= 0.22 * q; }
    },
    jump: (p, s, dt, v, l) => { const up = clamp(s.vy / 5, -1, 1), t = 0.5 + 0.5 * up; p[I.tx] = 0.08; leg(p, 'L', -0.95 + 0.25 * t, 0.04, 1.2 - 0.3 * t, 0.35); leg(p, 'R', 0.1 - 0.35 * (1 - t), 0.05, 0.75 - 0.25 * t, 0.5); arm(p, 'L', -1.1 - 0.9 * t, 0.55, -0.55); arm(p, 'R', -0.7 - 0.9 * t, 0.6, -0.55); headLook(p, l, 0.7); },
    lay: (p, s) => {   // Schneeengel: nach hinten in den Schnee, Arme und Beine rudern
      const k = Math.sin(PI * clamp(s.k, 0, 1)), f = ss(0.05, 0.75, k), w = Math.sin(s.k * 26) * 0.5 + 0.5; p[I.tx] = -PI / 2 * f; p[I.hy] = -(HIP - 0.17) * f; p[I.hz] = 0.1 * f;
      for (const q of ['L', 'R']) { arm(p, q, mix(-0.4, 0.05, f), 0.25 + f * (0.4 + w * 1.7), -0.12); leg(p, q, mix(-0.3, 0, f), 0.05 + f * w * 0.5, mix(0.5, 0.05, f), -0.2 * f); }
    },
    sit: (p, s, dt, v, l) => {   // Hüfte ist hier der Bezugspunkt (state gibt die Augenhöhe im Sitzen)
      p[I.cx] = s.lean || 0; p[I.cz] = s.roll || 0; const b = Math.sin(S.idle * 1.6) * 0.012; p[I.cx] += b;
      for (const k of ['L', 'R']) { leg(p, k, -1.42 + (s.legs || 0), s.wide || 0.12, 1.35 + (s.knee || 0), 0.05); arm(p, k, -0.62, 0.1, -0.85, 0.25); }
      if (s.hands === 'bar') { const q = s.steer || 0; arm(p, 'L', -1.12 - q * 0.25, 0.16, -0.42 + q * 0.25); arm(p, 'R', -1.12 + q * 0.25, 0.16, -0.42 - q * 0.25); p[I.cy] = q * 0.18; }
      if (s.hands === 'reins') { const q = Math.sin(S.idle * 7) * 0.04 * clamp(Math.abs(v) / 3, 0, 1); for (const k of ['L', 'R']) arm(p, k, -0.72 + q, 0.05, -0.95, 0.12); }
      if (s.hands === 'cup') { const q = s.sip || 0; arm(p, 'R', mix(-0.6, -1.2, q), 0.04, mix(-1.2, -2.05, q), 0.5 * q + 0.1); p[I.nx] -= 0.2 * q; }
      if (s.hands === 'keys') for (const k of ['L', 'R']) { const q = Math.max(0, Math.sin(S.idle * 6 + (k === 'L' ? 0 : 2.4))) * 0.07; arm(p, k, -0.78 - q, 0.08 + Math.sin(S.idle * 0.9) * 0.12, -0.78 + q); }   // an der Orgel
      if (s.hands === 'rail') for (const k of ['L', 'R']) arm(p, k, -0.35, 0.42, -0.5);
      headLook(p, l, 1);
    },
    lie: (p) => { p[I.tx] = -PI / 2; p[I.hy] = -(HIP - 0.13); for (const k of ['L', 'R']) { arm(p, k, -0.45, 0.15, -1.25, 0.9); leg(p, k, 0, 0.05, 0.05, 0.1); } p[I.nx] = 0.18 + Math.sin(S.idle * 1.2) * 0.012; },
    ride: (p, s, dt, v, l) => {   // stehend mitfahren: hinten auf Kufen, Hände am Bügel; push = abstoßen
      p[I.tx] = s.lean || 0.12; p[I.tz] = s.roll || 0; const j = Math.sin(S.idle * 17) * 0.006 * clamp(Math.abs(v) / 5, 0, 1); legsStand(p, 0.05 + j, 0.07, 0.03);
      if (s.push > 0) { const q = Math.sin(s.push * PI); reach(p, 'R', -0.3 * q + 0.03, HIP - ANKLE + p[I.hy] + 0.02, 0.4 * q, 0.05); p[I.hy] -= 0.02 * q; p[I.tx] += 0.1 * q; }
      for (const k of ['L', 'R']) arm(p, k, -1.0, 0.08, -0.45); headLook(p, l, 1);
    },
    skate: (p, s, dt, v, l) => {
      if (s.flip > 0) { const q = Math.sin(clamp(s.flip, 0, 1) * PI); for (const k of ['L', 'R']) { leg(p, k, -1.55 * q, 0.04, 1.75 * q + 0.1, 0.1); arm(p, k, mix(-2.6, -0.9, q), 0.15, -0.9 * q); } p[I.cx] = 0.45 * q; return; }
      if (s.spin > 0) { const q = Math.sin(clamp(s.spin, 0, 1) * PI); legsStand(p, 0.03, 0.03); leg(p, 'R', mix(0, -0.35, q), 0.02, mix(0.1, 0.9, q), 0.3); for (const k of ['L', 'R']) arm(p, k, mix(-0.2, -1.1, q), mix(1.2, 0.12, q), mix(-0.15, -1.7, q), 0.7 * q); return; }
      // Gleitschritt: abwechselnd nach schräg hinten abstoßen, Oberkörper pendelt über das Standbein
      const g = clamp(v / 5, 0, 1); if (s.push) S.ph = (S.ph + dt * mix(0.55, 0.95, clamp(v / 8, 0, 1))) % 1; const o = S.ph * 2 * PI, e = S.sway = mix(S.sway, s.push ? 1 : 0, ease(3, dt)), m = Math.sin(o);
      p[I.tx] = 0.1 + 0.2 * g; p[I.cx] = 0.06; p[I.tz] = m * 0.1 * e + (s.roll || 0) * 1.4; p[I.cy] = m * 0.22 * e; p[I.ty] = -m * 0.08 * e; p[I.hy] = -0.05 - 0.05 * g - Math.abs(m) * 0.02 * e;
      for (const [k, sg] of [['L', 1], ['R', -1]]) { const b = Math.max(0, sg * m) * e, h = HIP - ANKLE - 0.04 + p[I.hy]; reach(p, k, 0.05 - b * 0.3, h - b * 0.07, b * 0.35, 0.05 + b * 0.42); arm(p, k, sg * m * 0.75 * e + 0.12, 0.32 + 0.12 * (1 - e), -0.45); }
      headLook(p, l, 1);
    },
    ski: (p, s, dt, v, l) => {   // S.br, S.tk, S.pu: Bremsen (Pflug), Hocke, Stockschub, weich nachgeführt
      const t = S.tk, c = S.br, g = S.pu, w = S.pp * 2 * PI, k0 = 0.5 - 0.5 * Math.cos(w), dive = g * k0, b = 0.07 + 0.13 * t + 0.05 * c + 0.05 * dive, side = 0.03 + 0.33 * c;   // dive: Oberkörper fällt in den Stockschub
      p[I.tx] = 0.16 + 0.46 * t + 0.1 * c + 0.38 * dive; p[I.cx] = 0.08 + 0.24 * t + 0.16 * dive; p[I.cz] = -S.lean * 0.55; p[I.hy] = -b;
      for (const [k, sg] of [['L', 1], ['R', -1]]) {
        reach(p, k, 0.06, (HIP - ANKLE - SKI_Y - b + sg * HIPX * Math.tan(S.lean)) / Math.cos(side), 0, side); foot(p, k, -0.27 * c, -side * (1 - 0.55 * c));
        arm(p, k, mix(mix(-0.6, -0.98, t), mix(-1.55, 0.55, k0), g), mix(0.3 + 0.2 * c, 0.05, t) * (1 - 0.45 * g), mix(mix(-0.8, -1.75, t), mix(-0.75, -0.12, k0), g));
      }
      if (s.air) { const q = S.gr; p[I.tx] = mix(0.12, 0.3, q); p[I.cx] = mix(0.05, 0.5, q); for (const k of ['L', 'R']) { reach(p, k, mix(0.1, 0.16, q), HIP - ANKLE - mix(0.1, 0.24, q), -0.12, 0.03); foot(p, k, 0, -0.03); arm(p, k, -0.55, 0.85, -0.5); } arm(p, 'R', mix(-0.55, -0.7, q), mix(0.85, 0.16, q), mix(-0.5, -0.1, q)); }
      headLook(p, l, 0.8);
    },
    board: (p, s, dt, v, l) => {   // quer auf dem Brett (rechter Fuß vorn), Kopf über die Schulter in Fahrtrichtung; beim Bremsen dreht sich alles nach vorn, das Brett steht quer
      const c = S.br, q = s.air ? S.gr : 0, b = 0.1 + 0.06 * c + 0.05 * Math.abs(S.lean) + 0.05 * S.tk, side = 0.3; p[I.hy] = -b; p[I.tx] = 0.14 + 0.16 * c + 0.1 * S.tk + Math.max(0, -S.edge) * 0.2; p[I.cx] = 0.06 + 0.5 * q; p[I.cy] = -0.4 * (1 - c);
      for (const [k, o] of [['L', 0.12], ['R', 0.25]]) { reach(p, k, -0.03, (HIP - ANKLE - BOARD_Y - b - (s.air ? mix(0.05, 0.17, q) : 0)) / Math.cos(side), 0, side); foot(p, k, o, -side); arm(p, k, -0.3 - 0.35 * c, 0.85 - 0.15 * c, -0.45); }
      if (q > 0) arm(p, 'R', mix(-0.3, -0.75, q), mix(0.85, 0.1, q), -0.45 * (1 - q)); else if (S.pu > 0.01) { const o = Math.sin(S.pp * 2 * PI) * S.pu; p[I.tz] = o * 0.12; p[I.hy] -= Math.abs(o) * 0.03; }   // Anschieben: mit dem Körper wippen
      p[I.ny] += clamp(l.yaw - PI / 2 * (1 - c), -1.3, 1.15) * mix(0.95, 0.8, c); p[I.nx] += clamp(-l.pitch, -0.6, 0.55) * 0.6;
    },
    // Skispringen: gerechnet wird mit Hüfte und Füßen über den Ski (d: Hüfte über dem Knöchel, hz: Hüfte vor dem Knöchel, st: Schrittlänge, hL/hR: Ferse hoch, side: Beine breit, v: V-Stellung).
    // Alle Werte laufen weich ineinander, die Füße bleiben dabei immer auf den Ski; die Ski selbst legt jumpSki() an.
    skijump: (p, s, dt) => {
      const f = s.phase; if (f !== S.jf) { S.jf = f; S.jt = 0; } S.jt += dt; let z, rate = 9;
      const crash = f === 'crash' || f === 'crashed', wob = clamp(s.wob || 0, -1, 1), STAND = { d: 0.4, hz: -0.01, st: 0, hL: 0, hR: 0, side: 0.05, v: 0, tx: 0.2, cx: 0.06, nx: -0.16, ax: -0.12, az: 0.42, ae: -0.35 };
      if (f === 'ready' || f === 'inrun') { const c = clamp((1 - s.h) / 0.75, 0, 1), d = mix(0.41, 0.245, c), hz = mix(-0.02, -0.12, c); rate = 14; z = { d, hz, st: 0, hL: 0, hR: 0, side: spreiz(SPUR.x - HIPX, d, hz), v: 0, tx: mix(0.22, 0.98, c), cx: mix(0.06, 0.3, c), nx: mix(-0.2, -0.95, c), ax: mix(-0.1, 0.32, c), az: 0.13, ae: mix(-0.35, -0.06, c) }; }   // Hocke: Hüfte tief und hinten, Rücken flach, Arme am Körper nach hinten
      else if (f === 'flight') { rate = 7; z = { d: 0.32, hz: 0.28, st: 0, hL: 0.25, hR: 0.25, side: 0.3, v: 0.25, tx: 0.92, cx: 0.05, nx: -0.62, ax: 0.14, az: 0.2, ae: -0.05 }; }   // gestreckt von den Knöcheln bis zum Kopf über die Ski gelegt
      else if (f === 'flare' || (f === 'outrun' && S.jt < 1.3 && !s.quer)) { z = { d: f === 'flare' ? 0.36 : 0.275, hz: 0, st: 0.2, hL: 0, hR: 0.55, side: 0.05, v: 0, tx: 0.06, cx: 0.02, nx: 0, ax: -0.1, az: 1.32, ae: -0.12 }; }   // Telemark: ein Ski vorn, einer hinten
      else if (f === 'result') { const j = Math.sin(S.idle * 7) * 0.12; z = { ...STAND, d: 0.43, tx: 0.02, cx: 0.02, ...(s.fell ? { nx: 0.35, ax: -0.1, az: 0.15, ae: -0.2 } : { nx: -0.15, ax: -2.7, az: -0.45 - j, ae: -0.25 }) }; }
      else if (crash) z = { ...STAND, d: 0.34, v: 0.3, side: 0.25 };
      else if (s.quer) { rate = 8; z = { ...STAND, d: 0.3, hz: -0.03, side: 0.09, tx: 0.3, cx: 0.12, ax: -0.55, az: 0.8, ae: -0.45 }; }   // quer abschwingen: tief in den Knien, Arme zum Ausgleichen weit
      else { rate = 4; z = STAND; }
      const q = S.jp ||= { ...z, cr: 0 }, e = S.key !== S.jk ? 1 : ease(rate, dt); S.jk = S.key; for (const k in z) q[k] += (z[k] - q[k]) * e; q.cr += ((crash ? 1 : 0) - q.cr) * (e === 1 ? 1 : ease(8, dt));
      p[I.hy] = ANKLE + SKI_Y + q.d - HIP; p[I.hz] = q.hz; p[I.tx] = q.tx; p[I.cx] = q.cx; p[I.nx] = q.nx; p[I.tz] = f === 'flight' ? clamp(-wob * 0.5, -0.4, 0.4) : 0; if (s.quer) { p[I.cy] = -0.4 * s.quer; p[I.ny] = -0.75 * s.quer; }   // Ski quer, Brust und Blick bleiben talwärts
      for (const [k, sg] of [['L', 1], ['R', -1]]) {
        const h = q['h' + k], up = ANKLE * (Math.cos(h) - 1) + BALL * Math.sin(h), fwd = BALL * (1 - Math.cos(h)) + ANKLE * Math.sin(h), w = Math.cos(q.side);   // Ferse hoch: der Fuß dreht um den Ballen
        reach(p, k, (sg * q.st + fwd - q.hz) / w, (q.d - up) / w, 0, q.side);
        arm(p, k, q.ax + (f === 'flight' ? wob * sg * 0.5 : 0), q.az + (f === 'flight' ? Math.abs(wob) * 0.7 : 0), q.ae);
        if (q.cr > 0.01) { const i = I['b' + k], a = I['a' + k], c = q.cr, sw = Math.sin(S.idle * 13); for (const [n, to] of [[i, -0.7 - sg * 0.35], [i + 1, 0.3], [i + 2, 1], [i + 3, 0], [a, -1.4 + sg * 0.7 * sw], [a + 1, 1], [a + 2, -0.5]]) p[n] = mix(p[n], to, c); }
      }
    },
    fish: (p, s, dt, v, l) => { legsStand(p, 0.02, 0.06); const j = s.pull || 0; p[I.tx] = -0.12 * j; arm(p, 'R', -0.85 - 0.5 * j, 0.06, -0.75 - 0.4 * j, 0.15); arm(p, 'L', -0.95 - 0.5 * j, 0.02, -0.85 - 0.4 * j, 0.3); p[I.cx] = 0.06 + Math.sin(S.idle * 1.5) * 0.012; headLook(p, l, 1); },
    chop: (p, s, dt, v, l) => {   // Axt: weit ausholen, zuschlagen, zurückfedern (k 0…1, Treffer bei hit)
      const h = s.hit || 0.5, k = s.k, up = k < 0 ? 0 : k < h * 0.6 ? ss(0, h * 0.6, k) : 1 - ss(h * 0.6, h, k), after = k > h ? 1 - ss(h, 1, k) : 0; legsStand(p, 0.05 + after * 0.03, 0.1);
      p[I.cy] = -0.65 * up + 0.4 * after; p[I.cx] = 0.08 - 0.1 * up + 0.16 * after; arm(p, 'R', mix(-0.85, -1.6, up) - after * 0.15, 0.1 + 0.55 * up, mix(-0.6, -1.25, up) + after * 0.3); arm(p, 'L', mix(-0.95, -1.4, up) - after * 0.1, -0.15 - 0.1 * up, mix(-0.65, -0.95, up) + after * 0.25, 0.3); headLook(p, l, 0.7);
    },
    saw: (p, s) => { const q = Math.sin(s.ph); p[I.hy] = -0.27; p[I.tx] = 0.42; p[I.cx] = 0.25; for (const [k, d] of [['L', 0.16], ['R', -0.12]]) reach(p, k, d, HIP - ANKLE - 0.27 - (k === 'R' ? 0.02 : 0), k === 'R' ? 0.5 : 0, 0.06); p[I.cy] = q * 0.16; arm(p, 'R', -0.75 + q * 0.42, 0.06, -0.75 - q * 0.45); arm(p, 'L', -0.95, 0.16, -0.35, 0.3); p[I.nx] = -0.25; },
    dance: (p, s) => { const o = S.idle * 6; p[I.hy] = -0.04 - Math.abs(Math.sin(o)) * 0.03; p[I.tz] = Math.sin(o) * 0.08; legsStand(p, 0.01, 0.09); for (const k of ['L', 'R']) arm(p, k, -1.9 + Math.sin(o + (k === 'L' ? 0 : PI)) * 0.5, 0.35, -0.8); },
    hammer: (p, s, dt, v, l) => { legsStand(p, 0.02, 0.08); const q = s.k; p[I.cx] = 0.12; arm(p, 'L', -1.15, 0.05, -0.55, 0.2); arm(p, 'R', mix(-1.0, -1.45, q), 0.12, mix(-0.65, -1.35, q)); p[I.cy] = -0.15 * q; headLook(p, l, 0.6); },
    curl: (p, s) => {   // Eisstock: tief in die Knie, Arm pendelt zurück und schwingt durch
      const k = s.k; p[I.hy] = -0.2; p[I.tx] = 0.5; p[I.cx] = 0.2; reach(p, 'L', 0.18, HIP - ANKLE - 0.2, 0, 0.06); reach(p, 'R', -0.24, HIP - ANKLE - 0.22, 0.6, 0.06); arm(p, 'R', mix(-0.55, 0.75, k), 0.08, -0.08); arm(p, 'L', -0.4, 0.6, -0.5); p[I.nx] = -0.55;
    },
    wave: (p, s, dt, v, l) => { gait(p, s, dt, v, l); arm(p, 'R', -2.7, 0.35 + Math.sin(S.idle * 9) * 0.22, -0.35); },
  };

  function throwing(p) {   // Schneeball: ausholen und durchziehen, liegt über jeder anderen Haltung
    if (S.throwT > 0.6) return; const k = S.throwT / 0.6, b = 1 - ss(0.65, 1, k), f = ss(0.0, 0.28, k);
    p[I.aR] = mix(p[I.aR], mix(-2.9, -0.7, f), b); p[I.aR + 1] = mix(p[I.aR + 1], mix(0.55, 0.05, f), b); p[I.aR + 2] = mix(p[I.aR + 2], mix(-1.3, -0.1, f), b); p[I.cy] += mix(-0.55, 0.4, f) * b; p[I.cx] += 0.2 * f * b; p[I.aL] += -0.6 * (1 - f) * b;
  }
  function put(p) {
    const w = W; w.tilt.position.set(0, HIP + p[I.hy], p[I.hz]); w.tilt.rotation.set(p[I.tx], p[I.ty], p[I.tz]); w.hips.position.set(0, 0, 0);
    w.chest.rotation.set(p[I.cx], p[I.cy], p[I.cz]); w.head.rotation.set(p[I.nx], p[I.ny], p[I.nz]);
    if (winter) {
      const k = winter.amount.value;
      w.costume(k >= .5,S.idle,S.wind);
      w.head.position.y = HEADY + .037*k;
      w.pack.position.y = .23-.016*k;
      w.L.sh.position.x = SHX+.023*k;
      w.R.sh.position.x = -SHX-.023*k;
      w.blob.renderOrder = k ? 6 : 2;
      if (w.blob.visible) {
        w.blob.scale.multiplyScalar(1+.45*k);
        w.blob.material.opacity *= 1+.55*k;
      }
    }
    for (const k of ['L', 'R']) {
      const a = I['a' + k], b = I['b' + k], q = w[k]; q.sh.rotation.set(p[a], -q.s * p[a + 3], q.s * p[a + 1]); q.el.rotation.x = p[a + 2];
      q.hip.rotation.set(p[b], 0, q.s * p[b + 1]); q.kn.rotation.x = p[b + 2]; const f = I['f' + k]; q.ft.rotation.set(p[b + 3], q.s * p[f], q.s * p[f + 1]);
    }
  }
  function scarf(dt, v) {   // Schalenden: hängen, wehen mit dem Tempo
    S.wind += (clamp(v / 6, 0, 1.25) - S.wind) * ease(4, dt); const lean = cur[I.tx] + cur[I.cx], fl = (0.1 + 0.25 * S.wind);
    W.tails.forEach((t, i) => { const o = S.idle * (5 + 6 * S.wind) + i * 1.7; t.a.rotation.set(0.12 + S.wind * 0.95 - Math.min(lean, 0.5) * 0.7 + Math.sin(o) * fl * 0.35, 0, t.s * 0.07 + Math.sin(o * 0.7) * fl * 0.3); t.b.rotation.set(Math.sin(o - 1.1) * fl + S.wind * 0.12, 0, Math.sin(o * 0.7 - 1) * fl * 0.4); });
  }

  // ---------- Hindernisse hinter der Figur ----------
  const skipMesh = (o) => o.userData.tpFigure || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.isPoints || o.isSprite || !o.geometry || !o.visible;
  function collect(sc, c, now) {   // nahe, große, undurchsichtige Bauteile merken (Häuser, Wände, Möbel, Wagen); alle 1,5 s oder nach 5 m neu
    if (sc === candScene && now < candAt && candPos.distanceToSquared(c) < 25) return;
    candScene = sc; candAt = now + 1500; candPos.copy(c); cands.length = 0;
    const visit = (o) => {
      if (!o.visible || o.userData.tpFigure || o.userData.parts || o === camera || o.userData.noCam) return;   // parts: Personen und Tiere
      if (o.isMesh && !skipMesh(o)) {
        const g = o.geometry, m = Array.isArray(o.material) ? o.material[0] : o.material; if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
        if (r > 0.75 && m && !(m.transparent && m.opacity < 0.95) && m.depthWrite !== false && m.visible !== false && !o.userData.ground) { v3.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); if (v3.distanceTo(c) < r + 13 && r < 90) cands.push(o); }
      }
      for (const ch of o.children) visit(ch);
    };
    visit(sc);
  }
  const hits = [];
  function boom(s, want, now) {   // wie weit darf die Kamera zurück?
    let d = want; if (s.free) return d;
    const outdoor = s.outdoor !== false;
    if (outdoor) for (let q = 0.5; q <= want + 0.01; q += 0.45) {   // Boden und Bäume in Schritten
      const x = piv.x + dir.x * q, y = piv.y + dir.y * q, z = piv.z + dir.z * q; if (y < heightAt(x, z) + 0.28) { d = Math.min(d, q - 0.4); break; }
      let hit = false; const T = trees(); for (const c of T) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r && y < heightAt(c.x, c.z) + 6) { hit = true; break; } } if (hit) { d = Math.min(d, q - 0.35); break; }
    }
    if (s.rays !== false) {
      // Hängt nur oben etwas im Weg (Torbogen, Türsturz, Deckenbalken), duckt sich die Kamera darunter durch – nur so tief wie nötig, sonst sackt der Blick ab. Heran rückt sie erst, wenn auch unten und seitlich zu ist.
      collect(s.space || scene, s.center || piv, now); let top = probe(piv, dir, d + 0.35, s);
      if (outdoor && top < Infinity && ![-0.35, 0.35].some((q) => probe(lowP.set(piv.x + dir.z * q, piv.y, piv.z - dir.x * q), dir, d + 0.35, s) < Infinity)) top = Infinity;   // schmal und einzeln (Laterne, Schild, Pfosten): zieht vorbei, ohne dass die Kamera ausweicht
      if (top < Infinity) {
        let low = 0, k = 0; for (k of outdoor ? DUCKS : DUCK1) { lowP.copy(piv); lowP.y -= DUCK * k; ducked(lowD.copy(dir), k); low = probe(lowP, lowD, d + 0.35, s); if (low === Infinity) break; }
        if (low === Infinity) { S.duckHold = now + 260; S.duckK = k; }
        else {
          let n = 0; const y = lowP.y; for (const q of [-0.35, 0.35]) { lowP.set(piv.x + dir.z * q, y, piv.z - dir.x * q); if (probe(lowP, lowD, d + 0.35, s) < Infinity) n++; }   // ein einzelner Pfosten zählt nicht
          if (n) d = Math.min(d, Math.min(top, low) - 0.32);
        }
      }
    }
    return Math.max(0, d);
  }
  const DUCK = 0.55, DUCKS = [0.2, 0.4, 0.6, 0.8, 1], DUCK1 = [1], ducked = (q, k) => { const h = Math.hypot(q.x, q.z) || 1, y = mix(q.y, Math.min(q.y, 0.05), k), c = Math.sqrt(1 - y * y) / h; return q.set(q.x * c, y, q.z * c); }, lowP = new THREE.Vector3(), lowD = new THREE.Vector3();
  function probe(p, q, far, s) { ray.set(p, q); ray.far = far; ray.near = 0; hits.length = 0; ray.intersectObjects(cands, false, hits); for (const h of hits) if (!(s.own && own(h.object, s.own))) return h.distance; return Infinity; }
  function inside(s, want) {   // Räume: die Kamera bleibt zwischen den Wänden, auch vor Fenstern (stetig in der Blickrichtung, darf deshalb ohne Übergang wirken)
    const ok = (q) => s.room(camP.x + dir.x * q, camP.y + dir.y * q, camP.z + dir.z * q); let a = 0; if (!ok(0)) return 0;
    for (let q = 0.12; ; q += 0.12) { const e = Math.min(q, want); if (!ok(e)) { let b = e; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } return a; } a = e; if (e >= want) return want; }
  }
  const camP = new THREE.Vector3(), aim = (yaw, cb, bp) => dir.set(Math.sin(yaw) * cb, -Math.sin(bp), Math.cos(yaw) * cb);
  function swing(s, yaw, cb, bp, want, now, dt, jumped) {   // Räume: steht hinter der Figur gleich eine Wand oder ein Möbel, weicht die Kamera zur Seite aus, wo mehr Platz ist
    if (!s.room) { S.phi = (S.phi || 0) * (1 - ease(5, dt)); if (Math.abs(S.phi) < 0.002) S.phi = 0; if (S.phi) aim(yaw + S.phi, cb, bp); S.phiT = 0; return; }
    if (jumped || now > (S.phiAt || 0)) {
      S.phiAt = now + 110; let best = -9, to = 0; const hold = S.duckHold, holdK = S.duckK;
      for (const a of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) { aim(yaw + a, cb, bp); camP.copy(piv); const d = Math.min(boom(s, want, now), inside(s, want)), v = Math.min(d, 1.7) - Math.abs(a) * 0.42 + (Math.abs(a - (S.phiT || 0)) < 0.01 ? 0.14 : 0); if (v > best) { best = v; to = a; } if (a === 0 && d >= 1.7) break; }
      S.duckHold = hold; S.duckK = holdK; S.phiT = to;
    }
    S.phi = jumped ? S.phiT : S.phi + (S.phiT - S.phi) * ease(4.5, dt); aim(yaw + S.phi, cb, bp);
  }
  function slant(s, at, dt, now, yaw) {   // Ski, Brett und Schlitten liegen auf dem Hang auf: längs und quer mitneigen, in der Luft langsam zurück
    let gx = 0, gz = 0; if (s.tilt) { const e = 0.45, a = Math.sin(yaw) * e, c = Math.cos(yaw) * e, h = s.tilt; gx = Math.atan2(h(at.x - a, at.z - c) - h(at.x + a, at.z + c), 2 * e); gz = Math.atan2(h(at.x + c, at.z - a) - h(at.x - c, at.z + a), 2 * e); }
    const k = now ? 1 : ease(s.tilt ? 14 : 1.5, dt); S.gx += (clamp(gx, -0.8, 0.8) - S.gx) * k; S.gz += (clamp(gz, -0.6, 0.6) - S.gz) * k; if (s.tilt === undefined) S.gx = S.gz = 0;
  }
  const own = (o, list) => { for (let q = o; q; q = q.parent) if (list.includes(q)) return true; return false; };

  // ---------- Streicheln, Füttern, Anfassen: hingehen, Hand ausstrecken, Kamera schwenkt zur Seite ----------
  // [halbe Länge, halbe Breite, Höhe am Rücken, Höhe am Kopf] je Tier, bezogen auf seinen Ursprung (unskaliert)
  const BODY = { cat: [0.24, 0.13, 0.3, 0.38], fox: [0.32, 0.16, 0.44, 0.6], squirrel: [0.12, 0.08, 0.16, 0.2], deer: [0.72, 0.26, 1.1, 1.3], sheep: [0.42, 0.24, 0.62, 0.62], ox: [0.8, 0.36, 1.05, 1.0], donkey: [0.7, 0.28, 0.95, 1.0], bear: [0.95, 0.5, 1.0, 0.95], walrus: [0.9, 0.55, 0.75, 0.8], penguin: [0.2, 0.2, 0.55, 0.62], husky: [0.42, 0.18, 0.6, 0.72], spot: [0.12, 0.12, 0, 0] };
  const fo = { on: false, F: 0, a: 0, sh: 0, v: 0, tp: new THREE.Vector3(), u: new THREE.Vector3(), c: new THREE.Vector3(), M: new THREE.Vector3(), dir: new THREE.Vector3(), cam: new THREE.Vector3() }, tmp = P(), _m = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _cq = new THREE.Quaternion(), _fq = new THREE.Quaternion(), _mat = new THREE.Matrix4(), NOUP = new THREE.Vector3(0, -1, 0);
  // o: Tier (Object3D) oder fester Punkt; kind: pet | feed | touch | wave | throw | watch; q: { body, dur, until, d (Kameraabstand), max (Schritte darauf zu), drop (Höhe) }
  function focus(o, kind = 'pet', q = {}) {
    if (!S.active || !AFOOT[S.key] || !o || !(o.isObject3D || Number.isFinite(o.x + o.y + o.z))) return false;
    if (fo.on && fo.o === o && fo.phase < 2) { fo.t2 = Math.min(fo.t2, 0.4); return true; }   // noch einmal dasselbe: weitermachen
    Object.assign(fo, { on: true, o, kind, q, body: Array.isArray(q.body) ? q.body : BODY[q.body] || BODY.spot, dur: q.dur ?? 2.8, t: 0, t2: 0, phase: 0, quick: false, vy: null, need: null, noCam: reduced, pre: true }); if (kind === 'throw') S.throwT = 0; return true;
  }
  const REACH = 0.4, AFOOT = { walk: 1, skate: 1 };
  function focusTick(s, at, fy, dt, raw, vy, sp, now) {
    if (!fo.on) return; const q = fo.q; fo.t += dt; fo.vy ??= vy;
    if (fo.phase < 2 && (!AFOOT[s.pose] || (fo.t > 0.45 && raw > 0.6) || Math.abs(wrap(vy - fo.vy)) > 0.8)) { fo.phase = 2; fo.quick = true; }   // wer weitergeht oder sich umschaut, bekommt die Kamera sofort zurück
    if (fo.phase < 2) {
      if (fo.o.isObject3D) sp.worldToLocal(fo.o.getWorldPosition(fo.tp)); else fo.tp.set(fo.o.x, fo.o.y, fo.o.z); fo.tp.y += q.drop || 0;
      fo.u.set(fo.tp.x - at.x, 0, fo.tp.z - at.z); const D = fo.u.length() || 0.01; fo.u.multiplyScalar(1 / D);
      if (fo.t <= dt * 1.5) fo.D0 = D; else if (D > fo.D0 + 2.2) { fo.phase = 2; fo.quick = true; }   // das Ziel ist weggelaufen oder abgefahren: nicht hinterherschwenken
      const [l, w, h, hh] = fo.body, k = fo.o.isObject3D ? fo.o.getWorldScale(_m).y : 1; let c = 0; if (fo.o.isObject3D) { fo.o.getWorldDirection(_m); c = -(_m.x * fo.u.x + _m.z * fo.u.z) / (Math.hypot(_m.x, _m.z) || 1); }   // c = 1: das Tier schaut uns an
      const br = k / Math.sqrt((c / l) ** 2 + (1 - c * c) / (w * w)); fo.br = fo.br && fo.t > dt * 1.5 ? mix(fo.br, br, ease(6, dt)) : br; const cy = k * mix(h, hh, ss(0.35, 0.85, c)); fo.c.set(fo.tp.x - fo.u.x * fo.br, fo.tp.y + cy, fo.tp.z - fo.u.z * fo.br);
      fo.low = fo.kind === 'feed' || fo.c.y - fy < 0.68; const want = fo.kind === 'wave' || fo.kind === 'watch' || fo.kind === 'throw' ? 0 : fo.kind === 'feed' ? D - (q.near ?? 1.1) : D - fo.br - REACH - (fo.low ? 0.1 : 0);
      if (fo.pre) { fo.pre = false; if (fo.kind === 'pet' && want > 2.4) fo.kind = 'watch'; }   // zu weit weg: nur hinschauen
      if (fo.need === null || fo.kind !== 'feed') fo.need = clamp(want, fo.kind === 'feed' ? 0 : -0.35, q.max ?? 2.2);
    }
    const goal = fo.phase < 2 ? fo.need : fo.a > 0.45 && !fo.quick ? fo.sh : 0, sh0 = fo.sh; fo.sh += clamp(goal - fo.sh, -(fo.quick ? 4 : 1.35) * dt, 1.7 * dt); fo.v += ((dt > 0 ? (fo.sh - sh0) / dt : 0) - fo.v) * ease(16, dt);
    if (fo.phase === 0 && Math.abs(fo.need - fo.sh) < 0.06 && fo.t > 0.2) fo.phase = 1;
    if (fo.phase === 1) { fo.t2 += dt; if (q.until ? fo.t2 > 1 && (!q.until() || fo.t2 > 12) : fo.t2 > fo.dur) fo.phase = 2; }
    fo.a = clamp(fo.a + (fo.phase === 1 ? dt / 0.4 : -dt / (fo.quick ? 0.2 : 0.4)), 0, 1);
    if (fo.vy !== null && fo.t <= dt * 1.5 && !fo.noCam) focusSide(s, fy, now);
    if (fo.cand && fo.quick) fo.cand = fo.block = null;
    if (fo.cand) { const t0 = performance.now(); focusLook(s.space || scene, fy); fo.ms = Math.max(fo.ms, performance.now() - t0); if (fo.cand) return; }
    fo.F = clamp(fo.F + (fo.phase < 2 && !fo.noCam ? dt / 0.85 : -dt / (fo.quick ? 0.4 : 0.85)), 0, 1);
    if (fo.phase === 2 && fo.a === 0 && fo.F === 0 && Math.abs(fo.sh) < 0.005) { fo.on = false; fo.sh = fo.v = 0; }
  }
  function focusMid(out, fy) { const d = fo.kind === 'feed' ? clamp(Math.hypot(W.root.position.x - fo.tp.x, W.root.position.z - fo.tp.z), 0.3, fo.q.near ?? 1.1) : Math.max(0.3, fo.br + REACH), high = fo.kind === 'wave' ? 0.92 : Math.max(0.55, Math.min(1.15, (fo.c.y - fy) * 0.5 + (fo.low ? 0.32 : 0.45))) + (fo.far > 1.6 ? 0 : fo.q.up || 0); return out.set(fo.tp.x - fo.u.x * d * 0.5, fy + high, fo.tp.z - fo.u.z * d * 0.5); }
  function focusSide(s, fy, now) {   // freiere Seite suchen: quer zum Blick, leicht von hinten
    const far = fo.kind === 'wave' || fo.kind === 'watch' || fo.kind === 'throw' ? Math.hypot(fo.tp.x - S.lx, fo.tp.z - S.lz) : fo.kind === 'feed' ? 1.1 : fo.br + REACH; fo.far = far; fo.D = fo.q.d ?? (fo.kind === 'wave' ? 2.15 : 1.55) + far * 0.6 + fo.body[0] * 0.5; focusMid(fo.M, fy); if (far > 1.6) fo.M.set(mix(S.lx, fo.tp.x, 0.5), fy + 0.95 + (fo.q.up || 0), mix(S.lz, fo.tp.z, 0.5));
    const b0 = Math.atan2(-fo.u.x, -fo.u.z), keepHold = S.duckHold, keepK = S.duckK; fo.cand = []; fo.pick = 0; fo.ms = 0; fo.block = null; fo.bestC = null; piv.copy(fo.M);
    for (const b of [1.3, -1.3, 1.0, -1.0, 1.65, -1.65, 0.65, -0.65, 2.1, -2.1, 2.7, -2.7]) for (const e of [0.22, 0.5, 0.85]) {
      dir.set(Math.sin(b0 + b) * Math.cos(e), Math.sin(e), Math.cos(b0 + b) * Math.cos(e)); let d = boom(s, fo.D, now); if (s.room) { camP.copy(piv); d = Math.min(d, inside(s, fo.D)); }
      const v = Math.min(d, fo.D) / fo.D * 2.2 - Math.abs(Math.abs(b) - 1.3) * 0.35 - (e > 0.8 ? 0.45 : e > 0.3 ? 0.12 : 0) + (b > 0 ? 0.03 : 0); fo.cand.push({ v, d: Math.min(fo.D, d), dir: dir.clone() });
    }
    S.duckHold = keepHold; S.duckK = keepK; fo.cand = fo.cand.filter((c) => c.d >= 1.15 && (!S.rm || rc.clear(s, fo.M.x + c.dir.x * c.d, fo.M.y + c.dir.y * c.d, fo.M.z + c.dir.z * c.d))).sort((a, b) => b.v - a.v).slice(0, 24); if (!fo.cand.length) { fo.noCam = true; fo.cand = null; }
  }
  // Sichtprüfung: was steht wirklich im Bild? Höchstens rund 3 ms je Bild; der erste freie Platz gewinnt, sonst der am wenigsten verdeckte
  const _o = new THREE.Vector3(), _p = new THREE.Vector3(), _r = new THREE.Vector3(), _sph = new THREE.Sphere(), _im = new THREE.Matrix4();
  function focusBlockers(sp) {
    let top = sp; while (top.parent) top = top.parent; const out = [], c = sp.localToWorld(_o.copy(fo.M)), R = fo.D + 1.2;
    (function walk(o) { if (!o.visible || o === W.root || o === fo.o || o === camera || o === W.blob) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.isMesh && m && m.visible !== false && !(m.transparent && (m.opacity < 0.5 || !m.depthWrite)) && m.depthTest !== false) {
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _im); _im.premultiply(o.matrixWorld); _sph.copy(g.boundingSphere).applyMatrix4(_im); if (_sph.radius > 0 && _sph.center.distanceTo(c) < _sph.radius + R) out.push([o, _im.clone()]); } }
        else if (o.isSkinnedMesh) { if (o.skeleton.bones.some((b) => _p.setFromMatrixPosition(b.matrixWorld).distanceTo(c) < R)) out.push([o, null]); }
        else { _sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (_sph.center.distanceTo(c) < _sph.radius + R) out.push([o, o.matrixWorld]); } }
      for (const k of o.children) walk(k); })(top);
    return out;
  }
  // Aus jedem Mesh nur die Dreiecke in der Nähe, gleich in Weltkoordinaten um den Blickpunkt: three würde je Strahl alle Dreiecke prüfen (über 100 ms am Stück)
  function focusCut([m, mat], sp) {
    const c = sp.localToWorld(_o.copy(fo.M)), R = fo.D + 1.2, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], out = [];
    const add = (x, y, z) => { out.push(x, y, z); if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z; };
    if (!mat) { for (const b of m.skeleton.bones) { _p.setFromMatrixPosition(b.matrixWorld).sub(c); if (_p.length() < R) add(_p.x, _p.y, _p.z); } return out.length ? { a: out, lo: lo.map((v) => v - 0.13), hi: hi.map((v) => v + 0.13), dots: true } : null; }   // Figuren: Kugeln um die Knochen genügen
    const g = m.geometry, a = g.attributes.position, ix = g.index?.array, rg = g.drawRange, n0 = ix ? ix.length : a.count, n = Math.min(n0, rg.start + rg.count), E = mat.elements, side = (Array.isArray(m.material) ? m.material[0] : m.material).side;
    const N3 = a.count, V = focusCut.v && focusCut.v.length >= N3 * 3 ? focusCut.v : (focusCut.v = new Float32Array(N3 * 3)), raw = !a.normalized, st = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, of = a.isInterleavedBufferAttribute ? a.offset : 0, A = a.isInterleavedBufferAttribute ? a.data.array : a.array;
    for (let i = 0; i < N3; i++) { const q = i * st + of, x = raw ? A[q] : a.getX(i), y = raw ? A[q + 1] : a.getY(i), z = raw ? A[q + 2] : a.getZ(i); V[i * 3] = E[0] * x + E[4] * y + E[8] * z + E[12] - c.x; V[i * 3 + 1] = E[1] * x + E[5] * y + E[9] * z + E[13] - c.y; V[i * 3 + 2] = E[2] * x + E[6] * y + E[10] * z + E[14] - c.z; }
    for (let i = rg.start; i + 2 < n; i += 3) { const p = (ix ? ix[i] : i) * 3, u = (ix ? ix[i + 1] : i + 1) * 3, v = (ix ? ix[i + 2] : i + 2) * 3; let off = false;
      for (let k = 0; k < 3; k++) if ((V[p + k] < -R && V[u + k] < -R && V[v + k] < -R) || (V[p + k] > R && V[u + k] > R && V[v + k] > R)) { off = true; break; }
      if (!off) { add(V[p], V[p + 1], V[p + 2]); add(V[u], V[u + 1], V[u + 2]); add(V[v], V[v + 1], V[v + 2]); } }
    return out.length ? { a: Float32Array.from(out), lo, hi, cull: side === THREE.DoubleSide ? 0 : (side === THREE.BackSide ? -1 : 1) * (mat.determinant() < 0 ? -1 : 1) } : null;
  }
  function focusHit(b, ox, oy, oz, dx, dy, dz, far) {   // Strecke gegen Hüllquader, dann gegen die Dreiecke
    let t0 = 0.02, t1 = far; for (const [o, d, l, h] of [[ox, dx, b.lo[0], b.hi[0]], [oy, dy, b.lo[1], b.hi[1]], [oz, dz, b.lo[2], b.hi[2]]]) { if (Math.abs(d) < 1e-9) { if (o < l || o > h) return false; continue; } const q = (l - o) / d, r = (h - o) / d; t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r)); if (t0 > t1) return false; }
    const A = b.a; if (b.dots) { for (let i = 0; i < A.length; i += 3) { const x = A[i] - ox, y = A[i + 1] - oy, z = A[i + 2] - oz, t = clamp(x * dx + y * dy + z * dz, 0, far); if ((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2 < 0.017) return true; } return false; }
    for (let i = 0; i < A.length; i += 9) {
      const ax = A[i], ay = A[i + 1], az = A[i + 2], ex = A[i + 3] - ax, ey = A[i + 4] - ay, ez = A[i + 5] - az, fx = A[i + 6] - ax, fy = A[i + 7] - ay, fz = A[i + 8] - az, px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz;
      if (b.cull ? det * b.cull < 1e-10 : Math.abs(det) < 1e-10) continue; const iv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * iv; if (u < 0 || u > 1) continue;
      const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (dx * qx + dy * qy + dz * qz) * iv; if (v < 0 || u + v > 1) continue; const t = (fx * qx + fy * qy + fz * qz) * iv; if (t > 0.02 && t < far) return true; }
    return false;
  }
  function focusLook(sp, fy) {
    if (!fo.cand || fo.noCam) return; const t0 = performance.now(), late = () => performance.now() - t0 > 2.5;
    if (!fo.block) { fo.todo = focusBlockers(sp); fo.block = []; return; }
    while (fo.todo.length) { const b = focusCut(fo.todo.pop(), sp); if (b) fo.block.push(b); if (late()) return; }
    const mid = sp.localToWorld(new THREE.Vector3().copy(fo.M));
    while (fo.cand) {
      const c = fo.cand[fo.pick++]; let bad = 0;
      const free = (a, b, w) => { const far = _r.subVectors(b, a).length() - 0.12; if (far <= 0.05) return; _r.normalize(); const x = a.x - mid.x, y = a.y - mid.y, z = a.z - mid.z; for (const m of fo.block) if (focusHit(m, x, y, z, _r.x, _r.y, _r.z, far)) { bad += w; return; } };
      const cam = sp.localToWorld(_o.copy(fo.M).addScaledVector(c.dir, c.d)).clone(), hx = fo.tp.x - fo.u.x * (fo.br + REACH), hz = fo.tp.z - fo.u.z * (fo.br + REACH), wide = fo.far > 1.6, px = wide ? S.lx : hx, pz = wide ? S.lz : hz;
      for (const [x, y, z, w] of [[px, fo.low ? 0.75 : 1.05, pz, 1.2], [px, 0.5, pz, 0.7], [fo.kind === 'feed' ? fo.tp.x : fo.c.x, fo.c.y - fy, fo.kind === 'feed' ? fo.tp.z : fo.c.z, 1.2]]) free(cam, sp.localToWorld(_p.set(x, fy + y, z)), w);
      _w.set(-c.dir.z, 0, c.dir.x).normalize(); const T = camera.fov ? Math.tan(camera.fov * PI / 360) * 0.72 : 0.5, A = Math.min(1.4, camera.aspect || 1);   // Bildecken: nichts direkt vor der Linse
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 0.6], [1, 0.6], [0, -1]]) free(cam, sp.localToWorld(_p.copy(fo.M).addScaledVector(c.dir, c.d * 0.35).addScaledVector(_w, i * c.d * 0.65 * T * A).addScaledVector(UP, j * c.d * 0.65 * T)), 0.4);
      const v = c.v - bad; if (!fo.bestC || v > fo.bestC.v) fo.bestC = { v, d: c.d, dir: c.dir, bad };
      const next = fo.cand[fo.pick]; if (!next || fo.bestC.v >= next.v) { fo.dir.copy(fo.bestC.dir); fo.D = fo.bestC.d; fo.bad = +fo.bestC.bad.toFixed(1); fo.tried = fo.pick; if (fo.bad >= 1.2) fo.noCam = true; fo.cand = fo.block = null; }
      else if (late()) return;
    }
  }
  function focusPose(p, fy) {   // Haltung am Ziel: in die Hocke oder stehen, eine Hand am Tier (die Hand selbst führt focusHand)
    tmp.fill(0); const b = Math.sin(S.idle * 1.7) * 0.012, h = fo.c.y - fy, t = fo.t2;
    if (fo.kind === 'wave') { for (let i = 0; i < N; i++) tmp[i] = p[i]; arm(tmp, 'R', -2.7, 0.35 + Math.sin(S.idle * 9) * 0.22, -0.35); }
    else if (fo.kind === 'watch' || fo.kind === 'throw') return;
    else if (fo.low) { tmp[I.hy] = -0.27; tmp[I.tx] = fo.kind === 'feed' ? 0.3 : 0.4; tmp[I.cx] = 0.18 + b; reach(tmp, 'L', 0.16, HIP - ANKLE - 0.27, 0, 0.06); reach(tmp, 'R', -0.12, HIP - ANKLE - 0.29, 0.5, 0.06); arm(tmp, 'L', -0.85, 0.12, -0.75, 0.3); arm(tmp, 'R', -0.8, 0.12, -0.8, 0.3); }
    else { const lean = clamp((1.0 - h) * 0.7, 0, 0.4); tmp[I.tx] = 0.05 + lean; legsStand(tmp, 0.015 + lean * 0.06, 0.05); tmp[I.cx] = 0.06 + lean * 0.4 + b; arm(tmp, 'L', -0.35 - lean, 0.12, -0.6, 0.15); arm(tmp, 'R', -1.1, 0.1, -0.5); }
    if (fo.kind !== 'wave') { const eye = fo.low ? 0.72 : 1.12, down = Math.atan2(eye - h, fo.br + REACH - 0.15); tmp[I.nx] = clamp(down * 0.75 - (tmp[I.tx] + tmp[I.cx]) * 0.8, -0.6, 0.5); tmp[I.nz] = Math.sin(t * 1.3) * 0.07; }
    const k = ss(0, 1, fo.a); for (let i = 0; i < N; i++) p[i] += (tmp[i] - p[i]) * k;
  }
  function focusHand(sp, fy) {   // rechte Hand auf den Punkt am Tier legen (zweigliedrig), beim Streicheln hin und her
    if (!fo.on || !(fo.a > 0) || fo.kind === 'wave' || fo.kind === 'watch' || fo.kind === 'throw') return;
    const t = fo.t2, k = ss(0, 1, fo.a) * (fo.kind === 'feed' ? 1 - ss(0.9, 1.4, t) : 1); if (k <= 0) return;
    if (fo.kind === 'feed') _w.set(W.root.position.x + fo.u.x * 0.55, fy + 0.13, W.root.position.z + fo.u.z * 0.55); else _w.copy(fo.c);
    if (fo.kind === 'pet') { const q = Math.sin(t * 4.6), a = 0.1; _w.x += -fo.u.z * q * a; _w.z += fo.u.x * q * a; _w.y += 0.03 + 0.035 * Math.max(0, Math.cos(t * 4.6)); }
    W.root.updateMatrixWorld(true); W.chest.worldToLocal(sp.localToWorld(_w)); const { sh, el } = W.R; _w.sub(sh.position); const F1 = FORE + 0.05, d = clamp(_w.length(), 0.14, UPPER + F1 - 0.006), e = PI - Math.acos(clamp((UPPER * UPPER + F1 * F1 - d * d) / (2 * UPPER * F1), -1, 1));
    _f.set(0, -UPPER - F1 * Math.cos(e), F1 * Math.sin(e)).normalize(); _fq.setFromUnitVectors(_f, _w.normalize()); sh.quaternion.slerp(_fq, k); el.rotation.x = mix(el.rotation.x, -e, k);
  }
  function focusCam(fy, dt) {   // zwischen dem Platz hinter der Figur und dem Platz an der Seite überblenden
    if (!fo.on || !(fo.F > 0)) return; const e = fo.F * fo.F * (3 - 2 * fo.F);
    if (fo.phase < 2 && !(fo.far > 1.6)) { focusMid(_m, fy); fo.M.lerp(_m, ease(3, dt)); }
    fo.cam.copy(fo.M).addScaledVector(fo.dir, fo.D); _mat.lookAt(fo.cam, fo.M, UP); _fq.setFromRotationMatrix(_mat); _cq.copy(camera.quaternion).slerp(_fq, e); camera.position.lerp(fo.cam, e); camera.quaternion.copy(_cq);
    if (e > 0.25) { W.root.visible = true; setHeldTools(false); }
  }

  // ---------- Kamera in Räumen (raumkamera.js) ----------
  const rc = createRoomCam((o) => o === W?.root || o === W?.blob || o === camera || o.userData.tpFigure, warm), T = new THREE.Vector3(), T2 = new THREE.Vector3(), i0 = (v) => Math.min(0, v), last2 = { a: 0, e: 0 }, mid = new THREE.Vector3();
  const blP = new THREE.Vector3(), shownC = new THREE.Vector3(); let blX = 0, blY = 0, shownX = 0, shownZ = 0;
  const TOP = 1.3, STEIL = 1.45;   // Drehpunkt: Kopf des Wichtels über seinen Füßen; so steil darf die Kamera beim Schwenk durch eine Ecke höchstens schauen
  // Schwenk quer durch eine Raumecke: dort ist hinter der Figur kein Platz, aber über ihr – so weit anheben, dass die Kamera nicht ins Gesicht fährt
  function over(s, T, yaw, el0, k) {
    const way = k.a - S.phi; if (Math.abs(way) < 0.12) return 0; let need = 0;
    for (const q of [0, 0.3, 0.6]) { const Y = yaw + S.phi + Math.sign(way) * Math.min(Math.abs(way), q), far = (E) => rc.wall(s, T, Math.sin(Y) * Math.cos(E), Math.sin(E), Math.cos(Y) * Math.cos(E), 1); let be = clamp(el0 + k.e, 0.02, 1.25), bd = far(be); if (bd > 0.85) continue; for (let E = be + 0.15; E < STEIL + 0.05; E += 0.15) { const d = far(Math.min(E, STEIL)); if (d > bd + 0.04) { bd = d; be = Math.min(E, STEIL); } if (bd > 0.85) break; } need = Math.max(need, be - el0); }
    return need;
  }
  function houseCam(s, sp, viewYaw, viewPitch, dt, now, jumped) {   // true: Kamera steht; false: Raumkarte noch nicht fertig oder Raum ohne Karte
    const r = W.root.position, was = S.rm; S.rm = false; if (!s.box) { S.cutK = 0; return false; } if (!rc.room(s.box.root || sp, s.box, now, clamp((now - (S.roomT || 0)) * (s.box.root ? 0.3 : 0.5), 5, 40))) { S.roomT = now; return false; } S.roomT = now;
    S.rm = true; const fresh = jumped, foot = r.y; T.set(r.x, r.y + TOP, r.z); const el0 = clamp(-viewPitch, -0.05, 1.1) + 0.12, want = s.dist ?? 2.5; if (!was && !fresh) { S.lift = 0; S.pickAt = S.hidAt = 0; S.pk = null; last2.a = S.phi; last2.e = 0; S.phiV = S.liftV = S.dV = 0; S.see = false; }
    if (fresh) S.phiV = S.liftV = S.dV = 0; last2.phi = S.phi;
    if (fresh || now > S.pickAt || !S.pk) { S.pickAt = now + 90; const k = rc.pick(s, T, foot, viewYaw, el0, want, fresh ? null : last2, now); S.pk = k; if (k) { last2.a = k.a; last2.e = k.e; } S.over = k && !fresh ? over(s, T, viewYaw, el0, k) : 0; }
    const k = S.pk; if (k) { if (fresh) { S.phi = k.a; S.lift = k.e; } else { [S.phi, S.phiV] = damp(S.phi, k.a, S.phiV, 0.34, dt, 2.6); [S.lift, S.liftV] = damp(S.lift, Math.max(k.e, S.over), S.liftV, S.over > k.e ? 0.2 : 0.34, dt, S.over > k.e ? 3 : 1.6); } }
    const el = clamp(el0 + S.lift, 0.02, STEIL), y = viewYaw + S.phi; dir.set(Math.sin(y) * Math.cos(el), Math.sin(el), Math.cos(y) * Math.cos(el));
    // Wunschabstand am Zielplatz (nicht unterwegs dorthin), weich angefahren; hart begrenzen nur Wand und Decke
    let soft = 0; if (k) { const e2 = clamp(el0 + k.e, 0.02, 1.25), y2 = viewYaw + k.a, c2 = Math.cos(e2), dx = Math.sin(y2) * c2, dy = Math.sin(e2), dz = Math.cos(y2) * c2; soft = rc.limit(s, T, dx, dy, dz, k.d, rc.NEAR) || rc.limit(s, T, dx, dy, dz, k.d, rc.TIGHT); }
    if (fresh) S.d = soft; else [S.d, S.dV] = damp(S.d, soft, S.dV, soft < S.d ? 0.24 : 0.4, dt, 5); // vorausschauen: Kommt beim Schwenken oder Gehen gleich eine Wand, jetzt schon sanft heranfahren (3 m/s) statt an ihr zu springen
    if (fresh || !S.see) { S.wy = S.we = S.wx = S.wz = 0; } else if (dt > 1e-4) { const q = ease(14, dt), lim = (v, m) => clamp(v / dt, -m, m), da = viewYaw - S.py; S.wy += (lim(Math.atan2(Math.sin(da), Math.cos(da)), 4) - S.wy) * q; S.we += (lim(el0 - S.pe, 2) - S.we) * q; S.wx += (lim(T.x - S.px, 5) - S.wx) * q; S.wz += (lim(T.z - S.pz, 5) - S.wz) * q; }
    S.see = true; S.py = viewYaw; S.pe = el0; S.px = T.x; S.pz = T.z; let w = S.d, w0 = S.d;
    for (let i = 0, ph = S.phi, pv = S.phiV, li = S.lift, lv = S.liftV; i < 11; i++) { const t = i * 0.05; if (i && k) { [ph, pv] = damp(ph, k.a, pv, 0.34, 0.05, 2.6); [li, lv] = damp(li, Math.max(k.e, S.over), lv, S.over > k.e ? 0.2 : 0.34, 0.05, S.over > k.e ? 3 : 1.6); } const y2 = viewYaw + S.wy * t + ph, e2 = clamp(el0 + S.we * t + li, 0.02, STEIL), c2 = Math.cos(e2); T2.set(T.x + S.wx * t, T.y, T.z + S.wz * t); if (i && rc.wall(s, T2, 0, 1, 0, 0.31) < 0.3) break; const g = rc.wall(s, T2, Math.sin(y2) * c2, Math.sin(e2), Math.cos(y2) * c2, Math.max(S.d, 0.31)); if (i) w = Math.min(w, g + 3 * t); else w0 = g; }
    w = Math.min(w0, fresh ? S.d : Math.max(w, S.d - 3.8 * dt)); if (w < S.d) { S.dV = i0(S.dV); S.d = w; }
    camP.copy(T).addScaledVector(dir, S.d); S.up = Math.max(0, viewPitch - 0.05) * 0.8;
    if (fresh || now > S.hidAt) { S.hidAt = now + 70; const h = S.d > 0.42 ? rc.hidden(s, camP.x, camP.y, camP.z, r.x, foot, r.z) : [0, 0]; S.hid = h[0]; S.hard = h[1]; S.cutOn = S.hid >= (S.cutOn ? 0.14 : 0.28); }
    S.cutK = fresh ? +S.cutOn : clamp((S.cutK || 0) + (S.cutOn ? dt : -dt) / 0.25, 0, 1); return true;
  }

  // ---------- Bild für Bild ----------
  function show(vis) { if (W) W.root.visible = W.blob.visible = vis; }
  function drawn() { for (const o of hidden) o.visible = true; hidden.length = 0; }   // gleich nach dem Zeichnen: das Spiel fragt zwischen den Bildern nach dem, was man in der Hand hat
  function begin() {   // Ich-Kamera zurückgeben
    drawn();
    if (!fp.saved) return; fp.saved = false;
    const s = state(); if (s && s.hide && s.ownCam) return;   // ein Spiel mit eigener Kamera beginnt: sein Schwenk startet dort, wo die Kamera gerade steht
    giveBack();
  }
  function giveBack() { camera.position.copy(fp.pos); camera.rotation.copy(fp.rot); if (camera.near !== fp.near || camera.fov !== fp.fov) { camera.near = fp.near; camera.fov = fp.fov; camera.updateProjectionMatrix(); } }
  function release() { if (!fp.saved) return; fp.saved = false; giveBack(); }   // zwischen zwei Bildern: Tasten und Klicks sollen von den Augen aus rechnen, nicht von der Kamera hinten
  function apply(dt, now = performance.now()) {
    if (winter) winter.footprintLight.value.w=0;
    S.active0 = S.active; S.active = false; rc.off(); if (!S.on) { show(false); return; }
    const s = state(); if (!s || (s.hide && !s.figure)) { show(false); hadLast = false; S.ext = 0; S.key = ''; fo.on = false; return; }
    if (!W) { W = buildWichtel(); props = {}; const own = new Map(); W.root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) { if (!own.has(o.material)) own.set(o.material, o.material.clone()); o.material = own.get(o.material); } });
      if (winter) W.costume = outfit(W);
    }   // eigene Materialien: in Räumen lösen sich fremde vor der Figur auf, ihre nie
    S.idle += dt; S.throwT += dt;
    const sp = s.space || scene; if (W.root.parent !== sp) { sp.add(W.root, W.blob); hadLast = false; }
    show(true);
    fp.pos.copy(camera.position); fp.rot.copy(camera.rotation); fp.near = camera.near; fp.fov = camera.fov;
    const at = s.at || fp.pos, viewYaw = s.viewYaw ?? fp.rot.y, viewPitch = s.viewPitch ?? fp.rot.x;
    // Tempo aus der wirklichen Bewegung (gilt auch fürs automatische Hingehen und in Räumen); im Wagen zählt nur die Bewegung im Wagen
    const mx = s.local ? s.local.x : at.x, mz = s.local ? s.local.z : at.z; let vx = 0, vz = 0;
    if (hadLast && lastSpace === sp && Math.hypot(mx - last.x, mz - last.z) < 1.5 && dt > 1e-4) { vx = (mx - last.x) / dt; vz = (mz - last.z) / dt; } else S.sp = 0, S.floor = null;
    if (s.local) { const c = Math.cos(s.local.yaw), q = Math.sin(s.local.yaw); [vx, vz] = [vx * c + vz * q, -vx * q + vz * c]; }
    const jumped = !hadLast || lastSpace !== sp || Math.hypot(at.x - S.lx, at.z - S.lz) > 3; last.set(mx, 0, mz); S.lx = at.x; S.lz = at.z; hadLast = true; lastSpace = sp;
    const raw = Math.hypot(vx, vz); S.sp += (raw - S.sp) * ease(14, dt); const v = s.v ?? S.sp;
    // Blickrichtung der Figur
    const vy = viewYaw + PI; let turnTo = S.yaw;
    if (jumped) { S.yaw = vy; fo.on = false; fo.sh = fo.a = fo.F = fo.v = 0; }
    const busy = fo.on && fo.phase < 2 && s.yaw === undefined;
    if (s.yaw !== undefined) { S.yaw = s.yaw; S.turn = 0; }
    else if (busy) { if (fo.vy !== null) S.yaw = wrap(S.yaw + wrap(Math.atan2(fo.u.x, fo.u.z) - S.yaw) * ease(8, dt)); S.turn = 0; }
    else if (raw > 0.35 && s.pose !== 'jump') { turnTo = s.face ? vy : Math.atan2(vx, vz); S.yaw = wrap(S.yaw + wrap(turnTo - S.yaw) * ease(11, dt)); S.turn = 0; }
    else if (s.face) S.yaw = wrap(S.yaw + wrap(vy - S.yaw) * ease(9, dt));
    else { const off = wrap(vy - S.yaw); if (Math.abs(off) > 0.95 || S.turn > 0) { S.yaw = wrap(S.yaw + clamp(off, -4.2 * dt, 4.2 * dt)); S.turn = Math.abs(off) < 0.12 ? 0 : (S.turn + dt * 2.6) % 1 || 0.01; } }
    // Füße: bekannte Bodenhöhe oder Augenhöhe minus 1,65 (das Wippen der Ich-Kamera wird geglättet)
    const seated = s.pose === 'sit'; let fy;
    if (seated) fy = at.y - (s.seat ?? 0.7) - HIP; else if (s.floor !== undefined) fy = s.floor; else { const f = at.y - EYE; S.floor = S.floor === null || Math.abs(f - S.floor) > 0.25 ? f : S.floor + (f - S.floor) * ease(5, dt); fy = S.floor; }
    focusTick(s, at, fy, dt, raw, vy, sp, now); const fx = fo.on ? fo.u.x * fo.sh : 0, fz = fo.on ? fo.u.z * fo.sh : 0, fh = fo.on && s.slope ? clamp(heightAt(at.x + fx, at.z + fz) - heightAt(at.x, at.z), -0.5, 0.5) : 0;
    const back = s.back || 0, r = W.root; r.rotation.order = 'YXZ'; r.position.set(at.x - Math.sin(S.yaw) * back + fx, fy + (s.jump || 0) + (s.up || 0) + fh, at.z - Math.cos(S.yaw) * back + fz); rideState(s, dt, v); const riding = s.gear && !seated, bd = riding && s.gear === 'board', twist = (s.twist || 0) + (bd ? PI / 2 * (1 - S.br) : 0); slant(s, at, dt, jumped, S.yaw + twist);
    r.rotation.set((s.pitch || 0) + S.gx + S.edge, S.yaw + twist, (s.bank || 0) + S.gz + (riding && !bd ? S.lean : 0)); r.scale.setScalar(1); if (riding) r.position.y += Math.abs(Math.sin(bd ? S.edge : S.lean)) * (bd ? 0.12 : 0.03);
    if (s.flipA) { v3.set(0, 0.6, 0).applyEuler(r.rotation); r.position.add(v3); if (bd) r.rotation.z -= s.flipA; else r.rotation.x -= s.flipA; r.position.sub(v3.set(0, 0.6, 0).applyEuler(r.rotation)); }   // Salto rückwärts um die Körpermitte
    const moved = s.pose !== S.key && S.key && !jumped && shownR.distanceTo(r.position) < 4; if (moved) { slideR.copy(shownR).sub(r.position); slideY = wrap(shownY - r.rotation.y); slideT = 0; } else if (jumped) slideT = 1;
    const glide = slideT < 1 ? 1 - ss(0, 1, slideT) : 0; if (slideT < 1) { slideT = Math.min(1, slideT + dt / 0.45); r.position.addScaledVector(slideR, glide); r.rotation.y += slideY * glide; } shownR.copy(r.position); shownY = r.rotation.y;
    // Schattenfleck am Boden, am Hang geneigt, beim Springen kleiner
    W.blob.visible = !s.noBlob && !seated; if (W.blob.visible) { const h = (s.jump || 0) + (s.up || 0), q = 1 / (1 + h * 0.7); W.blob.position.set(r.position.x, fy + fh + 0.025, r.position.z); W.blob.scale.setScalar(0.92 * q); W.blob.material.opacity = q; if (s.slope) { const e = 0.3, nx = heightAt(r.position.x - e, r.position.z) - heightAt(r.position.x + e, r.position.z), nz = heightAt(r.position.x, r.position.z - e) - heightAt(r.position.x, r.position.z + e); W.blob.quaternion.setFromUnitVectors(UP, v3.set(nx, 2 * e, nz).normalize()); } else W.blob.quaternion.identity(); }
    if (winter && W.blob.visible && s.slope && s.outdoor !== false && winter.amount.value>0) {
      const k=winter.amount.value, q=W.blob.material.opacity;
      winter.footprintLight.value.set(r.position.x,r.position.z,1/(.64*q),q*k);
      W.blob.visible=k<1;
      W.blob.material.opacity*=1-k;
    }
    // Haltung, beim Wechsel weich überblendet
    const key = s.pose; if (key !== S.key) { S.from.set(cur); S.blend = S.key ? 0 : 1; if (S.key === 'jump' && key === 'walk') S.land = 1; S.key = key; }
    S.rev = fo.on && fo.v < -0.05 && raw < 0.3; tgt.fill(0); (POSES[key] || POSES.walk)(tgt, s, dt, fo.on ? Math.max(v, Math.abs(fo.v)) : v, { yaw: wrap(vy - S.yaw), pitch: viewPitch });
    if (S.land > 0) { S.land = Math.max(0, S.land - dt * 4.5); const q = Math.sin(S.land * PI) * 0.09; tgt[I.hy] -= q; for (const k of ['L', 'R']) { const i = I['b' + k]; tgt[i] -= q * 4; tgt[i + 2] += q * 8; tgt[i + 3] -= q * 4; } }   // in die Knie beim Aufkommen
    throwing(tgt); if (fo.on && fo.a > 0) focusPose(tgt, fy + fh); if (S.blend < 1) { S.blend = Math.min(1, S.blend + dt / (s.quick ? 0.12 : 0.24)); const q = ss(0, 1, S.blend); for (let i = 0; i < N; i++) cur[i] = S.from[i] + (tgt[i] - S.from[i]) * q; } else cur.set(tgt);
    put(cur); focusHand(sp, fy + fh); W.pack.visible = !(s.noPack || key === 'lie' || key === 'lay'); scarf(dt, s.v !== undefined ? Math.abs(s.v) : S.sp); W.root.updateMatrixWorld(true); setProps(s.pose === 'skijump' ? JUMP_SET : s.gear ? (s.gear === 'board' ? BOARD_SET : SKI_SET) : s.props);
    if (s.hide) return;   // Spiel mit eigener Kamera: der Wichtel steht nur dabei
    // Kamera: Ausleger vom Kopf nach hinten, Blickrichtung wie in der Ich-Ansicht
    const bp = clamp(viewPitch, -1.15, s.lookUp ?? 0.1); let pitch = viewPitch - (s.down || 0);   // down: in engen Räumen schaut die Kamera etwas tiefer, damit der Wichtel ganz zu sehen ist
    piv.set(at.x, (seated ? at.y + (s.high ?? 0.2) : fy + EYE + (s.jump || 0) * 0.55) + (s.high !== undefined && !seated ? s.high : 0.4), at.z);
    if (moved && S.active0) slideP.copy(shownP).sub(piv); else if (moved || jumped) slideP.set(0, 0, 0); if (glide > 0) piv.addScaledVector(slideP, glide); shownP.copy(piv);
    const cb = Math.cos(bp); dir.set(Math.sin(viewYaw) * cb, -Math.sin(bp), Math.cos(viewYaw) * cb);
    if (s.prep && !s.box) { rc.room(s.prep.root, s.prep, now, clamp((now - (S.roomT || 0)) * 0.12, 2, 12)); S.roomT = now; }   // Haus in der Nähe: schon beim Näherkommen vermessen
    const house = houseCam(s, sp, viewYaw, viewPitch, dt, now, jumped); let camYaw = viewYaw + S.phi, want = s.dist ?? 3.7;
    if (house) { pitch = Math.atan2(T.y - camP.y, Math.hypot(T.x - camP.x, T.z - camP.z)) + 0.1 + S.up; S.want = want; S.tip = S.duck = S.duckV = 0; dir.set(0, 0, 0); }
    else {
    const goal = s.dist ?? 3.7; S.want = jumped || !S.want ? goal : S.want + (goal - S.want) * ease(4, dt); want = S.want;
    if (s.outdoor !== false && !s.free) {   // Hang im Rücken: Kamera steigt mit, statt in den Schnee zu fahren
      let need = 0; for (const f of [0.35, 0.6, 0.8, 1]) { const q = want * f; need = Math.max(need, (heightAt(piv.x + dir.x * q, piv.z + dir.z * q) + 0.4 + 0.6 * f - (piv.y + dir.y * q)) / f); } need = clamp(need, 0, want * 0.9); S.tip = mix(S.tip || 0, need, jumped ? 1 : ease(5, dt));
    } else S.tip = 0;
    if (S.tip > 0.01) { const y0 = dir.y * want + S.tip, h = cb * want, a = Math.atan2(y0, h), c2 = Math.cos(a); pitch -= Math.max(0, a - Math.atan2(dir.y * want, h)); dir.set(Math.sin(viewYaw) * c2, Math.sin(a), Math.cos(viewYaw) * c2); }
    swing(s, viewYaw, cb, bp, want, now, dt, jumped); camYaw = viewYaw + S.phi;
    const room = boom(s, want, now), duck = now < (S.duckHold || 0) ? S.duckK : 0, soft = s.outdoor !== false ? 4 : 9; S.duckV = jumped ? duck : mix(S.duckV || 0, duck, ease(duck ? soft * 2 : 6, dt)); S.duck = jumped ? duck : mix(S.duck || 0, S.duckV, ease(duck ? soft * 2 : 6, dt));
    if (S.duck > 0.001) ducked(dir, S.duck);
    camP.copy(piv); camP.y -= DUCK * S.duck; if (s.room && !seated) { const e = 0.42 * (1 - ss(0.5, 1.7, S.d)); if (s.room(piv.x, piv.y + e + 0.1, piv.z)) { camP.y += e; pitch -= e * 0.45; } } if (jumped) S.d = room; else S.d += (room - S.d) * ease(room < S.d ? 16 : 3.2, dt);
    if (s.room) S.d = Math.min(S.d, inside(s, want));
    }
    // Kaum Platz im Rücken (Wand direkt hinter der Figur): die Kamera gleitet bis zu den Augen vor, die Figur verschwindet erst, wenn die Kamera in ihr stünde
    const close = 1 - ss(0.25, 0.7, S.d); W.root.visible = S.d > 0.42; const near = S.d < 1.2 || s.outdoor === false ? 0.08 : Math.min(fp.near, 0.25);
    S.active = true; fp.saved = true; setHeldTools(!W.root.visible); S.hideObj = W.root.visible ? s.hideObj || null : null;   // hideObj: Requisite der Ich-Ansicht, die der Wichtel selbst in der Hand hat
    if (S.dbg) { const q = S.dbg; camera.position.set(at.x + Math.sin(S.yaw + q.yaw) * q.d, fy + (q.y ?? 1.1), at.z + Math.cos(S.yaw + q.yaw) * q.d); camera.lookAt(at.x, fy + (q.ty ?? 0.9), at.z); camera.updateMatrixWorld(); return; }   // nur für Tests: Figur von allen Seiten ansehen
    const side = s.side && S.d > want - 0.05 ? s.side : 0; S.side = jumped ? side : mix(S.side || 0, side, ease(4, dt));   // Blick über die Schulter: was man gerade schmückt, soll der Wichtel nicht verdecken (nur wo hinten Platz ist)
    camera.position.copy(camP).addScaledVector(dir, S.d); if (close > 0) { camera.position.lerp(fp.pos, close); pitch = mix(pitch, fp.rot.x, close); } camera.position.x += Math.cos(camYaw) * S.side; camera.position.z -= Math.sin(camYaw) * S.side; camera.rotation.order = 'YXZ'; camera.rotation.set(clamp(pitch, -1.5, 1.5), viewYaw + S.phi * (1 - close), (s.camRoll || 0)); focusCam(fy, dt);
    // Wechsel zwischen Haus- und Außenkamera: der Unterschied klingt in einer halben Sekunde ab
    if (jumped || !S.active0) S.bl = 0; else if (house !== S.house0) { S.bl = 1; blP.copy(shownC).sub(camera.position); blX = shownX - camera.rotation.x; blY = wrap(shownZ - camera.rotation.y); } S.house0 = house;
    if (S.bl > 0) { S.bl = Math.max(0, S.bl - dt / 0.55); const q = ss(0, 1, S.bl); v3.copy(camera.position).addScaledVector(blP, q); if (!house || rc.clear(s, v3.x, v3.y, v3.z)) camera.position.copy(v3); camera.rotation.x += blX * q; camera.rotation.y += blY * q; } shownC.copy(camera.position); shownX = camera.rotation.x; shownZ = camera.rotation.y;
    const fov = s.room ? mix(Math.max(fp.fov, 74), fp.fov, close) : fp.fov; if (camera.near !== near || camera.fov !== fov) { camera.near = near; camera.fov = fov; camera.updateProjectionMatrix(); }   // in Räumen etwas weitwinkliger
    camera.updateMatrixWorld(); viewCam.copy(camera, false); viewCam.matrixWorldInverse.copy(camera.matrixWorld).invert(); camera.matrixWorldInverse.copy(viewCam.matrixWorldInverse);
    rc.cut(s, camera, sp.localToWorld(mid.set(W.root.position.x, W.root.position.y + 0.75, W.root.position.z)), house && W.root.visible ? S.cutK * (1 - fo.F) : 0);
  }
  let tools = true; const setHeldTools = (v) => { tools = v; };
  function held() { if (!S.active || tools) return; if (S.hideObj?.visible) { S.hideObj.visible = false; hidden.push(S.hideObj); } for (const o of camera.children) if (o.visible && !keep.includes(o)) { o.visible = false; hidden.push(o); } }
  function toggle(v = !S.on) { S.on = !!v; try { localStorage.setItem('thirdPerson', S.on ? '1' : '0'); } catch { /* egal */ } if (!S.on) { begin(); show(false); S.active = false; hadLast = false; S.key = ''; S.d = 0; } return S.on; }

  return {
    begin, apply, held, drawn, toggle, release, get cam() { return S.active ? viewCam : camera; }, get on() { return S.on; }, get active() { return S.active; }, throwBall: () => { S.throwT = 0; }, focus, eye: () => (fp.saved ? fp.pos : camera.position),
    eyeDir: (o) => { if (!fp.saved) return camera.getWorldDirection(o); return o.set(0, 0, -1).applyEuler(fp.rot); }, get figure() { return W?.root || null; },
    cutAt: (p) => rc.cutAt(p, viewCam.matrixWorldInverse), debug: (q) => { S.dbg = q || null; }, info: () => ({ on: S.on, active: S.active, pose: S.key, d: +S.d.toFixed(2), v: +S.sp.toFixed(2), yaw: S.yaw, visible: !!W?.root.visible, at: W ? W.root.position.toArray() : null, cam: camera.position.toArray(), cands: cands.length, room: { ...rc.info(), on: !!S.rm, pick: S.pk, phi: S.phi, lift: S.lift, over: S.over, hid: S.hid, hard: S.hard, cut: S.cutK }, focus: fo.on ? { kind: fo.kind, phase: fo.phase, F: +fo.F.toFixed(2), a: +fo.a.toFixed(2), sh: +fo.sh.toFixed(2), need: fo.need, D: fo.D, noCam: fo.noCam, bad: fo.bad, tried: fo.tried, ms: +(fo.ms || 0).toFixed(1), br: fo.br, h: fo.c.y - W.root.position.y, hand: W.R.hand.getWorldPosition(new THREE.Vector3()).distanceTo(fo.c) } : null, pose27: Array.from(cur) }),
  };
}
