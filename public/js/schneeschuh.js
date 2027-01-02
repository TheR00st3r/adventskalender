// Schneeschuhwanderer: kleine Gruppen drehen ihre Runden abseits der Wege – im Südosten zwischen Dorfrand und Gleis und am Fuß des Aufstiegs zur Eisgrotte.
// Sie gehen im Gänsemarsch, rasten unterwegs (Aussicht, Tee), lassen Spuren im Schnee, grüßen und machen dem Spieler und dem Schneemobil Platz.
// Kein eigener Zufall aus world.js (Math.random nur für Sprüche und Kleinigkeiten), keine Hindernis-Kreise: man bleibt nie an ihnen hängen.
import * as THREE from 'three';
import { winter } from './schneelicht.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildVillager } from './characters.js';

// Rundwege (Stützpunkte x, z einer geschlossenen Kurve): aus den Höhen und Hindernissen berechnet, Steigung höchstens rund 35 %, weite Kehren.
// Die Höhe kommt zur Laufzeit aus dem gezeichneten Gelände.
export const ROUTE = [
  [-11.6, 76.6], [-10.1, 79.7], [-2.9, 79.6], [9.1, 72], [22.5, 73.6], [25, 72.3], [33.3, 67.2], [36.2, 57.4],
  [60.1, 46.5], [60.5, 42.1], [57.5, 39.9], [51.9, 42.2], [47.8, 51.9], [40.8, 53.2], [28.4, 40.6], [20.6, 42.1],
  [18.7, 48.1], [16.5, 64.4], [15, 70.3], [9.3, 73.3], [0.3, 74.7], [-9.7, 74],
];
// Am Fuß des Aufstiegs zur Eisgrotte: südlich neben dem Gletscherpfad, westlich der Fußgängerbrücke, mindestens 4 m neben der Wegmitte (hinter den Büschen und Tännchen am Rand)
export const ROUTE_EISGROTTE = [
  [-51, -95.8], [-55.4, -98.2], [-60.2, -96.9], [-75.5, -100.9], [-82.3, -101.4], [-91.2, -101.6], [-100, -96.9], [-100.3, -93],
  [-96.4, -89.9], [-88.4, -90.9], [-74.7, -99.1], [-64.7, -90.6], [-56.7, -87], [-50.9, -90.1],
];
const TEMPO = 0.75, ABSTAND = 1.7, ENG = 1.15, FERN = 75;
const SCHRECK = ['Huch! Langsam mit dem Gefährt!', 'Obacht!', 'Uiii – das war knapp!'];
// Rasten: bei = nächster Punkt der Runde, blick = dorthin schaut die Gruppe, lat = seitliche Plätze im Halbkreis
const GRUPPEN = [
  {
    route: ROUTE,
    rasten: [
      { bei: [28, 40], art: 'aussicht', dauer: 16, blick: [0, 0] },
      { bei: [25, 72.3], art: 'tee', dauer: 20, blick: [-7, 50] },
    ],
    sprueche: ['Grüß dich! Herrlich heute, gell?', 'Servus! Komm doch ein Stück mit!', 'Schöne Weihnachtszeit!', 'Hallo! Hörst du, wie der Schnee knirscht?', 'Berg heil – na ja, Hügel heil!', 'Grüezi! Nur noch eine Runde.'],
    weichen: ['Oh, bitte sehr – nach dir!', 'Wir warten kurz.', 'Vorsicht, breite Füße!'],
    rastsprueche: {
      aussicht: ['Schaut mal, die Lichter im Dorf!', 'Da drüben leuchtet der große Baum!', 'Und das alles zu Fuß erreicht!'],
      tee: ['Ein Schluck Tee gefällig?', 'Mit Honig und Zimt – der wärmt!', 'Ahh, das tut gut.'],
    },
    leute: [
      { name: 'Wanderführerin Resi', coat: 0xc4262e, hat: 0x25304f, scarf: 0xffd25a, hair: 0x8a5a2c, plain: true, pack: 0x2e6b4f, maat: 1, lampe: true },
      { name: 'Wanderer Vinzenz', coat: 0x2f6f55, hat: 0xc4262e, scarf: 0xe9e4d8, hair: 0x9a9a9a, beard: true, pack: 0x8a5a2c, maat: 1.05 },
      { name: 'Wanderin Leni', coat: 0x7a4a9a, hat: 0xf2c14e, scarf: 0x3f8fb5, hair: 0xd8b46a, pack: 0xb8433a, maat: 0.96 },
      { name: 'Kleiner Wanderer Maxl', coat: 0x2f6fb3, hat: 0x6bbf59, scarf: 0xe5484d, hair: 0x5a3a22, plain: true, pack: 0xe08a2c, maat: 0.8 },
    ],
  },
  {
    route: ROUTE_EISGROTTE,
    rasten: [{ bei: [-63, -101], art: 'aussicht', dauer: 18, blick: [-34, -229] }],   // Blick den Hang hinauf zur Eisgrotte
    sprueche: ['Willst du auch hinauf zur Eisgrotte?', 'Pfiat di! Oben wird’s frostig.', 'Grüß Gott am Fuß vom Gletscher!', 'Zieh dich warm an da droben!', 'Schöne Spur heute, gell?'],
    weichen: ['Geh nur vor, wir haben Zeit.', 'Der Weg gehört dir!', 'Hoppla, wir rücken zusammen.'],
    rastsprueche: { aussicht: ['Da oben liegt die Eisgrotte!', 'Siehst du die vielen Kehren?', 'Vom Wald her riecht’s nach Harz.', 'Morgen steigen wir ganz hinauf.'] },
    leute: [
      { name: 'Tourenleiter Alois', coat: 0xd9731f, hat: 0x2b3050, scarf: 0x6bbf59, hair: 0x6a6a70, beard: true, pack: 0x25304f, maat: 1.04, lampe: true },
      { name: 'Wanderin Franzi', coat: 0x178a9a, hat: 0xe9e4d8, scarf: 0xc4262e, hair: 0x2a1c14, plain: true, pack: 0xd9a41f, maat: 0.95 },
      { name: 'Wanderer Ferdl', coat: 0x8c2f4a, hat: 0x3f8fb5, scarf: 0xf2c14e, hair: 0xb8632a, pack: 0x4a6b2f, maat: 1 },
    ],
  },
];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const UP = new THREE.Vector3(0, 1, 0);

// Geometrie mit eingebackener Farbe (ein gemeinsames Material, je Teil ein Zeichenaufruf)
function farbe(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

// Schneeschuh: Alurahmen, Bespannung, Bindung; Spitze vorne (+z) leicht aufgebogen. Ursprung unter dem Stiefel.
function schuhGeo() {
  const biege = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getZ(i) - 0.14) / 0.12; p.setY(i, p.getY(i) + t * t * 0.055); } g.computeVertexNormals(); return g; };
  const rahmen = new THREE.TorusGeometry(0.11, 0.017, 6, 28).rotateX(Math.PI / 2).scale(1, 1, 2.3).translate(0, 0.03, 0.02);
  const deck = new THREE.CylinderGeometry(0.105, 0.105, 0.012, 24, 1).scale(1, 1, 2.3).translate(0, 0.024, 0.02);
  const teile = [farbe(biege(rahmen), 0xd8a24a), farbe(biege(deck), 0x3a2f2a), farbe(new THREE.BoxGeometry(0.19, 0.03, 0.03).translate(0, 0.048, 0.06), 0xc4262e), farbe(new THREE.BoxGeometry(0.16, 0.03, 0.03).translate(0, 0.048, -0.07), 0xc4262e)];
  return mergeGeometries(teile);
}
// Stock: entlang +y von der Spitze (0) bis zum Griff (1), wird auf die nötige Länge gestreckt
function stockGeo() {
  return mergeGeometries([
    farbe(new THREE.CylinderGeometry(0.012, 0.012, 1, 6).translate(0, 0.5, 0), 0xb9c4d6),
    farbe(new THREE.CylinderGeometry(0.021, 0.019, 0.14, 8).translate(0, 0.96, 0), 0x23273a),
    farbe(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 10).translate(0, 0.08, 0), 0x23273a),
  ]);
}
function rucksackGeo(hex) {
  return mergeGeometries([
    farbe(new THREE.CapsuleGeometry(0.13, 0.12, 4, 12).scale(1.15, 1, 0.8), hex),
    farbe(new THREE.BoxGeometry(0.2, 0.1, 0.06).translate(0, -0.06, -0.1), new THREE.Color(hex).multiplyScalar(0.7).getHex()),
    farbe(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 10).rotateZ(Math.PI / 2).translate(0, 0.2, -0.02), 0x6b7390),   // gerollte Matte obenauf
  ]);
}

export function createSchneeschuh(env) {
  const teile = { SCHUH: schuhGeo(), STOCK: stockGeo(), hell: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0c0).multiplyScalar(2.2) }) };
  const gruppen = GRUPPEN.map((G) => gruppe(env, teile, G));
  return {
    update: (t, dt) => { for (const g of gruppen) g.update(t, dt); },
    pick: gruppen.flatMap((g) => g.pick),
    // für Tests und zum Hinfinden; i = Gruppe (0 = Südosten, 1 = Eisgrotte)
    gruppe: (i = 0) => gruppen[i], anzahl: gruppen.length,
    info: (i = 0) => gruppen[i].info(), at: (s, i = 0) => gruppen[i].at(s), step: (sec, dt) => { for (const g of gruppen) g.step(sec, dt); },
    blick: (dist, vorn, i = 0) => gruppen[i].blick(dist, vorn), rasten: gruppen[0].rasten,
  };
}

function gruppe({ scene, camera, player, say, audio, heightAt, glowTex, vehicle, clearArea, awake = () => true, reduced = false }, { SCHUH, STOCK, hell }, G) {
  const { route: ROUTE_G, leute, rastsprueche } = G;
  // ---- Weg: geschlossene Kurve, nach Weglänge abgetastet ----
  const curve = new THREE.CatmullRomCurve3(ROUTE_G.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const LEN = curve.getLength(), STEP = 0.25, N = Math.round(LEN / STEP), tab = curve.getSpacedPoints(N).slice(0, N);
  const mod = (s) => ((s % LEN) + LEN) % LEN;
  function at(s, o = {}) {
    const u = mod(s) / LEN * N, i = Math.floor(u) % N, f = u - Math.floor(u), a = tab[i], b = tab[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    o.x = a.x + (b.x - a.x) * f; o.z = a.z + (b.z - a.z) * f; o.tx = (b.x - a.x) / l; o.tz = (b.z - a.z) / l; return o;
  }
  if (clearArea) for (let s = 0; s < LEN; s += 1) { const q = at(s); clearArea(q.x, q.z, 0.45); }   // Grasbüschel in der Spur weg (Bäume und Felsen liegen weiter weg)
  const nah = ([x, z]) => { let best = 0, bd = 1e9; for (let i = 0; i < N; i++) { const d = Math.hypot(tab[i].x - x, tab[i].z - z); if (d < bd) { bd = d; best = i; } } return best / N * LEN; };
  const rasten = G.rasten.map((r) => ({ ...r, s: nah(r.bei) })).sort((a, b) => a.s - b.s);

  // ---- Spuren: flache Abdrücke im Ringpuffer ----
  const PN = 700, prints = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x232b55, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), PN);
  prints.count = 0; prints.frustumCulled = false; prints.renderOrder = 1; prints.userData.noCast = true; scene.add(prints); winter?.swap(prints,null);
  let pn = 0; const po = new THREE.Object3D(); po.rotation.order = 'YXZ';
  function abdruck(x, z, yaw, k) {
    if(!prints.visible) return;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), steig = (heightAt(x + sy * 0.2, z + cy * 0.2) - heightAt(x - sy * 0.2, z - cy * 0.2)) / 0.4;
    po.position.set(x, heightAt(x, z) + 0.022, z); po.rotation.set(-Math.atan(steig), yaw, 0); po.scale.set(0.1 * k, 1, 0.23 * k); po.updateMatrix();
    prints.setMatrixAt(pn % PN, po.matrix); pn++; prints.count = Math.min(PN, pn); prints.instanceMatrix.needsUpdate = true;
  }

  // ---- Figuren ----
  const pick3 = [], start = rasten[0].s - 14;
  const walkers = leute.map((L, i) => {
    const g = new THREE.Group(), lean = new THREE.Group(), fig = buildVillager({ coat: L.coat, hat: L.hat, scarf: L.scarf, hair: L.hair, beard: L.beard, plain: L.plain });
    const P = fig.userData.parts; fig.updateMatrixWorld(true);
    const v = new THREE.Vector3(), hip = P.legL.getWorldPosition(v).y || 0.3, schulter = P.armL.getWorldPosition(new THREE.Vector3()), hand = new THREE.Box3().setFromObject(P.armL);
    const arm = Math.max(0.3, schulter.y - hand.min.y - 0.07), sx = Math.max(Math.abs(schulter.x), Math.abs(hand.min.x + hand.max.x) / 2);
    for (const leg of [P.legL, P.legR]) leg.position.x *= 1.4;   // breiter Stand: die Schneeschuhe dürfen sich nicht treten
    const sack = new THREE.Mesh(rucksackGeo(L.pack), mat); sack.position.set(0, 0.68, -0.29); lean.add(fig, sack); g.add(lean);
    const schuhe = [-1, 1].map((s) => { const m = new THREE.Mesh(SCHUH, mat); g.add(m); return { m, s, unten: false }; });
    const stoecke = [-1, 1].map((s) => { const m = new THREE.Mesh(STOCK, mat); g.add(m); return { m, s }; });
    g.scale.setScalar(L.maat); scene.add(g);
    const w = { L, g, lean, fig, P, hip, arm, schulter: { x: sx, y: schulter.y }, schuhe, stoecke, name: L.name, i, s: start - i * ABSTAND, v: TEMPO, lat: 0, latZiel: 0, phase: i * 0.29, gait: 1, yaw: 0, pitch: 0, hop: 0, wave: 0, state: 'walk', idle: 0, seite: 0 };
    w.tap = () => { say(w, pick(rast ? rastsprueche[rast.art] : G.sprueche)); audio?.chirp?.(); };
    g.traverse((o) => { o.userData.fig = w; }); pick3.push(g);
    return w;
  });
  const chef = walkers[0], letzter = walkers[walkers.length - 1];

  // Stirnlampe vorn an der Mütze, knapp über dem Pelzrand: Gehäuse, leuchtende Linse, weicher Schein und ein heller Fleck im Schnee (ohne echtes Licht)
  const stirn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), hell); stirn.position.set(0, 0.36, 0.236); stirn.scale.z = 0.5; chef.P.head.add(stirn); { const dunkel = new THREE.MeshLambertMaterial({ color: 0x23262f }), haus = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.06, 14).rotateX(Math.PI / 2), dunkel); haus.position.set(0, 0.36, 0.208); chef.P.head.add(haus); }
  const schein = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe2a8, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); schein.scale.set(0.34, 0.34, 1); schein.position.z = 0.03; stirn.add(schein);
  const fleck = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffd08a, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
  fleck.userData.noCast = true; fleck.rotation.order = 'YXZ'; chef.g.add(fleck);

  // Teezeug: Thermoskanne bei der Führerin, Becher bei den Gästen (nur in der Teerast zu sehen)
  const zeug = walkers.map((w, i) => {
    const geo = i === 0 ? mergeGeometries([farbe(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), 0x2f6fb3), farbe(new THREE.CylinderGeometry(0.04, 0.045, 0.05, 12).translate(0, 0.135, 0), 0xb9c4d6)])
      : mergeGeometries([farbe(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 12), 0xd8e0ee), farbe(new THREE.CylinderGeometry(0.043, 0.043, 0.008, 12).translate(0, 0.046, 0), 0xa5522a)]);
    const m = new THREE.Mesh(geo, mat); m.position.set(0, -w.arm + 0.02, 0.09); m.visible = false; w.P.armR.add(m); return m;
  });

  // ---- Ablauf ----
  let rast = null, rastT = 0, naechste = 0, gruss = 0, ruf = 0, spruchT = 3, fern = false, zeit = 0, los = -1e9;   // los = Weglänge beim letzten Aufbruch (sonst rastet eine Gruppe mit nur einer Rast gleich wieder)
  const q = {}, hand = new THREE.Vector3(), spitze = new THREE.Vector3(), dir = new THREE.Vector3();

  // Pausenplatz: die Gäste rücken aus der Reihe in einen lockeren Halbkreis
  const RASTLAT = { aussicht: [0.3, -0.45, 0.5, -0.4], tee: [0.55, -0.55, 0.55, -0.55] };

  function bewege(dt) {
    zeit += dt;
    // Führerin: geht, bis die nächste Rast erreicht ist
    let lv = TEMPO * (1 + Math.sin(zeit * 0.13) * 0.1);
    const R = rasten[naechste], bis = mod(R.s - chef.s);
    if (rast) { lv = 0; rastT += dt; if (rastT > rast.dauer) { rast = null; rastT = 0; los = chef.s; } }
    else if (chef.s - los < 4) { /* eben erst aufgebrochen */ }
    else if (bis < 0.15 || bis > LEN - 0.5) { rast = R; rastT = 0; naechste = (naechste + 1) % rasten.length; spruchT = 2; lv = 0; }
    else if (bis < 1.2) lv *= Math.max(0.25, bis / 1.2);
    // abgehängte Gäste: die Führerin wartet
    const luecke = chef.s - letzter.s; if (luecke > 9) lv *= 0.25;

    for (const w of walkers) {
      let want = lv;
      if (w.i) {
        const vor = walkers[w.i - 1], soll = rast ? ENG : ABSTAND + Math.sin(zeit * 0.23 + w.i * 2.1) * 0.3, ab = vor.s - w.s - soll;
        want = Math.max(0, Math.min(1.25, (rast ? 0 : lv) + ab * 0.8)); if (rast && ab < 0.05) want = 0;
      }
      if (w.halt > 0) want = 0;
      w.v += (want - w.v) * Math.min(1, dt * 3); if (w.v < 0.03 && want === 0) w.v = 0;
      w.s += w.v * dt;
    }
  }

  // Spieler und Schneemobil: zur Seite treten bzw. kurz warten
  function ausweichen(dt) {
    const sm = vehicle?.() || null, da = awake();
    let vorn = false;
    for (const w of walkers) {
      let ziel = rast ? RASTLAT[rast.art][w.i] : 0; w.halt = 0;
      at(w.s, q); const nx = q.tz, nz = -q.tx;   // Quernormale
      const check = (x, z, rad, weit) => {
        const dx = q.x - x, dz = q.z - z, l = dx * q.tx + dz * q.tz, c = dx * nx + dz * nz;   // Spieler relativ zur Spur
        if (Math.hypot(l, c) > rad) return false;
        if (Math.abs(c) < weit) { if (!w.seite) w.seite = c + w.lat >= 0 ? 1 : -1; ziel = w.seite * Math.max(0, weit - w.seite * c); }
        if (l < 0 && l > -1.6 && Math.abs(c) < 0.9 && Math.abs(c + w.lat) < 0.8) w.halt = 1;   // steht direkt davor: warten
        return true;
      };
      let nahe = false;
      if (sm) {
        const sv = Math.abs(sm.v), x = sm.x + Math.sin(sm.h) * sm.v * 0.35, z = sm.z + Math.cos(sm.h) * sm.v * 0.35;
        nahe = check(x, z, sv > 1 ? 5 : 2.6, sv > 1 ? 2 : 1.4);
        if (nahe && sv > 2) { if (Math.abs(w.lat - ziel) > 0.6 && w.hop <= 0 && !reduced) w.hop = 1; w.halt = 1; if (ruf <= 0) { ruf = 6; say(w, pick(SCHRECK)); } }
        w.eilig = nahe && sv > 1;
      } else { w.eilig = false; if (da) nahe = check(player.x, player.z, 2.6, 1.25); if (nahe && w.halt && ruf <= 0) { ruf = 14; vorn = w; } }
      if (!nahe) w.seite = 0;
      w.latZiel = ziel;
      const d = ziel - w.lat, r = (w.eilig ? 4.5 : 1.1) * dt; w.lat += Math.max(-r, Math.min(r, d));
    }
    if (vorn) say(vorn, pick(G.weichen));
  }

  function pose(w, dt) {
    at(w.s, q); const x = q.x + q.tz * w.lat, z = q.z - q.tx * w.lat, maat = w.L.maat;
    const seitlich = w.latZiel - w.lat, steht = w.v < 0.08 && Math.abs(seitlich) < 0.05;
    // Blickrichtung: unterwegs voraus, in der Rast zum Ausblick bzw. zueinander
    let yaw = Math.atan2(q.tx, q.tz);
    if (rast && steht) {
      if (rast.art === 'aussicht') yaw = Math.atan2(rast.blick[0] - x, rast.blick[1] - z);
      else { at((walkers[1].s + walkers[2].s) / 2, hand); yaw = w.lat ? Math.atan2(hand.x - x, hand.z - z) : yaw; }
    }
    const zumSpieler = w.wave > 0 && steht && !(rast && rast.art === 'aussicht');
    if (zumSpieler) yaw = Math.atan2(player.x - x, player.z - z);
    w.yaw += angDiff(w.yaw, yaw) * Math.min(1, dt * 5);
    const sy = Math.sin(w.yaw), cy = Math.cos(w.yaw), y = heightAt(x, z);
    const steig = (heightAt(x + sy * 0.3, z + cy * 0.3) - heightAt(x - sy * 0.3, z - cy * 0.3)) / 0.6;
    w.pitch += (Math.atan(steig) - w.pitch) * Math.min(1, dt * 8);
    w.hop = Math.max(0, w.hop - dt * 2.2); w.wave = Math.max(0, w.wave - dt);
    w.g.position.set(x, y + (w.hop > 0 && !reduced ? Math.sin((1 - w.hop) * Math.PI) * 0.22 : 0), z); w.g.rotation.y = w.yaw;

    // Schritt: der Fuß steht 60 % des Takts fest im Schnee (wandert also genau mit der Wegstrecke nach hinten), dann schwingt er nach vorn
    const speed = Math.max(w.v, Math.abs(seitlich) > 0.05 ? 0.7 : 0), A = 0.16, TAKT = 2 * A / 0.6 * maat;
    w.gait += ((speed > 0.08 ? 1 : 0) - w.gait) * Math.min(1, dt * 5);
    w.phase = (w.phase + speed * dt / TAKT) % 1;
    const fuss = (p) => (p < 0.6 ? { z: A - (p / 0.6) * 2 * A, h: 0, auf: true } : (() => { const u = (p - 0.6) / 0.4; return { z: -A + (u * u * (3 - 2 * u)) * 2 * A, h: Math.sin(u * Math.PI) * 0.075, auf: false }; })());
    let senk = 0;
    const F = w.schuhe.map((S, k) => {
      const f = fuss((w.phase + k * 0.5) % 1); f.z *= w.gait; f.h *= w.gait;
      const leg = k ? w.P.legR : w.P.legL, th = Math.asin(Math.max(-1, Math.min(1, f.z / w.hip)));
      leg.rotation.x = -th;
      if (f.auf) senk = Math.max(senk, w.hip * (1 - Math.cos(th)));
      const lx = leg.position.x * 1.08, lz = f.z + 0.035, wx = x + (cy * lx + sy * lz) * maat, wz = z + (cy * lz - sy * lx) * maat;
      const h = heightAt(wx, wz), vor = heightAt(wx + sy * 0.18, wz + cy * 0.18) - heightAt(wx - sy * 0.18, wz - cy * 0.18), quer = heightAt(wx + cy * 0.09, wz - sy * 0.09) - heightAt(wx - cy * 0.09, wz + sy * 0.09);
      S.m.position.set(lx, (h - y) / maat + f.h, lz); S.m.rotation.set(-Math.atan(vor / 0.36) - (f.auf ? 0 : f.h * 1.6), 0, Math.atan(quer / 0.18), 'YXZ');
      if (f.auf && !S.unten && speed > 0.08 && !fern) abdruck(x + cy * leg.position.x * maat + sy * f.z * maat, z - sy * leg.position.x * maat + cy * f.z * maat, w.yaw, maat);
      S.unten = f.auf; return f;
    });
    const wip = reduced ? 0 : Math.sin(w.phase * Math.PI * 2) * 0.045 * w.gait;
    w.lean.position.y = -senk; w.lean.rotation.set(-w.pitch * 0.45 + 0.06 * w.gait + Math.max(0, w.pitch) * 0.2, 0, wip);

    // Arme und Stöcke: jeder Stock geht mit dem gegenüberliegenden Fuß
    const tee = rast?.art === 'tee' && steht, aus = rast?.art === 'aussicht' && steht;
    zeug[w.i].visible = tee;
    for (const [k, S] of w.stoecke.entries()) {
      const P = k ? w.P.armR : w.P.armL, F2 = F[1 - k];
      let rx = -0.28 - (F2.z / A) * 0.38 * w.gait, rz = k ? 0.12 : -0.12, halten = true;
      if (!w.gait || w.gait < 0.5) rx = -0.22;
      if (tee && k) { const t = (zeit * 0.32 + w.i * 0.27) % 1; rx = t < 0.3 ? -0.9 - Math.sin(t / 0.3 * Math.PI) * 1.0 : -0.9; rz = -0.1; halten = false; }
      if (aus && k && w.i === 0 && rastT > 1.5 && rastT < 9) { rx = -1.55; rz = 0.15; halten = false; }   // Führerin zeigt zum Dorf
      if (w.wave > 0 && k && !tee) { rx = 0.1; rz = 2.5 + Math.sin(zeit * 11) * 0.35; halten = false; }
      P.rotation.x += (rx - P.rotation.x) * Math.min(1, dt * 12); P.rotation.z += (rz - P.rotation.z) * Math.min(1, dt * 12);
      // Hand im Gruppenraum (Arm hängt um die Schulter gedreht)
      hand.set(0, -w.arm, 0).applyEuler(P.rotation); hand.x += S.s * w.schulter.x; hand.y += w.schulter.y; hand.applyEuler(w.lean.rotation); hand.y -= senk;
      if (halten) {   // Spitze im Schnee: beim Schub steht sie fest (wandert mit der Strecke nach hinten), sonst schwingt sie vor
        const tz = F2.z * 1.25 - 0.03 + (1 - w.gait) * 0.16;
        const px = S.s * (w.schulter.x + 0.14);
        spitze.set(px, (heightAt(x + (cy * px + sy * tz) * maat, z + (cy * tz - sy * px) * maat) - y) / maat + F2.h * 1.3, tz);
      } else spitze.set(hand.x + S.s * 0.03, hand.y - 0.85, hand.z - 0.25);   // freie Hand: der Stock hängt an der Schlaufe
      dir.subVectors(hand, spitze); const l = dir.length();
      S.m.position.copy(spitze); S.m.quaternion.setFromUnitVectors(UP, dir.divideScalar(l)); S.m.scale.set(1, l + 0.04, 1);
      S.m.visible = !(tee && k);   // beim Tee hat die rechte Hand den Becher, der Stock steckt weg
    }
    w.P.head.rotation.y = aus && w.i ? Math.sin(zeit * 0.5 + w.i) * 0.3 : 0;
    w.P.head.rotation.x = tee ? Math.sin(zeit * 2 + w.i) * 0.04 : 0;
    const br = w.P.breath; if (br) { const c = (zeit * 0.32 + w.i * 0.3) % 1, on = c < 0.55; br.visible = on; br.material.opacity = on ? (1 - c / 0.55) * 0.5 : 0; br.position.set(br.position.x, 1.02 + c * 0.12, 0.26 + c * 0.55); const s = 0.1 + c * 0.45; br.scale.set(s, s, 1); }
    if (w === chef) { const d = 1.9, h = heightAt(x + sy * d * maat, z + cy * d * maat); fleck.position.set(0, (h - w.g.position.y) / maat + 0.04, d); fleck.rotation.x = -Math.atan((h - y) / (d * maat)); fleck.visible = !rast; }
  }

  // Start: Gruppe aufstellen und die Spur hinter ihr schon legen
  for (const w of walkers) { at(w.s, q); w.yaw = Math.atan2(q.tx, q.tz); }
  for (let s = letzter.s - 28; s < letzter.s; s += 0.26) { at(s, q); const k = pn % 2 ? 1 : -1; abdruck(q.x + q.tz * 0.15 * k, q.z - q.tx * 0.15 * k, Math.atan2(q.tx, q.tz), 1); }
  for (const w of walkers) pose(w, 1);

  function update(t, dt) {
    dt = Math.min(dt, 0.1);
    gruss -= dt; ruf -= dt;
    bewege(dt);
    // weit weg: nur die Wegstrecke weiterzählen, nichts zeichnen
    at(walkers[1].s, q); const d = Math.hypot(camera.position.x - q.x, camera.position.z - q.z), weg = d > (fern ? FERN - 5 : FERN);
    if (weg !== fern) { fern = weg; for (const w of walkers) { w.g.visible = !weg; if (!weg) { at(w.s, q); w.yaw = Math.atan2(q.tx, q.tz); w.lat = 0; } } prints.visible = !weg && !(winter?.amount.value>=.5); }
    if (fern) { for (const w of walkers) { at(w.s, hand); w.g.position.set(hand.x, w.g.position.y, hand.z); w.halt = 0; } return; }
    ausweichen(dt);
    for (const w of walkers) pose(w, dt);
    if (!awake()) return;
    // Grüßen, wenn man näher kommt; in der Rast erzählen sie
    const nahe = walkers.find((w) => Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z) < 5.5);
    if (nahe && gruss <= 0 && !(vehicle?.() && Math.abs(vehicle().v) > 1)) { gruss = 40; const w = pick(walkers); say(w, pick(G.sprueche)); w.wave = 1.8; w.hop = 0; spruchT = 6; }
    if (rast && nahe && (spruchT -= dt) <= 0) { spruchT = 6; const w = pick(walkers); say(w, pick(rastsprueche[rast.art])); w.hop = 0; }
  }

  return {
    update, pick: pick3,
    // für Tests und zum Hinfinden
    info: () => ({ len: LEN, rast: rast?.art || null, rastT, fern, prints: prints.count, visible: chef.g.visible, walkers: walkers.map((w) => ({ name: w.name, s: w.s, v: w.v, lat: w.lat, x: w.g.position.x, y: w.g.position.y, z: w.g.position.z, yaw: w.yaw, ground: heightAt(w.g.position.x, w.g.position.z) })) }),
    at: (s) => at(s, {}),
    step: (sec, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) { bewege(dt); for (const w of walkers) { w.halt = 0; if (rast) w.lat += Math.max(-dt, Math.min(dt, RASTLAT[rast.art][w.i] - w.lat)); else w.lat += Math.max(-dt, Math.min(dt, -w.lat)); w.latZiel = w.lat; pose(w, dt); } } },
    // Standplatz seitlich vor der Gruppe mit Blick auf sie: { x, z, yaw } für setPlayer
    blick: (dist = 5, vorn = 1.5) => { at(walkers[1].s + vorn, q); const x = q.x - q.tz * dist, z = q.z + q.tx * dist; at(walkers[1].s, hand); return { x, z, yaw: Math.atan2(x - hand.x, z - hand.z) }; },
    rasten: rasten.map((r) => ({ art: r.art, s: r.s })),
  };
}
