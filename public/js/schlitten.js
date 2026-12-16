// Norwegische Schiebeschlitten (Spark): niedriger Holzschlitten mit rot/blauen Kufen, Rentierfell-Sitz und gebogenem Schiebegriff.
// Aufsteigen über das Ding, mehrmals vorwärts (W / ↑ / Joystick) zum Anschieben, dann gleitet er (am Hang von selbst) und wird mit links/rechts gelenkt.
// Wird er langsam oder mit E / "Absteigen" verlassen, steht der Schlitten wieder an seinem Platz. Nichts wird gespeichert.
// Eigene Fahrphysik (klein, ohne Rodelbahn-Code): die Rodelbahn in world.js läuft fest die Bahn hinunter, hier gibt es freie Lenkung.
import * as THREE from 'three';
import { mergeStatic } from './geom.js';

const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
const RUNS = [[0, 0.05, -0.95], [0, 0.05, 0.55], [0, 0.1, 0.85], [0, 0.26, 1.04], [0, 0.4, 1.0]];

function tube(pts, r, mat, x) {
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([a, b, c]) => new THREE.Vector3(a + x, b, c))), 14, r, 6), mat);
  return m;
}

// Ein Schlitten (Vorwärts = +z): zwei Kufen (links rot, rechts blau), Sitz mit Fell, Schiebegriff nach hinten geschwungen
export function buildKicksled() {
  const g = new THREE.Group(), wood = lam(0x9a6a38), fur = lam(0xe9dfcb), red = lam(0xc4262e), blue = lam(0x2f5fb8), dark = lam(0x6a4326);
  g.add(tube(RUNS, 0.032, red, -0.2)); g.add(tube(RUNS, 0.032, blue, 0.2));
  for (const z of [-0.2, 0.2, 0.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.05), wood); b.position.set(0, 0.09, z); g.add(b); }   // Querstege auf den Kufen
  for (const x of [-0.2, 0.2]) for (const z of [0.05, 0.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.04), wood); p.position.set(x, 0.22, z); g.add(p); }   // Pfosten unter dem Sitz
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.62), wood); seat.position.set(0, 0.37, 0.28); g.add(seat);
  const pelt = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.55), fur); pelt.position.set(0, 0.42, 0.28); g.add(pelt);   // Rentierfell
  for (const [x, z] of [[-0.19, 0.0], [0.19, 0.56], [-0.19, 0.56], [0.19, 0.0]]) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), fur); t.position.set(x, 0.43, z); t.scale.y = 0.6; g.add(t); }   // Fellzipfel
  for (const x of [-0.17, 0.17]) g.add(tube([[0, 0.3, 0.0], [0, 0.65, -0.1], [0, 0.95, -0.28], [0, 1.02, -0.45]], 0.024, wood, x));   // gebogene Griffholme
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 7), dark); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.02, -0.45); g.add(bar);
  mergeStatic(g); return g;
}

// Plätze suchen: leicht geneigte, freie Stellen im Umland mit freiem Auslauf bergab. clear(x, z, m) / solidAt kommen aus world.js (wie bei den Schneewellen).
export function planKicksleds({ heightAt, clear, solidAt, avoid = [], want = 2 }) {
  const far = (x, z, d) => avoid.every((a) => Math.hypot(a.x - x, a.z - z) >= a.r + d), out = [], cand = [];
  const grad = (x, z) => { const e = 1.5; return [(heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)]; };
  for (let x = -90; x <= 90; x += 2) for (let z = -90; z <= 90; z += 2) {
    const r = Math.hypot(x, z); if (r < 47 || r > 86 || !far(x, z, 3)) continue;
    const [gx, gz] = grad(x, z), s = Math.hypot(gx, gz); if (s < 0.04 || s > 0.3) continue;
    const dx = -gx / s, dz = -gz / s;   // bergab
    if (!clear(x, z, 1.6) || solidAt(x, z)) continue;
    let ok = true; for (const d of [3, 6, 9, 12, 15]) { const px = x + dx * d, pz = z + dz * d; if (Math.hypot(px, pz) > 91 || !far(px, pz, 1.5) || !clear(px, pz, 1.4) || solidAt(px, pz)) { ok = false; break; } }
    if (ok) cand.push({ x, z, dx, dz, s: Math.abs(s - 0.12) * 20 + Math.abs(r - 58) * 0.1 });
  }
  cand.sort((a, b) => a.s - b.s || a.x - b.x || a.z - b.z);
  for (const c of cand) { if (out.length >= want) break; if (out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) >= 24)) { out.push(c); avoid.push({ x: c.x, z: c.z, r: 4 }); } }
  return out;
}

export function createKicksleds({ scene, camera, player, things, block, audio, puff, heightAt, sites, setPrompt, onThing, canStart, onStart, steer, fwd, esc, collide }) {
  const S = { on: false, cur: null, v: 0, h: 0, pushes: 0, idle: 0, snd: 0, top: 0, dist: 0 };
  const list = sites.map((p, i) => {
    const grp = buildKicksled(), h = Math.atan2(p.dx, p.dz); grp.position.set(p.x, heightAt(p.x, p.z), p.z); grp.rotation.y = h; scene.add(grp);
    const blk = block(p.x, p.z, 0.5);
    const it = { p, grp, blk, h, thing: null };
    it.thing = { x: p.x, z: p.z, see: { x: p.x, z: p.z }, w: 0.9, r: 2.3, label: '🛷 Schiebeschlitten fahren', action: () => mount(it) }; things.push(it.thing);
    return it;
  });
  // Anschieben = Vorwärts (W / ↑ / Joystick nach vorn), Absteigen = E bzw. Knopf, immer
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const offT = { label: '🛑 Absteigen', action: () => dismount() };
  const hintT = { label: touch ? '🛑 Absteigen · Joystick nach vorn zum Anschieben' : '🛑 Absteigen (E) · Vorwärts (W / ↑) zum Anschieben', action: () => dismount() };
  let shown = null;
  const prompt = (t) => { if (shown !== t) { shown = t; setPrompt(t); } };

  function mount(it) {
    if (S.on || !canStart()) return;
    onStart(); S.on = true; S.cur = it; S.h = it.h; S.v = 0; S.pushes = 0; S.idle = 0; S.snd = 0; S.top = 0; S.dist = 0; S.hint = 6; S.fwd = 0; S.rep = 0;
    it.blk.r = 0; it.thing.x = 1e5;   // man sitzt ja drin
    player.x = it.p.x; player.z = it.p.z; player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0; player.pitch = -0.2; player.yaw = S.h + Math.PI;
    shown = null; prompt(hintT); onThing?.('kicksled-start');
  }
  function push() {
    if (!S.on) return; S.v = Math.min(5.5, S.v + 2.4); S.pushes++; S.idle = 0; audio?.step?.(1);
  }
  function dismount(quiet = false) {
    if (!S.on) return; const it = S.cur, d = S.dist; S.on = false; S.cur = null;
    const lx = Math.cos(S.h), lz = -Math.sin(S.h);
    if (!quiet) { player.x += lx * 1.2; player.z += lz * 1.2; }
    player.pitch = -0.05; player.vx = player.vz = 0;
    if (!quiet) collide?.();
    it.blk.r = 0.5; move(list.indexOf(it), { x: it.grp.position.x, z: it.grp.position.z, dx: Math.sin(S.h), dz: Math.cos(S.h) });   // er bleibt stehen, wo man abgestiegen ist
    prompt(null); shown = null; if (!quiet) onThing?.('kicksled-end', { dist: Math.round(d), top: +S.top.toFixed(1) });
  }

  function update(dt, blocked) {
    if (!S.on) return;
    if (esc()) { dismount(); return; }
    if (blocked) return;
    const it = S.cur, g = it.grp;
    // Vorwärts-Eingabe: steigende Flanke oder Wiederholung alle 0,45 s = ein Anschieben
    const f = fwd?.() > 0.5; S.rep -= dt;
    if (f && (!S.fwd || S.rep <= 0)) { push(); S.rep = 0.45; } S.fwd = f;
    const st = steer(); S.h -= st * 0.95 * Math.min(1, 0.35 + S.v / 4) * dt;   // links/rechts lenken; im Stand kaum
    const fx = Math.sin(S.h), fz = Math.cos(S.h), px = player.x, pz = player.z;
    const slope = (heightAt(px - fx * 0.8, pz - fz * 0.8) - heightAt(px + fx * 0.8, pz + fz * 0.8)) / 1.6;   // > 0 = bergab in Fahrtrichtung
    S.v = Math.max(0, S.v + (slope * 9.5 - 0.4 - 0.05 * S.v) * dt); if (S.v > 13) S.v = 13;
    S.idle += dt; if (S.v > S.top) S.top = S.v;
    const ox = player.x, oz = player.z; player.x += fx * S.v * dt; player.z += fz * S.v * dt;
    collide?.(); const moved = Math.hypot(player.x - (ox + fx * S.v * dt), player.z - (oz + fz * S.v * dt));
    if (moved > 0.02) { S.v *= 0.5; audio?.thud?.(0.5); }
    S.dist += Math.hypot(player.x - ox, player.z - oz);
    const r = Math.hypot(player.x, player.z); if (r > 92) { player.x *= 92 / r; player.z *= 92 / r; S.v *= 0.5; }
    const y = heightAt(player.x, player.z); g.position.set(player.x, y, player.z); g.rotation.y = S.h;
    player.y = y + 0.82 + Math.sin(S.dist * 2.2) * 0.012 * Math.min(1, S.v / 4); player.yaw = S.h + Math.PI; player.pitch = -0.2;
    camera.position.set(player.x - fx * 0.05, player.y, player.z - fz * 0.05); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    if (S.v > 1.5) { S.snd -= dt; if (S.snd < 0) { S.snd = Math.max(0.16, 0.5 - S.v * 0.03); audio?.whoosh?.(); } }
    S.hint -= dt; prompt(S.hint > 0 ? hintT : offT);   // Hinweis kurz nach dem Aufsteigen, danach nur "Absteigen"
    // nach kurzer Zeit ohne Anschieben im Stand oder am Ende der Fahrt steigt man von selbst ab
    if ((S.pushes === 0 && S.idle > 7) || (S.pushes > 0 && S.v < 0.25 && S.idle > 1.2)) dismount();
  }
  // Schlitten i an einen festen Platz umstellen ({ x, z, dx, dz = Blick- und Startrichtung })
  const places = sites.map((p) => ({ x: p.x, z: p.z }));
  function move(i, p) {
    const it = list[i]; if (!it || S.cur === it) return;
    it.p = p; it.h = Math.atan2(p.dx, p.dz); it.grp.position.set(p.x, heightAt(p.x, p.z), p.z); it.grp.rotation.y = it.h;
    it.blk.x = p.x; it.blk.z = p.z; Object.assign(it.thing, { x: p.x, z: p.z, see: { x: p.x, z: p.z } }); places[i] = { x: p.x, z: p.z };
  }
  return { get on() { return S.on; }, update, stop: (quiet) => dismount(!!quiet), push, move, info: () => ({ n: list.length, on: S.on, v: S.v, sites: places.map((p) => ({ ...p })) }), sites: places };
}
