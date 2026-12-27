// Korblift am Nordpol: Seilbahn mit zwei Körben von der Station neben dem Rutschenkasten über Kuppelrand, Gleis und Rutsche hinauf zum Haus
// des Weihnachtsmanns. Der eine Korb fährt hinauf, der andere kommt herunter. Gebaut von npland.js, gefahren von npslide.js.
// Lokale Koordinaten wie in northpole.js (x + OX in der Welt). Modelle: assets/blender/npdome.py (np_liftbase, np_lift_1/2, np_basket).
import * as THREE from 'three';

export const SLIDEHOUSE = { x: -15, z: -15.5, ry: 0.5 };   // Geschenkkasten am Ende der Rutsche (npland.js, npslide.js)
const A = [-10.2, -12.6], B = [-43.5, -94], CR = 3.3, OFF = 0.8, T1 = 0.318, T2 = 0.705, DUR = 13;   // Tal, Berg, Seilhöhe über dem Boden, Abstand der Seile, Stützen (Anteil), Fahrzeit
const RY = Math.atan2(A[0] - B[0], A[1] - B[1]);   // Stationen und Körbe schauen ins Tal (+Z)
const at = (k) => [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k];
export const LIFT = { x: A[0], z: A[1], ry: RY, spot: { x: A[0] + Math.sin(RY) * 2, z: A[1] + Math.cos(RY) * 2 } };
// Wie weit (x, z) neben dem Seil liegt und wie hoch der Korbboden dort hängt (Tannen darunter fällt npland.js)
export function underLift(x, z, top) {
  const dx = B[0] - A[0], dz = B[1] - A[1], k = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz))), [px, pz] = at(k);
  return Math.hypot(x - px, z - pz) < 3.4 && (height(k, 20) - 3.4 < top || k > 0.96 || [T1, T2].some((t) => Math.abs(t - k) < 0.03));
}
const KN = [[0, CR], [T1, 15.5], [T2, 23.5]];
function height(k, up) {   // Seilhöhe: zwischen den Stützen leicht durchhängend; up = Bodenhöhe der Bergstation
  const P = [...KN, [1, up + CR]], i = Math.max(0, P.findIndex((p) => p[0] >= k) - 1), [a, ya] = P[i], [b, yb] = P[i + 1], t = (k - a) / (b - a);
  return ya + (yb - ya) * t - 1.6 * (b - a) * 4 * t * (1 - t);
}

export function createLift({ scene, OX, get, put, CIRC, OBOX, hillAt, glow }) {
  const up = hillAt(...B), sx = Math.cos(RY), sz = -Math.sin(RY);
  const L = { p: 1, dir: 0, ridden: false, baskets: [], wheels: [] };   // dir = wo der Korb der rechten Seite steht bzw. hinfährt (0 Tal, 1 Berg), p = Fahrtanteil
  const soft = (k) => { let s = 0; for (let i = -2; i <= 2; i++) s += height(Math.max(0, Math.min(1, k + i * 0.008)), up); return s / 5; };
  const ease = (p, a = 0.16) => (p < a ? p * p / (2 * a * (1 - a)) : p > 1 - a ? 1 - (1 - p) ** 2 / (2 * a * (1 - a)) : (p - a / 2) / (1 - a));
  const place = (k, side, out) => { const [x, z] = at(k); return out.set(OX + x + sx * OFF * side, soft(k), z + sz * OFF * side); };
  const pos = (side) => { const e = ease(L.p), k = L.dir ? e : 1 - e; return side > 0 ? k : 1 - k; };

  function build() {
    for (const [p, y, ry] of [[A, 0, RY], [B, up, RY + Math.PI]]) { const o = get('np_liftbase'); if (o) { put(o, p[0], y, p[1], ry); const w = o.getObjectByName('np_liftwheel'); if (w) L.wheels.push(w); } }
    OBOX.push([A[0], A[1], 1.65, 1.35, RY]);
    [T1, T2].forEach((k, i) => { const [x, z] = at(k), o = get('np_lift_' + (i + 1)); if (o) put(o, x, KN[i + 1][1], z, RY); const g = glow(0xffd25a, 0.7, 2.4); g.position.set(OX + x, KN[i + 1][1] + 1.0, z); scene.add(g); CIRC.push([x, z, 0.55]); });
    const steel = new THREE.MeshLambertMaterial({ color: 0x20263c, fog: false }), v = new THREE.Vector3();
    for (const s of [-1, 1]) {
      const pts = []; for (let i = 0; i <= 80; i++) pts.push(place(i / 80, s, v).clone());
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.035, 5), steel));
      const g = new THREE.Group(), m = get('np_basket'); if (m) g.add(m); const gl = glow(0xffc070, 0.5, 1.5); gl.position.y = -2.1; g.add(gl); g.rotation.order = 'YXZ'; scene.add(g); L.baskets.push({ g, s });
    }
    pose(0);
  }
  const TURN = Math.hypot(B[0] - A[0], B[1] - A[1]) / OFF;   // Umlenkräder: so viel Winkel, wie das Seil gelaufen ist
  function pose(t) { const w = pos(1) * TURN; for (const o of L.wheels) o.rotation.y = w; const run = L.p < 1 ? 1 : 0.35; for (const b of L.baskets) { place(pos(b.s), b.s, b.g.position); b.g.rotation.set(Math.sin(t * 1.3 + b.s) * 0.022 * run, RY, Math.sin(t * 0.9 + b.s * 2) * 0.026 * run); } }
  const step = (dt, k = 1) => { L.p = Math.min(1, L.p + dt / DUR * k); };
  return {
    build,
    // Bild für Bild aus npland.js; sitzt jemand im Korb, zählt npslide.js die Fahrt (so hält sie im Menü an)
    update(t, dt) { if (!L.ridden) step(dt); pose(t); },
    // Einsteigen: der Korb, der gerade unten steht (ein noch fahrender wird fertig gestellt)
    board() { L.p = 1; L.ridden = true; L.side = pos(1) < 0.5 ? 1 : -1; },
    go() { L.dir = 1 - L.dir; L.p = 0; },
    step, leave() { L.ridden = false; }, get done() { return L.p >= 1; },
    eye: (out) => { place(pos(L.side), L.side, out); out.y -= 1.32; return out; },
    yaw: RY,   // Blick bergauf (die Kamera schaut nach -Z)
    info: () => ({ p: L.p, dir: L.dir, ridden: L.ridden, side: L.side, height: soft(pos(L.side || 1)), up }),
  };
}
