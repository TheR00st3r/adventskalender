// Feindetail ohne Bilddateien: Bump aus Rauschen (Shader, keine UVs nötig) und echte Bump-Maps für gekachelte Texturen.
// Ein Schalter für alles: setDetail(false) = niedrige Qualität (Uniform auf 0, kein Neu-Kompilieren; der Rauschen-Zweig im Shader entfällt komplett).
// Start niedrig mit ?low in der Adresse; world.js schaltet bei zu niedriger Bildrate ebenfalls ab (degrade).
import * as THREE from 'three';

const U = { value: /[?&]low\b/.test(location.search) ? 0 : 1 };   // gemeinsame Uniform: alle Materialien lesen denselben Wert
const bumps = new Set();
export const detailOn = () => U.value > 0;
export function setDetail(on) { U.value = on ? 1 : 0; for (const m of bumps) m.bumpScale = on ? m.userData.bump : 0; }

/** Echte Bump-Map (braucht UVs): die Textur dient zugleich als Höhenkarte (dunkel = tief). */
export function bumped(mat, tex, scale) {
  mat.bumpMap = tex; mat.userData.bump = scale; mat.bumpScale = U.value ? scale : 0; bumps.add(mat); return mat;
}
// clone() übernimmt weder onBeforeCompile noch die Anmeldung für den Qualitätsschalter: einmal zentral nachholen (betrifft Tönungen, Fell-Leuchten, mergeStatic ...)
const copy0 = THREE.Material.prototype.copy;
THREE.Material.prototype.copy = function (src) {
  copy0.call(this, src);
  if (src.userData.grain && this.userData.grain) grain(this, this.userData.grain);
  if (src.userData.figure) figureShader(this);
  if (src.bumpMap) bumps.add(this);
  return this;
};

const NOISE = /* glsl */`
varying vec3 vGp;
uniform float uGrain; uniform float uGrainAmt; uniform float uGrainScale;
float gKind = 1.0;   // Kornstärke je Vertex (Alpha der Vertexfarbe, von bakekit.py gesetzt)
float gHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1, 0, 0)), f.x), mix(gHash(i + vec3(0, 1, 0)), gHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0, 0, 1)), gHash(i + vec3(1, 0, 1)), f.x), mix(gHash(i + vec3(0, 1, 1)), gHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 gPerturb(vec3 pos, vec3 n, vec2 dH, float face) {   // wie perturbNormalArb aus three.js (bumpmap_pars_fragment)
  vec3 sx = normalize(dFdx(pos)), sy = normalize(dFdy(pos)), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2));
}`;
const APPLY = /* glsl */`
#include <normal_fragment_maps>
if (uGrain > 0.5) {
  vec3 gp = vGp * uGrainScale; vec3 gw = fwidth(gp); float gfp = max(gw.x, max(gw.y, gw.z));   // Pixelgröße in Rauschzellen: Oktaven, die feiner als ein Pixel sind, ausblenden (sonst flimmert es)
  float gh = gNoise(gp) * 0.65 * (1.0 - smoothstep(0.3, 0.8, gfp)) + gNoise(gp * 2.7) * 0.35 * (1.0 - smoothstep(0.3, 0.8, gfp * 2.7));
  #if defined( USE_COLOR_ALPHA )
    gKind = vColor.a;
  #endif
  float gf = uGrainAmt * gKind * (1.0 - smoothstep(8.0, 26.0, length(vViewPosition)));   // in der Ferne flimmert Rauschen nur
  normal = gPerturb(-vViewPosition, normal, vec2(dFdx(gh), dFdy(gh)) * gf, faceDirection);
}`;

/** Feines Korn (Schnee, Fell, Stoff) per Rauschen im Objektraum: scale = Körner je Einheit, amount = Stärke. Nur für Lambert/Standard. */
export function grain(mat, { scale = 30, amount = 0.6 } = {}) {
  mat.userData.grain = { scale, amount };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = U; sh.uniforms.uGrainAmt = { value: amount }; sh.uniforms.uGrainScale = { value: scale };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGp = transformed * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));   // Objektraum mal Objektmaßstab: gleichmäßig in Metern, auch bei verzerrt skalierten Modellen, und ohne Wandern bei Bewegung');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <normal_fragment_maps>', APPLY);
  };
  mat.customProgramCacheKey = () => 'grain';
  mat.needsUpdate = true; return mat;
}

/** Stoff der Dorfbewohner (nur Farbmuster im Objektraum, keine UVs): 'knit' = Maschen für Mütze und Schal, 'folds' = senkrechte Mantelfalten. Uniform U schaltet es ab. */
const KNIT = `float u = atan(vFp.x, vFp.z) * 4.8, v = vFp.y * 34.0, a = abs(fract(u) - 0.5), r = fract(v + a * 1.3);
  float st = smoothstep(0.0, 0.35, r) * (1.0 - smoothstep(0.65, 1.0, r)) * (1.0 - smoothstep(0.36, 0.5, a));
  float k = 1.0 - smoothstep(0.3, 0.7, length(fwidth(vFp)) * 34.0);   // Maschen kleiner als ein Pixel: ausblenden statt flimmern
  diffuseColor.rgb *= 1.0 + (st - 0.45) * 0.55 * k * uFab;`;
const FOLDS = `float a = atan(vFp.x, vFp.z), low = 1.0 - smoothstep(0.4, 0.82, vFp.y);
  diffuseColor.rgb *= 1.0 + (sin(a * 11.0 + sin(vFp.y * 9.0)) * 0.17 * low + sin(a * 23.0 + vFp.y * 31.0) * 0.04) * uFab;`;
export function fabric(mat, kind) {
  const code = kind === 'knit' ? KNIT : FOLDS;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFab = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp; uniform float uFab;').replace('#include <map_fragment>', `#include <map_fragment>
{ ${code} }`);
  };
  mat.customProgramCacheKey = () => 'fabric-' + kind;
  mat.needsUpdate = true; return mat;
}

/** Sammelmaterial der zusammengefassten Figurenteile (figmerge.js). aSty.x: 1 Strick, 2 Falten, 4 unbeleuchtet, negativ Korn (Körnung), aSty.y Kornstärke. */
export function figureShader(mat) {
  mat.userData.figure = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = U; sh.uniforms.uFab = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aP, aEm; attribute vec2 aSty; varying vec3 vGp, vFp, vEm; varying vec2 vSty;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = aP; vEm = aEm; vSty = aSty; vGp = aP * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));');
    const noise = NOISE.replace('uniform float uGrain; uniform float uGrainAmt; uniform float uGrainScale;', 'uniform float uGrain; varying vec2 vSty;');
    const apply = APPLY.replace('if (uGrain > 0.5) {', 'if (uGrain > 0.5 && vSty.x < -0.5) {').replace('vGp * uGrainScale', 'vGp * -vSty.x').replace('uGrainAmt * gKind', 'vSty.y * gKind');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp, vEm; uniform float uFab;\n' + noise)
      .replace('#include <map_fragment>', `#include <map_fragment>
if (vSty.x > 0.5 && vSty.x < 1.5) { ${KNIT} } else if (vSty.x > 1.5 && vSty.x < 2.5) { ${FOLDS} }`)
      .replace('#include <normal_fragment_maps>', apply.replace('  #if defined( USE_COLOR_ALPHA )\n    gKind = vColor.a;\n  #endif\n', ''))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vEm;
if (vSty.x > 3.5) { totalEmissiveRadiance = diffuseColor.rgb; diffuseColor.rgb = vec3(0.0); }`);
  };
  mat.customProgramCacheKey = () => 'figure';
  mat.needsUpdate = true; return mat;
}

/** Verwehungen auf großen Schneeflächen: weite hellere und dunklere Zonen und flache, vom Wind gezogene Rippel (nur Shader). Nach sparkle() anwenden (nutzt dessen Weltposition vSw). */
export function drifts(mat) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vSw;', `varying vec3 vSw;
float dN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453), c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453), d = fract(sin(dot(i + 1.0, vec2(127.1, 311.7))) * 43758.5453); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float dH(vec2 w) { vec2 q = vec2(w.x * 0.86 + w.y * 0.5, -w.x * 0.5 + w.y * 0.86);   // Windrichtung
  float bend = dN(q * 0.11) * 2.4;
  return dN(vec2(q.x * 0.16, q.y * 0.55 + bend)) * 0.75 + dN(vec2(q.x * 0.7, q.y * 2.6 + bend * 3.0)) * 0.16; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb *= (0.84 + 0.22 * dN(vSw.xz * 0.075) + 0.1 * dN(vSw.xz * 0.31 + 7.0)) * (0.8 + 0.34 * smoothstep(0.15, 0.8, dH(vSw.xz)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float h = dH(vSw.xz) * 0.32 * (1.0 - smoothstep(30.0, 80.0, length(vViewPosition)));   // Höhe in Metern: Rippel bis knapp 20 cm, in der Ferne flach
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }`);
  };
  mat.customProgramCacheKey = () => 'sparkle-drifts';
  return mat;
}

/** Schneeglitzern: einzelne Eiskristalle blitzen je nach Blickwinkel kurz auf (Mondlicht-Glitzer, folgt dem Spieler beim Gehen). Wie das Korn: Uniform U schaltet es ab. Nur für Lambert, ohne eigenes onBeforeCompile. */
export function sparkle(mat, { scale = 16, density = 0.05, power = 3.0 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSpark = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSw; uniform float uSpark;
vec3 sHash(vec2 c) { vec3 p = fract(vec3(c.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.xxy + p.yzz) * p.zyx); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uSpark > 0.5) {
  vec2 sp = vSw.xz * ${scale.toFixed(1)}; vec2 sc = floor(sp), sf = fract(sp); vec3 h = sHash(sc);
  float px = max(fwidth(sp.x), fwidth(sp.y));   // Zelle kleiner als ein Pixel: ausblenden, sonst flimmert es nur
  vec3 vd = normalize(vSw - cameraPosition);
  float tw = sin(dot(vd, vec3(9.0, 5.0, 7.0)) * (3.0 + h.z * 5.0) + h.y * 40.0) * 0.5 + 0.5;   // Blickwinkel-Phase: ändert sich beim Gehen, steht im Stillstand
  float on = step(1.0 - ${density.toFixed(3)}, h.x) * pow(smoothstep(0.8, 1.0, tw), 2.0);
  float core = pow(smoothstep(clamp(px * 1.8, 0.02, 0.2), 0.0, length(sf - (0.2 + 0.6 * h.yz))), 1.5);   // winziger Punkt mit hellem Kern
  float fade = (1.0 - smoothstep(0.25, 0.7, px)) * (1.0 - smoothstep(14.0, 40.0, length(vViewPosition)));
  totalEmissiveRadiance += vec3(0.75, 0.88, 1.0) * ${power.toFixed(2)} * on * core * fade;
}`);
  };
  mat.customProgramCacheKey = () => 'sparkle';
  mat.needsUpdate = true; return mat;
}
