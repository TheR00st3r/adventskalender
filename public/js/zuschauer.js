// Zuschauer rund um den Auslauf der Sprungschanze: lockere Gruppen hinter der Bande (Plätze gibt schanzenweg.js vor), die hüpfen, winken, mit Kuhglocken läuten und ratschen.
// Alle Leute zusammen sind wenige Instanz-Netze (Körper, Mantel, Mütze, Schal, Arme, Glocken, Ratschen, Fähnchen); bewegt wird nur, wenn man nah genug ist. Jede Gruppe ist eine eigene
// Klangquelle an ihrem Platz (audio.js kuhglocke/ratsche mit Ort), man hört sie also aus ihrer Richtung und Entfernung.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const farbig = (parts) => mergeGeometries(parts.map(([g, c]) => {
  g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}), false);
const kugel = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 8) => new THREE.SphereGeometry(r, n, Math.max(4, n - 2)).scale(sx, sy, sz).translate(x, y, z), ring = (R, r, x, y, z, n = 14) => new THREE.TorusGeometry(R, r, 5, n).rotateX(Math.PI / 2).translate(x, y, z);
const dreh = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), pick = (a) => a[(Math.random() * a.length) | 0];
const MANTEL = [0xc4483a, 0x3b4a6b, 0xd9a637, 0x2f6b3a, 0x7a4a8a, 0x2f7de0, 0xa8553a, 0x3f8f8a, 0xe08a9a], MUETZE = [0xf6f1e6, 0xc4262e, 0x2a3a6e, 0xffc83d, 0x2f9e66, 0x8a4ad8], SCHAL = [0xffc83d, 0xf6f1e6, 0xc4262e, 0x3fbf7f, 0x2f7de0];

/** gruppen: [{ key, x, z, yaw, plaetze: [[x, z], …] }] */
export function createZuschauer(env) {
  const { scene, camera, H, gruppen, audio, playerBlockers } = env, leute = [];
  gruppen.forEach((G, gi) => G.plaetze.forEach(([x, z], i) => {
    const kind = (gi + i) % 5 === 2; leute.push({ G, gi, x, z, y: H(x, z), face: G.yaw, k: kind ? 0.74 + Math.random() * 0.1 : 0.94 + Math.random() * 0.14, ph: Math.random() * 6.3, jubel: 0, L: 0, art: i === 0 ? 'glocke' : i === 1 ? (gi % 2 ? 'ratsche' : 'fahne') : ['fahne', '', 'glocke'][(gi + i) % 3], kr: Math.random() * 6, los: 0, pause: Math.random(), mantel: pick(MANTEL), muetze: pick(MUETZE), schal: pick(SCHAL) });
    playerBlockers.push({ x, z, r: 0.34 });
  }));
  const N = leute.length, g = new THREE.Group(); scene.add(g);
  const netz = (geo, n, bunt) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: !!bunt, emissive: 0x100d14 }), n); m.frustumCulled = false; g.add(m); return m; };
  const PELZ = 0xf6f3ec;
  const koerper = netz(farbig([[kugel(0.2, 0, 1.1, 0, 1, 1.02, 1, 12), 0xf3c9a5], [kugel(0.03, 0, 1.075, 0.2, 1, 0.9, 0.9, 6), 0xee9c9c],
    ...[-1, 1].flatMap((s) => [[kugel(0.024, s * 0.072, 1.13, 0.183, 1, 1.25, 0.6, 6), 0x1c1c24], [kugel(0.036, s * 0.115, 1.045, 0.158, 1, 0.8, 0.5, 6), 0xee9c9c], [new THREE.CylinderGeometry(0.075, 0.08, 0.2, 7).translate(s * 0.105, 0.2, 0), 0x2b3050], [kugel(0.1, s * 0.105, 0.05, 0.035, 1, 0.75, 1.45, 8), 0x4a2f22]]),
    [new THREE.TorusGeometry(0.044, 0.011, 4, 8, Math.PI).rotateZ(Math.PI).translate(0, 1.03, 0.185), 0x8a3a3a], [ring(0.315, 0.04, 0, 0.3, 0), PELZ], [ring(0.265, 0.024, 0, 0.56, 0), 0x2b3050], [ring(0.216, 0.048, 0, 1.215, 0), PELZ], [kugel(0.065, 0, 1.64, 0, 1, 1, 1, 8), PELZ]]), N, true);
  const mantel = netz(dreh([[0, 0.27], [0.31, 0.28], [0.33, 0.36], [0.3, 0.54], [0.255, 0.76], [0.21, 0.89], [0.16, 0.96], [0, 0.98]], 14), N), muetze = netz(dreh([[0.225, 0], [0.18, 0.2], [0.11, 0.34], [0.05, 0.41], [0, 0.43]], 12).translate(0, 1.2, 0), N);
  const schal = netz(mergeGeometries([ring(0.2, 0.058, 0, 0.955, 0), new THREE.BoxGeometry(0.1, 0.27, 0.045).translate(0.1, 0.8, 0.235)].map((q) => { q = q.toNonIndexed(); q.deleteAttribute('uv'); return q; })), N);
  const arm = netz(farbig([[new THREE.CapsuleGeometry(0.072, 0.2, 3, 7).translate(0, -0.17, 0), 0xffffff], [ring(0.07, 0.024, 0, -0.3, 0, 8), 0xffffff], [kugel(0.08, 0, -0.4, 0, 1, 1.1, 0.95, 7), 0x6a6a78]]), 2 * N, true);   // Fäustling ohne Daumen
  const art = (a) => { const L = leute.filter((f) => f.art === a); L.forEach((f, i) => { f.ai = i; }); return L.length; };
  const glocke = netz(farbig([[new THREE.CylinderGeometry(0.05, 0.095, 0.17, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.66).translate(0, -0.15, 0), 0xc9963a], [new THREE.CylinderGeometry(0.1, 0.1, 0.02, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.66).translate(0, -0.235, 0), 0xe0b659], [new THREE.TorusGeometry(0.045, 0.014, 4, 8).translate(0, -0.045, 0), 0xc4262e]]), art('glocke'), true);
  const ratsche = netz(farbig([[new THREE.CylinderGeometry(0.018, 0.02, 0.26, 6).translate(0, 0.03, 0), 0x5b3820], [new THREE.BoxGeometry(0.26, 0.018, 0.075).translate(0.12, 0.205, 0), 0xc58a4a], [new THREE.BoxGeometry(0.26, 0.018, 0.075).translate(0.12, 0.135, 0), 0xc58a4a], [new THREE.BoxGeometry(0.2, 0.05, 0.01).translate(0.14, 0.17, 0), 0xf0d9a8]]), art('ratsche'), true);
  const fahne = netz(farbig([[new THREE.CylinderGeometry(0.012, 0.012, 0.75, 5).translate(0, 0.3, 0), 0x8a5a34], [new THREE.BoxGeometry(0.36, 0.12, 0.015).translate(0.18, 0.6, 0), 0xc4262e], [new THREE.BoxGeometry(0.36, 0.12, 0.015).translate(0.18, 0.48, 0), PELZ]]), art('fahne'), true), TEIL = { glocke, ratsche, fahne };
  { const c = new THREE.Color(); leute.forEach((f, i) => { for (const [m, h] of [[mantel, f.mantel], [muetze, f.muetze], [schal, f.schal]]) m.setColorAt(i, c.setHex(h)); for (const o of [0, 1]) arm.setColorAt(2 * i + o, c.setHex(f.mantel)); }); }

  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), e = new THREE.Euler(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), EINS = new THREE.Vector3(1, 1, 1);
  let t = 0;
  function stelle(i) {
    const f = leute[i], L = f.L, k = Math.min(1, f.jubel), hop = Math.abs(Math.sin(t * 8.2 + f.ph)) * 0.15 * k, w = Math.sin(t * 10.5 + f.ph), klang = f.art === 'glocke' || f.art === 'ratsche';
    M.compose(p.set(f.x, f.y + hop, f.z), q.setFromEuler(e.set(0.04 * L, f.face, Math.sin(t * 1.1 + f.ph) * 0.03 + w * 0.05 * k, 'YXZ')), s.setScalar(f.k)); for (const m of [koerper, mantel, muetze, schal]) m.setMatrixAt(i, M);
    for (const o of [0, 1]) {   // links Glocke, Ratsche oder Fähnchen, rechts wird gewinkt
      const x = o ? 1 : -1, laut = !o && klang, auf = laut ? 0 : Math.max(k, (f.art === 'fahne' && !o ? 1 : 0.6) * L);
      e.set(laut ? -0.1 - (f.art === 'ratsche' ? 2.1 : 1.6) * L + (f.art === 'glocke' ? Math.sin(f.kr) * 0.28 * L : 0) : -0.1, 0, x * (0.12 + 2.5 * auf + w * 0.28 * auf + (laut ? 0.6 * L : 0)), 'XYZ');
      A.compose(p.set(x * 0.285, 0.88, 0), q.setFromEuler(e), EINS).premultiply(M); arm.setMatrixAt(2 * i + o, A);
      if (!o && f.art) { p.set(0, -0.42, 0.04).applyMatrix4(A); B.compose(p, q.setFromEuler(e.set(f.art === 'glocke' ? Math.sin(f.kr) * 0.75 * L : 0, f.face + (f.art === 'ratsche' ? f.kr : 0), f.art === 'fahne' ? w * 0.3 * Math.max(k, L) : 0, 'YXZ')), s.setScalar(f.k)); TEIL[f.art].setMatrixAt(f.ai, B); }
    }
  }
  const alle = () => { for (let i = 0; i < N; i++) stelle(i); for (const m of g.children) m.instanceMatrix.needsUpdate = true; }; alle();
  gruppen.forEach((G, i) => { G.f0 = [520, 640, 430, 760, 580, 380, 690, 480][i % 8]; const L = leute.filter((f) => f.G === G); G.klang = [L.find((f) => f.art === 'glocke'), L.find((f) => f.art === 'ratsche')].filter(Boolean); });   // je Gruppe klingt eine Glocke und höchstens eine Ratsche
  /** laerm 0 … 1; blick { x, z } = dem schauen alle nach (null: den Hang hinauf) */
  function tick(dt, laerm, blick) {
    const d = Math.hypot(camera.position.x - 203, camera.position.z + 73), v = d < (scene.fog?.far ?? 115) + 20, nah = v && d < 90; if (g.visible !== v) g.visible = v;
    t += dt; if (!nah && laerm < 0.01) { for (const f of leute) { f.jubel = Math.max(0, f.jubel - dt); f.L = 0; } return; }
    for (const f of leute) {
      f.jubel = Math.max(0, f.jubel - dt); f.L += (laerm * (0.8 + 0.2 * Math.sin(f.ph * 7)) - f.L) * Math.min(1, dt * 3); const ton = f.G.klang.includes(f);
      if (f.art === 'ratsche') { if (f.los > 0) { f.los -= dt; f.kr += dt * 15 * Math.min(1, f.los * 4); } else if (laerm > 0.12 && (f.pause -= dt) <= 0) { f.los = 0.8 + Math.random() * 0.7; f.pause = (0.4 + Math.random() * 0.7) / Math.max(0.4, laerm); if (ton) audio?.ratsche?.(f.los, 0.4 + 0.4 * laerm, f.G); } }
      else if (f.art === 'glocke' && laerm > 0.12) { const a = Math.floor(f.kr / Math.PI); f.kr += dt * (10 + (f.gi % 3) * 1.3) * (0.75 + 0.25 * laerm); if (ton && Math.floor(f.kr / Math.PI) > a) audio?.kuhglocke?.(f.G.f0, 0.45 + 0.35 * laerm, f.G); }
      const w = blick ? Math.atan2(blick.x - f.x, blick.z - f.z) : f.G.yaw + Math.sin(f.ph) * 0.3, a = w - f.face; f.face += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * (blick ? 5 : 2));
    }
    if (nah) alle();
  }
  /** Jubel für etwa dauer Sekunden: alle oder rund n Leute in zufälligen Gruppen */
  const jubel = (dauer, n = N) => { const G = n >= N ? null : new Set(gruppen.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, Math.ceil(n / 4))); for (const f of leute) if (!G || G.has(f.gi)) f.jubel = Math.max(f.jubel, dauer * (0.7 + Math.random() * 0.5)); };
  return { tick, jubel, leute, gruppen, gruppe: g, info: () => ({ n: N, netze: g.children.length, dreiecke: g.children.reduce((a, m) => a + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * m.count, 0), sichtbar: g.visible, jubelnd: leute.filter((f) => f.jubel > 0.3).length, gruppen: gruppen.map((G) => ({ x: G.x, z: G.z, n: G.plaetze.length })) }) };
}
