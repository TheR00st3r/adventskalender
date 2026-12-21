// Maßstabsgetreue Karte für Issue #9 aus den echten Spieldaten (Gleis, Skihang, Lift, Hütte) plus Vorschlag (Kessel, kurvige Piste, Ausläufer, Tunnel A).
// Aufruf: node docs/tunnel/karte.mjs karte.svg  (SVG; PNG per Browser-Screenshot)
import { buildPath } from '../../public/js/trainpath.js';
import { writeFileSync } from 'node:fs';

const deg = Math.PI / 180;
const VERTS = [[342.8, 73.6, 45], [275.2, 59.5, 35], [264.9, 90.35, 30], [236.3, 101, 40], [180, 90, 35], [150, 86, 60], [125, 86, 60], [100, 86, 60], [72, 88, 45], [18, 90, 50]];
const path = buildPath(VERTS.map(([a, r, R]) => ({ x: Math.cos(a * deg) * r, z: Math.sin(a * deg) * r, R })));
const L = path.len;
// Skihang (aus skihang.js kopiert)
const XC = 28, ZB = -92, HALF = 11;
const W = (s, w) => ({ x: XC + w, z: ZB - s });
const wc = (s) => -3 + 2.5 * Math.sin(s * 0.085);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LIFT = { wU: 14, wD: 17.2, sB: -6, sT: 147 }, HUT = { s: 157, w: -6 };
// Vorschlag: Piste schwingt nach Westen aus, Lift rückt nach Osten
const wcNew = (s) => -10 + 13 * ss(8, 28, s) * Math.sin((s - 8) * 2 * Math.PI / 70);
const LIFT_NEW = { wU: 30, wD: 33.2 };

// Bildraum: x -130..150, z -330..130  (Norden oben = -z oben)
const X0 = -140, X1 = 215, Z0 = -365, Z1 = 135, K = 3;
const px = (x) => ((x - X0) * K).toFixed(1), pz = (z) => ((z - Z0) * K).toFixed(1);
const P = (p) => `${px(p.x)},${pz(p.z)}`;
const poly = (pts) => pts.map(P).join(' ');
const out = [];
const add = (s) => out.push(s);

// Raster 50 m
for (let x = -100; x <= 150; x += 50) add(`<line x1="${px(x)}" y1="${pz(Z0)}" x2="${px(x)}" y2="${pz(Z1)}" class="grid"/>`);
for (let z = -300; z <= 100; z += 50) add(`<line x1="${px(X0)}" y1="${pz(z)}" x2="${px(X1)}" y2="${pz(z)}" class="grid"/>`);

// Nebelgrenze 115 m um die Dorfmitte
add(`<circle cx="${px(0)}" cy="${pz(0)}" r="${115 * K}" class="fog"/>`);
add(`<text x="${px(-118)}" y="${pz(92)}" class="fogt">Nebel voll ab 115 m</text>`);

// Kessel (Vorschlag): Kammlinie und Ausläufer, als breites Band
const crest = [];
for (let s = 10; s <= 196; s += 4) crest.push(W(s, -62 + 8 * ss(150, 196, s) * 0));
const top = []; for (let a = 180; a >= 0; a -= 10) top.push(W(196 + 18 * Math.sin(a * deg), 62 * Math.cos(a * deg)));
const east = []; for (let s = 196; s >= 10; s -= 4) east.push(W(s, 62));
// Ausläufer: vom Ostkamm (s 10) nach Süden über das Gleis bei Tunnel A
const tunA = (() => { // Mitte der kurzen Geraden zwischen den Ecken 18° und 342,8°
  let best = { d: 1e9, s: 0 }; for (let s = 0; s < L; s += 0.5) { const p = path.at(s); const d = Math.hypot(p.x - 82, p.z - 10); if (d < best.d) best = { d, s }; } return best.s; })();
const ta = path.at(tunA);
const spur = [W(10, 62), { x: 96, z: -70 }, { x: 102, z: -30 }, { x: ta.x + 16, z: ta.z - 4 }, { x: ta.x - 6, z: ta.z + 4 }];
const ridge = [...crest, ...top, ...east, ...spur];
add(`<polyline points="${poly(ridge)}" class="ridge0"/>`);
add(`<polyline points="${poly(ridge)}" class="ridge1"/>`);
add(`<text x="${px(-112)}" y="${pz(-200)}" class="lbl" transform="rotate(-90 ${px(-112)} ${pz(-200)})">Westkamm (neu)</text>`);
add(`<text x="${px(110)}" y="${pz(-230)}" class="lbl" transform="rotate(90 ${px(110)} ${pz(-230)})">Ostkamm (neu)</text>`);
add(`<text x="${px(-20)}" y="${pz(-298)}" class="lbl">Gipfel (neu) statt Abfall hinter der Hütte</text>`);
const spurLen = spur.slice(0, 4).reduce((a, p, i, arr) => i ? a + Math.hypot(p.x - arr[i - 1].x, p.z - arr[i - 1].z) : 0, 0);
add(`<text x="${px(108)}" y="${pz(-50)}" class="lbl">Ausläufer ~${Math.round(spurLen)} m</text>`);

// heutige Skizone (skiMask-Rand bei 0,25) als gestrichelte Linie
{ const pts = []; for (let s = -12; s <= 214; s += 3) { const Wm = 20 + Math.min(30, Math.max(0, s + 12)) * 0.8; pts.push(W(s, Wm + 5)); }
  const back = []; for (let s = 214; s >= -12; s -= 3) { const Wm = 20 + Math.min(30, Math.max(0, s + 12)) * 0.8; back.push(W(s, -Wm - 5)); }
  add(`<polygon points="${poly([...pts, ...back])}" class="mask"/>`); }

// Piste heute
{ const l = [], r = []; for (let s = 0; s <= 142; s += 2) { l.push(W(s, wc(s) - HALF)); r.push(W(s, wc(s) + HALF)); }
  add(`<polygon points="${poly([...l, ...r.reverse()])}" class="pisteOld"/>`); }
// Piste Vorschlag
{ const l = [], r = [], c = []; for (let s = 0; s <= 142; s += 2) { l.push(W(s, wcNew(s) - HALF)); r.push(W(s, wcNew(s) + HALF)); c.push(W(s, wcNew(s))); }
  add(`<polygon points="${poly([...l, ...r.reverse()])}" class="piste"/>`);
  add(`<polyline points="${poly(c)}" class="pisteC"/>`); }
add(`<text x="${px(-38)}" y="${pz(-160)}" class="lblb">Hauptpiste (neu, kurvig)</text>`);
// Lift heute / neu
add(`<line x1="${px(XC + 15.6)}" y1="${pz(ZB - LIFT.sB)}" x2="${px(XC + 15.6)}" y2="${pz(ZB - LIFT.sT)}" class="liftOld"/>`);
add(`<line x1="${px(XC + 31.6)}" y1="${pz(ZB - LIFT.sB)}" x2="${px(XC + 31.6)}" y2="${pz(ZB - LIFT.sT)}" class="lift"/>`);
add(`<text x="${px(XC + 35)}" y="${pz(-170)}" class="lblLift">Lift (nach Osten versetzt)</text>`);
// Hütte
{ const h = W(HUT.s, HUT.w); add(`<rect x="${px(h.x - 7)}" y="${pz(h.z - 6)}" width="${14 * K}" height="${12 * K}" class="hut"/><text x="${px(h.x + 10)}" y="${pz(h.z + 2)}" class="lbl">Hütte</text>`); }

// Gleis
{ const pts = []; for (let s = 0; s <= L; s += 1) pts.push(path.at(s)); add(`<polyline points="${poly(pts)}" class="rail0"/><polyline points="${poly(pts)}" class="rail1"/>`); }
const seg = (s0, s1, cls) => { const pts = []; for (let s = s0; s <= s1; s += 0.5) pts.push(path.at(s)); add(`<polyline points="${poly(pts)}" class="${cls}"/>`); };
seg(411 - 15, 411 + 15, 'tunOld');
seg(tunA - 15, tunA + 15, 'tunNew');
{ const p = path.at(411); add(`<text x="${px(p.x - 30)}" y="${pz(p.z + 20)}" class="lblOld">Tunnel heute (entfällt)</text>`); }
add(`<text x="${px(ta.x + 22)}" y="${pz(ta.z + 2)}" class="lblNew">Tunnel A (gebogen)</text>`);
{ const p = path.at(35); add(`<text x="${px(p.x - 26)}" y="${pz(p.z + 10)}" class="lbl">Bahnhof</text>`); }
{ const p = path.at(179); add(`<text x="${px(p.x - 32)}" y="${pz(p.z)}" class="lbl">Viadukt</text>`); }
{ const r = { x: Math.cos(249 * deg) * 84, z: Math.sin(249 * deg) * 84 }; add(`<circle cx="${px(r.x)}" cy="${pz(r.z)}" r="5" class="dot"/><text x="${px(r.x - 48)}" y="${pz(r.z - 4)}" class="lbl">Rodelhang</text>`); }
add(`<text x="${px(-12)}" y="${pz(8)}" class="big">Dorf</text>`);

// Maßstab
add(`<line x1="${px(-120)}" y1="${pz(120)}" x2="${px(-70)}" y2="${pz(120)}" class="scale"/><text x="${px(-120)}" y="${pz(114)}" class="lbl">50 m</text>`);
add(`<text x="${px(-130)}" y="${pz(-338)}" class="lbl">↑ Norden · maßstabsgetreu, Raster 50 m</text>`);

const Wd = ((X1 - X0) * K).toFixed(0), Hd = ((Z1 - Z0) * K).toFixed(0);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${Hd}" viewBox="0 0 ${Wd} ${Hd}" font-family="Segoe UI, sans-serif">
<style>
.grid{stroke:#d6dcea;stroke-width:1}
.fog{fill:none;stroke:#8a93b5;stroke-width:2;stroke-dasharray:8 6}
.fogt{fill:#6a7398;font-size:15px;font-style:italic}
.ridge0{fill:none;stroke:#c3c9da;stroke-width:${26 * K};stroke-linejoin:round;stroke-linecap:round}
.ridge1{fill:none;stroke:#8f99b8;stroke-width:${9 * K};stroke-linejoin:round;stroke-linecap:round}
.mask{fill:none;stroke:#9aa3bd;stroke-width:1.5;stroke-dasharray:4 4}
.pisteOld{fill:none;stroke:#5a7fc4;stroke-width:1.2;stroke-dasharray:3 4}
.piste{fill:#a9c5ef;stroke:#4f78c0;stroke-width:2}
.pisteC{fill:none;stroke:#ffffff;stroke-width:1.5;stroke-dasharray:6 6}
.liftOld{stroke:#7a4a30;stroke-width:2;stroke-dasharray:5 5;opacity:.6}
.lift{stroke:#7a4a30;stroke-width:3}
.hut{fill:#8b5a35}
.rail0{fill:none;stroke:#333;stroke-width:5}
.rail1{fill:none;stroke:#fff;stroke-width:2}
.tunOld{fill:none;stroke:#d23c3c;stroke-width:10;stroke-linecap:round}
.tunNew{fill:none;stroke:#e07b00;stroke-width:10;stroke-linecap:round}
.dot{fill:#3a6}
.scale{stroke:#222;stroke-width:4}
.lbl{fill:#1c2340;font-size:16px;font-weight:600;paint-order:stroke;stroke:#eef1f8;stroke-width:4}
.lblb{fill:#244c99;font-size:18px;font-weight:700;paint-order:stroke;stroke:#eef1f8;stroke-width:4}
.lblLift{fill:#6b3d22;font-size:15px;font-weight:600;paint-order:stroke;stroke:#eef1f8;stroke-width:4}
.lblOld{fill:#b02a2a;font-size:16px;font-weight:700;paint-order:stroke;stroke:#eef1f8;stroke-width:4}
.lblNew{fill:#b55f00;font-size:17px;font-weight:700;paint-order:stroke;stroke:#eef1f8;stroke-width:4}
.big{fill:#1c2340;font-size:26px;font-weight:700}
</style>
<rect width="100%" height="100%" fill="#eef1f8"/>
<text x="${Wd / 2}" y="34" text-anchor="middle" font-size="26" font-weight="700" fill="#1c2340">Variante C, überarbeitet: Kessel mit Ausläufer zum Gleis</text>
${out.join('\n')}
</svg>`;
writeFileSync(process.argv[2], svg);
// Kennzahlen für das Issue
const c9 = (() => { const a = VERTS[9], b = VERTS[0]; const P1 = [Math.cos(a[0] * deg) * a[1], Math.sin(a[0] * deg) * a[1]], P2 = [Math.cos(b[0] * deg) * b[1], Math.sin(b[0] * deg) * b[1]]; return Math.hypot(P2[0] - P1[0], P2[1] - P1[1]); })();
let maxK = 0; for (let s = tunA - 15; s <= tunA + 15; s += 0.5) maxK = Math.max(maxK, Math.abs(path.at(s).k));
let minLift = 1e9; for (let s = 0; s <= 142; s += 1) minLift = Math.min(minLift, LIFT_NEW.wU - 1.5 - (wcNew(s) + HALF));
let minW = 1e9; for (let s = 0; s <= 142; s += 1) minW = Math.min(minW, wcNew(s) - HALF);
console.log(JSON.stringify({ L: +L.toFixed(1), tunA: +tunA.toFixed(1), taXZ: [+ta.x.toFixed(1), +ta.z.toFixed(1)], segLen: +c9.toFixed(1), minRadiusInTunA: +(1 / maxK).toFixed(1), spurLen: Math.round(spurLen), liftClearance: +minLift.toFixed(1), pisteWestEdge: +minW.toFixed(1), stationDistFromTunA: +(((35 - tunA) % L + L) % L).toFixed(1) }));
