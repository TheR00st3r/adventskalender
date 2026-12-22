// Lebende Krippe (ab 1.12., unlocks.js „krippe“): Anfangs steht nur der Stall, dann kommt alle paar Tage etwas dazu (STAGES), an Heiligabend das Kind.
// Maria, Josef, Ochse, Esel, Schafe, Hirten, Stern und Engel. Tiere streicheln, die Weihnachtsgeschichte hören; ab dem 24. spielt davor leise „Stille Nacht“.
// village.js sucht den Platz (nach allem anderen, damit das übrige Dorf unverändert bleibt); world.js blendet über setOpen ein und aus.
// Lokale Koordinaten: +z zeigt zur Dorfmitte, der Stall steht hinten.
import * as THREE from 'three';
import { buildVillager } from './characters.js';
import { hasModel, instance } from './models.js';
import { compactFigure } from './figmerge.js';
import { mergeStatic, softSnow, boxGeo } from './geom.js';

// Ab welchem Dezembertag was an der Krippe steht, und was das Dorf an diesem Tag erzählt (der leere Stall ist von Anfang an da)
export const STAGES = [
  { key: 'manger', day: 3, news: 'Im Stall steht jetzt die leere Futterkrippe.' },
  { key: 'ox', day: 5, news: 'Ein Ochse ist in den Stall eingezogen. 🐂' },
  { key: 'sheep', day: 7, news: 'An der Krippe steht das erste Schaf. 🐑' },
  { key: 's1', day: 9, news: 'Hirte Jakob ist an der Krippe angekommen.' },
  { key: 'flock', day: 11, news: 'Zwei weitere Schafe sind zur Krippe gekommen. 🐑' },
  { key: 's2', day: 13, news: 'Hirtin Hanna ist an der Krippe angekommen.' },
  { key: 'donkey', day: 15, news: 'An der Krippe steht jetzt ein Esel. 🫏' },
  { key: 'josef', day: 17, news: 'Josef ist im Stall angekommen.' },
  { key: 'maria', day: 19, news: 'Maria ist im Stall angekommen.' },
  { key: 'star', day: 21, news: 'Über dem Stall leuchtet jetzt ein großer Stern. ⭐' },
  { key: 'angel', day: 23, news: 'Ein Engel schwebt über dem Stall. 👼' },
  { key: 'child', day: 24, news: 'Das Kind liegt in der Krippe – frohe Weihnachten! ✨' },
];
// Was in (from, to] neu dazukommt
export const cribNews = (from, to) => STAGES.filter((s) => s.day > from && s.day <= to).map((s) => s.news);

// Lukas 2 in der Lutherbibel von 1912 (gemeinfrei), gekürzt. Bis zum 23. endet die Erzählung vor der Geburt (die ersten BEFORE Verse).
const BEFORE = 4;
const STORY = [
  'Es begab sich aber zu der Zeit, dass ein Gebot von dem Kaiser Augustus ausging, dass alle Welt geschätzt würde.',
  'Und jedermann ging, dass er sich schätzen ließe, ein jeglicher in seine Stadt.',
  'Da machte sich auf auch Joseph aus Galiläa, aus der Stadt Nazareth, zur Stadt Davids, die da heißt Bethlehem, mit Maria, seinem vertrauten Weibe.',
  'Und als sie daselbst waren, kam die Zeit, dass sie gebären sollte.',
  'Und sie gebar ihren ersten Sohn und wickelte ihn in Windeln und legte ihn in eine Krippe; denn sie hatten sonst keinen Raum in der Herberge.',
  'Und es waren Hirten in derselben Gegend auf dem Felde bei den Hürden, die hüteten des Nachts ihre Herde.',
  'Und der Engel sprach zu ihnen: Fürchtet euch nicht! Siehe, ich verkündige euch große Freude, die allem Volk widerfahren wird; denn euch ist heute der Heiland geboren.',
  'Ehre sei Gott in der Höhe und Friede auf Erden und den Menschen ein Wohlgefallen!',
];
const ANIMALS = {
  sheep: { name: 'Schaf', label: '🐑 Schaf streicheln', lines: ['Määäh.', '*schmiegt sich an dein Bein*', 'Mäh! *die Wolle ist herrlich warm*'] },
  ox: { name: 'Ochse', label: '🐂 Ochsen streicheln', lines: ['Muuuh.', '*schnaubt warme Wölkchen*', '*senkt zufrieden den schweren Kopf*'] },
  donkey: { name: 'Esel', label: '🫏 Esel streicheln', lines: ['I-aah!', '*wackelt mit den langen Ohren*', '*stupst dich sanft an*'] },
};
const FOLK = {
  maria: { name: 'Maria', lines: ['Pssst … es ist gerade eingeschlafen.', 'Schön, dass du da bist.'] },
  josef: { name: 'Josef', lines: ['In der Herberge war kein Platz – aber hier ist es warm.', 'Ochs und Esel passen gut auf.'] },
  s1: { name: 'Hirte Jakob', lines: ['Ein Engel hat uns hergeschickt!', 'So ein heller Stern. Den konnte man gar nicht verfehlen.'] },
  s2: { name: 'Hirtin Hanna', lines: ['Meine Schafe wollten unbedingt mit.', 'Hörst du auch die Musik?'] },
};

export function createCrib(env) {
  const { scene, site, things, block, audio, say, hearts, camera, heightAt, glowTex, onThing, mode } = env;
  const root = new THREE.Group(); root.position.set(site.x, site.y, site.z); root.rotation.y = site.rot; scene.add(root);
  root.updateMatrixWorld(true);
  const world = (x, z, y = 0) => root.localToWorld(new THREE.Vector3(x, y, z));
  const floor = (x, z) => { const p = world(x, z); return heightAt(p.x, p.z) - site.y; };
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const warm = (c, k = 0.3) => lam(c, { emissive: new THREE.Color(c).multiplyScalar(k) });
  const lit = (c, k = 1.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const add = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const box = (g, w, h, d, mat, x, y, z) => add(g, boxGeo(w, h, d, mat), mat, x, y, z);
  const ball = (g, r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = add(g, new THREE.SphereGeometry(r, 16, 12), mat, x, y, z); m.scale.set(sx, sy, sz); return m; };
  const glow = (g, color, opacity, sx, sy, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(sx, sy, 1); s.position.set(x, y, z); g.add(s); return s; };
  let seed = 2112; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // Figuren aus Blender (assets/blender/nativity.py): Farben stecken in den Punkten, dazu ein leichtes Eigenleuchten in derselben Farbe
  const selfLit = new Map();
  const lifted = (m, k) => {
    if (!selfLit.has(k)) { const c = m.clone(); c.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ' + k.toFixed(2) + ';'); }; c.customProgramCacheKey = () => 'selfLit' + k; c.userData.selfLit = k; selfLit.set(k, c); }
    return selfLit.get(k);
  };
  function sculpt(name, k = 0.2) {
    const g = new THREE.Group(), m = instance(name); g.add(m); g.updateMatrixWorld(true);
    const head = m.getObjectByName('head'); for (const n of ['eyes', 'shine']) { const o = m.getObjectByName(n); if (o && head) head.attach(o); }
    g.traverse((o) => { if (o.isMesh && o.material.name === 'cloth') o.material = lifted(o.material, k); });
    return { g, m, head };
  }

  // ---------- Teile, die erst nach und nach dazukommen ----------
  const parts = Object.fromEntries(STAGES.map((s) => [s.key, { objs: [], things: [], blocks: [], figs: [], on: true }]));
  const group = (key) => { const g = new THREE.Group(); root.add(g); parts[key].objs.push(g); return g; };

  // ---------- Stall: Bretterwand, vier Pfosten, Satteldach mit Schnee ----------
  const hut = new THREE.Group(); root.add(hut);
  {
    const wood = warm(0x6a4a2e, 0.22), dark = warm(0x4a3220, 0.2), plank = warm(0x7a5836, 0.24), snow = softSnow(lam(0xf6f9ff, { emissive: 0x1c2230 })), straw = warm(0xd9b25a, 0.34);
    for (let i = 0; i < 14; i++) { const x = -1.95 + i * 0.3; box(hut, 0.27, 2.15 + (i % 3) * 0.04, 0.09, i % 2 ? wood : plank, x, 1.07, -2.1); }
    for (const x of [-2.1, 2.1]) { for (const z of [-2.1, 0.15]) box(hut, 0.18, 2.3, 0.18, dark, x, 1.15, z); for (const y of [0.35, 0.8]) box(hut, 0.1, 0.14, 2.1, wood, x, y, -1.0); box(hut, 0.16, 0.16, 2.45, dark, x, 2.26, -0.98); }
    for (const z of [-2.1, 0.15]) box(hut, 4.4, 0.16, 0.16, dark, 0, 2.26, z);
    // Giebelfüllung hinten
    { const sh = new THREE.Shape(); sh.moveTo(-2.15, 0); sh.lineTo(2.15, 0); sh.lineTo(0, 1.02); sh.closePath(); add(hut, new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }), plank, 0, 2.3, -2.15); }
    const ang = Math.atan2(1.02, 2.15), len = Math.hypot(2.15, 1.02) + 0.42;
    for (const s of [-1, 1]) {
      const mx = s * (1.075 + Math.cos(ang) * 0.17), my = 2.84 - Math.sin(ang) * 0.17;
      box(hut, len, 0.11, 2.85, dark, mx, my, -0.98).rotation.z = -s * ang;
      box(hut, len - 0.06, 0.13, 2.75, snow, mx + s * 0.05, my + 0.12, -0.98).rotation.z = -s * ang;
      box(hut, Math.hypot(2.15, 1.02), 0.12, 0.12, wood, s * 1.075, 2.8, 0.15).rotation.z = -s * ang;
      for (let i = 0; i < 12; i++) { const h = 0.08 + ((i * 7) % 5) * 0.03; add(hut, new THREE.ConeGeometry(0.024, h, 5), lam(0xdcefff, { emissive: 0x24425c }), s * 2.5, 2.2 - h / 2, -2.2 + i * 0.22).rotation.x = Math.PI; }
    }
    box(hut, 0.22, 0.17, 2.9, snow, 0, 3.46, -0.98);
    // Stroh: flacher Boden, einzelne Halme, zwei Ballen
    const bed = add(hut, new THREE.CircleGeometry(2.05, 30).rotateX(-Math.PI / 2), warm(0xb99048, 0.26), 0, 0.035, -0.75); bed.scale.z = 0.7;
    const stalk = new THREE.BoxGeometry(0.26, 0.012, 0.016);
    for (let i = 0; i < 170; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 2.25, m = add(hut, stalk, straw, Math.cos(a) * d, 0.05 + R() * 0.04, -0.7 + Math.sin(a) * d * 0.7); m.rotation.set(R() * 0.3 - 0.15, R() * 3.14, R() * 0.3 - 0.15); }
    for (const [x, z, r] of [[-1.75, -1.82, 0.2], [1.7, -1.85, -0.3]]) { box(hut, 0.55, 0.34, 0.4, straw, x, 0.2, z).rotation.y = r; box(hut, 0.57, 0.36, 0.04, dark, x, 0.2, z).rotation.y = r; }
    // Futterraufe an der Rückwand
    for (let i = 0; i < 7; i++) box(hut, 0.045, 0.55, 0.045, dark, -0.72 + i * 0.24, 1.35, -1.94).rotation.x = 0.35;
    box(hut, 1.65, 0.06, 0.06, dark, 0, 1.62, -1.84); for (let i = 0; i < 26; i++) { const m = add(hut, stalk, straw, -0.7 + R() * 1.4, 1.28 + R() * 0.22, -1.98 + R() * 0.1); m.rotation.set(R(), R() * 3, R() - 0.5); }
    // Zaunstücke und Schneewehen rundum
    for (const [x, z, ry] of [[-3.05, -0.9, 1.45], [3.05, -1.0, 1.7]]) { const f = new THREE.Group(); f.position.set(x, floor(x, z), z); f.rotation.y = ry; hut.add(f); for (const dx of [-0.6, 0, 0.6]) { box(f, 0.1, 0.72, 0.1, wood, dx, 0.34, 0); ball(f, 0.075, snow, dx, 0.71, 0, 1, 0.6, 1); } for (const y of [0.28, 0.54]) box(f, 1.35, 0.07, 0.05, plank, 0, y, 0); }
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, x = Math.cos(a) * 2.35, z = -1.05 + Math.sin(a) * 1.35; if (z > -0.2) continue; ball(hut, 0.25 + (i % 3) * 0.07, snow, x, 0, z, 1, 0.45, 1); }
    // Girlande mit warmen Lichtern am vorderen Giebel
    for (let i = 0; i < 17; i++) { const x = -2.0 + i * 0.25, y = 2.18 - Math.abs(Math.sin(i * 0.785)) * 0.16; add(hut, new THREE.IcosahedronGeometry(0.085, 0), warm(i % 2 ? 0x1f5a38 : 0x2a6e44, 0.35), x, y, 0.24).rotation.set(i, i * 2, 0); if (i % 2) ball(hut, 0.032, lit(0xffd27a, 2), x, y - 0.1, 0.27); }
    mergeStatic(hut, true);
    // Laterne am Pfosten
    for (const x of [-2.1, 2.1]) { box(root, 0.14, 0.19, 0.14, lit(0xffc860, 1.7), x, 1.62, 0.34); add(root, new THREE.ConeGeometry(0.13, 0.1, 4), dark, x, 1.76, 0.34).rotation.y = 0.785; glow(root, 0xffb860, 0.5, 1.3, 1.3, x, 1.64, 0.42); }
  }
  const hearth = glow(root, 0xffbe6a, 0.2, 4.6, 3.0, 0, 1.2, -1.5);

  // ---------- Krippe mit Kind ----------
  const manger = group('manger'); manger.position.set(0, 0, -0.5);
  const child = group('child'); child.position.set(0, 0, -0.5);
  {
    const wood = warm(0x8a6236, 0.3), straw = warm(0xe8c26a, 0.45);
    for (const x of [-0.3, 0.3]) for (const s of [-1, 1]) box(manger, 0.06, 0.58, 0.06, wood, x, 0.24, 0).rotation.x = s * 0.62;
    box(manger, 0.78, 0.05, 0.34, wood, 0, 0.42, 0); for (const s of [-1, 1]) box(manger, 0.8, 0.2, 0.04, wood, 0, 0.53, s * 0.2).rotation.x = s * 0.32; for (const x of [-0.39, 0.39]) box(manger, 0.04, 0.18, 0.36, wood, x, 0.52, 0);
    for (let i = 0; i < 46; i++) { const m = box(manger, 0.2, 0.01, 0.012, straw, (R() - 0.5) * 0.66, 0.55 + R() * 0.07, (R() - 0.5) * 0.34); m.rotation.set(R() - 0.5, R() * 3.14, R() * 0.8 - 0.4); }
    if (hasModel('baby')) { const b = sculpt('baby', 0.25).g; b.position.set(0.005, 0.675, 0.01); b.rotation.x = 0.24; b.scale.setScalar(1.22); child.add(b); }
    else {
    const wrap = add(child, new THREE.CapsuleGeometry(0.085, 0.22, 6, 14), warm(0xfaf4e6, 0.5), 0.04, 0.65, 0); wrap.rotation.z = Math.PI / 2 - 0.12;
    for (const x of [-0.04, 0.08]) add(child, new THREE.TorusGeometry(0.087, 0.008, 6, 20), warm(0xd9b25a, 0.4), x, 0.652 - (x - 0.04) * 0.12, 0).rotation.y = Math.PI / 2;
    ball(child, 0.082, warm(0xf3c9a5, 0.45), -0.2, 0.7, 0);
    const eyes = new THREE.MeshBasicMaterial({ color: 0x4a2f22 }); for (const s of [-1, 1]) add(child, new THREE.TorusGeometry(0.013, 0.0035, 5, 8, Math.PI), eyes, -0.19 + s * 0.026, 0.715, 0.077).rotation.z = Math.PI;   // geschlossene Augen
    mergeStatic(child);
    }
    mergeStatic(manger);
  }
  const halo = glow(child, 0xffe6a8, 0.4, 1.15, 0.9, -0.08, 0.78, -0.3);   // hinter dem Kind, damit das Gesicht nicht überstrahlt

  // ---------- Stern und Engel über dem Dach ----------
  const starPart = group('star'), star = new THREE.Group(); star.position.set(0, 4.35, 0.1); starPart.add(star);
  {
    const sh = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + Math.PI / 2, r = i % 2 ? 0.1 : i % 4 ? 0.22 : 0.42; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    add(star, new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035), lit(0xffe08a, 2.1), 0, 0, 0);
    // Schweif
    for (let i = 1; i <= 9; i++) glow(star, 0xffd98a, 0.4 - i * 0.037, 0.55 - i * 0.04, 0.55 - i * 0.04, i * 0.19, i * 0.11, -0.05);
    box(starPart, 0.05, 0.62, 0.05, warm(0x4a3220, 0.2), 0, 3.72, 0.1);
  }
  const starGlow = glow(star, 0xffe9b0, 0.75, 3.2, 3.2, 0, 0, 0.05), beam = glow(star, 0xfff2cc, 0.35, 0.16, 5.2, 0, 0, 0.06), beam2 = glow(star, 0xfff2cc, 0.35, 3.6, 0.12, 0, 0, 0.06);
  const angel = new THREE.Group(); angel.position.set(-1.75, 3.9, 0.35); angel.rotation.y = 0.25; group('angel').add(angel);
  const wings = [];
  if (hasModel('angel')) {
    const a = sculpt('angel', 0.42); a.g.scale.setScalar(1.15); angel.add(a.g);
    const halo = a.m.getObjectByName('halo'); halo?.traverse((o) => { if (o.isMesh) o.material = lit(0xffd05a, 1.5); });
    for (const [n, s] of [['wingL', -1], ['wingR', 1]]) { const w = a.m.getObjectByName(n); if (w) wings.push({ w, s }); }
    glow(angel, 0xffeec0, 0.34, 1.7, 1.8, 0, 0.5, -0.3);
  } else {
    const white = warm(0xf6f2ff, 0.55), gold = lit(0xffd870, 1.5);
    add(angel, new THREE.LatheGeometry([[0, 0], [0.24, 0.02], [0.17, 0.2], [0.11, 0.42], [0.075, 0.52], [0, 0.54]].map(([r, y]) => new THREE.Vector2(r, y)), 20), white, 0, 0, 0);
    ball(angel, 0.105, warm(0xf3c9a5, 0.45), 0, 0.64, 0.01); ball(angel, 0.115, warm(0xe8b85a, 0.45), 0, 0.67, -0.03);
    for (const s of [-1, 1]) { ball(angel, 0.013, new THREE.MeshBasicMaterial({ color: 0x2a1c14 }), s * 0.036, 0.65, 0.108); const arm = add(angel, new THREE.CapsuleGeometry(0.03, 0.17, 4, 8), white, s * 0.08, 0.38, 0.09); arm.rotation.set(-0.9, 0, -s * 0.5); }
    ball(angel, 0.032, warm(0xf3c9a5, 0.45), 0, 0.34, 0.19);
    add(angel, new THREE.TorusGeometry(0.095, 0.012, 8, 24), gold, 0, 0.82, -0.02).rotation.x = Math.PI / 2 - 0.25;
    const ws = new THREE.Shape(); ws.moveTo(0, 0); ws.quadraticCurveTo(0.12, 0.34, 0.5, 0.34); ws.quadraticCurveTo(0.42, 0.22, 0.46, 0.16); ws.quadraticCurveTo(0.34, 0.12, 0.35, 0.04); ws.quadraticCurveTo(0.22, 0.04, 0.22, -0.07); ws.quadraticCurveTo(0.08, -0.04, 0, -0.1); ws.closePath();
    const wg = new THREE.ShapeGeometry(ws, 8), wm = new THREE.MeshLambertMaterial({ color: 0xfffaf0, emissive: 0x9a8a60, side: THREE.DoubleSide });
    for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.05, 0.42, -0.09); const m = add(w, wg, wm, 0, 0, 0); m.scale.x = s; angel.add(w); wings.push({ w, s }); }
    glow(angel, 0xffeec0, 0.4, 1.5, 1.7, 0, 0.45, -0.15);
  }

  // ---------- Figuren ----------
  const figs = [], picks = [];
  let open = true;
  function figure(g, name, lines, reach = 7) {
    let n = 0; const fig = { g, name, snowman: false, quotes: lines, state: 'idle', hop: 0, wave: 0, idle: 0 };
    // say() setzt die Sprechblase an die Position der Figur: Stellvertreter in Weltkoordinaten
    fig.g = { position: new THREE.Vector3(), userData: g.userData }; g.updateMatrixWorld(true); g.getWorldPosition(fig.g.position);
    fig.talk = () => { say(fig, lines[n++ % lines.length]); fig.hop = 0; };
    fig.model = g; g.traverse((o) => { o.userData.fig = fig; }); picks.push(g); figs.push(fig);
    fig.tap = (dist) => { if (open && !fig.gone && dist < reach) fig.talk(); };
    return fig;
  }
  // Maria, Josef und die Hirten: eigene Figuren aus Blender; fehlt eine Datei, steht dort ein Dorfbewohner
  function person(id, model, colors, x, z, ry, scale = 1) {
    let g, head;
    if (hasModel(model)) { const m = sculpt(model); g = m.g; head = m.head; compactFigure(g, [head]); }
    else { g = buildVillager(colors); head = g.userData.parts.head; }
    g.position.set(x, floor(x, z) + 0.02, z); g.rotation.y = ry; g.scale.setScalar(scale); root.add(g);
    const f = FOLK[id], fig = figure(g, f.name, f.lines); g.userData.crib = id; parts[id].objs.push(g); parts[id].figs.push(fig);
    return { g, head, fig, id };
  }
  const face = (x, z, tx = 0, tz = -0.5) => Math.atan2(tx - x, tz - z);
  const maria = person('maria', 'maria', { coat: 0x2f5fb3, hat: 0x2f5fb3, scarf: 0xf3ead6, hair: 0x5a3a22 }, -0.74, -0.52, 0.85);
  const josef = person('josef', 'josef', { coat: 0x7a5230, hat: 0x7a5230, scarf: 0xb98a4a, hair: 0x4a3220, beard: true }, 0.76, -0.7, -0.62);
  josef.head.rotation.x = 0.14;
  const s1 = person('s1', 'shepherd', { coat: 0x8a6a3a, hat: 0x6a4b30, scarf: 0x2f7d4f, hair: 0x8a5a30 }, 2.9, 0.5, face(2.9, 0.5, 1.0, 1.3));
  const s2 = person('s2', 'shepherdess', { coat: 0x5a6a48, hat: 0xb0463a, scarf: 0xd98b2b, hair: 0xc9a45a }, -2.95, 1.05, face(-2.95, 1.05, -1.2, 1.9), 0.95);
  if (hasModel('shepherdess')) glow(s2.g, 0xffc468, 0.55, 0.75, 0.75, 0.265, 0.53, 0.25);   // Hannas Laterne

  // ---------- Tiere ----------
  const furs = new Map();
  function animalModel(kind) {
    if (hasModel(kind)) {   // in Blender modelliert (assets/blender/crib.py)
      const g = new THREE.Group(), m = instance(kind); g.add(m); g.updateMatrixWorld(true);
      const head = m.getObjectByName('head'); for (const n of ['nose', 'eyes', 'shine', 'horns']) { const o = m.getObjectByName(n); if (o) head.attach(o); }
      const glowK = kind === 'sheep' ? 0x4a4650 : 0x241c18;   // ganz leichtes Eigenleuchten, sonst verschwinden die Tiere in der blauen Nacht
      g.traverse((o) => { if (o.isMesh && o.material.name === 'fur') { const k = kind; if (!furs.has(k)) furs.set(k, Object.assign(o.material.clone(), { emissive: new THREE.Color(glowK) })); o.material = furs.get(k); } });
      const tail = m.getObjectByName('tail'); compactFigure(g, [head, tail]);
      return { g, head, tail };
    }
    const g = new THREE.Group(), big = kind === 'sheep' ? 1 : 1.9, c = warm(kind === 'sheep' ? 0xf4f0e6 : kind === 'ox' ? 0x8a5a3a : 0x8d8a90, 0.25);
    const body = add(g, new THREE.CapsuleGeometry(0.17 * big, 0.28 * big, 8, 16), c, 0, 0.38 * big, 0); body.rotation.x = Math.PI / 2;
    const head = new THREE.Group(); head.position.set(0, 0.5 * big, 0.27 * big); g.add(head); ball(head, 0.1 * big, c, 0, 0.03, 0.07 * big);
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add(g, new THREE.CylinderGeometry(0.03 * big, 0.03 * big, 0.3 * big, 8), warm(0x33261e), x * 0.09 * big, 0.15 * big, z * 0.15 * big);
    const tail = new THREE.Group(); tail.position.set(0, 0.45 * big, -0.3 * big); g.add(tail); ball(tail, 0.05 * big, c, 0, 0, 0);
    return { g, head, tail };
  }
  const beasts = [];
  function animal(part, kind, x, z, ry, scale, thingAt, graze = 0) {
    const a = animalModel(kind), A = ANIMALS[kind]; a.g.position.set(x, floor(x, z), z); a.g.rotation.y = ry; a.g.scale.setScalar(scale); root.add(a.g);
    const fig = figure(a.g, A.name, A.lines);
    const b = { ...a, kind, fig, x, z, graze, ph: R() * 6, joy: 0, pets: 0, thing: null };
    fig.talk = () => { say(fig, A.lines[b.pets % A.lines.length]); b.joy = 1.8; b.pets++; const p = fig.g.position; hearts?.(new THREE.Vector3(p.x, p.y + (kind === 'sheep' ? 0.9 : 1.5), p.z), 3); audio?.from?.('stalltier', fig.g, () => audio.animal(kind)); onThing?.('crib-pet', { kind, n: b.pets }); };
    const p = world(thingAt[0], thingAt[1]);
    b.thing = { x: p.x, z: p.z, see: world(x, z), w: 0.7, r: 0.95, lock: 'krippe', label: A.label, action: () => fig.talk() }; things.push(b.thing); beasts.push(b);
    parts[part].objs.push(a.g); parts[part].things.push(b.thing); parts[part].figs.push(fig);
    return b;
  }
  animal('donkey', 'donkey', -1.45, -1.2, 0.55, 1.05, [-1.55, 0.35]);
  animal('ox', 'ox', 1.68, -1.22, -0.22, 1.0, [1.6, 0.35]);
  const lambA = animal('sheep', 'sheep', -2.0, 1.55, 1.9, 1.05, [-1.75, 2.05], 0.55);
  const lambB = animal('flock', 'sheep', 2.0, 1.45, -2.1, 0.95, [1.75, 1.95], 0);
  animal('flock', 'sheep', 2.95, -0.2, -1.75, 0.72, [3.2, -0.2], 0);

  // ---------- Hindernisse, Geschichte ----------
  const solid = (x, z, r, part) => { const p = world(x, z), c = block(p.x, p.z, r, 'krippe'); if (part) parts[part].blocks.push(c); };
  for (let x = -2.1; x < 2.15; x += 0.42) solid(x, -2.1, 0.5);   // Rückwand (dicht an dicht, sonst steht man mit der Nase in den Brettern)
  for (const x of [-2.1, 2.1]) for (let z = -1.7; z < 0.2; z += 0.4) solid(x, z, 0.47);   // Seiten und Pfosten
  solid(0, -0.55, 0.75, 'manger'); solid(-1.25, -1.2, 0.9, 'donkey'); solid(1.35, -1.2, 0.95, 'ox');
  solid(lambA.x, lambA.z, 0.36, 'sheep'); solid(lambB.x, lambB.z, 0.36, 'flock');
  for (const p of [s1, s2]) solid(p.g.position.x, p.g.position.z, 0.34, p.id);
  const told = { n: 0, born: false };
  const sp = world(0, 1.35);
  const story = { x: sp.x, z: sp.z, see: world(0, 0), w: 2.2, r: 1.35, lock: 'krippe', label: '⭐ Weihnachtsgeschichte hören', action: () => { const of = told.born ? STORY.length : BEFORE, i = told.n % of; told.n++; audio?.silverBell?.(0.35); onThing?.('crib-story', { text: STORY[i], i: i + 1, of, born: told.born }); } };
  things.push(story);

  const center = world(0, 0);
  let near = false, animalT = 6;
  function update(t, dt) {
    if (!open) return;
    const d = Math.hypot(camera.position.x - center.x, camera.position.z - center.z);
    if (d > 60) return;
    const here = d < 9 && mode() === 'walk';
    if (d < 20 && told.born && mode() === 'walk') audio?.at?.('crib', center.x, center.z, 22, () => audio.carol(0.7));
    animalT -= dt; if (animalT < 0) { animalT = 8 + Math.random() * 12; const kind = ['sheep', 'ox', 'donkey'][(Math.random() * 3) | 0]; audio?.at?.('stall', center.x, center.z, 30, () => audio.animal(kind)); }   // die Tiere melden sich aus dem Stall
    if (d < 6.5 && !near && mode() === 'walk') { near = true; onThing?.('crib-visit', { born: told.born }); } else if (d > 14) near = false;
    star.rotation.z = Math.sin(t * 0.4) * 0.05; starGlow.material.opacity = 0.66 + Math.sin(t * 2.1) * 0.12; beam.material.opacity = beam2.material.opacity = 0.28 + Math.sin(t * 3.3) * 0.1;
    halo.material.opacity = 0.36 + Math.sin(t * 1.4) * 0.08; hearth.material.opacity = (parts.star.on ? 0.2 : 0.11) + Math.sin(t * 5.3) * 0.012;
    angel.position.y = 3.9 + Math.sin(t * 0.9) * 0.13; for (const { w, s } of wings) w.rotation.y = s * (0.08 + Math.sin(t * 2.2) * 0.26);
    maria.head.rotation.z = Math.sin(t * 0.5) * 0.025; josef.head.rotation.y = Math.sin(t * 0.33) * 0.1;
    s1.head.rotation.x = 0.05 + Math.sin(t * 0.7) * 0.05; s2.head.rotation.x = 0.04 + Math.sin(t * 0.8 + 2) * 0.05;
    for (const b of beasts) {
      b.joy = Math.max(0, b.joy - dt);
      const nod = b.joy > 0 ? Math.sin(b.joy * 9) * 0.16 - 0.06 : 0, rest = b.graze * (0.5 + 0.5 * Math.sin(t * 0.23 + b.ph)) ;
      b.head.rotation.x = rest + Math.sin(t * 0.9 + b.ph) * 0.06 + nod; b.head.rotation.y = Math.sin(t * 0.37 + b.ph * 2) * 0.16;
      if (b.tail) b.tail.rotation.z = Math.sin(t * (b.joy > 0 ? 9 : 1.7) + b.ph) * (b.joy > 0 ? 0.5 : 0.16);
    }
  }
  function setOpen(v) { open = v; root.visible = v; if (!v) near = false; }
  // Kalendertag (Dezember): was noch nicht da ist, ist unsichtbar, nicht ansprechbar, nicht anklickbar (Ebene 1) und steht nicht im Weg
  let day = 24;
  function setDay(d) {
    day = d;
    for (const s of STAGES) {
      const P = parts[s.key], on = d >= s.day; P.on = on;
      for (const o of P.objs) { o.visible = on; o.traverse((m) => m.layers.set(on ? 0 : 1)); }
      for (const o of [...P.things, ...P.blocks]) o.gone = !on;
      for (const f of P.figs) f.gone = !on;
    }
    if (told.born !== parts.child.on) { told.born = parts.child.on; told.n = 0; }
  }
  // Schneeball bei p: Tiere und Hirten beschweren sich freundlich
  function hit(p) {
    if (!open) return false;
    for (const f of figs) { if (f.gone) continue; const q = f.g.position; if (Math.hypot(p.x - q.x, p.z - q.z) < 0.55 && p.y > q.y && p.y < q.y + 1.7) { say(f, 'Pssst! Nicht so wild an der Krippe. 😊'); return true; } }
    return false;
  }
  update(0, 0.001);
  const front = world(0, 2.7);
  return {
    update, setOpen, setDay, hit, pick: picks,
    sign: { x: front.x, z: front.z, rotY: site.rot },
    place: { x: site.x, z: site.z, rot: site.rot },
    info: () => ({ open, day, born: told.born, parts: STAGES.filter((s) => parts[s.key].on).map((s) => s.key), visible: root.visible, x: site.x, z: site.z, rot: site.rot, story: { x: story.x, z: story.z, n: told.n }, animals: beasts.filter((b) => !b.thing.gone).map((b) => ({ kind: b.kind, pets: b.pets, x: b.thing.x, z: b.thing.z })), models: ['ox', 'donkey', 'sheep', 'baby', 'maria', 'josef', 'shepherd', 'shepherdess', 'angel'].filter(hasModel) }),
  };
}
