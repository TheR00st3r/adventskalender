// Skisprung am Skihang: parallel zur Piste, östlich außerhalb von Ostkamm und Umfahrung. Rein rechnerischer Teil (Gelände und Profil) und – weiter unten – Schanze und Spiel.
// Lokale Koordinaten wie in skihang.js: s = Meter hangaufwärts ab der Talkante, w = Meter quer zur Pistenmitte (x = XC + w, z = ZB - s), talwärts = +z.
// EIN Höhenprofil jumpY(s) für Gelände, Schanzenbau und Spiel: so passen Anblick und Weite immer zusammen.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAETZE } from './plaetze.js';
import { createAnlage } from './schanzenanlage.js';
import { levelOf, rate } from './wettkampf.js';
import { goal } from './rekorde.js';

export const XC = 28, ZB = -92, HB = 4.5;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Lage: Mitte der Bahn, halbe Breite des ebenen Streifens, Böschung zu beiden Seiten (zum Tisch hin breiter, dort wird aufgeschüttet)
export const JUMP = {
  w: 175, half: 9,
  sLip: 128,      // Schanzenkante (Tisch endet hier)
  sTop: 164,      // oberes Ende des Anlaufs (Startbalken)
  s0: -14,        // unteres Ende des Auslaufs (davor die Bande, dann fällt der Boden ins Tal ab)
};
// Rillen im Anlauf: Abstand von der Mitte, Breite, Tiefe (senkrecht zur Bahn). Maß geben die Beine der Figur vor; Rillen, eigene Ski und Dorfspringer richten sich danach
export const SPUR = { x: 0.13, b: 0.19, t: 0.04 };
export const spurTief = (g) => 0.02 + SPUR.t * Math.sqrt(1 + g * g) - 0.008;   // so weit sinken die Ski bei Neigung g aus ihrer Höhe 2 cm über der Bahn in die Rille
// Neigung hangaufwärts (dY/ds) an Stützstellen: fast ebener Auslauf, Aufsprunghang mit steilster Stelle um den K-Punkt, am Tisch leicht nach vorn geneigt
const GRADE = [[24, 0.04], [40, 0.3], [52, 0.26], [72, 0.46], [84, 0.6], [102, 0.68], [118, 0.66], [126, 0.5], [128, 0.2], [136, 0]];
const grade = (s) => {
  if (s <= GRADE[0][0]) return GRADE[0][1]; if (s >= GRADE.at(-1)[0]) return 0;
  for (let i = 1; i < GRADE.length; i++) if (s <= GRADE[i][0]) { const [a, ga] = GRADE[i - 1], [b, gb] = GRADE[i], t = (s - a) / (b - a); return ga + (gb - ga) * t * t * (3 - 2 * t); }
  return 0;
};

// Profil ab s = -44 in 0,25-m-Schritten aufintegriert; y40 = Höhe bei s = 40 (Anker)
const PS = 0.25, PN0 = -44;
export function makeJumpProfile(y40) {
  const N = Math.ceil((220 - PN0) / PS), Y = new Float32Array(N + 2), i40 = Math.round((40 - PN0) / PS);
  Y[i40] = y40;
  for (let i = i40 + 1; i <= N + 1; i++) Y[i] = Y[i - 1] + grade(PN0 + (i - 0.5) * PS) * PS;
  for (let i = i40 - 1; i >= 0; i--) Y[i] = Y[i + 1] - grade(PN0 + (i + 0.5) * PS) * PS;
  const yAt = (s) => { const f = (Math.max(PN0, Math.min(PN0 + N * PS, s)) - PN0) / PS, i = Math.floor(f); return Y[i] + (Y[i + 1] - Y[i]) * (f - i); };
  return { yAt, slopeAt: grade, yLip: yAt(JUMP.sLip) };
}

// Der Schanzenberg: Bahn und Landefläche liegen in einer Rinne an der Flanke eines Berges. Die Flanken steigen seitlich noch etwas an (höher, je weiter oben),
// fallen dann weit zum Umland ab; hinter dem Turm läuft der Berg auf der Rückseite aus. Unten geht die Landefläche wie die Piste in den Talboden über.
export const JUMP_REACH = { q: 9 + 95, s0: -42, s1: 262 };   // Grenzen des Berges (|w − Mitte|, s): außerhalb bleibt der Boden unverändert
export const JUMP_WAY = [[92, 14], [104, -12], [128, -40], [152, -62], [180, -72], [203, -80]];   // Fußweg vom Dorfrand (x, z)
// Reicht ein Kreis (x, z, r) in den Schanzenberg oder an den Fußweg? (dort dürfen keine Fernberge stehen, world.js)
export function nearJump(x, z, r) {
  const cx = XC + JUMP.w, dx = Math.max(0, Math.abs(x - cx) - JUMP_REACH.q), dz = Math.max(0, z - (ZB + 20), ZB - JUMP_REACH.s1 - z);
  if (Math.hypot(dx, dz) < r) return true;
  return JUMP_WAY.some(([bx, bz], i) => { if (!i) return false; const [ax, az] = JUMP_WAY[i - 1], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))); return Math.hypot(ax + ex * t - x, az + ez * t - z) < r + 12; });
}
const STUFE = 23;
export function jumpShape(s, w, b, yAt) {
  let q = Math.abs(w - JUMP.w); if (s <= JUMP_REACH.s0 || s >= JUMP_REACH.s1 || q >= JUMP_REACH.q) return b;
  if (w > JUMP.w && q > JUMP.half) q = q < STUFE ? JUMP.half : JUMP.half + (q - STUFE) * (JUMP_REACH.q - JUMP.half) / (JUMP_REACH.q - STUFE);   // östlich eine quer ebene Stufe für Schrägaufzug und Bahnsteige, erst dahinter die Flanke
  const H = JUMP.half, rel = Math.max(0, yAt(s) - HB) * (1 - ss(176, 250, s));        // Höhe der Bahn über dem Talboden (hinter dem Turm läuft sie aus)
  const rim = 0.34 * ss(36, 130, s) * ss(H, H + 26, q), cross = (1 + rim) * (1 - ss(H + 28, H + 90, q));   // Rinne, Flanken mit Rand, dann Abfall nach außen
  const rock = 3.2 * ss(H + 8, H + 34, q) * (1 - ss(H + 60, H + 90, q)) * ss(30, 120, s) * (Math.sin(s * 0.075 + q * 0.06) + 0.6 * Math.sin(s * 0.19 - q * 0.11 + 1));   // Felsrippen an den Flanken
  const Hm = HB + rel * cross + rock * (rel / 60) + (b - HB) * ss(H + 22, H + 80, q);
  const v = 1 - ss(24, 40, Math.abs(w - JUMP.w));   // der lange Auslauf reicht weiter ins Tal als die Flanken
  return b + (Hm - b) * ss(-20 + (JUMP_REACH.s0 + 20) * v, 4 + (JUMP.s0 - 4) * v, s);
}

// ======================= Physik (rein rechnerisch, ohne Grafik: lässt sich in Node durchrechnen) =======================
export const G = 9.81;
// Anlauf: gerades Stück mit Neigung, vorn eine Kurve in den leicht nach vorn geneigten Tisch. Neigung hangaufwärts, positiv; Höhe oberhalb der Kante aufintegriert
const IN_GRADE = (s) => (s <= 134 ? 0.2 : s >= 148 ? 0.64 : 0.2 + 0.44 * ss(134, 148, s));
export function makeInrun(yLip) {
  const S0 = JUMP.sLip, N = Math.ceil((JUMP.sTop + 6 - S0) / 0.25), Y = new Float32Array(N + 2); Y[0] = yLip;
  for (let i = 1; i <= N + 1; i++) Y[i] = Y[i - 1] + IN_GRADE(S0 + (i - 0.5) * 0.25) * 0.25;
  return { yAt: (s) => { const f = (Math.max(S0, Math.min(S0 + N * 0.25, s)) - S0) / 0.25, i = Math.floor(f); return Y[i] + (Y[i + 1] - Y[i]) * (f - i); }, grade: IN_GRADE };
}
// Einstellwerte (hier an einer Stelle, damit Weiten und Schwierigkeit leicht zu verändern sind)
export const TUNE = {
  kdBase: 0.0016, kdBad: 0.0042, roll: 0.25,           // Anlauf: Luftwiderstand je nach Hocke (gut/schlecht), Rollwiderstand
  crouchEnd: 16,                                       // ab hier (m vor der Kante, rund 1 s) steht die Hocke fest: nur noch der Absprung zählt
  boenKraft: 2.4,                                      // Stärke der zufälligen Böen
  takeWin: 14, takePerfect: 1.2, takeVy: 5,            // Absprung: Fenster vor der Kante (m), „Perfekt“-Bereich, Sprungkraft (m/s) bei perfektem Zeitpunkt
  kL: 0.0118, kD: 0.0030, kDbad: 0.0032, aqMin: 0,       // Flug: Auftrieb und Widerstand (je Quadrat der Geschwindigkeit), Auftrieb bei schlechtester Balance
  flare: 15, flareDrag: 1.6,                           // Landeanflug nach dem Drücken: zusätzlich nach unten, mehr Widerstand
};
// Hocke im Anlauf: Marker h (0 tief … 1 aufrecht) steigt von selbst, mit Hoch/Runter hält man ihn im wandernden Sollbereich
export const crouchOpt = (t) => 0.3 + 0.13 * Math.sin(0.7 * t + 0.6) + 0.04 * Math.sin(2.3 * t);
export const crouchQ = (h, t) => 1 - ss(0.05, 0.4, Math.abs(h - crouchOpt(t)));
export function crouchStep(c, dt, f) {   // c = { h, t, q }
  c.t += dt; c.h = Math.max(0, Math.min(1, c.h + (0.3 + 1.7 * f) * dt)); const q = crouchQ(c.h, c.t); c.q += (q - c.q) * Math.min(1, dt * 8); return c;
}
export const hockeFest = (r) => r.s - JUMP.sLip <= TUNE.crouchEnd;
export function inrunStep(r, dt, inrun, q) {   // r = { s, v }; zurück: true sobald die Kante erreicht ist
  const g = IN_GRADE(r.s), n = Math.sqrt(1 + g * g), kd = TUNE.kdBase + TUNE.kdBad * (1 - q);
  r.v = Math.max(0, r.v + (G * g / n - kd * r.v * r.v - TUNE.roll) * dt); r.s -= r.v / n * dt; r.y = inrun.yAt(r.s);
  return r.s <= JUMP.sLip;
}
// Balance in der Luft: instabil (kippt weg), Böen, der Sollpunkt wandert; mit den vier Pfeilen gegenhalten
export const balOpt = () => [0, 0];   // nur links/rechts; der Sollpunkt liegt fest in der Mitte
// Böen eines Sprungs: Ruhe bis t0, dann schwillt die erste Böe zu einer zufälligen Seite an, danach wechselnd
export const neueBoen = (rnd = Math.random) => ({ t0: 0.3 + 0.4 * rnd(), s: rnd() < 0.5 ? -1 : 1, w: 1.7 + 0.6 * rnd(), w2: 2.8 + 1.2 * rnd(), a2: (rnd() < 0.5 ? -1 : 1) * 0.35 });
const boe = (B, t) => { const u = t - B.t0; return u <= 0 ? 0 : TUNE.boenKraft * B.s * ss(0, 0.5, u) * (Math.sin(B.w * u + 0.5) + B.a2 * Math.sin(B.w2 * u)); };
export function balStep(b, dt, inp) {   // b = { x, y (immer 0), vx, vy, t, aq }; inp.s: rechts positiv
  b.t += dt; const ox = balOpt(b.t)[0], t = b.t;
  const gx = boe(b.boe, t);
  b.vx += (4.0 * (b.x - ox) + gx + 15 * inp.s - 2.6 * b.vx) * dt;
  b.x = Math.max(-1.4, Math.min(1.4, b.x + b.vx * dt)); b.y = 0; b.vy = 0;
  if (Math.abs(b.x) >= 1.4) b.vx *= -0.3;
  b.err = Math.abs(b.x - ox); const aq = 1 - ss(0.1, 0.85, b.err); b.aq += (aq - b.aq) * Math.min(1, dt * 6); return b;
}
// Absprung: Abstand zur Kante (m, waagerecht) → Güte 0…1; zu früh (über takeWin) ist ein Stolpern
export const takeQuality = (xr) => (xr > TUNE.takeWin ? -1 : Math.pow(1 - Math.max(0, xr) / TUNE.takeWin, 1.6));
// Flug in der senkrechten Ebene (s waagerecht talwärts, y hoch); f = { s, y, vh, vy, t, flare }
export function flightStep(f, dt, aq) {
  const V = Math.max(1, Math.hypot(f.vh, f.vy)), uh = f.vh / V, uy = f.vy / V, a = f.flare ? 0 : TUNE.aqMin + (1 - TUNE.aqMin) * aq;
  const lift = TUNE.kL * a * V * V, drag = (TUNE.kD + TUNE.kDbad * (1 - aq)) * V * V * (f.flare ? TUNE.flareDrag : 1);
  f.vh += (-uy * lift - uh * drag) * dt; f.vy += (uh * lift - uy * drag - G - (f.flare ? TUNE.flare : 0)) * dt;
  f.s -= f.vh * dt; f.y += f.vy * dt; f.t += dt; return f;
}
// Auslauf: frei ausgleiten, dann querstellen und mit den Kanten bremsen, Halt bei s = halt. o: { s, vh }, dazu kommen q (Sekunden seit dem Querstellen), turn (Drehwinkel) und lean (Neigung zum Hang)
export const QUER = 1.4; const BREMS = 11;
export const auslauf0 = (s, vh) => ({ s, vh, q: 0, turn: 0, lean: 0 });
export function auslaufStep(o, dt, halt) {
  const a = o.vh * o.vh / (2 * Math.max(0.3, o.s - halt)); if (o.q || a >= BREMS) { o.q += dt; o.vh = Math.max(0, o.vh - Math.max(3, a) * dt); } else o.vh = Math.max(0, o.vh - dt);
  o.s -= o.vh * dt; o.turn = QUER * ss(0, 0.5, o.q); o.lean += ((o.q ? 0.36 * Math.min(1, o.vh / 5) : 0) - o.lean) * (1 - Math.exp(-dt * 9)); return o;
}
// Schneefahne: Körner fliegen von den quer gestellten Ski talwärts und fallen zurück in den Schnee (ein Zeichenaufruf für alle Springer)
export function createFahne(parent, map) {
  const N = 420, pos = new Float32Array(N * 3).fill(-999), vel = new Float32Array(N * 3), boden = new Float32Array(N), geo = new THREE.BufferGeometry(); let next = 0, lebt = 0; geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map, color: 0xffffff, size: 0.11, transparent: true, opacity: 0.85, depthWrite: false })); pts.frustumCulled = false; pts.visible = false; parent.add(pts);
  return {
    pts, get lebt() { return lebt; },
    wirf(o, dt, x, y, z) {   // o: Auslauf (auslaufStep), Ort der Ski in der Welt
      if (!o.q || o.vh < 0.8) return; const k = Math.min(1, o.vh / 12); o.korn = (o.korn || 0) + dt * (150 + 380 * k);
      for (; o.korn >= 1; o.korn--) { const i = next++ % N, l = (Math.random() - 0.5) * 1.7, r = Math.random(); pos.set([x + l * Math.sin(o.turn), y + 0.05, z + l * Math.cos(o.turn) + 0.12], i * 3); vel.set([(Math.random() - 0.5) * 1.6, 0.5 + r * (1 + 2.4 * k), o.vh * (0.75 + Math.random() * 0.4) + 0.5], i * 3); boden[i] = y - 0.12; }
    },
    step(dt) {
      lebt = 0; for (let i = 0; i < N; i++) { const j = i * 3; if (pos[j + 1] < -900) continue; vel[j + 1] -= 7 * dt; for (let k = 0; k < 3; k++) pos[j + k] += vel[j + k] * dt; if (pos[j + 1] < boden[i]) pos[j + 1] = -999; else lebt++; }
      pts.visible = lebt > 0; geo.attributes.position.needsUpdate = true;
    },
  };
}
export const jumpDist = (s, y, yLip) => Math.hypot(JUMP.sLip - s, yLip - y);
export const crouch0 = () => ({ h: 0.85, t: 0, q: 0.5 }), bal0 = (boe = neueBoen()) => ({ x: 0, y: 0, vx: 0, vy: 0, t: 0, aq: 1, err: 0, boe });   // Beginn jedes Sprungs
export const READY = 2.4;                               // Sekunden am Balken, bevor es losgeht
// Von der Kante in die Luft: Tempo v entlang der Bahn und Güte q des Absprungs
export function flugStart(v, q, yLip) {
  const g = IN_GRADE(JUMP.sLip), n = Math.sqrt(1 + g * g);
  return { s: JUMP.sLip, y: yLip, vh: v / n, vy: -v * g / n + TUNE.takeVy * q, t: 0, flare: false };
}
// Bilanz eines Sprungs: Er wird nachgerechnet, erst fehlerfrei, dann Phase für Phase mit dem, was wirklich war (alles danach weiter fehlerfrei).
// Der Unterschied von einem Schritt zum nächsten ist der Verlust dieser Phase; zusammen ergeben sie genau die Lücke zwischen möglicher und erreichter Weite.
const H120 = 1 / 120, lim = (v) => Math.max(-1, Math.min(1, v)), r1 = (d) => Math.round(d * 10) / 10;
export function bestesTempo(inrun) {   // Tempo an der Kante bei durchgehend gehaltener Hocke
  const c = crouch0(), r = { s: JUMP.sTop, v: 0 }, f = () => lim((10 * (crouchOpt(c.t) - c.h) - 0.3) / 1.7);
  for (let t = 0; t < READY; t += H120) crouchStep(c, H120, f());
  do { if (!hockeFest(r)) crouchStep(c, H120, f()); } while (!inrunStep(r, H120, inrun, c.q));
  return r.v;
}
export function flugWeite(v, q, JP, yLip, flug, boe) {   // flug: aufgezeichnete Schritte [Dauer, Auftrieb]; ohne: Balance ruhig gehalten. Landung immer auf den Punkt
  const b = bal0(boe), f = flugStart(v, q, yLip); let aq = 1;
  for (let i = 0; i < 4000; i++) {
    let h = H120; if (flug) { if (i < flug.length) [h, aq] = flug[i]; } else aq = balStep(b, h, { s: lim(-(20 * b.x + 5 * b.vx)) }).aq;
    flightStep(f, h, aq); if (f.y <= JP.yAt(f.s) || f.s < 30) break;
  }
  return { d: jumpDist(f.s, Math.max(f.y, JP.yAt(f.s)), yLip), t: f.t };
}
export function sprungBilanz({ v, q, flug, dist, boe }, inrun, JP, yLip) {   // q < 0: gar nicht oder viel zu früh abgesprungen, dist 0: Sturz
  const vBest = bestesTempo(inrun), ab = q >= 0, real = ab ? flugWeite(v, q, JP, yLip, flug) : { d: 0, t: 0 };
  const w = [flugWeite(vBest, 1, JP, yLip, null, boe).d, flugWeite(v, 1, JP, yLip, null, boe).d, ab ? flugWeite(v, q, JP, yLip, null, boe).d : 0, real.d, dist].map(r1);
  return { moeglich: w[0], dist: w[4], vBest, kontakt: real.t, hocke: r1(w[0] - w[1]), absprung: r1(w[1] - w[2]), balance: r1(w[2] - w[3]), landung: r1(w[3] - w[4]) };
}

// ======================= Schanze und Spiel =======================
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const bas = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
function cvs(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// zusammengebackene Teile (Geometrie, Farbe) mit Vertexfarben
function bake(parts) {
  return mergeGeometries(parts.map(([g, c]) => {
    g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }), false);
}
const boxAt = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
// top: die weitesten Sprünge für die Rekordtafel, d = Meter, t = Zeitpunkt (0: Bestweite aus der Zeit vor der Tafel, ohne Datum)
// duo: die beiden Sprünge der besten Summe, sumT: ihr Zeitpunkt. Ältere Spielstände haben nur die Summe: dann passen vielleicht zwei der weitesten Sprünge dazu
const duoAus = (sum, top) => { for (const a of top) for (const b of top) if (sum && a !== b && Math.abs(a.d + b.d - sum) < 0.051) return { duo: a.t <= b.t ? [a.d, b.d] : [b.d, a.d], sumT: Math.max(a.t, b.t) }; return { duo: null, sumT: 0 }; };
const readBest = () => { try { const r = JSON.parse(localStorage.getItem('skisprung') || 'null'); if (r) { const b = +r.best || 0; const top = Array.isArray(r.top) ? r.top : b ? [{ d: b, t: 0 }] : [], sum = +r.sum || 0; return { level: levelOf(r), lost: r.lost | 0, wins: r.wins | 0, best: b, sum, ...(Array.isArray(r.duo) ? { duo: r.duo, sumT: +r.sumT || 0 } : duoAus(sum, top)), jumps: r.jumps | 0, top }; } } catch { /* egal */ } return { level: 1, lost: 0, wins: 0, best: 0, sum: 0, duo: null, sumT: 0, jumps: 0, top: [] }; };
// Dorfrekorde: Summe aus beiden Sprüngen eines Wettkampfs. Feste Liste, man selbst steht mit seiner besten Summe genau einmal dazwischen (me = [Name, Summe, [Sprung, Sprung], ich?], später auch Freunde)
export const DORFREKORDE = [['Monis Opa', 84, 81], ['Korbi', 81, 77], ['Noriko', 78, 74], ['Moni', 76, 72], ['Sven', 70, 66], ['Eetu', 63, 57]];   // Name und beide Sprünge; Moni, Korbi und Monis Opa sind auch die Marken der Dorfmeisterschaft (rekorde.js)
export const dorfliste = (me = []) => [...me, ...DORFREKORDE.map(([n, a, b]) => [n, a + b, [a, b]])].sort((a, b) => b[1] - a[1]).map(([n, d, duo, ich]) => [n, fmtM(d), !!ich, duo ? duo.map((x) => fmtM(x).slice(0, -2)).join(' + ') : '']);
const TOP = 5, WECHSEL = [2.5, 5];   // so viele weiteste Sprünge werden gespeichert; so viele Sekunden steht die Tafel auf Endstand und auf Dorfrekorden
// Was eine neue beste Summe in den Dorfrekorden bewirkt: Platz und wer dabei überholt wurde
export const aufstieg = (alt, neu) => { const V = DORFREKORDE.map(([n, a, b]) => [n, a + b]); return { platz: 1 + V.filter(([, d]) => d > neu).length, ueberholt: V.filter(([, d]) => d > alt && d <= neu).map(([n]) => n), erster: !alt, summe: neu }; };
export const fmtM = (m) => m.toFixed(1).replace('.', ',') + ' m';
export const wann = (t) => (t ? new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + ' Uhr' : 'ohne Datum');

// Stellen der Bahn in Weltkoordinaten (Mitte w = JUMP.w, Fahrtrichtung talwärts = +z)
export const planJump = () => ({ JUMP, TUNE, foot: { s: JUMP.sTop + 7, w: JUMP.w + 4.4 } });

export function createJump(env) {
  const { scene, camera, player, grp, audio, puff, say, heightAt, meshH, W, LOC, JP, glowTex, things, playerBlockers, onThing, buildVillager, gearGeo, hooks } = env;
  const jgrp = new THREE.Group(); scene.add(jgrp);   // alles von hier: nur in Sichtweite zeichnen (skihang.js update). An der Szene, nicht am Skihang: der blendet nach seinem eigenen Kasten aus, 70 m weiter westlich
  const RAISE = 1.3, yGnd = JP.yLip, yLip = yGnd + RAISE, inrun = makeInrun(yLip), WJ = JUMP.w;   // Die Kante liegt RAISE über dem Hang: man läuft nicht auf die Rampe, sie ist eine feste Wand
  const posW = (s, w = WJ) => W(s, w);
  const gY = (s, w = WJ) => { const p = W(s, w); return heightAt(p.x, p.z); };

  // ---------------- Bauwerk: Anlauf mit Tisch, Stützen, Startplattform ----------------
  const parts = [], STEEL = 0x8e97ab, DARK = 0x5c6479, ICE = 0xe8f4ff, SNOW = 0xf2f6fc, GROOVE = 0xcdd9ee, RED = 0xd8343c, WOOD = 0x8a5a34;
  const sBot = JUMP.sLip, sEnd = JUMP.sTop;
  const zoneCol = (xr) => {   // Absprungfenster, dezent: ab takeWin vor der Kante (blasse Linie) von weiß über blassgelb zu blassgrün
    const W = new THREE.Color(SNOW);
    if (xr > TUNE.takeWin + 0.6) return SNOW; if (xr > TUNE.takeWin) return new THREE.Color(0xe5484d).lerp(W, 0.6).getHex(); if (xr <= TUNE.takePerfect) return new THREE.Color(0x1fcf6a).lerp(W, 0.45).getHex();
    const q = takeQuality(xr); return new THREE.Color(0xffe27a).lerp(new THREE.Color(0x4fe08a), q).lerp(W, 0.7 - 0.2 * q).getHex();
  };
  const STEGE = (r) => { const i = SPUR.x - SPUR.b / 2, a = SPUR.x + SPUR.b / 2; return [[r - a, -(r + a) / 2], [2 * i, 0], [r - a, (r + a) / 2]]; };   // [Breite, Mitte] neben und zwischen den Rillen, r = halbe Breite der Bahn
  for (let s = sBot; s < sEnd; s += 0.5) {   // Fahrbahn: Spur aus Eis zwischen zwei Stahlwangen, Tisch vorn gelb abgesetzt
    const s1 = Math.min(sEnd, s + 0.5), y0 = inrun.yAt(s), y1 = inrun.yAt(s1), len = Math.hypot(0.5, y1 - y0) + 0.03, a = Math.atan2(y1 - y0, s1 - s), p = posW((s + s1) / 2);
    const cy = (y0 + y1) / 2;
    const base = (w, h, ox, oy, c) => { const g = new THREE.BoxGeometry(w, h, len); g.rotateX(a); g.translate(p.x + ox, cy + oy, p.z); parts.push([g, c]); };
    const lage = (w, h, ox, tief, c) => base(w, h, ox, -(tief + h / 2) / Math.cos(a), c);   // Oberseite liegt tief unter der Bahn, senkrecht zum Hang gemessen (sonst verschwinden die Rillen im Steilen)
    const zc = zoneCol(s - JUMP.sLip);   // Absprungfenster vor der Kante dezent getönt
    lage(2.6, 0.46, 0, SPUR.t, GROOVE);   // Grund der Rillen
    for (const [w, x] of STEGE(1.3)) lage(w, SPUR.t, x, 0, zc);   // alles gleich hoch, dazwischen genau zwei Rillen (je Ski eine)
    base(0.14, 0.5, -1.3, 0.35, SNOW); base(0.14, 0.5, 1.3, 0.35, SNOW);   // Geländer
  }
  { const p = posW(JUMP.sLip - 0.145), g = IN_GRADE(JUMP.sLip), a = Math.atan(g), kante = (w, h, x, tief) => parts.push([new THREE.BoxGeometry(w, h, 0.26).rotateX(a).translate(p.x + x, yLip - 0.145 * g - (tief + h / 2) / Math.cos(a), p.z), SNOW]);
    kante(3.0, 0.46, 0, SPUR.t); for (const [w, x] of STEGE(1.5)) kante(w, SPUR.t, x, 0); }   // Kante: die Rillen laufen bis ganz vorn durch
  const platY = inrun.yAt(JUMP.sTop);   // Startplattform: eben, mit Geländer und Startbank
  { const p = posW(JUMP.sTop + 2.5); parts.push([boxAt(3.4, 0.36, 5, p.x, platY - 0.22, p.z), GROOVE], ...STEGE(1.7).map(([w, x]) => [boxAt(w, 0.04, 5, p.x + x, platY - 0.02, p.z), SNOW]),
    [boxAt(0.12, 1.1, 5, p.x - 1.65, platY + 0.55, p.z), RED], [boxAt(0.12, 1.1, 5, p.x + 1.65, platY + 0.55, p.z), RED], [boxAt(1.8, 0.14, 0.4, p.x, platY + 0.5, posW(JUMP.sTop + 1.0).z), WOOD]); }
  // Stützen: je zwei Beine bis zum Boden, dazwischen Querstreben; oben am Turm kräftiger
  for (let s = JUMP.sLip + 1.5; s <= JUMP.sTop + 5; s += 5) {
    const p = posW(s), top = (s > JUMP.sTop ? platY : inrun.yAt(s)) - 0.5, big = s > JUMP.sTop - 6;
    for (const ox of [-1.2, 1.2]) { const g0 = gY(s, WJ + ox) - 0.5, h = top - g0; if (h > 0.2) parts.push([new THREE.CylinderGeometry(big ? 0.2 : 0.13, big ? 0.26 : 0.17, h, 8).translate(p.x + ox, g0 + h / 2, p.z), DARK]); }
    const g0 = gY(s) - 0.5; for (let y = g0 + 4; y < top - 0.3; y += 4.5) parts.push([boxAt(2.4, 0.1, 0.1, p.x, y, p.z), DARK]);
  }
  for (let s = JUMP.sLip - 0.8; s <= JUMP.sTop + 5; s += 1.2) { const q = posW(s); playerBlockers.push({ x: q.x, z: q.z, r: 1.6 }); }   // zu Fuß nicht hinein
  const body = new THREE.Mesh(bake(parts), lam(0xffffff, { vertexColors: true })); jgrp.add(body);
  { const lit = [];   // Lichtband außen an beiden Wangen, vorn grün
    for (let s = sBot; s < sEnd; s += 1) { const y0 = inrun.yAt(s), y1 = inrun.yAt(s + 1), p = posW(s + 0.5); for (const ox of [-1.39, 1.39]) { const g = new THREE.BoxGeometry(0.05, 0.07, Math.hypot(1, y1 - y0) + 0.02); g.rotateX(Math.atan2(y1 - y0, 1)); lit.push([g.translate(p.x + ox, (y0 + y1) / 2 + 0.52, p.z), s < sBot + TUNE.takeWin ? 0x6dffa0 : 0x9fd4ff]); } }
    jgrp.add(new THREE.Mesh(bake(lit), bas(0xffffff, { vertexColors: true, fog: false }))); }
  { // Zaun oben um Turm und Stationen (PLAETZE.schanzenzaun): zeigt, wie weit man gehen kann, und hält auch dicht
    const holz = [], stab = (a, b, w, c) => { const d = b.clone().sub(a), l = d.length(); holz.push([new THREE.BoxGeometry(w, l, w).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c]); };
    for (const L of PLAETZE.schanzenzaun) for (let k = 1; k < L.length; k++) {
      const [x0, z0] = L[k - 1], [x1, z1] = L[k], len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2)), P = Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; return new THREE.Vector3(x, heightAt(x, z), z); });
      P.forEach((p, i) => { holz.push([boxAt(0.15, 1.6, 0.15, p.x, p.y + 0.4, p.z), 0x5b3820], [boxAt(0.22, 0.09, 0.22, p.x, p.y + 1.24, p.z), SNOW]); if (i) for (const [h, w, c] of [[1.02, 0.11, WOOD], [0.56, 0.09, WOOD], [1.095, 0.07, SNOW]]) stab(P[i - 1].clone().setY(P[i - 1].y + h), p.clone().setY(p.y + h), w, c); });
      for (let i = 0, q = Math.ceil(len / 0.5); i <= q; i++) playerBlockers.push({ x: x0 + (x1 - x0) * i / q, z: z0 + (z1 - z0) * i / q, r: 0.4 });
    }
    jgrp.add(new THREE.Mesh(bake(holz), lam(0xffffff, { vertexColors: true })));
  }
  const anlage = createAnlage({ grp: jgrp, WJ, W, heightAt, JUMP, platY, bake, cvs, playerBlockers, buildVillager, say, audio, glowTex });

  // ---------------- Aufsprunghang: Weitenlinien (K-Punkt rot), Zahlen, Fähnchen ----------------
  const distS = (d) => { let s = JUMP.sLip; while (s > 26 && jumpDist(s, JP.yAt(s), yLip) < d) s -= 0.25; return s; };
  const lineGeo = (s0, s1, hw) => {   // Streifen quer zur Bahn auf dem Boden
    const pos = [], idx = [], K = 10; for (let i = 0; i <= 1; i++) for (let k = 0; k <= K; k++) { const p = posW(i ? s1 : s0, WJ - hw + (2 * hw) * k / K); pos.push(p.x, heightAt(p.x, p.z) + 0.06, p.z); }
    for (let k = 0; k < K; k++) { const a = k, b = k + 1, c = a + K + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const K_DIST = 70;
  const markMat = (c) => bas(c, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  const mk = [];
  for (let d = 20; d <= 100; d += 10) { const s = distS(d), red = d === K_DIST; mk.push([lineGeo(s, s - (red ? 0.9 : 0.5), JUMP.half), red ? 0xe5484d : 0x4a86e8]); }
  for (const [g, c] of mk) { const m = new THREE.Mesh(g, markMat(c)); jgrp.add(m); }
  for (let d = 30; d <= 90; d += 10) {   // Zahlen am Rand (Sprite)
    const t = cvs(128, 64, (c, w, h) => { c.fillStyle = d === K_DIST ? '#e5484d' : '#2a5fc2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#fff'; c.font = 'bold 40px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(d), w / 2, h / 2 + 2); });
    for (const side of [-1, 1]) { const p = posW(distS(d), WJ + side * (JUMP.half + 1.2)), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: true })); sp.position.set(p.x, heightAt(p.x, p.z) + 1.5, p.z); sp.scale.set(2.2, 1.1, 1); jgrp.add(sp); }
  }
  { const fl = [];   // Fähnchenstangen beidseits des Hangs
    for (let s = JUMP.sLip - 6; s > 40; s -= 7) for (const side of [-1, 1]) { const p = posW(s, WJ + side * (JUMP.half + 0.6)), y = heightAt(p.x, p.z), c = Math.round((JUMP.sLip - s) / 7) % 2 ? 0xe5484d : 0x2f7de0;
      fl.push([new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5).translate(p.x, y + 1.3, p.z), 0x5c6479], [boxAt(0.04, 0.45, 0.8, p.x, y + 2.2, p.z + 0.4), c]); }
    const m = new THREE.Mesh(bake(fl), lam(0xffffff, { vertexColors: true })); jgrp.add(m); }

  // ---------------- Schilder: Wegweiser zur Schanze und Tafel am Turmfuß ----------------
  const sign = (s, w, text, sub, yaw, to = jgrp) => {
    const p = W(s, w), y = heightAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = yaw; to.add(g);
    const tex = cvs(512, 256, (c, ww, h) => { c.fillStyle = '#2a3a6e'; c.fillRect(0, 0, ww, h); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(8, 8, ww - 16, h - 16); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 66px Georgia, serif'; c.fillText(text, ww / 2, 90); c.font = '36px system-ui, sans-serif'; c.fillText(sub, ww / 2, 175); });
    for (const x of [-1.09, 1.09]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), lam(0x6a4326)); o.position.set(x, 1.2, 0); g.add(o); }
    for (const f of [1, -1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), bas(0xffffff, { map: tex })); b.position.set(0, 2.0, f * 0.035); b.rotation.y = f > 0 ? 0 : Math.PI; g.add(b); }
    const l = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.08, 0.05), lam(0x5b3820)); l.position.set(0, 2.0, 0); g.add(l);   // Brett zwischen den Pfosten, die Schrift bleibt frei
    playerBlockers.push({ x: p.x - 1.09 * Math.cos(yaw), z: p.z + 1.09 * Math.sin(yaw), r: 0.15 }, { x: p.x + 1.09 * Math.cos(yaw), z: p.z - 1.09 * Math.sin(yaw), r: 0.15 });
  };
  const foot = planJump().foot, fp = W(foot.s, foot.w);
  sign(foot.s + 1.5, foot.w + 2.2, 'Skisprung', '🎿 Anlauf · Absprung · Flug', Math.PI / 2);
  { const q = LOC(98.5, -3); sign(q.s, q.w, 'Skisprung', '🎿 zur Schanze, 200 m', 0.5, grp); }   // am Dorfrand: liegt fern der Schanze, darum in der Skihang-Gruppe

  // ---------------- Der Springer ----------------
  const fahne = createFahne(jgrp, glowTex());
  const jumper = new THREE.Group(); jumper.rotation.order = 'YXZ'; jumper.visible = false; jgrp.add(jumper);
  const fig = buildVillager({ coat: 0xe5484d, hat: 0xffffff, scarf: 0xffc83d, hair: 0x6a4a30 }); fig.scale.setScalar(0.9); fig.visible = false; jumper.add(fig);   // Ego-Ansicht: nur die eigenen Ski sind zu sehen
  const skiL = new THREE.Mesh(gearGeo('ski', 0xe5484d, 0xffffff, { single: true, nobind: true }), lam(0xffffff, { vertexColors: true })), skiR = new THREE.Mesh(gearGeo('ski', 0xe5484d, 0xffffff, { single: true, nobind: true }), lam(0xffffff, { vertexColors: true }));
  const skis = new THREE.Group(); jumper.add(skis);   // von hinten blendet thirdperson.js sie aus: dort hat der Wichtel eigene Ski an den Füßen
  // Jeder Ski hängt an einem Drehpunkt am Skiende (Heck): im Flug spreizen die Spitzen zum V, die Enden bleiben beieinander
  const skiPiv = [skiL, skiR].map((k) => { k.geometry.computeBoundingBox(); k.rotation.set(0, Math.PI, 0); k.scale.setScalar(1.4); k.position.z = k.geometry.boundingBox.max.z * 1.4; const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(k); skis.add(g); return g; });
  const tailZ = 0.1 - skiL.geometry.boundingBox.max.z * 1.4;

  // ---------------- Anzeigen ----------------
  const root = document.createElement('div'); root.id = 'sj'; root.hidden = true;
  root.innerHTML = '<div id="sj-top"><b id="sj-phase"></b><span id="sj-speed"></span><button id="sj-exit" type="button" title="Verlassen (X)">✕</button></div>'
    + '<div id="sj-crouch" class="sj-g" hidden><div class="sj-zone"></div><i></i><span>Hocke</span></div>'
    + '<div id="sj-bal" class="sj-g" hidden><div class="sj-zone"></div><i></i><span>Balance</span></div>'
    + '<div id="sj-land" hidden><div class="sj-lr"></div><div class="sj-ld"></div><b>LANDEN</b></div>'
    + '<div id="sj-msg"></div><div id="sj-best"></div><div id="sj-hint" role="status"></div>';
  document.body.appendChild(root);
  root.querySelector('#sj-exit').addEventListener('click', () => hooks?.leave?.());
  const $ = (q) => root.querySelector(q), E = { phase: $('#sj-phase'), speed: $('#sj-speed'), crouch: $('#sj-crouch'), bal: $('#sj-bal'), land: $('#sj-land'), msg: $('#sj-msg'), best: $('#sj-best'), hint: $('#sj-hint') };
  E.cZone = E.crouch.querySelector('.sj-zone'); E.cMark = E.crouch.querySelector('i'); E.lr = E.land.querySelector('.sj-lr'); E.bZone = E.bal.querySelector('.sj-zone'); E.bMark = E.bal.querySelector('i');
  const shown = {}, put = (el, k, t) => { if (shown[k] !== t) el.textContent = shown[k] = t; };
  const show = (el, on) => { if (el.hidden === on) el.hidden = !on; };
  const msg = (t, cls = '') => { put(E.msg, 'm', t); E.msg.className = cls; };

  // ---------------- Spielzustand ----------------
  const S = { phase: 'off', t: 0, c: null, r: null, bal: null, fl: null, take: null, q: 1, flareAt: 0, dist: 0, spin: 0, result: null, auto: null, cam: new THREE.Vector3(), camL: new THREE.Vector3(), pend: null };
  const best = readBest();
  const rekorde = () => [dorfliste(best.sum ? [['Du', best.sum, best.duo, true]] : []), best.best ? 'Deine weiteste Einzelweite: ' + fmtM(best.best) : ''];
  anlage.records(...rekorde());
  // Springen gegen drei aus dem Dorf: zwei Durchgänge, die Weiten zählen zusammen. Mit jeder Stufe springen sie 4,5 m weiter, höchstens so weit wie ihr Dorfrekord
  const RIVALS = [['Moni', -5], ['Korbi', 0], ['Monis Opa', 4]];
  let cup = null;
  const newCup = () => { const m = 57 + (levelOf(best) - 1) * 4.5; cup = { me: [], shown: false, riv: RIVALS.map(([n, d]) => ({ n, d: [0, 1].map(() => Math.round((m + d + (Math.random() - 0.5) * 7) * 10) / 10) })) }; };
  const sum = (d, n) => d.slice(0, n).reduce((a, b) => a + b, 0);
  function standings() {
    const n = cup.me.length, all = [['Du', sum(cup.me, n), true], ...cup.riv.map((r) => [r.n, sum(r.d, n)])].sort((a, b) => b[1] - a[1]), place = 1 + all.findIndex((r) => r[2]);
    return { n, all, place, gap: place > 1 ? [all[0][1] - all[place - 1][1], all[0][0]] : [all[0][1] - all[1][1], all[1][0]] };
  }
  function tafelStand() {   // nach Durchgang 2 wechselt die Tafel zwischen Endstand und Dorfrekorden, bis es weitergeht; mit dem ersten Wechsel kommt die Meldung zum neuen Rekord
    const T = standings(), rows = T.all.map(([n, d, me]) => [n, fmtM(d), me]); if (T.n < 2) { anlage.table('NACH DURCHGANG 1', rows, cup.text); return; }
    const [a, b] = WECHSEL, t = Math.max(0, S.t - 1.2) % (a + b); if (t < a) anlage.table('ENDSTAND', rows, cup.text, true); else { anlage.table('DORFREKORDE', ...rekorde(), true); dorfMeldung(); }
  }
  function dorfMeldung(gleich) { if (cup?.neu) onThing?.('ski-dorf', { ...cup.neu, gleich }); if (cup) cup.neu = null; }   // gleich: man geht schon, bevor die Tafel gewechselt hat
  function showCup() {   // kurz nach dem Bremsen: erst die eigene Weite, dann der Stand
    cup.shown = true; const T = standings(), end = T.n === 2, ich = Math.round(sum(cup.me, 2) * 10) / 10; if (end && ich > best.sum) { cup.neu = aufstieg(best.sum, ich); best.sum = ich; best.duo = [...cup.me]; best.sumT = Date.now(); anlage.records(...rekorde()); }
    cup.text = end ? (T.place === 1 ? '🏆 Sieg! ' : 'Platz ' + T.place + ' von 4 · ') + fmtM(T.gap[0]) + (T.place === 1 ? ' vor ' : ' hinter ') + T.gap[1] : T.place === 1 ? 'Du führst! ' + fmtM(T.gap[0]) + ' vor ' + T.gap[1] : 'Platz ' + T.place + ' · es fehlen ' + fmtM(T.gap[0]) + ' auf ' + T.gap[1];
    if (!end) return;
    const step = rate(best, T.place === 1); if (T.place === 1) { best.wins++; audio?.fanfare?.(true); anlage.react('jubel', 6); } save(); onThing?.('ski-cup', { place: T.place, gap: T.gap[0], who: T.gap[1], level: best.level, step });
  }
  const save = () => { try { localStorage.setItem('skisprung', JSON.stringify(best)); } catch { /* egal */ } };
  // Nur am Start: beste Summe und nächstes Ziel. Unten zeigt es die Tafel
  const showBest = () => put(E.best, 'b', (best.sum ? '🏆 Rekord ' + fmtM(best.sum) + ' · ' : '') + goal('sprung'));
  function reset() {
    S.t = 0; S.c = crouch0(); S.r = { s: JUMP.sTop, v: 0, y: inrun.yAt(JUMP.sTop) }; S.out = auslauf0(0, 0); S.snd = 0; S.bal = bal0(); S.prot = { flug: [], hocke: { t: 0, gut: 0, dev: 0 }, bal: { t: 0, gut: 0, max: 0, maxT: 0 } }; S.fl = null; S.take = null; S.flareAt = 0; S.dist = 0; S.spin = 0; S.result = null; S.pend = null; S.x = 0; S.crash = null; S.grace = null; S.frozen = false; S.ttc = 9; S.wob = 0; S.liegt = 0; S.eh = null; S.kipp = [0, 0]; S.kippZ = [0, 0]; S.neig = null; S.pc = 0.5; S.cp = 0.5; S.roll = 0; S.e = 0.9; S.msgT = 0;
  }
  // Steuerungshinweis: was jetzt zu drücken ist (Tasten bzw. Knüppel und ⤴️), die gerade nötige Richtung leuchtet; darunter, was als Nächstes kommt
  const TOUCH = () => matchMedia('(pointer: coarse)').matches; let hintNow = null;
  function hinweis() {
    const ph = S.phase, tp = TOUCH(), kap = (t, an) => '<kbd' + (an ? ' class="an"' : '') + '>' + t + '</kbd>', SPR = (an) => kap(tp ? '⤴️' : 'Leertaste', an);
    const wahl = (a, b, an) => (tp ? '<span class="sj-stick">🕹️</span>' : '') + kap(a, an < 0) + kap(b, an > 0);
    let h = '', dann = '', cls = '';
    if (isRide()) { if (S.phase !== 'gang') { h = kap(tp ? '✕' : 'X') + ' <b>Fahrt überspringen</b>'; dann = 'Umschauen: ' + (tp ? 'wischen' : 'Maus'); } }
    else if (ph === 'ready' || ph === 'inrun') {
      const d = S.c.h - crouchOpt(S.c.t), xr = S.r.s - JUMP.sLip;
      if (S.take) { h = S.take.q < 0 ? 'Zu früh gedrückt …' : '✓ Abgesprungen!'; dann = 'Gleich: Balance halten mit ' + (tp ? '🕹️ ◀ ▶' : '← →'); }
      else if (ph === 'inrun' && xr <= TUNE.takeWin) { h = SPR(true) + ' <b>Jetzt abspringen!</b>'; cls = 'jetzt'; dann = 'Je näher an der Kante, desto weiter'; }
      else if (ph === 'inrun' && hockeFest(S.r)) { h = SPR(true) + ' <b>Gleich abspringen …</b>'; cls = 'gleich'; dann = 'Drücken, wenn die Kante da ist'; }
      else { h = wahl(tp ? '▲' : '↑', tp ? '▼' : '↓', d > 0.09 ? 1 : d < -0.09 ? -1 : 0) + ' <b>' + (d > 0.09 ? 'Tiefer in die Hocke' : d < -0.09 ? 'Etwas höher' : 'Gut so, Hocke halten') + '</b>'; dann = 'Gleich: ' + SPR() + ' an der Schanzenkante'; }
    } else if (ph === 'flight') {
      const jetzt = S.grace != null || S.ttc < 0.15;
      if (S.frozen || S.grace != null) { h = SPR(true) + ' <b>' + (jetzt ? 'Jetzt landen!' : 'Landen, wenn der Ring zu ist') + '</b>'; cls = jetzt ? 'jetzt' : 'gleich'; dann = 'Ohne Drücken gibt es einen Sturz'; }
      else { const x = S.bal.x - balOpt()[0]; h = wahl(tp ? '◀' : '←', tp ? '▶' : '→', x > 0.18 ? -1 : x < -0.18 ? 1 : 0) + ' <b>' + (x > 0.18 ? 'Nach links halten' : x < -0.18 ? 'Nach rechts halten' : 'Gut so, Balance halten') + '</b>'; dann = 'Gleich: ' + SPR() + ' zum Landen, wenn der Ring zu ist'; }
    } else if (ph === 'flare' || ph === 'outrun') { h = '✓ <b>' + (ph === 'flare' ? 'Landung …' : 'Gelandet!') + '</b>'; dann = 'Nichts drücken'; }
    else if (ph === 'crash' || ph === 'crashed') { h = '<b>Sturz!</b>'; dann = 'Du rutschst in den Auslauf, nichts drücken'; }
    else if (ph === 'result') { h = !cup?.shown ? '✓ <b>Gleich kommt der ' + (cup?.me.length > 1 ? 'Endstand' : 'Zwischenstand') + '</b>' : SPR() + ' <b>' + (cup.me.length < 2 ? '2. Durchgang' : 'Neuer Wettkampf') + '</b> <span class="sj-pause"></span>' + kap(tp ? '✕' : 'X') + ' <b>Verlassen</b>'; }
    const k = cls + h + dann; if (k === hintNow) return; hintNow = k; E.hint.className = cls; E.hint.innerHTML = '<div>' + h + '</div>' + (dann ? '<small>' + dann + '</small>' : '');
  }
  // ---------------- Aufzüge: mit dem Schrägaufzug vom Auslauf zum Turm (und zurück), im Turm hinauf zum Startbalken ----------------
  const from = new THREE.Vector3(), to = new THREE.Vector3(), rides = { berg: '🚠 Hinauf zur Schanze', tal: '🚠 Hinunter ins Tal', turm: '🛗 Hinauf zum Start' };
  const isRide = () => S.phase === 'schraeg' || S.phase === 'turm' || S.phase === 'gang';
  function ride(kind) {
    reset(); S.ride = kind; S.t = 0; jumper.visible = false; root.hidden = false; msg(''); put(E.best, 'b', ''); hud(true); hinweis(); put(E.phase, 'p', rides[kind]); put(E.speed, 'v', '');
    for (const e of [E.crouch, E.bal, E.land]) show(e, false);
    from.set(player.x, gY(LOC(player.x, player.z).s, LOC(player.x, player.z).w) + 1.65, player.z); audio?.door?.();
    if (kind === 'turm') { S.phase = 'turm'; anlage.tower.y = 0; anlage.tower.to = 1; } else { S.phase = 'schraeg'; anlage.inclineStart(kind === 'berg'); player.yaw = kind === 'berg' ? 0 : Math.PI; player.pitch = -0.05; }
  }
  function rideStep(dt) {   // Blick frei; Einsteigen gleitet in die Kabine hinein
    const k = ss(0, 1, S.t / 0.9); let done = false;
    if (S.phase === 'schraeg') { if (S.t > 0.9) done = anlage.inclineStep(dt); anlage.inclineEye(to); }
    else if (S.phase === 'turm') { anlage.towerEye(to); if (anlage.tower.y >= 1) { S.t = 0; S.phase = 'ready'; place(0); S.phase = 'gang'; S.y0 = player.yaw; S.p0 = player.pitch; from.copy(to); } }
    else { const g = ss(0, 1, S.t / 2.2), w = Math.atan2(Math.sin(Math.PI - S.y0), Math.cos(Math.PI - S.y0)); to.set(jumper.position.x, jumper.position.y + S.e, jumper.position.z - 0.1); player.yaw = S.y0 + w * g; player.pitch = S.p0 + (-S.cp - S.p0) * g; if (S.t >= 2.2) { start(); return; } }
    camera.position.lerpVectors(from, to, S.phase === 'gang' ? ss(0, 1, S.t / 2.2) : k); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    if (S.hold) { camera.position.set(...S.hold[0]); camera.lookAt(...S.hold[1]); }
    player.x = camera.position.x; player.z = camera.position.z; player.y = camera.position.y;
    if (done) hooks?.leave?.(true);
  }
  function skip() {   // X bzw. ✕ während der Fahrt: gleich ankommen
    if (!isRide()) return false;
    if (S.phase === 'schraeg') { anlage.inclineSkip(); hooks?.leave?.(true); } else start();
    return true;
  }

  let hudAn = false; const hud = (on) => { if (hudAn !== on) { hudAn = on; onThing?.('ski-jump-hud', { on }); } };   // Meldungen warten, bis die Anzeige des Sprungs weg ist
  function start() {
    hud(true);
    if (cup?.neu) dorfMeldung(); else if (cup?.me.length > 1) onThing?.('ski-dorf', null);   // gleich weiter: das Ergebnis macht die Sicht auf den Anlauf frei
    if (!cup || cup.me.length > 1) newCup(); cup.shown = false;
    reset(); S.phase = 'ready'; jumper.visible = true; root.hidden = false; showBest(); msg(''); anlage.tower.y = 1; anlage.tower.to = 0;   // die Kabine fährt leer wieder hinunter
    anlage.react('ruhe'); anlage.board('Du!', 'Stufe ' + levelOf(best) + ' · Durchgang ' + (cup.me.length + 1) + ' von 2');
    S.pc = Math.atan(IN_GRADE(JUMP.sTop)) + EYE_DOWN; place(0); camPlace();
    audio?.pop?.(); hooks?.status?.('🎿 Hocke halten (Hoch/Runter), an der Kante abspringen (Leertaste).', 5);
  }
  function stop() { if (cup?.me.length > 1 && !cup.shown) showCup(); dorfMeldung(true); cup = null;   // wer nach dem letzten Sprung gleich geht, bekommt die Wertung trotzdem
    S.phase = 'off'; jumper.visible = false; root.hidden = true; msg(''); anlage.tower.to = 0; anlage.react('ruhe'); hud(false); }

  // Ego-Ansicht: Kamera sitzt fest über den Skiern und blickt EYE_DOWN nach unten, die Ski bleiben immer im Bild (S.pc = Blicknick, S.e = Augenhöhe)
  const EYE_DOWN = 0.3, STOPP = JUMP.s0 + 5.5;
  function place(dt) {
    const air = S.phase === 'flight' || S.phase === 'flare', inr = S.phase === 'ready' || S.phase === 'inrun', f = S.fl && !inr ? S.fl : null, s = f ? f.s : S.r.s, y = f ? f.y : S.r.y, p = posW(s);
    const tief = inr ? spurTief(IN_GRADE(s)) : f && air ? spurTief(IN_GRADE(JUMP.sLip)) * (1 - ss(0, 0.2, f.t)) : 0;   // im Anlauf laufen die Ski in den Rillen, nach der Kante heben sie weich heraus
    jumper.position.set(p.x, y + 0.02 - tief, p.z);
    let pc, roll = 0, v = 0, e = 0.9, um = 0;
    if (dt > 0) S.wob += (((S.phase === 'flight' && !S.frozen) ? S.bal.x - balOpt(S.bal.t)[0] : 0) - S.wob) * (1 - Math.exp(-dt * 10));   // Ski wackeln seitlich, wenn die Balance nicht stimmt
    const sm = (t) => { S.pc += (t - S.pc) * (1 - Math.exp(-dt * 5)); return S.pc; };
    if (inr) { pc = S.pc = Math.atan(IN_GRADE(s)) + EYE_DOWN; e = 0.75 + 0.6 * S.c.h; }
    else if (f && air) {
      const pathA = Math.atan2(-f.vy, f.vh), sa = Math.atan((JP.yAt(s - 5) - JP.yAt(s - 7)) / 2), hg = Math.max(0, f.y - JP.yAt(s)), k = 1 - ss(1, 9, hg);   // je näher am Boden, desto mehr Blick entlang des Hangs
      pc = dt > 0 ? sm((pathA + 0.2) * (1 - k) + (sa * 0.9 + 0.12) * k) : S.pc; e = 0.8; v = S.phase === 'flare' ? 0.05 : 0.24;
    } else if (S.phase === 'crash') { pc = S.pc; um = S.spin * 0.35; roll = S.spin * 0.3; e = Math.max(0.25, 0.8 - S.spin * 0.12); }
    else { v = 0; const g = JP.yAt(s + 0.5) - JP.yAt(s - 0.5); pc = dt > 0 ? sm(Math.atan(g) + EYE_DOWN) : S.pc; e = (0.9 - 0.4 * S.out.lean) * (1 - S.liegt) + 0.42 * S.liegt; um = S.kipp[0]; roll = S.kipp[1] + 0.1 * S.liegt; if (S.eh != null) e = S.eh += (e - S.eh) * (1 - Math.exp(-dt * 5)); }   // Auslauf: Blick den Hang entlang, nach dem Sturz im Liegen
    S.blick = pc - (S.phase === 'outrun' || S.phase === 'crashed' || S.phase === 'result' ? (EYE_DOWN + 0.15) * (1 - Math.min(1, (S.out?.vh ?? 0) / 14)) : 0);   // beim Ausgleiten hebt sich der Blick zur Anzeigetafel
    S.cp = S.blick + um; S.neig = pc - EYE_DOWN + um - 1.3 * S.liegt;   // um: Überschlag beim Sturz; neig: Neigung der Figur von hinten gesehen
    S.roll = roll; S.e = e + tief;   // die Augen bleiben, wo sie waren
    jumper.rotation.set(pc - EYE_DOWN + um - 0.3 * S.liegt, 0, roll + S.wob * 0.4);
    skiPiv[0].position.set(-SPUR.x - S.wob * 0.5, 0.02, tailZ); skiPiv[1].position.set(SPUR.x - S.wob * 0.5, 0.02, tailZ); skiPiv[0].rotation.y = -v; skiPiv[1].rotation.y = v;
    skis.rotation.set(0, S.out.turn, -S.out.lean);   // beim Bremsen stehen die Ski quer auf den Bergkanten, der Blick bleibt talwärts
  }
  function camPlace() {
    if (S.hold) { camera.position.set(...S.hold[0]); camera.rotation.order = 'YXZ'; camera.lookAt(...S.hold[1]); return; }   // Test: feste Kamera
    camera.position.set(jumper.position.x, jumper.position.y + S.e, jumper.position.z - 0.1); camera.rotation.order = 'YXZ'; camera.rotation.set(-S.cp, Math.PI, -S.roll);
    S.cam.copy(camera.position); player.x = camera.position.x; player.z = camera.position.z; player.y = camera.position.y;
  }

  // Ereignisse
  function press() {   // Leertaste bzw. Knopf
    if (isRide()) return true;
    if (S.phase === 'inrun') { if (!S.take) { const xr = S.r.s - JUMP.sLip, q = takeQuality(xr); S.take = { xr, q, perfect: q >= 0 && xr <= TUNE.takePerfect }; S.pend = q < 0 ? 'Zu früh!' : S.take.perfect ? 'Perfekt!' : q > 0.6 ? 'Gut' : 'Früh'; audio?.whoosh?.(); } return true; }
    if (S.phase === 'flight') { if (S.grace != null) { S.grace = null; finish(S.gd); return true; } if (S.fl.t > 0.45 && !S.fl.flare) { S.fl.flare = true; S.flareAt = S.fl.t; S.phase = 'flare'; audio?.pop?.(); } return true; }
    if (S.phase === 'result' && cup.shown) { start(); return true; }
    if (S.phase === 'ready' && S.t > 1.2) return true;
    return true;
  }
  // Browser-Konsole: wie viele Meter in welcher Phase liegen geblieben sind
  function protokoll(dist) {
    const P = S.prot, q = S.take ? S.take.q : -1, B = S.bilanz = sprungBilanz({ v: S.r.v, q, flug: P.flug, dist, boe: S.bal.boe }, inrun, JP, yLip), z = (x, n = 1) => x.toFixed(n).replace('.', ','), pct = (p) => Math.round(100 * p.gut / Math.max(1e-6, p.t)) + ' %';
    const dev = P.hocke.dev / Math.max(1e-6, P.hocke.t), frueh = B.kontakt - S.flareAt;
    const T = [['Hocke', B.hocke, z(S.r.v * 3.6) + ' statt ' + z(B.vBest * 3.6) + ' km/h, ' + pct(P.hocke) + ' der Zeit im grünen Bereich' + (Math.abs(dev) > 0.03 ? ', meist zu ' + (dev > 0 ? 'hoch' : 'tief') : '')],
      ['Absprung', B.absprung, !S.take ? 'nicht gedrückt, Sturz' : z(S.take.xr) + ' m vor der Kante (' + z(S.take.xr / Math.max(1, S.r.v), 2) + ' s zu früh)' + (q < 0 ? ', gestolpert' : '')]];
    if (q >= 0) T.push(['Balance', B.balance, pct(P.bal) + ' der Zeit im grünen Bereich, am weitesten daneben ' + (P.bal.maxT < 0.15 ? 'gleich nach dem Absprung' : 'nach ' + z(P.bal.maxT) + ' s') + ' (' + (P.bal.max > 0 ? 'rechts' : 'links') + ')'],
      ['Landung', B.landung, !dist ? 'zu spät oder nicht gedrückt, Sturz' : S.phase === 'flare' ? z(frueh, 2) + ' s zu früh' : 'auf den Punkt']);
    const m = Math.max(...T.map((r) => r[1]));
    console.info('[Skisprung] ' + (dist ? fmtM(dist) : 'Sturz') + ', möglich ' + fmtM(B.moeglich) + '\n' + T.map(([n, d, x]) => '  ' + n.padEnd(9) + ((d > 0 ? '-' : d < 0 ? '+' : '') + fmtM(Math.abs(d))).padStart(8) + '   ' + x + (d === m && m > 0 ? '   <-- am meisten' : '')).join('\n'));
  }
  function finish(dist, why) {
    protokoll(dist);
    S.phase = 'outrun'; S.dist = dist; S.msgT = 2.4; cup.me.push(Math.round(dist * 10) / 10);
    if (dist > 0) { const d = Math.round(dist * 10) / 10, nb = d > best.best; best.jumps++; if (nb) best.best = d; best.top = [...best.top, { d, t: Date.now() }].sort((a, b) => b.d - a.d).slice(0, TOP); anlage.records(...rekorde()); save(); S.result = { dist, nb }; audio?.fanfare?.(nb); onThing?.('ski-jump', { dist, best: best.best }); puff?.(new THREE.Vector3(jumper.position.x, jumper.position.y + 0.2, jumper.position.z), 10); audio?.thud?.();
      anlage.react('jubel', dist >= K_DIST ? 6 : 3); anlage.board(fmtM(dist), nb ? 'Neue Bestweite!' : 'Bestweite ' + fmtM(best.best), dist >= K_DIST ? '#7dffb2' : '#ffd25a'); }
    else { S.result = { dist: 0, why }; msg('Sturz! 0 Punkte', 'big bad'); audio?.splat?.(); best.jumps++; save(); onThing?.('ski-jump', { dist: 0, why }); anlage.react('oh', 3); anlage.board('Sturz', 'Aufstehen, abklopfen, nochmal!', '#ff8a8a'); }
  }
  function hinfallen() {   // Überschlag aus der Luft zu Ende drehen, dann auf dem Rücken weiter, Füße voran
    const R = Math.PI * 2, p = S.spin * 0.35, r = S.spin * 0.3; S.kipp = [p, r]; S.kippZ = [p > 0.5 ? Math.ceil(p / R) * R : 0, Math.round(r / R) * R]; S.eh = S.e; }
  function toFlight(crash) {
    const r = S.r, q = S.take ? Math.max(0, S.take.q) : 0;
    S.fl = flugStart(r.v, q, yLip); S.x = 0; S.phase = crash ? 'crash' : 'flight'; S.crash = crash; S.spin = 0;
    if (crash) { msg(S.take && S.take.q < 0 ? 'Zu früh! Gestolpert …' : 'Kante verpasst!', 'big bad'); audio?.whoosh?.(); }
    else { msg(S.pend || '', 'big ok'); audio?.whoosh?.(); anlage.react('spannung', 9); anlage.board('Zieeeh!', Math.round(r.v * 3.6) + ' km/h am Tisch'); }
    S.msgT = 0.9;
  }

  const ttc = () => { const f = { ...S.fl }; for (let t = 0; t < 4; t += 1 / 60) { flightStep(f, 1 / 60, S.bal.aq); if (f.y <= JP.yAt(f.s) || f.s < 30) return t; } return 4; };   // Zeit bis zum Bodenkontakt ohne weiteren Druck
  function drive(dt, inp) {
    dt = Math.min(dt, 1 / 20); S.t += dt; if (isRide()) { rideStep(dt); hinweis(); return; } if (S.msgT > 0 && (S.msgT -= dt) <= 0) msg('');
    if (S.auto) { const a = S.auto(info()); if (a) { inp = { f: a.f || 0, s: a.s || 0 }; if (a.press) press(); } }
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
    if (S.phase === 'ready') {
      crouchStep(S.c, dt, inp.f);
      if (S.t >= READY) { S.phase = 'inrun'; S.t = 0; put(E.best, 'b', ''); audio?.whoosh?.(); }
    } else if (S.phase === 'inrun') {
      let hit = false; for (let i = 0; i < n && !hit; i++) { if (!hockeFest(S.r)) { crouchStep(S.c, h, inp.f); const p = S.prot.hocke, d = S.c.h - crouchOpt(S.c.t); p.t += h; p.dev += d * h; if (Math.abs(d) < 0.09) p.gut += h; } hit = inrunStep(S.r, h, inrun, S.c.q); }
      if (hit) toFlight(!S.take || S.take.q < 0);
    } else if (S.phase === 'flight' || S.phase === 'flare' || S.phase === 'crash') {
      if (S.phase === 'flight' && S.grace == null) { S.ttc = ttc(); S.frozen = S.ttc < 1.0; }   // letzte Sekunde: keine Balance mehr, nur noch der Landekreis
      if (S.grace != null) { if ((S.grace -= dt) <= 0) { S.grace = null; S.phase = 'crash'; finish(0, 'landung'); S.phase = 'crashed'; hinfallen(); } }
      else for (let i = 0; i < n && S.fl; i++) {
        if (S.phase === 'flight' && !S.frozen) { balStep(S.bal, h, inp); const p = S.prot.bal; p.t += h; if (S.bal.err < 0.25) p.gut += h; if (S.bal.err > Math.abs(p.max)) { p.max = S.bal.x; p.maxT = S.bal.t; } }
        if (S.phase === 'flight') S.prot.flug.push([h, S.bal.aq]);
        flightStep(S.fl, h, S.phase === 'crash' ? 0 : S.bal.aq);
        const gnd = JP.yAt(S.fl.s);
        if (S.phase === 'crash') S.spin += h * 7;
        if (S.fl.y <= gnd || S.fl.s < 30) {
          S.fl.y = Math.max(S.fl.y, gnd); const ok = S.phase === 'flare', d = jumpDist(S.fl.s, S.fl.y, yLip);
          S.out = auslauf0(S.fl.s, S.fl.vh); if (ok) { finish(d); } else { S.grace = 0.12; S.gd = d; } break;   // kleine Schonfrist: ein Druck knapp nach dem Bodenkontakt zählt noch
        }
      }
    } else if (S.phase === 'outrun' || S.phase === 'crashed') {   // nach einem Sturz geht es genauso hinunter, nur im Liegen: unten steht jeder vor der Tafel
      const liegend = S.phase === 'crashed', o = S.out; if (liegend && o.s > 62) o.vh += (26 - o.vh) * Math.min(1, dt * 2); auslaufStep(o, dt, STOPP); S.fl.s = o.s; { const p = posW(o.s); S.fl.y = Math.max(JP.yAt(o.s), heightAt(p.x, p.z), meshH(p.x, p.z)) + 0.05; }   // über der gezeichneten Fläche samt präpariertem Schnee, sonst sinken die Ski ein
      fahne.wirf(o, dt, posW(o.s).x, S.fl.y, posW(o.s).z); if ((S.snd -= dt) <= 0) { S.snd = 0.13; if (liegend && !o.q) puff?.(new THREE.Vector3(jumper.position.x, S.fl.y + 0.15, jumper.position.z), 4); audio?.carve?.(Math.min(1, o.vh / 22), o.q ? 1 : 0); }
      if (o.vh < 0.25) { S.phase = 'result'; S.t = 0; }
    }
    if (S.phase === 'crashed') S.liegt += (1 - S.liegt) * (1 - Math.exp(-dt * 6)); else if (S.phase === 'result') S.liegt *= Math.exp(-dt * 4);   // unten aufstehen
    for (const i of [0, 1]) S.kipp[i] += (S.kippZ[i] - S.kipp[i]) * (1 - Math.exp(-dt * 3));
    if (S.phase === 'result') S.out.lean *= Math.exp(-dt * 6);
    if (S.phase === 'result' && !cup.shown && S.t > 1.2) showCup(); if (S.phase === 'result' && cup.shown) tafelStand();
    if (S.phase === 'result') { put(E.phase, 'p', S.result?.dist ? fmtM(S.result.dist) : 'Sturz'); }
    // Anzeige
    const ph = S.phase, sp = ph === 'ready' || ph === 'inrun' ? S.r.v : ph === 'outrun' || ph === 'crashed' ? S.out.vh : ph === 'result' ? 0 : S.fl ? Math.hypot(S.fl.vh, S.fl.vy) : 0;
    if (ph === 'ready') put(E.phase, 'p', S.t < 2 ? 'Bereit …' : 'Los!'); else if (ph === 'inrun') put(E.phase, 'p', S.take ? (S.pend || '') : 'Anlauf'); else if (ph === 'flight') put(E.phase, 'p', S.fl.t < 0.9 && S.pend || 'Flug'); else if (ph === 'flare') put(E.phase, 'p', 'Landung'); else if (ph === 'outrun') put(E.phase, 'p', fmtM(S.dist)); else if (ph === 'crash' || ph === 'crashed') put(E.phase, 'p', 'Sturz');
    put(E.speed, 'v', ph === 'off' ? '' : Math.round(sp * 3.6) + ' km/h');
    show(E.crouch, ph === 'ready' || (ph === 'inrun' && !hockeFest(S.r))); show(E.land, ph === 'flight' && (S.frozen || S.grace != null)); show(E.bal, ph === 'flight' && !S.frozen && S.grace == null);
    if (ph === 'ready' || ph === 'inrun') {
      const o = crouchOpt(S.c.t); E.cZone.style.bottom = (Math.max(0, o - 0.09) * 100) + '%'; E.cZone.style.height = '18%'; E.cMark.style.bottom = (S.c.h * 100) + '%'; E.crouch.classList.toggle('ok', S.c.q > 0.75);
    }
    if (E.bal.hidden === false) { const ox = balOpt(S.bal.t)[0]; E.bZone.style.left = (50 + (ox - 0.3) / 1.4 * 50) + '%'; E.bZone.style.width = (0.6 / 1.4 * 50) + '%'; E.bMark.style.left = (50 + S.bal.x / 1.4 * 50) + '%'; E.bal.classList.toggle('ok', S.bal.err < 0.25); E.bal.classList.toggle('bad', S.bal.err > 0.6); }
    if (E.land.hidden === false) { const k = S.grace != null ? 0 : Math.max(0, Math.min(1, S.ttc)); E.lr.style.width = E.lr.style.height = (k * 220) + 'px'; E.land.classList.toggle('now', k < 0.15); }
    hinweis(); place(dt); camPlace();
  }

  const info = () => ({ ttc: S.ttc, grace: S.grace, wob: S.wob, cam: S.cam.toArray(), look: S.camL.toArray(), jp: jumper.position.toArray(), phase: S.phase, t: S.t, h: S.c?.h, opt: S.c ? crouchOpt(S.c.t) : 0, q: S.c?.q, v: S.r?.v, xr: S.r ? S.r.s - JUMP.sLip : 0, fl: S.fl && { ...S.fl }, bal: S.bal && { ...S.bal }, take: S.take, dist: S.dist, result: S.result, bilanz: S.bilanz, cup: cup && { ...cup, place: cup.me.length ? standings().place : 0 }, level: levelOf(best), best: best.best, ground: S.fl ? S.fl.y - JP.yAt(S.fl.s) : null });
  const api = { exitAt: () => {   // wo es zu Fuß weitergeht und wohin man schaut (yaw)
    if (S.phase === 'schraeg') { const p = S.ride === 'berg' ? anlage.stops.berg : anlage.stops.tal, a = S.ride === 'berg' ? fp : W(20, WJ); return { x: p.x, z: p.z, yaw: Math.atan2(p.x - a.x, p.z - a.z) }; }
    if (['outrun', 'result', 'crash', 'crashed'].includes(S.phase)) { const a = anlage.stops.tal, x = jumper.position.x, z = jumper.position.z; return { x, z, yaw: Math.atan2(x - a.x, z - a.z) }; }   // Blick zum Aufzug
    return { x: fp.x, z: fp.z, yaw: Math.PI };
  },
    get tp() { return { phase: S.phase, mesh: skis, x: jumper.position.x, y: jumper.position.y, z: jumper.position.z, pitch: S.neig ?? jumper.rotation.x, roll: jumper.rotation.z, liegt: S.liegt || 0, look: -(S.blick ?? S.cp), h: S.c ? S.c.h : 1, wob: S.wob || 0, t: S.t, v: S.r ? S.r.v : 0, turn: S.out?.turn || 0, lean: S.out?.lean || 0, vh: S.out?.vh || 0, fell: !S.result?.dist }; },   // für die Ansicht von hinten (thirdperson.js)
    start, stop, press, drive, info, ride, skip, get riding() { return isRide(); }, anlage, get on() { return S.phase !== 'off'; }, get phase() { return S.phase; }, foot: fp, fahne, group: jgrp, yLip, setAuto: (f) => { S.auto = f; }, hold: (c, l) => { S.hold = c && [c, l]; }, tune: TUNE, jp: JP, inrun };
  return api;
}
