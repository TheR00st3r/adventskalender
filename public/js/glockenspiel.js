// Glockenspiel am Weihnachtsmarkt: sechs Glocken an einem Holzgestell. Zuhören und nachspielen – jede Runde ist einen Ton länger.
// Geht auch ganz ohne Ton: die klingende Glocke schwingt und leuchtet, ihr Antippkreis blitzt in ihrer Farbe auf.
// Rekord in localStorage „glockenspiel“. Platz ohne den Zufallsstrom der Welt; die Deko hat ihren eigenen Zufall, die Spielrunden nutzen Math.random.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic, softSnow, snowHeap, boxGeo } from './geom.js';
import { goal as ziel } from './rekorde.js';

// von tief nach hoch: c d e f g a (unten die tiefen Glocken, oben die hohen)
export const BELLS = [
  { f: 523.25, color: '#ff5a5a' }, { f: 587.33, color: '#ff9d3a' }, { f: 659.25, color: '#ffe14d' },
  { f: 698.46, color: '#5fe07a' }, { f: 783.99, color: '#4fc3ff' }, { f: 880, color: '#d68bff' },
];
const notes = (s) => s.split(' ').map((n) => 'CDEFGA'.indexOf(n));
// Gemeinfreie Melodien; ist eine zu Ende (oder bei „frei“), geht es mit erfundenen Tönen weiter
export const SONGS = [
  { id: 'freude', name: 'Freude, schöner Götterfunken', n: notes('E E F G G F E D C C D E E D D E E F G G F E D C C D E D C C') },
  { id: 'morgen', name: 'Morgen kommt der Weihnachtsmann', n: notes('C C G G A A G F F E E D D C G G F F E E D G G F F E E D C C G G A A G F F E E D D C') },
  { id: 'frei', name: 'Winterklänge', n: [] },
];
export const START_LEN = 3, WIN_LEN = 5;
const POS = BELLS.map((_, i) => ({ x: (i % 3 - 1) * 0.66, y: i < 3 ? 1.3 : 2.1, s: 1.12 - i * 0.045 }));   // y: Mitte der Glocke
const HANG = 0.25;                     // Drehpunkt über der Glockenmitte
const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// eine Glocke als eine Geometrie (Vertexfarben): Messingkörper, Rand, Klöppel, Band in der Glockenfarbe; Ursprung = Aufhängung
function bellGeometry(color) {
  const parts = [];
  const add = (g, c, x = 0, y = 0, z = 0) => {
    g.translate(x, y, z); const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv');
    const col = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([col.r, col.g, col.b], i);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(n);
  };
  const profile = [[0.001, 0.17], [0.07, 0.165], [0.11, 0.12], [0.125, 0.03], [0.14, -0.07], [0.175, -0.13], [0.215, -0.165], [0.19, -0.17], [0.15, -0.13], [0.11, -0.03], [0.07, 0.09], [0.001, 0.15]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(profile, 20), 0xf2bd48, 0, -HANG);
  add(new THREE.TorusGeometry(0.2, 0.016, 6, 24).rotateX(Math.PI / 2), 0xffdf8a, 0, -HANG - 0.155);
  add(new THREE.SphereGeometry(0.05, 10, 8), 0x8a6520, 0, -HANG - 0.19);
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), 0x6a4a2e, 0, -0.045);
  add(new THREE.TorusGeometry(0.115, 0.027, 8, 24).rotateX(Math.PI / 2), color, 0, -HANG + 0.09);
  for (const k of [-1, 1]) add(new THREE.ConeGeometry(0.05, 0.11, 6).rotateZ(k * Math.PI / 2), color, k * 0.06, -0.075);
  return mergeGeometries(parts, false);
}

export function createGlockenspiel({ scene, camera, player, things, playerBlockers, figBlockers, audio, puff, glowTex, heightAt, site, clearArea, onThing, setPrompt, canStart, onStart, drunk }) {
  const { x: SX, z: SZ, fx, fz } = site, rx = fz, rz = -fx, face = Math.atan2(fx, fz), gy = heightAt(SX, SZ);
  const at = (right, front) => ({ x: SX + rx * right + fx * front, z: SZ + rz * right + fz * front });
  clearArea?.(SX, SZ, 1.6);

  // ---- Gestell: zwei Pfosten, zwei Querbalken, verschneites Dach, Tannengrün, Lichter, Schild ----
  const root = new THREE.Group(); root.position.set(SX, gy, SZ); root.rotation.y = face; scene.add(root);
  {
    const deco = new THREE.Group(); root.add(deco);
    const rnd = rand(2412), lam = (c, extra) => new THREE.MeshLambertMaterial({ color: c, ...extra });
    const wood = lam(0x7a4c24), dark = lam(0x50321a), snow = softSnow(lam(0xf6f9ff)), green = lam(0x24603c), red = lam(0xc4262e);
    const mesh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); deco.add(o); return o; };
    const box = (w, h, d, m, x, y, z) => mesh(boxGeo(w, h, d, m), m, x, y, z);
    for (const k of [-1, 1]) {
      box(0.13, 2.5, 0.13, wood, k * 1.06, 1.25, 0); box(0.3, 0.12, 0.6, dark, k * 1.06, 0.06, 0);
      mesh(snowHeap(k), snow, k * 1.1, -0.015, 0.08).scale.set(0.46, 0.18, 0.52);
      for (let i = 0; i < 3; i++) mesh(new THREE.SphereGeometry(0.06, 8, 6), red, k * 1.06 + (i - 1) * 0.08, 2.42 - (i % 2) * 0.07, 0.11);
    }
    for (const y of [1.55, 2.35]) box(2.24, 0.09, 0.11, dark, 0, y, 0);
    for (const k of [-1, 1]) { const a = k * 0.27; box(1.27, 0.08, 0.5, wood, k * 0.6, 2.66, 0).rotation.z = -a; box(1.29, 0.07, 0.54, snow, k * 0.61, 2.73, 0).rotation.z = -a; }
    box(0.09, 0.3, 0.09, dark, 0, 2.55, 0);
    for (let i = 0; i < 26; i++) { const x = -1.1 + i * 0.088; mesh(new THREE.IcosahedronGeometry(0.07, 0), green, x, 2.5 + (1.1 - Math.abs(x)) * 0.17 - rnd() * 0.04, 0.24).rotation.set(rnd() * 3, rnd() * 3, 0); }
    mergeStatic(deco, true);
    const cols = [0xff6a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a];
    cols.forEach((c, n) => {
      const g = []; for (let i = n; i < 16; i += cols.length) { const x = -1.05 + i * 0.14; g.push(new THREE.SphereGeometry(0.03, 8, 6).translate(x, 2.45 + (1.1 - Math.abs(x)) * 0.17, 0.31)); }
      root.add(new THREE.Mesh(mergeGeometries(g, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5) })));
    });
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = '#4d3320'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#e8c36a'; g.lineWidth = 8; g.strokeRect(7, 7, 498, 114);
    g.fillStyle = '#ffe9b0'; g.font = 'bold 56px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Glockenspiel', 256, 68);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.34, 0.04), wood); back.position.set(0, 0.55, 0); root.add(back);
    for (const k of [1, -1]) { const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.285), new THREE.MeshBasicMaterial({ map: tex, color: 0xcfcfcf })); sign.position.set(0, 0.55, k * 0.025); if (k < 0) sign.rotation.y = Math.PI; root.add(sign); }
    const warm = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })); warm.scale.set(3.6, 3.2, 1); warm.position.set(0, 1.6, -0.35); root.add(warm);
  }

  // ---- Die sechs Glocken: jede schwingt und leuchtet für sich ----
  const bells = BELLS.map((B, i) => {
    const P = POS[i], pivot = new THREE.Group(); pivot.position.set(P.x, P.y + HANG, 0); pivot.scale.setScalar(P.s); root.add(pivot);
    const mat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0xfff0c0, shininess: 70, emissive: 0x2a1c06, side: THREE.DoubleSide });
    pivot.add(new THREE.Mesh(bellGeometry(B.color), mat));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(B.color), transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(1.05, 1.05, 1); halo.position.set(P.x, P.y, 0.12); halo.visible = false; root.add(halo);
    return { pivot, mat, halo, color: new THREE.Color(B.color), lit: 0, swing: 0, ph: 0, base: mat.emissive.clone(), anchor: new THREE.Vector3() };
  });
  function ring(i, loud = true) {
    const b = bells[i]; b.lit = 0.42; b.swing = 1; b.ph = 0; if (loud && !audio?.at?.('chimes', SX, SZ, 40, () => audio.chimeNote(BELLS[i].f))) audio?.chimeNote?.(BELLS[i].f);
    btns[i]?.classList.add('lit');
  }

  // ---- Zustand ----
  let rec = { best: 0 };
  try { const s = JSON.parse(localStorage.getItem('glockenspiel') || 'null'); if (s) rec = { best: s.best | 0 }; } catch { /* egal */ }
  const S = { on: false, phase: 'off', song: 0, seq: [], len: START_LEN, at: 0, t: 0, again: 0, done: 0, won: false, record: false, wrong: -1 };
  let nextSong = Math.floor(Math.random() * SONGS.length), clockT = 0;
  const thing = { x: at(0, 0.8).x, z: at(0, 0.8).z, see: { x: SX, z: SZ }, w: 1.1, r: 2.7, label: '🔔 Glockenspiel spielen', action: () => start() };
  things.push(thing);
  for (const k of [-1.06, -0.35, 0.35, 1.06]) playerBlockers.push({ ...at(k, 0), r: 0.38 });
  figBlockers.push({ x: SX, z: SZ, r: 1.4 });

  // ---- Oberfläche ----
  const $ = (id) => document.getElementById(id);
  const hud = $('gl-hud'), status = $('gl-status'), dots = $('gl-dots'), recEl = $('gl-record'), box = $('gl-bells'), btnHear = $('gl-hear'), btnNew = $('gl-new'), btnOk = $('gl-ok');
  const btns = BELLS.map((B, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.b = i; b.style.setProperty('--c', B.color);
    b.setAttribute('aria-label', 'Glocke ' + (i + 1)); b.innerHTML = '<span>' + (i + 1) + '</span>';
    // pointerdown statt click: reagiert sofort; click mit detail 0 = Tastatur auf dem Knopf
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(i); }); b.addEventListener('click', (e) => { if (!e.detail) tap(i); });
    box?.append(b); return b;
  });
  btnHear?.addEventListener('click', () => hearAgain()); btnNew?.addEventListener('click', () => newGame()); btnOk?.addEventListener('click', () => stop()); $('gl-exit')?.addEventListener('click', () => stop());

  function paint(text) {
    if (!hud) return;
    if (text !== undefined) status.textContent = text;
    btnHear.hidden = S.phase !== 'repeat' && S.phase !== 'listen'; btnHear.disabled = S.phase !== 'repeat' || S.again <= 0;
    btnNew.hidden = btnOk.hidden = S.phase !== 'fail';
    recEl.textContent = '🏆 Rekord: ' + (rec.best ? rec.best + ' Töne' : '–') + ' · ' + ziel('glocken', true);
    hud.dataset.phase = S.phase;
    while (dots.children.length > S.len) dots.lastChild.remove();
    while (dots.children.length < S.len) dots.append(document.createElement('i'));
    [...dots.children].forEach((d, i) => {
      const heard = S.phase === 'listen' && i < S.at, mine = S.phase !== 'listen' && i < S.at;
      d.className = heard ? 'heard' : mine ? 'hit' : ''; d.style.background = mine ? BELLS[S.seq[i]].color : '';
    });
  }
  // erfundene Töne wiederholen den vorigen nie, sonst klingt eine kurze Folge schnell nach einem einzigen Ton
  const note = (i) => { const n = SONGS[S.song].n; if (i < n.length) return n[i]; const k = Math.floor(Math.random() * (BELLS.length - 1)); return i && k >= S.seq[i - 1] ? k + 1 : k; };
  function listen(lead) {   // lead: Atempause vor dem ersten Ton
    S.phase = 'listen'; S.at = 0; S.t = -lead; S.wrong = -1;
    while (S.seq.length < S.len) S.seq.push(note(S.seq.length));
    paint('👂 Hör zu und schau hin … (' + S.len + ' Töne)');
  }
  function newGame() {
    if (!S.on) return;
    S.song = nextSong; nextSong = (nextSong + 1) % SONGS.length; S.seq = []; S.len = START_LEN; S.done = 0; S.won = false; S.record = false; S.again = 1;
    listen(1.1);
  }
  function hearAgain() {
    if (!S.on || S.phase !== 'repeat' || S.again <= 0) return false;
    S.again--; listen(0.4); return true;
  }
  const yourTurn = () => paint('🔔 Jetzt du! Ton ' + (S.at + 1) + ' von ' + S.len);
  function tap(i) {
    if (!S.on || S.phase !== 'repeat' || !(i >= 0 && i < BELLS.length)) return false;
    ring(i);
    if (i !== S.seq[S.at]) {   // daneben: freundlich zu Ende, die richtige Glocke zeigt sich
      S.wrong = S.seq[S.at]; S.phase = 'fail'; S.t = 0; audio?.chimeOops?.();
      paint('Hoppla, da war Glocke ' + (S.wrong + 1) + ' dran. ' + (S.done ? 'Du hast ' + S.done + ' Töne geschafft' + (S.record ? ' – neuer Rekord! 🎉' : '. Schön gespielt!') : 'Gleich noch einmal?'));
      onThing?.('glocken-fail', { len: S.done });
      return true;
    }
    S.at++;
    if (S.at < S.len) { yourTurn(); return true; }
    S.done = S.len;
    if (S.done > rec.best) { rec = { best: S.done }; S.record = true; try { localStorage.setItem('glockenspiel', JSON.stringify(rec)); } catch { /* egal */ } }
    S.phase = 'good'; S.t = 0;
    const song = SONGS[S.song], full = song.n.length && S.done === song.n.length;
    const top = at(0, 0.2); puff(new THREE.Vector3(top.x, gy + 2.2, top.z), full ? 14 : 5);
    paint(full ? '🎶 Das ganze Lied: „' + song.name + '“! Jetzt wird frei weitergeläutet.' : '✨ Richtig!' + (song.n.length && S.done >= 5 && S.done < song.n.length ? ' Erkennst du das Lied?' : ' Gleich kommt ein Ton dazu.'));
    if (!S.won && S.done >= WIN_LEN) { S.won = true; onThing?.('glocken-win', { len: S.done }); }
    return true;
  }

  // ---- Kamera: das Gestell formatfüllend neben bzw. über die Bedienleiste rücken ----
  const goal = new THREE.Vector3(), look = new THREE.Vector3();
  function poseCamera(dt) {
    const W = innerWidth, H = innerHeight, r = hud?.getBoundingClientRect();
    const side = r && r.left + r.width / 2 > W * 0.65;   // Querformat am Handy: Leiste rechts (auf breiten Fenstern liegt sie unten in der Mitte)
    const top = side ? Math.min(56, H * 0.14) : Math.min(120, H * 0.15), x0 = 6, x1 = side ? r.left - 6 : W - 6;
    const bottom = side || !r ? H - 6 : Math.max(top + 140, r.top - 6), fw = x1 - x0, fh = bottom - top;
    const tan = Math.tan(camera.fov * Math.PI / 360), d = Math.max(1.9, 1.5 / (2 * tan * fh / H), 1.9 / (2 * tan * camera.aspect * fw / W));   // die Glocken füllen das Bild, Dach und Schild dürfen anschneiden
    look.set(SX, gy + 1.68, SZ); goal.set(SX + fx * d, gy + 1.78, SZ + fz * d);
    camera.position.lerp(goal, 1 - Math.exp(-dt * 7)); camera.lookAt(look);
    camera.setViewOffset(W, H, Math.round(W / 2 - (x0 + x1) / 2), Math.round(H / 2 - (top + bottom) / 2), W, H);
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function placeButtons() {   // die Antippkreise sitzen immer genau auf den sichtbaren Glocken – auch wenn der Blick schwankt
    const put = () => {
      camera.updateMatrixWorld(); root.updateMatrixWorld(true);
      const px = (v) => { v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
      const p = bells.map((b) => px(b.pivot.parent.localToWorld(_a.copy(b.pivot.position).setY(b.pivot.position.y - HANG))));   // Ruhelage: mitschwingende Kreise überlappen sich
      const gapX = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), gapY = Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]);
      const size = Math.round(Math.max(44, Math.min(170, gapX * 0.94, gapY * 0.94)));
      p.forEach(([x, y], i) => { const s = btns[i].style; s.left = x.toFixed(1) + 'px'; s.top = y.toFixed(1) + 'px'; s.width = s.height = size + 'px'; s.margin = -size / 2 + 'px 0 0 ' + -size / 2 + 'px'; });
    };
    if (drunk?.swayed) drunk.swayed(put); else put();
  }

  function update(dt, blocked) {
    if (!S.on) return;
    if (!blocked) S.t += dt;
    const tipsy = drunk?.info().shown || 0;
    if (S.phase === 'listen') {
      const step = Math.max(0.42, 0.78 - S.len * 0.025);
      if (S.t >= 0 && S.at < S.len && S.t >= S.at * step) { ring(S.seq[S.at]); S.at++; paint(); }
      if (S.at >= S.len && S.t >= (S.len - 1) * step + 0.55) { S.phase = 'repeat'; S.at = 0; paint(tipsy > 0.25 ? '🥴 Jetzt du! Die Glocken tanzen ein wenig …' : '🔔 Jetzt du! Ton 1 von ' + S.len); }
    } else if (S.phase === 'good' && S.t > 1.2) { S.len++; S.again = 1; listen(0.5); }
    else if (S.phase === 'fail' && S.t > 0.6 && S.wrong >= 0 && S.t < 2.4) { if (bells[S.wrong].lit <= 0) ring(S.wrong, false); }
    poseCamera(dt); placeButtons();
  }
  function tick(t, dt) {   // jedes Bild: Schwingen, Leuchten, leises Pendeln (mit Schwips deutlich mehr)
    clockT = t;
    const tipsy = drunk?.info().shown || 0;
    bells.forEach((b, i) => {
      if (b.lit > 0) { b.lit -= dt; if (b.lit <= 0) btns[i].classList.remove('lit'); }
      b.swing = Math.max(0, b.swing - dt * 1.3); b.ph += dt * 11;
      b.pivot.rotation.z = Math.sin(b.ph) * 0.38 * b.swing + Math.sin(clockT * 1.1 + i * 1.7) * 0.02 + Math.sin(clockT * 2.3 + i * 2.1) * 0.2 * tipsy;
      const k = Math.max(0, Math.min(1, b.lit / 0.3));
      b.halo.visible = k > 0; b.halo.material.opacity = 0.85 * k;
      b.mat.emissive.copy(b.base).lerp(b.color, k * 0.75);
    });
  }
  function start() {
    if (S.on || !canStart()) return false;
    onStart(); document.exitPointerLock?.(); S.on = true; document.body.classList.add('chiming'); if (hud) hud.hidden = false; if (box) box.hidden = false;
    const v = at(0, 2.6); player.x = v.x; player.z = v.z; player.yaw = face; player.pitch = -0.05; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0;
    const hint = $('toast'); if (hint) hint.hidden = true;
    setPrompt(null); newGame(); onThing?.('glocken-start'); return true;
  }
  function stop() {
    if (!S.on) return;
    S.on = false; S.phase = 'off'; document.body.classList.remove('chiming'); if (hud) hud.hidden = true; if (box) box.hidden = true;
    camera.clearViewOffset(); for (const b of btns) b.classList.remove('lit');
  }
  // Tasten, solange gespielt wird; true = verbraucht
  function key(code, repeat) {
    if (code === 'Escape' || code === 'KeyB') { stop(); return true; }
    const m = /^(?:Digit|Numpad)([1-6])$/.exec(code);
    if (m) { if (!repeat) tap(+m[1] - 1); return true; }
    if (code === 'KeyR') { hearAgain(); return true; }
    if (code === 'KeyE' || code === 'Space' || code === 'Enter') { if (!repeat && S.phase === 'fail' && S.t > 0.5) newGame(); return true; }
    return false;
  }
  return {
    get on() { return S.on; }, start, stop, update, tick, key, tap,
    place: { x: SX, z: SZ, fx, fz },
    info: () => ({ on: S.on, phase: S.phase, song: S.on ? SONGS[S.song].id : null, seq: S.seq.slice(0, S.len), len: S.len, at: S.at, done: S.done, again: S.again, best: rec.best, lit: bells.map((b, i) => (b.lit > 0 ? i : -1)).filter((i) => i >= 0), x: SX, z: SZ, fx, fz, view: at(0, 2.6), face }),
  };
}
