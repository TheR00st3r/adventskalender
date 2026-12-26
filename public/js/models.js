// Lädt in Blender modellierte Figuren (GLB). Fehlt eine Datei, bleibt die prozedurale Figur als Rückfall.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grain, bau, powder, mm } from './detail.js';

const cache = {};
// Metall (Gold, Silber, Chrom, Stahl, Glocken) als Standard-Material mit kleiner Umgebungskarte: spiegelt Nachthimmel und Laternenschein statt matt zu bleiben.
const METAL = { gold: [1, 0.32], silver: [0.9, 0.3], chrome: [1, 0.18], steel: [0.85, 0.35], bell: [1, 0.3], strut: [0.7, 0.45], nut: [0.8, 0.4] };
const metals = new Set(); let envTex = null;
/** Einmal mit dem Renderer aufrufen: baut die Umgebungskarte (Farbverlauf: dunkler Himmel, warmer Horizont) und hängt sie an alle Metalle. */
export function setModelEnv(renderer) {
  const sc = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; void main(){ float h = normalize(p).y; vec3 c = mix(vec3(0.5, 0.36, 0.26), vec3(0.2, 0.26, 0.5), smoothstep(-0.1, 0.5, h)); c = mix(c, vec3(0.05, 0.07, 0.16), smoothstep(0.4, 1.0, h)); c = mix(vec3(0.3, 0.34, 0.45), c, smoothstep(-0.6, -0.05, h)); gl_FragColor = vec4(c, 1.0); }' }));
  sc.add(sky); const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(sc, 0.02).texture; pm.dispose();
  for (const mt of metals) { mt.envMap = envTex; mt.needsUpdate = true; }
}
// Neue Adresse = am Browser-Cache vorbei. Früher wurden Modelle bis zu einer Woche zwischengespeichert; seit Server-Header 'no-cache'
// kommen Updates von selbst an – hochzählen ist nur nötig, falls je wieder lange gecacht wird (dann auch die Preload-Links in index.html).
const MODEL_V = 3;
const UNLIT = new Set(['eye', 'pupil', 'shine', 'iris']);
// Kornbump je Materialart (siehe detail.js): Schnee und Fell grob-weich, Holz/Metall/Glattes bleibt glatt
// scale = Körner je Meter (Weltmaß, auch bei skalierten Modellen)
const GRAIN = { snow: { scale: 12, amount: 0.7 }, fur: { scale: 45, amount: 0.7, fur: true }, coat: { scale: 40, amount: 0.45 }, hat: { scale: 40, amount: 0.45 }, scarf: { scale: 50, amount: 0.7 }, hair: { scale: 45, amount: 0.5 }, roof: { scale: 12, amount: 0.7 },
  paint: { scale: 16, amount: 0.8 }, cloth: { scale: 45, amount: 0.5 }, velvet: { scale: 50, amount: 0.7 }, wood: { scale: 20, amount: 0.45 } };   // paint = Sammelmaterial der Gebäude/Züge (Holz, Schnee, Putz); Stärke je Fläche im Alpha der Vertexfarbe (bakekit.grain_k)

// Meshopt/Quantisierung liefert Int-Attribute; mergeStatic (geom.js) klont und verschmilzt Geometrien und braucht überall Float32.
function toFloat(g) {
  for (const k of ['position', 'normal', 'color']) {
    const a = g.attributes[k]; if (!a || a.array instanceof Float32Array) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
  }
}

// Gebäude: Holz und Schnee im Sammelmaterial 'paint' erhalten dieselbe Oberfläche wie die gebauten Häuser. Die Art verrät das Alpha der Vertexfarbe (bakekit.grain_k: Holz 0,85, Schnee 1).
const BUILD = new Set(['bakery', 'blockhaus', 'station', 'nordpol', 'trackside', 'maerchen', 'gasthof']), FASER = new Set([...BUILD, 'blockstube']);   // FASER: nur die Faserrichtung (Stube: stubenlicht.js malt selbst)
function surfaces(g) {
  const P = g.attributes.position, C = g.attributes.color, n = P.count, I = g.index, up = new Int32Array(n).map((_, i) => i), out = new Int16Array(n * 4);
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; I && t < I.count; t += 3) { const a = find(I.getX(t)), b = find(I.getX(t + 1)); up[b] = a; up[find(I.getX(t + 2))] = a; }   // zusammenhängende Flächen = ein Werkstück
  const box = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); let b = box.get(r); if (!b) box.set(r, (b = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9])); for (let k = 0; k < 3; k++) { const v = P.getComponent(i, k); b[k] = Math.min(b[k], v); b[k + 3] = Math.max(b[k + 3], v); } }
  for (let i = 0; i < n; i++) {
    const al = C.itemSize > 3 ? C.getW(i) : 0.7;
    if (al > 0.82 && al < 0.88) {
      const b = box.get(find(i)), l = [0, 1, 2].map((k) => b[k + 3] - b[k]), L = l.indexOf(Math.max(...l)), h = (Math.sin(b[0] * 12.9 + b[1] * 78.2 + b[2] * 37.7) * 43758.5 % 1 + 1) % 1;
      out.set([P.getComponent(i, (L + 1) % 3), P.getComponent(i, L), P.getComponent(i, (L + 2) % 3), 2.02 + h * 0.96].map(mm), i * 4);
    } else if (al > 0.97 && C.getZ(i) > C.getX(i) * 1.02 && C.getX(i) > 0.55) out[i * 4 + 3] = 1000; else out[i * 4] = mm(al);
  }
  g.setAttribute('aSf', new THREE.BufferAttribute(out, 4));
}

function prepare(scene, build, faser) {
  const mats = new Map(), geos = new Set();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (!geos.has(o.geometry)) { geos.add(o.geometry); toFloat(o.geometry); if (faser && o.material.name === 'paint') surfaces(o.geometry); }
    const m = o.material; let nm = mats.get(m);
    if (!nm) {
      if (UNLIT.has(m.name)) nm = new THREE.MeshBasicMaterial({ color: m.name === 'eye' ? m.color.clone().multiplyScalar(1.15) : m.color });
      else if (METAL[m.name]) { nm = new THREE.MeshStandardMaterial({ color: m.color, vertexColors: !!o.geometry.attributes.color, metalness: METAL[m.name][0], roughness: METAL[m.name][1], envMap: envTex, envMapIntensity: 0.9 }); metals.add(nm); }
      else nm = new THREE.MeshLambertMaterial({ color: m.color, map: m.map || null, vertexColors: !!o.geometry.attributes.color });
      nm.name = m.name; if (m.name === 'snow') powder(nm); else if (build && m.name === 'paint') bau(nm); else if (GRAIN[m.name] && !UNLIT.has(m.name)) grain(nm, GRAIN[m.name]); mats.set(m, nm);
    }
    o.material = nm;
  });
}

export async function loadModels(names, onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); let done = 0;
  await Promise.all(names.map(async (n) => {
    try { const g = await loader.loadAsync(`/models/${n}.glb?v=${MODEL_V}`); prepare(g.scene, BUILD.has(n), FASER.has(n)); cache[n] = g.scene; }
    catch (e) { console.warn('Modell nicht geladen:', n, e.message); }
    onProgress?.(++done, names.length);
  }));
}
export const hasModel = (n) => !!cache[n];
export const instance = (n) => cache[n].clone(true);
/** Ein benanntes Teil eines Modells (Kopie, Geometrie geteilt); fehlt es, eine leere Gruppe. */
export const modelPart = (n, name) => cache[n]?.getObjectByName(name)?.clone() || new THREE.Group();
