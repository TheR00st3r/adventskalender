// Lädt in Blender modellierte Figuren (GLB). Fehlt eine Datei, bleibt die prozedurale Figur als Rückfall.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const cache = {};
// Neue Adresse = am Browser-Cache vorbei. Früher wurden Modelle bis zu einer Woche zwischengespeichert; seit Server-Header 'no-cache'
// kommen Updates von selbst an – hochzählen ist nur nötig, falls je wieder lange gecacht wird (dann auch die Preload-Links in index.html).
const MODEL_V = 2;
const UNLIT = new Set(['eye', 'pupil', 'shine']);

function prepare(scene) {
  const mats = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material; let nm = mats.get(m);
    if (!nm) {
      if (UNLIT.has(m.name)) nm = new THREE.MeshBasicMaterial({ color: m.name === 'eye' ? m.color.clone().multiplyScalar(1.15) : m.color });
      else nm = new THREE.MeshLambertMaterial({ color: m.color, map: m.map || null, vertexColors: !!o.geometry.attributes.color });
      nm.name = m.name; mats.set(m, nm);
    }
    o.material = nm;
  });
}

export async function loadModels(names, onProgress) {
  const loader = new GLTFLoader(); let done = 0;
  await Promise.all(names.map(async (n) => {
    try { const g = await loader.loadAsync(`/models/${n}.glb?v=${MODEL_V}`); prepare(g.scene); cache[n] = g.scene; }
    catch (e) { console.warn('Modell nicht geladen:', n, e.message); }
    onProgress?.(++done, names.length);
  }));
}
export const hasModel = (n) => !!cache[n];
export const instance = (n) => cache[n].clone(true);
