// Nordpol, die große Anlage: Glaskuppel mit Schneehaube und Schüssel (darunter die Werkstatt), auf dem Berg dahinter das Haus des
// Weihnachtsmanns mit goldenen Zwiebeltürmen, die gelbe Rutsche vom Haus hinunter zur Werkstatt, die Startbahn in Tannenbaumform,
// das Riesengeschenk, Tannenwälder, Schneehügel und Lichtergirlanden. Modelle: assets/blender/npdome.py (ohne Modell fehlt nur der Schmuck).
// Lokale Koordinaten wie in northpole.js (x + OX in der Welt). Der Zufallsstrom der Welt wird nicht benutzt.
import * as THREE from 'three';
import { tierGeo, tierSnow } from './geom.js';
import { nearForest } from './waldlod.js';
import { buildVillager } from './characters.js';
import { nearTrack } from './icerace.js';
import { GATES, START, nearSled } from './huskyrun.js';
import { createLift, SLIDEHOUSE, underLift } from './nplift.js';

export const DOME = { x: 0, z: -27, r: 13.5, h: 10, floor: 13.05, y: 0.34, door: 3.4 };
const HILL = { x: -58, z: -95, top: 20, flat: 14.5, r: 41 };
const HOUSE = { ry: 0.57, s: 1.15 };
const GIFT = { x: 10, z: -13.2, ry: -0.25 };
const RUN_HALF = [[0, 1.5], [3.5, 1.5], [3.5, 7.2], [13, 2.9], [13, 6.1], [22.5, 2.4], [22.5, 4.8], [34, 0]];   // halber Tannenbaum: [längs, quer]
const RUN_OUT = [...RUN_HALF, ...RUN_HALF.slice(0, -1).reverse().map(([u, v]) => [u, -v])];
export const runwayOutline = () => RUN_OUT.map(([u, v]) => [RUNWAY.x0 + u, RUNWAY.z - v]);
export const RUNWAY = { x0: 12.5, z: -6, len: 34 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// Höhe der weiten Schneefläche (wie der Boden in northpole.js): innen flach, außen sanfte Dünen
export function dune(x, z) {
  const d = Math.max(-200 - x, x - 85, -65 - z, z - 62, 0);
  return d > 0 ? ss(d, 0, 70) * (2.2 + 1.8 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017) + 1.2 * Math.sin(x * 0.07 + z * 0.05)) : 0;
}
// Korridor zwischen Bergrücken (Portale) und Siedlung, in dem man mit dem Schneemobil frei fährt (northpole.js: ZONES); Tannen darin haben Kollision
export const CORRIDOR = { x0: -190, x1: -44, z0: -53.5, z1: 50.4 };
const inCorridor = (x, z) => x > -150 && x < CORRIDOR.x1 + 3 && z > CORRIDOR.z0 - 3 && z < CORRIDOR.z1 + 3;
const hillAt = (x, z) => dune(x, z) + HILL.top * ss(Math.hypot(x - HILL.x, z - HILL.z), HILL.r, HILL.flat);

// ---------- Boden und Wände der Kuppel ----------
export function domeFloor(x, z) {
  if (Math.hypot(x - DOME.x, z - DOME.z) < DOME.floor) return DOME.y;
  return Math.abs(x) < DOME.door && z > DOME.z && z < DOME.z + DOME.floor + 0.6 ? DOME.y / 2 : null;
}
export function domeWall(q) {
  const dx = q.x - DOME.x, dz = q.z - DOME.z, d = Math.hypot(dx, dz);
  if (d < 12.75 || d > 14.0 || (dz > 0 && Math.abs(dx) < 3.15)) return;
  const r = d < 13.4 ? 12.75 : 14.0; q.x = DOME.x + dx / d * r; q.z = DOME.z + dz / d * r;
}

export function createLand(env) {
  const { scene, OX, model, part, glow, glowTex, CIRC, OBOX, smokeAt, track } = env;
  const rnd = rand(8123);
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const put = (o, x, y, z, ry = 0) => { o.position.set(OX + x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  const get = (n) => (model ? part(n) : null);
  const blink = [], gears = [], sliders = [];
  let dish = null, tipGlow = null, slide = null;
  const lift = createLift({ scene, OX, get, put, CIRC, OBOX, hillAt, glow });

  // ---------- Kuppel ----------
  function buildDome() {
    const glass = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; vN = normalMatrix*normal; gl_Position = projectionMatrix*mv; }',
      fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main(){
          if (vP.z > 0.0 && abs(vP.x) < 3.5 && vP.y < 4.75) discard;
          float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float a = atan(vP.x, vP.z);
          float streak = smoothstep(0.93, 1.0, sin(a * 3.0 + vP.y * 0.42)) * smoothstep(0.5, 3.0, vP.y) * 0.13;
          vec3 c = mix(vec3(0.62, 0.78, 1.0), vec3(0.95, 0.98, 1.0), f);
          c = mix(c, vec3(1.0, 0.84, 0.6), (1.0 - smoothstep(0.0, 5.5, vP.y)) * 0.35);
          gl_FragColor = vec4(c, 0.07 + 0.5 * f * f + streak);
        }` });
    const g = new THREE.SphereGeometry(1, 72, 28, 0, Math.PI * 2, 0, Math.PI / 2).scale(DOME.r - 0.05, DOME.h - 0.04, DOME.r - 0.05); g.computeVertexNormals();
    const shell = new THREE.Mesh(g, glass); shell.renderOrder = 3; put(shell, DOME.x, 0, DOME.z);
    for (const n of ['np_dome', 'np_domecap']) { const o = get(n); if (o) put(o, DOME.x, 0, DOME.z); if (o && n === 'np_dome') for (const k of ['dome_lamp_1', 'dome_lamp_2']) { const e = o.getObjectByName(k); if (e) { const gl = glow(0xffd9a0, 0.7, 2.0); gl.position.copy(e.position); o.add(gl); } } }
    dish = get('np_dish');
    if (dish) {
      const hold = new THREE.Group(); put(hold, DOME.x - 4.6, 9.95, DOME.z + 2.4, 0.15); hold.rotation.z = 0.34; hold.rotation.x = 0.2; hold.add(dish);
      const tip = dish.getObjectByName('dish_tip'); if (tip) { tipGlow = glow(0xff5a3a, 0.8, 2.6); tipGlow.position.copy(tip.position); dish.add(tipGlow); }
    }
    // warmes Licht aus der Werkstatt, das aus der Kuppel auf den Schnee fällt
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    pool.rotation.x = -Math.PI / 2; put(pool, DOME.x, 0.06, DOME.z + 2);
    for (const [x, z] of [[-3.62, -13.95], [3.62, -13.95], [-3.62, -13.05], [3.62, -13.05]]) CIRC.push([x, z, 0.36]);
  }

  // ---------- Berg mit dem Haus des Weihnachtsmanns ----------
  function buildHill() {
    const NR = 22, NA = 64, pos = [], col = [], idx = [];
    for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) {
      const a = i / NA * Math.PI * 2, r = HILL.r * 1.04 * j / NR, x = HILL.x + Math.cos(a) * r, z = HILL.z + Math.sin(a) * r;
      const rough = j > 0 && r > HILL.flat ? Math.sin(a * 7 + r * 0.6) * 0.45 * ss(r, HILL.r, HILL.flat + 3) : 0;
      pos.push(OX + x, hillAt(x, z) + rough - 0.05, z); const k = 0.9 + 0.08 * rnd(); col.push(0.82 * k, 0.88 * k, 1.0 * k);
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA, c = a + NA, d = b + NA; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, lam(0xffffff, { vertexColors: true, emissive: 0x0b1024 })));
    const h = get('np_santahouse'); const y = hillAt(HILL.x, HILL.z);
    if (!h) return;
    h.scale.setScalar(HOUSE.s); put(h, HILL.x, y, HILL.z, HOUSE.ry); h.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.fog = false; if (o.material.isMeshLambertMaterial) o.material.emissive = new THREE.Color(0x2a0d0a); } });
    h.updateMatrixWorld(true);
    const at = (x, yy, z, c, o, s) => { const sp = glow(c, o, s); sp.material.fog = false; sp.position.set(x, yy, z); h.add(sp); return sp; };
    for (const [x, z] of [[-9, 6], [-2.5, 4.4], [2.5, 4.4], [8.4, 5]]) at(x, 1.8, z, 0xffc070, 0.42, 6);
    for (const [x, yy] of [[-8.3, 13.2], [-0.3, 11], [7.6, 10.3]]) at(x, yy, 1.4, 0xffcf5a, 0.38, 6.5);
    const e = h.getObjectByName('sh_smoke'); if (e) smokeAt(e.getWorldPosition(new THREE.Vector3()), 7);
    slide = h.getObjectByName('sh_slide')?.getWorldPosition(new THREE.Vector3()) || null;
  }

  // ---------- Rutsche vom Haus zur Werkstatt ----------
  let curve = null;
  function buildSlide() {
    const house = get('np_slidehouse'); const sn = Math.sin(SLIDEHOUSE.ry), cs = Math.cos(SLIDEHOUSE.ry), end = new THREE.Vector3(OX + SLIDEHOUSE.x - sn * 1.36, 0.95, SLIDEHOUSE.z - cs * 1.36);   // Klappe in der Rückwand (slide_end)
    if (house) {
      put(house, SLIDEHOUSE.x, 0, SLIDEHOUSE.z, SLIDEHOUSE.ry); house.updateMatrixWorld(true);
      OBOX.push([SLIDEHOUSE.x, SLIDEHOUSE.z, 2.1, 1.65, SLIDEHOUSE.ry]);
    }
    const V = (x, y, z) => new THREE.Vector3(OX + x, y, z);
    const pts = [slide || V(-45.5, 22, -100), V(-37, 20.5, -95), V(-30.5, 18.5, -82), V(-27, 16.8, -72), V(-30.5, 15.8, -65), V(-38, 15, -65.5), V(-41, 14.2, -71.5), V(-36.5, 13.4, -77),
      V(-29, 12.4, -74.5), V(-23.5, 10.8, -64), V(-23, 8.8, -51), V(-26.5, 7, -40), V(-25.6, 5.0, -31), V(-20.9, 3.4, -24.4), V(end.x - OX - sn * 2.8, end.y + 0.72, end.z - cs * 2.8), end];   // zuletzt gerade auf die Klappe zu
    curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const N = 320, prof = [[-0.95, 0.62], [-0.82, 0.14], [-0.4, -0.04], [0.4, -0.04], [0.82, 0.14], [0.95, 0.62]], pos = [], col = [], idx = [];
    const up = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), Sd = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), rims = [[], []];
    for (let i = 0; i <= N; i++) {
      const u = i / N; curve.getPointAt(u, P); curve.getTangentAt(u, T); Sd.crossVectors(up, T).normalize(); U.crossVectors(T, Sd).normalize();
      prof.forEach(([s, h], k) => { pos.push(P.x + Sd.x * s + U.x * h, P.y + Sd.y * s + U.y * h, P.z + Sd.z * s + U.z * h); const edge = k === 0 || k === 5; const stripe = (i % 8) < 2 ? 0.72 : 1; col.push(1.0, (edge ? 0.5 : 0.76) * stripe, edge ? 0.05 : 0.1); });
      for (const [r, s] of [[0, -0.97], [1, 0.97]]) rims[r].push(new THREE.Vector3(P.x + Sd.x * s + U.x * 0.66, P.y + Sd.y * s + U.y * 0.66, P.z + Sd.z * s + U.z * 0.66));
      if (i < N) for (let k = 0; k < prof.length - 1; k++) { const a = i * prof.length + k, b = a + 1, c = a + prof.length, d = c + 1; idx.push(a, c, b, b, c, d); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const chute = new THREE.Mesh(g, lam(0xffffff, { vertexColors: true, side: THREE.DoubleSide, emissive: 0x4a2c00, fog: false })); scene.add(chute);
    const rimM = lam(0xf07a16, { emissive: 0x55240a, fog: false });
    for (const r of rims) scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(r), 240, 0.11, 6), rimM));
    for (let i = 5; i < N; i += 9) { const p = rims[i % 2][i]; const gl = glow(0xffd27a, 0.45, 0.9); gl.position.copy(p); scene.add(gl); blink.push({ g: gl, ph: i * 0.37, base: 0.4 }); }
    for (let i = 0; i < 40; i++) { curve.getPointAt(1 - i / 400, P); if (P.y > 2.3) break; if (i % 2 === 0) CIRC.push([P.x - OX, P.z, 1.05]); }   // das niedrige Ende: dagegen stößt man
    // Stützen (nicht über dem Gleis, nicht im Weg)
    const wood = lam(0x7a4a2c);
    for (const u of [0.07, 0.17, 0.27, 0.37, 0.47, 0.57, 0.75, 0.84]) {
      curve.getPointAt(u, P); const x = P.x - OX, base = hillAt(x, P.z), h = P.y - base - 0.1; if (h < 1 || Math.abs(P.z + 50) < 4.5) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, h, 8), wood); m.position.set(P.x, base + h / 2, P.z); scene.add(m); CIRC.push([x, P.z, 0.35]);
    }
    // was die Rutsche herunterkommt: Päckchen und ab und zu ein Wichtel
    const cols = [0xc4262e, 0x2f6fb3, 0x2d8a5a, 0xc2587a];
    for (let i = 0; i < 5; i++) {
      let o;
      if (i === 0) { o = new THREE.Group(); const e = buildVillager({ coat: 0x2f9e66, hat: 0xc4262e, scarf: 0xffd25a, hair: 0x6a4a30 }); e.scale.setScalar(0.62); e.position.y = -0.18; const L = e.userData.parts; if (L.legL) { L.legL.rotation.x = L.legR.rotation.x = -1.45; } if (L.armL) { L.armL.rotation.x = L.armR.rotation.x = -2.8; } o.add(e); }
      else { o = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.62).translate(0, 0.3, 0), lam(cols[i - 1], { emissive: new THREE.Color(cols[i - 1]).multiplyScalar(0.3) }));
        for (const [w, d] of [[0.64, 0.12], [0.12, 0.64]]) o.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.57, d).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: 0xffe08a }))); }
      scene.add(o); sliders.push({ o, u: i / 5, v: 0.05 });
    }
  }

  // ---------- Startbahn in Tannenbaumform ----------
  // Teppich der Startbahn: Tannenzweige, die zur Spitze zeigen, heller Rand, Schneeverwehungen und Kufenspuren (24 Bildpunkte je Meter; ShapeGeometry legt die Bildlage in Metern ab)
  function runwayTexture() {
    const K = 32, W = 34 * K, H = 15 * K, c = document.createElement('canvas'), g = c.getContext('2d'), r = rand(77); c.width = W; c.height = H;
    const X = (u) => u * K, Y = (v) => H / 2 - v * K, path = () => { g.beginPath(); RUN_OUT.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](X(u), Y(v))); g.closePath(); };
    g.fillStyle = '#1f7a48'; g.fillRect(0, 0, W, H); g.lineCap = 'round';
    for (let i = 0; i < 5200; i++) { const u = r() * 34, v = (r() - 0.5) * 15, s = v < 0 ? -1 : 1, l = 0.25 + r() * 0.35; g.strokeStyle = ['rgba(22,92,56,.75)', 'rgba(52,150,92,.6)', 'rgba(34,122,74,.8)', 'rgba(98,184,128,.35)'][(r() * 4) | 0]; g.lineWidth = 2 + r() * 2.5; g.beginPath(); g.moveTo(X(u), Y(v)); g.lineTo(X(u - l * 0.8), Y(v + s * l)); g.stroke(); }
    path(); g.strokeStyle = 'rgba(12,58,34,.8)'; g.lineWidth = 26; g.stroke(); g.strokeStyle = '#f2ead2'; g.lineWidth = 11; g.setLineDash([26, 20]); g.stroke(); g.setLineDash([]);
    for (const off of [-0.55, 0.55]) { g.strokeStyle = 'rgba(214,226,246,.4)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, Y(off)); g.lineTo(X(26), Y(off * 0.8)); g.stroke(); }
    const dab = (u, v, R, a) => { const q = g.createRadialGradient(X(u), Y(v), 0, X(u), Y(v), R * K); q.addColorStop(0, `rgba(232,240,255,${a})`); q.addColorStop(0.6, `rgba(232,240,255,${a * 0.55})`); q.addColorStop(1, 'rgba(232,240,255,0)'); g.fillStyle = q; g.fillRect(X(u) - R * K, Y(v) - R * K, 2 * R * K, 2 * R * K); };
    RUN_OUT.forEach(([u0, v0], i) => { const [u1, v1] = RUN_OUT[(i + 1) % RUN_OUT.length], n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) * 1.6); for (let k = 0; k < n; k++) { const t = (k + r()) / n; dab(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, 0.35 + r() * 0.75, 0.5 + r() * 0.4); } });   // Schnee vom Rand
    for (let i = 0; i < 90; i++) dab(r() * 34, (r() - 0.5) * 13, 0.15 + r() * 0.7, 0.2 + r() * 0.35);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1 / 34, 1 / 15); t.offset.set(0, 0.5); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function buildRunway() {
    const outline = RUN_OUT, shape = new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v)));
    const base = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), lam(0xffffff, { map: runwayTexture(), emissive: 0x04140c, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    put(base, RUNWAY.x0, 0.03, RUNWAY.z);
    const dash = new THREE.MeshBasicMaterial({ color: 0xffd23a, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    for (let u = 1; u < 30; u += 2.7) put(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.34).rotateX(-Math.PI / 2), dash), RUNWAY.x0 + u, 0.045, RUNWAY.z);
    const dots = [];
    for (let i = 0; i < outline.length; i++) { const [u0, v0] = outline[i], [u1, v1] = outline[(i + 1) % outline.length], n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 1.15));
      for (let k = 0; k < n; k++) dots.push([u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n]); }
    const cols = [0xff5a4a, 0xffd25a, 0x5ad2ff, 0xff8ad8], per = cols.map((c, j) => dots.filter((_, i) => i % cols.length === j));
    const o = new THREE.Object3D();
    per.forEach((list, j) => {
      const mat = new THREE.MeshBasicMaterial({ color: cols[j] }), m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), mat, list.length);
      list.forEach(([u, v], i) => { o.position.set(OX + RUNWAY.x0 + u, 0.17, RUNWAY.z - v); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        if (i % 2 === 0) { const gl = glow(cols[j], 0.32, 0.9); gl.position.set(o.position.x, 0.2, o.position.z); scene.add(gl); blink.push({ g: gl, ph: j * 1.57, base: 0.3 }); } });
      m.frustumCulled = false; scene.add(m); blink.push({ m: mat, c: new THREE.Color(cols[j]), ph: j * 1.57 });
    });
  }

  function buildGift() {
    const g = get('np_biggift'); if (!g) return;
    put(g, GIFT.x, 0, GIFT.z, GIFT.ry); OBOX.push([GIFT.x, GIFT.z, 1.98, 1.72, GIFT.ry]);
  }

  // ---------- Tannenwälder und Schneehügel rundum ----------
  function firGeometry(seg) {
    const pos = [], nor = [], col = [];
    const add = (g, c) => { const n = g.toNonIndexed(), sh = n.attributes.color?.array; pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); for (let i = 0; i < n.attributes.position.count; i++) { const k = sh ? sh[i * 3] : 1; col.push(c.r * k, c.g * k, c.b * k); } };
    const dark = new THREE.Color(0x1d4f47), snow = new THREE.Color(0xdfe9ff);
    add(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 6).translate(0, 0.35, 0), new THREE.Color(0x4a3426));
    [[1.55, 1.9, 0.5], [1.2, 1.7, 1.55], [0.82, 1.5, 2.6]].forEach(([r, h, y], i) => { add(tierGeo(r, h, 7, seg).clone().translate(0, y + h / 2, 0), dark); add(tierSnow(r, h, 7, i, seg).clone().translate(0, y + h / 2, 0), snow); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
  }
  function buildForest() {
    const rail = []; { const p = {}; for (let s = 0; s < track.len; s += 2.5) { track.at(s, p); rail.push([p.x - OX, p.z]); } }
    const way = []; if (curve) for (let i = 0; i <= 90; i++) { const p = curve.getPointAt(i / 90); way.push([p.x - OX, p.y, p.z]); }
    const spots = [];
    const free = (x, z) => {
      if (x > -47 && x < 50 && z > -46 && z < 46) return false;            // Siedlung (dort stehen nur die einzeln gesetzten Tannen)
      if (x < -137 || (x > -30 && x < 20 && z > 36 && z < 60)) return false;   // Bergrücken, Bahnhof
      if (x > 40 && x < 100 && z > -18 && z < 6) return false;              // Abflugschneise
      if (Math.hypot(x - HILL.x, z - HILL.z) < 19) return false;
      if (rail.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 40)) return false;
      return !way.some(([a, y, b]) => (a - x) ** 2 + (b - z) ** 2 < 20 && y - hillAt(a, b) < 7);
    };
    for (let k = 0; k < 130 && spots.length < 640; k++) {                  // Gruppen
      const a = rnd() * 6.283, r = 50 + Math.pow(rnd(), 0.8) * 125, cx = Math.cos(a) * r * 1.1, cz = -8 + Math.sin(a) * r * 0.95;
      for (let i = 0; i < 7; i++) { const x = cx + (rnd() - 0.5) * 13, z = cz + (rnd() - 0.5) * 13; if (free(x, z)) spots.push([x, z, 0.8 + rnd() * 1.05]); }
    }
    for (let i = 0; i < 70; i++) { const a = rnd() * 6.283, r = 19 + rnd() * 20, x = HILL.x + Math.cos(a) * r, z = HILL.z + Math.sin(a) * r; if (free(x, z) && !(z > HILL.z + 8 && x > HILL.x - 14 && x < HILL.x + 24)) spots.push([x, z, 0.8 + rnd() * 0.7]); }
    // Korridor vom Bergrücken zur Siedlung: dort fährt man mit dem Schneemobil querfeldein. Dichte Gruppen werden ausgedünnt (es bleiben Lücken zum
    // Durchfahren), jede Tanne, die stehen bleibt, bekommt Kollision (Radius etwa der unteren Zweige)
    for (const sp of spots) if (nearTrack(sp[0], sp[1]) || nearSled(sp[0], sp[1]) < 2.8 + 1.1 * sp[2] || underLift(sp[0], sp[1], hillAt(sp[0], sp[1]) + 5 * sp[2]) || outside(sp[0], sp[1], sp[2])) sp.drop = true;   // Platz für die Pinguin-Eisbahn, die Hundeschlitten, den Korblift, Teiche und Iglus
    const lanes = [];
    for (const sp of spots) { const [x, z, s] = sp; if (sp.drop || !inCorridor(x, z)) continue;
      if (lanes.some(([a, b, t]) => Math.hypot(a - x, b - z) < 2.0 * (s + t))) { sp.drop = true; thinned++; continue; }
      lanes.push(sp); CIRC.push([x, z, 1.1 * s]); }
    corridor = lanes.length;
    // einzelne Tannen in den Ecken der Siedlung (mit Kollision)
    for (const [x, z, s] of [[-41, -2, 1.25], [-39.5, 4.5, 0.85], [-43, 8, 1.05], [-41, 37, 1.2], [-37, 40.5, 0.8], [42.5, 38, 1.15], [43.5, 30, 1.3], [-39, -39, 1.3], [-43.5, -17, 1.0], [44, -34, 1.2], [38, -40, 0.9], [29, -41, 1.1], [-31, -41, 0.95], [19, 39, 0.75], [-20, 38.5, 0.9],
      // Baumgruppen hinter den Häusern (abseits von Wegen, Husky-Runde und Startbahn)
      [-40.4, -4.7, 1.2], [36.3, -32.2, 1.08], [-31.9, -40.9, 0.9], [-24, 35.6, 0.95], [41.1, -25.7, 1.28], [-28.8, -37.2, 1.12], [-29.9, 24.9, 0.96], [25.2, 8.7, 1.25], [-30.6, 8.1, 1.37], [-16.9, 23.7, 0.8], [-30.4, -3.7, 1.13], [-25.2, -37.9, 1.09], [34.5, -29.1, 0.93], [-37.6, 19.8, 1.04], [-35.6, -7.6, 1.15], [-34.6, -3.8, 1.44], [-28.1, -5.3, 0.8], [42.1, -20.5, 0.94], [31.2, -31.6, 1.28], [-32.8, 19.1, 0.99], [-37.3, 14.9, 1.04], [-27.1, 32.6, 1.38], [20.4, -31.5, 0.99], [-41.2, 28, 0.89], [-36.7, 11.6, 0.92], [38.9, -18.2, 0.82], [29, 10.4, 0.92], [44.6, 16.7, 1.33], [41.4, -16.1, 1.1], [40.3, -37.6, 1.05], [-42.7, -20.8, 1.25], [35, -17.8, 1.44], [-33.1, -38.1, 1.42], [-25.2, 8.2, 0.78], [-33, 26.5, 0.76]]) { spots.push([x, z, s]); CIRC.push([x, z, 0.9 * s]); }
    const kept = spots.filter((sp) => !sp.drop).length;
    const mesh = new THREE.InstancedMesh(firGeometry(12), lam(0xffffff, { vertexColors: true, emissive: 0x07101c }), kept), o = new THREE.Object3D();
    let k = 0;   // Drehung und Wuchs immer ziehen, auch für ausgedünnte Tannen: der Rest des Waldes sieht aus wie zuvor
    spots.forEach(([x, z, s], i) => { o.position.set(OX + x, hillAt(x, z) - 0.15, z); o.rotation.y = rnd() * 6.283; o.scale.set(s, s * (0.9 + rnd() * 0.35), s); o.updateMatrix(); if (!spots[i].drop) mesh.setMatrixAt(k++, o.matrix); });
    mesh.frustumCulled = false; scene.add(nearForest(mesh, firGeometry(24), firGeometry(6)));
    trees = spots.filter((sp) => !sp.drop).map(([x, z, s]) => [x, z, s]);
    // sanfte Schneeberge in der Ferne (vor den dunklen Gipfeln)
    const hillM = lam(0x93a6da, { emissive: 0x101a3a, flatShading: true });
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + rnd() * 0.2, R = 235 + rnd() * 70, x = Math.cos(a) * R, z = Math.sin(a) * R; if (x < -140) continue;
      const g = new THREE.SphereGeometry(1, 14, 7, 0, 6.283, 0, Math.PI / 2); const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const n = 1 + 0.16 * Math.sin(P.getX(k) * 9 + i) * Math.cos(P.getZ(k) * 7); P.setXYZ(k, P.getX(k) * n, P.getY(k) * n, P.getZ(k) * n); }
      g.computeVertexNormals(); const m = new THREE.Mesh(g, hillM); m.scale.set(38 + rnd() * 35, 14 + rnd() * 20, 38 + rnd() * 35); put(m, x, -1, z, rnd() * 6); }
    return kept;
  }

  // ---------- Was man vom Schlitten aus sieht: zugefrorene Teiche, Spuren mit Eislichtern und Iglus rund um die Siedlung (nur im flachen Teil) ----------
  const PONDS = [[57, -31, 9], [84, -34, 9.5], [18, -61, 7], [-88, -27, 12], [-101, 24, 14]], IGLOOS = [[60, -43.5, 2.6], [30, -62, 0.4], [92.5, -25, -2.4]];
  const TRAILS = [[[47, -20], [51, -18.5], [58, -19.5], [65, -25], [66, -35], [61.5, -40.5]], [[-47, -8], [-62, -13], [-76, -11], [-95, -4], [-110, 3], [-126, 16], [-137, 33]]];   // hier stehen keine Tannen
  const RUTS = [{ at: TRAILS[0], side: 1.5 }, { at: [[START.x, START.z], ...GATES], side: 3.6, round: true }];   // Schlittenspuren mit Eislichtern: zu den Iglus und die Husky-Strecke von der Station durch alle Tore zurück (Lichter außerhalb der Fähnchen)
  const outside = (x, z, s) => PONDS.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 1.2 * s) || IGLOOS.some(([a, b]) => Math.hypot(a - x, b - z) < 5) || TRAILS.some((t) => t.some(([a, b], i) => i && (() => { const [c, d] = t[i - 1], u = clamp(((x - c) * (a - c) + (z - d) * (b - d)) / ((a - c) ** 2 + (b - d) ** 2), 0, 1); return Math.hypot(c + (a - c) * u - x, d + (b - d) * u - z) < 1.6 + s; })()));
  function buildOutskirts() {
    const r = rand(431), decal = (map, k = -4) => lam(0xffffff, { map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: k, polygonOffsetUnits: k });
    const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const ice = tex(512, 512, (g) => {   // Eis mit verwehtem Rand, Rissen und Schlittschuhbögen
      const edge = (a) => 214 + 16 * Math.sin(a * 3 + 1) + 12 * Math.sin(a * 5) + 6 * Math.sin(a * 11);
      const blob = (k) => { g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2, R = edge(a) * k; g[i ? 'lineTo' : 'moveTo'](256 + Math.cos(a) * R, 256 + Math.sin(a) * R); } g.closePath(); };
      g.filter = 'blur(7px)'; g.fillStyle = '#f3f7ff'; blob(1.08); g.fill(); g.filter = 'blur(4px)'; const q = g.createRadialGradient(256, 256, 20, 256, 256, 230); q.addColorStop(0, '#4f86bd'); q.addColorStop(0.7, '#6fa6d3'); q.addColorStop(1, '#b4d6ee'); g.fillStyle = q; blob(0.94); g.fill(); g.filter = 'none';
      blob(0.9); g.clip(); g.lineCap = 'round';
      for (let i = 0; i < 26; i++) { let x = r() * 512, y = r() * 512, a = r() * 6.3; g.strokeStyle = `rgba(235,247,255,${0.25 + r() * 0.35})`; g.lineWidth = 0.8 + r() * 1.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); } g.stroke(); }
      for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.4; g.beginPath(); g.arc(140 + r() * 230, 140 + r() * 230, 24 + r() * 60, r() * 6, r() * 6 + 4); g.stroke(); }
      for (let i = 0; i < 14; i++) { const x = r() * 512, y = r() * 512, R = 18 + r() * 40, w = g.createRadialGradient(x, y, 0, x, y, R); w.addColorStop(0, 'rgba(244,249,255,.75)'); w.addColorStop(1, 'rgba(244,249,255,0)'); g.fillStyle = w; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
    });
    for (const [x, z, R] of PONDS) put(new THREE.Mesh(new THREE.PlaneGeometry(R * 2.4, R * 2.4).rotateX(-Math.PI / 2), decal(ice)), x, dune(x, z) + 0.04, z, r() * 6);
    const spur = tex(64, 128, (g) => { g.fillStyle = 'rgba(120,146,202,.55)'; for (const x of [12, 40]) { g.fillRect(x, 0, 12, 128); } g.fillStyle = 'rgba(104,130,190,.4)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(26 + (i % 2) * 12, 14 + i * 25, 4, 6, 0, 0, 7); g.fill(); } }); spur.wrapT = THREE.RepeatWrapping;
    const lights = [];
    for (const { at, side, round = false } of RUTS) {
      const c = new THREE.CatmullRomCurve3(at.map(([x, z]) => new THREE.Vector3(x, 0, z)), round, 'centripetal'), len = c.getLength(), n = Math.ceil(len), pos = [], uv = [], idx = [], T = new THREE.Vector3(), P = new THREE.Vector3();
      for (let i = 0; i <= n; i++) { c.getPointAt(i / n, P); c.getTangentAt(i / n, T); for (const s of [-1, 1]) { pos.push(OX + P.x - T.z * s * 0.8, 0.035, P.z + T.x * s * 0.8); uv.push((s + 1) / 2, i / n * len / 3); } if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); if (i % 9 === 4) { let k = side * (i % 2 ? 1 : -1); if (Math.abs(P.z + T.x * k - 46) < 3) k = -k; lights.push([P.x - T.z * k, P.z + T.x * k]); }   // abwechselnd links und rechts, nicht aufs Gleis
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, decal(spur, -3)); m.material.side = THREE.DoubleSide; scene.add(m);
    }
    const lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 0.34, 8).translate(0, 0.17, 0), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), lights.length), o = new THREE.Object3D();   // Eislichter
    lights.forEach(([x, z], i) => { o.position.set(OX + x, 0, z); o.updateMatrix(); lamp.setMatrixAt(i, o.matrix); const g = glow(0xffc070, 0.55, 1.7); g.position.set(OX + x, 0.35, z); scene.add(g); }); lamp.frustumCulled = false; scene.add(lamp);
    const brick = tex(256, 128, (g) => { g.fillStyle = '#eef4ff'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#9fb4dc'; g.lineWidth = 3; for (let j = 0; j < 6; j++) { g.strokeRect(-4, j * 21.3, 264, 21.3); for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 32 + (j % 2) * 16, j * 21.3); g.lineTo(i * 32 + (j % 2) * 16, (j + 1) * 21.3); g.stroke(); } } });
    const wall = lam(0xffffff, { map: brick, emissive: 0x141c30 }), warm = new THREE.MeshBasicMaterial({ color: 0xffb45a });
    for (const [x, z, ry] of IGLOOS) {
      const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.92, 1), wall));
      const tun = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.5, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0, 2.6), wall); tun.material = wall.clone(); tun.material.side = THREE.DoubleSide; g.add(tun);
      const door = new THREE.Mesh(new THREE.CircleGeometry(0.72, 20, 0, Math.PI), warm); door.position.set(0, 0.02, 3.37); g.add(door); const gl = glow(0xffb45a, 0.8, 3.4); gl.position.set(0, 0.6, 3.6); g.add(gl); put(g, x, dune(x, z), z, ry);
    }
  }

  // ---------- Lichtergirlanden über dem Weg vom Bahnsteig ----------
  function buildGarlands() {
    const strings = [];
    for (const z of [16, 25, 34]) strings.push([[-3.4, 3.3, z], [3.4, 3.3, z], 0.55]);
    for (const x of [-3.4, 3.4]) for (const [a, b] of [[16, 25], [25, 34]]) strings.push([[x, 3.25, a], [x, 3.25, b], 0.7]);
    const cols = [0xff5a4a, 0xffd25a, 0x5ad2ff, 0x7dff8a], list = [], wire = new THREE.LineBasicMaterial({ color: 0x1c3a2a });
    for (const [a, b, sag] of strings) {
      const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(OX + a[0] + (b[0] - a[0]) * t, a[1] - Math.sin(Math.PI * t) * sag, a[2] + (b[2] - a[2]) * t)); }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire)); for (let i = 1; i < 16; i++) list.push(pts[i]);
    }
    const o = new THREE.Object3D();
    cols.forEach((c, j) => { const l = list.filter((_, i) => i % cols.length === j), mat = new THREE.MeshBasicMaterial({ color: c }), m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), mat, l.length);
      l.forEach((p, i) => { o.position.copy(p); o.position.y -= 0.08; o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (i % 3 === 0) { const gl = glow(c, 0.3, 0.55); gl.position.copy(o.position); scene.add(gl); blink.push({ g: gl, ph: j * 1.9, base: 0.28 }); } });
      m.frustumCulled = false; scene.add(m); blink.push({ m: mat, c: new THREE.Color(c), ph: j * 1.9 }); });
  }

  // ---------- Glasschiebetür am Eingang der Werkstatt: öffnet sich, sobald jemand darauf zugeht ----------
  const DOOR = { z: -13.72, half: 3.3, top: 3.05 }; const door = { k: 0, want: false, leaves: [], lamp: null };
  function doorGlass(side) {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { shift: { value: 0 } },
      vertexShader: 'varying vec2 vL; varying float vX; void main(){ vL = uv; vec4 w = modelMatrix*vec4(position,1.0); vX = w.x - ' + OX.toFixed(1) + '; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec2 vL; varying float vX;
        float flake(vec2 p, float r){ float d = length(p); if (d > r) return 0.0; float a = atan(p.y, p.x); float arm = abs(sin(a * 3.0)) * d; float tip = abs(sin(a * 3.0 + 0.0)) * d;
          return max(1.0 - smoothstep(0.006, 0.014, arm), (1.0 - smoothstep(0.006, 0.014, abs(d - r * 0.55))) * (1.0 - smoothstep(0.02, 0.05, tip))); }
        void main(){
          if (abs(vX) > 3.3) discard;                                   // in der Wandtasche verschwunden
          vec2 p = vec2(vL.x * 3.3, vL.y * 2.8);
          float frost = smoothstep(0.55, 0.0, p.y) * 0.4;
          float shine = smoothstep(0.94, 1.0, sin((p.x + p.y * 0.8) * 2.3)) * 0.1;
          float s = max(max(flake(p - vec2(1.65, 1.62), 0.42), flake(p - vec2(0.8, 0.95), 0.2)), flake(p - vec2(2.55, 2.15), 0.17));
          vec3 c = mix(vec3(0.72, 0.86, 1.0), vec3(1.0), max(s, frost));
          gl_FragColor = vec4(c, 0.17 + frost + shine + s * 0.6);
        }` });
  }
  function buildDoor() {
    const frame = lam(0x9b84d6, { emissive: 0x241a44 }), gold = lam(0xe8b13a, { emissive: 0x4a3206 });
    const bar = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); put(o, x, y, z); return o; };
    bar(6.9, 0.2, 0.34, frame, 0, DOOR.top + 0.1, DOOR.z); bar(6.9, 0.06, 0.4, gold, 0, DOOR.top + 0.23, DOOR.z);
    bar(6.6, 0.05, 0.16, gold, 0, 0.215, DOOR.z);                                       // Laufschiene
    for (const s of [-1, 1]) bar(0.16, DOOR.top - 0.15, 0.3, frame, s * 3.38, (DOOR.top + 0.15) / 2, DOOR.z);
    // festes Oberlicht im Bogen mit Sprossen
    const arch = (x) => 2.7 + 2.0 * Math.sqrt(Math.max(0, 1 - (x / 3.5) ** 2));
    const sh = new THREE.Shape(); sh.moveTo(-3.3, DOOR.top + 0.2); for (let i = 0; i <= 24; i++) { const x = -3.3 + 6.6 * i / 24; sh.lineTo(x, Math.max(DOOR.top + 0.2, arch(x) - 0.12)); } sh.lineTo(3.3, DOOR.top + 0.2);
    const top = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })); put(top, 0, 0, DOOR.z);
    for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) bar(0.07, arch(x) - DOOR.top - 0.3, 0.1, frame, x, (arch(x) + DOOR.top + 0.1) / 2, DOOR.z);
    const H = DOOR.top - 0.25;
    for (const s of [-1, 1]) {
      const mat = doorGlass(s), pane = new THREE.Mesh(new THREE.PlaneGeometry(3.3, H), mat); pane.renderOrder = 4;
      if (s > 0) { const uv = pane.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
      const z = DOOR.z + 0.04; put(pane, s * 1.65, 0.23 + H / 2, z);
      const stile = bar(0.11, H, 0.1, frame, s * 0.06, 0.23 + H / 2, z), handle = bar(0.07, 0.8, 0.2, gold, s * 0.24, 1.55, z);
      const rails = [bar(3.3, 0.13, 0.09, frame, s * 1.65, 0.3, z), bar(3.3, 0.13, 0.09, frame, s * 1.65, 0.23 + H - 0.07, z)];
      door.leaves.push({ s, pane, stile, handle, rails });
    }
    door.lamp = glow(0xff6a4a, 0.85, 0.7); door.lamp.position.set(OX, DOOR.top + 0.14, DOOR.z + 0.26); scene.add(door.lamp);
    paintDoor();
  }
  function paintDoor() {
    const k = door.k * door.k * (3 - 2 * door.k), off = k * 2.98;
    for (const L of door.leaves) {
      const inner = off, vis = 3.3 - inner;                      // sichtbarer Teil des Flügels: von der Mitte-Kante bis zum Pfosten
      L.pane.position.x = OX + L.s * (1.65 + off); L.stile.position.x = OX + L.s * (inner + 0.06); L.handle.position.x = OX + L.s * (inner + 0.24); L.handle.visible = vis > 0.34;
      for (const r of L.rails) { r.scale.x = vis / 3.3; r.position.x = OX + L.s * (inner + vis / 2); }
    }
  }
  // wer (lokale [x, z, Reichweite]) steht nah genug? Liefert true in dem Moment, in dem die Tür zu öffnen beginnt
  function updateDoor(dt, who) {
    const want = who.some(([x, z, reach = 3.8]) => Math.abs(x) < 4.6 && Math.abs(z - DOOR.z) < reach), opening = want && !door.want; door.want = want;
    const k = clamp(door.k + (want ? dt / 0.55 : -dt / 0.9), 0, 1);
    if (k !== door.k) { door.k = k; paintDoor(); }
    if (door.lamp) door.lamp.material.color.set(want ? 0x6aff8a : 0xff6a4a);
    return opening;
  }
  function doorCollide(q) {   // solange die Flügel nicht weit genug offen sind, kommt man nicht durch
    if (door.k > 0.6 || Math.abs(q.x) > 3.3 || Math.abs(q.z - DOOR.z) > 0.3) return;
    q.z = q.z > DOOR.z ? DOOR.z + 0.3 : DOOR.z - 0.3;
  }

  let firs = 0, corridor = 0, thinned = 0, trees = [];
  function build(workshop) {
    buildDome(); buildHill(); buildSlide(); lift.build(); buildOutskirts(); buildRunway(); buildGift(); firs = buildForest(); buildGarlands(); buildDoor();
    for (let i = 1; i <= 3; i++) { const g = workshop?.getObjectByName('ws_gear_' + i); if (g) gears.push({ g, v: [0.5, -0.8, 0.65][i - 1] }); }
  }

  const _t = new THREE.Vector3();
  function update(t, dt) {
    lift.update(t, dt);
    for (const b of blink) { const k = 0.5 + 0.5 * Math.sin(t * 2.4 + b.ph); if (b.g) b.g.material.opacity = b.base * (0.45 + 0.8 * k); else b.m.color.copy(b.c).multiplyScalar(0.8 + 0.8 * k); }
    for (const g of gears) g.g.rotation.z += g.v * dt;
    if (dish) dish.rotation.y = Math.sin(t * 0.22) * 0.55;
    if (tipGlow) tipGlow.material.opacity = Math.sin(t * 3.2) > 0.2 ? 0.95 : 0.15;
    if (curve) for (const s of sliders) {
      curve.getTangentAt(clamp(s.u, 0.001, 0.999), _t);
      s.v = clamp(s.v + (-_t.y * 0.16 - (s.v - 0.045) * 0.5) * dt, 0.025, 0.11); s.u += s.v * dt;
      if (s.u >= 1) { s.u -= 1; s.v = 0.045; }
      curve.getPointAt(clamp(s.u, 0, 1), s.o.position); s.o.position.y += 0.08; s.o.rotation.y = Math.atan2(_t.x, _t.z);
      s.o.scale.setScalar(Math.min(1, s.u * 40, (1 - s.u) * 40) + 0.001);
    }
  }
  const showSliders = (v) => { for (const s of sliders) s.o.visible = v; };
  return { build, update, showSliders, lift, sliders, updateDoor, doorCollide, slideCurve: () => curve, info: () => ({ door: { k: door.k, want: door.want, z: DOOR.z }, dome: DOME, firs, corridor, thinned, sliders: sliders.map((s) => s.u), gears: gears.length, house: !!slide, runway: RUNWAY }), trees: () => trees };
}
