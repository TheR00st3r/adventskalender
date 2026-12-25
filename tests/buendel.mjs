// Bündeln und Weglassen (buendel.js, sicht.js): Gleichartiges landet in einem Zeichenaufruf, folgt seinem Mesh und fällt bei Änderungen wieder heraus
import assert from 'node:assert/strict';
import * as THREE from 'three';
globalThis.location = { search: '' };
const { createBundles } = await import('../public/js/buendel.js'), { fogged, hidden, startCull, endCull } = await import('../public/js/sicht.js');
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 10, 100);
const box = (mat, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); m.position.x = x; scene.add(m); return m; };
const red = [0, 1, 2, 3, 4].map((x) => box(new THREE.MeshLambertMaterial({ color: 0xff0000 }), x)), glass = box(new THREE.MeshLambertMaterial({ transparent: true }), 9), alone = box(new THREE.MeshBasicMaterial(), 10);
const own = box(new THREE.MeshLambertMaterial(), 11); own.material.onBeforeCompile = () => {}; own.material.customProgramCacheKey = () => 'fremd';
const eye = new THREE.PerspectiveCamera(90, 2, 0.1, 500); eye.position.set(5, 0, 20); eye.updateMatrixWorld(); let list = [];
const B = createBundles(scene, eye), frame = () => { B.show(true); scene.updateMatrixWorld(); scene.onBeforeRender(); list = scene.children.slice(); B.show(false); };
frame();
const bundle = scene.children.find((o) => o.isBatchedMesh), M = new THREE.Matrix4(), C = new THREE.Vector4();
assert.equal(scene.children.filter((o) => o.isBatchedMesh).length, 1); assert.ok(red.every((o) => o.inBundle), 'Gleichartige gebündelt');
assert.ok(![glass, alone, own].some((o) => o.inBundle), 'Glas, Einzelnes und fremde Shader bleiben einzeln');
red[1].position.y = 7; red[1].material.color.set(0x0000ff); red[2].visible = false; frame();
assert.equal(bundle.getMatrixAt(1, M).elements[13], 7, 'folgt der Bewegung'); assert.deepEqual(bundle.getColorAt(1, C).toArray(), [0, 0, 1, 1], 'folgt der Farbe'); assert.equal(bundle.getVisibleAt(2), false, 'Ausgeblendetes bleibt weg');
red[3].material = new THREE.MeshLambertMaterial(); scene.remove(red[4]); frame();
assert.equal(red[3].inBundle, false, 'neues Material: wieder einzeln'); assert.ok(list.includes(red[3]), 'und schon im selben Bild gezeichnet'); assert.equal(bundle.getVisibleAt(4), false, 'aus der Szene genommen: nicht mehr gezeichnet');
red[0].position.z = 30; frame(); assert.equal(bundle.getVisibleAt(0), false, 'hinter der Kamera: nicht gezeichnet');
{ const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(new THREE.OrthographicCamera(-50, 50, 50, -50, -50, 50).projectionMatrix, new THREE.Matrix4()));
  B.show(true); scene.updateMatrixWorld(); scene.onBeforeRender(); assert.equal(bundle.intersectsFrustum(f), true); assert.equal(bundle.intersectsFrustum(f), true); assert.equal(bundle.getVisibleAt(0), true, 'wirft aber seinen Schatten ins Bild');
  bundle.onBeforeRender({}, scene, eye, bundle.geometry, bundle.material); assert.equal(bundle.getVisibleAt(0), false, 'danach gilt wieder der Blick der Kamera'); B.show(false); }

// Fernform: weit weg weniger Dreiecke, nah wieder die volle Form; größer aufgestellt entsprechend später
{ const { MeshoptSimplifier: S } = await import('three/addons/libs/meshopt_simplifier.module.js'); await S.ready; const { coarse } = await import('../public/js/fernform.js');
  globalThis.Worker = class { postMessage(m) { m = structuredClone(m); setTimeout(() => this.onmessage({ data: { id: m.id, r: coarse(S, m) } })); } };
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.1, 900), ball = new THREE.SphereGeometry(1, 48, 32); cam.updateMatrixWorld();
  const near = [0, 1, 2, 3].map((i) => { const o = new THREE.Mesh(ball, new THREE.MeshLambertMaterial()); o.position.set(i * 3 - 5, 0, -20); sc.add(o); return o; }); near[3].scale.setScalar(4);
  const N = createBundles(sc, cam), draw = () => { N.show(true); sc.updateMatrixWorld(); sc.onBeforeRender(); N.show(false); }; draw(); await new Promise((r) => setTimeout(r, 200)); draw();
  const m = sc.children.find((o) => o.isBatchedMesh), tris = (i) => m.getGeometryRangeAt(m.getGeometryIdAt(i)).count / 3, full = tris(0); assert.equal(N.info()[0].low, 1); assert.equal(N.info()[0].far, 0, 'nah: volle Form');
  for (const o of near) o.position.z = -80; draw(); assert.ok(tris(0) < full * 0.6 && tris(0) > 50, 'weit weg: Fernform mit ' + tris(0) + ' statt ' + full); assert.equal(tris(3), full, 'viermal so groß: bei 80 m noch voll');
  { const g = m.getGeometryRangeAt(m.getGeometryIdAt(0)), P = m.geometry.attributes.position, I = m.geometry.index; for (let i = 0; i < g.count; i++) { const v = I.getX(g.start + i), r = Math.hypot(P.getX(v), P.getY(v), P.getZ(v)); assert.ok(Math.abs(r - 1) < 1e-4, 'Ecken liegen auf der Kugel'); } }
  near[0].position.z = -20; draw(); assert.equal(tris(0), full, 'wieder nah: wieder voll'); delete globalThis.Worker; }

// lauf.js: nur Bewegtes neu rechnen, trotzdem immer richtig
{ const g = new THREE.Group(), c = new THREE.Group(), h = new THREE.Group(), x = (o) => o.matrixWorld.elements[12]; g.add(c); scene.add(g, h); c.position.x = 1; frame(); assert.equal(x(c), 1); const m = c.rest.moved; frame(); assert.equal(c.rest.moved, m, 'Ruhendes bleibt in Ruhe');
  g.position.x = 5; frame(); assert.equal(x(c), 6, 'folgt dem Elternteil'); g.visible = false; g.position.x = 7; for (let i = 0; i < 8; i++) frame(); assert.equal(x(c), 8, 'Unsichtbares hinkt höchstens acht Bilder hinterher');
  g.position.x = 9; frame(); g.visible = true; frame(); assert.equal(x(c), 10, 'wieder sichtbar: sofort richtig'); h.position.x = 100; h.add(c); frame(); assert.equal(x(c), 101, 'umgehängt'); assert.equal(scene.children.includes(h), true, 'Szenenkinder sind nach dem Bild wieder die alten');
  scene.add(eye); eye.position.x = 3; frame(); assert.equal(eye.matrixWorldInverse.elements[12], -3, 'Kamera in der Szene'); }

assert.equal(fogged(80, 1, 0, 100), false); assert.equal(fogged(100, 1, 0, 100), true); assert.equal(fogged(120, 1, 50, 100), false, 'oben ist der Nebel dünner');
const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 500), at = (z, r) => new THREE.Sphere(new THREE.Vector3(0, 0, z), r), mat = new THREE.MeshLambertMaterial();
assert.equal(hidden(at(-50, 0.01), mat), false, 'wirkt nur während des Zeichnens');
startCull(scene, cam, 0.004);
assert.equal(hidden(at(-50, 0.01), mat), true, 'zu klein'); assert.equal(hidden(at(-50, 1), mat), false); assert.equal(hidden(at(-150, 1), mat), true, 'im Nebel');
assert.equal(hidden(at(-150, 60), mat), false, 'Berge bleiben als Silhouette'); assert.equal(hidden(at(-50, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3) })), false, 'Leuchtendes bleibt');
endCull(); console.log('ok buendel');
