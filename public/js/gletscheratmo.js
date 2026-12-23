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
const fly = (c) => [0.82 + c[0] * 0.18, 1, 0.3 + c[2] * 0.2];   // Glühwürmchen: warmes Gelbgrün, nur ein Hauch Aktfarbe
const tint = (f) => ACT.find(([e]) => f < e)[1];

export function createAtmosphere({ root, player, ground, audio, puff, onThing, glowTex, skipFog = () => false, trees = [] }) {
  const rnd = seeded(777), g = new THREE.Group(); root.add(g);
  // ---- Lichtwesen ----
  const N = 240, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), W = [];
  const home = (w) => { const d = TOTAL * (0.12 + rnd() * 0.85), q = at(d), off = (rnd() < 0.5 ? -1 : 1) * (2.5 + rnd() * 6); w.d = d; w.hx = q.x + q.nx * off; w.hz = q.z + q.nz * off; w.hy = 0.6 + rnd() * 2.4; w.c = fly(tint(d / TOTAL)); };
  for (let i = 0; i < N; i++) { const w = { ph: rnd() * 6.28, sp: 0.5 + rnd() * 0.8, glow: 1 }; home(w); W.push(w); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.5, map: glowTex?.(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  pts.frustumCulled = false; g.add(pts);
  // ---- Nebelbänke ----
  // Flächen, die sich zum Spieler drehen; je Ecke durchsichtig, wo sie den Boden berühren (sonst schneidet der Schnee eine harte Kante hinein) und dicht vor den Augen
  let turn = 0; const fog = [], fm = new THREE.MeshBasicMaterial({ map: glowTex?.(), color: 0xb8cdf2, transparent: true, opacity: 0.24, depthWrite: false, vertexColors: true });
  for (let i = 0; i < 16; i++) { const d = TOTAL * (0.08 + (i + rnd() * 0.6) / 17 * 0.88), q = at(d), off = (rnd() - 0.5) * 12, w = 20 + rnd() * 12, h = 4.5 + rnd() * 2, pg = new THREE.PlaneGeometry(w, h, 20, 5); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pg.attributes.position.count * 4).fill(1), 4));
    const s = new THREE.Mesh(pg, fm); s.position.set(q.x + q.nx * off, ground(q.x, q.z) + 1.1, q.z + q.nz * off); s.userData = { x: s.position.x, z: s.position.z, ph: rnd() * 6.28 }; s.visible = !skipFog(s.position.x, s.position.z); g.add(s); fog.push(s); }   // keine Nebelbank in der Gletscherhöhle (steht sonst als Schleier im Gang)
  const lay = (s) => { const P = s.geometry.attributes.position, C = s.geometry.attributes.color, dx = player.x - s.position.x, dz = player.z - s.position.z, l = Math.hypot(dx, dz) || 1, c = dz / l, n = -dx / l; if (l > 90) return;
    for (let i = 0; i < P.count; i++) { const x = s.position.x + P.getX(i) * c, z = s.position.z + P.getX(i) * n, k = Math.max(0, Math.min(1, (s.position.y + P.getY(i) - ground(x, z)) / 2)), v = Math.max(0, Math.min(1, (Math.hypot(player.x - x, player.z - z) - 3) / 7)); C.setW(i, k * k * (3 - 2 * k) * v); } C.needsUpdate = true; };
  // ---- Leuchtpilze: Gruppen und kleine Hexenringe im Wald (unter einer Tanne nahe am Weg, zum Weg hin), Farbe je Akt; Hut mit Tupfen, leuchtende Lamellen, Stiel, Schein am Boden ----
  // Ohne Baum in der Nähe (offener Hang, Lichtung) keine Pilze
  const TRY = 46, items = [], mp = new Float32Array(TRY * 3), mc = new Float32Array(TRY * 3), used = new Set(); let GR = 0;
  for (let i = 0; i < TRY; i++) {
    const d0 = TOTAL * (0.1 + (i + rnd() * 0.7) / TRY * 0.88), ring = i % 4 === 3; let tr = null, d = d0;
    for (let k = 0; k < 6 && !tr; k++) { d = d0 + k * 2.5; const q = at(Math.min(d, TOTAL)); let bd = 9; for (const p of trees) { const e = Math.hypot(p.x - q.x, p.z - q.z); if (e > 3.2 + 0.5 * p.k && e < bd && !used.has(p)) { bd = e; tr = p; } } }
    if (!tr) continue;
    used.add(tr);
    const q = at(Math.min(d, TOTAL)), e = Math.hypot(q.x - tr.x, q.z - tr.z), rr = 0.5 * tr.k + 0.7 + (ring ? 0.9 : 0.3) + rnd() * 0.4, sa = (rnd() - 0.5) * 1.2, ux = (q.x - tr.x) / e, uz = (q.z - tr.z) / e;
    const bx = tr.x + (ux * Math.cos(sa) - uz * Math.sin(sa)) * rr, bz = tr.z + (ux * Math.sin(sa) + uz * Math.cos(sa)) * rr, t = tint(d / TOTAL);
    mp.set([bx, ground(bx, bz) + 0.3, bz], GR * 3); mc.set([t[0] * 0.8, t[1] * 0.8, t[2] * 0.8], GR * 3); GR++;
    const cnt = ring ? 6 : 3 + (i % 3);
    for (let j = 0; j < cnt; j++) {
      const a = j / cnt * 6.283 + rnd(), r = ring ? 0.75 + rnd() * 0.1 : j ? 0.25 + rnd() * 0.55 : 0, x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r;
      items.push({ x, z, k: ring ? 0.6 + rnd() * 0.35 : j ? 0.5 + rnd() * 0.6 : 1.3 + rnd() * 0.4, tall: 0.8 + rnd() * 0.7, lean: [(rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.35], t });
    }
  }
  const M = items.length, capM = new THREE.MeshBasicMaterial({ color: 0xffffff }), capG = new THREE.SphereGeometry(0.22, 10, 6, 0, 6.283, 0, 1.5);
  const cap = new THREE.InstancedMesh(capG, capM, M), gill = new THREE.InstancedMesh(new THREE.CircleGeometry(0.21, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), M), stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.06, 0.24, 6), new THREE.MeshLambertMaterial({ color: 0xe6edf7, emissive: 0x1a2a40 }), M), spots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), M * 4), halo = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 28), new THREE.MeshBasicMaterial({ map: glowTex?.(), color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }), M);
  const mo = new THREE.Object3D(), cc = new THREE.Color(), pale = new THREE.Color(), FACE = new THREE.Vector3(0, 0, 1), sl = new THREE.Vector3();
  items.forEach((m, n) => {
    const y = ground(m.x, m.z), h = 0.24 * m.k * m.tall;
    mo.rotation.set(m.lean[0], 0, m.lean[1]); mo.scale.set(m.k, m.k * m.tall, m.k); mo.position.set(m.x, y + h / 2, m.z); mo.updateMatrix(); stem.setMatrixAt(n, mo.matrix);
    mo.position.y = y + h; mo.scale.set(m.k, m.k * (0.7 + 0.3 * m.tall), m.k); mo.updateMatrix(); cap.setMatrixAt(n, mo.matrix); cap.setColorAt(n, cc.setRGB(m.t[0] ** 1.7, m.t[1] ** 1.7, m.t[2] ** 1.7));
    mo.rotation.set(Math.PI / 2 + m.lean[0], 0, m.lean[1]); mo.position.y = y + h - 0.01; mo.scale.set(m.k, m.k, 1); mo.updateMatrix(); gill.setMatrixAt(n, mo.matrix); gill.setColorAt(n, pale.setRGB(Math.min(1, m.t[0] + 0.35), Math.min(1, m.t[1] + 0.35), Math.min(1, m.t[2] + 0.35)));
    for (let s = 0; s < 4; s++) { const a = s * 1.7 + n, r = 0.1 + (s % 2) * 0.07, ey = Math.sqrt(Math.max(0.0, 0.22 * 0.22 - r * r)) * (0.7 + 0.3 * m.tall) * m.k; mo.rotation.set(0, 0, 0); mo.scale.setScalar(m.k * (0.7 + (s % 3) * 0.2)); mo.position.set(m.x + Math.cos(a) * r * m.k, y + h + ey * 0.93, m.z + Math.sin(a) * r * m.k); mo.updateMatrix(); spots.setMatrixAt(n * 4 + s, mo.matrix); }
    const e = 0.3; mo.quaternion.setFromUnitVectors(FACE, sl.set(ground(m.x - e, m.z) - ground(m.x + e, m.z), 2 * e, ground(m.x, m.z - e) - ground(m.x, m.z + e)).normalize());   // Lichtfleck liegt schräg am Hang
    mo.scale.setScalar(m.k * 1.6); mo.position.set(m.x, y + 0.04, m.z); mo.updateMatrix(); halo.setMatrixAt(n, mo.matrix); halo.setColorAt(n, cc.setRGB(m.t[0], m.t[1], m.t[2]));
  });
  g.add(cap, gill, stem, spots, halo);
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp.slice(0, GR * 3), 3)); mg.setAttribute('color', new THREE.BufferAttribute(mc.slice(0, GR * 3), 3));
  const gm = new THREE.PointsMaterial({ size: 2.6, map: glowTex?.(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
  gm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  { float l = length(mvPosition.xyz); vec4 q = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(1.4, l * 0.5) / l), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }'); };   // Tiefe ein Stück zum Betrachter: sonst schneidet der Schnee eine gerade Kante in den Schein
  g.add(Object.assign(new THREE.Points(mg, gm), { frustumCulled: false }));
  let n = 0, on = true, nextG = 0;
  function tick(t, dt) {
    const near = player.x < -40 && player.z < -60; if (near !== on) { on = near; g.visible = near; if (!near) audio?.brook?.(0); } if (!near) return;
    const cr = S.creek?.[0] ? S.creek : null;
    if (cr) { let m = 1e9; for (const [cx, cz] of cr) m = Math.min(m, Math.hypot(player.x - cx, player.z - cz)); audio?.brook?.(Math.max(0, 1 - m / 30)); }
    if (t > nextG) { nextG = t + 3 + Math.random() * 6; audio?.glimmer?.((Math.random() * 5) | 0); }
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const w = W[i], x = w.hx + Math.sin(t * 0.25 * w.sp + w.ph) * 2.6, z = w.hz + Math.cos(t * 0.21 * w.sp + w.ph * 1.7) * 2.6, y = ground(x, z) + w.hy + Math.sin(t * 1.3 * w.sp + w.ph * 2) * 0.7;
      pos.set([x, y, z], i * 3);
      const d = Math.hypot(player.x - x, player.z - z);
      if (d < 1.2 && Math.abs(player.y - 1.6 - y) < 3) {   // berührt: es leuchtet auf, ein heller Ton, dann taucht es weiter vorn am Weg wieder auf
        n++; audio?.wisp?.(); puff?.({ x, y, z }, 3); onThing?.('wisp', { n }); w.glow = 3; const old = w.d; home(w); w.d = Math.min(TOTAL * 0.97, old + 30 + rnd() * 60); const q = at(w.d); w.hx = q.x + q.nx * (rnd() < 0.5 ? -3 : 3); w.hz = q.z + q.nz * 3; w.c = fly(tint(w.d / TOTAL));
      }
      w.glow += (1 - w.glow) * Math.min(1, dt * 1.5);
      const k = 0.08 + Math.pow(Math.max(0, Math.sin(t * 1.5 * w.sp + w.ph * 3)), 5) * w.glow * (d < 45 ? 1 : d < 80 ? (80 - d) / 35 : 0);
      c.setRGB(w.c[0], w.c[1], w.c[2]); col.set([c.r * k * 2.4, c.g * k * 2.4, c.b * k * 2.4], i * 3);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    turn = (turn + 1) % fog.length; for (const s of fog) { if (!s.visible) continue; s.position.set(s.userData.x + Math.sin(t * 0.05 + s.userData.ph) * 3, s.position.y, s.userData.z + Math.cos(t * 0.04 + s.userData.ph) * 2); s.rotation.y = Math.atan2(player.x - s.position.x, player.z - s.position.z); if (s === fog[turn]) lay(s); }   // Bodenhöhen sind teuer: je Bild nur eine Bank
  }
  return { tick, mushAt: (i) => items[i] && { x: items[i].x, z: items[i].z }, touch: (k) => { n += k; }, info: () => ({ wisps: n, n: N, fog: fog.length, mushrooms: GR }) };
}
