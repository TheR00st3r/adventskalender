// Skihang im Norden, hinter Bahnhof und Häuschen (jenseits der Gleisrunde): eigener Hügel mit präparierter Piste und Flutlicht, Zweier-Sessellift,
// Ski- und Snowboardverleih, lange Abfahrt (~220 m) mit Torlauf und Zeitmessung (10 Tore), große Schanze am linken Pistenrand auf halber Höhe,
// Gipfelplateau mit Platz für die Après-Ski-Hütte (HUT, gebaut in apreski.js), vier Wintersportler (zwei auf Ski, zwei auf dem Snowboard), die anstehen, Lift fahren
// und abfahren. Shift bzw. 💨 (Handy) halten = schneller.
// skiShape() formt das Gelände (world.js: naturalHeight) – rein rechnerisch, auf dem Gleis und um das Dorf bleibt der Boden unverändert.
// createSki() baut alles auf und steuert Fahrt und Lift. Fahrphysik: Hangabtrieb, Kantengriff (Quergeschwindigkeit geht großteils in Fahrt über),
// Schnee- und Luftwiderstand (Hocke = weniger), Bremsen (Pflug bzw. Driften), Anschieben in der Ebene, Abheben an Kanten und Schanze, Hüpfer.
// Lokale Koordinaten: s = Meter hangaufwärts ab der Talkante (z = ZB - s), w = Meter quer (x = XC + w). Talwärts = +z.
// Der Zufallsstrom `rng` der Welt wird hier nie benutzt.
import * as THREE from 'three';
import { winter } from './schneelicht.js';
import { hasModel, instance } from './models.js';
import { nearForest } from './waldlod.js';
import { mergeStatic, drapeOnGrid, tierGeo, tierSnow, softSnow, snowBox } from './geom.js';
import { powder } from './detail.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildVillager } from './characters.js';
import { glacierKeep } from './gletscher.js';
import { createGhost, delta } from './wettkampf.js';
import { goal } from './rekorde.js';

import { XC, ZB, HB, JUMP, JUMP_WAY, makeJumpProfile, jumpShape, JUMP_REACH, createJump } from './skisprung.js';
import { outHalf } from './schanzenanlage.js';
import { createGondel } from './gondel.js';
import { createSpringer } from './springer.js';
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pick = (a) => a[(Math.random() * a.length) | 0];
const W = (s, w) => ({ x: XC + w, z: ZB - s }), LOC = (x, z) => ({ s: ZB - z, w: x - XC });
export const wc = (s) => -6 + 8 * ss(10, 45, s) * Math.sin((s - 8) * 2 * Math.PI / 90);   // Mittellinie der Piste: weite Kurven (Radius ab ~15 m), unten gerade
const HALF = 11;                                            // halbe Pistenbreite
// Höhenprofil hangaufwärts: Neigung (dh/ds) an Stützstellen, dazwischen weich; oben ein Plateau, dahinter der Gipfel
// Lange Abfahrt (Start s 220, Ziel s 3): flacher Auslauf, Mittelteil, steiler Hang unter der Schanze (Landezone), Gipfelplateau s 224–246 mit Après-Ski-Hütte (HUT)
// Obere Verlängerung: ab s 138 liegen UP = 80 m mehr Hang (Mittelstück s 138–224, Neigung ~0,3), Plateau, Hütte, Start und Lift sitzen entsprechend höher (Plateau s 224–246)
const GRADE = [[0, 0], [10, 0.22], [22, 0.3], [40, 0.3], [50, 0.24], [62, 0.42], [80, 0.5], [94, 0.5], [101, 0.27], [118, 0.3], [132, 0.34], [138, 0.2], [152, 0.3], [180, 0.34], [200, 0.3], [216, 0.2], [224, 0], [246, 0], [256, 0.75], [276, 0.75], [288, 0]];
const P0 = -30, PS = 0.5, PROF = [], PMAX = 316;
{ const grade = (s) => { if (s <= 0) return 0; for (let i = 1; i < GRADE.length; i++) if (s <= GRADE[i][0]) { const [a, ga] = GRADE[i - 1], [b, gb] = GRADE[i], t = (s - a) / (b - a); return ga + (gb - ga) * t * t * (3 - 2 * t); } return GRADE.at(-1)[1]; };
  let h = 0; for (let s = P0; s <= PMAX + 1; s += PS) { PROF.push(h); h += grade(s + PS / 2) * PS; } }
const prof = (s) => { const f = (Math.max(P0, Math.min(PMAX, s)) - P0) / PS, i = Math.floor(f), t = f - i; return PROF[i] + (PROF[i + 1] - PROF[i]) * t; };
const JP = makeJumpProfile(HB + 6);   // Skisprung (skisprung.js): Höhenprofil der Schanzenbahn, hier nur fürs Gelände
// Zwei lange Abfahrten ab der Bergstation östlich vorbei, unter dem Lift hindurch zurück in den Zielauslauf: die Umfahrung außen um den ganzen
// Ostkamm (in weiten Kehren, dadurch flacher) und die Kammabfahrt oben auf dem Grat. Stützpunkte [s, w], s aufsteigend; dazwischen weich
const spline = (pts) => {
  const slope = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  return (s) => {
    const c = Math.max(pts[0][0], Math.min(pts.at(-1)[0], s)); let i = 0; while (i < pts.length - 2 && pts[i + 1][0] < c) i++;
    const [s0, w0] = pts[i], [s1, w1] = pts[i + 1], h = s1 - s0, t = (c - s0) / h, t2 = t * t, t3 = t2 * t;
    return w0 * (2 * t3 - 3 * t2 + 1) + w1 * (3 * t2 - 2 * t3) + h * (slope(i) * (t3 - 2 * t2 + t) + slope(i + 1) * (t3 - t2));
  };
};
const ROUTE = [[-14.5, 20], [-13, 30], [-10.5, 40], [-6.5, 50], [0, 60], [14, 70], [28, 81], [42, 95], [56, 103], [72, 107], [90, 108], [106, 106], [120, 101], [140, 103], [160, 105], [180, 103], [196, 98], [212, 86], [221, 66], [229, 44]];
const RIDGE = [[14, -5], [24, 16], [34, 38], [46, 54], [60, 61], [76, 58], [92, 62], [108, 59], [122, 60], [140, 61], [160, 60], [180, 62], [200, 59], [214, 56], [222, 50], [229, 44]];
export const wr = spline(ROUTE), wk = spline(RIDGE);
// Punkte entlang einer Abfahrt im gleichmäßigen Abstand, mit Quernormale (ns, nw): unten läuft die Umfahrung quer zum Hang, "w ± Breite" gäbe dort keinen Streifen
const along = (f, s0, s1, step = 1) => { const out = []; for (let s = s0; ; ) { const k = (f(s + 0.05) - f(s - 0.05)) / 0.1, len = Math.hypot(1, k); out.push({ s, w: f(s), ns: -k / len, nw: 1 / len }); if (s >= s1) return out; s = Math.min(s1, s + step / len); } };
const UMF_END = 29;   // Ziel der Umfahrung: direkt vor dem Lift-Einstieg, Querlinie w = UMF_END
// Umfahrung als Trasse mit gleichmäßigem Gefälle (oben und unten sanft, keine Kuppen oder Gräben); daneben läuft die Böschung ins Gelände aus.
// height = Gelände ohne die Trasse; zurück kommt (x, z, h) -> neue Höhe
export function umfGrade(height) {
  const pts = along(wr, ROUTE[0][0], ROUTE.at(-1)[0]).map((p) => W(p.s, p.w)), L = [0], F = [0];   // von unten nach oben
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  for (let i = 1; i < pts.length; i++) { const l = (L[i] + L[i - 1]) / 2; F.push(F[i - 1] + (L[i] - L[i - 1]) * (0.12 + 0.88 * ss(8, 60, l)) * ss(0, 25, L.at(-1) - l)); }
  const y0 = height(pts[0].x, pts[0].z), y1 = height(pts.at(-1).x, pts.at(-1).z);
  const PAD = 22, X0 = Math.floor(Math.min(...pts.map((p) => p.x))) - PAD, Z0 = Math.floor(Math.min(...pts.map((p) => p.z))) - PAD;
  const NX = Math.ceil(Math.max(...pts.map((p) => p.x))) + PAD - X0 + 1, NZ = Math.ceil(Math.max(...pts.map((p) => p.z))) + PAD - Z0 + 1;
  const D = new Float32Array(NX * NZ).fill(99), Y = new Float32Array(NX * NZ);   // 1-m-Raster: Abstand zur Trasse und ihre Höhe dort
  for (let n = 1; n < pts.length; n++) { const p = pts[n - 1], q = pts[n], dx = q.x - p.x, dz = q.z - p.z, l2 = dx * dx + dz * dz || 1, ci = Math.round(p.x - X0), cj = Math.round(p.z - Z0);
    for (let j = cj - PAD; j <= cj + PAD; j++) for (let i = ci - PAD; i <= ci + PAD; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
      const t = Math.max(0, Math.min(1, ((X0 + i - p.x) * dx + (Z0 + j - p.z) * dz) / l2)), d = Math.hypot(X0 + i - p.x - dx * t, Z0 + j - p.z - dz * t), k = j * NX + i;
      if (d < D[k]) { D[k] = d; Y[k] = y0 + (y1 - y0) * (F[n - 1] + (F[n] - F[n - 1]) * t) / F.at(-1); } } }
  return (x, z, h) => {
    const fx = x - X0, fz = z - Z0; if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return h;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = j * NX + i;
    const at = (A) => (A[a] * (1 - tx) + A[a + 1] * tx) * (1 - tz) + (A[a + NX] * (1 - tx) + A[a + NX + 1] * tx) * tz;
    const d = at(D); if (d >= 21) return h;
    const bed = at(Y); return h + (bed - h) * (1 - ss(5, 5 + Math.max(8, Math.min(16, 1.8 * Math.abs(bed - h))), d));
  };
}

const MID = 90;   // an dieser Höhe zeigt sich, welche der beiden man fährt
// Funpark westlich der Piste: Streifen w ±half um die Mitte; dafür rückt dort der Westkamm nach außen
const PARK = { s0: 30, s1: 138, w: -37, half: 8 };
export const pw = (s) => PARK.w + 20 * (1 - ss(0, 34, s));   // Mittellinie samt Auslauf: unten schwenkt er zur Piste hinüber
const parkK = (s) => ss(30, 46, s) * (1 - ss(132, 148, s));
// Gewicht des Geländes (0 = natürlicher Boden): unten schmal (Gleis und Rodelhang bleiben unberührt), nach oben so breit, dass beide Kämme darauf stehen; je höher, desto breiter läuft die Außenflanke aus
export function skiMask(x, z) {
  const w = x - XC, s = ZB - z; if (s < -20 || s > 300 || w < -110 || w > 136) return 0;
  const along = ss(-20, -12, s) * (1 - ss(280, 298, s)); if (along <= 0) return 0;
  const Wm = w < 0 ? 20 + Math.min(30, Math.max(0, s + 12)) * 0.8 + 16 * ss(30, 60, s) + 18 * parkK(s) : 20 + 24 * ss(-20, -6, s) + 20 * ss(10, 40, s) + 46 * ss(20, 36, s) * (1 - ss(250, 272, s));
  return along * (1 - ss(Wm, Wm + 8 + 0.35 * Math.max(0, prof(s)), Math.abs(w)));
}
// Kessel: die Piste liegt im Talboden, West- und Ostkamm steigen daneben an (Grat leicht gezackt); der Westkamm beginnt erst weiter oben (Abstand zum Gleis)
export function skiShape(x, z, h) {
  const m = skiMask(x, z), wj = x - XC, sj = ZB - z, jw = sj > JUMP_REACH.s0 && sj < JUMP_REACH.s1 && Math.abs(wj - JUMP.w) < JUMP_REACH.q;   // jw: im Schanzenberg (unabhängig von der Skikessel-Maske, damit der Auslauf unten sauber in den Boden übergeht)
  if (m <= 0 && !jw) return h;
  const w = x - XC, s = ZB - z, rough = 0.2 * Math.sin(s * 0.09 + (w > 0 ? 2 : 0)) + 0.1 * Math.sin(s * 0.23);
  // Westkamm: innen am Funpark vorbei. Ostkamm: oben ein befahrbarer Grat (Kammabfahrt, w 54..66), der nach oben flach ausläuft, sodass es auf ihm
  // durchgehend bergab geht; seine Zacken sitzen nur an den Flanken
  const foot = 30 + 18 * parkK(s);
  const wall = w < 0 ? 15 * ss(foot, foot + 24, -w) * ss(30, 60, s) : 15 * ss(38, 54, w) * (1 - ss(66, 80, w)) * ss(42, 88, s) * (1 - ss(60, 222, s));
  const crest = 1 + rough * (w > 0 ? ss(6, 16, Math.abs(w - 60)) : 1);
  const ramp = ss(217, 225, s) * (1 - ss(226, 234, s)) * (1 - ss(2.5, 6, Math.abs(w - LIFT.wU)));   // Schneerampe am Ausstieg oben
  const H = HB + prof(s) + ramp + wall * crest + 0.45 * ss(12, 24, Math.abs(w - wc(s))) * Math.sin(x * 0.23 + z * 0.11) * Math.sin(z * 0.19 - x * 0.07);   // abseits der Piste leicht gewellt
  const b = h + (H - h) * m;   // Gelände ohne Skisprung
  return jumpShape(s, w, b, JP.yAt);   // Skisprung: Schanzenberg östlich außerhalb
}
// Ausläufer des Ostkamms bis über das Gleis (dort der Bergtunnel, train.js): [x, z, Gipfelhöhe]; quer dazu fällt er auf 0, damit die Portale frei stehen.
// Liegt nicht in naturalHeight, sondern kommt erst mit der Bahn dazu (sonst stiege das Gleis mit).
export const SPUR = [[88, -104, 11.5], [97, -70, 9], [101, -32, 10], [97, -4, 12], [88, 9, 11.5], [78.6, 10.2, 11], [68, 11, 6], [58, 12, 0]];
export function spurShape(x, z, h) {
  if (x < 40 || x > 120 || z < -122 || z > 32) return h;
  let d = 1e9, top = 0;
  for (let i = 1; i < SPUR.length; i++) {
    const [ax, az, ah] = SPUR[i - 1], [bx, bz, bh] = SPUR[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const q = Math.hypot(ax + dx * t - x, az + dz * t - z); if (q < d) { d = q; top = ah + (bh - ah) * t; }
  }
  return h + Math.max(0, top - h) * (1 - ss(5, 17, d));
}

// Lift: Bergfahrt auf wU, Talfahrt auf wD, Seilscheiben bei sB (Tal) und sT (Berg); Einstieg/Ausstieg je Richtung
const LIFT = { wU: 29, wD: 32.2, wC: 30.6, R: 1.6, sB: -6, sT: 227, v: 4.5, n: 30, hang: 3.25 };
LIFT.LUP = LIFT.sT - LIFT.sB; LIFT.ARC = Math.PI * LIFT.R; LIFT.LOOP = 2 * LIFT.LUP + 2 * LIFT.ARC; LIFT.gap = LIFT.LOOP / LIFT.n;
LIFT.sOff = LIFT.sT - 2.5;   // Ausstieg oben (bergauf) bzw. Einstieg oben (talwärts)
const STOPS = { up: { on: -3.5 - LIFT.sB, off: LIFT.sOff - LIFT.sB }, down: { on: LIFT.LUP + LIFT.ARC + (LIFT.sT - LIFT.sOff), off: LIFT.LUP + LIFT.ARC + (LIFT.sT + 3.5) } };
const ZONE = { w0: -62, w1: 116, s0: -34, s1: 268 };   // Skigebiet (unten schmaler, siehe inside)
// Terrasse vor dem Berggasthof auf dem Gipfelplateau (apreski.js; das Haus dahinter baut gasthof.js, Lage GASTHOF): Mitte (s, w), yaw = Drehung um die Hochachse in Weltkoordinaten (0 = Front talwärts, also +z),
// halfW quer (x/w), halfD längs (z/s). Der Platz ist eben (Plateau s 224–246), frei von Bäumen, Felsen, Lift, Masten und Start; vom Liftausstieg (s 224,5, w 27) zu Fuß
// oder auf Ski erreichbar, von der Front fährt man talwärts zur Startlinie (s 220).
const HUT = { s: 232, w: -4, yaw: 0, halfW: 7, halfD: 6 };
// Tore: 13 m auseinander, 5 m breit, Mitte nur 1,2 m links/rechts der Pistenmitte – die Bögen gibt schon die Piste vor
const GATES = [132, 119, 106, 93, 80, 67, 54, 41, 28, 15].map((s, i) => { const side = i % 2 ? 1 : -1, c = wc(s) + side * 1.2; return { n: i + 1, s, side, c, w0: c - 2.5, w1: c + 2.5, red: i % 2 === 0 }; });
const START = { s: 220, half: 8 }, FINISH = { s: 3, half: 9 }, PEN = 2;
const KICK = { s0: 104, len: 5.5, w: wc(101) - 7.5, half: 2.0, h: 1.9, pow: 1.6 };   // Schanze: steigt talwärts von s0 bis zur Kante bei s0 - len, nach vorn steiler (Absprungwinkel)
const GEAR = {
  ski: { name: 'Ski', icon: '⛷️', turn: 2.4, grip: 7.5, drag: 0.0125, hop: 3.0, roll: 0.1 },
  board: { name: 'Snowboard', icon: '🏂', turn: 2.1, grip: 5.6, drag: 0.0135, hop: 3.6, roll: 0.17 },
};
const G = 9.81, MU = 0.045, VMAX = 26;
const BOOST = { acc: 3.0, vtop: 27, drag: 0.35, vmax: 29 };   // Shift bzw. 💨 halten: kräftiger Stockschub, windschnittiger, höheres Höchsttempo
// Funpark: Rails und Boxen (Modelle aus assets/blender/funpark.py, dort dieselben Höhenkurven). a = Meter ab dem oberen Ende talwärts, top = Höhe über dem Schnee.
// catch = so weit neben der Mitte landet man noch drauf, side = so nah kommt man seitlich heran, k/noise = wie schnell und wie unruhig die Balance kippt
const RAMP = 2.6, BOX_K = 0.6 / 8.5;
const ELEM = {
  rail: { name: 'Rail-Grind', len: 12, catch: 0.65, side: 0.35, k: 7, noise: 2.2, pts: 300, top: (a) => (a < 11.4 ? 0.6 : 0.6 - 0.45 * ((a - 11.4) / 0.6) ** 2) },
  box: { name: 'Box-Slide', len: 10, catch: 0.8, side: 0.75, k: 5.5, noise: 1.6, pts: 200, top: (a) => (a < 3 ? 0.95 - BOX_K * a * a / 6 : 0.95 - BOX_K * (a - 1.5)) },
};
const PARKEL = [['box', 104, -33.5], ['rail', 104, -40.5], ['rail', 70, -34.5], ['box', 70, -42]].map(([kind, s0, w]) => ({ kind, s0, w, ...ELEM[kind] }));
// Hindernisse: große Schanze an der Piste, die Schanzen im Funpark und vor jeder Box und jedem Rail eine kleine Auffahrt. Alle steigen talwärts von s0 bis zur Kante bei s0 - len
const OBST = [
  KICK,
  { s0: 118, len: 3.2, w: -37, half: 2.2, h: 0.9, pow: 1.5 },
  { s0: 86, len: 4.5, w: -39, half: 2.2, h: 1.5, pow: 1.6 },
  { s0: 52, len: 6, w: -38, half: 2.6, h: 2.2, pow: 1.7 },
  ...PARKEL.map((e) => ({ s0: e.s0 + RAMP, len: RAMP, w: e.w, half: 0.9, h: e.top(0), pow: 1.3, ramp: e.kind })),
];
const obstAt = (x, z) => {
  const { s, w } = LOC(x, z);
  for (const o of OBST) {
    const a = o.s0 - s; if (a < 0 || a >= o.len || Math.abs(w - o.w) > o.half) continue;
    return { o, h: o.h * Math.pow(a / o.len, o.pow) * ss(0, o.ramp ? 0.3 : 0.5, o.half - Math.abs(w - o.w)) };
  }
  return null;
};
const rampH = (x, z) => obstAt(x, z)?.h || 0;

export function planSki() {
  return {
    XC, ZB, HB, W, LOC, wc, JUMP, JP, wr, wk, pw, ROUTE, PARK, OBST, PARKEL, HALF, LIFT, STOPS, ZONE, GATES, START, FINISH, KICK, HUT, rampH,
    // Blickrichtung (hd, wie R.hd: Fahrt ist -sin/-cos) von (ax, az) nach (bx, bz)
    yawTo: (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az)),
    inside: (x, z) => { const { s, w } = LOC(x, z); return w >= (s < 10 ? -30 : ZONE.w0) && w <= (s < 10 ? 90 : ZONE.w1) && s >= ZONE.s0 && s <= ZONE.s1; },
  };
}

// ---------- Hilfen für zusammengebackene Teile (Vertexfarben, ein Zeichenaufruf) ----------
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const bas = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
function bake(parts) {
  const list = parts.map(([g, c]) => {
    g = g.index ? g.toNonIndexed() : g; const sh = g.attributes.color?.array; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = sh ? sh[i * 3] : 1; a[i * 3] = col.r * k; a[i * 3 + 1] = col.g * k; a[i * 3 + 2] = col.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  });
  return mergeGeometries(list, false);
}
const BX = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))); return g.translate(x, y, z); };
const CY = (r0, r1, h, x, y, z, seg = 8) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z);
function cvs(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
function readRec() { try { const r = JSON.parse(localStorage.getItem('ski') || 'null'); if (r) return { runs: r.runs | 0, best: +r.best || 0, bestBoard: +r.bestBoard || 0, bestRoute: +r.bestRoute || 0, bestRidge: +r.bestRidge || 0 }; } catch { /* egal */ } return { runs: 0, best: 0, bestBoard: 0, bestRoute: 0, bestRidge: 0 }; }

// Brett als gezogenes Profil: Abschnitte (Mitte x, Höhe y der Unterseite, Länge z, halbe Breite hw), Dicke t. Jede Fläche zeigt nach außen (Lambert, einseitig).
function sweep(sec, t, x0 = 0) {
  const P = [], q = (a, b, c, d, out) => { const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)); if (n.dot(out) < 0) [b, d] = [d, b]; P.push(a, b, c, a, c, d); };
  const V = (s, side, top) => new THREE.Vector3(x0 + side * s.hw, s.y + (top ? t : 0), s.z);
  for (let i = 0; i < sec.length - 1; i++) {
    const a = sec[i], b = sec[i + 1], up = new THREE.Vector3(0, 1, 0);
    q(V(a, -1, 1), V(b, -1, 1), V(b, 1, 1), V(a, 1, 1), up); q(V(a, -1, 0), V(a, 1, 0), V(b, 1, 0), V(b, -1, 0), up.clone().negate());
    q(V(a, -1, 0), V(b, -1, 0), V(b, -1, 1), V(a, -1, 1), new THREE.Vector3(-1, 0, 0)); q(V(a, 1, 0), V(a, 1, 1), V(b, 1, 1), V(b, 1, 0), new THREE.Vector3(1, 0, 0));
  }
  for (const [s, o] of [[sec[0], 1], [sec.at(-1), -1]]) q(V(s, -1, 0), V(s, 1, 0), V(s, 1, 1), V(s, -1, 1), new THREE.Vector3(0, 0, o * Math.sign(sec[0].z - sec.at(-1).z || 1)));
  const g = new THREE.BufferGeometry().setFromPoints(P); g.computeVertexNormals(); return g;
}
// Abschnitte eines Brettes von u0 bis u1 (0 = Ende hinten, 1 = Spitze): Länge, Taillierung, aufgebogene Spitze (und beim Board das Ende)
function prof3(kind, u0, u1, n) {
  const out = [], board = kind === 'board', L = board ? 1.52 : 1.66, z0 = board ? 0.76 : 0.8;
  for (let i = 0; i <= n; i++) {
    const u = u0 + (u1 - u0) * i / n, e = Math.min(u, 1 - u);
    let hw, y;
    if (board) { const sc = 0.125 + 0.022 * Math.min(1, ((u - 0.5) / 0.38) ** 2), r = e < 0.075 ? Math.sqrt(Math.max(0, 1 - ((0.075 - e) / 0.075) ** 2)) : 1; hw = sc * (0.25 + 0.75 * r); y = 0.012 + (e < 0.13 ? 0.075 * ((0.13 - e) / 0.13) ** 2 : 0); }
    else {
      hw = u < 0.5 ? 0.04 + 0.011 * ((0.5 - u) / 0.5) ** 2 : u < 0.86 ? 0.04 + 0.016 * ((u - 0.5) / 0.36) ** 2 : 0.056 - 0.032 * ((u - 0.86) / 0.14) ** 2;   // Taillierung: Schaufel breit, Mitte schmal, Ende etwas schmaler
      if (u < 0.035) hw *= 0.72 + 0.28 * u / 0.035;
      y = 0.008 + (u > 0.8 ? 0.15 * ((u - 0.8) / 0.2) ** 2 : 0) + (u < 0.06 ? 0.022 * ((0.06 - u) / 0.06) ** 2 : 0);
    }
    out.push({ z: z0 - u * L, y, hw });
  }
  return out;
}
// Teile (Geometrie, Farbe) für Ski-Paar bzw. Snowboard, Spitze nach -z, Ursprung unter den Bindungen. o: { boots: Farbe der Schuhe, single: nur ein Ski, look: 0..2 Muster, bind: Bindungsfarbe, small: kleine Bindung (für den Wichtel von hinten) }
function gearParts(kind, c1, c2, o = {}) {
  const parts = [], look = o.look ?? 0, bind = o.bind ?? 0x30343f, white = 0xf4f6fb, dark = 0x20232c;
  if (kind === 'board') {
    const T = 0.022, bands = look === 1 ? [[0, 0.14, c2], [0.14, 0.4, c1], [0.4, 0.46, white], [0.46, 0.54, c2], [0.54, 0.6, white], [0.6, 0.86, c1], [0.86, 1, c2]]
      : look === 2 ? [[0, 0.2, c1], [0.2, 0.33, c2], [0.33, 0.67, c1], [0.67, 0.8, c2], [0.8, 1, c1]] : [[0, 0.12, c2], [0.12, 0.7, c1], [0.7, 0.74, white], [0.74, 0.88, c1], [0.88, 1, c2]];
    for (const [a, b, c] of bands) parts.push([sweep(prof3('board', a, b, Math.max(2, Math.round((b - a) * 40))), T), c]);
    parts.push([sweep(prof3('board', 0, 1, 40).map((s) => ({ ...s, y: s.y - 0.005, hw: s.hw + 0.003 })), 0.006), dark]);   // Belag und Kante
    for (const z of [-0.24, 0.24]) {   // Bindung: Platte, Highback, zwei Riemen (quer zum Brett, Fersenseite +x)
      const r = z < 0 ? -0.25 : 0.12, y = 0.036; if (o.small) { parts.push([BX(0.2, 0.014, 0.12, 0, y + 0.007, z, 0, r), bind], [BX(0.02, 0.1, 0.12, 0.105, y + 0.06, z, 0, r, -0.18), bind]); continue; }   // Fußspitzen leicht nach außen: vorn zur Spitze, hinten zum Heck (Y-Drehung: Spitze zeigt nach -x, Mitte ist 0)
      parts.push([BX(0.24, 0.018, 0.13, 0, y + 0.009, z, 0, r), bind], [BX(0.03, 0.17, 0.15, 0.115, y + 0.1, z, 0, r, -0.18), bind], [BX(0.18, 0.03, 0.035, -0.01, y + 0.08, z - 0.03, 0, r), 0x9aa3b8], [BX(0.12, 0.03, 0.035, -0.06, y + 0.06, z + 0.04, 0, r), 0x9aa3b8]);
      if (o.boots) parts.push([BX(0.27, 0.11, 0.12, 0.0, y + 0.07, z, 0, r), o.boots], [BX(0.12, 0.13, 0.12, 0.05, y + 0.19, z, 0, r), o.boots]);
    }
    return parts;
  }
  const T = 0.019, bands = look === 1 ? [[0, 0.1, c2], [0.1, 0.36, c1], [0.36, 0.62, white], [0.62, 0.8, c1], [0.8, 1, c2]]
    : look === 2 ? [[0, 0.3, c1], [0.3, 0.33, c2], [0.33, 0.66, c1], [0.66, 0.69, c2], [0.69, 1, c1]] : [[0, 0.12, c2], [0.12, 0.3, c1], [0.3, 0.33, white], [0.33, 0.64, c1], [0.64, 0.67, white], [0.67, 0.8, c1], [0.8, 1, c2]];
  for (const x of o.single ? [0] : [-0.13, 0.13]) {
    for (const [a, b, c] of bands) parts.push([sweep(prof3('ski', a, b, Math.max(2, Math.round((b - a) * 44))), T, x), c]);
    parts.push([sweep(prof3('ski', 0, 1, 44).map((s) => ({ ...s, y: s.y - 0.004, hw: s.hw + 0.002 })), 0.005, x), dark]);   // Belag mit Stahlkante
    const y = 0.027;   // Bindung: Platte, Vorderbacken, Fersenautomat, Skistopper (o.nobind: ohne, für die Ego-Ansicht beim Skispringen)
    if (o.small) parts.push([BX(0.066, 0.012, 0.34, x, y + 0.006, 0.01), 0x9aa3b8], [BX(0.06, 0.03, 0.035, x, y + 0.025, -0.2), bind], [BX(0.06, 0.035, 0.04, x, y + 0.028, 0.16), bind]);
    else if (!o.nobind) parts.push([BX(0.062, 0.014, 0.46, x, y + 0.007, 0.03), 0x9aa3b8], [BX(0.07, 0.05, 0.08, x, y + 0.035, -0.17), bind], [BX(0.05, 0.03, 0.05, x, y + 0.045, -0.12), 0xd8dde8],
      [BX(0.075, 0.065, 0.11, x, y + 0.04, 0.2), bind], [BX(0.07, 0.025, 0.05, x, y + 0.08, 0.23), c2], [BX(0.008, 0.012, 0.09, x - 0.042, y + 0.005, 0.15, 0.35), 0x9aa3b8], [BX(0.008, 0.012, 0.09, x + 0.042, y + 0.005, 0.15, 0.35), 0x9aa3b8]);
    if (o.boots) parts.push([BX(0.1, 0.12, 0.3, x, y + 0.08, 0.02), o.boots], [BX(0.11, 0.17, 0.15, x, y + 0.22, 0.07, -0.18), o.boots], [BX(0.112, 0.025, 0.04, x, y + 0.13, -0.05), 0xd8dde8], [BX(0.115, 0.025, 0.04, x, y + 0.24, 0.05), 0xd8dde8]);
  }
  return parts;
}
export const gearGeo = (kind, c1, c2, o) => bake(gearParts(kind, c1, c2, o));
// Leihmaterial: je Ski-Paar bzw. Brett [Belag, Muster, Muster-Art, Bindungsfarbe] – Ständer im Tal und die Hütte oben bauen daraus dieselben Modelle
export const RENTAL = {
  ski: [[0xe5484d, 0xffffff, 0, 0x30343f], [0x2f7de0, 0xffc83d, 1, 0xd8dde8], [0x1d1f26, 0x3fbf7f, 2, 0xe5484d]],
  board: [[0xd96bff, 0x2a2a3a, 1, 0x20232c], [0xff8a3d, 0x1d5a9e, 0, 0xffffff], [0x3fbf7f, 0xffffff, 2, 0x2a3a6e]],
};
// Skistock: Griff mit Schlaufe, Rohr, Teller und Spitze; Ursprung unten an der Spitze, Stock steht entlang +y
export const poleGeo = (c) => bake(poleParts(c));
const poleParts = (c) => [[CY(0.008, 0.008, 1.12, 0, 0.6, 0, 6), 0xb8c0d0], [CY(0.017, 0.015, 0.15, 0, 1.2, 0, 8), c], [CY(0.045, 0.045, 0.01, 0, 0.1, 0, 10), 0x22252e], [CY(0.003, 0.006, 0.05, 0, 0.025, 0, 5), 0x9aa3b8], [BX(0.006, 0.12, 0.03, 0, 1.18, 0.025), c]];

export function createSki(env) {
  const { scene, camera, player, things, playerBlockers, audio, puff, say, heightAt, meshH, glowTex, clearArea, onThing, setPrompt, canStart, onStart, collide, input, trees = [], rocks = [] } = env;
  const plan = planSki(), grp = new THREE.Group(); scene.add(grp);
  const H = (s, w) => { const p = W(s, w); return heightAt(p.x, p.z); };
  const gH = (x, z) => heightAt(x, z) + rampH(x, z);   // Boden für die Fahrt (mit Schanze)
  const rnd = mulberry(7919);
  const way = [];   // Funpark samt Auslauf und beide Abfahrten: [s, w, freier Umkreis]
  for (let s = -8; s <= PARK.s1 + 6; s += 2) way.push([s, pw(s), PARK.half + 2]);
  for (let s = JUMP.s0 - 6; s <= JUMP.sTop + 8; s += 2) way.push([s, JUMP.w, JUMP.half + 12]);   // Schanzenbahn mit Flanken
  for (const [f, from, r] of [[wr, ROUTE[0][0], 8], [wk, RIDGE[0][0], 7]]) for (const p of along(f, from, ROUTE.at(-1)[0] + 4, 2)) way.push([p.s, p.w, r]);
  const free = (s, w, m = 0) => way.some(([ws, ww, r]) => Math.hypot(ws - s, ww - w) < r + m) || glacierKeep(XC + w, ZB - s, m);   // auch der Gletscherpfad mit Bach und Höhle (gletscher.js) bleibt frei
  for (const [s, w, r] of way) for (let d = -r + 2; d <= r - 2; d += 3) { const p = W(s, w + d); clearArea(p.x, p.z, 2.4); }
  // ---- Platz schaffen: Bäume und Felsen der Welt auf Piste, Lift und Talstation weichen (die Flanken bleiben, dort wächst der eigene Wald) ----
  for (let s = -14; s <= 250; s += 3) for (let w = -30; w <= 39; w += 3) { if (s < -2 ? w < -18 || w > 38 : Math.abs(w - wc(s)) > HALF + 9 && (w < LIFT.wU - 4 || w > LIFT.wD + 7)) continue; const p = W(s, w); clearArea(p.x, p.z, 2.4); }

  /** hit(x, z, r): dort soll nichts Gewürfeltes stehen */
  function clearGrown(hit) {
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const c of grown) { if (!c[0] || !hit(c[2], c[3], c[4])) continue; c[0].setMatrixAt(c[1], none); c[0].instanceMatrix.needsUpdate = true; if (c[5]) { const k = playerBlockers.indexOf(c[5]); if (k >= 0) playerBlockers.splice(k, 1); } c[0] = null; }
  }

  // ---- Piste: präparierter Schnee (Rillen der Pistenraupe), deckungsgleich auf dem Boden, weich auslaufende Ränder ----
  {
    const tex = cvs(128, 256, (g, w, h) => {
      g.fillStyle = '#f4f8ff'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(150,170,225,${0.18 + (x % 8 ? 0 : 0.08)})`; g.fillRect(x, 0, 1.4, h); }   // Kordsamt-Rillen der Pistenraupe: längs, die Raupe fährt hoch und runter (u läuft quer, v längs der Piste)
      for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 14, 1.5); }
      const im = g.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / (w - 1); im.data[(y * w + x) * 4 + 3] = Math.min(1, Math.min(u, 1 - u) * 9) * 255 * 0.92; } g.putImageData(im, 0, 0);
    }); tex.wrapT = THREE.RepeatWrapping;
    // Dieselben Mittellinien und Breiten halten die präparierten Flächen
    // in der Schneedecke frei, auch in den Kehren der Umfahrung.
    const strip = (s0, s1, center, half) => {
    const run = env.snowRuns && [];
    if (run) env.snowRuns.push(run);
    const list = Array.isArray(s0) ? s0 : null, K = 14, pos = [], uv = [], idx = [], n = list ? list.length - 1 : s1 - s0;
    if (list) { half = s1; s0 = list[n].s; s1 = list[0].s; }
    for (let i = 0; i <= n; i++) { const s = list ? list[i].s : s1 - i, c = list ? list[i].w : center(s), hw = list ? half : half(s), ns = list ? list[i].ns : 0, nw = list ? list[i].nw : 1;
      if (run) run.push({ ...W(s, c), half: hw });
      for (let k = 0; k <= K; k++) { const o = (k / K * 2 - 1) * hw, p = W(s + o * ns, c + o * nw); pos.push(p.x, 0, p.z); uv.push(k / K, i / 5); } }
    for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + 1, c = a + K + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const dg = drapeOnGrid(g, meshH.axis, meshH, 0.035), P = dg.attributes.position, col = [];
    for (let i = 0; i < P.count; i++) { const s = ZB - P.getZ(i); col.push(1, 1, 1, ss(s0, s0 + 10, s) * ss(0, 4, s1 - s)); }   // auch die Enden laufen weich in den Schnee aus
    dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const m = new THREE.Mesh(dg, lam(0xffffff, { map: tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0x2a3860, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.frustumCulled = false; grp.add(m);
    };
    strip(-9, START.s + 6, wc, (s) => HALF + 0.8 + (s < 0 ? -s * 0.6 : 0));
    strip(-6, PARK.s1, pw, () => PARK.half);
    strip(JUMP.s0 + 1, JUMP.sLip - 1, () => JUMP.w, (s) => outHalf(s, JUMP.half) - 0.4);   // Aufsprunghang und Auslauf der Sprungschanze
    for (const [f, from] of [[wr, ROUTE[0][0]], [wk, RIDGE[0][0]]]) strip(along(f, from, ROUTE.at(-1)[0] + 4).reverse(), 5);   // quer zum Hang gleich breit
  }

  const grown = [];   // [Netz, Nummer, x, z, r, Hindernis] aller gewürfelten Bäume und Felsen: clearGrown() nimmt nachträglich welche weg (Gondel, Laternenweg), ohne dass sich die übrigen verschieben
  const grow = (inst, i, q, r, inside, fels = false) => { const blk = inside && { x: q.x, z: q.z, r }; if (blk) playerBlockers.push(blk); grown.push([inst, i, q.x, q.z, r, blk, fels]); };
  // ---- Wald an den Flanken und hinter dem Gipfel (instanziert: eine Tanne = ein Stück, ein Zeichenaufruf) ----
  {
    const fir = (seg) => { const parts = [[CY(0.13, 0.18, 1.0, 0, 0.5, 0, 6), 0x5a3a22]];
    [[1.25, 1.8, 1.35], [0.92, 1.7, 2.45], [0.58, 1.5, 3.5]].forEach(([r, h, y], i) => { parts.push([tierGeo(r, h, 6, seg).clone().translate(0, y, 0), 0x1d5a40]); parts.push([tierSnow(r, h, 6, i, seg).clone().translate(0, y, 0), 0xf2f6ff]); });
      return bake(parts); };
    const geo = fir(12), fine = fir(24), dot = fir(6), spots = [];
    const near = (x, z, d) => spots.some((q) => Math.hypot(q.x - x, q.z - z) < d) || trees.some((t) => t.r > 0 && Math.hypot(t.x - x, t.z - z) < t.r + 1.4);
    for (let tries = 0; tries < 22000 && spots.length < 1150; tries++) {
      const s = -10 + rnd() * 295, w = -82 + rnd() * 200;
      if (free(s, w, 1.5)) continue;
      if (s < LIFT.sT + 4 && (Math.abs(w - wc(s)) < HALF + 9 || (w > LIFT.wU - 4 && w < LIFT.wD + 7))) continue;   // Piste und Lift
      if (s < -2 && w > -30 && w < 42) continue;                                           // Talstation, Verleih, Zugang
      if (s > START.s - 6 && s < 252 && w > -26 && w < 40) continue;     // Gipfelplateau mit Hütte
      if (!plan.inside(W(s, w).x, W(s, w).z) && rnd() < 0.6) continue;
      const p = W(s, w); if (skiMask(p.x, p.z) < 0.25 && s < 10) continue;                // nicht ins Dorfland hinunter
      if (near(p.x, p.z, 2.6)) continue;
      if (Math.max(Math.abs(meshH(p.x + 1, p.z) - meshH(p.x - 1, p.z)), Math.abs(meshH(p.x, p.z + 1) - meshH(p.x, p.z - 1))) > 1.6) continue;   // Gefälle über 80 %: Felswand (Westkamm), dort stünden Tannen im Nichts
      spots.push({ x: p.x, z: p.z, k: 0.75 + rnd() * 0.75, a: rnd() * 6.28 });
    }
    const inst = new THREE.InstancedMesh(geo, lam(0xffffff, { vertexColors: true }), spots.length), o = new THREE.Object3D();
    spots.forEach((q, i) => { o.position.set(q.x, meshH(q.x, q.z) - 0.12, q.z); o.rotation.set(0, q.a, 0); o.scale.setScalar(q.k); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); grow(inst, i, q, 0.55 * q.k + 0.2, plan.inside(q.x, q.z)); });
    grp.add(nearForest(inst, fine, dot));
    // Tannen auf dem Ausläufer (eigene Instanzen an der Szene: er liegt fern vom Hang, wo die Skigruppe ausgeblendet wird), abseits von Gleis und Portalen
    const sp = [];
    for (let tries = 0; tries < 600 && sp.length < 45; tries++) {
      const i = 1 + (rnd() * (SPUR.length - 1) | 0), [ax, az] = SPUR[i - 1], [bx, bz] = SPUR[i], t = rnd(), x = ax + (bx - ax) * t + (rnd() - 0.5) * 24, z = az + (bz - az) * t + (rnd() - 0.5) * 24;
      if (Math.abs(x - 78.6) < 12 && z > -12 || free(LOC(x, z).s, LOC(x, z).w, 1.5) || sp.some((q) => Math.hypot(q.x - x, q.z - z) < 3)) continue;
      sp.push({ x, z, k: 0.7 + rnd() * 0.6, a: rnd() * 6.28 });
    }
    const si = new THREE.InstancedMesh(geo, inst.material, sp.length);
    sp.forEach((q, i) => { o.position.set(q.x, meshH(q.x, q.z) - 0.12, q.z); o.rotation.set(0, q.a, 0); o.scale.setScalar(q.k); o.updateMatrix(); si.setMatrixAt(i, o.matrix); grow(si, i, q, 0.55 * q.k + 0.2, true); });
    scene.add(nearForest(si, fine, dot));
  }

  // ---- Felsen an den Kämmen (instanziert, Schnee auf den oberen Flächen) ----
  {
    const geo = new THREE.DodecahedronGeometry(1).toNonIndexed(); geo.computeVertexNormals();
    const nr = geo.attributes.normal, col = new Float32Array(nr.count * 3), c = new THREE.Color();
    for (let i = 0; i < nr.count; i++) { c.set(nr.getY(i) > 0.4 ? 0xe8eefc : 0x565d6e); col.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const spots = [];
    for (let tries = 0; tries < 2000 && spots.length < 110; tries++) {
      const s = 25 + rnd() * 260, w = rnd() < 0.5 ? -(38 + rnd() * 40) : 46 + rnd() * 24, p = W(s, w);
      if (skiMask(p.x, p.z) > 0.5 && !free(s, w, 2) && Math.max(Math.abs(meshH(p.x + 1, p.z) - meshH(p.x - 1, p.z)), Math.abs(meshH(p.x, p.z + 1) - meshH(p.x, p.z - 1))) <= 1.6) spots.push({ x: p.x, z: p.z, k: 0.7 + rnd() * rnd() * 2.6, a: rnd() * 6.28, b: rnd() });
    }
    const inst = new THREE.InstancedMesh(geo, lam(0xffffff, { vertexColors: true, flatShading: true }), spots.length), o = new THREE.Object3D();
    spots.forEach((q, i) => { o.position.set(q.x, meshH(q.x, q.z), q.z); o.rotation.set(q.b * 0.5, q.a, 0); o.scale.set(q.k, q.k * 0.75, q.k * 0.9); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); grow(inst, i, q, q.k * 0.8, plan.inside(q.x, q.z), true); });
    grp.add(inst);
  }

  // ---- Sessellift: Stationen, Stützen, Seil, Sessel ----
  const L = LIFT;
  const YC = [];   // Seilhöhe je Meter s (Index s - sB + 4)
  {
    const raw = []; for (let s = L.sB - 4; s <= L.sT + 4; s++) { const g = Math.max(H(s, L.wU), H(s, L.wD), H(s, L.wC)), c = 3.7 + 3.0 * ss(L.sB + 2, L.sB + 12, s) * (1 - ss(L.sT - 12, L.sT - 2, s)); raw.push({ g, y: g + c }); }
    for (let i = 0; i < raw.length; i++) { let sum = 0, n = 0; for (let k = -3; k <= 3; k++) { const q = raw[i + k]; if (q) { sum += q.y; n++; } } YC.push(Math.max(raw[i].g + 3.62, sum / n)); }
  }
  const yc = (s) => { const f = Math.max(0, Math.min(YC.length - 1.001, s - L.sB + 4)), i = Math.floor(f), t = f - i; return YC[i] + (YC[i + 1] - YC[i]) * t; };
  function chairAt(p, out) {   // Lage des Sessels an Seilstelle p: Klemme (x, y, z), Richtung yaw (lokal +z = Fahrtrichtung), s, w
    p = ((p % L.LOOP) + L.LOOP) % L.LOOP; let s, w, yaw;
    if (p < L.LUP) { s = L.sB + p; w = L.wU; yaw = Math.PI; }
    else if (p < L.LUP + L.ARC) { const a = (p - L.LUP) / L.R; s = L.sT + L.R * Math.sin(a); w = L.wC - L.R * Math.cos(a); yaw = Math.PI - a; }
    else if (p < 2 * L.LUP + L.ARC) { s = L.sT - (p - L.LUP - L.ARC); w = L.wD; yaw = 0; }
    else { const a = (p - 2 * L.LUP - L.ARC) / L.R; s = L.sB - L.R * Math.sin(a); w = L.wC + L.R * Math.cos(a); yaw = -a; }
    const q = W(s, w); out.x = q.x; out.z = q.z; out.y = yc(s); out.s = s; out.w = w; out.yaw = yaw; out.up = p < L.LUP + L.ARC / 2; return out;
  }
  {
    const st = new THREE.Group(); grp.add(st);
    const steel = lam(0x8a93a8, { emissive: 0x12151e }), dark = lam(0x3a4052), wood = lam(0x7a5030), roofM = lam(0xb0302e), snowM = softSnow(lam(0xf4f8ff)), yel = lam(0xffc83d, { emissive: 0x3a2a00 });
    const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); st.add(o); return o; };
    // Seil: beide Stränge und die Bögen um die Scheiben als dünne Röhre
    const rope = []; const q = {}; for (let p = 0; p <= L.LOOP; p += 1) { chairAt(p, q); rope.push(new THREE.Vector3(q.x, q.y + 0.06, q.z)); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope, true), 420, 0.028, 5, true), dark);
    // Stützen: Rohr, Querträger, Rollenbatterien, Schneehaube
    for (let s = 8; s < L.sT - 6; s += 13) {
      const p = W(s, L.wC), g = H(s, L.wC), top = yc(s);
      mesh(CY(0.17, 0.24, top - g + 0.5, 0, 0, 0, 10), steel, p.x, g + (top - g + 0.5) / 2 - 0.3, p.z);
      mesh(BX(L.wD - L.wU + 1.1, 0.16, 0.22, 0, 0, 0), steel, p.x, top + 0.42, p.z);
      for (const w of [L.wU, L.wD]) { const r = W(s, w); mesh(BX(0.16, 0.22, 1.1, 0, 0, 0), dark, r.x, top + 0.2, r.z); mesh(BX(0.05, 0.4, 0.05, 0, 0, 0), steel, r.x, top + 0.42, r.z); }
      mesh(BX(L.wD - L.wU + 1.0, 0.07, 0.3, 0, 0, 0), snowM, p.x, top + 0.54, p.z);
      mesh(BX(0.12, 0.12, 0.12, 0, 0, 0), yel, p.x, top + 0.6, p.z);
    }
    // Stationen (Tal und Berg): Scheibe, Mast, Dach; daneben das Häuschen des Liftwarts
    for (const [s0, dir] of [[L.sB, 1], [L.sT, -1]]) {
      const c = W(s0, L.wC), g = H(s0, L.wC), y = yc(s0);
      const wheel = new THREE.TorusGeometry(L.R, 0.09, 6, 28).rotateX(Math.PI / 2); mesh(wheel, dark, c.x, y + 0.08, c.z);
      mesh(CY(0.3, 0.38, y - g + 0.9, 0, 0, 0, 10), steel, c.x, g + (y - g + 0.9) / 2, c.z);
      const rc = W(s0 - dir * 0.6, L.wC);   // Dach über der Scheibe, etwas nach außen versetzt
      mesh(BX(6.6, 0.25, 5.6, 0, 0, 0), roofM, rc.x, y + 1.35, rc.z); mesh(snowBox(6.8, 0.38, 5.8), snowM, rc.x, y + 1.66, rc.z);
      for (const a of [-3, 3]) for (const b of [-2.2, 2.2]) { const q = W(s0 - dir * 0.6 + b, L.wC + a), gq = H(s0 - dir * 0.6 + b, L.wC + a); mesh(BX(0.22, y + 1.3 - gq, 0.22, 0, 0, 0), steel, q.x, gq + (y + 1.3 - gq) / 2, q.z); playerBlockers.push({ x: q.x, z: q.z, r: 0.3 }); }
      // Häuschen des Liftwarts (rechts der Talfahrt) mit Fenster
      const hp = W(s0 - dir * 0.5, L.wD + 3.2), hg = H(s0 - dir * 0.5, L.wD + 3.2);
      mesh(BX(2.4, 2.3, 2.4, 0, 0, 0), wood, hp.x, hg + 1.15, hp.z); mesh(BX(2.9, 0.2, 2.9, 0, 0, 0), roofM, hp.x, hg + 2.4, hp.z); mesh(snowBox(3.0, 0.32, 3.0), snowM, hp.x, hg + 2.66, hp.z);
      for (let k = 1; k < 7; k++) mesh(BX(2.43, 0.035, 2.43, 0, 0, 0), dark, hp.x, hg + k * 0.33, hp.z);   // Bretterfugen und Eckbalken
      for (const [ex, ez] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) mesh(BX(0.18, 2.3, 0.18, 0, 0, 0), dark, hp.x + ex * 1.18, hg + 1.15, hp.z + ez * 1.18);
      mesh(BX(0.05, 0.8, 1.2, 0, 0, 0), bas(0xffd890), hp.x - 1.22, hg + 1.45, hp.z);
      playerBlockers.push({ x: hp.x, z: hp.z, r: 1.6 }, { x: c.x, z: c.z, r: 0.5 });
    }
    // Einstieg und Ausstieg: gelbe Linie im Schnee, Bergstation mit kleiner Holzrampe
    for (const s of [-3.5, L.sOff]) { const p = W(s, L.wU), g = H(s, L.wU); mesh(BX(1.6, 0.03, 0.18, 0, 0, 0), bas(0xffd23a), p.x, g + 0.03, p.z); }
    { const p = W(-3.5, L.wD), g = H(-3.5, L.wD); mesh(BX(1.6, 0.03, 0.18, 0, 0, 0), bas(0x6ad0ff), p.x, g + 0.03, p.z); }
    mergeStatic(st, true);
  }
  // Sessel: Zweier mit Bügel, alle als Instanzen eines Modells (Ursprung = Klemme am Seil, Sitz 3,25 m darunter, lokal +z = Fahrtrichtung)
  const chairs = [];
  const chairMesh = (() => {
    const y = -L.hang, red = 0xc4262e, dk = 0x2f3442, st = 0x9aa3b8;
    const geo = bake([[BX(0.08, 2.75, 0.08, 0, -1.37, -0.32), st], [BX(0.08, 0.08, 0.5, 0, -0.02, -0.07), st], [BX(1.5, 0.08, 0.08, 0, y + 0.62, -0.32), st],
      [BX(1.4, 0.1, 0.55, 0, y, 0.02), red], [BX(1.4, 0.55, 0.08, 0, y + 0.3, -0.3, -0.12), red], [BX(1.44, 0.05, 0.6, 0, y + 0.07, 0.02), 0xf4f8ff],
      [BX(0.06, 0.42, 0.06, -0.72, y + 0.22, 0.05), dk], [BX(0.06, 0.42, 0.06, 0.72, y + 0.22, 0.05), dk], [BX(1.5, 0.05, 0.05, 0, y + 0.62, 0.32), dk], [BX(0.05, 0.05, 0.66, -0.73, y + 0.62, 0), dk], [BX(0.05, 0.05, 0.66, 0.73, y + 0.62, 0), dk],
      [BX(0.4, 0.04, 0.2, 0, y - 0.33, 0.45), dk], [BX(0.05, 0.35, 0.05, 0, y - 0.16, 0.36), dk]]);
    const m = new THREE.InstancedMesh(geo, lam(0xffffff, { vertexColors: true }), L.n); m.frustumCulled = false; grp.add(m); return m;
  })();
  for (let i = 0; i < L.n; i++) chairs.push({ i, p: i * L.gap, seat: [null, null], pos: {}, m: new THREE.Matrix4(), swing: 0 });
  const _o = new THREE.Object3D(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
  function poseChair(c, dt) {
    chairAt(c.p, c.pos); const station = c.pos.s < L.sB + 3 || c.pos.s > L.sT - 3;
    c.swing += ((station ? 0 : Math.sin(c.p * 0.7 + c.i) * 0.04) - c.swing) * Math.min(1, dt * 2);
    _o.position.set(c.pos.x, c.pos.y, c.pos.z); _o.rotation.set(c.swing, c.pos.yaw, 0, 'YXZ'); _o.updateMatrix(); c.m.copy(_o.matrix); chairMesh.setMatrixAt(c.i, c.m);
  }
  const seatPos = (c, k, lx, ly, lz, out) => out.set((k ? 0.38 : -0.38) + lx, -L.hang + ly, lz).applyMatrix4(c.m);

  // ---- Verleih: Holzhütte mit Ständer für Ski und Snowboards ----
  const shop = { s: -7, w: 8 };
  const rack = {};
  {
    const g = new THREE.Group(), p = W(shop.s, shop.w), y = H(shop.s, shop.w); g.position.set(p.x, y, p.z); g.rotation.y = Math.PI / 2; grp.add(g);   // Front (+z lokal) zeigt nach Osten zum Lift
    const wood = lam(0x8a5a32), dark = lam(0x5a3a22), roofM = lam(0x9a2a2a), snowM = softSnow(lam(0xf4f8ff)), win = bas(0xffd890);
    const add = (geo, m, x, yy, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, z); o.rotation.y = ry; g.add(o); return o; };
    add(new THREE.BoxGeometry(4.2, 2.6, 3.0), wood, 0, 1.3, -0.4);
    for (let k = 1; k < 8; k++) add(new THREE.BoxGeometry(4.215, 0.035, 3.015), dark, 0, k * 0.33, -0.4);   // Bretterfugen und Eckbalken
    for (const ex of [-2.08, 2.08]) for (const ez of [-1.88, 1.08]) add(new THREE.CylinderGeometry(0.12, 0.13, 2.6, 10), dark, ex, 1.3, ez);
    for (const s of [-1, 1]) { const r = add(new THREE.BoxGeometry(4.8, 0.16, 2.1), roofM, 0, 3.05, -0.4 + s * 0.85); r.rotation.x = s * 0.55; const c = add(snowBox(4.9, 0.1, 2.1), snowM, 0, 3.15, -0.4 + s * 0.9); c.rotation.x = s * 0.55; }
    add(new THREE.BoxGeometry(1.7, 0.9, 0.06), win, -0.9, 1.5, 1.13); add(new THREE.BoxGeometry(2.0, 0.1, 0.45), dark, -0.9, 1.0, 1.3);   // Ausgabefenster mit Theke
    add(new THREE.BoxGeometry(0.9, 1.9, 0.06), dark, 1.3, 0.95, 1.13);
    // Ständer aus Holz: drei Pfosten mit Kappen, Handlauf mit Schneehaube, Fußlatte mit Kerben, Schrägstreben; Schildchen „SKI“ und „BOARDS“
    const light = lam(0xa8723e);
    for (const x of [-2.6, -0.2, 2.6]) { add(new THREE.BoxGeometry(0.13, 1.42, 0.13), dark, x, 0.71, 2.22); add(new THREE.CylinderGeometry(0.0, 0.11, 0.12, 4), dark, x, 1.48, 2.22, Math.PI / 4); add(snowBox(0.15, 0.05, 0.15), snowM, x, 1.43, 2.22); }
    add(new THREE.BoxGeometry(5.5, 0.1, 0.09), light, 0, 1.22, 2.24); add(snowBox(5.5, 0.05, 0.13), snowM, 0, 1.3, 2.24);
    add(new THREE.BoxGeometry(5.5, 0.09, 0.08), light, 0, 0.3, 2.24);
    for (let i = 0; i < 18; i++) add(new THREE.BoxGeometry(0.03, 0.05, 0.02), dark, -2.45 + i * 0.29, 0.33, 2.29);   // Kerben
    for (const [x, s] of [[-2.6, 1], [2.6, -1]]) { const b = add(new THREE.BoxGeometry(0.07, 1.1, 0.07), dark, x + s * 0.32, 0.6, 2.05); b.rotation.z = s * 0.55; }
    const tag = (t, col) => cvs(256, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffe9b0'; c.lineWidth = 4; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#fff'; c.font = 'bold 36px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 2); });
    for (const [x, t, col] of [[-2.6, '⛷️ SKI', '#9a2a2a'], [2.6, '🏂 BOARDS', '#1d4f8e']]) { add(new THREE.BoxGeometry(0.04, 0.3, 0.04), dark, x, 1.66, 2.22); add(new THREE.BoxGeometry(0.84, 0.24, 0.04), dark, x, 1.86, 2.22); add(new THREE.PlaneGeometry(0.8, 0.2), bas(0xffffff, { map: tag(t, col) }), x, 1.86, 2.245); }
    // Leihski, Bretter und Stöcke: alles zusammen ein Modell mit Vertexfarben (eigener Zeichenaufruf, nicht in mergeStatic, das die Farben glätten würde)
    const rk = [], put3 = (parts, m) => { for (const [geo, c] of parts) rk.push([geo.clone().applyMatrix4(m), c]); };
    const stand = (x, z, len, lean, roll = 0) => new THREE.Matrix4().makeTranslation(x, len, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2 - lean, 0, roll, 'XYZ')));
    RENTAL.ski.forEach(([c1, c2, look, bind], i) => {   // drei Paar Ski, Belag an Belag
      for (const s of [-1, 1]) put3(gearParts('ski', c1, c2, { single: true, look, bind }), stand(-2.25 + i * 0.6 + s * 0.065, 2.37, 0.82, 0.12, s * 0.02));
    });
    RENTAL.board.forEach(([c1, c2, look, bind], i) => put3(gearParts('board', c1, c2, { look, bind }), stand(0.55 + i * 0.62, 2.42, 0.78, 0.13)));
    { const bx = -3.05, bz = 2.55;   // Stöcke im Holzfass
      rk.push([CY(0.23, 0.2, 0.62, bx, 0.31, bz, 12), 0x8a5a32], [CY(0.235, 0.235, 0.04, bx, 0.12, bz, 12), 0x3a3f4e], [CY(0.235, 0.235, 0.04, bx, 0.5, bz, 12), 0x3a3f4e], [CY(0.2, 0.2, 0.02, bx, 0.6, bz, 12), 0xf4f8ff]);
      [0xe5484d, 0x2f7de0, 0xffc83d, 0x3fbf7f, 0x20232c, 0xd96bff].forEach((c, i) => { const a = i / 6 * 6.283; put3(poleParts(c), new THREE.Matrix4().makeTranslation(bx + Math.cos(a) * 0.09, 0.05, bz + Math.sin(a) * 0.09).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(a) * 0.09, 0, -Math.cos(a) * 0.09)))); });
    }
    const rackMesh = new THREE.Mesh(bake(rk), lam(0xffffff, { vertexColors: true })); rackMesh.userData.dyn = true; g.add(rackMesh);
    const sign = cvs(512, 128, (c, w, h) => { c.fillStyle = '#3a2414'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd25a'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#ffeec2'; c.font = 'bold 52px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⛷️ VERLEIH 🏂', w / 2, h / 2 + 3); });
    add(new THREE.PlaneGeometry(2.6, 0.65), bas(0xffffff, { map: sign }), 0, 2.35, 1.12);
    mergeStatic(g, true); g.updateMatrixWorld(true);
    const at = (lx, lz) => new THREE.Vector3(lx, 0, lz).applyMatrix4(g.matrixWorld);
    rack.ski = at(-1.65, 2.4); rack.board = at(1.17, 2.4); rack.front = at(0, 4.2); rack.c = at(0, 2.3);
    for (const [lx, lz, r] of [[-1.2, -0.4, 1.6], [1.2, -0.4, 1.6], [-0.2, 2.25, 0.3], [-2.6, 2.25, 0.2], [2.6, 2.25, 0.2], [-1.65, 2.3, 0.3], [1.17, 2.3, 0.3], [-3.05, 2.55, 0.3]]) { const q = at(lx, lz); playerBlockers.push({ x: q.x, z: q.z, r }); }
  }

  // ---- Tore, Schanzen, Wegweiser ----
  {
    const g3 = new THREE.Group(); grp.add(g3);
    const atlas = cvs(1024, 256, (g, w, h) => { for (let k = 0; k < 16; k++) { const x = (k % 8) * 128, y = Math.floor(k / 8) * 128, red = k % 2 === 0; g.fillStyle = red ? '#d62d2d' : '#2a62d6'; g.fillRect(x, y, 128, 128); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x, y, 128, 8); g.fillRect(x, y + 120, 128, 8); g.fillStyle = '#fff'; g.font = 'bold 84px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k + 1), x + 64, y + 68); } });
    const flagM = bas(0xffffff, { map: atlas });   // je Seite ein eigenes Fähnchen, damit die Zahl von oben und unten richtig herum steht
    for (const gt of GATES) {
      const cell = (gt.n - 1) % 16, u0 = (cell % 8) / 8, v0 = 1 - (Math.floor(cell / 8) + 1) / 2;
      for (const w of [gt.w0, gt.w1]) {
        const p = W(gt.s, w), y = H(gt.s, w), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.9, 6), lam(gt.red ? 0xd62d2d : 0x2a62d6, { emissive: 0x201020 })); pole.position.set(p.x, y + 0.93, p.z); g3.add(pole);
        const fg = new THREE.PlaneGeometry(0.75, 0.5), uvs = fg.attributes.uv; for (let q = 0; q < uvs.count; q++) uvs.setXY(q, u0 + uvs.getX(q) / 8, v0 + uvs.getY(q) / 2);
        const toC = Math.sign(gt.c - w); for (const f of [1, -1]) { const flag = new THREE.Mesh(fg, flagM); flag.position.set(p.x + toC * 0.4, y + 1.6, p.z + f * 0.01); flag.rotation.y = f > 0 ? 0 : Math.PI; g3.add(flag); }
      }   // Torstangen sind Kippstangen: kein Hindernis, man fährt sie einfach um
    }
    mergeStatic(g3);
    // Schanzen und Auffahrten: dem Boden folgende Schneekörper
    const humps = [];
    for (const o of OBST) {
      const NA = 12, NB = o.ramp ? 6 : 8, pos = [], cl = [], idx = [], grid = [];
      const top = new THREE.Color(0xf6f9ff), side = new THREE.Color(0xc4d2f0), lip = o.ramp ? new THREE.Color(o.ramp === 'rail' ? 0xff8a2a : 0x1596e0) : null;   // farbige Kante: was kommt dahinter?
      const vert = (x, y, z, c) => { pos.push(x, y, z); cl.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
      for (let a = 0; a <= NA; a++) { const s = o.s0 - Math.min(o.len - 0.001, a / NA * o.len), row = []; for (let b = 0; b <= NB; b++) { const w = o.w + (b / NB * 2 - 1) * o.half * 0.999, p = W(s, w); row.push(vert(p.x, heightAt(p.x, p.z) + rampH(p.x, p.z) + 0.02, p.z, lip && a >= NA - 1 ? lip : b === 0 || b === NB ? side : top)); } grid.push(row); }
      for (let a = 0; a < NA; a++) for (let b = 0; b < NB; b++) idx.push(grid[a][b], grid[a + 1][b], grid[a][b + 1], grid[a][b + 1], grid[a + 1][b], grid[a + 1][b + 1]);
      // Flanken und Stirnseite bis in den Schnee
      for (const line of [grid[NA], grid.map((r) => r[0]), grid.map((r) => r[NB])]) {
        const v = line.map((i) => { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; return [vert(x, y, z, side), vert(x, heightAt(x, z) - 0.3, z, side)]; });
        for (let i = 0; i < v.length - 1; i++) idx.push(v[i][0], v[i][1], v[i + 1][0], v[i + 1][0], v[i][1], v[i + 1][1]);
      }
      const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); kg.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); kg.setIndex(idx); kg.computeVertexNormals();
      humps.push(kg);
    }
    grp.add(new THREE.Mesh(mergeGeometries(humps), lam(0xffffff, { vertexColors: true, side: THREE.DoubleSide, emissive: 0x2a3860 })));   // alle zusammen: ein Zeichenaufruf
    // Rails und Boxen: eben modelliert, hier Punkt für Punkt aufs Gelände gelegt
    {
      const src = hasModel('funpark') ? instance('funpark') : null; src?.updateMatrixWorld(true);
      const parts = [];
      for (const e of PARKEL) {
        const at = W(e.s0, e.w);
        src?.getObjectByName(e.kind)?.traverse((o) => {
          if (!o.isMesh) return;
          const g = o.geometry.clone().applyMatrix4(o.matrixWorld), p = g.attributes.position;
          for (let i = 0; i < p.count; i++) { const x = p.getX(i) + at.x, z = p.getZ(i) + at.z; p.setXYZ(i, x, p.getY(i) + heightAt(x, z), z); }
          g.computeVertexNormals();
          // Materialfarbe in die Vertexfarben rechnen: dann genügt für alle Elemente ein Material (ein Zeichenaufruf)
          const c = o.material.color, v = g.attributes.color, col = new Float32Array(p.count * 3);
          for (let i = 0; i < p.count; i++) col.set([c.r * (v ? v.getX(i) : 1), c.g * (v ? v.getY(i) : 1), c.b * (v ? v.getZ(i) : 1)], i * 3);
          for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
          g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g);
        });
      }
      const all = parts.length && mergeGeometries(parts.every((g) => g.index) ? parts : parts.map((g) => (g.index ? g.toNonIndexed() : g)));
      if (all) grp.add(new THREE.Mesh(all, lam(0xffffff, { vertexColors: true, emissive: 0x1a2244 })));
    }
    // Die Abfahrten sind mit Stangen markiert (Umfahrung orange, Kamm grün); dem Ausstieg gegenüber ein Wegweiser: nach links Torlauf und Funpark, nach rechts die Abfahrten und die Schanzenbahn
    const marks = new THREE.Group(); grp.add(marks);
    const schild = cvs(1024, 480, (c) => { c.font = 'bold 50px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; }), tafel = bas(0xffffff, { map: schild }); let n = 0;   // alle Schildseiten in einer Textur: ein Zeichenaufruf
    { const BW = 1.5, BH = 0.28, p = W(235.5, 25), y = H(235.5, 25), holz = lam(0x5a3f28), post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.6, 0.13), holz); post.position.set(p.x, y + 1.3, p.z); marks.add(post); playerBlockers.push({ x: p.x, z: p.z, r: 0.2 });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.2), powder(lam(0xf4f8ff))); cap.position.set(p.x, y + 2.64, p.z); marks.add(cap);
      // [Ziel, Richtung, Farbe der Spitze (Abfahrten wie ihre Stangen)]
      [['Torlauf', -1, '#a83a3f'], ['Funpark', -1, '#7d5aa0'], ['Umfahrung', 1, '#d9822b'], ['Kammweg', 1, '#3f9a5c'], ['Gondel · Skisprung', 1, '#4f7dab']].forEach(([txt, dir, col], i) => {
        const x = p.x + dir * 0.32, by = y + 2.38 - i * 0.32, kern = new THREE.Mesh(new THREE.BoxGeometry(BW - 0.26, BH - 0.01, 0.17), holz); kern.position.set(x - dir * 0.1, by, p.z); marks.add(kern);
        for (const f of [1, -1]) {   // f = 1: Seite zum Ausstieg; von hinten zeigt der Pfeil andersherum
          const d = dir * f, k = n++, c = schild.image.getContext('2d'), cx = (k % 2) * 512, cy = (k >> 1) * 96, sp = cx + (d > 0 ? 512 : 0);
          c.fillStyle = '#5b4029'; c.fillRect(cx, cy, 512, 96); c.fillStyle = 'rgba(30,18,8,.28)'; for (let q = 0; q < 5; q++) c.fillRect(cx, cy + 10 + q * 18 + (k * 5 + q * 7) % 9, 512, 2);
          c.fillStyle = col; c.fillRect(d > 0 ? sp - 58 : sp, cy, 58, 96); c.fillStyle = '#ecdcb8'; c.fillText(txt, cx + 256 - d * 26, cy + 50, 410);
          const a = d * BW / 2, b0 = d * (BW / 2 - 0.13), sh = new THREE.Shape([[-a, -BH / 2], [b0, -BH / 2], [a, 0], [b0, BH / 2], [-a, BH / 2]].map((q) => new THREE.Vector2(...q)));
          const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv, ps = g.attributes.position; for (let q = 0; q < uv.count; q++) uv.setXY(q, (k % 2 + ps.getX(q) / BW + 0.5) / 2, 1 - ((k >> 1) + 0.5 - ps.getY(q) / BH) / 5);
          const b = new THREE.Mesh(g, tafel); b.position.set(x, by, p.z + f * 0.09); b.rotation.y = f > 0 ? 0 : Math.PI; marks.add(b);
        }
      });
    }
    const poleG = new THREE.CylinderGeometry(0.04, 0.05, 1.5, 5);
    for (const [f, col, half] of [[wr, 0xff8a1a, 5.5], [wk, 0x35c46a, 4.5]]) {
      const m0 = lam(col, { emissive: new THREE.Color(col).multiplyScalar(0.22) });
      for (let s = (f === wr ? ROUTE : RIDGE)[0][0] + 8, run = 0; s < ROUTE.at(-1)[0] - 4; s += 0.5) {
        const k = f(s + 0.25) - f(s - 0.25), len = Math.hypot(0.5, k); run += len; if (run < 7) continue; run = 0;
        for (const side of [-half, half]) { const ds = -side * k / len, dw = side * 0.5 / len, p = W(s + ds, f(s) + dw), m = new THREE.Mesh(poleG, m0); m.position.set(p.x, H(s + ds, f(s) + dw) + 0.7, p.z); marks.add(m); }   // quer zur Spur
      }
    }
    mergeStatic(marks, true);
  }

  // ---- Flutlicht: Masten an beiden Rändern, Lichtschein als Punktwolke (ein Zeichenaufruf) ----
  {
    const mg = new THREE.Group(); grp.add(mg); const glow = [];
    const masts = [];
    for (let s = -2; s <= START.s + 2; s += 16) for (const side of [-19.5, 19.5]) if (!free(s, wc(s) + side, -2)) masts.push([s, wc(s) + side, side]);
    for (let s = 40; s <= 140; s += 20) if (!glacierKeep(XC + PARK.w - PARK.half - 2, ZB - s, 2.5)) masts.push([s, PARK.w - PARK.half - 2, -1]);   // nicht mitten auf den Gletscherpfad
    // Masten der Abfahrten stehen quer zur Spur (Außenseite bzw. links vom Kamm) und nirgends, wo eine Spur vorbeikommt
    for (const [f, side, from, to, step] of [[wr, 1, 40, 220, 20], [wk, -1, 56, 208, 24]]) for (let s = from; s <= to; s += step) {
      const k = f(s + 0.5) - f(s - 0.5), len = Math.hypot(1, k), ms = s - side * k / len * 9, mw = f(s) + side / len * 9;
      if (!free(ms, mw, -0.5)) masts.push([ms, mw, side]);
    }
    for (const s of [12, 46, 80, 114]) for (const side of [-1, 1]) masts.push([s, JUMP.w + side * (s < 40 ? 14.2 : 12.4), side]);   // Sprungschanze
    const pools = [], beams = [];
    const steel = lam(0x6a738f, { emissive: 0x141824 }), house = lam(0x8a93a8, { emissive: 0x20242f }), snow = powder(lam(0xf4f8ff)), glas = bas(0xfff6d8), up = new THREE.Vector3(0, 1, 0);
    const add = (geo, mat, x, y, z, q) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (q) o.quaternion.copy(q); mg.add(o); return o; };
    for (const [s, w, side] of masts) {
      const p = W(s, w), y = H(s, w), ax = -Math.sign(side), top = y + 7.8;   // ax: Richtung zur Piste
      add(CY(0.26, 0.3, 0.5, 0, 0, 0, 8), steel, p.x, y + 0.15, p.z); add(CY(0.1, 0.27, 0.14, 0, 0, 0, 8), snow, p.x, y + 0.47, p.z);
      add(CY(0.07, 0.13, 7.8, 0, 0, 0, 8), steel, p.x, y + 3.9, p.z);
      add(BX(0.1, 0.1, 1.5, 0, 0, 0), steel, p.x, top, p.z); add(BX(0.16, 0.07, 1.56, 0, 0, 0), snow, p.x, top + 0.08, p.z);
      // zwei eckige Strahler auf dem Querträger, schräg nach unten auf die Piste gerichtet: Gehäuse, leuchtende Scheibe, Blende mit Schnee
      const dir = new THREE.Vector3(ax * 0.8, -0.6, 0), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(ax, 0, 0), dir);   // lokal x*ax = Abstrahlrichtung
      for (const dz of [-0.46, 0.46]) {
        const c = new THREE.Vector3(p.x + ax * 0.16, top + 0.2, p.z + dz), at = (x, y) => new THREE.Vector3(ax * x, y, 0).applyQuaternion(q).add(c);
        add(BX(0.24, 0.42, 0.62, 0, 0, 0), house, c.x, c.y, c.z, q);
        const l = at(0.125, 0); add(BX(0.02, 0.32, 0.52, 0, 0, 0), glas, l.x, l.y, l.z, q);
        const v = at(0.16, 0.23); add(BX(0.2, 0.04, 0.66, 0, 0, 0), steel, v.x, v.y, v.z, q);
        const n = at(0.03, 0.255); add(BX(0.34, 0.05, 0.64, 0, 0, 0), snow, n.x, n.y, n.z, q);
        const g = at(0.24, 0); glow.push(g.x, g.y, g.z);
      }
      // Lichtfleck auf dem Schnee (auf die Bodenfläche gelegt) und ein zarter Kegel dorthin
      const cx = p.x + ax * 7, pool = new THREE.PlaneGeometry(13, 14).rotateX(-Math.PI / 2).translate(cx, 0, p.z);
      pools.push(drapeOnGrid(pool, meshH.axis, meshH, 0.015));   // knapp über dem Schnee, sonst schneidet der Lichtkreis sichtbar in Wälle und Sockel
      const from = new THREE.Vector3(p.x + ax * 0.45, top - 0.1, p.z), way = new THREE.Vector3(cx, meshH(cx, p.z), p.z).sub(from), len = way.length();
      const beam = new THREE.CylinderGeometry(0.35, 3.2, len, 24, 1, true).translate(0, -len / 2, 0);
      beam.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.normalize().negate())).translate(from.x, from.y, from.z); beams.push(beam);
      playerBlockers.push({ x: p.x, z: p.z, r: 0.3 });
    }
    mergeStatic(mg);
    const fade = (geos, map, color, opacity) => { const m = new THREE.Mesh(mergeGeometries(geos), bas(color, { map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.renderOrder = 2; grp.add(m); };
    const rund = cvs(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#777'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
        fade(pools, rund, 0xffd99a, 0.26);
    const kegel = new THREE.Mesh(mergeGeometries(beams), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float f, h; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); f = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))) * smoothstep(2.0, 12.0, -p.z); h = uv.y; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float f, h; void main() { gl_FragColor = vec4(1.0, 0.9, 0.72, 0.17 * f * f * h * (0.35 + 0.65 * h)); }' }));   // weiche Ränder, nach unten und direkt vor den Augen ausgeblendet
    kegel.renderOrder = 2; grp.add(kegel);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
    grp.add(new THREE.Points(gg, new THREE.PointsMaterial({ map: glowTex(), color: 0xfff0c8, size: 1.3, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })));
  }

  // ---- Schild am Zugang (zeigt zum Dorf) ----
  {
    const p = W(-14, 2), y = H(-14, 2), g = new THREE.Group(); g.position.set(p.x, y, p.z); grp.add(g);
    const tex = cvs(512, 256, (c, w, h) => { c.fillStyle = '#2a3a6e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 70px Georgia, serif'; c.fillText('Skihang', w / 2, 86); c.font = '40px system-ui, sans-serif'; c.fillText('🚡 Sessellift · ⛷️ 🏂 Verleih', w / 2, 168); });
    for (const x of [-0.9, 0.9]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), lam(0x6a4326)); o.position.set(x, 1.2, 0); g.add(o); }
    for (const f of [1, -1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), bas(0xffffff, { map: tex })); b.position.set(0, 2.0, f * 0.035); b.rotation.y = f > 0 ? 0 : Math.PI; g.add(b); }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.3), powder(lam(0xf4f8ff))); cap.position.y = 2.55; g.add(cap);
    mergeStatic(g, true); playerBlockers.push({ x: p.x - 0.9, z: p.z, r: 0.15 }, { x: p.x + 0.9, z: p.z, r: 0.15 });
  }

  // ---- Wintersportler: zwei auf Ski, zwei auf dem Snowboard ----
  const NPC_DEF = [
    { name: 'Sepp', kind: 'ski', coat: 0xd8343c, hat: 0xffc83d, scarf: 0xffffff, hair: 0x6a4a30, lines: ['Pulverschnee und Flutlicht – besser geht’s nicht!', 'Noch eine Fahrt, dann gibt’s Kaiserschmarrn.', 'Knie locker lassen, dann fährt es sich wie von allein.'] },
    { name: 'Lisi', kind: 'board', coat: 0x2f9e66, hat: 0xe5484d, scarf: 0xffd25a, hair: 0xc9a45a, lines: ['Die Schanze ist heute super!', 'Vorne belasten, hinten locker – so geht Snowboarden.', 'Komm, fahr mit!'] },
    { name: 'Bene', kind: 'board', coat: 0xff8a3d, hat: 0x2a3a6e, scarf: 0x3fbf7f, hair: 0x3a2a20, lines: ['Yeah! Hast du meinen Sprung gesehen?', 'Mit dem Brett springt es sich höher.', 'Einmal noch, ganz bestimmt …'] },
    { name: 'Gitti', kind: 'ski', coat: 0x7a4ad8, hat: 0xffffff, scarf: 0xe5484d, hair: 0x6a4a30, lines: ['Im Sessellift friert man ein bisschen an den Zehen.', 'Durch die Tore fahre ich nur zum Spaß.', 'Grüß dich! Schön, dass du auch da bist.'] },
  ];
  const npcs = [];
  const queue = [];   // Wartende an der Talstation (Reihenfolge)
  for (const [i, d] of NPC_DEF.entries()) {
    const g = buildVillager({ coat: d.coat, hat: d.hat, scarf: d.scarf, hair: d.hair }); grp.add(g);
    const P = g.userData.parts, gm = new THREE.Mesh(gearGeo(d.kind, d.kind === 'ski' ? [0xe5484d, 0x2f7de0, 0xffc83d, 0x7a4ad8][i] : [0, 0x2a62d6, 0xff8a3d][i], [0xffffff, 0xffc83d, 0x1d5a9e, 0xffffff][i], { look: i % 3 }), lam(0xffffff, { vertexColors: true }));
    gm.rotation.y = Math.PI; g.add(gm);   // Figur schaut nach +z, Ski nach -z gebaut
    if (d.kind === 'ski') { const pg = bake(poleParts(d.hat)).translate(0, -1.2, 0).scale(0.8, 0.8, 0.8); for (const a of ['armL', 'armR']) { const pole = new THREE.Group(); pole.position.set(0, -0.4, 0.03); const r = new THREE.Mesh(pg, lam(0xffffff, { vertexColors: true })); pole.add(r); pole.rotation.x = 0.5; P[a].add(pole); } }
    const fig = { g, name: d.name, snowman: false, quotes: d.lines, state: 'idle', hop: 0, wave: 0, idle: 0 };
    g.traverse((o) => { o.userData.fig = fig; });
    const n = { ...d, i, g, P, gm, fig, state: 'queue', t: 0, s: 0, w: 0, x: 0, z: 0, y: 0, yaw: 0, roll: 0, v: 0, chair: null, seat: 0, ph: rnd() * 6, amp: d.kind === 'ski' ? 2.4 : 3.0, lam: d.kind === 'ski' ? 30 : 36, air: 0, vy: 0, from: null, blk: { x: 0, z: 0, r: 0.45 }, thing: null };
    n.thing = { x: 1e5, z: 1e5, r: 2.0, w: 0.8, label: (d.kind === 'ski' ? '⛷️ ' : '🏂 ') + d.name + ' grüßen', action: () => { say(fig, pick(d.lines)); audio?.pop?.(); fig.wave = 1.6; env.focus?.(g, 'wave', { dur: 1.8 }); onThing?.('ski-greet', { name: d.name }); } };
    fig.tap = (dist) => { if (dist < 8) n.thing.action(); else say(fig, pick(d.lines)); };
    things.push(n.thing); playerBlockers.push(n.blk); npcs.push(n);
  }

  // ---- Zustand des Spielers ----
  const R = { state: 'off', gear: null, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, vyG: 0, hd: Math.PI, steer: 0, air: false, airT: 0, ax: 0, az: 0, maxAir: 0, eye: 1.45, chair: null, seat: 1, dir: 'up', ps: 0, pw: 0, run: null, top: false, lastYaw: 0, idleLook: 0, snd: 0, spray: 0, hitT: 0, forced: null, auto: null, hops: 0, airs: [], downs: 0, lifts: 0, waitT: 0, boost: 0, boostT: 0, vTop: 0, tricks: 0, lastTrick: null, grind: null };
  const gearMesh = { ski: new THREE.Mesh(gearGeo('ski', 0xe5484d, 0xffffff, { boots: 0x2a3a6e }), lam(0xffffff, { vertexColors: true })), board: new THREE.Mesh(gearGeo('board', 0x2a62d6, 0xffc83d, { look: 1, boots: 0x3a3f4e }), lam(0xffffff, { vertexColors: true })) };
  for (const m of Object.values(gearMesh)) { m.visible = false; m.rotation.order = 'YXZ'; m.frustumCulled = false; m.material.transparent = true; m.renderOrder = 1; scene.add(m); }   // nach der durchscheinenden Pistenschicht zeichnen, sonst deckt sie die Ski von hinten gesehen zu
  // Spuren im Schnee (Ringpuffer): zwei Rillen für Ski, eine breite fürs Brett
  const TN = 360, trkTex = cvs(32, 32, (g, w) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, '#fff'); gr.addColorStop(0.7, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  const trk = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.42), new THREE.MeshBasicMaterial({ color: 0x4b5788, map: trkTex, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), TN * 2);
  trk.count = 0; trk.frustumCulled = false; grp.add(trk); winter?.swap(trk,null); const trkS = { n: 0, lx: 0, lz: 0, o: new THREE.Object3D() }; trkS.o.rotation.order = 'YXZ';

  // ---- Knöpfe und Anzeige ----
  const $ = (id) => document.getElementById(id);
  const hud = $('sk-hud'), elGear = $('sk-gear'), elSpeed = $('sk-speed'), elTime = $('sk-time'), elGates = $('sk-gates'), elStatus = $('sk-status'), btnExit = $('sk-exit'), btnBoost = $('act-boost'), elBal = $('sk-bal'), elNeedle = elBal?.querySelector('i');
  btnExit?.addEventListener('click', () => { if (R.state === 'gear' || R.state === 'queue') stop(); else if (R.state === 'gondel') gondel.escape(); });
  // 💨 (Handy): solange der Finger drauf ist, geht es schneller – wie Shift am Rechner
  let padBoost = false;
  if (btnBoost) {
    const on = (e) => { e.preventDefault(); padBoost = true; btnBoost.classList.add('on'); try { btnBoost.setPointerCapture(e.pointerId); } catch { /* egal */ } };
    const off = () => { padBoost = false; btnBoost.classList.remove('on'); };
    btnBoost.addEventListener('pointerdown', on); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel']) btnBoost.addEventListener(ev, off);
    // Sicherheitsnetz: endet irgendwo eine Berührung und liegt kein Finger mehr auf dem Knopf, ist der Schub aus
    addEventListener('touchend', (e) => { if (padBoost && ![...e.touches].some((t) => t.target === btnBoost || btnBoost.contains(t.target))) off(); }, { capture: true, passive: true });
    addEventListener('pointerup', (e) => { if (padBoost && e.pointerType !== 'mouse') off(); }, { capture: true, passive: true });
    btnBoost.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const shown = {}, put = (el, k, t) => { if (el && shown[k] !== t) el.textContent = shown[k] = t; };
  let statusT = 0; const status = (t, hold = 2.6) => { put(elStatus, 'st', t); statusT = hold; };
  function paint() {
    const on = R.state !== 'off'; document.body.classList.toggle('ski', on); document.body.classList.toggle('ski-lift', R.state === 'lift' || R.state === 'gondel'); if (hud) hud.hidden = !on || R.state === 'jump'; paintBalance(); if (!on) { if (btnBoost) btnBoost.hidden = true; padBoost = false; return; }
    put(elGear, 'g', R.state === 'lift' ? '🚡 Sessellift' : R.state === 'gondel' ? '🚠 Schanzenbahn' : R.gear ? GEAR[R.gear].icon + ' ' + GEAR[R.gear].name : '🚶 zu Fuß');
    const v = Math.hypot(R.vx, R.vz) * 3.6; put(elSpeed, 'v', R.state === 'gear' ? (R.boost > 0.5 ? '💨 ' : '') + Math.round(v) + ' km/h' : ''); if (elSpeed) elSpeed.hidden = R.state !== 'gear';
    if (btnBoost) btnBoost.hidden = R.state !== 'gear';
    if (elTime) { elTime.hidden = !R.run; if (R.run) put(elTime, 't', '⏱ ' + fmt(R.run.t + R.run.pen * PEN)); }
    if (elGates) { elGates.hidden = !R.run; if (R.run) put(elGates, 'gt', R.run.route ? { umf: '⛰️ Umfahrung', kamm: '🏔️ Kammweg' }[R.run.way] || '⛰️ Abfahrt' : '🚩 ' + R.run.ok + '/' + GATES.length); }
    if (btnExit) { const t = R.state === 'gondel' ? (gondel.ansteht ? 'Zurücktreten (X)' : 'Fahrt überspringen (X)') : R.state === 'queue' && !R.gear ? 'Zurücktreten (X)' : 'Abschnallen' + (R.state === 'gear' ? ' (X)' : ''); if (btnExit.title !== t) { btnExit.title = t; btnExit.setAttribute('aria-label', t.replace(/ \(.*/, '')); } }
    if (btnExit) btnExit.hidden = !(R.state === 'gear' || R.state === 'queue' || (R.state === 'gondel' && gondel.canSkip));   // in der Gondel: ✕ = X, auch am Handy
  }

  function paintBalance() {
    const g = R.state === 'gear' ? R.grind : null; if (!elBal) return; elBal.hidden = !g;
    if (g) { elNeedle.style.left = (50 + Math.max(-1, Math.min(1, g.bal)) * 46) + '%'; elBal.classList.toggle('warn', Math.abs(g.bal) > 0.6); }
  }
  // zu Fuß läuft man nicht durch Boxen und Rails (auf Ski regelt das bump(), damit man von der Rampe und aus der Luft draufkommt)
  const elBlk = PARKEL.flatMap((e) => Array.from({ length: Math.floor(e.len / 0.8) }, (_, i) => { const p = W(e.s0 - 0.4 - i * 0.8, e.w), b = { x: p.x, z: p.z, r: e.kind === 'box' ? 0.5 : 0.2, hx: p.x }; playerBlockers.push(b); return b; }));

  // Dinge zu Fuß: Ski oder Snowboard ausleihen, Lift (Tal und Berg)
  const tLift = { x: W(-3.5, L.wU).x, z: W(-3.5, L.wU).z, r: 3.2, w: 1.4, label: '🚡 Sessellift fahren', action: () => queueUp('up') };
  const tDown = { x: W(L.sOff, L.wD).x, z: W(L.sOff, L.wD).z, r: 3.2, w: 1.4, label: '🚡 Mit dem Lift ins Tal', action: () => queueUp('down') };
  const tSki = { x: rack.ski.x, z: rack.ski.z, see: rack.ski, r: 3.4, w: 0.9, label: '⛷️ Ski ausleihen', action: () => equip('ski', tLift) };
  const tBoard = { x: rack.board.x, z: rack.board.z, see: rack.board, r: 3.4, w: 0.9, label: '🏂 Snowboard ausleihen', action: () => equip('board', tLift) };
  things.push(tLift, tDown, tSki, tBoard);
  const aLift = { label: '🚡 Sessellift fahren', action: () => queueUp('up') }, aDown = { label: '🚡 Mit dem Lift ins Tal', action: () => queueUp('down') };
  const aBack = { label: '↩️ Ausrüstung zurückgeben', action: () => stop() }, aOff = { label: '🛑 Abschnallen', action: () => stop() };
  // Nach dem Ziel gleich noch einmal, ohne den Sessellift abzuwarten: 12 s lang per Knopf zurück an den Start
  const aAgain = { label: '🔁 Nochmal ab dem Start', action: () => {
    const route = R.againAt != null, s = (R.againAt ?? START.s) + (route ? 2 : 5), a = W(s, route ? wr(s) : wc(s)), b = W(s - 5, route ? wr(s - 5) : wc(s - 5));
    R.again = 0; place0(s, route ? wr(s) : wc(s), Math.atan2(a.x - b.x, a.z - b.z), 3); audio?.whoosh?.(); status(route ? '🔁 Auf ein Neues – hinaus zu den Stangen!' : '🔁 Auf ein Neues!', 2);
  } };
  const ghost = createGhost(scene, camera);
  let prompt = null; const setP = (t) => { if (t !== prompt) { prompt = t; setPrompt(t); } };

  // ---- Skisprung (skisprung.js): Schanze westlich vom Funpark; der Sprung ist ein eigener Zustand ('jump') mit eigener Kamera und Anzeige ----
  const jump = createJump({ scene, camera, player, grp, audio, puff, say, heightAt, meshH, W, LOC, JP, glowTex, things, playerBlockers, onThing, buildVillager, gearGeo, hooks: { status, leave: (arrived) => { if (arrived || !jump.skip()) leaveJump(); } } });
  const stop3 = (k, label, see, w) => ({ x: jump.anlage.stops[k].x, z: jump.anlage.stops[k].z, see, r: 4.2, w, label, action: () => startJump({ turm: 'turm', tal: 'berg', berg: 'tal' }[k]) });   // see: angeschaut wird die Kabine
  const jStops = [stop3('turm', '🎿 Skispringen: hinauf zum Start', W(172.4, JUMP.w), 2.5), stop3('tal', '🚠 Mit dem Schrägaufzug zur Schanze', W(25, JUMP.w + 18.2), 2.8), stop3('berg', '🚠 Mit dem Schrägaufzug ins Tal', W(156, JUMP.w + 18.2), 2.8)];
  things.push(...jStops);
  function startJump(how) {   // how: 'turm' | 'berg' | 'tal' (Aufzüge), sonst gleich am Startbalken
    if (R.state === 'off' && !canStart()) return;
    if (R.state === 'queue' || R.state === 'lift' || R.state === 'jump' || R.state === 'gondel') return;
    if (R.state === 'off') { onStart?.(); R.x = player.x; R.z = player.z; R.y = gH(R.x, R.z); R.vx = R.vz = R.vy = 0; R.air = false; R.hd = player.yaw; R.steer = 0; R.gear = null; }
    R.keep = R.gear; R.state = 'jump'; R.run = null; R.grind = null; for (const m of Object.values(gearMesh)) m.visible = false;
    prompt = undefined; setP(null); if (how) jump.ride(how); else jump.start(); paint();
  }
  function leaveJump() {   // dort weitergehen, wo man ausgelaufen oder ausgestiegen ist; vor dem Sprung: am Fuß des Turms. Ausrüstung von vorher (oder zu Fuß)
    if (R.state !== 'jump') return;
    const p = jump.exitAt(); jump.stop(); R.x = p.x; R.z = p.z; R.y = gH(p.x, p.z); R.vx = R.vz = R.vy = 0; R.air = false;
    R.hd = p.yaw; R.steer = 0; player.x = p.x; player.z = p.z; player.yaw = R.hd; player.pitch = -0.12; R.lastYaw = R.hd;
    R.gear = R.keep; R.keep = null; R.state = 'gear'; if (R.gear) { gearMesh[R.gear].visible = true; poseGear(0, 0); paint(); } else stop(true);
  }

  // ---- Transfer-Gondel (gondel.js) zwischen Gipfel und Turmfuß: eigener Zustand 'gondel', zu Fuß wie mit Ausrüstung ----
  const gondel = createGondel({ scene, camera, player, audio, glowTex, heightAt, playerBlockers, onThing, hooks: { status, gear: () => R.keep, done: leaveGondel } });
  const LABEL = ['🚠 Zur Skisprungschanze', '🚠 Zum Gipfel'], tGondel = LABEL.map((label, i) => ({ get x() { return gondel.knopf(i).x; }, get z() { return gondel.knopf(i).z; }, get r() { return gondel.knopf(i).r; }, get see() { return gondel.knopf(i).see; }, w: 1, label, action: () => startGondel(i) })), aGondel = LABEL.map((label, i) => ({ label, action: () => startGondel(i) }));
  things.push(...tGondel);
  let springer = null;   // Sprungbetrieb: erst bauen, wenn der Boden an der Schanze fertig ist (world.js, Laternenweg)
  function baueSprungbetrieb() {
    springer = createSpringer({ scene, camera, player, jump, meshH, buildVillager, gearGeo, puff });
    return springer;
  }
  function startGondel(end) {
    if (R.state === 'off' && !canStart()) return;
    if (R.state !== 'off' && R.state !== 'gear') return;
    if (R.state === 'off') { onStart?.(); R.x = player.x; R.z = player.z; R.y = gH(R.x, R.z); R.air = false; R.hd = player.yaw; R.steer = 0; R.gear = null; }
    R.vx = R.vz = R.vy = 0; R.keep = R.gear; R.state = 'gondel'; R.run = null; R.grind = null; for (const m of Object.values(gearMesh)) m.visible = false;
    prompt = undefined; setP(null); gondel.enter(end); paint();
  }
  function leaveGondel(p) {   // ausgestiegen (oder zurückgetreten): dort weitergehen, mit der Ausrüstung von vorher
    if (R.state !== 'gondel') return;
    R.x = p.x; R.z = p.z; R.y = gH(p.x, p.z); R.vx = R.vz = R.vy = 0; R.air = false; R.hd = p.yaw; R.steer = 0; player.x = p.x; player.z = p.z; player.yaw = R.hd; player.pitch = p.quiet ? player.pitch : -0.05; R.lastYaw = R.hd;
    R.gear = R.keep; R.keep = null; R.state = 'gear'; if (R.gear) { player.pitch = -0.25; gearMesh[R.gear].visible = true; R.top = !p.end; poseGear(0, 0); paint(); } else { const pt = player.pitch; stop(true); player.pitch = pt; }
    if (!p.quiet) { audio?.whoosh?.(); if (R.state === 'gear' || p.text) status(p.text ? p.text : p.end ? 'An der Schanze! 🎿 Im Turm bringt dich der gläserne Aufzug zum Start.' : 'Zurück am Gipfel.', 4); }
  }

  // Ständer an der Gipfelhütte (apreski.js meldet sie an): bei wenig Tempo daneben gibt es „in den Ständer stellen“
  const racks = [];
  function addRack(rk) {
    const act = (kind) => ({ label: GEAR[kind].icon + ' ' + GEAR[kind].name + ' in den Ständer stellen', action: () => { stop(); rk.put(kind); } });
    racks.push({ x: rk.x, z: rk.z, ski: act('ski'), board: act('board') });
  }

  // Ausrüstung nehmen: man steht auf den Brettern und schaut zum Punkt look (Lift unten, Piste oben), nicht zum Ständer
  function equip(kind, look = null) {
    if (R.state === 'off' && !canStart()) return;
    if (R.state === 'off') { onStart?.(); R.x = player.x; R.z = player.z; R.y = gH(R.x, R.z); R.vx = R.vz = R.vy = 0; R.air = false; R.hd = player.yaw; R.steer = 0; R.eye = 1.45; }
    if (look) { R.hd = plan.yawTo(R.x, R.z, look.x, look.z); player.yaw = R.hd; }
    R.gear = kind; R.state = 'gear'; R.run = null; R.grind = null; player.pitch = -0.3; R.lastYaw = player.yaw;
    for (const [k, m] of Object.entries(gearMesh)) m.visible = k === kind;
    audio?.pop?.(); prompt = undefined; paint(); onThing?.('ski-gear', { kind });
  }
  function stop(quiet = false) {
    if (R.state === 'off') return;
    if (R.state === 'jump') { const p = jump.exitAt(); jump.stop(); R.gear = R.keep || null; R.keep = null; R.state = 'gear'; R.x = p.x; R.z = p.z; R.y = gH(p.x, p.z); }
    if (R.state === 'gondel') { if (!quiet) return; const p = gondel.drop(); if (p) { R.x = p.x; R.z = p.z; R.y = gH(p.x, p.z); } R.gear = null; R.keep = null; }   // Abbruch von außen: zurück an die Station, von der man kam
    if (R.state === 'lift') { if (!quiet) return; const p = W(-4, L.wU - 3); R.x = p.x; R.z = p.z; }   // vom Sessel springt man nicht ab (nur Abbruch von außen: Übersicht, Türchen)
    if (R.chair) leaveSeat();
    const had = R.gear; R.state = 'off'; R.gear = null; R.run = null; R.grind = null; for (const m of Object.values(gearMesh)) m.visible = false;
    player.x = R.x; player.z = R.z; player.vx = player.vz = 0; player.pitch = -0.05; collide();
    setP(null); paint(); if (!quiet && had) onThing?.('ski-off', { kind: had });
  }
  function leaveSeat() { if (R.chair) { R.chair.seat[R.seat] = null; R.chair = null; } }
  function queueUp(dir) {
    if (R.state === 'off' && !canStart()) return;
    if (R.state === 'off') { onStart?.(); R.x = player.x; R.z = player.z; R.y = gH(R.x, R.z); R.vx = R.vz = R.vy = 0; R.air = false; R.hd = player.yaw; }
    const sp = dir === 'up' ? W(-3.5, L.wU) : W(L.sOff, L.wD);
    R.dir = dir; R.state = 'queue'; R.waitT = 0; R.x = sp.x + (dir === 'up' ? -0.38 : 0.38); R.z = sp.z; R.vx = R.vz = 0; R.y = gH(R.x, R.z); R.run = null; R.grind = null;
    R.hd = dir === 'up' ? 0 : Math.PI; player.yaw = R.hd; player.pitch = 0.05; R.lastYaw = player.yaw; status(dir === 'up' ? 'Bleib auf der gelben Linie – der Sessel kommt von hinten.' : 'Der nächste Sessel nimmt dich mit ins Tal.', 4);
    paint();
  }
  function board(c, k) {   // Spieler setzt sich in Sessel c auf Platz k
    R.state = 'lift'; R.chair = c; R.seat = k; c.seat[k] = 'me'; R.vx = R.vz = R.vy = 0; R.air = false; R.run = null; R.lifts++;
    player.yaw = c.pos.yaw + Math.PI; player.pitch = 0.04; R.lastYaw = player.yaw; R.chairYaw = c.pos.yaw;
    audio?.thud?.(); status(R.dir === 'up' ? '🚡 Hinauf geht’s! Oben steigst du von selbst aus. Umschauen geht.' + (R.lifts >= 2 ? ' X überspringt die Fahrt.' : '') : '🚡 Ab ins Tal. Unten steigst du von selbst aus.' + (R.lifts >= 2 ? ' X überspringt die Fahrt.' : ''), 5);
    paint(); onThing?.('lift-ride', { dir: R.dir, kind: R.gear });
  }
  function unboard() {
    // geradeaus vom Sessel rutschen (oben die Rampe hinunter); zu Fuß tritt man dabei zur Seite
    const top = R.dir === 'up', side = R.gear ? 0 : 1.8, p = top ? W(L.sOff + 0.5, L.wU - side) : W(-3.8, L.wD + side), yaw = top ? 0 : Math.PI;
    leaveSeat(); R.x = p.x; R.z = p.z; R.y = gH(p.x, p.z); R.vy = 0; R.air = false;
    if (R.gear) { R.state = 'gear'; R.hd = yaw; const fx = -Math.sin(yaw), fz = -Math.cos(yaw); const v = top ? 5.5 : 2.2; R.vx = fx * v; R.vz = fz * v; player.yaw = yaw; player.pitch = -0.3; R.top = top; }
    else { R.state = 'off'; player.x = p.x; player.z = p.z; player.yaw = yaw; player.pitch = -0.05; player.vx = player.vz = 0; collide(); setP(null); }
    R.lastYaw = player.yaw; audio?.whoosh?.(); paint();
    if (R.state === 'gear') status(top ? 'Oben! Links geht’s zu Torlauf und Funpark, rechts zur Umfahrung und auf den Kamm.' : 'Unten angekommen.', 4);
  }

  // ---- Fahrt ----
  const _cam = new THREE.Vector3();
  function readInput() {
    if (R.auto) return autoInput();
    if (R.forced) return { f: R.forced.f || 0, s: R.forced.s || 0, lx: 0, ly: 0, boost: R.forced.b || 0 };
    const inp = input(); if (padBoost) inp.boost = 1; if (inp.touch && Math.abs(inp.s) < 0.12) inp.s = 0; return inp;   // Daumen zittert: kleine Ausschläge lenken nicht
  }
  function look(dt, inp) {
    if (inp.lx || inp.ly) { player.yaw -= inp.lx * Math.abs(inp.lx) * 2.6 * dt; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch + inp.ly * Math.abs(inp.ly) * 1.5 * dt)); }
  }
  function drive(dt) {
    const inp = readInput();
    if (R.state === 'jump') { if (jump.riding) look(dt, inp); return jump.drive(dt, inp); }
    if (R.state === 'lift') return rideChair(dt, inp);
    if (R.state === 'gondel') { look(dt, inp); gondel.ride(inp, dt); if (R.state === 'gondel') gondel.view(); setP(null); return; }
    if (R.state === 'queue') {
      look(dt, inp); R.waitT += dt;
      if (Math.abs(inp.f) > 0.5 || Math.abs(inp.s) > 0.5) { if (R.gear) { R.state = 'gear'; paint(); } else { stop(true); return; } }
      else { camera.position.set(R.x, R.y + 1.62, R.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); player.x = R.x; player.z = R.z; setP(null); poseGear(dt, 0); return; }
    }
    // ---- auf Ski oder Brett ----
    const gr = GEAR[R.gear], sub = dt > 0.026 ? 2 : 1, h = dt / sub;
    if (player.yaw !== R.lastYaw) R.idleLook = 0; else R.idleLook += dt;   // Maus bewegt?
    look(dt, inp); if (inp.lx || inp.ly) R.idleLook = 0; if (inp.touch !== undefined) R.touch = inp.touch;
    const brake = inp.touch ? (inp.f < -0.45 && -inp.f > Math.abs(inp.s) ? Math.min(1, -inp.f * 1.2) : 0) : inp.f < -0.2 ? Math.min(1, -inp.f * 1.2) : 0, tuck = inp.f > 0.2 ? Math.min(1, inp.f * 1.2) : 0; R.tuck = tuck; R.brake = brake;
    R.steer += ((R.grind ? 0 : Math.max(-1, Math.min(1, inp.s))) - R.steer) * Math.min(1, dt * 9);
    const wantB = inp.boost && !brake ? 1 : 0; if (wantB && R.boost < 0.05) { R.boostT = 0; audio?.whoosh?.(); } R.boost += (wantB - R.boost) * Math.min(1, dt * 6); R.boostT += dt; R.boostIn = wantB;
    let ev = null;
    for (let k = 0; k < sub; k++) if (R.grind) grind(h, inp); else ev = step(h, gr, brake, tuck, R.boost) || ev;
    tricks(dt, inp); if (!R.air) T.spin *= Math.exp(-6 * dt);   // nach halben Drehungen dreht der Blick sanft zurück
    R.vTop = Math.max(R.vTop, Math.hypot(R.vx, R.vz));
    // Kamera: Blick folgt dem Kurs (Lenken dreht mit, Umschauen bleibt; ohne Umschauen dreht sie sanft zurück), Neigung mit dem Hang, Schräglage in der Kurve
    const sp = Math.hypot(R.vx, R.vz), fx = -Math.sin(R.hd), fz = -Math.cos(R.hd);
    const off = wrapA(player.yaw - R.hd);
    if (!R.air && !R.grind && !R.auto && !R.forced && sp < 2.5 && tuck > 0) R.hd += off * Math.min(1, dt * 5);   // aus dem Stand geht es dorthin, wohin man schaut
    else if (R.touch ? R.idleLook > (inp.s ? 0.12 : 0.45) && (sp > 0.8 || inp.s) : R.idleLook > 1.2 && sp > 3) {   // Handy: nach dem Umschauen schwenkt der Blick zügig in Fahrtrichtung zurück
      player.yaw -= off * Math.min(1, dt * (R.touch ? 4.5 : 1.6)); if (R.touch) player.pitch += (-0.2 - player.pitch) * Math.min(1, dt * 2); }
    const slope = (gH(R.x + fx * 0.8, R.z + fz * 0.8) - gH(R.x - fx * 0.8, R.z - fz * 0.8)) / 1.6;
    R.eye += ((tuck || R.boost > 0.5 ? 1.12 : brake ? 1.42 : 1.36) - R.eye) * Math.min(1, dt * 5);
    const shake = sp > 6 && !R.air ? Math.sin(performance.now() * 0.047) * (0.004 + 0.004 * R.boost) * Math.min(1, sp / 15) : 0;
    _cam.set(R.x, R.y + R.eye + shake, R.z);   // Augen über den Bindungen
    camera.position.copy(_cam); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + Math.atan(slope) * 0.45 + flipAngle(), player.yaw + T.spin, R.grind ? -R.grind.bal * 0.14 : -R.steer * gr.roll * Math.min(1, sp / 6));
    R.lastYaw = player.yaw; player.x = R.x; player.z = R.z; player.y = camera.position.y;
    poseGear(dt, sp); if(trk.visible) tracks(sp);
    // Geräusche und Schneestaub
    R.snd -= dt; if (!R.air && sp > 1.2 && R.snd < 0) { R.snd = 0.13; audio?.carve?.(Math.min(1, sp / 18), brake); }
    R.spray -= dt; if (!R.air && ((brake > 0.3 && sp > 3) || (Math.abs(R.steer) > 0.6 && sp > 9)) && R.spray < 0) { R.spray = 0.07; puff(_v.set(R.x + fx * 0.6, R.y + 0.25, R.z + fz * 0.6), 2); }
    else if (!R.air && R.boost > 0.5 && sp > 4 && R.spray < 0) { R.spray = 0.11; puff(_v.set(R.x - fx * 0.9, R.y + 0.15, R.z - fz * 0.9), 1); }   // 💨 Schneefahne hinter einem
    if (ev?.land && ev.t > 0.25) { audio?.thud?.(); puff(_v.set(R.x, R.y + 0.2, R.z), 10); }
    const tricked = ev?.land ? landTricks(ev.t) : false;
    if (ev?.land && ev.t > 0.6 && !tricked) { R.airs.push({ t: ev.t, dist: ev.dist, impact: ev.impact, s: LOC(R.x, R.z).s }); status('✈️ ' + ev.t.toFixed(1).replace('.', ',') + ' s Flug · ' + Math.round(ev.dist) + ' m weit!' + (ev.hard ? ' Harte Landung – Knie federn!' : ''), 2.4); onThing?.('ski-air', { t: ev.t, dist: ev.dist, kind: R.gear }); }
    afterMove();
    // Knopf: Lift, Rückgabe am Verleih, Abschnallen im Stand
    const d = (q) => Math.hypot(q.x - R.x, q.z - R.z);
    const rk = sp < 3 && !R.run && racks.find((q) => d(q) < 3);
    setP(R.grind ? null : rk ? rk[R.gear] : sp < 5 && jStops.some((t) => d(t) < 4) ? jStops.find((t) => d(t) < 4) : sp < 5 && d(tGondel[0]) < 2.8 ? aGondel[0] : sp < 5 && d(tGondel[1]) < 2.8 ? aGondel[1] : sp < 5 && d(tLift) < 3.2 ? aLift : sp < 5 && d(tDown) < 3.2 ? aDown : sp < 3 && d(rack.c) < 3.6 ? aBack : R.again > 0 && !R.run ? aAgain : sp < 1.6 && !R.run ? aOff : null);
  }
  // Tricks: in der Luft lenken = drehen, „zurück“ = Salto, ⤴️ bzw. Leertaste = Griff. Was beim Absprung schon gedrückt war, zählt erst nach dem Loslassen.
  const SPIN = 6.5, FLIP = 0.8, TAU = Math.PI * 2;
  const T = { spin: 0, flip: 0, grab: false, armS: false, armB: false };
  function tricks(dt, inp) {
    if (!R.air || R.auto) { T.armS = T.armB = false; return; }
    if (Math.abs(R.steer) < 0.15 && !inp.s) T.armS = true; if (inp.f > -0.2) T.armB = true;
    if (T.armS && inp.s) T.spin -= Math.sign(inp.s) * SPIN * dt;
    if (T.flip > 0 || (T.armB && inp.f < -0.5)) T.flip = Math.min(FLIP, T.flip + dt);
  }
  function landTricks(t) {
    const half = Math.round(Math.abs(T.spin) / Math.PI), off = Math.abs(Math.abs(T.spin) - half * Math.PI), names = [];
    const bad = off > 0.7 || (T.flip > 0 && T.flip < FLIP * 0.85);
    if (half) names.push(half * 180 + '°'); if (T.flip > 0) names.push('Salto'); if (T.grab) names.push('Griff');
    const pts = half * 100 + (T.flip > 0 ? 300 : 0) + (T.grab ? 100 : 0) + Math.round(t * 50);
    const done = names.length > 0 || bad;
    T.spin = bad ? 0 : wrapA(T.spin); T.flip = 0; T.grab = false;
    if (!done) return false;
    if (bad) { R.vx *= 0.35; R.vz *= 0.35; audio?.splat?.(); status('💥 Verpatzt! Erst fertig drehen, dann landen.', 2.6); return true; }
    R.tricks++; R.lastTrick = { name: names.join(' + '), pts }; audio?.fanfare?.(false); status('🤸 ' + R.lastTrick.name + ' · ' + pts + ' Punkte', 3); onThing?.('ski-trick', { ...R.lastTrick, kind: R.gear });
    return true;
  }
  const flipAngle = () => { const k = T.flip / FLIP; return TAU * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2); };

  function step(dt, gr, brake, tuck, boost = 0) {
    const e = 0.5, gx = (gH(R.x + e, R.z) - gH(R.x - e, R.z)) / (2 * e), gz = (gH(R.x, R.z + e) - gH(R.x, R.z - e)) / (2 * e);
    let sp = Math.hypot(R.vx, R.vz);
    // Lenken: auch im Stand (Treten), schnell etwas träger
    const turn = gr.turn * (0.6 + 0.4 * Math.min(1, sp / 4)) / (1 + sp / 36) * (R.air ? (R.auto ? 0.45 : 0) : 1) * (brake ? 1.15 : 1);   // in der Luft ändert Lenken nicht den Kurs, sondern dreht (Tricks)
    const dh = -R.steer * turn * dt; R.hd += dh; player.yaw += dh;
    const fx = -Math.sin(R.hd), fz = -Math.cos(R.hd), rx = Math.cos(R.hd), rz = -Math.sin(R.hd);
    if (!R.air) {
      const k = 1 / (1 + gx * gx + gz * gz); R.vx -= G * gx * k * dt; R.vz -= G * gz * k * dt;   // Hangabtrieb
      let vf = R.vx * fx + R.vz * fz, vr = R.vx * rx + R.vz * rz;
      // Kantengriff: Quergeschwindigkeit wird großteils in Fahrt umgelenkt (Carven); beim Bremsen rutschen die Kanten (Pflug/Driften)
      const grip = gr.grip * (1 - 0.72 * brake), nvr = vr * Math.exp(-grip * dt);
      vf = (vf >= 0 ? 1 : -1) * Math.sqrt(vf * vf + (vr * vr - nvr * nvr) * (0.93 - 0.6 * brake)); vr = nvr;   // Schwung bleibt (fast) erhalten, Rutschen kostet
      const v2 = vf * vf + vr * vr, v = Math.sqrt(v2), dec = (gr.drag * (1 - 0.48 * tuck) * (1 - BOOST.drag * boost)) * v2 + MU * G * k + brake * (3.2 + v * 0.45);
      const kk = v > 1e-5 ? Math.max(0, v - dec * dt) / v : 0; vf *= kk; vr *= kk;
      // Anschieben (Schlittschuhschritt): nur langsam und wo es kaum bergab geht; bergauf schafft man weniger Tempo, je steiler, desto weniger (Schwung von vorher bleibt)
      const down = -(gx * fx + gz * fz), pushMax = Math.max(1.4, 3.8 - Math.max(0, -down) * 14); if (tuck > 0 && vf < pushMax && down < 0.12) vf += 2.8 * tuck * dt; R.push = tuck > 0 && vf < pushMax + 0.3 && down < 0.12;
      if (boost > 0 && vf > -0.5 && vf < BOOST.vtop) vf += BOOST.acc * boost * (down < -0.05 ? 0.6 : 1) * dt;   // 💨 Stockschub: in jeder Lage, bergauf etwas weniger
      if (vf < -0.5 && !brake) vf *= Math.exp(-1.2 * dt);   // rückwärts rutscht es nur zögerlich
      R.vx = vf * fx + vr * rx; R.vz = vf * fz + vr * rz;
    } else { R.vx *= Math.exp(-0.02 * dt); R.vz *= Math.exp(-0.02 * dt); }
    const vmax = VMAX + (BOOST.vmax - VMAX) * boost; sp = Math.hypot(R.vx, R.vz); if (sp > vmax) { const k = Math.max(vmax, sp - 4 * dt) / sp; R.vx *= k; R.vz *= k; }   // ohne Schub sanft zurück aufs Höchsttempo
    const ox = R.x, oz = R.z; R.x += R.vx * dt; R.z += R.vz * dt;
    if (catchElem(dt, ox, oz)) return null;
    bump();
    // Zusammenstöße (Bäume, Masten, Hütten, Tore …): Geschwindigkeit in die Wand hinein fällt weg
    { const bx = R.x, bz = R.z; player.x = R.x; player.z = R.z; collide(); R.x = player.x; R.z = player.z; const dx = R.x - bx, dz = R.z - bz, dl = Math.hypot(dx, dz);
      if (dl > 1e-4) { const nx = dx / dl, nz = dz / dl, vn = R.vx * nx + R.vz * nz; if (vn < 0) { R.vx -= nx * vn * 1.25; R.vz -= nz * vn * 1.25; R.hitT -= dt; if (-vn > 3.5 && R.hitT <= 0) { R.hitT = 0.7; audio?.splat?.(); puff(_v.set(R.x, R.y + 0.8, R.z), 12); status('Uff! 🌲 Aufpassen …', 1.6); } } } }
    R.hitT = Math.max(-1, R.hitT - dt);
    // Höhe: am Boden folgt man ihm; fällt er schneller weg, als die Schwerkraft zieht (Kante, Schanze), hebt man ab
    const g1 = gH(R.x, R.z); let ev = null;
    if (R.air) {
      R.vy -= G * dt; R.y += R.vy * dt; R.airT += dt;
      if (R.y <= g1) { ev = { land: true, t: R.airT, dist: Math.hypot(R.x - R.ax, R.z - R.az), impact: (g1 - (R.y - R.vy * dt)) / dt - R.vy }; R.y = g1; R.air = false; R.vyG = (gH(R.x + R.vx * dt, R.z + R.vz * dt) - g1) / dt; if (ev.impact > 8) { R.vx *= 0.85; R.vz *= 0.85; ev.hard = true; } }
    } else {
      const vyG = (g1 - R.y) / dt;
      const AH = 0.3, flies = () => R.y + R.vyG * AH - G * AH * AH / 2 - gH(R.x + R.vx * AH, R.z + R.vz * AH) > 0.3;   // in 0,3 s noch 30 cm Luft unter den Brettern
      if (R.vyG - vyG > G * dt * 1.7 && sp > 4 && R.vyG > -2 && flies()) { R.air = true; R.vy = R.vyG; R.y += R.vy * dt; R.airT = 0; R.ax = ox; R.az = oz; if (R.y <= g1) { R.y = g1; R.air = false; } }   // auf Box und Rail hebt man nicht ab
      else { R.y = g1; R.vyG = vyG; }
    }
    return ev;
  }
  // ---- Grinden und Sliden ----
  const topY = (e, a) => { const p = W(e.s0 - a, e.w); return heightAt(p.x, p.z) + e.top(a); };
  // Draufkommen: talwärts von der Auffahrt über das obere Ende oder aus der Luft von oben
  function catchElem(dt, ox, oz) {
    if (R.vz < 1.5) return false;
    const { s, w } = LOC(R.x, R.z);
    for (const e of PARKEL) {
      const a = e.s0 - s; if (a < 0 || a > e.len - 1 || Math.abs(w - e.w) > e.catch) continue;
      const y = topY(e, a);
      if (R.air) { if (R.vy > 0 || R.y < y - 0.25 || R.y + (R.vy - G * dt) * dt > y) continue; }
      else if (e.s0 - LOC(ox, oz).s >= 0 || R.y < y - 0.35) continue;
      const n = R.tricks; if (R.air && landTricks(R.airT) && R.tricks === n) return false;   // verpatzt gelandet: kein Grind
      const side = Math.random() < 0.5 ? -1 : 1;
      R.grind = { e, a, v: Math.max(3, Math.min(6.5, R.vz)), bal: side * 0.3, bv: 0, t: 0, ph: Math.random() * 6 };
      player.yaw += wrapA(Math.PI - R.hd); R.hd = Math.PI; R.air = false; R.vx = 0; R.y = y; R.vyG = 0; T.spin = 0;
      audio?.thud?.(); status('⚖️ Balance halten: mit links/rechts gegenlenken!', 2.2);
      return true;
    }
    return false;
  }
  // seitlich nicht durch Box und Rail hindurch
  function bump() {
    const { s, w } = LOC(R.x, R.z);
    for (const e of PARKEL) {
      const a = e.s0 - s; if (a < 0.2 || a > e.len || Math.abs(w - e.w) >= e.side || R.y > topY(e, a) - 0.2) continue;
      R.x = W(s, e.w + (w < e.w ? -e.side : e.side)).x; R.vx *= -0.2;
    }
  }
  function grind(dt, inp) {
    const g = R.grind, e = g.e; g.t += dt;
    const slope = (topY(e, Math.min(e.len, g.a + 0.3)) - topY(e, Math.max(0, g.a - 0.3))) / 0.6;
    g.v = Math.max(3, Math.min(6.5, g.v + (-G * slope - 0.4) * dt)); g.a += g.v * dt;
    // Balance wie ein Stab auf dem Finger: je schiefer, desto schneller kippt man, dazu unruhiges Wackeln; links/rechts hält dagegen (bal > 0 = nach rechts)
    const wob = Math.sin(g.t * 2.3 + g.ph) * 0.65 + Math.sin(g.t * 5.3 + g.ph * 2) * 0.35;
    g.bv = (g.bv + (g.bal * e.k + wob * e.noise + Math.max(-1, Math.min(1, inp.s)) * 9) * dt) * Math.exp(-2.2 * dt); g.bal += g.bv * dt;
    const p = W(e.s0 - Math.min(g.a, e.len), e.w); R.x = p.x; R.z = p.z; R.y = topY(e, Math.min(g.a, e.len)); R.vx = 0; R.vz = g.v;
    player.x = R.x; player.z = R.z;
    if (Math.abs(g.bal) >= 1) {   // abgerutscht: neben das Element, Schwung weg (rechts = -w, man fährt nach +z)
      R.grind = null; R.x = W(e.s0 - g.a, e.w - Math.sign(g.bal) * (e.side + 0.25)).x; R.y = gH(R.x, R.z); R.vz = g.v * 0.3;
      audio?.splat?.(); puff(_v.set(R.x, R.y + 0.5, R.z), 12); status('💥 Abgerutscht!', 2);
    } else if (g.a >= e.len) leaveElem(0.6, true);
  }
  // vom Element herunter (am Ende oder mit einem Sprung); Punkte gibt es, wenn man lange genug drauf war
  function leaveElem(vy, done) {
    const g = R.grind; R.grind = null; R.air = true; R.vy = vy; R.airT = 0; R.ax = R.x; R.az = R.z;
    if (!done && g.t < 0.35) return;
    const pts = Math.round(g.e.pts * Math.min(1, g.a / g.e.len)); R.tricks++; R.lastTrick = { name: g.e.name, pts };
    status('🛹 ' + g.e.name + (done ? ' gestanden' : '') + ' · ' + pts + ' Punkte', 2.4); onThing?.('ski-trick', { ...R.lastTrick, kind: R.gear });
  }
  function hop() {
    if (R.state === 'jump') { jump.press(); return true; }
    if (R.state === 'gear' && R.grind) { leaveElem(GEAR[R.gear].hop, false); audio?.whoosh?.(); return true; }
    if (R.state === 'gear' && R.air && !R.auto) { if (!T.grab && R.airT > 0.12) { T.grab = true; audio?.pop?.(); } return true; }
    if (R.state === 'gear' && !R.air) { R.air = true; R.vy = Math.max(0, R.vyG) + GEAR[R.gear].hop; R.airT = 0; R.ax = R.x; R.az = R.z; R.hops++; audio?.whoosh?.(); return true; }
    return R.state !== 'off';
  }
  // Ski/Brett unter den Füßen: Kurs, Hangneigung, Kantenstellung; Ski laufen leicht versetzt (Schritt beim Anschieben)
  function poseGear(dt, sp) {
    const m = gearMesh[R.gear]; if (!m) return;
    if (R.state === 'lift' && R.chair) { seatPos(R.chair, R.seat, 0, -0.6, 0.5, _v); m.position.copy(_v); m.rotation.set(-0.35, R.chair.pos.yaw + Math.PI, 0); return; }
    const fx = -Math.sin(R.hd), fz = -Math.cos(R.hd), slope = (gH(R.x + fx * 0.6, R.z + fz * 0.6) - gH(R.x - fx * 0.6, R.z - fz * 0.6)) / 1.2;
    m.position.set(R.x, R.y + (T.grab && R.air ? 0.35 : 0.01), R.z); if (R.grind) { m.rotation.set(Math.atan(slope) * 0.2, R.hd + (R.gear === 'board' ? Math.PI / 2 : 0), -R.grind.bal * 0.3); return; }   // Brett quer: Boardslide
    m.rotation.set((R.air ? Math.atan(slope) * 0.5 + 0.15 : Math.atan(slope)) + flipAngle(), R.hd + T.spin, R.steer * 0.22 * Math.min(1, sp / 5));
  }
  function tracks(sp) {
    if (R.air || R.grind || sp < 0.5) { trkS.lx = R.x; trkS.lz = R.z; return; }
    let d = Math.hypot(R.x - trkS.lx, R.z - trkS.lz); if (d > 3) { trkS.lx = R.x; trkS.lz = R.z; return; }
    const fx = -Math.sin(R.hd), fz = -Math.cos(R.hd), o = trkS.o; let dirty = false;
    while (d >= 0.4) {
      const k = 0.4 / d; trkS.lx += (R.x - trkS.lx) * k; trkS.lz += (R.z - trkS.lz) * k; d = Math.hypot(R.x - trkS.lx, R.z - trkS.lz);
      const i = trkS.n % TN, board = R.gear === 'board';
      for (const s of [-1, 1]) {
        if (board && s > 0) { trk.setMatrixAt(i * 2 + 1, new THREE.Matrix4().makeScale(0, 0, 0)); continue; }
        const x = trkS.lx + (board ? 0 : -fz * 0.13 * s), z = trkS.lz + (board ? 0 : fx * 0.13 * s);
        o.position.set(x, heightAt(x, z) + 0.04, z); o.rotation.set(-Math.PI / 2, R.hd, 0); o.scale.set(board ? 0.3 : 0.09, 1, 1); o.updateMatrix(); trk.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), o.matrix);
      }
      trkS.n++; dirty = true;
    }
    if (dirty) { trk.count = Math.min(TN, trkS.n) * 2; trk.instanceMatrix.needsUpdate = true; }
  }
  // An Stelle (s, w) setzen, Blick/Kurs hd, Tempo v talwärts entlang hd
  function place0(s, w, hd = Math.PI, v = 0) { const p = W(s, w); R.x = p.x; R.z = p.z; R.y = gH(p.x, p.z); R.hd = hd; R.steer = 0; player.yaw = hd; R.lastYaw = hd; R.vx = -Math.sin(hd) * v; R.vz = -Math.cos(hd) * v; R.vy = 0; R.vyG = (gH(p.x + R.vx * 0.05, p.z + R.vz * 0.05) - R.y) / 0.05; R.air = false; R.grind = null; R.ps = s; R.pw = w; R.run = null; R.top = s > START.s - 3; player.x = p.x; player.z = p.z; }
  // Nach jedem Fahrschritt: Torlauf (Start, Tore, Ziel), Abfahrt vom Gipfel bis ins Tal, Verlassen des Hangs
  function afterMove() {
    const { s, w } = LOC(R.x, R.z), ps = R.ps, pw = R.pw; R.ps = s; R.pw = w;
    const cross = (line) => ps > line && s <= line, wAt = (line) => pw + (w - pw) * (ps - line) / (ps - s || 1);
    if (s > START.s - 3) R.top = true;
    if (R.top && s < 2) { R.top = false; R.downs++; onThing?.('ski-down', { kind: R.gear }); }
    const rs = ROUTE.at(-1)[0] - 2;
    if (cross(rs) && Math.abs(wAt(rs) - wr(rs)) < 6) { R.top = true; R.run = { t: 0, pen: 0, route: true, way: null, gates: [], kind: R.gear }; audio?.raceBeep?.(true); ghost.begin(); status('⏱ Außen herum den orangen Stangen nach, auf den Kamm den grünen!', 4); }
    else if (cross(START.s) && Math.abs(wAt(START.s) - wc(START.s)) < START.half) { R.run = { t: 0, pen: 0, ok: 0, miss: 0, kind: R.gear, gates: GATES.map(() => 'open') }; audio?.raceBeep?.(true); ghost.begin(R.gear === 'board' ? 'brett' : 'ski'); status('⏱ Los! Durch alle ' + GATES.length + ' Tore – ausgelassene geben +' + PEN + ' s. ' + goal(R.gear === 'board' ? 'brett' : 'ski'), 3.5); onThing?.('ski-run-start', { kind: R.gear }); }
    else if (R.run?.route) {
      if (cross(MID)) { const x = wAt(MID); R.run.way = Math.abs(x - wr(MID)) < 12 ? 'umf' : Math.abs(x - wk(MID)) < 12 ? 'kamm' : null; if (R.run.way) { ghost.use(R.run.way === 'umf' ? 'umfahrung' : 'kamm'); status(goal(R.run.way === 'umf' ? 'umfahrung' : 'kamm'), 3); } else R.run = null; }
      const umf = R.run?.way === 'umf', done = umf ? s < 0 && pw > UMF_END && w <= UMF_END : cross(FINISH.s) && Math.abs(wAt(FINISH.s) - wc(FINISH.s)) < FINISH.half + 3;
      if (R.run?.way && done) {
        const rec = readRec(), time = R.run.t, ridge = R.run.way === 'kamm', key = ridge ? 'bestRidge' : 'bestRoute', isBest = !rec[key] || time < rec[key]; if (isBest) rec[key] = time;
        ghost.end(time); R.again = 12; R.againAt = rs;
        try { localStorage.setItem('ski', JSON.stringify(rec)); } catch { /* egal */ }
        R.lastRoute = { time, isBest, best: rec[key], way: R.run.way, kind: R.run.kind }; audio?.fanfare?.(true); status((ridge ? '🏁 Über den Kamm: ' : '🏁 Um den Berg: ') + fmt(time) + (isBest ? ' · Rekord!' : ' · Rekord ' + fmt(rec[key])), 6); onThing?.('ski-route', R.lastRoute); R.run = null;
      } else if (R.run && (s < (umf ? ROUTE[0][0] - 6 : FINISH.s - 4) || s > rs + 5 || R.run.t > 300)) R.run = null;
    }
    else if (R.run) {
      for (const [i, g] of GATES.entries()) if (R.run.gates[i] === 'open' && cross(g.s)) { const x = wAt(g.s); if (x >= g.w0 && x <= g.w1) { R.run.gates[i] = 'ok'; R.run.ok++; audio?.gate?.(true); status('Tor ' + g.n + ' ✓' + delta(ghost.split(R.run.t + R.run.pen * PEN)), 1.6); } else { R.run.gates[i] = 'miss'; R.run.miss++; R.run.pen++; audio?.gate?.(false); status('Tor ' + g.n + ' ausgelassen: +' + PEN + ' s' + delta(ghost.split(R.run.t + R.run.pen * PEN)), 2.2); } }
      if (cross(FINISH.s)) {
        if (Math.abs(wAt(FINISH.s) - wc(FINISH.s)) < FINISH.half + 3) {
          for (const [i] of GATES.entries()) if (R.run.gates[i] === 'open') { R.run.gates[i] = 'miss'; R.run.miss++; R.run.pen++; }
          const run = R.run, total = run.t + run.pen * PEN, rec = readRec(), key = run.kind === 'board' ? 'bestBoard' : 'best', isBest = !rec[key] || total < rec[key]; rec.runs++; if (isBest) rec[key] = total;
          ghost.end(total); R.again = 12; R.againAt = null;
          try { localStorage.setItem('ski', JSON.stringify(rec)); } catch { /* egal */ }
          R.lastRun = { time: run.t, pen: run.pen * PEN, total, ok: run.ok, missed: run.miss, kind: run.kind, isBest, best: rec[key], record: rec };
          audio?.fanfare?.(run.miss === 0); status('🏁 ' + fmt(total) + (run.pen ? ' (inkl. +' + run.pen * PEN + ' s)' : '') + (isBest ? ' · Rekord!' : ' · Rekord ' + fmt(rec[key])), 6);
          onThing?.('ski-run', R.lastRun);
        }
        R.run = null;
      }
      if (R.run && (s > START.s + 3 || R.run.t > 300)) R.run = null;   // hangauf oder ewig: abgebrochen
    }
    if (s < ZONE.s0 + 2 || !plan.inside(R.x, R.z) && Math.hypot(R.x, R.z) < 90) { stop(true); onThing?.('ski-leave'); }   // Richtung Dorf: Ausrüstung zurück zum Verleih
  }
  function rideChair(dt, inp) { look(dt, inp); sitOnChair(dt); setP(null); }
  // Kamera und Bretter an den Sessel setzen. update() ruft das nach moveLift noch einmal auf: sonst hinge die Kamera ein Bild hinter dem Sessel
  // und der eigene Bügel flackerte unten ins Bild. Die Augen sitzen über dem Bügel (z 0,32), so liegt er nicht quer am Bildrand.
  function sitOnChair(dt) {
    const c = R.chair;
    const dy = wrapA(c.pos.yaw - (R.chairYaw ?? c.pos.yaw)); player.yaw += dy; R.chairYaw = c.pos.yaw;
    seatPos(c, R.seat, 0, 0.9, 0.3, _v); camera.position.copy(_v); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    player.x = _v.x; player.z = _v.z; player.y = _v.y; R.x = _v.x; R.z = _v.z; R.y = _v.y - 1.4; poseGear(dt, 0);
  }

  // ---- Lift und Wintersportler bewegen ----
  const _p = {}, _s = new THREE.Vector3();
  function moveLift(dt) {
    for (const c of chairs) {
      const p0 = c.p; c.p = (c.p + L.v * dt) % L.LOOP; const passed = (stop) => (p0 < stop && c.p >= stop) || (p0 > c.p && (stop > p0 || stop <= c.p));
      poseChair(c, dt);
      // Einsteigen an der Talstation (bergauf) bzw. an der Bergstation (talwärts)
      for (const dir of ['up', 'down']) {
        if (!passed(STOPS[dir].on)) continue;
        if (R.state === 'queue' && R.dir === dir) { const k = c.seat[1] ? 0 : 1; if (!c.seat[k]) board(c, k); }
        if (dir === 'up' && c.seat[0] && c.seat[0] !== 'me' && c.seat[0].state === 'step') { const n = c.seat[0]; n.state = 'lift'; n.t = 0; }
      }
      for (const dir of ['up', 'down']) {
        if (!passed(STOPS[dir].off)) continue;
        if (R.state === 'lift' && R.chair === c && R.dir === dir) unboard();
        if (dir === 'up' && c.seat[0] && c.seat[0] !== 'me') { const n = c.seat[0]; c.seat[0] = null; n.chair = null; n.state = 'exit'; n.t = 0; seatPos(c, 0, 0, 0, 0, _s); n.from = { x: _s.x, z: _s.z }; }
      }
    }
    chairMesh.instanceMatrix.needsUpdate = true;
    // der Nächste in der Schlange tritt an die Linie, sobald ein Sessel mit freiem linken Platz naht
    const n0 = queue[0];
    if (n0 && n0.state === 'queue' && n0.t > 1) for (const c of chairs) { const d = (((STOPS.up.on - c.p) % L.LOOP) + L.LOOP) % L.LOOP; if (d > L.v * 0.95 && d < L.v * 1.6 && !c.seat[0]) { queue.shift(); c.seat[0] = n0; n0.chair = c; n0.seat = 0; n0.state = 'step'; n0.t = 0; n0.from = { x: n0.x, z: n0.z }; break; } }
  }
  // Kurs talwärts: Bögen um die Mittellinie; Springer (Sepp, Bene) lenken zwischen s 27 und 19 auf die Schanzenmitte
  const LIP = KICK.s0 - KICK.len;
  const npcPath = (n, s) => { const w = wc(s) + n.amp * Math.sin(n.ph + (START.s + 2 - s) * 2 * Math.PI / n.lam) * ss(START.s + 2, START.s - 3, s) * (1 - ss(5, 0, s)) + n.bias; if (!n.jumper) return w; const k = ss(KICK.s0 + 12, KICK.s0 + 3, s) * (1 - ss(LIP - 14, LIP - 24, s)); return w + (KICK.w - w) * k; };
  function npcStep(n, dt) {
    const P = n.P; n.t += dt; let pose = 'stand', lean = 0;
    if (n.state === 'queue') {
      let k = queue.indexOf(n); if (k < 0) { queue.push(n); k = queue.length - 1; }
      const p = W(-5.2 - k * 1.5, L.wU - 2.6 + (k % 2) * 0.3); n.x += (p.x - n.x) * Math.min(1, dt * 2); n.z += (p.z - n.z) * Math.min(1, dt * 2); n.yaw += wrapA(Math.PI - n.yaw) * Math.min(1, dt * 3);
      n.y = heightAt(n.x, n.z);
    } else if (n.state === 'step') {   // an die gelbe Linie treten, der Sessel kommt von hinten
      const to = W(-3.5, L.wU), k = Math.min(1, n.t / 0.9), e = k * k * (3 - 2 * k);
      n.x = n.from.x + (to.x + 0.38 - n.from.x) * e; n.z = n.from.z + (to.z - n.from.z) * e; n.y = heightAt(n.x, n.z); n.yaw += wrapA(Math.PI - n.yaw) * Math.min(1, dt * 5); pose = 'push';
    } else if (n.state === 'lift') {
      const c = n.chair; seatPos(c, n.seat, 0, 0, 0.02, _s);
      n.x = _s.x; n.z = _s.z; n.y = _s.y; n.yaw = c.pos.yaw; pose = 'sit';
    } else if (n.state === 'exit') {
      const s1 = START.s + 1, to = W(s1, npcPath(n, s1)), k = Math.min(1, n.t / 4.5), e = k * k * (3 - 2 * k);   // vom Lift (w 29) hinüber zum Start
      n.x = n.from.x + (to.x - n.from.x) * e; n.z = n.from.z + (to.z - n.from.z) * e; n.y = heightAt(n.x, n.z); n.yaw = Math.atan2(to.x - n.from.x, to.z - n.from.z);
      if (k >= 1) { n.state = 'down'; n.s = s1; n.v = 2; n.t = 0; n.ph = rnd() * 6.28; }
    } else if (n.state === 'down') {
      const vmax = n.kind === 'ski' ? 12.5 : 11.5, want = n.s < 6 ? Math.max(2.2, vmax * n.s / 6) : vmax; n.v += Math.max(-6 * dt, Math.min(3.2 * dt, want - n.v));
      const w0 = npcPath(n, n.s), w1 = npcPath(n, n.s - 0.5), dw = (w1 - w0) / 0.5, ds = n.v * dt / Math.sqrt(1 + dw * dw);
      n.s -= ds; n.w = npcPath(n, n.s); const p = W(n.s, n.w); const ox = n.x, oz = n.z; n.x = p.x; n.z = p.z;
      let gy = heightAt(n.x, n.z) + rampH(n.x, n.z);
      if (n.air > 0 || n.vy) { n.vy -= G * dt; n.y += n.vy * dt; if (n.y <= gy) { n.y = gy; n.vy = 0; n.air = 0; puff(_s.set(n.x, gy + 0.2, n.z), 6); } }
      else { if (n.jumper && n.s < LIP && n.s + ds >= LIP && Math.abs(n.w - KICK.w) < KICK.half) { n.vy = 4.6; n.y = gy; n.air = 1; say(n.fig, pick(['Juhuuu!', 'Hoch hinaus!', 'Yeah!'])); } else n.y = gy; }
      if (dt > 0) n.yaw = Math.atan2(n.x - ox, n.z - oz) || n.yaw;
      lean = Math.max(-0.4, Math.min(0.4, -(npcPath(n, n.s - 1) - 2 * n.w + npcPath(n, n.s + 1)) * 2.2)); pose = 'ride';
      if (n.s < 1) { n.state = 'out'; n.t = 0; const k = (npcPath(n, n.s - 0.5) - n.w) / -0.5; n.from = { s: n.s, w: n.w, k, len: 0 }; }
    } else if (n.state === 'out') {   // im Bogen auslaufen: erst weiter talwärts, dann von unten an die Schlange heran (Bezier in s, w)
      const F = n.from, q = { s: -5.2 - queue.length * 1.5, w: L.wU - 2.6 };
      const P4 = [[F.s, F.w], [F.s - 9, F.w - F.k * 9], [q.s - 8, q.w - 5], [q.s, q.w]];
      const at = (u) => { const v = 1 - u, c = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; return [0, 1].map((i) => c.reduce((a, b, j) => a + b * P4[j][i], 0)); };
      const d = (u) => { const a = at(Math.max(0, u - 0.01)), b = at(Math.min(1, u + 0.01)); return Math.hypot(b[0] - a[0], b[1] - a[1]) / (Math.min(1, u + 0.01) - Math.max(0, u - 0.01)); };
      n.v += Math.max(-3 * dt, Math.min(3 * dt, Math.max(1.8, Math.min(8, (1 - F.len) * 14)) - n.v)); F.len = Math.min(1, F.len + n.v * dt / Math.max(8, d(F.len)));
      const [s1, w1] = at(F.len), p = W(s1, w1), ox = n.x, oz = n.z; n.x = p.x; n.z = p.z; n.y = heightAt(n.x, n.z);
      if (Math.hypot(n.x - ox, n.z - oz) > 1e-3) n.yaw += wrapA(Math.atan2(n.x - ox, n.z - oz) - n.yaw) * Math.min(1, dt * 8);
      pose = n.v > 3 ? 'ride' : 'push'; if (F.len >= 1) { n.state = 'queue'; n.t = 0; queue.push(n); }
    }
    // Haltung: sitzend (Beine nach vorn), fahrend (in die Kurve gelegt, Snowboarder quer), anschieben, stehen
    const g = n.g, board = n.kind === 'board';
    g.position.set(n.x, n.y + (pose === 'sit' ? -0.28 : 0.03), n.z);
    n.roll += (lean - n.roll) * Math.min(1, dt * 5);
    const side = board && pose !== 'sit' ? (pose === 'push' ? 0.35 : Math.PI / 2) : 0;   // beim Anschieben fast gerade, sonst sähe es nach seitlichem Schieben aus
    g.rotation.set(pose === 'ride' ? 0.12 : 0, n.yaw + side, (board && pose !== 'sit' ? 0 : n.roll), 'YXZ');
    if (board && pose !== 'sit') g.rotation.x = n.roll;   // quer zum Brett: die Schräglage ist ein Kippen nach vorn/hinten
    n.gm.rotation.set(pose === 'sit' ? -0.5 : 0, Math.PI - side, 0); n.gm.position.set(0, pose === 'sit' ? -0.05 : 0, pose === 'sit' ? 0.42 : 0);
    const legs = pose === 'sit' ? -1.35 : pose === 'ride' ? -0.25 : 0, sw = pose === 'push' ? Math.sin(n.t * 6) * 0.4 : 0;
    P.legL.rotation.x = legs + sw; P.legR.rotation.x = legs - sw;
    n.fig.wave = Math.max(0, n.fig.wave - dt);
    if (board) { P.armL.rotation.set(0, 0, pose === 'ride' ? -1.1 : -0.2); P.armR.rotation.set(n.fig.wave > 0 ? 0.55 : 0, 0, n.fig.wave > 0 ? 2.4 + Math.sin(n.t * 12) * 0.35 : pose === 'ride' ? 1.1 : 0.2); }
    else { P.armL.rotation.set(pose === 'sit' ? -0.3 : -0.55 + sw, 0, 0); P.armR.rotation.set(n.fig.wave > 0 ? 0.55 : pose === 'sit' ? -0.3 : -0.55 - sw, 0, n.fig.wave > 0 ? 2.4 + Math.sin(n.t * 12) * 0.35 : 0); }
    n.blk.x = n.x; n.blk.z = n.z; n.blk.r = n.state === 'lift' || R.run ? 0 : 0.45;   // auf Zeit fährt man hindurch: kein Rekord soll an einem Spaziergänger scheitern
    n.thing.x = n.state === 'lift' ? 1e5 : n.x; n.thing.z = n.z;
  }
  // Startaufstellung: zwei im Lift, einer unterwegs, einer wartet
  npcs.forEach((n, i) => { n.bias = [-1.2, 0.8, -0.4, 1.4][i]; n.jumper = n.name === 'Bene' || n.name === 'Sepp'; });
  for (const n of npcs) if (n.jumper) { n.bias = 0; n.amp *= 0.85; }
  { const n = npcs[1]; n.state = 'down'; n.s = 30; n.v = 7; const p = W(30, npcPath(n, 30)); n.x = p.x; n.z = p.z; }
  { const n = npcs[3]; n.state = 'queue'; const p = W(-5.2, L.wU - 2.6); n.x = p.x; n.z = p.z; queue.push(n); }
  for (const [n, k] of [[npcs[0], 3], [npcs[2], 9]]) { const c = chairs[k]; n.state = 'lift'; n.chair = c; n.seat = 0; c.seat[0] = n; n.t = 1; }

  // ---- jedes Bild ----
  let near = true, showOverride = null;
  function update(dt, blocked) {
    if (statusT > 0 && (statusT -= dt) <= 0) put(elStatus, 'st', '');
    // weit weg (im Dorf hinter dem Nebel): nichts zeichnen, nur der Lift läuft weiter
    const cx = camera.position.x, cz = camera.position.z, dc = Math.hypot(Math.max(0, Math.abs(cx - (XC + 18)) - 90), Math.max(0, Math.abs(cz - (ZB - 116)) - 138));   // Kasten um Hang, Lift und Gipfel (s -22 … 254)
    const vis = showOverride ?? (R.state !== 'off' || dc < (scene.fog ? scene.fog.far : 115) + 5); if (vis !== near) { near = vis; grp.visible = vis; }
    // Die Schanze liegt abseits und blendet nach ihrem eigenen Kasten (Bahn, Turm, Tribünen) aus, nicht mit dem Skihang: der ist von hier über 70 m weg und verschwindet bei Schneesturm (Sicht 53 m)
    jump.group.visible = showOverride ?? (R.state === 'jump' || Math.hypot(Math.max(0, Math.abs(cx - 203) - 13), Math.max(0, Math.abs(cz - W(80, 0).z) - 95)) < Math.max(112, (scene.fog ? scene.fog.far : 115) + 12));
    if (jump.group.visible) jump.anlage.update(dt, camera.position);
    // Figuren sind je ~25 Teile: nur in Sichtweite zeichnen
    if (near) for (const n of npcs) n.g.visible = showOverride || Math.hypot(n.x - cx, n.z - cz) < 75;
    for (const b of elBlk) b.x = R.state === 'off' ? b.hx : 1e5;
    moveLift(dt);
    if (R.state === 'lift' && !blocked) sitOnChair(dt);
    gondel.tick(dt); if (springer) { springer.wach(); springer.tick(dt); } jump.fahne.step(dt); if (R.state === 'gondel' && !blocked) gondel.view();   // nach dem Bewegen noch einmal: sonst hinkt der Blick hinterher
    if (near) for (const n of npcs) npcStep(n, dt);
    if (R.run) { R.run.t += dt; ghost.step(R.run.t, R.x, R.y, R.z); } else ghost.drop();
    if (R.again > 0) R.again -= dt;
    if (R.state === 'queue' && blocked) { /* wartet */ }
    paint();
  }

  // ---- Test-Autopilot: fährt durch die Tore (oder über die Schanze) ----
  function autoInput() {
    const A = R.auto, { s, w } = LOC(R.x, R.z); let tw = wc(s - 4);
    if (R.grind) return { f: 0, s: A.fall ? 0 : Math.max(-1, Math.min(1, -(R.grind.bal * 3 + R.grind.bv))), lx: 0, ly: 0, boost: 0 };
    const look = Math.max(3, Math.min(A.lmax ?? 8, Math.hypot(R.vx, R.vz) * (A.la ?? 0.6)));
    if (A.gates) { const ks = [[START.s + 2, wc(START.s + 2)], ...GATES.map((g) => [g.s, g.c + (A.miss ? g.side * 6 : 0)]), [2, wc(2)]], q = s - look * (A.lq ?? 1), i = ks.findIndex((k) => k[0] <= q); tw = i <= 0 ? (i ? ks[ks.length - 1][1] : ks[0][1]) : ks[i - 1][1] + (ks[i][1] - ks[i - 1][1]) * (ks[i - 1][0] - q) / (ks[i - 1][0] - ks[i][0]); }
    if (A.kicker) tw = s > KICK.s0 - KICK.len + 0.5 ? KICK.w : wc(s - 4);
    if (A.route) tw = A.route === 'kamm' ? (s > RIDGE[0][0] + 4 ? wk(s - look * 0.5) : wc(s - 4)) : wr(s - look * 0.5);
    if (A.park) tw = s > PARK.s0 ? A.park : wc(s - 4);
    const fx = -Math.sin(R.hd), fz = -Math.cos(R.hd), aim = W(s - look, tw), want = Math.atan2(-(aim.x - R.x), -(aim.z - R.z)), err = wrapA(want - R.hd);
    const sp = Math.hypot(R.vx, R.vz); return { f: A.f ?? (sp > (A.vmax || 13) ? -0.6 : 0.3), s: Math.max(-1, Math.min(1, -err * (A.k ?? 6))), lx: 0, ly: 0, boost: A.b && sp < (A.vmax || 13) ? 1 : 0 };
  }

  const sTop = START.s + 6;
  const lane = (f, s0, h) => along(f, s0, ROUTE.at(-1)[0], 3).reverse().map((q) => [-h, h].map((o) => { const p = W(q.s + o * q.ns, q.w + o * q.nw); return [+p.x.toFixed(1), +p.z.toFixed(1)]; }));
  const band = (s0, s1, c, h) => Array.from({ length: 25 }, (_, i) => { const s = s1 - i * (s1 - s0) / 24; return [W(s, c(s) - h), W(s, c(s) + h)].map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]); });
  const place = { shop: W(shop.s, shop.w), jump: { x: jump.foot.x, z: jump.foot.z, k: [W(JUMP.sLip - 70, JUMP.w - JUMP.half), W(JUMP.sLip - 70, JUMP.w + JUMP.half)].map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]), tower: [W(JUMP.sLip, JUMP.w), W(JUMP.sTop, JUMP.w)].map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]), way: JUMP_WAY, lift: [jump.anlage.stops.tal, jump.anlage.stops.berg].map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]) }, gondel: { line: gondel.plan.ends.map((e) => [e.x, e.z]), masts: gondel.plan.masts.map((m) => [m.x, m.z]) }, extra: [band(-6, PARK.s1, pw, PARK.half), band(-6, JUMP.sTop - 4, () => JUMP.w, JUMP.half + 3), lane(wr, ROUTE[0][0], 6), lane(wk, RIDGE[0][0], 4.5)], x: XC, z: ZB - 70, base: W(-6, 0), lift: [W(L.sB, L.wC), W(L.sT, L.wC)], shop: W(shop.s, shop.w), hut: W(HUT.s, HUT.w), outline: [W(-9, wc(-9) - HALF), W(sTop, wc(sTop) - HALF), W(sTop, wc(sTop) + HALF), W(-9, wc(-9) + HALF)].map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]), piste: Array.from({ length: 31 }, (_, i) => { const s = sTop - i * (sTop + 8) / 30; return [W(s, wc(s) - HALF), W(s, wc(s) + HALF)].map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]); }) };
  return {
    place, plan, ground: gH, update, drive, hop, stop, equip, queueUp, addRack, jump, startJump, leaveJump, gondel, startGondel, baueSprungbetrieb, get springer() { return springer; }, clearGrown, felsen: () => grown.filter((c) => c[0] && c[6]).map((c) => ({ x: c[2], z: c[3], r: c[4] })),
    get tp() { return { push: R.state === 'gear' && !R.air && !R.grind && (R.push || R.boost > 0.4), mesh: gearMesh[R.gear] || null, state: R.state, gear: R.gear, x: R.x, y: R.y, z: R.z, yaw: R.state === 'lift' && R.chair ? R.chair.pos.yaw : R.hd + T.spin + Math.PI, steer: R.steer, tuck: R.tuck || 0, brake: R.brake || 0, air: R.air, grab: T.grab, flip: T.flip > 0 ? flipAngle() : 0, spin: T.spin, bal: R.grind ? R.grind.bal : null, v: Math.hypot(R.vx, R.vz) }; },   // für die Ansicht von hinten (thirdperson.js)
    get busy() { return R.state !== 'off'; }, get riding() { return R.state === 'lift' || R.state === 'gondel'; }, get mitX() { return R.state === 'lift' || R.state === 'gondel' || R.state === 'queue'; },   // mitX: Fahrt oder Warten, geht in world.js (beenden) vor allem anderen
    escape: () => { if (R.state === 'jump') { if (!jump.skip()) leaveJump(); } else if (R.state === 'gondel') gondel.escape(); else if (R.state === 'queue' && R.gear) { R.state = 'gear'; paint(); } else if (R.state === 'gear' || R.state === 'queue') stop(); else if (R.state === 'lift') { if (R.lifts >= 2) unboard(); else status('Vom Sessel springt man nicht ab – oben steigst du aus. 🙂', 2.5); } },   // ab der 2. Fahrt überspringt X die Fahrt (Taste: beenden in world.js)
    pick: [...npcs, ...jump.anlage.fans].map((n) => n.g), figs: npcs.map((n) => n.fig),
    info: () => { const { s, w } = LOC(R.x, R.z); return { state: R.state, gear: R.gear, x: R.x, z: R.z, y: R.y, s, w, v: Math.hypot(R.vx, R.vz), vx: R.vx, vz: R.vz, hd: R.hd, look: player.yaw, air: R.air, hops: R.hops, boost: R.boost, boostIn: !!R.boostIn, pad: padBoost, vTop: R.vTop, airs: R.airs.slice(), tricks: R.tricks, lastTrick: R.lastTrick, grind: R.grind && { kind: R.grind.e.kind, a: R.grind.a, bal: R.grind.bal }, lastRoute: R.lastRoute, spin: T.spin, flip: T.flip, grab: T.grab, downs: R.downs, lifts: R.lifts, dir: R.dir, run: R.run && { ...R.run, gates: [...R.run.gates] }, last: R.lastRun || null, record: readRec(), seat: R.chair ? R.chair.i : -1, prompt: prompt?.label || null,
      npcs: npcs.map((n) => ({ name: n.name, kind: n.kind, state: n.state, x: n.x, z: n.z, y: n.y, s: LOC(n.x, n.z).s, w: LOC(n.x, n.z).w, air: n.air })), chairs: chairs.map((c) => ({ s: c.pos.s, w: c.pos.w, y: c.pos.y, seat: c.seat.map((q) => q === 'me' ? 'me' : q ? q.name : null) })), visible: grp.visible }; },
    // für Tests: an Stelle (s, w) setzen, Blick/Kurs hd, Tempo v talwärts entlang hd
    at: place0, ghost: () => ghost.info(),
    force: (o) => { R.forced = o; }, setAuto: (o) => { R.auto = o; },
    groundAt: (s, w) => { const p = W(s, w); return gH(p.x, p.z); },
    cable: (s) => yc(s), show: (v) => { showOverride = v; update(0, true); },
    stats: () => { let m = 0; grp.traverseVisible((o) => { if (o.isMesh || o.isPoints) m++; }); return m; },
  };
}
