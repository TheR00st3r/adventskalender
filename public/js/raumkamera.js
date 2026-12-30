// Kamera hinter dem Wichtel in Räumen (thirdperson.js benutzt sie, sobald tpState() einen Raumkasten `box` mitgibt).
// 1. Raumkarte: Der Raum wird beim Betreten einmal in kleine Würfel geteilt, jeder ist frei oder belegt (Wand, Balken, Regal, Theke ...). Das läuft in Häppchen über mehrere Bilder.
// 2. Platzwahl: Aus vielen Plätzen rund um die Figur gewinnt der mit freier Linse, freier Sicht, genug Abstand und wenig Abweichung von der Blickrichtung.
// 3. Auflösen: Steht trotzdem etwas dazwischen (Möbel, Personen), wird es vor der Figur punktweise ausgeblendet. Nur im Inneren des Raums: Wände, Boden und Decke bleiben immer ganz.
import * as THREE from 'three';

const SOLID = 1, TIGHT = 2, NEAR = 4, R_TIGHT = 0.17, R_NEAR = 0.27;   // belegt; näher als 17 cm (dort stünde die Linse in der Wand); näher als 27 cm
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), YAWS = [0, 0.2, -0.2, 0.42, -0.42, 0.66, -0.66, 0.92, -0.92, 1.2, -1.2, 1.5, -1.5], LIFT = [0, 0.22, 0.45, 0.7, -0.18], YAWS2 = [...YAWS, 1.85, -1.85, 2.2, -2.2], LIFT2 = [1, 1.25];
const BODY = [[0, 1.32], [-0.13, 1.1], [0.13, 1.1], [0, 0.85], [-0.12, 0.55], [0.12, 0.55], [0, 0.25]];   // Punkte der Figur (quer, hoch), die man sehen soll

const usable = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; return m && m.visible !== false && !m.isShaderMaterial && !(m.transparent && (m.opacity < 0.5 || !m.depthWrite || m.blending !== THREE.NormalBlending)); };
const _b = new THREE.Box3(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Vector3();

function* build(K, root, skip) {   // Dreiecke in Würfel eintragen
  const { x0, y0, z0, nx, ny, nz, c } = K, A = new Uint8Array(nx * ny * nz), box = K.world, mats = new Set(), kinds = new Map(), folk = []; let count = 0;
  root.updateWorldMatrix(true, true);
  const inv = K.frame ? K.frame.matrixWorld.clone().invert() : null, list = [];
  const walk = (o, person) => {
    if (!o.visible || skip(o)) return; if (o.userData.parts && !person) { folk.push(o); person = true; }
    if (o.isMesh && o.geometry?.attributes.position && usable(o)) {
      if (o.isSkinnedMesh) { if (!person) folk.push(o); list.push([o, null, true]); }
      else if (o.isInstancedMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m); _m.premultiply(o.matrixWorld); if (_b.copy(o.geometry.boundingBox).applyMatrix4(_m).intersectsBox(box)) list.push([o, _m.clone(), person]); } }
      else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (_b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(box)) list.push([o, o.matrixWorld.clone(), person]); }
    }
    for (const k of o.children) walk(k, person);
  };
  walk(root, false); for (const o of K.extra || []) { o.updateWorldMatrix(true, true); walk(o, false); }
  yield;
  let V = new Float32Array(3000);
  for (const [o, mat, person] of list) {
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {   // ein Muster je Material und Bauart, damit der Shader zum Auflösen im Hintergrund entstehen kann
      const g = o.geometry.attributes, key = [m.uuid, o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0, o.isSkinnedMesh ? 1 : 0, o.receiveShadow ? 1 : 0, Object.keys(g).sort().join(), o.geometry.morphAttributes.position?.length || 0].join('|'); mats.add(m); if (!kinds.has(key)) kinds.set(key, [o, m]);
    }
    if (person || !mat || o.userData.noCam) continue; if (inv) mat.premultiply(inv);
    const a = o.geometry.attributes.position, ix = o.geometry.index?.array, N = a.count, E = mat.elements, rg = o.geometry.drawRange, n = Math.min(ix ? ix.length : N, rg.start + rg.count);
    if (V.length < N * 3) V = new Float32Array(N * 3);
    const F = !a.isInterleavedBufferAttribute && !a.normalized ? a.array : null, st = a.itemSize;
    for (let i = 0; i < N; i++) { const x = F ? F[i * st] : a.getX(i), y = F ? F[i * st + 1] : a.getY(i), z = F ? F[i * st + 2] : a.getZ(i); V[i * 3] = (E[0] * x + E[4] * y + E[8] * z + E[12] - x0) / c; V[i * 3 + 1] = (E[1] * x + E[5] * y + E[9] * z + E[13] - y0) / c; V[i * 3 + 2] = (E[2] * x + E[6] * y + E[10] * z + E[14] - z0) / c; }
    for (let i = rg.start; i + 2 < n; i += 3) {
      const p = (ix ? ix[i] : i) * 3, q = (ix ? ix[i + 1] : i + 1) * 3, r = (ix ? ix[i + 2] : i + 2) * 3, px = V[p], py = V[p + 1], pz = V[p + 2], ux = V[q] - px, uy = V[q + 1] - py, uz = V[q + 2] - pz, wx = V[r] - px, wy = V[r + 1] - py, wz = V[r + 2] - pz;
      if ((++count & 4095) === 0) yield;
      if (Math.max(px, px + ux, px + wx) < 0 || Math.min(px, px + ux, px + wx) > nx || Math.max(py, py + uy, py + wy) < 0 || Math.min(py, py + uy, py + wy) > ny || Math.max(pz, pz + uz, pz + wz) < 0 || Math.min(pz, pz + uz, pz + wz) > nz) continue;
      const L = Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz), Math.hypot(ux - wx, uy - wy, uz - wz)), s = clamp(Math.ceil(L / 0.7), 1, 500);
      for (let g = 0; g <= s; g++) for (let h = 0; h <= s - g; h++) { const e = g / s, f = h / s, X = Math.floor(px + ux * e + wx * f), Y = Math.floor(py + uy * e + wy * f), Z = Math.floor(pz + uz * e + wz * f); if (X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz) A[X + nx * (Y + ny * Z)] = SOLID; }
    }
  }
  yield;
  const off = []; const R = Math.ceil(R_NEAR / c); for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) { const d = Math.hypot(x, y, z) * c; if (d <= R_NEAR && d > 0) off.push([x, y, z, NEAR | (d <= R_TIGHT ? TIGHT : 0)]); }
  for (let Z = 0; Z < nz; Z++) { if (Z % 3 === 0) yield; for (let Y = 0; Y < ny; Y++) for (let X = 0; X < nx; X++) { const i = X + nx * (Y + ny * Z); if (!(A[i] & SOLID)) continue; A[i] |= TIGHT | NEAR; for (const [x, y, z, f] of off) { const a = X + x, b = Y + y, d = Z + z; if (a >= 0 && b >= 0 && d >= 0 && a < nx && b < ny && d < nz) A[a + nx * (b + ny * d)] |= f; } } }
  K.A = A; K.mats = [...mats]; K.kinds = kinds; K.folk = folk; K.count = count; K.solo = list.map((l) => l[0]).filter((o) => !o.isInstancedMesh && !o.isSkinnedMesh);   // solo: buendel.js zeichnet sie ab dann einzeln, sonst löste sich nur die Vorlage auf
}

// ---------- Auflösen: gemeinsame Werte für alle Materialien des Raums ----------
const uCutC = { value: new THREE.Vector4(0, 0, -1, 0) }, uCutM = { value: new THREE.Matrix4() }, uCutH = { value: new THREE.Vector3() }, done = new WeakSet(), GAP = 0.34, CW = 0.46, CH = 0.92;
const CUT = `{ float L = length(uCutC.xyz), t = dot(vCutV, uCutC.xyz) / (L * L);
  if (uCutC.w > 0.01 && t > 0.0 && t < 1.0 - ${GAP.toFixed(2)} / L) { vec3 q = vCutV / t - uCutC.xyz; float e = length(vec2(q.x / ${CW.toFixed(2)}, length(q.yz) / ${CH.toFixed(2)}));
    if (e < 1.0 && all(lessThan(abs((uCutM * vec4(vCutV, 1.0)).xyz), uCutH)) && uCutC.w * (1.0 - smoothstep(0.7, 1.0, e)) > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard; } }`;
function soften(m) {
  if (!m || done.has(m) || m.isShaderMaterial || m.isSpriteMaterial || m.isPointsMaterial) return; done.add(m); const own = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { own.call(m, sh, r); if (!sh.vertexShader.includes('#include <project_vertex>')) return; Object.assign(sh.uniforms, { uCutC, uCutM, uCutH });
    sh.vertexShader = 'varying vec3 vCutV;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCutV = mvPosition.xyz;');
    sh.fragmentShader = 'uniform vec4 uCutC; uniform mat4 uCutM; uniform vec3 uCutH; varying vec3 vCutV;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n' + CUT); };
  m.customProgramCacheKey = () => key + '|luft'; m.needsUpdate = true;
}

function samples(kinds) {   // Musterobjekte mit schon geänderten Kopien der Materialien; three findet deren Programme danach im Zwischenspeicher
  const g = new THREE.Group(), copies = new Map();
  for (const [o, m] of kinds.values()) {
    if (!m || done.has(m) || m.isShaderMaterial) continue; let c = copies.get(m); if (!c) { c = m.clone(); soften(c); copies.set(m, c); }
    let x; if (o.isInstancedMesh) { x = new THREE.InstancedMesh(o.geometry, c, 1); if (o.instanceColor) x.setColorAt(0, new THREE.Color(1, 1, 1)); } else if (o.isSkinnedMesh) { x = new THREE.SkinnedMesh(o.geometry, c); x.bind(o.skeleton, o.bindMatrix); } else x = new THREE.Mesh(o.geometry, c);
    x.receiveShadow = o.receiveShadow; x.castShadow = o.castShadow; g.add(x);
  }
  return g;
}

/** Kasten und Ausschnitt für einen einfachen Rechteckraum um den Ursprung (halbe Maße bis zur Wand, Deckenhöhe) */
export const roomBox = (id, hx, hz, h = 2.72) => ({ box: { id, min: [-hx - 0.2, -0.15, -hz - 0.2], max: [hx + 0.2, h + 0.4, hz + 0.2] }, cut: { x: 0, y: h / 2 + 0.03, z: 0, hx: hx - 0.11, hy: h / 2 - 0.07, hz: hz - 0.11 } });

/** Dasselbe für ein gedrehtes Haus in der Dorfszene. r und cut in Hausmaßen [x0, x1, y0, y1, z0, z1] ab (x, y, z); root: nur dieser Teil der Szene wird vermessen (dazu folk: Personen, die daneben in der Szene hängen); stamp: ändert er sich, wird neu vermessen */
export function houseBox({ id, root, stamp, x, y, z, rot, r, cut, k = 1, folk }) {
  const c = Math.cos(rot), s = Math.sin(rot), W = (a, b) => [x + (a * c + b * s) * k, z + (b * c - a * s) * k], P = [W(r[0], r[4]), W(r[0], r[5]), W(r[1], r[4]), W(r[1], r[5])], X = P.map((p) => p[0]), Z = P.map((p) => p[1]), m = W((cut[0] + cut[1]) / 2, (cut[4] + cut[5]) / 2);
  return { box: { id, root, stamp, folk, min: [Math.min(...X), y + r[2] * k, Math.min(...Z)], max: [Math.max(...X), y + r[3] * k, Math.max(...Z)] }, cut: { x: m[0], y: y + (cut[2] + cut[3]) / 2 * k, z: m[1], hx: (cut[1] - cut[0]) / 2 * k, hy: (cut[3] - cut[2]) / 2 * k, hz: (cut[5] - cut[4]) / 2 * k, cos: c, sin: s } };
}

export function createRoomCam(skip, warm) {
  const maps = new Map(), folkAt = []; let K = null, job = null, jobK = null, nextCheck = 0, folkT = 0;
  const ms = { build: 0, pick: 0, max: 0 };
  /** Karte zum Raum holen; null, solange sie noch entsteht. b: { id, min: [x, y, z], max, frame? } */
  function room(root, b, now, budget = 3) {
    let k = maps.get(b.id);
    if (!k || (b.stamp !== undefined && b.stamp !== k.stamp && job === null)) {
      const w = b.max.map((v, i) => v - b.min[i]), c = Math.max(0.09, Math.cbrt(w[0] * w[1] * w[2] / 9e5)), n = { x0: b.min[0], y0: b.min[1], z0: b.min[2], nx: Math.ceil(w[0] / c), ny: Math.ceil(w[1] / c), nz: Math.ceil(w[2] / c), c, frame: b.frame || null, stamp: b.stamp, extra: b.folk, A: null, old: k?.A ? k : null };
      n.world = new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)); if (b.frame) n.world.applyMatrix4(b.frame.matrixWorld);
      maps.set(b.id, (k = n)); job = null;
    }
    if (!k.A && !k.job) k.job = build(k, root, skip);
    if (k.job) { const t0 = performance.now(); while (performance.now() - t0 < budget) if (k.job.next().done) { k.job = null; k.old = null; const g = samples(k.kinds), ok = () => { k.todo = k.mats.filter((m) => !done.has(m)); }; k.kinds = null; k.g = g; if (g.children.length && warm) warm(g).then(ok, ok); else ok(); break; } ms.build += performance.now() - t0; }
    if (k.todo) { for (let i = 0; i < 12 && k.todo.length; i++) soften(k.todo.pop()); if (!k.todo.length) { k.todo = null; for (const o of k.solo) o.userData.solo = true; } }   // nach und nach, sonst ruckelt es
    K = k.A ? k : k.old; return K;
  }
  const at = (x, y, z) => { const X = Math.floor((x - K.x0) / K.c), Y = Math.floor((y - K.y0) / K.c), Z = Math.floor((z - K.z0) / K.c); return X < 0 || Y < 0 || Z < 0 || X >= K.nx || Y >= K.ny || Z >= K.nz ? 0 : K.A[X + K.nx * (Y + K.ny * Z)]; };
  function people(now) {   // Personen und Tiere: Zylinder, alle halbe Sekunde neu
    if (now < folkT) return; folkT = now + 500; folkAt.length = 0;
    for (const o of K.folk) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; } if (!v) continue; _b.setFromObject(o); if (_b.isEmpty()) continue; _b.getCenter(_v); _b.getSize(_q); if (_q.x > 2.5 || _q.z > 2.5) continue; const w = _b.max.y; if (K.frame) K.frame.worldToLocal(_v); folkAt.push([_v.x, _v.z, clamp(Math.min(_q.x, _q.z) * 0.42, 0.1, 0.35), _v.y - (w - _b.min.y) / 2, _v.y + (w - _b.min.y) / 2]); }
  }
  const inFolk = (x, y, z, m) => { for (const f of folkAt) if (y > f[3] - m && y < f[4] + m && (x - f[0]) ** 2 + (z - f[1]) ** 2 < (f[2] + m) ** 2) return true; return false; };
  // Sichtlinie: 0 frei, 1 Möbel oder Person dazwischen (lässt sich auflösen), 2 Wand, Decke oder Balken dazwischen
  function line(s, ax, ay, az, bx, by, bz, end) { const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz), n = Math.ceil((L - end) / (K.c * 0.8)); let r = 0; for (let i = 1; i < n; i++) { const t = i * K.c * 0.8 / L, x = ax + dx * t, y = ay + dy * t, z = az + dz * t; if (at(x, y, z) & SOLID) { if (!cuttable(s, x, y, z)) return 2; r = 1; } else if (!r && inFolk(x, y, z, 0)) r = 1; } return r; }
  const cuttable = (s, x, y, z) => { const c = s.cut; if (!c) return false; const dx = x - c.x, dz = z - c.z, a = c.cos ?? 1, b = c.sin ?? 0; return Math.abs(dx * a - dz * b) < c.hx && Math.abs(dx * b + dz * a) < c.hz && Math.abs(y - c.y) < c.hy; };
  /** Wie viel der Figur (Fußpunkt x, y, z) ist von c aus verdeckt? [durch Möbel, durch Wände], je 0..1 */
  function hidden(s, cx, cy, cz, x, y, z) { let a = 0, b = 0; const L = Math.hypot(x - cx, z - cz) || 1, rx = (z - cz) / L, rz = -(x - cx) / L; for (const [u, h] of BODY) { const r = line(s, cx, cy, cz, x + rx * u, y + h, z + rz * u, 0.3); if (r === 2) b++; else if (r) a++; } return [a / BODY.length, b / BODY.length]; }
  const free = (s, x, y, z, bit) => !(at(x, y, z) & bit) && s.room(x, y, z) && !inFolk(x, y, z, bit === NEAR ? 0.28 : 0.15);
  function lens(yaw, el, cx, cy, cz) {   // ragt etwas groß ins Bild? Strahlen durch das Bild, 0,75 m weit (Personen 1,3 m)
    let n = 0; const sy = Math.sin(yaw), c = Math.cos(yaw), se = Math.sin(el), ce = Math.cos(el);
    for (const u of [-0.95, -0.45, 0, 0.45, 0.95]) for (const v of [-0.55, 0, 0.55]) { const fx = -sy * ce, fy = -se, fz = -c * ce, l = Math.hypot(1, u, v), dx = (fx + c * u - sy * se * v) / l, dy = (fy + ce * v) / l, dz = (fz - sy * u - c * se * v) / l; for (let q = 0.2; q < 0.75; q += 0.09) if (at(cx + dx * q, cy + dy * q, cz + dz * q) & SOLID) { n += q < 0.45 ? 1 : 0.5; break; } if (folkAt.length) for (let q = 0.2; q < 1.3; q += 0.18) if (inFolk(cx + dx * q, cy + dy * q, cz + dz * q, 0.06)) { n += q < 0.7 ? 1.2 : 0.7; break; } }
    return n / 15;
  }
  // führt der Schwenk von hier zum neuen Platz eng an der Wand vorbei? Dann lohnt er sich nur, wenn der Platz deutlich besser ist
  function swing(s, T, yaw, a, E, from) { const n = Math.floor(Math.abs(a - from) / 0.25); let g = 1; for (let i = 1; i <= n; i++) { const Y = yaw + from + (a - from) * i / (n + 1); g = Math.min(g, wall(s, T, Math.sin(Y) * Math.cos(E), Math.sin(E), Math.cos(Y) * Math.cos(E), 1)); if (g < 0.35) break; } return (1 - g) * 0.45; }
  /** Besten Platz suchen. T: Kopfhöhe der Figur, foot: Boden unter ihr, yaw/el: gewünschte Richtung, want: Wunschabstand, last: bisheriger Platz { a, e } */
  function pick(s, T, foot, yaw, el, want, last, now) {
    const t0 = performance.now(); people(now); let best = null;
    const look = (LIFT, YAWS) => { for (const e of LIFT) { const E = clamp(el + e, 0.02, 1.25); if (e > 0 && E - el < e * 0.5) continue;
      for (const a of YAWS) {
        const Y = yaw + a, dx = Math.sin(Y) * Math.cos(E), dy = Math.sin(E), dz = Math.cos(Y) * Math.cos(E); let d1 = 0, d2 = 0, gap = false;
        for (let q = 0.75; q <= want + 0.01; q += 0.125) if (free(s, T.x + dx * q, T.y + dy * q, T.z + dz * q, NEAR)) { if (!gap) d1 = q; d2 = q; } else if (d1) gap = true;
        for (const d of d1 === d2 ? [d1] : [d1, d2]) { if (!d) continue;
          const base = 1.35 * Math.min(1, d / 2.1) - Math.abs(a) * 0.3 - a * a * 0.12 - Math.abs(e) * 0.4 + (last && Math.abs(a - last.a) < 0.05 && Math.abs(e - last.e) < 0.05 ? 0.2 : 0) - (last ? Math.min(1, Math.abs(a - last.phi)) * 0.12 : 0); if (best && base <= best.v) continue;
          const x = T.x + dx * d, y = T.y + dy * d, z = T.z + dz * d, [soft, hard] = hidden(s, x, y, z, T.x, foot, T.z), v = base - soft * 0.4 - hard * 2.2 - lens(Y, E, x, y, z) * 0.9 - (last ? swing(s, T, yaw, a, E, last.phi) : 0);
          if (!best || v > best.v) best = { v, a, e, d, soft, hard };
        } } } };
    look(LIFT, YAWS); if (!best || best.v < 0) look(LIFT2, YAWS2);   // Raumecke: steil von oben oder weiter von der Seite
    const t = performance.now() - t0; ms.pick += (t - ms.pick) * 0.1; ms.max = Math.max(ms.max, t); return best && best.v > -0.6 ? best : null;
  }
  /** Größter Abstand bis d, an dem die Linse frei steht (0 = nirgends). */
  function limit(s, T, dx, dy, dz, d, bit) { for (let q = d; q > 0.3; q -= 0.04) if (free(s, T.x + dx * q, T.y + dy * q, T.z + dz * q, bit)) return q; return 0; }
  /** Bis wohin (höchstens d) reicht der Weg nach hinten, ohne in Wand, Decke oder aus dem Raum zu geraten? Möbel zählen nicht: durch sie gleitet die Kamera beim Schwenken kurz hindurch, statt nach vorn zu springen. */
  const inner = (s, x, y, z) => { const c = s.cut, dx = x - c.x, dz = z - c.z, a = c.cos ?? 1, b = c.sin ?? 0; return Math.abs(dx * a - dz * b) < c.hx - 0.08 && Math.abs(dx * b + dz * a) < c.hz - 0.08 && Math.abs(y - c.y) < c.hy - 0.05; };
  function wall(s, T, dx, dy, dz, d) { if (!s.cut) return limit(s, T, dx, dy, dz, d, TIGHT); let g = 0; for (let q = 0.3; ; q = Math.min(d, q + 0.05)) { const x = T.x + dx * q, y = T.y + dy * q, z = T.z + dz * q; if (!s.room(x, y, z) || (at(x, y, z) & TIGHT && !inner(s, x, y, z))) return g; g = q; if (q >= d) return d; } }
  function cut(s, camera, mid, k) {   // Werte für den Ausschnitt vor der Figur; mid: Körpermitte in Weltkoordinaten
    uCutC.value.w = k; if (!(k > 0.01) || !s.cut) { uCutC.value.w = 0; return; } _v.copy(mid).applyMatrix4(camera.matrixWorldInverse); uCutC.value.set(_v.x, _v.y, _v.z, k);
    const c = s.cut; _m.makeRotationY(Math.atan2(c.sin ?? 0, c.cos ?? 1)); _m.setPosition(c.x, c.y, c.z); if (K?.frame) _m.premultiply(K.frame.matrixWorld); uCutM.value.copy(_m).invert().multiply(camera.matrixWorld); uCutH.value.set(c.hx, c.hy, c.hz);
  }
  const off = () => { uCutC.value.w = 0; }, clear = (s, x, y, z) => !(at(x, y, z) & TIGHT);
  const cutAt = (p, inverse) => { const C = uCutC.value; if (C.w < 0.5) return false; const v = _v.copy(p).applyMatrix4(inverse), L2 = C.x * C.x + C.y * C.y + C.z * C.z, t = (v.x * C.x + v.y * C.y + v.z * C.z) / L2; if (t <= 0 || t >= 1 - GAP / Math.sqrt(L2)) return false; const x = v.x / t - C.x, y = v.y / t - C.y, z = v.z / t - C.z; if (Math.hypot(x / CW, Math.hypot(y, z) / CH) > 0.85) return false; _q.copy(v).applyMatrix4(uCutM.value); return Math.abs(_q.x) < uCutH.value.x && Math.abs(_q.y) < uCutH.value.y && Math.abs(_q.z) < uCutH.value.z; };   // wie im Shader (für Messungen)
  return { off, clear, room, pick, limit, wall, hidden, cut, cutAt, NEAR, TIGHT, info: () => ({ ready: !!K?.A, cells: K?.A?.length || 0, cell: K?.c, tris: K?.count, folk: folkAt.length, soft: K ? K.mats?.filter((m) => done.has(m)).length + '/' + K.mats?.length : '', ms }) };
}
