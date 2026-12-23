// Licht und Oberflächen der Stube (cabin.js) in einem Shader, ohne echte Lampen in der Szene: PointLights würden jedes Material im Dorf verteuern.
// Schatten kommen aus blockstube.bin (assets/blender/stubenlicht.py): ein 3D-Raster, das je Zelle Eckenschatten und Sichtbarkeit jeder Lampe kennt; Farbe, Abfall,
// Glanz und Flackern rechnet der Shader je Pixel. Die Oberfläche verrät das Alpha der Vertexfarbe (blockstube.py KINDS), die Holzfaser das Attribut aSf (models.js).
import * as THREE from 'three';
import { FN, U } from './detail.js';

const NX = 70, NY = 57, NZ = 60;   // Zellen zu 10 cm, wie in stubenlicht.py
const f = (v) => v.toFixed(3), v3 = (a) => 'vec3(' + a.map(f).join(', ') + ')';
// Lampen: Ort, Farbe, Stärke, Reichweite, Sichtbarkeit (Kanal in vA/vB, 1.0 = ohne Schatten), Regler
const LAMPS = [
  [[0, 0.62, -2.3], [1, 0.47, 0.17], 3.0, 2.6, 'vA.g', 'uGlow.x'],                 // Kamin
  [[0, 2.78, 0.9], [1, 0.76, 0.46], 1.6, 3.2, 'vA.b', 'uGlow.y'],                 // Radleuchter
  [[-2, 1.5, -2.72], [1, 0.74, 0.4], 1.5, 1.7, 'vA.a', '1.0'],                     // Stehlampe
  [[2.7, 0.46, -2.15], [1, 0.4, 0.12], 1.1, 0.7, 'vB.r', 'uGlow.x'],               // Ofenglut
  [[1.1, 3.42, -1.18], [1, 0.72, 0.4], 1.0, 1.2, 'vB.g', 'uGlow.y'],               // Kerze am Bett
  [[1.1, 3.32, -2.85], [1, 0.72, 0.4], 0.8, 1.1, 'vB.g', '1.0'],                   // Laterne am Bett
  [[-2.55, 3.26, -2.37], [1, 0.72, 0.4], 1.2, 1.4, 'vB.b', '1.0'],                 // Laterne auf der Truhe
  [[2.5, 1.9, -1.3], [1, 0.76, 0.48], 0.75, 1.3, '1.0', '1.0'],                    // Aufhellung für die Küchenecke unter der Galerie
  [[2.7, 1.3, 1.8], [1, 0.76, 0.42], 1.3, 1.3, '1.0', 'uGlow.z'],                  // Lichterkette am Christbaum
  [[-0.34, 0.68, -0.88], [1, 0.66, 0.32], 0.6, 0.45, '1.0', 'uGlow.y'],            // Kerze auf dem Tischchen
];
const SHADE = /* glsl */`
{ vec3 N = normalize(vLn), P = vLp; float px = length(fwidth(P)), kd = uKind, gl = 0.0, ex = 24.0, h = 0.0, sheen = 0.0; vec3 tint = vec3(1.0);
#if defined( USE_COLOR_ALPHA )
  if (kd < 0.0) kd = vColor.a;
#endif
  if (kd < 0.0 && diffuseColor.g > diffuseColor.r * 1.6 && diffuseColor.g > diffuseColor.b * 1.3 && diffuseColor.g < 0.2) kd = 0.35;   // Christbaum (ohne Alpha): Tannengrün an der Farbe erkannt
  bool wood = vLs.w > 1.5; float grey = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  if (wood) { gl = 0.16; ex = 26.0; } else if (kd < 0.15) { gl = 1.1; ex = 40.0; } else if (kd > 0.4 && kd < 0.5) { gl = 0.8; ex = 70.0; }
  if (uDet > 0.5) {
    float k1 = 1.0 - smoothstep(0.25, 0.7, px * 18.0), k2 = 1.0 - smoothstep(0.25, 0.7, px * 90.0);   // Muster feiner als ein Pixel ausblenden, sonst flimmert es
    if (wood) {   // Maserung längs der Faser: breite Jahresringe, feine Fasern, einzelne Äste; jedes Brett etwas anders im Ton
      vec3 w = vLs.xyz + fract(vLs.w) * 17.0; float bend = fN(vec3(w.x * 2.5, w.y * 0.7, w.z * 2.5)) * 5.0;
      vec2 kc = vec2(w.x + w.z, w.y * 0.5) * 2.6, kq = fract(kc) - 0.5; float on = step(0.72, fH(vec3(floor(kc), 3.0))), kr = length(kq * vec2(1.0, 1.5)), knot = on * (1.0 - smoothstep(0.03, 0.1, kr));
      float rings = sin((w.x + w.z) * 70.0 + bend * 3.2 + on * 5.0 * smoothstep(0.42, 0.0, kr)) * 0.5 + 0.5, mid = fN(vec3(w.x * 15.0, w.y * 1.1, w.z * 15.0)), fine = fN(vec3(w.x * 95.0, w.y * 3.4, w.z * 95.0));
      float g = (rings - 0.5) * 0.24 * k1 + (mid - 0.5) * 0.5 + (fine - 0.5) * 0.34 * k2;
      tint = (1.0 + (fract(vLs.w * 7.0) - 0.5) * 0.3 + g) * mix(vec3(1.0), vec3(0.9, 0.78, 0.68), clamp(0.5 - g * 1.6, 0.0, 1.0) * 0.6) * (1.0 - 0.55 * knot * k1);
      h = (fine - 0.5) * 0.0012 * k2 + (rings - 0.5) * 0.0007 * k1; gl *= 0.6 + 0.8 * mid;
      if (N.y > 0.85) { gl *= 2.6; ex = 34.0; tint *= 0.86 + 0.24 * fN(P * 1.7); }   // gewachste, unterschiedlich abgelaufene Dielen
    } else if (kd > 0.88 && kd < 0.95) {   // Bruchstein: Wolken, Körner, Risse
      float a = fN(P * 5.0), b = fN(P * 17.0 + 3.0), c = fN(P * 70.0), cr = 1.0 - smoothstep(0.0, 0.05, abs(fN(P * 7.0 + 9.0) - 0.5));
      tint = (0.62 + 0.42 * a + 0.3 * b + (c - 0.5) * 0.34 * k2) * mix(vec3(1.06, 1.0, 0.9), vec3(0.92, 0.98, 1.06), fN(P * 2.6 + 5.0)) * (1.0 - 0.3 * cr * k1);
      h = a * 0.012 + b * 0.007 * k1 + c * 0.0018 * k2 - cr * 0.002 * k1; gl = 0.12;
    } else if (kd > 0.58 && kd < 0.66) {   // geflochtener Teppich: Zöpfe im Kreis (runder Teppich) oder in Reihen
      vec2 q = P.xz - vec2(0.0, -0.55); bool rund = length(q) < 1.66 && P.y < 0.06; float r = rund ? length(q) : P.z, s = rund ? atan(q.y, q.x) * r : P.x;
      float row = fract(r * 24.0), braid = sin(s * 105.0 + floor(r * 24.0) * 2.4 + abs(row - 0.5) * 5.0) * 0.5 + 0.5, gap = smoothstep(0.0, 0.22, row) * (1.0 - smoothstep(0.78, 1.0, row)), kk = 1.0 - smoothstep(0.2, 0.55, px * 24.0);
      tint = vec3(0.98 + (gap - 0.75) * 0.5 * kk + (braid - 0.5) * 0.34 * kk + (fN(P * 6.0) - 0.5) * 0.3); h = (gap * 0.6 + braid * 0.4) * 0.004 * kk; sheen = 0.1;
    } else if (kd > 0.5 && kd < 0.58) {   // Stoff: Gewebe auf der Fläche, weiche Falten, heller Flor am Rand
      vec3 an = abs(N); vec2 q = an.y > an.x && an.y > an.z ? P.xz : an.x > an.z ? P.zy : P.xy; vec2 t2 = sin(q * 620.0); float kk = 1.0 - smoothstep(0.2, 0.5, px * 100.0), fold = fN(P * vec3(5.0, 3.0, 5.0)), nap = fN(P * 26.0);
      tint = vec3(0.6 + 0.34 * fold + 0.2 * nap + t2.x * t2.y * 0.16 * kk); h = fold * 0.02 + t2.x * t2.y * 0.0005 * kk; sheen = 0.5;
    } else if (kd > 0.3 && kd < 0.4) {   // Tannengrün: Nadelbüschel
      float a = fN(P * 34.0), b = fN(vec3(P.x + P.y, P.y - P.z, P.z + P.x) * vec3(150.0, 40.0, 90.0)); tint = vec3(0.5 + 0.55 * a + 0.5 * b) * mix(vec3(0.85, 1.0, 0.95), vec3(1.15, 1.06, 0.75), a); h = a * 0.012 + b * 0.004 * k2;
    } else if (kd > 0.24 && kd < 0.3) {   // Korbgeflecht
      float a = sin(P.y * 210.0), b = sin((P.x - P.z) * 95.0 + step(0.0, a) * 3.14); tint = vec3(0.82 + (a * 0.14 + b * 0.2) * k1 + 0.3 * (fN(P * 12.0) - 0.2)); h = (a * 0.3 + b) * 0.002 * k1;
    } else if (kd > 0.17 && kd < 0.23) {   // Fell
      float a = fN(vec3(P.x * 1.2 + P.z * 0.3, P.y * 0.8, P.z) * vec3(38.0, 120.0, 130.0)), b = fN(P * 14.0); tint = vec3(0.74 + 0.34 * a * k2 + 0.17 * (1.0 - k2) + 0.2 * b); h = a * 0.003 * k2; sheen = 0.35;
    } else if (kd < 0.15) { tint = vec3(0.92 + 0.16 * fN(P * 22.0));   // Messing und Eisen
    } else if (kd > 0.95 || kd < 0.0) { tint = vec3(0.92 + 0.1 * fN(P * 9.0) + 0.06 * fN(P * 60.0)); h = fN(P * 30.0) * 0.001 * k1; }
    vec3 sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1) * (gl_FrontFacing ? 1.0 : -1.0);
    if (abs(det) > 1e-12) N = normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }
  vec3 flat_ = normalize(vLn), at = (P + flat_ * 0.075 + vec3(${f(NX / 20)}, 0.0, ${f(NZ / 20)})) / vec3(${f(NX / 10)}, ${f(NY / 10)}, ${f(NZ / 10)}), V = normalize(vLc - P);
  vec4 vA = texture(uVolA, at), vB = texture(uVolB, at);
  float ao = smoothstep(0.08, 0.78, vA.r); vec3 L = mix(vec3(0.105, 0.066, 0.05), vec3(0.2, 0.135, 0.088), N.y * 0.5 + 0.5) * (0.22 + 0.95 * ao) * 1.45, S = vec3(0.0), D, e; float d, a, n;
${LAMPS.map(([p, c, k, r, vis, gain]) => `  D = ${v3(p)} - P; d = length(D); D /= d; a = ${f(k)} * ${gain} * ${vis} / (1.0 + d * d * ${f(1 / (r * r))}) * (0.45 + 0.55 * ao); n = dot(N, D); e = ${v3(c)} * a; L += e * max(0.0, n * 0.92 + 0.08); if (gl > 0.0 && n > 0.0) S += e * pow(max(0.0, dot(N, normalize(D + V))), ex);`).join('\n')}
  D = vec3(0.0, 2.5, 2.3) - vec3(0.0, P.yz); d = length(D); L += vec3(1.0, 0.76, 0.42) * 0.34 / (1.0 + d * d) * (0.3 + 0.7 * ao) * max(0.0, dot(N, D / d) * 0.75 + 0.25);   // Lichterketten quer vor der Eingangswand
  { float t = (P.x + 3.5) / uMoon.x * -1.0; vec2 o = vec2(1.57, -0.3), i0 = P.yz + uMoon.yz * (t - 0.06) - o, i1 = P.yz + uMoon.yz * (t + 0.6) - o, im = P.yz + uMoon.yz * (t + 0.2) - o; float s = 0.012 + 0.012 * max(t, 0.0);   // Mondlicht durchs linke Fenster: Innenrahmen, Außenrahmen, Sprossenkreuz
    vec2 m = smoothstep(vec2(s), vec2(-s), abs(i0) - vec2(0.42, 0.56)) * smoothstep(vec2(s), vec2(-s), abs(i1) - vec2(0.42, 0.56)) * smoothstep(vec2(0.02 - s), vec2(0.02 + s), abs(im));
    L += vec3(0.36, 0.58, 1.0) * 2.6 * m.x * m.y * vB.a * max(0.0, dot(N, uMoon)) * step(-3.45, P.x); }
  // Stammwand: Fugen dunkel; was nach außen zeigt (Balkenenden, Randstreifen), bleibt dunkel, sonst leuchtet die Stube durch die Fugen
  vec2 aus = vec2(abs(P.x) - 3.46, abs(P.z) - 2.96), zu = vec2(sign(P.x) * flat_.x, sign(P.z) * flat_.z);
  if (uWall > 0.5) tint *= mix(1.0, 0.32, smoothstep(0.02, 0.13, max(aus.x, aus.y)) * step(P.y, 3.2));
  if ((aus.x > 0.0 && zu.x > 0.45) || (aus.y > 0.0 && zu.y > 0.45)) tint *= 0.1;
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0); vec3 spec = kd < 0.15 && !wood ? mix(vec3(grey), diffuseColor.rgb, 0.8) * 1.4 : vec3(0.75);
  L *= 1.0 / max(1.0, max(L.r, max(L.g, L.b)) / 1.12);   // gemeinsam dämpfen, sonst kippt Feuerschein ins Gelbgrüne
  diffuseColor.rgb = diffuseColor.rgb * max(tint, 0.0) * L * (1.0 + sheen * rim * 1.6) + spec * S * gl * 0.5; diffuseColor.rgb = min(diffuseColor.rgb, vec3(1.02)); }   // unter der Leuchtschwelle bleiben
`;

/** org: Bodenmitte der Stube in Weltkoordinaten, cR/sR: Drehung des Hauses. */
export function createStubenlicht({ org, cR, sR }) {
  const vol = (data, w = 1, h = 1, d = 1) => { const t = new THREE.Data3DTexture(data, w, h, d); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const uni = {
    uVolA: { value: vol(new Uint8Array([190, 150, 150, 150])) }, uVolB: { value: vol(new Uint8Array([150, 150, 150, 0])) },   // Rückfall ohne Datei: gleichmäßiges Licht ohne Schatten
    uGlow: { value: new THREE.Vector3(1, 1, 0) },   // x: Feuer, y: Kerzen, z: Lichterkette am Baum
    uOrg: { value: org }, uCs: { value: new THREE.Vector2(cR, sR) }, uMoon: { value: new THREE.Vector3(-0.622, 0.742, -0.251) }, uDet: U,
  };
  const mats = new Map();
  /** Stubenmaterial zu einem vorhandenen Material; kind: Materialart, wenn die Vertexfarben kein Alpha haben, wall: Blockwände aus dem Hausmodell. */
  function mat(m, { kind = -1, wall = false } = {}) {
    const key = m.uuid + kind + wall; let o = mats.get(key); if (o) return o;
    o = new THREE.MeshBasicMaterial({ color: m.color, map: m.map || null, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest }); o.name = m.name;
    o.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni, { uKind: { value: kind }, uWall: { value: wall ? 1 : 0 } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSf; varying vec3 vLp, vLn, vLc; varying vec4 vLs; uniform vec3 uOrg; uniform vec2 uCs;\nvec3 inRoom(vec3 d) { return vec3(d.x * uCs.x - d.z * uCs.y, d.y, d.x * uCs.y + d.z * uCs.x); }')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = inRoom((modelMatrix * vec4(transformed, 1.0)).xyz - uOrg); vLn = inRoom(mat3(modelMatrix) * normal); vLc = inRoom(cameraPosition - uOrg); vLs = aSf * 0.001;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp, vLn, vLc; varying vec4 vLs; uniform highp sampler3D uVolA, uVolB; uniform vec3 uGlow, uMoon; uniform float uDet, uKind, uWall;\n' + FN)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + SHADE);
    };
    o.customProgramCacheKey = () => 'stube'; mats.set(key, o); return o;
  }
  /** Alle beleuchteten Meshes unter root auf Stubenlicht umstellen (Leuchtendes bleibt, wie es ist). */
  const apply = (root, opts) => root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && !o.material.isMeshBasicMaterial) o.material = mat(o.material, opts); });
  async function load() {
    const r = await fetch('/models/blockstube.bin'); if (!r.ok) throw new Error('blockstube.bin ' + r.status);
    const b = new Uint8Array(await r.arrayBuffer()), n = NX * NY * NZ * 4; if (b.length !== 2 * n) throw new Error('blockstube.bin: ' + b.length + ' Bytes');
    uni.uVolA.value = vol(b.subarray(0, n), NX, NY, NZ); uni.uVolB.value = vol(b.subarray(n), NX, NY, NZ);
  }
  return { mat, apply, load, glow: uni.uGlow.value, get shadows() { return uni.uVolA.value.image.width === NX; } };
}
