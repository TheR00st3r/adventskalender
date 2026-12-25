// Dosenwerfen am Weihnachtsmarkt: drei Schneebälle je Runde gegen eine Dosenpyramide; später wackelt sie, wird höher, fährt hin und her und hat eine schwere Eisendose.
// Antippen/Klick = dorthin werfen, schnelles Wischen trägt den Ball ein Stück weiter; Tasten: Pfeile/WASD zielen, Leertaste werfen.
// Eigene kleine Physik (Stützen, Fallen, Abprallen), Rekord in localStorage „dosenwerfen“. Platz ohne den Zufallsstrom der Welt; die Runden nutzen Math.random.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic, snowRoof, snowHeap, firGarland } from './geom.js';
import { goal as ziel } from './rekorde.js';

const CAN_R = 0.1, CAN_H = 0.23, BALL_R = 0.085, SHELF_Y = 1.1, SHELF_Z = -0.45, GAP = 0.21;
const HIT = BALL_R + CAN_R, GRAZE = 0.235, SOLID = 0.13;   // Trefferabstände (Meter): voll, gestreift, schwere Dose
export const BALLS = 3, WIN_ROUND = 3;
const COLORS = [0xe0454a, 0x3f9e5e, 0x3f7fd0, 0xe8b23a], IRON = 0x565c6b;
const FLY_S = 0.34;

// Aufbau je Runde: Reihen, Wackeln (m je Reihe), Fahren (Ausschlag, Tempo), schwere Dose
export function roundSpec(n) {
  const list = [{ rows: 3 }, { rows: 3, wobble: 0.04 }, { rows: 4 }, { rows: 3, amp: 0.45, speed: 1.4 }, { rows: 4, wobble: 0.025, iron: true }];
  const s = list[n - 1] || { rows: 4, amp: 0.4, speed: Math.min(2.6, 1.3 + (n - 6) * 0.18), iron: true, wobble: n > 7 ? 0.02 : 0 };
  return { wobble: 0, amp: 0, speed: 0, iron: false, ...s };
}
const hint = (s) => (s.amp ? 'Das Brett fährt – ziel ein Stück voraus!' : s.iron ? 'Die dunkle Eisendose braucht einen Volltreffer.' : s.wobble ? 'Die Dosen wackeln!' : s.rows > 3 ? 'Jetzt sind es zehn Dosen.' : 'Unten in die Mitte zielen!');

// Dosenetikett: heller Grund (die Farbe kommt je Dose dazu), Blechränder und ein Stern
function canTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#9aa2b4'; g.fillRect(0, 0, 256, 7); g.fillRect(0, 57, 256, 7); g.fillStyle = '#e8e8e8'; g.fillRect(0, 7, 256, 4); g.fillRect(0, 53, 256, 4);
  g.fillStyle = '#fff6d0'; g.strokeStyle = '#8a8f9c'; g.lineWidth = 2;
  for (let k = 0; k < 4; k++) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 7 : 16; g.lineTo(32 + k * 64 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function signTexture(w, h, text, size) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
  g.fillStyle = '#8c2430'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd97a'; g.lineWidth = 10; g.strokeRect(9, 9, w - 18, h - 18);
  g.fillStyle = '#ffedb8'; g.font = `bold ${size}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createDosenwerfen({ scene, camera, canvas, player, things, playerBlockers, figBlockers, audio, glowTex, heightAt, site, clearArea, onThing, setPrompt, canStart, onStart, drunk }) {
  const { x: SX, z: SZ, fx, fz } = site, rx = fz, rz = -fx, face = Math.atan2(fx, fz), gy = heightAt(SX, SZ);
  const at = (right, front) => ({ x: SX + rx * right + fx * front, z: SZ + rz * right + fz * front });
  clearArea?.(SX, SZ, 2);

  // ---- Bude: Tresen vorn, hinten das Dosenbrett vor rotem Tuch, gestreiftes Dach mit großem Schild ----
  const root = new THREE.Group(); root.position.set(SX, gy, SZ); root.rotation.y = face; scene.add(root);
  {
    const deco = new THREE.Group(); root.add(deco);
    const lam = (c, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e) });
    const wood = lam(0x7a4c24), dark = lam(0x4a2e18), light = lam(0xd9c7a0), snow = lam(0xf6f9ff), red = lam(0xc4262e), white = lam(0xf4efe6), cloth = lam(0x2c1c3c, 0.55), ball = lam(0xf4f8ff, 0.3);
    const mesh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); deco.add(o); return o; };
    const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
    for (const k of [-1, 1]) {
      box(0.12, 2.55, 0.12, wood, k * 1.3, 1.27, 0.5); box(0.12, 2.65, 0.12, wood, k * 1.3, 1.32, -0.8);
      box(0.08, 0.8, 1.3, wood, k * 1.3, 0.4, -0.15);
      mesh(snowHeap(k), snow, k * 1.42, -0.015, 0.5).scale.set(0.42, 0.17, 0.5);
      for (let i = 0; i < 5; i++) mesh(new THREE.SphereGeometry(0.085, 10, 8), i % 2 ? white : red, k * 1.3, 1.1 + i * 0.28, 0.58);   // Zuckerperlen an den Pfosten
    }
    box(2.6, 0.78, 0.1, wood, 0, 0.39, 0.5); box(2.76, 0.07, 0.34, light, 0, 0.81, 0.5);
    for (let i = 0; i < 11; i++) box(0.025, 0.7, 0.02, dark, -1.15 + i * 0.23, 0.4, 0.556);
    box(2.6, 2.4, 0.08, wood, 0, 1.2, -0.82); box(2.48, 1.4, 0.03, cloth, 0, 1.76, -0.765);
    box(2.5, 0.07, 0.36, light, 0, SHELF_Y - 0.035, SHELF_Z); for (const k of [-1, 1]) box(0.07, SHELF_Y, 0.07, dark, k * 1.2, SHELF_Y / 2, SHELF_Z);
    for (let i = 0; i < 10; i++) { const m = i % 2 ? white : red; box(0.28, 0.07, 1.55, m, -1.26 + i * 0.28, 2.56, -0.14).rotation.x = 0.12; box(0.27, 0.2, 0.04, m, -1.26 + i * 0.28, 2.37, 0.66); }
    { const sn = snowRoof(snow, 2.9, 1.65); sn.position.set(0, 2.595, -0.14); sn.rotation.x = 0.12; deco.add(sn); }   // auf den Streifen, gleiche Neigung
    deco.add(firGarland(-1.28, 1.28, 0.76, 0.62, 3, 0.11));
    for (const [x, y] of [[0.78, 0.9], [0.95, 0.9], [1.12, 0.9], [0.86, 1.03], [1.03, 1.03], [0.95, 1.16]]) { const g = new THREE.IcosahedronGeometry(BALL_R, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.11 * Math.sin(p.getX(i) * 70 + x * 9) * Math.sin(p.getY(i) * 60 + y * 7) + 0.07 * Math.sin(p.getZ(i) * 90); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); mesh(g, ball, x, y, 0.5); }   // Schneebälle am Tresen
    // Rückseite: Bretter, Girlande
    for (let i = 0; i < 11; i++) box(0.025, 2.3, 0.02, dark, -1.15 + i * 0.23, 1.17, -0.868);
    deco.add(firGarland(-1.22, 1.22, 2.26, -0.93, 3, 0.14));
    mergeStatic(deco, true);
    const cols = [0xff6a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a], bulbs = [[], [], [], []];
    for (let i = 0; i < 14; i++) bulbs[i % 4].push(new THREE.SphereGeometry(0.045, 8, 6).translate(-1.3 + i * 0.2, 2.24 - Math.abs(Math.sin(i * 0.9)) * 0.04, 0.7));
    cols.forEach((c, n) => root.add(new THREE.Mesh(mergeGeometries(bulbs[n], false), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.6) }))));
    const sign = new THREE.MeshBasicMaterial({ map: signTexture(768, 176, 'Dosenwerfen', 100), color: 0xe4e4e4 });
    const board = (w, h, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), sign); m.position.set(0, y, z); m.rotation.y = ry; root.add(m); };
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.56, 0.06), dark); back.position.set(0, 2.68, 0.7); root.add(back);
    board(2.22, 0.5, 2.68, 0.735); board(2.22, 0.5, 2.68, 0.665, Math.PI); board(1.6, 0.37, 1.7, -0.885, Math.PI);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc070, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(4.2, 3.4, 1); glow.position.set(0, 1.9, -1.1); root.add(glow);
  }

  // ---- Dosen (eine Instanzgruppe) und der fliegende Schneeball ----
  const MAX = 10;
  const label = canTexture(), canMat = new THREE.MeshPhongMaterial({ map: label, specular: 0x999999, shininess: 60 });
  // jede Dose leuchtet ein wenig in ihrer eigenen Farbe, sonst verschwimmt sie nachts in der dunklen Bude
  canMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.55;'); };
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(CAN_R, CAN_R, CAN_H, 16), canMat, MAX);
  mesh.frustumCulled = false; root.add(mesh);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 14, 10), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x555a66 })); ball.visible = false; root.add(ball);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  // Schneespritzer: kleine Flocken, die kurz auseinanderfliegen (die großen Wölkchen des Dorfs würden die Dosen verdecken)
  const FLAKES = 24, snow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.028, 0), new THREE.MeshBasicMaterial({ color: 0xeaf2ff }), FLAKES), flakes = [];
  snow.frustumCulled = false; snow.visible = false; root.add(snow);
  function splash(x, y, z, n = 12) { for (let i = 0; i < n; i++) { flakes.push({ x, y, z, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.8 - 0.3, vz: Math.random() * 0.9, life: 0.35 + Math.random() * 0.25 }); } flakes.splice(0, flakes.length - FLAKES); }
  function drift(dt) {
    for (let i = flakes.length - 1; i >= 0; i--) { const f = flakes[i]; f.life -= dt; if (f.life <= 0) { flakes.splice(i, 1); continue; } f.vy -= 6 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; }
    flakes.forEach((f, i) => { dummy.position.set(f.x, f.y, f.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(Math.min(1, f.life * 4)); dummy.updateMatrix(); snow.setMatrixAt(i, dummy.matrix); });
    dummy.scale.setScalar(1); snow.count = flakes.length; snow.visible = flakes.length > 0; snow.instanceMatrix.needsUpdate = true;
  }
  let cans = [], spec = roundSpec(1), clock = 0;
  function stack(n) {
    spec = roundSpec(n); cans = [];
    for (let r = 0; r < spec.rows; r++) for (let c = 0; c < spec.rows - r; c++) {
      const bx = (c - (spec.rows - r - 1) / 2) * GAP, by = SHELF_Y + CAN_H / 2 + r * CAN_H;
      cans.push({ r, c, bx, by, x: bx, y: by, z: SHELF_Z, vx: 0, vy: 0, vz: 0, tx: 0, tz: 0, wx: 0, wz: 0, ry: (c * 1.7 + r * 2.3) % 6, down: false, rest: false, delay: 0, shake: 0, iron: false });
    }
    if (spec.iron) cans[1 + Math.floor(Math.random() * (spec.rows - 2))].iron = true;   // unten, nicht ganz außen
    cans.forEach((k, i) => mesh.setColorAt(i, col.set(k.iron ? IRON : COLORS[(k.r + k.c) % COLORS.length])));
    mesh.count = cans.length; mesh.instanceColor.needsUpdate = true;
    pose();
  }
  const offset = (can, t) => (spec.amp ? Math.sin(t * spec.speed) * spec.amp : 0) + (spec.wobble ? Math.sin(t * 3.1 + can.r * 0.9) * spec.wobble * can.r : 0);
  function pose() {
    cans.forEach((k, i) => {
      if (!k.down) { k.x = k.bx + offset(k, clock); k.y = k.by; k.z = SHELF_Z; }
      dummy.position.set(k.x, k.y, k.z); k.shake = Math.max(0, k.shake - 0.02);
      dummy.rotation.set(k.tx, k.ry, k.tz + Math.sin(clock * 30) * k.shake * 0.25); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  stack(1);

  // ---- Physik ----
  function knock(k, vx, vy, vz, delay = 0) {
    if (k.down) return false;
    k.down = true; k.delay = delay; k.vx = vx; k.vy = vy; k.vz = vz; k.wx = vz * 4 + (Math.random() - 0.5) * 5; k.wz = -vx * 5 + (Math.random() - 0.5) * 4;
    S.points += 10; S.knocked++;
    return true;
  }
  function support() {   // jede Dose ruht auf zwei darunter: fehlt eine, kippt sie zur Lücke hin und rollt vorn vom Brett
    for (const k of cans) {
      if (k.down || !k.r) continue;
      const l = cans.find((o) => o.r === k.r - 1 && o.c === k.c), r = cans.find((o) => o.r === k.r - 1 && o.c === k.c + 1);
      if (l.down || r.down) knock(k, (l.down ? -0.3 : 0) + (r.down ? 0.3 : 0) + (Math.random() - 0.5) * 0.2, 0.2, 0.55 + Math.random() * 0.4, 0.07);
    }
  }
  function hit(hx, hy) {   // der Ball erreicht die Dosenebene bei (hx, hy)
    let n = 0, clang = false;
    for (const k of cans) {
      if (k.down) continue;
      const dx = k.x - hx, dy = k.y - hy, d = Math.hypot(dx, dy * 0.85);
      if (k.iron) {
        if (d < SOLID) { n += knock(k, dx * 6, 0.9, -1.6) ? 1 : 0; clang = true; } else if (d < GRAZE) { k.shake = 1; clang = true; }
      } else if (d < HIT) n += knock(k, dx * 9, 1.1 + dy * 5 + Math.random() * 0.4, -(1.6 + Math.random())) ? 1 : 0;
      else if (d < GRAZE) n += knock(k, dx * 4, 0.5, -0.7) ? 1 : 0;
    }
    if (n) audio?.canHit?.(Math.min(1, n / 3)); else if (clang) audio?.canClonk?.();
    return n || clang;
  }
  function fall(dt) {
    let moving = false;
    for (const k of cans) {
      if (!k.down || k.rest) continue;
      moving = true;
      if (k.delay > 0) { k.delay -= dt; continue; }
      const above = k.y > SHELF_Y;
      k.vy -= 9.8 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.tx += k.wx * dt; k.tz += k.wz * dt;
      if (k.z < -0.66) { k.z = -0.66; k.vz = Math.abs(k.vz) * 0.4; audio?.canDrop?.(0.5); }   // Rückwand
      if (k.z > 0.34 && k.y < 0.9) { k.z = 0.34; k.vz = -Math.abs(k.vz) * 0.4; }             // Tresen
      if (Math.abs(k.x) > 1.15) { k.x = Math.sign(k.x) * 1.15; k.vx *= -0.4; }
      const floor = above && Math.abs(k.z - SHELF_Z) < 0.18 ? SHELF_Y + CAN_R : CAN_R;
      if (k.y <= floor && k.vy < 0) {
        k.y = floor;
        if (k.vy < -0.9) audio?.canDrop?.(Math.min(1, -k.vy / 4));
        k.vy = -k.vy * 0.28; k.vx *= 0.6; k.vz = k.vz * 0.6 + (floor > SHELF_Y ? 0.35 : 0); k.wx *= 0.5; k.wz *= 0.5;
        if (floor === CAN_R && k.vy < 0.35) { k.rest = true; k.tx = Math.PI / 2; k.tz = Math.round(k.tz / Math.PI) * Math.PI + 0.3 * Math.sin(k.ry); }   // liegt
      }
      for (const o of cans) if (!o.down && !o.iron && Math.hypot(k.vx, k.vz) > 1.1 && Math.hypot(o.x - k.x, o.y - k.y, o.z - k.z) < CAN_R * 1.6) knock(o, k.vx * 0.5, 0.4, k.vz * 0.5 + 0.2);
    }
    return moving;
  }

  // ---- Zustand ----
  let rec = { best: 0 };
  try { const s = JSON.parse(localStorage.getItem('dosenwerfen') || 'null'); if (s) rec = { best: s.best | 0 }; } catch { /* egal */ }
  const S = { on: false, phase: 'off', round: 1, balls: BALLS, points: 0, knocked: 0, t: 0, record: false };
  let flight = null;
  const thing = { x: at(0, 0.9).x, z: at(0, 0.9).z, see: { x: SX, z: SZ }, w: 1.3, r: 2.6, label: '🥫 Dosenwerfen spielen', action: () => start() };
  things.push(thing);
  for (const k of [-1.05, -0.35, 0.35, 1.05]) for (const f of [0.15, -0.5]) playerBlockers.push({ ...at(k, f), r: 0.55 });
  figBlockers.push({ x: SX, z: SZ, r: 1.8 });

  // ---- Oberfläche ----
  const $ = (id) => document.getElementById(id);
  const hud = $('dw-hud'), status = $('dw-status'), info = $('dw-info'), recEl = $('dw-record'), btnNew = $('dw-new'), btnOk = $('dw-ok');
  const pad = document.createElement('div'); pad.id = 'dw-pad'; pad.hidden = true; canvas.after(pad);   // Wurffläche über dem Bild, unter den Bedienelementen
  const cross = $('dw-cross');
  btnNew?.addEventListener('click', () => newGame()); btnOk?.addEventListener('click', () => stop()); $('dw-exit')?.addEventListener('click', () => stop());

  function paint(text) {
    if (!hud) return;
    if (text !== undefined) status.textContent = text;
    btnNew.hidden = btnOk.hidden = S.phase !== 'over';
    info.innerHTML = `<span>Runde <b>${S.round}</b></span><span><b>${S.points}</b> Punkte</span><span class="dw-balls" aria-label="${S.balls} Schneebälle">${'<i></i>'.repeat(S.balls)}${'<i class="used"></i>'.repeat(BALLS - S.balls)}</span>`;
    recEl.textContent = '🏆 Rekord: ' + (rec.best ? rec.best + ' Punkte' : '–') + ' · ' + ziel('dosen', true);
    hud.dataset.phase = S.phase;
  }
  function round(n) {
    S.round = n; S.balls = BALLS; S.phase = 'throw'; S.t = 0; flight = null; ball.visible = false; stack(n);
    paint(`Runde ${n}: ${hint(spec)}`);
  }
  function newGame() { if (!S.on) return; S.points = 0; S.knocked = 0; S.record = false; round(1); }
  function save() { if (S.points > rec.best) { rec = { best: S.points }; S.record = true; try { localStorage.setItem('dosenwerfen', JSON.stringify(rec)); } catch { /* egal */ } } }

  // Wurf auf den Punkt (x, y) der Dosenebene (Buden-Koordinaten)
  const tipsy = () => drunk?.info().shown || 0;
  const wobble = () => { const k = tipsy(); return { x: (Math.sin(clock * 1.9) + 0.4 * Math.sin(clock * 4.3)) * 0.12 * k, y: (Math.cos(clock * 2.3) + 0.4 * Math.sin(clock * 3.7)) * 0.08 * k }; };
  const _p = new THREE.Vector3(), _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
  function throwAt(x, y) {
    if (!S.on || S.phase !== 'throw' || flight || S.balls <= 0) return false;
    const to = new THREE.Vector3(Math.max(-1.2, Math.min(1.2, x)), Math.max(0.75, Math.min(2.3, y)), SHELF_Z);
    root.updateMatrixWorld(true);
    const from = root.worldToLocal(camera.localToWorld(_p.set(0.12, -0.32, -0.6)).clone());
    flight = { from, to, t: 0 }; S.balls--; ball.visible = true; ball.position.copy(from); audio?.whoosh?.(); paint();
    return true;
  }
  function screenToPlane(px, py) {   // Bildschirmpunkt -> Punkt auf der Dosenebene, so wie gerade gezeichnet (auch mit Schwips)
    const pick = () => {
      camera.updateMatrixWorld(); root.updateMatrixWorld(true);
      _ndc.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2); _ray.setFromCamera(_ndc, camera);
      const o = root.worldToLocal(_ray.ray.origin.clone()), d = _ray.ray.direction.clone().applyQuaternion(root.quaternion.clone().invert());
      const k = (SHELF_Z - o.z) / d.z; return k > 0 ? { x: o.x + d.x * k, y: o.y + d.y * k } : null;
    };
    return drunk?.swayed ? drunk.swayed(pick) : pick();
  }
  function planeToScreen(x, y) {
    const put = () => { camera.updateMatrixWorld(); root.updateMatrixWorld(true); const v = root.localToWorld(_p.set(x, y, SHELF_Z)).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
    return drunk?.swayed ? drunk.swayed(put) : put();
  }
  function throwScreen(px, py) { const q = screenToPlane(px, py), w = wobble(); return q ? throwAt(q.x + w.x, q.y + w.y) : false; }

  // Zielen: Maus schwebt, Finger zieht, Tasten schieben; geworfen wird beim Loslassen bzw. mit Leertaste
  const aim = { x: 0, y: 0, show: false }, held = new Set();
  let drag = null;
  const setAim = (px, py) => { aim.x = Math.max(0, Math.min(innerWidth, px)); aim.y = Math.max(0, Math.min(innerHeight, py)); aim.show = true; };
  pad.addEventListener('pointerdown', (e) => { if (drag || e.button > 0) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch { /* egal */ } drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; setAim(e.clientX, e.clientY); });
  pad.addEventListener('pointermove', (e) => { if (drag ? e.pointerId === drag.id : e.pointerType === 'mouse') setAim(e.clientX, e.clientY); });
  pad.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, quick = performance.now() - drag.t < 350, k = quick && Math.hypot(dx, dy) > 40 ? 0.35 : 0;   // schnelles Wischen: der Ball fliegt etwas weiter
    drag = null; throwScreen(e.clientX + dx * k, e.clientY + dy * k);
    if (e.pointerType !== 'mouse') aim.show = false;
  });
  pad.addEventListener('pointercancel', () => { drag = null; });
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  pad.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });   // keine Browser-Gesten nach dem Wischen (sie verschlucken sonst den nächsten Knopfdruck)
  pad.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); drag = null; });

  // ---- Kamera: die Pyramide formatfüllend neben bzw. über die Bedienleiste rücken ----
  const goal = new THREE.Vector3(), look = new THREE.Vector3();
  function poseCamera(dt) {
    const W = innerWidth, H = innerHeight, r = hud?.getBoundingClientRect();
    const side = r && r.left + r.width / 2 > W * 0.65;   // Querformat am Handy: Leiste rechts (auf breiten Fenstern liegt sie unten in der Mitte)
    const top = side ? Math.min(40, H * 0.1) : Math.min(110, H * 0.14), x0 = 6, x1 = side ? r.left - 6 : W - 6;
    const bottom = side || !r ? H - 6 : Math.max(top + 140, r.top - 6), fw = x1 - x0, fh = bottom - top;
    const tan = Math.tan(camera.fov * Math.PI / 360), need = 1.25 + 2 * spec.amp * 0.8;
    const d = Math.max(1.3, 1.4 / (2 * tan * fh / H), need / (2 * tan * camera.aspect * fw / W));
    const c = at(0, SHELF_Z), p = at(0, SHELF_Z + d);
    look.set(c.x, gy + 1.5, c.z); goal.set(p.x, gy + 1.8, p.z);
    camera.position.lerp(goal, 1 - Math.exp(-dt * 7)); camera.lookAt(look);
    camera.setViewOffset(W, H, Math.round(W / 2 - (x0 + x1) / 2), Math.round(H / 2 - (top + bottom) / 2), W, H);
  }
  function paintCross() {
    if (!cross) return;
    cross.hidden = !aim.show || S.phase !== 'throw';
    if (cross.hidden) return;
    let px = aim.x, py = aim.y;
    if (tipsy() > 0) { const q = screenToPlane(px, py), w = wobble(); if (q) [px, py] = planeToScreen(q.x + w.x, q.y + w.y); }   // das Fadenkreuz torkelt mit
    cross.style.left = px.toFixed(1) + 'px'; cross.style.top = py.toFixed(1) + 'px';
  }

  function update(dt, blocked) {
    if (!S.on) return;
    if (blocked) { held.clear(); drag = null; poseCamera(dt); return; }
    const step = innerHeight * 0.4 * dt;
    const dx = (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0), dy = (held.has('ArrowDown') || held.has('KeyS') ? 1 : 0) - (held.has('ArrowUp') || held.has('KeyW') ? 1 : 0);
    if (dx || dy) setAim(aim.x + dx * step, aim.y + dy * step);
    poseCamera(dt); paintCross();
  }
  function tick(t, dt) {   // jedes Bild: Brett fährt, Ball fliegt, Dosen fallen
    const busy = flight || flakes.length || cans.some((k) => k.down && !k.rest);
    if (!S.on && !busy) return;
    clock += dt; drift(dt);
    const sub = Math.min(dt, 0.1) / 4;
    let moving = false;
    for (let i = 0; i < 4; i++) moving = fall(sub);
    if (flight) {
      flight.t += dt; const k = Math.min(1, flight.t / FLY_S);
      ball.position.lerpVectors(flight.from, flight.to, k); ball.position.y += Math.sin(k * Math.PI) * 0.16; ball.rotation.x -= dt * 9;
      if (k >= 1) {
        const to = flight.to; flight = null; ball.visible = false;
        pose();
        const got = hit(to.x, to.y); support(); moving = true;
        splash(to.x, to.y, got ? SHELF_Z + 0.12 : -0.7);
        if (!got) audio?.step?.(1);
        S.t = 0; paint();
      }
    }
    support();
    if (S.on) judge(dt, moving);
    pose();
  }
  function judge(dt, moving) {
    if (flight) return;
    S.t += dt;
    const left = cans.filter((k) => !k.down).length;
    if (S.phase === 'throw') {
      if (!left) {
        S.phase = 'clear'; S.t = 0; const strike = S.balls === BALLS - 1, bonus = (S.balls * 50 + S.round * 20) * (strike ? 2 : 1); S.points += bonus; save();
        paint(strike ? `💥 Mit einem Wurf! Doppelter Bonus: +${bonus}` : `🎉 Alle Dosen weg! +${bonus} Bonus`); audio?.canWin?.();
        for (const x of [-0.6, 0, 0.6]) splash(x, 1.8, -0.4, 8);
        if (S.round === WIN_ROUND) onThing?.('dosen-win', { points: S.points, round: S.round });
      } else if (!S.balls && S.t > 0.9 && (!moving || S.t > 2)) {
        S.phase = 'over'; S.t = 0; save(); audio?.chimeOops?.();
        paint(`Noch ${left} Dose${left > 1 ? 'n' : ''} stehen. ${S.points} Punkte${S.record ? ' – neuer Rekord! 🎉' : '. Gleich noch einmal?'}`);
        onThing?.('dosen-end', { points: S.points, round: S.round });
      }
    } else if (S.phase === 'clear' && S.t > 1.6) round(S.round + 1);
  }

  function start() {
    if (S.on || !canStart()) return false;
    onStart(); document.exitPointerLock?.(); S.on = true; document.body.classList.add('dosing'); if (hud) hud.hidden = false; pad.hidden = false;
    const v = at(0, 2.2); player.x = v.x; player.z = v.z; player.yaw = face; player.pitch = -0.05; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0;
    const toast = $('toast'); if (toast) toast.hidden = true;
    held.clear(); drag = null; aim.show = false; setPrompt(null); newGame();
    const c = planeToScreen(0, 1.4); aim.x = c[0]; aim.y = c[1];
    onThing?.('dosen-start'); return true;
  }
  function stop() {
    if (!S.on) return;
    if (S.phase !== 'over' && S.points) { save(); onThing?.('dosen-end', { points: S.points, round: S.round }); }
    S.on = false; S.phase = 'off'; flight = null; ball.visible = false; held.clear(); drag = null; document.body.classList.remove('dosing'); if (hud) hud.hidden = true; pad.hidden = true; if (cross) cross.hidden = true;
    camera.clearViewOffset(); stack(1);
  }
  // Tasten, solange gespielt wird; true = verbraucht
  function key(code, repeat) {
    if (code === 'Escape' || code === 'KeyB') { stop(); return true; }
    if (/^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(code)) { held.add(code); aim.show = true; return true; }
    if (code === 'Space' || code === 'Enter' || code === 'KeyE') {
      if (repeat) return true;
      if (S.phase === 'over') { if (S.t > 0.5) newGame(); } else if (aim.show) throwScreen(aim.x, aim.y); else aim.show = true;
      return true;
    }
    if (code === 'KeyR') { if (S.phase === 'over') newGame(); return true; }
    return false;
  }
  return {
    get on() { return S.on; }, start, stop, update, tick, key, throwAt,
    place: { x: SX, z: SZ, fx, fz },
    info: () => ({ on: S.on, phase: S.phase, round: S.round, balls: S.balls, points: S.points, best: rec.best, flying: !!flight,
      cans: cans.map((k) => ({ x: +k.x.toFixed(3), y: +k.y.toFixed(3), bx: k.bx, down: k.down, rest: k.rest, iron: k.iron, screen: S.on ? planeToScreen(k.x, k.y) : null })),
      spec: { ...spec }, x: SX, z: SZ, fx, fz, view: at(0, 2.2), face }),
  };
}
