// Laternenumzug: Ab und zu (oder per Knopf am Laternenständer) ziehen Dorfbewohner samt Kindern mit Laternen singend in einer Reihe über die Wege
// zur Krippe (solange die noch zu ist: zum Weihnachtsmarkt), bleiben kurz stehen und ziehen wieder heim. Man kann selbst eine Laterne nehmen,
// mitlaufen und mitsingen. Alle Figuren, Laternen und Lichtflecken sind Instanzen (rund ein Dutzend Zeichenaufrufe). Eigener Zufall (Math.random).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildVillager } from './characters.js';
import { hasModel } from './models.js';
import { mergeStatic, softSnow, boxGeo } from './geom.js';
import { LANTERN_SONG, songLines } from './songs.js';

const GAP = 1.15, SPEED = 1.05, STAY = 28, CELL = 0.5, HALF = 34;
// Reihenfolge = Platz im Zug: Mantel, Mütze, Schal, Haar, Größe, Bart, Laternenfarbe
const FOLK = [
  ['Frau Lichtblick', 0x8e1d2c, 0xe5484d, 0xf3ead6, 0x5a3a22, 1.0, 0, 0xffb23c], ['Mia', 0x2f6fb3, 0xffc83d, 0xe5484d, 0xc9a45a, 0.7, 0, 0xff5a4a],
  ['Paul', 0x2f9e66, 0xe5484d, 0xffc83d, 0x6a4a30, 0.74, 0, 0x7ad8ff], ['Herr Docht', 0x3a3f6e, 0x2f6e4c, 0xd98b2b, 0x4a3220, 1.04, 1, 0xffd35a],
  ['Lotte', 0xc2587a, 0x4a8bff, 0xffffff, 0x3a2a20, 0.66, 0, 0xa0ff8a], ['Frau Wachsmann', 0x6a4a8e, 0x3fbf7f, 0xf3ead6, 0x8a5a30, 0.97, 0, 0xff8ac8],
  ['Ben', 0xd98b2b, 0x2f6fb3, 0x2f9e66, 0x6a4a30, 0.72, 0, 0xffa040], ['Opa Kerzl', 0x7a5230, 0x8e1d2c, 0x2f5fb3, 0xd8d4cc, 1.02, 1, 0xffc860],
];
const LINES = ['Ich geh mit meiner Laterne … 🏮', 'Pass gut auf dein Licht auf!', 'Schau, wie schön das leuchtet!', 'Sing doch mit!', 'Meine Laterne habe ich selbst gebastelt.', 'Gleich sind wir da.'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createLantern(env) {
  const { scene, camera, player, things, onPath, solidAt, lamps, trees, houses, heightAt, glowTex, say, hearts, puff, audio, onThing, onFoot, canAuto, cribOpen, crib, cribWay, market, block } = env;
  const N = FOLK.length, lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o }), hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const lampNear = (x, z, d) => lamps.some((l) => Math.hypot(l.x - x, l.z - z) < d);

  // ---------- Treffpunkt: Laternenständer neben dem inneren Ringweg, ein gutes Stück vom Weg zur Krippe entfernt ----------
  const want = Math.atan2((crib || market).z, (crib || market).x) + 2.1;
  let spot = null;
  { let bs = 1e9; for (let r = 10.4; r <= 12.6; r += 0.4) for (let a = 0; a < 6.283; a += 0.04) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r, s = Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))) * 3 + r - 10.4;
    if (s >= bs || onPath(x, z, 0.5) || lampNear(x, z, 1.5) || [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([dx, dz]) => solidAt(x + dx, z + dz))) continue;
    if (things.some((t) => t.r < 4 && t.x < 1e4 && Math.hypot(t.x - x, t.z - z) < 3.2) || houses.some((h) => Math.hypot(h.x - x, h.z - z) < 4.2) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 0.9)) continue;
    bs = s; spot = { x, z, a };
  } }
  spot ||= { x: Math.cos(want) * 10.6, z: Math.sin(want) * 10.6, a: want };
  const stand = new THREE.Group(); stand.position.set(spot.x, heightAt(spot.x, spot.z), spot.z); stand.rotation.y = Math.atan2(-spot.x, -spot.z); scene.add(stand);
  {
    const wood = lam(0x4a2f1c), snow = softSnow(lam(0xf6f9ff)), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); stand.add(m); return m; };
    const box = (w, h, d, mat, x, y, z) => add(boxGeo(w, h, d, mat), mat, x, y, z);
    for (const x of [-0.72, 0.72]) { box(0.09, 1.85, 0.09, wood, x, 0.92, 0); box(0.14, 0.06, 0.14, snow, x, 1.88, 0); add(new THREE.SphereGeometry(0.22, 10, 8), snow, x, 0, 0).scale.y = 0.4; }
    box(1.62, 0.07, 0.07, wood, 0, 1.72, 0);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = '#1d2f63'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#ffd25a'; g.lineWidth = 7; g.strokeRect(6, 6, 500, 116); g.fillStyle = '#ffeec2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 50px Georgia, serif'; g.fillText('Laternenumzug', 256, 66);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    box(1.3, 0.35, 0.04, wood, 0, 2.02, -0.02); add(new THREE.PlaneGeometry(1.24, 0.31), new THREE.MeshBasicMaterial({ map: tex }), 0, 2.02, 0.005); box(1.34, 0.05, 0.1, snow, 0, 2.22, -0.01);
    [0xff5a4a, 0xffd35a, 0x7ad8ff, 0xa0ff8a].forEach((c, i) => { const x = -0.48 + i * 0.32; box(0.008, 0.16, 0.008, wood, x, 1.62, 0); add(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshBasicMaterial({ color: hot(c, 0.9) }), x, 1.43, 0).scale.y = 1.15; box(0.09, 0.025, 0.09, wood, x, 1.545, 0); box(0.07, 0.025, 0.07, wood, x, 1.315, 0); });
    mergeStatic(stand);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc468, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(2.4, 1.2, 1); s.position.set(0, 1.45, 0.15); stand.add(s);
  }
  block(spot.x, spot.z, 0.55);
  const front = { x: spot.x - Math.cos(spot.a) * 1.1, z: spot.z - Math.sin(spot.a) * 1.1 };

  // ---------- Figuren: ein Dorfbewohner als Vorlage, je Körperteil eine Instanz-Gruppe ----------
  const folk = new THREE.Group(); folk.visible = false; scene.add(folk);
  const SENT = [0x112233, 0x223344, 0x334455, 0x445566].map((h) => new THREE.Color(h));
  const attr = (k, size, i) => new THREE.InstancedBufferAttribute(Float32Array.from(FOLK.flatMap(i)), size);
  const rgb = (n) => (f) => new THREE.Color(f[n]).toArray();
  const inst = { iCoat: attr('c', 3, rgb(1)), iHat: attr('h', 3, rgb(2)), iScarf: attr('s', 3, rgb(3)), iHair: attr('a', 3, rgb(4)), iBeard: attr('b', 1, (f) => [f[6]]) };
  const folkMat = lam(0xffffff, { vertexColors: true });
  folkMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float slot, iBeard;\nattribute vec3 iCoat, iHat, iScarf, iHair;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (slot > 0.5 && slot < 4.5) vColor.rgb *= slot < 1.5 ? iCoat : slot < 2.5 ? iHat : slot < 3.5 ? iScarf : iHair;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (slot > 4.5 && iBeard < 0.5) transformed = vec3(0.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  };
  folkMat.customProgramCacheKey = () => 'laternenvolk';
  const PARTS = ['body', 'head', 'armL', 'armR', 'legL', 'legR'], parts = {};
  {
    const g = buildVillager({ coat: 0x112233, hat: 0x223344, scarf: 0x334455, hair: 0x445566, beard: hasModel('villager'), raw: true }); g.updateMatrixWorld(true);
    const P = g.userData.parts, geos = Object.fromEntries(PARTS.map((k) => [k, []])), v = new THREE.Color();
    g.traverseVisible((o) => {
      if (!o.isMesh) return;
      let part = 'body', beard = false;
      for (let q = o; q && q !== g; q = q.parent) { if (q.name === 'beard') beard = true; const k = PARTS.find((n) => n !== 'body' && P[n] === q); if (k) part = k; }
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4((part === 'body' ? g : P[part]).matrixWorld.clone().invert().multiply(o.matrixWorld));
      const n = geo.attributes.position.count, col = new Float32Array(n * 3), slot = new Float32Array(n), src = geo.attributes.color, mc = o.material.color;
      for (let i = 0; i < n; i++) {
        const s = beard ? 4 : SENT.findIndex((c) => Math.abs(c.r - mc.r) + Math.abs(c.g - mc.g) + Math.abs(c.b - mc.b) < 0.002);
        if (s < 0 || beard) v.copy(mc); else v.setRGB(1, 1, 1);   // umgefärbte Teile: nur die Schattierung merken
        if (src && o.material.vertexColors) { v.r *= src.getX(i); v.g *= src.getY(i); v.b *= src.getZ(i); }
        slot[i] = s + 1; v.toArray(col, i * 3);
      }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', geo.attributes.position); out.setAttribute('normal', geo.attributes.normal); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('slot', new THREE.BufferAttribute(slot, 1));
      geos[part].push(out);
    });
    for (const k of PARTS) {
      if (!geos[k].length) continue;
      const geo = mergeGeometries(geos[k], false); for (const [n, a] of Object.entries(inst)) geo.setAttribute(n, a);
      const mesh = new THREE.InstancedMesh(geo, folkMat, N); mesh.frustumCulled = false; folk.add(mesh);
      const rest = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) };
      if (k !== 'body') g.matrixWorld.clone().invert().multiply(P[k].matrixWorld).decompose(rest.p, rest.q, rest.s);
      parts[k] = { mesh, ...rest };
    }
  }

  // ---------- Laternen: Papierkugel, Stab, Schein und Lichtfleck am Boden ----------
  const paper = (() => { const g = new THREE.SphereGeometry(0.12, 14, 12); g.scale(1, 1.15, 1); const P = g.attributes.position, col = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const k = 1.25 - Math.abs(P.getY(i)) * 3.6 - (Math.abs((Math.atan2(P.getZ(i), P.getX(i)) * 8 / 6.283) % 1) < 0.2 ? 0.18 : 0); col.fill(Math.max(0.5, k), i * 3, i * 3 + 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g.translate(0, -0.21, 0.3); })();
  const bar = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const frameGeo = mergeGeometries([bar(0.018, 0.018, 0.34, 0, 0, 0.15), bar(0.008, 0.09, 0.008, 0, -0.04, 0.3), bar(0.12, 0.025, 0.12, 0, -0.075, 0.3), bar(0.09, 0.025, 0.09, 0, -0.345, 0.3)]);
  const paperMat = new THREE.MeshBasicMaterial({ vertexColors: true }), frameMat = lam(0x3a2a20, { emissive: 0x120a06 });
  const lanterns = new THREE.InstancedMesh(paper, paperMat, N), frames = new THREE.InstancedMesh(frameGeo, frameMat, N);
  FOLK.forEach((f, i) => lanterns.setColorAt(i, hot(f[7], 1.5)));
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); glowGeo.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(FOLK.flatMap(rgb(7))), 3));
  const glows = new THREE.Points(glowGeo, new THREE.PointsMaterial({ map: glowTex(), size: 1.25, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  for (const o of [lanterns, frames, glows]) { o.frustumCulled = false; folk.add(o); }
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), N + 1);
  pools.frustumCulled = false; pools.visible = false; scene.add(pools);
  // aufsteigende Noten über dem Zug
  const notes = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.font = 'bold 54px serif'; g.textAlign = 'center'; g.fillText('♪', 32, 52);
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(10 * 3).fill(-99); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), color: 0xffe9b0, size: 0.34, transparent: true, depthWrite: false })); p.frustumCulled = false; folk.add(p);
    return { geo, pos, life: new Float32Array(10), next: 0, i: 0 };
  })();

  // ---------- Die eigene Laterne in der Hand ----------
  const held = new THREE.Group(); held.visible = false;
  {
    const m = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; o.renderOrder = 5; held.add(o); return o; };
    m(paper.clone().translate(0, 0.21, -0.3), new THREE.MeshBasicMaterial({ vertexColors: true, color: hot(0xffa42c, 0.92) }));
    m(mergeGeometries([bar(0.008, 0.09, 0.008, 0, 0.17, 0), bar(0.13, 0.028, 0.13, 0, 0.135, 0), bar(0.1, 0.028, 0.1, 0, -0.135, 0), bar(0.012, 0.07, 0.012, 0, -0.18, 0)]), frameMat);
    m(bar(0.6, 0.022, 0.022, -0.27, 0, 0).rotateZ(0.75).translate(0, 0.215, 0), lam(0x8a5a30, { emissive: 0x3a240e }));   // Stab nach unten links in die Hand
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffcf80, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(0.55, 0.55, 1); held.add(s);
    camera.add(held); scene.add(camera);
  }

  // ---------- Weg: Wegsuche auf einem Halbmeter-Raster, Wege sind billig, Hindernisse gesperrt ----------
  const G = Math.round(HALF * 2 / CELL) + 1;
  const segDist = (x, z, pts) => { let d = 1e9; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)); } return d; };
  const blocked = (x, z) => solidAt(x, z) || lampNear(x, z, 0.55);
  function findRoute(from, to) {
    const cost = new Float32Array(G * G).fill(-1), dist = new Float64Array(G * G).fill(Infinity), prev = new Int32Array(G * G).fill(-1);
    const X = (c) => (c % G) * CELL - HALF, Z = (c) => Math.floor(c / G) * CELL - HALF;
    const price = (c) => { if (cost[c] < 0) { const x = X(c), z = Z(c); cost[c] = blocked(x, z) ? 0 : (cribWay && segDist(x, z, cribWay) < 0.6) || onPath(x, z, -0.3) ? 1 : onPath(x, z, 0.15) ? 2 : market && Math.hypot(x - market.x, z - market.z) < 6.6 ? 2 : 8; } return cost[c]; };
    const cell = (p) => { for (let r = 0; r < 4; r += CELL) for (let a = 0; a < 6.283; a += r ? CELL / r : 7) { const i = Math.round((p.x + Math.cos(a) * r + HALF) / CELL), j = Math.round((p.z + Math.sin(a) * r + HALF) / CELL); if (i >= 0 && j >= 0 && i < G && j < G && price(j * G + i)) return j * G + i; } return -1; };
    const s = cell(from), e = cell(to); if (s < 0 || e < 0) return null;
    const heap = [[0, s]], push = (n) => { let i = heap.length; heap.push(n); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    dist[s] = 0;
    while (heap.length) {
      const [d, u] = pop(); if (u === e) break; if (d > dist[u]) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = u % G + di, j = Math.floor(u / G) + dj; if ((!di && !dj) || i < 0 || j < 0 || i >= G || j >= G) continue;
        const c = j * G + i, k = price(c); if (!k) continue; const nd = d + k * (di && dj ? 1.414 : 1); if (nd < dist[c]) { dist[c] = nd; prev[c] = u; push([nd, c]); }
      }
    }
    if (!Number.isFinite(dist[e])) return null;
    let pts = []; for (let u = e; u >= 0; u = prev[u]) pts.push({ x: X(u), z: Z(u) }); pts.reverse();
    for (let it = 0; it < 12; it++) pts = pts.map((p, i) => { if (!i || i === pts.length - 1) return p; const q = { x: (pts[i - 1].x + 2 * p.x + pts[i + 1].x) / 4, z: (pts[i - 1].z + 2 * p.z + pts[i + 1].z) / 4 }; return blocked(q.x, q.z) ? p : q; });
    const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    return { pts, acc, len: acc.at(-1) };
  }
  function along(s, out) {
    const { pts, acc, len } = P.route; s = clamp(s, 0, len); let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi], l = acc[hi] - acc[lo] || 1, k = (s - acc[lo]) / l;
    out.x = a.x + (b.x - a.x) * k; out.z = a.z + (b.z - a.z) * k; out.tx = (b.x - a.x) / l; out.tz = (b.z - a.z) / l; return out;
  }
  // Plätze im Halbkreis vor dem Ziel (die Kinder vorn)
  function places(center, dir, radii, end) {
    const list = [];
    for (const r of radii) for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { if (list.length >= N) break; const a = dir + k * 0.95 / r, x = center.x + Math.sin(a) * r, z = center.z + Math.cos(a) * r; if (!blocked(x, z) && list.every((q) => Math.hypot(q.x - x, q.z - z) > 0.75)) list.push({ x, z }); }
    while (list.length < N) list.push({ x: end.x + (Math.random() - 0.5), z: end.z + (Math.random() - 0.5) });
    const order = FOLK.map((f, i) => i).sort((a, b) => FOLK[a][5] - FOLK[b][5]), out = [];
    order.forEach((i, k) => { out[i] = list[k]; });
    return out;
  }

  // ---------- Ablauf ----------
  const P = { phase: 'idle', t: 0, head: 0, route: null, dest: '', center: null, spots: [], wait: 0, auto: false };
  const M = FOLK.map((f, i) => ({ name: f[0], size: f[5], x: 0, z: 0, yaw: 0, k: 0, s: 0, ph: i * 1.7, walk: 0, on: false, fig: { name: f[0], snowman: false, g: { position: new THREE.Vector3() } } }));
  let next = 200 + Math.random() * 60, carrying = false, arrived = false, time = 0, talk = 4, talker = 0, song = null, songGap = 0, joined = false, voice = null, volT = 0;
  const active = () => P.phase !== 'idle';

  function start(auto = false) {
    if (active()) return false;
    const toCrib = !!(crib && cribOpen()), goal = toCrib ? cribWay.at(-1) : market, a = spot.a;
    const route = findRoute({ x: Math.cos(a) * 8.6, z: Math.sin(a) * 8.6 }, goal); if (!route) return false;
    const center = toCrib ? crib : market, end = route.pts.at(-1);
    Object.assign(P, { phase: 'gather', t: auto ? 24 : 9, head: 0, route, dest: toCrib ? 'krippe' : 'markt', center, wait: 0, auto, spots: toCrib ? places(center, center.rot, [3.1, 4.1], end) : places(center, Math.atan2(-center.x, -center.z), [1.4, 2.4, 3.3], end) });
    const q = {};
    M.forEach((m, i) => { along((N - 1 - i) * GAP, q); Object.assign(m, { x: q.x, z: q.z, yaw: Math.atan2(q.tx, q.tz), k: 0, s: (N - 1 - i) * GAP, walk: 0, on: false }); });
    arrived = false; songGap = 1; folk.visible = pools.visible = true;
    onThing?.('lantern-soon', { dest: P.dest, auto });
    return true;
  }
  function finish() {
    const had = carrying; P.phase = 'idle'; folk.visible = pools.visible = false; carrying = joined = false; stopSong(); next = 330 + Math.random() * 150;
    onThing?.('lantern-home', { had });
  }
  const poof = (m) => puff?.(new THREE.Vector3(m.x, heightAt(m.x, m.z) + 0.8 * m.size, m.z), 5);

  const _q = {};
  function march(dt) {
    P.t -= dt;
    if (P.phase === 'gather') {   // nacheinander stellen sie sich auf
      const total = P.auto ? 24 : 9;
      M.forEach((m, i) => { if (!m.on && total - P.t > 0.5 + i * 0.55) { m.on = true; poof(m); } });
      if (P.t <= 0) { P.phase = 'out'; P.head = (N - 1) * GAP; M.forEach((m) => { m.on = true; }); onThing?.('lantern-start', { dest: P.dest }); }
      return;
    }
    const L = P.route.len;
    // wer ohne Laterne mitten im Weg steht, wird kurz abgewartet
    const inWay = !carrying && P.phase !== 'stay' && onFoot() && M.some((m) => { const dx = player.x - m.x, dz = player.z - m.z; return m.on && Math.hypot(dx, dz) < 1.1 && dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw) > 0.3; });
    P.wait = inWay ? P.wait + dt : 0;
    const go = inWay && P.wait < 6 ? 0 : SPEED * dt;
    if (P.phase === 'out') P.head += go;
    else if (P.phase === 'back') P.head += go;   // beim Heimweg zählt head die zurückgelegte Strecke
    let moving = false;
    M.forEach((m, i) => {
      const spotI = P.spots[i], end = along(L, _q), reach = Math.max(0.5, Math.hypot(spotI.x - end.x, spotI.z - end.z));
      let s = L, k = 1;
      if (P.phase === 'out') { s = Math.min(L, P.head - i * GAP); k = s >= L ? Math.min(1, m.k + go / reach) : 0; }
      else if (P.phase === 'back') {   // die Letzten gehen zuerst heim
        const d = P.head - (N - 1 - i) * GAP; k = d > -2.5 ? Math.max(0, m.k - SPEED * dt / reach) : 1; s = L - Math.max(0, d);
      }
      m.k = k; m.s = s;
      const q = along(s, _q), side = (i % 2 ? 0.16 : -0.16) * (1 - k), x = q.x - q.tz * side + (spotI.x - q.x) * k, z = q.z + q.tx * side + (spotI.z - q.z) * k;
      const vx = x - m.x, vz = z - m.z, v = Math.hypot(vx, vz);
      m.walk += (((v > dt * 0.2) ? 1 : 0) - m.walk) * Math.min(1, dt * 6); if (v > dt * 0.2) moving = true;
      const face = v > dt * 0.2 ? Math.atan2(vx, vz) : P.phase === 'stay' || k > 0.9 ? Math.atan2(P.center.x - x, P.center.z - z) : m.yaw;
      m.yaw += Math.atan2(Math.sin(face - m.yaw), Math.cos(face - m.yaw)) * Math.min(1, dt * 6);
      m.x = x; m.z = z; m.ph += v * (6.5 / Math.max(0.7, m.size));
      if (P.phase === 'back' && s <= 0.05 && m.on) { m.on = false; poof(m); }   // daheim
    });
    if (P.phase === 'out' && M.every((m) => m.k >= 1)) { P.phase = 'stay'; P.t = STAY; }
    else if (P.phase === 'stay') {
      if (!arrived && carrying && Math.hypot(player.x - P.center.x, player.z - P.center.z) < 11) { arrived = true; onThing?.('lantern-arrive', { dest: P.dest }); hearts?.(new THREE.Vector3(P.center.x, heightAt(P.center.x, P.center.z) + 1.6, P.center.z), 4); }
      if (P.t <= 0) { P.phase = 'back'; P.head = 0; onThing?.('lantern-back', { with: carrying }); }
    } else if (P.phase === 'back' && M.every((m) => !m.on)) finish();
    return moving;
  }

  // ---------- Zeichnen ----------
  const root = new THREE.Matrix4(), mat = new THREE.Matrix4(), arm = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function draw() {
    const sing = !!song, gp = glowGeo.attributes.position;
    M.forEach((m, i) => {
      const y = heightAt(m.x, m.z), sw = Math.sin(m.ph) * m.walk, bob = Math.abs(Math.cos(m.ph)) * 0.025 * m.walk + (sing && P.phase === 'stay' ? Math.max(0, Math.sin(time * 4 + i * 1.7)) * 0.02 : 0);
      q1.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, m.yaw); v1.set(m.x, y + bob, m.z); root.compose(v1, q1, v2.setScalar(m.size));
      const rot = { head: [sing ? Math.sin(time * 3.4 + i * 2) * 0.07 - 0.06 : 0, sing ? Math.sin(time * 2 + i) * 0.13 : 0], armL: [sw * 0.6, 0], armR: [-1.25 + sw * 0.05, 0], legL: [-sw * 0.55, 0], legR: [sw * 0.55, 0] };
      for (const k in parts) {
        const p = parts[k], r = rot[k];
        if (r) { q2.setFromEuler(e.set(r[0], 0, r[1])).premultiply(p.q); mat.compose(p.p, q2, p.s); mat.premultiply(root); } else mat.copy(root);
        if (k === 'armR') arm.copy(mat);
        p.mesh.setMatrixAt(i, m.on ? mat : ZERO);
      }
      v1.set(0, -0.4, 0.02).applyMatrix4(arm);   // Faust
      q2.setFromEuler(e.set(Math.sin(m.ph * 0.5 + i) * 0.08 * m.walk, m.yaw, Math.sin(time * 1.9 + i) * 0.07, 'YXZ')); mat.compose(v1, q2, v2.setScalar(0.55 + m.size * 0.45));
      lanterns.setMatrixAt(i, m.on ? mat : ZERO); frames.setMatrixAt(i, m.on ? mat : ZERO);
      v2.set(0, -0.21, 0.3).applyMatrix4(mat); gp.setXYZ(i, v2.x, m.on ? v2.y : -99, v2.z);
      mat.makeScale(2.2, 1, 2.2).setPosition(v2.x, y + 0.07, v2.z); pools.setMatrixAt(i, m.on ? mat : ZERO);
      m.fig.g.position.set(m.x, y - (1 - m.size) * 1.5, m.z);
    });
    if (held.visible) { mat.makeScale(3, 1, 3).setPosition(player.x - Math.sin(player.yaw) * 0.7, heightAt(player.x, player.z) + 0.075, player.z - Math.cos(player.yaw) * 0.7); pools.setMatrixAt(N, mat); } else pools.setMatrixAt(N, ZERO);
    for (const p of Object.values(parts)) p.mesh.instanceMatrix.needsUpdate = true;
    lanterns.instanceMatrix.needsUpdate = frames.instanceMatrix.needsUpdate = pools.instanceMatrix.needsUpdate = gp.needsUpdate = true;
  }

  // ---------- Lieder ----------
  const near = () => M.reduce((d, m) => (m.on ? Math.min(d, Math.hypot(player.x - m.x, player.z - m.z)) : d), 1e9);
  const volume = () => (onFoot() ? clamp(1 - (near() - 4) / 30, 0, 1) * 0.85 : 0);
  const lead = () => M.reduce((b, m) => (m.on && (!b || Math.hypot(player.x - m.x, player.z - m.z) < Math.hypot(player.x - b.x, player.z - b.z)) ? m : b), null);   // der nächste Sänger
  function startSong() {
    const s = LANTERN_SONG, { lines, total } = songLines(s);
    let handle = null; const chor = () => { handle = audio?.choir?.(lines.flatMap((l) => l.notes), { delay: 0.6, vol: volume() }); };
    if (audio?.from) audio.from('umzug', lead(), chor); else chor();
    song = { s, lines, total, t: -0.6, line: -1, handle };
    if (joined) voice = audio?.join?.(lines.flatMap((l) => l.notes), { delay: 0.6 });
  }
  const hush = () => { voice?.stop(); voice = null; joined = false; };
  function stopSong() { hush(); if (!song) return; song.handle?.stop?.(); song = null; }
  function tickSong(dt) {
    if (P.phase === 'gather') return;
    if (!song) { songGap -= dt; if (songGap <= 0) startSong(); return; }
    song.t += dt; const i = song.lines.findIndex((l) => song.t >= l.at && song.t < l.at + l.dur); if (i >= 0) song.line = i;
    volT -= dt; if (volT <= 0) { volT = 0.3; const v = volume(); song.handle?.vol?.(v); audio?.from?.('umzug', lead()); if (v > 0.05) audio?.hushCarol?.(3); }   // der Chor am Platz bzw. an der Krippe schweigt solange
    notes.next -= dt;
    if (notes.next <= 0) { notes.next = 0.45; const m = M[Math.floor(Math.random() * N)]; if (m.on) { const k = notes.i++ % 10; notes.pos.set([m.x + (Math.random() - 0.5) * 0.4, heightAt(m.x, m.z) + 1.6 * m.size, m.z + (Math.random() - 0.5) * 0.4], k * 3); notes.life[k] = 1.6; } }
    if (song.t > song.total) { song = null; songGap = 3; }
  }
  function tickNotes(dt) {
    for (let k = 0; k < 10; k++) { if (notes.life[k] <= 0) continue; notes.life[k] -= dt; notes.pos[k * 3 + 1] = notes.life[k] > 0 ? notes.pos[k * 3 + 1] + dt * 0.7 : -99; }
    notes.geo.attributes.position.needsUpdate = true;
  }
  function join() {   // mitsingen: ab der nächsten Zeile (zwischen zwei Liedern: ab dem nächsten)
    if (!active() || joined) return false;
    joined = true;
    if (song) { const j = song.lines.findIndex((l) => l.at >= song.t - 0.05); if (j >= 0) voice = audio?.join?.(song.lines.slice(j).flatMap((l) => l.notes), { delay: Math.max(0, song.lines[j].at - song.t) }); }
    for (const m of M) if (m.on) hearts?.(new THREE.Vector3(m.x, heightAt(m.x, m.z) + 1.5 * m.size, m.z), 1);
    onThing?.('lantern-sing', { dest: P.dest }); return true;
  }

  // ---------- Anzeige und Knöpfe ----------
  const $ = (id) => document.getElementById(id), hud = $('lz-hud'), elLine = $('lz-line'), btn = $('lz-sing');
  btn?.addEventListener('click', () => { btn.blur(); join(); });
  addEventListener('keydown', (ev) => { if (ev.code === 'KeyL' && !ev.repeat && hud && !hud.hidden && !ev.target.closest?.('input, textarea')) join(); });
  let shown = '';
  function paint() {
    if (!hud) return;
    const on = active() && onFoot() && (carrying || near() < 12);
    if (hud.hidden === on) { hud.hidden = !on; document.body.classList.toggle('lantern', on); }
    if (!on) { if (joined) hush(); return; }   // weggegangen: die eigene Stimme verstummt
    const to = P.dest === 'krippe' ? 'zur Krippe' : 'zum Weihnachtsmarkt';
    const text = song && song.line >= 0 ? '🎵 „' + song.lines[song.line].text + '“' : P.phase === 'gather' ? '🏮 Gleich geht es ' + to + ' …' : P.phase === 'stay' ? '🏮 Angekommen – alle singen noch ein bisschen.' : P.phase === 'back' ? '🏮 Auf dem Heimweg …' : '🏮 Unterwegs ' + to;
    const key = text + joined; if (key === shown) return; shown = key;
    elLine.textContent = text; btn.textContent = joined ? '🎶 Du singst mit' : '🎵 Mitsingen'; btn.classList.toggle('on', joined);
  }
  function take() { if (!active() || carrying) return; carrying = true; audio?.pop?.(); onThing?.('lantern-take', { dest: P.dest }); }
  const standThing = { x: front.x, z: front.z, see: { x: spot.x, z: spot.z }, w: 1.0, r: 1.9, label: '', action: () => { if (!active()) start(); else if (!carrying) take(); else { carrying = false; audio?.pop?.(); onThing?.('lantern-hang'); } } };
  const walkThing = { x: 1e5, z: 1e5, w: 1.4, r: 3.2, label: '🏮 Laterne nehmen und mitlaufen', action: take };
  things.push(standThing, walkThing);

  function update(t, dt) {
    time += dt;
    const foot = onFoot();
    if (!active()) { if (canAuto()) { next -= dt; if (next <= 0 && !start(true)) next = 60; } }
    else {
      march(dt); if (active()) {
        tickSong(dt); tickNotes(dt);
        talk -= dt;
        if (talk <= 0) { talk = 7 + Math.random() * 6; const m = M[talker++ * 3 % N]; if (m.on && foot && Math.hypot(player.x - m.x, player.z - m.z) < 7) say(m.fig, LINES[Math.floor(Math.random() * LINES.length)]); }
      }
    }
    standThing.label = !active() ? '🏮 Laternenumzug starten' : carrying ? '🏮 Laterne zurückhängen' : '🏮 Laterne nehmen';
    let m = null, md = 3.2;
    if (active() && !carrying && foot) for (const q of M) { const d = Math.hypot(player.x - q.x, player.z - q.z); if (q.on && d < md) { md = d; m = q; } }
    walkThing.x = m ? m.x : 1e5; walkThing.z = m ? m.z : 1e5;
    held.visible = carrying && foot;
    if (held.visible) {   // links im Bild; Lage richtet sich nach dem Bildschirmformat
      const d = 0.62, h = d * Math.tan(camera.fov * Math.PI / 360), w = h * camera.aspect, tall = camera.aspect < 1;
      held.position.set(-w * (tall ? 0.54 : 0.55), -h * (tall ? 0.06 : 0.14) + Math.sin(player.bob * 2) * 0.01, -d);
      held.rotation.set(0.05, 0.2, Math.sin(time * 2.3) * 0.05 + Math.sin(player.bob) * 0.05); held.scale.setScalar(Math.min(0.36, w * 1.25));
    }
    if (active()) draw();
    paint();
  }

  return {
    update, start: () => start(), take, join,
    place: { x: spot.x, z: spot.z },
    // Karte: Treffpunkt und (während des Umzugs) die Spitze
    mark: () => ({ x: spot.x, z: spot.z, head: active() ? M.filter((m) => m.on).slice(0, 1).map((m) => ({ x: m.x, z: m.z }))[0] || null : null }),
    info: () => ({ phase: P.phase, dest: P.dest, carrying, joined, held: held.visible, singing: song ? song.s.title : null, next, t: P.t, stand: { x: spot.x, z: spot.z, front }, center: P.center && { x: P.center.x, z: P.center.z }, route: P.route && { len: P.route.len, pts: P.route.pts.map((p) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })) },
      marchers: M.map((m) => ({ name: m.name, x: m.x, z: m.z, on: m.on, size: m.size, k: m.k })), drawables: folk.children.length + 1 }),
    setNext: (s) => { next = s; },
    step: (sec, dt = 0.05) => { for (let s = 0; s < sec; s += dt) update(0, dt); },
  };
}
