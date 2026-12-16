// Grantelbarts Streich – eine kleine Folge am Nordpol: Kurz vor dem Start schnappt sich Grantelbart die Wunschzettel.
// Schritte: Trixi fragen -> den Stiefelspuren folgen und sechs verlorene Zettel aufheben -> Gilfi fragen -> Troll Gugor dreimal im Versteck
// finden -> Jordi fragen -> an Grantelbarts Hütte dreimal das Glöckchen läuten -> Sack nehmen -> dem Weihnachtsmann bringen. Erst dann startet
// der Schlitten. Der Stand bleibt gespeichert (localStorage 'npstreich'); bei Gugor kann man die Folge danach noch einmal spielen.
// Grantelbarts Hütte (östlich hinter der Startbahn), er selbst und Gugor sind immer da. Lokale Koordinaten wie in northpole.js.
import * as THREE from 'three';
import { buildGrantelbart, buildGugor } from './npfigures.js';

const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const HUT = { x: 42, z: 5.6 }, BOSS = { x: 38.7, z: 4.7 }, GUGOR_HOME = { x: 39.2, z: 8.6 }, SACK = { x: 38.4, z: 5.2 };
// Spur vom Schlitten im Zickzack über den Platz zurück Richtung Hütte; an den Punkten mit „Z“ liegt ein verlorener Zettel
const TRAIL = [[17, -2.8], [12.5, 2.6], [5, 5.8], [-4.8, 9.2], [-3.6, 14.6], [4.8, 13.4], [13.6, 10.2], [22, 9.4], [30.5, 8.2]];
const LETTERS = [[12.5, 2.6], [-0.1, 7.5], [-4.6, 12], [4.8, 13.4], [17.8, 9.8], [30.5, 8.2]];
const SPOTS = [[8.2, -15.6], [-14.4, 1.6], [14.4, 20.2], [-26, 12], [-4.2, 21.6], [27.4, 18.6]];   // Gugors Verstecke
const ESCAPE = [[18.4, -3.6], [27, 1.2], [34, 3.4], [BOSS.x, BOSS.z]];                              // Grantelbarts Flucht
const TALK = {
  Grantelbart: ['Pah! Weihnachten! Lauter Glitzer und Gedudel!', 'Mein Bruder und seine Geschenke … mir schenkt ja nie einer was.', 'Was glotzt du so? Noch nie einen Rockstar gesehen?', 'GUGOR! Wo ist mein Plektrum?!'],
  Gugor: ['Hihi! Ich war das nicht. Diesmal.', 'Der Chef übt Gitarre. Ich hab mir Watte in die Ohren gesteckt.', 'Psst … eigentlich mag ich Plätzchen.'],
};

export function createStreich(env) {
  const { scene, OX, player, say, audio, onThing, glow, sparkle, hearts, ELF, santa, hasBell, CIRC, OBOX } = env;
  const rd = () => { try { return JSON.parse(localStorage.getItem('npstreich') || 'null'); } catch { return null; } };
  const Q = Object.assign({ step: 'aus', got: [], catches: 0, done: 0, seq: null }, rd() || {});
  const save = () => { try { localStorage.setItem('npstreich', JSON.stringify(Q)); } catch { /* egal */ } };
  const lam = (c, e = 0.2, o = {}) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e), ...o });
  const put = (o, x, y, z, ry = 0) => { o.position.set(OX + x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  const running = () => Q.step !== 'aus' && Q.step !== 'fertig';
  let boss = null, gugor = null, pile = null, sack = null, prints = null, envelopes = [], escape = null, flee = null, hide = 0, rings = 0, riff = 0, giggle = 3, laughT = 0, hinted = false, pop = 0;
  const timers = [];
  const later = (s, fn) => timers.push({ t: s, fn });

  // ---------- Figuren-Stellvertreter für Sprechblasen ----------
  const figOf = (name, o, y) => { const f = { name, g: { position: new THREE.Vector3() }, snowman: false, set hop(v) { o.userData.hop = v; }, set wave(v) { o.userData.wave = v; } }; return () => { o.getWorldPosition(f.g.position); f.g.position.y += y; return f; }; };
  let bossFig, gugFig;

  // ---------- Bau ----------
  function sign(lines, w, h) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
    g.fillStyle = '#4a2f1c'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = '#2a190e'; g.lineWidth = 16; g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.fillStyle = '#ffd25a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold ' + Math.round(c.height / (lines.length + 0.9)) + 'px Georgia, serif';
    lines.forEach((t, i) => g.fillText(t, c.width / 2, c.height * (i + 1) / (lines.length + 1), c.width - 40));
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8, side: THREE.DoubleSide }));
  }
  function buildHut() {
    const h = new THREE.Group(); put(h, HUT.x, 0, HUT.z);
    const wall = lam(0x4c3a52, 0.16), beam = lam(0x2c2030, 0.1), roof = lam(0x5a3274, 0.2, { flatShading: true }), snow = lam(0xdfe8ff, 0.18, { flatShading: true }), win = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb8ff5a).multiplyScalar(1.1) });
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); h.add(o); return o; };
    add(new THREE.BoxGeometry(2.5, 2.8, 3.5), wall, 0, 1.4, 0);
    for (const x of [-1.25, 1.25]) for (const z of [-1.75, 1.75]) add(new THREE.BoxGeometry(0.18, 2.85, 0.18), beam, x, 1.425, z);
    const r = add(new THREE.ConeGeometry(2.75, 2.1, 4), roof, 0.05, 3.95, 0); r.rotation.set(0, Math.PI / 4, 0.09);
    const cap = add(new THREE.ConeGeometry(1.1, 0.8, 4), snow, -0.01, 4.63, 0); cap.rotation.set(0, Math.PI / 4, 0.09);
    add(new THREE.BoxGeometry(0.4, 1.1, 0.4), beam, 0.7, 4.35, -0.9).rotation.z = -0.22;                           // schiefer Schornstein
    add(new THREE.BoxGeometry(0.08, 1.75, 0.95), beam, -1.27, 0.88, 0.5);                                        // Tür nach Westen
    add(new THREE.SphereGeometry(0.06, 8, 6), win, -1.33, 0.9, 0.2);
    for (const z of [-0.85]) { add(new THREE.BoxGeometry(0.06, 0.7, 0.8), win, -1.27, 1.35, z); add(new THREE.BoxGeometry(0.09, 0.07, 0.86), beam, -1.28, 1.35, z); add(new THREE.BoxGeometry(0.09, 0.76, 0.07), beam, -1.28, 1.35, z); }
    const s = sign(['KEIN', 'WEIHNACHTEN!'], 1.9, 0.78); s.position.set(-1.36, 2.35, 0); s.rotation.set(0, -Math.PI / 2, 0.07, 'YXZ'); h.add(s);
    const gl = glow(0x9aff5a, 0.4, 3.0); gl.position.set(OX + HUT.x - 1.7, 1.3, HUT.z - 0.85); scene.add(gl);
    // Verstärkertürme neben dem Chef
    const amp = lam(0x16151c, 0.05), grill = lam(0x55525e, 0.2), knob = new THREE.MeshBasicMaterial({ color: 0xff4a3a });
    for (const [x, z, n] of [[39.7, 3.0, 2], [39.9, 7.2, 1]]) for (let i = 0; i < n; i++) { const a = new THREE.Group(); put(a, x, 0.36 + i * 0.74, z); const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.85), amp); a.add(b); const f = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.68), grill); f.position.set(-0.29, -0.07, 0); a.add(f); const k = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), knob); k.position.set(-0.29, 0.26, 0.28); a.add(k); }
    OBOX.push([HUT.x, HUT.z, 1.32, 1.82, 0]); CIRC.push([39.7, 3.0, 0.45], [39.9, 7.2, 0.45]);
  }
  function buildSack() {
    sack = new THREE.Group(); const brown = lam(0xb08a5a, 0.24), dark = lam(0x7a5a38), paper = lam(0xfbf4e2, 0.45, { side: THREE.DoubleSide });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), brown); b.scale.set(1, 0.92, 1); b.position.y = 0.37; sack.add(b);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.13, 0.22, 12), brown); n.position.y = 0.8; sack.add(n);
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.035, 8, 16), dark); t.rotation.x = Math.PI / 2; t.position.y = 0.72; sack.add(t);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.15), paper); l.position.set(Math.sin(i * 2.4) * 0.11, 0.93 + (i % 3) * 0.035, Math.cos(i * 2.4) * 0.11); l.rotation.set(-0.4 + (i % 3) * 0.4, i * 1.1, (i % 2) - 0.5); sack.add(l); }
    const gl = glow(0xffe08a, 0.45, 1.8); gl.position.y = 0.6; sack.add(gl); put(sack, SACK.x, 0, SACK.z); sack.visible = false;
  }
  function buildPrints() {
    const big = new THREE.Shape(); big.absellipse(0, 0.05, 0.13, 0.2, 0, Math.PI * 2); const heel = new THREE.Shape(); heel.absellipse(0, -0.22, 0.1, 0.09, 0, Math.PI * 2);
    const small = new THREE.Shape(); small.absellipse(0, 0, 0.075, 0.1, 0, Math.PI * 2); const toes = [-0.055, 0, 0.055].map((x) => { const s = new THREE.Shape(); s.absellipse(x, 0.14, 0.025, 0.028, 0, Math.PI * 2); return s; });
    const m = new THREE.MeshBasicMaterial({ color: 0x4c5f9a, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    prints = new THREE.Group(); scene.add(prints);
    const bigG = new THREE.ShapeGeometry([big, heel]).rotateX(-Math.PI / 2).rotateY(Math.PI), smallG = new THREE.ShapeGeometry([small, ...toes]).rotateX(-Math.PI / 2).rotateY(Math.PI);
    let k = 0;
    for (let i = 0; i < TRAIL.length - 1; i++) {
      const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, yaw = Math.atan2(dx, dz);
      for (let d = 0.4; d < len; d += 0.75, k++) {
        const side = k % 2 ? 1 : -1, x = ax + dx * d, z = az + dz * d;
        const a = new THREE.Mesh(bigG, m); a.position.set(OX + x - dz * side * 0.2, 0.034, z + dx * side * 0.2); a.rotation.y = yaw; prints.add(a);
        const b = new THREE.Mesh(smallG, m); b.position.set(OX + x - dz * (0.68 + side * 0.1), 0.034, z + dx * (0.68 + side * 0.1)); b.rotation.y = yaw; prints.add(b);
      }
    }
    prints.visible = false;
  }
  function buildLetters() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 88; const g = c.getContext('2d');
    g.fillStyle = '#fbf4e2'; g.fillRect(0, 0, 128, 88); g.strokeStyle = '#c9b48a'; g.lineWidth = 4; g.strokeRect(2, 2, 124, 84); g.beginPath(); g.moveTo(2, 2); g.lineTo(64, 52); g.lineTo(126, 2); g.stroke(); g.fillStyle = '#c4262e'; g.beginPath(); g.arc(64, 52, 12, 0, 7); g.fill();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    envelopes = LETTERS.map(([x, z], i) => { const e = new THREE.Group(), p = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.32), m); e.add(p); const gl = glow(0xffe9a0, 0.5, 1.15); e.add(gl); put(e, x, 0.5, z, i); e.visible = false; return e; });
  }
  function build() {
    boss = buildGrantelbart(); boss.scale.setScalar(1.06); put(boss, BOSS.x, 0, BOSS.z, -Math.PI / 2);
    gugor = buildGugor(); put(gugor, GUGOR_HOME.x, 0, GUGOR_HOME.z, -Math.PI / 2 - 0.4);
    bossFig = figOf('Grantelbart', boss, 0.45); gugFig = figOf('Gugor', gugor, -0.55);
    pile = new THREE.Group(); { const m = lam(0xe6eeff, 0.16, { flatShading: true }); for (const [x, y, z, r] of [[0, 0, 0, 0.62], [0.42, -0.05, 0.12, 0.4], [-0.4, -0.06, 0.05, 0.44]]) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); b.scale.y = 0.75; b.position.set(x, y + 0.14, z); pile.add(b); } } scene.add(pile); pile.visible = false;
    buildHut(); buildSack(); buildPrints(); buildLetters(); restore();
  }

  // ---------- Zustand herstellen (nach Laden, Schrittwechsel, Neustart) ----------
  const spot = () => SPOTS[(Q.seq || [0, 1, 2])[Math.min(Q.catches, 2)]];
  function restore() {
    escape = null; flee = null; rings = 0; timers.length = 0;
    prints.visible = Q.step === 'trixi' || Q.step === 'briefe';
    envelopes.forEach((e, i) => { e.visible = Q.step === 'briefe' && !Q.got.includes(i); });
    sack.visible = Q.step === 'sack';
    boss.visible = Q.step !== 'sack' && Q.step !== 'santa'; boss.position.set(OX + BOSS.x, 0, BOSS.z); boss.rotation.y = -Math.PI / 2;
    if (Q.step === 'gugor') hideAt(); else { pile.visible = false; gugor.visible = true; gugor.position.set(OX + GUGOR_HOME.x, 0, GUGOR_HOME.z); gugor.rotation.y = -Math.PI / 2 - 0.4; }
  }
  function hideAt() {
    const [x, z] = spot(); pile.position.set(OX + x, 0, z); const dx = -x, dz = 4 - z, d = Math.hypot(dx, dz) || 1;   // Gugor duckt sich auf der dem Platz abgewandten Seite
    gugor.position.set(OX + x - dx / d * 0.55, -0.34, z - dz / d * 0.55); gugor.rotation.y = Math.atan2(dx, dz); gugor.visible = true; pile.visible = true; pile.rotation.y = gugor.rotation.y; hide = 0; giggle = 1.5;
  }
  function go(step) { Q.step = step; save(); restore(); }

  function start() {
    if (running()) return false;
    const all = [0, 1, 2, 3, 4, 5], seq = []; while (seq.length < 3) seq.push(all.splice(Math.floor(Math.random() * all.length), 1)[0]);
    Object.assign(Q, { got: [], catches: 0, seq }); go('trixi'); santa.hold();
    escape = { t: 0 }; boss.visible = true; boss.position.set(OX + ESCAPE[0][0], 0, ESCAPE[0][1]); sack.visible = true;
    audio?.grunt?.(1); say(bossFig(), 'HAR HAR HAR! Ohne Wunschzettel kein Weihnachten!');
    later(2.6, () => say(santa.fig(), 'Grantelbart! Er hat den Sack mit den Wunschzetteln! Ohne die kann ich nicht starten.'));
    later(6.8, () => say(santa.fig(), 'Frag Trixi – sie sieht von oben alles. Bitte hilf uns!'));
    onThing?.('streich-start');
    return true;
  }
  function finish() {
    Q.done = (Q.done | 0) + 1; go('fertig'); santa.release(); audio?.fanfare?.(true);
    say(santa.fig(), 'Ho ho ho! Alle Wunschzettel sind wieder da – du hast Weihnachten gerettet! 🎄');
    const f = santa.fig(); for (let i = 0; i < 5; i++) later(i * 0.25, () => sparkle(f.g.position, 5)); hearts?.(f.g.position.clone().add(new THREE.Vector3(0, 0.4, 0)), 8);
    later(7.5, () => say(santa.fig(), 'Und nun: Wer mag, steigt ein und fliegt mit! 🛷'));
    onThing?.('streich-end', { n: Q.done });
  }

  // ---------- Gespräche mit den Elfen ----------
  const wants = (name) => (name === 'Trixi' && (Q.step === 'trixi' || (Q.step === 'aus' && hasBell() && santa.known()))) || (name === 'Gilfi' && Q.step === 'gilfi') || (name === 'Jordi' && Q.step === 'jordi');
  function talk(name, fig) {
    if (!wants(name)) return false;
    if (name === 'Trixi') {
      if (Q.step === 'aus') { start(); return true; }
      say(fig, 'Ich bin ihm nachgeflogen! Er ist im Zickzack davongestapft und hat Zettel verloren. Folg den Stiefelspuren vom Schlitten aus!'); go('briefe');
    } else if (name === 'Gilfi') { say(fig, 'Die kleinen Spuren? Das war Gugor, der Troll! Er versteckt sich hinter Schneehaufen. Hör auf sein Kichern!'); go('gugor'); }
    else { say(fig, 'Grantelbart hält Glockenklang nicht aus! Geh zu seiner Hütte hinter der Startbahn und läute dein Glöckchen – dreimal!'); go('glocke'); }
    onThing?.('streich-step', { step: Q.step });
    return true;
  }
  function take(i) { if (Q.got.includes(i)) return; Q.got.push(i); envelopes[i].visible = false; sparkle(envelopes[i].position, 6); audio?.pop?.(); save(); if (Q.got.length >= LETTERS.length) { go('gilfi'); audio?.magic?.(); } onThing?.('streich-letter', { n: Q.got.length, of: LETTERS.length }); }
  function found() {
    if (flee) return; Q.catches++; save(); audio?.squeal?.(); pop = 1; gugor.position.y = 0; sparkle(gugor.position.clone().add(new THREE.Vector3(0, 1, 0)), 6);
    if (Q.catches < 3) { say(gugFig(), Q.catches === 1 ? 'Hihi! Erwischt … aber fangen musst du mich erst!' : 'Schon wieder du?! Ein drittes Mal findest du mich nie!'); flee = { t: 0, from: [gugor.position.x - OX, gugor.position.z], to: spot() }; pile.visible = false; }
    else { say(gugFig(), 'Na gut, na gut! Den Sack hat der Chef. An seiner Hütte. Ich sag lieber nichts mehr.'); pile.visible = false; flee = { t: 0, from: [gugor.position.x - OX, gugor.position.z], to: [GUGOR_HOME.x, GUGOR_HOME.z], home: true }; }
    onThing?.('streich-gugor', { n: Q.catches });
  }
  // Glöckchen: nur an der Hütte und im richtigen Schritt zählt es
  function ring() {
    if (Q.step !== 'glocke' || Math.hypot(player.x - OX - BOSS.x, player.z - BOSS.z) > 10 || rings >= 3) return false;
    rings++; riff = 2.5; boss.userData.hop = 1;
    const line = ['Aufhören! Dieses Gebimmel!', 'Neiiin! Meine Ohren! Das klingt ja nach … WEIHNACHTEN!', 'ICH HALTE ES NICHT MEHR AUS!'][rings - 1];
    later(0.6, () => say(bossFig(), line)); onThing?.('streich-ring', { n: rings });
    if (rings === 3) later(2.8, () => { flee = { boss: true, t: 0 }; sack.visible = true; sparkle(sack.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 10); audio?.thud?.(); });
    return true;
  }

  // ---------- Aktionen ----------
  const mk = (label, action) => ({ label, action });
  const petBoss = mk('😠 Mit Grantelbart reden', () => { say(bossFig(), Q.step === 'glocke' ? 'Den Sack? Niemals! Verschwinde – ich rocke!' : pick(TALK.Grantelbart)); audio?.grunt?.(0.7); });
  const petGug = mk('🧌 Gugor ansprechen', () => { say(gugFig(), pick(TALK.Gugor)); audio?.squeal?.(); });
  const replay = mk('😈 Gugor: „Noch mal ein Streich?“', () => { start(); });
  const grab = LETTERS.map((_, i) => mk('📜 Wunschzettel aufheben', () => take(i)));
  const peek = mk('👀 Hinter dem Schneehaufen nachsehen', () => found());
  const bag = mk('🎒 Den Wunschzettelsack nehmen', () => { go('santa'); audio?.magic?.(); onThing?.('streich-step', { step: 'santa' }); });
  const give = mk('📜 Dem Weihnachtsmann die Wunschzettel geben', () => finish());
  const askSanta = mk('🎅 Beim Weihnachtsmann nachfragen', () => say(santa.fig(), { trixi: 'Frag zuerst Trixi!', briefe: 'Folge den Spuren – ' + (LETTERS.length - Q.got.length) + ' Zettel fehlen noch.', gilfi: 'Gilfi kennt sich mit Trollen aus. Er steht vor der Kuppel.', gugor: 'Der Troll versteckt sich noch irgendwo.', jordi: 'Jordi tüftelt in der Werkstatt. Er weiß bestimmt Rat!', glocke: 'Grantelbarts Hütte liegt hinter der Startbahn. Läute dort!', sack: 'Der Sack liegt vor der Hütte – schnell!' }[Q.step] || 'Ho ho ho!'));
  const near = (x, z, r) => Math.hypot(player.x - OX - x, player.z - z) < r;
  function targets() {
    const list = [];
    if (Q.step === 'briefe') envelopes.forEach((e, i) => { if (e.visible) list.push([near(...LETTERS[i], 2.0) && grab[i], ...LETTERS[i], 0.6]); });
    if (Q.step === 'gugor') { const [x, z] = spot(); list.push([!flee && near(x, z, 2.4) && peek, x, z, 1.1]); }
    else if (gugor.visible && !flee) list.push([near(GUGOR_HOME.x, GUGOR_HOME.z, 2.2) && (Q.step === 'fertig' ? replay : petGug), GUGOR_HOME.x, GUGOR_HOME.z, 0.6]);
    if (Q.step === 'sack') list.push([near(SACK.x, SACK.z, 2.2) && bag, SACK.x, SACK.z, 0.9]);
    if (boss.visible && !escape && !flee) list.push([near(BOSS.x, BOSS.z, 2.7) && petBoss, BOSS.x, BOSS.z, 0.9]);
    if (running()) { const s = santa.sleigh, close = player.x - OX > s.x - 4.2 && player.x - OX < s.x + 3.4 && Math.abs(player.z - s.z) < 4.2; list.push([close && (Q.step === 'santa' ? give : askSanta), s.x, s.z, 3.0]); }
    return list;
  }
  function collide(q, push) { if (boss.visible && !escape) push(q, boss.position.x - OX, boss.position.z, 0.55); if (gugor.visible && !flee && Q.step !== 'gugor') push(q, GUGOR_HOME.x, GUGOR_HOME.z, 0.35); if (pile.visible) push(q, pile.position.x - OX, pile.position.z, 0.6); }
  function tap(under, dist) {
    if (under(boss)) { if (dist < 7) petBoss.action(); return true; }
    if (under(gugor) || under(pile)) { if (Q.step === 'gugor') { if (dist < 4.5) found(); } else if (dist < 6) petGug.action(); return true; }
    return false;
  }

  // ---------- Anzeige ----------
  function target() {
    const c = (n) => { const p = ELF(n); return p ? [p.x, p.z] : [0, 0]; };
    if (Q.step === 'trixi') return c('Trixi');
    if (Q.step === 'briefe') { let best = null, bd = 1e9; LETTERS.forEach(([x, z], i) => { if (Q.got.includes(i)) return; const d = Math.hypot(player.x - OX - x, player.z - z); if (d < bd) { bd = d; best = [x, z]; } }); return best; }
    if (Q.step === 'gilfi') return c('Gilfi');
    if (Q.step === 'gugor') return spot();
    if (Q.step === 'jordi') return c('Jordi');
    if (Q.step === 'glocke') return [BOSS.x, BOSS.z];
    if (Q.step === 'sack') return [SACK.x, SACK.z];
    if (Q.step === 'santa') return [santa.sleigh.x, santa.sleigh.z];
    return null;
  }
  function hud(touch) {
    if (!running()) return null; const t = target(); if (!t) return null;
    const dx = t[0] - (player.x - OX), dz = t[1] - player.z, d = Math.hypot(dx, dz), rel = angDiff(player.yaw, Math.atan2(-dx, -dz)), arrow = ['⬆️', '↖️', '⬅️', '↙️', '⬇️', '↘️', '➡️', '↗️'][(Math.round(rel / (Math.PI / 4)) + 8) % 8];
    if (Q.step === 'gugor') return '👂 Gugor suchen (' + (Q.catches + 1) + '/3) · ' + (d < 7 ? '🔥 ganz nah!' : d < 16 ? '☀️ wärmer' : '❄️ kalt') + (hide > 25 || d > 30 ? ' ' + arrow : '');
    const text = { trixi: '🕵️ Die Wunschzettel sind weg! Frag Trixi', briefe: '👣 Folge den Spuren · 📜 ' + Q.got.length + '/' + LETTERS.length, gilfi: '🕵️ Frag Gilfi nach den kleinen Spuren', jordi: '🕵️ Frag Jordi in der Werkstatt', glocke: d < 10 ? '🔔 Läute dein Glöckchen ' + (touch ? '(Knopf 🔔)' : '(G)') + ' · ' + rings + '/3' : '🔔 Zu Grantelbarts Hütte', sack: '🎒 Nimm den Sack', santa: '🎅 Bring die Wunschzettel zum Schlitten' }[Q.step];
    return text + ' ' + arrow + ' ' + Math.round(d) + ' m';
  }

  // ---------- jedes Bild ----------
  const _p = new THREE.Vector3();
  function figureAnim(o, t, moving, dt) {
    const P = o.userData.parts, u = o.userData; u.hop = Math.max(0, (u.hop || 0) - dt * 2.2); u.wave = Math.max(0, (u.wave || 0) - dt);
    const sw = moving ? Math.sin(t * 11) * 0.75 : 0; P.legL.rotation.x = sw; P.legR.rotation.x = -sw; P.armL.rotation.set(-sw * 0.7, 0, 0); P.armR.rotation.set(sw * 0.7, 0, 0);
    return u.hop > 0 ? Math.sin((1 - u.hop) * Math.PI) * 0.28 : 0;
  }
  function update(t, dt) {
    for (let i = timers.length - 1; i >= 0; i--) { const k = timers[i]; if ((k.t -= dt) <= 0) { timers.splice(i, 1); k.fn(); } }
    const px = player.x - OX, pz = player.z;
    for (const [i, e] of envelopes.entries()) if (e.visible) { e.rotation.y += dt * 1.6; e.position.y = 0.55 + Math.sin(t * 2.4 + i) * 0.1; }
    // Grantelbart
    if (escape) {   // Flucht mit dem Sack über der Schulter
      escape.t += dt / 8; const f = Math.min(1, escape.t) * (ESCAPE.length - 1), i = Math.min(ESCAPE.length - 2, Math.floor(f)), k = f - i, [ax, az] = ESCAPE[i], [bx, bz] = ESCAPE[i + 1];
      const x = ax + (bx - ax) * k, z = az + (bz - az) * k; figureAnim(boss, t, true, dt); boss.position.set(OX + x, Math.abs(Math.sin(t * 11)) * 0.08, z); boss.rotation.y = Math.atan2(bx - ax, bz - az);
      sack.position.set(OX + x - Math.sin(boss.rotation.y) * 0.55, 0.95, z - Math.cos(boss.rotation.y) * 0.55);
      if (escape.t >= 1) { escape = null; sack.visible = false; sack.position.set(OX + SACK.x, 0, SACK.z); boss.rotation.y = -Math.PI / 2; boss.position.set(OX + BOSS.x, 0, BOSS.z); }
    } else if (flee?.boss) {   // hält das Gebimmel nicht aus und verzieht sich in die Hütte
      flee.t += dt / 1.6; figureAnim(boss, t, true, dt); boss.rotation.y = Math.PI / 2 - 0.2; boss.position.set(OX + BOSS.x + Math.min(1, flee.t) * 2.1, 0, BOSS.z + Math.min(1, flee.t) * 1.4);
      if (flee.t >= 1) { flee = null; boss.visible = false; go('sack'); onThing?.('streich-step', { step: 'sack' }); }
    } else if (boss.visible) {
      const d = Math.hypot(px - BOSS.x, pz - BOSS.z), rocking = d < 22 && (Q.step === 'glocke' ? rings === 0 || riff <= 0 : Math.sin(t * 0.21) > 0.55);
      riff -= dt; let y = figureAnim(boss, t, false, dt); const P = boss.userData.parts;
      boss.userData.guitar.visible = rocking;
      if (rocking) { P.armL.rotation.set(-0.95, 0, 0.5); P.armR.rotation.set(-0.7 + Math.sin(t * 14) * 0.25, 0, -0.35); P.head.rotation.x = Math.abs(Math.sin(t * 5.2)) * 0.28 - 0.05; y += Math.abs(Math.sin(t * 5.2)) * 0.05; laughT -= dt; if (laughT <= 0) { laughT = 2.4; audio?.rock?.(Math.max(0, 1 - d / 22)); } }
      else if (Q.step === 'glocke' && rings > 0) { P.armL.rotation.set(-2.9, 0, 0.35); P.armR.rotation.set(-2.9, 0, -0.35); P.head.rotation.x = 0.2; P.head.rotation.z = Math.sin(t * 17) * 0.14; }   // Ohren zuhalten
      else { P.head.rotation.set(0, 0, Math.sin(t * 1.1) * 0.05); if (boss.userData.wave > 0) P.armR.rotation.z = 2.3 + Math.sin(t * 13) * 0.3; }
      boss.position.y = y; if (!rocking) boss.rotation.y += angDiff(boss.rotation.y, d < 9 ? Math.atan2(px - BOSS.x, pz - BOSS.z) : -Math.PI / 2) * Math.min(1, dt * 3); else boss.rotation.y += angDiff(boss.rotation.y, -Math.PI / 2) * Math.min(1, dt * 3);
    }
    // Gugor
    if (flee && !flee.boss) {
      flee.t += dt / 2.6; const k = Math.min(1, flee.t), [ax, az] = flee.from, [bx, bz] = flee.to, wait = pop > 0; pop = Math.max(0, pop - dt * 0.8);
      figureAnim(gugor, t, !wait, dt); if (wait) { flee.t = 0; gugor.position.y = Math.sin((1 - pop) * Math.PI) * 0.5; }
      else { gugor.position.set(OX + ax + (bx - ax) * k, Math.abs(Math.sin(t * 11)) * 0.18, az + (bz - az) * k); gugor.rotation.y = Math.atan2(bx - ax, bz - az); if (Math.random() < dt * 9) sparkle(_p.copy(gugor.position).setY(0.2), 1); }
      if (k >= 1) { const home = flee.home; flee = null; if (home) { go('jordi'); onThing?.('streich-step', { step: 'jordi' }); } else hideAt(); }
    } else if (Q.step === 'gugor') {
      hide += dt; giggle -= dt; const [x, z] = spot(), d = Math.hypot(px - x, pz - z), peeking = Math.sin(t * 2.1) > 0.1;
      figureAnim(gugor, t, false, dt); gugor.position.y += ((peeking ? -0.18 : -0.42) - gugor.position.y) * Math.min(1, dt * 6); gugor.userData.parts.head.rotation.z = Math.sin(t * 7) * (d < 12 ? 0.14 : 0.04);
      if (giggle <= 0) { giggle = 3.5 + Math.random() * 2; if (d < 18) { audio?.giggle?.(Math.max(0.15, 1 - d / 18)); sparkle(_p.set(OX + x, 1.1, z), 3); } }
    } else if (gugor.visible) { const y = figureAnim(gugor, t, false, dt); gugor.position.y = y; gugor.userData.parts.head.rotation.z = Math.sin(t * 1.7) * 0.12; if (gugor.userData.wave > 0) gugor.userData.parts.armR.rotation.z = 2.3 + Math.sin(t * 13) * 0.3; }
    // Wer zurückkommt, bevor die Folge begonnen hat: Trixi ruft
    if (!hinted && Q.step === 'aus' && hasBell() && santa.known()) { const p = ELF('Trixi'); if (p && Math.hypot(px - p.x, pz - p.z) < 8) { hinted = true; const f = ELF('Trixi').fig; if (f) say(f, 'Psst! Komm schnell her – ich brauche deine Hilfe!'); } }
  }

  return {
    build, update, targets, collide, tap, ring, talk, wants, hud, start,
    holds: running, pending: () => Q.step === 'aus',
    enter() { hinted = false; restore(); if (running()) santa.hold(); },
    roots: () => [boss, gugor, pile].filter((o) => o.visible),
    goto(step) { Object.assign(Q, step === 'aus' ? { got: [], catches: 0 } : {}); if (!Q.seq) Q.seq = [0, 1, 2]; if (step === 'fertig') { go('santa'); finish(); } else go(step); if (running()) santa.hold(); },
    info: () => ({ step: Q.step, got: Q.got.length, catches: Q.catches, rings, done: Q.done | 0, target: running() ? target() : null, letters: LETTERS, spot: Q.step === 'gugor' ? spot() : null, spots: SPOTS, boss: { x: boss.position.x - OX, z: boss.position.z, visible: boss.visible }, fleeing: !!flee, escaping: !!escape }),
  };
}
