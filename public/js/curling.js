// Eisstockschießen auf der Bahn hinter der Schlittschuhfläche: 4 Stöcke gegen den Schneemann Eisbein, immer abwechselnd.
// Ein Wurf hat drei Schritte, jeder endet mit einem Tipp (E bzw. Knopf): 1. Startplatz quer verschieben (◀ ▶ bzw. A/D), 2. ein Zeiger pendelt
// über die Bahnbreite auf Höhe der Daube = Richtung stoppen, 3. der Kraftbalken pendelt = Kraft stoppen und werfen.
// Drei Stufen (Leicht, Mittel, Schwer): nur der Schneemann spielt genauer und taktischer, für dich bleibt alles gleich. Mittel wird mit einem
// Sieg auf Leicht freigeschaltet, Schwer mit einem Sieg auf Mittel. Wer am nächsten an der Daube liegt, gewinnt;
// Punkte = eigene Stöcke, die näher liegen als der beste Stock des Gegners. Gerechnet wird in Bahnkoordinaten (s ab Abwurflinie, q quer, links negativ).
// Die Welt reicht nur herein, was gebraucht wird; der gemeinsame Zufallsstrom `rng` der Welt wird hier nie benutzt (nur Math.random).
import * as THREE from 'three';
import { mergeStatic, softSnow, boxGeo } from './geom.js';
import { buildSnowman } from './characters.js';

const PER_TEAM = 4, STOCK_R = 0.19, DAUBE_R = 0.1, ICE_Y = 0.082;
const FRICTION = 1.8, DAUBE_FRICTION = 3.2;                 // Bremsverzögerung (m/s²)
const D_MIN = 5, D_SPAN = 15, CHARGE_T = 1.7;               // Wurfweite = D_MIN + Kraft * D_SPAN (halbe Kraft = 12,5 m = Daube); Sekunden von 0 auf volle Kraft (danach geht es wieder zurück)
const DIR_T = 1.25, MOVE_V = 1.3;                           // Sekunden für einen Weg des Richtungszeigers über die Bahnbreite; Startplatz verschieben (m/s)
// Stufen: Streuung des Schneemanns in Weite (m) und Richtung (rad), knock = Anteil Würfe, mit denen er deinen führenden Stock wegschießt
// (wenn der näher als knockRange an der Daube liegt), guard = Anteil Würfe, mit denen er führend einen Stock als Wächter vor die Daube legt
const LEVELS = [
  { key: 'easy', label: 'Leicht', name: 'Lehrling Eisbein', icon: '😊', dErr: 1.8, aErr: 0.05, knock: 0, knockRange: 0, guard: 0 },
  { key: 'mid', label: 'Mittel', name: 'Herr Eisbein', icon: '🎩', dErr: 0.95, aErr: 0.028, knock: 0.35, knockRange: 0.8, guard: 0 },
  { key: 'hard', label: 'Schwer', name: 'Meister Eisbein', icon: '🏆', dErr: 0.3, aErr: 0.009, knock: 0.85, knockRange: 2, guard: 0.5 },
];
const speedFor = (d) => Math.sqrt(2 * FRICTION * Math.max(0, d));
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
const fmt = (d) => d.toFixed(2).replace('.', ',') + ' m';
const tri = (x) => { const c = x % 2; return c > 1 ? 2 - c : c; };   // 0 → 1 → 0 → …

// Gespeichert: { games, wins, best, won: { easy, mid, hard } (Siege je Stufe), lv (zuletzt gewählte Stufe) }.
// Ältere Spielstände kennen keine Stufen: wer dort schon gewonnen hat, hat Leicht geschafft (damit ist Mittel frei).
function readRecord() {
  try {
    const r = JSON.parse(localStorage.getItem('curling') || 'null');
    if (r) { const w = r.won || { easy: r.wins ? 1 : 0 }; return { games: r.games | 0, wins: r.wins | 0, best: r.best | 0, won: { easy: w.easy | 0, mid: w.mid | 0, hard: w.hard | 0 }, lv: Math.max(0, Math.min(2, r.lv | 0)) }; }
  } catch { /* egal */ }
  return { games: 0, wins: 0, best: 0, won: { easy: 0, mid: 0, hard: 0 }, lv: 0 };
}
const unlockedLevels = (r) => [true, r.won.easy > 0, r.won.mid > 0];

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
    mergeStatic(rack, true);
    for (const [x, c] of [[-0.45, 0xd43a3f], [0, 0x2f6fd0], [0.45, 0x2f9e66]]) { const s = buildStock(c); s.position.set(x, 0.46, 0.02); rack.add(s); }
    blockers.push({ x: rack.position.x, z: rack.position.z, r: 0.85 });
  }
  const man = buildSnowman(); scene.add(man);
  const manFig = { g: man, name: LEVELS[1].name, snowman: true, hop: 0, wave: 0, idle: 0 };
  const home = { x: st.x + out.x * 0.5 + ax * 1.7, z: st.z + out.z * 0.5 + az * 1.7 };
  const manBlk = { x: home.x, z: home.z, r: 0.5 }; blockers.push(manBlk);
  const manHome = () => { man.position.set(home.x, 0, home.z); man.rotation.set(0, Math.atan2(-out.x, -out.z), 0); manBlk.r = 0.5; };
  manHome();

  // ---- Spielzustand ----
  // phase: off | choose (Stufe wählen) | aim (du bist dran, step: place → dir → power) | cpu | roll | look | done
  const C = { on: false, phase: 'off', step: 'place', n: 0, t: 0, aim: 0, setYaw: 0, power: 0, charge: 0, q0: 0, dirX: -1, dirOsc: 0, move: 0, tap: false, stepT: 0,
    lv: LEVELS[0], pick: 0, cur: null, saved: null, result: null, rollT: 0, snd: 0, speed: 1, plan: null, clacks: 0, last: null };
  const cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const Q_MAX = Math.max(0, W - STOCK_R - 0.15);   // so weit darf der Startplatz zur Seite
  const startThing = { label: '🥌 Eisstockschießen', action: () => start() };
  things.push({ x: st.x, z: st.z, w: 1.4, r: 2.8, ...startThing }, { x: geo.throw.x, z: geo.throw.z, see: geo.house, w: 2.5, r: 1.8, ...startThing });
  // Jeder Druck auf E bzw. den Knopf ruft die Aktion des angezeigten Knopfs genau einmal auf: das ist der „Tipp“, den tick() abholt
  const tapped = () => { C.tap = true; };
  const stepThing = { place: { label: '🥌 Hier abwerfen', action: tapped }, dir: { label: '🎯 Richtung stoppen', action: tapped }, power: { label: '💪 Kraft stoppen', action: tapped } };
  const chooseThing = { label: '🥌 Los geht’s', action: tapped };
  const againThing = { label: '🥌 Nochmal spielen', action: () => { if (C.phase === 'done' && C.t > 0.6) openChoice(C.result?.unlockedIdx ?? null); } };

  const $ = (id) => document.getElementById(id);
  const hud = $('curl-hud'), bar = $('curl-power'), fill = bar?.querySelector('i'), status = $('curl-status'), dots = [$('curl-you'), $('curl-cpu')];
  const dirBar = $('curl-dir'), needle = dirBar?.querySelector('i'), moveBox = $('curl-move'), levelBox = $('curl-levels'), cpuName = $('curl-cpu-name');
  $('curl-exit')?.addEventListener('click', () => stop());
  // Startplatz-Knöpfe: gedrückt halten = weiter schieben
  for (const [id, d] of [['curl-left', -1], ['curl-right', 1]]) {
    const el = $(id); if (!el) continue;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); C.move = d; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => { if (C.move === d) C.move = 0; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const levelBtns = LEVELS.map((L, i) => {
    if (!levelBox) return null;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.lv = L.key;
    b.addEventListener('click', () => { if (C.phase === 'choose' && !b.disabled) pickLevel(i); });
    levelBox.appendChild(b); return b;
  });
  function paintLevels() {
    const ok = unlockedLevels(readRecord());
    levelBtns.forEach((b, i) => {
      if (!b) return; const L = LEVELS[i];
      b.disabled = !ok[i]; b.classList.toggle('sel', i === C.pick);
      b.innerHTML = (ok[i] ? L.icon : '🔒') + ' <b>' + L.label + '</b><small>' + (ok[i] ? L.name : i === 1 ? 'erst Leicht gewinnen' : 'erst Mittel gewinnen') + '</small><kbd class="key-hint">' + (i + 1) + '</kbd>';
    });
  }
  let shownStatus = '', shownDots = '';
  function paintHud(text) {
    if (!status) return;
    if (text !== undefined && text !== shownStatus) status.textContent = shownStatus = text;
    const left = [0, 1].map((t) => PER_TEAM - bodies.filter((b) => b.team === t && b.active && !held(b)).length), key = left.join() + C.lv.key;
    if (key !== shownDots) { shownDots = key; left.forEach((n, t) => { if (dots[t]) { dots[t].textContent = '●'.repeat(n) + '○'.repeat(PER_TEAM - n); dots[t].parentElement.setAttribute('aria-label', (t ? C.lv.name : 'Du') + ': noch ' + n + ' Stöcke'); } }); }
  }

  const held = (b) => b === C.cur && (C.phase === 'aim' || C.phase === 'cpu');   // liegt noch in der Hand
  const dist = (b) => Math.hypot(b.s - daube.s, b.q - daube.q);
  function score() {   // { winner: 0 | 1 | null, points, best }
    const inPlay = bodies.filter((b) => b.active && !b.out && !held(b)).sort((a, b) => dist(a) - dist(b));
    if (!inPlay.length) return { winner: null, points: 0, best: null };
    const winner = inPlay[0].team, other = inPlay.find((b) => b.team !== winner), lim = other ? dist(other) : Infinity;
    return { winner, points: inPlay.filter((b) => b.team === winner && dist(b) < lim).length, best: dist(inPlay[0]), stock: inPlay[0] };
  }
  const standing = () => { const s = score(); return s.winner === null ? 'Noch liegt kein Stock.' : (s.winner ? C.lv.name + ' liegt vorn' : 'Du liegst vorn') + ' · ' + fmt(s.best); };

  function place(b, s, q) { b.s = s; b.q = q; b.vs = b.vq = 0; b.active = true; b.out = false; b.m.visible = true; b.m.rotation.set(0, 0, 0); sync(b); }
  function sync(b) { const p = wx(b.s, b.q); b.m.position.set(p.x, ICE_Y, p.z); }

  function newRound() {
    for (const b of bodies) { b.active = b.out = false; b.m.visible = false; b.vs = b.vq = 0; }
    place(daube, HOUSE, 0); C.n = 0; C.result = null; C.aim = 0; C.q0 = 0; lead.visible = false; turn();
  }
  // Stufe wählen: solange Leicht nicht gewonnen ist, gibt es nichts zu wählen und es geht gleich los
  function openChoice(prefer) {
    const r = readRecord(), ok = unlockedLevels(r);
    if (!ok[1]) { pickLevel(0); return; }
    for (const b of bodies) { b.active = b.out = false; b.m.visible = false; b.vs = b.vq = 0; }
    daube.m.visible = false; lead.visible = false; aimG.visible = false;
    C.pick = prefer ?? (ok[r.lv] ? r.lv : 0); C.phase = 'choose'; C.t = C.stepT = 0; C.tap = false; C.result = null;
    paintLevels(); setPrompt(chooseThing); paintHud('Gegen wen willst du spielen?');
  }
  function pickLevel(i) {
    C.lv = LEVELS[i]; C.pick = i; manFig.name = C.lv.name; if (cpuName) cpuName.textContent = 'Eisbein · ' + C.lv.label;
    const r = readRecord(); if (r.lv !== i) { r.lv = i; try { localStorage.setItem('curling', JSON.stringify(r)); } catch { /* egal */ } }
    shownDots = ''; newRound();
  }
  function turn() {   // nächster Wurf: gerade Nummern der Spieler, ungerade der Schneemann
    const team = C.n % 2, b = bodies[team * PER_TEAM + (C.n >> 1)];
    C.cur = b; C.t = 0; C.power = C.charge = 0; C.dirOsc = 0; C.dirX = -1; C.aim = 0; C.step = 'place'; C.stepT = 0; C.tap = false; C.phase = team ? 'cpu' : 'aim'; place(b, 0, team ? 0 : C.q0);
    if (team === 0) { setPrompt(stepThing.place); paintHud('Wurf ' + (b.i + 1) + ' von ' + PER_TEAM + ': Startplatz wählen (◀ ▶), dann abwerfen'); }
    else { C.plan = cpuPlan(); place(b, 0, C.plan.q); setPrompt(null); paintHud(C.lv.name + ' ist dran …'); }
  }
  // Der Schneemann sucht sich einen Startplatz und zielt auf die Daube; je nach Stufe schießt er deinen führenden Stock weg oder legt einen
  // Wächter vor die Daube, mit zufälligem Fehler in Richtung und Kraft (je schwerer, desto kleiner). Leicht stellt sich irgendwo hin,
  // Mittel und Schwer wählen einen Startplatz, von dem aus der Weg zum Ziel frei ist (zum Wegschießen: frei bis zu deinem Stock).
  const segDist = (ps, pq, q0, ts, tq) => { const ds = ts, dq = tq - q0, L2 = ds * ds + dq * dq || 1, u = Math.max(0, Math.min(1, (ps * ds + (pq - q0) * dq) / L2)); return Math.hypot(ps - u * ds, pq - q0 - u * dq); };
  function clearFrom(q0, ts, tq, skip) {
    for (const o of [...bodies, daube]) {
      if (o === skip || o === C.cur || (o !== daube && (!o.active || o.out))) continue;
      if (o.s > 0.5 && o.s < ts + 0.3 && segDist(o.s, o.q, q0, ts, tq) < o.r + STOCK_R + 0.05) return false;
    }
    return true;
  }
  function cpuPlan() {
    const L = C.lv, s = score(), rnd = (a) => (Math.random() * 2 - 1) * a;
    let target = daube, extra = 0, guard = false;
    if (L.knock && s.winner === 0 && s.best < L.knockRange && Math.random() < L.knock) { target = s.stock; extra = 2.2; }
    else if (L.guard && s.winner === 1 && s.best < 0.7 && Math.random() < L.guard) guard = true;
    let q0;
    if (L.key === 'easy') q0 = rnd(Q_MAX * 0.8);
    else {
      const cand = []; for (let i = 0; i <= 8; i++) cand.push(-Q_MAX + (2 * Q_MAX * i) / 8);
      const free = cand.filter((q) => clearFrom(q, target.s, target.q, target === daube ? daube : target));
      q0 = (free.length ? free : cand)[Math.floor(Math.random() * (free.length || cand.length))] + rnd(0.08);
      q0 = Math.max(-Q_MAX, Math.min(Q_MAX, q0));
    }
    let ts = target.s, tq = target.q;
    if (guard) { const k = (daube.s - 2.2) / daube.s; ts = daube.s * k; tq = q0 + (daube.q - q0) * k; }   // auf der Linie vom Startplatz zur Daube, 2,2 m davor
    return { q: q0, d: Math.max(6, Math.hypot(ts, tq - q0) + extra + gauss() * L.dErr), a: Math.atan2(tq - q0, ts) + gauss() * L.aErr };
  }
  function release(vs, vq, q = 0) {
    const b = C.cur; b.s = 0; b.q = q; b.vs = vs; b.vq = vq; b.spin = (Math.random() - 0.5) * 5; sync(b);
    C.phase = 'roll'; C.t = 0; C.rollT = 0; C.last = b; aimG.visible = false; lead.visible = false; setPrompt(null); audio?.curlThrow?.();
    puff(new THREE.Vector3(b.m.position.x, 0.15, b.m.position.z), 4);
  }
  function throwPlayer() { const v = speedFor(D_MIN + C.power * D_SPAN); release(v * Math.cos(C.aim), -v * Math.sin(C.aim), C.q0); paintHud('Wurf mit ' + Math.round(C.power * 100) + ' % Kraft'); }
  // Richtung aus dem Zeiger: er zeigt auf einen Punkt quer zur Bahn auf Höhe der Daube (Mitte = Daube); C.aim > 0 = nach links
  const aimFromDir = () => -Math.atan2(C.dirX * W - C.q0, HOUSE);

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
    const s = score(), r = readRecord(), before = unlockedLevels(r); r.games++;
    if (s.winner === 0) { r.wins++; r.best = Math.max(r.best, s.points); r.won[C.lv.key]++; }
    try { localStorage.setItem('curling', JSON.stringify(r)); } catch { /* egal */ }
    const now = unlockedLevels(r), unlockedIdx = now.findIndex((ok, i) => ok && !before[i]);
    C.result = { winner: s.winner === null ? null : s.winner ? 'cpu' : 'you', points: s.points, best: s.best, record: r, level: C.lv.key, levelLabel: C.lv.label, name: C.lv.name,
      unlocked: unlockedIdx >= 0 ? LEVELS[unlockedIdx].label : null, unlockedIdx: unlockedIdx >= 0 ? unlockedIdx : null };
    C.phase = 'done'; C.t = 0; setPrompt(againThing);
    paintHud(s.winner === null ? 'Kein Stock im Spiel – unentschieden.' : (s.winner ? C.lv.name + ' gewinnt: ' : '🏆 Du gewinnst: ') + s.points + (s.points === 1 ? ' Punkt' : ' Punkte') + (C.result.unlocked ? ' · 🔓 ' + C.result.unlocked + ' freigeschaltet!' : ''));
    say(manFig, s.winner === 1 ? 'Ha! Gelernt ist gelernt. Noch eine Runde?' : s.winner === 0 ? 'Donnerwetter, sauber geschossen! ⛄' : 'Alle hinten raus … das zählt nicht!');
    onThing?.('curling-end', C.result);
  }

  // ---- Kamera: Abwurfblick, dem rollenden Stock folgen, Blick auf die Zielkreise ----
  const camGoal = () => {
    const tall = camera.aspect < 1;
    if (C.phase === 'aim' || C.phase === 'cpu' || C.phase === 'choose') return { s: -2.7, q: C.phase === 'aim' ? C.q0 * 0.7 : 0, y: 2.35, yaw: YAW0 + (C.phase === 'aim' ? C.aim : 0), pitch: tall ? -0.44 : -0.4 };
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
    const mine = C.phase === 'cpu' || (C.phase === 'roll' && C.last.team === 1 && C.t < 0.8), s = C.phase === 'done' ? HOUSE + 1.3 : mine ? -0.35 : 1.0, pq = C.plan?.q ?? 0, q = mine ? pq + (pq >= 0 ? -0.55 : 0.55) : -(W + 0.55), p = wx(s, q), k = 1 - Math.exp(-dt * 5);
    const dx = p.x - man.position.x, dz = p.z - man.position.z, far = Math.hypot(dx, dz);
    man.position.x += dx * k; man.position.z += dz * k; man.position.y = ICE_Y + (far > 0.1 ? Math.abs(Math.sin(C.rollT * 14 + C.t * 14)) * 0.07 : 0);
    const to = C.phase === 'done' ? wx(HOUSE - 2.5, 0) : mine ? wx(HOUSE, 0) : wx(2.5, 0), want = Math.atan2(to.x - man.position.x, to.z - man.position.z);
    man.rotation.y += Math.atan2(Math.sin(want - man.rotation.y), Math.cos(want - man.rotation.y)) * k;
    const swing = C.phase === 'cpu' ? Math.max(0, Math.min(1, (C.t - 0.7) / 0.6)) : 0; man.rotation.x = swing * 0.28;   // beim Abwurf verbeugt er sich
    const P = man.userData.parts; if (P?.armR) { const cheer = C.phase === 'done' && C.result?.winner === 'cpu'; P.armR.rotation.x = cheer ? 0.45 : 0; P.armR.rotation.z = cheer ? -0.5 + Math.sin(C.t * 10) * 0.35 : -1.0; P.armL.rotation.z = 1.0; }
  }

  function tick(dt, keys, hold, lookX) {
    C.t += dt;
    player.yaw = C.setYaw = YAW0 + C.aim; player.pitch = -0.2;
    C.stepT += dt; const tap = C.tap && C.stepT > 0.3; C.tap = false;   // ganz kurz nach einem Wechsel zählt ein Tipp nicht (versehentlich doppelt gedrückt)
    if (C.phase === 'choose') {
      const ok = unlockedLevels(readRecord()), take = (k) => { for (const c of k) if (keys.has(c)) { keys.delete(c); return true; } return false; };
      const stepPick = (d) => { for (let i = C.pick + d; i >= 0 && i < LEVELS.length; i += d) if (ok[i]) { C.pick = i; paintLevels(); return; } };
      if (take(['ArrowLeft', 'KeyA'])) stepPick(-1); if (take(['ArrowRight', 'KeyD'])) stepPick(1);
      if (tap) { pickLevel(C.pick); return; }
    } else if (C.phase === 'aim') {
      if (C.step === 'place') {
        const mv = Math.max(-1, Math.min(1, (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0) + C.move));
        C.q0 = Math.max(-Q_MAX, Math.min(Q_MAX, C.q0 + mv * MOVE_V * dt));
        C.aim = -Math.atan2(-C.q0, HOUSE);   // die Linie zeigt solange auf die Daube
        if (tap) { C.step = 'dir'; C.stepT = 0; C.dirOsc = 0; C.move = 0; setPrompt(stepThing.dir); paintHud('Richtung: tippen, wenn der Zeiger passt (Mitte = Daube)'); }
      } else if (C.step === 'dir') {
        C.dirOsc += dt / DIR_T; C.dirX = tri(C.dirOsc) * 2 - 1; C.aim = aimFromDir();
        if (tap) { C.step = 'power'; C.stepT = 0; C.charge = C.power = 0; setPrompt(stepThing.power); paintHud('Kraft: tippen, wenn der Balken passt (Mitte = Daube)'); }
      } else {
        C.charge += dt / CHARGE_T; C.power = tri(C.charge);
        if (tap) { throwPlayer(); return; }
      }
      const p = wx(0, C.q0); aimG.visible = true; aimG.position.set(p.x, ICE_Y + 0.012, p.z); aimG.rotation.y = Math.atan2(-Math.sin(YAW0 + C.aim), -Math.cos(YAW0 + C.aim));
      const back = wx(C.step === 'power' ? -C.power * 0.3 : 0, C.q0); C.cur.q = C.q0; C.cur.m.position.set(back.x, ICE_Y, back.z);   // Stock holt mit der Kraft aus
    } else if (C.phase === 'cpu') {
      if (C.t > 1.5) { const v = speedFor(C.plan.d); release(v * Math.cos(C.plan.a), v * Math.sin(C.plan.a), C.plan.q); }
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
    if (blocked) { C.tap = false; C.move = 0; poseCamera(0); }
    else {
      if (keys.has('Escape')) { keys.delete('Escape'); stop(); return; }
      for (let i = 0; i < C.speed && C.on; i++) tick(dt, keys, hold, lookX);
      if (!C.on) return;
      poseCamera(dt * C.speed); paintHud();
    }
    const mine = C.phase === 'aim' && !blocked;
    if (bar) { bar.hidden = !(mine && C.step === 'power'); if (!bar.hidden) fill.style.width = Math.round(C.power * 100) + '%'; }
    if (dirBar) { dirBar.hidden = !(mine && C.step === 'dir'); if (!dirBar.hidden) needle.style.left = ((C.dirX + 1) * 50).toFixed(1) + '%'; }
    if (moveBox) moveBox.hidden = !(mine && C.step === 'place');
    if (levelBox) levelBox.hidden = C.phase !== 'choose' || blocked;
  }
  const hideControls = () => { for (const el of [bar, dirBar, moveBox, levelBox]) if (el) el.hidden = true; C.move = 0; };

  function start() {
    if (C.on || locked || !canStart()) return;
    C.saved = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
    cam.x = camera.position.x; cam.y = camera.position.y; cam.z = camera.position.z; cam.yaw = camera.rotation.y; cam.pitch = camera.rotation.x;
    onStart(); C.on = true; api.on = true; ice.specular.copy(matte);
    const p = geo.throw; player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0; player.yaw = C.setYaw = YAW0;
    manBlk.r = 0; document.body.classList.add('curling'); if (hud) hud.hidden = false; shownDots = shownStatus = '';
    const r = readRecord(); onThing?.('curling-start', { ...r, choose: unlockedLevels(r)[1] }); openChoice(null); audio?.pop?.();
  }
  function stop(quiet = false) {
    if (!C.on) return;
    const done = C.phase === 'done'; C.on = false; api.on = false; ice.specular.copy(gloss); C.phase = 'off';
    for (const b of bodies) { b.active = b.out = false; b.m.visible = false; b.vs = b.vq = 0; }
    daube.vs = daube.vq = 0; daube.m.visible = false; aimG.visible = false; lead.visible = false; manHome();
    document.body.classList.remove('curling'); if (hud) hud.hidden = true; hideControls();
    const s = C.saved; player.x = s.x; player.z = s.z; player.yaw = s.yaw; player.pitch = s.pitch; player.vx = player.vz = 0;
    setPrompt(null); if (!quiet && !done) onThing?.('curling-quit');
  }

  // Freischaltung: gesperrt = Gestell mit Stöcken und Herr Eisbein sind weg (die Bahn bleibt), ein laufendes Spiel endet still
  let locked = false;
  function setLocked(on) { locked = !!on; rack.visible = man.visible = !locked; if (locked) stop(true); }
  const api = {
    on: false, start, stop, update, setLocked, get tp() { const p = wx(-0.35, C.q0 - 0.42), me = C.phase === 'aim' || (C.phase === 'roll' && C.last?.team === 0); return { ...p, y: ICE_Y, me, yaw: YAW0 + Math.PI + (C.phase === 'aim' ? C.aim : 0), power: C.phase === 'aim' && C.step !== 'place' ? C.power : 0, roll: C.phase === 'roll', t: C.t }; }, get locked() { return locked; },
    rackPose: { x: rack.position.x, z: rack.position.z, out: { ...out } },   // Platz des Gestells (Hinweisschild), out = vom Eis weg
    cancelCharge: () => { C.tap = false; C.move = 0; },
    chooseLevel: (i) => { if (C.on && C.phase === 'choose' && unlockedLevels(readRecord())[i]) { pickLevel(i); return true; } return false; },   // Tasten 1–3
    // Hilfen für automatische Tests
    info: () => ({ on: C.on, phase: C.phase, step: C.step, q0: C.q0, dirX: C.dirX, level: C.lv.key, pick: C.pick, cpuQ: C.plan?.q ?? null, n: C.n, team: C.n % 2, power: C.power, aim: C.aim, result: C.result, clacks: C.clacks, record: readRecord(),
      daube: { s: daube.s, q: daube.q }, stocks: bodies.filter((b) => b.active).map((b) => ({ team: b.team, i: b.i, s: b.s, q: b.q, v: Math.hypot(b.vs, b.vq), out: b.out, visible: b.m.visible })), snowman: { x: man.position.x, z: man.position.z } }),
    throwNow: (power, aim = 0) => { if (!C.on || C.phase !== 'aim') return false; C.power = power; C.aim = aim; player.yaw = C.setYaw = YAW0 + aim; throwPlayer(); return true; },
    place: (team, i, s, q) => { if (C.on) place(bodies[team * PER_TEAM + i], s, q); },
    setSpeed: (k) => { C.speed = Math.max(1, Math.round(k)); },
  };
  return api;
}
