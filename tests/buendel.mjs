// Bündeln und Weglassen (buendel.js, sicht.js): Gleichartiges landet in einem Zeichenaufruf, folgt seinem Mesh und fällt bei Änderungen wieder heraus
import assert from 'node:assert/strict';
import * as THREE from 'three';
globalThis.location = { search: '' };
const { createBundles } = await import('../public/js/buendel.js'), { fogged, hidden, startCull, endCull } = await import('../public/js/sicht.js');
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 10, 100);
const box = (mat, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); m.position.x = x; scene.add(m); return m; };
const red = [0, 1, 2, 3, 4].map((x) => box(new THREE.MeshLambertMaterial({ color: 0xff0000 }), x)), glass = box(new THREE.MeshLambertMaterial({ transparent: true }), 9), alone = box(new THREE.MeshBasicMaterial(), 10);
const own = box(new THREE.MeshLambertMaterial(), 11); own.material.onBeforeCompile = () => {}; own.material.customProgramCacheKey = () => 'fremd';
const B = createBundles(scene), frame = () => { scene.updateMatrixWorld(); B.show(true); scene.onBeforeRender(); B.show(false); };
scene.updateMatrixWorld(); frame();
const bundle = scene.children.find((o) => o.isBatchedMesh), M = new THREE.Matrix4(), C = new THREE.Vector4();
assert.equal(scene.children.filter((o) => o.isBatchedMesh).length, 1); assert.ok(red.every((o) => o.inBundle), 'Gleichartige gebündelt');
assert.ok(![glass, alone, own].some((o) => o.inBundle), 'Glas, Einzelnes und fremde Shader bleiben einzeln');
red[1].position.y = 7; red[1].material.color.set(0x0000ff); red[2].visible = false; frame();
assert.equal(bundle.getMatrixAt(1, M).elements[13], 7, 'folgt der Bewegung'); assert.deepEqual(bundle.getColorAt(1, C).toArray(), [0, 0, 1, 1], 'folgt der Farbe'); assert.equal(bundle.getVisibleAt(2), false, 'Ausgeblendetes bleibt weg');
red[3].material = new THREE.MeshLambertMaterial(); scene.remove(red[4]); frame();
assert.equal(red[3].inBundle, false, 'neues Material: wieder einzeln'); assert.equal(bundle.getVisibleAt(4), false, 'aus der Szene genommen: nicht mehr gezeichnet');

assert.equal(fogged(80, 1, 0, 100), false); assert.equal(fogged(100, 1, 0, 100), true); assert.equal(fogged(120, 1, 50, 100), false, 'oben ist der Nebel dünner');
const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 500), at = (z, r) => new THREE.Sphere(new THREE.Vector3(0, 0, z), r), mat = new THREE.MeshLambertMaterial();
assert.equal(hidden(at(-50, 0.01), mat), false, 'wirkt nur während des Zeichnens');
startCull(scene, cam, 0.004);
assert.equal(hidden(at(-50, 0.01), mat), true, 'zu klein'); assert.equal(hidden(at(-50, 1), mat), false); assert.equal(hidden(at(-150, 1), mat), true, 'im Nebel');
assert.equal(hidden(at(-150, 60), mat), false, 'Berge bleiben als Silhouette'); assert.equal(hidden(at(-50, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3) })), false, 'Leuchtendes bleibt');
endCull(); console.log('ok buendel');
