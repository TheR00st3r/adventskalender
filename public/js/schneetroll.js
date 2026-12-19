// Der Schneetroll Brummel wohnt hinten in der Gletscherhöhle: weiches Fell (Schalen-Fell: mehrere leicht aufgeblähte, ausgestanzte Hüllen),
// kleine Teestube mit Kessel und Tassen. Ablauf: begrüßen → Tee trinken → (fünf Lichtwesen am Weg berührt) Geschenk → kraulen.
// Ereignisse (Album): troll, trolltea, trollgift. Fortschritt in localStorage 'troll'.
import * as THREE from 'three';

const SHELLS = 8, LEN = 0.075;
let _noise; const noiseTex = () => _noise ||= (() => {   // Fellhärchen: viele helle Punkte auf dunklem Grund, die Schalen stanzen sie aus
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  let s = 12345; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1700; i++) { const v = 90 + r() * 165 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(r() * 128, r() * 128, 0.6 + r() * 1.1, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const _mats = {};
const shellMat = (color, k) => _mats[color + '_' + k] ||= (() => {   // k 0 = Haut, bis 1 = Haarspitzen
  const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(0.8 + 0.2 * k), alphaMap: k ? noiseTex() : null, alphaTest: k ? 0.18 + 0.6 * k : 0 });
  if (k) { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normal * ${(LEN * k).toFixed(4)};`); }; m.customProgramCacheKey = () => 'fur' + k; }
  return m;
})();
function fur(parent, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, uv = 3) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.set(sx, sy, sz);
  const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * uv * 2, u.getY(i) * uv);
  for (let k = 0; k <= SHELLS; k++) g.add(new THREE.Mesh(geo, shellMat(color, k / SHELLS)));
  parent.add(g); return g;
}
const smooth = (parent, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, extra = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, ...extra })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m; };
const sph = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);

export function createSnowTroll({ parent, x, y, z, face, player, playerBlockers, things, audio, hearts, onThing, toast, glowTex, wisps }) {
  const root = new THREE.Group(); root.position.set(x, y, z); parent.add(root);
  const yaw0 = Math.atan2(face.x - x, face.z - z);
  const T = new THREE.Group(); root.add(T); T.rotation.y = yaw0;
  const FUR = 0xdbe8f6, LIGHT = 0xffffff;
  // ---- Körper ----
  const body = fur(T, sph(0.56), FUR, 0, 0.62, 0, 1, 1.08, 0.95);
  fur(T, sph(0.4), LIGHT, 0, 0.55, 0.26, 1, 1.1, 0.7);   // heller Bauch
  const head = new THREE.Group(); head.position.set(0, 1.42, 0.04); T.add(head);
  fur(head, sph(0.42), FUR, 0, 0, 0, 1.05, 0.95, 1);
  fur(head, sph(0.26), LIGHT, 0, -0.08, 0.26, 1.1, 0.8, 0.7, 2);   // helle Schnauzenpartie
  for (const s of [-1, 1]) {
    fur(head, sph(0.13), FUR, s * 0.4, 0.27, 0, 1, 1, 0.7, 2);   // Ohren
    smooth(head, new THREE.ConeGeometry(0.06, 0.2, 8), 0xd8f2ff, s * 0.19, 0.52, 0.05, 1, 1, 1, { emissive: 0x2a6aa0 }).rotation.z = -s * 0.25;   // kleine Eishörnchen
  }
  fur(head, sph(0.14), FUR, 0, 0.42, 0.08, 1, 0.8, 1, 2);   // Haarbüschel
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = smooth(head, sph(0.065, 14, 10), 0x10141f, s * 0.15, 0.06, 0.38, 1, 1.15, 0.7, {}); eyes.push(e);
    smooth(head, sph(0.02, 8, 6), 0xffffff, s * 0.15 + 0.02, 0.1, 0.43, 1, 1, 1, { emissive: 0xffffff });
    smooth(head, new THREE.CircleGeometry(0.07, 14), 0xffa6b8, s * 0.27, -0.06, 0.33, 1, 0.7, 1, { transparent: true, opacity: 0.55 }).rotation.y = s * 0.6;   // rosa Bäckchen
  }
  smooth(head, sph(0.075, 14, 10), 0x8fc8e6, 0, -0.03, 0.5, 1.2, 0.9, 1, { emissive: 0x2a5878 });   // blaue Knollennase
  const mouth = smooth(head, new THREE.TorusGeometry(0.07, 0.014, 6, 14, Math.PI), 0x5a2a3a, 0, -0.1, 0.47, 1, 1, 1); mouth.rotation.z = Math.PI;
  // Schal
  const scarf = smooth(T, new THREE.TorusGeometry(0.36, 0.1, 10, 22), 0xc23a3a, 0, 1.08, 0.02, 1, 1, 0.9); scarf.rotation.x = Math.PI / 2;
  smooth(T, new THREE.BoxGeometry(0.16, 0.42, 0.06), 0xc23a3a, 0.2, 0.86, 0.34, 1, 1, 1).rotation.z = 0.15;
  // Arme und Füße
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.52, 0.98, 0.05); T.add(a); fur(a, sph(0.17), FUR, s * 0.1, -0.22, 0.04, 0.95, 1.7, 0.95, 2); fur(a, sph(0.14), LIGHT, s * 0.12, -0.5, 0.1, 1, 1, 1, 2); a.rotation.z = s * 0.25; return a; });
  for (const s of [-1, 1]) fur(T, sph(0.24), FUR, s * 0.26, 0.14, 0.14, 0.9, 0.55, 1.35, 2);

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
  const q = new THREE.Vector3(); let blink = 2, nextSteam = 0;
  function tick(t, dt) {
    const d = Math.hypot(player.x - x, player.z - z); root.visible = d < 70; if (!root.visible) return;
    label();
    const br = Math.sin(t * 1.6); body.scale.y = 1.08 + br * 0.015; head.position.y = 1.42 + br * 0.012;
    // Kopf und Körper wenden sich dem Besucher zu (sanft, nicht ganz herum)
    const want = d < 9 ? Math.atan2(player.x - x, player.z - z) : yaw0; let dy = want - T.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    T.rotation.y += Math.max(-1, Math.min(1, dy * 0.9)) * Math.min(1, dt * 2.5) * Math.min(1, Math.abs(dy) * 3 + 0.05);
    head.rotation.z = Math.sin(t * 0.7) * 0.05 + (happy > 0 ? Math.sin(t * 6) * 0.08 : 0);
    blink -= dt; const closed = blink < 0.12 && blink > 0; for (const e of eyes) e.scale.y = closed ? 0.12 : 1.15; if (blink < 0) blink = 2.5 + Math.random() * 3;
    if (wave > 0) { wave -= dt; arms[1].rotation.z = 2.3 + Math.sin(t * 10) * 0.35; } else arms[1].rotation.z += (0.25 - arms[1].rotation.z) * Math.min(1, dt * 5);
    arms[0].rotation.z = -0.25 - (tea > 0 ? 0.5 + Math.sin(t * 2) * 0.1 : 0);
    if (happy > 0) happy -= dt; if (tea > 0) tea -= dt;
    mouth.scale.set(1 + (happy > 0 ? 0.35 : 0), 1 + (happy > 0 ? 0.5 : 0), 1);
    steam.forEach((sp, i) => { const u = ((t * 0.35 + i / steam.length) % 1); sp.position.set(0.17 + Math.sin(u * 6 + i) * 0.03, 0.68 + u * 0.9, 0); sp.scale.setScalar(0.12 + u * 0.35); sp.material.opacity = 0.32 * Math.sin(u * Math.PI); });
    lamp.intensity = 0.5 + Math.sin(t * 7.3) * 0.06;
  }
  return { tick, info: () => ({ step: step(), met: !!rec.met, tea: !!rec.tea, gift: !!rec.pet, x, z }), action, thing };
}
