// Griesgram, der Weihnachtsmuffel (Modell assets/blender/griesgram.py): huscht ab und zu von Tanne zu Tanne – auf Zehenspitzen schleichen,
// hinter dem Stamm warten, vorlugen, weiterflitzen, verschwinden. Bewusst ohne jeden Hinweis (keine Meldung, kein Sticker): man entdeckt ihn oder nicht.
// Höchstens einmal je 60–150 s (echte Zeit). Eigener Zufall (Math.random), der Welt-Zufall bleibt unberührt. Unsichtbar kostet er nur einen Zeitvergleich.
// Andocken (lostgift.js, verlorene Geschenke): on((ereignis, { x, z, ... }) => …) mit 'appear', 'hop' (to), 'flee' (reason), 'gone' (reason);
// info().sack-Position über die Gruppe `sack`.
import * as THREE from 'three';
import { hasModel, instance } from './models.js';

const PAUSE = [60, 150];            // s zwischen zwei Auftritten
const NEAR = 9, FAR = 40;           // Entfernung der ersten Tanne (nähere werden bevorzugt; nach längerem Warten auch außerhalb des Blickfelds)
const BEST = 14;                    // so weit weg sieht man ihn am besten
const SCARE = 5;                    // näher als so viele Meter: er flitzt davon
const SNEAK = 2.4, FLEE = 7.2;      // m/s
const HIP = 0.42;
const rand = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createGriesgram({ scene, camera, player, trees, heightAt, free, pondSd, houses, blockers, audio, puff }) {
  const listeners = [], emit = (ev, data) => { for (const f of listeners) f(ev, data); };
  const none = { update() {}, ball: () => false, trigger: () => false, skip() {}, on: (f) => listeners.push(f), info: () => ({ model: false, on: false }), sack: null };
  if (!hasModel('griesgram')) return none;

  // root (Ort, Blickrichtung) -> lean (Neigen beim Lugen, Ducken) -> Beine + body (ab der Hüfte: Rumpf, Kopf, Arme, Sack)
  const model = instance('griesgram'), root = new THREE.Group(), lean = new THREE.Group(), body = new THREE.Group(), part = {};
  for (const n of ['torso', 'head', 'armL', 'armR', 'legL', 'legR', 'sack']) part[n] = model.getObjectByName(n);
  body.position.y = HIP; lean.add(body); root.add(lean); root.visible = false; scene.add(root);
  for (const [n, o] of Object.entries(part)) { if (n.startsWith('leg')) lean.add(o); else { o.position.y -= HIP; body.add(o); } }

  let st = null, nextAt = performance.now() + rand(...PAUSE) * 1000, misses = 0, count = 0;

  const conifers = () => trees.filter((t) => t.userData.kind !== 'birch' && t.scale.x >= 0.85).map((t) => ({ x: t.position.x, z: t.position.z, r: (t.userData.kind === 'fir' ? 1.3 : 1.0) * t.scale.x }));
  const okSpot = (x, z) => Math.hypot(x, z) < 94 && pondSd(x, z) > 0.5 && free(x, z) && houses.every((h) => Math.hypot(h.x - x, h.z - z) > 3.6) && blockers.every((b) => b.r <= 0 || Math.hypot(b.x - x, b.z - z) > b.r + 0.3);
  const okPath = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.7); for (let i = 0; i <= n; i++) { const k = i / (n || 1); if (!okSpot(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k)) return false; } return true; };
  // steht ein Haus zwischen Spieler und Baum?
  const hidden = (t) => { const ax = camera.position.x, az = camera.position.z, dx = t.x - ax, dz = t.z - az, l2 = dx * dx + dz * dz || 1; return houses.some((h) => { const k = Math.max(0, Math.min(1, ((h.x - ax) * dx + (h.z - az) * dz) / l2)); return Math.hypot(h.x - ax - dx * k, h.z - az - dz * k) < 2.2; }); };
  const dist = (t) => Math.hypot(t.x - camera.position.x, t.z - camera.position.z);
  const _f = new THREE.Vector3();
  // Winkel zur Blickrichtung als Anteil des halben Bildwinkels (0 = Bildmitte, 1 = Bildrand); Infinity = Blick in den Himmel oder auf die Füße
  function offCenter(t) {
    camera.getWorldDirection(_f); const l = Math.hypot(_f.x, _f.z); if (l < 0.35) return Infinity;
    const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), d = dist(t) || 1;
    return Math.acos(Math.max(-1, Math.min(1, ((t.x - camera.position.x) * _f.x + (t.z - camera.position.z) * _f.z) / (d * l)))) / half;
  }
  const inView = (t) => offCenter(t) < 0.85;
  // verdeckt eine andere Tanne die Sicht auf diese?
  const covered = (t, all) => { const ax = camera.position.x, az = camera.position.z, dx = t.x - ax, dz = t.z - az, l2 = dx * dx + dz * dz || 1; return all.some((o) => { if (o.x === t.x && o.z === t.z) return false; const k = ((o.x - ax) * dx + (o.z - az) * dz) / l2; return k > 0 && k < 0.95 && Math.hypot(o.x - ax - dx * k, o.z - az - dz * k) < o.r * 0.8; }); };
  // Versteck hinter dem Stamm (vom Spieler aus gesehen); side = ±1 lugt seitlich hervor
  function spot(t, side = 0) {
    const d = dist(t) || 1, ux = (t.x - camera.position.x) / d, uz = (t.z - camera.position.z) / d;
    const back = t.r * (side ? 0.2 : 0.7), out = side * (t.r * 0.86 + 0.12);
    return { x: t.x + ux * back - uz * out, z: t.z + uz * back + ux * out };
  }

  // Kette aus 2–4 Tannen planen; null = gerade kein guter Platz
  function plan(anywhere, extra = 0) {
    const all = conifers(), near = all.filter((t) => { const d = dist(t); return d >= NEAR && d <= (anywhere ? FAR + 6 + extra : FAR) && !hidden(t) && okSpot(...Object.values(spot(t))); });
    const seen = near.filter(inView), rest = anywhere ? near.filter((t) => !seen.includes(t)) : [];
    const shuffled = (list) => list.map((t) => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    // zuerst die Tannen im Blickfeld (mittig, nicht zu weit, freie Sicht; etwas Zufall), jede einmal als Start
    const score = (t) => offCenter(t) + Math.abs(dist(t) - BEST) / 20 + (covered(t, all) ? 2 : 0) + Math.random() * 0.4;
    const best = seen.map((t) => [score(t), t]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    for (const first of [...best, ...shuffled(rest)]) {
      const route = [first], want = 2 + (Math.random() * 2.4 | 0);
      while (route.length < want) {
        const a = route.at(-1), from = spot(a);
        const next = all.filter((b) => { const d = Math.hypot(b.x - a.x, b.z - a.z), c = dist(b); return d > 3 && d < 18 + extra && c > 8 && c < 40 + extra && !route.some((q) => q.x === b.x && q.z === b.z) && okPath(from, spot(b)); });
        const shown = next.filter((b) => inView(b) && !hidden(b)), free_ = shown.filter((b) => !covered(b, all)), list = free_.length ? free_ : shown.length ? shown : next;
        if (!list.length) break;
        route.push(list[Math.random() * list.length | 0]);
      }
      if (route.length > 1) return route;
    }
    return anywhere && !extra ? plan(anywhere, 14) : null;   // tannenarme Ecke (im Westen an der Rennstrecke): auch etwas weiter entfernt suchen
  }

  function start(anywhere) {
    const route = plan(anywhere); if (!route) return false;
    const p = spot(route[0]);
    st = { route, i: 0, phase: 'hide', t: 0, dur: rand(0.5, 1.2), peeks: 0, side: Math.random() < 0.5 ? 1 : -1, step: 0, yaw: Math.atan2(camera.position.x - p.x, camera.position.z - p.z), lean: 0, crouch: 1 };
    root.position.set(p.x, heightAt(p.x, p.z), p.z); root.rotation.y = st.yaw; root.scale.setScalar(1); root.visible = true; pose(0, 0, 0); count++; misses = 0;
    emit('appear', { x: p.x, z: p.z }); return true;
  }
  function end(reason) {
    if (!st) return;
    const at = { x: root.position.x, z: root.position.z, reason }; st = null; root.visible = false;
    nextAt = performance.now() + rand(...PAUSE) * 1000; emit('gone', at);
  }
  const go = (phase, dur) => { st.phase = phase; st.t = 0; st.dur = dur; };

  function flee(reason) {
    if (!st || st.phase === 'flee' || st.phase === 'start') return;
    const me = root.position, ax = me.x - player.x, az = me.z - player.z, al = Math.hypot(ax, az) || 1;
    const away = (x, z) => ((x - me.x) * ax + (z - me.z) * az) / (al * (Math.hypot(x - me.x, z - me.z) || 1));
    let to = null, bd = 1e9;
    for (const t of conifers()) { const d = Math.hypot(t.x - me.x, t.z - me.z); if (d < 4 || d > 16 || away(t.x, t.z) < 0.55 || d >= bd) continue; const p = spot(t); if (okPath(me, p)) { bd = d; to = p; } }
    if (!to) {   // keine Tanne in Fluchtrichtung: einfach weg (so weit der Weg frei ist), dann in einer Schneewolke verschwinden
      for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) { const a = Math.atan2(ax, az) + da, p = { x: me.x + Math.sin(a) * 11, z: me.z + Math.cos(a) * 11 }; if (okPath(me, p)) { to = p; break; } }
      to ||= { x: me.x + ax / al * 6, z: me.z + az / al * 6 }; st.poof = true;
    }
    st.to = to; go('start', 0.28); emit('flee', { x: me.x, z: me.z, reason });
  }

  // Körperhaltung: walk 0..1 Schrittstärke, peek -1..1 seitliches Neigen, run 0..1 Rennen
  function pose(walk, peek, run) {
    const s = Math.sin(st.step), c = st.crouch;
    lean.rotation.z = peek * 0.28; lean.position.y = walk ? Math.abs(Math.cos(st.step)) * 0.09 * walk : 0;
    body.position.y = HIP - 0.07 * c; body.rotation.x = 0.1 + 0.22 * c + 0.2 * run;
    part.legL.rotation.x = s * (0.75 + 0.3 * run) * walk - 0.1 * c; part.legR.rotation.x = -s * (0.75 + 0.3 * run) * walk - 0.1 * c;
    // Schleichen: Pfoten vor der Brust, beim Rennen schlenkern sie nach hinten
    const arm = -0.95 * c * (1 - run) + 0.9 * run;
    part.armL.rotation.set(arm - s * 0.28 * walk, 0, 0.1 + 0.5 * Math.max(0, peek)); part.armR.rotation.set(arm + s * 0.28 * walk, 0, -0.1 + 0.5 * Math.min(0, peek));
    part.sack.rotation.set(Math.abs(s) * 0.12 * walk, 0, s * 0.1 * walk);
  }

  // läuft auf (x, z) zu; true = angekommen
  function moveTo(p, speed, dt) {
    const me = root.position, dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz), m = speed * dt;
    if (d <= m) { me.x = p.x; me.z = p.z; return true; }
    me.x += dx / d * m; me.z += dz / d * m; st.dir = Math.atan2(dx, dz); return false;
  }

  function step(dt) {
    const me = root.position, t = (st.t += dt), face = Math.atan2(camera.position.x - me.x, camera.position.z - me.z);
    const tree = st.route[st.i];
    let walk = 0, peek = 0, run = 0, yaw = face, head = 0, headX = 0, crouch = 1;
    if (st.phase !== 'flee' && st.phase !== 'start' && st.phase !== 'vanish' && Math.hypot(me.x - player.x, me.z - player.z) < SCARE) flee('near');
    switch (st.phase) {
      case 'hide': {   // hinter dem Stamm bleiben, auch wenn der Spieler seitlich wandert
        const p = spot(tree), far = Math.hypot(p.x - me.x, p.z - me.z);
        if (far > 0.05) { moveTo(p, 1.6, dt); walk = Math.min(0.6, far); st.step += dt * 11; }
        if (st.t >= st.dur) go('peek', rand(2.4, 3.4));
        break;
      }
      case 'peek': {
        const p = spot(tree, st.side), k = Math.min(1, t / 0.7), h = spot(tree), e = k * k * (3 - 2 * k);
        me.x = h.x + (p.x - h.x) * e; me.z = h.z + (p.z - h.z) * e;
        peek = -st.side * e * Math.sign(Math.cos(face - Math.atan2(camera.position.x - tree.x, camera.position.z - tree.z)));
        head = Math.sin(Math.max(0, t - 0.8) * 4.2) * 0.5 * (t > 0.8 ? 1 : 0); headX = -0.12; crouch = 1 - 0.35 * e;
        if (t >= st.dur) go('back', 0.3);
        break;
      }
      case 'back': {
        const p = spot(tree, st.side), h = spot(tree), k = Math.min(1, t / st.dur);
        me.x = p.x + (h.x - p.x) * k; me.z = p.z + (h.z - p.z) * k;
        if (k < 1) break;
        st.side = -st.side;
        if (!st.peeks++ && Math.random() < 0.35) { go('hide', rand(0.4, 0.9)); break; }   // noch einmal auf der anderen Seite
        if (st.i + 1 >= st.route.length) { go('vanish', 0.8); break; }
        st.to = spot(st.route[st.i + 1]); st.freeze = Math.random() < 0.6 ? rand(0.35, 0.65) : -1; st.len = Math.hypot(st.to.x - me.x, st.to.z - me.z); st.wait = 0;
        go('sneak', 0); emit('hop', { x: me.x, z: me.z, to: st.to });
        break;
      }
      case 'sneak': {
        const left = Math.hypot(st.to.x - me.x, st.to.z - me.z);
        if (st.freeze > 0 && left < st.len * (1 - st.freeze)) { st.wait = 0.75; st.freeze = -1; }   // mitten im Weg erstarren und herüberschielen
        if (st.wait > 0) { st.wait -= dt; head = wrap(face - st.yaw); yaw = st.yaw; headX = -0.1; break; }
        walk = 1; st.step += dt * 12.5;
        const done = moveTo(st.to, SNEAK * (0.55 + 0.9 * Math.abs(Math.sin(st.step))), dt);   // in Tippelschritten
        yaw = st.dir ?? face; head = Math.max(-1, Math.min(1, wrap(face - yaw))) * 0.8;
        if (done) { st.i++; st.peeks = 0; go('hide', rand(0.8, 2.0)); }
        break;
      }
      case 'vanish': {   // hinter dem letzten Stamm abtauchen
        const k = Math.min(1, t / st.dur); root.scale.setScalar(1 - 0.5 * k); me.y = heightAt(me.x, me.z) - 1.3 * k * k;
        if (k >= 1) end('hidden');
        return;
      }
      case 'start':   // erschrockener Hüpfer
        head = wrap(face - st.yaw); yaw = st.yaw; headX = -0.25; crouch = 0;
        if (t >= st.dur) { go('flee', 2.6); audio?.from?.('griesgram', root, () => audio.whoosh()); }
        break;
      case 'flee': {
        walk = 1; run = 1; crouch = 0.6; st.step += dt * 19;
        const done = moveTo(st.to, FLEE, dt); yaw = st.dir ?? st.yaw;
        if (done || t >= st.dur) {
          if (st.poof) { puff?.(new THREE.Vector3(me.x, me.y + 0.5, me.z), 14); end('fled'); } else go('vanish', 0.45);
          return;
        }
        break;
      }
    }
    if (!st) return;
    me.y = heightAt(me.x, me.z) + (st.phase === 'start' ? Math.sin(Math.PI * Math.min(1, st.t / st.dur)) * 0.35 : 0);
    st.yaw += wrap(yaw - st.yaw) * Math.min(1, dt * 12); root.rotation.y = st.yaw;
    st.crouch += (crouch - st.crouch) * Math.min(1, dt * 8);
    st.lean += (peek - st.lean) * Math.min(1, dt * 9);
    pose(walk, st.lean, run);
    part.head.rotation.set(headX - body.rotation.x * 0.8, head, -st.lean * 0.5);
  }

  return {
    // active = Spieler ist zu Fuß draußen im Dorf; paused = Fenster offen (dann hält er still)
    update(dt, active, paused) {
      if (!st) {
        if (performance.now() < nextAt || !active || paused) return;
        if (!start(misses >= 10)) { misses++; nextAt = performance.now() + 4000; }   // lieber warten, bis eine Tanne im Blickfeld ist
        return;
      }
      if (!active) end('away'); else if (!paused) step(dt);
    },
    // Schneeball getroffen?
    ball(p) {
      if (!st || st.phase === 'vanish') return false;
      const me = root.position; if (Math.hypot(p.x - me.x, p.z - me.z) > 0.5 || p.y < me.y || p.y > me.y + 1.35) return false;
      flee('hit'); return true;
    },
    trigger: () => { end('restart'); return start(false) || start(true); },   // Tests: sofort auftreten
    skip: (s) => { nextAt -= s * 1000; },
    on: (f) => listeners.push(f),
    sack: part.sack,
    info: () => ({ model: true, on: !!st, count, nextIn: (nextAt - performance.now()) / 1000, phase: st?.phase ?? null, i: st?.i, x: root.position.x, y: root.position.y, z: root.position.z, visible: root.visible, route: st?.route.map((t) => ({ x: t.x, z: t.z, r: t.r })) ?? null }),
  };
}
