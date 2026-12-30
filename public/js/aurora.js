// Nordlichter (Dorf und Nordpol): fünf lange, zusammenhängende Bänder, die sich je nach Szene zu anderen Bildern ordnen.
// Es gibt keine Stillstände und keine Sprünge: alle Werte der Bänder laufen auf einer durchgehenden, glatten Kurve (Catmull-Rom) durch die
// fünf Szenen, jedes Band leicht zeitversetzt – nirgends Anfahren oder Abbremsen. Von einer Szene zur nächsten dauert es 70 Sekunden.
//   0 Weit hinten  – ein langes Band ganz hinten, dazu zwei schwächere
//   1 Langes Band  – ein durchgehender Streifen quer über den Norden, dahinter ein zweiter
//   2 Über Kopf    – Bänder kommen von oben und laufen nach vorn zum Horizont weg
//   3 Schichten    – nah, mittel und fern hintereinander, auch die Mitte ist gefüllt
//   4 Fleck        – ein kompakter heller Fleck am Himmel mit schwachem Schleier
// Gezeichnet wird leuchtende Luft statt bemalter Flächen (es gibt also keine Ränder), in drei Schritten:
//   1. Karte von oben: wo Licht steht, wie hoch es reicht, wie violett es ist. Langsam verwirbelt, daraus werden Falten und eingerollte Enden.
//   2. Himmelsbild (rundum × Höhe): jeder Blickstrahl sammelt das Licht auf seinem Weg durch die Karte ein.
//   3. Kuppel: legt das Himmelsbild weichgezeichnet über die Szene.
// 1 und 2 sind kleine Zwischenbilder und rechnen abwechselnd in verschiedenen Bildern (siehe QUALITY), das hält die Last klein und gleichmäßig.
// Zum Durchschauen: Adresse ?nlspeed=10 lässt Szenen und Übergänge 10-mal so schnell laufen.
import * as THREE from 'three';

export const AURORA_FORMS = ['Weit hinten', 'Langes Band', 'Über Kopf', 'Schichten', 'Fleck'];
const HOLD = 70;   // Sekunden von einer Szene zur nächsten (ein Abschnitt der durchgehenden Kurve)
const STAGGER = 0.18;   // jedes Band läuft um so viele Abschnitte versetzt zum vorigen
const SPEED = (typeof location !== 'undefined' && Number(new URLSearchParams(location.search).get('nlspeed'))) || 1;   // Adresse ?nlspeed=10: Szenen und Übergänge 10-mal so schnell (zum Anschauen)
// Güte je Grafikstufe: Größe von Karte und Himmelsbild, neu gerechnet alle n Bilder (die Shader bleiben gleich, ein Wechsel übersetzt nichts neu)
const QUALITY = [
  { map: [416, 320], sky: [896, 288], every: 5 },
  { map: [624, 480], sky: [1344, 432], every: 4 },
  { map: [832, 640], sky: [1792, 576], every: 3 },
];
const N = 5;   // Bänder
const BOX = [-660, -830, 660, 190];   // Ausschnitt der Karte in Metern um die Kamera: x0, z0, x1, z1 (Norden ist -z)
const EL0 = 0.06;   // darunter (rad über dem Horizont) steht nie Nordlicht

const NOISE = `float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`;
const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// Karte: R = Licht, G = Licht·Unterkante/100, B = Licht·Höhe/100, A = Licht·Violett (mit dem Licht gewichtet, damit sich überlagernde Bänder mischen)
const MAP_FS = `varying vec2 vUv; uniform float t, act; uniform vec4 A[${N}], B[${N}], C[${N}], box; uniform vec2 D[${N}]; ${NOISE}
void main(){
  vec2 p = mix(box.xy, box.zw, vUv);
  vec2 w1 = vec2(n2(p*0.0075 + vec2(t*0.005, 3.1)), n2(p*0.0075 + vec2(7.7, -t*0.004))) - 0.5;   // große, träge Wirbel
  vec2 w2 = vec2(n2(p*0.021 + w1*2.0 + vec2(11.3, t*0.009)), n2(p*0.021 + w1*2.0 + vec2(-t*0.008, 5.9))) - 0.5;   // kleinere darin
  vec2 pw = p + w1*95.0 + w2*34.0;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${N}; i++) {
    float W = C[i].y; if (W < 0.004) continue;
    float k = C[i].w, blur = D[i].x, vio = D[i].y;
    vec2 dir = vec2(cos(A[i].z), -sin(A[i].z)), perp = vec2(-dir.y, dir.x), q = pw - A[i].xy;
    float u = dot(q, dir)/A[i].w; if (abs(u) >= 1.0) continue;
    float br = 1.0 + 0.12*sin(t*0.06 + k*3.0), f1 = 3.14159*B[i].y;
    float lat = B[i].x*br*(sin(u*f1 + B[i].z) + 0.35*sin(u*f1*2.3 + B[i].z*1.7));
    float dl = B[i].x*br*f1/A[i].w*(cos(u*f1 + B[i].z) + 0.805*cos(u*f1*2.3 + B[i].z*1.7));
    float d = (dot(q, perp) - lat)/sqrt(1.0 + dl*dl); if (abs(d) > 110.0) continue;   // Abstand zur Bahn des Bandes
    float s = u*0.5 + 0.5, L = A[i].w/420.0;
    float ends = smoothstep(0.0, 0.25, s)*(1.0 - smoothstep(0.75, 1.0, s));
    // Strahlen: entstehen und vergehen an Ort und Stelle (Zeit als eigene Rauschdimension), wandern nicht seitwärts; blur lässt sie verschmelzen
    float r = n2(vec2(s*L*46.0 + k*50.0, t*0.07))*0.6 + n2(vec2(s*L*120.0 + k*9.0, t*0.10 + k))*0.4;
    float rays = mix(0.04 + 3.6*r*r*r, 0.22 + 1.9*r*r, blur);
    float seg = mix(1.0, 0.3 + 0.7*smoothstep(0.2, 0.8, n2(vec2(s*3.0 + k, t*0.03))), 0.35 + 0.65*C[i].z);
    float glow = 0.55 + 0.9*smoothstep(0.25, 0.85, n2(vec2(s*L*6.5 + k*2.0, t*0.045)));
    float wd = mix(6.0, 9.0, blur);
    float core = exp(-d*d/(wd*wd)), veil = 0.05*exp(-abs(d)/26.0)*smoothstep(110.0, 60.0, abs(d));
    float E = W*ends*seg*glow*(core*rays + veil*(0.6 + 0.4*r));
    float hv = n2(vec2(s*L*5.0 + k*5.0, t*0.03)), hr = n2(vec2(s*L*70.0 + k*13.0, t*0.06));
    float base = B[i].w + 26.0*(n2(vec2(s*L*7.0 + k*3.0, t*0.035)) - 0.5) + 16.0*(hr - 0.5);   // ausgefranster Saum statt Linie
    float hh = C[i].x*(0.32 + 0.45*hv + 0.38*hr*(1.0 - 0.4*blur))*(0.55 + 0.45*ends);
    sum += E*vec4(1.0, base*0.01, hh*0.01, vio);
  }
  vec2 e = min(vUv, 1.0 - vUv);
  gl_FragColor = sum*(0.95 + 0.95*act*act)*smoothstep(0.0, 0.04, min(e.x, e.y));   // am Rand der Karte auf null
}`;
const SKY_FS = `varying vec2 vUv; uniform sampler2D map; uniform vec4 box; uniform float expo; uniform vec3 cG, cV;
const int ST = 96;   // mit 60 bleiben an eng gefalteten Bändern feine Querrillen sichtbar
void main(){
  float az = (vUv.x*2.0 - 1.0)*3.14159265, el = mix(${EL0.toFixed(3)}, 1.5707963, vUv.y);
  vec3 d = vec3(sin(az)*cos(el), sin(el), -cos(az)*cos(el));
  // Weg des Blickstrahls durch die Schicht zwischen 75 und 560 m Höhe, begrenzt auf den Ausschnitt der Karte
  float a = 75.0/d.y, b = min(560.0/d.y, min((d.x > 0.0 ? box.z : -box.x)/max(abs(d.x), 1e-4), (d.z > 0.0 ? box.w : -box.y)/max(abs(d.z), 1e-4)));
  if (a >= b) { gl_FragColor = vec4(0.0); return; }
  float ds = (b - a)/float(ST), j = 0.125 + 0.5*mod(floor(gl_FragCoord.x), 2.0) + 0.25*mod(floor(gl_FragCoord.y), 2.0);   // vier versetzte Abtastungen je 2×2 Pixel; der Weichzeichner der Kuppel mittelt sie genau aus (wie 384 Schritte, ohne Ringe)
  vec3 col = vec3(0.0);
  for (int i = 0; i < ST; i++) {
    vec3 p = d*(a + (float(i) + j)*ds);
    vec4 m = textureLod(map, (p.xz - box.xy)/(box.zw - box.xy), 0.0); if (m.r < 0.002) continue;
    float yy = (p.y - m.g/m.r*100.0)/(m.b/m.r*100.0), vio = m.a/m.r;
    float prof = smoothstep(-0.11, 0.07, yy)*exp(-max(yy, 0.0)*1.9)*(1.0 - smoothstep(1.1, 2.1, yy));   // unten weich an, nach oben langsam aus
    float g = smoothstep(0.22, 1.15, yy*(0.5 + 0.5*vio));   // direkt grün -> violett, kein Blau dazwischen; vio (Welle je Band) bestimmt, wie viel Violett
    col += mix(cG, cV*(0.75 + 0.35*vio), g)*m.r*prof;
  }
  gl_FragColor = vec4(col*ds*expo*smoothstep(0.0, 0.10, vUv.y), 1.0);
}`;
const DOME_VS = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }`;
const DOME_FS = `varying vec3 vP; uniform sampler2D sky; uniform vec2 px; uniform float gain;
void main(){
  vec3 d = normalize(vP); vec2 uv = vec2(atan(d.x, -d.z)/6.2831853 + 0.5, (asin(clamp(d.y, -1.0, 1.0)) - ${EL0.toFixed(3)})/(1.5707963 - ${EL0.toFixed(3)}));
  if (uv.y < 0.0) discard;
  vec2 q = vec2(px.x, -px.y);
  vec3 c = texture2D(sky, uv).rgb*0.25;
  c += (texture2D(sky, uv + vec2(px.x, 0.0)).rgb + texture2D(sky, uv - vec2(px.x, 0.0)).rgb + texture2D(sky, uv + vec2(0.0, px.y)).rgb + texture2D(sky, uv - vec2(0.0, px.y)).rgb)*0.125;
  c += (texture2D(sky, uv + px).rgb + texture2D(sky, uv - px).rgb + texture2D(sky, uv + q).rgb + texture2D(sky, uv - q).rgb)*0.0625;
  // erst nach dem Mitteln weich begrenzen (sonst blieben feine Wellen stehen) und satt halten: überlagerte Bänder brennen sonst weiß aus
  float M = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  gl_FragColor = vec4(max(c - 0.35*lo, 0.0)*(1.0 - exp(-M))/max(M, 1e-4)*gain, 1.0);
}`;

// Band: [Mitte x, Mitte z, Richtung, Länge, Schwung, Windungen, Phase, Höhe unten, Höhe des Bandes, Gewicht, Lückigkeit]; Norden ist -z, Richtung 0 = ost-west.
const B = (...v) => v;
const SCENES = [
  { act: 1.0, bands: [B(0, -600, 0.05, 320, 60, 1.2, 0.5, 100, 290, 1.1, 0.1), B(170, -640, -0.2, 240, 45, 0.8, 2.0, 120, 250, 0.8, 0.4), B(-210, -570, 0.25, 240, 50, 1.0, 4.0, 110, 240, 0.65, 0.4), B(0, -420, 0, 300, 40, 1, 1, 110, 200, 0, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3)] },
  { act: 0.85, bands: [B(0, -380, 0.12, 470, 70, 0.9, 1.0, 110, 240, 1, 0), B(60, -640, -0.1, 340, 50, 1.0, 3.0, 120, 210, 0.55, 0.15), B(0, -600, 0.05, 300, 40, 1, 0.5, 100, 200, 0, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3), B(0, -500, 0, 300, 40, 1, 1, 110, 200, 0, 0.3)] },
  { act: 0.9, bands: [B(0, -280, 1.5708, 420, 35, 1.0, 0.3, 150, 270, 1, 0.1), B(130, -340, 1.38, 330, 50, 0.9, 2.2, 140, 250, 0.75, 0.2), B(-150, -330, 1.78, 330, 45, 1.1, 4.4, 140, 250, 0.6, 0.2), B(0, -640, 0.05, 300, 40, 1, 0.5, 100, 200, 0.3, 0.4), B(0, -500, 0, 300, 40, 1, 1, 110, 200, 0, 0.3)] },
  { act: 0.65, bands: [B(0, -190, 0.1, 330, 40, 1.1, 0.8, 150, 230, 0.85, 0.25), B(0, -360, -0.05, 450, 60, 1.0, 2.4, 125, 240, 0.95, 0.2), B(30, -500, 0.12, 420, 55, 0.9, 3.9, 115, 220, 0.85, 0.2), B(-20, -650, -0.08, 300, 45, 1.2, 5.1, 105, 210, 0.65, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3)] },
  { act: 0.5, bands: [B(0, -480, 0, 200, 25, 0.6, 1.2, 110, 230, 1, 0.3), B(40, -560, 0.1, 480, 30, 0.5, 3.1, 100, 200, 0.35, 0.2), B(0, -600, 0, 300, 40, 1, 1, 100, 200, 0, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3), B(0, -420, 0, 300, 40, 1, 1, 110, 200, 0, 0.3)] },
];

// Catmull-Rom durch vier Stützwerte, u in 0..1 zwischen p1 und p2: stetige Geschwindigkeit, also kein Anfahren/Abbremsen an den Szenen
const cr = (p0, p1, p2, p3, u) => 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
const wrap = (i) => ((i % SCENES.length) + SCENES.length) % SCENES.length;
function sampleBand(b, tt, out) {
  const f = Math.floor(tt), u = tt - f, a = SCENES[wrap(f - 1)].bands[b], c = SCENES[wrap(f)].bands[b], d = SCENES[wrap(f + 1)].bands[b], e = SCENES[wrap(f + 2)].bands[b];
  for (let j = 0; j < out.length; j++) out[j] = cr(a[j], c[j], d[j], e[j], u);
  out[9] = Math.min(1.1, Math.max(0, out[9])); out[10] = Math.min(1, Math.max(0, out[10]));
}
function sampleAct(tt) { const f = Math.floor(tt), u = tt - f; return cr(SCENES[wrap(f - 1)].act, SCENES[wrap(f)].act, SCENES[wrap(f + 1)].act, SCENES[wrap(f + 2)].act, u); }

// parent: Gruppe, die der Kamera folgt (Position setzt der Aufrufer); north = Drehung um die Hochachse, damit „Norden“ dort liegt, wo das Nordlicht stehen soll.
// update(t) je Bild, danach render(renderer) vor dem Zeichnen der Szene; force(i) hält eine Szene sofort fest (Tests), force(null) läuft weiter; skip(sec) springt in der Zeit.
export function createAurora(parent, { north = 0, quality = 2 } = {}) {
  const root = new THREE.Group(); root.rotation.y = north; parent.add(root);
  const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const mapRT = target(), skyRT = target(); skyRT.texture.wrapS = THREE.RepeatWrapping;   // rundum ohne Naht
  const box = { value: new THREE.Vector4(...BOX) }, vecs = (V) => ({ value: Array.from({ length: N }, () => new V()) });
  const pass = { vertexShader: QUAD_VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const mapMat = new THREE.ShaderMaterial({ ...pass, fragmentShader: MAP_FS, uniforms: { t: { value: 0 }, act: { value: 0.5 }, A: vecs(THREE.Vector4), B: vecs(THREE.Vector4), C: vecs(THREE.Vector4), D: vecs(THREE.Vector2), box } });
  const skyMat = new THREE.ShaderMaterial({ ...pass, fragmentShader: SKY_FS, uniforms: { map: { value: mapRT.texture }, box, expo: { value: 0.045 }, cG: { value: new THREE.Vector3(0.10, 1.0, 0.40) }, cV: { value: new THREE.Vector3(0.80, 0.18, 0.76) } } });
  const passes = new THREE.Scene(), cam = new THREE.Camera(), quadGeo = new THREE.PlaneGeometry(2, 2);
  const [mapQuad, skyQuad] = [mapMat, skyMat].map((m) => { const q = new THREE.Mesh(quadGeo, m); q.frustumCulled = false; passes.add(q); return q; });
  // Mischung: nur die Farbe addieren und den Alphakanal des Bildes unberührt lassen (bei normalem Additiv wird Alpha dort 2, und der Himmel wirkt dunkler)
  const domeMat = new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: DOME_FS, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { sky: { value: skyRT.texture }, px: { value: new THREE.Vector2() }, gain: { value: 0.85 } } });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); dome.frustumCulled = false; dome.visible = false; root.add(dome);   // Far-Plane der Kamera: 800

  const bands = SCENES[0].bands.map((b, i) => ({ cur: b.slice(), seed: i * 1.7 + 0.5, blur: 0.55, vio: 1 }));
  let act = SCENES[0].act, clock = 0, last = null, forced = null, scene = 0, blurFix = null, q = null, step = 0, full = true, ready = 0;   // full: beide Zwischenbilder sofort neu; ready: 0 Shader noch nicht angefragt, 1 werden übersetzt, 2 fertig
  function setQuality(n) {
    const v = QUALITY[n]; if (!v || v === q) return; q = v; full = true;
    mapRT.setSize(...q.map); skyRT.setSize(...q.sky); domeMat.uniforms.px.value.set(1 / q.sky[0], 1 / q.sky[1]);
  }
  setQuality(quality);
  function update(t) {
    const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t; clock += dt * SPEED;   // zählt nur, solange die Szene sichtbar ist: jeder Besuch macht dort weiter
    const pos = clock / HOLD;
    scene = wrap(Math.round(pos));
    if (forced === null) { bands.forEach((b, i) => sampleBand(i, pos - i * STAGGER, b.cur)); act = sampleAct(pos); }
    const u = mapMat.uniforms; u.t.value = t; u.act.value = act;
    bands.forEach((b, i) => {
      // Verschwimmen: immer deutlich verschmolzen (0,55), dazu eine langsame Welle je Band (Periode ~80 s, zeitversetzt) bis ~0,85
      const w = 0.5 + 0.5 * Math.sin(clock * 2 * Math.PI / 80 + i * 1.9) * (0.7 + 0.3 * Math.sin(clock * 2 * Math.PI / 193 + i));
      b.blur = blurFix !== null ? blurFix : 0.55 + 0.3 * Math.max(0, Math.min(1, w));
      b.vio = 0.45 + 1.6 * (0.5 + 0.5 * Math.sin(clock * 2 * Math.PI / 130 + i * 2.3 + 1.0));   // Violett: mal mehr, mal weniger, je Band zeitversetzt (Periode ~130 s)
      const v = b.cur; u.A.value[i].set(v[0], v[1], v[2], v[3]); u.B.value[i].set(v[4], v[5], v[6], v[7]); u.C.value[i].set(v[8], v[9], v[10], b.seed); u.D.value[i].set(b.blur, b.vio);
    });
  }
  // Karte und Himmelsbild rechnen, abwechselnd in verschiedenen Bildern. Vor dem Zeichnen der Szene aufrufen, nicht mittendrin (ein Wechsel des Zielpuffers im Bild ist auf Handys teuer).
  function render(renderer) {
    if (ready === 1) return;
    const map = full || step === 0, sky = full || step === 1; step = full ? 2 : (step + 1) % q.every; if (ready && !map && !sky) return;
    const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    try {
      if (!ready) {   // beim ersten Mal die Shader nebenher übersetzen lassen; bis dahin bleibt der Himmel ohne Nordlicht, statt dass das Bild steht
        ready = 1; const done = () => { ready = 2; full = true; }; renderer.setRenderTarget(mapRT); renderer.compileAsync(passes, cam).then(done, done); return;
      }
      mapQuad.visible = true; skyQuad.visible = false; if (map) { renderer.setRenderTarget(mapRT); renderer.render(passes, cam); }
      mapQuad.visible = false; skyQuad.visible = true; if (sky) { renderer.setRenderTarget(skyRT); renderer.render(passes, cam); }
      full = false; dome.visible = true;
    } finally { renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = auto; }
  }
  return {
    update, render, setQuality,
    force: (i) => { forced = i === null || i === undefined ? null : i; full = true; if (forced !== null) { scene = forced; clock = forced * HOLD; bands.forEach((b, k) => { b.cur = SCENES[forced].bands[k].slice(); }); act = SCENES[forced].act; } },   // hält Szene i fest; mit null läuft es von dort weiter
    skip: (sec) => { clock += sec; full = true; },
    setNorth: (a) => { root.rotation.y = a; },
    setBlur: (v) => { blurFix = v === null || v === undefined ? null : v; },
    info: () => ({ form: scene, name: AURORA_FORMS[scene], scenes: SCENES.length, hold: HOLD, act: +act.toFixed(2), blur: bands.map((b) => +b.blur.toFixed(2)), weights: bands.map((b) => +b.cur[9].toFixed(2)), quality: QUALITY.indexOf(q), drawn: dome.visible, bands: bands.map((b) => b.cur.map((v) => +v.toFixed(1))) }),
  };
}
