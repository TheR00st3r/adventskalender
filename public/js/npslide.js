// Die große Rutsche selbst herunterrutschen: Der Korblift (nplift.js) bringt einen hinauf zum Haus des Weihnachtsmanns, dann geht es durch
// die Schleifen, hinten durch die Klappe in den Geschenkkasten und vorn wieder hinaus. A/D lenken in der Rinne (Sterne einsammeln),
// W macht schneller, S bremst, Maus/Wischen schaut umher, Esc bricht ab. Geführt wie die anderen Mitmach-Spiele von northpole.js.
import * as THREE from 'three';
import { fmtTime } from './huskyrun.js';
import { LIFT, SLIDEHOUSE as BOX } from './nplift.js';
import { createGhost } from './wettkampf.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const inBox = (x, z) => ({ x: BOX.x + Math.cos(BOX.ry) * x + Math.sin(BOX.ry) * z, z: BOX.z - Math.sin(BOX.ry) * x + Math.cos(BOX.ry) * z });   // Kasten: +z = vorn hinaus
// Einstieg am Korblift und der Platz vor dem Kasten, an dem man wieder herauskommt (Nordpol-Koordinaten)
export const SLIDE_SPOT = { ...LIFT.spot, tx: LIFT.x, tz: LIFT.z, end: { ...inBox(0, 3.7), yaw: BOX.ry - Math.PI } };
const FROM = 3;   // so weit unterhalb des Einstiegs geht es los: die Hauswand liegt dann im Rücken
const STARS = 18, LANES = [0, -0.5, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, -0.5, 0];

// Weicher Kameraflug von der jetzigen Stelle zu einem Ziel – statt Überblendung oder Sprung. step(dt) liefert true, wenn man angekommen ist.
const ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function makeGlide(camera, { to, yaw, pitch = 0, dur = 1.6, lift = 2, c1, c2, via }) {
  const p0 = camera.position.clone(), yaw0 = camera.rotation.y, pitch0 = camera.rotation.x, roll0 = camera.rotation.z, mid = via ? via.yaw : yaw;
  const path = new THREE.CubicBezierCurve3(p0, c1 || p0.clone().add(new THREE.Vector3(0, lift, 0)), c2 || to.clone().add(new THREE.Vector3(0, lift, 0)), to);
  let t = 0;
  return {
    step(dt, lookYaw = 0, lookPitch = 0) {
      t += dt; const k = clamp(t / dur, 0, 1), e = k * k * k * (k * (k * 6 - 15) + 10);
      path.getPoint(e, camera.position);
      let y = yaw0 + angDiff(yaw0, mid) * ss(k, 0, via ? 0.4 : 0.85), p = pitch0 + ((via ? via.pitch : pitch) - pitch0) * ss(k, 0, via ? 0.4 : 0.85);
      if (via) { y += angDiff(y, yaw) * ss(k, 0.52, 1); p += (pitch - p) * ss(k, 0.52, 1); }
      camera.rotation.order = 'YXZ'; camera.rotation.set(p + lookPitch * k, y + lookYaw * k, roll0 * (1 - ss(k, 0, 0.5)));
      return k >= 1;
    },
  };
}

export function createSlide(env) {
  const { scene, OX, player, camera, audio, say, onThing, glow, land, elf, touch } = env;
  let glide = null;
  const ghost = createGhost(scene, camera);
  const S = { on: false, phase: null, zoom: 0, t: 0, s: 0, v: 0, x: 0, time: 0, stars: 0, yaw: 0, snd: 0, record: false };
  const rd = () => { try { return JSON.parse(localStorage.getItem('npslide') || 'null') || {}; } catch { return {}; } };
  const wr = (o) => { try { localStorage.setItem('npslide', JSON.stringify(o)); } catch { /* egal */ } };
  const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let curve = null, len = 1; const stars = [];
  function frame(u) { curve.getPointAt(clamp(u, 0, 1), _p); curve.getTangentAt(clamp(u, 0.001, 0.999), _t); _r.crossVectors(_t, UP).normalize(); }

  function makeStars() {
    if (stars.length) return;
    const shape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.09 : 0.21; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe46a).multiplyScalar(1.5), fog: false });
    for (let i = 0; i < STARS; i++) {
      const m = new THREE.Mesh(geo, mat), g = glow(0xffe9a0, 0.55, 0.9); g.material.fog = false; m.add(g);
      const u = 0.075 + i * (0.86 / (STARS - 1)); frame(u); m.position.copy(_p).addScaledVector(_r, LANES[i]); m.position.y += 0.55; m.visible = false; scene.add(m);
      stars.push({ m, u, x: LANES[i], got: false });
    }
  }

  const rideYaw = () => Math.atan2(-_t.x, -_t.z), ridePitch = () => -0.16 + Math.asin(clamp(_t.y, -0.9, 0.9)) * 0.8;
  function start() {
    if (S.on) return false; curve = land.slideCurve(); if (!curve) return false;
    len = curve.getLength(); makeStars();
    Object.assign(S, { on: true, phase: 'go', t: 0, s: FROM, v: 4, x: 0, time: 0, stars: 0, record: false, snd: 0, said: false, again: !!rd().up });
    document.body.classList.add('npslide'); land.showSliders(false); for (const s of stars) { s.got = false; s.m.visible = true; }
    player.yaw = 0; player.pitch = 0; land.lift.board();
    glide = makeGlide(camera, { to: land.lift.eye(new THREE.Vector3()), yaw: land.lift.yaw, pitch: 0.1, dur: 1.5, lift: 0.5 });
    audio?.step?.(1); say(elf(), 'Einsteigen, bitte! Der Korb bringt dich hinauf – und runter geht es von allein. 🧺'); onThing?.('slide-start', { best: rd().time || 0 });
    return true;
  }
  const home = () => { const e = SLIDE_SPOT.end; return { x: OX + e.x, z: e.z, yaw: e.yaw }; };
  function restore() {
    document.body.classList.remove('npslide'); land.showSliders(true); land.lift.leave(); for (const s of stars) s.m.visible = false;
    const h = home(); player.x = h.x; player.z = h.z; player.y = 1.65; player.yaw = h.yaw; player.pitch = 0.02; player.vx = player.vz = 0;
    camera.position.set(player.x, player.y, player.z); camera.rotation.set(player.pitch, player.yaw, 0);
  }
  // Abbrechen (Esc): aus Korb oder Rinne im Bogen hinunter vor den Kasten
  function hopOff() {
    const h = home(), to = new THREE.Vector3(h.x, 1.65, h.z), dist = camera.position.distanceTo(to), lift = Math.min(9, 3.4 + dist * 0.08);
    glide = makeGlide(camera, { to, yaw: h.yaw, pitch: 0.02, dur: clamp(1.5 + dist / 60, 1.7, 3.4), lift });
    player.yaw = 0; player.pitch = 0; for (const s of stars) s.m.visible = false; audio?.whoosh?.();
  }
  function stop(quiet = false) {
    if (!S.on) return;
    ghost.drop(); if (quiet) { S.on = false; S.phase = null; glide = null; restore(); return; }
    if (S.phase === 'out' || S.phase === 'box') return;
    land.lift.leave(); next('out'); hopOff(); onThing?.('slide-quit');
  }
  function next(p) { S.phase = p; S.t = 0; }

  // ---------- Streifenvorhänge am Kasten (schwingen, wenn etwas hindurchrutscht) und Papierschnipsel ----------
  const curtains = [{ z: -1.36, w: 2.16, top: 2.46, h: 1.5, n: 9 }, { z: 1.36, w: 1.86, top: 2.3, h: 1.95, n: 8 }].map((c) => {
    const p = inBox(0, c.z), g = new THREE.Group(), w = c.w / c.n, geo = new THREE.PlaneGeometry(w * 1.04, c.h).translate(0, -c.h / 2, 0); g.position.set(OX + p.x, c.top, p.z); g.rotation.y = BOX.ry; scene.add(g);
    const m = [0xd22d38, 0xfbf3e2].map((col) => new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide, emissive: new THREE.Color(col).multiplyScalar(0.34) }));
    const strips = Array.from({ length: c.n }, (_, i) => { const o = new THREE.Mesh(geo, m[i % 2]); o.position.x = (i + 0.5) * w - c.w / 2; g.add(o); return o; });
    return { strips, push: 0, t: 0 };
  });
  const part = (i, k) => { const c = curtains[i]; if (c.push < 0.3) c.t = 0; c.push = Math.max(c.push, k); };
  let bits = null; const _o = new THREE.Object3D(), _c = new THREE.Color();
  function burst() {
    if (!bits) { bits = { m: new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.075), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 70), p: [] }; bits.m.frustumCulled = false; scene.add(bits.m); for (let i = 0; i < 70; i++) bits.m.setColorAt(i, _c.set([0xff5a4a, 0xffd25a, 0x5ad2ff, 0x7dff8a, 0xff8ad8, 0xffffff][i % 6])); }
    const a = inBox(0, 1.2), sn = Math.sin(BOX.ry), cs = Math.cos(BOX.ry); bits.m.visible = true; bits.t = 0;
    bits.p = Array.from({ length: 70 }, () => { const f = 1.6 + Math.random() * 3.6, l = (Math.random() - 0.5) * 3.4; return { x: OX + a.x + cs * l * 0.2, y: 0.5 + Math.random() * 1.4, z: a.z - sn * l * 0.2, vx: sn * f + cs * l, vz: cs * f - sn * l, vy: 1.2 + Math.random() * 3, r: Math.random() * 6 }; });
  }
  function tick(t, dt) {   // jedes Bild, auch wenn niemand rutscht
    if (!S.on) for (const s of land.sliders) if (s.u > 0.985) part(0, 0.9);
    for (const c of curtains) {
      c.t += dt; c.push *= Math.exp(-1.5 * dt); if (c.push < 0.004 && !c.moved) continue; c.moved = c.push >= 0.004;
      c.strips.forEach((o, i) => { o.rotation.x = -c.push * Math.min(1, c.t * 9) * (c.t < 0.35 ? 1 : Math.cos((c.t - 0.35) * 6 + (i % 3) * 0.25)) * (1 - 0.08 * Math.abs(i - c.strips.length / 2)); });
    }
    if (bits?.m.visible) {
      bits.t += dt; const k = Math.min(1, Math.max(0, 3.2 - bits.t));
      bits.p.forEach((b, i) => { b.vy = Math.max(-0.9, b.vy - 5 * dt); b.vx *= 1 - 1.1 * dt; b.vz *= 1 - 1.1 * dt; if (b.y > 0.04) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 7; } _o.position.set(b.x, b.y, b.z); _o.rotation.set(b.r, b.r * 0.7 + i, b.r * 0.4); _o.scale.setScalar(k + 0.001); _o.updateMatrix(); bits.m.setMatrixAt(i, _o.matrix); });
      bits.m.instanceMatrix.needsUpdate = true; if (k <= 0) bits.m.visible = false;
    }
  }
  // Aus dem Korb in die Rinne; wer schon einmal oben war, darf die Fahrt überspringen (hoher Bogen, damit der Berg nicht im Weg ist)
  function toChute(dur, up) {
    land.lift.leave(); next('hop'); S.said = false; frame(FROM / len); S.yaw = rideYaw(); player.yaw = 0; player.pitch = 0;
    const to = _p.clone(); to.y += 1.08; glide = makeGlide(camera, { to, yaw: S.yaw, pitch: ridePitch(), dur, lift: up }); audio?.step?.(1);
  }
  const canSkip = () => S.on && S.again && (S.phase === 'go' || S.phase === 'lift');
  function skip() { if (canSkip()) { audio?.whoosh?.(); toChute(2.2, 14); } }
  // Durch den Kasten: vom Ende der Rinne weiter, zwischen den Päckchen hindurch, vorn hinaus und auf die Füße
  function intoBox() {
    const h = home(), a = inBox(S.x * 0.6, 0), b = inBox(0, 1.7);
    S.path = new THREE.CatmullRomCurve3([camera.position.clone(), new THREE.Vector3(OX + a.x, 1.62, a.z), new THREE.Vector3(OX + b.x, 1.42, b.z), new THREE.Vector3(h.x, 1.65, h.z)]);
    S.dur = clamp(2 * S.path.getLength() / S.v, 1.5, 2.4); S.from = { yaw: S.yaw, pitch: camera.rotation.x - player.pitch, roll: camera.rotation.z }; S.out = false; part(0, 1.35); audio?.whoosh?.();
  }
  function follow() { player.x = camera.position.x; player.y = camera.position.y; player.z = camera.position.z; }
  function view(dt) {
    frame(S.s / len);
    S.yaw += angDiff(S.yaw, Math.atan2(-_t.x, -_t.z)) * Math.min(1, dt * 6);
    player.yaw = clamp(player.yaw, -1.8, 1.8); player.pitch = clamp(player.pitch, -0.8, 0.7);
    camera.position.copy(_p).addScaledVector(_r, S.x); camera.position.y += 1.08;
    camera.rotation.order = 'YXZ'; camera.rotation.set(-0.16 + Math.asin(clamp(_t.y, -0.9, 0.9)) * 0.8 + player.pitch, S.yaw + player.yaw, -S.x * 0.13);
    player.x = camera.position.x; player.y = camera.position.y; player.z = camera.position.z;
  }

  function update(dt, kf, ks, joy, blocked) {
    if (!S.on) return;
    if (blocked) { if (S.phase === 'count' || S.phase === 'ride') view(0); return; }
    S.t += dt; const t = S.t, lift = land.lift;
    if (S.phase === 'go' || S.phase === 'hop' || S.phase === 'out') {
      player.yaw = clamp(player.yaw, -1.4, 1.4); player.pitch = clamp(player.pitch, -0.7, 0.7); const look = S.phase !== 'out';
      const there = glide.step(dt, look ? player.yaw : 0, look ? player.pitch : 0); follow();
      if (!there) return;
      glide = null;
      if (S.phase === 'go') { lift.go(); audio?.bells?.(0.6); next('lift'); return; }
      if (S.phase === 'hop') { next('count'); return; }
      S.on = false; S.phase = null; restore(); return;
    }
    if (S.phase === 'lift') {   // im Korb: umschauen wie man mag, W beeilt sich
      lift.step(dt, (kf || joy.y) > 0.2 ? 1.8 : 1);
      player.yaw = clamp(player.yaw, -3.1, 3.1); player.pitch = clamp(player.pitch, -0.9, 0.7);
      lift.eye(camera.position); camera.rotation.order = 'YXZ'; camera.rotation.set(0.1 * (1 - Math.min(1, t / 6)) - 0.02 + player.pitch, lift.yaw + player.yaw, Math.sin(t * 0.9) * 0.012); follow();
      if (!S.said && t > 5) { S.said = true; say(elf(), 'Dreh dich mal um: Von da oben sieht man alles!'); }
      if (lift.done) { wr({ ...rd(), up: true }); toChute(1.7, 1.1); }
      return;
    }
    if (S.phase === 'box') {
      const k = clamp(t / S.dur, 0, 1), e = 1 - (1 - k) ** 2;
      S.path.getPointAt(e, camera.position); follow(); player.yaw *= Math.exp(-6 * dt); player.pitch *= Math.exp(-6 * dt);
      const yaw = S.from.yaw + angDiff(S.from.yaw, home().yaw) * ss(k, 0, 0.3);
      camera.rotation.set(S.from.pitch + (0.02 - S.from.pitch) * ss(k, 0, 0.5) + player.pitch, yaw + player.yaw, S.from.roll * (1 - ss(k, 0, 0.4)));
      if (!S.out && e > 0.32) { S.out = true; part(1, 1.35); burst(); audio?.pop?.(); audio?.magic?.(); }
      if (k < 1) return;
      const best = S.best; S.on = false; S.phase = null; restore(); onThing?.('slide-end', { time: S.time, stars: S.stars, of: STARS, best, record: S.record });
      return;
    }
    if (S.phase === 'count') { view(dt); if (t >= 2.2) { ghost.begin('rutsche'); S.zoom = 0; next('ride'); audio?.whoosh?.(); } return; }
    if (S.phase === 'ride') {
      const kb = Math.hypot(kf, ks) > 0, gas = kb ? kf : joy.y, side = kb ? ks : joy.x;
      frame(S.s / len);
      S.v = clamp(S.v + (-_t.y * 15 + (gas > 0.2 ? 3.5 : gas < -0.2 ? -6 : 0) + 0.9 - S.v * 0.24) * dt + S.zoom * dt, 4, 17 + S.zoom); S.zoom = Math.max(0, S.zoom - 0.9 * dt);
      S.s += S.v * dt; S.time += dt;
      S.x = clamp(S.x + side * dt * 1.9, -0.55, 0.55);
      for (const s of stars) { if (s.got) continue; s.m.rotation.y += dt * 3; if (Math.abs(s.u * len - S.s) < 0.9 && Math.abs(s.x - S.x) < 0.33) { s.got = true; s.m.visible = false; S.stars++; S.zoom = Math.min(6, S.zoom + 1.5); audio?.pop?.(); } }   // jeder Stern gibt Schwung über das sonstige Höchsttempo hinaus
      ghost.step(S.time, _p.x + _r.x * S.x, _p.y + _r.y * S.x, _p.z + _r.z * S.x);
      S.snd -= dt; if (S.snd <= 0) { S.snd = 0.45; audio?.skate?.(Math.min(1, S.v / 14)); }
      view(dt);
      if (S.s >= len - 0.4) {
        ghost.end(S.time); const best = rd(); S.record = !best.time || S.time < best.time; S.best = S.record ? S.time : best.time;
        wr({ ...best, time: S.best, stars: Math.max(S.stars, best.stars | 0), n: (best.n | 0) + 1 });
        next('box'); intoBox();
      }
      return;
    }
  }

  return {
    start, stop, update, tick,
    get on() { return S.on; }, get tp() { return { kind: 'slide', phase: S.phase, yaw: S.phase === 'lift' ? land.lift.yaw + Math.PI : S.yaw + Math.PI, roll: S.x, v: S.v }; }, get prompt() { return canSkip() ? S.act ||= { label: '⏩ Gleich nach oben', action: skip } : null; },
    key: (code) => { if (canSkip() && (code === 'KeyE' || code === 'Space' || code === 'KeyF')) { skip(); return true; } return false; },
    hud: () => S.phase === 'go' ? '🧺 Einsteigen …' : S.phase === 'lift' ? '🧺 Mit dem Korblift hinauf' + (touch ? ' · wischen = umschauen · Joystick vor = schneller' : ' · Maus = umschauen · W schneller · Esc = abbrechen') : S.phase === 'hop' ? '🛝 Hinein in die Rutsche …' : S.phase === 'out' ? '🛝 Hopp – und raus!' : S.phase === 'box' ? '🎁 Durch den Geschenkkasten …' : '🛝 Rutsche · ⭐ ' + S.stars + '/' + STARS + ' · ' + fmtTime(S.time) + (S.phase === 'count' ? ' · Festhalten – ' + Math.max(1, Math.ceil(2.2 - S.t)) + ' …' : touch ? ' · Joystick: lenken, vor = schneller' : ' · A/D lenken, W schneller, S bremsen · Esc = abbrechen'),
    info: () => ({ on: S.on, phase: S.phase, s: S.s, len, v: S.v, x: S.x, stars: S.stars, time: S.time, record: S.record, next: stars.find((o) => !o.got && o.u * len > S.s + 0.5)?.x ?? 0, zoom: S.zoom, ghost: ghost.info(), lift: land.lift.info() }),
  };
}
