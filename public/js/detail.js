// Feindetail ohne Bilddateien: Bump aus Rauschen (Shader, keine UVs nötig) und echte Bump-Maps für gekachelte Texturen.
// Ein Schalter für alles: setDetail(false) = niedrige Qualität (Uniform auf 0, kein Neu-Kompilieren; der Rauschen-Zweig im Shader entfällt komplett).
// Start niedrig mit ?low in der Adresse; world.js schaltet bei zu niedriger Bildrate ebenfalls ab (degrade).
import * as THREE from 'three';
import { winter } from './schneelicht.js';

// Dunst nach Höhe: in Bodennähe dichter, Gipfel und hohe Hänge bleiben klarer (gilt für alle Materialien mit Nebel)
THREE.ShaderChunk.fog_vertex = THREE.ShaderChunk.fog_vertex.replace('- mvPosition.z', '- mvPosition.z * mix(1.1, 0.7, smoothstep(0.0, 45.0, dot(viewMatrix[1].xyz, mvPosition.xyz) + cameraPosition.y))');

export const U = { value: /[?&]low\b/.test(globalThis.location?.search) ? 0 : 1 };   // gemeinsame Uniform: alle Materialien lesen denselben Wert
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
  if (src.userData.bau) bau(this, src.userData.bau);
  if (src.bumpMap) bumps.add(this);
  return this;
};

// Maßstab des Objekts; gebündelt (buendel.js) steckt er in batchingMatrix statt in modelMatrix. Als Funktion, weil #ifdef nicht mitten in einer Zeile stehen kann.
const SIZE = 'objSize(OBJ_MATRIX)', SIZE_FN = /* glsl */`
#ifdef USE_BATCHING
#define OBJ_MATRIX batchingMatrix
#else
#define OBJ_MATRIX modelMatrix
#endif
vec3 objSize(mat4 m) { return vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz)); }`;
const NOISE = /* glsl */`
varying vec3 vGp;
uniform float uGrain; uniform float uGrainAmt; uniform float uGrainScale; uniform float uFur;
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
  if (uFur > 0.5 && gf > 0.0) {   // Fell: Strähnen in Haarrichtung (nach hinten unten), heller und dunkler
    float st = gNoise(vec3(vGp.x, vGp.y * 0.83 - vGp.z * 0.55, (vGp.y * 0.55 + vGp.z * 0.83) * 0.14) * 110.0) * (1.0 - smoothstep(0.35, 0.9, gfp * 110.0 / uGrainScale));
    gh = gh * 0.45 + st * 0.55; diffuseColor.rgb *= 1.0 + (st - 0.45) * 0.42 * (1.0 - smoothstep(0.35, 0.9, gfp * 110.0 / uGrainScale));
  }
  normal = gPerturb(-vViewPosition, normal, vec2(dFdx(gh), dFdy(gh)) * gf, faceDirection);
}`;

/** Feines Korn (Schnee, Fell, Stoff) per Rauschen im Objektraum: scale = Körner je Einheit, amount = Stärke, fur = mit Haarsträhnen. Nur für Lambert/Standard. */
export function grain(mat, { scale = 30, amount = 0.6, fur = false } = {}) {
  mat.userData.grain = { scale, amount, fur };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = U; sh.uniforms.uGrainAmt = { value: amount }; sh.uniforms.uGrainScale = { value: scale }; sh.uniforms.uFur = { value: fur ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;' + SIZE_FN).replace('#include <begin_vertex>', `#include <begin_vertex>\nvGp = transformed * ${SIZE};   // Objektraum mal Objektmaßstab: gleichmäßig in Metern, auch bei verzerrt skalierten Modellen, und ohne Wandern bei Bewegung`);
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
export const FN = /* glsl */`
float fH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fH(i), fH(i + vec3(1, 0, 0)), f.x), mix(fH(i + vec3(0, 1, 0)), fH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fH(i + vec3(0, 0, 1)), fH(i + vec3(1, 0, 1)), f.x), mix(fH(i + vec3(0, 1, 1)), fH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const EXTRA = {
  plaster: `diffuseColor.rgb *= 0.8 + 0.26 * fN(vFp * 0.8) + 0.1 * fN(vFp * 5.0) + 0.09 * fN(vFp * 26.0);`,   // Kalkputz: wolkig, feines Korn   // Muster im Objektraum (vFp): rock = Gesteinsschichten und Risse, feathers = Federbänder mit dunklen Spitzen und Schuppen, wood = verwittertes Holz mit Moos und Astlöchern
  rock: `float k = 1.0 - smoothstep(0.25, 0.6, length(fwidth(vFp)) * 9.0);
  float s = fN(vFp * vec3(1.1, 3.4, 1.1)), cr = 1.0 - smoothstep(0.0, 0.045, abs(fN(vFp * 2.6 + 4.0) - 0.5)), w = fN(vFp * 0.8 + 9.0);
  diffuseColor.rgb *= (0.68 + 0.55 * s) * (1.0 - 0.5 * cr * k) * mix(vec3(1.0), vec3(1.2, 1.08, 0.92), smoothstep(0.45, 0.8, w) * 0.7);`,
  feathers: `float k = 1.0 - smoothstep(0.25, 0.6, length(fwidth(vFp)) * 8.0);
  float row = vFp.z * 14.0 + fN(vFp * 3.0) * 1.4, f = fract(row), band = smoothstep(0.0, 0.25, f) * (1.0 - smoothstep(0.7, 1.0, f));
  float tip = smoothstep(1.4, 2.6, abs(vFp.x)), sc = fN(vFp * vec3(18.0, 10.0, 18.0));
  diffuseColor.rgb *= (0.62 + 0.55 * band + 0.2 * (sc - 0.5)) * (1.0 - 0.55 * tip * k) * (1.0 + 0.0 * k);`,
  wood: `float k = 1.0 - smoothstep(0.25, 0.6, length(fwidth(vFp)) * 10.0);
  float g1 = fN(vec3(vFp.x * 2.0, vFp.y * 26.0, vFp.z * 26.0)), g2 = fN(vec3(vFp.x * 26.0, vFp.y * 26.0, vFp.z * 2.0)), w = fN(vFp * 1.6 + 3.0), kn = 1.0 - smoothstep(0.0, 0.09, length(fract(vFp.xz * 1.3 + fN(vFp * 2.0)) - 0.5));
  diffuseColor.rgb *= (0.78 + 0.3 * mix(g1, g2, 0.5) + 0.25 * (w - 0.5)) * (1.0 - 0.35 * kn * k);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.3, 0.14) * 0.9, smoothstep(0.58, 0.8, fN(vFp * 3.4 + 7.0)) * 0.55 * k);`,   // wood: letzte Zeile = Moos (kein // im GLSL: dahinter steht die schließende Klammer),
};
export function fabric(mat, kind) {
  const code = EXTRA[kind] || (kind === 'knit' ? KNIT : FOLDS);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFab = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp; uniform float uFab;\n' + FN).replace('#include <map_fragment>', `#include <map_fragment>
{ ${code}
}`);
  };
  mat.customProgramCacheKey = () => 'fabric-' + kind;
  mat.needsUpdate = true; return mat;
}

/** Sammelmaterial der zusammengefassten Figurenteile (figmerge.js). aSty.x: 1 Strick, 2 Falten, 4 unbeleuchtet, negativ Korn (Körnung), aSty.y Kornstärke (negativ = Fell mit Strähnen). */
export function figureShader(mat) {
  mat.userData.figure = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = U; sh.uniforms.uFab = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aP, aEm; attribute vec2 aSty; varying vec3 vGp, vFp, vEm; varying vec2 vSty;' + SIZE_FN)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFp = aP; vEm = aEm; vSty = aSty; vGp = aP * ${SIZE};`);
    const noise = NOISE.replace('uniform float uGrain; uniform float uGrainAmt; uniform float uGrainScale; uniform float uFur;', 'uniform float uGrain; varying vec2 vSty;');
    const apply = APPLY.replace('if (uGrain > 0.5) {', 'if (uGrain > 0.5 && vSty.x < -0.5) {').replace('uFur > 0.5', 'vSty.y < 0.0').replaceAll('uGrainScale', '-vSty.x').replace('uGrainAmt * gKind', 'abs(vSty.y) * gKind');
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
{ float nz = length(vViewPosition), h = dH(vSw.xz) * 0.32 * (1.0 - smoothstep(30.0, 80.0, nz));   // Höhe in Metern: Rippel bis knapp 20 cm, in der Ferne flach
  if (uSpark > 0.5 && nz < 16.0) h += dN(vSw.xz * 3.1 + 5.0) * 0.022 * (1.0 - smoothstep(8.0, 16.0, nz)) + dN(vSw.xz * 11.0) * 0.004 * (1.0 - smoothstep(3.0, 7.0, nz));   // lockerer Pulverschnee: weiche Mulden und Krümel in der Nähe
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



/** Gebaute Dinge im Freien (Häuser, Buden, Zäune): Schnee sieht aus wie der Schneeboden (gleicher Ton, gleiche Zonen in Weltkoordinaten, weiche Mulden), Holz bekommt Maserung, Risse und verwitterte Stellen.
 *  Welche Ecke was ist, steht im Attribut aSf (surfAttr): w = 0 glatt (x = Kornstärke), 1 Schnee, 2..3 rohes Holz, 3..4 gestrichenes Holz (Nachkomma = Ton des Bretts); in Tausendsteln (Int16, spart die Hälfte des Speichers); xyz = Meter im Werkstück, y in Faserrichtung.
 *  kind 'snow' = alles Schnee, ohne Attribut (auch InstancedMesh). */
export function bau(mat, kind = 'mix') {
  mat.userData.bau = kind; delete mat.userData.grain; const all = kind === 'snow';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFab = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vBw; varying vec4 vSf;${all ? '' : ' attribute vec4 aSf;'}`).replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 w = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  w = batchingMatrix * w;
#endif
#ifdef USE_INSTANCING
  w = instanceMatrix * w;
#endif
  vBw = (modelMatrix * w).xyz; vSf = ${all ? 'vec4(0.0, 0.0, 0.0, 1.0)' : 'aSf * 0.001'}; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBw; varying vec4 vSf; uniform float uFab; float bH = 0.0;\n' + FN)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float z = length(vViewPosition);
  if (vSf.w > 0.5 && vSf.w < 1.5) {
    diffuseColor.rgb *= vec3(0.76, 0.83, 0.97);   // Ton des Schneebodens
    if (uFab > 0.5) {
      diffuseColor.rgb *= 0.85 + 0.2 * fN(vBw * 0.31) + 0.14 * fN(vBw * vec3(1.7, 2.4, 1.7) + 7.0);
      if (z < 26.0) bH = (fN(vBw * 3.1 + 5.0) * 0.045 + fN(vBw * 9.0) * 0.009 * (1.0 - smoothstep(4.0, 9.0, z))) * (1.0 - smoothstep(12.0, 26.0, z));
    }
  } else if (vSf.w > 1.5 && uFab > 0.5) {
    vec3 p = vSf.xyz; float raw = 1.0 - 0.55 * step(3.0, vSf.w), px = max(fwidth(p.x), fwidth(p.z)), k = 1.0 - smoothstep(0.25, 0.7, px * 60.0), k2 = 1.0 - smoothstep(0.25, 0.7, px * 18.0);
    float mid = fN(vec3(p.x * 13.0, p.y * 0.9, p.z * 13.0)), fine = fN(vec3(p.x * 60.0, p.y * 2.6, p.z * 60.0)), cw = max(0.05, px * 40.0), cr = (1.0 - smoothstep(0.0, cw, abs(fN(vec3(p.x * 18.0, p.y * 1.3, p.z * 18.0) + 3.0) - 0.5))) * 0.05 / cw;   // Risse nie schmaler als ein Pixel, dafür schwächer (sonst gepunktet)
    float wear = smoothstep(0.45, 0.8, fN(vec3(p.x * 4.0, p.y * 1.1, p.z * 4.0) + 11.0));
    diffuseColor.rgb *= 1.0 + raw * ((fract(vSf.w) - 0.5) * 0.4 + (mid - 0.5) * 0.7 * k2 + (fine - 0.5) * 0.5 * k - cr * 0.38 * k2);
    diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * vec3(1.25, 1.2, 1.2), wear * 0.4 * raw);   // silbrig verwittert
    bH = ((fine - 0.5) * 0.0016 * k - cr * 0.0015 * k2) * raw * (1.0 - smoothstep(5.0, 12.0, z));
  } else if (vSf.x > 0.05 && uFab > 0.5 && z < 12.0) bH = fN(vBw * 16.0) * 0.006 * vSf.x * (1.0 - smoothstep(6.0, 12.0, z));   // Putz und Stein
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dFdx(bH) * r1 + dFdy(bH) * r2)); }`);
  };
  mat.customProgramCacheKey = () => 'bau-' + kind;
  winter?.house(mat, kind);
  mat.needsUpdate = true; return mat;
}
/** Einzelnes Schneematerial im Ton des Schneebodens. */
export const powder = (mat) => bau(mat, 'snow');
const srgb = new THREE.Color();
export function isWood(c) {   // Brauntöne wie in bakekit.grain_k
  const h = srgb.copy(c).getHex(), r = (h >> 16) / 255, g = (h >> 8 & 255) / 255, b = (h & 255) / 255, v = Math.max(r, g, b), s = v ? (v - Math.min(r, g, b)) / v : 0, hu = v === r && r > b ? 60 * (g - b) / (r - Math.min(r, g, b)) : -1;
  return hu >= 10 && hu <= 50 && s >= 0.25 && s <= 0.9 && v >= 0.2 && v <= 0.85;
}
export const isSnow = (c) => c.r > 0.82 && c.b > 0.94 && c.b - c.r > 0.02;   // bläuliches Weiß (Fensterrahmen sind reinweiß)
export const mm = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 1000)));
/** Attribut aSf für ein Werkstück: Faser entlang der längsten Seite. sc = Maßstab des Objekts, kind 0 / 1 / 2 / 3 wie in bau(). */
export function surfAttr(geo, kind, sc, piece, uv) {
  const P = geo.attributes.position, out = new Int16Array(P.count * 4); geo.computeBoundingBox(); const bb = geo.boundingBox, s = [sc.x, sc.y, sc.z], len = ['x', 'y', 'z'].map((k, i) => (bb.max[k] - bb.min[k]) * s[i]);
  const L = len.indexOf(Math.max(...len)), a = (L + 1) % 3, b = (L + 2) % 3, h = (Math.sin(piece * 12.9898) * 43758.5453 % 1 + 1) % 1;
  if (kind) for (let i = 0; i < P.count; i++) {
    if (uv) { out[i * 4] = mm(uv.getX(i) * 1.3); out[i * 4 + 1] = mm(uv.getY(i) * 1.3); } else { out[i * 4] = mm(P.getComponent(i, a) * s[a] + h * 7); out[i * 4 + 1] = mm(P.getComponent(i, L) * s[L] + h * 11); out[i * 4 + 2] = mm(P.getComponent(i, b) * s[b]); }
    out[i * 4 + 3] = mm(kind < 2 ? kind : kind + 0.02 + (uv ? 0.48 : h * 0.96));
  }
  return new THREE.BufferAttribute(out, 4);
}

/** Bäume und Felsen aus Vertexfarben (Wald am Westhang, Weltbäume nach mergeStatic): die Farbe verrät den Teil – braun = Rinde (Längsfurchen, Platten),
 *  grün = Nadeln (Büschel, Strähnen, sonnige gelbgrüne Spitzen), dunkles Blaugrau = Fels (Schichten, Risse), hell = Schnee (feine Schatten). Objektraum, keine UVs. */
export function foliage(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFab = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp; uniform float uFab;\n' + FN)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef USE_COLOR
{ vec3 vc = vColor.rgb; float k = (1.0 - smoothstep(0.25, 0.6, length(fwidth(vFp)) * 12.0)) * uFab, a = atan(vFp.x, vFp.z);
  if (vc.r > vc.g * 1.15 && vc.r > vc.b * 1.4) {
    float n1 = fN(vec3(a * 2.0, vFp.y * 1.1, 0.0)), fr = sin(a * 11.0 + n1 * 5.0 + vFp.y * 0.8) * 0.5 + 0.5, pl = fN(vec3(a * 5.0, vFp.y * 4.0, 2.0));
    diffuseColor.rgb *= 1.0 + ((fr - 0.5) * 0.9 + (pl - 0.5) * 0.5) * k;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.4, 0.26), smoothstep(0.62, 0.85, fN(vFp * vec3(3.0, 1.4, 3.0) + 5.0)) * 0.6 * k);   // Flechten
  } else if (vc.g > vc.r * 1.25) {
    float c1 = fN(vFp * vec3(4.0, 3.0, 4.0)), c2 = fN(vFp * vec3(13.0, 9.0, 13.0)), st = sin(a * 18.0 + c1 * 6.0) * 0.5 + 0.5;
    diffuseColor.rgb *= 1.0 + ((c1 - 0.5) * 0.5 + (c2 - 0.5) * 0.35 + (st - 0.5) * 0.25) * k;
    diffuseColor.rgb += vec3(0.05, 0.045, -0.01) * smoothstep(0.55, 0.9, c1) * k;
  } else if (vc.b > vc.r * 1.12 && max(vc.r, max(vc.g, vc.b)) < 0.6) {
    float s = fN(vFp * vec3(2.0, 7.0, 2.0)), cr = 1.0 - smoothstep(0.0, 0.05, abs(fN(vFp * 4.5) - 0.5));
    diffuseColor.rgb *= (0.7 + 0.6 * s) * (1.0 - 0.45 * cr * k);
  } else { diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.78, 0.85, 0.98)) * (1.0 + (fN(vFp * 7.0) - 0.5) * 0.2 * k); }   // Schnee im Ton des Bodens
}
#endif`);
  };
  mat.customProgramCacheKey = () => 'foliage';
  winter?.foliageSnow(mat);
  mat.needsUpdate = true; return mat;
}

/** Geländeschichten für den Schneeboden (nach drifts() anwenden): steile Hänge werden zu Fels (waagerechte Schichten, Risse, Schneeleisten auf den Absätzen, Weltraum statt UV – nichts wird gestreckt),
 *  flache Flächen wechseln großräumig zwischen Pulver, Harsch und Eisglasur, und die Kachel der Bodentextur wird durch eine zweite Abtastung aufgebrochen. */
export function terrain(mat) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    sh.uniforms.uTer = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNw = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vSw;', `varying vec3 vSw; varying vec3 vNw; uniform float uTer; float gRa = 0.0, gH = 0.0;
${FN}
float tN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453), c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453), d = fract(sin(dot(i + 1.0, vec2(127.1, 311.7))) * 43758.5453);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  #ifdef USE_MAP
    diffuseColor.rgb *= 0.88 + 0.24 * texture2D(map, vMapUv * 0.231 + vec2(0.37, 0.11)).r;
  #endif
  float sl = 1.0 - clamp(vNw.y, 0.0, 1.0), far = 1.0 - smoothstep(40.0, 120.0, length(vViewPosition)), on = step(0.5, uTer);
  vec3 wp = vSw;
  float wob = (tN(wp.xz * 0.07) - 0.5) * 0.16 + (tN(wp.xz * 0.31) - 0.5) * 0.07;
  float ra = smoothstep(0.2, 0.42, sl + wob); vec3 rk = vec3(0.0);
  if (ra > 0.0) {   // Gestein räumlich gerechnet: an schräg stehenden Wänden verzerrt sich nichts mehr zu Strähnen
    float big = fN(wp * vec3(0.33, 0.2, 0.33)), st = sin(wp.y * 1.15 + big * 7.0 + fN(wp * 0.9) * 1.6) * 0.5 + 0.5;
    float cr = fN(wp * vec3(0.75, 0.5, 0.75) + 5.0), gr = mix(0.5, fN(wp * 3.4), far), mid = fN(wp * vec3(2.1, 1.3, 2.1) + 3.0);
    vec3 q = wp + vec3(mid, gr * 0.6, cr) * 1.3; float ck = (1.0 - smoothstep(0.0, 0.028, abs(fN(q * vec3(1.1, 0.42, 1.1) + 21.0) - 0.5))) * smoothstep(0.35, 0.6, cr + (gr - 0.5) * 0.5);   // Risse: schmal, gezackt, mal offen, mal zu
    vec3 rc = mix(vec3(0.19, 0.22, 0.30), vec3(0.43, 0.47, 0.58), st * 0.45 + cr * 0.55) * (0.66 + 0.34 * gr + 0.34 * mid) * (1.0 - 0.5 * ck);
    rc *= mix(vec3(1.0), vec3(1.3, 1.12, 0.92), smoothstep(0.4, 0.75, tN(wp.xz * 0.045 + 3.0)) * 0.7);   // warme Eisen-/Sandsteinbänder zwischen dem Blaugrau
    ra *= 1.0 - 0.8 * smoothstep(0.78, 0.96, st + (gr - 0.5) * 0.12) * (1.0 - smoothstep(0.38, 0.75, sl));   // Schnee bleibt auf den Absätzen liegen
    ra *= on; gRa = ra; gH = (st * 0.4 + big * 0.7 + abs(cr - 0.5) * 1.5 + abs(mid - 0.5) * 0.9 + gr * 0.2 - ck * 0.16) * ra; rk = rc;
  }
  float v1 = tN(wp.xz * 0.02), v2 = tN(wp.xz * 0.09 + 11.0);
  vec3 tint = mix(vec3(0.9, 0.94, 1.0), vec3(1.02, 1.0, 0.97), smoothstep(0.35, 0.65, v1));   // Harsch kühl, Pulver warm
  tint = mix(tint, vec3(0.8, 0.92, 1.04), smoothstep(0.62, 0.8, v2) * 0.7);   // Eisglasur
  diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), tint, on), rk, ra);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (gRa > 0.01) { float h = gH * 0.32 * (1.0 - smoothstep(15.0, 45.0, length(vViewPosition)));
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }`);
  };
  mat.customProgramCacheKey = () => 'sparkle-drifts-terrain';
  return mat;
}
