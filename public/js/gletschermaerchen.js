// Märchenpfad: zehn kleine Stationen den Gletscherpfad hinauf, damit es unterwegs immer wieder etwas Neues zu entdecken gibt
// (zwischen Murmeltieren, Steinböcken, Bank und Furt): Laternenbaum, Wichtelhaus, schlafender Fuchs, Eule, Runenkreis, Schneemann-Familie,
// Hasen an der Futterkrippe, Eistor über dem Weg, Wunschbrunnen, Kristallgarten. Beim ersten Vorbeikommen eine kurze Meldung (einmal je Gerät).
// Modelle: assets/blender/maerchen.py und die Figuren aus characters.js. Den Platz jeder Station ebnet gletscher.js auf Weghöhe (taleSites).
// Orte hängen am Wegverlauf (wie gletscherleben.js); taleKeep hält Wald und Wegschmuck fern. Feste Startwerte, keine Wirkung auf den Zufall der Welt.
import * as THREE from 'three';
import { PLAETZE } from './plaetze.js';
import { kotaWay } from './kota.js';
import { tierGeo, tierSnow, softHeap, mergeStatic } from './geom.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { powder } from './detail.js';
import { modelPart } from './models.js';
import { buildOwl, buildRabbit, buildSnowman } from './characters.js';
import { toast } from './ui.js';

const S = PLAETZE.gletscher;
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const _A = kotaWay(S.way.map(([x, z]) => ({ x, z }))), _B = kotaWay(S.after.map(([x, z]) => ({ x, z }))), TOTAL = _A.len + _B.len;
const at = (d, off) => { const q = d < _A.len ? _A.at(d) : _B.at(d - _A.len); return { x: q.x + q.nx * off, z: q.z + q.nz * off, tx: q.tx, tz: q.tz, ox: q.nx * (Math.sign(off) || 1), oz: q.nz * (Math.sign(off) || 1) }; };
const WSEG = []; for (const pts of [S.way, S.after, S.top]) for (let i = 1; i < pts.length; i++) WSEG.push([...pts[i - 1], ...pts[i]]);
const wayDist = (x, z) => Math.min(...WSEG.map(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - x, az + dz * t - z); }));

// f = Anteil der Weglänge, off = Abstand zur Wegmitte (+ links, − rechts bergauf), r = Platzbedarf; neben dem Weg wird gerückt, bis kein anderes Wegstück (Kehren) zu nah ist
const DEF = [
  { id: 'laternen', f: 0.155, off: 4.2, r: 1.8, text: '🏮 Ein Laternenbaum – jemand hat dir den Weg in den Wald beleuchtet.' },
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
export const taleSites = SPOTS.filter((s) => s.r > 0).map((s) => ({ id: s.id, x: s.x, z: s.z, r: s.r, px: s.view[1].x, pz: s.view[1].z }));   // Bauplätze: gletscher.js ebnet dort das Gelände auf Weghöhe (px / pz = Punkt auf dem Weg davor)

export function createTales({ scene, player, ground, playerBlockers, clearArea, audio, puff, glowTex, things, onThing, focus }) {
  const root = new THREE.Group(); root.userData.hasContact = true; scene.add(root);   // eigene Bodenschatten (shade)
  const rnd = seeded(2412), ticks = [];
  const M = {}, lam = (c, e = 0.25, o = {}) => (M[c + '/' + e + JSON.stringify(o)] ||= new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e), ...o }));
  const glowM = (c) => (M['g' + c] ||= new THREE.MeshBasicMaterial({ color: c }));
  const mesh = (g, m, p, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
  const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) => { const o = mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
  const glow = (p, c, s, x, y, z, op = 0.55) => { if (!glowTex) return null; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(s, s, 1); sp.position.set(x, y, z); p.add(sp); return sp; };
  const snowM = powder(new THREE.MeshLambertMaterial({ color: 0xf6f9ff })), greenM = lam(0x1f6b4c, 0.12), darkM = lam(0x175a3e, 0.12);
  const FIR = [[1.22, 1.35, 0.95], [1.05, 1.25, 1.5], [0.86, 1.15, 2.05], [0.65, 1.0, 2.57], [0.44, 0.9, 3.05], [0.24, 0.7, 3.5]];
  const fir = (p, x, z, s = 1) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); p.add(g); const tips = [];
    mesh(new THREE.CylinderGeometry(0.1, 0.2, 1.6, 10), lam(0x5a3a22, 0.1), g, 0, 0.35, 0);
    FIR.forEach(([r, h, y], i) => { const geo = tierGeo(r, h, 9), P = geo.attributes.position, yaw = i * 2.1, c = Math.cos(yaw), sn = Math.sin(yaw);
      mesh(geo, i % 2 ? darkM : greenM, g, 0, y, 0).rotation.y = yaw; mesh(tierSnow(r, h, 9, i % 3), snowM, g, 0, y, 0).rotation.y = yaw;
      for (let k = 0; k < P.count; k++) { const a = P.getX(k), b = P.getZ(k); if (Math.hypot(a, b) > r * 0.97) tips.push({ i, x: (a * c + b * sn), y: y + P.getY(k), z: (b * c - a * sn) }); } });   // Zweigspitzen
    mergeStatic(g); g.userData.tips = tips; return g; };
  const heap = (p, x, z, r, h, v = 0) => { const o = softHeap(v); o.position.set(x, 0, z); o.scale.set(r * 1.3, h, r * 1.3); p.add(o); return o; };
  // Weicher Schatten am Boden (Radius 1): erdet, was auf dem Schnee steht
  const shadeM = new THREE.MeshBasicMaterial({ color: 0x0b1430, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, alphaMap: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#999'); q.addColorStop(0.55, '#777'); q.addColorStop(1, '#000'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() });
  const shadeG = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), shade = (p, x, z, rx, rz = rx) => { const o = mesh(shadeG, shadeM, p, x, 0.035, z); o.scale.set(rx, 1, rz); o.renderOrder = 4; return o; };
  const part = (name, p, x, y, z) => { const o = modelPart('maerchen', name); if (x !== undefined) o.position.set(x, y, z); p.add(o); return o; };
  // Eiskristall: sechskantig, unregelmäßig, schräge Spitze; unten dunkel und tief, oben hell. Mehrere Kristalle [Höhe, Radius, x, y, z, Neigung x, Neigung z] werden ein Netz.
  const iceGeo = (list) => mergeGeometries(list.map(([h, r, x, y, z, rx, rz]) => { const pos = [], col = [], ring = (f, y, q) => Array.from({ length: 6 }, (_, i) => { const a = (i + 0.35 * Math.sin(i * 2.7 + h * 9)) / 6 * Math.PI * 2, k = r * f * (1 + 0.16 * Math.sin(i * 4.1 + r * 90)); return [Math.cos(a) * k, y + q * r * Math.cos(a + h * 5), Math.sin(a) * k]; });
    const A = ring(0.74, 0, 0), B = ring(1, h * 0.7, 0.7), T = [r * 0.25 * Math.sin(h * 7), h, r * 0.25 * Math.cos(h * 7)];
    const tri = (...v) => { for (const p of v) { pos.push(...p); const k = 0.16 + 0.95 * Math.pow(Math.max(0, p[1]) / h, 1.5); col.push(k, k, k); } };
    for (let i = 0; i < 6; i++) { const n = (i + 1) % 6; tri(A[i], B[i], A[n]); tri(A[n], B[i], B[n]); tri(B[i], T, B[n]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, h * 11, rz)), new THREE.Vector3(1, 1, 1))); }));
  const iceM = (c) => { const m = new THREE.MeshPhongMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, specular: 0xbfd8ff, shininess: 70, flatShading: true, vertexColors: true });   // Kanten und schräg gesehene Flächen leuchten stärker (Licht im Eis)
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '{ float f = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); totalEmissiveRadiance *= vColor.rgb * (0.55 + 1.5 * f * f) + vec3(0.05); }'); }; return m; };
  const tint = (m, c, e = 0.5) => { m.color.copy(c); m.emissive.copy(c); m.emissiveIntensity = e; };
  const seenKey = 'maerchen', seen = new Set((() => { try { return JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch { return []; } })());
  const remember = (id) => { seen.add(id); try { localStorage.setItem(seenKey, JSON.stringify([...seen])); } catch { /* egal */ } };
  const near = (x, z) => Math.hypot(player.x - x, player.z - z);
  // Mitmachen: ein Ding vor der Station (zum Weg hin), d = Abstand zur Mitte
  const act = (st, d, label, action) => { const th = { x: st.x + Math.sin(st.g.rotation.y) * d, z: st.z + Math.cos(st.g.rotation.y) * d, see: { x: st.x, z: st.z }, r: 2.8, w: 1.2, label, action: () => action(th) }; things?.push(th); acts[st.id] = th; return th; }, acts = {};
  const lines = (arr) => { let i = 0; return () => toast(arr[Math.min(i++, arr.length - 1)], 5500); };
  const later = (ms, f) => setTimeout(f, ms);

  // ---- die Stationen ----
  function BUILD_laternen(st) {
    const { g } = st, s = 1.15, tree = fir(g, 0, 0, s); tree.position.y = 0.4; shade(g, 0, 0, 1.75);   // etwas höher gewachsen, damit die unteren Laternen frei hängen
    const lanterns = [], glut = [0xffc860, 0xff9a50, 0xffe08a].map(glowM);
    for (let k = 0; k < 11; k++) { const a = k * 2.399 + 0.4, tier = [0, 1, 2, 3][k % 4], best = tree.userData.tips.filter((q) => q.i === tier).reduce((m, q) => { const d = Math.cos(Math.atan2(q.x, q.z) - a); return d > m.d ? { d, q } : m; }, { d: -2 }).q;   // die Zweigspitze, die der Richtung am nächsten liegt
      const h = new THREE.Group(); h.position.set(best.x * s * 0.97, best.y * s + 0.42, best.z * s * 0.97); h.scale.setScalar(0.95 - tier * 0.07); h.rotation.y = a; g.add(h);
      part('laterne', h); part('laterneGlas', h).material = glut[k % 3]; glow(h, 0xffb25a, 0.95, 0, -0.3, 0, 0.55); lanterns.push(h); }
    glow(g, 0xffc070, 4.5, 0, 1.8, 0, 0.18);
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.5 });
    let gust = 0; const say = lines(['🌬️ Die Laternen schaukeln und klingeln ganz leise.', '🌬️ Hui! Das Licht tanzt über den Schnee.']);
    act(st, 1.3, '🌬️ Die Laternen anpusten', () => { gust = 1; say(); focus?.(g, 'watch', { dur: 2.6, up: 0.4 }); [0, 1, 2, 3, 4].forEach((k) => later(k * 130, () => audio?.glimmer?.(k))); });
    st.tick = (t, dt) => { gust = Math.max(0, gust - dt * 0.25); const a = 1 + 4 * gust; lanterns.forEach((h, k) => { h.rotation.z = Math.sin(t * (1.3 + 2 * gust) + k) * 0.12 * a; h.rotation.x = Math.cos(t * 1.1 + k * 1.7) * 0.08 * a; }); };
  }
  function BUILD_wichtel(st) {
    const { g } = st, doorY = 0.86; shade(g, 0, 0, 1.6);
    part('stumpf', g); const hinge = part('tuer', g); const win = part('fenster', g); win.material = new THREE.MeshBasicMaterial({ color: 0xffc35a });
    const wg = glow(g, 0xffb050, 1.3, -0.6, 0.84, 0.78, 0.6); glow(g, 0xffb050, 0.9, 0.52, 0.93, 0.72, 0.4);
    playerBlockers?.push({ x: st.x, z: st.z, r: 1.05 });
    // Wichtel: laufen ums Haus, huschen hinein, wenn man nah kommt; nach dem Anklopfen kommen sie heraus und winken
    const R = 1.5, R0 = doorY - 0.12, cs = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y);
    const gnome = (k, a, dir) => { const w = new THREE.Group(); w.scale.setScalar(1.15); g.add(w); part('wichtel' + k, w);
      const legs = [-1, 1].map((sx) => part('wichtelFuss', w, sx * 0.034, 0, 0)), arm = part('wichtel' + k + 'Arm', w);
      return { w, legs, arm, a, dir, side: (k - 1) * 0.42, rad: R, vis: 1, mode: 'walk', t: 2 + rnd() * 3, hop: 0 }; };
    const gn = [gnome(0, 2.0, 1), gnome(1, -2.2, -1), gnome(2, 3.6, 1)];
    let open = 0, tame = 0; const say = lines(['🍄 Die Tür knarrt – drei Wichtel schauen neugierig heraus.', '🍄 „Wer klopft denn da? Ach, du bist’s! Komm gut den Berg hinauf!“', '🍄 Die Wichtel kichern und schwenken ihre Mützen.', '🍄 Ein Wichtel drückt dir einen winzigen Tannenzapfen in die Hand – für Glück.']);
    act(st, 2.5, '🚪 Beim Wichtelhaus anklopfen', () => { audio?.door?.(); tame = 9; focus?.(g, 'watch', { dur: 3.4 }); later(700, () => { say(); audio?.giggle?.(1); gn.forEach((q, k) => { q.mode = q.mode === 'hidden' || q.mode === 'in' ? 'out' : 'greet'; q.t = 0.4 + k * 0.5; }); }); });
    let smoke = 0;
    st.tick = (t, dt, d) => { const f = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3 + 1); win.material.color.setRGB(1, 0.62 + 0.18 * f, 0.3 * f); if (wg) wg.material.opacity = 0.45 + 0.2 * f;
      smoke -= dt; if (smoke < 0 && d < 30) { smoke = 1.3; const p = new THREE.Vector3(0.36, 1.8, -0.16); g.localToWorld(p); puff?.({ x: p.x, y: p.y, z: p.z }, 1); }
      tame = Math.max(0, tame - dt); const shy = d < 3 && !tame;
      const lx = (player.x - st.x) * cs - (player.z - st.z) * sn, lz = (player.x - st.x) * sn + (player.z - st.z) * cs;   // Spieler in Hauskoordinaten
      let wantOpen = 0;
      for (const q of gn) { q.t -= dt; let moved = 0; const pa = q.a, pr = q.rad;
        if (shy && (q.mode === 'walk' || q.mode === 'pause' || q.mode === 'greet')) q.mode = 'in';
        if (q.mode === 'walk') { q.a += q.dir * 0.45 * dt; if (q.t < 0) { const r = rnd(); if (r < 0.35) { q.mode = 'pause'; q.t = 1 + rnd() * 2; } else if (r < 0.6) { q.dir *= -1; q.t = 2 + rnd() * 3; } else if (r < 0.72) q.mode = 'in'; else q.t = 2 + rnd() * 3; } }
        else if (q.mode === 'pause') { if (q.t < 0) { q.mode = 'walk'; q.t = 2 + rnd() * 3; } }
        else if (q.mode === 'in') { let da = Math.atan2(Math.sin(-q.a), Math.cos(-q.a)); const sp = (shy ? 2.2 : 0.9) * dt; if (Math.abs(da) > 0.04) q.a += Math.sign(da) * Math.min(Math.abs(da), sp); else { q.rad -= sp * 0.6; wantOpen = 1; if (q.rad <= R0) { q.mode = 'hidden'; q.t = 4 + rnd() * 6; } } }
        else if (q.mode === 'hidden') { q.rad = R0; q.a = 0; if (q.t < 0 && !shy) { q.mode = 'out'; q.t = 0; } }
        else if (q.mode === 'out') { if (q.t < 0) { wantOpen = 1; q.rad += 0.5 * dt; q.a = q.side * Math.max(0, Math.min(1, (q.rad - 1) / (R - 1))); if (q.rad >= R) { q.rad = R; q.mode = tame ? 'greet' : 'walk'; q.t = 2 + rnd() * 3; q.dir = rnd() < 0.5 ? 1 : -1; } } }
        else if (q.mode === 'greet') { const da = Math.atan2(Math.sin(q.side - q.a), Math.cos(q.side - q.a)); if (Math.abs(da) > 0.03) q.a += Math.sign(da) * Math.min(Math.abs(da), 1.5 * dt);   // zur Tür kommen, nebeneinander
          if (!tame) { q.mode = 'walk'; q.t = 1 + rnd() * 2; } }
        if (q.mode === 'in' || q.mode === 'out') wantOpen = Math.max(wantOpen, q.rad < R - 0.05 ? 1 : 0);
        const x = Math.sin(q.a) * q.rad, z = Math.cos(q.a) * q.rad, dx = x - Math.sin(pa) * pr, dz = z - Math.cos(pa) * pr; moved = Math.hypot(dx, dz) > 1e-4;
        q.vis += ((q.mode === 'hidden' ? 0 : 1) - q.vis) * Math.min(1, dt * 8); q.w.visible = q.vis > 0.05;
        const wx = st.x + x * cs + z * sn, wz = st.z - x * sn + z * cs; q.hop = q.mode === 'greet' ? Math.max(0, Math.sin(t * 7 + q.a * 3)) * 0.08 : 0;
        q.w.position.set(x, ground(wx, wz) - st.y + q.hop + (moved ? Math.abs(Math.sin(t * 16)) * 0.012 : 0), z);
        if (!moved && (q.mode === 'greet' || q.mode === 'pause')) q.w.rotation.y = Math.atan2(lx - x, lz - z); else if (moved) q.w.rotation.y = Math.atan2(dx, dz);
        q.legs.forEach((l, i) => { l.position.z = moved ? Math.sin(t * 16 + i * Math.PI) * 0.025 : 0; });
        q.arm.rotation.z = q.mode === 'greet' ? 2.3 + 0.45 * Math.sin(t * 9 + q.a) : 0.12 + (moved ? 0.12 * Math.sin(t * 16) : 0); }
      open += ((wantOpen || tame > 7 ? 1 : 0) - open) * Math.min(1, dt * 5); hinge.rotation.y = -1.6 * open; };
  }
  function BUILD_fuchs(st) {
    const { g } = st; fir(g, -1.25, -0.95, 0.95); shade(g, -1.25, -0.95, 1.4);
    const fox = new THREE.Group(); fox.position.set(0.4, 0.01, 0.35); fox.scale.setScalar(1.4); fox.rotation.y = -0.85; g.add(fox);   // Gesicht zum Weg
    shade(fox, 0, 0, 0.72, 0.62);
    const body = part('fuchsKoerper', fox), tail = part('fuchsSchwanz', fox), head = part('fuchsKopf', fox), shut = part('fuchsZu', fox), wide = part('fuchsAuf', fox); fox.updateMatrixWorld(true); head.attach(shut); head.attach(wide); wide.visible = false;
    const y0 = head.position.y, q0 = head.quaternion.clone(), lift = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0);
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.75 });
    let tw = 2, awake = 0; const say = lines(['🦊 Der Fuchs blinzelt, gähnt herzhaft – und kuschelt sich wieder ein.', '🦊 Er schnuppert an deiner Hand und wedelt einmal mit dem Schwanz.', '🦊 Pssst … er schläft schon wieder.']);
    act(st, 1.5, '🤫 Den Fuchs ganz sanft streicheln', () => { if (awake > 0.5) return; awake = 4.5; say(); later(600, () => audio?.yawn?.()); const bb = new THREE.Box3().setFromObject(body), c = bb.getCenter(new THREE.Vector3()), r = Math.min(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.38, h = (bb.max.y - bb.min.y) * 0.85; focus?.({ x: c.x, y: bb.min.y, z: c.z }, 'pet', { body: [r, r, h, h], dur: 3.4 }); });
    st.tick = (t, dt) => { const b = Math.sin(t * 1.4 + st.t0); body.scale.set(1 + 0.012 * b, 1 + 0.035 * b, 1 + 0.012 * b);   // atmet
      awake = Math.max(0, awake - dt); const up = Math.max(0, Math.min(1, awake / 0.6, (4.5 - awake) / 0.5));   // Kopf heben, Augen auf, Schwanz wedeln
      tw -= dt; if (tw < 0) tw = 2.5 + Math.random() * 4; const k = tw < 0.3 ? Math.sin(tw / 0.3 * Math.PI) : 0;   // zuckt im Schlaf
      head.position.y = y0 + 0.07 * up + 0.004 * b; head.quaternion.copy(q0).multiply(lift.setFromAxisAngle(ax, -0.3 * up + 0.05 * k)); wide.visible = up > 0.5; shut.visible = !wide.visible; tail.rotation.y = 0.16 * up * Math.sin(t * 8) + 0.05 * k; };
  }
  function BUILD_eule(st) {
    const { g } = st; part('eulenbaum', g); shade(g, 0, 0, 1.15);
    const owl = new THREE.Group(); owl.position.set(0.85, 2.58, 0.1); g.add(owl); const bird = buildOwl(); bird.scale.setScalar(0.45); owl.add(bird); const { head, eyes } = bird.userData.parts;
    glow(head, 0xffcc33, 1.0, 0, 0, 0.35, 0.14);
    playerBlockers?.push({ x: st.x, z: st.z, r: 0.5 });
    let blink = 3, yaw = 0, spin = 0; const wp = new THREE.Vector3(); const say = lines(['🦉 „Uhuu-huu!“ antwortet die Eule – und dreht den Kopf einmal ganz herum.', '🦉 Die Eule plustert sich auf. Ihr scheint das Spiel zu gefallen.', '🦉 „Uhu!“ – „Uhuu!“ Ihr versteht euch.']);
    act(st, 1.2, '🦉 „Uhu!“ zurückrufen', () => { if (spin > 0) return; focus?.(owl, 'watch', { dur: 3.4, up: 0.95, d: 4.2 }); audio?.hoot?.(0.5); later(900, () => { audio?.hoot?.(1); say(); spin = 1.4; }); });
    st.tick = (t, dt, d) => { blink -= dt; if (spin > 0) { spin = Math.max(0, spin - dt); owl.scale.setScalar(1 + 0.15 * Math.sin(Math.PI * spin / 1.4)); } if (blink < 0) blink = 2 + Math.random() * 4; const c = blink < 0.15 ? 0.1 : 1; for (const e of eyes) e.scale.y = c;
      head.getWorldPosition(wp); let a = Math.atan2(player.x - wp.x, player.z - wp.z) - g.rotation.y; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
      const want = d < 22 ? Math.max(-2.2, Math.min(2.2, a)) : 0.6 * Math.sin(t * 0.3); yaw += (want - yaw) * Math.min(1, dt * 2.5); head.rotation.y = yaw + (spin > 0 ? Math.PI * 2 * (1 - spin / 1.4) : 0); };
  }
  function BUILD_runen(st) {
    const { g } = st, runes = [], ray = new THREE.Raycaster();
    // sieben verschiedene Runen als Striche in einem Feld 0..4 x 0..8
    const RUNES = ['2 0 2 8,2 2 4 0,2 4 4 2', '1 0 1 8,1 0 3 2,3 2 1 4,1 4 3 8', '2 0 2 8,0 2 2 0,2 0 4 2', '0 0 4 8,4 0 0 8', '1 0 1 8,1 2 3 4,3 4 1 6', '0 0 0 8,4 0 4 8,0 3 4 5', '2 0 4 3,4 3 2 6,2 6 0 3,0 3 2 0,2 6 0 8,2 6 4 8'];
    const runeTex = (s) => { const c = document.createElement('canvas'); c.width = 64; c.height = 112; const x = c.getContext('2d'); x.strokeStyle = x.shadowColor = '#fff'; x.lineCap = 'round'; for (const [w, b] of [[5, 14], [5, 6], [4, 0]]) { x.lineWidth = w; x.shadowBlur = b; x.beginPath(); for (const l of s.split(',')) { const [a, y, d, e] = l.split(' ').map(Number); x.moveTo(12 + a * 10, 14 + y * 10.5); x.lineTo(12 + d * 10, 14 + e * 10.5); } x.stroke(); } return new THREE.CanvasTexture(c); };
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, R = 2.3, x = Math.sin(a) * R, z = Math.cos(a) * R, s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = a + 0.12 * Math.sin(k * 5); const rock = part('rune' + [0, 2, 1, 3, 0, 1, 2][k], s); shade(s, 0, 0, 0.62, 0.48);
      const h = rock.isMesh ? new THREE.Box3().setFromObject(rock).max.y : 1.4, y = h * 0.55; s.updateMatrixWorld(true); let front = 0; for (const dx of [-0.1, 0, 0.1]) for (const dy of [-0.2, 0, 0.2]) { ray.set(s.localToWorld(new THREE.Vector3(dx, y + dy, 2)), new THREE.Vector3(0, 0, -1).transformDirection(s.matrixWorld)); const hit = ray.intersectObject(rock, true)[0]; if (hit) front = Math.max(front, 2 - hit.distance); }   // Vorderseite des Steins
      const rm = new THREE.MeshBasicMaterial({ map: runeTex(RUNES[k]), color: 0x66e0ff, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
      runes.push(mesh(new THREE.PlaneGeometry(0.3, 0.52), rm, s, 0, y, front + 0.015)); g.add(s);
      playerBlockers?.push({ x: st.x + (x * Math.cos(g.rotation.y) + z * Math.sin(g.rotation.y)), z: st.z + (-x * Math.sin(g.rotation.y) + z * Math.cos(g.rotation.y)), r: 0.42 }); }
    part('runensockel', g); shade(g, 0, 0, 0.75);
    const core = mesh(new THREE.OctahedronGeometry(0.2, 0).scale(0.72, 1.5, 0.72), iceM(0x9ff0ff), g, 0, 1.2, 0); core.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(core.geometry.attributes.position.count * 3).fill(1), 3)); core.material.emissiveIntensity = 0.8; const cg = glow(g, 0x66e0ff, 2.0, 0, 1.2, 0, 0.3);
    let lit = 0, song = -1; const say = lines(['✨ Die Runen leuchten nacheinander auf – ein uraltes Lied summt durch den Stein.', '✨ Der Kristall in der Mitte wird ganz warm.']);
    act(st, 3.0, '✋ Den schwebenden Kristall berühren', () => { if (song >= 0) return; song = 0; say(); focus?.(core, 'touch', { body: [0.1, 0.1, 0, 0], dur: 3.2 }); audio?.magic?.(); runes.forEach((_, k) => later(250 + k * 220, () => audio?.chimeNote?.([523, 587, 659, 784, 880, 1047, 1175][k]))); });
    st.tick = (t, dt, d) => { lit += ((d < 9 ? 1 : 0.15) - lit) * Math.min(1, dt * 1.5); if (song >= 0) { song += dt; if (song > 4.5) song = -1; }
      runes.forEach((r, k) => { const on = song >= 0 && song > 0.25 + k * 0.22 ? 1 : 0; r.material.opacity = Math.min(1, (0.25 + 0.75 * lit) * (0.75 + 0.25 * Math.sin(t * 2 + k)) + on); r.scale.setScalar(1 + 0.25 * on); });
      core.rotation.y = t * (song >= 0 ? 4 : 0.8); core.position.y = 1.2 + 0.12 * Math.sin(t * 1.3); if (cg) { cg.position.y = core.position.y; cg.material.opacity = 0.15 + 0.35 * lit; } };
  }
  function BUILD_schneemann(st) {
    const { g } = st, all = [];
    const man = (x, z, s, scarf, yaw) => { const m = buildSnowman(scarf); m.position.set(x, 0, z); m.scale.setScalar(s); m.rotation.y = yaw; g.add(m); shade(m, 0, 0, 0.62); heap(m, 0, 0, 0.72, 0.16, all.length); all.push(m.userData.parts); return m; };
    man(-0.85, -0.25, 1.08, 0x2e7d32, 0.3); man(0.75, -0.35, 0.94, 0xc62828, -0.3); const kid = man(0.02, 0.55, 0.6, 0x1565c0, 0.05);
    let joy = 0; const say = lines(['⛄ Jetzt winkt die ganze Familie – und der Kleine hüpft vor Freude.', '⛄ Der Kleine kichert. Ob er dir hinterherwinkt, bis du oben bist?']);
    act(st, 1.8, '👋 Der Schneemann-Familie zuwinken', () => { joy = 3.5; say(); audio?.giggle?.(0.8); focus?.(g, 'wave', { dur: 2.6 }); });
    playerBlockers?.push({ x: st.x, z: st.z, r: 1.25 });
    st.tick = (t, dt) => { joy = Math.max(0, joy - dt);
      all.forEach(({ armR }, k) => { const on = joy > 0 ? 1 : k === 2 ? 0.5 + 0.5 * Math.sin(t * 0.7) : 0; armR.rotation.z = -1 + on * (0.5 + 0.35 * Math.sin(t * 6 + k)); });
      kid.position.y = joy > 0 ? Math.abs(Math.sin(t * 8)) * 0.18 : 0; };
  }
  function BUILD_hasen(st) {
    const { g } = st;
    part('raufe', g); shade(g, 0, 0, 1.45, 0.95);
    const buns = [[-0.88, 0.72, 1.25, undefined], [0.98, 0.74, -1.35, 0xa88a70]].map(([x, z, yaw, c]) => { const b = buildRabbit(c); b.position.set(x, 0, z); b.rotation.y = yaw; b.scale.setScalar(0.85); shade(b, 0, 0.05, 0.27, 0.36); g.add(b); return { b, head: b.userData.parts.head }; });
    playerBlockers?.push({ x: st.x, z: st.z, r: 1.1 });
    const hop = buns.map((u) => ({ t: 2 + rnd() * 3, h: 0, home: u.b.position.clone(), yaw: u.b.rotation.y }));
    const carrot = new THREE.Group(); carrot.position.set(0, 0.04, 1.3); carrot.rotation.set(0, 0.3, Math.PI / 2); carrot.visible = false; g.add(carrot);
    mesh(new THREE.ConeGeometry(0.035, 0.2, 7), lam(0xf07a1a, 0.35), carrot, 0, 0, 0).rotation.z = Math.PI; for (const r of [-0.3, 0, 0.3]) mesh(new THREE.ConeGeometry(0.012, 0.09, 4), lam(0x4caf50, 0.3), carrot, Math.sin(r) * 0.03, 0.13, 0).rotation.z = r;
    let feast = 0; const say = lines(['🥕 Die Hasen schnuppern – und hoppeln sofort herbei.', '🥕 Mmmh, knackig! Die beiden teilen sich die Möhre.']);
    act(st, 1.9, '🥕 Eine Möhre hinlegen', () => { if (feast > 0) return; feast = 10; carrot.visible = true; carrot.scale.setScalar(1); say(); audio?.rustle?.(); focus?.(carrot, 'feed', { near: 0.6, dur: 6 }); });
    st.tick = (t, dt) => { feast = Math.max(0, feast - dt); if (!feast) carrot.visible = false; else carrot.scale.setScalar(Math.min(1, feast / 3) * 0.7 + 0.3);
      buns.forEach((u, k) => { const s = hop[k]; u.head.rotation.x = 0.25 + 0.15 * Math.max(0, Math.sin(t * (feast ? 12 : 7) + k * 2));   // knabbern
        const tgt = feast > 0.6 ? new THREE.Vector3(k ? 0.38 : -0.38, 0, 1.28) : s.home, dv = tgt.clone().sub(u.b.position).setY(0), far = dv.length() > 0.05;
        if (far) { u.b.position.addScaledVector(dv.normalize(), Math.min(dv.length(), dt * 0.9)); u.b.rotation.y = Math.atan2(dv.x, dv.z); u.b.position.y = Math.abs(Math.sin(t * 9 + k)) * 0.12; }
        else if (feast > 0.6) { u.b.rotation.y = Math.atan2(-u.b.position.x, 1.3 - u.b.position.z); u.b.position.y = 0; }
        else { s.t -= dt; if (s.t < 0) { s.t = 3 + rnd() * 4; s.h = 0.5; } if (s.h > 0) { s.h -= dt; const q = 1 - s.h / 0.5; u.b.position.y = Math.sin(q * Math.PI) * 0.18; u.b.rotation.y += dt * (k ? -1.4 : 1.4); } else u.b.position.y = 0; } }); };
  }
  function BUILD_eistor(st) {
    const { g } = st, W = 2.3, mats = [0x9fe8ff, 0xc8b8ff, 0xffb8e8].map(iceM), list = [[], [], []];
    g.rotation.y = Math.atan2(st.tx, st.tz);   // quer über den Weg: z der Gruppe läuft den Weg entlang, x quer
    const cs = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y), floor = (x, z) => ground(st.x + x * cs + z * sn, st.z - x * sn + z * cs) - st.y;   // Boden an einer Stelle der Gruppe
    for (const sx of [-1, 1]) { for (let k = 0; k < 9; k++) { const x = sx * (W + (k < 2 ? 0 : (rnd() - 0.25) * 0.55)), z = (rnd() - 0.5) * (k < 2 ? 0.2 : 1.1), h = k < 2 ? 2.4 + k * 0.5 : 0.6 + rnd() * 1.3; list[k % 3].push([h, 0.13 + h * 0.055, x, floor(x, z) - 0.15, z, (rnd() - 0.5) * 0.3 + z * 0.3, -sx * (k < 2 ? 0.02 : 0.08 + rnd() * 0.3)]); }
      const s = heap(g, sx * (W + 0.1), 0, 1.0, 0.32, sx + 1); s.position.y = floor(sx * (W + 0.1), 0) - 0.05; }
    const arc = (a) => new THREE.Vector3(-Math.cos(a) * W, 2.1 + Math.sin(a) * 1.35, 0), N = 24;
    { const T = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(17)].map((_, k) => arc(-0.12 + (Math.PI + 0.24) * k / 16))), 40, 0.19, 7), P = T.attributes.position, C = new Float32Array(P.count * 3);   // gewachsener Eisbogen: ungleich dick
      for (let i = 0; i < P.count; i++) { const j = i / 8 | 0, k = i % 8 % 7, c = T.parameters.path.getPointAt(j / 40), f = 1 + 0.28 * Math.sin(j * 1.9 + k * 2.3) * Math.sin(k * 1.7 + j * 0.6); P.setXYZ(i, c.x + (P.getX(i) - c.x) * f, c.y + (P.getY(i) - c.y) * f, P.getZ(i) * f); C.fill(0.45 + 0.35 * f * f, i * 3, i * 3 + 3); }
      T.setAttribute('color', new THREE.BufferAttribute(C, 3)); mesh(T, mats[1], g); }
    for (let k = 0; k <= N; k++) { const a = Math.PI * k / N, { x, y } = arc(a), mid = Math.sin(a), h = 0.28 + rnd() * 0.35 + 0.35 * mid ** 6;
      list[k % 3].push([h, 0.07 + rnd() * 0.05, x + Math.cos(a) * -0.08, y + mid * 0.08, (rnd() - 0.5) * 0.22, (rnd() - 0.5) * 0.7, Math.atan2(Math.cos(a) * 1.35, mid * W) + (rnd() - 0.5) * 0.35]);   // Zacken zeigen nach außen
      if (k > 2 && k < N - 2) { const L = 0.16 + rnd() * 0.4; list[(k + 1) % 3].push([L, 0.045, x, y - 0.1, (rnd() - 0.5) * 0.14, Math.PI, 0]); } }   // Zapfen unten am Bogen
    list.forEach((l, k) => mesh(iceGeo(l), mats[k], g));
    const glows = [glow(g, 0x9fe8ff, 3.2, -W, 1.4, 0, 0.35), glow(g, 0xffb8e8, 3.2, W, 1.4, 0, 0.35), glow(g, 0xc8b8ff, 3.6, 0, 3.4, 0, 0.3)];
    for (const sx of [-1, 1]) { const p = new THREE.Vector3(sx * (W + 0.15), 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y); playerBlockers?.push({ x: st.x + p.x, z: st.z + p.z, r: 0.45 }); }
    const hue = new THREE.Color(); st.tick = (t) => { mats.forEach((m, k) => { const h = (t * 0.04 + k / 3) % 1; tint(m, hue.setHSL(0.5 + 0.33 * h, 0.8, 0.64)); }); glows.forEach((s, k) => { if (s) s.material.opacity = 0.25 + 0.12 * Math.sin(t * 1.5 + k * 2); }); };
  }
  function BUILD_brunnen(st) {
    const { g } = st; part('brunnen', g); shade(g, 0, 0, 1.3);
    const water = mesh(new THREE.CircleGeometry(0.61, 28), new THREE.MeshBasicMaterial({ color: 0x5fd0ff }), g, 0, 0.5, 0); water.rotation.x = -Math.PI / 2;
    const wg = glow(g, 0x5fd0ff, 2.4, 0, 0.9, 0, 0.35);
    playerBlockers?.push({ x: st.x, z: st.z, r: 1.05 });
    const sparks = []; let wishes = 0;
    const LINES = ['🪙 Plopp! Die Münze sinkt leuchtend hinab … der Wunsch ist auf dem Weg.', '🪙 Der Brunnen funkelt – es heißt, Wünsche hier oben werden im Advent wahr.', '🪙 Noch ein Wunsch? Der Brunnen hat ein großes Herz.', '🪙 Ganz leise klingt es aus der Tiefe: „Ich hab’s gehört.“ ✨'];
    const f = { x: Math.sin(g.rotation.y), z: Math.cos(g.rotation.y) };
    const thing = { x: st.x + f.x * 1.0, z: st.z + f.z * 1.0, see: { x: st.x, z: st.z }, r: 2.8, w: 1.2, label: '🪙 Münze in den Wunschbrunnen werfen', action: () => {
      toast(LINES[Math.min(wishes, LINES.length - 1)], 6000); wishes++; audio?.magic?.(); focus?.(g, 'throw', { dur: 2.2 });
      for (let k = 0; k < 14; k++) { const s = mesh(new THREE.OctahedronGeometry(0.04, 0), glowM([0xffe08a, 0x9ff0ff, 0xffb8e8][k % 3]), g, (rnd() - 0.5) * 0.6, 0.5, (rnd() - 0.5) * 0.6); sparks.push({ s, v: 1.2 + rnd() * 1.6, a: rnd() * 6, life: 1.6 }); }
      if (wg) wg.material.opacity = 0.9; } };
    things?.push(thing);
    st.tick = (t, dt) => { water.material.color.setHSL(0.55 + 0.02 * Math.sin(t * 0.9), 0.85, 0.62 + 0.06 * Math.sin(t * 1.7)); if (wg) wg.material.opacity += (0.35 - wg.material.opacity) * Math.min(1, dt * 1.2);
      for (let k = sparks.length - 1; k >= 0; k--) { const p = sparks[k]; p.life -= dt; p.s.position.y += p.v * dt; p.s.position.x += Math.cos(p.a + t * 3) * dt * 0.3; p.s.rotation.y += dt * 5; p.s.scale.setScalar(Math.max(0.01, p.life / 1.6)); if (p.life <= 0) { g.remove(p.s); sparks.splice(k, 1); } } };
  }
  function BUILD_kristalle(st) {
    const { g } = st, cols = [0x8fe0ff, 0xffa8e0, 0xa0ffd4, 0xbda8ff], items = [];
    for (let c = 0; c < 7; c++) { const a = c / 6 * Math.PI * 2 + rnd() * 0.4, R = c ? 1.25 + rnd() * 0.75 : 0, col = cols[c % 4], mat = iceM(col), cl = new THREE.Group(), big = c ? 0.6 + rnd() * 0.6 : 1.9, n = c ? 6 + (c % 3) : 11, l = []; cl.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); g.add(cl);
      for (let k = 0; k < n; k++) { const b = k * 2.4 + rnd(), q = k ? 0.35 + 0.65 * rnd() : 0, h = big * (k ? 0.35 + 0.45 * rnd() : 1), d = q * big * 0.28; l.push([h, 0.05 + h * 0.085, Math.sin(b) * d, -0.06, Math.cos(b) * d, Math.cos(b) * q * 0.75, -Math.sin(b) * q * 0.75]); }   // Drusen: außen kürzer und weiter geneigt
      mesh(iceGeo(l), mat, cl); shade(cl, 0, 0, 0.35 + big * 0.5); heap(cl, 0, 0, 0.3 + big * 0.42, 0.1 + big * 0.07, c);
      const sp = glow(cl, col, 1.2 + big, 0, big * 0.5, 0, 0.3); items.push({ mat, sp, ph: rnd() * 6 }); }
    let ring = 0, play = -1; const NOTES = [784, 988, 1175, 1319, 1568, 1760, 2093];
    act(st, 2.4, '🎵 Die Kristalle anklingen lassen', () => { if (play >= 0) return; play = 0; items.forEach((_, k) => later(k * 260, () => audio?.chimeNote?.(NOTES[k]))); });
    st.tick = (t, dt, d) => { if (play >= 0) { play += dt; if (play > 3) play = -1; }
      items.forEach((q, k) => { const hit = play >= 0 ? Math.max(0, 1 - Math.abs(play - k * 0.26 - 0.15) * 2.5) : 0, p = 0.5 + 0.5 * Math.sin(t * 1.2 + q.ph); q.mat.emissiveIntensity = 0.4 + 0.25 * p + 1.1 * hit; if (q.sp) q.sp.material.opacity = 0.15 + 0.3 * p + 0.6 * hit; });
      ring -= dt; if (d < 9 && ring < 0) { ring = 2.5 + rnd() * 2; audio?.glimmer?.((t * 3) | 0); } };
  }
  const BUILD = { laternen: BUILD_laternen, wichtel: BUILD_wichtel, fuchs: BUILD_fuchs, eule: BUILD_eule, runen: BUILD_runen, schneemann: BUILD_schneemann, hasen: BUILD_hasen, eistor: BUILD_eistor, brunnen: BUILD_brunnen, kristalle: BUILD_kristalle };
  SPOTS.forEach((s, i) => {
    const y = ground(s.x, s.z) - 0.02, g = new THREE.Group(); g.position.set(s.x, y, s.z); g.rotation.y = Math.atan2(-s.ox, -s.oz); root.add(g);   // +z der Gruppe zeigt zum Weg
    s.g = g; const st = { ...s, g, y, found: seen.has(s.id), t0: rnd() * 6 };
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
    tick(t, dt) { const on = player.x < -25 && player.z < -60; root.visible = on; if (!on) return; ticks.forEach((f, i) => { const s = SPOTS[i], d = near(s.x, s.z); s.g.visible = d < 110; if (d < 70) f(t, dt, d); }); },
    info: () => ({ n: SPOTS.length, found: [...seen], spots: SPOTS.map(({ id, x, z, g }) => ({ id, x, z, y: g.position.y, yaw: g.rotation.y })) }), acts,
  };
}
