// Husky-Schlitten selbst lenken: Am Gespann übergibt der Schlittenwichtel die Leinen, dann geht es auf eine Runde durch Fähnchentore
// draußen vor der Siedlung am Nordpol: an den Eislichtern entlang nach Westen, um den zugefrorenen Teich und zurück – durchs Dorf und über die Wege führt nichts. Lenken A/D bzw. Joystick, W = „Mush!“ (schneller), S = bremsen. Wer will, fährt danach einfach weiter.
// Lokale Koordinaten wie in northpole.js (x + OX in der Welt). Die Hunde, den Schlitten und den Wichtel stellt arctic.js (rig).
import * as THREE from 'three';
import { createGhost, delta } from './wettkampf.js';

// Husky-Station am Westrand der Siedlung: dort wartet das Gespann, dort beginnt und endet jede Fahrt
export const DEPOT = { x: -43, z: 23 };
// Runde des Wichtels über das Feld vor der Station (geschlossen, beginnt an der Station)
export const LOOP = [[-43, 23], [-45.5, 14], [-54, 8.5], [-64, 12], [-69, 21], [-64, 30], [-54, 33], [-45.5, 30.5]];
// Tore der Reihe nach [x, z]; Start an der Station, Ziel kurz davor
export const GATES = [[-47.5, 11], [-53, -4], [-64, -15], [-78, -14], [-92, -5], [-108, -8], [-123, -4], [-134, 7], [-137, 21], [-131, 33.5], [-117, 40.5], [-102, 41], [-88, 33.5], [-74, 40.5], [-61, 37], [-50, 34]];
export const START = { x: DEPOT.x - 0.5, z: DEPOT.z };
/** Abstand zu den Schlittenspuren (npland.js lässt dort keine Tannen stehen) */
export function nearSled(x, z) {
  let d = Infinity; const lines = [[...LOOP, LOOP[0]], [[START.x, START.z], ...GATES, [START.x, START.z]]];
  for (const l of lines) for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], [c, e] = l[i], u = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2))); d = Math.min(d, Math.hypot(a + (c - a) * u - x, b + (e - b) * u - z)); }
  return d;
}
const GATE_R = 3.2, MID = 0.7;
export const fmtTime = (s) => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createHuskyRun(env) {
  const { scene, OX, player, camera, audio, say, onThing, glow, rig, collide, touch } = env;
  const S = { on: false, x: 0, z: 0, h: 0, v: 0, i: 0, t: 0, count: 0, done: 0, off: 0, lastYaw: 0, steer: 0, snd: 0, gates: [], record: false, bumps: 0, zoom: 0, note: '', noteT: 0 };
  const ghost = createGhost(scene, camera);
  const rd = () => { try { return JSON.parse(localStorage.getItem('huskyrun') || 'null') || {}; } catch { return {}; } };
  const wr = (o) => { try { localStorage.setItem('huskyrun', JSON.stringify(o)); } catch { /* egal */ } };

  // ---------- Fähnchentore (nur während der Fahrt sichtbar) ----------
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  {
    const pole = new THREE.MeshLambertMaterial({ color: 0x6a4527 }), flagG = new THREE.PlaneGeometry(0.62, 0.36).translate(0.31, 0, 0);
    GATES.forEach(([x, z], i) => {
      const prev = i ? GATES[i - 1] : [START.x, START.z], next = GATES[i + 1] || [START.x, START.z];
      const a = Math.atan2(next[0] - prev[0], next[1] - prev[1]);   // Fahrtrichtung am Tor
      const g = new THREE.Group(); g.position.set(OX + x, 0, z); g.rotation.y = a; root.add(g);
      const flags = [];
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.9, 8), pole); p.position.set(s * 2.1, 0.95, 0); g.add(p);
        const f = new THREE.Mesh(flagG, new THREE.MeshBasicMaterial({ color: 0x9aa6c8, side: THREE.DoubleSide })); f.position.set(s * 2.1, 1.7, 0); f.rotation.y = s > 0 ? Math.PI : 0; g.add(f); flags.push(f);
        const gl = glow(0xffd27a, 0, 1.5); gl.position.set(s * 2.1, 1.95, 0); g.add(gl); flags.push(gl);
      }
      S.gates.push({ x, z, g, flags });
    });
  }
  const beacon = glow(0xffe9a0, 0.75, 2.2); root.add(beacon);
  function paintGates() {
    S.gates.forEach((G, i) => {
      const state = i < S.i ? 'done' : i === S.i ? 'next' : 'later';
      G.flags[0].material.color.set(state === 'next' ? 0xffc83d : state === 'done' ? 0x3fae75 : 0x9aa6c8); G.flags[2].material.color.copy(G.flags[0].material.color);
      G.flags[1].material.opacity = G.flags[3].material.opacity = state === 'next' ? 0.9 : 0;
    });
  }

  // ---------- Start, Ende ----------
  function start() {
    if (S.on) return;
    rig.manual(true);
    Object.assign(S, { on: true, x: START.x, z: START.z, h: Math.atan2(GATES[0][0] - START.x, GATES[0][1] - START.z), v: 0, i: 0, t: 0, count: 3, done: 0, off: 0, steer: 0, record: false, bumps: 0, zoom: 0, note: '', noteT: 0 }); ghost.begin('husky');
    player.yaw = S.lastYaw = S.h + Math.PI; player.pitch = -0.2; player.vx = player.vz = 0;
    root.visible = true; paintGates(); audio?.raceBeep?.(false);
    rig.say('Die Leinen gehören dir! Fahr durch alle Fähnchentore. „Mush!“ ruft man, wenn es schneller gehen soll.');
    rig.place(S.x, S.z, S.h, 0);
    view(0);
    onThing?.('husky-start', { best: rd().best || 0 });
  }
  function stop(quiet = false) {
    if (!S.on) return;
    S.on = false; root.visible = false; ghost.drop(); rig.manual(false);
    player.x = OX + DEPOT.x + 2.6; player.z = DEPOT.z; player.yaw = Math.PI / 2; player.pitch = -0.08; player.vx = player.vz = 0;
    camera.rotation.z = 0;
    if (!quiet) onThing?.('husky-quit', { done: S.done });
  }
  function finish() {
    const o = rd(), time = S.t; ghost.end(time); S.done = time; S.record = !o.best || time < o.best;
    wr({ best: S.record ? time : o.best, runs: (o.runs | 0) + 1 });
    audio?.fanfare?.(true); rig.bark();
    onThing?.('husky-end', { time, best: S.record ? time : o.best, record: S.record });
  }

  function view() {
    // Fahrer steht hinten auf den Kufen; Umschauen (Maus/Wischen) bleibt als Versatz zur Fahrtrichtung erhalten
    const base = S.h + Math.PI; player.yaw = base + S.off; S.lastYaw = player.yaw;
    player.x = OX + S.x - Math.sin(S.h) * 1.55; player.z = S.z - Math.cos(S.h) * 1.55;
    player.y = 2.0 + (S.v > 1 ? Math.sin(S.t * 11) * 0.025 * Math.min(1, S.v / 5) : 0);
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
  }

  const _q = { x: 0, z: 0 };
  function update(dt, kf, ks, joy, blocked) {
    // Blickversatz aus Maus/Wischen übernehmen, danach sanft zurück nach vorn
    const turned = angDiff(S.lastYaw, player.yaw);
    S.off = Math.max(-2.4, Math.min(2.4, S.off + turned));
    if (Math.abs(turned) < 1e-4) S.off *= Math.exp(-0.6 * dt);
    if (blocked) { view(); return; }
    const gas = kf || joy.y, side = ks || joy.x;
    if (S.count > 0) {
      const before = Math.ceil(S.count); S.count -= dt; if (Math.ceil(S.count) < before) audio?.raceBeep?.(S.count <= 0);
      view(); rig.place(S.x, S.z, S.h, 0, dt); return;
    }
    if (!S.done) S.t += dt;
    S.zoom = Math.max(0, S.zoom - dt); if ((S.noteT -= dt) <= 0) S.note = '';
    const want = gas > 0.25 ? 7.4 + (S.zoom > 0 ? 2.4 : 0) : gas < -0.25 ? 0 : S.done ? 2.6 : 4.4;
    S.v += (want - S.v) * Math.min(1, dt * (want < S.v ? (gas < -0.25 ? 2.4 : 0.9) : 1.1));
    S.steer += (Math.max(-1, Math.min(1, side)) - S.steer) * Math.min(1, dt * 7);
    S.h -= S.steer * 1.75 * dt * Math.min(1, 0.35 + S.v / 4);
    let nx = S.x + Math.sin(S.h) * S.v * dt, nz = S.z + Math.cos(S.h) * S.v * dt;
    // Hindernisse: Leithunde, Mitte und Schlitten tasten; was drückt, schiebt das ganze Gespann zur Seite und bremst
    let pushed = 0, turn = 0;
    for (const [ahead, k] of [[3.2, 0.7], [1.6, 0.5], [0, 1], [-0.8, 0.6]]) {
      _q.x = nx + Math.sin(S.h) * ahead; _q.z = nz + Math.cos(S.h) * ahead; const ox = _q.x, oz = _q.z;
      collide(_q); const dx = _q.x - ox, dz = _q.z - oz, d = Math.hypot(dx, dz); if (d < 1e-4) continue;
      nx += dx * k; nz += dz * k; pushed += d;
      if (ahead > 0) turn += Math.sign(Math.cos(S.h) * dx - Math.sin(S.h) * dz) * Math.min(1, d * 8);   // Gespann weicht zur freien Seite aus
    }
    if (pushed > 0.002) {
      S.h += Math.max(-1, Math.min(1, turn)) * 1.9 * dt;
      if (pushed > 0.06 && S.v > 3.2) { S.v = 3.2; S.bumps++; audio?.step?.(1); if (S.bumps % 3 === 1) rig.say(['Hoppla! Vorsicht mit den Paketen!', 'Huch, das war knapp!', 'Lenk, lenk, lenk!'][S.bumps % 3]); }
      S.v *= Math.exp(-1.2 * dt);
    }
    S.x = nx; S.z = nz;
    rig.place(S.x, S.z, S.h, S.v, dt, S.steer);
    if (!S.done) {
      const G = S.gates[S.i];
      if (Math.hypot(G.x - S.x, G.z - S.z) < GATE_R || Math.hypot(G.x - S.x - Math.sin(S.h) * 3, G.z - S.z - Math.cos(S.h) * 3) < GATE_R * 0.6) {
        // Wer mittig auf das Tor zielt, bekommt Schwung: genaues Lenken schlägt Dauergas
        const mid = Math.abs((G.x - S.x) * Math.cos(S.h) - (G.z - S.z) * Math.sin(S.h)) < MID; if (mid) { S.zoom = 1.6; audio?.pop?.(); if (Math.random() < 0.4) rig.bark(); }
        S.note = (mid ? ' · ⚡ Mitte!' : '') + delta(ghost.split(S.t)); S.noteT = 2.2;
        S.i++; audio?.gate?.(true); if (S.i >= S.gates.length) finish(); paintGates();
      }
    }
    if (!S.done) ghost.step(S.t, OX + S.x, 0, S.z);
    const G = S.gates[Math.min(S.i, S.gates.length - 1)]; beacon.visible = !S.done; beacon.position.set(OX + G.x, 3.1 + Math.sin(S.t * 3) * 0.2, G.z);
    S.snd -= dt; if (S.snd < 0 && S.v > 1.5) { S.snd = 0.75 - S.v * 0.05; audio?.bells?.(0.14); if (Math.random() < 0.12) rig.bark(); }
    view();
  }

  // Anzeige oben; Pfeil zeigt zum nächsten Tor (relativ zur Fahrtrichtung)
  function hud() {
    const o = rd(), best = o.best ? ' · Rekord ' + fmtTime(o.best) : '';
    if (S.count > 0) return '🛷 Gleich geht es los … ' + Math.ceil(S.count) + (touch ? ' · Joystick: lenken, vor = schneller' : ' · A/D lenken · W Mush · S bremsen · E beenden');
    if (S.done) return '🏁 Im Ziel: ' + fmtTime(S.done) + (S.record ? ' – neuer Rekord! 🏆' : best) + (touch ? ' · Fahr ruhig weiter.' : ' · E = nochmal · X = beenden');
    const G = S.gates[S.i], rel = angDiff(S.h, Math.atan2(G.x - S.x, G.z - S.z)), arrow = ['⬆️', '↖️', '⬅️', '↙️', '⬇️', '↘️', '➡️', '↗️'][(Math.round(rel / (Math.PI / 4)) + 8) % 8];
    return '🛷 Tor ' + (S.i + 1) + '/' + S.gates.length + ' ' + arrow + ' · ⏱ ' + fmtTime(S.t) + (S.note || best);
  }

  const quit = { label: '🛑 Schlittenfahrt beenden', action: () => stop() }, again = { label: '🔁 Nochmal', action: () => { S.on = false; start(); }, alt: quit };
  return {
    start, stop, update, hud,
    get on() { return S.on; }, get tp() { return { kind: 'husky', yaw: S.h, v: S.v, steer: S.steer, own: root }; },
    get prompt() { return S.done ? again : quit; },
    info: () => ({ on: S.on, x: S.x, z: S.z, h: S.h, v: S.v, gate: S.i, gates: GATES.length, t: S.t, count: S.count, done: S.done, bumps: S.bumps, record: S.record, zoom: S.zoom, ghost: ghost.info() }),
  };
}
