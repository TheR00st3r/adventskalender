// Kleine Fasssauna hinter dem ersten Iglu (world.js "iglooPeek"), mit beleuchtetem Weg vom äußeren Ringweg her (ways.js, Aufbau in world.js).
// Liegendes Holzfass auf zwei Böcken: Dauben, Eisenbänder, Rundwand mit offener Tür und kleinem Fenster, Vordach, Holzpodest, Schnee obendrauf,
// Ofenrohr mit etwas Rauch. Begehbar: drinnen Bänke auf beiden Seiten (zwei Stufen), Saunaofen mit heißen Steinen, Kübel mit Kelle, warmes Licht.
// Wer ein paar Sekunden drin ist, dem beschlägt der Bildschirm (weißer Dunst mit Unschärfe), dann rinnen Schweißtropfen herunter und ziehen klare
// Spuren in den Dunst. Draußen verfliegt alles wieder. „Bewegung reduzieren“: nur ein leichter, ruhender Dunst. Kein localStorage.
// Lokale Koordinaten: Fassachse entlang z, Tür vorn (+z), lx quer, lz zur Tür hin (wie igloo.js).
import * as THREE from 'three';
import { mergeStatic, snowLump, softSnow, boxGeo } from './geom.js';

const R = 1.1, RI = 1.04, HALF = 1.5, AY = 1.18, FY = 0.26;   // Außen-/Innenradius, halbe Länge (Wand zu Wand), Achshöhe, Boden innen
const DOOR = 0.42, DOOR_TOP = 1.98, LANE = 0.4, FUNNEL = 0.08, BACK = -0.1, OUT = 1.55, ENDS = 1.95;   // Türbreite/2, Türsturz, Gang drinnen, Spur durch die Tür, Abstand zum Ofen, Kollisionskasten außen
export const SAUNA_DIP = 0.1;   // drinnen etwas tiefer (wie im Iglu, nur weniger)

const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Kollision in Sauna-Koordinaten: korrigierte Stelle { lx, lz } oder null, wenn alles passt (drinnen Gang, Tür als Trichter, außen ein Kasten). */
export function saunaPush(lx, lz) {
  const ax = Math.abs(lx);
  if (ax < R && lz > -HALF && lz < HALF) {   // drinnen: zwischen den Bänken, nicht in den Ofen
    let x = clamp(lx, -LANE, LANE), z = Math.max(BACK, lz); if (z > 1.02) x = clamp(x, -FUNNEL, FUNNEL);
    return x !== lx || z !== lz ? { lx: x, lz: z } : null;
  }
  if (ax < DOOR && lz >= HALF && lz < ENDS) return ax > FUNNEL ? { lx: clamp(lx, -FUNNEL, FUNNEL), lz } : null;   // in der Türöffnung mittig halten (Kamera streift sonst den Rahmen)
  if (ax < OUT && lz > -ENDS && lz < ENDS) {   // außen: an die nächste Kante schieben
    const px = OUT - ax, pb = lz + ENDS, pf = ENDS - lz, m = Math.min(px, pb, pf);
    return m === px ? { lx: (lx < 0 ? -1 : 1) * OUT, lz } : m === pb ? { lx, lz: -ENDS } : { lx, lz: ENDS };
  }
  return null;
}
export const saunaInside = (lx, lz) => Math.abs(lx) < 0.98 && lz > -HALF && lz < HALF - 0.04;

/**
 * Platz hinter dem Iglu: zwischen den Bäumen, 7–12 m vom Iglu, vom Dorf aus gesehen hinten rechts (wie markiert); Tür zum Startpunkt am Ringweg.
 * ig: Iglu-Mitte; free(x, z, m): Wege, Häuser, Lampen, Bäume, andere Orte …; pathFree(x, z): Weg dorthin frei; ring(a): Punkt am Rand des äußeren Ringwegs.
 * Ohne Zufall, fester Ablauf.
 */
export function planSauna({ ig, free, pathFree, trees = [], ground, ring }) {
  const L = Math.hypot(ig.x, ig.z) || 1, ox = ig.x / L, oz = ig.z / L, sx = -oz, sz = ox;   // vom Dorf weg, zur Seite
  const a0 = Math.atan2(ig.z + sz * 3.2, ig.x + sx * 3.2);   // Wunsch-Start: zwischen Iglu und Lampe
  let best = null;
  for (let a = 2; a <= 11; a += 0.5) for (let b = 2; b <= 11; b += 0.5) {
    const d = Math.hypot(a, b); if (d < 7 || d > 12) continue;
    const x = ig.x + ox * a + sx * b, z = ig.z + oz * a + sz * b, base = Math.hypot(a - 5, b - 6);
    if (best && base >= best.s) continue;
    if (!free(x, z, 2.0)) continue;
    for (const da of [0, 0.04, -0.04, 0.08, -0.08, 0.12, -0.12]) {
      const st = ring(a0 + da), l = Math.hypot(st.x - x, st.z - z); if (l < 6) continue;
      const fx = (st.x - x) / l, fz = (st.z - z) / l, px = -fz, pz = fx;
      // Fußabdruck: Fass samt Podest, flach genug
      const foot = [[0, 0], [0, 1.6], [0, -1.6], [0.9, 0], [-0.9, 0], [0.9, 1.6], [-0.9, 1.6], [0.9, -1.6], [-0.9, -1.6], [0, 2.3]].map(([u, v]) => ({ x: x + px * u + fx * v, z: z + pz * u + fz * v }));
      const hs = foot.map((q) => ground(q.x, q.z)), lo = Math.min(...hs), hi = Math.max(...hs); if (hi - lo > 0.35) continue;
      if (![[0, 1.9], [0, -1.7], [1.0, 0.8], [-1.0, 0.8], [1.0, -0.8], [-1.0, -0.8]].every(([u, v]) => free(x + px * u + fx * v, z + pz * u + fz * v, 0.9))) continue;
      // Weg vom Ringweg bis vors Podest
      const ex = x + fx * 2.4, ez = z + fz * 2.4, n = Math.ceil((l - 2.4) / 0.5); let ok = true, cut = 0;
      for (let i = 0; i <= n && ok; i++) { const t = i / n, qx = st.x + (ex - st.x) * t, qz = st.z + (ez - st.z) * t; ok = pathFree(qx, qz); cut += trees.filter((c) => Math.hypot(c.x - qx, c.z - qz) < c.r + 1.6).length > 0 ? 0.5 : 0; }
      if (!ok) continue;
      const s = base + (hi - lo) * 4 + Math.abs(da) * 8 + cut * 0.3;
      if (!best || s < best.s) best = { s, x, z, y: (lo + hi) / 2, rot: Math.atan2(fx, fz), fx, fz, start: { x: st.x, z: st.z }, end: { x: ex, z: ez } };
    }
  }
  return best;
}

// ---------------- Beschlagener Bildschirm: Dunst (Unschärfe + weiße Schicht) und Schweißtropfen ----------------
function createFog({ reduced }) {
  const HAZE = 'rgb(246,239,232)';
  let el = null, hz = null, dr = null, hc = null, dc = null, W = 0, H = 0;
  let f = 0, want = 0, ping = 0, boost = 0, raf = 0, last = 0, acc = 0, drops = [];
  const blurOk = typeof CSS !== 'undefined' && (CSS.supports?.('backdrop-filter', 'blur(2px)') || CSS.supports?.('-webkit-backdrop-filter', 'blur(2px)'));
  function build() {
    el = document.createElement('div'); el.id = 'sauna-fog'; el.setAttribute('aria-hidden', 'true'); if (reduced) el.classList.add('calm');
    hz = document.createElement('canvas'); dr = document.createElement('canvas'); el.append(hz, dr);
    const at = document.getElementById('vignette') || document.getElementById('scene');   // gleich über der 3D-Szene, unter Kopfzeile, Knöpfen und Fenstern
    if (at) at.after(el); else document.body.prepend(el);
    hc = hz.getContext('2d'); dc = dr.getContext('2d');
  }
  const fill = () => { hc.globalCompositeOperation = 'source-over'; hc.globalAlpha = 1; hc.fillStyle = HAZE; hc.fillRect(0, 0, W, H); };
  function fit() {   // halbe Auflösung reicht für Dunst und Tropfen (spart auf dem Handy)
    const w = Math.max(32, Math.round(innerWidth / 2)), h = Math.max(32, Math.round(innerHeight / 2));
    if (w === W && h === H) return;
    W = w; H = h; hz.width = dr.width = W; hz.height = dr.height = H; fill(); drops = [];
  }
  const most = () => Math.round(clamp(W * H / 6500, 10, 34));
  function spawn(top) {
    const r = 1.4 + Math.random() * Math.random() * 4.2;
    drops.push({ x: Math.random() * W, y: top ? Math.random() * H * 0.25 : Math.random() * H * 0.8, r, max: r * (1.2 + Math.random() * 0.6), hold: 0.4 + Math.random() * 3.5, v: 0, pause: 0, ph: Math.random() * 6.3 });
  }
  function drawDrops(dt) {
    // Spuren laufen langsam wieder zu (nach dem Aufguss schneller)
    hc.globalCompositeOperation = 'source-over'; hc.globalAlpha = Math.min(1, dt * (0.2 + boost * 0.9 + (want > 0 ? 0 : 1.2))); hc.fillStyle = HAZE; hc.fillRect(0, 0, W, H); hc.globalAlpha = 1;
    if (f > 0.55 && want > 0) { acc += dt * (2.4 + boost * 9); while (acc >= 1) { acc--; if (drops.length < most()) spawn(false); } }
    hc.globalCompositeOperation = 'destination-out'; hc.fillStyle = '#000';
    dc.clearRect(0, 0, W, H);
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      let moved = 0;
      if (d.hold > 0) { d.hold -= dt; d.r = Math.min(d.max, d.r + dt * 0.5); }
      else if (d.pause > 0) d.pause -= dt;
      else {
        const vmax = 14 + d.r * 9; d.v += (vmax - d.v) * Math.min(1, dt * 2.5); moved = d.v * dt; d.y += moved; d.x += Math.sin(d.y * 0.06 + d.ph) * 0.12;
        if (Math.random() < dt * 0.8) { d.pause = 0.1 + Math.random() * 0.6; d.v = 0; }   // stockt immer wieder
        d.r -= dt * 0.16;
      }
      if (d.y - d.r > H || d.r < 0.8) { drops.splice(i, 1); continue; }
      const st = d.v > 2 ? Math.min(0.3, d.v / 90) : 0;
      if (moved > 0) { hc.globalAlpha = Math.min(0.9, 0.3 * moved / d.r); hc.beginPath(); hc.ellipse(d.x, d.y, d.r * 0.8, d.r * (1 + st), 0, 0, 6.283); hc.fill(); hc.globalAlpha = 1; }   // die Spur wischt den Dunst etwa zur Hälfte weg
      const g = dc.createRadialGradient(d.x - d.r * 0.25, d.y - d.r * 0.35, d.r * 0.05, d.x, d.y, d.r);
      g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.22, 'rgba(255,255,255,0.18)'); g.addColorStop(0.6, 'rgba(255,250,245,0.04)'); g.addColorStop(0.86, 'rgba(60,50,55,0.10)'); g.addColorStop(1, 'rgba(50,40,45,0.26)');
      dc.fillStyle = g; dc.beginPath(); dc.ellipse(d.x, d.y, d.r, d.r * (1 + st), 0, 0, 6.283); dc.fill();
    }
    hc.globalCompositeOperation = 'source-over';
  }
  function frame(now) {
    raf = 0; const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    if (now - ping > 400) want = 0;   // niemand meldet sich mehr (andere Szene, Sauna außer Reichweite): verfliegen lassen
    f = want > f ? Math.min(want, f + dt / 4) : Math.max(want, f - dt / 2);   // in ~4 s beschlagen, in ~2 s wieder klar
    boost = Math.max(0, boost - dt / 4);
    if (f <= 0 && want <= 0) { el.style.display = 'none'; el.style.opacity = '0'; drops = []; last = 0; fill(); dc.clearRect(0, 0, W, H); return; }
    fit();
    el.style.opacity = (f * (reduced ? 0.6 : 1)).toFixed(3);
    hz.style.opacity = ((blurOk ? 0.34 : 0.58) + (reduced ? 0 : boost * 0.28)).toFixed(3);
    if (!reduced) drawDrops(dt);
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!el) build(); if (raf) return; el.style.display = 'block'; fit(); last = 0; raf = requestAnimationFrame(frame); }
  return {
    set(v) { ping = performance.now(); want = v; if (v > 0 || f > 0) start(); },
    boost() { boost = 1; if (want > 0) { f = Math.min(1, f + 0.35); if (!reduced) for (let i = 0; i < 6 && drops.length < most() + 6; i++) spawn(true); } },
    info: () => ({ level: +f.toFixed(3), want, drops: drops.length, shown: !!el && el.style.display !== 'none', reduced: !!reduced, blur: blurOk }),
  };
}

// ---------------- Fasssauna ----------------
// site: { x, z, y, rot } (rot: Tür zeigt nach (sin rot, cos rot)); player: Spielerobjekt; onFoot(): zu Fuß im Dorf unterwegs?
export function createSauna({ scene, site, things, figBlockers, player, audio, glowTex, softTex, onThing, onFoot = () => true, reduced = false }) {
  const X = site.x, Z = site.z, Y = site.y, dx = Math.sin(site.rot), dz = Math.cos(site.rot);
  const toLocal = (x, z) => { const rx = x - X, rz = z - Z; return { lx: rx * dz - rz * dx, lz: rx * dx + rz * dz }; };
  const toWorld = (lx, lz) => ({ x: X + lx * dz + lz * dx, z: Z - lx * dx + lz * dz });
  const root = new THREE.Group(); root.position.set(X, Y, Z); root.rotation.y = site.rot; scene.add(root);
  const ext = new THREE.Group(), int = new THREE.Group(); root.add(ext, int);
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const warmL = (c, o = {}) => lam(c, { emissive: 0x6a3816, ...o });   // drinnen: vom Ofen angestrahlt
  const box = (w, h, d, mat, x, y, z, parent) => { const m = new THREE.Mesh(boxGeo(w, h, d, mat), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const rnd = seeded(907);

  // Texturen: Dauben (längs), Bretter der Stirnwände (senkrecht)
  const staves = (base, gap) => canvasTex(512, 64, (g, w, h) => { const n = 32, sw = w / n; for (let i = 0; i < n; i++) { const k = 0.86 + rnd() * 0.22; g.fillStyle = `rgb(${Math.round(base[0] * k)},${Math.round(base[1] * k)},${Math.round(base[2] * k)})`; g.fillRect(i * sw, 0, sw, h); g.fillStyle = 'rgba(255,240,210,.10)'; g.fillRect(i * sw + 3, 0, 3, h); g.fillStyle = gap; g.fillRect(i * sw, 0, 1.6, h); for (let k2 = 0; k2 < 3; k2++) { g.fillStyle = 'rgba(70,40,20,.18)'; g.fillRect(i * sw + 4 + rnd() * 8, rnd() * h, 1.2, 6 + rnd() * 18); } } });
  const boards = (base, gap) => { const t = canvasTex(256, 256, (g, w, h) => { const n = 8, bw = w / n; for (let i = 0; i < n; i++) { const k = 0.86 + rnd() * 0.22; g.fillStyle = `rgb(${Math.round(base[0] * k)},${Math.round(base[1] * k)},${Math.round(base[2] * k)})`; g.fillRect(i * bw, 0, bw, h); g.fillStyle = gap; g.fillRect(i * bw, 0, 2, h); if (rnd() < 0.6) { g.fillStyle = 'rgba(70,40,20,.35)'; g.beginPath(); g.ellipse(i * bw + bw / 2, rnd() * h, 3, 5, 0, 0, 7); g.fill(); } } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const staveOut = staves([176, 118, 72], 'rgba(40,22,10,.75)'), staveIn = staves([232, 178, 118], 'rgba(90,50,22,.55)');
  const boardOut = boards([168, 112, 68], 'rgba(40,22,10,.75)'), boardIn = boards([236, 184, 124], 'rgba(90,50,22,.5)');
  const wood = lam(0xffffff, { map: staveOut, side: THREE.DoubleSide }), woodDark = lam(0x7a5030), iron = lam(0x2b2b33), snow = softSnow(lam(0xeef4ff)), snowD = lam(0xeef4ff, { side: THREE.DoubleSide });

  // ---- außen: Fass, Bänder, Böcke, Stirnwände, Tür, Fenster, Vordach, Podest, Schnee, Ofenrohr ----
  const Z0 = -HALF - 0.08, Z1 = HALF + 0.32;   // Dauben stehen hinten etwas, vorn als kleines Vordach über
  { const g = new THREE.CylinderGeometry(R, R, Z1 - Z0, 32, 1, true); g.rotateX(Math.PI / 2); g.translate(0, AY, (Z0 + Z1) / 2); ext.add(new THREE.Mesh(g, wood)); }
  for (const z of [Z0 + 0.12, -0.05, Z1 - 0.2]) { const b = new THREE.Mesh(new THREE.TorusGeometry(R + 0.012, 0.024, 6, 48), iron); b.position.set(0, AY, z); ext.add(b); }
  for (const z of [-1.0, 1.0]) { box(1.75, 0.34, 0.16, woodDark, 0, 0.17, z, ext); for (const s of [-1, 1]) box(0.16, 0.12, 0.2, woodDark, s * 0.8, 0.3, z, ext); }
  const wallShape = (hole) => {
    const s = new THREE.Shape(); s.absarc(0, 0, R - 0.005, 0, Math.PI * 2, false);
    if (hole) { const h = new THREE.Path(); h.moveTo(-DOOR, FY - AY); h.lineTo(DOOR, FY - AY); h.lineTo(DOOR, DOOR_TOP - AY); h.lineTo(-DOOR, DOOR_TOP - AY); h.lineTo(-DOOR, FY - AY); s.holes.push(h); }
    const g = new THREE.ShapeGeometry(s, 24); return g;
  };
  const wallOut = lam(0xffffff, { map: boardOut }), wallIn = warmL(0xffffff, { map: boardIn });
  { const f = new THREE.Mesh(wallShape(true), wallOut); f.position.set(0, AY, HALF); ext.add(f);
    const fi = new THREE.Mesh(wallShape(true).rotateY(Math.PI), wallIn); fi.position.set(0, AY, HALF - 0.012); int.add(fi);
    const b = new THREE.Mesh(wallShape(false).rotateY(Math.PI), wallOut); b.position.set(0, AY, -HALF); ext.add(b);
    const bi = new THREE.Mesh(wallShape(false), wallIn); bi.position.set(0, AY, -HALF + 0.012); int.add(bi); }
  // Türrahmen (zeigt die Wandstärke), Schwelle
  const frame = lam(0x8a5a34);
  for (const s of [-1, 1]) box(0.07, DOOR_TOP - FY + 0.05, 0.12, frame, s * (DOOR + 0.035), (DOOR_TOP + FY) / 2, HALF - 0.01, ext);
  box(DOOR * 2 + 0.14, 0.08, 0.12, frame, 0, DOOR_TOP + 0.04, HALF - 0.01, ext); box(DOOR * 2 + 0.06, 0.05, 0.14, frame, 0, FY - 0.02, HALF - 0.01, ext);
  // offene Tür (nach außen geschwenkt) mit Glasfeld und Griff
  const door = new THREE.Group(); door.position.set(DOOR, FY, HALF + 0.03); door.rotation.y = 2.3; ext.add(door);
  { const dw = DOOR * 2 - 0.02, dh = DOOR_TOP - FY - 0.03;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.05), lam(0xffffff, { map: boardOut })); panel.position.set(-dw / 2, dh / 2, 0); door.add(panel);
    for (const y of [0.25, dh - 0.25]) box(dw - 0.04, 0.09, 0.07, frame, -dw / 2, y, 0, door);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.52), new THREE.MeshBasicMaterial({ color: 0x3a3048 })); glass.position.set(-dw / 2, dh - 0.62, 0.028); door.add(glass);
    const glass2 = glass.clone(); glass2.rotation.y = Math.PI; glass2.position.z = -0.028; door.add(glass2);
    box(0.04, 0.16, 0.05, lam(0xc9a24a), -dw + 0.1, dh * 0.5, 0.05, door); }
  // rundes Fensterchen links der Tür: warm von innen
  const winMat = new THREE.MeshBasicMaterial({ color: hot(0xffb05a, 1.5) });
  { const w = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), winMat); w.position.set(-0.74, AY + 0.24, HALF + 0.006); w.userData.dyn = true; ext.add(w);
    const wf = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 6, 20), frame); wf.position.copy(w.position); ext.add(wf);
    box(0.36, 0.02, 0.025, frame, -0.74, AY + 0.24, HALF + 0.012, ext); box(0.02, 0.36, 0.025, frame, -0.74, AY + 0.24, HALF + 0.012, ext);
    const wi = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), new THREE.MeshBasicMaterial({ color: 0x1c2850 })); wi.rotation.y = Math.PI; wi.position.set(-0.74, AY + 0.24, HALF - 0.02); int.add(wi); }   // innen: Nacht draußen
  // Podest vor der Tür
  for (let i = 0; i < 6; i++) box(0.22, 0.06, 0.78, lam(i % 2 ? 0x9a6a40 : 0x8e603a), -0.6 + i * 0.24, 0.15, HALF + 0.44, ext);
  for (const s of [-1, 1]) box(0.08, 0.12, 0.78, woodDark, s * 0.66, 0.06, HALF + 0.44, ext);
  // Schnee: Kappe auf dem Fass, Häufchen auf dem Vordach und am Podest
  { const g = new THREE.CylinderGeometry(R + 0.05, R + 0.05, Z1 - Z0 + 0.04, 26, 1, true, Math.PI - 0.95, 1.9); g.rotateX(Math.PI / 2); g.translate(0, AY, (Z0 + Z1) / 2); ext.add(new THREE.Mesh(g, snowD)); }
  for (let i = 0; i < 7; i++) { const z = Z0 + 0.3 + i * (Z1 - Z0 - 0.6) / 6, m = new THREE.Mesh(snowLump(i), snow); m.scale.set(0.36 + rnd() * 0.2, 0.09 + rnd() * 0.05, 0.3 + rnd() * 0.16); m.position.set((rnd() - 0.5) * 0.3, AY + R + 0.05, z); m.rotation.y = i * 2.1; ext.add(m); }   // Unterkante über der Innendecke
  for (const [x, z, s] of [[-0.95, HALF + 0.9, 0.32], [0.95, HALF + 0.75, 0.26], [-1.2, -0.6, 0.36], [1.25, 0.4, 0.3], [0.2, -HALF - 0.4, 0.34]]) { const m = new THREE.Mesh(snowLump(Math.round(s * 40)), snow); m.scale.set(s * 1.25, s * 0.45, s * 0.9); m.position.set(x, -0.02, z); m.rotation.y = x * 2 + z; ext.add(m); }
  // Ofenrohr durchs Dach mit Hütchen
  const PZ = -1.12;
  { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.64, 12), iron); p.position.set(0, AY + R + 0.3, PZ); ext.add(p);   // beginnt über der Innendecke
    const pi = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, AY + RI - (FY + 0.98), 12), lam(0x5a5a64, { emissive: 0x4a2810 })); pi.position.set(0, (AY + RI + FY + 0.98) / 2, PZ); int.add(pi);   // drinnen vom Ofen angestrahlt
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 12), iron); cap.position.set(0, AY + R + 0.72, PZ); ext.add(cap);
    box(0.02, 0.1, 0.02, iron, 0.1, AY + R + 0.64, PZ, ext); box(0.02, 0.1, 0.02, iron, -0.1, AY + R + 0.64, PZ, ext);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 12), iron); col.position.set(0, AY + R + 0.02, PZ); ext.add(col);
    const sc = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), snow); sc.scale.set(0.14, 0.04, 0.14); sc.position.set(0, AY + R + 0.79, PZ); ext.add(sc); }
  // warmes Licht: Schein an Tür und Fenster, Lichtfleck davor
  const glows = [];
  const glow = (parent, x, y, z, sx, sy, o, c = 0xffa050) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(x, y, z); sp.scale.set(sx, sy, 1); sp.userData.o = o; parent.add(sp); glows.push(sp); return sp; };
  glow(ext, 0, AY - 0.1, HALF + 0.3, 1.7, 2.4, 0.26); glow(ext, -0.74, AY + 0.24, HALF + 0.12, 0.9, 0.9, 0.45);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa050, 0.8), transparent: true, opacity: 0.36, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  pool.position.set(0, 0.06, HALF + 1.3); ext.add(pool);
  // Rauch aus dem Rohr
  const smoke = [];
  for (let k = 0; k < 5; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xd6deee, transparent: true, opacity: 0, depthWrite: false })); sp.userData.ph = k / 5; ext.add(sp); smoke.push(sp); }

  // ---- innen: Wand mit Ofenschein, Lattenrost, Bänke in zwei Stufen, Ofen mit Steinen, Kübel mit Kelle, Lampe, Thermometer, Handtuch ----
  { const g = new THREE.CylinderGeometry(RI, RI, HALF * 2 - 0.02, 32, 6, true); g.rotateX(Math.PI / 2); g.translate(0, AY, 0);
    const P = g.attributes.position, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const d = Math.hypot(P.getX(i), P.getY(i) - (FY + 0.7), P.getZ(i) + 1.1), k = 1 / (1 + (d / 1.3) ** 2), b = 0.5 + 0.75 * k; col[i * 3] = 1.0 * b; col[i * 3 + 1] = 0.74 * b; col[i * 3 + 2] = 0.5 * b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const shell = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: staveIn, vertexColors: true, side: THREE.BackSide })); shell.userData.dyn = true; int.add(shell); }
  const slat = warmL(0xe8bb80), slatD = warmL(0xc8945c), post = warmL(0xb07c4a);
  for (let i = 0; i < 6; i++) box(0.13, 0.03, HALF * 2 - 0.1, i % 2 ? slat : slatD, -0.4 + i * 0.16, FY - 0.015, 0, int);   // Lattenrost
  const BZ0 = -1.38, BZ1 = 1.0, BL = BZ1 - BZ0, BC = (BZ0 + BZ1) / 2;
  for (const s of [-1, 1]) {
    for (const x of [0.46, 0.56]) box(0.085, 0.035, BL, slat, s * x, FY + 0.4, BC, int);                 // untere Stufe
    for (const x of [0.67, 0.77, 0.87, 0.96]) box(0.085, 0.035, BL, slat, s * x, FY + 0.78, BC, int);    // obere Bank
    for (const z of [BZ0 + 0.1, BC, BZ1 - 0.1]) { box(0.04, 0.4, 0.07, post, s * 0.45, FY + 0.2, z, int); box(0.04, 0.38, 0.07, post, s * 0.65, FY + 0.58, z, int); box(0.2, 0.04, 0.07, post, s * 0.55, FY + 0.37, z, int); box(0.32, 0.04, 0.07, post, s * 0.8, FY + 0.75, z, int); }
    box(0.04, 0.42, BL, warmL(0xb88452), s * 0.44, FY + 0.19, BC, int);   // Blende unter der Stufe
    box(0.05, 0.1, BL, slatD, s * 0.99, FY + 1.12, BC, int);              // Rückenlehne an der Wand
  }
  // Handtuch auf der oberen Bank
  { const t = canvasTex(64, 64, (g, w) => { g.fillStyle = '#f4efe6'; g.fillRect(0, 0, w, w); g.fillStyle = '#c8352b'; g.fillRect(0, 10, w, 6); g.fillRect(0, 48, w, 6); });
    const tw = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.5), warmL(0xffffff, { map: t })); tw.position.set(-0.8, FY + 0.82, 0.35); tw.rotation.y = 0.15; int.add(tw); }
  // Saunaofen mit Steinkorb
  const stove = new THREE.Group(); stove.position.set(0, FY, -1.1); int.add(stove);
  for (const [lx, lz] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) box(0.05, 0.12, 0.05, iron, lx, 0.06, lz, stove);
  box(0.5, 0.5, 0.42, iron, 0, 0.37, 0, stove); box(0.54, 0.04, 0.46, lam(0x3d3d48), 0, 0.63, 0, stove);
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.13), new THREE.MeshBasicMaterial({ color: hot(0xff7a20, 1.9) })); fire.position.set(0, 0.28, 0.212); fire.userData.dyn = true; stove.add(fire);
  for (const bx of [-0.09, 0, 0.09]) box(0.016, 0.15, 0.02, iron, bx, 0.28, 0.218, stove);
  for (const [cx, cz] of [[-0.22, -0.18], [0.22, -0.18], [-0.22, 0.18], [0.22, 0.18]]) box(0.025, 0.34, 0.025, iron, cx, 0.82, cz, stove);
  for (const y of [0.78, 0.98]) { box(0.47, 0.02, 0.02, iron, 0, y, -0.18, stove); box(0.47, 0.02, 0.02, iron, 0, y, 0.18, stove); box(0.02, 0.02, 0.38, iron, -0.22, y, 0, stove); box(0.02, 0.02, 0.38, iron, 0.22, y, 0, stove); }
  const stoneMats = [lam(0x6c6f78), lam(0x585a63), lam(0x7d7a74), lam(0x4a4c55)], hotStone = new THREE.MeshBasicMaterial({ color: hot(0xff5a1e, 0.85) });
  const stones = new THREE.Group(); stones.userData.dyn = true; stove.add(stones);
  for (let i = 0; i < 22; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.17, y = 0.7 + (i / 22) * 0.26 + rnd() * 0.04; const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055 + rnd() * 0.03, 0), i % 5 === 2 ? hotStone : stoneMats[i % 4]); s.position.set(Math.cos(a) * r, y, Math.sin(a) * r * 0.85); s.rotation.set(rnd() * 3, rnd() * 3, 0); stones.add(s); }
  box(0.5, 0.02, 0.06, iron, 0, 0.66, 0.3, stove);   // Schutzgitter vorn
  const fireGlow = glow(stove, 0, 0.3, 0.42, 1.0, 0.7, 0.7, 0xff7a30), stoneGlow = glow(stove, 0, 0.9, 0.05, 0.9, 0.6, 0.35, 0xff6a30);
  const fpool = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xff8a3a, 0.9), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); fpool.position.set(0, 0.02, 0.55); stove.add(fpool);
  // Kübel mit Kelle auf der unteren Stufe rechts
  const bucket = new THREE.Group(); bucket.position.set(0.52, FY + 0.42, -0.62); int.add(bucket);
  { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.2, 14, 1, true), warmL(0xa8703c, { side: THREE.DoubleSide })); b.position.y = 0.1; bucket.add(b);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(0.1, 14).rotateX(-Math.PI / 2), warmL(0x7a4a28)); bot.position.y = 0.01; bucket.add(bot);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6aa0c8 })); water.position.y = 0.15; bucket.add(water);
    for (const y of [0.04, 0.16]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(y < 0.1 ? 0.104 : 0.118, 0.008, 5, 20).rotateX(Math.PI / 2), lam(0xc9a24a)); ring.position.y = y; bucket.add(ring); } }
  const ladle = new THREE.Group(); ladle.userData.dyn = true; int.add(ladle);
  { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.5, 6), warmL(0xd0a070)); h.position.y = 0.25; ladle.add(h);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.06, 10), warmL(0xa8703c)); cup.position.set(0, 0, 0.03); ladle.add(cup); }
  const ladleRest = { p: new THREE.Vector3(0.5, FY + 0.52, -0.6), rx: -0.35, rz: 0.25 }, ladleUse = { p: new THREE.Vector3(0.14, FY + 1.05, -1.1), rx: 0, rz: -1.15 };   // über den Steinen, Stiel zur Bankseite
  const poseLadle = (k) => { ladle.position.lerpVectors(ladleRest.p, ladleUse.p, k); ladle.rotation.set(ladleRest.rx + (ladleUse.rx - ladleRest.rx) * k, 0, ladleRest.rz + (ladleUse.rz - ladleRest.rz) * k); };
  poseLadle(0);
  // Lampe hinten an der Decke, Thermometer an der Rückwand
  { const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8, 0, 6.283, 0, Math.PI / 2).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: hot(0xffc070, 1.8) })); lampM.position.set(0, AY + 0.9, -1.3); int.add(lampM);
    box(0.2, 0.03, 0.05, warmL(0x8a5a34), 0, AY + 0.92, -1.3, int);
    const th = canvasTex(64, 64, (g, w) => { g.fillStyle = '#f3e6cc'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 2, 0, 7); g.fill(); g.strokeStyle = '#6a4326'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#c8352b'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('90°', w / 2, w / 2 + 2); });
    const tm = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), new THREE.MeshBasicMaterial({ map: th, color: hot(0xffffff, 0.95) })); tm.position.set(-0.55, AY + 0.3, -HALF + 0.03); int.add(tm); }
  glow(int, 0, AY + 0.8, -1.3, 1.1, 0.8, 0.4, 0xffb25a); glow(int, 0, AY, 0.1, 3.4, 2.6, 0.22, 0xff9a50);
  // Dampf beim Aufguss
  const steam = [];
  for (let k = 0; k < 10; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xfff6ee, transparent: true, opacity: 0, depthWrite: false })); sp.userData.t = 1; int.add(sp); steam.push(sp); }

  mergeStatic(ext); mergeStatic(int);

  // ---- Aufguss (Ding drinnen), Ausweichkreis für Dorfbewohner, Zustand ----
  const fog = createFog({ reduced });
  const stoneW = toWorld(0, -1.1);
  let n = 0, cool = 0, use = 0, inT = 0, told = false, near = true;
  const aufguss = () => {
    if (cool > 0) return false;
    cool = 2.6; use = 1e-6; n++;
    const zisch = () => audio?.from?.('sauna', root, () => audio.whoosh()); zisch(); setTimeout(zisch, 260);   // Zischen auf den heißen Steinen
    for (const [i, sp] of steam.entries()) { sp.userData.t = -i * 0.06; sp.userData.x = (rnd() - 0.5) * 0.2; sp.userData.z = -1.1 + (rnd() - 0.5) * 0.2; }
    fog.boost();
    onThing?.('sauna-aufguss', { n });
    return true;
  };
  const thing = { x: stoneW.x, z: stoneW.z, see: { x: stoneW.x, z: stoneW.z }, w: 0.8, r: 1.9, label: '🪣 Aufguss machen', gone: true, action: () => aufguss() };
  things.push(thing);
  figBlockers?.push({ x: X, z: Z, r: 2.3 });

  const ctl = {
    place: { x: X, z: Z, y: Y, rot: site.rot, fx: dx, fz: dz, door: toWorld(0, HALF + 0.3), start: site.start, stove: stoneW },
    dip: 0, inside: false, thing,
    collide() {
      if (Math.abs(player.x - X) > 3.2 || Math.abs(player.z - Z) > 3.2) return;
      const { lx, lz } = toLocal(player.x, player.z), q = saunaPush(lx, lz);
      if (q) { const w = toWorld(q.lx, q.lz); player.x = w.x; player.z = w.z; }
    },
    tick(t, dt) {
      const { lx, lz } = toLocal(player.x, player.z), d = Math.hypot(lx, lz);
      const nr = d < 40; if (nr !== near) { near = nr; int.visible = nr; }
      const inRoom = onFoot() && saunaInside(lx, lz);
      ctl.dip += ((inRoom ? SAUNA_DIP : 0) - ctl.dip) * Math.min(1, dt * 6);
      ctl.inside = inRoom; thing.gone = !inRoom;
      inT = inRoom ? inT + dt : 0;
      if (inRoom && !told) { told = true; onThing?.('sauna'); }   // einmal je Besuch
      if (!inRoom && d > 4) told = false;
      if (inRoom || d < 12) fog.set(inRoom && inT > 3 ? 1 : 0);   // nach ~3 s drinnen läuft der Bildschirm an
      cool = Math.max(0, cool - dt);
      if (!near) return;
      // Ofen flackert, Rauch steigt, Kelle und Dampf beim Aufguss
      const fl = 0.85 + 0.1 * Math.sin(t * 11) + 0.06 * Math.sin(t * 27);
      fireGlow.material.opacity = 0.7 * fl; fpool.material.opacity = 0.5 * fl; fire.material.color.copy(hot(0xff7a20, 1.6 + fl * 0.4)); stoneGlow.material.opacity = 0.3 * fl + (use > 0 ? 0.25 : 0);
      winMat.color.copy(hot(0xffb05a, 1.35 + 0.15 * fl));
      for (const s of smoke) { const ph = (t * 0.12 + s.userData.ph) % 1; s.position.set(Math.sin(t * 0.6 + s.userData.ph * 9) * 0.1 + ph * 0.4, AY + R + 0.8 + ph * 2.6, PZ - ph * 0.3); const sc = 0.3 + ph * 1.2; s.scale.set(sc, sc, 1); s.material.opacity = (1 - ph) * Math.min(1, ph * 5) * 0.38; }
      if (use > 0) { use += dt / 1.3; const k = use >= 1 ? 0 : Math.sin(Math.min(1, use) * Math.PI); poseLadle(Math.min(1, k * 1.6)); if (use >= 1) use = 0; }
      for (const sp of steam) { const u = sp.userData; if (u.t >= 1) { sp.material.opacity = 0; continue; } u.t += dt / 2.2; if (u.t < 0) continue; sp.position.set(u.x + Math.sin(t * 3 + u.x * 20) * 0.05, FY + 0.95 + u.t * 1.0, u.z + u.t * 0.5); sp.scale.setScalar(0.2 + u.t * 1.1); sp.material.opacity = Math.sin(u.t * Math.PI) * 0.55; }
    },
    aufguss,
    info: () => ({ inside: ctl.inside, dip: +ctl.dip.toFixed(3), inT: +inT.toFixed(2), n, fog: fog.info() }),
  };
  return ctl;
}
