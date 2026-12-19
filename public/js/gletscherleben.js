// Leben am Gletscherpfad (Feelgood): Murmeltiere an Bauen, ein kreisender Adler, Steinböcke auf Felsen, Wegweiser mit Restweg, Steinmännchen,
// eine Rastbank mit Laterne und eine Wimpelkette über der Furt. Alles prozedural mit festen Startwerten, keine Wirkung auf den Zufall der übrigen Welt.
// Ereignisse (Album): marmot, eagle, ibex, rest. Orte hängen am Wegverlauf (PLAETZE.gletscher), nicht an festen Weltkoordinaten.
import * as THREE from 'three';
import { PLAETZE } from './plaetze.js';
import { kotaWay } from './kota.js';

const S = PLAETZE.gletscher;
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Orte (nur Weglänge und Abstand, kein Gelände nötig): der Wald im Skigebiet und die Welt-Bäume weichen über lifeKeep
const _A = kotaWay(S.way.map(([x, z]) => ({ x, z }))), _B = kotaWay(S.after.map(([x, z]) => ({ x, z }))), TOTAL = _A.len + _B.len, _r = seeded(99);
const at = (d, off) => { const q = d < _A.len ? _A.at(d) : _B.at(d - _A.len); return { x: q.x + q.nx * off, z: q.z + q.nz * off, tx: q.tx, tz: q.tz, nx: q.nx, nz: q.nz, ox: q.nx * Math.sign(off), oz: q.nz * Math.sign(off) }; };   // off > 0: links vom Weg (Gehrichtung bergauf)
const PLAN = {
  marmots: [[0.2, 5.5], [0.42, -6], [0.6, 5], [0.86, -5.5]].map(([d, off]) => at(TOTAL * d, off)),
  ibex: [[0.33, -9, 1], [0.7, 10, 0.92], [0.7, 12.5, 0.7]].map(([d, off, sc]) => ({ ...at(TOTAL * d, off), sc })),
  signs: [70, TOTAL * 0.34, TOTAL * 0.62].map((d) => ({ ...at(d, -2.7), d })),
  cairns: Array.from({ length: Math.floor((TOTAL - 50) / 31) }, (_, k) => { const d = 40 + 31 * k; return { ...at(d, (k % 2 ? 2.4 : -2.4) + (_r() - 0.5) * 0.5), d }; }),
  bank: at(TOTAL * 0.5, -2.8),
};
export const lifeKeep = (x, z, r = 0) => [...PLAN.marmots.map((q) => [q, 1.4]), ...PLAN.ibex.map((q) => [q, 1.6]), ...PLAN.signs.map((q) => [q, 1.2]), ...PLAN.cairns.map((q) => [q, 0.7]), [PLAN.bank, 2.2]].some(([q, m]) => Math.hypot(q.x - x, q.z - z) < m + r);

export function createTrailLife({ scene, player, ground, playerBlockers, clearArea, audio, puff, onThing, glowTex }) {
  const root = new THREE.Group(); scene.add(root);
  const rnd = seeded(4711);
  const lam = (c, e = 0.28) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e) });   // etwas Eigenlicht: nachts nicht tiefschwarz
  const M = {}, mat = (c, e) => (M[c + '/' + e] ||= lam(c, e));
  const mesh = (g, m, x = 0, y = 0, z = 0, parent = root) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };
  const ball = (r, m, sx, sy, sz, x, y, z, parent) => { const o = mesh(new THREE.SphereGeometry(r, 12, 9), m, x, y, z, parent); o.scale.set(sx, sy, sz); return o; };
  const near = (x, z) => Math.hypot(player.x - x, player.z - z);
  const rock = (r, x, z) => {   // rundlicher Fels mit Schneehaube
    const g = new THREE.Group(), y = ground(x, z); g.position.set(x, y, z); g.rotation.y = rnd() * 6; root.add(g);
    ball(r, mat(0x727a89), 1.15 + rnd() * 0.3, 0.62, 1, 0, r * 0.18, 0, g); ball(r * 0.8, mat(0xf2f6ff, 0.12), 1.05, 0.3, 0.9, 0, r * 0.52, 0, g);
    clearArea?.(x, z, r + 0.4); return { top: y + r * 0.62 };
  };
  const ticks = [], marks = {};   // marks: benannte Orte für Tests und Kamerafahrten

  // ---------- Murmeltier ----------
  function marmot() {
    const g = new THREE.Group(), fur = mat(0x8c7050), dark = mat(0x5e482f), light = mat(0xc7ae86), black = new THREE.MeshBasicMaterial({ color: 0x15110d });
    const body = new THREE.Group(); g.add(body);
    ball(0.21, fur, 1, 1.3, 0.95, 0, 0.27, 0, body); ball(0.15, light, 0.9, 1.1, 0.5, 0, 0.28, 0.12, body);   // Rumpf und heller Bauch
    const head = new THREE.Group(); head.position.set(0, 0.6, 0.05); body.add(head);
    ball(0.115, dark, 1, 0.95, 1.05, 0, 0, 0, head); ball(0.06, light, 1, 0.8, 1, 0, -0.03, 0.09, head); ball(0.018, black, 1, 0.8, 1, 0, -0.01, 0.145, head);
    for (const s of [-1, 1]) { ball(0.014, black, 1, 1, 1, s * 0.055, 0.03, 0.095, head); ball(0.028, dark, 1, 1.2, 0.5, s * 0.085, 0.085, -0.01, head); }
    for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.17, 7), dark, s * 0.11, 0.36, 0.14, body).rotation.x = 0.5; ball(0.03, light, 1, 0.7, 1.2, s * 0.11, 0.27, 0.2, body); ball(0.05, dark, 1, 0.55, 1.4, s * 0.1, 0.035, 0.11, body); }
    mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.2, 7), dark, 0, 0.1, -0.2, body).rotation.x = 1.0;
    ball(0.55, mat(0xe9eefa, 0.12), 1, 0.3, 1, 0, 0, 0, g);   // Schneewulst um den Bau
    const hole = mesh(new THREE.CircleGeometry(0.2, 14).rotateX(-Math.PI / 2), black, 0.5, 0.1, 0.25, g); hole.scale.set(1, 1, 0.7);
    return { g, body, head };
  }
  const marmots = [];
  for (const q of PLAN.marmots) {
    const m = marmot(), y = ground(q.x, q.z); m.g.position.set(q.x, y, q.z); m.g.rotation.y = Math.atan2(-q.ox, -q.oz); root.add(m.g);
    (marks['murmel' + marmots.length] = { x: q.x, z: q.z, ox: q.ox, oz: q.oz }); clearArea?.(q.x, q.z, 1.4); Object.assign(m, { x: q.x, z: q.z, y, state: 'up', k: 1, wait: 0, seen: false, alert: false, ph: rnd() * 6 }); marmots.push(m);
  }
  function marmotTick(t, dt, m) {
    const d = near(m.x, m.z);
    if (m.state === 'up') {
      if (d < 3.6) { m.state = 'hide'; m.wait = 28; audio?.marmot?.(); puff?.({ x: m.x, y: m.y + 0.3, z: m.z }, 4); }
      else if (d < 12) m.alert = true; else if (d > 16) m.alert = false;
    } else { m.wait -= dt; if (m.wait <= 0 && d > 9) m.state = 'up'; }
    m.k += ((m.state === 'up' ? 1 : 0) - m.k) * Math.min(1, dt * (m.state === 'hide' ? 9 : 1.4));
    const alert = m.alert && m.state === 'up';
    m.body.position.y = -0.55 + 0.55 * m.k; m.body.visible = m.k > 0.03; m.body.scale.y = 1 + (alert ? 0.08 : 0) + 0.012 * Math.sin(t * 2 + m.ph);   // atmet; richtet sich auf, wenn jemand kommt
    const tgt = alert ? Math.atan2(player.x - m.x, player.z - m.z) - m.g.rotation.y : Math.sin(t * 0.4 + m.ph) * 0.7;
    let dy = tgt - m.head.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); m.head.rotation.y += dy * Math.min(1, dt * 4);
    m.head.rotation.x = alert ? -0.2 : 0.1 + 0.08 * Math.sin(t * 1.3 + m.ph);
    if (!m.seen && d < 10 && m.state === 'up') { m.seen = true; onThing?.('marmot', { n: marmots.filter((q) => q.seen).length }); }
  }
  ticks.push((t, dt) => { for (const m of marmots) marmotTick(t, dt, m); });

  // ---------- Steinbock ----------
  function ibex() {
    const g = new THREE.Group(), fur = mat(0x9b8665), dark = mat(0x5b4a35), light = mat(0xcdbb98);
    const body = new THREE.Group(); body.position.y = 0.8; g.add(body);
    ball(0.3, fur, 1.0, 0.95, 1.9, 0, 0, 0, body); ball(0.22, light, 0.85, 0.7, 1.3, 0, -0.1, 0.2, body);
    for (const [x, z] of [[-0.16, 0.42], [0.16, 0.42], [-0.16, -0.42], [0.16, -0.42]]) { mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.78, 7), dark, x, -0.42, z, body); ball(0.045, dark, 1, 0.7, 1.3, x, -0.82, z + 0.02, body); }
    const neck = new THREE.Group(); neck.position.set(0, 0.1, 0.52); neck.rotation.x = -0.7; body.add(neck);
    mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.5, 8), fur, 0, 0.25, 0, neck);
    const head = new THREE.Group(); head.position.set(0, 0.52, 0.04); head.rotation.x = 0.7; neck.add(head);
    ball(0.12, fur, 1, 1, 1.35, 0, 0, 0.04, head); ball(0.07, light, 0.9, 0.9, 1.1, 0, -0.04, 0.17, head); ball(0.03, new THREE.MeshBasicMaterial({ color: 0x15110d }), 1, 1, 1, 0, -0.02, 0.24, head);
    mesh(new THREE.ConeGeometry(0.035, 0.14, 6), dark, 0, -0.18, 0.12, head).rotation.x = Math.PI;   // Bart
    for (const s of [-1, 1]) {   // Hörner: gebogen nach hinten
      const pts = Array.from({ length: 12 }, (_, i) => { const u = i / 11; return new THREE.Vector3(s * (0.06 + 0.07 * Math.sin(u * 2.2)), 0.08 + 0.5 * u - 0.1 * u * u, -0.02 - 0.42 * u * u); });
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.026, 6), mat(0xbfae8a), 0, 0.05, 0.02, head); ball(0.03, dark, 1, 1.5, 0.8, s * 0.1, 0.12, -0.02, head);
    }
    return { g, body, neck, head };
  }
  const ibexes = [];
  for (const q of PLAN.ibex) {   // zwei Böcke und ein Kitz
    const sc = q.sc, r = rock(sc < 0.8 ? 0.85 : 1.2, q.x, q.z), b = ibex(); b.g.scale.setScalar(sc); b.g.position.set(q.x, r.top - 0.08, q.z);
    b.g.rotation.y = Math.atan2(-q.ox, -q.oz) + (rnd() - 0.5) * 0.8; root.add(b.g); marks['bock' + ibexes.length] = { x: q.x, z: q.z, ox: q.ox, oz: q.oz }; Object.assign(b, { x: q.x, z: q.z, ph: rnd() * 6, seen: false, base: b.g.rotation.y, graze: 0 }); ibexes.push(b);
  }
  ticks.push((t, dt) => {
    for (const b of ibexes) {
      const d = near(b.x, b.z), alert = d < 16;
      b.graze = alert ? 0 : Math.max(0, Math.sin(t * 0.25 + b.ph));   // äst im Schnee, bis jemand kommt
      const ty = alert ? Math.atan2(player.x - b.x, player.z - b.z) : b.base; let dy = ty - b.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.g.rotation.y += dy * Math.min(1, dt * 2.5);
      b.neck.rotation.x += ((alert ? -0.35 : -0.7 + 1.0 * b.graze) - b.neck.rotation.x) * Math.min(1, dt * 3); b.head.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.05 * (1 - b.graze);
      b.body.position.y = 0.8 + 0.01 * Math.sin(t * 1.7 + b.ph);
      if (!b.seen && d < 14) { b.seen = true; onThing?.('ibex'); }
    }
  });

  // ---------- Adler: zieht seine Kreise über Höhle und Bergstation ----------
  const eagle = new THREE.Group(), wingM = new THREE.MeshLambertMaterial({ color: 0x5a4430, emissive: 0x2e2216, side: THREE.DoubleSide }), wings = [];
  { mesh(new THREE.SphereGeometry(0.35, 10, 8), mat(0x4e3a27, 0.4), 0, 0, 0, eagle).scale.set(0.55, 0.5, 1.7);
    ball(0.17, mat(0xe9dcc0, 0.3), 1, 1, 1.1, 0, 0.04, 0.58, eagle); mesh(new THREE.ConeGeometry(0.06, 0.2, 6), mat(0xe8b830, 0.4), 0, -0.01, 0.78, eagle).rotation.x = Math.PI / 2;
    const tail = mesh(new THREE.CylinderGeometry(0.1, 0.34, 0.6, 3, 1), mat(0x6a5238, 0.4), 0, 0, -0.85, eagle); tail.rotation.set(Math.PI / 2, 0, 0); tail.scale.set(1, 1, 0.12);
    for (const s of [-1, 1]) {
      const sh = [[0, -0.1], [0.9, -0.3], [2.0, -0.18], [2.5, 0.12], [2.15, 0.3], [1.85, 0.2], [1.55, 0.42], [1.2, 0.3], [0.95, 0.5], [0.5, 0.48], [0, 0.4]], pos = [0, 0, 0.1], idx = [];
      for (const [x, z] of sh) pos.push(x * s, 0.05 * Math.sin(x * 2), z); for (let i = 0; i < sh.length - 1; i++) idx.push(0, 1 + i, 2 + i);
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
      const w = new THREE.Group(); w.position.set(s * 0.1, 0.04, 0.05); w.add(new THREE.Mesh(gg, wingM)); eagle.add(w); wings.push([w, s]);
    }
  }
  eagle.scale.setScalar(2.4); root.add(eagle);
  const EC = { x: -29, z: -240 }, ER = 36; let ea = 0, cry = 12, eagleSeen = false;
  ticks.push((t, dt) => {
    ea += dt * 0.17; const rr = ER + 6 * Math.sin(ea * 0.7), x = EC.x + Math.cos(ea) * rr, z = EC.z + Math.sin(ea) * rr, y = ground(EC.x, EC.z) + 42 + 5 * Math.sin(ea * 1.3);
    eagle.position.set(x, y, z); eagle.rotation.set(0.05 * Math.sin(t * 1.1), -ea, 0.28 + 0.05 * Math.sin(t * 0.8), 'YXZ');   // dem Kreis folgen, nach innen geneigt
    for (const [w, s] of wings) w.rotation.z = s * (0.18 + 0.1 * Math.sin(t * 1.6 + (s > 0 ? 0 : 0.3)));
    const d = near(x, z); cry -= dt;
    if (d < 95 && cry <= 0) { cry = 30 + rnd() * 25; audio?.eagle?.(Math.max(0.3, 1 - d / 120)); }
    if (!eagleSeen && d < 75) { eagleSeen = true; onThing?.('eagle'); }
  });

  // ---------- Wegweiser mit Restweg ----------
  const sign = (txt, sub) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#a8794a'; g.fillRect(0, 0, 512, 128); g.fillStyle = 'rgba(60,35,15,0.35)'; for (let i = 0; i < 9; i++) g.fillRect(0, 8 + i * 14, 512, 2);
    g.strokeStyle = '#4a2f18'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 122); g.fillStyle = '#fff4dc'; g.font = 'bold 46px Georgia, serif'; g.textAlign = 'center'; g.fillText(txt, 256, 60); g.font = '30px Georgia, serif'; g.fillStyle = '#ffe3a0'; g.fillText(sub, 256, 104);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t, emissive: 0x6a4a28 });
  };
  for (const q of PLAN.signs) {
    const d = q.d, total = TOTAL, g = new THREE.Group(); marks['schild' + Object.keys(marks).length] = { x: q.x, z: q.z, tx: q.tx, tz: q.tz }; g.position.set(q.x, ground(q.x, q.z), q.z); g.rotation.y = Math.atan2(-q.tx, -q.tz); root.add(g);   // Bretter zeigen dem Bergsteiger entgegen
    mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 7), mat(0x5a3a1e), 0, 1.15, 0, g);
    mesh(new THREE.BoxGeometry(1.5, 0.34, 0.06), sign('Gletscherhöhle ➜', Math.round((total - d) / 5) * 5 + ' m'), 0.15, 1.95, 0.06, g).rotation.z = 0.03;
    mesh(new THREE.BoxGeometry(1.2, 0.3, 0.06), sign('⬅ Dorf', Math.round(d / 5) * 5 + ' m'), -0.1, 1.5, 0.06, g).rotation.z = -0.04;
    ball(0.22, mat(0xf4f8ff, 0.12), 1, 0.4, 1, 0, 2.32, 0, g);
    playerBlockers?.push({ x: q.x, z: q.z, r: 0.25 }); clearArea?.(q.x, q.z, 1.2);
  }

  // ---------- Steinmännchen ----------
  for (const q of PLAN.cairns) {
    const g = new THREE.Group(); g.position.set(q.x, ground(q.x, q.z), q.z); root.add(g);
    let y = 0; for (let k = 0; k < 4; k++) { const r = 0.2 - k * 0.04, o = ball(r, mat(0x7d8594 + k * 0x050403), 1.25, 0.55, 1.05, (rnd() - 0.5) * 0.04, y + r * 0.45, (rnd() - 0.5) * 0.04, g); o.rotation.y = rnd() * 3; y += r * 0.85; }
    ball(0.11, mat(0xf4f8ff, 0.12), 1, 0.35, 1, 0, y + 0.02, 0, g); playerBlockers?.push({ x: q.x, z: q.z, r: 0.22 }); clearArea?.(q.x, q.z, 0.6);
  }

  // ---------- Rastplatz: Bank mit Aussicht und eine Laterne ----------
  { const q = PLAN.bank, g = new THREE.Group(); marks.bank = { x: q.x, z: q.z, ox: -q.nx, oz: -q.nz }; g.position.set(q.x, ground(q.x, q.z), q.z); g.rotation.y = Math.atan2(-q.nx, -q.nz) + Math.PI; root.add(g);   // schaut ins Tal
    const wood = mat(0x8a5a32, 0.2), dk = mat(0x4e3019, 0.2);
    mesh(new THREE.BoxGeometry(1.7, 0.08, 0.5), wood, 0, 0.5, 0, g); mesh(new THREE.BoxGeometry(1.7, 0.4, 0.06), wood, 0, 0.82, -0.24, g).rotation.x = -0.12;
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.08, 0.5, 0.45), dk, s * 0.7, 0.25, 0, g);
    ball(0.8, mat(0xf4f8ff, 0.14), 1, 0.07, 0.3, 0, 0.58, 0, g);
    mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.0, 6), dk, 1.3, 1.0, -0.1, g); mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), new THREE.MeshBasicMaterial({ color: 0xffd48a }), 1.3, 2.1, -0.1, g); mesh(new THREE.ConeGeometry(0.17, 0.14, 4), dk, 1.3, 2.32, -0.1, g);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex?.(), color: 0xffb25a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(2.6, 2.6, 1); gl.position.set(1.3, 2.1, -0.1); g.add(gl);
    playerBlockers?.push({ x: q.x, z: q.z, r: 0.9 }); clearArea?.(q.x, q.z, 2);
    let seen = false; ticks.push(() => { if (!seen && near(q.x, q.z) < 3.2) { seen = true; onThing?.('rest'); } }); }

  // ---------- Wimpelkette über der Furt ----------
  const flags = [];
  { const cc = S.cross, cr = S.creek, i = Math.max(1, cr.findIndex(([x, z]) => Math.hypot(x - cc.x, z - cc.z) < 3.5)), a = cr[i - 1], b = cr[Math.min(cr.length - 1, i + 1)];
    const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / tl, nz = (b[0] - a[0]) / tl, H = 6.5, W = 6.3;
    const ends = [-1, 1].map((s) => ({ x: cc.x + nx * W * s, z: cc.z + nz * W * s })), top = ends.map((e) => ground(e.x, e.z) + H);
    for (const e of ends) { mesh(new THREE.CylinderGeometry(0.07, 0.1, H + 0.3, 7), mat(0x6a4326), e.x, ground(e.x, e.z) + (H + 0.3) / 2, e.z); clearArea?.(e.x, e.z, 1); playerBlockers?.push({ x: e.x, z: e.z, r: 0.2 }); }
    const N = 15, cols = [0xe0443c, 0xf0b53a, 0x3b9ae0, 0xf4f4ee, 0x45b36b], tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0, 0, 0.2, 0, 0, 0, -0.55, 0], 3)); tri.setIndex([0, 1, 2]); tri.computeVertexNormals();
    const pts = [], sag = 1.1; for (let j = 0; j <= 40; j++) { const u = j / 40; pts.push(new THREE.Vector3(ends[0].x + (ends[1].x - ends[0].x) * u, top[0] + (top[1] - top[0]) * u - 4 * sag * u * (1 - u), ends[0].z + (ends[1].z - ends[0].z) * u)); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 4), mat(0x2a2a2a, 0.3));
    for (let j = 0; j < N; j++) { const p = pts[Math.round((j + 0.5) / N * 40)], f = mesh(tri, new THREE.MeshBasicMaterial({ color: cols[j % cols.length], side: THREE.DoubleSide }), p.x, p.y, p.z); f.userData.r = Math.atan2(nz, -nx) + Math.PI / 2; f.userData.ph = j * 0.9; f.scale.setScalar(1.6); flags.push(f); }
  }
  ticks.push((t) => { for (const f of flags) { f.rotation.set(0, f.userData.r + Math.sin(t * 1.4 + f.userData.ph) * 0.2, Math.sin(t * 2.2 + f.userData.ph) * 0.18); } });

  return { tick(t, dt) { for (const f of ticks) f(t, dt); }, info: () => ({ marmots: marmots.map((m) => ({ x: +m.x.toFixed(1), z: +m.z.toFixed(1), state: m.state, seen: m.seen })), ibex: ibexes.length, eagle: { x: +eagle.position.x.toFixed(1), y: +eagle.position.y.toFixed(1), z: +eagle.position.z.toFixed(1) } }), marmots, ibexes, eagle, marks };
}
