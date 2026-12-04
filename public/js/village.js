// Lebendigeres Dorf (immer offen): Café und Buchhandlung, drei weitere Weihnachtsmarktstände, Schneefüchse und eine Gruppe Skilangläufer auf einer Rundloipe.
// Wird ganz am Ende des Weltaufbaus angelegt, wenn alle anderen Orte feststehen: Es sucht sich freie Plätze und räumt dort höchstens Bäume und Felsen weg.
// Der Zufallsstrom der Welt (rng) wird nie benutzt, hier gilt ein eigener Zufall: Das übrige Dorf bleibt unverändert.
import * as THREE from 'three';
import { buildVillager, buildFox } from './characters.js';
import { mergeStatic } from './geom.js';
import { createCrib } from './crib.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

const POEMS = [
  '📖 „Markt und Straßen stehn verlassen, still erleuchtet jedes Haus, sinnend geh ich durch die Gassen, alles sieht so festlich aus.“ – Joseph von Eichendorff, „Weihnachten“',
  '📖 „Von drauß’ vom Walde komm ich her; ich muss euch sagen, es weihnachtet sehr! Allüberall auf den Tannenspitzen sah ich goldene Lichtlein sitzen.“ – Theodor Storm, „Knecht Ruprecht“',
  '📖 „Es treibt der Wind im Winterwalde die Flockenherde wie ein Hirt, und manche Tanne ahnt, wie balde sie fromm und lichterheilig wird.“ – Rainer Maria Rilke, „Advent“',
];
const CAFE_LINES = ['☕ Heiße Schokolade mit extra viel Sahne – bitte sehr!', '🥐 Dazu ein warmes Zimthörnchen? Geht aufs Haus.', '☕ Frisch aufgebrüht. Vorsicht, heiß!', '🍰 Heute gibt es Bratapfelkuchen. Duftet das gut!'];
const STALLS = [
  { id: 'nuts', name: 'Gebrannte Mandeln', emoji: '🌰', awning: 0x8a3b2a, label: '🌰 Gebrannte Mandeln probieren', lines: ['🌰 Noch warm und knusprig – eine Tüte für dich!', '🌰 Mmh, Zimt und Zucker. Da kann niemand widerstehen.'] },
  { id: 'candles', name: 'Kerzen & Sterne', emoji: '🕯️', awning: 0x2f5f9e, label: '🕯️ Kerzen anschauen', lines: ['🕯️ Diese hier riecht nach Bienenwachs und Tannengrün.', '⭐ Jeder Strohstern ist von Hand gebunden.'] },
  { id: 'toys', name: 'Holzspielzeug', emoji: '🧸', awning: 0x2f7d4f, label: '🧸 Holzspielzeug anschauen', lines: ['🚂 Eine kleine Holzeisenbahn – fast wie der PolarXpress!', '🐎 Das Schaukelpferd hat sogar eine echte Mähne.'] },
];
const FOX_LINES = ['*schnuppert an deiner Hand*', '*wedelt mit dem buschigen Schwanz*', '*kuschelt sich kurz an*', '*macht einen kleinen Freudensprung*'];
const SKI_NAMES = ['Resi', 'Toni', 'Vroni', 'Xaver'];
const SKI_LINES = ['Grüß dich! Einmal ums Dorf, dann gibt es Punsch.', 'Links, rechts, links, rechts – nur nicht aus dem Takt kommen!', 'Die Loipe ist heute herrlich schnell.', 'Wartet auf mich! … ach, ich bin ja schon dabei.'];

export function createVillage(env) {
  const { scene, things, player, camera, audio, say, hearts, puff, heightAt, glowTex, softTex, onThing, mode } = env;
  const R = rand(1912), pick = (a) => a[Math.floor(R() * a.length)];
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const lit = (c, k = 1.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const box = (g, w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; };
  const glow = (g, color, opacity, sx, sy, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(sx, sy, 1); s.position.set(x, y, z); g.add(s); return s; };
  function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  const signTex = (title, sub, bg) => canvas(512, 150, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9b56a'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let px = 62; do { g.font = 'bold ' + px + 'px Georgia, serif'; px -= 2; } while (g.measureText(title).width > w - 40); g.fillText(title, w / 2, sub ? 54 : h / 2); if (sub) { g.font = '36px Georgia, serif'; g.fillText(sub, w / 2, 112); } });
  const board = (g, tex, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(x, y, z); g.add(m); return m; };

  // ---------- Plätze suchen ----------
  const taken = [];   // eigene Bauten {x, z, r}
  // Freiraum eines Kreises (x, z, rad): false = belegt, sonst die Zahl der Bäume/Felsen, die dafür weichen müssten
  function room(x, z, rad) {
    if (env.pondSd(x, z) < rad + 1.2 || Math.hypot(x, z) < 7.8 + rad) return false;
    if (env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < rad + 2.9)) return false;
    if (env.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + rad * 0.85)) return false;
    if (env.things.some((t) => t.x < 1e4 && Math.hypot(t.x - x, t.z - z) < rad + Math.min(2.2, Math.max(1, t.r)))) return false;
    if (env.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < rad + 0.5)) return false;
    if (taken.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + rad + 0.8)) return false;
    if (env.onPath(x, z, rad * 0.75)) return false;
    if (!env.zonesFree(x, z, rad + 0.6)) return false;
    const L = env.sledLane; if (L) { const t = (x - L.x) * L.ux + (z - L.z) * L.uz, d = Math.abs(-(x - L.x) * L.uz + (z - L.z) * L.ux); if (t > -8 && t < L.L - 38 && d < L.edge + rad) return false; }
    const h0 = heightAt(x, z); for (let i = 0; i < 6; i++) if (Math.abs(heightAt(x + Math.cos(i) * rad, z + Math.sin(i) * rad) - h0) > 0.3) return false;
    return env.trees.filter((t) => Math.hypot(t.x - x, t.z - z) < t.r + rad + 0.4).length * 2 + env.rocks.filter((c) => Math.hypot(c.x - x, c.z - z) < c.r + rad).length;
  }
  // Bester Platz mit Vorderseite zur Dorfmitte; davor (front m) muss man stehen können
  function findSite(rad, front, want, cost) {
    let best = null;
    for (let r = 10; r <= 52; r += 0.5) for (let a = 0; a < 6.283; a += 0.025) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, c = cost(x, z, r, a); if (best && c >= best.s) continue;   // kann nicht mehr gewinnen: teure Prüfung sparen
      const n = room(x, z, rad); if (n === false) continue;
      const fx = x - Math.cos(a) * front, fz = z - Math.sin(a) * front;
      if (env.pondSd(fx, fz) < 0.8 || env.houses.some((h) => Math.hypot(h.x - fx, h.z - fz) < 2.8) || env.circles.some((c) => Math.hypot(c.x - fx, c.z - fz) < c.r + 0.3) || taken.some((c) => Math.hypot(c.x - fx, c.z - fz) < c.r + 0.6) || !env.zonesFree(fx, fz, 0.5)) continue;
      if (env.lamps.some((l) => [0.45, 0.75, 1, 1.35].some((k) => Math.hypot(l.x - x - (fx - x) * k, l.z - z - (fz - z) * k) < 1.5))) continue;   // keine Laterne vor der Auslage
      const s = c + n * 1.5;
      if (!best || s < best.s) best = { s, x, z, r, a, fx, fz };
    }
    if (!best) { console.warn('Kein Platz im Dorf für', want); return null; }
    taken.push({ x: best.x, z: best.z, r: rad }, { x: best.fx, z: best.fz, r: 0.9 });
    env.clearArea(best.x, best.z, rad + 0.5); env.clearArea(best.fx, best.fz, 1.1);
    best.y = heightAt(best.x, best.z); best.rot = Math.atan2(-best.x, -best.z);
    return best;
  }
  const block = (x, z, r, lock) => { const c = { x, z, r, lock }; env.playerBlockers.push(c); env.colliders()?.push(c); return c; };

  // ---------- Läden ----------
  const smokes = [], glows = [];
  function windowTex(kind) {
    return canvas(256, 192, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e8bd74'); gr.addColorStop(1, '#b8702f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (kind === 'books') for (let row = 0; row < 3; row++) { let x = 10; while (x < w - 18) { const bw = 8 + ((x * 7 + row * 13) % 11), bh = 34 + ((x * 3 + row * 5) % 16); g.fillStyle = ['#8e2f2f', '#2f5f8e', '#2f6e4c', '#7a4a8e', '#a8782f'][(x + row * 2) % 5]; g.fillRect(x, 60 + row * 58 - bh, bw, bh); x += bw + 2; } g.fillStyle = '#5a3a22'; g.fillRect(0, 60 + row * 58, w, 7); }
      else { g.fillStyle = '#5a3a22'; g.fillRect(0, 140, w, 52); for (let i = 0; i < 3; i++) { const x = 38 + i * 82; g.fillStyle = '#fff'; g.fillRect(x, 108, 34, 32); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(x + 36, 122, 9, -1.4, 1.4); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 17, 100); g.bezierCurveTo(x + 2, 80, x + 32, 70, x + 17, 46); g.stroke(); } }
      g.strokeStyle = '#4a2f18'; g.lineWidth = 12; g.strokeRect(0, 0, w, h); g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    });
  }
  function shop(kind, site) {
    const cafe = kind === 'cafe', g = new THREE.Group(); g.position.set(site.x, site.y, site.z); g.rotation.y = site.rot; scene.add(g);
    const wall = lam(cafe ? 0xb9603f : 0x3f6a78), wood = lam(0x4a2f1c), snow = lam(0xf6f9ff), stone = lam(0x6a6f80);
    box(g, 4.1, 0.2, 3.3, stone, 0, 0.1, 0); box(g, 3.9, 2.5, 3.1, wall, 0, 1.45, 0);
    for (const sx of [-1.95, 1.95]) for (const sz of [-1.55, 1.55]) box(g, 0.16, 2.5, 0.16, wood, sx, 1.45, sz);
    // Satteldach mit Schnee, Giebel vorne
    { const sh = new THREE.Shape(); sh.moveTo(-1.95, 0); sh.lineTo(1.95, 0); sh.lineTo(0, 1.35); sh.closePath(); const gb = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 3.1, bevelEnabled: false }), wall); gb.position.set(0, 2.7, -1.55); g.add(gb);
      const ang = Math.atan2(1.35, 1.95), len = Math.hypot(1.95, 1.35) + 0.35;
      for (const s of [-1, 1]) { const mx = s * (0.975 + Math.cos(ang) * 0.15), my = 3.375 - Math.sin(ang) * 0.15; box(g, len, 0.14, 3.6, wood, mx, my + 0.06, 0).rotation.z = -s * ang; box(g, len, 0.16, 3.55, snow, mx + s * 0.05, my + 0.2, 0).rotation.z = -s * ang; }
      box(g, 0.22, 0.2, 3.6, snow, 0, 4.24, 0); }
    // Tür, Schaufenster, Markise, Schild
    box(g, 0.9, 1.75, 0.08, wood, 1.1, 1.07, 1.58); box(g, 0.5, 0.5, 0.04, lit(0xffd27a, 1.1), 1.1, 1.62, 1.63); box(g, 0.08, 0.08, 0.06, lam(0xe8b13a), 0.8, 1.0, 1.65);
    board(g, windowTex(cafe ? 'cups' : 'books'), 1.85, 1.25, -0.62, 1.32, 1.575); box(g, 2.0, 0.1, 0.22, snow, -0.62, 0.64, 1.62);
    for (let i = 0; i < 8; i++) { const s = box(g, 0.26, 0.06, 0.62, lam(i % 2 ? 0xf4f1e8 : cafe ? 0xc4262e : 0x1f3f6e), -1.53 + i * 0.26, 2.1, 1.82); s.rotation.x = 0.42; }
    board(g, signTex(cafe ? 'Café Zimtstern' : 'Buchhandlung', cafe ? 'Kakao & Kuchen' : 'Eulenfeder', cafe ? '#6e2a1c' : '#1d3550'), 2.3, 0.67, 0, 2.62, 1.6);
    board(g, windowTex(cafe ? 'cups' : 'books'), 0.6, 0.45, 0, 3.2, 1.575);
    for (const s of [-1, 1]) { const w = board(g, windowTex(cafe ? 'cups' : 'books'), 0.9, 0.8, s * 1.96, 1.45, 0); w.rotation.y = s * Math.PI / 2; }
    box(g, 0.4, 1.1, 0.4, stone, -1.1, 3.85, -0.8); box(g, 0.5, 0.12, 0.5, snow, -1.1, 4.45, -0.8);
    if (cafe) {   // zwei Tischchen mit Stühlen vor dem Fenster (am Rand, der Eingang bleibt frei); am linken kann man sich setzen
      const cloth = lam(0xc4262e), cushion = lam(0x2f6e4c);
      for (const x of [-1.45, -0.35]) {
        box(g, 0.07, 0.72, 0.07, wood, x, 0.36, 2.4); box(g, 0.4, 0.05, 0.4, wood, x, 0.03, 2.4);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 20), wood); top.position.set(x, 0.74, 2.4); g.add(top);
        const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.012, 20), cloth); cover.position.set(x, 0.769, 2.4); g.add(cover);
        // Stuhl hinter dem Tisch: Blick über den Tisch aufs Dorf
        box(g, 0.42, 0.06, 0.4, wood, x, 0.46, 1.86); box(g, 0.36, 0.05, 0.34, cushion, x, 0.51, 1.86); for (const dx of [-0.17, 0.17]) for (const dz of [-0.16, 0.16]) box(g, 0.05, 0.44, 0.05, wood, x + dx, 0.22, 1.86 + dz);
        box(g, 0.42, 0.3, 0.05, wood, x, 0.86, 1.66); for (const dx of [-0.18, 0.18]) box(g, 0.05, 0.5, 0.05, wood, x + dx, 0.7, 1.67);
      }
      { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.11, 12), lam(0x2f6fb3)); cup.position.set(-0.45, 0.83, 2.44); g.add(cup); }
    } else {   // Bücherkiste und Bank
      box(g, 0.8, 0.35, 0.5, wood, -1.35, 0.18, 2.05); for (let i = 0; i < 5; i++) box(g, 0.11, 0.3, 0.34, lam([0x8e2f2f, 0x2f5f8e, 0x2f6e4c, 0x7a4a8e, 0xa8782f][i]), -1.62 + i * 0.135, 0.48, 2.05).rotation.z = (i - 2) * 0.06;
      box(g, 1.1, 0.09, 0.35, wood, -0.1, 0.45, 1.9); for (const x of [-0.55, 0.35]) box(g, 0.08, 0.42, 0.3, wood, x, 0.21, 1.9);
    }
    for (let i = 0; i < 13; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), lit([0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6][i % 5], 1.8)); b.position.set(-1.8 + i * 0.3, 2.3 - Math.abs(Math.sin(i * 1.05)) * 0.07, 2.12); g.add(b); }
    // Rückseite: zwei Fenster mit Läden, Holzstapel (Café) bzw. Kisten (Buchhandlung)
    const back = windowTex(cafe ? 'cups' : 'books');
    for (const x of [-0.95, 0.95]) { const w = board(g, back, 0.85, 0.75, x, 1.55, -1.575); w.rotation.y = Math.PI; box(g, 1.0, 0.09, 0.18, snow, x, 1.12, -1.62); for (const s of [-1, 1]) box(g, 0.17, 0.8, 0.07, lam(cafe ? 0x2f6e4c : 0xa8442f), x + s * 0.54, 1.55, -1.6); }
    { const w = board(g, back, 0.55, 0.42, 0, 3.15, -1.575); w.rotation.y = Math.PI; }
    if (cafe) for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) { const x = -0.75 + i * 0.27 + r * 0.135, y = 0.14 + r * 0.23; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.6, 9), lam(0x6b4527)); l.rotation.x = Math.PI / 2; l.position.set(x, y, -1.95); g.add(l); const e = new THREE.Mesh(new THREE.CircleGeometry(0.095, 9), lam(0xd9a86a)); e.rotation.y = Math.PI; e.position.set(x, y, -2.26); g.add(e); }
    else for (const [x, y, s, ry] of [[-0.45, 0.27, 0.54, 0.1], [0.18, 0.22, 0.44, -0.2], [-0.3, 0.72, 0.36, 0.45]]) { box(g, s, s, s, lam(0x8a6236), x, y, -1.92).rotation.y = ry; box(g, s + 0.02, 0.07, s + 0.02, wood, x, y, -1.92).rotation.y = ry; }
    // Fensterläden an den Seiten, Eiszapfen an den Traufen, Schneewehen am Sockel
    for (const s of [-1, 1]) for (const z of [-0.57, 0.57]) box(g, 0.07, 0.86, 0.17, lam(cafe ? 0x2f6e4c : 0xa8442f), s * 1.985, 1.45, z);
    const ice = lam(0xdcefff, { emissive: 0x24425c });
    for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { const h = 0.1 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 0.045, c = new THREE.Mesh(new THREE.ConeGeometry(0.028, h, 5), ice); c.rotation.x = Math.PI; c.position.set(s * 2.2, 2.55 - h / 2, -1.7 + i * 0.212); g.add(c); }
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c) / 2.1, Math.abs(s) / 1.7), x = c * k, z = s * k; if (z > 1.2 && x > -1.75) continue;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26 + (i % 3) * 0.07, 1), snow); m.position.set(x, 0.02, z); m.scale.set(1, 0.5, 1); g.add(m); }
    { const k = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 8, 20), lam(0x1f6a40, { emissive: 0x0a2414 })); k.position.set(1.1, 1.1, 1.68); g.add(k); box(g, 0.14, 0.08, 0.05, lam(0xd43a3f, { emissive: 0x3a0c0e }), 1.1, 0.94, 1.73); for (const a of [0.7, 2.3, 4.4]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), lit(0xff5a4a, 1.2)); b.position.set(1.1 + Math.cos(a) * 0.17, 1.1 + Math.sin(a) * 0.17, 1.74); g.add(b); } }
    mergeStatic(g);
    glow(g, 0xffb860, 0.16, 3.0, 1.9, 0, 1.5, -2.0);
    glows.push(glow(g, 0xffb860, 0.24, 4.2, 2.8, -0.4, 1.4, 2.0)); glow(g, 0xffc070, 0.4, 1.6, 1.6, 1.1, 2.2, 1.8);
    g.updateMatrixWorld(true);
    const at = (x, z) => g.localToWorld(new THREE.Vector3(x, 0, z));
    for (const x of [-0.85, 0.85]) { const p = at(x, 0); block(p.x, p.z, 1.65); env.figBlockers.push({ x: p.x, z: p.z, r: 2.0 }); }
    if (cafe) { const p = at(-0.9, 2.4); block(p.x, p.z, 0.55); makeSeat(g, site); }
    const top = g.localToWorld(new THREE.Vector3(-1.1, 4.6, -0.8));
    if (cafe) for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe3ee, transparent: true, opacity: 0, depthWrite: false })); s.userData = { ph: i / 5, p: top }; scene.add(s); smokes.push(s); }
    const door = at(1.1, 2.4), win = g.localToWorld(new THREE.Vector3(1.1, 2.4, 1.9));
    let n = 0;
    const thing = { x: door.x, z: door.z, r: 1.7, label: cafe ? '☕ Im Café etwas bestellen' : '📖 In der Buchhandlung stöbern', action: () => {
      if (cafe) { puff(win, 7); audio?.cup?.(); onThing?.('cafe', CAFE_LINES[n++ % CAFE_LINES.length]); }
      else { audio?.rustle?.(); onThing?.('bookshop', POEMS[n++ % POEMS.length]); }
    } };
    things.push(thing);
    return { x: site.x, z: site.z, rot: site.rot, door: { x: door.x, z: door.z } };
  }

  // ---------- Platz im Café: hinsetzen, Kakao trinken, dem Dorf zuschauen ----------
  const seat = { on: false, ready: false, sips: 0, sits: 0, t: 0, from: null, thing: null };
  const SIPS = ['☕ Mmmh … heiß und süß.', '☕ Die Sahne kitzelt an der Nase.', '☕ So lässt sich dem Treiben im Dorf gut zuschauen.', '☕ Ein Zimtstern dazu – perfekt.', '☕ Der letzte Schluck. Schon wird nachgeschenkt!'];
  function makeSeat(g, site) {
    g.updateMatrixWorld(true);
    const w = (x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z));
    const mug = new THREE.Group(); mug.visible = false; scene.add(mug);
    { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.12, 16), lam(0xd43a3f, { emissive: 0x3a0c0e })); c.position.y = 0.06; mug.add(c);
      const cocoa = new THREE.Mesh(new THREE.CircleGeometry(0.055, 16).rotateX(-Math.PI / 2), lam(0x5a3320, { emissive: 0x1a0c06 })); cocoa.position.y = 0.121; mug.add(cocoa);
      const cream = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), lam(0xfffaf0, { emissive: 0x4a4640 })); cream.position.set(0.012, 0.125, -0.008); cream.scale.y = 0.7; mug.add(cream);
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.011, 8, 14), lam(0xd43a3f, { emissive: 0x3a0c0e })); h.position.set(0.07, 0.06, 0); mug.add(h);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.015, 18), lam(0xf4f1e8, { emissive: 0x33312c })); plate.position.set(-0.17, 0.008, 0.03); mug.add(plate);
      for (let i = 0; i < 3; i++) { const star = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.016, 5), lam(0xc88a45, { emissive: 0x3a240e })); star.position.set(-0.17 + (i - 1) * 0.028, 0.025 + i * 0.012, 0.03 + (i % 2) * 0.025); star.rotation.y = i; mug.add(star); } }
    const mp = w(-1.37, 0.776, 2.5); mug.position.copy(mp); mug.rotation.y = site.rot;
    const steam = []; for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 4; mug.add(s); steam.push(s); }
    const sit = w(-1.45, 0, 1.9), out = w(-1.4, 0, 3.05);
    Object.assign(seat, { ready: true, mug, steam, x: sit.x, z: sit.z, y: site.y + 1.24, yaw: site.rot + Math.PI, out: { x: out.x, z: out.z } });
    seat.thing = { x: out.x, z: out.z, r: 1.15, label: '🪑 An den Tisch setzen', action: () => sit_() };
    seat.sipThing = { label: '☕ Einen Schluck trinken', action: () => sip() };
    things.push(seat.thing);
  }
  function sit_() {
    if (seat.on) return;
    seat.on = true; seat.t = 0; seat.sits++; seat.mug.visible = true;
    seat.from = { yaw: player.yaw, pitch: player.pitch };
    player.x = seat.x; player.z = seat.z; player.yaw = seat.yaw; player.pitch = -0.3; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0;
    audio?.cup?.(); onThing?.('cafe-sit', { n: seat.sits });
  }
  function stand(quiet = false) {
    if (!seat.on) return;
    seat.on = false; seat.mug.visible = false;
    player.x = seat.out.x; player.z = seat.out.z; player.pitch = -0.05; player.vx = player.vz = 0;
    if (!quiet) onThing?.('cafe-stand', { sips: seat.sips });
  }
  function sip() { if (!seat.on) return; seat.sips++; audio?.sip?.(); seat.t = Math.max(seat.t, 0.001); seat.lift = 1; onThing?.('cafe-sip', { n: seat.sips, text: SIPS[(seat.sips - 1) % SIPS.length] }); }
  // statt Gehen: sitzen und umschauen; loslaufen (oder Esc) steht auf
  function sitView(dt, move) {
    seat.t += dt;
    if (move && seat.t > 0.35) { stand(); return; }
    seat.lift = Math.max(0, (seat.lift || 0) - dt * 1.1);
    const k = Math.sin(Math.PI * (1 - seat.lift)) * (seat.lift > 0 ? 1 : 0);   // beim Trinken kurz zurücklehnen
    player.y = seat.y + k * 0.02;
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + k * 0.22, player.yaw, 0);
  }
  function tickSeat(t) { if (!seat.on) return; for (const s of seat.steam) { const ph = (t * 0.35 + s.userData.ph) % 1; s.position.set(Math.sin(t * 1.7 + s.userData.ph * 9) * 0.025, 0.14 + ph * 0.3, 0); s.scale.setScalar(0.05 + ph * 0.12); s.material.opacity = (1 - ph) * Math.min(1, ph * 5) * 0.34; } }

  // ---------- Marktstände ----------
  function stall(S, site) {
    const g = new THREE.Group(); g.position.set(site.x, site.y, site.z); g.rotation.y = site.rot; scene.add(g);
    const wood = lam(0x6a4a2e), snow = lam(0xffffff), warm = (c) => lam(c, { emissive: new THREE.Color(c).multiplyScalar(0.42) });
    box(g, 2.2, 0.95, 0.85, wood, 0, 0.48, 0.15); box(g, 2.3, 0.08, 0.95, lam(0xd9c7a0), 0, 0.98, 0.15);
    for (const sx of [-1, 1]) { box(g, 0.09, 2.4, 0.09, wood, sx * 1.1, 1.2, -0.25); box(g, 0.09, 2.2, 0.09, wood, sx * 1.1, 1.1, 0.6); }
    box(g, 2.2, 1.0, 0.07, wood, 0, 0.5, -0.29); box(g, 2.12, 1.1, 0.06, lit(0xd99a55, 0.75), 0, 1.55, -0.29); for (const y of [1.42, 1.78]) box(g, 2.1, 0.05, 0.2, wood, 0, y, -0.18);
    for (let i = 0; i < 8; i++) box(g, 0.3, 0.07, 1.4, lam(i % 2 ? 0xffffff : S.awning), -1.05 + i * 0.3, 2.34, 0.2).rotation.x = 0.32;
    box(g, 2.45, 0.1, 1.5, snow, 0, 2.6, 0.15).rotation.x = 0.32;
    for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), lit([0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6][i % 5], 1.8)); b.position.set(-1.1 + i * 0.244, 2.18 - Math.abs(Math.sin(i * 0.9)) * 0.07, 0.86); g.add(b); }
    board(g, signTex(S.name, '', '#4a2f1c'), 1.35, 0.34, 0, 2.0, 0.87);
    if (S.id === 'nuts') { const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.2, 18), warm(0xb0703a)); pan.position.set(-0.55, 1.12, 0.2); g.add(pan);
      for (let i = 0; i < 34; i++) { const a = i * 2.4, r = Math.sqrt(i / 34) * 0.27; const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), warm(i % 3 ? 0x8a4a22 : 0xa8602a)); m.position.set(-0.55 + Math.cos(a) * r, 1.24, 0.2 + Math.sin(a) * r); m.scale.set(1, 0.7, 1.3); g.add(m); }
      for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 10), warm(i % 2 ? 0xffffff : 0xd43a3f)); c.position.set(0.1 + i * 0.21, 1.15, 0.35); c.rotation.x = Math.PI; g.add(c); } }
    else if (S.id === 'candles') { for (let i = 0; i < 11; i++) { const h = 0.16 + (i % 4) * 0.08, x = -0.92 + i * 0.18, z = 0.2 + (i % 2) * 0.2; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, h, 10), warm([0xd43a3f, 0xf3ead6, 0xd9a03a, 0x2f7d4f][i % 4])); c.position.set(x, 1.02 + h / 2, z); g.add(c); const f = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), lit(0xffc860, 2.6)); f.position.set(x, 1.06 + h, z); f.scale.y = 1.7; g.add(f); }
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), lit(0xffd870, 1.1)); s.position.set(-0.8 + i * 0.4, 1.7 + (i % 2) * 0.14, -0.2); s.scale.z = 0.25; g.add(s); } }
    else { for (let i = 0; i < 3; i++) { const x = -0.75 + i * 0.25; box(g, 0.22, 0.16, 0.16, warm([0xc4262e, 0x2f6fb3, 0x2f9e66][i]), x, 1.14, 0.35); for (const dx of [-0.07, 0.07]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 10), warm(0x2a1c14)); w.position.set(x + dx, 1.06, 0.35); w.rotation.x = Math.PI / 2; g.add(w); } }
      for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 10), warm([0xd9a03a, 0xc4262e, 0x2f6fb3, 0x2f9e66][i])); t.position.set(0.2 + i * 0.22, 1.14, 0.25); g.add(t); const k = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), warm(0xf3c9a5)); k.position.set(0.2 + i * 0.22, 1.31, 0.25); g.add(k); } }
    // Auslage auf den beiden Regalbrettern, dazu Tannengrün am Tresen
    for (const [row, y] of [1.445, 1.805].entries()) for (let i = 0; i < 8; i++) { const x = -0.88 + i * 0.25, k = (i + row * 2) % 4, c = [0xc4262e, 0xf3ead6, 0x2f7d4f, 0x2f6fb3][k];
      if (S.id === 'nuts') { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 10), warm(0x9a5628)); j.position.set(x, y + 0.07, -0.17); g.add(j); box(g, 0.15, 0.035, 0.15, warm(c), x, y + 0.155, -0.17); }
      else if (S.id === 'candles') { const h = 0.1 + ((i * 3 + row) % 4) * 0.035, m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h, 10), warm(c)); m.position.set(x, y + h / 2, -0.17); g.add(m); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), lit(0xffc860, 2.4)); fl.position.set(x, y + h + 0.03, -0.17); fl.scale.y = 1.7; g.add(fl); }
      else if (k % 2) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 8), warm(0x2f7d4f)); t.position.set(x, y + 0.11, -0.17); g.add(t); }
      else { box(g, 0.14, 0.14, 0.12, warm(c), x, y + 0.07, -0.17); box(g, 0.09, 0.09, 0.09, warm(0xd9a03a), x, y + 0.185, -0.17).rotation.y = 0.7; } }
    for (let i = 0; i < 17; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 0), warm(i % 2 ? 0x1f5a38 : 0x2a6e44)); m.position.set(-1.04 + i * 0.13, 0.86 - Math.abs(Math.sin(i * 0.393)) * 0.14, 0.6); m.rotation.set(i, i * 2, 0); g.add(m); if (i % 4 === 2) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), warm(0xd43a3f)); b.position.set(m.position.x, m.position.y - 0.02, 0.69); g.add(b); } }
    mergeStatic(g);
    glow(g, 0xffb25a, 0.2, 3.4, 2.4, 0, 1.5, 0.5);
    g.updateMatrixWorld(true);
    block(site.x, site.z, 1.3); env.figBlockers.push({ x: site.x, z: site.z, r: 1.7 });
    const front = g.localToWorld(new THREE.Vector3(0, 0, 1.75)), over = g.localToWorld(new THREE.Vector3(0, 1.9, 0.6));
    let n = 0;
    things.push({ x: front.x, z: front.z, r: 1.5, label: S.label, action: () => { puff(over, 6); audio?.pop?.(); onThing?.('stall', { id: S.id, text: S.lines[n++ % S.lines.length] }); } });
    return { id: S.id, x: site.x, z: site.z, front: { x: front.x, z: front.z } };
  }

  // Erst die großen Häuser (nah an der Dorfmitte), dann die Stände möglichst beim vorhandenen Stand
  const near = (x, z, r) => r;
  const cafeSite = findSite(2.7, 3.4, 'Café', near);
  const cafe = cafeSite && shop('cafe', cafeSite);
  const bookSite = findSite(2.7, 3.4, 'Buchhandlung', (x, z, r) => r + (cafe ? Math.min(14, Math.hypot(x - cafe.x, z - cafe.z)) * 0.5 : 0));
  const bookshop = bookSite && shop('book', bookSite);
  const stalls = [];
  for (const S of STALLS) { const s = findSite(1.55, 2.0, S.name, (x, z, r) => Math.hypot(x - env.stall.x, z - env.stall.z) + r * 0.25); if (s) stalls.push(stall(S, s)); }

  // ---------- Schneefüchse ----------
  const foxes = [];
  const walkable = (x, z) => { const r = Math.hypot(x, z); return r > 8.5 && r < 62 && env.pondSd(x, z) > 1 && !env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 3) && !taken.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.3) && env.zonesFree(x, z, 0.6); };
  function freeSpot(cx, cz, d0, d1) { for (let k = 0; k < 80; k++) { const a = R() * 6.283, d = d0 + R() * (d1 - d0), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (walkable(x, z)) return { x, z }; } return null; }
  for (let i = 0; i < 3; i++) {
    const home = (() => { for (let k = 0; k < 40; k++) { const a = i * 2.09 + 0.6 + R() * 0.8, r = 20 + R() * 28, x = Math.cos(a) * r, z = Math.sin(a) * r; if (walkable(x, z)) return { x, z }; } return { x: 0, z: -11 }; })();
    const g = buildFox(); g.scale.setScalar(1.05); g.position.set(home.x, heightAt(home.x, home.z), home.z); g.rotation.y = R() * 6; scene.add(g);
    const fig = { g, name: 'Schneefuchs', snowman: false, quotes: FOX_LINES, state: 'idle', hop: 0, wave: 0, idle: 0 };
    g.traverse((o) => { o.userData.fig = fig; });
    const f = { g, fig, home, state: 'sit', t: 1 + R() * 3, tx: home.x, tz: home.z, ph: R() * 6, pets: 0, thing: null };
    f.thing = { x: home.x, z: home.z, r: 2.0, label: '🦊 Schneefuchs streicheln', action: () => { f.state = 'sit'; f.t = 4; f.fig.hop = 1; const p = f.g.position; say(f.fig, pick(FOX_LINES)); hearts?.(new THREE.Vector3(p.x, p.y + 0.8, p.z), 3); audio?.pop?.(); f.pets++; onThing?.('fox', { n: f.pets }); } };
    fig.tap = (dist) => { if (dist < 6) f.thing.action(); else say(fig, pick(FOX_LINES)); };
    things.push(f.thing); foxes.push(f);
  }
  function tickFox(f, t, dt) {
    const g = f.g, P = g.userData.parts, dx = g.position.x - camera.position.x, dz = g.position.z - camera.position.z, dp = Math.hypot(dx, dz), sp = camSpeed;   // zu Fuß wie im Fahrzeug
    if (mode() === 'walk' && dp < 4 && sp > 3.2 && f.state !== 'flee') { const k = 8 / (dp || 1); f.state = 'flee'; f.tx = g.position.x + dx * k; f.tz = g.position.z + dz * k; f.t = 3; }   // nur vor Rennenden; wer langsam kommt, darf streicheln
    let moving = false;
    f.t -= dt; f.fig.hop = Math.max(0, f.fig.hop - dt * 2.2);
    if (f.state === 'sit') {
      if (dp < 5) g.rotation.y += angDiff(g.rotation.y, Math.atan2(-dx, -dz)) * Math.min(1, dt * 4);
      if (f.t <= 0 && dp > 3) { const q = freeSpot(f.home.x, f.home.z, 2, 11); if (q) { f.state = 'trot'; f.tx = q.x; f.tz = q.z; f.t = 9; } else f.t = 2; }
    } else {
      const ex = f.tx - g.position.x, ez = f.tz - g.position.z, ed = Math.hypot(ex, ez), v = f.state === 'flee' ? 4.8 : 1.5;
      if (ed < 0.3 || f.t <= 0) { f.state = 'sit'; f.t = 2 + R() * 6; }
      else {
        g.rotation.y += angDiff(g.rotation.y, Math.atan2(ex, ez)) * Math.min(1, dt * 7);
        const nx = g.position.x + Math.sin(g.rotation.y) * v * dt, nz = g.position.z + Math.cos(g.rotation.y) * v * dt;
        if (walkable(nx, nz) || !walkable(g.position.x, g.position.z)) { g.position.x = nx; g.position.z = nz; moving = true; } else { f.state = 'sit'; f.t = 0.5; }
      }
    }
    f.ph += dt * (moving ? (f.state === 'flee' ? 17 : 9) : 1.5);
    const s = moving ? Math.sin(f.ph) : 0;
    g.position.y = heightAt(g.position.x, g.position.z) + (moving ? Math.abs(Math.sin(f.ph)) * 0.05 : 0) + (f.fig.hop > 0 ? Math.sin((1 - f.fig.hop) * Math.PI) * 0.35 : 0);
    P.legs[0].rotation.x = P.legs[3].rotation.x = s * 0.7; P.legs[1].rotation.x = P.legs[2].rotation.x = -s * 0.7;
    P.tail.rotation.y = Math.sin(t * (moving ? 3 : 1.6) + f.ph) * (f.fig.hop > 0 || (!moving && dp < 3) ? 0.6 : 0.2);
    P.head.rotation.x = moving ? 0.08 : Math.sin(t * 1.3 + f.ph) * 0.12;
    f.thing.x = g.position.x; f.thing.z = g.position.z;
  }

  // ---------- Rundloipe: Wegsuche auf einem 1-m-Raster rund ums Dorf ----------
  const N = 150, HALF = N / 2, cost = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - HALF, z = j - HALF, r = Math.hypot(x, z);
    let c = 1 + Math.abs(r - 44) * 0.09;
    if (r < 13 || r > 72 || env.pondSd(x, z) < 1.6 || !env.zonesFree(x, z, 1) || env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 3.6)
      || env.circles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.7) || taken.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1)) c = 0;   // 0 = gesperrt
    else {
      if (env.trees.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.9)) c += 14;
      if (env.rocks.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.9)) c += 14;
      if (env.lamps.some((o) => Math.hypot(o.x - x, o.z - z) < 1.2)) c += 20;
      if (env.things.some((o) => o.x < 1e4 && Math.hypot(o.x - x, o.z - z) < 2)) c += 8;
    }
    cost[j * N + i] = c;
  }
  const cellNear = (x, z) => { let best = -1, bd = 1e9; for (let dz = -14; dz <= 14; dz++) for (let dx = -14; dx <= 14; dx++) { const i = Math.round(x) + dx + HALF, j = Math.round(z) + dz + HALF; if (i < 0 || j < 0 || i >= N || j >= N || !cost[j * N + i]) continue; const d = Math.hypot(dx, dz) + cost[j * N + i] * 0.4; if (d < bd) { bd = d; best = j * N + i; } } return best; };
  function route(from, to) {   // Dijkstra mit Halde
    const dist = new Float64Array(N * N).fill(Infinity), prev = new Int32Array(N * N).fill(-1), heap = [[0, from]]; dist[from] = 0;
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    while (heap.length) {
      const [d, u] = pop(); if (u === to) break; if (d > dist[u]) continue;
      const ui = u % N, uj = (u - ui) / N;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = ui + di, j = uj + dj; if ((!di && !dj) || i < 0 || j < 0 || i >= N || j >= N) continue;
        const v = j * N + i; if (!cost[v]) continue; const nd = d + cost[v] * (di && dj ? 1.414 : 1); if (nd < dist[v]) { dist[v] = nd; prev[v] = u; push([nd, v]); }
      }
    }
    if (!Number.isFinite(dist[to])) return null;
    const out = []; for (let u = to; u !== from; u = prev[u]) out.push(u); return out.reverse();
  }
  function planLoop() {
    const marks = []; for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, c = cellNear(Math.cos(a) * 44, Math.sin(a) * 44); if (c >= 0) marks.push(c); }
    const cells = [];
    for (let k = 0, from = marks[0]; k < marks.length; k++) {
      const to = marks[(k + 1) % marks.length], part = route(from, to);
      if (!part) continue;   // nicht erreichbare Marke überspringen
      cells.push(...part); for (const c of part) cost[c] *= 1.8; from = to;   // schon befahrene Strecke meiden (keine Stichwege)
    }
    if (cells.length < 60) return null;
    let pts = cells.map((c) => [c % N - HALF, Math.floor(c / N) - HALF]);
    const open = (x, z) => cost[(Math.round(z) + HALF) * N + Math.round(x) + HALF] > 0;
    for (let it = 0; it < 6; it++) pts = pts.map((p, i) => { const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length], x = (a[0] + 2 * p[0] + b[0]) / 4, z = (a[1] + 2 * p[1] + b[1]) / 4; return open(x, z) ? [x, z] : p; });   // glätten, ohne in Gesperrtes zu rutschen
    const s = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; s.push(s[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    return { pts, s, len: s.at(-1) };
  }
  const loop = planLoop();
  const skiers = [];
  function loopAt(d, out) {
    d = ((d % loop.len) + loop.len) % loop.len; let lo = 0, hi = loop.pts.length;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (loop.s[m] <= d) lo = m; else hi = m; }
    const a = loop.pts[lo], b = loop.pts[(lo + 1) % loop.pts.length], k = (d - loop.s[lo]) / (loop.s[lo + 1] - loop.s[lo] || 1);
    out.x = a[0] + (b[0] - a[0]) * k; out.z = a[1] + (b[1] - a[1]) * k; return out;
  }
  if (loop) {
    // Spur im Schnee: zwei schmale Rillen entlang der Loipe, dem Gelände angeschmiegt
    const n = Math.ceil(loop.len / 0.6), pos = [], idx = [], p = {}, q = {};
    for (const off of [-0.13, 0.13]) { const base = pos.length / 3; for (let i = 0; i <= n; i++) { loopAt(i / n * loop.len, p); loopAt(i / n * loop.len + 0.8, q); const L = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = -(q.z - p.z) / L, nz = (q.x - p.x) / L; for (const w of [off - 0.055, off + 0.055]) { const x = p.x + nx * w, z = p.z + nz * w; pos.push(x, heightAt(x, z) + 0.035, z); } if (i < n) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const tracks = new THREE.Mesh(geo, lam(0x9fb0d8, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); tracks.frustumCulled = false; scene.add(tracks);
    const skiM = lam(0x8e1d26), poleM = lam(0x3a2a20);
    for (let i = 0; i < 4; i++) {
      const g = buildVillager({ coat: [0xd98b2b, 0x2f6fb3, 0xc2587a, 0x2f9e66][i], hat: [0x4a8bff, 0xe5484d, 0x3fbf7f, 0xffc83d][i], scarf: 0xffffff, hair: [0x6a4a30, 0x3a2a20, 0xc9a45a][i % 3] });
      if (i === 3) g.scale.setScalar(0.78);
      const P = g.userData.parts, skis = [-1, 1].map((s) => { const k = new THREE.Group(); box(k, 0.09, 0.025, 1.25, skiM, 0, 0.02, 0.08); box(k, 0.09, 0.025, 0.2, skiM, 0, 0.065, 0.78).rotation.x = -0.45; k.position.x = s * 0.12; mergeStatic(k); g.add(k); return k; });
      for (const a of ['armL', 'armR']) { const pole = new THREE.Group(); pole.position.set(0, -0.4, 0.03); box(pole, 0.025, 0.78, 0.025, poleM, 0, -0.2, 0); box(pole, 0.11, 0.015, 0.11, poleM, 0, -0.53, 0); pole.rotation.x = 0.35; mergeStatic(pole); P[a].add(pole); }
      scene.add(g);
      const fig = { g, name: SKI_NAMES[i], snowman: false, quotes: SKI_LINES, state: 'idle', hop: 0, wave: 0, idle: 0 };
      g.traverse((o) => { o.userData.fig = fig; });
      const sk = { g, fig, skis, off: -i * 1.9, thing: null };
      sk.thing = { x: 1e5, z: 1e5, r: 1.7, label: '⛷️ ' + SKI_NAMES[i] + ' grüßen', action: () => { say(fig, pick(SKI_LINES)); audio?.pop?.(); fig.wave = 1.6; wait = 3; onThing?.('skier', { name: SKI_NAMES[i] }); } };
      fig.tap = (dist) => { if (dist < 7) sk.thing.action(); else say(fig, pick(SKI_LINES)); };
      things.push(sk.thing); skiers.push(sk);
    }
  }
  // ---------- Lebende Krippe (crib.js): zuletzt, damit alles Übrige an seinem Platz bleibt; die Loipe läuft vorbei ----------
  const nearLoop = (x, z, m) => !!loop && loop.pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < m);
  const cribCost = (x, z, r) => Math.abs(r - 21) + (nearLoop(x, z, 4.6) ? 1e6 : 0);
  const cribSite = findSite(3.4, 4.4, 'Krippe', cribCost) || findSite(3.0, 3.8, 'Krippe (eng)', cribCost);
  const crib = cribSite && createCrib({ scene, site: cribSite, things, block, audio, say, hearts, camera, heightAt, glowTex, onThing, mode });
  if (cribSite) env.figBlockers.push({ x: cribSite.x, z: cribSite.z, r: 3.2 });

  let dist = 0, wait = 0, speed = 0;
  const _p = {}, _q = {};
  function tickSkiers(t, dt) {
    if (!loop) return;
    // Steht man vor jemandem aus der Gruppe in der Spur, halten alle an
    const inWay = mode() === 'walk' && skiers.some((s) => { const dx = camera.position.x - s.g.position.x, dz = camera.position.z - s.g.position.z; return Math.hypot(dx, dz) < 2 && dx * Math.sin(s.g.rotation.y) + dz * Math.cos(s.g.rotation.y) > 0.2; });
    wait = Math.max(0, wait - dt);
    speed += ((inWay || wait > 0 ? 0 : 1.35) - speed) * Math.min(1, dt * 3);
    dist += speed * dt;
    const k = speed / 1.35;
    for (const [i, s] of skiers.entries()) {
      const d = dist + s.off; loopAt(d, _p); loopAt(d + 0.9, _q); const g = s.g, P = g.userData.parts, ph = d * 2.6 + i * 0.4, sw = Math.sin(ph) * k;
      g.position.set(_p.x, heightAt(_p.x, _p.z) + 0.03, _p.z); g.rotation.y += angDiff(g.rotation.y, Math.atan2(_q.x - _p.x, _q.z - _p.z)) * Math.min(1, dt * 6);
      g.rotation.x = 0.1 * k;
      s.skis[0].position.z = sw * 0.24; s.skis[1].position.z = -sw * 0.24;
      P.legL.rotation.x = -sw * 0.45; P.legR.rotation.x = sw * 0.45;
      P.armL.rotation.x = -0.45 + sw * 0.6; P.armR.rotation.x = -0.45 - sw * 0.6;
      s.fig.wave = Math.max(0, s.fig.wave - dt); s.fig.hop = 0; P.armR.rotation.z = s.fig.wave > 0 ? -2.4 + Math.sin(t * 12) * 0.35 : 0;
      s.thing.x = g.position.x; s.thing.z = g.position.z;
    }
  }

  let camSpeed = 0; const camLast = new THREE.Vector3().copy(camera.position);
  function update(t, dt) {
    { const d = Math.hypot(camera.position.x - camLast.x, camera.position.z - camLast.z); camSpeed += ((d < 2 && dt > 0 ? d / dt : 0) - camSpeed) * Math.min(1, dt * 8); camLast.copy(camera.position); }   // Sprünge (Teleport) zählen nicht
    for (const f of foxes) tickFox(f, t, dt);
    tickSkiers(t, dt);
    tickSeat(t);
    crib?.update(t, dt);
    for (const s of smokes) { const u = s.userData, ph = (t * 0.17 + u.ph) % 1; s.position.set(u.p.x + ph * 0.6 + Math.sin(t + u.ph * 9) * 0.1, u.p.y + ph * 2.2, u.p.z); s.scale.setScalar(0.35 + ph * 1.1); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.38; }
    for (const [i, g] of glows.entries()) g.material.opacity = 0.24 + Math.sin(t * 2.4 + i * 1.7) * 0.03;
  }
  const at = (g, x, z, r) => Math.hypot(g.position.x - x, g.position.z - z) < r;
  // Schneeball bei p: trifft er einen Fuchs oder Skiläufer?
  function ball(p) {
    if (crib?.hit(p)) return true;
    for (const f of foxes) if (at(f.g, p.x, p.z, 0.55) && p.y > f.g.position.y && p.y < f.g.position.y + 0.9) { const d = Math.atan2(f.g.position.x - camera.position.x, f.g.position.z - camera.position.z); f.state = 'flee'; f.tx = f.g.position.x + Math.sin(d) * 6; f.tz = f.g.position.z + Math.cos(d) * 6; f.t = 2.5; say(f.fig, '*schüttelt sich den Schnee aus dem Pelz*'); return true; }
    for (const s of skiers) if (at(s.g, p.x, p.z, 0.55) && p.y > s.g.position.y && p.y < s.g.position.y + 1.8) { say(s.fig, pick(['He! Ich bin im Rennen!', 'Treffer in voller Fahrt!', 'Brrr, direkt in den Kragen!'])); s.fig.wave = 1.2; wait = 2; return true; }
    return false;
  }
  // Glöckchen: Füchse in Hörweite laufen herbei, die Skigruppe hält an und winkt
  function ring(x, z) {
    let n = 0;
    for (const f of foxes) { const dx = f.g.position.x - x, dz = f.g.position.z - z, d = Math.hypot(dx, dz); if (d > 24) continue; n++; f.fig.hop = 1; if (d > 2.4) { f.state = 'trot'; f.tx = x + dx / d * 1.7; f.tz = z + dz / d * 1.7; f.t = 14; } else { f.state = 'sit'; f.t = 6; } }
    const near = skiers.filter((s) => at(s.g, x, z, 24));
    if (near.length) { wait = 4; for (const s of near) s.fig.wave = 2; say(near[0].fig, 'Ein Glöckchen! Kurze Pause, Freunde! 🔔'); n += near.length; }
    return n;
  }
  // Fahrzeug bei (x, z): wer im Weg steht, springt erschrocken auf
  let scared = 0;
  function scare(x, z) { const now = performance.now(); const s = skiers.find((k) => at(k.g, x, z, 2.2)); if (s) { wait = Math.max(wait, 1.5); if (now - scared > 4000) { scared = now; s.fig.wave = 1.2; say(s.fig, pick(['Hey, das ist eine Loipe!', 'Huch! Fahr vorsichtig!'])); } }
    for (const f of foxes) if (at(f.g, x, z, 3) && f.state !== 'flee') { const d = Math.atan2(f.g.position.x - x, f.g.position.z - z); f.state = 'flee'; f.tx = f.g.position.x + Math.sin(d) * 7; f.tz = f.g.position.z + Math.cos(d) * 7; f.t = 3; } }

  update(0, 0.001);

  return {
    update, ball, ring, scare, sitView, stand,
    setCrib: (open) => crib?.setOpen(open), setCribDay: (d) => crib?.setDay(d), cribSign: crib?.sign,
    get sitting() { return seat.on; }, sipThing: () => seat.sipThing,
    pick: [...foxes.map((o) => o.g), ...skiers.map((o) => o.g), ...(crib?.pick || [])], skierFigs: skiers.map((s) => s.fig),
    place: { cafe, bookshop, stalls, crib: crib?.place, loop: loop && loop.pts.filter((_, i) => i % 3 === 0).map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]) },
    info: () => ({ crib: crib?.info() || null, seat: seat.ready ? { on: seat.on, sips: seat.sips, sits: seat.sits, x: seat.x, z: seat.z, yaw: seat.yaw, out: seat.out } : null, cafe, bookshop, stalls, loop: loop && { len: loop.len, pts: loop.pts }, dist, speed,
      foxes: foxes.map((f) => ({ x: f.g.position.x, z: f.g.position.z, state: f.state, pets: f.pets, walkable: walkable(f.g.position.x, f.g.position.z) })),
      skiers: skiers.map((s) => ({ x: s.g.position.x, z: s.g.position.z, name: s.fig.name })) }),
    step: (sec, dt = 0.05) => { for (let s = 0; s < sec; s += dt) update(performance.now() / 1000 + s, dt); },
  };
}
