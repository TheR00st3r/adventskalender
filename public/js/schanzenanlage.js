// Alles rund um die Sprungschanze (skisprung.js), was nicht Bahn oder Spiel ist: Turm mit gläsernem Aufzug und Starthaus, Schrägaufzug vom Auslauf hinauf,
// Auslauf mit Bande und Zieltor, Tribünen mit Zuschauern, Kampfrichterturm und Anzeigetafel. Flutlicht und präparierter Schnee kommen aus skihang.js.
// Koordinaten wie dort: s = Meter hangaufwärts, q = Meter neben der Bahnmitte (+q = Osten). Gefahren wird in skisprung.js, hier stehen nur Lage und Bewegung der Kabinen.
import * as THREE from 'three';
import { compactFigure } from './figmerge.js';

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SNOW = 0xf2f6fc, STEEL = 0x8e97ab, DARK = 0x4a5168, RED = 0xc4262e, WOOD = 0x8a5a34, PLANK = 0xa8723e;
// Maße: Turm hinter dem Startbalken, Schrägaufzug mit zwei Spuren, halbe Breite des Auslaufs, Lücke in der Bande zum Aufzug
export const TURM = { s: 172.4, r: 1.8 };
export const SCHRAEG = { s0: 25, s1: 156, q: [17, 19.4], T: 15 };
export const AUSLAUF = { half: 13, s0: 5, s1: 46, gap: [20.5, 26] };
export const TOP = 5;   // Zeilen der Rekordtafel
export const outHalf = (s, half) => half + 1.2 + (AUSLAUF.half - half - 1.2) * (1 - ss(30, 48, s));   // Bande: am Hang eng, im Auslauf weit

export function createAnlage({ grp, WJ, W, heightAt, JUMP, platY, bake, cvs, playerBlockers, buildVillager, say, audio, glowTex, fmtM, wann }) {
  const at = (s, q) => W(s, WJ + q), gy = (s, q) => { const p = at(s, q); return heightAt(p.x, p.z); };
  const parts = [], lit = [], glass = [], halo = [];   // zusammengebacken: beleuchtet, selbstleuchtend, Glas; Lichthöfe als Punkte
  const box = (w, h, d, s, y, q, c, to = parts, ry = 0, rx = 0) => { const p = at(s, q), g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); to.push([g.translate(p.x, y, p.z), c]); };   // w quer, h hoch, d längs der Bahn; rx = mit dem Hang geneigt
  const rod = (r, h, s, y, q, c) => { const p = at(s, q); parts.push([new THREE.CylinderGeometry(r, r, h, 8).translate(p.x, y, p.z), c]); };
  const block = (s, q, r) => { const p = at(s, q); playerBlockers.push({ x: p.x, z: p.z, r }); };
  const bulb = (s, y, q) => { const p = at(s, q); halo.push(p.x, y, p.z); };
  const sheet = (w, h, tex, s, y, q, ry = 0) => { const p = at(s, q), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, fog: false })); m.position.set(p.x, y, p.z); m.rotation.y = ry; grp.add(m); return m; };
  const text = (w, h, bg, draw) => cvs(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; draw(c); });

  // ---------------- Turm: Stahlgerüst mit Glas um den Aufzug, oben das Starthaus ----------------
  const T = TURM, base = gy(T.s, 0), top = platY;
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.22, top - base + 0.6, 0.22, T.s + b * T.r, (top + base) / 2 - 0.3, a * T.r, STEEL);
  for (let y = base + 2.9; y < top - 0.5; y += 2.9) {   // Ringe; unten bleibt die Tür frei
    for (const a of [-1, 1]) { box(0.12, 0.14, T.r * 2, T.s, y, a * T.r, STEEL); box(T.r * 2, 0.14, 0.12, T.s + a * T.r, y, 0, STEEL); }
    lit.push([new THREE.BoxGeometry(0.05, 0.05, T.r * 2).translate(at(T.s, T.r + 0.09).x, y, at(T.s, 0).z), 0xbfe0ff]);
  }
  for (const a of [-1, 1]) box(T.r * 2, top - base - 0.3, 0.04, T.s + a * T.r, (top + base) / 2, 0, 0xa8d4ff, glass);
  box(0.04, top - base - 0.3, T.r * 2, T.s, (top + base) / 2, -T.r, 0xa8d4ff, glass);
  box(0.04, top - base - 3.0, T.r * 2, T.s, (top + base) / 2 + 1.35, T.r, 0xa8d4ff, glass);
  box(T.r * 2 + 0.7, 0.3, T.r * 2 + 0.7, T.s, base + 0.02, 0, DARK);
  { const s0 = JUMP.sTop + 4.9, s1 = T.s + T.r + 0.5, mid = (s0 + s1) / 2, d = s1 - s0, hw = 2.7;   // Starthaus: vorn zur Schanze offen, Fensterband ringsum
    for (const a of [-1, 1]) { box(hw - T.r, 0.24, d, mid, top - 0.14, a * (hw + T.r) / 2, WOOD); box(0.14, 1.0, d, mid, top + 0.45, a * hw, RED); box(0.14, 0.5, d, mid, top + 2.75, a * hw, RED); box(0.05, 1.35, d - 0.2, mid, top + 1.7, a * hw, 0xffdf9e, lit);
      for (let s = s0; s <= s1 + 0.01; s += d / 4) box(0.18, 3.0, 0.16, s, top + 1.45, a * hw, SNOW); }
    box(T.r * 2, 0.24, T.s - T.r - s0, (s0 + T.s - T.r) / 2, top - 0.14, 0, WOOD);
    box(hw * 2, 3.0, 0.14, s1, top + 1.45, 0, RED); for (const a of [-1, 1]) box(hw - 1.5, 3.0, 0.14, s0, top + 1.45, a * (hw + 1.5) / 2, RED);
    box(3.0, 0.6, 0.14, s0, top + 2.65, 0, RED);
    box(hw * 2 + 1.0, 0.24, d + 1.0, mid, top + 3.1, 0, DARK); box(hw * 2 + 1.1, 0.3, d + 1.1, mid, top + 3.36, 0, SNOW);
    rod(0.05, 3.2, mid, top + 5.0, 0, STEEL); { const p = at(mid, 0); lit.push([new THREE.SphereGeometry(0.16, 8, 6).translate(p.x, top + 6.7, p.z), 0xff5040]); }
    bulb(mid, top + 6.7, 0); bulb(s0 - 0.3, top + 2.2, 0);
    const tex = text(512, 96, '#c4262e', (c) => { c.fillStyle = '#fff'; c.font = 'bold 62px system-ui, sans-serif'; c.fillText('❄ START ❄', 256, 52); }); sheet(2.9, 0.54, tex, s0 - 0.09, top + 2.65, 0); }
  for (const b of [-1, 0, 1]) block(T.s + b * 1.1, 0, 1.5);
  { const tex = text(512, 128, '#2a3a6e', (c) => { c.fillStyle = '#fff'; c.font = 'bold 58px system-ui, sans-serif'; c.fillText('🛗 Zum Start', 256, 68); }); sheet(2.6, 0.65, tex, T.s, base + 3.0, T.r + 0.14, Math.PI / 2); }

  // Kabine: Ursprung am Boden innen; zwei Glastüren nach Osten, zur Schanze hin offen
  const cabin = (w, h, d, roof) => {
    const p = [], g = new THREE.Group(), add = (a, b, c, x, y, z, col) => p.push([new THREE.BoxGeometry(a, b, c).translate(x, y, z), col]);
    add(w, 0.12, d, 0, -0.06, 0, DARK); add(w, 0.1, d, 0, h, 0, roof); add(w + 0.1, 0.06, d + 0.1, 0, h + 0.08, 0, SNOW);
    for (const a of [-1, 1]) for (const b of [-1, 1]) add(0.09, h, 0.09, a * (w / 2 - 0.05), h / 2, b * (d / 2 - 0.05), STEEL);
    for (const a of [-1, 1]) add(w, 0.06, 0.06, 0, 1.02, a * (d / 2 - 0.08), STEEL);
    add(0.06, 0.06, d, -w / 2 + 0.08, 1.02, 0, STEEL);
    g.add(new THREE.Mesh(bake(p), solid)); const l = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.03, d * 0.6), glowM); l.position.y = h - 0.07; g.add(l);
    grp.add(g); return g;
  };
  const solid = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), glowM = new THREE.MeshBasicMaterial({ color: 0xfff0c0, fog: false });
  const glassM = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
  const lift = cabin(3.0, 2.5, 3.0, STEEL), lp = at(T.s, 0); lift.position.set(lp.x, base + 0.2, lp.z);
  const doors = [-1, 1].map((k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.3, 1.5), new THREE.MeshLambertMaterial({ color: 0x7fb4e6, transparent: true, opacity: 0.55 })); m.position.set(1.5, 1.2, k * 0.75); m.userData.k = k; lift.add(m); return m; });
  const tower = { y: 0, to: 0, door: 1 };   // y: 0 unten … 1 oben

  // ---------------- Schrägaufzug: zwei Kabinen gegenläufig auf eigenen Spuren, Boden immer waagerecht ----------------
  const L = SCHRAEG, N = L.s1 - L.s0 + 8, raw = [];
  for (let i = 0; i <= N; i++) { const s = L.s0 - 4 + i; raw.push(Math.max(gy(s, L.q[0] - 1), gy(s, L.q[0] + 1.2), gy(s, L.q[1] + 1)) + 0.55); }
  const rail = raw.map((_, i) => { let m = -1e9, a = 0, n = 0; for (let k = -6; k <= 6; k++) { const v = raw[i + k]; if (v !== undefined) { a += v; n++; } } m = a / n; return Math.max(m, raw[i]); });
  const railY = (s) => { const f = Math.max(0, Math.min(N - 0.001, s - L.s0 + 4)), i = Math.floor(f); return rail[i] + (rail[i + 1] - rail[i]) * (f - i); };
  const slope = (s) => (railY(s + 1.5) - railY(s - 1.5)) / 3;
  for (let s = L.s0 - 3; s < L.s1 + 3; s += 2) {
    const y0 = railY(s), y1 = railY(s + 2), a = Math.atan2(y1 - y0, 2), len = Math.hypot(2, y1 - y0) + 0.05, sm = s + 1;
    const beam = (w, h, q, dy, c) => { const p = at(sm, q), g = new THREE.BoxGeometry(w, h, len); g.rotateX(a); parts.push([g.translate(p.x, (y0 + y1) / 2 + dy, p.z), c]); };
    for (const c of L.q) for (const o of [-0.7, 0.7]) beam(0.1, 0.14, c + o, 0, STEEL);
    beam(4.4, 0.08, (L.q[0] + L.q[1]) / 2, -0.12, DARK);
    if (Math.round((s - L.s0 + 3) / 2) % 3 === 0) for (const o of [L.q[0] - 0.9, L.q[1] + 0.9]) { const g = gy(sm, o), h = (y0 + y1) / 2 - g + 0.4; if (h > 0.15) rod(0.12, h, sm, g + h / 2 - 0.4, o, DARK); }
    if (Math.round((s - L.s0 + 3) / 2) % 4 === 0) { const p = at(sm, L.q[0] - 1.2); lit.push([new THREE.BoxGeometry(0.1, 0.1, 0.1).translate(p.x, (y0 + y1) / 2 + 0.05, p.z), 0xffe2a0]); }
  }
  for (let s = L.s0; s <= L.s1; s += 1.6) { block(s, L.q[0], 1.1); block(s, L.q[1], 1.1); }
  const cars = L.q.map((q, i) => { const g = cabin(1.9, 2.3, 2.7, i ? 0x2f7de0 : RED); return { q, g }; });
  const carFloor = (s) => railY(s) + 0.32 + 1.3 * Math.abs(slope(s));   // steil: höher, sonst stieße die Bergkante des Bodens an die Schienen
  const incline = { p: 0, to: 0, car: 0 };   // p: 0 = rote Kabine unten, 1 = rote Kabine oben
  const carS = (i) => { const k = ss(0, 1, incline.p); return L.s0 + (L.s1 - L.s0) * (i ? 1 - k : k); };
  // Stationen: Dach auf vier Pfosten hinter dem Gleisende, Schild zur Bahn hin
  for (const [s, dir, label] of [[L.s0, -1, '🚠 Zur Schanze'], [L.s1, 1, '🚠 Ins Tal']]) {
    const y = railY(s), qm = (L.q[0] + L.q[1]) / 2, roof = y + 3.7;
    for (const a of [-1, 1]) for (const b of [-2.1, 2.1]) { const q = qm + a * 2.75, g = gy(s + b, q); box(0.2, roof - g + 0.3, 0.2, s + b, (roof + g) / 2 - 0.15, q, WOOD); block(s + b, q, 0.22); }
    box(6.6, 0.22, 5.4, s, roof, qm, RED); box(6.8, 0.32, 5.6, s, roof + 0.27, qm, SNOW);
    box(5.4, 0.5, 0.3, s + dir * 2.4, y + 0.25, qm, DARK); for (const o of [0, 1]) box(0.55, 0.22, 2.4, s, gy(s, L.q[0] - 1.6 - o * 0.5) + 0.3 - o * 0.2, L.q[0] - 1.35 - o * 0.5, PLANK);
    const tex = text(512, 112, '#2a3a6e', (c) => { c.fillStyle = '#fff'; c.font = 'bold 60px system-ui, sans-serif'; c.fillText(label, 256, 60); }); sheet(4.0, 0.88, tex, s, roof - 0.55, qm - 2.9, -Math.PI / 2);
    bulb(s, roof - 0.3, qm);
  }

  // ---------------- Auslauf: Bande, Sturzlinie mit Zieltor, Anzeigetafel ----------------
  const A = AUSLAUF, ADS = ['#c4262e', '#2a62d6', '#2f9e66', '#f0a020'], line = [];
  for (let s = A.s1; s > A.s0 + 4.7; s -= 1.5) line.push(s);
  { const seg = (s, q, ry, len, k) => { const y = gy(s, q), rise = ry ? 0 : gy(s + 0.75, q) - gy(s - 0.75, q), rx = Math.atan2(rise, 1.5), l = Math.hypot(len, rise); box(0.22, 1.1, l, s, y + 0.42, q, new THREE.Color(ADS[(k >> 2) % 4]).getHex(), parts, ry, rx); box(0.28, 0.1, l, s, y + 0.98, q, SNOW, parts, ry, rx); block(s, q, 0.75); };
    line.forEach((s, k) => { for (const a of [-1, 1]) { if (a > 0 && s > A.gap[0] && s < A.gap[1]) continue; seg(s, a * outHalf(s, JUMP.half), 0, 1.55, k); } });
    const arc = (k) => [A.s0 + 4 - Math.sin(k / 14 * Math.PI) * 4, -Math.cos(k / 14 * Math.PI) * A.half];   // vorn im Bogen geschlossen
    for (let k = 0; k < 14; k++) { const [s0, q0] = arc(k), [s1, q1] = arc(k + 1); seg((s0 + s1) / 2, (q0 + q1) / 2, Math.atan2(q1 - q0, s0 - s1), Math.hypot(q1 - q0, s1 - s0) + 0.1, k * 2); } }
  { const s = 34, y = gy(s, 0), hw = outHalf(s, JUMP.half) - 0.5;   // Zieltor über der Sturzlinie
    for (const a of [-1, 1]) { const g = gy(s, a * hw); box(0.7, 5.6, 0.7, s, g + 2.7, a * hw, RED); box(0.8, 0.16, 0.8, s, g + 5.6, a * hw, SNOW); block(s, a * hw, 0.6); bulb(s, g + 5.2, a * hw); }
    box(hw * 2 + 0.7, 1.15, 0.5, s, y + 5.0, 0, RED); box(hw * 2 + 0.8, 0.14, 0.6, s, y + 5.64, 0, SNOW);
    const tex = text(1024, 80, '#c4262e', (c) => { c.fillStyle = '#fff'; c.font = 'bold 56px system-ui, sans-serif'; c.fillText('❄  ADVENTSDORF · SKISPRUNG  ❄', 512, 43); });
    for (const f of [1, -1]) sheet(13, 1.0, tex, s - f * 0.27, y + 5.0, 0, f > 0 ? 0 : Math.PI);
    box(hw * 2, 0.05, 0.35, s, y + 0.05, 0, 0x2f9e66); }
  // Anzeigetafel hinter der Bande, von der ganzen Bahn aus zu lesen; hinten der Gruß an alle, die vom Dorf kommen
  const BS = -3, by = gy(BS, 0), cnv = document.createElement('canvas'); cnv.width = 1024; cnv.height = 512;
  const btex = new THREE.CanvasTexture(cnv); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 4;
  for (const a of [-1, 1]) { box(0.35, 7.6, 0.35, BS, by + 3.5, a * 4.3, STEEL); block(BS, a * 4.3, 0.4); bulb(BS + 0.6, by + 7.5, a * 4.3); }
  box(9.6, 4.9, 0.3, BS, by + 5.0, 0, DARK); box(9.8, 0.22, 0.6, BS, by + 7.55, 0, SNOW);
  sheet(9.2, 4.6, btex, BS + 0.17, by + 5.0, 0, Math.PI);
  sheet(9.2, 4.6, text(1024, 512, '#2a3a6e', (c) => { c.fillStyle = '#fff'; c.font = 'bold 150px Georgia, serif'; c.fillText('Skisprung', 512, 190); c.font = '64px system-ui, sans-serif'; c.fillText('🚠 Aufzug zur Schanze →', 512, 360); }), BS - 0.17, by + 5.0, 0);
  let shown = '';
  function board(big, sub = '', color = '#ffd25a') {
    if (shown === big + sub) return; shown = big + sub; const c = cnv.getContext('2d'); c.fillStyle = '#0a1024'; c.fillRect(0, 0, 1024, 512); c.fillStyle = '#c4262e'; c.fillRect(0, 0, 1024, 84);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = 'bold 50px system-ui, sans-serif'; c.fillText('ADVENTSDORF · K 70', 512, 45);
    c.fillStyle = color; let f = 210; do c.font = `900 ${f}px system-ui, sans-serif`; while (c.measureText(big).width > 960 && (f -= 10) > 60); c.fillText(big, 512, 255);
    c.fillStyle = '#cfe0ff'; c.font = '56px system-ui, sans-serif'; c.fillText(sub, 512, 430); btex.needsUpdate = true;
  }

  // Zwischenstand des Wettkampfs: rows = [[Name, Weite als Text, ich?]], der Erste oben
  function table(head, rows) {
    const key = head + JSON.stringify(rows); if (shown === key) return; shown = key; const c = cnv.getContext('2d'); c.fillStyle = '#0a1024'; c.fillRect(0, 0, 1024, 512); c.fillStyle = '#c4262e'; c.fillRect(0, 0, 1024, 84);
    c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 50px system-ui, sans-serif'; c.fillText(head, 512, 45); c.font = 'bold 62px system-ui, sans-serif';
    rows.forEach(([n, d, me], i) => { const y = 142 + i * 100; if (me) { c.fillStyle = '#24407a'; c.fillRect(20, y - 47, 984, 94); } c.fillStyle = me ? '#ffd25a' : '#cfe0ff'; c.textAlign = 'left'; c.fillText(i + 1 + '.  ' + n, 56, y); c.textAlign = 'right'; c.fillText(d, 968, y); });
    btex.needsUpdate = true;
  }

  // Rekordtafel zwischen Tribüne und Talstation, von beiden Seiten zu lesen: am Weg vom Auslauf zum Aufzug und am Weg vom Dorf; hoch genug zum Durchgehen
  const rcv = document.createElement('canvas'); rcv.width = 1024; rcv.height = 640;
  const rtex = new THREE.CanvasTexture(rcv); rtex.colorSpace = THREE.SRGBColorSpace; rtex.anisotropy = 4;
  { const s = 19.2, q = 18, ry = -2.21, y = gy(s, q) + 3.75, c = Math.cos(ry), n = Math.sin(ry);
    for (const a of [-2.35, 2.35]) { const ps = s + n * a, pq = q + c * a, g = gy(ps, pq); box(0.22, y + 1.6 - g + 0.4, 0.22, ps, (y + 1.6 + g - 0.4) / 2, pq, STEEL, parts, ry); block(ps, pq, 0.3); bulb(ps, y + 1.7, pq); }
    box(4.6, 2.95, 0.2, s, y, q, DARK, parts, ry); box(4.9, 0.16, 0.45, s, y + 1.55, q, SNOW, parts, ry);
    for (const f of [1, -1]) sheet(4.4, 2.75, rtex, s - f * c * 0.12, y, q + f * n * 0.12, f > 0 ? ry : ry + Math.PI); }
  let rows = [];
  function records(top) {   // top: [{ d: Meter, t: Zeitpunkt }], weitester zuerst
    rows = Array.from({ length: TOP }, (_, i) => { const r = top[i]; return r ? [fmtM(r.d), wann(r.t)] : ['–', '']; });
    const c = rcv.getContext('2d'); c.fillStyle = '#0a1024'; c.fillRect(0, 0, 1024, 640); c.fillStyle = '#c4262e'; c.fillRect(0, 0, 1024, 110); c.textBaseline = 'middle';
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 66px system-ui, sans-serif'; c.fillText('🏆 REKORDTAFEL', 512, 58);
    rows.forEach(([d, when], i) => { const y = 168 + i * 104; if (i % 2 === 0) { c.fillStyle = '#141d3c'; c.fillRect(0, y - 52, 1024, 104); }
      c.fillStyle = i ? '#cfe0ff' : '#ffd25a'; c.textAlign = 'left'; c.font = 'bold 60px system-ui, sans-serif'; c.fillText(i + 1 + '.', 36, y); c.textAlign = 'right'; c.fillText(d, 375, y); c.font = '50px system-ui, sans-serif'; c.fillText(when, 988, y); });
    rtex.needsUpdate = true;
  }

  // ---------------- Kampfrichterturm am K-Punkt: fünf Kabinen, dem Hang nach gestuft ----------------
  for (let k = 0; k < 5; k++) { const s = 66 + k * 2.3, q = -15.5, y = Math.max(gy(s, q + 1.2), gy(s, q - 1.2)) + 2.6 + k * 0.25, g = gy(s, q) - 0.5;
    box(2.6, y - g, 2.0, s, (y + g) / 2, q, DARK); box(2.8, 2.3, 2.3, s, y + 1.15, q, k % 2 ? 0xe9edf6 : RED); box(0.05, 1.0, 1.7, s, y + 1.4, q + 1.42, 0xffdf9e, lit); box(3.1, 0.24, 2.4, s, y + 2.45, q, SNOW); block(s, q, 1.7); }

  // ---------------- Tribünen: Stufen aus Holz, am Rand Geländer; darauf die Zuschauer ----------------
  const seats = [];
  for (const [side, s0, s1, rows] of [[-1, 8, 33, 5], [1, 5.5, 16.5, 4]]) {
    const mid = (s0 + s1) / 2, d = s1 - s0, q0 = 15.6, g = Math.min(gy(s0, side * q0), gy(s1, side * q0));
    for (let r = 0; r < rows; r++) {
      const q = side * (q0 + r * 0.95), y = gy(mid, side * q0) + 0.35 + r * 0.42;
      box(0.95, 0.12, d, mid, y, q, r % 2 ? PLANK : WOOD); box(0.08, 0.42, d, mid, y - 0.24, q - side * 0.45, DARK);
      for (let s = s0 + 0.5; s < s1 - 0.3; s += 0.82) if (Math.random() < 0.72) seats.push({ s: s + (Math.random() - 0.5) * 0.25, q, y: y + 0.06, side });
    }
    const qe = side * (q0 + (rows - 0.5) * 0.95), ye = gy(mid, side * q0) + rows * 0.42;
    for (let s = s0; s <= s1 + 0.01; s += d / 6) { box(0.1, ye + 1.3 - g + 0.6, 0.1, s, (ye + 1.3 + g - 0.6) / 2, qe, STEEL); }
    for (const h of [0.5, 1.2]) box(0.07, 0.07, d, mid, ye + h, qe, STEEL);
    for (const e of [s0, s1]) box(rows * 0.95, ye - g + 0.4, 0.12, e, (ye + g - 0.4) / 2, side * (q0 + (rows - 1) * 0.475), WOOD);
    for (let s = s0; s <= s1; s += 1.6) for (let r = 0; r < 2; r++) block(s, side * (q0 + 0.6 + r * 2), 1.2);
  }
  // Eine einfache Figur, je Farbe eingefärbt: Mantel, Mütze mit Schal, Rest und Arme sind je ein Zeichenaufruf für alle
  const fan = (() => {
    const cy = (a, b, h, y, seg = 8) => new THREE.CylinderGeometry(a, b, h, seg).translate(0, y, 0), one = (l) => bake(l.map((g) => [g, 0xffffff]));
    const arm = (x) => new THREE.CapsuleGeometry(0.06, 0.34, 2, 6).translate(x, -0.2, 0);
    return { coat: one([cy(0.15, 0.31, 0.66, 0.6)]), hat: one([new THREE.SphereGeometry(0.18, 8, 4, 0, 6.3, 0, 1.6).translate(0, 1.16, 0), cy(0.19, 0.19, 0.07, 1.15), new THREE.SphereGeometry(0.06, 6, 4).translate(0, 1.37, 0), cy(0.17, 0.2, 0.11, 0.94)]),
      rest: bake([[new THREE.SphereGeometry(0.165, 8, 6).translate(0, 1.08, 0), 0xf3c9a5], [cy(0.07, 0.08, 0.3, 0.14).translate(-0.1, 0, 0), 0x2b3050], [cy(0.07, 0.08, 0.3, 0.14).translate(0.1, 0, 0), 0x2b3050]]), arms: one([arm(-0.25), arm(0.25)]) };
  })();
  const n = seats.length, white = () => new THREE.MeshLambertMaterial({ vertexColors: true });
  const [coat, hat, rest, arms] = ['coat', 'hat', 'rest', 'arms'].map((k) => { const m = new THREE.InstancedMesh(fan[k], white(), n); m.userData.dyn = true; grp.add(m); return m; });
  hat.instanceMatrix = rest.instanceMatrix = coat.instanceMatrix;   // gleiche Lage: nur einmal rechnen und hochladen
  { const C = [0xd8343c, 0x2f7de0, 0x3fbf7f, 0xffc83d, 0x8a5ad6, 0xff8a3d, 0xe9edf6, 0x1d5a9e, 0xd96b9c], c = new THREE.Color(), any = () => c.set(C[(Math.random() * C.length) | 0]);
    seats.forEach((p, i) => { const w = at(p.s, p.q); p.x = w.x; p.z = w.z; p.yaw = Math.atan2(at(0, 0).x - p.x, at(Math.max(p.s + 14, 30), 0).z - p.z); p.k = 0.82 + Math.random() * 0.3; p.ph = Math.random() * 6.283; p.v = 0.7 + Math.random() * 0.6; any(); coat.setColorAt(i, c); arms.setColorAt(i, c); hat.setColorAt(i, any()); }); }
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _a = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const mood = { kind: 'ruhe', t: 0, up: 0 };   // ruhe | spannung (Flug: alle Arme hoch) | jubel | oh
  let clock = 0;
  function crowd(dt) {
    clock += dt; if (mood.t > 0 && (mood.t -= dt) <= 0) mood.kind = 'ruhe';
    const want = mood.kind === 'jubel' ? 1 : mood.kind === 'spannung' ? 0.8 : 0; mood.up += (want - mood.up) * Math.min(1, dt * 5);
    seats.forEach((p, i) => {
      const jump = mood.kind === 'jubel' ? Math.abs(Math.sin(clock * 6 * p.v + p.ph)) * 0.22 * mood.up : 0, sway = Math.sin(clock * 1.4 * p.v + p.ph);
      _m.compose(_p.set(p.x, p.y + jump, p.z), _q.setFromEuler(_e.set(mood.kind === 'oh' ? 0.12 : 0, p.yaw + sway * 0.12, sway * 0.03)), _s.setScalar(p.k)); coat.setMatrixAt(i, _m);
      _a.makeRotationX(-0.12 - mood.up * (2.5 + 0.35 * Math.sin(clock * 9 * p.v + p.ph))).setPosition(0, 0.88, 0); arms.setMatrixAt(i, _a.premultiply(_m));
    });
    coat.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
  }
  crowd(0);
  function react(kind, t = 4) { mood.kind = kind; mood.t = t; if (kind !== 'ruhe') audio?.crowd?.(kind); }

  // Drei Fans an der Bande, die man ansprechen kann
  const fans = [['Moni', 30.5, 14.6, { coat: 0xd96b9c, hat: 0xffffff, scarf: 0xe5484d, hair: 0x6a4a30 }, ['Zieeeh! So feuert man hier an!', 'Bei über siebzig Metern steht die ganze Tribüne auf.', 'Mein Opa hält den Schanzenrekord. Sagt er.']],
    ['Korbi', 32.2, 14.7, { coat: 0x2f7de0, hat: 0xffc83d, scarf: 0xffffff, hair: 0x3a2a1a }, ['Der Schrägaufzug bringt dich hoch, dann nur noch in den Glaslift.', 'Kurz vor der Kante abspringen, nicht früher!', 'Ich hab meine Kuhglocke dabei. Hörst du gleich.']],
    ['Vreni', 33.9, 14.7, { coat: 0x3fbf7f, hat: 0xe5484d, scarf: 0xffd25a, hair: 0xc9a45a, kid: true }, ['Ich spring da auch mal runter. Wenn ich groß bin.', 'Du musst im Flug ganz ruhig bleiben!', 'Hast du die Lichter am Turm gesehen?']]].map(([name, s, q, c, quotes]) => {
    let g = buildVillager({ ...c, raw: true }); const P = g.userData.parts; if (P?.head && P.armL && P.armR) g = compactFigure(g, [P.head, P.armL, P.armR]);
    const p = at(s, q); g.position.set(p.x, heightAt(p.x, p.z), p.z); g.scale.setScalar(c.kid ? 0.74 : 1); g.rotation.y = -Math.PI / 2; grp.add(g); playerBlockers.push({ x: p.x, z: p.z, r: 0.45 });
    let i = (Math.random() * 3) | 0; const fig = { g, name, quotes, hop: 0, wave: 0, state: 'idle', idle: 0, tap: () => say?.(fig, quotes[i++ % quotes.length]) }; g.traverse((o) => { o.userData.fig = fig; }); return { g, P, fig, ph: Math.random() * 6 };
  });

  // ---------------- Fertig backen ----------------
  grp.add(new THREE.Mesh(bake(parts), solid));
  grp.add(new THREE.Mesh(bake(lit), new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false })));
  { const m = new THREE.Mesh(bake(glass), glassM); m.renderOrder = 1; grp.add(m); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(halo, 3)); grp.add(new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: 0xffe2b0, size: 2.2, transparent: true, opacity: 0.5, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))); }
  board('Bereit', 'Wer springt als Nächstes?');

  // ---------------- Bewegung ----------------
  function placeCars() { cars.forEach((c, i) => { const s = carS(i), p = at(s, c.q); c.g.position.set(p.x, carFloor(s), p.z); }); }
  placeCars();
  function update(dt, cam) {
    if (tower.y !== tower.to) tower.y = tower.to > tower.y ? Math.min(tower.to, tower.y + dt / 7) : Math.max(tower.to, tower.y - dt / 7);
    glassM.opacity = tower.to && tower.y < 1 ? 0.035 : 0.12;   // von innen klar: man schaut durch mehrere Scheiben
    lift.position.y = base + 0.2 + (top - base - 0.2) * ss(0, 1, tower.y);
    tower.door += ((tower.y === 0 && tower.to === 0 ? 1 : 0) - tower.door) * Math.min(1, dt * 5); for (const d of doors) d.position.z = d.userData.k * (0.75 + 0.68 * tower.door);
    placeCars();
    const p = at(20, 0); if (Math.hypot(cam.x - p.x, cam.z - p.z) < 160) crowd(dt);
    for (const f of fans) { f.g.visible = Math.hypot(cam.x - f.g.position.x, cam.z - f.g.position.z) < 60; if (f.g.visible && f.P?.armL) { const u = mood.up * 2.5, k = Math.sin(clock * 9 + f.ph) * 0.2 * mood.up; f.P.armL.rotation.set(0, 0, -0.12 - u + k); f.P.armR.rotation.set(0, 0, 0.12 + u + k); f.g.position.y = heightAt(f.g.position.x, f.g.position.z) + (mood.kind === 'jubel' ? Math.abs(Math.sin(clock * 6 + f.ph)) * 0.18 : 0); } }
  }
  const eye = 1.6;
  return {
    update, board, table, records, react, tower, incline, fans, mood, zuschauer: n, get tafel() { return shown; }, get rekorde() { return rows; },
    // Schrägaufzug: Kabine, die gerade unten (up) bzw. oben steht; beide fahren gegenläufig
    inclineStart(up) { incline.p = incline.p < 0.5 ? 0 : 1; incline.car = (incline.p === 0) === up ? 0 : 1; incline.to = 1 - incline.p; },
    inclineStep(dt) { const d = Math.sign(incline.to - incline.p) * dt / L.T; incline.p = Math.max(0, Math.min(1, incline.p + d)); placeCars(); return incline.p === incline.to; },
    inclineSkip() { incline.p = incline.to; placeCars(); },
    inclineEye(out) { const c = cars[incline.car].g.position; return out.set(c.x, c.y + eye, c.z); },
    towerEye(out) { return out.set(lift.position.x, lift.position.y + eye, lift.position.z); },
    stops: { tal: at(L.s0, L.q[0] - 2.6), berg: at(L.s1, L.q[0] - 2.6), turm: at(T.s, T.r + 1.8) },
  };
}
