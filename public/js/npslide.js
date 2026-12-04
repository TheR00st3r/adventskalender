// Die große Rutsche selbst herunterrutschen: An der Treppe unten trägt einen ein Wichtelzauber hinauf zum Haus des Weihnachtsmanns,
// dann geht es durch die Schleifen bis in den orangen Kasten neben der Werkstatt. A/D lenken in der Rinne (Sterne einsammeln),
// W macht schneller, S bremst, Maus/Wischen schaut umher, Esc bricht ab. Geführt wie die anderen Mitmach-Spiele von northpole.js.
import * as THREE from 'three';
import { fmtTime } from './huskyrun.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// Fuß der Treppe am Rutschenkasten (Nordpol-Koordinaten): dort steht man zum Losrutschen und kommt wieder an
export const SLIDE_SPOT = { x: -12.3, z: -12.8, tx: -13.1, tz: -14.2, end: { x: -11.6, z: -11.6 } };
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
  const S = { on: false, phase: null, t: 0, s: 0, v: 0, x: 0, time: 0, stars: 0, yaw: 0, snd: 0, record: false };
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
    Object.assign(S, { on: true, phase: 'go', t: 0, s: FROM, v: 4, x: 0, time: 0, stars: 0, record: false, snd: 0 });
    document.body.classList.add('npslide'); land.showSliders(false); for (const s of stars) { s.got = false; s.m.visible = true; }
    player.yaw = 0; player.pitch = 0; frame(FROM / len); S.yaw = rideYaw();
    // Der Wichtelzauber hebt einen sichtbar hinauf: erst hoch über den Platz, dann von hinten an den Einstieg heran (am Haus vorbei)
    const to = _p.clone(); to.y += 1.08;
    const c1 = camera.position.clone().add(new THREE.Vector3(1, 19, 4)), c2 = to.clone().addScaledVector(_t, -6); c2.y += 9; c2.z += 12;
    glide = makeGlide(camera, { to, yaw: S.yaw, pitch: ridePitch(), dur: 3.8, c1, c2, via: { yaw: Math.atan2(-(to.x - camera.position.x), -(to.z - camera.position.z)), pitch: 0.12 } });
    audio?.magic?.(); say(elf(), 'Halt still – ein bisschen Wichtelzauber, und du bist oben! ✨'); onThing?.('slide-start', { best: rd().time || 0 });
    return true;
  }
  const home = () => { const e = SLIDE_SPOT.end; return { x: OX + e.x, z: e.z, yaw: Math.atan2(-(SLIDE_SPOT.tx - e.x), -(SLIDE_SPOT.tz - e.z)) }; };
  function restore() {
    document.body.classList.remove('npslide'); land.showSliders(true); for (const s of stars) s.m.visible = false;
    const h = home(); player.x = h.x; player.z = h.z; player.y = 1.65; player.yaw = h.yaw; player.pitch = 0.02; player.vx = player.vz = 0;
    camera.position.set(player.x, player.y, player.z); camera.rotation.set(player.pitch, player.yaw, 0);
  }
  // Aussteigen: in hohem Bogen aus der Rinne vor den Rutschenkasten hüpfen (beim Abbrechen von weiter oben entsprechend länger)
  function hopOff() {
    const h = home(), to = new THREE.Vector3(h.x, 1.65, h.z), dist = camera.position.distanceTo(to), lift = Math.min(9, 3.4 + dist * 0.08);
    glide = makeGlide(camera, { to, yaw: h.yaw, pitch: 0.02, dur: clamp(1.5 + dist / 60, 1.7, 3.4), lift });
    player.yaw = 0; player.pitch = 0; for (const s of stars) s.m.visible = false; audio?.whoosh?.();
  }
  function stop(quiet = false) {
    if (!S.on) return;
    if (quiet) { S.on = false; S.phase = null; glide = null; restore(); return; }
    if (S.phase === 'out') return;
    S.quit = true; next('out'); hopOff(); onThing?.('slide-quit');
  }
  function next(p) { S.phase = p; S.t = 0; }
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
    S.t += dt; const t = S.t;
    if (S.phase === 'go' || S.phase === 'out') {
      player.yaw = clamp(player.yaw, -1.4, 1.4); player.pitch = clamp(player.pitch, -0.7, 0.7);
      const there = glide.step(dt, S.phase === 'go' ? player.yaw : 0, S.phase === 'go' ? player.pitch : 0); follow();
      if (!there) return;
      glide = null;
      if (S.phase === 'go') { next('count'); return; }
      S.on = false; S.phase = null; restore();
      if (!S.quit) { const b = rd(); onThing?.('slide-end', { time: S.time, stars: S.stars, of: STARS, best: b.time, record: S.record }); }
      return;
    }
    if (S.phase === 'count') { view(dt); if (t >= 2.2) { next('ride'); audio?.whoosh?.(); } return; }
    if (S.phase === 'ride') {
      const kb = Math.hypot(kf, ks) > 0, gas = kb ? kf : joy.y, side = kb ? ks : joy.x;
      frame(S.s / len);
      S.v = clamp(S.v + (-_t.y * 15 + (gas > 0.2 ? 3.5 : gas < -0.2 ? -6 : 0) + 0.9 - S.v * 0.24) * dt, 4, 17);
      S.s += S.v * dt; S.time += dt;
      S.x = clamp(S.x + side * dt * 1.9, -0.55, 0.55);
      for (const s of stars) { if (s.got) continue; s.m.rotation.y += dt * 3; if (Math.abs(s.u * len - S.s) < 0.9 && Math.abs(s.x - S.x) < 0.33) { s.got = true; s.m.visible = false; S.stars++; audio?.pop?.(); } }
      S.snd -= dt; if (S.snd <= 0) { S.snd = 0.45; audio?.skate?.(Math.min(1, S.v / 14)); }
      view(dt);
      if (S.s >= len - 3.2) {
        const best = rd(); S.record = !best.time || S.time < best.time;
        wr({ time: S.record ? S.time : best.time, stars: Math.max(S.stars, best.stars | 0), n: (best.n | 0) + 1 });
        S.quit = false; next('out'); hopOff();
      }
      return;
    }
  }

  return {
    start, stop, update,
    get on() { return S.on; }, get prompt() { return null; },
    hud: () => S.phase === 'go' ? '✨ Ein Wichtelzauber trägt dich hinauf …' : S.phase === 'out' ? '🛝 Hopp – und raus!' : '🛝 Rutsche · ⭐ ' + S.stars + '/' + STARS + ' · ' + fmtTime(S.time) + (S.phase === 'count' ? ' · Festhalten – ' + Math.max(1, Math.ceil(2.2 - S.t)) + ' …' : touch ? ' · Joystick: lenken, vor = schneller' : ' · A/D lenken, W schneller, S bremsen · Esc = abbrechen'),
    info: () => ({ on: S.on, phase: S.phase, s: S.s, len, v: S.v, x: S.x, stars: S.stars, time: S.time, record: S.record }),
  };
}
