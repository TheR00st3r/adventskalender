// Berggasthof „Gipfelgaudi“ auf dem Gipfelplateau: begehbares Haus mit zwei Stockwerken. Unten Schankraum mit Stammtisch und Nischen, Zirbenstube mit Kachelofen und Erker, Jagerstüberl mit Stiege,
// Kuchl und Rodlerstube; oben Flur, Matratzenlager, Balkon, Söller Ost mit Fernrohr und Söller West mit Reifenrutsche.
// Mitmachen: Ofenbank, Kaiserschmarrn zubereiten und essen, Glockenseil, Matratzenlager, Fernrohr, Reifenrutsche. Beendet wird überall mit E (Knopf), X oder Loslaufen, nie mit Esc (das gibt im Browser nur die Maus frei).
// Modelle: assets/blender/gasthof.py (außen, mit einfacher Fernstufe) und gasthofstube.py (innen, Licht eingebacken; wird erst in der Nähe geladen). Die Terrasse mit Musik und Tanz bleibt in apreski.js.
// Lokale Koordinaten: a quer (+ = Osten), b in die Tiefe (+ = nach hinten, von der Piste weg), h über dem Plateau. Welt: x = X0 + a, z = Z0 - b.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { hasModel, instance } from './models.js';
import { buildVillager, buildSnowman } from './characters.js';
import { FN, U, powder } from './detail.js';
import { mergeStatic, drapeOnGrid } from './geom.js';
import { houseBox } from './raumkamera.js';

export const GASTHOF = { x: 24, z: -326.6, y: 73.4 };   // Ursprung: Mitte der Haustürwand
const { x: X0, z: Z0 } = GASTHOF, EYE = 1.65, MG = 0.26, OG = 3.0;   // MG: Abstand der Kamera zu Wänden und Möbeln
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, pick = (l) => l[(Math.random() * l.length) | 0];
const drin = (a, b, q) => a > q[0] && a < q[1] && b > q[2] && b < q[3];

// ---------- Hindernisse [a0, a1, b0, b1, rund?] (Maße aus gasthofstube.py, PLAN) ----------
const WAND_EG = [[-9, 9, 10.6, 11.4], [-9, -8.6, 1.78, 11], [-7.22, -0.9, 0, 0.4], [0.5, 9, 0, 0.4], [8.6, 9.35, 0.4, 4.55], [8.6, 9.35, 5.95, 11], [9, 19, -1, -0.65], [18.65, 19, -1, 9], [9, 19, 8.65, 9], [-10.4, -9.25, -1.3, 1.8], [-10.4, -7.1, -1.4, -0.62], [-7.95, -7.1, -1.2, 0.05]];
const MOEBEL_EG = [[0.97, 1.23, 6.27, 6.53], [4.62, 4.88, 6.27, 6.53], [4.62, 4.88, 0.42, 0.68], [4.62, 4.88, 4.02, 4.28], [-2.35, -2.2, 0.4, 2], [-2.35, -2.2, 3.3, 4.6], [-2.35, -2.2, 6.2, 7.3], [-2.35, -2.2, 8.6, 10.6], [-8.6, -2.35, 6.55, 6.7], [9.35, 13, 4.15, 4.3], [14.08, 14.2, 6.6, 8.65],
  [-8.6, -8.08, 3.2, 6.55], [-8.1, -5.3, 6, 6.55], [-7.7, -5.8, 4.62, 5.48], [-7.6, -5.9, 3.95, 4.27], [-8.75, -7.95, 0.15, 0.95, 1], [-3.95, -2.2, 4.6, 6.2], [-4.4, -2.35, 4.2, 4.6], [-4.4, -3.95, 4.6, 6.2],                                    // Zirbenstube
  [-8.6, -7.35, 9.5, 10.6], [-6.95, -5.85, 7.45, 8.55, 1], [-8.6, -8.05, 6.95, 9.1], [-7.2, -4.6, 6.7, 7.15],                                                                                                                                // Jagerstüberl
  [1.45, 6.25, 7.5, 8.25], [1.45, 2.15, 8.2, 9.35], [0.35, 7.05, 10.05, 10.6], [2.22, 2.58, 6.82, 7.18, 1], [3.22, 3.58, 6.82, 7.18, 1], [4.22, 4.58, 6.82, 7.18, 1],                                                                        // Theke
  [1.77, 3.33, 2.72, 4.28, 1], [3.51, 3.85, 3.56, 3.9, 1], [2.46, 2.8, 4.48, 4.82, 1], [1.3, 1.64, 3.72, 4.06, 1], [1.72, 2.06, 2.39, 2.73, 1], [3.02, 3.36, 2.37, 2.71, 1],                                                                // Stammtisch
  [5.5, 8.6, 0.44, 4.24],                                                                                                                                                                                                                    // Nischen (nur zum Anschauen)
  [10.15, 13.05, 6.1, 6.8], [10.45, 13.25, 7.95, 8.65], [15.4, 17.6, 7.8, 8.65], [16.28, 17.12, 3.4, 6], [15.65, 16, 3.5, 5.9], [18.15, 18.65, 1.8, 6.6], [9.4, 9.9, -0.65, 3.9], [9.9, 13, -0.65, -0.16], [10.75, 12.65, 1.1, 1.9], [10.9, 12.5, 2.4, 2.75], [14.1, 14.3, 0.65, 0.85], [17.1, 18.2, -0.1, 1.55]];   // Kuchl, Rodlerstube
const AUSSEN = [[9.55, 11.95, -1.6, -1], [12.3, 13.15, -1.6, -1], [13.4, 14.8, -1.8, -1.1], [14.95, 18.85, -1.65, -1], [-9.95, -9, 6.1, 10.7], [-11.45, -11.05, 2.95, 3.35], [-11.45, -11.05, 5.4, 5.8], [-11.45, -11.05, 7.85, 8.25], [22.05, 22.45, 0.95, 1.35], [22.05, 22.45, 3.55, 3.95], [22.05, 22.45, 6.15, 6.55],
  [-15, -10.7, -16.2, -9.8]];   // Bank, Milchkannen, Schlitten, Holzstöße, Söllerpfosten, Auslauf der Rutsche mit Schneewall
const KLOTZ = [[-9.4, 9.4, -0.3, 11.5], [0, 19.3, -1.3, 9.2], [-10.6, 0, -1.6, 2], [6, 22.6, 0.8, 6.7], [-11.5, 0, 2.8, 10.8], [9.5, 18.9, -1.8, 5], [-15, -10.7, -16.2, -9.8]];   // von außen mit Ski oder Schneemobil; Anbauten reichen bis ins Haus, damit es immer nach außen schiebt
const ZU_OG = [[-9.12, 9.12, 10.82, 11.4], [-9.12, -8.82, 1.78, 4.72], [-9.12, -8.82, 5.9, 11], [-7.22, -0.85, -0.12, 0.18], [0.45, 9, -0.12, 0.18], [8.82, 9.2, -0.1, 4.72], [8.82, 9.2, 5.9, 11], [9, 12, -1.1, 0], [16, 19, -1.1, 0], [12, 16, -1.1, -0.8], [18.8, 19.1, -1.1, 3.3], [18.8, 19.1, 4.5, 9.1], [9, 19, 8, 9.1],
  [-8.8, -1.15, 4.45, 4.55], [0.75, 8.8, 4.45, 4.55], [-7.2, 8.8, 6.15, 6.25], [-1.25, -1.15, 0.2, 4.5], [0.75, 0.85, 0.2, 4.5], [-7.3, -7.2, 6.15, 9.5], [-3.2, -3.1, 9.4, 10.7], [-7.2, -3.1, 9.4, 9.5], [12, 15.9, 6.44, 8.8], [9.45, 10.65, 7.35, 8.8], [10.75, 11.85, 7.75, 8.8], [15.95, 17.05, 7.85, 8.8], [12.3, 15.7, -0.8, -0.35], [9.8, 10.6, -0.3, 0.7],
  [-7.2, 9, -1.7, -1.3], [-7.2, -6.85, -1.7, 0], [8.7, 9, -1.7, 0],                                                       // Balkonbrüstung
  [-11.7, -9.1, 2.6, 3.1], [-11.7, -9.1, 8.1, 8.6], [-11.7, -11.3, 2.6, 8.6], [-11.4, -10.35, 7.1, 8.1],                   // Söller West mit Reifenstapel
  [19.1, 22.8, 0.6, 1.1], [19.1, 22.8, 6.4, 6.9], [22.3, 22.8, 0.6, 6.9], [21.2, 21.8, 1.4, 2.1, 1]];                      // Söller Ost mit Fernrohr
// ---------- Stufen und Podeste: [a0, a1, b0, b1, Höhe], das erste Feld zählt ----------
const BODEN_EG = [[-2.2, -1.86, 2, 3.3, 0.18], [-10.3, -2.18, -1.3, 6.62, 0.36], [4.7, 8.6, 0.4, 4.15, 0.22], [13.0, 13.85, 4.3, 4.65, 0.2], [13.8, 14.2, 4.35, 6.55, 0.2], [14.1, 18.7, -0.65, 8.65, 0.36], [9.35, 14.2, -0.65, 4.3, 0.36], [-9, 9.4, 0, 11, 0.04], [9.35, 14.2, 4.15, 8.65, 0.04]];
const STIEGE = { a0: -7.3, a1: -3.3, b0: 9.5, b1: 10.6 };   // unten bei a1, oben bei a0
const RAEUME = [[-8.9, 8.9, 0.1, 10.9], [8.9, 18.9, -0.85, 8.85], [-10.3, -7.1, -1.2, 1.9]];
const LAMPEN = [[-6.75, 5.05, 2.34], [-5, 2.2, 2.57], [-4.6, 8.3, 2.34], [7.1, 1.32, 2.16], [7.1, 3.23, 2.16], [-0.4, 3.6, 2.34], [3.3, 5.6, 2.29], [7, 7.2, 2.34], [3.6, 9.4, 2.34], [0, 8.6, 2.34], [11.6, 7.2, 2.49], [12, 5.1, 2.39], [11.7, 1.5, 2.34], [16.7, 4.7, 2.34], [16.2, 0.8, 2.57], [16.5, 7.5, 0.75], [-2.05, 5.4, 0.8],
  [-6, 5.35, 5.1], [-2.4, 5.35, 5.1], [3, 5.35, 5.1], [7.4, 5.35, 5.1], [-5, 8.6, 4.94], [14, 3, 5.09], [10.6, 4, 5.09], [17.4, 4, 5.09]];
const KERZEN = [[-6.75, 5.05, 1.34], [-8.35, 0.55, 1.3], [-6.4, 8, 1.09], [4, 7.85, 1.34], [2.55, 3.5, 0.99], [7.1, 1.32, 1.2], [7.1, 3.23, 1.2], [16.7, 4.7, 1.34], [11.7, 1.5, 1.34], [9.8, 7.7, 3.78], [2.55, 1.6, 2.45]];
const AUSSENLAMPEN = [[-6.8, -0.3, 2.5], [-1.15, -0.3, 2.15], [0.75, -0.3, 2.15], [6, -0.3, 2.5], [12.05, -1.3, 2.5], [16.6, -1.3, 2.5], [19.4, 3, 4.85], [-9.4, 4.3, 4.85], [-1.15, -0.4, 4.85], [0.75, -0.4, 4.85]];
const RAUCH = [[-3.05, 5.4, 11.5], [11.3, 8.3, 8.1], [16.5, 8.4, 7.9]];

// ---------- Plätze ----------
const OFENBANK = { a: -3.45, b: 4.42, h: 0.36 + 1.12, zu: [-7.2, 3.2], pitch: -0.08, raus: [-3.6, 3.75], yaw: null };
const LAGER = { a: 13.95, b: 8.1, h: OG + 0.78, zu: [14, -1], pitch: 0.12, raus: [13.95, 6.0] };
const GLAS = { a: 21.5, b: 1.75, h: OG + 1.33 };         // Drehpunkt des Fernrohrs
const HERD = { a: 11.2, b: 7.32, pfanne: [11.2, 1.0, 8.3] };
// Reifenrutsche (Punkte wie in gasthofbau.py), danach der ebene Auslauf bis zum Schneewall
const RUTSCHE = [[12.62, -332.2, 3.02], [11.5, -331.6, 2.75], [10.5, -329.2, 2.1], [10.35, -325.6, 1.15], [10.7, -322.0, 0.42], [11.1, -319.0, 0.1], [11.2, -316.0, 0.04], [11.2, -313.2, 0.04]];

const MEHL = ['Außen knusprig, innen luftig. Genau so! 😋', 'Noch warm, mit Zwetschgenröster. Mmmh! 🥞', 'Der Puderzucker staubt bis auf die Nase. ❄️', 'Eine Rosine! Ehrensache, dass die drin sein darf.'];
const OFEN = ['Von hinten wärmt der Kachelofen, vorn duftet es nach Zirbenholz. 🔥', 'Hier schlafen einem glatt die Füße ein. Und dann der Rest. 😌', 'Der Ofen knackt, die Wirtin summt. Bleib ruhig noch ein bisschen.'];
const TRAEUME = ['Karierte Decke, Dachbalken, irgendwo schnarcht jemand im Takt. 💤', 'Durch die Gaube schaut ein Stern herein. ⭐', 'Fünf Matratzen nebeneinander und trotzdem ist die in der Mitte die beste. 🛏️'];
const LEUTE = [   // Rolle, Platz (a, b, h), Blickziel, sitzt?, Farben, Sprüche
  { id: 'wirt', a: 3.6, b: 9.15, h: 0.04, zu: [3.6, 5], col: { coat: 0x2f6b3a, hat: 0x8a2f2c, scarf: 0xf0e2c6, hair: 0x6a4a30, beard: true }, name: '🍺 Hüttenwirt Sepp', satz: ['„Griaß di! Der Kachelofen ist warm und in der Kuchl gibt’s Kaiserschmarrn.“', '„Zieh am Glockenseil, dann weiß das ganze Tal, dass wir offen haben!“', '„Mit dem Reifen geht’s schneller hinunter als zu Fuß. Oben raus, Söller West!“', '„Am Stammtisch darf sitzen, wer eine gute Geschichte mitbringt.“'] },
  { id: 'koechin', a: 12.75, b: 7.35, h: 0.04, zu: [11.4, 9], col: { coat: 0xf0e2c6, hat: 0xfaf6ee, scarf: 0xb3262c, hair: 0x8a5a34 }, name: '👩‍🍳 Köchin Vroni', satz: ['„Erst goldbraun, dann zerreißen, dann zuckern. Nie andersherum!“', '„Magst selber? Die Pfanne ist heiß, ich pass schon auf.“'] },
  { id: 'gast1', a: 3.68, b: 3.73, h: 0.2, zu: [2.55, 3.5], sitzt: true, col: { coat: 0x2f7de0, hat: 0xf0e2c6, scarf: 0xd8343c, hair: 0x3a2a20 } },
  { id: 'gast2', a: 1.89, b: 2.56, h: 0.2, zu: [2.55, 3.5], sitzt: true, col: { coat: 0xb3262c, hat: 0x2f6b3a, scarf: 0xffc83d, hair: 0xc9a45a, beard: true }, hebt: true },
  { id: 'gast3', a: 18.3, b: 4.4, h: 0.55, zu: [16.7, 4.7], sitzt: true, col: { coat: 0x7a4ad8, hat: 0xff8ac0, scarf: 0xf3ead8, hair: 0x6a4a30 } },
  { id: 'gast4', a: -8.2, b: 5.2, h: 0.55, zu: [-6.75, 5.05], sitzt: true, col: { coat: 0xff8a3d, hat: 0x2a3a6e, scarf: 0x3fbf7f, hair: 0x3a2a20 }, hebt: true },
];

export function createGasthof({ scene, camera, player, things, audio, onThing, setPrompt, canStart, onStart, heightAt, glowTex, softTex, reduced = false, compile = null }) {
  const Y0 = GASTHOF.y, wx = (a, b) => ({ x: X0 + a, z: Z0 - b }), lok = (p = player) => ({ a: p.x - X0, b: Z0 - p.z }), blick = (a, b, zu) => Math.atan2(-(zu[0] - a), zu[1] - b);   // Blickrichtung (player.yaw) von a, b nach zu
  const S = (() => { const s = { war: false, schmarrn: 0, bestzeit: 0 }; try { Object.assign(s, JSON.parse(localStorage.getItem('gasthof') || '{}')); } catch { /* egal */ } return s; })(), save = () => { try { localStorage.setItem('gasthof', JSON.stringify(S)); } catch { /* egal */ } };
  const tell = (t) => onThing?.('gasthof-hint', t);
  const G = new THREE.Group(); G.position.set(X0, Y0, Z0); scene.add(G);

  // ---------- Außen ----------
  const glowA = new THREE.MeshBasicMaterial({ vertexColors: true }), scheinM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const scheibe = (o) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, ...o }), paneA = scheibe({ opacity: 1 }), paneI = scheibe({ opacity: 0.5 }), paneO = new THREE.MeshBasicMaterial({ vertexColors: true });
  glowA.color.setScalar(1.35); paneO.color.setScalar(1.1); paneA.color.setScalar(1.1);
  const MATS = { glow: glowA, schein: scheinM, pane_a: paneA, pane_i: paneI, pane_o: paneO }, nah = new THREE.Group(); let fern = new THREE.Group(); G.add(nah);
  const T = {}, haus = hasModel('gasthof') ? instance('gasthof') : null;   // Türflügel und bewegliche Teile
  if (haus) {
    haus.updateMatrixWorld(true); haus.traverse((o) => { if (o.isMesh && MATS[o.material.name]) o.material = MATS[o.material.name]; if (o.isMesh && (o.material === scheinM || o.material === paneA || o.material === paneI)) o.userData.noAO = true; });
    for (const o of [...haus.children]) { if (o.name === 'fern') { fern = o; G.add(o); } else { nah.add(o); T[o.name] = o; } }
    fern.traverse((o) => { if (o.isMesh && o.material !== glowA) o.receiveShadow = false; });
  }
  const TUEREN = [['vorn', -0.2, 0.1, 0], ['balkon', -0.2, 0, 1], ['west', -9, 5.3, 1], ['ost', 19, 3.9, 1]].map(([n, a, b, og]) => ({ n, a, b, og, k: 0, auf: false, l: T[`t_${n}_l`], r: T[`t_${n}_r`] }));
  // Lichthöfe der Laternen: ein Zeichenaufruf je Gruppe
  const punkte = (L, size, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap(([a, b, h]) => [a, h, -b]), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: 0xffb060, size, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); p.userData.noAO = true; return p; };
  const hofA = punkte(AUSSENLAMPEN, 1.5, 0.5); nah.add(hofA);
  const rauch = []; for (const [i, [a, b, h]] of RAUCH.entries()) for (let j = 0; j < 4; j++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xaab4cc, transparent: true, opacity: 0, depthWrite: false })); s.userData = { a, b, h, ph: j / 4 + i * 0.13 }; G.add(s); rauch.push(s); }

  // ---------- Innen: erst in der Nähe geladen ----------
  const imRaum = { value: 0 };   // 1 = man ist im Haus: dort zieht kein Nebel durch
  const stubeM = new THREE.MeshBasicMaterial({ vertexColors: true }), glowS = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Farbe je Bildpunkt nur innerhalb der Fläche ablesen (centroid): an haarfeinen Brettkanten rechnet die Kantenglättung sonst über den Rand hinaus, und der Leuchteffekt macht aus einem Pixel einen Blitz
  const mitte = (n) => THREE.ShaderChunk[n].replace(/\bvarying\b/g, 'centroid varying');
  const quadrat = (m, holz) => { m.onBeforeCompile = (sh) => {   // Farben sind als Wurzel gespeichert; Alpha nennt die Faserrichtung (0,25 = x, 0,5 = z, 0,75 = y)
    sh.uniforms.uDet = U; sh.uniforms.uRaum = imRaum; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSt;').replace('#include <color_pars_vertex>', mitte('color_pars_vertex')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSt; uniform float uDet, uRaum;\n${FN}`).replace('#include <color_pars_fragment>', mitte('color_pars_fragment')).replace('#include <fog_fragment>', 'vec3 klar = gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, klar, uRaum);').replace('#include <color_fragment>', `vec3 licht = clamp(vColor.rgb, 0.0, 1.9); diffuseColor.rgb *= licht * licht;
  ${holz ? `if (uDet > 0.5 && vColor.a < 0.9) {
    vec3 q = vColor.a < 0.37 ? vSt.yxz : vColor.a < 0.62 ? vSt.xzy : vSt; float fern = 1.0 - smoothstep(0.012, 0.05, length(fwidth(q.xz)));
    float ma = fN(vec3(q.x * 34.0, q.y * 1.7, q.z * 34.0)), ad = fN(vec3(q.x * 9.0 + 5.0, q.y * 0.9, q.z * 9.0)), riss = smoothstep(0.72, 0.8, fN(vec3(q.x * 60.0, q.y * 1.1 + 7.0, q.z * 60.0)));
    diffuseColor.rgb *= 1.0 + ((ma - 0.5) * 0.34 - riss * 0.3) * fern + (ad - 0.5) * 0.3;
  } else if (uDet > 0.5) diffuseColor.rgb *= 0.95 + 0.1 * fN(vSt * 7.0);` : ''}`); }; m.customProgramCacheKey = () => 'gasthof-' + (holz ? 'holz' : 'licht'); return m; };
  quadrat(stubeM, true); quadrat(glowS, false);
  const innen = new THREE.Group(), eg = new THREE.Group(), og = new THREE.Group(); innen.add(eg, og); G.add(innen); eg.visible = og.visible = false; let geladen = 0, seil = null;
  eg.add(punkte(LAMPEN.filter((l) => l[2] < 3), 1.1, 0.42), punkte(KERZEN.filter((l) => l[2] < 3), 0.4, 0.5)); og.add(punkte(LAMPEN.filter((l) => l[2] > 3), 1.0, 0.38), punkte(KERZEN.filter((l) => l[2] > 3), 0.4, 0.5)); const hoefe = [...eg.children, ...og.children].map((p) => ({ p, op: p.material.opacity, s: p.material.size }));
  /** Kleidung der Gäste und bewegliche Requisiten: Lampenlicht der Stube statt Mondlicht */
  const warmM = new Map(), warm = (g) => g.traverse((o) => { const m = o.material; if (!o.isMesh || !m || m.isMeshBasicMaterial) return; let k = warmM.get(m.uuid); if (!k) {
    k = m.clone(); const alt = m.onBeforeCompile, key = m.customProgramCacheKey?.() || ''; k.onBeforeCompile = (sh, r) => { alt?.call(k, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * vec3(1.0, 0.74, 0.5) * (0.36 + 0.3 * max(0.0, dot(normalize(normal), normalize((viewMatrix * vec4(0.35, 0.9, 0.3, 0.0)).xyz))) + 0.12 * max(0.0, normalize(normal).z));\n#include <opaque_fragment>'); }; k.customProgramCacheKey = () => 'gasthof-warm-' + key; warmM.set(m.uuid, k); } o.material = k; });
  const lamM = (c) => new THREE.MeshLambertMaterial({ color: c });

  // Pfanne: Teig, dann gerissene Stücke, Puderzucker; Teller fürs Essen
  const pf = new THREE.Group(); pf.position.set(HERD.pfanne[0], HERD.pfanne[1], -HERD.pfanne[2]); eg.add(pf);
  const teigG = new THREE.CylinderGeometry(0.31, 0.3, 0.035, 28); const teig = new THREE.Mesh(teigG, lamM(0xf2cf78)); teig.position.y = 0.0; pf.add(teig);
  const stuecke = [], zuckerM = lamM(0xe0a544), zuckerW = lamM(0xfff6e4); { const r = (i) => (Math.sin(i * 91.7) * 43758.5 % 1 + 1) % 1; for (let i = 0; i < 16; i++) { const g = new THREE.BoxGeometry(0.075 + r(i) * 0.045, 0.045, 0.07 + r(i + 40) * 0.04), m = new THREE.Mesh(g, zuckerM), w = i * 2.4, d = 0.25 * Math.sqrt((i + 0.5) / 16); m.position.set(Math.cos(w) * d, 0.02 + (i % 3) * 0.012, Math.sin(w) * d); m.rotation.set(r(i + 9) * 0.5, r(i + 5) * 6, r(i + 7) * 0.5); m.userData = { y: m.position.y, v: 0 }; const z = new THREE.Mesh(new THREE.BoxGeometry(g.parameters.width * 0.86, 0.006, g.parameters.depth * 0.86), zuckerW); z.position.y = 0.025; z.visible = false; m.add(z); m.visible = false; pf.add(m); stuecke.push(m); } }
  const staub = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); staub.position.y = 0.22; pf.add(staub); warm(pf);
  const dampf = [...Array(4)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xfff0dc, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / 4; pf.add(s); return s; });

  // Leute: entstehen beim ersten Betreten der Nähe
  const leute = []; const leuteG = new THREE.Group(); eg.add(leuteG);
  function belebe() {
    for (const q of LEUTE) {
      const f = buildVillager({ ...q.col, plain: true }), P = f.userData.parts, g = new THREE.Group(); g.position.set(q.a, q.h, -q.b); g.rotation.y = blick(q.a, q.b, q.zu) + Math.PI; g.add(f); g.scale.setScalar(1.12); leuteG.add(g);
      if (q.sitzt) for (const l of [P.legL, P.legR]) if (l) l.rotation.x = -1.4;
      warm(f); leute.push({ ...q, g, f, P, ph: leute.length * 1.7 });
    }
  }
  async function lade() {
    if (geladen) return; geladen = 1;
    try {
      const g = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/gasthofstube.glb')).scene; g.updateMatrixWorld(true);
      g.traverse((o) => { if (o.isMesh) { o.material = o.material.name === 'glow' ? glowS : stubeM; o.userData.noAO = true; } });
      for (const o of [...g.children]) { if (o.name === 'seil') seil = o; (o.name === 'og' ? og : eg).add(o); }
      belebe(); if (compile) { eg.visible = og.visible = true; await Promise.resolve(compile(innen)).catch(() => {}); } geladen = 2;
    } catch (e) { console.warn('Gasthof innen:', e.message); geladen = -1; }
  }

  // ---------- Stockwerk, Boden, Wände ----------
  let stock = 0, hoehe = 0, hier = false, frueh = 0;   // Stockwerk 0/1, Bodenhöhe über dem Plateau, im Haus?
  const aufStiege = (a, b) => a > STIEGE.a0 && a < STIEGE.a1 && b > STIEGE.b0 - 0.1 && b < STIEGE.b1, treppe = (a) => 0.04 + clamp((STIEGE.a1 - a) / (STIEGE.a1 - STIEGE.a0), 0, 1) * 2.96;
  const imHaus = (a, b) => RAEUME.some((r) => drin(a, b, r)), gebiet = (a, b) => a > -13 && a < 24 && b > -4 && b < 13;
  const rutschP = new THREE.CatmullRomCurve3(RUTSCHE.map(([x, z, h]) => new THREE.Vector3(x, Y0 + h, z)), false, 'catmullrom', 0.5), RL = rutschP.getLength(), trog = [...Array(24)].map((_, i) => rutschP.getPointAt(i / 23 * 0.86));
  const trogWeg = (a, b, r) => { if (a < -9) for (const p of trog) if (p.y - Y0 < 2.15) { const ta = p.x - X0, tb = Z0 - p.z, d = Math.hypot(a - ta, b - tb); if (d < r && d > 1e-4) { a = ta + (a - ta) / d * r; b = tb + (b - tb) / d * r; } } return [a, b]; };
  function weg(a, b, L, MG = 0.26) {   // aus den Kästen (mit Abstand MG) auf dem kürzesten Weg hinausschieben
    for (const q of L) {
      if (q[4]) { const ca = (q[0] + q[1]) / 2, cb = (q[2] + q[3]) / 2, r = (q[1] - q[0]) / 2 + MG, d = Math.hypot(a - ca, b - cb); if (d < r && d > 1e-4) { a = ca + (a - ca) / d * r; b = cb + (b - cb) / d * r; } continue; }
      const l = a - q[0] + MG, r = q[1] + MG - a, u = b - q[2] + MG, o = q[3] + MG - b; if (l <= 0 || r <= 0 || u <= 0 || o <= 0) continue;
      const m = Math.min(l, r, u, o); if (m === l) a = q[0] - MG; else if (m === r) a = q[1] + MG; else if (m === u) b = q[2] - MG; else b = q[3] + MG;
    }
    return [a, b];
  }
  /** fest: auf Ski, Brett oder Schneemobil – da ist das Haus ein geschlossener Klotz */
  function collide(fest = false) {
    let { a, b } = lok();
    if (fest) { if (a < -17 || a > 25 || b < -19 || b > 14) return; const a0 = a, b0 = b; for (let i = 0; i < 4; i++) { [a, b] = weg(a, b, KLOTZ, 0.45); [a, b] = trogWeg(a, b, 1.4); } if (a !== a0 || b !== b0) { const p = wx(a, b); player.x = p.x; player.z = p.z; } return; }
    if (a < -16 || a > 24 || b < -17 || b > 13) { stock = 0; hoehe = 0; return; }
    if (stock && !gebiet(a, b)) stock = 0;
    for (let i = 0; i < 2; i++) {
      if (aufStiege(a, b)) { b = clamp(b, STIEGE.b0 + MG, STIEGE.b1 - MG); break; }   // zwischen Geländer und Wand
      const a1 = a, b1 = b;
      if (stock) [a, b] = weg(a, b, ZU_OG);
      else {
        [a, b] = weg(a, b, WAND_EG); [a, b] = weg(a, b, imHaus(a, b) ? MOEBEL_EG : AUSSEN);
        if (a > -8.62 && a < STIEGE.a1 && b > STIEGE.b0 - MG && b < 10.7 && a1 < STIEGE.a1) b = STIEGE.b0 - MG;    // unter der Stiege hindurch geht es nicht
        [a, b] = trogWeg(a, b, 1.2);
      }
      if (a === a1 && b === b1) break;
    }
    const p = wx(a, b); if (Math.abs(p.x - player.x) + Math.abs(p.z - player.z) > 1e-6) { player.x = p.x; player.z = p.z; }
    if (aufStiege(a, b)) { hoehe = treppe(a); stock = hoehe > 1.5 ? 1 : 0; } else if (stock) hoehe = b < 0 && a < 9 ? OG + 0.04 : OG; else hoehe = (BODEN_EG.find((q) => drin(a, b, q)) || [0, 0, 0, 0, 0])[4] * (imHaus(a, b) ? 1 : 0);
    if ((imHaus(a, b) || stock) && player.jy > 0.22 && player.vy > 0) player.vy = 0;   // niedrige Balken: nur kleine Hüpfer
  }
  /** Höhe des Bodens über dem Gelände (für „podest“ in world.js) */
  const lift = () => { if (!hoehe) return 0; { const { a, b } = lok(); if (!gebiet(a, b)) { hoehe = stock = 0; return 0; } } const p = player; return Math.max(0, Y0 + hoehe - heightAt(p.x, p.z)); };
  const dachAn = (a, b) => (a > -10.5 && a < 10.5 && b > -2.1 && b < 12) || (a >= 10.5 && a < 20.1 && b > -1.9 && b < 9.9) || Math.hypot(a + 8.7, b - 0.3) < 1.9;
  const dachH = (a, b) => a < 9.5 ? 10.6 - Math.abs(a) * 0.511 : 4.4 + (Math.min(b, 8 - b) + 1) * 0.625;
  /** Schneit es dort nicht? (Punkt in Weltkoordinaten, unterm Dach) */
  const covers = (x, y, z) => { const a = x - X0, b = Z0 - z; return a > -11 && a < 21 && b > -3 && b < 13 && dachAn(a, b) && y - Y0 < dachH(a, b) + 0.5; };

  // ---------- Sitzen, Liegen, Schauen, Rutschen, Kochen: ein gemeinsamer Zustand ----------
  let M = null, prompt = null, plabel = ''; const setP = (t) => { if (t !== prompt || (t && t.label !== plabel)) { prompt = t; plabel = t?.label; setPrompt(t); } };
  const _e = new THREE.Euler(0, 0, 0, 'YXZ'), blickQ = (yaw, pitch) => new THREE.Quaternion().setFromEuler(_e.set(pitch, yaw, 0, 'YXZ'));
  const fahrt = (pos, yaw, pitch, dur = 0.8) => { M.cam = { t: 0, dur: reduced ? 0.01 : dur, p0: camera.position.clone(), q0: camera.quaternion.clone(), p1: pos.clone(), q1: blickQ(yaw, pitch), yaw, pitch }; };
  const kamera = () => { camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); };
  const beginne = (art) => { if (M || !canStart()) return false; onStart(); M = { art, t: 0 }; prompt = undefined; setP(null); player.vx = player.vz = 0; return true; };
  const stelle = (a, b, yaw, og = 0) => { const p = wx(a, b); player.x = p.x; player.z = p.z; player.vx = player.vz = 0; player.yaw = yaw; player.pitch = -0.05; stock = og; collide(); };
  const aufstehen = { og: true, label: '🧍 Aufstehen', action: () => ende() };

  function setze(platz, art, text) {
    if (!beginne(art)) return; M.platz = platz; M.pos = new THREE.Vector3(X0 + platz.a, Y0 + platz.h, Z0 - platz.b); fahrt(M.pos, blick(platz.a, platz.b, platz.zu), platz.pitch, art === 'liegt' ? 1.4 : 0.8); tell(text); onThing?.('gasthof-' + art);
  }
  const GLOCKE = { t: -1, w: 0, v: 0 };
  function laeute() { if (GLOCKE.t >= 0 && GLOCKE.t < 1.2) return; GLOCKE.t = 0; GLOCKE.v += 2.6; audio?.churchBell?.(3); onThing?.('gasthof-glocke', pick(['🔔 Bim, bam! Die Hüttenglocke klingt weit ins Tal.', '🔔 Oben im Dachreiter schwingt die Glocke. Unten im Dorf schauen alle hoch.', '🔔 Der Hüttenwirt nickt: „So g’hört sich das!“'])); }

  // Kaiserschmarrn: wenden, zerreißen, zuckern, essen
  const STUFEN = [['wende', 1, '🍳 Wenden'], ['reisst', 5, '🍴 In Stücke reißen'], ['zucker', 2, '❄️ Puderzucker darüber'], ['iss', 5, '😋 Essen']];
  const pfanne = () => { teig.visible = true; teig.rotation.set(0, 0, 0); teig.position.y = 0; teig.material.color.setHex(0xf2cf78); stuecke.forEach((s) => { s.visible = false; s.scale.setScalar(1); s.children[0].visible = false; s.position.y = s.userData.y; s.userData.v = 0; }); };
  const kochKnopf = { og: true, label: '', action: () => ruehre() }, stufe = () => STUFEN[M.stufe];
  function koche() { if (!beginne('kocht')) return; M.stufe = 0; M.n = 0; M.wurf = 0; pfanne(); M.pos = new THREE.Vector3(X0 + HERD.a, Y0 + 1.72, Z0 - HERD.b + 0.05); fahrt(M.pos, blick(HERD.a, HERD.b, [HERD.pfanne[0], HERD.pfanne[2]]), -0.68); tell('🥞 Der Teig stockt schon. Mit E mitkochen, X legt den Kochlöffel weg.'); }
  function ruehre() {
    if (M?.art !== 'kocht' || M.cam || M.wurf > 0) return; const [k, n] = stufe(); M.n++; 
    if (k === 'wende') { M.wurf = 0.75; audio?.whoosh?.(); }
    else if (k === 'reisst') { teig.visible = false; stuecke.forEach((s, i) => { if (i < M.n / n * 16) s.visible = true; if (Math.random() < 0.6) s.userData.v = 0.5 + Math.random() * 0.5; }); if (M.n < n) { teig.visible = true; teig.scale.setScalar(1 - M.n / n * 0.8); } audio?.rustle?.(); }
    else if (k === 'zucker') { staub.material.opacity = 0.8; stuecke.forEach((s, i) => { if (i % 2 === M.n % 2) s.children[0].visible = true; }); audio?.wisp?.(); }
    else { stuecke.forEach((s, i) => { if (i < M.n / n * 16) s.visible = false; }); audio?.crunch?.(); }
    if (M.n < n) return; M.n = 0; M.stufe++; teig.scale.setScalar(1);
    if (M.stufe === STUFEN.length) { S.schmarrn++; save(); audio?.canWin?.(); onThing?.('gasthof-schmarrn', { n: S.schmarrn, text: pick(MEHL) }); ende(); }
  }

  // Fernrohr: freier Blick durchs Glas, E schaltet auf lohnende Ziele. Weit Entferntes liegt im Dunst, deshalb rückt die Kamera auf der Sichtlinie heran; die Schanze liegt hinter dem Kamm (Kamerasprung).
  const augeG = () => new THREE.Vector3(X0 + GLAS.a - 0.05, Y0 + GLAS.h + 0.05, Z0 - GLAS.b);
  const ziel = (x, h, z, ab, fov, von) => () => { const p = new THREE.Vector3(x, heightAt(x, z) + h, z), q = von ? new THREE.Vector3(von[0], heightAt(von[0], von[2]) + von[1], von[2]) : p.clone().add(augeG().sub(p).setLength(ab)); return { q, p, fov }; };
  const ZIELE = [{ name: 'Das Dorf mit dem großen Baum 🎄', hol: ziel(0, 5, 0, 88, 34) }, { name: 'Der Sessellift und die Piste 🚡', hol: ziel(57, 5, -262, 44, 40) }, { name: 'Die Gondel zur Schanze 🚠', hol: ziel(92, 4, -330, 26, 40) }, { name: 'Die Skisprungschanze hinter dem Kamm 🎿', hol: ziel(206, 6, -106, 0, 56, [170, 13, -62]), sprung: true }];
  let blende = null, raus = null; const glasBild = (an) => { if (an && !blende) { blende = document.createElement('div'); blende.id = 'fernglas'; blende.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;transition:opacity .25s;opacity:0;background:radial-gradient(circle at 50% 50%, transparent 0, transparent min(41vw,41vh), rgba(0,0,0,.55) min(42.5vw,42.5vh), #03050c min(45vw,45vh))'; document.body.append(blende); } if (blende) blende.style.opacity = an ? 1 : 0;
    if (an && !raus) { raus = document.createElement('button'); raus.id = 'fernglas-raus'; raus.type = 'button'; raus.title = 'Fernrohr verlassen (X)'; raus.innerHTML = '<kbd>X</kbd><i>✕</i> Fernrohr verlassen'; raus.onclick = () => { if (M?.art === 'schaut') ende(); }; document.body.append(raus); } if (raus) raus.hidden = !an; };
  const fov = (v) => { if (Math.abs(camera.fov - v) > 0.01) { camera.fov = v; camera.updateProjectionMatrix(); } };
  const naechstes = { og: true, label: '🔭 Nächstes Ziel', action: () => schwenk() };
  function schaue() { if (!beginne('schaut')) return; M.nr = -1; M.fov0 = camera.fov; M.pos = augeG(); fahrt(M.pos, blick(GLAS.a, GLAS.b, [17, -30]), -0.12, 0.9); audio?.ding?.(); tell('🔭 Umschauen mit der Maus, E = nächstes Ziel, X oder Loslaufen = fertig.'); }
  function schwenk() {
    if (M?.art !== 'schaut' || M.cam || M.blind) return; M.nr++; audio?.pop?.();
    if (M.nr >= ZIELE.length) { ende(); return; }
    M.blind = 0.5; M.hin = ZIELE[M.nr]; onThing?.('gasthof-fernrohr', { n: M.nr + 1, of: ZIELE.length }); tell('🔭 ' + ZIELE[M.nr].name);
  }

  // Reifenrutsche
  const reifen = T.reifen; const REIF0 = reifen ? { p: reifen.position.clone(), q: reifen.quaternion.clone() } : null, _p = new THREE.Vector3(), _t = new THREE.Vector3();
  function rutsche() { if (!beginne('rutscht')) return; M.s = 0; M.v = 0; M.dreh = 0; M.phase = 'sitz'; rutschP.getPointAt(0, _p); rutschP.getTangentAt(0.001, _t); fahrt(_p.clone().add(new THREE.Vector3(0, 1.0, 0)), Math.atan2(-_t.x, -_t.z), -0.32, 0.9); tell('🛞 Gut festhalten!'); }
  const flocken = [...Array(10)].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; scene.add(s); return s; }); let staubT = -1; const staubV = flocken.map((_, i) => new THREE.Vector3(Math.sin(i * 2.4) * (1 + i % 3), 1.5 + (i % 4) * 0.7, 0.6 + (i % 5) * 0.5));

  function ende() {
    if (!M) return false; const m = M; M = null; setP(null); if (T.fernrohr) T.fernrohr.visible = true;
    if (m.art === 'sitzt' || m.art === 'liegt') { const q = m.platz, og1 = m.art === 'liegt' ? 1 : 0; stelle(q.raus[0], q.raus[1], player.yaw, og1); }
    else if (m.art === 'kocht') { pfanne(); stelle(HERD.a, HERD.b - 0.1, player.yaw); }
    else if (m.art === 'schaut') { glasBild(false); fov(m.fov0); stelle(GLAS.a - 0.25, GLAS.b + 0.95, blick(GLAS.a, GLAS.b, [17, -30]), 1); }
    else if (m.art === 'rutscht') { audio?.carve?.(0); if (reifen) { reifen.position.copy(REIF0.p); reifen.quaternion.copy(REIF0.q); } if (m.phase === 'sitz' || (m.phase === 'fahrt' && m.s < 0.5)) stelle(-10.2, 5.6, Math.PI / 2, 1); else { stelle(-9.7, -13.6, -0.9); } }
    return true;
  }
  /** Taste X (oder Abbruch von außen) */
  const escape = () => ende();

  function walk(dt, kf = 0, ks = 0, run = false, joy = { x: 0, y: 0 }, blocked = false) {   // solange „on“: ersetzt die Laufsteuerung
    if (!M) return; dt = Math.min(dt, 0.05); M.t += dt;
    if (M.cam) { const c = M.cam; c.t += dt; const e = ease(Math.min(1, c.t / c.dur)); camera.position.lerpVectors(c.p0, c.p1, e); camera.quaternion.slerpQuaternions(c.q0, c.q1, e); if (M.art === 'schaut') { fov(M.fov0 + (26 - M.fov0) * e); if (e > 0.6) { glasBild(true); if (T.fernrohr) T.fernrohr.visible = false; } } if (c.t >= c.dur) { M.cam = null; player.yaw = c.yaw; player.pitch = c.pitch; if (M.phase === 'sitz') { M.phase = 'fahrt'; audio?.whoosh?.(); } } setP(null); return; }
    const los = !blocked && (Math.abs(kf) + Math.abs(ks) > 0 || Math.hypot(joy.x, joy.y) > 0.35);
    if (M.art === 'rutscht') { faehrt(dt); return; }
    if (los && M.t > 1) { ende(); return; }
    if (M.art === 'schaut') { schautTick(dt); setP(blocked || M.blind ? null : (naechstes.label = M.nr + 1 < ZIELE.length ? '🔭 ' + (M.nr < 0 ? 'Ziel suchen' : 'Nächstes Ziel') : '🔭 Fernrohr loslassen', naechstes)); return; }
    camera.position.copy(M.pos); if (!reduced) camera.position.y += Math.sin(performance.now() / (M.art === 'liegt' ? 1900 : 1400)) * (M.art === 'liegt' ? 0.008 : 0.004); kamera();
    if (M.art === 'kocht') { kochTick(dt); if (M) { kochKnopf.label = stufe()[2] + (stufe()[1] > 1 ? ` (${M.n}/${stufe()[1]})` : ''); setP(blocked || M.wurf > 0 ? null : kochKnopf); } return; }
    if (M.t > 9 && !M.satz) { M.satz = true; tell(pick(M.art === 'liegt' ? TRAEUME : OFEN)); }
    setP(blocked ? null : aufstehen);
  }
  function kochTick(dt) {
    if (M.wurf > 0) { M.wurf = Math.max(0, M.wurf - dt); const k = 1 - M.wurf / 0.75; teig.position.y = Math.sin(k * Math.PI) * 0.42; teig.rotation.x = k * Math.PI; if (!M.wurf) { teig.position.y = 0; teig.rotation.x = 0; teig.material.color.setHex(0xd99a3a); audio?.splat?.(); } }
    for (const s of stuecke) if (s.userData.v || s.position.y > s.userData.y) { s.userData.v -= 5 * dt; s.position.y += s.userData.v * dt; s.rotation.x += dt * 5; if (s.position.y <= s.userData.y) { s.position.y = s.userData.y; s.userData.v = 0; } }
    if (staub.material.opacity > 0) { staub.material.opacity = Math.max(0, staub.material.opacity - dt * 1.3); staub.scale.setScalar(0.75 - staub.material.opacity * 0.3); }
  }
  function schautTick(dt) {
    if (M.blind) {   // kurz dunkel, dann steht das Ziel im Glas
      const vor = M.blind; M.blind = Math.max(0, M.blind - dt); if (blende) blende.style.boxShadow = `inset 0 0 0 100vmax rgba(3,5,12,${clamp(1 - Math.abs(M.blind - 0.25) / 0.25, 0, 1) * (M.hin.sprung ? 1 : 0.85)})`;
      if (vor > 0.25 && M.blind <= 0.25) { const z = M.hin.hol(), d = z.p.clone().sub(z.q); M.pos = z.q; M.fov = z.fov; player.yaw = M.y0 = Math.atan2(-d.x, -d.z); player.pitch = M.p0 = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
      if (!M.blind) M.blind = 0;
    }
    if (M.y0 !== undefined) { const w = Math.atan2(Math.sin(player.yaw - M.y0), Math.cos(player.yaw - M.y0)); player.yaw = M.y0 + clamp(w, -0.45, 0.45); player.pitch = clamp(player.pitch, M.p0 - 0.25, M.p0 + 0.3); } else player.pitch = clamp(player.pitch, -0.5, 0.5);
    fov(M.fov || 26); camera.position.copy(M.pos); if (!reduced) { const t = performance.now() / 1000; player.yaw += Math.sin(t * 1.1) * 0.00012; } kamera();
  }
  function faehrt(dt) {
    rutschP.getPointAt(clamp(M.s / RL, 0, 1), _p); rutschP.getTangentAt(clamp(M.s / RL, 0.001, 0.999), _t); setP(null);
    if (M.phase === 'fahrt') {
      M.v = Math.max(0.9, M.v + (-_t.y * 9.81 * 0.86 - 0.28 - M.v * M.v * 0.012) * dt); if (M.s > RL - 2.6) M.v = Math.max(0.9, M.v - 9 * dt); M.top = Math.max(M.top || 0, M.v); M.s = Math.min(RL, M.s + M.v * dt); M.dreh += dt * M.v * 0.16;
      if ((M.snd = (M.snd || 0) - dt) < 0) { M.snd = 0.55; audio?.carve?.(clamp(M.v / 8, 0.1, 1)); }
      if (M.s >= RL - 0.05) { M.phase = 'steht'; M.steht = 0; audio?.carve?.(0); audio?.thud?.(); audio?.splat?.(); staubT = 0; onThing?.('gasthof-rutsche', { v: Math.round(M.top * 3.6), text: pick(['Juhuuu! Mitten in den Schneehaufen. ❄️', 'Und gleich noch einmal! 🛞', 'Bremsen kann ein Reifen nicht. Der Schneehaufen schon. ⛄']) }); }
    } else if ((M.steht += dt) > 1.5) { ende(); return; }
    const yaw = Math.atan2(-_t.x, -_t.z), kurve = M.yawA === undefined ? 0 : Math.atan2(Math.sin(yaw - M.yawA), Math.cos(yaw - M.yawA)); M.yawA = yaw; player.yaw += kurve; const quer = reduced ? 0 : Math.sin(M.s * 0.9) * 0.16 * Math.min(1, M.v / 4);
    const sx = -_t.z, sz = _t.x; _p.x += sx * quer; _p.z += sz * quer;
    if (reifen) { reifen.position.set(_p.x - X0, _p.y - Y0 + 0.05, _p.z - Z0); reifen.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-_t.x * _t.y, 1 - _t.y * _t.y, -_t.z * _t.y).normalize()); reifen.rotateY(M.dreh); }
    camera.position.set(_p.x - _t.x * 0.05, _p.y + 0.98 + (reduced ? 0 : Math.sin(M.s * 5) * 0.012 * M.v / 5), _p.z - _t.z * 0.05); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, reduced ? 0 : clamp(-kurve / Math.max(dt, 0.001) * 0.05, -0.12, 0.12)); player.x = _p.x; player.z = _p.z; player.y = camera.position.y;
  }

  // ---------- Knöpfe ----------
  const orte = [];
  const ort = (og1, a, b, zu, r, w, label, action, wann) => { const p = wx(a, b), s = wx(zu[0], zu[1]), t = { x: p.x, z: p.z, see: { x: s.x, z: s.z }, r, w, up: 0.9, label, action, gone: true, og: !!og1 }; things.push(t); orte.push({ t, og: og1, wann }); return t; };
  ort(0, -3.45, 3.7, [-3.45, 4.5], 1.5, 0.9, '🔥 Auf die Ofenbank setzen', () => setze(OFENBANK, 'sitzt', OFEN[0]));
  ort(0, HERD.a, HERD.b - 0.1, [HERD.pfanne[0], HERD.pfanne[2]], 1.5, 0.7, '🥞 Kaiserschmarrn machen', koche);
  ort(0, -0.6, 9.5, [-0.6, 10.3], 1.5, 0.5, '🔔 Am Glockenseil ziehen', laeute);
  ort(1, 13.95, 5.9, [13.95, 7.6], 1.8, 1.5, '🛏️ Ins Matratzenlager legen', () => setze(LAGER, 'liegt', '🛏️ ' + TRAEUME[0]));
  ort(1, 21.0, 2.7, [GLAS.a, GLAS.b], 1.7, 0.6, '🔭 Durchs Fernrohr schauen', schaue);
  ort(1, -10.4, 5.6, [-11.8, 5.6], 1.6, 0.9, '🛞 Mit dem Reifen hinunterrutschen', rutsche);
  let spruch = 0; for (const q of LEUTE) if (q.name) ort(0, q.id === 'wirt' ? 3.6 : 12.2, q.id === 'wirt' ? 7.0 : 5.75, [q.a, q.b], q.id === 'wirt' ? 1.9 : 1.6, 0.5, q.name.split(' ')[0] + ' Mit ' + q.name.split(' ').at(-1) + ' reden', () => tell(q.name + ': ' + q.satz[spruch++ % q.satz.length]));

  // ---------- jedes Bild ----------
  let stufeF = null; const show = (o, v) => { if (o.visible !== v) o.visible = v; };
  function update(dt, blocked = false) {
    const cx = camera.position.x, cz = camera.position.z, t = performance.now() / 1000, d = Math.hypot(Math.max(0, Math.abs(cx - X0 - 5) - 15), Math.max(0, Math.abs(cz - Z0 + 5) - 7)), weit = (scene.fog?.far ?? 115) + 15;   // Abstand zum Haus
    const naeher = d < (stufeF === 1 ? 62 : 56); stufeF = d > weit ? 0 : naeher ? 1 : 2; show(nah, stufeF === 1); show(fern, stufeF === 2); show(G, stufeF > 0);
    if (!stufeF) { for (const o of orte) o.t.gone = true; return; }
    for (const s of rauch) { const ph = (t * 0.09 + s.userData.ph) % 1; s.position.set(s.userData.a + ph * 0.9 + Math.sin(t * 0.7 + s.userData.ph * 9) * 0.12, s.userData.h + ph * 3.4, -s.userData.b - ph * 0.5); s.scale.setScalar(0.5 + ph * 1.9); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.32; }
    if (GLOCKE.t >= 0 || Math.abs(GLOCKE.w) > 0.002) { GLOCKE.v += (-9 * GLOCKE.w - 0.55 * GLOCKE.v) * dt; GLOCKE.w += GLOCKE.v * dt; if (GLOCKE.t >= 0 && (GLOCKE.t += dt) > 8) GLOCKE.t = -1; if (T.glocke) T.glocke.rotation.x = GLOCKE.w; if (seil) seil.position.y = 2.85 - (GLOCKE.t >= 0 && GLOCKE.t < 1 ? Math.sin(GLOCKE.t * Math.PI) * 0.28 : 0); }
    if (staubT >= 0) { staubT += dt; const k = staubT / 1.1; flocken.forEach((s, i) => { s.visible = k < 1; const q = staubV[i]; s.position.set(11.2 + q.x * staubT * 0.9, Y0 + 0.4 + q.y * staubT - 2.2 * staubT * staubT, -312.6 + q.z * staubT); s.scale.setScalar(0.3 + k * 0.9); s.material.opacity = Math.max(0, 0.8 * (1 - k)); }); if (k >= 1) staubT = -1; }
    if (stufeF === 2) { show(eg, false); show(og, false); return; }
    if (d < 45 && !geladen) lade();
    const { a, b } = lok(), war = hier; hier = !M?.pos || M.art !== 'schaut' ? imHaus(a, b) && Math.abs(player.y - Y0) < 9 : false;
    if (hier && !war) { const erst = !S.war; S.war = true; save(); if (t - frueh > 20 || erst) onThing?.('gasthof-enter', { erst }); frueh = t; }
    imRaum.value = hier ? 1 : 0;
    // Türen gehen von selbst auf und zu
    for (const q of TUEREN) { const w = Math.hypot(a - q.a, b - q.b), auf = q.og === stock && w < (q.auf ? 2.6 : 2.0) && d < 20; if (auf !== q.auf) { q.auf = auf; if (w < 8) auf ? audio?.door?.() : audio?.thud?.(); } const z = q.auf ? 1 : 0; if (q.k !== z) { q.k = clamp(q.k + Math.sign(z - q.k) * dt * 2.4, 0, 1); const e = ease(q.k) * 1.5; if (q.l) q.l.rotation.y = e; if (q.r) q.r.rotation.y = -e; } }
    // Was ist zu sehen? Scheiben unten werden in der Nähe durchsichtig
    const bereit = geladen === 2, unten = stock === 0, stiege = a > -9 && b < 11 && (unten ? a < 9.2 : a < -1.8 && b > 4.4);   // unten ist das Stiegenloch schon vom Schankraum aus zu sehen
    const durch = bereit && unten ? clamp((26 - d) / 8, 0, 1) : 0; paneA.opacity = 1 - durch * 0.62; paneA.depthWrite = paneA.opacity > 0.99;
    show(eg, bereit && (unten ? hier || durch > 0 : stiege)); show(og, bereit && (stock === 1 || (hier && stiege)));
    show(hofA, true);
    for (const o of orte) o.t.gone = !bereit || !!M || o.og !== stock || (o.og ? !gebiet(a, b) : !hier) || Math.abs(player.y - Y0) > 9;
    if (!eg.visible && !og.visible) return;
    const fl = Math.sin(t * 7.1) * 0.5 + Math.sin(t * 12.7) * 0.3 + Math.sin(t * 3.3) * 0.2; glowS.color.setScalar(1.25 + fl * 0.09); for (const [i, h] of hoefe.entries()) h.p.material.opacity = h.op * (1 + (i % 2 ? 0.2 : 0.06) * fl);
    if (!eg.visible) return;
    if (seil && GLOCKE.t < 0) seil.rotation.z = Math.sin(t * 0.9) * 0.008;
    const kocht = M?.art === 'kocht'; dampf.forEach((s, i) => { const ph = (t * 0.4 + s.userData.ph) % 1; s.position.set(Math.sin(t * 1.6 + i) * 0.05, 0.08 + ph * 0.55, 0); s.scale.setScalar(0.14 + ph * 0.3); s.material.opacity = Math.min(1, ph * 5) * (1 - ph) * (kocht ? 0.32 : 0.2); });
    const fd = Math.hypot(a - 4, b - 5); show(leuteG, fd < 22);
    if (leuteG.visible && !reduced) for (const f of leute) { const P = f.P, q = t + f.ph; if (P.head) { const nahP = Math.hypot(a - f.a, b - f.b) < 3.2 && hier, zuP = nahP ? clamp(Math.atan2(Math.sin(blick(f.a, f.b, [a, b]) + Math.PI - f.g.rotation.y), Math.cos(blick(f.a, f.b, [a, b]) + Math.PI - f.g.rotation.y)), -0.8, 0.8) : Math.sin(q * 0.5) * 0.3; P.head.rotation.y += (zuP - P.head.rotation.y) * Math.min(1, dt * 4); P.head.rotation.x = Math.sin(q * 0.9) * 0.05; }
      if (f.hebt && P.armR) { const k = Math.max(0, Math.sin(q * 0.35) - 0.82) / 0.18; P.armR.rotation.x = -1.1 - k * 0.8; } else if (f.id === 'koechin' && P.armR) { P.armR.rotation.x = -1.0 + Math.sin(q * 3.2) * 0.12; P.armL.rotation.x = -0.5; } else if (f.id === 'wirt' && P.armR) { P.armR.rotation.x = -0.85 + Math.sin(q * 2.1) * 0.12; P.armL.rotation.x = -0.75; } else if (f.sitzt && P.armR) { P.armR.rotation.x = P.armL.rotation.x = -0.75 + Math.sin(q * 0.7) * 0.04; } }
  }

  // ---------- Ansicht von hinten (raumkamera.js) ----------
  // Räume je Stockwerk [a0, a1, b0, b1]: nur darin dürfen sich Möbel und Leute vor dem Wichtel auflösen, Wände und Decken nicht
  const STUBEN = [[[-2.1, 8.5, 0.5, 10.5], [-8.5, -2.4, 0.5, 6.5], [-8.5, -2.4, 6.8, 10.5], [9.4, 14, 4.4, 8.6], [9.4, 18.6, -0.6, 4.1], [14.3, 18.6, 4.1, 8.6]], [[-8.7, 8.7, 4.6, 6.1], [9.1, 18.7, 0, 7.9], [-8.7, -3.3, 6.3, 10.5]]];
  const amTreppenhaus = (a, b) => a < -2.4 && b > 6.3; let beide = false;   // beide: Stube und Obergeschoss waren schon einmal zusammen sichtbar, erst dann ist die Raumkarte vollständig
  const camBox = () => { beide ||= eg.visible && og.visible; const { a, b } = lok(), [a0, a1, b0, b1] = STUBEN[stock].find((q) => drin(a, b, q)) || [a, a, b, b], h = stock ? OG : 0.36; return houseBox({ id: 'gasthof', root: G, stamp: geladen + (beide ? 10 : 0), x: X0, y: Y0, z: Z0, rot: 0, r: [-10.4, 19, -0.15, 5.9, -11.4, 1.4], cut: [a0, a1, h + 0.1, h + 1.9, -b1, -b0] }); };
  const inRoom = (x, y, z) => { const a = x - X0, b = Z0 - z, h = y - Y0, t = amTreppenhaus(a, b); return h > (stock && !t ? OG + 0.05 : 0.1) && h < (stock || t ? 5.8 : 2.85) && (stock ? RAEUME.slice(0, 2) : RAEUME).some((q) => drin(a, b, q)); };

  const tuerV = wx(-0.2, -1.2), kamin = [[16.5, 7.6], [-1.9, 5.4]];
  return {
    get on() { return !!M; }, get here() { return hier; }, get level() { return stock; }, get eng() { return hier || stock === 1 || !!M; }, walk, update, collide, lift, covers, escape, camBox, inRoom,
    /** Ofenbank und Reifenrutsche für die Ansicht von hinten; sonst null: am Herd, am Fernrohr und im Matratzenlager unter der Dachschräge schaut man selbst */
    get tp() { return M?.art !== 'sitzt' && M?.art !== 'rutscht' ? null : { art: M.art, at: M.pos, yaw: M.platz ? blick(M.platz.a, M.platz.b, M.platz.zu) + Math.PI : Math.atan2(_t.x, _t.z), v: M.v || 0, reifen }; },
    /** auf Holz (Stube, Söller, Balkon)? für Schrittgeräusch und Fußspuren */
    get dielen() { return hier || stock === 1; },
    /** Abstand zum Kamin oder Kachelofen (Feuerknistern) */
    fireDist: () => { if (!hier || stock) return 99; const { a, b } = lok(); return Math.min(...kamin.map(([x, y]) => Math.hypot(a - x, b - y))) * 1.8; },
    /** Hindernisse für den Pistenbully (Kreise entlang des Umrisses) */
    kreise: KLOTZ.flatMap(([a0, a1, b0, b1]) => { const L = [], n = Math.max(1, Math.round((a1 - a0) / 1.6)), m = Math.max(1, Math.round((b1 - b0) / 1.6)); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) if (!i || !j || i === n || j === m) { const p = wx(a0 + (a1 - a0) * i / n, b0 + (b1 - b0) * j / m); L.push({ x: p.x, z: p.z, r: 1.2 }); } return L; }).concat(trog.filter((p) => p.y - Y0 < 2.6).map((p) => ({ x: p.x, z: p.z, r: 1.5 }))),
    /** Abbruch von außen (Übersicht, Türchen) */
    exit: () => { ende(); stock = 0; hoehe = 0; },
    place: { x: X0, z: Z0, y: Y0, front: { ...tuerV }, tuer: wx(-0.2, 0), kontur: [[-9.2, -0.2], [9, -0.2], [9, -1.2], [19.2, -1.2], [19.2, 9.2], [9, 9.2], [9, 11.2], [-9.2, 11.2]].map(([a, b]) => [X0 + a, Z0 - b]) },
    // Hilfen für automatische Tests und Bilder
    info: () => ({ y: +(camera.position.y - Y0 - EYE).toFixed(3), hier, stock, hoehe: +hoehe.toFixed(3), geladen, stufe: stufeF, art: M?.art || null, phase: M?.phase || null, s: M?.s, v: M?.v, nr: M?.nr, kocht: M?.art === 'kocht' ? [M.stufe, M.n] : null, at: lok(), tueren: TUEREN.map((q) => [q.n, +q.k.toFixed(2)]), knopf: prompt?.label || null, orte: orte.filter((o) => !o.t.gone).map((o) => o.t.label), eg: eg.visible, og: og.visible, schmarrn: S.schmarrn }),
    at: (a, b, zu = null, og1 = 0, pitch = -0.05) => { ende(); const p = wx(a, b); player.x = p.x; player.z = p.z; player.vx = player.vz = 0; if (zu) player.yaw = blick(a, b, zu); player.pitch = pitch; stock = og1; collide(); return lok(); },
    /** Fernrohr auf einen eigenen Ausschnitt richten: von, auf = [x, Höhe über Boden, z] */
    richte: (von, auf, f = 46) => { if (M?.art === 'schaut') { M.blind = 0.5; M.hin = { hol: ziel(auf[0], auf[1], auf[2], 0, f, von) }; } },
    act: (k) => ({ ofen: () => setze(OFENBANK, 'sitzt', OFEN[0]), schmarrn: koche, ruehre, glocke: laeute, lager: () => setze(LAGER, 'liegt', TRAEUME[0]), fernrohr: schaue, schwenk, rutsche, ende })[k]?.(), lade, wx,
    pruefe: (a, b, og1) => { const p0 = [player.x, player.z, stock, hoehe]; const p = wx(a, b); player.x = p.x; player.z = p.z; stock = og1; collide(); const r = { ...lok(), hoehe, stock }; [player.x, player.z, stock, hoehe] = p0; return r; },
  };
}

// ---------- Laternenweg vom Lift und Gasthof zur Schanzenbahn, mit Feuerschale und Schneemann ----------
const WEG = [[31.6, -322], [40, -321.8], [48, -322.4], [53.2, -323.4], [58, -324], [63, -324.6], [69, -328], [77, -331], [86, -331.2]], LATERNEN = [[34, -320.1], [41, -320], [48.4, -320.6], [64, -326.8], [71.5, -331], [79.5, -329.2]];
export const FEUERSCHALE = { x: 48.2, z: -328.6 }, FROSTL = { x: 45.3, z: -324.6 };
/** Tannen, die für den freien Blick vom Lift aufs Haus weichen (x, z, r); einzelne Gruppen und der Rand bleiben stehen */
export const lichtung = (x, z, r) => x > 37 && x < 54 && z < -216 && z > -322 && ![[39.5, -226, 4], [51.5, -240, 3.6], [40, -256, 4], [52, -272, 3.2], [38.6, -285, 3]].some(([a, b, d]) => Math.hypot(x - a, z - b) < d);
export function createHuettenweg({ scene, camera, heightAt, meshH, playerBlockers, glowTex, softTex, clearArea, audio, reduced = false }) {
  const H = meshH || heightAt, g = new THREE.Group(); scene.add(g); const st = new THREE.Group(); g.add(st);
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c }), holz = lam(0x6a4326), eisen = lam(0x33302f), schnee = powder(lam(0xf4f8ff)), stein = lam(0x8d8f98), licht = new THREE.MeshBasicMaterial({ color: 0xffc46a });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); st.add(o); return o; };
  // Gewalzter Weg: liegt genau auf dem gezeichneten Boden, läuft an den Rändern weich aus
  const c = new THREE.CatmullRomCurve3(WEG.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5), L = c.getLength(), n = Math.round(L / 0.8), K = 6, B = 1.5, pos = [], idx = [], uv = [];
  for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n); for (let k = 0; k <= K; k++) { const o = (k / K * 2 - 1) * B; pos.push(p.x - t.z * o, 0, p.z + t.x * o); uv.push(k / K, i * 0.8 / 2.4); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k; idx.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1); }
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; { const q = cv.getContext('2d'), rand = q.createLinearGradient(0, 0, 128, 0); q.fillStyle = '#cfdcf6'; q.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 8) { q.fillStyle = 'rgba(110,130,190,.32)'; q.fillRect(0, y, 128, 3); q.fillStyle = 'rgba(255,255,255,.6)'; q.fillRect(0, y + 4, 128, 2); } q.globalCompositeOperation = 'destination-in'; for (const [o, a] of [[0, 0], [0.2, 0.9], [0.8, 0.9], [1, 0]]) rand.addColorStop(o, `rgba(0,0,0,${a})`); q.fillStyle = rand; q.fillRect(0, 0, 128, 128); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  const auflage = (geo, h) => (meshH?.axis ? drapeOnGrid(geo, meshH.axis, meshH, h) : geo); { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); w.setIndex(idx); const m = new THREE.Mesh(auflage(w, 0.04), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0x2a3860, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.userData.noAO = true; g.add(m); }
  // Laternen: Pfosten mit Schneehaube, Lichthof und Schein am Boden (keine echten Lichter)
  const hof = [], poolM = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const schein = (x, z, r) => { const m = new THREE.Mesh(auflage(new THREE.PlaneGeometry(2 * r, 2 * r).rotateX(-Math.PI / 2).translate(x, 0, z), 0.06), poolM); m.userData.noAO = true; g.add(m); return m; };
  for (const [x, z] of LATERNEN) { const y = H(x, z); add(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 8), holz, x, y + 1, z); add(new THREE.BoxGeometry(0.3, 0.05, 0.3), eisen, x, y + 2.2, z); add(new THREE.BoxGeometry(0.2, 0.28, 0.2), licht, x, y + 2.36, z); for (const s of [-1, 1]) for (const q of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.3, 0.03), eisen, x + s * 0.11, y + 2.36, z + q * 0.11); add(new THREE.ConeGeometry(0.26, 0.18, 4), schnee, x, y + 2.6, z, 0, Math.PI / 4); hof.push(x, y + 2.36, z); playerBlockers.push({ x, z, r: 0.18 }); schein(x, z, 2.7); clearArea?.(x, z, 1.2); }
  // Feuerschale mit zwei halben Stämmen als Bänke, daneben ein Schneemann
  const F = FEUERSCHALE, fy = H(F.x, F.z); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; add(new THREE.DodecahedronGeometry(0.2, 0), stein, F.x + Math.cos(a) * 0.62, fy + 0.06, F.z + Math.sin(a) * 0.62, a, a * 2, 0); }
  add(new THREE.CylinderGeometry(0.62, 0.36, 0.3, 18, 1, true), eisen, F.x, fy + 0.42, F.z); add(new THREE.CylinderGeometry(0.36, 0.3, 0.05, 14), eisen, F.x, fy + 0.28, F.z); for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.07, 0.08, 0.75, 7), holz, F.x, fy + 0.5 + i * 0.03, F.z, 1.2, i * 0.8, 0);
  playerBlockers.push({ x: F.x, z: F.z, r: 0.85 }); schein(F.x, F.z, 3.4); clearArea?.(F.x, F.z, 3);
  for (const a of [0.9, 2.5]) { const x = F.x + Math.cos(a) * 1.9, z = F.z + Math.sin(a) * 1.9, y = H(x, z); add(new THREE.CylinderGeometry(0.2, 0.22, 1.7, 12).rotateX(Math.PI / 2), holz, x, y + 0.4, z, 0, -a, 0); add(new THREE.BoxGeometry(0.26, 0.05, 1.5), schnee, x, y + 0.6, z, 0, -a, 0); for (const s of [-0.55, 0.55]) add(new THREE.CylinderGeometry(0.14, 0.16, 0.5, 8), holz, x - Math.sin(a) * s, y + 0.1, z + Math.cos(a) * s); playerBlockers.push({ x, z, r: 0.55 }); }
  mergeStatic(st, true);
  const man = buildSnowman(0x2f6b3a); man.position.set(FROSTL.x, H(FROSTL.x, FROSTL.z) - 0.03, FROSTL.z); man.rotation.y = Math.atan2(50 - FROSTL.x, -318 - FROSTL.z); g.add(man); playerBlockers.push({ x: FROSTL.x, z: FROSTL.z, r: 0.6 }); clearArea?.(FROSTL.x, FROSTL.z, 1.5);
  hof.push(F.x, fy + 0.8, F.z); const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hof, 3)); const hm = new THREE.Points(hg, new THREE.PointsMaterial({ map: glowTex(), color: 0xffb060, size: 1.9, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); hm.userData.noAO = true; g.add(hm);
  const flammen = [[0xff5a14, 0.34], [0xff9a2a, 0.27], [0xffe07a, 0.17]].map(([c, r], i) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })); q.userData.r = r; q.userData.i = i; g.add(q); return q; });
  return {
    len: L, group: g, way: c, lamps: LATERNEN.map(([x, z]) => ({ x, z })), pts: Array.from({ length: 25 }, (_, i) => { const p = c.getPointAt(i / 24); return { x: p.x, z: p.z }; }),
    update() { const d = Math.hypot(Math.max(0, Math.abs(camera.position.x - 59) - 28), camera.position.z + 325), v = d < (scene.fog?.far ?? 115) + 6; if (g.visible !== v) g.visible = v; if (!v) return; const t = performance.now() / 1000; for (const q of flammen) { const { r, i } = q.userData, f = reduced ? 0 : Math.sin(t * (9 + i * 3.7)) * 0.12 + Math.sin(t * (5.3 + i)) * 0.1; q.position.set(F.x + (reduced ? 0 : Math.sin(t * (3 + i) + i) * 0.05), fy + 0.62 + r * 0.9 + f * 0.2, F.z); q.scale.set(r * 2.6 * (1 - f * 0.4), r * 4.6 * (1 + f), 1); } poolM.opacity = 0.34 + (reduced ? 0 : Math.sin(t * 7.3) * 0.02); },
    fireDist: () => Math.hypot(camera.position.x - F.x, camera.position.z - F.z),
  };
}
