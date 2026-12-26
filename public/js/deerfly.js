// Rentierflug: Eine Tasse Punsch vom Glühweinstand macht ein Rentier flugfähig. Es trinkt, man steigt auf und steuert selbst (Tempo, lenken,
// steigen/sinken) über Dorf und Umland; am Rand dreht es sanft um. Hinten sprühen Funken, Geschenke lassen sich abwerfen (fallen, landen im Schnee).
// Landen und Absteigen geht jederzeit (sanft, auf freiem Grund); danach fliegt das Rentier allein an seinen Platz zurück.
// Welches Tier fliegt, liefert world.js als „Reittier“: { name, g, h0, parts: { head, legs }, neck?(v), home() -> { x, z, h }, release() }.
// Rechner: W/S Tempo · A/D lenken · Leertaste steigen · Shift sinken · E/F Geschenk · Esc/L landen. Handy: Knüppel + Knöpfe ⬆️ ⬇️ 🎁 🛬 (#fl-pad).
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const V = { min: 3, start: 8, max: 17 };   // m/s
const TOP = 48, EDGE = 96, HARD = 120;      // Gipfelhöhe über Null, ab EDGE dreht es sanft zur Mitte, weiter als HARD geht es nicht
const CLEAR = 2.6;                          // Mindestabstand über Dächern, Bäumen, Boden
const SEAT = [0, 2.2, -0.34];               // Augen des Reiters im Tierraum (über dem Rücken, hinter dem Geweih)
const DUR = { drink: 2.3, mount: 0.9, up: 1.9 };
const GIFT_COL = [0xd22d38, 0x2f6fb3, 0x2d8a5a, 0xe8b13a, 0xc2587a];
const MAX_FALL = 6, MAX_LAND = 10, LAND_LIFE = 75, SPARKS = 200;
const SPARK_COL = [0xffd25a, 0xffb347, 0xff8ac0, 0x8ad8ff, 0xfff0b0];

export function createDeerFly(env) {
  const { scene, camera, player, ground, top, safe, roof, glowTex, puff, audio, say, hearts, onThing, keys, joy, touch, reduced } = env;
  const R = { on: false, phase: null, t: 0, a: null, x: 0, y: 0, z: 0, h: 0, v: 0, vy: 0, steer: 0, roll: 0, pitch: 0, ph: 0, gifts: 0, cool: 0, edge: false, from: null, to: null, takeoff: null, hudT: 0, emit: 0, cup: null, sec: 0 };
  const pad = { climb: 0 };
  const homing = [];
  const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _c = new THREE.Vector3();

  // ---------- Funken (fester Vorrat, nichts wird neu angelegt) ----------
  const sparks = [];
  for (let i = 0; i < SPARKS; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: SPARK_COL[i % SPARK_COL.length], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.visible = false; s.userData = { life: 0, max: 1, v: new THREE.Vector3(), sc: 0.3 }; scene.add(s); sparks.push(s);
  }
  let sparkI = 0;
  function spark(p, vx, vy, vz, life, sc) { const s = sparks[sparkI++ % SPARKS], u = s.userData; s.position.copy(p); u.v.set(vx, vy, vz); u.life = u.max = life; u.sc = sc; s.visible = true; }
  function trail(g, n) {   // hinten aus dem Rentier, entgegen der Flugrichtung
    g.updateMatrixWorld(true); g.localToWorld(_v.set(0, 1.05, -0.8)); _f.set(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y));
    for (let i = 0; i < n; i++) spark(_c.set(_v.x + (Math.random() - 0.5) * 0.3, _v.y + (Math.random() - 0.5) * 0.25, _v.z + (Math.random() - 0.5) * 0.3),
      -_f.x * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 1.4, -0.4 + (Math.random() - 0.5) * 1.2, -_f.z * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 0.7, 0.24 + Math.random() * 0.26);
  }
  function burst(p, n, up = 2.5) { for (let i = 0; i < n; i++) spark(p, (Math.random() - 0.5) * 4, up * (0.4 + Math.random()), (Math.random() - 0.5) * 4, 0.7 + Math.random() * 0.6, 0.3 + Math.random() * 0.25); }
  function tickSparks(dt) {
    for (const s of sparks) { if (!s.visible) continue; const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; s.material.opacity = 0; continue; }
      u.v.y -= 1.6 * dt; u.v.multiplyScalar(1 - dt * 1.2); s.position.addScaledVector(u.v, dt); const k = u.life / u.max; s.material.opacity = Math.min(1, k * 1.8); s.scale.setScalar(u.sc * (0.4 + k)); }
  }

  // ---------- Geschenke (fester Vorrat: fallend höchstens MAX_FALL, im Schnee höchstens MAX_LAND, älteste gehen zuerst) ----------
  const boxGeo = new THREE.BoxGeometry(0.5, 0.4, 0.5), bandA = new THREE.BoxGeometry(0.52, 0.42, 0.1), bandB = new THREE.BoxGeometry(0.1, 0.42, 0.52), bowGeo = new THREE.TorusGeometry(0.08, 0.03, 6, 12);
  const gold = new THREE.MeshLambertMaterial({ color: 0xffe08a, emissive: 0x6a4a10 }), mats = GIFT_COL.map((c) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.3) }));
  const gifts = [];
  for (let i = 0; i < MAX_FALL + MAX_LAND; i++) {
    const m = new THREE.Group(), body = new THREE.Mesh(boxGeo, mats[i % mats.length]); m.add(body, new THREE.Mesh(bandA, gold), new THREE.Mesh(bandB, gold));
    const bow = new THREE.Mesh(bowGeo, gold); bow.position.y = 0.24; bow.rotation.x = Math.PI / 2; m.add(bow);
    m.visible = false; scene.add(m); gifts.push({ m, body, state: 'free', v: new THREE.Vector3(), t: 0, spin: 0 });
  }
  const falling = () => gifts.filter((q) => q.state === 'fall').length;
  function drop() {
    if (!R.on || R.phase !== 'fly' || R.cool > 0) return false;
    if (falling() >= MAX_FALL) return false;
    let q = gifts.find((x) => x.state === 'free');
    if (!q) q = gifts.filter((x) => x.state === 'land').sort((a, b) => b.t - a.t)[0];   // der älteste im Schnee macht Platz
    if (!q) return false;
    R.cool = 0.45; R.gifts++;
    const g = R.a.g; g.updateMatrixWorld(true); g.localToWorld(q.m.position.set(R.gifts % 2 ? 0.55 : -0.55, 1.15, 1.5));   // abwechselnd links und rechts vor dem Kopf
    q.body.material = mats[R.gifts % mats.length]; q.m.rotation.set(0, Math.random() * 6, 0); q.m.scale.setScalar(1); q.m.visible = true;
    const fw = R.v + 7;   // Wurf im Bogen nach vorn
    q.v.set(Math.sin(R.h) * fw, R.vy * 0.5 + 2.2, Math.cos(R.h) * fw); q.t = 0; q.spin = (Math.random() - 0.5) * 6; q.state = 'fall';
    audio?.whoosh?.(); onThing?.('deerfly-gift', { n: R.gifts });
    return true;
  }
  function freeGift(q) { q.state = 'free'; q.m.visible = false; }
  function tickGifts(dt) {
    for (const q of gifts) {
      if (q.state === 'fall') {
        q.t += dt; q.v.y = Math.max(-14, q.v.y - 9.8 * dt); q.v.x *= 1 - dt * 0.3; q.v.z *= 1 - dt * 0.3;
        q.m.position.addScaledVector(q.v, dt); q.m.rotation.y += q.spin * dt; q.m.rotation.z = Math.sin(q.t * 5) * 0.3;
        const p = q.m.position, rf = roof(p.x, p.z);
        if (rf !== null && p.y <= rf) { burst(p, 12); audio?.pop?.(); freeGift(q); continue; }   // auf ein Dach: es glitzert, das Päckchen rutscht in den Schornstein
        const gy = ground(p.x, p.z);
        if (p.y <= gy + 0.17) {
          p.y = gy + 0.14; q.m.rotation.set((Math.random() - 0.5) * 0.25, q.m.rotation.y, (Math.random() - 0.5) * 0.25); q.state = 'land'; q.t = 0;
          puff?.(new THREE.Vector3(p.x, gy + 0.25, p.z), 9); burst(_v.set(p.x, gy + 0.4, p.z), 10); audio?.pop?.();
          const lying = gifts.filter((x) => x.state === 'land'); if (lying.length > MAX_LAND) freeGift(lying.sort((a, b) => b.t - a.t)[0]);
        } else if (q.t > 20 || Math.hypot(p.x, p.z) > 200) freeGift(q);
      } else if (q.state === 'land') {
        q.t += dt; const left = LAND_LIFE - q.t;
        if (left <= 0) freeGift(q); else if (left < 1) q.m.scale.setScalar(left);
      }
    }
  }

  // ---------- Haltung des Tiers ----------
  function pose(a, x, y, z, h, pitch, roll, legs, t) {
    const g = a.g; g.rotation.order = 'YXZ'; g.position.set(x, y, z); g.rotation.set(pitch, h, roll);
    const L = a.parts.legs;
    if (legs === 'fly') { const s = Math.sin(t * 5.5) * 0.14; if (L[0]) L[0].rotation.x = -1.0 + s; if (L[1]) L[1].rotation.x = -0.95 + s; if (L[2]) L[2].rotation.x = 0.95 - s; if (L[3]) L[3].rotation.x = 0.9 - s; }
    else if (legs === 'run') { L.forEach((l, k) => { l.rotation.x = Math.sin(t * 13 + (k > 1 ? 2.4 : 0) + (k % 2) * 0.35) * 0.7; }); }
    else for (const l of L) l.rotation.x *= 0.85;
  }
  const head = (a, x, n) => { if (a.parts.head) a.parts.head.rotation.x += (x - a.parts.head.rotation.x) * 0.2; a.neck?.(n); };

  // ---------- HUD und Handy-Knöpfe ----------
  const hudEl = document.getElementById('fl-hud'), padEl = document.getElementById('fl-pad');
  const hudOn = (on) => { document.body.classList.toggle('deerfly', on); if (hudEl) hudEl.hidden = !on; if (padEl) padEl.hidden = !(on && touch); if (!on) pad.climb = 0; };
  function paintHud() {
    if (!hudEl || !R.on) return;
    const alt = Math.max(0, Math.round(R.y - ground(R.x, R.z))), line = '🦌 ' + R.a.name + ' · ⛰ ' + alt + ' m · ' + Math.round(R.v * 3.6) + ' km/h · 🎁 ' + R.gifts;
    const help = R.phase === 'land' ? 'Landeanflug …' : R.phase === 'fly' ? (touch ? '' : 'W/S Tempo · A/D lenken · Leertaste steigen · Shift sinken · E Geschenk · Esc/L landen') : 'Festhalten …';
    hudEl.innerHTML = '<b></b><small></small>'; hudEl.firstChild.textContent = line; hudEl.lastChild.textContent = help; hudEl.lastChild.hidden = !help;
  }
  if (padEl) {
    const hold = (id, v) => { const b = document.getElementById(id); if (!b) return;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); pad.climb = v; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch { /* synthetisch */ } });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { if (pad.climb === v) pad.climb = 0; b.classList.remove('on'); }); };
    hold('fl-up', 1); hold('fl-down', -1);
    document.getElementById('fl-gift')?.addEventListener('pointerdown', (e) => { e.preventDefault(); drop(); });
    document.getElementById('fl-land')?.addEventListener('pointerdown', (e) => { e.preventDefault(); land(); });
    padEl.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ---------- Ablauf des Reiters ----------
  function start(a, cup) {
    if (R.on) return false;
    const g = a.g; g.updateMatrixWorld(true);
    Object.assign(R, { on: true, phase: 'drink', t: 0, a, x: g.position.x, y: g.position.y, z: g.position.z, h: a.h0 ?? g.rotation.y, v: 0, vy: 0, steer: 0, roll: 0, pitch: 0, ph: 0, gifts: 0, cool: 0, edge: false, hudT: 0, sec: 0 });
    R.takeoff = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch }; R.cup = cup || null;
    R.face = Math.atan2(player.x - R.x, player.z - R.z);   // zum Spieler drehen und trinken
    if (R.cup) { R.cup.visible = true; R.cup.scale.setScalar(1.4); }
    pad.climb = 0; hudOn(true); paintHud(); audio?.grunt?.(1);
    return true;
  }
  function land() {
    if (!R.on) return false;
    if (R.phase === 'drink' || R.phase === 'mount') { abort(); return true; }
    if (R.phase === 'land') return true;
    const ax = R.x + Math.sin(R.h) * Math.min(10, R.v * 1.2), az = R.z + Math.cos(R.h) * Math.min(10, R.v * 1.2), s = safe(ax, az);
    const d = Math.hypot(s.x - R.x, s.z - R.z), gy = ground(s.x, s.z), drop = R.y - gy;
    R.from = { x: R.x, y: R.y, z: R.z, v: R.v }; R.to = { x: s.x, y: gy, z: s.z, dur: clamp(Math.max(drop / 5.5, d / Math.max(4, R.v)) + 0.6, 1.4, 6) };
    R.phase = 'land'; R.t = 0; paintHud();
    return true;
  }
  function seatCam(roll) {
    const g = R.a.g; g.updateMatrixWorld(true); g.localToWorld(_c.set(SEAT[0], SEAT[1], SEAT[2]));
    camera.position.copy(_c); camera.rotation.order = 'YXZ'; camera.rotation.set(clamp(player.pitch, -1.25, 1.25) + (reduced ? 0 : R.pitch * 0.5), player.yaw, reduced ? 0 : -roll * 0.55);
    player.x = R.x; player.z = R.z; player.y = _c.y;
  }
  // Absteigen: neben das Tier auf freien Grund, Blick zum Tier; es ruht kurz und fliegt dann heim
  function dismount(quiet) {
    const a = R.a, lx = Math.cos(R.h), lz = -Math.sin(R.h);   // links absteigen
    let p = safe(R.x + lx * 2.3, R.z + lz * 2.3); if (Math.hypot(p.x - R.x, p.z - R.z) < 1.2) p = safe(R.x - lx * 2.3, R.z - lz * 2.3);
    player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.jy = player.vy = 0;
    player.yaw = Math.atan2(-(R.x - p.x), -(R.z - p.z)); player.pitch = -0.12;
    homing.push({ a, phase: R.y - ground(R.x, R.z) > 0.6 ? 'go' : 'rest', t: 0, x: R.x, y: R.y, z: R.z, h: R.h, ph: R.ph });
    const n = R.gifts, sec = R.sec; R.on = false; R.phase = null; R.a = null; hudOn(false);
    if (!quiet) { audio?.grunt?.(1); onThing?.('deerfly-end', { name: a.name, gifts: n, t: sec }); }
  }
  function abort() {   // vor dem Aufsteigen abgebrochen: Tasse ist getrunken, das Tier bleibt einfach da
    const a = R.a; if (R.cup) R.cup.visible = false; R.on = false; R.phase = null; R.a = null; hudOn(false);
    a.parts.head && (a.parts.head.rotation.x = 0); a.neck?.(0); a.release();
  }
  function stop(quiet = true) {   // Übersicht, Türchen, Versetzen: sofort sicher auf den Boden
    if (!R.on) return;
    if (R.phase === 'drink' || R.phase === 'mount') { abort(); return; }
    dismount(quiet);
  }

  function update(dt, blocked) {
    if (!R.on) return;
    const a = R.a;
    if (blocked) { if (R.phase === 'drink') { camera.position.set(player.x, player.y, player.z); camera.rotation.set(player.pitch, player.yaw, 0); } else seatCam(R.roll); return; }
    R.t += dt; R.ph += dt; R.cool = Math.max(0, R.cool - dt);
    const t = R.t, p = R.phase;
    if (p === 'drink') {
      R.h += wrap(R.face - R.h) * Math.min(1, dt * 3); pose(a, R.x, R.y, R.z, R.h, 0, 0, 'stand', t);
      const k = t / DUR.drink, down = k > 0.12 && k < 0.85; head(a, down ? 0.5 : 0, 0);
      if (R.cup && a.parts.head) {   // die Tasse wird ihm unter das Maul gehalten und leert sich
        a.g.updateMatrixWorld(true); a.parts.head.localToWorld(_v.set(0, -0.2, 0.46));
        R.cup.position.set(_v.x, Math.max(ground(_v.x, _v.z) + 0.3, _v.y - 0.08), _v.z); R.cup.rotation.set(0, R.h, 0); R.cup.scale.setScalar(1.4 * (k > 0.8 ? Math.max(0.01, (1 - k) / 0.2) : 1));
        if (k > 0.99) R.cup.visible = false;
      }
      if (t - dt < 0.6 && t >= 0.6) audio?.sip?.();
      if (t - dt < 1.2 && t >= 1.2) { audio?.sip?.(); a.parts.head.getWorldPosition(_v); hearts?.(_v.clone(), 3); }
      if (t - dt < 1.7 && t >= 1.7) { audio?.magic?.(); a.g.updateMatrixWorld(true); a.g.localToWorld(_v.set(0, 1, 0)); burst(_v, 26, 3); }
      camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
      if (t >= DUR.drink) { if (R.cup) R.cup.visible = false; R.phase = 'mount'; R.t = 0; R.eye = camera.position.clone(); R.yaw0 = player.yaw; R.pitch0 = player.pitch; onThing?.('deerfly-start', { name: a.name }); }
      return;
    }
    if (p === 'mount') {   // Blick vom Stand auf den Rücken des Tiers, in Flugrichtung
      const k = ease(Math.min(1, t / DUR.mount)); pose(a, R.x, R.y, R.z, R.h, 0, 0, 'stand', t); head(a, 0, -0.1);
      a.g.updateMatrixWorld(true); a.g.localToWorld(_c.set(SEAT[0], SEAT[1], SEAT[2]));
      camera.position.lerpVectors(R.eye, _c, k); camera.rotation.order = 'YXZ'; player.yaw = R.yaw0 + wrap(R.h + Math.PI - R.yaw0) * k; player.pitch = R.pitch0 + (-0.12 - R.pitch0) * k;
      camera.rotation.set(player.pitch, player.yaw, 0);
      if (t >= DUR.mount) { R.phase = 'up'; R.t = 0; R.y0 = R.y; audio?.bells?.(1); }
      return;
    }
    if (p === 'up') {   // Anlauf, dann hebt es ab
      const k = Math.min(1, t / DUR.up); R.v = V.start * (0.25 + 0.75 * k); R.x += Math.sin(R.h) * R.v * dt; R.z += Math.cos(R.h) * R.v * dt;
      const fl = top(R.x, R.z) + CLEAR; R.y = Math.max(R.y0 + 7 * ease(k), k > 0.3 ? Math.min(fl, R.y + 8 * dt) : R.y); R.pitch = -0.25 * Math.sin(Math.PI * k);
      pose(a, R.x, R.y, R.z, R.h, R.pitch, 0, k < 0.35 ? 'run' : 'fly', R.ph); head(a, -0.1, -0.15);
      trail(a.g, k < 0.35 ? 0 : 1); seatCam(0); hud(dt);
      if (k >= 1) { R.phase = 'fly'; R.t = 0; R.vy = 0; }
      return;
    }
    if (p === 'fly') {
      const K = (c) => keys.has(c);
      const thr = clamp(((K('KeyW') || K('ArrowUp')) ? 1 : 0) - ((K('KeyS') || K('ArrowDown')) ? 1 : 0) + joy.y, -1, 1);
      const st = clamp(((K('KeyD') || K('ArrowRight')) ? 1 : 0) - ((K('KeyA') || K('ArrowLeft')) ? 1 : 0) + joy.x, -1, 1);
      const cl = clamp(((K('Space') || K('KeyR')) ? 1 : 0) - ((K('ShiftLeft') || K('ShiftRight') || K('KeyC')) ? 1 : 0) + pad.climb, -1, 1);
      R.v = clamp(R.v + thr * 7 * dt, V.min, V.max);
      R.steer += (st - R.steer) * Math.min(1, dt * 4);
      const dh = -R.steer * 1.2 * dt; R.h += dh; player.yaw += dh;
      // Rand: weiter draußen dreht es sanft zurück zur Mitte
      const r = Math.hypot(R.x, R.z);
      if (r > EDGE) { const turn = wrap(Math.atan2(-R.x, -R.z) - R.h) * Math.min(1, dt * 1.8 * Math.min(1, (r - EDGE) / 14)); R.h += turn; player.yaw += turn; if (!R.edge) { R.edge = true; onThing?.('deerfly-edge'); } }
      else if (r < EDGE - 12) R.edge = false;
      R.vy += (cl * 6.5 - R.vy) * Math.min(1, dt * 3);
      R.x += Math.sin(R.h) * R.v * dt; R.z += Math.cos(R.h) * R.v * dt; R.y += R.vy * dt;
      { const rr = Math.hypot(R.x, R.z); if (rr > HARD) { R.x *= HARD / rr; R.z *= HARD / rr; } }
      const fl = top(R.x, R.z) + CLEAR;   // über Dächern, Bäumen und Hügeln bleibt Abstand (sanft angehoben)
      if (R.y < fl) { R.y += (fl - R.y) * Math.min(1, dt * 5); R.y = Math.max(R.y, fl - 1.2); if (R.vy < 0) R.vy = 0; }
      if (R.y > TOP) { R.y = TOP; if (R.vy > 0) R.vy = 0; }
      R.roll += (R.steer * 0.42 - R.roll) * Math.min(1, dt * 4); R.pitch += (-R.vy * 0.05 - R.pitch) * Math.min(1, dt * 4);
      pose(a, R.x, R.y, R.z, R.h, R.pitch, R.roll, 'fly', R.ph * (0.6 + R.v / 12)); head(a, -0.1 - R.vy * 0.02, -0.15);
      R.emit += dt * (18 + R.v * 2.4); const n = Math.floor(R.emit); R.emit -= n; trail(a.g, n);
      R.sec += dt; seatCam(R.roll); hud(dt);
      return;
    }
    if (p === 'land') {   // Gleitflug zum freien Platz, zum Schluss ein paar Galoppsprünge
      const F = R.from, T = R.to, k = Math.min(1, t / T.dur), e = 1 - Math.pow(1 - k, 2), ey = ease(k);
      R.x = F.x + (T.x - F.x) * e; R.z = F.z + (T.z - F.z) * e;
      let y = F.y + (T.y - F.y) * ey; const ob = top(R.x, R.z); if (k < 0.9 && ob > ground(R.x, R.z) + 0.5) y = Math.max(y, ob + 0.6); R.y = y;
      R.v = F.v * (1 - k); if (Math.hypot(T.x - F.x, T.z - F.z) > 0.5 && k < 0.85) R.h += wrap(Math.atan2(T.x - R.x, T.z - R.z) - R.h) * Math.min(1, dt * 2.5);
      R.roll *= 1 - Math.min(1, dt * 4); R.pitch += (0.12 * Math.sin(Math.PI * k) - R.pitch) * Math.min(1, dt * 4);
      pose(a, R.x, R.y, R.z, R.h, R.pitch, R.roll, k < 0.85 ? 'fly' : 'run', R.ph); head(a, 0, -0.1);
      if (k < 0.85) trail(a.g, 1);
      seatCam(R.roll); hud(dt);
      if (k >= 1) { puff?.(new THREE.Vector3(R.x, R.y + 0.3, R.z), 12); audio?.step?.(1); dismount(false); }
    }
  }
  function hud(dt) { R.hudT -= dt; if (R.hudT <= 0) { R.hudT = 0.25; paintHud(); } }

  // ---------- Heimflug der abgestiegenen Tiere (läuft auch ohne Reiter weiter) ----------
  function tick(dt) {
    for (let i = homing.length - 1; i >= 0; i--) {
      const m = homing[i], a = m.a; m.t += dt; m.ph += dt;
      if (m.phase === 'rest') { pose(a, m.x, m.y, m.z, m.h, 0, 0, 'stand', m.ph); head(a, 0.3, 0.6); if (m.t > 1.4) { m.phase = 'go'; m.t = 0; } continue; }
      if (m.phase === 'go' && !m.to) {
        const H = a.home(), d = Math.hypot(H.x - m.x, H.z - m.z);
        m.to = { x: H.x, z: H.z, h: H.h, y: ground(H.x, H.z) }; m.from = { x: m.x, y: m.y, z: m.z }; m.dur = clamp(d / 9 + 2.2, 2.4, 16); m.arc = clamp(d * 0.22, 5, 16); m.t = 0;
        if (m.y - ground(m.x, m.z) < 0.6) audio?.bells?.(0.6);
      }
      if (m.phase === 'go') {
        const F = m.from, T = m.to, k = Math.min(1, m.t / m.dur), e = ease(k);
        m.x = F.x + (T.x - F.x) * e; m.z = F.z + (T.z - F.z) * e;
        let y = F.y + (T.y - F.y) * e + m.arc * Math.sin(Math.PI * Math.min(1, k * 1.08)); if (k < 0.9) y = Math.max(y, top(m.x, m.z) + CLEAR * (1 - k)); m.y = Math.max(y, T.y);
        if (k < 0.92 && Math.hypot(T.x - m.x, T.z - m.z) > 0.6) m.h += wrap(Math.atan2(T.x - m.x, T.z - m.z) - m.h) * Math.min(1, dt * 3); else m.h += wrap(T.h - m.h) * Math.min(1, dt * 3);
        const air = m.y - T.y > 0.3; pose(a, m.x, m.y, m.z, m.h, air ? -0.1 * Math.cos(Math.PI * k) : 0, 0, air ? 'fly' : 'stand', m.ph * 1.2); head(a, 0, -0.1);
        if (air && k > 0.04) trail(a.g, 1);
        if (k >= 1) { m.phase = 'settle'; m.t = 0; puff?.(new THREE.Vector3(m.x, m.y + 0.3, m.z), 8); }
        continue;
      }
      if (m.phase === 'settle') { pose(a, m.x, m.y, m.z, m.h, 0, 0, 'stand', m.ph); head(a, 0, 0); if (m.t > 0.5) { for (const l of a.parts.legs) l.rotation.x = 0; if (a.parts.head) a.parts.head.rotation.x = 0; a.neck?.(0); a.release(); homing.splice(i, 1); } }
    }
    tickSparks(dt); tickGifts(dt);
  }

  // ---------- Tasten (world.js fängt sie während des Flugs ab) ----------
  const HOLD = /^(Key[WASDRC]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space)$/;
  function key(code, repeat) {
    if (!R.on) return false;
    if (HOLD.test(code)) return 'hold';
    if (code === 'KeyE' || code === 'KeyF' || code === 'Enter') { if (!repeat) drop(); return true; }
    if (code === 'Escape' || code === 'KeyL') { land(); return true; }
    return true;   // alles andere (Schneeball, Hüpfen, Glöckchen …) ruht in der Luft
  }

  return {
    start, stop, land, drop, update, tick, key, pad,
    get tp() { return { phase: R.phase, g: R.a?.g || null, h: R.h, v: R.v, steer: R.steer, roll: R.roll, pitch: R.pitch }; },   // für die Ansicht von hinten (thirdperson.js)
    get on() { return R.on; }, get riding() { return R.on && R.phase !== 'drink'; },
    busy: (g) => (R.on && R.a?.g === g) || homing.some((m) => m.a.g === g),
    safePose: () => (R.takeoff ? { ...R.takeoff } : null),
    mapPose: () => (R.on ? { x: R.x, z: R.z, yaw: player.yaw } : null),
    bellDist: () => { if (R.on && R.phase !== 'drink' && R.phase !== 'mount') return 55; let d = null; for (const m of homing) if (m.phase === 'go') { const e = camera.position.distanceTo(_v.set(m.x, m.y, m.z)) + 30; d = d === null ? e : Math.min(d, e); } return d; },
    info: () => ({ on: R.on, phase: R.phase, t: R.t, name: R.a?.name || null, x: R.x, y: R.y, z: R.z, h: R.h, v: R.v, vy: R.vy, alt: R.on ? R.y - ground(R.x, R.z) : 0, gifts: R.gifts, edge: R.edge, pad: pad.climb,
      homing: homing.map((m) => ({ name: m.a.name, phase: m.phase, x: m.x, y: m.y, z: m.z })), falling: falling(), landed: gifts.filter((q) => q.state === 'land').map((q) => ({ x: q.m.position.x, y: q.m.position.y, z: q.m.position.z })),
      sparks: sparks.filter((s) => s.visible).length, pool: { gifts: gifts.length, sparks: sparks.length } }),
    at: (x, z, y, h) => { if (!R.on || R.phase !== 'fly') return false; R.x = x; R.z = z; if (y != null) R.y = y; if (h != null) { player.yaw += h - R.h; R.h = h; } return true; },   // für Tests: versetzen
    skip: (sec, dt = 1 / 30) => { for (let s = 0; s < sec; s += dt) { update(dt, false); tick(dt); } },   // für Tests
  };
}
