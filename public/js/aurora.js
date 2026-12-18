// Nordlichter (Dorf und Nordpol): fünf lange, zusammenhängende Bänder, die sich je nach Szene zu anderen Bildern ordnen.
// Es gibt keine Stillstände und keine Sprünge: alle Werte der Bänder laufen auf einer durchgehenden, glatten Kurve (Catmull-Rom) durch die
// fünf Szenen, jedes Band leicht zeitversetzt – nirgends Anfahren oder Abbremsen. Von einer Szene zur nächsten dauert es 70 Sekunden.
//   0 Weit hinten  – ein langes Band ganz hinten, dazu zwei schwächere
//   1 Langes Band  – ein durchgehender Streifen quer über den Norden, dahinter ein zweiter
//   2 Über Kopf    – Bänder kommen von oben und laufen nach vorn zum Horizont weg
//   3 Schichten    – nah, mittel und fern hintereinander, auch die Mitte ist gefüllt
//   4 Fleck        – ein kompakter heller Fleck am Himmel mit schwachem Schleier
// Jedes Band ist ein senkrechter Streifen, den der Vertex-Shader entlang einer Bahn (Mitte, Richtung, Länge, Schwung) legt und faltet.
// Die Strahlen flackern, wachsen und schrumpfen an Ort und Stelle (Zeit als eigene Rauschdimension) und wandern nicht seitwärts.
// Zum Durchschauen: Adresse ?nlspeed=10 lässt Szenen und Übergänge 10-mal so schnell laufen.
// Alles bleibt unter ~740 m von der Kamera (Far-Plane 800); die Enden laufen vorher aus.
import * as THREE from 'three';

export const AURORA_FORMS = ['Weit hinten', 'Langes Band', 'Über Kopf', 'Schichten', 'Fleck'];
const HOLD = 70;   // Sekunden von einer Szene zur nächsten (ein Abschnitt der durchgehenden Kurve)
const STAGGER = 0.18;   // jedes Band läuft um so viele Abschnitte versetzt zum vorigen
const SEG = 180;
const SPEED = (typeof location !== 'undefined' && Number(new URLSearchParams(location.search).get('nlspeed'))) || 1;   // Adresse ?nlspeed=10: Szenen und Übergänge 10-mal so schnell (zum Anschauen)    // Stücke je Band entlang der Bahn

const VS = `uniform float t; uniform vec4 A, B, C; varying vec2 vUv; varying float vFace;
void main(){
  vUv = uv; float u = position.x*2.0, along = u*A.w;
  float br = 1.0 + 0.12*sin(t*0.06 + C.w*3.0);
  float a1 = u*3.14159*B.y + B.z, a2 = u*3.14159*B.y*2.3 + B.z*1.7;
  float lat = B.x*br*(sin(a1) + 0.35*sin(a2));
  float dlat = B.x*br*3.14159*B.y/A.w*(cos(a1) + 0.35*2.3*cos(a2));
  vec2 dir = vec2(cos(A.z), -sin(A.z)), perp = vec2(-dir.y, dir.x);
  vec2 xz = A.xy + dir*along + perp*lat;
  vec2 tn = dir + perp*dlat; vec2 nn = normalize(vec2(-tn.y, tn.x));
  float y = B.w - 0.25*C.x + uv.y*C.x*1.25 + 9.0*sin(u*6.2832*B.y*0.5 + B.z);
  vec4 wp = modelMatrix*vec4(xz.x, y, xz.y, 1.0);
  vFace = abs(dot(normalize(mat3(modelMatrix)*vec3(nn.x, 0.0, nn.y)), normalize(cameraPosition - wp.xyz)));
  gl_Position = projectionMatrix*viewMatrix*wp;
}`;
const FS = `uniform float t, act, gain, blur, vio; uniform vec4 C; varying vec2 vUv; varying float vFace;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
void main(){
  float s = vUv.x, y = vUv.y*1.25 - 0.25, k = C.w;   // die Fläche reicht 25 % unter die Unterkante, damit das Licht dort sanft ausklingen kann (sonst harter Schnitt am Rand der Fläche)
  float ends = smoothstep(0.0, 0.22, s)*(1.0 - smoothstep(0.78, 1.0, s));
  float seg = mix(1.0, 0.4 + 0.6*smoothstep(0.2, 0.8, n2(vec2(s*3.0 + k, t*0.03))), C.z);
  float base = 0.03 + 0.12*n2(vec2(s*9.0 + k*3.0, t*0.04)) + 0.1*n2(vec2(s*110.0 + k*50.0, t*0.04)) + 0.05*n2(vec2(s*70.0 + k, t*0.05));   // jeder Strahl endet auf eigener Höhe: ausgefranster Saum statt Linie
  float top = base + (0.3 + 0.6*n2(vec2(s*4.0 + k*5.0, t*0.03)))*(0.45 + 0.55*ends);
  float yy = (y - base)/(top - base);
  // nur noch grobe, langsam wabernde Strahlen, die ineinander verschmelzen (kein feines Flackern); blur steuert, wie stark sie sich abheben
  float r = n2(vec2(s*48.0 + k*50.0, t*0.09))*0.6 + n2(vec2(s*115.0, t*0.14 + k))*0.4;
  float rays = mix(0.2 + 1.3*pow(r, 1.8), 0.55 + 0.7*r, blur);
  float reach = 0.4 + 0.9*n2(vec2(s*150.0 + k*9.0, t*0.08));
  float up = yy < 0.0 ? exp(-yy*yy/mix(0.12, 0.32, blur)) : exp(-yy*mix(1.3, 0.8, blur))*(1.0 - 0.8*smoothstep(reach*0.4, reach*mix(1.0, 1.6, blur), yy));
  float fold = 0.15 + 0.5*smoothstep(0.02, 0.6, vFace);   // zur Kante einer Falte hin ausblenden: dort lagen zwei Schichten übereinander und gaben eine harte Seitenkante
  float spot = mix(1.0, 0.4 + 0.6*smoothstep(0.2, 0.8, n2(vec2(s*7.0 + k*2.0, t*0.05))), C.z);
  float halo = blur*0.35*exp(-pow(yy - 0.25, 2.0)/0.5)*(0.6 + 0.4*r);   // weiches Leuchten, in dem die Strahlen und Bänder ineinander übergehen
  float I = (up*rays + halo)*seg*spot*ends*fold*(1.0 - smoothstep(0.4, 0.97, y))*(0.3 + 1.7*act*act)*(1.0 - 0.1*blur)*C.y*gain*smoothstep(0.0, 0.3, vUv.y);   // zum unteren Rand der Fläche hin ganz auf null, damit dort keine Stufe bleibt
  I = 0.9*I/(1.0 + 0.8*I);   // weich begrenzen: dort, wo sich Bänder überlagern, brennt es sonst weiß aus
  // Farbverlauf in drei Stufen, über die ganze Höhe gedehnt: grün -> türkis/blau -> violett (kein abgesetzter Fleck)
  float g = clamp(yy*1.3, 0.0, 1.2)*(0.8 + 0.2*n2(vec2(s*3.0 + k, t*0.02)))*vio;
  vec3 c = mix(vec3(0.15, 1.0, 0.45), vec3(0.78, 0.22, 0.88), smoothstep(0.2, 0.95, g)*0.95);   // direkt grün -> violett, kein Blau dazwischen; vio (Welle je Band) bestimmt, wie viel Violett
  gl_FragColor = vec4(c*I*0.95, 1.0);
}`;

// Band: [Mitte x, Mitte z, Richtung, Länge, Schwung, Windungen, Phase, Höhe unten, Höhe des Bandes, Gewicht, Lückigkeit]; Norden ist -z, Richtung 0 = ost-west.
const B = (...v) => v;
const SCENES = [
  { act: 0.55, bands: [B(0, -600, 0.05, 320, 60, 1.2, 0.5, 100, 230, 1, 0.1), B(170, -640, -0.2, 240, 45, 0.8, 2.0, 120, 200, 0.6, 0.5), B(-210, -570, 0.25, 240, 50, 1.0, 4.0, 110, 190, 0.45, 0.5), B(0, -420, 0, 300, 40, 1, 1, 110, 200, 0, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3)] },
  { act: 0.75, bands: [B(0, -380, 0.12, 470, 70, 0.9, 1.0, 110, 240, 1, 0), B(60, -640, -0.1, 340, 50, 1.0, 3.0, 120, 210, 0.55, 0.15), B(0, -600, 0.05, 300, 40, 1, 0.5, 100, 200, 0, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3), B(0, -500, 0, 300, 40, 1, 1, 110, 200, 0, 0.3)] },
  { act: 0.9, bands: [B(0, -280, 1.5708, 420, 35, 1.0, 0.3, 150, 270, 1, 0.1), B(130, -340, 1.38, 330, 50, 0.9, 2.2, 140, 250, 0.75, 0.2), B(-150, -330, 1.78, 330, 45, 1.1, 4.4, 140, 250, 0.6, 0.2), B(0, -640, 0.05, 300, 40, 1, 0.5, 100, 200, 0.3, 0.4), B(0, -500, 0, 300, 40, 1, 1, 110, 200, 0, 0.3)] },
  { act: 0.65, bands: [B(0, -190, 0.1, 330, 40, 1.1, 0.8, 150, 230, 0.85, 0.25), B(0, -360, -0.05, 450, 60, 1.0, 2.4, 125, 240, 0.95, 0.2), B(30, -500, 0.12, 420, 55, 0.9, 3.9, 115, 220, 0.85, 0.2), B(-20, -650, -0.08, 300, 45, 1.2, 5.1, 105, 210, 0.65, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3)] },
  { act: 0.5, bands: [B(0, -480, 0, 200, 25, 0.6, 1.2, 110, 230, 1, 0.3), B(40, -560, 0.1, 480, 30, 0.5, 3.1, 100, 200, 0.35, 0.2), B(0, -600, 0, 300, 40, 1, 1, 100, 200, 0, 0.3), B(0, -300, 0, 300, 40, 1, 1, 130, 220, 0, 0.3), B(0, -420, 0, 300, 40, 1, 1, 110, 200, 0, 0.3)] },
];
const NB = SCENES[0].bands.length;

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
// update(t) je Bild; force(i) hält eine Szene sofort fest (Tests), force(null) läuft weiter; skip(sec) springt in der Zeit.
export function createAurora(parent, { north = 0 } = {}) {
  const root = new THREE.Group(); root.rotation.y = north; parent.add(root);
  const geo = new THREE.PlaneGeometry(1, 1, SEG, 1);
  // Mischung: nur die Farbe addieren und den Alphakanal des Bildes unberührt lassen (bei normalem Additiv wird Alpha dort 2, und der Himmel wirkt dunkler)
  const common = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: false, vertexShader: VS, fragmentShader: FS };
  const bands = [];
  for (let i = 0; i < NB; i++) {
    const mat = new THREE.ShaderMaterial({ ...common, uniforms: { t: { value: 0 }, act: { value: 0.5 }, gain: { value: 1 }, blur: { value: 0.3 }, vio: { value: 1 }, A: { value: new THREE.Vector4() }, B: { value: new THREE.Vector4() }, C: { value: new THREE.Vector4() } } });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; root.add(mesh); bands.push({ mesh, mat, cur: SCENES[0].bands[i].slice(), seed: i * 1.7 + 0.5 });
  }
  let act = SCENES[0].act, clock = 0, last = null, forced = null, scene = 0, blurFix = null;
  const apply = () => bands.forEach((b, i) => { const v = b.cur, u = b.mat.uniforms;
    u.A.value.set(v[0], v[1], v[2], v[3]); u.B.value.set(v[4], v[5], v[6], v[7]); u.C.value.set(v[8], v[9], v[10], b.seed); u.act.value = act; b.mesh.visible = v[9] > 0.004; });
  const snap = (sc) => { bands.forEach((b, i) => { b.cur = SCENES[sc].bands[i].slice(); }); act = SCENES[sc].act; apply(); };
  snap(0);
  function update(t) {
    const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t; clock += dt * SPEED;   // zählt nur, solange die Szene sichtbar ist: jeder Besuch macht dort weiter
    const pos = clock / HOLD;
    scene = wrap(Math.round(pos));
    if (forced === null) {
      bands.forEach((b, i) => sampleBand(i, pos - i * STAGGER, b.cur));
      act = sampleAct(pos); apply();
    }
    // Verschwimmen: immer deutlich verschmolzen (0,55), dazu eine langsame Welle je Band (Periode ~80 s, zeitversetzt) bis ~0,95
    bands.forEach((b, i) => { const w = 0.5 + 0.5 * Math.sin(clock * 2 * Math.PI / 80 + i * 1.9) * (0.7 + 0.3 * Math.sin(clock * 2 * Math.PI / 193 + i)); b.blur = blurFix !== null ? blurFix : 0.55 + 0.3 * Math.max(0, Math.min(1, w)); b.mat.uniforms.blur.value = b.blur; b.mat.uniforms.vio.value = 0.45 + 1.6 * (0.5 + 0.5 * Math.sin(clock * 2 * Math.PI / 130 + i * 2.3 + 1.0)); });   // Violett: mal mehr, mal weniger, je Band zeitversetzt (Periode ~130 s)
    for (const b of bands) b.mat.uniforms.t.value = t;
  }
  return {
    update,
    force: (i) => { forced = i === null || i === undefined ? null : i; if (forced !== null) { scene = forced; clock = forced * HOLD; snap(forced); } },   // hält Szene i fest; mit null läuft es von dort weiter
    skip: (sec) => { clock += sec; },
    setNorth: (a) => { root.rotation.y = a; },
    setBlur: (v) => { blurFix = v === null || v === undefined ? null : v; },
    info: () => ({ form: scene, name: AURORA_FORMS[scene], scenes: SCENES.length, hold: HOLD, act: +act.toFixed(2), blur: bands.map((b) => +(b.blur ?? 0).toFixed(2)), weights: bands.map((b) => +b.cur[9].toFixed(2)), planes: bands.length, bands: bands.map((b) => b.cur.map((v) => +v.toFixed(1))) }),
  };
}
