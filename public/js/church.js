// Dorfkirche mit Glockenturm am Dorfrand: Kirchenschiff mit Schneedach und Apsis, Turm mit Rosette, offener Glockenstube (die Glocke ist zu sehen)
// und Spitzhelm mit Stern. Vorn am Turm hängt ein kleiner Puppentheater-Kasten: Antippen („🎭 Puppenspiel ansehen“) läutet die Glocke, die Klappe
// schwingt nach außen hoch und drei Puppen (Schäfer, Schaf, Engel) spielen rund 25 Sekunden eine kleine Weihnachtsgeschichte; danach Pause (COOL).
// Kein Innenraum. Der Zufallsstrom `rng` der Welt wird nie benutzt; Bäume und Felsen auf dem Bauplatz werden weggeräumt (env.clearArea).
// Ortskoordinaten: Ursprung Mitte Grundriss, +z = Turmseite zum Dorf, Turm vorn (z 1.7..4.3), Schiff dahinter, Apsis hinten.
import * as THREE from 'three';
import { mergeStatic } from './geom.js';

const SHOW = 25, COOL = 60;   // Dauer des Stücks und Pause danach (Sekunden)
const FACE = 4.3, BOX_Y0 = 2.35, BOX_Y1 = 3.95, BOX_D = 0.56, BOARD = 2.95;   // Turmfront, Theaterkasten unten/oben/Tiefe, Oberkante Spielleiste
// Stück: [ab Sekunde, bis Sekunde, wer spricht, Text]
const LINES = [
  [2.2, 7.2, 'shep', 'Schäfer: Was leuchtet da so hell am Himmel?'],
  [7.8, 12.6, 'angel', 'Engel: Fürchtet euch nicht! Ich bringe euch große Freude.'],
  [12.9, 17.2, 'sheep', 'Schäfchen: Mäh! Dürfen wir auch mit?'],
  [17.5, 22.4, 'angel', 'Engel: Folgt dem Stern – heute ist Weihnachten! ⭐'],
];
// Grundriss als Kreise [x, z, r] (Bauplatz, Kollision)
const FOOT = [[0, 3.0, 2.0], [0, 0.0, 2.7], [0, -2.8, 2.7], [0, -4.4, 1.6]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => { k = clamp(k, 0, 1); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

// ---------- Bauplatz: ebene Stelle knapp außerhalb des äußeren Ringwegs (r 29–52), Turm zur Dorfmitte, davor Platz zum Stehen ----------
// env: heightAt, pondSd, onPath(x, z, m), zonesFree(x, z, m), houses [{x, z}], shops [{x, z, r}], circles [{x, z, r}], things, lamps, lines [[{x, z}|[x, z]]], loop [[x, z]], trainPts, sledLane, skiFree(x, z)
export function planChurch(env) {
  const P = (p) => (Array.isArray(p) ? { x: p[0], z: p[1] } : p);
  const segOff = (x, z, l) => { let best = 1e9; for (let i = 1; i < l.length; i++) { const a = P(l[i - 1]), b = P(l[i]), dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)); } return best; };
  const laneHit = (x, z, m) => { const L = env.sledLane; if (!L) return false; const t = (x - L.x) * L.ux + (z - L.z) * L.uz, d = Math.abs((z - L.z) * L.ux - (x - L.x) * L.uz); return t > -10 && t < L.L + 4 && d < L.edge + m; };
  const things = env.things.filter((t) => t.r > 0 && t.x < 1e4);
  function solid(x, z, r) {   // ein Kreis des Grundrisses: nichts darf dort stehen oder vorbeiführen
    if (env.pondSd(x, z) < r + 2 || env.onPath(x, z, r + 0.6) || !env.zonesFree(x, z, r + 1) || laneHit(x, z, r + 1) || !env.skiFree(x, z)) return false;
    if (env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < r + 3.6) || env.shops.some((s) => Math.hypot(s.x - x, s.z - z) < r + s.r)) return false;
    if (env.circles.some((c) => Math.hypot(c.x - x, c.z - z) < r + c.r + 0.5) || things.some((t) => Math.hypot(t.x - x, t.z - z) < r + 2)) return false;
    if (env.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < r + 0.8) || env.trainPts.some((p) => Math.hypot(P(p).x - x, P(p).z - z) < r + 4)) return false;
    if (env.loop.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < r + 2.5) || env.lines.some((l) => segOff(x, z, l) < r + 1.2)) return false;
    return true;
  }
  function apron(x, z) {   // vor dem Turm stehen und zuschauen (Wege sind hier erlaubt)
    if (env.pondSd(x, z) < 0.8 || !env.zonesFree(x, z, 0.5) || !env.skiFree(x, z)) return false;
    if (env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 2.9) || env.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.4) || env.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 0.6)) return false;
    return !env.shops.some((s) => Math.hypot(s.x - x, s.z - z) < s.r - 1);
  }
  let best = null;
  for (let pass = 0; pass < 3 && !best; pass++) {   // erst streng eben, notfalls etwas holpriger (der Sockel reicht tief genug hinunter)
    const bumpy = [0.6, 1.0, 1.6][pass];
    for (let deg = 0; deg < 360; deg += 1.5) for (let r = 29; r <= 52; r += 0.5) {
      const a = deg * Math.PI / 180, x = Math.cos(a) * r, z = Math.sin(a) * r, s0 = Math.abs(r - 33) * 0.3;
      if (best && s0 >= best.s) continue;
      if (env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 8)) continue;   // schneller Vorabtest
      const rot = Math.atan2(-x, -z), c = Math.cos(rot), sn = Math.sin(rot), wx = (lx, lz) => ({ x: x + lx * c + lz * sn, z: z - lx * sn + lz * c });
      if (!FOOT.every(([lx, lz, rr]) => { const p = wx(lx, lz); return solid(p.x, p.z, rr); })) continue;
      if (![[0, 5.6], [0, 7.0], [0, 8.4], [-1.2, 6.5], [1.2, 6.5]].every(([lx, lz]) => { const p = wx(lx, lz); return apron(p.x, p.z); })) continue;
      let lo = 1e9, hi = -1e9;
      for (const [lx, lz, rr] of FOOT) for (let i = 0; i < 8; i++) { const p = wx(lx + Math.cos(i * 0.785) * rr, lz + Math.sin(i * 0.785) * rr), h = env.heightAt(p.x, p.z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (hi - lo > bumpy) continue;
      const s = s0 + (hi - lo) * 2; if (best && s >= best.s) continue;
      best = { s, x, z, r, deg, rot, y: lo, bumps: hi - lo, pass };
    }
  }
  return best;
}

export function createChurch({ scene, player, things, playerBlockers, figBlockers, audio, glowTex, heightAt, site, clearArea, onThing }) {
  const { x: CX, z: CZ, rot: ROT } = site, CY = site.y, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const wx = (lx, lz) => ({ x: CX + lx * cR + lz * sR, z: CZ - lx * sR + lz * cR });   // Ortskoordinaten -> Welt
  clearArea?.(CX, CZ, 5.6); { const p = wx(0, 6.5); clearArea?.(p.x, p.z, 2.2); }

  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const lit = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (parent, w, h, d, mat, x, y, z) => add(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const glow = (parent, color, opacity, sx, sy, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(sx, sy, 1); s.position.set(x, y, z); parent.add(s); return s; };
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

  const g = new THREE.Group(); g.position.set(CX, CY, CZ); g.rotation.y = ROT; scene.add(g);
  const wall = lam(0xe9e1cf), stone = lam(0x7a7f8e), dark = lam(0x5b606e), roof = lam(0x6b3a2e), wood = lam(0x4a2f1c), snow = lam(0xf6f9ff), gold = lam(0xd9a640, { emissive: 0x3a2a08 });
  const ice = lam(0xdcefff, { emissive: 0x24425c });

  // ---------- Sockel (reicht in den Hang hinein), Kirchenschiff, Apsis ----------
  box(g, 5.0, 1.6, 6.0, stone, 0, -0.55, -0.9); box(g, 3.0, 1.6, 3.0, stone, 0, -0.55, 3.0);
  const NZ0 = -3.5, NZ1 = 1.7, NL = NZ1 - NZ0, NM = (NZ0 + NZ1) / 2, HW = 2.3, WH = 4.2, RH = 2.3;   // Schiff: Länge, Mitte, halbe Breite, Wandhöhe, Dachhöhe
  box(g, HW * 2, WH, NL, wall, 0, WH / 2 + 0.25, NM);
  { add(g, new THREE.CylinderGeometry(1.55, 1.55, WH + 1.0, 14, 1, false, Math.PI / 2, Math.PI), wall, 0, (WH + 1.0) / 2 - 1.35, NZ0);   // halbrund nach hinten (-z), reicht mit in den Sockel
    add(g, new THREE.SphereGeometry(1.62, 14, 6, Math.PI, Math.PI, 0, Math.PI / 2), snow, 0, WH - 0.35, NZ0).scale.y = 0.55; }
  // Satteldach mit Schnee
  { const sh = new THREE.Shape(); sh.moveTo(-HW, 0); sh.lineTo(HW, 0); sh.lineTo(0, RH); sh.closePath(); add(g, new THREE.ExtrudeGeometry(sh, { depth: NL, bevelEnabled: false }), wall, 0, WH + 0.25, NZ0);
    const ang = Math.atan2(RH, HW), len = Math.hypot(HW, RH) + 0.45;
    for (const s of [-1, 1]) { const nx = s * Math.sin(ang), ny = Math.cos(ang), mx = s * HW / 2, my = WH + 0.25 + RH / 2;   // Dachfläche: Mitte der Schräge, nach außen versetzt
      box(g, len, 0.16, NL + 0.5, roof, mx + nx * 0.09, my + ny * 0.09, NM).rotation.z = -s * ang; box(g, len - 0.1, 0.16, NL + 0.4, snow, mx + nx * 0.24, my + ny * 0.24, NM).rotation.z = -s * ang; }
    box(g, 0.26, 0.22, NL + 0.4, snow, 0, WH + 0.25 + RH + 0.12, NM);
    for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { const h = 0.1 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 0.05, c = add(g, new THREE.ConeGeometry(0.03, h, 5), ice, s * (HW + 0.3), WH + 0.12 - h / 2, NZ0 - 0.2 + i * (NL + 0.4) / 19); c.rotation.x = Math.PI; } }
  // Spitzbogenfenster an den Seiten (leuchten warm), Strebepfeiler dazwischen
  const winTex = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#3a2a18'; c.fillRect(0, 0, w, h); c.beginPath(); c.moveTo(6, h - 4); c.lineTo(6, 40); c.quadraticCurveTo(6, 6, w / 2, 4); c.quadraticCurveTo(w - 6, 6, w - 6, 40); c.lineTo(w - 6, h - 4); c.closePath();
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(1, '#e88a3a'); c.fillStyle = gr; c.fill(); c.strokeStyle = '#3a2a18'; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h); c.moveTo(6, 70); c.lineTo(w - 6, 70); c.stroke(); });
  const winMat = new THREE.MeshBasicMaterial({ map: winTex });
  for (const s of [-1, 1]) for (const z of [-2.4, -0.6, 1.0]) { const m = add(g, new THREE.PlaneGeometry(0.7, 1.6), winMat, s * (HW + 0.01), 2.5, z); m.rotation.y = s * Math.PI / 2; box(g, 0.18, 0.08, 0.85, snow, s * (HW + 0.08), 1.66, z); }
  for (const s of [-1, 1]) for (const z of [-3.3, -1.5, 0.2]) box(g, 0.35, 3.4, 0.4, stone, s * (HW + 0.15), 1.9, z);

  // ---------- Turm: Schaft, Gesims, offene Glockenstube, Spitzhelm mit Stern ----------
  const TZ = 3.0, TH = 1.3, TB = 9.0;   // Turmmitte z, halbe Breite, Höhe des Schafts
  box(g, TH * 2, TB, TH * 2, wall, 0, TB / 2 + 0.25, TZ);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.22, TB, 0.22, stone, sx * TH, TB / 2 + 0.25, TZ + sz * TH);   // Eckquader
  box(g, TH * 2 + 0.3, 0.25, TH * 2 + 0.3, stone, 0, TB + 0.3, TZ); box(g, TH * 2 + 0.34, 0.08, TH * 2 + 0.34, snow, 0, TB + 0.46, TZ);
  const BY0 = TB + 0.42, BY1 = BY0 + 2.2;   // Glockenstube
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.48, BY1 - BY0, 0.48, wall, sx * (TH - 0.24), (BY0 + BY1) / 2, TZ + sz * (TH - 0.24));
  box(g, TH * 2 - 0.4, 0.06, TH * 2 - 0.4, dark, 0, BY0 + 0.05, TZ);   // Boden der Glockenstube
  for (const sz of [-1, 1]) box(g, TH * 2 - 0.9, 0.08, 0.12, wood, 0, BY0 + 0.55, TZ + sz * (TH - 0.24));   // Brüstung
  for (const sx of [-1, 1]) box(g, 0.12, 0.08, TH * 2 - 0.9, wood, sx * (TH - 0.24), BY0 + 0.55, TZ);
  box(g, TH * 2 + 0.3, 0.3, TH * 2 + 0.3, stone, 0, BY1 + 0.15, TZ); box(g, 0.14, 0.14, TH * 2 - 0.5, wood, 0, BY1 - 0.15, TZ);   // Deckel und Glockenbalken
  const SY = BY1 + 0.3, SH = 5.6;   // Spitzhelm
  { const sp = add(g, new THREE.ConeGeometry(1.95, SH, 4), roof, 0, SY + SH / 2, TZ); sp.rotation.y = Math.PI / 4;
    const sk = add(g, new THREE.CylinderGeometry(1.42, 2.0, 1.6, 4, 1, true), snow, 0, SY + 0.8, TZ); sk.rotation.y = Math.PI / 4;   // Schneekranz unten am Helm
    const tip = add(g, new THREE.ConeGeometry(0.42, 1.2, 4), snow, 0, SY + SH - 0.6, TZ); tip.rotation.y = Math.PI / 4; tip.scale.setScalar(1.04); }   // Schneekappe oben
  // Stern auf der Spitze (flach, beidseitig)
  { const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.17 : 0.42; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } st.closePath();
    box(g, 0.06, 0.5, 0.06, gold, 0, SY + SH + 0.15, TZ);
    const s = add(g, new THREE.ExtrudeGeometry(st, { depth: 0.08, bevelEnabled: false }), lit(0xffd75a, 1.15), 0, SY + SH + 0.62, TZ - 0.04); s.userData.dyn = true; }
  const starGlow = glow(g, 0xffd070, 0.55, 2.0, 2.0, 0, SY + SH + 0.62, TZ + 0.1);
  // Rosette über dem Theaterkasten
  const roseTex = canvasTex(256, 256, (c, w) => { const m = w / 2; c.fillStyle = '#3a2a18'; c.beginPath(); c.arc(m, m, m - 2, 0, 7); c.fill();
    const cols = ['#d8433a', '#3a6fd8', '#f2c24a', '#3fae6a', '#9a52c8', '#f08a3a'];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.fillStyle = cols[i % cols.length]; c.beginPath(); c.ellipse(m + Math.cos(a) * 70, m + Math.sin(a) * 70, 40, 20, a, 0, 7); c.fill(); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26; c.fillStyle = cols[(i + 2) % cols.length]; c.beginPath(); c.arc(m + Math.cos(a) * 30, m + Math.sin(a) * 30, 15, 0, 7); c.fill(); }
    c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(m, m, 16, 0, 7); c.fill(); c.strokeStyle = '#3a2a18'; c.lineWidth = 6; c.beginPath(); c.arc(m, m, m - 8, 0, 7); c.stroke(); });
  add(g, new THREE.CircleGeometry(0.72, 32), new THREE.MeshBasicMaterial({ map: roseTex }), 0, 7.0, FACE + 0.015);
  add(g, new THREE.TorusGeometry(0.76, 0.07, 6, 32), stone, 0, 7.0, FACE + 0.03);
  box(g, 1.7, 0.1, 0.2, snow, 0, 6.2, FACE + 0.08);
  // Portal mit Rundbogen, Stufen, Kranz und zwei Laternen
  { const dt = canvasTex(128, 192, (c, w, h) => { c.fillStyle = '#5a3a22'; c.fillRect(0, 0, w, h); c.fillStyle = '#6e4a2c'; c.beginPath(); c.moveTo(8, h); c.lineTo(8, 64); c.arc(w / 2, 64, w / 2 - 8, Math.PI, 0); c.lineTo(w - 8, h); c.fill(); c.strokeStyle = '#3a2414'; c.lineWidth = 4; for (let x = 24; x < w - 8; x += 20) { c.beginPath(); c.moveTo(x, h); c.lineTo(x, 40); c.stroke(); } c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 10); c.stroke(); c.fillStyle = '#d9a640'; c.fillRect(w / 2 - 14, 110, 8, 8); c.fillRect(w / 2 + 6, 110, 8, 8); });
    add(g, new THREE.PlaneGeometry(1.1, 1.9), new THREE.MeshLambertMaterial({ map: dt }), 0, 1.2, FACE + 0.015);
    add(g, new THREE.TorusGeometry(0.62, 0.09, 6, 16, Math.PI), stone, 0, 1.5, FACE + 0.05);
    for (const s of [-1, 1]) box(g, 0.18, 1.25, 0.16, stone, s * 0.62, 0.875, FACE + 0.05);
    box(g, 2.0, 0.12, 0.6, stone, 0, 0.19, FACE + 0.3); box(g, 2.4, 0.12, 0.6, stone, 0, 0.07, FACE + 0.6);
    const k = add(g, new THREE.TorusGeometry(0.2, 0.06, 8, 20), lam(0x1f6a40, { emissive: 0x0a2414 }), 0, 1.5, FACE + 0.05); k.scale.y = 1;
    box(g, 0.16, 0.09, 0.05, lam(0xd43a3f, { emissive: 0x3a0c0e }), 0, 1.31, FACE + 0.09);
    for (const s of [-1, 1]) { box(g, 0.05, 0.3, 0.05, wood, s * 1.0, 1.95, FACE + 0.15); box(g, 0.16, 0.24, 0.16, lit(0xffc66a, 1.3), s * 1.0, 1.72, FACE + 0.22); glow(g, 0xffb860, 0.4, 0.9, 0.9, s * 1.0, 1.72, FACE + 0.35); } }
  // Schneewehen am Sockel
  for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c) / 2.55, Math.abs(s) / 3.7), x = c * k, z = s * k - 0.9; if (z > 3.0 && Math.abs(x) < 1.4) continue;
    const m = add(g, new THREE.IcosahedronGeometry(0.3 + (i % 3) * 0.08, 1), snow, x, 0.22, z); m.scale.set(1, 0.5, 1); }

  // ---------- Puppentheater-Kasten vorn am Turm ----------
  const BW = 1.7, BH = BOX_Y1 - BOX_Y0, ZB = FACE + BOX_D;   // Breite, Höhe, Vorderkante
  const red = lam(0x8e1d2c), redDark = lam(0x5a1019);
  box(g, BW + 0.16, 0.1, BOX_D + 0.08, wood, 0, BOX_Y0 - 0.05, FACE + BOX_D / 2);   // Boden
  box(g, BW + 0.16, 0.12, BOX_D + 0.1, wood, 0, BOX_Y1 + 0.06, FACE + BOX_D / 2); box(g, BW + 0.2, 0.1, BOX_D + 0.14, snow, 0, BOX_Y1 + 0.16, FACE + BOX_D / 2);   // Deckel mit Schnee
  for (const s of [-1, 1]) { box(g, 0.08, BH, BOX_D, wood, s * (BW / 2 + 0.04), (BOX_Y0 + BOX_Y1) / 2, FACE + BOX_D / 2); box(g, 0.2, BH - 0.12, 0.06, red, s * (BW / 2 - 0.1), (BOX_Y0 + BOX_Y1) / 2 - 0.04, ZB - 0.05); }   // Seiten, Vorhangreste
  box(g, BW, 0.18, 0.06, red, 0, BOX_Y1 - 0.09, ZB - 0.05);   // Volant oben
  for (let i = 0; i < 9; i++) add(g, new THREE.SphereGeometry(0.03, 6, 5), gold, -BW / 2 + 0.1 + i * (BW - 0.2) / 8, BOX_Y1 - 0.2, ZB - 0.02);
  box(g, BW, BOARD - BOX_Y0, 0.06, redDark, 0, (BOX_Y0 + BOARD) / 2, ZB - 0.06);   // Spielleiste: dahinter tauchen die Puppen auf und ab
  box(g, BW + 0.04, 0.05, 0.1, gold, 0, BOARD, ZB - 0.06);
  const skyTex = canvasTex(256, 160, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d1a46'); gr.addColorStop(1, '#3a4f9a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { const x = (i * 97) % w, y = (i * 53) % (h * 0.7); c.globalAlpha = 0.4 + (i % 3) * 0.2; c.fillRect(x, y, 2, 2); } c.globalAlpha = 1;
    c.fillStyle = '#e9f1ff'; c.beginPath(); c.moveTo(0, h); c.quadraticCurveTo(w * 0.3, h * 0.62, w * 0.6, h * 0.8); c.quadraticCurveTo(w * 0.85, h * 0.68, w, h * 0.74); c.lineTo(w, h); c.fill();
    c.fillStyle = '#26365e'; for (const [x, s] of [[40, 22], [205, 28], [228, 18]]) { c.beginPath(); c.moveTo(x, h * 0.82 - s * 2); c.lineTo(x - s, h * 0.86); c.lineTo(x + s, h * 0.86); c.fill(); }
    c.fillStyle = '#5a3a22'; c.fillRect(120, 108, 38, 26); c.fillStyle = '#8e5a2c'; c.beginPath(); c.moveTo(114, 110); c.lineTo(139, 92); c.lineTo(164, 110); c.fill(); c.fillStyle = '#ffd27a'; c.fillRect(134, 118, 10, 16); });
  const stage = new THREE.Group(); stage.userData.dyn = true; g.add(stage);   // alles hinter der Klappe: nur sichtbar, solange sie offen ist
  add(stage, new THREE.PlaneGeometry(BW - 0.02, BH - 0.02), new THREE.MeshBasicMaterial({ map: skyTex, color: 0xcfcfcf }), 0, (BOX_Y0 + BOX_Y1) / 2, FACE + 0.012);
  stage.visible = false;
  // wandernder Stern im Bühnenhimmel
  const pStar = new THREE.Group(); stage.add(pStar);
  { const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.035 : 0.085; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } st.closePath();
    pStar.add(new THREE.Mesh(new THREE.ShapeGeometry(st), lit(0xffe27a, 1.1))); const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.025), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.6, depthWrite: false })); tail.position.set(-0.13, 0.01, -0.001); pStar.add(tail); }
  // Puppen: Rumpf (Kegel), Kopf, Arme an Schultergelenken; Grundlinie y = 0 an der Spielleiste
  function puppet(coat, skin, hat) {
    const p = new THREE.Group(), body = add(p, new THREE.ConeGeometry(0.13, 0.36, 10), lam(coat), 0, 0.12, 0);
    const head = new THREE.Group(); head.position.set(0, 0.35, 0); p.add(head); add(head, new THREE.SphereGeometry(0.075, 12, 9), lam(skin), 0, 0, 0);
    for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.011, 6, 5), lam(0x222222), s * 0.027, 0.01, 0.068);
    if (hat) add(head, new THREE.ConeGeometry(0.085, 0.1, 10), lam(hat), 0, 0.08, 0);
    const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.07, 0.26, 0); p.add(a); add(a, new THREE.BoxGeometry(0.035, 0.15, 0.035), lam(coat), 0, -0.07, 0); add(a, new THREE.SphereGeometry(0.022, 6, 5), lam(skin), 0, -0.15, 0); a.rotation.z = s * 0.35; return a; });
    stage.add(p); return { g: p, body, head, arms };
  }
  const shep = puppet(0x7a5230, 0xf0c8a0, 0x3a6e4a);
  { const staff = add(shep.arms[1], new THREE.CylinderGeometry(0.008, 0.008, 0.46, 5), lam(0x8a6236), 0.02, -0.06, 0.03); staff.rotation.z = -0.35; add(shep.head, new THREE.SphereGeometry(0.05, 8, 6), lam(0x8a7a6a), 0, -0.05, 0.04).scale.set(1, 0.8, 0.6); }
  const angel = puppet(0xf4f1ff, 0xf6d4b0, null);
  { add(angel.head, new THREE.SphereGeometry(0.078, 10, 6, 0, Math.PI * 2, 0, 1.3), lam(0xf2c24a), 0, 0.012, -0.005);
    add(angel.head, new THREE.TorusGeometry(0.06, 0.009, 6, 18), lit(0xffe27a, 1.1), 0, 0.11, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const w = add(angel.g, new THREE.BoxGeometry(0.16, 0.2, 0.012), lam(0xdfe8ff, { emissive: 0x20283a }), s * 0.1, 0.25, -0.06); w.rotation.set(0, s * 0.5, s * 0.4); } }
  const sheep = (() => {   // Schaf: Wolle (Kugeln), dunkler Kopf, Beinchen
    const p = new THREE.Group(), wool = lam(0xf4f1e8), face = lam(0x3a3030);
    for (const [x, y, r] of [[0, 0.13, 0.11], [-0.08, 0.14, 0.08], [0.08, 0.15, 0.08], [0, 0.21, 0.08]]) add(p, new THREE.IcosahedronGeometry(r, 1), wool, x, y, 0);
    const head = new THREE.Group(); head.position.set(0.13, 0.19, 0.02); p.add(head); add(head, new THREE.SphereGeometry(0.05, 10, 8), face, 0, 0, 0).scale.set(1.2, 0.9, 0.9);
    for (const s of [-1, 1]) { add(head, new THREE.SphereGeometry(0.008, 5, 4), lam(0xffffff), 0.04, 0.015, s * 0.03); const e = add(head, new THREE.BoxGeometry(0.05, 0.02, 0.025), face, -0.01, 0.02, s * 0.045); e.rotation.x = s * 0.6; }
    for (const [x, z] of [[-0.06, 0.03], [0.06, 0.03], [-0.06, -0.03], [0.06, -0.03]]) add(p, new THREE.CylinderGeometry(0.013, 0.013, 0.08, 5), face, x, 0.03, z);
    stage.add(p); return { g: p, head, arms: [] };
  })();
  const CAST = { shep: { ...shep, x: -0.5, z: 0.2 }, sheep: { ...sheep, x: -0.05, z: 0.26 }, angel: { ...angel, x: 0.48, z: 0.18 } };
  for (const c of Object.values(CAST)) { c.g.position.set(c.x, BOARD - 0.6, FACE + c.z); c.g.visible = false; }
  // Klappe: oben am Kasten angeschlagen, schwingt nach außen hoch
  const HZ = FACE + BOX_D / 2 + 0.36, HY = BOX_Y1 + 0.21, HL = HY - BOX_Y0 + 0.1;   // Scharnier an der Vorderkante des Deckels, Länge der Klappe
  const hatch = new THREE.Group(); hatch.position.set(0, HY, HZ); hatch.userData.dyn = true; g.add(hatch);
  const hatchTex = canvasTex(256, 240, (c, w, h) => { c.fillStyle = '#7a4a2a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5a3420'; c.lineWidth = 3; for (let y = 30; y < h; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = '#d9a640'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16); c.font = '96px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🎭', w / 2, h / 2 - 10); c.fillStyle = '#ffe9b0'; c.font = 'bold 30px Georgia, serif'; c.fillText('Puppenspiel', w / 2, h - 36); });
  const hatchFace = new THREE.MeshLambertMaterial({ map: hatchTex });
  box(hatch, BW + 0.24, HL, 0.06, [wood, wood, wood, wood, hatchFace, wood], 0, -HL / 2, 0.03);
  box(hatch, 0.1, 0.05, 0.05, gold, 0, -HL + 0.12, 0.08);   // Griff
  const stageGlow = glow(g, 0xffc070, 0, 2.6, 1.8, 0, (BOX_Y0 + BOX_Y1) / 2, ZB + 0.25);
  // Sprechblase über dem Kasten (immer zur Kamera)
  const bub = { cv: document.createElement('canvas'), text: null }; bub.cv.width = 640; bub.cv.height = 200;
  const bubTex = new THREE.CanvasTexture(bub.cv); bubTex.colorSpace = THREE.SRGBColorSpace;
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubTex, color: 0xe6e6e6, transparent: true, depthWrite: false })); bubble.scale.set(2.4, 0.75, 1); bubble.position.set(0, BOX_Y1 + 0.62, HZ + 0.45); bubble.renderOrder = 10; bubble.visible = false; g.add(bubble);
  function paintBubble(text) {
    if (bub.text === text) return; bub.text = text; const c = bub.cv.getContext('2d'), w = bub.cv.width, h = bub.cv.height; c.clearRect(0, 0, w, h);
    c.fillStyle = '#fffdf6'; c.strokeStyle = '#5a3a22'; c.lineWidth = 6; c.beginPath(); if (c.roundRect) c.roundRect(6, 6, w - 12, h - 40, 30); else c.rect(6, 6, w - 12, h - 40); c.moveTo(w / 2 - 22, h - 35); c.lineTo(w / 2, h - 6); c.lineTo(w / 2 + 22, h - 35); c.fill(); c.stroke();
    c.fillStyle = '#fffdf6'; c.fillRect(w / 2 - 19, h - 40, 38, 8);
    const words = text.split(' '), lines = []; let px = 40, cur = '';
    c.font = `bold ${px}px Georgia, serif`;
    for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (c.measureText(t).width > w - 60 && cur) { lines.push(cur); cur = wd; } else cur = t; } lines.push(cur);
    if (lines.length > 2) { px = 32; c.font = `bold ${px}px Georgia, serif`; }
    c.fillStyle = '#3a2414'; c.textAlign = 'center'; c.textBaseline = 'middle'; const top = (h - 34) / 2 - (lines.length - 1) * px * 0.6;
    lines.forEach((l, i) => c.fillText(l, w / 2, top + i * px * 1.2)); bubTex.needsUpdate = true;
  }
  // Glocke in der Glockenstube (schwingt beim Läuten)
  const bellPivot = new THREE.Group(); bellPivot.position.set(0, BY1 - 0.2, TZ); bellPivot.userData.dyn = true; g.add(bellPivot);
  { const pts = [[0.02, 0], [0.2, -0.05], [0.26, -0.25], [0.3, -0.55], [0.42, -0.85], [0.5, -0.95], [0.46, -0.98]].map(([r, y]) => new THREE.Vector2(r, y));
    const bronze = lam(0xc08a3a, { emissive: 0x2a1a06, side: THREE.DoubleSide }); add(bellPivot, new THREE.LatheGeometry(pts, 18), bronze, 0, 0, 0); add(bellPivot, new THREE.SphereGeometry(0.08, 8, 6), lam(0x5a4a3a), 0, -0.9, 0);
    add(bellPivot, new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), bronze, 0, 0.02, 0); }
  const bellGlow = glow(g, 0xffd080, 0.18, 2.0, 1.6, 0, BY1 - 0.7, TZ + 0.3);   // Laterne in der Glockenstube, damit man die Glocke nachts sieht
  mergeStatic(g); g.updateMatrixWorld(true);

  // ---------- Kollision, Knopf ----------
  // Kreise (für Dorfbewohner und spätere Bauplätze) liegen innerhalb der Mauern; die Mauern selbst sind Kästen (collide), damit man nicht durch Ecken schaut
  for (const [lx, lz, r] of [[0, 3.0, 1.75], [0, 0.2, 2.45], [0, -2.3, 2.45], [0, -4.0, 1.5]]) { const p = wx(lx, lz); playerBlockers.push({ x: p.x, z: p.z, r }); figBlockers?.push({ x: p.x, z: p.z, r: r + 0.6 }); }
  const M = 0.4, RECTS = [[-TH - M, TH + M, 1.6, FACE + M], [-HW - 0.2 - M, HW + 0.2 + M, NZ0 - M, 1.8], [-1.55 - M, 1.55 + M, NZ0 - 1.55 - M, NZ0]];   // [x0, x1, z0, z1] in Ortskoordinaten
  function collide() {
    if (!player) return;
    for (const [x0, x1, z0, z1] of RECTS) {
      const dx = player.x - CX, dz = player.z - CZ; let x = dx * cR - dz * sR, z = dx * sR + dz * cR;
      if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
      const m = Math.min(x - x0, x1 - x, z - z0, z1 - z);
      if (m === x - x0) x = x0; else if (m === x1 - x) x = x1; else if (m === z - z0) z = z0; else z = z1;
      player.x = CX + x * cR + z * sR; player.z = CZ - x * sR + z * cR;
    }
  }
  const stand = wx(0, FACE + 4.0), see = wx(0, FACE + 0.4);   // etwas Abstand: Bühne und Sprechblase passen zugleich ins Bild
  const S = { on: false, t: 0, next: 0, n: 0, msg: 0, bell: 0 };
  const thing = { x: stand.x, z: stand.z, see: { x: see.x, z: see.z }, w: 1.4, up: 1.25, r: 3.4, label: '🎭 Puppenspiel ansehen', action: () => start() };
  things.push(thing);

  function start() {
    const now = performance.now() / 1000;
    if (S.on) return;
    if (now < S.next) { S.msg = 3; paintBubble('Die Puppen machen Pause … noch ' + Math.ceil(S.next - now) + ' s ⏳'); bubble.visible = true; return; }
    S.on = true; S.t = 0; S.n++; S.bell = 4; S.msg = 0; stage.visible = true; bubble.visible = false; bub.text = null;
    for (const c of Object.values(CAST)) c.g.visible = true;
    audio?.churchBell?.(1); audio?.door?.();
    onThing?.('church-show', S.n);
  }
  function stop() {
    S.on = false; S.next = performance.now() / 1000 + COOL; stage.visible = false; bubble.visible = false; hatch.rotation.x = 0; stageGlow.material.opacity = 0;
    for (const c of Object.values(CAST)) c.g.visible = false;
  }
  // Puppe c: auftauchen (in) und abtauchen (out), dazu wippen
  function pose(c, t, tin, tout, bobF) {
    const up = ease(ramp(t, tin, tin + 0.9)) * (1 - ease(ramp(t, tout, tout + 0.9)));
    c.g.position.y = BOARD - 0.6 + up * 0.56 + Math.sin(t * bobF + c.x * 5) * 0.012 * up;
    return up;
  }
  function update(dt) {
    const t0 = performance.now() / 1000;
    if (S.bell > 0) { S.bell = Math.max(0, S.bell - dt); bellPivot.rotation.x = Math.sin((4 - S.bell) * 4.2) * 0.42 * (S.bell / 4); }
    if (S.msg > 0) { S.msg -= dt; if (S.msg <= 0 && !S.on) bubble.visible = false; }
    starGlow.material.opacity = 0.45 + Math.sin(t0 * 1.3) * 0.1;
    if (!S.on) return;
    const t = (S.t += dt);
    if (t >= SHOW) { stop(); return; }
    const open = ease(ramp(t, 0, 1.2)) * (1 - ease(ramp(t, SHOW - 1.3, SHOW - 0.1)));
    hatch.rotation.x = -2.85 * open;   // nach außen und hoch, bis sie fast senkrecht über dem Kasten steht stageGlow.material.opacity = 0.35 * open; bellGlow.material.opacity = 0.18 + 0.1 * open;
    // Stern zieht über den Bühnenhimmel
    const k = ramp(t, 2, 21); pStar.position.set(-BW / 2 + 0.12 + k * (BW - 0.24), BOX_Y1 - 0.3 - Math.sin(k * Math.PI) * 0.1, FACE + 0.03); pStar.rotation.z = Math.sin(t * 2) * 0.15; pStar.visible = k > 0 && k < 1;
    const line = LINES.find(([a, b]) => t >= a && t < b), who = line ? line[2] : null, cheer = ramp(t, 20, 20.6) * (1 - ramp(t, 22.2, 22.6));
    if (line) { paintBubble(line[3]); bubble.visible = true; } else if (S.msg <= 0) bubble.visible = false;
    // Schäfer: von Anfang an da, nickt beim Sprechen, schaut zum Stern
    pose(CAST.shep, t, 1.0, 22.6, 2.2);
    CAST.shep.head.rotation.x = who === 'shep' ? Math.sin(t * 9) * 0.22 : -0.25 * (t > 2.5 && t < 7 ? 1 : 0);
    CAST.shep.arms[0].rotation.z = -0.35 - (who === 'shep' ? 1.6 + Math.sin(t * 5) * 0.3 : 0) - cheer * 2.2;
    CAST.shep.arms[1].rotation.z = 0.35 + cheer * 2.2;
    // Schaf: hüpft beim Sprechen
    const su = pose(CAST.sheep, t, 3.4, 22.8, 3.0);
    CAST.sheep.g.position.y += (who === 'sheep' || cheer > 0 ? Math.abs(Math.sin(t * 7)) * 0.06 : 0) * su;
    CAST.sheep.head.rotation.z = who === 'sheep' ? Math.sin(t * 10) * 0.25 : Math.sin(t * 1.3) * 0.08;
    // Engel: taucht leuchtend auf, schwebt, Arme hoch beim Verkünden
    pose(CAST.angel, t, 6.6, 22.4, 1.6);
    CAST.angel.g.position.y += Math.sin(t * 2.4) * 0.025;
    const lift = who === 'angel' ? 1 : cheer;
    CAST.angel.arms[0].rotation.z = -0.35 - lift * (2.1 + Math.sin(t * 4) * 0.2); CAST.angel.arms[1].rotation.z = 0.35 + lift * (2.1 + Math.sin(t * 4 + 1) * 0.2);
    CAST.angel.head.rotation.x = who === 'angel' ? Math.sin(t * 6) * 0.12 : 0;
    // zum Schluss verbeugen sich alle
    const bow = ramp(t, 21.2, 21.7) * (1 - ramp(t, 22.1, 22.5));
    for (const c of Object.values(CAST)) c.g.rotation.x = bow * 0.5;
  }

  const place = { x: CX, z: CZ, y: CY, rot: ROT, front: { x: stand.x, z: stand.z }, tower: wx(0, TZ), h: SY + SH + 1 };
  return { place, thing, update, collide, get on() { return S.on; }, start, info: () => ({ on: S.on, t: S.t, n: S.n, wait: Math.max(0, S.next - performance.now() / 1000), hatch: hatch.rotation.x }) };
}
