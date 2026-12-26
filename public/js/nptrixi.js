// Elfenflug mit Trixi: etwas Elfenstaub, und man schwebt hinter ihr her eine Runde um die Glaskuppel – hoch genug, um in die Werkstatt,
// auf die Startbahn und zum Haus des Weihnachtsmanns zu schauen. Maus/Wischen schaut umher, Esc schwebt hinab.
// Geführt wie die anderen Mitmach-Spiele von northpole.js. Lokale Koordinaten (x + OX in der Welt).
import * as THREE from 'three';
import { makeGlide } from './npslide.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const TRIXI_SPOT = { x: 8.4, z: -5.4 };   // funkelnder Kreis neben Trixi: hier startet und endet der Flug
const C = { x: 0, z: -27 }, T = 26, R = 20, H = 13.2;

export function createTrixiFlight(env) {
  const { scene, OX, player, camera, audio, say, onThing, glow, cast, sparkle, touch } = env;
  const S = { on: false, t: 0, yaw: 0, th: 0, r: R, y0: 1.65, said: 0 };
  let marker = null, down = null; const motes = [];
  function build() {
    marker = new THREE.Group(); marker.position.set(OX + TRIXI_SPOT.x, 0, TRIXI_SPOT.z); scene.add(marker);
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.82, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd9f0, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    disc.position.y = 0.05; marker.add(disc);
    for (let i = 0; i < 14; i++) { const s = glow([0xffd9f0, 0xffe46a, 0x8affa0, 0xff9ae0][i % 4], 0.8, 0.2); marker.add(s); motes.push({ s, u: i / 14, a: i * 2.4 }); }
  }
  const lines = [[0.05, 'Halt dich fest – nein, brauchst du nicht. Der Elfenstaub macht das!'], [0.3, 'Schau, da unten wird noch fleißig gewerkelt!'], [0.55, 'Und da oben wohnt der Chef. Die Rutsche ist übrigens meine Abkürzung.'], [0.8, 'Gleich landen wir. Knie locker lassen!']];
  const radius = (u) => S.r + (R - S.r) * (ss(u, 0, 0.18) - ss(u, 0.82, 1));
  const height = (u) => S.y0 + (H - S.y0) * (ss(u, 0, 0.2) - ss(u, 0.8, 1)) + Math.sin(u * 40) * 0.18 * ss(u, 0.15, 0.3) * (1 - ss(u, 0.7, 0.85));
  const lap = (u) => S.th - Math.PI * 2 * (u * 0.7 + 0.3 * ss(u, 0, 1));   // erst nach Westen, an der Rutsche vorbei, hinten herum
  const point = (u, out) => { const a = lap(u), r = radius(u); return out.set(OX + C.x + Math.sin(a) * r, height(u), C.z + Math.cos(a) * r); };
  const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3();
  const trixi = () => cast.get('Trixi');

  function start() {
    if (S.on || !trixi()) return false;
    const dx = player.x - OX - C.x, dz = player.z - C.z;
    down = null; Object.assign(S, { on: true, done: false, t: 0, th: Math.atan2(dx, dz), r: Math.hypot(dx, dz), y0: player.y, said: 0, home: { x: player.x, z: player.z } });
    point(0.04, _q); S.yaw = Math.atan2(-(_q.x - player.x), -(_q.z - player.z)); player.yaw = 0; player.pitch = 0;
    trixi().away = true; document.body.classList.add('npfly'); audio?.magic?.(); onThing?.('trixi-start');
    return true;
  }
  const homeYaw = () => { const c = trixi(); return Math.atan2(-(OX + c.x - S.home.x), -(c.z - S.home.z)); };
  function land(quiet) {
    S.on = false; down = null; document.body.classList.remove('npfly');
    const c = trixi(); c.away = false; c.g.position.set(OX + c.x, 1.2, c.z); c.g.rotation.set(0, c.yaw, 0);
    player.x = S.home.x; player.z = S.home.z; player.y = 1.65; player.yaw = homeYaw(); player.pitch = 0.08; player.vx = player.vz = 0;
    camera.position.set(player.x, player.y, player.z); camera.rotation.set(player.pitch, player.yaw, 0);
    if (!quiet) onThing?.('trixi-end', { done: S.done });
  }
  // Landen ist immer ein weiches Hinabschweben (auch nach Esc); Trixi schwebt mit an ihren Platz
  function descend(done) {
    S.done = done; const to = new THREE.Vector3(S.home.x, 1.65, S.home.z), dist = camera.position.distanceTo(to), lift = done ? 0.4 : Math.min(3, dist * 0.12), dur = clamp(1.8 + dist / 18, 2.2, 3.6);
    const c = trixi(); down = { g: makeGlide(camera, { to, yaw: homeYaw(), pitch: 0.08, dur, lift }), t: 0, dur, from: c.g.position.clone(), rot: c.g.rotation.y };
    player.yaw = 0; player.pitch = 0;
  }
  function stop(quiet = false) { if (!S.on) return; if (quiet) land(true); else if (!down) descend(false); }

  function view(dt) {
    const u = clamp(S.t / T, 0, 1); point(u, _p); point(Math.min(1, u + 0.035), _q);
    // Blick: nach vorn, aber ein gutes Stück zur Kuppel hin
    const mix = 0.55 * ss(u, 0.08, 0.28) * (1 - ss(u, 0.75, 0.95));
    _f.set(_q.x + (OX + C.x - _q.x) * mix, _q.y - 0.2 + (3 - _q.y) * mix, _q.z + (C.z - _q.z) * mix);
    const dx = _f.x - _p.x, dz = _f.z - _p.z, end = ss(u, 0.9, 1);
    const want = Math.hypot(dx, dz) > 0.05 ? Math.atan2(-dx, -dz) : S.yaw; S.yaw += angDiff(S.yaw, want) * Math.min(1, dt * 3.5);
    const pitch = Math.atan2(_f.y - _p.y, Math.max(1, Math.hypot(dx, dz))) * (1 - end);
    player.yaw = clamp(player.yaw, -2.2, 2.2); player.pitch = clamp(player.pitch, -0.9, 0.9);
    camera.position.copy(_p); camera.rotation.order = 'YXZ'; camera.rotation.set(pitch + player.pitch, S.yaw + player.yaw, 0);
    player.x = _p.x; player.y = _p.y; player.z = _p.z;
    // Trixi fliegt schräg voraus
    const c = trixi(), fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), t = S.t;
    c.g.position.set(_p.x + fx * 2.7 - fz * (0.95 + Math.sin(t * 1.3) * 0.25), _p.y + Math.sin(pitch) * 2.7 - 1.15 + Math.sin(t * 2.3) * 0.14, _p.z + fz * 2.7 + fx * (0.95 + Math.sin(t * 1.3) * 0.25));
    c.g.rotation.set(0.35, S.yaw + Math.PI - 0.35 + Math.sin(t * 0.9) * 0.25, 0, 'YXZ');
    if (c.P.legL) { c.P.legL.rotation.x = 0.5 + Math.sin(t * 5) * 0.2; c.P.legR.rotation.x = 0.4 - Math.sin(t * 5) * 0.2; c.P.armL.rotation.x = -0.6; c.P.armR.rotation.z = 1.5 + Math.sin(t * 3) * 0.25; }
    if (Math.random() < dt * 22) sparkle(_s.copy(c.g.position).add(_f.set((Math.random() - 0.5) * 0.4 - fx * 0.3, 0.15, (Math.random() - 0.5) * 0.4 - fz * 0.3)), 1);
  }
  function update(dt, kf, ks, joy, blocked) {
    if (!S.on) return;
    if (blocked) { if (!down) view(0); return; }
    if (down) {
      down.t += dt; const there = down.g.step(dt), k = ss(down.t / down.dur, 0, 1), c = trixi();
      c.g.position.lerpVectors(down.from, _s.set(OX + c.x, 1.2, c.z), k); c.g.rotation.set(0.35 * (1 - k), down.rot + angDiff(down.rot, c.yaw) * k, 0, 'YXZ');
      if (Math.random() < dt * 14) sparkle(_f.copy(c.g.position), 1);
      player.x = camera.position.x; player.y = camera.position.y; player.z = camera.position.z;
      if (there) { if (S.done) audio?.magic?.(); land(false); }
      return;
    }
    S.t += dt; view(dt);
    if (S.said < lines.length && S.t / T >= lines[S.said][0]) { const c = trixi(); say(cast.figureOf(c), lines[S.said][1]); S.said++; audio?.pop?.(); }
    if (S.t >= T * 0.9) descend(true);
  }
  function tick(t, dt) { if (!marker) return; marker.visible = !S.on; for (const m of motes) { m.u = (m.u + dt * 0.35) % 1; m.s.position.set(Math.cos(m.a + t) * 0.7, 0.1 + m.u * 1.5, Math.sin(m.a + t) * 0.7); m.s.material.opacity = (1 - m.u) * 0.85; } }

  return {
    build, tick, start, stop, update,
    get on() { return S.on; }, get tp() { return { kind: 'trixi', yaw: S.yaw + Math.PI }; }, get prompt() { return null; },
    hud: () => '✨ Elfenflug mit Trixi · ' + (touch ? 'wischen = umschauen' : 'Maus = umschauen · Esc = landen'),
    info: () => ({ on: S.on, t: S.t, landing: !!down, y: camera.position.y, x: camera.position.x - OX, z: camera.position.z }),
  };
}
