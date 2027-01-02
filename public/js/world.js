// Die 3D-Welt: stimmungsvolles Winterdorf mit 24 liebevoll gestalteten Häuschen, Weihnachtsbaum,
// Schnee, Nordlicht, Leuchteffekt (Bloom) und umherlaufenden Figuren.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { startCull, endCull } from './sicht.js';
import { createBundles } from './buendel.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from './gtao/GTAOPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic, perMaterial, snowRoof, snowMound, bulbGeometry, mountainGeometry, tierGeo, tierSnow, softSnow, boxGeo, snowBox, solidParts, farMesh } from './geom.js';
import { createMist } from './nebel.js';
import { updateForests, forestInfo } from './waldlod.js';
import { frame as frameNo, freshAt, walkOf } from './lauf.js';
import { createPrep } from './vorab.js';
import { snowTexture } from './npground.js';
import { createAurora } from './aurora.js';
import { createSpriteBatches } from './spritebatch.js';
import { firFrond, frondMaterial, firGarland, snowDrift, driftMaterial, snowRoll, snowLump, snowHeap, heapField, arcWall, footShade } from './geom.js';
import { logPile, bushGeometry, bushSnowGeometry, campfire, adventWreath, grassTuft, reedGeometry, sprigMaterial, woodMats, logGeometry } from './props.js';
import { createContacts } from './contact.js';
import { grain, bumped, setDetail, sparkle, drifts, terrain, foliage, figureShader, powder } from './detail.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCurling } from './curling.js';
import { createIceCarving } from './icecarve.js';
import { createGlockenspiel } from './glockenspiel.js';
import { PLAETZE } from './plaetze.js';
import { createDosenwerfen } from './dosenwerfen.js';
import { createSnowfight } from './snowfight.js';
import { createRace, planRace, HALF } from './race.js';
import { createBakery } from './bakery.js';
import { planTrainSite, createTrain } from './train.js';
import { createNorthPole, ICE_GRIP } from './northpole.js';
import { createVillage, marketSpots } from './village.js';
import { planDorfwege, dorfPflaster, snowTrail } from './dorfwege.js';
import { createDrunk } from './drunk.js';
import { createGriesgram } from './griesgram.js';
import { createLostGift } from './lostgift.js';
import { createStarJump } from './starjump.js';
import { createLantern } from './lantern.js';
import { createHerd } from './herd.js';
import { createGraukatze } from './graukatze.js';
import { createSchneeschuh } from './schneeschuh.js';
import { STEPS as SNOWMAN_STEPS, stageOf as snowmanStage, labelOf as snowmanLabel, loadStep as loadSnowmanStep, saveStep as saveSnowmanStep } from './snowman.js';
// igloo.js (zweites Iglu zum Selberbauen) ist vorerst nicht eingebunden, weil es noch nicht fertig ist.
import { createSauna } from './sauna.js';
import { createKota, kotaWay } from './kota.js';
import { createSchanzenweg, planSchanzenweg, wegBoden } from './schanzenweg.js';
import { createGlacier, glacierShape, resetBridge, taleGround } from './gletscher.js';
import { createDeerFly } from './deerfly.js';
import { createCabin } from './cabin.js';
import { createBookshop } from './bookshop.js';
import { createCafe } from './cafe.js';
import { createFeuerwerk } from './feuerwerk.js';
import { createWeihnachtsladen } from './weihnachtsladen.js';
import { createSonnwend } from './sonnwend.js';
import { createWaitingRoom } from './waitingroom.js';
import { createChurch } from './church.js';
import { createKicksleds } from './schlitten.js';
import { umfGrade, createSki, planSki, skiShape, skiMask, spurShape } from './skihang.js';
import { nearJump, QUER } from './skisprung.js';
import { createPistenbully } from './pistenbully.js';
import { landscapeSnow } from './landschaft.js';
import { WELT } from './plaetze.js';
import { createApreSki } from './apreski.js';
import { createGasthof, createHuettenweg, lichtung } from './gasthof.js';
import { curveWay, buildWay } from './ways.js';
import { cribNews } from './crib.js';
import { createGreetings } from './nordgruss.js';
import { lookScore } from './look.js';
import { unlockDays, openMap, upToFromIso, makeSign, shortDate } from './unlocks.js';
import { hasModel, instance, setModelEnv } from './models.js';
import { buildVillager, buildSnowman, buildRabbit, buildBird, buildOwl, buildReindeer } from './characters.js';
import { createThirdPerson, GEAR } from './thirdperson.js';
import { festtanne } from './festtanne.js';
import { winter } from './schneelicht.js';
import { snowHouse } from './schneehaus.js';
const _bc = new THREE.Color();
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;   // Wippen beim Gehen aus, wenn das System weniger Bewegung wünscht

const HORIZON = 0x2d3a73;

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rng = mulberry32(1224);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
// Lichtkegel: an der Spitze hell, zum Boden hin ausgeblendet (keine harte Kante, wo der Kegel den Boden schneidet)
function fadeCone(geo) { const p = geo.attributes.position, col = new Float32Array(p.count * 3); geo.computeBoundingBox(); const y0 = geo.boundingBox.min.y, y1 = geo.boundingBox.max.y; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - y0) / (y1 - y0), k = Math.pow(t, 1.6); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; } geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); return geo; }
// weiche Flanken: wo man den Kegelmantel streifend sieht (am Umriss), läuft er auf null aus
function softCone(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vSoft;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vec3 sn = normal;\n#ifdef USE_BATCHING\n  sn = mat3(batchingMatrix) * sn;\n#endif\n  sn = normalMatrix * sn;\n  vSoft = abs(dot(sn, mvPosition.xyz)) / max(length(sn) * length(mvPosition.xyz), 1e-6);');
    sh.fragmentShader = 'varying float vSoft;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= pow(clamp(vSoft, 0.001, 1.0), 2.5);');
  };
  mat.customProgramCacheKey = () => 'soft-cone';
  return mat;
}
const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const hot = (hex, k = 1.7) => new THREE.Color(hex).multiplyScalar(k);   // Farbe >1 => leuchtet im Bloom

function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(boxGeo(w, h, d, mat), mat); m.position.set(x, y, z); return m; }

// ---------- Gelände ----------
// Das Dorf liegt auf ebenem Grund (r < 46), dahinter steigen sanfte Hügel an. Um den Teich bleibt der Boden eben (das Eis reicht hinten in den Hang).
// Die Bahnstrecke (train.js) gleicht den Boden entlang des Gleises an (Damm, Einschnitt, Senke unter dem Viadukt): _track(x, z, h) -> neue Höhe
let _track = null;
let _run = null;     // Trasse der Umfahrung am Skihang (skihang.js umfGrade), nach der Bahn
let _grade = null;   // geglättete Fahrbahn der Rennstrecke (race.js grade), wirkt vor den Einschnitten
let _cut = null;     // Einschnitte der Rennstrecke unter dem Gleis (race.js cut), wirkt nach der Gleis-Angleichung
const _fine = [];    // Kästen [x0, x1, z0, z1], in denen ein feines Bodenstück das grobe Gitter ersetzt (Einschnitte)
const _waves = [];   // Schneewellen (siehe waveAt)
let _cover = null, _bore = false;   // Berg über der Tunnelröhre (train.js cover): erst nach dem Aufbau, damit das Bodengitter die Portale freilässt; in der Röhre gilt der Boden darunter
let _weg = null;     // Trasse des Laternenwegs zur Skisprungschanze (schanzenweg.js wegBoden): wie die Schneewellen erst am Ende des Aufbaus gesetzt
const _pads = [];    // ebene Bauplätze am Hang (Kota), ganz am Ende gesetzt: { x, z, y, r0, r1 } – bis r0 eben auf y, bis r1 sanft zurück ins Gelände
let villageLift = null;
export function heightAt(x, z) {
  const h = stitch(x, z, rawHeight(x, z));
  return h + (villageLift && winter.amount.value >= .5 ? villageLift(x, z, h) : 0);
}
// Übergang feines Bodenstück -> grobes Gitter: draußen verläuft der Boden zwischen den Gitterpunkten gerade. Am Rand folgt das feine Stück genau dieser Kante
// und läuft auf SEAM Metern ins echte Gelände aus (kein Spalt, keine Stufe; auch Fahrphysik und Auflagen sehen diese Höhe)
const SEAM = 5;
function stitch(x, z, h) {
  for (const b of _fine) {
    if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
    const A = b.ax, err = (px, pz, alongZ) => {   // grobe Kante minus echtes Gelände am Randpunkt
      const v = alongZ ? pz : px; let i = 0; while (i < A.length - 2 && A[i + 1] <= v) i++;
      const t = (v - A[i]) / (A[i + 1] - A[i]), at = (w) => (alongZ ? rawHeight(px, w) : rawHeight(w, pz));
      return at(A[i]) * (1 - t) + at(A[i + 1]) * t - rawHeight(px, pz);
    };
    let c = 0;
    for (const ex of [b[0], b[1]]) { const d = Math.abs(x - ex); if (d < SEAM) c += (1 - smooth(0, SEAM, d)) * err(ex, z, true); }
    for (const ez of [b[2], b[3]]) { const d = Math.abs(z - ez); if (d < SEAM) c += (1 - smooth(0, SEAM, d)) * err(x, ez, false); }
    for (const p of _pads) c *= smooth(p.r1, p.r1 + 2, Math.hypot(x - p.x, z - p.z));   // ebene Bauplätze bleiben eben
    return h + c;
  }
  return h;
}
function rawHeight(x, z) { const h = baseHeight(x, z), c = _cover && !_bore ? _cover(x, z, h) : h; return _weg && !_bore ? _weg(x, z, c) : c; }
function glacierBase(x, z) { const h = naturalHeight(x, z), t0 = _track ? _track(x, z, h) : h; return _run ? _run(x, z, t0) : t0; }
function baseHeight(x, z) {
  const h = naturalHeight(x, z), t0 = _track ? _track(x, z, h) : h, r0 = glacierShape(x, z, _run ? _run(x, z, t0) : t0, glacierBase), g = _grade ? _grade(x, z, r0) : r0, t = _cut ? _cut(x, z, g) : g, w = _waves.length ? t + waveAt(x, z) : t;
  if (!_pads.length) return w;
  let out = w; for (const p of _pads) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < p.r1) out += (p.y - out) * (1 - smooth(p.r0, p.r1, d));
    // Rampe zur Tür: Fülltabelle entlang der Achse (u), seitlich weich auslaufend (v)
    const q = p.ramp; if (!q) continue; const u = dx * q.ux + dz * q.uz, v = Math.abs(-dx * q.uz + dz * q.ux);
    if (u <= 1.5 || u >= q.umax || v >= q.w1) continue;
    const f = u / 0.5, i = Math.min(q.fill.length - 2, f | 0), fl = q.fill[i] + (q.fill[i + 1] - q.fill[i]) * (f - i);
    out += (w + fl - out) * smooth(1.5, 3, u) * (1 - smooth(q.w0, q.w1, v));
  }
  return out;
}
// Schneewellen im Umland (Buckel zum Springen mit dem Schneemobil): erst ganz am Ende des Aufbaus gesetzt, wenn alles steht – vorher ist die Liste leer,
// so verschiebt sich beim Planen nichts. Je Welle { x, z, R, H }: runder Buckel H * cos²(π/2 · d/R)
function waveAt(x, z) {
  let h = 0;
  for (const w of _waves) { const dx = x - w.x, dz = z - w.z, d2 = dx * dx + dz * dz; if (d2 >= w.R * w.R) continue; const c = Math.cos(Math.sqrt(d2) / w.R * Math.PI / 2); h += w.H * c * c; }
  return h;
}
function naturalHeight(x, z, soften = !!winter) {
  const r = Math.hypot(x, z), m = THREE.MathUtils.smoothstep(r, 46, 74);
  if (m <= 0) return 0;
  const n = Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05 - 0.4) + 0.6 * Math.sin(x * 0.11 + z * 0.09) + 0.35 * Math.sin(z * 0.17 - x * 0.13 + 2);
  const rise = m * (0.5 + Math.min(1.5, (r - 46) / 60));
  let h = Math.max(0, (2.5 + n * 2.2) * rise);
  if (soften) {
    // Tiefe Mulden im freien Gelände anheben, bevor Bahn und Pisten ihre Profile setzen.
    // Im Osten läuft der Hang zum Schanzenweg als breiter, sanfter Rücken aus.
    const east = THREE.MathUtils.smoothstep(x,79,111)*(1-THREE.MathUtils.smoothstep(x,157,179));
    const trough = 1-THREE.MathUtils.smoothstep(n,-1.45,.38);
    const lowland = THREE.MathUtils.smoothstep(r,57,90)*.46*trough;
    const soft = (2.58+.57*n+.26*Math.cos(.047*x+.031*z))*rise;
    h += (soft-h)*(lowland+(1-lowland)*east);
  }
  return skiShape(x, z, _pond ? h * THREE.MathUtils.smoothstep(pondSd(x, z), 3, 9) : h);   // bis 3 m hinter dem Ufer flach, dann weich in den Hang; im Norden der Skihang (skihang.js)
}
const skiSite = planSki();   // Lage des Skihangs (rein rechnerisch): dort gilt die Weltgrenze r 96 nicht
// Teichform: "Stadion" = Kreis mit Radius half, entlang der Achse (ax, az) von (x0, z0) nach hinten bis (x1, z1) um len gestreckt; wird beim Aufbau gesetzt
// Zwei Eisflächen: der große Teich (_pond, ganz Schlittschuhbahn) und daneben die Eisstockbahn (_rinkS: eigenes schmales Eis mit Bande ringsum; _rink: Bahngeometrie)
let _pond = null, _rinkS = null, _rink = null;
export function stadiumNormal(p, x, z) {   // nächster Punkt (cx, cz) auf der Mittelachse eines Stadions p, Abstand d dazu und Richtung (nx, nz) zum Ufer
  const t = Math.max(0, Math.min(p.len, (x - p.x0) * p.ax + (z - p.z0) * p.az)), cx = p.x0 + p.ax * t, cz = p.z0 + p.az * t, d = Math.hypot(x - cx, z - cz);
  return d > 1e-4 ? { cx, cz, d, nx: (x - cx) / d, nz: (z - cz) / d } : { cx, cz, d, nx: -p.az, nz: p.ax };
}
export function pondNormal(x, z) { return stadiumNormal(_pond, x, z); }
export function skateSd(x, z) { return _pond ? pondNormal(x, z).d - _pond.half : Infinity; }   // Abstand zum Ufer des Teichs (= Schlittschuhbahn), negativ = auf dem Eis
export function rinkSd(x, z) { return _rinkS ? stadiumNormal(_rinkS, x, z).d - _rinkS.half : Infinity; }   // dasselbe für das Eis der Eisstockbahn (innen an der Bande)
export function pondSd(x, z) { return Math.min(skateSd(x, z), rinkSd(x, z)); }   // Abstand zum nächsten Eis (Teich oder Eisstockbahn): hält Bäume, Wege, Häuser … vom Eis fern
export function rinkLane(x, z) { const r = _rink, dx = x - r.start.x, dz = z - r.start.z; return { s: dx * r.ax + dz * r.az, q: dz * r.ax - dx * r.az }; }   // Bahnkoordinaten: s ab Abwurflinie Richtung Daube, q quer (in Richtung (-az, ax))
export function rinkXZ(s, q) { const r = _rink; return { x: r.start.x + r.ax * s - r.az * q, z: r.start.z + r.az * s + r.ax * q }; }

// weiche Texturen für Wege, Schatten (keine harten Kanten)
let _strip, _edge, _shadow;
const stripTex = () => _strip ||= canvasTex(64, (g, s) => { const im = g.createImageData(s, s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = x / (s - 1), v = y / (s - 1); const a = Math.min(1, Math.sin(Math.PI * u) * 2.2) * Math.min(1, (1 - v) * 3.0); const i = (y * s + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.max(0, a) * 255; } g.putImageData(im, 0, 0); });
const edgeTex = () => _edge ||= canvasTex(64, (g, s) => { const im = g.createImageData(s, s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const a = Math.min(1, Math.sin(Math.PI * (x / (s - 1))) * 2.2); const i = (y * s + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255; } g.putImageData(im, 0, 0); });
let _shore = null;   // Uferschnee: Deckkraft fällt zu beiden Seiten unregelmäßig ab (längs nahtlos, 24-mal ums Ufer)
const shoreTex = () => _shore ||= (() => { const t = canvasTex(128, (g, s) => { const im = g.createImageData(s, s), n = (y, k) => Math.sin(y / s * 6.283 * k + k * 1.7) / k; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = x / (s - 1) * 2 - 1, e = 0.62 + 0.3 * (n(y, 1) + n(y, 2) + n(y, 5) + n(y, 9)) * (u < 0 ? 0.6 : 1), a = Math.min(1, Math.max(0, (e - Math.abs(u)) / 0.3 + 0.5)) * Math.min(1, (1 - Math.abs(u)) * 6), i = (y * s + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255; } g.putImageData(im, 0, 0); }); t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 24); return t; })();
const shadowTex = () => _shadow ||= canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#000a'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const PATH_COLOR = 0xa9b7d6;
function softStrip(width, length) {   // Trampelpfad: Anfang deckend, Ende läuft aus
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, length), new THREE.MeshLambertMaterial({ map: stripTex(), color: PATH_COLOR, transparent: true, opacity: 0.85, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; return m;
}
function softRing(r, w, seg = 160) {   // kreisförmiger Dorfweg mit weichen Rändern
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    pos.push(c * (r - w / 2), 0, s * (r - w / 2), c * (r + w / 2), 0, s * (r + w / 2)); uv.push(0, i / seg, 1, i / seg);
    if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: edgeTex(), color: PATH_COLOR, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  m.position.y = 0.03; return m;
}
// ---- Dorfwege: festgetretener Schnee mit Spurrillen und Schneewall an den Rändern; Dorfplatz mit Pflaster ----
let _trod, _cobble;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const trodTex = () => {
  if (_trod) return _trod;
  _trod = canvasTex(128, (g, s) => {
    const im = g.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const u = x / (s - 1), d = Math.min(u, 1 - u), berm = 1 - smooth(0.1, 0.34, d), rut = Math.exp(-Math.pow((d - 0.36) / 0.08, 2)) * 0.045, n = (Math.random() - 0.5) * 22, k = 1 - rut, i = (y * s + x) * 4;
      im.data[i] = (148 + berm * 80) * k + n; im.data[i + 1] = (164 + berm * 72) * k + n; im.data[i + 2] = (206 + berm * 44) * k + n * 0.6;
      im.data[i + 3] = smooth(0, 0.3, d) * 235;   // weiche Ränder: Weg geht ohne harte Kante in den Schnee über
    }
    g.putImageData(im, 0, 0);
  });
  _trod.wrapT = THREE.RepeatWrapping; return _trod;
};
const cobbleTex = () => _cobble ||= canvasTex(1024, (g, s) => {
  const c = s / 2; let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = '#4d5777'; g.beginPath(); g.arc(c, c, c * 0.995, 0, 6.2832); g.fill();                       // Fugen
  const rows = 27, inner = c * 0.06, rh = (c * 0.99 - inner) / rows;   // rh: Reihenhöhe, rund 25 cm
  for (let i = 0; i < rows; i++) {
    const r0 = inner + rh * i, r1 = r0 + rh, turn = rnd() * 6.2832;
    for (let a = 0; a < 6.2832;) {
      const step = Math.min(rh * (1.0 + rnd() * 0.9) / r0, 6.2832 - a), a0 = turn + a, a1 = a0 + step; a += step;
      // Kopfstein: vier gerundete, leicht verrutschte Ecken
      const j = () => (rnd() - 0.5) * rh * 0.22, at = (r, an) => [c + Math.cos(an) * r + j(), c + Math.sin(an) * r + j()], g0 = 2.6 / r0;
      const q = [at(r0 + 2.5, a0 + g0), at(r0 + 2.5, a1 - g0), at(r1 - 2.5, a1 - g0), at(r1 - 2.5, a0 + g0)];
      const mid = (p, o) => [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2];
      const t = 128 + rnd() * 62, warm = rnd() < 0.25 ? 12 + rnd() * 10 : 0, [cx, cy] = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
      const gr = g.createRadialGradient(cx - rh * 0.15, cy - rh * 0.15, 1, cx, cy, rh * 0.95), col = (k) => `rgb(${t - 12 + warm + k},${t + 2 + k},${t + 30 - warm + k})`;
      gr.addColorStop(0, col(26)); gr.addColorStop(0.55, col(4)); gr.addColorStop(1, col(-34)); g.fillStyle = gr;   // gewölbt: Mitte hell, Rand dunkel (die Farbe ist zugleich die Höhenkarte)
      g.beginPath(); g.moveTo(...mid(q[3], q[0])); for (let n = 0; n < 4; n++) g.quadraticCurveTo(...q[n], ...mid(q[n], q[(n + 1) % 4])); g.fill();
      if (rnd() < 0.3) { g.fillStyle = 'rgba(238,244,255,0.6)'; for (let n = 0, m = 3 + rnd() * 7; n < m; n++) { const [px, py] = at(r0 + rnd() * 3, a0 + rnd() * step); g.beginPath(); g.arc(px, py, 1 + rnd() * 1.6, 0, 6.2832); g.fill(); } }   // Schnee in der Fuge
    }
  }
  for (let i = 0; i < 900; i++) {                                                                           // Schneereste, zum Rand hin mehr
    const a = rnd() * 6.2832, rr = c * Math.sqrt(0.05 + rnd() * 0.95), edge = rr / c, p = rnd();
    if (p > 0.25 + edge * 0.75) continue;
    const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr, R = 4 + rnd() * 16, gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, 'rgba(245,249,255,0.5)'); gr.addColorStop(1, 'rgba(245,249,255,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  for (let i = 0; i < 2600; i++) { const a = rnd() * 6.2832, rr = c * Math.sqrt(rnd()); g.fillStyle = i % 3 ? 'rgba(250,252,255,0.55)' : 'rgba(30,36,60,0.4)'; g.fillRect(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 1.6, 1.6); }   // Körnung: Reifkristalle und Poren im Stein
  g.globalCompositeOperation = 'destination-in';                                                            // weicher Rand
  const m = g.createRadialGradient(c, c, c * 0.84, c, c, c); m.addColorStop(0, '#fff'); m.addColorStop(1, '#fff0'); g.fillStyle = m; g.fillRect(0, 0, s, s);
});
function trodMat(opacity = 1) {
  return bumped(new THREE.MeshLambertMaterial({ map: trodTex(), transparent: true, opacity, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), trodTex(), 1.0);
}
// gerader Weg von (x1,z1) nach (x2,z2); fadeStart/fadeEnd: Länge (in Metern), über die der Weg am Anfang/Ende ausläuft
function trodStrip(x1, z1, x2, z2, w, { fadeStart = 0, fadeEnd = 0 } = {}) {
  const len = Math.hypot(x2 - x1, z2 - z1), seg = Math.max(2, Math.ceil(len / 0.5)), pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, wob = 1 + 0.07 * Math.sin(t * len * 1.7 + x1 * 3), a = Math.min(fadeStart ? smooth(0, fadeStart, t * len) : 1, fadeEnd ? smooth(0, fadeEnd, (1 - t) * len) : 1);
    for (const sx of [-0.5, 0.5]) { pos.push(sx * w * wob, 0, (t - 0.5) * len); uv.push(sx + 0.5, t * len / 4); col.push(1, 1, 1, a); }
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, trodMat()); m.renderOrder = 1; m.position.set((x1 + x2) / 2, 0.035, (z1 + z2) / 2); m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  return m;
}
// Ringwege sind keine perfekten Kreise: Radius und Breite schwanken leicht, die Deckkraft wechselt (mal festgetreten, mal verweht)
const ringOff = (r, a) => 0.3 * Math.sin(3 * a + r) + 0.16 * Math.sin(7 * a + r * 2.1) + 0.08 * Math.sin(13 * a + r * 0.7);
function trodRing(r, w, seg = 360) {   // Ringweg um den Platz
  const pos = [], uv = [], col = [], idx = [], len = 2 * Math.PI * r, reps = Math.max(1, Math.round(len / 4));
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), rc = r + ringOff(r, a), ww = w * (1 + 0.14 * Math.sin(5 * a + r * 1.3) + 0.06 * Math.sin(11 * a + r)), al = 0.86 + 0.14 * Math.sin(4 * a + r * 2.7) * Math.sin(9 * a + r);
    pos.push(c * (rc - ww / 2), 0, s * (rc - ww / 2), c * (rc + ww / 2), 0, s * (rc + ww / 2)); uv.push(0, (i / seg) * reps, 1, (i / seg) * reps); col.push(1, 1, 1, al, 1, 1, 1, al);
    if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, trodMat()); m.renderOrder = 1; m.position.y = 0.032; return m;
}
function instSet(parent, geo, items, material) {
  const mesh = new THREE.InstancedMesh(geo, material || new THREE.MeshBasicMaterial({ color: 0xffffff }), items.length), q = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3(), tc = new THREE.Color(), proxies = [];
  mesh.frustumCulled = false;
  items.forEach((it, i) => {
    const bs = it.s || 1; m.compose(it.p, q, v.setScalar(bs)); mesh.setMatrixAt(i, m); if (it.c) mesh.setColorAt(i, it.c);
    proxies.push({
      shine(k) { mesh.setColorAt(i, tc.copy(it.c).multiplyScalar(k)); mesh.instanceColor.needsUpdate = true; },
      material: { color: { setHSL(h, sa, l) { tc.setHSL(h, sa, l); return { multiplyScalar(k) { tc.multiplyScalar(k); mesh.setColorAt(i, tc); mesh.instanceColor.needsUpdate = true; } }; } } },
    });
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  parent.add(mesh); return proxies;
}
function starGeometry(outer = 0.55, inner = 0.24, depth = 0.2) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? inner : outer; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -depth / 2); return g;
}

// Stern mit erhabener Mitte: jede Zacke zwei Flächen in zwei Helligkeiten (die Form bleibt trotz Leuchten lesbar)
function facetStar(outer, inner, depth) {
  const pos = [], col = [], P = (i) => { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? inner : outer; return [Math.cos(a) * r, Math.sin(a) * r, 0]; };
  for (const side of [1, -1]) for (let i = 0; i < 10; i++) {
    const a = P(i), b = P((i + 1) % 10), k = (i % 2 ? 0.55 : 1.05) * (0.9 + 0.1 * Math.sin(i * 0.6 + 1));
    pos.push(0, 0, side * depth, ...(side > 0 ? [...a, ...b] : [...b, ...a])); col.push(k * 1.25, k * 1.25, k * 1.1, k, k, k, k, k, k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

// Position der Häuschen: drei versetzte Ringe (6 + 8 + 10) um den Weihnachtsbaum, leicht verwackelt.
// Die Ringe sind gegeneinander verdreht, damit von keinem Blickwinkel ein Haus komplett hinter einem anderen steht.
// Die Türchen-Nummern sind über die Ringe verteilt (aufeinanderfolgende Tage liegen nicht nebeneinander).
const SLOTS = (() => {
  const r2 = mulberry32(77), slots = [];
  [[6, 12.5, 0.0], [8, 22, 0.39], [10, 32, 0.15]].forEach(([count, radius, off]) => {
    for (let k = 0; k < count; k++) {
      const a = off + (k / count) * Math.PI * 2 + (r2() - 0.5) * 0.14, r = radius + (r2() - 0.5) * 2.4;
      slots.push({ a, r });
    }
  });
  slots.sort((p, q) => p.a - q.a);
  return slots;
})();
export function doorPosition(n) {
  const s = SLOTS[((n - 1) * 7) % 24];     // 7 und 24 sind teilerfremd: jeder Platz wird genau einmal vergeben
  return new THREE.Vector3(Math.cos(s.a) * s.r, 0, Math.sin(s.a) * s.r);
}

// ---------- Texturen ----------
function canvasTex(size, draw, srgb = true, k = 1) {   // k > 1: Zeichencode bleibt in size-Koordinaten, die Leinwand ist k-mal feiner (scharfe Fugen aus der Nähe)
  const c = document.createElement('canvas'); c.width = c.height = size * k; const g = c.getContext('2d'); g.scale(k, k); draw(g, size);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
let _glow, _soft, _flake, _smoke;
const smokeTex = () => _smoke ||= canvasTex(128, (g, s) => {
  let sd = 91; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, R = 12 + r() * 18, gr = g.createRadialGradient(x - R * 0.3, y - R * 0.3, 0, x, y, R);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(220,224,236,.28)'); gr.addColorStop(1, 'rgba(220,224,236,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); }
});
const glowTex = () => _glow ||= canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#ffffffaa'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const softTex = () => _soft ||= canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#ffffffcc'); gr.addColorStop(0.6, '#ffffff44'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const flakeTex = () => _flake ||= canvasTex(32, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#ffffffcc'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });

// Geschenkpapier (hell, die Farbe kommt vom Material): Punkte, Schrägstreifen, Sterne
const _paper = [];
const paperTex = (v) => _paper[v % 3] ||= canvasTex(128, (g, s) => {
  g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, s, s); g.fillStyle = g.strokeStyle = '#fff';
  if (v % 3 === 1) { g.lineWidth = 9; for (let x = -s; x < s; x += 32) { g.beginPath(); g.moveTo(x, s); g.lineTo(x + s, 0); g.stroke(); } return; }
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    const cx = x * 32 + (y % 2) * 16, cy = y * 32; g.beginPath();
    if (v % 3 === 0) g.arc(cx, cy, 6, 0, 7); else for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 4 : 10; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    g.fill();
  }
});

// Türkranz-Schild mit Nummer
function plaqueTexture(n, state) {
  return canvasTex(256, (g) => {
    const [fill, edge, ink] = state === 'opened' ? ['#4fbf85', '#2a7a52', '#ffffff'] : state === 'available' ? ['#ffd25a', '#b9801f', '#4a2c00'] : ['#566083', '#343c58', '#a9b3d3'];
    g.fillStyle = edge; g.fillRect(0, 0, 256, 256);   // rund ist die Scheibe selbst; deckend, damit sich alle 24 bündeln lassen
    g.fillStyle = fill; g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffffff55'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${n > 9 ? 112 : 132}px Georgia, serif`; g.fillText(String(n), 128, state === 'locked' ? 108 : 134);
    if (state === 'locked') { g.font = '52px sans-serif'; g.fillText('🔒', 128, 188); }
    if (state === 'opened') { g.font = 'bold 44px sans-serif'; g.fillText('✓', 128, 196); }
  });
}

// Schindeldach und Holzwand als Texturen (Farbe kommt vom Material)
let _shingle, _planks;
const shingleTex = () => _shingle ||= (() => { const t = canvasTex(128, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let r = 0; r < 8; r++) for (let c = -1; c < 8; c++) { const x = c * 16 + (r % 2 ? 8 : 0), y = r * 16; g.fillStyle = `rgb(${225 + ((r * 7 + c * 13) % 30)},${225 + ((r * 5 + c * 11) % 30)},${230 + ((r + c) % 25)})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 15, y); g.lineTo(x + 15, y + 9); g.quadraticCurveTo(x + 8, y + 17, x, y + 9); g.closePath(); g.fill(); g.strokeStyle = 'rgba(40,30,50,.38)'; g.lineWidth = 1.5; g.stroke(); } }, true, 2); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 2); return t; })();
// Ziegel: hell (Farbe kommt vom Material), versetzte Reihen mit Fugen und einzelnen dunklen Brandsteinen
let _brick;
const brickTex = () => _brick ||= canvasTex(128, (g, s) => {
  g.fillStyle = '#9a948c'; g.fillRect(0, 0, s, s); let sd = 31; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let row = 0; row < 12; row++) for (let c = -1; c < 3; c++) { const v = r() < 0.15 ? 150 : 215 + r() * 40; g.fillStyle = `rgb(${v},${v - 4},${v - 8})`; g.fillRect(c * 48 + (row % 2) * 24 + 2, row * (s / 12) + 1.5, 44, s / 12 - 3); }
}, true, 2);
// Höhenkarte der Bretter (nur für den Bump): glatte Fugen und feine Maserung statt der Zufallsstriche der Farbtextur
let _plankBump;
const plankBump = () => _plankBump ||= (() => { const t = canvasTex(256, (g, s) => {
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, s, s); const pw = s / 6;
  for (let i = 0; i < 6; i++) { const x = i * pw, gr = g.createLinearGradient(x, 0, x + pw, 0); gr.addColorStop(0, '#202020'); gr.addColorStop(0.07, '#c8c8c8'); gr.addColorStop(0.93, '#c8c8c8'); gr.addColorStop(1, '#202020'); g.fillStyle = gr; g.fillRect(x, 0, pw, s); }
  let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) { const x = r() * s, y = r() * s, l = 20 + r() * 70, k = Math.floor(150 + r() * 70); g.fillStyle = `rgba(${k},${k},${k},0.35)`; g.fillRect(x, y, 1.6, l); }
}, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const plankTex = () => _planks ||= (() => { const t = canvasTex(256, (g, s) => {   // 6 Bretter; Maserung aus langen, feinen Strichen (früher kurze Klötzchen, die an großen Wänden grob wirkten)
  g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); const pw = s / 6; let sd = 3; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(60,40,20,${0.04 + (i % 3) * 0.08})`; g.fillRect(i * pw, 0, pw, s); g.fillStyle = 'rgba(40,25,10,.6)'; g.fillRect(i * pw, 0, 2, s); g.fillStyle = 'rgba(40,25,10,.22)'; g.fillRect(i * pw + 2, 0, 2, s); }
  for (let i = 0; i < 150; i++) { const x = r() * s, y = r() * s, l = 40 + r() * 140; g.fillStyle = `rgba(70,45,25,${0.04 + r() * 0.07})`; g.fillRect(x, y, 1, l); }
  for (let i = 0; i < 4; i++) { const x = r() * s, y = r() * s, rx = 2 + r() * 2.5; g.fillStyle = 'rgba(60,38,18,.22)'; g.beginPath(); g.ellipse(x, y, rx, rx * 2.2, 0, 0, 6.2832); g.fill(); g.strokeStyle = 'rgba(60,38,18,.12)'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, rx * 1.9, rx * 4, 0, 0, 6.2832); g.stroke(); }
}); t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;   // Wände rechnen ihre UV in Metern: ohne Wiederholung enden die Bretter nach einer Kachel
  return t; })();

// Bretter als Material (Farbe + Fugen als Bump), für Häuser-Holz und Marktbuden
const planks = (color, o = {}) => { const m = bumped(new THREE.MeshLambertMaterial({ color, map: plankTex(), ...o }), plankBump(), 2.0); m.userData.wood = true; return m; };

// Felsen: kantige Flächen mit Farbwechseln; was nach oben zeigt, ist verschneit (nach der Drehung in der Welt berechnet)
function rockSnow(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRk;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n vRk = (modelMatrix * w).xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRk;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 wn = normalize(cross(dFdx(vRk), dFdy(vRk)));
  float g = sin(vRk.x * 11.0 + sin(vRk.z * 7.0) * 2.0) * sin(vRk.y * 13.0 + vRk.z * 5.0), band = sin(vRk.y * 19.0 + sin(vRk.x * 3.0) * 2.0);
  diffuseColor.rgb *= 0.9 + 0.22 * g + 0.1 * band;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.87, 0.98), smoothstep(0.24, 0.5, wn.y + 0.1 * g)); }`);
  };
  mat.customProgramCacheKey = () => 'rock-snow';
  return mat;
}

// Schneeflocken nah an der Kamera: Größe deckeln (Anteil der Bildhöhe) und sanft ausblenden
function nearFlakes(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\ngl_PointSize = min(gl_PointSize, scale * 0.022); vNear = smoothstep(0.8, 3.5, -mvPosition.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <map_particle_fragment>', '#include <map_particle_fragment>\ndiffuseColor.a *= vNear;');
  };
  mat.customProgramCacheKey = () => 'flake';
}

// Fenster mit Vorhängen und kleinem Motiv dahinter (Pflanze, Kerze, Stern, Tannenbaum)
const _win = [];
function windowTex(v) {
  return _win[v % 4] ||= canvasTex(128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#fff0c8'); gr.addColorStop(0.6, '#ffc873'); gr.addColorStop(1, '#ff9a3c'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(s * 0.5, s * 0.55, s * 0.4, 0, 7); g.fill();
    g.fillStyle = '#b5462e'; [[0, 1], [1, -1]].forEach(([side, dir]) => { g.beginPath(); const x0 = side ? s : 0; g.moveTo(x0, 0); g.quadraticCurveTo(x0 + dir * -s * 0.3, s * 0.5, x0 + dir * -s * 0.18, s); g.lineTo(x0, s); g.closePath(); g.fill(); });
    for (const [x0, dir] of [[0, 1], [s, -1]]) for (let i = 1; i < 4; i++) { g.strokeStyle = i % 2 ? 'rgba(70,20,12,.55)' : 'rgba(255,170,130,.35)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x0 + dir * i * 8, 0); g.quadraticCurveTo(x0 + dir * i * 9, s * 0.5, x0 + dir * i * 5, s); g.stroke(); }
    g.fillStyle = '#6a3a18'; g.fillRect(0, s * 0.9, s, s * 0.1);
    let sd = 17 + (v % 4) * 31; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (const [cx, cy] of [[0, s * 0.9], [s, s * 0.9], [rnd() < 0.5 ? 0 : s, 0]]) {   // Eisblumen: verzweigte Kristallarme aus den Ecken, darunter ein Reifhauch
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, s * 0.34); gr.addColorStop(0, 'rgba(240,248,255,.7)'); gr.addColorStop(1, 'rgba(240,248,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(245,250,255,.75)'; g.lineWidth = 1;
      for (let i = 0; i < 11; i++) { let a = Math.atan2(s / 2 - cy, s / 2 - cx) + (rnd() - 0.5) * 1.7, x = cx, y = cy; const len = 12 + rnd() * 26;
        g.beginPath(); g.moveTo(x, y); for (let k = 1; k <= 4; k++) { x += Math.cos(a) * len / 4; y += Math.sin(a) * len / 4; g.lineTo(x, y); for (const t of [-0.9, 0.9]) { g.lineTo(x + Math.cos(a + t) * len * 0.14, y + Math.sin(a + t) * len * 0.14); g.moveTo(x, y); } a += (rnd() - 0.5) * 0.3; } g.stroke(); }
    }
    if (v % 4 === 0) { g.fillStyle = '#2f7a4a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(s * 0.5 + (i - 2) * 9, s * 0.78 - Math.abs(i - 2) * 4, 5, 13, (i - 2) * 0.4, 0, 7); g.fill(); } g.fillStyle = '#8a4f2a'; g.fillRect(s * 0.42, s * 0.84, s * 0.16, s * 0.08); }
    if (v % 4 === 1) { g.fillStyle = '#f4ecd6'; g.fillRect(s * 0.47, s * 0.6, s * 0.06, s * 0.3); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s * 0.5, s * 0.55, 5, 9, 0, 0, 7); g.fill(); }
    if (v % 4 === 2) { g.fillStyle = '#7a4a1c'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 9 : 22; g.lineTo(s * 0.5 + Math.cos(a) * r, s * 0.5 + Math.sin(a) * r); } g.closePath(); g.fill(); }
    if (v % 4 === 3) { g.fillStyle = '#2d6a45'; g.beginPath(); g.moveTo(s * 0.5, s * 0.4); g.lineTo(s * 0.62, s * 0.88); g.lineTo(s * 0.38, s * 0.88); g.closePath(); g.fill(); g.fillStyle = '#ffd84a'; g.fillRect(s * 0.48, s * 0.55, 4, 4); g.fillRect(s * 0.53, s * 0.7, 4, 4); }
  }, true, 2);
}

// Katzen-Silhouette für die Fensterbank
let _cat;
const catTex = () => _cat ||= canvasTex(128, (g, w) => {
  g.fillStyle = '#14141c'; g.beginPath(); g.ellipse(64, 98, 30, 28, 0, 0, 7); g.fill();               // Körper
  g.beginPath(); g.arc(64, 58, 20, 0, 7); g.fill();                                                  // Kopf
  for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(64 + sx * 8, 44); g.lineTo(64 + sx * 22, 26); g.lineTo(64 + sx * 20, 52); g.closePath(); g.fill(); }
  g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = '#14141c'; g.beginPath(); g.moveTo(92, 112); g.quadraticCurveTo(122, 108, 112, 78); g.stroke();   // Schwanz
});

// Flamme: Tropfenform, deren Rand von aufsteigendem Rauschen zerrissen wird; unten hellgelb, oben rot
const flameU = { value: 0 };
const flameMaterial = (seed) => new THREE.ShaderMaterial({
  uniforms: { uTime: flameU, uSeed: { value: seed } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uTime, uSeed; varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float y = vUv.y, t = uTime * 2.4 + uSeed * 7.0;
      float a = n(vec2(vUv.x * 3.5 + uSeed, y * 3.0 - t)), b = n(vec2(vUv.x * 8.0, y * 7.0 - t * 1.9 + uSeed));
      float x = (vUv.x - 0.5) * 2.0 + (a - 0.5) * 0.9 * y;
      float width = 0.85 * smoothstep(0.0, 0.16, y) * (1.0 - y * 0.92);
      float body = smoothstep(width, width * 0.25, abs(x)) * smoothstep(0.15, 0.75, a * 0.65 + b * 0.55 + 0.55 - y);
      vec3 col = mix(vec3(1.0, 0.86, 0.42), vec3(1.0, 0.42, 0.06), smoothstep(0.08, 0.42, y));
      col = mix(col, vec3(0.75, 0.1, 0.02), smoothstep(0.45, 0.9, y));
      gl_FragColor = vec4(col * 1.35, body * 0.85);
    }`,
});

// ---------- Häuschen ----------
const WALLS = [0xf0d9b5, 0xe3b79c, 0xcddbe5, 0xefe0b0, 0xc3d1ae, 0xeab8b8, 0xd1c3e0];
const ROOFS = [0xb5483a, 0x3d6b8f, 0x2f7a5a, 0x8a4f7d, 0xc9822b, 0x9a3b4f];
const SHUTTERS = [0x2f7a5a, 0xb5483a, 0x3d6b8f, 0x8a4f7d];
const BULB_COLORS = [0xff5a5a, 0xffd35a, 0x6cc0ff, 0x7dff9a, 0xff9ad6];
const WIN_ON = hot(0xffd27a, 1.05), WIN_OFF = new THREE.Color(0x232c4d);
const farMat = figureShader(new THREE.MeshLambertMaterial({ vertexColors: true }));
const BULB_OFF = new THREE.Color(0x3a4266);

const roofMats = new Map();
let _icGeo; const _icicleGeo = () => _icGeo ||= new THREE.ConeGeometry(1, 1, 5);
const icicleMats = [new THREE.MeshBasicMaterial({ color: 0xd2ecff, transparent: true, opacity: 0.85 }), new THREE.MeshBasicMaterial({ color: 0xb4dcf6, transparent: true, opacity: 0.75 })];
const painted = (c) => { const m = lambert(c); m.userData.wood = true; return m; };   // gestrichenes Holz: Maserung schwächer
function buildHouse(n) {
  const g = new THREE.Group(), H = new THREE.Group(); g.add(H);
  const w = 3.0 + rng() * 0.4, d = 2.5 + rng() * 0.4, h = 1.9 + rng() * 0.3;
  const wallMat = planks(pick(WALLS)), wood = lambert(0x5e402c), snowMat = softSnow(lambert(0xffffff)), roofColor = pick(ROOFS), shutterColor = pick(SHUTTERS);
  const ex = (w + 0.5) / 2, ez = (d + 0.5) / 2;
  const u = { n, w, d, h, windows: [], bulbs: [], glowSprites: [], smoke: [], state: 'locked', on: false, doorAngle: 0, doorTarget: 0, hover: 0, shake: 0, inner: H };   // inner: unrotierte Gruppe fürs Wackeln (h.rotation ist per lookAt gesetzt, dort nie einzelne Euler-Achsen überschreiben)

  // Sockel, Wände, Fachwerk
  H.add(box(w + 0.1, 0.3, d + 0.1, lambert(0x8a8f9c), 0, 0.15, 0));   // 1 cm hinter Eckbalken und Türrahmen (in derselben Ebene flackerte es)
  { const wall = box(w, h - 0.3, d, wallMat, 0, 0.3 + (h - 0.3) / 2, 0), uv = wall.geometry.attributes.uv, size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // Flächen der BoxGeometry, je 4 Ecken
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * size[i >> 2][0] / 1.3, uv.getY(i) * size[i >> 2][1] / 1.3);
    H.add(wall); }
  { const beamY = 0.3 + (h - 0.3) * 0.5, rise = h - 0.45;
    for (const s of [-1, 1]) { H.add(box(0.05, 0.09, d, wood, s * (w / 2 + 0.01), beamY, 0)); const br = box(0.045, Math.hypot(rise, d * 0.4), 0.09, wood, s * (w / 2 + 0.015), 0.3 + rise / 2, -d * 0.28); br.rotation.x = Math.atan2(d * 0.4, rise); H.add(br); }
    H.add(box(w, 0.09, 0.05, wood, 0, beamY, -d / 2 - 0.01));
    for (const s of [-1, 1]) { const br = box(0.09, Math.hypot(rise, w * 0.28), 0.045, wood, s * w * 0.32, 0.3 + rise / 2, -d / 2 - 0.015); br.rotation.z = s * Math.atan2(w * 0.28, rise); H.add(br); }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) H.add(box(0.12, h, 0.12, wood, sx * w / 2, h / 2, sz * d / 2));
  H.add(box(w + 0.05, 0.1, d + 0.05, wood, 0, h - 0.06, 0));
  H.add(box(w + 0.5, 0.08, d + 0.5, wood, 0, h - 0.045, 0));   // Decke/Dachuntersicht: sonst sieht man von unten über den Rand ins Dach und in den Schornstein
  H.add(box(w + 0.05, 0.07, d + 0.05, wood, 0, 0.32, 0));

  // Dach mit Schnee, Schneehaufen, Eiszapfen
  const R = Math.max(w, d) * 0.78, rh = 1.2 + rng() * 0.5;
  const sx = (w + 0.5) / (1.414 * R), sz = (d + 0.5) / (1.414 * R);
  // Höhe der Dachoberfläche (inkl. Schnee) an der Stelle (x, z): dieselbe Formel wie roof_z in houseroof.py; Kegeldach-Rückfall wie früher
  const modelRoof = hasModel('houseroof');
  const roofY = (x, z) => {
    if (!modelRoof) return h + rh * (1 - Math.max(Math.abs(x) / ex, Math.abs(z) / ez)) * 0.9;
    const dd = Math.min(1, (Math.pow(Math.abs(2 * x / (w + 0.56)), 5) + Math.pow(Math.abs(2 * z / (d + 0.56)), 5)) ** 0.2);
    return h - 0.03 + rh * ((1 - dd) + 0.07 * Math.sin(Math.PI * dd) * (1 - dd) + 0.11);
  };
  if (modelRoof) {   // in Blender modelliert (assets/blender/houseroof.py): geschwungenes Walmdach + Schneehaube
    const m = instance('houseroof'); m.position.y = h - 0.03; m.scale.set(w + 0.56, rh, d + 0.56);
    const rm = m.getObjectByName('roof'); rm.material = roofMats.get(roofColor) || roofMats.set(roofColor, grain(lambert(roofColor, { vertexColors: true }), { scale: 12, amount: 0.7 })).get(roofColor);
    H.add(m);
  } else {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(R, rh, 4), lambert(roofColor, { map: shingleTex() })); roof.rotation.y = Math.PI / 4; roof.scale.set(sx, 1, sz); roof.position.y = h + rh / 2; H.add(roof);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(R * 0.84, rh * 0.84, 4), snowMat); snow.rotation.y = Math.PI / 4; snow.scale.set(sx, 1, sz); snow.position.y = h + rh - rh * 0.42 + 0.06; H.add(snow);
  }
  { const radii = Array.from({ length: 11 }, () => 0.17 + (rng() * 0.1) * 1.4);
    for (const s of [1, -1]) { const roll = new THREE.Mesh(snowRoll(ex * 2.02, s > 0 ? radii : [...radii].reverse()), snowMat); roll.position.set(0, h + 0.04, s * ez * 0.95); H.add(roll); } }
  for (const [s, k] of [[1, 0], [-1, 1]]) { const lintel = new THREE.Mesh(snowRoll(0.72, [0.09, 0.13 + k * 0.01, 0.1], true), snowMat); lintel.position.set(s * (w / 2 - 0.5), h * 0.58 + 0.37, d / 2 + 0.05); H.add(lintel); }
  { // Eiszapfen: unregelmäßig verteilt, verschieden lang/dick/schief, nie unter dem Vordach (dort ragten sie durchs Dach)
    let sd = n * 7919 + 13; const r2 = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);   // eigener Zufall: das Aussehen der Häuser bleibt sonst gleich
    let x = -ex * 0.9 + r2() * 0.15;
    while (x < ex * 0.9) {
      if (Math.abs(x) > 1.0) {
        const big = r2() < 0.18, len = (big ? 0.38 : 0.1) + r2() * (big ? 0.22 : 0.2), rad = 0.016 + r2() * 0.02 + (big ? 0.012 : 0);
        const ic = new THREE.Mesh(_icicleGeo(), icicleMats[Math.floor(r2() * 2)]);
        ic.scale.set(rad, len, rad); ic.rotation.set(Math.PI + (r2() - 0.5) * 0.14, r2() * 6, (r2() - 0.5) * 0.16);
        ic.position.set(x, h - len / 2 + 0.02, ez * 0.96 + (r2() - 0.5) * 0.06); H.add(ic);
      }
      x += 0.1 + r2() * 0.3;
    }
  }
  // Lichterkette an der Dachkante (13 Lämpchen; gezeichnet werden die aller Häuser zusammen, siehe houses)
  { const bo = new THREE.Object3D();
    for (let i = 0; i < 13; i++) {
      const t = i / 12, col = BULB_COLORS[i % BULB_COLORS.length];
      bo.position.set(-ex * 0.95 + t * ex * 1.9, h - 0.07 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.07, ez * 1.0 + 0.03); bo.updateMatrix();
      u.bulbs.push({ on: hot(col, 2.0), at: bo.matrix.clone() });
    } }

  // Schornstein mit Rauch
  const chx = ex * 0.45, chz = -d * 0.1, chTop = roofY(chx, chz) + 0.5;   // Schneehaube sitzt direkt auf dem Schornstein (früher schwebte sie je nach Dachhöhe 25-35 cm darüber)
  if (true) {
    const brick = lambert(0xb0685a, { map: brickTex() });
    H.add(box(0.42, chTop - h, 0.42, brick, chx, h + (chTop - h) / 2, chz));
    H.add(box(0.5, 0.09, 0.5, lambert(0x6d3c36), chx, chTop - 0.02, chz));
    { const sn = new THREE.Mesh(snowLump(n), snowMat); sn.scale.set(0.27, 0.13, 0.27); sn.position.set(chx, chTop + 0.02, chz); sn.rotation.y = n * 1.9; H.add(sn); }
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: 0xdfe6f5, transparent: true, opacity: 0, depthWrite: false, rotation: i * 1.7 + n }));
      s.userData = { phase: i / 6, x: chx, z: chz, y0: chTop + 0.1 }; H.add(s); u.smoke.push(s);
    }
  }

  // Gaube (manche Häuser)
  if (rng() > 0.45) {
    const zz = ez * 0.42, ry = modelRoof ? roofY(0, zz) - 0.12 : h + rh * (1 - zz / ez) * 0.97;
    H.add(box(0.7, 0.55, 0.55, wallMat, 0, ry + 0.1, zz));
    const dr = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.4, 4), lambert(roofColor)); dr.rotation.y = Math.PI / 4; dr.position.set(0, ry + 0.58, zz); H.add(dr);
    const cap = snowLump(n + 1).clone(), cp = cap.attributes.position;   // Schnee folgt den vier Dachflächen der Gaube
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i) * 0.27, z = cp.getZ(i) * 0.27, e = (x ** 6 + z ** 6) ** (1 / 6) / 0.368; cp.setXYZ(i, x, 0.4 * (1 - e) - 0.01 + 0.06 * cp.getY(i), z); }
    cap.computeVertexNormals(); const ds = new THREE.Mesh(cap, snowMat); ds.position.set(0, ry + 0.38, zz); H.add(ds);
    const dw = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ color: WIN_OFF, map: windowTex(n + 2) })); dw.position.set(0, ry + 0.12, zz + 0.28); dw.userData.dyn = true; H.add(dw); u.windows.push(dw.material);
  }

  // Fenster mit Läden und Blumenkästen
  for (const s of [-1, 1]) {
    const cx = s * (w / 2 - 0.5), cy = h * 0.58, fz = d / 2;
    H.add(box(0.64, 0.64, 0.05, painted(0xffffff), cx, cy, fz + 0.01));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: WIN_OFF, map: windowTex(n + (s > 0 ? 1 : 0)) })); glass.position.set(cx, cy, fz + 0.04); glass.userData.dyn = true; H.add(glass); u.windows.push(glass.material);
    if (s < 0 && (n % 3 === 0 || n % 7 === 0)) {   // Hauskatze auf der Fensterbank
      const cat = new THREE.Group(); cat.position.set(cx, cy - 0.03, fz + 0.055); H.add(cat);
      cat.add(new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), new THREE.MeshBasicMaterial({ map: catTex(), transparent: true })));
      u.catEyes = [-1, 1].map((k) => { const e = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.04), new THREE.MeshBasicMaterial({ color: hot(0xffe040, 1.6) })); e.position.set(k * 0.045, 0.026, 0.004); cat.add(e); return e; });
      cat.userData.dyn = true; cat.visible = false; u.cat = cat;
    }
    H.add(box(0.035, 0.5, 0.02, painted(0xffffff), cx, cy, fz + 0.05)); H.add(box(0.5, 0.035, 0.02, painted(0xffffff), cx, cy, fz + 0.05));
    for (const k of [-1, 1]) H.add(box(0.17, 0.66, 0.04, painted(shutterColor), cx + k * 0.42, cy, fz + 0.03));
    H.add(box(0.7, 0.14, 0.2, wood, cx, cy - 0.42, fz + 0.12)); H.add(box(0.7, 0.05, 0.22, snowMat, cx, cy - 0.33, fz + 0.12));
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), basic(i % 2 ? 0xe5484d : 0x2f9e66)); b.position.set(cx - 0.24 + i * 0.12, cy - 0.3, fz + 0.14); H.add(b); }
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc66a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    gl.scale.set(1.6, 1.6, 1); gl.position.set(cx, cy, fz + 0.25); gl.userData.onOpacity = 0.26; H.add(gl); u.glowSprites.push(gl);
  }

  // Eingang: Rahmen, Tür (schwingt auf), Türkranz mit Nummer, Vordach, Laterne
  const fz = d / 2, DW = 1.0, DH = 1.5;
  H.add(box(DW + 0.18, DH + 0.1, 0.1, painted(0xf3ead6), 0, DH / 2 + 0.05, fz + 0.01));
  const doorway = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ color: 0x2a1c14 })); doorway.position.set(0, DH / 2, fz + 0.07); doorway.userData.dyn = true; H.add(doorway);
  const pivot = new THREE.Group(); pivot.position.set(-DW / 2, 0, fz + 0.1); H.add(pivot);
  const door = box(DW, DH, 0.07, planks(0x9a5e2e), DW / 2, DH / 2, 0); pivot.add(door);   // R5: Bretter-Tür mit Eisenbändern
  for (const py of [0.14, 1.36]) pivot.add(box(DW - 0.1, 0.055, 0.02, lambert(0x2c2e38), DW / 2, py, 0.045));
  for (const py of [0.4, 1.1]) pivot.add(box(0.6, 0.42, 0.02, lambert(0x633a1a), DW / 2, py, 0.04));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), basic(0xffd36a)); knob.position.set(DW - 0.13, 0.7, 0.06); pivot.add(knob);
  // Kranz + Schild
  const wreathG = new THREE.Group(); wreathG.position.set(DW / 2, 1.0, 0.06); pivot.add(wreathG);
  wreathG.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.085, 8, 28), lambert(0x2d7a4a)));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3, b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), basic(0xe5484d)); b.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.06); wreathG.add(b); }
  for (const k of [-1, 1]) { const bow = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 4), lambert(0xd43a3f)); bow.position.set(k * 0.07, -0.4, 0.07); bow.rotation.z = k * -1.9; wreathG.add(bow); }
  const plaque = new THREE.Mesh(new THREE.CircleGeometry(0.33, 32), new THREE.MeshBasicMaterial({ map: plaqueTexture(n, 'locked') })); plaque.position.z = 0.05; plaque.userData.dyn = true; wreathG.add(plaque);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd25a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(2.0, 2.0, 1); halo.position.z = 0.04; wreathG.add(halo);
  const rays = new THREE.Mesh(fadeCone(new THREE.ConeGeometry(0.95, 2.2, 18, 1, true)), softCone(new THREE.MeshBasicMaterial({ vertexColors: true, color: hot(0xffcf80, 1.3), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  rays.rotation.x = -Math.PI / 2; rays.position.set(0, 0.85, fz + 0.12 + 1.1); H.add(rays); u.rays = rays;
  // Vordach
  const porchY = h - 0.28;
  { // gewölbtes Dach: seitlich abfallend, vorn leicht aufgeschwungen, Zierkante aus Halbrunden, dicke Schneedecke; runde Pfosten mit Bogenstreben
    const arch = (x, z) => -0.11 * (x / 0.88) ** 2 + 0.06 * Math.max(0, z / 0.41) ** 2;
    const bend = (geo) => { const g = geo.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + arch(p.getX(i), p.getZ(i))); g.computeVertexNormals(); return g; };
    const P = new THREE.Group(), roofM = lambert(roofColor), trim = lambert(roofColor, { side: THREE.DoubleSide }); P.position.set(0, porchY, fz + 0.42); P.rotation.x = 0.28; H.add(P);
    P.add(new THREE.Mesh(bend(new THREE.BoxGeometry(1.74, 0.06, 0.82, 20, 1, 8)), roofM));
    const cover = new THREE.Mesh(bend(snowBox(1.72, 0.1, 0.8)), snowMat); cover.position.y = 0.08; P.add(cover);
    for (let i = 0; i < 11; i++) { const x = -0.79 + i * 0.158, sc = new THREE.Mesh(new THREE.CircleGeometry(0.079, 10, Math.PI, Math.PI), trim); sc.position.set(x, arch(x, 0.41) - 0.025, 0.415); P.add(sc); }
    const top = porchY - 0.22;
    for (const k of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, top - 0.05, 10), wood); post.position.set(k * 0.78, (top - 0.05) / 2 + 0.05, fz + 0.78); H.add(post);
      const brace = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 12, Math.PI / 2), wood); brace.position.set(k * 0.59, top - 0.19, fz + 0.78); if (k < 0) brace.rotation.z = Math.PI / 2; H.add(brace);
    }
    H.add(box(1.6, 0.05, 0.05, wood, 0, top, fz + 0.78)); }
  { const step = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.1, 0.55, 2, 0.045), lambert(0xb7bfd0)); step.position.set(0, 0.05, fz + 0.4); H.add(step); }
  // Laterne am Vordach
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.2, 0.13), new THREE.MeshBasicMaterial({ color: BULB_OFF })); lantern.position.set(-0.55, porchY - 0.42, fz + 0.76); lantern.userData.dyn = true; H.add(lantern);
  H.add(box(0.015, 0.2, 0.015, wood, -0.55, porchY - 0.2, fz + 0.76));
  const lcap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.09, 4), lambert(0x2a2a33)); lcap.position.set(-0.55, porchY - 0.27, fz + 0.76); lcap.rotation.y = Math.PI / 4; H.add(lcap);
  const lg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc66a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  lg.scale.set(1.2, 1.2, 1); lg.position.set(-0.55, porchY - 0.42, fz + 0.8); lg.userData.onOpacity = 0.6; H.add(lg); u.glowSprites.push(lg);

  const gift = new THREE.Group(); gift.position.set(0.38, 0.1, fz + 0.5); H.add(gift);
  const gcol = pick([0xe5484d, 0x4a8bff, 0x3fbf7f, 0xd96bff]);
  gift.add(box(0.3, 0.26, 0.3, lambert(gcol, { map: paperTex(n) }), 0, 0.13, 0)); gift.add(box(0.32, 0.05, 0.07, lambert(0xffd25a), 0, 0.2, 0)); gift.add(box(0.07, 0.27, 0.32, lambert(0xffd25a), 0, 0.13, 0));
  for (const k of [-1, 1]) { const bw = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 10), lambert(0xffd25a)); bw.position.set(k * 0.045, 0.33, 0); bw.rotation.y = k * 0.9; gift.add(bw); }
  const gGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd25a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); gGlow.scale.set(1.1, 1.1, 1); gGlow.position.y = 0.25; gift.add(gGlow);
  mergeStatic(gift); gift.userData.dyn = true; gift.visible = false; u.gift = gift;

  // Lichtschein auf dem Schnee
  g.userData.fz = fz;   // Weg zur Straße wird in der Welt gebaut (siehe ROADS)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffb55a, 1.0), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0.006, fz + 1.5); ground.renderOrder = -1.5; H.add(ground);   // dicht am Boden (der ist per polygonOffset zurückgesetzt): höher legt sich der Schein als heller Streifen vor Sockel, Stufe und Eckbalken

  // Deko: Busch, Brennholz, Schatten
  if (rng() > 0.35) {
    const side = rng() > 0.5 ? 1 : -1, bx = side * (w / 2 + 0.55);
    const bush = new THREE.Mesh(bushGeometry(), grain(lambert(0x2a7a52, { vertexColors: true }), { scale: 28, amount: 0.9 })); bush.scale.set(0.84, 0.68, 0.84); bush.rotation.y = bx * 3; bush.position.set(bx, 0.3, fz - 0.1); H.add(bush);
    const cap = new THREE.Mesh(bushSnowGeometry(), snowMat); cap.scale.copy(bush.scale); cap.rotation.y = bush.rotation.y; cap.position.copy(bush.position); H.add(cap);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), basic(0xe5484d)); const a = rng() * 6; b.position.set(bx + Math.cos(a) * 0.3, 0.3 + rng() * 0.2, fz - 0.1 + Math.sin(a) * 0.3 + 0.1); H.add(b); }
  }
  if (rng() > 0.55) {
    const wx = -(w / 2 + 0.7);
    const lp = logPile(snowMat); lp.position.set(wx, 0, -0.1); H.add(lp);
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(w, d) * 3.0, Math.max(w, d) * 3.0), new THREE.MeshBasicMaterial({ map: shadowTex(), color: 0x050a20, transparent: true, opacity: 0.5, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.004; blob.renderOrder = -2; blob.userData.dyn = true; H.add(blob);   // Häuser haben ihren eigenen weichen Fleck

  // Persönliche Dekoration: je Haus zwei von sechs Motiven
  const iron = lambert(0x2a2d3c), goldB = new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.3) });
  const decos = [
    () => { const wv = new THREE.Group(); wv.position.set(0, h + rh - 0.02, 0); H.add(wv); wv.add(box(0.03, 0.7, 0.03, iron, 0, 0.35, 0)); const arrow = new THREE.Group(); arrow.position.y = 0.62; wv.add(arrow); arrow.add(box(0.5, 0.05, 0.02, goldB, 0, 0, 0)); const hd = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), goldB); hd.rotation.z = -Math.PI / 2; hd.position.x = 0.3; arrow.add(hd); const tl = box(0.14, 0.14, 0.02, goldB, -0.27, 0, 0); arrow.add(tl); wv.userData.dyn = true; u.vane = arrow; },
    () => { const sl = new THREE.Group(); sl.position.set(w / 2 + 0.35, 0.55, -0.2); sl.rotation.z = -0.28; H.add(sl); for (const z of [-0.18, 0.18]) sl.add(box(0.05, 0.05, 1.2, lambert(0x8a5a2a), 0, -0.45, z)); for (let i = 0; i < 4; i++) sl.add(box(0.05, 0.05, 0.5, lambert(0xb5483a), 0, -0.4 + i * 0, -0.4 + i * 0.28).translateX(0)); sl.children.slice(2).forEach((m, i) => { m.rotation.y = Math.PI / 2; m.position.set(0, -0.4, -0.45 + i * 0.3); m.scale.set(1, 1, 0.8); }); },
    () => { H.add(box(0.05, 1.6, 0.05, wood, -w / 2 - 0.9, 0.8, fz - 0.2)); const bh = box(0.34, 0.3, 0.3, lambert(0xc9822b), -w / 2 - 0.9, 1.75, fz - 0.2); H.add(bh); const br = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 4), lambert(0x8a4f2a)); br.rotation.y = Math.PI / 4; br.position.set(-w / 2 - 0.9, 2.0, fz - 0.2); H.add(br); const bs = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.1, 4), snowMat); bs.rotation.y = Math.PI / 4; bs.position.set(-w / 2 - 0.9, 2.07, fz - 0.2); H.add(bs); const bw = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), new THREE.MeshBasicMaterial({ color: WIN_ON })); bw.position.set(-w / 2 - 0.9, 1.78, fz - 0.045); bw.rotation.y = Math.PI; H.add(bw); },
    () => { const sm = new THREE.Group(); sm.position.set(-1.25, 0, fz + 1.2); sm.rotation.y = 0.4; H.add(sm); [[0.28, 0.28], [0.2, 0.7], [0.14, 1.0]].forEach(([r, y]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), snowMat); b.position.y = y; sm.add(b); }); const nz = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 5), lambert(0xff7a1a)); nz.rotation.x = Math.PI / 2; nz.position.set(0, 1.0, 0.17); sm.add(nz); const ht = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 8), lambert(0x1c1c24)); ht.position.y = 1.2; sm.add(ht); const sc2 = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 10), lambert(shutterColor)); sc2.rotation.x = Math.PI / 2; sc2.position.y = 0.88; sm.add(sc2);
      const coal = lambert(0x16161c), twig = lambert(0x5a3a22), dot = (x, y, z) => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), coal); d.position.set(x, y, z); sm.add(d); };
      for (const k of [-1, 1]) dot(k * 0.05, 1.05, 0.125);
      for (let i = 0; i < 3; i++) dot(0, 0.78 - i * 0.09, 0.19 + i * 0.008);
      for (const k of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 0.34, 5), twig); arm.position.set(k * 0.31, 0.79, 0); arm.rotation.z = -k * 1.05; sm.add(arm); const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.01, 0.12, 4), twig); fork.position.set(k * 0.42, 0.9, 0); fork.rotation.z = -k * 0.2; sm.add(fork); } },
    () => { const star = new THREE.Mesh(starGeometry(0.22, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: hot(0xffe08a, 1.5) })); star.position.set(-ex + 0.35, h - 0.55, ez - 0.05); H.add(star); H.add(box(0.01, 0.5, 0.01, iron, -ex + 0.35, h - 0.28, ez - 0.05)); const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); sg.scale.set(0.9, 0.9, 1); sg.position.copy(star.position); H.add(sg); star.userData.dyn = true; u.deco = star; },
    () => { for (let i = 0; i < 3; i++) { const gc = pick([0xe5484d, 0x4a8bff, 0x3fbf7f, 0xd96bff, 0xffc83d]); const sz = 0.3 - i * 0.04; const gb = box(sz, sz * 0.9, sz, lambert(gc, { map: paperTex(n + i) }), w / 2 + 0.55 + (i % 2) * 0.3, sz * 0.45, fz + 0.5 - i * 0.28); gb.rotation.y = i; H.add(gb); H.add(box(sz + 0.02, 0.04, 0.06, lambert(0xffd25a), gb.position.x, sz * 0.9 + 0.01, gb.position.z).rotateY(i)); } },
  ];
  decos[n % 6](); decos[(n * 5 + 2) % 6]();

  // Fernmodell (LoD): Körper, Tür und Fenster als je ein Mesh; die Nah-Teile werden ab LOD_DIST ausgeblendet. Glas, Schild, Lämpchen und Lichtscheine bleiben.
  H.updateMatrixWorld(true);
  const farBody = farMesh(H, solidParts(H, pivot), farMat), farDoor = farMesh(pivot, solidParts(pivot), farMat);
  const glass = []; H.traverse((o) => { if (o.isMesh && u.windows.includes(o.material)) glass.push(o); });
  const farGlass = new THREE.Mesh(mergeGeometries(glass.map((o) => o.geometry.clone().applyMatrix4(o.matrixWorld.clone().premultiply(H.matrixWorld.clone().invert())))), new THREE.MeshBasicMaterial({ color: WIN_OFF, map: windowTex(n) }));
  farGlass.userData.dyn = true; farGlass.visible = false; u.windows.push(farGlass.material);
  mergeStatic(pivot, true); pivot.userData.dyn = true; mergeStatic(H, true);
  u.lod = { near: [...solidParts(H, pivot), ...solidParts(pivot), ...glass, ...(u.cat ? u.cat.children : [])], far: [farBody, farDoor, farGlass] };
  H.add(farBody, farGlass); pivot.add(farDoor);
  Object.assign(u, { rh, pivot, doorway, plaque, halo, lantern, groundGlow: ground, chTop });
  if (winter) {
    // Beide Ansichten teilen Scharnier, Nummer, Geschenk und Lichtzustand.
    const old = new THREE.Group(), oldLeaf = new THREE.Group();
    const shared = new Set([pivot, gift, ground, blob, rays, ...u.smoke]);
    old.add(...H.children.filter(o => !shared.has(o)));
    oldLeaf.add(...pivot.children.filter(o => o !== wreathG));
    const { body, leaf, chimney, perch, plan, width } = snowHouse(u);
    u.snowPlan = plan;
    u.snowWidth = width;
    u.perch = perch;
    H.add(old, body);
    pivot.add(oldLeaf, leaf);
    winter.swap(old, body);
    winter.swap(oldLeaf, leaf);
    const original = { x: chx, z: chz, y0: chTop + .1 };
    winter.onStyle(on => {
      u.w = on ? width : w;
      u.doorX = on ? plan.doorX : 0;
      pivot.position.x = u.doorX-DW/2;
      gift.position.x = u.doorX+.38;
      rays.position.x = ground.position.x = u.doorX;
      wreathG.scale.setScalar(on ? .76 : 1);
      wreathG.position.y = on ? 1.05 : 1;
      gGlow.visible = !on;
      halo.scale.setScalar(on ? .85 : 2);
      for (const puff of u.smoke) Object.assign(puff.userData, on ? chimney : original);
    });
  }
  g.userData = u;
  g.traverse((o) => { o.userData.doorN = n; });
  g.userData = u;
  return g;
}

// ---------- Bäume, Figuren ----------
let _birch;
const birchTex = () => _birch ||= canvasTex(128, (g, s) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, s, s); let sd = 23; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(150,140,125,${0.12 + r() * 0.18})`; g.fillRect(r() * s, 0, 2 + r() * 8, s); }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(45,40,40,${0.35 + r() * 0.5})`; g.fillRect(r() * s, r() * s, 4 + r() * 18, 1 + r() * 1.6); }   // Korkporen
  for (let i = 0; i < 7; i++) { const x = r() * s, y = 8 + r() * (s - 16), w = 10 + r() * 16; g.fillStyle = '#2c282b'; g.beginPath(); g.moveTo(x - w, y + 4); g.quadraticCurveTo(x, y - 9, x + w, y + 4); g.quadraticCurveTo(x, y - 1, x - w, y + 4); g.fill(); }   // Astnarben
});
// Drei Baumarten: schlanke Fichte (5 Etagen, leicht schief), pralle Tanne, kahle Birke mit Schneeklumpen
const SNOWM = new THREE.MeshLambertMaterial({ color: 0xffffff }), POWDER = powder(lambert(0xffffff));   // SNOWM nur für Bäume (foliage() kennt den Schnee), sonst POWDER
function buildTree(scale = 1) {
  const g = new THREE.Group(), roll = rng();
  const green = pick([0x1f6b4c, 0x1b5e45, 0x246f50, 0x2a7a55]);
  const kind = roll < 0.62 ? 'spruce' : roll < 0.84 ? 'fir' : 'birch';
  if (kind === 'birch') {
    const bark = lambert(0xe8e6e0, { map: birchTex() }), h = 2.6 + rng() * 0.8;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, h, 7), bark); trunk.position.y = h / 2; g.add(trunk);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, y = h * (0.55 + 0.07 * i), len = 0.9 - i * 0.07;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, len, 4), bark); br.position.set(Math.cos(a) * len * 0.35, y, Math.sin(a) * len * 0.35); br.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(br);
      if (i % 2 === 0) { const sn = new THREE.Mesh(snowLump(i), SNOWM); sn.scale.set(0.21, 0.11, 0.16); sn.rotation.y = -a; sn.position.set(Math.cos(a) * len * 0.62, y + 0.02 + len * 0.3, Math.sin(a) * len * 0.62); g.add(sn); }
    }
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.7, 6), lambert(0x6a4326)); trunk.position.y = 0.3; g.add(trunk);
    const layers = kind === 'spruce' ? [[1.0, 1.0, 0.8], [0.88, 1.0, 1.4], [0.74, 0.95, 2.0], [0.6, 0.9, 2.55], [0.42, 0.85, 3.05]] : [[1.3, 1.35, 0.95], [1.05, 1.25, 1.65], [0.72, 1.1, 2.3]];
    layers.forEach(([r, hh, y], i) => {
      const c = new THREE.Mesh(tierGeo(r, hh * 1.05, kind === 'spruce' ? 7 : 9), lambert(green)); c.position.set((rng() - 0.5) * 0.06, y, (rng() - 0.5) * 0.06); c.rotation.y = rng() * 6; g.add(c);
      const s = new THREE.Mesh(tierSnow(r, hh * 1.05, kind === 'spruce' ? 7 : 9, (i + Math.floor(roll * 97)) % 3), SNOWM); s.position.copy(c.position); s.rotation.y = c.rotation.y; g.add(s);
      const wide = [0.84, 1, 1.14][Math.floor(roll * 1000) % 3]; c.scale.set(wide, 1, wide); s.scale.copy(c.scale);   // schlank, normal, breit
    });
    g.rotation.z = (rng() - 0.5) * 0.05;
  }
  mergeStatic(g); if (kind !== 'birch') g.traverse((o) => { if (o.isMesh && o.material.vertexColors) foliage(o.material); }); g.scale.setScalar(scale * (kind === 'birch' ? 1 : 1)); g.userData.sway = 0.4 + rng() * 0.8; g.userData.kind = kind; return g;
}
// Junge Tanne fürs Wäldchen (zum Selberschlagen): dicht und buschig, sechs Astetagen mit Schneehauben, Ursprung am Boden, Modellhöhe 2,1 m
const FIR_H = 2.1;
function buildFir(rnd, snow = true) {
  const g = new THREE.Group(), green = lambert([0x1f6b4c, 0x22704f, 0x1b6446, 0x2a7a55][Math.floor(rnd() * 4)]), dark = lambert(0x175a3e);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.5, 7), lambert(0x6a4326)); trunk.position.y = 0.25; g.add(trunk);
  const T = [[0.74, 0.5, 0.42], [0.66, 0.48, 0.72], [0.56, 0.45, 1.0], [0.46, 0.42, 1.27], [0.35, 0.4, 1.52], [0.23, 0.36, 1.75]];
  T.forEach(([r, hh, y], i) => {
    const c = new THREE.Mesh(tierGeo(r, hh * 1.1, 9), !snow ? lambert(0x114030) : i % 2 ? dark : green); c.position.set((rnd() - 0.5) * 0.04, y, (rnd() - 0.5) * 0.04); c.rotation.y = rnd() * 6; g.add(c);
    if (!snow) c.scale.set(0.76, 1, 0.76);   // die Zacken verschwinden unter den Zweigen
    rnd();   // hält die Zufallsfolge wie bisher
    if (snow) { const s = new THREE.Mesh(tierSnow(r, hh * 1.1, 9, i % 3), SNOWM); s.position.copy(c.position); s.rotation.y = c.rotation.y; g.add(s); }
  });
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.38, 7), green); tip.position.y = 2.0; g.add(tip);
  mergeStatic(g); if (!snow) g.add(firTwigs(T, green.color)); g.userData.tiers = T; return g;
}
/** Zweige für den Christbaum in der Stube (man steht direkt davor): je Etage drei Kränze leicht hängender Zweige aus einzelnen Nadeln, ein Netz. Eigener Zufall, die Folge von buildFir bleibt gleich. */
function firTwigs(T, color) {
  const r = mulberry32(4711), pos = [], nor = [], col = [], v = (x, y, z) => new THREE.Vector3(x, y, z), up = v(0, 1, 0), c = new THREE.Color();
  for (const [R, hh, y] of [...T, [0.1, 0.36, 2.0]]) for (const f of [0.02, 0.3, 0.6]) {
    const rad = R * (1 - f), n = Math.round(rad * 40) + 5, a0 = r() * 6;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + r() * 0.5) / n * 6.283, out = v(Math.cos(a), 0, Math.sin(a)), side = v(-out.z, 0, out.x), L = (0.15 + 0.07 * r()) * (R < 0.2 ? 0.6 : 1), p0 = out.clone().multiplyScalar(rad * 0.97 - L * 0.62).setY(y - hh * 0.55 + f * hh * 1.1 + 0.035);
      for (let k = 0; k < 26; k++) {
        const t = (k + 1) / 26, s = k % 2 ? 1 : -1, q = p0.clone().addScaledVector(out, L * t).addScaledVector(up, -0.07 * t + 0.045 * t * t), len = 0.062 * (1 - 0.45 * t) * (0.8 + r() * 0.4);
        const d = out.clone().multiplyScalar(0.55 + t).addScaledVector(side, s * (1.05 - 0.6 * t)).addScaledVector(up, (r() - 0.35) * 0.8).normalize(), w = d.clone().cross(up).normalize().multiplyScalar(0.0048), m = out.clone().addScaledVector(up, 0.7 + r() * 0.5).normalize();
        c.copy(color).multiplyScalar(0.62 + 0.38 * t * r() + 0.1 * f);
        for (const e of [q.clone().add(w), q.clone().sub(w), q.clone().addScaledVector(d, len)]) { pos.push(e.x, e.y, e.z); nor.push(m.x, m.y, m.z); col.push(c.r, c.g, c.b); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); o.userData.dyn = true; return o;
}

// Gusseiserne Gaslaterne: Sockel, Zierringe, geschwungener Arm, Glaslaterne mit Käfig, Schneehaube, Lichtkegel
let _lampGeo;
function buildLamp() {
  _lampGeo ||= {
    stone: lambert(0x6b7390), iron: lambert(0x23273a), gold: new THREE.MeshLambertMaterial({ color: 0x8a6a2a }), snow: POWDER,
    glass: new THREE.MeshBasicMaterial({ color: hot(0xffc870, 1.15), transparent: true, opacity: 0.62, depthWrite: false }),
    core: new THREE.MeshBasicMaterial({ color: hot(0xffe2a0, 2.2) }),
    beam: softCone(new THREE.MeshBasicMaterial({ color: hot(0xffc060, 0.55), vertexColors: true, transparent: true, opacity: 0.36, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })),
    g: { base: new THREE.CylinderGeometry(0.2, 0.25, 0.22, 8), base2: new THREE.CylinderGeometry(0.12, 0.17, 0.3, 8), post: new THREE.CylinderGeometry(0.04, 0.06, 1.9, 8), ring: new THREE.TorusGeometry(0.07, 0.022, 6, 12), arm: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 2.15, 0), new THREE.Vector3(0.015, 2.46, 0), new THREE.Vector3(0.16, 2.66, 0), new THREE.Vector3(0.42, 2.68, 0), new THREE.Vector3(0.62, 2.58, 0)]), 28, 0.028, 6), chain: new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), hook: new THREE.TorusGeometry(0.045, 0.014, 6, 12), knob: new THREE.SphereGeometry(0.06, 8, 6), glass: new THREE.CylinderGeometry(0.15, 0.11, 0.38, 6), bar: new THREE.BoxGeometry(0.025, 0.4, 0.025), roof: new THREE.ConeGeometry(0.24, 0.2, 6), cap: new THREE.ConeGeometry(0.16, 0.12, 6), plate: new THREE.CylinderGeometry(0.13, 0.08, 0.05, 6), core: new THREE.SphereGeometry(0.075, 10, 8), fin: new THREE.SphereGeometry(0.035, 6, 6), beam: fadeCone(new THREE.CylinderGeometry(0.17, 1.1, 2.3, 18, 1, true)) },
  };
  const M = _lampGeo, G = M.g, g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(G.base, M.stone, 0, 0.11, 0); add(G.base2, M.stone, 0, 0.37, 0); add(G.post, M.iron, 0, 1.3, 0);
  for (const y of [0.62, 1.55, 2.05]) { const r = add(G.ring, M.gold, 0, y, 0); r.rotation.x = Math.PI / 2; r.scale.setScalar(y > 2 ? 0.85 : 1); }
  add(G.arm, M.iron, 0, 0, 0);     // geschwungener Arm: vom Mast über die Laterne
  add(G.knob, M.gold, 0, 2.3, 0); add(G.chain, M.iron, 0.62, 2.5, 0); add(G.hook, M.gold, 0.62, 2.43, 0).rotation.y = Math.PI / 2;   // Kette + Öse: die Laterne hängt wirklich daran
  const L = new THREE.Group(); L.position.set(0.62, 2.0, 0); g.add(L);
  const lm = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); L.add(m); return m; };
  lm(G.plate, M.iron, 0, -0.2, 0); lm(G.glass, M.glass, 0, 0, 0); lm(G.core, M.core, 0, -0.02, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6, b = lm(G.bar, M.iron, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13); b.rotation.set(Math.sin(a) * 0.06, 0, -Math.cos(a) * 0.06); }
  lm(G.roof, M.iron, 0, 0.29, 0); lm(G.cap, M.snow, 0, 0.35, 0); lm(G.fin, M.gold, 0, 0.46, 0);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffcf80, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(2.8, 2.8, 1); L.add(halo);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff1cf, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); spark.scale.set(0.6, 0.6, 1); L.add(spark);
  const beam = new THREE.Mesh(G.beam, M.beam); beam.position.set(0, -1.2, 0); L.add(beam);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffb55a, 0.85), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(0.62, 0.006, 0); pool.renderOrder = -1.5; g.add(pool);   // dicht am Boden wie der Schein vor den Häusern
  g.userData.flicker = { halo, spark, pool, ph: Math.random() * 10 };
  mergeStatic(g);
  return g;
}

function buildSleigh() {   // der Weihnachtsmann, der gelegentlich tief über das Dorf fliegt
  const g = new THREE.Group();
  if (hasModel('sleigh')) {   // in Blender modelliert (assets/blender/sleigh.py)
    const m = instance('sleigh'); m.rotation.y = Math.PI / 2; g.add(m);
  } else {
  const red = lambert(0xc4262e), gold = new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.6) });
  g.add(box(1.6, 0.5, 0.9, red, 0, 0.5, 0)); g.add(box(0.15, 0.7, 0.9, red, -0.8, 0.8, 0));
  for (const s of [-1, 1]) { const r = box(2.0, 0.07, 0.08, gold, 0.05, 0.12, s * 0.4); g.add(r); g.add(box(0.07, 0.35, 0.07, gold, -0.4, 0.3, s * 0.4)); g.add(box(0.07, 0.35, 0.07, gold, 0.5, 0.3, s * 0.4)); }
  const santa = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lambert(0xd43a3f)); santa.position.set(-0.15, 1.0, 0); g.add(santa);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), lambert(0xf3c9a5)); head.position.set(-0.15, 1.38, 0); g.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.36, 8), lambert(0xd43a3f)); hat.position.set(-0.15, 1.65, 0); g.add(hat);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), lambert(0xb08a5a)); sack.position.set(-0.55, 0.95, 0); g.add(sack);
  }
  for (let i = 0; i < 3; i++) {
    const d = buildReindeer(i === 2); d.scale.setScalar(0.7); d.rotation.y = Math.PI / 2; d.position.set(2.2 + i * 1.8, 0.0, 0); g.add(d);
    g.userData.deer = (g.userData.deer || []).concat(d);
  }
  // Geschirr: Zügel vom Schlitten bis zum vordersten Rentier, mit goldenen Schellen
  { const rein = lambert(0x5a2a1a), bell = new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.6) });
    for (const s of [-1, 1]) {
      const z = s * 0.24, len = 5.0, r = box(len, 0.03, 0.03, rein, 1.25 + len / 2, 0.8, z); g.add(r);
      const r2 = box(len, 0.03, 0.03, rein, 1.25 + len / 2, 0.62, z * 0.9); g.add(r2);
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), bell); b.position.set(1.8 + i * 0.95, 0.74, z); g.add(b); }
    } }
  { // Funkenschweif: viele kleine, nach hinten kleiner und blasser werdende Lichtpunkte (statt zweier gestreckter Leuchtflecken)
    const tm = glowTex();
    for (let i = 0; i < 16; i++) {
      const k = i / 15, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tm, color: i % 3 ? 0xffd27a : 0xfff1cf, transparent: true, opacity: 0.7 * (1 - k) ** 1.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(0.75 * (1 - k * 0.8)); sp.position.set(-1.6 - k * 7 + Math.sin(i * 12.9) * 0.3, 0.5 + Math.sin(i * 4.1) * 0.35 + k * 0.2, Math.sin(i * 7.7) * 0.45); g.add(sp);
    }
  }
  g.scale.setScalar(1.7);
  return g;
}

export function createWorld(canvas, opts) {
  const _v0 = new THREE.Vector3();
  const { date = '', special = {}, audio, onThing, onDoorClick, onFigureClick, onNearDoor, onModeChange, quotes = [], names = [], getHints = () => [] } = opts;
  const bubblesEl = document.getElementById('bubbles');
  const small = Math.min(innerWidth, innerHeight) < 700;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });   // gezeichnet wird in Zielpuffer des Composers (mit eigenem Tiefenpuffer); der Bildschirmpuffer braucht weder Tiefe noch Schablone
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2));
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());   // Handy hat den Grafikspeicher zurückgefordert: nach Rückkehr neu aufbauen
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  { const an = Math.min(4, renderer.capabilities.getMaxAnisotropy()); for (const t of [cobbleTex(), trodTex(), plankTex()]) t.anisotropy = an; }   // Pflaster und Wege wirken im flachen Blickwinkel (Augenhöhe!) sonst verwaschen
  // Festes nach Programm sortiert statt nur nach Material: ein Programmwechsel lädt Kamera und Lichter neu hoch, das kostete im Dorf 160 Wechsel je Bild
  { const prog = (m) => m.prog ?? (m.prog = renderer.properties.get(m).currentProgram?.id) ?? 0; renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || prog(a.material) - prog(b.material) || a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id); }
  renderer.debug.checkShaderErrors = !!navigator.webdriver;   // die Rückfrage nach jedem Shader hält das Bild an; Fehler darin finden die Tests
  setModelEnv(renderer);
  const scene = new THREE.Scene();
  let sprites = null;   // Lichtscheine/Rauch gebündelt (spritebatch.js), sobald die Kamera steht
  scene.fog = new THREE.Fog(HORIZON, 42, 115);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.25, 800);
  // Hochformat (Handy): vertikales Sichtfeld vergrößern, damit seitlich genug zu sehen ist (sonst füllt schon der Weihnachtsbaum alles)
  let baseFov = 50;
  // Handy: weiteres Blickfeld als Standard (wirkte sonst "nah und groß"); mit zwei Fingern lässt es sich zusammenziehen/aufziehen, die Wahl wird gemerkt
  const isTouch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches);
  let fovScale = isTouch ? 1.14 : 1; try { const sv = parseFloat(localStorage.getItem('fovScale')); if (sv >= 0.8 && sv <= 1.45) fovScale = sv; } catch { /* egal */ }
  function setFov(f) { baseFov = f; const ff = f * fovScale; let v = ff; if (camera.aspect < 1) v = Math.min(104, Math.max(ff, 2 * Math.atan(Math.tan(ff * (isTouch ? 1.3 : 1.15) * Math.PI / 360) / camera.aspect) * 180 / Math.PI)); camera.fov = v; camera.updateProjectionMatrix(); }
  camera.position.set(0, 30, 40);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 5; controls.maxDistance = 52;
  controls.maxPolarAngle = Math.PI / 2 - 0.06; controls.minPolarAngle = 0.15;
  controls.autoRotate = true; controls.autoRotateSpeed = 0.35; controls.panSpeed = 0.6;
  let idleTimer, tween = null;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idleTimer); tween = null; });
  controls.addEventListener('end', () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => { controls.autoRotate = true; }, 30000); });

  // Nachthimmel mit Farbverlauf
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x040820) }, mid: { value: new THREE.Color(0x14265a) }, hor: { value: new THREE.Color(HORIZON) }, glow: { value: new THREE.Color(0x6a4a8a) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top,mid,hor,glow; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(hor, mid, smoothstep(0.0,0.3,h)); c = mix(c, top, smoothstep(0.25,0.85,h)); c += glow*0.35*(1.0-smoothstep(0.0,0.18,abs(h-0.03))); gl_FragColor = vec4(c,1.0); }',
  }));
  scene.add(dome);

  // Sterne (schwacher Hintergrund – die Sternbilder weiter unten stechen heraus), Mond mit Schein
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) { const a = rng() * Math.PI * 2, e = 0.1 + rng() * 1.35, R = 380; starPos[i * 3] = Math.cos(a) * Math.cos(e) * R; starPos[i * 3 + 1] = Math.sin(e) * R; starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: new THREE.Color(0xc4cfee), size: 1.8, sizeAttenuation: false, fog: false, map: flakeTex(), transparent: true, opacity: 0.6, depthWrite: false })));
  const [dY, dM, dD] = (date || new Date().toISOString().slice(0, 10)).split('-').map(Number);
  const synodic = 29.530588853, jd = Date.UTC(dY, dM - 1, dD, 20) / 86400000 + 2440587.5;
  const phase = (((jd - 2451550.1) / synodic) % 1 + 1) % 1;           // 0 = Neumond, 0.5 = Vollmond
  const PHASE_NAMES = ['Neumond', 'zunehmende Sichel', 'zunehmender Halbmond', 'zunehmender Mond', 'Vollmond', 'abnehmender Mond', 'abnehmender Halbmond', 'abnehmende Sichel'];
  const phaseName = PHASE_NAMES[Math.round(phase * 8) % 8];
  const moonTexture = canvasTex(256, (g, w) => {
    const R = w * 0.46, cx = w / 2, cy = w / 2, waxing = phase < 0.5, k = Math.cos(phase * 2 * Math.PI);   // k=1 neu, -1 voll
    g.fillStyle = '#2a3358'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();                                         // dunkle Scheibe (Erdlicht)
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.fillStyle = '#fff6dc';
    g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2, !waxing); g.fill();                                     // beleuchtete Halbscheibe
    g.fillStyle = k > 0 ? '#2a3358' : '#fff6dc'; g.beginPath(); g.ellipse(cx, cy, Math.abs(k) * R, R, 0, 0, 7); g.fill(); g.restore();   // Terminator
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.globalCompositeOperation = 'darken'; let sd = 47; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);   // 'darken': auf der Nachtseite leuchtet nichts auf
    for (const [mx, my, mr] of [[-0.28, -0.34, 0.3], [0.12, -0.42, 0.22], [0.3, -0.12, 0.24], [-0.42, 0.04, 0.2], [0.04, 0.02, 0.17], [-0.18, 0.3, 0.13], [0.52, -0.3, 0.1]]) for (let i = 0; i < 9; i++) {   // Meere aus überlappenden weichen Flecken
      const x = cx + (mx + (rnd() - 0.5) * mr) * R, y = cy + (my + (rnd() - 0.5) * mr) * R, r = mr * R * (0.4 + rnd() * 0.45), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(135,135,155,.2)'); gr.addColorStop(0.7, 'rgba(135,135,155,.14)'); gr.addColorStop(1, 'rgba(135,135,155,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 70; i++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * R * 0.93, x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q, r = 1.2 + rnd() * rnd() * 9;
      g.fillStyle = 'rgba(120,115,130,.25)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = Math.max(0.8, r * 0.28); g.strokeStyle = 'rgba(110,105,125,.4)'; g.beginPath(); g.arc(x, y, r, 3.4, 6.1); g.stroke(); }   // Schattenrand
  });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture, color: hot(0xffffff, 0.85), transparent: true, fog: false, depthWrite: false })); moon.scale.set(34, 34, 1);
  moon.position.set(-170, 150, -210); moon.userData.moon = true; scene.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xaab8ff, transparent: true, opacity: 0.22, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  moonGlow.scale.set(150, 150, 1); moonGlow.position.copy(moon.position); scene.add(moonGlow);

  // Funkelnde Sterne (zweite Lage), Wolken, Sternschnuppen
  const twPos = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) { const a = rng() * Math.PI * 2, e = 0.15 + rng() * 1.3, R = 372; twPos[i * 3] = Math.cos(a) * Math.cos(e) * R; twPos[i * 3 + 1] = Math.sin(e) * R; twPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R; }
  const twGeo = new THREE.BufferGeometry(); twGeo.setAttribute('position', new THREE.BufferAttribute(twPos, 3));
  const twinkle = new THREE.Points(twGeo, new THREE.PointsMaterial({ color: new THREE.Color(0xb4c2e6), size: 2.2, sizeAttenuation: false, fog: false, map: flakeTex(), transparent: true, depthWrite: false })); scene.add(twinkle);
  const cloudTex = canvasTex(128, (g, s) => { for (let i = 0; i < 14; i++) { const x = 38 + rng() * 52, y = 46 + rng() * 36, r = 12 + rng() * 17, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); } });
  const clouds = [];
  for (let i = 0; i < 9; i++) { const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0x5b6aa8, transparent: true, opacity: 0.28 + rng() * 0.15, depthWrite: false, fog: false })); const a = rng() * 6.283, R = 300; c.position.set(Math.cos(a) * R, 70 + rng() * 70, Math.sin(a) * R); c.scale.set(150 + rng() * 120, 50 + rng() * 30, 1); c.userData = { a, R, y: c.position.y, sp: 0.004 + rng() * 0.006 }; scene.add(c); clouds.push(c); }
  // Sternschnuppe: Band aus SH_SEG Abschnitten, Eckpunkte jeden Frame aus der Bahn (Großkreis) berechnet – zur Kamera gedreht, verjüngt und verglüht nach hinten; dazu ein Leuchtkopf
  const SH_SEG = 28, SH_R = 330, shPos = new Float32Array((SH_SEG + 1) * 6), shCol = new Float32Array((SH_SEG + 1) * 6), shGeo = new THREE.BufferGeometry(), shIdx = [];
  for (let i = 0; i < SH_SEG; i++) { const a = i * 2; shIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  shGeo.setIndex(shIdx); shGeo.setAttribute('position', new THREE.BufferAttribute(shPos, 3).setUsage(THREE.DynamicDrawUsage)); shGeo.setAttribute('color', new THREE.BufferAttribute(shCol, 3).setUsage(THREE.DynamicDrawUsage));
  const streak = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); streak.frustumCulled = false; streak.visible = false; scene.add(streak);
  const shootHead = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hot(0xeef3ff, 2.4), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); shootHead.visible = false; scene.add(shootHead);
  const shoot = { t: -1, next: 18 + rng() * 22, dur: 1, arc: 0.3, tail: 0.15, from: new THREE.Vector3(), dir: new THREE.Vector3(), twin: false, seen: false, n: 0 };

  // Herz und Widmung aus Sternen (Easter Egg: lange hinschauen)
  const d0 = new THREE.Vector3(0.42, 0.5, -0.76).normalize(), rightV = new THREE.Vector3().crossVectors(d0, new THREE.Vector3(0, 1, 0)).normalize(), upV = new THREE.Vector3().crossVectors(rightV, d0).normalize();
  const hearts = [];
  { const SC = 1.05, R = 360;
    for (let i = 0; i < 70; i++) { const a = (i / 70) * Math.PI * 2, x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); hearts.push([x * 2.0, y * 2.0 + 30]); }
    const name = String(special.name || 'Für dich'), cvs = document.createElement('canvas'); cvs.width = 640; cvs.height = 140; const cg = cvs.getContext('2d');
    cg.fillStyle = '#fff'; cg.font = 'bold 110px Georgia, serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText(name, 320, 72);
    const im = cg.getImageData(0, 0, 640, 140).data;
    for (let y = 0; y < 140; y += 7) for (let x = 0; x < 640; x += 7) if (im[(y * 640 + x) * 4 + 3] > 140) hearts.push([(x - 320) * 0.32, -(y - 70) * 0.32 - 28]);
    const arr = new Float32Array(hearts.length * 3);
    hearts.forEach(([x, y], i) => { const p = d0.clone().multiplyScalar(R).addScaledVector(rightV, x * SC).addScaledVector(upV, y * SC); arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    scene.add(new THREE.Points(hg, new THREE.PointsMaterial({ color: hot(0xffe2b0, 2.0), size: 4.6, sizeAttenuation: false, fog: false, map: flakeTex(), transparent: true, opacity: 0.85, depthWrite: false })));
  }

  // Sternbilder der Nordhalbkugel: echte Örter (J2000) und Helligkeiten der Hauptsterne, umgerechnet in Horizontkoordinaten für den Kalendertag
  // um 21 Uhr MEZ, 50° N / 10° O (Deutschland). Nur die bekannten, im Winterhalbjahr abends sichtbaren Bilder; was unter dem Horizont steht, fehlt – wie am echten Himmel.
  // Weltrichtungen: Y = Zenit, Norden = (-sin 20°, 0, -cos 20°) (knapp links von -Z: Nordlicht im Norden), Osten = (cos 20°, 0, -sin 20°).
  // Die 20° halten Herz und Widmung (Easter Egg, d0) frei vom Großen Wagen und den Mond fern von Schwan und Drache; Sterne direkt am Herz oder hinter dem Mond entfallen.
  // [Rektaszension h, Deklination °, Helligkeit mag (null = nur Linienpunkt), Spektralklasse]; Linien: Ketten lokaler Indizes
  const CONSTELLATIONS = [
    ['Großer Bär', [[11.062, 61.751, 1.79, 'K'], [11.031, 56.382, 2.37, 'A'], [11.897, 53.695, 2.44, 'A'], [12.257, 57.033, 3.31, 'A'], [12.900, 55.960, 1.77, 'A'], [13.399, 54.925, 2.27, 'A'], [13.792, 49.313, 1.86, 'B'], [9.526, 63.062, 3.65, 'F'], [8.504, 60.718, 3.36, 'G'], [9.849, 59.039, 3.80, 'F'], [9.548, 51.678, 3.17, 'F'], [8.987, 48.042, 3.14, 'A'], [9.060, 47.157, 3.60, 'A'], [11.768, 47.779, 3.71, 'K'], [11.161, 44.498, 3.01, 'K'], [10.372, 41.499, 3.05, 'M'], [10.284, 42.914, 3.45, 'A'], [11.308, 33.094, 3.48, 'K'], [11.303, 31.529, 3.79, 'G'], [13.420, 54.988, 4.01, 'A']],
      '0-1-2-3-0 3-4-5-6 0-7-8 7-9-10-11-12 2-13-14-15-16 13-17-18'],
    ['Kleiner Bär', [[2.530, 89.264, 1.98, 'F'], [17.537, 86.586, 4.35, 'A'], [16.766, 82.037, 4.21, 'G'], [15.734, 77.795, 4.32, 'A'], [14.845, 74.156, 2.08, 'K'], [15.345, 71.834, 3.05, 'A'], [16.292, 75.755, 4.95, 'F']], '0-1-2-3-4-5-6-3'],
    ['Kassiopeia', [[0.153, 59.150, 2.28, 'F'], [0.675, 56.537, 2.24, 'K'], [0.945, 60.717, 2.15, 'B'], [1.430, 60.235, 2.68, 'A'], [1.907, 63.670, 3.37, 'B']], '0-1-2-3-4'],
    ['Orion', [[5.919, 7.407, 0.45, 'M'], [5.242, -8.202, 0.13, 'B'], [5.419, 6.350, 1.64, 'B'], [5.533, -0.299, 2.23, 'B'], [5.604, -1.202, 1.69, 'B'], [5.679, -1.943, 1.77, 'O'], [5.796, -9.670, 2.06, 'B'], [5.585, 9.934, 3.39, 'O'], [5.591, -5.910, 2.77, 'O'], [4.830, 6.961, 3.19, 'F'], [4.843, 8.900, 4.35, 'A'], [4.853, 5.605, 3.69, 'B'], [4.904, 2.441, 3.72, 'B'], [6.040, 9.648, 4.12, 'A'], [6.126, 14.768, 4.42, 'B'], [6.399, 14.209, 4.48, 'B']],
      '0-2 0-5 2-3-4-5-6 3-1 0-7-2 4-8 2-9 10-9-11-12 0-13-14-15'],
    ['Stier', [[4.599, 16.509, 0.87, 'K'], [5.438, 28.608, 1.65, 'B'], [5.627, 21.142, 3.00, 'B'], [4.478, 15.871, 3.40, 'A'], [4.330, 15.628, 3.65, 'K'], [4.382, 17.543, 3.76, 'K'], [4.477, 19.180, 3.53, 'K'], [4.011, 12.490, 3.47, 'B'], [3.414, 9.029, 3.60, 'G'], [3.453, 9.733, 3.74, 'B']], '2-0-3-4-5-6-1 4-7-8'],
    ['Plejaden', [[3.791, 24.105, 2.87, 'B'], [3.819, 24.053, 3.62, 'B'], [3.748, 24.113, 3.70, 'B'], [3.764, 24.368, 3.87, 'B'], [3.772, 23.948, 4.18, 'B'], [3.754, 24.467, 4.30, 'B'], [3.819, 24.137, 5.05, 'B'], [3.738, 24.289, 5.45, 'B']], ''],
    ['Zwillinge', [[7.577, 31.888, 1.58, 'A'], [7.755, 28.026, 1.14, 'K'], [6.629, 16.399, 1.92, 'A'], [6.732, 25.131, 2.98, 'G'], [6.383, 22.514, 2.88, 'M'], [6.248, 22.507, 3.28, 'M'], [7.335, 21.982, 3.53, 'F'], [7.068, 20.570, 3.79, 'G'], [7.186, 30.245, 4.41, 'K'], [7.741, 24.398, 3.57, 'G'], [6.755, 12.896, 3.35, 'F'], [7.301, 16.540, 3.58, 'A'], [7.599, 26.896, 4.06, 'M'], [7.429, 27.798, 3.79, 'K'], [6.880, 33.961, 3.60, 'A']],
      '0-8-3-4-5 8-14 8-13-12-1 12-6-7-2 6-11-10 1-9'],
    ['Kleiner Hund', [[7.655, 5.225, 0.34, 'F'], [7.453, 8.289, 2.89, 'B']], '0-1'],
    ['Perseus', [[3.405, 49.861, 1.79, 'F'], [3.136, 40.956, 2.12, 'B'], [3.902, 31.884, 2.85, 'B'], [3.964, 40.010, 2.88, 'B'], [3.080, 53.506, 2.93, 'G'], [3.715, 47.788, 3.01, 'B'], [2.845, 55.896, 3.76, 'K'], [3.086, 38.840, 3.39, 'M'], [3.753, 42.579, 3.77, 'F'], [3.983, 35.791, 4.04, 'O'], [3.738, 32.288, 3.83, 'B'], [3.158, 44.857, 3.80, 'K'], [3.152, 49.613, 4.05, 'G']],
      '6-4-0-5-8-3-9-2-10 0-12-11-1-7'],
    ['Fuhrmann', [[5.278, 45.998, 0.08, 'G'], [5.992, 44.948, 1.90, 'A'], [5.995, 37.213, 2.62, 'A'], [4.950, 33.166, 2.69, 'K'], [5.032, 43.823, 2.99, 'F'], [5.109, 41.234, 3.17, 'B'], [5.041, 41.076, 3.75, 'K'], [5.438, 28.608, null]], '0-1-2-7-3-0 0-4-6-5'],
    ['Schwan', [[20.690, 45.280, 1.25, 'A'], [20.370, 40.257, 2.23, 'F'], [20.770, 33.970, 2.48, 'K'], [19.750, 45.131, 2.87, 'B'], [19.512, 27.960, 3.08, 'K'], [21.216, 30.227, 3.21, 'G'], [19.938, 35.083, 3.89, 'K'], [19.495, 51.730, 3.76, 'A'], [19.285, 53.368, 3.80, 'K']], '0-1-6-4 3-1-2-5 3-7-8'],
    ['Pegasus', [[23.079, 15.205, 2.48, 'B'], [23.063, 28.083, 2.42, 'M'], [0.220, 15.184, 2.83, 'B'], [21.736, 9.875, 2.39, 'K'], [22.691, 10.831, 3.40, 'B'], [22.717, 30.221, 2.94, 'G'], [22.170, 6.198, 3.53, 'A'], [0.140, 29.091, null], [22.775, 23.566, 3.95, 'G'], [22.117, 25.345, 3.76, 'F']], '7-1-0-2-7 0-4-6-3 1-5 1-8-9'],
    ['Andromeda', [[0.140, 29.091, 2.06, 'B'], [0.655, 30.861, 3.27, 'K'], [1.162, 35.621, 2.07, 'M'], [2.065, 42.330, 2.10, 'K'], [0.946, 38.499, 3.86, 'A'], [0.830, 41.079, 4.53, 'B']], '0-1-2-3 2-4-5'],
    ['Fische', [[2.034, 2.764, 3.82, 'A'], [1.688, 5.487, 4.44, 'K'], [1.524, 15.346, 3.62, 'G'], [1.757, 9.158, 4.26, 'K'], [1.640, 12.136, 5.50, 'K'], [1.049, 7.890, 4.28, 'K'], [0.811, 7.585, 4.43, 'K'], [23.988, 6.863, 4.01, 'F'], [23.665, 5.626, 4.13, 'A'], [23.464, 6.379, 4.28, 'F'], [23.286, 3.282, 3.69, 'G'], [23.449, 1.256, 4.94, 'K'], [23.700, 1.780, 4.50, 'A']], '0-1-5-6-7-8-9-10-11-12-8 1-3-4-2'],
  ];
  const SPEC = { O: 0x9db4ff, B: 0xb0c4ff, A: 0xdde6ff, F: 0xf8f6ff, G: 0xfff0d0, K: 0xffcf98, M: 0xffa870 };
  const sky = { names: [], stars: 0, lines: 0, polaris: 0, centers: {}, alpha: {}, minY: 1, north: new THREE.Vector3(-Math.sin(0.349), 0, -Math.cos(0.349)), lineK: 0, mat: null, lineMat: null };
  {
    const lat = 50 * Math.PI / 180, cl = Math.cos(lat), sl = Math.sin(lat), cn = Math.cos(0.349), sn = Math.sin(0.349), R = 365;
    const lst = ((18.697374558 + 24.06570982441908 * (Date.UTC(dY, dM - 1, dD, 20) / 86400000 + 2440587.5 - 2451545) + 10 / 15) % 24 + 24) % 24;   // Ortssternzeit (h), 20 Uhr UT
    const toWorld = (ra, de) => { const H = (lst - ra) * Math.PI / 12, d = de * Math.PI / 180, e = -Math.cos(d) * Math.sin(H), n = Math.sin(d) * cl - Math.cos(d) * Math.cos(H) * sl, u = sl * Math.sin(d) + cl * Math.cos(d) * Math.cos(H); return new THREE.Vector3(e * cn - n * sn, u, -(e * sn + n * cn)); };
    const heartPoly = hearts.slice(0, 70), inHeart = (x, y) => { let c = false; for (let i = 0, j = 69; i < 70; j = i++) { const [xi, yi] = heartPoly[i], [xj, yj] = heartPoly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const moonDir = moon.position.clone().normalize();
    const blocked = (v) => { if (v.dot(moonDir) > 0.9962) return true; if (v.dot(d0) < 0.8) return false; const x = v.dot(rightV) * 360 / 1.05, y = v.dot(upV) * 360 / 1.05; return inHeart(x, y) || hearts.some(([hx, hy]) => Math.hypot(hx - x, hy - y) < 8); };
    const pos = [], col = [], size = [], seg = [], c = new THREE.Color();
    for (const [name, list, chains] of CONSTELLATIONS) {
      const dirs = list.map(([ra, de, mag]) => { const v = toWorld(ra, de); return v.y > 0.009 && !blocked(v) ? v : null; }); let n = 0; const ctr = new THREE.Vector3();
      list.forEach(([, , mag, sp], i) => { const v = dirs[i]; if (!v || mag === null) return;
        const ext = 0.3 + 0.7 * smooth(0, 0.22, v.y), b = Math.max(0.55, Math.min(3, 2.3 - 0.36 * mag)) * ext;   // Helligkeit nach Magnitude, in Horizontnähe gedämpft (Extinktion)
        pos.push(v.x * R, v.y * R, v.z * R); c.set(SPEC[sp]).multiplyScalar(b); col.push(c.r, c.g, c.b); size.push(Math.max(4.5, Math.min(19, 4.2 + (4.6 - mag) * 2.7)) * (0.7 + 0.3 * ext));
        n++; ctr.add(v); sky.minY = Math.min(sky.minY, v.y); });
      if (name === 'Kleiner Bär' && dirs[0]) sky.polaris = Math.asin(dirs[0].y) * 180 / Math.PI;
      for (const ch of chains.split(' ').filter(Boolean)) { const k = ch.split('-').map(Number); for (let i = 1; i < k.length; i++) { const a = dirs[k[i - 1]], b = dirs[k[i]]; if (!a || !b) continue;   // Linien mit Lücke vor den Sternen
        const A = a.clone().multiplyScalar(R * 0.995), B = b.clone().multiplyScalar(R * 0.995), L = A.distanceTo(B), f = Math.min(0.3, 5.5 / L); seg.push(...A.clone().lerp(B, f).toArray(), ...B.clone().lerp(A, f).toArray()); sky.lines++; } }
      if (n >= 2) { sky.names.push(name); sky.centers[name] = ctr.normalize().toArray(); if (dirs[0]) sky.alpha[name] = dirs[0].toArray(); }
      sky.stars += n;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
    sky.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, pr: { value: renderer.getPixelRatio() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 col; attribute float size; uniform float t, pr; varying vec3 vC; void main(){ float ph = fract(sin(dot(position, vec3(12.99, 78.23, 37.72))) * 43758.55) * 6.283; float lo = 1.0 - clamp(normalize(position).y * 3.0, 0.0, 1.0); vC = col * (1.0 + (0.07 + 0.2 * lo) * sin(t * (1.7 + ph * 0.4) + ph * 3.0)); gl_PointSize = size * pr; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vC; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float a = exp(-d * 5.0) + 0.3 * exp(-d * 1.6) * (1.0 - d); gl_FragColor = vec4(vC * a, 1.0); }' });
    const pts = new THREE.Points(g, sky.mat); pts.frustumCulled = false; scene.add(pts);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    sky.lineMat = new THREE.LineBasicMaterial({ color: 0x9fb6ff, transparent: true, opacity: 0.028, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    const ls = new THREE.LineSegments(lg, sky.lineMat); ls.frustumCulled = false; scene.add(ls);
  }

  // Nordlicht
  // Gruppe folgt der Kamera (= unendlich weit weg); „Norden“ des Nordlichts liegt in Weltnorden (siehe sky.north)
  const auroraSky = new THREE.Group(); scene.add(auroraSky);
  const aurora = createAurora(auroraSky, { north: 0.349 + 1.9 });   // Weltnorden + 1,9 rad: 90° links vom Mond, damit nicht beide an derselben Stelle stehen; dort ist der Horizont niedrig und der Himmel frei (rechts hängt „Für dich“)

  // Licht
  const ambient = new THREE.HemisphereLight(0x8aa4f0, 0x3b3f66, 0.95);
  scene.add(ambient);
  const MOON_DIR = moon.position.clone().normalize();   // das Licht kommt aus der Richtung des sichtbaren Mondes (Schatten fallen vom Mond weg)
  const moonLight = new THREE.DirectionalLight(0xc4d4ff, 1.9); moonLight.position.copy(MOON_DIR).multiplyScalar(100); scene.add(moonLight, moonLight.target);
  // Schatten des Mondlichts: nur ein Fenster von 60 m um den Spieler (3,4 cm je Texel), folgt ihm; Schalter über setGraphics/degrade (siehe unten)
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  { const sh = moonLight.shadow, SC = 30; sh.mapSize.set(2048, 2048); Object.assign(sh.camera, { left: -SC, right: SC, top: SC, bottom: -SC, near: 1, far: 220 }); sh.bias = -0.001; sh.normalBias = 0.08; sh.radius = 3; }

  // Boden mit leichter Körnung, Schneehügel, Glitzer
  for (let i = 0; i < 7200; i++) rng();   // so viele Zufallszahlen verbrauchte die frühere Bodentextur: Bäume und Häuser bleiben, wo sie sind
  const snowTex = snowTexture(440 / 7); snowTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());   // Kachel 7 m; Schneeboden bleibt auch flach und weit entfernt scharf statt zu verwaschen
  // Boden als ungleichmäßiges Gitter: im ebenen Dorf (|x|,|z| < 30) grob, in der Hügelzone dicht (3 m, wie die Höhenfunktion es braucht), weit draußen im Dunst wieder grob.
  // Das spart gegenüber dem 200x200-Gitter rund 60.000 Dreiecke; die Gitterlinien in der Hügelzone liegen eng genug, dass Objekte auf heightAt() nicht schweben.
  // Durchgehend 3 m bis -312: dieselbe Achse gilt für x und z, und im Streifen -30..30 liegen jetzt Piste (Skikessel) und Bergtunnel
  const gAxis = [-400, -380]; for (let v = -360; v < 150; v += 3) gAxis.push(v);; for (let v = 150; v <= 282; v += 4) gAxis.push(v); gAxis.push(320, 400);   // bis -360 dicht: der Gletscherpfad reicht bis z = -330; im Osten bis 282 dicht (Schanzenberg, skisprung.js), dahinter grob
  const gg = (() => {
    const N = gAxis.length, pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = gAxis[i], z = gAxis[j]; pos[k * 3] = x; pos[k * 3 + 1] = heightAt(x, z); pos[k * 3 + 2] = z; uv[k * 2] = (x + 220) / 440; uv[k * 2 + 1] = 1 - (z + 220) / 440; }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  })();
  // Höhe der gezeichneten Bodenfläche (Dreiecke des Gitters) – Auflagen wie das Streckenband sitzen darauf, sonst ragen die Dreiecke durch
  const meshH = (x, z) => {
    for (const p of _pads) if (x >= p.box[0] && x <= p.box[1] && z >= p.box[2] && z <= p.box[3]) return heightAt(x, z);   // dort liegt ein feines Bodenstück (Kota)
    for (const b of _fine) if (x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]) return heightAt(x, z);   // ebenso in den Einschnitten der Rennstrecke
    const f = (v) => { let i = 0, n = gAxis.length - 2; while (i < n && gAxis[i + 1] <= v) i++; return [i, Math.max(0, Math.min(1, (v - gAxis[i]) / (gAxis[i + 1] - gAxis[i])))]; };
    const [i, fx] = f(x), [j, fz] = f(z), h = (a, b) => heightAt(gAxis[a], gAxis[b]), ha = h(i, j), hb = h(i + 1, j), hc = h(i, j + 1), hd = h(i + 1, j + 1);
    return fx + fz <= 1 ? ha + (hb - ha) * fx + (hc - ha) * fz : hd + (hc - hd) * (1 - fx) + (hb - hd) * (1 - fz);
  };
  meshH.axis = gAxis;
  const groundMaterial = offset => terrain(drifts(sparkle(lambert(0xdce6fa, { map: snowTex, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset }))));
  const ground = new THREE.Mesh(gg, groundMaterial(3)); scene.add(ground);   // Boden etwas nach hinten schieben: Wege, Eis und Spuren darüber flackern nicht mehr
  winter?.snow(ground.material);

  // Berge am Horizont (zwei Reihen, Silhouetten im Dunst)
  const berge = [], mtn = [], wegS = planSchanzenweg().way.pts, imWeg = (x, z, rad) => wegS.some((p) => Math.hypot(p.x - x, p.z - z) < rad * 1.35 + 5);   // der Laternenweg zur Schanze führt zwischen den Bergen hindurch, nicht durch ihren Fuß
  // Die Berge sind reine Kulisse ohne Bezug zum Boden: Sie stehen weder im Skihang noch im Gletschermassiv, im Schanzenberg, auf hohem Gelände oder an begehbaren Gebieten (WELT samt Rennstrecke),
  // sonst ragen sie dort als helle Kegel aus dem Schnee. Geprüft wird ihre ganze Grundfläche
  const G0 = PLAETZE.gletscher.massiv, inWelt = (x, z) => WELT.gebiete.some((P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < P[j][0] + (z - P[j][1]) / (P[i][1] - P[j][1]) * (P[i][0] - P[j][0])) c = !c; return c; });
  const verbaut = (x, z) => skiMask(x, z) > 0 || inWelt(x, z) || heightAt(x, z) > 15 || (x > G0.x0 - 12 && x < G0.x1 + 26 && z < G0.zN + 12 && z > G0.zS - 80) || nearJump(x, z, 10);   // zuletzt der Schanzenberg samt Zugang
  const RUND = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]), stoert = (x, z, rad) => verbaut(x, z) || imWeg(x, z, rad) || [0.4, 0.8, 1.2].some((f) => RUND.some(([u, v]) => verbaut(x + u * rad * f, z + v * rad * f)));
  [[215, 0x222b5a, 0x56659f, 18, 0], [280, 0x35427c, 0x7384ba, 14, 0.2]].forEach(([R, col, cap, cnt, off]) => {
    for (let i = 0; i < cnt; i++) {
      const a = off + (i / cnt) * Math.PI * 2 + (rng() - 0.5) * 0.15, hgt = 30 + rng() * 40, rad = 28 + rng() * 26;
      const seed = rng(), rot = rng() * 6;
      let rr = R; while (rr < 480 && stoert(Math.cos(a) * rr, Math.sin(a) * rr, rad)) rr += 12;   // weiter hinaus, notfalls hinter das Gelände
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr; berge.push({ x, z, rad, hgt, r0: R, rr });   // das Licht kommt vom Mond: in das gedrehte Netz zurückrechnen
      mtn.push(mountainGeometry(rad, hgt, seed, { rock: col, snow: cap, haze: HORIZON, light: MOON_DIR.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -rot) }).rotateY(rot).translate(x, -4, z));
    }
  });
  { let s = 977; const r2 = () => ((s = (s * 16807) % 2147483647) / 2147483647);   // Vorberge: eigener Zufall, die Zufallsfolge der Welt bleibt gleich
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + (r2() - 0.5) * 0.2, hgt = 11 + r2() * 13, rad = 22 + r2() * 16; let rr = 180; while (rr < 260 && stoert(Math.cos(a) * rr, Math.sin(a) * rr, rad)) rr += 8;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (stoert(x, z, rad)) continue; berge.push({ x, z, rad, hgt, r0: 180, rr });
      mtn.push(mountainGeometry(rad, hgt, r2(), { rock: 0x1b2450, snow: 0x3d4a80, haze: HORIZON, light: MOON_DIR }).translate(x, -4, z));
    } }
  const peaks = new THREE.Mesh(mergeGeometries(mtn), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  peaks.userData.noAO = true; scene.add(peaks);
  const GL = 700, glPos = new Float32Array(GL * 3);
  for (let i = 0; i < GL; i++) { const a = rng() * 6.283, r = Math.sqrt(rng()) * 40; glPos[i * 3] = Math.cos(a) * r; glPos[i * 3 + 1] = 0.04; glPos[i * 3 + 2] = Math.sin(a) * r; }
  const glGeo = new THREE.BufferGeometry(); glGeo.setAttribute('position', new THREE.BufferAttribute(glPos, 3));
  const glitter = new THREE.Points(glGeo, new THREE.PointsMaterial({ color: hot(0xdfe9ff, 2.2), size: 0.1, transparent: true, opacity: 0.9, map: flakeTex(), depthWrite: false }));
  scene.add(glitter);
  const mist = createMist(scene, heightAt);

  // Weihnachtsbaum in der Mitte: groß, sechs gewellte Etagen mit Schnee auf den Zweigen, Girlanden, bunte Lichter, Kugeln, Baumrock, Geschenke
  const xmas = new THREE.Group(), festiveGifts = [];
  const TIERS = [[3.15, 2.5, 2.0], [2.75, 2.4, 3.15], [2.35, 2.3, 4.25], [1.95, 2.1, 5.3], [1.5, 1.9, 6.25], [1.05, 1.7, 7.05]];   // [Radius, Höhe, Mitte-y]
  const tierR = (ti, y) => { const [r, hh, ty] = TIERS[ti], v = (y - (ty - hh / 2)) / hh; return r * Math.pow(Math.max(0, 1 - v), 1.25); };   // Radius der Etage in Höhe y
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.72, 1.7, 10), lambert(0x6a4326)); trunk.position.y = 0.85; xmas.add(trunk);
  const classic = new THREE.Group();
  xmas.add(classic);
  const gDark = new THREE.Color(0x0e4a36), gLight = new THREE.Color(0x35a066), gWhite = new THREE.Color(0xf2f7ff), cTmp = new THREE.Color();
  TIERS.forEach(([r, hh, y], ti) => {
    const pts = [[0, hh / 2], [r * 0.2, hh * 0.22], [r * 0.5, -hh * 0.12], [r * 0.82, -hh * 0.38], [r, -hh / 2 + 0.06], [r * 0.93, -hh / 2], [r * 0.6, -hh / 2 + 0.16], [0, -hh / 2 + 0.3]].reverse().map(([x, yy]) => new THREE.Vector2(x, yy));
    const tg = new THREE.LatheGeometry(pts, 72), tp = tg.attributes.position, L = 13 + (ti % 2);
    for (let i = 0; i < tp.count; i++) {
      const px = tp.getX(i), pz = tp.getZ(i), rr = Math.hypot(px, pz); if (rr < 0.01) continue;
      const ang = Math.atan2(pz, px), f = rr / r, lobe = Math.cos(ang * L + ti * 1.7), k = 1 + 0.1 * lobe * f, dy = -0.16 * Math.max(0, lobe) * f * f;   // Zweigspitzen hängen durch
      tp.setXYZ(i, px * k, tp.getY(i) + dy, pz * k);
    }
    tg.computeVertexNormals();
    const nr = tg.attributes.normal, colArr = new Float32Array(tp.count * 3);
    for (let i = 0; i < tp.count; i++) {
      const f = Math.min(1, Math.hypot(tp.getX(i), tp.getZ(i)) / r), ang = Math.atan2(tp.getZ(i), tp.getX(i)), lobe = 0.5 + 0.5 * Math.cos(ang * L + ti * 1.7), up = Math.max(0, nr.getY(i));
      cTmp.copy(gDark).lerp(gLight, Math.min(1, f * 1.15 + rng() * 0.1));
      cTmp.lerp(gWhite, Math.min(0.92, smooth(0.5, 1, f) * (0.25 + 0.75 * lobe) * 0.42 + up * up * smooth(0.25, 1, f) * 0.38));   // Schnee auf Zweigspitzen und Oberseiten
      colArr[i * 3] = cTmp.r; colArr[i * 3 + 1] = cTmp.g; colArr[i * 3 + 2] = cTmp.b;
    }
    tg.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    const c = new THREE.Mesh(tg, lambert(0xffffff, { vertexColors: true, emissive: 0x07190f })); winter?.foliageSnow(c.material); c.position.y = y; c.scale.set(0.82, 0.96, 0.82); classic.add(c);   // Kern, die Silhouette machen die Zweige
  });
  { // Zweige je Etage in vier Reihen, unten lang und flach, oben kurz; Zufall aus dem Index (die Zufallsfolge der Welt bleibt gleich)
    const list = []; let k = 0;
    const r2 = () => { const j = Math.sin(++k * 12.9898) * 43758.5453; return j - Math.floor(j); };
    TIERS.forEach(([r, hh, y], ti) => (ti === 5 ? [0.03, 0.2, 0.4, 0.6, 0.75] : [0.03, 0.2, 0.4, 0.6]).forEach((v, row) => {
      const rad = tierR(ti, y - hh / 2 + v * hh), n = Math.max(7, Math.round(rad * 2 * Math.PI / 0.4));
      for (let i = 0; i < n; i++) {
        const a = (i + (row % 2) * 0.5 + (r2() - 0.5) * 0.5) / n * Math.PI * 2, out = rad + 0.04 + r2() * 0.14, len = Math.min(out, 0.55 + r * 0.22) * (0.85 + r2() * 0.3), h = y - hh / 2 + v * hh + (r2() - 0.5) * 0.12;
        list.push({ a, len, x: Math.cos(a) * (out - len), z: Math.sin(a) * (out - len), y: h + len * 0.36, tilt: -0.14 - r2() * 0.22 - v * 0.3, roll: (r2() - 0.5) * 0.45, shade: 0.8 + r2() * 0.35 });
      }
    }));
    const needles = frondMaterial().clone(); winter?.foliageSnow(needles); needles.emissive.set(0x07190f);   // von unten sähe man sonst nur schwarze Flächen
    const inst = new THREE.InstancedMesh(firFrond(), needles, list.length), o = new THREE.Object3D(), col = new THREE.Color();
    o.rotation.order = 'YZX';
    list.forEach((f, i) => { o.position.set(f.x, f.y, f.z); o.rotation.set(f.roll, -f.a, f.tilt); o.scale.set(f.len, f.len, f.len * 1.05); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); inst.setColorAt(i, col.setScalar(f.shade)); });
    classic.add(inst);
  }
  { const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 24), POWDER); cap.position.y = 7.6; classic.add(cap); }
  const star = new THREE.Mesh(facetStar(0.9, 0.38, 0.24), new THREE.MeshBasicMaterial({ color: hot(0xffd84a, 1.25), vertexColors: true })); star.position.y = 8.35; xmas.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd84a, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending })); starGlow.scale.set(3.0, 3.0, 1); starGlow.position.y = 8.35; xmas.add(starGlow);

  // Girlanden: pro Etage ein durchhängendes Goldband mit bunten Lichtern darauf
  const treeBulbs = [], bulbData = [], garlandMat = lambert(0xc79a3a, { emissive: 0x3a2806 }), treeCord = lambert(0x10241a);
  TIERS.forEach(([r, hh, ty], ti) => {
    const SW = 6 + ti % 2, base = ty - hh / 2 + hh * 0.2, pts = [], bulbs = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2, y = base + 0.1 - 0.3 * Math.abs(Math.sin((a * SW) / 2)), rad = tierR(ti, y) + 0.13;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true); classic.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.014, 4, true), treeCord));
    { const tw = []; for (let i = 0; i <= 360; i++) { const u = (i % 360) / 360, q = curve.getPointAt(u), w = u * Math.PI * 2 * 46, n = Math.hypot(q.x, q.z) || 1, o = Math.cos(w) * 0.035; tw.push(new THREE.Vector3(q.x + (q.x / n) * o, q.y + Math.sin(w) * 0.035, q.z + (q.z / n) * o)); }   // feines Goldband, um die Schnur gewickelt
      classic.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tw, true), 720, 0.011, 3, true), garlandMat)); }
    const nb = Math.round(r * 15);
    for (let i = 0; i < nb; i++) { const p = curve.getPointAt(i / nb); p.y -= 0.05; bulbData.push({ p, c: hot(BULB_COLORS[(i + ti) % 5], 1.25) }); }
  });
  treeBulbs.push(...instSet(classic, bulbGeometry(0.066), bulbData, new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true })));
  // Kugeln am unteren Rand jeder Etage (ein Instanz-Mesh) + goldene Kappen
  const orns = [], ornCols = [0xe5484d, 0xffc83d, 0x4a8bff, 0xf1e4c6, 0xd96bff, 0x3fbf7f], ornData = [], capData = [];
  TIERS.forEach(([r, hh, ty], ti) => {
    const n = Math.round(r * 4.2);
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.6) / n) * Math.PI * 2, big = rng() < 0.25, rad = big ? 0.2 : 0.14, rr = r * (0.91 + rng() * 0.08);
      const p = new THREE.Vector3(Math.cos(a) * rr, ty - hh / 2 - 0.08 - rad, Math.sin(a) * rr);
      ornData.push({ p, s: rad / 0.17, c: hot(pick(ornCols), 0.95) }); capData.push({ p: p.clone().setY(p.y + rad + 0.02) });
    }
  });
  // glänzend und geschattet (Phong) statt flach (Basic): so wirken die Kugeln rund, mit Lichtreflex; mehr Segmente gegen kantige Silhouetten
  orns.push(...instSet(classic, new THREE.SphereGeometry(0.17, 20, 14), ornData, new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 110, specular: 0xbfc8e0 })));
  instSet(classic, new THREE.CylinderGeometry(0.035, 0.035, 0.07, 6), capData, lambert(0xd9b24a));
  const festive = winter && festtanne(TIERS, instSet, new URLSearchParams(location.search).has('low'));
  if (festive) {
    xmas.add(festive.group);
    winter.swap(classic, festive.group);
    orns.push(...festive.orns);
  }
  // Baumrock + Schneehügel am Fuß
  { const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.15, 0.14, 48), lambert(0xb02a30)); skirt.position.y = 0.2; xmas.add(skirt); winter?.swap(skirt, null);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.13, 8, 64), lambert(0xf6f3ea)); trim.rotation.x = Math.PI / 2; trim.position.y = 0.22; xmas.add(trim); winter?.swap(trim, null);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), POWDER); mound.scale.set(3.9, 0.34, 3.9); mound.position.y = 0.03; xmas.add(mound); winter?.swap(mound, null); }
  const treeLight = new THREE.PointLight(0xffc27a, 55, 30, 2); treeLight.position.set(0, 4.5, 0); xmas.add(treeLight);
  xmas.scale.setScalar(1.22);
  scene.add(xmas);
  // Geschenke unter dem Baum
  const giftClusters = [.22,.47,.69,2.29,2.55,2.79,4.37,4.61,4.84];
  const GIFTCOLS = [0xe5484d, 0x4a8bff, 0xffc83d, 0x3fbf7f, 0xd96bff, 0xff8a3d];
  [[0.2, 3.2, 0, 1], [0.9, 3.9, 1, 0.8], [1.6, 3.4, 2, 1.1], [2.3, 4.0, 3, 0.75], [3.0, 3.3, 4, 0.95], [3.8, 3.9, 5, 0.85], [4.5, 3.3, 0, 0.8], [5.2, 4.0, 1, 1.05], [5.8, 3.5, 2, 0.7]].forEach(([a, rd, ci, s], i) => {
    const c = GIFTCOLS[ci], g = new THREE.Group(); g.position.set(Math.cos(a) * rd, 0.12, Math.sin(a) * rd); g.rotation.y = i * 1.3;
    const bh = (0.5 + (i % 3) * 0.08) * s, bw = 0.65 * s, ribbon = lambert(i % 2 ? 0xffd25a : 0xf4f1e8), dark = new THREE.Color(c).multiplyScalar(0.85);
    g.add(box(bw, bh, bw, lambert(c, { map: paperTex(i) }), 0, bh / 2, 0)); g.add(box(bw * 1.06, 0.12 * s, bw * 1.06, lambert(dark.getHex()), 0, bh - 0.06 * s, 0));
    g.add(box(0.12 * s, bh + 0.01, bw * 1.08, ribbon, 0, bh / 2, 0)); g.add(box(bw * 1.08, bh + 0.01, 0.12 * s, ribbon, 0, bh / 2, 0));
    for (const k of [-1, 1]) { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.1 * s, 0.03 * s, 8, 16), ribbon); bow.position.set(k * 0.1 * s, bh + 0.08 * s, 0); bow.rotation.z = k * 0.9; g.add(bow); }
    g.add(box(0.08 * s, 0.08 * s, 0.08 * s, ribbon, 0, bh + 0.04 * s, 0));
    if (festive) {
      const wrapped = new THREE.Group();
      for (const part of g.children) {
        const copy = part.clone();
        if (part.geometry.type === 'BoxGeometry') {
          const { width, height, depth } = part.geometry.parameters;
          copy.geometry = new RoundedBoxGeometry(width, height, depth, 1, .045*s);
        } else if (part.geometry.type === 'TorusGeometry') copy.scale.set(1.3,1.08,1.35);
        wrapped.add(copy);
      }
      mergeStatic(wrapped);
      festive.group.add(wrapped);
      festiveGifts.push(wrapped);
      const angle = giftClusters[i], distance = i%3 === 1 ? 3.48 : 3.18;
      wrapped.position.set(distance*Math.cos(angle),0,distance*Math.sin(angle));
      wrapped.rotation.y = g.rotation.y;
      winter.swap(g, null);
    }
    mergeStatic(g); scene.add(g);
  });
  // Laternen im Rund: neben dem inneren Ringweg, nicht mitten auf dem Pflaster
  const lamps = [], lampSpots = [];
  for (let i = 0; i < 6; i++) {
    const ring = (i / 6) * Math.PI * 2 + 0.26, a = i === 5 ? -0.23 : i === 2 ? 2.6 : ring, x = Math.cos(a) * 10.6, z = Math.sin(a) * 10.6;   // zwei sind versetzt: neben das Café (Gasse zur Krippe frei) und neben den Spielzeugstand am Markt
    const L = buildLamp(); L.position.set(x, 0, z); L.rotation.y = -a + Math.PI; scene.add(L); lamps.push(L); lampSpots.push({ x, z, ring: { x: Math.cos(ring) * 10.6, z: Math.sin(ring) * 10.6 } });   // Arm zeigt zum Platz
  }

  // Häuser
  const houses = {};
  for (let n = 1; n <= 24; n++) { const h = buildHouse(n); h.position.copy(doorPosition(n)); h.lookAt(0, 0, 0); scene.add(h); houses[n] = h; }
  const chain = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 24 * 13);   // Lichterketten aller Häuser: ein Zeichenaufruf statt 24, je Lämpchen eine Farbe
  for (let n = 1; n <= 24; n++) { const u = houses[n].userData; houses[n].updateMatrixWorld(true); u.bulbs.forEach((b, i) => { b.i = (n - 1) * 13 + i; chain.setMatrixAt(b.i, b.at.premultiply(u.inner.matrixWorld)); chain.setColorAt(b.i, BULB_OFF); }); }
  scene.add(chain);
  winter?.swap(chain, null);
  const houseObstacles = Object.values(houses).map((h) => h.position);

  // Schneewehen (snowDrift): Mesh, Tiefe und warmer Schein. driftGlow rechnet den Schein neu, wenn ein Haus sein Licht ändert oder neue Lichtflächen (userData.onDrift) dazukommen
  const driftGeos = [], driftLights = []; let driftMat = null, glowQueued = false;
  const addDrifts = (parts) => {
    driftMat ||= driftMaterial(powder(lambert(0xffffff, { vertexColors: true, transparent: true, depthWrite: false })), hot(0xffb55a, 1));
    const drifts = new THREE.Mesh(mergeGeometries(parts), driftMat); drifts.renderOrder = -1; scene.add(drifts);   // nach Hausschatten (-2) und Lichtschein (-1.5), beides steckt in der Wehe selbst; Flecken (0 bis 5) legen sich darüber wie auf den Boden
    const depth = new THREE.Mesh(drifts.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })); depth.renderOrder = 6; scene.add(depth);   // Tiefe erst danach: früher schnitte sie den Lichtschein ab, ohne sie zeichnet die Umgebungsverschattung den verdeckten Wandfuß als gerade Kante hindurch
    winter?.swap(drifts,null); winter?.swap(depth,null);
    for (const g of parts) g.dispose(); driftGeos.push(drifts.geometry); driftGlow();
  };
  const fallGlow = (r) => (r > 1 ? 0 : r > 0.25 ? (1 - r) / 0.75 * 0.667 : 1 - r * 1.332), fallSpill = (r) => Math.max(0, 1 - r);   // Verläufe wie glowTex und lightSpill
  function driftGlow() {
    if (glowQueued) return; glowQueued = true; queueMicrotask(() => { glowQueued = false; const v = new THREE.Vector3();
      const lights = [...Object.values(houses).map((h) => [h.userData.groundGlow, h.userData.groundGlow.visible ? h.userData.groundGlow.material.opacity : 0]), ...lamps.map((L) => [L.userData.flicker.pool, 0.38 * 0.85]), ...driftLights.map((m) => [m, m.material.opacity * 0.85])];
      for (const geo of driftGeos) { const P = geo.attributes.position, A = geo.attributes.aGlow; A.array.fill(0);
        for (const [m, k] of lights) { if (!k) continue; m.updateWorldMatrix(true, false); const inv = m.matrixWorld.clone().invert(), { width, height } = m.geometry.parameters, spill = m.userData.onDrift === 'spill', e = m.matrixWorld.elements;
          for (let i = 0; i < P.count; i++) { if (Math.abs(P.getX(i) - e[12]) > 4 || Math.abs(P.getZ(i) - e[14]) > 4) continue; v.fromBufferAttribute(P, i).applyMatrix4(inv); A.array[i] += k * (spill ? (v.z < 0 ? 0 : fallSpill(Math.hypot(v.x / width * 2, v.z / height))) : fallGlow(Math.hypot(v.x / width, v.y / height) * 2)); } }
        A.needsUpdate = true; } });
  }
  // Schneewehen an den Hauswänden: durchgehend um die Ecken, weich auslaufend (alle zusammen ein Zeichenaufruf)
  for (let i = 0; i < 24 * 14 * 3; i++) rng();   // hält die Zufallsfolge der Welt unverändert (früher: einzelne Buckel)
  { const parts = Object.values(houses).map((h, i) => { h.updateMatrix(); h.userData.hasContact = true;   /* kein zweiter Fleck aus contact.js */ const x = h.userData.w / 2 + 0.02, z = h.userData.d / 2 + 0.02, b = Math.max(h.userData.w, h.userData.d) * 3; return snowDrift([[x, z - 0.05], [x, -z], [-x, -z], [-x, z - 0.05]], h.matrix, { seed: (i + 1) * 1.7, shade: [b, b] }); });   // beginnt und endet hinter den vorderen Eckbalken: um sie herum schnitt die Wehe sie schräg an
    addDrifts(parts); }

  // ---- Dorf-Charakter: Teich, Lagerfeuer, Marktstand, Dorfwege, Laternen, Felsen ----
  const keepClear = [];   // hier stehen keine Bäume
  const treeObs = [];     // Baum-Kollisionskreise (für den Spaziergang)
  const things = [];      // interaktive Dinge: { x, z, r, label, action }
  const extraBlockers = [];
  const trees = [];       // für das Wiegen im Wind
  const blockers = [];    // diese Kreise umgehen die Figuren
  // roadM > 0: Mindestabstand (m) zur Mitte der Ringwege (Weg-Halbbreite + Schwankung + Ausdehnung des Objekts); dann gewinnt bei gleicher Freiheit der Platz näher an der Mitte
  function findClearing(minR, maxR, avoid, roadM = 0) {
    let best = { clear: -1, score: -1e9 };
    for (let r = minR; r <= maxR; r += roadM ? 0.5 : 1) for (let a = 0; a < 6.283; a += 0.04) {
      if (roadM && ROADS.some((rr) => Math.abs(r - rr) < roadM)) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r; let c = Infinity;
      for (const hp of houseObstacles) c = Math.min(c, Math.hypot(hp.x - x, hp.z - z));
      for (const v of avoid) c = Math.min(c, Math.hypot(v.x - x, v.z - z) - v.r);
      const score = roadM ? Math.min(c, 9) - 0.08 * r : c;   // ab 9 m Freiraum zählt mehr Platz nicht mehr, nur noch die Nähe zur Dorfmitte
      if (score > best.score) best = { x, z, clear: c, score };
    }
    return best;
  }
  const ROADS = [8.6, 16.9, 27.0];
  const dorf = winter && planDorfwege(ROADS, ringOff);
  const oldSurface = m => { winter?.swap(m, null); return m; };
  const villageStrip = (ax, az, bx, bz, w, opts) => {
    dorf?.strip({ x: ax, z: az }, { x: bx, z: bz }, w / 2);
    return oldSurface(trodStrip(ax, az, bx, bz, w, opts));
  };
  ROADS.forEach(r => scene.add(oldSurface(trodRing(r, r < 10 ? 2.4 : 2.8))));
  if (dorf) Object.values(houses).forEach(h => dorf.house(h));
  const pathAvoid = [], pathSegs = [];   // pathSegs: Wegstrecken {ax, az, bx, bz, hw} (Hausweg, Verbindungsweg, Trampelpfad) für onPath
  for (let n = 1; n <= 24; n++) {   // Hausweg: Tür → nächste Straße weiter innen; läuft an der Tür aus und geht in die Straße über
    const p = houses[n].position, r = Math.hypot(p.x, p.z), ux = -p.x / r, uz = -p.z / r, road = Math.max(...ROADS.filter((x) => x < r - 2)), a = Math.atan2(p.z, p.x);
    const r0 = r - (houses[n].userData.fz || 1.4) - 0.35, r1 = road + ringOff(road, a) + 0.4;
    if (r0 - r1 < 0.8) continue;
    scene.add(oldSurface(trodStrip(ux * -r0, uz * -r0, ux * -r1, uz * -r1, 1.5 + (n % 3) * 0.12, { fadeStart: 1.6, fadeEnd: 1.4 })));
    pathSegs.push({ ax: ux * -r0, az: uz * -r0, bx: ux * -r1, bz: uz * -r1, hw: 0.75 + (n % 3) * 0.06 });
    for (let q = r1; q <= r0; q += 1.2) pathAvoid.push({ x: ux * -q, z: uz * -q, r: 1.7 });   // Freihalte-Kreise entlang des Hauswegs (für Briefkasten, Wegweiser)
  }
  { const g = PLAETZE.gletscher.way[0], gr = Math.hypot(g[0], g[1]), ux = g[0] / gr, uz = g[1] / gr, ra = Math.atan2(g[1], g[0]), r1 = ROADS[2] + ringOff(ROADS[2], ra) + 0.4;   // Trampelpfad vom Startschild des Gletscherpfads zur äußeren Dorfstraße
    scene.add(villageStrip(g[0], g[1], ux * r1, uz * r1, 1.8, { fadeStart: 1.5 }));
    pathSegs.push({ ax: g[0], az: g[1], bx: ux * r1, bz: uz * r1, hw: 0.9 });
    for (let q = r1; q <= gr; q += 1.2) pathAvoid.push({ x: ux * q, z: uz * q, r: 1.7 });
  }
  // Dorfplatz: Pflaster mit Schneeresten rund um den Baum
  { const plaza = new THREE.Mesh(new THREE.CircleGeometry(7.5, 80), bumped(new THREE.MeshLambertMaterial({ map: cobbleTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), cobbleTex(), 2.2));
    plaza.renderOrder = 3; plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.045; scene.add(oldSurface(plaza));
  }

  // Zugefrorener Teich mit Schilf: die ganze Fläche ist Schlittschuhbahn. Daneben liegt auf eigenem Eis mit Bande ringsum die Eisstockbahn.
  // Länglich: vorne ein Halbkreis um (x0, z0), nach hinten (radial weg vom Dorf) um PL gestreckt; dort wird der Hang flach gemacht (heightAt).
  // Erst wird der beste Platz gesucht (wie früher mit 9 m Radius: Ufer endet vor Häusern und Wegen), dann wird der Teich dort so groß wie möglich:
  // bis 11,5 m Radius, vorderes Ufer 2,6 m hinter dem Ringweg (der Teich rückt dafür nach hinten), Häuser 3,6 m vom Ufer, hinteres Ufer bei r ≤ 72 (dahinter Bahndamm und Bahnstrecke), mindestens 18 m Streckung.
  const pondFx = {}, PL0 = 22.5, iceU = { uMoon: { value: new THREE.Vector3(0, 1, 0) }, uLamp: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, -100, 0)) } };   // Mond und Laternen für die Spiegelung im Eis
  const pondSpot = (() => {
    let best = { score: -1e9 };
    for (let r = 14; r <= 46; r += 0.5) {
      const road = Math.min(...ROADS.map((q) => q < r ? r - q : q > r + PL0 ? q - r - PL0 : 0));
      for (let a = 0; a < 6.283; a += 0.03) {
        const ux = Math.cos(a), uz = Math.sin(a), x = ux * r, z = uz * r; let c = Infinity;
        for (const hp of houseObstacles) { const t = Math.max(0, Math.min(PL0, (hp.x - x) * ux + (hp.z - z) * uz)); c = Math.min(c, Math.hypot(hp.x - x - ux * t, hp.z - z - uz * t)); }
        const R = Math.min(9, c - 4.6, road - 2.9, 72 - r - PL0), score = R - 0.04 * r;   // bei gleicher Größe lieber näher am Dorf
        if (score > best.score) best = { x, z, ux, uz, R, score };
      }
    }
    return best;
  })();
  const stadiumOf = (x0, z0, ax, az, R, len) => ({ x: x0 + ax * len / 2, z: z0 + az * len / 2, r: R, half: R, len, L: R + len / 2, ax, az, x0, z0, x1: x0 + ax * len, z1: z0 + az * len });   // x, z = Mitte; r = halbe Breite; L = halbe Länge
  const pond = (() => {
    const { ux, uz } = pondSpot, r0 = Math.hypot(pondSpot.x, pondSpot.z), road = Math.max(0, ...ROADS.filter((q) => q < r0));
    for (let R = 11.5; R > pondSpot.R; R -= 0.25) {
      const r = Math.max(r0, road + 2.6 + R), len = Math.min(26, 72 - r - R); if (len < 18) continue;
      let c = Infinity; for (const hp of houseObstacles) { const t = Math.max(0, Math.min(len, (hp.x - ux * r) * ux + (hp.z - uz * r) * uz)); c = Math.min(c, Math.hypot(hp.x - ux * (r + t), hp.z - uz * (r + t))); }
      if (c - 3.6 >= R) return stadiumOf(ux * r, uz * r, ux, uz, R, len);
    }
    return stadiumOf(pondSpot.x, pondSpot.z, ux, uz, Math.max(3, pondSpot.R), PL0);   // kein Platz zum Wachsen: wie früher
  })();
  const pondR = pond.r, PL = pond.len, skateArea = pond;   // der ganze Teich ist Schlittschuhbahn
  _pond = pond;
  // Eisstockbahn: eigenes schmales Eis (Stadion mit Radius RR, um RL gestreckt) parallel zum Teich, seitlich daneben (GAP m von Ufer zu Ufer).
  const RR = 3, RL = 13.5, GAP = 5.5;
  const B = PLAETZE.eisstockbahn, rinkS = { ...stadiumOf(B.x0, B.z0, pond.ax, pond.az, RR, RL), side: B.side };
  _rinkS = rinkS;
  { const pa = gg.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, heightAt(pa.getX(i), pa.getZ(i))); pa.needsUpdate = true; gg.computeVertexNormals(); }   // Boden um den Teich eben
  const stadiumAt = (p, off, f) => {   // Punkt auf der Uferlinie eines Stadions (um off nach außen versetzt), f = 0..1 einmal herum (ab dem hinteren Halbkreis); n = Richtung nach außen
    const R = p.half + off, H = Math.PI * R, th = Math.atan2(p.az, p.ax), len = p.len; let s = f * (2 * H + 2 * len), cx, cz, a;
    if (s < H) { a = th - Math.PI / 2 + s / R; cx = p.x1; cz = p.z1; }
    else if ((s -= H) < len) { a = th + Math.PI / 2; cx = p.x1 - p.ax * s; cz = p.z1 - p.az * s; }
    else if ((s -= len) < H) { a = th + Math.PI / 2 + s / R; cx = p.x0; cz = p.z0; }
    else { s -= H; a = th - Math.PI / 2; cx = p.x0 + p.ax * s; cz = p.z0 + p.az * s; }
    return { x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R, nx: Math.cos(a), nz: Math.sin(a) };
  };
  const pondAt = (off, f) => stadiumAt(pond, off, f);
  const skateShore = (off, u) => { const R = pondR + off, h = Math.PI * R / (2 * Math.PI * R + 2 * PL); return stadiumAt(pond, off, h + u * (1 - h)); };   // Teichufer ohne den hinteren Halbkreis (Rand zum Hang), u = 0..1
  const pondDisks = (m) => { const out = []; for (const p of [pond, rinkS]) { const n = Math.ceil(p.len / 1.5); for (let i = 0; i <= n; i++) out.push({ x: p.x0 + p.ax * p.len * i / n, z: p.z0 + p.az * p.len * i / n, r: p.r + m }); } return out; };   // Kreise entlang der Achsen von Teich und Eisstockbahn (für Abstandsregeln), höchstens 1,5 m auseinander
  const pondUV = (x, z) => { const s = skateArea, dx = x - s.x, dz = z - s.z; return [((dx * s.ax + dz * s.az) / s.L + 1) / 2, ((dz * s.ax - dx * s.az) / s.half + 1) / 2]; };   // Spuren-Leinwand der Schlittschuhbahn: u längs, v quer
  const benchA = Math.atan2(-pond.az, -pond.ax);   // Bank mit Schlittschuhen: am vorderen Ufer zur Dorfmitte hin
  const skateBench = { x: pond.x0 + Math.cos(benchA) * (pondR + 1.7), z: pond.z0 + Math.sin(benchA) * (pondR + 1.7), a: benchA };
  // Eisstockbahn auf eigenem Eis: Bahn längs der Achse, t = Abstand entlang der Achse ab dem vorderen Halbkreis (rinkS.x0), q quer (Richtung (-az, ax)).
  // Abwurflinie 2,6 m hinter dem vorderen Ufer (dort ist die Lücke in der Bande), Gestell mit Herrn Eisbein auf der Teichseite
  const curling = (() => {
    const R = rinkS, at = (t, q) => ({ x: R.x0 + R.ax * t - R.az * q, z: R.z0 + R.az * t + R.ax * q });
    const W = 1.75, tS = 2.6 - RR, tE = RL + Math.sqrt(RR * RR - W * W) - 0.5, tH = tS + 12.5;   // Abwurflinie, Bahnende, Daube
    const side = -R.side;   // Seite zum Teich hin
    return { at, W, tS, tE, tH, side, ax: R.ax, az: R.az, board: 0.2, rings: [0.45, 1.0, 1.6], gap: 0.95,   // gap: halbe Breite des Durchgangs vorne in der Bande
      start: at(tS, 0), house: at(tH, 0), end: at(tE, 0), throw: at(tS - 0.7, 0), stand: at(tS + 1.2, side * (RR + 1.7)), stadium: R };
  })();
  _rink = curling;
  {
    const S = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
    const base = mk(), bg = base.getContext('2d'), scratches=mk(), marks=scratches.getContext('2d');
    { const im = bg.createImageData(S, S), c0 = [0xd9, 0xee, 0xfb], c1 = [0x86, 0xc3, 0xe6], c2 = [0xa9, 0xdc, 0xf5];   // Farbverlauf nach dem Abstand zum Ufer: hell am Rand, dunkler, zur Mitte wieder heller
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const a = ((x + 0.5) / S * 2 - 1) * pond.L, b = ((y + 0.5) / S * 2 - 1) * pond.half, d = Math.max(0, pond.half - Math.hypot(Math.max(0, Math.abs(a) - pond.len / 2), b));
        const k = Math.min(1, d / 2.7), k2 = Math.min(1, Math.max(0, (d - 2.7) / 6.3)), i = (y * S + x) * 4;
        for (let c = 0; c < 3; c++) im.data[i + c] = c0[c] + (c1[c] - c0[c]) * k + (c2[c] - c1[c]) * k2;
        im.data[i + 3] = 255;
      }
      bg.putImageData(im, 0, 0); }
    bg.strokeStyle = 'rgba(255,255,255,.2)'; bg.lineCap = 'round';
    for (let i = 0; i < 16; i++) { let x = S / 2 + (rng() - 0.5) * 300, y = S / 2 + (rng() - 0.5) * 150, a = rng() * 6.283; bg.lineWidth = 0.5 + rng() * 0.7; bg.beginPath(); bg.moveTo(x, y); for (let k = 0; k < 9; k++) { a += (rng() - 0.5) * 0.9; x += Math.cos(a) * 18; y += Math.sin(a) * 24; bg.lineTo(x, y); } bg.stroke(); }
    for (let i = 0; i < 60; i++) { bg.fillStyle = 'rgba(255,255,255,' + (0.08 + rng() * 0.12) + ')'; bg.beginPath(); bg.arc(rng() * S, rng() * S, 4 + rng() * 22, 0, 7); bg.fill(); }
    { let es = 977; const er = () => { es = (es * 16807) % 2147483647; return es / 2147483647; };   // eigener Zufall: verändert den Zufallsstrom der Welt nicht
      const soft = (x, y, r, rgb, a) => { const gr = bg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); bg.fillStyle = gr; bg.fillRect(x - r, y - r, r * 2, r * 2); };
      for (let i = 0; i < 70; i++) soft(er() * S, er() * S, 14 + er() * 46, er() < 0.6 ? '40,90,150' : '215,240,255', 0.16 + er() * 0.14);   // dunkle und helle Zonen: man sieht „ins“ Eis
      for (let i = 0; i < 420; i++) { const x = er() * S, y = er() * S, r = 8 + er() * 60, a = er() * 6.283; marks.strokeStyle = `rgba(245,252,255,${0.08 + er() * 0.2})`; marks.lineWidth = 0.5 + er() * 0.7; marks.beginPath(); marks.arc(x, y, r, a, a + 0.25 + er() * 1.1); marks.stroke(); }   // alte Kufenspuren
      for (let i = 0; i < 46; i++) { const x = er() * S, y = er() * S, r = 18 + er() * 70, a = er() * 6.283, sw = 0.7 + er() * 1.6; marks.strokeStyle = `rgba(235,250,255,${0.26 + er() * 0.22})`; marks.lineWidth = 0.8; for (const d of [0, 5]) { marks.beginPath(); marks.arc(x, y, r + d, a, a + sw); marks.stroke(); } }   // Paare: linke und rechte Kufe
      for (let i = 0; i < 7; i++) { let x = er() * S, y = er() * S, a = er() * 6.283; bg.strokeStyle = 'rgba(255,255,255,.3)'; bg.lineWidth = 0.6; bg.beginPath(); bg.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (er() - 0.5) * 1.6; x += Math.cos(a) * 7; y += Math.sin(a) * 9; bg.lineTo(x, y); if (er() < 0.2) { bg.lineTo(x + (er() - 0.5) * 22, y + (er() - 0.5) * 26); bg.moveTo(x, y); } } bg.stroke(); }   // Risse
      for (let i = 0; i < 260; i++) { const u = er() * 6.283; soft(S / 2 + Math.cos(u) * S * (0.47 + er() * 0.05), S / 2 + Math.sin(u) * S * (0.45 + er() * 0.07), 5 + er() * 20, '245,249,255', 0.5); } }   // hereingewehter Schnee am Ufer
    const trail = mk(), tctx = trail.getContext('2d'), disp = mk(), dctx = disp.getContext('2d');
    const tex = new THREE.CanvasTexture(disp); tex.colorSpace = THREE.SRGBColorSpace; dctx.drawImage(base, 0, 0);
    const original=mk(), ctx=original.getContext('2d');
    ctx.drawImage(base,0,0); ctx.drawImage(scratches,0,0);
    dctx.drawImage(original,0,0);
    winter?.onStyle(modern=>{
      pondFx.clean=modern;
      pondFx.last.length=0;
      skate.trail=null;
      tctx.clearRect(0,0,S,S);
      dctx.drawImage(modern ? base : original,0,0);
      tex.needsUpdate=true;
    });
    Object.assign(pondFx, { S, base:original, trail, tctx, disp, dctx, tex, acc: 0, last: [] });
    const NP = 192, iceG = (() => {   // Eis des Teichs (= Schlittschuhbahn) als Fächer um seine Mitte, UVs passend zur Spuren-Leinwand
      const pos = [0, 0, 0], nrm = [0, 1, 0], uv = [0.5, 0.5], idx = [];
      for (let i = 0; i < NP; i++) { const q = stadiumAt(skateArea, 0, i / NP), [u, v] = pondUV(q.x, q.z); pos.push(q.x - skateArea.x, 0, q.z - skateArea.z); nrm.push(0, 1, 0); uv.push(u, 1 - v); idx.push(0, 1 + (i + 1) % NP, 1 + i); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
    })();
    const iceMat = (map) => {
      const m = new THREE.MeshPhongMaterial({ map, color: 0xffffff, specular: 0xbfe6ff, shininess: 160, transparent: true, opacity: 0.97, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, iceU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIce;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvIce = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIce; uniform vec3 uMoon; uniform vec3 uLamp[8];').replace('#include <opaque_fragment>', `{
          vec3 V = normalize(vIce - cameraPosition), R = vec3(V.x, -V.y, V.z);
          R = normalize(R + vec3(sin(vIce.z * 2.3 + sin(vIce.x * 1.7)), 0.0, sin(vIce.x * 2.9 + sin(vIce.z * 1.3))) * 0.006);   // leicht welliges Eis
          float up = max(R.y, 0.0), F = 0.06 + 0.8 * pow(1.0 - up, 4.0), az = atan(R.x, R.z);
          vec3 sky = mix(vec3(0.075, 0.085, 0.2), vec3(0.008, 0.016, 0.07), sqrt(up));
          sky += vec3(0.03, 0.22, 0.15) * smoothstep(0.04, 0.16, up) * (1.0 - smoothstep(0.25, 0.6, up)) * pow(0.5 + 0.5 * sin(az * 9.0 + 2.0 * sin(az * 4.0)), 2.0);
          float ridge = 0.13 + 0.045 * sin(az * 7.0 + 1.3) + 0.03 * sin(az * 17.0) + 0.018 * abs(sin(az * 41.0));   // gespiegelte Gipfel
          float wood = 0.035 + 0.04 * abs(fract(az * 19.0 + sin(az * 5.0)) - 0.5) + 0.01 * sin(az * 3.0);              // gespiegelter Tannensaum
          vec3 land = mix(vec3(0.03, 0.045, 0.12), vec3(0.09, 0.13, 0.26), smoothstep(ridge - 0.05, ridge, up));
          sky = mix(sky, land, 0.7 * (1.0 - smoothstep(ridge - 0.02, ridge + 0.02, up)));
          sky = mix(vec3(0.006, 0.018, 0.028), sky, smoothstep(wood - 0.012, wood + 0.012, up));
          vec2 st = vec2(az * 60.0, up * 90.0), sc = floor(st);
          float sh = fract(sin(dot(sc, vec2(12.9898, 78.233))) * 43758.5453);
          sky += vec3(0.8, 0.85, 1.0) * step(0.975, sh) * step(ridge, up) * smoothstep(0.22, 0.0, length(fract(st) - 0.5)) * (1.0 - smoothstep(0.3, 0.9, max(fwidth(st.x), fwidth(st.y))));
          outgoingLight = mix(outgoingLight, sky, min(0.92, F * 1.35));
          outgoingLight += vec3(0.7, 0.8, 1.0) * (pow(max(dot(R, uMoon), 0.0), 900.0) * 1.6 + pow(max(dot(R, uMoon), 0.0), 40.0) * 0.12);
          for (int i = 0; i < 8; i++) { vec3 d = R - normalize(uLamp[i] - vIce); d.y *= 0.22; outgoingLight += vec3(1.0, 0.62, 0.25) * exp(-dot(d, d) * 2600.0) * 0.75; }
        }
        #include <opaque_fragment>`);
      };
      return m;
    };
    const ice = new THREE.Mesh(iceG, iceMat(tex)); ice.position.set(skateArea.x, 0.08, skateArea.z); scene.add(ice);
    if (winter) {
      pondFx.skaters = [];
      winter.ice(ice.material,pond,pondFx.skaters);
    }
    const rimG = (p, off, w) => {   // Uferstreifen mit weichen Rändern (wie softRing, aber entlang der Stadionform)
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= NP; i++) { const q = stadiumAt(p, off, (i % NP) / NP); pos.push(q.x - q.nx * w - p.x, 0, q.z - q.nz * w - p.z, q.x + q.nx * w - p.x, 0, q.z + q.nz * w - p.z); uv.push(0, i / NP, 1, i / NP); if (i < NP) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const rimM = powder(new THREE.MeshLambertMaterial({ map: shoreTex(), color: 0xe6eefc, transparent: true, depthWrite: false, side: THREE.DoubleSide }));   // Schnee wie ringsum, nimmt Schatten an, franst aus
    for (const [p, off, w] of [[pond, 0.35, 0.75], [rinkS, 0.3, 0.6]]) {
      const rim = new THREE.Mesh(rimG(p, off, w), rimM);
      rim.position.set(p.x, 0.05, p.z); rim.receiveShadow = true; scene.add(rim);
      winter?.swap(rim,null);
    }
    // Eisstockbahn: eigenes Eis mit fester Leinwand (keine Kufenspuren, also nie nachgemalt) mit Bahnlinien, Abwurflinie und Zielkreisen um die Daube
    // Vor der Freischaltung liegt nur blankes Eis (ohne Linien) da, siehe unlockHooks.curling
    { const C = curling, R = RR, T0 = -R, T1 = RL + R, CW = 1024, CH = 512, mx = CW / (T1 - T0), my = CH / (2 * R), px = (t) => (t - T0) * mx, py = (q) => (q + R) * my;
      let cs = 2412; const crnd = () => { cs = (cs * 16807) % 2147483647; return cs / 2147483647; };   // eigener Zufall: verändert den Zufallsstrom der Welt nicht
      const plain = document.createElement('canvas'); plain.width = CW; plain.height = CH; const g0 = plain.getContext('2d'), im = g0.createImageData(CW, CH), c0 = [0xd9, 0xee, 0xfb], c1 = [0x86, 0xc3, 0xe6], c2 = [0xa9, 0xdc, 0xf5];
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {   // Farbverlauf wie auf dem Teich: hell am Rand (an der Bande), dunkler zur Mitte
        const t = T0 + (x + 0.5) / mx, q = (y + 0.5) / my - R, d = Math.max(0, R - Math.hypot(t - Math.max(0, Math.min(RL, t)), q));
        const k = Math.min(1, d / 2.2), i = (y * CW + x) * 4;
        for (let c = 0; c < 3; c++) im.data[i + c] = c0[c] + (c1[c] - c0[c]) * k;
        im.data[i + 3] = 255;
      }
      g0.putImageData(im, 0, 0); g0.strokeStyle = 'rgba(255,255,255,.55)'; g0.lineCap = 'round';
      for (let i = 0; i < 14; i++) { let t = T0 + 2 + crnd() * (T1 - T0 - 4), q = (crnd() - 0.5) * 2 * (R - 0.8), a = crnd() * 6.283; g0.lineWidth = 1 + crnd() * 1.6; g0.beginPath(); g0.moveTo(px(t), py(q)); for (let k = 0; k < 9; k++) { a += (crnd() - 0.5) * 0.9; t += Math.cos(a) * 0.6; q += Math.sin(a) * 0.6; g0.lineTo(px(t), py(q)); } g0.stroke(); }
      for (let i = 0; i < 70; i++) { g0.fillStyle = 'rgba(255,255,255,' + (0.08 + crnd() * 0.12) + ')'; const r = 0.12 + crnd() * 0.5; g0.beginPath(); g0.ellipse(crnd() * CW, crnd() * CH, r * mx, r * my, 0, 0, 7); g0.fill(); }
      const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; const g = cv.getContext('2d'); g.drawImage(plain, 0, 0);
      const rect = (t0, t1, q0, q1, col) => { g.fillStyle = col; g.fillRect(px(t0), py(q0), px(t1) - px(t0), py(q1) - py(q0)); }, blue = 'rgba(40,85,170,.6)';
      rect(C.tS - 1.2, C.tE, -C.W, C.W, 'rgba(232,247,255,.45)');   // gepflegte, glatte Bahn
      for (const s of [-1, 1]) rect(C.tS - 1.2, C.tE, s * C.W - 0.05, s * C.W + 0.05, blue);   // Seitenlinien
      rect(C.tE - 0.04, C.tE + 0.04, -C.W, C.W, blue);   // Bahnende
      for (let t = C.tS + 0.8; t < C.tH - C.rings[2] - 0.4; t += 1) rect(t, t + 0.5, -0.025, 0.025, 'rgba(40,85,170,.35)');   // Mittellinie gestrichelt
      for (const [r, col] of [[C.rings[2], 'rgba(45,95,200,.62)'], [C.rings[1], 'rgba(255,255,255,.9)'], [C.rings[0], 'rgba(205,40,50,.72)'], [0.13, 'rgba(255,255,255,.95)']]) { g.fillStyle = col; g.beginPath(); g.ellipse(px(C.tH), py(0), r * mx, r * my, 0, 0, 7); g.fill(); }   // Zielkreise um die Daube
      rect(C.tH - 0.02, C.tH + 0.02, -C.rings[2], C.rings[2], 'rgba(30,50,100,.45)'); rect(C.tH - C.rings[2], C.tH + C.rings[2], -0.02, 0.02, 'rgba(30,50,100,.45)');
      rect(C.tS - 0.06, C.tS + 0.06, -C.W, C.W, 'rgba(200,35,45,.85)');   // Abwurflinie (rot)
      const mkTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
      C.texLane = mkTex(cv); C.texPlain = mkTex(plain);
      // Fläche: das ganze Stadion der Eisstockbahn, in Bahnkoordinaten (t, q) aufgebaut
      const pts = [], N = 32; for (let i = 0; i <= N; i++) { const f = -Math.PI / 2 + Math.PI * i / N; pts.push(new THREE.Vector2(RL + R * Math.cos(f), R * Math.sin(f))); }
      for (let i = 0; i <= N; i++) { const f = Math.PI / 2 + Math.PI * i / N; pts.push(new THREE.Vector2(R * Math.cos(f), R * Math.sin(f))); }
      const sg = new THREE.ShapeGeometry(new THREE.Shape(pts)), sp = sg.attributes.position, pos = [], nrm = [], uv = [], ix = [...sg.index.array];
      for (let i = 0; i < sp.count; i++) { const t = sp.getX(i), q = sp.getY(i), w = C.at(t, q); pos.push(w.x - rinkS.x, 0, w.z - rinkS.z); nrm.push(0, 1, 0); uv.push((t - T0) / (T1 - T0), 1 - (q + R) / (2 * R)); }
      { const P = (k) => new THREE.Vector3(pos[ix[k] * 3], 0, pos[ix[k] * 3 + 2]), a = P(0), n = P(1).sub(a).cross(P(2).sub(a)); if (n.y < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; }   // Dreiecke nach oben drehen
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(ix); sg.dispose();
      const rinkIce = new THREE.Mesh(rg, iceMat(C.texLane)); rinkIce.position.set(rinkS.x, 0.08, rinkS.z); scene.add(rinkIce); C.ice = rinkIce.material;
      // Niedrige Holzbande mit Schnee obendrauf rund um die Bahn, Pfosten außen; vorne (hinter der Abwurflinie) ein Durchgang mit Schneehaufen an beiden Seiten,
      // außen entlang der Bande der weggeschobene Schnee, am Durchgang lehnt ein Schneeschieber
      const grainT = plankTex().clone(); grainT.center.set(0.5, 0.5); grainT.rotation = Math.PI / 2; grainT.repeat.set(1, 0.34);   // gedreht: zwei liegende Bretter je Feld
      const bd = new THREE.Group(), rb = R + 0.06, woodA = lambert(0xa06a34, { map: grainT }), woodB = lambert(0x8c5a2a, { map: grainT }), postM = lambert(0x5e3b1c), snowB = softSnow(lambert(0xf6f9ff));
      const H = Math.PI * rb, PER = 2 * H + 2 * RL, sGap = H + RL + H / 2, NB = Math.round(PER / 0.75), segL = PER / NB + 0.03;   // Umfang ab dem hinteren Halbkreis (wie stadiumAt), Mitte des Durchgangs vorne
      const piles=new THREE.Group(); scene.add(piles); winter?.swap(piles,null);
      const inGap = (s, m) => Math.abs(s - sGap) < C.gap + m;
      const place = (o, s, off) => { const p = stadiumAt(rinkS, off, s / PER); o.position.set(p.x, 0, p.z); o.lookAt(p.x - p.nx, 0, p.z - p.nz); bd.add(o); return p; };
      for (let i = 0; i < NB; i++) { const s = (i + 0.5) * PER / NB; if (inGap(s, 0.3)) continue;
        const pl = new THREE.Group(); place(pl, s, 0.06);
        pl.add(box(segL, 0.3, 0.07, i % 2 ? woodA : woodB, 0, 0.23, 0)); pl.add(box(segL + 0.02, 0.06, 0.13, snowB, 0, 0.405, 0)); pl.add(box(segL * (0.4 + 0.5 * crnd()), 0.04, 0.1, snowB, (crnd() - 0.5) * 0.3, 0.45, 0));   // Brett, Schnee darauf
        if (i % 3 === 0) { const po = new THREE.Group(); place(po, s, 0.14); po.add(box(0.09, 0.46, 0.09, postM, 0, 0.23, 0)); po.add(box(0.12, 0.06, 0.12, snowB, 0, 0.48, 0)); }
      }
      for (const k of [-1, 1]) { const po = new THREE.Group(); place(po, sGap + k * (C.gap + 0.22), 0.1); po.add(box(0.12, 0.6, 0.12, postM, 0, 0.3, 0)); po.add(box(0.16, 0.07, 0.16, snowB, 0, 0.62, 0));   // Torpfosten am Durchgang
        const h = new THREE.Mesh(snowHeap(k + 1), snowB); h.scale.set(0.85, 0.36, 0.7); place(h, sGap + k * (C.gap + 0.9), 0.75); h.position.y = -0.03; piles.add(h); }
      for (let i = 0; i < 9; i++) { const s = (i + 0.3 + crnd() * 0.4) * PER / 9; if (inGap(s, 1.4)) continue;   // geräumter Schnee außen an der Bande
        const h = new THREE.Mesh(snowHeap(i), snowB); h.scale.set(1.1 + crnd() * 0.6, 0.2 + crnd() * 0.12, 0.6); place(h, s, 0.75 + crnd() * 0.3); h.position.y = -0.03; piles.add(h); }
      { const sh = new THREE.Group(); place(sh, sGap + C.gap + 0.55, 0.32); sh.rotateY(0.4);   // Schneeschieber an die Bande gelehnt
        const stick = box(0.04, 1.15, 0.04, postM, 0, 0.6, 0.1); stick.rotation.x = -0.3; sh.add(stick); const blade = box(0.55, 0.28, 0.04, lambert(0xc4262e), 0, 0.16, 0.27); blade.rotation.x = -0.3; sh.add(blade); }
      scene.add(bd); mergeStatic(bd, true); }
    const reedMat = sprigMaterial(), reedGeo = reedGeometry(), reeds = [], reedO = new THREE.Object3D();
    let rs = 331; const rr = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);   // zusätzliche Halme mit eigenem Zufall
    const addReed = (x, z, h, lean) => { reedO.position.set(x, h * 0.5 - 0.05, z); reedO.scale.set(1, h, 1); reedO.rotation.set(0, rr() * 6.28, lean); reedO.updateMatrix(); reeds.push(reedGeo.clone().applyMatrix4(reedO.matrix)); };
    for (let i = 0; i < 36; i++) {   // nur am Teich (die Eisstockbahn ist geräumt und hat eine Bande)
      const f = rng(), q = pondAt(0.2 + rng() * 0.6, f), a = Math.atan2(q.nz, q.nx);
      if (Math.abs(Math.atan2(Math.sin(a - benchA), Math.cos(a - benchA))) < 0.45 || Math.hypot(q.x - curling.stand.x, q.z - curling.stand.z) < 3.2) continue;   // vor der Bank (Einstieg aufs Eis) und am Eisstock-Stand bleibt das Ufer frei
      for (let k = 0; k < 3; k++) { const h = 0.9 + rng() * 0.5, x = q.x + (rng() - 0.5) * 0.3, z = q.z + (rng() - 0.5) * 0.3; addReed(x, z, h, (rng() - 0.5) * 0.3); }
      for (let k = 0; k < 9; k++) { const u = rr() * 6.28, d = 0.15 + rr() * 0.55; addReed(q.x + Math.cos(u) * d, q.z + Math.sin(u) * d, 0.45 + rr() * 0.75, (rr() - 0.5) * 0.45); }
    }
    { const m = new THREE.Mesh(mergeGeometries(reeds), reedMat); m.userData.noCast = true; scene.add(m); for (const g of reeds) g.dispose(); }
    { const N = 110, bank = heapField(1, N), o = new THREE.Object3D(); let n = 0;
      for (let i = 0; i < N; i++) {
        const q = pondAt(0.55 + rr() * 0.6, (i + rr() * 0.8) / N), a = Math.atan2(q.nz, q.nx), w = 0.22 + rr() * rr() * 0.55, h = 0.05 + rr() * 0.11, turn = rr() * 6.28;
        if (Math.abs(Math.atan2(Math.sin(a - benchA), Math.cos(a - benchA))) < 0.45 || Math.hypot(q.x - curling.stand.x, q.z - curling.stand.z) < 3.2) continue;   // Einstieg und Eisstock-Stand bleiben frei
        o.position.set(q.x, -0.01, q.z); o.rotation.set(0, turn, 0); o.scale.set(w * 2, h * 1.3, w * 1.4); o.updateMatrix(); bank.setMatrixAt(n++, o.matrix);
      }
      bank.count = n; bank.userData.noCast = true; scene.add(bank);
      winter?.swap(bank,null);
    }
    blockers.push(...pondDisks(0.5)); keepClear.push(...pondDisks(3.2));
    // Holzbank am Ufer, darauf ein Paar Schlittschuhe: E = anziehen und los
    const bench = new THREE.Group(); bench.position.set(skateBench.x, 0, skateBench.z); bench.lookAt(pond.x0, 0, pond.z0); scene.add(bench);
    const wood = lambert(0x8a5a2a), snowW = softSnow(lambert(0xf6f9ff));
    for (const sx of [-0.75, 0.75]) { bench.add(box(0.1, 0.42, 0.4, wood, sx, 0.21, 0)); }
    bench.add(box(1.8, 0.08, 0.46, wood, 0, 0.46, 0)); bench.add(box(1.8, 0.3, 0.06, wood, 0, 0.75, -0.22)); { const s1 = snowMound(snowW, 0.7, 0.44, 0.08); s1.position.set(0.52, 0.5, 0); bench.add(s1); const s2 = snowMound(snowW, 1.8, 0.14, 0.07); s2.position.set(0, 0.9, -0.22); bench.add(s2); }   // Schneereste auf Sitz und Lehne
    const bootM = lambert(0xf4efe6), bladeM = new THREE.MeshPhongMaterial({ color: 0xd8e2ee, specular: 0xffffff, shininess: 120 }), laceM = lambert(0xc4262e);
    const kit = new THREE.Group(); bench.add(kit); skateBench.kit = kit; skateBench.g = bench;   // Schlittschuhe samt Schein: fehlen, solange 'skate' gesperrt ist (Freischaltung)
    if (hasModel('skates')) {   // in Blender modelliert (assets/blender/skates.py): einer steht, einer liegt auf der Seite
      const tpl = instance('skates').getObjectByName('skate');
      const a = tpl.clone(true); a.position.set(-0.36, 0.5, 0.02); a.rotation.y = 0.3; a.scale.setScalar(1.2); kit.add(a);
      const b = tpl.clone(true); b.position.set(0.1, 0.5 + 0.044, -0.02); b.rotation.set(0, -0.2, Math.PI / 2); b.scale.setScalar(1.2); kit.add(b);
    } else for (const sx of [-0.32, -0.08]) {
      const sk = new THREE.Group(); sk.position.set(sx, 0.5, 0.04); sk.rotation.y = 0.25; kit.add(sk);
      sk.add(box(0.12, 0.2, 0.28, bootM, 0, 0.14, 0)); sk.add(box(0.12, 0.12, 0.14, bootM, 0, 0.3, -0.06)); sk.add(box(0.125, 0.02, 0.2, laceM, 0, 0.25, 0.02));
      sk.add(box(0.02, 0.05, 0.36, bladeM, 0, 0.02, 0.01));
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9fd8ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(1.3, 1.3, 1); glow.position.set(-0.2, 0.7, 0.05); kit.add(glow);
    extraBlockers.push({ x: skateBench.x, z: skateBench.z, r: 1.0 });
    things.push(skateBench.thing = { x: skateBench.x + Math.cos(benchA) * 0.2, z: skateBench.z + Math.sin(benchA) * 0.2, see: { x: skateBench.x, z: skateBench.z }, w: 1.3, r: 3.0, lock: 'skate', label: '⛸️ Schlittschuh laufen', action: () => (skate.on ? stopSkate() : startSkate()) });
  }

  // Lagerfeuer mit Baumstamm-Bänken
  const fireSpot = findClearing(7.5, 44, pondDisks(1), 4.6);
  const fire = { x: fireSpot.x, z: fireSpot.z, flames: [], light: null, sparks: null, glow: null, boost: 0, toss: -1, log: null };
  // Brennholzstapel in einer Lücke zwischen den Sitzstämmen (a = Winkel vom Feuer aus)
  { const gap = [1.545, 3.635, 5.725], home = Math.atan2(-fire.z, -fire.x), off = (a) => Math.abs(Math.atan2(Math.sin(a - home), Math.cos(a - home)));
    const a = gap.sort((p, q) => off(p) - off(q))[1]; fire.wood = { a, x: fire.x + Math.cos(a) * 2.0, z: fire.z + Math.sin(a) * 2.0 }; }
  {
    const fg = new THREE.Group(); fg.position.set(fire.x, 0, fire.z); scene.add(fg);
    for (let i = 0; i < 12; i++) rng();   // hält die Zufallsfolge der Welt unverändert (früher: Steinradius)
    fg.add(campfire(POWDER));
    // Flammen: weiche, zueinander gekreuzte Flammenzungen (Teardrop-Textur) statt harter Kegel
    [[0, 0, 0.62, 1.7], [0.22, 0.1, 0.42, 1.2], [-0.2, 0.12, 0.44, 1.3], [0.06, -0.22, 0.38, 1.05], [-0.08, -0.18, 0.34, 0.9]].forEach(([fx, fz, w, h], i) => {
      const t = new THREE.Group(); t.position.set(fx, 0.42, fz);
      for (const ry of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25, h * 1.1).translate(0, h * 0.55, 0), flameMaterial(i * 1.7 + ry)); m.rotation.y = ry; t.add(m); }
      t.userData.base = { h, i }; fg.add(t); fire.flames.push(t);
    });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(3.2, 3.2, 1); glow.material.opacity = 0.3; fire.glow = glow; glow.position.y = 1.0; fg.add(glow);
    fire.light = new THREE.PointLight(0xff8a3a, 15, 12, 2); fire.light.position.y = 1.3; fg.add(fire.light);
    const SP = 40, spPos = new Float32Array(SP * 3), spLife = new Float32Array(SP);
    for (let i = 0; i < SP; i++) spLife[i] = rng();
    const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    fire.sparks = { geo: spGeo, life: spLife, pos: spPos, n: SP };
    fg.add(new THREE.Points(spGeo, new THREE.PointsMaterial({ color: hot(0xffa040, 2.0), size: 0.13, map: flakeTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    // Stapel wie die übrigen Holzstapel im Dorf (props.js: Rinde, Jahresringe, Schneehaube): drei Lagen, seitlich zwei Pflöcke, Schnittflächen zum Feuer
    const mats = woodMats(), peg = new THREE.CylinderGeometry(0.035, 0.045, 0.62, 7);
    const logPiece = () => new THREE.Mesh(logGeometry(), mats);
    const pile = logPile(lambert(0xf2f5ff), [4, 3, 2]); pile.position.set(fire.wood.x - fire.x, 0, fire.wood.z - fire.z); pile.rotation.y = -fire.wood.a; fg.add(pile);
    pile.children.at(-1).scale.set(0.7, 0.4, 0.6);   // nur eine dünne Haube, die Scheite sollen zu sehen sein
    for (const k of [-1, 1]) { const p = new THREE.Mesh(peg, mats[0]); p.position.set(0, 0.29, k * 0.52); pile.add(p); }
    mergeStatic(fg, true);   // Steine, Scheite, Bänke zu wenigen Zeichenaufrufen (Flammen sind additiv und bleiben einzeln)
    fire.log = logPiece(); fire.log.visible = false; scene.add(fire.log);   // das Scheit, das beim Nachlegen ins Feuer fliegt
    blockers.push({ x: fire.x, z: fire.z, r: 1.1 }, { x: fire.wood.x, z: fire.wood.z, r: 0.5 }); keepClear.push({ x: fire.x, z: fire.z, r: 4.5 });
    things.push({ x: fire.wood.x, z: fire.wood.z, w: 0.9, r: 1.1, label: '🪵 Holz nachlegen', action: () => { if (fire.toss < 0) { fire.toss = 0; audio?.pop?.(); } } });
  }

  // Weihnachtsmarkt-Stand
  const stallSteam = [];
  const stallSpot = findClearing(7.5, 44, [...pondDisks(1), { x: fire.x, z: fire.z, r: 6 }], 4.6);
  // stallSpot ist der Kopf des Markts; der Stand selbst steht daneben und schaut zur Marktmitte (fx, fz)
  const spots = marketSpots(stallSpot), sl = Math.hypot(spots.mid.x - spots.wine.x, spots.mid.z - spots.wine.z);
  const stall = { x: spots.wine.x, z: spots.wine.z, fx: (spots.mid.x - spots.wine.x) / sl, fz: (spots.mid.z - spots.wine.z) / sl };
  {
    const sg = new THREE.Group(); sg.position.set(stall.x, 0, stall.z); sg.lookAt(spots.mid.x, 0, spots.mid.z); scene.add(sg);
    const wood = planks(0x7a5434);
    sg.add(box(2.6, 0.95, 0.58, wood, 0, 0.48, 0.41)); sg.add(box(2.7, 0.08, 0.68, planks(0xc9ab7c), 0, 0.98, 0.41));   // hinten schmal: dahinter steht das Personal
    for (const sx of [-1, 1]) { sg.add(box(0.1, 2.8, 0.1, wood, sx * 1.3, 1.4, -0.25)); sg.add(box(0.1, 2.3, 0.1, wood, sx * 1.3, 1.15, 0.7)); }
    sg.add(box(2.6, 2.8, 0.08, planks(0x9a6e46, { emissive: 0x180c02 }), 0, 1.4, -0.28));
    for (let i = 0; i < 9; i++) { const slat = box(0.3, 0.07, 1.9, lambert(i % 2 ? 0xffffff : 0xd43a3f), -1.2 + i * 0.3, 2.5, 0.1); slat.rotation.x = 0.32; sg.add(slat); }
    { const sn = snowRoof(POWDER, 2.8, 2.0); sn.position.set(0, 2.535, 0.1); sn.rotation.x = 0.32; sg.add(sn); }   // liegt auf den Streifen statt darüber zu schweben
    for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(bulbGeometry(0.046), new THREE.MeshBasicMaterial({ color: hot(BULB_COLORS[i % 5], 1.45) })); b.position.set(-1.3 + i * 0.236, 2.34 - Math.abs(Math.sin(i * 0.9)) * 0.05, 1.04); sg.add(b); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.38), new THREE.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 150; const g = c.getContext('2d'); g.fillStyle = '#5a3a22'; g.fillRect(0, 0, 512, 150); g.strokeStyle = '#d9b56a'; g.lineWidth = 6; g.strokeRect(5, 5, 502, 140); g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 62px Georgia, serif'; g.fillText('Glühwein ☕', 256, 52); g.font = '40px Georgia, serif'; g.fillText('& Plätzchen', 256, 112); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }));
    sign.position.set(0, 2.09, 1.0); sg.add(sign);   // hängt als flaches Schild an der Dachkante: Tresen und Ware bleiben sichtbar
    const mug = (x, y, z, color) => { const m = lambert(color, { emissive: new THREE.Color(color).multiplyScalar(0.3) }), c = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.15, 14), m); c.position.set(x, y + 0.075, z); sg.add(c);
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 8, 14), m); h.position.set(x + 0.085, y + 0.08, z); sg.add(h); };
    for (let i = 0; i < 4; i++) mug(-0.72 + i * 0.22, 1.02, 0.42 - (i % 2) * 0.14, pick([0xd43a3f, 0xffffff, 0x4a8bff]));
    sg.add(box(2.4, 0.05, 0.24, wood, 0, 1.33, -0.14));
    for (let i = 0; i < 9; i++) mug(-1.0 + i * 0.25, 1.355, -0.14, [0xd43a3f, 0xf3ead6, 0x2f7d4f, 0x2f6fb3][i % 4]);
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 0.034 : 0.078; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const cookie = new THREE.ExtrudeGeometry(star, { depth: 0.028, bevelEnabled: false }).rotateX(-Math.PI / 2);
    sg.add(box(0.95, 0.035, 0.42, planks(0x8a6236), 0.68, 1.04, 0.42));
    for (let i = 0; i < 12; i++) { const p = new THREE.Mesh(cookie, lambert(i % 3 ? 0xd99a52 : 0xffe3b0, { emissive: i % 3 ? 0x4a2c0e : 0x66532e })); p.position.set(0.32 + (i % 6) * 0.145, 1.062, 0.3 + Math.floor(i / 6) * 0.19); p.scale.setScalar(1.15); p.rotation.y = i * 1.3; sg.add(p); }
    sg.add(firGarland(-1.3, 1.3, 0.9, 0.73, 3, 0.16));
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), lambert(0xd43a3f)); b.position.set(-1.04 + i * 0.52, 0.79, 0.84); sg.add(b); }
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(4.6, 3.0, 1); gl.position.set(0, 1.35, 0.7); sg.add(gl);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.34, 14), lambert(0x2a2e36)); pot.position.set(-1.05, 1.19, 0.28); sg.add(pot);   // Glühweinkessel (links am Tresen)
    const brew = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 14), lambert(0x6a0f1e)); brew.position.set(-1.05, 1.365, 0.28); sg.add(brew);
    for (const c of sg.children) if (c.position.z < -0.1) c.position.z -= 0.55;   // Platz fürs Standpersonal (village.js) hinter dem Tresen
    mergeStatic(sg, true);
    for (const [x, y, z] of [[-1.05, 1.42, 0.28], [-0.72, 1.2, 0.42], [-0.28, 1.2, 0.42]]) for (let i = 0; i < 3; i++) {   // Dampf über Kessel und Bechern
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xfff0dc, transparent: true, opacity: 0, depthWrite: false }));
      s.userData = { x, y, z, ph: i / 3 + x }; sg.add(s); stallSteam.push(s);
    }
    blockers.push({ x: stall.x, z: stall.z, r: 2.4 }); keepClear.push({ x: stallSpot.x, z: stallSpot.z, r: 4 });
  }

  // Verbindungswege zwischen den Häuserringen (nur dort, wo kein Haus, Teich, Feuer oder Stand im Weg ist)
  const spokeList = [];
  { const segClear = (a, r0, r1) => {
      let c = Infinity;
      for (let r = r0; r <= r1; r += 1) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        for (const hp of houseObstacles) c = Math.min(c, Math.hypot(hp.x - x, hp.z - z) - 2.2);
        c = Math.min(c, pondSd(x, z) - 2.0, Math.hypot(fire.x - x, fire.z - z) - 2.4, Math.hypot(stallSpot.x - x, stallSpot.z - z) - 3.2);
      }
      return c;
    };
    const angDiff = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
    const pick = (r0, r1, n) => {
      const cand = []; for (let a = 0; a < 6.283; a += 0.03) cand.push({ a, c: segClear(a, r0, r1) });
      cand.sort((p, q) => q.c - p.c); const out = [];
      for (const k of cand) { if (k.c < 0.6 || out.length >= n) break; if (out.every((o) => angDiff(o, k.a) > 1.1)) out.push(k.a); }
      return out;
    };
    for (const [r0, r1, n] of [[ROADS[0], ROADS[1], 4], [ROADS[1], ROADS[2], 5]]) {
      for (const a of pick(r0 + 0.5, r1 - 0.5, n)) {
        spokeList.push({ a, r0, r1 });
        scene.add(oldSurface(trodStrip(Math.cos(a) * (r0 + 0.3), Math.sin(a) * (r0 + 0.3), Math.cos(a) * (r1 - 0.3), Math.sin(a) * (r1 - 0.3), 2.0, { fadeStart: 1.5, fadeEnd: 1.5 })));
        pathSegs.push({ ax: Math.cos(a) * (r0 + 0.3), az: Math.sin(a) * (r0 + 0.3), bx: Math.cos(a) * (r1 - 0.3), bz: Math.sin(a) * (r1 - 0.3), hw: 1.0 });
        for (let r = r0 + 1.5; r < r1; r += 2.5) keepClear.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: 1.7 });   // keine Bäume mitten auf dem Weg
      }
    } }

  // Fußspuren im Schnee entlang der Ring- und Verbindungswege (abwechselnd links/rechts, ein einziges Instanz-Mesh)
  { const prints = [], ok = (x, z) => !houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 2.6) && pondSd(x, z) > 1.2 && Math.hypot(fire.x - x, fire.z - z) > 2.2 && Math.hypot(stallSpot.x - x, stallSpot.z - z) > 2.8;
    ROADS.forEach((r) => { const n = Math.floor((2 * Math.PI * r) / 1.2); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, s = i % 2 ? 1 : -1, off = s * 0.3 + (rng() - 0.5) * 0.35, x = Math.cos(a) * (r + off), z = Math.sin(a) * (r + off); if (ok(x, z)) prints.push([x, z, Math.PI - a + (rng() - 0.5) * 0.3]); } });
    for (const sp of spokeList) { const len = sp.r1 - sp.r0, n = Math.floor(len / 1.2); for (let i = 0; i < n; i++) { const r = sp.r0 + (i + 0.5) * (len / n), s = i % 2 ? 1 : -1, ca = Math.cos(sp.a), sa = Math.sin(sp.a), off = s * 0.3 + (rng() - 0.5) * 0.3, x = ca * r - sa * off, z = sa * r + ca * off; if (ok(x, z)) prints.push([x, z, Math.atan2(-ca, -sa) + (rng() - 0.5) * 0.3]); } }
    const tex = canvasTex(64, (g, s) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s / 2, s * 0.36, s * 0.2, s * 0.3, 0, 0, 6.2832); g.fill(); g.beginPath(); g.ellipse(s / 2, s * 0.83, s * 0.15, s * 0.13, 0, 0, 6.2832); g.fill(); });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.46), new THREE.MeshBasicMaterial({ map: tex, color: 0x4a5a8a, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), prints.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
    prints.forEach(([x, z, yaw], i) => { o.position.set(x, 0.045, z); o.rotation.set(-Math.PI / 2, yaw, 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    winter?.swap(mesh,null);
    scene.add(mesh); }

  // ---- Adventskranz (Kerzen nach echten Advents-Sonntagen), Wegweiser mit Countdown, Briefkasten für den Weihnachtsmann ----
  let mail = null;
  function setMail(n) { if (!mail) return; mail.post.visible = n > 0; mail.thing.label = n > 0 ? '💌 Post vom Weihnachtsmann lesen' : '✉️ Brief an den Weihnachtsmann schreiben'; }
  const advent = { candles: [], count: 0 }, sign = {};
  {
    const wspot = findClearing(4.4, 5.3, [{ x: fire.x, z: fire.z, r: 3 }]);
    const wg = new THREE.Group(); wg.position.set(wspot.x, 0, wspot.z); scene.add(wg);
    const wood = lambert(0x6a4326);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.85, 10), wood); stand.position.y = 0.43; wg.add(stand);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 20), lambert(0x8a5a2a)); top.position.y = 0.88; wg.add(top);
    wg.add(adventWreath()); advent.at = { x: wspot.x, z: wspot.z };
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + 0.4, cx = Math.cos(a) * 0.62, cz = Math.sin(a) * 0.62;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 10), lambert(i === 3 ? 0xf2e6d0 : 0xc93a3a)); c.position.set(cx, 1.42, cz); wg.add(c);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), new THREE.MeshBasicMaterial({ color: hot(0xffc040, 2.2) })); flame.position.set(cx, 1.76, cz); flame.visible = false; flame.userData.dyn = true; wg.add(flame);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(0.9, 0.9, 1); gl.position.set(cx, 1.76, cz); wg.add(gl);
      advent.candles.push({ flame, gl });
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa040, 0.9), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.05; wg.add(pool); advent.pool = pool;
    mergeStatic(wg, true);
    extraBlockers.push({ x: wspot.x, z: wspot.z, r: 1.1 }); keepClear.push({ x: wspot.x, z: wspot.z, r: 2.5 });
    things.push({ x: wspot.x, z: wspot.z, r: 2.6, w: 1.1, label: '🕯️ Adventskranz ansehen', action: () => opts.onThing?.('advent', advent.count) });

    // Wegweiser mit Countdown
    const sspot = findClearing(10.8, 13.5, [{ x: wspot.x, z: wspot.z, r: 2.5 }, { x: fire.x, z: fire.z, r: 3.5 }, ...pathAvoid, ...lampSpots.map((l) => ({ x: l.x, z: l.z, r: 1.6 }))], 2.3);   // außen neben dem inneren Ringweg, nicht auf dem Pflaster
    const sg = new THREE.Group(); sg.position.set(sspot.x, 0, sspot.z); sg.lookAt(0, 0, 0); scene.add(sg);
    const dark = lambert(0x4a2c14), mid = lambert(0x6a4326), snowW = softSnow(lambert(0xffffff));
    for (const k of [-1, 1]) {   // zwei kräftige Pfosten, das Brett hängt dazwischen
      for (let i = 0; i < 8; i++) sg.add(box(0.15, 0.3, 0.15, i % 2 ? lambert(0xf4efe6) : lambert(0xc6303a), k * 1.07, 0.15 + i * 0.3, 0));   // rot-weiß geringelt wie eine Zuckerstange
      sg.add(box(0.2, 0.06, 0.2, snowW, k * 1.07, 2.43, 0));
    }
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const faceMat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5 });   // Vorder- und Rückseite beschriftet; leicht selbstleuchtend, damit man es nachts lesen kann
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 0.07), [dark, dark, dark, dark, faceMat, faceMat]); board.position.set(0, 1.72, 0); sg.add(perMaterial(board));
    for (const y of [1.72 + 0.5, 1.72 - 0.5]) sg.add(box(2.0, 0.07, 0.11, dark, 0, y, 0));            // Rahmen oben/unten
    for (const k of [-1, 1]) sg.add(box(0.07, 1.07, 0.11, dark, k * 0.985, 1.72, 0));                 // Rahmen links/rechts
    sg.add(box(2.3, 0.1, 0.2, dark, 0, 2.36, 0)); sg.add(box(2.36, 0.08, 0.26, snowW, 0, 2.45, 0));   // Dachleiste mit Schnee
    for (const [nx, ny] of [[-0.9, 0.44], [0.9, 0.44], [-0.9, -0.44], [0.9, -0.44]]) for (const z of [0.045, -0.045]) { const nl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), lambert(0x1c1c22)); nl.position.set(nx, 1.72 + ny, z); sg.add(nl); }
    {   // Weihnachtsschmuck (von vorn wie von hinten)
      const greens = [lambert(0x1f6b45), lambert(0x2a7d52), lambert(0x17553a)], red = lambert(0xd43a3f), bulbCols = [0xff5a5a, 0xffd25a, 0x6ad0ff, 0x7dffa0, 0xffa0e0];
      const gGeo = new THREE.SphereGeometry(0.1, 7, 6), bGeo = new THREE.SphereGeometry(0.035, 6, 5), bellGeo = new THREE.SphereGeometry(0.045, 8, 6);
      const bowM = lambert(0xf0343c, { emissive: 0x5a0a10 }), bowDark = lambert(0xc01f2c, { emissive: 0x3a0508 }), loopGeo = new THREE.SphereGeometry(0.1, 12, 8), knotGeo = new THREE.SphereGeometry(0.06, 8, 6);
      const makeBow = (sc, tails) => {   // rote Schleife: zwei Schlaufen, Knoten, zwei Bänder; von beiden Seiten sichtbar
        const b = new THREE.Group();
        for (const k of [-1, 1]) { const lp = new THREE.Mesh(loopGeo, bowM); lp.position.set(k * 0.12, 0.02, 0); lp.scale.set(1.35, 1.0, 0.55); lp.rotation.z = k * 0.45; b.add(lp); const hi = new THREE.Mesh(loopGeo, bowDark); hi.position.set(k * 0.12, 0.02, 0); hi.scale.set(0.8, 0.55, 0.62); hi.rotation.z = k * 0.45; b.add(hi); }
        const kn = new THREE.Mesh(knotGeo, bowM); kn.scale.set(1, 1, 0.9); b.add(kn);
        if (tails) for (const k of [-1, 1]) { const t = box(0.06, 0.26, 0.025, bowM, k * 0.06, -0.15, 0); t.rotation.z = k * 0.22; b.add(t); }
        b.scale.setScalar(sc); return b;
      };
      let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // eigener Zufall: lässt den Zufallsstrom der Welt unberührt
      for (const side of [1, -1]) {
        const zz = side * 0.13;
        for (let i = 0; i <= 22; i++) {   // Girlande, in der Mitte durchhängend
          const t = i / 22, x = -1.16 + t * 2.32, y = 2.34 - Math.sin(t * Math.PI) * 0.06;
          for (let j = 0; j < 2; j++) { const m = new THREE.Mesh(gGeo, greens[(i + j) % 3]); m.position.set(x + (rnd() - 0.5) * 0.06, y + (rnd() - 0.5) * 0.07, zz + (rnd() - 0.5) * 0.08 * side); m.scale.set(1.15, 0.8, 1); sg.add(m); }
          if (i % 3 === 1) { const berry = new THREE.Mesh(bGeo, red); berry.position.set(x + 0.04, y - 0.06, zz + side * 0.07); sg.add(berry); }
          if (i % 2 === 0) { const bl = new THREE.Mesh(bGeo, new THREE.MeshBasicMaterial({ color: hot(bulbCols[(i / 2) % bulbCols.length], 1.5) })); bl.position.set(x, y - 0.075, zz + side * 0.05); sg.add(bl); }
        }
        for (const k of [-1, 1]) { const cb = makeBow(1.2, true); cb.position.set(k * 0.86, 2.1, side * 0.1); cb.rotation.z = -k * 0.65; sg.add(cb); }   // Schleifen schräg in den oberen Ecken des Bretts
        for (const k of [-1, 1]) { const bell = new THREE.Mesh(bellGeo, new THREE.MeshBasicMaterial({ color: hot(0xffd25a, 1.3) })); bell.position.set(k * 0.5, 2.3, zz + side * 0.07); sg.add(bell); }
      }
      // Stechpalme + Geschenke am Fuß, Schneehäubchen
      for (const [gx, gz, gc, sz] of [[-1.5, 0.28, 0xc6303a, 0.3], [-1.28, 0.52, 0x2f7d5a, 0.22], [1.42, -0.3, 0x3a6fd4, 0.26]]) {
        sg.add(box(sz, sz * 0.9, sz, lambert(gc, { map: paperTex(Math.round(sz * 100)) }), gx, sz * 0.45, gz)); sg.add(box(sz * 1.04, sz * 0.14, sz * 0.2, lambert(0xffd25a), gx, sz * 0.5, gz)); sg.add(box(sz * 0.2, sz * 0.92, sz * 1.04, lambert(0xffd25a), gx, sz * 0.45, gz));
      }
      // warmer Schein: macht das Schild nachts gemütlich
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb04a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(4.2, 3.0, 1); glow.position.set(0, 1.8, 0.0); sg.add(glow);
    }
    mergeStatic(sg, true);
    for (const k of [-1, 1]) {
      const mound = oldSurface(new THREE.Mesh(snowHeap(k), snowW));
      mound.position.set(k * 1.07, -0.015, 0); mound.scale.set(0.62, 0.18, 0.62); sg.add(mound);
    }   // ~180 Einzelteile (Girlande, Schleifen, Pfosten) -> wenige Zeichenaufrufe; das beschriftete Brett bleibt eigenes Mesh
    sign.cv = cv; sign.tex = tex; sign.days = null;
    const signBlock = { x: sspot.x, z: sspot.z, r: 1.4 };
    const signThing = { x: sspot.x, z: sspot.z, r: 3.0, w: 1.0, label: '🪧 Wegweiser lesen', action: () => opts.onThing?.('sign', sign.days) };
    extraBlockers.push(signBlock);
    things.push(signThing);
    Object.assign(sign, { group: sg, block: signBlock, thing: signThing });

    // Briefkasten an den Weihnachtsmann
    const mspot = findClearing(10.8, 13.5, [{ x: wspot.x, z: wspot.z, r: 2.5 }, { x: sspot.x, z: sspot.z, r: 2.4 }, { x: fire.x, z: fire.z, r: 3.5 }, ...pathAvoid, ...lampSpots.map((l) => ({ x: l.x, z: l.z, r: 1.6 }))], 2.3);
    const mg = new THREE.Group(); mg.position.set(mspot.x, 0, mspot.z); mg.lookAt(0, 0, 0); scene.add(mg);
    // Zuckerstangen-Pfosten, runder Postkasten mit Schneehaube, Brief im Schlitz und Namensschild
    const mred = lambert(0xb81f2b), mwhite = lambert(0xf4efe6), mgold = lambert(0xffc94a), mgreen = lambert(0x2f6b4a);
    const part = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); mg.add(m); return m; };
    for (let i = 0; i < 8; i++) part(new THREE.CylinderGeometry(0.075, 0.075, 0.155, 10), i % 2 ? mred : mwhite, 0, 0.0775 + i * 0.155, 0);
    mg.add(box(0.7, 0.07, 0.84, wood, 0, 1.255, 0));
    mg.add(box(0.62, 0.34, 0.76, mred, 0, 1.46, 0));
    part(new THREE.CylinderGeometry(0.31, 0.31, 0.76, 18, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), mred, 0, 1.63, 0);
    for (const z of [0.385, -0.385]) part(new THREE.TorusGeometry(0.31, 0.022, 6, 18, Math.PI), mgold, 0, 1.63, z);
    part(new THREE.SphereGeometry(1, 14, 8), mwhite, 0, 1.915, -0.02).scale.set(0.23, 0.085, 0.43);
    for (const [x, z, r] of [[0.13, 0.22, 0.09], [-0.15, -0.18, 0.1]]) part(new THREE.SphereGeometry(r, 10, 7), mwhite, x, 1.89, z).scale.y = 0.6;
    mg.add(box(0.4, 0.1, 0.02, mgold, 0, 1.65, 0.385)); mg.add(box(0.32, 0.035, 0.02, lambert(0x2a1a14), 0, 1.65, 0.392));
    const env = box(0.22, 0.12, 0.012, new THREE.MeshBasicMaterial({ color: hot(0xfff3d8, 1.0) }), 0.02, 1.69, 0.43); env.rotation.set(-0.5, 0, 0.12); mg.add(env);
    part(new THREE.SphereGeometry(0.025, 8, 6), mred, 0.025, 1.695, 0.445);
    const plate = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, 256, 80); g.strokeStyle = '#ffd77a'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 70); g.fillStyle = '#ffeec2'; g.font = 'bold 36px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Wunschpost', 128, 42); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    part(new THREE.PlaneGeometry(0.48, 0.15), new THREE.MeshLambertMaterial({ map: plate, emissive: 0xffffff, emissiveMap: plate, emissiveIntensity: 0.25 }), 0, 1.44, 0.386);
    for (const sx of [-1, 1]) { part(new THREE.TorusGeometry(0.1, 0.035, 6, 16), mgreen, sx * 0.325, 1.47, 0).rotation.y = Math.PI / 2; part(new THREE.SphereGeometry(0.03, 8, 6), mred, sx * 0.35, 1.37, 0); }
    mg.add(box(0.03, 0.34, 0.035, mgold, 0.35, 1.72, -0.24)); mg.add(box(0.03, 0.14, 0.19, mgold, 0.35, 1.84, -0.15));
    for (const [x, z] of [[0.26, 0.2], [0.33, 0.1], [0.24, 0.07]]) part(new THREE.SphereGeometry(0.035, 8, 6), mred, x * 0.8, 0.13, z * 0.8);
    mergeStatic(mg, true);
    oldSurface(part(snowHeap(1), snowW, 0, -0.015, 0)).scale.set(0.62, 0.16, 0.62);
    extraBlockers.push({ x: mspot.x, z: mspot.z, r: 0.5 });
    const thing = { x: mspot.x, z: mspot.z, r: 2.8, w: 0.9, label: '✉️ Brief an den Weihnachtsmann schreiben', action: () => opts.onThing?.('mailbox-open') };
    things.push(thing);
    // Liegt Antwort im Kasten, schwebt ein leuchtender Brief darüber
    const post = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const halo = g.createRadialGradient(64, 64, 10, 64, 64, 64); halo.addColorStop(0, 'rgba(255,214,110,0.85)'); halo.addColorStop(1, 'rgba(255,214,110,0)'); g.fillStyle = halo; g.fillRect(0, 0, 128, 128); g.font = '66px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💌', 64, 68); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), transparent: true, depthWrite: false }));
    post.scale.set(0.85, 0.85, 1); post.position.set(mspot.x, 2.45, mspot.z); post.visible = false; scene.add(post);
    mail = { post, thing, x: mspot.x, z: mspot.z };
  }
  function paintWood(g, W, H) {
    let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // eigener Zufall: verändert den Zufallsstrom der Welt nicht
    const planks = 4, ph = H / planks;
    for (let i = 0; i < planks; i++) {
      const y0 = i * ph, t = 0.9 + rnd() * 0.2;
      g.fillStyle = `rgb(${Math.round(140 * t)},${Math.round(92 * t)},${Math.round(48 * t)})`; g.fillRect(0, y0, W, ph);
      for (let k = 0; k < 16; k++) {   // Maserung
        const yy = y0 + 4 + rnd() * (ph - 8), amp = 1 + rnd() * 3, fr = 0.004 + rnd() * 0.008, ph0 = rnd() * 6;
        g.strokeStyle = `rgba(60,32,12,${0.12 + rnd() * 0.2})`; g.lineWidth = 1 + rnd() * 2; g.beginPath();
        for (let x = 0; x <= W; x += 16) { const y = yy + Math.sin(x * fr + ph0) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      }
      if (rnd() > 0.35) { const kx = 80 + rnd() * (W - 160), ky = y0 + ph * (0.3 + rnd() * 0.4); for (let r = 4; r >= 1; r--) { g.strokeStyle = `rgba(55,28,10,${0.55 - r * 0.08})`; g.lineWidth = 2; g.beginPath(); g.ellipse(kx, ky, r * 9, r * 4.5, 0, 0, 7); g.stroke(); } }
      g.fillStyle = 'rgba(30,14,4,0.75)'; g.fillRect(0, y0, W, 3);                 // Fuge zwischen den Brettern
      g.fillStyle = 'rgba(255,220,160,0.12)'; g.fillRect(0, y0 + 3, W, 2);         // helle Kante darunter
    }
  }
  function drawSign(days) {
    const g = sign.cv.getContext('2d'), W = 1024, H = 512; paintWood(g, W, H);
    const txt = (str, y, size, col, bold = true) => {
      g.textAlign = 'center'; g.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
      g.fillStyle = 'rgba(30,14,4,0.7)'; g.fillText(str, W / 2 + 4, y + 4);   // aufgemalt: dunkler Schatten, helle Farbe
      g.fillStyle = col; g.fillText(str, W / 2, y);
    };
    txt(days > 0 ? 'Noch' : (days === 0 ? 'Heute ist' : 'Frohe'), 138, 80, '#fbeccb');
    txt(days > 0 ? String(days) : '🎄', 320, 196, '#ffd25a');
    txt(days > 0 ? (days === 1 ? 'Tag bis Heiligabend' : 'Tage bis Heiligabend') : (days === 0 ? 'Heiligabend!' : 'Weihnachten!'), 442, 70, '#fbeccb', false);
    const star5 = (cx, cy, R, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.45 : R; i ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fill(); };
    const flake = (cx, cy, R) => { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(cx - Math.cos(a) * R, cy - Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); } };
    for (const x of [150, W - 150]) star5(x, 120, 26, '#ffd25a');
    flake(110, 330, 30); flake(W - 110, 330, 30); flake(190, 250, 14); flake(W - 190, 250, 14);
    g.strokeStyle = 'rgba(255,210,90,0.7)'; g.lineWidth = 4; g.beginPath(); g.moveTo(250, 372); g.lineTo(W - 250, 372); g.stroke();
    for (const x of [W / 2 - 270, W / 2 + 270]) star5(x, 372, 11, '#ffd25a');
    sign.tex.needsUpdate = true; sign.days = days;
  }
  function setCountdown(days) { if (days !== sign.days) drawSign(days); }   // Brett (1024x512) nur neu malen und hochladen, wenn sich die Zahl wirklich ändert
  function setAdvent(n) {
    advent.count = n;
    advent.candles.forEach((c, i) => { c.flame.visible = i < n; c.gl.material.opacity = i < n ? 0.85 : 0; });
    advent.pool.material.opacity = n ? 0.12 + n * 0.07 : 0;
  }
  drawSign(24);

  // ---- Iglu und Schneemann-Bauplatz ----
  const snowmanBuild = { stage: 0, parts: [], name: '' };
  const iglooPeek = { group: null, igl: null, update: null, front: null };   // Blick ins Iglu: Innenraum ist nur sichtbar, solange man hineinschaut
  {
    const avoid = () => [...blockers, ...extraBlockers].map((b) => ({ x: b.x, z: b.z, r: b.r + 2.2 }));
    const ig = findClearing(24, 46, avoid(), 6.6), igl = new THREE.Group(); igl.position.set(ig.x, 0, ig.z); igl.lookAt(0, 0, 0); scene.add(igl);
    const brick = canvasTex(256, (g, w) => { g.fillStyle = '#e8f1ff'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(120,150,200,.55)'; g.lineWidth = 3; for (let r = 0; r < 8; r++) { const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let c = 0; c < 8; c++) { const x = c * 32 + (r % 2 ? 16 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } });
    brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(3, 1);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 14, 0, 6.283, 0, Math.PI / 2), lambert(0xffffff, { map: brick })); igl.add(dome);
    // ---- Eingang: geschlossener Tunnel mit Stirnbogen aus Schneeblöcken, dahinter ein kurzer, warm erleuchteter Gang (beginnt außerhalb der Innenwand, ragt also nicht in den Raum) ----
    {
      const R0 = 0.62, R1 = 0.9, Z0 = 2.05, ZB = 2.36, ZF = 2.9, ZE = 3.12;   // lichte Weite, Außenradius, Beginn im Kuppelrand, Rückwand des Gangs, Stirnbogen von … bis
      const E = new THREE.Group(); igl.add(E);
      const half = (r, z0, z1, mat, seg = 28) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, z1 - z0, seg, 6, true, Math.PI / 2, Math.PI), mat); m.rotation.x = Math.PI / 2; m.position.z = (z0 + z1) / 2; E.add(m); return m; };
      const outerTex = brick.clone(); outerTex.repeat.set(1, 0.5); outerTex.needsUpdate = true;
      half(R1, Z0, ZF + 0.02, lambert(0xffffff, { map: outerTex }));
      // Gang: innen vom Licht angestrahlt, nach vorn dunkler
      const inTex = brick.clone(); inTex.repeat.set(1, 0.5); inTex.needsUpdate = true;
      const way = half(R0, ZB - 0.02, ZE - 0.06, new THREE.MeshBasicMaterial({ map: inTex, vertexColors: true, side: THREE.BackSide }));
      { const P = way.geometry.attributes.position, col = new Float32Array(P.count * 3), len = ZE - 0.06 - (ZB - 0.02);
        for (let i = 0; i < P.count; i++) { const q = P.getY(i) / len + 0.5, b = 1 - 0.62 * q; col[i * 3] = 1.05 * b; col[i * 3 + 1] = 0.66 * b; col[i * 3 + 2] = 0.34 * b + 0.12 * q; }   // lokale y-Achse des Zylinders = nach vorn
        way.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); way.userData.dyn = true; }   // behält seine Farbverläufe (nicht verschmelzen)
      const floorTex = canvasTex(128, (g, w) => { const r = g.createLinearGradient(0, 0, 0, w); r.addColorStop(0, '#ffd08a'); r.addColorStop(0.5, '#c4804c'); r.addColorStop(1, '#6d5a72'); g.fillStyle = r; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(80,40,30,.45)'; g.lineWidth = 3; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(0, k * 32); g.lineTo(w, k * 32); g.stroke(); for (let x = (k % 2) * 24 + 20; x < w; x += 48) { g.beginPath(); g.moveTo(x, k * 32); g.lineTo(x, k * 32 + 32); g.stroke(); } } });   // hinten hell vom Ofenschein, nach draußen kühler
      const floorW = new THREE.Mesh(new THREE.PlaneGeometry(R0 * 2, ZE - ZB), new THREE.MeshBasicMaterial({ map: floorTex })); floorW.userData.dyn = true; floorW.rotation.x = -Math.PI / 2; floorW.position.set(0, 0.03, (ZB + ZE) / 2); E.add(floorW);
      const lightTex = canvasTex(256, (g, w) => { const r = g.createRadialGradient(w / 2, w * 0.47, 4, w / 2, w * 0.47, w * 0.52); r.addColorStop(0, '#fff2c4'); r.addColorStop(0.35, '#ffbe5e'); r.addColorStop(0.75, '#d8742c'); r.addColorStop(1, '#7a3a18'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
      const door = new THREE.Mesh(new THREE.CircleGeometry(R0 + 0.02, 28, 0, Math.PI), new THREE.MeshBasicMaterial({ map: lightTex, color: hot(0xffffff, 1.05) })); door.position.z = ZB; door.userData.dyn = true; E.add(door);
      // Stirnbogen: sieben leicht gefaste Schneeblöcke, der Schlussstein steht etwas vor; dahinter eine Scheibe, damit durch die Fugen nichts zu sehen ist
      const snowTex = canvasTex(128, (g, w) => { g.fillStyle = '#eef5ff'; g.fillRect(0, 0, w, w); let sd = 11; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 700; i++) { g.fillStyle = rn() > 0.5 ? 'rgba(255,255,255,.85)' : 'rgba(140,170,215,.28)'; g.beginPath(); g.arc(rn() * w, rn() * w, 0.6 + rn() * 2.2, 0, 7); g.fill(); } });
      snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping; snowTex.repeat.set(1.6, 1.6);
      const blockA = lambert(0xffffff, { map: snowTex }), blockB = lambert(0xdce8fb, { map: snowTex });
      const back = new THREE.Mesh(new THREE.RingGeometry(R0 + 0.005, R1, 28, 1, 0, Math.PI), lambert(0x9fb4d8, { map: snowTex })); back.position.z = ZF + 0.01; E.add(back);
      const N = 7, BV = 0.022;
      for (let i = 0; i < N; i++) {
        const key = i === (N - 1) / 2, a0 = i / N * Math.PI + (i ? 0.006 : -0.03), a1 = (i + 1) / N * Math.PI - (i < N - 1 ? 0.006 : -0.03), r1 = key ? 1.06 : 0.99;
        const sh = new THREE.Shape(); sh.absarc(0, 0, r1, a0, a1, false); sh.absarc(0, 0, R0, a1, a0, true);
        const z1 = ZE + (key ? 0.04 : 0), geom = new THREE.ExtrudeGeometry(sh, { depth: z1 - ZF - 2 * BV, bevelThickness: BV, bevelSize: BV, bevelOffset: -BV, bevelSegments: 2, curveSegments: 6 });
        const m = new THREE.Mesh(geom, i % 2 ? blockB : blockA); m.position.z = ZF + BV; E.add(m);
      }
      const sill = new THREE.Mesh(new RoundedBoxGeometry(R0 * 2 + 0.1, 0.09, 0.3, 2, 0.03), blockB); sill.position.set(0, 0.015, ZE - 0.05); E.add(sill);   // Schwelle
      mergeStatic(E);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a50, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(2.4, 1.7, 1); glow.position.set(0, 0.4, 3.35); igl.add(glow);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa050, 0.7), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.05, 4.2); igl.add(pool);
    // ---- Innenraum: gemütliches Iglu (wird nur beim Hineinschauen sichtbar) ----
    {
      const I = new THREE.Group(); I.visible = false; igl.add(I); iglooPeek.igl = igl;
      const warm = canvasTex(256, (g, w) => { g.fillStyle = '#ffd9a8'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(150,90,50,.45)'; g.lineWidth = 3; for (let r = 0; r < 8; r++) { const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let c = 0; c < 8; c++) { const x = c * 32 + (r % 2 ? 16 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } });
      warm.wrapS = warm.wrapT = THREE.RepeatWrapping; warm.repeat.set(4, 2);
      const shellG = new THREE.SphereGeometry(2.2, 40, 20, 0, 6.283, 0, Math.PI / 2), sp0 = shellG.attributes.position, sc0 = new Float32Array(sp0.count * 3);
      for (let i = 0; i < sp0.count; i++) {
        const x = sp0.getX(i), y = sp0.getY(i), z = sp0.getZ(i), d = Math.hypot(x, y - 0.5, z + 1.55), k = 1 / (1 + (d / 1.5) * (d / 1.5)), b = (0.22 + 0.95 * k) * (1 - 0.5 * (y / 2.2));
        sc0[i * 3] = 1.0 * b; sc0[i * 3 + 1] = 0.74 * b; sc0[i * 3 + 2] = 0.46 * b;
      }
      shellG.setAttribute('color', new THREE.BufferAttribute(sc0, 3));
      I.add(new THREE.Mesh(shellG, new THREE.MeshBasicMaterial({ map: warm, vertexColors: true, side: THREE.BackSide })));   // Innenwand aus Eisblöcken, vom Ofen warm angeleuchtet
      const plankF = canvasTex(256, (g, w) => { for (let i = 0; i < 8; i++) { const t = 0.85 + ((i * 37) % 10) / 40; g.fillStyle = 'rgb(' + Math.round(160 * t) + ',' + Math.round(108 * t) + ',' + Math.round(62 * t) + ')'; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(40,22,8,.55)'; g.fillRect(0, i * 32, w, 2); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(70,40,15,.25)'; g.fillRect(((i * 53 + k * 71) % w), i * 32 + 6 + k * 4, 30 + k * 12, 1.5); } } });
      const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshLambertMaterial({ map: plankF, color: 0xd8b088 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; I.add(floor);
      const rugTex = canvasTex(256, (g, w) => { g.fillStyle = '#c9a98a'; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 7); g.fill(); g.fillStyle = '#f3e8d4'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 10, 0, 7); g.fill(); let sd = 3; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 900; i++) { const a = rn() * 6.283, r = Math.sqrt(rn()) * (w / 2 - 14); g.strokeStyle = rn() > 0.5 ? 'rgba(255,255,255,.55)' : 'rgba(170,140,110,.35)'; g.lineWidth = 2; g.beginPath(); const x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, d = rn() * 6.283; g.moveTo(x, y); g.lineTo(x + Math.cos(d) * 7, y + Math.sin(d) * 7); g.stroke(); } });
      const rug = new THREE.Mesh(new THREE.CircleGeometry(1.45, 48), new THREE.MeshLambertMaterial({ map: rugTex, color: 0xffd9a8 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.035, -0.15); I.add(rug);
      // Gemütliches Sofa mit Karodecke und Kissen; der Hase kuschelt darauf
      const tartan = canvasTex(128, (g, w) => { g.fillStyle = '#b0302f'; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(20,70,45,.75)'; for (const p of [18, 82]) { g.fillRect(p, 0, 20, w); g.fillRect(0, p, w, 20); } g.fillStyle = 'rgba(245,235,210,.7)'; for (const p of [58, 122]) { g.fillRect(p, 0, 3, w); g.fillRect(0, p, w, 3); } g.fillStyle = 'rgba(20,20,30,.35)'; g.fillRect(48, 0, 6, w); g.fillRect(0, 48, w, 6); });
      const sofa = new THREE.Group(); sofa.position.set(1.12, 0, -0.95); sofa.rotation.y = -1.76; I.add(sofa);   // steht an der rechten Wand und schaut zum Ofen (L-förmige Anordnung statt alles in einer Reihe)
      const fab = lambert(0xd9c3a0), fabD = lambert(0xc6ac86);
      sofa.add(box(1.15, 0.2, 0.64, lambert(0x6a4a30), 0, 0.12, 0)); sofa.add(box(1.0, 0.15, 0.5, fab, 0, 0.29, 0.04)); sofa.add(box(1.15, 0.42, 0.14, fabD, 0, 0.46, -0.28));
      for (const sx of [-1, 1]) sofa.add(box(0.14, 0.3, 0.62, fabD, sx * 0.56, 0.33, 0));
      const th = box(0.66, 0.03, 0.5, new THREE.MeshLambertMaterial({ map: tartan }), 0.18, 0.375, 0.06); th.rotation.y = -0.08; sofa.add(th);
      const thf = box(0.6, 0.3, 0.03, new THREE.MeshLambertMaterial({ map: tartan }), 0.2, 0.22, 0.32); thf.rotation.x = -0.12; sofa.add(thf);
      for (const [px, pc, pr] of [[-0.42, 0xc23b3b, 0.25], [-0.2, 0xf3ead6, -0.2], [0.42, 0x2f7a5a, -0.3]]) { const pl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), lambert(pc)); pl.scale.set(1.15, 0.9, 0.5); pl.position.set(px, 0.54, -0.16); pl.rotation.z = pr; sofa.add(pl); }
      if (hasModel('rabbit')) { const rb = buildRabbit(); rb.position.set(-0.22, 0.38, 0.06); rb.rotation.y = 0.3; rb.scale.setScalar(0.9); if (rb.userData.parts && rb.userData.parts.head) rb.userData.parts.head.rotation.x = 0.5; rb.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshLambertMaterial) { o.material = o.material.clone(); o.material.vertexColors = false; o.material.color.set(o.material.name === 'nose' ? 0xe9a9a9 : 0xfff1de); o.material.needsUpdate = true; } }); sofa.add(rb); }   // hell und flauschig statt grau
      // Tisch aus Baumstumpf: zwei Becher Kakao mit Sahne, Plätzchen
      const tab = new THREE.Group(); tab.position.set(0.12, 0, -0.95); I.add(tab);
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.42, 14), lambert(0x7a5230)); stump.position.y = 0.21; tab.add(stump);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14), lambert(0xb58a52)); top.position.y = 0.44; tab.add(top);
      const steam = [];
      for (const [mx, mz] of [[-0.1, 0.05], [0.14, -0.08]]) {
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.12, 12), lambert(0xf3ead6)); mug.position.set(mx, 0.52, mz); tab.add(mug);
        const co = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.01, 12), lambert(0x5a3320)); co.position.set(mx, 0.58, mz); tab.add(co);
        const cr = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), lambert(0xffffff)); cr.scale.y = 0.6; cr.position.set(mx, 0.6, mz); tab.add(cr);
        for (let k = 0; k < 3; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); sp.userData = { x: mx, z: mz, ph: k / 3 }; tab.add(sp); steam.push(sp); }
      }
      for (let k = 0; k < 4; k++) { const ck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 10), lambert(k % 2 ? 0xc98a4a : 0xe0b070)); ck.position.set(-0.12 + k * 0.09, 0.465 + (k > 2 ? 0.014 : 0), 0.2 - (k % 2) * 0.05); tab.add(ck); }
      // Mini-Tannenbaum mit Lichtern und Stern, Geschenke daneben
      const tr = new THREE.Group(); tr.position.set(-1.55, 0, -0.35); tr.scale.setScalar(0.88); I.add(tr);
      const trunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 8), lambert(0x6a4326)); trunk2.position.y = 0.1; tr.add(trunk2);
      [[0.36, 0.5, 0.38], [0.28, 0.42, 0.68], [0.19, 0.36, 0.95]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), lambert(0x2a7a52)); c.position.y = y; tr.add(c); const sn = new THREE.Mesh(new THREE.ConeGeometry(r * 0.7, h * 0.4, 12), lambert(0xffffff)); sn.position.y = y + h * 0.28; tr.add(sn); });
      const tstar = new THREE.Mesh(starGeometry(0.1, 0.045, 0.05), new THREE.MeshBasicMaterial({ color: hot(0xffd24a, 1.8) })); tstar.position.y = 1.2; tr.add(tstar);
      const tl = []; for (let k = 0; k < 9; k++) { const a = k * 2.4, y = 0.4 + (k / 9) * 0.6, r = 0.32 * (1 - (y - 0.3) / 1.0) + 0.04; const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: hot(BULB_COLORS[k % 5], 2.0) })); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); tr.add(b); tl.push(b); }
      for (const [gx, gz, gc, sz] of [[-1.2, 0.32, 0xc23b3b, 0.22], [-1.0, 0.58, 0x3a6fd4, 0.17], [-1.72, 0.48, 0x2f9e66, 0.2]]) { const g1 = box(sz, sz * 0.9, sz, lambert(gc), gx, sz * 0.45, gz); g1.rotation.y = gx * 2; I.add(g1); const g2 = box(sz * 1.02, sz * 0.14, sz * 0.2, lambert(0xffd25a), gx, sz * 0.5, gz); g2.rotation.y = gx * 2; I.add(g2); }
      // Kleiner Holzofen an der Rückwand: Eisenkorpus, glühende Klappe, Ofenrohr durchs Dach, Kessel, Holzstapel
      const hearth = new THREE.Group(); hearth.position.set(-0.92, 0, -1.3); hearth.rotation.y = 0.75; I.add(hearth);
      const st = new THREE.Group(); hearth.add(st);
      const iron = lambert(0x2b2b33), ironL = lambert(0x3d3d48);
      for (const [lx, lz] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) st.add(box(0.06, 0.16, 0.06, iron, lx, 0.08, lz));
      st.add(box(0.56, 0.5, 0.42, iron, 0, 0.41, 0)); st.add(box(0.62, 0.05, 0.48, ironL, 0, 0.69, 0)); st.add(box(0.6, 0.04, 0.46, ironL, 0, 0.17, 0));
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.24), new THREE.MeshBasicMaterial({ color: hot(0xff8a2a, 1.9) })); door.position.set(0, 0.42, 0.215); st.add(door);
      for (const bx of [-0.1, 0, 0.1]) st.add(box(0.018, 0.25, 0.02, iron, bx, 0.42, 0.222));
      st.add(box(0.34, 0.02, 0.02, iron, 0, 0.42, 0.224)); st.add(box(0.04, 0.05, 0.03, lambert(0xc9a24a), 0.22, 0.48, 0.215));
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 12), iron); pipe.position.set(0, 1.12, -0.05); st.add(pipe); st.add(box(0.2, 0.04, 0.2, ironL, 0, 1.0, -0.05).translateY(0));
      const kettle = new THREE.Group(); kettle.position.set(-0.13, 0.72, 0.02); st.add(kettle);
      const kb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), lambert(0x8a8f9c)); kb.scale.y = 0.85; kb.position.y = 0.09; kettle.add(kb);
      const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.08, 10), lambert(0x8a8f9c)); kn.position.y = 0.2; kettle.add(kn);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.12, 6), lambert(0x8a8f9c)); sp.position.set(0.12, 0.13, 0); sp.rotation.z = -0.8; kettle.add(sp);
      const hd = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 12, Math.PI), lambert(0x2b2b33)); hd.position.y = 0.17; kettle.add(hd);
      for (let k = 0; k < 3; k++) { const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); sm.userData = { x: -0.13 + 0.12 * 0.9, z: 0.02, ph: k / 3 + 0.1, y0: 0.9 }; st.add(sm); steam.push(sm); }
      const fglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); fglow.scale.set(1.6, 1.3, 1); fglow.position.set(0, 0.42, 0.45); st.add(fglow);
      const fpool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.0), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xff8a3a, 0.9), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); fpool.rotation.x = -Math.PI / 2; fpool.position.set(0, 0.05, 0.55); st.add(fpool);
      const wood = new THREE.Group(); wood.position.set(0.66, 0, -0.05); hearth.add(wood);
      [[0, 0.07, 3], [0.15, 0.07, 3], [-0.15, 0.07, 3], [0.075, 0.2, 2], [-0.075, 0.2, 2], [0, 0.32, 1]].forEach(([lx, ly, n], i) => { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 8), lambert(i % 2 ? 0x8a5a33 : 0x7a4f2c)); lg.rotation.z = Math.PI / 2; lg.position.set(0, ly, lx * 1.6); wood.add(lg); const en = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), lambert(0xe0c08a)); en.rotation.y = Math.PI / 2; en.position.set(0.212, ly, lx * 1.6); wood.add(en); });
      // Bord hinter dem Ofenrohr: Strümpfe, Kerzen im Glas, Tannengirlande mit warmen Lichtern
      const HS = new THREE.Group(); HS.position.set(0, 0, 1.55); hearth.add(HS);
      const shelf = box(1.1, 0.07, 0.2, lambert(0x7a5230), 0, 1.02, -1.74); HS.add(shelf);
      const sock = (x, c) => { const g = new THREE.Group(); g.position.set(x, 0.98, -1.6); const cc = lambert(c); g.add(box(0.11, 0.24, 0.04, cc, 0, -0.12, 0)); g.add(box(0.17, 0.08, 0.04, cc, 0.03, -0.26, 0)); g.add(box(0.14, 0.05, 0.05, lambert(0xfaf5ea), 0, -0.01, 0)); HS.add(g); };
      sock(-0.44, 0xc23b3b); sock(-0.27, 0x2f7a5a); sock(0.27, 0xc23b3b); sock(0.44, 0x2f7a5a);
      const cglow = [];
      for (const cx of [-0.42, 0.2, 0.42]) {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), new THREE.MeshBasicMaterial({ color: 0xf5d7a0, transparent: true, opacity: 0.45 })); jar.position.set(cx, 1.1, -1.74); HS.add(jar);
        const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 8), lambert(0xfaf5ea)); cd.position.set(cx, 1.09, -1.74); HS.add(cd);
        const fm = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), new THREE.MeshBasicMaterial({ color: hot(0xffc040, 2.2) })); fm.scale.y = 1.6; fm.position.set(cx, 1.17, -1.74); HS.add(fm);
        const cg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb040, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); cg.scale.set(0.5, 0.5, 1); cg.position.set(cx, 1.17, -1.72); HS.add(cg); cglow.push(cg);
      }
      for (let i = 0; i < 16; i++) { const x = -0.5 + i * 0.067; const gp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), lambert(i % 3 ? 0x2a7a52 : 0x1f6b45)); gp.scale.set(1.2, 0.9, 1); gp.position.set(x, 1.09, -1.64 + Math.sin(i) * 0.01); HS.add(gp);
        if (i % 3 === 1) { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), new THREE.MeshBasicMaterial({ color: hot(0xffd890, 2.0) })); bl.position.set(x, 1.13, -1.58); HS.add(bl); }
        if (i % 4 === 2) { const bb = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), basic(0xe5484d)); bb.position.set(x + 0.03, 1.07, -1.58); HS.add(bb); } }
      // Bilderrahmen an der Wand, gestrickter Pouf am Ofen, Bücherstapel am Sofa
      const frame = (a, e, draw) => { const R = 2.12, g = new THREE.Group(); g.position.set(R * Math.cos(e) * Math.sin(a), R * Math.sin(e), -R * Math.cos(e) * Math.cos(a)); g.lookAt(0, g.position.y, 0.2); I.add(g);   // nur drehen, nicht kippen: Bilder hängen gerade
        g.add(box(0.46, 0.36, 0.04, lambert(0x6a4326), 0, 0, 0)); const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.28), new THREE.MeshBasicMaterial({ map: canvasTex(128, draw), color: hot(0xffe2c0, 0.95) })); pic.position.z = 0.025; g.add(pic); };
      frame(0.84, 0.62, (g, w) => { g.fillStyle = '#1d2a5c'; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; for (let i = 0; i < 14; i++) g.fillRect((i * 37) % w, (i * 53) % 70, 2, 2); g.fillStyle = '#f4f1e8'; g.fillRect(0, 96, w, 40); g.fillStyle = '#2a7a52'; g.beginPath(); g.moveTo(64, 30); g.lineTo(84, 100); g.lineTo(44, 100); g.fill(); g.fillStyle = '#c28a50'; g.fillRect(96, 78, 22, 22); g.fillStyle = '#ffd25a'; g.fillRect(103, 86, 6, 6); });
      frame(0.15, 0.62, (g, w) => { g.fillStyle = '#f3e3c4'; g.fillRect(0, 0, w, w); g.fillStyle = '#c23b3b'; g.font = 'bold 84px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('\u2665', w / 2, 52); g.fillStyle = '#6a4326'; g.font = 'bold 22px Georgia, serif'; g.fillText('Zuhause', w / 2, 104); });
      frame(-1.45, 0.95, (g, w) => { g.fillStyle = '#e8d6b0'; g.fillRect(0, 0, w, w); g.fillStyle = '#2a7a52'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(30 + i * 17, 70 - Math.abs(i - 2) * 8, 6, 22, (i - 2) * 0.4, 0, 7); g.fill(); } g.fillStyle = '#c23b3b'; for (const [x, y] of [[44, 78], [70, 80], [58, 70]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } });
      const pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.26, 16), new THREE.MeshLambertMaterial({ map: canvasTex(64, (g, w) => { g.fillStyle = '#e9dcc4'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(150,110,80,.6)'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 8 + 4, 0); g.lineTo(i * 8 + 4, w); g.stroke(); } }), color: 0xfff0d8 })); pouf.position.set(-0.45, 0.15, -0.65); I.add(pouf);
      const bk = [[0xc23b3b, 0.3, 0.05], [0x2f7a5a, 0.26, 0.05], [0xe5b040, 0.22, 0.045]]; let by = 0.04; bk.forEach(([c, w2, h2], i) => { const bb = box(w2, h2, 0.2, lambert(c), 0.55, by + h2 / 2, -1.62 + i * 0.01); bb.rotation.y = 0.3 + i * 0.25; I.add(bb); by += h2; });
      const lan = new THREE.Group(); lan.position.set(0, 1.55, -0.2); I.add(lan);
      const chain2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 5), lambert(0x2a2a33)); chain2.position.y = 0.5; lan.add(chain2);
      lan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.2, 8), new THREE.MeshBasicMaterial({ color: hot(0xffc870, 1.9) })));
      const lcap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.08, 8), lambert(0x2a2a33)); lcap.position.y = 0.14; lan.add(lcap);
      const lglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); lglow.scale.set(2.2, 2.2, 1); lan.add(lglow);
      const gl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a50, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); gl2.scale.set(4.5, 3, 1); gl2.position.set(0.5, 0.5, -0.4); I.add(gl2);
      I.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshLambertMaterial) { o.material = o.material.clone(); o.material.emissive.set(0x70431f); } });
      iglooPeek.group = I;
      iglooPeek.update = (t) => {
        cglow.forEach((c, i) => { c.material.opacity = 0.62 + Math.sin(t * 9 + i * 2) * 0.1 + Math.sin(t * 21 + i) * 0.06; });
        const fk = 1 + Math.sin(t * 11) * 0.1 + Math.sin(t * 29) * 0.06; fglow.material.opacity = 0.7 * fk; fpool.material.opacity = 0.5 * fk; door.material.color.copy(hot(0xff8a2a, 1.7 + (fk - 1) * 3));
        lglow.material.opacity = 0.7 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.05; lan.rotation.z = Math.sin(t * 0.8) * 0.03;
        tl.forEach((b, i) => b.scale.setScalar(0.8 + 0.4 * Math.sin(t * 4 + i))); tstar.rotation.y = t;
        for (const sp of steam) { const ph = (t * 0.35 + sp.userData.ph) % 1; sp.position.set(sp.userData.x + Math.sin(t * 2 + ph * 6) * 0.015, (sp.userData.y0 || 0.64) + ph * 0.35, sp.userData.z); sp.scale.setScalar(0.07 + ph * 0.13); sp.material.opacity = (1 - ph) * 0.45; }
      };
    }
    extraBlockers.push({ x: ig.x, z: ig.z, r: 2.5 }); keepClear.push({ x: ig.x, z: ig.z, r: 5.2 });
    const frontX = ig.x + igl.getWorldDirection(new THREE.Vector3()).x * 4.3, frontZ = ig.z + igl.getWorldDirection(new THREE.Vector3()).z * 4.3;
    iglooPeek.front = { x: frontX, z: frontZ };
    things.push({ x: frontX, z: frontZ, see: { x: ig.x, z: ig.z }, w: 2.5, r: 3.2, label: '🏠 In das Iglu schauen', action: () => startPeek() });

    // Bauplatz: drei Schneebälle, Hut, Schal, Karotte
    const bs = findClearing(12, 40, avoid().concat([{ x: ig.x, z: ig.z, r: 7 }]), 3.4), bg = new THREE.Group(); bg.position.set(bs.x, heightAt(bs.x, bs.z), bs.z); scene.add(bg);
    const sm = lambert(0xffffff);
    const mk = (r, y) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), sm); m.position.y = y; m.scale.setScalar(0.001); bg.add(m); return m; };
    const b1 = mk(0.62, 0.6), b2 = mk(0.45, 1.5), b3 = mk(0.32, 2.1);
    // Hut: Krempe (y - 0.15) oberhalb der Augen (2.18) auf dem Scheitel
    const hat = new THREE.Group(); hat.position.y = 2.5; hat.visible = false; hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12), lambert(0x1c1c24))); const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 14), lambert(0x1c1c24)); hb.position.y = -0.15; hat.add(hb); bg.add(hat);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6), lambert(0xff7a1a)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.1, 0.4); nose.visible = false; bg.add(nose);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 16), lambert(0xe5484d)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.85; scarf.visible = false; bg.add(scarf);
    const eyes = [-1, 1].map((k) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), basic(0x111111)); e.position.set(k * 0.11, 2.18, 0.29); e.visible = false; bg.add(e); return e; });
    // Material liegt bereit: Schlitten mit Hut, Schal und Karotte
    const kit = new THREE.Group(); kit.position.set(1.4, 0, 0.3); bg.add(kit);
    kit.add(box(0.9, 0.06, 0.45, lambert(0x8a5a2a), 0, 0.12, 0)); const khat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 10), lambert(0x1c1c24)); khat.position.set(-0.2, 0.25, 0); kit.add(khat);
    const kscarf = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 12), lambert(0xe5484d)); kscarf.rotation.x = Math.PI / 2; kscarf.position.set(0.1, 0.18, 0); kit.add(kscarf);
    const kn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 6), lambert(0xff7a1a)); kn.rotation.z = Math.PI / 2; kn.position.set(0.3, 0.17, 0.1); kit.add(kn);
    for (const [r, x, z] of [[0.3, -0.8, 0.5], [0.22, -1.2, -0.2]]) { const pile = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), sm); pile.position.set(x, r * 0.7, z); pile.scale.y = 0.8; bg.add(pile); }
    snowmanBuild.parts = [b1, b2, b3, hat, nose, scarf, ...eyes]; snowmanBuild.kit = kit; snowmanBuild.group = bg;
    extraBlockers.push({ x: bs.x, z: bs.z, r: 0.9 }); keepClear.push({ x: bs.x, z: bs.z, r: 3.5 });
    const snowThing = { x: bs.x, z: bs.z, r: 3.4, w: 1.0, label: '⛄ Schneemann bauen', action: () => buildSnowmanStep() };
    things.push(snowThing); snowmanBuild.thing = snowThing;
    snowmanBuild.at = { x: bs.x, z: bs.z }; snowmanBuild.ig = { x: ig.x, z: ig.z };
  }
  function setSnowmanStage(n, instant) {
    // n = Schritt 0..5 (snowman.js); snowmanBuild.stage bleibt die alte Zählung 0..3 für Server, Album und Goldenes Buch
    snowmanBuild.step = n; snowmanBuild.stage = snowmanStage(n); const P = snowmanBuild.parts;
    [P[0], P[1], P[2]].forEach((m, i) => { m.userData.grow = i < n ? 1 : 0; if (instant) m.scale.setScalar(i < n ? 1 : 0.001); });
    P.slice(3).forEach((m) => { m.visible = n >= 4; }); P[3].visible = n >= 5; snowmanBuild.kit.visible = n < 5;   // Nase, Schal, Augen ab Schritt 4, Hut erst im letzten
    snowmanBuild.thing.label = snowmanLabel(n);
    if (!instant) saveSnowmanStep(n);
  }
  const tpFocus = (o, kind, q) => tp.focus(o, kind, q);   // Figur von hinten: Kamera schwenkt zur Seite, Hand ans Tier (thirdperson.js)
  const snowSpot = { x: 0, y: 0, z: 0 };
  function buildSnowmanStep() {
    const fertig = snowmanBuild.step >= SNOWMAN_STEPS, hoch = fertig ? 1.2 : Math.min(1.35, 0.5 + snowmanBuild.step * 0.3); Object.assign(snowSpot, snowmanBuild.at, { y: hoch }); tpFocus(snowSpot, 'pet', { body: fertig || snowmanBuild.step ? [0.5, 0.5, 0, 0] : [0.35, 0.35, 0, 0], dur: fertig ? 2.6 : 1.3, ...(snowmanBuild.step >= 2 ? { up: 0.3, d: 3.7 } : {}) });
    if (fertig) { opts.onThing?.('snowman-done', snowmanBuild.name); puff(new THREE.Vector3(snowmanBuild.at.x, 2.0, snowmanBuild.at.z), 6); return; }
    setSnowmanStage(snowmanBuild.step + 1); puff(new THREE.Vector3(snowmanBuild.at.x, 0.6 + Math.min(snowmanBuild.step, 4) * 0.45, snowmanBuild.at.z), 10); audio?.step?.(0.6);
    const fin = snowmanBuild.step >= SNOWMAN_STEPS;
    if (fin) snowmanBuild.name = pick(['Olaf', 'Frosti', 'Schneeflöckchen', 'Herr Eisbein', 'Karotte']);
    opts.onThing?.('snowman-step', { stage: snowmanBuild.stage, step: snowmanBuild.step, name: fin ? snowmanBuild.name : null });
    if (fin) opts.onThing?.('snowman-ready', snowmanBuild.name);
  }
  { const srv = opts.progress?.snowman; snowmanBuild.name = srv?.name || 'Frosti'; setSnowmanStage(loadSnowmanStep(srv?.stage || 0), true); }   // Altstand ("snowman") und Serverstufe zählen mit

  // ---- Tannenbaum-Wäldchen am Dorfrand: Weihnachtsbaum selbst schlagen (Axt oder Handsäge), danach steht er geschmückt auf dem Dorfplatz ----
  // Muss vor der Baum-Schleife stehen: reserviert seine Fläche per keepClear und setzt eigene junge Tannen (Kollision in treeObs).
  // Christbaumschmuck zum Selberschmücken: max = wie oft je Baum (Kugeln, Zuckerstangen, Lebkuchen kommen rundenweise dazu); die Gurke gibt es im ganzen Dorf nur einmal
  const DECOR = [{ id: 'balls', name: 'Kugeln', em: '🔴', max: 3, verb: 'anhängen' }, { id: 'lights', name: 'Lichterkette', em: '💡', max: 1, verb: 'anbringen' }, { id: 'tinsel', name: 'Lametta', em: '✨', max: 1, verb: 'aufhängen' },
    { id: 'top', name: 'Christbaumspitze', em: '🔺', max: 1, verb: 'aufsetzen' }, { id: 'canes', name: 'Zuckerstangen', em: '🍭', max: 2, verb: 'anhängen' }, { id: 'ginger', name: 'Lebkuchenmännchen', em: '🍪', max: 2, verb: 'anhängen' },
    { id: 'pickle', name: 'Weihnachtsgurke', em: '🥒', max: 1, verb: 'verstecken' }], DEC = Object.fromEntries(DECOR.map((D) => [D.id, D]));
  const grove = { x: 0, z: 0, a: 0, ux: 1, uz: 0, spots: [], tool: null, chop: null, hold: false, n: 0, nAxe: 0, nSaw: 0, slots: [], fade: null, dip: 0, hand: null, held: {}, rack: {}, things: {}, chips: [], chipI: 0, item: null, pickle: -1, wood: 0 };
  {
    let gs = 4711; const grnd = () => { gs = (gs * 16807) % 2147483647; return gs / 2147483647; };   // eigener Zufall: verändert den Zufallsstrom der Welt nicht
    const GR = 41, rideA = Math.atan2(pond.z, pond.x) + Math.PI, avoid = [...blockers, ...extraBlockers];
    let best = { s: -1e9, a: 0 };
    for (let a = 0; a < 6.283; a += 0.02) {   // Richtung: freie Sichtachse vom Dorf (kein Haus nah am Strahl), Abstand zu Teich, Iglu, Bauplatz, Feuer, Stand und Haltestelle
      const ca = Math.cos(a), sa = Math.sin(a), gx = ca * GR, gz = sa * GR; let ray = 99, c = 99;
      for (const hp of houseObstacles) { const t = hp.x * ca + hp.z * sa; if (t > 9 && t < 35) ray = Math.min(ray, Math.abs(hp.x * sa - hp.z * ca)); c = Math.min(c, Math.hypot(hp.x - gx, hp.z - gz) - 10); }
      for (const v of avoid) c = Math.min(c, Math.hypot(v.x - gx, v.z - gz) - v.r - 9);
      c = Math.min(c, pondSd(gx, gz) - 11, Math.abs(Math.atan2(Math.sin(a - rideA), Math.cos(a - rideA))) * 27 - 9);
      const s = Math.min(ray, 5) * 1.6 + Math.min(c, 3);
      if (s > best.s) best = { s, a };
    }
    const ux = Math.cos(best.a), uz = Math.sin(best.a), vx = -uz, vz = ux, cx = ux * GR, cz = uz * GR;
    Object.assign(grove, { a: best.a, ux, uz, x: cx, z: cz });
    const at = (u, v) => ({ x: cx + ux * u + vx * v, z: cz + uz * u + vz * v });   // u = radial nach außen, v = seitlich
    keepClear.push({ x: cx, z: cz, r: 8.6 }); blockers.push({ x: cx + ux * 1.5, z: cz + uz * 1.5, r: 6.2 });   // keine Waldbäume/Felsen; Dorfbewohner laufen außen herum
    { const p0 = at(-GR + ROADS[2] + 1.5, 0), p1 = at(-6.2, 0); scene.add(villageStrip(p0.x, p0.z, p1.x, p1.z, 1.6, { fadeStart: 1.4, fadeEnd: 2.2 })); pathSegs.push({ ax: p0.x, az: p0.z, bx: p1.x, bz: p1.z, hw: 0.8 });   // Trampelpfad vom äußeren Ringweg
      for (let u = -GR + ROADS[2] + 1.5; u < -6; u += 2.2) { const q = at(u, 0); keepClear.push({ x: q.x, z: q.z, r: u < -GR + ROADS[2] + 3 ? 2.3 : 1.7 }); } }
    // junge Tannen auf versetztem Raster innerhalb einer Ellipse; vorn bleibt eine Lichtung für Schild und Werkzeugständer
    for (let row = 0; row < 4; row++) for (let col = -3; col <= 3; col++) {
      const u = -2.4 + row * 2.4 + (grnd() - 0.5) * 0.6, v = col * 2.4 + (row % 2 ? 1.2 : 0) + (grnd() - 0.5) * 0.6;
      if ((u / 6.2) ** 2 + (v / 6.6) ** 2 > 1 || (u < -1.2 && Math.abs(v) > 4.5)) continue;
      const p = at(u, v), side = grnd() * 6.283, h = 1.5 + grnd() * 1.1;
      const sp = { i: grove.spots.length, base: p, alt: { x: p.x + Math.cos(side) * 0.5, z: p.z + Math.sin(side) * 0.5 }, side: 0, h, w: 0.9 + grnd() * 0.25, rot: grnd() * 6, g: 1, hp: 0, state: 'tree', root: null, pivot: null, tree: null, stump: null, obs: null, thing: null, shake: 0, fall: null, cutAt: 0 };
      grove.spots.push(sp);
    }
    // Stumpf: Rinde, helle Schnittfläche mit Jahresringen, Schneekragen (geteilte Geometrien)
    const ringTex = canvasTex(64, (g, w) => { g.fillStyle = '#e6c996'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(140,90,40,.55)'; g.lineWidth = 1.5; for (let r = 4; r < w / 2; r += 4.5) { g.beginPath(); g.arc(w / 2 + 1, w / 2, r, 0, 7); g.stroke(); } g.fillStyle = '#8a5a2a'; g.beginPath(); g.arc(w / 2 + 1, w / 2, 2.5, 0, 7); g.fill(); });
    const SG = { bark: new THREE.CylinderGeometry(0.075, 0.095, 0.2, 9).translate(0, 0.1, 0), top: new THREE.CircleGeometry(0.074, 16).rotateX(-Math.PI / 2).translate(0, 0.202, 0), snow: new THREE.TorusGeometry(0.11, 0.045, 5, 14).rotateX(Math.PI / 2).scale(1, 0.6, 1) };
    const SM = { bark: lambert(0x5e3b20), top: lambert(0xffffff, { map: ringTex }) };
    grove.makeStump = () => { const s = new THREE.Group(); s.add(new THREE.Mesh(SG.bark, SM.bark), new THREE.Mesh(SG.top, SM.top), new THREE.Mesh(SG.snow, POWDER)); s.visible = false; scene.add(s); return s; };
    grove.newTree = (sp) => {   // (neue) Tanne an der aktuellen Stelle des Platzes aufbauen
      const p = sp.side ? sp.alt : sp.base, root = new THREE.Group(), pivot = new THREE.Group(), tree = buildFir(grnd);
      root.position.set(p.x, heightAt(p.x, p.z), p.z); pivot.position.y = 0.2; tree.position.y = -0.2; tree.rotation.y = sp.rot + sp.side; pivot.add(tree); root.add(pivot); scene.add(root);
      Object.assign(sp, { root, pivot, tree, state: 'tree', hp: 0, fall: null, pos: p });
      if (!sp.obs) { sp.obs = { x: p.x, z: p.z, r: 0 }; treeObs.push(sp.obs); }
      sp.obs.x = p.x; sp.obs.z = p.z; grove.sizeTree(sp);
    };
    grove.sizeTree = (sp) => { const k = (0.22 + 0.78 * sp.g) * sp.h / FIR_H; sp.root.scale.set(k * sp.w, k, k * sp.w); sp.obs.r = sp.state === 'tree' ? 0.3 + 0.25 * sp.g : 0.24; };
    let saved = null; try { saved = JSON.parse(localStorage.getItem('grove') || 'null'); } catch { /* egal */ }
    if (saved) { grove.n = saved.n | 0; grove.nAxe = saved.axe | 0; grove.nSaw = saved.saw | 0; }
    for (const sp of grove.spots) {
      const s = saved?.s?.[sp.i];   // [Wuchs, Seite, Stumpf]: beim Neuladen sind geschlagene Bäume ein halbes Stück nachgewachsen, Stümpfe bleiben
      if (s) { sp.g = Math.min(1, (+s[0] || 0) + 0.5); if (sp.g < 1) sp.cutAt = 1; sp.side = s[1] ? 1 : 0; if (s[2]) { const q = sp.side ? sp.base : sp.alt; sp.stump = grove.makeStump(); sp.stump.position.set(q.x, heightAt(q.x, q.z), q.z); sp.stump.scale.setScalar(s[2]); sp.stump.visible = true; sp.stumpK = s[2]; } }
      grove.newTree(sp);
      sp.thing = { x: sp.pos.x, z: sp.pos.z, r: 1.75, w: 1.2, lock: 'grove', label: '🌲 Baum fällen', action: () => groveSpotAction(sp) }; things.push(sp.thing);
    }
    // Schneehügel zwischen den Bäumchen
    { const N = 22, mound = heapField(2, N), o = new THREE.Object3D(); let k = 0;
      for (let t = 0; t < 120 && k < N; t++) { const u = -3 + grnd() * 9.5, v = (grnd() - 0.5) * 13, p = at(u, v); if ((u / 7) ** 2 + (v / 7.4) ** 2 > 1 || grove.spots.some((sp) => Math.hypot(sp.base.x - p.x, sp.base.z - p.z) < 0.9)) continue; const s = 0.35 + grnd() * 0.5; o.position.set(p.x, -0.015, p.z); o.rotation.y = grnd() * 6; o.scale.set(s * 1.9, s * 0.45, s * 1.3); o.updateMatrix(); mound.setMatrixAt(k++, o.matrix); }
      mound.count = k; scene.add(mound); winter?.swap(mound,null); }
    // Holzschild "Weihnachtsbäume – selbst schlagen" an der Lichtung, zum Dorf gewandt
    { const sp = at(-5.2, -2.3), sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z); sg.lookAt(0, 0, 0); scene.add(sg); grove.signG = sg; grove.signP = { x: sp.x, z: sp.z };
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d'); paintWood(g, 1024, 512);
      const txt = (s, y, size, col, font = 'bold') => { g.textAlign = 'center'; g.font = `${font} ${size}px Georgia, serif`; g.fillStyle = 'rgba(30,14,4,0.7)'; g.fillText(s, 516, y + 4); g.fillStyle = col; g.fillText(s, 512, y); };
      const fir = (x, y, s) => { g.fillStyle = '#2f8a5a'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x, y - s * (1 - i * 0.28)); g.lineTo(x + s * (0.55 - i * 0.1), y - s * (0.35 - i * 0.28) + s * 0.25); g.lineTo(x - s * (0.55 - i * 0.1), y - s * (0.35 - i * 0.28) + s * 0.25); g.fill(); } g.fillStyle = '#6a4326'; g.fillRect(x - s * 0.07, y + s * 0.22, s * 0.14, s * 0.18); };
      txt('Weihnachtsbäume', 185, 98, '#fbeccb'); txt('– selbst schlagen –', 330, 76, '#ffd25a', 'italic bold'); txt('Axt oder Säge am Hackklotz', 440, 46, '#fbeccb', '');
      fir(105, 330, 110); fir(919, 330, 110);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const face = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45 }), dark = lambert(0x4a2c14);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.06), [dark, dark, dark, dark, face, face]); board.position.y = 1.45; sg.add(perMaterial(board));
      for (const k of [-1, 1]) { sg.add(box(0.12, 1.95, 0.12, dark, k * 0.72, 0.97, -0.07)); sg.add(box(0.16, 0.06, 0.16, POWDER, k * 0.72, 1.97, -0.07)); }
      sg.add(box(1.72, 0.07, 0.18, POWDER, 0, 1.88, 0));
      extraBlockers.push({ x: sp.x, z: sp.z, r: 0.75, lock: 'grove' }); }
    // Werkzeugständer: Hackklotz mit eingeschlagener Axt, daneben ein Holzgestell mit der Handsäge und einer kleinen Laterne
    const blockP = at(-4.7, 1.7), rackP = at(-4.4, 3.5), wood = lambert(0x6a4326), dark = lambert(0x4a2c14);
    const tools = hasModel('tools') ? instance('tools') : null;
    grove.toolMesh = (n) => {   // in Blender modelliert (assets/blender/tools.py); Rückfall: einfache Formen
      const src = tools && tools.getObjectByName(n); if (src) { const m = src.clone(true); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); return m; }
      const g = new THREE.Group(), steel = lambert(0xb8c0c8), hw = lambert(0x9a6434);
      if (n === 'axe') { g.add(box(0.035, 0.78, 0.035, hw, 0, 0.39, 0)); g.add(box(0.04, 0.12, 0.2, steel, 0, 0.68, 0.07)); }
      else { g.add(box(0.004, 0.1, 0.52, steel, 0, -0.01, 0.32)); g.add(box(0.05, 0.15, 0.12, hw, 0, 0, 0)); }
      return g;
    };
    { const bg = new THREE.Group(); bg.position.set(blockP.x, 0, blockP.z); bg.lookAt(0, 0, 0); scene.add(bg); grove.blockG = bg;
      const blk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.55, 14), lambert(0x6e4a2a)); blk.position.y = 0.275; bg.add(blk);
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.335, 20), lambert(0xffffff, { map: ringTex })); top.rotation.x = -Math.PI / 2; top.position.y = 0.552; bg.add(top);
      for (let i = 0; i < 3; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8), i % 2 ? wood : dark); lg.rotation.z = Math.PI / 2; lg.position.set(-0.05 + i * 0.02, 0.09 + (i === 2 ? 0.16 : 0), -0.55 + (i === 2 ? -0.09 : i * -0.19)); lg.rotation.y = 0.2; bg.add(lg); }   // ein paar Scheite daneben
      const ax = grove.toolMesh('axe'); ax.rotation.set(2.094, Math.PI, 0, 'YXZ'); ax.position.set(0, 1.011, 0.508); bg.add(ax); grove.rack.axe = ax;   // Schneide steckt schräg im Klotz, der Stiel ragt 30° ansteigend zum Dorf hin heraus
      extraBlockers.push({ x: blockP.x, z: blockP.z, r: 0.5, lock: 'grove' }); }
    { const rg = new THREE.Group(); rg.position.set(rackP.x, 0, rackP.z); rg.lookAt(0, 0, 0); scene.add(rg); grove.rackG = rg;   // Gestell quer zur Blickrichtung aus dem Dorf
      for (const k of [-1, 1]) { rg.add(box(0.09, 1.35, 0.09, dark, k * 0.55, 0.67, 0)); rg.add(box(0.12, 0.05, 0.12, POWDER, k * 0.55, 1.37, 0)); const ft = box(0.09, 0.08, 0.5, dark, k * 0.55, 0.04, 0); rg.add(ft); }
      rg.add(box(1.3, 0.08, 0.08, wood, 0, 1.25, 0)); rg.add(box(1.32, 0.05, 0.12, POWDER, 0, 1.31, 0));
      rg.add(box(0.025, 0.12, 0.025, dark, -0.15, 1.17, 0.05));
      const sw = grove.toolMesh('saw'); sw.position.set(-0.15, 1.08, 0.06); sw.rotation.set(0, Math.PI / 2, -Math.PI / 2 + 0.1, 'ZYX'); rg.add(sw); grove.rack.saw = sw;   // hängt am Griff, Blatt nach unten
      const lan = new THREE.Group(); lan.position.set(0.42, 1.12, 0.06); rg.add(lan);
      lan.add(box(0.13, 0.17, 0.13, new THREE.MeshBasicMaterial({ color: hot(0xffc870, 1.5) }), 0, 0, 0)); lan.add(box(0.17, 0.03, 0.17, dark, 0, 0.1, 0)); lan.add(box(0.15, 0.02, 0.15, dark, 0, -0.095, 0));
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(1.8, 1.8, 1); lan.add(gl);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: hot(0xffa050, 0.7), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(-0.4, 0.05, 0.6); rg.add(pool);
      extraBlockers.push({ x: rackP.x, z: rackP.z, r: 0.6, lock: 'grove' }); }
    // Knöpfe am Ständer: je Werkzeug einer (Abstand groß genug, dass immer der nähere gilt), zum Dorf hin versetzt
    const tb = at(-5.4, 1.5), ts = at(-5.3, 3.7);
    grove.things.axe = { x: tb.x, z: tb.z, r: 1.35, lock: 'grove', label: '🪓 Axt nehmen', action: () => takeTool('axe') };
    grove.things.saw = { x: ts.x, z: ts.z, r: 1.35, lock: 'grove', label: '🪚 Handsäge nehmen', action: () => takeTool('saw') };
    grove.rackG.updateMatrixWorld(true);
    for (const k of ['axe', 'saw']) { const p = grove.rack[k].getWorldPosition(new THREE.Vector3()); Object.assign(grove.things[k], { see: { x: p.x, z: p.z }, w: 0.5 }); }
    things.push(grove.things.axe, grove.things.saw);
    grove.stand = { axe: blockP, saw: rackP };
    // Werkzeug in der Hand: hängt an der Kamera (unten rechts im Bild)
    const hand = new THREE.Group(); hand.visible = false; camera.add(hand); scene.add(camera); grove.hand = hand;
    // Säge flach: Blattebene waagerecht, Zähne nach vorn, Blattlänge quer (Rz 90° um die Blattlänge, dann Ry 90°)
    const sawLay = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)));
    for (const n of ['axe', 'saw']) { const m = grove.toolMesh(n), g = new THREE.Group(); if (n === 'saw') m.quaternion.copy(sawLay); g.add(m); g.visible = false; hand.add(g); grove.held[n] = g; m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 5; } }); }
    // Abblende (beim Mitnehmen des Baums): schwarze Fläche direkt vor der Kamera
    grove.fadeM = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0x05070f, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    grove.fadeM.position.z = -0.3; grove.fadeM.renderOrder = 999; grove.fadeM.visible = false; grove.fadeM.frustumCulled = false; camera.add(grove.fadeM);
    // Holzspäne / Sägemehl: kleiner Teilchen-Vorrat
    { const geo = new THREE.BoxGeometry(0.05, 0.012, 0.03), mats = [lambert(0xe3c58f), lambert(0xc99a5c), lambert(0xf0dcb0)];
      for (let i = 0; i < 36; i++) { const m = new THREE.Mesh(geo, mats[i % 3]); m.visible = false; m.userData = { v: new THREE.Vector3(), life: 0, spin: new THREE.Vector3() }; scene.add(m); grove.chips.push(m); } }
    // Holzstapel neben dem Werkzeuggestell: wächst mit jedem Baum, der zu Brennholz wird (Dorfplatz voll)
    { const wp = at(-4.3, 5.2), N = 15, logs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.62, 8).rotateZ(Math.PI / 2), wood, N), o = new THREE.Object3D(); let k = 0;
      const wg = new THREE.Group(); wg.position.set(wp.x, 0, wp.z); wg.lookAt(0, 0, 0); scene.add(wg);
      for (let row = 0; row < 5; row++) for (let j = 0; j < 5 - row; j++) { o.position.set(0.03 * (j % 2), 0.09 + row * 0.155, (j - (4 - row) / 2) * 0.185); o.rotation.set(0, 0.06 * (k % 3 - 1), 0); o.updateMatrix(); logs.setMatrixAt(k++, o.matrix); }
      logs.count = 0; wg.add(logs); grove.pile = logs;
      extraBlockers.push({ x: wp.x, z: wp.z, r: 0.6 }); }
    grove.setPile = (n) => { grove.pile.count = Math.min(15, n * 3); };   // je Baum drei Scheite, höchstens 15
    // Sammelplatz auf dem Dorfplatz: Bogen aus 5 Plätzen am Rand des Pflasters, dort wo am meisten Platz ist (mehr als 5 Bäume passen nicht hin)
    const SR = 6.3, DA = 0.27, obs = [...blockers.filter((b) => b.r < 6), ...extraBlockers, ...things.filter((t) => Math.hypot(t.x, t.z) < 15).map((t) => ({ x: t.x, z: t.z, r: 0.8 }))];
    let bb = { c: -1e9, a: 0 };
    for (let a = 0; a < 6.283; a += 0.03) { let c = 99; for (let i = -2; i <= 2; i++) { const x = Math.cos(a + i * DA) * SR, z = Math.sin(a + i * DA) * SR; for (const o of obs) c = Math.min(c, Math.hypot(o.x - x, o.z - z) - o.r); } c -= 0.3 * Math.abs(Math.atan2(Math.sin(a - best.a), Math.cos(a - best.a))); if (c > bb.c) bb = { c, a }; }   // bei Gleichstand: auf der Seite des Wäldchens
    for (let i = 0; i < 1; i++) {   // ein einziger Platz: der Baum steht in der Hütte (grove.toCabin verschiebt ihn dorthin)
      const a = bb.a + (i - 2) * DA, x = Math.cos(a) * SR, z = Math.sin(a) * SR, sg = new THREE.Group(); sg.position.set(x, 0, z); sg.rotation.y = -a; scene.add(sg);
      const blk = { x, z, r: 0 }, bk = { x, z, r: 0.7 }; extraBlockers.push(blk); blockers.push(bk);
      const s = { i, x, z, a, g: sg, blk, bk, tree: null, d: {}, deco: null, glow: null };
      s.thing = { x, z, r: 0, w: 0.9, prio: true, lock: 'grove', label: '🎄 Baum schmücken', action: () => slotAction(s) }; things.push(s.thing);   // erst mit Baum erreichbar (r > 0)
      grove.slots.push(s);
    }
    // ---- Schmucktisch: am Ende des Baumbogens wie ein sechster Platz, Vorderseite nach außen; nicht auf Wegen, nicht an anderen Zielen ----
    let tbl = null;
    for (const side of [1, -1]) for (const f of [3.35, 3.6, 3.9]) {
      const a = bb.a + side * f * DA, x = Math.cos(a) * 6.0, z = Math.sin(a) * 6.0; let c = 99;
      for (const o of obs) c = Math.min(c, Math.hypot(o.x - x, o.z - z) - o.r);
      c = Math.min(c, 1.6) - (onPath(x, z, 0.45) ? 9 : 0) - f * 0.1;   // so nah an den Bäumen wie möglich
      if (!tbl || c > tbl.c) tbl = { c, a, x, z };
    }
    const dtpl = hasModel('decor') ? instance('decor') : null, DM = {};
    grove.decorMesh = (n) => {   // in Blender modelliert (assets/blender/decor.py); Rückfall: einfache Formen
      const src = dtpl && dtpl.getObjectByName(n); if (src) { const m = src.clone(true); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); if (!m.isMesh) return m; const g = new THREE.Group(); g.add(m); return g; }   // immer eine Gruppe (mergeStatic braucht eine Wurzel)
      const g = new THREE.Group(), L = (c, e) => DM[c] ||= lambert(c, e ? { emissive: e } : {}), ball = (r, c, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), L(c)); m.position.set(x, y, z); g.add(m); };
      if (n === 'table') { g.add(box(1.7, 0.05, 0.66, L(0x8a5a32), 0, 0.785, 0)); g.add(box(1.71, 0.008, 0.44, L(0xb3242c), 0, 0.812, 0)); for (const s of [-1, 1]) for (const t of [-1, 1]) g.add(box(0.06, 0.78, 0.06, L(0x5e3a1c), s * 0.65, 0.39, t * 0.22)); }
      else if (n === 'balls') { g.add(box(0.25, 0.05, 0.17, L(0xc79a63), 0, 0.025, 0)); [0xc4262e, 0xd9ab2c, 0x2f6fb3].forEach((c, i) => ball(0.034, c, (i - 1) * 0.078, 0.05, 0)); }
      else if (n === 'lights') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.004, 4, 20).rotateX(Math.PI / 2), L(0x1f3b26)); t.position.y = 0.01; g.add(t); for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), basic(0xffd98a)); m.position.set(Math.cos(i * 0.785) * 0.08, 0.02, Math.sin(i * 0.785) * 0.08); g.add(m); } }
      else if (n === 'tinsel') { g.add(box(0.1, 0.006, 0.13, L(0x3c5a8c), 0, 0.003, -0.06)); g.add(box(0.2, 0.002, 0.16, L(0xdfe5ee, 0x3a4048), 0, 0.002, 0.08)); }
      else if (n === 'top') { const c = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.2, 8).translate(0, 0.24, 0), L(0xc0182a)); g.add(c); ball(0.046, 0xc0182a, 0, 0.115, 0); g.add(box(0.034, 0.07, 0.034, L(0xd8dce2), 0, 0.035, 0)); }
      else if (n === 'cane') { g.add(box(0.012, 0.12, 0.012, L(0xf2efe6), 0, -0.09, 0)); g.add(box(0.04, 0.012, 0.012, L(0xb3242c), 0.015, -0.025, 0)); }
      else if (n === 'canes') { g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.09, 12).translate(0, 0.045, 0), L(0xc4262e))); g.add(box(0.012, 0.12, 0.012, L(0xf2efe6), 0, 0.12, 0)); }
      else if (n === 'ginger') { const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), L(0xb5702f)); m.scale.set(1, 1.2, 0.3); m.position.y = -0.05; g.add(m); }
      else if (n === 'gingers') { g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 16).translate(0, 0.006, 0), L(0xf4f1ea))); g.add(box(0.08, 0.012, 0.1, L(0xb5702f), 0, 0.018, 0)); }
      else if (n === 'pickle') { const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), L(0x3f9a3a)); m.scale.set(1, 2.6, 1); m.position.y = -0.055; g.add(m); }
      else if (n === 'cushion') g.add(box(0.13, 0.028, 0.11, L(0x7a1630), 0, 0.014, 0));
      return g;
    };
    const tg = new THREE.Group(); tg.position.set(tbl.x, 0, tbl.z); tg.rotation.y = Math.PI / 2 - tbl.a; scene.add(tg);   // lokal: x = entlang des Bogens, +z = Vorderseite (nach außen)
    tg.add(grove.decorMesh('table')); { const c = grove.decorMesh('cushion'); c.position.set(0.7, 0.816, 0.02); tg.add(c); }
    { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); paintWood(g, 512, 128);   // Schild vorn am Tisch
      g.textAlign = 'center'; g.font = 'bold 42px Georgia, serif'; g.fillStyle = 'rgba(30,14,4,0.7)'; g.fillText('Christbaumschmuck', 258, 64); g.fillStyle = '#fbeccb'; g.fillText('Christbaumschmuck', 256, 61);
      g.font = 'italic bold 30px Georgia, serif'; g.fillStyle = '#ffd25a'; g.fillText('– bitte selbst schmücken –', 256, 104);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.21), new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.4 })); sign.position.set(-0.1, 0.68, 0.336); tg.add(sign); }
    // kleine Laterne am rechten Tischende, damit man den Schmuck auch nachts sieht
    { const lan = new THREE.Group(); lan.position.set(0.66, 0.816, -0.24); tg.add(lan);
      lan.add(box(0.1, 0.13, 0.1, new THREE.MeshBasicMaterial({ color: hot(0xffc870, 1.5) }), 0, 0.075, 0)); lan.add(box(0.13, 0.025, 0.13, dark, 0, 0.15, 0)); lan.add(box(0.12, 0.015, 0.12, dark, 0, 0.007, 0));
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb25a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(1.5, 1.5, 1); gl.position.y = 0.08; lan.add(gl); }
    // Auslage: [Objekt in decor.glb, x, z, liegend (um die Querachse gekippt)]
    const LAY = { balls: ['balls', -0.62, -0.02, 0], lights: ['lights', -0.36, 0.05, 0], tinsel: ['tinsel', -0.12, -0.04, 0], top: ['top', 0.0, 0.03, 1], canes: ['canes', 0.27, -0.08, 0], ginger: ['gingers', 0.46, 0.05, 0], pickle: ['pickle', 0.756, 0.02, 2] };
    grove.table = { x: tbl.x, z: tbl.z, a: tbl.a, g: tg, items: {}, sel: 'balls' };
    tg.updateMatrixWorld(true);
    for (const D of DECOR) {   // liegende Teile: Spitze ragt nach +x, die Gurke (Aufhängung = Ursprung) nach -x
      const [n, x, z, lie] = LAY[D.id], m = grove.decorMesh(n); m.position.set(x, 0.816 + (lie === 1 ? 0.046 : lie === 2 ? 0.047 : 0), z); if (lie) m.rotation.z = -Math.PI / 2; if (lie === 2) m.rotation.y = 0.35;
      mergeStatic(m); m.userData.dyn = true; tg.add(m);
      const w = tg.localToWorld(new THREE.Vector3(x + (lie === 1 ? 0.15 : lie === 2 ? -0.056 : 0), 0.85, z));
      grove.table.items[D.id] = { m, x: w.x, y: w.y, z: w.z, loc: [x + (lie === 1 ? 0.15 : lie === 2 ? -0.056 : 0), 0.85, z] };
    }
    const tb1 = { x: tbl.x, z: tbl.z, r: 0.85, lock: 'grove' }, tb2 = { x: tbl.x, z: tbl.z, r: 1.0 }; mergeStatic(tg); extraBlockers.push(tb1); blockers.push(tb2);
    { const ox = Math.cos(tbl.a), oz = Math.sin(tbl.a); grove.table.out = { x: ox, z: oz };
      grove.things.table = { x: tbl.x + ox * 0.9, z: tbl.z + oz * 0.9, see: { x: tbl.x, z: tbl.z }, w: 1.4, r: 1.6, prio: true, lock: 'grove', label: '🎄 Christbaumschmuck', action: () => tableAction() }; things.push(grove.things.table); }
    // Schmuck in der Hand: dieselben Teile wie auf dem Tisch, je eigene Haltung
    const HAND = { balls: [0.6, 0, 0, 0.7], lights: [0.9, 0, 0, 0.85], tinsel: [1.2, 0, 0, 0.8], top: [0.1, 0, -0.5, 0.85], canes: [0.2, 0, 0, 0.9], ginger: [0.85, 0, 0, 0.65], pickle: [0.3, 0, 0.5, 1.4] };
    for (const D of DECOR) { const m = grove.decorMesh(LAY[D.id][0]), g = new THREE.Group(), [rx, ry, rz, k] = HAND[D.id]; m.rotation.set(rx, ry, rz); m.scale.setScalar(k); if (D.id === 'top' || D.id === 'pickle') m.position.y = D.id === 'pickle' ? 0.08 : -0.12; mergeStatic(m); g.add(m); g.visible = false; hand.add(g); grove.held[D.id] = g; m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 5; } }); }
    // Schmuck am Baum: Teile in Baum-Modellmaßen (FIR_H), bei jeder Änderung neu zusammengesetzt und verschmolzen (wenige Zeichenaufrufe je Baum)
    const BG = new THREE.SphereGeometry(0.075, 10, 7), LG = new THREE.SphereGeometry(0.035, 6, 5), TG = new THREE.BoxGeometry(0.008, 1, 0.003).translate(0, -0.5, 0);
    const BALLC = [[0xc4262e, 0xe0b43a], [0x2f6fb3, 0xe9e4f0], [0xc2587a, 0x2e8a55]], BULB = [0xffd27a, 0xff6a5a, 0x7ac8ff, 0xfff1cf], MC = {};
    const mat = (c, basicHot) => MC[c + (basicHot ? 'b' : '')] ||= basicHot ? new THREE.MeshBasicMaterial({ color: hot(c, 2.0) }) : lambert(c, { emissive: c === 0xdfe6f0 ? 0x7a8494 : 0x4a382c });
    const glowy = (m) => { m.traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial) o.material = mat(o.material.color.getHex()); }); return m; };   // gleiches leichtes Leuchten wie die Kugeln -> alles in einem Mesh
    const shiny = (m) => { m.traverse((o) => { if (o.isMesh) o.material = mat(o.material.color.getHex(), true); }); return m; };   // Spitze leuchtet wie früher der Stern (unbeleuchtet, landet bei den Lämpchen)
    const piece = (n, x, y, z, ry, k = 1) => { const m = (n === 'top' ? shiny : glowy)(grove.decorMesh(n)); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(k); return m; };
    grove.dress = (s) => {
      if (s.deco) { s.tree.remove(s.deco); s.deco.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); s.deco = null; }
      const d = s.d, T = s.T, g = new THREE.Group(); g.position.y = 0.16; g.scale.setScalar(s.h / FIR_H); s.tree.add(g); s.deco = g;
      const R = (n) => mulberry32(77 + s.k * 7 + n * 101);   // feste Plätze je Baum: sieht nach dem Neuladen gleich aus
      for (let j = 0; j < (d.balls | 0); j++) { const rr = R(j); T.forEach(([r, hh, y], i) => { const cnt = [3, 3, 2, 2, 1, 0][i]; for (let q = 0; q < cnt; q++) { const a = (q / cnt) * 6.283 + j * 0.75 + i * 1.1 + rr() * 0.4, m = new THREE.Mesh(BG, mat(BALLC[j][(q + i) % 2])); m.position.set(Math.cos(a) * r * 0.84, y - hh * (0.32 + rr() * 0.1), Math.sin(a) * r * 0.84); g.add(m); } }); }
      if (d.lights) T.forEach(([r, hh, y], i) => { if (i > 4) return; for (let q = 0; q < 7 - i; q++) { const a = (q / (7 - i)) * 6.283 + i, m = new THREE.Mesh(LG, mat(BULB[(q + i) % BULB.length], true)); m.position.set(Math.cos(a) * r * 0.9, y - hh * 0.42 + Math.sin(a * 3) * 0.03, Math.sin(a) * r * 0.9); g.add(m); } });
      if (d.tinsel) { const rr = R(20); T.forEach(([r, hh, y], i) => { if (i > 4) return; const n = 15 - 2 * i; for (let q = 0; q < n; q++) { const a = (q / n) * 6.283 + rr() * 0.3; for (let e = 0; e < 3; e++) { const b = a + (e - 1) * 0.05, m = new THREE.Mesh(TG, mat(0xdfe6f0)); m.position.set(Math.cos(b) * r * 0.87, y - hh * 0.36 + rr() * 0.02, Math.sin(b) * r * 0.87); m.scale.y = 0.1 + rr() * 0.07; m.rotation.set(0, -b, 0.15 + rr() * 0.1, 'YXZ'); g.add(m); } } }); }
      if (d.canes) for (let j = 0; j < d.canes; j++) { const rr = R(30 + j); T.forEach(([r, hh, y], i) => { const cnt = [2, 2, 1, 1, 0, 0][i]; for (let q = 0; q < cnt; q++) { const a = (q / cnt) * 6.283 + j * 1.3 + i * 0.6 + 0.4 + rr() * 0.3; g.add(piece('cane', Math.cos(a) * r * 0.82, y - hh * 0.22, Math.sin(a) * r * 0.82, Math.PI / 2 - a, 1.15)); } }); }
      if (d.ginger) for (let j = 0; j < d.ginger; j++) { const rr = R(40 + j); T.forEach(([r, hh, y], i) => { const cnt = [2, 1, 1, 1, 0, 0][i]; for (let q = 0; q < cnt; q++) { const a = (q / cnt) * 6.283 + j * 1.7 + i * 0.9 + 2.2 + rr() * 0.3; g.add(piece('ginger', Math.cos(a) * r * 0.86, y - hh * 0.2, Math.sin(a) * r * 0.86, Math.PI / 2 - a, 1.25)); } }); }
      if (d.top) g.add(piece('top', 0, 2.05, 0, 0, 1.1));
      if (d.pickle) { const rr = R(50), a = (rr() < 0.5 ? -1 : 1) * (1.0 + rr() * 0.5), [r, hh, y] = T[2] || [0.56, 0.45, 1.0]; g.add(piece('pickle', Math.cos(a) * r * 0.72, y - hh * 0.18, Math.sin(a) * r * 0.72, Math.PI / 2 - a, 1.1)); }   // seitlich, halb im Grün versteckt
      mergeStatic(g); for (const c of [...g.children]) if (!c.isMesh && !c.children.length) g.remove(c);   // leere Hüllen der verschmolzenen Teile
      if (s.glow) s.glow.visible = !!d.lights;
      grove.lit?.(g);
    };
    // Gespeicherter Stand: je Platz { k, h, d }; alte Stände (ohne Plätze, evtl. n > 5) -> die letzten 5 Bäume, geschmückt wie früher
    const okD = (d) => { const o = {}; if (d && typeof d === 'object') for (const D of DECOR) { const v = Math.max(0, Math.min(D.max, d[D.id] | 0)); if (v) o[D.id] = v; } return o; };
    { const e = Array.isArray(saved?.p) && saved.p.find((q) => q && typeof q === 'object');   // früher fünf Plätze auf dem Dorfplatz: der erste belegte kommt in die Hütte
      if (e) { const k = Math.max(0, e.k | 0); placeOnPlaza(0, k, buildFir(mulberry32(900 + k)), Math.max(1.4, Math.min(2.7, +e.h || 2)), okD(e.d)); }
      else if (!Array.isArray(saved?.p) && grove.n > 0) { const k = grove.n - 1; placeOnPlaza(0, k, buildFir(mulberry32(900 + k)), 1.6 + ((k * 0.37) % 1) * 0.9, { balls: 2, lights: 1, top: 1 }); } }
    grove.pickle = grove.slots.findIndex((s) => s.tree && s.d.pickle); for (const s of grove.slots) if (s.d.pickle && s.i !== grove.pickle) { delete s.d.pickle; grove.dress(s); }   // es gibt genau eine Gurke
    grove.table.items.pickle.m.visible = grove.pickle < 0;
    grove.pickleSeen = !!saved?.gk; grove.wood = Math.max(0, saved?.w | 0); grove.setPile(grove.wood);
    grove.placed = grove.slots.filter((s) => s.tree).length;
    grove.toCabin = (at, fy) => {   // Hütte steht erst nach dem Gelände fest: Baum und Schmucktisch in die Stube (at: Hauskoordinaten -> Welt; Tisch an der Eingangswand links, Baum in der rechten vorderen Ecke)
      const s = grove.slots[0], p = at(2.7, 1.8), q = at(1.7, 1.8), L = Math.hypot(q.x - p.x, q.z - p.z);
      Object.assign(s, { x: p.x, z: p.z, out: { x: (q.x - p.x) / L, z: (q.z - p.z) / L } }); s.g.position.set(p.x, fy, p.z);
      for (const o of [s.blk, s.bk, s.thing]) { o.x = p.x; o.z = p.z; } s.thing.see = { x: p.x, z: p.z }; s.thing.lvl = 0;
      const t = at(-1.85, 2.5), f = at(-1.85, 1.5), T = grove.table, ft = grove.things.table, fl = Math.hypot(f.x - t.x, f.z - t.z), out = { x: (f.x - t.x) / fl, z: (f.z - t.z) / fl };   // Vorderseite des Tischs (+z lokal) in die Stube
      T.g.position.set(t.x, fy, t.z); T.g.rotation.y = Math.atan2(out.x, out.z); T.g.updateMatrixWorld(true);
      Object.assign(T, { x: t.x, z: t.z, out }); for (const o of [tb1, tb2]) { o.x = t.x; o.z = t.z; }
      for (const id in T.items) { const it = T.items[id], w = T.g.localToWorld(new THREE.Vector3(...it.loc)); it.x = w.x; it.y = w.y; it.z = w.z; }
      Object.assign(ft, { x: t.x + out.x * 0.9, z: t.z + out.z * 0.9, r: 1.2, lvl: 0 }); ft.see = { x: t.x, z: t.z };
    };
    grove.saveState = () => { try { localStorage.setItem('grove', JSON.stringify({ n: grove.n, axe: grove.nAxe, saw: grove.nSaw, w: grove.wood, gk: grove.pickleSeen ? 1 : 0,
      s: grove.spots.map((sp) => sp.state === 'tree' ? [+sp.g.toFixed(2), sp.side, sp.stump && sp.stump.visible ? +(sp.stumpK || 1).toFixed(2) : 0] : [0, sp.side ^ 1, +(sp.stumpK || 1).toFixed(2)]),   // gefällt, aber nicht abgeholt: gilt beim Neuladen als abgeholt
      p: grove.slots.map((s) => s.tree ? { k: s.k, h: +s.h.toFixed(2), d: s.d } : 0) })); } catch { /* egal */ } };
  }

  // ---- Schneeballschlacht-Arena am Dorfrand (Südwesten, um 215°): Platz suchen und freihalten; aufgebaut wird sie weiter unten (snowfight.js) ----
  // u zeigt vom Dorf weg; Spielfeld ca. 15 x 13 m. Felsen, Stümpfe und Bäume werden hier erst nach dem Würfeln verworfen (snowArena.free): so bleibt der Rest des Dorfes unverändert.
  const snowArena = (() => {
    const avoid = [...blockers, ...extraBlockers, ...keepClear];
    let best = { s: -1e9 };
    for (let deg = 207; deg <= 223; deg++) for (let r = 37.5; r <= 39.5; r += 0.5) {
      const a = deg * Math.PI / 180, x = Math.cos(a) * r, z = Math.sin(a) * r; let c = pondSd(x, z) - 10;
      for (const hp of houseObstacles) c = Math.min(c, Math.hypot(hp.x - x, hp.z - z) - 10);
      for (const v of avoid) c = Math.min(c, Math.hypot(v.x - x, v.z - z) - v.r - 8.5);
      const s = Math.min(c, 0.5) - Math.abs(deg - 215) * 0.05 - Math.abs(r - 38.5) * 0.05;
      if (s > best.s) best = { s, x, z, ux: Math.cos(a), uz: Math.sin(a), r, clear: c };
    }
    const clear = [{ x: best.x, z: best.z, r: 10 }];
    for (let u = -best.r + ROADS[2] + 1.5; u < -8; u += 1.5) clear.push({ x: best.x + best.ux * u, z: best.z + best.uz * u, r: 2.6 });
    best.free = (x, z, m = 0) => clear.every((c) => Math.hypot(c.x - x, c.z - z) >= c.r + m);
    blockers.push({ x: best.x, z: best.z, r: 8 });   // Dorfbewohner laufen außen herum
    { const u0 = -best.r + ROADS[2] + 1.2, u1 = -7.6; if (u1 - u0 > 1) { const p = (u) => [best.x + best.ux * u, best.z + best.uz * u]; scene.add(villageStrip(...p(u0), ...p(u1), 1.7, { fadeStart: 1.0, fadeEnd: 1.6 })); pathSegs.push({ ax: p(u0)[0], az: p(u0)[1], bx: p(u1)[0], bz: p(u1)[1], hw: 0.85 }); } }
    return best;
  })();

  // Laternen entlang der Dorfwege: feste Plätze [x, z, Arm (1 = gespiegelt)]. Zum Versetzen einfach x/z ändern.
  // Reihenfolge = Reihenfolge der Lichterketten. Zwei weitere Werte (px, pz) = ursprünglicher Platz, mit dem Krippe und Loipe geplant werden.
  {
    const WAY_LAMPS = [
      // mittlerer Ringweg
      [18.48, 3.454, 0],
      [15.984, 9.897, 1],
      [11.33, 15.002, 0],
      [-1.734, 18.72, 0],
      [-13.895, -12.664, 0],
      [-1.737, -18.72, 0],
      [8.625, -16.705, 0, 11.327, -15.005],
      [18.479, -3.458, 0],
      // äußerer Ringweg
      [26.7, 11.059, 1],
      [22.928, 17.593, 0],
      [17.594, 22.927, 1],
      [11.06, 26.7, 0],
      [-17.592, 22.929, 0],
      [-28.652, 3.775, 1],
      [-26.701, -11.057, 1],
      [-22.93, -17.591, 0],
      [-17.596, -22.926, 1],
      [-11.063, -26.699, 0],
      [3.194, -28.723, 0, 3.768, -28.653],
      [13.92, -25.327, 1, 11.056, -26.702],
      [19.685, -21.159, 0, 17.59, -22.931],
      [22.925, -17.597, 1],
      [26.698, -11.064, 0],
      [28.652, -3.777, 1],
    ];
    for (const [x, z, arm, px = x, pz = z] of WAY_LAMPS) {
      const b = Math.atan2(z, x), L = buildLamp(); L.position.set(x, 0, z); L.rotation.y = -b + Math.PI / 2 + (arm ? Math.PI : 0); scene.add(L); lamps.push(L);   // Arm über den Weg
      const plan = { x: px, z: pz }; lampSpots.push({ ...plan, ring: plan, to: { x, z } });
    }
  }

  // Lichterketten, die von Laterne zu Laterne durchhängen
  const strings = { mesh: null, n: 0, cols: [] };
  {
    const pairs = [], P = lampSpots.map((l, i) => ({ ...l, ...l.to, i, r: Math.hypot(l.x, l.z) }));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const p = P[i].ring || P[i], q = P[j].ring || P[j], d = Math.hypot(p.x - q.x, p.z - q.z); if   /* Paare nach dem Rundplatz: auch die versetzte Laterne behält ihre Ketten */ (d > 3.5 && d < 11.2 && Math.abs(P[i].r - P[j].r) < 0.9) {
        // Die Zugänge zu den Geschäften und zur Kirche bleiben frei.
        const a = P[i], b = P[j];
        const clear = [PLAETZE.cafe, PLAETZE.buchhandlung, PLAETZE.kirche].some(shop => {
          const side = l => (l.x * shop.z - l.z * shop.x) / shop.r;
          return a.r < shop.r && a.x * shop.x + a.z * shop.z > 0 &&
            Math.min(side(a), side(b)) < 1.65 && Math.max(side(a), side(b)) > -1.65;
        });
        pairs.push([a, b, clear]);
      } }
    const B = 10, bulbs = new THREE.InstancedMesh(bulbGeometry(0.046), new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), pairs.length * B), o = new THREE.Object3D(), wire = [];
    let k = 0;
    pairs.forEach(([a, b, clear]) => {
      // Gleicher Zufallsstrom für die nachfolgende Weltgenerierung.
      if (clear) { for (let i = 1; i < B; i++) pick(BULB_COLORS); return; }
      let prev = null;
      for (let i = 0; i <= B; i++) {
        const t = i / B, y = 2.38 - Math.sin(t * Math.PI) * (0.1 + 0.012 * Math.hypot(a.x - b.x, a.z - b.z)), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        if (prev) wire.push(prev[0], prev[1], prev[2], x, y, z); prev = [x, y, z];
        if (i > 0 && i < B + 0 && k < pairs.length * B) { o.position.set(x, y - 0.06, z); o.updateMatrix(); bulbs.setMatrixAt(k, o.matrix); strings.cols.push(pick(BULB_COLORS)); bulbs.setColorAt(k, hot(strings.cols[k], 1.05)); k++; }
      }
    });
    bulbs.count = k; strings.mesh = bulbs; strings.n = k; scene.add(bulbs);
    const wg = new THREE.BufferGeometry(), wirePos = new THREE.Float32BufferAttribute(wire, 3);
    wg.setAttribute('position', wirePos);
    scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x14161f })));
    winter?.onStyle(modern => {
      let v = 0, bulb = 0;
      const end = p => {
        const q = modern && lamps[p.i].userData.villagePosition;
        return q ? { x: q.x, z: q.z, y: villageLift(q.x, q.z) } : { x: p.x, z: p.z, y: 0 };
      };
      for (const [from, to, clear] of pairs) {
        if (clear) continue;
        const a = end(from), b = end(to);
        let previous;
        for (let i = 0; i <= B; i++) {
          const t = i / B, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
          const y = 2.38 + a.y * (1 - t) + b.y * t - Math.sin(t * Math.PI) * (.1 + .012 * Math.hypot(a.x - b.x, a.z - b.z));
          if (previous) { wirePos.setXYZ(v++, ...previous); wirePos.setXYZ(v++, x, y, z); }
          previous = [x, y, z];
          if (i > 0 && i < B) { o.position.set(x, y - .06, z); o.updateMatrix(); bulbs.setMatrixAt(bulb++, o.matrix); }
        }
      }
      wirePos.needsUpdate = bulbs.instanceMatrix.needsUpdate = true;
      wg.computeBoundingSphere();
      bulbs.computeBoundingSphere();
    });
  }

  // ---- Backstube am Dorfrand (um 325°, zwischen zwei Häusern des äußeren Rings): Platz suchen und freihalten; das Haus baut bakery.js weiter unten ----
  // Wie bei der Schneeballschlacht werden Bäume, Felsen und Stümpfe hier erst nach dem Würfeln verworfen (bakeSite.free): der Rest des Dorfes bleibt unverändert.
  const bakeSite = (() => {
    const avoid = [...blockers, ...extraBlockers, ...keepClear]; let best = { s: -1e9 };
    for (let deg = 305; deg <= 340; deg++) for (let r = 37; r <= 42; r += 0.5) {
      const a = deg * Math.PI / 180, x = Math.cos(a) * r, z = Math.sin(a) * r; let c = pondSd(x, z) - 8;
      for (const hp of houseObstacles) c = Math.min(c, Math.hypot(hp.x - x, hp.z - z) - 9.5);
      for (const v of avoid) c = Math.min(c, Math.hypot(v.x - x, v.z - z) - v.r - 4);
      for (const l of lampSpots) c = Math.min(c, Math.hypot(l.x - x, l.z - z) - 5);
      c = Math.min(c, Math.hypot(snowArena.x - x, snowArena.z - z) - 16);
      const s = Math.min(c, 0.5) - Math.abs(deg - 325) * 0.04 - Math.abs(r - 39) * 0.05;
      if (s > best.s) best = { s, x, z, r, clear: c };
    }
    const rot = Math.atan2(-best.x, -best.z), cR = Math.cos(rot), sR = Math.sin(rot), at = (lx, lz) => ({ x: best.x + lx * cR + lz * sR, z: best.z - lx * sR + lz * cR });   // Hauskoordinaten: +z = Tür zum Dorf
    const door = at(1.15, 2.0), da = Math.atan2(door.z, door.x), rr = ROADS[2] + ringOff(ROADS[2], da) + 0.9, p0 = { x: Math.cos(da) * rr, z: Math.sin(da) * rr };
    scene.add(villageStrip(p0.x, p0.z, door.x, door.z, 1.5, { fadeStart: 1.2, fadeEnd: 0.6 })); pathSegs.push({ ax: p0.x, az: p0.z, bx: door.x, bz: door.z, hw: 0.75 });   // Trampelpfad vom äußeren Ringweg zur Tür
    const clear = [{ ...at(-0.2, 0), r: 4.6 }, { ...at(1.15, 3.3), r: 2.0 }];
    for (let t = 0; t <= 1.001; t += 0.12) clear.push({ x: p0.x + (door.x - p0.x) * t, z: p0.z + (door.z - p0.z) * t, r: 1.9 });
    return { ...best, rot, at, free: (x, z) => clear.every((c) => Math.hypot(c.x - x, c.z - z) >= c.r) };
  })();
  // ---- PolarXpress (train.js): Strecke rund ums Dorf planen, Boden entlang des Gleises angleichen, Zugangsweg zum Bahnhof. Bäume, Felsen und Stümpfe auf der Strecke
  // werden wie bei Arena und Backstube erst nach dem Würfeln verworfen; was nur der Bahn weicht, merkt sich trainSite.dropped (Rodelhang und Schneemobil-Parkplatz rechnen damit wie bisher)
  const trainSite = planTrainSite({ natural: (x,z)=>naturalHeight(x,z,false), spur: spurShape });
  _track = trainSite.ground;
  _run = umfGrade(rawHeight); resetBridge();   // Brückenrampe neu aus dem Gelände mit Gleis und Skiweg
  { const pa = gg.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, heightAt(pa.getX(i), pa.getZ(i))); pa.needsUpdate = true; gg.computeVertexNormals(); }
  // (der Weg zum Bahnhof entsteht weiter unten mit ways.js; nicht in pathSegs: sonst würden Felsen anders verworfen)
  // Schneemobil-Rennstrecke (race.js): Bäume, Felsen, Stümpfe und Gras weichen dem Streifen, ebenfalls erst nach dem Würfeln (raceSite.free, mit Radius); was nur der Strecke weicht, merkt sich raceSite.dropped (Rodelhang rechnet damit wie bisher)
  const raceSite = planRace();
  { // Durchfahrt unter dem Viadukt (train.js PASS): Einschnitt durch den Damm, Sohle auf Bodenhöhe des Bogens; senkrechte Wände nur im Mauerwerk, draußen Böschung.
    // Das grobe Bodengitter (dort 3 m x 12 m) wird nachgezogen; ein feines Bodenstück darüber kommt ganz am Ende (fineGround), wenn alle Höhen feststehen
    // Dazu die Unterführung an der Brücke (train.js BRIDGE): Mulde unter dem angehobenen Gleis, nahe am Gleis senkrechte Wände (Stützmauern, unten bei fineGround)
    const P = trainSite.pass, B = trainSite.bridge;
    _grade = raceSite.grade(heightAt, [P, B]);
    const boxes = raceSite.dig([{ x: P.x, z: P.z, hx: P.hx, hz: P.hz, floor: P.floor, flat: [14, 22], ramp: 0.3, wb: (P.open + 0.8) * 0.98,   /* Wand mitten im Pfeiler */ side: 1.1, wallQ: P.half - 0.6 },   // senkrecht nur gut innerhalb des Mauerwerks: die Dreiecke des feinen Bodens stechen nicht aus der Stirnseite
      { x: B.x, z: B.z, hx: B.hx, hz: B.hz, floor: B.floor, flat: [4.5, 4.5], ramp: 0.25, wb: 4.0, side: 0.55, wallQ: 5.5, walls: 0.6 }]);   // Mauerfläche 0,6 m innerhalb der Grabkante
    _cut = raceSite.cut; raceSite.digs = boxes;
    _cover = trainSite.cover;   // Tunnelberg ab jetzt Teil des Bodens: an den Portalen springt die Höhe, deshalb dort ein feines Bodenstück mit Öffnung
    { const c = [63, 99, -33, 54], k = (v) => gAxis.indexOf(v); _fine.push(Object.assign(c, { i0: k(c[0]), i1: k(c[1]) - 1, j0: k(c[2]), j1: k(c[3]) - 1, ax: gAxis, skip: trainSite.portal })); }
    const pa = gg.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, heightAt(pa.getX(i), pa.getZ(i))); pa.needsUpdate = true; gg.computeVertexNormals();
    // Kasten des feinen Stücks: wo der Einschnitt den Boden wirklich senkt, plus eine grobe Zelle Rand (dort stimmen grob und fein überein)
    const cell = (v) => { let i = 0; while (i < gAxis.length - 2 && gAxis[i + 1] <= v) i++; return i; };
    // Ein einziges feines Stück über den ganzen Westteil der Strecke (samt Einschnitten): auf dem groben Gitter (bis 3 m x 12 m) zeichnen sich sonst Dreiecke ab,
    // und seine Ränder liegen abseits der Fahrbahn
    const fx0 = -135, fx1 = -45, fz0 = -54, fz1 = 57, i0 = cell(fx0), i1 = cell(fx1 - 0.01), j0 = cell(fz0), j1 = cell(fz1 - 0.01);
    _fine.push(Object.assign([gAxis[i0], gAxis[i1 + 1], gAxis[j0], gAxis[j1 + 1]], { i0, i1, j0, j1, ax: gAxis }));
  }
  const featuresFree = (x, z, r = 0) => snowArena.free(x, z) && bakeSite.free(x, z) && trainSite.free(x, z) && raceSite.free(x, z, r);
  const trainOnly = (x, z) => snowArena.free(x, z) && bakeSite.free(x, z) && !trainSite.free(x, z);
  const raceOnly = (x, z, r) => snowArena.free(x, z) && bakeSite.free(x, z) && trainSite.free(x, z) && !raceSite.free(x, z, r);

  const rockInst = {};   // Instanzen der Felsen/Stümpfe (die Rodelbahn räumt ihren Streifen nachträglich frei)
  const rockSpots = [];   // Felsen und Baumstümpfe {x, z, r}: Parkplatzsuche, Absteigen, Kollision großer Brocken
  // Liegt ein Kreis (x, z, Radius m) auf einem Weg (Ringwege samt Schwankung, Haus-/Verbindungswege, Trampelpfad; der Schlittenkurs läuft auf dem äußeren Ringweg)?
  function onPath(x, z, m = 0) {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    if (villageLift && winter.amount.value >= .5 && r < 30) return dorf.distance(x, z) < m;
    for (const R of ROADS) if (Math.abs(r - R - ringOff(R, a)) < (R < 10 ? 2.4 : 2.8) * 0.6 + m) return true;   // Halbbreite ww/2 ≤ 0.6 w
    for (const s of pathSegs) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(s.ax + dx * t - x, s.az + dz * t - z) < s.hw + m) return true;
    }
    return false;
  }
  // Fels/Stumpf-Kreis auf Weg, Platz, Teich, Lampe oder Hindernis? (Radius + Rand m)
  const spotBlocked = (x, z, rr, m = 0.5) => onPath(x, z, rr + m) || Math.hypot(x, z) < 7.5 + rr + m || pondSd(x, z) < rr + m
    || lampSpots.some((l) => Math.hypot(l.x - x, l.z - z) < rr + m + 0.4) || blockers.concat(extraBlockers).some((b) => Math.hypot(b.x - x, b.z - z) < b.r + rr + m);
  // Unterholz: Grasbüschel, Baumstümpfe mit Schneehaube, Stechpalmen (alles instanziert)
  let grassMesh = null;   // Grasbüschel: clearArea räumt sie mit weg
  const hollies = [];   // Stechpalmen merken: gestaltete Wege räumen sie später aus dem Weg
  {
    const GN = 1500, grass = new THREE.InstancedMesh(grassTuft(), sprigMaterial(), GN), o = new THREE.Object3D(); let k = 0;
    let kk = 0;   // k zählt wie bisher (gleiche Würfe), kk = wirklich gezeichnete Büschel (nicht im Gleis)
    for (let t = 0; t < 900 && k < GN - 3; t++) {
      const a = rng() * 6.283, r = 9 + rng() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 3.6) || keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r) || (r < 40 && ROADS.some((rr) => Math.abs(r - rr) < 1.8))) continue;
      const keep = trainSite.grass(x, z) && raceSite.free(x, z, 0.1);
      for (let j = 0; j < 3; j++) { o.position.set(x + (rng() - 0.5) * 0.25, heightAt(x, z) + 0.15, z + (rng() - 0.5) * 0.25); o.rotation.set((rng() - 0.5) * 1.1, rng() * 6, (rng() - 0.5) * 1.1); o.scale.setScalar(0.7 + rng() * 0.8); o.updateMatrix(); k++; if (keep) grass.setMatrixAt(kk++, o.matrix); }
    }
    grass.count = kk; grass.userData.noCast = true; scene.add(grass); grassMesh = grass;
    const SN = 16, stump = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.37, 0.45, 14), woodMats(), SN), cap = new THREE.InstancedMesh(snowLump(0).clone().scale(0.24, 0.13, 0.2).translate(-0.06, -0.015, 0.04), lambert(0xffffff), SN); let q = 0, qa = 0;   // qa: Versuchszähler wie bisher (hält den rng-Verlauf), q: wirklich gesetzte Stümpfe
    for (let t = 0; t < 200 && qa < SN; t++) {
      const a = rng() * 6.283, r = 12 + rng() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 4.5) || keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r) || (r < 40 && ROADS.some((rr) => Math.abs(r - rr) < 2.2))) continue;
      const y = heightAt(x, z), sc = 0.8 + rng() * 0.7, rot = rng() * 6; qa++; if (spotBlocked(x, z, 0.4 * sc) || !featuresFree(x, z, 0.4 * sc)) { if (!spotBlocked(x, z, 0.4 * sc) && trainOnly(x, z)) trainSite.dropped.rocks.push({ x, z, r: 0.4 * sc, stump: true }); else if (!spotBlocked(x, z, 0.4 * sc) && raceOnly(x, z, 0.4 * sc)) raceSite.dropped.rocks.push({ x, z, r: 0.4 * sc, stump: true }); continue; }   // gleicher rng-Verlauf wie zuvor, der Stumpf bleibt aber weg
      o.position.set(x, y + 0.22 * sc, z); o.rotation.set(0, rot, 0); o.scale.setScalar(sc); o.updateMatrix(); stump.setMatrixAt(q, o.matrix); rockSpots.push({ x, z, r: 0.4 * sc, stump: true, set: 'stump', i: q });
      o.position.y = y + 0.445 * sc; o.updateMatrix(); cap.setMatrixAt(q, o.matrix); q++;
    }
    winter?.foliageSnow(cap.material,false,true);
    stump.count = cap.count = q; scene.add(stump, cap); rockInst.stump = [stump, cap];
    const HN = 34, bush = new THREE.InstancedMesh(bushGeometry(), grain(lambert(0x246f48, { vertexColors: true }), { scale: 22, amount: 0.9 }), HN), snowc = new THREE.InstancedMesh(bushSnowGeometry(), POWDER, HN), berry = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: hot(0xff3a3a, 1.3) }), HN * 7); let hb = 0, bb = 0;
    for (let n = 1; n <= 24 && hb < HN; n++) {
      const h = houses[n], u = h.userData;
      for (const side of [-1, 1]) {
        if (hb >= HN || rng() > 0.7) continue;
        _v0.set(side * (u.w / 2 + 1.3 + rng() * 0.6), 0, -u.d * 0.1 + rng() * 0.8).applyQuaternion(h.quaternion).add(h.position);
        const sc = 0.7 + rng() * 0.5; o.position.set(_v0.x, 0.3 * sc, _v0.z); o.rotation.set(0, rng() * 6, 0); o.scale.set(sc * 1.1, sc * 0.75, sc); o.updateMatrix(); bush.setMatrixAt(hb, o.matrix);
        o.position.y = 0.42 * sc; o.scale.set(sc, sc * 0.5, sc * 0.9); o.updateMatrix(); snowc.setMatrixAt(hb, o.matrix);
        hollies.push({ x: _v0.x, z: _v0.z, r: 0.55 * sc, parts: [[bush, hb], [snowc, hb], ...[0, 1, 2, 3, 4, 5, 6].map((j) => [berry, bb + j])] });
        for (let j = 0; j < 7; j++) { const a = rng() * 6.283; o.position.set(_v0.x + Math.cos(a) * 0.45 * sc, (0.2 + rng() * 0.3) * sc, _v0.z + Math.sin(a) * 0.45 * sc); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); berry.setMatrixAt(bb++, o.matrix); }
        hb++;
      }
    }
    bush.count = snowc.count = hb; berry.count = bb; scene.add(bush, snowc, berry);
  }

  // Schneebedeckte Felsen (weich verformte Findlinge statt glatter Kristalle)
  {
    const boulder = (amp) => { let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 3.1 + 1.2) * Math.cos(v.y * 2.7 - 0.4) + 0.6 * Math.sin(v.z * 4.3 + v.x * 2.1) + 0.35 * Math.sin(v.y * 7.1 + v.z * 5.3); v.multiplyScalar(1 + n * amp); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
    const N = 70, rockM = new THREE.InstancedMesh(boulder(0.16), rockSnow(lambert(0x7b84a0, { flatShading: true })), N), capM = new THREE.InstancedMesh(boulder(0.1), POWDER, N);
    const o = new THREE.Object3D(); let k = 0, ka = 0;   // ka: Versuchszähler wie bisher (hält den rng-Verlauf der restlichen Welt), k: wirklich gesetzte Felsen
    for (let t = 0; t < 600 && ka < N; t++) {
      const a = rng() * 6.283, r = 10 + rng() * 85, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 4.5) || keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r)) continue;
      const s = 0.35 + rng() * 1.0, y = heightAt(x, z), rot = [rng() * 3, rng() * 3, rng() * 3, rng() * 3]; ka++;   // s und alle Drehungen immer ziehen, auch wenn der Fels verworfen wird
      if (spotBlocked(x, z, s * 1.05) || !featuresFree(x, z, s * 1.05)) { if (!spotBlocked(x, z, s * 1.05) && trainOnly(x, z)) trainSite.dropped.rocks.push({ x, z, r: s * 1.05 }); else if (!spotBlocked(x, z, s * 1.05) && raceOnly(x, z, s * 1.05)) raceSite.dropped.rocks.push({ x, z, r: s * 1.05 }); continue; }   // Felsradius + 0.5 m Rand darf keinen Weg/Platz/Teich/Lampe berühren
      o.position.set(x, y + s * 0.25, z); o.rotation.set(rot[0], rot[1], rot[2]); o.scale.set(s, s * 0.7, s * 0.9); o.updateMatrix(); rockM.setMatrixAt(k, o.matrix); rockSpots.push({ x, z, r: s * 1.05, set: 'rock', i: k });
      o.position.y = y + s * 0.5; o.rotation.set(0, rot[3], 0); o.scale.set(s * 0.8, s * 0.35, s * 0.7); o.updateMatrix(); capM.setMatrixAt(k, o.matrix); k++;
    }
    rockM.count = capM.count = k; scene.add(rockM); rockInst.rock = [rockM, capM];   // Schnee liegt auf den Flächen selbst (rockSnow); capM bleibt nur fürs Wegräumen geführt
  }

  // Bäume (manche mit Lichterketten)
  const bulbInst = new THREE.InstancedMesh(bulbGeometry(0.048), new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), 700);
  let bi = 0; const tmp = new THREE.Object3D(), bulbOwner = [], bulbRay = new THREE.Raycaster(), _bo = new THREE.Vector3(), _bd = new THREE.Vector3();   // bulbOwner: zu welchem Baum das Lämpchen gehört
  let placed = 0, tries = 0;
  while (placed < 190 && tries++ < 4000) {
    const a = rng() * Math.PI * 2, r = 10 + rng() * 90;
    const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); p.y = heightAt(p.x, p.z);
    if (houseObstacles.some((hp) => hp.distanceTo(p) < 4.8) || keepClear.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r)) continue;
    if (r < 40 && ROADS.some((rr) => Math.abs(r - rr) < 2.2)) continue;
    const sc = 0.8 + rng() * 0.9, t = buildTree(sc); t.position.copy(p); t.rotation.y = rng() * 6; placed++; const tr = (t.userData.kind === 'birch' ? 0.3 : 0.7) * sc + 0.25, keep = featuresFree(p.x, p.z, tr); if (keep) { scene.add(t); treeObs.push({ x: p.x, z: p.z, r: (t.userData.kind === 'birch' ? 0.3 : 0.7) * sc + 0.25 }); trees.push(t); } else if (trainOnly(p.x, p.z)) trainSite.dropped.trees.push({ x: p.x, z: p.z, r: tr }); else if (raceOnly(p.x, p.z, tr)) raceSite.dropped.trees.push({ x: p.x, z: p.z, r: tr });
    if (r < 40 && rng() > 0.55 && bi < 680) {
      if (keep) t.updateMatrixWorld(true);
      for (let k = 0; k < 14; k++) {   // Spirale um den Baum; jedes Lämpchen sitzt dort, wo ein Strahl von außen auf Zweige (Birke: Stamm, Äste) trifft
        const tt = k / 14, ang = tt * 14 + rng(), col = pick(BULB_COLORS); let hit = null;
        if (keep) for (let y = (0.8 + tt * 2.2) * sc; !hit && y > 0.5 * sc; y -= 0.12 * sc) {
          _bd.set(-Math.cos(ang), 0, -Math.sin(ang)); _bo.set(p.x, p.y + y, p.z).addScaledVector(_bd, -2.2 * sc); bulbRay.set(_bo, _bd); bulbRay.far = 2.4 * sc; hit = bulbRay.intersectObject(t, true)[0];
        }
        if (hit) { tmp.position.copy(hit.point).addScaledVector(_bd, -0.03); tmp.updateMatrix(); bulbOwner[bi] = t; bulbInst.setMatrixAt(bi, tmp.matrix); bulbInst.setColorAt(bi, hot(col, 2.0)); bi++; }
      }
    }
  }
  bulbInst.count = bi; bulbInst.instanceMatrix.needsUpdate = true; if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true; scene.add(bulbInst);

  // Schneefall (runde, weiche Flocken)
  const SNOW = 2200, SX = 90, SY = 32;
  const sPos = new Float32Array(SNOW * 3), sSpeed = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) { sPos[i * 3] = (rng() - 0.5) * SX; sPos[i * 3 + 1] = rng() * SY; sPos[i * 3 + 2] = (rng() - 0.5) * SX; sSpeed[i] = 0.5 + rng() * 1.1; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: flakeTex(), transparent: true, opacity: 0.95, depthWrite: false }));
  snowPts.frustumCulled = false; scene.add(snowPts); nearFlakes(snowPts.material);

  const FSN = 260, FX = 26, FY = 12, fPos = new Float32Array(FSN * 3), fSpd = new Float32Array(FSN);
  for (let i = 0; i < FSN; i++) { fPos[i * 3] = (rng() - 0.5) * FX; fPos[i * 3 + 1] = rng() * FY; fPos[i * 3 + 2] = (rng() - 0.5) * FX; fSpd[i] = 0.35 + rng() * 0.6; }
  const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fSnow = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.36, map: flakeTex(), transparent: true, opacity: 0.45, depthWrite: false })); fSnow.frustumCulled = false; scene.add(fSnow); nearFlakes(fSnow.material);

  // Figuren
  const coats = [0xc23b3b, 0x2f6fb3, 0x2f9e66, 0x8a4f9e, 0xd98b2b, 0xc2587a, 0x3a9aa6];
  const hats = [0xe5484d, 0x3fbf7f, 0xffc83d, 0x4a8bff, 0xd96bff];
  const figures = [];
  const nameList = names.length ? names : ['Zimt', 'Flocke', 'Nuss'];
  for (let i = 0; i < 12; i++) {
    const snowman = i >= 9;
    const g = snowman ? buildSnowman() : buildVillager({ coat: coats[i % coats.length], hat: pick(hats), scarf: pick(hats), lantern: i % 3 === 1, hair: pick([0x6a4a30, 0x3a2a20, 0xc9a45a]) });
    const start = doorPosition(1 + Math.floor(rng() * 24)); start.multiplyScalar(0.75);
    g.position.copy(start); scene.add(g);
    const f = { g, snowman, name: nameList[i % nameList.length], speed: snowman ? 0.55 : 0.9 + rng() * 0.5, state: 'idle', idle: rng() * 3, target: new THREE.Vector3(), phase: rng() * 10, hop: 0, wave: 0, walkTime: 0, targetHouse: null };
    g.traverse((o) => { o.userData.fig = f; });
    figures.push(f);
  }
  // Schlittschuhläufer auf dem Teich
  for (let i = 0; i < 2; i++) {
    const g = buildVillager({ coat: i ? 0x2f9e66 : 0xc23b3b, hat: pick(hats), scarf: pick(hats) }); scene.add(g);
    pondFx.skaters?.push(g.position);
    const f = { g, snowman: false, name: i ? 'Flocke' : 'Zimt', speed: 1, state: 'walk', idle: 0, target: new THREE.Vector3(), phase: i * 3, hop: 0, wave: 0, walkTime: 0, targetHouse: null,
      orbit: { r: skateArea.r * (i ? 0.45 : 0.68), l: skateArea.L * (i ? 0.45 : 0.68), speed: (i ? -0.5 : 0.38), a: i * 2.5 }, quotes: ['Wheee! Das Eis ist heute perfekt!', 'Schau mal, eine Pirouette! ... ups.', 'Kommst du mit aufs Eis?'] };
    g.traverse((o) => { o.userData.fig = f; }); figures.push(f);
  }
  // Rentiere (eins mit leuchtender Nase)
  ['Rudolf', 'Blitzen', 'Donner'].forEach((name, i) => {
    const g = buildReindeer(i === 0); const p = doorPosition(1 + i * 7); g.position.set(p.x * 0.6, 0, p.z * 0.6); scene.add(g);
    const f = { g, deer: true, snowman: false, name, speed: 0.7 + rng() * 0.3, state: 'idle', idle: rng() * 3, target: new THREE.Vector3(), phase: rng() * 10, hop: 0, wave: 0, walkTime: 0, targetHouse: null,
      quotes: ['Schnaub! Hast du eine Möhre?', 'Der Weihnachtsmann übt heute schon das Landen.', 'Mmh, hier riecht es nach Plätzchen!', 'Meine Nase leuchtet nur, wenn ich mich freue.'] };
    g.traverse((o) => { o.userData.fig = f; }); figures.push(f);
  });
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

  function chooseTarget(f) {
    const roll = rng(); f.targetHouse = null;
    if (roll < 0.14) { const a = rng() * 6.283; f.target.set(fire.x + Math.cos(a) * 3.9, 0, fire.z + Math.sin(a) * 3.9); f.faceTo = Math.atan2(-Math.cos(a), -Math.sin(a)); f.atFire = true; }
    else if (roll < 0.22) { const a = rng() * 6.283; f.target.set(stall.x, 0, stall.z); const dir = new THREE.Vector3(stall.fx, 0, stall.fz); f.target.addScaledVector(dir, 2.8); f.target.x += (rng() - 0.5) * 1.5; }
    else if (roll < 0.28) { const q = skateShore(1.4, rng()); f.target.set(q.x, 0, q.z); }   // ans Ufer der Schlittschuhbahn (nicht hinten in den Hang)
    else if (roll < 0.55) {
      const n = 1 + Math.floor(rng() * 24), hp = houses[n].position;
      const dir = new THREE.Vector3(-hp.x, 0, -hp.z).normalize();
      f.target.copy(hp).addScaledVector(dir, 3.7); f.target.x += (rng() - 0.5) * 0.8; f.targetHouse = n;
    } else if (roll < 0.8) { const a = rng() * Math.PI * 2, r = 4.2 + rng() * 3; f.target.set(Math.cos(a) * r, 0, Math.sin(a) * r); }
    else { const a = rng() * Math.PI * 2, r = 9 + rng() * 22; f.target.set(Math.cos(a) * r, 0, Math.sin(a) * r); }
    f.state = 'walk'; f.walkTime = 0; f.chkAt = 2; f.lx = f.g.position.x; f.lz = f.g.position.z;
  }

  const fireBenches = [0, 1, 2].map((k) => ({ x: fire.x + Math.cos(0.5 + k * 2.09) * 2.7, z: fire.z + Math.sin(0.5 + k * 2.09) * 2.7, r: 0.8 }));   // Sitzstämme am Lagerfeuer: nur für Figuren ein Hindernis
  let allBlockers = null;   // beim ersten Bild einmal zusammengesetzt (alle Hindernisse stehen dann fest)
  function updateFigure(f, dt) {
    if (f.held) return;   // Rentierflug: gehört gerade deerfly.js
    const g = f.g, P = g.userData.parts; f.phase += dt;
    if (f.orbit) {   // Schlittschuhläufer: gleiten auf der Schlittschuhbahn in Ellipsen (lang l entlang der Teichachse, breit r)
      const o = f.orbit; o.a += o.speed * dt;
      const ca = Math.cos(o.a), sa = Math.sin(o.a), sg = Math.sign(o.speed), tl = -sa * o.l * sg, tq = ca * o.r * sg;
      g.position.set(skateArea.x + pond.ax * ca * o.l - pond.az * sa * o.r, 0.06, skateArea.z + pond.az * ca * o.l + pond.ax * sa * o.r);
      g.rotation.y = Math.atan2(pond.ax * tl - pond.az * tq, pond.az * tl + pond.ax * tq);
      g.rotation.z = Math.sign(o.speed) * -0.12;
      const s = Math.sin(f.phase * 3);
      P.legL.rotation.x = s * 0.25; P.legR.rotation.x = -s * 0.25; P.armL.rotation.z = -0.9; P.armR.rotation.z = 0.9; P.armL.rotation.x = P.armR.rotation.x = 0;   // ausgebreitet nach außen
      f.wave = Math.max(0, f.wave - dt); f.hop = Math.max(0, f.hop - dt * 2.2);
      g.position.y += f.hop > 0 ? Math.sin((1 - f.hop) * Math.PI) * 0.5 : 0;
      return;
    }
    if (f.state === 'idle') { f.idle -= dt; if (f.idle <= 0) chooseTarget(f); }
    else {
      f.walkTime += dt;
      // festgelaufen (alle 2 s kaum vom Fleck gekommen, z. B. an einem Hindernis): ein neues Ziel suchen
      if (f.walkTime >= (f.chkAt || 2)) { if (f.walkTime > 2.5 && Math.hypot(g.position.x - f.lx, g.position.z - f.lz) < f.speed * 0.7) chooseTarget(f); f.lx = g.position.x; f.lz = g.position.z; f.chkAt = f.walkTime + 2; }
      const dx = f.target.x - g.position.x, dz = f.target.z - g.position.z, dist = Math.hypot(dx, dz);
      if (dist < 0.35 || f.walkTime > 30) {
        f.state = 'idle'; f.idle = 2 + rng() * 5;
        if (f.targetHouse) { f.wave = 1.6; const hp = houses[f.targetHouse].position; f.faceTo = Math.atan2(hp.x - g.position.x, hp.z - g.position.z); }
        else if (f.atFire) { f.faceTo = Math.atan2(fire.x - g.position.x, fire.z - g.position.z); f.idle = 6 + rng() * 6; }
        f.atFire = false;
      } else {
        // führt der gerade Weg durch die Mitte (Weihnachtsbaum), außen herum laufen
        let wx = dx, wz = dz; const px = g.position.x, pz = g.position.z, k = -(px * dx + pz * dz) / (dist * dist);
        if (k > 0 && k < 1 && Math.hypot(px + dx * k, pz + dz * k) < 5.4) { const r = Math.hypot(px, pz) || 1, s = px * dz - pz * dx >= 0 ? 1 : -1, out = r < 5.8 ? 0.35 : 0; wx = (-pz * s + px * out) / r; wz = (px * s + pz * out) / r; }
        const want = Math.atan2(wx, wz); g.rotation.y += angDiff(g.rotation.y, want) * Math.min(1, dt * 6);
        const sp = f.speed * Math.min(1, dist * 2 + 0.3);
        g.position.x += Math.sin(g.rotation.y) * sp * dt; g.position.z += Math.cos(g.rotation.y) * sp * dt;
      }
    }
    if (f.state === 'idle' && f.faceTo !== undefined) g.rotation.y += angDiff(g.rotation.y, f.faceTo) * Math.min(1, dt * 4);
    if (f.state === 'walk') f.faceTo = undefined;
    const pad = f.deer ? 0.75 : 0.2;   // Rentiere sind lang: mehr Abstand zu allem, damit Rumpf und Geweih nichts durchstoßen
    for (const hp of houseObstacles) {
      const ox = g.position.x - hp.x, oz = g.position.z - hp.z, d = Math.hypot(ox, oz), R = 2.7 + (f.deer ? 0.5 : 0);
      if (d < R && d > 0.001) { g.position.x = hp.x + (ox / d) * R; g.position.z = hp.z + (oz / d) * R; }
    }
    for (const b of (allBlockers ||= blockers.concat(extraBlockers, treeObs, rockSpots, fireBenches))) {
      const ox = g.position.x - b.x, oz = g.position.z - b.z, d = Math.hypot(ox, oz), R = b.r + pad;
      if (d < R && d > 0.001) { g.position.x = b.x + (ox / d) * R; g.position.z = b.z + (oz / d) * R; }
    }
    const cd = Math.hypot(g.position.x, g.position.z);
    if (cd < 4.7) { g.position.x *= 4.7 / cd; g.position.z *= 4.7 / cd; }

    const walking = f.state === 'walk', swing = walking ? Math.sin(f.phase * (f.snowman ? 5 : 9)) : 0;
    f.hop = Math.max(0, f.hop - dt * 2.2);
    const hopY = f.hop > 0 ? Math.sin((1 - f.hop) * Math.PI) * 0.45 : 0;
    if (f.deer) {
      g.position.y = (walking ? Math.abs(Math.sin(f.phase * 6)) * 0.04 : 0) + hopY;
      const L = P.legs, s6 = walking ? Math.sin(f.phase * 6) : 0;
      L[0].rotation.x = s6 * 0.6; L[3].rotation.x = s6 * 0.6; L[1].rotation.x = -s6 * 0.6; L[2].rotation.x = -s6 * 0.6;
      P.head.rotation.x = walking ? 0.1 : 0.45 + Math.sin(f.phase * 1.1) * 0.25;   // im Stehen: Kopf senken, schnuppern
    } else if (f.snowman) {
      g.position.y = Math.abs(swing) * 0.05 + hopY; g.rotation.z = swing * 0.06;
      P.armL.rotation.z = 1.0 + (walking ? swing * 0.2 : 0); P.armR.rotation.z = -1.0 + (walking ? swing * 0.2 : 0);
      P.armR.rotation.x = f.wave > 0 ? 0.45 : 0;
      if (f.wave > 0) P.armR.rotation.z = -0.5 + Math.sin(f.phase * 12) * 0.35;   // Astarm zeigt von Haus aus nach oben
    } else {
      g.position.y = (walking ? Math.abs(Math.sin(f.phase * 9)) * 0.05 : Math.sin(f.phase * 2) * 0.01) + hopY;
      P.legL.rotation.x = swing * 0.7; P.legR.rotation.x = -swing * 0.7; P.armL.rotation.x = -swing * 0.6; P.armR.rotation.x = swing * 0.6;
      if (f.wave > 0) { P.armR.rotation.x = 0.55; P.armR.rotation.z = 2.4 + Math.sin(f.phase * 12) * 0.35; } else P.armR.rotation.z = 0;
      P.head.rotation.z = walking ? 0 : Math.sin(f.phase * 1.3) * 0.08;
      if (P.tail) P.tail.rotation.x = 0.25 + (walking ? Math.sin(f.phase * 9) * 0.22 : Math.sin(f.phase * 1.4) * 0.06);
      if (P.breath) { const c = (f.phase * 0.32) % 1, on = c < 0.55; P.breath.visible = on; P.breath.material.opacity = on ? (1 - c / 0.55) * 0.5 : 0; P.breath.position.z = 0.26 + c * 0.55; P.breath.position.y = 1.02 + c * 0.12; const bs = 0.1 + c * 0.45; P.breath.scale.set(bs, bs, 1); }
    }
    f.wave = Math.max(0, f.wave - dt);
  }

  // Sprechblasen
  const bubbles = [];
  function say(f, text) {
    if (cabin?.here) return;   // im Häuschen kommen keine Rufe von draußen
    bubbles.filter((b) => b.f === f).forEach((b) => { b.el.remove(); bubbles.splice(bubbles.indexOf(b), 1); });
    const el = document.createElement('div'); el.className = 'bubble';
    el.innerHTML = '<b></b>: <span></span>'; el.querySelector('b').textContent = f.name; el.querySelector('span').textContent = text;
    bubblesEl.append(el); requestAnimationFrame(() => el.classList.add('show'));
    bubbles.push({ f, el, until: performance.now() + 4500 });
    f.hop = 1; f.wave = 1.4; f.state = 'idle'; f.idle = 4.5;
  }
  const randomQuote = (f) => { if (f?.quotes && rng() > 0.25) return pick(f.quotes); const all = [...quotes, ...getHints(), ...(sonn?.hints() || [])]; return all.length ? pick(all) : 'Frohe Weihnachten!'; };
  const v = new THREE.Vector3();
  function updateBubbles(now) {
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (cabin?.here) { b.el.style.opacity = 0; continue; }
      if (now > b.until) { b.el.classList.remove('show'); const el = b.el; setTimeout(() => el.remove(), 300); bubbles.splice(i, 1); continue; }
      v.set(b.f.g.position.x, b.f.g.position.y + (b.f.snowman ? 2.05 : 1.95), b.f.g.position.z).project(tp.cam);
      const far = camera.position.distanceTo(b.f.g.position) > (mode === 'walk' || ride.on || fly?.on ? 35 : 120);   // Rufe von weit weg (z. B. vom Hang) nicht quer über die Landschaft zeigen
      if (v.z > 1 || far) { b.el.style.opacity = 0; continue; }
      let x = (v.x * 0.5 + 0.5) * innerWidth, tail = 0;
      if (Math.abs(v.x) <= 1.05) { const half = b.el.offsetWidth / 2, cx = Math.max(half + 6, Math.min(innerWidth - half - 6, x)); tail = Math.max(14 - half, Math.min(half - 14, x - cx)); x = cx; }   // am Rand (Handy hochkant) bleibt die Blase ganz lesbar
      b.el.style.setProperty('--tail', tail + 'px'); b.el.style.left = x + 'px'; b.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px'; b.el.style.opacity = '';
    }
  }

  // Goldener Funkenregen, wenn ein Türchen geöffnet wird
  const sparkPool = [];
  for (let i = 0; i < 90; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: i % 3 ? 0xffd060 : 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sp.visible = false; sp.userData = { life: 0, v: new THREE.Vector3() }; scene.add(sp); sparkPool.push(sp); }
  let sparkIdx = 0;
  function spawnBurst(n) {
    const h = houses[n], u = h.userData; h.updateMatrixWorld(true);
    const o = h.localToWorld(new THREE.Vector3(u.doorX ?? 0, 1.0, u.d / 2 + 0.5)), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(h.quaternion);
    for (let i = 0; i < 60; i++) { const sp = sparkPool[sparkIdx++ % sparkPool.length], d = sp.userData; sp.position.copy(o); d.life = 1; d.v.set((Math.random() - 0.5) * 2.6, 1 + Math.random() * 2.6, (Math.random() - 0.5) * 2.6).addScaledVector(fwd, 1.5 + Math.random() * 2.5); sp.visible = true; const sc = 0.1 + Math.random() * 0.2; sp.scale.set(sc, sc, 1); sp.userData.sc = sc; }
  }

  // Zustand der Häuser: gesperrt (dunkel) / verfügbar (leuchtet) / geöffnet (Tür offen, warmes Licht)
  function setDoorStates(doors) {
    for (const d of doors) {
      const u = houses[d.n].userData, on = d.unlocked;
      const state = d.opened ? 'opened' : on ? 'available' : 'locked';
      if (u.state !== state) {
        u.state = state; u.plaque.material.map.dispose(); u.plaque.material.map = plaqueTexture(d.n, state); u.plaque.material.needsUpdate = true;
      }
      u.on = on;
      u.windows.forEach((m) => m.color.copy(on ? WIN_ON : WIN_OFF));
      u.bulbs.forEach((b) => chain.setColorAt(b.i, on ? b.on : BULB_OFF)); chain.instanceColor.needsUpdate = true;
      u.lantern.material.color.copy(on ? hot(0xffc66a, 2.0) : BULB_OFF);
      u.glowSprites.forEach((s) => { s.material.opacity = on ? s.userData.onOpacity * (1 - .63*(winter?.amount.value || 0)) : 0; s.visible = on; });   // Deckkraft 0 = unsichtbar: gar nicht erst zeichnen
      u.groundGlow.material.opacity = d.opened ? 0.7 : on ? 0.45 : 0; u.groundGlow.visible = on; driftGlow();
      u.halo.visible = state !== 'locked'; u.smoke.forEach((s) => { s.visible = on; });
      u.doorway.material.color.copy(d.opened ? hot(0xffd890, 1.0) : new THREE.Color(0x2a1c14));
      u.doorTarget = d.opened ? -1.75 : 0;
      u.gift.visible = state === 'available';
      if (u.cat) u.cat.visible = on;
      u.rays.material.opacity = d.opened ? 0.06 : 0; u.rays.visible = !!d.opened;
      if (u.state === 'opened' && u.prevState === 'available') spawnBurst(d.n);
      u.prevState = u.state;
    }
  }

  function focusDoor(n, dur = 1.6) {
    if (mode === 'walk') { walkToDoor(n, dur); return; }
    const hp = houses[n].position, inward = new THREE.Vector3(-hp.x, 0, -hp.z).normalize();
    const toTarget = hp.clone().add(new THREE.Vector3(0, 1.3, 0));
    const toPos = hp.clone().addScaledVector(inward, 9).add(new THREE.Vector3(0, 4.6, 0));
    tween = { t: 0, dur, fromT: controls.target.clone(), toT: toTarget, fromP: camera.position.clone(), toP: toPos };
    controls.autoRotate = false;
  }
  const shakeDoor = (n) => { houses[n].userData.shake = 0.7; audio?.woodStep?.(0.9); setTimeout(() => audio?.woodStep?.(0.7), 140); };   // verschlossen: zweimal Klopfen und das Türschild blinkt kurz rot

  // ---------- Spaziergang (Ich-Perspektive) ----------
  // Rechner: WASD / Pfeiltasten laufen, Maus ziehen = umschauen, Shift = rennen, E / Klick = Haus öffnen.
  // Handy: Joystick links zum Laufen, rechts wischen = umschauen, Tippen = Haus / Figur.
  let mode = 'walk';
  const EYE = 1.65, WALK_FOV = 68, ORBIT_FOV = 50;
  const player = { x: 0, z: 9, yaw: 0, pitch: -0.05, vx: 0, vz: 0, bob: 0, y: 0, jy: 0, vy: 0, lay: 0 };
  const keys = new Set(), joy = { x: 0, y: 0, id: null };
  const joyEl = document.getElementById('joy'), joyKnob = document.getElementById('joy-knob');
  const lookEl = document.getElementById('look'), lookKnob = document.getElementById('look-knob'), lookPad = { x: 0, y: 0, id: null };
  const touchCapable = (matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches));
  const drunk = createDrunk({ canvas, camera, reduced: REDUCED });   // zu viel Glühwein (drunk.js)
  const uiBlocked = () => !document.getElementById('modal').hidden || !document.getElementById('mapview').hidden || !document.getElementById('intro').hidden || drunk.out();   // auch: Glühwein-Blackout
  const playerBlockers = [{ x: 0, z: 0, r: 4.9 }, { x: fire.x, z: fire.z, r: 1.2 }, { x: fire.wood.x, z: fire.wood.z, r: 0.45 }, { x: stall.x, z: stall.z, r: 2.3 }, ...extraBlockers];
  for (const c of rockSpots) if (c.stump ? c.r > 0.44 : c.r > 0.85) playerBlockers.push({ x: c.x, z: c.z, r: c.r + 0.15 });   // nur große Brocken sperren (kleine überfährt/umläuft man)
  Object.values(houses).forEach((h) => { h.updateMatrixWorld(true); h.userData.q = h.quaternion.clone(); h.userData.invQ = h.quaternion.clone().invert(); });
  const _v = new THREE.Vector3();
  let wtween = null, nearN = null, nearT = null, nearLabel = null, peek = null;
  // Freischaltung (unlocks.js, world.setDay): LK.open[key] = false -> gesperrt. Dinge/Hindernisse mit lock: key fehlen dann, solche mit onlyLocked: key (Hinweisschilder) gibt es nur dann.
  const LK = { open: {}, days: null, upTo: 24, iso: date, ready: false };
  const shut = (k) => !!k && LK.open[k] === false;
  const thingOff = (t) => !!t.gone || (t.lvl !== undefined && t.lvl !== (cabin?.level ?? 0)) || shut(t.lock) || (!!t.onlyLocked && !shut(t.onlyLocked)) || (gasthof?.level === 1 && !t.og);   // og: oben im Berggasthof; gone: noch nicht da (Teile der Krippe)
  let curl = null;   // Eisstockschießen (curling.js), wird weiter unten angelegt
  let carve = null;   // Eisschnitzerei am Teich (icecarve.js), fast ganz zuletzt angelegt
  let chimes = null;   // Glockenspiel am Weihnachtsmarkt (glockenspiel.js), danach
  let cans = null;     // Dosenwerfen am Weihnachtsmarkt (dosenwerfen.js), gleich nach dem Glockenspiel
  let snow = null;   // Schneeballschlacht (snowfight.js), dito
  let bake = null;   // Backstube (bakery.js), dito
  let train = null;  // PolarXpress (train.js), dito
  let race = null;   // Schneemobil-Rennen (race.js), dito
  let village = null;   // Lebendigeres Dorf (village.js), nach allen anderen Orten angelegt
  let greet = null;     // Grüße aus dem Norden (nordgruss.js), ganz zuletzt
  let cabin = null;     // das eigene Blockhaus (cabin.js), ganz zuletzt
  let church = null;    // Dorfkirche mit Puppenspiel im Turm (church.js), nach den gestalteten Wegen
  let books = null;     // Buchhandlung von innen (bookshop.js), gleich nach dem Dorf
  let cafeIn = null;    // Café Zimtstern von innen (cafe.js), ebenso
  let laden = null;     // Weihnachtsladen (weihnachtsladen.js): Haus und drei Ebenen innen
  let sonn = null;      // Sonnwendfeuer neben dem Weihnachtsladen (sonnwend.js): Aushang, Holzstoß, Feuer am Tag der Wintersonnenwende
  let hall = null;      // Warteraum im Dorfbahnhof (waitingroom.js), ebenso
  let npHall = null;    // Warteraum am Bahnhof Nordpol (dasselbe Modul)
  let ski = null;       // Skihang mit Sessellift (skihang.js), nach dem Blockhaus
  let bully = null;     // fahrbarer Pistenbully am Pistenrand (pistenbully.js), gleich nach dem Skihang
  let apres = null;     // Après-Ski-Hütte oben am Skihang (apreski.js), gleich nach dem Hang
  let sauna = null;    // Fasssauna hinter dem ersten Iglu (sauna.js)
  let kick = null;      // Norwegische Schiebeschlitten im Umland (schlitten.js), ganz zuletzt bei den Schneewellen
  const ways = [];      // gestaltete Wege (ways.js)
  let graukatze = null; // die graue Katze vor dem Blockhaus (graukatze.js)
  let herd = null;      // Rentierherde im Umland (herd.js), nach allen festen Dingen
  let schneeschuh = null;   // Schneeschuhwanderer auf ihrer Runde im Südosten (schneeschuh.js)
  let griesgram = null; // der Weihnachtsmuffel hinter den Tannen (griesgram.js), ganz zuletzt
  let lost = null;      // verlorene Geschenke (lostgift.js)
  let lantern = null;   // Laternenumzug (lantern.js)
  let fly = null;       // Rentierflug nach einer Tasse vom Glühweinstand (deerfly.js)
  // „Drinnen“: Backstube, Blockhaus oder Buchhandlung – jede hat eine eigene Szene, eigene Kollision und eigene Knöpfe
  const indoor = {
    get on() { return !!(bake?.on || cabin?.on || books?.on || cafeIn?.on || laden?.on || hall?.on || npHall?.on); }, get inside() { return !!(bake?.inside || cabin?.inside || books?.inside || cafeIn?.inside || laden?.inside || hall?.inside || npHall?.inside); }, cur: () => (npHall?.on ? npHall : hall?.on ? hall : cabin?.on ? cabin : books?.on ? books : cafeIn?.on ? cafeIn : laden?.on ? laden : bake), get interior() { return indoor.cur().interior; },
    walk: (...a) => indoor.cur().walk(...a), escape: () => indoor.cur().escape(), tap: (x, y) => indoor.cur().tap(x, y), outsidePose: () => indoor.cur().outsidePose(), exit: (q) => { bake?.exit(q); cabin?.exit(q); books?.exit(q); cafeIn?.exit(q); laden?.exit(q); hall?.exit(q); npHall?.exit(q); },
  };
  let np = null;     // Nordpol (northpole.js): Ziel des Zugs ab Heiligabend, eigene Szene
  // Blick ins Iglu: man gleitet hinein (niedrige Augenhöhe), Umschauen geht, Loslaufen führt wieder hinaus
  function startPeek() {
    if (peek || mode !== 'walk' || uiBlocked() || !iglooPeek.group || indoor.on || train.on) return;
    const ig = iglooPeek.igl; ig.updateMatrixWorld(true);
    const pos = ig.localToWorld(new THREE.Vector3(0, 0, 1.5)), d = new THREE.Vector3(0, 0, -1).applyQuaternion(ig.quaternion);
    peek = { t: 0, x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1: pos.x, z1: pos.z, yaw1: Math.atan2(-d.x, -d.z), pitch1: 0.02 };
    iglooPeek.group.visible = true; wtween = null; player.vx = player.vz = 0; nearN = null; nearT = null; nearLabel = null; onNearDoor?.(null);
    opts.onThing?.('igloo');
  }
  function endPeek() {
    if (!peek) return; peek = null; iglooPeek.group.visible = false;
    const f = iglooPeek.front, ig = iglooPeek.igl, dx = ig.position.x - f.x, dz = ig.position.z - f.z;
    player.x = f.x; player.z = f.z; player.yaw = Math.atan2(-dx, -dz); player.pitch = -0.05; player.vx = player.vz = 0;
  }
  let thingScore = 0;
  function findNearThing() {   // in Reichweite UND angeschaut; thingScore = wie genau
    const inReach = (t) => Math.hypot(player.x - t.x, player.z - t.z) < t.r;
    const busy = grove.chop ? grove.chop.sp.thing : fish.on ? fish.thing : null;   // beim Fällen und Angeln bleibt der Knopf bei der begonnenen Sache
    if (busy && !thingOff(busy) && inReach(busy)) { thingScore = -1; return busy; }
    let best = null, bs = Infinity;
    for (const t of things) {
      if (thingOff(t) || !inReach(t)) continue;
      const p = t.see || t, s = skate.on && t === skateBench.thing ? 0 : lookScore(player, p.x, p.z, { w: t.w, up: t.up, held: t === nearT });   // Schlittschuhe ausziehen geht auch im Vorbeigleiten
      if (s !== null && s < bs) { bs = s; best = t; }
    }
    if (skate.on && !skate.enter && best !== skateBench.thing && skateOut()) { thingScore = 0; return skateExit; }   // am Eisrand überall: ausziehen und ans Ufer steigen
    thingScore = bs; return best;
  }
  function interact() { if (nearN) onDoorClick(nearN); else if (nearT && !thingOff(nearT)) nearT.action(); }
  // Fußspuren im Schnee (die letzten 160 bleiben liegen)
  const FP = 160, prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.46), new THREE.MeshBasicMaterial({ color: 0x4b5788, map: canvasTex(64, (g, w) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w * 0.5, w * 0.34, w * 0.22, w * 0.3, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(w * 0.5, w * 0.82, w * 0.15, w * 0.14, 0, 0, 7); g.fill(); }), transparent: true, opacity: 0.6, depthWrite: false }), FP);
  prints.count = 0; prints.frustumCulled = false; scene.add(prints);
  winter?.swap(prints,null);
  let pn = 0, stride = 0, foot = 1; const _po = new THREE.Object3D(); _po.rotation.order = 'YXZ';
  function addPrint() {
    if (gasthof?.dielen) { audio?.woodStep?.(); return; }
    foot = -foot; const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), x = player.x + cy * 0.15 * foot, z = player.z - sy * 0.15 * foot;
    _po.position.set(x, heightAt(x, z) + 0.035, z); _po.rotation.set(-Math.PI / 2, player.yaw, 0);
    _po.updateMatrix();
    audio?.step(Math.min(1, Math.hypot(player.vx, player.vz) / 7.5), (!winter || winter.amount.value < .5) && Math.hypot(x, z) < 7.3 ? 'stone' : onPath(x, z, 0.3) ? 'path' : 'snow'); if (podest > 0.1) return; prints.setMatrixAt(pn % FP, _po.matrix); pn++; prints.count = Math.min(FP, pn); prints.instanceMatrix.needsUpdate = true;
  }

  let colliders = null;   // Bäume + feste Hindernisse, beim ersten Aufruf einmal zusammengesetzt (danach kommt nichts mehr dazu)
  function rinkBoard() {   // Bande als dünner Ring um das Eis der Eisstockbahn: wer ihr näher als 0,35 m kommt, wird auf seine Seite zurückgeschoben (außer im Durchgang vorne)
    const n = stadiumNormal(rinkS, player.x, player.z), sd = n.d - rinkS.r; if (Math.abs(sd) >= 0.35) return;
    const t = (player.x - rinkS.x0) * rinkS.ax + (player.z - rinkS.z0) * rinkS.az, q = (player.z - rinkS.z0) * rinkS.ax - (player.x - rinkS.x0) * rinkS.az;
    if (t < 0 && Math.abs(q) < curling.gap - 0.1) return;
    const k = rinkS.r + (sd < 0 ? -0.35 : 0.35); player.x = n.cx + n.nx * k; player.z = n.cz + n.nz * k;
    if (walkIce.on || sd < 0) { const vn = player.vx * n.nx + player.vz * n.nz; if (vn * sd < 0) { player.vx -= 1.4 * vn * n.nx; player.vz -= 1.4 * vn * n.nz; } }   // auf dem Eis prallt man ab
  }
  // Weltgrenze r 96: entlang der Rennstrecke reicht die Welt weiter (Korridor, Mittellinie ± 7 m; bis 3 m daneben wird auf den Rand zurückgeschoben, sonst gilt der Kreis)
  const RACE_KEEP = HALF + 4;
  function raceKeep(x, z) {
    const P = raceSite.pts; let b = 0, bd = 1e18; for (let i = 0; i < P.length; i++) { const d = (P[i][0] - x) ** 2 + (P[i][1] - z) ** 2; if (d < bd) { bd = d; b = i; } }
    const d = Math.sqrt(bd); if (d <= RACE_KEEP) return { x, z }; if (d > RACE_KEEP + 3) return null;
    const p = P[b], k = RACE_KEEP / d; return { x: p[0] + (x - p[0]) * k, z: p[1] + (z - p[1]) * k };
  }
  // Weltgrenze (plaetze.js WELT): drin ist, wer im Kreis, in einem Gebiet oder im Korridor der Rennstrecke steht; sonst an den nächsten Rand
  function worldKeep() {
    const x = player.x, z = player.z, rr = Math.hypot(x, z); if (rr <= WELT.radius) return;
    let bx = x * WELT.radius / rr, bz = z * WELT.radius / rr, bd = rr - WELT.radius;
    for (const P of WELT.gebiete) {
      let inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [ax, az] = P[j], [cx, cz] = P[i];
        if ((cz > z) !== (az > z) && x < ax + (z - az) / (cz - az) * (cx - ax)) inside = !inside;
        const dx = cx - ax, dz = cz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z);
        if (d < bd) { bd = d; bx = px; bz = pz; }
      }
      if (inside) return;
    }
    const q = raceKeep(x, z) || { x: bx, z: bz }; player.x = q.x; player.z = q.z;
  }
  const solidAt = (x, z) => { const px = player.x, pz = player.z; player.x = x; player.z = z; collidePlayer(true); const hit = Math.hypot(player.x - x, player.z - z) > 0.02; player.x = px; player.z = pz; return hit; };   // steht dort etwas im Weg?
  function collidePlayer(sled = false) {   // sled: das Schneemobil (passt durch die Röhre des Tunnelbergs)
    for (let it = 0; it < 2; it++) {
      for (let n = 1; n <= 24; n++) {
        const h = houses[n], u = h.userData, dx = player.x - h.position.x, dz = player.z - h.position.z;
        if (dx * dx + dz * dz > 40) continue;
        _v.set(dx, 0, dz).applyQuaternion(u.invQ);
        const plan = winter?.amount.value >= .5 && u.snowPlan;
        const hx = u.w / 2 + (plan ? .47 : .68), hzF = u.d / 2 + 1.22;
        const hzB = (plan ? plan.depth-plan.shift : u.d / 2) + .75;
        if (Math.abs(_v.x) < hx && _v.z > -hzB && _v.z < hzF) {
          const px = hx - Math.abs(_v.x), pzB = _v.z + hzB, pzF = hzF - _v.z, m = Math.min(px, pzB, pzF);
          if (m === px) _v.x = Math.sign(_v.x || 1) * hx; else if (m === pzB) _v.z = -hzB; else _v.z = hzF;
          _v.applyQuaternion(u.q); player.x = h.position.x + _v.x; player.z = h.position.z + _v.z;
        }
      }
      bake.collide();   // Backstube: Kasten statt Kreis
      cabin?.collide();  // Blockhaus ebenso
      gasthof?.collide(sled || !!ski?.busy);   // Berggasthof: beide Stockwerke, auf Ski und Schneemobil ein fester Klotz
      church?.collide();  // Kirche: Turm, Schiff und Apsis als Kästen
      sauna?.collide();   // Fasssauna: Wand bis auf die Tür, Bänke und Ofen
      village?.collide();  // Café und Buchhandlung (Kasten)
      if (!sled) herd?.collide();  // nicht durch die Rentiere der Herde hindurch
      train?.collide(sled, (glacier?.lift || 0) > 3);  // Bahnhof (Bahnsteig nur über die Treppen), Tunnelberg, Viadukt-Pfeiler, stehender Zug
      rinkBoard();           // Bande der Eisstockbahn: nur vorne durch den Durchgang aufs Eis
      if (!_bore) for (const c of (colliders ||= treeObs.concat(playerBlockers))) {   // in der Röhre gelten nur die Tunnelwände, nicht die Tannen oben auf dem Berg
        const ox = player.x - c.x, oz = player.z - c.z; if (ox > c.r || ox < -c.r || oz > c.r || oz < -c.r) continue;   // das Billigste zuerst: hier geht es durch über tausend Hindernisse
        if (!sled ? thingOff(c) : !!c.gone || shut(c.lock) || (!!c.onlyLocked && !shut(c.onlyLocked))) continue;   // Freischaltung: gesperrte Dinge sind weg, Hinweisschilder nur solange gesperrt
        const d = Math.hypot(ox, oz);
        if (d < c.r && d > 0.001) { player.x = c.x + (ox / d) * c.r; player.z = c.z + (oz / d) * c.r; }
      }
      if (!sled) glacier?.collide();   // Gletscherhöhle: glatte Wände
    }
    worldKeep();
  }

  function beforeDoor(n) {   // steht man vor der Tür dieses Hauses?
    const h = houses[n], u = h.userData; _v.set(player.x - h.position.x, 0, player.z - h.position.z).applyQuaternion(u.invQ);
    return _v.z > u.d / 2 + 0.4 && _v.z < u.d / 2 + 3.3 && Math.abs(_v.x-(u.doorX ?? 0)) < 2.3;
  }
  function findNearDoor(limit = Infinity) {   // Tür, vor der man steht UND die man anschaut (limit: etwas anderes, das genauer angeschaut wird)
    let best = null, bs = limit;
    for (let n = 1; n <= 24; n++) {
      if (!beforeDoor(n)) continue;
      const h = houses[n], u = h.userData; _v.set(u.doorX ?? 0, 0, u.d / 2).applyQuaternion(u.q);
      const s = lookScore(player, h.position.x + _v.x, h.position.z + _v.z, { w: 1.1, held: n === nearN });
      if (s !== null && s - 0.1 < bs) { bs = s - 0.1; best = n; }
    }
    return best;
  }

  function walkToDoor(n, dur = 1.6) {
    fly?.stop(true); ski?.stop(true); curl.stop(true); carve?.stop(true); chimes?.stop(); church?.stopOrgan?.(); cans?.stop(); snow.stop(true); indoor.exit(true); np.exit(true); train.exit(true); stopSkate(true); exitSnowmobile(true); bully?.exit(true); hopOffRide(true); stopFishing(); stopChop(); village?.stand(true);
    const h = houses[n], u = h.userData, front = new THREE.Vector3(0, 0, 1).applyQuaternion(u.q);
    const dist = u.d / 2 + 3.1, offset = u.doorX ?? 0;
    const x1 = h.position.x + front.x * dist + front.z*offset, z1 = h.position.z + front.z * dist - front.x*offset;
    wtween = { t: 0, dur: Math.max(dur, 0.01), x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1, z1, yaw1: Math.atan2(front.x, front.z), pitch1: -0.12 };
    player.vx = player.vz = 0;
  }

  function setMode(m) {
    if (m === mode) return;
    if (m !== 'walk') { fly?.stop(true); ski?.stop(true); kick?.stop(true); curl.stop(true); carve?.stop(true); chimes?.stop(); church?.stopOrgan?.(); cans?.stop(); snow.stop(true); indoor.exit(true); np.exit(true); train.exit(true); stopSkate(true); exitSnowmobile(true); bully?.exit(true); hopOffRide(true); stopFishing(); stopChop(); village?.stand(true); }
    mode = m;
    const walk = m === 'walk';
    if (!walk) document.exitPointerLock?.();
    controls.enabled = !walk; setFov(walk ? WALK_FOV : ORBIT_FOV);
    if (walk) { controls.autoRotate = false; tween = null; }
    else {
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      controls.target.set(player.x + fx * 6, 1, player.z + fz * 6); camera.position.set(player.x - fx * 10, 9, player.z - fz * 10); camera.rotation.set(0, 0, 0); controls.update();
    }
    syncUi();
    try { localStorage.setItem('mode', m); } catch { /* egal */ }
  }
  function syncUi() {
    if (joyEl) joyEl.hidden = !(mode === 'walk' && touchCapable);
    if (lookEl) lookEl.hidden = !(mode === 'walk' && touchCapable);
    onModeChange?.(mode);
  }

  // Glühwein-Blackout: stehen bleiben und alles Gehaltene loslassen (Tasten, beide Steuerknüppel, Wischen, Zoom-Finger)
  function standStill() {
    keys.clear(); grove.hold = false; wtween = null; look = null; pinch = null; tpts.clear(); player.vx = player.vz = 0;
    joy.id = lookPad.id = null; joy.x = joy.y = lookPad.x = lookPad.y = 0;
    for (const [el, knob] of [[joyEl, joyKnob], [lookEl, lookKnob]]) if (el) { knob.style.transform = ''; el.classList.remove('active'); el.style.left = el.style.top = el.style.bottom = ''; }
  }

  let gasthof = null, huettenweg = null;   // Berggasthof am Gipfel (gasthof.js), gleich nach der Après-Ski-Terrasse
  let podest = 0, zumSprung = null;   // Höhe über dem Boden auf dem Stationsdeck; Laternenweg zur Schanze (schanzenweg.js)
  function updateWalk(dt) {
    const blocked = uiBlocked();
    if (blocked && document.pointerLockElement === canvas) document.exitPointerLock?.();
    if (drunk.out()) { standStill(); return; }
    if (fly?.on) {   // Rentierflug (deerfly.js): eigene Steuerung und Kamera, kein Knopf am Blick
      if (blocked) { keys.clear(); joy.x = joy.y = 0; }
      fly.update(dt, blocked);
      if (nearT || nearN) { nearN = null; nearT = null; nearLabel = null; onNearDoor?.(null); }
      return;
    }
    if (curl.on) { if (blocked) { keys.clear(); lookPad.x = lookPad.y = 0; } curl.update(dt, keys, grove.hold, lookPad.x, blocked); return; }
    if (carve?.on) { if (blocked) { lookPad.x = lookPad.y = 0; } keys.clear(); joy.x = joy.y = 0; carve.update(dt, blocked); return; }   // Eisschnitzerei: eigene Kamera
    if (chimes?.on) { if (blocked) { lookPad.x = lookPad.y = 0; } keys.clear(); joy.x = joy.y = 0; chimes.update(dt, blocked); return; }   // Glockenspiel: eigene Kamera
    if (cans?.on) { if (blocked) { lookPad.x = lookPad.y = 0; } keys.clear(); joy.x = joy.y = 0; cans.update(dt, blocked); return; }   // Dosenwerfen: eigene Kamera
    if (kick?.on) { if (blocked) lookPad.x = lookPad.y = 0; kick.update(dt, blocked); return; }   // Schiebeschlitten: eigene Kamera, Lenken über Tasten/Joystick
    if (sled.on && !blocked) { rideSled(dt); return; }
    if (ride.on && !blocked) { rideCamera(dt); return; }
    wheelieRest(dt);
    if (sm.on && !blocked) { driveSnowmobile(dt); return; }
    if (bully?.on && !blocked) { bully.drive(dt, keys); return; }   // Pistenbully (pistenbully.js): eigene Fahrt, Kamera in der Kabine
    if (ski?.busy && !blocked) { ski.drive(dt); return; }   // Skihang: auf Ski/Brett, an der Liftschlange, im Sessel
    if (village?.sitting) {   // am Café-Tisch oder Lagerfeuer: nur umschauen; Loslaufen oder X steht auf, E = trinken
      const move = !blocked && (['KeyW', 'KeyA', 'KeyS', 'KeyD'].some((k) => keys.has(k)) || Math.hypot(joy.x, joy.y) > 0.35);
      if (!blocked) { if (lookPad.x || lookPad.y) { player.yaw -= lookPad.x * Math.abs(lookPad.x) * 2.6 * dt; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch + lookPad.y * Math.abs(lookPad.y) * 1.5 * dt)); } player.yaw -= ((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)) * 1.9 * dt; }
      village.sitView(dt, move);
      const nt = blocked || !village.sitting ? null : village.sipThing();
      if (nt !== nearT || nearN) { nearN = null; nearT = nt; nearLabel = nt ? nt.label : null; onNearDoor?.(nt ? { kind: 'thing', label: nt.label } : null); }
      return;
    }
    if (blocked) { keys.clear(); joy.x = joy.y = 0; }
    // Eingabe
    let kf = 0, ks = 0, run = false;
    if (!blocked) {
      kf = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      ks = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0); player.yaw += turn * 1.9 * dt;
      if (lookPad.x || lookPad.y) { player.yaw -= lookPad.x * Math.abs(lookPad.x) * 2.6 * dt; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch + lookPad.y * Math.abs(lookPad.y) * 1.5 * dt)); }
    }
    const mag = Math.min(1, Math.hypot(kf + joy.x * 0, ks) + Math.hypot(joy.x, joy.y));
    if (gasthof?.on) { gasthof.walk(dt, kf, ks, run, joy, blocked); return; }
    if (cabin?.seated) { cabin.walk(dt, kf, ks, run, joy, blocked); return; }   // auf dem Sofa im Blockhaus: Kamera ruht, Loslaufen steht auf
    if (indoor.inside) { indoor.walk(dt, kf, ks, run, joy, blocked); return; }   // in Backstube oder Blockhaus: eigener Raum, eigene Kollision, eigene Knöpfe
    if (train.riding) { train.walk(dt, kf, ks, run, joy, blocked); return; }   // im Zug: Wagen-Koordinaten, Sitzplätze, Theke
    if (np.here) { np.walk(dt, kf, ks, run, joy, blocked); return; }          // am Nordpol: eigene Welt, eigene Kollision und Knöpfe
    if (skate.on) { rideSkate(dt, kf, ks, run); return; }
    if (peek) {
      peek.t += dt; const k = Math.min(1, peek.t / 1.6), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      if (peek.t > 1.0 && (mag > 0.1 || kf || ks)) { endPeek(); }
      else {
        if (k < 1) { player.x = peek.x0 + (peek.x1 - peek.x0) * e; player.z = peek.z0 + (peek.z1 - peek.z0) * e; let dy = peek.yaw1 - peek.yaw0; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; player.yaw = peek.yaw0 + dy * e; player.pitch = peek.pitch0 + (peek.pitch1 - peek.pitch0) * e; }
        player.y = 0.95 + (1 - e) * 0.7; camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
        return;
      }
    }
    if (fish.on && mag > 0.1) stopFishing();   // Loslaufen legt die Angel weg
    if (grove.chop && mag > 0.1) stopChop();                 // Loslaufen unterbricht das Fällen (der Fortschritt am Baum bleibt)
    if (mag > 0.1 && wtween) wtween = null;                  // eigene Bewegung bricht das automatische Hingehen ab
    if (wtween) {
      wtween.t += dt; const k = Math.min(1, wtween.t / wtween.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      player.x = wtween.x0 + (wtween.x1 - wtween.x0) * e; player.z = wtween.z0 + (wtween.z1 - wtween.z0) * e;
      let dy = wtween.yaw1 - wtween.yaw0; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      player.yaw = wtween.yaw0 + dy * e; player.pitch = wtween.pitch0 + (wtween.pitch1 - wtween.pitch0) * e;
      if (wtween.collide) collidePlayer();
      if (k >= 1) wtween = null;
      player.bob += dt * 6 * (1 - Math.abs(2 * k - 1));
    } else {
      const kbLen = Math.hypot(kf, ks);
      const useKb = kbLen > 0, len = useKb ? kbLen : Math.hypot(joy.x, joy.y);
      const speed = useKb ? (run ? 5.2 : 3.0) : (len > 0.08 ? 0.9 + Math.min(1, len) * 3.9 : 0);   // Joystick: stufenlos von Schlendern bis Rennen
      const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, ss = len > 0.01 ? (useKb ? ks : joy.x) / len : 0;
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      let tx = (-sy * ff + cy * ss) * speed, tz = (-cy * ff - sy * ss) * speed;
      { const w = drunk.stagger(); if (w) [tx, tz] = [tx * Math.cos(w) - tz * Math.sin(w), tx * Math.sin(w) + tz * Math.cos(w)]; }   // Glühwein: torkelnder Gang (nur zu Fuß im Dorf)
      // Glatteis: ohne Schlittschuhe schlittert man auf Teich und Eisstockbahn wie am Nordpol (gleiche Haftung ICE_GRIP): Tempo folgt der Eingabe nur träge, ohne Eingabe rutscht man weiter
      const ice = !snow.on && pondSd(player.x, player.z) < -0.15;
      if (ice !== walkIce.on) { walkIce.on = ice; if (ice && performance.now() - walkIce.told > 45000) { walkIce.told = performance.now(); opts.onThing?.('pond-ice', { skates: !shut('skate') }); } }
      const a = Math.min(1, dt * (ice ? (player.jy > 0 ? 2 : len > 0.08 ? ICE_GRIP.move : ICE_GRIP.idle) : 10)); player.vx += (tx - player.vx) * a; player.vz += (tz - player.vz) * a;
      player.x += player.vx * dt; player.z += player.vz * dt; collidePlayer(); if (snow.on) { snow.constrain(); collidePlayer(); }
      const sp = Math.hypot(player.vx, player.vz);
      if (ice) { walkIce.snd -= dt; if (walkIce.snd < 0 && sp > 1.2 && player.jy === 0) { walkIce.snd = 0.7; audio?.skate?.(Math.min(1, sp / 7)); } stride = 0; }   // keine Fußspuren auf dem Eis, nur Rutschgeräusch
      else { stride += sp * dt; if (stride > .85) { stride = 0; addPrint(); } player.bob += sp * dt * 1.9; }
      const slip = ice && !REDUCED ? Math.max(-0.09, Math.min(0.09, -(player.vx * Math.cos(player.yaw) - player.vz * Math.sin(player.yaw)) * 0.035)) : 0;   // seitliches Wegrutschen kippt den Blick leicht
      walkIce.roll += (slip - walkIce.roll) * Math.min(1, dt * 4);
    }
    const ground = heightAt(player.x, player.z) + train.ground(dt), moving = Math.hypot(player.vx, player.vz) > 0.5 || !!wtween;
    if (player.jy > 0 || player.vy > 0) { player.vy -= 15 * dt; player.jy += player.vy * dt; if (player.jy <= 0) { player.jy = 0; player.vy = 0; audio?.step(0.8); } }
    if (player.lay > 0) player.lay = Math.max(0, player.lay - dt);
    const layDip = player.lay > 0 ? Math.sin(Math.PI * Math.min(1, (1.6 - player.lay) / 1.6)) * 0.95 : 0;
    { const up = Math.max(ski?.gondel.lift(player.x, player.z) || 0, ski?.jump.anlage.floor(player.x, player.z) || 0, gasthof?.lift() || 0); podest = up || podest > 0.005 ? podest + (up - podest) * Math.min(1, dt * 14) : 0; }   // Gondelstation, Bahnsteige des Schrägaufzugs und Berggasthof
    player.floor = ground + podest + (cabin?.lift || 0) + (church?.lift || 0) + (glacier?.lift || 0);   // worauf die Füße stehen (für die Ansicht von hinten)
    player.y = player.floor + EYE + player.jy - layDip - grove.dip - (sauna?.dip || 0) + (moving && player.jy === 0 && !REDUCED ? Math.sin(player.bob * 2) * 0.035 : 0);
    if (wtween) walkIce.roll = 0;
    const near = gasthof?.eng || (cabin?.lift || 0) > 0.3 || (church?.lift || 0) > 0.3 || ski?.gondel.inCab(player.x, player.z) >= 0 ? 0.06 : 0.25; if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }   // auf der Galerie dicht unter der Dachschräge: sonst sieht man durch sie hindurch
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, walkIce.roll);
    if (snow.on) return;   // während der Schneeballschlacht setzt das Spiel selbst den Knopf
    // Was schaut man an? Vor einer Tür mit Blick darauf -> Knopf "Türchen öffnen", sonst das angeschaute Ding in Reichweite
    const nt0 = blocked ? null : findNearThing(), nn = blocked || nt0?.prio ? null : findNearDoor(nt0 ? thingScore : Infinity), nt = (blocked || nn) ? null : nt0;   // prio: Baum/Tisch auf dem Dorfplatz geht vor einer Tür dahinter
    if (nn !== nearN || nt !== nearT || (nt && nt.label !== nearLabel)) { nearN = nn; nearT = nt; nearLabel = nt ? nt.label : null; onNearDoor?.(nn ? { kind: 'door', n: nn } : nt ? { kind: 'thing', label: nt.label } : null); }
  }

  // X beendet, was gerade läuft: absteigen, abschnallen, aufstehen, Spiel verlassen, vorspulen (true = verbraucht, sonst Schneeengel). Die Orgel (orgel.js) fängt ihre Tasten selbst. Esc beendet hier nichts, es gibt nur die Maus frei; Fenster schließen weiter mit Esc
  let xEnde = -1e9, xAus = true;   // zuletzt mit X beendet; xAus: das gerade gehaltene X war kein Schneeengel
  function beenden() {
    if (fly?.on) { fly.land(); return true; }                 // Rentierflug
    if (np.key('KeyX')) return true;                          // Nordpol: Mitmach-Spiel aus, Geschenkkarte zu, Ansprache vorspulen
    for (const g of [carve, chimes, cans]) if (g?.on) { g.key('KeyX'); return true; }   // Eisschnitzerei, Glockenspiel, Dosenwerfen
    if (ski?.jump.on) { ski.escape(); return true; }       // Skisprung: Aufzugfahrt überspringen, sonst aufhören
    if (ski?.mitX) { ski.escape(); return true; }             // Gondel, Sessellift (Fahrt und Warten)
    if (gasthof?.on) { gasthof.escape(); return true; }
    if (curl.on) { curl.stop(); return true; }
    if (snow.on) { snow.stop(); return true; }
    if (indoor.on) { indoor.escape(); return true; }          // Station oder Sitzplatz (die Räume selbst nur durch die Tür)
    if (train.on) { train.escape(); return true; }            // Fahrkarte zu, aufstehen, sonst aussteigen
    if (race.on) { race.leave(); return true; }               // man bleibt auf dem Schneemobil
    if (ski?.busy) { ski.escape(); return true; }             // Skihang: abschnallen
    if (bully?.on) { bully.exit(); return true; }
    if (kick?.on) { kick.stop(); return true; }
    if (sled.on) { endSled(); return true; }
    if (ride.on) { hopOffRide(); return true; }
    if (sm.on) { exitSnowmobile(); return true; }
    if (skate.on) { stopSkate(false, skateOut()); return true; }
    if (village?.sitting) { village.sitView(0, true); return true; }
    if (peek) { if (peek.t > 1) endPeek(); return true; }
    if (fish.on) { stopFishing(); return true; }
    if (grove.chop) { stopChop(); return true; }
    return false;
  }
  addEventListener('keydown', (e) => {
    if (mode !== 'walk' || uiBlocked() || e.target.closest?.('input, textarea')) return;
    if (e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) toggleView(); return; }   // Ansicht: aus den eigenen Augen oder von hinten, auch mitten in Fahrt und Spiel
    if (e.code === 'Escape') return;
    if (e.code === 'KeyX' && !e.ctrlKey && !e.metaKey && !e.altKey) {   // nur frisch gedrückt: die gehaltene Taste legt nach dem Beenden keinen Schneeengel hin, ein hastiges zweites X auch nicht
      e.preventDefault(); const t = performance.now(); if (e.repeat) { if (xAus) xEnde = t; return; }
      if (t - xEnde < 400) return; xAus = beenden(); if (xAus) xEnde = t; else angel(); return;
    }
    if (e.code === 'KeyC' && skate.on) { if (!e.repeat) pirouette(); return; }
    if (fly?.on) { if (fly.key(e.code, e.repeat) === 'hold') keys.add(e.code); e.preventDefault(); return; }   // Rentierflug: Tempo, Lenken, Höhe, Geschenk, Landen
    if (np.here && np.gameKey(e.code, e.repeat)) { e.preventDefault(); return; }   // Mitmach-Spiele am Nordpol (Packen, Rundflug) haben eigene Tasten
    if (carve?.on && carve.key(e.code, e.repeat)) { e.preventDefault(); return; }   // Eisschnitzerei: E/Leertaste = Schlag, 1-6 = Motiv, X/B = beenden
    if (chimes?.on && chimes.key(e.code, e.repeat)) { e.preventDefault(); return; }   // Glockenspiel: 1-6 = Glocke, R = nochmal hören, X/B = beenden
    if (cans?.on && cans.key(e.code, e.repeat)) { e.preventDefault(); return; }   // Dosenwerfen: Pfeile/WASD = zielen, Leertaste = werfen, X/B = beenden
    if ((e.code === 'KeyE' || e.code === 'Enter') && snow.playing()) { e.preventDefault(); if (!e.repeat) throwBall(); return; }
    if (e.code === 'KeyE' || e.code === 'Enter') { grove.hold = true; if (e.repeat && (grove.chop || curl.on || indoor.on || train.on)) return; interact(); return; }   // gehalten: Säge sägt weiter; Axt braucht einzelne Drücke
    if (curl.on && /^(Digit|Numpad)[1-3]$/.test(e.code)) { curl.chooseLevel(e.code.at(-1) - 1); e.preventDefault(); return; }   // Stufe wählen
    if (e.code === 'KeyB' && (curl.on || snow.on)) { (curl.on ? curl : snow).stop(); e.preventDefault(); return; }   // B = Spiel beenden, wie X
    if (np.key(e.code)) { e.preventDefault(); return; }      // G = Glöckchen läuten
    if (train.key(e.code)) { e.preventDefault(); return; }   // im Zug: Q Pfeife, L Lied, K Fahrkarte
    if (e.code === 'KeyF') { throwBall(); return; }
    if (e.code === 'Space') { jump(); e.preventDefault(); return; }
    if (e.code === 'KeyQ') { backflip(); return; }
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) { keys.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyX') xAus = true; if (e.code === 'KeyE' || e.code === 'Enter') grove.hold = false; });
  addEventListener('blur', () => { keys.clear(); grove.hold = false; curl.cancelCharge(); });

  // Umschauen per Ziehen (Maus und Finger)
  let look = null;
  const isMoveSide = (e) => e.pointerType === 'touch' && touchCapable && !curl.on && !bake.station() && !np.aiming && !!joyEl && e.clientX < innerWidth * 0.5;   // linke Bildschirmhälfte = laufen, rechte = umschauen
  canvas.addEventListener('pointerdown', (e) => { if (mode === 'walk' && !look && !isMoveSide(e)) { look = { id: e.pointerId, x: e.clientX, y: e.clientY }; wtween = null; } });
  const locked = () => document.pointerLockElement === canvas;
  // Nach Brief/Fenster die Maus wieder fangen: war sie beim Öffnen gefangen, genügt Klick oder Taste zum Schließen
  let relock = false;
  document.addEventListener('pointerlockchange', () => { if (locked()) relock = false; else setTimeout(() => { relock = uiBlocked(); }, 60); });
  const tryRelock = () => setTimeout(() => { if (relock && mode === 'walk' && !uiBlocked() && !locked()) { relock = false; try { canvas.requestPointerLock?.(); } catch { /* egal */ } } }, 30);
  addEventListener('click', tryRelock, true); addEventListener('keyup', tryRelock, true);
  // Klick ins Leere fängt die Maus (nicht jeder Klick: sonst verschwindet der Zeiger beim Antippen von Figuren, beim Werfen oder vor Knöpfen).
  // Nach Esc sperrt der Browser das Fangen ~1,3 s: ein abgelehnter Versuch wird einmal nachgeholt.
  let retry = 0;
  const askLock = () => { if (mode === 'walk' && !uiBlocked() && !locked()) { try { canvas.requestPointerLock?.(); } catch { /* egal */ } } };
  const grabMouse = () => { retry = 1; askLock(); };
  document.addEventListener('pointerlockerror', () => { if (retry-- > 0) setTimeout(askLock, 1400); });
  addEventListener('pointermove', (e) => {
    if (mode === 'walk' && locked() && e.pointerType === 'mouse') {   // Maus gefangen: Blickrichtung direkt aus der Mausbewegung
      if (uiBlocked()) { document.exitPointerLock?.(); return; }
      player.yaw -= e.movementX * 0.0024; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch - e.movementY * 0.0024)); wtween = null; return;
    }
    if (!look || e.pointerId !== look.id || mode !== 'walk') return;
    const k = e.pointerType === 'touch' ? 0.0075 : 0.0038;
    player.yaw -= (e.clientX - look.x) * k; player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch - (e.clientY - look.y) * k));
    look.x = e.clientX; look.y = e.clientY;
  });
  // Zwei Finger (außerhalb der Steuerknüppel): Blickfeld zoomen
  const tpts = new Map(); let pinch = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || mode !== 'walk' || isMoveSide(e)) return;
    tpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tpts.size === 2) { const [a, b] = [...tpts.values()]; look = null; pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: fovScale }; }
  });
  addEventListener('pointermove', (e) => {
    const p = tpts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
    if (pinch && tpts.size >= 2) { const [a, b] = [...tpts.values()]; fovScale = Math.max(0.8, Math.min(1.45, pinch.s0 * pinch.d0 / (Math.hypot(a.x - b.x, a.y - b.y) || 1))); setFov(baseFov); }
  });
  const endPinch = (e) => { tpts.delete(e.pointerId); if (pinch && tpts.size < 2) { pinch = null; try { localStorage.setItem('fovScale', String(fovScale)); } catch { /* egal */ } } };
  addEventListener('pointerup', endPinch); addEventListener('pointercancel', endPinch);
  const endLook = (e) => { if (look && e.pointerId === look.id) look = null; };
  addEventListener('pointerup', endLook); addEventListener('pointercancel', endLook);

  // Joystick
  if (joyEl) {
    const upd = (e) => {
      const r = joyEl.getBoundingClientRect(), R = r.width / 2;
      let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m; }
      joy.x = dx / R; joy.y = -dy / R; joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; try { joyEl.setPointerCapture(e.pointerId); } catch { /* z. B. synthetische Events */ } upd(e); e.preventDefault(); });
    joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) upd(e); });
    const rel = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyKnob.style.transform = ''; } };
    joyEl.addEventListener('pointerup', rel); joyEl.addEventListener('pointercancel', rel);
    // Schwebender Joystick: erscheint genau dort, wo der Daumen links auf den Bildschirm trifft
    canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'walk' || joy.id != null || !isMoveSide(e)) return;
      const R = joyEl.getBoundingClientRect().width / 2;
      joyEl.style.left = Math.max(R + 6, Math.min(innerWidth * 0.5 - R, e.clientX)) - R + 'px'; joyEl.style.top = Math.max(60, Math.min(innerHeight - R * 2 - 6, e.clientY - R)) + 'px'; joyEl.style.bottom = 'auto';
      joy.id = e.pointerId; joyEl.classList.add('active'); wtween = null; upd(e);
    });
    addEventListener('pointermove', (e) => { if (e.pointerId === joy.id && joyEl.classList.contains('active')) upd(e); });
    const relF = (e) => { if (e.pointerId === joy.id && joyEl.classList.contains('active')) { joy.id = null; joy.x = joy.y = 0; joyKnob.style.transform = ''; joyEl.classList.remove('active'); joyEl.style.left = joyEl.style.top = joyEl.style.bottom = ''; } };
    addEventListener('pointerup', relF); addEventListener('pointercancel', relF);
  }

  // Zweiter Steuerknüppel (rechts unten): Ausschlag = Drehgeschwindigkeit; freies Wischen rechts bleibt zusätzlich möglich
  if (lookEl) {
    const upd = (e) => {
      const r = lookEl.getBoundingClientRect(), R = r.width / 2;
      let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m; }
      lookPad.x = dx / R; lookPad.y = -dy / R; lookKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    lookEl.addEventListener('pointerdown', (e) => { lookPad.id = e.pointerId; lookEl.classList.add('active'); wtween = null; try { lookEl.setPointerCapture(e.pointerId); } catch { /* synthetische Events */ } upd(e); e.preventDefault(); });
    lookEl.addEventListener('pointermove', (e) => { if (e.pointerId === lookPad.id) upd(e); });
    const rel = (e) => { if (e.pointerId === lookPad.id) { lookPad.id = null; lookPad.x = lookPad.y = 0; lookKnob.style.transform = ''; lookEl.classList.remove('active'); } };
    lookEl.addEventListener('pointerup', rel); lookEl.addEventListener('pointercancel', rel);
  }

  // Startzustand: Ich-Perspektive auf dem Dorfplatz mit Blick zum Baum
  { let m0 = 'walk'; try { m0 = localStorage.getItem('mode') || 'walk'; } catch { /* egal */ }
    controls.enabled = false; controls.autoRotate = false; setFov(WALK_FOV);
    if (m0 === 'orbit') { mode = 'walk'; queueMicrotask(() => setMode('orbit')); } }
  queueMicrotask(syncUi);

  // ---- Spaß: Schneeballwurf (F), Hüpfen (Leertaste), Schneeengel (X) ----
  const balls = [], puffs = [];
  for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lambert(0xffffff)); b.visible = false; b.userData = { v: new THREE.Vector3(), life: 0 }; scene.add(b); balls.push(b); }
  for (let i = 0; i < 48; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); p.visible = false; p.userData = { life: 0, v: new THREE.Vector3() }; scene.add(p); puffs.push(p); }
  let puffI = 0, hits = 0, angels = 0, thrown = 0;
  function puff(pos, n = 9) { for (let i = 0; i < n; i++) { const p = puffs[puffI++ % puffs.length]; p.position.copy(pos); p.userData.life = 1; p.userData.v.set((Math.random() - 0.5) * 3, Math.random() * 2.4, (Math.random() - 0.5) * 3); p.visible = true; } }
  const HIT_LINES = ['Hey! Das war kalt! ❄️', 'Na warte, ich krieg dich!', 'Schneeballschlacht! 😄', 'Treffer! Versenkt!', 'Haha, daneben… äh, doch getroffen!', 'Brrr! Mein Kragen!'];
  const _fwd = new THREE.Vector3();
  function throwBall(dir) {   // dir: Wurfrichtung (Antippen bei der Schneeballschlacht), sonst Blickrichtung
    if (mode !== 'walk' || uiBlocked() || curl.on || indoor.on || train.on || np.active || village?.sitting) return;
    const b = balls.find((x) => !x.visible); if (!b || !snow.ready()) return; thrown++;
    if (dir?.isVector3) _fwd.copy(dir); else tp.eyeDir(_fwd); tp.throwBall(); b.position.copy(tp.eye()).addScaledVector(_fwd, 0.7); b.position.y -= 0.18;
    scene.updateMatrixWorld(); solids.length = 0;   // alles Feste, außer dem großen Boden (der hat die Höhenprüfung) und den Bällen
    scene.traverseVisible((o) => { if (!o.isMesh || o.material.transparent || o.userData.tpFigure || o.userData.snowGround || balls.includes(o)) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (o.isInstancedMesh || g.boundingSphere.radius < 60) solids.push(o); });
    b.userData.v.copy(_fwd).multiplyScalar(15); b.userData.v.y += 2.6; b.userData.life = 4; b.visible = true; audio?.whoosh?.(); snow.aim(b);
  }
  const solids = [], ballRay = new THREE.Raycaster(), _from = new THREE.Vector3(), _step = new THREE.Vector3();
  const wallHit = (from, to) => { const len = _step.subVectors(to, from).length(); if (len < 1e-4) return false; ballRay.set(from, _step.divideScalar(len)); ballRay.far = len + 0.1; return ballRay.intersectObjects(solids, false).length > 0; };
  function updateBalls(dt) {
    for (const b of balls) {
      if (!b.visible) continue; const d = b.userData; d.life -= dt; d.v.y -= 12 * dt; _from.copy(b.position); b.position.addScaledVector(d.v, dt);
      const arenaHit = snow.playerBall(b, dt); if (arenaHit) { if (arenaHit === 'wall') { puff(b.position, 8); audio?.splat?.(); } b.visible = false; continue; }   // Schneeballschlacht: Kind oder Schneemauer
      if (griesgram.ball(b.position)) { puff(b.position, 12); b.visible = false; audio?.splat?.(); continue; }
      let hit = null;
      for (const f of figures) { const g = f.g.position; if (Math.hypot(b.position.x - g.x, b.position.z - g.z) < 0.55 && b.position.y > g.y && b.position.y < g.y + (f.deer ? 1.9 : 1.8)) { hit = f; break; } }
      if (!hit && (herd?.ball(b.position) || graukatze?.ball(b.position))) { puff(b.position, 14); b.visible = false; audio?.splat?.(); hits++; opts.onThing?.('snowhit'); if (hits === 7) opts.onThing?.('snowking'); continue; }
      if (!hit && village.ball(b.position)) { puff(b.position, 14); b.visible = false; audio?.splat?.(); hits++; opts.onThing?.('snowhit'); if (hits === 7) opts.onThing?.('snowking'); continue; }
      const ground = heightAt(b.position.x, b.position.z) + 0.1;
      let blocked = false; for (let n = 1; n <= 24 && !blocked; n++) { const h = houses[n], u = h.userData, dx = b.position.x - h.position.x, dz = b.position.z - h.position.z; if (dx * dx + dz * dz > 12) continue; _v.set(dx, 0, dz).applyQuaternion(u.invQ); if (Math.abs(_v.x) < u.w / 2 && _v.z > -u.d / 2 && _v.z < u.d / 2 && b.position.y < u.h + 1) blocked = true; }
      if (!hit && !blocked) blocked = wallHit(_from, b.position);
      if (hit || blocked || b.position.y < ground || d.life <= 0) {
        puff(b.position, hit ? 14 : 8); b.visible = false; audio?.splat?.(); snow.miss();
        if (hit) { hit.hop = 1; hit.wave = 1.2; say(hit, pick(HIT_LINES)); hits++; opts.onThing?.('snowhit'); if (hits === 7) opts.onThing?.('snowking'); }
      }
    }
    for (const p of puffs) { if (!p.visible) continue; const d = p.userData; d.life -= dt * 1.8; if (d.life <= 0) { p.visible = false; continue; } d.v.y -= 3 * dt; p.position.addScaledVector(d.v, dt); p.material.opacity = d.life * 0.8; p.scale.setScalar(0.25 + (1 - d.life) * 0.5); }
  }
  function jump() { if (carve?.on || chimes?.on || cans?.on) return; if (np.here) { if (mode === 'walk' && !uiBlocked() && !vehicleBusy()) np.jump(); return; }
    if (ski?.busy) { if (mode === 'walk' && !uiBlocked()) ski.hop(); return; } if (mode !== 'walk' || uiBlocked() || player.jy > 0 || player.lay > 0 || vehicleBusy() || fish.on || curl.on || snow.on || indoor.on || np.active || village?.sitting) return; player.vy = 5.4; player.jy = 0.001; }
  const angelTex = canvasTex(128, (g, w) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, w * 0.2, w * 0.09, 0, 7); g.fill(); g.beginPath(); g.moveTo(w / 2 - 6, w * 0.3); g.lineTo(w / 2 + 6, w * 0.3); g.lineTo(w / 2 + 22, w * 0.92); g.lineTo(w / 2 - 22, w * 0.92); g.closePath(); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + s * 6, w * 0.34); g.quadraticCurveTo(w / 2 + s * 52, w * 0.3, w / 2 + s * 50, w * 0.62); g.quadraticCurveTo(w / 2 + s * 34, w * 0.5, w / 2 + s * 8, w * 0.5); g.closePath(); g.fill(); } });
  const angelMeshes = [];
  function angel() {
    if (carve?.on || chimes?.on || cans?.on || vehicleBusy() || fish.on || curl.on || snow.on || indoor.on || np.active || village?.sitting) return;
    if (mode === 'walk' && skate.on && !uiBlocked()) { pirouette(); return; }   // auf dem Eis: Pirouette statt Schneeengel
    if (mode !== 'walk' || uiBlocked() || player.jy > 0 || player.lay > 0) return;
    player.lay = 1.6; wtween = null;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: angelTex, color: 0x4b5788, transparent: true, opacity: 0.55, depthWrite: false }));
    m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, player.yaw, 0); m.position.set(player.x - Math.sin(player.yaw) * 0.9, heightAt(player.x, player.z) + 0.04, player.z - Math.cos(player.yaw) * 0.9);
    scene.add(m); angelMeshes.push(m); if (angelMeshes.length > 8) scene.remove(angelMeshes.shift());
    puff(new THREE.Vector3(player.x, 0.3, player.z), 10); audio?.step(0.4); angels++; opts.onThing?.('angel'); if (angels === 3) opts.onThing?.('angels');
  }

  // ---- Tiere: Hasen, Rotkehlchen auf den Dächern, ein Uhu in der Birke ----
  const rabbits = [], birds = [];
  const clearSpot = (minR, maxR) => { for (let k = 0; k < 60; k++) { const a = rng() * 6.283, r = minR + rng() * (maxR - minR), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!houseObstacles.some((hp) => Math.hypot(hp.x - x, hp.z - z) < 4) && !blockers.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 1.5)) return { x, z }; } return { x: 9, z: 9 }; };
  for (let i = 0; i < 6; i++) {
    const g = buildRabbit(), p = clearSpot(14, 48); g.position.set(p.x, heightAt(p.x, p.z), p.z); g.rotation.y = rng() * 6; scene.add(g);
    const fg = { g, name: 'Hase', snowman: false, quotes: ['*mümmel mümmel*', '*schnuppert aufgeregt*', '*zuckt mit der Nase*'], state: 'idle', hop: 0, wave: 0, idle: 0 };
    g.traverse((o) => { o.userData.fig = fg; });
    rabbits.push({ g, fg, state: 'sit', timer: rng() * 3, target: new THREE.Vector3(p.x, 0, p.z), ph: 0 });
  }
  for (let i = 0; i < 9; i++) {
    const g = buildBird(), n = 1 + Math.floor(rng() * 24); scene.add(g);
    const b = { g, home: n, state: 'perch', t: 0, dur: 4, from: new THREE.Vector3(), to: new THREE.Vector3(), cool: 10 + rng() * 25, parts: g.userData.parts };
    birds.push(b); perchOn(b, n);
  }
  winter?.onStyle(() => {
    for (const b of birds) {
      if (b.state === 'perch') b.g.position.copy(b.from.copy(roofSpot(b.home, 0)));
      else if (b.nextHome) b.to.copy(roofSpot(b.nextHome, 0));
    }
  });
  function roofSpot(n, x = (rng() - .5) * .6) {
    const h = houses[n], u = h.userData;
    h.updateMatrixWorld(true);
    const modern = winter?.amount.value >= .5;
    const z = modern ? u.snowPlan.shift + (u.snowPlan.depth+.28)*.38 : (u.d/2+.25)*.38;
    return h.localToWorld(new THREE.Vector3(modern ? 0 : x, (modern ? u.perch : u.h + u.rh * .62) + .04, z));
  }
  function perchOn(b, n) { b.home = n; b.from.copy(roofSpot(n)); b.g.position.copy(b.from); b.g.rotation.y = rng() * 6; b.state = 'perch'; b.cool = 12 + rng() * 25; }
  let owlFig = null;
  { // Uhu: sitzt in der Birke, die dem Dorf am nächsten steht
    let best = null, bd = 1e9; for (const t of trees) if (t.userData.kind === 'birch') { const d = Math.hypot(t.position.x, t.position.z); if (d < bd && d > 12) { bd = d; best = t; } }
    const g = buildOwl(), px = best ? best.position.x : 16, pz = best ? best.position.z : -16, sc = best ? best.scale.x : 1;
    // Eigener kräftiger Ast, quer zum Blick auf den Platz und weit genug aus der Krone; die Eule sitzt darauf und schwankt mit dem Baum
    const yaw = Math.atan2(-px, -pz), fx = Math.sin(yaw), fz = Math.cos(yaw), R = 1.0, Y = 1.55;
    let perch = null;
    if (best) {
      best.updateMatrixWorld(true);
      const local = (wx, wz) => new THREE.Vector3(wx, 0, wz).applyQuaternion(best.quaternion.clone().invert()), dir = local(fz, -fx).setY(0).normalize();
      const bark = lambert(0xe8e6e0), up = new THREE.Vector3(0, 1, 0), limb = new THREE.Group();
      const stick = (a, b, r0, r1) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 8), bark); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); limb.add(m); };
      const P = (r, y) => dir.clone().multiplyScalar(r).setY(y), root = P(0.04, Y - 0.2), tip = P(R + 0.42, Y + 0.085);
      stick(root, tip, 0.085, 0.038); stick(P(0.1, Y - 0.55), P(0.55, Y - 0.1), 0.04, 0.025);   // Strebe darunter
      stick(P(R + 0.3, Y + 0.055), P(R + 0.62, Y + 0.34), 0.026, 0.012);
      for (const [r, s] of [[R + 0.48, 0.1], [0.48, 0.1]]) { const sn = new THREE.Mesh(new THREE.SphereGeometry(s, 8, 6), POWDER); sn.scale.set(1.1, 0.45, 1); sn.position.copy(P(r, r > R ? Y + 0.27 : Y - 0.05)); limb.add(sn); }
      mergeStatic(limb); best.add(limb); best.updateMatrixWorld(true);
      const at = best.worldToLocal(best.localToWorld(P(R, Y + 0.04)).add(new THREE.Vector3(-fx * 0.15, 0, -fz * 0.15)));   // die Zehen sitzen vorn: Ursprung etwas hinter den Ast
      perch = { tree: best, at, rest: best.quaternion.clone().invert() };
      g.position.copy(best.localToWorld(at.clone()));
    } else g.position.set(px, 2.0 * sc + heightAt(px, pz), pz + 0.18 * sc);
    g.rotation.y = yaw; g.scale.setScalar(0.9); scene.add(g);
    owlFig = { g, name: 'Uhu', owl: true, snowman: false, quotes: ['Uhu! Schon so spät noch unterwegs?', 'Ich sehe alles – auch dein Türchen.', 'Schuhu… die Sterne sind heute besonders schön.'], state: 'idle', hop: 0, wave: 0, idle: 0, blink: 0, perch, yaw, face: yaw };
    g.traverse((o) => { o.userData.fig = owlFig; });
  }
  const _owlQ = new THREE.Quaternion(), _owlY = new THREE.Quaternion(), _owlUp = new THREE.Vector3(0, 1, 0);
  function perchOwl() {
    if (!owlFig) return; const { g, perch: p } = owlFig;
    _owlY.setFromAxisAngle(_owlUp, owlFig.yaw);
    if (!p) { g.quaternion.copy(_owlY); return; }
    p.tree.updateMatrixWorld(); g.position.copy(p.at).applyMatrix4(p.tree.matrixWorld);
    g.quaternion.copy(_owlQ.copy(p.tree.quaternion).multiply(p.rest)).multiply(_owlY);
  }
  let hootT = 12;
  function updateAnimals(t, dt) {
    const px = camera.position.x, pz = camera.position.z;
    for (const r of rabbits) {
      const g = r.g, dx = g.position.x - px, dz = g.position.z - pz, dp = Math.hypot(dx, dz);
      if (dp < 4.5 && r.state !== 'flee') { r.state = 'flee'; r.target.set(g.position.x + (dx / (dp || 1)) * 9, 0, g.position.z + (dz / (dp || 1)) * 9); }
      if (r.state === 'sit') { r.timer -= dt; g.position.y = heightAt(g.position.x, g.position.z); r.g.userData.parts.head.rotation.x = Math.sin(t * 6 + r.ph) * 0.08; if (r.timer <= 0) { const a = rng() * 6.283, d = 3 + rng() * 6; r.target.set(g.position.x + Math.cos(a) * d, 0, g.position.z + Math.sin(a) * d); r.state = 'hop'; } }
      else {
        const tx = r.target.x - g.position.x, tz = r.target.z - g.position.z, td = Math.hypot(tx, tz), sp = r.state === 'flee' ? 6.5 : 2.2;
        if (td < 0.4 || Math.hypot(g.position.x, g.position.z) > 92) { r.state = 'sit'; r.timer = 2 + rng() * 5; }
        else {
          const want = Math.atan2(tx, tz); let dy = want - g.rotation.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; g.rotation.y += dy * Math.min(1, dt * 9);
          r.ph += dt * (r.state === 'flee' ? 13 : 8); g.position.x += Math.sin(g.rotation.y) * sp * dt * Math.max(0, Math.sin(r.ph) + 0.35); g.position.z += Math.cos(g.rotation.y) * sp * dt * Math.max(0, Math.sin(r.ph) + 0.35);
          g.position.y = heightAt(g.position.x, g.position.z) + Math.max(0, Math.sin(r.ph)) * 0.28;
          for (const hp of houseObstacles) { const ox = g.position.x - hp.x, oz = g.position.z - hp.z, d = Math.hypot(ox, oz); if (d < 2.7 && d > 0.001) { g.position.x = hp.x + (ox / d) * 2.7; g.position.z = hp.z + (oz / d) * 2.7; } }
        }
      }
    }
    for (const b of birds) {
      const g = b.g, P = b.parts;
      if (b.state === 'perch') {
        b.cool -= dt; P.wingL.rotation.z = P.wingR.rotation.z = 0; g.position.y = b.from.y + Math.sin(t * 3 + b.home) * 0.004; g.rotation.y += Math.sin(t * 0.7 + b.home) * dt * 0.8;
        if (Math.hypot(g.position.x - px, g.position.z - pz) < 5 || b.cool < 0) { let n; do { n = 1 + Math.floor(rng() * 24); } while (n === b.home); b.to.copy(roofSpot(n)); b.nextHome = n; b.t = 0; b.dur = 2.5 + rng() * 2; b.state = 'fly'; b.from.copy(g.position); audio?.at?.('bird' + birds.indexOf(b), g.position.x, g.position.z, 30, () => audio.chirp()); }
        else if (Math.random() < dt * 0.12) audio?.at?.('bird' + birds.indexOf(b), g.position.x, g.position.z, 30, () => audio.chirp());   // sitzend zwitschert es ab und zu
      } else {
        b.t += dt; const k = Math.min(1, b.t / b.dur), e = k * k * (3 - 2 * k);
        g.position.lerpVectors(b.from, b.to, e); g.position.y += Math.sin(k * Math.PI) * 6;
        g.rotation.y = Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z); const fl = Math.sin(t * 38 + b.home) * 0.9; if (g.userData.mb) { P.wingL.rotation.z = -(0.9 + fl); P.wingR.rotation.z = 0.9 + fl; } else { P.wingL.rotation.z = fl; P.wingR.rotation.z = -fl; }
        if (k >= 1) { perchOn(b, b.nextHome); }
      }
    }
    if (owlFig) {
      const g = owlFig.g, P = g.userData.parts, dx = px - g.position.x, dz = pz - g.position.z, dist = Math.hypot(dx, dz);
      { let d0 = Math.atan2(dx, dz) - owlFig.face; while (d0 > Math.PI) d0 -= 6.283; while (d0 < -Math.PI) d0 += 6.283; let d1 = owlFig.face + (dist < 40 ? Math.max(-0.35, Math.min(0.35, d0)) : 0) - owlFig.yaw; owlFig.yaw += d1 * Math.min(1, dt * 1.6); }   // auf dem Ast rückt der Körper nur ein wenig zu dir, den Rest macht der Kopf
      const want = Math.atan2(dx, dz) - owlFig.yaw; let dy = want; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; P.head.rotation.y += (Math.max(-1.7, Math.min(1.7, dy)) - P.head.rotation.y) * Math.min(1, dt * 3);
      owlFig.blink -= dt; if (owlFig.blink < 0) owlFig.blink = 2.5 + rng() * 3; const bl = owlFig.blink < 0.14 ? 0.1 : 1; P.eyes.forEach((e) => e.scale.y += (bl - e.scale.y) * Math.min(1, dt * 30));
      hootT -= dt; if (hootT < 0) { hootT = 18 + rng() * 25; audio?.at?.('owl', g.position.x, g.position.z, 45, () => audio.hoot(1)); }
    }
  }

  // ---- Namensschilder über den Dorfbewohnern (erscheinen in der Nähe) ----
  const tags = figures.filter((fg) => !fg.owl).map((fg) => { const el = document.createElement('div'); el.className = 'nametag'; el.textContent = fg.name; bubblesEl.append(el); return { fg, el }; });
  const _tv = new THREE.Vector3();
  function updateTags() {
    const W = innerWidth, H = innerHeight;   // vor der Schleife: nach einem style-Schreiben gelesen, rechnet der Browser jedes Mal das Layout neu
    for (const t of tags) {
      const g = t.fg.g.position, d = Math.hypot(g.x - camera.position.x, g.z - camera.position.z);
      if (mode !== 'walk' || np.active || d > 7.5) { if (t.shown) { t.el.style.opacity = 0; t.shown = false; } continue; }
      _tv.set(g.x, g.y + (t.fg.deer ? 2.1 : t.fg.snowman ? 2.05 : 1.95), g.z).project(tp.cam);
      if (_tv.z > 1) { if (t.shown) { t.el.style.opacity = 0; t.shown = false; } continue; }
      t.shown = true;
      t.el.style.left = ((_tv.x * 0.5 + 0.5) * W) + 'px'; t.el.style.top = ((-_tv.y * 0.5 + 0.5) * H) + 'px'; t.el.style.opacity = Math.max(0, Math.min(0.9, (7.5 - d) / 2.5));
    }
  }

  // ---- Chor: drei Dorfbewohner singen vor dem Weihnachtsbaum ----
  const carolers = [], noteSprites = [];
  { const noteTex = canvasTex(64, (g, w) => { g.fillStyle = '#fff'; g.font = 'bold 54px serif'; g.textAlign = 'center'; g.fillText('♪', w / 2, 52); });
    let best = { a: 0, c: -1 }; for (let a = 0; a < 6.283; a += 0.1) { const x = Math.cos(a) * 5.4, z = Math.sin(a) * 5.4; let c = 99; for (const b of extraBlockers.concat(blockers)) c = Math.min(c, Math.hypot(b.x - x, b.z - z) - b.r); if (c > best.c) best = { a, c }; }
    const cx = Math.cos(best.a) * 5.4, cz = Math.sin(best.a) * 5.4, cols = [0x2f6fb3, 0xc23b3b, 0x2f9e66];
    for (let i = 0; i < 3; i++) {
      const a = best.a + (i - 1) * 0.2, g = buildVillager({ coat: cols[i], hat: [0xffc83d, 0xe5484d, 0x3fbf7f][i], scarf: 0xffffff });
      g.position.set(Math.cos(a) * 5.4, 0, Math.sin(a) * 5.4); g.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); scene.add(g); carolers.push(g);
      // Liedblatt in den vorgestreckten Händen
      const bk = box(0.3, 0.04, 0.22, lambert(0xf3ead6), 0, 0.84, 0.42); bk.rotation.x = -0.5; g.add(bk); g.userData.parts.armL.rotation.x = -1.0; g.userData.parts.armR.rotation.x = -1.0;
    }
    extraBlockers.push({ x: cx, z: cz, r: 1.5 }); playerBlockers.push({ x: cx, z: cz, r: 1.5 });
    for (let i = 0; i < 10; i++) { const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false })); n.visible = false; n.userData = { life: 0 }; scene.add(n); noteSprites.push(n); }
    carolers.center = { x: cx, z: cz }; }
  let noteT = 0;
  function updateCarolers(t, dt) {
    const c = carolers.center, d = Math.hypot(camera.position.x - c.x, camera.position.z - c.z), near = d < 14;
    carolers.forEach((g, i) => { const P = g.userData.parts; P.head.rotation.z = Math.sin(t * 2 + i) * 0.12; P.head.rotation.x = Math.sin(t * 3.4 + i * 2) * 0.06 * (near ? 1 : 0); g.position.y = Math.max(0, Math.sin(t * 4 + i * 1.7)) * 0.025 * (near ? 1 : 0); });
    if (d < 24) audio?.at?.('choir', c.x, c.z, 28, () => audio.carol(1));
    if (near) { noteT -= dt; if (noteT < 0) { noteT = 0.55; const n = noteSprites.find((x) => !x.visible); if (n) { const g = carolers[Math.floor(Math.random() * 3)]; n.position.set(g.position.x, 1.9, g.position.z); n.userData.life = 1; n.userData.dx = (Math.random() - 0.5) * 0.4; n.visible = true; } } }
    for (const n of noteSprites) { if (!n.visible) continue; n.userData.life -= dt * 0.4; if (n.userData.life <= 0) { n.visible = false; continue; } n.position.y += dt * 0.8; n.position.x += n.userData.dx * dt; n.material.opacity = Math.min(1, n.userData.life * 2) * 0.9; n.scale.setScalar(0.5); }
  }

  // ---- Rodelbahn: Schlitten auf dem Hügel, E = losfahren ----
  const SLED_EDGE = 4.5;   // Rand links/rechts der Rodelbahn ohne Felsen und Stümpfe (Lenken ±3 m)
  const sled = { on: false, v: 0, dx: 0, dz: 0, snd: 0, x: 0, z: 0 };
  const sledObs = treeObs.concat(trainSite.dropped.trees, raceSite.dropped.trees);   // Rodelhang wie vor der Bahn (die Strecke führt außen um den Start herum)
  { let best = { m: -1, a: 0 };
    for (let a = 0; a < 6.283; a += 0.07) { if (a < 4.3 || a > 4.4) continue;   // fest bei 249° (Raster 0,07): die Bahnstrecke führt genau dort außen um den Start herum (train.js)
      let m = 99; for (let r = 86; r >= 44; r -= 2) { const x = Math.cos(a) * r, z = Math.sin(a) * r; for (const c of sledObs) m = Math.min(m, Math.hypot(c.x - x, c.z - z) - c.r); m = Math.min(m, pondSd(x, z) - 1); /* Abfahrt endet nicht auf dem Teich */ } if (m > best.m) best = { m, a }; }
    const sx = Math.cos(best.a) * 84, sz = Math.sin(best.a) * 84;
    sled.x = sx; sled.z = sz; sled.yaw = Math.atan2(sx, sz);
    { const L = Math.hypot(sx, sz), ux = -sx / L, uz = -sz / L, zero = new THREE.Matrix4().makeScale(0, 0, 0);   // Fahrlinie (Start bis r = 43) mit Rand: keine Felsen und Stümpfe, auch nachträglich
      for (let n = rockSpots.length - 1; n >= 0; n--) { const c = rockSpots[n], t = (c.x - sx) * ux + (c.z - sz) * uz, d = Math.abs(-(c.x - sx) * uz + (c.z - sz) * ux);
        if (t < -5 || t > L - 41 || d > c.r + SLED_EDGE) continue;
        for (const m of rockInst[c.set]) { m.setMatrixAt(c.i, zero); m.instanceMatrix.needsUpdate = true; }
        rockSpots.splice(n, 1); const bi = playerBlockers.findIndex((q) => q.x === c.x && q.z === c.z); if (bi >= 0) playerBlockers.splice(bi, 1); }
      sled.lane = { x: sx, z: sz, ux, uz, L, edge: SLED_EDGE }; }
  }   // Start ohne Schild, Fahne und Knopf: die Rodelbahn ist abgeschafft (startSled bleibt für die Tests)
  function startSled() {
    if (mode !== 'walk' || uiBlocked() || curl.on || snow.on || indoor.on || train.on) return; sled.on = true; sled.v = 1.5; sled.snd = 0; player.x = sled.x; player.z = sled.z; player.yaw = sled.yaw; player.pitch = -0.08; wtween = null; player.vx = player.vz = 0; player.jy = 0; player.vy = 0; player.lay = 0;
    sled.dx = -sled.x / Math.hypot(sled.x, sled.z); sled.dz = -sled.z / Math.hypot(sled.x, sled.z); opts.onThing?.('sled-start');
  }
  function rideSled(dt) {
    sled.v = Math.min(17, sled.v + 8.5 * dt);
    const steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x;
    player.x += sled.dx * sled.v * dt + -sled.dz * steer * 3.2 * dt; player.z += sled.dz * sled.v * dt + sled.dx * steer * 3.2 * dt;
    player.bob += sled.v * dt * 1.2; sled.snd -= dt; if (sled.snd < 0) { sled.snd = 0.22; audio?.whoosh?.(); }
    const r = Math.hypot(player.x, player.z);
    player.y = heightAt(player.x, player.z) + 0.95 + Math.sin(player.bob * 3) * 0.03; player.pitch = -0.1 + Math.sin(player.bob * 2) * 0.012;
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    for (const c of treeObs) { const ox = player.x - c.x, oz = player.z - c.z, d = Math.hypot(ox, oz); if (d < c.r) { player.x = c.x + (ox / d) * c.r; player.z = c.z + (oz / d) * c.r; sled.v *= 0.6; } }
    if (r < 43) endSled();
  }
  function endSled() { sled.on = false; player.vx = sled.dx * sled.v * 0.5; player.vz = sled.dz * sled.v * 0.5; opts.onThing?.('sled-end'); }

  // ---- Schlittschuhlaufen auf dem Teich: an der Bank anziehen, dann gleiten ----
  // W/Joystick = abstoßen (Schwung bleibt erhalten), S = bremsen, A/D = seitlich abstoßen, Maus = lenken, Shift = kräftiger,
  // Leertaste = Sprung, C / 👼 = Pirouette, E am Rand (oder an der Bank) oder X = Schlittschuhe ausziehen. Am Ufer prallt man sanft ab.
  const skate = { on: false, gt: 0, flip: 0, flips: 0, enter: null, spin: 0, spins: 0, lean: 0, prevYaw: 0, snd: 0, trail: null };
  const walkIce = { on: false, snd: 0, roll: 0, told: -1e9 };   // zu Fuß auf dem Eis (ohne Schlittschuhe): schlittern, siehe walk()
  function startSkate() {
    if (mode !== 'walk' || uiBlocked() || skate.on || curl.on || snow.on || indoor.on || train.on || shut('skate')) return;
    const ex = pond.x0 + Math.cos(benchA) * (pond.r - 1.2), ez = pond.z0 + Math.sin(benchA) * (pond.r - 1.2);
    skate.on = true; skate.spin = 0; skate.lean = 0; skate.trail = null; wtween = null; player.vx = player.vz = 0; player.lay = 0;
    skate.enter = { t: 0, x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1: ex, z1: ez, yaw1: Math.atan2(-(skateArea.x - ex), -(skateArea.z - ez)) };
    skateBench.thing.label = '⛸️ Schlittschuhe ausziehen'; audio?.pop?.(); opts.onThing?.('skate-start');
  }
  // Ausstieg am Rand: freier Platz am Ufer gleich neben der Stelle, an der man gerade gleitet (null: zu weit weg vom Rand oder dort steht etwas)
  const skateExit = { x: 0, z: 0, r: 9, label: '⛸️ Schlittschuhe ausziehen', action: () => stopSkate(false, skateOut()) };
  function skateOut() {
    const pn = stadiumNormal(skateArea, player.x, player.z); if (pn.d < skateArea.r - (nearT === skateExit ? 1.9 : 1.5)) return null;
    for (let m = 0.9; m < 2.8; m += 0.3) {
      const x = pn.cx + pn.nx * (skateArea.r + m), z = pn.cz + pn.nz * (skateArea.r + m);
      if (rinkSd(x, z) > 0.7 && !(colliders ||= treeObs.concat(playerBlockers)).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.05 && !thingOff(c))) { skateExit.x = x; skateExit.z = z; return skateExit; }
    }
    return null;
  }
  function stopSkate(quiet = false, shore = null) {
    if (!skate.on) return;
    skate.on = false; skate.enter = null; skate.spin = 0; skate.flip = 0; skate.trail = null; skateBench.thing.label = '⛸️ Schlittschuh laufen';
    const ox = Math.cos(benchA), oz = Math.sin(benchA);   // vor die Bank, Blick weg vom Teich
    if (shore) { player.x = shore.x; player.z = shore.z; player.jy = player.vy = 0; } else { player.x = skateBench.x + ox * 1.3; player.z = skateBench.z + oz * 1.3; player.yaw = Math.atan2(-ox, -oz); player.pitch = -0.05; } player.vx = player.vz = 0;
    camera.rotation.z = 0; if (!quiet) opts.onThing?.('skate-end');
  }
  function pirouette() { if (skate.spin > 0 || player.jy > 0) return; skate.spin = 1.1; audio?.skate?.(0.8); skate.spins++; opts.onThing?.('pirouette', skate.spins); }
  function skateEdge() {
    // Ufer und Bande zur Eisstockbahn: sanft abprallen (die Schlittschuhbahn ist genau der vordere Teil des Teichs)
    const pn = stadiumNormal(skateArea, player.x, player.z), lim = skateArea.r - 0.45;
    if (pn.d > lim) {
      const { nx, nz, cx, cz } = pn, vn = player.vx * nx + player.vz * nz; player.x = cx + nx * lim; player.z = cz + nz * lim;
      if (vn > 0) { player.vx -= 1.5 * vn * nx; player.vz -= 1.5 * vn * nz; player.vx *= 0.8; player.vz *= 0.8; if (vn > 2.2) { audio?.step(0.9); puff(new THREE.Vector3(cx + nx * (skateArea.r + 0.2), 0.3, cz + nz * (skateArea.r + 0.2)), 8); } }
    }
    // Zusammenstoß mit Zimt und Flocke: beide hüpfen erschrocken
    for (const f of figures) {
      if (!f.orbit) continue; const gx = player.x - f.g.position.x, gz = player.z - f.g.position.z, gd = Math.hypot(gx, gz);
      if (gd < 0.75 && gd > 0.001) { player.x = f.g.position.x + gx / gd * 0.75; player.z = f.g.position.z + gz / gd * 0.75; const vn = player.vx * gx / gd + player.vz * gz / gd; if (vn < 0) { player.vx -= 1.6 * vn * gx / gd; player.vz -= 1.6 * vn * gz / gd; } if (f.hop <= 0) { f.hop = 1; audio?.pop?.(); } }
    }
  }
  // Ansicht von hinten: gelenkt wird wie bei allen Fahrzeugen. A/D (oder Joystick quer, Maus) = Kurve, W = abstoßen, S = bremsen und dann langsam rückwärts; die Kufen halten die Spur
  function skateBehind(dt, f, st, run) {
    f = Math.max(-1, Math.min(1, f)); st = Math.max(-1, Math.min(1, st)); if (Math.abs(f) < 0.08) f = 0; if (Math.abs(st) < 0.08) st = 0;
    skate.gas = f > 0; skate.brk = f < 0 && player.vx * -Math.sin(player.yaw) - player.vz * Math.cos(player.yaw) > 0.4;
    skate.st = (skate.st || 0) + (st - (skate.st || 0)) * Math.min(1, dt * 8);
    let v = player.vx * -Math.sin(player.yaw) + player.vz * -Math.cos(player.yaw), sp = Math.hypot(player.vx, player.vz);
    if (skate.spin > 0) { const s0 = skate.spin; skate.spin = Math.max(0, skate.spin - dt); player.yaw += (s0 - skate.spin) / 1.1 * Math.PI * 2; const k = Math.exp(-1.5 * dt); player.vx *= k; player.vz *= k; } else {
      player.yaw -= skate.st * (sp < 0.4 ? 1.7 : 2.1 - Math.min(0.7, sp * 0.08)) * dt;
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), vmax = run ? 10 : 7.2; v = player.vx * fx + player.vz * fz;
      let a = v + (f > 0 ? (v < 0 ? 9 : run ? 6.5 : 4.2) * f : f < 0 ? (v > 0.1 ? 8 : v > -1.3 ? 2 : 0) * f : 0) * dt; if (f < 0 && v > 0.1 && a < 0) a = 0;
      a = Math.min(vmax, a * Math.exp(-(f ? 0.12 : 0.3) * dt)); const side = Math.exp(-7 * dt), sx = (player.vx - fx * v) * side, sz = (player.vz - fz * v) * side;   // seitliches Rutschen klingt schnell ab, der Schwung bleibt
      const keep = v > 0.5 && f >= 0 ? Math.sqrt(Math.max(0, sp * sp - sx * sx - sz * sz)) - v : 0; a = Math.min(vmax, a + Math.max(0, keep) * 0.9);
      player.vx = fx * a + sx; player.vz = fz * a + sz;
      skate.snd -= dt; if (skate.snd < 0 && f > 0) { skate.snd = run ? 0.42 : 0.6; audio?.skate?.(Math.min(1, sp / 8)); }
    }
    player.x += player.vx * dt; player.z += player.vz * dt; const wx = player.vx, wz = player.vz; skateEdge();
    if ((wx !== player.vx || wz !== player.vz) && skate.spin <= 0) {   // am Rand: schräg angefahren dreht er mit der Bande weiter, frontal bleibt er stehen
      const pn = stadiumNormal(skateArea, player.x, player.z), tx = -pn.nz, tz = pn.nx, al = wx * tx + wz * tz, w = Math.hypot(wx, wz) || 1;
      if (Math.abs(al) > w * 0.35) { const sg = Math.sign(al); player.vx = tx * al * 0.97 - pn.nx * 0.15; player.vz = tz * al * 0.97 - pn.nz * 0.15; player.yaw += angDiff(player.yaw, Math.atan2(-tx * sg, -tz * sg)) * Math.min(1, dt * 9); }
    }
    sp = Math.hypot(player.vx, player.vz); skate.prevYaw = player.yaw; const leanT = skate.spin > 0 ? 0 : -skate.st * Math.min(1, sp / 6) * 0.17; skate.lean += (leanT - skate.lean) * Math.min(1, dt * 6); player.bob += sp * dt * 0.8;
  }
  function rideSkate(dt, kf, ks, run) {
    skate.gt += dt;   // Spielzeit auf dem Eis (für Tests)
    if (skate.enter) {   // von der Bank aufs Eis gleiten
      const en = skate.enter; en.t += dt; const k = Math.min(1, en.t / 0.9), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      player.x = en.x0 + (en.x1 - en.x0) * e; player.z = en.z0 + (en.z1 - en.z0) * e; player.yaw = en.yaw0 + angDiff(en.yaw0, en.yaw1) * e; player.pitch = en.pitch0 + (-0.06 - en.pitch0) * e;
      if (k >= 1) { skate.enter = null; player.vx = -Math.sin(player.yaw) * 1.2; player.vz = -Math.cos(player.yaw) * 1.2; }
      skate.prevYaw = player.yaw;
    } else {
      if (tp.on) { skateBehind(dt, kf || joy.y, ks || joy.x, run); skateEnd(dt); return; }
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), fx = -sy, fz = -cy;
      const useKb = !!(kf || ks), len = useKb ? Math.hypot(kf, ks) : Math.hypot(joy.x, joy.y), act = len > 0.08;
      const ff = act ? (useKb ? kf : joy.y) / len : 0, ss = act ? (useKb ? ks : joy.x) / len : 0;
      let sp = Math.hypot(player.vx, player.vz);
      if (act && skate.spin <= 0) {
        const fwd = player.vx * fx + player.vz * fz;
        const push = ff < 0 && fwd > 0.3 ? 9 : (run ? 6.5 : 4.2) * Math.min(1, len);   // rückwärts drücken bei Fahrt = Bremsen (stärker)
        player.vx += (fx * ff + cy * ss) * push * dt; player.vz += (fz * ff - sy * ss) * push * dt;
        skate.snd -= dt; if (skate.snd < 0 && ff > 0) { skate.snd = run ? 0.42 : 0.6; audio?.skate?.(Math.min(1, sp / 8)); }
      }
      sp = Math.hypot(player.vx, player.vz);
      if (sp > 0.05) {   // die Kufen greifen: die Fahrtrichtung dreht langsam mit dem Blick mit, solange man vorwärts gleitet
        const dot = (player.vx * fx + player.vz * fz) / sp;
        if (dot > 0.25 && skate.spin <= 0) { const k = Math.min(1, dt * 1.6 * dot); player.vx += (fx * sp - player.vx) * k; player.vz += (fz * sp - player.vz) * k; }
        const fr = Math.exp(-(act ? 0.12 : 0.32) * dt); player.vx *= fr; player.vz *= fr;   // kaum Reibung: lange ausgleiten
        const vmax = run ? 10 : 7.2; sp = Math.hypot(player.vx, player.vz); if (sp > vmax) { player.vx *= vmax / sp; player.vz *= vmax / sp; }
      }
      if (skate.spin > 0) { const s0 = skate.spin; skate.spin = Math.max(0, skate.spin - dt); player.yaw += (s0 - skate.spin) / 1.1 * Math.PI * 2; player.vx *= Math.exp(-1.5 * dt); player.vz *= Math.exp(-1.5 * dt); }
      player.x += player.vx * dt; player.z += player.vz * dt;
      skateEdge();
      sp = Math.hypot(player.vx, player.vz);
      const yawRate = angDiff(skate.prevYaw, player.yaw) / Math.max(dt, 1e-3); skate.prevYaw = player.yaw;
      const leanT = skate.spin > 0 ? 0 : Math.max(-0.16, Math.min(0.16, yawRate * sp * 0.02 - ss * 0.05));   // in die Kurve legen
      skate.lean += (leanT - skate.lean) * Math.min(1, dt * 5);
      player.bob += sp * dt * 0.8;
    }
    skateEnd(dt);
  }
  function skateEnd(dt) {
    if (player.jy > 0 || player.vy > 0) { player.vy -= 15 * dt; player.jy += player.vy * dt; if (player.jy <= 0) { player.jy = 0; player.vy = 0; audio?.skate?.(0.9); if (skate.flip > 0) { skate.flip = 0; skate.flips++; puff(new THREE.Vector3(player.x, 0.25, player.z), 10); opts.onThing?.('backflip', skate.flips); } } }
    if (skate.flip > 0) skate.flip += dt;
    player.y = 0.08 + EYE - 0.05 + player.jy + (REDUCED ? 0 : Math.sin(player.bob) * 0.025);
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + flipAngle(), player.yaw, REDUCED ? 0 : skate.lean);
    const nt = uiBlocked() ? null : findNearThing();
    if (nearN !== null || nt !== nearT || (nt && nt.label !== nearLabel)) { nearN = null; nearT = nt; nearLabel = nt ? nt.label : null; onNearDoor?.(nt ? { kind: 'thing', label: nt.label } : null); }
  }

  // ---- Rückwärtssalto auf Schlittschuhen: Q / 🤸 = hoher Sprung, die Kamera dreht einmal rückwärts über Kopf ----
  const FLIP_V = 7.2, FLIP_T = 2 * FLIP_V / 15;   // Absprung-Tempo und Flugzeit (Schwerkraft 15)
  function backflip() {
    if (mode !== 'walk' || uiBlocked() || !skate.on || skate.enter || player.jy > 0 || skate.spin > 0) return;
    player.vy = FLIP_V; player.jy = 0.001; skate.flip = 1e-4; audio?.whoosh?.();
  }
  const flipAngle = () => { if (!(skate.flip > 0)) return 0; const k = Math.min(1, skate.flip / FLIP_T); return Math.PI * 2 * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2); };

  // Hilfsfunktion: Einheitszylinder (Höhe 1) zwischen zwei Punkte spannen (Angelrute, Schnur, Zügel)
  const _yAx = new THREE.Vector3(0, 1, 0), _dv = new THREE.Vector3();
  function stretch(m, a, b) { _dv.subVectors(b, a); const L = _dv.length() || 1e-4; m.position.copy(a).addScaledVector(_dv, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(_yAx, _dv.multiplyScalar(1 / L)); }

  // ---- Eisfischen: Loch im Teich, Angel auswerfen, bei Biss schnell E. Es beißen nur Schuhe, Dosen, Töpfe, Reifen – und selten eine Christbaumkugel. Nie ein Fisch. ----
  const holeA = benchA + 2.0, hole = { x: pond.x0 + pond.ax * 4 + Math.cos(holeA) * pond.r * 0.86, z: pond.z0 + pond.az * 4 + Math.sin(holeA) * pond.r * 0.86 };   // im vorderen Drittel des Teichs, seitlich am Rand (außerhalb der Runden von Zimt und Flocke)
  const fish = { on: false, phase: 'wait', t: 0, catches: 0, pile: [], fly: null, force: null, lastId: null, stand: null, bucket: null, rod: null, line: null, bob: null, rest: null, thing: null, ph: 0 };
  // Fänge: id = Objektname in catch.glb (assets/blender/catch.py); kind = Form des prozeduralen Rückfalls, falls die GLB fehlt
  const CATCH = [
    { id: 'boot_hike', kind: 'boot', emoji: '🥾', text: 'Ein alter Wanderschuh, Größe 46 – links.' },
    { id: 'boot_rubber', kind: 'boot', emoji: '🥾', text: 'Ein Gummistiefel! Der zweite liegt bestimmt auch noch da unten.' },
    { id: 'sneaker', kind: 'boot', emoji: '👟', text: 'Ein Turnschuh mit Loch. Riecht nach Teich und Sommerferien.' },
    { id: 'slipper', kind: 'boot', emoji: '🩴', text: 'Ein Hausschuh mit Bommel. Wer geht denn damit aufs Eis?' },
    { id: 'can_peas', kind: 'can', emoji: '🥫', text: 'Eine rostige Blechdose: Erbsensuppe, haltbar bis 1987.' },
    { id: 'can_sardines', kind: 'can', emoji: '🥫', text: 'Eine Dose Ölsardinen – leer. Die Fische waren schneller.' },
    { id: 'can_cookies', kind: 'can', emoji: '🍪', text: 'Eine Keksdose! … leider nur mit Teichwasser gefüllt.' },
    { id: 'can_soda', kind: 'can', emoji: '🥤', text: 'Eine plattgedrückte Limodose. Ein echter Fang für die Wertstofftonne.' },
    { id: 'pot', kind: 'pot', emoji: '🍲', text: 'Ein verbeulter Kochtopf ohne Deckel. Die Suppe war schon vor Jahren aus.' },
    { id: 'kettle', kind: 'pot', emoji: '🫖', text: 'Ein Teekessel mit Pfeife – pfeift leider nicht mehr. Eingefroren, vermutlich.' },
    { id: 'tire_flat', kind: 'tire', emoji: '🛞', text: 'Ein Fahrradreifen, platt wie eine Flunder. Der Fisch ist sicher längst weg.' },
    { id: 'tire_spokes', kind: 'tire', emoji: '🚲', text: 'Ein Reifen mit Speichen. Der Radler wird ihn vermissen – oder auch nicht.' },
    { id: 'bauble', kind: 'bauble', emoji: '🎄', weight: 0.6, text: 'Eine Christbaumkugel, rot und glänzend! Die einzige schöne Sache im ganzen Teich.' },   // selten
  ];
  const pickCatch = () => { let r = Math.random() * CATCH.reduce((a, c) => a + (c.weight ?? 1), 0); for (const c of CATCH) { r -= c.weight ?? 1; if (r <= 0) return c; } return CATCH[0]; };   // bewusst Math.random: pro Sitzung abwechslungsreich
  let catchTpl = null;
  {
    const fg = new THREE.Group(); scene.add(fg); fish.g = fg;   // Eisloch, Eimer, Angel und Fänge: fehlen, solange 'skate' gesperrt ist
    const ux = skateArea.x - hole.x, uz = skateArea.z - hole.z, L = Math.hypot(ux, uz);
    fish.stand = { x: hole.x + ux / L * 1.15, z: hole.z + uz / L * 1.15 };
    const side = { x: -uz / L, z: ux / L }; fish.bucket = { x: fish.stand.x + side.x * 1.0, z: fish.stand.z + side.z * 1.0 };
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshPhongMaterial({ color: 0x0a1626, specular: 0x5f7fa8, shininess: 80, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    water.rotation.x = -Math.PI / 2; water.position.set(hole.x, 0.085, hole.z); fg.add(water);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.66, 30), lambert(0xf4f8ff, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); rim.rotation.x = -Math.PI / 2; rim.position.set(hole.x, 0.088, hole.z); fg.add(rim);
    const chunkM = new THREE.MeshPhongMaterial({ color: 0xd6ecfb, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + rng() * 0.5, c = box(0.14 + rng() * 0.12, 0.06 + rng() * 0.04, 0.1 + rng() * 0.08, chunkM, hole.x + Math.cos(a) * (0.75 + rng() * 0.2), 0.11, hole.z + Math.sin(a) * (0.75 + rng() * 0.2)); c.rotation.set(rng() * 0.4, rng() * 3, rng() * 0.4); fg.add(c); }
    const bucket = new THREE.Group(); bucket.position.set(fish.bucket.x, 0.08, fish.bucket.z); fg.add(bucket);
    bucket.add(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.36, 16, 1, true), new THREE.MeshPhongMaterial({ color: 0x8b97a8, specular: 0xffffff, shininess: 60, side: THREE.DoubleSide })).translateY(0.18));
    bucket.add(new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), lambert(0x4a5363)).rotateX(-Math.PI / 2).translateZ(0.01));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 4, 16, Math.PI), lambert(0x5a6270)); handle.position.y = 0.36; handle.rotation.y = 0.6; bucket.add(handle);
    const rodM = lambert(0x6a4326), lineM = new THREE.MeshBasicMaterial({ color: 0xe8eef8, transparent: true, opacity: 0.8 });
    fish.rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.02, 1, 6), rodM); fish.line = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 4), lineM);
    fish.bob = new THREE.Group(); fish.bob.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), lambert(0xe23a3a))); fish.bob.add(new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 8, 0, 6.283, 0, 1.3), lambert(0xffffff)));
    for (const m of [fish.rod, fish.line, fish.bob]) { m.visible = false; m.frustumCulled = false; fg.add(m); }
    fish.rest = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.02, 1.5, 6), rodM); fish.rest.rotation.z = Math.PI / 2 - 0.05; fish.rest.rotation.y = Math.atan2(uz, -ux); fish.rest.position.set(fish.bucket.x + side.x * 0.45, 0.1, fish.bucket.z + side.z * 0.45); fg.add(fish.rest);
    things.push(fish.thing = { x: fish.stand.x, z: fish.stand.z, see: { x: hole.x, z: hole.z }, w: 1.0, r: 2.4, lock: 'skate', label: '🎣 Eisfischen', action: () => fishAction() });
  }
  function catchMesh(id, kind) {
    if (catchTpl === null) catchTpl = hasModel('catch') ? instance('catch') : false;
    const src = catchTpl && catchTpl.getObjectByName(id);
    if (src) { const m = src.clone(true); m.position.set(0, 0, 0); m.name = id; return m; }   // in Blender modelliert (assets/blender/catch.py)
    const g = new THREE.Group(); g.name = id;
    if (kind === 'boot') {
      const c = pick([0x6b4a2f, 0x3f6b3a, 0x4a4f5e, 0x8a3a2a]), m = lambert(c), dark = lambert(0x2a2622);
      g.add(box(0.13, 0.035, 0.32, dark, 0, 0.018, 0)); g.add(box(0.12, 0.09, 0.27, m, 0, 0.08, 0.02)); g.add(box(0.12, c === 0x3f6b3a ? 0.3 : 0.16, 0.12, m, 0, c === 0x3f6b3a ? 0.2 : 0.14, -0.08));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), m).translateY(0.08).translateZ(0.13));
    } else if (kind === 'pot') {   // Topf liegt auf der Seite, Henkel ragt nach oben
      const inner = new THREE.Group(); inner.rotation.z = Math.PI / 2; inner.position.y = 0.085; g.add(inner);
      const steel = new THREE.MeshPhongMaterial({ color: 0x9aa3ad, specular: 0xffffff, shininess: 40, side: THREE.DoubleSide });
      inner.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.09, 14, 1, true), steel).translateY(0.045));   // offener Zylinder
      inner.add(new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), steel).rotateX(-Math.PI / 2));   // Boden
      const dent = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), lambert(0x6f7782)); dent.position.set(0.07, 0.05, 0.03); dent.scale.set(0.4, 1, 1); inner.add(dent);   // Delle
      const hd = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.007, 4, 12, Math.PI), lambert(0x2a2622)); hd.position.y = 0.03; inner.add(hd);   // Henkel
    } else if (kind === 'tire') {   // Fahrradreifen liegt flach auf dem Eis
      const rimM = lambert(0xb0b4ba), tire = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 22), lambert(0x1f1f22)), rim = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 16), rimM);
      tire.rotation.x = rim.rotation.x = Math.PI / 2; tire.position.y = rim.position.y = 0.035; g.add(tire, rim);
      for (let i = 0; i < 3; i++) { const s = box(0.17, 0.006, 0.008, rimM, 0, 0.035, 0); s.rotation.y = i * Math.PI / 3; g.add(s); }   // Speichen
    } else if (kind === 'bauble') {   // Christbaumkugel: glänzend, mit Goldkappe und Öse
      const red = new THREE.MeshPhongMaterial({ color: pick([0xc4262e, 0x2f6fb3]), specular: 0xffffff, shininess: 120 }), gold = new THREE.MeshPhongMaterial({ color: 0xd4a72c, specular: 0xffffff, shininess: 100 });
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 18, 12), red).translateY(0.08));
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.005, 4, 18), gold); band.rotation.x = Math.PI / 2; band.position.y = 0.08; g.add(band);   // goldenes Band
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.03, 8), gold).translateY(0.165));   // Kappe
      const oese = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 4, 10), gold); oese.position.y = 0.2; g.add(oese);   // Öse
    } else {
      const tin = new THREE.MeshPhongMaterial({ color: 0xb8c0c8, specular: 0xffffff, shininess: 70 });
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.17, 14), tin).translateY(0.085));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.067, 0.09, 14), lambert(pick([0xc4262e, 0x2f6fb3, 0xe0a020, 0x2f9e66]))).translateY(0.085));
      const rust = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), lambert(0x8a4a22)); rust.position.set(0.05, 0.14, 0.02); rust.scale.set(0.5, 0.4, 1); g.add(rust);
      g.rotation.z = Math.PI / 2;   // Dosen liegen auf der Seite
    }
    return g;
  }
  function fishAction() {
    if (!fish.on) return startFishing();
    if (fish.phase === 'bite') return reelIn();
    stopFishing(); opts.onThing?.('fish-nothing');
  }
  function startFishing() {
    if (mode !== 'walk' || uiBlocked() || fish.on || curl.on || snow.on || indoor.on || train.on || shut('skate')) return;
    if (skate.on) { opts.onThing?.('fish-skates'); return; }
    const s = fish.stand; fish.on = true; fish.phase = 'wait'; fish.t = 2.5 + rng() * 3.5; player.vx = player.vz = 0;
    wtween = { t: 0, dur: 0.8, x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1: s.x, z1: s.z, yaw1: Math.atan2(-(hole.x - s.x), -(hole.z - s.z)), pitch1: -0.62 };
    fish.rod.visible = fish.line.visible = fish.bob.visible = true; fish.rest.visible = false; fish.thing.label = '🎣 Angel einholen';
    audio?.whoosh?.(); opts.onThing?.('fish-start');
  }
  function stopFishing() {
    if (!fish.on) return; fish.on = false;
    fish.rod.visible = fish.line.visible = fish.bob.visible = false; fish.rest.visible = true; fish.thing.label = '🎣 Eisfischen';
  }
  function reelIn() {
    const c = (fish.force && CATCH.find((x) => x.id === fish.force)) || pickCatch(), m = catchMesh(c.id, c.kind); fish.force = null; fish.lastId = c.id; m.userData.catchId = c.id; m.position.set(hole.x, 0.1, hole.z); fish.g.add(m);
    const a = rng() * 6.283, to = new THREE.Vector3(fish.bucket.x + Math.cos(a) * (0.45 + rng() * 0.35), 0.09, fish.bucket.z + Math.sin(a) * (0.45 + rng() * 0.35));
    fish.fly = { m, t: 0, from: m.position.clone(), to, spin: (rng() - 0.5) * 12 };
    fish.pile.push(m); if (fish.pile.length > 8) fish.g.remove(fish.pile.shift());
    puff(new THREE.Vector3(hole.x, 0.3, hole.z), 10); audio?.splat?.(); fish.catches++;
    fish.phase = 'wait'; fish.t = 3 + rng() * 4; fish.thing.label = '🎣 Angel einholen';
    opts.onThing?.('fish', { id: c.id, kind: c.kind, emoji: c.emoji, text: c.text, n: fish.catches });
  }
  const _fA = new THREE.Vector3(), _fB = new THREE.Vector3(), _fC = new THREE.Vector3();
  function updateFishing(dt) {
    if (fish.fly) {   // der Fang fliegt im Bogen neben den Eimer
      const f = fish.fly; f.t += dt / 0.9; const k = Math.min(1, f.t);
      f.m.position.lerpVectors(f.from, f.to, k); f.m.position.y = 0.1 + Math.sin(k * Math.PI) * 1.9 + (f.to.y - 0.1) * k; f.m.rotation.y += f.spin * dt * (1 - k);
      if (k >= 1) { fish.fly = null; audio?.step?.(0.5); }
    }
    if (!fish.on) return;
    fish.ph += dt; fish.t -= dt;
    if (fish.phase === 'wait' && fish.t <= 0) { fish.phase = 'bite'; fish.t = 1.8; puff(new THREE.Vector3(hole.x, 0.2, hole.z), 6); audio?.splat?.(); fish.thing.label = '🎣 Es zappelt – einholen!'; opts.onThing?.('fish-bite'); }
    else if (fish.phase === 'bite' && fish.t <= 0) { fish.phase = 'wait'; fish.t = 3 + rng() * 4; fish.thing.label = '🎣 Angel einholen'; opts.onThing?.('fish-miss'); }
    const bite = fish.phase === 'bite', sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    _fA.set(player.x + cy * 0.24 - sy * 0.3, player.y - 0.62, player.z - sy * 0.24 - cy * 0.3);                // Griff unten rechts im Blick
    _fB.set(hole.x + (_fA.x - hole.x) * 0.12, 1.15 - (bite ? 0.16 + Math.sin(fish.ph * 26) * 0.06 : Math.sin(fish.ph * 1.7) * 0.015), hole.z + (_fA.z - hole.z) * 0.12);   // Spitze über dem Loch, biegt sich beim Biss
    stretch(fish.rod, _fA, _fB);
    fish.bob.position.set(hole.x + (bite ? Math.sin(fish.ph * 31) * 0.05 : 0), 0.1 + (bite ? -0.05 + Math.sin(fish.ph * 22) * 0.035 : Math.sin(fish.ph * 2.2) * 0.012), hole.z + (bite ? Math.cos(fish.ph * 27) * 0.05 : 0));
    _fC.copy(fish.bob.position); _fC.y += 0.05; stretch(fish.line, _fB, _fC);
  }

  // ---- Rundfahrt mit dem Rentierschlitten: feste Route auf dem äußeren Ringweg einmal ums Dorf ----
  const ride = { on: false, active: false, s: 0, v: 0, g: null, deer: [], thing: null, blk: [], snd: 0, a0: 0, h: 0, len: 0, ph: 0 };
  const RIDE_R = ROADS[2];
  const _rp = new THREE.Vector3(), _rq = new THREE.Vector3();
  const ridePoint = (a, out) => { const rc = RIDE_R + ringOff(RIDE_R, a); return out.set(Math.cos(a) * rc, 0, Math.sin(a) * rc); };
  {
    ride.a0 = Math.atan2(pond.z, pond.x) + Math.PI; ride.len = 2 * Math.PI * RIDE_R;   // Haltestelle gegenüber dem Teich
    const g = new THREE.Group(); scene.add(g); ride.g = g;
    if (hasModel('ridesleigh')) g.add(instance('ridesleigh'));   // in Blender modelliert (assets/blender/ridesleigh.py)
    else { const red = lambert(0xb8222b), gold = lambert(0xe8b13a); g.add(box(1.1, 0.45, 2.0, red, 0, 0.6, 0)); g.add(box(1.1, 0.6, 0.15, red, 0, 1.0, -0.95)); for (const s of [-1, 1]) g.add(box(0.06, 0.06, 2.4, gold, s * 0.48, 0.08, 0.1)); }
    // Rentier (reindeer.glb x0.85): Rumpf ±0.30 breit, Rücken y≈1.15, Brust bei z≈+0.4*0.85 vor der Mitte, Hinterteil bei z≈-0.7 -> Geschirr nur außen und zwischen den Tieren
    const DX = 0.55, DZ = 2.55, CZ = DZ + 0.34;   // Rentierabstand, Rentier-Mitte, Brustgeschirr
    for (const s of [-1, 1]) { const d = buildReindeer(false); d.scale.setScalar(0.85); d.position.set(s * DX, 0, DZ); g.add(d); ride.deer.push(d); }
    const rein = lambert(0x5a2a1a), wood = lambert(0x6b4226), bell = new THREE.MeshBasicMaterial({ color: hot(0xffd060, 1.6) });
    const cyl = (a, b, r, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 6), m); stretch(c, a, b); g.add(c); return c; };
    const bellAt = (p) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), bell); b.position.copy(p); g.add(b); };
    const pole = [new THREE.Vector3(0, 0.38, 1.15), new THREE.Vector3(0, 0.92, CZ)];   // Deichsel mittig zwischen den Tieren, steigt zum Joch an der Brust
    cyl(pole[0], pole[1], 0.03, wood); cyl(new THREE.Vector3(-DX, 0.92, CZ), new THREE.Vector3(DX, 0.92, CZ), 0.022, wood);   // Joch quer vor den Brustkörben (zwischen den Rümpfen sichtbar)
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 6, 20), rein); ring.scale.set(0.36, 0.47, 1); ring.position.set(s * DX, 0.9, CZ); g.add(ring);   // Brustgeschirr um Brust und Schultern
      const ox = s * (DX + 0.4), pts = [new THREE.Vector3(s * 0.5, 0.42, 1.15), new THREE.Vector3(s * 0.98, 0.78, 1.62), new THREE.Vector3(ox + s * 0.03, 0.84, CZ)];   // Zugstrang: Kufe -> außen an der Flanke vorbei -> Ring
      cyl(pts[0], pts[1], 0.02, rein); cyl(pts[1], pts[2], 0.02, rein);
      for (let i = 0; i < 4; i++) bellAt(_rp.lerpVectors(pts[1], pts[2], 0.15 + i * 0.22).setY(0.74));   // Schellen am Strang, unter der Flanke sichtbar
      bellAt(new THREE.Vector3(s * DX, 1.38, CZ + 0.02));
    }
    const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc870, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); lampGlow.scale.set(0.9, 0.9, 1); lampGlow.position.set(0.52, 1.24, 0.82); g.add(lampGlow);
    ride.blk = [{ x: 0, z: 0, r: 1.35, lock: 'sleigh' }, { x: 0, z: 0, r: 1.1, lock: 'sleigh' }]; playerBlockers.push(...ride.blk);
    things.push(ride.thing = { x: 0, z: 0, see: { x: 0, z: 0 }, w: 2.0, r: 3.2, lock: 'sleigh', label: '🦌 Rundfahrt mit dem Rentierschlitten', action: () => startRide() });
    ride.petN = 0; ride.pet = [];   // Rentiere streicheln: je ein Ding außen neben dem Kopf (lx/lz = Lage im Schlitten-System)
    for (const [i, name] of [[0, 'Komet'], [1, 'Tänzer']]) { const sx = i === 0 ? -1 : 1, p = { name, g: ride.deer[i], head: ride.deer[i].userData.parts.head, nod: false, t: 0, lx: sx * (DX + 0.9), lz: DZ + 0.9, thing: null }; p.thing = { x: 0, z: 0, see: { x: 0, z: 0 }, w: 0.5, r: 1.2, lock: 'sleigh', label: '🦌 ' + name + ' streicheln', action: () => petDeer(p) }; things.push(p.thing); ride.pet.push(p); }
    placeRide(0);
  }
  function placeRide(s) {   // Schlitten an Wegstrecke s (m) setzen
    const a = ride.a0 + s / RIDE_R; ridePoint(a, _rp); ridePoint(a + 0.02, _rq); const h = Math.atan2(_rq.x - _rp.x, _rq.z - _rp.z);
    ride.g.position.set(_rp.x, heightAt(_rp.x, _rp.z), _rp.z); ride.g.rotation.y = h; ride.h = h; ride.g.updateMatrixWorld(true);
    const fx = Math.sin(h), fz = Math.cos(h);
    ride.blk[0].x = _rp.x; ride.blk[0].z = _rp.z; ride.blk[1].x = _rp.x + fx * 2.5; ride.blk[1].z = _rp.z + fz * 2.5;
    if (!ride.active) { const lx = Math.cos(h), lz = -Math.sin(h); ride.thing.x = _rp.x + lx * 1.4; ride.thing.z = _rp.z + lz * 1.4; ride.thing.see.x = _rp.x + fx * 0.6; ride.thing.see.z = _rp.z + fz * 0.6; }   // Einstieg links
    for (const p of ride.pet) { const hx = p.lx * 0.4, hz = p.lz - 0.5; p.thing.see.x = _rp.x + hx * fz + hz * fx; p.thing.see.z = _rp.z - hx * fx + hz * fz; p.thing.x = ride.active ? 1e5 : _rp.x + p.lx * fz + p.lz * fx; p.thing.z = ride.active ? 1e5 : _rp.z - p.lx * fx + p.lz * fz; }   // Streichel-Rentiere mit dem Schlitten mitführen, während der Fahrt weg
  }
  const rideExit = { label: '🛑 Aussteigen', action: () => hopOffRide() };
  function startRide() {
    if (mode !== 'walk' || uiBlocked() || ride.active || ride.away || sm.on || train.on || shut('sleigh')) return;   // away: ein Rentier ist gerade unterwegs (Rentierflug)
    curl.stop(true); snow.stop(true); indoor.exit(true); stopSkate(true); stopFishing(); ride.on = ride.active = true; ride.s = 0; ride.v = 0; ride.thing.x = ride.thing.z = 1e5;
    for (const b of ride.blk) b.r = 0;   // während der Fahrt kein Hindernis (man sitzt ja drin)
    wtween = null; player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0; player.yaw = ride.h + Math.PI; player.pitch = -0.08;
    audio?.bells?.(1); opts.onThing?.('ride-start');
  }
  function hopOffRide(quiet = false) {
    if (!ride.on) return; ride.on = false;
    const h = ride.h, lx = Math.cos(h), lz = -Math.sin(h); player.x = ride.g.position.x + lx * 1.6; player.z = ride.g.position.z + lz * 1.6; player.pitch = -0.05; player.vx = player.vz = 0;
    collidePlayer(); if (!quiet) opts.onThing?.('ride-end', ride.s >= ride.len - 0.5);
  }
  function updateRide(dt) {
    if (!ride.active) return;
    const left = ride.len - ride.s;
    ride.v = Math.min(ride.v + 1.8 * dt, 6.5, Math.sqrt(2 * 1.4 * Math.max(0, left)) + 0.25);   // sanft anfahren, vor der Haltestelle abbremsen
    ride.s = Math.min(ride.len, ride.s + ride.v * dt); ride.ph += dt * ride.v;
    const h0 = ride.h; placeRide(ride.s);
    if (ride.on) player.yaw += angDiff(h0, ride.h);   // Blick dreht mit dem Schlitten mit
    const gal = Math.min(1, ride.v / 3);
    ride.deer.forEach((d, i) => { d.userData.parts.legs.forEach((l, k) => { l.rotation.x = Math.sin(ride.ph * 2.6 + i * 1.3 + (k % 2) * Math.PI) * 0.55 * gal; }); d.position.y = Math.abs(Math.sin(ride.ph * 2.6 + i)) * 0.06 * gal; if (d.userData.parts.head) d.userData.parts.head.rotation.x = Math.sin(ride.ph * 2.6 + i) * 0.08 * gal; });
    ride.g.children[0].position.y = Math.sin(ride.ph * 1.4) * 0.015;
    const cam = camera.position, near = Math.hypot(cam.x - ride.g.position.x, cam.z - ride.g.position.z);
    ride.snd -= dt; if (ride.snd < 0 && ride.v > 0.5) { ride.snd = 0.36; audio?.from?.('schlitten', ride.g, () => audio.bells(ride.on ? 0.8 : Math.max(0, 1 - near / 30))); }
    const fx = Math.sin(ride.h), fz = Math.cos(ride.h), px = ride.g.position.x + fx * 3.6, pz = ride.g.position.z + fz * 3.6;
    for (const f of figures) { if (f.orbit) continue; const d = Math.hypot(f.g.position.x - px, f.g.position.z - pz); if (d < 1.8 && f.hop <= 0) { f.hop = 1; f.wave = 1.2; if (ride.on && rng() < 0.5) say(f, pick(['Frohe Fahrt!', 'Huiii, schöne Rentiere!', 'Grüß mir den Weihnachtsmann!', 'Klingeling!'])); } }
    if (ride.s >= ride.len) {   // zurück an der Haltestelle
      ride.active = false; ride.v = 0; for (const b of ride.blk) b.r = b === ride.blk[0] ? 1.35 : 1.1;
      hopOffRide(); placeRide(0); ride.s = 0;
    }
  }
  // ---- Rentiere streicheln: Kopf nickt, Grunzen, ein paar Herzchen ----
  const NOD_T = 1.3;   // Dauer einer Streichel-Animation (s)
  const heartTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = '46px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ff5f7e'; x.fillText('❤', 32, 36); return new THREE.CanvasTexture(c); })();
  const heartFx = []; for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); sp.scale.set(0.32, 0.32, 1); sp.visible = false; sp.userData.life = 0; scene.add(sp); heartFx.push(sp); }
  let heartI = 0;
  function petDeer(p) {   // Streicheln: Kopf nickt (updatePet), Grunzen, Herzchen; während des Nickens ignorieren
    if (mode !== 'walk' || uiBlocked() || ride.active || sm.on || p.nod || shut('sleigh')) return;
    p.nod = true; p.t = 0; ride.petN++; tpFocus(p.g, 'pet', { body: 'deer' }); audio?.grunt(1);
    spawnHearts(p.head.getWorldPosition(new THREE.Vector3()), 3);
    opts.onThing?.('pet', { name: p.name, total: ride.petN });
  }
  function spawnHearts(hp, n = 3) { for (let i = 0; i < n; i++) { const sp = heartFx[heartI++ % heartFx.length]; sp.position.set(hp.x + (Math.random() - 0.5) * 0.3, hp.y + 0.2 + Math.random() * 0.15, hp.z + (Math.random() - 0.5) * 0.3); sp.userData.life = 1.5; sp.userData.vx = (Math.random() - 0.5) * 0.4; sp.visible = true; } }
  function updatePet(dt) {
    for (const p of ride.pet) {
      if (p.nod && ride.active) { p.nod = false; p.head.rotation.x = p.head.rotation.z = 0; }   // die Fahrt übernimmt den Kopf (updateRide)
      if (!p.nod) continue;
      p.t += dt; const u = Math.min(1, p.t / NOD_T), env = Math.sin(Math.PI * u);
      p.head.rotation.x = Math.sin(u * Math.PI * 5) * 0.16 * env; p.head.rotation.z = Math.sin(u * Math.PI * 2) * 0.07 * env;   // 2,5 Nicker, dazu sanftes Schräglegen
      if (u >= 1) { p.nod = false; p.head.rotation.x = p.head.rotation.z = 0; }
    }
    for (const sp of heartFx) if (sp.visible) { const l = sp.userData.life -= dt; sp.position.y += dt * 0.45; sp.position.x += sp.userData.vx * dt; sp.material.opacity = Math.max(0, l / 1.5); if (l <= 0) sp.visible = false; }
  }
  const _rs = new THREE.Vector3();
  function rideCamera(dt) {
    _rs.set(0, 1.42, -0.5).applyMatrix4(ride.g.matrixWorld); player.x = _rs.x; player.z = _rs.z;
    player.y = _rs.y + (REDUCED ? 0 : Math.sin(ride.ph * 2.6) * 0.012);
    camera.position.copy(_rs); camera.position.y = player.y; camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    if (nearT !== rideExit) { nearN = null; nearT = rideExit; nearLabel = rideExit.label; onNearDoor?.({ kind: 'thing', label: rideExit.label }); }
  }

  // ---- Schneemobil: frei durchs Dorf und über die Hügel. W/S Gas/Bremse, A/D lenken, Shift = Turbo, E/X = absteigen ----
  // Mehrere Mobile, eine Fahrlogik: sm ist das zuletzt bestiegene (gefahren wird immer nur eines), die anderen stehen mit eigenem Zustand herum
  const smobiles = [];
  let sm = null, starJump = null;   // Sternschanze (starjump.js), ganz am Ende gebaut
  // Das zweite ist blau und getunt: Lack umgefärbt, Rallyestreifen, Heckspoiler, Doppelauspuff, blaues Unterbodenlicht – schneller, aber ohne Rennlizenz
  function tuneBlue(model) {
    model.traverse((o) => {
      const c = o.isMesh && o.geometry.attributes.color; if (!c) return;
      o.geometry = o.geometry.clone(); const col = o.geometry.attributes.color, pos = o.geometry.attributes.position;
      for (let i = 0; i < col.count; i++) {
        const r = col.getX(i), g = col.getY(i), b = col.getZ(i); if (r < 0.1 || r < g * 3 || r < b * 3) continue;   // nur der rote Lack
        const x = Math.abs(pos.getX(i)); if (x > 0.045 && x < 0.13) col.setXYZ(i, 0.85, 0.88, 0.92); else col.setXYZ(i, r * 0.012, r * 0.18, Math.min(1, r * 1.35));
      }
    });
    const blue = lambert(0x1558d8), chrome = lambert(0xc9d2e0), glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x35c8ff).multiplyScalar(1.7) });
    model.add(box(0.92, 0.05, 0.24, blue, 0, 0.9, -1.2)); for (const s of [-1, 1]) { model.add(box(0.05, 0.4, 0.07, chrome, s * 0.27, 0.68, -1.18)); model.add(box(0.04, 0.14, 0.28, chrome, s * 0.46, 0.93, -1.2)); }
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.5, 10), chrome); p.rotation.x = Math.PI / 2; p.position.set(s * 0.36, 0.46, -1.25); model.add(p); model.add(box(0.025, 0.03, 1.5, glowM, s * 0.475, 0.28, -0.4)); }
  }
  // Scheinwerferlicht: Schimmer vor der Linse (einseitige Fläche, von hinten unsichtbar) und beim Fahren ein nach vorn auslaufender Lichtkegel
  function headlight() {
    const add = (opacity, more) => new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, ...more });
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.26), add(0.35, { map: glowTex() })); lens.position.set(0, 0.603, 1.41);
    const len = 3.4, geo = new THREE.CylinderGeometry(0.62, 0.08, len, 20, 6, true), P = geo.attributes.position, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) col.fill((0.5 - P.getY(i) / len) ** 2, i * 3, i * 3 + 3);   // hell an der Linse, am Ende weg
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.rotateX(Math.PI / 2).translate(0, 0, len / 2);
    const cone = new THREE.Mesh(geo, add(0.16, { vertexColors: true })); cone.position.set(0, 0.6, 1.4); cone.rotation.x = 0.1; cone.visible = false;
    return { lens, cone, set: (on) => { cone.visible = on; lens.material.opacity = on ? 0.7 : 0.35; } };
  }
  // Lack eines weiteren Mobils: der rote Lack wird mit k = [r, g, b] umgefärbt (Vertexfarben, eigene Kopie der Geometrie)
  function lackiere(model, k) {
    model.traverse((o) => {
      const c = o.isMesh && o.geometry.attributes.color; if (!c) return;
      o.geometry = o.geometry.clone(); const col = o.geometry.attributes.color;
      for (let i = 0; i < col.count; i++) { const r = col.getX(i), g = col.getY(i), b = col.getZ(i); if (r >= 0.1 && r >= g * 3 && r >= b * 3) col.setXYZ(i, Math.min(1, r * k[0]), Math.min(1, r * k[1]), Math.min(1, r * k[2])); }
    });
  }
  const BIKE_LICHT = { y: 1, z: 0.65 };   // Scheinwerfer des Snowbikes
  // Fahrwerte: [normal, mit Turbo]; roll = Schräglage in Kurven. Das Snowbike ist spritziger als das blaue: zieht stärker an, lenkt direkter, etwas schneller.
  const FAHR = { rot: { vmax: [13.5, 19], acc: [6.5, 9], dreh: 1.45, ansprech: 6, roll: 0.1 }, blau: { vmax: [17, 24], acc: [9.4, 13], dreh: 1.45, ansprech: 6, roll: 0.1 },
    bike: { vmax: [18.2, 25.6], acc: [12.5, 17], dreh: 1.8, ansprech: 9, roll: 0.45 } };
  const fahr = (m) => (m.bike ? FAHR.bike : m.blue ? FAHR.blau : FAHR.rot);
  // Wheelie (nur Snowbike): Shift und Gas kommen bei langsamer Fahrt zusammen; der Bug hebt sich um die Raupe hinten (pivot = hintere Aufstandsfläche).
  // vmax: bis zu diesem Tempo (rund 55 % der Spitze) löst er aus, nachsicht: so lange danach noch (fast gleichzeitig gedrückt).
  const WHEELIE = { a: 0.56, pivot: { y: 0.05, z: -1.28 }, vmax: 10, nachsicht: 0.06, fall: 4.5 };
  const _wp = new THREE.Vector3();
  // Unterkante der Raupe hinten als [z, y] je 2 cm: auf ihr rollt das Snowbike beim Wheelie ab
  function heckProfil(g, model) {
    const min = new Map(), v = new THREE.Vector3(); g.updateMatrixWorld(true);
    model.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { g.worldToLocal(v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); if (v.z > -0.3) continue; const k = Math.round(v.z * 50); if (!min.has(k) || v.y < min.get(k)[1]) min.set(k, [v.z, v.y]); } });
    const pts = [...min.values()]; return { pts, boden: Math.min(...pts.map((q) => q[1])) };
  }
  // Winkel nachführen: hoch zügig (mit leichtem Pendeln), herunter wie von der Schwerkraft gezogen; beim Aufsetzen Rumms und Schneestaub
  function wheelieStep(m, dt) {
    if (m.wheelie) {
      const t = clock.elapsedTime, ziel = WHEELIE.a + (REDUCED ? 0 : 0.035 * Math.sin(t * 5.5) + 0.02 * Math.sin(t * 2.3));
      m.wA += (ziel - m.wA) * Math.min(1, dt * 6); m.wV = 0;
    } else if (m.wA > 0) {
      m.wV -= WHEELIE.fall * dt; m.wA += m.wV * dt;
      if (m.wA <= 0) {
        m.wA = m.wV = 0; m.wBounce = 0.3; audio?.thud?.();
        const x = m.x + Math.sin(m.h) * 1.2, z = m.z + Math.cos(m.h) * 1.2;
        if (!m.env && !m.air) puff(new THREE.Vector3(x, heightAt(x, z) + 0.25, z), 14);
        if (m.on && !REDUCED) { m.dip = 0.07; m.dipT = 0; }
      }
    }
    if (m.wBounce > 0) m.wBounce = Math.max(0, m.wBounce - dt);
  }
  // Handy: Halteknopf für Turbo bzw. Wheelie, nur auf dem Snowbike
  let bikeKnopf = null;
  function turboKnopf(zeigen) {
    if (!bikeKnopf) {
      if (!zeigen) return;
      bikeKnopf = document.createElement('button'); bikeKnopf.id = 'bike-turbo'; bikeKnopf.type = 'button'; bikeKnopf.textContent = '🚀 Turbo';
      bikeKnopf.style.cssText = 'position:fixed;right:18px;bottom:calc(190px + env(safe-area-inset-bottom));z-index:12;padding:16px 18px;border-radius:40px;border:2px solid #ffffff66;background:#1a2a55cc;color:#fff;font:600 16px system-ui,sans-serif;touch-action:none;user-select:none';
      const los = () => keys.delete('ShiftLeft');
      bikeKnopf.addEventListener('pointerdown', (e) => { e.preventDefault(); try { bikeKnopf.setPointerCapture(e.pointerId); } catch { /* egal */ } keys.add('ShiftLeft'); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) bikeKnopf.addEventListener(n, los);
      bikeKnopf.addEventListener('contextmenu', (e) => e.preventDefault());
      document.body.append(bikeKnopf);
    }
    if (bikeKnopf.hidden === zeigen) { bikeKnopf.hidden = !zeigen; if (!zeigen) keys.delete('ShiftLeft'); }
  }
  // extra = zusätzliches Mobil abseits der Rennstrecke: { name, lack } bzw. { name, bike: true } fürs Snowbike (Motorrad mit Ski vorn und Raupe hinten, assets/blender/snowbike.py)
  function addSnowmobile(x, z, h, blueOne = false, extra = null) {
    const bike = !!extra?.bike && hasModel('snowbike');
    const sm = { blue: blueOne, extra: !!extra, bike, on: false, x, z, h, v: 0, steer: 0, pitch: 0, roll: 0, lift: 0, vy: 0, air: false, pitchA: 0, _al: -1, g: null, model: null, bar: null, thing: null, blk: null, spray: 0, hitT: 0, pool: null, beam: null, home: { x, z, h }, tilt: null, heck: null, wheelie: false, wA: 0, wV: 0, wBounce: 0, gasShift: false, slowT: 0 };
    const g = new THREE.Group(); scene.add(g); sm.g = g;
    if (bike || hasModel('snowmobile')) { sm.model = instance(bike ? 'snowbike' : 'snowmobile'); sm.bar = sm.model.getObjectByName('bar'); }   // in Blender modelliert (assets/blender/snowmobile.py)
    else { sm.model = new THREE.Group(); const red = lambert(0xc4262e); sm.model.add(box(0.8, 0.45, 2.2, red, 0, 0.45, 0)); sm.model.add(box(0.5, 0.15, 1.1, lambert(0x1d1f26), 0, 0.74, -0.35)); for (const s of [-1, 1]) sm.model.add(box(0.1, 0.06, 1.2, lambert(0x1d1f26), s * 0.44, 0.05, 1.0)); }
    g.add(sm.model);
    if (blueOne) tuneBlue(sm.model); else if (extra?.lack) lackiere(sm.model, extra.lack);
    sm.model.traverse((o) => { if (o.isMesh && o.material?.name === 'glass') { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.28; o.material.depthWrite = false; } });   // Windschild durchsichtig
    if (blueOne) { const u = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x2f9bff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); u.scale.set(2.4, 0.9, 1); u.position.set(0, 0.22, -0.3); g.add(u); }
    sm.beam = headlight(); g.add(sm.beam.lens, sm.beam.cone); if (bike) { sm.beam.lens.scale.setScalar(0.7); sm.beam.lens.position.set(0, BIKE_LICHT.y, BIKE_LICHT.z + 0.02); sm.beam.cone.position.set(0, BIKE_LICHT.y, BIKE_LICHT.z); }
    sm.pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 8), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xfff1c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    sm.pool.rotation.x = -Math.PI / 2; sm.pool.position.set(0, 0.12, 5.2); g.add(sm.pool);
    if (bike) { sm.tilt = new THREE.Group(); g.add(sm.tilt); sm.tilt.add(sm.model, sm.beam.lens, sm.beam.cone); sm.heck = heckProfil(g, sm.model); }   // kippt beim Wheelie als Ganzes
    sm.blk = { x: sm.x, z: sm.z, r: 1.3 }; playerBlockers.push(sm.blk);
    things.push(sm.thing = { x: sm.x, z: sm.z, w: 1.2, r: 3.0, label: extra ? `🏍️ ${extra.name} fahren` : blueOne ? '🏍️ Blaues Schneemobil fahren' : '🏍️ Schneemobil fahren', action: () => enterSnowmobile(sm) });
    poseSnowmobile(1, sm); smobiles.push(sm); colliders = null;
    return sm;
  }
  { const pk = raceSite.slots.player; sm = addSnowmobile(pk.x, pk.z, pk.h); }   // das erste parkt an der Startlinie des Rennens (Platz 1 der Aufstellung; race.js), Nase in Fahrtrichtung; das zweite steht am Dorfrand (ganz unten)
  // abgestellt: Mobil samt Knopf und Hindernis an seine Stelle
  function parkSnowmobile(m, x = m.x, z = m.z, h = m.h) { m.x = x; m.z = z; m.h = h; m.thing.x = m.blk.x = x; m.thing.z = m.blk.z = z; m.blk.r = 1.3; poseSnowmobile(1, m); }
  function poseSnowmobile(dt, m = sm) {
    const sm = m, H = sm.env?.ground || smGround;   // env: anderswo (Nordpol, northpole.js) mit eigenem Boden
    const fx = Math.sin(sm.h), fz = Math.cos(sm.h), rx = -Math.cos(sm.h), rz = Math.sin(sm.h);
    const gy = H(sm.x, sm.z), hf = H(sm.x + fx * 1.1, sm.z + fz * 1.1), hb = H(sm.x - fx * 1.1, sm.z - fz * 1.1);
    const hr = H(sm.x + rx * 0.5, sm.z + rz * 0.5), hl = H(sm.x - rx * 0.5, sm.z - rz * 0.5);
    const k = Math.min(1, dt * 8);
    sm.pitch += ((sm.air ? sm.pitchA : Math.atan2(hf - hb, 2.2) + (sm.ramp || 0)) - sm.pitch) * k;
    sm.roll += (Math.atan2(hl - hr, 1.0) + sm.steer * fahr(sm).roll * Math.min(1, Math.abs(sm.v) / 8) * (sm.wA > 0.05 ? 0.4 : 1) - sm.roll) * k;   // das Snowbike legt sich in die Kurve
    sm.g.position.set(sm.x, Math.max(gy, (hf + hb) / 2) + sm.lift, sm.z); sm.g.rotation.order = 'YXZ'; sm.g.rotation.set(-sm.pitch, sm.h, sm.roll); sm.g.updateMatrixWorld(true);
    if (sm.tilt) {   // Wheelie: um die Raupe hinten kippen; die Aufstandsfläche bleibt dabei auf dem Schnee, auch an Steigungen
      const a = sm.wA, c = Math.cos(a), s = Math.sin(a), P = WHEELIE.pivot;
      const feder = !REDUCED && sm.wBounce > 0 ? Math.sin((0.3 - sm.wBounce) / 0.3 * Math.PI) * 0.035 : 0;
      let tief = 1e9, kz = P.z, ky = P.y;   // tiefster Punkt der gekippten Raupe: er bleibt auf Höhe der Standfläche
      for (const [z, y] of sm.heck.pts) { const h = P.y + (y - P.y) * c + (z - P.z) * s; if (h < tief) { tief = h; kz = z; ky = y; } }
      sm.tilt.rotation.x = -a; sm.tilt.position.set(0, P.y - (P.y * c + P.z * s) + (a > 0 ? sm.heck.boden - tief : 0) - feder, P.z - (-P.y * s + P.z * c));
      if (a > 0 && !sm.air) { _wp.set(0, sm.heck.boden, P.z - (ky - P.y) * s + (kz - P.z) * c).applyMatrix4(sm.g.matrixWorld); sm.g.position.y += (H(_wp.x, _wp.z) + 0.02 - _wp.y) * Math.min(1, a / 0.15); sm.g.updateMatrixWorld(true); }
    }
    if (sm.bar) sm.bar.rotation.y = -sm.steer * 0.35;   // Lenker dreht um die Lenksäule (Blender-Z = three-Y)
  }
  // Spuren im Schnee: Kufen vorn (je Seite), breite geriffelte Raupe hinten; Ringpuffer, alle 0.35 m der Strecke ein Stück
  const TS = 0.35, TN = 450, trkMat = (map, op) => new THREE.MeshBasicMaterial({ color: 0x4b5788, map, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const trk = {
    ski: new THREE.InstancedMesh(new THREE.PlaneGeometry(0.1, 0.38), trkMat(canvasTex(32, (g, w) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, '#fff'); gr.addColorStop(0.75, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }), 0.55), TN * 2),
    belt: new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.38), trkMat(canvasTex(64, (g, w) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.12, '#fff'); gr.addColorStop(0.88, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; for (let i = 0; i < 4; i++) g.fillRect(0, i * w / 4 + w * 0.03, w, w * 0.14); }), 0.5), TN),
    n: 0, lx: 0, lz: 0, o: new THREE.Object3D(),
  };
  trk.o.rotation.order = 'YXZ';
  for (const m of [trk.ski, trk.belt]) { m.count = 0; m.frustumCulled = false; scene.add(oldSurface(m)); }
  function layTrack(mesh, i, x, z, h) {   // Stück bei (x, z), nach Kurs h ausgerichtet und an die Geländeneigung angelegt
    const fx = Math.sin(h), fz = Math.cos(h), o = trk.o, sl = (smGround(x + fx * 0.18, z + fz * 0.18) - smGround(x - fx * 0.18, z - fz * 0.18)) / 0.36;
    o.position.set(x, smGround(x, z) + 0.04, z); o.rotation.set(-Math.PI / 2 - Math.atan(sl), h, 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  }
  function updateTracks() {
    if (sm.env || !trk.ski.visible) return;
    const fx = Math.sin(sm.h), fz = Math.cos(sm.h);
    if (Math.abs(sm.v) < 0.3 || sm.air) { trk.lx = sm.x; trk.lz = sm.z; return; }   // im Stand keine Spuren
    let d = Math.hypot(sm.x - trk.lx, sm.z - trk.lz); if (d > TS * 8) { trk.lx = sm.x; trk.lz = sm.z; d = 0; }
    let dirty = false;
    while (d >= TS) {
      const k = TS / d; trk.lx += (sm.x - trk.lx) * k; trk.lz += (sm.z - trk.lz) * k; d = Math.hypot(sm.x - trk.lx, sm.z - trk.lz);
      if (pondSd(trk.lx, trk.lz) < 0.5) continue;   // auf dem Eis keine Spuren
      const i = trk.n % TN, rx = -fz, rz = fx;
      for (const s of [-1, 1]) layTrack(trk.ski, i * 2 + (s > 0 ? 1 : 0), trk.lx + fx * 1.0 + rx * (sm.bike ? 0.03 : 0.44) * s, trk.lz + fz * 1.0 + rz * (sm.bike ? 0.03 : 0.44) * s, sm.h);
      layTrack(trk.belt, i, trk.lx - fx * 0.7, trk.lz - fz * 0.7, sm.h);
      trk.n++; dirty = true;
    }
    if (dirty) { trk.ski.count = Math.min(TN, trk.n) * 2; trk.belt.count = Math.min(TN, trk.n); trk.ski.instanceMatrix.needsUpdate = trk.belt.instanceMatrix.needsUpdate = true; }
  }
  const smExit = { label: '🛑 Absteigen', action: () => exitSnowmobile() };
  function enterSnowmobile(m = sm) {
    if (mode !== 'walk' || uiBlocked() || sm.on || ride.on || train.on) return;
    sm = m; race.ride(m); trk.lx = m.x; trk.lz = m.z;
    curl.stop(true); snow.stop(true); indoor.exit(true); stopSkate(true); stopFishing(); sm.on = true; sm.v = 0; sm.steer = 0; sm.thing.x = sm.thing.z = 1e5; sm.blk.r = 0;
    sm.wheelie = false; sm.wA = sm.wV = 0; sm.gasShift = true; sm.slowT = 0;   // beim Aufsteigen schon gehaltene Tasten lösen keinen Wheelie aus
    wtween = null; player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0; player.yaw = sm.h + Math.PI; player.pitch = -0.12;
    sm.pool.material.opacity = 0.32; sm.beam.set(true); audio?.engine?.(0); opts.onThing?.('snowmobile-start', { bike: sm.bike });
  }
  function exitSnowmobile(quiet = false) {
    if (!sm.on || (!quiet && np?.sledFade)) return; race?.stop(true);   // in der Überblendung durch den Tunnel bleibt man sitzen
    { const o = !sm.env && train?.tube.out(sm.x, sm.z); if (o) { sm.x = o.x; sm.z = o.z; sm.h = o.h; } }   // nie in der Röhre abstellen: neben das Portal
    sm.wheelie = false; turboKnopf(false);   // ein hochgehobener Bug sinkt nach dem Absteigen weich ab (wheelieRest)
    sm.on = false; sm.v = 0; sm.steer = 0; sm.lift = sm.vy = 0; sm.air = sm.crest = false; sm.dip = 0; poseSnowmobile(1); audio?.engine?.(null); sm.pool.material.opacity = 0; sm.beam.set(false);
    const lx = Math.cos(sm.h), lz = -Math.sin(sm.h);   // links absteigen
    const fx = Math.sin(sm.h), fz = Math.cos(sm.h), free = (x, z) => !rockSpots.concat(treeObs, playerBlockers).some((c) => c !== sm.blk && Math.hypot(c.x - x, c.z - z) < c.r + 0.5);
    let ex = sm.x + lx * 1.5, ez = sm.z + lz * 1.5;
    for (const [a, b] of [[1.5, 0], [-1.5, 0], [2.4, 0], [-2.4, 0], [0, -2.3], [1.8, -1.8], [-1.8, -1.8]]) { const x = sm.x + lx * a + fx * b, z = sm.z + lz * a + fz * b; if (free(x, z)) { ex = x; ez = z; break; } }   // links, sonst rechts, weiter weg, hinten
    player.x = ex; player.z = ez; player.pitch = -0.05; player.vx = player.vz = 0; if (sm.env) sm.env.collide(); else collidePlayer();
    parkSnowmobile(sm); if (nearT === smExit) { nearN = nearT = nearLabel = null; onNearDoor?.(null); }   // am Nordpol räumt sonst niemand den Knopf „Absteigen“ weg
    if (!quiet) opts.onThing?.('snowmobile-end');
  }
  // ---- Springen über Kuppen und Schneewellen (alle Mobile, nur im Dorf-Umland, nicht im Rennen; die Rennschanze macht race.hop): am Boden folgt das
  // Mobil dem Gelände; fällt der Boden schneller weg, als die Schwerkraft es herunterzieht, hebt es ab – je schneller, desto höher und weiter. Langsam bleibt es unten.
  const CREST = { G: 10.5, vmin: 7, vyMin: 0.9, vyMax: 6.5 };
  function smGround(x, z) { return heightAt(x, z) + skiSite.rampH(x, z); }   // Schneemobil: samt der Schanze auf der Skipiste
  function smBase(m) { const fx = Math.sin(m.h), fz = Math.cos(m.h); return Math.max(smGround(m.x, m.z), (smGround(m.x + fx * 1.1, m.z + fz * 1.1) + smGround(m.x - fx * 1.1, m.z - fz * 1.1)) / 2); }   // wie poseSnowmobile
  // Kante der Skischanze: wer oben darüber hinausfährt, fliegt (die Kante ist zu scharf für die Kuppen-Erkennung unten); ox/oz: Lage vor diesem Schritt
  function kickHop(m, dt, ox, oz) {
    const h0 = skiSite.rampH(ox, oz); if (m.env || m.air || h0 < 1 || skiSite.rampH(m.x, m.z) > 0) return null;
    const K = skiSite.KICK, q = skiSite.LOC(m.x, m.z); if (q.s > K.s0 - K.len + 0.1) return null;   // nur vorn über die Kante, nicht seitlich herunter
    const v = Math.abs(m.v), b = smBase(m);
    m.crest = m.air = true; m.vy = v > 5 ? Math.min(2.5, v * 0.17) : 0; m.cy = heightAt(ox, oz) + h0 + m.vy * dt; m.lift = m.cy - b; m.airT = 0; m.maxL = m.lift; m.x0 = m.x; m.z0 = m.z; m.v0 = v; m.vy0 = m.vy; m.y0 = m.maxY = m.cy; m.yG = b;
    return { take: m.v };
  }
  function crestHop(m, dt) {
    const b = smBase(m); let ev = null;
    if (m.crest && (!m.air || m.env)) m.crest = false;   // von außen beendet (Rennstart, Versetzen, Absteigen, Tunnel)
    if (m.crest) {
      m.vy -= CREST.G * dt; m.cy += m.vy * dt; m.maxY = Math.max(m.maxY, m.cy); m.airT += dt; m.maxL = Math.max(m.maxL, m.cy - b); m.pitchA = Math.atan2(m.vy, Math.max(5, Math.abs(m.v))) * 0.85;
      if (m.cy <= b) { ev = { land: Math.max(0, (b - m.yG) / dt - m.vy), t: m.airT, max: m.maxL, dist: Math.hypot(m.x - m.x0, m.z - m.z0), v: m.v0, vy: m.vy0, up: m.maxY - m.y0 }; m.crest = m.air = false; m.lift = 0; m.vy = 0; m.jumps = (m.jumps | 0) + 1; m.lastAir = ev; }
      else m.lift = m.cy - b;
    } else if (!m.env && !race.on && !m.air && m.lift < 0.02 && Math.abs(m.v) > CREST.vmin) {
      // Gelände entlang der Fahrtrichtung: Steigung und Krümmung (über je 1 m); biegt der Boden stärker weg, als die Schwerkraft das Mobil herunterzieht, hebt es ab
      const v = Math.abs(m.v), sg = Math.sign(m.v), fx = Math.sin(m.h) * sg, fz = Math.cos(m.h) * sg, g0 = smGround(m.x, m.z), gf = smGround(m.x + fx, m.z + fz), gb = smGround(m.x - fx, m.z - fz);
      const slope = (gf - gb) / 2, bend = gf - 2 * g0 + gb, vy = v * slope;
      if (-bend * v * v > CREST.G && vy > CREST.vyMin && !zumSprung?.onWay(m.x, m.z)) {   // auf dem gewalzten Laternenweg bleibt es am Boden
        m.crest = m.air = true; m.vy = Math.min(CREST.vyMax, vy); m.cy = b + m.vy * dt; m.lift = m.cy - b; m.airT = 0; m.maxL = m.lift; m.x0 = m.x; m.z0 = m.z; m.v0 = v; m.vy0 = m.vy; m.y0 = m.maxY = m.cy; ev = { take: m.v };
      }
    }
    m.yG = b; return ev;
  }
  function landed(m, ev, fx, fz) {   // Rumms und Schneestaub; die Kamera federt sanft nach (nicht bei weniger Bewegung)
    audio?.thud?.(); const y = heightAt(m.x, m.z) + 0.3; puff(new THREE.Vector3(m.x, y, m.z), 16); puff(new THREE.Vector3(m.x - fx * 1.2, y, m.z - fz * 1.2), 10);
    m.v *= ev.land > 4.5 ? 0.9 : 0.97; m.dip = REDUCED ? 0 : Math.min(0.2, 0.03 + ev.land * 0.025); m.dipT = 0;
  }
  const _sv = new THREE.Vector3();
  // abgestiegen, während der Bug noch oben war: weich absetzen
  function wheelieRest(dt) { for (const m of smobiles) if (m.tilt && !m.on && (m.wA > 0 || m.wBounce > 0)) { wheelieStep(m, dt); poseSnowmobile(dt, m); } }
  function driveSnowmobile(dt) {
    const coast = np.sledFade;   // Überblendung im Tunnel (northpole.js): es rollt aus, ganz dunkel steht es
    if (coast === 'black') sm.v = 0;
    const ap = race.auto(), hold = race.holding(), idle = hold || !!coast;   // Rennen: die Ampel hält das Mobil fest; ap = Test-Autopilot
    const thr = idle ? 0 : ap ? ap.thr : Math.max(-1, Math.min(1, (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + joy.y));
    const st = idle ? 0 : ap ? ap.st : Math.max(-1, Math.min(1, (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x));
    const turbo = !idle && (ap ? ap.turbo : keys.has('ShiftLeft') || keys.has('ShiftRight')), F = fahr(sm), vmax = F.vmax[turbo ? 1 : 0];
    // Wheelie: kommen Shift und Gas (Reihenfolge egal) bei Stillstand oder langsamer Vorwärtsfahrt zusammen, hält er, bis eines losgelassen wird – bei jedem Tempo.
    const gasShift = turbo && thr > 0.05;
    if (sm.bike) {
      sm.slowT = sm.v > -0.4 && sm.v <= WHEELIE.vmax ? WHEELIE.nachsicht : Math.max(0, sm.slowT - dt);
      if (gasShift && !sm.gasShift && !sm.air && sm.slowT > 0 && sm.v > -0.4) sm.wheelie = true;
      if (!gasShift) sm.wheelie = false;
      wheelieStep(sm, dt); turboKnopf(touchCapable);
    }
    sm.gasShift = gasShift;
    if (thr > 0.05) sm.v += thr * (sm.v < 0 ? 14 : F.acc[turbo ? 1 : 0]) * dt;   // Gas (aus der Rückwärtsfahrt: erst bremsen)
    else if (thr < -0.05) sm.v += thr * (sm.v > 0 ? 14 : 4) * dt;           // Bremse, im Stand rückwärts
    sm.v *= Math.exp(-(Math.abs(thr) > 0.05 ? 0.1 : 0.7) * dt);               // Schnee bremst
    const slope = Math.sin(sm.pitch); if (!sm.air) sm.v -= slope * 9.8 * 0.35 * dt;          // bergauf langsamer, bergab schneller
    sm.v = Math.max(-4.5, Math.min(vmax, sm.v)); if (hold) sm.v = 0;
    sm.steer += (st - sm.steer) * Math.min(1, dt * (sm.wA > 0.1 ? 3 : F.ansprech));
    const dh = -sm.steer * F.dreh * (sm.wA > 0.1 ? 0.5 : 1) * Math.min(1, Math.abs(sm.v) / 4) * Math.sign(sm.v) * (sm.air ? 0.3 : 1) * dt;
    sm.h += dh; player.yaw += dh;
    const fx = Math.sin(sm.h), fz = Math.cos(sm.h), ox = sm.x, oz = sm.z;
    sm.x += fx * sm.v * dt; sm.z += fz * sm.v * dt;
    // Zusammenstöße: Mitte und Nase gegen Häuser, Bäume, feste Hindernisse
    let hit = false;
    for (const off of [0, 1.15]) {
      player.x = sm.x + fx * off; player.z = sm.z + fz * off; const bx = player.x, bz = player.z; if (sm.env) sm.env.collide(); else collidePlayer(true);
      if (Math.abs(player.x - bx) + Math.abs(player.z - bz) > 1e-4) { sm.x += player.x - bx; sm.z += player.z - bz; hit = true; }
    }
    if (!sm.env && !sm.air && skiSite.rampH(sm.x, sm.z) - skiSite.rampH(ox, oz) > 0.6) { sm.x = ox; sm.z = oz; sm.v *= -0.2; hit = true; }   // gegen die Stirnseite der Schanze: nicht hinaufspringen
    sm.hitT -= dt;
    if (hit) { if (Math.abs(sm.v) > 3.5 && sm.hitT <= 0) { audio?.splat?.(); if (!sm.env) puff(new THREE.Vector3(sm.x + fx * 1.4, heightAt(sm.x, sm.z) + 0.6, sm.z + fz * 1.4), 12); sm.hitT = 0.6; } sm.v *= Math.exp(-6 * dt); }
    if (Math.abs(sm.v) > 2 && !sm.env) { village.scare(sm.x + fx * 1.2, sm.z + fz * 1.2); herd?.scare(sm.x + fx * 1.2, sm.z + fz * 1.2); graukatze?.scare(sm.x + fx * 1.2, sm.z + fz * 1.2); }
    if (!sm.env) for (const f of figures) {   // Dorfbewohner springen erschrocken zur Seite
      if (f.orbit) continue; const d = Math.hypot(f.g.position.x - (sm.x + fx * 1.2), f.g.position.z - (sm.z + fz * 1.2));
      if (d < 1.9 && Math.abs(sm.v) > 2) { if (f.hop <= 0) { f.hop = 1; f.wave = 1; if (rng() < 0.6) say(f, pick(['Hey, langsam!', 'Huch!', 'Fahr vorsichtig!', 'Brumm brumm!', 'Darf ich auch mal?'])); } if (d < 1.1) sm.v *= Math.exp(-8 * dt); }
    }
    { const ev = sm.crest ? null : race.hop(sm, dt);   // Schanze: Absprung, Flug (Parabel), Landung mit Rumms und Schneestaub
      if (ev?.take) audio?.whoosh?.();
      if (ev?.land) { race.noteHop(ev); landed(sm, ev, fx, fz); }
      if (!sm.env && !race.on && starJump?.hop(sm, smBase(sm))?.take) audio?.whoosh?.();
      if (kickHop(sm, dt, ox, oz)) audio?.whoosh?.();
      const cv = crestHop(sm, dt);   // Kuppen und Schneewellen im Umland
      if (cv?.take) audio?.whoosh?.();
      if (cv?.land) { if (cv.t > 0.12) landed(sm, cv, fx, fz); opts.onThing?.('sm-air', { t: cv.t, dist: cv.dist, max: cv.max }); } }
    poseSnowmobile(dt); updateTracks(); race.afterDrive(dt);
    sm.spray -= dt; if (!sm.env && !sm.air && Math.abs(sm.v) > 5 && sm.spray < 0) { sm.spray = 0.09; puff(new THREE.Vector3(sm.x - fx * 1.4, heightAt(sm.x, sm.z) + 0.25, sm.z - fz * 1.4), 2); }
    audio?.engine?.(Math.min(1, Math.abs(sm.v) / (sm.bike ? 20 : sm.blue ? 19.5 : 19) + (sm.wheelie ? 0.15 : 0)), thr, sm.bike ? 1.45 : 1);   // das blaue dreht etwas höher, das Snowbike knattert heller
    const wf = sm.bike ? Math.min(1, sm.wA / WHEELIE.a) : 0;   // Wheelie: der Fahrer steht auf und lehnt sich zurück, damit der Weg sichtbar bleibt
    _sv.set(0, (sm.bike ? 1.62 : 1.5) + wf * (REDUCED ? 0.7 : 0.85), (sm.bike ? -0.3 : -0.38) - wf * 0.55).applyMatrix4(sm.g.matrixWorld);
    let dip = 0; if (sm.dip > 0) { sm.dipT += dt; const u = sm.dipT / 0.45; if (u >= 1) sm.dip = 0; else dip = sm.dip * Math.sin(u * Math.PI) * (1 - u * 0.5); }   // Landung: kurz in die Knie
    player.x = _sv.x; player.z = _sv.z; player.y = _sv.y - dip + (REDUCED ? 0 : Math.sin(clock.elapsedTime * 31) * 0.006 * Math.min(1, Math.abs(sm.v) / 6));
    camera.position.set(_sv.x, player.y, _sv.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + sm.pitch + wf * (REDUCED ? 0 : 0.08), player.yaw, REDUCED ? 0 : -sm.roll * 0.6);
    if (sm.dbgCam) sm.dbgCam();   // nur für Fotos/Tests (smCam)
    { const rt = race.prompt(), want = rt === undefined ? smExit : rt;   // Rennen: an der Startlinie „Rennen starten“, im Rennen kein Knopf (Verlassen steht im Spielstand), im Ziel „Nochmal“
      if (nearT !== want) { nearN = null; nearT = want; nearLabel = want ? want.label : null; onNearDoor?.(want ? { kind: 'thing', label: want.label, alt: want !== smExit && !race.on ? smExit.label : null } : null); } }
  }
  const vehicleBusy = () => sm.on || ride.on || !!train?.on || !!ski?.busy || !!fly?.on || !!bully?.on;
  // Schneemobil in eine andere Welt und zurück (northpole.js: durch den Bergtunnel). env = { scene, ground, collide } bzw. null = Dorf; abgestellte Mobile wandern mit
  const smAway = () => (sm.env ? sm : smobiles.find((m) => m.env) || null);
  const smParked = () => smobiles.filter((m) => m.env && !m.on).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0] || null;   // das nächste, das am Nordpol abgestellt ist
  function moveSnowmobile(env, x, z, h, v = 0) {
    const m = env ? sm : smAway() || sm; race.stop(true);
    m.env = env || null; (env ? env.scene : scene).add(m.g);
    if (m.on) player.yaw += h - m.h;
    m.x = x; m.z = z; m.h = h; m.v = v; m.steer = 0; m.lift = m.vy = 0; m.air = m.crest = false; m._al = -1; m.pitch = m.roll = 0; trk.lx = x; trk.lz = z;
    if (!m.on) parkSnowmobile(m); else poseSnowmobile(1, m);
  }
  const besideSm = (m) => ({ x: m.x + Math.cos(m.h) * 1.6, z: m.z - Math.sin(m.h) * 1.6, yaw: m.h + Math.PI / 2, pitch: -0.05 });   // links daneben, Blick aufs Mobil
  function snowmobileHome() {   // abgebrochen (Übersicht, Türchen, Neuladen): Mobil zurück an seinen Platz im Dorf, man selbst daneben
    const m = smAway(); if (!m) return; const on = m.on;
    moveSnowmobile(null, m.home.x, m.home.z, m.home.h);
    if (on) exitSnowmobile(true); else { const p = besideSm(m); Object.assign(player, { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch, vx: 0, vz: 0 }); collidePlayer(); }
  }

  function snowmobilesHome() { if (sm.on) return; for (const m of smobiles) if (m.env) { m.env = null; scene.add(m.g); parkSnowmobile(m, m.home.x, m.home.z, m.home.h); } }

  // Freischaltung: alles, was ein Modul beim Anlegen an Dingen bzw. Spieler-Hindernissen einträgt, gehört zu seinem Schlüssel
  const tagNew = (key, tT0, tB0) => { for (let i = tT0; i < things.length; i++) things[i].lock = key; for (let i = tB0; i < playerBlockers.length; i++) playerBlockers[i].lock = key; };
  let tT0 = things.length, tB0 = playerBlockers.length;
  // ---- Eisstockschießen auf der Bahn hinter der Bande (eigenes Modul) ----
  {
    const C = curling, xz = (p) => ({ x: p.x, z: p.z });
    curl = createCurling({
      scene, camera, player, things, audio, puff, say, rinkXZ, blockers: playerBlockers, ice: C.ice,
      geo: { start: xz(C.start), throw: xz(C.throw), stand: xz(C.stand), ax: C.ax, az: C.az, W: C.W, length: C.tE - C.tS, houseDist: C.tH - C.tS },
      onThing: (id, v) => opts.onThing?.(id, v),
      setPrompt: (t) => { nearN = null; nearT = t; nearLabel = t ? t.label : null; onNearDoor?.(t ? { kind: 'thing', label: t.label } : null); },
      canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy(),
      onStart: () => { stopChop(); wtween = null; keys.clear(); },
    });
  }
  tagNew('curling', tT0, tB0); tT0 = things.length; tB0 = playerBlockers.length;

  // ---- Schneeballschlacht gegen die Kinder in der Arena (eigenes Modul) ----
  snow = createSnowfight({
    scene, camera, player, things, audio, puff, say, heightAt, blockers: playerBlockers, geo: snowArena,
    onThing: (id, v) => opts.onThing?.(id, v),
    onLeave: () => { if (sm.on) exitSnowmobile(); },
    setPrompt: (t) => { nearN = null; nearT = t; nearLabel = t ? t.label : null; onNearDoor?.(t ? { kind: 'thing', label: t.label } : null); },
    canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy(),
    onStart: () => { stopChop(); wtween = null; keys.clear(); },
  });
  tagNew('snowfight', tT0, tB0); tT0 = things.length; tB0 = playerBlockers.length;

  // ---- Schneemobil-Rennen auf der Westschleife (eigenes Modul; frei verfügbar, kein Schlüssel) ----
  race = createRace({
    scene, camera, player, sm, plan: raceSite, things, blockers: playerBlockers, audio, puff, say, heightAt, meshH, glowTex, pondSd,
    pose: (dt) => poseSnowmobile(dt),
    // Aufstellung: ein anderes Mobil, das auf der Strecke steht, weicht auf seinen Platz am Dorfrand (steht es nicht im Weg, bleibt es)
    clearTrack: () => { for (const m of smobiles) if (m !== sm && (m.blue || m.extra) && !raceSite.free(m.x, m.z, 0.5)) parkSnowmobile(m, m.home.x, m.home.z, m.home.h); },
    onThing: (id, v) => opts.onThing?.(id, v),
    setPrompt: (t) => { nearN = null; nearT = t; nearLabel = t ? t.label : null; onNearDoor?.(t ? { kind: 'thing', label: t.label } : null); },
    canStart: () => mode === 'walk' && !uiBlocked() && sm.on && !sm.blue && !sm.extra,   // das blaue (getunte) und die Mobile vom Abstellplatz an der Schanze dürfen nicht ins Rennen
  });

  // ---- Backstube: Haus im Dorf, drinnen backen, draußen Plätzchen verschenken (eigenes Modul) ----
  bake = createBakery({
    scene, camera, canvas, player, things, figures, blockers, audio, say, heightAt, geo: bakeSite, glowTex, softTex, touch: touchCapable,
    hearts: (p, n) => spawnHearts(p, n), held: () => grove.hold, compile: (sc) => renderer.compileAsync(sc, camera),
    onThing: (id, v) => opts.onThing?.(id, v),
    setPrompt: (t) => { nearN = null; nearT = t; nearLabel = t ? t.label : null; onNearDoor?.(t ? { kind: 'thing', label: t.label } : null); },
    canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy(),
    onStart: () => { stopChop(); wtween = null; keys.clear(); player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0; },
  });
  tagNew('bakery', tT0, playerBlockers.length); tT0 = things.length;   // das Backhaus selbst bleibt stehen (eigene Kollision)

  // ---- PolarXpress: Bahnhof, Strecke, Zug, Fahrt rund ums Dorf (eigenes Modul) ----
  train = createTrain({
    oldSurface, scene, camera, canvas, player, things, blockers: playerBlockers, figBlockers: blockers, avoid: treeObs.concat(rockSpots), trackFree: (x, z, r) => raceSite.free(x, z, r), setBore: (b) => { _bore = b; }, groundMat: ground.material, rock: rockInst.rock[0], audio, say, heightAt, site: trainSite, glowTex, softTex, touch: touchCapable,
    hearts: (p, n) => spawnHearts(p, n), mode: () => mode, collide: () => collidePlayer(), isOpen: (k) => !shut(k),
    onThing: (id, v) => { np?.trainEvent(id, v); opts.onThing?.(id, v); },
    setPrompt: (t) => { nearN = null; nearT = t; nearLabel = t ? t.label : null; onNearDoor?.(t ? { kind: 'thing', label: t.label } : null); },
    canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy() && !sled.on,
    onStart: () => { stopChop(); wtween = null; keys.clear(); player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0; },
  });
  tagNew('train', tT0, playerBlockers.length);   // Bahnhof, Strecke und Tunnel bleiben; gesperrt fährt nur kein Zug
  // ---- Nordpol: Ziel des PolarXpress ab Heiligabend, eigene Szene; Glöckchen (eigenes Modul) ----
  np = createNorthPole({
    hall: { get on() { return !!npHall?.on; }, enter: () => npHall?.enter() },
    camera, player, train, audio, say, glowTex, softTex, touch: touchCapable, figures, hearts: (p, n) => spawnHearts(p, n), focus: tpFocus, callSleigh: () => { nextSleigh = clock.elapsedTime; }, villageRing: (x, z) => village.ring(x, z) + (herd?.ring(x, z) || 0),
    compile: (sc) => renderer.compileAsync(sc, camera), onThing: (id, v) => opts.onThing?.(id, v),
    village: { scene, ground: (x, z) => heightAt(x, z), cabin: () => cabin?.place?.door || null },   // für den Rundflug übers Dorf
    setPrompt: (t) => { nearN = null; nearT = t; nearLabel = t ? t.label : null; onNearDoor?.(t ? { kind: 'thing', label: t.label, alt: t.alt?.label } : null); },
    canStart: () => mode === 'walk' && !uiBlocked(), onStart: () => { wtween = null; keys.clear(); },
    // Schneemobil (für den Weg durch den Bergtunnel): wer gerade fährt, das dort abgestellte, aufsteigen, hinüber/zurück, nach Hause
    snowmobile: { driving: () => (sm.on && mode === 'walk' ? { x: sm.x, z: sm.z, h: sm.h, v: sm.v, away: !!sm.env } : null), parked: () => { const m = smParked(); return m && { x: m.x, z: m.z }; },
      ride: () => { const m = smParked(); if (m) enterSnowmobile(m); }, move: moveSnowmobile, home: snowmobileHome, homeAll: snowmobilesHome },
  });

  // ---- Tannenbaum-Wäldchen: Werkzeug am Ständer nehmen, Baum fällen (Axt: jeder Druck ein Hieb; Säge: E halten oder mehrmals drücken), mitnehmen ----
  const AXE_HITS = 5, SAW_T = 4.5, SWING_T = 0.55;
  const groveBusy = () => vehicleBusy() || skate.on || fish.on || sled.on || curl.on || snow.on || indoor.on || !!peek || !!carve?.on || !!chimes?.on || !!cans?.on || !!kick?.on;
function takeTool(t) {
    if (mode !== 'walk' || uiBlocked() || groveBusy() || grove.fade || shut('grove')) return;
    const prev = grove.tool, item = grove.item; stopChop(); dropItem();
    grove.tool = prev === t ? null : t; grove.swap = 1;   // neues Werkzeug hebt sich von unten ins Bild
    showHeld(); audio?.whoosh?.(); grove.last = 'tool'; opts.onThing?.('grove-tool', { tool: grove.tool, prev, item: item && DEC[item].name });
  }
  function showHeld() {   // Werkzeug oder Schmuckstück in der Hand, das Gegenstück liegt am Ständer bzw. auf dem Tisch
    grove.rack.axe.visible = grove.tool !== 'axe'; grove.rack.saw.visible = grove.tool !== 'saw';
    for (const n in grove.held) grove.held[n].visible = grove.tool === n || grove.item === n;
    for (const D of DECOR) grove.table.items[D.id].m.visible = grove.item !== D.id && !(D.id === 'pickle' && grove.pickle >= 0);
  }
  function dropItem() { grove.item = null; }   // Schmuck zurück auf den Tisch (ein Wichtel trägt ihn hin)
  // ---- Selbst schmücken: am Tisch ein Teil nehmen (das, auf das man schaut), am Baum anbringen; dasselbe Teil am vollen Baum = wieder abnehmen ----
  function tableSel() {   // Teil auf dem Tisch, das am nächsten an der Blickrichtung liegt
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw); let best = null, bd = -2;
    for (const D of DECOR) { const it = grove.table.items[D.id], dx = it.x - player.x, dz = it.z - player.z, L = Math.hypot(dx, dz) || 1, d = (dx * fx + dz * fz) / L; if (d > bd) { bd = d; best = D.id; } }
    return best;
  }
  function tableAction() {
    if (mode !== 'walk' || uiBlocked() || groveBusy() || grove.fade || shut('grove')) return;
    const id = tableSel(), D = DEC[id], tool = grove.tool; grove.table.sel = id;
    if (id === 'pickle' && grove.pickle >= 0 && grove.item !== 'pickle') {   // Gurke aus ihrem Versteck zurückholen
      const s = grove.slots[grove.pickle]; delete s.d.pickle; grove.dress(s); grove.pickle = -1; grove.tool = null; grove.item = 'pickle'; grove.swap = 1; showHeld(); grove.saveState();
      audio?.whoosh?.(); grove.last = 'pickle-back'; opts.onThing?.('decor-pickle-back', { tool }); return;
    }
    if (grove.item === id) { grove.item = null; showHeld(); audio?.whoosh?.(); grove.last = 'back'; opts.onThing?.('decor-back', { id, name: D.name, em: D.em }); return; }
    const prev = grove.item; stopChop(); grove.tool = null; grove.item = id; grove.swap = 1; showHeld(); audio?.whoosh?.();
    grove.last = 'take'; opts.onThing?.('decor-take', { id, name: D.name, em: D.em, prev: prev && DEC[prev].name, tool });
  }
  const decorDone = (s) => DECOR.every((D) => D.id === 'pickle' || (s.d[D.id] | 0) >= D.max);
  function slotAction(s) {
    if (mode !== 'walk' || uiBlocked() || groveBusy() || grove.fade || !s.tree || shut('grove')) return;
    const id = grove.item; if (!id) { grove.last = 'hint'; opts.onThing?.('decor-hint', { tool: grove.tool }); return; }
    const D = DEC[id], c = s.d[id] | 0, top = new THREE.Vector3(s.x, 0.16 + s.h * 0.55, s.z);
    if (id === 'pickle') {   // die eine Gurke wandert aus der Hand in den Baum
      s.d.pickle = 1; grove.pickle = s.i; grove.item = null; const first = !grove.pickleSeen; grove.pickleSeen = true; showHeld(); grove.dress(s); grove.saveState();
      audio?.ornament?.('pickle'); grove.last = 'pickle'; opts.onThing?.('decor-pickle', { first, slot: s.i }); return;
    }
    if (c < D.max) { s.d[id] = c + 1; puff(top, 3); audio?.ornament?.(id === 'lights' ? 'lights' : 'add'); grove.last = 'add'; }
    else { delete s.d[id]; audio?.ornament?.('remove'); grove.last = 'remove'; }
    grove.dress(s); grove.saveState();
    opts.onThing?.(c < D.max ? 'decor-add' : 'decor-remove', { id, name: D.name, em: D.em, n: c < D.max ? c + 1 : 0, max: D.max, done: c < D.max && decorDone(s), slot: s.i });
  }
  function groveSpotAction(sp) {
    if (mode !== 'walk' || uiBlocked() || groveBusy() || grove.fade || shut('grove')) return;
    if (sp.state === 'down') return grove.slots.some((s) => !s.tree) ? takeTree(sp) : toWood(sp);   // Dorfplatz voll: Brennholz statt mitnehmen
    if (sp.state !== 'tree') return;
    if (sp.g < 0.5) { grove.last = 'small'; opts.onThing?.('grove-small'); return; }
    if (!grove.tool) { grove.last = 'notool'; opts.onThing?.('grove-notool'); return; }
    const c = grove.chop;
    if (!c || c.sp !== sp || c.tool !== grove.tool) return startChop(sp);
    if (c.tool === 'axe') c.q = 1; else c.until = simT + 0.6;   // Axt: nächsten Hieb vormerken; Säge: ein Stück weitersägen
  }
  function startChop(sp) {
    const tp = sp.pos, dx = player.x - tp.x, dz = player.z - tp.z, d = Math.hypot(dx, dz) || 1, axe = grove.tool === 'axe', D = axe ? 1.45 : 1.25;
    const x1 = tp.x + dx / d * D, z1 = tp.z + dz / d * D;   // vor den Stamm stellen, Blick zum Stamm (Säge: in die Hocke, Blick auf die Schnittstelle)
    wtween = { t: 0, dur: 0.6, x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1, z1, yaw1: Math.atan2(dx, dz), pitch1: axe ? -0.5 : -0.55 };
    player.vx = player.vz = 0;
    grove.chop = { sp, tool: grove.tool, sw: -1, q: axe ? 1 : 0, until: axe ? 0 : simT + 0.9, ph: 0, stroke: 0, dust: 0, saw: false, fx: -dx / d, fz: -dz / d };
    grove.last = 'start'; opts.onThing?.('grove-start', { tool: grove.tool, hp: sp.hp });
  }
  function stopChop() { if (grove.chop) { grove.chop = null; } }
  const _gp = new THREE.Vector3();
  function chips(x, y, z, n, dust, dx = 0, dz = 0) {   // Holzspäne (fliegen weit) oder Sägemehl (rieselt)
    for (let i = 0; i < n; i++) {
      const m = grove.chips[grove.chipI++ % grove.chips.length], u = m.userData; m.visible = true; m.position.set(x, y, z); m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      const s = dust ? 0.35 + Math.random() * 0.3 : 0.8 + Math.random() * 0.7; m.scale.set(s, s, s); u.life = dust ? 0.9 : 1.4; u.ground = heightAt(x, z) + 0.02;
      if (dust) u.v.set((Math.random() - 0.5) * 0.6 + dx * 0.3, Math.random() * 0.5, (Math.random() - 0.5) * 0.6 + dz * 0.3);
      else u.v.set((Math.random() - 0.5) * 2.6 + dx * 1.6, 1.4 + Math.random() * 2.4, (Math.random() - 0.5) * 2.6 + dz * 1.6);
      u.spin.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0);
    }
  }
  function treeTop(sp, f = 0.75) { const k = sp.root.scale.y; return _gp.set(sp.pos.x, sp.root.position.y + FIR_H * k * f, sp.pos.z); }
  function chopHit(sp, c) {
    sp.hp = Math.min(1, sp.hp + 1 / AXE_HITS); sp.shake = 1;
    chips(sp.pos.x - c.fx * 0.12, sp.root.position.y + 0.38 * sp.root.scale.y, sp.pos.z - c.fz * 0.12, 7, false, -c.fx, -c.fz);
    puff(treeTop(sp, 0.6 + Math.random() * 0.3), 4); audio?.chop?.();
  }
  function fellTree(sp, c) {
    let fx = c.fx, fz = c.fz, bestC = -1; const L = FIR_H * sp.root.scale.y;
    for (const da of [0, -0.45, 0.45, -0.9, 0.9]) {   // grob vom Spieler weg, aber dorthin, wo am wenigsten Bäumchen im Weg stehen
      const ca = Math.cos(da), sa = Math.sin(da), dx = c.fx * ca - c.fz * sa, dz = c.fx * sa + c.fz * ca; let m = 9;
      for (const o of grove.spots) { if (o === sp || o.state !== 'tree') continue; const ox = o.pos.x - sp.pos.x, oz = o.pos.z - sp.pos.z, t = Math.max(0, Math.min(L, ox * dx + oz * dz)); m = Math.min(m, Math.hypot(ox - dx * t, oz - dz * t)); }
      if (m > bestC + 0.25) { bestC = m; fx = dx; fz = dz; }
    }
    sp.state = 'fall'; sp.fall = { t: 0, fx, fz, hit: false }; sp.fellTool = c.tool; sp.cutAt = simT; grove.chop = null;
    const k = sp.root.scale.y; if (!sp.stump) sp.stump = grove.makeStump();
    sp.stump.position.set(sp.pos.x, sp.root.position.y, sp.pos.z); sp.stump.scale.set(k * sp.w, k, k * sp.w); sp.stump.rotation.y = Math.random() * 6; sp.stump.visible = true; sp.stumpK = k;
    grove.n++; if (c.tool === 'axe') grove.nAxe++; else grove.nSaw++;
    sp.obs.r = 0.24; audio?.creak?.();   // Kollision: nur noch der Stumpf
  }
  function takeTree(sp) {
    if (grove.fade) return;
    grove.fade = { t: 0, sp, done: false }; grove.fadeM.visible = true; stopChop(); audio?.whoosh?.();
  }
  function placeOnPlaza(i, k, tree, h, d = {}) {   // Baum Nr. k auf Platz i stellen: erst nur im Christbaumständer, Schmuck d = { balls: 2, lights: 1, … } (siehe DECOR)
    const s = grove.slots[i]; if (s.tree) s.g.remove(s.tree);
    tree = buildFir(mulberry32(900 + k), false);   // drinnen kein Schnee auf den Zweigen (gleiche Form wie nach dem Neuladen)
    const hold = new THREE.Group(), kk = h / FIR_H, rr = mulberry32(77 + k);
    tree.position.set(0, 0.16, 0); tree.rotation.set(0, rr() * 6, 0); tree.scale.setScalar(kk); tree.userData.dyn = true; hold.add(tree);
    const wood = lambert(0x6a4326); for (const r of [0, Math.PI / 2]) { const b = box(0.85, 0.1, 0.12, wood, 0, 0.05, 0); b.rotation.y = r; hold.add(b); }   // Christbaumständer: Holzkreuz
    hold.add(box(0.14, 0.2, 0.14, wood, 0, 0.12, 0));
    
    mergeStatic(hold);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc860, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(2.6, 2.6, 1); gl.position.y = 1.2 * kk + 0.2; hold.add(gl);   // Schein der Lichterkette
    s.g.add(hold); Object.assign(s, { tree: hold, T: tree.userData.tiers || [], h, k, d: { ...d }, glow: gl, deco: null }); s.blk.r = 0.6; s.thing.r = 1.9;
    grove.dress(s); grove.lit?.(hold);
  }
  function collect(sp) {
    const i = grove.slots.findIndex((s) => !s.tree); if (i < 0) return toWood(sp);
    const tree = sp.tree; sp.pivot.remove(tree); scene.remove(sp.root);
    placeOnPlaza(i, grove.n, tree, sp.h); grove.placed = grove.slots.filter((s) => s.tree).length;
    regrow(sp);
    const op = cabin.outsidePose();   // der Baum steht in der Hütte: der Spieler kommt vor der Haustür wieder zu sich
    player.x = op.x - Math.sin(op.yaw) * 2; player.z = op.z - Math.cos(op.yaw) * 2; player.yaw = op.yaw + Math.PI; player.pitch = 0.02; player.vx = player.vz = 0; wtween = null; collidePlayer();
    const back = grove.tool; if (back) { grove.tool = null; showHeld(); }   // das Werkzeug wandert von selbst zurück an den Ständer (im Dunkel der Überblendung)
    grove.saveState(); grove.last = 'taken'; opts.onThing?.('grove-taken', { n: grove.n, placed: grove.placed, tool: sp.fellTool, back });
  }
  function regrow(sp) { sp.g = 0; sp.side ^= 1; sp.h = 1.5 + ((sp.h * 7.31) % 1) * 1.1; grove.newTree(sp); sp.thing.x = sp.pos.x; sp.thing.z = sp.pos.z; }   // an der anderen Stelle wächst ein Bäumchen nach
  function toWood(sp) {   // Dorfplatz voll (5 Bäume): der gefällte Baum wird Brennholz – Späne, Schneewolke, Scheite auf dem Holzstapel; das Wäldchen verstopft nicht
    const L = FIR_H * sp.root.scale.y, f = sp.fall || { fx: 1, fz: 0 };
    for (const q of [0.25, 0.5, 0.75]) { const x = sp.pos.x + f.fx * L * q, z = sp.pos.z + f.fz * L * q; puff(_gp.set(x, sp.root.position.y + 0.3, z), 6); chips(x, sp.root.position.y + 0.2, z, 5, false); }
    sp.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); scene.remove(sp.root); regrow(sp);
    grove.wood++; grove.setPile(grove.wood); audio?.chop?.(); stopChop();
    grove.saveState(); grove.last = 'wood'; opts.onThing?.('grove-wood', { n: grove.n, wood: grove.wood });
  }
  // Haltungen des Werkzeugs in der Hand (Kamera-Raum): [x, y, z, Kippen nach vorn, Neigen zur Mitte, Drehen (Schneide zeigt in Ruhe schräg nach links vorn, beim Hieb nach vorn)]
  const POSE = { axe: { rest: [0.34, -0.5, -0.62, -0.3, 0.35, -2.2], up: [0.42, -0.4, -0.5, 0.3, 0.15, -2.6], hit: [0.1, -0.4, -0.8, -1.15, 0.5, -3.0] }, saw: { rest: [-0.05, -0.28, -0.52, -0.2, 0.1, 0.6] }, item: { rest: [0.3, -0.36, -0.68, 0, 0, -0.35] } };   // Schmuck: vor sich hergetragen, rechts unten   // Säge: Blatt waagerecht, Zähne zum Stamm (vorn), Blattlänge quer
  const _pose = [0, 0, 0, 0, 0, 0], lerpPose = (a, b, e) => { for (let i = 0; i < 6; i++) _pose[i] = a[i] + (b[i] - a[i]) * e; return _pose; };
  function updateGrove(dt) {
    const c = grove.chop;
    if (c && (c.sp.state !== 'tree' || grove.tool !== c.tool || mode !== 'walk' || groveBusy() || Math.hypot(player.x - c.sp.pos.x, player.z - c.sp.pos.z) > 2.3)) stopChop();
    if (grove.chop) {
      const sp = c.sp;
      if (c.tool === 'axe') {
        if (c.sw < 0 && c.q && !wtween) { c.sw = 0; c.q = 0; audio?.whoosh?.(); }
        if (c.sw >= 0) {
          const k0 = c.sw / SWING_T; c.sw += dt; const k = c.sw / SWING_T;
          if (k0 < 0.5 && k >= 0.5) chopHit(sp, c);
          if (k >= 1) { c.sw = -1; if (sp.hp >= 0.999) fellTree(sp, c); }
        }
      } else {
        c.saw = !wtween && (simT < c.until || grove.hold);
        if (c.saw) {
          sp.hp = Math.min(1, sp.hp + dt / SAW_T); c.ph += dt * 7; sp.shake = Math.max(sp.shake, 0.18);
          const st = Math.floor(c.ph / Math.PI); if (st !== c.stroke) { c.stroke = st; audio?.saw?.(st % 2); }
          c.dust -= dt; if (c.dust < 0) { c.dust = 0.07; chips(sp.pos.x - c.fx * 0.3, sp.root.position.y + 0.15 * sp.root.scale.y, sp.pos.z - c.fz * 0.3, 2, true, -c.fz * (st % 2 ? 1 : -1), c.fx * (st % 2 ? 1 : -1)); }
          if (sp.hp >= 1) fellTree(sp, c);
        }
      }
    }
    for (const sp of grove.spots) {
      if (sp.state === 'tree') {
        if (sp.g < 1 && sp.cutAt) { sp.g = Math.min(1, sp.g + dt / 150); grove.sizeTree(sp); }   // nachwachsen (das Wäldchen wird nie leer)
        if (sp.shake > 0) { sp.shake = Math.max(0, sp.shake - dt * 1.8); const w = Math.sin(simT * 38 + sp.i) * 0.035 * sp.shake; sp.pivot.rotation.set(w, 0, w * 0.7); }   // zittert bei jedem Hieb else if (sp.pivot.rotation.x || sp.pivot.rotation.z) sp.pivot.rotation.set(0, 0, 0);
      } else if (sp.state === 'fall') {   // langsam kippen, dann schneller; Aufprall mit Schneewolke, kleines Nachfedern
        const f = sp.fall; f.t += dt; const T = 2.2, k = Math.min(1, f.t / T), MAX = Math.PI / 2 - 0.08;
        let th = MAX * Math.pow(k, 2.4);
        if (k >= 1) { const b = Math.min(1, (f.t - T) / 0.5); th = MAX - 0.09 * Math.sin(b * Math.PI) * (1 - b);
          if (!f.hit) { f.hit = true; const L = FIR_H * sp.root.scale.y; for (const q of [0.3, 0.55, 0.8]) puff(_gp.set(sp.pos.x + f.fx * L * q, sp.root.position.y + 0.3, sp.pos.z + f.fz * L * q), 10); audio?.thud?.(); }
          if (b >= 1) { sp.state = 'down'; const L = FIR_H * sp.root.scale.y * 0.45; sp.thing.x = sp.pos.x + f.fx * L; sp.thing.z = sp.pos.z + f.fz * L; grove.saveState(); grove.last = 'felled'; opts.onThing?.('grove-felled', { tool: sp.fellTool, n: grove.n, full: grove.slots.every((s) => s.tree) }); } }
        sp.pivot.quaternion.setFromAxisAngle(_gp.set(f.fz, 0, -f.fx), th); sp.pivot.position.y = 0.2 + 0.28 * Math.pow(k, 3);   // kippt vom Spieler weg; liegt am Ende auf den unteren Ästen
      }
    }
    // Werkzeug in der Hand
    const show = !!(grove.tool || grove.item) && mode === 'walk' && !groveBusy() && !uiBlocked();
    grove.hand.visible = show;
    grove.dip += ((grove.chop && grove.chop.tool === 'saw' ? 0.55 : 0) - grove.dip) * Math.min(1, dt * 5);   // zum Sägen in die Hocke
    if (show) {
      grove.swap = Math.max(0, (grove.swap || 0) - dt * 3);
      const ch = grove.chop, P = POSE[grove.tool || 'item']; let p = P.rest;
      if (grove.tool === 'axe' && ch && ch.sw >= 0) { const k = ch.sw / SWING_T; p = k < 0.35 ? lerpPose(P.rest, P.up, 1 - (1 - k / 0.35) ** 2) : k < 0.5 ? lerpPose(P.up, P.hit, ((k - 0.35) / 0.15) ** 2) : k < 0.7 ? P.hit : lerpPose(P.hit, P.rest, (k - 0.7) / 0.3); }
      const m = grove.held[grove.tool || grove.item], sawZ = grove.tool === 'saw' && ch && ch.saw ? Math.sin(ch.ph) * 0.14 : 0, bob = REDUCED ? 0 : Math.sin(player.bob * 2) * 0.012;
      const L = new THREE.Vector3(1, 0, 0).applyEuler(m.rotation);   // Blattlänge in Kamerakoordinaten (Blatt liegt auf X)
      grove.hand.position.set(p[0] + L.x * sawZ, p[1] - grove.swap * grove.swap * 0.5 + bob + Math.abs(sawZ) * 0.04, p[2] + L.z * sawZ);   // Sägezug entlang des Blatts
      m.rotation.set(p[3], p[5], p[4], 'ZXY');
    }
    // Späne / Sägemehl
    for (const m of grove.chips) { if (!m.visible) continue; const u = m.userData; u.life -= dt; if (u.life <= 0) { m.visible = false; continue; }
      if (m.position.y > u.ground) { u.v.y -= 9 * dt; m.position.addScaledVector(u.v, dt); m.rotation.x += u.spin.x * dt; m.rotation.y += u.spin.y * dt; if (m.position.y < u.ground) { m.position.y = u.ground; m.rotation.x = 0; } } }
    // Mitnehmen: abblenden, Baum auf den Dorfplatz bringen, aufblenden
    if (grove.fade) { const f = grove.fade; f.t += dt; grove.fadeM.material.opacity = f.t < 0.4 ? f.t / 0.4 : f.t < 0.65 ? 1 : Math.max(0, 1 - (f.t - 0.65) / 0.45);
      if (f.t >= 0.4 && !f.done) { f.done = true; collect(f.sp); }
      if (f.t >= 1.1) { grove.fade = null; grove.fadeM.visible = false; } }
    // Knopf-Texte
    const tl = grove.tool;
    grove.things.axe.label = tl === 'axe' ? '🪓 Axt zurücklegen' : tl ? '🪓 Axt statt Säge nehmen' : '🪓 Axt nehmen';
    grove.things.saw.label = tl === 'saw' ? '🪚 Handsäge zurücklegen' : tl ? '🪚 Säge statt Axt nehmen' : '🪚 Handsäge nehmen';
    const full = grove.slots.every((s) => s.tree);
    for (const sp of grove.spots) {
      const t = sp.thing, on = grove.chop && grove.chop.sp === sp, pct = Math.round(sp.hp * 100) + ' %';
      t.label = sp.state === 'down' ? (full ? '🪵 Zu Brennholz machen' : '🎄 Baum mitnehmen') : sp.state === 'fall' ? '🌲 Baum fällt …' : sp.g < 0.5 ? '🌱 Noch zu klein' : !tl ? '🌲 Baum fällen'
        : tl === 'axe' ? (on ? '🪓 Zuschlagen (' + Math.round(sp.hp * AXE_HITS) + '/' + AXE_HITS + ')' : sp.hp > 0 ? '🪓 Weiter fällen (' + pct + ')' : '🪓 Baum fällen')
        : (on ? (grove.chop.saw ? '🪚 Sägen … ' : '🪚 Weitersägen … ') + pct : sp.hp > 0 ? '🪚 Weitersägen (' + pct + ')' : '🪚 Baum sägen');
    }
    // Schmucktisch (Teil im Blick) und Bäume auf dem Dorfplatz (je nach Teil in der Hand)
    const it = grove.item, I = it && DEC[it], tt = grove.things.table;
    if (Math.hypot(player.x - tt.x, player.z - tt.z) < tt.r + 0.5) { const id = tableSel(), D = DEC[id]; grove.table.sel = id;
      tt.label = id === 'pickle' && grove.pickle >= 0 && it !== 'pickle' ? '🥒 Gurke aus dem Versteck zurückholen' : it === id ? D.em + ' ' + D.name + ' zurücklegen' : it ? D.em + ' ' + D.name + ' statt ' + I.name + ' nehmen' : D.em + ' ' + D.name + ' nehmen'; }
    for (const s of grove.slots) { if (!s.tree) continue; const c = it ? s.d[it] | 0 : 0;
      s.thing.label = !it ? '🎄 Baum schmücken' : it === 'pickle' ? '🥒 Gurke im Baum verstecken' : c >= I.max ? I.em + ' ' + I.name + ' abnehmen' : I.em + ' ' + I.name + ' ' + I.verb + (I.max > 1 ? ' (' + c + '/' + I.max + ')' : ''); }
  }

  const mug = { carry: false, swap: 0, hand: null, cup: null, offer: null, mounts: null };   // Tasse zum Mitnehmen (Rentierflug, unten)
  // ---- Glühwein und heiße Schokolade am Marktstand (Glühwein links am Kessel, Schokolade rechts) ----
  { const dir = new THREE.Vector3(stall.fx, 0, stall.fz);
    const at = (side, out) => ({ x: stall.x + dir.x * out + dir.z * side, z: stall.z + dir.z * out - dir.x * side });
    // ein Angebot am Tresen, side = seitlich von der Mitte
    const offer = (side, label, action, w = 0.8) => { const t = { ...at(side, 2.7), see: at(side, 0.2), w, r: 2.2, label, action: () => { puff(new THREE.Vector3(stall.x, 2.4, stall.z), 8); action(); } }; things.push(t); return t; };
    offer(-0.85, '🍷 Glühwein trinken', () => { const v = drunk.drink(); if (!v) return; audio?.pour?.(); if (v.blackout) { standStill(); document.exitPointerLock?.(); } opts.onThing?.('gluehwein', v); });
    offer(0.85, '☕ Heiße Schokolade bestellen', () => { audio?.pop?.(); opts.onThing?.('cocoa'); });
    // in der Mitte: eine Tasse zum Mitnehmen (für ein Rentier; zählt nicht als eigener Becher, macht also nicht beschwipst)
    mug.offer = offer(0, '🦌 Tasse für ein Rentier mitnehmen', () => { if (mug.carry) { mug.carry = false; audio?.pop?.(); opts.onThing?.('deer-mug-back'); } else { mug.carry = true; mug.swap = 1; audio?.pour?.(); opts.onThing?.('deer-mug'); } }, 0.6); }

  // ---- Rentierflug (deerfly.js): Tasse in der Hand, einem Rentier geben (Herde, Komet und Tänzer am Schlitten, Rudolf, Blitzen und Donner im Dorf) ----
  function cupMesh() {   // roter Becher mit Henkel, dunkler Punsch, etwas Dampf
    const g = new THREE.Group(), red = lambert(0xb3242c), cream = lambert(0xf3ead8);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.11, 16), red); c.position.y = 0.055; g.add(c);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0505, 0.048, 0.025, 16), cream); band.position.y = 0.07; g.add(band);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 14, Math.PI * 1.3), red); h.position.set(0.052, 0.06, 0); h.rotation.z = -Math.PI * 0.65; g.add(h);
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), lambert(0x5a0f1a)); top.rotation.x = -Math.PI / 2; top.position.y = 0.1; g.add(top);
    const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false })); st.scale.set(0.12, 0.16, 1); st.position.y = 0.17; g.add(st); g.userData.steam = st;
    return g;
  }
  { mug.hand = cupMesh(); mug.hand.position.set(-0.2, -0.21, -0.44); mug.hand.rotation.set(0.15, 0.4, 0.05); mug.hand.visible = false; camera.add(mug.hand); scene.add(camera);
    mug.cup = cupMesh(); mug.cup.scale.setScalar(1.6); mug.cup.visible = false; scene.add(mug.cup); }
  // Obergrenze dessen, was unter einem Punkt steht (Dächer, Bäume, große Häuser, der Dorfbaum); Dach unter einem Punkt (fallende Geschenke)
  let tallSpots = null;
  const tall = () => tallSpots ||= [{ x: 0, z: 0, r: 5, h: 15 }, ...[village?.place.cafe, village?.place.bookshop, cabin?.place, bake?.place].filter(Boolean).map((p) => ({ x: p.x, z: p.z, r: 7, h: 9 })), ...(train?.feature?.station ? [{ x: train.feature.station.x, z: train.feature.station.z, r: 9, h: 9 }] : []), ...(church ? [{ x: church.place.x, z: church.place.z, r: 6, h: church.place.h }] : [])];
  function skyTop(x, z) {
    let y = heightAt(x, z);
    for (let n = 1; n <= 24; n++) { const h = houses[n], u = h.userData, dx = x - h.position.x, dz = z - h.position.z; if (dx * dx + dz * dz < 49) y = Math.max(y, heightAt(h.position.x, h.position.z) + u.h + u.rh + 0.3); }
    for (const c of treeObs) { if (!(c.r > 0)) continue; const dx = x - c.x, dz = z - c.z, rr = c.r + 1.4; if (dx * dx + dz * dz < rr * rr) y = Math.max(y, heightAt(c.x, c.z) + 7.5); }
    for (const b of tall()) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < b.r * b.r) y = Math.max(y, heightAt(b.x, b.z) + b.h); }
    return y;
  }
  function roofAt(x, z) {
    for (let n = 1; n <= 24; n++) { const h = houses[n], u = h.userData, dx = x - h.position.x, dz = z - h.position.z; if (dx * dx + dz * dz > 25) continue; _v.set(dx, 0, dz).applyQuaternion(u.invQ); if (Math.abs(_v.x) < u.w / 2 + 0.3 && Math.abs(_v.z) < u.d / 2 + 0.3) return heightAt(h.position.x, h.position.z) + u.h + u.rh * 0.6; }
    for (const b of tall()) if (b.h < 12 && Math.hypot(x - b.x, z - b.z) < 4) return heightAt(b.x, b.z) + 5;
    return null;
  }
  const safeSpot = (x, z) => { const o = { x: player.x, z: player.z }; player.x = x; player.z = z; collidePlayer(); const q = { x: player.x, z: player.z }; player.x = o.x; player.z = o.z; return q; };   // nächster freier Platz zu Fuß
  fly = createDeerFly({ scene, camera, player, ground: heightAt, top: skyTop, safe: safeSpot, roof: roofAt, glowTex, puff, audio, say, hearts: (p, n) => spawnHearts(p, n), onThing: (id, v) => opts.onThing?.(id, v), keys, joy, touch: touchCapable, reduced: REDUCED });
  // Wer eine Tasse annimmt: { name, thing, g, fig, ok(), take() -> Reittier }. Die Knöpfe der Tiere (streicheln) werden mit Tasse in der Hand umbeschriftet.
  function mounts() {
    if (mug.mounts) return mug.mounts;
    const list = [];
    for (const d of herd?.deer || []) {
      if (d.calf) continue;   // Kälber sind zu klein zum Reiten
      list.push({ name: 'Wildes Rentier', thing: d.thing, g: d.g, fig: d.fig, ok: () => !d.held,
        take: () => { const home = { x: d.g.position.x, z: d.g.position.z, h: d.g.rotation.y }; if (!herd.take(d)) return null;
          return { name: 'Wildes Rentier', g: d.g, h0: home.h, parts: d.parts, neck: (v) => { d.neck = v; }, home: () => home, release: () => { d.g.position.x = home.x; d.g.position.z = home.z; d.g.rotation.y = home.h; herd.give(d); } }; } });
    }
    ride.pet.forEach((p, i) => {
      const d = ride.deer[i];
      list.push({ name: p.name, thing: p.thing, g: d, fig: { name: p.name, g: { position: new THREE.Vector3() }, snowman: false }, ok: () => !ride.active && !shut('sleigh') && d.parent === ride.g,
        take: () => { const P0 = d.position.clone(), s0 = d.scale.x; ride.away = (ride.away || 0) + 1; p.thing.gone = true; p.nod = false; ride.g.updateMatrixWorld(true); scene.attach(d);
          return { name: p.name, g: d, h0: ride.h, parts: d.userData.parts, home: () => { ride.g.updateMatrixWorld(true); const w = ride.g.localToWorld(P0.clone()); return { x: w.x, z: w.z, h: ride.h }; },
            release: () => { ride.g.add(d); d.position.copy(P0); d.rotation.order = 'XYZ'; d.rotation.set(0, 0, 0); d.scale.setScalar(s0); ride.away--; delete p.thing.gone; } }; } });
    });
    for (const f of figures.filter((q) => q.deer)) {   // Rudolf, Blitzen, Donner: bleiben stehen, wenn man mit der Tasse kommt
      const m = { name: f.name, own: true, g: f.g, fig: f, ok: () => !f.held, thing: { x: 0, z: 0, see: { x: 0, z: 0 }, w: 0.8, r: 2.4, label: '☕ Tasse an ' + f.name + ' geben', gone: true, action: () => giveMug(m) },
        take: () => { const home = { x: f.g.position.x, z: f.g.position.z, h: f.g.rotation.y }; f.held = true;
          return { name: f.name, g: f.g, h0: home.h, parts: f.g.userData.parts, home: () => home, release: () => { f.g.position.set(home.x, 0, home.z); f.g.rotation.set(0, home.h, 0); f.held = false; f.state = 'idle'; f.idle = 2 + Math.random() * 3; } }; } };
      things.push(m.thing); list.push(m);
    }
    return (mug.mounts = list);
  }
  function giveMug(m) {
    if (mode !== 'walk' || uiBlocked() || fly.on || !mug.carry || !m.ok() || fly.busy(m.g)) return;
    if (m.fig.g.position && !m.fig.g.isObject3D) m.g.getWorldPosition(m.fig.g.position);   // Sprechblase am Schlitten-Rentier
    if (drunk.info().shown > 0.25) { say(m.fig, '*schnuppert an dir … und schüttelt entschieden den Kopf*'); audio?.grunt?.(0.8); opts.onThing?.('deerfly-drunk'); return; }   // beschwipst wird nicht geflogen
    const a = m.take(); if (!a) return;
    mug.carry = false; mug.hand.visible = false; wtween = null; player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0;
    fly.start(a, mug.cup); say(m.fig, '*schlürft genüsslich*'); opts.onThing?.('deer-drink', { name: a.name });
  }
  function updateMug() {
    const list = mounts(), carry = mug.carry && !fly.on;
    for (const m of list) {
      const want = carry && m.ok() && !fly.busy(m.g);
      if (m.own) {
        m.thing.gone = !want; if (!want) continue;
        const p = m.g.position; m.thing.x = p.x; m.thing.z = p.z; m.thing.see.x = p.x + Math.sin(m.g.rotation.y) * 0.5; m.thing.see.z = p.z + Math.cos(m.g.rotation.y) * 0.5;
        if (Math.hypot(player.x - p.x, player.z - p.z) < 4.5) { m.fig.state = 'idle'; m.fig.idle = Math.max(m.fig.idle, 1.5); m.fig.faceTo = Math.atan2(player.x - p.x, player.z - p.z); }   // bleibt stehen und schaut her
      } else if (want && !m.on) { m.on = true; m.label0 = m.thing.label; m.action0 = m.thing.action; m.thing.label = '☕ Tasse an ' + m.name + ' geben'; m.thing.action = () => giveMug(m); }
      else if (!want && m.on) { m.on = false; m.thing.label = m.label0; m.thing.action = m.action0; }
    }
    if (mug.offer) mug.offer.label = mug.carry ? '☕ Tasse zurückgeben' : '🦌 Tasse für ein Rentier mitnehmen';
    // in der Hand nur draußen zu Fuß (drinnen, im Zug, am Nordpol, auf Fahrzeugen und bei Spielen ist sie verstaut)
    const show = mug.carry && mode === 'walk' && !uiBlocked() && !indoor.inside && !train.on && !np.active && !vehicleBusy() && !curl.on && !carve?.on && !chimes?.on && !cans?.on && !snow.on && !village?.sitting && !peek && !fish.on && !sled.on;
    mug.hand.visible = show;
    if (show) { mug.swap = Math.max(0, (mug.swap || 0) - 0.05); const bob = REDUCED ? 0 : Math.sin(player.bob * 2) * 0.01; mug.hand.position.y = -0.21 - mug.swap * mug.swap * 0.3 + bob; mug.hand.userData.steam.material.opacity = 0.16 + Math.sin(performance.now() / 280) * 0.06; }
  }

  // ---- Sieben goldene Sterne zum Finden ----
  const stars = [], starFound = new Set();
  { let saved = []; try { saved = JSON.parse(localStorage.getItem('stars') || '[]'); } catch { /* egal */ }
    saved = [...new Set([...saved, ...(opts.progress?.stars || [])])]; try { localStorage.setItem('stars', JSON.stringify(saved)); } catch { /* egal */ }   // auf anderem Gerät Gefundenes übernehmen
    const spots = [];
    { const h = houses[13], u = h.userData; spots.push({ x: h.position.x, z: h.position.z, y: u.h + u.rh + 0.55 }); }                                  // auf einem Dachfirst
    { let big = null; for (const t of trees) if (t.userData.kind === 'spruce' && (!big || t.scale.x > big.scale.x) && Math.hypot(t.position.x, t.position.z) < 70) big = t; if (big) spots.push({ x: big.position.x, z: big.position.z, y: big.position.y + 3.5 * big.scale.x + 0.4 }); }   // höchster Baum
    spots.push({ x: snowmanBuild.ig.x + (snowmanBuild.ig.x > 0 ? 3 : -3), z: snowmanBuild.ig.z + 3, y: 0.6 });                                              // hinter dem Iglu
    { const x = pond.x1 + pond.ax * (pond.r + 1.2), z = pond.z1 + pond.az * (pond.r + 1.2); spots.push({ x, z, y: heightAt(x, z) + 0.7 }); }   // am hinteren Teichufer (vorne steht die Schlittschuh-Bank)
    spots.push({ x: stall.x, z: stall.z, y: 3.2 });                                                                                                         // auf dem Marktstand
    { let best = { h: -1, x: 0, z: 0 }; for (let r = 58; r < 86; r += 2) for (let a = 0; a < 6.283; a += 0.12) { const x = Math.cos(a) * r, z = Math.sin(a) * r, hh = naturalHeight(x, z); if (hh > best.h) best = { h: hh, x, z }; } spots.push({ x: best.x, z: best.z, y: heightAt(best.x, best.z) + 0.8 }); }   // höchster Hügel (Gelände ohne Bahndamm: der Stern bleibt, wo er war)
    { const o = owlFig.g.position; spots.push({ x: o.x + 1.6, z: o.z + 1.0, y: 0.7 }); }                                                                  // bei der Eule
    spots.forEach((p, i) => {
      const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); scene.add(g);
      const m = new THREE.Mesh(starGeometry(0.34, 0.15, 0.12), new THREE.MeshBasicMaterial({ color: hot(0xffd24a, 1.5) })); g.add(m);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd060, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(2.4, 2.4, 1); g.add(gl);
      const st = { g, m, gl, i, x: p.x, z: p.z, y: p.y, found: saved.includes(i) }; if (st.found) { g.visible = false; starFound.add(i); } stars.push(st);
    });
  }
  function updateStars(t) {
    for (const st of stars) {
      if (st.found) continue; st.m.rotation.y = t * 1.6; st.g.position.y = st.y + Math.sin(t * 2 + st.i) * 0.1; st.gl.material.opacity = 0.55 + Math.sin(t * 3 + st.i * 2) * 0.25;
      // der Stern über der Schanzentanne zählt nur im Flug, auf Höhe des Mobils
      const got = st.air ? sm.on && sm.air && Math.hypot(sm.x - st.x, sm.z - st.z) < 1.8 && Math.abs(sm.g.position.y + 0.5 - st.y) < 1.3 : Math.hypot(camera.position.x - st.x, camera.position.z - st.z) < 3.2;
      if (got && mode === 'walk') {
        st.found = true; starFound.add(st.i); st.g.visible = false; puff(st.g.position, 14); audio?.pop?.();
        try { localStorage.setItem('stars', JSON.stringify([...starFound])); } catch { /* egal */ }
        opts.onThing?.('star', { i: st.i, found: starFound.size, total: stars.length });
        if (starFound.size === stars.length) { fireworks(0, 0, 7); opts.onThing?.('allstars', special); }
      }
    }
  }

  // ---- Weihnachts-Disco (Konami-Code) ----
  let discoT = 0;
  function disco(sec = 14) { discoT = sec; fireworks(0, 0, 4); }
  function updateDisco(t, dt) {
    if (discoT <= 0) return; discoT -= dt; const hue = (t * 0.6) % 1;
    for (const L of lamps) { const fl = L.userData.flicker; fl.halo.material.color.setHSL((hue + L.position.x * 0.02) % 1, 0.9, 0.6); fl.pool.material.color.setHSL((hue + L.position.z * 0.02) % 1, 0.9, 0.5); }
    orns.forEach((o, i) => o.material.color.setHSL((hue + i * 0.05) % 1, 0.9, 0.55).multiplyScalar(1.0));
    for (const fg of figures) if (!fg.orbit && Math.random() < dt * 0.9) { fg.hop = 1; fg.wave = 1.2; }
    if (discoT <= 0) { for (const L of lamps) { const fl = L.userData.flicker; fl.halo.material.color.set(0xffcf80); fl.pool.material.color.copy(hot(0xffb55a, 0.85)); } }
  }

  // ---- Feuerwerk über dem Dorf ----
  // Effekte, Klang und Ablauf in feuerwerk.js; die Bühne liegt vor dem Blick, beim Start hebt sich der Blick sanft Richtung Himmel
  const fw = createFeuerwerk({ scene, camera, audio, heightAt, glowTex, pxHeight: () => renderer.domElement.height, lite: touchCapable, quiet: () => indoor.inside || !!np?.active,
    face: (x, z, pitch) => { if (mode !== 'walk' || wtween || peek) return; wtween = { t: 0, dur: 1.5, x0: player.x, z0: player.z, x1: player.x, z1: player.z, yaw0: player.yaw, pitch0: player.pitch, yaw1: Math.atan2(-(x - player.x), -(z - player.z)), pitch1: pitch }; } });
  function fireworks(x = 0, z = 0, n = 4) { fw.show(x, z, n); }
  function updateFireworks(t, dt) { fw.update(t, dt); }
  things.push({ x: 0, z: 0, w: 3.5, up: 1.3, r: 5.3, label: '🎆 Feuerwerk zünden', action: () => { fireworks(0, 0, 5); opts.onThing?.('fireworks'); } });

  // Klicken / Tippen
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  const pickables = [...Object.values(houses), ...figures.map((f) => f.g), moon, ...rabbits.map((r) => r.g), owlFig.g];
  function pick3d(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); tp.release();
    const hit = ray.intersectObjects(pickables, true).find((h) => h.object.userData.fig || h.object.userData.doorN || h.object.userData.moon);
    return hit ? (hit.object.userData.doorN || hit.object.userData.fig?.tap ? { ...hit.object.userData, dist: hit.point.distanceTo(camera.position) } : hit.object.userData) : null;
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved > 8 || dt > 600 || carve?.on || chimes?.on || cans?.on) return;
    if (indoor.on) {   // Backstube: Antippen an der Station (Platz zum Ausstechen, Plätzchen wählen); sonst Maus fangen wie draußen
      if (mode === 'walk' && !uiBlocked() && !indoor.tap(e.clientX, e.clientY) && indoor.inside && e.pointerType === 'mouse') grabMouse();
      return;
    }
    if (snow.playing() && mode === 'walk' && !uiBlocked()) {   // Schneeballschlacht: Klick/Antippen wirft dorthin (mit gefangener Maus: geradeaus)
      if (locked()) throwBall(); else { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); tp.release(); const e0 = tp.eye(); throwBall(ray.ray.at(9 + ray.ray.origin.distanceTo(e0), new THREE.Vector3()).sub(e0).normalize()); }   // von hinten gezielt: auf den Punkt gut 9 m vor der Figur (aus den Augen: dieselbe Richtung)
      return;
    }
    if (np.here && mode === 'walk' && !uiBlocked()) {   // Nordpol (eigene Szene): Tiere, Wichtel und Weihnachtsmann antippen
      const r = canvas.getBoundingClientRect(); if (locked()) ndc.set(0, 0); else ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); tp.release();
      if (!np.tap(ray, camera.position) && e.pointerType === 'mouse') grabMouse();
      return;
    }
    const u = locked() ? pick3d(innerWidth / 2, innerHeight / 2) : pick3d(e.clientX, e.clientY);
    if (!u) {
      if (sleigh.visible && ray.intersectObject(sleigh, true).length) { santaHo(); return; }
      if (mode === 'walk' && e.pointerType === 'touch' && !uiBlocked() && !skate.on && !vehicleBusy() && !fish.on && !curl.on && !snow.on) {   // Handy: auf den Boden tippen = dorthin gehen (nicht auf Schlittschuhen)
        const gp = new THREE.Vector3(); if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), gp)) {
          const dx = gp.x - player.x, dz = gp.z - player.z, dist = Math.hypot(dx, dz);
          if (dist > 1.2 && dist < 40) { wtween = { t: 0, dur: Math.max(0.6, dist / 3.8), x0: player.x, z0: player.z, yaw0: player.yaw, pitch0: player.pitch, x1: gp.x, z1: gp.z, yaw1: Math.atan2(-dx, -dz), pitch1: Math.max(-0.1, Math.min(0.1, player.pitch)), collide: true }; player.vx = player.vz = 0; }
        }
        return;
      }
      if (e.pointerType === 'mouse') grabMouse();   // Klick ins Leere: Maus fangen
      return;
    }
    if (u.fig?.tap) { u.fig.tap(u.dist ?? 0); } else if (u.fig) { if (u.fig.owl) audio?.from?.('owl', u.fig.g, () => audio.hoot(0.9)); say(u.fig, randomQuote(u.fig)); onFigureClick?.(u.fig); } else if (u.doorN) { if (mode !== 'walk' || (u.dist < 7 && beforeDoor(u.doorN))) onDoorClick(u.doorN); else if (u.dist < 7) opts.onThing?.('door-side', u.doorN); } else if (u.moon) { moonWink = 1; opts.onThing?.('moon', phaseName); }
  });
  let hoverN = null, lastMove = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || locked() || indoor.on || performance.now() - lastMove < 60) return; lastMove = performance.now();
    const u = pick3d(e.clientX, e.clientY); hoverN = u?.doorN || null; canvas.style.cursor = u ? 'pointer' : 'grab';
  });

  // Nachbearbeitung: Leuchten (Bloom)
  // MSAA ist der teuerste Regler (HalfFloat-Ziel): bei hoher Pixeldichte (>= 1.5) sind Kanten ohnehin fein, dort reichen 2 Samples
  const msaa0 = small || renderer.getPixelRatio() >= 1.5 || innerWidth * innerHeight * renderer.getPixelRatio() ** 2 > 2.4e6 ? 2 : 4;   // auch bei sehr großen Fenstern nur 2 Samples
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: msaa0 }));
  // Die Szene kommt immer in renderTarget2 (siehe draw), nur der braucht Kantenglättung und Tiefe. renderTarget1 nimmt höchstens das fertige Bild samt Umgebungsverdeckung auf: spart bei Full HD 100 MB
  composer.renderTarget1.samples = 0; composer.renderTarget1.depthBuffer = false;
  const setMsaa = (n) => { const rt = composer.renderTarget2; if (rt.samples !== n) { rt.samples = n; rt.dispose(); } };
  const renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 1.05);
  // Umgebungsverdeckung (nur auf „Hoch“): weiche Schatten in Ecken, unter Dächern, an Füßen. Zeichnet die Szene ein zweites Mal, gerechnet in halber Auflösung.
  const gtao = new GTAOPass(scene, camera, 2, 2, { depthTexture: new THREE.DepthTexture(1, 1) }); gtao.enabled = false; gtao.blendIntensity = 0.9;
  gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.5, thickness: 1, scale: 1.2, samples: 12 });
  { const size = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => size(Math.ceil(w / 2), Math.ceil(h / 2)); }
  // Die Tiefe liefert der Hauptdurchlauf selbst (kein zweites Zeichnen der Szene), die Normalen rechnet die Grafikkarte daraus zurück.
  // setAO legt die Tiefe neu an: deshalb erst beim Rechnen einsetzen.
  { const run = gtao.render.bind(gtao); gtao.render = (r, write, read, ...rest) => { gtao.gtaoMaterial.uniforms.tDepth.value = gtao.pdMaterial.uniforms.tDepth.value = read.depthTexture; run(r, write, read, ...rest); }; }
  const setAO = (on) => { gtao.enabled = on; const rt = composer.renderTarget2; if (!!rt.depthTexture !== on) { rt.dispose(); rt.depthTexture = on ? new THREE.DepthTexture(rt.width, rt.height) : null; } };
  composer.addPass(gtao);
  composer.addPass(bloom);
  { // Farbabstimmung: kühle Schatten, warme Lichter, etwas mehr Kontrast und Sättigung
    // davor eine weiche Schulter: was heller als 0,72 ist, läuft gegen Weiß aus, statt hart abzuschneiden (Fenster, Laternen); darunter bleibt jede Farbe gleich
    const out = new OutputPass(), src = out.material.fragmentShader.replace('#ifdef SRGB_TRANSFER', `
      { vec3 c = max(gl_FragColor.rgb, 0.0); float p = max(c.r, max(c.g, c.b));
        if (p > 0.72) { float q = 1.0 - 0.0784 / (p - 0.72 + 0.28); c *= q / p; c = mix(c, vec3(q), 0.45 * (1.0 - 1.0 / (0.3 * (p - 0.72) + 1.0))); }
        gl_FragColor.rgb = c; }
      #ifdef SRGB_TRANSFER`), end = src.lastIndexOf('}');
    out.material.fragmentShader = src.slice(0, end) + `
      { vec3 c = clamp(gl_FragColor.rgb, 0.0, 1.0); float l = dot(c, vec3(0.299, 0.587, 0.114));
        c += mix(vec3(-0.014, 0.0, 0.028), vec3(0.022, 0.004, -0.03), smoothstep(0.12, 0.7, l)) * smoothstep(0.0, 0.1, l);
        c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.09);
        gl_FragColor.rgb = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }   // Rauschen unter einer Farbstufe: keine Streifen im Nachthimmel
    ` + src.slice(end);
    winter?.grade(out.material,composer.renderTarget2);
    composer.addPass(out);
  }

  // Shader der ganzen Szene (auch des noch Unsichtbaren) parallel im Treiber übersetzen lassen, sonst steht das Bild unterwegs, sobald etwas Neues auftaucht (#35).
  // Muss zu den späteren Bildern passen: gleiche Lichter und Schatten (also nach setLevel) und Ausgabe in den Puffer der Nachbearbeitung.
  let warmAt = 0; const prep = createPrep(renderer, scene, camera, composer.renderTarget2);
  function warmShaders() {
    const rt = renderer.getRenderTarget(); renderer.setRenderTarget(composer.renderTarget2); bundleOf(scene).sweep(); singlePass(scene);   // beides bestimmt mit, welche Shader gebraucht werden
    const single = { traverse: (f) => scene.traverse((o) => { if (!o.inBundle) f(o); }), traverseVisible() {} };   // Gebündeltes zeichnet nur sein Bündel: dessen Einzel-Shader braucht niemand
    try { return renderer.compileAsync(single, camera, scene).catch(() => {}); } catch { return Promise.resolve(); /* ältere Treiber: dann eben beim ersten Bild */ } finally { renderer.setRenderTarget(rt); }
  }
  // Vor dem ersten Bild auf die Shader warten (main.js zeigt so lange den Ladebildschirm): gezeichnet wird erst danach, sonst übersetzt der Treiber einen nach dem anderen
  let primed = false, primedAt = 0, prime; const ready = new Promise((r) => { prime = () => { scene.updateMatrixWorld(); Promise.race([warmShaders(), new Promise((ok) => setTimeout(ok, 15000))]).then(() => { primed = true; primedAt = performance.now(); r(); }); }; });

  const PIXEL_BUDGET = 3.2e6;
  function resize() {
    const w = innerWidth, h = innerHeight;
    { const pr = renderer.getPixelRatio(), area = w * h * pr * pr; if (area > PIXEL_BUDGET) renderer.setPixelRatio(Math.max(0.6, pr * Math.sqrt(PIXEL_BUDGET / area))); }   // riesige Fenster (Ultrawide/4K): Pixelmenge deckeln, sonst ist die GPU beim Blick in den (überlappungsreichen) Himmel überlastet
    renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    bloom.setSize(w, h);   // Leuchten rechnet in CSS-Pixeln, nicht in Geräte-Pixeln: wirkt auf jedem Display gleich und spart auf Retina/4K bis zu 3/4 der Bloom-Arbeit
    camera.aspect = w / h; setFov(baseFov);
  }
  let rsz = 0, lastW = 0, lastH = 0;   // Fenster ziehen löst viele resize-Ereignisse aus; jedes baut alle Zielpuffer (Bloom-Stufen, MSAA) neu auf
  const resizeSoon = () => { if (!rsz) rsz = requestAnimationFrame(() => { rsz = 0; if (innerWidth !== lastW || innerHeight !== lastH) { lastW = innerWidth; lastH = innerHeight; resize(); } }); };
  addEventListener('resize', resizeSoon); lastW = innerWidth; lastH = innerHeight; resize();

  function screenPos(n) {
    const p = houses[n].position.clone(); p.y = 1.2; p.project(tp.cam);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, visible: p.z < 1 };
  }

  const sleigh = buildSleigh(); sleigh.visible = false; scene.add(sleigh);
  let nextSleigh = 14;
  const santaFig = { g: sleigh, name: 'Weihnachtsmann', quotes: ['Ho ho ho! Frohe Weihnachten!', 'Ho ho ho! Ich habe etwas für dich dabei!', 'Schnell, fang das Geschenk!'], snowman: false, state: 'idle', hop: 0, wave: 0, idle: 0 };
  const gifts = []; let giftCool = 0;
  const GIFT_MSGS = special.gifts && special.gifts.length ? special.gifts : ['Ein Gutschein für eine Umarmung 🤗 – jederzeit einlösbar.', 'Ein Wunsch ist frei! ✨ Sag ihn mir heute noch.', 'Eine Tafel Schokolade 🍫 wartet im Küchenschrank auf dich.', 'Ein Abend nur für dich: Du bestimmst, was wir machen. 🎬', 'Ein heißer Kakao mit Sahne ☕ – frisch gemacht.'];
  function santaHo() {
    say(santaFig, pick(santaFig.quotes)); audio?.chirp?.(); if (giftCool > 0) return; giftCool = 25;
    const gm = new THREE.Group(); gm.add(box(0.5, 0.42, 0.5, lambert(0xe5484d), 0, 0.21, 0)); gm.add(box(0.52, 0.07, 0.1, lambert(0xffd25a), 0, 0.3, 0)); gm.add(box(0.1, 0.43, 0.52, lambert(0xffd25a), 0, 0.21, 0));
    const gg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd060, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); gg.scale.set(2, 2, 1); gg.position.y = 0.3; gm.add(gg);
    camera.getWorldDirection(_fwd); let tx = player.x + _fwd.x * 4, tz = player.z + _fwd.z * 4;
    for (const hp of houseObstacles) { const ox = tx - hp.x, oz = tz - hp.z, d = Math.hypot(ox, oz); if (d < 3.4 && d > 0.01) { tx = hp.x + (ox / d) * 3.4; tz = hp.z + (oz / d) * 3.4; } }
    gm.position.copy(sleigh.position); scene.add(gm); gifts.push({ g: gm, from: sleigh.position.clone(), to: new THREE.Vector3(tx, heightAt(tx, tz), tz), t: 0, landed: false, thing: null });
  }
  function updateGifts(dt) {
    giftCool = Math.max(0, giftCool - dt);
    for (const g of gifts) {
      if (g.landed) { g.g.rotation.y += dt * 0.6; continue; }
      g.t += dt / 3.2; const k = Math.min(1, g.t); g.g.position.lerpVectors(g.from, g.to, k * k); g.g.rotation.y += dt * 3;
      if (k >= 1) { g.landed = true; puff(g.to.clone().setY(g.to.y + 0.2), 10);
        g.thing = { x: g.to.x, z: g.to.z, w: 0.8, r: 2.6, label: '🎁 Geschenk vom Weihnachtsmann öffnen', action: () => { scene.remove(g.g); things.splice(things.indexOf(g.thing), 1); gifts.splice(gifts.indexOf(g), 1); puff(g.to.clone().setY(g.to.y + 0.6), 16); opts.onThing?.('gift', pick(GIFT_MSGS)); } };
        things.push(g.thing); }
    }
  }

  // Foto speichern (nur die 3D-Szene, ohne Bedienelemente)
  function photo() { return new Promise((res) => { draw(); canvas.toBlob((b) => res(b), 'image/png'); }); }

  // Spielschleife
  let simT = 0;
  const clock = { elapsedTime: 0, _last: null, getDelta() { const n = performance.now(), d = this._last == null ? 0 : (n - this._last) / 1000; this._last = n; this.elapsedTime += d; return d; } };   // eigene Uhr (THREE.Clock ist veraltet)
  const weather = { base: [0.55, 0.85, 1.0, 0.7, 1.25, 0.95, 0.45][(dD || 1) % 7], cur: 1, target: 1, next: 90, storm: false, until: 0 }; weather.target = weather.base; weather.cur = weather.base;
  // Sternschnuppen: alle 20–60 s, manchmal zwei kurz nacheinander; Start im oberen Teil des aktuellen Blickfelds, Flug schräg abwärts
  const _shv = new THREE.Vector3(), _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sw = new THREE.Vector3(), _sc = new THREE.Color(), SH_HEAD = new THREE.Color(1.15, 1.2, 1.35), SH_TAIL = new THREE.Color(1.0, 0.62, 0.38);
  function launchShoot() {
    camera.getWorldDirection(_shv); const pc = Math.asin(Math.max(-1, Math.min(1, _shv.y))), half = camera.fov * Math.PI / 360;
    const az = Math.atan2(_shv.x, _shv.z) + (rng() - 0.5) * half * 2 * Math.min(1.6, camera.aspect) * 0.7;
    const el = Math.max(0.3, Math.min(1.25, pc + half * (0.15 + rng() * 0.7)));
    shoot.from.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    _sa.copy(shoot.from).multiplyScalar(shoot.from.y).sub(_shv.set(0, 1, 0)).normalize();   // „abwärts“ entlang der Himmelskugel
    _sb.crossVectors(shoot.from, _sa).normalize(); const beta = (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.75);
    shoot.dir.copy(_sa).multiplyScalar(Math.cos(beta)).addScaledVector(_sb, Math.sin(beta)).normalize();
    shoot.arc = Math.min(0.26 + rng() * 0.16, (el - 0.08) / Math.max(0.2, Math.cos(beta))); shoot.tail = 0.15 + rng() * 0.08; shoot.dur = 0.8 + rng() * 0.6;
    shoot.t = 0; streak.visible = shootHead.visible = true; shoot.n++;
  }
  const shootAt = (s, out) => out.copy(shoot.from).multiplyScalar(Math.cos(s)).addScaledVector(shoot.dir, Math.sin(s)).multiplyScalar(SH_R);
  function updateShoot(t, dt) {
    shoot.t += dt; const T = shoot.t, D = shoot.dur, AG = 0.45;   // AG: Nachglühen des Schweifs nach dem Verlöschen des Kopfs
    if (T >= D + AG) { shoot.t = -1; streak.visible = shootHead.visible = false; if (!shoot.twin && rng() < 0.25) { shoot.twin = true; shoot.next = t + 1.2 + rng() * 2.5; } else { shoot.twin = false; shoot.next = t + 20 + rng() * 40; } return; }
    const k = Math.min(1, T / D), sh = shoot.arc * (1 - (1 - k) * (1 - k) * 0.35 - 0.65 * (1 - k)) , st = T < D ? Math.max(0, sh - shoot.tail * smooth(0, 0.35, k)) : sh - shoot.tail * (1 - (T - D) / AG);
    const head = T < D ? smooth(0, 0.12, T) * (1 - smooth(0.8, 1, k)) * (0.75 + 0.55 * Math.sin(Math.PI * k)) : 0, glow = T < D ? smooth(0, 0.12, T) : 1 - (T - D) / AG;
    for (let i = 0; i <= SH_SEG; i++) {
      const u = i / SH_SEG, s = sh - (sh - st) * u; shootAt(s, _sa);
      _sb.copy(shoot.from).multiplyScalar(-Math.sin(s)).addScaledVector(shoot.dir, Math.cos(s));   // Flugrichtung
      _sw.subVectors(_sa, camera.position).cross(_sb).normalize().multiplyScalar((0.2 + 1.5 * Math.pow(1 - u, 1.2)) * (0.55 + 0.45 * Math.max(head, glow * 0.6)));
      shPos.set([_sa.x + _sw.x, _sa.y + _sw.y, _sa.z + _sw.z, _sa.x - _sw.x, _sa.y - _sw.y, _sa.z - _sw.z], i * 6);
      const b = Math.pow(1 - u, 1.3) * glow * (T < D ? 2.8 : 1.5); _sc.copy(SH_HEAD).lerp(SH_TAIL, Math.min(1, u * 1.4)).multiplyScalar(b); shCol.set([_sc.r, _sc.g, _sc.b, _sc.r, _sc.g, _sc.b], i * 6);
    }
    shGeo.attributes.position.needsUpdate = shGeo.attributes.color.needsUpdate = true;
    shootAt(sh, shootHead.position); shootHead.scale.setScalar(3 + 5 * head); shootHead.material.opacity = Math.min(1, head);
    if (!shoot.seen && head > 0.5) { _shv.copy(shootHead.position).project(tp.cam); if (Math.abs(_shv.x) < 0.9 && Math.abs(_shv.y) < 0.9 && _shv.z < 1) { shoot.seen = true; opts.onThing?.('shootingstar'); } }   // Hinweis nur, wenn sie wirklich im Bild war (einmal pro Sitzung)
  }

  let gust = 0.5, moonWink = 0, heartLook = 0, heartDone = false;
  // Läuft das Dorf auf einem schwachen Gerät ruckelig, schalten wir nach ein paar Sekunden schrittweise Effekte ab.
  // Leistung: Auflösung passt sich fließend an (zu langsam -> etwas weniger Pixel, wieder schnell -> zurück), erst danach werden Effekte gekürzt
  const dpr0 = renderer.getPixelRatio(), perf = { frames: 0, cpu: 0, was: 0, capped: false, t0: 0, level: -1, bad: 0, good: 0, trial: 0, warm: 0, auto: !navigator.webdriver, cap: dpr0, dpr: dpr0 };
  const applyDpr = () => { renderer.setPixelRatio(perf.dpr); resize(); };
  // ---- Grafikstufen: 0 Notbetrieb, 1 niedrig, 2 mittel (gutes Handy), 3 gut (Rechner), 4 hoch (starker Rechner). 'auto' beginnt nach Gerät, misst die Bildrate und wechselt von selbst ----
  // tiny: was kleiner erscheint (Radius als Anteil der halben Bildhöhe), wird nicht gezeichnet (sicht.js)
  // moon: Mondschatten [halbe Fensterbreite in m, Kartengröße, jedes n-te Bild] · lamps: echte Laternenlichter · point: Schatten von Feuer und Laterne · room: Lampenschatten in Innenräumen · aurora: Güte der Nordlichter
  const LEVELS = [
    { detail: false, msaa: 0, bloom: 0, cap: 1, tiny: 0.008, flakes: 900, near: false, moon: null, lamps: 0, point: false, room: false, ao: false, mist: 0, fir: 0, aurora: 0 },
    { detail: false, msaa: 2, bloom: 0.3, cap: 1.25, tiny: 0.006, flakes: SNOW, near: false, moon: null, lamps: 0, point: false, room: false, ao: false, mist: 0, fir: 20, aurora: 0 },
    { detail: true, msaa: 4, bloom: 0.45, cap: 2, tiny: 0.004, flakes: SNOW, near: true, moon: [14, 1024, 3], lamps: 2, point: false, room: false, ao: false, mist: 1, fir: 40, aurora: 1 },
    { detail: true, msaa: 4, bloom: 0.45, cap: 2, tiny: 0.003, flakes: SNOW, near: true, moon: [30, 2048, 2], lamps: 4, point: false, room: true, ao: false, mist: 3, fir: 65, aurora: 2 },
    { detail: true, msaa: 4, bloom: 0.45, cap: 2, tiny: 0.002, flakes: SNOW, near: true, moon: [30, 2048, 2], lamps: 4, point: true, room: true, ao: true, mist: 3, fir: 110, aurora: 2 },
  ];
  let lv = LEVELS[2];
  // Kontaktschatten (contact.js): weiche Flecken unter allem, was fest steht; sammelt 3,5 s nach dem Start und nach dem Freischalten neu
  // Schneewehen und weicher Schatten am Mauerfuß der übrigen Gebäude
  const footZones = [];
  const footSnow = (list) => {   // je Eintrag: Lage, Linienzüge der Mauern, Schattenfläche, Höhe, Breite
    addDrifts(list.flatMap(([m, walls, shade, high, reach], i) => walls.map((w) => snowDrift(w, m, { seed: 50 + (footZones.length + i) * 1.7, shade, high, reach, ground: meshH }))));
    const shades = list.filter((q) => q[2]).map(([m, , shade]) => footShade(shade, m, meshH)), blob = new THREE.Mesh(mergeGeometries(shades), new THREE.MeshBasicMaterial({ map: shadowTex(), color: 0x050a20, transparent: true, opacity: 0.5, depthWrite: false })); blob.renderOrder = -2; scene.add(blob); for (const g of shades) g.dispose();
    for (const [m, walls] of list) { const pts = walls.flat(), xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]); footZones.push([m.clone().invert(), Math.min(...xs) + 0.2, Math.max(...xs) - 0.2, Math.min(...zs) + 0.2, Math.max(...zs) - 0.2]); }
  };
  const turned = (p, rot = p.rot, k = 1) => new THREE.Matrix4().compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(k, k, k));
  { const u = (x, z, z1 = z) => [[x, z1 - 0.05], [x, -z], [-x, -z], [-x, z1 - 0.05]];
    const P = PLAETZE, inFront = (p) => Math.atan2(-p.x, -p.z), front = (p) => Math.atan2(p.fx - p.x, p.fz - p.z), ig = iglooPeek.igl, oct = (3.2 * Math.cos(Math.PI / 8) + 0.1) / Math.cos(Math.PI / 8), kota = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.sin(a) * oct, Math.cos(a) * oct]; });
    footSnow([
      [turned(P.cafe, front(P.cafe)), [u(2.06, 1.66)], [9.5, 8.7]], [turned(P.buchhandlung, front(P.buchhandlung)), [u(2.06, 1.66)], [9.5, 8.7]],
      [turned(P.krippe), [u(2.12, 2.16, 0.1)], [8.6, 6.6, 0, -1]],
      [turned(P.kirche, P.kirche.rot, 1.15), [[[1.32, 4.25], [1.32, 1.72], [3.12, 1.72], [3.12, -6.52], ...arcWall(2.12, Math.PI / 2, Math.PI * 1.5, -6.52), [-3.12, -6.52], [-3.12, 1.72], [-1.32, 1.72], [-1.32, 4.25]]], [12, 19, 0, -2], 1.15, 1.05],
      [turned(P.weihnachtsladen, inFront(P.weihnachtsladen)), [u(3.32, 2.52)], [12, 10.5], 1.15],
      [turned({ x: bake.house.position.x, z: bake.house.position.z }, bake.house.rotation.y), [u(2.12, 1.76)], [9.5, 8.7]],
      [turned(P.blockhaus), [u(3.78, 3.28, 3.2)], [12, 11], 1.1],
      [turned({ x: ig.position.x, z: ig.position.z }, Math.atan2(-ig.position.x, -ig.position.z)), [arcWall(2.28, 0.5, Math.PI * 2 - 0.5)], [8, 8], 0.9],
      [turned(P.sauna), [u(0.72, 1.5, 1.5)], [5.6, 6.6], 0.85, 0.9],
      [turned(P.kota), [kota], null, 0.95, 0.9],
    ]); }
  const _fz = new THREE.Vector3(), onFoot = (x, z) => footZones.some(([inv, x0, x1, z0, z1]) => { _fz.set(x, 0, z).applyMatrix4(inv); return _fz.x > x0 && _fz.x < x1 && _fz.z > z0 && _fz.z < z1; });
  const contacts = createContacts({ scene, ground: meshH, tex: shadowTex(), skip: onFoot, winter });   // Gebäude mit eigenem Schatten bekommen keinen zweiten Fleck
  let contactAt = performance.now() + 3500, contactPhase = 0, contactRuns = 0, contactJob = null;
  const GFX = ['auto', 'hoch', 'gut', 'mittel', 'niedrig'], FIXED = { niedrig: 1, mittel: 2, gut: 3, hoch: 4 };
  let gfx = 'auto', shadowsOn = false, shSweep = 0, shFresh = -1; try { const v = localStorage.getItem('gfx'); if (GFX.includes(v)) gfx = v; } catch { /* egal */ }
  ground.userData.noCast = true;   // das Gelände wirft keinen Schatten auf sich selbst (Streifen an Hängen)
  function shadowSweep(root = scene) {   // Schattenwurf/-empfang je Mesh festlegen: Durchscheinendes empfängt nur (Wege, Spuren), Leuchtendes und Riesiges wirft nicht
    root.traverse((o) => {
      if (!o.isMesh || o.userData.shDone) return; o.userData.shDone = true;
      const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.blending === THREE.AdditiveBlending || m.isMeshBasicMaterial) return;
      o.receiveShadow = true; if (m.transparent || o.userData.noCast) return;
      if (!o.isInstancedMesh) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) > 40) return; }
      o.castShadow = true;
    });
  }
  function setShadows(moon) {
    const on = !!moon; if (on) for (const l of [moonLight, npMoon()]) if (l) fitMoon(l, moon);
    if (on === shadowsOn) return; shadowsOn = on; contacts.mesh.material.opacity = on ? 0.6 : 1;   // mit echten Schatten nur noch als leichte Erdung
    moonLight.castShadow = on; moonLight.shadow.needsUpdate = true; if (on) { shadowSweep(); shSweep = performance.now(); } }
  const npMoon = () => np.scene.getObjectByName('mond');
  function fitMoon(l, [half, size]) {   // Schattenfenster des Mondes: Breite und Kartengröße der Stufe
    const sh = l.shadow; if (sh.camera.right === half && sh.mapSize.x === size) return;
    Object.assign(sh.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 220 }); sh.camera.updateProjectionMatrix(); sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null;
    sh.bias = -0.001; sh.normalBias = 0.08; sh.radius = 3; sh.autoUpdate = false; sh.needsUpdate = true;
  }
  // Laternenlicht: höchstens vier echte Lichter (je nach Stufe), die zu den nächsten Laternen wandern. Die Stärke läuft zur fünftnächsten hin auf null aus, so springt beim Wechsel nichts.
  const lampLights = [0, 1, 2, 3].map(() => { const l = new THREE.SpotLight(0xffb55a, 0, 10, 1.3, 0.85, 1.1); l.visible = false; scene.add(l, l.target); return l; });
  // Schatten von Feuer (sechs zusätzliche Durchläufe) und Laterne (einer) nur auf „Hoch“: Lagerfeuer und die nächste Laterne
  for (const [l, near] of [[fire.light, 0.5], [lampLights[0], 0.45]]) { const sh = l.shadow; sh.mapSize.set(512, 512); sh.camera.near = near; sh.camera.far = 12; sh.bias = -0.004; sh.normalBias = 0.05; }
  function setPointShadows(on) { for (const l of [fire.light, lampLights[0]]) { l.castShadow = on; l.shadow.needsUpdate = true; } }
  // Schatten nicht in jedem Bild neu zeichnen: Mond jedes zweite, Feuer und Laterne jedes vierte (versetzt, damit kein Bild alles trägt).
  // Rückt das Mondfenster weiter oder wandert das Laternenlicht zur nächsten Laterne, sofort.
  for (const l of [moonLight, fire.light, lampLights[0]]) l.shadow.autoUpdate = false;
  let shFrame = 0, shX = NaN, shZ = NaN; const shLamp = new THREE.Vector3();
  function paceShadows() {
    shFrame++; const m = moonLight.target.position, lp = lampLights[0].position;
    if (lv.moon[2] < 3 && (m.x !== shX || m.z !== shZ) || shFrame % lv.moon[2] === 0) { moonLight.shadow.needsUpdate = true; shX = m.x; shZ = m.z; }
    if (shFrame % 4 === 1) fire.light.shadow.needsUpdate = true;
    if (shFrame % 4 === 3 || !shLamp.equals(lp)) { lampLights[0].shadow.needsUpdate = true; shLamp.copy(lp); }
  }
  let lampAt = null;
  function updateLampLights(t) {
    lampAt ||= lamps.map((L) => { L.updateMatrixWorld(true); return { p: new THREE.Vector3(0.62, 1.74, 0).applyMatrix4(L.matrixWorld), L, d: 0 }; });
    const c = mode === 'orbit' ? controls.target : camera.position;
    for (const a of lampAt) a.d = Math.hypot(a.p.x - c.x, a.p.z - c.z);
    lampAt.sort((a, b) => a.d - b.d);
    const edge = lampAt[lv.lamps]?.d ?? 1e9;
    lampLights.forEach((l, i) => { const a = i < lv.lamps && lampAt[i]; if (!a) { l.intensity = 0; return; } l.position.copy(a.p); l.target.position.set(a.p.x, 0, a.p.z); l.target.updateMatrixWorld(); l.color.copy(a.L.userData.flicker.halo.material.color); l.intensity = 3 * Math.min(1, (edge - a.d) / 6) * (1 + Math.sin(t * 7 + a.L.userData.flicker.ph) * 0.05); });
  }
  // Innenräume: die hellste Deckenlampe wirft Schatten (sechs kleine Durchläufe, nur jedes sechste Bild)
  let roomLamp = null, roomAt = null;
  function updateRoom(now) {
    const I = indoor.interior; if (!I) return;
    if (I !== roomAt) { roomAt = I; shSweep = 0; if (roomLamp) roomLamp.castShadow = false;
      roomLamp = I.children.filter((o) => o.isPointLight && o.position.y > 1.8).sort((a, b) => b.intensity * b.distance - a.intensity * a.distance)[0] || null;
      if (roomLamp) { const sh = roomLamp.shadow; sh.mapSize.set(512, 512); sh.camera.near = 0.45; sh.camera.far = 12; sh.bias = -0.004; sh.normalBias = 0.04; sh.radius = 4; sh.autoUpdate = false; } }
    if (!roomLamp) return; roomLamp.castShadow = lv.room; if (!lv.room) return;
    if (now - shSweep > 4000) { shadowSweep(I); shSweep = now; roomLamp.shadow.needsUpdate = true; }
    if (++shFrame % 6 === 0) roomLamp.shadow.needsUpdate = true;
  }
  const NP_MOON = new THREE.Vector3(-30, 45, 25).normalize().multiplyScalar(100);
  const _shD = new THREE.Vector3(), _shL = MOON_DIR.clone().multiplyScalar(100);
  function updateShadow(now) {
    const pole = np.active && !np.over, moon = pole ? npMoon() : moonLight; if (!moon) return;
    if (pole && !moon.castShadow) { fitMoon(moon, lv.moon); moon.castShadow = true; shSweep = 0; }
    if (!shSweep || (now - shSweep > 4000 && freshAt() > shFresh)) { shadowSweep(pole ? np.scene : scene); shSweep = now; shFresh = frameNo(); }   // später dazugekommene Teile (Modelle, Kota, Sauna ...)
    const c = mode === 'orbit' ? controls.target : camera.position; camera.getWorldDirection(_shD); _shD.y = 0; _shD.normalize().multiplyScalar(mode === 'orbit' ? 0 : lv.moon[0] * 0.4);
    const q = 2 * lv.moon[0] / lv.moon[1], dir = pole ? NP_MOON : _shL, x = Math.round((c.x + _shD.x) / q) * q, z = Math.round((c.z + _shD.z) / q) * q;   // auf das Texelraster einrasten: Schattenkanten wandern nicht
    moon.target.position.set(x, 0, z); moon.position.set(x + dir.x, dir.y, z + dir.z); moon.target.updateMatrixWorld(); moon.updateMatrixWorld();
    if (pole && ++shFrame % lv.moon[2] === 0) moon.shadow.needsUpdate = true;
  }
  const levelOf = (n) => (navigator.webdriver && gfx === 'auto' && !/[?&]shadows\b/.test(location.search) ? { ...LEVELS[n], moon: null, lamps: 0, room: false, aurora: 0 } : LEVELS[n]);   // Testbrowser: ohne Schatten und Laternenlicht
  // Was die Shader der Stufe unterscheidet: Zahl der Lichter und Schatten
  const litAs = (l) => { moonLight.castShadow = !!l.moon; fire.light.castShadow = lampLights[0].castShadow = l.point; lampLights.forEach((s, i) => { s.visible = i < l.lamps; }); };
  function setLevel(n, ready = false) {   // ready: Shader sind schon übersetzt
    prep.cancel(); if (n === perf.level) return; perf.level = n; lv = levelOf(n);
    const lowUrl = /[?&]low\b/.test(location.search);
    setDetail(lv.detail && !lowUrl); setMsaa(Math.min(lv.msaa, msaa0)); bloom.enabled = lv.bloom > 0; bloom.strength = lv.bloom; snowGeo.setDrawRange(0, lv.flakes);
    setShadows(lv.moon); setPointShadows(lv.point); setAO(lv.ao); mist.setLayers(lv.mist); lampLights.forEach((l, i) => { l.visible = i < lv.lamps; }); np.lampCount(Math.min(3, lv.lamps)); aurora.setQuality(lv.aurora); np.auroraQuality(lv.aurora);
    if (!lv.moon) { const m = npMoon(); if (m) m.castShadow = false; }
    perf.cap = Math.min(dpr0, lv.cap); perf.dpr = Math.min(Math.max(perf.dpr, Math.min(1, perf.cap)), perf.cap); applyDpr();
    if (!ready) warmAt = 1;   // im nächsten Bild
    perf.was = 0; perf.capped = false;
    perf.bad = perf.good = 0; perf.warm = performance.now() + 4000; perf.t0 = 0;   // neue Shader übersetzen: erst danach wieder messen
  }
  // Automatik: Startstufe nach Gerät, danach entscheidet die gemessene Bildrate. Das Ergebnis merkt sich der Browser drei Tage lang, samt der Stufe, ab der es ruckelte (am Rechner darf sie nach zehn Minuten genau einmal noch versucht werden: fix = scheiterte im Versuch oder zum zweiten Mal, dann bleibt es dabei. Sonst stockte es alle zehn Minuten aufs Neue).
  const AUTO = { lvl: isTouch ? ((navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 2) : 3, max: isTouch ? 3 : 4, no: 9, noAt: 0, fix: false };
  if (perf.auto) try { const o = JSON.parse(localStorage.getItem('gfxAuto') || 'null'); if (o && Date.now() - o.t < 3 * 864e5) { AUTO.lvl = Math.max(1, Math.min(AUTO.max, o.lvl | 0)); AUTO.no = o.no | 0 || 9; AUTO.fix = !!o.fix; } } catch { /* egal */ }
  if (navigator.webdriver) AUTO.lvl = /[?&]shadows\b/.test(location.search) ? 3 : 2;
  function autoLevel(n) {
    const higher = n > perf.level; if (!higher) { AUTO.fix = perf.trial > performance.now() || perf.level === AUTO.no; AUTO.no = perf.level; AUTO.noAt = performance.now(); }
    prep.shaders((next) => litAs(next ? levelOf(n) : lv), () => { setLevel(n, true); perf.trial = higher ? performance.now() + 16000 : 0; });
    AUTO.lvl = n; try { localStorage.setItem('gfxAuto', JSON.stringify({ lvl: n, no: AUTO.no, fix: AUTO.fix, t: Date.now() })); } catch { /* egal */ }
    console.info('Grafikstufe', n);
  }
  // alle 2,5 s: unter 45 Bildern je Sekunde erst etwas weniger Pixel, dann eine Stufe tiefer; läuft es 20 s lang flüssig, eine Stufe höher versuchen. cpu: Rechenzeit je Bild in ms
  function measured(fps, now, cpu = 99) {
    if (prep.busy()) return;   // Wechsel läuft schon
    const auto = gfx === 'auto', floor = perf.level > 1 ? Math.min(fps < 28 ? 1 : 1.25, perf.cap) : winter && innerWidth*innerHeight<1050000 ? Math.min(1,perf.cap) : 0.8;
    if (auto && perf.trial > now && fps < 48) { autoLevel(perf.level - 1); return; }   // Versuch misslungen: zurück und nicht wieder probieren
    if (fps < 45 && !(perf.capped && fps > 28)) { perf.good = 0; perf.was ||= fps;
      if (perf.dpr > floor + 0.01) { perf.dpr = Math.max(floor, perf.dpr * 0.88); applyDpr(); return; }
      if (++perf.bad < 2) return;
      if (fps > 28 && fps < perf.was * 1.1 && cpu < 12) { perf.capped = true; perf.dpr = perf.cap; applyDpr(); return; }   // weniger Pixel halfen nicht und der Prozessor hat Luft: Das Gerät deckelt selbst (Stromsparmodus)
      if (auto && (perf.level > 1 || (perf.level && fps < 26))) autoLevel(perf.level - 1);
      return; }
    perf.bad = perf.was = 0; if (fps < 56) { perf.good = 0; return; }
    if (perf.dpr < perf.cap - 0.01) { perf.dpr = Math.min(perf.cap, perf.dpr * 1.1); applyDpr(); } else if (auto && ++perf.good >= 8 && perf.level < AUTO.max && (perf.level + 1 < AUTO.no || (!isTouch && !AUTO.fix && now - AUTO.noAt > 6e5))) autoLevel(perf.level + 1);
  }
  function setGraphics(mode) {
    if (!GFX.includes(mode)) return gfx; gfx = mode; try { localStorage.setItem('gfx', mode); } catch { /* egal */ }
    perf.level = -1; perf.trial = 0; setLevel(FIXED[mode] ?? AUTO.lvl); return gfx;
  }
  setGraphics(gfx);
  let lodDist = 45;   // ab dieser Entfernung (m) zeigen die Häuschen ihr Fernmodell
  sprites = createSpriteBatches(scene, camera);
  const _pSph = new THREE.Sphere(), _pFr = new THREE.Frustum(), _pM = new THREE.Matrix4();
  let skip = 0, bulbLast = 0; const modalEl = document.getElementById('modal');
  // ---- Ansicht von hinten (thirdperson.js): sagt, was der Wichtel gerade tut und wo die Kamera stehen soll ----
  // Was der Wichtel gerade tut: Haltung, Platz und Kamera für jede Lage. Reihenfolge wie in updateWalk.
  const tpHide = { hide: true }, tpOwn = { hide: true, ownCam: true };
  const tpMug = (sips = 1) => ({ key: 'mug', on: 'R', make: () => { const g = mug.hand.clone(true); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1); g.traverse((o) => { o.visible = true; }); const q = new THREE.Group(); q.add(g); return q; }, at: (g) => { g.position.set(0, -0.09, 0.05); g.rotation.set(1.35 - sips * 0.5, 0, 0); } });
  const tpTool = (n, at) => ({ key: n, on: 'R', make: () => { const g = new THREE.Group(); g.add(grove.toolMesh(n)); return g; }, at });
  const SLED_Y = 0.19;
  function tpHouse() { for (const m of [church, kota, sauna]) { if (!m) continue; const p = m.place, d = Math.hypot(player.x - p.x, player.z - p.z); if (d < 14) return { m, in: m === church ? m.inside() : m.inside }; } return null; }   // Haus ohne eigene Szene, in dem oder vor dem man steht
  function tpState() {
    if (mode !== 'walk') return tpOwn;
    const cam = tp.eye(), at = { x: cam.x, y: cam.y, z: cam.z }, back = player.yaw + Math.PI;
    if (peek || drunk.out()) return tpHide;
    // --- Räume ---
    if (indoor.inside) {
      const room = indoor.cur(), q = room.tp, base = { space: indoor.interior, outdoor: false, dist: 2.5, room: room.inRoom, ...room.camBox, high: 0.25, down: 0.12 };
      if (q?.hide) return tpHide;
      const seat = q && (q.at ? q : q.seat);
      if (seat?.lying) return { ...base, pose: 'lie', at: seat.at, floor: seat.at.y - 0.24, back: -0.62, yaw: seat.yaw, viewYaw: player.yaw, viewPitch: -0.55, dist: 1.7, high: 0.3, noBlob: true };
      if (seat) return { ...base, pose: 'sit', at: seat.at, yaw: seat.yaw, viewYaw: player.yaw, viewPitch: player.pitch, hands: q.mug ? 'cup' : seat.book ? 'reins' : null, sip: q.sip || 0, props: q.mug ? [tpMug(q.sip)] : seat.book ? [{ key: 'book', on: 'chest', make: GEAR.book, at: (g) => { g.position.set(0, 0.1, 0.36); g.rotation.set(0.6, Math.PI, 0); } }] : null, seat: 0.62, dist: 2.3 };
      return { ...base, pose: 'walk', at, handR: q?.mug ? 'cup' : null, sip: q?.sip || 0, props: q?.mug ? [tpMug(q.sip)] : null };
    }
    // --- Zug: der Wagen fährt, gezählt wird nur die Bewegung im Wagen ---
    if (cabin?.seated) { const q = cabin.tp; if (q.lying) return tpHide; return { pose: 'sit', outdoor: false, at: q.at, yaw: q.yaw, viewYaw: player.yaw, viewPitch: player.pitch, hands: q.mug ? 'cup' : null, props: q.mug ? [tpMug(0)] : null, seat: 0.62, dist: 2.4, room: cabin.inRoom, ...cabin.camBox }; }
    if (train.riding) {
      const q = train.tp; if (!q) return tpHide;
      if (q.mugT) q.mugT.visible = false;
      const base = { space: np.active && !np.over ? np.scene : scene, outdoor: false, local: { x: q.x, z: q.z, yaw: q.yaw }, dist: 2.4, room: train.inRoom, high: 0.2, down: 0.14, at, noBlob: true, hands: q.mug ? 'cup' : null, sip: q.sip, props: q.mug ? [tpMug(q.sip)] : null };
      if (q.bed) return tpHide;   // im Stockbett ist über dem Kopf kein Platz für eine Kamera
      if (q.seat) return { ...base, pose: 'sit', seat: 0.62, yaw: (q.seat.yaw ?? null) === null ? undefined : q.yaw + q.seat.yaw + Math.PI, face: true, dist: 2.1 };
      return { ...base, pose: 'walk', handR: q.mug ? 'cup' : null };
    }
    // --- Fahrzeuge und Spiele im Dorf ---
    if (fly?.on && fly.riding) { const q = fly.tp, f = Math.min(1, q.v / 14); return { pose: 'sit', at, yaw: q.h, own: [q.g], bank: q.roll, pitch: q.pitch, lean: 0.1 + f * 0.16, wide: 0.42, legs: 0.35, knee: 0.15, hands: 'reins', v: q.v, dist: 5.2, high: 0.5, seat: 0.72 }; }
    if (curl.on) { const q = curl.tp; return q.me ? { ...tpOwn, figure: true, pose: 'curl', at: { x: q.x, y: q.y + EYE, z: q.z }, floor: q.y, yaw: q.yaw, k: q.roll ? Math.min(1, 0.5 + q.t * 1.4) : q.power * 0.5, v: 0 } : { ...tpOwn, figure: true, pose: 'walk', at: { x: q.x, y: q.y + EYE, z: q.z }, floor: q.y, yaw: q.yaw, v: 0 }; }
    if (carve?.on) { const q = carve.tp; return { ...tpOwn, figure: true, pose: q.done ? 'dance' : 'hammer', at: { x: q.x, y: q.y + EYE, z: q.z }, floor: q.y, yaw: q.yaw, k: q.k, v: 0, props: [{ key: 'mallet', on: 'R', make: GEAR.mallet, at: (g) => { g.position.set(0, -0.07, 0.02); g.rotation.set(1.4, 0, 0); } }, { key: 'chisel', on: 'L', make: GEAR.chisel, at: (g) => { g.position.set(0, -0.07, 0.03); g.rotation.set(1.5, 0, 0); } }] }; }
    if (chimes?.on || cans?.on) return tpOwn;
    if (kick?.on) { const q = kick.tp; return { pose: 'sit', at, yaw: q.h, pitch: q.tilt, own: [q.g], v: q.v, hands: 'rail', seat: 0.42, legs: -0.1, knee: -0.75, lean: -0.05, viewPitch: Math.min(player.pitch, -0.12), dist: 4.2, high: 0.8 }; }
    if (sled.on) return { pose: 'sit', at, tilt: heightAt, yaw: Math.atan2(sled.dx, sled.dz), v: sled.v, hands: 'reins', seat: 0.62, legs: -0.12, knee: -0.95, lean: -0.12, dist: 4.4, high: 0.7, props: [{ key: 'sled', on: 'root', make: GEAR.sled, at: (g) => { g.position.set(0, SLED_Y, 0.1); } }] };
    if (ride.on) return { pose: 'sit', at, yaw: ride.h, own: [ride.g], v: ride.v, hands: 'reins', dist: 5.8, high: 1.5, seat: 0.55, viewPitch: player.pitch - 0.1 };
    if (sm.on) {   // der Sitz kippt mit dem Mobil: am Hang und beim Wheelie des Snowbikes
      const f = sm.tilt || sm.g; f.updateWorldMatrix(true, false); const q = (sm.bike ? _sv.set(0, 0.36, -0.08) : _sv.set(0, 0.26, -0.38)).applyMatrix4(f.matrixWorld), p = { space: sm.env?.scene || scene, outdoor: !sm.env, pose: 'sit', at: { x: q.x, y: q.y + 1.24, z: q.z }, yaw: sm.h, own: [sm.g], pitch: -sm.pitch - sm.wA, bank: sm.roll, v: sm.v, hands: 'bar', steer: sm.steer, high: 0.65, seat: 0.72 };   // 1,24 = seat + Hüfthöhe: q sind die Füße
      return Object.assign(p, sm.bike ? { lean: 0.42, wide: 0.26, legs: 0.25, knee: 0.1, viewPitch: player.pitch, dist: 4.6 } : { lean: 0.12 + Math.min(0.14, Math.abs(sm.v) * 0.008), wide: 0.3, legs: 0.12, dist: 5 });
    }
    if (bully?.on) { const q = bully.tp; return { pose: 'sit', at, yaw: q.h, own: [q.g], v: q.v, hands: 'bar', dist: 9.5, high: 1.2 }; }
    if (ski?.busy) {
      const q = ski.tp, foot = { x: q.x, y: q.y + EYE, z: q.z };
      if (q.state === 'jump') {   // Skispringen: der Wichtel hat eigene Sprungski an den Füßen, die Ski der Ich-Ansicht sind ausgeblendet
        if (ski.jump.riding) return tpOwn;   // im Schrägaufzug und Turmaufzug schaut man selbst hinaus
        const j = ski.jump.tp, air = j.phase === 'flight' || j.phase === 'flare', gleitet = j.phase === 'outrun' || j.phase === 'crashed';
        return { pose: 'skijump', hideObj: j.mesh, phase: j.phase, at: { x: j.x, y: j.y + EYE, z: j.z }, floor: j.y, yaw: j.turn, quer: j.turn / QUER, viewYaw: Math.PI, viewPitch: Math.max(-0.75, j.look + 0.12), pitch: j.pitch * Math.cos(j.turn), bank: j.roll + j.pitch * Math.sin(j.turn) - j.lean, h: j.h, wob: j.wob, fell: j.fell, v: j.phase === 'result' ? 0 : gleitet ? Math.min(12, j.vh) : 12, noBlob: air || j.phase === 'crash', dist: air ? 5.6 : 4.6, high: 0.55, rays: false };
      }
      if (q.state === 'gondel') return ski.gondel.ansteht ? { pose: 'walk', at, v: 0 } : tpOwn;   // am Steig warten; in der engen Kabine schaut man selbst hinaus
      if (q.state === 'lift') return { gear: q.gear, hideObj: q.mesh, pose: 'sit', at, yaw: q.yaw, v: 2, hands: 'rail', seat: 0.72, back: 0.24, dist: 4.6, high: 0.5, rays: false };
      if (q.state === 'queue' && !q.gear) return { pose: 'walk', at: foot, floor: q.y, slope: true };
      const trick = q.air && (q.flip || q.spin);
      return { gear: q.gear, hideObj: q.mesh, push: q.push, across: q.bal !== null && q.gear === 'board', bank: q.bal !== null ? q.bal * 0.3 : 0, pose: q.gear === 'board' ? 'board' : 'ski', at: foot, floor: q.y + 0.012, tilt: q.air ? null : ski.ground, yaw: q.yaw, v: q.v, steer: q.steer, tuck: q.tuck, brake: q.brake, air: q.air, grab: q.grab, flipA: q.flip, viewYaw: player.yaw, viewPitch: trick ? -0.12 : Math.min(0.1, player.pitch - (q.air ? 0 : 0.12)), dist: 4.6 + Math.min(1.6, q.v * 0.07), high: 0.5, noBlob: q.air };
    }
    if (gasthof?.on) {
      const q = gasthof.tp; if (!q) return tpOwn;
      if (q.art === 'rutscht') return { pose: 'sit', at, yaw: q.yaw, own: [q.reifen], v: q.v, hands: 'rail', seat: 0.6, legs: -0.1, knee: -1.0, lean: -0.15, dist: 4.2, high: 0.7 };
      return { ...gasthof.camBox(), pose: 'sit', outdoor: false, room: gasthof.inRoom, at: q.at, yaw: q.yaw, viewYaw: player.yaw, viewPitch: player.pitch, seat: 0.62, dist: 2.3, high: 0.25, down: 0.12 };
    }
    if (village?.sitting) { const q = village.tp; return { pose: 'sit', hideObj: q.cafe ? q.mug : null, at, yaw: q.yaw + Math.PI, hands: q.cafe ? 'cup' : null, sip: q.cafe ? q.sip : 0, props: q.cafe ? [tpMug(q.sip)] : null, lean: q.cafe ? 0 : 0.12, seat: q.cafe ? 0.68 : 0.72, dist: q.cafe ? 2.6 : 3.1, ...(q.cafe ? { outdoor: false } : {}) }; }
    // --- Nordpol ---
    if (np.here) {
      const q = np.tp, A = q.act, base = { space: np.over ? scene : np.scene, outdoor: !!np.over, at };
      if (A) {
        if (A.kind === 'pack') return tpOwn;
        if (A.kind === 'husky') return { ...base, pose: 'ride', yaw: A.yaw, v: A.v, own: [A.own], floor: at.y - EYE, lean: 0.14, roll: -A.steer * 0.12, push: A.v < 3 && A.v > 0.3 ? (simT * 1.6) % 1 : 0, dist: 5, high: 0.7 };
        if (A.kind === 'flight') return { ...base, pose: 'sit', yaw: A.yaw, own: [q.own], v: 6, hands: 'rail', dist: 8, high: 1.6, seat: 0.75 };
        if (A.kind === 'trixi') return { ...base, pose: 'jump', yaw: A.yaw, floor: at.y - EYE, vy: 2 + Math.sin(simT * 2), noBlob: true, dist: 4.4, high: 0.3, viewPitch: Math.min(player.pitch, -0.05) };
        if (A.kind === 'race') return { ...base, pose: A.phase === 'fly' || A.phase === 'back' ? 'jump' : 'skate', yaw: A.yaw, floor: at.y - EYE, vy: 1, v: A.v, push: A.v > 1, roll: -A.steer * 0.05, noBlob: true, dist: 4.6, high: 0.5 };
        if (A.kind === 'slide') return A.phase === 'lift' ? { ...base, pose: 'walk', v: 0, yaw: A.yaw, floor: at.y - EYE, noBlob: true, rays: false, dist: 4.6, high: 0.5 } : A.phase === 'go' || A.phase === 'hop' || A.phase === 'out' || A.phase === 'fly' ? { ...base, pose: 'jump', yaw: back, floor: at.y - EYE, vy: 0, noBlob: true, dist: 4.4, high: 0.4 } : { ...base, pose: 'sit', yaw: A.yaw, v: A.v, seat: 0.78, legs: -0.1, knee: -1.0, lean: -0.22, hands: 'rail', bank: -A.roll * 0.13, dist: 4, high: 0.7 };
      }
      return { ...base, pose: q.jy > 0 ? 'jump' : q.ice ? 'skate' : 'walk', floor: q.floor, jump: q.jy, vy: q.vy, dist: 3.4 };
    }
    // --- Zu Fuß im Dorf ---
    const lift = podest + (cabin?.lift || 0) + (church?.lift || 0) + (glacier?.lift || 0);
    if (ski?.gondel.inCab(player.x, player.z) >= 0) return tpOwn;   // zu Fuß in der offenen Gondel
    const rest = glacier?.life?.seat; if (rest) return { pose: 'sit', at, yaw: rest.yaw, seat: 0.62, viewPitch: player.pitch, dist: 3.2, high: 0.4 };   // Aussichtsbänke am Gletscherweg
    if (church?.organ?.on) return { pose: 'sit', at, yaw: back, seat: 1.05, hands: 'keys', viewPitch: Math.min(player.pitch, -0.1), dist: 2.6, high: -0.2 };
    if (church?.tower.mode) return tpHide;   // Leiter und Wendeltreppe im Turm: 1,6 m breit, da passt keine Kamera hinter die Figur
    if (player.lay > 0) return { pose: 'lay', at, floor: player.floor, k: 1 - player.lay / 1.6, yaw: player.yaw, back: 0.3, viewPitch: -0.35, dist: 3.6 };
    if (skate.on) {
      const spin = skate.spin > 0 ? (1.1 - skate.spin) / 1.1 : 0;
      return { pose: 'skate', at: { x: player.x, y: cam.y, z: player.z }, floor: 0.08, jump: player.jy, flip: skate.flip > 0 ? Math.min(1, flipAngle() / (Math.PI * 2)) : 0, flipA: flipAngle(), spin, roll: skate.lean, push: skate.gas && !(player.jy > 0), brake: skate.brk, viewYaw: player.yaw - spin * Math.PI * 2, viewPitch: player.pitch, yaw: back, dist: 4.2 };
    }
    if (fish.on) return { pose: 'fish', at, floor: player.floor, yaw: back, pull: fish.phase === 'bite' ? 0.35 + 0.2 * Math.sin(simT * 22) : 0, dist: 3.2 };
    const st = { pose: player.jy > 0 ? 'jump' : 'walk', at: { x: player.x, y: cam.y, z: player.z }, floor: player.floor, jump: player.jy, vy: player.vy, slope: lift < 0.02, props: [] };
    const deck = cabin?.floorAt(player.x, player.z) ?? null; if (deck !== null) { st.floor = deck + cabin.lift; st.slope = false; }   // im eigenen Haus stehen die Füße auf den Dielen, nicht auf dem Gelände darunter
    if (cabin?.lift > 0.4) Object.assign(st, { outdoor: false, dist: 2.1, room: cabin.inRoom, ...cabin.camBox, high: 0.1, down: 0.1 });   // Treppe und Galerie im Häuschen: niedriges Dach, Balken und Geländer
    else if (cabin?.here) Object.assign(st, { outdoor: false, dist: 2.5, room: cabin.inRoom, ...cabin.camBox });   // Stube
    else if (gasthof?.here) Object.assign(st, gasthof.camBox(), { outdoor: false, dist: 2.5, room: gasthof.inRoom });   // Berggasthof, beide Stockwerke
    else { const h = tpHouse(); if (h) { const b = h.m.camBox(); if (h.in) Object.assign(st, b, { outdoor: false, dist: h.m === church ? 2.9 : 2.3, room: h.m.inRoom }); else st.prep = b.box; } else if (cabin?.covers && Math.hypot(player.x - cabin.place.x, player.z - cabin.place.z) < 12) st.prep = cabin.camBox.box; }   // Kirche, Kota, Sauna; davor schon vermessen
    if (nearT?.lock === 'grove' && grove.slots.some((q) => q.thing === nearT)) st.side = 0.75;   // vor dem Baum über die Schulter schauen
    const ch = grove.chop, tool = grove.tool;
    if (ch) {
      const mid = { x: ch.sp.pos.x, z: ch.sp.pos.z }, yaw = Math.atan2(mid.x - player.x, mid.z - player.z);
      if (ch.tool === 'axe') return { ...st, pose: 'chop', yaw, k: ch.sw >= 0 ? Math.min(1, ch.sw / SWING_T) : 0, hit: ch.hit, props: [tpTool('axe', (g) => { g.position.set(0, -0.07, 0.03); g.rotation.set(1.5, 0, 0); })], dist: 3.4 };
      return { ...st, pose: 'saw', yaw, ph: ch.saw ? ch.ph : 0, props: [tpTool('saw', (g) => { g.position.set(0, -0.07, 0.03); g.rotation.set(1.5, 0, 0); })], dist: 3.2 };
    }
    if (tool === 'axe' || tool === 'saw') { st.handR = 'tool'; st.props.push(tpTool(tool, (g) => { g.position.set(0, -0.07, 0.03); g.rotation.set(1.5, 0, 0); })); }
    else if (grove.item) { const n = grove.item; st.handR = 'tool'; st.props.push({ key: 'deco-' + n, on: 'R', make: () => { const g = new THREE.Group(), m = grove.held[n].children[0].clone(true); m.traverse((o) => { o.renderOrder = 0; }); g.add(m); return g; }, at: (g) => { g.position.set(0, -0.1, 0.06); g.rotation.set(1.0, 0, 0); } }); }   // Christbaumschmuck
    else if (mug.hand.visible) { st.handR = 'cup'; st.props.push(tpMug(0)); }
    if (lost?.info().state === 'carry') { st.carry = true; st.handR = null; st.props = [{ key: 'gift', on: 'chest', make: GEAR.gift, at: (g) => { g.position.set(0, 0.12, 0.36); g.rotation.set(0, 0, 0); } }]; }
    else if (lantern?.info().held) { st.handL = true; st.props.push({ key: 'lantern', on: 'L', make: GEAR.lantern, at: (g) => { g.position.set(0, -0.07, 0.02); g.rotation.set(1.4, 0, 0); } }); }
    return st;
  }
  const tp = createThirdPerson({ scene, camera, player, heightAt, trees: () => treeObs, state: tpState, keep: [grove.fadeM], reduced: REDUCED, warm: (g) => { const rt = renderer.getRenderTarget(); renderer.setRenderTarget(plain ? null : composer.readBuffer); try { return renderer.compileAsync(g, camera, indoor.inside ? indoor.interior : np.active && !np.over ? np.scene : scene); } catch { return Promise.resolve(); } finally { renderer.setRenderTarget(rt); } } });   // warm: Shader im Hintergrund übersetzen
  addEventListener('keydown', () => tp.release(), true);   // Tasten und Knöpfe rechnen von den Augen aus (Schwenks starten dort)
  addEventListener('click', (e) => { if (e.target !== canvas) tp.release(); }, true);
  function toggleView(v) { const on = tp.toggle(v); opts.onView?.(on); return on; }

  // Robust: ein Fehler in einem Bild darf die Schleife nicht stilllegen (sonst bleibt nur die Hintergrundfarbe stehen);
  // scheitert die Nachbearbeitung (Bloom/MSAA), wird direkt gezeichnet
  let plain = false, frameErrs = 0;
  // Durchscheinende beidseitige Flächen zeichnet three.js sonst zweimal (Rück-, dann Vorderseite) und sucht dabei jedes Mal das Grafikprogramm neu.
  // Ein Durchgang sieht bei leuchtenden und flachen Flächen gleich aus; die Glaskuppel am Nordpol (eigener Shader, normal gemischt) bleibt bei zweien.
  const swept = new Map();
  function singlePass(sc) {
    const now = performance.now(), e = swept.get(sc); if (e && now - e.t < (freshAt() > e.f ? 3000 : 30000)) return; swept.set(sc, { t: now, f: frameNo() });   // Nachzügler (Modelle, Zielbanner ...)
    sc.traverse((o) => { const m = o.material; if (m && m.transparent && m.side === THREE.DoubleSide && (!m.isShaderMaterial || m.blending === THREE.AdditiveBlending)) m.forceSinglePass = true; });
  }
  const bundles = new Map(), bundleOf = (sc) => { if (sc !== scene && sc !== np.scene) return null; let b = bundles.get(sc); if (!b) bundles.set(sc, (b = createBundles(sc, camera))); return b; };   // Dorf und Nordpol; Innenräume sind klein genug
  const draw = () => !noDraw && drunk.render(() => { tp.held(); church?.detail(camera.position, lv.tiny); const sc = indoor.inside ? indoor.interior : np.active && !np.over ? np.scene : scene; if (sc === scene) aurora.render(renderer); else if (sc === np.scene) np.auroraRender(renderer); singlePass(sc); if (sc !== scene) camera.updateMatrixWorld(); camera.layers[sc === scene ? 'disable' : 'enable'](31); if (plain) { renderer.setRenderTarget(null); renderer.render(sc, camera); } else { renderPass.scene = gtao.scene = sc; bloom.threshold = bake.inside || cafeIn?.inside ? 1.3 : 1.0; const B = bundleOf(sc); startCull(sc, camera, lv.tiny); B?.show(true); composer.readBuffer = composer.renderTarget2; composer.writeBuffer = composer.renderTarget1; try { composer.render(); } finally { B?.show(false); endCull(); } } tp.drawn(); });   // drinnen: nur die Backstube (helles Mehl und Teig unter der Lampe sollen nicht überstrahlen; die Kamera hängt in der Dorfszene und wird drinnen selbst nachgeführt)
  // Nur für Tests (window.__warp = n): je Bild n Zeitschritte rechnen (je window.__warpMs, sonst 50 ms) und nur den letzten zeichnen. Der Test stellt dazu performance.now() auf eine Uhr mit Vorlauf (window.__skew).
  let noDraw = false;
  function frame() {
    if (prime) { prime(); prime = null; warmAt = performance.now() + 3000; }
    else if (primed && warmAt && performance.now() > warmAt) { const first = warmAt === 1; warmAt = first ? performance.now() + 3000 : 0; if (!indoor.inside && !np.active) warmShaders(); }   // nach 3 s noch einmal für nachgeladene Modelle
    for (let i = Math.min(window.__warp | 0, 40) - 1; i > 0; i--) { window.__skew += window.__warpMs || 50; noDraw = true; try { frameBody(); } catch (e) { if (++frameErrs <= 3) console.error('Bildfehler:', e); } }
    noDraw = !primed;
    const begun = performance.now(); try { frameBody(); if (primed) { if (!indoor.inside && !np.active) prep.look(walkOf(scene, camera).heads); prep.step(begun - primedAt < 1200 ? 40 : 3); } } catch (e) { if (++frameErrs <= 3) console.error('Bildfehler:', e); }   // die erste Sekunde verdeckt noch der Ladebildschirm
    perf.cpu += performance.now() - begun;
    requestAnimationFrame(frame);
  }
  let compare, cullSnow;
  function frameBody() {
    // Solange ein Türchen-Fenster offen ist, wird das Dorf dahinter nur sparsam gezeichnet (schont Akku, Minispiele laufen flüssig)
    if (!modalEl.hidden && (skip++ % 10) !== 0) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, now = performance.now();
    simT += dt;   // Spielzeit (dt begrenzt) – für Tests
    if (compare) compare(!indoor.inside && (!np.active || np.over), bloom, lv.bloom);
    tp.begin();   // Ansicht von hinten: Ich-Kamera wiederherstellen, bevor etwas sie liest
    if (indoor.inside) updateRoom(now); else { roomAt = null; if (shadowsOn) updateShadow(now); if (!np.active || np.over) { if (lv.lamps) updateLampLights(now / 1000); if (shadowsOn) paceShadows(); } }
    if (contactJob) { const end = performance.now() + 3; let r; do r = contactJob.next(); while (!r.done && performance.now() < end);   // je Bild höchstens 3 ms
      if (r.done) { contactJob = null; if (contactPhase === 1) contactAt = now + 1500; else { contactPhase = 0; contactAt = contactRuns++ < 1 ? now + 12000 : 0; } }
    } else if (contactAt && now > contactAt) {   // erst merken, 1,5 s später prüfen, wer stillsteht, dann bauen; einmal später nochmal (Nachzügler)
      if (!contactPhase) { driftLights.length = 0; scene.traverse((o) => { if (o.userData.onDrift) driftLights.push(o); }); driftGlow(); contactJob = contacts.collect(); contactPhase = 1; } else { contactJob = contacts.build(); contactPhase = 2; }
    }
    { const ev = drunk.update(uiBlocked() || mode !== 'walk' || !!bake.station() || curl.on || np.over || np.aiming); if (ev) { if (ev === 'hicks') audio?.hicks?.(); opts.onThing?.('glueh-' + ev); } }
    griesgram.update(dt, mode === 'walk' && !indoor.on && !train.on && !np.active && !np.flying && !fly.on && !vehicleBusy() && !sled.on && !skate.on && !curl.on && !carve?.on && !chimes?.on && !cans?.on && !snow.on && !peek, uiBlocked());
    lost.update(dt);   // verlorenes Geschenk: liegt im Schnee oder wird getragen
    lantern.update(t, dt);
    updateMug();   // Tasse in der Hand, Knöpfe der Rentiere (auch drinnen und am Nordpol: dort verstaut)
    if (perf.auto) {   // erst nach 6 s Aufwärmzeit messen; bei offenem Türchen-Fenster nicht messen
      if (!perf.warm) perf.warm = now + 6000;
      if (now > perf.warm && modalEl.hidden) {
        perf.frames++;
        if (now - perf.t0 > 2500) {
          if (perf.t0) {
            const fps = perf.frames / ((now - perf.t0) / 1000);
            measured(fps, now, perf.cpu / perf.frames);
          }
          perf.t0 = now; perf.frames = perf.cpu = 0;
        }
      } else { perf.t0 = 0; perf.frames = 0; }
    }
    if (tween) {
      tween.t += dt; const k = Math.min(1, tween.t / tween.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      controls.target.lerpVectors(tween.fromT, tween.toT, e); camera.position.lerpVectors(tween.fromP, tween.toP, e);
      if (k >= 1) tween = null;
    }
    if (indoor.inside) {   // in Backstube oder Blockhaus ruht das Dorf: nichts bewegt sich, Wetter, Schlitten und Sternschnuppen warten (keine Meldungen von draußen)
      weather.next += dt; weather.until += dt; nextSleigh += dt; shoot.next += dt;
      if (mode === 'orbit') controls.update(); else updateWalk(dt);
      const room = indoor.cur(); room.update(dt, uiBlocked() || mode !== 'walk');
      tp.apply(dt, now);
      audio?.update({ gust: 0, fireDist: room === cabin || room === books || room === cafeIn || room === laden || room === hall || room === npHall ? room.fireDist() : Math.hypot(camera.position.x + 0.9, camera.position.z + 2.2) * 3, sleighDist: null, indoor: true });
      try { draw(); } catch (e) { console.error('Nachbearbeitung fehlgeschlagen, zeichne ohne:', e); plain = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; draw(); }
      return;
    }
    if (np.flying || fly.on) { nextSleigh = Math.max(nextSleigh + dt, t + 12); sleigh.visible = false; }   // Rundflug (Nordpol) oder Rentierflug: man fliegt selbst, kein anderer Schlitten am Himmel
    if (np.active && !np.over) {   // am Nordpol ruht das Dorf (eigene Szene); der Zug fährt dort weiter. Beim Rundflug über dem Dorf läuft es wie sonst.
      updateTags();   // Namensschilder der Dorfbewohner ausblenden
      weather.next += dt; weather.until += dt; nextSleigh += dt; shoot.next += dt;
      train.update(dt, uiBlocked() || mode !== 'walk');
      if (mode === 'orbit') controls.update(); else updateWalk(dt);
      np.update(dt, uiBlocked() || mode !== 'walk'); npHall?.update(dt, uiBlocked() || mode !== 'walk'); updateBubbles(now);
      tp.apply(dt, now); updateForests(np.scene, camera, lv.fir, lv.moon ? lv.moon[0] * 2.5 : 0);
      camera.getWorldDirection(_shv); const nl = Math.hypot(_shv.x, _shv.z) || 1;
      audio?.update({ gust: 0.35, fireDist: 99, sleighDist: np.sleighDist(), listener: { x: camera.position.x, z: camera.position.z, fx: _shv.x / nl, fz: _shv.z / nl } });
      try { draw(); } catch (e) { console.error('Nachbearbeitung fehlgeschlagen, zeichne ohne:', e); plain = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; draw(); }
      return;
    }
    updateRide(dt); updatePet(dt); updateFishing(dt); train.update(dt, uiBlocked() || mode !== 'walk'); np.update(dt, uiBlocked() || mode !== 'walk');   // Zug vor der Kamera bewegen (sonst hinkt der Blick aus dem Wagen ein Bild hinterher)
    if (mode === 'orbit') controls.update(); else updateWalk(dt);
    updateGrove(dt);
    snow.update(dt, uiBlocked() || mode !== 'walk'); bake.update(dt, uiBlocked() || mode !== 'walk'); cabin?.update(dt, uiBlocked() || mode !== 'walk'); laden?.update(dt, uiBlocked() || mode !== 'walk'); sonn?.update(dt); church?.update(dt); books?.update(dt, uiBlocked() || mode !== 'walk'); hall?.update(dt, uiBlocked() || mode !== 'walk'); npHall?.update(dt, uiBlocked() || mode !== 'walk'); cafeIn?.update(dt, uiBlocked() || mode !== 'walk'); for (const w of ways) w.update(performance.now() / 1000); race.update(dt, uiBlocked() || mode !== 'walk'); ski?.update(dt, uiBlocked() || mode !== 'walk'); bully?.update(); apres?.update(dt, uiBlocked() || mode !== 'walk'); gasthof?.update(dt, uiBlocked() || mode !== 'walk'); huettenweg?.update();
    for (const f of figures) updateFigure(f, dt);
    updateBubbles(now); mist.update(t);
    auroraSky.position.set(camera.position.x, 0, camera.position.z); aurora.update(t);
    gust = 0.5 + 0.5 * Math.sin(t * 0.13) * Math.sin(t * 0.37 + 1);
    if (!weather.storm && t > weather.next) { weather.storm = true; weather.target = 2.2; weather.until = t + 40; opts.onThing?.('blizzard', true); }
    else if (weather.storm && t > weather.until) { weather.storm = false; weather.target = weather.base; weather.next = t + 170 + rng() * 140; opts.onThing?.('blizzard', false); }
    weather.cur += (weather.target - weather.cur) * Math.min(1, dt * 0.45);
    gust = Math.min(1.7, gust + Math.max(0, weather.cur - 1) * 0.7);
    { const k = Math.max(0, Math.min(1, (weather.cur - 1) / 1.2)); const wide = np.over ? 2.2 : fly.on ? 1.7 : train.on ? 1.5 : 1, tal = np.over || fly.on || train.on ? 0 : zumSprung?.clear() || 0;   // tal: in der Arena der Schanze (und nur dort) reicht der Blick bis zum Tisch
      scene.fog.near = (42 - k * 30) * wide * (1 + 0.9 * tal); scene.fog.far = (115 - k * 62) * (np.over ? 2.2 : fly.on ? 1.7 : train.on ? 1.4 : 1 + 0.7 * tal); snowGeo.setDrawRange(0, Math.floor(lv.flakes * Math.max(0.15, Math.min(1, weather.cur)))); snowPts.material.size = 0.2 + k * 0.1; }
    twinkle.material.opacity = 0.5 + 0.3 * Math.sin(t * 2.3);
    sky.mat.uniforms.t.value = t; sky.mat.uniforms.pr.value = renderer.getPixelRatio();
    { camera.getWorldDirection(_shv); sky.lineK = Math.max(0, Math.min(1, sky.lineK + (_shv.y > 0.3 ? dt * 0.35 : -dt * 0.8))); sky.lineMat.opacity = 0.02 + 0.05 * smooth(0.35, 1, sky.lineK); }   // Sternbild-Linien: kaum sichtbar, erst bei längerem Blick nach oben deutlicher
    updateBalls(dt); updateFireworks(t, dt); updateAnimals(t, dt); updateTags(); updateCarolers(t, dt); updateGifts(dt); updateStars(t); carve.tick(t, dt); glacier?.tick(t, dt); zumSprung?.tick(dt); chimes?.tick(t, dt); cans?.tick(t, dt); village.update(t, dt); greet?.update(t, dt); fly.tick(dt); herd.update(t, dt); schneeschuh?.update(t, dt); graukatze?.update(t, dt); updateDisco(t, dt); sauna?.tick(t, dt); kota?.tick(t, dt); if (iglooPeek.group && iglooPeek.group.visible) iglooPeek.update(t);
    for (let pi = 0; pi < 3; pi++) { const m = snowmanBuild.parts[pi]; if (!m) break; const g = m.userData.grow; if (g !== undefined) m.scale.setScalar(m.scale.x + (g - m.scale.x) * Math.min(1, dt * 7) + (g && m.scale.x < 0.99 ? 0.001 : 0)); }
    if (moonWink > 0) { moonWink = Math.max(0, moonWink - dt * 0.9); const k = 1 + Math.sin(moonWink * Math.PI) * 0.18; moon.scale.setScalar(34 * k); moonGlow.material.opacity = 0.22 + Math.sin(moonWink * Math.PI) * 0.4; }
    if (!heartDone && mode === 'walk') { camera.getWorldDirection(_fwd); heartLook = _fwd.dot(d0) > 0.95 ? heartLook + dt : Math.max(0, heartLook - dt); if (heartLook > 2.5) { heartDone = true; shoot.next = t; opts.onThing?.('heart', special); } }
    for (const sp of sparkPool) { const d = sp.userData; if (!sp.visible) continue; d.life -= dt * 0.55; if (d.life <= 0) { sp.visible = false; continue; } d.v.y -= 2.2 * dt; sp.position.addScaledVector(d.v, dt); sp.material.opacity = Math.min(0.7, d.life * 1.1); sp.scale.setScalar(d.sc * (0.5 + d.life)); }
    if (strings.mesh && Math.floor(t * 8) !== strings.last) { strings.last = Math.floor(t * 8); const cc = new THREE.Color(); for (let i = 0; i < strings.n; i++) { cc.copy(hot(strings.cols[i], 1.05 + 0.7 * (0.5 + 0.5 * Math.sin(t * 3 + i * 0.9)))); strings.mesh.setColorAt(i, cc); } strings.mesh.instanceColor.needsUpdate = true; }
    advent.candles.forEach((c, i) => { if (c.flame.visible) { const k = 1 + Math.sin(t * 11 + i * 2) * 0.12 + Math.sin(t * 27 + i) * 0.08; c.flame.scale.set(1, k, 1); c.gl.material.opacity = 0.7 * k; } });
    tp.apply(dt, now);   // Wichtel stellen, Kamera nach hinten: nach allen Bewegungen, vor allem, was nach der Kamera fragt
    cullSnow?.(camera.position,scene.fog.far);
    updateForests(scene, camera, lv.fir, lv.moon ? lv.moon[0] * 2.5 : 0, winter?.amount.value>=.5 ? winter.firModel : null);
    camera.getWorldDirection(_shv); const fl = Math.hypot(_shv.x, _shv.z) || 1, mk = village.place.market || stall;
    audio?.murmur?.(mk.x, mk.z);
    audio?.update({ gust, indoor: !!church?.inside() || !!gasthof?.here, fireDist: Math.min(Math.hypot(camera.position.x - fire.x, camera.position.z - fire.z), cabin?.fireDist() ?? 99, gasthof?.fireDist() ?? 99, huettenweg?.fireDist() ?? 99), fireAt: fire, listener: { x: camera.position.x, z: camera.position.z, fx: _shv.x / fl, fz: _shv.z / fl }, sleighDist: fly.bellDist() });   // der Schlitten am Himmel fliegt lautlos
    for (const c of clouds) { const u = c.userData; u.a += u.sp * dt * (0.5 + gust); c.position.set(Math.cos(u.a) * u.R, u.y, Math.sin(u.a) * u.R); }
    if (drunk.out()) shoot.next = Math.max(shoot.next, t + 8);   // hinter der Blackout-Blende keine Sternschnuppe, und ihre Meldung nicht über „Ausgeschlafen“
    if (shoot.t < 0 && t > shoot.next) launchShoot();   // Sternschnuppe
    else if (shoot.t >= 0) updateShoot(t, dt);
    pondFx.acc += dt;
    if (!pondFx.clean && pondFx.acc > 0.1 && pondFx.tctx) {
      pondFx.acc = 0; const { S, tctx } = pondFx;
      _pSph.center.set(skateArea.x, 0, skateArea.z); _pSph.radius = skateArea.L; _pFr.setFromProjectionMatrix(_pM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (!_pFr.intersectsSphere(_pSph)) { pondFx.last.length = 0; skate.trail = null; }   // Schlittschuhbahn nicht im Bild: Eisspuren (3 Leinwände à 512², Textur-Upload) nicht neu malen
      else {
      figures.forEach((fg, i) => { if (!fg.orbit) return; const [u, v] = pondUV(fg.g.position.x, fg.g.position.z), x = u * S, y = v * S, l = pondFx.last[i];
        if (l) { tctx.strokeStyle = 'rgba(255,255,255,.5)'; tctx.lineWidth = 2.2; tctx.lineCap = 'round'; tctx.beginPath(); tctx.moveTo(l[0], l[1]); tctx.lineTo(x, y); tctx.stroke(); } pondFx.last[i] = [x, y]; });
      if (skate.on && !skate.enter && player.jy === 0) {   // eigene Kufenspur
        const [u, v] = pondUV(player.x, player.z), x = u * S, y = v * S, l = skate.trail;
        if (l) { tctx.strokeStyle = 'rgba(255,255,255,.6)'; tctx.lineWidth = 2; tctx.lineCap = 'round'; tctx.beginPath(); tctx.moveTo(l[0], l[1]); tctx.lineTo(x, y); tctx.stroke(); } skate.trail = [x, y];
      } else skate.trail = null;
      tctx.globalCompositeOperation = 'destination-out'; tctx.fillStyle = 'rgba(0,0,0,.012)'; tctx.fillRect(0, 0, S, S); tctx.globalCompositeOperation = 'source-over';
      pondFx.dctx.drawImage(pondFx.base, 0, 0); pondFx.dctx.drawImage(pondFx.trail, 0, 0); pondFx.tex.needsUpdate = true; }
    }

    // Lagerfeuer: flackernde Flammen, Funken, Licht. Nach dem Nachlegen (boost 1 → 0 in gut 3 s) lodert es hoch
    if (fire.toss >= 0) {   // Scheit fliegt im Bogen vom Stapel ins Feuer
      fire.toss += dt / 0.6; const k = Math.min(1, fire.toss), W = fire.wood;
      fire.log.visible = k < 1; fire.log.position.set(W.x + (fire.x - W.x) * k, 0.6 - 0.1 * k + Math.sin(k * Math.PI) * 0.9, W.z + (fire.z - W.z) * k); fire.log.rotation.set(0, -W.a, k * 5);
      if (k >= 1) { fire.toss = -1; fire.boost = 1; audio?.flare?.(); }
    }
    fire.boost = Math.max(0, fire.boost - dt / 3.2);
    const blaze = fire.boost * Math.min(1, (1 - fire.boost) * 8 + 0.3);   // schlägt rasch hoch, sinkt langsam zurück
    fire.flames.forEach((fl, i) => {
      const k = 1 + Math.sin(t * (9 + i * 3) + i) * 0.14 + Math.sin(t * 23 + i * 5) * 0.06;
      const wide = 1 + blaze * 0.4; fl.scale.set((1 + Math.sin(t * 7 + i) * 0.1) * wide, k * (1 + blaze * 0.95), (1 + Math.cos(t * 8 + i) * 0.1) * wide); fl.rotation.y = i * 0.9 + Math.sin(t * 0.8 + i) * 0.5; flameU.value = t;
    });
    for (const s of stallSteam) { const u = s.userData, k = (t * 0.32 + u.ph) % 1; s.position.set(u.x + Math.sin(k * 5 + u.ph * 9) * 0.04, u.y + k * 0.42, u.z); s.scale.setScalar(0.12 + k * 0.26); s.material.opacity = 0.26 * Math.sin(Math.PI * k); }
    fire.light.intensity = 15 + Math.sin(t * 13) * 3 + Math.sin(t * 31) * 2 + blaze * 24;
    fire.glow.material.opacity = 0.3 + blaze * 0.35; fire.glow.scale.setScalar(3.2 + blaze * 1.8);
    { const S = fire.sparks;
      for (let i = 0; i < S.n; i++) {
        S.life[i] += dt * (0.35 + (i % 5) * 0.08) * (1 + blaze * 2.2); if (S.life[i] > 1) S.life[i] = 0;
        const l = S.life[i];
        S.pos[i * 3] = Math.sin(i * 7.1 + l * 3) * 0.35 * (1 + l); S.pos[i * 3 + 1] = 0.8 + l * (3.2 + blaze * 1.8); S.pos[i * 3 + 2] = Math.cos(i * 5.3 + l * 3) * 0.35 * (1 + l);
      }
      S.geo.attributes.position.needsUpdate = true; }

    // Weihnachtsmann-Schlitten: fliegt alle ~60 s einmal tief über das Dorf
    if (t >= nextSleigh) {
      const p = (t - nextSleigh) / 17;
      if (p > 1) { sleigh.visible = false; nextSleigh = t + 55 + rng() * 30; }
      else {
        sleigh.visible = true;
        sleigh.position.set(-120 + p * 240, 20 + Math.sin(p * 9) * 1.2 + Math.sin(p * Math.PI) * 3, -26 + p * 8);
        sleigh.rotation.set(0, Math.atan2(-8 / 240, 1) * 0 - 0.03, Math.sin(p * 9) * 0.04);
        sleigh.userData.deer.forEach((d, i) => d.userData.parts.legs.forEach((l, k) => { l.rotation.x = Math.sin(t * 8 + i + k) * 0.6; }));
      }
    }

    const lodZoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(25 * Math.PI / 180);   // beim Heranzoomen zählt die scheinbare Größe
    const glow = winter?.amount.value || 0;
    const bulbTick = t - bulbLast > 0.08; if (bulbTick) bulbLast = t;   // Lichterketten nur ~12x pro Sekunde neu färben (spart Buffer-Uploads)
    for (let n = 1; n <= 24; n++) {
      const h = houses[n], u = h.userData;
      u.doorAngle += (u.doorTarget - u.doorAngle) * Math.min(1, dt * 4); u.pivot.rotation.y = u.doorAngle;
      { const far = camera.position.distanceTo(h.position) * lodZoom > lodDist + (u.far ? -2 : 2);   // 4 m Spielraum gegen Hin-und-Her
        if (far !== !!u.far) { u.far = far; for (const o of u.lod.near) o.visible = !far; for (const o of u.lod.far) o.visible = far; } }
      // Türschild: pulsierendes Leuchten, wenn das Türchen offen werden darf
      const pulse = 0.5 + Math.sin(t * 3 + n) * 0.5;
      if (u.state !== 'locked') { u.halo.material.opacity = u.state === 'available' ? 0.45 + pulse * 0.45 : 0.18; if (u.haloState !== u.state) { u.haloState = u.state; u.halo.material.color.set(u.state === 'opened' ? 0x6dffb0 : 0xffd25a); } }
      if (glow && u.state !== 'locked') u.halo.material.opacity *= 1 - .78*glow;
      u.plaque.scale.setScalar(u.state === 'available' ? 1 + pulse * 0.06 : 1);
      // Rauch
      if (u.on) for (const s of u.smoke) {
        const ph = (t * 0.18 + s.userData.phase) % 1;
        s.position.set(s.userData.x + ph * 0.5 + Math.sin(t + s.userData.phase * 9) * 0.08, s.userData.y0 + ph * 2.4, s.userData.z);
        const sc = 0.3 + ph * 1.0; s.scale.set(sc, sc, 1); s.material.opacity = u.on ? (1 - ph) * Math.min(1, ph * 6) * 0.4 : 0;
      }
      if (u.gift.visible) { u.gift.position.y = 0.1 + Math.abs(Math.sin(t * 2 + n)) * 0.06; u.gift.rotation.y = Math.sin(t + n) * 0.25; }
      if (u.on && bulbTick) { for (let i = 0; i < u.bulbs.length; i++) { _bc.copy(u.bulbs[i].on).multiplyScalar(0.72 + 0.28 * Math.sin(t * 3 + i * 0.9 + n)); chain.setColorAt(u.bulbs[i].i, _bc); } chain.instanceColor.needsUpdate = true; }
      if (u.catEyes) { const bl = Math.sin(t * 0.9 + n * 3) > 0.985 ? 0.1 : 1; u.catEyes.forEach((e) => { e.scale.y = bl; }); }
      if (u.vane) u.vane.rotation.y = Math.sin(t * 0.5 + n) * 1.2 + t * 0.15;
      if (u.deco) u.deco.rotation.y = Math.sin(t * 0.9 + n) * 0.5;
      if (u.shake > 0) { u.shake -= dt; const k = u.shake > 0 ? Math.max(0, Math.sin(u.shake * 14)) : 0; u.halo.material.color.set(0xff5a4a); u.halo.material.opacity = k * 0.9; if (u.shake <= 0) { u.haloState = null; if (u.state === 'locked') u.halo.material.opacity = 0; } }
    }

    for (let i = 0; i < trees.length; i++) { const tr = trees[i]; tr.rotation.z = Math.sin(t * 0.7 + i * 1.3) * (0.008 + gust * 0.016) * tr.userData.sway; tr.rotation.x = Math.cos(t * 0.55 + i) * 0.008 * tr.userData.sway; }
    perchOwl();   // der Uhu wippt mit seiner Birke
    star.rotation.y = Math.atan2(camera.position.x, camera.position.z) + Math.sin(t * 0.9) * 0.25;   // Stern zeigt immer zur Kamera (nie als Balken von der Seite) starGlow.material.opacity = 0.32 + Math.sin(t * 3) * 0.08;
    if (bulbTick && classic.visible) treeBulbs.forEach((b, i) => b.shine(0.72 + 0.28 * Math.sin(t * 3.2 - i * 0.35)));
    for (const L of lamps) { const fl = L.userData.flicker, k = 1 + Math.sin(t * 7 + fl.ph) * 0.04 + Math.sin(t * 19 + fl.ph * 2) * 0.03; fl.halo.material.opacity = (0.41 - .23*glow) * k; fl.spark.scale.setScalar(0.6 * k); fl.pool.material.opacity = (0.38 + .17*glow) * k; }
    treeLight.intensity = classic.visible ? 40 + Math.sin(t * 5) * 3 : 0;
    glitter.material.opacity = 0.65 + Math.sin(t * 2.2) * 0.25;

    const arr = snowGeo.attributes.position.array, cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < SNOW; i++) {
      let y = arr[i * 3 + 1] - sSpeed[i] * dt * (0.7 + weather.cur * 0.5); arr[i * 3] += Math.sin(t + i) * 0.003 + gust * dt * 1.6;
      if (y < 0 || (y < 7 && cabin?.covers(arr[i * 3], arr[i * 3 + 2])) || gasthof?.covers(arr[i * 3], y, arr[i * 3 + 2])) { y += SY; arr[i * 3] = cx + (rng() - 0.5) * SX; arr[i * 3 + 2] = cz + (rng() - 0.5) * SX; }   // im Blockhaus (unterm Dach) schneit es nicht
      arr[i * 3 + 1] = y;
    }
    snowGeo.attributes.position.needsUpdate = true; snowPts.visible = !church?.inside(); fSnow.visible = snowPts.visible && lv.near;   // in der Kirche schneit es nicht durchs Dach
    { const fa = fGeo.attributes.position.array, gx = camera.position.x, gy = Math.max(0, camera.position.y - 5), gz = camera.position.z;
      for (let i = 0; i < FSN; i++) {
        let y = fa[i * 3 + 1] - fSpd[i] * dt; fa[i * 3] += Math.sin(t * 0.8 + i) * 0.006;
        if (y < gy || (y < 7 && cabin?.covers(fa[i * 3], fa[i * 3 + 2])) || gasthof?.covers(fa[i * 3], y, fa[i * 3 + 2])) { y += FY; fa[i * 3] = gx + (rng() - 0.5) * FX; fa[i * 3 + 2] = gz + (rng() - 0.5) * FX; }
        else if (y > gy + FY) y -= FY;
        fa[i * 3 + 1] = y;
      }
      fGeo.attributes.position.needsUpdate = true; }

    try { draw(); } catch (e) { console.error('Nachbearbeitung fehlgeschlagen, zeichne ohne:', e); plain = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; draw(); }
  }
  requestAnimationFrame(frame);

  function figurePos(i) { const f = figures[i].g.position, p = new THREE.Vector3(f.x, f.y + 0.9, f.z).project(tp.cam); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight }; }
  // Hilfen für Tests/Screenshots: Orte im Dorf ansteuern, Schlitten sofort starten
  // Glüh-Sprites, die unten im Boden stecken, würden dort hart abgeschnitten (sichtbare Kante) -> so weit anheben, dass sie auf dem Boden aufliegen
  { const v = new THREE.Vector3(); scene.updateMatrixWorld(true); scene.traverse((o) => { if (!o.isSprite || !o.visible || o.material.blending !== THREE.AdditiveBlending) return; o.getWorldPosition(v); const gh = heightAt(v.x, v.z), clip = gh + 0.02 - (v.y - o.scale.y / 2); if (clip > 0.03 && clip < 2) o.position.y += clip; }); }
  // Eisstockbahn für Spiele: Abwurflinie start, Daube/Zielkreise house (Radien rings), Bahnachse (ax, az), halbe Breite W, Länge length (Abwurflinie bis Bahnende), Abwurfstelle throw (auf dem Eis),
  // Stand am Ufer stand (zu Fuß erreichbar), eigenes Eis rink (Stadion wie pond, Bande ringsum, Durchgang vorne mit halber Breite gap); Grenzen über rinkSd(x, z) < 0,
  // Bahnkoordinaten über rinkLane(x, z) / rinkXZ(s, q) (Exporte oben). pond = der ganze Teich (= Schlittschuhbahn, skateArea ist dasselbe Objekt)
  const cu = curling, xz = (p) => ({ x: p.x, z: p.z });
  const features = { firewood: fire.wood, advent: advent.at, train: train.feature, snowfight: snow.place, race: { start: { x: raceSite.line.x, z: raceSite.line.z }, h: raceSite.line.h, L: raceSite.L, jump: { x: raceSite.jump.ox, z: raceSite.jump.oz }, pts: raceSite.pts.filter((_, i) => i % 3 === 0).map((q) => [+q[0].toFixed(1), +q[1].toFixed(1)]), gates: raceSite.gates.map((g) => ({ n: g.n, x: g.cx, z: g.cz })) }, bakery: bake.place, pond, skateArea, curling: { start: xz(cu.start), house: xz(cu.house), daube: xz(cu.house), end: xz(cu.end), throw: xz(cu.throw), stand: xz(cu.stand), ax: cu.ax, az: cu.az, width: 2 * cu.W, halfWidth: cu.W, length: cu.tE - cu.tS, houseDist: cu.tH - cu.tS, rings: [...cu.rings], board: cu.board, gap: cu.gap }, rink: { ...rinkS }, fire: { x: fire.x, z: fire.z }, stall, lamps: lampSpots, grove: { x: grove.x, z: grove.z, a: grove.a }, things: things.map((t) => ({ x: t.x, z: t.z, label: t.label })) };
  function lookAtPoint(x, z, dist = 9, height = 5) {
    const inward = new THREE.Vector3(-x, 0, -z).normalize();   // Blick von der Dorfmitte aus auf den Ort
    controls.target.set(x, 1, z); camera.position.set(x + inward.x * dist, height, z + inward.z * dist); controls.autoRotate = false; tween = null; controls.update();
  }
  // ---- Freischaltung der Winteraktivitäten (unlocks.js): Dinge ein-/ausblenden, laufende Aktivitäten sauber beenden, schlichte Hinweisschilder ----
  // Einziger Einstieg ist setDay(iso, { upTo, days }) (main.js refresh(): Admin-Datum, Mitternachtsprüfung). Alles schaltet sofort und in beide Richtungen;
  // gespeicherter Fortschritt (localStorage) bleibt. Verdientes bleibt sichtbar: Bäume auf dem Dorfplatz, Holzstapel, Glöckchen. Kein Aufruf von rng(): nichts verrutscht.
  const lockSigns = [];
  function addLockSign(key, { parent = scene, x, z, y = 0, rotY = 0, post = true, thingAt = null, r = 2.3 }) {
    const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = rotY; holder.visible = false; parent.add(holder);
    holder.updateMatrixWorld(true); const w = thingAt || holder.getWorldPosition(new THREE.Vector3());
    const at = holder.getWorldPosition(new THREE.Vector3());
    const sg = { key, holder, mesh: null, day: -1, thing: { x: w.x, z: w.z, see: { x: at.x, z: at.z }, w: 1.0, r, onlyLocked: key, label: '🔒', action: () => opts.onThing?.('locked-sign', { key, day: LK.days[key] }) }, blk: post ? { x: w.x, z: w.z, r: 0.3, onlyLocked: key } : null };
    things.push(sg.thing); if (sg.blk) { playerBlockers.push(sg.blk); colliders?.push(sg.blk); }
    lockSigns.push(sg); return sg;
  }
  { const b = skateBench.g; b.updateMatrixWorld(true); const p = b.localToWorld(new THREE.Vector3(-1.35, 0, -0.15));
    addLockSign('skate', { parent: b, x: -1.35, z: -0.15, rotY: Math.PI, thingAt: p }); }                                  // neben der Bank am Teich (die Bank bleibt)
  { const rp = curl.rackPose; addLockSign('curling', { x: rp.x, z: rp.z, rotY: Math.atan2(rp.out.x, rp.out.z) }); }          // wo sonst das Gestell steht
  { const sp = snow.signPose; addLockSign('snowfight', { x: sp.x, z: sp.z, rotY: sp.rotY }); }                                  // am Eingang der Arena
  { const d = bake.place.door; addLockSign('bakery', { parent: bake.house, x: 1.15, y: 1.8, z: 1.86, post: false, thingAt: new THREE.Vector3(d.x, 0, d.z), r: 1.9 }); }   // an der Tür
  { const p = grove.signP; addLockSign('grove', { x: p.x, z: p.z, rotY: Math.atan2(-p.x, -p.z) }); }                          // statt der Werbetafel des Wäldchens
  { const p = ride.g.position, L = Math.hypot(p.x, p.z) || 1, ox = p.x / L, oz = p.z / L; addLockSign('sleigh', { x: p.x - ox * 0.5, z: p.z - oz * 0.5, rotY: Math.atan2(-ox, -oz) }); }   // an der Haltestelle, wo sonst der Schlitten steht, zum Dorf hin
  function paintLockSigns() {
    for (const sg of lockSigns) {
      const on = shut(sg.key), day = LK.days[sg.key];
      if (on && sg.day !== day) {   // Tag geändert (Konfiguration): Brett neu beschriften
        if (sg.mesh) { sg.holder.remove(sg.mesh); sg.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } } }); }
        sg.mesh = makeSign(THREE, day, { post: !!sg.blk }); sg.holder.add(sg.mesh); sg.day = day;
      }
      sg.holder.visible = on; sg.thing.label = '🔒 Ab dem ' + shortDate(day);
    }
  }
  const ended = [];   // Aktivitäten, die durch das Zurückstellen gerade beendet wurden (für den Hinweis)
  const APPLY = {
    skate: (open) => { skateBench.kit.visible = open; fish.g.visible = open; if (!open) { if (skate.on) { stopSkate(true); ended.push('skate'); } if (fish.on) { stopFishing(); ended.push('skate'); } } },
    bakery: (open) => { if (!open && bake.on) ended.push('bakery'); bake.setLocked(!open); },
    curling: (open) => { if (!open && curl.on) ended.push('curling'); curl.setLocked(!open); curling.ice.map = open ? curling.texLane : curling.texPlain; },   // gesperrt: blankes Eis ohne Bahnlinien und Zielkreise
    snowfight: (open) => { if (!open && snow.on) ended.push('snowfight'); snow.setLocked(!open); },
    grove: (open) => {
      for (const g of [grove.signG, grove.blockG, grove.rackG, grove.table.g]) g.visible = open;
      if (!open && (grove.tool || grove.item || grove.chop)) { stopChop(); grove.tool = null; grove.item = null; grove.swap = 0; showHeld(); ended.push('grove'); }   // Werkzeug zurück an den Ständer, Schmuck zurück auf den Tisch
    },
    sleigh: (open) => {
      ride.g.visible = open;
      if (!open && ride.active) { if (ride.on) { hopOffRide(true); ended.push('sleigh'); } ride.active = false; ride.v = 0; ride.s = 0; ride.blk[0].r = 1.35; ride.blk[1].r = 1.1; placeRide(0); }
    },
  };
  function setDay(iso, info = {}) {
    if (!contactPhase) contactAt = performance.now() + 800;   // freigeschaltete Dinge brauchen auch einen Fleck
    if ('days' in info || !LK.days) LK.days = unlockDays(info.days);
    const upTo = Number.isFinite(info.upTo) ? info.upTo : upToFromIso(iso), before = LK.open;
    const riding = train.on || np.active, sledVisit = np.sledVisit;
    const prevUp = LK.upTo; village?.setCribDay(upTo); greet?.setDay(upTo);
    LK.iso = iso; LK.upTo = upTo; LK.open = openMap(LK.days, upTo); ended.length = 0;
    village?.setWays((k) => !shut(k));   // Wegweiser zeigt nur offene Orte
    if (!LK.open.nordpol) np.setOpen(false);   // erst den Nordpol schließen (holt zurück ins Dorf), dann den Zug
    train.setUnlock({ iso, village: LK.days.train, northPole: LK.days.nordpol, villageOpen: LK.open.train, npOpen: LK.open.nordpol });
    if (LK.open.nordpol) np.setOpen(true, /-12-24$/.test(iso));
    if (!LK.open.nordpol && riding && !train.on && !np.active) ended.push(sledVisit || LK.open.train ? 'nordpol' : 'train');
    for (const k in APPLY) APPLY[k](LK.open[k]);
    paintLockSigns();
    sonn?.setDay(iso);   // Sonnwendfeuer: Aushang, Holzstoß, Feuer oder Asche je nach Tag
    if (nearT && thingOff(nearT)) { nearT = null; nearLabel = null; onNearDoor?.(null); }
    if (LK.ready) {
      const now = Object.keys(LK.open).filter((k) => LK.open[k] && before[k] === false && k !== 'nordpol');   // Nordpol hat seine eigene Meldung (np-open)
      if (now.length) opts.onThing?.('unlocked', { keys: now });
      for (const k of new Set(ended)) opts.onThing?.('locked-end', { key: k, day: LK.days[k] });
      const grown = !shut('krippe') && upTo > prevUp ? cribNews(prevUp, upTo) : [];
      if (grown.length) opts.onThing?.('crib-new', { text: grown.at(-1), more: grown.length - 1 });
    }
    LK.ready = true;
  }
  setDay(date, opts.unlock || {});
  // ---- Lebendigeres Dorf (village.js): Café, Buchhandlung, Marktstände, Schneefüchse, Skilangläufer. Zuletzt angelegt, wenn alle Orte feststehen ----
  // Bäume und Felsen auf den gefundenen Plätzen werden nachträglich weggeräumt (wie an der Rodelbahn); Eulenbirke und Stern-Tanne bleiben.
  const keepTree = (t) => Math.hypot(t.x - owlFig.g.position.x, t.z - owlFig.g.position.z) < 1.5 || stars.some((s) => Math.hypot(t.x - s.x, t.z - s.z) < 0.5);
  function clearArea(x, z, rad) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let i = treeObs.length - 1; i >= 0; i--) { const c = treeObs[i]; if (Math.hypot(c.x - x, c.z - z) >= c.r + rad + 0.4 || keepTree(c)) continue;
      const k = trees.findIndex((t) => t.position.x === c.x && t.position.z === c.z); const gone = trees[k]; if (gone) { scene.remove(gone); trees.splice(k, 1); } treeObs.splice(i, 1); colliders = null;
      if (gone) for (let b = 0; b < bulbInst.count; b++) { if (bulbOwner[b] === gone) { bulbInst.setMatrixAt(b, zero); bulbInst.instanceMatrix.needsUpdate = true; } } }
    if (grassMesh) { for (let i = 0; i < grassMesh.count; i++) { grassMesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.hypot(p.x - x, p.z - z) < rad) grassMesh.setMatrixAt(i, zero); } grassMesh.instanceMatrix.needsUpdate = true; }
    for (let n = rockSpots.length - 1; n >= 0; n--) { const c = rockSpots[n]; if (Math.hypot(c.x - x, c.z - z) >= c.r + rad) continue;
      for (const im of rockInst[c.set]) { im.setMatrixAt(c.i, zero); im.instanceMatrix.needsUpdate = true; }
      rockSpots.splice(n, 1); const bi = playerBlockers.findIndex((q) => q.x === c.x && q.z === c.z); if (bi >= 0) playerBlockers.splice(bi, 1); colliders = null; }
  }
  village = createVillage({
    planks, scene, camera, player, things, playerBlockers, figBlockers: blockers, colliders: () => colliders, audio, say, hearts: (p, n) => spawnHearts(p, n), puff, heightAt, glowTex, softTex, focus: tpFocus,
    onThing: (id, v) => opts.onThing?.(id, v), mode: () => mode, onPath, cobbleTex, fire, enterBookshop: () => books?.enter(), enterCafe: () => cafeIn?.enter(),
    trod: villageStrip, dorf, oldSurface, onDorfStyle: winter?.onStyle, groundSpill: winter?.groundSpill,
    ways: [{ name: 'Bahnhof', key: 'train', ...train.feature.station }, { name: 'Backstube', key: 'bakery', x: bake.place.x, z: bake.place.z }, { name: 'Eisbahn', key: 'skate', x: pond.x0, z: pond.z0 },
      { name: 'Wäldchen', key: 'grove', x: grove.x, z: grove.z }, { name: 'Schneeballschlacht', key: 'snowfight', x: snow.place.x, z: snow.place.z }, { name: 'Rennstrecke', x: raceSite.line.x, z: raceSite.line.z }], pondSd, houses: houseObstacles, lamps: lampSpots, trees: treeObs, rocks: rockSpots, sledLane: sled.lane, stall, market: stallSpot, clearArea,
    // feste Hindernisse und freizuhaltende Plätze (ohne die Felsen: die dürfen weichen)
    circles: blockers.concat(extraBlockers, playerBlockers.filter((c) => !rockSpots.some((r) => r.x === c.x && r.z === c.z)), keepClear.filter((c) => c.r > 2), stars.map((s) => ({ x: s.x, z: s.z, r: 1.5 }))),
    zonesFree: (x, z, m) => snowArena.free(x, z, m) && bakeSite.free(x, z) && trainSite.free(x, z) && raceSite.free(x, z, m) && (m < 1 || (bakeSite.free(x + m, z) && bakeSite.free(x - m, z) && trainSite.free(x + m, z) && trainSite.free(x - m, z) && trainSite.free(x, z + m) && trainSite.free(x, z - m))), things,
  });
  features.village = village.place;
  { iceU.uMoon.value.copy(MOON_DIR); const near = lampSpots.slice().sort((a, b) => Math.hypot(a.x - skateArea.x, a.z - skateArea.z) - Math.hypot(b.x - skateArea.x, b.z - skateArea.z)); near.slice(0, 8).forEach((l, i) => iceU.uLamp.value[i].set(l.x, 2.6, l.z)); }
  // Drinnen-Orte (Buchhandlung, Blockhaus): gemeinsame Anbindung an Knopf, Start und Kamera
  const roomHooks = {
    setPrompt: (t) => { nearN = null; nearT = t; nearLabel = t ? t.label : null; onNearDoor?.(t ? { kind: 'thing', label: t.label } : null); },
    canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy(),
    onStart: () => { stopChop(); wtween = null; keys.clear(); player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0; },
    compile: (sc) => renderer.compileAsync(sc, camera),
  };
  if (village.place.cafe) cafeIn = createCafe({ camera, player, audio, glowTex, softTex, site: village.place.cafe, door: village.cafeDoor, onThing: (id, v) => opts.onThing?.(id, v), ...roomHooks });
  laden = createWeihnachtsladen({ scene, camera, player, things, playerBlockers, figBlockers: blockers, audio, glowTex, softTex, planks, heightAt, clearArea, site: PLAETZE.weihnachtsladen, onThing: (id, v) => opts.onThing?.(id, v), ...roomHooks });
  features.laden = laden.place; village.addWay({ name: 'Weihnachtsladen', x: laden.place.x, z: laden.place.z }); village.setWays((k) => !shut(k)); colliders = null;
  { // ---- Sonnwendfeuer (sonnwend.js) neben dem Weihnachtsladen; der Zuweg kommt unten mit den übrigen Wegen dazu ----
    sonn = createSonnwend({ oldSurface, scene, camera, player, things, playerBlockers, figBlockers: blockers, audio, glowTex, softTex, heightAt: meshH || heightAt, clearArea, say, onThing: (id, v) => opts.onThing?.(id, v), site: PLAETZE.sonnwend, loop: village.place.loop || [], date: LK.iso, reduced: REDUCED });
    const none = new THREE.Matrix4().makeScale(0, 0, 0), s = sonn.place;
    for (const h of hollies) if (!h.gone && Math.hypot(h.x - s.x, h.z - s.z) < h.r + s.r) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }   // keine Büsche auf dem Feuerplatz
    features.sonnwend = { x: s.x, z: s.z, r: s.r }; pickables.push(...sonn.pick); colliders = null;
  }
  hall = createWaitingRoom({ camera, player, audio, things, onDeck: () => train.onDeck(), glowTex, site: train.feature.station, onThing: (id, v) => opts.onThing?.(id, v), ...roomHooks });
  // Bahnhof Nordpol: Tür des Häuschens (northpole.js, HUT); davor auf dem Bahnsteig kommt man wieder heraus
  npHall = createWaitingRoom({ camera, player, audio, things, onDeck: () => {}, glowTex, onThing: (id, v) => opts.onThing?.(id, v), ...roomHooks,
    place: { out: { x: 3000 - 14.6, z: 40.55, yaw: Math.PI } },
    theme: { id: 'np-station', wall: 0xc9e0d0, panel: 0x8a2630, door: 0x5a3420, sign: 'Fahrkarten & Post', clerk: { coat: 0x2f8a4e, hat: 0xc4262e, scarf: 0xffd25a, hair: 0x8a5a32 }, clerkScale: 0.95,
      board: [['Ins Dorf', 'jederzeit'], ['Schlitten', 'Heute']], enterText: '🎅 Ein Glöckchen bimmelt über der Tür …',
      lines: { clerk: ['🧝 Willkommen am Nordpol! Die Heimfahrt kostet nichts – nur ein Lächeln.', '🧝 Der Zug wartet auf dich. Ohne dich fährt er nicht ab.', '🧝 Briefe an den Chef? Die nimmt das Postamt am Weg an.'],
        board: ['🕰️ Heimfahrt ins Dorf: sobald du einsteigst.', '🕰️ Verspätung: keine. Am Nordpol bleibt die Zeit manchmal stehen.'],
        window: ['Draußen tanzt das Nordlicht über dem Bahnsteig. ✨', 'Der PolarXpress dampft geduldig vor sich hin. 🚂', 'Wichtel huschen mit Paketen vorbei.'] } } });
  if (village.place.bookshop) books = createBookshop({ camera, player, audio, glowTex, softTex, site: village.place.bookshop, door: village.bookDoor, onThing: (id, v) => opts.onThing?.(id, v), ...roomHooks });
  village.setWays((k) => !shut(k));
  if (village.cribSign) {   // Krippe: gesperrt steht dort nur das Hinweisschild
    APPLY.krippe = (open) => village.setCrib(open);
    village.setCribDay(LK.upTo);
    addLockSign('krippe', village.cribSign); APPLY.krippe(!shut('krippe')); paintLockSigns();
  }
  pickables.push(...village.pick); for (const f of village.skierFigs) bake.addGiftTarget(f);
  // ---- Das eigene Blockhaus (cabin.js): ganz zuletzt, an einer ruhigen Stelle außerhalb des Dorfes ----
  {
    const site = structuredClone(PLAETZE.blockhaus);
      cabin = createCabin({
        scene, camera, canvas, player, things, playerBlockers, figBlockers: blockers, audio, heightAt, glowTex, softTex, touch: touchCapable, site, clearArea, takeBretle: (n) => bake.take(n), focus: tpFocus, treeLit: () => !!grove.slots[0].tree && !!grove.slots[0].d.lights,
        hearts: (p, n) => spawnHearts(p, n), onThing: (id, v) => opts.onThing?.(id, v), ...roomHooks,
      });
      features.cabin = cabin.place; colliders = null; grove.toCabin(cabin.place.at, cabin.place.floorY); grove.lit = cabin.lit; grove.lit(grove.table.g); if (grove.slots[0].tree) grove.lit(grove.slots[0].tree);   // Tisch und Baum stehen drinnen: Stubenlicht statt Mond
      village.addWay({ name: 'Unser Häuschen', x: cabin.place.x, z: cabin.place.z }); village.setWays((k) => !shut(k));

  }
  // ---- Skihang mit Sessellift (skihang.js): im Norden jenseits der Gleisrunde, das Gelände dort formt skiShape() schon beim Aufbau ----
  const snowRuns = winter ? [] : null;
  ski = createSki({
    snowRuns,
    focus: tpFocus,
    scene, camera, player, things, playerBlockers, audio, puff, say, heightAt, meshH, glowTex, clearArea, trees: treeObs, rocks: rockSpots,
    onThing: (id, v) => opts.onThing?.(id, v), setPrompt: roomHooks.setPrompt,
    canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy() && !sm.on && !ride.on && !train.on && !skate.on && !curl.on && !snow.on && !indoor.on && !fish.on && !village?.sitting,
    onStart: () => { stopChop(); wtween = null; endPeek(); player.vx = player.vz = 0; player.jy = player.vy = 0; player.lay = 0; },
    collide: () => collidePlayer(),
    input: () => {   // Ski: W/↑ bzw. Knüppel vor = Hocke/anschieben, S/↓ zurück = bremsen, A/D/←/→ bzw. Knüppel quer = lenken, Shift = schneller (Handy: 💨 halten, in skihang.js); rechter Knüppel = umschauen
      const k = (c) => (keys.has(c) ? 1 : 0);
      return { f: Math.max(-1, Math.min(1, k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') + joy.y)), s: Math.max(-1, Math.min(1, k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') + joy.x)), lx: lookPad.x, ly: lookPad.y, boost: Math.max(k('ShiftLeft'), k('ShiftRight')), touch: isTouch };
    },
  });
  footSnow([[turned(ski.place.shop, Math.PI / 2), [[[2.2, 1.0], [2.2, -1.98], [-2.2, -1.98], [-2.2, 1.0]]], [9, 8, 0, -0.4]]]);
  features.ski = ski.place; pickables.push(...ski.pick); colliders = null;
  // ---- Pistenbully am Pistenrand (pistenbully.js): einsteigen und herumfahren, hinter ihm frischer Kordsamt ----
  bully = createPistenbully({
    scene, camera, player, things, playerBlockers, audio, puff, heightAt, meshH, glowTex, reduced: REDUCED,
    setPrompt: roomHooks.setPrompt, onThing: (id, v) => opts.onThing?.(id, v), collide: () => collidePlayer(), obstacles: () => treeObs.concat(playerBlockers, gasthof?.kreise || []),
    canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy() && !village?.sitting, onStart: () => { stopChop(); endPeek(); wtween = null; keys.clear(); player.jy = player.vy = 0; player.lay = 0; },
    input: () => { const k = (c) => (keys.has(c) ? 1 : 0); return { f: k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') + joy.y, s: k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') + joy.x, boost: k('ShiftLeft') || k('ShiftRight') }; },
  });
  clearArea(bully.place.x, bully.place.z, 5); features.things.push({ x: bully.place.x, z: bully.place.z, label: bully.thing.label }); colliders = null;
  // ---- Après-Ski-Hütte „Gipfelgaudi“ (apreski.js): auf dem ebenen Platz, den skihang.js oben am Gipfel freihält (plan.HUT) ----
  apres = createApreSki({
    scene, camera, player, things, playerBlockers, audio, say, heightAt, glowTex, softTex, plan: ski.plan, clearArea, equip: ski.equip, addRack: ski.addRack,
    onThing: (id, v) => opts.onThing?.(id, v), quiet: () => indoor.on || !!np?.active, leise: () => !!gasthof?.here,
  });
  features.apreski = apres.place; pickables.push(...apres.pick); colliders = null;
  // ---- Berggasthof „Gipfelgaudi“ (gasthof.js) hinter der Terrasse, Laternenweg zur Schanzenbahn, freier Blick vom Lift ----
  gasthof = createGasthof({ scene, camera, player, things, audio, heightAt, glowTex, softTex, reduced: REDUCED, onThing: (id, v) => opts.onThing?.(id, v), ...roomHooks });
  huettenweg = createHuettenweg({ scene, camera, heightAt, meshH, playerBlockers, glowTex, softTex, clearArea, reduced: REDUCED }); ski.clearGrown(lichtung);
  features.gasthof = gasthof.place; features.huettenweg = huettenweg.pts; colliders = null;
  let skiWay, skiFree;
  { // gestaltete Wege zum Bahnhof und zum Blockhaus (nach Dorf und Häuschen: Loipe, Häuser und Lampen bleiben frei)
    const loop = village.place.loop || [];
    const free = (x, z, r) => loop.every(([lx, lz]) => Math.hypot(lx - x, lz - z) >= r + 0.9) && houseObstacles.every((h) => Math.hypot(h.x - x, h.z - z) >= r + 2.6) && lampSpots.every((l) => Math.hypot(l.x - x, l.z - z) >= r + 0.6);
    // Ein gemeinsamer Stamm vom Ringweg, an der Gabelung zweigen Häuschen, Bahnhof und Skihang ab
    const a = trainSite.access, fork = { x: 8, z: -37.5 }, trunk = curveWay({ x: 5.2, z: -28.2 }, fork, { s: 0.7 });
    const back = trunk.at(trunk.len - 1.2);   // die Zweige beginnen ein Stück im Stamm, damit der Belag ohne Naht anschließt
    skiWay = kotaWay([back, fork, { x: 8.6, z: -46 }, { x: 6, z: -52 }, { x: 2.6, z: -57 }, { x: 0.8, z: -62 }, { x: 6.5, z: -66.8 }, { x: 14, z: -71 }, { x: 22.5, z: -76.5 }, { x: 27, z: -84.5 }]);
    const branches = [trunk, curveWay(back, { x: a.ax, z: a.az }, { s: -0.6, bow: -1.5 }), cabin && kotaWay([back, cabin.place.at(5, 11.8), cabin.place.at(1.2, 9.6), cabin.place.door]), cabin && kotaWay([cabin.place.at(0.1, 8.4), cabin.place.at(1.5, 6.6), cabin.place.at(3.2, 6.4), cabin.place.kat(5.8, 4.5), cabin.place.klo]), skiWay];
    // Schneewälle und Schmuck eines Zweigs liegen nicht quer über den anderen
    const clear = (me) => { const other = branches.filter((w) => w && w !== me).flatMap((w) => Array.from({ length: Math.ceil(w.len / 0.5) + 1 }, (_, i) => w.at(i * 0.5))); return (x, z, r) => free(x, z, r) && other.every((q) => Math.hypot(q.x - x, q.z - z) >= r + 1.05); };
    const add = (style, way, ok = free, paved = false) => ways.push(buildWay({ scene, heightAt, way, style, paved, glowTex, playerBlockers, clearArea, free: ok }));
    add('stamm', trunk, clear(trunk), true);
    add('station', branches[1], clear(branches[1]), true);
    if (cabin) add('cabin', branches[2], clear(branches[2]), true);
    if (cabin) add('stamm', branches[3], clear(branches[3]));
    skiFree = clear(skiWay);
    for (let i = 0; i < ways.length; i++) { const pts = ways[i].way.pts; for (let j = 1; j < pts.length; j++) pathSegs.push({ ax: pts[j - 1].x, az: pts[j - 1].z, bx: pts[j].x, bz: pts[j].z, hw: 0.95 }); }
    { const d = laden.place.door, a = Math.atan2(d.z, d.x), r = ROADS[2] + ringOff(ROADS[2], a) + 0.9;   // vom äußeren Ringweg zur Ladentür
      add('laden', curveWay({ x: Math.cos(a) * r, z: Math.sin(a) * r }, d, { s: 1.1 }));
      const pts = ways[ways.length - 1].way.pts; for (let i = 1; i < pts.length; i++) pathSegs.push({ ax: pts[i - 1].x, az: pts[i - 1].z, bx: pts[i].x, bz: pts[i].z, hw: 0.95 }); }
    if (sonn) { const w = sonn.place.weg, r = ROADS[2] + ringOff(ROADS[2], w.a) + 0.9;   // Zuweg vom äußeren Ringweg zum Sonnwend-Feuerplatz, am Anfang der Aushang
      add('sonnwend', curveWay({ x: Math.cos(w.a) * r, z: Math.sin(w.a) * r }, w.to, { bow: w.bow }));
      const way = ways[ways.length - 1].way, pts = way.pts; for (let i = 1; i < pts.length; i++) pathSegs.push({ ax: pts[i - 1].x, az: pts[i - 1].z, bx: pts[i].x, bz: pts[i].z, hw: 0.95 });
      sonn.setWay(way, lampSpots.map((l) => l.to || l)); }   // Aushang nicht hinter eine Laterne stellen
    const lines = ways.map((w) => w.way.pts).concat(village.place.cribWay ? [village.place.cribWay] : []), none = new THREE.Matrix4().makeScale(0, 0, 0);
    const off = (p, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
    for (const h of hollies) if (lines.some((l) => l.some((a, i) => i + 1 < l.length && off(h, a, l[i + 1]) < h.r + 1.15))) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }
    // Auf der Loipe liegt nichts: Stümpfe, Felsen und Büsche in der Spur verschwinden
    const lp = village.place.loop || [], track = lp.map(([x, z], i) => { const n = lp[(i + 1) % lp.length]; return [{ x, z }, { x: n[0], z: n[1] }]; });
    const onTrack = (c) => track.some(([a, b]) => off(c, a, b) < c.r + 0.55);
    for (let n = rockSpots.length - 1; n >= 0; n--) { const c = rockSpots[n]; if (!onTrack(c)) continue;
      for (const im of rockInst[c.set]) { im.setMatrixAt(c.i, none); im.instanceMatrix.needsUpdate = true; }
      rockSpots.splice(n, 1); const bi = playerBlockers.findIndex((q) => q.x === c.x && q.z === c.z); if (bi >= 0) playerBlockers.splice(bi, 1); }
    for (const h of hollies) if (!h.gone && onTrack(h)) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }
    const mk = village.place.market;
    if (mk) for (const h of hollies) if (!h.gone && Math.hypot(h.x - mk.x, h.z - mk.z) < 7.5) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }
    for (const l of lampSpots) if (l.to) Object.assign(l, l.to);   // ab jetzt zählt, wo die Laterne wirklich steht
    features.ways = ways.map((w) => w.way.pts); colliders = null;
    // Der Rentierschlitten hält erst jetzt im ruhigen Südwesten: am ersten Halt standen sich Schlitten, Wege zu Bahnhof und Häuschen und Loipe im Weg
    // (Planung oben rechnet weiter mit dem alten Platz, damit sich sonst nichts verschiebt)
    ride.a0 = 2.38; placeRide(ride.s);
    for (const t of [ride.thing, ...ride.pet.map((p) => p.thing)]) { const f = features.things.find((q) => q.label === t.label); if (f) { f.x = t.x; f.z = t.z; } }
  }
  { // ---- Dorfkirche mit Puppenspiel im Turm (church.js): knapp außerhalb des äußeren Ringwegs, wenn Dorf, Häuschen und Wege feststehen (ohne rng()) ----
    const site = structuredClone(PLAETZE.kirche);
      church = createChurch({ scene, player, things, playerBlockers, figBlockers: blockers, audio, glowTex, heightAt: meshH || heightAt, site, clearArea, onThing: (id, v) => opts.onThing?.(id, v) });
      const none = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const h of hollies) if (!h.gone && Math.hypot(h.x - site.x, h.z - site.z) < h.r + 11) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }   // keine Büsche in den Mauern
      features.church = church.place; features.things.push({ x: church.thing.x, z: church.thing.z, label: church.thing.label }); colliders = null;
  }
  // ---- Zweites Schneemobil am östlichen Dorfrand (immer da, ohne Schlüssel): Platz in plaetze.js ----
  {
    const q = PLAETZE.blauesSchneemobil, best = { x: q.x, z: q.z, h: Math.atan2(-q.x, -q.z) };   // h: zum Dorf; abgestellt wird es andersherum
    if (best) {
      // abgestellt mit der Nase vom Dorf weg
      const m = addSnowmobile(best.x, best.z, best.h + Math.PI, true); clearArea(best.x, best.z, 3.8);   // keine Äste über dem Mobil
      features.things.push({ x: m.x, z: m.z, label: m.thing.label });
    } else console.warn('Zweites Schneemobil: keine freie Stelle gefunden');
  }
  // meadowSled: der Schiebeschlitten auf der Dorfseite der Kota-Senke; er zieht nach dem Kota-Bau an die Hütte (sein Platz zählt für die Kota nicht)
  let meadowSled = null;
  let glacier = null;   // Gletscherpfad mit Bach, Trittsteinen und Höhle (gletscher.js), gleich nach dem Skiweg
  let kota = null;   // Kota (kota.js): erst nach Sternschanze und Schiebeschlitten gebaut (s. u.), damit deren Plätze unverändert bleiben
  { // Orte mit eigenem Haus, durch die niemand schleichen soll
    const spots = [village.place.cafe, village.place.bookshop, cabin?.place, bake.place].filter(Boolean);
    griesgram = createGriesgram({ scene, camera, player, trees, heightAt, free: (x, z) => snowArena.free(x, z) && bakeSite.free(x, z) && trainSite.free(x, z) && raceSite.clear(x, z), pondSd, houses: houseObstacles.concat(spots), blockers: playerBlockers, audio, puff });
    // Verlorenes Geschenk: liegt frei zugänglich, nie unter Zweigen oder in etwas Festem
    const houses_ = houseObstacles.concat(spots), apart = (list, x, z, d) => list.every((o) => !(o.r > 0) || Math.hypot(o.x - x, o.z - z) > o.r + d);
    const clear = (x, z) => Math.hypot(x, z) < 70 && waveAt(x, z) < 0.02 && featuresFree(x, z) && skiMask(x, z) <= 0.02 && !skiSite.inside(x, z) && pondSd(x, z) > 0.8 && houses_.every((h) => Math.hypot(h.x - x, h.z - z) > 3.4)
      && apart(playerBlockers, x, z, 0.7) && apart(treeObs, x, z, 0.5) && apart(rockSpots, x, z, 0.4) && hollies.every((h) => h.gone || Math.hypot(h.x - x, h.z - z) > h.r + 0.4)
      && trees.every((t) => Math.hypot(t.position.x - x, t.position.z - z) > (t.userData.kind === 'fir' ? 1.3 : 1.0) * t.scale.x + 0.9);
    lost = createLostGift({ scene, camera, player, things, figures, griesgram, say, hearts: (p, n) => spawnHearts(p, n), puff, audio, glowTex, softTex, heightAt: meshH || heightAt, clear, onThing: (id, v) => opts.onThing?.(id, v),
      onFoot: () => mode === 'walk' && !uiBlocked() && !indoor.on && !train.on && !np.active && !np.flying && !fly.on && !vehicleBusy() && !sled.on && !skate.on && !curl.on && !carve?.on && !chimes?.on && !cans?.on && !snow.on && !fish.on && !village.sitting && !peek });
  }
  { // ---- Eisschnitzerei am Teich (icecarve.js): am Ufer neben der Schlittschuhbank, Platz in plaetze.js ----
    carve = createIceCarving({
      oldSurface,
      scene, camera, player, things, playerBlockers, figBlockers: blockers, audio, puff, glowTex, softTex, heightAt: meshH || heightAt, site: PLAETZE.eisschnitzerei, clearArea,
      onThing: (id, v) => opts.onThing?.(id, v), setPrompt: roomHooks.setPrompt,
      canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy() && !ski?.busy && !village?.sitting, onStart: () => { stopChop(); endPeek(); wtween = null; keys.clear(); },
    });
    features.icecarve = carve.place; features.things.push({ x: carve.place.x, z: carve.place.z, label: '🧊 Eisschnitzerei' }); colliders = null;
  }
  { // ---- Glockenspiel (glockenspiel.js): auf dem Weihnachtsmarkt, Platz in plaetze.js ----
    const site = { ...PLAETZE.glockenspiel };
    chimes = createGlockenspiel({
      scene, camera, player, things, playerBlockers, figBlockers: blockers, audio, puff, glowTex, heightAt: meshH || heightAt, site, clearArea, drunk,
      onThing: (id, v) => opts.onThing?.(id, v), setPrompt: roomHooks.setPrompt,
      canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy() && !ski?.busy && !village?.sitting, onStart: () => { stopChop(); endPeek(); wtween = null; keys.clear(); },
    });
    features.glockenspiel = chimes.place; features.things.push({ x: chimes.place.x, z: chimes.place.z, label: '🔔 Glockenspiel' }); colliders = null;
  }
  { // ---- Dosenwerfen (dosenwerfen.js): Bude in der Standreihe zwischen Glühwein und Kerzenstand, schaut zur Marktmitte (ohne rng()) ----
    const { cans: p, mid } = marketSpots(stallSpot), l = Math.hypot(mid.x - p.x, mid.z - p.z);
    const site = { x: p.x, z: p.z, fx: (mid.x - p.x) / l, fz: (mid.z - p.z) / l };
    cans = createDosenwerfen({
      scene, camera, canvas, player, things, playerBlockers, figBlockers: blockers, audio, glowTex, heightAt: meshH || heightAt, site, clearArea, drunk,
      onThing: (id, v) => opts.onThing?.(id, v), setPrompt: roomHooks.setPrompt,
      canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy() && !ski?.busy && !village?.sitting, onStart: () => { stopChop(); endPeek(); wtween = null; keys.clear(); },
    });
    features.dosenwerfen = cans.place; features.things.push({ x: cans.place.x, z: cans.place.z, label: '🥫 Dosenwerfen' }); colliders = null;
  }
  { // ---- Laternenumzug (lantern.js): ganz zuletzt, wenn alle Hindernisse feststehen (ohne rng()) ----
    const onFoot = () => mode === 'walk' && !uiBlocked() && !indoor.on && !train.on && !np.active && !np.flying && !fly.on && !vehicleBusy() && !sled.on && !skate.on && !curl.on && !carve?.on && !chimes?.on && !cans?.on && !snow.on && !peek && !ski?.busy;
    // fest? = würde ein Fußgänger dort weggeschoben (Häuser, Läden, Stände, Bäume, Hindernisse)
    const c = village.place.crib;
    lantern = createLantern({
      scene, camera, player, things, onPath, solidAt, lamps: lampSpots, trees: treeObs, houses: houseObstacles, heightAt: meshH || heightAt, glowTex, say, hearts: (p, n) => spawnHearts(p, n), puff, audio,
      onThing: (id, v) => opts.onThing?.(id, v), onFoot, canAuto: () => onFoot() && !village.sitting && !fish.on && !groveBusy(),
      crib: c && village.place.cribWay ? c : null, cribOpen: () => !shut('krippe'), cribWay: village.place.cribWay, market: village.place.market || { x: stall.x, z: stall.z },
      block: (x, z, r) => { const o = { x, z, r }; playerBlockers.push(o); blockers.push(o); colliders = null; },
    });
    features.lantern = lantern.place;
  }
  // Rentierwiese neben der Kota und der Schiebeschlitten an ihrem Weg; HERD_OLD: frühere Weide, hält die Plätze der übrigen Dinge unverändert
  const HERD_OLD = { x: 18, z: 56 };
  { // ---- Schneewellen im Umland: ein paar Buckel zum Springen mit dem Schneemobil, ganz zuletzt, wenn alles steht (ohne rng(), fester Ablauf) ----
    // nicht auf Wegen, Loipe, Rennstrecke, Gleis, Rodel- und Skihang, nicht am Teich, bei Häusern, Plätzen, Bäumen, Felsen oder der Rentierherde
    const loop = village.place.loop || [], lines = ways.map((w) => w.way.pts).concat(village.place.cribWay ? [village.place.cribWay] : []), L = sled.lane;
    const far = (list, x, z, d) => list.every((p) => !((p.r ?? 1) > 0) || Math.hypot((p.x ?? p[0]) - x, (p.z ?? p[1]) - z) >= (p.r || 0) + d);
    const shops = [[village.place.cafe, 6], [village.place.bookshop, 6], [cabin?.place, 8], [village.place.crib, 6], [stall, 5], [bake.place, 6], [HERD_OLD, 22], [snowmanBuild.at, 3]].filter(([q]) => q).map(([q, r]) => ({ x: q.x, z: q.z, r }));
    const spots = things.filter((t) => t.r > 0 && t.x < 1e4).map((t) => ({ x: t.x, z: t.z, r: 3 }));
    const clear = (x, z, m) => {
      if (skiMask(x, z) > 0.02 || skiSite.inside(x, z) || pondSd(x, z) < m + 3 || onPath(x, z, m + 1) || !snowArena.free(x, z, m) || !bakeSite.free(x, z) || !raceSite.free(x, z, m + 4)) return false;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]].every(([a, b]) => trainSite.free(x + a * m * 0.6, z + b * m * 0.6) && bakeSite.free(x + a * m, z + b * m) && skiMask(x + a * m, z + b * m) <= 0.02)) return false;
      if (L && (x - L.x) * L.ux + (z - L.z) * L.uz > -12 && (x - L.x) * L.ux + (z - L.z) * L.uz < L.L + 4 && Math.abs((z - L.z) * L.ux - (x - L.x) * L.uz) < L.edge + m + 2) return false;
      if (!far(treeObs, x, z, m) || !far(rockSpots, x, z, m) || !far(playerBlockers, x, z, m) || !far(blockers, x, z, m) || !far(extraBlockers, x, z, m) || !far(houseObstacles, x, z, m + 4) || !far(shops, x, z, m) || !far(spots, x, z, m)) return false;
      if (!far(lampSpots, x, z, m) || !hollies.every((h) => h.gone || Math.hypot(h.x - x, h.z - z) > h.r + m) || !trees.every((t) => Math.hypot(t.position.x - x, t.position.z - z) > 1.6 * t.scale.x + m)) return false;
      return far(train.feature.pts, x, z, m + 6) && far(loop, x, z, m + 3) && lines.every((l) => far(l, x, z, m + 2));
    };
    // fest = würde ein Fußgänger dort weggeschoben (Tunnelberg, Häuser, Bäume …): hinter der Welle soll Platz zum Landen sein
    const tun = train.feature.tunnel;
    _waves.push(...PLAETZE.schneewellen.map((w) => ({ ...w })));
    _weg = wegBoden(rawHeight, (x, z) => trainSite.path.nearest(x, z).d);
    // Boden darunter nachziehen (grobes Gitter); gezeichnet wird er als feines Bodenstück (s. u., wie in den Einschnitten): ein Schneestück obendrauf
    // ließ die 3-m-Dreiecke des groben Bodens eckig durchstechen. Die Kästen dürfen sich berühren, aber nicht überlappen (auch nicht den der Rennstrecke: x < -45, z > -54)
    { const P = gg.attributes.position; let dirty = false;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (_weg.on(x, z) || _waves.some((w) => Math.hypot(w.x - x, w.z - z) < w.R + 3.5)) { P.setY(i, heightAt(x, z)); dirty = true; } }
      if (dirty) { P.needsUpdate = true; gg.computeVertexNormals(); } }
    for (const [x0, x1, z0, z1] of PLAETZE.schneewellenBoden) _fine.push(Object.assign([x0, x1, z0, z1], { i0: gAxis.indexOf(x0), i1: gAxis.indexOf(x1) - 1, j0: gAxis.indexOf(z0), j1: gAxis.indexOf(z1) - 1, ax: gAxis }));
    for (const [x0, x1, z0, z1] of PLAETZE.gletscherBoden.concat(taleGround())) _fine.push(Object.assign([x0, x1, z0, z1], { i0: gAxis.indexOf(x0), i1: gAxis.indexOf(x1) - 1, j0: gAxis.indexOf(z0), j1: gAxis.indexOf(z1) - 1, ax: gAxis }));   // feiner Boden um Bach, Teich, Höhle und Märchenstationen: Wasser und Felsen sitzen sonst zwischen den groben Dreiecken in der Luft
    features.waves = _waves.map((w) => ({ ...w }));
    // Sternschanze: der Stern von der höchsten Tanne (Nr. 1) hängt dort über einer eigenen Tanne hinter einer Rampe
    starJump = createStarJump({ scene, heightAt, site: PLAETZE.sternschanze, blockers: playerBlockers });
    const st = stars[1];
    if (starJump && st) { Object.assign(st, starJump.star, { air: true }); st.g.position.set(st.x, st.y, st.z); features.starJump = { ...starJump.site, star: starJump.star }; colliders = null; }
    { // Norwegische Schiebeschlitten (schlitten.js): Plätze in plaetze.js
      const sites = PLAETZE.schiebeschlitten.start.map((q) => ({ ...q }));
      if (sites.length) {
        kick = createKicksleds({
          scene, camera, player, audio, puff, heightAt: (x, z) => (meshH || heightAt)(x, z) + (glacier?.deckLift(x, z) || 0), sites, things, collide: () => { collidePlayer(true); glacier?.collide(); worldKeep(); },   // bis zur Weltgrenze wie zu Fuß, auch über die Brücken
          block: (x, z, r) => { const o = { x, z, r }; playerBlockers.push(o); colliders = null; return o; },
          steer: () => (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x,
          fwd: () => (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + Math.max(0, joy.y),   // Anschieben
          setPrompt: roomHooks.setPrompt, onThing: (id, v) => opts.onThing?.(id, v),
          canStart: () => mode === 'walk' && !uiBlocked() && !groveBusy() && !ski?.busy && !village?.sitting, onStart: () => { stopChop(); endPeek(); wtween = null; keys.clear(); },
        });
        features.kicksleds = kick.sites;
      }
    }
  }
  { // ---- Kota (kota.js): achteckige Blockhütte in der Senke vor dem Viadukt (Dorfseite), dazu ein Weg vom äußeren Ringweg zwischen Schneeballschlacht und Tannen hindurch.
    // Erst nach Schneewellen, Sternschanze und Schiebeschlitten (deren Plätze bleiben, wie sie waren); fällt keine Bäume (ohne rng()) ----
    const loop = village.place.loop || [], G = meshH || heightAt;
    const far = (list, x, z, d) => list.every((p) => !((p.r ?? 1) > 0) || Math.hypot((p.x ?? p[0]) - x, (p.z ?? p[1]) - z) >= (p.r || 0) + d);
    const sj = starJump?.site, sjPts = sj ? [{ x: sj.x, z: sj.z, r: sj.len + 10 }, { x: sj.tree.x, z: sj.tree.z, r: 10 }] : [];
    const off = (p) => Math.hypot(p.x + 60, p.z + 18); meadowSled = (features.kicksleds || []).reduce((b, p) => (!b || off(p) < off(b) ? p : b), null);
    const runs = (features.kicksleds || []).filter((q) => q !== meadowSled).flatMap((q) => { const gx = heightAt(q.x + 1.5, q.z) - heightAt(q.x - 1.5, q.z), gz = heightAt(q.x, q.z + 1.5) - heightAt(q.x, q.z - 1.5), l = Math.hypot(gx, gz) || 1;
      return [0, 4, 8, 12, 15].map((d) => ({ x: q.x - gx / l * d, z: q.z - gz / l * d, r: d ? 2.2 : 8 })); });   // Schiebeschlitten samt Auslauf bergab
    // open: weder Welle, Schlittenauslauf, Schanze, Spielfeld der Arena, Rennstrecke noch Gleis (gilt auch für den Weg)
    const A = snow.place, field = (x, z, m) => { const dx = x - A.x, dz = z - A.z; return Math.abs(dx * A.ux + dz * A.uz + 0.4) > 7.4 + m || Math.abs(dz * A.ux - dx * A.uz) > 6.5 + m; };
    const open = (x, z, m, mr = m) => _waves.every((w) => Math.hypot(w.x - x, w.z - z) > w.R + 1.5 + m) && far(runs, x, z, mr) && far(sjPts, x, z, m) && field(x, z, m) && raceSite.free(x, z, m + 2) && far(train.feature.pts, x, z, m + 4);
    // Bauplatz am Hang: bis r0 eben, bis r1 zurück ins Gelände; die groben Gitterzellen darüber (box) bekommen ein feines Bodenstück, das keine Schneewelle berühren darf
    const PAD = { r0: 3.3, r1: 4.4, u0: 4.6, slope: 0.22, umax: 16, w0: 2.6, w1: 7 }, cell = (v) => { let i = 0; while (i < gAxis.length - 2 && gAxis[i + 1] <= v) i++; return i; };
    // Kasten um den Bauplatz samt Rampe zur Tür (ramp: Achse und Länge/Breite)
    const boxOf = (x, z, ramp) => {
      let x0 = x - PAD.r1, x1 = x + PAD.r1, z0 = z - PAD.r1, z1 = z + PAD.r1;
      if (ramp) for (const [u, v] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { const a = u * ramp.umax, b = v * ramp.w1, px = x + ramp.ux * a - ramp.uz * b, pz = z + ramp.uz * a + ramp.ux * b; x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz); }
      const i0 = cell(x0), i1 = cell(x1), j0 = cell(z0), j1 = cell(z1); return { i0, i1, j0, j1, box: [gAxis[i0], gAxis[i1 + 1], gAxis[j0], gAxis[j1 + 1]] };
    };
    const keepTrees = (x, z, r) => { if (far(treeObs, x, z, r + 0.4)) clearArea(x, z, r); };   // nie Bäume fällen (Tannen an der Arena, Stern-Tanne): nur Felsen, wo kein Baum steht
    // Wegführung im Rahmen der Arena (u vom Dorf weg, v quer): an der Arena entlang, zwischen Fahnenstange und Tannen hindurch, dann hinunter in die Senke
    const P = (u, v) => ({ x: A.x + u * A.ux - v * A.uz, z: A.z + u * A.uz + v * A.ux });
    const route = [P(-7, 8.4), P(1, 8.5), P(8, 7.8), P(14, 2.5), P(16.5, -2.8), P(20, -8.5), P(26.2, -9.9)];   // hinter den Tannen hinunter, unterhalb der Schneewelle an der Tanne vorbei
    const site = structuredClone(PLAETZE.kota);
    if (site) {
      { // Hang eben machen: Felsen weg, Höhe einstellen, grobe Gitterpunkte im Kasten unter das feine Bodenstück (Normalen bleiben, die Punkte sind verdeckt)
        // Rampe: von der Schwelle (u0) fällt die Fläche höchstens um slope je Meter, bleibt aber nie unter dem Gelände; nur aufgefüllt, nie abgegraben
        const ux = Math.sin(site.rot), uz = Math.cos(site.rot), nf = Math.ceil(PAD.umax / 0.5) + 1, fill = new Float32Array(nf); let ly = site.y;
        for (let k = 0; k < nf; k++) { const u = k * 0.5, hn = heightAt(site.x + ux * u, site.z + uz * u); ly = u <= PAD.u0 ? site.y : Math.max(hn, ly - PAD.slope * 0.5); fill[k] = u <= PAD.u0 ? Math.max(0, site.y - hn) : ly - hn; }
        for (let k = nf - 5; k < nf; k++) fill[k] *= (nf - 1 - k) / 4;   // am Ende ins Gelände auslaufen
        const ramp = { ux, uz, fill, umax: PAD.umax, w0: PAD.w0, w1: PAD.w1 };
        const { i0, i1, j0, j1, box } = boxOf(site.x, site.z, ramp); keepTrees(site.x, site.z, PAD.r1);
        _pads.push({ x: site.x, z: site.z, y: site.y, r0: PAD.r0, r1: PAD.r1, ramp, box });
        const GP = gg.attributes.position, NG = gAxis.length;
        for (let j = j0 + 1; j <= j1; j++) for (let i = i0 + 1; i <= i1; i++) GP.setY(j * NG + i, heightAt(gAxis[i], gAxis[j]) - 1.5);
        GP.needsUpdate = true;
        const n = Math.round((box[1] - box[0]) / 0.25), m = Math.round((box[3] - box[2]) / 0.25), pos = [], uv = [], idx = [];
        for (let b = 0; b <= m; b++) for (let a = 0; a <= n; a++) { const x = box[0] + (box[1] - box[0]) * a / n, z = box[2] + (box[3] - box[2]) * b / m; pos.push(x, heightAt(x, z), z); uv.push((x + 220) / 440, 1 - (z + 220) / 440); }
        for (let b = 0; b < m; b++) for (let a = 0; a < n; a++) { const k = b * (n + 1) + a; idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        if (winter) box.snowGround = { width:n+1, gp:g.attributes.position, gn:g.attributes.normal, spacing:.25 };
        const pm = new THREE.Mesh(g, winter ? ground.material : lambert(0xdce6fa, { map: ground.material.map, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })); pm.name = 'kota-bauplatz'; scene.add(pm);
      }
      kota = createKota({ scene, site, things, playerBlockers, figBlockers: blockers, player, say, hearts: (p, n) => spawnHearts(p, n), puff, audio, glowTex, softTex, ground: G, focus: tpFocus, onThing: (id, v) => opts.onThing?.(id, v) });
      features.kota = kota.place; features.things.push({ x: kota.place.x, z: kota.place.z, label: '🛖 Kota' }); pickables.push(...kota.pick);
      const s0 = P(-12.5, 7.6), a0 = Math.atan2(s0.z, s0.x), R2 = ROADS[2] + ringOff(ROADS[2], a0), door = kota.place.door;
      const way = kotaWay([{ x: Math.cos(a0) * R2, z: Math.sin(a0) * R2 }, ...route, { x: door.x + Math.sin(site.rot) * 2.2, z: door.z + Math.cos(site.rot) * 2.2 }, door]);
      for (let d = 2; d < way.len - 1; d += 1) { const q = way.at(d); if (!open(q.x, q.z, 0.9) || !far(treeObs, q.x, q.z, 1.0)) console.warn('Kota-Weg: eng bei', q.x.toFixed(1), q.z.toFixed(1)); }
      const deco = (x, z, r) => far(loop, x, z, r + 0.9) && houseObstacles.every((h) => Math.hypot(h.x - x, h.z - z) >= r + 2.6) && far(lampSpots, x, z, r + 0.6) && far(treeObs, x, z, r + 0.3) && open(x, z, r)
        && Math.hypot(x - kota.place.x, z - kota.place.z) > kota.place.r + r + 0.3;
      ways.push(buildWay({ scene, heightAt: G, way, style: 'kota', glowTex, playerBlockers, clearArea: keepTrees, free: deco }));
      for (let i = 1; i < way.pts.length; i++) pathSegs.push({ ax: way.pts[i - 1].x, az: way.pts[i - 1].z, bx: way.pts[i].x, bz: way.pts[i].z, hw: 0.95 });   // zählt für onPath
      features.ways = ways.map((w) => w.way.pts); colliders = null;
    }
  }
  // Feines Bodenstück (0,5 m) über den Einschnitten der Rennstrecke: die groben Gitterpunkte darin liegen verdeckt darunter (alle Höhen stehen jetzt fest)
  // Stützmauern der Unterführung: an beiden Grabkanten, soweit die Wand dort senkrecht ist (nahe am Gleis); oben bündig mit dem ungegrabenen Boden,
  // die Mauerfläche liegt d.walls innerhalb der Grabkante (so verdeckt sie die Kante des feinen Bodens). Anstoßen: Kreise in der Mauer
  for (const d of raceSite.digs || []) if (d.walls) {
    const uncut = (x, z) => { const c = _cut; _cut = null; const h = heightAt(x, z); _cut = c; return h; };
    const pos = [], col = [], push = (...v) => { for (const p of v) pos.push(p[0], p[1], p[2]); }, quad = (a, b, c, e, k) => { push(a, b, c, a, c, e); for (let i = 0; i < 6; i++) col.push(0.55 * k, 0.57 * k, 0.63 * k); };
    const emit = (run) => {
      for (let i = 0; i < run.length - 1; i++) { const A = run[i], C = run[i + 1], k = 0.85 + ((i * 7) % 5) * 0.05;
        quad([A.ix, A.bot, A.iz], [C.ix, C.bot, C.iz], [C.ix, C.top, C.iz], [A.ix, A.top, A.iz], k);   // Mauerfläche
        quad([A.ix, A.top, A.iz], [C.ix, C.top, C.iz], [C.ox, C.top, C.oz], [A.ox, A.top, A.oz], 1.25);   // Abdeckung
        quad([A.ox, A.top, A.oz], [C.ox, C.top, C.oz], [C.ox, C.bot, C.oz], [A.ox, A.bot, A.oz], k); }
      for (const E of [run[0], run[run.length - 1]]) quad([E.ix, E.bot, E.iz], [E.ox, E.bot, E.oz], [E.ox, E.top, E.oz], [E.ix, E.top, E.iz], 0.9);   // Stirnseiten
    };
    for (const sd of [-1, 1]) {
      let run = []; const flush = () => { if (run.length > 1) emit(run); run = []; };
      for (let k = 0; k < d.P.length - 1; k++) for (const t of [0, 0.5]) {
        const a = d.P[k], e = d.P[k + 1], ex = e[0] - a[0], ez = e[1] - a[1], l = Math.hypot(ex, ez) || 1, nx = -ez / l * sd, nz = ex / l * sd, cx = a[0] + ex * t, cz = a[1] + ez * t, F = d.F[k] + (d.F[k + 1] - d.F[k]) * t;
        const gx = cx + nx * d.wb, gz = cz + nz * d.wb, qr = Math.abs((gx - d.x) * d.hz - (gz - d.z) * d.hx), deep = uncut(gx, gz) - F;
        if (qr >= d.wallQ || deep < 0.05) { flush(); continue; }
        const ix = cx + nx * (d.wb - d.walls), iz = cz + nz * (d.wb - d.walls), ox = cx + nx * (d.wb + 0.4), oz = cz + nz * (d.wb + 0.4);
        run.push({ ix, iz, ox, oz, bot: F - 0.3, top: Math.max(uncut(gx, gz), uncut(ox, oz)) + 0.1 });
        playerBlockers.push({ x: cx + nx * (d.wb - d.walls + 0.4), z: cz + nz * (d.wb - d.walls + 0.4), r: 1.0 });   // Mobilmitte bleibt 0,6 m vor der Mauer
      }
      flush();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const wm = new THREE.Mesh(g, lambert(0xffffff, { vertexColors: true, side: THREE.DoubleSide })); wm.name = 'unterfuehrung-mauern'; scene.add(wm); colliders = null;
  }
  for (const b of _fine) {
    const NG = gAxis.length, GP = gg.attributes.position, n = Math.round((b[1] - b[0]) / 0.5), m = Math.round((b[3] - b[2]) / 0.5), pos = [], uv = [], idx = []; let lo = Infinity;
    for (let q = 0; q <= m; q++) for (let a = 0; a <= n; a++) { const x = b[0] + (b[1] - b[0]) * a / n, z = b[2] + (b[3] - b[2]) * q / m, y = heightAt(x, z); lo = Math.min(lo, y); pos.push(x, y, z); uv.push((x + 220) / 440, 1 - (z + 220) / 440); }
    for (let j = b.j0 + 1; j <= b.j1; j++) for (let i = b.i0 + 1; i <= b.i1; i++) GP.setY(j * NG + i, lo - 2);
    GP.needsUpdate = true;   // Normalen des groben Bodens bleiben (sonst kippen die Randpunkte zur Grube hin und zeichnen einen dunklen Saum)
    for (let q = 0; q < m; q++) for (let a = 0; a < n; a++) { const k = q * (n + 1) + a; for (const t of [[k, k + n + 1, k + 1], [k + 1, k + n + 1, k + n + 2]]) if (!b.skip?.(t.map((v) => [pos[v * 3], pos[v * 3 + 2]]))) idx.push(...t); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // am Rand die Normalen des groben Bodens übernehmen (gleiche Helligkeit beiderseits der Naht)
    const GN = gg.attributes.normal, FN = g.attributes.normal, va = new THREE.Vector3(), vc = new THREE.Vector3(), vt = new THREE.Vector3();
    const cellOf = (v) => { let i = 0; while (i < NG - 2 && gAxis[i + 1] <= v) i++; return [i, (v - gAxis[i]) / (gAxis[i + 1] - gAxis[i])]; };
    for (let k = 0; k < FN.count; k++) {
      const x = pos[k * 3], z = pos[k * 3 + 2], d = Math.min(x - b[0], b[1] - x, z - b[2], b[3] - z); if (d >= SEAM) continue;
      const [i, tx] = cellOf(x), [j, tz] = cellOf(z); vc.set(0, 0, 0);
      for (const [di, dj, w] of [[0, 0, (1 - tx) * (1 - tz)], [1, 0, tx * (1 - tz)], [0, 1, (1 - tx) * tz], [1, 1, tx * tz]]) vc.addScaledVector(vt.fromBufferAttribute(GN, (j + dj) * NG + i + di), w);
      va.fromBufferAttribute(FN, k).lerp(vc.normalize(), 1 - smooth(0, SEAM, d)).normalize(); FN.setXYZ(k, va.x, va.y, va.z);
    }
    if(winter) b.snowGround={width:n+1,gp:g.attributes.position,gn:FN};
    const pm = new THREE.Mesh(g, ground.material); pm.name = 'einschnitt-boden'; pm.userData.noCast = true; scene.add(pm);   // wie das Gelände: kein Schatten auf sich selbst
  }
  if (kota && kick) {   // der Schlitten von der Wiese (jetzt Rentierweide) steht näher an der Hütte, jenseits des Wegs
    kick.move(features.kicksleds.indexOf(meadowSled), { ...PLAETZE.schiebeschlitten.kota }); colliders = null;
  }
  { // ---- Fasssauna (sauna.js) hinter dem ersten Iglu, zwischen den Bäumen, mit beleuchtetem Weg vom äußeren Ringweg; ganz zuletzt (ohne rng()) ----
    const loop = village.place.loop || [], G = meshH || heightAt;
    const far = (list, x, z, d) => list.every((p) => !((p.r ?? 1) > 0) || Math.hypot((p.x ?? p[0]) - x, (p.z ?? p[1]) - z) >= (p.r || 0) + d);
    const site = structuredClone(PLAETZE.sauna);
    const solid = playerBlockers.filter((c) => !rockSpots.some((r) => r.x === c.x && r.z === c.z));
    if (site) {
      const way = curveWay(site.start, site.end, { s: 0.35 });
      const deco = (x, z, r) => far(loop, x, z, r + 0.9) && houseObstacles.every((h) => Math.hypot(h.x - x, h.z - z) >= r + 2.6) && far(lampSpots, x, z, r + 0.6) && far(treeObs, x, z, r + 0.3) && far(extraBlockers, x, z, r + 0.3) && far(solid, x, z, r + 0.2)
        && Math.hypot(x - site.x, z - site.z) > r + 2.5;
      ways.push(buildWay({ scene, heightAt: G, way, style: 'sauna', glowTex, playerBlockers, clearArea: (x, z, r) => clearArea(x, z, Math.min(r, 0.5)), free: deco }));   // nur was direkt im Weg steht
      for (let i = 1; i < way.pts.length; i++) pathSegs.push({ ax: way.pts[i - 1].x, az: way.pts[i - 1].z, bx: way.pts[i].x, bz: way.pts[i].z, hw: 0.95 });   // zählt für onPath
      const none = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const h of hollies) if (!h.gone && (onPath(h.x, h.z, h.r + 0.2) || Math.hypot(h.x - site.x, h.z - site.z) < h.r + 2.6)) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }
      for (const k of [2.0, 2.9]) { const x = site.x + site.fx * k, z = site.z + site.fz * k; if (far(treeObs, x, z, 1.4)) clearArea(x, z, 1.0); }   // Felsen vor dem Podest weg (Bäume bleiben)
      sauna = createSauna({ scene, site, things, figBlockers: blockers, player, audio, glowTex, softTex, reduced: REDUCED, onThing: (id, v) => opts.onThing?.(id, v),
        onFoot: () => mode === 'walk' && !indoor.on && !train.on && !np.active && !fly?.on });
      features.sauna = { ...sauna.place }; features.things.push({ x: site.x, z: site.z, label: '🧖 Sauna' });
      features.ways = ways.map((w) => w.way.pts); colliders = null;
    }
    // Der zweite Schiebeschlitten stand weit draußen: er rückt ans Dorf, gleich hinter den äußeren Ringweg neben der Sauna; die Kufen zeigen hinaus
    const far2 = kick ? features.kicksleds.findIndex((q) => q !== meadowSled && q.x > 0 && q.z > 0) : -1;
    if (far2 >= 0) {
      kick.move(far2, { ...PLAETZE.schiebeschlitten.sauna }); colliders = null;
    }
  }
  // Bahnübergang eines Wegs (erste Querung bis Wegmeter bis): Bohlen bündig mit den Schienen, beidseits ein Andreaskreuz
  function uebergang(way, bis, breit = 3, kreuz = breit / 2 + 0.4) {
    const T = trainSite.path;
    let cs = 0, best = 1e9; for (let d = 0; d <= bis; d += 0.25) { const q = way.at(d), n = T.nearest(q.x, q.z); if (n.d < best) { best = n.d; cs = n.s; } }
    const p = T.at(cs), y = trainSite.Gat(cs), over = new THREE.Group(); over.position.set(p.x, y, p.z); over.rotation.y = Math.atan2(p.hx, p.hz); scene.add(over);   // lokal: z längs des Gleises, x quer
    const wood = lambert(0x7a5432), dark = lambert(0x2f3442), white = lambert(0xf4f6fb), red = lambert(0xc4262e);
    const add = (w, h, d, m, x, yy, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, yy, z); o.rotation.x = rx; over.add(o); };
    for (const [x, w] of [[-1.15, 0.6], [-0.45, 0.42], [0, 0.42], [0.45, 0.42], [1.15, 0.6]]) add(w, 0.13, breit, wood, x, 0.125, 0);
    over.updateMatrixWorld();
    for (const sd of [-1, 1]) {
      const x = sd * 2.5, z = -sd * kreuz;
      add(0.1, 2.0, 0.1, dark, x, 1.0, z);
      for (const rx of [0.8, -0.8]) { add(0.05, 0.17, 1.1, white, x + sd * 0.07, 1.7, z, rx); for (const e of [-0.42, 0.42]) add(0.055, 0.175, 0.24, red, x + sd * 0.075, 1.7 - Math.sin(rx) * e, z + Math.cos(rx) * e, rx); }
      add(0.16, 0.08, 0.16, white, x, 2.04, z);
      const q = over.localToWorld(new THREE.Vector3(x, 0, z)); playerBlockers.push({ x: q.x, z: q.z, r: 0.18 }); clearArea(q.x, q.z, 0.6);
    }
    mergeStatic(over);
  }
  { // ---- Weg zum Skigebiet: zweigt an der Gabelung ab, quert westlich vor der Lok das Gleis (Bahnübergang) und führt zum Schild am Hang (ohne rng()) ----
    const loop = village.place.loop || [], G = meshH || heightAt, T = trainSite.path;
    const way = skiWay;
    const far = (list, x, z, d) => list.every((p) => Math.hypot((p.x ?? p[0]) - x, (p.z ?? p[1]) - z) >= d);
    const sq = way.at(5), sx = sq.x - sq.nx * 1.4, sz = sq.z + sq.nz * 1.4;   // Platz für den Wegweiser am Abzweig: dort wächst nichts
    const deco = (x, z, r) => skiFree(x, z, r) && Math.hypot(sx - x, sz - z) >= r + 2 && T.nearest(x, z).d >= r + 1.8 && far(loop, x, z, r + 0.9) && houseObstacles.every((h) => Math.hypot(h.x - x, h.z - z) >= r + 2.6) && far(lampSpots, x, z, r + 0.6) && (!cabin || Math.hypot(cabin.place.x - x, cabin.place.z - z) >= r + 5);
    ways.push(buildWay({ scene, heightAt: G, way, style: 'ski', glowTex, playerBlockers, clearArea, free: deco }));
    for (let i = 1; i < way.pts.length; i++) pathSegs.push({ ax: way.pts[i - 1].x, az: way.pts[i - 1].z, bx: way.pts[i].x, bz: way.pts[i].z, hw: 0.95 });
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const h of hollies) if (!h.gone && onPath(h.x, h.z, h.r + 0.2)) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }
    const wood = lambert(0x7a5432), white = lambert(0xf4f6fb);
    uebergang(way, way.len);
    // Wegweiser am Abzweig
    { const x = sx, z = sz, g = new THREE.Group(); g.position.set(x, G(x, z), z); g.rotation.y = Math.atan2(-sq.tx, -sq.tz); scene.add(g);
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const t = c.getContext('2d'); t.fillStyle = '#2a3a6e'; t.fillRect(0, 0, 512, 128); t.strokeStyle = '#ffe9b0'; t.lineWidth = 8; t.strokeRect(6, 6, 500, 116); t.fillStyle = '#fff'; t.font = 'bold 60px Georgia, serif'; t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText('⛷️ Zum Skihang', 256, 68);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.5, 0.11), wood); post.position.y = 0.75; g.add(post);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: tex })); board.position.set(0, 1.35, 0.065); g.add(board);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.18), white); cap.position.y = 1.54; g.add(cap);
      playerBlockers.push({ x, z, r: 0.2 }); clearArea(x, z, 1.2); }
    features.ways = ways.map((w) => w.way.pts); features.skiWay = way.pts; colliders = null;
  }
  { // ---- Gletscherpfad (gletscher.js): vom Ende des Skiwegs außen um den Ostkamm hinauf zu Bach und Höhle (ohne rng()) ----
    const G = meshH || heightAt, far = (list, x, z, d) => list.every((p) => Math.hypot((p.x ?? p[0]) - x, (p.z ?? p[1]) - z) >= d);
    glacier = createGlacier({ scene, player, playerBlockers, ground: G, clearArea, puff, hearts: (p, n) => spawnHearts(p, n), audio, glowTex, things, keys, joy, focus: tpFocus, onThing: (id, v) => opts.onThing?.(id, v) });
    train.clearFirs((x, z, r) => glacier.blocked(x, z, r)); for (const c of treeObs.filter((c) => c.r > 0 && glacier.blocked(c.x, c.z, c.r))) clearArea(c.x, c.z, 0);
    for (const way of [glacier.wayA, glacier.wayA2, glacier.wayB, glacier.wayC]) {
      ways.push(buildWay({ scene, heightAt: G, way, style: 'glacier', glowTex, playerBlockers, clearArea, free: (x, z, r) => glacier.free(x, z, r) && skiFree(x, z, r) && far(lampSpots, x, z, r + 0.6), lampBack: way === glacier.wayA ? 8 : 0 }));   // keine Laterne direkt vor der Brückenrampe
      for (let i = 1; i < way.pts.length; i++) pathSegs.push({ ax: way.pts[i - 1].x, az: way.pts[i - 1].z, bx: way.pts[i].x, bz: way.pts[i].z, hw: 0.95 });
    }
    features.glacier = { ...glacier.place, way: glacier.wayA.pts.concat(glacier.wayA2.pts, glacier.wayB.pts, glacier.wayC.pts) }; features.things.push({ x: glacier.place.x, z: glacier.place.z, label: '🧊 Gletscherhöhle' }); colliders = null;
  }
  { // ---- Laternenweg zur Skisprungschanze (schanzenweg.js): am Ringweg im Osten los, über das Gleis, in einem Bogen zu Abstellplatz und Arena; dazu die Schneise der Gondel (ohne rng()) ----
    const G = meshH || heightAt, T = trainSite.path, plan = planSchanzenweg(), { way, breite, platz, abzweig } = plan, loop = village.place.loop || [], far = (list, x, z, d) => list.every((p) => Math.hypot((p.x ?? p[0]) - x, (p.z ?? p[1]) - z) >= d);
    const trail = Array.from({ length: Math.ceil(way.len / 1.2) + 1 }, (_, i) => way.at(i * 1.2)), steg = Array.from({ length: Math.ceil(abzweig.len / 1.2) + 1 }, (_, i) => abzweig.at(i * 1.2)), rail = (x, z) => { const n = T.nearest(x, z); return Math.abs(G(x, z) - trainSite.Gat(n.s)) > 3 ? 99 : n.d; };   // über dem Tunnel stört das Gleis nicht
    const g = ski.gondel.plan, weg = (x, z, r) => far(trail, x, z, r + breite / 2 + 2.6) === false || Math.abs(x - platz.x) < platz.b / 2 + 1 + r && Math.abs(z - platz.z) < platz.t / 2 + 1 + r || far(steg, x, z, r + 3.6) === false;
    const delta = (x, z) => { if (!_weg.on(x, z)) return 0; const w = _weg, h = rawHeight(x, z); _weg = null; const d = h - rawHeight(x, z); _weg = w; return d; };   // so viel hat die Trasse hier auf- oder abgetragen
    const seil = (x, z, r) => { const d = (x - g.ends[0].x) * g.ux + (z - g.ends[0].z) * g.uz, q = Math.abs((x - g.ends[0].x) * g.uz - (z - g.ends[0].z) * g.ux); return d > -9 && d < g.len + 9 && q < (d < 7 || d > g.len - 7 ? 5.5 : 3.6) + r; };
    const hit = (x, z, r) => weg(x, z, r) || seil(x, z, r) || Math.abs(delta(x, z)) > 0.15;
    ski.clearGrown(hit); train.clearFirs(hit); for (const q of trail) clearArea(q.x, q.z, breite / 2 + 2.6);
    for (const c of treeObs.filter((c) => c.r > 0 && (weg(c.x, c.z, c.r) || seil(c.x, c.z, c.r) || Math.abs(delta(c.x, c.z)) > 0.5))) clearArea(c.x, c.z, 0);
    { const m = new THREE.Matrix4(); for (const t of trees) { const { x, z } = t.position, d = delta(x, z); if (!d) continue; t.position.y += d; t.updateMatrix();   // Bäume in der Böschung stehen auf dem neuen Boden, samt Lichterkette
      for (let b = 0; b < bulbInst.count; b++) { if (bulbOwner[b] === t) { bulbInst.getMatrixAt(b, m); m.elements[13] += d; bulbInst.setMatrixAt(b, m); bulbInst.instanceMatrix.needsUpdate = true; } } } }
    for (const c of rockSpots.filter((c) => hit(c.x, c.z, c.r))) clearArea(c.x, c.z, 0.01);
    const none = new THREE.Matrix4().makeScale(0, 0, 0); for (const h of hollies) if (!h.gone && weg(h.x, h.z, h.r)) { h.gone = true; for (const [im, i] of h.parts) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } }
    const springer = ski.baueSprungbetrieb();   // die Springer (springer.js)
    zumSprung = createSchanzenweg({ scene, camera, player, meshH: G, fein: (x0, x1, z0, z1) => _fine.some((b) => x0 < b[1] && x1 > b[0] && z0 < b[3] && z1 > b[2]), glowTex, playerBlockers, rail, jump: ski.jump, springer, audio,
      free: (x, z, r) => far(loop, x, z, r + 1.1) && far(lampSpots, x, z, r + 0.8) && houseObstacles.every((h) => Math.hypot(h.x - x, h.z - z) >= r + 2.6) && far(features.things, x, z, r + 1.6) && far(ways.flatMap((w) => w.way.pts), x, z, r + 1.2) });
    for (const q of platz.mobile) zumSprung.fern.push(addSnowmobile(platz.x + 0.1, q.z, Math.PI / 2, false, q).g);   // auf dem Abstellplatz, Nase zum Weg; ein Platz bleibt frei
    uebergang(way, 60, 6.4, 5.4);
    ways.push({ way, update() {}, info: () => ({ style: 'schanze', len: way.len, pts: way.pts, items: zumSprung.lamps.length }) });
    for (let i = 1; i < way.pts.length; i++) pathSegs.push({ ax: way.pts[i - 1].x, az: way.pts[i - 1].z, bx: way.pts[i].x, bz: way.pts[i].z, hw: breite / 2 });
    features.ways = [...(features.ways || []), way.pts]; features.schanze = zumSprung.place; features.things.push(...ski.gondel.spots.map((q, i) => ({ x: q.x, z: q.z, label: i ? '🚠 Zum Gipfel' : '🚠 Zur Skisprungschanze' }))); colliders = null;
  }
  { // Gras wurde gewürfelt, bevor Wege und Trassen den Boden umgeformt haben: jetzt jedes Büschel auf die gezeichnete Oberfläche setzen. Der Schneehügel am Fuß (Rand bei -0,165) liegt rundum auf, talseitig steckt er im Boden; auf dem Laternenweg wächst nichts
    const G = meshH || heightAt, m = new THREE.Matrix4(), v = new THREE.Vector3(), none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < grassMesh.count; i++) {
      grassMesh.getMatrixAt(i, m); const e = m.elements; if (!e[0] && !e[1] && !e[2]) continue; if (zumSprung.onWay(e[12], e[14])) { grassMesh.setMatrixAt(i, none); continue; }
      let d = -1e9; for (let k = 0; k < 6; k++) { v.set(Math.cos(k * 1.047) * 0.085, -0.165, Math.sin(k * 1.047) * 0.085).applyMatrix4(m); d = Math.max(d, v.y - G(v.x, v.z)); }
      if (d > 0.01 || d < -0.05) { e[13] -= d; grassMesh.setMatrixAt(i, m); }
    }
    grassMesh.instanceMatrix.needsUpdate = true;
  }
  { // Jetzt stehen alle Wege: Steine am Rand der neuen Wege (Kota, Sauna) und Bäume auf der Rodel-Fahrlinie räumen
    train.clearFirs((x, z, r) => ways.some(({ way }) => way.pts.some((p, i) => { const q = way.pts[i + 1] || p, dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p.x - dx * t, z - p.z - dz * t) < r + 1; })));
    colliders = null;
    { const m = trainSite.tun.world(0, 0), steep = (x, z) => { const y = heightAt(x, z); return [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => Math.abs(heightAt(x + dx, z + dz) - y) > 0.9); };
      train.clearFirs((x, z) => Math.hypot(x - m.x, z - m.z) < 44 && steep(x, z));
      for (const c of treeObs.filter((c) => c.r > 0 && Math.hypot(c.x - m.x, c.z - m.z) < 44 && steep(c.x, c.z))) clearArea(c.x, c.z, 0); }
    for (const c of rockSpots.filter((c) => onPath(c.x, c.z, c.r + 0.5))) clearArea(c.x, c.z, 0.01);
    const L = sled.lane, inLane = (c) => { const t = (c.x - L.x) * L.ux + (c.z - L.z) * L.uz; return t > -5 && t < L.L - 41 && Math.abs((c.z - L.z) * L.ux - (c.x - L.x) * L.uz) < c.r + 1.5; };
    for (const c of treeObs.filter((c) => c.r > 0 && inLane(c))) clearArea(c.x, c.z, 0);
  }
  { // ---- Rentierherde im Umland (herd.js): auf der Wiese neben der Kota; ganz zuletzt, wenn auch Kota, ihr Weg und die Sauna stehen (ohne rng()) ----
    const loop = village.place.loop || [], lines = ways.map((w) => w.way.pts).concat(village.place.cribWay ? [village.place.cribWay] : []), L = sled.lane, v = village.info();
    const far = (list, x, z, d) => list.every((p) => Math.hypot((p.x ?? p[0]) - x, (p.z ?? p[1]) - z) >= (p.r || 0) + d);
    const homes = v.foxes.map((a) => ({ x: a.x, z: a.z, r: 9 })).concat(v.squirrels.map((a) => ({ x: a.x, z: a.z, r: 6 })), cabin ? [{ x: cabin.place.x, z: cabin.place.z, r: 7 }] : [], [{ x: ride.g.position.x, z: ride.g.position.z, r: 6 }]);
    const spots = things.filter((t) => t.r > 0 && t.x < 1e4).map((t) => ({ x: t.x, z: t.z }));
    const ground = meshH || heightAt;
    const free = (x, z, m) => {
      if (skiMask(x, z) > 0.02 || skiSite.inside(x, z) || waveAt(x, z) > 0.02 || pondSd(x, z) < m + 2 || onPath(x, z, m) || !snowArena.free(x, z, m) || !bakeSite.free(x, z) || !trainSite.free(x, z) || !raceSite.free(x, z, m + 2)) return false;
      if (L && (x - L.x) * L.ux + (z - L.z) * L.uz > -8 && (x - L.x) * L.ux + (z - L.z) * L.uz < L.L && Math.abs((z - L.z) * L.ux - (x - L.x) * L.uz) < L.edge + m + 1) return false;
      if (!far(treeObs, x, z, m) || !far(rockSpots, x, z, m) || !far(playerBlockers, x, z, m) || !far(blockers, x, z, m) || !far(extraBlockers, x, z, m) || !far(houseObstacles, x, z, m + 3.5) || !far(homes, x, z, m) || !far(spots, x, z, m + 2.5)) return false;
      if (!far(train.feature.pts, x, z, m + 5) || !far(loop, x, z, m + 2) || !lines.every((l) => far(l, x, z, m + 1.5))) return false;
      const y = ground(x, z); return Math.abs(ground(x + 1, z) - y) < 0.4 && Math.abs(ground(x, z + 1) - y) < 0.4;
    };
    herd = createHerd({ scene, camera, player, things, site: { ...PLAETZE.herde }, free, ground, audio, say, hearts: (p, n) => spawnHearts(p, n), puff, focus: tpFocus, onThing: (id, val) => opts.onThing?.(id, val), mode: () => (fly?.on ? 'fly' : mode) });   // im Sattel: die Herde sieht keinen Fußgänger
    features.herd = { x: herd.site.x, z: herd.site.z }; pickables.push(...herd.pick);
    graukatze = cabin && createGraukatze({ scene, camera, player, things, place: cabin.place, solidAt, ground, audio, say, hearts: (p, n) => spawnHearts(p, n), focus: tpFocus, inHouse: () => cabin.here, onFoot: () => mode === 'walk' && !indoor.on && !fly?.on && !sled.on });
    if (graukatze) pickables.push(graukatze.g);
  }
  // ---- Schneeschuhwanderer: Runde abseits der Wege zwischen Dorfrand und Gleis (ohne rng()) ----
  schneeschuh = createSchneeschuh({
    scene, camera, player, say, audio, heightAt: meshH || heightAt, glowTex, clearArea, reduced: REDUCED, vehicle: () => (sm.on && !sm.env ? sm : null),
    awake: () => mode === 'walk' && !uiBlocked() && !np.active && !train.on && !indoor.on && !fly.on && !ski?.busy,
  });
  pickables.push(...schneeschuh.pick);
  // ---- Grüße aus dem Norden: vor Heiligabend meldet sich jeden zweiten Tag jemand vom Nordpol auf dem mittleren Ringweg ----
  greet = createGreetings({
    scene, things, player, camera, say, audio, heightAt, ringOff, glowTex, onThing: (id, v) => opts.onThing?.(id, v), mode: () => mode, seen: opts.progress?.greetings,
    awake: () => !uiBlocked() && !np.active && !train.on && !indoor.on && !fly.on && !ski?.busy && !carve?.on && !chimes?.on && !cans?.on,
    free: (x, z, r) => !playerBlockers.concat(blockers).some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r) && !(r > 0.5 && things.some((t) => t.x < 1e4 && t.r > 0 && Math.hypot(t.x - x, t.z - z) < 2.4 + r)) && !lampSpots.some((l) => Math.hypot(l.x - x, l.z - z) < 0.5 + r) && pondSd(x, z) > 0.8 + r,
  });
  greet.setDay(LK.upTo);
  const callSleigh = () => { nextSleigh = clock.elapsedTime; };
  // getPlayer: in der Backstube zählt die Haustür draußen (gemerkte Position, Karte, Wegweiser) – nie Raumkoordinaten
  // Tierfährten (Hase, Fuchs) quer über die freien Flächen; nur Abdrücke, eigener Zufall
  { const rnd = mulberry32(4242), G = meshH, prints = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x232b55, transparent: true, opacity: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 1600), o = new THREE.Object3D(); let n = 0;
    const open = (x, z) => !onPath(x, z, 0.5) && pondSd(x, z) > 0.8 && Math.hypot(x, z) > 12 && !houseObstacles.some((h) => Math.hypot(h.x - x, h.z - z) < 3.4) && !treeObs.concat(playerBlockers, extraBlockers).some((c) => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + 0.2) && !(skiMask(x, z) > 0.02);
    for (let t = 0; t < 260 && n < 1560; t++) {
      let x = (rnd() - 0.5) * 140, z = (rnd() - 0.5) * 140, a = rnd() * 6.283; const hare = rnd() < 0.5, len = 18 + rnd() * 30;
      if (!open(x, z)) continue;
      for (let k = 0; k < len && n < 1596; k++) {
        a += (rnd() - 0.5) * 0.35; const step = hare ? 0.62 : 0.32; x += Math.cos(a) * step; z += Math.sin(a) * step; if (!open(x, z)) break;
        const put = (side, back, w, l) => { const px = x + Math.cos(a) * back - Math.sin(a) * side, pz = z + Math.sin(a) * back + Math.cos(a) * side; o.position.set(px, G(px, pz) + 0.015, pz); o.rotation.y = -a + Math.PI / 2; o.scale.set(w, 1, l); o.updateMatrix(); prints.setMatrixAt(n++, o.matrix); };
        if (hare) { put(-0.08, 0.1, 0.045, 0.11); put(0.08, 0.1, 0.045, 0.11); put(0, -0.06, 0.035, 0.045); put(0.02, -0.15, 0.035, 0.045); } else put(k % 2 ? 0.06 : -0.06, 0, 0.04, 0.052);
      }
    }
    prints.count = n; prints.userData.noCast = true; prints.renderOrder = 1; scene.add(oldSurface(prints)); }
  if (dorf) {
    // Auch nach dem Zusammenfassen von Marktständen und Schildern bleiben
    // deren aufgesetzte Bodenhäufchen dem Original vorbehalten.
    scene.traverse(o => { if (o.userData.snowHeap) oldSurface(o); });
    const fixed = playerBlockers.filter(p => p !== sign.block && p.r > 0 && !p.gone);
    const clearance = (x, z) => fixed.reduce((d, p) => Math.min(d, Math.hypot(x - p.x, z - p.z) - p.r), pondSd(x, z));
    for (let i = 1; i < ROADS.length; i++) dorf.connect(ROADS[i - 1], ROADS[i], clearance);
    for (const w of ways) if(w.paved) dorf.paveWay(w.way,w.width);
    for (const w of ways) if(!w.paved) for (let i = 1; i < w.way.pts.length; i++) {
      const a = w.way.pts[i - 1], b = w.way.pts[i];
      if (Math.min(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z)) < 36 && w.way !== zumSprung?.way) dorf.strip(a, b, .92);
    }
    const churchFront = church.place.door;
    dorf.approach(churchFront, 27, 1.15);
    dorf.apron(churchFront, 1.45);
    dorf.connectTrail(zumSprung.way);
    const structures = [...extraBlockers, ...fixed.filter(p =>
      !rockSpots.some(r => r.x===p.x && r.z===p.z) && !treeObs.some(t => t.x===p.x && t.z===p.z)),
      {...curling.stand,r:1.55}, {...curling.at(-rinkS.r,0),r:1.2}, {...skateBench,r:1.4}];
    const { mesh, lift, cull } = landscapeSnow({
      plan: dorf, base: meshH, fine: _fine.concat(_pads.map(p => p.box)),
      material: winter.snow(groundMaterial(-1), true), reduced: new URLSearchParams(location.search).has('low'),
      trail: snowTrail(zumSprung.plan), shore: pondSd, ways, trainSite, raceSite, raceWidth: HALF,
      snowRuns, skiSite, snowArena, bakeSite, bonfire: sonn?.place, pads: _pads, trees: treeObs.concat(zumSprung.snowTrees),
      rocks: rockSpots, structures, groundNormals: gg.attributes.normal, groundPositions: gg.attributes.position
    });
    const stone = new THREE.MeshLambertMaterial({ vertexColors: true });
    stone.onBeforeCompile = shader => {
      shader.uniforms.uWinter = winter.amount;
      shader.fragmentShader = 'uniform float uWinter;\n' + shader.fragmentShader;
      winter.roadLight(shader);
      winter.snowTint(shader);
      shader.vertexShader = 'attribute float pavingFrost; varying float vPavingFrost;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvPavingFrost = pavingFrost;');
      shader.fragmentShader = 'varying float vPavingFrost;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float dust = flakes(vTrail);
        vec3 dustColor = vec3(.87,.86,.92) * uPowderTint*uPowderLight.x * (1.+.82*dust*uPowderLight.w);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.+.66*dust), dustColor, vPavingFrost*.60);
      `);
    };
    stone.customProgramCacheKey = () => 'dorfpflaster';
    const paving = dorfPflaster(dorf, meshH, stone);
    cullSnow=cull;
    scene.add(mesh, paving);
    winter.swap(null, mesh);
    winter.swap(null, paving);
    villageLift = (x, z, ground) => {
      const h=lift(x,z,ground), paving=dorf.pavingWeight(x,z);
      if(!paving) return h;
      return Math.max(h,.065*(1-smooth(-.39,.03,dorf.distance(x,z)))*paving);
    };

    // Die Geschenke erben Maßstab und Höhe des Baums, lift liefert Weltmaße.
    const treeBase = lift(0, 0);
    for (const { position: p } of festiveGifts) {
      p.y = (lift(p.x * xmas.scale.x, p.z * xmas.scale.z) - treeBase) / xmas.scale.y;
    }
    const { group, block, thing } = sign;
    const lampsMoved = [];
    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i], entry = lampSpots[i];
      const original = { x: lamp.position.x, z: lamp.position.z };
      let p = original;
      if (dorf.distance(p.x, p.z) < .75) {
        const choices = [];
        for (let r = .25; r <= 2.5; r += .25) for (let j = 0; j < 20; j++) {
          const a = j * Math.PI / 10, x = p.x + r * Math.cos(a), z = p.z + r * Math.sin(a);
          if (dorf.distance(x, z) > .89 && dorf.houseDistance(x, z) > .87 && clearance(x, z) > .76) choices.push({ x, z });
        }
        p = choices[0] || original;
        if (p !== original) lampsMoved.push({ from: original, to: p });
      }
      lamp.userData.villagePosition = p;
      winter.swap(lamp.userData.flicker.pool, null);
      const blocker = { ...original, r: 0 };
      playerBlockers.push(blocker);
      winter.onStyle(modern => {
        const q = modern ? p : original;
        lamp.position.set(q.x, modern ? lift(q.x, q.z) : 0, q.z);
        Object.assign(entry, q);
        Object.assign(blocker, q, { r: modern ? .52 : 0 });
        lampAt = null;
        colliders = null;
      });
    }
    dorf.lampsMoved = lampsMoved;
    const signMarker = features.things.find(p => p.label === thing.label);
    const home = { x: group.position.x, z: group.position.z };
    const candidates = [];
    for (const r of [11.4, 12, 12.6, 13.2]) for (let i = 0; i < 144; i++) {
      const a = i * Math.PI / 72, x = r * Math.cos(a), z = r * Math.sin(a);
      if (dorf.distance(x, z) > 1.88 && dorf.houseDistance(x, z) > 1.85 && clearance(x, z) > 1.85 &&
          lampSpots.every(p => Math.hypot(x - p.x, z - p.z) > 2.25)) candidates.push({ x, z });
    }
    const moved = candidates.sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0] || home;
    winter.onStyle(modern => {
      const p = modern ? moved : home;
      group.position.set(p.x, modern ? lift(p.x, p.z) : 0, p.z);
      group.lookAt(0, group.position.y, 0);
      for (const entry of [block, thing, signMarker]) if (entry) Object.assign(entry, p);
      block.r = modern ? 1.65 : 1.4;
      xmas.position.y = modern ? treeBase : 0;
    });
  }
  compare = winter?.setup({ scene, lamps, glowTex, rocks:rockInst.rock, trees, peaks, mountains: berge, meshH, dome, ambient, moonLight, houses, snowPts });
  return { ready, dorfwegePhoto: dorf && (() => {
    const position = camera.position.clone(), rotation = camera.quaternion.clone();
    camera.position.set(0, 77, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    draw();
    const image = canvas.toDataURL('image/jpeg', .92);
    camera.up.set(0, 1, 0);
    camera.position.copy(position);
    camera.quaternion.copy(rotation);
    return image;
  }), dorfwegeAudit: dorf && (() => {
    const cells = [], cell = .5, radius = 35, n = radius * 2 / cell + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * cell - radius, z = j * cell - radius;
      cells.push(dorf.distance(x, z) > .03 ? 0 : solidAt(x, z) ? 2 : 1);
    }
    const entrances = dorf.doors.map((door, i) => {
      const h = houses[i + 1], p = h.position, r = Math.hypot(p.x, p.z);
      const x = door.x - p.x / r * 1.23, z = door.z - p.z / r * 1.23;
      const oldX = player.x, oldZ = player.z;
      player.x = x; player.z = z;
      const inReach = beforeDoor(i + 1);
      player.x = oldX; player.z = oldZ;
      return { x, z, clear: !solidAt(x, z), snow: dorf.distance(x, z) < 0, inReach };
    });
    return { cells, cell, radius, n, entrances, roads: ROADS, village: village.info(), lamps: lampSpots, sign: sign.group.position.toArray() };
  }), dorfwegeInfo: () => dorf && ({ doors: dorf.doors, crossings: dorf.crossings, previousCrossings: spokeList, lampsMoved: dorf.lampsMoved, sign: sign.group.position.toArray() }), surfaceInfo: () => { const k = [0, 0, 0, 0]; houses[1].traverse((o) => { const a = o.geometry?.attributes.aSf; if (a) for (let i = 0; i < a.count; i++) k[Math.floor(a.getW(i) / 1000)]++; }); return k; },   // Ecken je Oberfläche (glatt, Schnee, Holz, gestrichen), für Tests
    fireInfo: () => ({ boost: fire.boost, toss: fire.toss, light: fire.light.intensity }), setDoorStates, focusDoor, shakeDoor, controls, screenPos, figurePos, features, lookAtPoint, setGraphics, getGraphics: () => gfx, gfxMeasure: (fps, cpu, wait) => { measured(fps, performance.now(), cpu); if (!wait) prep.finish(); return perf.level; }, contactInfo: () => ({ n: contacts.mesh.geometry.index ? contacts.mesh.geometry.index.count / 6 : 0, on: contacts.mesh.visible }), forestInfo, shadowInfo: () => { const pm = npMoon(), point = fire.light.castShadow, lampLit = lampLights.filter((l) => l.visible && l.intensity > 0).length; let c = 0, r = 0; scene.traverse((o) => { if (o.castShadow) c++; if (o.receiveShadow) r++; }); return { mist: lv.mist, mistOn: mist.mesh.visible && mist.mesh.geometry.drawRange.count > 0, mistPlaza: mist.density(0, 0), level: perf.level, lamps: lv.lamps, ao: gtao.enabled, pole: !!pm?.castShadow, room: !!roomLamp?.castShadow, half: moonLight.shadow.camera.right, point, lampLit, on: shadowsOn, light: moonLight.castShadow, cast: c, recv: r, map: !!moonLight.shadow.map }; }, callSleigh, sleighPos: () => sleigh.position.clone(), skySleigh: () => sleigh.visible,
    debug: () => ({ snow: snowmanBuild.stage, jy: player.jy, balls: balls.filter((b) => b.visible).length, angels: angelMeshes.length, lay: player.lay }), owlPos: () => owlFig.g.position.clone(), rabbitXZ: (i) => ({ x: rabbits[i].g.position.x, z: rabbits[i].g.position.z }), birdPos: (i) => birds[i].g.position.clone(), blizzard: () => { weather.next = 0; }, moonPhase: () => ({ phase, name: phaseName }), weatherNow: () => ({ cur: weather.cur, storm: weather.storm, base: weather.base }), photo, startSled, stopSled: () => { sled.on = false; }, sledOn: () => sled.on, startSkate, stopSkate, skateOn: () => skate.on, backflip, startFishing, stopFishing, fishInfo: () => ({ on: fish.on, phase: fish.phase, t: fish.t, catches: fish.catches, stand: fish.stand, hole, bucket: fish.bucket, lastId: fish.lastId, pileIds: fish.pile.map((m) => m.userData.catchId), pileNames: fish.pile.map((m) => m.name), pileModels: fish.pile.map((m) => !!(catchTpl && catchTpl.getObjectByName(m.name))), catchIds: CATCH.map((c) => c.id) }), forceCatch: (id) => { fish.force = id; }, forceBite: () => { if (fish.on) { fish.phase = 'wait'; fish.t = 0; } },
    setDay,   // Kalendertag und Freischaltung (einziger Einstieg für datumsabhängige Dinge der Welt): setDay(iso, { upTo, days })
    setCabinMap: (fn) => cabin?.setMapPainter(fn),
    greetMark: () => greet?.mark() || null, greetCount: () => greet?.count | 0, greetInfo: () => greet?.info(), greetSkip: () => greet?.skipWait(),
    cribToday: () => (shut('krippe') ? null : cribNews(LK.upTo - 1, LK.upTo)[0] || null),
    isOpen: (k) => !shut(k), unlocks: () => ({ iso: LK.iso, upTo: LK.upTo, days: { ...LK.days }, open: { ...LK.open } }),
    lockInfo: () => ({ open: { ...LK.open }, signs: lockSigns.map((sg) => { const p = sg.holder.getWorldPosition(new THREE.Vector3()), n = sg.holder.getWorldDirection(new THREE.Vector3()); return { key: sg.key, visible: sg.holder.visible, day: sg.day, x: p.x, y: p.y, z: p.z, nx: n.x, nz: n.z, thing: { x: sg.thing.x, z: sg.thing.z, r: sg.thing.r, label: sg.thing.label } }; }),
      mods: { curling: curl.locked, snowfight: snow.locked, bakery: bake.locked, train: train.locked, nordpol: !np.open }, bag: !document.getElementById('bk-bag').hidden,
      skates: skateBench.kit.visible, fishing: fish.g.visible, sleigh: ride.g.visible, grove: [grove.signG, grove.blockG, grove.rackG, grove.table.g].map((g) => g.visible), near: nearT ? nearT.label : null,
      things: things.filter((t) => t.lock && !t.gone && t.r > 0 && t.x < 1e4).map((t) => ({ lock: t.lock, label: t.label, off: thingOff(t) })) }),
    dosenInfo: () => cans.info(), dosenStart: () => cans.start(), dosenStop: () => cans.stop(), dosenThrow: (x, y) => cans.throwAt(x, y),
    glockenInfo: () => chimes.info(), glockenStart: () => chimes.start(), glockenStop: () => chimes.stop(), glockenTap: (i) => chimes.tap(i),
    drunkInfo: drunk.info, drunkSkip: drunk.skip,
    griesgramInfo: griesgram.info, griesgramNow: griesgram.trigger, griesgramSkip: griesgram.skip,
    saunaInfo: () => sauna?.info() || null, saunaAufguss: () => sauna?.aufguss() || false,   // Fasssauna (Tests)
    lostInfo: () => lost.info(), lostDrop:(x, z) => lost.drop(x, z), lostChance: (p) => lost.setChance(p),   // für Tests
    villageInfo: () => village.info(), villageStep: (s) => village.step(s), graukatze: () => graukatze,
    lanternMark: () => lantern.mark(), lanternInfo: () => lantern.info(), lanternStart: () => lantern.start(), lanternStep: (s) => lantern.step(s), lanternNext: (s) => lantern.setNext(s),   // Laternenumzug (Karte, Tests)
    herd, herdInfo: () => herd.info(), herdStep: (s) => herd.step(s),
    schneeschuh: () => schneeschuh,   // Schneeschuhwanderer (Tests, Konsole)
    fly, flyInfo: () => ({ ...fly.info(), mug: mug.carry, hand: mug.hand.visible, offer: mug.offer?.label, sleigh: sleigh.visible, rideAway: ride.away || 0, near: nearT ? nearT.label : null,
      mounts: mounts().map((m) => { const p = m.g.getWorldPosition(new THREE.Vector3()); return { name: m.name, x: p.x, y: p.y, z: p.z, ok: m.ok() && !fly.busy(m.g), label: m.thing.label, gone: !!m.thing.gone }; }) }),
    flyMug: (on = true) => { mug.carry = !!on; }, flyLook: (dyaw, pitch) => { player.yaw += dyaw; player.pitch = pitch; }, flyGive: (i) => giveMug(mounts()[i]),   // für Tests
    npInfo: () => np.info(), npAct: (k, v) => np.act(k, v), npSpeed: (k) => { np.speed = Math.max(1, Math.round(k)); }, ringBell: () => np.ring(),
    trainInfo: () => train.info(), trainAct: (k, v) => train.act(k, v), trainSpeed: (k) => { train.speed = Math.max(1, Math.round(k)); }, trainEnvelope: (h) => train.envelope(h), trainScreen: (x, y, z) => train.screen(x, y, z), trainPos: () => train.pos(), trainEnsure: () => train.ensure(), trainBoard: () => train.boardInfo(),
    decorInfo: () => ({ lamps: lampSpots, hollies: hollies.map((h) => ({ x: +h.x.toFixed(2), z: +h.z.toFixed(2), r: +h.r.toFixed(2), gone: !!h.gone })), owl: owlFig.g.position.clone(), rocks: rockSpots.map((c) => ({ x: +c.x.toFixed(2), z: +c.z.toFixed(2), r: +c.r.toFixed(2), stump: !!c.stump })) }), waysInfo: () => ways.map((w) => w.info()), cabinInfo: () => cabin?.info() || null, churchInfo: () => church?.info() || null, churchDoor: () => church?.toggleDoor(), churchClimb: () => church?.climb(), churchOrgan: () => church?.organ, cabinEnsure: () => cabin.ensure(), cabinEnter: () => cabin.enter(), cabinExit: (q) => cabin.exit(q), cabinAct: (k) => cabin.act(k), cabinHere: () => !!cabin?.here, cabinAt: (x, z, yaw, pitch, up) => cabin.at(x, z, yaw, pitch, up), cabinPlace: () => cabin?.place, cabinHouse: () => cabin?.house,
    npHallInfo: () => npHall?.info() || null, npHallExit: (q) => npHall.exit(q), hallInfo: () => hall?.info() || null, hallEnter: () => hall.enter(), hallExit: (q) => hall.exit(q), hallAt: (x, z, yaw, pitch) => hall.at(x, z, yaw, pitch),
    cafeInfo: () => cafeIn?.info() || null, cafeEnter: () => cafeIn.enter(), cafeExit: (q) => cafeIn.exit(q), cafeAct: (k) => cafeIn.act(k), ladenInfo: () => laden.info(), ladenEnter: () => laden.enter(), ladenExit: (q) => laden.exit(q), ladenAct: (k) => laden.act(k), ladenAt: (x, z, yaw, pitch) => laden.at(x, z, yaw, pitch), sonnwendInfo: () => sonn?.info(), sonnwendAct: (k) => sonn?.act(k), sonnwendHints: () => sonn?.hints() || [], ladenGoto: (x, z) => laden.goto(x, z), cafeAt: (x, z, yaw, pitch) => cafeIn.at(x, z, yaw, pitch), cafePlace: () => cafeIn?.place, cafeReset: () => cafeIn?.reset(),
    booksInfo: () => books?.info() || null, booksEnter: () => books.enter(), booksExit: (q) => books.exit(q), booksAct: (k) => books.act(k), booksAt: (x, z, yaw, pitch) => books.at(x, z, yaw, pitch), booksPlace: () => books?.place,
    bakeryInfo: () => bake.info(), bakeryEnter: () => bake.enter(), bakeryExit: (q) => bake.exit(q), bakeryAct: (k, v) => bake.act(k, v), bakeryAt: (x, z, yaw) => bake.at(x, z, yaw), bakeryScreen: (w, i) => bake.screen(w, i), bakerySpeed: (k) => { bake.speed = Math.max(1, Math.round(k)); }, bakeryReset: () => bake.reset(),
    snowfightInfo: () => snow.info(), snowfightStart: () => snow.start(), snowfightStop: () => snow.stop(), snowfightAI: (v) => snow.setAI(v), snowfightForce: (i, s, lob) => snow.force(i, s, lob), snowfightEnemyThrow: (i) => snow.enemyThrow(i), snowfightSpeed: (k) => snow.setSpeed(k), snowfightStep: (dt) => snow.step(dt), snowfightGod: (v) => snow.setGod(v), snowfightLeft: (s) => snow.setLeft(s), snowfightAt: (u, v) => snow.at(u, v),
    treeSpots: () => treeObs.filter((t) => t.r > 0).map((t) => ({ ...t })),
    carveInfo: () => carve.info(), carveStart: () => carve.start(), carveStop: () => carve.stop(), carveChoose: (id) => carve.choose(id), carveHit: () => carve.hit(),
    curlingInfo: () => curl.info(), curlingStart: () => curl.start(), curlingStop: () => curl.stop(), curlingThrow: (p, a) => curl.throwNow(p, a), curlingPlace: (t, i, s, q) => curl.place(t, i, s, q), curlingSpeed: (k) => curl.setSpeed(k), curlingLevel: (i) => curl.chooseLevel(i),
    auroraForce: (i) => aurora.force(i), auroraSkip: (sec) => aurora.skip(sec), auroraInfo: () => aurora.info(), auroraNorth: (a) => aurora.setNorth(a), auroraBlur: (v) => aurora.setBlur(v),
    simTime: () => simT, skyInfo: () => { const pr = shootHead.visible ? shootHead.position.clone().project(camera) : null; return { catalog: CONSTELLATIONS.map((c) => c[0]), constellations: [...sky.names], stars: sky.stars, lines: sky.lines, polaris: sky.polaris, minY: sky.minY, centers: sky.centers, alpha: sky.alpha, north: sky.north.toArray(), shooting: shoot.t >= 0, shots: shoot.n, head: shootHead.visible ? shootHead.position.toArray() : null, headOnScreen: !!pr && Math.abs(pr.x) < 1 && Math.abs(pr.y) < 1 && pr.z < 1, headOpacity: shootHead.material.opacity }; }, forceShootingStar: () => { if (shoot.t < 0) launchShoot(); }, rideSkipTo: (m) => { ride.s = m; }, startRide, hopOffRide, petInfo: () => ({ count: ride.petN, nodding: ride.pet.some((p) => p.nod), heads: ride.pet.map((p) => p.head.rotation.x), pos: ride.pet.map((p) => p.head.getWorldPosition(new THREE.Vector3()).toArray()), things: ride.pet.map((p) => ({ x: p.thing.x, z: p.thing.z, label: p.thing.label })) }), rideInfo: () => ({ on: ride.on, active: ride.active, s: ride.s, len: ride.len, v: ride.v, x: ride.g.position.x, z: ride.g.position.z, h: ride.h }),
    spriteBatch: (v) => sprites.set(v), spriteBatches: () => sprites.info(),
    setLod: (d) => { lodDist = d; }, farHouses: () => Object.values(houses).filter((h) => h.userData.far).length, farForms: () => bundles.get(scene)?.info().reduce((s, b) => ({ ready: s.ready + b.low, used: s.used + b.far }), { ready: 0, used: 0 }),
    skiInfo: () => ski.info(), skiJump: () => ski.jump, heightAt, skiJumpStart: () => ski.startJump(), gondel: () => ski.gondel, gondelInfo: () => ski.gondel.info(), gondelStart: (end) => ski.startGondel(end), springer: () => ski.springer, schanzeInfo: () => zumSprung.info(), berge: () => berge, solidAt: (x, z) => solidAt(x, z), steine: () => [...rockSpots.map((c) => ({ x: c.x, z: c.z, r: c.r, art: c.stump ? 'Stumpf' : 'Fels' })), ...glacier.steine.map((c) => ({ ...c, art: 'Findling' })), ...glacier.forest.felsen.map((c) => ({ ...c, art: 'Gletscherwald' })), ...ski.felsen().map((c) => ({ ...c, art: 'Skihang' }))], schanzenweg: () => zumSprung, wegBoden: () => _weg, podest: () => podest, fogInfo: () => [scene.fog.near, scene.fog.far], skiHop: () => ski.hop(), skiGhost: () => ski.ghost(), skiEquip: (k) => ski.equip(k), skiStop: () => ski.stop(), skiQueue: (d) => ski.queueUp(d), skiAt: (s, w, hd, v) => ski.at(s, w, hd, v), skiForce: (o) => ski.force(o), skiAuto: (o) => ski.setAuto(o), skiPlan: () => ({ ...ski.plan, place: ski.place }), skiGround: (s, w) => ski.groundAt(s, w), skiCable: (s) => ski.cable(s), skiShow: (v) => ski.show(v), skiMeshes: () => ski.stats(), bully: () => bully,
    gasthof: () => gasthof, huettenweg: () => huettenweg, apresInfo: () => apres?.info(), glacierInfo: () => glacier?.info(), glacier: () => glacier, kick: () => kick, groundAt: (x, z) => (meshH || heightAt)(x, z), apresAct: (k, ...a) => apres?.[k]?.(...a), apresShow: (v) => apres?.show(v), apresMeshes: () => apres?.stats(), apresPlace: () => apres?.place,
    skiSim: (sec, step = 1 / 60) => { for (let t = 0; t < sec; t += step) { updateWalk(step); ski.update(step, false); } return ski.info(); },
    raceInfo: () => race.info(), raceBegin: () => race.begin(), raceStop: () => race.stop(), raceAuto: (o) => race.setAuto(o), raceAgain: () => race.again(), raceSite: () => ({ N: raceSite.N, L: raceSite.L, S: raceSite.S, T: raceSite.T, pts: raceSite.pts, cps: raceSite.cps, gates: raceSite.gates, jump: raceSite.jump, line: raceSite.line, slots: raceSite.slots, poles: raceSite.poles.length, dropped: { trees: raceSite.dropped.trees.length, rocks: raceSite.dropped.rocks.length } }),
    raceSim: (sec, step = 1 / 60) => { for (let t = 0; t < sec; t += step) { updateWalk(step); race.update(step, false); } return race.info(); }, smSpeed: (v) => { sm.v = v; },
    smCam: (o) => { sm.dbgCam = o ? () => { camera.position.set(sm.x + o.dx, heightAt(sm.x, sm.z) + o.dy, sm.z + o.dz); camera.lookAt(sm.x + (o.lx || 0), sm.g.position.y + (o.ly ?? 0.8), sm.z + (o.lz || 0)); } : null; },
    smTo: (x, z, h = sm.h, v) => { if (sm.on) player.yaw += h - sm.h; if (sm.crest) { sm.crest = sm.air = false; sm.lift = sm.vy = 0; } sm.x = x; sm.z = z; sm.h = h; if (v !== undefined) sm.v = v; trk.lx = x; trk.lz = z; poseSnowmobile(1); },   // fahrend versetzen (Tests)
    tubeAt: (lx, lz) => { const w = trainSite.tun.world(lx, lz); return { x: w.x, z: w.z, h: w.yaw }; }, tubeLocal: (x, z) => trainSite.tun.local(x, z),   // Tunnelachse (Tests)
    wallProbe: (from, to, far = 0.36) => {   // zu Fuß von from nach to laufen (mit Kollision), dann Strahlen rundum auf Augenhöhe: nächste Wandfläche
      const old = { x: player.x, z: player.z }; player.x = from[0]; player.z = from[1]; collidePlayer();
      const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.08);
      for (let i = 0; i < n; i++) { const dx = to[0] - player.x, dz = to[1] - player.z, d = Math.hypot(dx, dz); if (d < 0.05) break; player.x += dx / d * 0.08; player.z += dz / d * 0.08; collidePlayer(); }
      const at = new THREE.Vector3(player.x, heightAt(player.x, player.z) + EYE, player.z), ray = new THREE.Raycaster(); ray.camera = camera; ray.far = far;
      let best = null; const solid = []; const ball = new THREE.Sphere(); scene.traverseVisible((o) => { if (!o.isMesh || o.userData.fig || o.material.transparent || o.material.blending === THREE.AdditiveBlending) return;   // Dorfbewohner sind keine Wand
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); ball.copy(o.boundingSphere); } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); ball.copy(o.geometry.boundingSphere); }
        if (ball.applyMatrix4(o.matrixWorld).distanceToPoint(at) < far) solid.push(o); });
      for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832; ray.set(at, new THREE.Vector3(Math.sin(a), 0, Math.cos(a))); const h = ray.intersectObjects(solid, false)[0]; if (h && (!best || h.distance < best.d)) best = { d: +h.distance.toFixed(3), color: h.object.material.color?.getHexString(), at: [+h.point.x.toFixed(2), +h.point.y.toFixed(2), +h.point.z.toFixed(2)] }; }
      const out = { x: +player.x.toFixed(2), z: +player.z.toFixed(2), hit: best }; player.x = old.x; player.z = old.z; return out;
    },
    smPlace: (x, z, h) => parkSnowmobile(sm, x, z, h), smAll: () => smobiles.map((m) => ({ blue: m.blue, extra: m.extra, bike: m.bike, label: m.thing.label, on: m.on, active: m === sm, away: !!m.env, inNp: m.g.parent !== scene, x: m.x, z: m.z, h: m.h, thing: { x: m.thing.x, z: m.thing.z }, home: { ...m.home } })), enterSnowmobile, exitSnowmobile, smTracks: () => trk.n, rockSpots: () => rockSpots.map((c) => ({ ...c })), sledLane: () => sled.lane, onPath, smNode: () => ({ g: sm.g, ground: smGround }), smInfo: () => ({ on: sm.on, wheelie: sm.wheelie, wA: sm.wA, bike: sm.bike, blue: sm.blue, x: sm.x, z: sm.z, h: sm.h, v: sm.v, lift: sm.lift, air: sm.air, crest: !!sm.crest, jumps: sm.jumps | 0, lastAir: sm.lastAir || null, y: sm.g.position.y, ground: heightAt(sm.x, sm.z), vy: sm.vy, pitch: sm.pitch, thing: { x: sm.thing.x, z: sm.thing.z } }),
    renderInfo: () => { const i = renderer.info, r = { calls: i.render.calls, tris: i.render.triangles }; i.autoReset = false; i.reset(); return r; },   // Summe seit dem letzten Aufruf (Messung für Tests: erst aufrufen, N Bilder warten, noch einmal)
     skateInfo: () => ({ on: skate.on, spins: skate.spins, flips: skate.flips, flipA: flipAngle(), vx: player.vx, vz: player.vz, t: skate.gt }), callSantaGift: () => santaHo(), carolerPos: () => carolers.center, giftsCount: () => gifts.length, disco, getProgress: () => ({ stars: [...starFound], snowman: snowmanBuild.stage }), getStars: () => ({ found: starFound.size, total: stars.length }), starPos: (i) => ({ x: stars[i].x, z: stars[i].z }), fireworks, fireworksInfo: () => fw.info(), fireworksStep: (s) => fw.step(s), throwBall, jump, angel, setCountdown, setAdvent, setMail, mailInfo: () => mail && { x: mail.x, z: mail.z, waiting: mail.post.visible }, interact, figureXZ: (i) => ({ x: figures[i].g.position.x, z: figures[i].g.position.z }), hideBeams: () => { let n = 0; scene.traverse((o) => { if (o.isMesh && o.material.side === THREE.DoubleSide && o.material.blending === THREE.AdditiveBlending && o.material.opacity === 0.16) { o.visible = false; n++; } }); return n; }, drawStats: () => { renderer.info.reset(); renderer.render(scene, camera); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }, triAudit: () => { const m = new Map(); scene.traverse((o) => { if (!(o.isMesh || o.isPoints) || !o.visible) return; const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); const key = g.type + ":" + Math.round(t / (o.isInstancedMesh ? o.count : 1)) + (o.isInstancedMesh ? "x" + o.count : ""); const e = m.get(key) || { n: 0, t: 0 }; e.n++; e.t += t; m.set(key, e); }); return [...m.entries()].sort((a, b) => b[1].t - a[1].t).slice(0, 18).map(([k, v]) => k + " meshes=" + v.n + " tris=" + Math.round(v.t)); }, spriteAudit: () => { const out = [], v = new THREE.Vector3(); scene.traverse((o) => { if (!o.isSprite || !o.visible) return; o.getWorldPosition(v); const sy = o.scale.y * (o.material.rotation ? 1 : 1), bottom = v.y - sy / 2, gh = heightAt(v.x, v.z); if (bottom < gh - 0.02 && v.y > -50) out.push({ x: +v.x.toFixed(1), y: +v.y.toFixed(2), z: +v.z.toFixed(1), sy: +sy.toFixed(2), sx: +o.scale.x.toFixed(2), op: +o.material.opacity.toFixed(2), clip: +(gh - bottom).toFixed(2) }); }); return out; }, stats: () => { let m = 0, sp = 0, inst = 0; scene.traverse((o) => { if (o.isMesh) { m++; if (o.isInstancedMesh) inst++; } else if (o.isSprite) sp++; }); return { meshes: m, instanced: inst, sprites: sp }; }, spriteLoad: () => { let v = 0, z = 0, add = 0, mv = 0, mz = 0; scene.traverse((o) => { if (!o.visible) return; let p = o.parent, hid = false; while (p) { if (!p.visible) { hid = true; break; } p = p.parent; } if (hid) return; if (o.isSprite) { v++; if (o.material.opacity < 0.01) z++; if (o.material.blending === THREE.AdditiveBlending) add++; } else if (o.isMesh && !o.isInstancedMesh) { mv++; if (o.material.transparent && o.material.opacity < 0.01) mz++; } }); return { spritesVisible: v, spritesZeroOpacity: z, additive: add, meshesVisible: mv, meshesZeroOpacity: mz }; }, stats0: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geoms: renderer.info.memory.geometries, tex: renderer.info.memory.textures }), setMode, getMode: () => mode, setPlayer: (x, z, yaw, pitch = -0.05) => { fly?.stop(true); ski?.stop(true); curl.stop(true); carve?.stop(true); indoor.exit(true); np.exit(true); train.exit(true); village?.stand(true); player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; player.vx = player.vz = 0; wtween = null; }, mapPlayer: () => fly.mapPose() || (train.on ? { x: player.x, z: player.z, yaw: player.yaw } : null),   // Karte: im Zug die echte Lage (gemerkt wird der Bahnsteig)
    toggleView, get viewBehind() { return tp.on; }, tpInfo: () => tp.info(), tpCutAt: (p) => tp.cutAt(p), tpDebug: (q) => tp.debug(q),   // Ansicht von hinten (V)
    getPlayer: () => fly.on ? fly.safePose() : indoor.inside ? indoor.outsidePose() : np.sledVisit && smAway() ? besideSm(smAway().home) : train.on || np.active ? train.safePose() : ({ x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch }), nearDoor: () => nearN, houseInfo: (n) => ({ x: houses[n].position.x, z: houses[n].position.z }), houseUp: () => [...Array(24)].map((_, i) => houses[i + 1]).map((h) => { const u = h.userData; return { up: new THREE.Vector3(0, 1, 0).applyQuaternion(h.quaternion).y, q: h.quaternion.toArray(), shake: u.shake, tilt: Math.abs(u.inner.rotation.z) }; }),
    interactHold: (on) => { grove.hold = !!on; }, interactAlt: () => { if (nearT?.alt) nearT.alt.action(); else exitSnowmobile(); },
    lookAtThing: (re, pitch = -0.25) => {   // für Tests: zum passenden Ding in Reichweite hinschauen
      const rx = new RegExp(re), t = things.filter((q) => !thingOff(q) && rx.test(q.label) && Math.hypot(player.x - q.x, player.z - q.z) < q.r).sort((a, b) => Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z))[0];
      if (!t) return false; const p = t.see || t; if (Math.hypot(p.x - player.x, p.z - player.z) > 0.05) player.yaw = Math.atan2(-(p.x - player.x), -(p.z - player.z)); player.pitch = pitch; return true;
    },
    groveInfo: () => ({ x: grove.x, z: grove.z, a: grove.a, tool: grove.tool, hold: grove.hold, n: grove.n, nAxe: grove.nAxe, nSaw: grove.nSaw, placed: grove.placed, last: grove.last, hand: grove.hand.visible, dip: grove.dip, fading: !!grove.fade,
      stand: { axe: { x: grove.things.axe.x, z: grove.things.axe.z, label: grove.things.axe.label, onRack: grove.rack.axe.visible }, saw: { x: grove.things.saw.x, z: grove.things.saw.z, label: grove.things.saw.label, onRack: grove.rack.saw.visible } },
      chop: grove.chop && { i: grove.chop.sp.i, tool: grove.chop.tool, swing: grove.chop.sw, sawing: grove.chop.saw },
      spots: grove.spots.map((sp) => ({ i: sp.i, x: sp.pos.x, z: sp.pos.z, h: sp.h, g: sp.g, hp: sp.hp, state: sp.state, fallT: sp.fall ? sp.fall.t : 0, label: sp.thing.label, thing: { x: sp.thing.x, z: sp.thing.z }, stump: sp.stump && sp.stump.visible ? { x: sp.stump.position.x, z: sp.stump.position.z } : null })),
      slots: grove.slots.map((s) => ({ x: s.x, z: s.z, out: s.out, filled: !!s.tree, k: s.k ?? null, d: { ...s.d }, label: s.thing.label, r: s.thing.r, parts: s.deco ? s.deco.children.length : 0, glow: !!(s.glow && s.glow.visible) })),
      wood: grove.wood, item: grove.item, pickle: grove.pickle, heldVisible: Object.keys(grove.held).filter((n) => grove.held[n].visible),
      table: { x: grove.table.x, z: grove.table.z, a: grove.table.a, thing: { x: grove.things.table.x, z: grove.things.table.z, r: grove.things.table.r, label: grove.things.table.label }, sel: grove.table.sel,
        items: Object.fromEntries(DECOR.map((D) => [D.id, { x: grove.table.items[D.id].x, z: grove.table.items[D.id].z, onTable: grove.table.items[D.id].m.visible }])) } }),
    forceFell: (i) => { const sp = grove.spots[i]; if (!sp || sp.state !== 'tree' || sp.g < 0.5) return false; const a = Math.atan2(grove.z, grove.x); fellTree(sp, { fx: Math.cos(a), fz: Math.sin(a), tool: 'axe' }); sp.fall.t = 99; return true; },   // Abkürzung für Tests: sofort umfallen lassen
    groveAct: (i) => groveSpotAction(grove.spots[i]),
    decorStand: (id, d = 0.95) => { const it = grove.table.items[id], o = grove.table.out, x = it.x + o.x * d, z = it.z + o.z * d; player.x = x; player.z = z; player.yaw = Math.atan2(-(it.x - x), -(it.z - z)); player.pitch = -0.55; player.vx = player.vz = 0; wtween = null; },   // vor den Tisch, Blick aufs Teil
    slotStand: (i, d = 1.3) => { const s = grove.slots[i], x = s.x + s.out.x * d, z = s.z + s.out.z * d; player.x = x; player.z = z; player.yaw = Math.atan2(s.out.x, s.out.z); player.pitch = 0.1; player.vx = player.vz = 0; wtween = null; } };
}
