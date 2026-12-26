// Mitfliegen im Schlitten: Man sitzt neben dem Weihnachtsmann, es geht eine Runde über den Nordpol, hinein ins Nordlicht,
// tief über das eigene Dorf (dafür zieht der Schlitten kurz in die Dorfszene um) und zurück zur Landung neben dem Pfahl.
// Maus/Wischen = umschauen, über dem Dorf wirft E Päckchen ab, Esc landet sofort. Geführt wie die anderen Mitmach-Spiele von northpole.js.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const DUR = { go: 0.7, np: 22, dorf: 36, home: 15, land: 1.8, out: 0.6, in: 0.9 };
const DROP_COL = [0xd22d38, 0x2f6fb3, 0x2d8a5a, 0xe8b13a, 0xc2587a];

export function createFlight(env) {
  const { scene, OX, player, camera, audio, say, onThing, glow, village, sparkle, hearts, santaFig, SL, touch } = env;
  const S = { on: false, phase: null, t: 0, over: false, drops: 0, cool: 0, bell: 0, said: {}, yaw: 0 };
  const drops = [], bursts = [];
  let curves = null;
  const fadeEl = document.getElementById('np-fade'), fadeTxt = fadeEl?.querySelector('span');
  function fade(o, text = '') {
    if (!fadeEl) return; fadeEl.hidden = o <= 0; fadeEl.style.opacity = clamp(o, 0, 1);
    if (fadeTxt) { if (fadeTxt.textContent !== text) fadeTxt.textContent = text; fadeTxt.hidden = !(text && o > 0.6); }
  }
  const curve = (pts, off = 0) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x + off, y, z)), false, 'centripetal');
  function makeCurves() {
    const P = env.park_spot, C = village.cabin() || { x: -14, z: -40 };
    return {
      np: curve([[P.x, 0, P.z], [P.x + 12, 0.15, P.z], [P.x + 23, 3.5, P.z - 3], [47, 11, -24], [39, 18, -45], [16, 23, -56], [-12, 26, -52], [-32, 25, -36], [-33, 22, -14], [-17, 19, 3], [4, 17.5, 8], [25, 18, 5], [37, 22, -10], [30, 31, -36], [4, 44, -82], [-22, 62, -150]], OX),   // hinten um die Kuppel herum, dann quer über Baum und Platz
      // über dem Dorf: von Südosten herein, am großen Baum vorbei, eine Schleife ums Häuschen, noch einmal über den Platz und nach Westen davon
      dorf: curve([[78, 40, 62], [46, 27, 38], [22, 20, 27], [-4, 18, 26], [-23, 18, 9], [-22, 17, -13], [C.x - 13, 14.5, C.z + 9], [C.x - 9, 13.5, C.z - 8], [C.x + 8, 14, C.z - 10], [C.x + 18, 16, C.z + 4], [24, 18, -13], [24, 19, 11], [3, 20, 25], [-30, 27, 31], [-82, 44, 52]]),
      home: curve([[-120, 55, -52], [-74, 34, -22], [-42, 22, -6], [-18, 15.5, -6.5], [-5, 8, -6.2], [5, 2.6, -6], [12.5, 0.4, -6], [P.x, 0, P.z]], OX),
    };
  }

  const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _c = new THREE.Vector3();
  function setSleigh(c, u) {
    const g = env.sleigh(); c.getPointAt(clamp(u, 0, 1), _p); c.getTangentAt(clamp(u, 0.001, 0.999), _t);
    g.position.copy(_p); g.rotation.set(0, Math.atan2(_t.x, _t.z), 0); g.rotateX(-Math.asin(clamp(_t.y, -0.9, 0.9)) * 0.75); g.updateMatrixWorld(true);
  }
  function view(basePitch, dt) {
    const g = env.sleigh(), want = Math.atan2(-_t.x, -_t.z);
    S.yaw += angDiff(S.yaw, want) * Math.min(1, dt * 5);
    player.yaw = clamp(player.yaw, -2.4, 2.4); player.pitch = clamp(player.pitch, -0.85, 0.75);
    const tall = camera.aspect < 1;   // Beifahrerplatz rechts auf der Bank, vor der Lehne: freie Sicht nach vorn, der Sack liegt im Rücken
    _c.set(SL.seat.x - (tall ? 0.42 : 0.4), SL.seat.y + (tall ? 1.3 : 1.15), SL.seat.z - (tall ? 0.42 : 0.3)); g.localToWorld(_c);
    camera.position.copy(_c); camera.rotation.order = 'YXZ'; camera.rotation.set(basePitch + player.pitch + Math.asin(clamp(_t.y, -0.9, 0.9)) * 0.45, S.yaw + player.yaw, 0);
  }
  function once(key, line, hop) { if (S.said[key]) return; S.said[key] = true; say(santaFig(), line); if (hop) audio?.bells?.(1); }

  function start() {
    if (S.on) return;
    curves = makeCurves(); Object.assign(S, { on: true, phase: 'go', t: 0, over: false, drops: 0, cool: 0, bell: 0, said: {} });
    S.from = { yaw: player.yaw, pitch: player.pitch };
    try { env.prepare?.(); } catch { /* egal */ }
    audio?.magic?.(); onThing?.('fly-start');
  }
  function board() {
    env.seatSanta(0.5, 0.31); SL.state = 'ride'; SL.t = 0; player.yaw = 0; player.pitch = 0; document.body.classList.add('npfly');
    setSleigh(curves.np, 0); S.yaw = Math.atan2(-_t.x, -_t.z);
  }
  function toVillage() { S.over = true; village.scene.add(env.sleigh()); setSleigh(curves.dorf, 0); S.yaw = Math.atan2(-_t.x, -_t.z); }
  function toPole() { S.over = false; scene.add(env.sleigh()); clearDrops(); setSleigh(curves.home, 0); S.yaw = Math.atan2(-_t.x, -_t.z); }
  function restore() {
    if (S.over) { S.over = false; scene.add(env.sleigh()); }
    clearDrops(); document.body.classList.remove('npfly'); env.park();
    player.x = OX + env.park_spot.x - 0.5; player.z = env.park_spot.z + 3.4; player.yaw = 0; player.pitch = -0.08; player.vx = player.vz = 0;
  }
  function stop(quiet = false) {
    if (!S.on) return; const seated = S.phase !== 'go' && S.phase !== 'in';
    S.on = false; fade(0);
    if (seated) restore(); else if (S.phase === 'go') { player.yaw = S.from.yaw; player.pitch = S.from.pitch; }
    if (!quiet && S.phase !== 'in') onThing?.('fly-quit');
    S.phase = null;
  }

  // ---------- Päckchen über dem Dorf abwerfen ----------
  function drop() {
    if (!S.on || S.phase !== 'dorf' || S.cool > 0) return;
    S.cool = 0.7; S.drops++;
    const col = DROP_COL[S.drops % DROP_COL.length];
    const m = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), new THREE.MeshLambertMaterial({ color: col, emissive: new THREE.Color(col).multiplyScalar(0.35) })); m.add(box);
    for (const [w, d] of [[0.57, 0.1], [0.1, 0.57]]) m.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.47, d), new THREE.MeshBasicMaterial({ color: 0xffe08a })));
    const gl = glow(0xffe9a0, 0.8, 2.4); m.add(gl);
    env.sleigh().localToWorld(m.position.set(1.0, 0.7, -1.4)); village.scene.add(m);
    drops.push({ m, v: _t.clone().multiplyScalar(4.5).add(new THREE.Vector3(0, -0.5, 0)), t: 0 });
    audio?.whoosh?.();
  }
  function tickDrops(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.t += dt; d.v.y = Math.max(-6.5, d.v.y - 6 * dt); d.v.x *= 1 - dt * 0.7; d.v.z *= 1 - dt * 0.7;
      d.m.position.addScaledVector(d.v, dt); d.m.rotation.y += dt * 3; d.m.rotation.z = Math.sin(d.t * 5) * 0.25;
      if (d.m.position.y <= village.ground(d.m.position.x, d.m.position.z) + 0.4) {
        for (let k = 0; k < 14; k++) { const s = glow([0xffe9a0, 0xff9ac0, 0x9fe8ff][k % 3], 1, 0.8); s.position.copy(d.m.position); village.scene.add(s); bursts.push({ s, v: new THREE.Vector3((Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 5), life: 1.4 }); }
        hearts?.(d.m.position.clone().setY(d.m.position.y + 1), 4); audio?.magic?.();
        village.scene.remove(d.m); drops.splice(i, 1);
      }
    }
    for (let i = bursts.length - 1; i >= 0; i--) { const b = bursts[i]; b.life -= dt; b.v.y -= 5 * dt; b.s.position.addScaledVector(b.v, dt); b.s.material.opacity = Math.max(0, Math.min(1, b.life)); if (b.life <= 0) { village.scene.remove(b.s); b.s.material.dispose(); bursts.splice(i, 1); } }
  }
  function clearDrops() { for (const d of drops) village.scene.remove(d.m); for (const b of bursts) { village.scene.remove(b.s); b.s.material.dispose(); } drops.length = bursts.length = 0; }

  // ---------- jedes Bild ----------
  function next(phase) { S.phase = phase; S.t = 0; }
  function update(dt, kf, ks, joy, blocked) {
    if (!S.on) return;
    if (blocked) { if (S.phase !== 'go' && S.phase !== 'in') view(S.over ? -0.36 : -0.2, 0); return; }
    S.t += dt; S.cool = Math.max(0, S.cool - dt); const t = S.t, p = S.phase, k = clamp(t / DUR[p], 0, 1);
    if (p === 'go') { fade(k, '🛷 Aufsteigen, festhalten …'); if (k >= 1) { board(); next('np'); } return; }
    if (p === 'in') { fade(1 - k); if (k >= 1) { const n = S.drops; S.on = false; S.phase = null; fade(0); onThing?.('fly-end', { drops: n }); } return; }
    S.bell -= dt; if (S.bell <= 0 && p !== 'land' && p !== 'out') { S.bell = 1.1 + Math.random() * 0.8; audio?.bells?.(0.45); }
    for (const [i, s] of env.trail().entries()) s.material.opacity = p === 'land' || p === 'out' ? 0 : s.userData.o * (p === 'np' ? Math.min(1, t * 0.35) : p === 'home' ? 1 - Math.max(0, k - 0.7) / 0.3 : 1) * (0.85 + Math.sin(t * 9 + i) * 0.15);
    if (p === 'np') {
      setSleigh(curves.np, 0.45 * k * k + 0.55 * k * k * k * (2 - k)); view(-0.2, dt);
      if (t > 1) once('up', 'Halt dich gut fest! Ho ho ho – und hopp! 🛷', true);
      if (t > 12) once('np', 'Da unten: die Werkstatt, der Baum … und alle winken!');
      fade(t < 1 ? 1 - t : (t - (DUR.np - 1.6)) / 1.5, t > 5 ? '🌌 Hinein ins Nordlicht …' : '');
      if (k >= 1) { toVillage(); next('dorf'); audio?.magic?.(); }
    } else if (p === 'dorf') {
      setSleigh(curves.dorf, k); view(-0.36, dt); tickDrops(dt);
      if (t > 3) once('dorf', 'Schau mal: euer Dorf! ' + (touch ? 'Mit dem Knopf' : 'Mit E') + ' wirfst du Päckchen ab. 🎁', true);
      if (t > 16) once('home', 'Und da leuchtet euer Häuschen. Schöner geht es kaum. ❤️');
      if (t > 28) once('bye', 'Winken nicht vergessen – wir müssen zurück!');
      fade(t < 1.4 ? 1 - t / 1.4 : (t - (DUR.dorf - 1.6)) / 1.5, t > DUR.dorf - 1.6 ? '✨ Zurück durchs Nordlicht …' : t < 1.4 ? '🌌 Hinein ins Nordlicht …' : '');
      if (k >= 1) { toPole(); next('home'); }
    } else if (p === 'home') {
      setSleigh(curves.home, 1 - Math.pow(1 - k, 1.9)); view(-0.17, dt);
      fade(1 - t / 1.4, t < 1.4 ? '✨ Zurück durchs Nordlicht …' : '');
      if (k >= 1) { next('land'); audio?.step?.(1); }
    } else if (p === 'land') {
      setSleigh(curves.home, 1); view(-0.17, dt); once('land', 'Butterweich gelandet! Ho ho ho – das machen wir wieder.', true);
      if (k >= 1) next('out');
    } else if (p === 'out') { view(-0.17, dt); fade(k); if (k >= 1) { restore(); next('in'); } }
  }

  return {
    start, stop, update,
    get on() { return S.on; }, get tp() { return { kind: 'flight', yaw: S.yaw + Math.PI }; }, get over() { return S.on && S.over; },
    get prompt() { return S.on && S.phase === 'dorf' && S.t > 1.2 && S.t < DUR.dorf - 2.5 ? S.act ||= { label: '🎁 Päckchen abwerfen', action: drop } : null; },
    hud: () => '🛷 Rundflug mit dem Weihnachtsmann' + (S.phase === 'dorf' ? ' · Päckchen: ' + S.drops : '') + (touch ? ' · wischen = umschauen' : ' · Maus = umschauen · Esc = landen'),
    key: (code) => { if (code === 'KeyE' || code === 'Space' || code === 'KeyF') { drop(); return true; } return false; },
    skip: (sec) => { if (S.on) S.t += sec; },
    info: () => { const g = env.sleigh(); return { on: S.on, phase: S.phase, t: S.t, over: S.over, drops: S.drops, falling: drops.length, at: g ? { x: g.position.x - (S.over ? 0 : OX), y: g.position.y, z: g.position.z } : null }; },
  };
}
