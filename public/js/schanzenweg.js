// Laternenweg vom Dorf zum Zuschauerbereich der Skisprungschanze (Verlauf und Plätze: PLAETZE.schanzenweg): breiter gewalzter Weg fürs Gehen und fürs Schneemobil,
// Laternen ohne echte Lichtquellen, Abstellplatz, der Auslauf der Schanze mit Banden und Zielbogen und dahinter die Tribüne mit drei Stufen. Dort stehen ein paar Dorfleute,
// schauen den Springern zu und jubeln. wegBoden() legt Weg und Auslauf als ebene Trasse ins Gelände.
// Alles liegt in Stücken (chunk), die nur in Sichtweite gezeichnet werden.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drapeOnGrid, mergeStatic } from './geom.js';
import { buildVillager, raiseArm } from './characters.js';
import { kotaWay } from './kota.js';
import { PLAETZE } from './plaetze.js';
import { createZuschauer } from './zuschauer.js';

const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pick = (a) => a[(Math.random() * a.length) | 0];
const cvs = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
function bake(parts) {   // [Geometrie, Farbe] mit Vertexfarben zu einem Netz
  return mergeGeometries(parts.map(([g, c]) => {
    g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }), false);
}
const box = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), cyl = (r1, r2, h, x, y, z, n = 7) => new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z);
const HOLZ = 0x8a5a34, DUNKEL = 0x5b3820, SCHNEE = 0xf0f5ff, ROT = 0xc4262e, EISEN = 0x3c2a1c, WARM = 0xffe0ee;   // WARM = Schnee im Laternenschein

export const planSchanzenweg = () => { const P = PLAETZE.schanzenweg; return { ...P, way: kotaWay(P.pts.map(([x, z]) => ({ x, z }))), abzweig: kotaWay(P.steg.map(([x, z]) => ({ x, z }))), umriss: umriss(P.auslauf) }; };
// Umriss des Auslaufs als dichte Punktfolge { x, z, nx, nz } (Normale nach außen): oben im Westen los, gerade hinunter, weich in den Kreis, unten herum und im Osten wieder hinauf. halb(z) = halbe Breite
const halb = (A, z) => { const [, kz, R] = A.kreis, w = (A.x1 - A.x0) / 2, c = Math.sqrt(Math.max(0, R * R - (z - kz) ** 2)); if (z >= kz) return c; const d = Math.abs(w - c); return Math.max(w, c) + Math.max(0, 1.5 - d) ** 2 / 6; };
function umriss(A) {
  const [kx, kz, R] = A.kreis, L = []; for (let z = A.z0; z < kz; z += 0.25) L.push([kx - halb(A, z), z]); for (let k = 0; k <= 176; k++) { const a = -Math.PI / 2 + Math.PI * k / 176; L.push([kx + Math.sin(a) * R, kz + Math.cos(a) * R]); } for (let z = kz - 0.25; z >= A.z0 - 0.01; z -= 0.25) L.push([kx + halb(A, z), z]);
  return L.map(([x, z], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x, z, nx: -dz / l, nz: dx / l }; });
}

/** Trasse im Gelände: base(x, z) = Boden vorher, rail(x, z) = Abstand zum Gleis. Ergebnis f(x, z, h) → neue Höhe; f.on(x, z) = dort wird überhaupt etwas verändert.
    Der Weg ist quer eben und längs höchstens boden.steil geneigt, bergseitig Einschnitt, talseitig Damm, beides läuft weich aus; am Gleis und am Dorfrand bleibt der Boden. */
export function wegBoden(base, rail) {
  const { way, boden: K, auslauf: A } = planSchanzenweg(), [X0, X1, Z0, Z1] = A.pad, [KX, KZ, KR] = A.kreis, RAND = K.rand;
  const flach = (x, z, h) => { const d = Math.min(Math.hypot(Math.max(X0 - x, 0, x - X1), Math.max(0, z - Z1)), Math.max(0, Math.hypot(x - KX, z - KZ) - KR - 5)); return d >= A.rand || z <= Z0 ? h : h + (A.y - h) * (1 - ss(0, A.rand, d)) * ss(Z0, Z0 + 5, z); };   // hangaufwärts bleibt das Profil der Schanze
  // Längsprofil in Metern: Mittel aus „nur abtragen“ und „nur auffüllen“ (beide halten die Höchstneigung ein), geglättet; feste Höhen am Anfang, am Gleis (dort 5 m eben) und am Auslauf
  const N = Math.ceil(way.len), P = Array.from({ length: N + 1 }, (_, i) => way.at(i)), h0 = P.map((p) => flach(p.x, p.z, base(p.x, p.z))), g = K.steil;
  let iR = 0, best = 1e9; P.forEach((p, i) => { const d = rail(p.x, p.z); if (d < best) { best = d; iR = i; } });
  const fest = [[0, h0[0], 12], [iR, h0[iR], 5], [N, A.y, 9]], halte = (H, k = 1) => H.map((h, i) => { for (const [j, y, m] of fest) { const w = g * k * Math.max(0, Math.abs(i - j) - m); h = Math.max(y - w, Math.min(y + w, h)); } return h; });
  const lo = halte(h0), hi = lo.slice(); for (let i = 1; i <= N; i++) { lo[i] = Math.min(lo[i], lo[i - 1] + g); hi[i] = Math.max(hi[i], hi[i - 1] - g); } for (let i = N - 1; i >= 0; i--) { lo[i] = Math.min(lo[i], lo[i + 1] + g); hi[i] = Math.max(hi[i], hi[i + 1] - g); }
  const mid = lo.map((h, i) => (h + hi[i]) / 2), Y = halte(mid.map((_, i) => { let a = 0, w = 0; for (let k = -9; k <= 9; k++) { const q = Math.exp(-k * k / 24); a += q * mid[Math.max(0, Math.min(N, i + k))]; w += q; } return a / w; }), 1.06);
  const CELL = 8, grid = new Map(), key = (i, j) => i * 1000 + j;   // Raster: welche Wegstücke liegen in der Nähe
  for (let i = 0; i < N; i++) { const a = P[i], b = P[i + 1]; for (let u = Math.floor((Math.min(a.x, b.x) - RAND) / CELL); u <= Math.floor((Math.max(a.x, b.x) + RAND) / CELL); u++) for (let v = Math.floor((Math.min(a.z, b.z) - RAND) / CELL); v <= Math.floor((Math.max(a.z, b.z) + RAND) / CELL); v++) { const k = key(u, v); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } }
  const nah = (x, z) => {
    const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!list) return null; let bd = RAND * RAND, bi = -1, bt = 0;
    for (const i of list) { const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))), q = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2; if (q < bd) { bd = q; bi = i; bt = t; } }
    return bi < 0 ? null : { d: Math.sqrt(bd), i: bi, y: Y[bi] + (Y[bi + 1] - Y[bi]) * bt };
  };
  const imAuslauf = (x, z) => x > X0 - A.rand && x < Math.max(X1, KX + KR + 5) + A.rand && z > Z0 && z < Math.max(Z1, KZ + KR + 5) + A.rand;
  const f = (x, z, h) => {
    if (x < 20 || z > 5 || z < -110) return h; if (imAuslauf(x, z)) h = flach(x, z, h);
    const q = nah(x, z); if (!q) return h;
    let w = 1 - ss(K.eben, RAND, q.d); if (q.i < 14) w *= ss(4, 14, q.i); if (Math.abs(q.i - iR) < 24) w *= ss(2.6, 4.4, rail(x, z)); return h + (q.y - h) * w;
  };
  f.on = (x, z) => x >= 20 && z <= 5 && z >= -110 && (imAuslauf(x, z) || !!nah(x, z)); f.gleis = iR; f.profil = Y; return f;
}

/** env: free(x, z, r) = dort darf eine Laterne stehen; rail(x, z) = Abstand zum Gleis; fein(x0, x1, z0, z1) = dort liegt feiner Boden; jump = Schanze (skisprung.js) */
export function createSchanzenweg(env) {
  const { scene, camera, player, meshH, glowTex, playerBlockers, free, rail, fein, jump, springer, say, audio } = env, plan = planSchanzenweg(), { way, abzweig, breite: B, platz, tribuene: T, auslauf: A } = plan, H = (x, z) => meshH(x, z);
  const BLICK = { x: 203, z: -216 }, ring = (grad, ab) => { const a = grad * Math.PI / 180, [x, z, r] = A.kreis; return [x + Math.sin(a) * (r + ab), z + Math.cos(a) * (r + ab)]; };   // ring: Platz ab Meter außerhalb der runden Bande
  const chunks = [], fern = [];   // { g, x, z, r }; fern = einzelne Gruppen anderer Module, die nur in Sichtweite gezeichnet werden (geparkte Mobile)
  const chunk = (x, z, r) => { const g = new THREE.Group(); scene.add(g); const c = { g, x, z, r }; chunks.push(c); return c; };
  const glowMat = new Map(), glow = (g, x, y, z, s, o) => { let m = glowMat.get(o); if (!m) glowMat.set(o, (m = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb050, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }))); const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.set(s, s, 1); g.add(sp); };
  const solid = lam(0xffffff, { vertexColors: true }), wallMat = lam(0xffffff, { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), warm = new THREE.MeshBasicMaterial({ color: hot(0xffc766, 1.9) });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending });   // ohne polygonOffset: sonst schiene der Lichtfleck durch Schneehügel, Wälle und Pfostenfüße

  // Auflage auf dem gezeichneten Boden: auf feinem Boden (0,5 m) auch in dessen Dreiecke zerlegt, sonst stäche er durch
  function auflage(src, lift) {
    src.computeBoundingBox(); const b = src.boundingBox, X = meshH.axis; if (!fein(b.min.x, b.max.x, b.min.z, b.max.z)) return drapeOnGrid(src, X, meshH, lift);
    const lo = Math.min(b.min.x, b.min.z), hi = Math.max(b.max.x, b.max.z), ax = []; for (let i = 0; i < X.length - 1; i++) if (X[i + 1] >= lo && X[i] <= hi) for (let v = X[i]; v < X[i + 1] - 1e-6; v += 0.5) ax.push(v); ax.push(ax.at(-1) + 0.5); return drapeOnGrid(src, ax, meshH, lift);
  }

  // ---- Belag: gewalzter Schnee mit Raupenrillen, an den Rändern ausgefranst; deckungsgleich auf dem Bodengitter ----
  const tex = cvs(256, 256, (g, w, h) => {
    g.fillStyle = '#cfd8ee'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(120,136,186,.28)'; for (const x of [58, 152]) g.fillRect(x, y, 46, 3); }   // Kettenspur des Schneemobils
    for (let i = 0; i < 240; i++) { g.fillStyle = i % 3 ? 'rgba(244,248,255,.5)' : 'rgba(120,132,176,.25)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 1 + Math.random() * 4, 0, 0, 7); g.fill(); }
    const im = g.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.min(x, w - 1 - x) / (w - 1), n = 0.03 * Math.sin(y * 0.147) + 0.02 * Math.sin(y * 0.393); im.data[(y * w + x) * 4 + 3] = 242 * ss(0.01, 0.14 + n, u); } g.putImageData(im, 0, 0);
  }); tex.wrapT = THREE.RepeatWrapping;
  const belag = lam(0xffffff, { map: tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0x1a2448, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const side = (d, off) => { const p = way.at(d); return { x: p.x + p.nx * off, z: p.z + p.nz * off, p }; };
  function flaeche(g, pos, uv, idx, fade) {
    const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); src.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); src.setIndex(idx);
    const dg = auflage(src, 0.04), P = dg.attributes.position, col = []; for (let i = 0; i < P.count; i++) col.push(1, 1, 1, fade ? fade(P.getX(i), P.getZ(i)) : 1);
    dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); const m = new THREE.Mesh(dg, belag); m.renderOrder = 2; g.add(m);
  }
  const STUECK = 40, n = Math.ceil(way.len / STUECK), segs = [];
  for (let k = 0; k < n; k++) {
    const d0 = way.len * k / n, d1 = way.len * (k + 1) / n, mid = way.at((d0 + d1) / 2), c = chunk(mid.x, mid.z, STUECK / 2 + 4), N = Math.ceil((d1 - d0) / 1.2), pos = [], uv = [], idx = []; segs.push({ d0, d1, c });
    for (let i = 0; i <= N; i++) { const d = d0 + (d1 - d0) * i / N; for (const [o, u] of [[-0.5, 0], [0, 0.5], [0.5, 1]]) { const q = side(d, o * B); pos.push(q.x, 0, q.z); uv.push(u, d / 3); } if (i < N) for (const a of [i * 3, i * 3 + 1]) idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    flaeche(c.g, pos, uv, idx, (x, z) => ss(0, 2.5, Math.hypot(x - way.a.x, z - way.a.z)) * ss(0, 2.5, Math.hypot(x - way.b.x, z - way.b.z)));
    // niedrige Schneewälle an den Rändern, am Gleis und an beiden Enden offen
    const wall = [];
    for (const s of [-1, 1]) {
      let run = []; const M = 5, flush = () => { if (run.length > 8 || (run.length > 2 && (run[0] === d0 && k || run.at(-1) >= d1 && k < n - 1))) { const p = [], ix = [], L = run.length, vorn = run[0] === d0 && k > 0, hinten = run.at(-1) >= d1 && k < n - 1; run.forEach((d, i) => { const e = (vorn ? 1 : ss(0, 5, i)) * (hinten ? 1 : ss(0, 5, L - 1 - i)), h = (0.13 + 0.05 * Math.sin(d * 1.3 + s) + 0.03 * Math.sin(d * 3.1)) * e; for (let j = 0; j <= M; j++) { const t = j / M, q = side(d, s * (B / 2 - 0.12 + 0.75 * t)); p.push(q.x, H(q.x, q.z) - 0.02 - 0.14 * (1 - e) + h * Math.sin(Math.PI * t), q.z); } if (i < L - 1) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ix.push(...(s > 0 ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1])); } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(8) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); } wall.push([g, SCHNEE]); } run = []; };
      for (let i = 0, m = Math.round((d1 - d0) / 0.5); i <= m; i++) { const d = i === m ? d1 : d0 + (d1 - d0) * i / m; const q = side(d, s * B / 2); if (d < 3 || d > way.len - 2 || Math.abs(q.z - platz.z) < platz.t / 2 && q.x < way.at(d).x || abzweig.pts.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 2) || rail(q.x, q.z) < 4 || q.x > T.x0 - 2.2 && q.z < T.z1 + 3 || !free(q.x, q.z, 0.3)) flush(); else run.push(d); }
      flush();
    }
    if (wall.length) c.g.add(new THREE.Mesh(bake(wall), wallMat));
  }

  // ---- Laternen: hohe Pfosten, abwechselnd links und rechts, keine echten Lichtquellen ----
  const lamps = [];
  // Schneehügel um den Pfosten: jeder Punkt folgt dem gezeichneten Boden, am Hang steht so kein Rand in der Luft
  const haufen = (x, z) => { const g = new THREE.SphereGeometry(0.42, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = x + p.getX(i), v = z + p.getZ(i); p.setXYZ(i, u, H(u, v) - 0.03 + p.getY(i) * 0.36, v); } g.computeVertexNormals(); return g; };
  function laterne(c, x, z, h = 2.15) {
    const y = H(x, z); c.parts.push([cyl(0.055, 0.08, h + 0.3, x, y + h / 2 - 0.15, z), HOLZ], [box(0.3, 0.05, 0.3, x, y + h, z), EISEN], [new THREE.ConeGeometry(0.27, 0.2, 4).rotateY(Math.PI / 4).translate(x, y + h + 0.44, z), SCHNEE], [new THREE.TorusGeometry(0.1, 0.03, 5, 10).rotateX(Math.PI / 2).translate(x, y + h - 0.2, z), ROT], [haufen(x, z), WARM]);
    c.warm.push(box(0.2, 0.28, 0.2, x, y + h + 0.17, z)); c.pools.push(auflage(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2).translate(x, 0, z), 0.004)); glow(c.c.g, x, y + h + 0.17, z, 2.3, 0.36);
    playerBlockers.push({ x, z, r: 0.16 }); lamps.push({ x, z });
  }
  for (const s of segs) Object.assign(s, { parts: [], warm: [], pools: [] });
  for (let d = 6, k = 0; d < way.len - 8; d += plan.laterne, k++) {
    let done = false;
    for (const dd of [0, 2, -2, 4]) { for (const sd of k % 2 ? [1, -1] : [-1, 1]) {
      const q = side(d + dd, sd * (B / 2 + 2.3)); if (rail(q.x, q.z) < 4.5 || Math.abs(q.z - platz.z) < platz.t / 2 + 1 && Math.abs(q.x - platz.x) < 8 || !free(q.x, q.z, 0.4) || [...way.pts, ...abzweig.pts].some((p) => Math.hypot(p.x - q.x, p.z - q.z) < B / 2 + 0.4) || q.x > T.x0 - 0.8) continue;
      laterne(segs.find((s) => d + dd <= s.d1) || segs.at(-1), q.x, q.z); done = true; break;
    } if (done) break; }
  }

  // ---- Zuschauerbereich: Abstellplatz, Auslauf und Tribüne ----
  const U = chunk(196, -84, 26), seat = { c: U, parts: [], warm: [], pools: [] }; segs.push(seat);
  { const { x, z, b, t } = platz, N = 6, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) for (const [o, u] of [[-0.5, 0], [0, 0.5], [0.5, 1]]) { const q = z - t / 2 + t * i / N, w = way.pts.reduce((a, p) => (Math.abs(p.z - q) < Math.abs(a.z - q) ? p : a)).x; pos.push(o > 0 && Math.abs(q - z) < t / 2 - 0.5 ? w - B / 2 + 0.7 : x + o * (b + 1), 0, q); uv.push(u, i * t / N / 3); }   // zum Weg hin offen
    for (let i = 0; i < N; i++) for (const a of [i * 3, i * 3 + 1]) idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    flaeche(U.g, pos, uv, idx, (_, q) => ss(0, 1.5, t / 2 - Math.abs(q - z)));
    for (let i = 0; i <= 4; i++) { const q = z - t / 2 + t * i / 4, px = x - b / 2, y = H(px, q); seat.parts.push([box(0.13, 1.1, 0.13, px, y + 0.4, q), DUNKEL], [box(0.2, 0.07, 0.2, px, y + 0.98, q), SCHNEE]); playerBlockers.push({ x: px, z: q, r: 0.3 }); if (i < 4) { const y1 = H(px, q + t / 4), g = new THREE.BoxGeometry(0.08, 0.12, t / 4).rotateX(-Math.atan2(y1 - y, t / 4)).translate(px, (y + y1) / 2 + 0.7, q + t / 8); seat.parts.push([g, HOLZ]); for (const f of [0.33, 0.67]) playerBlockers.push({ x: px, z: q + t / 4 * f, r: 0.35 }); } }
    laterne(seat, x - b / 2 + 0.5, z - t / 2 - 0.7); laterne(seat, x - b / 2 + 0.5, z + t / 2 + 0.7);
    schild(U.g, x - b / 2 + 0.35, z, Math.PI / 2, '🏍️ Abstellplatz', 1.5); }
  // Schild an zwei Pfosten bzw. einem Pfosten, Vorderseite nach yaw
  function schild(g, x, z, yaw, text, w = 1.7, hoch = 1.5) {
    const y = H(x, z), t = cvs(512, 128, (c) => { c.fillStyle = '#2a3a6e'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#ffe9b0'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 116); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let px = 60; do c.font = `bold ${px}px Georgia, serif`; while (c.measureText(text).width > 460 && (px -= 3) > 24); c.fillText(text, 256, 68); });
    const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = yaw; g.add(s);
    s.add(new THREE.Mesh(bake([[box(0.11, hoch + 0.4, 0.11, 0, hoch / 2 - 0.05, 0), HOLZ], [box(0.18, 0.07, 0.18, 0, hoch + 0.18, 0), SCHNEE], [box(w + 0.08, w / 4 + 0.08, 0.05, 0, hoch - 0.1, 0.07), DUNKEL]]), solid));
    const m = new THREE.MeshBasicMaterial({ map: t }), b = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), m); b.position.set(0, hoch - 0.1, 0.1); s.add(b);
    playerBlockers.push({ x, z, r: 0.18 }); return s;
  }
  { const q = side(3.4, -(B / 2 + 1.9)), p = q.p; schild(segs[0].c.g, q.x, q.z, Math.atan2(-p.tx, -p.tz), '🎿 Skisprung'); }   // Wegweiser am Ringweg, zum Dorf gedreht

  // Abzweig zum Tor des Auslaufs
  { const pos = [], uv = [], idx = [], N = Math.ceil(abzweig.len / 1.2); for (let i = 0; i <= N; i++) { const p = abzweig.at(abzweig.len * i / N); for (const [o, u] of [[-0.5, 0], [0, 0.5], [0.5, 1]]) { pos.push(p.x + p.nx * o * 3, 0, p.z + p.nz * o * 3); uv.push(u, abzweig.len * i / N / 3); } if (i < N) for (const a of [i * 3, i * 3 + 1]) idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    flaeche(U.g, pos, uv, idx, (x, z) => ss(0, 2, Math.hypot(x - abzweig.a.x, z - abzweig.a.z)) * ss(0, 1.5, Math.hypot(x - abzweig.b.x, z - abzweig.b.z))); }

  // ---- Präparierte Bahn: vom Aufsprunghang bis in den Auslauf, deutlich heller als der Schnee daneben, mit blauen Randstreifen ----
  { const bahn = cvs(256, 128, (g, w, h) => { g.fillStyle = '#eef4ff'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(140,162,222,${x % 8 ? 0.2 : 0.32})`; g.fillRect(x, 0, 1.5, h); } g.fillStyle = 'rgba(47,111,214,.6)'; for (const x of [9, w - 14]) g.fillRect(x, 0, 5, h); const im = g.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) im.data[(y * w + x) * 4 + 3] = 238 * ss(0, 5, Math.min(x, w - 1 - x)); g.putImageData(im, 0, 0); }); bahn.wrapT = THREE.RepeatWrapping;
    const mat = lam(0xffffff, { map: bahn, vertexColors: true, transparent: true, depthWrite: false, emissive: 0x3c4c7c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), xm = (A.x0 + A.x1) / 2, zA = -214, zU = A.kreis[1] - 11;   // zU: ab hier weitet sich der Auslauf
    for (const [z0, z1] of [[zU, -112], [-112, -164], [-164, zA]]) {   // [unten, oben]
      const pos = [], uv = [], idx = [], N = 12; for (let i = 0; i <= N; i++) { const z = z0 + (z1 - z0) * i / N, hw = 9.3 + 0.6 * ss(-112, A.z0, z); for (const u of [0, 0.5, 1]) { pos.push(xm + (u * 2 - 1) * hw, 0, z); uv.push(u, z / 8); } if (i < N) for (const a of [i * 3, i * 3 + 1]) idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
      const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); src.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); src.setIndex(idx); const dg = auflage(src, 0.03), P = dg.attributes.position, col = []; for (let i = 0; i < P.count; i++) col.push(1, 1, 1, ss(zA, zA + 8, P.getZ(i)));
      dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); const c = chunk(xm, (z0 + z1) / 2, Math.abs(z1 - z0) / 2 + 9), m = new THREE.Mesh(dg, mat); m.renderOrder = 1; c.g.add(m);
    }
    // Rund unten: gleiche Rillen ohne Randstreifen als Fläche bis an die Bande, der blaue Streifen läuft als Ring innen an der Bande weiter
    const rund = cvs(256, 64, (g, w, h) => { g.fillStyle = '#eef4ff'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(140,162,222,${x % 8 ? 0.2 : 0.32})`; g.fillRect(x, 0, 1.5, h); } }); rund.wrapS = rund.wrapT = THREE.RepeatWrapping;
    const rundC = chunk(A.kreis[0], A.kreis[1], A.kreis[2] + 2), teil = (pos, uv, idx, mt, ord, lift) => { const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); src.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); src.setIndex(idx); const dg = auflage(src, lift); dg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(dg.attributes.position.count * 4).fill(1), 4)); const m = new THREE.Mesh(dg, mt); m.renderOrder = ord; rundC.g.add(m); };
    { const pos = [], uv = [], idx = [], Z = []; for (let z = zU; z < A.z1 - 0.3; z += 1) Z.push(z); Z.push(A.z1 - 0.12); Z.forEach((z, i) => { const w = halb(A, z) - 0.1; for (const u of [-1, 0, 1]) { pos.push(xm + u * w, 0, z); uv.push(0.5 + u * w / 20, z / 8); } if (i) for (const o of [0, 1]) { const a = (i - 1) * 3 + o; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } }); const mr = mat.clone(); mr.map = rund; teil(pos, uv, idx, mr, 1, 0.03); }
    { const pos = [], uv = [], idx = []; plan.umriss.filter((q) => q.z >= zU - 0.01).filter((_, i, L) => i % 3 === 0 || i === L.length - 1).forEach((q, i) => { for (const o of [-0.95, -0.5]) { pos.push(q.x + q.nx * o, 0, q.z + q.nz * o); uv.push(0, 0); } if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); teil(pos, uv, idx, lam(0x5f8fe0, { transparent: true, opacity: 0.75, depthWrite: false, emissive: 0x1c3c7c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 2, 0.04); } }

  // ---- Auslauf: Banden mit Tannengirlande und Lichterkette, Tor im Westen, am Ende Schneewall und Zielbogen ----
  const birnen = (list, a, b, durch, n) => { for (let i = 0; i <= n; i++) { const t = i / n; list.push(new THREE.OctahedronGeometry(0.075).translate(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * durch * t * (1 - t), a[2] + (b[2] - a[2]) * t)); } };
  const halt = (x0, z0, x1, z1, r = 0.4) => { for (let k = 0, q = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5); k <= q; k++) playerBlockers.push({ x: x0 + (x1 - x0) * k / q, z: z0 + (z1 - z0) * k / q, r }); };
  { const P = seat.parts, GRUEN = 0x1f5a41, CREME = 0xf6efe0;
    const bande = (x0, z0, x1, z1, von = 0, ende = true) => {   // von = laufendes Feld (Farbwechsel), ende = Pfosten am Schluss
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2)), ry = Math.atan2(x1 - x0, z1 - z0);
      for (let k = 0; k < n; k++) {
        const x = x0 + (x1 - x0) * (k + 0.5) / n, z = z0 + (z1 - z0) * (k + 0.5) / n, a = [x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n], b = [x0 + (x1 - x0) * (k + 1) / n, z0 + (z1 - z0) * (k + 1) / n], ya = H(...a), yb = H(...b), y = (ya + yb) / 2, rx = -Math.atan2(yb - ya, L / n);
        const teil = (w, h, d, c, dy) => P.push([new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y + dy, z), c]);
        teil(0.09, 0.95, L / n + 0.03, (k + von) % 2 ? CREME : ROT, 0.42); teil(0.17, 0.09, L / n, SCHNEE, 0.93); teil(0.15, 0.14, L / n, GRUEN, 0.8);
        P.push([box(0.13, 1.25, 0.13, a[0], ya + 0.42, a[1], ry), DUNKEL]); birnen(seat.warm, [a[0], ya + 1.02, a[1]], [b[0], yb + 1.02, b[1]], 0.06, 4);
      }
      if (ende) P.push([box(0.13, 1.25, 0.13, x1, H(x1, z1) + 0.42, z1, ry), DUNKEL]); halt(x0, z0, x1, z1);
    };
    // Bandenzug entlang des Umrisses, unterbrochen am Tor (Westen) und am Durchgang zum Springerlift (Osten); torW = die beiden Enden am Westtor
    const [tz, tb] = A.tor, [oz, ob] = A.torOst, zuege = [[]], torW = []; for (const q of plan.umriss) { const west = q.x < A.kreis[0]; if (Math.abs(q.z - (west ? tz : oz)) < (west ? tb : ob)) { if (zuege.at(-1).length) zuege.push([]); } else zuege.at(-1).push(q); }
    torW.push(zuege[0].at(-1), zuege[1][0]); let feld = 0;
    for (const Q of zuege) {
      const S = [0]; for (let i = 1; i < Q.length; i++) S.push(S[i - 1] + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].z - Q[i - 1].z)); const n = Math.max(1, Math.round(S.at(-1) / 2)), E = Array.from({ length: n + 1 }, (_, k) => { const i = S.findIndex((v) => v >= S.at(-1) * k / n - 1e-6); return Q[i < 0 ? Q.length - 1 : i]; });
      for (let k = 0; k < n; k++) bande(E[k].x, E[k].z, E[k + 1].x, E[k + 1].z, feld++, k === n - 1);
    }
    // Laternen an den Banden, Zielbogen am Ende, Torbogen im Westen
    for (const z of [-97, -84]) laterne(seat, A.x1 + 0.7, z, 2.6); laterne(seat, A.x0 - 0.7, -98.5, 2.6); for (const w of [-68, -38, -10, 17, 43, 70]) laterne(seat, ...ring(w, 0.8), 2.6);
    const bogen = (x0, z0, x1, z1, h, text, tw, yaw) => {
      const ry = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, L = Math.hypot(x1 - x0, z1 - z0), y = Math.min(H(x0, z0), H(x1, z1)), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      for (const [x, z] of [[x0, z0], [x1, z1]]) { P.push([box(0.3, h + 0.6, 0.3, x, y + h / 2 - 0.3, z, ry), ROT], [box(0.4, 0.14, 0.4, x, y + h + 0.06, z, ry), SCHNEE], [box(0.36, 0.3, 0.36, x, y + 0.6, z, ry), CREME], [box(0.36, 0.3, 0.36, x, y + h * 0.62, z, ry), CREME]); playerBlockers.push({ x, z, r: 0.45 }); }
      P.push([box(L, 0.24, 0.24, mx, y + h - 0.3, mz, ry), DUNKEL], [box(L, 0.1, 0.3, mx, y + h - 0.13, mz, ry), SCHNEE], [box(L, 0.18, 0.32, mx, y + h - 0.46, mz, ry), GRUEN]);
      const f = Math.max(1, Math.round(L / 4)); for (let k = 0; k < f; k++) birnen(seat.warm, [x0 + (x1 - x0) * k / f, y + h - 0.55, z0 + (z1 - z0) * k / f], [x0 + (x1 - x0) * (k + 1) / f, y + h - 0.55, z0 + (z1 - z0) * (k + 1) / f], 0.4, 10);
      const t = cvs(1024, 160, (c, w, hh) => { c.fillStyle = '#2a3a6e'; c.fillRect(0, 0, w, hh); c.strokeStyle = '#ffe9b0'; c.lineWidth = 9; c.strokeRect(8, 8, w - 16, hh - 16); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let px = 100; do c.font = `bold ${px}px Georgia, serif`; while (c.measureText(text).width > w - 90 && (px -= 4) > 40); c.fillText(text, w / 2, hh / 2 + 6); }), m = new THREE.MeshBasicMaterial({ map: t }), th = tw * 160 / 1024;
      P.push([new THREE.BoxGeometry(tw + 0.16, th + 0.16, 0.1).rotateY(yaw).translate(mx, y + h + th / 2 - 0.1, mz), DUNKEL]); for (const o of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), m); b.position.set(mx + Math.sin(yaw + o) * 0.06, y + h + th / 2 - 0.1, mz + Math.cos(yaw + o) * 0.06); b.rotation.y = yaw + o; U.g.add(b); }
    };
    bogen(A.kreis[0] - 6, A.z1 + 2.5, A.kreis[0] + 6, A.z1 + 2.5, 4.6, '★ SKISPRUNG ★', 8.4, 0);
    { const [a, b] = torW; bogen(a.x, a.z, b.x, b.z, 3, 'Auslauf', 2.6, Math.atan2(b.z - a.z, a.x - b.x)); }
  }

  // ---- Tribüne: drei Stufen hinter der Westbande, nach hinten ansteigend, Blick den Hang hinauf; an beiden Enden Treppen; helles Holz, Lichterketten an hohen Pfosten ----
  const nS = T.y.length, tief = (T.x1 - T.x0) / nS, TR = 1.5, y00 = A.y, stufen = T.y.map((y, i) => ({ i, y: y00 + y, x1: T.x1 - tief * i, x0: T.x1 - tief * (i + 1) }));
  const hell = lam(0xffffff, { vertexColors: true, emissive: 0x4a3420 }), tri = { c: U, parts: [], mat: hell }, BRETT = [0xc99255, 0xba8448];
  { const P = tri.parts, L = T.z1 - T.z0, zm = (T.z0 + T.z1) / 2;
    for (const s of stufen) {
      const w = tief, x = (s.x0 + s.x1) / 2, h = s.y - y00, li = L - 2 * TR;
      for (let k = 0; k < 6; k++) P.push([box(w / 6 - 0.03, 0.07, li, s.x0 + w * (k + 0.5) / 6, s.y - 0.035, zm), BRETT[k % 2]]);
      P.push([box(0.08, h + 0.3, li, s.x1 - 0.05, y00 + h / 2 - 0.2, zm), 0xa8743c], [box(0.1, 0.05, li, s.x1 - 0.05, s.y + 0.012, zm), SCHNEE]);
      const n = Math.max(1, Math.round(h / 0.2)); for (const e of [-1, 1]) for (let k = 0; k < n; k++) { const y = h * (k + 1) / n, d = TR / n, z = (e < 0 ? T.z0 : T.z1) - e * (d * (k + 0.5)); P.push([box(w - 0.04, y + 0.2, d, x, y00 + y / 2 - 0.1, z), k % 2 ? 0xa8743c : 0x9a6a36], [box(w - 0.2, 0.03, d * 0.7, x, y00 + y + 0.012, z), SCHNEE]); }   // Treppen
      if (s.i) { P.push([box(0.42, 0.08, li - 1.2, s.x0 + 0.32, s.y + 0.46, zm), 0xc4463c], [box(0.28, 0.42, li - 1.5, s.x0 + 0.32, s.y + 0.21, zm), 0x8a5a34]); halt(s.x0 + 0.3, T.z0 + TR + 0.7, s.x0 + 0.3, T.z1 - TR - 0.7, 0.36); }   // Bänke
    }
    P.push([box(0.08, T.y.at(-1) + 0.3, L - 2 * TR, T.x0 + 0.04, y00 + T.y.at(-1) / 2 - 0.2, zm), 0xa8743c]);
    // Rückwand als Geländer, oben Pfosten mit Lichterketten bis zur Bande
    const yo = stufen.at(-1).y, m = 6; for (let k = 0; k <= m; k++) { const z = T.z0 + TR + (L - 2 * TR) * k / m; P.push([box(0.1, 1.15, 0.1, T.x0 + 0.08, yo + 0.5, z), DUNKEL]); } for (const h of [0.35, 0.7, 1.05]) P.push([box(h > 1 ? 0.12 : 0.05, 0.08, L - 2 * TR, T.x0 + 0.08, yo + h, zm), 0xa8743c]);
    P.push([box(0.14, 0.05, L - 2 * TR, T.x0 + 0.08, yo + 1.12, zm), SCHNEE]); halt(T.x0 + 0.05, T.z0, T.x0 + 0.05, T.z1, 0.36);
    const pf = [T.z0 + TR, zm, T.z1 - TR]; for (const z of pf) { P.push([box(0.12, 3.6, 0.12, T.x0 + 0.08, yo + 1.6, z), ROT], [box(0.12, 4.2, 0.12, T.x1 - 0.1, y00 + 2, z), ROT], [box(0.2, 0.08, 0.2, T.x0 + 0.08, yo + 3.42, z), SCHNEE], [box(0.2, 0.08, 0.2, T.x1 - 0.1, y00 + 4.14, z), SCHNEE]); playerBlockers.push({ x: T.x1 - 0.1, z, r: 0.38 }); birnen(seat.warm, [T.x0 + 0.08, yo + 3.35, z], [T.x1 - 0.1, y00 + 4.05, z], 0.35, 14); glow(U.g, (T.x0 + T.x1) / 2, yo + 2.9, z, 4.5, 0.2); }
    for (const [x, y] of [[T.x0 + 0.08, yo + 3.35], [T.x1 - 0.1, y00 + 4.05]]) for (let k = 0; k < 2; k++) birnen(seat.warm, [x, y, pf[k]], [x, y, pf[k + 1]], 0.4, 12);
    for (let k = 0; k < 16; k++) { const z = T.z0 + TR + (L - 2 * TR) * (k + 0.5) / 16, v = [0, 0, 0.18, 0, 0, -0.18, 0, -0.34, 0], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...v, ...v.slice(3, 6), ...v.slice(0, 3), ...v.slice(6)], 3)); g.computeVertexNormals(); g.translate(T.x0 - 0.02, yo + 0.98, z); P.push([g, [ROT, 0xf6f3ec, 0x2f7de0][k % 3]]); }   // Wimpel zum Weg hin
  }
  segs.push({ ...tri, warm: [], pools: [] });
  schild(U.g, T.x0 - 0.35, T.z1 + 1.1, -Math.PI / 2 + 0.7, '👏 Zuschauer', 1.6, 1.8); schild(U.g, A.kreis[0] - halb(A, A.tor[0] + A.tor[1] + 1.4) + 0.5, A.tor[0] + A.tor[1] + 1.4, Math.PI / 2, '🏘️ Zum Dorf', 1.5, 1.9);

  for (const s of segs) {
    if (s.parts.length) s.c.g.add(new THREE.Mesh(bake(s.parts), s.mat || solid)); if (s.warm.length) s.c.g.add(new THREE.Mesh(mergeGeometries(s.warm.map((g) => (g.index ? g.toNonIndexed() : g))), warm));
    if (s.pools.length) { const m = new THREE.Mesh(mergeGeometries(s.pools), poolMat); m.renderOrder = 3; s.c.g.add(m); }
  }
  // Höhe über dem Boden auf den Stufen; an den Enden steigt sie über die Treppen an
  function floor(x, z) { const w = wall(x, z); if (w) return w; if (x < T.x0 || x > T.x1 || z < T.z0 || z > T.z1) return 0; const s = stufen.find((q) => x >= q.x0); return Math.max(0, (s || stufen.at(-1)).y - H(x, z)) * Math.min(1, Math.min(z - T.z0, T.z1 - z) / TR); }

  // ---- Zuschauer ----
  // Rund um den Auslauf: lockere Gruppen hinter der Bande (zuschauer.js), Winkel in Grad von Süden aus, nach Osten positiv; Tor im Westen und Durchgang zum Lift bleiben frei
  // Sie stehen auf einem flachen Schneewall, so sieht man über die Bande; wall(x, z) = seine Höhe (auch zum Drüberlaufen)
  const wall = (x, z) => { const [kx, kz, R] = A.kreis, r = Math.hypot(x - kx, z - kz) - R; if (r < 0.15 || r > 3.4) return 0; const w = Math.atan2(x - kx, z - kz) * 180 / Math.PI; return 0.36 * ss(0.15, 0.7, r) * (1 - ss(2.2, 3.4, r)) * ss(-95, -88, w) * (1 - ss(110, 116, w)); };
  { const [kx, kz, R] = A.kreis, p = [], ix = [], n = 104, M = [0.1, 0.4, 0.75, 1.5, 2.3, 2.8, 3.45]; for (let i = 0; i <= n; i++) for (const r of M) { const a = (-96 + 213 * i / n) * Math.PI / 180, x = kx + Math.sin(a) * (R + r), z = kz + Math.cos(a) * (R + r), h = wall(x, z); p.push(x, H(x, z) + (h > 0.01 ? h : -0.06), z); }
    for (let i = 0; i < n; i++) for (let k = 0; k < M.length - 1; k++) { const a = i * M.length + k, b = a + M.length; ix.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(3) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); } U.g.add(new THREE.Mesh(bake([[g, SCHNEE]]), wallMat)); }
  const publikum = createZuschauer({ scene, camera, H: (x, z) => H(x, z) + wall(x, z) - 0.02, audio, playerBlockers, gruppen: [-82, -53, -24, 3.5, 30, 56.5, 83, 103].map((w, i) => {
    const n = [4, 5, 4, 5, 4, 5, 4, 4][i], plaetze = Array.from({ length: n }, (_, k) => ring(w + (k - (n - 1) / 2) * 3.7 + Math.sin(i * 5 + k * 3) * 0.5, 1.15 + (k % 2) * 0.75)), [x, z] = ring(w, 1.4); return { key: 'g' + i, x, z, plaetze, yaw: Math.atan2(BLICK.x - x, BLICK.z - z) };
  }) });
  const crowd = chunk(190, -89, 8), blick = BLICK, TRIB = { key: 'trib', x: 189.7, z: -89 };
  const LINES = ['Gleich kommt wieder einer!', 'Von hier sieht man den K-Punkt am besten.', 'Warm anziehen, laut jubeln – so geht Skispringen!', 'Traust du dich auch? Oben am Turm geht’s los.', 'Zur Schanze kommt man oben am Gipfel mit der Gondel.'], BRAVO = ['Bravo!', 'Zieh! Zieh! Zieeeh!', 'Was für ein Sprung!', 'Hopp, hopp, hopp!', 'Juhuu!'], OH = ['Ohje …', 'Aufstehen, weitermachen!', 'Autsch!'];
  const figs = [['Resi', 0xc4483a, 0xf6f1e6, 0x2f7de0, 0x8a5a2a, 0, 2.6], ['Opa Franz', 0x3b4a6b, 0x8a5a34, 0xc4262e, 0xd8d8d8, 0, 4.9], ['Leni', 0xd9a637, 0xc4262e, 0xf6f1e6, 0x6a4a30, 1, 3.6], ['Korbinian', 0x2f6b3a, 0x2a3a6e, 0xffc83d, 0x3a2a20, 1, 8.2], ['Tante Vroni', 0x7a4a8a, 0xf6f1e6, 0x3fbf7f, 0x8a3a22, 2, 6]].map(([name, coat, hat, scarf, hair, st, along], i) => {
    const g = buildVillager({ coat, hat, scarf, hair, plain: true, beard: i === 1 }), P = g.userData.parts, k = i === 2 ? 0.8 : 1, s = stufen[st];
    for (const q of ['head', 'armL', 'armR', 'legL', 'legR', 'tail']) if (P[q]) P[q].userData.dyn = true;   // Rumpf zusammenbacken, beweglich bleiben nur Kopf, Arme und Beine
    g.traverse((o) => { if (o.isMesh && o.geometry.attributes.color) o.userData.dyn = true; });
    const hidden = []; g.traverse((o) => { if (o.isMesh && !o.visible) hidden.push(o); }); for (const o of hidden) o.parent.remove(o);
    for (const q of ['head', 'armL', 'armR', 'legL', 'legR']) if (P[q]) mergeStatic(P[q]); mergeStatic(g);
    if (i % 2 === 0 && P.armR) { const f = new THREE.Mesh(bake([[cyl(0.012, 0.012, 0.75, 0, -0.62, 0.12, 5).rotateX(-0.2), HOLZ], [box(0.02, 0.24, 0.36, 0, -0.95, 0.4), i ? 0xf6f3ec : ROT]]), solid); P.armR.add(f); }   // Fähnchen
    // Kuhglocke oder Holzratsche in der linken Hand; das Teil bleibt aufrecht, egal wie der Arm steht (tick)
    const krach = { ratsche: i === 1 || i === 4, f0: [560, 0, 720, 410][i], g: new THREE.Group(), dreh: new THREE.Group(), ph: i * 1.3, los: 0, pause: i * 0.4 };
    if (P.armL) {
      const teile = krach.ratsche
        ? [[cyl(0.017, 0.02, 0.24, 0, 0.02, 0), DUNKEL], [cyl(0.034, 0.034, 0.05, 0, 0.17, 0, 8), 0xd9a23a], [box(0.26, 0.018, 0.075, 0.12, 0.205, 0), 0xc58a4a], [box(0.26, 0.018, 0.075, 0.12, 0.135, 0), 0xc58a4a], [box(0.03, 0.09, 0.075, 0.245, 0.17, 0), HOLZ], [box(0.2, 0.05, 0.008, 0.14, 0.17, 0), 0xf0d9a8]]
        : [[new THREE.CylinderGeometry(0.05, 0.095, 0.17, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.66).translate(0, -0.15, 0), 0xc9963a], [new THREE.CylinderGeometry(0.1, 0.1, 0.02, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.66).translate(0, -0.235, 0), 0xe0b659], [new THREE.TorusGeometry(0.045, 0.014, 5, 10).translate(0, -0.045, 0), ROT], [new THREE.SphereGeometry(0.028, 7, 6).translate(0, -0.262, 0), DUNKEL]];
      krach.dreh.add(new THREE.Mesh(bake(teile), solid)); krach.g.add(krach.dreh); krach.g.position.set(0, -0.42, 0.04); if (i === 3) krach.g.scale.setScalar(1.45); P.armL.add(krach.g);
    }
    const x = s.x1 - 0.55, z = T.z0 + along; g.position.set(x, s.y, z); g.scale.setScalar(k); crowd.g.add(g);
    const f = { g, P, krach, name, snowman: false, quotes: LINES, state: 'idle', hop: 0, wave: 0, idle: 0, x, z, y: s.y, face: 0, cheer: 0, sad: 0, ph: i * 1.7 };
    f.face = Math.atan2(blick.x - x, blick.z - z); g.traverse((o) => { o.userData.fig = f; }); f.tap = () => { say(f, pick(LINES)); audio?.pop?.(); f.cheer = Math.max(f.cheer, 1.2); }; playerBlockers.push({ x, z, r: 0.42 }); return f;
  });
  const J = { phase: 'off', cheers: 0, last: null }, K = { phase: null, nr: -1, cheers: 0, jubel: 0 }; let t = 0, near = false;
  function watch() {   // Sprung mitverfolgen: Landung → Jubel (weiter = länger), Sturz → Mitgefühl
    const ph = jump.phase; if (ph === J.phase) return; J.phase = ph;
    if (ph === 'flight') for (const f of figs) f.cheer = 0.25;
    if (ph === 'outrun') { const d = jump.info().result?.dist || 0; J.last = d; J.cheers++; for (const f of figs) f.cheer = (d >= 70 ? 7 : 4.5) + Math.random(); publikum.jubel(d >= 70 ? 7 : 4.5); if (near) { for (const q of [TRIB, publikum.gruppen[2], publikum.gruppen[5]]) audio?.at?.('jubel-' + q.key, q.x, q.z, 70, () => audio.cheer(d >= 70 ? 0.75 : 0.5)); say(pick(figs), pick(BRAVO)); } }
    if (ph === 'crashed') { J.last = 0; for (const f of figs) f.sad = 3; if (near) say(pick(figs), pick(OH)); }
  }
  // Sprungbetrieb (springer.js): dieselben Leute schauen auch den anderen Springern nach und jubeln dann verhaltener – zwei oder drei kurz, Glocken und Ratschen nicht bei jedem Sprung
  const andere = () => (J.phase === 'off' ? springer?.schau : null) || null;
  function betrieb(q, dt) {
    K.jubel = Math.max(0, K.jubel - dt); const ph = q ? q.phase : null; if (ph === K.phase && (!q || q.nr === K.nr)) return; K.phase = ph; K.nr = q ? q.nr : -1;
    if (ph === 'outrun') { K.cheers++; K.jubel = 2.6; const los = (Math.random() * figs.length) | 0; for (let i = 0; i < (q.laut ? 3 : 2); i++) figs[(los + i * 2) % figs.length].cheer = 1.8 + Math.random(); publikum.jubel(2, q.laut ? 14 : 8); if (near && Math.random() < 0.25) say(figs[los], pick(BRAVO)); }
  }
  const leise = (q) => (!q || !q.laut || !near ? 0 : q.phase === 'inrun' ? 0.16 : q.phase === 'flight' ? 0.45 : 0.42 * Math.min(1, K.jubel)) * (1 - ss(50, 75, Math.hypot(camera.position.x - 199, camera.position.z + 82)));
  // Anfeuern mit Kuhglocken und Ratschen: im Anlauf leise, ab dem Absprung laut, nach der Landung Jubel, der ausklingt; beim Sturz still. Wer springt, hört es überall, oben nur gedämpft
  const LAUT = { ready: 0.3, inrun: 0.4, flight: 1, flare: 1 }; let laerm = 0, still = true; const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eul = new THREE.Euler();
  function anfeuern(dt) {
    const ph = J.phase, sturz = ph === 'crash' || ph === 'crashed' || (ph === 'result' && !J.last), jubel = ph === 'outrun' || ph === 'result' ? Math.min(1, Math.max(0, ...figs.map((f) => f.cheer)) / 3) : 0;
    const ziel = ph === 'off' ? leise(andere()) : sturz ? 0 : jump.on && ph === 'inrun' && jump.info().take ? 0.7 : LAUT[ph] ?? jubel; laerm += (ziel - laerm) * Math.min(1, dt * (ziel < laerm ? 5 : 3)); if (ziel === 0 && laerm < 0.02) laerm = 0;
    const d = Math.hypot(camera.position.x - 199, camera.position.y - A.y - 2, camera.position.z + 78), nah = 1 - ss(30, 190, d);   // weit weg dumpfer; Lautstärke und Richtung kommen von den Plätzen der Leute
    if (laerm > 0) { audio?.anfeuern?.(laerm, nah); still = false; } else if (!still) { audio?.anfeuern?.(0); still = true; }
    for (const { krach: k } of figs) {
      if (k.ratsche) {   // schwungweise: gut eine Sekunde drehen, kurz absetzen
        if (k.los > 0) { k.los -= dt; k.ph += dt * 15 * Math.min(1, k.los * 4); } else if (laerm > 0.12 && (k.pause -= dt) <= 0) { k.los = 0.8 + Math.random() * 0.7; k.pause = (0.25 + Math.random() * 0.4) / Math.max(0.4, laerm); audio?.ratsche?.(k.los, 0.45 + 0.35 * laerm, TRIB); }
      } else if (laerm > 0.12) { const a = Math.floor(k.ph / Math.PI); k.ph += dt * (k.f0 < 500 ? 9 : 12.5) * (0.75 + 0.25 * laerm); if (Math.floor(k.ph / Math.PI) > a) audio?.kuhglocke?.(k.f0, 0.45 + 0.35 * laerm, TRIB); }
    }
  }
  let weit = 0;   // während des Sprungs (0 … 1): vom Tisch aus sieht man bis in den Auslauf hinunter
  function tick(dt) {
    t += dt; weit = Math.max(0, Math.min(1, weit + (jump.on ? dt * 1.5 : -dt * 2))); const far = scene.fog?.far ?? 115, cx = camera.position.x, cz = camera.position.z;
    for (const c of chunks) { const d = Math.hypot(c.x - cx, c.z - cz), v = c === crowd ? d < 95 : d < far + c.r; if (c.g.visible !== v) c.g.visible = v; }
    for (const g of fern) g.visible = Math.hypot(g.position.x - cx, g.position.z - cz) < far + 4;
    near = crowd.g.visible; watch(); const wer = andere(); betrieb(wer, dt); anfeuern(dt); publikum.tick(dt, laerm, J.phase !== 'off' && J.phase !== 'result' ? jump.exitAt() : wer); if (!near) return;
    const on = J.phase !== 'off' && J.phase !== 'result', q = on ? jump.exitAt() : wer || blick;
    for (const f of figs) {
      f.cheer = Math.max(0, f.cheer - dt); f.sad = Math.max(0, f.sad - dt); f.hop = Math.max(0, f.hop - dt); f.wave = Math.max(0, f.wave - dt);
      const me = Math.hypot(player.x - f.x, player.z - f.z) < 3.2 && !on, tx = me ? player.x : q.x, tz = me ? player.z : q.z, want = Math.atan2(tx - f.x, tz - f.z);
      let a = want - f.face; a = Math.atan2(Math.sin(a), Math.cos(a)); f.face += a * Math.min(1, dt * (on ? 6 : 2.5));
      const k = Math.min(1, f.cheer), sad = Math.min(1, f.sad), hop = Math.abs(Math.sin(t * 8.5 + f.ph)) * 0.16 * k, w = Math.sin(t * 11 + f.ph) * 0.25 * k;
      f.g.position.y = f.y + hop; f.g.rotation.set(0, f.face, Math.sin(t * 1.1 + f.ph) * 0.02, 'YXZ');
      const { P, krach: K } = f; if (P.armL) {
        const L = laerm * (1 - sad), s = Math.sin(K.ph), hoch = Math.max(k, f.wave > 0 ? 0.9 : 0, L * 0.75);
        raiseArm(P.armL, -1, -0.1 - 2.2 * sad - (K.ratsche ? 2.1 : 1.6) * L + (K.ratsche ? 0 : s * 0.28 * L), -0.12 - (K.ratsche ? 0.85 : 0.6) * L - 2.55 * k * (1 - L) + w * (1 - L)); raiseArm(P.armR, 1, -0.1 - 2.2 * sad, 0.12 + 2.55 * hoch + w + Math.sin(t * 9 + f.ph) * 0.2 * L * (1 - k));
        qa.setFromEuler(P.armL.rotation).invert(); K.g.quaternion.copy(qa).multiply(qb.setFromEuler(eul.set(K.ratsche ? 0 : s * 0.75 * L, 0, 0))); if (K.ratsche) K.dreh.rotation.y = K.ph;
      }
      if (P.head) P.head.rotation.x = on || wer ? -0.12 : 0.06 * Math.sin(t * 0.7 + f.ph) + 0.25 * sad;
    }
  }
  tick(0);
  // Sicht im Zuschauerbereich: hier reicht der Blick bis zum Schanzentisch (0 … 1, außerhalb unverändert)
  const clear = () => Math.max(weit, 1 - ss(24, 46, Math.hypot(player.x - 198, player.z + 80)));
  const onWay = (x, z) => [way.pts, abzweig.pts].some((L) => L.some((p, i) => { const q = L[i + 1] || p, dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p.x - dx * t, z - p.z - dz * t) < B / 2 + 0.8; }));
  return {
    plan, way, lamps, fern, tick, floor, clear, onWay, pick: figs.map((f) => f.g), figs,
    parts: () => [...chunks.map((c) => c.g), publikum.gruppe], publikum,
    place: { x: (T.x0 + T.x1) / 2, z: (T.z0 + T.z1) / 2, platz: { x: platz.x, z: platz.z }, tribuene: [[T.x0, T.z0], [T.x1, T.z0], [T.x1, T.z1], [T.x0, T.z1]], auslauf: plan.umriss.filter((_, i) => i % 8 === 0).map((q) => [q.x, q.z]), way: [...way.pts, ...abzweig.pts].map((p) => [p.x, p.z]) },
    info: () => ({ len: way.len, lamps: lamps.length, phase: J.phase, cheers: J.cheers, last: J.last, betrieb: { ...K }, cheering: figs.filter((f) => f.cheer > 0.5).length, laerm, near, floor: floor(player.x, player.z), figs: figs.map((f) => ({ x: f.x, z: f.z, y: f.y })) }),
  };
}
