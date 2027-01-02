// PolarXpress: Dampfzug auf einer geschlossenen Runde um das ganze Dorf. Bahnhof am Dorfrand (Nordwesten der Karte, um 297°), Rodelhang (außen herum),
// Viadukt über eine Senke, Wolfswald, Blick über den Teich, Tunnel durch den Ausläufer des Skigebirges und zurück. Kommt man zum Bahnhof, fährt der Zug ein (Pfiff, Dampf,
// Spitzenlicht), der Schaffner ruft „Alle einsteigen!“. Drinnen: Fensterplatz, durch beide Wagen gehen, im Kakaowagen heiße Schokolade holen, mitsingen,
// Pfeife ziehen. Nach jeder ganzen Runde knipst der Schaffner ein Loch in die Fahrkarte – die Löcher ergeben ein Wort (Fortschritt im localStorage).
//
// Aufbau:
//   planTrainSite()  – früh im Weltaufbau: Strecke, Höhenprofil, Bodenangleichung (Damm/Einschnitt/Senke), welche Bäume/Felsen weichen (ohne Zufall der Welt)
//   createTrain()    – später: Gleis, Bahnhof, Viadukt, Tunnel, Wald und Wölfe, der Zug selbst, Fahrt, Anzeige, Kollision
// Fahrten laufen über „Routen“ (routes): eine Route liefert Länge, Start auf der Strecke, Tempo und Ansagen. Die Dorfrunde ist routes.dorf;
// ein weiteres Ziel (z. B. Nordpol) kann als weitere Route mit eigener Strecke/Szene ergänzt werden (siehe ROUTE-Kommentar unten).
// Der Zufallsstrom der Welt wird hier nie benutzt (eigener Zufall bzw. Math.random für Effekte).
import * as THREE from 'three';
import { lookScore, pickLooked } from './look.js';
import { loadModels, hasModel, instance } from './models.js';
import { winter } from './schneelicht.js';
import { buildPath } from './trainpath.js';
import { PLAETZE } from './plaetze.js';
import { mergeStatic, snowHeap } from './geom.js';
import { powder } from './detail.js';
import { nearForest } from './waldlod.js';
import { SONGS, songLines } from './songs.js';
import { buildVillager } from './characters.js';
import { tierGeo, tierSnow } from './geom.js';
import { longDate } from './unlocks.js';   // Fahrplan: Tage aus der Freischaltung (config.json → freischaltung.train / .nordpol)

// Mauerwerk nur per Shader (keine UVs nötig): versetzte Quader mit Fugen. Helle Stellen (Schnee) bleiben unberührt.
function masonry(src) {
  const m = src.clone();
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSt;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 u = vec2((vSt.x + vSt.z) * 1.7, vSt.y * 3.3); u.x += mod(floor(u.y), 2.0) * 0.5; vec2 c = floor(u), f = fract(u);
  float tone = 0.72 + 0.56 * fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), joint = step(0.05, f.x) * step(0.09, f.y);
  float k = mix(1.0, tone * mix(0.62, 1.0, joint), 1.0 - smoothstep(0.25, 0.7, max(fwidth(u.x), fwidth(u.y))));
  diffuseColor.rgb *= mix(k, 1.0, smoothstep(0.45, 0.6, diffuseColor.g)); }`);
  };
  m.customProgramCacheKey = () => 'masonry'; return m;
}

const deg = Math.PI / 180;
const ss = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// ---------- Strecke ----------
// Eckpunkte [Winkel °, Radius m, Ausrundung m] in Fahrtrichtung. Die Gerade zwischen den ersten beiden Ecken trägt den Bahnhof; zwischen 236° und 180° liegt die
// Viadukt-Gerade, zwischen 18° und 342,8° liegt der Tunnel im Bogen (R 50). Außen um den Rodelhang (249°, Start bei r 84) herum, hinter dem Teich (hinteres Ufer r 70,5) vorbei.
const VERTS = [[342.8, 73.6, 45], [275.2, 59.5, 35], [264.9, 90.35, 30], [236.3, 101, 40], [180, 90, 35], [150, 86, 60], [125, 86, 60], [100, 86, 60], [72, 88, 45], [18, 90, 50]];
const S_ST = 35;            // Bahnhofsmitte (Laufweg s)
const SV = 179, VN = 5;     // Viadukt: Mitte der Senke (legt Gleisprofil, Senke und Kota-Platz fest), Anzahl der Bögen über der Senke
// Bögen (Mitte je 8-m-Stück): die fünf über der Senke und zwei weitere in den Damm hinein. Durch den Bogen bei PASS führt die Schneemobil-Rennstrecke (race.js),
// der Boden darunter wird dort ausgehoben (world.js); der Bogen dahinter verdeckt die Böschung des Einschnitts, damit das Gleis nirgends über einer Lücke hängt
const ARCHES = [...Array(VN + 2)].map((_, i) => SV + (i - (VN - 1) / 2) * 8), PASS = SV + 24;
const VA0 = ARCHES[0] - 4, VA1 = ARCHES[ARCHES.length - 1] + 4, VM = (VA0 + VA1) / 2, VH = (VA1 - VA0) / 2;   // Viadukt von … bis (Laufweg s), Mitte, halbe Länge
// Brücke über die Unterführung der Rennstrecke (race.js): Gleis um lift angehoben (eben ±flat, dann über fade zurück), darunter eine Mulde (world.js), Deck half lang je Seite
const BRIDGE = { s: 254, lift: 1.0, flat: 8, fade: 24, dig: 2.5, half: 4.6 };
const ST = 470.5, TL = 46;    // Tunnel: Mitte, Länge (vorn und hinten das Portal-Modell, dazwischen ein Stück aus Code)
const WOLF = [228, 305];    // Wolfswald
const STOP = S_ST + 16.2;   // Lok beim Halt: Personenwagen am Bahnsteig, der Kakaowagen mit der Tür wie bisher
const RAIL = 0.2;           // Schienenoberkante über dem Gleisbett
// Zug: Lok vorn, dahinter Tender, Personenwagen (Sänger), Kakaowagen, Schlafwagen. off = Mitte hinter der Lok (m), h = halber Abstand der zwei Führungspunkte, len = halbe Länge
const CAR_GAP = 10.8;       // Abstand der Wagenmitten (Bühnen berühren sich an den Kupplungen bei ±5,4)
const CONSIST = [{ n: 'loco', off: 0, h: 2.4, len: 4.5 }, { n: 'tender', off: -6.7, h: 1.5, len: 2.35 }, { n: 'car', off: -14.4, h: 3.4, len: 5.4, car: 0 }, { n: 'chocoCar', off: -25.2, h: 3.4, len: 5.4, car: 1 }, { n: 'sleeperCar', off: -36.0, h: 3.4, len: 5.4, car: 2 }];
const WORD = 'WUNDER';      // jede ganze Runde ein Loch = ein Buchstabe

// Sehenswürdigkeiten: Ansage, wenn der erste Wagen s erreicht; slow = [von, bis, Tempo] (Mitte des Zuges)
export const SIGHTS = [
  { s: 145, id: 'viaduct', text: '🌉 Gleich geht es über das Viadukt – schaut mal hinunter in die Senke!', slow: [150, 210, 2.9] },
  { s: 222, id: 'wolves', text: '🐺 Psst … der Wolfswald. Hört ihr sie heulen? Keine Sorge, die singen nur.', slow: [226, 306, 3.1] },
  { s: 322, id: 'pond', text: '⛸️ Links unten der große Teich zum Schlittschuhlaufen, gleich daneben die Eisstockbahn mit ihrer Bande.', textFor: pondText },
  { s: 435, id: 'tunnel', text: '⛰️ Achtung, gleich wird es dunkel – wir fahren durch den Berg!', slow: [439, 504, 3.6] },
  { s: 492, id: 'bakery', text: '🍪 Links duftet die Backstube. Gleich sind wir wieder am Bahnhof.', need: 'bakery', alt: '🏡 Links liegt das Dorf. Gleich sind wir wieder am Bahnhof.' },
];
// Ansagen nennen nur, was schon freigeschaltet ist (sonst eine neutrale Fassung)
function pondText(open) { const sk = open('skate'), cu = open('curling'); return sk && cu ? null : sk ? '⛸️ Links unten der große Teich – ganz Schlittschuhbahn.' : cu ? '🥌 Links unten der zugefrorene Teich, daneben die Eisstockbahn.' : '❄️ Links unten der zugefrorene Teich.'; }
export function sightText(g, open) { if (g.need && !open(g.need)) return g.alt; return (g.textFor && g.textFor(open)) || g.text; }

// ---------- Planung (früh im Weltaufbau, nur Mathematik) ----------
export function planTrainSite({ natural, spur = (x, z, h) => h }) {
  const path = buildPath(VERTS.map(([a, r, R]) => ({ x: Math.cos(a * deg) * r, z: Math.sin(a * deg) * r, R })));
  const L = path.len, N = Math.ceil(L), dS = L / N, wrapD = (d) => d - L * Math.round(d / L);
  // Höhenprofil des Gleisbetts G(s): gleitender Mittelwert des Geländes, am Bahnhof eben (0), über Viadukt und Tunnel waagerecht
  const raw = new Float32Array(N); { const p = {}; for (let i = 0; i < N; i++) { path.at(i * dS, p); raw[i] = natural(p.x, p.z); } }
  const smooth = (a, w) => { const o = new Float32Array(N), k = Math.round(w / dS); for (let i = 0; i < N; i++) { let sum = 0; for (let j = -k; j <= k; j++) sum += a[(i + j + N) % N]; o[i] = sum / (2 * k + 1); } return o; };
  let G = smooth(raw, 26);
  const flat = (c, half, fade, val) => { for (let i = 0; i < N; i++) { const d = Math.abs(wrapD(i * dS - c)), w = 1 - ss(d, half, half + fade); G[i] = G[i] * (1 - w) + val * w; } };
  flat(S_ST - 8, 34, 22, 0);
  flat(SV, 23, 22, G[Math.round(SV / dS)]);
  flat(VA1 - 8, 8.5, 22, G[Math.round(SV / dS)]);   // über die zwei Bögen im Damm ebenso waagerecht
  for (let i = 0; i < N; i++) G[i] += BRIDGE.lift * (1 - ss(Math.abs(wrapD(i * dS - BRIDGE.s)), BRIDGE.flat, BRIDGE.flat + BRIDGE.fade));   // Brücke: Gleis angehoben
  flat(ST, TL / 2 + 2, 16, G[Math.round(ST / dS)]);
  G = smooth(G, 5);
  const Gat = (s) => { const f = (((s % L) + L) % L) / dS, i = Math.floor(f), t = f - i; return G[i % N] * (1 - t) + G[(i + 1) % N] * t; };
  // Lagen: Bahnhof (lokal: +X = Fahrtrichtung, +Z = Gleisseite), Viadukt- und Tunnelmitte
  const frame = (s, off = 0) => { const p = path.at(s); const f = { x: p.hx, z: p.hz }, Z = { x: -p.hz, z: p.hx }, O = { x: p.x - off * Z.x, z: p.z - off * Z.z };
    return { s, O, f, Z, rot: Math.atan2(-p.hz, p.hx), yaw: Math.atan2(p.hx, p.hz), local: (x, z) => { const dx = x - O.x, dz = z - O.z; return { x: dx * f.x + dz * f.z, z: dx * Z.x + dz * Z.z }; }, world: (lx, lz) => ({ x: O.x + lx * f.x + lz * Z.x, z: O.z + lx * f.z + lz * Z.z }) }; };
  const station = frame(S_ST, 1.8), via = frame(SV);
  // Tunnel: liegt im Bogen, deshalb laufen seine Koordinaten am Gleis entlang (x = Weg ab Tunnelmitte, z = seitlich); world() liefert auch den Kurs dort
  const tun = { ...frame(ST),
    local: (x, z) => { const n = path.nearest(x, z); return { x: wrapD(n.s - ST), z: -n.q }; },
    world: (lx, lz) => { const p = path.at(ST + lx); return { x: p.x - p.hz * lz, z: p.z + p.hx * lz, yaw: Math.atan2(p.hx, p.hz) }; } };
  const boxD = (q, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - q.x, 0, q.x - x1), Math.max(z0 - q.z, 0, q.z - z1));   // Abstand zu einem Rechteck (0 = drin)
  // Zugang: Trampelpfad vom äußeren Ringweg zum Treppenfuß am Westende des Bahnsteigs
  const foot = station.world(7.9, -1.35), fr = Math.hypot(foot.x, foot.z), acc = { ax: foot.x, az: foot.z, bx: foot.x / fr * 29.2, bz: foot.z / fr * 29.2, hw: 0.8 };
  const accD = (x, z) => { const dx = acc.bx - acc.ax, dz = acc.bz - acc.az, t = clamp(((x - acc.ax) * dx + (z - acc.az) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(acc.ax + dx * t - x, acc.az + dz * t - z); };
  // Bodenangleichung auf einem 1-m-Raster: k = Gewicht zum Gleisbett (1 nahe dem Gleis), bed = Höhe des Betts, dv = Senke unter dem Viadukt
  const X0 = -112, Z0 = -112, NG = 226, K = new Float32Array(NG * NG), BED = new Float32Array(NG * NG), DV = new Float32Array(NG * NG);
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
    const x = X0 + i, z = Z0 + j, n = path.nearest(x, z); let k = 1 - ss(n.d, 3.5, 11), bed = Gat(n.s);
    const sq = station.local(x, z), sd = boxD(sq, -29, 9.5, -8, 3); if (sd < 7) { const w = 1 - ss(sd, 0, 7); k = Math.max(k, w); bed = bed * (1 - w); }   // Bahnhof: eben auf Dorfhöhe
    const tw = 1 - ss(Math.abs(wrapD(n.s - ST)), TL / 2 - 4, TL / 2 + 3); if (tw > 0) k += (1 - ss(n.d, 4.5, 8) - k) * tw;   // im Tunnel steigt der Berg erst unter dem Felsmantel an, dann aber steil (kein Boden in der Röhre)
    const vq = via.local(x, z); const dv = 5.0 * (1 - ss(Math.abs(vq.x), 13, 23)) * (1 - ss(Math.abs(vq.z), 12, 40));
    const id = j * NG + i; K[id] = k; BED[id] = bed; DV[id] = dv;
  }
  const ground = (x, z, h) => {
    h = spur(x, z, h);   // Ausläufer zuerst, der Bahndamm schneidet ihn dann ein
    const fx = x - X0, fz = z - Z0; if (fx < 0 || fz < 0 || fx >= NG - 1 || fz >= NG - 1) return h;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = j * NG + i, b = a + 1, c = a + NG, d = c + 1;
    const w0 = (1 - tx) * (1 - tz), w1 = tx * (1 - tz), w2 = (1 - tx) * tz, w3 = tx * tz, k = K[a] * w0 + K[b] * w1 + K[c] * w2 + K[d] * w3;
    if (k < 1e-4 && DV[a] + DV[d] < 1e-4) return h;
    return h + ((BED[a] * w0 + BED[b] * w1 + BED[c] * w2 + BED[d] * w3) - h) * k - (DV[a] * w0 + DV[b] * w1 + DV[c] * w2 + DV[d] * w3);
  };
  // Berg über der Röhre: ein eigener Rücken quer zum Gleis (folgt dem Ausläufer, nicht der Röhre), rund und leicht unregelmäßig. Das Gleis
  // schneidet sich nur vor den Portalen hinein; über der Röhre steht der Berg, wie er ist
  const mid = frame(ST), PEAK = Gat(ST) + RAIL + 10.8;
  const cover = (x, z, h) => {
    const m = mid.local(x, z); if (Math.abs(m.x) > TL / 2 + 23 || Math.abs(m.z) > 34) return h;
    const q = tun.local(x, z), past = Math.abs(q.x) - TL / 2; if (past >= 18) return h;
    const nat = natural(x, z), base = spur(x, z, nat);
    const a = m.x + 2.5 * Math.sin(m.z * 0.21 + 1), c = m.z + 3 * Math.sin(m.x * 0.17), r = (Math.abs(a / (TL / 2 + 18)) ** 2.4 + Math.abs(c / 27) ** 2.4) ** (1 / 2.4);
    const J = PLAETZE.sternschanze, u = clamp((x - J.x) * J.dx + (z - J.z) * J.dz, -22, 40), f = (1 - ss(r, 0.35, 1)) * ss(Math.hypot(x - J.x - J.dx * u, z - J.z - J.dz * u), 7, 17);   // Anlauf und Flugbahn der Sternschanze bleiben frei
    if (f <= 0) return h;   // außerhalb des Bergs bleibt der Boden, wie er ist
    const k = Math.min(1, f * 4);   // am Fuß weich vom vorhandenen Boden in den Berg
    const hill = nat + Math.max(0, PEAK - nat) * f + 0.8 * f * Math.sin(x * 0.33 + 1) * Math.sin(z * 0.29);
    const top = Math.max(base, hill) + Math.max(0, 3 - Math.abs(base - hill)) ** 2 / 12 * k;   // weiche Kehle zum Ausläufer
    if (past <= 0) return h + (top - h) * k;
    const az = Math.abs(q.z), cut = ss(az, 2.6, 2.6 + clamp((top - h) * 1.1, 4, 8));   // Einschnitt mit Böschung, je höher desto breiter
    return h + (top - h) * k * cut * (1 - ss(past, 10, 18));
  };
  // Wo nichts stehen darf (Bäume, Felsen, Stümpfe werden erst nach dem Würfeln verworfen): Gleis samt Lichtraum, Bahnhof, Tunnelberg, Zugangsweg
  const blockedAt = (x, z, m) => path.nearest(x, z).d < m || boxD(station.local(x, z), -30, 11, -9.5, 3.5) < 0.01 || boxD(tun.local(x, z), -TL / 2 - 3, TL / 2 + 3, -9.5, 9.5) < 0.01 || accD(x, z) < 2.2;
  const site = {
    path, L, Gat, railY: (s) => Gat(s) + RAIL, station, via, tun, access: acc, ground, cover, natural,
    // Dreieck des Bodens quer vor der Röhrenöffnung? (world.js lässt es weg)
    portal: (pts) => { const q = pts.map(([x, z]) => tun.local(x, z)); return q.some((p) => Math.abs(p.x) <= TL / 2) && q.some((p) => Math.abs(p.x) > TL / 2) && q.some((p) => Math.abs(p.z) < 2.8); }, dropped: { trees: [], rocks: [] },
    // Durchfahrt der Rennstrecke durch den Bogen bei PASS (für den Einschnitt in world.js/race.js): Lage, Gleisrichtung, Sohle (Bodenhöhe des Bogenmodells),
    // halbe Lichtweite längs des Gleises (open) und halbe Breite des Viadukts quer dazu (half)
    pass: (() => { const p = path.at(PASS); return { s: PASS, x: p.x, z: p.z, hx: p.hx, hz: p.hz, floor: Gat(PASS) + RAIL - 5.2, open: 3.2, half: 1.9 }; })(),
    // Unterführung an der Brücke: Lage, Gleisrichtung, Gleisbett (angehoben), Sohle der Mulde (ursprüngliches Bett minus dig), Deck ±half längs des Gleises
    bridge: (() => { const p = path.at(BRIDGE.s); return { s: BRIDGE.s, x: p.x, z: p.z, hx: p.hx, hz: p.hz, bed: Gat(BRIDGE.s), floor: Gat(BRIDGE.s) - BRIDGE.lift - BRIDGE.dig, half: BRIDGE.half }; })(),
    free: (x, z) => !blockedAt(x, z, 5.5),                                       // Bäume, Felsen, Stümpfe
    grass: (x, z) => !blockedAt(x, z, 2.4),                                      // Grasbüschel dürfen näher heran
    feature: (() => { const pts = []; for (let s = 0; s < L; s += 3) { const p = path.at(s); pts.push([+p.x.toFixed(1), +p.z.toFixed(1)]); }
      return { pts, len: L, station: { x: station.O.x, z: station.O.z, rot: station.rot, s: S_ST, stop: STOP }, viaduct: { s: SV, x: via.O.x, z: via.O.z, arches: ARCHES, pass: PASS }, tunnel: { s: ST, x: tun.O.x, z: tun.O.z }, word: WORD }; })(),
  };
  return site;
}

// ---------- Laufzeit ----------
export function createTrain(opts) {
  const { setBore = () => {}, groundMat, rock, scene, camera, canvas, player, things, blockers, figBlockers, audio, say, onThing, setPrompt, canStart, onStart, site, glowTex, softTex, touch, heightAt, hearts } = opts;
  const isOpen = opts.isOpen || (() => true);   // Freischaltung anderer Aktivitäten (für die Ansagen)
  const { path, L, railY, station: STA, via: VIA, tun: TUN } = site;
  const glow = (c, o, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(s, s, 1); return sp; };
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const _p = {}, _q = {}, _v = new THREE.Vector3(), _w = new THREE.Vector3();
  const root = new THREE.Group(); scene.add(root);

  // ---------- Fortschritt ----------
  const S = { holes: 0, rides: 0, chocos: 0, whistles: 0, songs: 0 };
  try { const r = JSON.parse(localStorage.getItem('train') || 'null'); if (r && typeof r === 'object') for (const k of Object.keys(S)) S[k] = Math.max(0, r[k] | 0); S.holes = Math.min(S.holes, WORD.length); } catch { /* egal */ }
  const save = () => { try { localStorage.setItem('train', JSON.stringify(S)); } catch { /* egal */ } };

  // ---------- Gleis: Schotterbett, Schwellen (Instanzen), zwei Schienen ----------
  {
    const N = Math.ceil(L), dS = L / N, onVia = (s) => Math.abs(s - VM) < VH + 0.3;
    // Schotterbett mit Schneeresten: ein Streifen, 2,9 m breit, außer auf dem Viadukt (das hat sein eigenes Bett)
    const pos = [], col = [], idx = []; let v0 = 0;
    for (let i = 0; i <= N; i++) {
      const s = i * dS; path.at(s, _p); const y = site.Gat(s) + 0.04, lx = _p.hz, lz = -_p.hx;
      for (const [q, c] of [[1.45, 0.86], [0.9, 0.7], [-0.9, 0.7], [-1.45, 0.86]]) { pos.push(_p.x + lx * q, y + (Math.abs(q) < 1 ? 0.03 : 0), _p.z + lz * q); const n = 0.92 + ((i * 7 + q * 13) % 5) * 0.015; col.push(c * n, c * n * 1.02, c * n * 1.08); }
      if (i < N && !onVia(s + dS / 2)) for (let k = 0; k < 3; k++) { const a = v0 + k, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      v0 += 4;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const bed = new THREE.Mesh(g, lam(0xd6dbe8, { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); bed.frustumCulled = false; root.add(bed);
    // Schwellen
    const n = Math.floor(L / 0.72), sl = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.12, 0.24), lam(0x5a4636), n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const s = i * L / n; path.at(s, _p); o.position.set(_p.x, site.Gat(s) + 0.07, _p.z); o.rotation.set(0, Math.atan2(_p.hx, _p.hz), 0); o.updateMatrix(); sl.setMatrixAt(i, o.matrix); }
    sl.frustumCulled = false; root.add(sl);
    // Schienen: Kopf (hell) und Steg als Profil entlang der Strecke
    const rp = [], rc = [], ri = []; let b0 = 0;
    const prof = [[-0.035, 0], [0.035, 0], [0.035, -0.045], [0.012, -0.06], [0.012, -0.12], [0.05, -0.13], [-0.05, -0.13], [-0.012, -0.12], [-0.012, -0.06], [-0.035, -0.045]], np = prof.length;
    for (const side of [0.75, -0.75]) {
      for (let i = 0; i <= N; i++) {
        const s = i * dS; path.at(s, _p); const y = railY(s), lx = _p.hz, lz = -_p.hx;
        for (const [px, py] of prof) { rp.push(_p.x + lx * (side + px), y + py, _p.z + lz * (side + px)); const c = py > -0.01 ? 0.92 : 0.42; rc.push(c, c, c * 1.06); }
        if (i < N) for (let k = 0; k < np; k++) { const a = b0 + k, b = b0 + (k + 1) % np, c = a + np, d = b + np; ri.push(a, c, b, b, c, d); }
        b0 += np;
      }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.setIndex(ri); rg.computeVertexNormals();
    const rails = new THREE.Mesh(rg, lam(0xaab2c4, { vertexColors: true, side: THREE.DoubleSide })); rails.frustumCulled = false; root.add(rails);
    // Brücke über die Unterführung: Steinplatte unter dem Gleisbett, beidseits eine Brüstung mit Abdeckung (die Widerlager baut world.js an den Wänden der Mulde)
    { const B = BRIDGE, g = new THREE.Group(), stone = lam(0x7f8493, { flatShading: true }), cap = lam(0xa6abb8), snow = powder(lam(0xf2f6ff)), y = site.Gat(B.s); path.at(B.s, _p);
      g.position.set(_p.x, y, _p.z); g.rotation.y = Math.atan2(_p.hx, _p.hz); root.add(g);   // lokal: z = längs des Gleises, x = quer
      const bx = (w, h, d, m, x, yy, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, yy, z); g.add(o); return o; };
      bx(3.9, 0.55, 2 * B.half, stone, 0, -0.29, 0); bx(4.1, 0.12, 2 * B.half + 0.1, cap, 0, -0.6, 0);
      for (const sd of [-1, 1]) { bx(0.32, 0.55, 2 * B.half, stone, sd * 1.8, 0.27, 0); bx(0.42, 0.1, 2 * B.half + 0.1, cap, sd * 1.8, 0.59, 0); bx(0.36, 0.06, 2 * B.half, snow, sd * 1.8, 0.66, 0); }
      mergeStatic(g, true); }
  }

  // ---------- Wolfswald: dichte Tannen auf der dorfabgewandten Seite (rechts der Fahrtrichtung, außen, bis r ~116 im Dunst), zum Dorf hin nur ein lockerer Saum
  // am Gleis; die Wölfe stehen draußen auf Felsen, vom Fenster aus gut zu sehen. Eigener Zufall; Kollision sofort (die Liste der Hindernisse steht nach dem ersten Bild fest) ----------
  const besides = (s, q) => { path.at(s, _p); return { x: _p.x + _p.hz * q, z: _p.z - _p.hx * q, y: heightAt(_p.x + _p.hz * q, _p.z - _p.hx * q), yaw: Math.atan2(_p.hx, _p.hz) }; };
  const wolfSpots = [[246, -11.5, 'wolfHowl', 2.7], [262, -17, 'wolf', 3.5], [271, -12, 'wolfHowl', 0.3], [277.5, -16.5, 'wolf', -0.6]].map(([s, q, kind, turn]) => ({ ...besides(s, q), kind, turn }));
  for (const b of wolfSpots) blockers.push({ x: b.x, z: b.z, r: 1.9 });
  const firs = [];
  let clearFirs;
  {
      const rnd = rand(1709), avoid = blockers.concat(opts.avoid || []);
      const put = (s, q, h) => { const b = besides(s, q), r = Math.hypot(b.x, b.z), fr = 0.32 * h / 1.35 + 0.15;
        if (r > 116 || path.nearest(b.x, b.z).d < 5.5 || wolfSpots.some((w) => Math.hypot(w.x - b.x, w.z - b.z) < 3.2) || firs.some((t) => Math.hypot(t.x - b.x, t.z - b.z) < 1.6) || avoid.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < (o.r || 0) + fr + 0.4)) return;
        firs.push({ ...b, h, rot: rnd() * 6 }); };
      for (let s = WOLF[0]; s < WOLF[1]; s += 2.1) {
        // außen: dichter Wald in drei lockeren Reihen, nach hinten höher
        for (const [q0, q1, h0, h1, skip] of [[-6, -12, 3, 6, 0.2], [-12, -21, 4, 7.5, 0.25], [-21, -31, 5, 8.5, 0.3]]) { const sk = rnd(), q = q0 + rnd() * (q1 - q0), ds = rnd() * 1.8, h = h0 + rnd() * (h1 - h0); if (sk >= skip) put(s + ds, q, h); }
        // innen (zum Dorf hin): nur ein lockerer Saum dicht am Gleis
        const sk = rnd(), q = 6 + rnd() * 4, ds = rnd() * 1.8, h = 2.6 + rnd() * 2.4; if (sk < 0.5) put(s + ds, q, h);
      }
      // Die Rennstrecke bleibt frei, samt Platz für die Kronen (erst nach dem Würfeln: der übrige Wald steht wie bisher)
      if (opts.trackFree) for (let i = firs.length - 1; i >= 0; i--) if (!opts.trackFree(firs[i].x, firs[i].z, 0.31 * firs[i].h)) firs.splice(i, 1);
      // Tannengruppen auf dem Tunnelberg (nicht im Einschnitt, nicht an Steilstellen)
      { const c = TUN.world(0, 0), steep = (x, z, y) => [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => Math.abs(heightAt(x + dx, z + dz) - y) > 0.8);
        for (let n = 0, got = 0; n < 500 && got < 46; n++) { const a = rnd() * 6.283, d = 4 + Math.sqrt(rnd()) * 30, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, h = 2.2 + rnd() * 3.3, q = TUN.local(x, z), y = heightAt(x, z);
          const J = PLAETZE.sternschanze, u = clamp((x - J.x) * J.dx + (z - J.z) * J.dz, -22, 40);
          if (Math.hypot(x - J.x - J.dx * u, z - J.z - J.dz * u) < 10 || (Math.abs(q.x) > TL / 2 - 2 && Math.abs(q.z) < 9) || steep(x, z, y) || firs.concat(avoid).some((o) => Math.hypot(o.x - x, o.z - z) < 2.2 + (o.r || 0))) continue;
          firs.push({ x, z, y, h, rot: rnd() * 6, hill: true }); got++; } }
      const fir = (seg) => { const parts = []; const tint = (g, c) => { const n = g.toNonIndexed(), col = new THREE.Color(c), arr = new Float32Array(n.attributes.position.count * 3), sh = n.attributes.color?.array; for (let i = 0; i < arr.length; i += 3) { const k = sh ? sh[i] : 1; arr[i] = col.r * k; arr[i + 1] = col.g * k; arr[i + 2] = col.b * k; } n.deleteAttribute('uv'); n.setAttribute('color', new THREE.BufferAttribute(arr, 3)); return n; };
        const cone = (r, h, y, c, v) => [tint(tierGeo(r, h, 6, seg).clone().translate(0, y, 0), c), tint(tierSnow(r, h, 6, v, seg).clone().translate(0, y, 0), 0xe4ecfb)];
        parts.push(new THREE.CylinderGeometry(0.06, 0.09, 0.4, 5).translate(0, 0.2, 0).toNonIndexed()); parts.at(-1).setAttribute('color', new THREE.Float32BufferAttribute(new Array(parts.at(-1).attributes.position.count * 3).fill(0.3), 3));
        parts.push(...cone(0.42, 0.55, 0.55, 0x1d4f36, 0), ...cone(0.33, 0.48, 0.85, 0x22583c, 1), ...cone(0.22, 0.42, 1.12, 0x266040, 2));
        const pos = [], col = []; for (const p of parts) { pos.push(...p.attributes.position.array); col.push(...p.attributes.color.array); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
      const im = new THREE.InstancedMesh(fir(12), lam(0xffffff, { vertexColors: true }), firs.length), o = new THREE.Object3D();
      firs.forEach((f, i) => { o.position.set(f.x, f.y - 0.05, f.z); o.rotation.set(0, f.rot, 0); o.scale.setScalar(f.h / 1.35); o.updateMatrix(); im.setMatrixAt(i, o.matrix); f.block = { x: f.x, z: f.z, r: 0.32 * f.h / 1.35 + 0.15 }; blockers.push(f.block); });
      // Die Wege entstehen erst nach dem Zug: wo einer durch den Saum führt, weicht die Tanne samt Sperrkreis
      const gone = new THREE.Matrix4().makeScale(0, 0, 0);
      clearFirs = (hit) => { firs.forEach((f, i) => { const k = blockers.indexOf(f.block); if (k < 0 || !hit(f.x, f.z, 0.31 * f.h + 0.3)) return; blockers.splice(k, 1); im.setMatrixAt(i, gone); im.instanceMatrix.needsUpdate = true; }); };
      im.computeBoundingSphere(); root.add(nearForest(im, fir(24), fir(6)));
  }

  // ---------- Bahnhof, Viadukt, Tunnel, Signale, Laternen, Wald und Wölfe (Modelle werden nachgeladen) ----------
  const stG = new THREE.Group(); stG.position.set(STA.O.x, 0, STA.O.z); stG.rotation.y = STA.rot; root.add(stG);
  const SN = {};   // benannte Teile des Bahnhofs
  const lampGlows = [], lanterns = [], signals = [], wolves = [], smokeSt = [];
  const M = {}, glowK = { value: 0.62 };
  function fixMats(rootObj) {   // Materialien nach Vertrag des Modellierers
    rootObj.traverse((o) => {
      if (!o.isMesh) return; const n = o.material.name, vc = !!o.geometry.attributes.color, c = o.material.color;
      if (n === 'glass') o.material = M.glass ||= new THREE.MeshLambertMaterial({ color: 0xd8eaff, transparent: true, opacity: 0.13, depthWrite: false });
      else if (n === 'window') o.material = M['window' + vc] ||= new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.6), vertexColors: vc });
      else if (n === 'headlight') o.material = M.head ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff3c4).multiplyScalar(2.6) });
      else if (n === 'fairy') o.material = M['fairy' + vc] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(1.35), vertexColors: vc });
      else if (n === 'signal') o.material = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
      else if (n === 'interior') o.material = M['int' + vc] ||= (() => { const m = new THREE.MeshLambertMaterial({ color: c, vertexColors: vc });   // Innenraum: warm beleuchtet, auch im Tunnel und bei Nacht
        m.onBeforeCompile = (sh) => { sh.uniforms.glowK = glowK; sh.fragmentShader = 'uniform float glowK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.84, 0.62) * glowK;'); };
        m.customProgramCacheKey = () => 'pxInterior'; return m; })();
    });
  }
  let models = { station: false, trackside: false, train: false }, loading = null, sceneryBuilt = false, trainBuilt = false;
  function ensureModels() {
    return loading ||= (async () => {
      try { await loadModels(['station', 'trackside', 'train'].filter((n) => !hasModel(n))); } catch { /* Rückfall */ }
      models = { station: hasModel('station'), trackside: hasModel('trackside'), train: hasModel('train') };
      buildScenery(); buildTrain(); return true;
    })();
  }
  setTimeout(() => ensureModels(), 1200);   // im Hintergrund nachladen: das Dorf ist schon zu sehen (Handy: ~2,6 MB später, nicht beim Start)

  // Die vier Tannen aus trainscenery.py sind Teil des Bahnsteig-Meshs.
  // Nur den Index wechseln, damit der Modellcache und die alte Ansicht intakt bleiben.
  function stationFirs(model) {
    const body = model.getObjectByName('station'), geo = body?.geometry;
    if (!geo?.index) return;
    const sites = [[11.7, -5.3, 2.6], [11.5, -7.4, 2], [-6.25, -6.1, 2.3], [-.8, -7, 1.7]];
    const p = geo.attributes.position, indices = geo.index.array, keep = [];
    const site = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      site[i] = 1 + sites.findIndex(([x, z, h]) =>
        p.getY(i) < h && Math.hypot(p.getX(i) - x, p.getZ(i) - z) < .33 * h);
    }
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      if (site[a] && site[a] === site[b] && site[a] === site[c]) counts[site[a] - 1]++;
      else keep.push(a, b, c);
    }
    if (counts.some(n => n !== 168)) return; // Bei geändertem Modell keine Löcher schneiden.
    const bare = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) bare.setAttribute(name, attr);
    bare.setIndex(keep);
    const apply = active => { body.geometry = active ? bare : geo; };
    winter.onStyle(apply);
    apply(winter.amount.value >= .5);
    const trees = new THREE.Group();
    root.add(trees);
    winter.swap(null, trees);
    for (const [lx, lz, h] of sites) {
      const { x, z } = STA.world(lx, lz);
      winter.plantFir(trees, x, 0, z, h / 3.3, lx);
    }
  }

  function buildScenery() {
    if (sceneryBuilt) return; sceneryBuilt = true;
    // wartende Fahrgäste: eine auf der Bank, einer steht (Kollision: ONDECK bzw. POSTS)
    { const sitter = buildVillager({ coat: 0x7a3f8f, hat: 0xffc83d, scarf: 0x3fbf7f, hair: 0xc9a45a }); sitter.position.set(-12.7, 1.16, -2.82);
      const P = sitter.userData.parts; if (P.legL) { P.legL.rotation.x = -1.45; P.legR.rotation.x = -1.45; } stG.add(sitter);
      const waiter = buildVillager({ coat: 0x2f6fb3, hat: 0xe5484d, scarf: 0xffffff }); waiter.position.set(-7.5, 1.0, -2.75); waiter.rotation.y = 0.35; stG.add(waiter); }
    // Bahnhof
    if (models.station) {
      const m = instance('station'); fixMats(m); stG.add(m);
      if (winter) stationFirs(m);
      { const snow = powder(lam(0xf6f9ff)), heaps = new THREE.Group(); stG.add(heaps); opts.oldSurface?.(heaps);   // Schneehaufen an Treppen, Haus und Bahnsteigrückwand
        [[-26.1, -3, 1.2, 0.95, 0.34], [6, -3.1, 1.3, 1, 0.36], [-6.5, -4.6, 0.9, 1.3, 0.3], [6.6, -4.1, 0.9, 1.1, 0.2], [0.5, -3.9, 1.6, 0.9, 0.34], [2.6, -3.9, 1.5, 0.8, 0.26]].forEach(([x, z, rx, rz, h], i) => { const o = new THREE.Mesh(snowHeap(i), snow); o.position.set(x, -0.02, z); o.scale.set(rx, h, rz); heaps.add(o); }); mergeStatic(heaps); }
      for (const n of ['clock_hour', 'clock_minute', 'station_door', 'smoke_station']) SN[n] = m.getObjectByName(n);
      for (let i = 1; i <= 6; i++) { const l = m.getObjectByName('lamp_' + i); if (l) { const gl = glow(0xffd090, 0.55, 1.5); gl.position.copy(l.position); stG.add(gl); lampGlows.push(gl); } }
      for (const n of ['billboard_text_front', 'billboard_text_back']) { const a = m.getObjectByName(n); if (a) { const t = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.8), boardMat()); t.name = n + '_plane'; a.add(t); SN.boardPlanes = (SN.boardPlanes || 0) + 1; } }
    } else {   // Rückfall: Bahnsteig, Treppen, Häuschen
      const stone = lam(0x8a8f9c), wood = lam(0x8f6038), add = (w, h, d, mat, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); stG.add(o); return o; };
      add(11.2, 1.0, 3.4, stone, 0, 0.5, -1.7);
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) add(0.35, 0.8 - i * 0.2, 2.1, stone, sx * (5.6 + 0.175 + i * 0.35), (0.8 - i * 0.2) / 2, -1.35);
      add(4.2, 3.2, 3.2, wood, -3.1, 1.6, -4.6); const r = add(4.6, 0.3, 3.6, lam(0x7a3a24), -3.1, 3.35, -4.6); r.rotation.z = 0.02;
      add(1.2, 0.8, 0.05, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffcf7a).multiplyScalar(1.5) }), -3.1, 1.6, -2.98);
    }
    // Lichtschein vor dem Bahnhof
    { const pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 4.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffc070, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 1.03, -1.6); stG.add(pool); }
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe0ea, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 4; stG.add(s); smokeSt.push(s); }
    const T = models.trackside ? instance('trackside') : null; if (T) fixMats(T);
    const part = (n) => { const o = T.getObjectByName(n).clone(true); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); return o; };
    // Viadukt: Bögen à 8 m (ARCHES) entlang der Geraden (als Instanzen: ein Zeichenaufruf je Material)
    if (T) {
      const src = part('viaduct'); src.updateMatrixWorld(true); const meshes = []; src.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const o = new THREE.Object3D(), lay = (s) => { path.at(s, _p); o.position.set(_p.x, railY(s), _p.z); o.rotation.set(0, Math.atan2(_p.hx, _p.hz), 0); o.updateMatrix(); return o.matrix; };
      const bent = (s) => { path.at(s - 4, _q); const a = _q.hx, b = _q.hz; path.at(s + 4, _q); return Math.abs(a * _q.hz - b * _q.hx) > 1e-4; }, even = ARCHES.filter((s) => !bent(s));
      for (const me of meshes) {
        const mat = masonry(me.material), im = new THREE.InstancedMesh(me.geometry, mat, even.length);
        even.forEach((s, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(lay(s), me.matrixWorld)));
        im.computeBoundingSphere(); root.add(im);
        // Am Ende läuft das Gleis schon in die Kurve: dort Punkt für Punkt am Gleis entlang gebogen, gerade Stücke würden an der Fuge versetzt stehen
        for (const s of ARCHES.filter(bent)) {
          const g = me.geometry.clone().applyMatrix4(me.matrixWorld), P = g.attributes.position, back = lay(s).clone().invert(), m = new THREE.Mesh(g, mat);
          for (let i = 0; i < P.count; i++) { path.at(s + P.getZ(i), _q); const x = P.getX(i); _v.set(_q.x + _q.hz * x, railY(s) + P.getY(i), _q.z - _q.hx * x).applyMatrix4(back); P.setXYZ(i, _v.x, _v.y, _v.z); }
          m.matrixAutoUpdate = false; m.matrix.copy(lay(s)); g.computeBoundingSphere(); root.add(m);
        }
      }
    } else {
      const stone = lam(0x8a8f9c);
      for (let s = VA0; s <= VA1 + 0.1; s += 8) { path.at(s, _p); const p = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5.4, 1.6), stone); p.position.set(_p.x, railY(s) - 2.9, _p.z); p.rotation.y = Math.atan2(_p.hx, _p.hz); root.add(p); }
      path.at(VM, _p); const d = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.5, VH * 2), stone); d.position.set(_p.x, railY(VM) - 0.45, _p.z); d.rotation.y = Math.atan2(_p.hx, _p.hz); root.add(d);
    }
    // Tunnel: ein einziger Felsmantel aus Code über die ganze Länge (mit Innenröhre), davor und dahinter nur das gemauerte Portal aus dem Modell (mit Tannen und Findlingen)
    {
      const y0 = railY(ST), ends = [[ST - TL / 2, Math.PI], [ST + TL / 2, 0]];
      for (const [s, turn] of ends) {
        path.at(s, _p); const o = T ? part('portal') : new THREE.Mesh(new THREE.BoxGeometry(6, 6, 0.6).translate(0, 3, -0.3), lam(0x59606f));
        o.position.set(_p.x, y0, _p.z); o.rotation.y = Math.atan2(_p.hx, _p.hz) + turn; root.add(o);
      }
      // Innenröhre: Halbkreis auf senkrechten Wänden
      const inner = [[-2.25, -0.25], [-2.25, 2.7]]; for (let i = 1; i < 12; i++) inner.push([-2.25 * Math.cos(Math.PI * i / 12), 2.7 + 2.25 * Math.sin(Math.PI * i / 12)]); inner.push([2.25, 2.7], [2.25, -0.25]);
      const C = (h) => new THREE.Color(h), IN0 = C('#3c3a44'), IN1 = C('#0a0a10');
      {
        const pos = [], col = [], idx = [], n = inner.length, RN = 20, c = new THREE.Color();
        for (let k = 0; k <= RN; k++) { const d = TL * k / RN; path.at(ST - TL / 2 + d, _p); c.copy(IN0).lerp(IN1, Math.min(1, Math.min(d, TL - d) / 4.5 * 1.6));
          for (const [x, y] of inner) { pos.push(_p.x + _p.hz * x, y0 + y, _p.z - _p.hx * x); col.push(c.r, c.g, c.b); } }
        for (let k = 0; k < RN; k++) for (let i = 0; i < n - 1; i++) { const a = k * n + i, b = a + 1, d = a + n, e = d + 1; idx.push(a, b, d, b, e, d); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
        root.add(new THREE.Mesh(g, lam(0xffffff, { vertexColors: true })));
      }
      // Die Kuppe ist Teil des Bodens (world.js). Hier nur, was er nicht kann: Boden in der Röhre und der Schnee direkt über den Öffnungen
      const floor = (x, z) => site.ground(x, z, site.natural(x, z)), top = (x, z) => site.cover(x, z, floor(x, z));
      const strip = (d0, d1, nd, half, nz, at, mat) => { const pos = [], uv = [], idx = [], m = nz + 1;
        for (let i = 0; i <= nd; i++) for (let j = 0; j <= nz; j++) { const w = TUN.world(d0 + (d1 - d0) * i / nd, -half + 2 * half * j / nz); pos.push(w.x, at(w), w.z); uv.push((w.x + 220) / 440, 1 - (w.z + 220) / 440); }
        for (let i = 0; i < nd; i++) for (let j = 0; j < nz; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, c, b, d, c); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); root.add(new THREE.Mesh(g, mat)); };
      strip(-TL / 2, TL / 2, 30, 2.6, 2, (w) => floor(w.x, w.z) - 0.04, groundMat);
      const E = TL / 2 + 0.01;
      for (const e of [-1, 1]) strip(e * (TL / 2 - 0.8), e * TL / 2, 2, 3, 12, (w) => top(w.x, w.z) + 0.02, groundMat);
      // Portale: dunkle Felswand vom Gewölbe bis an die Schneekante, davor runde Findlinge mit Schneehauben
      const rnd = rand(4242), boulders = [];
      for (const e of [-1, 1]) {
        const NS = 40, W0 = 10.6, pos = [], idx = [];
        for (let j = 0; j <= NS; j++) { const lz = -W0 + 2 * W0 * j / NS, a = Math.abs(lz), w = TUN.world(e * TL / 2, lz), o = TUN.world(e * E, lz);
          const t = top(w.x, w.z), lo = Math.min(t, a < 2.25 ? y0 + 2.7 + Math.sqrt(Math.max(0, 2.25 * 2.25 - a * a)) : top(o.x, o.z) - 0.4);
          const bare = a > 3 && t - top(o.x, o.z) < 0.4;   // neben dem Einschnitt: ganz unter den Schnee
          pos.push(w.x, bare ? t - 0.7 : lo, w.z, w.x, bare ? t - 0.6 : t - 0.12, w.z);
          if (j) { const k = j * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        root.add(new THREE.Mesh(g, lam(0x6a7390, { side: THREE.DoubleSide })));
        for (let lz = -8.4; lz <= 8.4; lz += 1.05) { const a = Math.abs(lz), w = TUN.world(e * TL / 2, lz), o = TUN.world(e * (TL / 2 + 0.6), lz), t = top(w.x, w.z), lo = a < 3 ? y0 + 5.3 : top(o.x, o.z);
          for (let y = lo + 0.3; y < t + 0.1; y += 0.9) { const s = 0.6 + rnd() * 0.4, p = TUN.world(e * (TL / 2 + 0.05 + rnd() * 0.25), lz + (rnd() - 0.5) * 0.4);
            boulders.push({ x: p.x, y: Math.min(y + (rnd() - 0.5) * 0.3, t - 0.2), z: p.z, sx: s, sy: s * (0.65 + rnd() * 0.2), sz: s * 0.7, rot: [(rnd() - 0.5) * 0.6, rnd() * 6, (rnd() - 0.5) * 0.6] }); } }
      }
      { const im = new THREE.InstancedMesh(rock.geometry, rock.material, boulders.length), o = new THREE.Object3D();
        boulders.forEach((b, i) => { o.position.set(b.x, b.y, b.z); o.rotation.set(...b.rot); o.scale.set(b.sx, b.sy, b.sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
        im.computeBoundingSphere(); root.add(im); }
    }
    // Signale an beiden Bahnhofsenden (rechts der Fahrtrichtung), Laternen an Bahnhof, Viadukt und Tunnel
    for (const s of [S_ST - 24, S_ST + 24]) {
      const b = besides(s, -2.6), g = T ? part('signal') : new THREE.Group(); g.position.set(b.x, b.y, b.z); g.rotation.y = b.yaw + Math.PI; root.add(g);
      const arm = g.getObjectByName?.('signalArm'), lampM = g.getObjectByName?.('signalLamp'); const gl = glow(0xff4a3a, 0.6, 0.9); gl.position.set(0, 2.62, 0.2); g.add(gl);
      signals.push({ g, arm, lamp: lampM, gl, s, go: 0 });
    }
    for (const [s, q] of [[S_ST - 12, -2.7], [S_ST + 12, -2.7], [VA0 - 2, 2.7], [VA0 - 2, -2.7], [VA1 + 2, 2.7], [VA1 + 2, -2.7], [ST - TL / 2 - 3, -3.0], [ST + TL / 2 + 3, -3.0]]) {
      const b = besides(s, q), g = T ? part('lantern') : new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.4, 0.15).translate(0, 0.7, 0), lam(0x2a2a33)); g.position.set(b.x, b.y, b.z); g.rotation.y = b.yaw; root.add(g);
      const gl = glow(0xffc870, 0.7, 1.4); gl.position.set(b.x, b.y + 1.13, b.z); root.add(gl); lanterns.push(gl);
      if (s === S_ST - 12 || s === S_ST + 12) { opts.oldSurface?.(g); opts.oldSurface?.(gl); }
    }
    // Wölfe auf verschneiten Felsen (Plätze stehen schon fest, siehe wolfSpots)
    { const rock = lam(0x7b84a0), snowM = powder(lam(0xf4f8ff));
      for (const b of wolfSpots) {
        const g = new THREE.Group(); g.position.set(b.x, b.y, b.z); g.rotation.y = b.yaw + b.turn; root.add(g);
        const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 0), rock); rk.scale.set(1.4, 0.6, 1.1); rk.position.y = 0.25; g.add(rk);
        const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), snowM); cap.scale.set(1.3, 0.25, 1.0); cap.position.y = 0.72; g.add(cap);
        const w = T ? part(b.kind) : new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 1.5).translate(0, 0.6, 0), lam(0x6a6f7c)); w.position.y = 0.78; g.add(w);
        const eyes = []; for (const ex of [-0.07, 0.07]) { const e = glow(0xffe28a, 0.0, 0.16); e.position.set(ex, b.kind === 'wolfHowl' ? 1.95 : 1.62, b.kind === 'wolfHowl' ? 0.55 : 0.85); g.add(e); eyes.push(e); }
        wolves.push({ g, eyes, howl: b.kind === 'wolfHowl', x: b.x, z: b.z, t: Math.random() * 6 });
      } }
    opts.onBuilt?.();
  }

  // ---------- Werbetafel am Bahnhof: große Fahrt zum Nordpol, Rundfahrten ums Dorf (Tage aus der Freischaltung, setUnlock); ab dem Nordpol-Tag „heute“ ----------
  // Sie ist der einzige Hinweis am Bahnhof, der die Fahrten ausdrücklich nennt (sonst gibt es nur schlichte Schilder ohne Thema).
  let boardDay = null, boardM = null, boardKey = '';
  const U = { village: 6, northPole: 24, villageOpen: true, npOpen: false, locked: false };   // Stand der Freischaltung (setUnlock)
  function boardMat() {
    if (!boardM) { const c = document.createElement('canvas'); c.width = 2048; c.height = 800; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      boardM = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.92, 0.92, 0.92) }); paintBoard(); }
    return boardM;
  }
  function paintBoard() {
    if (!boardM) return; const now = U.npOpen, key = [now, U.villageOpen, U.village, U.northPole].join(); if (key === boardKey) return; boardKey = key;
    const c = boardM.map.image, g = c.getContext('2d'), W = c.width, H = c.height, serif = 'Georgia, "Times New Roman", serif';
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1b46'); bg.addColorStop(1, '#1d2f6a'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const rnd = rand(24); g.fillStyle = '#ffffff';   // Sternenhimmel und Schneeflocken
    for (let i = 0; i < 140; i++) { const x = rnd() * W, y = rnd() * H, r = 1.5 + rnd() * 3.5; g.globalAlpha = 0.25 + rnd() * 0.45; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    const star = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
    const text = (str, y, size, col, { font = serif, weight = 'bold', stroke = '#07102a', max = W - 120 } = {}) => {
      g.font = weight + ' ' + size + 'px ' + font; let s = size; while (g.measureText(str).width > max && s > 20) { s -= 4; g.font = weight + ' ' + s + 'px ' + font; }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = s * 0.14; g.strokeStyle = stroke; g.strokeText(str, W / 2, y); g.fillStyle = col; g.fillText(str, W / 2, y); return g.measureText(str).width;
    };
    const np = longDate(U.northPole), vil = longDate(U.village);
    const w = text('PolarXpress', 84, 92, '#ffd66b'); star(W / 2 - w / 2 - 66, 80, 32, '#ffd66b'); star(W / 2 + w / 2 + 66, 80, 32, '#ffd66b');
    text(now ? 'Heute: Große Fahrt zum Nordpol!' : 'Große Fahrt zum Nordpol', 232, 168, '#ffffff');
    // rotes Band mit dem Datum (bzw. „Jetzt einsteigen“)
    const by = 408, bh = 160; g.fillStyle = '#b3161f'; g.beginPath(); g.moveTo(150, by - bh / 2); g.lineTo(W - 150, by - bh / 2); g.lineTo(W - 100, by); g.lineTo(W - 150, by + bh / 2); g.lineTo(150, by + bh / 2); g.lineTo(100, by); g.closePath(); g.fill();
    g.strokeStyle = '#ffd66b'; g.lineWidth = 8; g.stroke();
    text(now ? 'Jetzt einsteigen – der Weihnachtsmann wartet!' : 'am ' + np + '!', by + 4, now ? 104 : 140, '#fff4d6', { stroke: '#5a0a0f', max: W - 380 });
    text(now || U.villageOpen ? 'Rundfahrten ums Dorf: jeden Tag hier am Bahnhof' : 'Rundfahrten ums Dorf: täglich ab ' + vil, 568, 84, '#cfe0ff', { weight: '600' });
    // unterer Streifen (vom Bahnsteig aus oft hinter den Bänken): nur Verzierung – verschneite Hügel mit Tannen
    g.fillStyle = '#e8eefc'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 32) g.lineTo(x, 700 + Math.sin(x * 0.006) * 26 + Math.sin(x * 0.017) * 10); g.lineTo(W, H); g.closePath(); g.fill();
    for (let i = 0; i < 14; i++) { const x = 60 + i * 148 + (rnd() - 0.5) * 50, y = 708 + Math.sin(x * 0.006) * 26, h = 60 + rnd() * 40; g.fillStyle = '#1f5c3c'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x - h * 0.38, y); g.lineTo(x + h * 0.38, y); g.closePath(); g.fill(); }
    boardM.map.needsUpdate = true;
  }

  // ---------- Der Zug ----------
  const vehicles = [], cars = [];
  const SEATS = [[1.06, 3.16, -1], [1.06, 2.09, 1], [-1.06, 3.16, -1], [-1.06, 2.09, 1], [1.06, 1.41, -1], [1.06, 0.34, 1], [-1.06, 1.41, -1], [-1.06, 0.34, 1], [1.06, -0.34, -1], [1.06, -1.41, 1], [-1.06, -0.34, -1], [-1.06, -1.41, 1], [1.06, -2.09, -1], [1.06, -3.16, 1], [-1.06, -2.09, -1], [-1.06, -3.16, 1]];
  const trainG = new THREE.Group(); trainG.visible = false; root.add(trainG);
  const steam = []; for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xe8ecf4, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; s.userData = { life: 0, v: new THREE.Vector3(), sc: 1 }; scene.add(s); steam.push(s); }
  let steamI = 0;
  const puff = (p, vx, vy, vz, sc = 1, life = 1) => { const s = steam[steamI++ % steam.length]; s.position.copy(p); s.userData.v.set(vx, vy, vz); s.userData.life = life; s.userData.l0 = life; s.userData.sc = sc; s.visible = true; };
  let headGlow = null, headPool = null, mugT = null, mugBase = null;
  const conductorPos = new THREE.Vector3(), conductorFig = { name: 'Schaffner', g: { position: conductorPos }, snowman: false };
  const crew = {};
  function fallbackVehicle(c) {
    const g = new THREE.Group(), red = lam(0x8e1d26), blk = lam(0x1b1b22), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    if (c.n === 'loco') { add(new THREE.CylinderGeometry(0.9, 0.9, 5.4, 14).rotateX(Math.PI / 2), blk, 0, 1.9, 0.9); add(new THREE.BoxGeometry(2.6, 2.4, 2.2), red, 0, 2.2, -2.8); const h = add(new THREE.CircleGeometry(0.25, 12), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), 0, 3.04, 3.62); h.name = 'headlight'; }
    else if (c.n === 'tender') add(new THREE.BoxGeometry(2.6, 2.0, 4.4), blk, 0, 1.6, 0);
    else { add(new THREE.BoxGeometry(3.1, 0.1, 9.8), lam(0x6a4a30), 0, 0.75, 0); const shell = add(new THREE.BoxGeometry(3.1, 2.4, 9.8), lam(0xd8b48a, { side: THREE.BackSide }), 0, 2.0, 0); shell.name = 'interior_fb'; add(new THREE.BoxGeometry(3.2, 0.3, 10), red, 0, 3.3, 0); }
    for (const [i, z] of [[1, 2.9], [2, -2.9]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.15, 10).rotateZ(Math.PI / 2), blk); w.name = 'wheel_fb_' + i; w.position.set(0, 0.3, z); g.add(w); }
    return g;
  }
  function buildTrain() {
    if (trainBuilt) return; trainBuilt = true;
    const T = models.train ? instance('train') : null;
    for (const c of CONSIST) {
      const g = new THREE.Group(); g.rotation.order = 'YXZ'; trainG.add(g);
      let m; if (T) { m = T.getObjectByName(c.n).clone(true); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); } else m = fallbackVehicle(c);
      fixMats(m); g.add(m);
      const v = { ...c, g, m, wheels: [], inner: [], doors: {}, rods: {}, node: (n) => m.getObjectByName(n) };
      m.traverse((o) => { if (/^wheel_/.test(o.name)) v.wheels.push({ o, r: Math.max(0.25, o.position.y), x0: o.rotation.x }); if (/^(interior|fitting)_/.test(o.name)) v.inner.push(o); if (/^sidedoor_left/.test(o.name)) v.doors.left = o; });
      if (c.n === 'loco') { v.rods.l = v.node('rod_left'); v.rods.r = v.node('rod_right'); for (const k of ['l', 'r']) if (v.rods[k]) v.rods[k].userData.p0 = v.rods[k].position.clone(); v.drive = v.node('wheel_loco_drive1'); v.whistle = v.node('whistle'); }
      if (c.car !== undefined) {   // Fahrgäste, Schaffner, Kakao-Wirt
        v.seats = (c.car === 0 ? SEATS : c.car === 1 ? SEATS.slice(8) : []).map(([x, z, f]) => ({ x, z, f, who: null }));
        cars[c.car] = v;
      }
      vehicles.push(v);
    }
    const loco = vehicles[0];
    headGlow = glow(0xfff1c0, 0.0, 2.6); headPool = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 10), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xfff1c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    headPool.rotation.x = -Math.PI / 2; headPool.position.set(0, 0.05, 9.5); loco.g.add(headPool); headGlow.position.set(0, 3.04, 3.75); loco.g.add(headGlow);
    // Fahrgäste (singen im Personenwagen), Schaffner mit Mütze, Kakao-Wirt hinter der Theke
    const sit = (v, i, colors) => { const f = buildVillager(colors), st = v.seats[i]; st.who = f; f.position.set(st.x - Math.sign(st.x) * 0.02, 0.94, st.z - st.f * 0.06); f.rotation.y = st.f > 0 ? 0 : Math.PI; const P = f.userData.parts; if (P.legL) { P.legL.rotation.x = -1.45; P.legR.rotation.x = -1.45; } if (P.armL) { P.armL.rotation.x = -0.5; P.armR.rotation.x = -0.5; } v.m.add(f); v.inner.push(f); return f; };
    crew.passengers = [sit(cars[0], 5, { coat: 0x2f6fb3, hat: 0xffc83d, scarf: 0xffffff, hair: 0x6a4a30 }), sit(cars[0], 6, { coat: 0xc2587a, hat: 0x3fbf7f, scarf: 0xffc83d, hair: 0xc9a45a }), sit(cars[0], 11, { coat: 0x2f9e66, hat: 0xe5484d, scarf: 0xffffff }), sit(cars[1], 1, { coat: 0xd98b2b, hat: 0x4a8bff, scarf: 0xe5484d })];
    crew.singers = crew.passengers.slice(0, 3);
    const cond = buildVillager({ coat: 0x1d2a5a, hat: 0x1d2a5a, scarf: 0xc4262e, hair: 0x3a2a20, noHat: true });
    { const head = cond.userData.parts.head; // Schaffnermütze statt Zipfelmütze (noHat)
      const cap = new THREE.Group(); cap.position.set(0, 0.26, 0); (head || cond).add(cap);   // sitzt auf dem Kopf (Kopfkugel r 0.2), nicht im Gesicht
      const navy = lam(0x1d2a5a), gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe8b13a).multiplyScalar(1.1) });
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.16, 18), navy); c1.position.y = 0.04; cap.add(c1);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.202, 0.035, 18), gold); band.position.y = -0.01; cap.add(band);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 14, 1, false, -Math.PI / 2, Math.PI), lam(0x111118)); visor.position.set(0, -0.03, 0.18); visor.scale.set(1.3, 1, 0.9); cap.add(visor);
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.01), gold); badge.position.set(0, 0.04, 0.2); cap.add(badge); }
    cond.scale.setScalar(1.05); crew.cond = cond; crewOnBoard();
    const server = buildVillager({ coat: 0xffffff, hat: 0xc4262e, scarf: 0x8a5a2a, hair: 0x3a2a20 }); server.position.set(1.22, 0.8, 1.7); server.rotation.y = -Math.PI / 2; cars[1].m.add(server); cars[1].inner.push(server); crew.server = server;
    // Bühnen an den Wagenenden: zwischen den Wagen offen (Durchgang mit Übergangsblechen), an den Zugenden geschlossen (Geländer)
    for (const [ci, front, back] of [[0, 'balcony_front_closed_car', 'balcony_back_open_car'], [1, 'balcony_front_open_choco', 'balcony_back_open_choco'], [2, 'balcony_front_open_sleeper', 'balcony_back_closed_sleeper']]) {
      cars[ci]?.m.traverse((o) => { if (/^balcony_(front|back)_(open|closed)_(car|choco|sleeper)$/.test(o.name)) o.visible = o.name === front || o.name === back; });
    }
    // Becher
    if (models.train) { mugT = T.getObjectByName('mug').clone(true); mugT.position.set(0, 0, 0); } else { mugT = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.11, 12).translate(0, 0.055, 0), lam(0xc4262e)); }
    fixMats(mugT); mugT.visible = false; scene.add(mugT);
    const foamMat = lam(0x5a3018);
    mugBase = mugT.clone(true); { const f = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), foamMat); f.rotation.x = -Math.PI / 2; f.position.y = 0.095; mugBase.add(f); }   // Vorlage für abgestellte Becher
    const foam = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), foamMat); foam.rotation.x = -Math.PI / 2; foam.position.y = 0.095; mugT.add(foam); crew.foam = foam;
    const mugSteam = glow(0xffffff, 0, 0.12); mugSteam.material.blending = THREE.NormalBlending; mugSteam.position.y = 0.16; mugT.add(mugSteam); crew.mugSteam = mugSteam;
    placeTrain(R.sL); showInterior(false); doors(false);
  }

  // Zug auf die Strecke setzen: jedes Fahrzeug an zwei Punkten (folgt den Bögen)
  function placeTrain(sL) {
    const tr = R.route?.track || baseTrack;
    for (const v of vehicles) {
      const s = sL + v.off; tr.at(s + v.h, _p); tr.at(s - v.h, _q); const yf = tr.railY(s + v.h), yb = tr.railY(s - v.h);
      v.g.position.set((_p.x + _q.x) / 2, (yf + yb) / 2, (_p.z + _q.z) / 2); v.g.rotation.set(-Math.atan2(yf - yb, 2 * v.h), Math.atan2(_p.x - _q.x, _p.z - _q.z), 0); v.g.updateMatrixWorld(true);
      v.yaw = v.g.rotation.y; v.s = s;
    }
  }
  function spin(ds) {   // Räder und Treibstangen
    for (const v of vehicles) for (const w of v.wheels) w.o.rotation.x += ds / w.r;
    const lo = vehicles[0]; if (lo?.drive && lo.rods.l) { const th = lo.drive.rotation.x, c = Math.cos(th) - 1, sn = Math.sin(th); const l = lo.rods.l, r = lo.rods.r, a = l.userData.p0, b = r.userData.p0; l.position.set(a.x, a.y - 0.27 * c, a.z - 0.27 * sn); r.position.set(b.x, b.y + 0.27 * sn, b.z - 0.27 * c); }
  }
  let interiorOn = null;
  function showInterior(on) { if (on === interiorOn) return; interiorOn = on; for (const v of vehicles) for (const o of v.inner) o.visible = on; }
  let doorsOpen = null;
  function doors(open) { if (open === doorsOpen) return; doorsOpen = open; for (const c of cars) if (c?.doors.left) c.doors.left.visible = !open; if (open !== null && trainG.visible) audio?.from?.('wagentuer', cars[0]?.g, () => audio.door()); }

  // ---------- Zustand der Fahrt ----------
  // state: away (unsichtbar) · arriving · waiting (Türen offen) · boarding · ride · arrived · stopping (vorzeitig aussteigen) · return (leer zurück) · leaving (leer davon)
  const R = { next: 'dorf', state: 'away', sL: STOP - 110, v: 0, t: 0, idle: 0, check: 0, whistled: 0, braked: false, u: 0, route: null, safeS: null, lastSight: -1, chuff: 0, clack: 0, departT: 0 };
  // ROUTE: Eine Route beschreibt eine Fahrt. start = Lok-Position am Abfahrtsbahnsteig, len = Fahrstrecke bis zum Halt, speed(sMid) = Wunschtempo,
  // sights = Ansagen, scene = null (Dorfszene). Ein weiteres Ziel (Nordpol) bekommt eine eigene Route mit eigener Strecke (path/railY) und ggf. eigener
  // Szene; ride() übernimmt nur die gewählte Route (siehe Bericht). Die Dorfrunde fährt einmal ganz herum und hält wieder am Bahnhof.
  const baseTrack = { at: (s, o) => path.at(s, o), railY, len: L };
  const routes = {
    dorf: { id: 'dorf', name: 'Rund ums Dorf', emoji: '🔁', start: STOP, len: L, cruise: 6.5, sights: SIGHTS, track: baseTrack, available: () => true,
      speed(sMid) { let v = this.cruise; for (const g of SIGHTS) if (g.slow) { const [a, b, sp] = g.slow, d = sMid - a, e = b - sMid; if (d > -15 && e > -15) v = Math.min(v, sp + (this.cruise - sp) * Math.min(1, Math.max(0, -Math.min(d, e)) / 15)); } return v; } },
  };
  const IN = { on: false, car: 0, x: 0, z: 0, vx: 0, vz: 0, seat: null, bed: null, sleep: 0, bob: 0, stride: 0, enter: 0, from: new THREE.Vector3(), mug: 0, sips: 0, order: 0, lastYaw: 0 };
  let sing = null, sungJoin = false, tunnelK = 0, ticketT = 0;
  const lights = []; scene.traverse((o) => { if (o.isHemisphereLight || o.isDirectionalLight) lights.push({ o, base: o.intensity }); });

  const stationXZ = STA.world(0, -1.7);
  const distStation = () => Math.hypot(player.x - stationXZ.x, player.z - stationXZ.z);
  const busyOther = () => !canStart();
  const boardThings = [0, 1, 2].map((ci) => { const t = { x: 1e5, z: 1e5, see: { x: 1e5, z: 1e5 }, w: 1.2, r: 1.5, label: '🚂 Einsteigen', action: () => board(ci) }; things.push(t); return t; });
  function doorWorld(ci) { const v = cars[ci], z = ci === 0 ? -3.91 : 3.91; return v.g.localToWorld(_v.set(1.7, 0.8, z)); }
  function setBoardThings(on) {
    for (const [ci, t] of boardThings.entries()) { if (!on || !cars[ci] || at !== villageStop) { t.x = t.z = 1e5; continue; } const d = doorWorld(ci); t.see.x = d.x; t.see.z = d.z; const w = at.board(d); t.x = w.x; t.z = w.z; }
  }

  // Halt: wo der Zug gerade steht. Der Dorfbahnhof ist der Normalfall; ein anderes Ziel (Nordpol) bringt seinen eigenen Halt mit (api.halt):
  // spot() = Ausstiegsstelle, board(p) = Stelle für den Einsteigen-Knopf vor der Tür p (Dorf: Knöpfe in things; fremde Halte zeigen ihn selbst),
  // crew(c) = Schaffner auf den Bahnsteig stellen, hold = Zug fährt nie leer davon, route = Route der nächsten Abfahrt, boardText/arrivedText = Anzeige
  const villageStop = { id: 'dorf', hold: false, spot: () => platformSpot(), board: (p) => { const q = STA.local(p.x, p.z); return STA.world(q.x, -0.75); },
    crew: (c) => { stG.add(c); const dz = STA.local(doorWorld(0).x, doorWorld(0).z).x; c.position.set(dz - 1.1, 1.0, -0.9); c.rotation.y = -Math.PI / 2 - 0.5; } };
  let at = villageStop, stage = null;   // stage: andere Szene, in der der Zug gerade fährt (null = Dorf)
  function stageTo(sc) {   // Zug samt Dampf und Becher in eine andere Szene umhängen (eigene Welt eines Ziels) bzw. zurück ins Dorf
    if ((sc || null) === stage) return; stage = sc || null; const t = stage || scene;
    t.add(trainG); for (const s of steam) t.add(s); if (mugT) t.add(mugT);
  }
  // Pfiffe, die der Zug von selbst macht, hört man nur im Dorf: wer z. B. mit dem Schneemobil am Nordpol ist, ist weit weg
  const hoot = (v) => { if (camera.position.distanceTo(vehicles[0].g.position) < 400) audio?.from?.('lok', vehicles[0].g, () => audio.whistle(v)); };
  function startArrival() {
    if (!trainBuilt || U.locked) return;   // noch nicht freigeschaltet: es kommt kein Zug
    clearMugs(); R.state = 'arriving'; R.sL = STOP - 121; R.v = 9; R.whistled = 0; R.braked = false; trainG.visible = true; placeTrain(R.sL); doors(false); crewOnBoard(); hoot(0.5); R.whistled = 1;
    onThing?.('train-coming');
  }
  function crewOnBoard() { const c = crew.cond; if (!c) return; cars[0].m.add(c); c.position.set(0.62, 0.8, 3.85); c.rotation.y = Math.PI - 0.5; }   // neben der Stirntür (der Weg zur Bühne bleibt frei)
  function crewOnPlatform() { const c = crew.cond; if (!c) return; at.crew(c); }
  function arrive() {
    R.state = R.state === 'ride' ? 'arrived' : 'waiting'; R.v = 0; R.sL = STOP; placeTrain(R.sL); doors(true); audio?.from?.('lok', vehicles[0].g, () => audio.hiss(0.8)); R.idle = 0;
    if (R.state === 'waiting') { crewOnPlatform(); setTimeout(() => { if (R.state === 'waiting' && crew.cond && at === villageStop) { say(conductorFig, 'Alle einsteigen! 🚂'); audio?.from?.('schaffner', conductorPos, () => audio.trill()); onThing?.('train-arrive', { holes: S.holes, word: WORD }); } }, 600);
      if (!U.npOpen) setTimeout(() => { if (R.state === 'waiting' && crew.cond && at === villageStop && !U.npOpen) say(conductorFig, 'Und merkt euch den ' + longDate(U.northPole) + ': Da geht es auf große Fahrt zum Nordpol! Steht groß auf der Tafel. 🎅'); }, 3400); }
  }
  // zurück auf Anfang (Unterbrechung an einem fremden Ziel): Zug weg, Dorfstrecke, wer drin sitzt, steht auf dem Dorfbahnsteig
  function goHome() {
    if (IN.on) leaveTrain(platformSpot());
    stageTo(null); at = villageStop; R.route = null; R.state = 'away'; R.v = 0; R.u = 0; R.sL = STOP - 110; R.check = 3; R.braked = false; R.ann = null;
    trainG.visible = false; doors(false); crewOnBoard(); setBoardThings(false); clearMugs(); paint(true); api.onHome?.();
  }
  const foreign = () => at !== villageStop || !!R.route?.foreign || !!stage;
  function board(ci) {
    if (U.locked || IN.on || !cars[ci] || !(R.state === 'waiting' || R.state === 'arrived') || !canStart()) return;
    onStart(); setPrompt(null); IN.on = true; IN.car = ci; IN.x = 1.0; IN.z = ci === 0 ? -3.85 : 3.85; IN.vx = IN.vz = 0; IN.seat = null; IN.enter = 0.7; IN.from.copy(camera.position);
    player.yaw = cars[ci].yaw + Math.PI / 2 + (ci === 0 ? 0.6 : -0.6); player.pitch = -0.05; IN.lastYaw = cars[ci].yaw;
    camera.near = 0.06; camera.updateProjectionMatrix(); document.body.classList.add('train'); setBoardThings(false); crewOnBoard();
    R.state = 'boarding'; R.t = 0; audio?.woodStep?.(0.6); onThing?.('train-board', { first: !S.rides, holes: S.holes }); paint(true);
  }
  function depart() { doors(false); audio?.from?.('schaffner', conductorPos, () => audio.trill()); R.state = 'ride'; R.u = 0; { const id = at.route || R.next, r = routes[id]; R.route = r && (r.hidden || r.available()) ? r : routes.dorf; } R.route.onDepart?.(api); R.lastSight = -1; R.v = 0; say(conductorFig, R.route.departText || 'Abfahrt! 🚂💨'); setTimeout(() => audio?.whistle?.(1), 700); onThing?.('train-depart'); }
  function punch() {
    S.rides++; const before = S.holes; if (S.holes < WORD.length) S.holes++; save();
    audio?.punch?.(); say(conductorFig, S.holes > before ? 'Knips! ✂️ Ein „' + WORD[S.holes - 1] + '“ für deine Fahrkarte.' : 'Knips! ✂️ Schon wieder du – wie schön!');
    showTicket(S.holes > before ? S.holes - 1 : -1, 5200);
    onThing?.('train-punch', { letter: S.holes > before ? WORD[S.holes - 1] : null, n: S.holes, word: WORD, done: S.holes >= WORD.length, justDone: S.holes > before && S.holes === WORD.length, rides: S.rides });
  }
  // Aussteigen: am Bahnsteig (Tür) oder unterwegs (Zug bremst bis zu einer sicheren Stelle, man steigt links aus)
  const safeAt = (s) => { const w = (((s % L) + L) % L); return !(Math.abs(w - VM) < VH + 6) && !(Math.abs(w - BRIDGE.s) < BRIDGE.half + 6) && !(Math.abs(w - ST) < TL / 2 + 8) && !(Math.abs(w - S_ST) < 22); };
  function getOff(quiet = false) {
    if (!IN.on) return false;
    if (IN.bed) getUp();
    if (R.state === 'arrived' || R.state === 'boarding' || R.state === 'waiting') { if (quiet && foreign()) { goHome(); return true; } leaveTrain(at.spot()); if (R.state !== 'waiting') R.state = 'waiting'; R.idle = 0; crewOnPlatform(); if (!quiet) onThing?.('train-exit', { early: false, stop: at.id }); return true; }
    if (quiet) { if (foreign()) { goHome(); return true; } leaveTrain(platformSpot()); R.state = 'return'; return true; }
    if (R.state === 'ride' && R.route?.foreign) { onThing?.('train-stopping', { foreign: true }); return true; }   // fremde Strecke: nur am Bahnhof aussteigen
    if (R.state === 'ride') {
      const off = CONSIST[IN.car + 2].off, ok = (sl) => safeAt(sl + off - 5.5) && safeAt(sl + off + 5.5);
      let sl = R.sL + Math.max(3, R.v * R.v / 2.4); for (let i = 0; i < 90 && !ok(sl); i++) sl += 2;
      if (R.u + (sl - R.sL) > (R.route?.len ?? L) - 2) { onThing?.('train-stopping', { station: true }); return true; }   // gleich am Bahnhof: dort aussteigen
      R.safeS = sl; R.state = 'stopping'; onThing?.('train-stopping', { soon: ok(R.sL) }); paint(true); return true;
    }
    return false;
  }
  function platformSpot() { const p = STA.world(0.9, -1.0); return { x: p.x, z: p.z, yaw: STA.rot, fl: 1.0 }; }   // Blick vom Gleis weg
  function leaveTrain(pos) {
    mugOnLeave(); IN.on = false; IN.seat = null; IN.bed = null; lids(null); IN.mug = 0; IN.order = 0; IN.pour = false; IN.emptyAfter = 0; if (mugT) mugT.visible = false; endSong();
    player.x = pos.x; player.z = pos.z; player.yaw = pos.yaw; player.pitch = -0.05; player.vx = player.vz = 0; player.jy = player.vy = 0; fl = pos.fl || 0; flS = fl;
    camera.near = 0.25; camera.updateProjectionMatrix(); document.body.classList.remove('train', 'tr-sit'); setPrompt(null); prompt = null; paint(true); lightK(0);
  }
  function exit(quiet = true) { if (!IN.on) return; getOff(quiet); }

  // ---------- jedes Bild ----------
  let fl = 0, flS = 0;   // Bodenhöhe (Bahnsteig/Treppe) unter dem Spaziergänger, roh und geglättet
  const api = { speed: 1 };
  function update(dt, blocked) {
    if (!trainBuilt) { if (distStation() < 45) ensureModels(); return; }
    const k = api.speed * (asleep() ? SLEEP_FAST : 1); for (let i = 0; i < k; i++) step(dt, blocked);
    // im Schlaf rast die Fahrt: statt der Geräusche im Zeitraffer nur ein ruhiges Schienenklopfen im Echtzeit-Takt
    if (asleep() && R.v > 1 && (R.lull = (R.lull || 0) - dt) < 0) { R.lull = 1.6; audio?.clack?.(0.35); }
    // Sichtbarkeit: Innenraum nur aus der Nähe; Dampf
    if (trainG.visible) { const cv = vehicles[2].g.position; showInterior(IN.on || Math.hypot(camera.position.x - cv.x, camera.position.z - cv.z) < 45); }
    for (const s of steam) { if (!s.visible) continue; const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; } const a = 1 - u.life / u.l0; s.position.addScaledVector(u.v, dt); u.v.multiplyScalar(1 - dt * 0.6); s.scale.setScalar(u.sc * (0.5 + a * 2.2)); s.material.opacity = Math.min(1, u.life * 1.5) * 0.55 * (1 - a * 0.5); }
    const t = performance.now() / 1000;
    for (const g of lanterns) g.material.opacity = 0.62 + Math.sin(t * 7 + g.position.x) * 0.05;
    for (let i = 0; i < smokeSt.length; i++) { const s = smokeSt[i], ph = (t * 0.15 + s.userData.ph) % 1; s.position.set(-4.4 + ph * 0.5, 5.6 + ph * 2.4, -5.35); s.scale.setScalar(0.4 + ph * 1.2); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.38; }
    if ((R.clk = (R.clk || 0) - dt) < 0 && SN.clock_hour) { R.clk = 10; const d = new Date(), h = d.getHours() % 12 + d.getMinutes() / 60; SN.clock_hour.rotation.z = -h / 12 * Math.PI * 2; SN.clock_minute.rotation.z = -d.getMinutes() / 60 * Math.PI * 2; }
    // Wölfe: Augen glimmen in der Nähe; heulen nur, wenn man im Zug am Wolfswald vorbeifährt oder zu Fuß dicht am Wald steht – im Dorf ist nichts zu hören
    for (const w of wolves) { const d = Math.hypot(camera.position.x - w.x, camera.position.z - w.z), on = d < 70; for (const e of w.eyes) e.material.opacity = on ? 0.55 + Math.sin(t * 2 + w.x) * 0.15 : 0;
      const v = wolfEar(d); if (v > 0 && w.howl) { w.t -= dt; if (w.t < 0) { w.t = 7 + Math.random() * 6; howlFrom(w, v); } } }
    // Signale: Fahrt frei, solange der Zug in der Nähe fährt
    for (const sg of signals) { const near = trainG.visible && R.v > 0.1 && Math.abs(((R.sL - sg.s + L * 1.5) % L) - L / 2) > L / 2 - 70; sg.go += ((near ? 1 : 0) - sg.go) * Math.min(1, dt * 2); if (sg.arm) sg.arm.rotation.z = sg.go * 0.8; const c = near ? 0x3aff6a : 0xff3a2a; if (sg.lamp && sg.lamp.material.userData.c !== c) { sg.lamp.material.color.set(c).multiplyScalar(1.6); sg.lamp.material.userData.c = c; sg.gl.material.color.set(c); } }
    if (ticketT > 0 && (ticketT -= dt) <= 0) hideTicket();
    if (R.ann && R.ann.t > 0) R.ann.t -= dt * k;   // Ansage bleibt ein paar Sekunden Spielzeit stehen
    paint();
  }
  function step(dt, blocked) {
    const st = R.state;
    if (st === 'away') {
      R.check -= dt; if (R.check > 0) return; R.check = 0.4;
      if (!U.locked && !blocked && opts.mode() === 'walk' && !busyOther() && distStation() < 40) startArrival();   // noch nicht freigeschaltet: kein Zug
      return;
    }
    let ds = 0;
    if ((st === 'arriving' || st === 'return') && foreign()) { goHome(); return; }   // Sicherheitsnetz: leer zurück geht nur auf der Dorfstrecke
    if (st === 'arriving' || st === 'return') {
      const rem = ((STOP - R.sL) % L + L) % L, vmax = st === 'return' ? 7 : 9;
      R.v = Math.min(vmax, Math.sqrt(2 * 0.85 * Math.max(0, rem)) + 0.25, R.v + 1.5 * dt); ds = Math.min(rem, R.v * dt);
      if (st === 'arriving' && rem < 45 && R.whistled < 2) { R.whistled = 2; hoot(0.9); }
      if (rem < 14 && !R.braked) { R.braked = true; audio?.from?.('lok', vehicles[0].g, () => audio.brake(0.7)); }
      if (rem - ds < 0.01) { spin(rem); R.state = 'arriving'; arrive(); return; }
    } else if (st === 'waiting') {
      R.idle = !at.hold && distStation() > 70 ? R.idle + dt : 0; setBoardThings(!IN.on);
      if (R.idle > 15) { R.state = 'leaving'; R.u = 0; doors(false); crewOnBoard(); hoot(0.6); setBoardThings(false); }
      if (Math.random() < dt * 0.4) idlePuff();
    } else if (st === 'boarding') {
      R.t += dt; if (R.t > 3.2) depart(); if (Math.random() < dt * 0.6) idlePuff();
    } else if (st === 'arrived') {
      if (Math.random() < dt * 0.4) idlePuff();
    } else if (st === 'ride' || st === 'stopping' || st === 'leaving') {
      const rt = R.route || routes.dorf;
      if (st === 'ride') {
        const tl = rt.track.len, rem = rt.len - R.u, sMid = R.sL - 12, vw = rt.speed(((sMid % tl) + tl) % tl);
        R.v = Math.min(R.v + (rt.accel || 0.7) * dt, vw + Math.max(0, R.v - vw) * Math.exp(-dt * 0.8), Math.sqrt(2 * 0.8 * Math.max(0, rem)) + 0.2); ds = Math.min(rem, R.v * dt);
        sights(); if (rem < 14 && !R.braked) { R.braked = true; audio?.from?.('lok', vehicles[0].g, () => audio.brake(0.6)); } if (rem > 30) R.braked = false;
        if (rem - ds < 0.01) { R.u = rt.len; if (rt.onArrive) { rt.onArrive(api); paint(true); return; } R.sL = STOP; arrive(); punch(); paint(true); return; }   // anderes Ziel: die Route übernimmt (eigener Bahnsteig, eigene Szene)
        R.u += ds;
      } else if (st === 'stopping') {
        const tl = (R.route?.track || baseTrack).len; let rem = ((R.safeS - R.sL) % tl + tl) % tl; if (rem > tl / 2) rem = 0; R.v = Math.min(R.v, Math.sqrt(2 * 1.2 * Math.max(0, rem)) + 0.05); ds = Math.min(Math.max(0, rem), R.v * dt); R.u += ds;
        if (rem - ds < 0.02) {   // stehen: links aussteigen, Zug fährt leer zum Bahnhof zurück
          const car = cars[IN.car], p = car.g.localToWorld(_v.set(3.4, 0, IN.car === 0 ? -3.9 : 3.9)); audio?.from?.('zugtuer', p, () => audio.hiss(0.7));
          leaveTrain({ x: p.x, z: p.z, yaw: car.yaw + Math.PI / 2 + Math.PI, fl: 0 }); opts.collide?.(); R.state = 'return'; R.v = 0; R.braked = false; onThing?.('train-exit', { early: true }); return;
        }
      } else { R.v = Math.min(9, R.v + 1.1 * dt); ds = R.v * dt; R.u += ds; if (R.u > 140) { R.state = 'away'; clearMugs(); trainG.visible = false; R.v = 0; R.check = 3; } }
    }
    if (ds > 0) {
      { const tl = (R.route?.track || baseTrack).len; R.sL = ((R.sL + ds) % tl + tl) % tl; } placeTrain(R.sL); spin(ds);
      // Dampf aus dem Schornstein im Takt der Räder, Rattern an den Schienenstößen
      R.chuff += ds; const lo = vehicles[0]; if (R.chuff > 0.97) { R.chuff = 0; lo.g.localToWorld(_v.set(0, 3.78, 2.98)); puff(_v, (Math.random() - 0.5) * 0.4, 1.6 + R.v * 0.1, (Math.random() - 0.5) * 0.4, 0.7, 2.2); const d = camera.position.distanceTo(_v); if (!asleep()) audio?.from?.('lok', lo.g, () => audio.chuff(clamp((IN.on ? 0.35 : 1) * (1 - d / 90), 0, 1) * clamp(R.v / 4, 0.4, 1))); }
      R.clack += ds; if (R.clack > 12.5) { R.clack = 0; const d = Math.hypot(camera.position.x - vehicles[2].g.position.x, camera.position.z - vehicles[2].g.position.z); if (!asleep()) audio?.from?.('wagen', vehicles[2].g, () => audio.clack(clamp(1 - d / 60, 0, 1))); }
    }
    if (st === 'ride' && R.state === 'ride') R.route?.tick?.(api, dt);   // Route kann umsteigen (transfer), z. B. im Tunnel zu einem anderen Ziel
    if (headGlow) { const on = trainG.visible; headGlow.material.opacity = on ? 0.85 : 0; headPool.material.opacity = on ? 0.42 + tunnelK * 0.3 : 0; }
    // Schaffner-Sprechblase folgt der Figur
    if (crew.cond) crew.cond.getWorldPosition(conductorPos);
    if (crew.server && IN.on) crew.server.getWorldPosition(serverPos);
    tickMugs(dt);
    if (sing) sing.handle?.vol?.(singNear());
    if (crew.mugSteam) crew.mugSteam.material.opacity = IN.mug ? 0.25 + Math.sin(performance.now() / 300) * 0.08 : 0;
    // Singen: Fahrgäste wippen
    if (sing) tickSong(dt);
    else if (autoSongs && IN.on && !IN.bed && R.state === 'ride' && (R.songT = (R.songT ?? 18) - dt) < 0) { R.songT = 45; startSong(); }
  }
  // Hörweite der Wölfe: im Zug bis 55 m (der Wald zieht am Fenster vorbei), zu Fuß nur dicht am Wald (28 m); Rückgabe Lautstärke 0 (nichts) .. 1
  const WOLF_EAR = { ride: 55, walk: 28 };
  function wolfEar(d) { const r = IN.on ? WOLF_EAR.ride : WOLF_EAR.walk; return d < r ? clamp(1.1 - d / r, IN.on ? 0.35 : 0.25, 1) : 0; }
  // Heulen aus der Richtung des Wolfs (Stereo: rechts/links vom Blick)
  function howlFrom(w, v) { const dx = w.x - camera.position.x, dz = w.z - camera.position.z, d = Math.hypot(dx, dz) || 1, yaw = camera.rotation.y; audio?.howl?.(v, { pan: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, n: 2 + (Math.random() < 0.6 ? 1 : 0) }); }
  function idlePuff() { const lo = vehicles[0]; lo.g.localToWorld(_v.set((Math.random() - 0.5) * 2.2, 0.4, 3.2)); puff(_v, (Math.random() - 0.5) * 1.2, 0.3, 0.6, 0.6, 1.6); }
  function sights() {
    const SG = R.route?.sights || SIGHTS, tl = (R.route?.track || baseTrack).len, s = ((R.sL - 14) % tl + tl) % tl;
    for (let i = 0; i < SG.length; i++) { const g = SG[i]; if (i > R.lastSight && s >= g.s && s < g.s + 30) { const text = sightText(g, isOpen); R.lastSight = i; R.ann = { text, t: 9 }; if (IN.on && !IN.bed) onThing?.('train-sight', { id: g.id, text }); if (g.id === 'wolves' && IN.on) { const w = wolves.filter((x) => x.howl).sort((a, b) => Math.hypot(a.x - camera.position.x, a.z - camera.position.z) - Math.hypot(b.x - camera.position.x, b.z - camera.position.z))[0]; if (w) { howlFrom(w, 1); w.t = Math.max(w.t, 5); } else audio?.howl?.(1); } } }
    if (R.route === routes.dorf && s > 485 && s < 500 && R.lastSight < 99) { R.lastSight = 99; R.ann = { text: '🚉 Nächster Halt: Dorfbahnhof. Bitte die Fahrkarten bereithalten!', t: 8 }; if (IN.on && !IN.bed) onThing?.('train-sight', { id: 'station', text: R.ann.text }); }
  }

  // ---------- drinnen: gehen, sitzen, Kamera ----------
  const R0 = 0.3, EYE = 1.65;
  const BOX = [[[0.6, 1.5, -3.5, 3.5], [-1.5, -0.6, -3.5, 3.5]],
    [[0.6, 1.5, -3.5, 0], [-1.5, -0.6, -3.5, 0], [0.52, 1.5, 0, 3.1], [-1.5, -0.95, 1.85, 2.45], [-1.42, -0.82, 0.9, 1.5], [-1.5, -0.81, 2.52, 3.18], [-1.5, -0.9, 0.15, 0.75]],
    [[0.6, 1.5, -3.45, 3.45], [-1.5, -0.6, -3.45, 3.45]]];
  const BEDS = [2.3, 0, -2.3];   // Mitten der Stockbetten (z) im Schlafwagen, je Seite eins (Modell: assets/blender/train.py)
  // Wagenenden: Stirnwand bei |z| 4,3..4,4 mit Türöffnung (|x| < 0,55), dahinter die Bühne (Boden bis |z| 5,4, Seitengeländer bei |x| 1,43).
  // Offene Bühnen (Personenwagen hinten, Kakaowagen vorn): Geländer nur außen (|x| >= 0,55), dazwischen geht es über die Übergangsbleche in den Nachbarwagen.
  // Geschlossene Bühnen (Zugenden): Endgeländer bei |z| 5,31.
  const ENDS = [[0.55, 1.6, 4.3, 4.4], [-1.6, -0.55, 4.3, 4.4]], RAIL_OPEN = [[0.55, 1.6, 5.28, 5.8], [-1.6, -0.55, 5.28, 5.8]];
  const openEnd = (car, sg) => (car === 0 && sg < 0) || car === 1 || (car === 2 && sg > 0);
  function pushIn(x0, x1, z0, z1) {
    const a0 = x0 - R0, a1 = x1 + R0, b0 = z0 - R0, b1 = z1 + R0; if (IN.x <= a0 || IN.x >= a1 || IN.z <= b0 || IN.z >= b1) return;
    const m = Math.min(IN.x - a0, a1 - IN.x, IN.z - b0, b1 - IN.z); if (m === IN.x - a0) IN.x = a0; else if (m === a1 - IN.x) IN.x = a1; else if (m === IN.z - b0) IN.z = b0; else IN.z = b1;
  }
  function collideIn() {
    for (let it = 0; it < 3; it++) {
      const sg = IN.z < 0 ? -1 : 1, az = Math.abs(IN.z), open = openEnd(IN.car, sg);
      IN.x = clamp(IN.x, -(az > 4.4 ? 1.43 - R0 : 1.5 - R0), az > 4.4 ? 1.43 - R0 : 1.5 - R0);
      if (!open && az > 5.31 - R0) IN.z = sg * (5.31 - R0);
      for (const [x0, x1, z0, z1] of ENDS) pushIn(x0, x1, sg * (sg > 0 ? z0 : z1), sg * (sg > 0 ? z1 : z0));
      if (open) for (const [x0, x1, z0, z1] of RAIL_OPEN) pushIn(x0, x1, sg * (sg > 0 ? z0 : z1), sg * (sg > 0 ? z1 : z0));
      for (const b of BOX[IN.car]) pushIn(...b);
    }
    if (IN.z < -5.4 && IN.car < 2) { IN.car++; IN.z += CAR_GAP; } else if (IN.z > 5.4 && IN.car > 0) { IN.car--; IN.z -= CAR_GAP; }
  }
  const seatEye = (st) => _w.set(st.x - Math.sign(st.x) * 0.05, 0.8 + 1.26 - 0.8 + 0.82, st.z - st.f * 0.12);
  function sitDown(st) {
    if (!st || st.who) return; IN.seat = st; IN.vx = IN.vz = 0; document.body.classList.add('tr-sit');
    const lx = Math.sign(st.x) * 0.8, lz = st.f * 0.5, ly = Math.atan2(-lx, -lz); player.yaw = cars[IN.car].yaw + ly; player.pitch = -0.04;   // Blick halb aus dem Fenster
    audio?.woodStep?.(0.3); onThing?.('train-sit'); paint(true);
  }
  function standUp() { const st = IN.seat; if (!st) return; IN.seat = null; IN.x = Math.sign(st.x) * 0.25; IN.z = st.z; collideIn(); document.body.classList.remove('tr-sit'); paint(true); }
  function nearSeat() { let best = null, bd = 1.05; for (const st of cars[IN.car].seats) { if (st.who) continue; const d = Math.hypot(st.x - IN.x, st.z - IN.z); if (d < bd) { bd = d; best = st; } } return best; }
  const atCounter = () => IN.car === 1 && Math.abs(IN.x - 0.2) < 0.55 && Math.abs(IN.z - 1.7) < 0.85;
  const atDoor = () => doorsOpen && IN.x > 0.4 && Math.abs(Math.abs(IN.z) - 3.9) < 0.6;   // jeder Wagen hat an beiden Enden eine Seitentür
  const serverPos = new THREE.Vector3(), serverFig = { name: 'Kakao-Wirt', g: { position: serverPos }, snowman: false };
  function order() {
    if (IN.order > 0) return; IN.order = 1.8; IN.pour = true; IN.mug = 0; audio?.pour?.(); crew.server.getWorldPosition(serverPos); say(serverFig, ['Bitte sehr – heiße Schokolade mit Sahne! ☕', 'Frisch gerührt, Vorsicht heiß! ☕', 'Mit einer Prise Zimt – lass es dir schmecken!'][S.chocos % 3]);
  }
  function sip() { if (!IN.mug || IN.sipT > 0) return; IN.sipT = 1.1; IN.sips++; audio?.sip?.(); if (IN.sips >= 5) { IN.emptyAfter = 1.1; } onThing?.('train-sip', { n: IN.sips }); }
  function whistle() { if (!trainG.visible) return; audio?.from?.('lok', vehicles[0].g, () => audio.whistle(1)); S.whistles++; if (S.whistles % 5 === 1) save(); const lo = vehicles[0]; lo.g.localToWorld(_v.set(0, 3.3, -1.0)); for (let i = 0; i < 3; i++) puff(_v, (Math.random() - 0.5) * 0.6, 1.4 + i * 0.3, (Math.random() - 0.5) * 0.6, 0.5, 1.4); R.whistleT = 0.6; onThing?.('train-whistle', S.whistles); }
  const acts = {
    whistle: { label: '📣 Pfeife ziehen', action: () => whistle() },
    sit: { label: '🪑 Hinsetzen', action: () => sitDown(IN.aim || nearSeat()) },
    order: { label: '☕ Heiße Schokolade bestellen', action: () => order() },
    giveBack: { label: '☕ Becher zurückgeben', action: () => giveBack() },
    put: { label: '☕ Becher abstellen', action: () => putMug((!IN.seat && IN.aimPl) || placeNear()) },
    take: { label: '☕ Becher nehmen', action: () => takeMug((!IN.seat && IN.aimMug) || mugNear()) },
    sip: { label: '☕ Schluck trinken', action: () => sip() },
    door: { label: '🚪 Aussteigen', action: () => getOff() },
    lieD: { label: '🛏️ Ins Bett legen (schlafen bis zum Dorfbahnhof)', action: () => lieDown(IN.aimBed || nearBed()) },
    lieN: { label: '🛏️ Ins Bett legen (schlafen bis zum Nordpol)', action: () => lieDown(IN.aimBed || nearBed()) },
    getUp: { label: '🚶 Aufstehen', action: () => getUp() },
  };
  let prompt = null;
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }
  function chooseAct() {
    if (IN.bed) return acts.getUp;
    const bed = IN.aimBed = nearBed(); if (bed) return toNorthPole() ? acts.lieN : acts.lieD;
    if (IN.seat) return IN.mug ? acts.sip : mugNear() ? acts.take : acts.whistle;   // sitzend: E = Schluck; abstellen mit B bzw. 🍽️
    const me = { x: IN.x, z: IN.z, yaw: player.yaw - cars[IN.car].yaw, pitch: player.pitch };   // im Wagen: in Reichweite und angeschaut
    const around = (list, at) => pickLooked(me, list.filter((o) => Math.hypot(at(o).x - IN.x, at(o).z - IN.z) < 0.95).map((o) => [o, at(o).x, at(o).z, 0.4]));
    const pl = IN.aimPl = IN.mug ? around((PLACES[IN.car] || []).filter((q) => !placed.some((m) => m.pl === q)), (q) => q) : null;
    const mug = atCounter() ? mugNear() : (IN.aimMug = IN.mug ? null : around(placed.filter((m) => m.car === IN.car && !m.clearT), (m) => m.pl));
    IN.aim = pickLooked(me, cars[IN.car].seats.filter((st) => !st.who && Math.hypot(st.x - IN.x, st.z - IN.z) < 1.05).map((st) => [st, st.x, st.z, 0.45]), IN.aim);
    return pickLooked(me, [
      [atDoor() && acts.door, 1.7, IN.z < 0 ? -3.91 : 3.91, 0.8],
      [atCounter() && (IN.mug ? acts.giveBack : mug ? acts.take : acts.order), COUNTER.x, COUNTER.z, 0.8],
      [!atCounter() && pl && acts.put, pl?.x, pl?.z, 0.4],
      [!atCounter() && mug && acts.take, mug?.pl.x, mug?.pl.z, 0.4],
      [IN.aim && acts.sit, IN.aim?.x, IN.aim?.z, 0.45],
    ], prompt) || (IN.mug ? acts.sip : acts.whistle);   // sonst das, was man immer tun kann
  }

  // ---------- Schlafwagen: ins Bett legen, das Bild wird dunkel, die Fahrt läuft im Schlaf schneller; wach wird man erst am Ziel ----------
  const SLEEP_AFTER = 2.6, SLEEP_FAST = 6;   // so lange sieht man noch die Decke; danach läuft die Fahrt SLEEP_FAST-mal so schnell
  const zzz = document.getElementById('tr-sleep'), zzzTxt = document.getElementById('tr-sleep-txt');
  let lidTimer = 0;
  function lids(mode) {   // 'shut' = einschlafen, 'wake' = Augen auf, null = sofort weg
    if (!zzz) return; clearTimeout(lidTimer); zzz.classList.remove('shut', 'wake'); zzz.hidden = !mode; if (!mode) return;
    void zzz.offsetWidth; zzz.classList.add(mode); if (mode === 'wake') lidTimer = setTimeout(() => lids(null), 2300);
  }
  const toNorthPole = () => (R.state === 'ride' ? ['nordpol', 'np-hin'].includes(R.route?.id) : at === villageStop && R.next === 'nordpol' && !!routes.nordpol?.available());
  const asleep = () => !!IN.bed && IN.sleep > SLEEP_AFTER && (R.state === 'boarding' || R.state === 'ride');
  const canLie = () => R.state === 'boarding' || R.state === 'ride' || R.state === 'arrived';
  function nearBed() { if (IN.car !== 2 || !canLie()) return null; let best = null, bd = 1.15; for (const z of BEDS) { const d = Math.abs(z - IN.z); if (d < bd) { bd = d; best = { x: (IN.x < 0 ? -1 : 1) * 1.08, z }; } } return best; }
  function lieDown(b) {
    if (!b || IN.bed || !canLie()) return;
    if (R.state === 'arrived') { R.state = 'boarding'; R.t = 1.5; if (at === villageStop) onThing?.('train-again'); }   // schon am Ziel: Hinlegen startet die nächste Fahrt
    IN.bed = b; IN.sleep = 0; IN.vx = IN.vz = 0; endSong(); document.body.classList.add('tr-sit');
    player.yaw = cars[IN.car].yaw + Math.PI; player.pitch = 0.62; IN.lastYaw = cars[IN.car].yaw;
    if (zzz) { lids('shut'); zzzTxt.textContent = '💤 Du schläfst … geweckt wirst du ' + (toNorthPole() ? 'am Nordpol.' : 'am Dorfbahnhof.'); }
    audio?.woodStep?.(0.3); audio?.yawn?.(0.6); onThing?.('train-lie', { northPole: toNorthPole() }); paint(true);
  }
  function getUp() {
    const b = IN.bed; if (!b) return; lids(IN.sleep > 1.4 ? 'wake' : null); IN.bed = null; IN.sleep = 0; IN.x = Math.sign(b.x) * 0.25; IN.z = b.z; player.pitch = -0.05; collideIn();
    document.body.classList.remove('tr-sit'); paint(true);
  }
  function tickSleep(dt) {
    if (!IN.bed) return;
    if (R.state === 'arrived') { if (IN.sleep > 1.4) audio?.yawn?.(1.0); getUp(); onThing?.('train-wake', { stop: at.id }); return; }
    IN.sleep += dt;
  }

  // ---------- Becher abstellen und wieder nehmen: Fenstertische (je ein Platz an der Gangseite), Stehtisch im Kakaowagen; Theke = zurückgeben ----------
  const PLACES = [[], []], TABLE_Y = 0.8 + 0.752;
  for (const c of [2.625, 0.875, -0.875, -2.625]) for (const sx of [1, -1]) PLACES[0].push({ x: sx * 0.84, y: TABLE_Y, z: c, ry: sx > 0 ? Math.PI : 0 });
  for (const c of [-0.875, -2.625]) for (const sx of [1, -1]) PLACES[1].push({ x: sx * 0.84, y: TABLE_Y, z: c, ry: sx > 0 ? Math.PI : 0 });
  PLACES[1].push({ x: -0.92, y: 0.8 + 1.137, z: 1.32, ry: 0.4 });
  const COUNTER = { x: 0.64, y: 1.85, z: 1.7, ry: Math.PI, counter: true };
  const placed = [];   // { car, pl, obj, sips, clearT }
  const here = () => (IN.seat ? { x: IN.seat.x, z: IN.seat.z } : { x: IN.x, z: IN.z });
  function placeNear() { const h = here(); let best = null, bd = 0.95; for (const pl of PLACES[IN.car] || []) { if (placed.some((m) => m.pl === pl)) continue; const d = Math.hypot(pl.x - h.x, pl.z - h.z); if (d < bd) { bd = d; best = pl; } } return best; }
  function mugNear() { const h = here(); let best = null, bd = 0.95; for (const m of placed) { if (m.car !== IN.car || m.clearT) continue; const d = Math.hypot(m.pl.x - h.x, m.pl.z - h.z); if (d < bd) { bd = d; best = m; } } return best; }
  function setMug(car, pl) {
    const obj = (mugBase || mugT).clone(true); obj.visible = !!interiorOn; obj.position.set(pl.x, pl.y, pl.z); obj.rotation.set(0, pl.ry, 0); cars[car].m.add(obj); cars[car].inner.push(obj);
    const m = { car, pl, obj, sips: IN.sips, clearT: 0 }; placed.push(m); return m;
  }
  function dropMug(m) { m.obj.parent?.remove(m.obj); const inner = cars[m.car]?.inner, i = inner ? inner.indexOf(m.obj) : -1; if (i >= 0) inner.splice(i, 1); placed.splice(placed.indexOf(m), 1); }
  function putMug(pl) { if (!IN.mug || !pl || IN.sipT > 0) return; setMug(IN.car, pl); IN.mug = 0; audio?.cup?.(); onThing?.('train-mug', { put: true }); paint(true); }
  function takeMug(m) { if (IN.mug || !m || m.clearT || IN.pour) return; IN.mug = 1; IN.sips = m.sips; dropMug(m); audio?.cup?.(); onThing?.('train-mug', { take: true }); paint(true); }
  function giveBack(quiet = false) {   // auf die Theke stellen: der Wirt räumt den Becher gleich ab
    if (!IN.mug || !cars[1]) return; const m = setMug(1, COUNTER); m.clearT = 1.6; IN.mug = 0; audio?.cup?.();
    if (!quiet) { crew.server?.getWorldPosition(serverPos); say(serverFig, ['Danke schön! Noch einen? ☕', 'Wie lieb – danke fürs Zurückbringen!', 'Danke! Hat es geschmeckt?'][S.chocos % 3]); onThing?.('train-mug', { back: true }); }
    paint(true);
  }
  function mugKey() { if (IN.mug) { if (atCounter()) giveBack(); else putMug(placeNear()); } else takeMug(mugNear()); }
  function tickMugs(dt) { for (const m of placed.slice()) if (m.clearT > 0 && (m.clearT -= dt) <= 0) dropMug(m); }
  function clearMugs() { for (const m of placed.slice()) dropMug(m); }
  function mugOnLeave() {   // aussteigen mit Becher in der Hand: er bleibt im Zug stehen (nächster freier Platz im Wagen, sonst zurück auf die Theke)
    if (!IN.mug || !cars[IN.car]) return; const h = here(); let best = null, bd = 1e9;
    for (const pl of PLACES[IN.car] || []) { if (placed.some((m) => m.pl === pl)) continue; const d = Math.hypot(pl.x - h.x, pl.z - h.z); if (d < bd) { bd = d; best = pl; } }
    if (best) { setMug(IN.car, best); IN.mug = 0; } else giveBack(true);
    onThing?.('train-mug-left', { back: !best });
  }
  function walk(dt, kf, ks, run, joy, blocked) {
    const car = cars[IN.car]; if (!car) return;
    player.yaw += angDiff(IN.lastYaw, car.yaw); IN.lastYaw = car.yaw;   // Blick dreht mit dem Wagen
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    if (IN.seat && !blocked && (len > 0.3)) standUp();
    if (IN.bed && !blocked && len > 0.3 && IN.sleep > 0.6) getUp();
    tickSleep(dt);
    let eye;
    if (IN.bed) eye = _w.set(IN.bed.x, 0.8 + 0.78, IN.bed.z - 0.72);
    else if (IN.seat) eye = seatEye(IN.seat);
    else {
      const speed = blocked ? 0 : useKb ? (run ? 2.6 : 1.8) : (len > 0.08 ? 0.6 + Math.min(1, len) * 1.8 : 0);
      const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, sx = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, ly = player.yaw - car.yaw, sy = Math.sin(ly), cy = Math.cos(ly);
      const a = Math.min(1, dt * 10); IN.vx += ((-sy * ff + cy * sx) * speed - IN.vx) * a; IN.vz += ((-cy * ff - sy * sx) * speed - IN.vz) * a;
      const pc = IN.car; IN.x += IN.vx * dt; IN.z += IN.vz * dt; collideIn(); if (IN.car !== pc) { IN.lastYaw = cars[IN.car].yaw; player.yaw += angDiff(car.yaw, cars[IN.car].yaw); }
      const sp = Math.hypot(IN.vx, IN.vz); IN.bob += sp * dt * 1.9; IN.stride += sp * dt; if (IN.stride > 0.75) { IN.stride = 0; audio?.woodStep?.(Math.min(1, sp / 2.5)); }
      eye = _w.set(IN.x, 0.8 + EYE + (sp > 0.3 ? Math.sin(IN.bob * 2) * 0.02 : 0) + (R.v > 0.5 ? Math.sin(performance.now() / 90) * 0.004 : 0), IN.z);
    }
    cars[IN.car].g.localToWorld(eye);
    if (IN.enter > 0) { IN.enter = Math.max(0, IN.enter - dt); eye.lerp(IN.from, IN.enter / 0.7); }
    camera.position.copy(eye); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    player.x = eye.x; player.z = eye.z;
    // Becher in der Hand (rechts unten im Bild), beim Schluck zum Mund
    IN.order = Math.max(0, IN.order - dt); IN.sipT = Math.max(0, (IN.sipT || 0) - dt);
    if (IN.pour && IN.order <= 0.8 && !IN.mug) { IN.pour = false; IN.mug = 1; IN.sips = 0; S.chocos++; save(); audio?.pop?.(); onThing?.('train-choco', { n: S.chocos }); paint(true); }
    if (IN.emptyAfter > 0 && (IN.emptyAfter -= dt) <= 0) { IN.mug = 0; IN.emptyAfter = 0; onThing?.('train-empty'); paint(true); }
    if (mugT) {
      mugT.visible = IN.mug > 0 || !!IN.pour;
      if (IN.mug) { const k = IN.sipT > 0 ? Math.sin(Math.PI * Math.min(1, (1.1 - IN.sipT) / 1.1)) : 0; _v.set(0.22 - k * 0.19, -0.24 + k * 0.15, -0.55 + k * 0.25).applyQuaternion(camera.quaternion).add(camera.position); mugT.position.copy(_v); mugT.quaternion.copy(camera.quaternion); mugT.rotateY(-0.5); mugT.rotateX(k * 0.9); crew.foam.visible = IN.sips < 5; }
      else if (IN.pour) { cars[1].g.localToWorld(_v.set(0.64, 1.85 - 0.06, 1.7)); mugT.position.copy(_v); mugT.rotation.set(0, cars[1].yaw, 0); crew.foam.visible = true; }
    }
    if (IN.order > 0 && crew.server) crew.server.userData.parts.armR && (crew.server.userData.parts.armR.rotation.x = -1.2 * Math.sin(Math.PI * Math.min(1, (1.8 - IN.order) / 1.8)));
    setP(blocked || IN.enter > 0 ? null : chooseAct());
    lightK(inTunnel());
  }
  function inTunnel() { const n = path.nearest(camera.position.x, camera.position.z); const d = Math.min(n.s - (ST - TL / 2), ST + TL / 2 - n.s); return Math.abs(n.q) < 2.4 && camera.position.y < railY(n.s) + 5 ? ss(d, 0.5, 7) : 0; }
  function lightK(k) { if (Math.abs(k - tunnelK) < 0.003) return; tunnelK = k; for (const l of lights) l.o.intensity = l.base * (1 - 0.9 * k); }

  // ---------- draußen: Bahnsteig (Höhe), Kollision mit Bahnhof, Tunnelberg, Pfeilern, Zug ----------
  const WEST = 25.6, DECK = [-WEST, 5.6, -3.4, 0], TREADS = []; for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const a = (sx > 0 ? 5.6 : WEST) + 0.35 * i, b = a + 0.35; TREADS.push([sx > 0 ? a : -b, sx > 0 ? b : -a, -2.4, -0.3, 0.8 - 0.2 * i]); }
  const SOLID = [[-5.2, -1.0, -6.2, -3.0], [5.55, 7.0, -0.38, -0.3], [5.55, 7.0, -2.4, -2.32], [-27.0, -25.55, -0.38, -0.3], [-27.0, -25.55, -2.4, -2.32], [-0.35, 4.95, -4.6, -4.3]];   // Haus, Handläufe, Werbetafel
  const ONDECK = [[-0.75, -0.25, -2.5, -1.75], [4.7, 5.45, -3.05, -2.45], [0.5, 2.0, -3.2, -2.5], [3.2, 4.7, -3.2, -2.5], [-13.25, -11.75, -3.2, -2.5], [-21.75, -20.25, -3.2, -2.5]];   // Gepäck, Geschenke, zwei Bänke
  const POSTS = [[-0.15, -1.35, 0.12], [2.65, -1.35, 0.12], [5.25, -2.4, 0.12], [-0.15, -3.15, 0.12], [5.25, -3.15, 0.12], [-25.35, -0.65, 0.12], [-9.5, -3.05, 0.12], [-18, -3.05, 0.12], [-7.5, -2.75, 0.28], [-0.78, -3.12, 0.45], [-5.38, -2.55, 0.45], [2.6, -2.75, 0.3]];   // Dachpfosten (hinten ohne Mittelpfosten: freier Blick auf die Werbetafel; der am Treppenaufgang +x steht hinten in der Flucht des Handlaufs), Laternen, Bäumchen, Postsack (die Uhr hängt am Dach)
  const pushCircle = (q, cx, cz, r) => { const dx = q.x - cx, dz = q.z - cz, d = Math.hypot(dx, dz); if (d >= r || d < 1e-5) return false; q.x = cx + dx / d * r; q.z = cz + dz / d * r; return true; };
  function floorAt(lx, lz) {
    if (lx >= DECK[0] && lx <= DECK[1] && lz >= DECK[2] && lz <= DECK[3]) return 1.0;
    for (const [x0, x1, z0, z1, h] of TREADS) if (lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) return h;
    return 0;
  }
  const pushOut = (q, x0, x1, z0, z1, r = R0) => { const a0 = x0 - r, a1 = x1 + r, b0 = z0 - r, b1 = z1 + r; if (q.x <= a0 || q.x >= a1 || q.z <= b0 || q.z >= b1) return false; const m = Math.min(q.x - a0, a1 - q.x, q.z - b0, b1 - q.z); if (m === q.x - a0) q.x = a0; else if (m === a1 - q.x) q.x = a1; else if (m === q.z - b0) q.z = b0; else q.z = b1; return true; };
  // sled = Schneemobil: es passt durch die Röhre des Tunnelbergs (seitlich geführt, ein Trichter am Portal); zu Fuß bleibt der Berg zu
  const BORE = 1.45, E_T = TL / 2 + 0.7;
  const inBore = (q) => Math.abs(q.x) < E_T + 0.3 && Math.abs(q.z) < 2.0;
  function collide(sled = false, above = false) {   // above: auf der Fußgängerbrücke, über dem Zug
    if (IN.on) return;
    const sx = player.x - STA.O.x, sz = player.z - STA.O.z;
    if (sx * sx + sz * sz < 1024) {   // bis über das Westende des Bahnsteigs hinaus
      const q = STA.local(player.x, player.z); let moved = false;
      for (const b of SOLID) moved = pushOut(q, ...b) || moved;
      if (fl < 0.6) { if (1.0 - fl > 0.35) moved = pushOut(q, ...DECK) || moved; for (const [x0, x1, z0, z1, h] of TREADS) if (h - fl > 0.35) moved = pushOut(q, x0, x1, z0, z1) || moved; }
      else { for (const b of ONDECK) moved = pushOut(q, ...b, 0.25) || moved; for (const [cx, cz, r] of POSTS) moved = pushCircle(q, cx, cz, r + 0.25) || moved; }
      if (moved) { const w = STA.world(q.x, q.z); player.x = w.x; player.z = w.z; }
      fl = floorAt(q.x, q.z);
    } else fl = 0;
    // Tunnelberg
    let bore = false;
    { const q = TUN.local(player.x, player.z);
      if (sled && inBore(q)) { bore = true; if (Math.abs(q.z) > BORE) { q.z = clamp(q.z, -BORE, BORE); const w = TUN.world(q.x, q.z); player.x = w.x; player.z = w.z; } }
      else if (!above && Math.abs(q.x) < TL / 2 + 5 && Math.abs(q.z) < 12) { let hit = false; for (const e of [-1, 1]) hit = pushOut(q, e > 0 ? TL / 2 : -E_T, e > 0 ? E_T : -TL / 2, -8, 8, 0.3) || hit; if (hit) { const w = TUN.world(q.x, q.z); player.x = w.x; player.z = w.z; } } }
    setBore(bore);
    // Viadukt-Pfeiler (nur unten in der Senke spürbar; oben läuft man über den Damm)
    if (!above) { const q = VIA.local(player.x, player.z); if (q.x > VA0 - SV - 4 && q.x < VA1 - SV + 4 && Math.abs(q.z) < 9) for (let s = VA0; s <= VA1 + 0.1; s += 8) {   // je Pfeiler eigene Lage (hinten liegt das Gleis schon im Bogen)
      path.at(s, _q); const dx = player.x - _q.x, dz = player.z - _q.z, p = { x: dx * _q.hx + dz * _q.hz, z: dx * _q.hz - dz * _q.hx };
      if (pushOut(p, -0.85, 0.85, -2.0, 2.0)) { player.x = _q.x + p.x * _q.hx + p.z * _q.hz; player.z = _q.z + p.x * _q.hz - p.z * _q.hx; } } }
    // der Zug selbst
    if (trainG.visible && !bore && !above) for (const v of vehicles) {   // in der Röhre kein Schieben durch den Zug (zu eng; vor der Nordpol-Freischaltung fährt man durch ihn hindurch)
      const dx = player.x - v.g.position.x, dz = player.z - v.g.position.z; if (dx * dx + dz * dz > 49) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), q = { x: dx * c - dz * s, z: dx * s + dz * c };
      if (pushOut(q, -1.65, 1.65, -v.len, v.len)) { player.x = v.g.position.x + q.x * c + q.z * s; player.z = v.g.position.z - q.x * s + q.z * c; }
    }
  }
  function ground(dt) { flS += (fl - flS) * Math.min(1, dt * 14); if (Math.abs(fl - flS) < 0.003) flS = fl; return flS; }

  // ---------- Lieder (songs.js); „Lieder aus“ = die Fahrgäste fangen nicht mehr von selbst an, von Hand anstimmen geht weiter ----------
  let autoSongs = true; try { autoSongs = localStorage.getItem('trainSongs') !== 'off'; } catch { /* egal */ }
  function toggleSongs() { autoSongs = !autoSongs; try { localStorage.setItem('trainSongs', autoSongs ? 'on' : 'off'); } catch { /* egal */ } if (!autoSongs) endSong(); else R.songT = 4; paint(true); }
  function startSong(i) {
    if (sing || !IN.on) return; const song = SONGS[i ?? (S.songs % SONGS.length)];
    const { lines, total } = songLines(song);
    let handle = null; const chor = () => { handle = audio?.choir?.(lines.flatMap((l) => l.notes), { delay: 0.8, vol: singNear() }); };
    if (audio?.from) audio.from('zugchor', cars[0]?.g, chor); else chor();
    sing = { song, lines, t: -0.8, line: -1, total, joined: false, handle };
    onThing?.('train-song', { title: song.title }); paint(true);
  }
  const singNear = () => (IN.on ? [1, 0.45, 0.15][IN.car] : 0);
  function joinSong() {   // mitsingen: ab der nächsten Zeile singt eine eigene Stimme mit (ohne Lied: eins anstimmen)
    if (!sing) { startSong(); return; } if (sing.joined) return; sing.joined = true;
    const j = sing.lines.findIndex((l) => l.at >= sing.t - 0.05), seq = [];
    if (j >= 0) { for (const l of sing.lines.slice(j)) seq.push(...l.notes); audio?.join?.(seq, { delay: Math.max(0, sing.lines[j].at - sing.t) }); }
    S.songs++; save();
    for (const f of crew.singers || []) hearts?.(f.getWorldPosition(new THREE.Vector3()).add(_w.set(0, 1.3, 0)), 2);
    onThing?.('train-sing', { title: sing.song.title, n: S.songs }); paint(true); }
  function tickSong(dt) {
    sing.t += dt; const i = sing.lines.findIndex((l) => sing.t >= l.at && sing.t < l.at + l.dur); if (i !== sing.line && i >= 0) { sing.line = i; paint(true); }
    const ph = performance.now() / 1000; for (const [k, f] of (crew.singers || []).entries()) { const P = f.userData.parts; if (P.head) P.head.rotation.z = Math.sin(ph * 2.4 + k) * 0.12; if (P.armR) P.armR.rotation.x = -0.5 - Math.abs(Math.sin(ph * 2.4 + k)) * 0.5; }
    if (sing.t > sing.total || !IN.on) endSong();
  }
  function endSong() { if (!sing) return; sing.handle?.stop?.(); sing = null; for (const f of crew.singers || []) { const P = f.userData.parts; if (P.head) P.head.rotation.z = 0; if (P.armR) P.armR.rotation.x = -0.5; } paint(true); }

  // ---------- Anzeige ----------
  const $ = (id) => document.getElementById(id);
  const hud = $('tr-hud'), elStatus = $('tr-status'), btnBox = $('tr-btns'), tkEl = $('tr-ticket'), tkWord = $('tk-word'), tkNote = $('tk-note');
  btnBox?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; b.blur?.(); const k = b.dataset.k;
    if (k === 'stand') { if (IN.bed) getUp(); else standUp(); } else if (k === 'whistle') whistle(); else if (k === 'sing') joinSong(); else if (k === 'songs') toggleSongs(); else if (k === 'sip') sip(); else if (k === 'put' || k === 'take') mugKey(); else if (k === 'ticket') showTicket(-1, 0); else if (k === 'off') getOff(); else if (k.startsWith('route:')) { R.next = k.slice(6); } else if (k === 'again') { if (R.state === 'arrived') { R.state = 'boarding'; R.t = 1.5; onThing?.('train-again'); } } paint(true); });
  tkEl?.addEventListener('click', () => hideTicket());
  let shownKey = '', shownStatus = '', stamp = '';
  function paint(force) {
    if (!hud) return;
    if (!IN.on) { if (!hud.hidden) hud.hidden = true; shownKey = ''; return; }
    hud.hidden = false;
    let status;
    if (IN.bed) status = '💤 Gute Nacht … geweckt wirst du ' + (toNorthPole() ? 'am Nordpol.' : 'am Dorfbahnhof.');
    else if (R.state === 'boarding') status = at.boardText || (at === villageStop && routes[R.next]?.available() && routes[R.next].boardText) || '🚂 Gleich geht es los – such dir einen Fensterplatz!';
    else if (R.state === 'arrived') status = at.arrivedText || '🚉 Dorfbahnhof! Aussteigen an der Tür – oder noch eine Runde?';
    else if (R.state === 'stopping') status = '🛑 Der Zug hält an der nächsten sicheren Stelle …';
    else if (R.ann && R.ann.t > 0) status = R.ann.text;
    else if (sing && sing.line >= 0) status = '🎵 „' + sing.lines[sing.line].text + '“';
    else status = IN.car === 2 && !IN.seat ? '🛏️ Pst … im Schlafwagen. Leg dich hin und wach erst am Ziel wieder auf.' : IN.seat ? '🪟 Schön hier am Fenster. ' + (touch ? 'Wischen = umschauen.' : 'Maus = umschauen.') : IN.car === 1 ? '☕ Im Kakaowagen gibt es heiße Schokolade an der Theke.' : '🚃 ' + (touch ? 'Joystick = gehen, wischen = umschauen.' : 'W A S D = gehen, Maus = umschauen.');
    if (status !== shownStatus) { shownStatus = status; elStatus.textContent = status; }
    const B = [];
    if (IN.seat || IN.bed) B.push(['stand', '🚶', 'Aufstehen']);
    B.push(['whistle', '📣', 'Pfeifen' + (touch ? '' : ' (Q)')]);
    B.push(['sing', '🎵', sing ? (sing.joined ? 'Singe mit …' : 'Mitsingen') : 'Lied anstimmen']);
    B.push(['songs', autoSongs ? '🎶' : '🔕', autoSongs ? 'Lieder: an' : 'Lieder: aus']);
    if (IN.mug) B.push(['sip', '☕', 'Schluck']);
    if (IN.mug && (placeNear() || atCounter())) B.push(['put', '🍽️', atCounter() ? 'Zurückgeben' + (touch ? '' : ' (B)') : 'Abstellen' + (touch ? '' : ' (B)')]);
    else if (!IN.mug && mugNear()) B.push(['take', '☕', 'Becher nehmen' + (touch ? '' : ' (B)')]);
    B.push(['ticket', '🎫', 'Fahrkarte']);
    if (R.state === 'arrived' && at === villageStop) B.push(['again', '🔁', 'Noch eine Runde']);
    { const av = Object.values(routes).filter((r) => !r.hidden && r.available()); if (av.length > 1 && at === villageStop && (R.state === 'boarding' || R.state === 'arrived')) for (const r of av) B.push(['route:' + r.id, r.emoji || '🚂', r.name + (R.next === r.id ? ' ✓' : '')]); }
    B.push(['off', '🛑', R.state === 'ride' ? 'Aussteigen' : R.state === 'stopping' ? 'Hält gleich …' : 'Aussteigen']);
    const key = B.map((b) => b.join('|')).join(';') + (sing?.joined ? 'j' : '');
    if (key !== shownKey || force) { shownKey = key; btnBox.innerHTML = B.map(([k, e, t]) => '<button data-k="' + k + '" title="' + t + '" aria-label="' + t + '"' + (k === 'sing' && sing?.joined ? ' class="on"' : '') + '>' + e + '<span class="l"> ' + t + '</span></button>').join(''); }
  }
  function showTicket(fresh, dur) {
    if (!tkEl) return; tkWord.innerHTML = WORD.split('').map((ch, i) => '<span class="' + (i < S.holes ? 'hole' : '') + (i === fresh ? ' fresh' : '') + '">' + ch + '</span>').join('');
    tkNote.textContent = S.holes >= WORD.length ? '✨ Alle Buchstaben geknipst: ' + WORD + '! Du bist Ehrenfahrgast des PolarXpress. Weiterfahren darfst du natürlich trotzdem.' : 'Jede ganze Runde knipst der Schaffner einen Buchstaben. ' + S.holes + ' von ' + WORD.length + ' – noch ' + (WORD.length - S.holes) + (WORD.length - S.holes === 1 ? ' Fahrt.' : ' Fahrten.') + (stamp ? ' ' + stamp : '');
    tkEl.hidden = false; ticketT = dur ? dur / 1000 : 0;
  }
  function hideTicket() { if (tkEl) tkEl.hidden = true; ticketT = 0; }

  // X: Fahrkarte zu, aufstehen, sonst aussteigen
  function escape() { if (tkEl && !tkEl.hidden) { hideTicket(); return true; } if (IN.bed) { getUp(); return true; } if (IN.seat) { standUp(); return true; } return getOff(); }
  function key(code) {
    if (!IN.on) return false;
    if (code === 'KeyQ') { whistle(); return true; } if (code === 'KeyL') { joinSong(); return true; } if (code === 'KeyB') { mugKey(); return true; } if (code === 'KeyK') { if (tkEl.hidden) showTicket(-1, 0); else hideTicket(); return true; }
    return false;
  }

  Object.assign(api, {
    onDeck: () => { fl = 1; },   // zurück aus dem Warteraum: wieder oben auf dem Bahnsteig
    walk, update, collide, ground: (dt) => ground(dt), escape, key, exit,
    safePose: () => { const p = platformSpot(); return { x: p.x, z: p.z, yaw: p.yaw, pitch: -0.05 }; },
    routes, feature: site.feature, ensure: () => ensureModels(), clearFirs,
    // Röhre des Tunnelbergs (für das Schneemobil, northpole.js): local = Tunnelachse (x längs, Portale bei ±TL/2; z quer), deep = tief genug drin,
    // end(dir) = Stelle kurz vor dem Portal in Richtung dir (+1 = Fahrtrichtung des Zugs), Kurs hinaus; out(x, z) = Stellplatz neben dem nächsten Portal, falls (x, z) in der Röhre liegt
    tube: { len: TL, local: (x, z) => TUN.local(x, z), dir: (h) => (Math.sin(h) * TUN.f.x + Math.cos(h) * TUN.f.z >= 0 ? 1 : -1),
      deep: (x, z) => { const q = TUN.local(x, z); return Math.abs(q.x) < TL / 2 - 2 && Math.abs(q.z) < 2.0; },
      end: (dir) => { const w = TUN.world(dir * (TL / 2 - 0.6), 0); return { x: w.x, z: w.z, h: w.yaw + (dir > 0 ? 0 : Math.PI) }; },
      out: (x, z) => { const q = TUN.local(x, z); if (!inBore(q)) return null; const sg = q.x < 0 ? -1 : 1, w = TUN.world(sg * (TL / 2 + 3.5), -3.4); return { x: w.x, z: w.z, h: w.yaw + (sg > 0 ? 0 : Math.PI) }; } },
    addRoute: (r) => { routes[r.id] = { available: () => true, speed() { return this.cruise || 5; }, sights: [], track: baseTrack, ...r }; paint(true); return routes[r.id]; },   // weiteres Ziel (z. B. Nordpol, Aufgabe 9)
    chooseRoute: (id) => { if (routes[id]) { R.next = id; paint(true); } },
    // für Routen zu einem anderen Ziel: umsteigen auf eine andere Route/Strecke (Tempo bleibt), an fremdem Halt halten, im Dorf ankommen, Szene wechseln
    transfer: (id, sL) => { const r = routes[id]; if (!r) return; R.route = r; R.sL = sL; R.u = 0; R.lastSight = -1; R.braked = false; placeTrain(R.sL); },
    halt: (stop) => { at = stop; R.state = 'arrived'; R.v = 0; R.idle = 0; placeTrain(R.sL); doors(true); audio?.from?.('lok', vehicles[0].g, () => audio.hiss(0.8)); paint(true); },
    // leer an einen fremden Halt stellen (true = steht dort); solange das Modell noch lädt oder kein Zug fährt: false
    callTo: (sc, id, sL, stop) => { if (!trainBuilt || U.locked || IN.on || !routes[id]) return false; clearMugs(); setBoardThings(false); trainG.visible = true; stageTo(sc); api.transfer(id, sL); api.halt(stop); crewOnPlatform(); return true; },
    arriveHome: (punchIt = false) => { at = villageStop; stageTo(null); R.sL = STOP; arrive(); if (punchIt) punch(); paint(true); },
    stage: (sc) => stageTo(sc), home: () => goHome(), say: (t) => say(conductorFig, t), crewOut: () => crewOnPlatform(),
    boardSpots: () => cars.map((c, ci) => { const p = doorWorld(ci); return { x: p.x, z: p.z }; }), board: (ci) => board(ci),
    ride: () => ({ state: R.state, u: R.u, sL: R.sL, v: R.v, route: R.route?.id || null, stop: at.id, on: IN.on, built: trainBuilt, doors: !!doorsOpen }),
    ticketStamp: (t) => { stamp = t; },
    // Freischaltung (aus world.setDay): Tage für Tafel und Schaffner; gesperrt = kein Zug kommt (wer drin ist, steht danach auf dem Bahnsteig)
    setUnlock: ({ iso, village, northPole, villageOpen, npOpen }) => {
      boardDay = iso; Object.assign(U, { village, northPole, villageOpen, npOpen, locked: !villageOpen }); paintBoard();
      if (U.locked && (R.state !== 'away' || IN.on || stage || at !== villageStop)) goHome();
    },
    boardInfo: () => ({ day: boardDay, now: U.npOpen, villageOpen: U.villageOpen, dates: { village: U.village, northPole: U.northPole }, key: boardKey, planes: SN.boardPlanes || 0 }),
    pos: () => (trainG.visible ? { x: vehicles[0].g.position.x, z: vehicles[0].g.position.z } : null),
    // Hilfen für automatische Tests
    info: () => ({ route: R.route?.id || null, next: R.next, stop: at.id, staged: !!stage, state: R.state, sL: R.sL, u: R.u, v: R.v, len: L, on: IN.on, car: IN.car, x: IN.x, z: IN.z, seat: IN.seat ? { x: IN.seat.x, z: IN.seat.z } : null, bed: IN.bed ? { x: IN.bed.x, z: IN.bed.z } : null, asleep: asleep(), mug: IN.mug, sips: IN.sips, mugs: placed.map((m) => ({ car: m.car, x: m.pl.x, z: m.pl.z, counter: !!m.pl.counter, sips: m.sips })), holes: S.holes, rides: S.rides, word: WORD, chocos: S.chocos, whistles: S.whistles, songs: S.songs, autoSongs,
      singing: sing ? { title: sing.song.title, line: sing.line, joined: sing.joined } : null, doors: !!doorsOpen, visible: trainG.visible, built: trainBuilt, models: { ...models }, prompt: prompt?.label || null, tunnel: tunnelK, fl, interior: interiorOn,
      board: boardThings.map((t) => ({ x: t.x, z: t.z })), ann: R.ann?.t > 0 ? R.ann.text : null, ticket: tkEl ? !tkEl.hidden : false, cam: camera.position.toArray() }),
    act: (k, v) => ({ arrive: () => { if (R.state === 'away' || R.state === 'leaving') startArrival(); }, now: () => { if (R.state === 'arriving' || R.state === 'return') { R.sL = STOP - 0.001; } }, board: () => board(v || 0),
      depart: () => { if (R.state === 'boarding') R.t = 99; }, skip: () => { if (R.state === 'ride') { const rt = R.route, tl = rt.track.len; R.u = Math.min(rt.len - 0.5, v); R.sL = ((rt.start + R.u) % tl + tl) % tl; placeTrain(R.sL); const cs = ((R.sL - 14) % tl + tl) % tl; R.lastSight = (rt.sights || []).reduce((k, g, i) => (g.s + 30 <= cs ? i : k), -1); } },
      at: () => { IN.x = v.x; IN.z = v.z; IN.vx = IN.vz = 0; IN.car = v.car ?? IN.car; IN.seat = null; document.body.classList.remove('tr-sit'); collideIn(); if (cars[IN.car]) IN.lastYaw = cars[IN.car].yaw; return { x: IN.x, z: IN.z, car: IN.car }; }, look: () => { const o = typeof v === 'object' ? v : { yaw: v }; player.yaw = cars[IN.car].yaw + o.yaw; player.pitch = o.pitch ?? -0.05; }, sit: () => sitDown(v != null ? cars[IN.car].seats[v] : nearSeat()), stand: () => standUp(), order: () => order(), sip: () => sip(), mug: () => mugKey(), whistle: () => whistle(),
      lie: () => lieDown(nearBed()), getUp: () => getUp(), sing: () => joinSong(), song: () => startSong(v), toggleSongs: () => toggleSongs(), songT: () => { R.songT = v; }, off: () => getOff(), again: () => { if (R.state === 'arrived') { R.state = 'boarding'; R.t = 1.5; } }, ticket: () => showTicket(-1, 0), hideTicket: () => hideTicket(), near: () => chooseAct()?.label || null, reset: () => { for (const k of Object.keys(S)) S[k] = 0; save(); },
      setHoles: () => { S.holes = clamp(v | 0, 0, WORD.length); save(); }, floor: () => fl, setFloor: () => { fl = flS = +v || 0; }, sweep: () => api.sweep(), vehicles: () => vehicles.map((x) => ({ n: x.n, x: x.g.position.x, y: x.g.position.y, z: x.g.position.z, yaw: x.yaw })),
      wolves: () => ({ ear: { ...WOLF_EAR }, list: wolves.map((w) => ({ x: w.x, z: w.z, y: w.g.position.y, howl: w.howl })), firs: firs.filter((f) => !f.hill).map((f) => ({ x: f.x, z: f.z, h: f.h })) }) })[k]?.(),
    screen: (wx, wy, wz) => { const p = new THREE.Vector3(wx, wy, wz).project(camera); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, on: p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 }; },
    sweep: (cx = 1.48, cz = 5.43) => {   // äußerste Ecken der Wagenbühnen über die ganze Runde: größter seitlicher Abstand zur Gleismitte (für Prüfungen)
      const out = { all: 0, viaduct: 0, tunnel: 0, sAll: 0 };
      for (let sL = 0; sL < L; sL += 0.5) for (const c of CONSIST.filter((x) => x.car !== undefined)) {
        const s = sL + c.off; path.at(s + c.h, _p); path.at(s - c.h, _q); const mx = (_p.x + _q.x) / 2, mz = (_p.z + _q.z) / 2, yaw = Math.atan2(_p.x - _q.x, _p.z - _q.z), co = Math.cos(yaw), si = Math.sin(yaw);
        for (const lx of [-cx, cx]) for (const lz of [-cz, cz]) { const x = mx + lx * co + lz * si, z = mz - lx * si + lz * co, n = path.nearest(x, z), d = Math.abs(n.q), w = ((n.s % L) + L) % L;
          if (d > out.all) { out.all = d; out.sAll = w; } if (Math.abs(w - VM) < VH) out.viaduct = Math.max(out.viaduct, d); if (Math.abs(w - ST) < TL / 2) out.tunnel = Math.max(out.tunnel, d); }
      }
      return out; },
    envelope: (half = 1.8) => {   // Lichtraum entlang der ganzen Runde: Abtastpunkte links/rechts (für Prüfungen)
      const out = []; for (let s = 0; s < L; s += 1) { path.at(s, _p); for (const q of [-half, 0, half]) out.push({ s, x: _p.x + _p.hz * q, z: _p.z - _p.hx * q, y: railY(s) }); } return out; },
  });
  { const q = new THREE.Vector3(); api.inRoom = (x, y, z) => { const c = cars[IN.car]; if (!c) return false; c.g.worldToLocal(q.set(x, y, z)); return Math.abs(q.x) < 1.38 && (Math.abs(q.z) < 5.15 || openEnd(IN.car, q.z < 0 ? -1 : 1)); }; }   // Kamera von hinten: bleibt zwischen den Wagenwänden
  Object.defineProperty(api, 'tp', { get: () => { const c = cars[IN.car]; return IN.on && c ? { g: c.g, yaw: c.yaw, x: IN.x, z: IN.z, seat: IN.seat, bed: IN.bed, mug: IN.mug > 0, mugT, sip: IN.sipT > 0 ? Math.sin(Math.PI * Math.min(1, (1.1 - IN.sipT) / 1.1)) : 0 } : null; } });   // für die Ansicht von hinten (thirdperson.js)
  Object.defineProperties(api, { locked: { get: () => U.locked }, on: { get: () => IN.on }, riding: { get: () => IN.on }, visible: { get: () => trainG.visible } });
  // Zug-Hindernis für Dorfbewohner: Bahnhof
  figBlockers?.push({ x: stationXZ.x, z: stationXZ.z, r: 8 });
  return api;
}
