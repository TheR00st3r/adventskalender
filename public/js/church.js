// Dorfkirche mit Glockenturm am Dorfrand: Kirchenschiff mit Schneedach und Apsis, Turm mit Rosette, offener Glockenstube (die Glocke ist zu sehen)
// und Spitzhelm mit Stern. Vorn am Turm ist ein Figurenspiel wie an Rathäusern: eine Nische mit Rundbogen, zwei Türflügel und ein kleiner Balkon davor.
// Antippen („🎭 Puppenspiel ansehen“) läutet die Glocke, die Flügel gehen auf, und ein verdeckter Drehteller dreht sich langsam: starre Figuren
// (zwei Engel, Schäfer mit Schaf, König, Sternträger, Rentier) stehen gleichmäßig auf seinem Rand, kommen wie bei einem Rathaus-Glockenspiel auf der einen
// Seite aus der Nische, ziehen vorn über den Balkon und verschwinden auf der anderen Seite wieder (hinten im Turm); nach rund 25 Sekunden schließen
// sich die Türen, danach Pause (COOL).
// Kein Innenraum. Der Zufallsstrom `rng` der Welt wird nie benutzt; Bäume und Felsen auf dem Bauplatz werden weggeräumt (env.clearArea).
// Ortskoordinaten: Ursprung Mitte Grundriss, +z = Turmseite zum Dorf, Turm vorn (z 1.7..4.3), Schiff dahinter, Apsis hinten.
import * as THREE from 'three';
import { mergeStatic, snowLump, softSnow, boxGeo } from './geom.js';
import { bumped } from './detail.js';

const SHOW = 25, COOL = 60;   // Dauer des Stücks und Pause danach (Sekunden)
const FACE = 4.3;   // Turmfront (Ortskoordinate z)
// Nische (ND tief: Rückwand an der Turmfront, seitlich massive Pfeiler): Boden NY0, Öffnung OW breit, Rundbogen (Radius ARCH) ab Kämpfer NSP, Scheitel NY1; Rahmen steht ND vor der Turmfront, Balkon ragt DECK weiter vor
const NY0 = 2.6, OW = 1.24, ARCH = OW / 2, NSP = NY0 + 0.78, NY1 = NSP + ARCH, ND = 0.72, DECK = 0.42, DOOR_A = 3.05;   // Öffnungswinkel der Flügel (≈ 175°, liegen dann fast flach vor der Front)
const ZD = FACE + 0.03 + 0.8, ZIN = FACE - 0.5;   // Fahrspur auf dem Balkon, Versteck hinter der Nischenrückwand (im Turm)
const DOOR_T = [0, 1.4, 23.0, 24.6];   // Türen: auf ab/bis, zu ab/bis (Sekunden im Stück)
// Drehteller (Mitte in Ortskoordinaten z = TZ0 vor der Turmfront, Radius TR): der vordere Bogen reicht bis z = TZ0 + TR (innerhalb der Brüstung), der hintere liegt hinter der undurchsichtigen Rückwand
const TR = 0.8, TZ0 = FACE + 0.03, TURNS = 1.3;   // Mitte knapp vor der Rückwand: der vordere Halbkreis steht vor der Wand, die Figuren verschwinden seitlich hinter den Pfeilern (|x| > Öffnung), der hintere liegt ganz hinter der Rückwand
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
  const box = (parent, w, h, d, mat, x, y, z) => add(parent, boxGeo(w, h, d, mat), mat, x, y, z);
  const glow = (parent, color, opacity, sx, sy, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(sx, sy, 1); s.position.set(x, y, z); parent.add(s); return s; };
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

  const g = new THREE.Group(); g.position.set(CX, CY, CZ); g.rotation.y = ROT; scene.add(g);
  // Mauerwerk: Quader mit hellen Fugen (Farbe und Bump aus einer Leinwand); die UVs zählen in Metern, damit die Steine auf jeder Fläche gleich groß sind
  const TILE = 1.6;   // eine Texturkachel = 1,6 m: 5 Lagen
  const masonry = canvasTex(256, 256, (c, w) => { c.fillStyle = '#f4efe2'; c.fillRect(0, 0, w, w); let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), rows = 5, h = w / rows;
    for (let y = 0; y < rows; y++) { const off = r() * 60; for (let x = -off, first = true; x < w; first = false) { const bw = first ? 70 + off * 0.3 : 56 + r() * 42, t = 168 + r() * 56 | 0; for (const dx of [0, w]) { c.fillStyle = `rgb(${t},${t - 6},${t - 20})`; c.beginPath(); c.roundRect(x + dx + 2, y * h + 2, bw - 4, h - 4, 6); c.fill(); } x += bw; } }
    for (let i = 0; i < 900; i++) { c.fillStyle = r() < 0.5 ? 'rgba(90,80,60,.14)' : 'rgba(255,252,240,.18)'; c.fillRect(r() * w, r() * w, 1 + r() * 3, 1 + r() * 2); } });
  masonry.wrapS = masonry.wrapT = THREE.RepeatWrapping;
  const inMetres = (geo) => { const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > 0.6 ? p.getZ(i) : p.getX(i)) / TILE, p.getY(i) / TILE); return geo; };
  const stoneBox = (w, h, d, x, y, z) => add(g, inMetres(new THREE.BoxGeometry(w, h, d).translate(x, y, z)), wall, 0, 0, 0);
  const wall = bumped(lam(0xf1e7d2, { map: masonry, emissive: 0x17110a }), masonry, 2.2), stone = lam(0x7a7f8e), dark = lam(0x5b606e), roof = lam(0x6b3a2e), wood = lam(0x4a2f1c), snow = softSnow(lam(0xf6f9ff)), gold = lam(0xd9a640, { emissive: 0x3a2a08 });
  const ice = lam(0xdcefff, { emissive: 0x24425c });

  // ---------- Sockel (reicht in den Hang hinein), Kirchenschiff, Apsis ----------
  box(g, 5.0, 1.6, 6.0, stone, 0, -0.55, -0.9); box(g, 3.0, 1.6, 3.0, stone, 0, -0.55, 3.0);
  const NZ0 = -3.5, NZ1 = 1.7, NL = NZ1 - NZ0, NM = (NZ0 + NZ1) / 2, HW = 2.3, WH = 4.2, RH = 2.3;   // Schiff: Länge, Mitte, halbe Breite, Wandhöhe, Dachhöhe
  stoneBox(HW * 2, WH, NL, 0, WH / 2 + 0.25, NM);
  { const apse = new THREE.CylinderGeometry(1.55, 1.55, WH + 1.0, 14, 1, false, Math.PI / 2, Math.PI), au = apse.attributes.uv; for (let i = 0; i < au.count; i++) au.setXY(i, au.getX(i) * Math.PI * 1.55 / TILE, au.getY(i) * (WH + 1.0) / TILE);
    add(g, apse, wall, 0, (WH + 1.0) / 2 - 1.35, NZ0);   // halbrund nach hinten (-z), reicht mit in den Sockel
    add(g, new THREE.SphereGeometry(1.62, 14, 6, Math.PI, Math.PI, 0, Math.PI / 2), snow, 0, WH - 0.35, NZ0).scale.y = 0.55; }
  // Satteldach mit Schnee
  { const sh = new THREE.Shape(); sh.moveTo(-HW, 0); sh.lineTo(HW, 0); sh.lineTo(0, RH); sh.closePath(); add(g, inMetres(new THREE.ExtrudeGeometry(sh, { depth: NL, bevelEnabled: false }).translate(0, WH + 0.25, NZ0)), wall, 0, 0, 0);
    const ang = Math.atan2(RH, HW), len = Math.hypot(HW, RH) + 0.45;
    for (const s of [-1, 1]) { const nx = s * Math.sin(ang), ny = Math.cos(ang), mx = s * HW / 2, my = WH + 0.25 + RH / 2;   // Dachfläche: Mitte der Schräge, nach außen versetzt
      box(g, len, 0.16, NL + 0.5, roof, mx + nx * 0.09, my + ny * 0.09, NM).rotation.z = -s * ang; box(g, len - 0.1, 0.16, NL + 0.4, snow, mx + nx * 0.24, my + ny * 0.24, NM).rotation.z = -s * ang; }
    box(g, 0.26, 0.22, NL + 0.4, snow, 0, WH + 0.25 + RH + 0.12, NM);
    for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { const h = 0.1 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 0.05, c = add(g, new THREE.ConeGeometry(0.03, h, 5), ice, s * (HW + 0.3), WH + 0.12 - h / 2, NZ0 - 0.2 + i * (NL + 0.4) / 19); c.rotation.x = Math.PI; } }
  // Spitzbogenfenster an den Seiten (leuchten warm), Strebepfeiler dazwischen
  const winTex = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#3a2a18'; c.fillRect(0, 0, w, h); c.beginPath(); c.moveTo(6, h - 4); c.lineTo(6, 40); c.quadraticCurveTo(6, 6, w / 2, 4); c.quadraticCurveTo(w - 6, 6, w - 6, 40); c.lineTo(w - 6, h - 4); c.closePath();
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(1, '#e88a3a'); c.fillStyle = gr; c.fill(); c.strokeStyle = '#3a2a18'; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h); c.moveTo(6, 70); c.lineTo(w - 6, 70); c.stroke(); });
  const winMat = new THREE.MeshBasicMaterial({ map: winTex });
  for (const s of [-1, 1]) for (const z of [-2.4, -0.6, 1.0]) { const m = add(g, new THREE.PlaneGeometry(0.7, 1.6), winMat, s * (HW + 0.01), 2.5, z); m.rotation.y = s * Math.PI / 2; box(g, 0.18, 0.08, 0.85, snow, s * (HW + 0.08), 1.66, z);
    add(g, new THREE.TorusGeometry(0.34, 0.06, 6, 14, Math.PI), stone, s * (HW + 0.03), 2.92, z).rotation.y = s * Math.PI / 2;
    for (const k of [-0.37, 0.37]) box(g, 0.1, 1.24, 0.09, stone, s * (HW + 0.03), 2.3, z + k);
    box(g, 0.14, 0.08, 0.92, stone, s * (HW + 0.07), 1.62, z); glow(g, 0xffb860, 0.16, 1.5, 1.9, s * (HW + 0.3), 2.4, z); }
  for (const s of [-1, 1]) for (const z of [-3.3, -1.5, 0.2]) { box(g, 0.35, 3.4, 0.4, stone, s * (HW + 0.15), 1.9, z); box(g, 0.44, 0.1, 0.46, stone, s * (HW + 0.17), 3.6, z); box(g, 0.4, 0.1, 0.44, snow, s * (HW + 0.18), 3.69, z).rotation.z = -s * 0.25; }

  // ---------- Turm: Schaft, Gesims, offene Glockenstube, Spitzhelm mit Stern ----------
  const TZ = 3.0, TH = 1.3, TB = 9.0;   // Turmmitte z, halbe Breite, Höhe des Schafts
  stoneBox(TH * 2, TB, TH * 2, 0, TB / 2 + 0.25, TZ);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.22, TB, 0.22, stone, sx * TH, TB / 2 + 0.25, TZ + sz * TH);   // Eckquader
  box(g, TH * 2 + 0.3, 0.25, TH * 2 + 0.3, stone, 0, TB + 0.3, TZ); box(g, TH * 2 + 0.34, 0.08, TH * 2 + 0.34, snow, 0, TB + 0.46, TZ);
  const BY0 = TB + 0.42, BY1 = BY0 + 2.2;   // Glockenstube
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) stoneBox(0.48, BY1 - BY0, 0.48, sx * (TH - 0.24), (BY0 + BY1) / 2, TZ + sz * (TH - 0.24));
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
  // Schmale Turmfenster an den Seiten und eine Uhr vorn und seitlich
  for (const s of [-1, 1]) for (const y of [3.0, 6.0]) { const m = add(g, new THREE.PlaneGeometry(0.5, 1.15), winMat, s * (TH + 0.012), y, TZ); m.rotation.y = s * Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.25, 0.055, 6, 12, Math.PI), stone, s * (TH + 0.03), y + 0.36, TZ).rotation.y = s * Math.PI / 2;
    for (const k of [-0.29, 0.29]) box(g, 0.09, 0.95, 0.09, stone, s * (TH + 0.03), y - 0.1, TZ + k);
    box(g, 0.16, 0.08, 0.76, stone, s * (TH + 0.07), y - 0.62, TZ); box(g, 0.18, 0.06, 0.7, snow, s * (TH + 0.08), y - 0.55, TZ); }
  const clockTex = canvasTex(128, 128, (c) => { c.fillStyle = '#2b2418'; c.beginPath(); c.arc(64, 64, 63, 0, 7); c.fill(); c.fillStyle = '#fbf1d6'; c.beginPath(); c.arc(64, 64, 54, 0, 7); c.fill(); c.strokeStyle = '#2b2418'; c.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.lineWidth = i % 3 ? 3 : 6; c.beginPath(); c.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); c.lineTo(64 + Math.cos(a) * 49, 64 + Math.sin(a) * 49); c.stroke(); }
    c.lineWidth = 6; c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 22); c.stroke(); c.lineWidth = 8; c.beginPath(); c.moveTo(64, 64); c.lineTo(38, 49); c.stroke(); });
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTex, color: 0xd8d0c0 });
  for (const [x, z, ry] of [[0, FACE + 0.02, 0], [TH + 0.015, TZ, Math.PI / 2], [-TH - 0.015, TZ, -Math.PI / 2]]) { const m = add(g, new THREE.CircleGeometry(0.48, 28), clockMat, x, 8.45, z); m.rotation.y = ry; add(g, new THREE.TorusGeometry(0.51, 0.055, 6, 28), gold, x, 8.45, z).rotation.y = ry; }
  // Rosette über der Figurennische
  const roseTex = canvasTex(512, 512, (c, w) => {
    const m = w / 2, TAU = Math.PI * 2; let sd = 61; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const at = (a, r) => [m + Math.cos(a) * r, m + Math.sin(a) * r];
    const glass = (col, x, y, r) => { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, '#fff6d8'); gr.addColorStop(0.3, col); gr.addColorStop(1, col); c.fillStyle = gr; c.fill(); c.lineWidth = 7; c.strokeStyle = '#1b130c'; c.stroke(); };
    c.fillStyle = '#5a5148'; c.beginPath(); c.arc(m, m, m, 0, TAU); c.fill();   // Steingrund des Maßwerks
    for (let i = 0; i < 24; i++) { const a0 = (i / 24) * TAU, a1 = a0 + TAU / 24; c.beginPath(); c.arc(m, m, m - 14, a0, a1); c.arc(m, m, m - 50, a1, a0, true); c.closePath(); glass(['#b5302c', '#2c55b8', '#c99426', '#2c8a54'][i % 4], ...at((a0 + a1) / 2, m - 32), 60); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, h = TAU / 26; c.beginPath(); c.moveTo(...at(a, 62)); c.quadraticCurveTo(...at(a - h * 1.5, 140), ...at(a, m - 62)); c.quadraticCurveTo(...at(a + h * 1.5, 140), ...at(a, 62)); glass(i % 2 ? '#2f62c9' : '#c2342f', ...at(a, 135), 80);
      c.beginPath(); c.arc(...at(a + TAU / 24, m - 84), 21, 0, TAU); glass(i % 2 ? '#e0a93a' : '#7c46ad', ...at(a + TAU / 24, m - 84), 34); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; c.beginPath(); c.arc(...at(a, 44), 25, 0, TAU); glass(['#2c8a54', '#e0a93a', '#2c55b8'][i % 3], ...at(a, 44), 36); }
    c.beginPath(); c.arc(m, m, 25, 0, TAU); glass('#ffd86a', m, m, 30);
    c.strokeStyle = '#1b130c'; c.lineWidth = 3; for (let i = 0; i < 90; i++) { const [x, y] = at(rnd() * TAU, 70 + rnd() * 170), a = rnd() * TAU; c.globalAlpha = 0.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); c.stroke(); } c.globalAlpha = 1;   // feine Bleistege
  });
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
    const r = 0.34 + (i % 3) * 0.08, m = add(g, snowLump(i), snow, x, 0.04, z); m.scale.set(r, r * 0.85, r); m.rotation.y = i * 2.4; }

  // ---------- Figurenspiel vorn am Turm: Nische mit Rundbogen, zwei Türflügel, Balkon mit Geländer ----------
  // Umriss der Öffnung (Ortskoordinaten relativ zu Mitte/Boden der Nische): Rechteck bis zum Kämpfer, darüber Halbkreis
  const archPath = (P, r, hy) => { P.moveTo(-r, 0); P.lineTo(r, 0); P.lineTo(r, hy); P.absarc(0, hy, r, 0, Math.PI, false); P.lineTo(-r, 0); return P; };
  const SPR = NSP - NY0, NH = NY1 - NY0, FR = 0.13;   // Kämpferhöhe, Höhe der Öffnung, Rahmenbreite
  const fitUV = (geo, x0, w, h, mirror = false) => { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, mirror ? -p.getX(i) / w : (p.getX(i) - x0) / w, p.getY(i) / h); uv.needsUpdate = true; return geo; };
  // Rückwand der Nische: Nachthimmel mit goldenen Sternen (leuchtet, damit man nachts hineinsieht)
  const nicheTex = canvasTex(144, 160, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d1a46'); gr.addColorStop(1, '#2c3f86'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffe08a'; for (let i = 0; i < 26; i++) { const x = (i * 53) % w, y = (i * 37) % (h * 0.8); c.globalAlpha = 0.45 + (i % 3) * 0.2; c.fillRect(x, y, 2, 2); } c.globalAlpha = 1;
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6 : 15; c.lineTo(w / 2 + Math.cos(a) * r, 30 + Math.sin(a) * r); } c.closePath(); c.fill();
    const sh = c.createLinearGradient(0, 0, 18, 0); sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sh; c.fillRect(0, 0, 18, h); c.save(); c.translate(w, 0); c.scale(-1, 1); c.fillRect(0, 0, 18, h); c.restore(); });
  add(g, fitUV(new THREE.ShapeGeometry(archPath(new THREE.Shape(), ARCH, SPR), 12), -ARCH, OW, NH), new THREE.MeshBasicMaterial({ map: nicheTex, color: 0xd0d0d0 }), 0, NY0, FACE + 0.012);
  // Steinrahmen (Laibung und Bogen in einem Stück), Schlussstein, kleines Schneedach
  { const PW = 1.02, PH = NY1 - NY0 + FR + 0.1, fr = new THREE.Shape();   // massiver Block (Pfeiler und Sturz) mit Rundbogenöffnung: schließt die Nische seitlich und oben vollständig
    fr.moveTo(-PW, -0.04); fr.lineTo(PW, -0.04); fr.lineTo(PW, PH); fr.lineTo(-PW, PH); fr.lineTo(-PW, -0.04);
    fr.holes.push(archPath(new THREE.Path(), ARCH, SPR));
    add(g, new THREE.ExtrudeGeometry(fr, { depth: ND, bevelEnabled: false, curveSegments: 12 }), stone, 0, NY0, FACE);
    box(g, 0.16, 0.18, ND + 0.03, gold, 0, NY1 + 0.09, FACE + ND / 2 + 0.01);   // Schlussstein
    box(g, 2.2, 0.08, ND + 0.14, wood, 0, NY1 + FR + 0.14, FACE + ND / 2 + 0.03); box(g, 2.26, 0.08, ND + 0.18, snow, 0, NY1 + FR + 0.21, FACE + ND / 2 + 0.04); }
  // Balkon: Boden, Fahrschiene, Geländer (Holzpfosten, goldener Handlauf mit Schnee), Konsole darunter
  // Die Seitengeländer beginnen erst vor den aufgeklappten Türflügeln (die liegen bis z ≈ FACE + 0.33 vor dem Rahmen)
  const BWD = 2.1, RX = BWD / 2 - 0.02, BZ1 = FACE + ND + DECK, SZ0 = FACE + ND + 0.2;   // Balkonbreite, Geländer x, Vorderkante, Beginn Seitengeländer
  box(g, BWD, 0.08, ND + DECK, wood, 0, NY0 - 0.04, FACE + (ND + DECK) / 2); box(g, BWD + 0.04, 0.03, 0.06, snow, 0, NY0 - 0.065, BZ1 + 0.01);
  box(g, BWD - 0.5, 0.015, 0.05, gold, 0, NY0 + 0.008, ZD);   // Schiene, auf der die Figuren gleiten
  for (let i = 0; i < 11; i++) box(g, 0.035, 0.3, 0.035, wood, -RX + i * RX / 5, NY0 + 0.15, BZ1 - 0.04);
  for (const s of [-1, 1]) { box(g, 0.035, 0.3, 0.035, wood, s * RX, NY0 + 0.15, SZ0 + 0.02); box(g, 0.05, 0.04, BZ1 - SZ0, gold, s * RX, NY0 + 0.31, (SZ0 + BZ1) / 2); }
  box(g, BWD, 0.04, 0.05, gold, 0, NY0 + 0.31, BZ1 - 0.04); box(g, BWD + 0.02, 0.03, 0.07, snow, 0, NY0 + 0.345, BZ1 - 0.04);
  box(g, 1.3, 0.08, 0.7, stone, 0, NY0 - 0.12, FACE + 0.35); box(g, 0.8, 0.08, 0.46, stone, 0, NY0 - 0.2, FACE + 0.23); box(g, 0.34, 0.08, 0.2, stone, 0, NY0 - 0.28, FACE + 0.1);
  for (const s of [-1, 1]) box(g, 0.06, 0.58, 0.06, wood, s * 0.8, NY0 - 0.28, FACE + 0.66).rotation.x = 0.98;   // Streben schräg von der Wand zur Balkonkante
  // Türflügel: an den Außenkanten angeschlagen, gehen nach links und rechts auf; Holz mit Goldrand, Stern und Rundfenster (Vorder- und Rückseite bemalt)
  const LW = ARCH;   // Breite eines Flügels
  const doorTex = canvasTex(128, 288, (c, w, h) => { const sp = h * (1 - SPR / NH);   // Kämpfer im Bild; die Flügelmitte liegt rechts (u = 1)
    const leaf = () => { c.beginPath(); c.moveTo(0, h); c.lineTo(w, h); c.lineTo(w, 0); c.arc(w, sp, w, -Math.PI / 2, Math.PI, true); c.closePath(); };
    c.fillStyle = '#6e4226'; c.fillRect(0, 0, w, h); leaf(); c.save(); c.clip();
    c.strokeStyle = '#55321c'; c.lineWidth = 3; for (let x = 18; x < w; x += 22) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    c.fillStyle = '#7e4c2c'; c.fillRect(20, sp + 10, w - 40, h - sp - 40);
    c.strokeStyle = '#d9a640'; c.lineWidth = 16; leaf(); c.stroke(); c.lineWidth = 4; c.strokeRect(20, sp + 10, w - 40, h - sp - 40);
    c.fillStyle = '#ffd27a'; c.strokeStyle = '#d9a640'; c.lineWidth = 5; c.beginPath(); c.arc(w * 0.62, sp - 6, 20, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(w * 0.62 - 20, sp - 6); c.lineTo(w * 0.62 + 20, sp - 6); c.moveTo(w * 0.62, sp - 26); c.lineTo(w * 0.62, sp + 14); c.stroke();
    c.fillStyle = '#f2c24a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 11 : 26; c.lineTo(w / 2 + Math.cos(a) * r, sp + 90 + Math.sin(a) * r); } c.closePath(); c.fill(); c.restore(); });
  const doorMat = new THREE.MeshLambertMaterial({ map: doorTex });
  const doors = [-1, 1].map((s) => {   // s = -1 linker Flügel (Scharnier links), +1 rechter
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(-s * LW, 0); sh.lineTo(-s * LW, NH); sh.absarc(-s * LW, SPR, LW, Math.PI / 2, s < 0 ? Math.PI : 0, s > 0); sh.lineTo(0, 0);
    // Scharnier an der Vorderseite des geschlossenen Flügels: aufgeklappt liegt er dann vor dem Rahmen statt darin
    const pv = new THREE.Group(); pv.position.set(s * LW, NY0, FACE + ND + 0.045); pv.userData.dyn = true; g.add(pv);
    add(pv, fitUV(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false, curveSegments: 10 }), 0, LW, NH, s > 0), [doorMat, wood], 0, 0, -0.04);
    for (const y of [0.22, SPR - 0.1]) box(pv, 0.12, 0.04, 0.05, gold, -s * 0.06, y, -0.01);   // Scharnierbänder
    box(pv, 0.03, 0.12, 0.03, gold, -s * (LW - 0.06), SPR * 0.6, 0.02);   // Griff
    return { pv, s };
  });
  // Schimmer sitzt dicht vor der Rückwand (hinter allen Figuren), damit er sie nicht überstrahlt
  const nicheGlow = glow(g, 0xffc070, 0, 1.3, 1.7, 0, NY0 + 0.8, FACE + 0.04);
  // Drehteller mit starren Figuren (eine Gruppe, am Ende zu wenigen Meshes verschmolzen): Grundlinie y = 0 = Balkonboden, Maßstab 1.4
  const FIG = 1.4, mats = new Map(), mat = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); if (!mats.has(k)) mats.set(k, lam(c, o)); return mats.get(k); };
  const table = new THREE.Group(); table.position.set(0, NY0, TZ0); table.visible = false; table.userData.dyn = true; g.add(table);
  function puppet(coat, skin, hat) {
    const f = new THREE.Group(); table.add(f);
    const p = new THREE.Group(); p.scale.setScalar(FIG); f.add(p); add(p, new THREE.ConeGeometry(0.13, 0.36, 10), mat(coat), 0, 0.18, 0);
    const head = new THREE.Group(); head.position.set(0, 0.41, 0); p.add(head); add(head, new THREE.SphereGeometry(0.075, 12, 9), mat(skin), 0, 0, 0);
    for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.011, 6, 5), mat(0x222222), s * 0.027, 0.01, 0.068);
    if (hat) add(head, new THREE.ConeGeometry(0.085, 0.1, 10), mat(hat), 0, 0.08, 0);
    const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.07, 0.32, 0); p.add(a); add(a, new THREE.BoxGeometry(0.035, 0.15, 0.035), mat(coat), 0, -0.07, 0); add(a, new THREE.SphereGeometry(0.022, 6, 5), mat(skin), 0, -0.15, 0); a.rotation.z = s * 0.35; return a; });
    return { f, p, head, arms };
  }
  function angelFig(robe, raised) {   // Engel: weißes Gewand, goldenes Haar, Heiligenschein, feste Flügel; Arme erhoben oder vor der Brust gefaltet
    const a = puppet(robe, 0xf6d4b0, null);
    add(a.head, new THREE.SphereGeometry(0.078, 10, 6, 0, Math.PI * 2, 0, 1.3), mat(0xf2c24a), 0, 0.012, -0.005);
    add(a.head, new THREE.TorusGeometry(0.06, 0.009, 6, 18), lit(0xffe27a, 1.1), 0, 0.11, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const wp = new THREE.Group(); wp.position.set(s * 0.04, 0.32, -0.06); a.p.add(wp); const w = add(wp, new THREE.BoxGeometry(0.17, 0.22, 0.012), mat(0xdfe8ff, { emissive: 0x20283a }), s * 0.085, -0.02, 0); w.rotation.z = s * 0.4; wp.rotation.y = s * 0.6; }
    if (raised) { a.arms[0].rotation.z = -2.5; a.arms[1].rotation.z = 2.5; }
    else for (const [i, s] of [-1, 1].entries()) { a.arms[i].rotation.z = s * 0.9; a.arms[i].rotation.x = -0.9; }   // gefaltet: Hände vor der Brust
    return a;
  }
  const cast = [];
  cast.push(angelFig(0xf4f1ff, true));
  { const sp = puppet(0x7a5230, 0xf0c8a0, 0x3a6e4a);   // Schäfer mit Stab und Bart, ein Schaf steht neben ihm
    const staff = add(sp.arms[1], new THREE.CylinderGeometry(0.008, 0.008, 0.46, 5), mat(0x8a6236), 0.02, -0.06, 0.03); staff.rotation.z = -0.35; add(sp.head, new THREE.SphereGeometry(0.05, 8, 6), mat(0x8a7a6a), 0, -0.05, 0.04).scale.set(1, 0.8, 0.6);
    const sh = new THREE.Group(); sh.position.set(0.2, 0, 0.04); sh.rotation.y = -Math.PI / 2; sp.p.add(sh); const wool = mat(0xf4f1e8), face = mat(0x3a3030);   // Kopf schaut nach vorn (+z)
    for (const [x, y, r] of [[0, 0.13, 0.11], [-0.08, 0.14, 0.08], [0.08, 0.15, 0.08], [0, 0.21, 0.08]]) add(sh, new THREE.IcosahedronGeometry(r, 1), wool, x, y, 0);
    const head = new THREE.Group(); head.position.set(0.13, 0.19, 0.02); sh.add(head); add(head, new THREE.SphereGeometry(0.05, 10, 8), face, 0, 0, 0).scale.set(1.2, 0.9, 0.9);
    for (const s of [-1, 1]) { add(head, new THREE.SphereGeometry(0.008, 5, 4), mat(0xffffff), 0.04, 0.015, s * 0.03); const e = add(head, new THREE.BoxGeometry(0.05, 0.02, 0.025), face, -0.01, 0.02, s * 0.045); e.rotation.x = s * 0.6; }
    for (const [x, z] of [[-0.06, 0.03], [0.06, 0.03], [-0.06, -0.03], [0.06, -0.03]]) add(sh, new THREE.CylinderGeometry(0.013, 0.013, 0.08, 5), face, x, 0.03, z);
    sh.scale.setScalar(0.8); sp.arms[0].rotation.z = -0.35; cast.push(sp); }
  { const a = angelFig(0xe6efff, true); const tr = add(a.arms[0], new THREE.ConeGeometry(0.025, 0.16, 8, 1, true), mat(0xf2c24a, { emissive: 0x3a2a08 }), 0, -0.17, 0.05); tr.rotation.x = -Math.PI / 2;   // zweiter Engel mit Posaune, Arme gesenkt/gefaltet
    a.arms[0].rotation.z = -1.5; a.arms[1].rotation.z = 0.5; cast.push(a); }
  { const k = puppet(0x7a2a8a, 0xd8a878, 0xd9a640);   // König mit Krone und Geschenk
    add(k.head, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 10, 1, true), mat(0xd9a640, { emissive: 0x3a2a08, side: THREE.DoubleSide }), 0, 0.05, 0);
    add(k.p, new THREE.BoxGeometry(0.09, 0.07, 0.09), mat(0xd9a640, { emissive: 0x3a2a08 }), 0, 0.27, 0.15); add(k.p, new THREE.BoxGeometry(0.095, 0.015, 0.095), mat(0xd43a3f), 0, 0.27, 0.15);
    for (const [i, s] of [-1, 1].entries()) { k.arms[i].rotation.z = s * 0.5; k.arms[i].rotation.x = -1.0; } cast.push(k); }
  { const b = puppet(0x2a5a9a, 0xf0c8a0, 0xf2c24a);   // Sternträger mit langem Stab
    const arm = b.arms[1], pole = add(arm, new THREE.CylinderGeometry(0.008, 0.008, 0.7, 5), mat(0x8a6236), 0, 0.2, 0); pole.rotation.z = -arm.rotation.z;
    const star = add(pole, new THREE.IcosahedronGeometry(0.07, 0), lit(0xffd75a, 1.15), 0, 0.38, 0); star.scale.z = 0.4; cast.push(b); }
  { const r = new THREE.Group(); table.add(r); const q = new THREE.Group(); q.scale.setScalar(FIG * 0.9); r.add(q); const fur = mat(0x8a5a36);   // Rentier mit Geweih und roter Nase
    add(q, new THREE.BoxGeometry(0.13, 0.13, 0.3), fur, 0, 0.2, 0); add(q, new THREE.BoxGeometry(0.07, 0.2, 0.07), fur, 0, 0.3, 0.14);
    add(q, new THREE.BoxGeometry(0.09, 0.08, 0.13), fur, 0, 0.4, 0.18); add(q, new THREE.SphereGeometry(0.02, 6, 5), mat(0xd43a3f), 0, 0.4, 0.25);
    for (const [x, z] of [[-0.045, 0.11], [0.045, 0.11], [-0.045, -0.11], [0.045, -0.11]]) add(q, new THREE.CylinderGeometry(0.015, 0.015, 0.15, 5), fur, x, 0.075, z);
    for (const s of [-1, 1]) { const m = add(q, new THREE.CylinderGeometry(0.008, 0.008, 0.14, 4), mat(0xe8dcc0), s * 0.04, 0.5, 0.17); m.rotation.z = -s * 0.5; const n = add(q, new THREE.CylinderGeometry(0.006, 0.006, 0.08, 4), mat(0xe8dcc0), s * 0.085, 0.55, 0.17); n.rotation.z = s * 0.4; }
    cast.push({ f: r }); }
  cast.forEach((c, i) => { const a = i / cast.length * Math.PI * 2; c.f.position.set(Math.sin(a) * TR, 0, Math.cos(a) * TR); c.f.rotation.y = a; });   // gleichmäßig verteilt, jede Figur schaut nach außen
  // Glocke in der Glockenstube (schwingt beim Läuten)
  const bellPivot = new THREE.Group(); bellPivot.position.set(0, BY1 - 0.2, TZ); bellPivot.userData.dyn = true; g.add(bellPivot);
  { const pts = [[0.02, 0], [0.2, -0.05], [0.26, -0.25], [0.3, -0.55], [0.42, -0.85], [0.5, -0.95], [0.46, -0.98]].map(([r, y]) => new THREE.Vector2(r, y));
    const bronze = lam(0xc08a3a, { emissive: 0x2a1a06, side: THREE.DoubleSide }); add(bellPivot, new THREE.LatheGeometry(pts, 18), bronze, 0, 0, 0); add(bellPivot, new THREE.SphereGeometry(0.08, 8, 6), lam(0x5a4a3a), 0, -0.9, 0);
    add(bellPivot, new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), bronze, 0, 0.02, 0); }
  const bellGlow = glow(g, 0xffd080, 0.18, 2.0, 1.6, 0, BY1 - 0.7, TZ + 0.3);   // Laterne in der Glockenstube, damit man die Glocke nachts sieht
  mergeStatic(g); g.updateMatrixWorld(true); mergeStatic(table);   // Drehteller samt Figuren: wenige Meshes, eine Gruppe

  // ---------- Kollision, Knopf ----------
  // Kreise (für Dorfbewohner und spätere Bauplätze) liegen innerhalb der Mauern; die Mauern selbst sind Kästen (collide), damit man nicht durch Ecken schaut
  for (const [lx, lz, r] of [[0, 3.0, 1.75], [0, 0.2, 2.45], [0, -2.3, 2.45], [0, -4.0, 1.5]]) { const p = wx(lx, lz); playerBlockers.push({ x: p.x, z: p.z, r }); figBlockers?.push({ x: p.x, z: p.z, r: r + 0.6 }); }
  { const p = wx(0, FACE + 0.3); playerBlockers.push({ x: p.x, z: p.z, r: 0.9 }); }   // Grundfläche von Nische und Balkon
  const M = 0.4, RECTS = [[-TH - M, TH + M, 1.6, FACE + M], [-BWD / 2 - M, BWD / 2 + M, 1.6, BZ1 + M], [-HW - 0.2 - M, HW + 0.2 + M, NZ0 - M, 1.8], [-1.55 - M, 1.55 + M, NZ0 - 1.55 - M, NZ0]];   // [x0, x1, z0, z1] in Ortskoordinaten (2. = Balkon, reicht hinten in den Turm, damit man nur nach vorn/seitlich weggeschoben wird)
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
  const stand = wx(0, FACE + 4.0), see = wx(0, FACE + 0.4);   // etwas Abstand: Balkon und Sprechblase passen zugleich ins Bild
  const S = { on: false, t: 0, next: 0, n: 0, bell: 0, door: 0, turn: 0 };
  const thing = { x: stand.x, z: stand.z, see: { x: see.x, z: see.z }, w: 1.4, up: 1.25, r: 3.4, label: '🎭 Puppenspiel ansehen', action: () => start() };
  things.push(thing);

  function setDoors(k) { S.door = k; for (const d of doors) d.pv.rotation.y = d.s * k * DOOR_A; }   // k 0 = zu, 1 = ganz offen
  function start() {
    const now = performance.now() / 1000;
    if (S.on || now < S.next) return;   // in der Pause passiert beim Antippen nichts
    S.on = true; S.t = 0; S.n++; S.bell = 4; S.turn = 0; table.rotation.y = 0;
    audio?.from?.('kirche', { x: CX, z: CZ }, () => { audio.churchBell(1); audio.door(); });
    onThing?.('church-show', S.n);
  }
  function stop() {
    S.on = false; S.next = performance.now() / 1000 + COOL; setDoors(0); nicheGlow.material.opacity = 0; table.visible = false;
  }
  function update(dt) {
    const t0 = performance.now() / 1000;
    if (S.bell > 0) { S.bell = Math.max(0, S.bell - dt); bellPivot.rotation.x = Math.sin((4 - S.bell) * 4.2) * 0.42 * (S.bell / 4); }
    starGlow.material.opacity = 0.45 + Math.sin(t0 * 1.3) * 0.1;
    if (!S.on) return;
    const t = (S.t += dt);
    if (t >= SHOW) { stop(); return; }
    const open = ease(ramp(t, DOOR_T[0], DOOR_T[1])) * (1 - ease(ramp(t, DOOR_T[2], DOOR_T[3])));
    setDoors(open); nicheGlow.material.opacity = 0.35 * open;
    table.visible = open > 0.02;   // bei geschlossenen Türen steht der Teller hinter der Wand still
    S.turn = TURNS * Math.PI * 2 * ramp(t, DOOR_T[0], DOOR_T[3]);   // gleichmäßig, eine starre Drehung für alle Figuren
    table.rotation.y = S.turn;
  }

  const place = { x: CX, z: CZ, y: CY, rot: ROT, front: { x: stand.x, z: stand.z }, tower: wx(0, TZ), h: SY + SH + 1 };
  return { place, thing, update, collide, get on() { return S.on; }, start, info: () => ({ on: S.on, t: S.t, n: S.n, wait: Math.max(0, S.next - performance.now() / 1000), doors: S.door * DOOR_A, turn: S.turn }) };
}
