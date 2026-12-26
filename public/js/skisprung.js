// Skisprung am Skihang: parallel zur Piste, östlich außerhalb von Ostkamm und Umfahrung. Rein rechnerischer Teil (Gelände und Profil) und – weiter unten – Schanze und Spiel.
// Lokale Koordinaten wie in skihang.js: s = Meter hangaufwärts ab der Talkante, w = Meter quer zur Pistenmitte (x = XC + w, z = ZB - s), talwärts = +z.
// EIN Höhenprofil jumpY(s) für Gelände, Schanzenbau und Spiel: so passen Anblick und Weite immer zusammen.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const XC = 28, ZB = -92, HB = 4.5;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Lage: Mitte der Bahn, halbe Breite des ebenen Streifens, Böschung zu beiden Seiten (zum Tisch hin breiter, dort wird aufgeschüttet)
export const JUMP = {
  w: 175, half: 9,
  sLip: 128,      // Schanzenkante (Tisch endet hier)
  sTop: 164,      // oberes Ende des Anlaufs (Startbalken)
  s0: 26,         // ab hier schmiegt sich das Profil an den natürlichen Boden
  // Geländer um Turmfuß und Gondelstation [x, z] (0,45 m außerhalb der Weltgrenze, PLAETZE.WELT) und die Querzäune zum Hang [x0, z0, x1, z1] mit je einem Durchgang westlich und östlich des Turms
  gelaender: [[[195.05, -241.5], [195.05, -269.7], [202.4, -270.75]], [[212.9, -273.2], [216.45, -271.3], [216.45, -241.5]]],
  querzaun: [[195.05, -241.5, 196.3, -241.5], [199.1, -241.5, 201, -241.5], [205, -241.5, 209, -241.5], [211.8, -241.5, 216.45, -241.5]],
};
// Neigung hangaufwärts (dY/ds) an Stützstellen: flacher Auslauf, Aufsprunghang mit steilster Stelle um den K-Punkt, am Tisch leicht nach vorn geneigt
const GRADE = [[40, 0.3], [52, 0.26], [72, 0.46], [84, 0.6], [102, 0.68], [118, 0.66], [126, 0.5], [128, 0.2], [136, 0]];
const grade = (s) => {
  if (s <= GRADE[0][0]) return GRADE[0][1]; if (s >= GRADE.at(-1)[0]) return 0;
  for (let i = 1; i < GRADE.length; i++) if (s <= GRADE[i][0]) { const [a, ga] = GRADE[i - 1], [b, gb] = GRADE[i], t = (s - a) / (b - a); return ga + (gb - ga) * t * t * (3 - 2 * t); }
  return 0;
};

// Profil ab s = -20 in 0,25-m-Schritten aufintegriert; y40 = Höhe des natürlichen Bodens bei s = 40 (Anker)
const PS = 0.25, PN0 = -20;
export function makeJumpProfile(y40, low) {   // low(s): Höhe der Piste unterhalb s = 40; dort folgt die Landefläche genau ihr (wie der Funpark nebenan), darüber steigt sie nach GRADE an
  const N = Math.ceil((220 - PN0) / PS), Y = new Float32Array(N + 2), i40 = Math.round((40 - PN0) / PS);
  Y[i40] = y40;
  for (let i = i40 + 1; i <= N + 1; i++) Y[i] = Y[i - 1] + grade(PN0 + (i - 0.5) * PS) * PS;
  for (let i = i40 - 1; i >= 0; i--) Y[i] = low ? low(PN0 + i * PS) : Y[i + 1] - grade(PN0 + (i + 0.5) * PS) * PS;
  const yAt = (s) => { const f = (Math.max(PN0, Math.min(PN0 + N * PS, s)) - PN0) / PS, i = Math.floor(f); return Y[i] + (Y[i + 1] - Y[i]) * (f - i); };
  return { yAt, slopeAt: grade, yLip: yAt(JUMP.sLip) };
}

// Der Schanzenberg: Bahn und Landefläche liegen in einer Rinne an der Flanke eines Berges. Die Flanken steigen seitlich noch etwas an (höher, je weiter oben),
// fallen dann weit zum Umland ab; hinter dem Turm läuft der Berg auf der Rückseite aus. Unten geht die Landefläche wie die Piste in den Talboden über.
export const JUMP_REACH = { q: 9 + 95, s0: -14, s1: 262 };   // Grenzen des Berges (|w − Mitte|, s): außerhalb bleibt der Boden unverändert
export function jumpShape(s, w, b, yAt) {
  const q = Math.abs(w - JUMP.w); if (s <= JUMP_REACH.s0 || s >= JUMP_REACH.s1 || q >= JUMP_REACH.q) return b;
  const H = JUMP.half, rel = Math.max(0, yAt(s) - HB) * (1 - ss(176, 250, s));        // Höhe der Bahn über dem Talboden (hinter dem Turm läuft sie aus)
  const rim = 0.34 * ss(36, 130, s) * ss(H, H + 26, q), cross = (1 + rim) * (1 - ss(H + 28, H + 90, q));   // Rinne, Flanken mit Rand, dann Abfall nach außen
  const rock = 3.2 * ss(H + 8, H + 34, q) * (1 - ss(H + 60, H + 90, q)) * ss(30, 120, s) * (Math.sin(s * 0.075 + q * 0.06) + 0.6 * Math.sin(s * 0.19 - q * 0.11 + 1));   // Felsrippen an den Flanken
  const Hm = HB + rel * cross + rock * (rel / 60) + (b - HB) * ss(H + 22, H + 80, q);
  return b + (Hm - b) * ss(JUMP_REACH.s0, 4, s);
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
export function inrunStep(r, dt, inrun, q) {   // r = { s, v }; zurück: true sobald die Kante erreicht ist
  const g = IN_GRADE(r.s), n = Math.sqrt(1 + g * g), kd = TUNE.kdBase + TUNE.kdBad * (1 - q);
  r.v = Math.max(0, r.v + (G * g / n - kd * r.v * r.v - TUNE.roll) * dt); r.s -= r.v / n * dt; r.y = inrun.yAt(r.s);
  return r.s <= JUMP.sLip;
}
// Balance in der Luft: instabil (kippt weg), Böen, der Sollpunkt wandert; mit den vier Pfeilen gegenhalten
export const balOpt = () => [0, 0];   // nur links/rechts; der Sollpunkt liegt fest in der Mitte
export function balStep(b, dt, inp) {   // b = { x, y (immer 0), vx, vy, t, aq }; inp.s: rechts positiv
  b.t += dt; const ox = balOpt(b.t)[0], t = b.t;
  const gx = 1.5 * (0.6 * Math.sin(1.7 * t + 0.3) + 0.4 * Math.sin(3.1 * t + 1.9));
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
export const jumpDist = (s, y, yLip) => Math.hypot(JUMP.sLip - s, yLip - y);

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
const readBest = () => { try { const r = JSON.parse(localStorage.getItem('skisprung') || 'null'); if (r) return { best: +r.best || 0, jumps: r.jumps | 0 }; } catch { /* egal */ } return { best: 0, jumps: 0 }; };
const fmtM = (m) => m.toFixed(1).replace('.', ',') + ' m';

// Stellen der Bahn in Weltkoordinaten (Mitte w = JUMP.w, Fahrtrichtung talwärts = +z)
export const planJump = () => ({ JUMP, TUNE, foot: { s: JUMP.sTop + 6, w: JUMP.w + 4 } });

export function createJump(env) {
  const { scene, camera, player, grp, audio, puff, heightAt, W, LOC, JP, things, playerBlockers, onThing, buildVillager, gearGeo, glowTex, hooks } = env;
  const jgrp = new THREE.Group(); scene.add(jgrp);   // alles von hier: nur in Sichtweite zeichnen (skihang.js update), unabhängig von der Gruppe des Skihangs (deren Sichtkasten endet weit westlich der Schanze)
  const RAISE = 1.3, yGnd = JP.yLip, yLip = yGnd + RAISE, inrun = makeInrun(yLip), WJ = JUMP.w;   // Die Kante liegt RAISE über dem Hang: man läuft nicht auf die Rampe, sie ist eine feste Wand
  const posW = (s, w = WJ) => W(s, w);
  const gY = (s, w = WJ) => { const p = W(s, w); return heightAt(p.x, p.z); };

  // ---------------- Bauwerk: Anlauf mit Tisch, Stützen, Startplattform ----------------
  let stubenlicht = null; const parts = [], SNOW = 0xf2f6fc, GROOVE = 0xcdd9ee, RED = 0xd8343c, WOOD = 0x8a5a34;
  const sBot = JUMP.sLip, sEnd = JUMP.sTop;
  const zoneCol = (xr) => {   // Absprungfenster, dezent: ab takeWin vor der Kante (blasse Linie) von weiß über blassgelb zu blassgrün
    const W = new THREE.Color(SNOW);
    if (xr > TUNE.takeWin + 0.6) return SNOW; if (xr > TUNE.takeWin) return new THREE.Color(0xe5484d).lerp(W, 0.6).getHex(); if (xr <= TUNE.takePerfect) return new THREE.Color(0x1fcf6a).lerp(W, 0.45).getHex();
    const q = takeQuality(xr); return new THREE.Color(0xffe27a).lerp(new THREE.Color(0x4fe08a), q).lerp(W, 0.7 - 0.2 * q).getHex();
  };
  for (let s = sBot; s < sEnd; s += 0.5) {   // Fahrbahn: Spur aus Eis zwischen zwei Stahlwangen, Tisch vorn gelb abgesetzt
    const s1 = Math.min(sEnd, s + 0.5), y0 = inrun.yAt(s), y1 = inrun.yAt(s1), len = Math.hypot(0.5, y1 - y0) + 0.03, a = Math.atan2(y1 - y0, s1 - s), p = posW((s + s1) / 2);
    const cy = (y0 + y1) / 2;
    const base = (w, h, ox, oy, c) => { const g = new THREE.BoxGeometry(w, h, len); g.rotateX(a); g.translate(p.x + ox, cy + oy, p.z); parts.push([g, c]); };
    const zc = zoneCol(s - JUMP.sLip);   // Absprungfenster vor der Kante dezent getönt
    base(2.6, 0.46, 0, -0.27, GROOVE);   // Grund der Rillen
    base(0.95, 0.04, -0.825, -0.02, zc); base(0.1, 0.04, 0, -0.02, zc); base(0.95, 0.04, 0.825, -0.02, zc);   // alles gleich hoch, dazwischen genau zwei Rillen (je Ski eine)
    base(0.14, 0.5, -1.3, 0.35, SNOW); base(0.14, 0.5, 1.3, 0.35, SNOW);   // Geländer
  }
  { const p = posW(JUMP.sLip - 0.1); parts.push([boxAt(3.0, 0.5, 0.35, p.x, yLip - 0.2, p.z), SNOW]); }   // Kante
  const platY = inrun.yAt(JUMP.sTop);   // Startplattform: eben, mit Geländer und Startbank
  { const p = posW(JUMP.sTop + 2.5); parts.push([boxAt(3.4, 0.36, 5, p.x, platY - 0.22, p.z), GROOVE], [boxAt(1.35, 0.04, 5, p.x - 1.025, platY - 0.02, p.z), SNOW], [boxAt(0.1, 0.04, 5, p.x, platY - 0.02, p.z), SNOW], [boxAt(1.35, 0.04, 5, p.x + 1.025, platY - 0.02, p.z), SNOW],
    [boxAt(0.12, 1.1, 5, p.x - 1.65, platY + 0.55, p.z), RED], [boxAt(0.12, 1.1, 5, p.x + 1.65, platY + 0.55, p.z), RED], [boxAt(1.8, 0.14, 0.4, p.x, platY + 0.5, posW(JUMP.sTop + 1.0).z), WOOD]); }
  // Aufbau ringsum (nur Anblick: Spur, Kante und Höhen bleiben, wie sie sind): Fachwerkjoche mit Längsverband, verbretterter Schanzentisch, Schneeschulter links,
  // Treppe rechts, rote Blenden, Laternen und oben die Startstube. o = Meter neben der Bahnmitte, warmP = leuchtende Teile (Fenster, Laternen, Lichterkette)
  const warmP = [], HOLZ = 0x8a5a34, DH = 0x5b3820, ROT = 0xb3262c, CREME = 0xf1e6cf, DACH = 0xa82f2c, GOLD = 0xd9a637, EISEN = 0x363c4d, XM = posW(sBot).x, zS = (s) => posW(s).z, UP = new THREE.Vector3(0, 1, 0);
  const Q = (o, s, y) => new THREE.Vector3(XM + o, y, zS(s)), top = (s) => (s > sEnd ? platY : inrun.yAt(s)) - 0.62;
  const kasten = (o, s, y, w, h, d, c, list = parts) => list.push([boxAt(w, h, d, XM + o, y, zS(s)), c]);   // w quer, h hoch, d entlang der Bahn
  const balken = (p, q, w, c, r = 0) => { const d = q.clone().sub(p), l = d.length(); parts.push([(r ? new THREE.CylinderGeometry(r, w, l, 6) : new THREE.BoxGeometry(w, l, w)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), c]); };
  const laengs = (s0, s1, o, dy, w, h, c) => { const y0 = inrun.yAt(s0), y1 = inrun.yAt(s1); parts.push([new THREE.BoxGeometry(w, h, Math.hypot(s1 - s0, y1 - y0) + 0.03).rotateX(Math.atan2(y1 - y0, s1 - s0)).translate(XM + o, (y0 + y1) / 2 + dy, zS((s0 + s1) / 2)), c]); };
  const fuss = (s) => 1.28 + 0.57 * ss(3, 15, inrun.yAt(Math.min(s, sEnd)) - gY(s));   // Spreizung der Beine am Boden
  const bein = (o, s, h) => { const g0 = gY(s) - 0.5, t1 = top(s); return Q(o * (fuss(s) + (1.28 - fuss(s)) * (h - g0) / (t1 - g0)), s, h); };
  const JOCH = [134.5, 139.5, 144.5, 149.5, 154.5, 159.5, 164.5, 169];
  const nBahn = parts.length;   // ab hier Fachwerk, Startstube und Treppe: eigenes Netz mit warmem Grundton (Laternenschein ohne Lichtquellen), die Fahrbahn bleibt, wie sie ist
  for (const s of JOCH) {
    const g0 = gY(s) - 0.5, t1 = top(s), w = s > 158 ? 0.34 : 0.28, k = Math.max(1, Math.round((t1 - g0 - 1) / 3.6)), hs = Array.from({ length: k + 1 }, (_, i) => g0 + 1 + (t1 - 1.1 - g0) * i / k);
    for (const o of [-1, 1]) { const fy = gY(s, WJ + o * fuss(s)) - 0.5; balken(bein(o, s, Math.min(g0, fy)), bein(o, s, t1), w, DH); const p = bein(o, s, g0); parts.push([boxAt(0.62, 0.6, 0.62, p.x, fy + 0.55, p.z), SNOW]); }
    for (let i = 0; i < k; i++) { balken(bein(-1, s, hs[i]), bein(1, s, hs[i + 1]), 0.15, HOLZ); balken(bein(1, s, hs[i]), bein(-1, s, hs[i + 1]), 0.15, HOLZ); balken(bein(-1, s, hs[i + 1]), bein(1, s, hs[i + 1]), 0.2, HOLZ); }
  }
  for (let i = 1; i < JOCH.length; i++) {   // Längsverband auf beiden Seiten
    const s0 = JOCH[i - 1], s1 = JOCH[i], t0 = top(s0);
    for (const o of [-1, 1]) for (let lo = Math.max(gY(s0), gY(s1)) + 0.5; t0 - lo > 1.6;) { let hi = Math.min(t0 - 0.1, lo + 4.6); if (t0 - hi < 1.5) hi = t0 - 0.1; balken(bein(o, s0, lo), bein(o, s1, hi), 0.15, HOLZ); balken(bein(o, s1, lo), bein(o, s0, hi), 0.15, HOLZ); balken(bein(o, s0, hi), bein(o, s1, hi), 0.18, DH); lo = hi; }
  }
  for (let i = 0; i < 10; i++) { const s = sBot + 0.42 + i * 0.64, y = inrun.yAt(s) - 0.45; for (const o of [-2.28, 2.28]) { const g0 = gY(s, WJ + o) - 0.4; if (y > g0) kasten(o, s, (y + g0) / 2, 0.1, y - g0, 0.6, i % 2 ? HOLZ : 0x7a4f2e); } }   // Schanzentisch
  { const g0 = gY(sBot) - 0.4; kasten(0, sBot + 0.05, (g0 + yLip - 0.4) / 2, 4.66, yLip - 0.4 - g0, 0.1, DH); for (const o of [-1.98, 1.98]) { kasten(o, sBot - 0.02, yLip - 0.13, 0.9, 0.6, 0.1, ROT); kasten(o, sBot - 0.02, yLip + 0.16, 0.92, 0.08, 0.14, CREME); } }
  for (let s = sBot; s < sEnd; s += 2) {   // Schultern: Schneebord, Treppenwange, Blenden mit heller Leiste
    const e = Math.min(sEnd, s + 2); laengs(s, e, -1.86, -0.12, 0.98, 0.16, SNOW); laengs(s, e, 1.86, -0.42, 0.98, 0.1, DH); for (const o of [-1.42, 1.42]) laengs(s, e, o, -0.02, 0.1, 0.3, SNOW);
    for (const o of [-2.38, 2.38]) { laengs(s, e, o, -0.2, 0.1, 0.62, ROT); laengs(s, e, o, 0.14, 0.16, 0.08, CREME); }
    if (s >= 134) { laengs(s, e, 2.38, 1.05, 0.07, 0.07, HOLZ); kasten(2.38, s + 0.05, inrun.yAt(s) + 0.55, 0.08, 1, 0.08, DH); }
  }
  for (let s = sBot + 0.25; s < sEnd; s += 0.5) { const y = inrun.yAt(s); kasten(1.86, s, y - 0.16, 0.94, 0.08, 0.46, HOLZ); kasten(1.86, s + 0.02, y - 0.105, 0.94, 0.03, 0.3, SNOW); }
  const lampen = [];
  for (const s of JOCH.slice(0, 6)) {   // Kragarme und Laternen (links, über dem Schneebord)
    const y = inrun.yAt(s); for (const o of [-1, 1]) balken(Q(o * 1.2, s, top(s) - 0.95), Q(o * 2.34, s, top(s) - 0.02), 0.13, DH);
    kasten(-2.38, s, y + 0.58, 0.09, 1.35, 0.09, EISEN); kasten(-2.38, s, y + 1.42, 0.2, 0.28, 0.2, 0, warmP); parts.push([new THREE.ConeGeometry(0.19, 0.18, 6).translate(XM - 2.38, y + 1.65, zS(s)), EISEN]); lampen.push([-2.38, s, y + 1.42]);
  }
  {   // Startstube: nach vorn offen, 2,9 m lichte Höhe über der Startbank
    const P = platY, X0 = 2.45, S1 = 169.9, m = (sEnd + 0.05 + S1) / 2, d = S1 - sEnd - 0.05, RF = P + 4.75, TR = P + 3, sl = (RF - TR) / X0, ov = 0.55;
    kasten(0, m, P - 0.52, 2 * X0 + 0.3, 0.24, d + 0.1, DH);
    for (const o of [-1, 1]) {
      kasten(o * 2.1, m, P - 0.32, 0.76, 0.2, d, HOLZ); for (const s of [164.2, 167, S1 - 0.1]) kasten(o * X0, s, P + 1.3, 0.24, 3.6, 0.24, DH);
      kasten(o * X0, 167, P + 0.3, 0.12, 1.3, 5.6, ROT); kasten(o * X0, 167, P + 0.98, 0.22, 0.1, 5.7, CREME); kasten(o * X0, 167, P - 0.42, 0.2, 0.14, 5.8, CREME);
      kasten(o * X0, 168.5, P + 1.75, 0.12, 1.45, 2.8, HOLZ); kasten(o * X0, 168.5, P + 1.75, 0.16, 0.85, 1.3, 0, warmP); for (const y of [1.3, 2.2]) kasten(o * X0, 168.5, P + y, 0.24, 0.08, 1.5, CREME); for (const s of [167.8, 168.5, 169.2]) kasten(o * X0, s, P + 1.75, 0.2, 0.9, 0.07, CREME);
      kasten(o * X0, 166.75, P + 3, 0.26, 0.26, 6.9, DH);
      kasten(o * 1.15, S1, P + 1.75, 1.2, 0.85, 0.18, 0, warmP); kasten(o * 1.15, S1 + 0.01, P + 1.75, 0.08, 0.9, 0.24, CREME); for (const y of [1.3, 2.2]) kasten(o * 1.15, S1 + 0.01, P + y, 1.4, 0.08, 0.26, CREME);
      for (const [dick, hoch, c, hx, lg] of [[0.14, 0.06, DACH, X0 + ov, 7.8], [0.2, 0.2, SNOW, X0 + ov - 0.1, 7.6]]) parts.push([new THREE.BoxGeometry(Math.hypot(hx, sl * hx), dick, lg).rotateZ(-o * Math.atan(sl)).translate(XM + o * hx / 2, RF - sl * hx / 2 + hoch, zS(166.8)), c]);   // Satteldach, First längs
      for (let i = 0; i < 24; i++) { const p = Q(o * (X0 + ov - 0.03), 163.1 + i * 7.4 / 23, RF - sl * (X0 + ov) - 0.12 - 0.05 * Math.abs(Math.sin(i))); warmP.push([new THREE.OctahedronGeometry(0.055).translate(p.x, p.y, p.z), 0]); }
    }
    for (const o of [-1, 1]) { kasten(o * (X0 + 0.46) / 2, S1 - 0.05, P + 1.2, X0 - 0.46, 3.4, 0.14, HOLZ); kasten(o * 0.5, S1, P + 1.08, 0.1, 2.2, 0.24, CREME); }   // Rückwand mit Tür zur Treppe
    kasten(0, S1 - 0.05, P + 2.53, 0.92, 0.74, 0.14, HOLZ); kasten(0, S1 - 0.05, P - 0.27, 0.92, 0.46, 0.14, HOLZ); kasten(0, S1, P + 2.18, 1.1, 0.1, 0.24, CREME); for (const s of [164.2, S1 - 0.05]) kasten(0, s, P + 3, 2 * X0, 0.26, 0.24, DH);
    for (const s of [164.15, S1 + 0.02]) { const p = [Q(-X0, s, TR + 0.1), Q(X0, s, TR + 0.1), Q(0, s, RF)], g = new THREE.BufferGeometry().setFromPoints([...p, p[1], p[0], p[2]]); g.computeVertexNormals(); parts.push([g, HOLZ]); }   // Giebel, beidseitig
    kasten(0, 163.95, P + 3.35, 2.9, 0.66, 0.1, GOLD);
    const tafel = new THREE.Mesh(new THREE.PlaneGeometry(2.76, 0.54), bas(0xffffff, { map: cvs(1024, 200, (c, w, h) => { c.fillStyle = '#2a3a6e'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 132px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SKISPRUNG', w / 2, h / 2 + 8, w - 60); }) })); tafel.position.copy(Q(0, 163.88, P + 3.35)); jgrp.add(tafel);
    { const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.23 : 0.55, a = i * Math.PI / 5; sh.lineTo(Math.sin(a) * r, Math.cos(a) * r); } const p = Q(0, 162.95, RF + 0.35); warmP.push([new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }).translate(p.x, p.y, p.z), 0]); }
    balken(Q(0, 169.6, RF), Q(0, 169.6, RF + 3), 0.05, 0x98a1b5, 0.05); kasten(0.75, 169.6, RF + 2.55, 1.5, 0.8, 0.05, ROT);
    lampen.push([0, 167.5, P + 2.6]);
  }
  for (let s = JUMP.sLip - 0.8; s <= JUMP.sTop + 5; s += 1.2) { const q = posW(s), low = inrun.yAt(s) - gY(s) < 3.2; playerBlockers.push({ x: q.x, z: q.z, r: s < sBot + 1 ? 1.6 : low ? 2.75 : 2.15 }); }   // zu Fuß nicht hinein: am verbretterten Tisch breiter als zwischen den Beinen
  for (const o of [-1.95, 1.95]) { const q = posW(sBot + 0.4, WJ + o); playerBlockers.push({ x: q.x, z: q.z, r: 0.8 }); }
  // ---------------- Treppenhaus hinter der Startstube: acht Läufe in zwei Spuren (B am Turm, A außen) zwischen einem Ost- und einem West-Podest, unten im Osten offen, oben durch die Tür in die Stube ----------------
  // Begehbar sind die Flächen in T.F (u = Meter neben der Bahnmitte, s = Hangmeter, Rand schon abgezogen); T.y = Höhe, auf der man gerade steht
  const T = { on: false, y: 0, lx: 0, lz: 0, F: [] };
  { const HOLZ = 0xb98450, DH = 0x7d5232;   // Treppe in hellerem Holz
    const N = 8, ST = 12, U1 = 1.9, U2 = 3.1, B = [170.15, 171.2], A = [171.3, 172.35], y0 = gY(171.2, WJ + 2.5), DY = (platY - y0) / N, mB = (B[0] + B[1]) / 2, mA = (A[0] + A[1]) / 2, R = 0.2, sM = (B[1] + A[0]) / 2, yb = T.y0 = y0;
    const gel = (u0, s0, h0, u1, s1, h1) => {   // Geländer: Handlauf, Mittelholm, Stäbe
      for (const [d, w, c] of [[0.98, 0.08, HOLZ], [0.52, 0.05, HOLZ]]) balken(Q(u0, s0, h0 + d), Q(u1, s1, h1 + d), w, c);
      const n = Math.max(1, Math.round(Math.hypot(u1 - u0, s1 - s0) / 0.95)); for (let i = 0; i <= n; i++) { const k = i / n; kasten(u0 + (u1 - u0) * k, s0 + (s1 - s0) * k, h0 + (h1 - h0) * k + 0.45, 0.07, 1.05, 0.07, DH); }
    };
    for (let i = 0; i < N; i++) {
      const auf = i % 2 === 0, L = auf ? B : A, m = auf ? mB : mA, dir = auf ? -1 : 1, h0 = y0 + DY * i, h1 = h0 + DY, st = 2 * U1 / ST;
      for (let k = 0; k < ST; k++) { const u = dir * (-U1 + st * (k + 0.5)), y = h0 + DY * (k + 1) / ST; kasten(u, m, y - 0.04, st + 0.03, 0.08, 1.05, HOLZ); kasten(u, m, y + 0.008, st * 0.72, 0.03, 0.9, SNOW); kasten(u - dir * (st / 2 - 0.02), m, y - 0.02, 0.05, 0.1, 1.0, 0xf6dfb6); }   // helle Vorderkante
      for (const s of [L[0] + 0.03, L[1] - 0.03]) { balken(Q(-dir * U1, s, h0 - 0.02), Q(dir * U1, s, h1 - 0.02), 0.1, DH); gel(-dir * U1, s, h0 + 0.08, dir * U1, s, h1 + 0.08); }
      T.F.push({ u0: -U1, u1: U1, s0: L[0] + R, s1: L[1] - R, h: (u) => h0 + DY * Math.max(0, Math.min(1, (dir * u + U1) / (2 * U1))) });
      const e = dir, oben = i === N - 1; kasten(e * (U1 + U2) / 2, sM, h1 - 0.07, U2 - U1, 0.14, 2.24, HOLZ); kasten(e * (U1 + U2) / 2, sM, h1 + 0.008, 0.9, 0.03, 1.9, SNOW);   // Podest am Ende des Laufs
      gel(e * (U2 - 0.04), B[0], h1, e * (U2 - 0.04), A[1], h1); gel(e * U1, B[0] + 0.03, h1, e * U2, B[0] + 0.03, h1); gel(e * U1, A[1] - 0.03, h1, e * U2, A[1] - 0.03, h1);
      { const o = e * (U2 + 0.12), y = h1 + 1.55; kasten(o, sM, y, 0.18, 0.26, 0.18, 0, warmP); kasten(o, sM, y + 0.17, 0.26, 0.06, 0.26, EISEN); if (i === 3 || i === 4) lampen.push([o, sM, y]); }   // Laterne an jedem Podest
      T.F.push({ u0: e < 0 ? -U2 + R : U1 - 0.05, u1: e < 0 ? -U1 + 0.05 : U2 - R, s0: B[0] + R, s1: A[1] - R, h: () => h1 });
      if (oben) {   // Galerie zur Tür
        kasten((U1 - 0.75) / 2, mB, h1 - 0.07, U1 + 0.75, 0.14, 1.05, HOLZ); kasten((U1 - 0.75) / 2, mB, h1 + 0.008, U1 + 0.5, 0.03, 0.8, SNOW); gel(U1, B[1] - 0.03, h1, -0.72, B[1] - 0.03, h1); gel(-0.72, B[0], h1, -0.72, B[1], h1); gel(U1, B[0] + 0.03, h1, 0.62, B[0] + 0.03, h1);
        T.F.push({ u0: -0.52, u1: U1, s0: B[0] + R, s1: B[1] - R, h: () => h1 }, { u0: -0.24, u1: 0.24, s0: 169.4, s1: B[0] + R + 0.05, h: () => h1 }, { u0: -1.3, u1: 1.3, s0: 165.65, s1: 169.55, h: () => h1 });
      }
    }
    T.F.push(T.fuss = { u0: U1 - 0.05, u1: U2 + 0.3, s0: B[0] + R, s1: A[1] - R, h: () => y0 }); kasten((U1 + U2) / 2 + 0.1, sM, y0 + 0.01, 1.5, 0.06, 2.3, HOLZ);
    for (const u of [-U2, -U1, U1, U2]) for (const s of [B[0] - 0.02, sM, A[1] + 0.02]) if (s !== sM || Math.abs(u) === U2) { const hoch = platY + (s > sM ? 2.42 : 2.78), g0 = y0 - 0.5; if (s === sM && u > 0) kasten(u, s, (y0 + 2 * DY + hoch) / 2, 0.16, hoch - y0 - 2 * DY, 0.16, DH); else kasten(u, s, (g0 + hoch) / 2, 0.16, hoch - g0, 0.16, DH); }
    for (let i = 1; i < N; i += 2) for (const [a, b] of [[-U1, U1], [U1, -U1]]) balken(Q(a, A[1] + 0.06, y0 + DY * (i - 1) + 0.2), Q(b, A[1] + 0.06, y0 + DY * (i + 1) - 0.2), 0.09, HOLZ);   // Andreaskreuze außen
    for (const [d, h, c, b, l] of [[0.12, 0, DACH, 7.1, 2.95], [0.16, 0.13, SNOW, 6.9, 2.8]]) parts.push([new THREE.BoxGeometry(b, d, l).rotateX(-0.15).translate(XM, platY + 2.72 + h, zS(sM + 0.1)), c]);   // Pultdach
    lampen.push([U2 - 0.1, A[1] - 0.1, platY + 2.2]); kasten(U2 - 0.1, A[1] - 0.1, platY + 2.2, 0.18, 0.26, 0.18, 0, warmP); kasten(U2 + 0.12, sM, y0 + 2 * DY - 0.4, 0.18, 0.26, 0.18, 0, warmP); lampen.push([U2 + 0.12, sM, y0 + 2 * DY - 0.4]);
    // Bewegung: solange man auf der Treppe ist, zählen nur ihre Flächen (Rückgabe true). hart = Fahrzeug oder Ski: die Treppe ist dann nur ein festes Hindernis
    const KAST = { u0: -U2 - 0.35, u1: U2 + 0.3, s0: 169.7, s1: A[1] + 0.35 };
    T.collide = (hart = false) => {
      const u = player.x - XM, s = -92 - player.z; if (!hart && T.on && Math.hypot(player.x - T.lx, player.z - T.lz) > 1.6) T.on = false;   // versetzt worden
      if (!T.on || hart) {
        if (u <= KAST.u0 || u >= KAST.u1 || s <= KAST.s0 || s >= KAST.s1) return false;
        if (!hart && u > U1 + 0.3 && s > B[0] && s < A[1]) { T.on = true; T.y = y0; }   // von Osten auf das unterste Podest
        else { const w = [[u - KAST.u0, KAST.u0, null], [KAST.u1 - u, KAST.u1, null], [KAST.s1 - s, null, KAST.s1]].sort((a, b) => a[0] - b[0])[0]; if (w[1] !== null) player.x = XM + w[1]; else player.z = -92 - w[2]; return false; }
      }
      let best = null, bd = 1e9; for (const f of T.F) { const a = Math.max(f.u0, Math.min(f.u1, u)), b = Math.max(f.s0, Math.min(f.s1, s)), h = f.h(a); if (Math.abs(h - T.y) > 0.6) continue; const d = Math.hypot(a - u, b - s) + Math.abs(h - T.y) * 0.01; if (d < bd) { bd = d; best = [a, b, h, f]; } }
      if (!best || (best[3] === T.fuss && u > T.fuss.u1)) { T.on = false; return false; }   // unten nach Osten hinaus
      T.y = best[2]; player.x = T.lx = XM + best[0]; player.z = T.lz = -92 - best[1]; if (stubenlicht) stubenlicht.visible = !T.oben(); return true;
    };
    T.lift = () => (T.on ? Math.max(0, T.y - heightAt(player.x, player.z)) : 0); T.oben = () => T.on && T.y > platY - 0.5;
    T.hinauf = () => { T.on = true; T.y = platY; T.lx = player.x = XM; T.lz = player.z = -92 - 167; };   // in die Startstube stellen
    T.start = { x: XM, z: -92 - 164.9 }; T.info = () => ({ on: T.on, y: T.y, oben: T.oben(), unten: yb, platY });
  }
  const nBau = parts.length;
  // ---------------- Geländer um Turmfuß und Gondelstation: deckungsgleich mit der Weltgrenze (PLAETZE.WELT), nach vorn zum Hang quer mit zwei Durchgängen neben dem Turm ----------------
  { const holz = (x0, z0, x1, z1, fest) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2)), P = Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; return new THREE.Vector3(x, heightAt(x, z), z); });
      P.forEach((p, i) => { parts.push([boxAt(0.15, 1.6, 0.15, p.x, p.y + 0.4, p.z), DH], [boxAt(0.22, 0.09, 0.22, p.x, p.y + 1.24, p.z), SNOW]); if (i) for (const [h, w, c] of [[1.02, 0.11, HOLZ], [0.56, 0.09, HOLZ], [1.095, 0.07, SNOW]]) balken(P[i - 1].clone().setY(P[i - 1].y + h), p.clone().setY(p.y + h), w, c); });
      if (fest) for (let k = 0, q = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5); k <= q; k++) playerBlockers.push({ x: x0 + (x1 - x0) * k / q, z: z0 + (z1 - z0) * k / q, r: 0.4 });
    };
    for (const L of JUMP.gelaender) for (let i = 1; i < L.length; i++) holz(...L[i - 1], ...L[i], false);
    for (const [x0, z0, x1, z1] of JUMP.querzaun) holz(x0, z0, x1, z1, true);
  }
  jgrp.add(new THREE.Mesh(mergeGeometries(warmP.map(([g]) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; })), bas(new THREE.Color(0xffc766).multiplyScalar(1.7))));
  if (glowTex) for (const [o, s, y] of lampen) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb050, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })), stube = !o; sp.position.copy(Q(o, s, y)); sp.scale.setScalar(stube ? 4 : 1.9); jgrp.add(sp); if (stube) stubenlicht = sp; }
  const body = new THREE.Mesh(bake([...parts.slice(0, nBahn), ...parts.slice(nBau)]), lam(0xffffff, { vertexColors: true })), bau = new THREE.Mesh(bake(parts.slice(nBahn, nBau)), lam(0xffffff, { vertexColors: true, emissive: 0x33220f })); jgrp.add(body, bau);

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
    for (let s = JUMP.sLip - 6; s > 10; s -= 7) for (const side of [-1, 1]) { const p = posW(s, WJ + side * (JUMP.half + 0.6)), y = heightAt(p.x, p.z), c = Math.round((JUMP.sLip - s) / 7) % 2 ? 0xe5484d : 0x2f7de0;
      fl.push([new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5).translate(p.x, y + 1.3, p.z), 0x5c6479], [boxAt(0.04, 0.45, 0.8, p.x, y + 2.2, p.z + 0.4), c]); }
    const m = new THREE.Mesh(bake(fl), lam(0xffffff, { vertexColors: true })); jgrp.add(m); }

  // ---------------- Schilder: Wegweiser zur Schanze und Tafel am Turmfuß ----------------
  const sign = (s, w, text, sub, yaw) => {
    const p = W(s, w), y = heightAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = yaw; jgrp.add(g);
    const tex = cvs(512, 256, (c, ww, h) => { c.fillStyle = '#2a3a6e'; c.fillRect(0, 0, ww, h); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(8, 8, ww - 16, h - 16); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 66px Georgia, serif'; c.fillText(text, ww / 2, 90); c.font = '36px system-ui, sans-serif'; c.fillText(sub, ww / 2, 175); });
    for (const x of [-1.09, 1.09]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), lam(0x6a4326)); o.position.set(x, 1.2, 0); g.add(o); }
    for (const f of [1, -1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), bas(0xffffff, { map: tex })); b.position.set(0, 2.0, f * 0.035); b.rotation.y = f > 0 ? 0 : Math.PI; g.add(b); }
    const l = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.08, 0.05), lam(0x5b3820)); l.position.set(0, 2.0, 0); g.add(l);   // Brett zwischen den Pfosten, die Schrift bleibt frei
    playerBlockers.push({ x: p.x - 1.09 * Math.cos(yaw), z: p.z + 1.09 * Math.sin(yaw), r: 0.15 }, { x: p.x + 1.09 * Math.cos(yaw), z: p.z - 1.09 * Math.sin(yaw), r: 0.15 });
  };
  const foot = planJump().foot, fp = W(foot.s, foot.w);
  sign(foot.s + 1.5, foot.w + 2.2, 'Skisprung', '🎿 Treppe zur Startstube', Math.PI / 2);

  // ---------------- Der Springer ----------------
  const jumper = new THREE.Group(); jumper.rotation.order = 'YXZ'; jumper.visible = false; jgrp.add(jumper);
  const fig = buildVillager({ coat: 0xe5484d, hat: 0xffffff, scarf: 0xffc83d, hair: 0x6a4a30 }); fig.scale.setScalar(0.9); fig.visible = false; jumper.add(fig);   // Ego-Ansicht: nur die eigenen Ski sind zu sehen
  const skiL = new THREE.Mesh(gearGeo('ski', 0xe5484d, 0xffffff, { single: true, nobind: true }), lam(0xffffff, { vertexColors: true })), skiR = new THREE.Mesh(gearGeo('ski', 0xe5484d, 0xffffff, { single: true, nobind: true }), lam(0xffffff, { vertexColors: true }));
  // Jeder Ski hängt an einem Drehpunkt am Skiende (Heck): im Flug spreizen die Spitzen zum V, die Enden bleiben beieinander
  const skiPiv = [skiL, skiR].map((k) => { k.geometry.computeBoundingBox(); k.rotation.set(0, Math.PI, 0); k.scale.setScalar(1.4); k.position.z = k.geometry.boundingBox.max.z * 1.4; const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(k); jumper.add(g); return g; });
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

  // Steuerungshinweis: was jetzt zu drücken ist (Tasten bzw. Knüppel und ⤴️), die gerade nötige Richtung leuchtet; darunter, was als Nächstes kommt
  const TOUCH = () => matchMedia('(pointer: coarse)').matches; let hintNow = null;
  function hinweis() {
    const ph = S.phase, tp = TOUCH(), kap = (t, an) => '<kbd' + (an ? ' class="an"' : '') + '>' + t + '</kbd>', SPR = (an) => kap(tp ? '⤴️' : 'Leertaste', an);
    const wahl = (a, b, an) => (tp ? '<span class="sj-stick">🕹️</span>' : '') + kap(a, an < 0) + kap(b, an > 0);
    let h = '', dann = '', cls = '';
    if (ph === 'ready' || ph === 'inrun') {
      const d = S.c.h - crouchOpt(S.c.t), xr = S.r.s - JUMP.sLip;
      if (S.take) { h = S.take.q < 0 ? 'Zu früh gedrückt …' : '✓ Abgesprungen!'; dann = 'Gleich: Balance halten mit ' + (tp ? '🕹️ ◀ ▶' : '← →'); }
      else if (ph === 'inrun' && xr <= TUNE.takeWin) { h = SPR(true) + ' <b>Jetzt abspringen!</b>'; cls = 'jetzt'; dann = 'Je näher an der Kante, desto weiter'; }
      else if (ph === 'inrun' && xr <= 24) { h = SPR(true) + ' <b>Gleich abspringen …</b>'; cls = 'gleich'; dann = 'Drücken, wenn die Kante da ist'; }
      else { h = wahl(tp ? '▲' : '↑', tp ? '▼' : '↓', d > 0.09 ? 1 : d < -0.09 ? -1 : 0) + ' <b>' + (d > 0.09 ? 'Tiefer in die Hocke' : d < -0.09 ? 'Etwas höher' : 'Gut so, Hocke halten') + '</b>'; dann = 'Gleich: ' + SPR() + ' an der Schanzenkante'; }
    } else if (ph === 'flight') {
      const jetzt = S.grace != null || S.ttc < 0.15;
      if (S.frozen || S.grace != null) { h = SPR(true) + ' <b>' + (jetzt ? 'Jetzt landen!' : 'Landen, wenn der Ring zu ist') + '</b>'; cls = jetzt ? 'jetzt' : 'gleich'; dann = 'Ohne Drücken gibt es einen Sturz'; }
      else { const x = S.bal.x - balOpt()[0]; h = wahl(tp ? '◀' : '←', tp ? '▶' : '→', x > 0.18 ? -1 : x < -0.18 ? 1 : 0) + ' <b>' + (x > 0.18 ? 'Nach links halten' : x < -0.18 ? 'Nach rechts halten' : 'Gut so, Balance halten') + '</b>'; dann = 'Gleich: ' + SPR() + ' zum Landen, wenn der Ring zu ist'; }
    } else if (ph === 'flare' || ph === 'outrun') { h = '✓ <b>' + (ph === 'flare' ? 'Landung …' : 'Gelandet! Ausgleiten lassen') + '</b>'; dann = 'Nichts drücken'; }
    else if (ph === 'crash' || ph === 'crashed') { h = '<b>Sturz!</b>'; dann = 'Gleich kannst du es nochmal versuchen'; }
    else if (ph === 'result') { h = SPR() + ' <b>Nochmal</b> <span class="sj-pause"></span>' + kap(tp ? '✕' : 'X') + ' <b>Verlassen</b>'; }
    const k = cls + h + dann; if (k === hintNow) return; hintNow = k; E.hint.className = cls; E.hint.innerHTML = '<div>' + h + '</div>' + (dann ? '<small>' + dann + '</small>' : '');
  }

  // ---------------- Spielzustand ----------------
  const S = { phase: 'off', t: 0, c: null, r: null, bal: null, fl: null, take: null, q: 1, flareAt: 0, dist: 0, spin: 0, result: null, auto: null, cam: new THREE.Vector3(), camL: new THREE.Vector3(), pend: null };
  const best = readBest();
  const showBest = () => put(E.best, 'b', best.best ? '🏆 Bestweite ' + fmtM(best.best) : '');
  function reset() {
    S.t = 0; S.c = { h: 0.85, t: 0, q: 0.5 }; S.r = { s: JUMP.sTop, v: 0, y: inrun.yAt(JUMP.sTop) }; S.bal = { x: 0.35, y: 0, vx: 0, vy: 0, t: 0, aq: 1, err: 0 }; S.fl = null; S.take = null; S.flareAt = 0; S.dist = 0; S.spin = 0; S.result = null; S.pend = null; S.x = 0; S.crash = null; S.grace = null; S.frozen = false; S.ttc = 9; S.wob = 0; S.pc = 0.5; S.cp = 0.5; S.roll = 0; S.e = 0.9;
  }
  function start() {
    if (S.phase === 'off') onThing?.('ski-jump-hud', { on: true });   // Meldungen warten, bis die Anzeige des Sprungs weg ist
    T.on = false; reset(); S.phase = 'ready'; jumper.visible = true; root.hidden = false; showBest(); msg('Bereit …', 'big');
    S.pc = Math.atan(IN_GRADE(JUMP.sTop)) + EYE_DOWN; place(0); camPlace(); if (stubenlicht) stubenlicht.visible = false;   // der Schein säße sonst vor den Augen
    audio?.pop?.(); hooks?.status?.('🎿 Hocke halten (Hoch/Runter), an der Kante abspringen (Leertaste).', 5);
  }
  function stop() { if (S.phase !== 'off') onThing?.('ski-jump-hud', { on: false }); S.phase = 'off'; if (stubenlicht) stubenlicht.visible = true; jumper.visible = false; root.hidden = true; msg(''); }

  // Ego-Ansicht: Kamera sitzt fest über den Skiern und blickt EYE_DOWN nach unten, die Ski bleiben immer im Bild (S.pc = Blicknick, S.e = Augenhöhe)
  const EYE_DOWN = 0.3;
  function place(dt) {
    const air = S.phase === 'flight' || S.phase === 'flare', inr = S.phase === 'ready' || S.phase === 'inrun', f = S.fl && !inr ? S.fl : null, s = f ? f.s : S.r.s, y = f ? f.y : S.r.y, p = posW(s);
    jumper.position.set(p.x, y + 0.02, p.z);
    let pc, roll = 0, v = 0, e = 0.9;
    if (dt > 0) S.wob += (((S.phase === 'flight' && !S.frozen) ? S.bal.x - balOpt(S.bal.t)[0] : 0) - S.wob) * (1 - Math.exp(-dt * 10));   // Ski wackeln seitlich, wenn die Balance nicht stimmt
    const sm = (t) => { S.pc += (t - S.pc) * (1 - Math.exp(-dt * 5)); return S.pc; };
    if (inr) { pc = S.pc = Math.atan(IN_GRADE(s)) + EYE_DOWN; e = 0.75 + 0.6 * S.c.h; }
    else if (f && air) {
      const pathA = Math.atan2(-f.vy, f.vh), sa = Math.atan((JP.yAt(s - 5) - JP.yAt(s - 7)) / 2), hg = Math.max(0, f.y - JP.yAt(s)), k = 1 - ss(1, 9, hg);   // je näher am Boden, desto mehr Blick entlang des Hangs
      pc = dt > 0 ? sm((pathA + 0.2) * (1 - k) + (sa * 0.9 + 0.12) * k) : S.pc; e = 0.8; v = S.phase === 'flare' ? 0.05 : 0.24;
    } else if (S.phase === 'crash' || S.phase === 'crashed') { pc = S.pc + S.spin * 0.35; roll = S.spin * 0.3; e = Math.max(0.25, 0.8 - S.spin * 0.12); }
    else { v = 0; const g = JP.yAt(s + 0.5) - JP.yAt(s - 0.5); pc = dt > 0 ? sm(Math.atan(g) + EYE_DOWN) : S.pc; e = 0.9; }   // Auslauf: Blick den Hang entlang
    S.cp = pc; S.roll = roll; S.e = e;
    jumper.rotation.set(pc - EYE_DOWN, 0, roll + S.wob * 0.4);
    skiPiv[0].position.set(-0.2 - S.wob * 0.5, 0.02, tailZ); skiPiv[1].position.set(0.2 - S.wob * 0.5, 0.02, tailZ); skiPiv[0].rotation.y = -v; skiPiv[1].rotation.y = v;
  }
  function camPlace() {
    if (S.hold) { camera.position.set(...S.hold[0]); camera.rotation.order = 'YXZ'; camera.lookAt(...S.hold[1]); return; }   // Test: feste Kamera
    camera.position.set(jumper.position.x, jumper.position.y + S.e, jumper.position.z - 0.1); camera.rotation.order = 'YXZ'; camera.rotation.set(-S.cp, Math.PI, -S.roll);
    S.cam.copy(camera.position); player.x = camera.position.x; player.z = camera.position.z; player.y = camera.position.y;
  }

  // Ereignisse
  function press() {   // Leertaste bzw. Knopf
    if (S.phase === 'inrun') { if (!S.take) { const xr = S.r.s - JUMP.sLip, q = takeQuality(xr); S.take = { xr, q, perfect: q >= 0 && xr <= TUNE.takePerfect }; S.pend = q < 0 ? 'Zu früh!' : S.take.perfect ? 'Perfekt!' : q > 0.6 ? 'Gut' : 'Früh'; audio?.whoosh?.(); } return true; }
    if (S.phase === 'flight') { if (S.grace != null) { S.grace = null; finish(S.gd); return true; } if (S.fl.t > 0.45 && !S.fl.flare) { S.fl.flare = true; S.flareAt = S.fl.t; S.phase = 'flare'; audio?.pop?.(); } return true; }
    if (S.phase === 'result' && S.t > 0.7) { start(); return true; }
    if (S.phase === 'ready' && S.t > 1.2) return true;
    return true;
  }
  function finish(dist, why) {
    S.phase = 'outrun'; S.dist = dist;
    if (dist > 0) { best.jumps++; const nb = dist > best.best; if (nb) best.best = Math.round(dist * 10) / 10; try { localStorage.setItem('skisprung', JSON.stringify(best)); } catch { /* egal */ } S.result = { dist, nb }; msg(fmtM(dist) + (nb ? ' · neue Bestweite!' : ''), 'big ok'); audio?.fanfare?.(nb); onThing?.('ski-jump', { dist, best: best.best }); showBest(); puff?.(new THREE.Vector3(jumper.position.x, jumper.position.y + 0.2, jumper.position.z), 10); audio?.thud?.(); }
    else { S.result = { dist: 0, why }; msg('Sturz! 0 Punkte', 'big bad'); audio?.splat?.(); best.jumps++; try { localStorage.setItem('skisprung', JSON.stringify(best)); } catch { /* egal */ } onThing?.('ski-jump', { dist: 0, why }); }
  }
  function toFlight(crash) {
    const r = S.r, g = IN_GRADE(JUMP.sLip), n = Math.sqrt(1 + g * g), q = S.take ? Math.max(0, S.take.q) : 0;
    S.fl = { s: JUMP.sLip, y: yLip, vh: r.v / n, vy: -r.v * g / n + TUNE.takeVy * q, t: 0, flare: false }; S.x = 0;
    S.bal.x += (1 - q) * 0.25 * Math.sign(S.bal.x || 1); S.phase = crash ? 'crash' : 'flight'; S.crash = crash; S.spin = 0;
    if (crash) { msg(S.take && S.take.q < 0 ? 'Zu früh! Gestolpert …' : 'Kante verpasst!', 'big bad'); audio?.whoosh?.(); }
    else { msg(S.pend || '', 'big ok'); audio?.whoosh?.(); }
    S.msgT = 0.9;
  }

  const STOPP = -12;   // Haltepunkt im Auslauf (s)
  const ttc = () => { const f = { ...S.fl }; for (let t = 0; t < 4; t += 1 / 60) { flightStep(f, 1 / 60, S.bal.aq); if (f.y <= JP.yAt(f.s) || f.s < 30) return t; } return 4; };   // Zeit bis zum Bodenkontakt ohne weiteren Druck
  function drive(dt, inp) {
    dt = Math.min(dt, 1 / 20); S.t += dt; if (S.msgT > 0 && (S.msgT -= dt) <= 0 && (S.phase === 'flight' || S.phase === 'flare')) msg('');
    if (S.auto) { const a = S.auto(info()); if (a) { inp = { f: a.f || 0, s: a.s || 0 }; if (a.press) press(); } }
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
    if (S.phase === 'ready') {
      crouchStep(S.c, dt, inp.f);
      if (S.t > 2.0 && S.t < 2.2) msg('Los!', 'big ok'); if (S.t >= 2.4) { S.phase = 'inrun'; S.t = 0; msg(''); audio?.whoosh?.(); }
      else if (S.t < 2.0) put(E.msg, 'm', S.t < 1.0 ? 'Bereit …' : 'Hocke runter!');
    } else if (S.phase === 'inrun') {
      let hit = false; for (let i = 0; i < n && !hit; i++) { crouchStep(S.c, h, inp.f); hit = inrunStep(S.r, h, inrun, S.c.q); }
      if (hit) toFlight(!S.take || S.take.q < 0);
    } else if (S.phase === 'flight' || S.phase === 'flare' || S.phase === 'crash') {
      if (S.phase === 'flight' && S.grace == null) { S.ttc = ttc(); S.frozen = S.ttc < 1.0; }   // letzte Sekunde: keine Balance mehr, nur noch der Landekreis
      if (S.grace != null) { if ((S.grace -= dt) <= 0) { S.grace = null; S.phase = 'crash'; finish(0, 'landung'); S.phase = 'crashed'; S.tout = 0; } }
      else for (let i = 0; i < n && S.fl; i++) {
        if (S.phase === 'flight' && !S.frozen) balStep(S.bal, h, inp);
        flightStep(S.fl, h, S.phase === 'crash' ? 0 : S.bal.aq);
        const gnd = JP.yAt(S.fl.s);
        if (S.phase === 'crash') S.spin += h * 7;
        if (S.fl.y <= gnd || S.fl.s < 30) {
          S.fl.y = Math.max(S.fl.y, gnd); const ok = S.phase === 'flare', d = jumpDist(S.fl.s, S.fl.y, yLip);
          S.out = { vh: S.fl.vh, s: S.fl.s }; if (ok) { finish(d); } else { S.grace = 0.12; S.gd = d; } break;   // kleine Schonfrist: ein Druck knapp nach dem Bodenkontakt zählt noch
        }
      }
    } else if (S.phase === 'outrun') {
      const o = S.out;   // im Steilen trägt der Schwung weiter, darunter gleichmäßig abbremsen: zum Stehen kommt man immer bei STOPP auf dem ebenen Auslauf, vor den Zuschauern
      if (o.s > 48) o.vh += (Math.max(20, Math.min(26, o.vh)) - o.vh) * Math.min(1, dt); else o.vh = Math.max(0, o.vh - Math.max(0.8, o.vh * o.vh / (2 * Math.max(0.5, o.s - STOPP))) * dt);
      o.s -= o.vh * dt; S.fl.s = o.s; S.fl.y = Math.max(JP.yAt(o.s), gY(o.s));
      if (o.vh < 0.25) { S.phase = 'result'; S.t = 0; }
    } else if (S.phase === 'crashed') {
      S.tout += dt; S.spin += dt * 3; if (S.tout > 1.4) { S.phase = 'result'; S.t = 0; }
    }
    if (S.phase === 'result') { put(E.phase, 'p', S.result?.dist ? fmtM(S.result.dist) : 'Sturz'); showBest(); }
    hinweis();
    // Anzeige
    const ph = S.phase, sp = ph === 'ready' || ph === 'inrun' ? S.r.v : ph === 'outrun' ? S.out.vh : ph === 'result' || ph === 'crashed' ? 0 : S.fl ? Math.hypot(S.fl.vh, S.fl.vy) : 0;
    if (ph === 'ready') put(E.phase, 'p', 'Anlauf'); else if (ph === 'inrun') put(E.phase, 'p', S.take ? (S.pend || '') : 'Anlauf'); else if (ph === 'flight') put(E.phase, 'p', 'Flug'); else if (ph === 'flare') put(E.phase, 'p', 'Landung'); else if (ph === 'outrun') put(E.phase, 'p', S.result?.dist ? fmtM(S.result.dist) : 'Sturz');
    put(E.speed, 'v', ph === 'off' ? '' : Math.round(sp * 3.6) + ' km/h');
    show(E.crouch, ph === 'ready' || ph === 'inrun'); show(E.land, ph === 'flight' && (S.frozen || S.grace != null)); show(E.bal, ph === 'flight' && !S.frozen && S.grace == null);
    if (ph === 'ready' || ph === 'inrun') {
      const o = crouchOpt(S.c.t); E.cZone.style.bottom = (Math.max(0, o - 0.09) * 100) + '%'; E.cZone.style.height = '18%'; E.cMark.style.bottom = (S.c.h * 100) + '%'; E.crouch.classList.toggle('ok', S.c.q > 0.75);
    }
    if (E.bal.hidden === false) { const ox = balOpt(S.bal.t)[0]; E.bZone.style.left = (50 + (ox - 0.3) / 1.4 * 50) + '%'; E.bZone.style.width = (0.6 / 1.4 * 50) + '%'; E.bMark.style.left = (50 + S.bal.x / 1.4 * 50) + '%'; E.bal.classList.toggle('ok', S.bal.err < 0.25); E.bal.classList.toggle('bad', S.bal.err > 0.6); }
    if (E.land.hidden === false) { const k = S.grace != null ? 0 : Math.max(0, Math.min(1, S.ttc)); E.lr.style.width = E.lr.style.height = (k * 220) + 'px'; E.land.classList.toggle('now', k < 0.15); }
    place(dt); camPlace();
  }

  const info = () => ({ ttc: S.ttc, grace: S.grace, wob: S.wob, cam: S.cam.toArray(), look: S.camL.toArray(), jp: jumper.position.toArray(), phase: S.phase, t: S.t, h: S.c?.h, opt: S.c ? crouchOpt(S.c.t) : 0, q: S.c?.q, v: S.r?.v, xr: S.r ? S.r.s - JUMP.sLip : 0, fl: S.fl && { ...S.fl }, bal: S.bal && { ...S.bal }, take: S.take, dist: S.dist, result: S.result, best: best.best, ground: S.fl ? S.fl.y - JP.yAt(S.fl.s) : null });
  const api = { treppe: T, exitAt: () => ({ x: jumper.position.x, z: jumper.position.z, landed: ['outrun', 'result', 'crash', 'crashed'].includes(S.phase) }), start, stop, press, drive, info, get on() { return S.phase !== 'off'; }, get phase() { return S.phase; }, foot: fp, group: jgrp, yLip, setAuto: (f) => { S.auto = f; }, hold: (c, l) => { S.hold = c && [c, l]; }, tune: TUNE, jp: JP, inrun };
  return api;
}
