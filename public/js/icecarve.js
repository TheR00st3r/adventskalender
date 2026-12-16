// Eisskulpturen am Teich: eine kleine Schnitzecke am Ufer. Motiv wählen, an den leuchtenden Stellen zuschlagen (Antippen, Klick, E oder Leertaste),
// und Schlag für Schlag kommt die Figur aus dem Block. Die fertige Skulptur bleibt stehen (localStorage „icecarve“), bis man eine neue schnitzt.
// Der Platz wird ohne den Zufallsstrom der Welt gesucht; die Deko hat ihren eigenen Zufall (rand(seed)), Splitter und Funkeln nutzen Math.random.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic, softSnow, boxGeo } from './geom.js';

export const MOTIFS = [
  { id: 'star', emoji: '⭐', name: 'Stern', done: 'Dein Stern' },
  { id: 'swan', emoji: '🦢', name: 'Schwan', done: 'Dein Schwan' },
  { id: 'tree', emoji: '🎄', name: 'Tannenbaum', done: 'Dein Tannenbaum' },
  { id: 'deer', emoji: '🦌', name: 'Rentier', done: 'Dein Rentier' },
  { id: 'owl', emoji: '🦉', name: 'Eule', done: 'Deine Eule' },
  { id: 'heart', emoji: '❤️', name: 'Herz', done: 'Dein Herz' },
];
const BASE_Y = 0.46;                       // Höhe des Schneesockels
const BW = 1.2, BH = 1.44, BD = 0.8, NX = 5, NY = 6, NZ = 3;
// Schlagstellen auf dem Block (x quer, y ab Sockel), von oben nach unten im Zickzack: jedes Klötzchen gehört zur nächsten Stelle
const SPOTS = [[-0.34, 1.26], [0.34, 1.18], [0, 0.98], [-0.4, 0.78], [0.38, 0.68], [-0.08, 0.5], [-0.36, 0.2], [0.34, 0.18]];
const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---------- Figuren: je Motiv eine einzige Geometrie (Vertexfarben: Eis, Details etwas tiefer blau) ----------
const ICE = new THREE.Color(0xffffff), DEEP = new THREE.Color(0x5f9fe0);
function figureGeometry(id) {
  const parts = [], q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const add = (geo, { p = [0, 0, 0], r = [0, 0, 0], s = null, c = ICE } = {}) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), s ? new THREE.Vector3(...s) : one));
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g);
  };
  const ball = (r, o) => add(new THREE.SphereGeometry(r, 16, 12), o);
  const cone = (r, h, seg, o) => add(new THREE.ConeGeometry(r, h, seg), o);
  const rod = (a, b, r0, r1 = r0, c = ICE) => {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...A.addScaledVector(d, L / 2).toArray()); add(g, { c });
  };
  const slab = (shape, depth, o, bevel = 0.04) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, curveSegments: 12 }); g.translate(0, 0, -depth / 2); add(g, o); };
  const star = (R, r) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r : R; if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(Math.cos(a) * k, Math.sin(a) * k); } return s; };
  add(new THREE.CylinderGeometry(0.4, 0.46, 0.1, 8), { p: [0, 0.05, 0], s: [1, 1, 0.7] });   // Standplatte
  if (id === 'star') {
    rod([0, 0.08, 0], [0, 0.45, 0], 0.13, 0.07);
    slab(star(0.58, 0.26), 0.14, { p: [0, 0.86, 0] }, 0.07);
    slab(star(0.24, 0.11), 0.26, { p: [0, 0.86, 0], c: DEEP }, 0.03);
  } else if (id === 'heart') {
    rod([0, 0.08, 0], [0, 0.4, 0], 0.14, 0.08);
    const heart = (k) => { const s = new THREE.Shape(); s.moveTo(0, -0.46 * k); s.bezierCurveTo(-0.72 * k, -0.02 * k, -0.56 * k, 0.55 * k, 0, 0.22 * k); s.bezierCurveTo(0.56 * k, 0.55 * k, 0.72 * k, -0.02 * k, 0, -0.46 * k); return s; };
    slab(heart(1.05), 0.16, { p: [0, 0.82, 0] }, 0.08);
    slab(heart(0.5), 0.32, { p: [0, 0.84, 0], c: DEEP }, 0.03);
  } else if (id === 'tree') {
    rod([0, 0.08, 0], [0, 0.4, 0], 0.11, 0.09, DEEP);
    for (const [r, h, y] of [[0.5, 0.44, 0.52], [0.39, 0.4, 0.78], [0.28, 0.36, 1.03]]) cone(r, h, 9, { p: [0, y, 0], s: [1, 1, 0.75] });
    slab(star(0.14, 0.06), 0.05, { p: [0, 1.3, 0], c: DEEP }, 0.02);
    for (const [x, y, z] of [[-0.26, 0.4, 0.24], [0.2, 0.52, 0.26], [-0.08, 0.7, 0.24], [0.17, 0.86, 0.17], [-0.1, 1.02, 0.14]]) ball(0.045, { p: [x, y, z], c: DEEP });
  } else if (id === 'swan') {
    ball(0.34, { p: [0.08, 0.36, 0], s: [1.35, 0.8, 0.9] });
    const neck = new THREE.CatmullRomCurve3([[-0.24, 0.42, 0], [-0.46, 0.66, 0], [-0.36, 0.92, 0], [-0.18, 1.08, 0], [-0.24, 1.22, 0]].map((v) => new THREE.Vector3(...v)));
    add(new THREE.TubeGeometry(neck, 24, 0.085, 10));
    ball(0.12, { p: [-0.27, 1.22, 0], s: [1.15, 0.95, 0.9] });
    cone(0.055, 0.19, 8, { p: [-0.42, 1.17, 0], r: [0, 0, Math.PI / 2 + 0.35], c: DEEP });
    for (const z of [-0.07, 0.07]) ball(0.02, { p: [-0.31, 1.25, z * 1.45], c: DEEP });
    const wing = new THREE.Shape(); wing.moveTo(-0.22, 0); wing.quadraticCurveTo(0.02, 0.42, 0.56, 0.5); wing.lineTo(0.42, 0.35); wing.lineTo(0.52, 0.28); wing.lineTo(0.36, 0.18); wing.lineTo(0.42, 0.08); wing.quadraticCurveTo(0.12, -0.16, -0.22, 0);
    for (const s of [-1, 1]) slab(wing, 0.05, { p: [0, 0.46, s * 0.27], r: [s * 0.28, -s * 0.08, 0] }, 0.025);
    cone(0.14, 0.34, 8, { p: [0.56, 0.5, 0], r: [0, 0, -0.9], s: [1, 1, 0.6] });
  } else if (id === 'deer') {
    ball(0.27, { p: [0.08, 0.6, 0], s: [1.4, 0.88, 0.85] });
    for (const x of [-0.17, 0.32]) for (const z of [-0.13, 0.13]) rod([x + (x > 0 ? 0.04 : -0.03), 0.08, z], [x, 0.56, z * 0.85], 0.042, 0.065);
    rod([-0.2, 0.66, 0], [-0.36, 0.96, 0], 0.13, 0.085);
    ball(0.13, { p: [-0.39, 1.0, 0], s: [1.15, 1, 0.9] });
    ball(0.085, { p: [-0.52, 0.95, 0], s: [1.25, 0.9, 0.9] });
    ball(0.035, { p: [-0.62, 0.97, 0], c: DEEP });
    for (const s of [-1, 1]) {
      ball(0.02, { p: [-0.44, 1.04, s * 0.11], c: DEEP });
      cone(0.045, 0.14, 8, { p: [-0.32, 1.07, s * 0.13], r: [s * 0.9, 0, -0.5] });
      rod([-0.37, 1.09, s * 0.06], [-0.26, 1.3, s * 0.2], 0.03, 0.024); rod([-0.26, 1.3, s * 0.2], [-0.29, 1.43, s * 0.29], 0.024, 0.014);
      rod([-0.31, 1.2, s * 0.13], [-0.45, 1.31, s * 0.18], 0.022, 0.012); rod([-0.26, 1.3, s * 0.2], [-0.1, 1.38, s * 0.24], 0.022, 0.012);
    }
    cone(0.07, 0.16, 8, { p: [0.48, 0.68, 0], r: [0, 0, -1.0] });
  } else {   // Eule
    ball(0.36, { p: [0, 0.52, 0], s: [1, 1.22, 0.82] });
    ball(0.31, { p: [0, 0.98, 0.01], s: [1.08, 0.9, 0.86] });
    for (const s of [-1, 1]) {
      cone(0.09, 0.22, 6, { p: [s * 0.23, 1.25, 0], r: [0, 0, -s * 0.45] });
      add(new THREE.TorusGeometry(0.11, 0.028, 8, 20), { p: [s * 0.13, 1.02, 0.25], r: [0, s * 0.25, 0] });
      ball(0.05, { p: [s * 0.13, 1.02, 0.265], c: DEEP });
      ball(0.2, { p: [s * 0.34, 0.54, -0.02], r: [0, 0, s * 0.22], s: [0.5, 1.5, 0.9], c: ICE });
      for (const t of [-0.05, 0.05]) ball(0.045, { p: [s * 0.14 + t, 0.12, 0.24], s: [0.8, 0.7, 1.4], c: DEEP });
    }
    cone(0.055, 0.14, 6, { p: [0, 0.92, 0.29], r: [Math.PI - 0.5, 0, 0], c: DEEP });
    for (const [x, y] of [[-0.1, 0.66], [0.1, 0.66], [0, 0.55], [-0.14, 0.45], [0.14, 0.45], [0, 0.34]]) ball(0.036, { p: [x, y, 0.285 - Math.abs(x) * 0.12 - Math.abs(y - 0.52) * 0.16], s: [1.2, 0.7, 0.5], c: DEEP });
  }
  const merged = mergeGeometries(parts, false); merged.computeBoundingSphere(); return merged;
}

function iceMaterial() {
  const m = new THREE.MeshPhongMaterial({ color: 0xa9d8ff, specular: 0xffffff, shininess: 150, emissive: 0x0f3258, vertexColors: true, transparent: true, opacity: 0.74, depthWrite: false });
  m.onBeforeCompile = (sh) => {   // heller Rand wie bei klarem Eis: wo man flach auf die Fläche schaut, wird sie dichter und leuchtet kühl
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n{ float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2); gl_FragColor.rgb += vec3(0.35, 0.68, 1.0) * rim * 0.75; gl_FragColor.a = mix(gl_FragColor.a, 1.0, rim); }');
  };
  return m;
}

export function createIceCarving({ scene, camera, player, things, playerBlockers, figBlockers, audio, puff, glowTex, softTex, heightAt, pond, benchA, free, clearArea, onThing, setPrompt, canStart, onStart }) {
  // ---- Platz am Ufer suchen: links oder rechts neben der Schlittschuhbank; Blick (face) vom Betrachter her, frei von Wegen, Bäumen und anderen Dingen ----
  let site = null;
  for (const off of [2.5, 2.9, 2.2, 3.4]) {
    for (const d of [0.72, -0.72, 0.9, -0.9, 1.08, -1.08, 1.26, -1.26, 1.45, -1.45, 0.58, -0.58]) {
      const a = benchA + d, ox = Math.cos(a), oz = Math.sin(a), R = pond.r + off, x = pond.x0 + ox * R, z = pond.z0 + oz * R;
      if (!free(x, z, 1.5)) continue;
      // Betrachter: am liebsten an Land (außen, Teich im Hintergrund), sonst schräg bzw. vom Eis her
      for (const turn of [0, 0.5, -0.5, 1.0, -1.0, Math.PI, Math.PI - 0.6, Math.PI + 0.6]) {
        const fx = Math.cos(a + turn), fz = Math.sin(a + turn);
        if ([1.6, 2.6, 3.8].every((k) => free(x + fx * k, z + fz * k, 0.5, true))) { site = { x, z, fx, fz }; break; }
      }
      if (site) break;
    }
    if (site) break;
  }
  if (!site) { const a = benchA + 0.8, R = pond.r + 2.4; site = { x: pond.x0 + Math.cos(a) * R, z: pond.z0 + Math.sin(a) * R, fx: Math.cos(a), fz: Math.sin(a) }; console.warn('Eisschnitzerei: kein freier Platz, Notplatz am Ufer'); }
  const { x: SX, z: SZ, fx, fz } = site, rx = fz, rz = -fx, face = Math.atan2(fx, fz), gy = heightAt(SX, SZ);
  const at = (right, front) => ({ x: SX + rx * right + fx * front, z: SZ + rz * right + fz * front });
  clearArea?.(SX, SZ, 1.8);

  // ---- Ecke: Schneesockel, Werkbank mit Schnitzeisen, Schild, zwei Reserveblöcke, zwei Windlichter ----
  const rnd = rand(1206), root = new THREE.Group(); root.position.set(SX, gy, SZ); root.rotation.y = face; scene.add(root);
  {
    const deco = new THREE.Group(); root.add(deco);
    const lam = (c, extra) => new THREE.MeshLambertMaterial({ color: c, ...extra }), wood = lam(0x8a5a2a), dark = lam(0x5e3b1c), snow = softSnow(lam(0xf6f9ff)), steel = lam(0xaab4c4);
    const mesh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); deco.add(o); return o; };
    const box = (w, h, d, m, x, y, z) => mesh(boxGeo(w, h, d, m), m, x, y, z);
    mesh(new THREE.CylinderGeometry(0.72, 0.86, BASE_Y, 12), snow, 0, BASE_Y / 2, 0);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.283, s = mesh(new THREE.SphereGeometry(0.12 + rnd() * 0.12, 8, 6), snow, Math.cos(a) * 0.82, 0.04, Math.sin(a) * 0.82); s.scale.y = 0.55; }
    // Werkbank links
    box(0.9, 0.07, 0.46, wood, -1.55, 0.7, -0.1); for (const [x, z] of [[-1.92, -0.28], [-1.18, -0.28], [-1.92, 0.08], [-1.18, 0.08]]) box(0.07, 0.68, 0.07, dark, x, 0.34, z);
    for (let i = 0; i < 4; i++) { const x = -1.85 + i * 0.17; box(0.045, 0.045, 0.14, dark, x, 0.76, 0.02); box(0.025, 0.02, 0.17, steel, x, 0.755, -0.14); }
    mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.17, 10), wood, -1.2, 0.8, -0.08).rotation.z = Math.PI / 2; box(0.035, 0.035, 0.24, dark, -1.2, 0.78, 0.08);   // Klopfholz
    // Schild rechts
    box(0.08, 1.15, 0.08, dark, 1.5, 0.57, -0.4); box(1.0, 0.34, 0.05, wood, 1.5, 1.12, -0.4); box(1.04, 0.05, 0.1, snow, 1.5, 1.315, -0.4);
    for (const x of [-0.78, 0.78]) { box(0.14, 0.04, 0.14, dark, x, 0.02, 0.72); box(0.14, 0.03, 0.14, dark, x, 0.235, 0.72); mesh(new THREE.ConeGeometry(0.11, 0.08, 4), dark, x, 0.29, 0.72).rotation.y = Math.PI / 4; }   // Windlichter
    mergeStatic(deco);
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb95a).multiplyScalar(1.7) });
    root.add(new THREE.Mesh(mergeGeometries([-0.78, 0.78].map((x) => new THREE.BoxGeometry(0.09, 0.18, 0.09).translate(x, 0.13, 0.72)), false), flame));
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 168; const g = cv.getContext('2d');
    g.fillStyle = '#4d3320'; g.fillRect(0, 0, 512, 168); g.strokeStyle = '#9fd8ff'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 152);
    g.fillStyle = '#eaf6ff'; g.font = 'bold 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Eisschnitzerei', 256, 88);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.31), new THREE.MeshBasicMaterial({ map: tex, color: 0xcfcfcf })); sign.position.set(1.5, 1.12, -0.345); root.add(sign);
    const spare = mergeGeometries([[1.28, 0.2, 0.3, 0.46, 0.4, 0.4, 0.3], [1.75, 0.16, 0.12, 0.34, 0.32, 0.36, -0.4], [1.4, 0.52, 0.27, 0.3, 0.24, 0.3, 0.8]].map(([x, y, z, w, h, d, r]) => new THREE.BoxGeometry(w, h, d).rotateY(r).translate(x, y, z)), false);
    root.add(new THREE.Mesh(spare, new THREE.MeshPhongMaterial({ color: 0xc4e6ff, specular: 0xffffff, shininess: 120, emissive: 0x123a62, transparent: true, opacity: 0.72 })));
  }
  const halo = (color, w, h, op, y) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(w, h, 1); s.position.set(0, y, -0.35); root.add(s); return s; };
  const glowDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: softTex(), color: 0x5aa8ff, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending }));
  glowDisc.rotation.x = -Math.PI / 2; glowDisc.position.y = 0.06; root.add(glowDisc);
  const aura = halo(0x6fb8ff, 2.1, 2.4, 0.16, BASE_Y + 0.8);

  // ---- Figur: erst unsichtbar in die Tiefe schreiben, dann durchscheinend zeichnen – so sieht man nur die Vorderflächen, nicht das Innenleben ----
  const fig = new THREE.Group(); fig.position.y = BASE_Y; fig.visible = false; root.add(fig);
  const depthMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })), iceMesh = new THREE.Mesh(depthMesh.geometry, iceMaterial());
  depthMesh.renderOrder = 1; iceMesh.renderOrder = 2; fig.add(depthMesh, iceMesh);
  const glints = [0, 1].map(() => { const p = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowTex(), color: 0xffffff, size: 0.13, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); p.renderOrder = 4; fig.add(p); return p; });
  const geos = new Map();
  function showFigure(id) {
    if (!geos.has(id)) geos.set(id, figureGeometry(id));
    const g = geos.get(id); depthMesh.geometry = iceMesh.geometry = g;
    const pos = g.attributes.position, nrm = g.attributes.normal, seed = rand(77 + MOTIFS.findIndex((m) => m.id === id));
    for (const p of glints) {   // Funkelpunkte dicht über der Oberfläche
      const a = []; for (let i = 0; i < 12; i++) { const k = (seed() * pos.count) | 0; a.push(pos.getX(k) + nrm.getX(k) * 0.02, pos.getY(k) + nrm.getY(k) * 0.02, pos.getZ(k) + nrm.getZ(k) * 0.02); }
      p.geometry.dispose(); p.geometry = new THREE.BufferGeometry(); p.geometry.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    }
    fig.visible = true;
  }

  // ---- Eisblock aus Klötzchen (eine Instanz-Zeichnung) und fliegende Splitter ----
  const NC = NX * NY * NZ, cw = BW / NX, ch = BH / NY, cd = BD / NZ;
  const block = new THREE.InstancedMesh(new THREE.BoxGeometry(cw, ch, cd), new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff, shininess: 90, emissive: 0x2b587f, transparent: true, opacity: 0.95 }), NC);
  block.position.y = BASE_Y; block.renderOrder = 3; block.visible = false; block.frustumCulled = false; root.add(block);
  const cells = [], _o = new THREE.Object3D(), _c = new THREE.Color();
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) {
    const x = -BW / 2 + cw * (i + 0.5), y = ch * (j + 0.5), z = -BD / 2 + cd * (k + 0.5);
    let g = 0, best = 1e9; SPOTS.forEach(([sx, sy], n) => { const d = Math.hypot(sx - x, sy - y); if (d < best) { best = d; g = n; } });
    block.setColorAt(cells.length, _c.setHSL(0.57, 0.65, 0.72 + rnd() * 0.16)); cells.push({ x, y, z, g, tilt: (rnd() - 0.5) * 0.05, s: 0.97 + rnd() * 0.05 });
  }
  function paintBlock(hits) {   // alle Klötzchen, deren Stelle schon geschlagen ist, sind weg
    cells.forEach((c, n) => { _o.position.set(c.x, c.y, c.z); _o.rotation.set(0, c.tilt, c.tilt); _o.scale.setScalar(c.g < hits ? 0 : c.s); _o.updateMatrix(); block.setMatrixAt(n, _o.matrix); });
    block.instanceMatrix.needsUpdate = true;
  }
  const NS = 90, chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.9 }), NS), flying = [];
  for (let i = 0; i < NS; i++) flying.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, r: 0 });
  chips.frustumCulled = false; chips.visible = false; chips.position.y = BASE_Y; root.add(chips);
  let chipI = 0;
  function spray(x, y, z, n) {
    for (let k = 0; k < n; k++) { const f = flying[chipI++ % NS]; f.p.set(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.2); f.v.set((Math.random() - 0.5) * 2.6, 0.6 + Math.random() * 2.2, 0.4 + Math.random() * 1.8); f.life = 0.8 + Math.random() * 0.5; f.r = Math.random() * 6; }
    chips.visible = true;
  }
  function updateChips(dt) {
    if (!chips.visible) return;
    let any = false;
    flying.forEach((f, i) => {
      if (f.life > 0) { f.life -= dt; f.v.y -= 7 * dt; f.p.addScaledVector(f.v, dt); if (f.p.y < -BASE_Y + 0.05) { f.p.y = -BASE_Y + 0.05; f.v.set(0, 0, 0); } any = true; }
      _o.position.copy(f.p); _o.rotation.set(f.r + f.life * 9, f.r, f.life * 7); _o.scale.setScalar(f.life > 0 ? Math.min(1, f.life * 2.5) : 0); _o.updateMatrix(); chips.setMatrixAt(i, _o.matrix);
    });
    chips.instanceMatrix.needsUpdate = true; chips.visible = any;
  }

  // ---- Gespeicherte Skulptur ----
  let saved = null;
  try { const s = JSON.parse(localStorage.getItem('icecarve') || 'null'); if (s && MOTIFS.some((m) => m.id === s.m)) saved = { m: s.m, t: +s.t || 0, n: s.n | 0 }; } catch { /* egal */ }
  const thing = { x: at(0, 0.7).x, z: at(0, 0.7).z, see: { x: SX, z: SZ }, w: 1.1, r: 2.8, label: '', action: () => start() };
  things.push(thing);
  playerBlockers.push({ x: SX, z: SZ, r: 1.05 }, { ...at(-1.55, -0.1), r: 0.6 }, { ...at(1.5, 0.05), r: 0.6 });
  figBlockers.push({ x: SX, z: SZ, r: 1.2 });
  const S = { on: false, phase: 'off', motif: null, hits: 0, t: 0, cool: 0, wobble: 0 };
  function rest() {   // Zustand ohne Spiel: die gespeicherte Skulptur, sonst der unberührte Block
    thing.label = saved ? '🧊 Neue Skulptur schnitzen' : '🧊 Eisskulptur schnitzen';
    if (saved) { showFigure(saved.m); block.visible = false; } else { fig.visible = false; block.visible = true; paintBlock(0); }
  }
  rest();

  // ---- Oberfläche ----
  const $ = (id) => document.getElementById(id);
  const hud = $('ic-hud'), status = $('ic-status'), motifBox = $('ic-motifs'), spot = $('ic-spot'), btnHit = $('ic-hit'), btnNew = $('ic-new'), btnOk = $('ic-ok');
  for (const [i, m] of MOTIFS.entries()) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.m = m.id; b.innerHTML = '<span>' + m.emoji + '</span>' + m.name; b.title = m.name + ' (' + (i + 1) + ')';
    b.addEventListener('click', () => choose(m.id)); motifBox?.append(b);
  }
  // pointerdown statt click: reagiert sofort; click mit detail 0 = Tastatur auf dem Knopf
  for (const el of [spot, btnHit]) { el?.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(); }); el?.addEventListener('click', (e) => { if (!e.detail) hit(); }); }
  btnNew?.addEventListener('click', () => pickPhase()); btnOk?.addEventListener('click', () => stop()); $('ic-exit')?.addEventListener('click', () => stop());
  function paint(text) {
    if (!hud) return;
    status.textContent = text; motifBox.hidden = S.phase !== 'pick'; btnHit.hidden = S.phase !== 'carve'; btnNew.hidden = btnOk.hidden = S.phase !== 'done'; spot.hidden = S.phase !== 'carve';
    hud.dataset.phase = S.phase;
  }
  function pickPhase() { S.phase = 'pick'; S.t = 0; S.hits = 0; rest(); paint(saved ? 'Welches Motiv soll es diesmal werden? Die alte Skulptur macht dann Platz.' : 'Welches Motiv soll aus dem Eis kommen?'); }
  function choose(id) {
    if (!S.on || S.phase !== 'pick' || !MOTIFS.some((m) => m.id === id)) return false;
    S.motif = id; S.hits = 0; S.phase = 'carve'; S.t = 0; S.cool = 0.25; const hint = $('toast'); if (hint) hint.hidden = true;   // der Bedienhinweis soll die oberste Schlagstelle nicht verdecken
    showFigure(id); block.visible = true; paintBlock(0);
    audio?.iceChip?.(0); paint('Schlag auf die leuchtende Stelle! (1 von ' + SPOTS.length + ')'); return true;
  }
  function hit() {
    if (!S.on || S.phase !== 'carve' || S.cool > 0) return false;
    const [sx, sy] = SPOTS[S.hits]; S.hits++; S.cool = 0.16; S.wobble = 0.25;
    paintBlock(S.hits); spray(sx, sy, BD / 2 - 0.1, 14); audio?.iceChip?.(S.hits / SPOTS.length);
    if (S.hits < SPOTS.length) paint((S.hits === SPOTS.length - 1 ? 'Noch ein letzter Schlag!' : S.hits >= SPOTS.length / 2 ? 'Man erkennt schon etwas …' : 'Weiter so!') + ' (' + (S.hits + 1) + ' von ' + SPOTS.length + ')');
    else finish();
    return true;
  }
  function finish() {
    const m = MOTIFS.find((x) => x.id === S.motif);
    saved = { m: m.id, t: Date.now(), n: (saved?.n || 0) + 1 };
    try { localStorage.setItem('icecarve', JSON.stringify(saved)); } catch { /* egal */ }
    S.phase = 'done'; S.t = 0; block.visible = false; thing.label = '🧊 Neue Skulptur schnitzen';
    spray(0, 0.7, 0.2, 40); audio?.iceDone?.(); const w = at(0, 0.2); puff(new THREE.Vector3(w.x, gy + BASE_Y + 0.8, w.z), 10);
    paint('Fertig! ' + m.done + ' aus Eis bleibt hier stehen. ✨');
    onThing?.('carve-done', { motif: m.id, name: m.name, done: m.done, emoji: m.emoji, n: saved.n });
  }

  // ---- Kamera: die Ecke so ins Bild rücken, dass sie über der Bedienleiste ganz sichtbar ist ----
  const goal = new THREE.Vector3(), look = new THREE.Vector3();
  function poseCamera(dt) {
    const W = innerWidth, H = innerHeight, top = Math.min(120, H * 0.16), bottom = Math.max(top + 120, hud ? hud.getBoundingClientRect().top - 8 : H * 0.7), fh = bottom - top;
    const tan = Math.tan(camera.fov * Math.PI / 360), d = Math.max(2.8, Math.min(4.4, Math.max(1.75 / (2 * tan * fh / H), 1.5 / (2 * tan * camera.aspect))));
    const sway = S.phase === 'done' ? Math.sin(S.t * 0.7) * 0.38 : 0, cx = Math.cos(sway), sx = Math.sin(sway), dx = fx * cx + rx * sx, dz = fz * cx + rz * sx;
    look.set(SX, gy + BASE_Y + 0.66, SZ); goal.set(SX + dx * d, look.y + 0.3 + d * 0.08, SZ + dz * d);
    camera.position.lerp(goal, 1 - Math.exp(-dt * 7)); camera.lookAt(look);
    camera.setViewOffset(W, H, 0, Math.round(H / 2 - (top + bottom) / 2), W, H);
  }
  const proj = new THREE.Vector3();
  function placeSpot() {
    if (S.phase !== 'carve' || !spot) return;
    const [sx, sy] = SPOTS[S.hits], p = at(sx, BD / 2 + 0.02); proj.set(p.x, gy + BASE_Y + sy, p.z).project(camera);
    spot.style.left = ((proj.x + 1) / 2 * innerWidth) + 'px'; spot.style.top = ((1 - proj.y) / 2 * innerHeight) + 'px';
  }

  function update(dt, blocked) {
    if (!S.on) return;
    S.t += blocked ? 0 : dt; S.cool = Math.max(0, S.cool - dt);
    poseCamera(dt); camera.updateMatrixWorld(); placeSpot();
    if (S.phase === 'done' && S.t > 20) stop();
  }
  function tick(t, dt) {   // jedes Bild, auch ohne Spiel: Funkeln, Splitter, Wackeln des Blocks
    if (fig.visible) glints.forEach((p, i) => { const k = Math.max(0, Math.sin(t * 2.1 + i * Math.PI) ** 3); p.material.opacity = block.visible ? 0 : k * 0.9; p.material.size = 0.07 + k * 0.09; });
    aura.material.opacity = 0.14 + Math.sin(t * 1.3) * 0.025;
    if (S.wobble > 0) { S.wobble = Math.max(0, S.wobble - dt); block.rotation.z = Math.sin(S.wobble * 60) * 0.03 * S.wobble * 4; } else block.rotation.z = 0;
    updateChips(dt);
  }
  function start() {
    if (S.on || !canStart()) return false;
    onStart(); document.exitPointerLock?.(); S.on = true; document.body.classList.add('carving'); if (hud) hud.hidden = false;
    const v = at(0, 2.3); player.x = v.x; player.z = v.z; player.yaw = face; player.pitch = -0.2; player.vx = player.vz = 0; player.jy = player.vy = player.lay = 0;
    setPrompt(null); pickPhase(); audio?.pop?.(); onThing?.('carve-start', { has: !!saved }); return true;
  }
  function stop(quiet = false) {
    if (!S.on) return;
    const done = S.phase === 'done'; S.on = false; S.phase = 'off'; document.body.classList.remove('carving'); if (hud) hud.hidden = true; if (spot) spot.hidden = true;
    camera.clearViewOffset(); rest();
    if (!quiet && !done) onThing?.('carve-quit');
  }
  // Tasten, solange geschnitzt wird; true = verbraucht
  function key(code, repeat) {
    if (code === 'Escape' || code === 'KeyB') { stop(); return true; }
    if (S.phase === 'pick' && /^Digit[1-6]$/.test(code)) { choose(MOTIFS[+code[5] - 1].id); return true; }
    if (S.phase === 'carve' && (code === 'KeyE' || code === 'Space' || code === 'Enter')) { if (!repeat) hit(); return true; }
    return code === 'KeyE' || code === 'Space';
  }
  return {
    get on() { return S.on; }, start, stop, update, tick, key,
    place: { x: SX, z: SZ, fx, fz },
    info: () => ({ on: S.on, phase: S.phase, motif: S.motif, hits: S.hits, spots: SPOTS.length, saved: saved ? { ...saved } : null, figure: fig.visible, block: block.visible, x: SX, z: SZ, fx, fz, view: at(0, 2.3), face, label: thing.label }),
    choose, hit,
  };
}
