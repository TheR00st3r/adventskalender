// Kota: achteckige Blockhütte der Samen (wie die finnische Grillkota) in der Senke vor dem Viadukt. Niedrige Balkenwände, steiles achtseitiges Schindeldach
// mit Schnee, Rauchrohr an der Spitze, eine offene Tür mit kleinem Giebel darüber, zwei Fensterchen mit warmem Licht. Drinnen: Feuerstelle mit Steinkranz,
// Glut und Flammen, Kessel am Dreibein, Bänke mit Rentierfellen an den Wänden und die Gastgeberin Máret (grüßt, erzählt, schenkt Kaffee aus).
// Hüttenkoordinaten: Ursprung Bodenmitte, Tür +z. Alles prozedural; die Kollision sind Kreise in playerBlockers: ein Ring für die Wand (mit Lücke an der Tür),
// dazu Feuer, Bänke und die Gastgeberin. Der Boden drinnen folgt dem Gelände (Reisig und Felle), gelaufen wird auf heightAt. Kein localStorage.
import * as THREE from 'three';
import { houseBox } from './raumkamera.js';
import { mergeStatic, snowSheet, softSnow, snowBox, snowRoll } from './geom.js';
import { buildVillager } from './characters.js';

const N8 = 8, HALF = Math.PI / N8;                // Achteck: Seite k hat ihre Mitte bei Winkel k·45° (Seite 0 = Tür, +z)
const RV = 3.2, AP = RV * Math.cos(HALF);         // Eckradius und Abstand der Wandmitte (Balkenachse)
const WALL_H = 1.6, LOG_R = 0.1, LOG_STEP = 0.19; // Wandhöhe (Traufe) über der Bodenmitte, Balken
const APEX = 5.4, OH = 0.32;                      // Dachspitze, Dachüberstand (waagerecht)
const SLOPE = (APEX - WALL_H) / AP;               // Dachneigung (Höhe je Meter nach innen)
const DOOR_W = 0.55, DOOR_H = 1.86;               // halbe Türbreite, Türhöhe (Giebel darüber; die Kamera auf 1,65 m stößt nicht an)
const DORM = 0.82, DORM_K = 0.7;                  // Türgiebel: halbe Breite, Dachneigung quer
const RING = 3.0, RING_R = 0.75, RING_GAP = 0.34; // Kollisionsring: Kreise auf Radius RING, innen frei bis 2,25 m; Lücke an der Tür
const INSIDE = 2.3;
const HOST = { x: 1.15, z: -1.2 };
const BENCH_SIDES = [2, 4, 5, 6];                 // Bänke an diesen Wandseiten (Tür = 0, Fenster an 2 und 6)
const WINDOW_SIDES = [2, 6];
const GREET = 'Buorre beaivi! Willkommen in meiner Kota. Setz dich ans Feuer – magst du einen Kaffee? ☕';
const TALK = ['„Buorre beaivi“ heißt „Guten Tag“ auf Nordsamisch. 👋', 'Im Winter ziehen die Rentiere übers Fjell – und wir mit ihnen. 🦌',
  'Mein Hut hat vier Zipfel – einen für jeden Wind. 🌬️', 'Pfeif bloß nicht, wenn das Nordlicht tanzt – sonst kommt es näher! 🌌',
  'Hörst du das Feuer knistern? Die Bänke sind für Gäste da. 🔥', 'Acht Wände, ein Feuer in der Mitte, oben zieht der Rauch ab – so baut man eine Kota. 🛖',
  'Unten in der Senke ist es windstill. Hörst du den Zug übers Viadukt rattern? 🚂'];
const COFFEE = ['Bitte schön – Kaffee frisch aus dem Kessel, direkt über dem Feuer gekocht. ☕', 'Probier ihn mit einem Stück Kaffeekäse – so trinken wir ihn im Norden. 🧀',
  'Noch eine Tasse? Am Feuer wird jede Geschichte ein bisschen länger. 🔥', 'Giitu – danke, dass du vorbeischaust! Komm wieder, wenn es draußen stürmt. ❄️'];
const pick = (a) => a[(Math.random() * a.length) | 0];
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const hot = (hex, k = 1.7) => new THREE.Color(hex).multiplyScalar(k);
const roofY = (r) => WALL_H + (AP - r) * SLOPE;     // Dachfläche über dem Abstand r von der Mitte (senkrecht zur Wandseite gemessen)

// Weg durch Stützpunkte (Catmull-Rom), im Format von ways.js/curveWay: { a, b, len, at(d), pts }
export function kotaWay(points) {
  const P = points.map((p) => new THREE.Vector3(p.x, 0, p.z)), curve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
  const raw = curve.getSpacedPoints(Math.max(20, Math.ceil(curve.getLength() / 0.5))).map((v) => ({ x: v.x, z: v.z }));
  const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
  const len = acc[acc.length - 1];
  const at = (d) => {
    d = Math.max(0, Math.min(len, d)); let i = 1; while (i < acc.length - 1 && acc[i] < d) i++;
    const p = raw[i - 1], q = raw[i], l = acc[i] - acc[i - 1] || 1, k = (d - acc[i - 1]) / l, tx = (q.x - p.x) / l, tz = (q.z - p.z) / l;
    return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, tx, tz, nx: -tz, nz: tx };
  };
  return { a: points[0], b: points[points.length - 1], len, at, pts: raw.filter((_, i) => i % 3 === 0 || i === raw.length - 1).map((p) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })) };
}

function flameTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 66, 2, 32, 62, 30); gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.45, 'rgba(255,150,40,0.75)'); gr.addColorStop(1, 'rgba(255,70,10,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(46, 34, 62, 48, 60, 66); g.bezierCurveTo(58, 86, 44, 95, 32, 95); g.bezierCurveTo(20, 95, 6, 86, 4, 66); g.bezierCurveTo(2, 48, 18, 34, 32, 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Schindeln mit Schnee: oben (Spitze) dicht verschneit, unten am Rand schauen die Schindeln heraus. v = 0 Traufe, v = 1 Spitze
function roofTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  let s = 97; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = '#4a3a2e'; g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) for (let x = (row % 2) * -9 - rnd() * 6; x < 256; x += 15 + rnd() * 6) {
    const v = rnd() * 70, y = row * 16; g.fillStyle = `rgb(${84 + v},${62 + v * 0.8},${48 + v * 0.55})`; g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + 14, y); g.lineTo(x + 14, y + 9); g.quadraticCurveTo(x + 7.5, y + 19, x + 1, y + 9); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(24,15,10,.75)'; g.lineWidth = 1.6; g.stroke();
    g.fillStyle = 'rgba(255,230,200,.16)'; g.fillRect(x + 4, y + 2, 2, 9);   // Maserung
  }
  // Schnee: geschlossene Decke mit welligem unteren Rand (weich auslaufend), unten nur eine dünne Kante an der Traufe
  const edge = (x) => 168 + 16 * Math.sin(x * 0.05 + 0.6) + 7 * Math.sin(x * 0.17 + 2);
  const sn = g.createLinearGradient(0, 120, 0, 190); sn.addColorStop(0, '#eef3ff'); sn.addColorStop(1, '#dfe7fa');
  g.fillStyle = sn; g.beginPath(); g.moveTo(0, 0); g.lineTo(256, 0); for (let x = 256; x >= 0; x -= 4) g.lineTo(x, edge(x)); g.closePath(); g.fill();
  g.fillStyle = 'rgba(238,243,255,.55)'; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= 256; x += 4) g.lineTo(x, edge(x) + 6 + 4 * Math.sin(x * 0.3)); g.lineTo(256, 0); g.closePath(); g.fill();
  for (let i = 0; i < 150; i++) { const x = rnd() * 256, k = rnd() * rnd(); g.fillStyle = `rgba(236,242,255,${0.5 + rnd() * 0.45})`; g.beginPath(); g.ellipse(x, edge(x) + 6 + k * 62, 2 + rnd() * 7 * (1 - k), 1.2 + rnd() * 3, 0, 0, 7); g.fill(); }   // liegengebliebene Flocken, nach unten dünner
  for (let x = 0; x < 256; x += 3) { g.fillStyle = '#e8eefc'; g.fillRect(x, 244 - rnd() * 5, 3, 17); }   // Schneekante an der Traufe, gezackt
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Bretter für die Tür und den Giebel
function plankTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#7a5434'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#835a37' : '#6f4a2c'; g.fillRect(i * 21.3 + 1, 0, 19.5, 128); g.fillStyle = 'rgba(40,24,12,.7)'; g.fillRect(i * 21.3, 0, 1.6, 128); }
  g.fillStyle = 'rgba(40,24,12,.25)'; for (let i = 0; i < 40; i++) g.fillRect((i * 37) % 128, (i * 53) % 128, 1, 10 + (i % 5) * 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createKota({ scene, site, things, playerBlockers, figBlockers, player, say, hearts, puff, audio, glowTex, softTex, ground, onThing, focus }) {
  const X = site.x, Z = site.z, Y = site.y, ROT = site.rot, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const W = (lx, lz) => ({ x: X + lx * cR + lz * sR, z: Z - lx * sR + lz * cR });          // Hütte -> Welt
  const L = (x, z) => { const dx = x - X, dz = z - Z; return { lx: dx * cR - dz * sR, lz: dx * sR + dz * cR }; };   // Welt -> Hütte
  const gy = (lx, lz) => { const w = W(lx, lz); return ground(w.x, w.z) - Y; };              // Bodenhöhe in der Hütte
  const root = new THREE.Group(); root.position.set(X, Y, Z); root.rotation.y = ROT; scene.add(root);
  const shell = new THREE.Group(), inner = new THREE.Group(); root.add(shell, inner);
  const put = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const stick = (parent, a, b, r, mat, seg = 6) => {   // Rundholz zwischen zwei Punkten
    const d = new THREE.Vector3().subVectors(b, a), m = put(parent, new THREE.CylinderGeometry(r, r * 1.05, d.length(), seg), mat);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  };
  const drape = (geo, lx, lz, ry, lift) => {   // Fläche (x/z in Hüttenkoordinaten) auf den Boden legen
    geo.rotateX(-Math.PI / 2); geo.rotateY(ry); geo.translate(lx, 0, lz);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, gy(p.getX(i), p.getZ(i)) + lift);
    geo.computeVertexNormals(); return geo;
  };
  // Wandseite k: Mitte bei Winkel k·45°; s = quer (nach rechts, von außen gesehen links), r = Abstand von der Mitte
  const side = (k) => { const a = k * 2 * HALF, n = { x: Math.sin(a), z: Math.cos(a) }, t = { x: Math.cos(a), z: -Math.sin(a) };
    return { a, n, t, p: (s, r, y = 0) => new THREE.Vector3(n.x * r + t.x * s, y, n.z * r + t.z * s) }; };
  const halfAt = (r) => r * Math.tan(HALF);   // halbe Seitenlänge auf Abstand r

  const logM = lam(0x7a5233, { emissive: 0x1a0c04 }), logEndM = lam(0xc49a6a, { emissive: 0x1a0c04 }), darkM = lam(0x4a3020), stoneM = lam(0x6f7486), snowM = softSnow(lam(0xf2f6ff));
  const plank = plankTex(), plankM = lam(0xffffff, { map: plank, emissive: 0x120804 }), ironM = lam(0x26262b), poleM = lam(0x6b4a2e);
  const glassM = new THREE.MeshBasicMaterial({ color: hot(0xffb565, 1.45), side: THREE.DoubleSide });

  // ---- Wände: liegende Balken je Seite, an den Ecken etwas überstehend; Löcher für Tür und Fenster ----
  const doorG = Math.max(0, gy(0, AP)), doorTop = doorG + DOOR_H, ridge = doorTop + 0.5;   // Tür: Schwelle, Sturz, First des Türgiebels
  // Türgiebel-Dach: Traufe bei s = ±notchFront auf Höhe notchY; dort und am First (rRidge) trifft es die große Dachfläche (die dort ausgespart ist)
  const notchFront = DORM + 0.12, notchY = ridge - notchFront * DORM_K, rNotch = AP - (notchY - WALL_H) / SLOPE, rRidge = AP - (ridge + 0.04 - WALL_H) / SLOPE;
  const holes = (k) => (k === 0 ? [{ s0: -DOOR_W - 0.06, s1: DOOR_W + 0.06, y0: -9, y1: 99 }] : WINDOW_SIDES.includes(k) ? [{ s0: -0.3, s1: 0.3, y0: 0.82, y1: 1.32 }] : []);
  for (let k = 0; k < N8; k++) {
    const S = side(k), hw = halfAt(AP) + 0.16;
    let lo = 0; for (let i = 0; i <= 6; i++) { const q = S.p(-hw + hw * 2 * i / 6, AP); lo = Math.min(lo, gy(q.x, q.z)); }
    for (let y = lo - 0.08 + (k % 2) * LOG_STEP * 0.5, n = 0; y < WALL_H - 0.02; y += LOG_STEP, n++) {
      // Balkenstück ohne die Löcher
      let segs = [[-hw, hw]];
      for (const h of holes(k)) if (y + LOG_R > h.y0 && y - LOG_R < h.y1) segs = segs.flatMap(([a, b]) => [[a, Math.min(b, h.s0)], [Math.max(a, h.s1), b]]).filter(([a, b]) => b - a > 0.08);
      for (const [a, b] of segs) stick(shell, S.p(a, AP, y), S.p(b, AP, y), LOG_R * (0.94 + 0.06 * ((n * 7 + k) % 3)), logM, 7);
      // helles Hirnholz an beiden Balkenenden (an den Ecken)
      for (const s of [-1, 1]) { const e = put(shell, new THREE.CircleGeometry(LOG_R * 0.85, 8), logEndM), q = S.p(s * (hw + 0.003), AP, y); e.position.copy(q); e.rotation.y = Math.atan2(s * S.t.x, s * S.t.z); }
    }
    // Schwelle aus Feldsteinen unter der Wand (nur außen sichtbar, wo der Boden abfällt)
    for (let i = 0; i < 4; i++) { const q = S.p(-hw * 0.75 + hw * 1.5 * i / 3, AP + 0.24); if (k === 0 && Math.abs(-hw * 0.75 + hw * 1.5 * i / 3) < DOOR_W + 0.2) continue; const st = put(shell, new THREE.SphereGeometry(0.2 + (i % 2) * 0.05, 7, 5), stoneM, q.x, gy(q.x, q.z) + 0.02, q.z); st.scale.y = 0.5; }
  }
  // Fenster: Rahmen, Sprossenkreuz, warm leuchtende Scheibe (von beiden Seiten)
  for (const k of WINDOW_SIDES) {
    const S = side(k), c = S.p(0, AP, 1.07), g = new THREE.Group(); g.position.copy(c); g.rotation.y = S.a; shell.add(g);
    put(g, new THREE.PlaneGeometry(0.6, 0.5), glassM);
    for (const [x, y, w, h] of [[0, 0.27, 0.72, 0.07], [0, -0.27, 0.76, 0.08], [-0.33, 0, 0.07, 0.6], [0.33, 0, 0.07, 0.6], [0, 0, 0.035, 0.5], [0, 0, 0.6, 0.035]]) put(g, new THREE.BoxGeometry(w, h, LOG_R * 2 + 0.04), darkM, x, y, 0);
    put(g, snowBox(0.8, 0.05, 0.3), snowM, 0, -0.3, 0.12);   // Schnee auf dem Fensterbrett
  }
  // Tür: Pfosten, Sturz, Giebelbrett darüber; Türblatt aus Brettern weit nach außen geöffnet
  {
    const S = side(0);
    for (const s of [-1, 1]) put(shell, new THREE.BoxGeometry(0.3, doorTop - doorG + 0.6, 0.26), darkM, s * (DOOR_W + 0.15), (doorG - 0.5 + doorTop + 0.1) / 2, AP);
    put(shell, new THREE.BoxGeometry(DOOR_W * 2 + 0.6, 0.14, 0.28), darkM, 0, doorTop + 0.07, AP);
    const gs = new THREE.Shape(); gs.moveTo(-DORM, doorTop); gs.lineTo(DORM, doorTop); gs.lineTo(DORM, ridge - DORM * DORM_K); gs.lineTo(0, ridge); gs.lineTo(-DORM, ridge - DORM * DORM_K); gs.closePath();
    const gg = new THREE.ShapeGeometry(gs); { const uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.8 + 0.5, uv.getY(i) * 0.8); }
    put(shell, gg, lam(0xffffff, { map: plank, emissive: 0x120804, side: THREE.DoubleSide }), 0, 0, AP + 0.02);
    // Wangen des Türgiebels (zwischen Wandkrone und Giebeldach) und Türgiebeldach
    const backS = AP - (ridge - DORM * DORM_K - WALL_H) / SLOPE, front = AP + OH + 0.06;
    for (const s of [-1, 1]) {
      const cheek = new THREE.BufferGeometry(), y0 = WALL_H - 0.02, y1 = ridge - DORM * DORM_K;
      cheek.setAttribute('position', new THREE.Float32BufferAttribute([s * DORM, y0, AP + 0.1, s * DORM, y1, AP + 0.1, s * DORM, y1, backS, s * DORM, y0, backS], 3)); cheek.setIndex([0, 1, 2, 0, 2, 3]); cheek.computeVertexNormals();
      put(shell, cheek, lam(0x6f4a2c, { side: THREE.DoubleSide }));
      const roof = new THREE.BufferGeometry(), e = s * notchFront, ey = notchY;
      roof.setAttribute('position', new THREE.Float32BufferAttribute([0, ridge + 0.04, front, e, ey, front, e, ey, rNotch, 0, ridge + 0.04, rRidge], 3));
      roof.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 0.5 + s * 0.3, 0.62, 0.5 + s * 0.3, 0.62, 0.5, 1], 2));
      roof.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); roof.computeVertexNormals();
      if (roof.attributes.normal.getY(0) < 0) { const ix = roof.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } roof.computeVertexNormals(); }   // Vorderseite nach oben
      put(shell, roof, lam(0xffffff, { map: roofTex() })); put(shell, roof.clone(), lam(0x6a4a30, { side: THREE.BackSide, emissive: 0x3a1a06 })).position.y = -0.03;
      const an = Math.atan2(ridge - ey, notchFront), sn = put(shell, snowBox(Math.hypot(ridge - ey, notchFront) - 0.04, 0.08, front - rNotch + 0.04), snowM, e / 2, (ridge + 0.04 + ey) / 2 + 0.05, (front + rNotch) / 2); sn.rotation.z = -s * an;   // Schneedecke statt flacher Dreiecke
    }
    put(shell, snowRoll(front - rRidge, [0.1, 0.13, 0.11, 0.14, 0.1]), snowM, 0, ridge + 0.1, (front + rRidge) / 2).rotation.y = Math.PI / 2;
    // Türblatt (nach außen aufgeschlagen, hängt am rechten Pfosten)
    const leaf = new THREE.Group(); leaf.position.copy(S.p(DOOR_W + 0.02, AP + 0.16, doorG + 0.04)); leaf.rotation.y = 2.35; shell.add(leaf);
    put(leaf, new THREE.BoxGeometry(DOOR_W * 2 - 0.04, DOOR_H - 0.08, 0.05), plankM, -(DOOR_W - 0.02), (DOOR_H - 0.08) / 2, 0);
    for (const y of [0.35, DOOR_H - 0.45]) put(leaf, new THREE.BoxGeometry(DOOR_W * 2 - 0.12, 0.1, 0.03), darkM, -(DOOR_W - 0.02), y, 0.04);
    put(leaf, new THREE.TorusGeometry(0.06, 0.012, 5, 10), ironM, -(DOOR_W * 2 - 0.2), 1.0, 0.07);
  }
  // ---- Dach: acht steile Schindelflächen mit Schnee; über der Tür ausgespart (dort sitzt der Türgiebel) ----
  {
    const rt = roofTex(), outM = lam(0xffffff, { map: rt }), inM = lam(0x6a4a30, { side: THREE.BackSide, emissive: 0x3a1a06 }), rMax = AP + OH;
    for (let k = 0; k < N8; k++) {
      const S = side(k), sh = new THREE.Shape(), hw = halfAt(rMax);
      // 2D: x = s (quer), y = r (Abstand von der Mitte)
      sh.moveTo(-hw, rMax);
      if (k === 0) { sh.lineTo(-notchFront, rMax); sh.lineTo(-notchFront, rNotch); sh.lineTo(0, rRidge); sh.lineTo(notchFront, rNotch); sh.lineTo(notchFront, rMax); }
      sh.lineTo(hw, rMax); sh.lineTo(0, 0); sh.closePath();
      const g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const s = p.getX(i), r = p.getY(i), q = S.p(s, r, roofY(r) + 0.02);
        uv.setXY(i, s / (2 * halfAt(rMax)) + 0.5, 1 - r / rMax); p.setXYZ(i, q.x, q.y, q.z);
      }
      // Wicklung: Vorderseite zeigt nach außen-oben
      const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      g.computeVertexNormals();
      if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.computeVertexNormals(); }
      put(shell, g, outM); put(shell, g.clone(), inM).position.y = -0.04;
      // Gratbalken auf der Kante zur nächsten Seite, darunter innen ein Sparren
      const a = (k + 0.5) * 2 * HALF, er = rMax / Math.cos(HALF), ir = (AP - 0.15) / Math.cos(HALF);
      stick(shell, new THREE.Vector3(Math.sin(a) * er, roofY(rMax) + 0.06, Math.cos(a) * er), new THREE.Vector3(0, APEX + 0.05, 0), 0.05, darkM, 5);
      stick(shell, new THREE.Vector3(Math.sin(a) * ir, roofY(AP - 0.15) - 0.12, Math.cos(a) * ir), new THREE.Vector3(0, APEX - 0.25, 0), 0.07, logM, 6);
      // Schneewulst an der Traufe
      if (k !== 0) { const l = put(shell, snowRoll(hw * 2 + 0.06, [0.12, 0.17 + (k % 3) * 0.02, 0.13, 0.19 - (k % 2) * 0.03, 0.15, 0.12]), snowM); l.position.copy(S.p(0, rMax - 0.03, roofY(rMax) + 0.05)); l.rotation.y = S.a; }
    }
    // Schneedecke: ein Stück rund um die Spitze, an den Graten weich gerundet, unten wellig auslaufend; über der Tür endet sie am Türgiebel
    { const near = (a) => { const q = Math.round(a / (2 * HALF)) * 2 * HALF; return Math.cos(a - q); }, open = Math.atan2(notchFront, rNotch) + 0.12;
      const hem = (a) => { const r = rMax * (0.7 + 0.055 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 7 + 2) + 0.025 * Math.sin(a * 13)), t = Math.min(1, Math.max(0, (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - open) / 0.22)); return r + (Math.min(r, rRidge - 0.04) - r) * (1 - t * t * (3 - 2 * t)); };
      put(shell, snowSheet(96, 26, (u, v) => 0.12 + 0.03 * Math.sin(u * 37.7 + v * 5) + 0.025 * Math.sin(u * 62.8 - v * 9), (u, v, h) => { const a = u * Math.PI * 2, r = 0.12 + (hem(a) - 0.12) * v, c = near(a), q = r / (c + (1 - c) * 0.15) + h * 0.8; return [Math.sin(a) * q, roofY(r) + 0.03 + h * 0.5 + (1 - c) * r * 0.5, Math.cos(a) * q]; }, { closed: true }), snowM); }
    // Rauchrohr an der Spitze mit Hut
    put(shell, new THREE.CylinderGeometry(0.17, 0.2, 1.0, 10), ironM, 0, APEX + 0.25, 0);
    put(shell, new THREE.ConeGeometry(0.3, 0.2, 10), ironM, 0, APEX + 0.95, 0);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; put(shell, new THREE.BoxGeometry(0.02, 0.18, 0.02), ironM, Math.cos(a) * 0.17, APEX + 0.8, Math.sin(a) * 0.17); }
    put(shell, new THREE.CylinderGeometry(0.33, 0.33, 0.06, 10), snowM, 0, APEX + 1.06, 0).scale.set(1, 1, 1);
    put(shell, new THREE.SphereGeometry(0.36, 10, 6), snowM, 0, APEX - 0.05, 0).scale.y = 0.35;   // Schneekappe um das Rohr
  }
  // ---- Innen: Reisigboden, Felle, Feuerstelle mit Dreibein und Kessel, Bänke mit Rentierfellen, Holzstapel ----
  { const fl = new THREE.CircleGeometry(RV - 0.1, 8, HALF); put(inner, drape(fl, 0, 0, 0, 0.03), lam(0x5f5236, { emissive: 0x140a02 })); }
  const tang = (p) => Math.atan2(p.x, p.z);
  const fireY = gy(0, 0);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, s = put(inner, new THREE.SphereGeometry(0.13 + (i % 3) * 0.025, 7, 5), stoneM, Math.cos(a) * 0.55, fireY + 0.07, Math.sin(a) * 0.55); s.scale.y = 0.7; }
  const logM2 = lam(0x5a3a22);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.4; stick(inner, new THREE.Vector3(Math.cos(a) * 0.42, fireY + 0.04, Math.sin(a) * 0.42), new THREE.Vector3(Math.cos(a) * 0.05, fireY + 0.22, Math.sin(a) * 0.05), 0.05, logM2); }
  const emberM = new THREE.MeshBasicMaterial({ color: hot(0xff6a20, 1.6) });
  for (let i = 0; i < 8; i++) { const a = i * 2.4; put(inner, new THREE.SphereGeometry(0.05 + (i % 2) * 0.02, 6, 4), emberM, Math.cos(a) * 0.17 * (i % 3), fireY + 0.06, Math.sin(a) * 0.17 * (i % 3)).scale.y = 0.5; }
  // Dreibein mit Kessel am Haken
  const apex = new THREE.Vector3(0, fireY + 1.45, 0);
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.3, x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72; stick(inner, new THREE.Vector3(x, gy(x, z), z), apex.clone().add(new THREE.Vector3(-Math.cos(a) * 0.08, 0.1, -Math.sin(a) * 0.08)), 0.025, poleM); }
  stick(inner, apex, new THREE.Vector3(0, fireY + 0.98, 0), 0.008, ironM);
  const KY = fireY + 0.74;
  put(inner, new THREE.SphereGeometry(0.17, 14, 10), ironM, 0, KY, 0).scale.set(1, 0.82, 1);
  put(inner, new THREE.CylinderGeometry(0.08, 0.1, 0.05, 12), ironM, 0, KY + 0.15, 0);
  { const sp = put(inner, new THREE.ConeGeometry(0.035, 0.2, 8), ironM, 0.19, KY + 0.06, 0); sp.rotation.z = -1.0; }
  { const h = put(inner, new THREE.TorusGeometry(0.16, 0.01, 5, 14, Math.PI), ironM, 0, KY + 0.08, 0); h.rotation.y = Math.PI / 2; }
  // Bänke an den Wänden, je mit einem Rentierfell
  const furs = [0xe4dccb, 0x8a6a4a, 0xb8a58a, 0x6e5a48], benchPts = [];
  BENCH_SIDES.forEach((k, i) => {
    const S = side(k), r = AP - 0.42, b = new THREE.Group(), c = S.p(0, r); b.position.set(c.x, gy(c.x, c.z), c.z); b.rotation.y = S.a; inner.add(b);
    const len = halfAt(r) * 2 - 0.3;
    put(b, new THREE.BoxGeometry(len, 0.06, 0.44), plankM, 0, 0.42, 0);
    for (const s of [-1, 1]) put(b, new THREE.BoxGeometry(0.12, 0.42, 0.36), logM2, s * (len / 2 - 0.2), 0.21, 0);
    const fur = new THREE.BoxGeometry(len * 0.62, 0.05, 0.5, 6, 1, 3), fp = fur.attributes.position;
    for (let v = 0; v < fp.count; v++) { const x = fp.getX(v), z = fp.getZ(v); fp.setY(v, fp.getY(v) + (Math.abs(z) > 0.2 ? -0.05 : 0) + 0.015 * Math.sin(x * 9 + i)); fp.setX(v, x * (1 + 0.08 * Math.sin(z * 11 + i))); }
    fur.computeVertexNormals(); put(b, fur, lam(furs[i % furs.length]), (i % 2 ? 0.12 : -0.12), 0.47, 0.02);
    for (const s of [-0.42, 0.42]) benchPts.push(S.p(s, r));
  });
  // Felle auf dem Boden und ein Holzstapel an Seite 1
  [[0.0, -1.45, 0.3, 0xe6ded0], [-1.45, 0.4, 1.3, 0x7a6450], [1.5, 0.55, -1.0, 0xcab89c]].forEach(([x, z, ry, c], i) => {
    const g = new THREE.CircleGeometry(0.5, 16), p = g.attributes.position;
    for (let v = 1; v < p.count; v++) { const k = 1 + 0.12 * Math.sin(v * 2.1 + i) + (v % 4 === 0 ? 0.1 : 0); p.setXY(v, p.getX(v) * k * 1.4, p.getY(v) * k * 0.8); }
    put(inner, drape(g, x, z, ry, 0.06 + i * 0.004), lam(c));
  });
  { const S = side(1), c = S.p(0, AP - 0.4), w = new THREE.Group(); w.position.set(c.x, gy(c.x, c.z), c.z); w.rotation.y = S.a; inner.add(w);
    [[-0.12, 0.08], [0.12, 0.08], [0.36, 0.08], [0, 0.22], [0.24, 0.22], [0.12, 0.36]].forEach(([x, y], i) => { const l = put(w, new THREE.CylinderGeometry(0.08, 0.08, 0.55, 7), logM2, x - 0.12, y, (i % 2) * 0.03); l.rotation.x = Math.PI / 2; }); }
  mergeStatic(shell, true); mergeStatic(inner);

  // ---- Feuer, Schein, Fensterlicht, Dampf und Rauch (bewegt, bleiben einzeln) ----
  const fx = new THREE.Group(); root.add(fx);
  const ftex = flameTex(), flames = [];
  [[0, 0, 0.42, 0.7], [0.1, 0.06, 0.3, 0.5], [-0.09, -0.05, 0.28, 0.45]].forEach(([x, z, w, h], i) => {
    const t = new THREE.Group(); t.position.set(x, fireY + 0.06, z);
    for (const ry of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map: ftex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.rotation.y = ry; t.add(m); }
    t.userData.i = i; fx.add(t); flames.push(t);
  });
  const add = (o) => { fx.add(o); return o; };
  const sprite = (color, op, s, x, y, z) => { const sp = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }))); sp.scale.set(s, s, 1); sp.position.set(x, y, z); return sp; };
  const glow = sprite(0xff8a3a, 0.55, 2.6, 0, fireY + 0.5, 0);
  const haze = sprite(0xff9a50, 0.14, 4.6, 0, fireY + 1.7, 0); haze.scale.set(4.6, 3.4, 1);
  const flat = (s, op, x, y, z) => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa050, 0.8), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); return m; };
  const pool = flat(4.4, 0.5, 0, fireY + 0.09, 0);
  const doorPool = flat(2.6, 0.3, 0, gy(0, AP + 1.1) + 0.07, AP + 1.1);   // Lichtschein vor der Tür
  const winGlow = [];
  for (const k of WINDOW_SIDES) { const S = side(k), q = S.p(0, AP + 0.12, 1.07); winGlow.push(sprite(0xffb060, 0.32, 1.1, q.x, q.y, q.z)); const f = S.p(0, AP + 0.9), m = flat(1.8, 0.16, f.x, gy(f.x, f.z) + 0.07, f.z); m.renderOrder = -1.5; m.userData.onDrift = 'glow'; }
  const steam = [], smoke = [];
  for (let i = 0; i < 3; i++) { const s = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }))); s.userData.ph = i / 3; steam.push(s); }
  for (let i = 0; i < 6; i++) { const s = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe6f5, transparent: true, opacity: 0, depthWrite: false }))); s.userData.ph = i / 6; smoke.push(s); }

  // ---- Gastgeberin: Gákti in Blau mit Rot und Gelb, roter Vierwindhut ----
  const hw = W(HOST.x, HOST.z), g = buildVillager({ coat: 0x2448a8, hat: 0xc8202e, scarf: 0xf2c230, hair: 0x2e2018 });
  const hy = Y + gy(HOST.x, HOST.z); g.position.set(hw.x, hy, hw.z);
  const face = (lx, lz) => { const w = W(lx, lz); return Math.atan2(w.x - hw.x, w.z - hw.z); };
  const rest = face(-0.3, 1.4); g.rotation.y = rest; scene.add(g);
  const fig = { g, name: 'Máret', snowman: false, quotes: TALK, state: 'idle', hop: 0, wave: 0, idle: 0 };
  g.traverse((o) => { o.userData.fig = fig; });
  const P = g.userData.parts || {}, arm0 = { rx: P.armR?.rotation.x || 0, rz: P.armR?.rotation.z || 0, lx: P.armL?.rotation.x || 0 };
  let talkI = 0, cups = 0;
  const greet = () => { say(fig, TALK[talkI++ % TALK.length]); fig.wave = 1.2; focus?.(g, 'wave', { dur: 1.8 }); audio?.pop?.(); onThing?.('kota-talk', { n: talkI }); };
  const coffee = () => {
    say(fig, COFFEE[Math.min(cups, COFFEE.length - 1)]); cups++; audio?.pop?.();
    const k = W(0, 0); hearts?.(new THREE.Vector3(k.x, Y + KY + 0.3, k.z), 3); puff?.(new THREE.Vector3(k.x, Y + KY + 0.25, k.z), 4);
    onThing?.('kota-coffee', { cups });
  };
  fig.tap = (dist) => { if (dist < 6) greet(); else say(fig, pick(TALK)); };

  // ---- Dinge (Knopf + Aktion) und Kollision ----
  const kw = W(0, 0);
  things.push({ x: hw.x, z: hw.z, see: { x: hw.x, z: hw.z }, w: 0.45, r: 1.9, label: '👋 Máret begrüßen', action: greet });
  things.push({ x: kw.x, z: kw.z, see: { x: kw.x, z: kw.z }, w: 0.6, r: INSIDE, label: '☕ Kaffee aus dem Kessel', action: coffee });
  const ring = [], n = 44;
  for (let i = 0; i <= n; i++) { const a = RING_GAP + (Math.PI * 2 - 2 * RING_GAP) * i / n, w = W(Math.sin(a) * RING, Math.cos(a) * RING); ring.push({ x: w.x, z: w.z, r: RING_R }); }
  const solid = (p, r) => { const w = W(p.x, p.z); return { x: w.x, z: w.z, r }; };
  playerBlockers.push(...ring, solid({ x: 0, z: 0 }, 0.85), solid(HOST, 0.42), ...benchPts.map((p) => solid(p, 0.34)));
  figBlockers?.push({ x: X, z: Z, r: RV + 0.9 });   // Dorfbewohner laufen außen herum

  let inside = false, greeted = -1e9, near = true;
  const ctl = {
    place: { x: X, z: Z, y: Y, rot: ROT, r: RV + 0.4, door: W(0, AP + 0.9), host: { x: hw.x, z: hw.z } },
    pick: [g],
    get inside() { return inside; },
    camBox: () => houseBox({ id: 'kota', root, stamp: root.children.length, x: X, y: Y, z: Z, rot: ROT, r: [-3.3, 3.3, -0.3, 3.4, -3.3, 3.3], cut: [-1.9, 1.9, 0.15, 1.5, -1.9, 1.9], folk: [g] }),   // Kamera von hinten (raumkamera.js)
    inRoom: (x, y, z) => { const { lx, lz } = L(x, z), d = Math.hypot(lx, lz); return y < Y + 2.6 && (d < AP - 0.15 || (d > AP + 0.5 && L(player.x, player.z).lz > 1.4)); },
    tick(t, dt) {
      const { lx, lz } = L(player.x, player.z), d = Math.hypot(lx, lz);
      const nr = d < 55; if (nr !== near) { near = nr; fx.visible = nr; inner.visible = nr; }
      const was = inside; inside = d < INSIDE + 0.1;
      if (inside && !was && t - greeted > 25) { greeted = t; say(fig, GREET); fig.wave = 1.5; onThing?.('kota'); }
      if (!near) return;
      for (const f of flames) { const i = f.userData.i, k = 0.85 + 0.2 * Math.sin(t * (9 + i * 2.3) + i) + 0.08 * Math.sin(t * 23 + i * 4); f.scale.set(1 + 0.08 * Math.sin(t * 7 + i), k, 1); f.rotation.y = Math.sin(t * 0.7 + i) * 0.4; }
      const fl = 0.85 + 0.1 * Math.sin(t * 11) + 0.06 * Math.sin(t * 27);
      glow.material.opacity = 0.5 * fl; pool.material.opacity = 0.45 * fl; doorPool.material.opacity = 0.28 * fl; haze.material.opacity = 0.14 * fl;
      for (const s of winGlow) s.material.opacity = 0.3 * (0.9 + 0.1 * fl);
      for (const s of steam) { const ph = (t * 0.4 + s.userData.ph) % 1; s.position.set(0.24 + ph * 0.12, KY + 0.12 + ph * 0.45, Math.sin(t * 2 + ph * 6) * 0.03); s.scale.setScalar(0.06 + ph * 0.18); s.material.opacity = (1 - ph) * 0.4; }
      for (const s of smoke) { const ph = (t * 0.16 + s.userData.ph) % 1; s.position.set(ph * 0.7 + Math.sin(t + s.userData.ph * 9) * 0.1, APEX + 1.1 + ph * 3.0, ph * 0.3); const sc = 0.35 + ph * 1.3; s.scale.set(sc, sc, 1); s.material.opacity = (1 - ph) * Math.min(1, ph * 5) * 0.4; }
      // Gastgeberin: hüpft beim Sprechen, winkt, schaut Gäste in der Hütte an
      fig.hop = Math.max(0, fig.hop - dt * 2.2); fig.wave = Math.max(0, fig.wave - dt);
      g.position.y = hy + Math.sin(fig.hop * Math.PI) * 0.08;
      const look = d < 4.5 ? Math.atan2(player.x - hw.x, player.z - hw.z) : rest;
      let dy = Math.atan2(Math.sin(look - g.rotation.y), Math.cos(look - g.rotation.y)); dy = Math.max(-0.9, Math.min(0.9, dy));
      g.rotation.y += dy * Math.min(1, dt * 2.5);
      if (P.armR) { P.armR.rotation.x = fig.wave > 0 ? 0.55 : arm0.rx; P.armR.rotation.z = fig.wave > 0 ? 2.4 + Math.sin(t * 12) * 0.35 : arm0.rz; }
      if (P.armL) P.armL.rotation.x = arm0.lx + Math.sin(t * 1.3) * 0.05;
      if (P.head) P.head.rotation.z = Math.sin(t * 0.9) * 0.05;
    },
  };
  return ctl;
}
