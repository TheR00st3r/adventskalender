// Stimmung am Gletscherpfad: Lichtwesen (schweben am Weg, lassen sich berühren), Nebelbänke in den Mulden, Leuchtpilze am Wegrand. Vier Akte mit eigener Farbe:
// Gold (Aufbruch), Türkis (Wald der Lichter), Rosa (Wasser und Eis), Eisblau (Höhle). Nur aktiv, solange man am Westhang ist; feste Startwerte.
// Ereignisse (Album): wisp { n }.
import * as THREE from 'three';
import { PLAETZE } from './plaetze.js';
import { kotaWay } from './kota.js';

const S = PLAETZE.gletscher;
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const ACT = [[0.25, [1, 0.82, 0.45]], [0.6, [0.45, 1, 0.92]], [0.85, [1, 0.62, 0.95]], [2, [0.7, 0.85, 1]]];
const P = ([x, z]) => ({ x, z }), A = kotaWay(S.way.map(P)), B = kotaWay(S.after.map(P)), TOTAL = A.len + B.len;
const at = (d) => (d < A.len ? A.at(d) : B.at(d - A.len));
const tint = (f) => ACT.find(([e]) => f < e)[1];

export function createAtmosphere({ root, player, ground, audio, puff, onThing, glowTex }) {
  const rnd = seeded(777), g = new THREE.Group(); root.add(g);
  // ---- Lichtwesen ----
  const N = 240, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), W = [];
  const home = (w) => { const d = TOTAL * (0.12 + rnd() * 0.85), q = at(d), off = (rnd() < 0.5 ? -1 : 1) * (2.5 + rnd() * 6); w.d = d; w.hx = q.x + q.nx * off; w.hz = q.z + q.nz * off; w.hy = 0.6 + rnd() * 2.4; w.c = tint(d / TOTAL); };
  for (let i = 0; i < N; i++) { const w = { ph: rnd() * 6.28, sp: 0.6 + rnd() * 1.2, glow: 1 }; home(w); W.push(w); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.32, map: glowTex?.(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  pts.frustumCulled = false; g.add(pts);
  // ---- Nebelbänke ----
  const fog = [], fm = new THREE.SpriteMaterial({ map: glowTex?.(), color: 0xb8cdf2, transparent: true, opacity: 0.24, depthWrite: false });
  for (let i = 0; i < 16; i++) { const d = TOTAL * (0.08 + (i + rnd() * 0.6) / 17 * 0.88), q = at(d), off = (rnd() - 0.5) * 12, s = new THREE.Sprite(fm); s.scale.set(20 + rnd() * 12, 4.5 + rnd() * 2, 1); s.position.set(q.x + q.nx * off, ground(q.x, q.z) + 1.1, q.z + q.nz * off); s.userData = { x: s.position.x, z: s.position.z, ph: rnd() * 6.28 }; g.add(s); fog.push(s); }
  // ---- Leuchtpilze: Gruppen am Wegrand, Farbe je Akt, mit weichem Schein ----
  const M = 46 * 3, cap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 5, 0, 6.283, 0, 1.45), new THREE.MeshBasicMaterial({ color: 0xffffff }), M), stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 5), new THREE.MeshLambertMaterial({ color: 0xdfe8f5 }), M);
  const mp = new Float32Array(46 * 3), mc = new Float32Array(46 * 3), mo = new THREE.Object3D(), cc = new THREE.Color();
  for (let i = 0; i < 46; i++) {
    const d = TOTAL * (0.05 + (i + rnd() * 0.7) / 46 * 0.93), q = at(d), off = (rnd() < 0.5 ? -1 : 1) * (2.2 + rnd() * 2.6), bx = q.x + q.nx * off, bz = q.z + q.nz * off, t = tint(d / TOTAL);
    mp.set([bx, ground(bx, bz) + 0.3, bz], i * 3); mc.set([t[0] * 0.8, t[1] * 0.8, t[2] * 0.8], i * 3);
    for (let j = 0; j < 3; j++) {
      const x = bx + (rnd() - 0.5) * 0.9, z = bz + (rnd() - 0.5) * 0.9, y = ground(x, z), k = 0.6 + rnd() * 0.9, n = i * 3 + j;
      mo.position.set(x, y + 0.1 * k, z); mo.rotation.set((rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3); mo.scale.set(k, k, k); mo.updateMatrix(); stem.setMatrixAt(n, mo.matrix);
      mo.position.y = y + 0.2 * k; mo.updateMatrix(); cap.setMatrixAt(n, mo.matrix); cap.setColorAt(n, cc.setRGB(t[0], t[1], t[2]));
    }
  }
  g.add(cap, stem);
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('color', new THREE.BufferAttribute(mc, 3));
  g.add(Object.assign(new THREE.Points(mg, new THREE.PointsMaterial({ size: 2.2, map: glowTex?.(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 })), { frustumCulled: false }));
  let n = 0, on = true, nextG = 0;
  function tick(t, dt) {
    const near = player.x < -40 && player.z < -60; if (near !== on) { on = near; g.visible = near; if (!near) audio?.brook?.(0); } if (!near) return;
    const cr = S.creek?.[0] ? S.creek : null;
    if (cr) { let m = 1e9; for (const [cx, cz] of cr) m = Math.min(m, Math.hypot(player.x - cx, player.z - cz)); audio?.brook?.(Math.max(0, 1 - m / 30)); }
    if (t > nextG) { nextG = t + 3 + Math.random() * 6; audio?.glimmer?.((Math.random() * 5) | 0); }
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const w = W[i], x = w.hx + Math.sin(t * 0.4 * w.sp + w.ph) * 2.2, z = w.hz + Math.cos(t * 0.35 * w.sp + w.ph) * 2.2, y = ground(x, z) + w.hy + Math.sin(t * 1.3 * w.sp + w.ph * 2) * 0.7;
      pos.set([x, y, z], i * 3);
      const d = Math.hypot(player.x - x, player.z - z);
      if (d < 1.2 && Math.abs(player.y - 1.6 - y) < 3) {   // berührt: es leuchtet auf, ein heller Ton, dann taucht es weiter vorn am Weg wieder auf
        n++; audio?.wisp?.(); puff?.({ x, y, z }, 3); onThing?.('wisp', { n }); w.glow = 3; const old = w.d; home(w); w.d = Math.min(TOTAL * 0.97, old + 30 + rnd() * 60); const q = at(w.d); w.hx = q.x + q.nx * (rnd() < 0.5 ? -3 : 3); w.hz = q.z + q.nz * 3; w.c = tint(w.d / TOTAL);
      }
      w.glow += (1 - w.glow) * Math.min(1, dt * 1.5);
      const k = Math.pow(0.5 + 0.5 * Math.sin(t * 2.6 * w.sp + w.ph * 3), 2) * w.glow * (d < 45 ? 1 : d < 80 ? (80 - d) / 35 : 0);
      c.setRGB(w.c[0], w.c[1], w.c[2]); col.set([c.r * k * 2.4, c.g * k * 2.4, c.b * k * 2.4], i * 3);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    for (const s of fog) s.position.set(s.userData.x + Math.sin(t * 0.05 + s.userData.ph) * 3, s.position.y, s.userData.z + Math.cos(t * 0.04 + s.userData.ph) * 2);
  }
  return { tick, touch: (k) => { n += k; }, info: () => ({ wisps: n, n: N, fog: fog.length, mushrooms: 46 }) };
}
