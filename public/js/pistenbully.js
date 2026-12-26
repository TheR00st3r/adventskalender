// Pistenbully am Rand der Skipiste (Modell: assets/blender/pistenbully.py): zu Fuß einsteigen, mit W/S bzw. Knüppel vor/zurück fahren,
// A/D bzw. Knüppel quer lenken (Kettenfahrzeug: dreht auch im Stand), Shift = etwas schneller, E/Esc oder Knopf = aussteigen.
// Hinter der Fräse bleiben frische Kordsamt-Rillen im Schnee liegen (Ringpuffer). Er bleibt im Skigebiet, stößt an Bäume, Felsen, Masten,
// Hütten, Tore und Funpark-Elemente (alles, was der Skihang als Hindernis einträgt) und fährt nicht über Schanzen und Kicker.
import * as THREE from 'three';
import { hasModel, instance } from './models.js';
import { planSki } from './skihang.js';

const PARK = { s: 48, dw: 15, h: -0.45 };   // Stellplatz: Pistenrand (Ostseite, s 48, 15 m neben der Mittellinie), Nase schräg talwärts zur Piste
const VMAX = 6, VTURBO = 8, VREV = 3;      // m/s
const EYE = new THREE.Vector3(0, 2.45, 0.8);   // Kabine sitzt weit vorn (wie beim PistenBully 600)   // Fahrerauge im Modell (three: +z = vorn)
// Umriss für Zusammenstöße: Kreise entlang der Längsachse (Abstand nach vorn, Radius); vorn das 4,6 m breite Schild, hinten die Fräse
const RINGS = [[2.9, 2.35], [1.0, 2.2], [-1.0, 2.2], [-3.2, 2.2]];
const CORNERS = [[3.6, 2.45], [3.6, -2.45], [-4.4, 2.2], [-4.4, -2.2]];   // [vorn, links] – müssen im Skigebiet liegen
// Kordsamt hinter dem Finisher: Stücke von SEG m Länge, Breite GW, K Spalten quer (folgen dem Gelände)
const SEG = 0.5, GN = 1400, GW = 4.2, K = 8, BACK = 4.45;

export function createPistenbully(env) {
  const { scene, camera, player, things, playerBlockers, heightAt, meshH = heightAt, audio, puff, glowTex, input, setPrompt, canStart, onStart, onThing, collide, obstacles, reduced = false } = env;
  const plan = planSki(), at = plan.W(PARK.s, plan.wc(PARK.s) + PARK.dw);
  const B = { on: false, x: at.x, z: at.z, h: PARK.h, v: 0, steer: 0, pitch: 0, roll: 0, y: 0, blade: -0.14, tiller: 0.12, hitT: 0, spray: 0, t: 0, forced: null, home: { x: at.x, z: at.z, h: PARK.h } };
  const g = new THREE.Group(); scene.add(g);
  let model, bladeObj = null, tillerObj = null, beaconObj = null;
  if (hasModel('pistenbully')) {
    model = instance('pistenbully'); bladeObj = model.getObjectByName('blade'); tillerObj = model.getObjectByName('tiller'); beaconObj = model.getObjectByName('beacon');
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material?.name === 'glass') { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.25; o.material.depthWrite = false; }
      if (o.material?.name === 'beacon') o.material = new THREE.MeshBasicMaterial({ color: 0xb06010 });
    });
  } else {   // Rückfall ohne Modell: Kasten auf zwei Ketten
    model = new THREE.Group(); const L = (c) => new THREE.MeshLambertMaterial({ color: c }), box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); model.add(o); };
    box(1.6, 0.8, 4.2, L(0xc8202a), 0, 0.8, 0); box(2, 1.5, 1.9, L(0xc8202a), 0, 2, -0.3); for (const s of [-1, 1]) box(0.86, 1, 4.4, L(0x26282e), s * 1.27, 0.5, 0); box(4.6, 1.1, 0.15, L(0x7d8592), 0, 0.55, 3);
  }
  g.add(model);
  // ---- Ketten: die Alu-Stege laufen um die Bänder (Umriss wie in pistenbully.py), links und rechts getrennt – ein einziger Zeichenaufruf ----
  const tread = hasModel('pistenbully') ? createTread() : null; if (tread) g.add(tread.mesh);
  function createTread() {
    const TW = 1.15, XC = 1.55, N = 42, pts = [[-1.55, 0], [2.2, 0]];   // [y, Höhe] in Blender-Koordinaten (vorn = -y)
    for (const [y, z, r] of [[-2.05, 0.62, 0.46], [2.2, 0.5, 0.48]]) for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; pts.push([y + r * Math.cos(a), z + r * Math.sin(a)]); }
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    const loop = [...half(pts), ...half(pts.slice().reverse())];   // gegen den Uhrzeigersinn: unten läuft es nach +y, also nach hinten
    const seg = loop.map((p, i) => { const q = loop[(i + 1) % loop.length]; return { p, dy: q[0] - p[0], dz: q[1] - p[1], len: Math.hypot(q[0] - p[0], q[1] - p[1]) }; });
    const total = seg.reduce((n, e) => n + e.len, 0), gap = total / N;
    let mat; model.traverse((o) => { if (o.isMesh && o.material?.name === 'chrome') mat = o.material; });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(TW + 0.02, 0.05, 0.07), mat || new THREE.MeshLambertMaterial({ color: 0xc6ccd4 }), N * 2), o = new THREE.Object3D();
    const run = [0, 0];   // zurückgelegter Weg je Seite (x = -XC, +XC)
    const set = (side) => {
      let d = ((run[side] % gap) + gap) % gap, k = 0;
      for (let i = 0; i < N; i++, d += gap) {
        while (d > seg[k].len + 1e-9 && k < seg.length - 1) { d -= seg[k].len; k++; }
        const e = seg[k], t = d / e.len, ny = e.dz / e.len, nz = -e.dy / e.len;   // Normale nach außen
        o.position.set(side ? XC : -XC, e.p[1] + e.dz * t + nz * 0.03, -(e.p[0] + e.dy * t + ny * 0.03)); o.rotation.x = Math.atan2(-ny, nz); o.updateMatrix(); mesh.setMatrixAt(side * N + i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    set(0); set(1);
    // ds = Weg der Seite in diesem Bild; je Bild höchstens ein Drittel Stegabstand, sonst scheinen die Ketten rückwärts zu laufen
    const roll = (l, r) => { [l, r].forEach((ds, side) => { if (Math.abs(ds) < 1e-5) return; run[side] += Math.max(-gap / 3, Math.min(gap / 3, ds)); set(side); }); };
    return { mesh, roll, run, XC };
  }
  // Licht: Schimmer vor Scheinwerfern und Arbeitslampen, Lichtteppich vor dem Schild, Blitz der Rundumleuchte (alles nur beim Fahren)
  const add = (color, opacity) => new THREE.MeshBasicMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), add(0xfff1c0, 0)); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.15, 7.5); g.add(pool);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a1a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); flash.scale.set(1.6, 1.6, 1); flash.position.set(0.72, 3.2, 0.45); g.add(flash);
  const lamps = []; for (const [x, y, z, s] of [[-0.74, 1.36, 2.15, 0.9], [0.74, 1.36, 2.15, 0.9], [-0.6, 3.06, 2.12, 1.0], [0.6, 3.06, 2.12, 1.0]]) { const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff1c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); l.scale.set(s, s, 1); l.position.set(x, y, z); g.add(l); lamps.push(l); }

  // ---- Abgestellt: Knopf zum Einsteigen und Hindernis (Kreise entlang der Achse) ----
  const blks = RINGS.map(([, r]) => ({ x: 0, z: 0, r: r + 0.3 })); playerBlockers.push(...blks);
  const thing = { x: B.x, z: B.z, r: 5.4, w: 3, label: '🚜 Pistenbully fahren', action: () => enter() }; things.push(thing);
  const exitThing = { label: '🛑 Aussteigen', action: () => exit() };
  const fwd = () => [Math.sin(B.h), Math.cos(B.h)];
  function place() {
    const [fx, fz] = fwd(); RINGS.forEach(([o], i) => { blks[i].x = B.x + fx * o; blks[i].z = B.z + fz * o; blks[i].r = B.on ? 0 : RINGS[i][1] + 0.3; });
    if (B.on) thing.x = thing.z = 1e5; else { thing.x = B.x; thing.z = B.z; }
  }

  // ---- Lage auf dem Gelände: Neigung aus vier Punkten, sanft nachgeführt ----
  function pose(dt) {
    const [fx, fz] = fwd(), rx = -fz, rz = fx, H = heightAt;
    const hf = H(B.x + fx * 2.3, B.z + fz * 2.3), hb = H(B.x - fx * 2.3, B.z - fz * 2.3), hr = H(B.x + rx * 1.4, B.z + rz * 1.4), hl = H(B.x - rx * 1.4, B.z - rz * 1.4);
    const k = Math.min(1, dt * 6);
    B.pitch += (Math.atan2(hf - hb, 4.6) - B.pitch) * k; B.roll += (Math.atan2(hl - hr, 2.8) - B.roll) * k;
    B.y = Math.max(H(B.x, B.z), (hf + hb) / 2, (hl + hr) / 2) - 0.03;
    g.position.set(B.x, B.y, B.z); g.rotation.order = 'YXZ'; g.rotation.set(-B.pitch, B.h, B.roll); g.updateMatrixWorld(true);
    const kb = Math.min(1, dt * 2.5);   // Schild und Fräse: beim Fahren abgesenkt, abgestellt angehoben
    B.blade += ((B.on ? 0 : -0.14) - B.blade) * kb; B.tiller += ((B.on ? 0 : 0.12) - B.tiller) * kb;
    if (bladeObj) bladeObj.rotation.x = B.blade; if (tillerObj) tillerObj.rotation.x = B.tiller;
  }

  // ---- Hindernisse im Skigebiet (beim Einsteigen gesammelt; die Einträge selbst bewegen sich mit, z. B. Leute am Hang) ----
  let obs = [];
  const zoneOk = (x, z) => { if (!plan.inside(x, z)) return false; const q = plan.LOC(x, z); return q.s >= -10; };   // unten nicht bis zum Gleis hinunter
  function gather() {
    const list = obstacles ? obstacles() : playerBlockers, L = plan.LIFT;
    obs = list.filter((c) => !blks.includes(c) && c.r > 0 && plan.inside(c.x, c.z));
    for (let s = 8; s < L.sT - 6; s += 13) { const p = plan.W(s, L.wC); obs.push({ x: p.x, z: p.z, r: 0.5 }); }   // Liftstützen
  }
  function blockedAt(x, z, h) {   // Lage unzulässig: Ecken außerhalb des Skigebiets oder auf einer Schanze/einem Kicker
    const fx = Math.sin(h), fz = Math.cos(h), lx = fz, lz = -fx;
    for (const [a, b] of CORNERS) { const px = x + fx * a + lx * b, pz = z + fz * a + lz * b; if (!zoneOk(px, pz)) return true; }
    for (const a of [3.4, 1.5, 0, -1.5, -3.4]) for (const b of [-1.8, 0, 1.8]) if (plan.rampH(x + fx * a + lx * b, z + fz * a + lz * b) > 0.05) return true;
    return false;
  }
  function pushOut() {   // Kreise des Umrisses aus den Hindernissen schieben
    let hit = false; const [fx, fz] = fwd();
    for (let it = 0; it < 2; it++) for (const [o, r] of RINGS) {
      const cx = B.x + fx * o, cz = B.z + fz * o;
      for (const c of obs) {
        if (c.r <= 0) continue; const dx = cx - c.x, dz = cz - c.z, min = r + Math.max(0.15, c.r - 0.3);
        if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const d = Math.hypot(dx, dz); if (d >= min || d < 1e-4) continue;
        B.x += dx / d * (min - d); B.z += dz / d * (min - d); hit = true;
      }
    }
    return hit;
  }

  // ---- Kordsamt: Streifen hinter dem Finisher (ein Mesh, Ringpuffer) ----
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x2 = c.getContext('2d');
    x2.fillStyle = '#f7faff'; x2.fillRect(0, 0, 128, 64);
    for (let x = 4; x < 122; x += 6) { x2.fillStyle = 'rgba(105,130,210,0.42)'; x2.fillRect(x, 0, 2, 64); x2.fillStyle = 'rgba(160,178,230,0.35)'; x2.fillRect(x + 2, 0, 1, 64); x2.fillStyle = '#ffffff'; x2.fillRect(x + 3.5, 0, 1.5, 64); }   // Rillen (Schatten) und Grate (Licht) längs
    for (const x of [1, 125]) { x2.fillStyle = 'rgba(80,100,180,0.55)'; x2.fillRect(x, 0, 2, 64); }   // Randwulst der Matte
    for (let i = 0; i < 30; i++) { x2.fillStyle = 'rgba(255,255,255,.55)'; x2.fillRect(Math.random() * 128, Math.random() * 64, 1.5, 3 + Math.random() * 6); }
    const im = x2.getImageData(0, 0, 128, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) { const u = x / 127; im.data[(y * 128 + x) * 4 + 3] = Math.min(1, Math.min(u, 1 - u) * 40) * 255; } x2.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  })();
  const V = (K + 1) * 2, pos = new Float32Array(GN * V * 3), uv = new Float32Array(GN * V * 2), nor = new Float32Array(GN * V * 3), idx = [];
  for (let i = 0; i < GN * V; i++) nor[i * 3 + 1] = 1;
  for (let i = 0; i < GN; i++) for (let k = 0; k < K; k++) { const a = i * V + k, b = a + 1, c = a + K + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); gg.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
  gg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); gg.setIndex(idx); gg.setDrawRange(0, 0);
  const groom = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ color: 0xffffff, map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0x2a3860, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
  groom.frustumCulled = false; groom.renderOrder = 2; scene.add(groom);
  const G = { n: 0, last: null, cx: 0, cz: 0, dist: 0 };
  function edge(cx, cz, h) {   // Querlinie der Matte: K + 1 Punkte auf dem Boden
    const lx = Math.cos(h), lz = -Math.sin(h), out = [];
    for (let k = 0; k <= K; k++) { const o = (k / K - 0.5) * GW, x = cx + lx * o, z = cz + lz * o; out.push(x, meshH(x, z) + 0.05, z); }
    return out;
  }
  function lay() {
    const [fx, fz] = fwd(), cx = B.x - fx * BACK, cz = B.z - fz * BACK;
    if (!G.last) { G.last = edge(cx, cz, B.h); G.cx = cx; G.cz = cz; return; }
    const d = Math.hypot(cx - G.cx, cz - G.cz);
    if (d > SEG * 6) { G.last = edge(cx, cz, B.h); G.cx = cx; G.cz = cz; return; }   // versetzt: neu anfangen
    if (d < SEG) return;
    const e = edge(cx, cz, B.h), i = G.n % GN, v0 = G.dist / 3, v1 = (G.dist + d) / 3;
    pos.set(G.last, i * V * 3); pos.set(e, (i * V + K + 1) * 3);
    for (let k = 0; k <= K; k++) { uv.set([k / K, v0], (i * V + k) * 2); uv.set([k / K, v1], (i * V + K + 1 + k) * 2); }
    const pa = gg.attributes.position, ua = gg.attributes.uv; pa.addUpdateRange(i * V * 3, V * 3); ua.addUpdateRange(i * V * 2, V * 2); pa.needsUpdate = ua.needsUpdate = true;
    G.n++; G.dist += d; G.last = e; G.cx = cx; G.cz = cz; gg.setDrawRange(0, Math.min(G.n, GN) * K * 6);
  }

  // ---- Ein- und Aussteigen ----
  function enter() {
    if (B.on || (canStart && !canStart())) return;
    onStart?.(); gather(); B.on = true; B.v = 0; B.steer = 0; G.last = null; place();
    player.vx = player.vz = 0; player.yaw = B.h + Math.PI; player.pitch = -0.15;
    pool.material.opacity = 0.3; for (const l of lamps) l.material.opacity = 0.55;
    audio?.engine?.(0.02); setPrompt?.(exitThing); onThing?.('bully-start');
  }
  function exit(quiet = false) {
    if (!B.on) return;
    B.on = false; B.v = 0; B.steer = 0; B.forced = null; audio?.engine?.(null); pool.material.opacity = 0; flash.material.opacity = 0; for (const l of lamps) l.material.opacity = 0;
    if (beaconObj) beaconObj.traverse((o) => { if (o.isMesh) o.material.color.setHex(0xb06010); });
    place();
    // rechts (Tritte zur Tür), sonst links, vorn, hinten – wo frei ist
    const [fx, fz] = fwd(), rx = -fz, rz = fx, free = (x, z) => zoneOk(x, z) && obs.every((c) => blks.includes(c) || Math.hypot(c.x - x, c.z - z) > c.r + 0.4) && blks.every((c) => Math.hypot(c.x - x, c.z - z) > c.r - 0.05);
    let ex = B.x + rx * 3, ez = B.z + rz * 3;
    for (const [a, b] of [[3.0, 0.5], [-3.0, 0.5], [3.4, -1.5], [-3.4, -1.5], [0, 5.5], [0, -5.9]]) { const x = B.x + rx * a + fx * b, z = B.z + rz * a + fz * b; if (free(x, z)) { ex = x; ez = z; break; } }
    player.x = ex; player.z = ez; player.vx = player.vz = 0; player.pitch = -0.05; player.yaw = Math.atan2(ex - B.x, ez - B.z);   // Blick zum Bully
    collide?.(); pose(1);
    setPrompt?.(null);
    if (!quiet) onThing?.('bully-end');
  }

  // ---- Fahren (jedes Bild, solange man drinsitzt) ----
  const _e = new THREE.Vector3();
  function drive(dt, keys) {
    if (keys?.has('Escape')) { keys.delete('Escape'); exit(); return; }
    const inp = B.forced || input();
    const thr = Math.max(-1, Math.min(1, inp.f)), st = Math.max(-1, Math.min(1, inp.s)), vmax = inp.boost ? VTURBO : VMAX;
    if (thr > 0.05) B.v += thr * (B.v < 0 ? 7 : 2.4) * dt;          // Gas (aus der Rückwärtsfahrt erst bremsen)
    else if (thr < -0.05) B.v += thr * (B.v > 0 ? 7 : 1.6) * dt;    // Bremse, im Stand rückwärts
    else B.v *= Math.exp(-2.2 * dt);                                  // Ketten bremsen sofort
    if (Math.abs(thr) > 0.05) B.v -= Math.sin(B.pitch) * 9.8 * 0.18 * dt;   // bergauf langsamer, bergab etwas schneller (ohne Gas hält die Kette ihn fest)
    B.v = Math.max(-VREV, Math.min(vmax, B.v));
    B.steer += (st - B.steer) * Math.min(1, dt * 5);
    const dh = -B.steer * (0.55 + 0.25 * Math.min(1, Math.abs(B.v) / 3)) * (B.v < -0.3 ? -1 : 1) * dt;   // dreht auch im Stand (Ketten gegenläufig)
    const ox = B.x, oz = B.z, oh = B.h;
    B.h += dh; B.x += Math.sin(B.h) * B.v * dt; B.z += Math.cos(B.h) * B.v * dt;
    let hit = pushOut();
    if (blockedAt(B.x, B.z, B.h)) { B.x = ox; B.z = oz; B.h = oh; if (Math.abs(B.v) > 0.5) hit = true; B.v *= -0.15; }
    else player.yaw += B.h - oh;
    if (tread) { const ds = (B.x - ox) * Math.sin(B.h) + (B.z - oz) * Math.cos(B.h), turn = (B.h - oh) * tread.XC; tread.roll(ds + turn, ds - turn); }   // Kurve: außen weiter als innen
    B.hitT -= dt;
    if (hit) { if (Math.abs(B.v) > 1.5 && B.hitT <= 0) { audio?.thud?.(); B.hitT = 0.8; } B.v *= Math.exp(-5 * dt); }
    place(); pose(dt); lay();
    const [fx, fz] = fwd(), sp = Math.abs(B.v);
    B.spray -= dt; if (sp > 1 && B.spray < 0) { B.spray = 0.14; for (const s of [-1, 1]) puff(new THREE.Vector3(B.x - fx * 3.4 + fz * s * 1.6, B.y + 0.5, B.z - fz * 3.4 - fx * s * 1.6), 2); }
    // Rundumleuchte: kreisender Lichtkegel, als Blitz zweimal je Umdrehung
    B.t += dt; const ph = (B.t * 1.6) % 1, fl = Math.max(0, Math.cos(ph * Math.PI * 4)) ** 6;
    flash.material.opacity = 0.15 + 0.75 * fl; if (beaconObj) beaconObj.traverse((o) => { if (o.isMesh) o.material.color.setRGB(1, 0.45 + 0.25 * fl, 0.08 + 0.2 * fl); });
    audio?.engine?.(Math.min(0.5, 0.06 + sp / VTURBO * 0.4), thr);
    _e.copy(EYE).applyMatrix4(g.matrixWorld);
    player.x = _e.x; player.z = _e.z; player.y = _e.y + (reduced ? 0 : Math.sin(B.t * 23) * 0.004 * Math.min(1, sp / 2 + 0.3));
    camera.position.set(_e.x, player.y, _e.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + B.pitch, player.yaw, reduced ? 0 : -B.roll * 0.6);
  }
  // Weit weg: nicht zeichnen (die Kordsamtspur bleibt, sie liegt flach und ist günstig)
  function update() { g.visible = B.on || camera.position.distanceToSquared(g.position) < 260 * 260; }

  place(); pose(1);
  return {
    get on() { return B.on; }, get tp() { return { g, h: B.h, v: B.v }; }, enter, exit, drive, update, thing, place: { x: at.x, z: at.z, h: PARK.h },
    force: (o) => { B.forced = o ? { f: o.f || 0, s: o.s || 0, boost: o.boost || 0 } : null; },
    overlap: () => { const [fx, fz] = fwd(); let worst = -1e9, near = null; for (const [o, r] of RINGS) for (const c of obs) if (c.r > 0) { const d = r + Math.max(0.15, c.r - 0.3) - Math.hypot(B.x + fx * o - c.x, B.z + fz * o - c.z); if (d > worst) { worst = d; near = { ...plan.LOC(c.x, c.z), r: c.r }; } } return { worst, near, n: obs.length }; },   // für Tests: tiefstes Eindringen in ein Hindernis
    put: (x, z, h = B.h) => { B.x = x; B.z = z; B.h = h; G.last = null; place(); pose(1); },
    info: () => { const q = plan.LOC(B.x, B.z); return { on: B.on, x: B.x, z: B.z, h: B.h, v: B.v, y: B.y, ground: heightAt(B.x, B.z), s: q.s, w: q.w, pitch: B.pitch, roll: B.roll, groomed: G.n, groomLen: G.dist, inside: zoneOk(B.x, B.z), blade: B.blade, model: hasModel('pistenbully'), tread: tread ? [...tread.run] : null, thing: { x: thing.x, z: thing.z } }; },
  };
}
