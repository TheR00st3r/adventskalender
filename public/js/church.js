// Dorfkirche mit Glockenturm am Dorfrand: Kirchenschiff mit Schneedach und Apsis, Turm mit Rosette, offener Glockenstube (die Glocke ist zu sehen)
// und Spitzhelm mit Stern. Vorn am Turm ist ein Figurenspiel wie an Rathäusern: eine Nische mit Rundbogen, zwei Türflügel und ein kleiner Balkon davor.
// Antippen („🎭 Puppenspiel ansehen“) läutet die Glocke, die Flügel gehen auf, und ein verdeckter Drehteller dreht sich langsam: starre Figuren
// (zwei Engel, Schäfer mit Schaf, König, Sternträger, Rentier) stehen gleichmäßig auf seinem Rand, kommen wie bei einem Rathaus-Glockenspiel auf der einen
// Seite aus der Nische, ziehen vorn über den Balkon und verschwinden auf der anderen Seite wieder (hinten im Turm); nach rund 25 Sekunden schließen
// sich die Türen, danach Pause (COOL).
// Prototyp für nahtlose Innenräume: Die Mauern sind Scheiben mit echten Löchern (Spitzbogenfenster mit Bleiglas, Portal, Durchgänge), die Tür ist ein
// Türblatt am Scharnier (Knopf zum Öffnen und Schließen), dahinter liegen Turmhalle, Schiff mit Bänken und Apsis mit Altar, alles in der Hauptszene:
// kein Abblenden, kein Versetzen, durch jedes Fenster sieht man hinein und hinaus. Innen ist alles unbeleuchtet (MeshBasic mit Vertex-Schattierung),
// sonst fiele das Mondlicht durchs Dach; Kerzen und Laternen sind Glow-Sprites, keine Lichter. Kollision: Mauerkästen mit Lücken (Portal nur bei offener Tür).
// Der Zufallsstrom `rng` der Welt wird nie benutzt; Bäume und Felsen auf dem Bauplatz werden weggeräumt (env.clearArea).
// Ortskoordinaten: Ursprung Mitte Grundriss, +z = Turmseite zum Dorf, Turm vorn (z 1.7..4.3), Schiff dahinter, Apsis hinten.
import * as THREE from 'three';
import { mergeStatic, snowLump, softSnow, boxGeo } from './geom.js';
import { bumped } from './detail.js';
import { createOrgan } from './orgel.js';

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
// Mauern und Räume: Wanddicke, Mauerfuß (reicht unter die Erde), Boden, Oberkante der Turmhalle, Abstand der Kamera zur Wand (Kollision)
const WT = 0.35, Y0 = -0.3, FLOOR = 0.06, CEIL_V = 2.45, MG = 0.28, DOOR_OPEN = 1.45;
const WIN = { w: 0.8, yb: 1.5, hs: 2.95, ht: 3.55 }, WINZ = [-5.6, -3.8, -2.0, -0.2];   // Spitzbogenfenster im Schiff: Breite, Sohle, Kämpfer, Scheitel, Lage (z)
const PO = { w: 1.5, yb: 0, hs: 1.6 };   // Portal: Breite, Sohle, Kämpfer (Rundbogen darüber)
// Umriss einer Öffnung als Loch für eine Wandscheibe: Spitzbogen (u = Mitte, yb = Sohle, hs = Kämpfer, ht = Scheitel) und Rundbogen
const pointed = (u, yb, w, hs, ht) => { const P = new THREE.Path(), r = w / 2, c = hs + (ht - hs) * 0.7; P.moveTo(u - r, yb); P.lineTo(u + r, yb); P.lineTo(u + r, hs); P.quadraticCurveTo(u + r, c, u, ht); P.quadraticCurveTo(u - r, c, u - r, hs); P.lineTo(u - r, yb); return P; };
const roundArch = (u, yb, w, hs) => { const P = new THREE.Path(), r = w / 2; P.moveTo(u - r, yb); P.lineTo(u + r, yb); P.lineTo(u + r, hs); P.absarc(u, hs, r, 0, Math.PI, false); P.lineTo(u - r, yb); return P; };

export function createChurch({ scene, player, things, playerBlockers, figBlockers, audio, glowTex, heightAt, site, clearArea, onThing }) {
  const K = 1.15;   // Maßstab der ganzen Kirche gegenüber den Ortskoordinaten unten
  const { x: CX, z: CZ, rot: ROT } = site, CY = site.y, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const wx = (lx, lz) => ({ x: CX + (lx * cR + lz * sR) * K, z: CZ + (-lx * sR + lz * cR) * K });   // Ortskoordinaten -> Welt
  { const c = wx(0, -2.4); clearArea?.(c.x, c.z, 9 * K); } { const p = wx(0, 6.5); clearArea?.(p.x, p.z, 2.2 * K); }

  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const lit = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (parent, w, h, d, mat, x, y, z) => add(parent, boxGeo(w, h, d, mat), mat, x, y, z);
  const glow = (parent, color, opacity, sx, sy, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(sx, sy, 1); s.position.set(x, y, z); parent.add(s); return s; };
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

  const g = new THREE.Group(); g.position.set(CX, CY, CZ); g.rotation.y = ROT; g.scale.setScalar(K); scene.add(g);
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

  // ---------- Innen-Material: unbeleuchtet (MeshBasic), Helligkeit in Vertexfarben (userData.shade, mergeStatic rechnet sie ein); so spielt das Mondlicht drinnen keine Rolle ----------
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const tiled = (tex) => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex; };
  const basic = (o) => new THREE.MeshBasicMaterial(o);
  const plasterTex = tiled(canvasTex(128, 128, (c, w) => { c.fillStyle = '#e6cfae'; c.fillRect(0, 0, w, w); for (let i = 0; i < 300; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(110,80,50,.09)' : 'rgba(255,245,220,.12)'; c.fillRect(rnd() * w, rnd() * w, 2 + rnd() * 6, 2 + rnd() * 4); } }));
  const flagTex = tiled(canvasTex(128, 128, (c, w) => { c.fillStyle = '#7a6a56'; c.fillRect(0, 0, w, w); for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64]]) { const t = 150 + rnd() * 40 | 0; c.fillStyle = `rgb(${t},${t - 14},${t - 34})`; c.fillRect(x + 2, y + 2, 60, 60); } }));
  const boardTex = tiled(canvasTex(128, 128, (c, w) => { c.fillStyle = '#6a4428'; c.fillRect(0, 0, w, w); for (let x = 0; x < w; x += 32) { const t = 90 + rnd() * 30 | 0; c.fillStyle = `rgb(${t + 20},${t - 10},${t - 44})`; c.fillRect(x + 1, 0, 30, w); c.fillStyle = 'rgba(30,16,6,.35)'; c.fillRect(x, 0, 2, w); } }));
  const plaster = basic({ map: plasterTex, color: 0xd9bf9c }), plasterIn = basic({ map: plasterTex, color: 0xd9bf9c, side: THREE.BackSide });
  const floorMat = basic({ map: flagTex, color: 0xcdb99a }), boardMat = basic({ map: boardTex, color: 0xb89a78 });
  const LDIR = new THREE.Vector3(0.35, 0.85, 0.4).normalize();
  const shaded = (geo) => { const n = geo.attributes.normal, col = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const k = 0.45 + 0.55 * clamp(n.getX(i) * LDIR.x + n.getY(i) * LDIR.y + n.getZ(i) * LDIR.z, 0, 1); col.set([k, k, k], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.userData.shade = true; return geo; };
  const imats = new Map(), imat = (c, k = 1) => { const id = c + ':' + k; if (!imats.has(id)) imats.set(id, basic({ color: new THREE.Color(c).multiplyScalar(k) })); return imats.get(id); };
  let cur = g;
  const ibox = (w, h, d, c, x, y, z, k = 1) => add(cur, shaded(new THREE.BoxGeometry(w, h, d)), imat(c, k), x, y, z);   // Quader mit eingebackener Schattierung
  const ishape = (geo, c, x, y, z, k = 1) => add(cur, shaded(geo), imat(c, k), x, y, z);
  const plane = (w, d, mat, x, y, z, up, k = 1.2) => { const geo = new THREE.PlaneGeometry(w, d), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / k, uv.getY(i) * d / k); geo.rotateX(up ? -Math.PI / 2 : Math.PI / 2); return add(g, geo, mat, x, y, z); };

  // ---------- Mauern mit echten Löchern; innen liegt auf jeder Scheibe eine dünne Putzhaut ----------
  const NZ0 = -6.5, NZ1 = 1.7, NL = NZ1 - NZ0, NM = (NZ0 + NZ1) / 2, HW = 3.1, WH = 4.2, RH = 3.0, APR = 2.1, AZ = NZ0 + 3.5;   // AZ: Versatz des Chorraums gegenüber der ursprünglichen Lage (Apsis bei z = -3,5)   // Schiff: Länge, Mitte, halbe Breite, Wandhöhe, Dachhöhe
  const TZ = 3.0, TH = 1.3, TB = 9.0, IN = HW - WT, TI = TH - WT, WALL_TOP = WH + 0.25;   // Turmmitte, halbe Breite, Höhe des Schafts; innere halbe Breite von Schiff und Turmhalle
  const VA = 1.8, vaultY = (x) => VA * (1 - (x / IN) ** 2), VT = WALL_TOP + VA - 0.05, RIBZ = [-4.7, -2.9, -1.1, 0.75];   // Tonnengewölbe: Pfeilhöhe über der Mauerkrone, Höhe unter dem Scheitel, Lage der Rippen
  // ax 'x': Wand läuft entlang x (Dicke in z), ax 'z': entlang z (Dicke in x); c = Mitte der Dicke, a0..a1 = Ausdehnung, holes = Löcher in Wandkoordinaten (Breitenachse, y)
  function slabGeo({ ax, c, a0, a1, y0 = Y0, y1 = WALL_TOP, holes = [], t = WT }) {
    const sh = new THREE.Shape(); sh.moveTo(a0, y0); sh.lineTo(a1, y0); sh.lineTo(a1, y1); sh.lineTo(a0, y1); sh.closePath(); sh.holes.push(...holes);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 10 });
    return ax === 'x' ? geo.translate(0, 0, c - t / 2) : geo.rotateY(-Math.PI / 2).translate(c + t / 2, 0, 0);
  }
  const wallSlab = (spec, ...rooms) => {   // rooms: Seiten (±1 entlang der Dicke), zu denen ein Raum liegt: dort eine 1 cm dünne Putzhaut mit denselben Löchern
    add(g, inMetres(slabGeo(spec)), wall, 0, 0, 0);
    for (const s of rooms) add(g, slabGeo({ ...spec, t: 0.01, c: spec.c + s * (WT / 2 + 0.005), ...(spec.ax === 'z' ? { a0: spec.a0 + 0.02, a1: spec.a1 - 0.02 } : {}) }), plaster, 0, 0, 0);   // Wandenden 2 cm kürzer: sonst liegt die Stirnkante bündig mit der Außenfläche der Querwand und flackert
  };
  const winHoles = WINZ.map((z) => pointed(z, WIN.yb, WIN.w, WIN.hs, WIN.ht));
  wallSlab({ ax: 'z', c: -(HW - WT / 2), a0: NZ0, a1: NZ1, holes: winHoles }, 1);   // Schiff links und rechts (je drei Fenster)
  wallSlab({ ax: 'z', c: HW - WT / 2, a0: NZ0, a1: NZ1, holes: winHoles }, -1);
  wallSlab({ ax: 'x', c: NZ0 + WT / 2, a0: -IN, a1: IN, holes: [roundArch(0, 0, 3.0, 2.6)] }, 1);   // Rückwand mit Chorbogen zur Apsis
  { const arch = roundArch(0, 0, 1.6, 1.55);   // Durchgang Schiff <-> Turmhalle (Turmhallenseite nur so breit wie die Halle)
    wallSlab({ ax: 'x', c: NZ1 - WT / 2, a0: -IN, a1: IN, holes: [arch] }, -1);
    add(g, slabGeo({ ax: 'x', c: NZ1 + 0.005, t: 0.01, a0: -TI, a1: TI, y1: CEIL_V, holes: [arch] }), plaster, 0, 0, 0); }
  wallSlab({ ax: 'z', c: -(TH - WT / 2), a0: NZ1, a1: 4.3, y1: TB + 0.25 }, 1);   // Turmhalle: Seiten und Front mit Portal
  wallSlab({ ax: 'z', c: TH - WT / 2, a0: NZ1, a1: 4.3, y1: TB + 0.25 }, -1);
  wallSlab({ ax: 'x', c: NZ1 + WT / 2, a0: -TI, a1: TI, y0: 2.3, y1: TB + 0.25 }, 1);   // Rückwand des Schafts (über dem Durchgang zum Schiff); Halle und Schaft sind ein Raum bis zur Glockenstube
  wallSlab({ ax: 'x', c: 4.3 - WT / 2, a0: -TI, a1: TI, y1: TB + 0.25, holes: [roundArch(0, PO.yb, PO.w, PO.hs)] }, -1);
  { // Apse: Außenschale wie bisher (oben offen, die Schneehaube schließt), innen eine Putzschale, oben eine Halbscheibe als Decke
    const apse = new THREE.CylinderGeometry(APR, APR, WH + 1.0, 14, 1, true, Math.PI / 2, Math.PI), au = apse.attributes.uv; for (let i = 0; i < au.count; i++) au.setXY(i, au.getX(i) * Math.PI * APR / TILE, au.getY(i) * (WH + 1.0) / TILE);
    add(g, apse, wall, 0, (WH + 1.0) / 2 - 1.35, NZ0);   // halbrund nach hinten (-z)
    const AI = APR - WT, AW = 2.7, DOME = WH - 0.35 - FLOOR - AW;   // Innenradius, Höhe der Rundwand, Höhe der Halbkuppel darüber
    const muralTex = canvasTex(512, 256, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h * 0.64); sky.addColorStop(0, '#101e52'); sky.addColorStop(1, '#2f4ca4'); c.fillStyle = sky; c.fillRect(0, 0, w, h * 0.64);
      for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,224,138,${0.4 + rnd() * 0.5})`; const x = rnd() * w, y = rnd() * h * 0.6, r = 1 + rnd() * 2.2; c.beginPath(); c.moveTo(x, y - r * 2); c.lineTo(x + r, y); c.lineTo(x, y + r * 2); c.lineTo(x - r, y); c.fill(); }
      const ray = c.createRadialGradient(w / 2, h * 0.3, 4, w / 2, h * 0.3, 90); ray.addColorStop(0, 'rgba(255,240,170,.95)'); ray.addColorStop(1, 'rgba(255,220,120,0)'); c.fillStyle = ray; c.fillRect(w / 2 - 90, 0, 180, h * 0.64);
      c.fillStyle = '#ffe27a'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, r = i % 2 ? 8 : 34; c.lineTo(w / 2 + Math.cos(a) * r, h * 0.3 + Math.sin(a) * r); } c.fill();
      const cur = c.createLinearGradient(0, h * 0.64, 0, h); cur.addColorStop(0, '#8a2830'); cur.addColorStop(1, '#5a1a22'); c.fillStyle = cur; c.fillRect(0, h * 0.64, w, h * 0.36);
      for (let x = 0; x < w; x += 14) { c.fillStyle = `rgba(${x % 28 ? '0,0,0,.16' : '255,200,160,.1'})`; c.fillRect(x, h * 0.64, 7, h * 0.36); }
      c.fillStyle = '#d9a640'; c.fillRect(0, h * 0.64 - 4, w, 8); for (let x = 8; x < w; x += 32) { c.beginPath(); c.arc(x, h * 0.64 + 12, 5, 0, 7); c.fill(); } });
    const domeTex = canvasTex(256, 128, (c, w, h) => { const sky = c.createLinearGradient(0, h, 0, 0); sky.addColorStop(0, '#2f4ca4'); sky.addColorStop(1, '#0c1744'); c.fillStyle = sky; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe08a'; for (let i = 0; i < 60; i++) c.fillRect(rnd() * w, rnd() * h, 2, 2); });
    add(g, new THREE.CylinderGeometry(AI, AI, AW, 14, 1, true, Math.PI / 2, Math.PI), basic({ map: muralTex, side: THREE.BackSide }), 0, FLOOR + AW / 2, NZ0);
    add(g, new THREE.SphereGeometry(AI, 14, 6, Math.PI, Math.PI, 0, Math.PI / 2), basic({ map: domeTex, side: THREE.BackSide }), 0, FLOOR + AW, NZ0).scale.y = DOME / AI;
    add(g, new THREE.TorusGeometry(AI - 0.02, 0.05, 6, 14, Math.PI).rotateX(Math.PI / 2), imat(0xd9a640), 0, FLOOR + AW, NZ0);   // goldenes Band zwischen Wand und Kuppel
    add(g, new THREE.CircleGeometry(AI, 14, 0, Math.PI).rotateX(-Math.PI / 2), floorMat, 0, FLOOR, NZ0);
    add(g, new THREE.SphereGeometry(APR + 0.07, 14, 6, Math.PI, Math.PI, 0, Math.PI / 2), snow, 0, WH - 0.35, NZ0).scale.y = 0.55; }
  // Mauerfuß: eine leicht vorspringende Sockelschicht außen (an der Tür offen)
  for (const s of [-1, 1]) { box(g, 0.16, 0.7, NL + 0.1, stone, s * (HW + 0.04), 0.05, NM); box(g, 0.16, 0.7, 2.7, stone, s * (TH + 0.04), 0.05, TZ + 0.0); box(g, 0.5, 0.7, 0.16, stone, s * 1.12, 0.05, 4.3 + 0.04); }
  // Satteldach mit Schnee
  { const sh = new THREE.Shape(); sh.moveTo(-HW, 0); sh.lineTo(-IN, 0); for (let i = 1; i < 24; i++) { const x = -IN + i * 2 * IN / 24; sh.lineTo(x, vaultY(x)); } sh.lineTo(IN, 0); sh.lineTo(HW, 0); sh.lineTo(0, RH); sh.closePath();   // Giebelprisma mit Aussparung für das Gewölbe
    add(g, inMetres(new THREE.ExtrudeGeometry(sh, { depth: NL, bevelEnabled: false }).translate(0, WH + 0.25, NZ0)), wall, 0, 0, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const z = NZ0 + 0.15 + i * (NL - 0.3) / 8; box(g, 0.5, 0.08, 0.1, wood, s * (HW + 0.13), WALL_TOP - 0.2, z).rotation.z = -s * Math.atan2(RH, HW); }   // Sparrenköpfe unter der Traufe
    const ang = Math.atan2(RH, HW), len = Math.hypot(HW, RH) + 0.45;
    for (const s of [-1, 1]) { const nx = s * Math.sin(ang), ny = Math.cos(ang), mx = s * HW / 2, my = WH + 0.25 + RH / 2;   // Dachfläche: Mitte der Schräge, nach außen versetzt
      box(g, len, 0.16, NL + 0.5, roof, mx + nx * 0.09, my + ny * 0.09, NM).rotation.z = -s * ang; box(g, len - 0.1, 0.16, NL + 0.4, snow, mx + nx * 0.24, my + ny * 0.24, NM).rotation.z = -s * ang; }
    box(g, 0.26, 0.22, NL + 0.4, snow, 0, WH + 0.25 + RH + 0.12, NM);
    for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { const h = 0.1 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 0.05, c = add(g, new THREE.ConeGeometry(0.03, h, 5), ice, s * (HW + 0.3), WH + 0.12 - h / 2, NZ0 - 0.2 + i * (NL + 0.4) / 19); c.rotation.x = Math.PI; } }
  // Spitzbogenfenster an den Seiten (leuchten warm), Strebepfeiler dazwischen
  const winTex = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#3a2a18'; c.fillRect(0, 0, w, h); c.beginPath(); c.moveTo(6, h - 4); c.lineTo(6, 40); c.quadraticCurveTo(6, 6, w / 2, 4); c.quadraticCurveTo(w - 6, 6, w - 6, 40); c.lineTo(w - 6, h - 4); c.closePath();
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(1, '#e88a3a'); c.fillStyle = gr; c.fill(); c.strokeStyle = '#3a2a18'; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h); c.moveTo(6, 70); c.lineTo(w - 6, 70); c.stroke(); });
  const winMat = new THREE.MeshBasicMaterial({ map: winTex });
  // Echte Fenster: Bleiglas (halbdurchsichtig, von beiden Seiten gleich) in der Mauer, außen Sohlbank mit Schnee, innen ein Fensterbrett
  const glassTex = canvasTex(64, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,214,130,.42)'); gr.addColorStop(1, 'rgba(240,160,80,.3)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (const [x, y, pw, ph, col] of [[8, 24, 22, 28, 'rgba(70,110,210,.42)'], [34, 52, 22, 30, 'rgba(200,60,50,.38)'], [8, 82, 22, 30, 'rgba(60,160,90,.36)'], [34, 12, 22, 30, 'rgba(210,150,40,.38)']]) { c.fillStyle = col; c.fillRect(x, y, pw, ph); }
    c.strokeStyle = 'rgba(40,28,16,.95)'; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); for (const y of [38, 76, 108]) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke(); c.lineWidth = 6; c.strokeRect(0, 0, w, h); });
  const glassMat = new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const glassGeo = (() => { const hh = WIN.ht - WIN.yb, geo = new THREE.ShapeGeometry(new THREE.Shape(pointed(0, 0, WIN.w, WIN.hs - WIN.yb, hh).getPoints(12))), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / WIN.w + 0.5, p.getY(i) / hh); return geo; })();
  for (const s of [-1, 1]) for (const z of WINZ) { const m = add(g, glassGeo, glassMat, s * (HW - WT / 2), WIN.yb, z); m.rotation.y = s * Math.PI / 2; m.userData.dyn = true; box(g, 0.18, 0.08, WIN.w + 0.15, snow, s * (HW + 0.08), WIN.yb + 0.04, z);
    box(g, 0.14, 0.08, WIN.w + 0.22, stone, s * (HW + 0.07), WIN.yb - 0.04, z); ibox(0.2, 0.06, WIN.w + 0.2, 0x7a5232, s * (IN - 0.1), WIN.yb - 0.03, z);
    glow(g, 0xffb860, 0.16, 1.5, 1.9, s * (HW + 0.3), 2.5, z); }
  // Strebepfeiler: gestuft, oben schräg an die Mauer geführt, Schnee auf den Absätzen
  const buttress = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.05, Y0); sh.lineTo(0.62, Y0); sh.lineTo(0.62, 1.15); sh.lineTo(0.44, 1.35); sh.lineTo(0.44, 3.0); sh.lineTo(0.3, 3.2); sh.lineTo(0.3, 3.35); sh.lineTo(-0.05, 4.1); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: 0.32, bevelEnabled: false }).translate(0, 0, -0.16); })();
  for (const s of [-1, 1]) for (const z of [-6.3, -4.7, -2.9, -1.1, 0.7]) { const b = add(g, buttress, stone, s * HW, 0, z); if (s < 0) b.rotation.y = Math.PI;
    box(g, 0.2, 0.05, 0.42, snow, s * (HW + 0.52), 1.37, z); box(g, 0.2, 0.05, 0.42, snow, s * (HW + 0.36), 3.22, z); }
  // Gewände der Spitzbogenfenster: Steinring um die Öffnung, außen auf der Mauer
  { const ringGeo = (() => { const o = new THREE.Shape(pointed(0, WIN.yb - 0.1, WIN.w + 0.24, WIN.hs, WIN.ht + 0.12).getPoints(14)); o.holes.push(new THREE.Path(pointed(0, WIN.yb, WIN.w, WIN.hs, WIN.ht).getPoints(14))); return new THREE.ExtrudeGeometry(o, { depth: 0.1, bevelEnabled: false }); })();
    for (const s of [-1, 1]) for (const z of WINZ) add(g, ringGeo.clone().rotateY(-s * Math.PI / 2).translate(s * (HW + 0.1), 0, z), stone, 0, 0, 0); }

  // ---------- Turm: Schaft, Gesims, offene Glockenstube, Spitzhelm mit Stern ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.22, TB + 0.55, 0.22, stone, sx * TH, (TB + 0.25 + Y0) / 2, TZ + sz * TH);   // Eckquader
  const frame = (W, h, mat, y) => { const a = (W - 2 * TI) / 2, o = TI + a / 2; for (const s of [-1, 1]) { box(g, W, h, a, mat, 0, y, TZ + s * o); box(g, a, h, 2 * TI, mat, s * o, y, TZ); } };   // Rahmen um den offenen Schacht
  frame(TH * 2 + 0.3, 0.25, stone, TB + 0.3); frame(TH * 2 + 0.34, 0.08, snow, TB + 0.46);
  for (const y of [5.2, 7.9]) frame(TH * 2 + 0.16, 0.14, stone, y);   // Gesimsbänder am Turm: nur der Ring, innen bleibt der Schacht frei (als Vollplatte lagen sie als blaue Flächen quer über der Treppe)
  const BY0 = TB + 0.42, BY1 = BY0 + 2.2;   // Glockenstube
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) stoneBox(0.48, BY1 - BY0, 0.48, sx * (TH - 0.24), (BY0 + BY1) / 2, TZ + sz * (TH - 0.24));
  for (const sz of [-1, 1]) box(g, TH * 2 - 0.9, 0.08, 0.12, wood, 0, BY0 + 0.55, TZ + sz * (TH - 0.24));   // Brüstung
  for (const sx of [-1, 1]) box(g, 0.12, 0.08, TH * 2 - 0.9, wood, sx * (TH - 0.24), BY0 + 0.55, TZ);
  box(g, TH * 2 + 0.3, 0.3, TH * 2 + 0.3, stone, 0, BY1 + 0.15, TZ); box(g, 0.14, 0.14, TH * 2 - 0.5, wood, 0, BY1 - 0.15, TZ);   // Deckel und Glockenbalken
  const SY = BY1 + 0.3, SH = 7.0;   // Spitzhelm
  { const SB = SY + 0.2, HH = SH - 0.2;   // Helm beginnt auf der Fußplatte
    const pr = [[1.6, 0], [1.5, 0.35], ...[...Array(10)].map((_, i) => { const u = (i + 1) / 10; return [1.5 * (1 - u) + 0.03, 0.35 + (HH - 0.35) * u]; })].map(([x, y]) => new THREE.Vector2(x, y));
    const spMat = lam(0x9a5440);
    const lg = new THREE.LatheGeometry(pr, 8).rotateY(Math.PI / 8).toNonIndexed(); lg.computeVertexNormals();
    add(g, lg, spMat, 0, SB, TZ);
    box(g, 3.0, 0.2, 3.0, stone, 0, SY + 0.1, TZ); box(g, 3.0, 0.05, 3.0, snow, 0, SY + 0.225, TZ);   // Fußplatte mit Schnee: der Helm sitzt sichtbar auf dem Turm
    const band = (u0, u1, k) => { const p = pr.filter((_, i) => i / (pr.length - 1) >= u0 && i / (pr.length - 1) <= u1).map(v => new THREE.Vector2(v.x * k, v.y)); const l = new THREE.LatheGeometry(p, 8).rotateY(Math.PI / 8).toNonIndexed(); l.computeVertexNormals(); add(g, l, snow, 0, SB, TZ); };
    band(0.82, 1, 1.05);   // Schneekappe an der Spitze
    add(g, new THREE.SphereGeometry(0.15, 10, 8), gold, 0, SB + HH + 0.02, TZ);
    for (let k = 0; k < 4; k++) { const gr = new THREE.Group(); gr.position.set(0, SB - 0.2, TZ); gr.rotation.y = k * Math.PI / 2; g.add(gr);   // vier Giebel (Wimperge) auf den Turmseiten
      const sh = new THREE.Shape(); sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.lineTo(0.5, 1.5); sh.lineTo(0, 2.4); sh.lineTo(-0.5, 1.5); sh.closePath();
      add(gr, inMetres(new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false })), stone, 0, 0.2, 0.99);
      add(gr, new THREE.PlaneGeometry(0.2, 0.62), winMat, 0, 1.0, 1.495);
      const L = Math.hypot(0.5, 0.9) + 0.1, an = Math.atan2(0.9, 0.5);
      for (const e of [-1, 1]) { const sl = box(gr, L, 0.07, 0.6, snow, e * 0.25 + e * 0.02, 0.2 + 1.95 + 0.04, 1.22); sl.position.y = 0.2 + 1.5 + 0.45 + 0.03; sl.rotation.z = -e * an; } } }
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
  // Portal: Steingewände mit Rundbogen um die echte Öffnung, Schwelle, Stufe und zwei Laternen; das Türblatt (mit Kranz) hängt am Scharnier und geht nach innen auf
  { add(g, new THREE.TorusGeometry(PO.w / 2 + 0.05, 0.09, 6, 16, Math.PI), stone, 0, PO.hs, FACE + 0.03);
    for (const s of [-1, 1]) box(g, 0.18, PO.hs - PO.yb, 0.16, stone, s * (PO.w / 2 + 0.05), (PO.hs + PO.yb) / 2, FACE + 0.04);
    box(g, 1.9, 0.1, 0.5, stone, 0, -0.03, FACE + 0.25); box(g, 2.3, 0.06, 0.5, stone, 0, -0.07, FACE + 0.7);
    for (const r of [0.2, 0.34]) add(g, new THREE.TorusGeometry(PO.w / 2 + r, 0.05, 6, 16, Math.PI), stone, 0, PO.hs, FACE + 0.04 + r * 0.1);   // gestufte Bogenläufe
    for (const sx of [-1, 1]) for (const r of [0.2, 0.34]) { add(g, new THREE.CylinderGeometry(0.05, 0.05, PO.hs - PO.yb, 8), stone, sx * (PO.w / 2 + r), (PO.hs + PO.yb) / 2, FACE + 0.04 + r * 0.1); box(g, 0.14, 0.07, 0.14, stone, sx * (PO.w / 2 + r), PO.hs + 0.03, FACE + 0.04 + r * 0.1); }   // Säulchen mit Kämpfer
    for (const s of [-1, 1]) { box(g, 0.05, 0.3, 0.05, wood, s * 1.0, 1.95, FACE + 0.15); box(g, 0.16, 0.24, 0.16, lit(0xffc66a, 1.3), s * 1.0, 1.72, FACE + 0.22); glow(g, 0xffb860, 0.4, 0.9, 0.9, s * 1.0, 1.72, FACE + 0.35); } }
  const DW = PO.w - 0.04, DR = DW / 2, DY = FLOOR + 0.02, DHS = PO.hs - DY;   // Türblatt: Breite, halbe Breite, Höhe bis zum Bogenansatz
  const portalTex = canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#6a4326'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 21) { c.fillStyle = `rgb(${100 + (x * 7) % 18},${64 + (x * 5) % 12},${36 + (x * 3) % 10})`; c.fillRect(x + 1, 0, 19, h); c.fillStyle = 'rgba(30,16,6,.5)'; c.fillRect(x, 0, 2, h); }
    c.fillStyle = '#2c2620'; for (const y of [h * 0.22, h * 0.62]) { c.fillRect(0, y, w, 12); for (let x = 10; x < w; x += 26) { c.beginPath(); c.arc(x, y + 6, 3, 0, 7); c.fill(); } }
    c.strokeStyle = '#d9a640'; c.lineWidth = 5; c.strokeRect(14, h * 0.32, w - 28, h * 0.22); });
  const portalMat = new THREE.MeshLambertMaterial({ map: portalTex, side: THREE.DoubleSide });
  const doorPivot = new THREE.Group(); doorPivot.position.set(DR, DY, FACE - WT / 2); doorPivot.scale.x = -1; doorPivot.userData.dyn = true; g.add(doorPivot);   // Scharnier rechts (Blatt gespiegelt), schwingt nach innen an die rechte Wand, die Leiter steht links; Blatt liegt mittig in der Mauerstärke
  { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(DW, 0); sh.lineTo(DW, DHS); sh.absarc(DR, DHS, DR, 0, Math.PI, false); sh.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 10 }), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / DW, p.getY(i) / (DHS + DR));
    add(doorPivot, geo, [portalMat, wood], 0, 0, -0.025);
    for (const y of [0.45, 1.45]) box(doorPivot, 0.62, 0.07, 0.09, dark, 0.31, y, 0);   // Bänder am Scharnier
    for (const z of [-0.045, 0.045]) box(doorPivot, 0.05, 0.05, 0.05, gold, DW - 0.14, 1.0, z);   // Griffe beidseits
    const k = add(doorPivot, new THREE.TorusGeometry(0.2, 0.06, 8, 20), lam(0x1f6a40, { emissive: 0x0a2414 }), DR, DHS - 0.1, 0.05); k.scale.y = 1;   // Kranz auf der Außenseite
    box(doorPivot, 0.16, 0.09, 0.05, lam(0xd43a3f, { emissive: 0x3a0c0e }), DR, DHS - 0.29, 0.08); }
  // Schneewehen am Sockel, am Portal links und rechts neben der Stufe (der Weg zur Tür bleibt frei)
  for (const s of [-1, 1]) [[1.42, 0.16, 0.26], [1.8, 0.1, 0.36], [1.36, 0.62, 0.17], [TH + 0.05, 0.05, 0.3]].forEach(([x, dz, r], i) => { const m = add(g, snowLump(i + s), snow, s * x, -0.06, FACE + dz); m.scale.set(r * 1.25, r * 0.75, r); m.rotation.y = i * 1.7 + s; });
  for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c) / (HW + 0.25), Math.abs(s) / (NL / 2 + 1.1)), x = c * k, z = s * k + NM; if (z > 1.9 && Math.abs(x) < TH + 0.5 || z < NZ0 + 0.3) continue;   // nie innerhalb von Turm und Apsis
    if (i < 5) { const b = Math.PI * (0.15 + i * 0.175), m = add(g, snowLump(i), snow, Math.cos(b) * (APR + 0.45), 0.04, NZ0 - Math.sin(b) * (APR + 0.45)); m.scale.set(0.32, 0.28, 0.32); }   // Verwehungen um die Apsis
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
  // ---------- Innenraum: Böden, Decken, Bänke, Altar, Baum, Kranz, Laternen (alles unbeleuchtet; Wärme kommt aus Farben und Glow-Sprites) ----------
  const flames = [];   // flackernde Kerzenflammen und Lichterglanz
  const flame = (x, y, z, s = 0.1, o = 0.7) => { const f = glow(cur, 0xffb050, o, s, s * 1.5, x, y, z); f.userData.o = o; f.userData.ph = rnd() * 6; flames.push(f); return f; };
  plane(IN * 2, NL, floorMat, 0, FLOOR, NM, true); plane(TI * 2, 4.3 - NZ1, floorMat, 0, FLOOR, (NZ1 + 4.3) / 2, true);   // Boden (Schiff samt Mauerstärke, Turmhalle)
  // Gewölbe: Bretter als Tonne mit Rippen auf Wandvorlagen; an den Stirnseiten je eine Lünette; Turmhalle mit flacher Decke
  { const vg = new THREE.PlaneGeometry(2 * IN, NL, 24, 1), vp = vg.attributes.position, vu = vg.attributes.uv;
    for (let i = 0; i < vp.count; i++) { const x = vp.getX(i), z = NM + vp.getY(i); vp.setXYZ(i, x, WALL_TOP + vaultY(x) - 0.03, z); vu.setXY(i, x * 1.3, z); }
    add(g, vg, basic({ map: boardTex, color: 0xc4a07a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), 0, 0, 0);
    const lunShape = () => { const sh = new THREE.Shape(); sh.moveTo(-IN, -0.05); for (let i = 0; i <= 24; i++) { const x = -IN + i * 2 * IN / 24; sh.lineTo(x, vaultY(x)); } sh.lineTo(IN, -0.05); return sh; }, lun = () => new THREE.ShapeGeometry(lunShape());
    for (const z0 of [NZ0, NZ1 - WT]) add(g, inMetres(new THREE.ExtrudeGeometry(lunShape(), { depth: WT, bevelEnabled: false }).translate(0, WALL_TOP, z0)), wall, 0, 0, 0);
    add(g, lun().translate(0, WALL_TOP, NZ0 + WT + 0.01), plaster, 0, 0, 0); add(g, lun().rotateY(Math.PI).translate(0, WALL_TOP, NZ1 - WT - 0.01), plaster, 0, 0, 0);
    for (const z of RIBZ) { const sh = new THREE.Shape(), xs = [...Array(25)].map((_, i) => -IN + i * 2 * IN / 24);
      sh.moveTo(xs[0], vaultY(xs[0]) - 0.17); for (const x of xs) sh.lineTo(x, vaultY(x) - 0.01); for (const x of [...xs].reverse()) sh.lineTo(x, vaultY(x) - 0.17); sh.closePath();
      ishape(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false }).translate(0, WALL_TOP, z - 0.08), 0x5a381e, 0, 0, 0);
      for (const s of [-1, 1]) { const px = s * (IN - 0.1);   // Wandvorlage: Sockel, Säule, Kapitell
        ibox(0.3, 0.3, 0.3, 0xb9a688, px, FLOOR + 0.15, z); ishape(new THREE.CylinderGeometry(0.1, 0.11, WALL_TOP - 0.5 - FLOOR, 8), 0xcdbb9b, px, (FLOOR + WALL_TOP - 0.35) / 2 + 0.05, z);
        ishape(new THREE.CylinderGeometry(0.2, 0.11, 0.22, 8), 0xb9a688, px, WALL_TOP - 0.3, z); ibox(0.34, 0.08, 0.34, 0xa8957a, px, WALL_TOP - 0.15, z); } } }
  for (const s of [-1, 1]) { ibox(0.06, 0.95, NL - 2 * WT - 0.2, 0x7a4e2c, s * (IN - 0.04), FLOOR + 0.475, NM); ibox(0.1, 0.05, NL - 2 * WT - 0.2, 0x5a381e, s * (IN - 0.05), FLOOR + 0.97, NM); }   // Holzvertäfelung an den Schiffswänden
  const CL = NZ1 - WT - (NZ0 + 0.6), CM = (NZ1 - WT + NZ0 + 0.6) / 2;
  ibox(0.9, 0.03, CL, 0x8a2a2e, 0, FLOOR + 0.02, CM); for (const s of [-1, 1]) ibox(0.04, 0.032, CL, 0xd9a640, s * 0.43, FLOOR + 0.02, CM); ibox(0.8, 0.03, 0.6, 0x6a3a2a, 0, FLOOR + 0.02, 3.5);   // Läufer mit Goldkante, Fußmatte in der Halle
  // Kirchenbänke: Sitz, geneigte Lehne mit Ablage, Wangen mit geschwungenem Profil, Kniebank
  const pewEnd = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.24, 0); sh.lineTo(0.24, 0); sh.lineTo(0.24, 0.5); sh.quadraticCurveTo(0.22, 0.62, 0.1, 0.58); sh.lineTo(-0.1, 0.6); sh.quadraticCurveTo(-0.13, 0.98, -0.19, 1.0); sh.quadraticCurveTo(-0.26, 0.98, -0.24, 0.88); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }).rotateY(Math.PI / 2); })();
  const PL = 1.8; for (const s of [-1, 1]) for (const z of [-3.6, -2.7, -1.8, -0.9, 0, 0.9]) { const x = s * 1.75;   // Blick zum Altar = -z, die Lehne steht hinten
    ibox(PL + 0.05, 0.05, 0.4, 0x4a2f1b, x, 0.45, z); ibox(PL, 0.36, 0.035, 0x3e2616, x, 0.76, z + 0.19).rotation.x = -0.1; ibox(PL + 0.02, 0.06, 0.07, 0x2c1a0e, x, 0.97, z + 0.2); ibox(PL, 0.05, 0.1, 0x34200f, x, 0.6, z + 0.16);
    ibox(PL, 0.1, 0.16, 0x2c1a0e, x, 0.07, z - 0.34); for (const e of [-1, 1]) ishape(pewEnd.clone().translate(x + e * PL / 2 - 0.025, 0, z), 0x35200f, 0, 0, 0); }
  const sanct = new THREE.Group(); sanct.position.z = AZ; g.add(sanct); cur = sanct;   // Chorraum samt Altar, Baum, Tisch, Taufstein: in Koordinaten der ursprünglichen Apsis
  // Chorbogen: niedriges Gitter mit Kugelknäufen, dahinter zwei Stufen, Altar mit Relief, Retabel mit Stern, Kreuz und Kerzen
  ibox(2.9, 0.07, 0.12, 0x6a4326, 0, 0.95, -3.3); for (let i = 0; i < 9; i++) { ibox(0.06, 0.89, 0.06, 0x5a381e, -1.4 + i * 0.35, 0.5, -3.3); ishape(new THREE.SphereGeometry(0.05, 8, 6), 0xd9a640, -1.4 + i * 0.35, 1.0, -3.3, 1.2); }
  ibox(2.6, 0.14, 1.0, 0xa89a88, 0, FLOOR + 0.07, -3.9); ibox(2.0, 0.14, 0.7, 0xb4a690, 0, FLOOR + 0.21, -4.05);
  // Altar: Steinblock mit Mensa, Leinentuch und violettem Antependium (Advent); dahinter ein dunkles Flügelretabel mit Goldrand und schlankem Kreuz
  const GD = 0xd9a640, CREAM = 0xf0e8d8;
  ibox(1.3, 0.78, 0.52, 0xb4aa98, 0, 0.73, -4.1); ibox(1.5, 0.07, 0.64, 0xc6bca8, 0, 1.155, -4.1); ibox(0.9, 0.012, 0.66, CREAM, 0, 1.196, -4.1);
  ibox(1.1, 0.62, 0.015, 0x5a2a6a, 0, 0.74, -3.835); ibox(1.1, 0.04, 0.02, GD, 0, 1.06, -3.83); ibox(1.1, 0.04, 0.02, GD, 0, 0.42, -3.83); ibox(0.04, 0.3, 0.02, GD, 0, 0.74, -3.83); ibox(0.18, 0.04, 0.02, GD, 0, 0.8, -3.83);
  ibox(0.3, 0.04, 0.22, 0x5a1a1a, 0, 1.22, -4.0).rotation.y = 0.2;   // aufgeschlagene Bibel
  const peak = (w, h0, h1) => { const sh = new THREE.Shape(); sh.moveTo(-w, 0); sh.lineTo(w, 0); sh.lineTo(w, h0); sh.quadraticCurveTo(w * 0.92, h0 + (h1 - h0) * 0.6, 0, h1); sh.quadraticCurveTo(-w * 0.92, h0 + (h1 - h0) * 0.6, -w, h0); sh.closePath(); return sh; };
  const RY = 1.42, RZ = -4.6;   // Retabel: Fußleiste, Mittelteil mit Spitzgiebel, Goldrand, blaues Feld
  ibox(1.5, 0.22, 0.3, 0x2e1c10, 0, 1.31, -4.5);
  const slab = (w, h0, h1, d, c, z, k = 1) => ishape(new THREE.ExtrudeGeometry(peak(w, h0, h1), { depth: d, bevelEnabled: false }), c, 0, RY, z, k);
  slab(0.62, 1.05, 1.6, 0.1, 0x3a2414, RZ); slab(0.57, 1.0, 1.53, 0.03, GD, RZ + 0.1, 1.15); slab(0.52, 0.95, 1.46, 0.03, 0x1f2d4a, RZ + 0.13);
  ibox(0.05, 0.8, 0.03, GD, 0, RY + 0.68, RZ + 0.17, 1.25); ibox(0.34, 0.05, 0.03, GD, 0, RY + 0.85, RZ + 0.17, 1.25);   // Kreuz
  ishape(new THREE.TorusGeometry(0.24, 0.012, 6, 24), GD, 0, RY + 0.85, RZ + 0.17, 1.25);   // Strahlenkranz um die Kreuzmitte
  for (const x of [-0.5, 0.5]) for (const y of [0.55, 1.15]) ishape(new THREE.OctahedronGeometry(0.04), GD, x * 0.7, RY + y, RZ + 0.17, 1.3);
  ishape(new THREE.ConeGeometry(0.05, 0.22, 6), GD, 0, RY + 1.7, RZ + 0.05, 1.2);
  for (const sx of [-1, 1]) { const wg = new THREE.Group(); wg.position.set(sx * 0.62, RY, RZ + 0.05); wg.rotation.y = -sx * 0.55; sanct.add(wg); cur = wg;   // Seitenflügel
    ibox(0.5, 1.05, 0.06, 0x3a2414, sx * 0.25, 0.525, 0); ibox(0.44, 0.97, 0.02, GD, sx * 0.25, 0.525, 0.04, 1.15); ibox(0.4, 0.9, 0.02, 0x1f2d4a, sx * 0.25, 0.525, 0.055);
    ibox(0.05, 0.36, 0.02, GD, sx * 0.25, 0.55, 0.07, 1.25); ibox(0.2, 0.04, 0.02, GD, sx * 0.25, 0.62, 0.07, 1.25); cur = sanct; }
  const stick = (r, h) => new THREE.LatheGeometry([[0.001, 0], [0.1, 0], [0.09, 0.04], [0.035, 0.09], [0.03, 0.2], [0.05, 0.24], [0.04, 0.28], [0.06, 0.3], [0.001, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 10).scale(r, h, r);   // gedrechselter Leuchter
  const candle = (x, y, z, h, w, sx = 1) => { ibox(w, h, w, CREAM, x, y + h / 2, z); flame(x, y + h + 0.06, z, 0.1 * sx); };
  for (const sx of [-1, 1]) { ishape(stick(0.8, 1), GD, sx * 0.55, 1.19, -4.1, 1.2); candle(sx * 0.55, 1.19 + 0.3, -4.1, 0.2, 0.04);
    ishape(stick(1.5, 3.2), GD, sx * 1.2, 0.2, -3.95, 1.2); candle(sx * 1.2, 0.2 + 0.96, -3.95, 0.34, 0.07, 1.2); }   // zwei Standleuchter neben den Stufen
  glow(cur, 0xffb860, 0.3, 2.4, 2.4, 0, 1.4, -3.9); glow(cur, 0xffe090, 0.3, 1.6, 1.6, 0, 2.0, -4.3);
  { // Taufstein in der Turmhalle
    const fx = -0.95, fz = -2.9; ishape(new THREE.CylinderGeometry(0.1, 0.15, 0.6, 10), 0xaaa498, fx, 0.36, fz); ishape(new THREE.CylinderGeometry(0.24, 0.17, 0.18, 12), 0xb8b2a4, fx, 0.75, fz); ishape(new THREE.CylinderGeometry(0.19, 0.19, 0.01, 12), 0x4a78b0, fx, 0.84, fz, 1.2); ishape(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 12), 0xaaa498, fx, 0.35 - 0.33, fz); }
  { // Christbaum links vor dem Chorbogen mit Kugeln, Lichtern, Stern und Geschenken
    const tx = -2.3, tz = -2.6; ibox(0.18, 0.4, 0.18, 0x5a3a20, tx, 0.26, tz);
    for (const [y, r, h] of [[0.4, 0.55, 0.8], [0.95, 0.46, 0.72], [1.5, 0.36, 0.62], [2.0, 0.25, 0.52]]) ishape(new THREE.ConeGeometry(r, h, 10), 0x1e6a3c, tx, y + h / 2, tz);
    ishape(new THREE.OctahedronGeometry(0.1), 0xffd75a, tx, 2.62, tz, 1.5);
    for (let i = 0; i < 16; i++) { const y = 0.7 + i / 16 * 1.6, r = 0.5 * (1 - (y - 0.4) / 2.2) + 0.03, a = i * 2.4; ishape(new THREE.SphereGeometry(0.045, 8, 6), [0xd43a3f, 0xd9a640, 0x2c55b8, 0xf4ecd8][i % 4], tx + Math.cos(a) * r, y, tz + Math.sin(a) * r, 1.3); if (i % 3 === 0) flame(tx + Math.cos(a + 1) * r, y + 0.1, tz + Math.sin(a + 1) * r, 0.16, 0.8); }
    ibox(0.3, 0.2, 0.3, 0xa83036, tx + 0.55, 0.16, tz + 0.3); ibox(0.26, 0.16, 0.26, 0x2c55b8, tx + 0.4, 0.14, tz + 0.62); glow(cur, 0xffd070, 0.25, 1.8, 2.4, tx, 1.5, tz + 0.2); }
  cur = g;
  // Orgel an der rechten Schiffswand (x > 0): Gehäuse mit 18 Pfeifen (leuchten beim Spielen), Spieltisch mit Manual und Notenpult, Bank davor; Bedienung in orgel.js
  const ORZ = -5.05, orgPipes = [];
  ibox(0.62, 0.9, 1.9, 0x5a381e, 2.44, 0.45, ORZ); ibox(0.7, 0.06, 1.98, 0x3e2616, 2.44, 0.93, ORZ); ibox(0.64, 0.08, 1.92, 0x3e2616, 2.44, 0.12, ORZ);
  for (let i = 0; i < 18; i++) { const h = 1.9 - i * 0.065, r = 0.036 + 0.01 * (1 - i / 17), m = add(g, new THREE.CylinderGeometry(r, r, h, 10), new THREE.MeshBasicMaterial({ color: 0xc9b27a }), 2.58, 0.96 + h / 2, ORZ - 0.85 + i * 0.1); m.userData.dyn = true; m.userData.base = new THREE.Color(0xc9b27a).multiplyScalar(0.72); m.userData.hot = new THREE.Color(0xfff2b8); m.material.color.copy(m.userData.base); orgPipes.push(m); }
  ibox(0.44, 0.78, 1.15, 0x4a2f1b, 2.03, 0.39, ORZ); ibox(0.5, 0.05, 1.2, 0x6a4326, 1.93, 0.82, ORZ); ibox(0.26, 0.035, 0.96, 0xf0e8d8, 1.9, 0.865, ORZ);
  for (let i = 0; i < 11; i++) ibox(0.26, 0.036, 0.006, 0x5a4a3a, 1.9, 0.866, ORZ - 0.48 + (i + 1) * 0.0873);
  for (const k of [0, 1, 3, 4, 5, 7, 8]) ibox(0.15, 0.04, 0.05, 0x1a1008, 1.96, 0.88, ORZ - 0.48 + (k + 1) * 0.0873);
  ibox(0.04, 0.42, 0.9, 0x3a2414, 2.2, 1.12, ORZ).rotation.z = -0.25;
  for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) ishape(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 8).rotateZ(Math.PI / 2), [0xd9a640, 0xa83036, 0xf4ecd8][i], 1.74, 0.82 + i * 0.07, ORZ + sz * 0.5);
  ibox(0.4, 0.06, 0.9, 0x4a2f1b, 1.15, 0.45, ORZ); for (const sz of [-1, 1]) ibox(0.36, 0.44, 0.06, 0x3a2414, 1.15, 0.22, ORZ + sz * 0.4);
  glow(g, 0xffd070, 0.3, 1.3, 1.3, 2.0, 1.35, ORZ); flame(2.0, 1.2, ORZ - 0.3, 0.1); flame(2.0, 1.2, ORZ + 0.3, 0.1);
  for (const [wz, wy, wc] of [[-1.2, 3.4, 0x1f6a40], [-4.2, 3.4, 0x8a6a2a]]) { ishape(new THREE.TorusGeometry(0.42, 0.07, 8, 20).rotateX(Math.PI / 2), wc, 0, wy, wz);   // Adventskranz an vier Ketten vom Gewölbe
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 0.42, z = wz + Math.sin(a) * 0.42; ibox(0.05, 0.2, 0.05, i ? 0xf4ecd8 : 0xe8c4c4, x, wy + 0.14, z, 1.1); flame(x, wy + 0.3, z, 0.1); }
    for (const [x, z] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) ibox(0.012, VT - wy - 0.07, 0.012, 0x4a2f1c, x, (wy + 0.07 + VT) / 2, wz + z);
    glow(g, 0xffb860, 0.2, 3.2, 2.6, 0, wy + 0.3, wz); }
  for (const [x, y, z] of [...RIBZ.flatMap((z) => [[-IN + 0.26, 2.2, z], [IN - 0.26, 2.2, z]]), [TI - 0.1, 1.9, 3.2]]) {   // Wandlaternen an den Vorlagen
    ibox(0.04, 0.04, 0.12, 0x4a2f1c, x, y + 0.16, z); ibox(0.12, 0.26, 0.12, 0xffc66a, x, y, z, 1.3); flame(x, y, z, 0.5, 0.45); }
  glow(g, 0xffb860, 0.16, 3.0, 2.2, 0, 1.8, 2.8); glow(g, 0xffb860, 0.12, 3.4, 3.0, 0, 4.4, NM);
  // ---------- Turm begehbar: schräge Leiter in der Halle -> Podest -> Wendeltreppe (1,5 Umläufe, im Uhrzeigersinn) -> Boden der Glockenstube ----------
  // Die Treppe läuft um den offenen Schacht (Mitte ±0,5 frei, Gehband 0,55..0,8); die Höhe folgt dem Winkel um die Turmmitte (s = Fortschritt, wie bei der Hüttentreppe stetig).
  const PLAT = 4.3, FL = BY0 + 0.08, LX = [-0.95, -0.5], LZ = [2.1, 3.7];   // Podesthöhe, Boden der Glockenstube, Leiter: x-Bereich, z am Fuß und oben (die Luke im Podest liegt über z 3,0..3,7)
  const TH_S = 2.1, TURN = 3 * Math.PI, NT = 24, DTH = TURN / NT, TH_F = 2.6;   // Winkel am Treppenanfang (neben der Luke), Gesamtdrehung, Stufen, Winkel des Bodens hinter dem Treppenende
  const sq = (r, a) => { const c = Math.cos(a), sn = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(sn)); return [r * c / m, r * sn / m]; };   // Punkt auf dem Quadrat mit Halbseite r in Richtung a (u = x, v = z - TZ)
  { const rise = PLAT - FLOOR, run = LZ[1] - LZ[0], L = Math.hypot(rise, run), xm = (LX[0] + LX[1]) / 2;
    for (const x of [LX[0] + 0.06, LX[1] - 0.06]) ibox(0.05, 0.06, L + 0.2, 0x6a4326, x, (FLOOR + PLAT) / 2, (LZ[0] + LZ[1]) / 2).rotation.x = -Math.atan2(rise, run);
    for (let i = 0; i < 13; i++) { const t = (i + 0.5) / 13; ibox(LX[1] - LX[0] - 0.08, 0.04, 0.04, 0x8a5c36, xm, FLOOR + t * rise, LZ[0] + t * run); }
    ibox(1.45, 0.08, 1.9, 0x6a4326, 0.225, PLAT - 0.04, TZ); ibox(0.45, 0.08, 0.95, 0x6a4326, -0.725, PLAT - 0.04, 2.525); ibox(0.45, 0.08, 0.25, 0x6a4326, -0.725, PLAT - 0.04, 3.825);   // Podest mit Luke
    for (let i = 0; i < NT; i++) { const a = TH_S - (i + 0.5) * DTH, [u0, v0] = sq(0.5, a), [u1, v1] = sq(0.95, a), r = Math.hypot((u0 + u1) / 2, (v0 + v1) / 2);
      ibox(Math.hypot(u1 - u0, v1 - v0), 0.05, r * DTH * 1.15, 0x8a5c36, (u0 + u1) / 2, PLAT + (i + 0.5) / NT * (FL - PLAT) - 0.025, TZ + (v0 + v1) / 2).rotation.y = -a; }
    { const a0 = TH_S - TURN, N = 40, sh = new THREE.Shape(), pts = [];   // Bodenstück der Glockenstube hinter dem Treppenende (Rest des Schachts bleibt offen für die Treppe)
      for (let k = 0; k <= N; k++) pts.push(sq(0.95, a0 - TH_F * k / N)); for (let k = N; k >= 0; k--) pts.push(sq(0.5, a0 - TH_F * k / N));
      pts.forEach(([u, v], i) => i ? sh.lineTo(u, -v) : sh.moveTo(u, -v));
      ishape(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }).rotateX(-Math.PI / 2), 0x8a5c36, 0, FL - 0.06, TZ); }
    for (const [x, y, z] of [[0.88, 7.1, TZ], [-0.88, 6.4, 2.6]]) { ibox(0.04, 0.04, 0.12, 0x4a2f1c, x, y + 0.16, z); ibox(0.12, 0.26, 0.12, 0xffc66a, x, y, z, 1.3); flame(x, y, z, 0.5, 0.45); } }
  mergeStatic(g); g.updateMatrixWorld(true); mergeStatic(table);   // Drehteller samt Figuren: wenige Meshes, eine Gruppe

  // ---------- Kollision, Knopf ----------
  // Dorfbewohner weichen mit Kreisen aus (figBlockers); der Spieler stößt an Mauerkästen mit Lücken (Portal nur bei offener Tür, Durchgang zum Schiff), Bänke, Baum und Tisch.
  // Ortskoordinaten [x0, x1, z0, z1], jeweils samt Abstand MG zur Kamera.
  for (const [lx, lz, r] of [[0, 3.0, 1.75], [0, -0.2, 3.4], [0, -3.4, 3.5], [0, -6.2, 3.2], [0, NZ0 - 1, 2.0]]) { const p = wx(lx, lz); figBlockers?.push({ x: p.x, z: p.z, r: (r + 0.6) * K }); }
  const HX = HW + 0.6, WALLS = [
    [-HX, -IN + MG, NZ0 - MG, NZ1 + MG], [IN - MG, HX, NZ0 - MG, NZ1 + MG],   // Schiffswände
    [-HX, HX, NZ0 - MG, NZ0 + WT + MG], [-APR - 0.4, APR + 0.4, NZ0 - APR - 0.5, NZ0],   // Rückwand samt Chorbogen und die Apsis (nicht begehbar)
    [-HX, -0.8 + MG, NZ1 - WT - MG, NZ1 + MG], [0.8 - MG, HX, NZ1 - WT - MG, NZ1 + MG],   // Schiffsfront mit Durchgang (1,6 m)
    [-TH - MG, -TI + MG, NZ1, 4.3 + MG], [TI - MG, TH + MG, NZ1, 4.3 + MG],   // Seiten der Turmhalle
    [0.63, HX, -4.25, 1.4], [-HX, -0.63, -4.25, 1.4], [-3.1, -1.5, -3.33 + AZ, -1.87 + AZ], [1.85 - MG, 2.9, ORZ - 0.95 - MG, ORZ + 0.95 + MG], [-1.48, -0.42, -3.18 + AZ, -2.62 + AZ],   // Bänke, Baum, Orgel
    [-TH - MG, LX[1] + MG, LZ[0] + 0.35, 3.95],   // Leiter: nur vom Fuß her zu betreten (Knopf), nicht von der Seite
  ];
  const FRONT_CLOSED = [[-TH - MG, TH + MG, 4.3 - WT - MG, 4.3 + MG]];
  const FRONT_OPEN = [[-TH - MG, -PO.w / 2 + MG, 4.3 - WT - MG, 4.3 + MG], [PO.w / 2 - MG, TH + MG, 4.3 - WT - MG, 4.3 + MG]];
  const local = () => { const dx = player.x - CX, dz = player.z - CZ; return { x: (dx * cR - dz * sR) / K, z: (dx * sR + dz * cR) / K }; };
  const D = { open: false, k: 0 };   // Haupttür: Wunsch und Öffnungsgrad 0..1
  // Leiter und Treppe: T.mode 0 unten, 1 Leiter, 2 Treppe/Boden der Glockenstube; T.lift = Höhe über dem Hallenboden (Ortsmaß), T.s = Treppenfortschritt (Bogenmaß)
  const T = { mode: 0, lift: 0, s: 0 }, wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function tower(x, z) {
    if (T.mode === 1) {
      if (z < LZ[0]) { T.mode = 0; T.lift = 0; return [x, z]; }   // unten wieder hinaus
      const top = z >= LZ[1] - 0.05;
      if (top && x > LX[1] - 0.02) T.mode = 2, T.s = TH_S - Math.atan2(z - TZ, x);   // oben seitlich aufs Podest treten
      else { x = clamp(x, LX[0] + 0.17, top ? 9 : LX[1] - 0.17); z = Math.min(z, LZ[1]); T.lift = (PLAT - FLOOR) * (z - LZ[0]) / (LZ[1] - LZ[0]); return [x, z]; }
    }
    let u = clamp(x, -0.8, 0.8), v = clamp(z - TZ, -0.8, 0.8);
    if (Math.max(Math.abs(u), Math.abs(v)) < 0.55) { if (Math.abs(u) > Math.abs(v)) u = Math.sign(u || 1) * 0.55; else v = Math.sign(v || 1) * 0.55; }   // der offene Schacht in der Mitte
    T.s += wrapPi(TH_S - Math.atan2(v, u) - T.s);
    if (T.s < -0.25) { T.mode = 1; T.lift = PLAT - FLOOR; return [LX[0] + 0.23, LZ[1]]; }   // am Treppenanfang zurück zur Luke: wieder auf die Leiter
    const smax = TURN + TH_F; if (T.s > smax) { T.s = smax; [u, v] = sq(clamp(Math.max(Math.abs(u), Math.abs(v)), 0.55, 0.8), TH_S - smax); }   // hinter dem Boden-Stück Schluss
    T.lift = (PLAT - FLOOR) + clamp(T.s / TURN, 0, 1) * (FL - PLAT);
    return [u, TZ + v];
  }
  function climb() {   // wer am Fuß der Leiter auf sie zuläuft, steigt hinauf
    const p = wx(LX[0] + 0.23, LZ[0] + 0.05); player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.yaw = ROT + Math.PI; player.pitch = 0.45; T.mode = 1; T.lift = 0; T.s = 0; audio?.step?.(0.6);
  }
  function collide() {
    if (!player) return;
    const dx = player.x - CX, dz = player.z - CZ; if (dx * dx + dz * dz > 300) { T.mode = 0; T.lift = 0; return; }
    let { x, z } = local();
    if (T.mode) { [x, z] = tower(x, z); player.x = CX + (x * cR + z * sR) * K; player.z = CZ + (-x * sR + z * cR) * K; return; }
    for (const [x0, x1, z0, z1] of [...WALLS, ...(D.k > 0.45 ? FRONT_OPEN : FRONT_CLOSED)]) {
      if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
      const m = Math.min(x - x0, x1 - x, z - z0, z1 - z);
      if (m === x - x0) x = x0; else if (m === x1 - x) x = x1; else if (m === z - z0) z = z0; else z = z1;
    }
    player.x = CX + (x * cR + z * sR) * K; player.z = CZ + (-x * sR + z * cR) * K;
    if (x > LX[0] - 0.4 && x < LX[1] && z < LZ[0] + 0.4 && z > LZ[0] - 0.1 && player.vx * sR + player.vz * cR > 0.3) climb();   // am Leiterfuß in Richtung Leiter laufen
  }
  const stand = wx(0, FACE + 4.0), see = wx(0, FACE + 0.4);   // etwas Abstand: Balkon und Sprechblase passen zugleich ins Bild
  const S = { on: false, t: 0, next: 0, n: 0, bell: 0, door: 0, turn: 0 };
  const thing = { x: stand.x, z: stand.z, see: { x: see.x, z: see.z }, w: 1.4, up: 1.25, r: 3.4 * K, label: '🎭 Puppenspiel ansehen', action: () => start() };
  function toggleDoor() {
    const p = local(); if (D.open && Math.abs(p.x) < PO.w / 2 && p.z > 4.3 - WT - 0.3 && p.z < 4.7) return;   // nicht in der Türöffnung zuschlagen
    D.open = !D.open; audio?.door?.();
  }
  const dOut = wx(0, FACE + 1.0), dIn = wx(0, 3.0), dSee = wx(0, FACE - 0.1);   // zwei Knöpfe, einer für draußen, einer für die Halle; beide schauen auf die Tür
  const doorOut = { x: dOut.x, z: dOut.z, see: { x: dSee.x, z: dSee.z }, w: 0.9, up: 1.1, r: 2.2 * K, label: '🚪 Tür öffnen', action: toggleDoor };
  const doorIn = { x: dIn.x, z: dIn.z, see: { x: dSee.x, z: dSee.z }, w: 0.9, up: 1.1, r: 2.4 * K, label: '🚪 Tür öffnen', action: toggleDoor };
  const ob = wx(1.1, ORZ), os = wx(2.4, ORZ);
  const organ = createOrgan({ player, audio, pipes: orgPipes, stand: ob, yaw: ROT - Math.PI / 2, onThing });
  things.push(thing, doorOut, doorIn, { x: ob.x, z: ob.z, see: { x: os.x, z: os.z }, w: 1.0, up: 1.2, r: 1.9 * K, label: '🎹 Orgel spielen', action: () => organ.start() });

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
    if (organ.on && Math.hypot(player.x - ob.x, player.z - ob.z) > 1.2) organ.stop();   // weggebeamt oder fortgetragen: nicht weiter Töne fangen
    organ.update(dt);
    const to = D.open ? 1 : 0; if (D.k !== to) { D.k = clamp(D.k + clamp(to - D.k, -dt * 1.6, dt * 1.6), 0, 1); doorPivot.rotation.y = -ease(D.k) * DOOR_OPEN; }
    doorOut.label = doorIn.label = D.open ? '🚪 Tür schließen' : '🚪 Tür öffnen';
    const hi = T.mode > 0; doorOut.x = hi ? 1e5 : dOut.x; doorIn.x = hi ? 1e5 : dIn.x;   // oben gelten die Knöpfe unten nicht
    thing.x = hi || local().z < FACE + 1.9 ? 1e5 : stand.x;   // direkt an der Tür gilt der Türknopf, das Puppenspiel erst ein Stück weiter vorn
    for (const f of flames) f.material.opacity = f.userData.o * (0.82 + 0.14 * Math.sin(t0 * 9 + f.userData.ph) + 0.08 * Math.sin(t0 * 23 + f.userData.ph * 3));
    if (S.bell > 0) { S.bell = Math.max(0, S.bell - dt); bellPivot.rotation.x = Math.sin((4 - S.bell) * 4.2) * 0.42 * (S.bell / 4); }
    starGlow.material.opacity = 0.45 + Math.sin(t0 * 1.3) * 0.1;
    if (!S.on) return;
    const t = (S.t += dt);
    if (t >= SHOW) { stop(); return; }
    const open = ease(ramp(t, DOOR_T[0], DOOR_T[1])) * (1 - ease(ramp(t, DOOR_T[2], DOOR_T[3])));
    setDoors(open); nicheGlow.material.opacity = 0.35 * open;
    table.visible = open > 0.02 && !inside();   // bei geschlossenen Türen steht der Teller hinter der Wand still; sein hinterer Halbkreis ragt in den Turm, drinnen soll man ihn nicht sehen
    S.turn = TURNS * Math.PI * 2 * ramp(t, DOOR_T[0], DOOR_T[3]);   // gleichmäßig, eine starre Drehung für alle Figuren
    table.rotation.y = S.turn;
  }

  function inside() { const p = local(); return Math.abs(p.x) < IN + 0.1 && p.z > NZ0 - 1.4 && p.z < 4.3 && T.lift < 8; }   // oben in der Glockenstube schneit es herein
  const place = { x: CX, z: CZ, y: CY, rot: ROT, front: { x: stand.x, z: stand.z }, tower: wx(0, TZ), h: (SY + SH + 1) * K, door: { x: dOut.x, z: dOut.z }, in: wx(0, 2.9), nave: wx(0, NM) };
  return { place, thing, update, collide, toggleDoor, stopOrgan: () => organ.stop(), organ, get lift() { return T.lift * K; }, get tower() { return T; }, climb, inside, get on() { return S.on; }, start, info: () => ({ on: S.on, t: S.t, n: S.n, wait: Math.max(0, S.next - performance.now() / 1000), tower: { ...T }, doors: S.door * DOOR_A, turn: S.turn, door: { open: D.open, k: D.k, label: doorOut.label }, at: local() }) };
}
