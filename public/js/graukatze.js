// Die graue Katze vom Blockhaus: springt draußen ums Haus. Sobald jemand zu Fuß in die Nähe kommt, kommt sie angerannt, setzt sich davor, miaut und läuft mit.
// Ins Haus geht sie nie: Haus samt Veranda und Klohäuschen sind für sie gesperrt, auch bei offener Tür. Das linke Auge kneift sie immer zu (Modell, cat.py).
// Wegsuche: Raster um das Haus (aus der Spielerkollision), vom Ziel aus geflutet; sie läuft jeweils zum fernsten Punkt des Weges, den sie geradeaus erreicht.
import * as THREE from 'three';
import { buildCat } from './characters.js';

const CELL = 0.4, REACH = 17, N = Math.ceil(REACH / CELL), W = 2 * N + 1;   // Raster: so weit ums Haus kommt sie entgegen
const PLAY = 2.4, RUN = 4.6, NEAR = 1.35;                                   // m/s beim Spielen und Herbeirennen; Abstand zum Menschen
const MEOWS = ['Miau!', 'Miau, miau!', 'Mrrrau?', 'Miiiau!'], PETS = ['*schnurrt und reckt den Schwanz*', '*stupst deine Hand mit der Nase an*', '*streicht dir um die Beine*', 'Mrrr … miau! 🐾'];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), pick = (a) => a[(Math.random() * a.length) | 0], rand = (a, b) => a + Math.random() * (b - a);

export function createGraukatze({ scene, camera, player, things, place, solidAt, ground, audio, say, hearts, inHouse, onFoot, focus }) {
  const g = buildCat(); if (!g) return null;
  const c = Math.cos(place.rot), s = Math.sin(place.rot), P = g.userData.parts, me = g.position;
  const local = (x, z) => { const dx = x - place.x, dz = z - place.z; return [dx * c - dz * s, dx * s + dz * c]; };   // Welt -> Hauskoordinaten (+z = Veranda)
  const taboo = (x, z, pad = 0) => { const [lx, lz] = local(x, z); return (Math.abs(lx) < 4.2 + pad && lz > -4.3 - pad && lz < 4.6 + pad) || Math.hypot(lx - 5.8, lz - 1.6) < 1.5 + pad; };   // Haus mit Kamin und Veranda, Klohäuschen
  // ---------- Raster ----------
  const open = new Uint8Array(W * W), dist = new Float32Array(W * W), queue = new Int32Array(W * W * 4);
  const X = (i) => place.x + (i % W - N) * CELL, Z = (i) => place.z + (((i / W) | 0) - N) * CELL;
  for (let i = 0; i < W * W; i++) { const x = X(i), z = Z(i); open[i] = Math.hypot(x - place.x, z - place.z) < REACH && !taboo(x, z, 0.3) && !solidAt(x, z) ? 1 : 0; }
  const cell = (x, z) => { const i = Math.round((x - place.x) / CELL) + N, j = Math.round((z - place.z) / CELL) + N; return i < 0 || j < 0 || i >= W || j >= W ? -1 : j * W + i; };
  const free = (x, z) => { const i = cell(x, z); return i >= 0 && open[i] === 1; };
  function nearest(x, z) {   // freie Zelle, die (x, z) am nächsten liegt
    const i = cell(x, z); if (i >= 0 && open[i]) return i;
    let best = -1, bd = 6; for (let k = 0; k < W * W; k++) if (open[k]) { const d = Math.hypot(X(k) - x, Z(k) - z); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  const clear = (x0, z0, x1, z1) => {   // freie Bahn, etwas breiter als die Linie: so bleibt sie unterwegs nirgends hängen
    const l = Math.hypot(x1 - x0, z1 - z0) || 1, n = Math.ceil(l / 0.1), ox = -(z1 - z0) / l * 0.08, oz = (x1 - x0) / l * 0.08;
    for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; if (!free(x + ox, z + oz) || !free(x - ox, z - oz)) return false; }
    return true;
  };
  const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => [b * W + a, Math.hypot(a, b), a, b * W]);
  const may = (i, [d, , a, b]) => open[i + d] && open[i + a] && open[i + b];   // schräg nur, wenn die Ecke frei ist (sonst bleibt sie dort hängen)
  function step1(tx, tz) {   // nächstes Teilziel auf dem Weg nach (tx, tz); null: schon da oder kein Weg
    const from = nearest(me.x, me.z), to = nearest(tx, tz); if (from < 0 || to < 0 || from === to) return null;
    dist.fill(Infinity); dist[to] = 0; queue[0] = to; let a = 0, b = 1;
    while (a < b && b < queue.length - 8) { const i = queue[a++]; for (const s of STEPS) { const k = i + s[0]; if (may(i, s) && dist[i] + s[1] < dist[k] - 1e-3) { dist[k] = dist[i] + s[1]; queue[b++] = k; } } }   // (der Rand des Rasters ist nie frei)
    if (dist[from] === Infinity) return null;
    const mid = Math.hypot(X(from) - me.x, Z(from) - me.z) < 0.02; let i = from, best = from;   // keine freie Bahn: erst in die Mitte der eigenen Zelle, von dort zur nächsten
    for (let n = 0; n < 60 && i !== to; n++) { let nx = i; for (const s of STEPS) if (may(i, s) && dist[i + s[0]] < dist[nx]) nx = i + s[0]; if (nx === i) break; i = nx; if (clear(me.x, me.z, X(i), Z(i)) || (mid && best === from)) best = i; else break; }
    return { x: X(best), z: Z(best) };
  }

  // ---------- Verhalten ----------
  const fig = { g, name: 'Graue Katze', snowman: false, quotes: PETS, state: 'idle', hop: 0, wave: 0, idle: 0 };
  g.traverse((o) => { o.userData.fig = fig; }); scene.add(g);
  { const p = place.at(-5.6, 1), i = nearest(p.x, p.z); if (i >= 0) me.set(X(i), 0, Z(i)); }
  let state = 'sit', t0 = 1, goal = null, way = null, plan = 0, mew = 0, hop = 0, ph = 0, lift = 0, angle = Math.PI, dir = 1, shy = 0, meows = 0, pets = 0; const leg = [0, 0, 0, 0];
  const thing = { x: me.x, z: me.z, r: 2.0, label: '🐈 Graue Katze streicheln', action: () => { if (focus?.(g, 'pet', { body: 'cat' })) { goal = way = null; state = 'sit'; t0 = 4.5; } pets++; hop = 1; mew = 5; say(fig, pick(PETS)); hearts?.(new THREE.Vector3(me.x, me.y + 0.75, me.z), 3); audio?.purr?.(); } };
  fig.tap = (d) => { if (d < 6) thing.action(); else meow(); };
  things.push(thing);
  function meow() { meows++; mew = rand(4, 7); say(fig, pick(MEOWS)); audio?.from?.('graukatze', g, () => audio.meow?.()); }
  const stop = (t) => { state = 'sit'; t0 = t; goal = way = null; plan = 0.4; };
  const go = (st, x, z) => { state = st; goal = { x, z }; way = null; plan = 0; };
  function stroll() {   // nächste Etappe der Runde ums Haus, mal links, mal rechts herum
    if (Math.random() < 0.12) dir = -dir;
    for (let k = 0; k < 12; k++) { angle += dir * rand(0.35, 0.8); const r = rand(5.6, 8.4), p = place.at(Math.sin(angle) * r, Math.cos(angle) * r); if (free(p.x, p.z)) return go('play', p.x, p.z); }
    stop(1);
  }
  function bolt(x, z) {   // erschreckt: weg von (x, z)
    let best = null, bs = -1; for (let k = 0; k < 16; k++) { const a = k * 0.3927, q = { x: me.x + Math.sin(a) * 5, z: me.z + Math.cos(a) * 5 }, d = Math.hypot(q.x - x, q.z - z); if (d > bs && free(q.x, q.z)) { bs = d; best = q; } }
    shy = 3; if (best) go('flee', best.x, best.z);
  }

  function update(t, dt) {
    if (Math.hypot(camera.position.x - place.x, camera.position.z - place.z) > 70) return;   // weit weg: ruht
    const dx = player.x - me.x, dz = player.z - me.z, dp = Math.hypot(dx, dz);
    const guest = onFoot() && !inHouse() && shy <= 0 && Math.hypot(player.x - place.x, player.z - place.z) < REACH - 1;
    t0 -= dt; mew -= dt; plan -= dt; shy -= dt; hop = Math.max(0, hop - dt * 2.2);
    if (guest && state !== 'come' && dp > NEAR + 1 && plan <= 0) { if (state !== 'wait') mew = 0; go('come', player.x, player.z); }
    else if (!guest && (state === 'come' || state === 'wait')) stop(1);
    if (state === 'come') { goal.x = player.x; goal.z = player.z; if (dp < NEAR) { stop(0); state = 'wait'; mew = Math.min(mew, 0.3); } }
    if (guest && mew <= 0 && dp < 12) meow();
    if (state === 'wait' || state === 'sit' && dp < 5) g.rotation.y += wrap(Math.atan2(dx, dz) - g.rotation.y) * Math.min(1, dt * 5);
    if (state === 'sit') { if (!hop && dp > 3 && Math.random() < dt * 0.35) hop = 1; if (t0 <= 0) stroll(); }   // hascht nach Schneeflocken
    let moving = false, v = state === 'play' ? PLAY : RUN;
    if (goal) {
      if (!way || plan <= 0 || Math.hypot(way.x - me.x, way.z - me.z) < 0.02) { way = step1(goal.x, goal.z); plan = 0.5; }
      const ex = way ? way.x - me.x : 0, ez = way ? way.z - me.z : 0, e = Math.hypot(ex, ez) || 1;
      if (!way) {   // am Ziel (oder so nah, wie es geht: der Mensch steht auf der Veranda)
        if (state === 'come') { stop(0); state = 'wait'; } else if (state === 'play' && Math.random() < 0.6) stroll(); else stop(rand(1.5, 5));
      } else {
        const turn = wrap(Math.atan2(ex, ez) - g.rotation.y); g.rotation.y += turn * Math.min(1, dt * 10);
        const d = Math.min(e, v * dt * (Math.abs(turn) > 1.2 ? 0.3 : 1));
        me.x += ex / e * d; me.z += ez / e * d; moving = true;
      }
    }
    // ---------- Körper: Sprunglauf (Vorder- und Hinterbeine paarweise), sonst reckt sie den Schwanz ----------
    ph += dt * (moving ? (v > 3 ? 10 : 6) : 0);
    const k = Math.min(1, dt * 12), arc = hop > 0 ? (1 - hop) * Math.PI : 0, pitch = moving ? -Math.cos(ph) * 0.2 : hop > 0 ? -Math.cos(arc) * 0.4 : 0;
    lift += ((moving ? Math.max(0, Math.sin(ph)) * 0.17 : 0) - lift) * k;
    me.y = ground(me.x, me.z) + Math.max(lift, Math.sin(arc) * 0.35); g.rotation.x += (pitch - g.rotation.x) * k;
    P.legs.forEach((l, i) => { const to = moving ? (i < 2 ? -Math.sin(ph + 0.6) : Math.sin(ph + 0.2)) * 0.75 + (i % 2 ? 0.08 : -0.08) : hop > 0 ? (i < 2 ? -0.7 : 0.5) * Math.sin(arc) : 0; l.rotation.x = leg[i] += (to - leg[i]) * k; });
    P.tail.rotation.y = Math.sin(t * (moving ? 3 : 1.6)) * (state === 'wait' ? 0.45 : 0.2); P.tail.rotation.x = Math.sin(t * 1.1) * 0.12 + (moving ? 0.5 : 0);
    P.head.rotation.x = state === 'wait' && !moving ? -0.38 + Math.sin(t * 1.3) * 0.05 : moving ? 0.08 : Math.sin(t * 1.3) * 0.12;   // schaut zum Menschen hoch
    thing.x = me.x; thing.z = me.z;
  }
  update(0, 0.001);
  return {
    g, update,
    ball(p) { if (Math.hypot(p.x - me.x, p.z - me.z) > 0.45 || p.y < me.y || p.y > me.y + 0.7) return false; bolt(camera.position.x, camera.position.z); say(fig, 'Mau! *schüttelt sich den Schnee aus dem Fell*'); return true; },
    scare(x, z) { if (state !== 'flee' && Math.hypot(me.x - x, me.z - z) < 3) bolt(x, z); },
    // Hilfen für automatische Tests
    info: () => ({ x: me.x, y: me.y, z: me.z, at: local(me.x, me.z), state, meows, pets, taboo: taboo(me.x, me.z), dp: Math.hypot(player.x - me.x, player.z - me.z) }),
    step: (sec, dt = 0.05) => { for (let q = 0; q < sec; q += dt) update(performance.now() / 1000 + q, dt); },
  };
}
