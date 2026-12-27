// Die Buchhandlung „Eulenfeder“ von innen (eigene Szene wie Backstube und Blockhaus; das Dorf wird so lange nicht gezeichnet):
// Bücherregale bis unter die Decke, ein Kamin, die Eule als Buchhändlerin auf dem Ladentisch, ein Büchertisch und ein Lesesessel mit Leselampe.
// Im Regal stöbern zeigt ein gemeinfreies Wintergedicht (Meldung 'bookshop', wie früher an der Tür), im Sessel liest man es im aufgeschlagenen Buch.
// Raumkoordinaten innen: Ursprung Bodenmitte, Eingang +z (Tür rechts, Schaufenster links), Kamin -z. Alles prozedural, erst beim ersten Betreten gebaut.
import * as THREE from 'three';
import { roomBox } from './raumkamera.js';
import { pickLooked } from './look.js';
import { mergeStatic } from './geom.js';
import { buildOwl } from './characters.js';
import { sonnwendNews } from './sonnwend.js';

// Gemeinfreie Gedichte (Autorinnen und Autoren seit über 70 Jahren verstorben), jeweils Anfang bzw. die ersten Strophen
export const POEMS = [
  { t: 'Weihnachten', a: 'Joseph von Eichendorff', l: ['Markt und Straßen stehn verlassen,', 'Still erleuchtet jedes Haus,', 'Sinnend geh ich durch die Gassen,', 'Alles sieht so festlich aus.', 'An den Fenstern haben Frauen', 'Buntes Spielzeug fromm geschmückt,', 'Tausend Kindlein stehn und schauen,', 'Sind so wunderstill beglückt.'] },
  { t: 'Knecht Ruprecht', a: 'Theodor Storm', l: ['Von drauß’ vom Walde komm ich her;', 'Ich muss euch sagen, es weihnachtet sehr!', 'Allüberall auf den Tannenspitzen', 'Sah ich goldene Lichtlein sitzen;', 'Und droben aus dem Himmelstor', 'Sah mit großen Augen das Christkind hervor; …'] },
  { t: 'Advent', a: 'Rainer Maria Rilke', l: ['Es treibt der Wind im Winterwalde', 'die Flockenherde wie ein Hirt,', 'und manche Tanne ahnt, wie balde', 'sie fromm und lichterheilig wird,', 'und lauscht hinaus. Den weißen Wegen', 'streckt sie die Zweige hin – bereit,', 'und wehrt dem Wind und wächst entgegen', 'der einen Nacht der Herrlichkeit.'] },
  { t: 'Vom Christkind', a: 'Anna Ritter', l: ['Denkt euch, ich habe das Christkind gesehen!', 'Es kam aus dem Walde, das Mützchen voll Schnee,', 'mit rotgefrorenem Näschen.', 'Die kleinen Hände taten ihm weh,', 'denn es trug einen Sack, der war gar schwer,', 'schleppte und polterte hinter ihm her.', 'Was drin war, möchtet ihr wissen?', 'Ihr Naseweise, ihr Schelmenpack –', 'denkt ihr, er wäre offen, der Sack?', 'Zugebunden bis oben hin!', 'Doch war gewiss etwas Schönes drin!', 'Es roch so nach Äpfeln und Nüssen!'] },
  { t: 'Wenn es Winter wird', a: 'Christian Morgenstern', l: ['Der See hat eine Haut bekommen,', 'so dass man fast drauf gehen kann,', 'und kommt ein großer Fisch geschwommen,', 'so stößt er mit der Nase an.', 'Und nimmst du einen Kieselstein', 'und wirfst ihn drauf, so macht es klirr', 'und titscher – titscher – titscher – dirr …', 'Heißa, du lustiger Kieselstein!'] },
  { t: 'Ein Lied hinterm Ofen zu singen', a: 'Matthias Claudius', l: ['Der Winter ist ein rechter Mann,', 'Kernfest und auf die Dauer;', 'Sein Fleisch fühlt sich wie Eisen an,', 'Und scheut nicht süß noch sauer.', 'War je ein Mann gesund, ist er’s;', 'Er krankt und kränkelt nimmer,', 'Weiß nichts von Nachtschweiß noch Vapeurs', 'Und schläft im kalten Zimmer.'] },
];
/** Kurzfassung für die Meldung: die ersten vier Verse mit Autor und Titel */
export const poemQuote = (p) => '📖 „' + p.l.slice(0, 4).join(' / ') + '“ – ' + p.a + ', „' + p.t + '“';

const EYE = 1.62, R = 0.28, FADE = 0.35;
const CHAIR = { x: -1.55, z: -0.95, yaw: -0.93 };   // Lesesessel, Blick schräg zum Kamin
const OWL = { x: 2.2, z: 0.15 };
const DOOR_X = 1.6, WIN_X = -1.25;
// Hindernisse [x0, x1, z0, z1]: Regale hinten links/rechts, Kamin, Regal links, Regal rechts hinten, Ladentisch (samt Raum dahinter), Büchertisch
const BOXES = [[-3, -0.98, -2.5, -2.08], [0.98, 3, -2.5, -2.08], [-0.92, 0.92, -2.5, -1.98], [-3, -2.6, -2.5, 1.1], [2.6, 3, -2.5, -0.95], [1.85, 3, -0.95, 1.05], [-0.25, 1.05, 0.05, 0.75]];
const OWL_LINES = ['🦉 Schuhu! Willkommen in der Eulenfeder. Stöbern ist ausdrücklich erwünscht.', '🦉 Im Sessel am Kamin liest es sich am schönsten. Nimm dir ein Buch mit!', '🦉 Gedichte muss man laut lesen. Oder wenigstens leise mit den Lippen.', '🦉 Psst … das Buch ganz oben links hat mir der Uhu aus der Birke geschenkt.', '🦉 Rilkes Gedichtband „Advent“ erschien schon 1898. Fast so alt wie ich. Schuhu!'];
const TABLE_LINES = ['📕 „Das große Buch vom Plätzchenbacken“ – auf Seite 12 klebt noch Mehl.', '📗 „Sternbilder für Nachtschwärmer“ – beim Orion ist ein Eselsohr.', '📘 „Wie man einen Schneemann baut, der nicht umfällt“ – Band 2.', '📙 „Fahrplan des PolarXpress“ – nur eine Haltestelle: Nordpol.', '📓 „Rentiere und ihre Lieblingsmöhren“ – reich bebildert.'];
const WINDOW_LINES = ['Draußen schneit es dicke Flocken. Gut, dass hier ein Feuer brennt. ❄️', 'Gegenüber leuchtet das Café Zimtstern. ☕', 'Jemand stapft mit einem Schlitten vorbei und winkt. 👋'];
const FIRE_LINES = ['🔥 Ahh, warme Hände – jetzt lässt sich gut umblättern.', '🔥 Es knackt und knistert im Kamin.', '🔥 Ein Funke tanzt hinauf und verglüht.'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function readState() {
  const s = { visited: false, page: 0, lamp: true, read: 0 };
  try { const r = JSON.parse(localStorage.getItem('bookshop') || 'null'); if (r && typeof r === 'object') { s.visited = !!r.visited; s.page = clamp(r.page | 0, 0, POEMS.length - 1); s.lamp = r.lamp !== false; s.read = Math.max(0, r.read | 0); } } catch { /* egal */ }
  return s;
}

export function createBookshop({ camera, player, audio, onThing, setPrompt, canStart, onStart, glowTex, softTex, compile, site, door: outDoor }) {
  const S = readState(); const save = () => { try { localStorage.setItem('bookshop', JSON.stringify(S)); } catch { /* egal */ } };
  const OUT = { x: site.door.x, z: site.door.z, yaw: site.rot + Math.PI };
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const bas = (c, k = 1) => new THREE.MeshBasicMaterial({ color: hot(c, k) });
  const glowSprite = (color, size, opacity) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(size, size, 1); return s; };
  const canvasTex = (w, h, fn, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };

  // ---------- Szene und Licht ----------
  const I = new THREE.Scene(); I.background = new THREE.Color(0x120c08);
  I.add(new THREE.HemisphereLight(0xffe6c8, 0x5a3a26, 0.95));
  const fireLight = new THREE.PointLight(0xff8a38, 6, 8, 1.5); fireLight.position.set(0, 0.55, -1.85); I.add(fireLight);
  const lampLight = new THREE.PointLight(0xffd090, 3.2, 4.5, 1.6); I.add(lampLight);
  const hangLight = new THREE.PointLight(0xffdcae, 4.2, 9, 1.4); hangLight.position.set(0.4, 2.2, 0.4); I.add(hangLight);
  const deskLight = new THREE.PointLight(0xc8ffb0, 1.2, 3, 1.8); deskLight.position.set(2.05, 1.45, 0.75); I.add(deskLight);
  { const d = new THREE.DirectionalLight(0xffe2bd, 0.4); d.position.set(1, 2.4, 2.6); I.add(d); const m = new THREE.DirectionalLight(0x8fa8ff, 0.3); m.position.set(-2, 2, 3); I.add(m); }
  const K = {};
  let built = false, ready = false, building = null;
  function ensureInterior() { return building ||= (async () => {
    build(); built = true;
    try { await Promise.race([compile(I), new Promise((r) => setTimeout(r, 4000))]); } catch { /* dann eben beim ersten Bild */ }
    ready = true;
  })(); }

  // ---------- Einrichtung ----------
  const flames = [], tongues = [], flakes = [], loveFx = [];
  const circles = [];   // runde Hindernisse {x, z, r}: Sessel, Lampe, Beistelltisch, Bäumchen, Leiter
  function build() {
    const rnd = rand(4711), room = new THREE.Group(); I.add(room);
    const add = (geo, mat, x, y, z, parent = room) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
    const box = (w, h, d, mat, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
    const wood = lam(0x5a3620), dark = lam(0x3a2414), brass = lam(0xc89a40, { emissive: 0x2a1a04 });
    // Dielen, Tapete (dunkelgrün mit kleinen goldenen Lilien), Holzvertäfelung unten, Balkendecke
    const floorT = canvasTex(512, 512, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = ['#7a4e2c', '#6e4526', '#835532', '#74492a'][i % 4]; g.fillRect(0, i * 64, w, 64); g.fillStyle = '#00000040'; g.fillRect(0, i * 64, w, 3); const cut = (i * 197) % w; g.fillRect(cut, i * 64, 3, 64); for (let k = 0; k < 6; k++) { g.strokeStyle = '#00000018'; g.beginPath(); g.moveTo(0, i * 64 + 10 + k * 9); g.bezierCurveTo(w * 0.3, i * 64 + 6 + k * 9, w * 0.6, i * 64 + 16 + k * 9, w, i * 64 + 10 + k * 9); g.stroke(); } } }, [3, 2.5]);
    add(new THREE.PlaneGeometry(6, 5), lam(0xffffff, { map: floorT }), 0, 0, 0).rotation.x = -Math.PI / 2;
    const paper = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#2c4a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9a85a88'; for (const [x, y] of [[64, 64], [192, 192]]) { g.beginPath(); g.ellipse(x, y - 10, 6, 14, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - 10, y + 2, 10, 5, 0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + 10, y + 2, 10, 5, -0.5, 0, 7); g.fill(); } g.fillStyle = '#ffffff10'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h); }, [8, 2]);
    const wallM = lam(0xffffff, { map: paper }), panel = lam(0x6a4226);
    for (const [w, x, z, ry] of [[6, 0, -2.5, 0], [6, 0, 2.5, Math.PI], [5, -3, 0, Math.PI / 2], [5, 3, 0, -Math.PI / 2]]) {
      add(new THREE.PlaneGeometry(w, 2.0), wallM, x, 1.9, z).rotation.y = ry;
      const p = add(new THREE.PlaneGeometry(w, 0.92), panel, x, 0.46, z); p.rotation.y = ry; p.position.x += Math.sin(ry) * 0.01; p.position.z += Math.cos(ry) * 0.01;
      const rail = box(w, 0.06, 0.04, dark, x, 0.93, z); rail.rotation.y = ry;
    }
    add(new THREE.PlaneGeometry(6, 5), lam(0x3a281a), 0, 2.9, 0).rotation.x = Math.PI / 2;
    for (const z of [-1.6, -0.2, 1.2]) box(6, 0.16, 0.18, dark, 0, 2.82, z);
    // Bücherregal (Vorderseite +z im eigenen Rahmen): Rückwand, Seiten, Böden und viele bunte Buchrücken
    const BOOK = [0x8e2f2f, 0x2f5f8e, 0x2f6e4c, 0x7a4a8e, 0xa8782f, 0x5a2a1e, 0x1f3f5e, 0x6e6a2f, 0xb04a3a, 0x3a5a4a];
    function bookcase(w, h, d, x, z, ry, rows = 6) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; room.add(g);
      box(w, h, 0.03, dark, 0, h / 2, -d / 2 + 0.015, g); for (const s of [-1, 1]) box(0.05, h, d, wood, s * (w / 2 - 0.025), h / 2, 0, g);
      box(w + 0.08, 0.08, d + 0.06, wood, 0, h + 0.04, 0.01, g); box(w, 0.1, d, dark, 0, 0.05, 0, g);
      const step = (h - 0.14) / rows;
      for (let r = 0; r < rows; r++) {
        const y = 0.1 + r * step; box(w - 0.06, 0.03, d, wood, 0, y, 0, g);
        let bx = -w / 2 + 0.05;
        while (bx < w / 2 - 0.08) {
          if (rnd() < 0.06) { bx += 0.06 + rnd() * 0.1; continue; }   // Lücke
          const bw = 0.025 + rnd() * 0.045, bh = Math.min(step - 0.05, 0.17 + rnd() * 0.13), bd = d * (0.72 + rnd() * 0.18), col = BOOK[(rnd() * BOOK.length) | 0];
          if (bx + bw > w / 2 - 0.05) break;
          const lean = rnd() < 0.05 && bx > -w / 2 + 0.2;
          const b = box(bw, bh, bd, lam(col), bx + bw / 2, y + 0.015 + bh / 2, -d / 2 + 0.03 + bd / 2, g); if (lean) { b.rotation.z = -0.25; b.position.x += 0.03; bx += 0.04; }
          if (rnd() < 0.35) for (const k of [0.25, 0.75]) box(bw + 0.002, 0.012, 0.004, brass, bx + bw / 2, y + 0.015 + bh * k, -d / 2 + 0.03 + bd + 0.002, g);
          bx += bw + 0.003;
        }
        if (rnd() < 0.3) { const sx = (rnd() - 0.5) * (w - 0.5); for (let k = 0; k < 3; k++) box(0.22 - k * 0.02, 0.035, 0.16, lam(BOOK[(rnd() * 10) | 0]), sx, y + 0.032 + k * 0.035, 0, g).rotation.y = (rnd() - 0.5) * 0.3; }
      }
      return g;
    }
    bookcase(1.96, 2.55, 0.4, -1.99, -2.28, 0); bookcase(1.96, 2.55, 0.4, 1.99, -2.28, 0);
    bookcase(3.15, 2.55, 0.38, -2.79, -0.475, Math.PI / 2, 6); bookcase(1.1, 2.55, 0.38, 2.79, -1.53, -Math.PI / 2, 6);
    bookcase(1.15, 1.6, 0.3, 2.83, 0.05, -Math.PI / 2, 4);   // hinter dem Ladentisch
    // Leiter am linken Regal: Fuß im Raum, oben an die Regalkante gelehnt
    { const g = new THREE.Group(); g.position.set(-2.1, 0, -0.35); g.rotation.z = 0.16; room.add(g);
      for (const z of [-0.22, 0.22]) box(0.05, 2.55, 0.05, wood, 0, 1.27, z, g); for (let i = 0; i < 7; i++) box(0.04, 0.035, 0.44, wood, 0, 0.25 + i * 0.33, 0, g);
      circles.push({ x: -2.2, z: -0.35, r: 0.32 }); }
    // Kamin aus Backstein mit Sims, darüber ein Winterbild; vorn ein Teppich
    const brick = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#5a4a44'; g.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) { g.fillStyle = ['#8a4a36', '#7a3f2e', '#94523c', '#6e3a2c'][(r * 3 + c + 8) % 4]; g.fillRect(c * 64 + (r % 2) * 32 + 3, r * 32 + 3, 58, 26); } }, [2, 2]);
    const brickM = lam(0xffffff, { map: brick });
    for (const s of [-1, 1]) box(0.37, 1.25, 0.5, brickM, s * 0.735, 0.625, -2.25);
    box(1.1, 0.45, 0.5, brickM, 0, 1.025, -2.25); box(1.3, 1.7, 0.32, brickM, 0, 2.05, -2.34);
    box(1.1, 0.8, 0.04, bas(0x120806), 0, 0.4, -2.46); box(1.1, 0.1, 0.46, lam(0x2a2220), 0, 0.05, -2.25); box(2.0, 0.05, 0.42, lam(0x4a4440), 0, 0.025, -1.8);
    box(2.0, 0.08, 0.6, wood, 0, 1.29, -2.2);
    for (const [x, ry] of [[-0.18, 0.3], [0.16, -0.25], [0, 0.05]]) { const l = add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), lam(0x5a3a22), x, x === 0 ? 0.24 : 0.16, -2.25); l.rotation.z = Math.PI / 2; l.rotation.y = ry; }
    K.ember = new THREE.MeshBasicMaterial({ color: hot(0xff6a20, 1.5) }); { const e = add(new THREE.BoxGeometry(0.7, 0.04, 0.25), K.ember, 0, 0.11, -2.25); e.userData.dyn = true; }
    { const pic = canvasTex(256, 160, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0e1a3a'); gr.addColorStop(1, '#3a4a7a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) g.fillRect((i * 67) % w, (i * 31) % 80, 2, 2); g.fillStyle = '#e8eef8'; g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * 0.3, 90, w * 0.6, 120); g.quadraticCurveTo(w * 0.8, 105, w, 115); g.lineTo(w, h); g.fill(); g.fillStyle = '#1e3a2a'; for (const [x, s] of [[40, 1], [70, 0.7], [200, 1.1]]) { g.beginPath(); g.moveTo(x, 118 - 50 * s); g.lineTo(x - 18 * s, 122); g.lineTo(x + 18 * s, 122); g.fill(); } g.fillStyle = '#6a3a22'; g.fillRect(120, 100, 40, 26); g.fillStyle = '#ffd27a'; g.fillRect(128, 108, 9, 9); g.fillRect(144, 108, 9, 9); g.fillStyle = '#fff2c0'; g.beginPath(); g.arc(210, 30, 12, 0, 7); g.fill(); });
      box(0.98, 0.66, 0.04, brass, 0, 2.05, -2.17); add(new THREE.PlaneGeometry(0.88, 0.56), lam(0xffffff, { map: pic, emissive: 0x222222 }), 0, 2.05, -2.145); }
    for (const x of [-0.75, 0.75]) { box(0.07, 0.16, 0.07, lam(0xf4ecd8), x, 1.41, -2.15); const fl = glowSprite(0xffb050, 0.22, 0.7); fl.position.set(x, 1.53, -2.15); I.add(fl); K.candles = (K.candles || []).concat(fl); }
    for (let i = 0; i < 18; i++) { const x = -0.95 + i * 0.112, y = 1.3 - Math.sin(i / 17 * Math.PI) * 0.12; add(new THREE.IcosahedronGeometry(0.06, 0), lam(0x1f5c3c), x, y, -1.93); if (i % 3 === 1) add(new THREE.SphereGeometry(0.022, 6, 5), bas([0xff5a4a, 0xffd24a, 0xfff4e0][i % 3], 1.6), x, y - 0.03, -1.88); }
    { const rug = canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#7a1f22'; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 2, h / 2 - 2, 0, 0, 7); g.fill(); g.strokeStyle = '#d9b56a'; g.lineWidth = 5; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 16, h / 2 - 14, 0, 0, 7); g.stroke(); g.strokeStyle = '#2f5f4a'; g.lineWidth = 8; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 36, h / 2 - 30, 0, 0, 7); g.stroke(); g.fillStyle = '#d9b56a'; g.beginPath(); g.ellipse(w / 2, h / 2, 22, 14, 0, 0, 7); g.fill(); });
      const m = new THREE.MeshLambertMaterial({ map: rug, transparent: true, alphaTest: 0.5 }); rug.colorSpace = THREE.SRGBColorSpace;
      const r = add(new THREE.PlaneGeometry(2.4, 1.5), m, -0.4, 0.006, -1.1); r.rotation.x = -Math.PI / 2; r.rotation.z = 0.3; r.userData.dyn = true; }
    // Lesesessel (rotbrauner Samt), Beistelltisch mit Tasse, Stehlampe
    { const g = new THREE.Group(); g.position.set(CHAIR.x, 0, CHAIR.z); g.rotation.y = CHAIR.yaw; room.add(g);
      const velvet = lam(0x8a2a2a), cush = lam(0x9e3632);
      for (const sx of [-0.3, 0.3]) for (const sz of [-0.28, 0.28]) box(0.06, 0.14, 0.06, dark, sx, 0.07, sz, g);
      box(0.78, 0.26, 0.72, velvet, 0, 0.27, 0, g); box(0.56, 0.12, 0.58, cush, 0, 0.45, -0.04, g);
      const back = box(0.78, 0.78, 0.18, velvet, 0, 0.78, 0.31, g); back.rotation.x = 0.17;   // Lehne nach hinten geneigt (Blickrichtung ist -z)
      for (const s of [-1, 1]) { box(0.14, 0.34, 0.68, velvet, s * 0.33, 0.55, 0.02, g); add(new THREE.CylinderGeometry(0.08, 0.08, 0.68, 12), velvet, s * 0.33, 0.72, 0.02, g).rotation.x = Math.PI / 2; }
      for (const s of [-1, 1]) box(0.1, 0.52, 0.36, velvet, s * 0.36, 0.98, 0.2, g).rotation.x = 0.17;
      const top = add(new THREE.CylinderGeometry(0.39, 0.39, 0.18, 16), velvet, 0, 1.15, 0.373, g); top.rotation.x = Math.PI / 2 + 0.17; top.scale.set(1, 1, 0.42);
      const pillow = add(new THREE.SphereGeometry(0.16, 12, 8), lam(0xd9b56a), 0.12, 0.62, 0.16, g); pillow.scale.set(1.1, 1, 0.45); pillow.rotation.z = 0.3;
      g.updateMatrixWorld(true);
      const at = (lx, lz) => g.localToWorld(new THREE.Vector3(lx, 0, lz));
      circles.push({ x: CHAIR.x, z: CHAIR.z, r: 0.5 });
      // Beistelltisch links vom Sessel
      const t = at(-0.68, -0.05); add(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 16), wood, t.x, 0.56, t.z); add(new THREE.CylinderGeometry(0.04, 0.06, 0.54, 8), wood, t.x, 0.28, t.z); add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 14), wood, t.x, 0.015, t.z);
      add(new THREE.CylinderGeometry(0.045, 0.038, 0.08, 12), lam(0xf4ecd8), t.x + 0.06, 0.62, t.z + 0.05); add(new THREE.CylinderGeometry(0.075, 0.07, 0.01, 14), lam(0xf4ecd8), t.x + 0.06, 0.585, t.z + 0.05);
      for (let k = 0; k < 3; k++) box(0.2 - k * 0.02, 0.04, 0.15, lam(BOOK[k * 3]), t.x - 0.07, 0.6 + k * 0.04, t.z - 0.04).rotation.y = k * 0.3;
      K.teaAt = new THREE.Vector3(t.x + 0.06, 0.67, t.z + 0.05); circles.push({ x: t.x, z: t.z, r: 0.3 });
      // Stehlampe schräg hinter dem Sessel
      const l = at(-0.52, 0.42); add(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16), brass, l.x, 0.02, l.z); add(new THREE.CylinderGeometry(0.018, 0.018, 1.55, 8), brass, l.x, 0.8, l.z);
      const shadeM = new THREE.MeshBasicMaterial({ color: 0xffc070, side: THREE.DoubleSide }); K.shade = shadeM;
      const shade = add(new THREE.CylinderGeometry(0.14, 0.26, 0.28, 18, 1, true), shadeM, l.x, 1.6, l.z); shade.userData.dyn = true;
      lampLight.position.set(l.x + 0.1, 1.45, l.z - 0.05); K.lampAt = new THREE.Vector3(l.x, 1.6, l.z);
      K.lampGlow = glowSprite(0xffc070, 1.3, 0.35); K.lampGlow.position.set(l.x, 1.55, l.z); I.add(K.lampGlow);
      circles.push({ x: l.x, z: l.z, r: 0.25 }); }
    // Büchertisch in der Mitte mit Stapeln und Kreidetafel
    { const x0 = 0.4, z0 = 0.4; box(1.3, 0.06, 0.7, wood, x0, 0.74, z0); for (const sx of [-0.58, 0.58]) for (const sz of [-0.28, 0.28]) box(0.06, 0.72, 0.06, dark, x0 + sx, 0.36, z0 + sz);
      for (const [dx, dz, n] of [[-0.42, -0.12, 5], [-0.1, 0.1, 3], [0.2, -0.15, 4], [0.45, 0.12, 6], [0.05, -0.18, 2]]) for (let k = 0; k < n; k++) box(0.24 - (k % 2) * 0.02, 0.045, 0.17, lam(BOOK[(k * 3 + n) % BOOK.length]), x0 + dx, 0.79 + k * 0.045, z0 + dz).rotation.y = (rnd() - 0.5) * 0.4;
      const open = add(new THREE.PlaneGeometry(0.34, 0.22), lam(0xf4ecd8), x0 - 0.12, 0.775, z0 + 0.2); open.rotation.x = -Math.PI / 2;
      const chalk = canvasTex(256, 192, (g, w, h) => { g.fillStyle = '#1e2a24'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a5a32'; g.lineWidth = 14; g.strokeRect(0, 0, w, h); g.fillStyle = '#f4f0e4'; g.textAlign = 'center'; g.font = 'bold 30px Georgia, serif'; g.fillText('Gedichte', w / 2, 62); g.font = 'italic 24px Georgia, serif'; g.fillText('zum Vorlesen', w / 2, 100); g.font = '34px serif'; g.fillText('❄ ✶ ❄', w / 2, 152); });
      const board = add(new THREE.PlaneGeometry(0.3, 0.225), lam(0xffffff, { map: chalk }), x0 + 0.38, 0.92, z0 + 0.3); board.rotation.x = -0.25; }
    // Ladentisch mit Kasse, Glocke und grüner Bankierslampe; die Eule sitzt auf einem Bücherstapel
    { box(0.62, 1.0, 1.9, wood, 2.16, 0.5, 0.05); box(0.72, 0.05, 2.0, dark, 2.14, 1.02, 0.05); for (let k = 0; k < 4; k++) box(0.04, 0.7, 0.4, dark, 1.84, 0.5, -0.68 + k * 0.48);
      box(0.3, 0.22, 0.26, brass, 2.3, 1.16, -0.6); box(0.26, 0.06, 0.1, dark, 2.24, 1.3, -0.6); add(new THREE.SphereGeometry(0.06, 12, 8, 0, 6.3, 0, 1.6), brass, 2.0, 1.045, -0.25);
      add(new THREE.CylinderGeometry(0.08, 0.1, 0.03, 12), brass, 2.15, 1.06, 0.75); add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), brass, 2.15, 1.2, 0.75);
      const shade = add(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 12, 1, false, 0, Math.PI), lam(0x1f6a40, { emissive: 0x06200e, side: THREE.DoubleSide }), 2.12, 1.36, 0.75); shade.rotation.set(0, 0, Math.PI / 2);
      for (let k = 0; k < 3; k++) box(0.28 - k * 0.03, 0.06, 0.22, lam(BOOK[k + 4]), OWL.x, 1.075 + k * 0.06, OWL.z).rotation.y = k * 0.25;
      const glowD = glowSprite(0xffe0a0, 0.6, 0.12); glowD.position.set(2.1, 1.25, 0.75); I.add(glowD); }
    // Schaufenster mit Blick in die Schneenacht, Tür mit Glasfenster
    const night = canvasTex(256, 192, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a1430'); gr.addColorStop(1, '#2a3a66'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#e4ecf8'; g.fillRect(0, 150, w, 42); for (const [x, ww, c] of [[20, 60, '#7a4a2a'], [150, 70, '#b9603f']]) { g.fillStyle = c; g.fillRect(x, 105, ww, 48); g.fillStyle = '#eef3ff'; g.beginPath(); g.moveTo(x - 8, 107); g.lineTo(x + ww / 2, 80); g.lineTo(x + ww + 8, 107); g.fill(); g.fillStyle = '#ffd27a'; g.fillRect(x + 10, 118, 12, 12); g.fillRect(x + ww - 22, 118, 12, 12); } g.fillStyle = '#ffffffaa'; for (let i = 0; i < 50; i++) g.fillRect((i * 53) % w, (i * 37) % 150, 2, 2); });
    const nightM = new THREE.MeshBasicMaterial({ map: night });
    add(new THREE.PlaneGeometry(1.5, 1.25), nightM, WIN_X, 1.5, 2.485).rotation.y = Math.PI;
    for (const [w, h, x, y] of [[1.66, 0.08, WIN_X, 2.16], [1.66, 0.08, WIN_X, 0.84], [0.08, 1.4, WIN_X - 0.79, 1.5], [0.08, 1.4, WIN_X + 0.79, 1.5], [0.04, 1.3, WIN_X, 1.5], [1.5, 0.04, WIN_X, 1.62]]) box(w, h, 0.06, lam(0xefe6d2), x, y, 2.47);
    box(1.8, 0.06, 0.32, wood, WIN_X, 0.83, 2.36);
    for (let k = 0; k < 6; k++) { const b = box(0.05, 0.24, 0.17, lam(BOOK[k + 1]), WIN_X - 0.6 + k * 0.08, 0.98, 2.33); b.rotation.z = k === 5 ? 0.3 : 0; }
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 10), lam(0xf4ecd8), WIN_X + 0.45, 0.93, 2.36); { const fl = glowSprite(0xffb050, 0.18, 0.75); fl.position.set(WIN_X + 0.45, 1.04, 2.36); I.add(fl); K.candles.push(fl); }
    K.exitDoor = new THREE.Group(); K.exitDoor.position.set(DOOR_X - 0.48, 0, 2.47); K.exitDoor.userData.dyn = true; room.add(K.exitDoor);
    box(0.96, 2.1, 0.06, lam(0x4a2a1a), 0.48, 1.05, 0, K.exitDoor); const glass = add(new THREE.PlaneGeometry(0.5, 0.6), nightM, 0.48, 1.55, -0.035, K.exitDoor); glass.rotation.y = Math.PI;
    for (const y of [0.35, 0.75]) box(0.7, 0.3, 0.02, lam(0x5a3622), 0.48, y, -0.04, K.exitDoor);
    add(new THREE.SphereGeometry(0.035, 8, 6), brass, 0.85, 1.0, -0.06, K.exitDoor);
    for (const [w, h, x, y] of [[1.16, 0.1, DOOR_X, 2.15], [0.1, 2.15, DOOR_X - 0.55, 1.07], [0.1, 2.15, DOOR_X + 0.55, 1.07]]) box(w, h, 0.08, dark, x, y, 2.46);
    { const bell = add(new THREE.ConeGeometry(0.05, 0.08, 10, 1, true), brass, DOOR_X + 0.4, 2.0, 2.4); bell.userData.dyn = true; K.bell = bell; }
    box(0.9, 0.02, 0.5, lam(0x7a1f22), DOOR_X, 0.01, 2.05);
    // Kleiner Christbaum in der Ecke beim Fenster
    { const tx = -2.45, tz = 1.95; add(new THREE.CylinderGeometry(0.2, 0.16, 0.26, 12), lam(0x8a2a2a), tx, 0.13, tz); add(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 6), wood, tx, 0.38, tz);
      [[0.5, 0.6, 0.75], [0.4, 0.55, 1.1], [0.29, 0.5, 1.42], [0.17, 0.4, 1.7]].forEach(([r, h, y]) => add(new THREE.ConeGeometry(r, h, 12), lam(0x1f5c3c), tx, y, tz));
      for (let i = 0; i < 22; i++) { const y = 0.6 + (i / 22) * 1.15, r = 0.48 * (1 - (y - 0.5) / 1.45) + 0.02, a = i * 2.4; add(new THREE.SphereGeometry(0.025, 6, 5), bas([0xffd98a, 0xff5a4a, 0xfff4e0][i % 3], 1.7), tx + Math.cos(a) * r, y, tz + Math.sin(a) * r); }
      const star = add(new THREE.OctahedronGeometry(0.07, 0), bas(0xffd84a, 1.8), tx, 1.95, tz); star.scale.set(1, 1.3, 0.4);
      const gl = glowSprite(0xffd090, 1.2, 0.2); gl.position.set(tx, 1.3, tz); I.add(gl); circles.push({ x: tx, z: tz, r: 0.55 }); }
    // Hängelampe über dem Büchertisch
    { add(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 4), dark, 0.4, 2.65, 0.4); add(new THREE.CylinderGeometry(0.07, 0.3, 0.2, 18, 1, true), lam(0x2a4a3a, { side: THREE.DoubleSide }), 0.4, 2.32, 0.4); add(new THREE.SphereGeometry(0.06, 10, 8), bas(0xffe2b0, 1.8), 0.4, 2.24, 0.4);
      const gl = glowSprite(0xffd8a0, 1.4, 0.25); gl.position.set(0.4, 2.15, 0.4); I.add(gl); }
    mergeStatic(room);
    // Flammen: gemalte Zungen und aufsteigende Funken vor den Scheiten
    const tongueTex = canvasTex(64, 128, (g) => { const shape = (w, h, c0, c1) => { const gr = g.createLinearGradient(0, 124, 0, 124 - h); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.moveTo(32 + w * 0.15, 124 - h); g.bezierCurveTo(32 + w * 0.1, 124 - h * 0.65, 32 + w, 124 - h * 0.42, 32 + w * 0.85, 124 - h * 0.18); g.bezierCurveTo(32 + w * 0.7, 128, 32 - w * 0.7, 128, 32 - w * 0.85, 124 - h * 0.18); g.bezierCurveTo(32 - w, 124 - h * 0.45, 32 - w * 0.15, 124 - h * 0.55, 32 + w * 0.15, 124 - h); g.fill(); }; g.filter = 'blur(2px)'; shape(28, 118, 'rgba(255,120,20,1)', 'rgba(215,40,10,0)'); shape(19, 84, 'rgba(255,190,40,1)', 'rgba(255,110,15,0.25)'); shape(10, 48, 'rgba(255,250,200,1)', 'rgba(255,205,60,0.5)'); });
    for (const [x, w, h, i] of [[-0.24, 0.2, 0.32, 0], [-0.1, 0.26, 0.44, 1], [0.04, 0.28, 0.5, 2], [0.2, 0.22, 0.38, 3]]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tongueTex, color: hot(0xffffff, 1.15), transparent: true, depthWrite: false })); s.center.set(0.5, 0.06); s.position.set(x, 0.12, -2.18); s.userData = { w, h, ph: i * 2.3 }; I.add(s); tongues.push(s); }
    const dot = softTex();
    for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffa040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(0.03, 0.03, 1); s.userData = { x: (Math.random() - 0.5) * 0.5, ph: Math.random(), sp: 0.4 + Math.random() * 0.4 }; I.add(s); flames.push(s); }
    K.fireGlow = glowSprite(0xff7a28, 1.8, 0.22); K.fireGlow.position.set(0, 0.4, -1.95); I.add(K.fireGlow);
    // Schnee vor dem Schaufenster und der Türscheibe
    for (let i = 0; i < 30; i++) { const door = i >= 22, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })); const sc = 0.016 + Math.random() * 0.02; s.scale.set(sc, sc, 1);
      s.userData = { cx: door ? DOOR_X : WIN_X, cy: door ? 1.55 : 1.5, w: door ? 0.46 : 1.42, h: door ? 0.56 : 1.18, u: Math.random(), v: Math.random(), sp: 0.06 + Math.random() * 0.08, ph: Math.random() * 6 }; I.add(s); flakes.push(s); }
    // Die Eule: Buchhändlerin mit kleiner Lesebrille
    { const o = buildOwl(); o.scale.setScalar(0.52); o.position.set(OWL.x, 1.25, OWL.z); o.rotation.y = -Math.PI / 2; I.add(o); o.updateMatrixWorld(true); K.owl = o;
      const head = o.userData.parts?.head, eyes = o.userData.parts?.eyes || [];
      if (head && eyes.length === 2) {
        const gold = new THREE.MeshBasicMaterial({ color: 0xd9b56a }), p = eyes.map((e) => head.worldToLocal(e.getWorldPosition(new THREE.Vector3())));
        const r = Math.max(0.06, Math.abs(p[0].x - p[1].x) * 0.62);
        for (const q of p) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, r * 0.07, 6, 20), gold); ring.position.set(q.x, q.y, q.z + r * 0.95); head.add(ring); }
        const br = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.1, r * 0.1, Math.max(0.01, Math.abs(p[0].x - p[1].x) - 2 * r), 5), gold); br.rotation.z = Math.PI / 2; br.position.set((p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2 + r * 0.3, (p[0].z + p[1].z) / 2 + r * 0.95); head.add(br);
      }
      K.owlHead = head; }
    // Das aufgeschlagene Buch zum Lesen (nur im Sessel sichtbar)
    makeBook();
    paintLamp();
  }

  // ---------- Buch: Doppelseite als Leinwand, umblättern mit einer Seite, die über den Rücken schwingt ----------
  const BW = 0.46, BH = 0.31;
  const book = new THREE.Group(); book.visible = false;
  let pageCanvas = null, pageTex = null, flip = null;
  function makeBook() {
    pageCanvas = document.createElement('canvas'); pageCanvas.width = 1024; pageCanvas.height = 700;
    pageTex = new THREE.CanvasTexture(pageCanvas); pageTex.colorSpace = THREE.SRGBColorSpace; pageTex.anisotropy = 8;
    const pm = new THREE.MeshBasicMaterial({ map: pageTex, color: 0xf2ece0 });
    for (const s of [-1, 1]) {   // zwei leicht gewölbte Seiten
      const geo = new THREE.PlaneGeometry(BW / 2, BH, 6, 1), uv = geo.attributes.uv, pos = geo.attributes.position;
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setX(i, s < 0 ? u * 0.5 : 0.5 + u * 0.5); pos.setZ(i, Math.sin((s < 0 ? 1 - u : u) * Math.PI) * 0.01 + 0.004); }   // zum Rücken hin leicht gewölbt
      const m = new THREE.Mesh(geo, pm); m.position.x = s * BW / 4; book.add(m);
    }
    const cover = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.02, BH + 0.02, 0.012), new THREE.MeshBasicMaterial({ color: 0x5a1e1e })); cover.position.z = -0.006; book.add(cover);
    const turn = new THREE.Group(); turn.visible = false; book.add(turn);
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(BW / 2, BH), new THREE.MeshBasicMaterial({ color: 0xf4ecdc, side: THREE.DoubleSide })); leaf.position.x = BW / 4; leaf.position.z = 0.008; turn.add(leaf);
    K.turn = turn; I.add(book); paintPage(S.page);
  }
  function paintPage(n) {
    const g = pageCanvas.getContext('2d'), W = pageCanvas.width, H = pageCanvas.height, p = POEMS[n];
    g.fillStyle = '#f6efdc'; g.fillRect(0, 0, W, H);
    const sh = g.createLinearGradient(W / 2 - 60, 0, W / 2 + 60, 0); sh.addColorStop(0, 'rgba(120,90,50,0)'); sh.addColorStop(0.5, 'rgba(120,90,50,0.35)'); sh.addColorStop(1, 'rgba(120,90,50,0)'); g.fillStyle = sh; g.fillRect(W / 2 - 60, 0, 120, H);
    g.fillStyle = '#2a1c10'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const half = Math.ceil(p.l.length / 2), left = p.l.slice(0, half), right = p.l.slice(half), maxW = W / 2 - 70;
    let fs = 32; const fit = () => { g.font = fs + 'px Georgia, "Times New Roman", serif'; return Math.max(...p.l.map((s) => g.measureText(s).width)); }; while (fs > 20 && fit() > maxW) fs--;
    let ts = 40; do { g.font = 'italic bold ' + ts + 'px Georgia, serif'; ts -= 2; } while (g.measureText(p.t).width > maxW && ts > 22);
    g.fillText(p.t, W / 4, 86); g.font = '24px Georgia, serif'; g.fillStyle = '#6a4a2a'; g.fillText(p.a, W / 4, 124);
    g.fillStyle = '#a8782f'; g.font = '22px serif'; g.fillText('❦', W / 4, 160);
    g.fillStyle = '#2a1c10'; g.font = fs + 'px Georgia, "Times New Roman", serif'; g.textAlign = 'left';
    const lh = fs * 1.45, x0 = 36, x1 = W / 2 + 34;
    left.forEach((s, i) => g.fillText(s, x0, 212 + i * lh)); right.forEach((s, i) => g.fillText(s, x1, 90 + i * lh));
    g.font = '20px Georgia, serif'; g.fillStyle = '#8a6a4a'; g.textAlign = 'center'; g.fillText(String(n * 2 + 7), W / 4, H - 30); g.fillText(String(n * 2 + 8), W * 3 / 4, H - 30);
    if (n === POEMS.length - 1) { g.font = 'italic 20px Georgia, serif'; g.fillText('– Ende des Bändchens –', W * 3 / 4, H - 70); }
    pageTex.needsUpdate = true;
  }
  function placeBook() {   // vor die Augen (etwas über der Bildmitte: unten bleibt Platz für Meldung und Knopf), so weit weg, dass die Doppelseite auch im Hochformat ganz ins Bild passt
    const hf = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), d = Math.max(0.42, (BW + 0.04) / 2 / (Math.tan(hf) * 0.92));
    const pitch = -0.54, dir = new THREE.Vector3(-Math.sin(SEAT.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(SEAT.yaw) * Math.cos(pitch));
    const eye = new THREE.Vector3(SEAT.x, SEAT.y, SEAT.z); book.position.copy(eye).addScaledVector(dir, d); book.lookAt(eye);
  }

  // ---------- Tun ----------
  const SEAT = { x: CHAIR.x + Math.sin(CHAIR.yaw) * 0.06, y: 1.12, z: CHAIR.z + Math.cos(CHAIR.yaw) * 0.06, yaw: CHAIR.yaw };
  const STAND = { x: CHAIR.x - Math.sin(CHAIR.yaw) * 0.85, z: CHAIR.z - Math.cos(CHAIR.yaw) * 0.85 };
  let seated = false, owlT = 0, owlI = 0, tableI = 0, windowI = 0, fireI = 0, boost = 0, shelves = 0, ring = 0;
  const tell = (t) => onThing?.('books-hint', t);
  function browse() {   // im Regal stöbern: ein Gedicht (Sammelheft-Sticker „Wintergedicht“)
    const p = POEMS[shelves++ % POEMS.length]; audio?.rustle?.(); onThing?.('bookshop', poemQuote(p));
  }
  function askOwl() { owlT = 2.4; audio?.hoot?.(0.5); hearts3(K.owl ? K.owl.position.clone().setY(1.95) : new THREE.Vector3(OWL.x, 1.9, OWL.z)); onThing?.('books-owl', sonnwendNews('eule') || OWL_LINES[owlI++ % OWL_LINES.length]); }
  function lamp() { S.lamp = !S.lamp; save(); paintLamp(); audio?.pop?.(); tell(S.lamp ? '💡 Die Leselampe taucht den Sessel in warmes Licht.' : '💡 Lampe aus – nur noch der Kamin flackert.'); }
  function paintLamp() { lampLight.intensity = S.lamp ? 3.2 : 0; if (K.shade) K.shade.color.copy(S.lamp ? hot(0xffc070, 1.5) : new THREE.Color(0x6a4a30)); if (K.lampGlow) K.lampGlow.visible = S.lamp; }
  function warm() { boost = 6; audio?.log?.(); tell(FIRE_LINES[fireI++ % FIRE_LINES.length]); }
  function sit() {
    if (seated) return; seated = true; book.visible = true; placeBook(); paintPage(S.page);
    cam = { t: 0, dur: 0.8, p0: camera.position.clone(), q0: camera.quaternion.clone(), to: { pos: new THREE.Vector3(SEAT.x, SEAT.y, SEAT.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62, SEAT.yaw, 0, 'YXZ')) } };
    player.yaw = SEAT.yaw; player.pitch = -0.62; document.exitPointerLock?.(); audio?.rustle?.(); read(false);
  }
  function read(next = true) {   // umblättern (im Sessel)
    if (!seated || flip) return;
    if (next) { flip = { t: 0, to: (S.page + 1) % POEMS.length }; audio?.rustle?.(); return; }
    S.read++; save(); const p = POEMS[S.page]; onThing?.('books-read', { title: p.t, author: p.a, text: '📖 ' + p.a + ': „' + p.t + '“ – ' + p.l.join(' / '), first: S.read === 1 });
  }
  function standUp() { if (!seated) return false; seated = false; cam = null; flip = null; book.visible = false; if (K.turn) K.turn.visible = false; P.x = STAND.x; P.z = STAND.z; P.vx = P.vz = 0; player.yaw = CHAIR.yaw + Math.PI; player.pitch = -0.15; return true; }
  function hearts3(at) {
    K.loveTex ||= canvasTex(64, 64, (g) => { g.font = '44px "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✨', 32, 36); });
    for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.loveTex, transparent: true, depthWrite: false })); s.scale.set(0.12, 0.12, 1); s.position.set(at.x + (Math.random() - 0.5) * 0.3, at.y + i * 0.05, at.z + (Math.random() - 0.5) * 0.3); s.userData.life = 1.3 + i * 0.12; I.add(s); loveFx.push(s); }
  }

  const acts = {
    exit: { label: '🚪 Nach draußen gehen', action: () => exit() },
    shelf: { label: '📚 Im Regal stöbern', action: () => browse() },
    owl: { label: '🦉 Die Eule fragen', action: () => askOwl() },
    table: { label: '📖 Auf dem Büchertisch blättern', action: () => { audio?.rustle?.(); tell(TABLE_LINES[tableI++ % TABLE_LINES.length]); } },
    chair: { label: '🛋️ Im Lesesessel lesen', action: () => sit() },
    lamp: { label: '💡 Leselampe an/aus', action: () => lamp() },
    fire: { label: '🔥 Am Kamin aufwärmen', action: () => warm() },
    window: { label: '🪟 Aus dem Schaufenster schauen', action: () => tell(WINDOW_LINES[windowI++ % WINDOW_LINES.length]) },
    page: { label: '📖 Umblättern', action: () => read() },
  };
  const me = () => ({ x: P.x, z: P.z, yaw: player.yaw, pitch: player.pitch });
  function nearSpot() {   // zu Fuß: in Reichweite und angeschaut
    const { x, z } = P, d = (px, pz) => Math.hypot(x - px, z - pz), la = K.lampAt || { x: -2, z: -0.6 };
    return pickLooked(me(), [
      [z > 1.35 && Math.abs(x - DOOR_X) < 0.85 && acts.exit, DOOR_X, 2.6, 0.6],
      [x < -1.7 && z > -2.1 && z < 1.0 && acts.shelf, -2.8, clamp(z, -1.9, 0.9), 0.9],
      [z < -1.2 && Math.abs(x) > 0.85 && acts.shelf, clamp(x, -2.7, 2.7), -2.35, 0.9],
      [x > 1.8 && z < -0.75 && acts.shelf, 2.8, clamp(z, -2.0, -1.1), 0.6],
      [d(clamp(x, -0.7, 0.7), -1.65) < 0.85 && acts.fire, 0, -2.2, 0.7],
      [d(clamp(x, 1.2, 1.85), clamp(z, -0.5, 0.8)) < 0.75 && acts.owl, OWL.x, OWL.z, 0.45],
      [d(clamp(x, -0.25, 1.05), clamp(z, 0.05, 0.75)) < 0.7 && acts.table, 0.4, 0.4, 0.75],
      [d(CHAIR.x, CHAIR.z) < 1.2 && acts.chair, CHAIR.x, CHAIR.z, 0.55],
      [d(la.x, la.z) < 1.4 && acts.lamp, la.x, la.z, 0.3],
      [d(WIN_X, 2.0) < 1.1 && acts.window, WIN_X, 2.6, 0.8],
    ], prompt);
  }

  // ---------- Betreten / Verlassen ----------
  const P = { x: DOOR_X, z: 1.85, vx: 0, vz: 0, bob: 0, stride: 0 };
  let inside = false, fade = null, cam = null, prompt = null;
  const fadeEl = document.getElementById('bk-fade'), fadeTxt = fadeEl?.querySelector('span'), FADE_TEXT = fadeTxt?.textContent || '';
  function setP(a) { if (a === prompt) return; prompt = a; setPrompt(a); }
  function enter() {
    if (api.on || !canStart()) return;
    onStart(); api.on = true; setPrompt(null); prompt = null; audio?.door?.(); ring = 1.2; audio?.silverBell?.(0.25);
    if (fadeTxt) fadeTxt.textContent = '📖 Die Ladenglocke bimmelt …';
    fade = { dir: 1, k: 0, then: 'in', wait: 0 }; ensureInterior();
  }
  function goInside() {
    inside = true; seated = false; cam = null; book.visible = false; P.x = DOOR_X; P.z = 1.85; P.vx = P.vz = 0; player.yaw = 0.3; player.pitch = -0.1;
    camera.near = 0.05; camera.updateProjectionMatrix(); eyeCam(); document.body.classList.add('bakery', 'books');
    const first = !S.visited; S.visited = true; save(); onThing?.('books-enter', { first });
  }
  function goOutside() {
    inside = false; seated = false; cam = null; flip = null; book.visible = false;
    player.x = OUT.x; player.z = OUT.z; player.yaw = OUT.yaw; player.pitch = -0.05; player.vx = player.vz = 0;
    camera.near = 0.25; camera.updateProjectionMatrix(); document.body.classList.remove('bakery', 'books'); setPrompt(null); prompt = null;
  }
  function exit(quiet = false) {
    if (!api.on) return;
    if (quiet) { if (inside) goOutside(); fade = null; api.on = false; if (fadeEl) { fadeEl.style.opacity = 0; fadeEl.hidden = true; } if (fadeTxt) fadeTxt.textContent = FADE_TEXT; return; }
    if (fade) return; setPrompt(null); prompt = null; audio?.door?.(); if (fadeTxt) fadeTxt.textContent = '';
    fade = { dir: 1, k: 0, then: 'out', wait: 0 }; if (K.exitDoor) K.exitDoor.userData.open = 1; ring = 1.2;
  }
  function tickFade(dt) {
    if (!fade) return;
    fade.k = clamp(fade.k + fade.dir * dt / FADE, 0, 1);
    if (fade.dir > 0 && fade.k >= 1) {
      if (fade.then === 'in') { if (ready) { goInside(); fade.dir = -1; } else fade.wait += dt; }
      else { goOutside(); fade.dir = -1; if (K.exitDoor) { K.exitDoor.userData.open = 0; K.exitDoor.rotation.y = 0; } }
    } else if (fade.dir < 0 && fade.k <= 0) { if (fade.then === 'out') api.on = false; fade = null; if (fadeTxt) fadeTxt.textContent = FADE_TEXT; }
    if (fadeEl) { const o = fade ? fade.k : 0; fadeEl.hidden = !o; fadeEl.style.opacity = o; if (fadeTxt) fadeTxt.hidden = !(fade && fade.wait > 0.25); }
  }

  // ---------- jedes Bild ----------
  function eyeCam() { camera.position.set(P.x, EYE, P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); }
  function collideInside() {
    for (let it = 0; it < 2; it++) {
      P.x = clamp(P.x, -3 + R, 3 - R); P.z = clamp(P.z, -2.5 + R, 2.5 - R);
      for (const [x0, x1, z0, z1] of BOXES) {
        const a0 = x0 - R, a1 = x1 + R, b0 = z0 - R, b1 = z1 + R; if (P.x <= a0 || P.x >= a1 || P.z <= b0 || P.z >= b1) continue;
        const m = Math.min(P.x - a0, a1 - P.x, P.z - b0, b1 - P.z); if (m === P.x - a0) P.x = a0; else if (m === a1 - P.x) P.x = a1; else if (m === P.z - b0) P.z = b0; else P.z = b1;
      }
      for (const c of circles) { const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), r = c.r + R; if (d < r && d > 1e-4) { P.x = c.x + dx / d * r; P.z = c.z + dz / d * r; } }
    }
  }
  function walk(dt, kf, ks, run, joy, blocked) {
    if (!inside) return;
    if (cam) { cam.t += dt; const k = Math.min(1, cam.t / cam.dur), e = ease(k); camera.position.lerpVectors(cam.p0, cam.to.pos, e); camera.quaternion.slerpQuaternions(cam.q0, cam.to.q, e); if (k >= 1) cam = null; setP(null); return; }
    if (fade) { eyeCam(); setP(null); return; }
    if (seated) {   // im Sessel: umschauen und umblättern; Loslaufen oder X steht auf
      if (!blocked && (Math.abs(kf) > 0 || Math.abs(ks) > 0 || Math.hypot(joy.x, joy.y) > 0.35)) { standUp(); return; }
      camera.position.set(SEAT.x, SEAT.y + Math.sin(performance.now() / 1500) * 0.003, SEAT.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
      setP(blocked || flip ? null : acts.page); return;
    }
    const kb = Math.hypot(kf, ks), useKb = kb > 0, len = useKb ? kb : Math.hypot(joy.x, joy.y);
    const speed = blocked ? 0 : useKb ? (run ? 3.0 : 2.1) : (len > 0.08 ? 0.7 + Math.min(1, len) * 2.2 : 0);
    const ff = len > 0.01 ? (useKb ? kf : joy.y) / len : 0, ss = len > 0.01 ? (useKb ? ks : joy.x) / len : 0, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const a = Math.min(1, dt * 10); P.vx += ((-sy * ff + cy * ss) * speed - P.vx) * a; P.vz += ((-cy * ff - sy * ss) * speed - P.vz) * a;
    P.x += P.vx * dt; P.z += P.vz * dt; collideInside();
    const sp = Math.hypot(P.vx, P.vz); P.bob += sp * dt * 1.9; P.stride += sp * dt; if (P.stride > 0.75) { P.stride = 0; audio?.woodStep?.(Math.min(1, sp / 3)); }
    camera.position.set(P.x, EYE + (sp > 0.4 ? Math.sin(P.bob * 2) * 0.025 : 0), P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0);
    setP(blocked ? null : nearSpot());
  }
  function update(dt, blocked) {
    tickFade(dt);
    if (outDoor) outDoor.x = api.on ? 1e5 : site.door.x;   // Türknopf draußen ruht, solange man drinnen ist
    if (!inside || blocked || !built) return;
    const t = performance.now() / 1000;
    if (K.exitDoor) { const o = K.exitDoor.userData.open ? 1.2 : 0; K.exitDoor.rotation.y += (o - K.exitDoor.rotation.y) * Math.min(1, dt * 6); }
    ring = Math.max(0, ring - dt); if (K.bell) K.bell.rotation.z = Math.sin(t * 22) * 0.35 * ring;
    // Feuer
    boost = Math.max(0, boost - dt); const k = 1 + Math.min(1, boost / 3) * 0.5, flick = Math.sin(t * 11) * 0.5 + Math.sin(t * 23.7) * 0.3 + Math.sin(t * 5.1) * 0.4;
    for (const s of tongues) { const u = s.userData, a = Math.sin(t * 9.3 + u.ph) * 0.14 + Math.sin(t * 15.7 + u.ph * 3) * 0.09; s.scale.set(u.w * (1 - a * 0.45), u.h * (1 + a) * k, 1); s.material.rotation = Math.sin(t * 4.1 + u.ph) * 0.07; }
    for (const s of flames) { const u = s.userData, ph = (t * u.sp + u.ph) % 1; s.position.set(u.x + Math.sin(t * 3 + u.ph * 9) * 0.05, 0.25 + ph * 0.5 * k, -2.15); s.material.opacity = Math.min(1, ph * 6) * (1 - ph) * 0.9; }
    fireLight.intensity = (5.4 + flick * 0.8) * k; K.fireGlow.material.opacity = (0.2 + flick * 0.025) * k; K.ember.color.setHex(0xff6a20).multiplyScalar(1.35 + flick * 0.18);
    for (const c of K.candles || []) { const f = 0.85 + Math.sin(t * 13 + c.position.x * 9) * 0.1 + Math.sin(t * 7.1 + c.position.z) * 0.06; c.scale.set(0.2 * f, 0.24 * f, 1); }
    for (const s of flakes) { const u = s.userData; u.v = (u.v + dt * u.sp) % 1; s.position.set(u.cx + (u.u - 0.5) * u.w + Math.sin(t + u.ph) * 0.02, u.cy + (0.5 - u.v) * u.h, 2.465); }
    // Eule: dreht den Kopf zu dir, beim Fragen ein kleiner Hüpfer
    owlT = Math.max(0, owlT - dt);
    if (K.owl) { const want = Math.atan2(camera.position.x - OWL.x, camera.position.z - OWL.z) + Math.PI / 2, h = K.owlHead;
      if (h) { const tgt = clamp(Math.atan2(Math.sin(want), Math.cos(want)), -1.1, 1.1); h.rotation.y += (tgt - h.rotation.y) * Math.min(1, dt * 3); h.rotation.z = owlT ? Math.sin(t * 5) * 0.18 : 0; }
      K.owl.position.y = 1.25 + (owlT > 1.95 ? Math.sin((2.4 - owlT) / 0.45 * Math.PI) * 0.06 : 0); }
    for (let i = loveFx.length - 1; i >= 0; i--) { const s = loveFx[i]; s.userData.life -= dt; s.position.y += dt * 0.25; s.material.opacity = Math.min(1, s.userData.life); if (s.userData.life <= 0) { I.remove(s); s.material.dispose(); loveFx.splice(i, 1); } }
    // Umblättern: die rechte Seite schwingt über den Rücken nach links, in der Mitte wechselt der Text
    if (flip && K.turn) { flip.t += dt; const k2 = Math.min(1, flip.t / 0.7); const e = ease(k2); K.turn.visible = true; K.turn.scale.x = Math.cos(e * Math.PI); K.turn.position.z = Math.sin(e * Math.PI) * 0.03;
      if (k2 >= 0.5 && !flip.swapped) { flip.swapped = true; S.page = flip.to; save(); paintPage(S.page); }
      if (k2 >= 1) { K.turn.visible = false; K.turn.scale.x = 1; K.turn.position.z = 0; flip = null; read(false); } }
    if (seated) placeBook();
  }
  const api = {
    get tp() { return seated ? { at: SEAT, yaw: SEAT.yaw + Math.PI, book: true } : null; },   // für die Ansicht von hinten (thirdperson.js)
    on: false, get inside() { return inside; }, camBox: roomBox(I.uuid, 3, 2.5), inRoom: (x, y, z) => Math.abs(x) < 2.86 && Math.abs(z) < 2.36 && y < 2.72, interior: I, enter, exit, walk, update, collide: () => {}, escape: () => standUp(), tap: () => false, station: () => null,
    place: { x: site.x, z: site.z, door: { ...site.door } },
    outsidePose: () => ({ x: OUT.x, z: OUT.z, yaw: OUT.yaw, pitch: -0.05 }),
    fireDist: () => (inside ? Math.hypot(camera.position.x, camera.position.z + 2.1) * 2.2 : 99),
    // Hilfen für automatische Tests
    info: () => ({ on: api.on, inside, fading: !!fade, seated, page: S.page, title: POEMS[S.page].t, read: S.read, lamp: S.lamp, flipping: !!flip, shelves, owl: owlT, boost, pos: { x: P.x, z: P.z }, prompt: prompt?.label || null, loaded: ready, book: book.visible, poems: POEMS.length }),
    act: (k) => ({ sit, stand: standUp, page: () => read(), browse, owl: askOwl, lamp, fire: warm, near: () => nearSpot()?.label || null })[k]?.(),
    at: (x, z, yaw = 0, pitch = -0.13) => { standUp(); P.x = x; P.z = z; P.vx = P.vz = 0; player.yaw = yaw; player.pitch = pitch; collideInside(); return { x: P.x, z: P.z }; },
  };
  return api;
}
