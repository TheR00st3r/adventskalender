// Märchenpfad: zehn kleine Stationen den Gletscherpfad hinauf, damit es unterwegs immer wieder etwas Neues zu entdecken gibt
// (zwischen Murmeltieren, Steinböcken, Bank und Furt): Laternenbaum, Wichtelhaus, schlafender Fuchs, Eule, Runenkreis, Schneemann-Familie,
// Hasen an der Futterkrippe, Eistor über dem Weg, Wunschbrunnen, Kristallgarten. Beim ersten Vorbeikommen eine kurze Meldung (einmal je Gerät).
// Orte hängen am Wegverlauf (wie gletscherleben.js); taleKeep hält Wald und Wegschmuck fern. Feste Startwerte, keine Wirkung auf den Zufall der Welt.
import * as THREE from 'three';
import { PLAETZE } from './plaetze.js';
import { kotaWay } from './kota.js';
import { tierGeo, tierSnow } from './geom.js';
import { toast } from './ui.js';

const S = PLAETZE.gletscher;
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const _A = kotaWay(S.way.map(([x, z]) => ({ x, z }))), _B = kotaWay(S.after.map(([x, z]) => ({ x, z }))), TOTAL = _A.len + _B.len;
const at = (d, off) => { const q = d < _A.len ? _A.at(d) : _B.at(d - _A.len); return { x: q.x + q.nx * off, z: q.z + q.nz * off, tx: q.tx, tz: q.tz, ox: q.nx * (Math.sign(off) || 1), oz: q.nz * (Math.sign(off) || 1) }; };
const WSEG = []; for (const pts of [S.way, S.after, S.top]) for (let i = 1; i < pts.length; i++) WSEG.push([...pts[i - 1], ...pts[i]]);
const wayDist = (x, z) => Math.min(...WSEG.map(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - x, az + dz * t - z); }));

// f = Anteil der Weglänge, off = Abstand zur Wegmitte (+ links, − rechts bergauf), r = Platzbedarf; neben dem Weg wird gerückt, bis kein anderes Wegstück (Kehren) zu nah ist
const DEF = [
  { id: 'laternen', f: 0.13, off: 4.2, r: 1.8, text: '🏮 Ein Laternenbaum – jemand hat dir den Weg in den Wald beleuchtet.' },
  { id: 'wichtel', f: 0.25, off: -4.0, r: 1.5, text: '🍄 Ein Wichtelhaus im Baumstumpf! Drinnen brennt noch Licht …' },
  { id: 'fuchs', f: 0.29, off: -4.6, r: 2.6, text: '🦊 Pssst … unter der Tanne schläft ein Fuchs, zusammengerollt im Schnee.' },
  { id: 'eule', f: 0.385, off: -4.2, r: 1.3, text: '🦉 Uhuu! Die Eule im alten Baum hat dich längst gesehen.' },
  { id: 'runen', f: 0.46, off: 6.0, r: 3.0, text: '✨ Ein Steinkreis – seine Runen leuchten auf, wenn man näher kommt.' },
  { id: 'schneemann', f: 0.555, off: -4.4, r: 2.0, text: '⛄ Eine Schneemann-Familie macht Rast am Wegrand. Der Kleine winkt!' },
  { id: 'hasen', f: 0.665, off: -4.6, r: 1.9, text: '🐰 An der Futterkrippe knabbern zwei Hasen am Heu.' },
  { id: 'eistor', f: 0.72, off: 0, r: 0, text: '💎 Ein Tor aus Eiskristallen – dahinter beginnt das Reich von Wasser und Eis.' },
  { id: 'brunnen', f: 0.82, off: -4.3, r: 1.5, text: '⛲ Ein alter Wunschbrunnen. Sein Wasser leuchtet – vielleicht hört er zu?' },
  { id: 'kristalle', f: 0.935, off: -4.6, r: 2.2, text: '❄️ Ein Garten aus Eiskristallen – ganz leise klingen sie im Wind.' },
];
const SPOTS = DEF.map((s) => {
  if (!s.off) return { ...s, ...at(TOTAL * s.f, 0.001) };
  const sg = Math.sign(s.off); let best = null;
  for (let k = 0; k < 12 && !best; k++) for (const g of k ? [sg, -sg] : [sg]) { const q = at(TOTAL * s.f, g * (Math.abs(s.off) + k * 0.8)); if (wayDist(q.x, q.z) >= Math.abs(s.off) - 0.2) { best = q; break; } }
  return { ...s, ...(best || at(TOTAL * s.f, s.off)), view: [-8, 0, 8].map((d) => at(TOTAL * s.f + d, 0)) };   // Wegpunkte, von denen aus man die Station sieht
});
const segD = (s, p, x, z) => { const dx = p.x - s.x, dz = p.z - s.z, k = Math.max(0, Math.min(1, ((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - s.x - dx * k, z - s.z - dz * k); };
export const taleKeep = (x, z, r = 0, view = true) => SPOTS.some((s) => s.r > 0 && (Math.hypot(s.x - x, s.z - z) < s.r + 1 + r || view && s.view.some((p) => segD(s, p, x, z) < 1.4 + r)));   // Platz plus freie Sicht vom Weg
export const taleSpots = () => SPOTS.map(({ id, x, z }) => ({ id, x, z }));

export function createTales({ scene, player, ground, playerBlockers, clearArea, audio, puff, glowTex, things, onThing }) {
  const root = new THREE.Group(); scene.add(root);
  const rnd = seeded(2412), ticks = [];
  const M = {}, lam = (c, e = 0.25, o = {}) => (M[c + '/' + e + JSON.stringify(o)] ||= new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e), ...o }));
  const glowM = (c) => (M['g' + c] ||= new THREE.MeshBasicMaterial({ color: c }));
  const mesh = (g, m, p, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
  const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) => { const o = mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
  const glow = (p, c, s, x, y, z, op = 0.55) => { if (!glowTex) return null; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(s, s, 1); sp.position.set(x, y, z); p.add(sp); return sp; };
  const fir = (p, x, z, s = 1, snow = true) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); p.add(g);
    mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.9, 6), lam(0x5a3a22), g, 0, 0.45, 0);
    [[1.1, 1.6, 1.2], [0.82, 1.5, 2.15], [0.52, 1.3, 3.0]].forEach(([r, h, y], i) => { mesh(tierGeo(r, h, 6, 12), lam(0x1d5a40, 0.2), g, 0, y, 0); if (snow) mesh(tierSnow(r, h, 6, i, 12, 3), lam(0xf2f6ff, 0.18), g, 0, y, 0); });
    return g; };
  const crystal = (h, r = 0.12) => new THREE.LatheGeometry([[0, 0], [r * 0.85, h * 0.06], [r, h * 0.7], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)), 6);
  const seenKey = 'maerchen', seen = new Set((() => { try { return JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch { return []; } })());
  const remember = (id) => { seen.add(id); try { localStorage.setItem(seenKey, JSON.stringify([...seen])); } catch { /* egal */ } };
  const near = (x, z) => Math.hypot(player.x - x, player.z - z);
  // Mitmachen: ein Ding vor der Station (zum Weg hin), d = Abstand zur Mitte
  const act = (st, d, label, action) => { const th = { x: st.x + Math.sin(st.g.rotation.y) * d, z: st.z + Math.cos(st.g.rotation.y) * d, see: { x: st.x, z: st.z }, r: 2.8, w: 1.2, label, action: () => action(th) }; things?.push(th); acts[st.id] = th; return th; }, acts = {};
  const lines = (arr) => { let i = 0; return () => toast(arr[Math.min(i++, arr.length - 1)], 5500); };
  const later = (ms, f) => setTimeout(f, ms);

  // ---- die Stationen ----
  function BUILD_laternen(st) {
    const { g } = st; fir(g, 0, 0, 1.15);
    const lanterns = [];
    for (let k = 0; k < 9; k++) { const a = k * 2.399 + 0.4, tier = k % 3, r = [1.05, 0.8, 0.52][tier] * 1.15, y = [1.25, 2.2, 3.0][tier] * 1.15 - 0.15;
      const h = new THREE.Group(); h.position.set(Math.sin(a) * r, y, Math.cos(a) * r); g.add(h);
      mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 3), lam(0x333333, 0), h, 0, -0.11, 0);
      const body = new THREE.Group(); body.position.y = -0.3; h.add(body);
      mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 6), glowM([0xffc860, 0xff9a50, 0xffe08a][k % 3]), body, 0, 0, 0);
      mesh(new THREE.ConeGeometry(0.1, 0.08, 6), lam(0x7a1f1f, 0.2), body, 0, 0.12, 0);
      glow(body, 0xffb25a, 0.75, 0, 0, 0, 0.6); lanterns.push(h); }
    glow(g, 0xffc070, 4.5, 0, 1.8, 0, 0.18);
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.5 });
    let gust = 0; const say = lines(['🌬️ Die Laternen schaukeln und klingeln ganz leise.', '🌬️ Hui! Das Licht tanzt über den Schnee.']);
    act(st, 1.3, '🌬️ Die Laternen anpusten', () => { gust = 1; say(); [0, 1, 2, 3, 4].forEach((k) => later(k * 130, () => audio?.glimmer?.(k))); });
    st.tick = (t, dt) => { gust = Math.max(0, gust - dt * 0.25); const a = 1 + 4 * gust; lanterns.forEach((h, k) => { h.rotation.z = Math.sin(t * (1.3 + 2 * gust) + k) * 0.12 * a; h.rotation.x = Math.cos(t * 1.1 + k * 1.7) * 0.08 * a; }); };
  }
  function BUILD_wichtel(st) {
    const { g } = st, wood = lam(0x6a4428, 0.2), bark = lam(0x4e321f, 0.2);
    mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.05, 10), bark, g, 0, 0.52, 0);
    for (let k = 0; k < 5; k++) { const a = k * 1.26; mesh(new THREE.ConeGeometry(0.16, 0.5, 5), bark, g, Math.sin(a) * 0.72, 0.12, Math.cos(a) * 0.72).rotation.set(Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2); }   // Wurzeln
    mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.04, 14), lam(0xc89a62, 0.25), g, 0, 1.06, 0);   // Schnittfläche
    ball(0.66, lam(0xf2f6ff, 0.2), g, 0, 1.08, 0, 1, 0.32, 1);   // Schneehaube
    mesh(new THREE.CircleGeometry(0.19, 14, 0, Math.PI), lam(0x1a0f08, 0), g, 0, 0.12, 0.785).scale.set(1, 1.5, 1); mesh(new THREE.PlaneGeometry(0.38, 0.12), lam(0x1a0f08, 0), g, 0, 0.06, 0.785);   // dunkles Türloch
    const hinge = new THREE.Group(); hinge.position.set(-0.2, 0, 0.795); g.add(hinge);   // Tür dreht an der linken Kante
    mesh(new THREE.CircleGeometry(0.2, 14, 0, Math.PI), lam(0x8a2a1c, 0.3), hinge, 0.2, 0.12, 0).scale.set(1, 1.5, 1);
    mesh(new THREE.PlaneGeometry(0.4, 0.12), lam(0x8a2a1c, 0.3), hinge, 0.2, 0.06, 0);
    ball(0.025, glowM(0xffd27a), hinge, 0.32, 0.2, 0.015);   // Türknauf
    const win = mesh(new THREE.CircleGeometry(0.11, 12), glowM(0xffc35a), g, -0.32, 0.62, 0.69); win.rotation.y = -0.45;
    mesh(new THREE.TorusGeometry(0.115, 0.022, 5, 14), wood, g, -0.32, 0.62, 0.7).rotation.y = -0.45;
    const wg = glow(g, 0xffb050, 1.2, -0.34, 0.62, 0.8, 0.6);
    mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.35, 6), lam(0x8a5a3a, 0.2), g, 0.3, 1.25, -0.15);   // Schornstein
    for (const [x, z, s, c] of [[0.85, 0.35, 1, 0xd32f2f], [-0.8, 0.5, 0.7, 0xd32f2f], [0.65, 0.75, 0.55, 0xe85a2a]]) {   // Fliegenpilze
      mesh(new THREE.CylinderGeometry(0.05 * s, 0.06 * s, 0.22 * s, 6), lam(0xf4efe4, 0.3), g, x, 0.11 * s, z);
      const cap = ball(0.15 * s, lam(c, 0.35), g, x, 0.22 * s, z, 1, 0.6, 1);
      for (let k = 0; k < 5; k++) { const a = k * 1.3; ball(0.022 * s, lam(0xffffff, 0.4), cap, Math.sin(a) * 0.09, 0.08, Math.cos(a) * 0.09); } }
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.85 });
    // Wichtel: laufen ums Haus, huschen hinein, wenn man nah kommt; nach dem Anklopfen kommen sie heraus und winken
    const R = 1.2, R0 = 0.82, cs = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y);
    const gnome = (coat, hat, a, dir) => { const w = new THREE.Group(); g.add(w); const skin = lam(0xf2c9a8, 0.3);
      const legs = [-1, 1].map((sx) => mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.07, 5), lam(0x3a2a1a, 0.1), w, sx * 0.03, 0.035, 0));
      ball(0.075, lam(coat, 0.3), w, 0, 0.12, 0, 1, 1.15, 1); ball(0.055, skin, w, 0, 0.225, 0.01);
      ball(0.05, lam(0xf6f6f6, 0.4), w, 0, 0.19, 0.04, 1, 1.25, 0.7); ball(0.014, lam(0xff9c8a, 0.35), w, 0, 0.225, 0.065);   // Bart, Nase
      const cap = mesh(new THREE.ConeGeometry(0.062, 0.18, 8), lam(hat, 0.35), w, 0, 0.32, -0.01); cap.rotation.x = -0.22; ball(0.018, lam(0xffffff, 0.4), cap, 0, 0.09, 0);
      const arm = mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.09, 5), lam(coat, 0.3), w, 0.08, 0.17, 0); arm.rotation.z = 0.4;
      return { w, legs, arm, a, dir, rad: R, vis: 1, mode: 'walk', t: 2 + rnd() * 3, hop: 0 }; };
    const gn = [gnome(0x2e6b3a, 0xc62828, 2.0, 1), gnome(0x355d9a, 0xd84315, -2.2, -1), gnome(0x8a5a2a, 0xad1457, 3.6, 1)];
    let open = 0, tame = 0; const say = lines(['🍄 Die Tür knarrt – drei Wichtel schauen neugierig heraus.', '🍄 „Wer klopft denn da? Ach, du bist’s! Komm gut den Berg hinauf!“', '🍄 Die Wichtel kichern und schwenken ihre Mützen.', '🍄 Ein Wichtel drückt dir einen winzigen Tannenzapfen in die Hand – für Glück.']);
    act(st, 2.2, '🚪 Beim Wichtelhaus anklopfen', () => { audio?.door?.(); tame = 9; later(700, () => { say(); audio?.giggle?.(1); gn.forEach((q, k) => { q.mode = q.mode === 'hidden' || q.mode === 'in' ? 'out' : 'greet'; q.t = 0.4 + k * 0.5; }); }); });
    let smoke = 0;
    st.tick = (t, dt, d) => { const f = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3 + 1); win.material.color.setRGB(1, 0.62 + 0.18 * f, 0.3 * f); if (wg) wg.material.opacity = 0.45 + 0.2 * f;
      smoke -= dt; if (smoke < 0 && d < 30) { smoke = 1.3; const p = new THREE.Vector3(0.3, 1.5, -0.15); g.localToWorld(p); puff?.({ x: p.x, y: p.y, z: p.z }, 1); }
      tame = Math.max(0, tame - dt); const shy = d < 2.7 && !tame;
      const lx = (player.x - st.x) * cs - (player.z - st.z) * sn, lz = (player.x - st.x) * sn + (player.z - st.z) * cs;   // Spieler in Hauskoordinaten
      let wantOpen = 0;
      for (const q of gn) { q.t -= dt; let moved = 0; const pa = q.a, pr = q.rad;
        if (shy && (q.mode === 'walk' || q.mode === 'pause' || q.mode === 'greet')) q.mode = 'in';
        if (q.mode === 'walk') { q.a += q.dir * 0.45 * dt; if (q.t < 0) { const r = rnd(); if (r < 0.35) { q.mode = 'pause'; q.t = 1 + rnd() * 2; } else if (r < 0.6) { q.dir *= -1; q.t = 2 + rnd() * 3; } else if (r < 0.72) q.mode = 'in'; else q.t = 2 + rnd() * 3; } }
        else if (q.mode === 'pause') { if (q.t < 0) { q.mode = 'walk'; q.t = 2 + rnd() * 3; } }
        else if (q.mode === 'in') { let da = Math.atan2(Math.sin(-q.a), Math.cos(-q.a)); const sp = (shy ? 2.2 : 0.9) * dt; if (Math.abs(da) > 0.04) q.a += Math.sign(da) * Math.min(Math.abs(da), sp); else { q.rad -= sp * 0.6; wantOpen = 1; if (q.rad <= R0) { q.mode = 'hidden'; q.t = 4 + rnd() * 6; } } }
        else if (q.mode === 'hidden') { q.rad = R0; q.a = 0; if (q.t < 0 && !shy) { q.mode = 'out'; q.t = 0; } }
        else if (q.mode === 'out') { if (q.t < 0) { wantOpen = 1; q.rad += 0.5 * dt; if (q.rad >= R) { q.rad = R; q.mode = tame ? 'greet' : 'walk'; q.t = 2 + rnd() * 3; q.dir = rnd() < 0.5 ? 1 : -1; } } }
        else if (q.mode === 'greet') { if (!tame) { q.mode = 'walk'; q.t = 1 + rnd() * 2; } }
        if (q.mode === 'in' || q.mode === 'out') wantOpen = Math.max(wantOpen, q.rad < R - 0.05 ? 1 : 0);
        const x = Math.sin(q.a) * q.rad, z = Math.cos(q.a) * q.rad, dx = x - Math.sin(pa) * pr, dz = z - Math.cos(pa) * pr; moved = Math.hypot(dx, dz) > 1e-4;
        q.vis += ((q.mode === 'hidden' ? 0 : 1) - q.vis) * Math.min(1, dt * 8); q.w.visible = q.vis > 0.05;
        const wx = st.x + x * cs + z * sn, wz = st.z - x * sn + z * cs; q.hop = q.mode === 'greet' ? Math.max(0, Math.sin(t * 7 + q.a * 3)) * 0.08 : 0;
        q.w.position.set(x, ground(wx, wz) - st.y + q.hop + (moved ? Math.abs(Math.sin(t * 16)) * 0.012 : 0), z);
        if (q.mode === 'greet' || q.mode === 'pause') q.w.rotation.y = Math.atan2(lx - x, lz - z); else if (moved) q.w.rotation.y = Math.atan2(dx, dz);
        q.legs.forEach((l, i) => { l.position.z = moved ? Math.sin(t * 16 + i * Math.PI) * 0.025 : 0; });
        q.arm.rotation.z = q.mode === 'greet' ? 2.4 + 0.5 * Math.sin(t * 9 + q.a) : 0.4; }
      open += ((wantOpen || tame > 7 ? 1 : 0) - open) * Math.min(1, dt * 5); hinge.rotation.y = -1.6 * open; };
  }
  function BUILD_fuchs(st) {
    const { g } = st, fur = lam(0xd2692a, 0.3), white = lam(0xf6efe6, 0.3), dark = lam(0x2a1a12, 0.1);
    fir(g, -1.1, -0.9, 0.95);
    ball(0.9, lam(0xeef3fb, 0.18), g, 0.1, -0.08, 0.1, 1.1, 0.25, 1);   // Schneemulde
    const fox = new THREE.Group(); fox.position.set(0.15, 0.08, 0.25); fox.scale.setScalar(1.35); g.add(fox);
    const body = ball(0.34, fur, fox, 0, 0.2, 0, 1.25, 0.72, 1.0);
    const tail = ball(0.2, fur, fox, 0.1, 0.17, 0.32, 1.9, 0.75, 0.9); tail.rotation.y = 0.35; ball(0.12, white, fox, 0.42, 0.17, 0.42, 1.2, 0.8, 0.9);
    const head = new THREE.Group(); head.position.set(-0.36, 0.2, 0.22); fox.add(head);
    ball(0.17, fur, head, 0, 0, 0, 1, 0.85, 1); ball(0.1, white, head, -0.05, -0.05, 0.1, 1, 0.7, 1.1);
    ball(0.06, fur, head, -0.04, -0.02, 0.2, 1, 0.75, 1.6); ball(0.025, dark, head, -0.04, -0.01, 0.3);   // Schnauze und Nase
    for (const sx of [-1, 1]) { mesh(new THREE.CircleGeometry(0.018, 8), dark, head, sx * 0.065 - 0.03, 0.05, 0.155).scale.set(1.6, 0.4, 1); }   // geschlossene Augen
    const ears = [-1, 1].map((sx) => { const e = mesh(new THREE.ConeGeometry(0.06, 0.15, 4), fur, head, sx * 0.08, 0.15, -0.02); e.rotation.z = -sx * 0.25; return e; });
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.7 });
    const eyes = head.children.filter((c) => c.geometry?.type === 'CircleGeometry');
    let tw = 2, awake = 0; const say = lines(['🦊 Der Fuchs blinzelt, gähnt herzhaft – und kuschelt sich wieder ein.', '🦊 Er schnuppert an deiner Hand und wedelt einmal mit dem Schwanz.', '🦊 Pssst … er schläft schon wieder.']);
    act(st, 1.5, '🤫 Den Fuchs ganz sanft streicheln', () => { if (awake > 0.5) return; awake = 4.5; say(); later(600, () => audio?.yawn?.()); });
    st.tick = (t, dt) => { const b = Math.sin(t * 1.4 + st.t0); body.scale.y = 0.72 + 0.03 * b; body.scale.x = 1.25 + 0.02 * b;
      awake = Math.max(0, awake - dt); const up = Math.min(1, awake / 0.6, (4.5 - awake) / 0.5);   // Kopf heben, Augen auf, Schwanz wedeln
      head.position.y = 0.2 + 0.12 * up; head.rotation.x = -0.25 * up; eyes.forEach((e) => { e.scale.y = 0.4 + 0.9 * up; }); tail.rotation.z = 0.04 * Math.sin(t * 0.7) + 0.3 * up * Math.sin(t * 9);
      tw -= dt; if (tw < 0) tw = 2.5 + Math.random() * 4; const k = tw < 0.25 ? Math.sin(tw / 0.25 * Math.PI) : 0; ears[1].rotation.x = -0.6 * Math.max(k, up * 0.3); };
  }
  function BUILD_eule(st) {
    const { g } = st, bark = lam(0x5b4636, 0.22), brown = lam(0x7a5636, 0.3), light = lam(0xd9c19a, 0.3), snow = lam(0xf2f6ff, 0.2);
    mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.2, 7), bark, g, 0, 1.6, 0);
    const br = mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.5, 5), bark, g, 0.55, 2.45, 0.1); br.rotation.z = -1.15;
    mesh(new THREE.CylinderGeometry(0.04, 0.07, 1.1, 5), bark, g, -0.38, 2.9, -0.05).rotation.z = 0.9;
    mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.8, 4), bark, g, 0.1, 3.35, 0.15).rotation.x = 0.5;
    ball(0.16, snow, g, 0, 3.22, 0, 1.2, 0.35, 1.2); ball(0.08, snow, g, 0.9, 2.65, 0.1, 2.2, 0.35, 1);
    const owl = new THREE.Group(); owl.position.set(0.82, 2.66, 0.1); g.add(owl);
    ball(0.17, brown, owl, 0, 0.18, 0, 1, 1.3, 0.95); ball(0.12, light, owl, 0, 0.14, 0.09, 1, 1.25, 0.6);
    for (const sx of [-1, 1]) mesh(new THREE.ConeGeometry(0.035, 0.08, 4), lam(0x3a2a1a, 0.1), owl, sx * 0.04, 0.02, 0.1).rotation.x = Math.PI;   // Krallen
    const head = new THREE.Group(); head.position.y = 0.42; owl.add(head);
    ball(0.15, brown, head, 0, 0, 0, 1.1, 0.95, 1);
    const eyes = [-1, 1].map((sx) => { ball(0.07, light, head, sx * 0.065, 0.01, 0.1, 1, 1, 0.5); const e = ball(0.045, glowM(0xffcc33), head, sx * 0.065, 0.01, 0.13, 1, 1, 0.5); ball(0.022, lam(0x111111, 0), e, 0, 0, 0.04); return e; });
    mesh(new THREE.ConeGeometry(0.025, 0.06, 4), lam(0xc89a40, 0.3), head, 0, -0.05, 0.15).rotation.x = Math.PI / 2 + 0.5;
    for (const sx of [-1, 1]) mesh(new THREE.ConeGeometry(0.035, 0.1, 4), brown, head, sx * 0.09, 0.13, 0).rotation.z = -sx * 0.3;   // Federohren
    glow(head, 0xffcc33, 0.7, 0, 0.01, 0.12, 0.35);
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.45 });
    let blink = 3, yaw = 0, spin = 0; const wp = new THREE.Vector3(); const say = lines(['🦉 „Uhuu-huu!“ antwortet die Eule – und dreht den Kopf einmal ganz herum.', '🦉 Die Eule plustert sich auf. Ihr scheint das Spiel zu gefallen.', '🦉 „Uhu!“ – „Uhuu!“ Ihr versteht euch.']);
    act(st, 1.2, '🦉 „Uhu!“ zurückrufen', () => { if (spin > 0) return; audio?.hoot?.(0.5); later(900, () => { audio?.hoot?.(1); say(); spin = 1.4; }); });
    st.tick = (t, dt, d) => { blink -= dt; if (spin > 0) { spin = Math.max(0, spin - dt); owl.scale.setScalar(1 + 0.15 * Math.sin(Math.PI * spin / 1.4)); } if (blink < 0) blink = 2 + Math.random() * 4; const c = blink < 0.15 ? 0.1 : 1; for (const e of eyes) e.scale.y = c;
      head.getWorldPosition(wp); let a = Math.atan2(player.x - wp.x, player.z - wp.z) - g.rotation.y; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
      const want = d < 22 ? Math.max(-2.2, Math.min(2.2, a)) : 0.6 * Math.sin(t * 0.3); yaw += (want - yaw) * Math.min(1, dt * 2.5); head.rotation.y = yaw + (spin > 0 ? Math.PI * 2 * (1 - spin / 1.4) : 0); };
  }
  function BUILD_runen(st) {
    const { g } = st, stone = lam(0x6f7888, 0.22, { flatShading: true }), runes = [];
    const runeTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 7; x.lineCap = 'round';
      x.beginPath(); x.moveTo(32, 14); x.lineTo(32, 114); x.moveTo(32, 40); x.lineTo(54, 22); x.moveTo(32, 64); x.lineTo(10, 46); x.moveTo(32, 80); x.lineTo(52, 100); x.stroke(); const t = new THREE.CanvasTexture(c); return t; })();
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, R = 2.3, h = 1.1 + 0.5 * ((k * 37) % 5) / 4, x = Math.sin(a) * R, z = Math.cos(a) * R;
      const s = mesh(new THREE.DodecahedronGeometry(0.4, 0), stone, g, x, h / 2 - 0.25, z); s.scale.set(0.8, h / 0.8, 0.55); s.rotation.y = a + Math.PI;
      ball(0.3, lam(0xf2f6ff, 0.2), g, x, h - 0.02, z, 0.9, 0.3, 0.7);
      const rm = new THREE.MeshBasicMaterial({ map: runeTex, color: 0x66e0ff, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const r = mesh(new THREE.PlaneGeometry(0.22, 0.44), rm, g, x * 1.1, h * 0.45, z * 1.1); r.rotation.y = a; runes.push(r);   // außen am Stein, zum Weg hin lesbar
      playerBlockers?.push({ x: st.x + (x * Math.cos(g.rotation.y) + z * Math.sin(g.rotation.y)), z: st.z + (-x * Math.sin(g.rotation.y) + z * Math.cos(g.rotation.y)), r: 0.4 }); }
    const core = mesh(new THREE.OctahedronGeometry(0.22, 0), glowM(0x9ff0ff), g, 0, 1.2, 0); const cg = glow(g, 0x66e0ff, 2.2, 0, 1.2, 0, 0.3);
    let lit = 0, song = -1; const say = lines(['✨ Die Runen leuchten nacheinander auf – ein uraltes Lied summt durch den Stein.', '✨ Der Kristall in der Mitte wird ganz warm.']);
    act(st, 3.0, '✋ Den schwebenden Kristall berühren', () => { if (song >= 0) return; song = 0; say(); audio?.magic?.(); runes.forEach((_, k) => later(250 + k * 220, () => audio?.chimeNote?.([523, 587, 659, 784, 880, 1047, 1175][k]))); });
    st.tick = (t, dt, d) => { lit += ((d < 9 ? 1 : 0.15) - lit) * Math.min(1, dt * 1.5); if (song >= 0) { song += dt; if (song > 4.5) song = -1; }
      runes.forEach((r, k) => { const on = song >= 0 && song > 0.25 + k * 0.22 ? 1 : 0; r.material.opacity = Math.min(1, (0.25 + 0.75 * lit) * (0.75 + 0.25 * Math.sin(t * 2 + k)) + on); r.scale.setScalar(1 + 0.25 * on); });
      core.rotation.y = t * (song >= 0 ? 4 : 0.8); core.position.y = 1.2 + 0.12 * Math.sin(t * 1.3); if (cg) { cg.position.y = core.position.y; cg.material.opacity = 0.15 + 0.35 * lit; } };
  }
  function BUILD_schneemann(st) {
    const { g } = st, snow = lam(0xf4f8ff, 0.22), coal = lam(0x1a1a1a, 0), carrot = lam(0xf07a1a, 0.35), stick = lam(0x5a3a22, 0.2), waves = [];
    const man = (x, z, s, scarf, hat, wave) => { const m = new THREE.Group(); m.position.set(x, 0, z); m.scale.setScalar(s); m.rotation.y = (rnd() - 0.5) * 0.5; g.add(m);
      ball(0.42, snow, m, 0, 0.36, 0, 1, 0.9, 1); ball(0.31, snow, m, 0, 0.9, 0); const head = new THREE.Group(); head.position.y = 1.32; m.add(head); ball(0.22, snow, head, 0, 0, 0);
      for (const sx of [-1, 1]) ball(0.03, coal, head, sx * 0.08, 0.05, 0.19);
      for (let k = 0; k < 5; k++) { const a = (k - 2) * 0.28; ball(0.018, coal, head, Math.sin(a) * 0.13, -0.08 - Math.cos(a * 2) * 0.02 + 0.02, 0.18); }   // Lächeln aus Kohle
      mesh(new THREE.ConeGeometry(0.04, 0.22, 6), carrot, head, 0, 0, 0.3).rotation.x = Math.PI / 2;
      for (let k = 0; k < 3; k++) ball(0.035, coal, m, 0, 0.75 + k * 0.17 - 0.05, 0.3 - Math.abs(k - 1) * 0.02);
      mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 14), lam(scarf, 0.3), m, 0, 1.13, 0).rotation.x = Math.PI / 2;
      const tail = mesh(new THREE.BoxGeometry(0.1, 0.3, 0.03), lam(scarf, 0.3), m, 0.12, 0.98, 0.2); tail.rotation.z = 0.2;
      if (hat) { mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 14), coal, head, 0, 0.16, 0); mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.26, 14), coal, head, 0, 0.3, 0); mesh(new THREE.CylinderGeometry(0.171, 0.171, 0.05, 14), lam(0xb02020, 0.3), head, 0, 0.2, 0); }
      else ball(0.17, lam(scarf, 0.3), head, 0, 0.12, -0.02, 1, 0.7, 1);   // Mütze
      for (const sx of [-1, 1]) { const arm = new THREE.Group(); arm.position.set(sx * 0.28, 0.95, 0); m.add(arm); const a = mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.55, 4), stick, arm, sx * 0.24, 0.12, 0); a.rotation.z = sx * -1.1; if (wave && sx > 0) waves.push(arm); else arm.rotation.z = sx * 0.3; }
      return m; };
    const all = []; const _man = man; const add = (...a) => { const n = waves.length, m = _man(...a); if (waves.length === n) { const arm = m.children.filter((c) => c.isGroup).pop(); all.push(arm); } else all.push(waves[waves.length - 1]); return m; };
    add(-0.75, -0.2, 1.15, 0x2e7d32, true, false); add(0.55, -0.35, 1.0, 0xc62828, false, false); const kid = add(0.05, 0.45, 0.62, 0x1565c0, false, true);
    let joy = 0; const say = lines(['⛄ Jetzt winkt die ganze Familie – und der Kleine hüpft vor Freude.', '⛄ Der Kleine kichert. Ob er dir hinterherwinkt, bis du oben bist?']);
    act(st, 1.8, '👋 Der Schneemann-Familie zuwinken', () => { joy = 3.5; say(); audio?.giggle?.(0.8); });
    playerBlockers?.push({ x: st.x, z: st.z, r: 1.2 });
    st.tick = (t, dt) => { joy = Math.max(0, joy - dt);
      all.forEach((a) => { if (joy > 0 || waves.includes(a)) a.rotation.z = -0.9 - 0.45 * Math.sin(t * 6) * (joy > 0 ? 1 : 0.5 + 0.5 * Math.sin(t * 0.7)); else a.rotation.z = 0.3; });
      kid.position.y = joy > 0 ? Math.abs(Math.sin(t * 8)) * 0.18 : 0; };
  }
  function BUILD_hasen(st) {
    const { g } = st, wood = lam(0x7a5233, 0.22), hay = lam(0xd8b45a, 0.3), snow = lam(0xf2f6ff, 0.2);
    for (const [x, z] of [[-0.75, -0.3], [0.75, -0.3], [-0.75, 0.3], [0.75, 0.3]]) mesh(new THREE.BoxGeometry(0.09, 1.5, 0.09), wood, g, x, 0.75, z);
    for (const sz of [-1, 1]) { const r = mesh(new THREE.BoxGeometry(1.8, 0.05, 0.62), wood, g, 0, 1.62, sz * 0.27); r.rotation.x = sz * 0.6; const sn = mesh(new THREE.BoxGeometry(1.8, 0.07, 0.6), snow, g, 0, 1.67, sz * 0.29); sn.rotation.x = sz * 0.6; }
    const rack = mesh(new THREE.BoxGeometry(1.4, 0.5, 0.4), wood, g, 0, 0.85, 0); rack.scale.set(1, 1, 1); rack.material = lam(0x6a4428, 0.22);
    ball(0.35, hay, g, 0, 1.08, 0, 2, 0.6, 0.6); for (let k = 0; k < 6; k++) mesh(new THREE.BoxGeometry(0.4, 0.015, 0.015), hay, g, -0.6 + k * 0.24, 0.2, 0.42 + (k % 2) * 0.1).rotation.y = k;
    const bunny = (x, z, c) => { const b = new THREE.Group(); b.position.set(x, 0, z); g.add(b); const m = lam(c, 0.3), pink = lam(0xf0a0a8, 0.3);
      ball(0.16, m, b, 0, 0.15, 0, 1, 0.9, 1.3); ball(0.06, lam(0xffffff, 0.4), b, 0, 0.17, -0.2);
      const head = new THREE.Group(); head.position.set(0, 0.28, 0.16); b.add(head); ball(0.1, m, head, 0, 0, 0, 1, 0.95, 1.1);
      for (const sx of [-1, 1]) { const e = ball(0.035, m, head, sx * 0.04, 0.15, -0.02, 0.8, 3, 0.5); e.rotation.z = sx * -0.15; ball(0.02, pink, e, 0, 0, 0.012, 0.7, 0.85, 0.5); ball(0.016, lam(0x111111, 0), head, sx * 0.055, 0.03, 0.08); }
      ball(0.015, pink, head, 0, -0.01, 0.11); return { b, head }; };
    const buns = [bunny(-0.35, 0.65, 0xf4f4f4), bunny(0.42, 0.55, 0xa08a78)]; buns[1].b.rotation.y = -0.6; buns[0].b.rotation.y = 0.4;
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.95 });
    const hop = buns.map((u) => ({ t: 2 + rnd() * 3, h: 0, home: u.b.position.clone(), yaw: u.b.rotation.y }));
    const carrot = new THREE.Group(); carrot.position.set(0, 0.04, 1.05); carrot.rotation.set(0, 0.3, Math.PI / 2); carrot.visible = false; g.add(carrot);
    mesh(new THREE.ConeGeometry(0.035, 0.2, 7), lam(0xf07a1a, 0.35), carrot, 0, 0, 0).rotation.z = Math.PI; for (const r of [-0.3, 0, 0.3]) mesh(new THREE.ConeGeometry(0.012, 0.09, 4), lam(0x4caf50, 0.3), carrot, Math.sin(r) * 0.03, 0.13, 0).rotation.z = r;
    let feast = 0; const say = lines(['🥕 Die Hasen schnuppern – und hoppeln sofort herbei.', '🥕 Mmmh, knackig! Die beiden teilen sich die Möhre.']);
    act(st, 1.7, '🥕 Eine Möhre hinlegen', () => { if (feast > 0) return; feast = 10; carrot.visible = true; carrot.scale.setScalar(1); say(); audio?.rustle?.(); });
    st.tick = (t, dt) => { feast = Math.max(0, feast - dt); if (!feast) carrot.visible = false; else carrot.scale.setScalar(Math.min(1, feast / 3) * 0.7 + 0.3);
      buns.forEach((u, k) => { const s = hop[k]; u.head.rotation.x = 0.25 + 0.15 * Math.max(0, Math.sin(t * (feast ? 12 : 7) + k * 2));   // knabbern
        const tgt = feast > 0.6 ? new THREE.Vector3(k ? 0.2 : -0.2, 0, 0.98) : s.home, dv = tgt.clone().sub(u.b.position).setY(0), far = dv.length() > 0.05;
        if (far) { u.b.position.addScaledVector(dv.normalize(), Math.min(dv.length(), dt * 0.9)); u.b.rotation.y = Math.atan2(dv.x, dv.z); u.b.position.y = Math.abs(Math.sin(t * 9 + k)) * 0.12; }
        else if (feast > 0.6) { u.b.rotation.y = Math.atan2(-u.b.position.x, 1.05 - u.b.position.z); u.b.position.y = 0; }
        else { s.t -= dt; if (s.t < 0) { s.t = 3 + rnd() * 4; s.h = 0.5; } if (s.h > 0) { s.h -= dt; const q = 1 - s.h / 0.5; u.b.position.y = Math.sin(q * Math.PI) * 0.18; u.b.rotation.y += dt * (k ? -1.4 : 1.4); } else u.b.position.y = 0; } }); };
  }
  function BUILD_eistor(st) {
    const { g } = st, cols = [0x9fe8ff, 0xc8b8ff, 0xffb8e8], crys = [];
    g.rotation.y = Math.atan2(st.tx, st.tz) + Math.PI / 2;   // quer über den Weg: x der Gruppe läuft quer
    const W = 2.25, mats = cols.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
    for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) { const h = 1.4 + rnd() * 1.6, m = mesh(crystal(h, 0.14 + rnd() * 0.1), mats[k % 3], g, sx * (W + rnd() * 0.35), -0.1, (rnd() - 0.5) * 0.7); m.rotation.set((rnd() - 0.5) * 0.35, rnd() * 6, sx * (0.1 + rnd() * 0.25)); crys.push(m); }
    const arc = (a) => new THREE.Vector3(-Math.cos(a) * W, 2.2 + Math.sin(a) * 1.25, 0);
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(17)].map((_, k) => arc(Math.PI * k / 16))), 32, 0.16, 6), mats[1], g);   // durchgehendes Eisband
    for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16, { x, y } = arc(a), h = 0.35 + rnd() * 0.45;
      const m = mesh(crystal(h, 0.08 + rnd() * 0.05), mats[k % 3], g, x, y, (rnd() - 0.5) * 0.3); m.rotation.z = Math.atan2(Math.cos(a) * 1.25, Math.sin(a) * W) + (rnd() - 0.5) * 0.4; crys.push(m);   // Zacken zeigen nach außen
      if (k % 2 === 0) { const ic = mesh(crystal(0.25 + rnd() * 0.35, 0.04), mats[(k + 1) % 3], g, x, y - 0.05, 0); ic.rotation.z = Math.PI; } }   // Zapfen unten am Bogen
    const glows = [glow(g, 0x9fe8ff, 3.2, -W, 1.4, 0, 0.35), glow(g, 0xffb8e8, 3.2, W, 1.4, 0, 0.35), glow(g, 0xc8b8ff, 3.6, 0, 3.4, 0, 0.3)];
    for (const sx of [-1, 1]) { const p = new THREE.Vector3(sx * (W + 0.15), 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y); playerBlockers?.push({ x: st.x + p.x, z: st.z + p.z, r: 0.45 }); }
    st.tick = (t) => { mats.forEach((m, k) => { const h = (t * 0.04 + k / 3) % 1; m.color.setHSL(0.5 + 0.35 * h, 0.8, 0.78); }); glows.forEach((s, k) => { if (s) s.material.opacity = 0.25 + 0.12 * Math.sin(t * 1.5 + k * 2); }); };
  }
  function BUILD_brunnen(st) {
    const { g } = st, stone = lam(0x7d8596, 0.22, { flatShading: true }), wood = lam(0x6a4428, 0.22), snow = lam(0xf2f6ff, 0.2);
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; const b = mesh(new THREE.BoxGeometry(0.42, 0.7, 0.24), stone, g, Math.sin(a) * 0.72, 0.35, Math.cos(a) * 0.72); b.rotation.y = a; b.scale.y = 0.9 + ((k * 7) % 3) * 0.06; }
    mesh(new THREE.TorusGeometry(0.72, 0.12, 6, 18), stone, g, 0, 0.72, 0).rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.72, 0.1, 5, 18), snow, g, 0, 0.8, 0).rotation.x = Math.PI / 2;
    const water = mesh(new THREE.CircleGeometry(0.62, 20), new THREE.MeshBasicMaterial({ color: 0x5fd0ff }), g, 0, 0.45, 0); water.rotation.x = -Math.PI / 2;
    const wg = glow(g, 0x5fd0ff, 2.4, 0, 0.9, 0, 0.35);
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.1, 1.7, 0.1), wood, g, sx * 0.82, 0.85, 0);
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), wood, g, 0, 1.45, 0).rotation.z = Math.PI / 2;
    for (const sz of [-1, 1]) { const r = mesh(new THREE.BoxGeometry(2.0, 0.05, 0.7), wood, g, 0, 1.92, sz * 0.27); r.rotation.x = sz * 0.75; const s = mesh(new THREE.BoxGeometry(2.0, 0.08, 0.66), snow, g, 0, 1.97, sz * 0.3); s.rotation.x = sz * 0.75; }
    mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 3), lam(0x444444, 0), g, 0, 1.2, 0);
    mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.18, 8, 1, true), wood, g, 0, 0.88, 0);
    playerBlockers?.push({ x: st.x, z: st.z, r: 1.0 });
    const sparks = []; let wishes = 0;
    const LINES = ['🪙 Plopp! Die Münze sinkt leuchtend hinab … der Wunsch ist auf dem Weg.', '🪙 Der Brunnen funkelt – es heißt, Wünsche hier oben werden im Advent wahr.', '🪙 Noch ein Wunsch? Der Brunnen hat ein großes Herz.', '🪙 Ganz leise klingt es aus der Tiefe: „Ich hab’s gehört.“ ✨'];
    const f = { x: Math.sin(g.rotation.y), z: Math.cos(g.rotation.y) };
    const thing = { x: st.x + f.x * 1.0, z: st.z + f.z * 1.0, see: { x: st.x, z: st.z }, r: 2.8, w: 1.2, label: '🪙 Münze in den Wunschbrunnen werfen', action: () => {
      toast(LINES[Math.min(wishes, LINES.length - 1)], 6000); wishes++; audio?.magic?.();
      for (let k = 0; k < 14; k++) { const s = mesh(new THREE.OctahedronGeometry(0.04, 0), glowM([0xffe08a, 0x9ff0ff, 0xffb8e8][k % 3]), g, (rnd() - 0.5) * 0.6, 0.5, (rnd() - 0.5) * 0.6); sparks.push({ s, v: 1.2 + rnd() * 1.6, a: rnd() * 6, life: 1.6 }); }
      if (wg) wg.material.opacity = 0.9; } };
    things?.push(thing);
    st.tick = (t, dt) => { water.material.color.setHSL(0.55 + 0.02 * Math.sin(t * 0.9), 0.85, 0.62 + 0.06 * Math.sin(t * 1.7)); if (wg) wg.material.opacity += (0.35 - wg.material.opacity) * Math.min(1, dt * 1.2);
      for (let k = sparks.length - 1; k >= 0; k--) { const p = sparks[k]; p.life -= dt; p.s.position.y += p.v * dt; p.s.position.x += Math.cos(p.a + t * 3) * dt * 0.3; p.s.rotation.y += dt * 5; p.s.scale.setScalar(Math.max(0.01, p.life / 1.6)); if (p.life <= 0) { g.remove(p.s); sparks.splice(k, 1); } } };
  }
  function BUILD_kristalle(st) {
    const { g } = st, cols = [0x9fe8ff, 0xffb8e8, 0xb8ffe0, 0xc8b8ff], items = [];
    for (let c = 0; c < 7; c++) { const a = c / 7 * Math.PI * 2 + rnd() * 0.5, R = c ? 0.9 + rnd() * 1.1 : 0, col = cols[c % 4], mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.88 }), cl = new THREE.Group(); cl.position.set(Math.sin(a) * R, -0.05, Math.cos(a) * R); g.add(cl);
      const n = 3 + (c % 3), big = c ? 0.5 + rnd() * 0.7 : 1.6;
      for (let k = 0; k < n; k++) { const m = mesh(crystal(big * (k ? 0.5 + rnd() * 0.5 : 1), 0.08 + big * 0.07), mat, cl, (rnd() - 0.5) * 0.25, 0, (rnd() - 0.5) * 0.25); m.rotation.set((rnd() - 0.5) * 0.8, rnd() * 6, (rnd() - 0.5) * 0.8); }
      const sp = glow(cl, col, 1.2 + big, 0, big * 0.5, 0, 0.3); items.push({ mat, sp, ph: rnd() * 6 }); }
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.6 });
    let ring = 0, play = -1; const NOTES = [784, 988, 1175, 1319, 1568, 1760, 2093];
    act(st, 2.4, '🎵 Die Kristalle anklingen lassen', () => { if (play >= 0) return; play = 0; items.forEach((_, k) => later(k * 260, () => audio?.chimeNote?.(NOTES[k]))); });
    st.tick = (t, dt, d) => { if (play >= 0) { play += dt; if (play > 3) play = -1; }
      items.forEach((q, k) => { const hit = play >= 0 ? Math.max(0, 1 - Math.abs(play - k * 0.26 - 0.15) * 2.5) : 0, p = 0.5 + 0.5 * Math.sin(t * 1.2 + q.ph); q.mat.opacity = Math.min(1, 0.7 + 0.25 * p + hit); if (q.sp) q.sp.material.opacity = 0.15 + 0.3 * p + 0.6 * hit; });
      ring -= dt; if (d < 9 && ring < 0) { ring = 2.5 + rnd() * 2; audio?.glimmer?.((t * 3) | 0); } };
  }
  const BUILD = { laternen: BUILD_laternen, wichtel: BUILD_wichtel, fuchs: BUILD_fuchs, eule: BUILD_eule, runen: BUILD_runen, schneemann: BUILD_schneemann, hasen: BUILD_hasen, eistor: BUILD_eistor, brunnen: BUILD_brunnen, kristalle: BUILD_kristalle };
  SPOTS.forEach((s, i) => {
    const y = ground(s.x, s.z) - 0.08, g = new THREE.Group(); g.position.set(s.x, y, s.z); g.rotation.y = Math.atan2(-s.ox, -s.oz); root.add(g);   // +z der Gruppe zeigt zum Weg
    const st = { ...s, g, y, found: seen.has(s.id), t0: rnd() * 6 };
    if (s.r > 0) clearArea?.(s.x, s.z, s.r + 0.6);
    BUILD[s.id](st);
    if (s.id === 'runen') { g.updateMatrixWorld(true); const p = new THREE.Vector3(); for (const c of g.children) { c.getWorldPosition(p); c.position.y += ground(p.x, p.z) - y; } }   // weit verteilte Steine einzeln auf den Hang
    ticks.push((t, dt, d) => {
      if (!st.found && d < (s.id === 'eistor' ? 5 : 7.5)) { st.found = true; remember(s.id); toast(s.text, 6500); audio?.glimmer?.(i); onThing?.('maerchen', { id: s.id, n: seen.size }); if (seen.size === DEF.length) setTimeout(() => toast('🌟 Alle zehn Märchenorte am Gletscherpfad entdeckt!', 6500), 6800); }
      st.tick?.(t, dt, d);
    });
  });


  if (seen.size >= DEF.length) later(4000, () => onThing?.('maerchen', { n: seen.size, again: true }));

  return {
    tick(t, dt) { const on = player.x < -25 && player.z < -60; root.visible = on; if (!on) return; ticks.forEach((f, i) => { const s = SPOTS[i], d = near(s.x, s.z); if (d < 70) f(t, dt, d); }); },
    info: () => ({ n: SPOTS.length, found: [...seen], spots: taleSpots() }), acts,
  };
}
