// Nordpol: großes Finale des PolarXpress, ab Heiligabend (24.12. bis Jahresende). Der Nordpol ist eine eigene, abgelegene Welt (eigene Szene,
// eigene Koordinaten ab x = 3000, eigener Himmel mit Nordlicht, eigener Schneefall) und existiert nur, solange man dort ist.
// Fahrt: Route 'nordpol' (Dorfstrecke wie die Runde) -> im Bergtunnel Überblendung -> Route 'np-hin' (Nordpolstrecke aus dem Südportal des Bergrückens
// bis zum Bahnhof „Nordpol“) -> Halt. Heim: 'np-heim' (weiter um den Platz herum ins Nordportal) -> Überblendung -> 'heim' (aus dem Bergtunnel zum Dorfbahnhof).
// Am Nordpol: Platz mit dem rot-weißen Pfahl, großer Baum, begehbare Werkstatt unter der Glaskuppel (Förderband, Werkbänke, Wichtel bei der Arbeit),
// Schlitten mit Rentieren. Kuppel, Berg mit Haus, Rutsche, Startbahn und Wälder baut npland.js.
// Der Weihnachtsmann wartet am Pfahl und schenkt das erste Geschenk von Weihnachten: das silberne Glöckchen (localStorage 'bell'); danach startet sein Schlitten.
// Tiere (Eisbären, Walross, Pinguine, Husky-Gespann, fliegende Rentiere) in arctic.js, die wechselnden Nordlichter in aurora.js.
// Mitmachen: Husky-Schlitten selbst lenken (huskyrun.js), Schlittern auf der Eisfläche und Wettrutschen mit den Pinguinen (icerace.js).
// Dazu: das Goldene Buch neben dem Weihnachtsmann (npbook.js), das Postamt mit den Wunschzetteln (nppost.js), der Packtisch in der Werkstatt
// (nppack.js) und das Mitfliegen im Schlitten bis über das Dorf (npflight.js); Modelle dafür in npfun.glb.
// Die große Rutsche zum Selbstrutschen steht in npslide.js, die Hauptfiguren aus der Serie (Trixi, Jordi, Gilfi, Balbo) in npcast.js,
// Trixis Elfenflug in nptrixi.js, die Folge „Grantelbarts Streich“ in npquest.js; Rudolph, Thron und Grantelbart baut npfigures.js.
// Nach dem ersten Besuch sitzt der Weihnachtsmann auf seinem Thron in der Werkstatt.
// Das Glöckchen lässt sich überall läuten (Knopf 🔔, Taste G); Dorfbewohner und Rentiere in der Nähe reagieren.
// Geheimer Weg (erst ab der Freischaltung „nordpol“, ohne Hinweis im Dorf): mit dem Schneemobil in den Bergtunnel – Überblendung – heraus aus dem Südportal
// des Bergrückens. Am Nordpol fährt man querfeldein durch den Korridor bis zur Siedlung (eigene Kollision, flacher Boden), steigt ab, nutzt alles; zurück durch eines der beiden Portale
// (Überblendung), dann rollt man auf der anderen Seite aus dem Dorftunnel. Abbruch/Neuladen: das Mobil steht wieder an seinem Platz im Dorf.
// Der Zufallsstrom der Welt wird hier nie benutzt (Math.random bzw. eigener Zufall).
import * as THREE from 'three';
import { pickLooked } from './look.js';
import { loadModels, hasModel, instance } from './models.js';
import { buildPath } from './trainpath.js';
import { buildVillager, buildReindeer } from './characters.js';
import { mergeStatic, mountainGeometry } from './geom.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createArctic, ARCTIC_MODELS, ICE } from './arctic.js';
import { createHuskyRun } from './huskyrun.js';
import { createIceRace } from './icerace.js';
import { createAurora } from './aurora.js';
import { createPacking, PACK_SPOT } from './nppack.js';
import { createFlight } from './npflight.js';
import { createLand, runwayOutline, domeFloor, domeWall, DOME, CORRIDOR, dune } from './npland.js';
import { createSlide, SLIDE_SPOT } from './npslide.js';
import { createCast } from './npcast.js';
import { createTrixiFlight, TRIXI_SPOT } from './nptrixi.js';
import { createStreich } from './npquest.js';
import { buildRudy, buildThrone, addMoustache } from './npfigures.js';
import { snowTexture, buildNpGround } from './npground.js';
import { sparkle as glitter, drifts } from './detail.js';
import { api as server } from './api.js';

const OX = 3000;   // Ursprung des Nordpols (lokal: +z = Süden zum Bahnhof, Platz bei 0/0)
const ss = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// Strecke: Runde um die Siedlung, der Westteil liegt im Bergrücken (Tunnel). Eckpunkte [x, z, Ausrundung] lokal
const VERTS = [[-185, 46, 30], [70, 46, 30], [70, -50, 30], [-185, -50, 30]];
const PORTAL_X = -144, PLUG_X = -148.5;   // Portale an der Ostflanke des Bergrückens
const PLAT = { x0: -26, x1: 12, z0: 40.2, z1: 44.2, y: 0.35 };   // Bahnsteig (lokal), Gleismitte z = 46
const SANTA_SPOT = { x: 1.9, z: -1.7 }, SLEIGH = { x: 19, z: -6 }, THRONE = { x: -3.7, z: -19.3, yaw: 0.5, floor: 0.34 };
const RUDY_LINES = ['*leuchtet extra hell* Heute Nacht fliege ich ganz vorn! 🔴', 'Meine Nase? Die ersetzt jede Taschenlampe.', 'Die anderen haben früher gelacht. Jetzt wollen alle hinter mir fliegen.', 'Ein Möhrchen vor dem Start wäre nicht schlecht …'];
const BOOK = { x: -2.9, z: -2.6 }, POST = { x: 10.5, z: 17.5, ry: -Math.PI / 2 };   // Goldenes Buch neben dem Pfahl; Postamt am Weg vom Bahnsteig, Schalter nach Westen
// Wichtelhäuser: [x, z, Drehung, Sorte (0 Blockhaus, 1 rot mit Gaube, 2 Fachwerk mit Zuckerstangen)]
const HOUSES = [[-31, -12, Math.PI / 2, 0], [-29, 15, Math.PI / 2 - 0.35, 1], [33, 15, -Math.PI / 2 + 0.35, 2], [35, -24, -Math.PI / 2 + 0.1, 1], [-8, 19, Math.PI / 2, 2], [7.8, 23.5, -Math.PI / 2, 0]];
const ELF_NAMES = ['Pepe', 'Lotti', 'Fanni', 'Knut', 'Mila', 'Bo', 'Wilma', 'Jakob', 'Ida', 'Emil'];
const ELF_LINES = ['Pssst … das wird eine Überraschung!', 'Noch 3.271 Teddys bis heute Abend!', 'Ich bin hier für die Schleifen zuständig. Sehr wichtige Aufgabe!', 'Hast du den Weihnachtsmann schon getroffen? Er steht am rot-weißen Pfahl.',
  'Die Rentiere sind heute ganz zappelig.', 'Kling, klong, tock! Hörst du die Hämmer?', 'Wir Wichtel frieren nie – wir haben warme Socken.', 'Die Lieblingsfarbe vom Weihnachtsmann? Rot. Natürlich.'];
const SANTA_LINES = ['Ho ho ho! Da bist du ja! Willkommen am Nordpol! 🎅', 'Den ganzen Weg mit dem PolarXpress – durch den Berg und unter dem Nordlicht hindurch. Das traut sich nicht jeder!',
  'Bevor heute Nacht die Geschenke verteilt werden, darf ein Gast das allererste Geschenk von Weihnachten bekommen …', '… und dieses Jahr bist das du! Schau mal, was ich hier habe. ✨',
  'Ein silbernes Glöckchen vom Geschirr meiner Rentiere. Wenn du es läutest, spitzen sie die Ohren – ganz egal, wie weit weg sie sind.',
  'Pass gut darauf auf! Und jetzt muss ich los – heute Nacht ist viel zu tun. Frohe Weihnachten! 🎄'];
const GIFT_LINE = 4, SLED_LINE = 'Mit dem Schneemobil durch den Berg? Den geheimen Weg finden nur ganz wenige. Das traut sich nicht jeder!';
const SANTA_CHAT = ['Ho ho ho! Läutest du auch fleißig dein Glöckchen?', 'Die Wichtel sind dieses Jahr schneller als je zuvor!', 'Rudolf hat schon nach dir gefragt.', 'Gute Heimfahrt – und frohe Weihnachten!'];
const RING_LINES = ['Oh, ein Glöckchen! Jetzt ist wirklich Weihnachten! 🔔', 'Klingt das schön – wie vom Schlitten des Weihnachtsmanns!', 'Hörst du? Da klingt Weihnachten! ✨', 'Woher hast du das denn? Doch nicht etwa vom Nordpol?'];
const RING_DEER = ['*spitzt die Ohren* Das kenne ich! 🦌', 'Schnaub! Das klingt nach Zuhause!', 'Klingeling! Das ist doch vom Schlitten!'];
// Glatteis zu Fuß: so schnell (pro Sekunde) nähert sich das Tempo dem gewollten an – mit Steuern bzw. ohne (Ausrutschen). Gilt auch für den Teich im Dorf (world.js)
export const ICE_GRIP = { move: 1.3, idle: 0.35 };

export function createNorthPole(opts) {
  const { camera, player, train, audio, say, softTex, onThing, setPrompt, canStart, onStart, compile, figures, hearts, callSleigh, touch, focus } = opts;
  // Lichthof mit weichem Auslauf: der gemeinsame Verlauf endet am Rand zu steil, vor dem dunklen Himmel hier sähe man eine Scheibe
  let halo = null; const glowTex = () => halo ||= (() => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 20; i++) gr.addColorStop(i / 20, `rgba(255,255,255,${((1 - i / 20) ** 3 * 0.92 + 0.08 * Math.max(0, 1 - i / 3)).toFixed(4)})`);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const SM = opts.snowmobile || null;   // Schneemobil der Welt (geheimer Weg durch den Tunnel)
  const scene = new THREE.Scene();
  const $ = (id) => document.getElementById(id);
  const hudEl = $('np-hud'), fadeEl = $('np-fade'), fadeTxt = fadeEl?.querySelector('span'), cardEl = $('np-gift'), bellBtn = $('bell');
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const glow = (c, o, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(s, s, 1); return sp; };
  const W = (x, y, z) => new THREE.Vector3(OX + x, y, z);

  // ---------- Zustand (gespeichert) ----------
  const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* egal */ } };
  const B = rd('bell') || {}, V = rd('nordpol') || {};
  const hasBell = () => !!B.got;
  let bySled = false, sledDir = 1;   // Besuch mit dem Schneemobil (statt mit dem Zug); Richtung, in der man durch den Dorftunnel gefahren ist
  let open = false, active = false, ready = false, loading = null, fade = null, cer = null, cardOpen = false, lastRing = 0, lastCall = -1e9;

  // ---------- Strecke ----------
  const path = buildPath(VERTS.map(([x, z, R]) => ({ x: x + OX, z, R })));
  const NL = path.len, sAt = (x, z) => path.nearest(x + OX, z).s;
  const F = train.feature, T0 = F.tunnel.s, LV = F.len, STOPV = F.station.stop, STOP_OFF = STOPV - F.station.s;   // Dorf: Tunnelmitte, Rundenlänge, Halt (Lok-Position)
  const S_ST = sAt(0, 46), NP_STOP = S_ST + STOP_OFF, S_EXIT = sAt(PORTAL_X, 46), S_ENTRY = sAt(PORTAL_X, -50), NP_START = S_EXIT + 36;   // Halt wie im Dorf: Personenwagen am Bahnsteig
  const npTrack = { at: (s, o) => path.at(s, o), railY: () => 0.2, len: NL };

  // ---------- Routen (das Dorf kennt nur 'nordpol'; die übrigen sind intern) ----------
  const NP_FAST = 1.4, NP_ACC = 1.05;   // die lange Nordpol-Fahrt geht zügiger als die Dorfrunde (auch in den Langsamfahrstellen), Halte bremsen weich wie sonst
  const dorfSpeed = (s) => train.routes.dorf.speed(s) * NP_FAST;
  const OUT_SIGHTS = train.routes.dorf.sights.filter((g) => g.id !== 'bakery').map((g) => g.id === 'tunnel' ? { ...g, text: '⛰️ Festhalten! Heute nehmen wir im Bergtunnel die geheime Abzweigung – zum Nordpol! ✨' } : g);
  train.addRoute({ id: 'nordpol', name: 'Zum Nordpol', emoji: '🎅', available: () => open, start: STOPV, len: LV, accel: NP_ACC, speed: dorfSpeed, sights: OUT_SIGHTS,
    boardText: '🎅 Heute geht es zum Nordpol! Such dir einen Fensterplatz – die Fahrt geht durch den Bergtunnel.', departText: 'Abfahrt zum Nordpol! 🎅🚂',
    onDepart: () => { ensure(); onThing?.('np-depart'); },
    tick: (api) => { const r = api.ride(); if (!fade && r.on && r.sL - 14 >= T0 - 17) startFade('to'); } });
  train.addRoute({ id: 'np-hin', name: 'Nordpol', hidden: true, foreign: true, available: () => false, track: npTrack, start: NP_START, len: NP_STOP - NP_START, accel: NP_ACC, speed: () => 6.25 * NP_FAST,
    sights: [{ s: S_EXIT + 23, id: 'aurora', text: '🌌 Schaut nach oben – Nordlichter! So weit im Norden waren wir noch nie.' }, { s: S_ST - 78, id: 'lights', text: '🎄 Links leuchtet es: der Nordpol! Seht ihr die große Glaskuppel? Das ist die Werkstatt!' },
      { s: S_ST - 32, id: 'np-station', text: '🎅 Nächster Halt: Nordpol! Bitte alle aussteigen – der Weihnachtsmann wartet schon.' }],
    onArrive: (api) => arriveNP(api) });
  train.addRoute({ id: 'np-heim', name: 'Heimfahrt', hidden: true, foreign: true, available: () => false, track: npTrack, start: NP_STOP, len: NL, accel: NP_ACC, speed: () => 6.5 * NP_FAST, departText: 'Abfahrt ins Dorf! 🏠🚂',
    sights: [{ s: NP_STOP - 2, id: 'bye', text: '👋 Tschüss, Nordpol! Winkt den Wichteln zu!' }, { s: S_ST + 120, id: 'deer', text: '🦌 Da drüben an der Futterkrippe stehen Rentiere – eins hat eine leuchtend rote Nase.' },
      { s: S_ENTRY - 155, id: 'workshop', text: '🏰 Da oben auf dem Berg: das Haus des Weihnachtsmanns – und die Rutsche hinunter zur Werkstatt!' }, { s: S_ENTRY - 45, id: 'mountain', text: '⛰️ Gleich geht es in den Berg – auf der anderen Seite ist unser Dorf!' }],
    tick: (api) => { const r = api.ride(); if (!fade && r.on && r.sL - 14 >= S_ENTRY - 2) startFade('home'); } });
  // Heimfahrt ab dem Tunnelausgang: nur noch ein kurzes Stück, deshalb langsam und mit einer Ansage
  train.addRoute({ id: 'heim', name: 'Heim', hidden: true, available: () => false, start: T0 + 15, len: LV - (T0 + 15) + STOPV, accel: NP_ACC, speed: (s) => Math.min(dorfSpeed(s), 5),
    sights: [{ s: T0 + 1, id: 'back', text: '🏠 Wieder im Bergtunnel – gleich sind wir zu Hause!' }],
    onArrive: (api) => { api.arriveHome(false); api.say('Dorfbahnhof! Willkommen zu Hause! 🏠'); onThing?.('np-home', { bell: hasBell() }); } });
  const npStop = { id: 'nordpol', hold: true, route: 'np-heim', fl: PLAT.y,
    spot: () => ({ x: OX - 2.1, z: 43.2, yaw: 0, fl: PLAT.y }), board: (p) => p,
    crew: (c) => { scene.add(c); c.position.set(OX - 0.9, PLAT.y, 43.3); c.rotation.y = -0.6; },
    boardText: '🏠 Heimfahrt ins Dorf – such dir einen Fensterplatz!', arrivedText: '🎅 Nordpol! Aussteigen an der Tür – der Weihnachtsmann wartet am Pfahl.' };
  function arriveNP(api) {
    api.halt(npStop); api.say('Nordpol! Alle aussteigen, bitte! 🎅'); V.visits = (V.visits | 0) + 1; wr('nordpol', V);
    train.ticketStamp('🎅 Gestempelt: Nordpol!');
    onThing?.('np-arrive', { first: V.visits === 1, bell: hasBell() });
  }

  // ---------- Laden und Aufbauen (erst bei Bedarf) ----------
  function ensure() {
    return loading ||= (async () => {
      try { await loadModels(['nordpol', 'npfun', 'npdome', 'trackside', 'villager', 'reindeer', 'rabbit', 'fox', ...ARCTIC_MODELS].filter((n) => !hasModel(n))); } catch { /* Rückfall */ }
      build(); ready = true;
      try { await Promise.race([compile?.(scene), new Promise((r) => setTimeout(r, 4000))]); } catch { /* dann eben beim ersten Bild */ }
      return true;
    })();
  }

  // ---------- Bau ----------
  const M = {};
  function fixMats(root) {
    root.traverse((o) => {
      if (!o.isMesh) return; const n = o.material.name, vc = !!o.geometry.attributes.color, c = o.material.color;
      if (n === 'window') o.material = M['win' + vc] ||= new THREE.MeshBasicMaterial({ color: (vc ? new THREE.Color(1, 1, 1) : c.clone()).multiplyScalar(1.4), vertexColors: vc });
      else if (n === 'shine') o.material = M['shine' + vc] ||= new THREE.MeshBasicMaterial({ color: (vc ? new THREE.Color(1, 1, 1) : c.clone()).multiplyScalar(1.8), vertexColors: vc });
      else if (n === 'fairy') o.material = M.fairy ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(1.4), vertexColors: true });
      else if (n === 'silver') o.material = M.silver ||= new THREE.MeshPhongMaterial({ color: 0xdfe6f0, specular: 0xffffff, shininess: 80, vertexColors: false, emissive: 0x2a3040 });
      else if (n === 'glass') o.material = M.glass ||= new THREE.MeshLambertMaterial({ color: 0xd8eaff, transparent: true, opacity: 0.13, depthWrite: false });
      else if (n === 'headlight' || n === 'signal') o.material = M.head ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff3c4).multiplyScalar(2) });
    });
    return root;
  }
  // Wichtelhäuser: Rundholz mit Rinde, Moos am Fuß und Schnee auf den Stämmen; Fenster mit Vorhängen, Eisblumen und Motiv (wie die Dorffenster, aber ohne UVs: Muster aus der Lage im Modell)
  const HASH = 'float nh(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); } float nz(vec2 p) { vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nh(p), nh(p + vec2(1.0, 0.0)), f.x), mix(nh(p + vec2(0.0, 1.0)), nh(p + vec2(1.0, 1.0)), f.x), f.y); }';
  const logMat = () => M.log ||= (() => { const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = transformed; vWn = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vWn; float sH = 0.0;\n' + HASH).replace('#include <color_fragment>', `#include <color_fragment>
{ float ratio = diffuseColor.g / max(diffuseColor.r, 0.001), wood = step(0.3, ratio) * step(ratio, 0.7) * step(0.08, diffuseColor.r) * step(diffuseColor.r, 0.4);
  float k = clamp(1.0 - length(fwidth(vP)) * 40.0, 0.0, 1.0);   // Rillen feiner als ein Pixel: ausblenden
  float rind = nz(vec2(vP.y * 34.0, (vP.x + vP.z) * 2.2)) * 0.6 + nz(vec2(vP.y * 90.0, (vP.x - vP.z) * 5.0)) * 0.4;
  diffuseColor.rgb *= mix(1.0, 1.0 + 0.9 * (rind - 0.35), wood * k);
  float moss = (1.0 - smoothstep(0.3, 0.85, vP.y)) * smoothstep(0.35, 0.7, nz(vP.xz * 7.0 + vP.y * 3.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.16, 0.05), wood * moss * 0.6);
  float cap = smoothstep(0.45, 0.8, vWn.y + (nz(vP.xz * 11.0) - 0.5) * 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.98), wood * cap);
  if (diffuseColor.b > diffuseColor.r * 1.02 && diffuseColor.r > 0.55) {   // Dachschnee: Zonen und weiche Mulden wie am Boden
    vec2 q = vP.xz + vP.y * 0.7; float z = length(vViewPosition);
    diffuseColor.rgb *= vec3(0.94, 0.95, 0.98) * (0.84 + 0.2 * nz(q * 0.7) + 0.14 * nz(q * 2.1 + 7.0));
    sH = (nz(q * 1.7) * 0.07 + nz(q * 4.3 + 5.0) * 0.022) * (1.0 - smoothstep(14.0, 30.0, z)); } }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dFdx(sH) * r1 + dFdy(sH) * r2)); }`);
    };
    m.customProgramCacheKey = () => 'np-log'; return m; })();
  const winMat = () => M.cwin ||= (() => { const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = transformed;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;\n' + HASH).replace('#include <color_fragment>', `#include <color_fragment>
{ float u = (abs(vP.x) - 1.45) / 0.9 + 0.5, v = (vP.y - 0.95) / 0.8, s = step(0.0, vP.x);
  vec3 c = mix(vec3(1.0, 0.6, 0.24), vec3(1.0, 0.9, 0.55), smoothstep(0.0, 1.0, v) * 0.85 + 0.1);
  float cw = 0.2 + 0.05 * sin(v * 12.0), cur = 1.0 - smoothstep(cw - 0.03, cw, min(u, 1.0 - u));   // Vorhänge mit Falten
  c = mix(c, vec3(0.62, 0.15, 0.12) * (0.78 + 0.22 * sin(u * 70.0)), cur);
  if (s > 0.5) { float st = step(abs(u - 0.5), 0.035) * step(0.12, v) * step(v, 0.45); float fl = 1.0 - smoothstep(0.0, 0.055, length(vec2((u - 0.5) * 0.9, v - 0.52)));   // Kerze
    c = mix(c, vec3(0.97, 0.92, 0.8), st * (1.0 - cur)); c = mix(c, vec3(1.0, 0.95, 0.6), fl * (1.0 - cur)); }
  else { float w = 0.2 * (1.0 - clamp((v - 0.12) / 0.55, 0.0, 1.0)); float tr = step(abs(u - 0.5), w) * step(0.12, v) * step(v, 0.67);   // Tannenbaum
    c = mix(c, vec3(0.1, 0.35, 0.2), tr * (1.0 - cur)); c = mix(c, vec3(1.0, 0.85, 0.3), tr * step(0.9, nh(floor(vec2(u, v) * 16.0))) * (1.0 - cur)); }
  float fr = max(1.0 - smoothstep(0.0, 0.42, length(vec2(u, v * 0.9))), 1.0 - smoothstep(0.0, 0.42, length(vec2(1.0 - u, v * 0.9))));   // Eisblumen in den unteren Ecken
  fr *= 0.55 + 0.45 * sin(atan(v, u) * 13.0 + nz(vec2(u, v) * 9.0) * 4.0);
  c = mix(c, vec3(0.92, 0.97, 1.0), clamp(fr, 0.0, 1.0) * 0.8);
  diffuseColor.rgb = c * 0.95; }`);
    };
    m.customProgramCacheKey = () => 'np-cottage-win'; return m; })();
  const cottageLook = (c) => { c.traverse((o) => { if (!o.isMesh) return; if (o.material === M.wintrue || o.material === M.winfalse) o.material = winMat(); else if (o.material.name === 'paint') o.material = logMat(); }); return c; };
  let NPM = null;
  const part = (n) => { if (!NPM) return null; const o = NPM.getObjectByName(n); if (!o) return null; const c = o.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); return fixMats(c); };
  const put = (o, x, y, z, ry = 0) => { o.position.set(OX + x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  const box = (w, h, d, mat, x, y, z, ry = 0) => put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, ry);

  // Kollision (lokal): Kreise [x, z, r], Kästen [x0, x1, z0, z1], gedrehte Kästen [cx, cz, hx, hz, rot]
  const CIRC = [], BOXES = [], OBOX = [];
  const lamps = [], smokes = [], fairyGlows = [], elves = [], belt = [], deer = [], sparks = [];
  let land = null, slide = null, trixi = null, quest = null, cast = null, rudy = null, santa = null, sleighG = null, bellObj = null, sky = null, snow = null, aurora = null, hallLight = null, arctic = null, husky = null, race = null, packing = null, flight = null;
  const lampAt = [], lampL = []; let lampN = 0, auroraN = 2;
  let slideElf = null, postElf = null, packElf = null, stampObj = null; const letters = [];
  const SL = { state: 'parked', t: 0, curve: null, len: 1, box: [SLEIGH.x - 1.9, SLEIGH.x + 8.8, SLEIGH.z - 1.1, SLEIGH.z + 1.1] };

  const activity = () => (husky?.on ? husky : race?.on ? race : packing?.on ? packing : flight?.on ? flight : slide?.on ? slide : trixi?.on ? trixi : null);
  function stopActivity() { husky?.stop(true); race?.stop(true); packing?.stop(true); flight?.stop(true); slide?.stop(true); trixi?.stop(true); }
  function startDrive() { if (!cer && !activity()) { setP(null); husky.start(); paintHud(true); } }

  function build() {
    if (scene.children.length) return;
    NPM = hasModel('nordpol') ? instance('nordpol') : null;
    const rnd = rand(2412);
    // Himmel: Verlauf, Sterne, Nordlicht (die Gruppe folgt der Kamera = unendlich weit weg)
    scene.background = new THREE.Color(0x050b22);
    scene.fog = new THREE.Fog(0x14284a, 75, 330);
    sky = new THREE.Group(); scene.add(sky);
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(520, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x02051a) }, mid: { value: new THREE.Color(0x0a1d48) }, hor: { value: new THREE.Color(0x1d4a5e) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top,mid,hor; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(hor, mid, smoothstep(-0.02,0.25,h)); c = mix(c, top, smoothstep(0.2,0.8,h)); gl_FragColor = vec4(c,1.0); }' })));
    { const n = 1400, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rnd() * 6.283, e = 0.06 + Math.asin(rnd()) * 0.98, R = 480; p[i * 3] = Math.cos(a) * Math.cos(e) * R; p[i * 3 + 1] = Math.sin(e) * R; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      sky.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd6e0ff, size: 1.7, sizeAttenuation: false, fog: false, map: glowTex(), transparent: true, opacity: 0.85, depthWrite: false }))); }
    aurora = createAurora(sky, { quality: auroraN });
    // Licht
    scene.add(new THREE.HemisphereLight(0x9ab6ff, 0x3b4670, 0.75));
    const moon = new THREE.DirectionalLight(0xc8dcff, 1.75); moon.name = 'mond'; moon.position.set(-30, 45, 25); scene.add(moon, moon.target);
    hallLight = new THREE.PointLight(0xffc477, 22, 24, 1.4); hallLight.position.set(OX, 4.6, -26); scene.add(hallLight);
    { const l = new THREE.PointLight(0xffb060, 14, 18, 1.5); l.position.set(OX, 6.5, -35.5); scene.add(l); }
    // Boden: weite Schneefläche, außerhalb der Strecke sanfte Dünen
    { const g = new THREE.PlaneGeometry(1300, 1300, 90, 90); g.rotateX(-Math.PI / 2); const P = g.attributes.position, col = [];
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), d = Math.max(-200 - x, x - 85, -65 - z, z - 62, 0);
        const h = d > 0 ? ss(d, 0, 70) * (2.2 + 1.8 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017) + 1.2 * Math.sin(x * 0.07 + z * 0.05)) : 0; P.setY(i, h - 0.02);
        const k = 0.9 + 0.06 * Math.sin(x * 0.13 + z * 0.11) + 0.04 * rnd(); col.push(0.86 * k, 0.9 * k, 1.0 * k); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      put(new THREE.Mesh(g, drifts(glitter(lam(0xffffff, { vertexColors: true, map: snowTexture(1300 / 9) }), { scale: 12, density: 0.035 }))), 0, 0, 0); }
    // Berge am Horizont
    { const mtn = [], L = new THREE.Vector3(-30, 45, 25);
      for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + (rnd() - 0.5) * 0.2, R = 430 + rnd() * 80, h = 45 + rnd() * 60, r = 40 + rnd() * 35, rot = rnd() * 6;
        mtn.push(mountainGeometry(r * 1.25, h, (i * 0.377 + 0.11) % 1, { rock: 0x1c2c5c, snow: 0x5d6fa8, haze: 0x1a3050, light: L.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -rot) }).rotateY(rot).translate(OX + Math.cos(a) * R, -6, Math.sin(a) * R)); }
      scene.add(new THREE.Mesh(mergeGeometries(mtn), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))); }
    buildRidge(rnd); buildTrack();
    // Siedlung
    const st = part('np_station') || fbStation(); put(st, 0, 0, PLAT.z1);
    for (const n of ['st_lamp_1', 'st_lamp_2', 'st_lamp_3']) { const e = st.getObjectByName(n); if (e) { const gl = glow(0xffd090, 0.6, 1.7); gl.position.copy(e.position); st.add(gl); lamps.push(gl); } }
    const ws = part('np_workshop') || fbWorkshop(); put(ws, 0, 0, -26);
    { const anchors = []; ws.traverse((o) => { if (/^ws_toy_/.test(o.name)) anchors.push(o); });   // Lücken in den Regalen (nordpol.py): hier steht echtes Spielzeug statt Klötzen
      anchors.forEach((e, i) => { const t = part('toy_' + e.name.split('_')[2]); if (!t) return; t.position.copy(e.position); t.rotation.y = Math.sin(i * 2.7) * 0.35; t.scale.setScalar(1.1); ws.add(t); }); }
    for (const n of ['ws_light_1', 'ws_light_2', 'ws_light_3']) { const e = ws.getObjectByName(n); if (e) { const gl = glow(0xffd9a0, 0.55, 2.2); gl.position.copy(e.position); ws.add(gl); } }
    { const p = part('np_pole') || fbPole(); put(p, 0, 0, 0); const top = glow(0xffd25a, 0.7, 2.2); top.position.set(OX, 5.62, 0); scene.add(top); lamps.push(top); }
    { const t = part('np_tree') || fbTree(); put(t, -17, 0, -2); const sg = glow(0xffe08a, 0.85, 4.2); sg.position.set(OX - 17, 11.05, -2); scene.add(sg); fairyGlows.push(sg); }
    for (const [x, z, ry, sort] of HOUSES) {
      let c = part(['np_cottage', 'np_cottage_2', 'np_cottage_3'][sort]); if (c) cottageLook(c); else c = fbCottage(); put(c, x, 0, z, ry); OBOX.push([x, z, 2.95, 2.6, ry]);
      const e = c.getObjectByName(sort ? 'ct_smoke_' + sort : 'ct_smoke'); c.updateMatrixWorld(true); if (e) smokeAt(e.getWorldPosition(new THREE.Vector3()), 4);
      const front = (o, dx, y, dz) => { o.position.set(OX + x + Math.cos(ry) * dx + Math.sin(ry) * dz, y, z - Math.sin(ry) * dx + Math.cos(ry) * dz); scene.add(o); };
      front(glow(0xffc070, 0.6, 1.1), 0.78, 1.5, 2.4);   // Laterne neben der Tür
      for (const dx of [-1.45, 1.45]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb060, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); p.rotation.y = ry; front(p, dx, 0.05, 3.3); }   // Fensterlicht auf dem Schnee
    }
    for (const [x, z] of [[-3.4, 34], [3.4, 34], [-3.4, 25], [3.4, 25], [-3.4, 16], [3.4, 16], [10, -10], [-10.5, -9.5], [9.5, 9], [-9.5, 9], [-4.9, -12], [4.9, -12], [13.4, 0.8], [-39.6, 26.2], [-26.5, -18], [16, 21.5], [29.5, 19.5]]) {   // die letzten vier: Husky-Station, Eisbären, Eisfläche
      const l = part('np_lamp') || fbLamp(); put(l, x, 0, z); const gl = glow(0xffd090, 0.62, 2.2); gl.position.set(OX + x, 3.42, z); scene.add(gl); lamps.push(gl);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(OX + x, 0.04, z); scene.add(pool);
      CIRC.push([x, z, 0.3]); lampAt.push([OX + x, z]);
    }
    for (let i = 0; i < 3; i++) { const l = new THREE.SpotLight(0xffb55a, 0, 10, 1.3, 0.85, 1.1); l.visible = false; l.name = 'np-laterne'; scene.add(l, l.target); lampL.push(l); }
    lampCount(lampN);
    { const t = part('np_trough') || box(2, 0.7, 0.7, lam(0x8a5a32), 0, 0.35, 0); if (t.parent !== scene) put(t, 25, 0, -16, 0.2); else t.position.set(OX + 25, 0.35, -16); OBOX.push([25, -16, 1.15, 0.55, 0.2]); }
    // Rentiere an der Krippe
    for (const [x, z, ry] of [[24.2, -14.6, Math.PI + 0.1], [26.6, -17.6, 0.3]]) { const d = buildReindeer(false); put(d, x, 0, z, ry); deer.push({ g: d, x, z, ph: Math.random() * 6, eat: true, P: d.userData.parts }); CIRC.push([x, z, 0.75]); }
    buildSleigh(); buildCharacters(); buildBelt(); buildFun();
    // wartende Fahrgäste auf dem Bahnsteig: eine auf der Bank, einer steht (Kollision: BOXES bzw. CIRC)
    { const sitter = buildVillager({ coat: 0xc2587a, hat: 0x3fbf7f, scarf: 0xffc83d, hair: 0x6a4a30 }); const P = sitter.userData.parts; if (P.legL) { P.legL.rotation.x = -1.45; P.legR.rotation.x = -1.45; } put(sitter, -7.4, PLAT.y + 0.16, 41.12);
      put(buildVillager({ coat: 0x2f9e66, hat: 0xe5484d, scarf: 0xffffff }), -18, PLAT.y, 41.2, -0.4); }
    { const DOM = hasModel('npdome') ? instance('npdome') : null;
      land = createLand({ scene, OX, model: !!DOM, glow, glowTex, CIRC, OBOX, smokeAt, track: { len: NL, at: (s, p) => path.at(s, p) },
        part: (n) => { const o = DOM?.getObjectByName(n); if (!o) return null; const c = o.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); return fixMats(c); } });
      land.build(ws); }
    cast = createCast({ scene, OX, player, say, audio, onThing, hearts, sparkle, quest: () => quest, glow: (c, o, s) => glow(c, o, s), focus }); cast.build();
    trixi = createTrixiFlight({ scene, OX, player, camera, audio, say, onThing, glow, cast, sparkle, touch }); trixi.build();
    quest = createStreich({ scene, OX, player, say, audio, onThing, glow, sparkle, hearts, hasBell, CIRC, OBOX,
      ELF: (n) => { const c = cast.get(n); return c ? { x: c.g.position.x - OX, z: c.g.position.z, fig: cast.figureOf(c) } : null; },
      santa: { fig: () => santaFig(), sleigh: SLEIGH, known: () => !!V.cer,
        hold: () => { sleighG.position.set(OX + SLEIGH.x, 0, SLEIGH.z); sleighG.rotation.set(0, Math.PI / 2, 0); sleighG.visible = true; for (const s of SL.trail) s.material.opacity = 0; santa.throne = false; seatSanta(); SL.state = 'ready'; SL.t = 0; SL.invited = true; },
        release: () => { SL.t = -8; SL.invited = true; } } });
    quest.build();
    slide = createSlide({ scene, OX, player, camera, audio, say, onThing, glow, land, touch, elf: () => elfFig(slideElf) });
    arctic = createArctic({ scene, OX, player, audio, say, onThing, glow, softTex, CIRC, part, drive: () => startDrive(), focus });
    arctic.build();
    husky = createHuskyRun({ scene, OX, player, camera, audio, say, onThing, glow, rig: arctic.rig, collide: (q) => collide(q), touch });
    race = createIceRace({ scene, OX, player, camera, audio, say, onThing, glow, racers: arctic.racers, touch, glowTex, CIRC, OBOX, ground: dune, railDist: (x, z) => path.nearest(x + OX, z).d, elf: () => elfFig(slideElf) });
    buildNpGround({ scene, OX, CIRC, houses: HOUSES, runway: runwayOutline() });   // Platz, Wege und Randschmuck: erst jetzt, die Hindernisse stehen alle fest
    // Schneefall
    { const n = touch ? 500 : 900, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = OX + (Math.random() - 0.5) * 70; p[i * 3 + 1] = Math.random() * 24; p[i * 3 + 2] = (Math.random() - 0.5) * 70; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, map: softTex(), transparent: true, opacity: 0.85, depthWrite: false })); snow.frustumCulled = false; scene.add(snow); }
    // Glitzer fürs Glöckchen
    for (let i = 0; i < 24; i++) { const s = glow(i % 3 ? 0xffe9a0 : 0xffffff, 0, 0.3); s.visible = false; s.userData = { life: 0, v: new THREE.Vector3() }; scene.add(s); sparks.push(s); }
    // Kollision: Werkstatt (Rückwand mit Maschine, Einrichtung, Geschenkestapel), Bahnhof; die Kuppelwand prüft domeWall()
    BOXES.push([-10, 10, -38.6, -31.95], [-12.2, -9.9, -34.6, -31.95], [9.9, 12.2, -34.6, -31.95],
      [-8.4, 8.4, -29.95, -28.85], [-10.4, -8.4, -30.2, -28.2], [8.3, 10.4, -30.5, -28.3], [-9.5, -6.9, -26.75, -25.65], [-9.5, -6.9, -23.75, -22.65], [6.9, 9.5, -26.75, -25.65], [6.9, 9.5, -23.75, -22.65],
      [-19.6, -11.1, 34.6, 40.0], [-20.95, -19.05, 40.8, 41.35], [-7.95, -6.05, 40.8, 41.35], [3.55, 5.45, 40.8, 41.35], [9.8, 11.2, 40.7, 41.9]);
    CIRC.push([0, 0, 0.75], [-17, -2, 3.45], [-6.4, -21.4, 0.95], [11.2, 42.6, 0.45], [-18, 41.2, 0.3], [-23, 40.6, 0.22], [-10.6, -29.4, 0.75], [10.8, -28.2, 0.75], [11.3, -24.4, 0.75], [-11.4, -25, 0.75]);
    for (const x of [-10, -4, 2, 8]) CIRC.push([x, 40.7, 0.22]);
    for (const x of [-13, -1, 10]) CIRC.push([x, 40.6, 0.22]);
  }
  function smokeAt(p, n) { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe3ee, transparent: true, opacity: 0, depthWrite: false })); s.userData = { ph: i / n, p: p.clone() }; scene.add(s); smokes.push(s); } }

  // Bergrücken im Westen mit zwei Portalen (Modell der Dorfstrecke) und dunklem Pfropfen dahinter
  function buildRidge(rnd) {
    const nx = 46, nz = 70, x0 = -236, x1 = -138, z0 = -110, z1 = 104, pos = [], col = [], idx = [];
    const nz2 = (x, z) => Math.sin(x * 0.11 + z * 0.07) * 0.5 + Math.sin(x * 0.23 - z * 0.13) * 0.3 + Math.sin(z * 0.31) * 0.2;
    const H = (x, z) => { let h = 36 * ss(x, -145, -162) * ss(z, 102, 80) * ss(z, -108, -84) * (0.82 + 0.18 * nz2(x, z)) + 6 * ss(x, -150, -175) * nz2(x * 1.7, z * 1.3);
      for (const zt of [46, -50]) if (x > -160) h = Math.min(h, h * ss(Math.abs(z - zt), 3.4, 7.5) + (x < -149.5 ? 7 : 0)); return Math.max(0, h); };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, h = H(x, z); pos.push(OX + x, h - 0.05, z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal;
    for (let t = 0; t < P.count; t += 3) { const ny = N.getY(t), hy = (P.getY(t) + P.getY(t + 1) + P.getY(t + 2)) / 3, sn = ny > 0.72 || hy < 1.2, c = sn ? 0.93 + rnd() * 0.05 : [0.36, 0.3, 0.42, 0.33][t % 4]; for (let q = 0; q < 3; q++) col.push(c, c * (sn ? 1.0 : 1.03), c * (sn ? 1.06 : 1.16)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Mesh(g, lam(0xffffff, { vertexColors: true, flatShading: true })));
    const T = hasModel('trackside') ? instance('trackside') : null;
    for (const [z, turn] of [[46, 0], [-50, Math.PI]]) {
      const p = path.at(sAt(PORTAL_X, z));
      let o = T?.getObjectByName('tunnel')?.clone(true); if (o) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); fixMats(o); } else o = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 9).translate(0, 4.2, -4.5), lam(0x59606f));
      o.position.set(p.x, 0.2, p.z); o.rotation.y = Math.atan2(p.hx, p.hz) + turn; scene.add(o);
      const plug = new THREE.Mesh(new THREE.PlaneGeometry(7, 8), new THREE.MeshBasicMaterial({ color: 0x020206 })); plug.position.set(OX + PLUG_X, 3.8, z); plug.rotation.y = Math.PI / 2; scene.add(plug);
    }
  }
  // Gleis wie im Dorf: Schotterbett, Schwellen (Instanzen), zwei Schienen
  function buildTrack() {
    const N = Math.ceil(NL), dS = NL / N, _p = {}, pos = [], col = [], idx = []; let v0 = 0;
    for (let i = 0; i <= N; i++) { const s = i * dS; path.at(s, _p); const lx = _p.hz, lz = -_p.hx;
      for (const [q, c] of [[1.45, 0.86], [0.9, 0.7], [-0.9, 0.7], [-1.45, 0.86]]) { pos.push(_p.x + lx * q, 0.04 + (Math.abs(q) < 1 ? 0.03 : 0), _p.z + lz * q); const n = 0.92 + ((i * 7 + q * 13) % 5) * 0.015; col.push(c * n, c * n * 1.02, c * n * 1.08); }
      if (i < N) for (let k = 0; k < 3; k++) { const a = v0 + k, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); } v0 += 4; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const bed = new THREE.Mesh(g, lam(0xd6dbe8, { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); bed.frustumCulled = false; scene.add(bed);
    const n = Math.floor(NL / 0.72), sl = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.12, 0.24), lam(0x5a4636), n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { path.at(i * NL / n, _p); o.position.set(_p.x, 0.07, _p.z); o.rotation.set(0, Math.atan2(_p.hx, _p.hz), 0); o.updateMatrix(); sl.setMatrixAt(i, o.matrix); }
    sl.frustumCulled = false; scene.add(sl);
    const rp = [], rc = [], ri = []; let b0 = 0;
    const prof = [[-0.035, 0], [0.035, 0], [0.035, -0.045], [0.012, -0.06], [0.012, -0.12], [0.05, -0.13], [-0.05, -0.13], [-0.012, -0.12], [-0.012, -0.06], [-0.035, -0.045]], np = prof.length;
    for (const side of [0.75, -0.75]) for (let i = 0; i <= N; i++) { const s = i * dS; path.at(s, _p); const lx = _p.hz, lz = -_p.hx;
      for (const [px, py] of prof) { rp.push(_p.x + lx * (side + px), 0.2 + py, _p.z + lz * (side + px)); const c = py > -0.01 ? 0.92 : 0.42; rc.push(c, c, c * 1.06); }
      if (i < N) for (let k = 0; k < np; k++) { const a = b0 + k, b = b0 + (k + 1) % np, c = a + np, d = b + np; ri.push(a, c, b, b, c, d); } b0 += np; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.setIndex(ri); rg.computeVertexNormals();
    const rails = new THREE.Mesh(rg, lam(0xaab2c4, { vertexColors: true, side: THREE.DoubleSide })); rails.frustumCulled = false; scene.add(rails);
  }

  // Rückfall-Geometrie ohne Modell (schlicht)
  function fbGroup(parts) { const g = new THREE.Group(); for (const [w, h, d, c, x, y, z] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); g.add(m); } return g; }
  const fbStation = () => fbGroup([[28, 0.35, 4, 0x8a5a32, -2, 0.17, -2], [20, 0.2, 3.8, 0xe9f1ff, -1, 3.6, -2], [4.4, 2.7, 3.6, 0x2f6e4c, -13.4, 1.35, -6.2], [5, 1, 0.12, 0x1d2a5a, -1, 2.8, -0.5]]);
  const fbWorkshop = () => fbGroup([[22, 5.5, 0.4, 0xa8282e, 0, 2.75, -6.3], [0.4, 5.5, 13, 0xa8282e, -10.8, 2.75, 0], [0.4, 5.5, 13, 0xa8282e, 10.8, 2.75, 0], [7, 5.5, 0.4, 0xa8282e, -7.5, 2.75, 6.3], [7, 5.5, 0.4, 0xa8282e, 7.5, 2.75, 6.3],
    [23, 0.5, 14, 0xe9f1ff, 0, 5.8, 0], [21, 0.05, 12.4, 0xa77a4a, 0, 0.32, 0], [16.6, 0.9, 1, 0x3a3d48, 0, 0.5, -3.4]]);
  const fbPole = () => { const g = fbGroup([[0.34, 4.6, 0.34, 0xc4262e, 0, 2.6, 0]]); const b = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd25a })); b.position.y = 5.6; g.add(b); return g; };
  const fbTree = () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(3.4 - i * 0.6, 2.6, 10), lam(0x1d5a3c)); c.position.y = 1.6 + i * 1.8; g.add(c); } return g; };
  const fbCottage = () => fbGroup([[4.6, 2.4, 4, 0x8a5a32, 0, 1.2, 0], [5.2, 0.6, 4.6, 0xe9f1ff, 0, 3.1, 0], [1.6, 0.8, 0.05, 0xffcf7a, 0, 1.3, 2.03]]);
  const fbLamp = () => fbGroup([[0.12, 3.2, 0.12, 0x2a2a33, 0, 1.6, 0], [0.3, 0.4, 0.3, 0xffcf7a, 0, 3.4, 0]]);

  // ---------- Schlitten mit Rentieren ----------
  const reinMat = lam(0x5a2a1a), bellMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd060).multiplyScalar(1.5) });
  function buildSleigh() {
    sleighG = new THREE.Group(); put(sleighG, SLEIGH.x, 0, SLEIGH.z, Math.PI / 2);
    const s = part('np_sleigh') || fbGroup([[1.5, 0.8, 3.6, 0xc4262e, 0, 0.8, 0], [1.4, 0.1, 3.8, 0xe8b13a, 0, 0.08, 0]]); sleighG.add(s);
    SL.seat = s.getObjectByName?.('sl_seat')?.position.clone() || new THREE.Vector3(0, 0.95, -0.5);
    const spots = [[-0.62, 4.3], [0.62, 4.3], [-0.62, 6.2], [0.62, 6.2], [0, 8.1]];
    spots.forEach(([x, z], i) => { const d = i === 4 ? buildRudy(glow) : buildReindeer(false); d.scale.setScalar(0.95); d.position.set(x, 0, z); sleighG.add(d); const e = { g: d, x, z, ph: i * 1.7, sleigh: true, P: d.userData.parts }; deer.push(e); if (i === 4) rudy = e; });
    for (const sx of [-0.62, 0.62]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 6.2), reinMat); r.position.set(sx * 0.9, 0.95, 4.3); sleighG.add(r);
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), bellMat); b.position.set(sx * 0.9, 0.9, 2.4 + i * 1.2); sleighG.add(b); } }
    SL.trail = []; for (let i = 0; i < 14; i++) { const k = i / 13, sp = glow(i % 3 ? 0xffd27a : 0xfff1cf, 0, 0.9 * (1 - k * 0.7)); sp.position.set(Math.sin(i * 12.9) * 0.3, 0.6 + Math.sin(i * 4.1) * 0.3, -1.6 - k * 7); sp.userData.o = 0.75 * (1 - k) ** 1.4; sleighG.add(sp); SL.trail.push(sp); }
    // Flugbahn (Welt): Anlauf nach Osten, Steigen, eine Runde über dem Platz, dann hinauf ins Nordlicht
    const pts = [[SLEIGH.x, 0, SLEIGH.z], [SLEIGH.x + 12, 0.1, SLEIGH.z], [SLEIGH.x + 24, 2.5, SLEIGH.z - 2], [46, 9, -22], [36, 17, -44], [8, 22, -48], [-20, 25, -32], [-26, 27, -6], [-12, 29, 16], [16, 32, 18], [34, 38, 0], [70, 60, -50], [170, 110, -170], [300, 170, -300]];
    SL.curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => W(x, y, z)), false, 'centripetal'); SL.len = SL.curve.getLength();
  }

  // ---------- Weihnachtsmann, Wichtel, Förderband ----------
  const fig = (name, g) => ({ name, g, snowman: false, hop: 0, wave: 0 });
  function mkElf(i, x, z, yaw, role, extra = {}) {
    const C = [[0x2f9e66, 0xc4262e, 0xffffff], [0xc4262e, 0x2f9e66, 0xffd25a], [0x2f6fb3, 0xc4262e, 0xffffff], [0x2d8a5a, 0xffd25a, 0xc4262e], [0x8e1d26, 0x2f9e66, 0xf4f1e8]][i % 5];
    const g = buildVillager({ coat: C[0], hat: C[1], scarf: C[2], hair: [0x6a4a30, 0xc9a45a, 0x3a2a20][i % 3] }); g.scale.setScalar(0.62); selfLit(g); put(g, x, floorAt(x, z), z, yaw);
    const e = { ...fig(ELF_NAMES[i % ELF_NAMES.length], g), role, x, z, yaw, ph: i * 1.37, P: g.userData.parts, ...extra }; elves.push(e); return e;
  }
  // Unter der Mütze schluckt die Polarnacht die Gesichter: Weihnachtsmann und Wichtel leuchten ganz leicht von selbst (eigene Materialien, die Dorfbewohner bleiben, wie sie sind)
  const warm = new Map();
  const selfLit = (g) => g.traverse((o) => { const m = o.material; if (!m?.emissive || m.isMeshBasicMaterial) return; let k = warm.get(m.uuid);
    if (!k) { k = m.clone(); warm.set(m.uuid, k); k.customProgramCacheKey = () => m.customProgramCacheKey() + '|eigen';
      k.onBeforeCompile = (sh, r) => { m.onBeforeCompile(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.22;'); }; }   // über die Farbe des Bildpunkts: die Figuren tragen Vertexfarben
    o.material = k; });
  let boxTpl = null;
  function buildCharacters() {
    santa = fig('Weihnachtsmann', buildVillager({ coat: 0xc4262e, hat: 0xc4262e, scarf: 0xf6f4ee, hair: 0xf6f4ee, beard: true }));
    santa.g.scale.setScalar(1.3); put(santa.g, SANTA_SPOT.x, 0, SANTA_SPOT.z, 0.25); santa.P = santa.g.userData.parts; santa.state = 'wait'; santa.x = SANTA_SPOT.x; santa.z = SANTA_SPOT.z;
    { const belt = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.035, 6, 20), lam(0x1b1b22)); belt.rotation.x = Math.PI / 2; belt.position.y = 0.55; santa.g.add(belt);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd25a).multiplyScalar(1.2) })); buckle.position.set(0, 0.55, 0.3); santa.g.add(buckle); }
    selfLit(santa.g); if (santa.P.head) addMoustache(santa.P.head);
    bellObj = part('np_bell') || new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 12).translate(0, -0.06, 0), new THREE.MeshPhongMaterial({ color: 0xdfe6f0, shininess: 80 }));
    bellObj.scale.setScalar(1.6); bellObj.visible = false; scene.add(bellObj);
    { const gl = glow(0xffffff, 0.3, 0.3); gl.position.y = -0.06; bellObj.add(gl); }
    boxTpl = part('toy_box') || new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24).translate(0, 0.12, 0), lam(0x2f6fb3));
    // Werkbänke (Hall-Mitte 0/-26): je Seite zwei, Wichtel schauen zur Bank
    let i = 0;
    for (const [x, z, yaw] of [[-6.5, -26.2, -Math.PI / 2], [-6.5, -23.2, -Math.PI / 2], [6.5, -26.2, Math.PI / 2], [6.5, -23.2, Math.PI / 2]]) mkElf(i++, x, z, yaw, 'bench');
    for (const x of [-3, 3.5]) mkElf(i++, x, -28.25, Math.PI, 'belt');
    const route = [[0, -23], [0, -13], [5, -10], [13, -8.4], [16.2, -8.4]];
    for (const k of [0, 1]) { const e = mkElf(i++, 0, -23, 0, 'carry', { route, u: k * 0.5, carry: null }); const b = boxTpl.clone(true); b.scale.setScalar(1.6); b.position.set(0, 2.0, 0.1); e.g.add(b); e.carry = b; }
    mkElf(i++, 22.9, -16.2, 0.9, 'groom'); mkElf(i++, 2.6, 38.2, Math.PI, 'greet');
    // Wichtel unterwegs: am Weg vom Bahnsteig, vor der Kuppel und zwischen Rutsche und Pfahl; einer jubelt am Ende der Rutsche
    for (const [loop, u, v] of [[[[-1.7, 36], [-1.7, 13], [1.7, 13], [1.7, 36]], 0.1, 1.15], [[[-5, -11], [5, -11], [8, -7], [3, -4.5], [-7, -6.5]], 0.5, 0.9], [[[-10, -10.5], [-6, -8.3], [-9, -4], [-12.6, -7.4]], 0.2, 0.75]]) {
      const seg = loop.map((p, k) => Math.hypot(loop[(k + 1) % loop.length][0] - p[0], loop[(k + 1) % loop.length][1] - p[1])), len = seg.reduce((a, b) => a + b, 0);
      mkElf(i++, loop[0][0], loop[0][1], 0, 'stroll', { loop, seg, len, u: u * len, v });
    }
    slideElf = mkElf(i++, -15.1, -12.6, 0.7, 'greet');
  }
  function buildBelt() {
    const kinds = ['toy_teddy', 'toy_train', 'toy_drum', 'toy_box', 'toy_horse'], cols = [0xa86a3a, 0xc4262e, 0xc4262e, 0x2f6fb3, 0xf4f1e8];
    for (let k = 0; k < 9; k++) { const kind = kinds[k % 5]; const t = part(kind) || new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.25).translate(0, 0.125, 0), lam(cols[k % 5]));
      t.scale.setScalar(1.25); put(t, -8 + k * 1.85, 0.95, -29.4, Math.random() * 6); belt.push({ o: t, x: -8 + k * 1.85 }); }
  }

  // ---------- Goldenes Buch, Postamt, Packtisch, Mitfliegen ----------
  function buildFun() {
    const FUN = hasModel('npfun') ? instance('npfun') : null;
    const funPart = (n, fb) => { const o = FUN?.getObjectByName(n); if (!o) return fbGroup(fb); const c = o.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); return fixMats(c); };
    const pool = (x, z, s, o) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); p.rotation.x = -Math.PI / 2; p.position.set(OX + x, 0.045, z); scene.add(p); };
    // Thron in der Werkstatt
    put(part('np_throne') || buildThrone(), THRONE.x - Math.sin(THRONE.yaw) * 0.12, THRONE.floor, THRONE.z - Math.cos(THRONE.yaw) * 0.12, THRONE.yaw); CIRC.push([THRONE.x, THRONE.z, 0.85]);
    // Goldenes Buch
    put(funPart('np_book', [[0.16, 0.9, 0.16, 0x6a4326, 0, 0.45, 0], [1, 0.08, 0.66, 0xe8b13a, 0, 0.98, 0]]), BOOK.x, 0, BOOK.z);
    { const g = glow(0xffe08a, 0.3, 1.5); g.position.set(OX + BOOK.x, 1.3, BOOK.z); scene.add(g); fairyGlows.push(g); }
    pool(BOOK.x, BOOK.z + 0.3, 3.2, 0.28); CIRC.push([BOOK.x, BOOK.z, 0.55]);
    // Postamt
    const post = funPart('np_post', [[3.5, 0.9, 0.12, 0x2f6e4c, 0, 0.45, 1.15], [3.5, 2.5, 0.12, 0xa8282e, 0, 1.25, -1.15], [3.9, 0.3, 3.2, 0xe9f1ff, 0, 3, 0]]);
    put(post, POST.x, 0, POST.z, POST.ry); OBOX.push([POST.x, POST.z, 1.95, 1.35, POST.ry]);
    stampObj = post.getObjectByName('post_stamp') || null; if (stampObj) stampObj.userData.y = stampObj.position.y;
    { const m = new THREE.MeshLambertMaterial({ color: 0xfbf4e2, emissive: 0x2a261c }), seal = new THREE.MeshBasicMaterial({ color: 0xb3202a }), at = post.getObjectByName('post_letters')?.position || new THREE.Vector3(-0.4, 0.935, 1.19);
      for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.014, 0.2), m); l.position.set(at.x - (i > 3 ? 0.36 : 0), at.y + 0.008 + (i % 4) * 0.015, at.z); l.rotation.y = Math.sin(i * 2.7) * 0.35; const s = new THREE.Mesh(new THREE.CircleGeometry(0.025, 10).rotateX(-Math.PI / 2), seal); s.position.y = 0.0085; l.add(s); l.visible = false; post.add(l); letters.push(l); }
      const g = glow(0xffd9a0, 0.5, 2.4); g.position.copy(post.getObjectByName('post_lamp')?.position || new THREE.Vector3(0, 2, 1.5)); post.add(g); lamps.push(g); }
    pool(POST.x - 2, POST.z, 4.6, 0.3);
    postElf = mkElf(2, POST.x + 0.15, POST.z - 0.2, POST.ry, 'post', { lift: 0.35 }); postElf.name = 'Ole';
    // Packtisch in der Werkstatt
    const table = funPart('np_pack', [[2.6, 0.08, 1.2, 0xb07a46, 0, 0.84, 0], [2.4, 0.8, 1, 0x6a4326, 0, 0.4, 0]]);
    put(table, PACK_SPOT.x, PACK_SPOT.floor, PACK_SPOT.z); BOXES.push([PACK_SPOT.x - 1.4, PACK_SPOT.x + 1.4, PACK_SPOT.z - 0.7, PACK_SPOT.z + 0.7]); CIRC.push([PACK_SPOT.x + 1.85, PACK_SPOT.z, 0.45]);
    packElf = mkElf(1, PACK_SPOT.x - 1.75, PACK_SPOT.z + 0.15, 0.95, 'pack'); packElf.name = 'Pia';
    packing = createPacking({ scene, OX, player, camera, audio, say, onThing, glow, part, elf: () => { const f = elfFig(packElf); return f; }, sparkle, touch });
    flight = createFlight({ scene, OX, player, camera, audio, say, onThing, glow, village: opts.village, sparkle, hearts, santaFig: () => santaFig(), SL, touch,
      sleigh: () => sleighG, trail: () => SL.trail, seatSanta, park: parkAll, park_spot: SLEIGH, prepare: () => setP(null) });
  }
  function seatSanta(side = 0, ahead = 0) {   // side/ahead: beim Rundflug rückt er auf der Bank zur Seite und etwas vor
    if (santa.state === 'seated') { santa.g.position.x = SL.seat.x + side; santa.g.position.z = SL.seat.z + ahead; return; }
    santa.state = 'seated'; scene.remove(santa.g); sleighG.add(santa.g); santa.g.position.set(SL.seat.x + side, SL.seat.y - 0.42, SL.seat.z + ahead); santa.g.rotation.set(0, 0, 0); santa.g.scale.setScalar(1.25);
    const P = santa.P; if (P.legL) { P.legL.rotation.x = -1.45; P.legR.rotation.x = -1.45; } if (P.armL) { P.armL.rotation.set(-0.9, 0, 0); P.armR.rotation.set(-0.9, 0, 0); } if (P.head) P.head.rotation.set(0, 0, 0);
  }
  // Ausgangslage: Weihnachtsmann am Pfahl (nach der Bescherung auf seinem Thron in der Werkstatt), Schlitten geparkt
  function parkAll() {
    const th = hasBell() && !!V.cer, at = th ? THRONE : SANTA_SPOT; santa.throne = th; santa.base = th ? THRONE.floor + 0.27 : 0;
    santa.state = 'wait'; santa.x = at.x; santa.z = at.z; santa.g.position.set(OX + at.x, santa.base, at.z); santa.g.rotation.set(0, th ? THRONE.yaw : 0.25, 0); santa.g.scale.setScalar(1.3); scene.add(santa.g); santa.g.visible = true;
    for (const k of ['legL', 'legR', 'armL', 'armR']) if (santa.P[k]) santa.P[k].rotation.set(0, 0, 0);
    if (th && santa.P.legL) { santa.P.legL.rotation.x = santa.P.legR.rotation.x = -1.45; }
    SL.state = 'parked'; SL.t = 0; SL.invited = false; sleighG.position.set(OX + SLEIGH.x, 0, SLEIGH.z); sleighG.rotation.set(0, Math.PI / 2, 0); sleighG.visible = true; for (const s of SL.trail) s.material.opacity = 0;
  }
  // Briefe auf dem Schalter: so viele, wie Wunschzettel da sind
  function showLetters(n) { letters.forEach((l, i) => { l.visible = i < n; }); }
  async function loadLetters() { try { showLetters((await server.wishes()).wishes.length); } catch { /* offline: Schalter bleibt leer */ } }
  function stampIt() { if (!postElf) return; postElf.stampT = 0.7; setTimeout(() => audio?.from?.('post', postElf.g, () => audio.hammer(0.9)), 260); setTimeout(() => say(elfFig(postElf), pick(['Klonk! Jetzt ist er amtlich vom Nordpol. 📮', 'Gestempelt! Mit extra viel Sternenstaub.', 'So. Dieser Brief hat Vorfahrt beim Chef.'])), 350); }
  const flightOffer = () => {
    if (!flight || quest?.holds() || SL.state === 'gone' || (SL.state !== 'ready' && !(SL.state === 'parked' && hasBell() && V.cer))) return null;
    const q = lp(), wide = SL.state === 'ready';
    return q.x > 15 && q.x < (wide ? 26 : 21.8) && Math.abs(q.z - SLEIGH.z) < (wide ? 4.2 : 3.3) ? acts.fly : null;
  };

  // ---------- Boden und Kollision am Nordpol ----------
  function floorAt(x, z) {
    if (x >= PLAT.x0 && x <= PLAT.x1 && z >= PLAT.z0 && z <= PLAT.z1) return PLAT.y;
    if (Math.abs(x) <= 3.2 && z >= 39.3 && z < PLAT.z0) return z >= 39.75 ? 0.23 : 0.12;
    return domeFloor(x, z) ?? 0;
  }
  const R0 = 0.3;
  function pushBox(q, x0, x1, z0, z1) { const a0 = x0 - R0, a1 = x1 + R0, b0 = z0 - R0, b1 = z1 + R0; if (q.x <= a0 || q.x >= a1 || q.z <= b0 || q.z >= b1) return; const m = Math.min(q.x - a0, a1 - q.x, q.z - b0, b1 - q.z); if (m === q.x - a0) q.x = a0; else if (m === a1 - q.x) q.x = a1; else if (m === q.z - b0) q.z = b0; else q.z = b1; }
  function pushCirc(q, x, z, r) { const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz), rr = r + R0 * 0.6; if (d < rr && d > 1e-5) { q.x = x + dx / d * rr; q.z = z + dz / d * rr; } }
  // Mit dem Schneemobil (auch wenn nur noch eines hier steht) und mit den Huskys gibt es mehr Platz: die Siedlung, die Schneisen am Gleis entlang und dazwischen der ganze Korridor bis an den Fuß des Bergrückens
  // (querfeldein; die Tannen dort sind ausgedünnt und haben Kollision, npland.js). Der Boden bleibt flach.
  // FAR liegt weit hinter den Portalen: während der Überblendung rollt das Mobil weiter (bis ~20 m) und darf nirgends anstoßen
  const FAR = CORRIDOR.x0, ZONES = [[-45, 48, -44, PLAT.z1 - 0.35], [FAR, -14, 41.6, CORRIDOR.z1], [FAR, 48, CORRIDOR.z0, -42], [FAR, CORRIDOR.x1, CORRIDOR.z0, CORRIDOR.z1]], BORES = [46, -50], FACE = -144.3, DEEP = -146.8;
  const boreAt = (z) => BORES.find((zt) => Math.abs(z - zt) < 1.9);
  function bounds(q, sled) {
    if (!(bySled || husky?.on || SM?.parked())) { q.x = clamp(q.x, FACE, 48); q.z = clamp(q.z, -44, PLAT.z1 - 0.35); return; }   // mit dem Zug gekommen: das Feld mit der Husky-Strecke bis an den Bergrücken, nur nicht aufs Gleis
    let bx = q.x, bz = q.z, bd = Infinity; for (const [x0, x1, z0, z1] of ZONES) { const x = clamp(q.x, x0, x1), z = clamp(q.z, z0, z1), d = (x - q.x) ** 2 + (z - q.z) ** 2; if (d < bd) { bd = d; bx = x; bz = z; } }
    q.x = bx; q.z = bz;
    if (q.x < FACE) { const zt = boreAt(q.z); if (sled && zt !== undefined) q.z = clamp(q.z, zt - 1.45, zt + 1.45); else q.x = FACE; }   // Bergrücken: nur das Mobil passt in die Röhren
  }
  function collide(q, sled = false) {
    for (let it = 0; it < 2; it++) {
      for (const b of BOXES) pushBox(q, ...b);
      if (sled) { const dx = q.x - DOME.x, dz = q.z - DOME.z, d = Math.hypot(dx, dz); if (d < 14.6 && d > 1e-5) { q.x = DOME.x + dx / d * 14.6; q.z = DOME.z + dz / d * 14.6; } pushBox(q, PLAT.x0, PLAT.x1, 39.3, PLAT.z1 + 1); }   // nicht in die Werkstatt, nicht auf den Bahnsteig
      else { domeWall(q); land?.doorCollide(q); const pk = SM?.parked(); if (pk) pushCirc(q, pk.x - OX, pk.z, 1.0); }   // zu Fuß: das abgestellte Schneemobil
      quest?.collide(q, pushCirc);
      if (train.ride().stop === 'nordpol') pushBox(q, -26.5, 21.5, 44.4, 47.7);   // der wartende Zug
      if (SL.state === 'parked') pushBox(q, ...SL.box);
      for (const [cx, cz, hx, hz, r] of OBOX) { const c = Math.cos(r), s = Math.sin(r), dx = q.x - cx, dz = q.z - cz, l = { x: dx * c - dz * s, z: dx * s + dz * c }; pushBox(l, -hx, hx, -hz, hz); q.x = cx + l.x * c + l.z * s; q.z = cz - l.x * s + l.z * c; }
      for (const c of CIRC) pushCirc(q, ...c);
      arctic?.collide(q, pushCirc); cast?.collide(q, pushCirc);
      for (const e of elves) pushCirc(q, e.g.position.x - OX, e.g.position.z, 0.32);
      if (santa && (santa.state === 'wait' || santa.state === 'talk' || santa.state === 'walk')) pushCirc(q, santa.g.position.x - OX, santa.g.position.z, santa.throne ? 0.85 : 0.45);
      bounds(q, sled);
    }
  }
  // Umgebung für das Schneemobil am Nordpol (world.js fährt, Boden und Kollision kommen von hier)
  const sledEnv = { scene, ground: () => 0, collide: () => { const q = lp(); collide(q, true); player.x = q.x + OX; player.z = q.z; } };

  // ---------- Gehen am Nordpol ----------
  const W_ = { vx: 0, vz: 0, bob: 0, stride: 0, fl: 0, jy: 0, vy: 0 };
  function jump() { if (!active || train.on || activity() || cer || cardOpen || fade || W_.jy > 0) return false; W_.vy = 5.4; W_.jy = 0.001; return true; }
  let prompt = null, greeted = false, santaHello = false;
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }
  // Häuschen am Bahnsteig: begehbar (Warteraum wie im Dorf, waitingroom.js). Tür in Nordpol-Koordinaten
  const HUT = { x: -14.6, z: 39.8 };
  const acts = {
    hut: { label: '🚉 In den Warteraum gehen', action: () => { setP(null); W_.vx = W_.vz = 0; opts.hall?.enter(); } },
    talk: { label: '🎅 Mit dem Weihnachtsmann sprechen', action: () => startCeremony() },
    chat: { label: '🎅 Mit dem Weihnachtsmann plaudern', action: () => { say(santaFig(), pick(SANTA_CHAT)); santa.wave = 1.5; } },
    next: { label: '▶ Weiter', action: () => nextLine() },
    board: { label: '🚂 Einsteigen – Heimfahrt ins Dorf', action: () => boardHome() },
    book: { label: '📖 Ins Goldene Buch schauen', action: () => { if (santa?.state === 'wait') { santa.wave = 1.2; say(santaFig(), 'Ho ho ho … mal sehen, was da über dich steht!'); } audio?.magic?.(); onThing?.('np-book-open'); } },
    post: { label: '📮 Am Postamt nach deinen Briefen fragen', action: () => { say(elfFig(postElf), 'Post für den Chef! Mal sehen, was von dir dabei ist …'); audio?.pop?.(); onThing?.('np-post-open'); } },
    pack: { label: '🎁 Beim Geschenkepacken helfen', action: () => { if (!cer && !activity()) { setP(null); W_.vx = W_.vz = 0; onStart?.(); packing.start(); paintHud(true); } } },
    slide: { label: '🧺 Mit dem Korblift zur großen Rutsche', action: () => { if (!cer && !activity()) { setP(null); W_.vx = W_.vz = 0; onStart?.(); slide.start(); paintHud(true); } } },
    trixi: { label: '✨ Mit Trixi um die Kuppel fliegen', action: () => { if (!cer && !activity()) { setP(null); W_.vx = W_.vz = 0; onStart?.(); trixi.start(); paintHud(true); } } },
    rudy: { label: '🔴 Rudolph kraulen', action: () => petRudy() },
    fly: { label: '🛷 Einsteigen und mitfliegen', action: () => { if (!cer && !activity()) { setP(null); W_.vx = W_.vz = 0; onStart?.(); flight.start(); paintHud(true); } } },
    pole: { label: '🧭 Den Nordpol anfassen', action: () => { audio?.whoosh?.(); focus?.({ x: OX, y: 1.05, z: 0 }, 'touch', { body: [0.12, 0.12, 0, 0], dur: 2 }); onThing?.('np-pole'); } },
    elf: { label: '🧝 Wichtel ansprechen', action: () => { const e = nearElf(); if (e) { say(elfFig(e), pick(ELF_LINES)); audio?.pop?.(); focus?.(e.g, 'wave', { dur: 1.8 }); } } },
    sled: { label: '🏍️ Schneemobil fahren', action: () => { if (!cer && !activity()) { setP(null); W_.vx = W_.vz = 0; SM?.ride(); } } },
    deer: { label: '🦌 Rentier streicheln', action: () => { const d = nearDeer(); if (d) { d.nod = 1.2; focus?.(d.g, 'pet', { body: 'deer' }); audio?.from?.('npdeer', d.g, () => audio.grunt(0.8)); onThing?.('np-deer'); } } },
  };
  let RF = null, rudyTalks = 0;
  function petRudy() {
    RF ||= { name: 'Rudolph', g: { position: new THREE.Vector3() }, snowman: false, set hop(v) { rudy.nod = 1.2 * v; }, set wave(v) { rudy.nod = v; } };
    rudy.g.getWorldPosition(RF.g.position); RF.g.position.y += 0.35; rudy.nod = 1.4; focus?.(rudy.g, 'pet', { body: 'deer', up: 0.35, d: 3.5 }); audio?.from?.('rudi', rudy.g, () => audio.grunt(0.9)); say(RF, RUDY_LINES[rudyTalks++ % RUDY_LINES.length]); hearts?.(RF.g.position.clone().setY(2.5), 4); onThing?.('np-rudy', { n: rudyTalks });
  }
  // Sprechblasen: je Figur ein fester Stellvertreter (die Blase hängt an g.position in Weltkoordinaten; say() setzt hop/wave)
  let SF = null;
  const santaFig = () => { SF ||= { name: 'Weihnachtsmann', g: { position: new THREE.Vector3() }, snowman: false, set hop(v) { santa.hop = v; }, set wave(v) { santa.wave = v; } }; santa.g.getWorldPosition(SF.g.position); SF.g.position.y += 0.45; return SF; };
  const elfFig = (e) => { e.fig ||= { name: 'Wichtel ' + e.name, g: { position: new THREE.Vector3() }, snowman: false, set hop(v) { e.hop = v; }, set wave(v) { e.wave = v; } }; e.g.getWorldPosition(e.fig.g.position); e.fig.g.position.y -= 0.8; return e.fig; };
  const lp = () => ({ x: player.x - OX, z: player.z });
  const me = () => ({ x: player.x - OX, z: player.z, yaw: player.yaw, pitch: player.pitch });
  function nearElf() { const q = lp(); return pickLooked(me(), elves.map((e) => { const x = e.g.position.x - OX, z = e.g.position.z; return [Math.hypot(x - q.x, z - q.z) < 1.9 && e, x, z, 0.5]; })); }
  const _dp = new THREE.Vector3();
  function nearDeer() {
    const q = lp(), list = [];
    for (const d of deer) { if (d.sleigh && SL.state !== 'parked' && !(d === rudy && SL.state === 'ready')) continue; d.g.getWorldPosition(_dp); const x = _dp.x - OX; list.push([Math.hypot(x - q.x, _dp.z - q.z) < 2.2 && d, x, _dp.z, 0.7]); }
    return pickLooked(me(), list);
  }
  function nearDoor() { const r = train.ride(); if (!(r.state === 'waiting' || r.state === 'arrived') || r.stop !== 'nordpol') return -1; let best = -1, bd = 1.9; train.boardSpots().forEach((p, i) => { const d = Math.hypot(p.x - player.x, (p.z - 1.0) - player.z); if (d < bd) { bd = d; best = i; } }); return best; }
  function boardHome() { const i = nearDoor(); if (i >= 0) { setP(null); train.board(i); if (train.on) bySled = false; } }   // mit dem Schneemobil gekommen, mit dem Zug heim: es bleibt stehen, wo man abgestiegen ist
  function chooseAct() {   // in Reichweite und angeschaut; was man am genauesten ansieht, gewinnt
    if (opts.hall?.on) return null;
    const q = lp(), d = (x, z) => Math.hypot(q.x - x, q.z - z);
    const door = nearDoor(), car = door >= 0 ? train.boardSpots()[door] : null, elf = nearElf(), rd = nearDeer(), pk = SM?.parked();
    if (rd) rd.g.getWorldPosition(_dp);
    return pickLooked(me(), [
      [d(BOOK.x, BOOK.z + 0.3) < 1.6 && acts.book, BOOK.x, BOOK.z, 0.7],
      [d(TRIXI_SPOT.x, TRIXI_SPOT.z) < 2.0 && acts.trixi, TRIXI_SPOT.x, TRIXI_SPOT.z, 0.8],
      ...(quest ? quest.targets() : []),
      [santa && santa.state === 'wait' && d(santa.x, santa.z) < 3.2 && (hasBell() && V.cer ? acts.chat : acts.talk), santa?.x, santa?.z, 1.0],
      [car && acts.board, car && car.x - OX, car?.z, 1.2],
      [d(0, 0) < 1.9 && acts.pole, 0, 0, 0.5],
      [opts.hall && d(HUT.x, HUT.z + 0.5) < 1.5 && acts.hut, HUT.x, HUT.z, 0.9],
      [flightOffer(), SLEIGH.x, SLEIGH.z, 3.0],
      [d(SLIDE_SPOT.x, SLIDE_SPOT.z) < 2.3 && acts.slide, SLIDE_SPOT.tx, SLIDE_SPOT.tz, 1.5],
      ...(cast ? cast.targets() : []),
      [d(POST.x - 1.9, POST.z) < 2.1 && acts.post, POST.x, POST.z, 2.0],
      [d(PACK_SPOT.x, PACK_SPOT.z + 1.3) < 1.7 && acts.pack, PACK_SPOT.x, PACK_SPOT.z, 1.2],
      [elf && acts.elf, elf && elf.g.position.x - OX, elf?.g.position.z, 0.5],
      [rd && (rd === rudy ? acts.rudy : acts.deer), rd && _dp.x - OX, rd && _dp.z, 0.7],
      [pk && d(pk.x - OX, pk.z) < 3.0 && acts.sled, pk && pk.x - OX, pk?.z, 1.2],
      ...(arctic ? arctic.targets() : []),
      ...(race ? race.targets() : []),
    ], prompt);
  }
  let onIce = false, slideSnd = 0;
  function walk(dt, kf, ks, run, joy, blocked) {
    const A = activity();
    document.body.classList.toggle('npbusy', !!(A || cer));
    if (A || cer) W_.jy = 0;
    if (A) { A.update(dt, kf, ks, joy, blocked); setP(blocked || !A.on ? null : A.prompt); paintHud(); return; }
    if (cer) { ceremonyView(dt); setP(blocked || cardOpen ? null : cer.gift === 1 ? null : acts.next); return; }
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    const speed = blocked ? 0 : useKb ? (run ? 6.0 : 3.0) : (len > 0.08 ? 0.9 + Math.min(1, len) * 3.9 : 0);
    const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, sx = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const ice = Math.hypot(player.x - OX - ICE.x, player.z - ICE.z) < ICE.r - 0.15;
    if (ice !== onIce) { onIce = ice; if (ice) onThing?.('np-ice'); }
    const a = Math.min(1, dt * (W_.jy > 0 ? 2 : ice ? (len > 0.08 ? ICE_GRIP.move : ICE_GRIP.idle) : 10)); W_.vx += ((-sy * ff + cy * sx) * speed - W_.vx) * a; W_.vz += ((-cy * ff - sy * sx) * speed - W_.vz) * a;
    const q = lp(); q.x += W_.vx * dt; q.z += W_.vz * dt; collide(q); player.x = q.x + OX; player.z = q.z; player.vx = W_.vx; player.vz = W_.vz;
    const sp = Math.hypot(W_.vx, W_.vz);
    if (W_.jy > 0) { W_.vy -= 15 * dt; W_.jy += W_.vy * dt; if (W_.jy <= 0) { W_.jy = 0; audio?.step?.(1); } }
    else if (ice) { slideSnd -= dt; if (slideSnd < 0 && sp > 1.2) { slideSnd = 0.7; audio?.skate?.(Math.min(1, sp / 7)); } } else { W_.bob += sp * dt * 1.9; W_.stride += sp * dt; if (W_.stride > 0.85) { W_.stride = 0; audio?.step?.(Math.min(1, sp / 7.5)); } }
    W_.fl += (floorAt(q.x, q.z) - W_.fl) * Math.min(1, dt * 12);
    player.y = W_.fl + 1.65 + W_.jy + (sp > 0.5 && !ice && !W_.jy ? Math.sin(W_.bob * 2) * (sp > 4.2 ? 0.065 : 0.035) : 0);
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    setP(blocked ? null : chooseAct());
    if (!greeted && q.z < 41) { greeted = true; const g = elves.find((e) => e.role === 'greet'); if (g) say(elfFig(g), santa?.throne ? 'Willkommen zurück! Der Weihnachtsmann sitzt in der Werkstatt auf seinem Thron. 🎅' : 'Willkommen am Nordpol! Der Weihnachtsmann wartet am rot-weißen Pfahl! 🎅'); }
    if (!santaHello && santa?.state === 'wait' && Math.hypot(q.x - santa.x, q.z - santa.z) < 13) { santaHello = true; santa.wave = 2; say(santaFig(), hasBell() && V.cer ? 'Ho ho ho! Schön, dass du wieder da bist!' : 'Ho ho ho! Komm nur her!'); }
  }

  // ---------- Antippen / Anklicken (ray: Blickstrahl) ----------
  function tap(ray, eye) {   // eye: von dort zählt die Reichweite (bei der Ansicht von hinten beginnt der Strahl weiter weg)
    if (active && activity() && activity() === packing) return packing.tap(ray);   // am Packtisch: Ding im Regal antippen
    if (!active || cer || activity()) return false;
    const roots = [...(arctic?.roots() || []), ...(cast?.roots() || []), ...(quest?.roots() || []), ...elves.map((e) => e.g), ...(santa?.g.visible ? [santa.g] : []), ...deer.map((d) => d.g)];
    scene.updateMatrixWorld();
    const hit = ray.intersectObjects(roots, true).find((h) => h.object.isMesh); if (!hit) return false; if (eye) hit.distance = hit.point.distanceTo(eye);
    const under = (g) => { for (let o = hit.object; o; o = o.parent) if (o === g) return true; return false; };
    if (arctic?.tap(under, hit.distance) || cast?.tap(under, hit.distance) || quest?.tap(under, hit.distance)) return true;
    const e = elves.find((x) => under(x.g)); if (e) { say(elfFig(e), pick(ELF_LINES)); audio?.pop?.(); return true; }
    if (santa && under(santa.g) && santa.state === 'wait') { if (hit.distance < 5) (hasBell() && V.cer ? acts.chat : acts.talk).action(); else { santa.wave = 1.5; say(santaFig(), 'Ho ho ho! Komm nur näher!'); } return true; }
    const d = deer.find((x) => under(x.g)); if (d === rudy && d && hit.distance < 6) { petRudy(); return true; } if (d) { d.nod = 1.2; audio?.from?.('npdeer', d.g, () => audio.grunt(0.8)); if (hit.distance < 5) { focus?.(d.g, 'pet', { body: 'deer' }); onThing?.('np-deer'); } return true; }
    return false;
  }

  // ---------- Zeremonie: das erste Geschenk von Weihnachten ----------
  function startCeremony() {
    if (cer || !santa || santa.state !== 'wait' || !canStart()) return;
    onStart?.(); W_.vx = W_.vz = 0; cer = { i: -1, t: 0, next: 0, gift: 0 }; santa.state = 'talk'; setP(null); paintHud(true); onThing?.('np-santa');
  }
  function nextLine() { if (!cer || cer.gift === 1 || cardOpen) return; cer.next = cer.t; }
  function tickCeremony(dt) {
    if (!cer || cardOpen) return; cer.t += dt;
    if (cer.gift === 1) { flyBell(dt); return; }
    if (cer.t < cer.next) return;
    if (cer.i === GIFT_LINE && cer.gift === 0) { cer.gift = 1; cer.fly = 0; audio?.magic?.(); return; }   // Glöckchen fliegt herüber
    cer.i++;
    if (cer.i >= SANTA_LINES.length) { endCeremony(); return; }
    const line = cer.i === 1 && bySled ? SLED_LINE : SANTA_LINES[cer.i]; say(santaFig(), line); santa.wave = 1.2; cer.next = cer.t + 2.4 + line.length * 0.05; cer.line = line; paintHud(true);
    if (cer.i === 3) { bellObj.visible = true; audio?.silverBell?.(0.5); }
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function bellHand(out) { const arm = santa.P.armR; if (arm) { arm.updateWorldMatrix(true, false); return arm.localToWorld(out.set(0, -0.45, 0.05)); } return santa.g.localToWorld(out.set(0.4, 1.3, 0.3)); }
  function flyBell(dt) {
    cer.fly += dt / 1.5; const k = Math.min(1, cer.fly), e = k * k * (3 - 2 * k);
    bellHand(_a); _b.set(0, -0.08, -0.6).applyQuaternion(camera.quaternion).add(camera.position);
    bellObj.position.lerpVectors(_a, _b, e); bellObj.position.y += Math.sin(Math.PI * k) * 0.6; bellObj.rotation.set(Math.sin(k * 12) * 0.4, k * 8, 0);
    if (k < 0.55 && Math.random() < 0.5) sparkle(bellObj.position, 1);   // nicht direkt vor der Kamera (würde überstrahlen)
    if (k >= 1) { cer.gift = 2; bellObj.visible = false; giveBell(); }
  }
  function giveBell() {
    for (const s of sparks) s.visible = false;
    const first = !hasBell(); B.got ||= new Date().toISOString().slice(0, 10); B.rings |= 0; wr('bell', B); V.cer = true; wr('nordpol', V);
    audio?.silverBell?.(1); paintBell(); showCard(first); onThing?.('np-bell', { first });
    cer.next = cer.t + 0.6;
  }
  function endCeremony() {
    if (!cer) return; cer = null; bellObj.visible = false; paintHud(true);
    if (santa.state === 'talk') { santa.state = 'walk'; santa.walkT = 0; }
  }
  function ceremonyView(dt) {   // Blick sanft zum Weihnachtsmann drehen, stehen bleiben
    const dx = santa.g.position.x - player.x, dz = santa.g.position.z - player.z, want = Math.atan2(-dx, -dz);
    player.yaw += angDiff(player.yaw, want) * Math.min(1, dt * 3); player.pitch += (-0.02 - player.pitch) * Math.min(1, dt * 3);
    camera.position.set(player.x, player.y, player.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
  }
  function showCard(first) {
    if (!cardEl) return; cardOpen = true; cardEl.hidden = false;
    const t = cardEl.querySelector('.np-note'); if (t) t.textContent = first ? 'Ein silbernes Glöckchen vom Schlitten des Weihnachtsmanns – dein erstes Geschenk von Weihnachten. Läute es im Dorf mit 🔔' + (touch ? '.' : ' oder G.') : 'Das Glöckchen hast du schon – jetzt klingt es noch ein bisschen heller.';
  }
  function closeCard() { if (!cardOpen) return; cardOpen = false; if (cardEl) cardEl.hidden = true; }
  cardEl?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b?.dataset.k === 'ring') { ring(); return; } if (b || e.target === cardEl) closeCard(); });

  // ---------- Glöckchen läuten (überall) ----------
  function paintBell() { if (bellBtn) bellBtn.hidden = !hasBell() || bellHidden; }
  let bellHidden = false;
  function ring() {
    if (!hasBell()) return false; const now = performance.now(); if (now - lastRing < 700) return true; lastRing = now;
    audio?.start?.(); audio?.silverBell?.(1); B.rings = (B.rings | 0) + 1; wr('bell', B);
    if (bellBtn) { bellBtn.classList.remove('ring'); void bellBtn.offsetWidth; bellBtn.classList.add('ring'); }
    let n = 0;
    if (active) {
      for (const e of elves) { const d = Math.hypot(e.g.position.x - player.x, e.g.position.z - player.z); if (d < 22) { e.hop = 1; if (n++ < 2) setTimeout(() => say(elfFig(e), pick(['Hach, wie schön es klingt! 🔔', 'Das Glöckchen! Jetzt kann Weihnachten kommen!', 'Kling, klang – hör nur!'])), 150 + n * 400); } }
      for (const d of deer) d.nod = 1.4;
      arctic?.ring(); cast?.ring(); quest?.ring();
      if (santa?.state === 'wait' && Math.hypot(santa.g.position.x - player.x, santa.g.position.z - player.z) < 22) { santa.wave = 1.5; setTimeout(() => say(santaFig(), 'Ho ho ho! Dein Glöckchen klingt wunderbar! 🔔'), 900); }
    } else {
      const near = figures.filter((f) => !f.orbit && Math.hypot(f.g.position.x - player.x, f.g.position.z - player.z) < 22).sort((a, b) => Math.hypot(a.g.position.x - player.x, a.g.position.z - player.z) - Math.hypot(b.g.position.x - player.x, b.g.position.z - player.z));
      n = opts.villageRing?.(player.x, player.z) || 0;
      near.slice(0, 3).forEach((f, i) => setTimeout(() => { say(f, f.deer ? pick(RING_DEER) : f.snowman ? 'Brrr, das klingt ja himmlisch! ⛄' : pick(RING_LINES)); hearts?.(new THREE.Vector3(f.g.position.x, f.g.position.y + (f.deer ? 1.8 : 1.9), f.g.position.z), f.deer ? 2 : 3); }, 200 + i * 450));
      n += near.length;
      if (B.rings % 3 === 1 && now - lastCall > 90000) { lastCall = now; setTimeout(() => callSleigh?.(), 2500); }
    }
    onThing?.('bell-ring', { n: B.rings, near: n, pole: active });
    return true;
  }
  bellBtn?.addEventListener('click', (e) => { e.preventDefault(); bellBtn.blur?.(); ring(); });

  // ---------- Überblendungen (Tunnel <-> Nordpol) ----------
  function startFade(kind) { fade = { kind, phase: 'out', k: 0, t: 0, wait: 0 }; if (kind === 'to' || kind === 'sled-to') ensure(); if (kind === 'sled-to') train.ensure(); audio?.magic?.(); }
  function cancelFade() { fade = null; if (fadeEl) { fadeEl.hidden = true; fadeEl.style.opacity = 0; } }
  function enterNP() {
    build(); stopActivity(); train.transfer('np-hin', NP_START); train.stage(scene); active = true; document.body.classList.add('nordpol');
    // jeder Besuch beginnt gleich: Weihnachtsmann am Pfahl, Schlitten geparkt
    parkAll(); loadLetters(); quest?.enter();
    greeted = false; santaHello = false; cer = null; W_.vx = W_.vz = 0;
  }
  // Mit dem Schneemobil: hinüber (rollt aus dem Südportal des Bergrückens) bzw. zurück (rollt auf der anderen Seite aus dem Dorftunnel, Richtung wie hinein)
  function enterSled() {
    build(); stopActivity(); active = true; bySled = true; document.body.classList.add('nordpol');
    parkAll(); loadLetters(); quest?.enter(); greeted = false; santaHello = false; cer = null; W_.vx = W_.vz = 0;
    SM.move(sledEnv, OX + FACE - 1.4, 46, Math.PI / 2, 6);
    V.sled = (V.sled | 0) + 1; wr('nordpol', V);
    onThing?.('np-sled', { first: V.sled === 1, bell: hasBell() });
  }
  function leaveSled() {
    stopActivity(); closeCard(); cer = null; active = false; bySled = false; document.body.classList.remove('nordpol'); setP(null); paintHud(true);
    if (train.ride().stop === 'nordpol') train.home();   // der Zug, der am Nordpol wartete, ist wieder im Dorf unterwegs
    const e = train.tube.end(sledDir); SM.move(null, e.x, e.z, e.h, 6);
    onThing?.('np-home', { bell: hasBell(), sled: true });
  }
  function leaveNP() { stopActivity(); closeCard(); cer = null; train.transfer('heim', T0 + 15); train.stage(null); active = false; document.body.classList.remove('nordpol'); setP(null); paintHud(true); }
  function tickFade(dt) {
    if (!fade) return;
    const r = train.ride(), sled = fade.kind.startsWith('sled'), to = fade.kind === 'to' || fade.kind === 'sled-to';
    if (fade.phase === 'out' && (sled ? !SM.driving() : r.state !== 'ride' || !r.on)) { cancelFade(); return; }   // unterwegs unterbrochen (ausgestiegen, Übersicht …)
    if (fade.phase === 'out') {
      fade.k = Math.min(1, fade.k + dt / 0.9);
      if (fade.k >= 1) {
        if (to) { if (!ready && fade.wait < 12) { fade.wait += dt; } else { if (sled) enterSled(); else enterNP(); fade.phase = 'hold'; fade.t = 0; } }
        else { if (sled) leaveSled(); else leaveNP(); fade.phase = 'hold'; fade.t = 0; }
      }
    } else if (fade.phase === 'hold') { fade.t += dt; if (fade.t > (to ? 1.9 : 1.2)) fade.phase = 'in'; }
    else { fade.k -= dt / 1.4; if (fade.k <= 0) { fade = null; } }
    if (fadeEl) { const o = fade ? fade.k : 0; fadeEl.hidden = !o; fadeEl.style.opacity = o; if (fadeTxt) { const txt = !fade ? '' : fade.kind === 'to' ? (fade.wait > 0.3 ? '✨ Der Nordpol ist gleich da …' : '✨ Geheime Abzweigung … der PolarXpress fährt zum Nordpol!')
        : fade.kind === 'sled-to' ? (fade.wait > 0.3 ? '✨ Da vorn schimmert Nordlicht …' : '❄️ Der Tunnel nimmt gar kein Ende … wohin führt der bloß?') : fade.kind === 'sled-home' ? '🏠 Zurück durch den Berg … gleich bist du wieder im Dorf.' : '🏠 Zurück durch den Berg … gleich sind wir im Dorf.'; if (fadeTxt.textContent !== txt) fadeTxt.textContent = txt; fadeTxt.hidden = !(fade && fade.k > 0.6); } }
  }

  // ---------- Anzeige ----------
  let hudText = '';
  function paintHud(force) {
    if (!hudEl) return; const show = active && !train.on && !cardOpen;
    if (!show) { if (!hudEl.hidden) hudEl.hidden = true; return; }
    if (cer) { if (!hudEl.hidden) hudEl.hidden = true; return; }   // während der Ansprache sprechen Blase und ▶-Knopf
    const A = activity(); if (A) { const h = A.hud(); if (h !== hudText || force) { hudText = h; hudEl.textContent = h; } hudEl.hidden = false; return; }
    const qh = quest?.hud(touch); if (qh) { if (qh !== hudText || force) { hudText = qh; hudEl.textContent = qh; } hudEl.hidden = false; return; }
    const t = cer ? (cer.gift === 1 ? '🔔 Das Glöckchen schwebt zu dir herüber …' : '🎅 Der Weihnachtsmann spricht mit dir … ' + (touch ? '(▶ = weiter)' : '(E = weiter, X = vorspulen)')) : SL.state === 'parked' && santa?.state === 'wait' ? (hasBell() && V.cer ? '🎅 Der Weihnachtsmann sitzt auf seinem Thron in der Werkstatt. Schau dich um – ' + (bySled ? 'dein Schneemobil wartet auf dich, der Zug am Bahnsteig auch.' : 'der Zug wartet am Bahnsteig.') : '🎅 Der Weihnachtsmann wartet am rot-weißen Nordpol mitten auf dem Platz!')
      : bySled ? '🏍️ Heim geht es mit dem Schneemobil durch den Berg im Westen oder mit dem Zug am Bahnsteig. Schau dich ruhig noch um!' : '🚂 Der PolarXpress wartet am Bahnsteig – einsteigen, wenn du heim willst. Schau dich ruhig noch um!';
    if (t !== hudText || force) { hudText = t; hudEl.textContent = t; } hudEl.hidden = false;
  }

  // ---------- Laternenlicht: wenige echte Lichter wandern zu den nächsten Laternen (wie im Dorf, world.js); zur nächstferneren hin laufen sie auf null aus ----------
  function auroraQuality(n) { auroraN = n; aurora?.setQuality(n); }
  function lampCount(n) { lampN = n; lampL.forEach((l, i) => { l.visible = i < n; }); }
  function moveLamps(t) {
    if (!lampN || !lampL.length) return; const c = camera.position; for (const a of lampAt) a.d = Math.hypot(a[0] - c.x, a[1] - c.z);
    lampAt.sort((a, b) => a.d - b.d); const n = Math.min(lampN, lampL.length), edge = lampAt[n]?.d ?? 1e9;
    for (let i = 0; i < n; i++) { const l = lampL[i], a = lampAt[i]; l.position.set(a[0], 3.3, a[1]); l.target.position.set(a[0], 0, a[1]); l.target.updateMatrixWorld(); l.intensity = 5 * Math.min(1, (edge - a.d) / 6) * (1 + Math.sin(t * 6 + a[1]) * 0.04); }
  }

  // ---------- jedes Bild ----------
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
  let lastBlocked = null;
  function update(dt, blocked) {
    const k = api.speed; tickFade(dt); sledCheck();
    const hide = blocked || document.body.classList.contains('curling') || document.body.classList.contains('snowfight') || document.body.classList.contains('bakery') || document.body.classList.contains('train');
    if (hide !== lastBlocked) { lastBlocked = hide; bellHidden = hide; paintBell(); }
    if (!active) return;
    for (let i = 0; i < k; i++) step(dt, blocked);
    const t = performance.now() / 1000;
    sky.position.set(camera.position.x, 0, camera.position.z); aurora.update(t); land.update(t, dt); slide.tick(t, dt);
    moveLamps(t);
    if (M.fairy) M.fairy.color.setScalar(1.15 + 0.35 * Math.sin(t * 2.6));
    for (const [i, g] of lamps.entries()) g.material.opacity = 0.58 + Math.sin(t * 6 + i) * 0.05;
    for (const g of fairyGlows) g.material.opacity = 0.75 + Math.sin(t * 2.2) * 0.15;
    for (const s of smokes) { const u = s.userData, ph = (t * 0.16 + u.ph) % 1; s.position.set(u.p.x + ph * 0.8 + Math.sin(t + u.ph * 9) * 0.1, u.p.y + ph * 3, u.p.z); s.scale.setScalar(0.5 + ph * 1.6); s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.4; }
    if (!flight?.over) { const P = snow.geometry.attributes.position, a = P.array, cx = camera.position.x, cz = camera.position.z;
      for (let i = 0; i < P.count; i++) { let y = a[i * 3 + 1] - dt * (0.6 + (i % 7) * 0.08); a[i * 3] += Math.sin(t + i) * 0.004; const dx = a[i * 3] - OX, dz = a[i * 3 + 2] + 27; if (y < 0 || (dx * dx + dz * dz) / 182 + y * y / 100 < 1) { y = y < 0 ? y + 24 : 14 + (i % 10); a[i * 3] = cx + (Math.random() - 0.5) * 70; a[i * 3 + 2] = cz + (Math.random() - 0.5) * 70; } a[i * 3 + 1] = y; }
      P.needsUpdate = true; }
    for (const s of sparks) { if (!s.visible) continue; const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; } s.position.addScaledVector(u.v, dt); u.v.y -= dt * 0.6; s.material.opacity = Math.min(1, u.life * 1.6) * 0.9; }
    paintHud();
  }
  // geheimer Weg: wer mit dem Schneemobil tief genug in eine Röhre fährt (Dorf: Bergtunnel, egal von welcher Seite; Nordpol: eines der beiden Portale)
  function sledCheck() {
    // Auch wer mit dem Schneemobil gekommen ist, findet am Bahnsteig einen Zug für die Heimfahrt
    if (active && bySled && !train.on && train.ride().stop !== 'nordpol') train.callTo(scene, 'np-heim', NP_STOP, npStop);
    const d = !fade && SM?.driving(); if (!d) return;
    if (active && d.away) bySled = true;   // auf ein hier abgestelltes gestiegen
    if (!active && open && !d.away && train.tube.deep(d.x, d.z)) { sledDir = train.tube.dir(d.h); startFade('sled-to'); }
    else if (active && bySled && d.away && d.x - OX < DEEP && boreAt(d.z) !== undefined) startFade('sled-home');
  }
  function sparkle(p, n) { for (let i = 0; i < n; i++) { const s = sparks.find((x) => !x.visible); if (!s) return; s.visible = true; s.position.copy(p); s.userData.life = 0.8 + Math.random() * 0.6; s.userData.v.set((Math.random() - 0.5) * 0.8, Math.random() * 0.6, (Math.random() - 0.5) * 0.8); } }
  function step(dt, blocked) {
    const t = performance.now() / 1000;
    if (!blocked) tickCeremony(dt);
    arctic.setHerd(!flight?.on); arctic.update(t, dt); cast?.update(t, dt); trixi?.tick(t, dt); if (!blocked) quest?.update(t, dt);
    if (land.updateDoor(dt, [[player.x - OX, player.z], ...elves.filter((e) => e.role === 'carry' || e.role === 'stroll').map((e) => [e.g.position.x - OX, e.g.position.z, 2.1])]) && Math.hypot(player.x - OX, player.z + 13.7) < 16) audio?.whoosh?.();
    // Förderband: Spielzeug wandert von der Maschine zur Kiste
    for (const b of belt) { b.x += dt * 0.55; if (b.x > 8.2) b.x -= 16.6; b.o.position.x = OX + b.x; const g = b.x < -7.4 ? ss(b.x, -8.2, -7.4) : b.x > 7.9 ? 1 - ss(b.x, 7.9, 8.2) : 1; b.o.scale.setScalar(1.25 * Math.max(0.01, g)); b.o.rotation.y += dt * 0.2; }
    const ear = (x, z) => Math.max(0, 1 - Math.hypot(x - player.x, z - player.z) / 14);
    for (const e of elves) {
      const P = e.P, g = e.g; e.ph += dt; e.hop = Math.max(0, (e.hop || 0) - dt * 2.2); e.wave = Math.max(0, (e.wave || 0) - dt);
      let walking = false;
      if (e.role === 'bench') { const s = Math.sin(e.ph * 6.5), prev = e.s || 0; P.armR && (P.armR.rotation.x = -1.1 - Math.max(0, s) * 1.3); if (prev > 0.2 && s <= 0.2) audio?.from?.('werkbank', e.g, () => audio.hammer(ear(g.position.x, g.position.z) * 0.7)); e.s = s; P.head && (P.head.rotation.x = 0.25); }
      else if (e.role === 'belt') { const s = Math.sin(e.ph * 2.2); if (P.armL) { P.armL.rotation.x = -1.0 + s * 0.25; P.armR.rotation.x = -1.0 - s * 0.25; } P.head && (P.head.rotation.x = 0.3 + Math.sin(e.ph * 0.7) * 0.1); }
      else if (e.role === 'groom') { P.armR && (P.armR.rotation.x = -0.9 + Math.sin(e.ph * 3) * 0.5); }
      else if (e.role === 'greet') { if (P.armR) { const up = e.wave > 0 || Math.sin(e.ph * 0.5) > 0.6; P.armR.rotation.x = up ? 0.55 : 0; P.armR.rotation.z = up ? 2.4 + Math.sin(e.ph * 12) * 0.35 : 0; } }
      else if (e.role === 'post') { e.stampT = Math.max(0, (e.stampT || 0) - dt); const k = e.stampT > 0 ? Math.sin(Math.min(1, (0.7 - e.stampT) / 0.5) * Math.PI) : 0; if (P.armR) P.armR.rotation.x = e.stampT > 0 ? -1.9 + k * 1.0 : -0.5 + Math.sin(e.ph * 1.7) * 0.12; if (stampObj) { stampObj.position.y = stampObj.userData.y + (e.stampT > 0 ? Math.abs(0.45 - e.stampT) * 0.45 : 0); } }
      else if (e.role === 'pack') { if (P.armL) { P.armR.rotation.x = -0.7 + Math.sin(e.ph * 2.4) * 0.2; } P.head && (P.head.rotation.x = 0.15); }
      else if (e.role === 'stroll') {   // gemütliche Runde über feste Wege
        e.u = (e.u + dt * e.v) % e.len; let s = e.u, i = 0; while (s > e.seg[i]) s -= e.seg[i++];
        const a = e.loop[i], b = e.loop[(i + 1) % e.loop.length], k = s / e.seg[i], x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
        e.x = x; e.z = z; g.position.set(OX + x, floorAt(x, z), z); g.rotation.y += angDiff(g.rotation.y, Math.atan2(b[0] - a[0], b[1] - a[1])) * Math.min(1, dt * 6); walking = true;
        if (P.armL) { P.armL.rotation.x = Math.sin(e.ph * 9) * 0.5; P.armR.rotation.x = -P.armL.rotation.x; }
      }
      else if (e.role === 'carry') {   // hin zum Schlitten (mit Paket) und zurück
        const R = e.route, n = R.length - 1; e.u = (e.u + dt * 0.035) % 1; const f = e.u < 0.5 ? e.u * 2 : 2 - e.u * 2, sx = f * n, i = Math.min(n - 1, Math.floor(sx)), k = sx - i;
        const x = R[i][0] + (R[i + 1][0] - R[i][0]) * k, z = R[i][1] + (R[i + 1][1] - R[i][1]) * k, dx = (R[i + 1][0] - R[i][0]) * (e.u < 0.5 ? 1 : -1), dz = (R[i + 1][1] - R[i][1]) * (e.u < 0.5 ? 1 : -1);
        g.position.set(OX + x, floorAt(x, z), z); g.rotation.y = Math.atan2(dx, dz); e.carry.visible = e.u < 0.5; walking = true;
        if (P.armL) { P.armL.rotation.x = e.carry.visible ? -2.9 : -Math.sin(e.ph * 9) * 0.6; P.armR.rotation.x = e.carry.visible ? -2.9 : Math.sin(e.ph * 9) * 0.6; }
      }
      if (P.legL) { const sw = walking ? Math.sin(e.ph * 9) * 0.7 : 0; P.legL.rotation.x = sw; P.legR.rotation.x = -sw; }
      if (e.wave > 0 && e.role !== 'greet' && e.role !== 'carry' && P.armL) { P.armL.rotation.x = 0.55; P.armL.rotation.z = -2.4 + Math.sin(e.ph * 12) * 0.3; e.waved = true; }
      else if (P.armL) { P.armL.rotation.z = 0; if (e.waved) { e.waved = false; P.armL.rotation.x = 0; } }
      if (!walking) g.position.y = (e.lift || 0) + floorAt(e.x, e.z) + (e.hop > 0 ? Math.sin((1 - e.hop) * Math.PI) * 0.35 : 0);
    }
    for (const d of deer) { const P = d.P; d.ph += dt; d.nod = Math.max(0, (d.nod || 0) - dt);
      if (P.head) P.head.rotation.x = d.nod > 0 ? -0.3 + Math.sin(d.nod * 9) * 0.25 : d.eat ? 0.55 + Math.sin(d.ph * 1.3) * 0.3 : 0.1 + Math.sin(d.ph * 0.9) * 0.08;
      if (P.legs) { const fly = d.sleigh && (SL.state === 'fly' || SL.state === 'ride'), s = fly ? Math.sin(d.ph * 10) : 0; P.legs[0].rotation.x = s * 0.7; P.legs[3].rotation.x = s * 0.7; P.legs[1].rotation.x = -s * 0.7; P.legs[2].rotation.x = -s * 0.7; } }
    // Weihnachtsmann
    if (santa) {
      const P = santa.P; santa.hop = Math.max(0, (santa.hop || 0) - dt * 2.2); santa.wave = Math.max(0, (santa.wave || 0) - dt);
      if (santa.state === 'wait' || santa.state === 'talk') {
        const dx = player.x - santa.g.position.x, dz = player.z - santa.g.position.z; if (!santa.throne && Math.hypot(dx, dz) < 16) santa.g.rotation.y += angDiff(santa.g.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 3);
        const holding = cer && cer.i >= 3 && cer.gift === 0;
        const waving = !holding && santa.wave > 0;
        if (P.armL) P.armL.rotation.x = santa.throne ? -0.55 : 0;
        if (P.armR) { P.armR.rotation.x = holding ? -2.3 : waving ? 0.55 : santa.throne ? -0.55 : 0; P.armR.rotation.z = waving ? 2.4 + Math.sin(t * 11) * 0.35 : 0; }
        if (P.head) P.head.rotation.z = Math.sin(t * 1.3) * 0.06;
        santa.g.position.y = (santa.base || 0) + (santa.hop > 0 ? Math.sin((1 - santa.hop) * Math.PI) * (santa.throne ? 0.1 : 0.25) : 0);
        if (holding) { bellHand(_v); bellObj.position.copy(_v); bellObj.rotation.set(Math.sin(t * 5) * 0.3, t, 0); if (Math.random() < dt * 8) sparkle(_v, 1); }
      } else if (santa.state === 'walk') {   // zum Schlitten
        const tx = SLEIGH.x - 0.3, tz = SLEIGH.z - 1.9, dx = tx - santa.x, dz = tz - santa.z, d = Math.hypot(dx, dz);
        if (d < 0.2) { seatSanta(); SL.state = 'ready'; SL.t = 0; SL.invited = false; if (quest?.pending()) quest.start(); }   // genau jetzt schlägt Grantelbart zu
        else { const sp = 1.6 * dt; santa.x += dx / d * Math.min(sp, d); santa.z += dz / d * Math.min(sp, d); santa.g.position.set(OX + santa.x, 0, santa.z); santa.g.rotation.y += angDiff(santa.g.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
          const sw = Math.sin(t * 8) * 0.6; if (P.legL) { P.legL.rotation.x = sw; P.legR.rotation.x = -sw; P.armL.rotation.x = -sw * 0.8; P.armR.rotation.x = sw * 0.8; P.armR.rotation.z = 0; } }
      }
    }
    // Schlitten: Start und Flug
    if (SL.state === 'ready' && quest?.holds()) SL.t = 0;          // ohne Wunschzettel kein Start
    else if (SL.state === 'ready') {   // er wartet ein Weilchen: Wer mag, steigt ein und fliegt mit
      if (!activity() && !blocked) SL.t += dt;
      if (!SL.invited && SL.t > 0.8) { SL.invited = true; say(santaFig(), 'Na, magst du eine Runde mitfliegen? Komm zum Schlitten und steig ein! 🛷'); onThing?.('np-invite'); }
      if (SL.t > 16 && !activity()) { SL.state = 'fly'; SL.t = 0; audio?.takeoff?.(); onThing?.('np-takeoff'); }
    } else if (SL.state === 'gone') {   // nach einer Weile steht er wieder da (nur, wenn man nicht hinschaut)
      SL.t += dt; const dx = SLEIGH.x - (player.x - OX), dz = SLEIGH.z - player.z, d = Math.hypot(dx, dz);
      if (SL.t > 40 && !activity() && (d > 30 || (-Math.sin(player.yaw) * dx - Math.cos(player.yaw) * dz) / (d || 1) < 0.2)) parkAll();
    }
    else if (SL.state === 'fly') {
      SL.t += dt; const T = 30, k = Math.min(1, SL.t / T), u = Math.min(1, 0.55 * k * k + 0.45 * k * k * k);
      SL.curve.getPointAt(u, _v); sleighG.position.copy(_v); SL.curve.getTangentAt(Math.min(0.999, u + 0.002), _b);
      sleighG.rotation.set(0, Math.atan2(_b.x, _b.z), 0); sleighG.rotateX(-Math.asin(clamp(_b.y, -0.9, 0.9)) * 0.8);
      const fade1 = 1 - ss(k, 0.82, 1); for (const s of SL.trail) s.material.opacity = s.userData.o * Math.min(1, SL.t * 0.6) * fade1;
      if (Math.random() < dt * 2.5) audio?.from?.('npschlitten', _v, () => audio.bells(Math.max(0, 1 - camera.position.distanceTo(_v) / 160)));
      if (k >= 1) { SL.state = 'gone'; SL.t = 0; sleighG.visible = false; }
    }
  }

  // ---------- Verlassen / Unterbrechen ----------
  function exit(closed = false) {   // closed: der Nordpol schließt, dann kommt auch ein abgestelltes Schneemobil mit heim
    if (fade && !active) { cancelFade(); return; }
    if (!active && !fade) return;
    stopActivity(); cancelFade(); closeCard(); cer = null; active = false; document.body.classList.remove('nordpol'); setP(null);
    if (SM?.driving()?.away || (closed === true && bySled)) { bySled = false; if (train.ride().stop === 'nordpol') train.home(); SM.home(); paintHud(true); return; }   // im Sattel: Mobil wieder an seinem Platz im Dorf, man selbst daneben. Ein abgestelltes bleibt stehen
    bySled = false;
    const inTrain = train.on; train.home();   // Zug zurück ins Dorf (wer drin sitzt, steht danach auf dem Dorfbahnsteig)
    if (!inTrain) { const p = train.safePose(); player.x = p.x; player.z = p.z; player.yaw = p.yaw; player.pitch = p.pitch; player.vx = player.vz = 0; }
    paintHud(true);
  }
  train.onHome = () => { if (active && !bySled) { stopActivity(); active = false; document.body.classList.remove('nordpol'); cancelFade(); closeCard(); cer = null; paintHud(true); } };

  function trainEvent(id, v) {
    if (id === 'train-board' && open && !hasBell() && train.ride().stop === 'dorf') train.chooseRoute('nordpol');
    if (id === 'train-board' && train.ride().stop === 'dorf' && open) ensure();
    if (id === 'train-arrive' && open) setTimeout(() => { const r = train.ride(); if (r.state === 'waiting' && r.stop === 'dorf') train.say((xmas ? 'Heiligabend! ' : '') + 'Heute fahren wir sogar zum Nordpol! 🎅'); }, 3000);
  }
  // Freischaltung (einziger Einstieg, aus world.setDay): ab dem Nordpol-Tag (Standard 24.12., config.json → freischaltung.nordpol) bis Jahresende fährt der Zug auch zum Nordpol.
  // Wird das Datum zurückgestellt, während man unterwegs zum oder am Nordpol ist, geht es sofort zurück ins Dorf (Zug: Dorfbahnhof, Schneemobil: an seinen Platz).
  let xmas = true;   // Heiligabend (sonst sagt der Schaffner es ohne „Heiligabend!“, z. B. bei eigenem Nordpol-Tag oder nach dem 24.)
  function setOpen(o, isXmas = true) {
    xmas = isXmas; const was = open; open = !!o;
    if (open === was) return;
    if (!open && (bySled || fade?.kind.startsWith('sled'))) exit(true);   // Schneemobil: der Dorfzug fährt unberührt weiter
    else if (!open && (active || fade || train.ride().route === 'nordpol' || train.ride().stop === 'nordpol')) { exit(); if (train.on || train.ride().route) train.home(); }
    if (!open) { SM?.homeAll(); train.chooseRoute('dorf'); }   // kein Weg mehr hin: auch früher abgestellte Mobile stehen wieder im Dorf
    if (open && !hasBell() && train.ride().state === 'boarding' && train.ride().stop === 'dorf') train.chooseRoute('nordpol');
    onThing?.(open ? 'np-open' : 'np-closed', { bell: hasBell() });
  }
  paintBell();

  const api = {
    scene, speed: 1, lampCount, auroraQuality, auroraRender: (r) => aurora?.render(r), update, walk, jump, exit, setOpen, ring, trainEvent, ensure, tap,
    get tp() { const A = activity(); return { act: A ? A.tp || { kind: 'pack' } : null, own: sleighG, cer: !!cer, floor: W_.fl, jy: W_.jy, vy: W_.vy, ice: onIce }; },   // für die Ansicht von hinten (thirdperson.js)
    get active() { return active; }, get sledVisit() { return active && bySled; },
    get sledFade() { return fade?.kind.startsWith('sled') && fade.phase === 'out' ? (fade.k >= 1 ? 'black' : 'out') : null; }, get here() { return active && !train.on; }, get flying() { return active && !!flight?.on; }, get over() { return active && !!flight?.over; }, get aiming() { return active && !!packing?.on; }, get open() { return open; },
    gameKey: (code, repeat) => { const A = active && !train.on ? activity() : null; if (!A?.key) return false; if (repeat) return /^(Key[EF]|Space|Enter|Digit|Numpad)/.test(code); const used = A.key(code === 'Enter' ? 'KeyE' : code); if (used) paintHud(); return used; },
    key: (code) => { if (code === 'KeyG') return ring(); if (code === 'KeyX' && active && activity()) { activity().stop(); paintHud(true); return true; } if (code === 'KeyX' && cardOpen) { closeCard(); return true; } if (code === 'KeyX' && cer) { while (cer && cer.gift === 0) { cer.next = 0; cer.i = Math.max(cer.i, GIFT_LINE); tickCeremony(0); } return true; } return false; },
    escape: () => { if (cardOpen) { closeCard(); return true; } return false; },
    sleighDist: () => (active && sleighG?.visible && SL.state === 'fly' ? camera.position.distanceTo(sleighG.position) : null),
    info: () => ({ open, active, lamps: lampL.filter((l) => l.visible).length, bySled, sledDir, sledFade: api.sledFade, land: land?.info(), cast: cast?.info() || null, slide: slide?.info() || null, trixi: trixi?.info() || null, quest: quest?.info() || null, throne: !!santa?.throne, here: active && !train.on, ready, models: hasModel('nordpol'), fade: fade ? fade.phase + ':' + fade.kind : null, cer: cer ? { i: cer.i, gift: cer.gift } : null, card: cardOpen, bell: hasBell(), rings: B.rings | 0, visits: V.visits | 0,
      santa: santa?.state || null, sleigh: SL.state, sleighAt: sleighG ? { x: sleighG.position.x - OX, y: sleighG.position.y, z: sleighG.position.z } : null, elves: elves.length, prompt: prompt?.label || null, pos: { x: player.x - OX, z: player.z, y: player.y }, hud: hudEl && !hudEl.hidden ? hudEl.textContent : null,
      pack: packing?.info() || null, flight: flight?.info() || null, letters: letters.filter((l) => l.visible).length, arctic: arctic?.info() || null, aurora: aurora?.info() || null, husky: husky?.info() || null, race: race?.info() || null, onIce,
      s: { stop: NP_STOP, start: NP_START, exit: S_EXIT, entry: S_ENTRY, st: S_ST, len: NL }, bellBtn: bellBtn ? !bellBtn.hidden : false }),
    act: (k, v) => ({
      ensure: () => ensure(), talk: () => startCeremony(), next: () => nextLine(), closeCard: () => closeCard(), ring: () => ring(), near: () => chooseAct()?.label || null, board: () => boardHome(),
      at: () => { const q = { x: v.x, z: v.z }; collide(q); player.x = OX + q.x; player.z = q.z; if (v.yaw !== undefined) player.yaw = v.yaw; player.pitch = v.pitch ?? -0.05; W_.vx = W_.vz = 0; return q; },
      look: () => { const dx = v.x - (player.x - OX), dz = v.z - player.z; player.yaw = Math.atan2(-dx, -dz); player.pitch = v.pitch ?? 0; },
      reset: () => { for (const o of [B, V]) for (const key of Object.keys(o)) delete o[key]; wr('bell', B); wr('nordpol', V); paintBell(); },
      aurora: () => { aurora?.force(v); }, auroraSkip: () => { aurora?.skip(v); }, animals: () => arctic?.step(v), sledRest: () => arctic?.rest(v),
      drive: () => startDrive(), slide: () => acts.slide.action(), trixiFly: () => acts.trixi.action(), streich: () => { if (v === 'start') quest?.start(); else quest?.goto(v); paintHud(true); }, rudy: () => petRudy(), race: () => race?.start(), pack: () => packing?.start(), packKey: () => packing?.key(v), packLook: () => packing?.lookAt(v), packScreen: () => packing?.screen(), fly: () => { if (SL.state === 'fly') SL.t = v ?? 20; }, ride: () => flight?.start(), rideSkip: () => flight?.skip(v), stamp: () => stampIt(), letters: () => showLetters(v), loadLetters: () => loadLetters(), stopActivity: () => { stopActivity(); paintHud(true); },
      // Tests: Fahrt/Rennen ohne Tastendruck weiterrechnen (v = { sec, kf, ks })
      simulate: () => { const A = activity(); if (!A) return false; for (let s = 0; s < v.sec && A.on; s += 0.05) { A.update(0.05, v.kf || 0, v.ks || 0, { x: 0, y: 0 }, false); arctic.update(performance.now() / 1000 + s, 0.05); quest?.update(performance.now() / 1000 + s, 0.05); } paintHud(true); return true; },
      // Tests: die Folge (Flucht, Gespräche, Gugor) weiterrechnen
      wait: () => { for (let s = 0; s < v; s += 0.05) { const t = performance.now() / 1000 + s; cast?.update(t, 0.05); quest?.update(t, 0.05); } paintHud(true); return true; },
      enter: () => { train.home(); enterNP(); },   // nur für Tests: direkt hin (ohne Fahrt); ein gerade einfahrender Zug würde den Besuch sonst gleich wieder beenden
      dump: () => scene.children.map((o) => (o.name || o.type) + '@' + o.position.x.toFixed(0) + ',' + o.position.z.toFixed(0) + (o.visible ? '' : ' (aus)')).join(' | '),
      give: () => { B.got = '2026-12-24'; B.rings |= 0; wr('bell', B); paintBell(); }, floor: () => floorAt(player.x - OX, player.z), collideAt: () => { const q = { x: v.x, z: v.z }; collide(q, !!v.sled); return q; }, trees: () => land?.trees() || [],
    })[k]?.(),
  };
  return api;
}
