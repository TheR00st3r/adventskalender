// Bodennebel in den Senken: flache Schwaden dicht über dem Schnee, nur dort, wo das Gelände ringsum höher liegt. Ein Netz, ein Zeichenaufruf;
// die Schichten liegen übereinander, setLayers(0 … 3) wählt je nach Grafikstufe, wie viele gezeichnet werden.
import * as THREE from 'three';

const STEP = 6, R = 30, HEIGHTS = [0.35, 0.85, 1.5];
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createMist(scene, heightAt, { x0 = -250, x1 = 250, z0 = -330, z1 = 130, color = 0x93a6e0, clear = 24 } = {}) {
  const nx = Math.round((x1 - x0) / STEP) + 1, nz = Math.round((z1 - z0) / STEP) + 1, H = new Float32Array(nx * nz), D = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = heightAt(x0 + i * STEP, z0 + j * STEP);
  const k = Math.round(R / STEP), at = (i, j) => H[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    let m = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) m += at(i + Math.round(a * k), j + Math.round(b * k)) / 8;
    const h = H[j * nx + i], steep = Math.max(Math.abs(at(i + 1, j) - h), Math.abs(at(i - 1, j) - h), Math.abs(at(i, j + 1) - h), Math.abs(at(i, j - 1) - h)) / STEP;
    D[j * nx + i] = ss(0.7, 3.5, m - h) * (1 - ss(0.25, 0.6, steep)) * ss(clear, clear + 14, Math.hypot(x0 + i * STEP, z0 + j * STEP));   // der Dorfplatz bleibt klar
  }
  const pos = [], den = [], idx = [], ends = [0];
  for (const y of HEIGHTS) {
    const id = new Map(), v = (i, j) => { const q = j * nx + i; if (!id.has(q)) { id.set(q, den.length); pos.push(x0 + i * STEP, H[q] + y, z0 + j * STEP); den.push(D[q]); } return id.get(q); };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      if (Math.max(D[j * nx + i], D[j * nx + i + 1], D[(j + 1) * nx + i], D[(j + 1) * nx + i + 1]) < 0.02) continue;
      const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); idx.push(a, c, b, b, c, d);
    }
    ends.push(idx.length);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('den', new THREE.Float32BufferAttribute(den, 1)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, amt: { value: 0.4 }, col: { value: new THREE.Color(color) } },
    vertexShader: 'attribute float den; varying float vD; varying vec3 vW; varying float vZ; void main(){ vD = den; vW = position; vec4 mv = viewMatrix * modelMatrix * vec4(position, 1.0); vZ = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float t, amt; uniform vec3 col; varying float vD, vZ; varying vec3 vW;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vW.xz + vW.y * 1.7; float a = n(p * 0.07 + vec2(t * 0.02, t * 0.008)) * 0.65 + n(p * 0.21 - vec2(t * 0.03, 0.0)) * 0.35;
  a = smoothstep(0.32, 0.75, a) * vD * amt * smoothstep(7.0, 28.0, vZ) * (1.0 - smoothstep(90.0, 170.0, vZ));   // in der Nähe keine Kante quer durch Büsche und Zäune, weit draußen übernimmt der Dunst
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}` });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 2; mesh.userData.noAO = true; mesh.castShadow = false; scene.add(mesh);
  return {
    mesh, density: (x, z) => D[Math.max(0, Math.min(nz - 1, Math.round((z - z0) / STEP))) * nx + Math.max(0, Math.min(nx - 1, Math.round((x - x0) / STEP)))],
    setLayers(n) { mesh.visible = n > 0; g.setDrawRange(0, ends[n]); mat.uniforms.amt.value = n === 1 ? 0.42 : 0.3; },
    update(t) { mat.uniforms.t.value = t; },
  };
}
