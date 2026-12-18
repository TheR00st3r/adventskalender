// Wechselnde Nordlichter am Nordpol: vier Formen, die sich alle 40 Sekunden weich ablösen.
// 0 Vorhang (die großen wehenden Bahnen), 1 Bögen quer über den Himmel, 2 Krone mit Strahlen um den Zenit, 3 pulsierende Flecken.
import * as THREE from 'three';

export const AURORA_FORMS = ['Vorhang', 'Bögen', 'Krone', 'Flecken'];
const HOLD = 40, FADE = 8;   // Sekunden je Form, davon die letzten 8 als Überblendung

// Vorhang wie ein echtes Nordlicht: eine dünne, gefaltete Leuchtfläche entlang der Magnetfeldlinien.
// – scharfe, helle grüne Unterkante (Sauerstoff, ~100 km), die sich auf und ab wellt; nach oben lang auslaufend
// – feine senkrechte Strahlen unterschiedlicher Höhe, die langsam seitwärts ziehen; helle Flecken wandern den Vorhang entlang
// – oben rötlich-violett (Sauerstoff in großer Höhe), bei hellen Stellen ein zarter rosa Saum unten (Stickstoff)
// – wo man seitlich auf eine Falte schaut, leuchtet sie dichter (längerer Weg durch die Fläche)
// Nur 1D-Rauschen (je Pixel ein paar Sinus/Hash), damit es billig bleibt. Jede Fläche bekommt ihr Muster aus ihrer Drehung (nicht der Lage: am Nordpol wandern die Flächen mit der Kamera).
export const CURTAIN_V = `uniform float t; varying vec2 vUv; varying float vSeed, vFace;
void main(){
  vUv = uv; vec3 p = position;
  float s = fract(sin(dot(modelMatrix[0].xyz, vec3(12.9898, 78.233, 37.719)))*43758.5453)*20.0; vSeed = s;
  float a1 = p.x*0.016 + t*0.05 + s, a2 = p.x*0.041 - t*0.09 + s*1.7, a3 = p.x*0.093 + t*0.15 + s*2.3;
  p.z += sin(a1)*34.0 + sin(a2)*12.0 + sin(a3)*4.0;
  float dz = cos(a1)*0.544 + cos(a2)*0.492 + cos(a3)*0.372;
  p.y += sin(p.x*0.021 - t*0.07 + s)*8.0 + sin(p.x*0.057 + t*0.12 + s)*3.0;
  vec4 mv = modelViewMatrix*vec4(p, 1.0);
  vFace = abs(dot(normalize(normalMatrix*vec3(-dz, 0.0, 1.0)), normalize(-mv.xyz)));
  gl_Position = projectionMatrix*mv;
}`;
export const CURTAIN_F = `uniform float t, k, g; varying vec2 vUv; varying float vSeed, vFace;
float h1(float n){ return fract(sin(n)*43758.5453); }
float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f); return mix(h1(i), h1(i + 1.0), f); }
void main(){
  float u = vUv.x, y = vUv.y, s = vSeed;
  float ends = smoothstep(0.0, 0.2, u)*(1.0 - smoothstep(0.8, 1.0, u));
  float base = 0.04 + 0.1*n1(u*5.0 + t*0.04 + s);
  float top = base + (0.25 + 0.5*n1(u*3.0 - t*0.03 + s*1.3))*(0.45 + 0.55*ends);
  float yy = (y - base)/(top - base);
  float r = n1(u*95.0 + t*0.35 + s*9.0)*0.6 + n1(u*230.0 - t*0.7 + s)*0.4;
  float rays = 0.3 + 1.1*r*r;
  float reach = 0.5 + 0.7*n1(u*45.0 + t*0.15 + s*5.0);
  float up = exp(-max(yy, 0.0)*1.8)*(1.0 - 0.75*smoothstep(reach*0.5, reach*1.1, yy));
  float rim = exp(-max(yy, 0.0)*16.0);
  float spot = 0.2 + 0.8*smoothstep(0.2, 0.75, n1(u*6.0 - t*0.14 + s*3.0));
  float lower = smoothstep(-0.03, 0.02, yy)*(1.0 - smoothstep(0.82, 1.0, y));
  float I = lower*(up*rays + rim*(0.5 + 0.5*r))*spot*ends*clamp(0.5/max(vFace, 0.12), 0.6, 2.8);
  vec3 c = mix(vec3(0.12, 1.0, 0.42), vec3(0.1, 0.85, 0.62), smoothstep(0.15, 0.6, yy));
  c = mix(c, vec3(0.7, 0.12, 0.42), smoothstep(0.6, 1.1, yy));
  c = mix(c, vec3(1.0, 0.25, 0.6), (1.0 - smoothstep(-0.02, 0.06, yy))*0.55*smoothstep(0.6, 1.0, spot));
  vec3 glow = vec3(0.55, 0.1, 0.4)*0.05*smoothstep(0.5, 1.0, yy)*(1.0 - smoothstep(0.75, 1.0, y))*spot*ends;
  gl_FragColor = vec4(clamp((c*I + glow)*k*g, 0.0, 4.0), 1.0);
}`;
// Material für die Vorhang-Flächen (PlaneGeometry, Breite entlang x, viele x-Segmente). g = Grundhelligkeit, k = Überblendung.
export function curtainMaterial(g = 1) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { t: { value: 0 }, k: { value: 1 }, g: { value: g } }, vertexShader: CURTAIN_V, fragmentShader: CURTAIN_F });
}

// Kuppel: Bögen, Krone und Flecken aus der Blickrichtung berechnet (alle Winkel ganzzahlig vervielfacht, damit keine Naht entsteht)
const DOME_V = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const DOME_F = `varying vec3 vP; uniform float t; uniform vec3 w;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return 0.55*noise(p) + 0.3*noise(p*2.1+7.3) + 0.15*noise(p*4.3+13.1); }
void main(){
  vec3 d = normalize(vP); float h = d.y; if (h < 0.0) discard;
  float a = atan(d.x, -d.z); vec3 c = vec3(0.0);
  if (w.x > 0.001) {
    for (int i = 0; i < 3; i++) { float f = float(i);
      float e = 0.2 + f*0.19 + (0.13 - f*0.025)*cos(a + f*0.7) + 0.035*sin(a*3.0 + t*0.21 + f*2.0) + 0.015*sin(a*7.0 - t*0.33 + f);
      float q = h - e; float band = q < 0.0 ? exp(-q*q/0.00035) : exp(-q/(0.075 - f*0.012));
      float ray = 0.66 + 0.34*sin(a*83.0 + sin(a*17.0 + t*0.8 + f)*3.0 + t*0.6);
      float seg = 0.5 + 0.5*sin(a*2.0 + f*2.4 + t*0.12);
      vec3 col = mix(vec3(0.1,1.0,0.48), vec3(0.1,0.75,0.9), clamp(q*7.0 + f*0.2, 0.0, 1.0));
      c += col*band*ray*(0.25 + 0.75*seg)*(0.75 - f*0.16)*w.x; }
  }
  if (w.y > 0.001) {
    vec3 z = normalize(vec3(0.08 + 0.05*sin(t*0.13), 0.9, -0.42)); vec3 ax = normalize(cross(z, vec3(1,0,0))), ay = cross(z, ax);
    float r = acos(clamp(dot(d, z), -1.0, 1.0)), p = atan(dot(d, ay), dot(d, ax));
    float ray = pow(0.5 + 0.5*sin(p*19.0 + sin(p*5.0 + t*0.5)*3.0 + r*4.0), 3.0)*(0.62 + 0.38*sin(p*43.0 - t*1.1 + sin(p*7.0)*2.0));
    float len = 0.55 + 0.35*noise(vec2(cos(p)*3.0 + t*0.15, sin(p)*3.0));
    float env = smoothstep(0.015, 0.14, r)*(1.0 - smoothstep(len*0.35, len*1.25, r));
    vec3 col = mix(vec3(1.0,0.3,0.7), vec3(0.15,1.0,0.5), smoothstep(0.08, 0.42, r));
    c += col*(ray*env*0.95 + 0.16*exp(-r*r/0.02))*w.y*smoothstep(0.05,0.25,h);
  }
  if (w.z > 0.001) {
    vec2 p = d.xz/(h + 0.32)*3.1;
    float n = fbm(p + vec2(t*0.045, -t*0.02) + 0.5*vec2(noise(p*1.3 + t*0.06), noise(p*1.3 - t*0.05)));
    float patchy = smoothstep(0.5, 0.76, n);
    float pulse = 0.35 + 0.65*pow(0.5 + 0.5*sin(t*1.5 + noise(p*0.8 + 4.0)*19.0), 2.0);
    vec3 col = mix(vec3(0.12,0.95,0.55), vec3(0.85,0.28,0.55), smoothstep(0.55, 0.8, noise(p*0.6 + 31.0)));
    c += col*patchy*pulse*0.62*w.z*smoothstep(0.06, 0.28, h);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// sky: Gruppe, die der Kamera folgt. update(t) je Bild; force(i) hält eine Form fest (Tests), force(null) läuft weiter.
export function createAurora(sky) {
  const common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  const curtain = curtainMaterial(0.9);
  const planes = [[0, 120, -300, 0.1, 1.2], [-260, 110, -80, Math.PI / 2 - 0.3, 0.9], [240, 115, -140, -Math.PI / 2 + 0.5, 0.9], [60, 140, -180, 0.35, 0.8]].map(([x, y, z, ry, sc]) => {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(380 * sc, 130, 120, 1), curtain); a.position.set(x, y, z); a.rotation.y = ry; sky.add(a); return a;
  });
  const dome = new THREE.ShaderMaterial({ ...common, side: THREE.BackSide, uniforms: { t: { value: 0 }, w: { value: new THREE.Vector3() } }, vertexShader: DOME_V, fragmentShader: DOME_F });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(470, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), dome); shell.frustumCulled = false; sky.add(shell);
  const weights = [1, 0, 0, 0];
  let clock = 0, last = null, forced = null;
  function update(t) {
    if (last !== null) clock += Math.min(0.1, Math.max(0, t - last)); last = t;   // zählt nur, während man am Nordpol ist: jeder Besuch macht dort weiter
    if (forced !== null) weights.fill(0)[forced] = 1;
    else { const n = AURORA_FORMS.length, i = Math.floor(clock / HOLD) % n, u = Math.max(0, (clock % HOLD) - (HOLD - FADE)) / FADE, k = u * u * (3 - 2 * u); weights.fill(0); weights[i] = 1 - k; weights[(i + 1) % n] += k; }
    curtain.uniforms.t.value = dome.uniforms.t.value = t;
    curtain.uniforms.k.value = weights[0] + 0.1 * (1 - weights[0]);   // ein Hauch Vorhang bleibt immer
    dome.uniforms.w.value.set(weights[1], weights[2], weights[3]);
    shell.visible = weights[0] < 0.999;
  }
  return {
    update,
    force: (i) => { forced = i === null || i === undefined ? null : i; },
    skip: (sec) => { clock += sec; },
    info: () => { const form = weights.indexOf(Math.max(...weights)); return { form, name: AURORA_FORMS[form], weights: weights.map((v) => +v.toFixed(3)), planes: planes.length }; },
  };
}
