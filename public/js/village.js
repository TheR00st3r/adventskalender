// Lebendigeres Dorf (immer offen): Café und Buchhandlung, drei weitere Weihnachtsmarktstände, Schneefüchse, Eichhörnchen zum Füttern und eine Gruppe Skilangläufer auf einer Rundloipe.
// Wird ganz am Ende des Weltaufbaus angelegt, wenn alle anderen Orte feststehen: Es sucht sich freie Plätze und räumt dort höchstens Bäume und Felsen weg.
// Der Zufallsstrom der Welt (rng) wird nie benutzt, hier gilt ein eigener Zufall: Das übrige Dorf bleibt unverändert.
import * as THREE from 'three';
import { buildVillager, buildFox, buildSquirrel } from './characters.js';
import { mergeStatic, snowRoof, bulbGeometry, lightSpill, firGarland, snowLump, softSnow, boxGeo } from './geom.js';
import { createCrib } from './crib.js';
import { POEMS, poemQuote } from './bookshop.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

const CAFE_LINES = ['☕ Heiße Schokolade mit extra viel Sahne – bitte sehr!', '🥐 Dazu ein warmes Zimthörnchen? Geht aufs Haus.', '☕ Frisch aufgebrüht. Vorsicht, heiß!', '🍰 Heute gibt es Bratapfelkuchen. Duftet das gut!'];
const STALLS = [
  { id: 'nuts', name: 'Gebrannte Mandeln', emoji: '🌰', awning: 0x8a3b2a, label: '🌰 Gebrannte Mandeln probieren', lines: ['🌰 Noch warm und knusprig – eine Tüte für dich!', '🌰 Mmh, Zimt und Zucker. Da kann niemand widerstehen.'] },
  { id: 'candles', name: 'Kerzen & Sterne', emoji: '🕯️', awning: 0x2f5f9e, label: '🕯️ Kerzen anschauen', lines: ['🕯️ Diese hier riecht nach Bienenwachs und Tannengrün.', '⭐ Jeder Strohstern ist von Hand gebunden.'] },
  { id: 'toys', name: 'Holzspielzeug', emoji: '🧸', awning: 0x2f7d4f, label: '🧸 Holzspielzeug anschauen', lines: ['🚂 Eine kleine Holzeisenbahn – fast wie der PolarXpress!', '🐎 Das Schaukelpferd hat sogar eine echte Mähne.'] },
];
const FOX_LINES = ['*schnuppert an deiner Hand*', '*wedelt mit dem buschigen Schwanz*', '*kuschelt sich kurz an*', '*macht einen kleinen Freudensprung*'];
const SQUIRREL_LINES = ['*keckert fröhlich*', '*stopft sich die Backen voll*', '*dreht die Nuss in den Pfötchen*', '*wedelt zum Dank mit dem Puschelschwanz*'];
const SKI_NAMES = ['Resi', 'Toni', 'Vroni', 'Xaver'];
const SKI_LINES = ['Grüß dich! Einmal ums Dorf, dann gibt es Punsch.', 'Links, rechts, links, rechts – nur nicht aus dem Takt kommen!', 'Die Loipe ist heute herrlich schnell.', 'Wartet auf mich! … ach, ich bin ja schon dabei.'];

// Weihnachtsmarkt: feste Anordnung auf einem Kreis um die Marktmitte (auf dem Ringweg), alle schauen dorthin.
// Am Kopf (vom Dorf weg) stehen Glühwein und Dosenbude nebeneinander, außen Mandeln und Kerzen, gegenüber das Spielzeug.
export function marketSpots(head) {
  const R = 4.8, a = Math.atan2(head.z, head.x), mr = Math.hypot(head.x, head.z) - R;
  const on = (u, v) => ({ x: Math.cos(a) * u - Math.sin(a) * v, z: Math.sin(a) * u + Math.cos(a) * v });   // u: vom Dorf weg, v: den Ringweg entlang
  const ring = (deg) => on(mr + R * Math.cos(deg * Math.PI / 180), R * Math.sin(deg * Math.PI / 180));
  return { a, mr, on, mid: on(mr, 0), wine: ring(-21), cans: ring(21), nuts: ring(-62), candles: ring(62), toys: on(mr - 4.7, 0.45) };   // toys: eine Spur versetzt, weg vom Nachbarhaus
}

export function createVillage(env) {
  const { scene, things, player, camera, audio, say, hearts, puff, heightAt, glowTex, softTex, onThing, mode } = env;
  const R = rand(1912), pick = (a) => a[Math.floor(R() * a.length)];
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const bulb = (c) => { const col = new THREE.Color(c); return new THREE.MeshLambertMaterial({ color: col.clone().multiplyScalar(0.6), emissive: col.multiplyScalar(0.75) }); };   // Lambert statt Basic: Licht und Schatten machen die Scheibe zur Kugel
  const lit = (c, k = 1.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const box = (g, w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(boxGeo(w, h, d, mat), mat); m.position.set(x, y, z); g.add(m); return m; };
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
  function findSite(rad, front, want, cost, out = false) {   // out: Vorderseite zeigt von der Mitte weg
    let best = null;
    for (let r = 10; r <= 52; r += 0.5) for (let a = 0; a < 6.283; a += 0.025) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, c = cost(x, z, r, a); if (best && c >= best.s) continue;   // kann nicht mehr gewinnen: teure Prüfung sparen
      const n = room(x, z, rad); if (n === false) continue;
      const fx = x - Math.cos(a) * front * (out ? -1 : 1), fz = z - Math.sin(a) * front * (out ? -1 : 1);
      if (env.pondSd(fx, fz) < 0.8 || env.houses.some((h) => Math.hypot(h.x - fx, h.z - fz) < 2.8) || env.circles.some((c) => Math.hypot(c.x - fx, c.z - fz) < c.r + 0.3) || taken.some((c) => Math.hypot(c.x - fx, c.z - fz) < c.r + 0.6) || !env.zonesFree(fx, fz, 0.5)) continue;
      if (env.lamps.some((l) => [0.45, 0.75, 1, 1.35].some((k) => Math.hypot(l.x - x - (fx - x) * k, l.z - z - (fz - z) * k) < 1.5))) continue;   // keine Laterne vor der Auslage
      const s = c + n * 1.5;
      if (!best || s < best.s) best = { s, x, z, r, a, fx, fz };
    }
    if (!best || best.s > 1e8) { if (!out) console.warn('Kein Platz im Dorf für', want); return null; }
    taken.push({ x: best.x, z: best.z, r: rad }, { x: best.fx, z: best.fz, r: 0.9 });
    env.clearArea(best.x, best.z, rad + 0.5); env.clearArea(best.fx, best.fz, 1.1);
    best.y = heightAt(best.x, best.z); best.rot = out ? Math.atan2(best.x, best.z) : Math.atan2(-best.x, -best.z);
    return best;
  }
  const block = (x, z, r, lock) => { const c = { x, z, r, lock }; env.playerBlockers.push(c); env.colliders()?.push(c); return c; };

  // ---------- Läden ----------
  const smokes = [], glows = [];
  // Café und Buchhandlung als gedrehter Kasten (im eigenen Rahmen: Wände samt Läden, Auslage/Markise vorn, Holzstapel hinten, mit Abstand für die Kamera):
  // zwei Kreise allein ließen die Ecken und die Mitte offen, man sah dann durch die Wände ins Innere
  const shops = [], SHOP = { hx: 2.45, z0: -2.4, z1: 2.2 };
  const toShop = (b, x, z) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; };
  const STAND = { hx: 1.56, z0: -1.14, z1: 1.07 }, BACK = 0.32;   // Marktstände ebenso
  function collide() {
    for (const b of shops) {
      const K = b.k || SHOP;
      let [x, z] = toShop(b, player.x, player.z);
      if (Math.abs(x) >= K.hx || z <= K.z0 || z >= K.z1) continue;
      const px = K.hx - Math.abs(x), pb = z - K.z0, pf = K.z1 - z, m = Math.min(px, pb, pf);
      if (m === px) x = (Math.sign(x) || 1) * K.hx; else if (m === pb) z = K.z0; else z = K.z1;
      const c = Math.cos(b.rot), s = Math.sin(b.rot); player.x = b.x + x * c + z * s; player.z = b.z - x * s + z * c;
    }
  }
  let bookDoor = null, cafeDoor = null;   // Türknöpfe der Buchhandlung und des Cafés (ruhen, solange man drinnen ist)
  function windowTex(kind) {
    return canvas(256, 192, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e8bd74'); gr.addColorStop(1, '#b8702f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (kind === 'books') for (let row = 0; row < 3; row++) { let x = 10; while (x < w - 18) { const bw = 8 + ((x * 7 + row * 13) % 11), bh = 34 + ((x * 3 + row * 5) % 16); g.fillStyle = ['#8e2f2f', '#2f5f8e', '#2f6e4c', '#7a4a8e', '#a8782f'][(x + row * 2) % 5]; g.fillRect(x, 60 + row * 58 - bh, bw, bh); x += bw + 2; } g.fillStyle = '#5a3a22'; g.fillRect(0, 60 + row * 58, w, 7); }
      else { g.fillStyle = '#5a3a22'; g.fillRect(0, 140, w, 52); for (let i = 0; i < 3; i++) { const x = 38 + i * 82; g.fillStyle = '#fff'; g.fillRect(x, 108, 34, 32); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(x + 36, 122, 9, -1.4, 1.4); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 17, 100); g.bezierCurveTo(x + 2, 80, x + 32, 70, x + 17, 46); g.stroke(); } }
      g.strokeStyle = '#4a2f18'; g.lineWidth = 12; g.strokeRect(0, 0, w, h); g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    });
  }
  // Bretter in Metern statt je Fläche gestreckt: die Textur hat 6 Bretter, je 20 cm
  const PW6 = 1.2;
  function boards(m) {
    const { width: w, height: h, depth: d } = m.geometry.parameters, uv = m.geometry.attributes.uv, size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // Flächen der BoxGeometry, je 4 Ecken
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * size[i >> 2][0] / PW6, uv.getY(i) * size[i >> 2][1] / PW6);
    return m;
  }
  function shop(kind, site) {
    const cafe = kind === 'cafe', g = new THREE.Group(); g.position.set(site.x, site.y, site.z); g.rotation.y = site.rot; scene.add(g);
    const wall = env.planks(cafe ? 0xc86c48 : 0x4a7a8a), wood = lam(0x4a2f1c), snow = softSnow(lam(0xf6f9ff)), stone = lam(0x6a6f80);
    box(g, 4.1, 0.2, 3.3, stone, 0, 0.1, 0); boards(box(g, 3.9, 2.5, 3.1, wall, 0, 1.45, 0));
    for (const sx of [-1.95, 1.95]) for (const sz of [-1.55, 1.55]) box(g, 0.16, 2.5, 0.16, wood, sx, 1.45, sz);
    // Satteldach mit Schnee, Giebel vorne
    { const sh = new THREE.Shape(); sh.moveTo(-1.95, 0); sh.lineTo(1.95, 0); sh.lineTo(0, 1.35); sh.closePath(); const gb = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 3.1, bevelEnabled: false }), wall); const uv = gb.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / PW6, uv.getY(i) / PW6); gb.position.set(0, 2.7, -1.55); g.add(gb);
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
    for (let i = 0; i < 13; i++) { const b = new THREE.Mesh(bulbGeometry(0.043), bulb([0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6][i % 5])); b.position.set(-1.8 + i * 0.3, 2.3 - Math.abs(Math.sin(i * 1.05)) * 0.07, 2.12); g.add(b); }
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
    glows.push(glow(g, 0xffb860, 0.24, 4.2, 2.8, -0.4, 1.4, 2.0));
    { const front = lightSpill(5.2, 3.8, 0.42); front.position.set(-0.3, 0.07, 1.65); g.add(front); for (const s of [-1, 1]) { const side = lightSpill(2.6, 2.2, 0.3); side.position.set(s * 2.05, 0.07, 0); side.rotation.y = s * Math.PI / 2; g.add(side); } } glow(g, 0xffc070, 0.4, 1.6, 1.6, 1.1, 2.2, 1.8);
    g.updateMatrixWorld(true);
    const at = (x, z) => g.localToWorld(new THREE.Vector3(x, 0, z));
    for (const x of [-0.85, 0.85]) { const p = at(x, 0); block(p.x, p.z, 1.65); env.figBlockers.push({ x: p.x, z: p.z, r: 2.0 }); }
    if (cafe) { const p = at(-0.9, 2.4); block(p.x, p.z, 0.55); makeSeat(g, site); }
    const top = g.localToWorld(new THREE.Vector3(-1.1, 4.6, -0.8));
    if (cafe) for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe3ee, transparent: true, opacity: 0, depthWrite: false })); s.userData = { ph: i / 5, p: top }; scene.add(s); smokes.push(s); }
    shops.push({ x: site.x, z: site.z, rot: site.rot });
    const door = at(1.1, 2.4), win = g.localToWorld(new THREE.Vector3(1.1, 2.4, 1.9));
    let n = 0;
    const thing = { x: door.x, z: door.z, see: at(1.1, 1.75), w: 1.0, r: 1.7, label: cafe ? (env.enterCafe ? '☕ Ins Café Zimtstern gehen' : '☕ Im Café etwas bestellen') : env.enterBookshop ? '📖 In die Buchhandlung gehen' : '📖 In der Buchhandlung stöbern', action: () => {
      if (cafe && env.enterCafe) env.enterCafe();   // hinein (cafe.js), bestellt wird drinnen am Tresen
      else if (cafe) { puff(win, 7); audio?.cup?.(); onThing?.('cafe', CAFE_LINES[n++ % CAFE_LINES.length]); }
      else if (env.enterBookshop) env.enterBookshop();   // hinein (bookshop.js), drinnen gibt es die Gedichte
      else { audio?.rustle?.(); onThing?.('bookshop', poemQuote(POEMS[n++ % POEMS.length])); }
    } };
    things.push(thing); if (!cafe) bookDoor = thing; else cafeDoor = thing;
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
    seat.thing = { x: out.x, z: out.z, see: { x: mp.x, z: mp.z }, w: 0.9, r: 1.15, label: '🪑 An den Tisch setzen', action: () => sit_() };
    seat.sipThing = { label: '☕ Einen Schluck trinken', action: () => sip() };
    things.push(seat.thing);
  }
  // Sitzen (Café-Tisch oder Baumstamm am Lagerfeuer): cur = der besetzte Platz
  let cur = null;
  function occupy(place) {
    cur = place; seat.t = 0; seat.lift = 0;
    player.x = place.x; player.z = place.z; player.yaw = place.yaw; player.pitch = place.pitch; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0;
  }
  function sit_() {
    if (cur) return;
    seat.on = true; seat.sits++; seat.mug.visible = true;
    seat.from = { yaw: player.yaw, pitch: player.pitch };
    occupy({ x: seat.x, z: seat.z, y: seat.y, yaw: seat.yaw, pitch: -0.3, out: seat.out, sipThing: seat.sipThing, leave: (quiet) => { seat.on = false; seat.mug.visible = false; if (!quiet) onThing?.('cafe-stand', { sips: seat.sips }); } });
    audio?.cup?.(); onThing?.('cafe-sit', { n: seat.sits });
  }
  function stand(quiet = false) {
    if (!cur) return;
    const p = cur; cur = null;
    player.x = p.out.x; player.z = p.out.z; player.pitch = -0.05; player.vx = player.vz = 0;
    p.leave(quiet);
  }
  // ---------- Lagerfeuer: auf einem der Baumstämme sitzen und die Hände wärmen ----------
  const camp = { sits: 0, warms: 0, benches: [] };
  const WARM = ['🔥 Ahh, das tut den kalten Fingern gut.', '🔥 Es knistert und knackt – Funken steigen in die Nacht.', '🔥 Die Wangen glühen schon ganz rot.', '🔥 Es duftet nach Holzfeuer und Tannenharz.', '🔥 Hier möchte man gar nicht mehr aufstehen.'];
  if (env.fire) for (let k = 0; k < 3; k++) {
    const a = 0.5 + k * 2.09, at = (r) => ({ x: env.fire.x + Math.cos(a) * r, z: env.fire.z + Math.sin(a) * r }), p = at(2.68), out = at(3.45);
    const place = { ...p, y: heightAt(p.x, p.z) + 1.12, yaw: Math.atan2(Math.cos(a), Math.sin(a)), pitch: -0.2, out, leave: () => {},
      sipThing: { label: '🔥 Hände wärmen', action: () => { if (!cur) return; seat.lift = 1; camp.warms++; audio?.pop?.(); onThing?.('fire-warm', { text: WARM[(camp.warms - 1) % WARM.length] }); } } };
    const thing = { x: p.x, z: p.z, w: 0.9, r: 1.25, label: '🪵 Ans Lagerfeuer setzen', action: () => { if (cur) return; camp.sits++; occupy(place); audio?.pop?.(); onThing?.('fire-sit', { n: camp.sits }); } };
    things.push(thing); camp.benches.push(p);
  }
  function sip() { if (!seat.on) return; seat.sips++; audio?.sip?.(); seat.t = Math.max(seat.t, 0.001); seat.lift = 1; onThing?.('cafe-sip', { n: seat.sips, text: SIPS[(seat.sips - 1) % SIPS.length] }); }
  // statt Gehen: sitzen und umschauen; loslaufen (oder Esc) steht auf
  function sitView(dt, move) {
    seat.t += dt;
    if (!cur) return;
    if (move && seat.t > 0.35) { stand(); return; }
    seat.lift = Math.max(0, (seat.lift || 0) - dt * 1.1);
    const k = Math.sin(Math.PI * (1 - seat.lift)) * (seat.lift > 0 ? 1 : 0);   // beim Trinken kurz zurücklehnen
    player.y = cur.y + k * 0.02;
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + k * 0.22, player.yaw, 0);
  }
  function tickSeat(t) { if (!seat.on) return; for (const s of seat.steam) { const ph = (t * 0.35 + s.userData.ph) % 1; s.position.set(Math.sin(t * 1.7 + s.userData.ph * 9) * 0.025, 0.14 + ph * 0.3, 0); s.scale.setScalar(0.05 + ph * 0.12); s.material.opacity = (1 - ph) * Math.min(1, ph * 5) * 0.34; } }

  // ---------- Marktstände ----------
  function stall(S, site) {
    const g = new THREE.Group(); g.position.set(site.x, site.y, site.z); g.rotation.y = site.rot; scene.add(g);
    const wood = env.planks(0x7a5434), snow = softSnow(lam(0xffffff)), warm = (c) => lam(c, { emissive: new THREE.Color(c).multiplyScalar(0.28) });
    boards(box(g, 2.2, 0.95, 0.85, wood, 0, 0.48, 0.15)); box(g, 2.3, 0.08, 0.95, env.planks(0xc9ab7c), 0, 0.98, 0.15);
    for (const sx of [-1, 1]) { box(g, 0.09, 2.6, 0.09, wood, sx * 1.1, 1.3, -0.25); box(g, 0.09, 2.2, 0.09, wood, sx * 1.1, 1.1, 0.6); }
    boards(box(g, 2.2, 1.0, 0.07, wood, 0, 0.5, -0.29)); boards(box(g, 2.12, 1.1, 0.06, env.planks(0xb98a58, { emissive: 0x3a2008 }), 0, 1.55, -0.29));   // Innenrückwand: helle Bretter, leicht vom Lampenlicht erwärmt for (const y of [1.42, 1.78]) box(g, 2.1, 0.05, 0.2, wood, 0, y, -0.18);
    for (let i = 0; i < 8; i++) box(g, 0.3, 0.07, 1.7, lam(i % 2 ? 0xffffff : S.awning), -1.05 + i * 0.3, 2.39, 0.05).rotation.x = 0.32;
    { const sn = snowRoof(snow, 2.5, 1.8); sn.position.set(0, 2.425, 0.05); sn.rotation.x = 0.32; g.add(sn); }   // gleiche Lage und Neigung wie die Streifen: der Schnee liegt auf
    for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(bulbGeometry(0.043), lit([0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6][i % 5], 1.6)); b.position.set(-1.1 + i * 0.244, 2.18 - Math.abs(Math.sin(i * 0.9)) * 0.07, 0.86); g.add(b); }
    board(g, signTex(S.name, '', '#4a2f1c'), 1.35, 0.34, 0, 2.07, 0.87);
    if (S.id === 'nuts') { const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.2, 18), warm(0xb0703a)); pan.position.set(-0.55, 1.12, 0.2); g.add(pan);
      for (let i = 0; i < 34; i++) { const a = i * 2.4, r = Math.sqrt(i / 34) * 0.27; const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), warm(i % 3 ? 0x8a4a22 : 0xa8602a)); m.position.set(-0.55 + Math.cos(a) * r, 1.24, 0.2 + Math.sin(a) * r); m.scale.set(1, 0.7, 1.3); g.add(m); }
      for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 10), warm(i % 2 ? 0xffffff : 0xd43a3f)); c.position.set(0.1 + i * 0.21, 1.15, 0.35); c.rotation.x = Math.PI; g.add(c);
        for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5), warm(k % 2 ? 0x8a4a22 : 0xa8602a)); m.position.set(0.1 + i * 0.21 + Math.cos(k * 2.4) * 0.012 * k, 1.285 + (k < 2 ? 0.03 : 0), 0.35 + Math.sin(k * 2.4) * 0.012 * k); m.scale.set(1, 0.75, 1.35); m.rotation.y = k; g.add(m); } }
      box(g, 1.08, 0.07, 0.12, wood, 0.52, 1.06, 0.35); }
    else if (S.id === 'candles') { for (let i = 0; i < 11; i++) { const h = 0.16 + (i % 4) * 0.08, x = -0.92 + i * 0.18, z = 0.2 + (i % 2) * 0.2; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, h, 10), warm([0xd43a3f, 0xf3ead6, 0xd9a03a, 0x2f7d4f][i % 4])); c.position.set(x, 1.02 + h / 2, z); g.add(c); const f = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), lit(0xffc860, 2.6)); f.position.set(x, 1.06 + h, z); f.scale.y = 1.7; g.add(f); }
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), lit(0xffd870, 1.1)); s.position.set(-0.8 + i * 0.4, 1.7 + (i % 2) * 0.14, -0.2); s.scale.z = 0.25; g.add(s); } }
    else {
      for (let i = 0; i < 3; i++) { const x = -0.9 + i * 0.27; box(g, 0.24, 0.1, 0.16, warm([0xc4262e, 0x2f6fb3, 0x2f9e66][i]), x, 1.11, 0.38); for (const dx of [-0.07, 0.07]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 12), warm(0x2a1c14)); w.position.set(x + dx, 1.065, 0.38); w.rotation.x = Math.PI / 2; g.add(w); }
        if (!i) { box(g, 0.09, 0.13, 0.15, warm(0x8e2f2f), x - 0.07, 1.22, 0.38); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.11, 10), warm(0x2a1c14)); c.position.set(x + 0.06, 1.21, 0.38); g.add(c); }
        else for (let k = 0; k < 2; k++) box(g, 0.08, 0.08, 0.1, warm(k ? 0xd9a03a : 0xf3ead6), x - 0.05 + k * 0.1, 1.2, 0.38).rotation.y = i + k; }
      { const hx = 0.45, coat = warm(0xc99a5e), dark = warm(0x4a2a16), red = warm(0xc4262e);   // Schaukelpferd
        for (const z of [0.29, 0.45]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 6, 20, 1.5), red); r.position.set(hx, 1.38, z); r.rotation.z = -Math.PI / 2 - 0.75; g.add(r); }
        for (const dx of [-0.11, 0.11]) for (const z of [0.31, 0.43]) box(g, 0.035, 0.18, 0.035, coat, hx + dx, 1.14, z).rotation.z = dx;
        box(g, 0.32, 0.13, 0.14, coat, hx, 1.27, 0.37); box(g, 0.09, 0.2, 0.1, coat, hx + 0.16, 1.38, 0.37).rotation.z = -0.45; box(g, 0.16, 0.085, 0.09, coat, hx + 0.24, 1.47, 0.37).rotation.z = -0.25;
        box(g, 0.035, 0.22, 0.04, dark, hx + 0.12, 1.41, 0.37).rotation.z = -0.45; box(g, 0.04, 0.17, 0.05, dark, hx - 0.19, 1.25, 0.37).rotation.z = -0.6; box(g, 0.13, 0.04, 0.16, red, hx - 0.01, 1.35, 0.37); }
      for (let i = 0; i < 2; i++) { const x = 0.82 + i * 0.16, t = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 14), warm([0x2f6fb3, 0x2f9e66][i])); t.position.set(x, 1.12, 0.22 + i * 0.16); g.add(t); const k = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), warm(0xf3c9a5)); k.position.set(x, 1.255, 0.22 + i * 0.16); g.add(k); } }
    // Auslage auf den beiden Regalbrettern, dazu Tannengrün am Tresen
    for (const [row, y] of [1.445, 1.805].entries()) for (let i = 0; i < 8; i++) { const x = -0.88 + i * 0.25, k = (i + row * 2) % 4, c = [0xc4262e, 0xf3ead6, 0x2f7d4f, 0x2f6fb3][k];
      if (S.id === 'nuts') { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 10), warm(0x9a5628)); j.position.set(x, y + 0.07, -0.17); g.add(j); box(g, 0.15, 0.035, 0.15, warm(c), x, y + 0.155, -0.17); }
      else if (S.id === 'candles') { const h = 0.1 + ((i * 3 + row) % 4) * 0.035, m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h, 10), warm(c)); m.position.set(x, y + h / 2, -0.17); g.add(m); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), lit(0xffc860, 2.4)); fl.position.set(x, y + h + 0.03, -0.17); fl.scale.y = 1.7; g.add(fl); }
      else if (k % 2) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 8), warm(0x2f7d4f)); t.position.set(x, y + 0.11, -0.17); g.add(t); }
      else { box(g, 0.14, 0.14, 0.12, warm(c), x, y + 0.07, -0.17); box(g, 0.09, 0.09, 0.09, warm(0xd9a03a), x, y + 0.185, -0.17).rotation.y = 0.7; } }
    g.add(firGarland(-1.1, 1.1, 0.9, 0.62, 3, 0.15));
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), warm(0xd43a3f)); b.position.set(-0.83 + i * 0.55, 0.79, 0.73); g.add(b); }
    // Rückseite: Bretterwand mit Namensschild, Kranz und Tannengirlande (man kommt auch von hinten auf den Markt zu)
    // Rückwand bis zum Boden: keine Kante auf Höhe der unteren Wand (dort flackerten zwei Flächen auf y = 1.0)
    box(g, 2.2, 2.6, 0.04, wood, 0, 1.3, -0.34); for (let i = 0; i < 9; i++) box(g, 0.025, 2.58, 0.02, lam(0x4a2f1c), -1.0 + i * 0.25, 1.3, -0.365);
    const back = board(g, signTex(S.name, '', '#4a2f1c'), 1.35, 0.34, 0, 1.78, -0.385); back.rotation.y = Math.PI;
    g.add(firGarland(-1.1, 1.1, 2.2, -0.72, 3, 0.14));
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), lit([0xff5a5a, 0xffd35a, 0x6cc0ff][i % 3], 1.5)); b.position.set(-0.92 + i * 0.37, 2.09, -0.47); g.add(b); }
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 8, 20), warm(0x226040)); wreath.position.set(0, 1.12, -0.39); g.add(wreath);
    for (const k of [-1, 1]) box(g, 0.17, 0.09, 0.05, warm(0xc4262e), k * 0.085, 0.88, -0.45).rotation.z = k * 0.5;
    for (let i = 0; i < 5; i++) { const a = 0.6 + i * 1.256, b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), warm(0xd43a3f)); b.position.set(Math.cos(a) * 0.24, 1.12 + Math.sin(a) * 0.24, -0.47); g.add(b); }
    for (const c of g.children) if (c.position.z < -0.1) c.position.z -= BACK;   // Platz fürs Standpersonal zwischen Tresen und Rückwand
    mergeStatic(g);
    glow(g, 0xffb25a, 0.05, 3.4, 2.4, 0, 1.5, 0.5);
    g.updateMatrixWorld(true);
    block(site.x, site.z, 1.3); env.figBlockers.push({ x: site.x, z: site.z, r: 1.7 });
    const front = g.localToWorld(new THREE.Vector3(0, 0, 1.75)), over = g.localToWorld(new THREE.Vector3(0, 1.9, 0.6));
    let n = 0;
    things.push({ x: front.x, z: front.z, see: { x: site.x, z: site.z }, w: 1.5, r: 1.5, label: S.label, action: () => { puff(over, 6); audio?.pop?.(); onThing?.('stall', { id: S.id, text: S.lines[n++ % S.lines.length] }); } });
    return { id: S.id, x: site.x, z: site.z, front: { x: front.x, z: front.z } };
  }

  // Erst die großen Häuser (nah an der Dorfmitte), dann die Stände möglichst beim vorhandenen Stand
  const near = (x, z, r) => r;
  const cafeSite = findSite(2.7, 3.4, 'Café', near);
  const cafe = cafeSite && shop('cafe', cafeSite);
  const bookSite = findSite(2.7, 3.4, 'Buchhandlung', (x, z, r) => r + (cafe ? Math.min(14, Math.hypot(x - cafe.x, z - cafe.z)) * 0.5 : 0));
  const bookshop = bookSite && shop('book', bookSite);
  const stalls = [];
  const SPOTS = marketSpots(env.market), { mid, mr, a: stallA } = SPOTS;
  for (const S of STALLS) {
    const p = SPOTS[S.id], rot = Math.atan2(mid.x - p.x, mid.z - p.z), site = { x: p.x, z: p.z, y: heightAt(p.x, p.z), rot }, fx = p.x + Math.sin(rot) * 2, fz = p.z + Math.cos(rot) * 2;
    taken.push({ x: p.x, z: p.z, r: 1.55 }, { x: fx, z: fz, r: 0.9 }); env.clearArea(p.x, p.z, 2.05); env.clearArea(fx, fz, 1.1);
    stalls.push(stall(S, site)); shops.push({ x: site.x, z: site.z, rot: site.rot, k: STAND });
  }
  for (const p of [env.stall, SPOTS.cans, ...stalls]) {   // Lichtschein vor jeder Bude, zur Marktmitte hin
    const a = Math.atan2(mid.x - p.x, mid.z - p.z), s = lightSpill(3.8, 3.0, 0.36); s.rotation.y = a;
    s.position.set(p.x + Math.sin(a) * 0.55, heightAt(p.x, p.z) + 0.07, p.z + Math.cos(a) * 0.55); scene.add(s);
  }
  // Standpersonal: hinter dem Tresen auf einem Podest (up), in der Dosenbude seitlich neben den Dosen, außerhalb der Wurfbahn
  const vendors = [];
  { const staff = [   // Bude, Versatz (x, z) und Höhe im Standrahmen, Farben
      [env.stall, -0.35, -0.1, 0.27, { coat: 0x8e2f3a, hat: 0xc4262e, scarf: 0x2f7d4f, beard: true }],
      [SPOTS.cans, -0.98, 0.04, 0.08, { coat: 0x2f5f9e, hat: 0xc4262e, scarf: 0xf3d36a }],
      [SPOTS.nuts, 0.02, -0.1, 0.27, { coat: 0x6a3a7e, hat: 0x2f7d4f, scarf: 0xe5484d, hair: 0xb0703a }],
      [SPOTS.candles, 0.1, -0.1, 0.27, { coat: 0x2f6e4c, hat: 0xc9822b, scarf: 0xf6f3ec, hair: 0x2a1c14 }],
      [SPOTS.toys, -0.15, -0.1, 0.27, { coat: 0xb5483a, hat: 0x2f6fb3, scarf: 0xffd25a, beard: true, hair: 0xd8d0c0 }],
    ];
    for (const [p, x, z, up, colors] of staff) {
      const a = Math.atan2(mid.x - p.x, mid.z - p.z), c = Math.cos(a), s = Math.sin(a), g = buildVillager(colors);
      g.position.set(p.x + x * c + z * s, heightAt(p.x, p.z) + up, p.z - x * s + z * c); g.rotation.y = a; scene.add(g);
      vendors.push({ g, a, ph: vendors.length * 1.7 });
    }
  }
  function tickVendors(t) {   // atmen, sich umsehen; wer nah herankommt, wird angeschaut und mit Winken begrüßt
    for (const v of vendors) {
      const P = v.g.userData.parts, near = Math.hypot(player.x - v.g.position.x, player.z - v.g.position.z) < 4;
      const want = near ? clamp(angDiff(v.a, Math.atan2(player.x - v.g.position.x, player.z - v.g.position.z)), -0.8, 0.8) : Math.sin(t * 0.5 + v.ph) * 0.35;
      P.head.rotation.y += (want - P.head.rotation.y) * 0.08;
      P.armR.rotation.z += ((near && Math.sin(t * 0.7 + v.ph) > 0.4 ? 2.2 + Math.sin(t * 9) * 0.3 : 0.1) - P.armR.rotation.z) * 0.12;
    }
  }
  shops.push({ x: env.stall.x, z: env.stall.z, rot: Math.atan2(env.stall.fx, env.stall.fz), k: { hx: 1.75, z0: -1.07, z1: 1.35 } });   // Glühweinstand (world.js)
  env.clearArea(env.stall.x, env.stall.z, 2.4);
  taken.push({ x: SPOTS.cans.x, z: SPOTS.cans.z, r: 1.55 }); env.clearArea(SPOTS.cans.x, SPOTS.cans.z, 2.05);   // Platz für die Dosenwurfbude (dosenwerfen.js)
  taken.push({ x: mid.x, z: mid.z, r: 2.6 }); env.clearArea(mid.x, mid.z, 5);

  // ---------- Wege, Pflaster, Lichter ----------
  const BULBS = [0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6];
  // Pflaster in geraden Reihen (ohne die Ringe des Dorfplatzes), rund mit weichem Rand und Schneeresten
  const paveTex = (r) => canvas(1024, 1024, (c, s) => {
    const rnd = rand(23), px = s / (2 * r), bh = 0.27 * px, bw = 0.34 * px, j = () => (rnd() - 0.5) * bh * 0.2;
    c.fillStyle = '#4d5777'; c.fillRect(0, 0, s, s);
    for (let row = 0, y = 0; y < s; row++, y += bh) for (let x = -rnd() * bw; x < s;) {   // Kopfsteine wie auf dem Dorfplatz: unregelmäßig, gewölbt, Schnee in den Fugen
      const w = bw * (0.7 + rnd() * 0.7), t = 128 + rnd() * 62, warm = rnd() < 0.25 ? 12 + rnd() * 10 : 0, col = (k) => `rgb(${t - 12 + warm + k | 0},${t + 2 + k | 0},${t + 30 - warm + k | 0})`;
      const q = [[x + 2 + j(), y + 2 + j()], [x + w - 2 + j(), y + 2 + j()], [x + w - 2 + j(), y + bh - 2 + j()], [x + 2 + j(), y + bh - 2 + j()]], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const g = c.createRadialGradient(x + w / 2 - bh * 0.15, y + bh * 0.35, 1, x + w / 2, y + bh / 2, Math.max(w, bh) * 0.7); g.addColorStop(0, col(26)); g.addColorStop(0.55, col(4)); g.addColorStop(1, col(-34)); c.fillStyle = g;
      c.beginPath(); c.moveTo(...mid(q[3], q[0])); for (let n = 0; n < 4; n++) c.quadraticCurveTo(...q[n], ...mid(q[n], q[(n + 1) % 4])); c.fill();
      if (rnd() < 0.3) { c.fillStyle = 'rgba(238,244,255,0.6)'; for (let n = 0, m = 3 + rnd() * 7; n < m; n++) { c.beginPath(); c.arc(x + rnd() * w, y + rnd() * 3, 1 + rnd() * 1.6, 0, 6.2832); c.fill(); } }
      x += w;
    }
    for (let i = 0; i < 700; i++) { const a = rnd() * 6.2832, edge = Math.sqrt(rnd()), p = rnd(); if (p > 0.15 + edge * edge * 0.85) continue;
      const x = s / 2 + Math.cos(a) * edge * s / 2, y = s / 2 + Math.sin(a) * edge * s / 2, R = (0.05 + rnd() * 0.13) * px, g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(245,249,255,0.45)'); g.addColorStop(1, 'rgba(245,249,255,0)'); c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2); }
    for (let i = 0; i < 2600; i++) { const a = rnd() * 6.2832, q = Math.sqrt(rnd()) * s / 2; c.fillStyle = i % 3 ? 'rgba(250,252,255,0.55)' : 'rgba(30,36,60,0.45)'; c.fillRect(s / 2 + Math.cos(a) * q, s / 2 + Math.sin(a) * q, 2, 2); }   // Körnung
    c.globalCompositeOperation = 'destination-in';
    const m = c.createRadialGradient(s / 2, s / 2, s * 0.4, s / 2, s / 2, s * 0.5); m.addColorStop(0, '#fff'); m.addColorStop(1, '#fff0'); c.fillStyle = m; c.fillRect(0, 0, s, s);
  });
  const paveTexs = new Map();
  function paving(g, x, z, r, rot = 0, y = 0.047) {
    if (!paveTexs.has(r)) { const t = paveTex(r); t.anisotropy = 8; paveTexs.set(r, t); }
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 56), new THREE.MeshLambertMaterial({ map: paveTexs.get(r), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.renderOrder = 3; m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, heightAt(x, z) + y, z); g.add(m); return m;
  }
  function garland(g, a, b, sag = 0.35) {   // durchhängende Lichterkette von a nach b ({x, y, z})
    const n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.42)), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.012, 4), lam(0x20242c)));
    for (let i = 1; i < n; i++) { const m = new THREE.Mesh(bulbGeometry(0.047), bulb(BULBS[i % 5])); m.position.copy(pts[i]); m.position.y -= 0.05; g.add(m); }
  }
  let market = null;
  if (stalls.length) {
    const all = [env.stall, SPOTS.cans, ...stalls], cx = mid.x, cz = mid.z, ac = stallA;
    market = { x: cx, z: cz, arches: [], tables: [] };
    const g = new THREE.Group(); scene.add(g);
    paving(g, cx, cz, 6.6, Math.atan2(-Math.cos(ac), -Math.sin(ac)));   // Reihen längs zum Ringweg
    const wood = lam(0x4a2f1c), snow = softSnow(lam(0xf6f9ff)), red = lam(0xc6303a), white = lam(0xf4efe6);
    const polar = (a, r) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
    const tops = [];
    for (const side of [-1, 1]) {   // zwei Eingangsbögen über dem Ringweg, dicht an den Ständen: die Türchen der Nachbarhäuser bleiben frei
      const a = ac + side * 0.295, inner = polar(a, 15.1), outer = polar(a, 18.7), mid = polar(a, 16.9), arch = new THREE.Group(); arch.position.set(mid.x, heightAt(mid.x, mid.z), mid.z); arch.rotation.y = Math.atan2(side * Math.sin(a), -side * Math.cos(a)); g.add(arch);   // Schild schaut nach außen, dem Ankommenden entgegen
      for (const p of [inner, outer]) { const post = new THREE.Group(); post.position.set(p.x, heightAt(p.x, p.z), p.z); g.add(post);
        for (let i = 0; i < 10; i++) box(post, 0.17, 0.32, 0.17, i % 2 ? white : red, 0, 0.16 + i * 0.32, 0); box(post, 0.26, 0.1, 0.26, snow, 0, 3.25, 0); block(p.x, p.z, 0.2); env.figBlockers.push({ x: p.x, z: p.z, r: 0.45 }); }
      box(arch, 3.75, 0.13, 0.15, wood, 0, 3.12, 0); box(arch, 3.8, 0.07, 0.2, snow, 0, 3.22, 0);
      const tex = signTex('Weihnachtsmarkt', '', '#6e2a1c');
      for (const f of [1, -1]) { const b = board(arch, tex, 2.3, 0.67, 0, 2.7, f * 0.09); if (f < 0) b.rotation.y = Math.PI; }
      box(arch, 2.42, 0.78, 0.14, wood, 0, 2.7, 0);
      for (let i = 0; i < 15; i++) for (const f of [1, -1]) { const m = new THREE.Mesh(bulbGeometry(0.038), bulb(BULBS[i % 5])); m.position.set(-1.54 + i * 0.22, 2.24 - Math.abs(Math.sin(i * 0.9)) * 0.04, f * 0.08); arch.add(m); }
      tops.push({ a, outer: { x: outer.x, y: 3.15, z: outer.z } });
      market.arches.push({ x: mid.x, z: mid.z, posts: [inner, outer] });
    }
    // Lichterketten im Bogen: von Eingang zu Eingang über die Stände und die Dosenbude (innen steht das Nachbarhaus zu nah)
    const ang = (p) => angDiff(ac, Math.atan2(p.z, p.x)), roof = (p) => ({ x: p.x, y: p === SPOTS.cans ? 3.05 : 2.95, z: p.z });
    const chain = [tops[0].outer, ...all.filter((p) => Math.hypot(p.x, p.z) >= mr).sort((p, q) => ang(p) - ang(q)).map(roof), tops[1].outer];
    for (let i = 0; i + 1 < chain.length; i++) garland(g, chain[i], chain[i + 1]);
    // zwei Stehtische mit Bechern, links und rechts der Marktmitte
    const ringT = canvas(128, 128, (c) => { c.fillStyle = '#a87a4a'; c.fillRect(0, 0, 128, 128); for (let k = 8; k < 60; k += 7) { c.strokeStyle = 'rgba(80,48,22,.55)'; c.lineWidth = 2; c.beginPath(); c.arc(68, 60, k, 0, 7); c.stroke(); } c.strokeStyle = 'rgba(238,244,255,.8)'; c.lineWidth = 7; c.beginPath(); c.arc(64, 64, 60, 1.6, 4.9); c.stroke(); });
    const ringM = new THREE.MeshLambertMaterial({ map: ringT });
    for (const d of [-1.75, 1.75]) {
      const p = SPOTS.on(mr, d), t = new THREE.Group(); t.position.set(p.x, heightAt(p.x, p.z), p.z); g.add(t);
      box(t, 0.1, 1.0, 0.1, wood, 0, 0.5, 0); box(t, 0.55, 0.06, 0.55, wood, 0, 0.03, 0);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 18), wood); top.position.y = 1.02; t.add(top);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.385, 24).rotateX(-Math.PI / 2), ringM); face.position.y = 1.052; t.add(face);
      for (const [dx, dz, c] of [[0.15, 0.08, 0xd43a3f], [-0.13, -0.1, 0x2f6fb3]]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), lam(c, { emissive: new THREE.Color(c).multiplyScalar(0.3) })); cup.position.set(dx, 1.11, dz); t.add(cup); }
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8), lam(0xf3ead6)); c.position.set(0.02, 1.1, 0.16); t.add(c); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), lit(0xffc860, 2.2)); fl.position.set(0.02, 1.18, 0.16); t.add(fl);
      block(p.x, p.z, 0.42); env.figBlockers.push({ x: p.x, z: p.z, r: 0.7 }); market.tables.push(p);
    }
    mergeStatic(g);
    glow(scene, 0xffb860, 0.16, 11, 4.5, cx, 1.6, cz);
  }

  // ---------- Vorplätze vor Café und Buchhandlung ----------
  for (const s of [cafe, bookshop]) if (s) { const x = s.x + Math.sin(s.rot) * 2.55, z = s.z + Math.cos(s.rot) * 2.55; paving(scene, x, z, 2.5, s.rot, 0.049); }

  // ---------- Schneefüchse ----------
  const foxes = [];
  const walkable = (x, z) => { const r = Math.hypot(x, z); return r > 8.5 && r < 62 && env.pondSd(x, z) > 1 && !env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 3) && !taken.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.3) && env.zonesFree(x, z, 0.6); };
  function freeSpot(cx, cz, d0, d1, rnd = R) { for (let k = 0; k < 80; k++) { const a = rnd() * 6.283, d = d0 + rnd() * (d1 - d0), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (walkable(x, z)) return { x, z }; } return null; }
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

  // ---------- Eichhörnchen ----------
  // Sie wohnen bei Bäumen rund ums Dorf. „Füttern“ wirft ihnen eine Nuss hin: hinlaufen, aufrichten, knabbern. Je öfter, desto zutraulicher.
  const Q = rand(3011), line = () => SQUIRREL_LINES[Math.floor(Q() * SQUIRREL_LINES.length)];   // eigener Zufall: Füchse und Loipe bleiben, wie sie sind
  const squirrels = [], nutMat = lam(0xa56a34, { emissive: 0x2a1708 }), nutGeo = new THREE.SphereGeometry(0.045, 10, 8);
  for (let i = 0; i < 4; i++) {
    const home = (() => {   // neben einem Baum, auf der Seite zum Dorf hin; je ein Viertel des Rings
      const want = i * 1.571 + 1.1;
      const list = env.trees.map((o) => ({ o, d: Math.abs(angDiff(want, Math.atan2(o.z, o.x))) + Math.abs(Math.hypot(o.x, o.z) - 22) * 0.04 })).sort((a, b) => a.d - b.d);
      for (const { o } of list) { const r = Math.hypot(o.x, o.z) || 1, x = o.x - o.x / r * (o.r + 0.8), z = o.z - o.z / r * (o.r + 0.8); if (walkable(x, z) && !squirrels.some((q) => Math.hypot(q.home.x - x, q.home.z - z) < 8)) return { x, z }; }
      return freeSpot(0, 0, 18, 36, Q) || { x: 0, z: -12 };
    })();
    const g = buildSquirrel(); g.position.set(home.x, heightAt(home.x, home.z), home.z); g.rotation.y = Q() * 6; scene.add(g);
    const fig = { g, name: 'Eichhörnchen', snowman: false, quotes: SQUIRREL_LINES, state: 'idle', hop: 0, wave: 0, idle: 0 };
    g.traverse((o) => { o.userData.fig = fig; });
    const nut = new THREE.Mesh(nutGeo, nutMat); nut.visible = false; scene.add(nut);
    const q = { g, fig, home, nut, state: 'sit', t: 1 + Q() * 3, tx: home.x, tz: home.z, ph: Q() * 6, fed: 0, up: 0, thing: null };
    q.thing = { x: home.x, z: home.z, r: 2.4, label: '🌰 Eichhörnchen füttern', action: () => feed(q) };
    fig.tap = (dist) => { if (dist < 6) feed(q); else say(fig, line()); };
    things.push(q.thing); squirrels.push(q);
  }
  function feed(q) {
    if (q.state === 'fetch' || q.state === 'eat') return;   // erst aufessen
    const p = q.g.position, dx = camera.position.x - p.x, dz = camera.position.z - p.z, d = Math.hypot(dx, dz) || 1;
    let k = Math.min(0.8, d * 0.5), x = p.x + dx / d * k, z = p.z + dz / d * k;   // die Nuss landet zwischen dir und dem Eichhörnchen
    if (!walkable(x, z)) { x = p.x; z = p.z; }
    q.nut.position.set(x, heightAt(x, z) + 0.05, z); q.nut.visible = true;
    q.state = 'fetch'; q.tx = x; q.tz = z; q.t = 4; audio?.pop?.();
  }
  function flee(q, fx, fz, far = 6, t = 2.5) {
    const d = Math.atan2(q.g.position.x - fx, q.g.position.z - fz); q.state = 'flee'; q.tx = q.g.position.x + Math.sin(d) * far; q.tz = q.g.position.z + Math.cos(d) * far; q.t = t; q.nut.visible = false;
  }
  function tickSquirrel(q, t, dt) {
    const g = q.g, P = g.userData.parts, dx = g.position.x - camera.position.x, dz = g.position.z - camera.position.z, dp = Math.hypot(dx, dz);
    if (mode() === 'walk' && dp < 3.5 && camSpeed > 3.2 && q.state !== 'flee' && q.fed < 3) flee(q, camera.position.x, camera.position.z);   // nach drei Nüssen kennt es dich
    q.t -= dt; q.fig.hop = Math.max(0, q.fig.hop - dt * 2.2);
    const face = () => { if (dp < 6) g.rotation.y += angDiff(g.rotation.y, Math.atan2(-dx, -dz)) * Math.min(1, dt * 5); };
    let moving = false;
    if (q.state === 'eat') {
      face();
      if (q.t <= 0) {
        q.state = 'sit'; q.t = 3 + Q() * 3; q.fig.hop = 1; q.fed++; say(q.fig, line()); hearts?.(new THREE.Vector3(g.position.x, g.position.y + 0.6, g.position.z), 3); onThing?.('squirrel', { n: q.fed });
      }
    } else if (q.state === 'sit') {
      face();
      if (q.t <= 0 && dp > 3) { const s = freeSpot(q.home.x, q.home.z, 0.5, 4, Q); if (s) { q.state = 'hop'; q.tx = s.x; q.tz = s.z; q.t = 5; } else q.t = 2; }
    } else {
      const ex = q.tx - g.position.x, ez = q.tz - g.position.z, ed = Math.hypot(ex, ez), v = q.state === 'flee' ? 4.5 : q.state === 'fetch' ? 1.8 : 1.3, stop = q.state === 'fetch' ? 0.28 : 0.2;
      if (ed < stop || q.t <= 0) {
        if (q.state === 'fetch') { q.state = 'eat'; q.t = 2.8; q.nut.visible = false; if (ed > 0.01) g.rotation.y = Math.atan2(ex, ez); } else { q.state = 'sit'; q.t = 2 + Q() * 5; }
      } else {
        g.rotation.y += angDiff(g.rotation.y, Math.atan2(ex, ez)) * Math.min(1, dt * 10);
        const st = Math.min(v * dt, ed), nx = g.position.x + ex / ed * st, nz = g.position.z + ez / ed * st;
        if (walkable(nx, nz) || !walkable(g.position.x, g.position.z)) { g.position.x = nx; g.position.z = nz; moving = true; } else if (q.state === 'fetch') q.t = 0; else { q.state = 'sit'; q.t = 0.5; }
      }
    }
    q.ph += dt * (moving ? (q.state === 'flee' ? 20 : 13) : 2);
    const jump = moving ? Math.abs(Math.sin(q.ph)) : 0, eating = q.state === 'eat';
    q.up += ((eating ? 1 : q.state === 'sit' && dp < 3 ? 0.7 : 0) - q.up) * Math.min(1, dt * 7);   // Männchen machen
    g.position.y = heightAt(g.position.x, g.position.z) + jump * 0.11 + (q.fig.hop > 0 ? Math.sin((1 - q.fig.hop) * Math.PI) * 0.22 : 0);
    const chew = eating ? Math.sin(t * 22) : 0;
    P.torso.rotation.x = -0.85 * q.up + (moving ? Math.sin(q.ph * 2) * 0.16 : 0);
    P.head.rotation.x = 0.7 * q.up + chew * 0.09;
    for (const a of P.arms) a.rotation.x = -0.75 * q.up + chew * 0.07 + (moving ? -Math.sin(q.ph * 2) * 0.5 : 0);
    P.nut.visible = eating;
    P.tail.rotation.x = moving ? -0.35 - jump * 0.25 : Math.sin(t * 2.1 + q.ph) * 0.07;
    P.tail.rotation.z = Math.sin(t * 3 + q.ph) * (q.fig.hop > 0 ? 0.3 : 0.06);
    q.thing.x = g.position.x; q.thing.z = g.position.z;
  }

  // ---------- Rundloipe: Wegsuche auf einem 1-m-Raster rund ums Dorf ----------
  const N = 150, HALF = N / 2, cost = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - HALF, z = j - HALF, r = Math.hypot(x, z);
    let c = 1 + Math.abs(r - 44) * 0.09;
    if (r < 13 || r > 72 || env.pondSd(x, z) < 1.6 || !(env.loop ? env.loop.zonesFree(x, z) : env.zonesFree(x, z, 1)) || env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 3.6) || (env.loop && Math.hypot(x - 15.2, z + 15.2) < 5.2)   // 15.2 / -15.2: Platz der Krippe, dort bleibt die Loipe weg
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
  const base = cost.slice();   // vor der Wegsuche, die befahrene Zellen verteuert
  const clearAt = (x, z) => { const i = Math.round(x) + HALF, j = Math.round(z) + HALF; return i >= 0 && j >= 0 && i < N && j < N && base[j * N + i] > 0 && base[j * N + i] < 12; };   // frei von Häusern, Bäumen, Felsen, Laternen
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
    const smoothen = (n) => { for (let it = 0; it < n; it++) pts = pts.map((p, i) => { const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length], x = (a[0] + 2 * p[0] + b[0]) / 4, z = (a[1] + 2 * p[1] + b[1]) / 4; return open(x, z) && (clearAt(x, z) || !clearAt(p[0], p[1])) ? [x, z] : p; }); };   // glätten, ohne in Gesperrtes zu rutschen
    const even = () => { const s = [0]; for (let i = 1; i <= pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i % pts.length][0] - pts[i - 1][0], pts[i % pts.length][1] - pts[i - 1][1])); const n = Math.round(s.at(-1)), out = []; for (let k = 0, i = 0; k < n; k++) { const d = k / n * s.at(-1); while (s[i + 1] < d) i++; const a = pts[i], b = pts[(i + 1) % pts.length], t = (d - s[i]) / (s[i + 1] - s[i] || 1); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } pts = out; };
    // Zacken und Stichwege abschneiden: Wo die Spur einen großen Umweg macht und die Abkürzung frei ist, geradeaus
    const cut = () => { even(); const n = pts.length;
      for (const L of [60, 44, 32, 24, 16, 10, 7]) for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + L) % n], chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let arc = 0; for (let k = 0; k < L; k++) { const p = pts[(i + k) % n], q = pts[(i + k + 1) % n]; arc += Math.hypot(q[0] - p[0], q[1] - p[1]); }
        if (arc < chord * 1.4 || arc < chord + 2.5) continue;
        let ok = true; for (let d = 0; d <= chord && ok; d += 0.4) ok = clearAt(a[0] + (b[0] - a[0]) * d / (chord || 1), a[1] + (b[1] - a[1]) * d / (chord || 1));
        if (ok) for (let k = 1; k < L; k++) pts[(i + k) % n] = [a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L];
      } };
    smoothen(6); cut(); even(); smoothen(14); cut(); even(); smoothen(10);
    const s = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; s.push(s[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    return { pts, s, len: s.at(-1) };
  }
  // Umleitung: nur das Stück zwischen zwei Punkten der fertigen Loipe neu suchen (der Rest bleibt, damit sich Krippe & Co. nicht verschieben)
  function bypass(l, { from, to, avoid }) {
    const near = (q) => l.pts.reduce((b, p, i) => (Math.hypot(p[0] - q.x, p[1] - q.z) < Math.hypot(l.pts[b][0] - q.x, l.pts[b][1] - q.z) ? i : b), 0);
    const i0 = near(from), i1 = near(to), n = l.pts.length, span = (i1 - i0 + n) % n, back = span > n / 2, a = back ? i1 : i0, len = back ? n - span : span;
    const rot = l.pts.slice(a).concat(l.pts.slice(0, a)), p0 = rot[0], p1 = rot[len];
    const saved = cost.slice(); cost.set(base);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (cost[j * N + i] && avoid.some((o) => Math.hypot(i - HALF - o.x, j - HALF - o.z) < o.r)) cost[j * N + i] += 30;
    const cells = route(cellNear(p0[0], p0[1]), cellNear(p1[0], p1[1])); cost.set(saved);
    if (!cells) return l;
    let seg = [p0, ...cells.map((c) => [c % N - HALF, Math.floor(c / N) - HALF]).slice(1, -1), p1];
    for (let it = 0; it < 14; it++) seg = seg.map((p, i) => { if (!i || i === seg.length - 1) return p; const q = [(seg[i - 1][0] + 2 * p[0] + seg[i + 1][0]) / 4, (seg[i - 1][1] + 2 * p[1] + seg[i + 1][1]) / 4]; return clearAt(q[0], q[1]) || !clearAt(p[0], p[1]) ? q : p; });
    const pts = seg.concat(rot.slice(len + 1)), s = [0]; for (let i = 1; i <= pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i % pts.length][0] - pts[i - 1][0], pts[i % pts.length][1] - pts[i - 1][1]));
    return { pts, s, len: s.at(-1) };
  }
  // Wo die Rennstrecke die Loipe schneidet, wird nur dieses Stück abgerückt (auf gap Abstand zur Mittellinie) und nachgeglättet; der Rest bleibt
  function dodge(l, { track, gap }) {
    const P = l.pts, n = P.length, moved = new Set();
    for (let it = 0; it < 12; it++) {
      for (let i = 0; i < n; i++) {
        const [x, z] = P[i]; let q = null, d = gap; for (const p of track) { const e = Math.hypot(x - p[0], z - p[1]); if (e < d) { d = e; q = p; } }
        if (q) { P[i] = [q[0] + (x - q[0]) / (d || 1) * gap, q[1] + (z - q[1]) / (d || 1) * gap]; for (let k = -5; k <= 5; k++) moved.add((i + k + n) % n); }
      }
      for (const i of moved) { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; P[i] = [(a[0] + 2 * P[i][0] + b[0]) / 4, (a[1] + 2 * P[i][1] + b[1]) / 4]; }
    }
    for (let i = 1; i <= n; i++) l.s[i] = l.s[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1]);
    l.len = l.s[n];
  }
  // Spitze Kehren (über je 12 m gemessen) nur dort nachrunden; die übrige Spur bleibt liegen
  function soften(l) {
    const pts = l.pts.slice(), n = pts.length, at = (i) => pts[(i + n) % n];
    const turn = (i) => { const a = at(i - 12), c = at(i), b = at(i + 12), ux = c[0] - a[0], uz = c[1] - a[1], vx = b[0] - c[0], vz = b[1] - c[1]; return Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)); };
    for (let it = 0; it < 60; it++) {
      const sharp = pts.map((p, i) => i).filter((i) => turn(i) > 1.15);   // 1,15 rad ≈ 66°
      if (!sharp.length) break;
      for (const j of new Set(sharp.flatMap((i) => Array.from({ length: 17 }, (_, k) => (i + k - 8 + n) % n)))) {
        const a = at(j - 1), p = pts[j], b = at(j + 1), x = (a[0] + 2 * p[0] + b[0]) / 4, z = (a[1] + 2 * p[1] + b[1]) / 4;
        if (base[(Math.round(z) + HALF) * N + Math.round(x) + HALF] > 0) pts[j] = [x, z];
      }
    }
    pts.forEach(([x, z], i) => { if (pts[i] !== l.pts[i] && env.trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r)) env.clearArea(x, z, 0); });   // wo die Spur dafür in einen Baum rückt, weicht der Baum
    const s = [0]; for (let i = 1; i <= n; i++) s.push(s[i - 1] + Math.hypot(at(i)[0] - at(i - 1)[0], at(i)[1] - at(i - 1)[1]));
    return { pts, s, len: s.at(-1) };
  }
  let loop = planLoop();
  if (loop && env.skiBypass) loop = bypass(loop, env.skiBypass);
  if (loop) loop = soften(loop);
  if (loop && env.loop) dodge(loop, env.loop);   // zuletzt: das Abrunden darf die Spur nicht wieder an die Rennstrecke ziehen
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
  // Laternenweg vom Dorfplatz zum Stall: durch die Lücke neben dem Café, über den Ringweg bis vor die Krippe
  let cribWay = null; const cribWayG = new THREE.Group(); scene.add(cribWayG);
  if (cribSite) {
    const ac = Math.atan2(cribSite.z, cribSite.x), hs = env.houses;
    let gap = null;
    if (cafe) { const ca = Math.atan2(cafe.z, cafe.x), side = Math.sign(angDiff(ca, ac)); const h = hs.filter((q) => { const d = angDiff(ca, Math.atan2(q.z, q.x)) * side; return d > 0 && d < 0.8 && Math.hypot(q.x, q.z) < 16; }).sort((p, q) => Math.hypot(p.x - cafe.x, p.z - cafe.z) - Math.hypot(q.x - cafe.x, q.z - cafe.z))[0]; if (h) gap = { x: (cafe.x + h.x) / 2, z: (cafe.z + h.z) / 2 }; }
    const ga = gap ? Math.atan2(gap.z, gap.x) : ac, at = (r) => ({ x: Math.cos(ga) * r, z: Math.sin(ga) * r });
    const front = { x: cribSite.fx + (cribSite.x - cribSite.fx) * 0.25, z: cribSite.fz + (cribSite.z - cribSite.fz) * 0.25 };
    cribWay = [at(7.4), at(12.4), at(16.6), front];
    for (const L of env.lamps) for (let i = 0; i + 1 < cribWay.length; i++) {   // steht eine Straßenlaterne im Weg, macht er einen Bogen darum
      const a = cribWay[i], b = cribWay[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = ((L.x - a.x) * dx + (L.z - a.z) * dz) / (dx * dx + dz * dz);
      if (t <= 0.05 || t >= 0.95) continue;
      const ox = a.x + dx * t - L.x, oz = a.z + dz * t - L.z, d = Math.hypot(ox, oz);
      if (d >= 1.15) continue;
      const k = 1.25 / (d || 1); cribWay.splice(i + 1, 0, { x: L.x + ox * k, z: L.z + oz * k }); break;
    }
    for (let i = 0; i + 1 < cribWay.length; i++) { const a = cribWay[i], b = cribWay[i + 1], end = i === cribWay.length - 2; cribWayG.add(env.trod(a.x, a.z, b.x, b.z, end ? 2.0 : 1.5, { fadeStart: i ? 0 : 0.8, fadeEnd: end ? 1.2 : 0 })); }
    paving(cribWayG, front.x, front.z, 2.4, cribSite.rot, 0.05);
    const wood = lam(0x4a2f1c), lamps = new THREE.Group(); cribWayG.add(lamps);
    let side = 1, left = 0.5;
    for (let i = 0; i + 1 < cribWay.length; i++) {
      const a = cribWay[i], b = cribWay[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
      for (; left < len; left += 1.7) {
        side = -side; const x = a.x + ux * left - uz * side * 0.92, z = a.z + uz * left + ux * side * 0.92, r = Math.hypot(x, z);
        if (hs.some((q) => Math.hypot(q.x - x, q.z - z) < 2.3) || [cafe, bookshop].some((q) => q && Math.hypot(q.x - x, q.z - z) < 2.4) || Math.abs(r - 8.6) < 1.5 || Math.abs(r - 16.9) < 1.6 || env.lamps.some((q) => Math.hypot(q.x - x, q.z - z) < 0.8) || Math.hypot(x - cribSite.x, z - cribSite.z) < 3.2) continue;
        const y = heightAt(x, z); box(lamps, 0.07, 0.62, 0.07, wood, x, y + 0.31, z); box(lamps, 0.15, 0.17, 0.15, lit(0xffc860, 1.5), x, y + 0.7, z); box(lamps, 0.2, 0.05, 0.2, lam(0xf6f9ff), x, y + 0.82, z);
        glow(cribWayG, 0xffb860, 0.3, 0.8, 0.8, x, y + 0.72, z);
      }
      left -= len;
    }
    mergeStatic(lamps);
    // Schild am Anfang des Wegs, dem Platz zugewandt
    // Pfeilschild am Wegrand: Spitze zeigt den Weg entlang zur Krippe, die Fläche schaut zum Weg
    const p0 = cribWay[0], p1 = cribWay[1], pl = Math.hypot(p1.x - p0.x, p1.z - p0.z), ux = (p1.x - p0.x) / pl, uz = (p1.z - p0.z) / pl, th = Math.atan2(-uz, ux), nx = Math.sin(th), nz = Math.cos(th);
    const sx = p0.x + ux * 0.7 - nx * 1.3, sz = p0.z + uz * 0.7 - nz * 1.3, s = new THREE.Group(); s.position.set(sx, heightAt(sx, sz), sz); s.rotation.y = th - 0.6; cribWayG.add(s);   // 0,6 rad zum Spaziergänger gedreht: von weitem lesbar, die Spitze zeigt schräg zum Weg
    box(s, 0.09, 1.25, 0.09, wood, -0.15, 0.62, 0);
    const arrow = new THREE.Shape(); arrow.moveTo(-0.58, -0.22); arrow.lineTo(0.36, -0.22); arrow.lineTo(0.66, 0); arrow.lineTo(0.36, 0.22); arrow.lineTo(-0.58, 0.22); arrow.closePath();
    const ar = new THREE.Mesh(new THREE.ExtrudeGeometry(arrow, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035), wood); ar.position.y = 1.38; s.add(ar); s.name = 'krippe-schild';
    board(s, signTex('★ Zur Krippe', '', '#1d2f63'), 0.86, 0.3, -0.1, 1.38, 0.037);
    block(sx, sz, 0.16, 'krippe');
  }
  // Dorfwegweiser: drei kleine Pfosten jenseits des inneren Ringwegs, jeder mit höchstens drei Schildern zu den Orten in seiner Richtung
  // (nur zu denen, die schon offen sind; ein Pfosten ohne offenes Ziel bleibt weg)
  const ways = { x: 0, z: 0, posts: [], boards: [], thing: null, isOpen: () => true };
  {
    const bearing = (t) => Math.atan2(t.z, t.x), turn = (a, b) => Math.abs(angDiff(a, b));
    const list = [market && { name: 'Weihnachtsmarkt', x: market.x, z: market.z }, cribSite && { name: 'Krippe', key: 'krippe', x: cribSite.x, z: cribSite.z }, ...env.ways,
      { later: true, x: 0, z: -48 }].filter(Boolean).sort((p, q) => bearing(p) - bearing(q));   // later: Platzhalter fürs Blockhaus hinter dem großen Baum (kommt über addWay)
    const N = Math.ceil(list.length / 3);
    let groups = null, bs = 1e9;   // reihum in Gruppen zu dritt teilen, so dass die Ziele eines Pfostens möglichst in einer Richtung liegen
    for (let o = 0; o < list.length; o++) {
      const r = list.slice(o).concat(list.slice(0, o)), gs = Array.from({ length: N }, (_, i) => r.slice(Math.round(i * r.length / N), Math.round((i + 1) * r.length / N)));
      const spread = gs.reduce((sum, g) => sum + ((bearing(g.at(-1)) - bearing(g[0]) + 12.566) % 6.283) ** 2, 0);
      if (spread < bs) { bs = spread; groups = gs; }
    }
    const free = (x, z) => !env.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.45) && !env.things.some((t) => t.r < 4 && Math.hypot(t.x - x, t.z - z) < 2.7) && !env.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 1.4)
      && !env.onPath(x, z, 0.35) && !env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 4.4 || Math.hypot(h.x - x * (1 - 1.2 / Math.hypot(x, z)), h.z - z * (1 - 1.2 / Math.hypot(x, z))) < 4.4) && !(cribWay && Math.hypot(cribWay[0].x - x, cribWay[0].z - z) < 2) && !ways.posts.some((p) => Math.hypot(p.x - x, p.z - z) < 6);
    const wood = lam(0x5a3a22), shape = new THREE.Shape(); shape.moveTo(0.02, -0.11); shape.lineTo(1.06, -0.11); shape.lineTo(1.22, 0); shape.lineTo(1.06, 0.11); shape.lineTo(0.02, 0.11); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025), plankM = lam(0x6b4224, { emissive: 0x1c1008 }), capM = lam(0xf6f9ff);
    // Vorder- und Rückseite in Pfeilform, damit Maserung und Schrift ohne Stoß bis in die Spitze laufen (hinten: u gespiegelt)
    const faces = [0, 1].map((back) => { const g = new THREE.ShapeGeometry(shape), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = (uv.getX(i) - 0.02) / 1.2; uv.setXY(i, back ? 1 - u : u, (uv.getY(i) + 0.11) / 0.22); } return g; });
    const faceTex = (w, back) => canvas(576, 106, (c, cw, ch) => {
      let n = w.length * 7 + back; const r = () => (n = (n * 75 + 74) % 65537) / 65537;
      const bg = c.createLinearGradient(0, 0, 0, ch); bg.addColorStop(0, '#80522d'); bg.addColorStop(1, '#613b20'); c.fillStyle = bg; c.fillRect(0, 0, cw, ch);
      for (let i = 0; i < 34; i++) { const y = r() * ch, amp = 1 + r() * 3, ph = r() * 6, len = 90 + r() * 110; c.strokeStyle = i % 3 ? 'rgba(48,26,10,' + (0.12 + r() * 0.2) + ')' : 'rgba(206,152,96,0.2)'; c.lineWidth = 0.8 + r() * 1.8; c.beginPath(); for (let x = -10; x <= cw + 10; x += 12) c.lineTo(x, y + Math.sin(x / len * 6.283 + ph) * amp); c.stroke(); }
      for (const k of [0.14, 0.86]) { const x = cw * k + r() * 30 - 15, y = ch * (r() < 0.5 ? 0.2 : 0.8); for (let q = 3; q > 0; q--) { c.strokeStyle = 'rgba(44,23,9,' + (0.5 - q * 0.1) + ')'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, q * 5, q * 2.4, 0, 0, 6.283); c.stroke(); } }
      const X = (x) => { const u = (x - 0.02) / 1.2; return (back ? 1 - u : u) * cw; }, Y = (y) => (0.11 - y) / 0.22 * ch;
      c.strokeStyle = 'rgba(40,20,8,0.55)'; c.lineWidth = 7; c.beginPath(); for (const [x, y] of [[0.02, -0.11], [1.06, -0.11], [1.22, 0], [1.06, 0.11], [0.02, 0.11]]) c.lineTo(X(x), Y(y)); c.closePath(); c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; let px = 58; do { c.font = 'bold ' + px + 'px Georgia, serif'; px -= 2; } while (c.measureText(w).width > 456);
      c.fillStyle = 'rgba(30,14,4,0.7)'; c.fillText(w, X(0.55) + 2, ch / 2 + 6); c.fillStyle = '#ffeec2'; c.fillText(w, X(0.55), ch / 2 + 3); });
    // Schnee auf der Oberkante: unebene Decke mit Tropfnasen nach vorn und hinten, an den Enden flach auslaufend
    const plankSnow = (seed) => {
      const NX = 48, M = 10, pos = [], idx = [];
      for (let i = 0; i <= NX; i++) {
        const t = i / NX, x = 0.04 + t * 1.07, end = Math.min(1, t * 9, (1 - t) * 9) ** 0.5, base = 0.11 - Math.max(0, x - 1.06) * 0.69;
        const h = end * 0.05 * (0.72 + 0.26 * Math.sin(x * 8 + seed) + 0.16 * Math.sin(x * 21 + seed * 2)), drip = (p) => end * (0.004 + 0.022 * Math.max(0, Math.sin(x * 19 + p)) ** 4);
        for (let j = 0; j <= M; j++) { const an = j / M * Math.PI, sn = Math.sin(an); pos.push(x, base + sn ** 0.7 * h - drip(j < M / 2 ? seed : seed * 3) * (1 - sn), Math.cos(an) * (0.026 + 0.016 * end)); }
      }
      for (let i = 0; i < NX; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const plank = (post, w, target) => {
      const b = new THREE.Group(); b.add(new THREE.Mesh(geo, plankM), new THREE.Mesh(plankSnow(w.length), capM));
      for (const back of [0, 1]) { const m = new THREE.Mesh(faces[back], new THREE.MeshBasicMaterial({ map: faceTex(w, back), side: back ? THREE.BackSide : THREE.FrontSide })); m.position.z = back ? -0.027 : 0.027; b.add(m); }
      b.rotation.y = Math.atan2(-(target.z - post.z), target.x - post.x); post.g.add(b); return b;
    };
    const entry = (post, t) => ({ name: t.name, key: t.key, x: t.x, z: t.z, g: plank(post, t.name, t), on: true });
    const read = (post) => onThing?.('ways', ways.posts.flatMap((p) => p.boards).filter((b) => b.on).map((b) => ({ name: b.name, dist: Math.round(Math.hypot(b.x - post.x, b.z - post.z)) })).sort((p, q) => p.dist - q.dist));
    for (const group of groups) {
      const mid = Math.atan2(group.reduce((v, t) => v + Math.sin(bearing(t)), 0), group.reduce((v, t) => v + Math.cos(bearing(t)), 0));
      let spot = null, bd = 1e9;   // Wunschplatz: in der Richtung seiner Ziele, neben den Wegen
      for (let r = 10.2; r <= 12; r += 0.2) for (let a = 0; a < 6.283; a += 0.02) { const x = Math.cos(a) * r, z = Math.sin(a) * r, d = turn(a, mid) + (r - 10.2) * 0.05; if (d < bd && free(x, z)) { bd = d; spot = { x, z }; } }
      if (!spot) continue;
      const g = new THREE.Group(); g.position.set(spot.x, heightAt(spot.x, spot.z), spot.z); scene.add(g);
      const pole = new THREE.Group(); g.add(pole);
      box(pole, 0.12, 2.2, 0.12, wood, 0, 1.1, 0); const top = new THREE.Mesh(snowLump(1), lam(0xf6f9ff)); top.scale.set(0.12, 0.11, 0.12); top.position.y = 2.19; pole.add(top);
      for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), lam(0xf6f9ff)); m.position.set(Math.cos(i * 0.7) * 0.17, 0.02, Math.sin(i * 0.7) * 0.17); m.scale.y = 0.5; pole.add(m); }
      mergeStatic(pole);
      const post = { ...spot, g, mid, boards: [], block: block(spot.x, spot.z, 0.18), thing: null };
      post.boards = group.filter((t) => !t.later).map((t) => entry(post, t));
      post.thing = { x: spot.x, z: spot.z, w: 0.7, r: 1.5, label: '🧭 Dorfwegweiser lesen', action: () => read(post) };
      things.push(post.thing); env.figBlockers.push({ x: spot.x, z: spot.z, r: 0.45 }); ways.posts.push(post);
    }
    if (ways.posts.length) { const p = ways.posts[0]; Object.assign(ways, { x: p.x, z: p.z, thing: p.thing }); }
    // später dazugekommene Orte (Blockhaus) stehen oben am Pfosten, der in ihre Richtung zeigt und Platz hat
    ways.add = (t) => { const cost = (p) => p.boards.length * 10 + turn(p.mid, bearing(t)), post = [...ways.posts].sort((p, q) => cost(p) - cost(q))[0]; if (post) post.boards.unshift(entry(post, t)); };
  }
  // Ganz am Ende des Weltaufbaus (Wege, Häuschen, Bäume stehen jetzt fest): jeder Pfosten, der samt seinen Schildern irgendwo aneckt, rückt auf die
  // nächste freie Stelle. free(x, z, m) prüft die Dinge der Welt, hier kommen die eigenen Bauten dazu.
  function settleWays(free) {
    const own = new Set(ways.posts.map((p) => p.block));
    const open = (x, z, m) => free(x, z, m, own) && Math.hypot(x + 13, z - 5.3) > 4.2   // -13 / 5.3: dort kommt später das Glockenspiel hin
      && !shops.filter((b) => !b.k).some((b) => { const [lx, lz] = toShop(b, x, z); return Math.abs(lx) < 2.1 + m && lz > -2.3 - m && lz < 2.6 + m; })
      && !stalls.concat(env.stall, SPOTS.cans).some((q) => Math.hypot(q.x - x, q.z - z) < 1.4 + m);
    // der Pfosten selbst steht mit deutlichem Abstand zu Häusern und Läden, nicht in eine Lücke gequetscht
    const apart = (x, z) => !env.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 4.4) && !shops.some((b) => { const [lx, lz] = toShop(b, x, z); return !b.k && Math.abs(lx) < 4 && lz > -4 && lz < 4.5; });
    const fits = (p, x, z) => apart(x, z) && open(x, z, 0.8) && !env.things.some((t) => t.r < 4 && t !== p.thing && Math.hypot(t.x - x, t.z - z) < 2.7) && !env.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 1.4)
      && !ways.posts.some((q) => q !== p && Math.hypot(q.x - x, q.z - z) < 6)
      && p.boards.every((b) => { const L = Math.hypot(b.x - x, b.z - z) || 1; return [0.5, 0.9, 1.25].every((d) => open(x + (b.x - x) / L * d, z + (b.z - z) / L * d, 0.2)); });
    for (const p of ways.posts) {
      if (fits(p, p.x, p.z)) continue;
      let spot = null, bd = 1e9;
      for (let r = 9.8; r <= 30; r += 0.2) for (let a = 0; a < 6.283; a += 0.02) { const x = Math.cos(a) * r, z = Math.sin(a) * r, d = Math.abs(angDiff(a, p.mid)) * 3 + (r - 10.2 < 0 ? 0.1 : (r - 10.2) * 0.25); if (d < bd && fits(p, x, z)) { bd = d; spot = { x, z }; } }
      if (!spot) { console.warn('Wegweiser: kein freier Platz gefunden'); continue; }
      Object.assign(p, spot); p.g.position.set(spot.x, heightAt(spot.x, spot.z), spot.z);
      for (const o of [p.thing, p.block]) { o.x = spot.x; o.z = spot.z; }
      for (const b of p.boards) b.g.rotation.y = Math.atan2(-(b.z - spot.z), b.x - spot.x);
    }
    ways.posts.forEach((p, i) => { Object.assign(place.posts[i], { x: p.x, z: p.z }); });
    if (ways.posts.length) { const p = ways.posts[0]; Object.assign(ways, { x: p.x, z: p.z }); Object.assign(place.ways, { x: p.x, z: p.z }); }
  }
  function setWays(isOpen) {
    for (const p of ways.posts) {
      let i = 0; for (const b of p.boards) { b.on = !b.key || isOpen(b.key); b.g.visible = b.on; if (b.on) b.g.position.y = 2.05 - i++ * 0.25; }
      p.g.visible = i > 0; p.thing.gone = !i; p.block.r = i ? 0.18 : 0;
    }
  }
  setWays(() => true);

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
      s.fig.wave = Math.max(0, s.fig.wave - dt); s.fig.hop = 0;
      P.armL.rotation.x = -0.45 + sw * 0.6; P.armR.rotation.x = s.fig.wave > 0 ? 0.55 : -0.45 - sw * 0.6;   // winkend nach vorn, nicht nach hinten
      P.armR.rotation.z = s.fig.wave > 0 ? 2.4 + Math.sin(t * 12) * 0.35 : 0;
      s.thing.x = g.position.x; s.thing.z = g.position.z;
    }
  }

  let camSpeed = 0; const camLast = new THREE.Vector3().copy(camera.position);
  function update(t, dt) {
    tickVendors(t);
    { const d = Math.hypot(camera.position.x - camLast.x, camera.position.z - camLast.z); camSpeed += ((d < 2 && dt > 0 ? d / dt : 0) - camSpeed) * Math.min(1, dt * 8); camLast.copy(camera.position); }   // Sprünge (Teleport) zählen nicht
    for (const f of foxes) tickFox(f, t, dt);
    for (const q of squirrels) tickSquirrel(q, t, dt);
    tickSkiers(t, dt);
    tickSeat(t);
    crib?.update(t, dt);
    for (const s of smokes) { const u = s.userData, ph = (t * 0.17 + u.ph) % 1; s.position.set(u.p.x + ph * 0.6 + Math.sin(t + u.ph * 9) * 0.1, u.p.y + ph * 2.2, u.p.z); s.scale.setScalar(0.35 + ph * 1.1); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.38; }
    for (const [i, g] of glows.entries()) g.material.opacity = 0.24 + Math.sin(t * 2.4 + i * 1.7) * 0.03;
  }
  const at = (g, x, z, r) => Math.hypot(g.position.x - x, g.position.z - z) < r;
  // Schneeball bei p: trifft er einen Fuchs, ein Eichhörnchen oder einen Skiläufer?
  function ball(p) {
    if (crib?.hit(p)) return true;
    for (const f of foxes) if (at(f.g, p.x, p.z, 0.55) && p.y > f.g.position.y && p.y < f.g.position.y + 0.9) { const d = Math.atan2(f.g.position.x - camera.position.x, f.g.position.z - camera.position.z); f.state = 'flee'; f.tx = f.g.position.x + Math.sin(d) * 6; f.tz = f.g.position.z + Math.cos(d) * 6; f.t = 2.5; say(f.fig, '*schüttelt sich den Schnee aus dem Pelz*'); return true; }
    for (const q of squirrels) if (at(q.g, p.x, p.z, 0.45) && p.y > q.g.position.y && p.y < q.g.position.y + 0.55) { flee(q, camera.position.x, camera.position.z, 5); say(q.fig, '*schimpft empört: Tschuk-tschuk!*'); return true; }
    for (const s of skiers) if (at(s.g, p.x, p.z, 0.55) && p.y > s.g.position.y && p.y < s.g.position.y + 1.8) { say(s.fig, pick(['He! Ich bin im Rennen!', 'Treffer in voller Fahrt!', 'Brrr, direkt in den Kragen!'])); s.fig.wave = 1.2; wait = 2; return true; }
    return false;
  }
  // Glöckchen: Füchse in Hörweite laufen herbei, die Skigruppe hält an und winkt
  function ring(x, z) {
    let n = 0;
    for (const f of foxes) { const dx = f.g.position.x - x, dz = f.g.position.z - z, d = Math.hypot(dx, dz); if (d > 24) continue; n++; f.fig.hop = 1; if (d > 2.4) { f.state = 'trot'; f.tx = x + dx / d * 1.7; f.tz = z + dz / d * 1.7; f.t = 14; } else { f.state = 'sit'; f.t = 6; } }
    for (const q of squirrels) if (at(q.g, x, z, 24)) { n++; q.fig.hop = 1; if (q.state === 'sit') q.t = 6; }
    const near = skiers.filter((s) => at(s.g, x, z, 24));
    if (near.length) { wait = 4; for (const s of near) s.fig.wave = 2; say(near[0].fig, 'Ein Glöckchen! Kurze Pause, Freunde! 🔔'); n += near.length; }
    return n;
  }
  // Fahrzeug bei (x, z): wer im Weg steht, springt erschrocken auf
  let scared = 0;
  function scare(x, z) { const now = performance.now(); const s = skiers.find((k) => at(k.g, x, z, 2.2)); if (s) { wait = Math.max(wait, 1.5); if (now - scared > 4000) { scared = now; s.fig.wave = 1.2; say(s.fig, pick(['Hey, das ist eine Loipe!', 'Huch! Fahr vorsichtig!'])); } }
    for (const f of foxes) if (at(f.g, x, z, 3) && f.state !== 'flee') { const d = Math.atan2(f.g.position.x - x, f.g.position.z - z); f.state = 'flee'; f.tx = f.g.position.x + Math.sin(d) * 7; f.tz = f.g.position.z + Math.cos(d) * 7; f.t = 3; }
    for (const q of squirrels) if (at(q.g, x, z, 3) && q.state !== 'flee') flee(q, x, z, 6, 3); }

  update(0, 0.001);

  const place = { cafe, bookshop, stalls, market, cribWay, ways: { x: ways.x, z: ways.z }, posts: ways.posts.map((p) => ({ x: p.x, z: p.z })), crib: crib?.place, loop: loop && loop.pts.filter((_, i) => i % 3 === 0).map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]) };
  return {
    collide, settleWays, place, update, ball, ring, scare, sitView, stand,
    setWays, addWay: (t) => ways.add?.(t), setCrib: (open) => { crib?.setOpen(open); cribWayG.visible = open; }, setCribDay: (d) => crib?.setDay(d), cribSign: crib?.sign,
    get sitting() { return !!cur; }, sipThing: () => cur?.sipThing, bookDoor, cafeDoor,
    pick: [...foxes.map((o) => o.g), ...squirrels.map((o) => o.g), ...skiers.map((o) => o.g), ...(crib?.pick || [])], skierFigs: skiers.map((s) => s.fig),
    info: () => ({ fire: { on: !!cur && !seat.on, sits: camp.sits, warms: camp.warms, benches: camp.benches }, market, cribWay: cribWay && { pts: cribWay, visible: cribWayG.visible }, ways: { x: ways.x, z: ways.z, boards: ways.posts.flatMap((p) => p.boards).filter((b) => b.on).map((b) => b.name), posts: ways.posts.map((p) => ({ x: p.x, z: p.z, boards: p.boards.filter((b) => b.on).map((b) => b.name) })) }, crib: crib?.info() || null, seat: seat.ready ? { on: seat.on, sips: seat.sips, sits: seat.sits, x: seat.x, z: seat.z, yaw: seat.yaw, out: seat.out } : null, cafe, bookshop, stalls, loop: loop && { len: loop.len, pts: loop.pts }, dist, speed,
      foxes: foxes.map((f) => ({ x: f.g.position.x, z: f.g.position.z, state: f.state, pets: f.pets, walkable: walkable(f.g.position.x, f.g.position.z) })),
      squirrels: squirrels.map((q) => ({ x: q.g.position.x, z: q.g.position.z, state: q.state, fed: q.fed, walkable: walkable(q.g.position.x, q.g.position.z) })),
      skiers: skiers.map((s) => ({ x: s.g.position.x, z: s.g.position.z, name: s.fig.name })) }),
    step: (sec, dt = 0.05) => { for (let s = 0; s < sec; s += dt) update(performance.now() / 1000 + s, dt); },
  };
}
