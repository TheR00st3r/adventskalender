// Die Hauptfiguren aus „Weihnachtsmann & Co. KG“ am Nordpol (eigene Nachbauten nach Szenenbildern der Serie): die Elfen tragen Rot mit
// weißem Kragen, sind blond und haben riesige Ohren und Spitznasen. Trixi (lange Haare, kann fliegen), Jordi (der Kleinste, Zipfelmütze mit
// Bommel, Sommersprossen, das Hemd hängt heraus; tüftelt an der Maschine), Gilfi (der Größte, rote Kappe, kurzärmliger Pulli; beim Eingang)
// und der tollpatschige Eisbär Balbo mit rotem Schal. Lokale Koordinaten wie in northpole.js (x + OX in der Welt).
import * as THREE from 'three';
import { buildRabbit, buildFox } from './characters.js';
import { compactFigure } from './figmerge.js';
import { hasModel, instance } from './models.js';

const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LINES = {
  Trixi: ['Ich kümmere mich um die Wunschzettel – deinen habe ich schon gelesen! 📜', 'Ich kann fliegen! Nur bitte nicht niesen, sonst komme ich ins Trudeln.', 'Ich verstehe jede Sprache. Sogar Rentierisch!', 'Pass auf dich auf, draußen ist es glatt.'],
  Jordi: ['Die große Maschine läuft wieder. Fast. Wo ist mein Schraubenschlüssel?', 'Ich kann mich in jedes Tier verwandeln – aber heute habe ich Dienst.', 'Bitte nichts anfassen, was blinkt!', 'Schwimmen? Ohne mich. Rutschen geht!'],
  Gilfi: ['Ärmel hoch! Es gibt noch viel zu tun.', 'Der Größte von uns Elfen? Das bin dann wohl ich.', 'Probier mal die Rutsche – der Korblift bringt dich hinauf! 🛝', 'Der Schlitten ist geschmiert und startklar.'],
  Balbo: ['Hallo! Ups … ich wollte nur winken.', 'Ich helfe dem Weihnachtsmann! Meistens geht dabei nur wenig kaputt.', 'Hast du Trixi gesehen? Ich … äh … frage nur so.', 'Knuddeln? Immer! 🤗'],
};
// Elfenkräfte: Jordi verwandelt sich in ein Tier, Gilfi lässt Päckchen schweben (Trixis Rundflug steht in nptrixi.js)
const FORMS = [['penguin', 'Pass auf … PUFF! Quak – äh, ich meine: Hallo! 🐧'], ['rabbit', 'Hopp! Als Hase komme ich viel schneller unter die Werkbank. 🐇'], ['fox', 'Und jetzt als Schneefuchs – niemand schleicht besser! 🦊']];
const FLOAT_LINES = ['Schau mal, was ich inzwischen kann: schweben lassen! ✨', 'Ganz ohne Hände – na ja, fast. ✨', 'Päckchen, hoch mit euch! 🎁'];
const BALBO_WAY = [[-8, 5.2], [-12.2, 6.4], [-11.6, 1.2], [-7.4, -0.6]];

// ---------- Elfen im Serienlook: eigener, schmaler Körper statt Dorfbewohner (auch für Trixis Besuche im Dorf, nordgruss.js) ----------
let _kit = null;
export function elfKit() {
  if (_kit) return _kit;
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const ball = (p, r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); p.add(o); return o; };
  const mesh = (p, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
  const skin = lam(0xfbd3ac, { emissive: 0x694636 }), skinD = lam(0xeeb092, { emissive: 0x5a3428 }), red = lam(0xe0282e, { emissive: 0x62080c }), redD = lam(0xae121c, { emissive: 0x440406 });
  const white = lam(0xf8f7f4, { emissive: 0x66666e }), black = lam(0x17121a), mouthM = lam(0x7a1f26, { emissive: 0x1c0608 });
  const capsule = (p, r, l, m, x, y, z) => mesh(p, new THREE.CapsuleGeometry(r, l, 5, 10), m, x, y, z);
  const ring = (p, R, r, m, x, y, z, rx = Math.PI / 2, arc = Math.PI * 2) => { const o = mesh(p, new THREE.TorusGeometry(R, r, 8, 22, arc), m, x, y, z); o.rotation.x = rx; return o; };
  const earGeo = (() => {   // große, abstehende Ohren mit runder Spitze nach oben außen
    const s = new THREE.Shape(); s.moveTo(0, -0.07); s.bezierCurveTo(0.08, -0.13, 0.2, -0.07, 0.215, 0.04); s.bezierCurveTo(0.23, 0.12, 0.25, 0.19, 0.24, 0.215); s.bezierCurveTo(0.18, 0.21, 0.06, 0.17, 0, 0.08); s.lineTo(0, -0.07);
    return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 10 });
  })();
  function buildElf(o) {
    const v = new THREE.Group(), P = {}, hair = lam(o.hair, { emissive: new THREE.Color(o.hair).multiplyScalar(0.28) });
    for (const [k, s] of [['legL', -1], ['legR', 1]]) {   // dünne Beine, spitze rote Stiefelchen
      const j = new THREE.Group(); j.position.set(s * 0.075, 0.52, 0); v.add(j); P[k] = j;
      capsule(j, 0.036, 0.36, o.legs === 'white' ? white : red, 0, -0.22, 0);
      capsule(j, 0.055, 0.04, redD, 0, -0.43, 0); ring(j, 0.056, 0.018, red, 0, -0.38, 0);
      ball(j, 0.065, redD, 0, -0.478, 0.045, 0.95, 0.65, 1.5);
      const tip = mesh(j, new THREE.ConeGeometry(0.032, 0.09, 8), redD, 0, -0.468, 0.165); tip.rotation.x = 1.25;
    }
    { const pts = [[0.02, 0.45], [0.19, 0.47], [0.165, 0.58], [0.135, 0.7], [0.145, 0.8], [0.115, 0.89], [0.04, 0.92]].map(([r, y]) => new THREE.Vector2(r, y));   // Kittel
      const body = mesh(v, new THREE.LatheGeometry(pts, 22), red); body.scale.z = 0.86; }
    ring(v, 0.092, 0.036, white, 0, 0.9, 0.008);                       // runder weißer Kragen
    for (const [k, s] of [['armL', -1], ['armR', 1]]) {
      const j = new THREE.Group(); j.position.set(s * 0.15, 0.84, 0); v.add(j); P[k] = j;
      const a = new THREE.Group(); a.rotation.z = s * 0.24; j.add(a); ball(a, 0.055, red, 0, 0, 0);
      if (o.short) { capsule(a, 0.048, 0.08, red, 0, -0.08, 0); ring(a, 0.047, 0.014, redD, 0, -0.15, 0); capsule(a, 0.03, 0.17, skin, 0, -0.25, 0); }
      else { capsule(a, 0.038, 0.28, red, 0, -0.18, 0); ring(a, 0.04, 0.016, white, 0, -0.33, 0); }
      ball(a, 0.052, skin, 0, -0.4, 0.005, 0.85, 1, 0.65); ball(a, 0.024, skin, -s * 0.036, -0.385, 0.02, 1, 1.4, 1);
    }
    const head = new THREE.Group(); head.position.set(0, 1.12, 0.01); v.add(head); P.head = head;
    ball(head, 0.2, skin, 0, 0, 0, 0.98, 1.02, 0.95);
    for (const s of [-1, 1]) {
      const ear = mesh(head, earGeo, skin, s * 0.17, -0.005, -0.03); ear.scale.set(s * o.ear, o.ear, 1); ear.rotation.y = -s * 0.12;
      const inner = mesh(head, earGeo, skinD, s * 0.205, 0.012, -0.004); inner.scale.set(s * o.ear * 0.58, o.ear * 0.55, 0.4); inner.rotation.y = -s * 0.12;
      ball(head, 0.021, black, s * 0.062, 0.025, 0.184, 1, 1.35, 0.6); ball(head, 0.006, new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.056, 0.036, 0.2);
      const brow = ring(head, 0.034, 0.006, lam(0x9a6a22), s * 0.065, 0.058, 0.184, 0, Math.PI * 0.8); brow.rotation.z = Math.PI * 0.1;
      ball(head, 0.034, lam(0xf0968a, { emissive: 0x2a1010 }), s * 0.115, -0.045, 0.15, 1, 0.65, 0.4);
    }
    { const n = mesh(head, new THREE.ConeGeometry(0.03, o.nose, 10), skin, 0, -0.022 - o.nose * 0.06, 0.18 + o.nose * 0.46); n.rotation.x = Math.PI / 2 + 0.14; ball(head, 0.031, skin, 0, -0.02, 0.188); }
    if (o.grin) {   // breites Lachen mit Hasenzähnchen
      const m = mesh(head, new THREE.CircleGeometry(0.056, 18, Math.PI, Math.PI), mouthM, 0, -0.078, 0.188); m.rotation.x = 0.38;
      for (const s of [-1, 1]) { const z = mesh(head, new THREE.BoxGeometry(0.021, 0.027, 0.008), white, s * 0.0125, -0.09, 0.19); z.rotation.x = 0.38; }
    } else { const m = ring(head, 0.045, 0.007, mouthM, 0, -0.072, 0.18, 0.35, Math.PI * 0.75); m.rotation.z = Math.PI * 1.125; }
    if (o.freckles) for (const [x, y] of [[-0.13, -0.005], [-0.1, -0.022], [-0.075, -0.004], [0.075, -0.004], [0.1, -0.022], [0.13, -0.005]]) ball(head, 0.007, lam(0xb5673c), x, y, Math.sqrt(0.04 - x * x - y * y) * 0.95);
    // Haare: Hinterkopf und Schopf, dazu je nach Figur Mähne, Zipfelmütze oder Kappe
    ball(head, 0.2, hair, 0, 0.032, -0.045, 1.04, 1.02, 0.95);
    { const top = mesh(head, new THREE.SphereGeometry(0.211, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.33), hair, 0, 0.004, -0.004); top.rotation.x = -0.12; }
    const tuft = (x, y, z, sx, sy, sz, rz = 0, r = 0.07) => { const b = ball(head, r, hair, x, y, z, sx, sy, sz); b.rotation.z = rz; return b; };
    if (o.style === 'trixi') {
      tuft(-0.058, 0.152, 0.133, 1.8, 0.74, 0.9, 0.42); tuft(0.092, 0.156, 0.122, 1.2, 0.7, 0.85, -0.52); tuft(0, 0.19, 0.03, 1.9, 0.75, 1.8, 0);
      ball(head, 0.16, hair, 0, -0.14, -0.135, 1.2, 1.75, 0.62); ball(head, 0.09, hair, -0.07, -0.4, -0.14, 1, 1.2, 0.6); ball(head, 0.085, hair, 0.09, -0.37, -0.15, 1, 1.25, 0.6);
      for (const s of [-1, 1]) { tuft(s * 0.165, -0.13, 0.02, 0.62, 1.9, 0.75, s * 0.2); tuft(s * 0.2, -0.27, -0.01, 0.55, 1.15, 0.65, s * 0.6); }
    } else {
      for (const [x, y, rz, l] of [[-0.11, 0.128, 0.65, 1], [-0.05, 0.15, 0.3, 1.25], [0.012, 0.155, -0.15, 1.1], [0.075, 0.143, -0.55, 0.95]]) { const c = mesh(head, new THREE.ConeGeometry(0.034, 0.085 * l, 7), hair, x, y - 0.058, 0.172); c.rotation.set(0.42, 0, Math.PI + rz); c.scale.z = 0.5; }
      for (const s of [-1, 1]) tuft(s * 0.165, 0.065, 0.06, 0.45, 1.1, 0.8, -s * 0.2);
    }
    if (o.style === 'jordi') {   // rote Zipfelmütze mit weißem Bommel
      const hat = new THREE.Group(); hat.position.set(0, 0.142, -0.028); hat.rotation.set(-0.2, 0, 0.1); head.add(hat);
      mesh(hat, new THREE.CylinderGeometry(0.095, 0.188, 0.17, 20), red, 0, 0.075, 0); mesh(hat, new THREE.ConeGeometry(0.096, 0.24, 18), red, 0, 0.278, 0);
      ring(hat, 0.185, 0.022, redD, 0, 0.003, 0); ball(hat, 0.062, white, 0, 0.405, 0);
    }
    if (o.style === 'gilfi') {   // runde rote Kappe mit Knopf und kleinem Schirm
      const cap = new THREE.Group(); cap.position.set(0, 0.092, -0.022); cap.rotation.x = -0.2; head.add(cap);
      mesh(cap, new THREE.SphereGeometry(0.222, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), red); ring(cap, 0.219, 0.017, redD, 0, 0.028, 0); ball(cap, 0.03, redD, 0, 0.228, 0);
      const peak = mesh(cap, new THREE.CylinderGeometry(0.13, 0.13, 0.018, 20, 1, false, -Math.PI / 2, Math.PI), redD, 0, 0.032, 0.17); peak.rotation.x = 0.1; peak.scale.z = 0.75;
    }
    compactFigure(v, Object.values(P));
    return { v, P };
  }
  const TRIXI = { hair: 0xf7c93a, style: 'trixi', legs: 'white', nose: 0.1, ear: 0.95 };
  function buildTrixi() {   // mit der Wunschzettelrolle in der Hand
    const e = buildElf(TRIXI);
    const paper = mesh(e.P.armL, new THREE.PlaneGeometry(0.2, 0.15), new THREE.MeshLambertMaterial({ color: 0xfbf4e2, emissive: 0x403a28, side: THREE.DoubleSide }), -0.1, -0.43, 0.07); paper.rotation.x = -0.5;
    return e;
  }
  return (_kit = { lam, ball, mesh, capsule, ring, red, white, buildElf, buildTrixi });
}

export function createCast(env) {
  const { scene, OX, player, say, audio, onThing, hearts, sparkle } = env;
  const { lam, ball, mesh, capsule, ring, red, white, buildElf, buildTrixi } = elfKit();
  const cast = [];

  function member(name, g, extra) {
    const c = { name, g, ph: Math.random() * 6, hop: 0, wave: 0, talks: 0, ...extra };
    c.fig = { name, g: { position: new THREE.Vector3() }, snowman: false, set hop(v) { c.hop = v; }, set wave(v) { c.wave = v; } };
    cast.push(c); return c;
  }
  function elf(spec, s, x, z, yaw) {
    const g = new THREE.Group(), { v, P } = buildElf(spec); g.add(v); g.scale.setScalar(s); g.position.set(OX + x, 0, z); g.rotation.y = yaw; scene.add(g);
    return { g, v, P };
  }

  function build() {
    {   // Jordi: der Kleinste, an der Spielzeugmaschine
      const e = elf({ hair: 0xf4c23c, style: 'jordi', grin: true, freckles: true, nose: 0.07, ear: 1.05 }, 0.74, -5.4, -27.5, -0.85);
      for (const [x, y, z, rz] of [[0.1, 0.45, 0.15, 0.3], [-0.01, 0.43, 0.165, -0.05], [-0.12, 0.46, 0.13, -0.35]]) { const f = mesh(e.v, new THREE.ConeGeometry(0.075, 0.15, 4), white, x, y, z); f.rotation.set(Math.PI - 0.15, 0, rz); f.scale.z = 0.25; }   // Hemd hängt heraus
      ring(e.v, 0.183, 0.022, white, 0, 0.485, 0).scale.y = 0.86;
      const tool = mesh(e.P.armR, new THREE.BoxGeometry(0.035, 0.24, 0.035), lam(0x9aa3b2, { emissive: 0x202630 }), 0.1, -0.4, 0.07); tool.rotation.x = 1.2;
      mesh(tool, new THREE.TorusGeometry(0.045, 0.018, 6, 12, Math.PI * 1.5), tool.material, 0, 0.14, 0);
      member('Jordi', e.g, { x: -5.4, z: -27.5, yaw: -0.85, P: e.P, v: e.v, y: 0.34, kind: 'work', form: 0 });
    }
    {   // Gilfi: der Größte, kurzärmliger Pulli, vor dem Eingang
      const e = elf({ hair: 0xeea436, style: 'gilfi', grin: true, short: true, nose: 0.085, ear: 1.0 }, 1.12, -6.1, -13.1, 0.55);
      member('Gilfi', e.g, { x: -6.1, z: -13.1, yaw: 0.55, P: e.P, v: e.v, y: 0, kind: 'stand', form: 0 });
    }
    {   // Trixi: schwebt mit der Wunschzettelrolle neben dem Weg zur Werkstatt
      const e = { ...buildTrixi(), g: new THREE.Group() }; e.g.add(e.v); e.g.scale.setScalar(0.92); e.g.position.set(OX + 6.2, 0, -7.4); e.g.rotation.y = -0.45; scene.add(e.g);
      const dust = []; for (let i = 0; i < 12; i++) { const s = env.glow([0x8affa0, 0xff7a8a, 0xffe46a, 0xff9ae0][i % 4], 0, 0.2); scene.add(s); dust.push({ s, t: i / 12 }); }
      member('Trixi', e.g, { x: 6.2, z: -7.4, yaw: -0.45, P: e.P, y: 0, kind: 'fly', dust });
    }
    buildBalbo();
  }

  // ---------- Elfenkräfte ----------
  const _s = new THREE.Vector3();
  const poof = (c, y) => { sparkle?.(_s.set(c.g.position.x, c.g.position.y + y, c.g.position.z), 12); audio?.magic?.(); };
  function animalForm(kind) {   // das Tier trägt Jordis rote Mütze, damit man ihn erkennt
    let m;
    if (kind === 'penguin' && hasModel('penguin')) { m = new THREE.Group(); m.add(instance('penguin')); }
    else m = kind === 'fox' ? buildFox() : buildRabbit();
    m.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(m), h = box.max.y - box.min.y, want = kind === 'penguin' ? 1.15 : kind === 'fox' ? 1.0 : 1.05;
    const wrap = new THREE.Group(), inner = new THREE.Group(); inner.add(m); inner.scale.setScalar(want / Math.max(0.2, h)); inner.position.y = -box.min.y * inner.scale.y; wrap.add(inner);
    const head = m.getObjectByName('head'), hat = new THREE.Group(), k = want / Math.max(0.2, h);
    { const c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 14), red); c.position.y = 0.11; hat.add(c); ball(hat, 0.04, white, 0, 0.25, 0); const r = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 8, 18), white); r.rotation.x = Math.PI / 2; hat.add(r); }
    wrap.add(hat); wrap.updateMatrixWorld(true);
    const hp = new THREE.Vector3(0, want * 0.88, 0); if (head) { const hb = new THREE.Box3().setFromObject(head); hb.getCenter(hp); hp.y = kind === 'rabbit' ? hp.y - 0.02 : hb.max.y - 0.07 * k; }
    hat.position.copy(hp); hat.rotation.z = kind === 'rabbit' ? 0.35 : 0.12; if (kind === 'rabbit') hat.position.z += 0.06 * k;
    return wrap;
  }
  const forms = {};
  function morph(c) {
    const [kind, line] = FORMS[c.form % FORMS.length]; c.form++;
    const o = forms[kind] ||= animalForm(kind); o.scale.setScalar(1 / c.g.scale.x); c.g.add(o); c.v.visible = false; c.power = { t: 8, kind, o }; poof(c, 0.6); say(figure(c), line);
  }
  function float(c) {
    if (!c.boxes) { c.boxes = []; const cols = [0xd8262c, 0x2f6fb3, 0x2d8a5a, 0xc2587a, 0xe8b13a];
      cols.forEach((col, i) => { const b = new THREE.Group(), s = 0.2 + (i % 3) * 0.035; b.add(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), lam(col, { emissive: new THREE.Color(col).multiplyScalar(0.35) })));
        for (const [w, d] of [[s + 0.012, s * 0.2], [s * 0.2, s + 0.012]]) b.add(new THREE.Mesh(new THREE.BoxGeometry(w, s + 0.012, d), new THREE.MeshBasicMaterial({ color: 0xffe9a0 })));
        const gl = env.glow(0xffe9a0, 0.45, 0.7); b.add(gl); scene.add(b); c.boxes.push(b); }); }
    c.power = { t: 8, kind: 'float' }; for (const b of c.boxes) b.visible = true; audio?.magic?.(); say(figure(c), FLOAT_LINES[c.form++ % FLOAT_LINES.length]);
  }
  function tickPower(c, dt) {
    const p = c.power; p.t -= dt;
    if (p.kind === 'float') {
      const age = 8 - p.t, up = Math.min(1, age / 1.4) * Math.min(1, p.t / 1.1);
      c.boxes.forEach((b, i) => { const a = age * 1.5 + i / c.boxes.length * Math.PI * 2; b.position.set(c.g.position.x + Math.cos(a) * (0.55 + up * 0.35), c.g.position.y + 0.14 + up * (1.15 + Math.sin(age * 3 + i) * 0.18), c.g.position.z + Math.sin(a) * (0.55 + up * 0.35)); b.rotation.set(age * 1.3 + i, age * 1.7, 0); });
      if (c.P.armL) { c.P.armL.rotation.x = -2.2 * up; c.P.armR.rotation.x = -2.2 * up; }
      if (p.t <= 0) { for (const b of c.boxes) b.visible = false; c.power = null; c.P.armL.rotation.x = c.P.armR.rotation.x = 0; audio?.pop?.(); }
    } else {
      p.o.position.y = Math.abs(Math.sin((8 - p.t) * (p.kind === 'rabbit' ? 6 : 3.2))) * (p.kind === 'rabbit' ? 0.4 : 0.07) / c.g.scale.x; p.o.rotation.z = p.kind === 'penguin' ? Math.sin((8 - p.t) * 6.4) * 0.12 : 0;
      if (p.t <= 0) endPower(c);
    }
  }
  function endPower(c) {
    if (!c.power) return;
    if (c.power.o) { c.g.remove(c.power.o); c.v.visible = true; poof(c, 0.6); } else for (const b of c.boxes) b.visible = false;
    if (c.P.armL) c.P.armL.rotation.x = c.P.armR.rotation.x = 0; c.power = null;
  }

  // ---------- Balbos Strickschal: zweimal um den Hals, Knoten, ein Ende vorn, eines weht nach hinten ----------
  function knitTex(stripes) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#d3262d'; g.fillRect(0, 0, 256, 64);
    for (let y = 0; y < 64; y += 8) { g.fillStyle = 'rgba(90,0,8,0.28)'; g.fillRect(0, y, 256, 3); g.fillStyle = 'rgba(255,150,140,0.16)'; g.fillRect(0, y + 4, 256, 2); }
    for (let x = 0; x < 256; x += 6) { g.fillStyle = 'rgba(70,0,6,0.14)'; g.fillRect(x, 0, 2, 64); }
    if (stripes) for (const [x, w] of [[176, 16], [204, 8], [224, 16]]) { g.fillStyle = '#f4ead8'; g.fillRect(x, 0, w, 64); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function ribbon(p, m, pts, side, w, th) {   // flaches Band mit etwas Dicke entlang einer Kurve; side = Richtung der Breite
    const N = 20, curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), W = new THREE.Vector3(...side).normalize();
    const pos = new Float32Array((N + 1) * 8 * 3), uv = new Float32Array((N + 1) * 8 * 2), idx = [];
    for (let i = 0; i <= N; i++) for (let k = 0; k < 8; k++) { uv[(i * 8 + k) * 2] = i / N; uv[(i * 8 + k) * 2 + 1] = [0, 1, 1, 1, 1, 0, 0, 0][k]; }
    for (let i = 0; i < N; i++) for (let f = 0; f < 4; f++) { const q = i * 8 + f * 2; idx.push(q, q + 8, q + 1, q + 1, q + 8, q + 9); }
    { const q = N * 8; idx.push(q, q + 3, q + 1, q, q + 5, q + 3); }   // Ende schließen
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mesh_ = new THREE.Mesh(geo, m); mesh_.frustumCulled = false; p.add(mesh_);
    const fringe = [-2, -1, 0, 1, 2].map(() => { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.006, 0.075, 5), lam(0xf4ead8, { emissive: 0x4a463e })); p.add(o); return o; });
    const c = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const set = (wave) => {
      for (let i = 0; i <= N; i++) {
        const u = i / N; curve.getPoint(u, c); curve.getTangent(u, d); wave?.(u, c);
        n.crossVectors(d, W).normalize(); const hw = w / 2 * (0.78 + 0.22 * Math.min(1, u * 2.5)), ht = th / 2;
        const corners = [[-hw, ht], [hw, ht], [hw, ht], [hw, -ht], [hw, -ht], [-hw, -ht], [-hw, -ht], [-hw, ht]];
        corners.forEach(([a, b], k) => { v.copy(c).addScaledVector(W, a).addScaledVector(n, b); v.toArray(pos, (i * 8 + k) * 3); });
        if (i === N) fringe.forEach((o, j) => { o.position.copy(c).addScaledVector(W, (j - 2) * hw * 0.43).addScaledVector(d, 0.034); o.quaternion.setFromUnitVectors(up, d); });
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    };
    set(); return set;
  }
  function buildScarf(b, plain) {
    const ribM = lam(0xffffff, { map: knitTex(false), emissive: 0x4c0a0e }), endM = lam(0xffffff, { map: knitTex(true), emissive: 0x4c0a0e, side: THREE.DoubleSide });
    for (const [R, r, y, tilt, roll] of [[0.248, 0.062, 1.325, 0.17, -0.05], [0.232, 0.056, 1.405, 0.05, 0.08]]) {
      const geo = new THREE.TorusGeometry(R, r, 12, 40); { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 3); }
      const m = mesh(b, geo, ribM, 0, y, 0.015); m.rotation.set(Math.PI / 2 + tilt, roll, 0); m.scale.z = 1.12;
    }
    ribM.map.wrapS = THREE.RepeatWrapping;
    ball(b, 0.083, plain, 0.12, 1.29, 0.285, 1.12, 1, 0.78);   // Knoten
    ribbon(b, endM, [[0.12, 1.29, 0.3], [0.15, 1.17, 0.38], [0.175, 1.02, 0.45], [0.19, 0.87, 0.485], [0.2, 0.75, 0.49]], [1, 0.1, -0.2], 0.15, 0.034);
    const back = ribbon(b, endM, [[-0.15, 1.35, -0.2], [-0.29, 1.35, -0.4], [-0.43, 1.29, -0.56], [-0.55, 1.2, -0.72], [-0.66, 1.17, -0.88]], [0.22, 0.95, 0.12], 0.17, 0.032);
    return { update: (t, walk) => back((u, c) => { const k = u * u, f = walk ? 8 : 3.2; c.x += Math.sin(t * f - u * 7) * 0.075 * k; c.y += Math.sin(t * f * 0.8 - u * 5.5) * 0.05 * k + (walk ? 0.05 * k : -0.07 * k); }) };
  }

  function buildBalbo() {
    const g = new THREE.Group(), b = new THREE.Group(); g.add(b); scene.add(g);
    const fur = lam(0xf4f5fb, { emissive: 0x39404f }), light = lam(0xffffff, { emissive: 0x484c58 }), dark = lam(0x1c1a22), scarfM = lam(0xd8262c, { emissive: 0x4c0a0e }), pink = lam(0xe9b4b4, { emissive: 0x241414 }), pad = lam(0x7a5444, { emissive: 0x160c08 });
    ball(b, 0.5, fur, 0, 0.76, -0.01, 1, 1.06, 0.92); ball(b, 0.34, fur, 0, 1.12, 0.01, 1, 1.05, 0.92); ball(b, 0.34, light, 0, 0.74, 0.19, 1, 1.15, 0.84); ball(b, 0.12, fur, 0, 0.5, -0.47);
    const head = new THREE.Group(); head.position.set(0, 1.6, 0.05); b.add(head);
    ball(head, 0.3, fur, 0, 0.05, -0.02, 1.02, 0.98, 1);
    { const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.19, 0.3, 18), fur); snout.rotation.x = Math.PI / 2 + 0.1; snout.position.set(0, -0.025, 0.31); head.add(snout); }   // lange Schnauze
    ball(head, 0.108, light, 0, -0.04, 0.46, 1.05, 0.9, 0.9); ball(head, 0.064, dark, 0, 0.012, 0.548, 1.2, 0.92, 0.95);
    for (const s of [-1, 1]) {
      ball(head, 0.062, light, s * 0.095, 0.15, 0.235, 1, 1.15, 0.55); ball(head, 0.032, dark, s * 0.088, 0.147, 0.274, 1, 1.2, 0.6); ball(head, 0.01, new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.078, 0.162, 0.295);
      const brow = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 6, 12, Math.PI * 0.75), dark); brow.position.set(s * 0.1, 0.2, 0.245); brow.rotation.z = Math.PI * 0.125; head.add(brow);
      ball(head, 0.105, fur, s * 0.23, 0.31, -0.05, 1, 1.05, 0.6); ball(head, 0.056, pink, s * 0.23, 0.31, 0.012, 1, 1.05, 0.4);
    }
    { const m = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 6, 16, Math.PI), dark); m.position.set(0, -0.098, 0.455); m.rotation.set(0.35, 0, Math.PI); head.add(m); }
    const scarf = buildScarf(b, scarfM);
    const limb = (x, y, z, r, l, foot) => { const j = new THREE.Group(); j.position.set(x, y, z); b.add(j); const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 12), fur); c.position.y = -l / 2 - r * 0.4; j.add(c); if (foot) { ball(j, r * 1.15, fur, 0, -l - r * 0.7, r * 0.5, 1, 0.62, 1.45); for (const k of [-1, 0, 1]) ball(j, r * 0.24, pad, k * r * 0.55, -l - r * 0.86, r * 2.0 - Math.abs(k) * r * 0.14); } else { ball(j, r * 0.95, fur, 0, -l - r * 1.0, 0, 1, 1.05, 0.9); ball(j, r * 0.55, pad, 0, -l - r * 1.15, r * 0.6, 1, 1, 0.5); } return j; };
    const P = { head, armL: limb(-0.47, 1.17, 0.03, 0.125, 0.34), armR: limb(0.47, 1.17, 0.03, 0.125, 0.34), legL: limb(-0.23, 0.44, 0, 0.165, 0.14, true), legR: limb(0.23, 0.44, 0, 0.165, 0.14, true) };
    g.scale.setScalar(1.02);
    member('Balbo', g, { scarf, x: BALBO_WAY[0][0], z: BALBO_WAY[0][1], yaw: 0, P, body: b, y: 0, kind: 'bear', i: 1, rest: 2, trip: 0, next: 9 });
  }

  function tickBalbo(c, dt, t) {
    const dx = player.x - OX - c.x, dz = player.z - c.z, near = Math.hypot(dx, dz) < 3.2, P = c.P;
    let walking = false, want = c.yaw;
    if (c.trip > 0) {   // ausgerutscht: auf den Hosenboden und wieder hoch
      c.trip = Math.max(0, c.trip - dt); const k = 2.6 - c.trip, down = Math.min(1, k / 0.35) * Math.min(1, c.trip / 0.8);
      c.body.rotation.x = -1.15 * down; c.body.position.y = -0.12 * down; c.body.position.z = -0.1 * down;
      P.armL.rotation.z = -1.9 * down; P.armR.rotation.z = 1.9 * down; P.legL.rotation.x = P.legR.rotation.x = -0.5 * down;
    } else {
      c.next -= dt;
      if (near) want = Math.atan2(dx, dz);
      else if (c.rest > 0) c.rest -= dt;
      else {
        const [tx, tz] = BALBO_WAY[c.i], ex = tx - c.x, ez = tz - c.z, d = Math.hypot(ex, ez);
        if (d < 0.15) { c.i = (c.i + 1) % BALBO_WAY.length; c.rest = 1.5 + Math.random() * 3; }
        else { const st = Math.min(d, dt * 0.85); c.x += ex / d * st; c.z += ez / d * st; want = Math.atan2(ex, ez); walking = true; }
      }
      if (c.next <= 0 && walking) { c.next = 14 + Math.random() * 12; c.trip = 2.6; audio?.grunt?.(0.5); if (Math.hypot(dx, dz) < 14) say(figure(c), pick(['Hoppla!', 'Huch – glatt hier!', 'Nichts passiert!'])); }
      const w = walking ? Math.sin(c.ph * 7) : 0;
      c.body.rotation.set(0, 0, w * 0.075); c.body.position.set(0, Math.abs(w) * 0.04, 0);
      P.legL.rotation.x = w * 0.6; P.legR.rotation.x = -w * 0.6; P.armL.rotation.set(-w * 0.45, 0, -0.18); P.armR.rotation.set(w * 0.45, 0, 0.18);
      if (c.wave > 0) { P.armR.rotation.set(0, 0, 2.5 + Math.sin(t * 12) * 0.3); }
      P.head.rotation.z = Math.sin(t * 1.4) * 0.07;
    }
    c.scarf.update(t, walking);
    c.yaw += angDiff(c.yaw, want) * Math.min(1, dt * 4);
    c.g.position.set(OX + c.x, (c.hop > 0 ? Math.sin((1 - c.hop) * Math.PI) * 0.18 : 0), c.z); c.g.rotation.y = c.yaw;
  }

  function update(t, dt) {
    for (const c of cast) {
      c.ph += dt; c.hop = Math.max(0, c.hop - dt * 2.2); c.wave = Math.max(0, c.wave - dt);
      if (c.away) continue;                       // Trixi ist gerade mit dir in der Luft (nptrixi.js)
      if (c.kind === 'bear') { tickBalbo(c, dt, t); continue; }
      const P = c.P, dx = player.x - OX - c.x, dz = player.z - c.z, near = Math.hypot(dx, dz) < 3;
      c.g.rotation.y += angDiff(c.g.rotation.y, near ? Math.atan2(dx, dz) : c.yaw) * Math.min(1, dt * 3);
      let y = c.y + (c.hop > 0 ? Math.sin((1 - c.hop) * Math.PI) * 0.3 : 0);
      if (c.kind === 'work') { const s = Math.sin(c.ph * 5); if (P.armR) P.armR.rotation.x = near ? 0 : -1.2 - s * 0.5; if (P.head) P.head.rotation.x = near ? 0 : 0.15; }
      else if (c.kind === 'fly') {
        y += 0.85 + Math.sin(c.ph * 1.7) * 0.2; c.g.position.x = OX + c.x + Math.sin(c.ph * 0.5) * 0.45; c.g.position.z = c.z + Math.cos(c.ph * 0.37) * 0.3;
        if (P.legL) { P.legL.rotation.x = 0.35 + Math.sin(c.ph * 2.2) * 0.18; P.legR.rotation.x = 0.15 - Math.sin(c.ph * 2.2) * 0.18; }
        if (P.armL) { P.armL.rotation.x = -0.9; P.armR.rotation.z = 0.7 + Math.sin(c.ph * 3.4) * 0.25; }
        for (const d of c.dust) { d.t = (d.t + dt * 0.7) % 1; if (d.t < dt * 0.7) d.s.position.set(c.g.position.x + (Math.random() - 0.5) * 0.35, y + 0.1, c.g.position.z + (Math.random() - 0.5) * 0.35); d.s.position.y -= dt * 0.5; d.s.material.opacity = (1 - d.t) * 0.8; }
      }
      if (c.wave > 0 && P.armR) P.armR.rotation.z = 2.4 + Math.sin(t * 12) * 0.3; else if (c.kind !== 'fly' && P.armR) P.armR.rotation.z = 0;
      c.g.position.y = y;
      if (c.power) tickPower(c, dt);
    }
  }

  const figure = (c) => { c.g.getWorldPosition(c.fig.g.position); c.fig.g.position.y += c.kind === 'bear' ? -0.1 : -0.45; return c.fig; };
  function talk(c) {
    c.wave = 1.4; c.hop = 1; const quest = env.quest?.();
    if (quest?.wants(c.name)) { endPower(c); c.talks++; quest.talk(c.name, figure(c)); audio?.pop?.(); }
    else if (c.name === 'Jordi' && !c.power && c.talks % 2) { c.talks++; morph(c); }
    else if (c.name === 'Gilfi' && !c.power && c.talks % 2) { c.talks++; float(c); }
    else { const lines = LINES[c.name]; say(figure(c), lines[c.talks++ % lines.length]);
      if (c.kind === 'bear') { c.trip = 0; c.rest = 4; env.focus?.(c.g, 'pet', { body: [0.42, 0.42, 0.95, 0.95], up: 0.12, d: 3.1 }); audio?.grunt?.(0.6); hearts?.(new THREE.Vector3(c.g.position.x, 2.1, c.g.position.z), 5); } else { audio?.pop?.(); env.focus?.(c.g, 'wave', { dur: 1.8 }); } }
    onThing?.('np-cast', { name: c.name });
  }
  const acts = {}, asks = {};
  const POWER = { Jordi: '🪄 Jordi: „Verwandle dich!“', Gilfi: '🪄 Gilfi: „Lass was schweben!“' };
  const act = (c) => {
    if (env.quest?.()?.wants(c.name)) return (asks[c.name] ||= { label: '❗ ' + c.name + ' um Hilfe bitten', action: () => talk(c) });
    const key = c.name + (POWER[c.name] && c.talks % 2 && !c.power ? '*' : '');
    return (acts[key] ||= { label: c.kind === 'bear' ? '🐻‍❄️ Balbo knuddeln' : key.endsWith('*') ? POWER[c.name] : '🧝 ' + c.name + ' ansprechen', action: () => talk(c) });
  };
  const at = (c) => ({ x: c.g.position.x - OX, z: c.g.position.z });
  return {
    build, update, get: (name) => cast.find((c) => c.name === name), figureOf: (c) => figure(c),
    targets: () => cast.map((c) => { const p = at(c); return [Math.hypot(player.x - OX - p.x, player.z - p.z) < (c.kind === 'bear' ? 2.5 : 2.2) && act(c), p.x, p.z, c.kind === 'bear' ? 0.9 : 0.55]; }),
    roots: () => cast.map((c) => c.g),
    tap: (under, dist) => { const c = cast.find((x) => under(x.g)); if (!c) return false; if (dist < 6) talk(c); return true; },
    collide: (q, push) => { for (const c of cast) { const p = at(c); push(q, p.x, p.z, c.kind === 'bear' ? 0.62 : 0.36); } },
    ring: () => { for (const c of cast) c.hop = 1; },
    info: () => cast.map((c) => ({ name: c.name, ...at(c), y: c.g.position.y, talks: c.talks, trip: c.trip || 0, power: c.power?.kind || null })),
  };
}
