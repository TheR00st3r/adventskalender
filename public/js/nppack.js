// Geschenke packen in der Werkstatt: Auf dem Bildschirm steht nur der Wunschzettel. Spielzeug, Papier und Band liegen im Regal über dem
// Tisch – anvisieren (Fadenkreuz) und nehmen (E, Knopf oder Antippen), dann dreimal an der Schleife ziehen: fünf Päckchen, die in den Sack hüpfen. Kein Verlieren: ein falscher Griff zählt nur bei den Sternen. Bestzeit im Browser (localStorage „packing“).
// Wird wie die anderen Mitmach-Spiele am Nordpol von northpole.js geführt (on, prompt, hud, update, stop, key).
import * as THREE from 'three';
import { fmtTime } from './huskyrun.js';

export const PACK_SPOT = { x: 3.9, z: -23.6, floor: 0.34 };
const TOYS = [['toy_teddy', '🧸', 'Teddy'], ['toy_train', '🚂', 'Eisenbahn'], ['toy_drum', '🥁', 'Trommel'], ['toy_horse', '🐴', 'Pferdchen']];
const PAPER = [['rotes', '#b3202a', 'rot'], ['grünes', '#2d7a50', 'grün'], ['blaues', '#2f5fa8', 'blau'], ['goldenes', '#d9a12e', 'gelb']];
const RIBBON = [['gelbes', '#ffd25a', 'gelb'], ['weißes', '#f4f1e8', 'weiß'], ['rotes', '#e0303c', 'rot'], ['grünes', '#44b878', 'grün']];
const NAMES = ['Lina', 'Theo', 'Mia', 'Opa Willi', 'Frieda', 'Paul', 'Ella', 'Oma Rosi', 'Jonas', 'Greta', 'Anton', 'Nele'];
const CHEER = ['Wunderbar verpackt!', 'So schön! Ab in den Sack!', 'Die Schleife sitzt wie von Wichtelhand.', 'Das gibt leuchtende Augen!'];
const OOPS_S = 3;   // Strafsekunden je Fehlgriff: blind draufloszugreifen lohnt sich nicht
const OOPS = ['Hoppla – schau noch mal auf den Wunschzettel!', 'Fast! Der Zettel sagt etwas anderes.', 'Das wünscht sich jemand anderes. Noch mal!'];
const COUNT = 5, TIES = 3;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

export function createPacking(env) {
  const { scene, OX, player, camera, audio, say, onThing, glow, part, elf, sparkle, touch } = env;
  const { x: TX, z: TZ, floor: FL } = PACK_SPOT, TOP = FL + 0.905;
  const panel = document.getElementById('np-pack');
  const S = { on: false, n: 0, step: 'toy', t: 0, mistakes: 0, orders: [], order: null, ties: 0, anim: 0, view: 0 };
  const rd = () => { try { return JSON.parse(localStorage.getItem('packing') || 'null') || {}; } catch { return {}; } };
  const wr = (o) => { try { localStorage.setItem('packing', JSON.stringify(o)); } catch { /* egal */ } };

  // ---------- Dinge auf dem Tisch ----------
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const gift = new THREE.Group(); root.add(gift);
  const home = new THREE.Vector3(OX + TX, TOP, TZ + 0.12), sack = new THREE.Vector3(OX + TX + 1.85, FL + 0.92, TZ);
  const papers = new Map();
  function paperMat(hex) {
    if (papers.has(hex)) return papers.get(hex);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = hex; c.fillRect(0, 0, 128, 128);
    c.fillStyle = 'rgba(255,255,255,.6)';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 32 + (j % 2 ? 24 : 8), y = j * 32 + 14; c.beginPath(); c.arc(x, y, (i + j) % 2 ? 3 : 5, 0, 6.283); c.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }); papers.set(hex, m); return m;
  }
  const W = 0.5, H = 0.36, D = 0.44;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.86).rotateX(-Math.PI / 2), paperMat(PAPER[0][1])); sheet.position.y = 0.006; gift.add(sheet);
  const box = new THREE.Mesh(new THREE.BoxGeometry(W, H, D).translate(0, H / 2, 0), paperMat(PAPER[0][1])); gift.add(box);
  const ribMat = new THREE.MeshLambertMaterial({ color: 0xffd25a, emissive: 0x201400 });
  const bands = [new THREE.Mesh(new THREE.BoxGeometry(0.07, H + 0.012, D + 0.012).translate(0, H / 2, 0), ribMat), new THREE.Mesh(new THREE.BoxGeometry(W + 0.014, H + 0.014, 0.07).translate(0, H / 2, 0), ribMat)];
  bands.forEach((b) => gift.add(b));
  const bow = new THREE.Group(); bow.position.y = H + 0.02; gift.add(bow);
  for (const s of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.022, 8, 18), ribMat); loop.position.set(s * 0.075, 0.045, 0); loop.rotation.set(0, 0, -s * 0.7); loop.scale.y = 0.72; bow.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.045), ribMat); tail.position.set(s * 0.09, 0.004, 0.07 * s); tail.rotation.y = -s * 0.7; bow.add(tail); }
  bow.add(new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), ribMat));
  let toy = null;
  const toys = new Map();
  function showToy(name) {
    if (toy) toy.visible = false;
    toy = toys.get(name);
    if (!toy) { toy = part(name) || new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2).translate(0, 0.1, 0), new THREE.MeshLambertMaterial({ color: 0xa86a3a })); toys.set(name, toy); gift.add(toy); }
    toy.visible = true; toy.position.set(0, 0, 0); toy.rotation.set(0, name === 'toy_train' ? 1.1 : 0.3, 0);
  }
  const shine = glow(0xffe9a0, 0, 1.4); shine.position.set(OX + TX, TOP + 0.25, TZ + 0.12); root.add(shine);
  function reset() { gift.position.copy(home); gift.scale.setScalar(1); gift.rotation.set(0, 0, 0); sheet.visible = box.visible = bow.visible = false; bands.forEach((b) => { b.visible = false; }); if (toy) toy.visible = false; }

  // ---------- Regal über dem Tisch: je Schritt vier Dinge zum Anvisieren ----------
  const SY = TOP + 0.5, SZ = TZ - 0.32, XS = [-0.69, -0.23, 0.23, 0.69];
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const slab = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); root.add(m); return m; };
  slab(1.94, 0.045, 0.3, 0x8a5a32, OX + TX, SY - 0.023, SZ); slab(1.94, 0.016, 0.02, 0xd9a12e, OX + TX, SY - 0.023, SZ + 0.155);
  slab(1.94, 0.46, 0.025, 0x1d2a5a, OX + TX, SY + 0.23, SZ - 0.15); slab(1.98, 0.035, 0.05, 0xd9a12e, OX + TX, SY + 0.47, SZ - 0.15);
  for (const s of [-1, 1]) slab(0.05, SY - TOP + 0.47, 0.05, 0x6a4326, OX + TX + s * 0.975, (TOP + SY + 0.47) / 2, SZ - 0.13);
  const wood = lam(0x9a6a3c), cream = lam(0xf3e6c8);
  function paperRoll(hex) {
    const g = new THREE.Group(), r = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.27, 20), paperMat(hex)); r.position.y = 0.135; g.add(r);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.285, 12), cream); core.position.y = 0.1425; g.add(core);
    const flap = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.25), paperMat(hex)); flap.position.set(0.125, 0.13, 0.045); flap.rotation.y = 0.35; g.add(flap);
    return g;
  }
  function spool(hex) {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: hex, emissive: new THREE.Color(hex).multiplyScalar(0.12) });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.13, 22), m); c.position.y = 0.09; g.add(c);
    for (const y of [0.015, 0.165]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.022, 22), wood); f.position.y = y; g.add(f); }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.15, 0.008), m); tail.position.set(0.06, 0.05, 0.115); tail.rotation.z = 0.3; g.add(tail);
    return g;
  }
  const shelf = { toy: null, paper: null, ribbon: null };
  function wares(step) {
    const list = step === 'toy' ? TOYS : step === 'paper' ? PAPER : RIBBON;
    return list.map((c, i) => {
      const g = new THREE.Group(); g.position.set(OX + TX + XS[i], SY, SZ); root.add(g);
      const o = step === 'toy' ? part(c[0]) || new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2).translate(0, 0.1, 0), lam(0xa86a3a)) : step === 'paper' ? paperRoll(c[1]) : spool(c[1]);
      if (step === 'toy') {   // alle Spielzeuge auf ein Maß bringen: höchstens 0,3 hoch und 0,34 breit
        o.rotation.y = c[0] === 'toy_train' ? 1.1 : 0.2; o.position.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrixWorld(true);
        const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); o.scale.setScalar(Math.min(0.3 / sz.y, 0.34 / Math.max(sz.x, sz.z)));
      }
      g.add(o);
      const name = step === 'toy' ? c[1] + ' ' + c[2] : step === 'paper' ? '📜 ' + cap(c[0]) + ' Papier' : '🎀 ' + cap(c[0]) + ' Band';
      return { g, i, at: new THREE.Vector3(g.position.x, SY + 0.14, SZ), prompt: { label: name + ' nehmen', action: () => choose(i) } };
    });
  }
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const halo = glow(0xffe08a, 0, 0.62); root.add(halo);
  const giftAt = new THREE.Vector3(OX + TX, TOP + 0.22, TZ + 0.12);
  let tieT = [];
  function targets() {
    if (S.step === 'fly') return [];
    if (S.step === 'tie') return [{ g: null, at: giftAt, r: 0.42, prompt: tieT[S.ties] ||= { label: '🎀 Schleife ziehen ' + '●'.repeat(S.ties) + '○'.repeat(TIES - S.ties), action: () => tie() } }];
    return shelf[S.step] ||= wares(S.step);
  }
  function showShelf() { const now = targets(); for (const k in shelf) for (const t of shelf[k] || []) t.g.visible = k === S.step; return now; }
  // Was liegt in Blickrichtung? Großzügig: das Ding mit dem kleinsten Winkel zum Strahl, sofern nah genug
  const _d = new THREE.Vector3();
  function pickAt(origin, dir) {
    let best = null, ba = 9;
    for (const t of targets()) { _d.copy(t.at).sub(origin); const dist = _d.length(), a = _d.angleTo(dir); if (a < Math.atan((t.r || 0.235) / dist) && a < ba) { ba = a; best = t; } }
    return best;
  }
  let aim = null;

  // ---------- Wunschzettel ----------
  const choices = () => (S.step === 'toy' ? TOYS : S.step === 'paper' ? PAPER : RIBBON);
  const sw = (hex) => '<i class="pk-sw" style="background:' + hex + '"></i>';
  function paint() {
    if (!panel) return;
    const o = S.order; if (!o) return;
    const done = { toy: 0, paper: 1, ribbon: 2, tie: 3, fly: 4 }[S.step];
    const want = [TOYS[o.toy][1] + ' ' + TOYS[o.toy][2], sw(PAPER[o.paper][1]) + PAPER[o.paper][0] + ' Papier', sw(RIBBON[o.ribbon][1]) + RIBBON[o.ribbon][0] + ' Band'];
    panel.innerHTML = '<div class="pk-card"><b>Wunschzettel ' + (S.n + 1) + ' von ' + COUNT + ' · für ' + o.name + '</b><div class="pk-want">' + want.map((t, i) => '<span class="' + (i < done ? 'ok' : i === done ? 'now' : '') + '">' + (i < done ? '✔ ' : '') + t + '</span>').join('') + '</div></div><button class="pk-quit" aria-label="Aufhören" title="Aufhören">✕</button>';
  }
  panel?.addEventListener('click', (e) => { const b = e.target.closest('.pk-quit'); if (!b || !S.on) return; b.blur(); stop(); });
  const talk = (line) => say(elf(), line);

  function nextOrder() {
    S.order = S.orders[S.n]; S.step = 'toy'; S.ties = 0; S.anim = 0; reset(); showShelf(); paint();
  }
  function choose(i) {
    if (!S.on || S.step === 'tie' || S.step === 'fly') return;
    const o = S.order, c = choices()[i]; if (!c) return;
    const right = S.step === 'toy' ? i === o.toy : S.step === 'paper' ? i === o.paper : i === o.ribbon;
    if (!right) { S.mistakes++; S.t += OOPS_S; talk(pick(OOPS)); audio?.raceBeep?.(false); panel?.classList.remove('oops'); if (panel) { void panel.offsetWidth; panel.classList.add('oops'); } return; }
    S.anim = 0;
    if (S.step === 'toy') { showToy(TOYS[i][0]); S.step = 'paper'; audio?.pop?.(); }
    else if (S.step === 'paper') { sheet.material = box.material = paperMat(PAPER[i][1]); sheet.visible = box.visible = true; box.scale.set(1, 0.01, 1); S.step = 'ribbon'; audio?.whoosh?.(); }
    else { ribMat.color.set(RIBBON[i][1]); bands.forEach((b) => { b.visible = true; b.scale.set(1, 0.01, 1); }); S.step = 'tie'; audio?.pop?.(); }
    showShelf(); paint();
  }
  function tie() {
    if (!S.on || S.step !== 'tie') return;
    S.ties++; bow.visible = true; bow.scale.setScalar(S.ties / TIES); audio?.pop?.();
    if (S.ties >= TIES) { S.step = 'fly'; S.anim = 0; audio?.magic?.(); talk(pick(CHEER)); elf().hop = 1; sparkle(shine.position, 8); }
    paint();   // der Knopf holt sich die neue Beschriftung über targets()
  }

  // ---------- Start, Ende ----------
  function start() {
    if (S.on) return;
    const names = shuffle(NAMES), toysQ = shuffle([0, 1, 2, 3, Math.floor(Math.random() * 4)]);
    S.orders = Array.from({ length: COUNT }, (_, i) => { const paper = Math.floor(Math.random() * 4); let ribbon = Math.floor(Math.random() * 4); while (RIBBON[ribbon][2] === PAPER[paper][2]) ribbon = (ribbon + 1) % 4; return { name: names[i], toy: toysQ[i], paper, ribbon }; });
    Object.assign(S, { on: true, n: 0, t: 0, mistakes: 0, view: 0 });
    S.from = { p: camera.position.clone(), q: camera.quaternion.clone() }; aim = null; player.yaw = 0; player.pitch = -0.24;
    root.visible = true; if (panel) panel.hidden = false; document.body.classList.add('packing');
    nextOrder(); talk('Oh, Verstärkung! Schau auf den Wunschzettel und such alles aus dem Regal: erst das Spielzeug, dann Papier und Band.');
    onThing?.('pack-start', { best: rd().best || 0 });
  }
  function leave() {
    S.on = false; aim = null; root.visible = false; if (panel) { panel.hidden = true; panel.innerHTML = ''; } document.body.classList.remove('packing');
    player.x = OX + TX; player.z = TZ + 1.55; player.yaw = 0; player.pitch = -0.25; player.vx = player.vz = 0;
  }
  function stop(quiet = false) { if (!S.on) return; const n = S.n; leave(); if (!quiet) onThing?.('pack-quit', { n }); }
  function finish() {
    const r = rd(), time = S.t, record = !r.best || time < r.best, stars = S.mistakes === 0 ? 3 : S.mistakes <= 2 ? 2 : 1;
    wr({ best: record ? time : r.best, done: (r.done | 0) + 1 });
    leave(); talk('Fünf Päckchen! Ohne dich hätten wir das nie so schnell geschafft. Danke! 🎁');
    onThing?.('pack-end', { time, record, best: record ? time : r.best, stars, mistakes: S.mistakes });
  }

  // ---------- jedes Bild ----------
  // Blick: man steht vor dem Tisch und schaut sich mit Maus, Finger oder Pfeiltasten um (begrenzt); schmale Bildschirme treten weiter zurück
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _f = new THREE.Vector3();
  function view(dt) {
    S.view = Math.min(1, S.view + dt / 0.7); const k = S.view * S.view * (3 - 2 * S.view);
    const d = Math.max(1.8, Math.min(3.3, 1.02 / (Math.tan(camera.fov * Math.PI / 360) * camera.aspect)));
    _p.set(OX + TX, FL + 1.68 + (d - 1.8) * 0.28, SZ + d);
    player.yaw = Math.max(-0.7, Math.min(0.7, player.yaw)); player.pitch = Math.max(-0.85, Math.min(0.2, player.pitch));
    _q.setFromEuler(_e.set(player.pitch, player.yaw, 0));
    camera.position.lerpVectors(S.from.p, _p, k); camera.quaternion.slerpQuaternions(S.from.q, _q, k);
  }
  function hover(dt) {
    const t = S.view >= 1 ? pickAt(camera.position, _f.set(0, 0, -1).applyQuaternion(camera.quaternion)) : null;
    aim = t;
    for (const w of shelf[S.step] || []) { const on = w === t, s = w.g.scale.x + ((on ? 1.22 : 1) - w.g.scale.x) * Math.min(1, dt * 12); w.g.scale.setScalar(s); w.g.position.y = SY + (s - 1) * 0.2; }
    halo.material.opacity = t ? 0.34 + Math.sin(S.t * 6) * 0.08 : 0; if (t) { halo.position.copy(t.at); halo.position.z -= 0.09; halo.scale.setScalar(S.step === 'tie' ? 1.1 : 0.62); }
  }
  function update(dt, kf, ks, joy, blocked) {
    if (!S.on) return;
    view(dt);
    if (!blocked) hover(dt);
    if (blocked) return;
    S.t += dt; S.anim += dt;
    if (S.step === 'paper' && toy) toy.position.y = Math.max(0, 0.12 * (1 - S.anim / 0.3));
    if (S.step === 'ribbon') { const k = Math.min(1, S.anim / 0.4); box.scale.y = Math.max(0.01, k); sheet.scale.setScalar(1 - 0.75 * k); if (toy) { toy.scale.setScalar(Math.max(0.01, 1 - k)); toy.visible = k < 0.9; } }
    if (S.step === 'tie') { box.scale.y = 1; sheet.visible = false; if (toy) toy.visible = false; const k = Math.max(0.01, Math.min(1, S.anim / 0.3)); bands.forEach((b) => { b.scale.y = k; }); }
    if (S.step === 'fly') {
      const back = Math.min(1, dt * 3); player.yaw -= player.yaw * back; player.pitch += (-0.24 - player.pitch) * back;   // Blick zurück zum Regal fürs nächste Päckchen
      const k = Math.max(0, Math.min(1, (S.anim - 0.55) / 0.75)), e = k * k * (3 - 2 * k);
      gift.position.lerpVectors(home, sack, e); gift.position.y += Math.sin(Math.PI * e) * 0.75; gift.rotation.y = e * 5; gift.scale.setScalar(1 - 0.55 * e);
      shine.material.opacity = Math.max(0, 0.7 - S.anim * 0.8);
      if (S.anim > 1.45) { audio?.bells?.(0.5); S.n++; if (S.n >= COUNT) { finish(); return; } if (toy) toy.scale.setScalar(1.7); nextOrder(); }
    } else shine.material.opacity = 0;
    if (toy && (S.step === 'paper' || S.step === 'toy')) toy.scale.setScalar(1.7);
  }
  return {
    start, stop, update,
    get on() { return S.on; }, get prompt() { return S.on && aim && targets().includes(aim) ? aim.prompt : S.on && S.step === 'tie' && aim ? targets()[0].prompt : null; },
    tap: (ray) => { const t = S.view >= 1 ? pickAt(ray.ray.origin, ray.ray.direction) : null; if (!t) return false; t.prompt.action(); return true; },   // Antippen / Anklicken
    lookAt: (i) => { const t = targets()[S.step === 'tie' ? 0 : i]; if (!t) return false; _d.copy(t.at).sub(camera.position); player.yaw = Math.atan2(-_d.x, -_d.z); player.pitch = Math.atan2(_d.y, Math.hypot(_d.x, _d.z)); return true; },
    screen: () => targets().map((t) => { const v = t.at.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }),
    hud: () => '🎁 Geschenke packen · ' + (S.n + 1) + '/' + COUNT + ' · ⏱ ' + fmtTime(S.t) + (S.mistakes ? ' (+' + S.mistakes * OOPS_S + ' s für Fehlgriffe)' : ''),
    key: (code) => { if (code === 'KeyE' || code === 'Space') { aim?.prompt && (S.step === 'tie' ? tie() : aim.prompt.action()); return true; } return false; },
    info: () => ({ on: S.on, aim: aim ? aim.prompt.label : null, n: S.n, step: S.step, order: S.order, mistakes: S.mistakes, ties: S.ties, t: S.t, best: rd().best || 0, done: rd().done | 0 }),
  };
}
