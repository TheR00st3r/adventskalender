// Sprungbetrieb an der Schanze: fünf Springer im Kreislauf – Startstube, Startbalken, Anlauf, Flug im V-Stil, Telemark, Ausschwingen, abschnallen, mit dem Springerlift (springerlift.js) hinauf und
// über die Treppe zurück in die Stube. Anlauf und Flug rechnen mit derselben Physik wie der Sprung des Spielers (skisprung.js). Der Spieler hat Vorrang: Ist er oben in der Stube, springt er selbst
// oder steht er auf Hang oder Auslauf, startet niemand; wer unterwegs ist, räumt die Bahn und weicht aus. Die Springer sind kein Hindernis. Ohne Zuschauer in Sichtweite ruht alles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic } from './geom.js';
import { raiseArm } from './characters.js';
import { JUMP, inrunStep, flightStep, jumpDist, TUNE } from './skisprung.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o }), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const WER = [['Sven', 0xe5484d, 0xffffff], ['Jörgen', 0x2f7de0, 0xffc83d], ['Eetu', 0x2f9e66, 0xffffff], ['Karli', 0xffc83d, 0x2a3a6e], ['Noriko', 0x8a4ad8, 0xff8a3d]];   // Name, Anzug, Helm
const PLATZ = [[-1.05, 168.7], [1.05, 168.7], [-1.05, 167.5], [1.05, 167.5], [-1.05, 166.4]];   // Wartende in der Stube [neben der Mitte, s]: die Mitte bleibt frei für den Spieler
const BAHN = ['anlauf', 'flug', 'auslauf'];

export function createSpringer(env) {
  const { scene, camera, player, jump, lift, meshH, buildVillager, gearGeo, puff } = env, X = 203, JP = jump.jp, inrun = jump.inrun, TR = jump.treppe, LP = lift.plan, platY = TR.info().platY, boden = (x, z) => meshH(x, z) + 0.03 + lift.floor(x, z);

  // ---- Wege: [x, z, y]; ohne y liegt der Weg auf dem Boden ----
  const Z = (s) => -92 - s, stufen = (() => {   // Treppe hinter der Stube: acht Läufe, abwechselnd am Turm (B) und außen (A)
    const y0 = TR.info().unten, B = 170.675, A = 171.825, dy = (platY - y0) / 8, L = [[X + 2.6, Z(B), y0]];
    for (let i = 0; i < 8; i++) { const s = i % 2 ? A : B, d = i % 2 ? 1 : -1, n = i % 2 ? B : A; L.push([X - d * 1.9, Z(s), y0 + dy * i], [X + d * 1.9, Z(s), y0 + dy * (i + 1)], [X + d * 2.5, Z(s), y0 + dy * (i + 1)]); L.push([X + d * 2.5, Z(n), y0 + dy * (i + 1)]); }
    L.push([X, Z(B), platY], [X, Z(169.2), platY]); return L;
  })();
  const rampe = LP.deck.r1 - 0.8, aussteigen = [LP.einstieg.x - 1.3, rampe - 0.3];   // auf der Talseite von Deck und Rampe: hinten steht, wer hinunterfahren will
  const hinauf = [aussteigen, [LP.deck.x0, rampe], [LP.deck.xr - 0.9, rampe], [LP.deck.xr - 0.9, LP.deck.r0 - 0.4], [210.4, -239.4], [210.4, -243.6], [209.4, -257.6], [206.6, -262.2], ...stufen];
  const tor = [213, LP.z0 - 0.4], schlange = (k) => [LP.einstieg.x - (k ? 0.9 : 0), LP.einstieg.z + (k ? 0.2 + (k - 1) * 0.9 : 0)];
  const los = (n, pts, v = 1.5) => { n.weg = pts; n.wi = 0; n.v = v; };
  function gehen(n, dt) {   // Punktfolge ablaufen; true = angekommen
    let w = n.v * dt; while (n.wi < n.weg.length) {
      const q = n.weg[n.wi], dx = q[0] - n.x, dz = q[1] - n.z, d = Math.hypot(dx, dz), hoch = q[2] !== undefined && q[2] - n.y > 0.05; if (d > 0.05) dreh(n, Math.atan2(dx, dz), dt, 9);
      const t = d < 1e-4 ? 1 : Math.min(1, (hoch ? w * 0.72 : w) / d); n.x += dx * t; n.z += dz * t; n.y = q[2] !== undefined && n.stiege ? n.y + (q[2] - n.y) * t : boden(n.x, n.z); if (q[2] !== undefined && t === 1) { n.stiege = true; n.y = q[2]; } n.bob += Math.min(w, d) * 5.2;
      if (t < 1) return false; w -= d; n.wi++; if (w <= 0) break;
    } return n.wi >= n.weg.length;
  }
  function dreh(n, yaw, dt, k) { const a = yaw - n.yaw; n.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * k); }

  // ---- Figuren: Dorfleute im Sprunganzug mit Helm, Brille und Startnummer; die Ski hängen an Drehpunkten am Skiende (Heck) ----
  const bunt = lam(0xffffff, { vertexColors: true }), farbe = (g, c) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const f = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([f.r, f.g, f.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const nummer = (k) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#c4262e'; g.fillRect(0, 0, 64, 10); g.fillStyle = '#1c2340'; g.font = 'bold 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k), 32, 40); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return lam(0xffffff, { map: t }); };
  const leute = WER.map(([name, anzug, helm], i) => {
    const g = new THREE.Group(), fig = buildVillager({ coat: anzug, hat: helm, scarf: 0x2b3050, hair: [0xc9a45a, 0x6a4a30, 0xd8c08a, 0x3a2a20, 0x1c1c24][i], plain: true, noHat: true }), P = fig.userData.parts; scene.add(g); g.add(fig); g.rotation.order = 'YXZ'; fig.scale.setScalar(0.92);
    for (const q of ['head', 'armL', 'armR', 'legL', 'legR', 'tail']) if (P[q]) P[q].userData.dyn = true; fig.traverse((o) => { if (o.isMesh && o.geometry.attributes.color) o.userData.dyn = true; });
    { const weg = []; fig.traverse((o) => { if ((o.isMesh || o.isSprite) && !o.visible) weg.push(o); }); for (const o of weg) o.parent.remove(o); } for (const q of ['head', 'armL', 'armR', 'legL', 'legR']) if (P[q]) mergeStatic(P[q]); mergeStatic(fig); if (P.tail) P.tail.visible = false;
    const kopf = new THREE.Mesh(mergeGeometries([farbe(new THREE.SphereGeometry(0.29, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.53).rotateX(-0.42).translate(0, 0.05, 0.015), helm), farbe(new THREE.TorusGeometry(0.285, 0.036, 6, 18, Math.PI * 0.86).rotateZ(Math.PI * 0.07).rotateX(Math.PI / 2 - 0.42).translate(0, 0.085, 0.025), 0x1c2340)]), bunt); (P.head || fig).add(kopf);
    const nr = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(0.27, 0.25).rotateX(-0.2).translate(0, 0.72, 0.262), new THREE.PlaneGeometry(0.27, 0.25).rotateX(-0.2).rotateY(Math.PI).translate(0, 0.72, -0.262)]), nummer(i + 1)); fig.add(nr);
    const ski = [0, 1].map(() => { const m = new THREE.Mesh(gearGeo('ski', helm === 0xffffff ? anzug : helm, 0xffffff, { single: true, nobind: true }), bunt); m.geometry.computeBoundingBox(); m.rotation.set(0, Math.PI, 0); m.scale.setScalar(1.3); m.position.z = m.geometry.boundingBox.max.z * 1.3; const q = new THREE.Group(); q.rotation.order = 'YXZ'; q.add(m); q.userData.heck = 0.05 - m.position.z; return q; }), sk = new THREE.Group(); sk.add(...ski); g.add(sk);
    return { i, name, g, fig, P, sk, ski, x: 0, y: 0, z: 0, yaw: 0, state: 'stube', t: 0, platz: -1, an: false, bob: 0, roll: 0, pose: {}, stiege: false, weg: [], wi: 0, v: 0, spruenge: 0, dist: 0, nick: 0, hoehe: 9, sx: 0 };
  });
  const B = { pause: 3, laut: false, n: 0, wach: false, letzte: null, frech: 0 };

  // ---- Vorrang des Spielers ----
  const amHang = () => player.x > 193.5 && player.x < 212.5 && player.z > -219 && player.z < -66.5;   // steht oder fährt auf Aufsprung und Auslauf
  const frei = () => !jump.on && !TR.oben() && !amHang() && !leute.some((n) => BAHN.includes(n.state));
  const setPlatz = (n) => { if (n.platz < 0) n.platz = PLATZ.findIndex((_, k) => !leute.some((m) => m.platz === k)); return PLATZ[n.platz]; };
  const wechsel = (n, st) => { n.state = st; n.t = 0; };
  function inStube(n, sofort) { const [o, s] = setPlatz(n); n.an = false; if (sofort) { n.x = X + o; n.z = Z(s); n.y = platY; n.yaw = 0; wechsel(n, 'stube'); } else { n.stiege = true; los(n, [[X + o, Z(s), platY]]); wechsel(n, 'platz'); } }

  function schritt(n, dt) {
    n.t += dt; n.roll *= Math.exp(-dt * 4); const st = n.state;
    if (st === 'stube') dreh(n, 0, dt, 3);
    else if (st === 'platz') { if (gehen(n, dt)) wechsel(n, 'stube'); }
    else if (st === 'vor') { if (gehen(n, dt)) { wechsel(n, 'balken'); n.platz = -1; } }
    else if (st === 'balken') {   // Ski anschnallen, setzen, warten bis die Bahn frei ist
      dreh(n, 0, dt, 8); n.an = n.t > 1.1; if (jump.on || TR.oben()) inStube(n, jump.on); else if (n.t > 3.4 && frei()) { wechsel(n, 'anlauf'); n.r = { s: 165, v: 0.6, y: platY }; n.q = rnd(0.75, 1); n.auf = rnd(0.55, 1); n.aq = rnd(0.6, 1); n.drift = rnd(-0.8, 0.8); n.wackel = Math.random() < 0.18; B.laut = Math.random() < 0.6; B.n++; }
    } else if (st === 'anlauf') {
      const r = n.r; if (r.s > JUMP.sTop) { r.v += 0.8 * dt; r.s -= r.v * dt; r.y = platY; } else { const k = Math.ceil(dt * 120); for (let i = 0; i < k; i++) if (inrunStep(r, dt / k, inrun, n.q)) break; }
      n.x = X; n.z = Z(r.s); n.y = r.y + 0.02; n.yaw = 0; n.nick = r.s > JUMP.sTop ? 0 : Math.atan(inrun.grade(r.s));
      if (r.s <= JUMP.sLip) { const g = inrun.grade(JUMP.sLip), c = Math.sqrt(1 + g * g); n.fl = { s: JUMP.sLip, y: jump.yLip, vh: r.v / c, vy: -r.v * g / c + TUNE.takeVy * n.auf, t: 0, flare: false }; n.sx = 0; wechsel(n, 'flug'); }
    } else if (st === 'flug') {
      const f = n.fl, k = Math.ceil(dt * 120); for (let i = 0; i < k && f.y > JP.yAt(f.s) - 0.001 || i < 1; i++) flightStep(f, dt / k, n.aq); quer(n, X + n.drift, dt, 0.7);
      const g = JP.yAt(f.s); n.hoehe = f.y - g; n.z = Z(f.s); n.y = Math.max(f.y, g); n.nick = Math.atan2(-f.vy, f.vh); dreh(n, Math.atan2(n.sx, f.vh), dt, 6);
      if (f.y <= g) { n.dist = jumpDist(f.s, g, jump.yLip); n.spruenge++; B.letzte = { name: n.name, dist: n.dist }; n.o = { s: f.s, vh: f.vh }; n.halt = rnd(-5, 1); n.ziel = rnd(207.2, 209.6); if (n.wackel) n.roll = 0.35; puff?.(_v.set(n.x, n.y + 0.2, n.z), 8); wechsel(n, 'auslauf'); }
    } else if (st === 'auslauf') {
      const o = n.o; if (o.s > 48) o.vh += (clamp(o.vh, 19, 24) - o.vh) * Math.min(1, dt); else o.vh = Math.max(0, o.vh - Math.max(0.8, o.vh * o.vh / (2 * Math.max(0.5, o.s - n.halt))) * dt);
      quer(n, o.s < 62 ? n.ziel : X + n.drift, dt, Math.min(2.6, o.vh * 0.25)); o.s -= o.vh * dt; n.z = Z(o.s); n.y = Math.max(JP.yAt(o.s), meshH(n.x, n.z)) + 0.05; n.nick = Math.atan((JP.yAt(o.s + 1) - JP.yAt(o.s - 1)) / 2);
      dreh(n, o.vh < 5 ? 1.15 * (1 - o.vh / 5) + Math.atan2(n.sx, 5) : Math.atan2(n.sx, o.vh), dt, 5); if (o.vh > 4 && o.vh < 5.2 && !n.staub) { n.staub = true; puff?.(_v.set(n.x, n.y + 0.2, n.z + 0.5), 8); }
      if (o.vh < 0.25) { n.staub = false; wechsel(n, 'ab'); }
    } else if (st === 'ab') { n.nick = 0; if (n.t > 1.8) n.an = false; if (n.t > 2.8) { n.stiege = false; los(n, [[211.4, tor[1]], tor, schlange(1)]); wechsel(n, 'hin'); } }
    else if (st === 'hin') { if (gehen(n, dt)) wechsel(n, 'warten'); }
    else if (st === 'warten') {
      const vor = leute.filter((m) => m.state === 'warten' && m.t > n.t).length + (lift.wartet ? 1 : 0), [a, b] = schlange(vor), d = Math.hypot(a - n.x, b - n.z);
      if (d > 0.05) { const q = Math.min(1, 1.2 * dt / d); n.x += (a - n.x) * q; n.z += (b - n.z) * q; n.y = boden(n.x, n.z); n.bob += 1.2 * dt * 5.2; } dreh(n, d > 0.4 ? Math.atan2(a - n.x, b - n.z) : Math.PI, dt, 6);
      if (!vor && d < 0.25 && lift.frei && !lift.frei.wer) { n.c = lift.frei; n.c.wer = n; wechsel(n, 'lift'); }
    } else if (st === 'lift') {
      const p = lift.sitz(n.c, 0, 0.05 - 0.3 * 0.92, 0.04, _v); n.x = p.x; n.y = p.y; n.z = p.z; n.yaw = n.c.pos.yaw;
      if (n.c.p >= LP.aus && n.c.p < LP.len + LP.bogen) { n.c.wer = null; n.c = null; n.stiege = false; const [o, s] = setPlatz(n); los(n, [...hinauf, [X + o, Z(s), platY]]); wechsel(n, 'weg'); }
    } else if (st === 'weg') { if (gehen(n, dt)) wechsel(n, 'stube'); }
  }
  // seitlich zum Ziel gleiten; kommt der Spieler in die Quere, auf der freien Seite vorbei und notfalls bremsen
  function quer(n, ziel, dt, vmax) {
    const vor = player.z - n.z, dx = player.x - n.x, da = Math.abs(player.y - 1.6 - n.y) < 4 || n.state === 'flug';
    if (da && vor > -2 && vor < 34 && Math.abs(player.x - ziel) < 3.4 + (vor < 0 ? 0 : 0.4)) { const s = n.seite ||= player.x > X + 0.5 || (dx > 0 && player.x > X - 2) ? -1 : 1; ziel = clamp(player.x + s * 3.8, 195, 211.3); vmax = Math.max(vmax, 6); if (n.o && vor > 0 && vor < 9 && Math.abs(dx) < 1.8) n.o.vh = Math.max(0.3, n.o.vh - 22 * dt); } else n.seite = 0;
    const v = clamp((ziel - n.x) * 1.4, -vmax, vmax); n.sx += (v - n.sx) * Math.min(1, dt * 4); n.x += n.sx * dt;
  }

  // ---- Haltung: Zielwerte je Zustand, weich überblendet ----
  const _v = new THREE.Vector3(), NULL = { sk: 0, k: 0, v: 0, ax: -0.1, az: 0.14, ay: 0, b: 0, y: 0, h: 0, sp: 0, bein: 0 };
  function haltung(n, dt) {
    const st = n.state, p = n.pose, w = st === 'weg' || st === 'hin' || st === 'platz' || st === 'vor', z = { ...NULL };
    if (st === 'anlauf') { z.sk = n.nick; z.k = n.nick + 0.62; z.ax = 1.05; z.az = 0.1; z.h = -0.75; z.y = -0.1; }
    else if (st === 'flug') { const auf = clamp(n.t / 0.45, 0, 1), ab = n.hoehe < 2.6 && n.t > 1 ? 1 - n.hoehe / 2.6 : 0; z.sk = (n.nick - 0.32) * (1 - ab) + n.nick * ab; z.v = 0.3 * auf * (1 - ab); z.k = z.sk + 1.02 * auf * (1 - ab) + 0.05; z.ax = 0.35 * (1 - ab); z.az = 0.22 + 1.1 * ab; z.h = -0.7 * (1 - ab); }
    else if (st === 'auslauf') { const te = clamp(1.9 - n.t, 0, 1), br = n.o.vh < 6 ? 1 : 0; z.sk = n.nick; z.k = n.nick * 0.5 + (te ? 0.05 : 0.28); z.az = te ? 1.45 : 0.5; z.sp = te * 0.34; z.bein = te * 0.55; z.y = -0.07 * te; z.ax = te ? 0 : -0.4; z.v = br ? 0 : 0.01; }
    else if (st === 'ab') { z.k = n.t < 1.8 ? 0.85 : 0; z.ax = n.t < 1.8 ? -0.9 : -0.1; }
    else if (st === 'lift') { z.b = -1.35; z.ax = -0.5; }
    else if (st === 'balken') { if (n.t > 1.9) { z.b = -1.2; z.ax = 0.35; z.y = 0.3; z.k = 0.12; } else { z.k = 0.6; z.ax = -0.8; } }
    const q = dt > 0 ? 1 - Math.exp(-dt * (st === 'flug' ? 9 : 7)) : 1; for (const k in z) p[k] = (p[k] ?? z[k]) + (z[k] - (p[k] ?? z[k])) * q; if (st === 'auslauf') p.sk = z.sk;   // die Ski liegen auf dem Hang
    const { P, fig, sk, ski } = n, s = w || (st === 'warten' && n.bob !== n.bob0) ? Math.sin(n.bob) : 0; n.bob0 = n.bob; const wa = n.state === 'auslauf' && n.wackel && n.t < 1.8 ? Math.sin(n.t * 13) * (1.8 - n.t) * 0.5 : 0;
    n.g.position.set(n.x, n.y, n.z); n.g.rotation.set(0, n.yaw, n.state === 'auslauf' ? n.roll * Math.sin(n.t * 9) + (n.o.vh < 6 && n.o.vh > 1 ? 0.16 : 0) : 0);
    fig.position.y = p.y + Math.abs(s) * 0.03; fig.rotation.x = p.k; sk.rotation.x = n.an ? p.sk : 0;
    if (P.legL) { P.legL.rotation.x = p.b - p.bein + s * 0.55; P.legR.rotation.x = p.b + p.bein - s * 0.55; }
    const traegt = !n.an; if (P.armL) { raiseArm(P.armL, -1, p.ax - s * 0.45 + wa, -p.az - Math.abs(wa)); if (traegt) raiseArm(P.armR, 1, -1.15, 0.12); else raiseArm(P.armR, 1, p.ax - wa, p.az + Math.abs(wa)); }
    if (P.head) P.head.rotation.set(p.h, 0, 0);
    ski.forEach((k, i) => { const o = i ? 1 : -1; if (!traegt) { k.position.set(o * 0.13, 0.02, k.userData.heck + (i ? -1 : 1) * p.sp); k.rotation.set(0, o * p.v, 0); } else if (w && !n.stiege) { k.position.set(0.3 + i * 0.09, 0.5, 0.62); k.rotation.set(-0.62, Math.PI, 0); } else { k.position.set(0.4 + i * 0.09, st === 'lift' ? -0.02 : 0.02, 0.22); k.rotation.set(-1.5, Math.PI, 0); } });   // geschultert bzw. senkrecht in der Hand (Treppe, Stube, Lift)
  }

  // ---- Startaufstellung: einer am Balken, einer in der Stube, zwei im Lift, einer am Weg zum Turm ----
  inStube(leute[0], true); inStube(leute[1], true);
  for (const [k, c] of [[2, 3], [3, 7]]) { const n = leute[k]; n.c = lift.sessel[c]; n.c.wer = n; n.state = 'lift'; }
  { const n = leute[4]; [n.x, n.z] = [210.4, -243.6]; n.y = boden(n.x, n.z); const [o, s] = setPlatz(n); los(n, [...hinauf.slice(6), [X + o, Z(s), platY]]); n.state = 'weg'; }
  function wach() { const c = camera.position, dz = Math.max(0, -266 - c.z, c.z + 70); return (B.wach = Math.hypot(c.x - 208, dz) < (scene.fog?.far ?? 115) + 20); }
  function tick(dt) {
    if (!B.wach) { for (const n of leute) n.g.visible = false; return; } dt = Math.min(dt, 0.1); B.pause -= dt;
    if (jump.on || TR.oben()) for (const n of leute) if (n.state === 'vor' || n.state === 'balken' || (jump.on && n.state === 'anlauf' && n.r.s > JUMP.sTop - 6)) inStube(n, jump.on);   // Vorrang: zurücktreten; sitzt der Spieler schon am Balken, sofort
    if (B.pause <= 0 && frei() && !leute.some((n) => n.state === 'vor' || n.state === 'balken')) { const n = leute.filter((m) => m.state === 'stube').sort((a, b) => b.t - a.t)[0]; if (n) { n.stiege = true; los(n, [[X, Z(166), platY], [X, Z(165), platY]], 1.1); wechsel(n, 'vor'); B.pause = rnd(9, 17); } }
    const c = camera.position, far = (scene.fog?.far ?? 115) + 4;
    for (const n of leute) {
      schritt(n, dt); const d = Math.hypot(n.x - c.x, n.y + 0.8 - c.y, n.z - c.z), innen = n.state === 'stube' || n.state === 'platz' || n.state === 'vor';
      const v = d > 0.95 && d < (innen ? 60 : far); if (n.g.visible !== v) n.g.visible = v; if (v) haltung(n, dt);
    }
  }
  const auf = () => leute.find((n) => BAHN.includes(n.state)) || null;
  return { tick, wach, leute, parts: leute.map((n) => n.g),
    get schau() { const n = auf(); return n && { x: n.x, z: n.z, phase: { anlauf: 'inrun', flug: 'flight', auslauf: 'outrun' }[n.state], t: n.t, laut: B.laut, nr: B.n }; },   // wem die Zuschauer gerade zusehen
    info: () => ({ wach: B.wach, pause: B.pause, n: B.n, letzte: B.letzte, leute: leute.map((n) => ({ name: n.name, state: n.state, t: n.t, x: n.x, y: n.y, z: n.z, yaw: n.yaw, dist: n.dist, spruenge: n.spruenge, vis: n.g.visible })) }) };
}
