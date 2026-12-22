// Figuren pro Körperteil zu einem Stück zusammenfassen (ein Zeichenaufruf je Gelenk statt einem je Mesh).
// Ein gemeinsames Material für alle: Farbe, Eigenleuchten und Art der Oberfläche (Korn, Strick, Falten, unbeleuchtet) stecken je Vertex in Attributen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { figureShader } from './detail.js';

const PLAIN = THREE.Material.prototype.onBeforeCompile;
let shared;
const material = () => shared ||= figureShader(new THREE.MeshLambertMaterial({ vertexColors: true }));
const cache = new Map();   // gleiche Figur = gleiche Geometrie (Wichtel, Kopien)
const _s = new THREE.Vector3();

/** 0 glatt, 1 Strick, 2 Falten, 3 Korn, 4 unbeleuchtet; null = nicht zusammenfassbar. */
function kindOf(m) {
  if (Array.isArray(m) || m.map || m.bumpMap || m.transparent || m.side !== THREE.FrontSide || m.blending !== THREE.NormalBlending || !m.depthWrite || !m.fog) return null;
  if (!m.isMeshBasicMaterial && !m.isMeshLambertMaterial) return null;
  if (m.userData.selfLit) return 0;   // Krippenfiguren (crib.js): leuchten ein wenig in ihrer eigenen Farbe
  if (m.onBeforeCompile === PLAIN) return m.isMeshBasicMaterial ? 4 : 0;
  return { 'fabric-knit': 1, 'fabric-folds': 2, grain: 3 }[m.customProgramCacheKey()] ?? null;
}

// Geometrie eines Meshes in den Raum des Gelenks bringen; size = Maßstab des Gelenks gegenüber der Figur
function bake(o, kind, to, root, size) {
  const src = o.geometry, m = o.material, n = src.attributes.position.count, rel = to.clone().multiply(o.matrixWorld);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); g.setIndex(src.index ? src.index.clone() : [...Array(n).keys()]);
  g.applyMatrix4(rel);
  const vc = m.vertexColors ? src.attributes.color : null, col = new Float32Array(n * 3), em = new Float32Array(n * 3), sty = new Float32Array(n * 2), at = new Float32Array(n * 3);
  const P = src.attributes.position, e = m.emissive, grain = m.userData.grain;
  // Korn zählt in Metern der Figur (Shader rechnet den Maßstab des Gelenks wieder dazu), Stoffmuster im Raum des Ursprungsteils
  const k = kind === 3 ? _s.setFromMatrixScale(root.clone().multiply(o.matrixWorld)).divideScalar(size).toArray() : [1, 1, 1];
  for (let i = 0; i < n; i++) {
    col.set([m.color.r * (vc ? vc.getX(i) : 1), m.color.g * (vc ? vc.getY(i) : 1), m.color.b * (vc ? vc.getZ(i) : 1)], i * 3);
    if (e) em.set([e.r * m.emissiveIntensity, e.g * m.emissiveIntensity, e.b * m.emissiveIntensity], i * 3);
    if (m.userData.selfLit) for (let c = 0; c < 3; c++) em[i * 3 + c] += col[i * 3 + c] * m.userData.selfLit;
    at.set([P.getX(i) * k[0], P.getY(i) * k[1], P.getZ(i) * k[2]], i * 3);
    sty[i * 2] = kind === 3 ? -grain.scale : kind;   // negativ = Korn mit dieser Körnung
    sty[i * 2 + 1] = kind === 3 ? (grain.fur ? -1 : 1) * grain.amount * (vc?.itemSize === 4 ? vc.getW(i) : 1) : 0;
  }
  for (const [name, a, s] of [['color', col, 3], ['aEm', em, 3], ['aP', at, 3], ['aSty', sty, 2]]) g.setAttribute(name, new THREE.BufferAttribute(a, s));
  return g;
}

/** joints = bewegliche Knoten (bleiben erhalten); alles andere wird je Gelenk bzw. am Rumpf zu einem Mesh. Ausgeblendetes und Sonderfälle bleiben, wie sie sind. */
export function compactFigure(fig, joints) {
  fig.updateMatrixWorld(true);
  const root = fig.matrixWorld.clone().invert(), stop = new Set(joints.filter(Boolean));
  const groups = [fig, ...stop].map((joint) => {
    const list = [];
    (function walk(o) {
      if (!o.visible || (o !== joint && stop.has(o))) return;
      if (o.isMesh && !o.isInstancedMesh && (o === joint || !o.children.length) && o.matrixWorld.determinant() > 0) { const kind = kindOf(o.material); if (kind !== null) list.push([o, kind]); }
      o.children.forEach(walk);
    })(joint);
    return [joint, list];
  });
  for (const [joint, list] of groups) {
    if (list.length < 2 || (joint.isMesh && list[0][0] !== joint)) continue;
    const to = joint.matrixWorld.clone().invert(), size = _s.setFromMatrixScale(root.clone().multiply(joint.matrixWorld)).x;
    const key = list.map(([o]) => o.geometry.uuid + o.material.uuid + to.clone().multiply(o.matrixWorld).elements.map((v) => v.toFixed(4))).join();
    let geo = cache.get(key); if (!geo) cache.set(key, (geo = mergeGeometries(list.map(([o, kind]) => bake(o, kind, to, root, size)))));
    for (const [o] of list) if (o !== joint) o.removeFromParent();
    if (joint.isMesh) { joint.geometry = geo; joint.material = material(); } else joint.add(new THREE.Mesh(geo, material()));
  }
  return fig;
}
