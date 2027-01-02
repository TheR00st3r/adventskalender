// Gestaltete Wege vom Dorf zum Blockhaus und zum Bahnhof: geschwungen statt schnurgerade, mit eigenem Belag, Schneewällen,
// Laternen mit Lichtkegel und etwas Schmuck je Ziel. Eigener Zufall (fester Startwert): das übrige Dorf verschiebt sich nicht.
import * as THREE from 'three';
import { lamp } from './handwerk.js';
import { winter } from './schneelicht.js';
import { mergeStatic, mergeCells, tierGeo, tierSnow, snowHeap } from './geom.js';
import { powder } from './detail.js';
import { bushGeometry, bushSnowGeometry, bushBerryGeometry } from './props.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Belag, längs kachelbar (u = quer über den Weg, v = 2,4 m je Kachel); weiche, unregelmäßige Ränder
const surfaces = {}; let discTex = null;   // gleiche Kacheln für alle Wege
function surface(kind) {
  if (surfaces[kind]) return surfaces[kind];
  const rnd = seeded(kind === 'cobble' ? 71 : 23);
  const t = canvas(256, 384, (g, w, h) => {
    const wrap = (y, r, fn) => { for (const dy of [-h, 0, h]) if (y + dy > -r && y + dy < h + r) fn(y + dy); };
    const blot = (x, y, r, col) => wrap(y, r, (yy) => { const gr = g.createRadialGradient(x, yy, 0, x, yy, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(x - r, yy - r, r * 2, r * 2); });
    if (kind === 'cobble') {
      g.fillStyle = '#8e9abc'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 16; row++) for (let x = (row % 2 ? -14 : 0) - rnd() * 8; x < w;) {
        const sw = 24 + rnd() * 18, y = row * 24, v = rnd() * 34, warm = rnd() * 16;
        g.fillStyle = `rgb(${112 + v + warm},${112 + v + warm * 0.4},${134 + v})`; g.beginPath(); g.roundRect(x + 2, y + 2, sw - 4, 20, 8); g.fill();
        g.fillStyle = 'rgba(235,242,255,.28)'; g.beginPath(); g.roundRect(x + 5, y + 3, sw - 12, 5, 3); g.fill(); x += sw;
      }
      for (let i = 0; i < 90; i++) { const edge = rnd() < 0.5 ? rnd() * 70 : w - rnd() * 70; blot(rnd() < 0.8 ? edge : rnd() * w, rnd() * h, 8 + rnd() * 22, 'rgba(232,240,255,0.78)'); }
    } else {
      g.fillStyle = '#b9c2de'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) blot(40 + rnd() * (w - 80), rnd() * h, 5 + rnd() * 16, rnd() < 0.5 ? 'rgba(112,118,158,0.30)' : 'rgba(236,242,255,0.55)');
      for (let i = 0; i < 380; i++) { g.fillStyle = rnd() < 0.8 ? 'rgba(96,100,136,.35)' : 'rgba(122,88,60,.4)'; g.fillRect(30 + rnd() * (w - 60), rnd() * h, 2, 2 + rnd() * 3); }
    }
    g.globalCompositeOperation = 'destination-in';                       // Ränder fransen in den Schnee aus
    const m = g.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.2, 'rgba(0,0,0,.96)'); m.addColorStop(0.8, 'rgba(0,0,0,.96)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 70; i++) blot(rnd() < 0.5 ? rnd() * 52 : w - rnd() * 52, rnd() * h, 7 + rnd() * 17, 'rgba(0,0,0,0.9)');
  });
  t.wrapT = THREE.RepeatWrapping; return (surfaces[kind] = t);
}

/** Verlauf von a (Ringweg) nach b: gerade Verbindung plus seitlicher Schwung (s = S-Kurve, bow = Bauch, in Metern); beide Enden laufen gerade ein. */
export function curveWay(a, b, { s = 0, bow = 0 } = {}) {
  const dx = b.x - a.x, dz = b.z - a.z, L0 = Math.hypot(dx, dz), nx = -dz / L0, nz = dx / L0;
  const raw = []; for (let i = 0; i <= 80; i++) { const t = i / 80, o = s * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t) + bow * Math.sin(Math.PI * t) ** 2; raw.push({ x: a.x + dx * t + nx * o, z: a.z + dz * t + nz * o }); }
  const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
  const len = acc[acc.length - 1];
  const at = (d) => {
    d = Math.max(0, Math.min(len, d)); let i = 1; while (i < acc.length - 1 && acc[i] < d) i++;
    const p = raw[i - 1], q = raw[i], l = acc[i] - acc[i - 1] || 1, k = (d - acc[i - 1]) / l, tx = (q.x - p.x) / l, tz = (q.z - p.z) / l;
    return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, tx, tz, nx: -tz, nz: tx };
  };
  return { a, b, len, at, pts: raw.filter((_, i) => i % 4 === 0).map((p) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })) };
}

// Büsche und Bäumchen: jede Form einmal zusammengefasst, alle Exemplare teilen sie sich. Einzeln kopiert waren es 200 MB; gezeichnet werden sie gebündelt (buendel.js)
const plants = new Map();
function plant(key, parts) {   // parts: [Geometrie, Material, y, Drehung]
  if (!plants.has(key)) { const g = new THREE.Group(); for (const [geo, mat, y, turn = 0] of parts()) { const o = new THREE.Mesh(geo, mat); o.position.y = y; o.rotation.y = turn; g.add(o); } mergeStatic(g, true); plants.set(key, g.children); }
  return plants.get(key);
}

export function buildWay({ scene, heightAt, way, style, paved = false, glowTex, playerBlockers, clearArea, free, lampBack = style === 'laden' ? 3.2 : 0 }) {
  const station = style === 'station', rnd = seeded(station ? 4711 : 1224), W = station ? 2.0 : 1.7, { len, at } = way;
  const root = new THREE.Group(), solid = new THREE.Group(); root.add(solid); scene.add(root);
  const renew = winter && (paved || style==='stamm' || style==='ski');
  const original = new THREE.Group(), modern = new THREE.Group();
  if (renew) {
    root.add(original,modern);
    winter.swap(original,modern);
  }
  // Den alten Schmuck weiter auswürfeln, damit die übrigen Standorte gleich bleiben.
  let classic=false;
  const lanternSites=[];
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const snow = powder(lam(0xffffff)), wood = lam(0x6a4326), dark = lam(0x3c2a1c), green = lam(0x1f5c3c), red = lam(0xc4262e), iron = lam(0x1d3b34), gold = lam(0xd8a83c);
  const warm = new THREE.MeshBasicMaterial({ color: hot(0xffc766, 1.9) });
  const bulbs = [0xffd27a, 0xff6a5a, 0x7ae08a, 0x7ab8ff].map((c) => new THREE.MeshBasicMaterial({ color: hot(c, 1.25) }));
  const ball = new THREE.SphereGeometry(1, 12, 8), box = new THREE.BoxGeometry(1, 1, 1), heap = snowHeap(1);
  const put = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = classic ? original : solid) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
  const side = (d, off) => { const p = at(d), x = p.x + p.nx * off, z = p.z + p.nz * off; return { x, z, y: heightAt(x, z), p }; };
  // unregelmäßige Schneehaufen (zwei Formen), damit die Wälle nicht nach aufgereihten Kugeln aussehen
  const lumps = [0, 1].map((v) => { const g = new THREE.SphereGeometry(1, 11, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.2 * Math.sin(3.1 * x + v * 2) * Math.sin(2.7 * z + 1 + v) + 0.12 * Math.sin(5.3 * z + 4.1 * y + v * 3) + 0.08 * Math.sin(7 * x - 3 * z); P.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; });
  const taken = [], trail = []; for (let d = 0; d <= len; d += 0.5) trail.push({ d, ...at(d) });
  // Spitzkehre: Wall und Tritte an der Innenseite würden sonst auf dem anderen Wegstück liegen
  // (2,1 = mehr als die größte halbe Wegbreite: spart die Wurzel und width() für fast alle Punkte)
  const onPath = (q, d, m) => trail.some((t) => Math.abs(t.d - d) > 2.5 && Math.abs(t.x - q.x) < 2.1 + m && Math.hypot(t.x - q.x, t.z - q.z) < width(t.d) / 2 + m);
  const room = (q, r) => free(q.x, q.z, r) && taken.every((t) => Math.hypot(t.x - q.x, t.z - q.z) > t.r + r);
  const claim = (q, r, block = 0) => {
    taken.push({ x: q.x, z: q.z, r });
    clearArea(q.x, q.z, r + 0.3);
    if (!block) return;
    const blocker = { x: q.x, z: q.z, r: block };
    playerBlockers.push(blocker);
    if (classic) winter.onStyle(on => { blocker.gone = on && !blocker.reused; });
    return blocker;
  };
  const glows = [];
  const glow = (x, y, z, s, o, color = 0xffb050) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(x, y, z); sp.scale.set(s, s, 1); sp.userData.o = o; (classic ? original : root).add(sp); glows.push(sp); return sp; };
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });   // ohne polygonOffset: sonst liegt der Fleck auch ÜBER den Trittscheiben und lässt sie glühen
  const pools = [];   // Lichtflecken auf dem Schnee: am Ende ein gemeinsames Mesh
  const pool = (x, z, s) => {
    pools.push(poolGeo.clone().scale(s, 1, s).translate(x, heightAt(x, z) + 0.06, z));
    if (!classic) winter?.groundPool(x,z,s);
  };

  for (let d = 0; d <= len; d += 1.4) { const p = at(d); clearArea(p.x, p.z, 1.6); }

  // ---------- Belag: weiches Band entlang der Kurve, an beiden Enden zu kleinen Plätzen geweitet ----------
  const width = (d) => W * (1 + 0.07 * Math.sin(d * 1.9) + 0.05 * Math.sin(d * 0.8 + 1)) + 0.9 * (1 - smooth(0, 1.8, d)) + (station ? 0.9 : 0.7) * smooth(len - 2.6, len - 0.4, d);
  {
    const n = Math.ceil(len / 0.35), pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const d = len * i / n, w = width(d), a = Math.min(smooth(0, 1.4, d), 0.25 + 0.75 * smooth(0, 0.8, len - d));
      for (const [k, u] of [[-0.5, 0], [0, 0.5], [0.5, 1]]) { const q = side(d, k * w); pos.push(q.x, q.y + 0.045, q.z); uv.push(u, d / 2.4); col.push(1, 1, 1, a); }
      if (i < n) for (const c of [i * 3, i * 3 + 1]) idx.push(c, c + 1, c + 3, c + 1, c + 4, c + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    const band = new THREE.Mesh(g, lam(0xffffff, { map: surface(station ? 'cobble' : 'snow'), transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); band.renderOrder = 2; band.userData.flat = true; root.add(band);
    winter?.swap(band, null);
  }
  const UP = new THREE.Vector3(0, 1, 0);
  const lean = (o, x, z, e = 0.2) => o.quaternion.setFromUnitVectors(UP, new THREE.Vector3(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize());   // schräg am Hang wie der Boden darunter
  if (!station) {   // Trittscheiben aus Baumstämmen, leicht versetzt wie Schritte
    const steps = new THREE.Group(); root.add(steps);   // eigene Gruppe: das Wegband zieht per polygonOffset nach vorn und würde die Scheiben aus der Ferne überdecken (sie "poppten" erst nah auf); deshalb bekommen sie einen stärkeren Offset
    const po = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
    const disc = new THREE.CylinderGeometry(1, 1.06, 1, 11), top = new THREE.CircleGeometry(0.8, 22).rotateX(-Math.PI / 2), bark = lam(0x4d3524, po), snowS = lam(0xdbe5fb, po);
    const face = lam(0xffffff, { ...po, map: discTex ||= canvas(128, 128, (g) => {
      let s = 41; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      g.fillStyle = '#8c6b47'; g.fillRect(0, 0, 128, 128);
      for (let k = 58; k > 4; k -= 13) { g.fillStyle = '#62462c'; g.beginPath(); g.arc(66, 62, k, 0, 6.2832); g.fill(); g.fillStyle = '#9a7750'; g.beginPath(); g.arc(66, 62, k - 5, 0, 6.2832); g.fill(); }
      for (let k = 6; k < 62; k += 4 + r() * 4) { g.strokeStyle = `rgba(70,45,24,${0.3 + r() * 0.35})`; g.lineWidth = 0.8 + r() * 1.6; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.2832, q = k + Math.sin(a * 3 + k) * 1.3; g.lineTo(66 + Math.cos(a) * q, 62 + Math.sin(a) * q); } g.stroke(); }
      g.strokeStyle = 'rgba(45,28,14,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(66, 62); g.lineTo(88, 54); g.lineTo(118, 50); g.stroke();   // Trockenriss
      for (let i = 0; i < 24; i++) { const a = 2.1 + (r() - 0.5) * 2.4, q = 46 + r() * 20, x = 64 + Math.cos(a) * q, y = 64 + Math.sin(a) * q, R = 6 + r() * 14, gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(232,240,255,.85)'); gr.addColorStop(1, 'rgba(232,240,255,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); }   // Schnee von einer Seite hereingeweht
    }) });
    for (let d = 1.1, k = 0; d < len - 0.5; d += 0.66, k++) {
      const q = side(d, (k % 2 ? 0.17 : -0.17) + (rnd() - 0.5) * 0.1), r = 0.2 + rnd() * 0.075, turn = rnd() * 6;
      const sparse = (style !== 'cabin' && (k * 7919) % 100 > 6) || onPath(q, d, 0.1);   // Baumstämme als Trittscheiben nur vor der eigenen Hütte, sonst vereinzelt
      if (sparse) continue;
      const step = new THREE.Group(); step.position.set(q.x, q.y, q.z); steps.add(step); lean(step, q.x, q.z);
      put(disc, bark, 0, 0.045, 0, r, 0.06, r, step).rotation.y = turn; put(top, face, 0, 0.077, 0, r, 1, r, step).rotation.y = turn;
      if (rnd() < 0.7) { const a = rnd() * 6.283; put(lumps[k % 2], snowS, Math.cos(a) * r * 0.72, 0.07, Math.sin(a) * r * 0.72, r * 0.52, 0.026, r * 0.34, step).rotation.y = -a + Math.PI / 2; }
    }
    mergeStatic(steps);
    winter?.swap(steps, null);
  } else {   // Bordsteine
    classic=renew;
    const stone = [lam(0x7d7f94), lam(0x91909f), lam(0x6c6f88)];
    for (const k of [-1, 1]) for (let d = 1.4; d < len - 0.3; d += 0.36) { const q = side(d, k * (width(d) / 2 - 0.12)); if (!free(q.x, q.z, 0.15)) continue; const yaw = Math.atan2(q.p.tx, q.p.tz) + (rnd() - 0.5) * 0.2, h = 0.07 + rnd() * 0.035; put(lumps[(rnd() * 2) | 0], stone[(rnd() * 3) | 0], q.x, q.y + 0.03, q.z, 0.1 + rnd() * 0.035, h, 0.16 + rnd() * 0.04).rotation.y = yaw; if (rnd() < 0.4) put(lumps[0], snow, q.x, q.y + 0.03 + h * 0.85, q.z, 0.075, 0.03, 0.11).rotation.y = yaw; }
  }
  classic=false;
  // Schneewälle links und rechts: weiche, unregelmäßige Rücken in einem Stück, an Querungen (Loipe) und Spitzkehren offen
  for (const k of [-1, 1]) {
    const D0 = 1.2, D1 = len - (station ? 2.4 : 3.2), ok = (d) => { const q = side(d, k * (width(d) / 2 + 0.2)); return free(q.x, q.z, 0.12) && !onPath(q, d, 0.25); }, runs = [];
    for (let d = D0, run = null; d < D1; d += 0.16) { if (!ok(d)) { run = null; continue; } if (!run) runs.push((run = [])); run.push(d); }
    for (const run of runs) { if (run.length < 6) continue;
      const M = 8, pos = [], fade = [], idx = [], CH = 24;
      for (const d of run) {
        const e = Math.min(1, Math.min(d - run[0], run[run.length - 1] - d) / 0.9), end = e * e * (3 - 2 * e), n1 = Math.sin(d * 2.1 + k * 2), n2 = Math.sin(d * 5.3 + k), n3 = Math.sin(d * 0.83 + k * 4), h = (0.11 + 0.035 * n1 + 0.02 * n2 + 0.045 * n3) * end, w = 0.64 + 0.16 * n3 + 0.09 * Math.sin(d * 3.7 + k * 3), in0 = -0.07 + 0.05 * Math.sin(d * 4.4 + k * 5);
        for (let j = 0; j <= M; j++) { const t = j / M, q = side(d, k * (width(d) / 2 + in0 + w * t)); pos.push(q.x, q.y - 0.02 + 0.035 * end * Math.sin(Math.PI * t) + h * (0.5 - 0.5 * Math.cos(Math.PI * 2 * t ** 0.8)), q.z); fade.push(end * Math.min(1, t / 0.25, (1 - t) / 0.35)); }
      }
      for (let i = 0; i < run.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; if (k > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(M + 1 + 4) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
      const N = g.attributes.normal.array;
      for (let i = 0; i < run.length - 1; i += CH) {   // in Stücke geteilt (gleiche Normalen an den Nähten): mergeCells sortiert nach Position
        const e = Math.min(run.length - 1, i + CH), a = i * (M + 1) * 3, b = (e + 1) * (M + 1) * 3, [x, y, z] = pos.slice(a, a + 3), c = new THREE.BufferGeometry();
        c.setAttribute('position', new THREE.Float32BufferAttribute(pos.slice(a, b).map((v, n) => v - [x, y, z][n % 3]), 3)); c.setAttribute('normal', new THREE.Float32BufferAttribute(N.slice(a, b), 3)); c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((b - a) / 3 * 2), 2)); c.setAttribute('aFade', new THREE.Float32BufferAttribute(fade.slice(a / 3, b / 3), 1)); c.setIndex(idx.slice(i * M * 6, e * M * 6).map((v) => v - i * (M + 1))); put(c, snow, x, y, z);
      }
    }
  }
  for (const k of [-1, 1]) for (let d = 1.2; d < len - (station ? 2.4 : 3.2); d += 0.21 + rnd() * 0.13) { const r = (0.13 + rnd() * 0.12 + 0.09 * Math.max(0, Math.sin(d * 1.3 + k * 2))) * (0.55 + 0.45 * smooth(1.2, 2.6, d) * smooth(0, 1.2, len - (station ? 2.4 : 3.2) - d)), q = side(d, k * (width(d) / 2 + 0.06 + rnd() * 0.16)); if (!free(q.x, q.z, r * 0.5) || onPath(q, d, r)) continue; rnd(); rnd(); rnd(); if (rnd() < 0.3) { const c = side(d + rnd() * 0.3, k * (width(d) / 2 + 0.34 + rnd() * 0.25)); if (free(c.x, c.z, 0.1) && !onPath(c, d, 0.1)) { rnd(); rnd(); rnd(); rnd(); } } }   // hält die Zufallsfolge (Laternen, Schmuck) unverändert

  // ---------- Tore und Schilder am Anfang ----------
  if (style === 'laden') {   // Lichtergirlanden links und rechts am Weg, an versetzten Pfosten (quer über den Weg hingen sie vor dem Ladenschild)
    const H = 2.55, start = 0.7, end = len - 3.45, n = Math.max(3, Math.round((end - start) / 1.6) + 1), posts = [];
    for (let i = 0; i < n; i++) {
      const d = start + (end - start) * i / (n - 1), k = i % 2 ? -1 : 1;
      let q = null; for (const [dd, o] of [[0, 0.3], [0, 0.55], [0.35, 0.3], [-0.35, 0.3], [0, 0.12]]) { const c = side(d + dd, k * (width(d + dd) / 2 + o + 1.65)); if (room(c, 0.16)) { q = c; break; } }
      if (!q) continue;
      const { x, y, z } = q;
      put(new THREE.CylinderGeometry(0.05, 0.075, H, 8), wood, x, y + H / 2, z);
      put(new THREE.TorusGeometry(0.062, 0.018, 6, 12), red, x, y + H - 0.22, z).rotation.x = Math.PI / 2;
      put(ball, gold, x, y + H + 0.05, z, 0.07, 0.07, 0.07); put(ball, snow, x, y + H + 0.11, z, 0.07, 0.035, 0.07);
      put(heap, snow, x, y - 0.015, z, 0.42, 0.09, 0.42); claim(q, 0.22, 0.13); posts.push({ x, y: y + H - 0.05, z, k });
    }
    const up = new THREE.Vector3(0, 1, 0), wire = new THREE.CylinderGeometry(1, 1, 1, 5);
    for (let i = 0; i < posts.length; i++) {
      const a = posts[i], b = posts.slice(i + 1).find((q) => q.k === a.k), N = 14; if (!b) continue;
      const at2 = (t) => new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.26, a.z + (b.z - a.z) * t);
      for (let j = 0; j < N; j++) {
        const p0 = at2(j / N), p1 = at2((j + 1) / N), dir = p1.clone().sub(p0), l = dir.length(), m = p0.clone().add(p1).multiplyScalar(0.5);
        put(wire, dark, m.x, m.y, m.z, 0.011, l, 0.011).quaternion.setFromUnitVectors(up, dir.normalize());
        put(ball, green, p0.x, p0.y, p0.z, 0.05, 0.042, 0.05);
        if (j) { put(box, dark, p0.x, p0.y - 0.045, p0.z, 0.028, 0.035, 0.028); put(ball, bulbs[(j + i) % 4], p0.x, p0.y - 0.095, p0.z, 0.036, 0.05, 0.036); }
      }
      const m = at2(0.5); glow(m.x, m.y - 0.1, m.z, 1.1, 0.18); pool(m.x, m.z, 2.4);
    }
  } else if (style === 'cabin' || style === 'ski') {   // Lichterbogen aus Birkenstämmen mit Herz
    const from = style === 'cabin' ? 0.55 : 0.27; let d = len * from; const span = 1.38;
    for (let k = 0; k < 24 && !(room(side(d, -span), 0.25) && room(side(d, span), 0.25)); k++) d = len * (from - 0.07 + 0.025 * k);
    const c = side(d, 0), arch = new THREE.Group(); arch.position.set(c.x, c.y, c.z); arch.rotation.y = Math.atan2(c.p.tx, c.p.tz); solid.add(arch);
    const birch = lam(0xd9d4c6);
    for (const k of [-1, 1]) {
      put(new THREE.CylinderGeometry(0.085, 0.11, 1.85, 9), birch, k * span, 0.92, 0, 1, 1, 1, arch);
      for (let i = 0; i < 7; i++) put(box, dark, k * span + (rnd() - 0.5) * 0.07, 0.2 + i * 0.24, (i % 2 ? 1 : -1) * 0.092, 0.08, 0.025, 0.02, arch);
      put(heap, snow, k * span, -0.01, 0, 0.5, 0.2, 0.5, arch);
      claim(side(d, k * span), 0.4, 0.22);
    }
    put(new THREE.TorusGeometry(span, 0.06, 8, 40, Math.PI), birch, 0, 1.8, 0, 1, 0.6, 1, arch);
    for (let i = 0; i <= 26; i++) {
      const a = Math.PI * i / 26, x = Math.cos(a) * span, y = 1.8 + Math.sin(a) * span * 0.6;
      put(ball, green, x + (rnd() - 0.5) * 0.08, y + (rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.08, 0.13, 0.11, 0.13, arch);
      if (i % 2) put(ball, bulbs[0], x * 0.99, y - 0.1, i % 4 === 1 ? 0.1 : -0.1, 0.034, 0.045, 0.034, arch);
      if (i % 5 === 2) put(ball, snow, x, y + 0.11, 0, 0.12, 0.05, 0.12, arch);
    }
    const hs = new THREE.Shape(); hs.moveTo(0, -0.2); hs.bezierCurveTo(-0.3, 0, -0.24, 0.22, -0.1, 0.19); hs.bezierCurveTo(-0.03, 0.18, 0, 0.12, 0, 0.09); hs.bezierCurveTo(0, 0.12, 0.03, 0.18, 0.1, 0.19); hs.bezierCurveTo(0.24, 0.22, 0.3, 0, 0, -0.2);
    const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }); hg.translate(0, 0, -0.03);
    const top = 1.8 + span * 0.6; put(box, dark, 0, top - 0.2, 0, 0.014, 0.28, 0.014, arch); put(hg, new THREE.MeshBasicMaterial({ color: hot(0xe8414d, 1.15) }), 0, top - 0.52, 0, 1, 1, 1, arch);
    glow(c.x, c.y + top - 0.5, c.z, 1.3, 0.25, 0xff7a70); pool(c.x, c.z, 3.4);
  } else if (station) {   // Wegschild „Zum Bahnhof“
    let q = null; for (const [d, o] of [[2.2, -1.75], [2.2, 1.75], [3.2, -1.75], [3.2, 1.75], [4.4, -1.75], [4.4, 1.75]]) { const c = side(d, o); if (room(c, 0.6)) { q = c; break; } }
    if (q) {
      const sg = new THREE.Group(); sg.position.set(q.x, q.y, q.z); sg.rotation.y = Math.atan2(-q.p.tx, -q.p.tz); solid.add(sg);
      for (const x of [-0.55, 0.55]) { put(box, iron, x, 0.7, 0, 0.09, 1.4, 0.09, sg); put(ball, gold, x, 1.45, 0, 0.075, 0.075, 0.075, sg); }
      put(box, iron, 0, 1.1, -0.015, 1.34, 0.5, 0.05, sg); put(box, snow, 0, 1.39, 0, 1.38, 0.08, 0.11, sg);
      const tex = canvas(512, 192, (g) => { g.fillStyle = '#8e1d26'; g.fillRect(0, 0, 512, 192); g.strokeStyle = '#ffd25a'; g.lineWidth = 9; g.strokeRect(10, 10, 492, 172); g.fillStyle = '#fff0c8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 54px Georgia, serif'; g.fillText('Zum Bahnhof', 256, 70); g.font = '44px Georgia, serif'; g.fillText('🚂  PolarXpress  ➜', 256, 136); });
      put(new THREE.PlaneGeometry(1.24, 0.465), new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.4 }), 0, 1.1, 0.014, 1, 1, 1, sg);
      put(heap, snow, 0, -0.01, 0, 1.0, 0.17, 0.5, sg); claim(q, 0.8, 0.5);
    }
  }

  // ---------- Laternen ----------
  classic=renew;
  if (!station) {
    for (let d = len - 1.4 - lampBack, k = 0; d > 2.2 && k < 5; d -= 3.1, k++) {
      const q = side(d, (k % 2 ? 1 : -1) * (width(d) / 2 + 0.36)); if (!room(q, 0.3)) continue;
      classic=renew && (style!=='ski' || d<12);
      const { x, y, z } = q;
      put(new THREE.CylinderGeometry(0.045, 0.065, 0.86, 7), wood, x, y + 0.43, z); put(box, dark, x, y + 0.86, z, 0.2, 0.035, 0.2); put(box, warm, x, y + 0.98, z, 0.14, 0.2, 0.14);
      put(new THREE.ConeGeometry(0.17, 0.14, 4), snow, x, y + 1.15, z).rotation.y = Math.PI / 4; put(heap, snow, x, y - 0.015, z, 0.4, 0.09, 0.4);
      put(new THREE.TorusGeometry(0.075, 0.022, 6, 12), red, x, y + 0.72, z).rotation.x = Math.PI / 2;
      glow(x, y + 0.98, z, 1.5, 0.34); pool(x, z, 3.0); lanternSites.push({q,d,block:claim(q, 0.35, 0.3)});
    }
  } else {   // eiserne Bahnhofslaternen auf einer Seite, dazwischen Girlanden mit bunten Lichtern
    const posts = [];
    for (let d = 3.4; d < len - 2.2; d += 3.7) {
      let q = null; for (const o of [0, -0.5, 0.5]) { const c = side(d + o, -(width(d + o) / 2 + 0.42)); if (room(c, 0.28)) { q = c; break; } }
      if (!q) { posts.push(null); continue; }
      const { x, y, z } = q;
      put(new THREE.CylinderGeometry(0.1, 0.14, 0.2, 10), iron, x, y + 0.1, z); put(new THREE.CylinderGeometry(0.04, 0.055, 1.85, 8), iron, x, y + 1.02, z);
      put(box, warm, x, y + 2.08, z, 0.19, 0.24, 0.19); put(box, iron, x, y + 1.94, z, 0.25, 0.035, 0.25); put(new THREE.ConeGeometry(0.2, 0.15, 4), iron, x, y + 2.27, z).rotation.y = Math.PI / 4; put(ball, snow, x, y + 2.34, z, 0.09, 0.05, 0.09);
      for (const k of [-1, 1]) { put(ball, red, x + k * q.p.tx * 0.085, y + 1.72, z + k * q.p.tz * 0.085, 0.075, 0.055, 0.075); put(box, red, x + k * q.p.tx * 0.04, y + 1.6, z + k * q.p.tz * 0.04, 0.03, 0.18, 0.03); }
      put(heap, snow, x, y - 0.015, z, 0.42, 0.09, 0.42);
      glow(x, y + 2.08, z, 1.8, 0.34); pool(x + q.p.nx * 0.8, z + q.p.nz * 0.8, 3.6); lanternSites.push({q,d,block:claim(q, 0.35, 0.25)}); posts.push({ x, y: y + 1.86, z });
    }
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i], b = posts[i + 1]; if (!a || !b) continue;
      for (let j = 1; j < 18; j++) { const t = j / 18, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.38; put(ball, green, x, y, z, 0.075, 0.065, 0.075); if (j % 2) put(ball, bulbs[(j >> 1) % 4], x, y - 0.085, z, 0.036, 0.048, 0.036); }
    }
    classic=false;
    // Zuckerstangen auf der anderen Seite
    const stripes = canvas(32, 128, (g) => { g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, 32, 128); g.fillStyle = '#c8222e'; for (let y = -32; y < 160; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(32, y + 20); g.lineTo(32, y + 31); g.lineTo(0, y + 11); g.fill(); } });
    const candy = lam(0xffffff, { map: stripes, emissive: 0xffffff, emissiveMap: stripes, emissiveIntensity: 0.22 });
    // Bogen: Torus-UVs laufen entlang des Bogens (u) und um den Stab (v), also eigene Textur mit gleicher Streifenteilung
    const arcStripes = canvas(128, 32, (g) => { g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#c8222e'; for (let x = -40; x < 168; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 10, 0); g.lineTo(x + 18, 32); g.lineTo(x + 8, 32); g.fill(); } });
    const candyArc = lam(0xffffff, { map: arcStripes, emissive: 0xffffff, emissiveMap: arcStripes, emissiveIntensity: 0.22 });
    for (let d = 5.2; d < len - 1.8; d += 3.7) {
      const q = side(d, width(d) / 2 + 0.34); if (!room(q, 0.2)) continue;
      const g = new THREE.Group(); g.position.set(q.x, q.y, q.z); g.rotation.y = Math.atan2(q.p.tx, q.p.tz); solid.add(g);
      put(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 8), candy, 0, 0.31, 0, 1, 1, 1, g); put(new THREE.TorusGeometry(0.12, 0.045, 8, 14, Math.PI), candyArc, 0.12, 0.62, 0, 1, 1, 1, g);
      put(heap, snow, 0, -0.01, 0, 0.32, 0.12, 0.32, g); claim(q, 0.25, 0.15);
    }
  }

  classic=false;
  if (renew && paved) {
    // Ein hoher Lichtpunkt pro Arm lässt die Gabelung und die Treppe frei.
    const site=lanternSites.sort((a,b)=>Math.abs(a.d-len*.5)-Math.abs(b.d-len*.5))[0];
    if(site) {
      const {x,y,z}=site.q;
      site.block.reused=true;
      const post=lamp(modern,x,y,z,glowTex,winter.foliageSnow);
      winter.register(post.children[0].geometry,x,z);
    }
  }

  // ---------- Dinge am Wegrand ----------
  const spot = (fracs, off, r) => { for (const f of fracs) for (const o of [off, -off]) { const q = side(len * f, o); if (room(q, r)) return q; } return null; };
  const standing = (q) => { const g = new THREE.Group(); g.position.set(q.x, q.y, q.z); solid.add(g); g.lookAt(q.p.x, q.y, q.p.z); return g; };   // Vorderseite zum Weg
  if (station) {
    const cart = spot([0.66, 0.58, 0.74, 0.5], 2.15, 0.9);
    if (cart) {   // Gepäckkarren mit Koffern
      const g = standing(cart); g.rotateY(Math.PI / 2 + 0.25);
      put(box, wood, 0, 0.42, 0, 0.62, 0.07, 1.1, g); for (const z of [-0.52, 0.52]) put(box, dark, 0, 0.62, z, 0.62, 0.36, 0.05, g);
      for (const x of [-0.36, 0.36]) { put(new THREE.TorusGeometry(0.23, 0.035, 8, 20), iron, x, 0.26, 0.12, 1, 1, 1, g).rotation.y = Math.PI / 2; for (const a of [0, Math.PI / 3, -Math.PI / 3]) put(box, iron, x, 0.26, 0.12, 0.03, 0.44, 0.03, g).rotation.x = a; }
      put(box, iron, 0, 0.2, -0.45, 0.06, 0.4, 0.06, g); put(box, iron, 0, 0.5, 0.85, 0.05, 0.05, 0.62, g).rotation.x = 0.22;
      const cases = [[0x7a3b22, 0, 0.6, -0.18, 0.52, 0.28, 0.62, 0.05], [0x2f5f4a, 0.02, 0.84, -0.2, 0.44, 0.2, 0.48, -0.14], [0x8e1d26, -0.02, 0.57, 0.32, 0.42, 0.22, 0.32, 0.3]];
      for (const [c, x, y, z, sx, sy, sz, ry] of cases) { const k = new THREE.Group(); k.position.set(x, y, z); k.rotation.y = ry; g.add(k); put(box, lam(c), 0, 0, 0, sx, sy, sz, k); for (const zz of [-sz * 0.28, sz * 0.28]) put(box, gold, 0, 0, zz, sx + 0.012, sy + 0.012, 0.035, k); put(box, dark, 0, sy / 2 + 0.03, 0, 0.14, 0.03, 0.04, k); }
      put(box, lam(0xe6b84a), 0.03, 1.03, -0.2, 0.24, 0.16, 0.24, g); put(box, red, 0.03, 1.03, -0.2, 0.25, 0.17, 0.05, g); put(ball, snow, 0, 0.98, -0.33, 0.16, 0.05, 0.12, g);
      claim(cart, 0.95, 0.7);
    }
    const bench = spot([0.42, 0.5, 0.34, 0.8], 2.0, 0.85);
    if (bench) {   // Wartebank
      const g = standing(bench);
      for (const z of [-0.13, 0.02, 0.17]) put(box, wood, 0, 0.42, z, 1.25, 0.045, 0.12, g);
      for (const y of [0.64, 0.82]) put(box, wood, 0, y, -0.23, 1.25, 0.11, 0.045, g);
      for (const x of [-0.56, 0.56]) { put(box, iron, x, 0.21, 0.14, 0.07, 0.42, 0.07, g); put(box, iron, x, 0.46, -0.22, 0.07, 0.92, 0.07, g); put(box, iron, x, 0.57, 0, 0.08, 0.045, 0.45, g); put(ball, gold, x, 0.95, -0.22, 0.055, 0.055, 0.055, g); }
      put(ball, snow, -0.34, 0.47, 0, 0.26, 0.055, 0.18, g); put(ball, snow, 0, 0.9, -0.23, 0.6, 0.045, 0.06, g); put(box, red, 0.32, 0.5, 0.02, 0.34, 0.1, 0.3, g).rotation.y = 0.2;
      claim(bench, 0.9, 0.65);
    }
  } else {   // Schneeball-Laternen: dicht gestapelte Kuppeln, innen brennt eine Kerze und der Schnee leuchtet warm durch
    const snowGlow = new THREE.MeshBasicMaterial({ vertexColors: true }), core = new THREE.MeshBasicMaterial({ color: hot(0xffc46a, 1.7) });
    // Außen matter Schnee im Mondlicht wie die Wälle ringsum, warm wird es nur dort, wo die Kerze hinscheint (Ritzen und Ränder)
    const outer = new THREE.Color(0.27, 0.32, 0.56), mid = new THREE.Color(0.78, 0.42, 0.27), inner = new THREE.Color(1.9, 0.92, 0.27), c = new THREE.Color(), unit = new THREE.SphereGeometry(1, 16, 12);
    for (const [f, o] of [[0.48, 1.45], [0.7, -1.5], [0.14, -1.6]]) {
      const q = spot([f, f + 0.06, f - 0.06], o, 0.34); if (!q) continue;
      classic=renew && (style!=='ski' || len*f<12);
      const balls = [];
      const ballAt = (x, y, z, r) => {
        const g = unit.clone(), P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(N.count * 3), to = new THREE.Vector3(-x, 0.13 - y, -z).normalize(), low = 1 - Math.min(1, y / 0.42);
        const ph = rnd() * 6, tone = 0.9 + rnd() * 0.18, through = 0.04 + rnd() * 0.13;                     // jeder Ball etwas anders: Form, Helligkeit, Durchscheinen
        for (let i = 0; i < N.count; i++) {
          const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), k = nx * to.x + ny * to.y + nz * to.z;      // 1 = zur Kerze gewandt, -1 = Außenseite
          const bump = Math.sin(3.3 * nx + ph) * Math.sin(3.9 * nz + ph * 2) * 0.09 + Math.sin(5.7 * ny + 4.1 * nx - ph) * 0.06 + Math.sin(9 * nz - 7 * ny + ph) * 0.025;
          P.setXYZ(i, P.getX(i) * (1 + bump), P.getY(i) * (1 + bump), P.getZ(i) * (1 + bump));
          c.copy(outer).multiplyScalar(tone * (0.9 + 0.42 * ny + 0.12 * nx + bump * 1.1)).lerp(mid, Math.min(1, smooth(-0.45, 0.55, k) * (0.5 + 0.5 * low) + through * low)).lerp(inner, smooth(0.42, 0.97, k));
          col.set([c.r, c.g, c.b], i * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.scale(r, r * 0.9, r); g.rotateY(rnd() * 0.3 - 0.15); g.translate(x, y, z); balls.push(g);
      };
      for (const [n, r, y, s, shift] of [[10, 0.235, 0.058, 0.08, 0], [8, 0.185, 0.168, 0.078, 0.5], [6, 0.125, 0.265, 0.074, 0.1], [3, 0.065, 0.348, 0.068, 0.55]]) for (let i = 0; i < n; i++) {
        const a = (i + shift) / n * 6.283 + (rnd() - 0.5) * 0.2, k = s * (0.86 + rnd() * 0.24), d = r * (0.95 + rnd() * 0.1);
        ballAt(Math.cos(a) * d, y + (rnd() - 0.5) * 0.028, Math.sin(a) * d, k);
      }
      ballAt((rnd() - 0.5) * 0.03, 0.412, (rnd() - 0.5) * 0.03, 0.062);
      for (const a of [rnd() * 6.283, rnd() * 6.283]) { const r = 0.05 + rnd() * 0.015; put(lumps[0], snow, q.x + Math.cos(a) * 0.41, q.y + 0.03, q.z + Math.sin(a) * 0.41, r, r * 0.9, r); }   // zwei Bälle, die noch danebenliegen
      const dome = new THREE.Mesh(mergeGeometries(balls, false), snowGlow); dome.position.set(q.x, q.y, q.z); (classic ? original : root).add(dome);
      put(ball, core, q.x, q.y + 0.12, q.z, 0.12, 0.15, 0.12, classic ? original : root);
      put(heap, snow, q.x, q.y - 0.015, q.z, 0.6, 0.06, 0.6);
      glow(q.x, q.y + 0.18, q.z, 0.85, 0.22, 0xffa040); pool(q.x, q.z, 2.1); claim(q, 0.36, 0.3);
    }
  }
  classic=false;
  // kleine Tannen und Stechpalmen, locker abwechselnd
  const leaf = lam(0x24553a);
  for (let d = 2.6, k = 0; d < len - 3.4; d += 1.5 + rnd() * 0.9, k++) {
    const q = side(d, (k % 2 ? -1 : 1) * (width(d) / 2 + 0.95 + rnd() * 0.7)); if (!room(q, 0.45)) continue;
    q.y = Math.min(q.y, ...[[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].map(([x, z]) => heightAt(q.x + x, q.z + z) + 0.05));   // am Hang bis zur Talseite eingesunken
    if (rnd() < 0.55) {
      const s = 0.75 + rnd() * 0.55;
      const replace=renew && (style!=='ski' || d<15);
      if(replace) winter.plantFir(modern,q.x,q.y,q.z,.67*s,k);
      classic=replace;
      put(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 7), wood, q.x, q.y + 0.1, q.z);
      const parts = plant('tanne' + k % 3, () => [[0.4, 0.5, 0.38], [0.31, 0.45, 0.64], [0.21, 0.4, 0.89]].flatMap(([r, h, y], i) => [[tierGeo(r, h, 8), green, y, i * 2.1], [tierSnow(r, h, 8, (k + i) % 3), snow, y, i * 2.1]]));
      for (const o of parts) put(o.geometry, o.material, q.x, q.y, q.z, s, s, s, replace ? original : root).rotation.y = k;
      classic=false;
    } else {
      const s = 0.55 + rnd() * 0.16, turn = rnd() * 6.283;
      const parts = plant('busch', () => [[bushGeometry(true), leaf, 0], [bushBerryGeometry(), red, 0], [bushSnowGeometry(), snow, 0.03 / 0.85]]);
      for (const o of parts) put(o.geometry, o.material, q.x, q.y + 0.3 * s, q.z, s, s * 0.85, s, root).rotation.y = turn;
    }
    lean(put(heap, snow, q.x, heightAt(q.x, q.z) - 0.01, q.z, 0.62, 0.07, 0.62), q.x, q.z, 0.4);   // angewehter Schnee am Fuß
    claim(q, 0.45, 0.3);
  }

  // ---------- Fußspuren: zum Häuschen zwei Paar nebeneinander ----------
  {
    const geo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: 0x232b55, transparent: true, opacity: station ? 0.5 : 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const prints = new THREE.Group(); root.add(prints);
    winter?.swap(prints,null);
    for (const [off, size] of station ? [[-0.3, 1], [0.34, 0.9]] : [[-0.43, 1], [0.45, 0.82]]) for (let d = 1.6 + off, k = 0; d < len - 1.2; d += 0.42 * (0.9 + size * 0.1), k++) {
      const q = side(d, off + (k % 2 ? 0.085 : -0.085) + Math.sin(d * 0.9 + off * 4) * 0.05);
      put(geo, mat, q.x, q.y + 0.01, q.z, 0.052 * size, 1, 0.098 * size, prints).rotation.y = Math.atan2(q.p.tx, q.p.tz);
    }
    mergeStatic(prints);   // gut 200 Abdrücke: ein Zeichenaufruf statt je einer
    prints.children.forEach((o) => { o.renderOrder = 3; o.userData.flat = true; });   // nach dem Belag (2), sonst übermalt er sie
    if (pools.length) {
      const lights=new THREE.Mesh(mergeGeometries(pools), poolMat);
      root.add(lights);
      winter?.swap(lights,null);
    }
  }

  if(winter) {
    // Separate Bodenhäufchen und aufgesetzte Schneewälle nur im Original.
    const oldSnow=new THREE.Group(), parts=[];
    root.add(oldSnow);
    solid.traverse(o=>{
      if(o.geometry===heap || o.geometry?.attributes.aFade && o.material===snow) parts.push(o);
    });
    for(const o of parts) oldSnow.attach(o);
    mergeCells(oldSnow,true);
    winter.swap(oldSnow,null);
  }
  if(renew) mergeStatic(original,true);
  mergeCells(solid, true);
  return {
    way, len, width, paved,
    update(t) { glows.forEach((sp, i) => { sp.material.opacity = sp.userData.o * (1 + Math.sin(t * 4.6 + i * 2.1) * 0.1); }); },
    info: () => ({ style, len, pts: way.pts, items: taken.length }),
  };
}
