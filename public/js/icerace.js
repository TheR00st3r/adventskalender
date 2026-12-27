// Pinguin-Eisbahn am Nordpol: Ein Wichtelzauber trägt einen auf den Eisberg östlich der Siedlung, dann geht es auf dem Bauch gegen die Pinguine
// Pip und Fine hinunter: Kehren, Bogentunnel, Brücke über das Gleis, Zieleinlauf auf der Eisfläche, danach das Siegerpodest.
// W / Joystick vor = anschieben · A/D = lenken (die Fliehkraft trägt nach außen) · Eistore und Fische geben Schwung · X bricht ab.
// Lokale Koordinaten wie in northpole.js (x + OX in der Welt). Die Pinguine selbst gehören arctic.js (racers).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ICE } from './arctic.js';
import { fmtTime } from './huskyrun.js';
import { makeGlide } from './npslide.js';
import { levelOf, rate } from './wettkampf.js';

const A0 = 3.9;   // Zugang zur Eisfläche vom Platz her
const SIGN = { x: ICE.x + Math.cos(A0 + 0.34) * 7.15, z: ICE.z + Math.sin(A0 + 0.34) * 7.15 };   // Schild „Wettrutschen“
export const ENTRY = { x: ICE.x + Math.cos(A0) * 7.0, z: ICE.z + Math.sin(A0) * 7.0 };
const PODIUM = { x: ICE.x - 7.7, z: ICE.z + 3.2 };
// Bahn von oben nach unten [x, Höhe, z]: über dem Gleis (x = 70) hoch genug, um darunter durchzufahren
const COURSE = [[118, 23.4, 40], [108, 22.6, 40.6], [96, 21.6, 39.4], [86, 20.5, 40], [80.5, 19.5, 34], [85, 18.6, 27.4], [97, 17.4, 26.4], [109, 16.2, 27.4], [115, 15.2, 21], [110, 14.2, 14.2], [98, 13, 13.4], [86, 12, 14.4],
  [76, 11, 13.6], [66, 9.6, 17], [60, 8.4, 25], [53, 7.2, 27.5], [48.5, 6, 23.5], [44, 4.9, 20], [38.5, 3.75, 22.6], [33.6, 1.9, 23.5], [29.4, 0.2, 23.5], [26, 0.04, 23.5], [18.6, 0.04, 23.6]];
const N = 520, HALF = 2.05, LANE = 1.65, V_TOP = 11;
const RACERS = [{ x: -0.95, v: 8.9 }, { x: 0.95, v: 9.5 }];
const GATES = [[0.13, -0.8], [0.27, 0.9], [0.4, -0.2], [0.53, 0.9], [0.66, -0.9], [0.77, 0.5]];   // [Anteil der Strecke, Spur]
const FISH = [[0.08, 0.8], [0.19, 0], [0.23, -1.1], [0.34, 0.9], [0.46, -0.9], [0.59, 0], [0.71, 1], [0.84, -0.6]];
const TUNNEL = [0.29, 0.41];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// Mittellinie in gleichen Abständen: Ort, Richtung T, rechte Seite R (in Kurven geneigt), Senkrechte U, Krümmung k (> 0 = Rechtskurve)
const TRACK = (() => {
  const c = new THREE.CatmullRomCurve3(COURSE.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'); c.arcLengthDivisions = 1200;
  const P = c.getSpacedPoints(N), len = c.getLength(), ds = len / N, up = new THREE.Vector3(0, 1, 0);
  const T = P.map((_, i) => P[Math.min(N, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize()), head = T.map((t) => Math.atan2(t.x, t.z));
  const raw = P.map((_, i) => -angDiff(head[Math.max(0, i - 1)], head[Math.min(N, i + 1)]) / (2 * ds));
  const k = raw.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 7); j <= Math.min(N, i + 7); j++) { s += raw[j]; n++; } return s / n; });
  const R = [], U = [];
  T.forEach((t, i) => { const r = t.clone().cross(up).normalize(), u = r.clone().cross(t), b = clamp(k[i] * 3.2, -0.42, 0.42) * clamp((P[i].y - 1) / 3, 0, 1); R.push(r.clone().multiplyScalar(Math.cos(b)).addScaledVector(u, -Math.sin(b))); U.push(u.multiplyScalar(Math.cos(b)).addScaledVector(r, Math.sin(b))); });
  let fin = 0; while (P[fin].x > 28.6) fin++;
  return { P, T, R, U, k, len, ds, fin, finish: fin * ds };
})();
// Steht (x, z) der Bahn oder dem Eisberg im Weg? (npland.js lässt dort keine Tannen wachsen)
export const nearTrack = (x, z, r = 1.5) => TRACK.P.some((p) => Math.hypot(p.x - x, p.z - z) < HALF + r + 0.24 * p.y);

export function createIceRace(env) {
  const { scene, OX, player, camera, audio, say, onThing, glow, glowTex, racers, touch, ground, railDist, CIRC, OBOX, elf } = env;
  const S = { on: false, phase: null, t: 0, s: 0, x: 0, v: 0, vx: 0, yaw: 0, time: 0, done: 0, rank: 0, fish: 0, gates: 0, p: [], record: false, snd: 0 };
  let glide = null;
  const rd = () => { try { return JSON.parse(localStorage.getItem('icerace') || 'null') || {}; } catch { return {}; } };
  const wr = (o) => { try { localStorage.setItem('icerace', JSON.stringify(o)); } catch { /* egal */ } };
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const F = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), k: 0 }, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
  // Stelle s (Meter) auf der Bahn, x = seitlicher Abstand von der Mitte (rechts positiv), in Weltkoordinaten
  function at(s, x = 0) {
    const f = clamp(s / TRACK.ds, 0, N - 0.001), i = Math.floor(f), a = f - i;
    F.t.lerpVectors(TRACK.T[i], TRACK.T[i + 1], a).normalize(); F.r.lerpVectors(TRACK.R[i], TRACK.R[i + 1], a).normalize(); F.u.lerpVectors(TRACK.U[i], TRACK.U[i + 1], a).normalize();
    F.k = TRACK.k[i] + (TRACK.k[i + 1] - TRACK.k[i]) * a;
    F.p.lerpVectors(TRACK.P[i], TRACK.P[i + 1], a).addScaledVector(F.r, x); F.p.x += OX; return F;
  }
  const facing = (f) => _q.setFromRotationMatrix(_m.makeBasis(_v.copy(f.r).negate(), f.u, f.t));   // Vorderseite (+z) in Fahrtrichtung
  function geo(pos, col, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
  const board = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = 384; cv.height = Math.round(384 * h / w); draw(cv.getContext('2d'), cv.width, cv.height); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); };
  const frame = (c, w, h) => { c.fillStyle = '#1f3f6e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd25a'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#eef6ff'; c.textAlign = 'center'; c.textBaseline = 'middle'; };

  // ---------- Bahn: Rinne mit Rand, darunter Eisberg oder Stützen ----------
  const solid = (p) => p.x > 78.5 || p.y < 2.3;
  function buildTrack() {
    const prof = [[-2.62, -0.4, 2], [-2.62, 0.7, 2], [-2.4, 0.84, 2], [-2.2, 0.66, 1], [-1.95, 0.16, 1], [-1.5, 0.02, 0], [0, 0, 0], [1.5, 0.02, 0], [1.95, 0.16, 1], [2.2, 0.66, 1], [2.4, 0.84, 2], [2.62, 0.7, 2], [2.62, -0.4, 2]], M = prof.length;
    const tint = [[0.3, 0.57, 0.8], [0.6, 0.82, 0.95], [0.93, 0.96, 1]], pos = [], col = [], idx = [];
    for (let i = 0; i <= TRACK.fin; i++) {
      const p = TRACK.P[i], r = TRACK.R[i], u = TRACK.U[i], low = clamp((TRACK.fin - i) * TRACK.ds / 4, 0.04, 1);   // zum Ziel hin läuft der Rand aus
      prof.forEach(([s, h, c], j) => { const y = h > 0 ? h * low : h; pos.push(OX + p.x + r.x * s + u.x * y, p.y + r.y * s + u.y * y, p.z + r.z * s + u.z * y);
        const red = c === 2 && h > 0 && Math.floor(i * TRACK.ds / 2.4) % 2, n = (c ? 1 : i % 6 < 3 ? 1.1 : 0.86) * (1 + 0.1 * Math.sin(i * 0.9 + j * 2.1) * Math.sin(i * 0.23 + j)); col.push(...(red ? [0.8, 0.13, 0.17] : tint[c].map((q) => q * n))); });
      if (i < TRACK.fin) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; idx.push(a, a + M, b, b, a + M, b + M); }
    }
    scene.add(new THREE.Mesh(geo(pos, col, idx), new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0x4a6a8c, shininess: 45, emissive: 0x0e2438 })));
  }
  function buildMountain() {
    const pos = [], col = [], idx = [], ring = (i) => {   // je Seite: Kante, Mitte, Fuß
      const p = TRACK.P[i], r = TRACK.R[i], base = ground(p.x, p.z), flat = Math.hypot(r.x, r.z);
      for (const s of [-1, 1]) for (const [f, k] of [[0, 0], [0.45, 1], [1, 1]]) {
        const ex = p.x + r.x * s * 2.6, ey = p.y + r.y * s * 2.6 - 0.35, ez = p.z + r.z * s * 2.6, h = Math.max(0, ey - base), out = h * 0.22 * f + k * Math.sin(i * 0.8 + f * 5 + s) * Math.min(0.55, h * 0.12);
        pos.push(OX + ex + r.x / flat * s * out, f === 1 ? base - 0.4 : ey - h * f, ez + r.z / flat * s * out);
        const n = 0.92 + 0.08 * Math.sin(i * 1.7 + f * 9 + s); col.push(...(f === 0 ? [0.95, 0.98, 1] : f === 1 ? [0.74 * n, 0.84 * n, 0.98 * n] : [0.5 * n, 0.72 * n, 0.92 * n]));
      } };
    let run = 0; const cap = (b, back) => { for (const [x, y, z] of [[0, 3, 1], [1, 3, 4], [1, 4, 2], [2, 4, 5]]) idx.push(b + x, b + (back ? z : y), b + (back ? y : z)); };
    for (let i = 0; i <= TRACK.fin; i += 2) {
      if (!solid(TRACK.P[i])) { if (run) cap(pos.length / 3 - 6, true); run = 0; continue; }
      ring(i); const b = pos.length / 3 - 6;
      if (run++) for (const o of [0, 1, 3, 4]) { const a = b - 6 + o, l = o < 3; idx.push(...(l ? [a, a + 1, a + 6, a + 1, a + 7, a + 6] : [a, a + 6, a + 1, a + 1, a + 6, a + 7])); } else cap(b, false);
    }
    scene.add(new THREE.Mesh(geo(pos, col, idx), lam(0xffffff, { vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: 0x10264a })));
    OBOX.push([31.7, 23.5, 3, 3.1, 0]);   // unterster Teil der Rampe: zu Fuß nicht hindurch
  }
  function buildSupports() {
    const geos = [], lights = [], tints = [], cols = [0xff6a5a, 0xffd25a, 0x5ad2ff, 0x8affa0].map((c) => new THREE.Color(c));
    for (let i = 6; i < TRACK.fin; i += 14) {
      const p = TRACK.P[i]; if (solid(p) || p.y < 3 || (p.x > 34.5 && p.x < 41.5) || railDist(p.x, p.z) < 4.6) continue;
      const base = ground(p.x, p.z) - 0.2, h = p.y - 0.35 - base; geos.push(new THREE.CylinderGeometry(0.34, 0.6, h, 7).translate(OX + p.x, base + h / 2, p.z)); if (p.x < 49) CIRC.push([p.x, p.z, 0.6]);
    }
    const iceM = lam(0xbfe4ff, { emissive: 0x1b3f5c, flatShading: true });
    scene.add(new THREE.Mesh(mergeGeometries(geos), iceM));
    const glows = [], add = (s, x, y, c) => { const f = at(s, x); glows.push(f.p.x + f.u.x * y, f.p.y + f.u.y * y, f.p.z + f.u.z * y); tints.push(c.r, c.g, c.b); };
    for (let s = 3, n = 0; s < TRACK.finish - 3; s += 3.4, n++) add(s, n % 2 ? 2.4 : -2.4, 0.95, cols[n % 4]);
    for (let u = TUNNEL[0], n = 0; u < TUNNEL[1]; u += 2.6 / TRACK.finish, n++) {   // Eisbögen über der Bahn
      const f = at(u * TRACK.finish); lights.push(new THREE.TorusGeometry(2.4, 0.17, 6, 14, Math.PI).applyMatrix4(new THREE.Matrix4().compose(f.p.clone().addScaledVector(f.u, 0.6), facing(f), new THREE.Vector3(1, 1, 1))));
      for (const a of [0.8, 1.57, 2.34]) add(u * TRACK.finish, Math.cos(a) * 2.2, 0.6 + Math.sin(a) * 2.2, cols[n % 4]);
    }
    scene.add(new THREE.Mesh(mergeGeometries(lights), iceM));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), size: 1.1, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  }
  function banner(text, s) {
    const f = at(s), g = new THREE.Group(); g.position.copy(f.p); g.rotation.y = Math.atan2(-f.t.x, -f.t.z); scene.add(g);
    const b = board(3.2, 0.8, (c, w, h) => { frame(c, w, h); c.font = 'bold 62px Georgia, serif'; c.fillText(text, w / 2, h / 2 + 4); }); b.position.set(0, 3, 0.07); g.add(b); const rear = b.clone(); rear.position.z = -0.07; rear.rotation.y = Math.PI; g.add(rear);
    const wood = mergeGeometries([new THREE.BoxGeometry(3.4, 1, 0.1).translate(0, 3, 0), ...[-2.75, 2.75].map((x) => new THREE.BoxGeometry(0.16, 3.4, 0.16).translate(x, 1.7, 0)), new THREE.BoxGeometry(5.66, 0.14, 0.14).translate(0, 3.4, 0)]);
    g.add(new THREE.Mesh(wood, lam(0x6a4527))); return f.p;
  }
  const steps = [];
  function buildPodium() {
    const g = new THREE.Group(); g.position.set(OX + PODIUM.x, 0, PODIUM.z); g.rotation.y = Math.atan2(ICE.x - PODIUM.x, ICE.z - PODIUM.z); scene.add(g);
    const m = lam(0xbfe4ff, { emissive: 0x1b3f5c });
    for (const [x, h, n, c] of [[0, 0.85, 1, '#ffd25a'], [-1.1, 0.55, 2, '#dfe8f4'], [1.1, 0.35, 3, '#e0a070']]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.06, h, 1), m); b.position.set(x, h / 2, 0); g.add(b);
      const d = board(0.6, Math.min(0.6, h - 0.05), (q, w, H) => { q.fillStyle = '#1f3f6e'; q.fillRect(0, 0, w, H); q.fillStyle = c; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `bold ${H * 0.9}px Georgia, serif`; q.fillText(n, w / 2, H * 0.54); }); d.position.set(x, h / 2, 0.506); g.add(d);
      steps.push({ x, h });
    }
    g.updateMatrixWorld(true); for (const s of steps) { s.p = g.localToWorld(new THREE.Vector3(s.x, s.h, 0)); s.yaw = g.rotation.y; }
    OBOX.push([PODIUM.x, PODIUM.z, 1.75, 0.6, g.rotation.y]);
  }
  // Pokal mit Schild „DU“: steht auf der eigenen Stufe
  function buildCup() {
    const g = new THREE.Group(), pts = [[0.14, 0], [0.14, 0.05], [0.04, 0.09], [0.04, 0.2], [0.15, 0.28], [0.2, 0.42], [0.21, 0.56]].map(([x, y]) => new THREE.Vector2(x, y));
    const gold = new THREE.MeshPhongMaterial({ color: 0xf0b83a, emissive: 0x5a3c06, specular: 0xffe9a0, shininess: 60, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(mergeGeometries([new THREE.LatheGeometry(pts, 18), ...[-1, 1].map((s) => new THREE.TorusGeometry(0.1, 0.022, 6, 14).translate(s * 0.24, 0.42, 0))]), gold));
    const d = board(0.4, 0.2, (c, w, h) => { frame(c, w, h); c.font = 'bold 120px Georgia, serif'; c.fillText('DU', w / 2, h / 2 + 8); }); d.position.set(0, 0.72, 0); g.add(d);
    g.scale.setScalar(1.35); g.visible = false; scene.add(g); return g;
  }
  function buildSign() {   // Schild am Zugang
    const g = new THREE.Group(), q = SIGN; g.position.set(OX + q.x, 0, q.z); g.rotation.y = Math.atan2(-q.x, -q.z); scene.add(g); CIRC.push([q.x, q.z, 0.2]);
    const wood = lam(0x6a4527), post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), wood); post.position.y = 0.65; g.add(post);
    const b = board(1.2, 0.6, (c) => { frame(c, 384, 192); c.font = 'bold 50px Georgia, serif'; c.fillText('Wettrutschen', 192, 66); c.font = '40px Georgia, serif'; c.fillText('🐧 vom Eisberg', 192, 130); }); b.position.set(0, 1.45, 0.06); g.add(b);
    const rear = b.clone(); rear.position.z = -0.06; rear.rotation.y = Math.PI; g.add(rear);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.66, 0.07), wood); back.position.set(0, 1.45, 0); g.add(back);
  }
  buildSign(); buildTrack(); buildMountain(); buildSupports(); banner('START', 5.5); buildPodium();
  { const f = banner('ZIEL', TRACK.finish); for (const s of [-2.75, 2.75]) CIRC.push([f.x - OX, f.z + s, 0.25]); }
  const cup = buildCup(), root = new THREE.Group(); root.visible = false; scene.add(root);

  // ---------- Eistore und Fische (nur im Rennen) ----------
  const things = [];
  {
    const arch = mergeGeometries([new THREE.TorusGeometry(0.85, 0.08, 6, 16, Math.PI).translate(0, 0.6, 0), ...[-0.85, 0.85].map((x) => new THREE.CylinderGeometry(0.08, 0.11, 0.62, 8).translate(x, 0.3, 0))]);
    for (const [u, x] of GATES) { const m = new THREE.Mesh(arch, new THREE.MeshBasicMaterial()), s = u * TRACK.finish, f = at(s, x); m.position.copy(f.p); m.quaternion.copy(facing(f)); root.add(m); things.push({ gate: true, g: m, s, x, w: 0.85, got: false }); }
    const body = mergeGeometries([new THREE.SphereGeometry(0.17, 12, 8).scale(0.55, 0.8, 1.35), new THREE.ConeGeometry(0.13, 0.2, 4).rotateX(Math.PI / 2).scale(0.35, 1, 1).translate(0, 0, -0.31)].map((g) => g.toNonIndexed())), fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa23a).multiplyScalar(1.2) });
    for (const [u, x] of FISH) { const m = new THREE.Mesh(body, fm), s = u * TRACK.finish, f = at(s, x); m.add(glow(0xffc070, 0.5, 0.9)); m.position.copy(f.p).addScaledVector(f.u, 0.5); root.add(m); things.push({ g: m, s, x, w: 0.6, got: false }); }
  }
  const GATE_COL = [new THREE.Color(0x7fe0ff).multiplyScalar(1.3), new THREE.Color(0x7dff9a).multiplyScalar(1.2)];

  // ---------- Ablauf ----------
  const EYE = 0.98;
  const trackYaw = () => Math.atan2(-F.t.x, -F.t.z), trackPitch = () => -0.12 + Math.asin(clamp(F.t.y, -0.9, 0.9)) * 0.75;
  const follow = () => { player.x = camera.position.x; player.y = camera.position.y; player.z = camera.position.z; };
  const next = (p) => { S.phase = p; S.t = 0; };
  function view(dt) {
    at(S.s + 3.5); const want = trackYaw(); S.yaw += angDiff(S.yaw, want) * Math.min(1, dt * 7);   // Blick etwas voraus: in die Kurve hinein
    player.yaw = clamp(player.yaw, -2, 2); player.pitch = clamp(player.pitch, -0.8, 0.7);
    const f = at(S.s, S.x); camera.position.copy(f.p).addScaledVector(f.u, EYE);
    camera.rotation.order = 'YXZ'; camera.rotation.set(trackPitch() + player.pitch, S.yaw + player.yaw, clamp(f.r.y * 0.6 - S.vx * 0.03, -0.3, 0.3)); follow();
  }
  function placeRacers(t) { S.p.forEach((P, i) => { const f = at(P.s, P.x); racers.place(i, f.p.x - OX, f.p.z, 0, P.v, t, f.p.y, facing(f)); }); }
  function start() {
    if (S.on) return;
    racers.begin(RACERS.length);
    Object.assign(S, { on: true, s: 3, x: 0, v: 0, vx: 0, time: 0, done: 0, rank: 0, fish: 0, gates: 0, record: false, snd: 0 }); next('go');
    S.p = RACERS.map((R) => ({ s: 3.6, x: R.x * 1.4, v: 0, done: 0 }));
    for (const o of things) { o.got = false; o.g.visible = true; if (o.gate) o.g.material.color.copy(GATE_COL[0]); }
    root.visible = true; cup.visible = false; player.vx = player.vz = 0; placeRacers(0);
    at(6.5); S.yaw = trackYaw(); const f = at(S.s), to = f.p.clone().addScaledVector(f.u, EYE), from = camera.position, c1 = from.clone().add(new THREE.Vector3(8, 24, 4)), c2 = to.clone().add(new THREE.Vector3(6, 11, 4));
    player.yaw = 0; player.pitch = 0;
    glide = makeGlide(camera, { to, yaw: S.yaw, pitch: trackPitch(), dur: 4, c1, c2, via: { yaw: Math.atan2(-(to.x - from.x), -(to.z - from.z)), pitch: -0.05 } });
    audio?.magic?.(); if (elf?.()) say(elf(), 'Hoch mit dir auf den Eisberg – Pip und Fine warten schon! ✨');
    S.level = levelOf(rd()); onThing?.('ice-start', { best: rd().bahn || 0, level: S.level });
  }
  function restore() {
    S.on = false; S.phase = null; glide = null; root.visible = cup.visible = false; racers.end();
    player.x = OX + ENTRY.x; player.z = ENTRY.z; player.y = 1.65; player.yaw = Math.atan2(-(ICE.x - ENTRY.x), -(ICE.z - ENTRY.z)); player.pitch = -0.12; player.vx = player.vz = 0;
    camera.position.set(player.x, player.y, player.z); camera.rotation.set(player.pitch, player.yaw, 0);
  }
  function stop(quiet = false) {
    if (!S.on) return;
    if (quiet) { restore(); return; }
    if (S.phase === 'out') return;
    if (!S.done) onThing?.('ice-quit');
    const to = new THREE.Vector3(OX + ENTRY.x, 1.65, ENTRY.z), d = camera.position.distanceTo(to); root.visible = false; player.yaw = player.pitch = 0;
    glide = makeGlide(camera, { to, yaw: Math.atan2(-(ICE.x - ENTRY.x), -(ICE.z - ENTRY.z)), pitch: -0.12, dur: clamp(1 + d / 40, 1.1, 3.2), lift: clamp(d * 0.1, 0.4, 12) }); next('out');
  }
  function toPodium() {
    next('podium'); cup.visible = true; const me = steps[S.rank - 1]; cup.position.copy(me.p); cup.rotation.y = me.yaw; player.yaw = player.pitch = 0;
    const dx = ICE.x - PODIUM.x, dz = ICE.z - PODIUM.z, L = Math.hypot(dx, dz), to = new THREE.Vector3(OX + PODIUM.x + dx / L * 4.3, 1.55, PODIUM.z + dz / L * 4.3);
    glide = makeGlide(camera, { to, yaw: Math.atan2(dx, dz), pitch: -0.1, dur: 1.8, lift: 0.8 });
  }
  function ride(dt, gas, side) {
    const over = S.done > 0; S.time += over ? 0 : dt; const f = at(S.s, S.x);
    if (over) S.v = Math.max(0, S.v - S.v * 1.25 * dt);
    else { const g = -f.t.y * 9, push = gas > 0.2 ? 3.1 : gas < -0.2 ? -4 : 0; S.v = clamp(S.v + (g + push + 0.7 - S.v * (S.v > V_TOP ? 0.62 : 0.34)) * dt, 1.6, 17); }
    // Querbewegung: Fliehkraft nach außen, Lenken dagegen
    S.vx += (side * 3.6 * Math.min(1, S.v / 3) - F.k * S.v * S.v * 0.17 - S.vx) * Math.min(1, dt * 5); S.x += S.vx * dt;
    if (Math.abs(S.x) > LANE) { S.x = Math.sign(S.x) * LANE; if (S.vx * S.x > 0) { if (Math.abs(S.vx) > 0.8) audio?.step?.(0.4); S.vx = 0; S.v *= Math.exp(-0.75 * dt); } }   // Bande bremst
    const s0 = S.s; S.s = Math.min(TRACK.len - 0.5, S.s + S.v * dt);
    for (const o of things) {
      if (!o.gate) o.g.rotation.y += dt * 2.4;
      if (o.got || over || s0 > o.s + 0.6 || S.s < o.s || Math.abs(S.x - o.x) > o.w) continue;
      o.got = true; S.v = Math.min(16, S.v + (o.gate ? 2.4 : 1.4)); audio?.pop?.();
      if (o.gate) { S.gates++; o.g.material.color.copy(GATE_COL[1]); } else { S.fish++; o.g.visible = false; }
    }
    S.p.forEach((P, i) => {
      const R = RACERS[i], gap = P.s - S.s, want = P.done ? 0 : (R.v + (S.level - 1) * 0.35) * (1 + 0.1 * Math.sin(S.time * (0.9 + i * 0.4) + i * 2)) * (gap > 14 ? 0.95 : gap < -14 ? 1.05 : 1);
      P.v += (want - P.v) * Math.min(1, dt * 1.3); P.s = Math.min(TRACK.len - 1.2 - i * 1.3, P.s + P.v * dt);
      let x = R.x + Math.sin(S.time * 1.1 + i * 3) * 0.4; if (Math.abs(gap) < 2.2 && Math.abs(x - S.x) < 1) x = S.x + (R.x < 0 ? -1.05 : 1.05);   // weicht dem Spieler aus
      P.x += (clamp(x, -LANE, LANE) - P.x) * Math.min(1, dt * 3); if (!P.done && P.s >= TRACK.finish) P.done = S.time;
    });
    if (!over && S.s >= TRACK.finish) {
      S.done = S.time; S.rank = 1 + S.p.filter((P) => P.done).length; next('ride');
      const o = rd(); S.record = !o.bahn || S.done < o.bahn; const step = rate(o, S.rank === 1); wr({ ...o, bahn: S.record ? S.done : o.bahn, races: (o.races | 0) + 1, wins: (o.wins | 0) + (S.rank === 1 ? 1 : 0) });
      audio?.fanfare?.(S.rank === 1); onThing?.('ice-end', { time: S.done, rank: S.rank, record: S.record, fish: S.fish, gates: S.gates, level: o.level, step });
    }
    S.snd -= dt; if (S.snd < 0 && S.v > 1) { S.snd = 0.45; audio?.skate?.(Math.min(1, S.v / 13)); }
  }

  function update(dt, kf, ks, joy, blocked) {
    if (!S.on) return;
    const fly = S.phase === 'go' || S.phase === 'out' || S.phase === 'podium';
    if (blocked) { if (!fly) view(0); return; }
    S.t += dt;
    if (S.phase === 'podium') {   // die Pinguine stehen nach Platzierung auf den übrigen Stufen und jubeln
      const order = S.p.map((P, i) => i).sort((a, b) => (S.p[a].done || 1e9) - (S.p[b].done || 1e9) || S.p[b].s - S.p[a].s), free = [0, 1, 2].filter((k) => k !== S.rank - 1);
      order.forEach((i, n) => { const q = steps[free[n]]; racers.place(i, q.p.x - OX, q.p.z, q.yaw, 0, S.t, q.p.y + Math.max(0, Math.sin(S.t * 6 + i * 2)) * 0.12); racers.flap(i, S.t); });
    }
    if (fly) {
      player.yaw = clamp(player.yaw, -1.2, 1.2); player.pitch = clamp(player.pitch, -0.7, 0.7);
      const there = glide.step(dt, S.phase === 'out' ? 0 : player.yaw, S.phase === 'out' ? 0 : player.pitch); follow();
      if (there && S.phase === 'go') { player.yaw = player.pitch = 0; next('count'); audio?.raceBeep?.(false); } else if (there && S.phase === 'out') restore();
      return;
    }
    const y0 = player.yaw; player.yaw *= Math.exp(-0.8 * dt); if (Math.abs(y0) < 1e-3) player.yaw = 0;
    if (S.phase === 'count') { const b = Math.ceil(3 - S.t + dt), n = Math.ceil(3 - S.t); if (n < b) audio?.raceBeep?.(n <= 0); placeRacers(S.t); view(dt); if (S.t >= 3) next('ride'); return; }
    ride(dt, kf || joy.y, clamp(ks || joy.x, -1, 1)); placeRacers(S.time + S.t); view(dt);
    if (S.done && S.t > 2.2) toPodium();
  }

  function hud() {
    const best = rd().bahn;
    if (S.phase === 'go') return '✨ Ein Wichtelzauber trägt dich auf den Eisberg …';
    if (S.phase === 'count') return '🐧 Stufe ' + S.level + ' · Auf die Bäuche … ' + Math.max(1, Math.ceil(3 - S.t)) + (touch ? ' · Joystick vor = anschieben, zur Seite = lenken' : ' · W anschieben · A/D lenken · X = abbrechen');
    if (S.done) return ['🥇 Gewonnen!', '🥈 Zweiter Platz!', '🥉 Dritter – die Pinguine feiern.'][S.rank - 1] + ' ' + fmtTime(S.done) + (S.record ? ' (neuer Rekord)' : ' · Rekord ' + fmtTime(best)) + (S.phase === 'podium' && !touch ? ' · E = nochmal · X = zurück' : '');
    if (S.phase === 'out') return '🐧 Zurück zum Eis …';
    return '🐧 Platz ' + (1 + S.p.filter((P) => P.s > S.s).length) + '/3 · ⏱ ' + fmtTime(S.time) + ' · Tore ' + S.gates + '/' + GATES.length + (S.fish ? ' · 🐟 ' + S.fish : '');
  }

  const startAct = { label: '🐧 Wettrutschen mit den Pinguinen', action: () => start() }, quit = { label: '🛑 Wettrutschen beenden', action: () => stop() }, off = { label: '🔁 Nochmal hinunter', action: () => { S.on = false; start(); }, alt: { label: '👋 Vom Podest zurück', action: () => stop() } };
  return {
    start, stop, update, hud,
    get on() { return S.on; }, get tp() { return { kind: 'race', phase: S.phase, yaw: S.yaw + Math.PI, steer: S.vx, v: S.v }; },
    get prompt() { return S.phase === 'podium' ? off : S.phase === 'out' || S.phase === 'go' ? null : quit; },
    targets: () => (S.on ? [] : [[ENTRY, 2.6, 1.4], [SIGN, 3.6, 1.0]].filter(([q, r]) => Math.hypot(player.x - OX - q.x, player.z - q.z) < r).map(([q, , w]) => [startAct, q.x, q.z, w])),   // am Zugang und rund um das Schild
    entry: ENTRY, sign: SIGN,
    info: () => ({ on: S.on, phase: S.phase, level: S.level, s: S.s, len: TRACK.finish, x: S.x, v: S.v, k: S.on ? at(S.s + 2).k : 0, t: S.time, done: S.done, rank: S.rank, fish: S.fish, gates: S.gates, entry: ENTRY, sign: SIGN,
      next: things.filter((o) => !o.got && o.s > S.s).sort((a, b) => a.s - b.s)[0]?.x ?? 0, pinguine: S.p.map((P) => ({ s: P.s, x: P.x, done: P.done })) }),
  };
}
