// Feuerwerk über dem Dorf: Raketen mit Funkenspur, zehn Effektarten (Päonie, Chrysantheme mit Glitzerschweif, Goldregen/Weide,
// Ring, Herz, Stern, Knister-Kometen, Farbwechsel, Palme, Blinker), Lichtblitz am Himmel und auf dem Schnee, Knall mit Laufzeit
// (je nach Entfernung später) und eine kleine Choreografie: Eröffnung, gemischter Mittelteil, kurze Pause, Finale.
// Leistung: alle Funken liegen in einem einzigen Punkte-Objekt (ein Zeichenaufruf) mit festen Puffern; nichts wird pro Bild angelegt.
import * as THREE from 'three';

const PV = `attribute float aSize; attribute vec3 aCol; uniform float uScale; varying vec3 vCol;
void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); float s = aSize*uScale/max(0.5,-mv.z);
  vCol = aCol*(s < 2.0 ? (s*s)/4.0 : 1.0);   // winzige Punkte flackern sonst: nicht kleiner als 2 px, dafür dunkler
  gl_PointSize = aSize > 0.0 ? max(s, 2.0) : 0.0; gl_Position = projectionMatrix*mv; }`;
const PF = `varying vec3 vCol;
void main(){ vec2 q = gl_PointCoord*2.0-1.0; float d = dot(q,q); if (d > 1.0) discard;
  float core = exp(-d*10.0), halo = exp(-d*2.6)*(1.0-d);
  gl_FragColor = vec4(vCol*(core*1.8 + halo*0.85) + vec3(core*core)*dot(vCol, vec3(0.33))*1.1, 1.0); }`;

// Farben (linear, >1 leuchtet im Bloom)
const C = {
  rot: [1, 0.08, 0.05], gold: [1, 0.55, 0.14], gruen: [0.12, 1, 0.22], blau: [0.12, 0.3, 1], lila: [0.62, 0.15, 1], silber: [0.8, 0.88, 1],
  rosa: [1, 0.22, 0.6], tuerkis: [0.1, 0.9, 1], orange: [1, 0.32, 0.04], weiss: [1, 1, 1],
};
const BUNT = ['rot', 'gruen', 'blau', 'lila', 'rosa', 'tuerkis', 'orange', 'gold', 'silber'];
// Bitschalter je Funke
const TRAIL = 1, CRACK = 2, STROBE = 4, CHANGE = 8, GLIT = 16, HEAD = 32;

export function createFeuerwerk({ scene, camera, audio, heightAt = () => 0, glowTex, pxHeight = () => innerHeight, lite = false, quiet = () => false, face = null }) {
  const MAX = lite ? 2600 : 4200, Q = lite ? 0.68 : 1;
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), size = new Float32Array(MAX);
  const vel = new Float32Array(MAX * 3), base = new Float32Array(MAX * 3), col2 = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX), ttl = new Float32Array(MAX), size0 = new Float32Array(MAX), drag = new Float32Array(MAX), grav = new Float32Array(MAX), emit = new Float32Array(MAX), extra = new Float32Array(MAX);
  const flags = new Uint8Array(MAX), alive = new Uint8Array(MAX);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aCol = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage), aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('aCol', aCol); geo.setAttribute('aSize', aSize);
  const mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 800 } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.visible = false; points.renderOrder = 5; scene.add(points);
  let cursor = 0, nAlive = 0, hi = 0, spawnTop = 0;   // hi: Grenze der belegten Plätze (gezeichnet wird nur bis dorthin)

  function spawn(x, y, z, vx, vy, vz, c, k, tl, sz, dr, gr, fl, c2 = null) {
    let i = cursor;
    for (let p = 0; p < 12 && alive[i]; p++) i = (i + 1) % MAX;   // freien Platz suchen, sonst den ältesten überschreiben
    cursor = (i + 1) % MAX; if (!alive[i]) nAlive++; alive[i] = 1; if (i + 1 > hi) hi = i + 1; if (i + 1 > spawnTop) spawnTop = i + 1;
    const j = i * 3; pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
    k *= 0.78;   // Gesamthelligkeit: hell genug fürs Leuchten, ohne dass die Farben zu Weiß ausbleichen
    base[j] = c[0] * k; base[j + 1] = c[1] * k; base[j + 2] = c[2] * k;
    if (c2) { col2[j] = c2[0] * k; col2[j + 1] = c2[1] * k; col2[j + 2] = c2[2] * k; }
    life[i] = 0; ttl[i] = tl; size0[i] = sz; drag[i] = dr; grav[i] = gr; flags[i] = fl; emit[i] = Math.random(); extra[i] = 0;
    return i;
  }

  // ---- Lichtblitze: leuchtender Fleck am Himmel und farbiges Aufhellen des Himmelslichts (Schnee, Dächer) ----
  const flashes = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.visible = false; s.renderOrder = 4; s.userData.t = 1; s.userData.s = 1; scene.add(s); flashes.push(s); }
  let flashI = 0;
  const hemi = scene.children.find((o) => o.isHemisphereLight), hemiSky = hemi ? hemi.color.clone() : null, hemiGround = hemi ? hemi.groundColor.clone() : null;
  const glowRGB = [0, 0, 0]; let glowOn = false;
  function flash(x, y, z, c, s, k = 1) {
    const f = flashes[flashI++ % flashes.length]; f.position.set(x, y, z); f.material.color.setRGB(c[0] * 0.8 + 0.2, c[1] * 0.8 + 0.2, c[2] * 0.8 + 0.2); f.userData.t = 0; f.userData.s = s; f.userData.k = k; f.visible = true;
    glowRGB[0] += (c[0] * 0.7 + 0.3) * k; glowRGB[1] += (c[1] * 0.7 + 0.3) * k; glowRGB[2] += (c[2] * 0.7 + 0.3) * k;
  }

  // ---- Klang: eigener kleiner Satz über den Ausgang des Dorf-Tons (Stumm und Lautstärke gelten mit) ----
  let nbuf = null;
  const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _t = new THREE.Vector3();
  function snd(x, y, z) {   // { ctx, out (mit Links/Rechts), v, delay } oder null
    if (quiet() || !audio?.raw || audio.isMuted?.()) return null; const raw = audio.raw(); if (!raw || raw.ctx.state !== 'running') return null;
    const { ctx } = raw; if (!nbuf) { const n = ctx.sampleRate * 1.5, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; nbuf = b; }
    _d.set(x - camera.position.x, y - camera.position.y, z - camera.position.z); const dist = _d.length() || 1;
    camera.getWorldDirection(_f); _r.crossVectors(_f, _u).normalize();
    const v = Math.min(1, Math.max(0.06, 1 - dist / 260)) ** 1.3, g = ctx.createGain(); g.gain.value = 1;
    let out = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, _d.dot(_r) / dist)); g.connect(p); p.connect(raw.out); } else g.connect(raw.out);
    setTimeout(() => g.disconnect(), 6000);
    return { ctx, out, v, delay: Math.min(0.6, dist / 340) };
  }
  function nz(S, { when = 0, dur = 0.3, gain = 0.2, type = 'lowpass', freq = 800, q = 0.7, attack = 0.004, sweep = 0 }) {
    const { ctx } = S, t = ctx.currentTime + S.delay + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = nbuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur); f.Q.value = q;
    g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * S.v), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(S.out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function osc(S, { when = 0, dur = 0.5, gain = 0.05, freq = 440, to = 0, type = 'sine', attack = 0.01 }) {
    const { ctx } = S, t = ctx.currentTime + S.delay + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * S.v), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(S.out); o.start(t); o.stop(t + dur + 0.05);
  }
  const sLaunch = (x, y, z, whistle) => { const S = snd(x, y, z); if (!S) return; S.delay = 0;   // Abschuss: dumpfes Plopp, Zischen, manchmal ein Pfeifen
    nz(S, { dur: 0.18, gain: 0.35, freq: 220, attack: 0.003 }); nz(S, { dur: 1.1, gain: 0.05, type: 'highpass', freq: 2600, attack: 0.08 });
    if (whistle) { osc(S, { dur: 1.3, gain: 0.03, freq: 900 + Math.random() * 300, to: 2600 + Math.random() * 600, attack: 0.1 }); osc(S, { dur: 1.3, gain: 0.012, freq: 1850, to: 5000, attack: 0.1 }); } };
  const sBang = (x, y, z, big) => { const S = snd(x, y, z); if (!S) return;   // Knall: tiefer Wumms mit Nachhall, heller Peitschenknall
    nz(S, { dur: big ? 1.6 : 1.1, gain: big ? 0.85 : 0.6, freq: 260, sweep: 0.35, attack: 0.002 }); nz(S, { dur: 0.16, gain: 0.32, type: 'bandpass', freq: 1600, q: 0.8, attack: 0.001 });
    osc(S, { dur: 0.6, gain: 0.22, freq: 85, to: 38, attack: 0.004 }); nz(S, { when: 0.12, dur: 1.4, gain: 0.08, freq: 420, sweep: 0.5, attack: 0.1 }); };
  const sCrackle = (x, y, z, n, span) => { const S = snd(x, y, z); if (!S) return; for (let i = 0; i < n; i++) nz(S, { when: Math.random() * span, dur: 0.025 + Math.random() * 0.03, gain: 0.07 + Math.random() * 0.1, type: 'highpass', freq: 2200 + Math.random() * 3000, attack: 0.001 }); };
  const sSizzle = (x, y, z, dur) => { const S = snd(x, y, z); if (!S) return; nz(S, { when: 0.2, dur, gain: 0.045, type: 'highpass', freq: 5000, attack: 0.5 }); };

  // ---- Effektarten ----
  const pickC = (no) => { let c; do c = BUNT[Math.floor(Math.random() * BUNT.length)]; while (c === no); return c; };
  function sphere(i, n, out) {   // gleichmäßig verteilte Richtungen (Fibonacci-Kugel) mit etwas Zittern
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + Math.random() * 0.25;
    out.set(Math.cos(a) * r, y, Math.sin(a) * r); out.x += (Math.random() - 0.5) * 0.08; out.y += (Math.random() - 0.5) * 0.08; out.z += (Math.random() - 0.5) * 0.08; return out;
  }
  function plane(tilt) {   // Bildebene zur Kamera (für Herz, Stern, Ring): _r nach rechts, _u2 nach oben, leicht gekippt
    _f.set(camera.position.x - _t.x, 0, camera.position.z - _t.z).normalize(); _r.set(-_f.z, 0, _f.x);
    _u2.set(0, Math.cos(tilt), 0).addScaledVector(_f, Math.sin(tilt));
  }
  const _u2 = new THREE.Vector3(), _v = new THREE.Vector3();
  function burst(type, x, y, z, ca, cb) {
    const A = C[ca], B = C[cb]; _t.set(x, y, z); let big = false;
    const N = (n) => Math.max(8, Math.round(n * Q));
    switch (type) {
      case 'paeonie': { const n = N(150), sp = 13 + Math.random() * 3; for (let i = 0; i < n; i++) { sphere(i, n, _v).multiplyScalar(sp * (0.94 + Math.random() * 0.1)); spawn(x, y, z, _v.x, _v.y, _v.z, i % 5 ? A : B, 2.4, 1.7 + Math.random() * 0.5, 0.5, 1.5, 3.2, STROBE); }
        const m = N(36); for (let i = 0; i < m; i++) { sphere(i, m, _v).multiplyScalar(5.5); spawn(x, y, z, _v.x, _v.y, _v.z, B, 2.2, 1.3, 0.42, 1.6, 3, 0); }   // Kern in der Zweitfarbe
        flash(x, y, z, A, 26); break; }
      case 'chrys': { const n = N(110), sp = 14; for (let i = 0; i < n; i++) { sphere(i, n, _v).multiplyScalar(sp * (0.9 + Math.random() * 0.15)); spawn(x, y, z, _v.x, _v.y, _v.z, A, 2.2, 2.0 + Math.random() * 0.4, 0.42, 1.4, 3.6, TRAIL); }
        flash(x, y, z, A, 26); break; }
      case 'weide': { const n = N(90), sp = 12; for (let i = 0; i < n; i++) { sphere(i, n, _v).multiplyScalar(sp * (0.85 + Math.random() * 0.2)); spawn(x, y, z, _v.x, _v.y + 2, _v.z, C.gold, 1.9, 3.6 + Math.random() * 0.8, 0.4, 1.9, 2.4, TRAIL | STROBE, C.orange); }
        flash(x, y, z, C.gold, 30, 1.2); sSizzle(x, y, z, 3.4); big = true; break; }
      case 'ring': { const tilt = 0.25 + Math.random() * 0.7, rot = Math.random() * 6.283; plane(tilt); const n = N(90), sp = 14;
        for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rot; _v.copy(_r).multiplyScalar(Math.cos(a)).addScaledVector(_u2, Math.sin(a)).multiplyScalar(sp); spawn(x, y, z, _v.x, _v.y, _v.z, A, 2.6, 1.9, 0.5, 1.5, 2.6, STROBE); }
        const m = N(40); for (let i = 0; i < m; i++) { sphere(i, m, _v).multiplyScalar(6); spawn(x, y, z, _v.x, _v.y, _v.z, B, 2.2, 1.5, 0.42, 1.5, 2.6, 0); }
        flash(x, y, z, A, 24); break; }
      case 'herz': { plane(Math.random() * 0.25); const n = N(110), sp = 0.95;
        for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, hx = 16 * Math.sin(a) ** 3, hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
          _v.copy(_r).multiplyScalar(hx * sp).addScaledVector(_u2, (hy + 2) * sp); spawn(x, y, z, _v.x, _v.y, _v.z, C.rosa, 2.8, 2.1, 0.52, 1.5, 1.2, STROBE); }
        const m = N(30); for (let i = 0; i < m; i++) { sphere(i, m, _v).multiplyScalar(3); spawn(x, y, z, _v.x, _v.y, _v.z, C.rot, 2.4, 1.4, 0.4, 1.5, 2, 0); }
        flash(x, y, z, C.rosa, 26); break; }
      case 'stern': { plane(Math.random() * 0.2); const n = N(120), sp = 15, rot = Math.PI / 2 + (Math.random() - 0.5) * 0.4;
        for (let i = 0; i < n; i++) { const e = (i / n) * 10, k = Math.floor(e), u = e - k, r0 = k % 2 ? 0.4 : 1, r1 = k % 2 ? 1 : 0.4, a0 = rot + (k * Math.PI) / 5, a1 = rot + ((k + 1) * Math.PI) / 5;
          const px = Math.cos(a0) * r0 * (1 - u) + Math.cos(a1) * r1 * u, py = Math.sin(a0) * r0 * (1 - u) + Math.sin(a1) * r1 * u;
          _v.copy(_r).multiplyScalar(px * sp).addScaledVector(_u2, py * sp); spawn(x, y, z, _v.x, _v.y, _v.z, A, 2.6, 2.0, 0.5, 1.5, 1.5, STROBE); }
        flash(x, y, z, A, 24); break; }
      case 'knister': { const n = N(80), sp = 12; for (let i = 0; i < n; i++) { sphere(i, n, _v).multiplyScalar(sp * (0.8 + Math.random() * 0.3)); const j = spawn(x, y, z, _v.x, _v.y, _v.z, C.gold, 2.0, 2.4, 0.4, 1.6, 3, TRAIL | CRACK); extra[j] = 0.75 + Math.random() * 0.9; }
        flash(x, y, z, C.gold, 24); sCrackle(x, y, z, Math.round(36 * Q + 10), 1.6); break; }
      case 'wechsel': { const n = N(140), sp = 13.5; for (let i = 0; i < n; i++) { sphere(i, n, _v).multiplyScalar(sp * (0.95 + Math.random() * 0.08)); spawn(x, y, z, _v.x, _v.y, _v.z, A, 2.4, 2.1 + Math.random() * 0.4, 0.5, 1.5, 3, CHANGE | STROBE, B); }
        flash(x, y, z, A, 26); break; }
      case 'palme': { const n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random() * 0.3, el = 0.35 + Math.random() * 0.35; _v.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)).multiplyScalar(14);
          spawn(x, y, z, _v.x, _v.y, _v.z, C.gold, 3.2, 2.6, 0.95, 1.0, 6, TRAIL | HEAD); }
        const m = N(50); for (let i = 0; i < m; i++) { sphere(i, m, _v).multiplyScalar(4 + Math.random() * 3); spawn(x, y, z, _v.x, _v.y, _v.z, A, 2.2, 1.6, 0.4, 1.6, 2, STROBE); }
        flash(x, y, z, C.gold, 28, 1.1); big = true; break; }
      case 'blinker': { const n = N(130), sp = 12; for (let i = 0; i < n; i++) { sphere(i, n, _v).multiplyScalar(sp * (0.7 + Math.random() * 0.35)); spawn(x, y, z, _v.x, _v.y, _v.z, C.silber, 2.6, 2.8 + Math.random() * 0.6, 0.48, 2.2, 1.6, STROBE | GLIT); }
        flash(x, y, z, C.silber, 26); break; }
    }
    sBang(x, y, z, big);
  }

  // ---- Raketen ----
  const rockets = []; for (let i = 0; i < 40; i++) rockets.push({ on: false, t: 0, T: 1, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, type: '', ca: '', cb: '', acc: 0, px: 0, py: 0, pz: 0 });
  function rocket(x0, z0, x1, y1, z1, T, type, ca, cb, whistle) {
    const r = rockets.find((q) => !q.on); if (!r) return; const y0 = heightAt(x0, z0) + 0.4;
    Object.assign(r, { on: true, t: 0, T, x0, y0, z0, x1, y1, z1, type, ca, cb, acc: 0, px: x0, py: y0, pz: z0 });
    sLaunch(x0, y0, z0, whistle);
  }
  function updateRockets(dt) {
    for (const r of rockets) {
      if (!r.on) continue; r.t += dt; const u = Math.min(1, r.t / r.T), e = 1 - (1 - u) * (1 - u);
      const x = r.x0 + (r.x1 - r.x0) * u, y = r.y0 + (r.y1 - r.y0) * e, z = r.z0 + (r.z1 - r.z0) * u + Math.sin(r.t * 17 + r.x0) * 0.08;
      const vx = (x - r.px) / Math.max(dt, 1e-3), vy = (y - r.py) / Math.max(dt, 1e-3), vz = (z - r.pz) / Math.max(dt, 1e-3);
      // Kopf (nur ein Bild lang) und Funkenspur nach unten
      spawn(x, y, z, 0, 0, 0, C.gold, 3.2, 0.035, 0.55, 0, 0, 0);
      r.acc += dt * 70 * Q; while (r.acc >= 1) { r.acc -= 1; const k = Math.random(); spawn(x - vx * dt * k, y - vy * dt * k, z - vz * dt * k, (Math.random() - 0.5) * 1.4 - vx * 0.08, -1 - Math.random() * 2 - vy * 0.1, (Math.random() - 0.5) * 1.4 - vz * 0.08, k < 0.2 ? C.weiss : C.orange, 1.5, 0.35 + Math.random() * 0.45, 0.22, 2.5, 3, 0); }
      r.px = x; r.py = y; r.pz = z;
      if (u >= 1) { r.on = false; burst(r.type, x, y, z, r.ca, r.cb); }
    }
  }

  // ---- Ablauf: Schüsse nach Zeitplan ----
  const plan = []; let now = 0, showEnd = 0, shows = 0, bursts = 0;
  const MID = ['chrys', 'ring', 'herz', 'wechsel', 'knister', 'stern', 'palme', 'weide', 'blinker', 'paeonie'];
  function shot(at, type, cx, cz, side, depth, h, ca, cb) { plan.push({ at, type, x: cx + _r.x * side + _f.x * depth, z: cz + _r.z * side + _f.z * depth, y: h, ca, cb, w: Math.random() < 0.45 }); }
  const stF = new THREE.Vector3(0, 0, -1), stR = new THREE.Vector3(1, 0, 0); let stX = 0, stZ = 0, stY = 0;
  function show(x = 0, z = 0, n = 4) {
    const busy = now < showEnd - 1;
    if (busy) {   // läuft schon eins: eine Extra-Salve obendrauf, an derselben Stelle
      _f.copy(stF); _r.copy(stR); const t0 = now + 0.15;
      for (let i = 0; i < n; i++) shot(t0 + i * 0.25, MID[Math.floor(Math.random() * MID.length)], stX, stZ, (Math.random() - 0.5) * 34, (Math.random() - 0.5) * 14, stY + 20 + Math.random() * 9, pickC(), pickC());
      showEnd = Math.max(showEnd, t0 + n * 0.25 + 5); return;
    }
    // Bühne: steht man am Platz (vor dem großen Baum), liegt sie hinter einem, 40 m über die Häuser hinaus, und der Blick dreht sich dorthin;
    // etwas weiter weg vor dem Blick (höchstens 45 m vom Platz); ganz woanders (Türchen 24 im Kalender) über dem Platz selbst
    const px = camera.position.x, pz = camera.position.z, dc = Math.hypot(px - x, pz - z);
    camera.getWorldDirection(_f); _f.y = 0; if (_f.lengthSq() < 1e-4) _f.set(0, 0, -1); _f.normalize();
    let cx, cz, turn = false;
    if (dc > 70) { cx = x; cz = z; _f.set(x - px, 0, z - pz).normalize(); }
    else if (dc < 22) { if (dc > 0.5) _f.set((px - x) / dc, 0, (pz - z) / dc); cx = x + _f.x * (dc + 40); cz = z + _f.z * (dc + 40); turn = true; }
    else { cx = px + _f.x * 44; cz = pz + _f.z * 44; const dx = cx - x, dz = cz - z, dd = Math.hypot(dx, dz); if (dd > 45) { cx = x + (dx / dd) * 45; cz = z + (dz / dd) * 45; } _f.set(cx - px, 0, cz - pz).normalize(); turn = true; }
    _r.set(-_f.z, 0, _f.x); stF.copy(_f); stR.copy(_r); stX = cx; stZ = cz;
    if (turn) face?.(cx, cz, 0.32);
    const t0 = now + (turn ? 1.0 : 0.15), gy = heightAt(cx, cz); stY = gy;
    const H = () => gy + 20 + Math.random() * 9, S = () => (Math.random() - 0.5) * 34, D = () => (Math.random() - 0.5) * 14;
    shows++;
    let t = t0; const c1 = pickC();
    shot(t, 'paeonie', cx, cz, -11, 0, gy + 23, c1, 'silber'); shot(t + 0.05, 'paeonie', cx, cz, 11, 0, gy + 23, c1, 'silber'); t += 1.3;   // Eröffnung: zwei gleiche links und rechts
    const mid = [...MID].sort(() => Math.random() - 0.5), m = Math.round(4 + n * 1.2);
    for (let i = 0; i < m; i++) {
      const ty = mid[i % mid.length], ca = pickC(), cb = pickC(ca);
      shot(t, ty, cx, cz, S(), D(), H(), ca, cb);
      if (i % 3 === 2) shot(t + 0.2, 'chrys', cx, cz, S(), D(), H() - 4, pickC(), pickC());   // ab und zu ein Doppelschlag
      t += ty === 'weide' || ty === 'palme' ? 1.25 : 0.75 + Math.random() * 0.35;
    }
    t += 0.9;   // kurz Luft holen …
    const fin = Math.round(8 + n * 1.5);   // … dann das Finale: dichte Salve, Weidenvorhang, Knistern und Blinker obendrauf
    for (let i = 0; i < fin; i++) shot(t + i * (2.4 / fin), ['chrys', 'paeonie', 'wechsel', 'knister'][i % 4], cx, cz, ((i / (fin - 1)) - 0.5) * 40 + (Math.random() - 0.5) * 6, D(), H(), pickC(), pickC());
    t += 2.6;
    for (let i = 0; i < 5; i++) shot(t + i * 0.08, 'weide', cx, cz, (i - 2) * 11, D() * 0.5, gy + 27 + Math.random() * 3, 'gold', 'gold');
    shot(t + 0.6, 'knister', cx, cz, -6, 0, gy + 22, 'gold', 'gold'); shot(t + 0.65, 'knister', cx, cz, 6, 0, gy + 22, 'gold', 'gold');
    shot(t + 1.1, 'blinker', cx, cz, 0, 0, gy + 30, 'silber', 'silber');
    showEnd = t + 6;
  }
  function launchDue() {
    for (let i = plan.length - 1; i >= 0; i--) {
      const s = plan[i]; if (now < s.at) continue; plan.splice(i, 1);
      const T = 1.25 + Math.random() * 0.45, bx = s.x + (Math.random() - 0.5) * 3, bz = s.z + (Math.random() - 0.5) * 3;
      rocket(bx, bz, s.x + (Math.random() - 0.5) * 4, s.y, s.z + (Math.random() - 0.5) * 4, T, s.type, s.ca, s.cb, s.w);
      bursts++;
    }
  }

  // ---- jedes Bild ----
  function update(t, dt) {
    if (dt <= 0) return; dt = Math.min(dt, 0.05); now += dt;   // Ablauf und Funken laufen auf derselben (gedeckelten) Uhr
    if (plan.length) launchDue();
    updateRockets(dt);
    // Lichtblitze
    for (const f of flashes) { if (!f.visible) continue; const d = f.userData; d.t += dt; const k = Math.max(0, 1 - d.t / 0.35); if (k <= 0) { f.visible = false; continue; } f.material.opacity = Math.min(1, k * k * 0.32 * d.k); f.scale.setScalar(d.s * (1.1 + 0.5 * (1 - k))); }
    if (hemi) {
      const dec = Math.exp(-dt * 5); glowRGB[0] *= dec; glowRGB[1] *= dec; glowRGB[2] *= dec; const g = glowRGB[0] + glowRGB[1] + glowRGB[2];
      if (g > 0.01) { const k = 0.2, kg = 0.1; hemi.color.setRGB(hemiSky.r + Math.min(1.2, glowRGB[0] * k), hemiSky.g + Math.min(1.2, glowRGB[1] * k), hemiSky.b + Math.min(1.2, glowRGB[2] * k)); hemi.groundColor.setRGB(hemiGround.r + Math.min(0.6, glowRGB[0] * kg), hemiGround.g + Math.min(0.6, glowRGB[1] * kg), hemiGround.b + Math.min(0.6, glowRGB[2] * kg)); glowOn = true; }
      else if (glowOn) { hemi.color.copy(hemiSky); hemi.groundColor.copy(hemiGround); glowOn = false; glowRGB[0] = glowRGB[1] = glowRGB[2] = 0; }
    }
    if (!nAlive) { if (points.visible) points.visible = false; return; }
    points.visible = true;
    mat.uniforms.uScale.value = 1.7 * pxHeight() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));   // 1,7: die Größen unten meinen den sichtbaren Kern, der Schein reicht weiter
    let crackles = 0, cx = 0, cy = 0, cz = 0, top = 0; const ph = now * 23;
    for (let i = 0; i < hi; i++) {
      if (!alive[i]) continue; const j = i * 3;
      life[i] += dt; const u = life[i] / ttl[i];
      if (u >= 1) {
        alive[i] = 0; nAlive--; size[i] = 0; col[j] = col[j + 1] = col[j + 2] = 0;
        if (flags[i] & CRACK) { for (let k = 0; k < 3; k++) spawn(pos[j], pos[j + 1], pos[j + 2], (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, C.weiss, 3.4, 0.09 + Math.random() * 0.12, 0.42, 3, 0, 0); crackles++; cx = pos[j]; cy = pos[j + 1]; cz = pos[j + 2]; }
        continue;
      }
      if (flags[i] & CRACK && life[i] > extra[i]) { ttl[i] = life[i]; continue; }   // Knister-Kometen zerplatzen zu ihrer Zeit (im nächsten Bild)
      const fl = flags[i], dr = Math.exp(-drag[i] * dt);
      vel[j] *= dr; vel[j + 1] = vel[j + 1] * dr - grav[i] * dt; vel[j + 2] *= dr;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      let b = u < 0.04 ? 0.6 + u * 10 : Math.pow(1 - u, 1.35);
      if (fl & STROBE && u > (fl & GLIT ? 0.25 : 0.62)) b *= Math.sin(ph + i * 2.7) > 0.15 ? 1.5 : 0.08;
      if (fl & CHANGE) { const m = Math.min(1, Math.max(0, (u - 0.32) / 0.18)); col[j] = (base[j] + (col2[j] - base[j]) * m) * b; col[j + 1] = (base[j + 1] + (col2[j + 1] - base[j + 1]) * m) * b; col[j + 2] = (base[j + 2] + (col2[j + 2] - base[j + 2]) * m) * b; }
      else { col[j] = base[j] * b; col[j + 1] = base[j + 1] * b; col[j + 2] = base[j + 2] * b; }
      size[i] = size0[i] * (0.55 + 0.45 * (1 - u)) * (fl & HEAD ? 1 + Math.sin(ph * 1.7 + i) * 0.15 : 1);
      if (fl & TRAIL) {   // Glitzerschweif: kleine Funken bleiben hinter dem Stern zurück
        emit[i] += dt * (fl & HEAD ? 60 : 22) * Q * (1 - u * 0.6);
        while (emit[i] >= 1) { emit[i] -= 1; const w = fl & HEAD || base[j] > base[j + 2] * 1.5 ? C.gold : C.silber;
          spawn(pos[j] + (Math.random() - 0.5) * 0.2, pos[j + 1] + (Math.random() - 0.5) * 0.2, pos[j + 2] + (Math.random() - 0.5) * 0.2, vel[j] * 0.06 + (Math.random() - 0.5) * 0.6, vel[j + 1] * 0.06 - 0.4, vel[j + 2] * 0.06 + (Math.random() - 0.5) * 0.6, w, 1.25 * b + 0.2, 0.5 + Math.random() * (fl & HEAD ? 0.9 : 0.6), 0.24, 1.5, 2.2, STROBE | GLIT); }
      }
      if (i + 1 > top) top = i + 1;
    }
    const up = hi; hi = nAlive ? Math.max(top, spawnTop) : 0; spawnTop = 0;
    if (crackles > 2) sCrackle(cx, cy, cz, Math.min(10, crackles), 0.15);
    geo.setDrawRange(0, hi);
    aPos.needsUpdate = aCol.needsUpdate = aSize.needsUpdate = true;
    aPos.clearUpdateRanges(); aPos.addUpdateRange(0, up * 3); aCol.clearUpdateRanges(); aCol.addUpdateRange(0, up * 3); aSize.clearUpdateRanges(); aSize.addUpdateRange(0, up);
  }

  return {
    show, update,
    step(sec) { for (let k = 0; k < sec * 30; k++) update(0, 1 / 30); },   // für Tests: Zeit vorspulen
    busy: () => now < showEnd || plan.length > 0 || nAlive > 0,
    info: () => ({ shows, bursts, planned: plan.length, alive: nAlive, rockets: rockets.filter((r) => r.on).length, max: MAX, end: Math.max(0, showEnd - now) }),
  };
}
