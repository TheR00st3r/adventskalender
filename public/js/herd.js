// Rentierherde im Umland (mittlere Entfernung, zu Fuß erreichbar): fünf Tiere und zwei Kälber äsen, schnuppern, heben den Kopf, ziehen ein paar Schritte,
// sehen sich um, weichen Rennenden, Fahrzeugen und Schneebällen aus, merken beim Glöckchen auf und lassen sich streicheln.
// Eigener Zufall (fester Startwert): Welt-Zufall und Dorf bleiben unverändert. Der Platz wird erst gesucht, wenn alles andere steht.
//
// Zeichnen: Jedes Tier ist nur ein leeres Gerüst (g mit Gelenken head/legs); gezeichnet wird die ganze Herde instanziert (ein Zeichenaufruf je
// Bauteil, rund 10 statt 6 je Tier). Der gesenkte Kopf biegt den Hals im Vertex-Shader (neck, Bogenmaß). Weit weg: weder zeichnen noch animieren.
//
// Übernehmen (für später: Glühwein, Rundflug): take(tier) pausiert sein Verhalten, g/parts/neck gehören dann dem Aufrufer (beliebig bewegen, auch weit
// weg und hoch; Dinge als Kinder an g hängen geht). give(tier) gibt es zurück. tier.thing (Knopf) darf der Aufrufer um label/action ergänzen.
import * as THREE from 'three';
import { buildReindeer } from './characters.js';

const SEED = 40213, ADULTS = 5, CALVES = 2, CALF = 0.64;
const LEASH = 12;          // so weit streift die Herde um ihren Platz
const RANGE = 105;         // Kamera weiter weg: Herde ruht
const WALK = 0.6, TROT = 1.1, FLEE = 4.8;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LINES = ['*schnaubt wohlig*', '*stupst dich mit der weichen Nase an*', '*kaut zufrieden weiter*', '*wackelt mit den Ohren*'];

// Vorlage in Bauteile zerlegen: je Mesh die Geometrie im Raum ihres Gelenks (Rumpf: Tierraum; Kopf, Beine: Drehpunkt)
function template() {
  const t = buildReindeer(false, true), scale = t.scale.x, P = t.userData.parts; t.scale.setScalar(1); t.position.set(0, 0, 0); t.updateMatrixWorld(true);
  const pivot = (o) => o.getWorldPosition(new THREE.Vector3()), head = pivot(P.head), legs = P.legs.map(pivot), parts = [];
  t.traverse((o) => {
    if (!o.isMesh) return;
    let joint = 'body', antler = false;
    for (let p = o; p && p !== t; p = p.parent) { if (p.name === 'antlers') antler = true; if (p === P.head) joint = 'head'; const k = P.legs.indexOf(p); if (k >= 0) joint = k; }
    const at = joint === 'body' ? null : joint === 'head' ? head : legs[joint];
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); if (at) geo.translate(-at.x, -at.y, -at.z);
    parts.push({ geo, mat: o.material, joint, antler });
  });
  return { scale, head, legs, parts };
}

// Hals biegen: Die Schulter bleibt stehen (sonst schaut der Beinansatz heraus). Ab dem Halsansatz `base` läuft die Mittellinie erst durch einen engen
// Bogen (ARC), dann gerade weiter zum Kopf; gesenkt wird der Hals etwas länger. Alle Rechnungen in der Ebene (y, z).
const ARC = 0.17, LONG = 0.25;
function neckEnd(base, dir, len, a) {   // Lage des Kopfgelenks am Ende des gebogenen Halses (dieselbe Kurve wie im Shader)
  const s = len * (1 + LONG * Math.max(a, 0)), k = (Math.abs(a) < 1e-3 ? 1e-3 : a) / ARC, th = k * ARC, f = Math.sin(th) / k + Math.cos(th) * (s - ARC), n = (1 - Math.cos(th)) / k + Math.sin(th) * (s - ARC);
  return { y: base.y + dir.y * f - dir.z * n, z: base.z + dir.z * f + dir.y * n, a };
}
function bend(mat, base, dir) {
  const m = mat.clone(), F = (v) => v.toFixed(4), before = m.onBeforeCompile;   // Fellkorn (detail.js) bleibt erhalten
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    sh.vertexShader = `attribute float aNeck;
vec2 neckBend(vec2 q, out float th) {
  vec2 B = vec2(${F(base.y)}, ${F(base.z)}), D = vec2(${F(dir.y)}, ${F(dir.z)}), P = vec2(-D.y, D.x);
  float s = dot(q - B, D), n = dot(q - B, P), a = aNeck * smoothstep(0.2, 0.46, q.y); th = 0.0; if (s <= 0.0 || abs(a) < 1e-3) return q;
  s *= 1.0 + ${F(LONG)} * max(a, 0.0); float k = a / ${F(ARC)}, u = min(s, ${F(ARC)}); th = k * u;
  if (k > 0.0) n = min(n, mix(0.9 / k, 1.0, smoothstep(${F(ARC)}, ${F(ARC * 2.2)}, s)));   // Innenseite des Bogens: die Haut staut sich, statt sich zu überschlagen
  return B + D * (sin(th) / k) + P * ((1.0 - cos(th)) / k) + (D * cos(th) + P * sin(th)) * (s - u) + (P * cos(th) - D * sin(th)) * n;
}
` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float th; neckBend(position.yz, th); objectNormal.yz = mat2(cos(th), sin(th), -sin(th), cos(th)) * objectNormal.yz; }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float th; transformed.yz = neckBend(position.yz, th); }');
  };
  m.customProgramCacheKey = () => 'herd-neck';
  return m;
}

export function createHerd({ scene, camera, player, things, site, free, ground, audio, say, hearts, puff, onThing, mode, focus }) {
  let seed = SEED; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, rand = (a, b) => a + R() * (b - a);
  // ---------- begehbares Gelände (1-m-Raster um den Platz) ----------
  const G = LEASH + 3, W = G * 2 + 1, cells = new Uint8Array(W * W);
  for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) { const x = site.x + i - G, z = site.z + j - G; if (Math.hypot(i - G, j - G) <= LEASH + 2.5 && free(x, z, 0.9)) cells[i * W + j] = 1; }
  const walkable = (x, z) => { const i = Math.round(x - site.x) + G, j = Math.round(z - site.z) + G; return i >= 0 && j >= 0 && i < W && j < W && cells[i * W + j] === 1; };
  const okPath = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5); for (let k = 1; k <= n; k++) if (!walkable(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n)) return false; return true; };

  // ---------- Tiere ----------
  const T = template(), base = T.head.clone().add(new THREE.Vector3(0, -0.4, -0.2)), dir = T.head.clone().sub(base).normalize(), neckLen = T.head.distanceTo(base);
  const deer = [], hitGeo = new THREE.BoxGeometry(0.9, 1.9, 1.7).translate(0, 0.95, 0.15), hitMat = new THREE.MeshBasicMaterial();
  const apart = (x, z, me, d = 2) => deer.every((o) => o === me || o.held || (Math.hypot(o.g.position.x - x, o.g.position.z - z) > d && Math.hypot(o.tx - x, o.tz - z) > d));
  function spot(cx, cz, d0, d1, me, from) {   // freie Stelle im Abstand d0..d1 um (cx, cz), ggf. mit freiem Weg von `from`
    for (let k = 0; k < 60; k++) {
      const a = R() * 6.283, d = rand(d0, d1), x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      if (Math.hypot(x - site.x, z - site.z) <= LEASH && walkable(x, z) && apart(x, z, me, k < 40 ? 2 : 1) && (!from || okPath(from.x, from.z, x, z))) return { x, z };
    }
    return null;
  }
  for (let i = 0; i < ADULTS + CALVES; i++) {
    const calf = i >= ADULTS, mother = calf ? deer[i - ADULTS] : null, scale = T.scale * (calf ? CALF : 0.9 + R() * 0.14);
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.scale.setScalar(scale); scene.add(g);
    const joint = (p) => { const o = new THREE.Object3D(); o.position.copy(p); g.add(o); return o; };
    const hit = new THREE.Mesh(hitGeo, hitMat); hit.visible = false; g.add(hit);   // nur zum Antippen (Strahltest), wird nie gezeichnet
    const parts = { head: joint(T.head), legs: T.legs.map(joint) };
    const p = (mother ? spot(mother.g.position.x, mother.g.position.z, 1.4, 3, null) : spot(site.x, site.z, i ? 2 : 0, LEASH - 3, null)) || { x: site.x, z: site.z };
    g.position.set(p.x, ground(p.x, p.z), p.z); g.rotation.y = R() * 6.283;
    const d = { id: i, g, parts, calf, scale, mother, held: false, state: 'graze', t: rand(1, 8), tx: p.x, tz: p.z, ph: R() * 6, neck: 2, speed: 0, cool: 0, pets: 0, face: null, slope: 0 };
    const fig = { g, name: calf ? 'Rentierkalb' : 'Rentier', snowman: false, deer: true, quotes: LINES, state: 'idle', hop: 0, wave: 0, idle: 0 };
    fig.tap = (dist) => { if (dist < 6 && !d.held) d.thing.action(); else say(fig, LINES[(R() * LINES.length) | 0]); };
    hit.userData.fig = fig; d.fig = fig; d.hit = hit;
    d.thing = { x: p.x, z: p.z, r: 2.3, w: 1.3, label: calf ? '🦌 Rentierkalb streicheln' : '🦌 Rentier streicheln', action: () => pet(d) };
    things.push(d.thing); deer.push(d);
  }

  // ---------- Instanzen ----------
  const N = deer.length, neckAttr = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
  const meshes = T.parts.map((p) => {
    const body = p.joint === 'body';
    if (body) p.geo.setAttribute('aNeck', neckAttr);
    const m = new THREE.InstancedMesh(p.geo, body ? bend(p.mat, base, dir) : p.mat, N); m.name = 'herd'; m.frustumCulled = false; m.count = 0; m.visible = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return { ...p, m, n: 0 };
  });
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball3 = new THREE.Sphere(), mNeck = new THREE.Matrix4(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), mHead = new THREE.Matrix4(), mLeg = T.legs.map(() => new THREE.Matrix4());
  const hide = () => { for (const p of meshes) { p.m.count = 0; p.m.visible = false; } };
  function draw() {
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let n = 0;
    for (const p of meshes) p.n = 0;
    for (const d of deer) {
      if (d.g.parent !== scene || !d.g.visible) continue;
      d.g.updateMatrixWorld(true); ball3.center.copy(d.g.position); ball3.center.y += d.scale; ball3.radius = 1.8 * d.scale;
      if (!frustum.intersectsSphere(ball3)) continue;
      neckAttr.array[n++] = d.neck;
      // Kopf: am Hals mitgedreht, dann um seinen eigenen Drehpunkt
      const e = neckEnd(base, dir, neckLen, d.neck); mNeck.makeTranslation(T.head.x, e.y, e.z).multiply(mA.makeRotationX(e.a)).multiply(mB.makeTranslation(-T.head.x, -T.head.y, -T.head.z));
      d.parts.head.updateMatrix(); mHead.multiplyMatrices(d.g.matrixWorld, mNeck).multiply(d.parts.head.matrix);
      d.parts.legs.forEach((l, k) => { l.updateMatrix(); mLeg[k].multiplyMatrices(d.g.matrixWorld, l.matrix); });
      for (const p of meshes) {
        if (p.antler && d.calf) continue;   // Kälber haben noch kein Geweih
        p.m.setMatrixAt(p.n++, p.joint === 'body' ? d.g.matrixWorld : p.joint === 'head' ? mHead : mLeg[p.joint]);
      }
    }
    neckAttr.needsUpdate = true;
    for (const p of meshes) { p.m.count = p.n; p.m.visible = p.n > 0; p.m.instanceMatrix.needsUpdate = true; }
  }

  // ---------- Verhalten ----------
  const set = (d, state, t) => { d.state = state; d.t = t; };
  const go = (d, p, state, t = 20) => { if (!p) { set(d, 'look', 2); return false; } d.tx = p.x; d.tz = p.z; set(d, state, t); return true; };
  function next(d) {   // nach einer Tätigkeit: was jetzt?
    const me = d.g.position, m = d.mother && !d.mother.held ? d.mother.g.position : null;
    if (m && Math.hypot(m.x - me.x, m.z - me.z) > 3.5) return go(d, spot(m.x, m.z, 1.3, 2.6, d, me), 'walk');
    if (Math.hypot(me.x - site.x, me.z - site.z) > LEASH) return go(d, spot(site.x, site.z, 0, LEASH - 3, d, me), 'walk');
    const w = R();
    if (d.state !== 'graze' || w < 0.35) set(d, 'graze', rand(4, 11));
    else if (w < 0.68) set(d, 'look', rand(2, 4.5));
    else go(d, m ? spot(m.x, m.z, 1.3, 2.8, d, me) : spot(me.x, me.z, 1.5, 4.5, d, me), 'walk');
  }
  // weg von (x, z): die freieste Richtung, die möglichst vom Störenfried wegführt
  function flee(d, x, z) {
    if (d.held) return;
    const me = d.g.position, away = Math.atan2(me.x - x, me.z - z), now = Math.hypot(me.x - x, me.z - z);
    for (const len of [8, 5, 3]) for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2]) {
      const a = away + da + (R() - 0.5) * 0.3, tx = me.x + Math.sin(a) * len, tz = me.z + Math.cos(a) * len;
      if (Math.hypot(tx - x, tz - z) > now + 0.5 && walkable(tx, tz) && okPath(me.x, me.z, tx, tz)) { d.tx = tx; d.tz = tz; set(d, 'flee', 3); return; }
    }
    d.tx = me.x; d.tz = me.z; set(d, 'look', 2);
  }
  function pet(d) {
    if (mode() !== 'walk' || d.held || d.state === 'pet') return;
    d.tx = d.g.position.x; d.tz = d.g.position.z; set(d, 'pet', focus?.(d.g, 'pet', { body: 'deer' }) ? 4 : 1.6); d.pets++; d.cool = 6;
    audio?.from?.('herde', d.g, () => audio.grunt(d.calf ? 0.7 : 1)); say(d.fig, LINES[(R() * LINES.length) | 0]);
    hearts?.(new THREE.Vector3(d.g.position.x, d.g.position.y + 1.7 * d.scale, d.g.position.z), 3);
    onThing?.('herd-pet', { calf: d.calf, n: deer.reduce((s, o) => s + o.pets, 0) });
  }

  function tick(d, t, dt, onFoot, running) {
    const me = d.g.position, P = d.parts, dx = player.x - me.x, dz = player.z - me.z, dp = Math.hypot(dx, dz);
    d.t -= dt; d.cool = Math.max(0, d.cool - dt);
    if (onFoot && running && dp < 9 && d.state !== 'flee') flee(d, player.x, player.z);
    else if (onFoot && dp < 7 && d.cool <= 0 && (d.state === 'graze' || d.state === 'walk')) { d.tx = me.x; d.tz = me.z; set(d, 'watch', rand(2.5, 4.5)); d.cool = rand(10, 16); }
    // gehen
    let moving = false;
    if (d.state === 'walk' || d.state === 'flee' || d.state === 'come') {
      const ex = d.tx - me.x, ez = d.tz - me.z, e = Math.hypot(ex, ez), v = d.state === 'flee' ? FLEE : d.state === 'come' || (d.calf && e > 3) ? TROT : WALK;
      if (e < 0.12 || d.t <= 0) { d.tx = me.x; d.tz = me.z; if (d.state === 'walk') set(d, 'graze', rand(3, 9)); else set(d, 'look', rand(2, 4)); }
      else {
        const want = Math.atan2(ex, ez), turn = wrap(want - d.g.rotation.y);
        d.g.rotation.y += turn * Math.min(1, dt * (d.state === 'flee' ? 10 : 3.5));
        if (Math.abs(turn) < 1) { const s = Math.min(e, v * dt); me.x += ex / e * s; me.z += ez / e * s; }   // erst hinwenden, dann los
        moving = true; d.speed = v; d.ph += dt * (d.state === 'flee' ? 13 : v * 7 / (d.calf ? 0.8 : 1));
      }
    } else if (d.t <= 0) next(d);
    // Körper
    const st = d.state, gallop = st === 'flee';
    let neck = 0, hx = 0, hy = 0;
    if (st === 'graze') { neck = 2.05 + Math.sin(t * 1.3 + d.id * 2) * 0.08; hx = -0.75 + Math.max(0, Math.sin(t * 0.7 + d.id)) * Math.sin(t * 8 + d.id) * 0.09; hy = Math.sin(t * 0.55 + d.id * 3) * 0.3; }
    else if (st === 'walk') { neck = 0.45; hx = -0.2; }
    else if (st === 'look') { neck = -0.05; hy = Math.sin(t * 0.9 + d.id * 2.3) * 0.8; }
    else if (st === 'watch' || st === 'alert' || st === 'pet') {
      const turn = wrap(Math.atan2((d.face?.x ?? player.x) - me.x, (d.face?.z ?? player.z) - me.z) - d.g.rotation.y);
      if (Math.abs(turn) > 0.9) d.g.rotation.y += (turn - Math.sign(turn) * 0.9) * Math.min(1, dt * 2.5);
      hy = Math.max(-1, Math.min(1, turn)); neck = st === 'pet' ? 0.15 : -0.12;
      if (st === 'pet') hx = Math.sin(t * 12) * 0.16;
    } else if (gallop) neck = 0.2;
    else if (st === 'come') neck = 0.05;
    if (st !== 'alert') d.face = null;
    d.neck += (neck - d.neck) * Math.min(1, dt * (st === 'graze' ? 2 : 4.5));
    P.head.rotation.x += (hx - P.head.rotation.x) * Math.min(1, dt * 9);
    P.head.rotation.y += (hy - P.head.rotation.y) * Math.min(1, dt * 3.5);
    // Äsen: Rumpf vorn abgesenkt, die Vorderbeine dafür versetzt gestellt, die Hinterbeine bleiben senkrecht
    const low = moving ? 0 : Math.max(0, Math.min(1, d.neck - 1)), tilt = 0.12 * low;
    P.legs.forEach((l, k) => {   // Schritt: über Kreuz; Galopp: vorn und hinten versetzt
      const to = !moving ? (k > 1 ? 0 : ((k + d.id) % 2 ? 0.48 : -0.48) * low) - tilt : gallop ? Math.sin(d.ph + (k > 1 ? 2.4 : 0) + (k % 2) * 0.35) * 0.75 : Math.sin(d.ph + (k === 1 || k === 2 ? Math.PI : 0)) * 0.42;
      l.rotation.x += (to - l.rotation.x) * Math.min(1, dt * 14);
    });
    me.y = ground(me.x, me.z) + (moving ? Math.abs(Math.sin(d.ph * (gallop ? 0.5 : 1))) * (gallop ? 0.28 : 0.025) * d.scale : 0) + T.legs[2].z * Math.sin(tilt) * d.scale;
    const L = 0.45 * d.scale, sx = Math.sin(d.g.rotation.y) * L, sz = Math.cos(d.g.rotation.y) * L, slope = Math.atan2(ground(me.x - sx, me.z - sz) - ground(me.x + sx, me.z + sz), 2 * L);
    d.slope += (slope - d.slope) * Math.min(1, dt * 8);   // Rumpf folgt dem Hang, sonst schweben die Hufe
    d.g.rotation.x = d.slope + (moving && gallop ? Math.sin(d.ph) * 0.07 : tilt);
  }

  let px = player.x, pz = player.z, speed = 0, asleep = false;
  function update(t, dt) {
    const v = Math.hypot(player.x - px, player.z - pz) / Math.max(dt, 1e-3); px = player.x; pz = player.z;
    if (v < 12) speed += (v - speed) * Math.min(1, dt * 8);   // Sprünge (Teleport) zählen nicht
    asleep = Math.hypot(camera.position.x - site.x, camera.position.z - site.z) > RANGE && !deer.some((d) => d.held);
    if (asleep) { hide(); return; }
    const onFoot = mode() === 'walk';
    for (const d of deer) {
      if (d.held) continue;
      tick(d, t, dt, onFoot, speed > 3.6);
      const p = d.g.position, a = d.g.rotation.y; d.thing.x = p.x; d.thing.z = p.z; d.thing.see = { x: p.x + Math.sin(a) * 0.3, z: p.z + Math.cos(a) * 0.3 };
    }
    draw();
  }

  // ---------- von außen ----------
  const hot = (d) => !d.held && d.g.parent === scene;
  function collide() {   // nicht durch die Tiere hindurchlaufen
    for (const d of deer) { if (!hot(d)) continue; const p = d.g.position, ox = player.x - p.x, oz = player.z - p.z, r = 0.62 * d.scale, n = Math.hypot(ox, oz); if (n < r && n > 0.001) { player.x = p.x + ox / n * r; player.z = p.z + oz / n * r; } }
  }
  function ball(b) {
    for (const d of deer) {
      const p = d.g.position; if (!hot(d) || Math.hypot(b.x - p.x, b.z - p.z) > 0.65 * d.scale || b.y < p.y || b.y > p.y + 1.9 * d.scale) continue;
      for (const o of deer) if (o === d || Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < 6) flee(o, camera.position.x, camera.position.z);
      say(d.fig, '*schnaubt erschrocken und springt davon*'); return true;
    }
    return false;
  }
  function scare(x, z) { for (const d of deer) if (hot(d) && d.state !== 'flee' && Math.hypot(d.g.position.x - x, d.g.position.z - z) < 8) flee(d, x, z); }
  function ring(x, z) {   // Glöckchen: Köpfe hoch, hersehen; wer nah genug steht, kommt heran
    let n = 0;
    for (const d of deer) {
      const p = d.g.position, e = Math.hypot(p.x - x, p.z - z); if (!hot(d) || e > 30) continue; n++; d.face = { x, z };
      const k = (2.2 + d.id * 0.25) / (e || 1), q = { x: x + (p.x - x) * k, z: z + (p.z - z) * k };
      if (e > 4 && walkable(q.x, q.z) && okPath(p.x, p.z, q.x, q.z)) go(d, q, 'come', 8); else { d.tx = p.x; d.tz = p.z; set(d, 'alert', rand(3, 5)); }
    }
    return n;
  }
  const find = (x) => (typeof x === 'number' ? deer[x] : x);
  function take(which) {
    const d = find(which); if (!d || d.held) return null;
    d.held = true; set(d, 'held', 0); d.thing.gone = true; d.neck = 0; d.parts.head.rotation.set(0, 0, 0); for (const l of d.parts.legs) l.rotation.set(0, 0, 0);
    return d;
  }
  function give(which) {
    const d = find(which); if (!d || !d.held) return false;
    if (d.g.parent !== scene) scene.add(d.g);
    const p = d.g.position;
    if (!walkable(p.x, p.z)) { const q = spot(site.x, site.z, 0, LEASH - 3, d) || { x: site.x, z: site.z }; p.x = q.x; p.z = q.z; puff?.(new THREE.Vector3(q.x, ground(q.x, q.z) + 0.8, q.z), 12); }
    p.y = ground(p.x, p.z); d.g.rotation.set(0, d.g.rotation.y, 0); d.g.scale.setScalar(d.scale); d.g.visible = true;
    d.held = false; delete d.thing.gone; d.tx = p.x; d.tz = p.z; d.thing.x = p.x; d.thing.z = p.z; set(d, 'look', 3);
    return true;
  }
  const nearest = (x, z, max = Infinity) => deer.reduce((best, d) => { const e = Math.hypot(d.g.position.x - x, d.g.position.z - z); return !d.held && e < max && (!best || e < best.e) ? { d, e } : best; }, null)?.d || null;

  update(0, 0.016);
  return {
    deer, site, take, give, nearest, pet: (which) => pet(find(which)), update, collide, ball, scare, ring, walkable,
    pick: deer.map((d) => d.g),
    info: () => ({ site: { ...site }, asleep, draws: meshes.filter((p) => p.m.visible).length, shown: meshes[0]?.m.count || 0,
      deer: deer.map((d) => ({ id: d.id, calf: d.calf, held: d.held, state: d.state, pets: d.pets, neck: +d.neck.toFixed(2), x: d.g.position.x, y: d.g.position.y, z: d.g.position.z, scale: d.scale, walkable: walkable(d.g.position.x, d.g.position.z) })) }),
    step: (sec, dt = 0.05) => { const t0 = performance.now() / 1000; for (let s = 0; s < sec; s += dt) update(t0 + s, dt); },
  };
}
