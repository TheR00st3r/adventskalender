// Springerlift: schlichter Einsitzer-Sessellift östlich neben dem Sprunghang, vom Auslauf hinauf zum Turmfuß (Lage: PLAETZE.springerlift). Bergauf fahren die Springer (springer.js)
// und der Spieler; hinunter fährt nur der Spieler: Er steigt oben auf dem Deck hinter der Ausstiegslinie der Springer in einen leeren Sessel, der ihn um das Bergrad herum auf den Talstrang bringt. Umlauf wie beim Sessellift am Skihang (skihang.js): Strecke p entlang der Seilschleife, bergauf am Weststrang.
// Oben steigt man auf einem Holzdeck aus, von dem eine Rampe nach Westen zum Turmfuß führt. Keine echten Lichtquellen; gezeichnet und bewegt nur in Sichtweite.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAETZE } from './plaetze.js';

const HANG = 2.45, SITZ = 0.5, V = 3, ABSTAND = 15;   // Klemme → Sitz, Sitz über dem Boden an den Stationen, Tempo, Abstand der Sessel (m)
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cyl = (r1, r2, h, x, y, z, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z);
function bake(parts) {   // [Geometrie, Farbe] mit Vertexfarben zu einem Netz
  return mergeGeometries(parts.map(([g, c]) => {
    g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }), false);
}
const HOLZ = 0xb98450, DUNKEL = 0x7d5232, SCHNEE = 0xf0f5ff, ROT = 0xc4262e, STAHL = 0x8a93a8, DK = 0x2f3442;

/** Grundriss (ohne Gelände): Achse x, Talscheibe z0, Bergscheibe z1, Radius r; Umlauf: bergauf (len), Bogen, talwärts, Bogen */
export function planSpringerlift() {
  const { x, z0, z1, r } = PLAETZE.springerlift, len = z0 - z1, bogen = Math.PI * r, umlauf = 2 * (len + bogen), n = Math.round(umlauf / ABSTAND);
  const deck = { x0: x - 3.4, x1: x - r + 0.55, z0: z1 - 1.4, z1: z1 + 4.2, xr: x - 7.8, r0: z1 - 0.6, r1: z1 + 3.6 };   // Deck x0 … x1, Rampe xr … x0 (z r0 … r1)
  return { x, z0, z1, r, len, bogen, umlauf, n, deck, ein: 1.6, aus: len - 1.5, einstieg: { x: x - r, z: z0 - 1.6 },
    abEin: len, abAus: 2 * len + bogen - 3.4, abEinstieg: { x: x - r, z: z1 }, abAusstieg: { x: x + 2.3, z: z0 - 3.4 },   // talwärts: Einstieg am Beginn des oberen Bogens, Ausstieg östlich neben der Talstation (außerhalb der Bande)
    nah: (px, pz, m) => Math.abs(px - x) < r + 1.1 + m && pz < z0 + r + 1.6 + m && pz > z1 - r - 1.6 - m || px > deck.xr - 0.5 - m && px < x && pz > deck.z0 - 0.5 - m && pz < deck.z1 + 0.5 + m };
}

export function createSpringerlift(env) {
  const { scene, camera, player, audio, glowTex, meshH, heightAt, playerBlockers, onThing, hooks } = env, P = planSpringerlift(), { x: X, z0: Z0, z1: Z1, r: R, len, deck: D } = P;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, st = new THREE.Group(); scene.add(st);

  // ---- Seilhöhe: an den Stationen eben, dazwischen gerade von Stütze zu Stütze mit etwas Durchhang ----
  const boden = (z) => { let m = -1e9; for (let o = -R - 0.5; o <= R + 0.51; o += 0.25) m = Math.max(m, meshH(X + o, z)); return m; };   // höchster Boden unter beiden Strängen
  const bereich = (a, b) => { let m = -1e9; for (let z = a; z <= b; z += 0.5) m = Math.max(m, boden(z)); return m; };
  const yTal = bereich(Z0 - 4, Z0 + 2) + HANG + SITZ, yBerg = bereich(Z1 - 2, Z1 + 4) + HANG + 0.6, yDeck = yBerg - HANG - SITZ;
  const N = 6, masten = Array.from({ length: N }, (_, i) => { const d = 13 + (len - 27) * i / (N - 1), z = Z0 - d; return { d, z, g: meshH(X, z), y: boden(z) + (i === 0 || i === N - 1 ? 4.7 : 5.6) }; });
  const knoten = [[-9, yTal], [4, yTal], ...masten.map((m) => [m.d, m.y]), [len - 5, yBerg], [len + 9, yBerg]];
  const gerade = (d) => { let i = 1; while (i < knoten.length - 1 && knoten[i][0] < d) i++; const [a, ya] = knoten[i - 1], [b, yb] = knoten[i], t = (d - a) / (b - a); return ya + (yb - ya) * t - (b - a > 13.5 ? 0.012 * (b - a) * 4 * t * (1 - t) : 0); };
  const YS = Array.from({ length: Math.ceil((len + 6) / 0.5) + 1 }, (_, i) => { const d = i * 0.5 - 3; let s = 0; for (let k = -2; k <= 2; k++) s += gerade(d + k * 0.5); return s / 5; });   // über den Rollen leicht gerundet
  const yc = (d) => { const f = Math.max(0, Math.min(YS.length - 1.001, (d + 3) * 2)), i = Math.floor(f); return YS[i] + (YS[i + 1] - YS[i]) * (f - i); };
  function lage(p, out) {   // Klemme an Seilstelle p; yaw: lokal +z = Fahrtrichtung
    p = ((p % P.umlauf) + P.umlauf) % P.umlauf; let d, w, yaw;
    if (p < len) { d = p; w = -R; yaw = Math.PI; } else if (p < len + P.bogen) { const a = (p - len) / R; d = len + R * Math.sin(a); w = -R * Math.cos(a); yaw = Math.PI - a; }
    else if (p < 2 * len + P.bogen) { d = len - (p - len - P.bogen); w = R; yaw = 0; } else { const a = (p - 2 * len - P.bogen) / R; d = -R * Math.sin(a); w = R * Math.cos(a); yaw = -a; }
    out.x = X + w; out.z = Z0 - d; out.y = yc(d); out.d = d; out.yaw = yaw; return out;
  }

  // ---- Bauwerk: Seil, Stützen, zwei kleine Stationen, Deck mit Rampe ----
  const T = [], warm = [], glow = (x, y, z, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb050, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(x, y, z); sp.scale.setScalar(s); st.add(sp); };
  const sperre = (x0, z0, x1, z1, r = 0.3) => { for (let k = 0, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.45)); k <= n; k++) playerBlockers.push({ x: x0 + (x1 - x0) * k / n, z: z0 + (z1 - z0) * k / n, r }); };
  const UP = new THREE.Vector3(0, 1, 0), stab = (a, b, w, c, r = 0) => { const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length(); T.push([(r ? new THREE.CylinderGeometry(r, r, l, 5) : new THREE.BoxGeometry(w, l, w)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c]); };
  { const q = {}, L = []; for (let p = 0; p < P.umlauf;) { lage(p, q); L.push([q.x, q.y + 0.04, q.z]); p += p < len - 0.01 || (p >= len + P.bogen - 0.01 && p < 2 * len + P.bogen - 0.01) ? 2.5 : 0.26; } L.push(L[0]); for (let i = 1; i < L.length; i++) stab(L[i - 1], L[i], 0, 0x2c3242, 0.022); }
  for (const m of masten) {
    T.push([cyl(0.1, 0.16, m.y - m.g + 0.9, X, m.g + (m.y - m.g + 0.9) / 2 - 0.4, m.z), STAHL], [box(2 * R + 0.7, 0.13, 0.16, X, m.y + 0.36, m.z), STAHL], [box(2 * R + 0.6, 0.06, 0.22, X, m.y + 0.45, m.z), SCHNEE]);
    for (const o of [-R, R]) T.push([box(0.1, 0.16, 0.9, X + o, m.y + 0.16, m.z), DK], [box(0.05, 0.24, 0.05, X + o, m.y + 0.26, m.z), STAHL]);
    playerBlockers.push({ x: X, z: m.z, r: 0.35 });
  }
  const scheiben = [];
  for (const [zS, dir, y, name] of [[Z0, 1, yTal, 'tal'], [Z1, -1, yBerg, 'berg']]) {   // dir: vom Hang weg
    const za = zS + dir * (R + 1.05), zb = zS - dir * 2.3, yd = y + 1.05;
    for (const z of [za, zb]) { const g = meshH(X, z); T.push([box(0.18, yd - g + 0.4, 0.18, X, (yd + g - 0.4) / 2, z), DUNKEL], [box(2.7, 0.14, 0.14, X, yd - 0.1, z), DUNKEL]); for (const o of [-1, 1]) stab([X, yd - 0.95, z], [X + o * 1.15, yd - 0.12, z], 0.1, DUNKEL); playerBlockers.push({ x: X, z, r: 0.3 }); }
    const zm = (za + zb) / 2, L = Math.abs(za - zb) + 0.9; T.push([box(0.16, 0.16, L, X, yd - 0.06, zm), DUNKEL], [cyl(0.05, 0.05, 1, X, y + 0.5, zS), STAHL]);
    for (const o of [-1, 1]) T.push([new THREE.BoxGeometry(1.6, 0.09, L + 0.2).rotateZ(-o * 0.32).translate(X + o * 0.74, yd + 0.13, zm), 0xa82f2c], [new THREE.BoxGeometry(1.52, 0.14, L + 0.05).rotateZ(-o * 0.32).translate(X + o * 0.72, yd + 0.24, zm), SCHNEE]);
    for (const o of [-1, 1]) for (let k = 0; k < 9; k++) warm.push(new THREE.OctahedronGeometry(0.05).translate(X + o * 1.48, yd - 0.17, zm - L / 2 + L * k / 8));
    warm.push(box(0.18, 0.26, 0.18, X, yd - 0.4, zb - dir * 0.2)); glow(X, yd - 0.4, zb - dir * 0.2, 2.2);
    const rad = new THREE.Group(), RT = [[new THREE.TorusGeometry(R, 0.07, 6, 26).rotateX(Math.PI / 2), DK], [cyl(0.13, 0.13, 0.16, 0, 0, 0, 10), 0xffc83d]];   // Umlenkrad mit Speichen; zwei gelbe Felder machen das Drehen sichtbar
    for (let k = 0; k < 6; k++) RT.push([box(R, 0.05, 0.08, R / 2, 0, 0).rotateY(k * Math.PI / 3), k % 3 ? STAHL : 0xffc83d]);
    rad.add(new THREE.Mesh(bake(RT), lam(0xffffff, { vertexColors: true }))); rad.position.set(X, y + 0.04, zS); rad.name = name; st.add(rad); scheiben.push(rad);
  }
  { // Häuschen des Liftwarts an der Talstation und Schild am Durchgang der Bande
    const hx = X + 3.7, hz = Z0 - 1.2, g = meshH(hx, hz); T.push([box(1.8, 2.3, 1.8, hx, g + 1.05, hz), HOLZ], [box(2.2, 0.14, 2.2, hx, g + 2.26, hz), 0xa82f2c], [box(2.1, 0.18, 2.1, hx, g + 2.42, hz), SCHNEE]); for (const a of [-1, 1]) for (const b of [-1, 1]) T.push([box(0.16, 2.3, 0.16, hx + a * 0.9, g + 1.05, hz + b * 0.9), DUNKEL]);
    warm.push(box(0.05, 0.6, 0.9, hx - 0.92, g + 1.45, hz)); T.push([box(0.08, 0.06, 1.05, hx - 0.92, g + 1.12, hz), DUNKEL], [box(0.08, 0.6, 0.05, hx - 0.93, g + 1.45, hz), DUNKEL]); playerBlockers.push({ x: hx, z: hz, r: 1.25 }); glow(hx - 1.1, g + 1.45, hz, 1.6);
    T.push([box(1.1, 0.03, 0.16, P.einstieg.x, meshH(P.einstieg.x, P.einstieg.z) + 0.05, P.einstieg.z), 0xffd23a]);
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#2a3a6e'; q.fillRect(0, 0, 512, 128); q.strokeStyle = '#ffe9b0'; q.lineWidth = 8; q.strokeRect(6, 6, 500, 116); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = 'bold 56px Georgia, serif'; q.fillText('🚡 Springerlift', 256, 68, 460);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map: t }), sx = X - 2.35, sz = Z0 + 1.9, sy = meshH(sx, sz);
    T.push([box(0.11, 2.2, 0.11, sx, sy + 0.9, sz), DUNKEL], [box(0.06, 0.5, 1.78, sx - 0.07, sy + 1.72, sz), DUNKEL], [box(0.18, 0.07, 0.18, sx, sy + 2.02, sz), SCHNEE]); const b = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.43), m); b.position.set(sx - 0.105, sy + 1.72, sz); b.rotation.y = -Math.PI / 2; st.add(b); playerBlockers.push({ x: sx, z: sz, r: 0.18 }); }
  function schild(x, z, y, yaw, w, h, zeilen, beine) {   // Tafel, Schrift nach lokal +z; beine = Unterkante der Pfosten
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const q = c.getContext('2d'), H = c.height; q.fillStyle = '#2a3a6e'; q.fillRect(0, 0, 1024, H); q.strokeStyle = '#ffe9b0'; q.lineWidth = 14; q.strokeRect(12, 12, 1000, H - 24); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle';
    zeilen.forEach((t, i) => { q.font = 'bold ' + Math.round(H * (zeilen.length > 1 ? 0.31 : 0.46)) + 'px Georgia, serif'; q.fillText(t, 512, H * (i + 0.5) / zeilen.length + (zeilen.length > 1 ? (i ? -1 : 1) * H * 0.03 : 0), 940); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })), vor = (l, d) => [x + l * Math.cos(yaw) + d * Math.sin(yaw), z - l * Math.sin(yaw) + d * Math.cos(yaw)];
    const [mx, mz] = vor(0, 0.045); m.position.set(mx, y, mz); m.rotation.y = yaw; st.add(m); T.push([new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06).rotateY(yaw).translate(x, y, z), DUNKEL], [new THREE.BoxGeometry(w + 0.14, 0.07, 0.18).rotateY(yaw).translate(x, y + h / 2 + 0.07, z), SCHNEE]);
    for (const l of [-1, 1]) { const [px, pz] = vor(l * (w / 2 - 0.2), -0.08), o = y + h / 2 - 0.05; T.push([box(0.12, o - beine, 0.12, px, (o + beine) / 2, pz), DUNKEL]); }
  }
  { const x = 213.95, z = -241.95, g = meshH(x, z); schild(x, z, g + 2.15, Math.PI, 3.4, 1.2, ['🚡 Springerlift ➡', 'Hinunter zum Auslauf'], g - 0.3); for (const o of [-1.5, -0.75, 0, 0.75, 1.5]) playerBlockers.push({ x: x + o, z, r: 0.3 }); }   // am Durchgang im Geländer, zur Gondelstation gewandt
  { const x = 214.2, z = -261, g = meshH(x, z); schild(x, z, g + 1.9, Math.PI + 0.42, 2.3, 0.82, ['🚡 Springerlift ⬆', 'Hinunter zum Auslauf'], g - 0.3); for (const o of [-0.9, 0, 0.9]) playerBlockers.push({ x: x + o * Math.cos(Math.PI + 0.42), z: z - o * Math.sin(Math.PI + 0.42), r: 0.3 }); }   // gleich beim Gondelausstieg
  schild(D.x0 + 0.95, D.z0 + 0.12, yDeck + 1.62, -Math.PI / 5, 1.7, 0.4, ['Hinunter zum Auslauf ➡'], yDeck);   // am Einstieg talwärts
  const rampe = (x) => { const f = meshH(D.xr, (D.r0 + D.r1) / 2) + 0.03; return yDeck + (f - yDeck) * Math.max(0, Math.min(1, (D.x0 - x) / (D.x0 - D.xr))); };
  { // Deck und Rampe aus Bohlen, Pfosten bis in den Boden, Geländer; nach Süden (Sessel kommen an) und zum Seil hin offen gezeichnet, aber abgesperrt
    const zm = (D.z0 + D.z1) / 2, tz = D.z1 - D.z0; for (let k = 0, n = 8; k < n; k++) T.push([box(tz ? (D.x1 - D.x0) / n - 0.02 : 0, 0.09, tz, D.x0 + (D.x1 - D.x0) * (k + 0.5) / n, yDeck - 0.045, zm), k % 2 ? HOLZ : 0xab7844]);
    T.push([box(D.x1 - D.x0 - 0.7, 0.03, tz - 0.8, (D.x0 + D.x1) / 2, yDeck + 0.01, zm), SCHNEE], [box(1.1, 0.02, 0.16, X - R, yDeck + 0.03, Z0 - P.aus), 0xffd23a], [box(1, 0.02, 0.12, X - R, yDeck + 0.03, Z1), 0xffd23a]);
    for (const x of [D.x0 + 0.1, D.x1 - 0.1]) for (const z of [D.z0 + 0.1, zm, D.z1 - 0.1]) { const g = meshH(x, z) - 0.4; T.push([box(0.16, Math.max(0.1, yDeck - g), 0.16, x, (yDeck + g) / 2 - 0.05, z), DUNKEL]); }
    const lang = Math.hypot(D.x0 - D.xr, yDeck - rampe(D.xr)), a = Math.atan2(yDeck - rampe(D.xr), D.x0 - D.xr), rm = (D.r0 + D.r1) / 2, rb = D.r1 - D.r0;
    T.push([new THREE.BoxGeometry(lang, 0.09, rb).rotateZ(a).translate((D.x0 + D.xr) / 2, (yDeck + rampe(D.xr)) / 2 - 0.045, rm), HOLZ]); for (let k = 0; k < 12; k++) { const x = D.xr + (D.x0 - D.xr) * (k + 0.5) / 12; T.push([new THREE.BoxGeometry(0.08, 0.05, rb - 0.2).rotateZ(a).translate(x, rampe(x) + 0.02, rm), 0xf6dfb6]); }
    for (const x of [D.x0 - 1.4, D.x0 - 2.8]) for (const z of [D.r0 + 0.1, D.r1 - 0.1]) { const g = meshH(x, z) - 0.4, y = rampe(x) - 0.05; if (y > g) T.push([box(0.14, y - g, 0.14, x, (y + g) / 2, z), DUNKEL]); }
    const gel = (x0, z0, x1, z1, h) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.3)), Q = Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, h(x), z0 + (z1 - z0) * i / n]; }); Q.forEach((q, i) => { T.push([box(0.09, 1.1, 0.09, q[0], q[1] + 0.5, q[2]), DUNKEL]); if (i) for (const e of [1, 0.55]) stab([Q[i - 1][0], Q[i - 1][1] + e, Q[i - 1][2]], [q[0], q[1] + e, q[2]], 0.07, HOLZ); }); sperre(x0, z0, x1, z1); };
    const eben = () => yDeck; gel(D.x0, D.z0, D.x1, D.z0, eben); gel(D.x0, D.z1, X - R - 0.6, D.z1, eben); gel(D.x0, D.z0, D.x0, D.r0, eben); gel(D.x0, D.r1, D.x0, D.z1, eben); gel(D.xr, D.r0, D.x0, D.r0, rampe); gel(D.xr, D.r1, D.x0, D.r1, rampe);
    sperre(D.x1 + 0.25, D.z0, D.x1 + 0.25, D.z1); sperre(X - R - 0.6, D.z1 + 0.1, D.x1 + 0.2, D.z1 + 0.1);
    for (const z of [D.z0, D.z1]) { warm.push(box(0.17, 0.24, 0.17, D.x0, yDeck + 1.35, z)); T.push([box(0.24, 0.06, 0.24, D.x0, yDeck + 1.5, z), DUNKEL]); glow(D.x0, yDeck + 1.35, z, 1.7); } }
  st.add(new THREE.Mesh(bake(T), lam(0xffffff, { vertexColors: true, emissive: 0x1c150e })), new THREE.Mesh(mergeGeometries(warm.map((g) => (g.index ? g.toNonIndexed() : g))), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc766).multiplyScalar(1.8) })));

  // ---- Sessel: Einsitzer mit Lehne und Fußraste, Instanzen eines Modells (Ursprung = Klemme, lokal +z = Fahrtrichtung) ----
  const netz = new THREE.InstancedMesh(bake([[box(0.06, HANG - 0.35, 0.06, 0, -(HANG - 0.35) / 2, -0.3), STAHL], [box(0.06, 0.06, 0.4, 0, -0.02, -0.13), STAHL], [box(0.62, 0.07, 0.5, 0, -HANG, 0.02), HOLZ], [box(0.62, 0.56, 0.06, 0, -HANG + 0.32, -0.25), ROT], [box(0.62, 0.05, 0.08, 0, -HANG + 0.62, -0.25), SCHNEE],
    ...[-1, 1].flatMap((o) => [[box(0.05, 0.05, 0.5, o * 0.33, -HANG + 0.3, 0), DK], [box(0.05, 0.32, 0.05, o * 0.33, -HANG + 0.14, 0.22), DK], [box(0.04, 0.34, 0.04, o * 0.2, -HANG - 0.17, 0.27), DK]]), [box(0.5, 0.04, 0.16, 0, -HANG - 0.34, 0.33), DK]]), lam(0xffffff, { vertexColors: true, emissive: 0x15100a }), P.n);
  netz.frustumCulled = false; scene.add(netz);
  const sessel = Array.from({ length: P.n }, (_, i) => ({ i, p: i * P.umlauf / P.n, wer: null, pos: {}, m: new THREE.Matrix4(), a: 0 })), _o = new THREE.Object3D(), _v = new THREE.Vector3();
  function stelle(c, dt) {
    lage(c.p, c.pos); const ruhig = c.pos.d < 3 || c.pos.d > len - 5; c.a += ((ruhig || calm ? 0 : Math.sin(c.p * 0.6 + c.i) * 0.05) - c.a) * Math.min(1, dt * 2);
    _o.position.set(c.pos.x, c.pos.y, c.pos.z); _o.rotation.set(c.a, c.pos.yaw, 0, 'YXZ'); _o.updateMatrix(); c.m.copy(_o.matrix); netz.setMatrixAt(c.i, c.m);
  }
  const sitz = (c, lx, ly, lz, out) => out.set(lx, -HANG + ly, lz).applyMatrix4(c.m);

  // ---- Mitfahren (Spieler): me.mode 'wartet' → 'sitzt'. Schnittstelle wie bei der Gondel ----
  const S = { weg: 0, me: null, yaw: 0, fahrten: 0, frei: null, near: false };
  const oben = (gear) => (gear ? { x: D.xr - 1.1, z: (D.r0 + D.r1) / 2 } : { x: X - R - 1.4, z: Z0 - P.aus });
  function enter(ab = 0) { S.me = { mode: 'wartet', ab: !!ab, c: null, p0: { x: player.x, y: player.y, z: player.z }, k: 0, gear: hooks.gear() }; hooks.status(ab ? '🚡 Der nächste freie Sessel nimmt dich mit hinunter.' : '🚡 Bleib auf der gelben Linie – der nächste Sessel kommt von hinten.', 4); }
  function setzen(c) {
    const m = S.me; m.mode = 'sitzt'; m.c = c; c.wer = 'me'; S.fahrten++; player.yaw = 0; S.yaw = c.pos.yaw ?? Math.PI; player.pitch = 0.05; audio?.thud?.();
    hooks.status((m.ab ? '🚡 Hinunter zum Auslauf! Unten steigst du von selbst aus. Umschauen geht.' : '🚡 Hinauf zum Turmfuß! Oben steigst du von selbst aus. Umschauen geht.') + (S.fahrten >= 2 ? ' X überspringt die Fahrt.' : ''), 5); onThing?.('springerlift', { kind: m.gear, ab: m.ab });
  }
  function leave() {
    const m = S.me, p = m.ab ? P.abAusstieg : oben(m.gear); if (m.c) m.c.wer = null; S.me = null;
    if (m.ab) { hooks.done({ x: p.x, z: p.z, yaw: Math.atan2(p.x - 213, p.z - (Z0 - 0.4)), end: 1, text: 'Unten! Durch das Tor in der Bande geht es zum Auslauf und zur Tribüne.' }); return; }
    hooks.done({ x: p.x, z: p.z, yaw: Math.PI / 2, end: 1, text: 'Oben! Die Rampe hinunter und durchs Geländer geht es zum Turm.' });
  }
  function cancel() { const m = S.me; if (!m) return; S.me = null; hooks.done({ x: m.p0.x, z: m.p0.z, yaw: player.yaw, end: 0, quiet: true }); }
  function escape() { const m = S.me; if (!m) return; if (m.mode === 'wartet') cancel(); else if (S.fahrten < 2) hooks.status(m.ab ? 'Vom Sessel springt man nicht ab – unten steigst du aus. 🙂' : 'Vom Sessel springt man nicht ab – oben steigst du aus. 🙂', 2.5); else leave(); }
  const drop = () => { const m = S.me; if (!m) return null; if (m.c) m.c.wer = null; S.me = null; return m.ab ? oben(null) : { x: P.einstieg.x - 1.2, z: P.einstieg.z }; };
  function ride(inp, dt) { const m = S.me; if (m?.mode === 'wartet' && m.k > 0.9 && Math.max(Math.abs(inp.f), Math.abs(inp.s)) > 0.5) cancel(); else if (m?.mode === 'sitzt') player.yaw -= inp.s * 1.6 * dt; }
  function view() {
    const m = S.me; if (!m) return; let p; if (m.mode === 'sitzt') p = sitz(m.c, 0, 0.9, 0.06, _v); else { const k = m.k * m.k * (3 - 2 * m.k), e = m.ab ? P.abEinstieg : P.einstieg, y = (m.ab ? yDeck : meshH(e.x, e.z)) + 1.62; p = _v.set(m.p0.x + (e.x - m.p0.x) * k, m.p0.y + (y - m.p0.y) * k, m.p0.z + (e.z - m.p0.z) * k); }
    camera.position.copy(p); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); player.x = p.x; player.y = p.y; player.z = p.z;
  }
  function tick(dt, wach) {   // wach: jemand ist nah genug (springer.js); sonst steht der Lift
    const far = scene.fog?.far ?? 115, dz = Math.max(0, Z1 - camera.position.z, camera.position.z - Z0), v = !!S.me || Math.hypot(camera.position.x - X, dz) < far + 6; S.near = v; if (st.visible !== v) st.visible = netz.visible = v;
    S.frei = null; if (!wach && !S.me) return; dt = Math.min(dt, 0.1); const w = V * dt, m = S.me; S.weg += w;
    if (m?.mode === 'wartet') { m.k = Math.min(1, m.k + dt / 1.1); const a = Math.atan2(Math.sin(-player.yaw), Math.cos(-player.yaw)); if (m.k < 1) player.yaw += a * Math.min(1, dt * 3); }
    for (const c of sessel) { const alt = c.p; c.p = (c.p + w) % P.umlauf; const da = S.me?.mode === 'wartet' && S.me.k >= 1; if (alt <= P.ein && c.p > P.ein && !c.wer) { if (da && !S.me.ab) setzen(c); else S.frei = c; } if (alt <= P.abEin && c.p > P.abEin && !c.wer && da && S.me?.ab) setzen(c); if (v) stelle(c, dt); else lage(c.p, c.pos); }
    netz.instanceMatrix.needsUpdate = true; for (const q of scheiben) q.rotation.y = -S.weg / R;   // von oben im Uhrzeigersinn: bergauf am Weststrang
    if (m?.mode === 'sitzt') { const a = m.c.pos.yaw - S.yaw; S.yaw = m.c.pos.yaw; if (m.ab) player.yaw += Math.atan2(Math.sin(a), Math.cos(a)); if (m.c.p >= (m.ab ? P.abAus : P.aus)) leave(); }   // talwärts dreht der Blick im Bogen mit
  }
  for (const c of sessel) stelle(c, 0);

  /** Höhe über dem Boden auf Deck und Rampe */
  function floor(x, z) { let y = -1e9; if (x >= D.x0 && x <= D.x1 && z >= D.z0 && z <= D.z1) y = yDeck; else if (x >= D.xr && x < D.x0 && z >= D.r0 && z <= D.r1) y = rampe(x); return Math.max(0, y - heightAt(x, z)); }
  return {
    plan: P, masten, yc, enter, ride, view, escape, drop, tick, floor, sitz, sessel, lage, get frei() { return S.frei; }, get wartet() { return S.me?.mode === 'wartet' && !S.me.ab; }, get ansteht() { return S.me?.mode === 'wartet'; }, get canSkip() { return !!S.me && (S.fahrten >= 2 || S.me.mode === 'wartet'); }, parts: [st, netz],
    place: { line: [[X, Z0], [X, Z1]], masts: masten.map((m) => [X, m.z]) },
    info: () => ({ mode: S.me?.mode || null, ab: !!S.me?.ab, chair: S.me?.c ? { ...S.me.c.pos } : null, fahrten: S.fahrten, weg: S.weg, rad: scheiben[0].rotation.y, near: S.near, yDeck, yTal, yBerg, masten: masten.map((m) => ({ z: m.z, h: m.y - m.g })), besetzt: sessel.filter((c) => c.wer).length, n: P.n, len }),
  };
}
