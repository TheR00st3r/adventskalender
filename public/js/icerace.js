// Eisfläche am Nordpol: Wettrutschen auf dem Bauch gegen die Pinguine Pip und Fine, zwei Runden um das Walross.
// W / Joystick vor = anschieben · D = nach innen (kürzer, aber die Fliehkraft trägt nach außen) · A = nach außen · die Fische geben Schwung.
// Lokale Koordinaten wie in northpole.js (x + OX in der Welt). Die Pinguine selbst gehören arctic.js (racers).
import * as THREE from 'three';
import { ICE } from './arctic.js';
import { fmtTime } from './huskyrun.js';

const A0 = 3.9, LAPS = 2, LEN = LAPS * Math.PI * 2;   // Start beim Zugang vom Platz her; Fahrt mit wachsendem Winkel
const R_IN = 3.25, R_OUT = 6.0;
const LOOK_IN = 0.5;   // Blick etwas nach innen: dorthin führt die Kurve
export const ENTRY = { x: ICE.x + Math.cos(A0) * 7.0, z: ICE.z + Math.sin(A0) * 7.0 };
const RACERS = [{ r: 3.7, v: 3.75 }, { r: 4.6, v: 4.15 }];

export function createIceRace(env) {
  const { scene, OX, player, camera, audio, say, onThing, glow, racers, touch } = env;
  const S = { on: false, a: 0, r: 5, v: 0, vr: 0, t: 0, count: 0, done: 0, rank: 0, off: 0, lastYaw: 0, fish: 0, p: [], record: false, snd: 0 };
  const rd = () => { try { return JSON.parse(localStorage.getItem('icerace') || 'null') || {}; } catch { return {}; } };
  const wr = (o) => { try { localStorage.setItem('icerace', JSON.stringify(o)); } catch { /* egal */ } };
  const at = (a, r) => ({ x: ICE.x + Math.cos(a) * r, z: ICE.z + Math.sin(a) * r });

  // Schild am Zugang (steht immer), Startlinie und Fische (nur im Rennen)
  {
    const g = new THREE.Group(), q = at(A0 + 0.34, 7.15); g.position.set(OX + q.x, 0, q.z); g.rotation.y = Math.atan2(-q.x, -q.z); scene.add(g);
    const wood = new THREE.MeshLambertMaterial({ color: 0x6a4527 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), wood); post.position.y = 0.65; g.add(post);
    const cv = document.createElement('canvas'); cv.width = 384; cv.height = 192; const c = cv.getContext('2d');
    c.fillStyle = '#1f3f6e'; c.fillRect(0, 0, 384, 192); c.strokeStyle = '#ffd25a'; c.lineWidth = 8; c.strokeRect(6, 6, 372, 180);
    c.fillStyle = '#eef6ff'; c.textAlign = 'center'; c.font = 'bold 50px Georgia, serif'; c.fillText('Wettrutschen', 192, 80); c.font = '40px Georgia, serif'; c.fillText('🐧 gegen die Pinguine', 192, 142);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshBasicMaterial({ map: tex })); board.position.set(0, 1.45, 0.06); g.add(board);
    const rear = board.clone(); rear.position.z = -0.06; rear.rotation.y = Math.PI; g.add(rear);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.66, 0.07), wood); back.position.set(0, 1.45, 0); g.add(back);
  }
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(R_OUT - R_IN, 0.28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd43a3f, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    const q = at(A0, (R_IN + R_OUT) / 2); line.position.set(OX + q.x, 0.03, q.z); line.rotation.y = -A0; root.add(line);
    for (const r of [R_IN - 0.12, R_OUT + 0.15]) for (let i = 0; i < 18; i++) { const p = at(i / 18 * 6.283, r), m = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff7a4a : 0xffffff })); m.position.set(OX + p.x, 0.16, p.z); root.add(m); }
  }
  const fish = [[1.5, 4.0], [3.1, 5.3], [4.7, 3.8], [6.0, 4.9]].map(([da, r]) => {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa23a).multiplyScalar(1.2) });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), m); body.scale.set(0.55, 0.8, 1.35); g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.2, 4), m); tail.rotation.x = Math.PI / 2; tail.position.z = -0.31; tail.scale.x = 0.35; g.add(tail);
    const gl = glow(0xffc070, 0.5, 0.9); g.add(gl);
    const q = at(A0 + da, r); g.position.set(OX + q.x, 0.45, q.z); root.add(g);
    return { g, da, r, got: -1 };
  });

  function pose() {
    const q = at(S.a, S.r), heading = Math.atan2(-Math.sin(S.a), Math.cos(S.a));   // Blick in Fahrtrichtung (three: atan2(x, z))
    const base = heading + Math.PI - LOOK_IN; player.yaw = base + S.off; S.lastYaw = player.yaw;
    player.x = OX + q.x; player.z = q.z; player.y = 0.98;
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, Math.max(-0.09, Math.min(0.09, S.vr * 0.05)));
  }
  function placeRacers(t) { RACERS.forEach((R, i) => { const P = S.p[i], q = at(A0 + P.a, P.r), a = A0 + P.a; racers.place(i, q.x, q.z, Math.atan2(-Math.sin(a), Math.cos(a)), P.v, t); }); }

  function start() {
    if (S.on) return;
    racers.begin(RACERS.length);
    Object.assign(S, { on: true, a: A0, r: 5.4, v: 0, vr: 0, t: 0, count: 3, done: 0, rank: 0, off: 0, fish: 0, record: false });
    S.p = RACERS.map((R) => ({ a: 0.02, r: R.r, v: 0, done: 0 }));
    for (const f of fish) { f.got = -1; f.g.visible = true; }
    player.pitch = -0.2; player.yaw = S.lastYaw = Math.atan2(-Math.sin(A0), Math.cos(A0)) + Math.PI - LOOK_IN; player.vx = player.vz = 0;
    root.visible = true; audio?.raceBeep?.(false); placeRacers(0); pose();
    onThing?.('ice-start', { best: rd().best || 0 });
  }
  function stop(quiet = false) {
    if (!S.on) return;
    S.on = false; root.visible = false; racers.end();
    player.x = OX + ENTRY.x; player.z = ENTRY.z; player.yaw = Math.atan2(-(ICE.x - ENTRY.x), -(ICE.z - ENTRY.z)); player.pitch = -0.12; player.vx = player.vz = 0;
    camera.rotation.z = 0;
    if (!quiet) onThing?.('ice-quit', { done: S.done });
  }

  function update(dt, kf, ks, joy, blocked) {
    const turned = Math.atan2(Math.sin(player.yaw - S.lastYaw), Math.cos(player.yaw - S.lastYaw));
    S.off = Math.max(-2, Math.min(2, S.off + turned)); if (Math.abs(turned) < 1e-4) S.off *= Math.exp(-1.2 * dt);
    if (blocked) { pose(); return; }
    if (S.count > 0) { const before = Math.ceil(S.count); S.count -= dt; if (Math.ceil(S.count) < before) audio?.raceBeep?.(S.count <= 0); placeRacers(S.count); pose(); return; }
    S.t += dt;
    const gas = kf || joy.y, side = Math.max(-1, Math.min(1, ks || joy.x));
    if (gas > 0.25 && !S.done) S.v = Math.min(Math.max(5.4, S.v), S.v + 3.4 * dt);
    else S.v = Math.max(0, S.v - (gas < -0.25 ? 4 : S.done ? 1.6 : 0.75) * dt);
    if (S.v > 5.4) S.v = Math.max(5.4, S.v - 1.1 * dt);   // Fischschwung klingt ab
    // Querbewegung: Fliehkraft nach außen, D zieht nach innen
    const drift = S.v * S.v / S.r * 0.2;
    S.vr += ((drift - side * 2.5) * Math.min(1, S.v / 1.5) - S.vr) * Math.min(1, dt * 3.5);
    S.r += S.vr * dt;
    if (S.r > R_OUT) { S.r = R_OUT; if (S.vr > 0) { S.vr = -0.3; S.v *= Math.exp(-3 * dt) * 0.995; audio?.step?.(0.5); } S.v *= Math.exp(-0.5 * dt); }
    if (S.r < R_IN) { S.r = R_IN; if (S.vr < 0) S.vr = 0; }
    S.a += S.v / S.r * dt;
    const prog = S.a - A0;
    for (const f of fish) {
      f.g.rotation.y = S.t * 2.4 + f.da; f.g.position.y = 0.45 + Math.sin(S.t * 3 + f.da) * 0.08;
      const lap = Math.floor(prog / (Math.PI * 2));
      if (f.got >= lap) continue; if (f.got >= 0) f.g.visible = true;
      const rel = ((prog % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (Math.abs(rel - f.da) < 0.17 && Math.abs(S.r - f.r) < 0.55) { f.got = lap; f.g.visible = false; S.v = Math.min(7.2, S.v + 1.6); S.fish++; audio?.pop?.(); }
    }
    RACERS.forEach((R, i) => {
      const P = S.p[i]; const want = P.done ? 0 : R.v * (1 + 0.12 * Math.sin(S.t * (1.3 + i * 0.5) + i * 2));
      P.v += (want - P.v) * Math.min(1, dt * (P.done ? 1.4 : 1.2)); P.a += P.v / P.r * dt; P.r = R.r + Math.sin(S.t * 0.9 + i * 3) * 0.22;
      if (!P.done && P.a >= LEN) P.done = S.t;
    });
    placeRacers(S.t);
    if (!S.done && prog >= LEN) {
      S.done = S.t; S.rank = 1 + S.p.filter((P) => P.done && P.done < S.t).length;
      const o = rd(); S.record = !o.best || S.t < o.best; wr({ best: S.record ? S.t : o.best, races: (o.races | 0) + 1, wins: (o.wins | 0) + (S.rank === 1 ? 1 : 0) });
      audio?.fanfare?.(S.rank === 1);
      onThing?.('ice-end', { time: S.t, rank: S.rank, record: S.record, fish: S.fish });
    }
    S.snd -= dt; if (S.snd < 0 && S.v > 1) { S.snd = 0.55; audio?.skate?.(Math.min(1, S.v / 7)); }
    pose();
  }

  function hud() {
    const o = rd(), best = o.best ? ' · Rekord ' + fmtTime(o.best) : '';
    if (S.count > 0) return '🐧 Auf die Bäuche … ' + Math.ceil(S.count) + (touch ? ' · Joystick vor = anschieben, rechts = nach innen' : ' · W anschieben · D nach innen · A nach außen');
    if (S.done) return (S.rank === 1 ? '🥇 Gewonnen!' : S.rank === 2 ? '🥈 Zweiter Platz!' : '🥉 Dritter – die Pinguine feiern.') + ' ' + fmtTime(S.done) + (S.record ? ' (neuer Rekord)' : best);
    const rank = 1 + S.p.filter((P) => P.a > S.a - A0).length;
    return '🐧 Runde ' + Math.min(LAPS, 1 + Math.floor(Math.max(0, S.a - A0) / (Math.PI * 2))) + '/' + LAPS + ' · Platz ' + rank + '/3 · ⏱ ' + fmtTime(S.t) + (S.fish ? ' · 🐟 ' + S.fish : '');
  }

  const startAct = { label: '🐧 Wettrutschen mit den Pinguinen', action: () => start() };
  return {
    start, stop, update, hud,
    get on() { return S.on; },
    prompt: { label: '🛑 Wettrutschen beenden', action: () => stop() },
    targets: () => (!S.on && Math.hypot(player.x - OX - ENTRY.x, player.z - ENTRY.z) < 2.1 ? [[startAct, ENTRY.x, ENTRY.z, 1.4]] : []),
    entry: ENTRY,
    info: () => ({ on: S.on, a: S.a - A0, r: S.r, v: S.v, t: S.t, count: S.count, done: S.done, rank: S.rank, fish: S.fish, laps: LAPS, entry: ENTRY, pinguine: S.p.map((P) => ({ a: P.a, r: P.r, done: P.done })) }),
  };
}
