// Leben am Gletscherpfad (Feelgood): Murmeltiere an Bauen, ein kreisender Adler, Steinböcke auf Felsen, Wegweiser mit Restweg, Steinmännchen,
// eine Rastbank mit Laterne. Alles prozedural mit festen Startwerten, keine Wirkung auf den Zufall der übrigen Welt.
// Ereignisse (Album): marmot, eagle, ibex, rest. Orte hängen am Wegverlauf (PLAETZE.gletscher), nicht an festen Weltkoordinaten.
import * as THREE from 'three';
import { PLAETZE } from './plaetze.js';
import { kotaWay } from './kota.js';
import { fur } from './schneetroll.js';
import { fabric } from './detail.js';

const S = PLAETZE.gletscher;
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Orte (nur Weglänge und Abstand, kein Gelände nötig): der Wald im Skigebiet und die Welt-Bäume weichen über lifeKeep
const _A = kotaWay(S.way.map(([x, z]) => ({ x, z }))), _B = kotaWay(S.after.map(([x, z]) => ({ x, z }))), TOTAL = _A.len + _B.len, _r = seeded(99);
const at = (d, off) => { const q = d < _A.len ? _A.at(d) : _B.at(d - _A.len); return { x: q.x + q.nx * off, z: q.z + q.nz * off, tx: q.tx, tz: q.tz, nx: q.nx, nz: q.nz, ox: q.nx * Math.sign(off), oz: q.nz * Math.sign(off) }; };   // off > 0: links vom Weg (Gehrichtung bergauf)
const WSEG = []; for (const pts of [S.way, S.after, S.top]) for (let i = 1; i < pts.length; i++) WSEG.push([...pts[i - 1], ...pts[i]]);
const wayDist = (x, z) => Math.min(...WSEG.map(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - x, az + dz * t - z); }));
const PLAN = {
  marmots: [[0.2, 5.5], [0.42, -6], [0.6, 5], [0.86, -5.5]].map(([d, off]) => at(TOTAL * d, off)),
  ibex: [[0.33, -9, 1], [0.7, 10, 0.92], [0.703, 12.5, 0.7]].map(([d, off, sc]) => {   // Kehren liegen eng beisammen: den Platz suchen, der von jedem Wegstück (auch den anderen Kehren) mindestens 7,5 m entfernt ist
    const sgn = Math.sign(off); let best = null;
    for (let k = 0; k < 14 && !best; k++) for (const sg of k ? [sgn, -sgn] : [sgn]) { const q = at(TOTAL * d, sg * (Math.abs(off) + k * 1.3)); if (wayDist(q.x, q.z) >= 7.5) { best = q; break; } }
    return { ...(best || at(TOTAL * d, off)), sc };
  }),
  signs: [TOTAL * 0.34, TOTAL * 0.62].map((d) => ({ ...at(d, -2.7), d })),
  cairns: Array.from({ length: Math.floor((TOTAL - 50) / 31) }, (_, k) => { const d = 40 + 31 * k; return { ...at(d, (k % 2 ? 2.4 : -2.4) + (_r() - 0.5) * 0.5), d }; }),
  bank: at(TOTAL * 0.5, -2.8),
  gipfelbank: { x: -5.2, z: -263, nx: 0.9, nz: 0.43 },
};
export const lifeKeep = (x, z, r = 0) => [...PLAN.marmots.map((q) => [q, 1.4]), ...PLAN.ibex.map((q) => [q, 1.6]), ...PLAN.signs.map((q) => [q, 1.2]), ...PLAN.cairns.map((q) => [q, 0.7]), [PLAN.bank, PLAN.gipfelbank, 2.2]].some(([q, m]) => Math.hypot(q.x - x, q.z - z) < m + r);

const benches = []; const sit = { k: 0, n: 0 };   // Sitzhöhe: 0 stehend … 1 sitzend (senkt die Augenhöhe)
export function createTrailLife({ scene, player, ground, playerBlockers, clearArea, audio, puff, onThing, glowTex, things, keys = new Set(), joy = { x: 0, y: 0 } }) {
  const root = new THREE.Group(); scene.add(root);
  const rnd = seeded(4711);
  const lam = (c, e = 0.28) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e) });   // etwas Eigenlicht: nachts nicht tiefschwarz
  const M = {}, mat = (c, e) => (M[c + '/' + e] ||= lam(c, e));
  const RK = {}, rockM = (c) => (RK[c] ||= fabric(lam(c), 'rock')), FT = {}, feathM = (c) => (FT[c] ||= fabric(lam(c, 0.4), 'feathers'));   // Gestein mit Schichten, Gefieder mit Federbändern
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
  const sp = (r) => new THREE.SphereGeometry(r, 18, 12), furRegs = [];   // Fell-Hüllen je Tier: nur in der Nähe gezeichnet (Bildrate)
  function marmot() {
    const g = new THREE.Group(), reg = [], dark = mat(0x5e482f), light = mat(0xc7ae86), black = new THREE.MeshBasicMaterial({ color: 0x15110d }), tooth = mat(0xf4efe2, 0.4), nose = mat(0x3a2a24); furRegs.push({ g, reg });
    const body = new THREE.Group(); g.add(body);
    fur(body, sp(0.21), 0x8c7050, 0, 0.27, 0, 1, 1.3, 0.95, 4, 0.035, reg); fur(body, sp(0.15), 0xc7ae86, 0, 0.27, 0.11, 0.9, 1.15, 0.55, 3, 0.03, reg);   // Rumpf, heller Bauch
    fur(body, sp(0.12), 0x6e5538, 0, 0.42, -0.1, 1.2, 0.7, 1, 3, 0.03, reg);   // dunklerer Rücken
    const head = new THREE.Group(); head.position.set(0, 0.6, 0.05); body.add(head);
    fur(head, sp(0.115), 0x5e482f, 0, 0, 0, 1.05, 0.95, 1.05, 3, 0.03, reg); fur(head, sp(0.065), 0xc7ae86, 0, -0.035, 0.08, 1.05, 0.8, 1.1, 2, 0.02, reg);   // Kopf und helle Schnauze
    for (const s of [-1, 1]) fur(head, sp(0.05), 0x7a6040, s * 0.08, -0.025, 0.04, 1, 0.8, 0.9, 2, 0.025, reg);   // Backen
    ball(0.02, nose, 1.3, 0.9, 1, 0, -0.012, 0.15, head);
    mesh(new THREE.BoxGeometry(0.028, 0.03, 0.01), tooth, -0.009, -0.062, 0.138, head); mesh(new THREE.BoxGeometry(0.028, 0.03, 0.01), tooth, 0.009, -0.062, 0.138, head);   // die Nagezähne
    for (const s of [-1, 1]) {
      ball(0.017, black, 1, 1.1, 0.7, s * 0.058, 0.03, 0.094, head); ball(0.005, new THREE.MeshBasicMaterial({ color: 0xffffff }), 1, 1, 1, s * 0.062, 0.037, 0.106, head);   // Augen mit Glanzpunkt
      fur(head, sp(0.026), 0x5e482f, s * 0.086, 0.085, -0.01, 1, 1.2, 0.5, 2, 0.02, reg);   // runde kleine Ohren
      for (const k of [-1, 0, 1]) mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.1, 3), mat(0xe8dcc4, 0.4), s * 0.085, -0.03 + k * 0.014, 0.13, head).rotation.z = Math.PI / 2 + s * k * 0.12;   // Schnurrhaare
    }
    for (const s of [-1, 1]) {
      mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.17, 7), dark, s * 0.11, 0.36, 0.14, body).rotation.x = 0.5;   // Vorderpfoten
      fur(body, sp(0.032), 0xc7ae86, s * 0.11, 0.27, 0.2, 1, 0.75, 1.2, 2, 0.02, reg); for (const k of [-1, 0, 1]) mesh(new THREE.ConeGeometry(0.006, 0.03, 4), black, s * 0.11 + k * 0.014, 0.255, 0.235, body).rotation.x = Math.PI / 2 + 0.3;   // Krallen
      fur(body, sp(0.05), 0x5e482f, s * 0.1, 0.035, 0.11, 1, 0.55, 1.4, 2, 0.02, reg);   // Hinterfüße
    }
    fur(body, new THREE.CapsuleGeometry(0.04, 0.16, 4, 10), 0x5e482f, 0, 0.12, -0.24, 1, 1, 1, 2, 0.03, reg).rotation.x = 1.1;   // buschiger Schwanz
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
    const g = new THREE.Group(), reg = [], dark = mat(0x5b4a35), light = mat(0xcdbb98), black = new THREE.MeshBasicMaterial({ color: 0x15110d }), horn = mat(0xbfae8a), hoof = mat(0x2b231a, 0.1); furRegs.push({ g, reg });
    const body = new THREE.Group(); body.position.y = 0.8; g.add(body);
    fur(body, sp(0.3), 0x9b8665, 0, 0, 0, 1.0, 0.95, 1.9, 4, 0.06, reg); fur(body, sp(0.22), 0xd8c8a6, 0, -0.1, 0.18, 0.85, 0.7, 1.3, 3, 0.05, reg);   // Zottelfell, heller Bauch
    fur(body, sp(0.18), 0x7a6648, 0, 0.14, -0.1, 1, 0.6, 1.6, 3, 0.05, reg);   // dunkler Aalstrich über dem Rücken
    for (const sx of [-1, 1]) { fur(body, sp(0.1), 0x867251, sx * 0.25, -0.05, 0.05, 0.22, 0.4, 2.2, 3, 0.05, reg); }   // schmaler, weicher Flankenstreif (die Brust bleibt hell wie der Hals)   // dunkler Flankenstreif, dunkle Brust
    for (const [x, z] of [[-0.16, 0.42], [0.16, 0.42], [-0.16, -0.42], [0.16, -0.42]]) {   // Beine: Oberschenkel, Gelenk, dünner Lauf, gespaltener Huf
      fur(body, sp(0.075), 0x9b8665, x, -0.2, z, 1, 1.9, 1, 2, 0.04, reg);
      mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.5, 7), dark, x, -0.6, z, body); ball(0.038, dark, 1, 1, 1, x, -0.36, z, body);
      for (const h of [-1, 1]) ball(0.026, hoof, 0.8, 1.1, 1.5, x + h * 0.017, -0.86, z + 0.015, body);
    }
    mesh(new THREE.ConeGeometry(0.05, 0.14, 6), dark, 0, 0.12, -0.58, body).rotation.x = -2.3;   // kurzer Stummelschwanz
    const neck = new THREE.Group(); neck.position.set(0, 0.1, 0.52); neck.rotation.x = -0.7; body.add(neck);
    fur(neck, new THREE.CylinderGeometry(0.1, 0.15, 0.5, 12), 0x9b8665, 0, 0.25, 0, 1, 1, 1, 3, 0.05, reg);
    fur(neck, sp(0.12), 0xb8a584, 0, 0.05, 0.02, 1, 1.4, 1.3, 3, 0.07, reg);   // Mähne
    const head = new THREE.Group(); head.position.set(0, 0.52, 0.04); head.rotation.x = 0.7; neck.add(head);
    fur(head, sp(0.12), 0x9b8665, 0, 0, 0.04, 1, 1, 1.35, 3, 0.03, reg); fur(head, sp(0.07), 0xcdbb98, 0, -0.04, 0.17, 0.9, 0.9, 1.15, 2, 0.02, reg);
    ball(0.03, mat(0x2a211b, 0.1), 1.2, 0.9, 1, 0, -0.02, 0.24, head);   // Nase
    mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), dark, 0, 0.03, 0.2, head).rotation.x = 0.1;   // dunkle Gesichtsstreifen
    fur(head, new THREE.ConeGeometry(0.04, 0.18, 8), 0x4a3b2a, 0, -0.2, 0.12, 1, 1, 1, 2, 0.03, reg).rotation.x = Math.PI;   // Kinnbart
    for (const s of [-1, 1]) {
      ball(0.02, new THREE.MeshBasicMaterial({ color: 0xc8a24a }), 1, 1, 0.5, s * 0.1, 0.04, 0.1, head); ball(0.01, black, 1.6, 0.5, 1, s * 0.108, 0.04, 0.105, head);   // Auge mit waagerechter Pupille
      mesh(new THREE.ConeGeometry(0.035, 0.12, 6), dark, s * 0.12, 0.1, -0.03, head).rotation.z = -s * 1.2;   // Ohren
      const pts = Array.from({ length: 14 }, (_, i) => { const u = i / 13; return new THREE.Vector3(s * (0.05 + 0.07 * Math.sin(u * 2.2)), 0.0 + 0.5 * u - 0.1 * u * u, -0.02 - 0.42 * u * u); });   // Hörner: gebogen nach hinten, mit Wülsten
      const cv = new THREE.CatmullRomCurve3(pts); mesh(new THREE.TubeGeometry(cv, 24, 0.028, 7), horn, 0, 0.05, 0.02, head);
      for (let i = 1; i < 12; i++) { const q = cv.getPoint(i / 12), tg = cv.getTangent(i / 12), r = mesh(new THREE.TorusGeometry(0.03 * (1 - i * 0.035), 0.008, 5, 10), dark, q.x, q.y + 0.05, q.z + 0.02, head); r.lookAt(r.position.clone().add(tg)); }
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

  // ---------- Spuren im Schnee: Hasenfährten queren den Weg, Murmeltiere laufen von ihrem Bau weg, ein Fuchs schnürt am Hang entlang ----------
  {
    const tr = [], add = (x0, z0, x1, z1, kind, seed) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / (kind === 'fox' ? 0.55 : 0.4)), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      for (let i = 0; i < n; i++) {
        const u = i / n, w = Math.sin(u * 6 + seed) * 1.3 * Math.sin(u * Math.PI), px = x0 + dx * L * u - dz * w, pz = z0 + dz * L * u + dx * w;
        const h = Math.atan2(dx - dz * Math.cos(u * 6 + seed) * 0.4, dz + dx * Math.cos(u * 6 + seed) * 0.4), side = kind === 'fox' ? 0 : (i % 2 ? 1 : -1) * 0.1, lead = kind === 'hare' && i % 2 ? 0.28 : 0;
        const x = px - dz * side + dx * lead, z = pz + dx * side + dz * lead;
        if (kind === 'hare') tr.push([x, z, h, i % 2 ? 0.1 : 0.06, i % 2 ? 0.2 : 0.11]);   // hinten lange Ballen, vorn kleine
        else tr.push([x, z, h, kind === 'fox' ? 0.06 : 0.05, kind === 'fox' ? 0.08 : 0.07]);
      }
    };
    PLAN.marmots.forEach((q, i) => add(q.x, q.z, q.x + q.nx * (i % 2 ? -1 : 1) * 12 + q.tx * 3, q.z + q.nz * (i % 2 ? -1 : 1) * 12 + q.tz * 3, 'marmot', i * 2));
    for (const [d, sd] of [[0.2, 1], [0.35, -1], [0.55, 1], [0.66, -1]]) { const a0 = at(TOTAL * d, -9 * sd), a1 = at(TOTAL * d, 9 * sd); add(a0.x, a0.z, a1.x, a1.z, 'hare', d * 20); }
    { const a0 = at(TOTAL * 0.45, 7), a1 = at(TOTAL * 0.52, 8); add(a0.x, a0.z, a1.x, a1.z, 'fox', 1.7); }
    const m = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6b7ca6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), tr.length), o = new THREE.Object3D();
    tr.forEach(([x, z, h, rx, rz], i) => { o.position.set(x, ground(x, z) + 0.02, z); o.rotation.set(0, h, 0); o.scale.set(rx * 1.5, 1, rz * 1.5); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false; root.add(m);
  }

  ticks.push(() => { for (const f of furRegs) { const on = near(f.g.position.x, f.g.position.z) < 30; if (f.on !== on) { f.on = on; for (const m of f.reg) m.visible = on; } } });   // Fell nur in der Nähe

  // ---------- Adler: zieht seine Kreise über Höhle und Bergstation ----------
  const eagle = new THREE.Group(), wingM = fabric(new THREE.MeshLambertMaterial({ color: 0x5a4430, emissive: 0x2e2216, side: THREE.DoubleSide }), 'feathers'), wings = [];
  { mesh(new THREE.SphereGeometry(0.35, 10, 8), feathM(0x4e3a27), 0, 0, 0, eagle).scale.set(0.55, 0.5, 1.7);
    ball(0.17, mat(0xe9dcc0, 0.3), 1, 1, 1.1, 0, 0.04, 0.58, eagle); mesh(new THREE.ConeGeometry(0.06, 0.2, 6), mat(0xe8b830, 0.4), 0, -0.01, 0.78, eagle).rotation.x = Math.PI / 2;
    const tail = mesh(new THREE.CylinderGeometry(0.1, 0.34, 0.6, 3, 1), mat(0x6a5238, 0.4), 0, 0, -0.85, eagle); tail.rotation.set(Math.PI / 2, 0, 0); tail.scale.set(1, 1, 0.12);
    ball(0.2, feathM(0x6a5238), 1, 0.9, 1.1, 0, 0.0, 0.42, eagle);   // Halskrause
    mesh(new THREE.ConeGeometry(0.035, 0.12, 5), mat(0xe8b830, 0.4), 0, -0.09, 0.84, eagle).rotation.x = -2.6;   // Hakenspitze
    for (const s of [-1, 1]) {
      ball(0.028, mat(0x111111, 0.2), 1, 1, 1, s * 0.12, 0.09, 0.66, eagle); mesh(new THREE.BoxGeometry(0.1, 0.02, 0.1), mat(0x4e3a27, 0.4), s * 0.12, 0.13, 0.65, eagle);   // Auge mit Braue
      for (let k = -1; k <= 1; k++) mesh(new THREE.ConeGeometry(0.012, 0.14, 4), mat(0x222018, 0.4), s * 0.1 + k * 0.03, -0.27, 0.1 + 0.02 * k, eagle);   // Fänge mit Krallen
      mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 5), mat(0xe8b830, 0.4), s * 0.1, -0.17, 0.1, eagle);
    }
    for (let k = -2; k <= 2; k++) { const f = mesh(new THREE.BoxGeometry(0.1, 0.01, 0.55), mat(k % 2 ? 0x6a5238 : 0xd8c8a8, 0.4), k * 0.09, 0, -1.15, eagle); f.rotation.y = k * 0.13; }   // gefächerter Stoß
    for (const s of [-1, 1]) {
      const sh = [[0, -0.1], [0.9, -0.3], [2.0, -0.18], [2.5, 0.12], [2.15, 0.3], [1.85, 0.2], [1.55, 0.42], [1.2, 0.3], [0.95, 0.5], [0.5, 0.48], [0, 0.4]], pos = [0, 0, 0.1], idx = [];
      for (const [x, z] of sh) pos.push(x * s, 0.05 * Math.sin(x * 2), z); for (let i = 0; i < sh.length - 1; i++) idx.push(0, 1 + i, 2 + i);
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
      const w = new THREE.Group(); w.position.set(s * 0.1, 0.04, 0.05); w.add(new THREE.Mesh(gg, wingM)); eagle.add(w); for (let k = 0; k < 5; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.07), wingM); f.position.set(s * (2.0 + k * 0.1), 0.02, 0.2 - k * 0.07); f.rotation.y = s * (0.5 - k * 0.25) * -1; w.add(f); }   // gespreizte Handschwingen
      wings.push([w, s]);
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
    const d = q.d, total = TOTAL, g = new THREE.Group(), a = at(d - 7, 0), f = at(d + 12, 0), ax = q.x - a.x, az = q.z - a.z, al = Math.hypot(ax, az) || 1;
    const rx = -az / al, rz = ax / al, turn = ((f.x - q.x) * rx + (f.z - q.z) * rz) / (Math.hypot(f.x - q.x, f.z - q.z) || 1);   // Pfeil nach dem, was der Wanderer von hier aus sieht: rechts, links oder geradeaus
    marks['schild' + Object.keys(marks).length] = { x: q.x, z: q.z, tx: ax / al, tz: az / al }; g.position.set(q.x, ground(q.x, q.z), q.z); g.rotation.y = Math.atan2(-ax, -az); root.add(g);   // Bret zeigt dem Wanderer entgegen
    mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 7), mat(0x5a3a1e), 0, 1.15, 0, g);
    mesh(new THREE.BoxGeometry(1.5, 0.34, 0.06), sign('Gletscherhöhle ' + (turn > 0.35 ? '➜' : turn < -0.35 ? '⬅' : '⬆'), Math.round((total - d) / 5) * 5 + ' m'), 0.15, 1.95, 0.06, g).rotation.z = 0.03;
    ball(0.22, mat(0xf4f8ff, 0.12), 1, 0.4, 1, 0, 2.32, 0, g);
    playerBlockers?.push({ x: q.x, z: q.z, r: 0.25 }); clearArea?.(q.x, q.z, 1.2);
  }

  // ---------- Steinmännchen ----------
  for (const q of PLAN.cairns) {
    const g = new THREE.Group(); g.position.set(q.x, ground(q.x, q.z), q.z); root.add(g);
    let y = 0; for (let k = 0; k < 4; k++) { const r = 0.2 - k * 0.04, o = ball(r, rockM(0x7d8594 + k * 0x050403), 1.25, 0.55, 1.05, (rnd() - 0.5) * 0.04, y + r * 0.45, (rnd() - 0.5) * 0.04, g); o.rotation.y = rnd() * 3; y += r * 0.85; }
    ball(0.11, mat(0xf4f8ff, 0.12), 1, 0.35, 1, 0, y + 0.02, 0, g); playerBlockers?.push({ x: q.x, z: q.z, r: 0.22 }); clearArea?.(q.x, q.z, 0.6);
  }

  // ---------- Rastplatz: Bank mit Aussicht und eine Laterne ----------
  const makeBench = (q, name, first) => { const g = new THREE.Group(); marks[name] = { x: q.x, z: q.z, ox: -q.nx, oz: -q.nz }; g.position.set(q.x, ground(q.x, q.z), q.z); g.rotation.y = Math.atan2(-q.nx, -q.nz) + Math.PI; root.add(g);   // schaut ins Tal
    const grain = (base) => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 128, 64); for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(30,15,5,${0.1 + (i % 4) * 0.05})`; x.lineWidth = 1 + (i % 3) * 0.6; x.beginPath(); const y = Math.random() * 64; x.moveTo(0, y); x.bezierCurveTo(40, y + (Math.random() - 0.5) * 6, 80, y + (Math.random() - 0.5) * 6, 128, y + (Math.random() - 0.5) * 4); x.stroke(); } x.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 4; i++) x.fillRect(0, i * 16 - 1, 128, 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t, emissive: new THREE.Color(base).multiplyScalar(0.18) }); };   // Holzmaserung mit Fugen
    const wood = fabric(grain('#b07a46'), 'wood'), dk = fabric(grain('#6a4426'), 'wood');
    mesh(new THREE.BoxGeometry(1.7, 0.08, 0.5), wood, 0, 0.5, 0, g); mesh(new THREE.BoxGeometry(1.7, 0.4, 0.06), wood, 0, 0.82, -0.24, g).rotation.x = -0.12;
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.08, 0.5, 0.45), dk, s * 0.7, 0.25, 0, g);
    ball(0.8, mat(0xf4f8ff, 0.14), 1, 0.07, 0.3, 0, 0.58, 0, g);
    mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.0, 6), dk, 1.3, 1.0, -0.1, g); mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), new THREE.MeshBasicMaterial({ color: 0xffd48a }), 1.3, 2.1, -0.1, g); mesh(new THREE.ConeGeometry(0.17, 0.14, 4), dk, 1.3, 2.32, -0.1, g);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex?.(), color: 0xffb25a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(2.6, 2.6, 1); gl.position.set(1.3, 2.1, -0.1); g.add(gl);
    const blk = { x: q.x, z: q.z, r: 0.9 }; playerBlockers?.push(blk); clearArea?.(q.x, q.z, 2);
    const fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y), MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    let seated = false;
    const stand = () => { if (seated) sit.n--; seated = false; blk.r = 0.9; thing.label = '🪑 Hinsetzen und die Aussicht genießen'; };
    const thing = { x: q.x + fx * 0.9, z: q.z + fz * 0.9, see: { x: q.x, z: q.z }, r: 2.8, w: 1.4, label: '🪑 Hinsetzen und die Aussicht genießen', action: () => { if (seated) return stand(); seated = true; sit.n++; blk.r = 0; player.x = q.x; player.z = q.z; player.vx = player.vz = 0; player.yaw = Math.atan2(-fx, -fz); player.pitch = 0.02; thing.label = '🧍 Aufstehen'; onThing?.('rest'); } };
    things?.push(thing); benches.push(thing);
    ticks.push((t, dt) => { if (first) sit.k += ((sit.n > 0 ? 1 : 0) - sit.k) * Math.min(1, dt * 4); if (!seated) return; player.x = q.x; player.z = q.z; player.vx = player.vz = 0; player.jy = 0; player.vy = 0; if (MOVE.some((k) => keys.has(k)) || Math.hypot(joy.x || 0, joy.y || 0) > 0.25) stand(); });
    let seen = false; ticks.push(() => { if (!seen && near(q.x, q.z) < 3.2) { seen = true; onThing?.('rest'); } }); ; };
  sit.n = 0; makeBench(PLAN.bank, 'bank', true);
  makeBench(PLAN.gipfelbank, 'gipfelbank', false);   // Aussichtsbank am Gipfelweg: Blick nach Osten über Skihang und Dorf (nach Westen steht der Kamm)

  return { tick(t, dt) { for (const f of ticks) f(t, dt); }, get lift() { return -0.5 * sit.k; }, bench: (i = 0) => benches[i], info: () => ({ marmots: marmots.map((m) => ({ x: +m.x.toFixed(1), z: +m.z.toFixed(1), state: m.state, seen: m.seen })), ibex: ibexes.length, eagle: { x: +eagle.position.x.toFixed(1), y: +eagle.position.y.toFixed(1), z: +eagle.position.z.toFixed(1) } }), marmots, ibexes, eagle, marks };
}
