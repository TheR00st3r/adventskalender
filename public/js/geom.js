// Geometrie-Helfer: statische Teile eines Objekts je Material-Art zu wenigen Meshes verschmelzen
// (Vertexfarben statt Einzelmaterialien) – spart sehr viele Zeichenaufrufe.
// Ausgenommen: Meshes/Gruppen mit userData.dyn, Instanzen, additive Materialien.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), gone = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dyn) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.userData.dyn) return;
    const m = o.material; if (Array.isArray(m) || !(m.isMeshLambertMaterial || m.isMeshBasicMaterial) || m.blending !== THREE.NormalBlending) return;
    if (!o.geometry.attributes.normal || !o.geometry.attributes.position) return;
    const key = [m.isMeshBasicMaterial ? 'b' : 'l', m.map ? m.map.uuid : '-', m.transparent ? m.opacity : 1, m.side, m.depthWrite, m.emissive ? m.emissive.getHex() + ':' + m.emissiveIntensity : '', m.fog, m.flatShading].join('|');   // Materialien mit anderem Leuchten/Nebel nicht in einen Topf werfen
    const geo = o.geometry.clone(); geo.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const n = geo.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = m.color.r; col[i * 3 + 1] = m.color.g; col[i * 3 + 2] = m.color.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (!m.map) geo.deleteAttribute('uv');
    for (const nm of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(nm)) geo.deleteAttribute(nm);
    let gr = groups.get(key); if (!gr) groups.set(key, (gr = { mat: m, geos: [] })); gr.geos.push(geo); gone.push(o);
  });
  for (const { mat, geos } of groups.values()) {
    const list = geos.some((g) => !g.index) ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
    const merged = mergeGeometries(list, false); if (!merged) continue;
    const nm = mat.clone(); nm.color.set(0xffffff); nm.vertexColors = true; nm.needsUpdate = true;
    root.add(new THREE.Mesh(merged, nm));
  }
  for (const o of gone) o.parent.remove(o);
}
