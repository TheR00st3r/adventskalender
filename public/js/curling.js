// Eisstockschießen auf der Bahn hinter der Schlittschuhfläche: 4 Stöcke gegen den Schneemann „Herr Eisbein“, immer abwechselnd.
// Zielen = nach links/rechts schauen, E bzw. den Knopf halten = Kraft aufbauen, loslassen = werfen. Wer am nächsten an der Daube liegt, gewinnt;
// Punkte = eigene Stöcke, die näher liegen als der beste Stock des Gegners. Gerechnet wird in Bahnkoordinaten (s ab Abwurflinie, q quer).
// Die Welt reicht nur herein, was gebraucht wird; der gemeinsame Zufallsstrom `rng` der Welt wird hier nie benutzt (nur Math.random).
import * as THREE from 'three';
import { mergeStatic, softSnow, boxGeo } from './geom.js';
import { buildSnowman } from './characters.js';

const PER_TEAM = 4, STOCK_R = 0.19, DAUBE_R = 0.1, ICE_Y = 0.082;
const FRICTION = 1.8, DAUBE_FRICTION = 3.2;                 // Bremsverzögerung (m/s²)
const D_MIN = 5, D_SPAN = 15, CHARGE_T = 1.7;               // Wurfweite = D_MIN + Kraft * D_SPAN (halbe Kraft = 12,5 m = Daube); Sekunden von 0 auf volle Kraft (danach geht es wieder zurück)
const AIM_MAX = 0.2, AIM_GAIN = 0.35;                       // größter Zielwinkel (rad) und Übersetzung der Blickbewegung
const NAME = 'Herr Eisbein';
const speedFor = (d) => Math.sqrt(2 * FRICTION * Math.max(0, d));
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
const fmt = (d) => d.toFixed(2).replace('.', ',') + ' m';

function readRecord() { try { const r = JSON.parse(localStorage.getItem('curling') || 'null'); if (r) return { games: r.games | 0, wins: r.wins | 0, best: r.best | 0 }; } catch { /* egal */ } return { games: 0, wins: 0, best: 0 }; }

// Eisstock: runde Scheibe mit Metallring, dunkler Laufsohle und Holzstiel mit Knauf, in der Mannschaftsfarbe
function buildStock(color) {
  const g = new THREE.Group(), lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; g.add(o); return o; };
  add(new THREE.LatheGeometry([[0, 0.012], [0.172, 0.012], [0.19, 0.04], [0.19, 0.09], [0.165, 0.122], [0.075, 0.142], [0, 0.146]].map(([r, y]) => new THREE.Vector2(r, y)), 28), lam(color), 0);
  add(new THREE.CylinderGeometry(0.168, 0.158, 0.014, 28), lam(0x2a2a32), 0.007);
  add(new THREE.TorusGeometry(0.19, 0.014, 6, 32), lam(0xdfe6ee), 0.064).rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(0.098, 0.009, 6, 24), lam(0xf4f1e8), 0.14).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.045, 0.055, 0.03, 14), lam(0xe8b13a), 0.157);
  add(new THREE.CylinderGeometry(0.019, 0.024, 0.19, 10), lam(0xa8743c), 0.26);
  add(new THREE.SphereGeometry(0.044, 12, 10), lam(0x6a4326), 0.365);
  mergeStatic(g); return g;
}
function buildDaube() {
  const g = new THREE.Group(), lam = (c) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.15) });
  const a = new THREE.Mesh(new THREE.CylinderGeometry(DAUBE_R, DAUBE_R, 0.06, 20), lam(0x1d1d24)); a.position.y = 0.03; g.add(a);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(DAUBE_R * 0.62, DAUBE_R * 0.62, 0.012, 20), lam(0xffd23a)); b.position.y = 0.066; g.add(b);
  mergeStatic(g); return g;
}

export function createCurling({ scene, camera, geo, rinkXZ, player, things, blockers, audio, puff, say, onThing, setPrompt, canStart, onStart, ice }) {
  const { ax, az, W, length: LEN, houseDist: HOUSE } = geo, YAW0 = Math.atan2(-ax, -az);
  const wx = (s, q) => rinkXZ(s, q);
  const gloss = ice.specular.clone(), matte = new THREE.Color(0x1c2c3a);   // während des Spiels spiegelt die Bahn weniger, sonst überstrahlt der Glanzfleck die Stöcke

  // ---- Einmal erzeugen, danach nur noch ein-/ausblenden ----
  const bodies = [];
  for (let team = 0; team < 2; team++) for (let i = 0; i < PER_TEAM; i++) { const m = buildStock(team ? 0x2f6fd0 : 0xd43a3f); m.visible = false; scene.add(m); bodies.push({ m, team, i, r: STOCK_R, mass: 1, s: 0, q: 0, vs: 0, vq: 0, active: false, out: false, spin: 0 }); }
  const daube = { m: buildDaube(), team: 2, r: DAUBE_R, mass: 0.3, s: HOUSE, q: 0, vs: 0, vq: 0, active: false, out: false, spin: 0 };
  daube.m.visible = false; scene.add(daube.m);
  const flat = (geom, color, opacity) => { const m = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.rotation.x = -Math.PI / 2; return m; };
  const aimG = new THREE.Group(); aimG.visible = false; scene.add(aimG);   // Ziellinie: gestrichelt, nur die ersten Meter (der Rest ist Gefühl)
  for (let k = 0; k < 7; k++) { const d = flat(new THREE.PlaneGeometry(0.07, 0.34), 0xc4262e, 0.85 - k * 0.1); d.position.set(0, 0, 0.55 + k * 0.62); aimG.add(d); }
  { const tip = flat(new THREE.CircleGeometry(0.13, 3), 0xc4262e, 0.6); tip.rotation.z = -Math.PI / 2; tip.position.z = 4.9; aimG.add(tip); }
  const lead = flat(new THREE.RingGeometry(STOCK_R + 0.05, STOCK_R + 0.11, 32), 0xffd23a, 0.95); lead.visible = false; scene.add(lead);   // Ring um den führenden Stock

  // Gestell am Ufer mit Schild und Reservestöcken, daneben wartet der Schneemann
  const st = geo.stand, mid = wx((st.x - geo.start.x) * ax + (st.z - geo.start.z) * az, 0);
  const out = { x: st.x - mid.x, z: st.z - mid.z }; { const L = Math.hypot(out.x, out.z) || 1; out.x /= L; out.z /= L; }   // vom Eis weg
  const rack = new THREE.Group(); rack.position.set(st.x + out.x * 0.5, 0, st.z + out.z * 0.5); rack.rotation.y = Math.atan2(-out.x, -out.z); scene.add(rack);
  {
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c }), wood = lam(0x8a5a2a), dark = lam(0x5e3b1c), snow = softSnow(lam(0xf6f9ff));
    const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(boxGeo(w, h, d, m), m); o.position.set(x, y, z); rack.add(o); return o; };
    box(1.5, 0.08, 0.5, wood, 0, 0.42, 0); for (const s of [-1, 1]) box(0.1, 0.4, 0.42, dark, s * 0.64, 0.2, 0);
    for (const s of [-1, 1]) box(0.09, 1.55, 0.09, dark, s * 0.72, 0.77, -0.34);
    box(1.66, 0.5, 0.05, wood, 0, 1.3, -0.34); box(1.72, 0.07, 0.12, snow, 0, 1.585, -0.34);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 150; const g = cv.getContext('2d');
    g.fillStyle = '#5a3a22'; g.fillRect(0, 0, 512, 150); g.strokeStyle = '#d9b56a'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 134);
    g.fillStyle = '#ffe9b0'; g.font = 'bold 58px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Eisstockbahn', 256, 78);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.MeshBasicMaterial({ map: t, color: 0xcfcfcf }); for (const f of [1, -1]) { const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.46), sm); sign.position.set(0, 1.3, -0.34 + 0.03 * f); sign.rotation.y = f > 0 ? 0 : Math.PI; rack.add(sign); }   // von beiden Seiten lesbar
    mergeStatic(rack);
    for (const [x, c] of [[-0.45, 0xd43a3f], [0, 0x2f6fd0], [0.45, 0x2f9e66]]) { const s = buildStock(c); s.position.set(x, 0.46, 0.02); rack.add(s); }
    blockers.push({ x: rack.position.x, z: rack.position.z, r: 0.85 });
  }
  const man = buildSnowman(); scene.add(man);
  const manFig = { g: man, name: NAME, snowman: true, hop: 0, wave: 0, idle: 0 };
  const home = { x: st.x + out.x * 0.5 + ax * 1.7, z: st.z + out.z * 0.5 + az * 1.7 };
  const manBlk = { x: home.x, z: home.z, r: 0.5 }; blockers.push(manBlk);
  const manHome = () => { man.position.set(home.x, 0, home.z); man.rotation.set(0, Math.atan2(-out.x, -out.z), 0); manBlk.r = 0.5; };
  manHome();

  // ---- Spielzustand ----
  const C = { on: false, phase: 'off', n: 0, t: 0, aim: 0, setYaw: 0, power: 0, charge: 0, charging: false, armed: false, cur: null, saved: null, result: null, rollT: 0, snd: 0, speed: 1, plan: null, clacks: 0, last: null };
  const cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const startThing = { label: '🥌 Eisstockschießen', action: () => start() };
  things.push({ x: st.x, z: st.z, w: 1.4, r: 2.8, ...startThing }, { x: geo.throw.x, z: geo.throw.z, see: geo.house, w: 2.5, r: 1.8, ...startThing });
  const throwThing = { label: '🥌 Halten, dann loslassen', action: () => {} }, againThing = { label: '🥌 Nochmal spielen', action: () => { if (C.phase === 'done' && C.t > 0.6) newRound(); } };

  const $ = (id) => document.getElementById(id);
  const hud = $('curl-hud'), bar = $('curl-power'), fill = bar?.querySelector('i'), status = $('curl-status'), dots = [$('curl-you'), $('curl-cpu')];
  $('curl-exit')?.addEventListener('click', () => stop());
  let shownStatus = '', shownDots = '';
  function paintHud(text) {
    if (!status) return;
    if (text !== undefined && text !== shownStatus) status.textContent = shownStatus = text;
    const left = [0, 1].map((t) => PER_TEAM - bodies.filter((b) => b.team === t && b.active && !held(b)).length), key = left.join();
    if (key !== shownDots) { shownDots = key; left.forEach((n, t) => { if (dots[t]) { dots[t].textContent = '●'.repeat(n) + '○'.repeat(PER_TEAM - n); dots[t].parentElement.setAttribute('aria-label', (t ? NAME : 'Du') + ': noch ' + n + ' Stöcke'); } }); }
  }

  const held = (b) => b === C.cur && (C.phase === 'aim' || C.phase === 'cpu');   // liegt noch in der Hand
  const dist = (b) => Math.hypot(b.s - daube.s, b.q - daube.q);
  function score() {   // { winner: 0 | 1 | null, points, best }
    const inPlay = bodies.filter((b) => b.active && !b.out && !held(b)).sort((a, b) => dist(a) - dist(b));
    if (!inPlay.length) return { winner: null, points: 0, best: null };
    const winner = inPlay[0].team, other = inPlay.find((b) => b.team !== winner), lim = other ? dist(other) : Infinity;
    return { winner, points: inPlay.filter((b) => b.team === winner && dist(b) < lim).length, best: dist(inPlay[0]), stock: inPlay[0] };
  }
  const standing = () => { const s = score(); return s.winner === null ? 'Noch liegt kein Stock.' : (s.winner ? NAME + ' liegt vorn' : 'Du liegst vorn') + ' · ' + fmt(s.best); };

  function place(b, s, q) { b.s = s; b.q = q; b.vs = b.vq = 0; b.active = true; b.out = false; b.m.visible = true; b.m.rotation.set(0, 0, 0); sync(b); }
  function sync(b) { const p = wx(b.s, b.q); b.m.position.set(p.x, ICE_Y, p.z); }

  function newRound() {
    for (const b of bodies) { b.active = b.out = false; b.m.visible = false; b.vs = b.vq = 0; }
    place(daube, HOUSE, 0); C.n = 0; C.result = null; C.aim = 0; lead.visible = false; turn();
  }
  function turn() {   // nächster Wurf: gerade Nummern der Spieler, ungerade der Schneemann
    const team = C.n % 2, b = bodies[team * PER_TEAM + (C.n >> 1)];
    C.cur = b; C.t = 0; C.power = C.charge = 0; C.charging = false; C.armed = false; C.phase = team ? 'cpu' : 'aim'; place(b, 0, 0);
    if (team === 0) { setPrompt(throwThing); paintHud('Du bist dran (Wurf ' + (b.i + 1) + ' von ' + PER_TEAM + ')'); }
    else { C.plan = cpuPlan(); setPrompt(null); paintHud(NAME + ' ist dran …'); }
  }
  // Der Schneemann zielt auf die Daube (manchmal rempelt er deinen führenden Stock weg), mit zufälligem Fehler in Richtung und Kraft
  function cpuPlan() {
    const s = score(); let ts = daube.s, tq = daube.q, extra = 0;
    if (s.winner === 0 && s.best < 0.8 && Math.random() < 0.35) { ts = s.stock.s; tq = s.stock.q; extra = 2.2; }
    return { d: Math.max(6, Math.hypot(ts, tq) + extra + gauss() * 0.95), a: Math.atan2(tq, ts) + gauss() * 0.028 };
  }
  function release(vs, vq) {
    const b = C.cur; b.s = 0; b.q = 0; b.vs = vs; b.vq = vq; b.spin = (Math.random() - 0.5) * 5; sync(b);
    C.phase = 'roll'; C.t = 0; C.rollT = 0; C.charging = false; C.last = b; aimG.visible = false; lead.visible = false; setPrompt(null); audio?.curlThrow?.();
    puff(new THREE.Vector3(b.m.position.x, 0.15, b.m.position.z), 4);
  }
  function throwPlayer() { const v = speedFor(D_MIN + C.power * D_SPAN); release(v * Math.cos(C.aim), -v * Math.sin(C.aim)); paintHud('Wurf mit ' + Math.round(C.power * 100) + ' % Kraft'); }

  // ---- Physik: Reibung, weiche Bande an den Seiten, Stöße zwischen Stöcken und Daube, hinten hinaus = aus ----
  const live = [];
  function step(dt) {
    live.length = 0; for (const b of bodies) if (b.active) live.push(b); live.push(daube);
    for (const b of live) {
      const v = Math.hypot(b.vs, b.vq); if (v <= 0) continue;
      const nv = Math.max(0, v - (b.out ? 14 : b === daube ? DAUBE_FRICTION : FRICTION) * dt), mean = (v + nv) / 2 / v;
      b.s += b.vs * mean * dt; b.q += b.vq * mean * dt; b.vs *= nv / v; b.vq *= nv / v; b.m.rotation.y += b.spin * dt * Math.min(1, v / 3);
      const lim = W - b.r;
      if (Math.abs(b.q) > lim) { const side = Math.sign(b.q); b.q = side * lim; if (b.vq * side > 0) { if (Math.abs(b.vq) > 0.25) audio?.curlClack?.(Math.min(0.5, Math.abs(b.vq) / 4)); b.vq *= -0.5; b.vs *= 0.92; } }
      if (b === daube) { if (b.s > LEN - b.r && b.vs > 0) { b.s = LEN - b.r; b.vs *= -0.4; } }   // die Daube bleibt immer im Spiel
      else if (!b.out && b.s > LEN) { b.out = true; puff(new THREE.Vector3(b.m.position.x, 0.2, b.m.position.z), 8); }
      if (b.out && b.s > LEN + 0.42) { b.s = LEN + 0.42; b.vs = b.vq = 0; }
      if (b.s < -0.35) { b.s = -0.35; b.vs = b.vq = 0; }
    }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j]; if (a.out || b.out) continue;
      let ds = b.s - a.s, dq = b.q - a.q; const d = Math.hypot(ds, dq), min = a.r + b.r; if (d >= min || d < 1e-6) continue;
      ds /= d; dq /= d; const ia = 1 / a.mass, ib = 1 / b.mass, push = (min - d) / (ia + ib);
      a.s -= ds * push * ia; a.q -= dq * push * ia; b.s += ds * push * ib; b.q += dq * push * ib;
      const rel = (b.vs - a.vs) * ds + (b.vq - a.vq) * dq;
      if (rel < 0) {
        const J = -1.82 * rel / (ia + ib); a.vs -= J * ia * ds; a.vq -= J * ia * dq; b.vs += J * ib * ds; b.vq += J * ib * dq;
        if (rel < -0.2) { C.clacks++; audio?.curlClack?.(Math.min(1, -rel / 4)); const p = wx((a.s + b.s) / 2, (a.q + b.q) / 2); puff(new THREE.Vector3(p.x, 0.2, p.z), 3); }
      }
    }
    for (const b of live) sync(b);
  }
  const moving = () => daube.vs || daube.vq || bodies.some((b) => b.active && (b.vs || b.vq));

  function finish() {
    const s = score(), r = readRecord(); r.games++; if (s.winner === 0) { r.wins++; r.best = Math.max(r.best, s.points); }
    try { localStorage.setItem('curling', JSON.stringify(r)); } catch { /* egal */ }
    C.result = { winner: s.winner === null ? null : s.winner ? 'cpu' : 'you', points: s.points, best: s.best, record: r };
    C.phase = 'done'; C.t = 0; setPrompt(againThing);
    paintHud(s.winner === null ? 'Kein Stock im Spiel – unentschieden.' : (s.winner ? NAME + ' gewinnt: ' : '🏆 Du gewinnst: ') + s.points + (s.points === 1 ? ' Punkt' : ' Punkte'));
    say(manFig, s.winner === 1 ? 'Ha! Gelernt ist gelernt. Noch eine Runde?' : s.winner === 0 ? 'Donnerwetter, sauber geschossen! ⛄' : 'Alle hinten raus … das zählt nicht!');
    onThing?.('curling-end', C.result);
  }

  // ---- Kamera: Abwurfblick, dem rollenden Stock folgen, Blick auf die Zielkreise ----
  const camGoal = () => {
    const tall = camera.aspect < 1;
    if (C.phase === 'aim' || C.phase === 'cpu') return { s: -2.7, q: 0, y: 2.35, yaw: YAW0 + (C.phase === 'aim' ? C.aim : 0), pitch: tall ? -0.44 : -0.4 };
    if (C.phase === 'roll') return { s: Math.min(HOUSE - 2.4, Math.max(-2.7, C.last.s - 2.8)), q: C.last.q * 0.5, y: 2.3, yaw: YAW0, pitch: tall ? -0.55 : -0.5 };
    return { s: HOUSE - 2.5, q: 0, y: 3.7, yaw: YAW0, pitch: tall ? -0.95 : -0.9 };
  };
  function poseCamera(dt) {
    const g = camGoal(), p = wx(g.s, g.q), k = 1 - Math.exp(-dt * (C.phase === 'roll' ? 7 : 4.5));
    cam.x += (p.x - cam.x) * k; cam.y += (g.y - cam.y) * k; cam.z += (p.z - cam.z) * k; cam.pitch += (g.pitch - cam.pitch) * k;
    cam.yaw += Math.atan2(Math.sin(g.yaw - cam.yaw), Math.cos(g.yaw - cam.yaw)) * (C.phase === 'aim' && C.t > 0.7 ? 1 : k);   // beim Zielen folgt die Sicht ohne Nachziehen
    camera.position.set(cam.x, cam.y, cam.z); camera.rotation.order = 'YXZ'; camera.rotation.set(cam.pitch, cam.yaw, 0);
  }
  function poseSnowman(dt) {
    const mine = C.phase === 'cpu' || (C.phase === 'roll' && C.last.team === 1 && C.t < 0.8), s = C.phase === 'done' ? HOUSE + 1.3 : mine ? -0.35 : 1.0, q = mine ? -0.55 : -(W + 0.55), p = wx(s, q), k = 1 - Math.exp(-dt * 5);
    const dx = p.x - man.position.x, dz = p.z - man.position.z, far = Math.hypot(dx, dz);
    man.position.x += dx * k; man.position.z += dz * k; man.position.y = ICE_Y + (far > 0.1 ? Math.abs(Math.sin(C.rollT * 14 + C.t * 14)) * 0.07 : 0);
    const to = C.phase === 'done' ? wx(HOUSE - 2.5, 0) : mine ? wx(HOUSE, 0) : wx(2.5, 0), want = Math.atan2(to.x - man.position.x, to.z - man.position.z);
    man.rotation.y += Math.atan2(Math.sin(want - man.rotation.y), Math.cos(want - man.rotation.y)) * k;
    const swing = C.phase === 'cpu' ? Math.max(0, Math.min(1, (C.t - 0.7) / 0.6)) : 0; man.rotation.x = swing * 0.28;   // beim Abwurf verbeugt er sich
    const P = man.userData.parts; if (P?.armR) { const cheer = C.phase === 'done' && C.result?.winner === 'cpu'; P.armR.rotation.x = cheer ? 0.45 : 0; P.armR.rotation.z = cheer ? -0.5 + Math.sin(C.t * 10) * 0.35 : -1.0; P.armL.rotation.z = 1.0; }
  }

  function tick(dt, keys, hold, lookX) {
    C.t += dt;
    // Blickbewegung (Maus, Wischen, Knüppel, Pfeiltasten) -> Zielwinkel
    if (C.phase === 'aim') {
      const turnKey = (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0) - (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0);
      C.aim += (player.yaw - C.setYaw) * AIM_GAIN + turnKey * 0.16 * dt - lookX * Math.abs(lookX) * 0.22 * dt;
      C.aim = Math.max(-AIM_MAX, Math.min(AIM_MAX, C.aim));
    }
    player.yaw = C.setYaw = YAW0 + C.aim; player.pitch = -0.2;
    if (C.phase === 'aim') {
      if (!hold) C.armed = true;   // die Taste, mit der gestartet wurde, zählt nicht
      if (C.charging) {
        if (hold) { C.charge += dt / CHARGE_T; const c = C.charge % 2; C.power = c > 1 ? 2 - c : c; }
        else if (C.charge * CHARGE_T < 0.12) { C.charging = false; C.power = C.charge = 0; }   // nur angetippt: nichts passiert
        else { throwPlayer(); return; }
      } else if (hold && C.armed && C.t > 0.35) { C.charging = true; C.charge = 0; C.power = 0; }
      const p = wx(0, 0); aimG.visible = true; aimG.position.set(p.x, ICE_Y + 0.012, p.z); aimG.rotation.y = Math.atan2(-Math.sin(YAW0 + C.aim), -Math.cos(YAW0 + C.aim));
      const back = wx(C.charging ? -C.power * 0.3 : 0, 0); C.cur.m.position.set(back.x, ICE_Y, back.z);   // Stock holt mit der Kraft aus
    } else if (C.phase === 'cpu') {
      if (C.t > 1.5) { const v = speedFor(C.plan.d); release(v * Math.cos(C.plan.a), v * Math.sin(C.plan.a)); }
    } else if (C.phase === 'roll') {
      C.rollT += dt; for (let i = 0; i < 4; i++) step(dt / 4);
      C.snd -= dt; const v = Math.hypot(C.last.vs, C.last.vq); if (v > 0.4 && C.snd < 0) { C.snd = 0.17; audio?.curlSlide?.(Math.min(1, v / 6)); }
      if ((!moving() && C.rollT > 0.5) || C.rollT > 14) {
        for (const b of bodies) b.vs = b.vq = 0; daube.vs = daube.vq = 0;
        for (const b of bodies) if (b.active && b.out) b.m.visible = false;
        C.phase = 'look'; C.t = 0; paintHud(C.last.out ? 'Hinten hinaus – der zählt nicht!' : standing());
        if (C.last.team === 0 && !C.last.out && dist(C.last) < 0.45) say(manFig, 'Oha … mitten ins Rote!');
        else if (C.last.team === 1 && C.last.out) say(manFig, 'Ups. Zu viel Karotten-Kraft.');
      }
    } else if (C.phase === 'look') {
      if (C.t > 1.4) { C.n++; if (C.n < PER_TEAM * 2) turn(); else finish(); }
    } else if (C.phase === 'done' && C.t > 14) { stop(); return; }
    if (!C.on) return;
    const lb = C.phase === 'roll' ? null : score().stock; lead.visible = !!lb;
    if (lb) lead.position.set(lb.m.position.x, ICE_Y + 0.015, lb.m.position.z);
    poseSnowman(dt);
  }

  function update(dt, keys, hold, lookX, blocked) {
    if (!C.on) return;
    if (blocked) { C.charging = false; C.power = C.charge = 0; C.armed = false; poseCamera(0); }
    else {
      if (keys.has('Escape')) { keys.delete('Escape'); stop(); return; }
      for (let i = 0; i < C.speed && C.on; i++) tick(dt, keys, hold, lookX);
      if (!C.on) return;
      poseCamera(dt * C.speed); paintHud();
    }
    if (bar) { bar.hidden = C.phase !== 'aim' || blocked; if (!bar.hidden) fill.style.width = Math.round(C.power * 100) + '%'; }
  }

  function start() {
    if (C.on || locked || !canStart()) return;
    C.saved = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
    cam.x = camera.position.x; cam.y = camera.position.y; cam.z = camera.position.z; cam.yaw = camera.rotation.y; cam.pitch = camera.rotation.x;
    onStart(); C.on = true; api.on = true; ice.specular.copy(matte);
    const p = geo.throw; player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0; player.yaw = C.setYaw = YAW0;
    manBlk.r = 0; document.body.classList.add('curling'); if (hud) hud.hidden = false; shownDots = shownStatus = '';
    newRound(); audio?.pop?.(); onThing?.('curling-start', readRecord());
  }
  function stop(quiet = false) {
    if (!C.on) return;
    const done = C.phase === 'done'; C.on = false; api.on = false; ice.specular.copy(gloss); C.phase = 'off'; C.charging = false;
    for (const b of bodies) { b.active = b.out = false; b.m.visible = false; b.vs = b.vq = 0; }
    daube.vs = daube.vq = 0; daube.m.visible = false; aimG.visible = false; lead.visible = false; manHome();
    document.body.classList.remove('curling'); if (hud) hud.hidden = true; if (bar) bar.hidden = true;
    const s = C.saved; player.x = s.x; player.z = s.z; player.yaw = s.yaw; player.pitch = s.pitch; player.vx = player.vz = 0;
    setPrompt(null); if (!quiet && !done) onThing?.('curling-quit');
  }

  // Freischaltung: gesperrt = Gestell mit Stöcken und Herr Eisbein sind weg (die Bahn bleibt), ein laufendes Spiel endet still
  let locked = false;
  function setLocked(on) { locked = !!on; rack.visible = man.visible = !locked; if (locked) stop(true); }
  const api = {
    on: false, start, stop, update, setLocked, get locked() { return locked; },
    rackPose: { x: rack.position.x, z: rack.position.z, out: { ...out } },   // Platz des Gestells (Hinweisschild), out = vom Eis weg
    cancelCharge: () => { C.charging = false; C.power = C.charge = 0; C.armed = false; },
    // Hilfen für automatische Tests
    info: () => ({ on: C.on, phase: C.phase, n: C.n, team: C.n % 2, power: C.power, charging: C.charging, aim: C.aim, result: C.result, clacks: C.clacks, record: readRecord(),
      daube: { s: daube.s, q: daube.q }, stocks: bodies.filter((b) => b.active).map((b) => ({ team: b.team, i: b.i, s: b.s, q: b.q, v: Math.hypot(b.vs, b.vq), out: b.out, visible: b.m.visible })), snowman: { x: man.position.x, z: man.position.z } }),
    throwNow: (power, aim = 0) => { if (!C.on || C.phase !== 'aim') return false; C.power = power; C.aim = aim; player.yaw = C.setYaw = YAW0 + aim; throwPlayer(); return true; },
    place: (team, i, s, q) => { if (C.on) place(bodies[team * PER_TEAM + i], s, q); },
    setSpeed: (k) => { C.speed = Math.max(1, Math.round(k)); },
  };
  return api;
}
