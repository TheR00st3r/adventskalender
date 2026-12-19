// Der Schneetroll Brummel wohnt hinten in der Gletscherhöhle: weiches Fell (Schalen-Fell: mehrere leicht aufgeblähte, ausgestanzte Hüllen),
// kleine Teestube mit Kessel und Tassen. Ablauf: begrüßen → Tee trinken → (fünf Lichtwesen am Weg berührt) Geschenk → kraulen.
// Ereignisse (Album): troll, trolltea, trollgift. Fortschritt in localStorage 'troll'.
import * as THREE from 'three';

const SHELLS = 7;
let _noise; const noiseTex = () => _noise ||= (() => {   // Fellhärchen: viele helle Punkte auf dunklem Grund, die Schalen stanzen sie aus
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'lighten';
  let s = 12345; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {   // Haarbüschel: weiche Punkte unterschiedlicher Höhe; mit steigender Schale bleiben nur die hohen, schmaler werdenden übrig (spitz auslaufende, unterschiedlich lange Strähnen)
    const x = r() * 256, y = r() * 256, R = 2 + r() * 2.6, v = 105 + r() * 150 | 0;
    for (const [dx, dy] of [[0, 0], [-256, 0], [256, 0], [0, -256], [0, 256]]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); q.addColorStop(0, `rgb(${v},${v},${v})`); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(x + dx - R, y + dy - R, 2 * R, 2 * R); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
let _mot; const mottleTex = () => _mot ||= (() => {   // Fellzeichnung: weiche dunkle und helle Flecken, dazu feine Strähnen (jede Schale zeigt dasselbe Muster, so bleibt es beim Fell stehen)
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 128, 128);
  let s = 777; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const x = r() * 128, y = r() * 128, R = 6 + r() * 16, v = r() < 0.55 ? 185 : 255; for (const [dx, dy] of [[0, 0], [-128, 0], [128, 0], [0, -128], [0, 128]]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); q.addColorStop(0, `rgba(${v},${v},${v},0.3)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } }
  for (let i = 0; i < 900; i++) { const v = r() < 0.5 ? 150 + r() * 40 : 225 + r() * 30; g.strokeStyle = `rgba(${v},${v},${v},0.35)`; g.lineWidth = 0.8; const x = r() * 128, y = r() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 3 + r() * 5); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const _mats = {}, shells = [];   // shells: alle Haar-Hüllen, nur in der Nähe sichtbar (Bildrate)
const shellMat = (color, k, len) => _mats[color + '_' + k + '_' + len] ||= (() => {   // k 0 = Haut, bis 1 = Haarspitzen
  const m = new THREE.MeshLambertMaterial({ map: mottleTex(), color: new THREE.Color(color).multiplyScalar((0.92 + 0.25 * k) * 1.2), emissive: new THREE.Color(color).multiplyScalar(0.3), alphaMap: k ? noiseTex() : null, alphaTest: k ? 0.12 + 0.5 * k : 0 });
  if (k) { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normal * ${(len * k).toFixed(4)} + vec3(0.0, -${(len * k * k * 0.9).toFixed(4)}, 0.0);`); }; m.customProgramCacheKey = () => 'fur' + k + '_' + len; }
  return m;
})();
export function fur(parent, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, uv = 5, len = 0.11, reg = shells) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.set(sx, sy, sz);
  const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * uv * 2, u.getY(i) * uv);
  for (let k = 0; k <= SHELLS; k++) { const m = new THREE.Mesh(geo, shellMat(color, k / SHELLS, len)); g.add(m); if (k) reg.push(m); }
  parent.add(g); return g;
}
const smooth = (parent, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, extra = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, ...extra })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m; };
const sph = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);

export function createSnowTroll({ parent, x, y, z, face, player, playerBlockers, things, audio, hearts, onThing, toast, glowTex, wisps, out = { x: 0, z: 1 } }) {
  const root = new THREE.Group(); root.position.set(x, y, z); parent.add(root);
  const yaw0 = Math.atan2(face.x - x, face.z - z);
  const T = new THREE.Group(); root.add(T); T.rotation.y = yaw0;
    // ---- Körper: gedrungener, leicht gebeugter Eistroll mit langem, hängendem Zottelfell, blauer Gletscherhaut im Gesicht, Eiskristallen und Hauern ----
  const FUR = 0xd2e4f4, LIGHT = 0xf4fbff, SKIN = 0x86bde0, ICE = 0xcdefff;
  const hunch = new THREE.Group(); hunch.rotation.x = 0.16; T.add(hunch);
  const body = fur(hunch, sph(0.62), FUR, 0, 0.72, -0.04, 1.1, 1.05, 0.95, 5, 0.16);
  fur(hunch, sph(0.45), LIGHT, 0, 0.6, 0.3, 1, 1.15, 0.6, 4, 0.12);   // heller Zottelbauch
  fur(hunch, sph(0.42), FUR, 0, 1.12, -0.38, 1.4, 0.9, 0.8, 5, 0.18);   // Buckel mit langem Rückenfell
  for (const [cx, cz, h, r] of [[-0.22, -0.55, 0.55, 0.1], [0.18, -0.6, 0.7, 0.12], [0.0, -0.48, 0.45, 0.08], [-0.5, -0.1, 0.5, 0.09], [0.52, -0.12, 0.45, 0.08]]) {   // Eiskristalle auf Rücken und Schultern
    const c = smooth(hunch, new THREE.ConeGeometry(r, h, 6), ICE, cx, 1.4 + h * 0.25, cz, 1, 1, 1, { emissive: 0x3a86c0, emissiveIntensity: 0.9 }); c.rotation.set(-0.25 + cz * 0.2, 0, -cx * 0.8);
  }
  const head = new THREE.Group(); head.position.set(0, 1.28, 0.3); hunch.add(head);   // Kopf sitzt tief und vorn zwischen den Schultern
  fur(head, sph(0.42), FUR, 0, 0.02, -0.04, 1.3, 0.88, 1, 5, 0.15);
  fur(head, sph(0.3), FUR, 0, 0.36, -0.02, 1.2, 0.6, 0.9, 4, 0.2);   // zottelige Mähne über der Stirn
  smooth(head, sph(0.3, 20, 14), SKIN, 0, -0.04, 0.22, 1.15, 0.85, 0.7, { emissive: 0x1d4a70, emissiveIntensity: 0.5 });   // nackte, blaue Gesichtsfläche
  smooth(head, new THREE.BoxGeometry(0.62, 0.1, 0.16), 0x6aa6cf, 0, 0.17, 0.34, 1, 1, 1, { emissive: 0x1d4a70, emissiveIntensity: 0.4 }).rotation.x = -0.15;   // Stirnwulst
  for (const s of [-1, 1]) {
    const ear = smooth(head, new THREE.ConeGeometry(0.13, 0.5, 8), FUR, s * 0.52, 0.12, -0.02, 1, 1, 0.45); ear.rotation.z = -s * 1.25; ear.rotation.y = s * 0.2;   // lange spitze Ohren
    smooth(head, new THREE.ConeGeometry(0.07, 0.4, 8), SKIN, s * 0.5, 0.1, 0.0, 1, 1, 0.3).rotation.z = -s * 1.25;
    smooth(head, new THREE.ConeGeometry(0.07, 0.34, 6), ICE, s * 0.22, 0.52, 0.08, 1, 1, 1, { emissive: 0x3a86c0 }).rotation.z = -s * 0.35;   // Eishörner
  }
  const eyes = [];
  for (const s of [-1, 1]) {
    smooth(head, sph(0.1, 16, 12), 0xeaffff, s * 0.17, 0.07, 0.4, 1, 1, 0.55, { emissive: 0x9ae8ff, emissiveIntensity: 1 });   // große, leuchtende Augen
    const e = smooth(head, sph(0.05, 12, 8), 0x0b1424, s * 0.17, 0.065, 0.45, 1, 1.2, 0.5); eyes.push(e);
    smooth(head, sph(0.017, 8, 6), 0xffffff, s * 0.185, 0.1, 0.48, 1, 1, 1, { emissive: 0xffffff });
  }
  smooth(head, sph(0.13, 16, 12), 0x5b9ccb, 0, -0.07, 0.5, 1.15, 0.95, 1, { emissive: 0x1d4a70, emissiveIntensity: 0.6 });   // dicke Eisknollennase
  const mouth = smooth(head, new THREE.TorusGeometry(0.13, 0.017, 6, 16, Math.PI), 0x1c2a40, 0, -0.15, 0.46, 1.2, 1, 1); mouth.rotation.z = Math.PI;
  for (const s of [-1, 1]) smooth(head, new THREE.ConeGeometry(0.035, 0.12, 6), 0xf6f6ea, s * 0.11, -0.17, 0.5, 1, 1, 1).rotation.x = Math.PI * 0.95;   // zwei kleine Hauer
  // Schal
  const scarf = smooth(hunch, new THREE.TorusGeometry(0.4, 0.09, 10, 22), 0xc23a3a, 0, 0.97, 0.14, 1.1, 1, 0.9); scarf.rotation.x = Math.PI / 2 - 0.2;
  smooth(hunch, new THREE.BoxGeometry(0.15, 0.44, 0.06), 0xc23a3a, 0.22, 0.82, 0.42, 1, 1, 1).rotation.z = 0.15;
  // lange Arme mit großen Pranken, breite Füße
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.52, 1.02, 0.04); hunch.add(a); fur(hunch, sph(0.3), FUR, s * 0.5, 1.0, 0.0, 1, 0.95, 1, 4, 0.14); a.rotation.x = -0.28; fur(a, sph(0.2), FUR, s * 0.09, -0.27, 0.05, 1.1, 1.8, 1.1, 4, 0.14); fur(a, sph(0.2), LIGHT, s * 0.1, -0.64, 0.1, 1.15, 0.95, 1.1, 3, 0.12); for (const k of [-1, 0, 1]) smooth(a, new THREE.ConeGeometry(0.03, 0.12, 5), ICE, s * 0.1 + k * 0.08, -0.82, 0.2, 1, 1, 1, { emissive: 0x3a86c0 }).rotation.x = Math.PI * 0.8; a.rotation.z = s * 0.05; return a; });
  for (const s of [-1, 1]) fur(T, sph(0.26), FUR, s * 0.32, 0.14, 0.18, 1, 0.6, 1.4, 3, 0.1);
  T.scale.setScalar(1.18);

  // ---- Teestube: Teppich, Tischchen, Kessel, zwei Tassen, Laterne ----
  const dir = new THREE.Vector3(Math.sin(yaw0), 0, Math.cos(yaw0)), set = new THREE.Group(); set.position.copy(dir).multiplyScalar(1.45); root.add(set);
  smooth(set, new THREE.CylinderGeometry(1.15, 1.15, 0.03, 28), 0x8a2f3a, 0, 0.02, 0, 1, 1, 1);
  smooth(set, new THREE.TorusGeometry(1.0, 0.03, 6, 28), 0xe8c872, 0, 0.04, 0, 1, 1, 1).rotation.x = Math.PI / 2;
  smooth(set, new THREE.CylinderGeometry(0.38, 0.34, 0.03, 18), 0x7a5432, 0, 0.42, 0, 1, 1, 1);
  smooth(set, new THREE.CylinderGeometry(0.05, 0.07, 0.4, 8), 0x7a5432, 0, 0.22, 0, 1, 1, 1);
  const kettle = smooth(set, new THREE.SphereGeometry(0.15, 14, 10), 0xb8c0c8, 0, 0.6, 0, 1, 0.9, 1, { emissive: 0x20262c });
  smooth(set, new THREE.CylinderGeometry(0.02, 0.035, 0.14, 6), 0xb8c0c8, 0.17, 0.62, 0, 1, 1, 1).rotation.z = -0.9;   // Tülle
  smooth(set, new THREE.TorusGeometry(0.1, 0.012, 6, 12, Math.PI), 0x3a3a3a, 0, 0.72, 0, 1, 1, 1);
  for (const s of [-1, 1]) { smooth(set, new THREE.CylinderGeometry(0.06, 0.045, 0.08, 10), 0xf2ece0, s * 0.24, 0.48, 0.06, 1, 1, 1); smooth(set, new THREE.CylinderGeometry(0.05, 0.05, 0.01, 10), 0xc4793a, s * 0.24, 0.52, 0.06, 1, 1, 1); }
  const lamp = new THREE.PointLight(0xffc27a, 0.5, 7, 1.8); lamp.position.set(0, 1.1, 0); set.add(lamp);
  // ---- Wohnecke: Fellbett mit Kissen, Sitzkissen ums Tischchen, Wandregal mit Büchern und Gläsern, Holzvorrat, Truhe, Lichterkette, Hängelaternen, Kerzen ----
  const O = new THREE.Vector3(out.x, 0, out.z), Pd = new THREE.Vector3(-out.z, 0, out.x), nest = new THREE.Group(); root.add(nest);
  const at = (g, o, p, y) => g.position.set(O.x * o + Pd.x * p, y, O.z * o + Pd.z * p);
  const yawO = Math.atan2(out.x, out.z);
  { const bed = smooth(nest, sph(1, 20, 10), 0x6b4a34, 0, 0, 0, 1.15, 0.2, 0.8); at(bed, 0.8, 0.9, 0.12); bed.rotation.y = yawO + Math.PI / 2;
    const bf = fur(nest, sph(1, 18, 10), 0xa9805a, 0, 0, 0, 1.1, 0.22, 0.75, 4, 0.08); at(bf, 0.8, 0.9, 0.17); bf.rotation.y = yawO + Math.PI / 2;
    [[0xb5483f, -0.35], [0x3f6f8f, 0.05], [0xe0b050, 0.4]].forEach(([c, d], i) => { const m = smooth(nest, sph(0.2, 12, 8), c, 0, 0, 0, 1.2, 0.55, 1); at(m, 1.05, 0.9 + d * 1.2, 0.36); m.rotation.y = i; });
    const bl = smooth(nest, new THREE.BoxGeometry(0.95, 0.07, 0.6), 0x7a3b4a, 0, 0, 0); at(bl, 0.7, 0.7, 0.36); bl.rotation.set(0.05, yawO + 0.3, 0.04); }
  for (let i = 0; i < 4; i++) { const a = 0.6 + i * 1.45 + 1.2, c = smooth(set, new THREE.CylinderGeometry(0.2, 0.22, 0.12, 14), [0x3f6f8f, 0xb5483f, 0x6f8f5a, 0xe0b050][i], Math.cos(a) * 0.82, 0.09, Math.sin(a) * 0.82); c.rotation.y = a; }
  { const sh = new THREE.Group(); root.add(sh); at(sh, 0.95, -0.4, 1.25); sh.rotation.y = yawO;
    smooth(sh, new THREE.BoxGeometry(1.5, 0.7, 0.03), 0x5a3c24, 0, 0.3, 0.13); smooth(sh, new THREE.BoxGeometry(1.5, 0.05, 0.28), 0x7a5432, 0, 0, 0); smooth(sh, new THREE.BoxGeometry(1.5, 0.05, 0.28), 0x7a5432, 0, 0.55, 0);
    [-0.7, 0.7].forEach(x => smooth(sh, new THREE.BoxGeometry(0.04, 0.6, 0.24), 0x6a4628, x, 0.27, 0));
    [0x8a2f3a, 0x2f5a7a, 0xc9a24a, 0x4f7a4a, 0x6a4a8a].forEach((c, i) => smooth(sh, new THREE.BoxGeometry(0.08, 0.26 - (i % 2) * 0.04, 0.18), c, -0.62 + i * 0.1, 0.16 - (i % 2) * 0.02, 0));
    [[0.1, 0xffb347], [0.3, 0x9be08a], [0.5, 0xff8ad8]].forEach(([x, c]) => { smooth(sh, new THREE.CylinderGeometry(0.07, 0.07, 0.14, 10), c, x, 0.65, 0, 1, 1, 1, { emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }); });
    smooth(sh, new THREE.CylinderGeometry(0.05, 0.06, 0.14, 8), 0xf2ece0, -0.5, 0.65, 0); }
  { const lg = new THREE.Group(); root.add(lg); at(lg, 0.95, -1.5, 0); lg.rotation.y = yawO;
    for (let i = 0; i < 9; i++) smooth(lg, new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8), 0x7a5432, (i % 3) * 0.22 - 0.22, 0.2 + Math.floor(i / 3) * 0.19, 0).rotation.z = Math.PI / 2;
    const ch = new THREE.Group(); root.add(ch); at(ch, 0.95, 2.1, 0); ch.rotation.y = yawO + 0.2;
    smooth(ch, new THREE.BoxGeometry(0.7, 0.4, 0.42), 0x6a4628, 0, 0.2, 0); smooth(ch, new THREE.CylinderGeometry(0.21, 0.21, 0.7, 10, 1, false, 0, Math.PI), 0x7a5432, 0, 0.4, 0).rotation.set(0, 0, Math.PI / 2);
    smooth(ch, new THREE.BoxGeometry(0.72, 0.05, 0.1), 0xc9a24a, 0, 0.3, 0.2); }
  { const wl = new THREE.PointLight(0xffb070, 0.7, 6, 1.8); at(wl, 0.6, 0.3, 1.4); nest.add(wl); }
  if (glowTex) {   // Lichterkette vom Regal im Bogen über das Fellbett, Kerzen auf dem Tischchen, Hängelaternen
    const gl = (c, o, p, y, sc, op) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(sc); at(sp, o, p, y); nest.add(sp); return sp; };
    const cols = [0xffd08a, 0xff9ab0, 0x9ad0ff, 0xb8f0a0];
    for (let i = 0; i <= 12; i++) { const u = i / 12, y = 2.05 - Math.sin(u * Math.PI) * 0.35 - u * 0.1; gl(cols[i % 4], 1.0 - u * 0.3, -0.9 + u * 2.6, y, 0.28, 0.9); const b = smooth(nest, sph(0.025, 6, 4), cols[i % 4], 0, 0, 0, 1, 1, 1, { emissive: cols[i % 4] }); at(b, 1.0 - u * 0.3, -0.9 + u * 2.6, y); }
    for (const q of [-1, 1]) { const g = new THREE.Group(); root.add(g); at(g, 0.2, q * 1.8, 2.2); smooth(g, new THREE.CylinderGeometry(0.008, 0.008, 0.8, 4), 0x333333, 0, 0.5, 0); smooth(g, new THREE.CylinderGeometry(0.1, 0.13, 0.22, 6), 0x6a5a48, 0, 0, 0, 1, 1, 1, { emissive: 0x3a2a18 }); smooth(g, sph(0.08, 8, 6), 0xffd9a0, 0, 0, 0, 1, 1, 1, { emissive: 0xffb050 }); gl(0xffb870, 0.2, q * 1.8, 2.2, 0.9, 0.5); }
    for (const [dx, dz] of [[-0.12, -0.1], [0.05, 0.12], [0.13, -0.06]]) { smooth(set, new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6), 0xf2ece0, dx, 0.48, dz); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffcf80, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(0.18); sp.position.set(dx, 0.58, dz); set.add(sp); }
  }
  const steam = [];
  if (glowTex) for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff4e0, transparent: true, opacity: 0, depthWrite: false })); set.add(sp); steam.push(sp); }
  playerBlockers?.push({ x: x, z: z, r: 0.7 }, { x: x + dir.x * 1.45, z: z + dir.z * 1.45, r: 0.45 });

  // ---- Gespräch ----
  const rec = (() => { try { return JSON.parse(localStorage.getItem('troll') || '{}'); } catch { return {}; } })();
  const save = () => { try { localStorage.setItem('troll', JSON.stringify(rec)); } catch { /* privat */ } };
  let wave = 0, happy = 0, tea = 0;
  const step = () => (rec.pet ? 3 : rec.tea ? 2 : rec.met ? 1 : 0);
  const thing = { x: x + dir.x * 1.2, z: z + dir.z * 1.2, see: { x, z }, r: 3.2, w: 1.2, label: '', action };
  const label = () => { const s = step(); thing.label = s === 0 ? '👋 Schneetroll begrüßen' : s === 1 ? '🍵 Tee trinken' : s === 2 ? (wisps() >= 5 ? '🎁 Geschenk annehmen' : '💬 Mit dem Schneetroll reden') : '🤗 Schneetroll kraulen'; };
  function action() {
    const s = step();
    if (s === 0) { rec.met = 1; save(); wave = 2.5; audio?.troll?.(); onThing?.('troll'); toast('🧌 „Brrrummel! Ein Besucher! Ich bin Brummel. Hier unten ist es kuschelig – komm, setz dich zu mir.“', 7000); }
    else if (s === 1) { rec.tea = 1; save(); tea = 5; audio?.glimmer?.(2); onThing?.('trolltea'); toast('🍵 Brummel schenkt Eisblumentee ein. Er duftet nach Zimt und Tannennadeln – und wärmt bis in die Zehenspitzen.', 7000); happy = 2; }
    else if (s === 2) {
      if (wisps() >= 5) { rec.pet = 1; save(); audio?.wisp?.(); hearts?.({ x, y: y + 1.6, z }, 10); happy = 4; onThing?.('trollgift'); toast('🎁 „Du hast meine Lichtfreunde besucht! Hier, ein Stück Gletscherherz – es leuchtet, wenn dir kalt ist.“ Brummel strahlt.', 8000); }
      else toast('🧌 „Draußen am Weg tanzen kleine Lichtwesen. Sie sind meine Freunde – berühre fünf von ihnen, dann habe ich ein Geschenk für dich.“ (' + wisps() + '/5)', 7000);
    } else { audio?.troll?.(); hearts?.({ x, y: y + 1.5, z }, 5); happy = 2.5; toast('🧌 „Brrr… das ist schön.“ Brummel brummt zufrieden.', 3500); }
    label();
  }
  label(); things?.push(thing);

  // ---- Bewegung ----
  const q = new THREE.Vector3(); let blink = 2, nextSteam = 0, furOn = true;
  function tick(t, dt) {
    const d = Math.hypot(player.x - x, player.z - z); root.visible = d < 30; const near = d < 7.5; if (near !== furOn) { furOn = near; for (const m of shells) m.visible = near; } if (!root.visible) return;
    label();
    const br = Math.sin(t * 1.6); body.scale.y = 1.05 + br * 0.015; head.position.y = 1.28 + br * 0.012;
    // Kopf und Körper wenden sich dem Besucher zu (sanft, nicht ganz herum)
    const want = d < 9 ? Math.atan2(player.x - x, player.z - z) : yaw0; let dy = want - T.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    T.rotation.y += Math.max(-1, Math.min(1, dy * 0.9)) * Math.min(1, dt * 2.5) * Math.min(1, Math.abs(dy) * 3 + 0.05);
    head.rotation.z = Math.sin(t * 0.7) * 0.05 + (happy > 0 ? Math.sin(t * 6) * 0.08 : 0);
    blink -= dt; const closed = blink < 0.12 && blink > 0; for (const e of eyes) e.scale.y = closed ? 0.12 : 1.2; if (blink < 0) blink = 2.5 + Math.random() * 3;
    if (wave > 0) { wave -= dt; arms[1].rotation.z = 2.3 + Math.sin(t * 10) * 0.35; } else arms[1].rotation.z += (0.05 - arms[1].rotation.z) * Math.min(1, dt * 5);
    arms[0].rotation.z = -0.05 - (tea > 0 ? 0.5 + Math.sin(t * 2) * 0.1 : 0);
    if (happy > 0) happy -= dt; if (tea > 0) tea -= dt;
    mouth.scale.set(1.2 + (happy > 0 ? 0.3 : 0), 1 + (happy > 0 ? 0.6 : 0), 1);
    steam.forEach((sp, i) => { const u = ((t * 0.35 + i / steam.length) % 1); sp.position.set(0.17 + Math.sin(u * 6 + i) * 0.03, 0.68 + u * 0.9, 0); sp.scale.setScalar(0.12 + u * 0.35); sp.material.opacity = 0.32 * Math.sin(u * Math.PI); });
    lamp.intensity = 0.5 + Math.sin(t * 7.3) * 0.06;
  }
  return { tick, info: () => ({ step: step(), met: !!rec.met, tea: !!rec.tea, gift: !!rec.pet, x, z }), action, thing };
}
