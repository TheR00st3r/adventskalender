// Schneemobil-Rennen „Westschleife“: gespurte Strecke im Westen (Begrenzung aus Fähnchen, 7 Slalomtore, Schanze), Startlinie mit Banner und Ampel, zwei Gegner (Schneemann und Wichtel).
// Zwei Runden, Zeitstrafe von 3 s je ausgelassenem Tor, Rundenzeiten, Platz, Rekord (localStorage „race“). Das freie Fahren (driveSnowmobile in world.js) bleibt unverändert;
// die Welt ruft nur wenige Haken auf: holding() (Ampel), hop() (Schanze/Flug), afterDrive() (Tore, Runden), prompt() (Start-Knopf), update() (Ampel, Gegner, Anzeige).
// planRace() ist reine Rechnung (ohne three.js-Objekte): die Welt braucht die Strecke schon beim Würfeln der Bäume, damit dort Bäume und Felsen weichen.
// Der Zufallsstrom `rng` der Welt wird hier nie benutzt (nur Math.random).
import * as THREE from 'three';
import { mergeStatic, drapeOnGrid, boxGeo, softSnow } from './geom.js';
import { hasModel, instance } from './models.js';
import { buildVillager, buildSnowman } from './characters.js';
import { createGhost, delta, levelOf, rate } from './wettkampf.js';

export const LAPS = 2, PENALTY = 3, HALF = 3;
const RAMP = { len: 5, w: 3.8, h: 1.0 }, G_AIR = 9, EDGE = 0.5;
// Kontrollpunkte der Strecke (Weltkoordinaten x, z; geschlossen, Reihenfolge = Fahrtrichtung); 321 m, engster Radius knapp 9 m (fast überall mit Vollgas fahrbar)
const CP = [[-40, 58.5], [-35.8, 57.7], [-32.2, 55.3], [-29.8, 51.7], [-29, 47.5], [-29.8, 43.3], [-32.2, 39.7], [-35.8, 37.3], [-40, 36.5], [-43.5, 35.9], [-48, 35.9], [-52.5, 34.2], [-56, 31], [-58.8, 26.5], [-62, 19.8], [-65.3, 12.2], [-68.6, 4.5], [-71.8, -2.6], [-74.9, -8.4], [-77.5, -12], [-81.2, -14.3], [-84, -14.8], [-91.4, -17.8], [-98, -21], [-102.5, -27.5], [-104.5, -36], [-105.3, -40.8], [-107.4, -44.1], [-110.7, -46.2], [-114.5, -47], [-118.3, -46.2], [-121.6, -44.1], [-123.7, -40.8], [-124.5, -37], [-123.5, -27], [-118, -17], [-112, -8.5], [-107.5, 3], [-106, 13], [-103.5, 21], [-101.7, 26.1], [-100.8, 30.7], [-98.2, 34.6], [-94.3, 37.2], [-89.7, 38.1], [-85.1, 37.2], [-77.6, 34.1], [-70.5, 35.5], [-65, 40.5], [-59.5, 46], [-55, 51.5], [-49.5, 56.5]];   // Variante B „Große Runde“ (docs/planung-schneemobil-westschleife): durch einen Viaduktbogen (Gleis s 203) und unter einer Gleisbrücke (s 254) hindurch
const START = [-47.3, 35.9], LIP = [-65, 13.4];
const GATES = [[-57.8, 28.8, 1], [-102.9, -29, -1], [-123, -41.8, 1], [-116.7, -15, -1], [-103.2, 21.7, 1], [-58.6, 47.1, -1], [-29.1, 45.8, 1]];   // x, z, Seite (±1 = links/rechts der Mittellinie); frei von Schanze samt Landung, Viaduktbogen und Unterführung
// Die frühere, kürzere Strecke: ihr Streifen bleibt für das Würfeln und Platzieren der Dorfobjekte weiterhin frei (free), damit Kirche, Laternen, Bäume, Schneewellen … an ihren Plätzen bleiben
const OLD_CP = [[-74, 0], [-74, 8], [-72, 18], [-70, 26], [-66, 34], [-60, 41], [-53, 47], [-45, 53], [-36, 58], [-28, 56], [-26, 50], [-32, 45], [-40, 42], [-46, 37], [-49, 30], [-48, 22], [-52, 16],
  [-57, 12.6], [-62, 12.25], [-65.3, 10.9], [-66.6, 7.75], [-65.3, 4.6], [-62, 3.25], [-55, 3], [-48, 3], [-44.6, 1.6], [-43.25, -1.75], [-44.6, -5.1], [-48, -6.5], [-55, -6.5], [-62, -6.5], [-69, -5], [-73, -3]];
const OLD_START = [-65.7, 34.5];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

function spline(P, step = 0.5) {   // geschlossener zentripetaler Catmull-Rom, danach gleichmäßig neu abgetastet (≈ 1 m)
  const n = P.length, out = [], al = 0.5;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const d = (a, b) => Math.pow(Math.hypot(a[0] - b[0], a[1] - b[1]), al), t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(4, Math.ceil(seg / step));
    for (let k = 0; k < m; k++) {
      const t = t1 + (t2 - t1) * k / m, f = (a, b, ta, tb) => [0, 1].map((c) => (tb - t) / (tb - ta) * a[c] + (t - ta) / (tb - ta) * b[c]);
      const A1 = f(p0, p1, t0, t1), A2 = f(p1, p2, t1, t2), A3 = f(p2, p3, t2, t3), B1 = f(A1, A2, t0, t2), B2 = f(A2, A3, t1, t3); out.push(f(B1, B2, t1, t2));
    }
  }
  let L = 0; const cum = [0]; for (let i = 1; i <= out.length; i++) { L += Math.hypot(out[i % out.length][0] - out[i - 1][0], out[i % out.length][1] - out[i - 1][1]); cum.push(L); }
  const N = Math.round(L), res = []; let j = 0;
  for (let i = 0; i < N; i++) { const s = i * L / N; while (cum[j + 1] < s) j++; const f = (s - cum[j]) / (cum[j + 1] - cum[j]), a = out[j], b = out[(j + 1) % out.length]; res.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  return { pts: res, L };
}

// Streckenplan (rein rechnerisch)
export function planRace() {
  const { pts, L } = spline(CP), N = pts.length, ds = L / N, I = (i) => ((i % N) + N) % N;
  const hd = pts.map((p, i) => { const a = pts[I(i - 1)], b = pts[I(i + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); });   // Fahrtrichtung atan2(dz, dx)
  const R = pts.map((p, i) => { const k = Math.abs(wrapA(hd[I(i + 2)] - hd[I(i - 2)])) / (4 * ds); return k > 1e-6 ? 1 / k : 999; });
  const nrm = (i) => [-Math.sin(hd[I(i)]), Math.cos(hd[I(i)])];   // links der Fahrtrichtung
  const near = (x, z, from = 0, to = N) => { let b = from, bd = 1e18; for (let i = from; i < to; i++) { const d = (pts[i][0] - x) ** 2 + (pts[i][1] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  const S = near(START[0], START[1]), smH = (i) => Math.atan2(Math.cos(hd[I(i)]), Math.sin(hd[I(i)]));   // Schneemobil-Kurs: Vorwärts = (sin h, cos h)
  // Sollgeschwindigkeit je Punkt: Kurvenradius (Querdrehrate 1,45 rad/s), Beschleunigen 6 m/s², Bremsen 10 m/s²
  const vcap = R.map((r) => Math.min(13.5, 1.45 * r * 0.9)), vprof = vcap.slice();
  for (let it = 0; it < 3; it++) {
    for (let i = 0; i < 2 * N; i++) { const a = i % N, b = (i + 1) % N; vprof[b] = Math.min(vprof[b], Math.sqrt(vprof[a] * vprof[a] + 2 * 6 * ds), vcap[b]); }
    for (let i = 2 * N; i > 0; i--) { const a = i % N, b = (i - 1 + N) % N; vprof[b] = Math.min(vprof[b], Math.sqrt(vprof[a] * vprof[a] + 2 * 10 * ds), vcap[b]); }
  }
  let T = 0; for (let i = 0; i < N; i++) T += ds / Math.max(2, vprof[i]);
  // Tore: zwei Stangen 3,6 m auseinander, Mitte 1,1 m neben der Mittellinie (abwechselnd links/rechts)
  const gates = GATES.map(([x, z, side], k) => {
    const i = near(x, z), [nx, nz] = nrm(i), cx = pts[i][0] + side * nx * 1.1, cz = pts[i][1] + side * nz * 1.1;
    return { n: k + 1, i, side, cx, cz, a: { x: cx - nx * 1.8, z: cz - nz * 1.8 }, b: { x: cx + nx * 1.8, z: cz + nz * 1.8 }, red: k % 2 === 0, rel: ((i - S + N) % N) * ds };
  });
  // Startlinie und Aufstellung (zurück = Meter hinter der Linie, quer = Meter links der Mittellinie)
  const [snx, snz] = nrm(S), sp = pts[S], grid = (back, lat) => { const i = I(S - Math.round(back / ds)), q = pts[i], [qx, qz] = nrm(i); return { x: q[0] + qx * lat, z: q[1] + qz * lat, h: smH(i) }; };
  const slots = { player: grid(4.6, -1.2), snowman: grid(4.6, 1.2), elf: grid(8.2, 0) };
  const line = { x: sp[0], z: sp[1], hd: hd[S], h: smH(S), nx: snx, nz: snz };
  // Schanze: Rampe 5 m, Absprungkante bei LIP, gerade ausgerichtet
  const jl = near(LIP[0], LIP[1]), o = pts[I(jl - 5)], e = pts[jl], jd = Math.hypot(e[0] - o[0], e[1] - o[1]), jump = { ox: o[0], oz: o[1], dx: (e[0] - o[0]) / jd, dz: (e[1] - o[1]) / jd, ...RAMP, idx: jl, rel: ((jl - S + N) % N) * ds };
  // Begrenzung: orange an der Außenseite der Kurven, rot in den Spurtrennungen (liegen zwei Streckenteile nah beieinander); nie auf einer Spur
  const poles = [], put = (x, z, k) => { if (!poles.some((q) => Math.hypot(q.x - x, q.z - z) < 1.9) && !pts.some((q) => Math.hypot(q[0] - x, q[1] - z) < HALF + 0.2)) poles.push({ x, z, k }); };
  for (let i = 0; i < N; i += 3) {
    const [nx, nz] = nrm(i), p = pts[i];
    if (R[i] < 16) { const turn = wrapA(hd[I(i + 3)] - hd[I(i - 3)]), side = turn > 0 ? 1 : -1; put(p[0] - side * nx * 3.4, p[1] - side * nz * 3.4, 0); }
    for (const sd of [-1, 1]) {
      const qx = p[0] + sd * nx * 3.4, qz = p[1] + sd * nz * 3.4; let dm = 1e9;
      for (let j = 0; j < N; j += 2) { const arc = Math.min(Math.abs(i - j), N - Math.abs(i - j)) * ds; if (arc < 40) continue; dm = Math.min(dm, Math.hypot(pts[j][0] - qx, pts[j][1] - qz)); }
      if (dm < 6.8) put(qx, qz, 1);
    }
  }
  // Checkpoints in Reihenfolge: alle ≈ 12 m ab der Startlinie, danach erst zählt das Überfahren der Linie
  const cps = []; for (let a = 12; a < L - 8; a += 12) cps.push(I(S + Math.round(a / ds)));
  const arch = [{ x: sp[0] + snx * 3.9, z: sp[1] + snz * 3.9 }, { x: sp[0] - snx * 3.9, z: sp[1] - snz * 3.9 }];
  const strip = (P, posts) => (x, z, r = 0) => {
    const lim = (HALF + 0.6 + r) ** 2;
    for (const p of P) { const dx = p[0] - x, dz = p[1] - z; if (dx * dx + dz * dz < lim) return false; }
    return !posts.some((a) => Math.hypot(a.x - x, a.z - z) < 1.1 + r);
  };
  const clear = strip(pts, arch);   // frei von der gefahrenen Strecke (samt 0,6 m Rand und den Pfosten des Banners)
  const old = spline(OLD_CP).pts, oi = old.reduce((b, p, i) => (Math.hypot(p[0] - OLD_START[0], p[1] - OLD_START[1]) < Math.hypot(old[b][0] - OLD_START[0], old[b][1] - OLD_START[1]) ? i : b), 0);
  const oa = old[(oi + old.length - 1) % old.length], ob = old[(oi + 1) % old.length], ol = Math.hypot(ob[0] - oa[0], ob[1] - oa[1]), onx = -(ob[1] - oa[1]) / ol * 3.9, onz = (ob[0] - oa[0]) / ol * 3.9;
  const clearOld = strip(old, [{ x: old[oi][0] + onx, z: old[oi][1] + onz }, { x: old[oi][0] - onx, z: old[oi][1] - onz }]);
  const free = (x, z, r = 0) => clear(x, z, r) && clearOld(x, z, r);   // fürs Platzieren: Bäume/Felsen/Gras/Bauten weichen beiden Streifen
  // Fahrbahn glätten: unter dem Band liegt der Boden quer eben und längs auf dem gemittelten Profil (±8 m), seitlich weich ins Gelände; sonst zeichnen sich auf den Hügeln
  // die harten Kanten des groben Bodengitters ab. An den Gleisquerungen (crossings) bleibt alles, wie es ist – dort regelt cut() das Gelände. grade() liefert die Funktion (x, z, h).
  const grade = (heightOf, crossings) => {
    const raw = pts.map((p) => heightOf(p[0], p[1])), k = Math.round(8 / ds);
    const prof = raw.map((_, i) => { let sum = 0, w = 0; for (let j = -k; j <= k; j++) { const q = k + 1 - Math.abs(j); sum += raw[I(i + j)] * q; w += q; } return sum / w; });
    const core = HALF + 1.5, reach = core + 4.5;
    const box = [Math.min(...pts.map((p) => p[0])) - reach, Math.max(...pts.map((p) => p[0])) + reach, Math.min(...pts.map((p) => p[1])) - reach, Math.max(...pts.map((p) => p[1])) + reach];
    return (x, z, h) => {
      if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return h;
      let b = -1, bd = reach * reach;
      for (let i = 0; i < N; i++) { const d = (pts[i][0] - x) ** 2 + (pts[i][1] - z) ** 2; if (d < bd) { bd = d; b = i; } }
      if (b < 0) return h;
      let lat = Math.sqrt(bd), y = prof[b];
      for (const i of [I(b - 1), b]) { const a = pts[i], e = pts[I(i + 1)], ex = e[0] - a[0], ez = e[1] - a[1], t = ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez);
        if (t >= 0 && t <= 1) { const d = Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z); if (d <= lat) { lat = d; y = prof[i] + (prof[I(i + 1)] - prof[i]) * t; } } }
      const off = crossings.reduce((m, c) => Math.min(m, Math.hypot(x - c.x, z - c.z)), 1e9);
      return h + (y - h) * (1 - smooth01((lat - core) / (reach - core))) * smooth01((off - 10) / 10);
    };
  };
  // Einschnitte, wo die Strecke unter dem Gleis durchführt: world.js gibt die Querungen nach der Gleis-Angleichung an (dig), heightAt fragt danach cut(x, z, h) ab.
  // Je Querung c = { x, z: Kreuzungspunkt; hx, hz: Gleisrichtung; floor: Sohle; flat: Länge der ebenen Sohle längs der Strecke vor/hinter dem Kreuzungspunkt [vor, hinter]; ramp: Steigung der Rampen davor/dahinter;
  // wb: halbe Sohlenbreite; side: Böschung; wallQ: näher als das am Gleis (im Mauerwerk) senkrechte Wände }. Gegraben wird nur, nie aufgefüllt.
  let digs = [];
  const dig = (list) => {
    for (let k = poles.length - 1; k >= 0; k--) if (list.some((c) => Math.hypot(poles[k].x - c.x, poles[k].z - c.z) < 12)) poles.splice(k, 1);   // keine Stangen im Viaduktbogen, unter der Brücke oder in deren Mauern
    digs = list.map((c) => {
      const i0 = near(c.x, c.z), M = Math.ceil((Math.max(...c.flat) + 8 / c.ramp) / ds), P = [], F = [];
      for (let k = -M; k <= M; k++) { P.push(pts[I(i0 + k)]); F.push(c.floor + Math.max(0, Math.abs(k * ds) - c.flat[k < 0 ? 0 : 1]) * c.ramp); }
      const pad = c.wb + 8 / Math.min(c.side, 1) + 1, box = [Infinity, -Infinity, Infinity, -Infinity];
      for (const p of P) { box[0] = Math.min(box[0], p[0] - pad); box[1] = Math.max(box[1], p[0] + pad); box[2] = Math.min(box[2], p[1] - pad); box[3] = Math.max(box[3], p[1] + pad); }
      return { ...c, i0, P, F, box };
    });
    return digs;   // je Querung samt Mittellinie P, Sohle F und Kasten box (world.js: feiner Boden, Stützmauern)
  };
  const cut = (x, z, h) => {
    for (const c of digs) {
      if (x < c.box[0] || x > c.box[1] || z < c.box[2] || z > c.box[3]) continue;
      const { P, F } = c, n = P.length; let b = 0, bd = 1e18;
      for (let k = 0; k < n; k++) { const d = (P[k][0] - x) ** 2 + (P[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } }
      let lat = Math.sqrt(bd), fl = F[b], fx = P[b][0], fz = P[b][1];   // Abstand zur Mittellinie (auf das Nachbarstück gelotet), Fußpunkt, Sohle dort
      for (const k of [b - 1, b]) { if (k < 0 || k + 1 >= n) continue; const a = P[k], e = P[k + 1], ex = e[0] - a[0], ez = e[1] - a[1], t = ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez);
        if (t >= 0 && t <= 1) { const d = Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z); if (d <= lat) { lat = d; fl = F[k] + (F[k + 1] - F[k]) * t; fx = a[0] + ex * t; fz = a[1] + ez * t; } } }
      if ((b === 0 || b === n - 1) && lat > c.wb) continue;   // jenseits der Rampen
      const u = lat > 1e-6 ? c.wb / lat : 0, gx = fx + (x - fx) * u, gz = fz + (z - fz) * u;   // Grabkante auf dieser Seite: dort entscheidet sich, ob die Wand senkrecht ist (wie die Mauern in world.js)
      const qr = Math.abs((gx - c.x) * c.hz - (gz - c.z) * c.hx), k = qr < c.wallQ ? 60 : c.side;
      h = Math.min(h, fl + Math.max(0, lat - c.wb) * k);
    }
    return h;
  };
  return { pts, N, ds, L, hd, R, S, I, smH, nrm, near, vprof, T, gates, line, slots, jump, poles, cps, arch, free, clear, clearOld, grade, dig, cut, dropped: { trees: [], rocks: [] }, start: { x: sp[0], z: sp[1] } };
}

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const bas = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
function cvs(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
const segHit = (ax, az, bx, bz, cx, cz, dx, dz) => {   // schneiden sich die Strecken a→b und c→d?
  const d1x = bx - ax, d1z = bz - az, d2x = dx - cx, d2z = dz - cz, den = d1x * d2z - d1z * d2x; if (Math.abs(den) < 1e-9) return false;
  const t = ((cx - ax) * d2z - (cz - az) * d2x) / den, u = ((cx - ax) * d1z - (cz - az) * d1x) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1;
};
const TRACK = 2;   // Streckenfassung: Bestzeiten einer früheren Strecke sind nicht vergleichbar und verfallen (Rennen und Siege bleiben gezählt)
export function readRecord() { try { const r = JSON.parse(localStorage.getItem('race') || 'null'); if (r) { const same = r.track === TRACK; return { games: r.games | 0, wins: r.wins | 0, best: same ? +r.best || 0 : 0, bestLap: same ? +r.bestLap || 0 : 0, level: levelOf(r), lost: r.lost | 0, track: TRACK }; } } catch { /* egal */ } return { games: 0, wins: 0, best: 0, bestLap: 0, track: TRACK }; }

export function createRace({ scene, camera, player, sm: first, plan, things, blockers, audio, puff, say, onThing, onLeave, setPrompt, canStart, heightAt, meshH, pose, clearTrack, glowTex, pondSd }) {
  let sm = first;   // das Mobil, auf dem der Spieler sitzt bzw. zuletzt saß (api.ride)
  const { pts, N, ds, L, S, I } = plan, J = plan.jump, ground = meshH || heightAt;   // Auflagen (Band, Ramp, Stangen) sitzen auf der gezeichneten Bodenfläche
  const R = { on: false, phase: 'off', t: 0, raceT: 0, lap: 0, lapStart: 0, laps: [], pen: 0, cpK: 0, pi: 0, prog: 0, rank: 1, gates: [], missed: 0, passed: 0, result: null, hops: 0, air: null, ap: null, speed: 1, lampsOn: 0, auto: null, fastest: 0 };
  const grp = new THREE.Group(); scene.add(grp);
  const drape = (g, lift) => drapeOnGrid(g, meshH.axis, meshH, lift);   // Band und Zielstreifen liegen deckungsgleich auf dem Boden

  // ---- Streckenband: gespurter, gewalzter Schnee mit Rillen (weiche Ränder) ----
  {
    const tex = cvs(128, 128, (g, w, h) => {
      g.fillStyle = '#f2f6ff'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { const x = 10 + Math.random() * (w - 20); g.fillStyle = `rgba(${150 + (i % 3) * 14},${170 + (i % 3) * 12},225,${0.16 + Math.random() * 0.14})`; g.fillRect(x, 0, 1.5 + Math.random() * 2.5, h); }   // Walzenrillen längs
      for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(Math.random() * w, Math.random() * h, 10, 1.5); }
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(120,150,215,.55)'); gr.addColorStop(0.07, 'rgba(120,150,215,0)'); gr.addColorStop(0.93, 'rgba(120,150,215,0)'); gr.addColorStop(1, 'rgba(120,150,215,.55)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);   // dunkler Rand (festgefahren)
      const im = g.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / (w - 1), a = Math.min(1, Math.min(u, 1 - u) * 11); im.data[(y * w + x) * 4 + 3] = Math.max(0, a) * 255 * 0.94; } g.putImageData(im, 0, 0);
    }); tex.wrapT = THREE.RepeatWrapping;
    const K = 8, pos = [], uv = [], idx = [], W2 = HALF + 0.35;
    for (let i = 0; i <= N; i++) {
      const j = I(i), [nx, nz] = plan.nrm(j), p = pts[j];
      for (let k = 0; k <= K; k++) { const lat = (k / K * 2 - 1) * W2, x = p[0] + nx * lat, z = p[1] + nz * lat; pos.push(x, ground(x, z) + 0.04, z); uv.push(k / K, i * ds / 6); }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + 1, c = a + K + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(drape(g, 0.04), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.BackSide, emissive: 0x2a3860, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.frustumCulled = false; grp.add(m);
  }

  // ---- Begrenzung: Stangen mit Spitzhut in Orange (Kurvenaußenseite) und Rot (zwischen den Spuren) ----
  {
    const n = plan.poles.length, rod = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.04, 1.25, 6), lam(0xf4f4f8, { emissive: 0x30344c }), n), cone = new THREE.InstancedMesh(new THREE.ConeGeometry(0.11, 0.3, 6), bas(0xffffff), n), o = new THREE.Object3D(), col = new THREE.Color();
    plan.poles.forEach((q, i) => {
      const y = ground(q.x, q.z); o.position.set(q.x, y + 0.62, q.z); o.updateMatrix(); rod.setMatrixAt(i, o.matrix);
      o.position.y = y + 1.35; o.updateMatrix(); cone.setMatrixAt(i, o.matrix); cone.setColorAt(i, col.set(q.k ? 0xe03030 : 0xff9a1a).multiplyScalar(1.15));
    });
    rod.frustumCulled = cone.frustumCulled = false; grp.add(rod, cone);
  }

  // ---- Tore: zwei Stangen mit Fahnen (rot/blau im Wechsel, Nummer), Stangen sind weich zu rammen ----
  const gateInfo = plan.gates.map((g) => ({ ...g, done: false, state: 'open' }));
  {
    const atlas = cvs(512, 256, (g, w, h) => {
      for (let k = 0; k < 8; k++) {
        const x = (k % 4) * 128, y = Math.floor(k / 4) * 128, red = k % 2 === 0;
        g.fillStyle = red ? '#d62d2d' : '#2a62d6'; g.fillRect(x, y, 128, 128); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x, y, 128, 8); g.fillRect(x, y + 120, 128, 8);
        g.fillStyle = '#fff'; g.font = 'bold 84px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k + 1), x + 64, y + 68);
      }
    });
    const g3 = new THREE.Group(); grp.add(g3);
    const flagMat = bas(0xffffff, { map: atlas, side: THREE.DoubleSide });
    for (const g of plan.gates) {
      const cell = (g.n - 1) % 8, u0 = (cell % 4) / 4, v0 = 1 - (Math.floor(cell / 4) + 1) / 2;
      for (const pt of [g.a, g.b]) {
        const y = ground(pt.x, pt.z), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 8), lam(g.red ? 0xd62d2d : 0x2a62d6, { emissive: 0x201020 })); pole.position.set(pt.x, y + 1.2, pt.z); g3.add(pole);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), lam(0xffffff)); band.position.set(pt.x, y + 1.75, pt.z); g3.add(band);
        const fg = new THREE.PlaneGeometry(0.9, 0.58), uvs = fg.attributes.uv; for (let q = 0; q < uvs.count; q++) uvs.setXY(q, u0 + uvs.getX(q) / 4, v0 + uvs.getY(q) / 2);
        const flag = new THREE.Mesh(fg, flagMat), dxg = g.cx - pt.x, dzg = g.cz - pt.z, dl = Math.hypot(dxg, dzg); flag.position.set(pt.x + dxg / dl * 0.46, y + 2.18, pt.z + dzg / dl * 0.46); flag.rotation.y = plan.smH(g.i) + Math.PI; g3.add(flag);   // Fahne hängt zur Torinnenseite, quer zur Fahrtrichtung
        blockers.push({ x: pt.x, z: pt.z, r: 0.2, race: true });
      }
    }
    mergeStatic(g3);
  }

  // ---- Schanze: Keil aus Schnee, folgt dem Gelände; Absprungkante mit zwei Fähnchen ----
  const rampAC = (x, z) => { const dx = x - J.ox, dz = z - J.oz; return { al: dx * J.dx + dz * J.dz, ac: -dx * J.dz + dz * J.dx }; };
  const rampH = (x, z) => { const { al, ac } = rampAC(x, z); if (al < 0 || al >= J.len || Math.abs(ac) > J.w / 2) return 0; return J.h * al / J.len * smooth01((J.w / 2 - Math.abs(ac)) / EDGE); };
  {
    const NA = 14, NB = 10, pos = [], cl = [], idx = [], top = new THREE.Color(0xf6f9ff), side = new THREE.Color(0xc4d2f0), stripe = new THREE.Color(0xff9a1a);
    const P = (al, ac) => { const x = J.ox + J.dx * al - J.dz * ac, z = J.oz + J.dz * al + J.dx * ac; return [x, z]; };
    const vert = (x, y, z, c) => { pos.push(x, y, z); cl.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
    const grid = [];
    for (let a = 0; a <= NA; a++) { const al = Math.min(J.len - 0.0001, a / NA * J.len), row = []; for (let b = 0; b <= NB; b++) { const ac = (b / NB * 2 - 1) * J.w / 2, [x, z] = P(al, ac), edge = b === 0 || b === NB; row.push(vert(x, ground(x, z) + rampH(x, z) + 0.02, z, a >= NA - 1 ? stripe : edge ? side : top)); } grid.push(row); }
    for (let a = 0; a < NA; a++) for (let b = 0; b < NB; b++) idx.push(grid[a][b], grid[a][b + 1], grid[a + 1][b], grid[a][b + 1], grid[a + 1][b + 1], grid[a + 1][b]);
    // Seiten und Rückwand bis unter das Gelände
    const skirt = (list) => { const low = list.map(([x, y, z]) => vert(x, ground(x, z) - 0.35, z, side)), hi = list.map(([x, y, z]) => vert(x, y, z, side)); for (let k = 0; k < list.length - 1; k++) idx.push(hi[k], low[k], hi[k + 1], hi[k + 1], low[k], low[k + 1]); };
    const edgeL = [], edgeR = [], back = []; for (let a = 0; a <= NA; a++) { const row = grid[a]; edgeL.push([pos[row[0] * 3], pos[row[0] * 3 + 1], pos[row[0] * 3 + 2]]); edgeR.push([pos[row[NB] * 3], pos[row[NB] * 3 + 1], pos[row[NB] * 3 + 2]]); }
    for (let b = 0; b <= NB; b++) { const v = grid[NA][b]; back.push([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]); }
    skirt(edgeL); skirt(edgeR); skirt(back);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x2a3860 })); grp.add(m);
    for (const s of [-1, 1]) {   // Fähnchen an der Kante
      const [x, z] = P(J.len + 0.1, s * (J.w / 2 + 0.35)), y = ground(x, z), p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.0, 6), lam(0xf4f4f8)); p.position.set(x, y + 1.0, z); grp.add(p);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), bas(0xff7a1a, { side: THREE.DoubleSide })); f.position.set(x + J.dx * 0.25, y + 1.8, z + J.dz * 0.25); f.rotation.y = Math.atan2(-J.dz, J.dx); grp.add(f);
    }
    // Schild „Schanze“ davor
    const sg = cvs(256, 96, (g, w, h) => { g.fillStyle = '#ff9a1a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#3a1a00'; g.font = 'bold 54px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SCHANZE', w / 2, h / 2 + 3); });
    const [sx, sz] = P(-3.5, J.w / 2 + 1.0), sy = ground(sx, sz);
    for (const [turn, k] of [[-1, 1], [1, -1]]) {   // zwei Seiten, beide richtig herum lesbar (vorn zum anfahrenden Schlitten)
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.375), bas(0xffffff, { map: sg })); board.position.set(sx - J.dx * 0.012 * k, sy + 1.4, sz - J.dz * 0.012 * k); board.rotation.y = Math.atan2(-J.dz, J.dx) + turn * Math.PI / 2; grp.add(board);
    }
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), lam(0x6a4326)); post.position.set(sx, sy + 0.7, sz); grp.add(post);
  }

  // ---- Startlinie: Zielstreifen, Banner, Ampel ----
  const lamps = [], lampGlow = [];
  const archG = new THREE.Group();
  {
    const ln = plan.line, g = new THREE.Group(); archG.add(g); grp.add(archG);
    archG.position.set(ln.x, ground(ln.x, ln.z), ln.z); archG.rotation.y = ln.h;   // lokal: +z = Fahrtrichtung, +x = (cos h, -sin h) = rechts
    const wood = lam(0x6a4326), dark = lam(0x20232e, { emissive: 0x0a0a10 });
    const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(boxGeo(w, h, d, m), m); o.position.set(x, y, z); g.add(o); return o; };
    for (const s of [-1, 1]) { box(0.2, 4.4, 0.2, wood, s * 3.9, 1.5, 0); box(0.5, 0.12, 0.5, softSnow(lam(0xf6f9ff)), s * 3.9, 3.78, 0); }
    box(8.2, 0.16, 0.16, wood, 0, 3.62, 0);
    const bt = cvs(1024, 200, (c, w, h) => {
      c.fillStyle = '#16244d'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) for (let k = 0; k < 64; k++) { c.fillStyle = (k + i) % 2 ? '#fff' : '#111'; c.fillRect(k * 16, i * 16 + (i ? h - 32 : 0), 16, 16); }
      c.fillStyle = '#ffe9b0'; c.font = 'bold 96px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('START · ZIEL', w / 2, h / 2 - 2); c.font = '34px Georgia, serif'; c.fillText('Schneemobil-Rennen · 2 Runden', w / 2, h / 2 + 62);
    });
    for (const f of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.2), bas(0xffffff, { map: bt })); p.position.set(0, 3.0, 0.1 * f); p.rotation.y = f > 0 ? 0 : Math.PI; g.add(p); }
    box(2.6, 0.55, 0.3, dark, 0, 2.15, 0.0);
    for (let k = 0; k < 3; k++) { const m = bas(0x3a0a0a), l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), m); l.position.set((k - 1) * 0.8, 2.15, 0); l.scale.z = 1.4; l.userData.dyn = true; g.add(l); lamps.push(m);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(1.6, 1.6, 1); gl.position.copy(l.position); g.add(gl); lampGlow.push(gl); }
    mergeStatic(g, true);
    // Zielstreifen: schwarz-weiß quer über das Band
    const ct = cvs(256, 64, (c, w, h) => { for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) { c.fillStyle = (i + k) % 2 ? '#fff' : '#161616'; c.fillRect(i * 16, k * 16, 16, 16); } });
    const pos = [], uv = [], idx = [], K = 12, W2 = HALF;
    for (let r = 0; r <= 1; r++) for (let k = 0; k <= K; k++) { const lat = (k / K * 2 - 1) * W2, al = (r - 0.5) * 0.9, x = ln.x + ln.nx * lat + Math.cos(ln.hd) * al, z = ln.z + ln.nz * lat + Math.sin(ln.hd) * al; pos.push(x, ground(x, z) + 0.06, z); uv.push(k / K, r); }
    for (let k = 0; k < K; k++) idx.push(k, k + K + 1, k + 1, k + 1, k + K + 1, k + K + 2);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx);
    const sm2 = new THREE.Mesh(drape(sg, 0.06), new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); sm2.frustumCulled = false; grp.add(sm2);
    for (const a of plan.arch) blockers.push({ x: a.x, z: a.z, r: 0.3, race: true });
  }
  function setLamps(n, green) {   // n rote Lichter an; green = alle grün
    R.lampsOn = green ? 4 : n;
    lamps.forEach((m, i) => { const on = green || i < n; m.color.setHex(green ? 0x2dff6a : on ? 0xff2a1a : 0x3a0a0a); if (on) m.color.multiplyScalar(1.6); lampGlow[i].material.opacity = on ? 0.85 : 0; lampGlow[i].material.color.setHex(green ? 0x40ff80 : 0xff2a1a); });
  }
  setLamps(0);

  // ---- Gegner ----
  const mkSled = (tint, rider) => {
    const g = new THREE.Group(); scene.add(g);
    const model = hasModel('snowmobile') ? instance('snowmobile') : (() => { const m = new THREE.Group(), red = lam(0xc4262e), b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 2.2), red); b.position.y = 0.45; m.add(b); return m; })();
    const tc = new THREE.Color(tint);
    model.traverse((o) => { if (!o.isMesh) return; if (o.name === 'hood' && o.geometry.attributes.color) { o.geometry = o.geometry.clone(); const c = o.geometry.attributes.color; for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.3 && c.getY(i) < 0.2) { const k = c.getX(i) / 0.52 * 0.9; c.setXYZ(i, tc.r * k, tc.g * k, tc.b * k); } } if (o.material?.name === 'glass') { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.28; o.material.depthWrite = false; } });
    g.add(model); const bar = model.getObjectByName?.('bar');
    const sit = new THREE.Group(); sit.position.set(0, 0.7, -0.28); g.add(sit); sit.add(rider);
    return { g, bar, sit };
  };
  const mkAI = (name, tint, rider, skill, slot, riderScale, lift, back, lat0) => {
    rider.scale.setScalar(riderScale); rider.position.y = lift;
    const s = mkSled(tint, rider), fig = { g: s.g, name, hop: 0, wave: 0, state: 'idle', idle: 0 }, blk = { x: slot.x, z: slot.z, r: 1.3, race: true }; blockers.push(blk);
    return { ...s, name, fig, skill, slot, blk, back, lat0, x: slot.x, z: slot.z, h: slot.h, v: 0, lift: 0, vy: 0, air: false, _al: -1, pitch: 0, roll: 0, dist: -back, off: lat0, offT: 0, finished: false, tFin: 0, react: 0, wob: 0, wobPh: Math.random() * 6, avoid: 0, side: 0, hops: 0, pitchA: 0 };
  };
  const snowmanFig = buildSnowman(), elfFig = buildVillager({ coat: 0x2f9e4a, hat: 0xd8343c, scarf: 0xffe14a, hair: 0xc9a45a });
  const ais = [mkAI('Frosti', 0x2f7de0, snowmanFig, 0.74, plan.slots.snowman, 0.62, 0.0, 4.6, 1.2), mkAI('Wichtel Flink', 0x2fb35a, elfFig, 0.82, plan.slots.elf, 0.78, 0.0, 8.2, 0)];
  const seat = new THREE.Vector3();
  function poseAI(a, dt) {
    const fx = Math.sin(a.h), fz = Math.cos(a.h), gy = ground(a.x, a.z), hf = ground(a.x + fx * 1.1, a.z + fz * 1.1), hb = ground(a.x - fx * 1.1, a.z - fz * 1.1), hr = ground(a.x - fz * 0.5, a.z + fx * 0.5), hl = ground(a.x + fz * 0.5, a.z - fx * 0.5), k = Math.min(1, dt * 8);
    a.pitch += ((a.air ? a.pitchA : Math.atan2(hf - hb, 2.2)) - a.pitch) * k; a.roll += (Math.atan2(hl - hr, 1.0) - a.roll) * k;
    a.g.position.set(a.x, Math.max(gy, (hf + hb) / 2) + a.lift, a.z); a.g.rotation.order = 'YXZ'; a.g.rotation.set(-a.pitch, a.h, a.roll);
    if (a.bar) a.bar.rotation.y = 0;
  }
  function parkAI(a) { a.x = a.slot.x; a.z = a.slot.z; a.h = a.slot.h; a.v = 0; a.lift = 0; a.vy = 0; a.air = false; a.pitch = 0; a.roll = 0; a.dist = -a.back; a.off = a.lat0; a.finished = false; a.tFin = 0; poseAI(a, 1); a.blk.x = a.x; a.blk.z = a.z; a.blk.r = 1.3; }
  ais.forEach(parkAI);
  for (const a of ais) a.base = a.skill;
  const STUFE = 0.045, ghost = createGhost(scene, camera);   // je Stufe fahren beide etwas näher an der Ideallinie: Stufe 5 verlangt fast fehlerfreie Runden

  // ---- Flug über die Schanze (Spieler und Gegner): o = { x, z, v, lift, vy, air, _al } ----
  function hop(o, dt) {
    const { al, ac } = rampAC(o.x, o.z), rn = rampH(o.x, o.z); let ev = null;
    if (o.air) {
      o.vy -= G_AIR * dt; o.lift += o.vy * dt; o.airT = (o.airT || 0) + dt; o.maxL = Math.max(o.maxL || 0, o.lift); o.pitchA = Math.atan2(o.vy, Math.max(5, Math.abs(o.v))) * 0.85;
      if (o.lift <= rn) { ev = { land: -o.vy, t: o.airT, max: o.maxL, dist: Math.hypot(o.x - o.x0, o.z - o.z0) }; o.lift = rn; o.air = false; o.vy = 0; }
    } else {
      if (o._al < J.len && al >= J.len && o.lift > 0.35 && Math.abs(ac) < J.w / 2 + 0.3 && o.v > 2.5) { o.air = true; o.vy = Math.max(1.3, o.v * J.h / J.len); o.airT = 0; o.maxL = o.lift; o.x0 = o.x; o.z0 = o.z; ev = { take: o.v }; }
      else o.lift = rn >= o.lift ? rn : Math.max(rn, o.lift - 9 * dt);
    }
    o._al = al; return ev;
  }

  // ---- Ablauf des Rennens ----
  const exited = () => !sm.on;
  const $ = (id) => document.getElementById(id);
  const hud = $('rc-hud'), elLap = $('rc-lap'), elTime = $('rc-time'), elPos = $('rc-pos'), elPen = $('rc-pen'), elStatus = $('rc-status'), elCount = $('rc-count'), btnAgain = $('rc-again');
  // nach dem Rennen (Ziel erreicht) heißt Verlassen auch: vom Mobil absteigen
  function leave() { const d = R.phase === 'done'; stop(); if (d) onLeave?.(); }
  $('rc-exit')?.addEventListener('click', leave);
  btnAgain?.addEventListener('click', () => { if (R.on && R.phase === 'done' && R.t > 0.5) begin(); });
  const shown = {}, put = (el, key, text) => { if (el && shown[key] !== text) el.textContent = shown[key] = text; };
  let statusT = 0;
  const say2 = (text, hold = 2.6) => { put(elStatus, 'st', text); statusT = hold; };
  function paint() {
    const run = R.phase === 'race' || R.phase === 'done';
    put(elLap, 'lap', '🏁 Runde ' + Math.min(LAPS, R.lap + 1) + '/' + LAPS);
    put(elTime, 'time', '⏱ ' + fmt(run ? (R.phase === 'done' ? R.result.raw : R.raceT) : 0));
    put(elPos, 'pos', '🏆 Platz ' + R.rank + '/3');
    if (elPen) { const t = R.pen ? '⚠ +' + R.pen + ' s' : ''; put(elPen, 'pen', t); elPen.hidden = !R.pen; }
  }
  const startThing = { label: '🏁 Rennen starten', action: () => begin() }, againThing = { label: '🏁 Nochmal', action: () => { if (R.phase === 'done' && R.t > 0.8) begin(); } };
  const nearStart = () => sm.on && !sm.air && Math.abs(sm.v) < 5 && Math.hypot(sm.x - plan.line.x, sm.z - plan.line.z) < 12;   // an der Startlinie (langsam, nicht im Flug)
  // Gegner und Spieler auf die Startaufstellung setzen
  function place() {
    for (const a of ais) { parkAI(a); a.blk.r = 0; }
    const s = plan.slots.player; sm.x = s.x; sm.z = s.z; sm.h = s.h; sm.v = 0; sm.steer = 0; sm.lift = 0; sm.vy = 0; sm.air = false; sm._al = -1;
    player.yaw = sm.h + Math.PI; player.pitch = -0.1; pose(1);
  }
  function begin() {
    if (!sm.on || !canStart()) return;
    R.on = true; api.on = true; R.phase = 'count'; R.t = 0; R.raceT = 0; R.lap = 0; R.lapStart = 0; R.laps = []; R.pen = 0; R.cpK = 0; R.missed = R.passed = 0; R.result = null; R.rank = 1; R.fastest = 0; R.hops = 0; R.air = null; R.clock = 0;
    gateInfo.forEach((g) => { g.done = false; g.state = 'open'; }); R.pi = I(S - Math.round(4.6 / ds)); R.prog = -4.6;
    clearTrack?.(); place(); setLamps(0); R.px = sm.x; R.pz = sm.z;
    document.body.classList.add('race'); document.body.classList.remove('rc-done'); if (hud) hud.hidden = false; if (btnAgain) btnAgain.hidden = true; for (const k in shown) delete shown[k];
    const lv = levelOf(readRecord()); for (const a of ais) a.skill = a.base + (lv - 1) * STUFE; ghost.begin('rennen');
    setPrompt(null); say2('Stufe ' + lv + ' · Mach dich bereit …', 9); paint();
    onThing?.('race-start', { record: readRecord(), level: lv });
  }
  function stop(quiet = false) {
    if (!R.on) return;
    const done = R.phase === 'done'; ghost.drop(); R.on = false; api.on = false; R.phase = 'off'; R.auto = null;
    document.body.classList.remove('race', 'rc-done'); if (hud) hud.hidden = true; if (elCount) elCount.hidden = true; if (btnAgain) btnAgain.hidden = true;
    setLamps(0); for (const a of ais) parkAI(a); setPrompt(null);
    if (!quiet && !done) onThing?.('race-quit');
  }
  function finishPlayer() {
    const raw = R.raceT, total = raw + R.pen * PENALTY, rec = readRecord(), est = ais.map((a) => a.finished ? a.tFin : R.clock + Math.max(0, (LAPS * L - a.dist)) / Math.max(5, L / (plan.T / a.skill)));
    const rank = 1 + est.filter((t) => t < total).length, isBest = !rec.best || total < rec.best, lapBest = Math.min(...R.laps), isLap = !rec.bestLap || lapBest < rec.bestLap;
    const step = rate(rec, rank === 1); ghost.end(total);
    rec.games++; if (rank === 1) rec.wins++; if (isBest) rec.best = total; if (isLap) rec.bestLap = lapBest;
    try { localStorage.setItem('race', JSON.stringify(rec)); } catch { /* egal */ }
    R.rank = rank; R.result = { raw, pen: R.pen, total, rank, laps: R.laps.slice(), isBest, isLap, record: rec, level: rec.level, step, winner: rank === 1 ? 'Du' : (est[0] <= est[1] ? ais[0].name : ais[1].name) };
    R.phase = 'done'; R.t = 0; document.body.classList.add('rc-done'); if (btnAgain) btnAgain.hidden = false; setPrompt(againThing);
    say2((rank === 1 ? 'Sieg! ' : 'Platz ' + rank + '. ') + fmt(total) + (R.pen ? ' (inkl. +' + R.pen * PENALTY + ' s)' : '') + (isBest ? ' · neuer Rekord!' : ' · Rekord ' + fmt(rec.best)), 99);
    audio?.fanfare?.(rank === 1); onThing?.('race-end', R.result);
  }
  // Fahrzeug des Spielers nach jedem Fahrschritt: Fortschritt, Checkpoints, Tore, Runden
  function afterDrive(dt) {
    if (!R.on || R.phase !== 'race') { R.px = sm.x; R.pz = sm.z; return; }
    // Fortschritt entlang der Strecke (Fenster ±14 Punkte um die letzte Stelle: Abkürzen über eine andere Spur bringt nichts)
    let best = R.pi, bd = 1e18, bk = 0; for (let k = -14; k <= 14; k++) { const i = I(R.pi + k), d = (pts[i][0] - sm.x) ** 2 + (pts[i][1] - sm.z) ** 2; if (d < bd) { bd = d; best = i; bk = k; } }
    R.pi = best; R.prog += bk * ds; R.off = Math.sqrt(bd);
    const px = R.px, pz = R.pz, lapRel = R.prog - R.lap * L;
    // Checkpoints in Reihenfolge
    while (R.cpK < plan.cps.length) { const c = pts[plan.cps[R.cpK]]; if (Math.hypot(c[0] - sm.x, c[1] - sm.z) < 5.6) R.cpK++; else break; }
    // Tore: Linie zwischen den Stangen überquert = geschafft; Tor hinter sich gelassen ohne Durchfahrt = +3 s
    for (const g of gateInfo) {
      if (g.state !== 'open') continue;
      if (segHit(px, pz, sm.x, sm.z, g.a.x, g.a.z, g.b.x, g.b.z)) { g.state = 'ok'; R.passed++; audio?.gate?.(true); say2('Tor ' + g.n + ' ✓' + delta(ghost.split(R.raceT + R.pen * PENALTY)), 1.6); }
      else if (lapRel > g.rel + 3.2) { g.state = 'miss'; R.pen++; R.missed++; audio?.gate?.(false); say2('Tor ' + g.n + ' ausgelassen: +' + PENALTY + ' s' + delta(ghost.split(R.raceT + R.pen * PENALTY)), 2.6); onThing?.('race-miss', { n: g.n, pen: R.pen * PENALTY }); }
    }
    // Ziellinie
    const ln = plan.line;
    if (R.cpK >= plan.cps.length && segHit(px, pz, sm.x, sm.z, ln.x + ln.nx * 3.4, ln.z + ln.nz * 3.4, ln.x - ln.nx * 3.4, ln.z - ln.nz * 3.4) && (sm.x - px) * Math.cos(ln.hd) + (sm.z - pz) * Math.sin(ln.hd) > 0) {
      for (const g of gateInfo) if (g.state === 'open') { g.state = 'miss'; R.pen++; R.missed++; }
      const lt = R.raceT - R.lapStart; R.laps.push(lt); R.lapStart = R.raceT; R.lap++; R.cpK = 0; gateInfo.forEach((g) => { g.state = 'open'; });
      if (R.lap >= LAPS) finishPlayer(); else { say2('Runde ' + R.lap + ': ' + fmt(lt) + (R.pen ? '  (+' + R.pen * PENALTY + ' s)' : ''), 3.2); audio?.gate?.(true); onThing?.('race-lap', { lap: R.lap, time: lt }); }
    }
    R.px = sm.x; R.pz = sm.z;
  }
  // Gegner fahren die Ideallinie: Sollgeschwindigkeit aus dem Kurvenradius mal Geschick, Querversatz mit Streuung, am Tor die Seite des Tores, vor dem Spieler wird ausgewichen
  const vAt = (s) => { const f = s / ds, i = Math.floor(f), t = f - i; return plan.vprof[I(i)] * (1 - t) + plan.vprof[I(i + 1)] * t; };
  function driveAI(a, dt) {
    if (a.finished && a.v < 0.2) return;
    const arc = (((plan.S * ds + a.dist) % L) + L) % L, i0 = Math.floor(arc / ds), t = arc / ds - i0, i1 = I(i0 + 1);
    a.wobPh += dt * 0.9; a.wob = 0.04 * Math.sin(a.wobPh) + 0.03 * Math.sin(a.wobPh * 2.3 + a.slot.x);
    const gap = R.phase === 'race' ? a.dist - R.prog : 0, tow = gap > 25 ? 0.96 : gap < -25 ? 1.04 : 1;   // das Feld bleibt beisammen: wer weit weg ist, wartet bzw. holt auf
    let vt = vAt(arc) * a.skill * tow * (1 + a.wob); if (a.finished) vt = 0;
    // Spieler (und der andere Gegner) voraus und im Weg: sanft zur anderen Seite ausweichen (die Seite bleibt gemerkt, bis frei), nur im Notfall mitbremsen
    const fx = Math.sin(a.h), fz = Math.cos(a.h); let avoid = 0, near = false;   // lat > 0: Hindernis rechts, also nach links ausweichen (Versatz > 0 = links der Mittellinie)
    for (const o of [sm.on ? sm : null, ...ais.filter((q) => q !== a && !q.finished)]) {
      if (!o) continue; const dx = o.x - a.x, dz = o.z - a.z, ah = dx * fx + dz * fz, lat = dx * fz - dz * fx;
      if (ah > -1.5 && ah < 8 && Math.abs(lat) < 2.4) { near = true; if (!a.side) a.side = lat >= 0 ? 1 : -1;  avoid = a.side * 2.0 * Math.min(1, (8 - ah) / 4); if (ah > 0 && ah < 2.2 && Math.abs(lat) < 0.8) vt = Math.min(vt, Math.max(2, o.v || 0)); }
    }
    if (!near) a.side = 0;
    a.avoid += (avoid - a.avoid) * Math.min(1, dt * 3);
    // Versatz: Standard leichte Schlangenlinie, am Tor Torseite, auf der Schanze Mitte
    let want = 0.5 * Math.sin(arc * 0.11 + a.slot.z) * (a.skill > 0.85 ? 0.7 : 1.2);
    for (const g of plan.gates) { const rel = ((arc - g.rel + L * 1.5) % L) - L / 2; if (Math.abs(rel) < 9) want = want * smooth01(Math.abs(rel) / 9) + g.side * 1.1 * (1 - smooth01(Math.abs(rel) / 9)); }
    { const rel = ((arc - ((J.idx * ds) % L) + L * 1.5) % L) - L / 2; if (rel > -14 && rel < 4) want = 0; }   // auf die Schanze mittig
    a.offT = Math.max(-2.2, Math.min(2.2, want + a.avoid)); a.off += (a.offT - a.off) * Math.min(1, dt * 2.4);
    a.v += Math.max(-10 * dt, Math.min(6 * dt, vt - a.v)); if (a.finished && a.v < 0.2) a.v = 0;
    a.dist += a.v * dt;
    const arc2 = (((plan.S * ds + a.dist) % L) + L) % L, j0 = Math.floor(arc2 / ds), tt = arc2 / ds - j0, j1 = I(j0 + 1), p0 = pts[I(j0)], p1 = pts[j1], [nx0, nz0] = plan.nrm(j0), [nx1, nz1] = plan.nrm(j1);
    const nx = nx0 + (nx1 - nx0) * tt, nz = nz0 + (nz1 - nz0) * tt, ox = a.x, oz = a.z;
    a.x = p0[0] + (p1[0] - p0[0]) * tt + nx * a.off; a.z = p0[1] + (p1[1] - p0[1]) * tt + nz * a.off;
    if (dt > 0 && (a.x !== ox || a.z !== oz)) { const th = Math.atan2(a.x - ox, a.z - oz); a.h += wrapA(th - a.h) * Math.min(1, dt * 10); }
    const ev = hop(a, dt); if (ev?.land) { if (Math.hypot(a.x - sm.x, a.z - sm.z) < 40) puff(new THREE.Vector3(a.x, ground(a.x, a.z) + 0.2, a.z), 8); }
    if (!a.finished && a.dist >= LAPS * L) { a.finished = true; a.tFin = R.clock; if (!R.result && R.phase === 'race' && a.name) say(a.fig, a === ais[0] ? 'Brrr … im Ziel! ⛄' : 'Geschafft! Hihi!'); }
    if (a.finished && a.dist > LAPS * L + 30) a.v = 0;
  }
  function update(dt, blocked) {
    if (!R.on || blocked) return;
    if (exited()) { stop(true); return; }
    if (statusT > 0 && (statusT -= dt) <= 0 && R.phase === 'race') put(elStatus, 'st', '');
    R.t += dt;
    const cnt = R.phase === 'count';
    if (cnt) {
      const t = R.t;
      const n = t < 0.6 ? 0 : t < 1.6 ? 1 : t < 2.6 ? 2 : t < 3.6 ? 3 : 4;
      if (n !== R.lampsOn) { if (n >= 1 && n <= 3) { setLamps(n); audio?.raceBeep?.(false); put(elCount, 'cnt', String(4 - n)); } else if (n === 4) { setLamps(3, true); audio?.raceBeep?.(true); put(elCount, 'cnt', 'LOS!'); } }
      if (elCount) elCount.hidden = n === 0;
      if (t >= 3.6) { R.phase = 'race'; R.t = 0; R.raceT = 0; R.clock = 0; R.lapStart = 0; ais.forEach((a, i) => { a.react = 0.05 + Math.random() * 0.35 + i * 0.05; a.v = 0; a.dist = -a.back; a.blk.r = 0; }); say2('Los! Fahr durch die Tore – ausgelassene geben +3 s.', 3); }
    }
    if (R.phase === 'race' || R.phase === 'done') {
      R.clock += dt;   // läuft nach dem Ziel des Spielers weiter (die Gegner fahren noch)
      if (R.phase === 'race') { R.raceT += dt; ghost.step(R.raceT, sm.x, ground(sm.x, sm.z) + (sm.lift || 0), sm.z); if (elCount && R.raceT > 0.9) elCount.hidden = true; if (R.raceT > 6 && R.lampsOn === 4) setLamps(0); }
      for (const a of ais) { if (R.clock >= a.react) driveAI(a, dt); poseAI(a, dt); }
      // Platz während der Fahrt
      if (R.phase === 'race') { let ahead = 0; for (const a of ais) if (a.dist > R.prog + 0.5) ahead++; R.rank = 1 + ahead; }
      // Gegner wegen Zielsperre: nach dem Ziel bleiben sie ausgerollt stehen
    } else for (const a of ais) poseAI(a, dt);
    if (R.phase === 'done' && R.t > 25) stop(true);
    paint();
  }

  // ---- Test-Autopilot: fährt den Spieler entlang der Mittellinie (kein Teil des Spiels) ----
  function auto() {
    const A = R.auto; if (!A || !sm.on) return null;
    let b = A.i ?? plan.near(sm.x, sm.z), bd = 1e18, bk = 0; for (let k = -12; k <= 12; k++) { const i = I(b + k), d = (pts[i][0] - sm.x) ** 2 + (pts[i][1] - sm.z) ** 2; if (d < bd) { bd = d; bk = k; } } b = I(b + bk); A.i = b;
    const la = Math.max(3.5, Math.min(9, 2.5 + Math.abs(sm.v) * 0.55)), ti = I(b + Math.round(la / ds)), [nx, nz] = plan.nrm(ti); let lat = 0;
    for (const g of plan.gates) { const rel = (((ti - g.i) % N) + N + N / 2) % N - N / 2; if (Math.abs(rel) < 8) lat = (A.miss ? -g.side * 2.0 : g.side * 1.0) * (1 - Math.abs(rel) / 10); }
    const tx = pts[ti][0] + nx * lat, tz = pts[ti][1] + nz * lat, want = Math.atan2(tx - sm.x, tz - sm.z), err = wrapA(want - sm.h);
    const vt = plan.vprof[I(b + 2)] * A.skill; const turbo = !!A.turbo && vt > 12.5 && Math.abs(err) < 0.15;
    const thr = sm.v < vt - 0.3 ? 1 : sm.v > vt + 1.2 ? -1 : sm.v > vt ? -0.2 : 0.4;
    return { thr, st: Math.max(-1, Math.min(1, -err * 2.4)), turbo };
  }

  // ---- Haken für die Welt ----
  const api = {
    on: false, begin, stop, leave, update, afterDrive, hop, auto, rampH,
    ride: (m) => { sm = m; },
    holding: () => R.on && R.phase === 'count',
    prompt: () => { if (R.on) return R.phase === 'done' ? againThing : null; return nearStart() && canStart() ? startThing : undefined; },
    startPose: { ...plan.line }, plan,
    info: () => ({ on: R.on, phase: R.phase, t: R.t, raceT: R.raceT, lap: R.lap, laps: [...R.laps], pen: R.pen, penS: R.pen * PENALTY, missed: R.missed, passed: R.passed, cp: R.cpK, cps: plan.cps.length, rank: R.rank, prog: R.prog, result: R.result, record: readRecord(), lamps: R.lampsOn,
      gates: gateInfo.map((g) => g.state), ai: ais.map((a) => ({ name: a.name, x: a.x, z: a.z, v: a.v, dist: a.dist, finished: a.finished, tFin: a.tFin, lift: a.lift, air: a.air, visible: a.g.visible, h: a.h })), air: R.air, hops: R.hops, off: R.off || 0, ghost: ghost.info() }),
    setAuto: (o) => { R.auto = o ? { skill: 0.95, turbo: false, miss: false, ...o, i: undefined } : null; },
    sim: (sec, step, fn) => { for (let t = 0; t < sec; t += step) fn(step); },
    noteHop: (ev) => { if (ev.land) { R.hops++; R.air = { t: ev.t, max: ev.max, dist: ev.dist, land: ev.land }; } },
    gatesPos: plan.gates, again: () => { if (R.phase === 'done') begin(); },
    setSpeed: (k) => { R.speed = k; },
    ais,
  };
  return api;
}
