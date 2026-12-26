// Lichtscheine und Rauch bündeln: Statt jedes Sprite einzeln zu zeichnen, kommt je Textur und Mischart EIN instanziertes Mesh in die Szene.
// Die Sprites selbst bleiben (Deckkraft, Sichtbarkeit, Bewegung ändert der übrige Code wie bisher); sie liegen nur auf einer Ebene, die keine Kamera zeigt.
import * as THREE from 'three';
import { walkOf, stir, nearOf, frame, freshAt } from './lauf.js';

const HIDDEN = 31, HIDDEN_MASK = 2 ** HIDDEN, MIN = 4;   // three.js speichert die Ebenenmaske vorzeichenlos   // erst ab 4 gleichen lohnt sich ein eigenes Bündel

const vertexShader = `
  attribute vec3 iPos, iDim; attribute vec4 iCol; varying vec2 vUv; varying vec4 vCol;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv; vCol = iCol;
    vec4 mvPosition = viewMatrix * vec4(iPos, 1.0);
    vec2 q = position.xy * iDim.xy; float c = cos(iDim.z), s = sin(iDim.z);
    mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const fragmentShader = `
  uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
  #include <fog_pars_fragment>
  void main() {
    vec4 t = texture2D(map, vUv);
    gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** Sprites, die man antippen kann (fig), bleiben einzeln; der Atem einer Figur zählt nicht dazu */
const fits = (o) => {
  const m = o.material, t = m.map;
  return t && !o.userData.moon && (!o.userData.fig || o.userData.air) && o.renderOrder === 0 && o.center.x === 0.5 && o.center.y === 0.5 && (o.layers.mask === 1 || o.layers.mask === HIDDEN_MASK)
    && m.sizeAttenuation && m.depthTest && !m.depthWrite && m.transparent && !m.alphaTest && (m.blending === THREE.AdditiveBlending || m.blending === THREE.NormalBlending) && t.repeat.x === 1 && t.offset.x === 0;
};

export function createSpriteBatches(scene, camera) {
  const batches = new Map(), walk = walkOf(scene, camera), view = new THREE.Frustum(), _m = new THREE.Matrix4(), ball = new THREE.Sphere(), _v = new THREE.Vector3();
  let swept = -1e9, sweptAt = -1, on = true;

  function sweep() {   // welche Sprites gibt es (neu dazugekommene auch), gruppiert nach Textur/Mischart/Nebel
    const groups = new Map();
    scene.traverse((o) => { if (!o.isSprite || !fits(o)) return; const m = o.material, key = m.map.uuid + m.blending + m.fog; let g = groups.get(key); if (!g) groups.set(key, (g = [])); g.push(o); });
    for (const [key, b] of batches) if (!groups.has(key)) { b.list = []; b.mesh.visible = false; }
    for (const [key, list] of groups) {
      let b = batches.get(key);
      if (!b && list.length < MIN) continue;
      if (!b || b.cap < list.length) {
        if (b) { scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); }
        b = make(list[0].material, Math.ceil(list.length * 1.3)); batches.set(key, b);
      }
      b.list = list;
    }
  }

  function make(src, cap) {
    const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    const attr = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    const pos = attr('iPos', 3), dim = attr('iDim', 3), col = attr('iCol', 4);
    const mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]), vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: src.blending, fog: src.fog });
    mat.uniforms.map.value = src.map;
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.userData.dyn = true; mesh.renderOrder = src.blending === THREE.AdditiveBlending ? 1 : 0; scene.add(mesh);
    return { cap, mesh, pos, dim, col, list: [] };
  }

  function update() {
    const now = performance.now(); if (now - swept > (freshAt() > sweptAt ? 3000 : 30000)) { swept = now; sweptAt = frame(); sweep(); }
    view.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const near = nearOf(camera), at = camera.getWorldPosition(_v);
    for (const b of batches.values()) {
      const P = b.pos.array, D = b.dim.array, C = b.col.array; let n = 0;
      for (const s of b.list) {
        if (s.layers.mask === 1) s.layers.set(HIDDEN);   // (wieder) von uns gezeichnet
        else if (s.layers.mask !== HIDDEN_MASK) continue;   // anderswo absichtlich ausgeblendet
        const m = s.material; if (m.opacity <= 0.004 || !s.rest?.shown) continue;
        const e = s.matrixWorld.elements, w = Math.hypot(e[0], e[1], e[2]), h = Math.hypot(e[4], e[5], e[6]);
        ball.center.set(e[12], e[13], e[14]); ball.radius = Math.hypot(w, h) / 2; if (!view.intersectsSphere(ball)) continue; const d = ball.center.distanceTo(at); if (d < near) stir(s, d);
        P[n * 3] = e[12]; P[n * 3 + 1] = e[13]; P[n * 3 + 2] = e[14];
        D[n * 3] = w; D[n * 3 + 1] = h; D[n * 3 + 2] = m.rotation;
        C[n * 4] = m.color.r; C[n * 4 + 1] = m.color.g; C[n * 4 + 2] = m.color.b; C[n * 4 + 3] = m.opacity; n++;
      }
      b.mesh.geometry.instanceCount = n; b.mesh.visible = n > 0; if (n && !b.mesh.rest?.shown) walk.late(b.mesh);   // beim Durchgang noch leer
      b.pos.needsUpdate = b.dim.needsUpdate = b.col.needsUpdate = true;
    }
  }

  // läuft nach dem Aktualisieren der Weltmatrizen und vor dem Einsammeln der Zeichenaufträge
  scene.onBeforeRender = (renderer, s, cam) => { if (on && cam === camera) update(); };
  return {
    set(v) {   // zum Vergleichen: aus = wieder jedes Sprite einzeln
      on = v; if (v) { swept = -1e9; return; }
      for (const b of batches.values()) { for (const s of b.list) if (s.layers.mask === HIDDEN_MASK) s.layers.set(0); b.mesh.visible = false; }
    },
    info: () => [...batches.values()].map((b) => ({ sprites: b.list.length, drawn: b.mesh.geometry.instanceCount })),
  };
}
