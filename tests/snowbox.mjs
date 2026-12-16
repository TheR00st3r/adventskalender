// Weiche Schneedecken (geom.js snowBox): keine NaN-Ecken, Maße wie der ersetzte Quader
import assert from 'node:assert/strict';
import { snowBox, boxGeo, softSnow } from '../public/js/geom.js';
import * as THREE from 'three';
for (const [w, h, d] of [[0.14, 0.06, 0.14], [1.66, 0.1, 0.8], [5.5, 0.05, 0.13], [0.03, 0.03, 0.06], [4.9, 0.1, 2.1], [0.7, 0.05, 0.22], [0.123456, 0.04, 0.1]]) {
  const g = snowBox(w, h, d), p = g.attributes.position.array;
  assert.ok(p.every(Number.isFinite), 'NaN bei ' + [w, h, d]);
  g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3());
  assert.ok(Math.abs(s.x - w) < 0.1 && Math.abs(s.z - d) < 0.1 && s.y > h * 0.5 && s.y < h * 1.6, 'Maße bei ' + [w, h, d] + ': ' + s.toArray());
}
assert.equal(boxGeo(1, 1, 1, new THREE.MeshLambertMaterial()).type, 'BoxGeometry');
assert.notEqual(boxGeo(1, 0.1, 1, softSnow(new THREE.MeshLambertMaterial())).type, 'BoxGeometry');
console.log('ok snowbox');
