// Schneeballschlacht gegen die Dorfkinder: Arena mit Schneemauern am Dorfrand. Die Kinder tauchen hinter ihren Mauern auf, holen sichtbar aus (❗), werfen und ducken sich;
// du wirfst zurück (F, E, Klick/Antippen, ❄️) und gehst hinter den hohen Mauern in Deckung. 60 Sekunden, 3 Wärmepunkte.
// Mit der Zeit wird es hektischer: die Würfe folgen dichter, und es kommen hohe Bogenwürfe dazu, die auch hinter der Mauer landen (blaues Zeichen, roter Ring am Ziel). Gerechnet wird in Arenakoordinaten
// (u = vom Dorf weg, v = quer, positiv = rechts). Alles wird einmal erzeugt und danach nur ein-/ausgeblendet; der Zufallsstrom `rng` der Welt wird hier nie benutzt (nur Math.random).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStatic } from './geom.js';
import { buildVillager } from './characters.js';

const ROUND = 60, HEARTS = 3, INVULN = 1.8, COOLDOWN = 0.4, G_KID = 4, G_BALL = 12, V_BALL = 15;
// Schwierigkeit über die Runde (L = 0 am Anfang … 1 am Ende): Abstand zwischen zwei Würfen (s) und Anteil der Bogenwürfe, je nachdem, ob man in Deckung steht
const GAP0 = 3.2, GAP1 = 0.68, LOB_FROM = 0.22, LOB_COVER = 0.85, LOB_OPEN = 0.25, T_LOB = [1.7, 1.9, 2.1, 2.3, 2.55, 2.8];
const SCALE = 0.7, DOWN_Y = -0.42, UP_Y = 0.5;             // Kindergröße; Höhe geduckt / aufgetaucht (auf einem Schneetritt hinter der Mauer)
const KID_H = 0.85, MY_H = 1.15, THICK = 0.55;                // Mauerhöhen (Kinder / Spieler: brusthoch, man sieht gut drüber) und Dicke
const BOUNDS = { u0: -8.2, u1: -0.7, v: 5.8 };               // hier darf man sich während des Spiels bewegen
const MY_WALLS = [[-3.2, 0, 2.1], [-2.3, -3.6, 1.3], [-2.3, 3.6, 1.3]], KID_WALLS = [[2.2, -3.9, 1.7], [4.0, -1.4, 1.7], [2.6, 1.5, 1.7], [4.4, 4.0, 1.7]];   // [u, v, Breite]
const KIDS = [{ name: 'Mia', coat: 0xff3b3b, hat: 0xffd23a, scarf: 0xffffff }, { name: 'Ben', coat: 0x2f8bff, hat: 0xff6a3a, scarf: 0xffe14a }, { name: 'Lilly', coat: 0xffb21e, hat: 0xd94bd0, scarf: 0x35c4d6 }, { name: 'Paul', coat: 0x2fcf68, hat: 0xff3b6a, scarf: 0xffffff }];
const SQUEALS = ['Iiih! Kalt! ❄️', 'Quiiietsch! 😆', 'Hey! Mitten in den Kragen!', 'Volltreffer … na warte!', 'Hihi, das kitzelt!', 'Uaaah, Schnee im Ohr!'];
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
const rnd = (a, b) => a + Math.random() * (b - a);
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

function readRecord() { try { const r = JSON.parse(localStorage.getItem('snowfight') || 'null'); if (r) return { games: r.games | 0, wins: r.wins | 0, best: r.best | 0 }; } catch { /* egal */ } return { games: 0, wins: 0, best: 0 }; }

export function createSnowfight({ scene, camera, player, things, blockers, audio, puff, say, onThing, setPrompt, canStart, onStart, heightAt, geo }) {
  const { x: CX, z: CZ, ux, uz } = geo, YAW0 = Math.atan2(-ux, -uz);
  const wx = (u, v) => ({ x: CX + ux * u - uz * v, z: CZ + uz * u + ux * v });
  const local = (x, z) => ({ u: (x - CX) * ux + (z - CZ) * uz, v: (z - CZ) * ux - (x - CX) * uz });
  const ground = (x, z) => heightAt(x, z);
  const ROT = Math.atan2(-uz, ux);   // dreht eine Gruppe so, dass ihr +x nach u und ihr +z nach v zeigt
  const arena = new THREE.Group(); arena.position.set(CX, ground(CX, CZ), CZ); arena.rotation.y = ROT; scene.add(arena);   // lokal: x = u, z = v

  // ---- Schneemauern aus Schneeziegeln, Schneetritte, Wimpel ----
  const walls = [];
  {
    const g = new THREE.Group(); arena.add(g);
    const snowA = lam(0xf4f8ff, { emissive: 0x2c3a60 }), snowB = lam(0xdbe6fc, { emissive: 0x222e52 }), top = lam(0xffffff, { emissive: 0x3a466c });
    const add = (geom, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => { const o = new THREE.Mesh(geom, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry; g.add(o); return o; };
    const ball = new THREE.SphereGeometry(1, 14, 10);
    const build = (u, v, w, h, mine) => {
      const rows = mine ? 4 : 3, bh = h / rows, n = Math.max(3, Math.round(w / 0.45)), bw = w / n;
      for (let r = 0; r < rows; r++) {
        const shift = r % 2 ? bw / 2 : 0, cnt = r % 2 ? n - 1 : n;
        for (let i = 0; i < cnt; i++) add(new RoundedBoxGeometry(THICK, bh * 1.04, bw * 0.98, 2, 0.07), (i + r) % 3 ? snowA : snowB, u, r * bh + bh / 2, v - w / 2 + shift + bw * (i + 0.5), 1, 1, 1, (Math.random() - 0.5) * 0.08);
        if (shift) for (const s of [-1, 1]) add(new RoundedBoxGeometry(THICK * 0.94, bh, bw / 2, 2, 0.06), snowB, u, r * bh + bh / 2, v + s * (w / 2 - bw / 4));
      }
      for (let i = 0; i < n; i++) add(ball, top, u, h - 0.02, v - w / 2 + bw * (i + 0.5), THICK * 0.52, 0.09, bw * 0.55);   // Schneehaube
      for (const s of [-1, 1]) add(ball, snowA, u, 0.02, v + s * (w / 2 + 0.05), 0.42, 0.26, 0.34);                            // Wehen an den Enden
      add(ball, snowA, u - THICK / 2, 0.01, v, 0.28, 0.16, w * 0.55);
      walls.push({ u, v, w, h, mine });
      for (let k = 0, m = Math.max(2, Math.ceil((w - 0.4) / 0.4) + 1); k < m; k++) { const p = wx(u, v - w / 2 + 0.2 + (w - 0.4) * k / (m - 1)); blockers.push({ x: p.x, z: p.z, r: 0.55 }); }
    };
    for (const [u, v, w] of MY_WALLS) build(u, v, w, MY_H, true);
    for (const [u, v, w] of KID_WALLS) {
      build(u, v, w, KID_H, false);
      add(ball, snowB, u + 0.75, 0, v, 0.45, UP_Y + 0.04, w * 0.42);   // Tritt, auf dem die Kinder auftauchen
    }
    for (const [u, v] of [[-2.9, 1.45], [-2.0, -4.9], [-7.0, -1.6]]) { for (const [dx, dz, y] of [[0, 0, 0.12], [0.22, 0.05, 0.12], [0.09, 0.2, 0.12], [0.1, 0.07, 0.3]]) add(ball, top, u - 0.5 + dx, y, v + dz, 0.13, 0.13, 0.13); }   // Munitionshäufchen
    // Wimpelstangen an den Ecken der Arena
    const pole = new THREE.CylinderGeometry(0.035, 0.045, 2.2, 8), flag = new THREE.BufferGeometry(); flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.36, 0, 0, -0.18, 0.6], 3)); flag.computeVertexNormals();
    const wood = lam(0x6a4326), red = new THREE.MeshBasicMaterial({ color: 0xd8343c, side: THREE.DoubleSide }), blue = new THREE.MeshBasicMaterial({ color: 0x3a72d8, side: THREE.DoubleSide });
    for (const [u, v] of [[-7.6, -6.4], [-7.6, 6.4], [6.8, -6.4], [6.8, 6.4]]) { add(pole, wood, u, 1.1, v); const f = new THREE.Mesh(flag, u < 0 ? red : blue); f.position.set(u, 2.16, v + 0.03); arena.add(f); const p = wx(u, v); blockers.push({ x: p.x, z: p.z, r: 0.3 }); }
    mergeStatic(g);
  }
  // Schild mit Schneeballkiste am Eingang
  const SIGN = wx(-7.4, -3.4);
  {
    const s = new THREE.Group(); s.position.set(-7.4, 0, -3.4); s.rotation.y = -Math.PI / 2; arena.add(s);   // Vorderseite zum Dorf
    const wood = lam(0x8a5a2a), dark = lam(0x5e3b1c), snow = lam(0xf6f9ff);
    const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); s.add(o); return o; };
    for (const k of [-1, 1]) box(0.1, 1.7, 0.1, dark, k * 0.78, 0.85, 0);
    box(1.8, 0.72, 0.07, wood, 0, 1.38, 0); box(1.88, 0.08, 0.16, snow, 0, 1.78, 0);
    box(0.62, 0.36, 0.46, wood, 1.25, 0.18, 0.1); box(0.66, 0.05, 0.5, dark, 1.25, 0.37, 0.1);
    for (const [dx, y, dz] of [[-0.18, 0.5, 0], [0.04, 0.5, 0.06], [0.2, 0.5, -0.06], [0.02, 0.68, 0]]) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 9), snow); o.position.set(1.25 + dx, y, 0.1 + dz); s.add(o); }
    mergeStatic(s);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 200; const g = cv.getContext('2d');
    g.fillStyle = '#5a3a22'; g.fillRect(0, 0, 512, 200); g.strokeStyle = '#d9b56a'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 184);
    g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 60px Georgia, serif'; g.fillText('Schneeball-', 256, 66); g.fillText('schlacht ❄', 256, 138);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: t, color: 0xcfcfcf }); for (const f of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.66), m); p.position.set(0, 1.38, 0.04 * f); p.rotation.y = f > 0 ? 0 : Math.PI; s.add(p); }
    for (const v of [-3.95, -3.4, -2.85]) { const p = wx(-7.4, v); blockers.push({ x: p.x, z: p.z, r: 0.45 }); }
    const c = wx(-7.3, -2.15); blockers.push({ x: c.x, z: c.z, r: 0.5 });
  }

  // ---- Kinder, Ausrufezeichen, eigene Wurfbälle (einmal erzeugt) ----
  const bangTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = '#ffd23a'; g.strokeStyle = '#8a1a14'; g.lineWidth = 7; g.beginPath(); g.arc(48, 48, 42, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#b01c18'; g.font = 'bold 66px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 48, 52); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  // blaues Zeichen mit Bogenpfeil: dieser Ball kommt über die Mauer
  const lobTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = '#2f6fe0'; g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.arc(48, 48, 43, 0, 7); g.fill(); g.stroke(); g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(20, 66); g.quadraticCurveTo(46, 2, 68, 56); g.stroke(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(73, 74); g.lineTo(53, 55); g.lineTo(80, 47); g.closePath(); g.fill(); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const snowM = lam(0xffffff, { emissive: 0x6678a8 }), ballG = new THREE.SphereGeometry(0.15, 12, 10);
  const kids = KIDS.map((K, i) => {
    const g = buildVillager({ coat: K.coat, hat: K.hat, scarf: K.scarf, hair: [0x6a4a30, 0x3a2a20, 0xc9a45a, 0x8a4a20][i] }); g.scale.setScalar(SCALE); g.visible = false; scene.add(g);
    if (g.userData.parts.breath) g.userData.parts.breath.visible = false;
    const inHand = new THREE.Mesh(ballG, snowM); inHand.position.set(0, -0.46, 0.03); inHand.visible = false; g.userData.parts.armR.add(inHand);
    const bang = new THREE.Sprite(new THREE.SpriteMaterial({ map: bangTex, transparent: true, depthWrite: false, depthTest: false, fog: false })); bang.visible = false; bang.renderOrder = 5; scene.add(bang);
    const [u, v, w] = KID_WALLS[i];
    return { i, g, inHand, bang, lob: false, wu: u, wv: v, ww: w, u: u + 0.62, v, state: 'down', t: 0, wait: 1, wind: 1.1, hits: 0, fig: { g: { position: new THREE.Vector3(0, -999, 0) }, name: K.name, hop: 0, wave: 0 } };
  });
  const shots = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(ballG, snowM); m.visible = false; scene.add(m);
    const shade = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), new THREE.MeshBasicMaterial({ color: 0x1a2550, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); shade.rotation.x = -Math.PI / 2; shade.visible = false; scene.add(shade);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 28), new THREE.MeshBasicMaterial({ color: 0xff2d3a, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);   // Zielring der Bogenwürfe
    shots.push({ m, shade, ring, v: new THREE.Vector3(), life: 0, age: 0, own: -1, tx: 0, tz: 0, T: 0, lob: false });
  }

  const S = { on: false, phase: 'off', t: 0, left: ROUND, hits: 0, hearts: HEARTS, inv: 0, cool: 0, spawn: 0, last: -1, saved: null, result: null, speed: 1, ai: true, god: false, wallStops: 0, throws: 0, mine: 0, hurt: 0, lobs: 0 };
  const startThing = { label: '❄️ Schneeballschlacht', action: () => start() }, againThing = { label: '❄️ Nochmal', action: () => { if (S.phase === 'done' && S.t > 0.8) newRound(); } };
  things.push({ x: SIGN.x, z: SIGN.z, r: 2.8, ...startThing });

  // ---- Anzeige ----
  const $ = (id) => document.getElementById(id);
  const hud = $('sf-hud'), elTime = $('sf-time'), elHits = $('sf-hits'), elHearts = $('sf-hearts'), status = $('sf-status'), flash = $('sf-flash'), warnL = $('sf-warn-l'), warnR = $('sf-warn-r');
  $('sf-exit')?.addEventListener('click', () => stop());
  const shown = {};
  // Der Zielring liegt oft genau unter den eigenen Füßen und ist dann nicht im Bild: solange man darin steht, sagt es eine Warnung am Bildschirm
  const lobWarn = document.createElement('div'); lobWarn.id = 'sf-lob'; lobWarn.hidden = true; lobWarn.setAttribute('role', 'alert'); lobWarn.textContent = '⤵ Von oben! Zur Seite!';
  lobWarn.style.cssText = 'position:fixed;left:50%;bottom:42%;transform:translateX(-50%);z-index:20;pointer-events:none;white-space:nowrap;padding:8px 18px;border-radius:999px;background:rgba(200,30,50,.88);border:2px solid #fff;color:#fff;font:700 18px system-ui,sans-serif;';
  document.body.appendChild(lobWarn);
  const put = (el, key, text) => { if (el && shown[key] !== text) el.textContent = shown[key] = text; };
  function paintHud(text) {
    put(elTime, 'time', '⏱ ' + Math.ceil(S.left)); put(elHits, 'hits', '❄️ ' + S.hits);
    put(elHearts, 'hearts', '❤'.repeat(S.hearts) + '♡'.repeat(HEARTS - S.hearts)); elHearts?.setAttribute('aria-label', 'Wärme: ' + S.hearts + ' von ' + HEARTS);
    if (text !== undefined) put(status, 'status', text);
  }

  // ---- Mauern als Hindernis für Bälle ----
  function wallAt(p, skip = -1, mineToo = true) {
    const L = local(p.x, p.z), y = p.y - ground(p.x, p.z);
    for (let i = 0; i < walls.length; i++) { const w = walls[i]; if (i === skip || (!mineToo && w.mine)) continue; if (y < w.h + 0.05 && Math.abs(L.u - w.u) < THICK / 2 + 0.06 && Math.abs(L.v - w.v) < w.w / 2 + 0.06) return w; }
    return null;
  }

  // ---- Kinder ----
  const exposed = (k) => k.state === 'wind' || k.state === 'after' || (k.state === 'rise' && k.t > 0.16) || (k.state === 'duck' && k.t < 0.1);
  const level = () => Math.min(1, (ROUND - S.left) / ROUND);   // Schwierigkeit 0 … 1, steigt über die Runde
  function setKid(k, state) { k.state = state; k.t = 0; if (state !== 'wind') { k.bang.visible = false; k.inHand.visible = false; } }
  function setLob(k, on) { k.lob = on; k.bang.material.map = on ? lobTex : bangTex; }
  // Würde ein flacher Wurf dieses Kindes an einer der eigenen Mauern hängen bleiben?
  function ballPath(ox, oy, oz, tx, ty, tz, T) {
    for (let i = 1; i < 60; i++) {
      const q = i / 60; _q.set(ox + (tx - ox) * q, oy + (ty - oy) * q + 0.5 * G_KID * T * T * q * (1 - q), oz + (tz - oz) * q);
      _q.y -= 0.05; const w = wallAt(_q); if (w && w.mine) return false;   // 5 cm Luft für die schrittweise Flugrechnung
    }
    return true;
  }
  function inCover(k) {
    const p = wx(k.wu + 0.42, k.wv), y = ground(p.x, p.z) + 1.3;
    return !ballPath(p.x, y, p.z, player.x, ground(player.x, player.z) + 0.55, player.z, 0.95);
  }
  function popUp(k) {
    const L = level(), ramp = Math.max(0, (L - LOB_FROM) / (1 - LOB_FROM));
    k.v = k.wv + rnd(-0.4, 0.4); k.wind = 1.35 - 0.5 * L;
    setLob(k, ramp > 0 && Math.random() < Math.min(1, 0.25 + ramp) * (inCover(k) ? LOB_COVER : LOB_OPEN));   // wer sich verschanzt, wird öfter überworfen
    if (k.lob && !S.lobs++) paintHud('Bogenwurf! Raus aus dem roten Ring!');
    setKid(k, 'rise'); audio?.pop?.();
  }
  const _o = new THREE.Vector3(), _t = new THREE.Vector3(), _prev = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
  function kidThrow(k, err = k.lob ? 0.16 : 0.46 - 0.24 * level()) {
    const s = shots.find((x) => !x.m.visible); if (!s) return;
    const p = wx(k.u - 0.2, k.v); _o.set(p.x, ground(p.x, p.z) + 1.3, p.z);
    _t.set(player.x + gauss() * err, ground(player.x, player.z) + 0.55, player.z + gauss() * err);
    const d = Math.hypot(_t.x - _o.x, _t.z - _o.z);
    let T = Math.max(0.9, d / (7 + 2 * level()));   // gemächlicher Bogen: man sieht den Ball kommen
    if (k.lob) T = T_LOB.find((x) => ballPath(_o.x, _o.y, _o.z, _t.x, _t.y, _t.z, x)) || T_LOB[T_LOB.length - 1];   // so hoch, dass er über die Mauer kommt
    s.lob = k.lob; s.T = T; s.age = 0; s.tx = _t.x; s.tz = _t.z;
    s.ring.visible = k.lob; if (k.lob) s.ring.position.set(_t.x, ground(_t.x, _t.z) + 0.045, _t.z);
    s.v.set((_t.x - _o.x) / T, (_t.y - _o.y) / T + 0.5 * G_KID * T, (_t.z - _o.z) / T);
    s.m.position.copy(_o); s.m.visible = true; s.life = 3.5; s.own = walls.length - kids.length + k.i; S.throws++; audio?.whoosh?.();
  }
  function poseKid(k, dt) {
    const g = k.g, P = g.userData.parts, p = wx(k.u, k.v), y0 = ground(p.x, p.z);
    let y = DOWN_Y, arm = 0, side = 0, armL = 0, tilt = 0;
    if (k.state === 'rise') y = DOWN_Y + (UP_Y - DOWN_Y) * Math.min(1, k.t / 0.3);
    else if (k.state === 'wind') { y = UP_Y; const q = Math.min(1, k.t / (k.wind * 0.6)); arm = -3.5 * q; side = -0.15 * q; armL = -1.2 * q; tilt = -0.14 * q; }
    else if (k.state === 'after') { y = UP_Y; const q = Math.max(0, Math.min(1, k.t / 0.2)); arm = -3.5 + 2.6 * q; tilt = 0.18 * (1 - Math.max(0, Math.min(1, k.t / 0.6))); }
    else if (k.state === 'duck') y = UP_Y + (DOWN_Y - UP_Y) * Math.min(1, k.t / 0.25);
    else if (k.state === 'hit') { y = UP_Y + Math.sin(Math.min(1, k.t / 0.35) * Math.PI) * 0.18; side = -2.4; armL = -2.8; tilt = Math.sin(k.t * 30) * 0.12 * Math.max(0, 1 - k.t); }
    else if (k.state === 'cheer') { y = UP_Y + Math.abs(Math.sin(k.t * 6 + k.i)) * 0.14; side = -2.6 + Math.sin(k.t * 11 + k.i) * 0.35; }
    g.position.set(p.x, y0 + y, p.z); g.rotation.set(0, Math.atan2(player.x - p.x, player.z - p.z), 0); g.rotateX(tilt);
    P.armR.rotation.x = arm; P.armR.rotation.z = side; P.armL.rotation.x = k.state === 'hit' ? 0 : armL; P.armL.rotation.z = k.state === 'hit' ? 2.4 : 0;
    k.fig.g.position.set(p.x, y0 + y - 0.45, p.z);
    k.inHand.visible = k.state === 'wind';
    k.bang.visible = k.state === 'wind';
    if (k.bang.visible) { const s = (k.lob ? 0.62 : 0.5) + 0.12 * Math.sin(k.t * 16) + Math.max(0, 0.3 - k.t); k.bang.position.set(p.x, y0 + y + 1.68, p.z); k.bang.scale.set(s, s, 1); }
  }
  function tickKid(k, dt) {
    k.t += dt;
    if (k.state === 'rise') { if (k.t >= 0.3) setKid(k, 'wind'); }
    else if (k.state === 'wind') { if (k.t >= k.wind) { kidThrow(k); setKid(k, 'after'); } }
    else if (k.state === 'after') { if (k.t >= 1.15 - 0.6 * level()) setKid(k, 'duck'); }
    else if (k.state === 'hit') { if (k.t >= 0.9) { setKid(k, 'duck'); k.wait = rnd(2.2, 3.4); } }
    else if (k.state === 'duck') { if (k.t >= 0.25) { setKid(k, 'down'); k.wait = Math.max(k.wait, rnd(1.0, 2.2) * (1 - 0.7 * level())); } }
    else if (k.state === 'down') k.wait = Math.max(0, k.wait - dt);
  }
  function hitKid(k, pos) {
    k.hits++; S.hits++; setKid(k, 'hit'); k.wait = 2.5; say(k.fig, SQUEALS[(Math.random() * SQUEALS.length) | 0]); puff(pos, 14); audio?.squeal?.(); paintHud('Treffer! ' + k.fig.name + ' quietscht.');
  }

  // Der eigene Ball (aus world.js): trifft Kinder oder bleibt an Mauern hängen. Rückgabe 'kid' | 'wall' | null.
  function playerBall(b, dt) {
    const dx = b.position.x - CX, dz = b.position.z - CZ; if (dx * dx + dz * dz > 200) return null;
    const v = b.userData.v, n = 6;
    _prev.copy(b.position).addScaledVector(v, -dt);
    for (let i = 1; i <= n; i++) {
      _p.lerpVectors(_prev, b.position, i / n);
      if (wallAt(_p, -1, false)) { b.position.copy(_p); return 'wall'; }   // die eigenen Mauern stören nicht: man wirft darüber
      if (S.on && S.phase === 'play') for (const k of kids) {
        if (!exposed(k)) continue; const g = k.g.position, y = _p.y - g.y;
        if (Math.hypot(_p.x - g.x, _p.z - g.z) < 0.44 && y > 0.35 && y < 1.4) { b.position.copy(_p); hitKid(k, _p); return 'kid'; }
      }
    }
    return null;
  }
  // Wurfhilfe: zeigt man ungefähr auf ein aufgetauchtes Kind, fliegt der Ball (mit etwas Streuung) dorthin
  function aim(b) {
    if (!S.on || S.phase !== 'play') return;
    const v = b.userData.v, dir = _t.set(v.x, v.y - 2.6, v.z).normalize();
    const yaw = Math.atan2(dir.x, dir.z), pitch = Math.asin(Math.max(-1, Math.min(1, dir.y))), touch = matchMedia('(pointer: coarse)').matches;
    let best = null, bd = 1;
    for (const k of kids) {
      if (!exposed(k)) continue;
      const g = k.g.position, ex = g.x - camera.position.x, ey = g.y + 0.8 - camera.position.y, ez = g.z - camera.position.z, h = Math.hypot(ex, ez);
      const a = Math.atan2(ex, ez) - yaw, da = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), dp = Math.abs(Math.atan2(ey, h) - pitch);
      const q = Math.max(da / (touch ? 0.24 : 0.17), dp / 0.32); if (q < bd) { bd = q; best = k; }
    }
    if (!best) return;
    const g = best.g.position; _t.set(g.x + gauss() * 0.08, g.y + 0.82 + gauss() * 0.06, g.z + gauss() * 0.08).sub(b.position);
    const T = Math.hypot(_t.x, _t.z) / V_BALL; v.set(_t.x / T, _t.y / T + 0.5 * G_BALL * T, _t.z / T);
  }
  const ready = () => { if (!S.on) return true; if (S.cool > 0 || S.phase === 'ready') return false; S.cool = COOLDOWN; S.mine++; return true; };

  function hurt() {
    S.hurt++; if (S.inv > 0 || S.god) return;
    S.hearts--; S.inv = INVULN; audio?.snowHit?.();
    if (flash) { flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }
    paintHud(S.hearts > 0 ? 'Brrr! Getroffen – ab hinter die Mauer!' : 'Durchgefroren!');
    if (S.hearts <= 0) finish();
  }
  function tickShots(dt) {
    for (const s of shots) {
      if (!s.m.visible) continue; s.life -= dt; s.age += dt;
      if (s.ring.visible) s.ring.scale.setScalar(1 + 0.45 * Math.max(0, 1 - s.age / s.T) + 0.06 * Math.sin(s.age * 14));   // Ring zieht sich zusammen, bis der Ball da ist
      let gone = null;
      for (let i = 0; i < 4 && !gone; i++) {
        const h = dt / 4; s.v.y -= G_KID * h; s.m.position.addScaledVector(s.v, h);
        const p = s.m.position, y = p.y - ground(p.x, p.z);
        if (wallAt(p, s.own)) { gone = 'wall'; S.wallStops++; }
        else if (S.phase === 'play' && Math.hypot(p.x - player.x, p.z - player.z) < 0.4 && y > 0.15 && y < 1.85 + player.jy) gone = 'me';
        else if (y < 0.1 || s.life <= 0) gone = 'ground';
      }
      if (gone) { s.m.visible = s.shade.visible = s.ring.visible = false; puff(s.m.position, gone === 'me' ? 6 : 9); if (gone === 'me') hurt(); else audio?.splat?.(); }
      else { s.shade.visible = true; s.shade.position.set(s.m.position.x, ground(s.m.position.x, s.m.position.z) + 0.03, s.m.position.z); }
    }
  }
  function clearShots() { for (const s of shots) s.m.visible = s.shade.visible = s.ring.visible = false; }

  function newRound() {
    clearShots(); S.phase = 'ready'; S.t = 0; S.left = ROUND; S.hits = 0; S.hearts = HEARTS; S.inv = 0; S.cool = 0; S.spawn = 0.2; S.result = null; S.wallStops = S.throws = S.mine = S.hurt = S.lobs = 0;
    kids.forEach((k, i) => { setKid(k, 'down'); setLob(k, false); k.wait = i * 0.5; k.hits = 0; k.v = k.wv; k.g.visible = true; poseKid(k, 0); });
    document.body.classList.remove('sf-done'); setPrompt(null); paintHud('Mach dich bereit …');
  }
  function finish() {
    const r = readRecord(), won = S.hearts > 0, isBest = S.hits > r.best; r.games++; if (won) r.wins++; r.best = Math.max(r.best, S.hits);
    try { localStorage.setItem('snowfight', JSON.stringify(r)); } catch { /* egal */ }
    S.result = { won, hits: S.hits, hearts: S.hearts, isBest, record: r };
    S.phase = 'done'; S.t = 0; clearShots(); for (const k of kids) { setKid(k, 'cheer'); }
    document.body.classList.add('sf-done'); setPrompt(againThing); paintHud((won ? 'Geschafft! ' : 'Durchgefroren! ') + S.hits + ' Treffer' + (isBest && S.hits ? ' – neuer Rekord!' : ' · Rekord: ' + r.best));
    say(kids[1].fig, won ? 'Du bist ja richtig gut! Nochmal?' : 'Gewonnen! 🎉 Revanche?');
    onThing?.('snowfight-end', S.result);
  }

  // Warnpfeil am Bildrand, wenn ein ausholendes Kind nicht im Bild ist
  function warnings() {
    let l = false, r = false;
    if (S.phase === 'play') for (const k of kids) {
      if (k.state !== 'wind') continue;
      _p.copy(k.bang.position).project(camera);
      if (_p.z < 1 && Math.abs(_p.x) < 0.94) continue;
      const a = Math.atan2(k.g.position.x - player.x, k.g.position.z - player.z) - Math.atan2(-Math.sin(player.yaw), -Math.cos(player.yaw));
      if (Math.sin(a) > 0) l = true; else r = true;
    }
    if (warnL) warnL.hidden = !l; if (warnR) warnR.hidden = !r;
    lobWarn.hidden = !(S.phase === 'play' && shots.some((s) => s.m.visible && s.lob && Math.hypot(s.tx - player.x, s.tz - player.z) < 0.55));
  }

  function tick(dt) {
    S.t += dt; S.inv = Math.max(0, S.inv - dt); S.cool = Math.max(0, S.cool - dt);
    if (S.phase === 'ready') {
      const n = 3 - Math.floor(S.t / 0.8); if (n > 0) paintHud('Mach dich bereit … ' + n);
      if (S.t >= 2.4) { S.phase = 'play'; S.t = 0; paintHud('Los! ❄️'); }
    } else if (S.phase === 'play') {
      S.left = Math.max(0, S.left - dt);
      for (const k of kids) tickKid(k, dt);
      if (S.ai) {
        S.spawn -= dt;
        const max = S.left > ROUND - 15 ? 1 : S.left > 30 ? 2 : 3, busy = kids.filter((k) => k.state !== 'down' && k.state !== 'duck').length;
        if (S.spawn <= 0 && busy < max) {
          const free = kids.filter((k) => k.state === 'down' && k.wait <= 0 && k.i !== S.last);
          if (free.length) { const k = free[(Math.random() * free.length) | 0]; S.last = k.i; popUp(k); S.spawn = (GAP0 - (GAP0 - GAP1) * Math.pow(level(), 0.75)) * rnd(0.8, 1.2); }
        }
      }
      tickShots(dt);
      if (S.phase === 'play' && S.left <= 0) finish();
    } else if (S.phase === 'done') {
      for (const k of kids) k.t += dt;
      if (S.t > 20) { stop(); return; }
    }
    for (const k of kids) poseKid(k, dt);
  }
  // jedes Bild (aus world.js); blocked = ein Fenster liegt darüber, dann steht das Spiel still
  function update(dt, blocked) {
    if (!S.on || blocked) return;
    for (let i = 0; i < S.speed && S.on; i++) tick(dt);
    if (!S.on) return;
    paintHud(); warnings();
  }
  // beim Gehen: man bleibt in der eigenen Hälfte der Arena
  function constrain() {
    const L = local(player.x, player.z), u = Math.max(BOUNDS.u0, Math.min(BOUNDS.u1, L.u)), v = Math.max(-BOUNDS.v, Math.min(BOUNDS.v, L.v));
    if (u !== L.u || v !== L.v) { const p = wx(u, v); player.x = p.x; player.z = p.z; }
  }

  function start() {
    if (S.on || locked || !canStart()) return;
    S.saved = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
    onStart(); S.on = true; api.on = true; S.ai = true;
    const p = wx(-4.6, 0); player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0; player.yaw = YAW0; player.pitch = -0.07;
    document.body.classList.add('snowfight'); if (hud) hud.hidden = false; for (const k in shown) delete shown[k];
    newRound(); onThing?.('snowfight-start', readRecord());
  }
  function stop(quiet = false) {
    if (!S.on) return;
    const done = S.phase === 'done'; S.on = false; api.on = false; S.phase = 'off'; clearShots();
    for (const k of kids) { setKid(k, 'down'); k.g.visible = false; k.fig.g.position.set(0, -999, 0); }
    document.body.classList.remove('snowfight', 'sf-done'); if (hud) hud.hidden = true; if (warnL) warnL.hidden = true; if (warnR) warnR.hidden = true; lobWarn.hidden = true; flash?.classList.remove('go');
    const s = S.saved; player.x = s.x; player.z = s.z; player.yaw = s.yaw; player.pitch = s.pitch; player.vx = player.vz = 0;
    setPrompt(null); if (!quiet && !done) onThing?.('snowfight-quit');
  }

  // Freischaltung: gesperrt = Arena (Mauern, Wimpel, Schild) ist weg, ein laufendes Spiel endet still. Die Hindernisse schaltet die Welt (Schlüssel an den Kreisen).
  let locked = false;
  function setLocked(on) { locked = !!on; arena.visible = !locked; if (locked) stop(true); }
  const api = {
    on: false, start, stop, update, constrain, ready, aim, playerBall, setLocked, get locked() { return locked; },
    signPose: { ...SIGN, rotY: Math.atan2(-ux, -uz) },   // Eingangsschild (Hinweisschild bei Sperre), Vorderseite zum Dorf
    playing: () => S.on && S.phase !== 'done',
    place: { x: CX, z: CZ, ux, uz, sign: SIGN, walls: walls.map((w) => ({ ...wx(w.u, w.v), u: w.u, v: w.v, w: w.w, h: w.h, mine: w.mine })) },
    at: wx,
    // Hilfen für automatische Tests
    info: () => ({ incoming: shots.filter((s) => s.m.visible).map((s) => ({ x: s.tx, z: s.tz, age: s.age, T: s.T, lob: s.lob, ring: s.ring.visible })), lobs: S.lobs, on: S.on, phase: S.phase, left: S.left, hits: S.hits, hearts: S.hearts, wallStops: S.wallStops, throws: S.throws, mine: S.mine, hurt: S.hurt, result: S.result, record: readRecord(),
      balls: shots.filter((s) => s.m.visible).length, kids: kids.map((k) => ({ i: k.i, lob: k.lob, state: k.state, exposed: exposed(k), visible: k.g.visible, hits: k.hits, x: k.g.position.x, y: k.g.position.y, z: k.g.position.z, u: k.u, v: k.v })) }),
    setAI: (v) => { S.ai = !!v; if (!v) { clearShots(); for (const k of kids) { setKid(k, 'down'); k.wait = 0; } } },
    force: (i, state = 'after', lob = false) => { if (S.on) { const k = kids[i]; k.v = k.wv; k.wind = 1.1; setLob(k, lob); setKid(k, state); if (state === 'after') k.t = -1e3; poseKid(k, 0); } },
    enemyThrow: (i) => { if (S.on && S.phase === 'play') { S.inv = 0; kidThrow(kids[i], 0); } },
    setSpeed: (k) => { S.speed = Math.max(1, Math.round(k)); },
    step: (dt) => { if (S.on) tick(dt); return S.on && S.phase !== 'done'; },   // Messungen: Spielzeit ohne Bilder vorspulen
    setGod: (v) => { S.god = !!v; },                                              // Messungen: Treffer zählen, aber keine Herzen verlieren
    setLeft: (s) => { S.left = s; },
  };
  return api;
}
