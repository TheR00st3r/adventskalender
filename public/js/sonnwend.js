// Sonnwendfeuer zur Wintersonnenwende: neben dem Weihnachtsladen (Platz in plaetze.js), ein eigener Zuweg vom äußeren Ringweg (world.js baut ihn mit ways.js).
// Termin: astronomische Wintersonnenwende des Jahres, das im Spiel gerade gilt (Server- bzw. Admin-Datum), als Kalendertag in Europe/Berlin.
// Ablauf: 5 Tage vorher kündigt ein Aushang am Zuweg das Fest an, im Dorf und in den Läden redet man davon, der Holzstoß wächst von Tag zu Tag.
// Am Tag selbst steht das Dorf wartend im Kreis: Wer spielt, zündet den Holzstoß selbst an (gemerkt im Browser). Wer den Tag verpasst, kann es in den Tagen danach nachholen. Dann brennt bis Mitternacht ein mächtiges Feuer (ein Zeichenaufruf für alle Flammen, Funken und Rauch rechnet die Grafikkarte), das Dorf steht im Kreis darum.
// Danach bleibt ein Aschekreis. Außerhalb dieser Tage liegt nur der festgetretene Platz mit seinem Steinkranz da.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildVillager } from './characters.js';
import { compactFigure } from './figmerge.js';
import { mergeStatic, snowHeap } from './geom.js';
import { woodMats } from './props.js';
import { createFire } from './audio.js';

// ---------- Termin ----------
// Meeus, Astronomical Algorithms, Kap. 27: Dezember-Sonnenwende (JDE, Terrestrische Zeit) mit den 24 periodischen Gliedern, genau auf wenige Minuten
const TERMS = [[485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443],
  [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226], [45, 247.54, 29929.562],
  [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921], [12, 95.39, 14577.848],
  [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074]];
const RAD = Math.PI / 180;
/** Zeitpunkt der Wintersonnenwende (Nordhalbkugel) im Jahr year, in ms seit 1970 (UTC). */
export function solsticeTime(year) {
  const Y = (year - 2000) / 1000, jde0 = 2451900.05952 + 365242.74049 * Y - 0.06223 * Y * Y - 0.00823 * Y ** 3 + 0.00032 * Y ** 4;
  const T = (jde0 - 2451545) / 36525, W = (35999.373 * T - 2.47) * RAD, dl = 1 + 0.0334 * Math.cos(W) + 0.0007 * Math.cos(2 * W);
  const S = TERMS.reduce((s, [a, b, c]) => s + a * Math.cos((b + c * T) * RAD), 0);
  const jde = jde0 + 0.00001 * S / dl, deltaT = 69 + Math.max(0, year - 2020) * 0.4;   // TT - UT in Sekunden (grob, ändert den Tag praktisch nie)
  return (jde - 2440587.5) * 86400000 - deltaT * 1000;
}
const berlinDay = (ms) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); }
  catch { return new Date(ms + 3600000).toISOString().slice(0, 10); }   // im Dezember gilt in Berlin immer MEZ (UTC+1)
};
/** Kalendertag der Wintersonnenwende in Berlin, z. B. '2026-12-21'. */
export const solsticeDay = (year) => berlinDay(solsticeTime(year));
const dayNum = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const ANNOUNCE = 5;   // so viele Tage vorher hängt der Aushang
/** Stand für das Datum iso: phase 'off' | 'soon' (Aushang, Holzstoß wächst) | 'today' (Feuer) | 'after' (Asche); left = Tage bis zum Fest. */
export function sonnwendPhase(iso) {
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(iso || ''), today = ok ? iso : new Date().toISOString().slice(0, 10), year = +today.slice(0, 4);
  const day = solsticeDay(year), left = dayNum(day) - dayNum(today), [, m, d] = day.split('-').map(Number), wd = WEEKDAYS[new Date(Date.UTC(year, m - 1, d)).getUTCDay()];
  const phase = left === 0 ? 'today' : left > 0 && left <= ANNOUNCE ? 'soon' : left < 0 && left >= -10 ? 'after' : 'off';
  return { iso: today, phase, day, left, label: `${wd}, ${d}. ${MONTHS[m - 1]}`, wd, dm: `${d}.${m}.` };
}

// ---------- Gerede im Dorf und in den Läden ----------
// when = „am Montag, 21.12.“ / „übermorgen“ / „morgen“ / „heute Abend“; die Läden fragen sonnwendNews(wer) und bringen das Fest jedes zweite Mal zur Sprache
let NEWS = null;
const told = {};
const when = (n, big) => { const w = n.left === 0 ? 'heute Abend' : n.left === 1 ? 'morgen' : n.left === 2 ? 'übermorgen' : 'am ' + n.wd + ' (' + n.dm + ')'; return big ? w[0].toUpperCase() + w.slice(1) : w; };
const TALK = {
  laden: { soon: (n) => [`🎅 Herr Lametta: „${when(n, true)} brennt gleich neben meinem Laden das große Sonnwendfeuer – zur längsten Nacht des Jahres. Da kommt das ganze Dorf!“`, '🎅 Herr Lametta: „Hast du den Holzstoß hinter dem Laden gesehen? Jeden Tag wird er höher. Zur Sonnwende zünden wir ihn an.“'],
    today: (n) => [n.lit ? '🎅 Herr Lametta: „Heute ist die längste Nacht! Draußen neben dem Laden lodert das Sonnwendfeuer – geh nur hin, ich komme nach Ladenschluss nach.“' : '🎅 Herr Lametta: „Heute ist die längste Nacht! Draußen neben dem Laden warten alle am Holzstoß fürs Sonnwendfeuer – magst du ihn anzünden?“'],
    after: () => ['🎅 Herr Lametta: „Was für ein Feuer gestern! Ab jetzt werden die Tage wieder länger – jeden Tag ein Hahnenschritt.“'] },
  cafe: { soon: (n) => [`☕ Frau Zimt: „${when(n, true)} ist Sonnwendfeuer beim Weihnachtsladen! Ich bringe Glühwein und Lebkuchen mit.“`],
    today: () => ['☕ Frau Zimt: „Heute Abend ist Sonnwendfeuer! Der Holzstoß neben dem Weihnachtsladen ist höher als ein Haus. Ich schließe heute früher.“'],
    after: () => ['☕ Frau Zimt: „Mein Mantel riecht noch nach Rauch vom Sonnwendfeuer. Herrlich war’s!“'] },
  zeitung: { soon: (n) => [`📰 „Dorfzeitung: Großes Sonnwendfeuer ${when(n)} neben dem Weihnachtsladen – der Aushang hängt am Zuweg!“`],
    today: () => ['📰 „Dorfzeitung: Heute Sonnwendfeuer zur längsten Nacht! Treffpunkt neben dem Weihnachtsladen, Holz ist genug da.“'],
    after: () => ['📰 „Dorfzeitung: Funken bis zu den Sternen – das Sonnwendfeuer war das schönste seit Jahren.“'] },
  eule: { soon: (n) => [`🦉 Schuhu! ${when(n, true)} ist Wintersonnenwende. Dann brennt das große Feuer neben dem Weihnachtsladen – und danach werden die Nächte wieder kürzer.`],
    today: (n) => ['🦉 Schuhu! Heute ist die längste Nacht des Jahres. ' + (n.lit ? 'Draußen am Weihnachtsladen brennt das Sonnwendfeuer – das sollte man gesehen haben!' : 'Das Sonnwendfeuer am Weihnachtsladen wartet noch auf jemanden, der es anzündet!')],
    after: () => ['🦉 Schuhu! Seit gestern werden die Tage wieder länger. Eine Eule merkt so etwas.'] },
  bahnhof: { soon: (n) => [`🎫 ${when(n, true)} kommen viele Leute ins Dorf – zum Sonnwendfeuer am Weihnachtsladen. Da wird der Zug voll!`],
    today: () => ['🎫 Heute fahren alle zum Sonnwendfeuer am Weihnachtsladen. Bis zum letzten Zug sieht man die Funken fliegen!'],
    after: () => ['🎫 Gestern Abend sah man das Sonnwendfeuer bis hier herauf leuchten.'] },
  stand: { soon: (n) => [`🔥 Hast du schon gehört? ${when(n, true)} ist Sonnwendfeuer neben dem Weihnachtsladen – da gehe ich auch hin!`, `🔥 ${when(n, true)} zur Sonnwende: großes Feuer am Weihnachtsladen. Wir bringen gebrannte Mandeln mit!`],
    today: () => ['🔥 Heute ist Sonnwendfeuer am Weihnachtsladen! Sobald die Bude zu ist, geh ich rüber.'],
    after: () => ['🔥 Warst du gestern beim Sonnwendfeuer? So hoch hat es noch nie gebrannt!'] },
  dorf: { soon: (n) => [`Kommst du ${when(n)} zum Sonnwendfeuer? Neben dem Weihnachtsladen!`, 'Am Weg neben dem Weihnachtsladen hängt ein Aushang – Sonnwendfeuer zur längsten Nacht!'],
    today: (n) => (n.lit ? ['Siehst du den Feuerschein dort drüben? Das Sonnwendfeuer brennt!'] : ['Alle stehen schon am Holzstoß neben dem Weihnachtsladen – zündest du das Sonnwendfeuer an?', ...(n.late ? [] : ['Heute ist Sonnwendfeuer neben dem Weihnachtsladen – gehst du auch hin?'])]),
    after: () => ['Seit gestern werden die Tage wieder länger. Das Sonnwendfeuer war wunderbar!'] },
};
const LIT = 'sonnwendLit';   // Tag, an dem das Feuer angezündet wurde
const litDay = () => { try { return localStorage.getItem(LIT) || ''; } catch { return ''; } };
/** Stand samt Anzünden: feast = Holzstoß bereit oder brennend, lit = brennt, late = Fest verpasst und noch nicht nachgeholt (gilt als Festtag). */
function festival(iso) {
  const n = sonnwendPhase(iso), on = litDay(), lit = on === n.iso;
  const late = n.phase === 'after' && (lit || on.slice(0, 4) !== n.iso.slice(0, 4));
  return { ...n, lit: lit && (late || n.phase === 'today'), late, feast: late || n.phase === 'today' };
}
/** Satz über das Fest für einen Laden (laden, cafe, zeitung, eule, bahnhof, stand) oder null; jedes zweite Gespräch, außerhalb der Festtage nie. */
export function sonnwendNews(who) {
  const n = NEWS, T = TALK[who]; if (!n || !T || n.late) return null;
  const key = n.phase === 'today' ? 'today' : n.phase === 'soon' ? 'soon' : n.phase === 'after' && n.left === -1 ? 'after' : null;
  if (!key) return null;
  const c = (told[who] = (told[who] || 0) + 1);
  if (c % 2 !== 1) return null;
  const L = T[key](n); return L[((c - 1) / 2) % L.length];
}

// ---------- Zeichenhilfen ----------
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
// Flache Scheibe, die dem Gelände folgt (Trittschnee, Glutschein, Asche); y relativ zu base
function drape(R, seg, heightAt, cx, cz, base, lift) {
  const g = new THREE.PlaneGeometry(R * 2, R * 2, seg, seg).rotateX(-Math.PI / 2), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, heightAt(cx + P.getX(i), cz + P.getZ(i)) - base + lift);
  g.computeVertexNormals(); return g;
}

// Flammen: alle Zungen in EINEM Mesh; Flackern, Höhe und Wind rechnet der Vertex-Shader je Zunge (aBase = Fußpunkt, aDim = Breite/Höhe, aSeed = Zufall/Winkel)
const FLAME_VS = `attribute vec3 aBase; attribute vec2 aDim; attribute vec2 aSeed; uniform float uTime, uBlaze; varying vec2 vUv; varying float vSeed;
  void main() {
    float s = aSeed.x, t = uTime, tall = clamp(aDim.y / 9.0, 0.0, 1.0);
    float k = 1.0 + sin(t * (3.1 - tall * 1.4 + s * 1.7) + s * 6.0) * 0.12 + sin(t * (7.3 - tall * 3.0 + s * 2.3) + s * 3.0) * 0.07;
    float h = uv.y * aDim.y * k * (1.0 + uBlaze * 0.3), w = (uv.x - 0.5) * aDim.x * (1.0 + sin(t * 3.0 + s * 9.0) * 0.07) * (1.0 + uBlaze * 0.12);
    float lean = uv.y * uv.y * aDim.y * (0.07 + 0.05 * sin(t * 0.6 + s * 4.0));
    vec3 p = aBase + vec3(cos(aSeed.y) * w + lean * 0.45, h, -sin(aSeed.y) * w + lean * 0.8);
    vUv = uv; vSeed = s; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const FLAME_FS = `uniform float uTime; varying vec2 vUv; varying float vSeed;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main() {
    float y = vUv.y, t = uTime * 1.7 + vSeed * 7.0;
    float a = n(vec2(vUv.x * 3.5 + vSeed * 13.0, y * 3.0 - t)), b = n(vec2(vUv.x * 8.0, y * 7.0 - t * 1.9 + vSeed * 5.0));
    float x = (vUv.x - 0.5) * 2.0 + (a - 0.5) * 0.9 * y;
    float width = 0.9 * smoothstep(0.0, 0.12, y) * (1.0 - y * 0.9);
    float body = smoothstep(width, width * 0.2, abs(x)) * smoothstep(0.12, 0.75, a * 0.65 + b * 0.55 + 0.5 - y);
    vec3 col = mix(vec3(1.0, 0.56, 0.12), vec3(1.0, 0.28, 0.02), smoothstep(0.05, 0.4, y));
    col = mix(col, vec3(0.8, 0.12, 0.02), smoothstep(0.45, 0.92, y));
    gl_FragColor = vec4(col, body * 0.26);
  }`;
// Funken: steigen spiralig auf, treiben mit dem Wind und verglühen (rein im Shader, keine Daten je Frame)
const SPARK_VS = `attribute vec4 aSeed; uniform float uTime, uBlaze, uScale; varying float vLife; varying float vHot;
  void main() {
    float life = fract(uTime * (0.11 + aSeed.y * 0.12) + aSeed.x), a = aSeed.w * 6.2832 + life * (2.0 + aSeed.y * 5.0);
    float r = aSeed.z * 2.2 * (1.0 - life * 0.5) + life * life * 3.0 * aSeed.z;
    vec3 p = vec3(cos(a) * r + sin(uTime * 0.4 + aSeed.x * 31.0) * life * 2.2 + life * life * 3.0, 1.2 + life * (13.0 + aSeed.y * 12.0) * (1.0 + uBlaze * 0.35), sin(a) * r + life * life * 5.0);
    vLife = life; vHot = aSeed.y;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = max(1.5, uScale * (0.07 + 0.08 * aSeed.y) * (1.0 - life * 0.55) / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const SPARK_FS = `varying float vLife; varying float vHot;
  void main() {
    float d = length(gl_PointCoord - 0.5), a = smoothstep(0.5, 0.05, d) * (1.0 - smoothstep(0.55, 1.0, vLife)) * (0.75 + 0.25 * sin(vLife * 60.0 + vHot * 20.0));
    gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 0.3, 0.05), vLife) * 2.2, a);
  }`;
// Rauch: große weiche Ballen, unten vom Feuer angestrahlt, oben grau-blau im Mondlicht
const SMOKE_VS = `attribute vec4 aSeed; uniform float uTime, uScale, uAmount; varying float vLife; varying float vA;
  void main() {
    float life = fract(uTime * (0.035 + aSeed.y * 0.03) + aSeed.x);
    vec3 p = vec3(sin(aSeed.w * 6.2832 + life * 3.0) * (0.8 + life * 3.0) + life * life * 9.0, 4.0 + life * 26.0, cos(aSeed.w * 6.2832 + life * 2.0) * (0.8 + life * 3.0) + life * life * 13.0);
    vLife = life; vA = uAmount * (0.5 + 0.5 * aSeed.z);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = uScale * (2.5 + life * 9.0) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const SMOKE_FS = `varying float vLife; varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5), a = smoothstep(0.5, 0.0, d) * smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife)) * vA;
    gl_FragColor = vec4(mix(vec3(0.55, 0.32, 0.2), vec3(0.2, 0.22, 0.3), smoothstep(0.0, 0.35, vLife)), a);
  }`;

const PEOPLE = [   // Farben der Leute im Kreis; kid = Kind
  { coat: 0x8e2f3a, hat: 0x2f6e4c, scarf: 0xf3d36a, hair: 0x6a4a30 }, { coat: 0x2f5f9e, hat: 0xc4262e, scarf: 0xffffff, hair: 0x3a2a20 }, { coat: 0x6a3a7e, hat: 0xe2b34a, scarf: 0x2f7d4f, hair: 0xc9a45a },
  { coat: 0x2f7d4f, hat: 0xc4262e, scarf: 0xe5484d, hair: 0x2a1c14, kid: true }, { coat: 0xb5483a, hat: 0x2f6fb3, scarf: 0xffd25a, hair: 0xd8d0c0 }, { coat: 0x4a5a7a, hat: 0xd98b2b, scarf: 0xc2587a, hair: 0x6a4a30 },
  { coat: 0xd98b2b, hat: 0x4a8bff, scarf: 0xffffff, hair: 0xb0703a, kid: true }, { coat: 0x3a4c80, hat: 0xffc83d, scarf: 0xb5483a, hair: 0x3a2a20 }, { coat: 0x7a3b22, hat: 0x2f9e66, scarf: 0xf6f3ec, hair: 0xc9a45a },
  { coat: 0xc2587a, hat: 0xffffff, scarf: 0x2f5f9e, hair: 0x6a4a30 }, { coat: 0x2f6e4c, hat: 0xc9822b, scarf: 0xf3d36a, hair: 0xd8d0c0 }, { coat: 0x8a4f7d, hat: 0x3fbf7f, scarf: 0xffd25a, hair: 0x2a1c14, kid: true },
  { coat: 0x5a6a3a, hat: 0xc4262e, scarf: 0x8fd0ff, hair: 0xb0703a }, { coat: 0x9a3b4f, hat: 0x2f6fb3, scarf: 0xf6f3ec, hair: 0x3a2a20 }, { coat: 0x2b4fa8, hat: 0xe5484d, scarf: 0xffd25a, hair: 0x6a4a30, kid: true },
  { coat: 0x6a5040, hat: 0x2f7d4f, scarf: 0xe5484d, hair: 0xd8d0c0 },
];
const NAMES = ['Frau Holler', 'Herr Kienspan', 'Oma Glut', 'Lotte', 'Opa Ruß', 'Frau Tanner', 'Paul', 'Herr Scheit', 'Frau Funke', 'Anni Licht', 'Sepp', 'Mia', 'Herr Zunder', 'Frau Wärmer', 'Ben', 'Herr Asch'];
const CROWD_LINES = ['So ein Feuer! Da wird einem bis in die Zehen warm.', 'Ab morgen werden die Tage wieder länger – darauf einen Glühwein!', 'Schau, wie die Funken bis zu den Sternen fliegen!', 'Die längste Nacht des Jahres – und keiner friert.',
  'Mein Opa stand schon am Sonnwendfeuer. Und sein Opa auch.', 'Wünsch dir was, wenn ein großer Funke aufsteigt!', 'Puh, ist das heiß! Einen Schritt zurück, bitte.', 'Hörst du, wie es knackt und kracht?'];
const WARM_LINES = ['🔥 Du hältst die Hände ans Feuer. Die Hitze schlägt dir ins Gesicht, hinter dir ist es eiskalt – Sonnwende eben.', '🔥 Ein Scheit bricht zusammen, ein Funkenregen steigt in den Nachthimmel. „Ooooh!“, macht der ganze Kreis.',
  '🔥 Längste Nacht, hellstes Feuer. Ab morgen holt sich die Sonne jeden Tag ein Stückchen zurück.', '🔥 Es riecht nach Harz, Rauch und Glühwein. Irgendwer stimmt ein Lied an.'];

export function createSonnwend({ oldSurface, scene, camera, player, things, playerBlockers, figBlockers, audio, glowTex, softTex, heightAt, clearArea, say, onThing, site, loop = [], date = '', reduced = false }) {
  const F = { x: site.x, z: site.z }, baseY = heightAt(F.x, F.z), rnd = seeded(2112);
  const root = new THREE.Group(); root.position.set(F.x, baseY, F.z); scene.add(root);
  clearArea(F.x, F.z, site.r);   // Platz frei: keine Bäume und Felsen im Kreis
  for (const [x, z] of loop) if (Math.hypot(x - F.x, z - F.z) < 16) clearArea(x, z, 0.3);   // und keine auf der Loipe, die jetzt außen herum führt
  const snowM = lam(0xf2f6ff), stoneM = [lam(0x6c6f80), lam(0x83808c), lam(0x5d6070)], twig = lam(0x5a3f2a), fir = lam(0x24553a), firDark = lam(0x1d4630);

  // ---------- Platz: festgetretener Schnee, Steinkranz (immer da) ----------
  const trod = new THREE.Mesh(drape(site.r + 0.6, 28, heightAt, F.x, F.z, baseY, 0.03), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    map: canvasTex(256, 256, (g, s) => {
      const r = seeded(77), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, 'rgba(150,160,200,0.55)'); gr.addColorStop(0.7, 'rgba(160,170,210,0.4)'); gr.addColorStop(1, 'rgba(170,180,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 520; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s * 0.46, x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d; g.fillStyle = r() < 0.5 ? 'rgba(70,80,130,0.22)' : 'rgba(110,120,170,0.16)'; g.beginPath(); g.ellipse(x, y, 2 + r() * 2, 4 + r() * 3, r() * 3, 0, 7); g.fill(); }
    }) }));
  trod.renderOrder = 1; root.add(trod); oldSurface?.(trod);
  const ring = new THREE.Group(); root.add(ring);
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * 6.283 + (rnd() - 0.5) * 0.1, k = 0.2 + rnd() * 0.1, rr = 4.3 + (rnd() - 0.5) * 0.2, x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = heightAt(F.x + x, F.z + z) - baseY;
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), stoneM[i % 3]); s.scale.set(k * 1.3, k * 0.6, k); s.rotation.set(rnd() * 0.3, -a, rnd() * 0.3); s.position.set(x, y + k * 0.2, z); ring.add(s);
    if (i % 3 === 0) { const c = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), snowM); c.scale.set(k * 0.9, k * 0.3, k * 0.7); c.position.set(x, y + k * 0.55, z); ring.add(c); }
  }
  mergeStatic(ring);

  // ---------- Holzstoß: breiter, flacher Kegel aus langen Stangen, die sich oben überkreuzen; innen ein Haufen Scheite ----------
  const bark = woodMats()[0];
  const pile = new THREE.Group(); root.add(pile);
  const wood = new THREE.Group(), snowCap = new THREE.Group(); pile.add(wood, snowCap);
  // Ein Bauabschnitt je Ankündigungstag: erst die Scheite, dann nach und nach die Stangen; der Schnee liegt jeweils auf dem, was schon da ist
  const stages = Array.from({ length: ANNOUNCE }, () => { const w = new THREE.Group(), sn = new THREE.Group(); wood.add(w); snowCap.add(sn); return { w, sn }; });
  const APEX = 5.0;
  const pole = (bx, bz, tx, ty, tz, r0, parent) => {
    const a = new THREE.Vector3(bx, 0, bz), b = new THREE.Vector3(tx, ty, tz), len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.55, r0, len, 7), bark); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); parent.add(m); return m;
  };
  for (let i = 0; i < 40; i++) {   // äußere Stangen: oben knapp aneinander vorbei, die Enden ragen verschieden weit hinaus
    const a = i / 40 * 6.283 + (rnd() - 0.5) * 0.1, r = 3.55 + rnd() * 0.4, ta = a + Math.PI + (rnd() - 0.5) * 1.6, tr = 0.1 + rnd() * 0.45;
    pole(Math.cos(a) * r, Math.sin(a) * r, Math.cos(ta) * tr, APEX - 0.5 + rnd() * 1.3, Math.sin(ta) * tr, 0.07 + rnd() * 0.035, stages[[1, 3, 2, 4][i % 4]].w);   // rundum verteilt
  }
  for (let i = 0; i < 22; i++) {   // kürzere Stangen dazwischen
    const a = (i + 0.5) / 22 * 6.283 + (rnd() - 0.5) * 0.2, r = 3.1 + rnd() * 0.4, h = 1.6 + rnd() * 1.8, tr = r * (1 - h / APEX) * 0.85;
    pole(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a + 0.2) * tr, h, Math.sin(a + 0.2) * tr, 0.055 + rnd() * 0.035, stages[2 + (i % 3)].w);
  }
  const axis = new THREE.Vector3(0, 1, 0);
  const hs = Array.from({ length: 90 }, () => rnd() * rnd() * 2.6).sort((a, b) => a - b);   // von unten nach oben gestapelt
  for (let i = 0; i < 90; i++) {   // Scheite im Inneren, Stirnseiten nach außen: unten breit, nach oben weniger
    const st = stages[i < 40 ? 0 : i < 70 ? 1 : 2], h = hs[i], a = rnd() * 6.283, r = Math.sqrt(rnd()) * 2.7 * (1 - h / 3.6), k = 0.11 + rnd() * 0.08;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(k, k, 0.7 + rnd() * 0.8, 7), bark);
    c.quaternion.setFromUnitVectors(axis, new THREE.Vector3(Math.cos(a), (rnd() - 0.5) * 0.3, Math.sin(a)).normalize()); c.position.set(Math.cos(a) * r, h + k, Math.sin(a) * r); st.w.add(c);
    if (i % 6 === 0 && r > 1.8) { const t = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), snowM); t.scale.set(k * 2.2, k * 0.6, k * 1.6); t.rotation.y = -a; t.position.set(Math.cos(a) * r, h + k * 2, Math.sin(a) * r); st.sn.add(t); }
  }
  for (const st of stages) { mergeStatic(st.w); mergeStatic(st.sn); }
  const woodTint = []; wood.traverse((o) => { if (o.isMesh) woodTint.push([o.material, o.material.color.clone().multiplyScalar(1.35)]); });   // etwas heller als die Rinde im Dorf, sonst nachts fast schwarz
  const charred = (k) => { for (const [m, c] of woodTint) { m.color.copy(c).multiplyScalar(1 - 0.93 * k); if (m.emissive) m.emissive.setHex(0x160500).multiplyScalar(k); } };   // 0 = frisches Holz, 1 = verkohlt

  // ---------- Feuer ----------
  const fire = new THREE.Group(); root.add(fire);
  const U = { uTime: { value: 0 }, uBlaze: { value: 0 }, uScale: { value: 600 }, uAmount: { value: 0.16 } };
  { const L = [];   // [x, z, Breite, Höhe]
    for (let i = 0; i < 2; i++) L.push([(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 4.2 - i * 0.8, 11.5 - i * 2.4]);   // die große Flamme weit über die Spitze
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rnd() * 0.4, r = 0.6 + rnd() * 0.8; L.push([Math.cos(a) * r, Math.sin(a) * r, 2.0 + rnd() * 0.8, 3.8 + rnd() * 2.2]); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + rnd() * 0.3, r = 1.8 + rnd() * 0.5; L.push([Math.cos(a) * r, Math.sin(a) * r, 1.1 + rnd() * 0.5, 1.3 + rnd() * 1.4]); }
    // Flammenzungen außen um das Holz herum: sie umschlagen die Stangen, statt nur dahinter zu glühen
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + rnd() * 0.25, r = 2.9 + rnd() * 0.6; L.push([Math.cos(a) * r, Math.sin(a) * r, 1.0 + rnd() * 0.7, 1.6 + rnd() * 2.2]); }
    const geos = [];
    L.forEach(([x, z, w, h]) => {
      const s = rnd(), turn = rnd() * 3.14, y = heightAt(F.x + x, F.z + z) - baseY + 0.15;
      for (let k = 0; k < 3; k++) {
        const g = new THREE.PlaneGeometry(1, 1); g.deleteAttribute('normal');
        const n = g.attributes.position.count; g.setAttribute('aBase', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [x, y, z][i % 3]), 3));
        g.setAttribute('aDim', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? h : w)), 2)); g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? turn + k * Math.PI / 3 : s)), 2));
        g.attributes.position.array.set(new Float32Array(n * 3).map((_, i) => [x, y + h / 2, z][i % 3])); geos.push(g);
      }
    });
    const geo = mergeGeometries(geos); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 7, 0), 12);
    const flames = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: FLAME_VS, fragmentShader: FLAME_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    flames.renderOrder = 6; fire.add(flames);
    const pts = (n, vs, fs, blend) => { const g = new THREE.BufferGeometry(), r = seeded(n * 7 + 3); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n * 4).map(() => r()), 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 14, 4), 22);
      const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: blend })); p.renderOrder = 7; fire.add(p); return p; };
    pts(reduced ? 90 : 220, SPARK_VS, SPARK_FS, THREE.AdditiveBlending);
    pts(reduced ? 14 : 34, SMOKE_VS, SMOKE_FS, THREE.NormalBlending).renderOrder = 5;
  }
  // Glutbett unter dem Holzstoß und warmer Schein auf dem Schnee ringsum
  const embers = new THREE.Mesh(drape(4.1, 18, heightAt, F.x, F.z, baseY, 0.07), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    map: canvasTex(256, 256, (g, s) => {
      const r = seeded(9), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,150,50,1)'); gr.addColorStop(0.55, 'rgba(210,60,12,0.95)'); gr.addColorStop(0.8, 'rgba(60,20,10,0.85)'); gr.addColorStop(1, 'rgba(40,30,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s * 0.42; g.fillStyle = r() < 0.35 ? 'rgba(30,18,14,0.8)' : r() < 0.6 ? 'rgba(255,200,90,0.9)' : 'rgba(255,90,20,0.8)'; g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1.5 + r() * 4, 0, 7); g.fill(); }
    }) }));
  embers.renderOrder = 3; fire.add(embers);
  const shine = new THREE.Mesh(drape(17, 24, heightAt, F.x, F.z, baseY, 0.09), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff7a30, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
  shine.renderOrder = 4; fire.add(shine);
  const halo = [[2.4, 14, 0.3], [7.5, 22, 0.2]].map(([y, s, o]) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.y = y; sp.scale.set(s, s, 1); sp.userData.o = o; sp.userData.s = s; fire.add(sp); return sp; });
  // Licht: nur am Festtag sichtbar – ein unsichtbares Licht kostet nichts; das einmalige Neuübersetzen der Shader beim Tageswechsel ist verschmerzbar
  const light = new THREE.PointLight(0xff8a3a, 0, 42, 2); light.position.set(F.x, baseY + 3.2, F.z); light.visible = false; scene.add(light);

  // ---------- Asche danach ----------
  const ash = new THREE.Group(); root.add(ash);
  { const m = new THREE.Mesh(drape(4.3, 18, heightAt, F.x, F.z, baseY, 0.06), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      map: canvasTex(256, 256, (g, s) => { const r = seeded(5), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(38,32,30,1)'); gr.addColorStop(0.6, 'rgba(60,54,52,0.95)'); gr.addColorStop(0.85, 'rgba(90,88,96,0.5)'); gr.addColorStop(1, 'rgba(120,120,130,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
        for (let i = 0; i < 160; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s * 0.4; g.fillStyle = r() < 0.15 ? 'rgba(200,70,20,0.7)' : 'rgba(20,16,14,0.6)'; g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1 + r() * 3, 0, 7); g.fill(); } }) }));
    m.renderOrder = 3; ash.add(m);
    const logs = new THREE.Group(); ash.add(logs); const burnt = lam(0x2e2622);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.283, r = rnd() * 2.6, l = 1.2 + rnd() * 1.6; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, l, 6), burnt); c.rotation.set(Math.PI / 2 - 0.08, 0, 0); c.rotation.y = rnd() * 3; c.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r); logs.add(c); }
    // Aschehaufen: flache, unebene Kuppe in der Mitte mit helleren Flocken, halb eingesunkene und angelehnte Stangenreste darin
    const grey = [lam(0x55504e), lam(0x6e6a69), lam(0x3c3735)];
    const heap = (x, z, r, h, m) => { const g = new THREE.SphereGeometry(1, 14, 7, 0, 6.2832, 0, Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + Math.sin(P.getX(i) * 7 + P.getZ(i) * 5) * 0.12; P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.scale.set(r, h, r); o.position.set(x, heightAt(F.x + x, F.z + z) - baseY, z); logs.add(o); };
    heap(0, 0, 1.9, 0.6, grey[0]);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.283, r = 0.7 + rnd() * 1.6; heap(Math.cos(a) * r, Math.sin(a) * r, 0.35 + rnd() * 0.5, 0.12 + rnd() * 0.2, grey[i % 3]); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + rnd() * 0.5, r = 1.0 + rnd() * 0.7, l = 1.1 + rnd() * 1.0; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, l, 6), burnt); c.position.set(Math.cos(a) * r, 0.45, Math.sin(a) * r); c.rotation.set(0, -a, 0.9 + rnd() * 0.4); logs.add(c); }
    mergeStatic(logs); }

  // ---------- Leute im Kreis (am Festtag): in der Nähe einzeln und bewegt, von weitem als ein einziges Mesh ----------
  const pathDir = Math.atan2(site.weg.to.z - F.z, site.weg.to.x - F.x);
  const people = [], crowd = new THREE.Group(); root.add(crowd); crowd.visible = false;
  let talks = 0;
  const show = (p, v) => { if (p.shown === v) return; p.shown = v; p.g.visible = v; p.g.traverse((o) => o.layers.set(v ? 0 : 31)); };   // ausgeblendet auch nicht anklickbar
  {
    const n = reduced ? 12 : PEOPLE.length, gap = 0.42, span = 6.283 - gap * 2;
    for (let i = 0; i < n; i++) {
      const c = PEOPLE[i % PEOPLE.length], a = pathDir + gap + (i + 0.5) / n * span + (rnd() - 0.5) * 0.12, r = 5.8 + (i % 2) * 0.8 + rnd() * 0.4, x = F.x + Math.cos(a) * r, z = F.z + Math.sin(a) * r;
      let g = buildVillager({ ...c, raw: true }); const P = g.userData.parts;
      if (P?.head && P.armL && P.armR) g = compactFigure(g, [P.head, P.armL, P.armR]);   // Beine stehen still: Rumpf, Kopf und Arme genügen (4 Zeichenaufrufe)
      if (c.kid) g.scale.setScalar(0.74);
      g.position.set(x, heightAt(x, z), z); g.rotation.y = Math.atan2(F.x - x, F.z - z); scene.add(g);
      const fig = { g, name: NAMES[i % NAMES.length], quotes: CROWD_LINES, hop: 0, wave: 0, state: 'idle', idle: 0 };
      fig.tap = () => say?.(fig, CROWD_LINES[(i + talks++) % CROWD_LINES.length]);
      g.traverse((o) => { o.userData.fig = fig; });
      const blk = { x, z, r: 0 }; playerBlockers.push(blk);
      people.push({ g, P: g.userData.parts, fig, blk, ph: rnd() * 6.283, warm: i % 3 !== 1, kid: !!c.kid, a, yaw: g.rotation.y, shown: true });
    }
    // Fernansicht: alle Figuren in ihrer Grundhaltung zu einem Mesh (gelingt, wenn sie das gemeinsame Figuren-Material teilen)
    try {
      root.updateMatrixWorld(true);
      const by = new Map(), inv = root.matrixWorld.clone().invert();   // je Material sammeln; gezeichnet wird nur das häufigste (Kleinkram fällt von weitem nicht auf)
      for (const p of people) { p.g.updateMatrixWorld(true); p.g.traverse((o) => { if (!o.isMesh || Array.isArray(o.material)) return; for (let q = o; q && q !== p.g; q = q.parent) if (!q.visible) return; let l = by.get(o.material); if (!l) by.set(o.material, (l = [])); l.push(o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))); }); }
      const [mat, geos] = [...by.entries()].sort((a, b) => b[1].length - a[1].length)[0] || [];
      const geo = geos?.length > 1 && mergeGeometries(geos); if (geo) crowd.add(new THREE.Mesh(geo, mat));
    } catch { crowd.clear(); }
    for (const p of people) show(p, false);
  }
  const crowdOk = crowd.children.length > 0;

  // ---------- Hindernisse, Knöpfe ----------
  const pileBlk = { x: F.x, z: F.z, r: 0 }, figBlk = { x: F.x, z: F.z, r: 0 }; playerBlockers.push(pileBlk); figBlockers.push(figBlk);
  const warmAt = { x: F.x + Math.cos(pathDir) * 5.2, z: F.z + Math.sin(pathDir) * 5.2 };
  let warmI = 0, flare = 0, nextFlare = 6;
  const fireThing = { x: 1e5, z: 1e5, see: { x: F.x, z: F.z }, w: 3, r: 3.2, label: '🔥 Am Sonnwendfeuer wärmen', action: () => {
    flare = 1; nextFlare = 14 + Math.random() * 10; audio?.flare?.();
    const p = people.slice().sort((q, s) => Math.hypot(q.g.position.x - player.x, q.g.position.z - player.z) - Math.hypot(s.g.position.x - player.x, s.g.position.z - player.z))[0];
    if (p && say) say(p.fig, CROWD_LINES[talks++ % CROWD_LINES.length]);
    onThing?.('sonnwend', { fire: true, text: WARM_LINES[warmI++ % WARM_LINES.length] });
  } };
  const pileThing = { x: 1e5, z: 1e5, see: { x: F.x, z: F.z }, w: 3, r: 3.6, label: '', action: () => {
    const n = state.n; if (n.feast) { ignite(); return; } onThing?.('sonnwend', { text: n.left === 1 ? '🪵 Fertig aufgeschichtet. Morgen Abend wird er angezündet – zur längsten Nacht des Jahres!' : `🪵 Der Holzstoß für das Sonnwendfeuer wächst jeden Tag. Noch ${n.left} Tage bis zur Wintersonnenwende (${n.label}).` });
  } };
  function ignite() {
    if (!state.n.feast || state.n.lit) return;
    try { localStorage.setItem(LIT, state.n.iso); } catch { /* egal */ }
    state.n = { ...state.n, lit: true }; apply(); grow = 0.04; flare = 1; nextFlare = 14; audio?.flare?.();
    onThing?.('sonnwend', { fire: true, text: '🔥 Erst knistert es nur, dann greifen die Flammen um sich. Alle jubeln – du hast das Sonnwendfeuer entzündet!' });
  }
  things.push(fireThing, pileThing);

  // ---------- Aushang am Zuweg (setWay, sobald world.js den Weg gebaut hat) ----------
  const sign = new THREE.Group(); scene.add(sign); sign.visible = false;
  let signTex = null, signThing = null, signFace = null;
  function paintSign(n) {
    const t = canvasTex(768, 512, (g, w, h) => {
      g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f3e2b8'); gr.addColorStop(1, '#e2c88e'); g.fillStyle = gr; g.fillRect(18, 18, w - 36, h - 36);
      g.strokeStyle = '#8e1d26'; g.lineWidth = 6; g.strokeRect(34, 34, w - 68, h - 68);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#8e1d26'; g.font = 'bold 66px Georgia, serif'; g.fillText('Sonnwendfeuer', w / 2, 96, w - 270);
      g.fillStyle = '#3a2414'; g.font = 'italic 36px Georgia, serif'; g.fillText('zur längsten Nacht des Jahres', w / 2, 154, w - 110);
      g.font = 'bold 52px Georgia, serif'; g.fillStyle = '#2a1a10'; g.fillText(n.left === 0 ? 'Heute Abend!' : n.label, w / 2, 224, w - 110);
      g.font = '34px Georgia, serif'; g.fillText('ab Einbruch der Dunkelheit', w / 2, 280, w - 110);
      g.fillText('neben dem Weihnachtsladen  ➜', w / 2, 326, w - 110);
      g.font = 'italic 30px Georgia, serif'; g.fillStyle = '#5a3a22'; g.fillText('Glühwein · Stockbrot · Lieder ums Feuer', w / 2, 378, w - 110);
      for (const [x, y] of [[88, 98], [w - 88, 98]]) { g.fillStyle = '#e2602a'; g.beginPath(); g.moveTo(x, y - 46); g.quadraticCurveTo(x + 30, y, x, y + 26); g.quadraticCurveTo(x - 30, y, x, y - 46); g.fill(); g.fillStyle = '#ffc04a'; g.beginPath(); g.moveTo(x, y - 18); g.quadraticCurveTo(x + 14, y + 6, x, y + 22); g.quadraticCurveTo(x - 14, y + 6, x, y - 18); g.fill(); }
      if (n.left === 0) { g.save(); g.translate(w / 2, h - 72); g.rotate(-0.04); g.fillStyle = '#c4262e'; g.fillRect(-150, -32, 300, 64); g.fillStyle = '#fff'; g.font = 'bold 40px system-ui, sans-serif'; g.fillText('HEUTE!', 0, 2); g.restore(); }
      else if (n.left > 0) { g.save(); g.translate(w / 2, h - 72); g.rotate(-0.04); g.fillStyle = '#2f6e4c'; g.fillRect(-120, -28, 240, 56); g.fillStyle = '#fff'; g.font = 'bold 30px system-ui, sans-serif'; g.fillText(n.left === 1 ? 'morgen!' : 'noch ' + n.left + ' Tage', 0, 2); g.restore(); }
    });
    signTex?.dispose(); signTex = t; if (signFace) { signFace.material.map = t; signFace.material.emissiveMap = t; signFace.material.needsUpdate = true; }
  }
  function setWay(way, avoid = []) {
    if (!way) return;
    // Platz am Wegrand, möglichst weit weg von Laternen (die stünden sonst genau vor dem Aushang)
    const room = (q) => Math.min(99, ...avoid.map((l) => Math.hypot(l.x - q.x, l.z - q.z)));
    const cands = [];
    // Abstand zum Ringweg (der Weg beginnt 0,9 m außerhalb seiner Mitte): dort fährt der Rentierschlitten, also erst ein Stück den Zuweg hinein
    const q0 = way.at(0), rMin = Math.hypot(q0.x, q0.z) + 2.8;
    for (let d = 2.4; d < Math.min(way.len - 1, 9); d += 0.6) for (const side of [2.2, -2.2]) { const p = way.at(d), x = p.x + p.nx * side, z = p.z + p.nz * side; if (Math.hypot(x, z) >= rMin) cands.push({ p, side, x, z }); }
    const best = cands.find((c) => room(c) > 3.2) || cands.sort((a, b) => room(b) - room(a))[0];
    const { p, side, x, z } = best, y = heightAt(x, z);
    const k = Math.sign(side) * 0.45, fx = -p.tx - p.nx * k, fz = -p.tz - p.nz * k, fl = Math.hypot(fx, fz);   // Vorderseite zum Ringweg hin, etwas zum Weg gedreht
    sign.position.set(x, y, z); sign.rotation.y = Math.atan2(fx, fz);
    const brown = lam(0x5a3a22), dark = lam(0x3a2616);
    const add = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); sign.add(o); return o; };
    for (const sx of [-0.85, 0.85]) { add(new THREE.CylinderGeometry(0.06, 0.075, 2.3, 7), dark, sx, 1.15, 0); add(snowHeap(sx > 0 ? 1 : 2), snowM, sx, -0.015, 0).scale.set(0.42, 0.14, 0.42); }
    add(new THREE.BoxGeometry(1.9, 1.3, 0.07), brown, 0, 1.55, -0.04);
    { const r = add(new THREE.BoxGeometry(2.15, 0.07, 0.42), dark, 0, 2.3, 0.02); r.rotation.x = 0.18; const s = add(new THREE.BoxGeometry(2.1, 0.07, 0.38), snowM, 0, 2.35, 0.02); s.rotation.x = 0.18; }
    for (let i = 0; i < 11; i++) { const b = add(new THREE.SphereGeometry(1, 7, 5), i % 2 ? fir : firDark, -0.95 + i * 0.19, 2.22, 0.16); b.scale.set(0.12, 0.08, 0.1); }
    mergeStatic(sign, true);
    signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.16), new THREE.MeshLambertMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.32 })); signFace.position.set(0, 1.55, 0.002); sign.add(signFace);
    const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb050, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })); lamp.position.set(0, 2.1, 0.45); lamp.scale.set(1.6, 1.6, 1); sign.add(lamp);
    playerBlockers.push({ x, z, r: 0.45 });
    const front = { x: x + fx / fl * 2.2, z: z + fz / fl * 2.2 };
    signThing = { x: front.x, z: front.z, see: { x, z }, w: 1.9, r: 1.9, label: '📜 Aushang lesen', action: () => { const n = state.n; onThing?.('sonnwend', { text: n.left === 0 ? `📜 „Sonnwendfeuer zur längsten Nacht des Jahres – heute Abend, ${n.label}, neben dem Weihnachtsladen. Glühwein, Stockbrot und Lieder ums Feuer!“ Folge einfach dem Weg.` : `📜 „Sonnwendfeuer zur längsten Nacht des Jahres – ${n.label}, ab Einbruch der Dunkelheit, neben dem Weihnachtsladen. Glühwein, Stockbrot und Lieder ums Feuer!“` }); } };
    signThing.home = { x: front.x, z: front.z }; things.push(signThing);
    sign.userData.at = { x, z };
    apply();
  }

  // ---------- Zustand je Tag ----------
  const state = { n: festival(date) };
  let grow = 0;   // 0 = aus, 1 = volle Größe; wächst nach dem Anzünden in etwa sechs Sekunden
  const hide = (t) => { t.x = 1e5; t.z = 1e5; };
  function apply() {
    const n = state.n, ph = n.feast ? 'today' : n.phase, feast = n.feast, burning = n.lit;
    grow = burning ? 1 : 0; NEWS = ph === 'off' ? null : n;
    sign.visible = ph === 'soon' || (feast && !n.late);
    if (signThing) { if (sign.visible) { signThing.x = signThing.home.x; signThing.z = signThing.home.z; } else hide(signThing); }
    if (sign.visible) paintSign(n);
    pile.visible = ph === 'soon' || feast;
    const built = ph === 'soon' ? Math.min(ANNOUNCE, ANNOUNCE - n.left + 1) : ANNOUNCE; stages.forEach((st, i) => { st.w.visible = st.sn.visible = i < built; }); state.built = built;
    snowCap.visible = pile.visible && !burning; charred(grow);
    fire.visible = burning; ash.visible = ph === 'after';
    pileBlk.r = pile.visible ? (feast ? 4.6 : built < 2 ? 3.0 : 4.0) : 0; figBlk.r = feast ? 7.5 : pile.visible ? 4.4 : 0;
    for (const p of people) { p.blk.r = feast ? 0.38 : 0; if (!feast) show(p, false); }
    crowd.visible = feast && crowdOk; lod = null;
    if (burning) { fireThing.x = warmAt.x; fireThing.z = warmAt.z; } else hide(fireThing);
    pileThing.label = feast ? '🔥 Sonnwendfeuer anzünden' : '🪵 Holzstoß anschauen';
    if (pile.visible && !burning) { pileThing.x = warmAt.x; pileThing.z = warmAt.z; } else hide(pileThing);
    light.visible = feast; if (!burning) { light.intensity = 0; if (snd) snd.mix.gain.value = 0; }
  }
  function setDay(iso) { state.n = festival(iso); apply(); }

  // ---------- Klang: eigenes Knistern (wie das Lagerfeuer, nur lauter und tiefer), an den Ort des Feuers gebunden ----------
  let snd = null, sndT = 0;
  function sound(dt, near) {
    sndT -= dt; if (sndT > 0) return; sndT = 0.1;
    const raw = audio?.raw?.(); if (!raw) return;
    const out = audio.feed?.('sonnwend', F.x, F.z, 55); if (!out) return;
    if (!snd && near) { const mix = raw.ctx.createGain(); mix.gain.value = 0; const lp = raw.ctx.createBiquadFilter(); lp.type = 'lowshelf'; lp.frequency.value = 300; lp.gain.value = 6; mix.connect(lp).connect(out); snd = { mix, fire: createFire(raw.ctx, mix) }; }
    if (!snd) return;
    snd.mix.gain.setTargetAtTime(near ? 2.6 : 0, raw.ctx.currentTime, 0.3);
    snd.fire.skip(raw.ctx.currentTime); if (near && raw.ctx.state === 'running') snd.fire.schedule(raw.ctx.currentTime + 0.3);
  }

  // ---------- Lauf je Frame ----------
  let lod = null;
  function update(dt) {
    if (!state.n.feast) return;
    const lit = state.n.lit; if (lit && grow < 1) { grow = Math.min(1, grow + dt / 6); charred(grow); }
    const t = performance.now() / 1000, cx = camera.position.x - F.x, cz = camera.position.z - F.z, camD = Math.hypot(cx, cz);
    if (lit) nextFlare -= dt; if (nextFlare <= 0) { flare = Math.max(flare, 0.75); nextFlare = 16 + Math.random() * 14; }
    flare = Math.max(0, flare - dt / 3.5); const blaze = flare * Math.min(1, (1 - flare) * 6 + 0.35);
    U.uTime.value = t; U.uBlaze.value = blaze; U.uScale.value = (innerHeight * Math.min(2, devicePixelRatio || 1)) / (2 * Math.tan(camera.fov * Math.PI / 360));
    fire.scale.setScalar(Math.max(0.05, grow)); if (lit) light.intensity = (120 + Math.sin(t * 9) * 14 + Math.sin(t * 23) * 8 + blaze * 90) * grow;
    const close = Math.min(1, Math.max(0, (camD - 5) / 14));   // aus der Nähe nicht den ganzen Blick überstrahlen
    for (const h of halo) { h.material.opacity = grow * h.userData.o * (0.25 + 0.75 * close) * (0.92 + Math.sin(t * 7 + h.userData.s) * 0.08 + blaze * 0.5); h.scale.setScalar(h.userData.s * (1 + blaze * 0.25)); }
    shine.material.opacity = grow * (0.4 + Math.sin(t * 8) * 0.03 + blaze * 0.15);
    // in der Nähe: Leute einzeln und bewegt; von weitem das gemeinsame Mesh
    const near = crowdOk ? camD < 32 : camD < 140;
    if (lod !== near) { lod = near; for (const p of people) show(p, near); crowd.visible = !near && crowdOk; }
    if (near) for (const p of people) {
      const P = p.P; if (!P) continue; const k = t + p.ph, cheer = blaze > 0.35;
      p.g.rotation.y = p.yaw + Math.sin(k * 0.4) * 0.08; p.g.rotation.z = Math.sin(k * 0.9) * 0.025;
      if (p.kid) p.g.position.y = heightAt(p.g.position.x, p.g.position.z) + Math.max(0, Math.sin(k * 3)) * (cheer ? 0.12 : 0.02);
      if (P.head) { P.head.rotation.x = -0.12 - blaze * 0.35 - Math.max(0, Math.sin(k * 0.27)) * 0.18; P.head.rotation.y = Math.sin(k * 0.33) * 0.35; }
      if (P.armL && P.armR) {
        const fwd = p.warm && lit ? -0.95 + Math.sin(k * 0.8) * 0.12 : -0.15, up = cheer ? 2.4 + Math.sin(k * 11) * 0.2 : 0.12;
        P.armL.rotation.x += (fwd - P.armL.rotation.x) * Math.min(1, dt * 3); P.armR.rotation.x += ((cheer ? 0 : fwd) - P.armR.rotation.x) * Math.min(1, dt * 3);
        P.armR.rotation.z += (up - P.armR.rotation.z) * Math.min(1, dt * 4); P.armL.rotation.z += ((cheer && !p.warm ? -up : -0.08) - P.armL.rotation.z) * Math.min(1, dt * 4);
      }
    }
    sound(dt, lit && Math.hypot(player.x - F.x, player.z - F.z) < 60 && camD < 90);
  }

  apply();
  return {
    place: { x: F.x, z: F.z, r: site.r, weg: site.weg },
    pick: people.map((p) => p.g),
    setDay, setWay, update,
    hints: () => { const n = state.n; if (!n.feast && (n.phase === 'off' || (n.phase === 'after' && n.left !== -1))) return []; return TALK.dorf[n.feast ? 'today' : n.phase](n); },
    info: () => { const n = state.n; return { ...n, x: F.x, z: F.z, sign: sign.visible, signAt: sign.userData.at || null, pile: pile.visible, pileH: (state.built || 0) / ANNOUNCE, burning: fire.visible, grow, ash: ash.visible, people: people.length,
      near: people.filter((p) => p.g.visible).length, crowd: crowd.visible, light: light.intensity, blocker: pileBlk.r, warm: fireThing.x < 1e4 ? { x: fireThing.x, z: fireThing.z } : null, pileAt: pileThing.x < 1e4 ? { x: pileThing.x, z: pileThing.z } : null, signThing: signThing && signThing.x < 1e4 ? { x: signThing.x, z: signThing.z } : null }; },
    act: (k) => ({ warm: () => fireThing.action(), pile: () => pileThing.action(), sign: () => signThing?.action(), flare: () => { flare = 1; } }[k]?.()),
  };
}
