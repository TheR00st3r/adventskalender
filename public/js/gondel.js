// Transfer-Gondel vom Gipfel zum Turmfuß der Skisprungschanze (Modell: assets/blender/gondel.py, Lage: PLAETZE.gondel). Pendelbahn mit zwei Kabinen: steht die eine
// oben, wartet die andere unten, unterwegs begegnen sie sich in der Mitte. Einsteigen am Mittelsteig (zu Fuß, auf Ski oder Brett), umsehen darf man sich die ganze
// Fahrt, ausgestiegen wird von selbst auf dem hinteren Deck. Als Zustand 'gondel' in skihang.js eingehängt: Steuerung, X, Anzeige und Abbruch laufen von dort.
// Koordinaten der Stationen: x quer (Spuren ±1,7), z längs, Ausfahrt nach +z; d = Meter ab der Gipfelstation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasModel, instance } from './models.js';
import { PLAETZE } from './plaetze.js';

const RAD_Z = -1.9, ROLLE = 0.107;                                // Achse des Seilrads hinter der Stationsmitte (Radius = SPUR), Radius der Laufrollen
const SPUR = 1.7, DECK = 0.3, SEIL = 4.3, BODEN = -4;             // Spurabstand zur Mitte, Deckhöhe, Seil über dem Stationsboden, Kabinenboden unter dem Seil
const VMAX = 4.5, ACC = 0.8, DURCHHANG = 0.02, TUER = 1.1;       // m/s, m/s², Seildurchhang je Feldlänge, Sekunden für die Türen
const PAUSE = 25;                                                // so lange stehen die Kabinen, bevor sie von selbst pendeln (nur wenn niemand am Einstieg oder in einer Kabine steht)
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

export function planGondel() {
  const P = PLAETZE.gondel, dx = P.turm.x - P.gipfel.x, dz = P.turm.z - P.gipfel.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const masts = P.stuetzen.map((m) => ({ ...m, d: (m.x - P.gipfel.x) * ux + (m.z - P.gipfel.z) * uz }));
  const sup = [[0, P.gipfel.y + SEIL], ...masts.map((m) => [m.d, m.y + m.h]), [len, P.turm.y + SEIL]];
  const yAt = (d) => {   // Seilhöhe: zwischen den Stützpunkten gerade, dazu etwas Durchhang
    d = Math.max(0, Math.min(len, d)); let i = 1; while (i < sup.length - 1 && sup[i][0] < d) i++;
    const [a, ya] = sup[i - 1], [b, yb] = sup[i], t = (d - a) / (b - a); return ya + (yb - ya) * t - 4 * DURCHHANG * (b - a) * t * (1 - t);
  };
  const ends = [{ ...P.gipfel, yaw: Math.atan2(ux, uz) }, { ...P.turm, yaw: Math.atan2(-ux, -uz) }];   // yaw: Ausfahrt zeigt zur anderen Station
  for (const e of ends) {
    const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
    e.at = (x, z) => ({ x: e.x + x * c + z * s, z: e.z - x * s + z * c });
    e.loc = (x, z) => ({ x: (x - e.x) * c - (z - e.z) * s, z: (x - e.x) * s + (z - e.z) * c });
  }
  return { len, ux, uz, yaw: ends[0].yaw, yAt, masts, ends, at: (d, side = 0) => ({ x: P.gipfel.x + ux * d + uz * side, z: P.gipfel.z + uz * d - ux * side }) };
}

export function createGondel(env) {
  const { scene, camera, player, audio, glowTex, heightAt, playerBlockers, onThing, hooks } = env, plan = planGondel(), { len, ends, yAt } = plan;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const items = [];   // [Objekt, x, z, Radius]: nur in Sichtweite zeichnen
  const show = (o, x, z, r) => { scene.add(o); items.push([o, x, z, r]); return o; };

  // ---- Bauwerk: Stationen, Stützen, Seile ----
  const model = hasModel('gondel') ? instance('gondel') : null, glass = new Map();
  const part = (n) => {   // Teil des Modells als eigenes Objekt; Glas durchsichtig
    const o = model?.getObjectByName(n); if (!o) return null; const g = new THREE.Group(), c = o.clone(true); c.position.set(0, 0, 0); g.add(c);
    g.traverse((q) => { if (q.isMesh && q.material.name === 'glass') { let m = glass.get(q.material); if (!m) { m = q.material.clone(); Object.assign(m, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }); glass.set(q.material, m); } q.material = m; } });
    return g;
  };
  const kasten = (w, h, d, c, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); o.position.set(x, y, z); const g = new THREE.Group(); g.add(o); return g; };   // Rückfall ohne Modell
  const glow = (parent, x, y, z, s, o) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb050, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(x, y, z); sp.scale.set(s, s, 1); parent.add(sp); };
  // Lichtfleck der Deckslaterne nur auf dem Deck und dem Mittelsteig: als große Fläche läge er genau in Höhe des Kabinenbodens und flackerte dort
  const fleck = (() => { const S = 5.5, geos = [[-2.75, 2.75, -4.55, -1.76], [-0.64, 0.64, -1.76, 0.55]].map(([x0, x1, z0, z1]) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, DECK + 0.05, (z0 + z1) / 2), P = g.attributes.position, T = g.attributes.uv; for (let i = 0; i < P.count; i++) T.setXY(i, P.getX(i) / S + 0.5, (P.getZ(i) + 2.2) / S + 0.5); return g; }); return mergeGeometries(geos); })();
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
  const tafel = (text) => {
    const c = document.createElement('canvas'); c.width = 768; c.height = 176; const g = c.getContext('2d'); g.fillStyle = '#2a3a6e'; g.fillRect(0, 0, 768, 176); g.strokeStyle = '#ffe9b0'; g.lineWidth = 8; g.strokeRect(8, 8, 752, 160);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 84; do g.font = `bold ${px}px Georgia, serif`; while (g.measureText(text).width > 690 && (px -= 4) > 30); g.fillText(text, 384, 92);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t });
  };
  const raeder = [], rollen = [];                                      // was sich mit dem Seil dreht
  ends.forEach((e, i) => {
    const g = part(i ? 'station_tal' : 'station') || kasten(6.4, 0.3, 8, 0x8a5a34, 0, 0.15, -0.8); g.position.set(e.x, e.y, e.z); g.rotation.y = e.yaw; show(g, e.x, e.z, 9);
    const vorn = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.44), tafel('🚠 Schanzenbahn')); vorn.position.set(0, 5.98, 3.71); g.add(vorn);
    const hinten = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.5), tafel(i ? '🚠 Zum Gipfel' : '🚠 Zum Skisprung')); hinten.position.set(0, 5.18, -4.18); hinten.rotation.y = Math.PI; g.add(hinten);
    for (const z of [2.6, -0.9]) glow(g, 0, 3.48, z, 1.7, 0.34);
    glow(g, i ? 1.5 : -1.5, 1.75, -3.3, 1.5, 0.22);
    g.add(new THREE.Mesh(fleck, poolMat));
    const rad = part('seilrad'); if (rad) { rad.position.set(0, SEIL, RAD_Z); g.add(rad); raeder.push(rad); }
  });
  for (const m of plan.masts) { const g = part('stuetze_' + m.h) || kasten(0.6, m.h, 0.6, 0x98a1b5, 0, m.h / 2, 0); g.position.set(m.x, m.y, m.z); g.rotation.y = plan.yaw; show(g, m.x, m.z, 6); for (const s of [-1, 1]) glow(g, s * 0.95, m.h - 0.87, 0, 1.6, 0.3); playerBlockers.push({ x: m.x, z: m.z, r: 1.0 }); }
  {   // Tragseile: hinter der Scheibe eben auslaufend
    const geos = [], up = new THREE.Vector3(0, 1, 0), N = 64;
    for (const s of [-1, 1]) {
      const pts = [plan.at(-1.9, s * SPUR), ...Array.from({ length: N + 1 }, (_, i) => plan.at(len * i / N, s * SPUR)), plan.at(len + 1.9, s * SPUR)].map((p, i) => new THREE.Vector3(p.x, yAt(len * (i - 1) / N), p.z));
      for (let i = 1; i < pts.length; i++) { const d = pts[i].clone().sub(pts[i - 1]), l = d.length(); geos.push(new THREE.CylinderGeometry(0.032, 0.032, l + 0.02, 5, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(...pts[i].clone().add(pts[i - 1]).multiplyScalar(0.5).toArray())); }
    }
    for (const e of ends) { const N = 20; for (let i = 0; i < N; i++) { const [a, b] = [i, i + 1].map((k) => { const w = Math.PI * k / N, p = e.at(Math.cos(w) * SPUR, RAD_Z - Math.sin(w) * SPUR); return new THREE.Vector3(p.x, e.y + SEIL, p.z); }), d = b.clone().sub(a), l = d.length(); geos.push(new THREE.CylinderGeometry(0.032, 0.032, l + 0.01, 5, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(...a.add(b).multiplyScalar(0.5).toArray())); } }   // halb um das Seilrad herum
    const m = plan.at(len / 2); show(new THREE.Mesh(mergeGeometries(geos), lam(0x2c3242)), m.x, m.z, len / 2 + 3);
  }

  // ---- Kabinen: Laufwerk neigt sich mit dem Seil, Gehänge und Kabine pendeln um den Bolzen ----
  const PIN = 0.14, cabs = [-1, 1].map((side) => {
    const g = new THREE.Group(), swing = new THREE.Group(), lauf = part('laufwerk') || new THREE.Group(); swing.position.y = PIN; g.add(lauf, swing);
    for (const z of [-0.7, -0.26, 0.26, 0.7]) { const q = part('rolle'); if (q) { q.position.set(0, PIN, z); lauf.add(q); rollen.push(q); } }
    const add = (n, x = 0, y = 0, z = 0) => { const o = part(n); if (o) { o.position.set(x, y, z); swing.add(o); } return o; }, org = (n) => model?.getObjectByName(n)?.position || new THREE.Vector3();
    if (model) { add('gehaenge'); add('kabine', 0, -PIN); } else swing.add(kasten(1.9, 2.1, 2.6, 0xb3262c, 0, BODEN + 1.05 - PIN, 0));
    const doors = ['tuer_l', 'tuer_r'].map((n, i) => { const p = org(n), o = add(n, p.x, p.y - PIN, p.z); return o && { o, z: p.z, s: i ? -1 : 1 }; }).filter(Boolean);   // Blender -y = Spiel +z
    g.rotation.y = plan.yaw + (side > 0 ? Math.PI : 0); const lamp = new THREE.Group(); swing.add(lamp); glow(lamp, 0, -1.95 - PIN, 0, 2.6, 0.2);
    show(g, 0, 0, 4); return { side, g, swing, lauf, doors, lamp, item: items.at(-1) };
  });

  // ---- Zustand: 'steht' (Türen offen) → 'zu' → 'fahrt' → 'auf' ----
  const G = { phase: 'steht', d: 0, v: 0, to: len, door: 1, t: 0, a: 0, w: 0, rides: 0, trips: 0, me: null };   // d = Lage der Kabine A (Spur −1,7); B steht immer spiegelbildlich
  const atEnd = () => (G.d < len / 2 ? 0 : 1);                       // an dieser Station steht Kabine A
  function pose() {
    for (const c of cabs) {
      const d = c.side < 0 ? G.d : len - G.d, p = plan.at(d, c.side * SPUR), y = yAt(d), sl = Math.atan2(yAt(d + 0.6) - yAt(d - 0.6), 1.2) * (d < 0.6 || d > len - 0.6 ? 0.5 : 1);
      c.g.position.set(p.x, y, p.z); c.item[1] = p.x; c.item[2] = p.z;
      c.lauf.rotation.x = -c.side * -sl; c.swing.rotation.x = G.a * -c.side;
      for (const q of c.doors) q.o.position.z = q.z + q.s * 0.54 * G.door;
    }
    for (const r of raeder) r.rotation.y = G.d / SPUR;                 // Seilweg / Radradius: läuft an, bremst und kehrt um wie die Kabinen
    for (const r of rollen) r.rotation.x = G.d / ROLLE;
    sperren();
  }

  // Steht eine Kabine mit offenen Türen da, gelten nur ihre Wände und Bänke als Hindernis, sonst (fährt, schließt, leerer Platz) sperrt ein Kreis den ganzen Kabinenplatz
  const kreise = [], kreis = (e, s, x, z, r, wand) => { const p = e.at(x, z), c = { x: p.x, z: p.z, r }; kreise.push({ c, s, r, wand }); playerBlockers.push(c); }, seite = () => (G.d < len / 2 ? -1 : 1);   // auf dieser Seite steht in beiden Stationen die Kabine
  function sperren() { const da = G.phase === 'steht' ? seite() : 0; for (const k of kreise) k.c.r = (k.s === da) === k.wand ? k.r : 0; }
  const inCab = (x, z) => (G.phase !== 'steht' ? -1 : ends.findIndex((e) => { const p = e.loc(x, z), q = p.x * seite(); return q > 0.78 && q < 2.7 && Math.abs(p.z) < 1.3; }));   // in welcher Station steht man in der Kabine

  // ---- Mitfahren: me.mode 'wartet' (Kabine kommt erst) → 'ein' → 'sitzt' → 'aus' ----
  const _e = new THREE.Vector3(), S = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const cabOf = (end) => cabs[(end === 0) === (atEnd() === 0) ? 0 : 1];
  function eye(c) { c.g.updateMatrixWorld(true); return c.swing.localToWorld(_e.set(0.1, BODEN + 1.64 - PIN, 0)); }
  function walkPath(end, k, from, drin = false) {   // Weg zwischen Deck und Kabine: über den Mittelsteig, k 0 … 1
    if (drin) { const c = eye(cabOf(end)), t = S(k); return { x: from.x + (c.x - from.x) * t, y: from.y + (c.y - from.y) * t, z: from.z + (c.z - from.z) * t }; }   // steht schon in der Kabine
    const e = ends[end], c = eye(cabOf(end)), pts = [from, { ...e.at(0, -1.7), y: e.y + DECK + 1.64 }, { ...e.at(0, 0), y: e.y + DECK + 1.64 }, { x: c.x, y: c.y, z: c.z }], n = S(k) * 3, i = Math.min(2, Math.floor(n)), t = n - i, a = pts[i], b = pts[i + 1];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }
  const outAt = (end, gear) => { const e = ends[end], p = gear ? e.at(0, -5.6) : e.at(0, -4.25); return { ...p, y: gear ? heightAt(p.x, p.z) + 1.4 : e.y + DECK + 1.64 }; };
  function enter(end) {   // Knopf am Mittelsteig: einsteigen, sobald eine Kabine mit offenen Türen dasteht
    const p = { x: player.x, y: player.y, z: player.z };
    G.me = { from: end, to: 1 - end, mode: 'wartet', k: 0, p0: p, gear: hooks.gear() }; G.t = 0;
    if (G.phase !== 'steht') hooks.status('🚠 Die Gondel ist noch unterwegs – einen Augenblick.', 5); else goIn();
  }
  function goIn() {
    const m = G.me; m.drin = inCab(player.x, player.z) === m.from; m.mode = 'ein'; m.k = 0; m.cab = cabOf(m.from); G.rides++; audio?.pop?.();
    hooks.status((m.to ? '🚠 Hinüber zur Skisprungschanze!' : '🚠 Zurück zum Gipfel!') + ' Drüben steigst du von selbst aus. Umschauen geht.' + (G.rides >= 2 ? ' X überspringt die Fahrt.' : ''), 6);
    onThing?.('gondel-ride', { to: m.to ? 'schanze' : 'gipfel', kind: m.gear });
  }
  const zu = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);                // Blickrichtung von a nach b
  const raus = (m) => (m.to ? zu(outAt(1, m.gear), PLAETZE.gondel.blick) : ends[0].yaw);   // am Turmfuß zum Schild und Turm der Schanze, oben hinaus auf den Gipfel
  function leave() { const m = G.me, o = outAt(m.to, m.gear), yaw = raus(m); G.me = null; hooks.done({ x: o.x, z: o.z, yaw, end: m.to }); }
  function wende(yaw, dt) { const a = yaw - player.yaw, k = Math.min(1, dt * 2.6); player.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * k; player.pitch += (-0.04 - player.pitch) * k; }   // beim Ein- und Aussteigen dreht sich der Blick mit, dazwischen schaut man frei
  function escape() {   // wie beim Sessellift: ab der zweiten Fahrt überspringt X den Rest; wer noch wartet, tritt einfach zurück
    const m = G.me; if (!m) return;
    if (m.mode === 'wartet') { cancel(); return; }
    if (G.rides < 2) { hooks.status('Unterwegs steigt man nicht aus – drüben gehen die Türen auf. 🙂', 2.5); return; }
    if (m.mode !== 'aus') { G.d = m.cab === cabs[0] ? (m.to ? len : 0) : m.to ? 0 : len; G.phase = 'steht'; G.door = 1; G.v = G.a = G.w = G.t = 0; pose(); }
    leave();
  }
  function cancel() { const m = G.me; if (!m) return; const p = m.mode === 'wartet' ? { ...m.p0, yaw: player.yaw } : { ...outAt(m.from, m.gear), yaw: player.yaw }; G.me = null; hooks.done({ x: p.x, z: p.z, yaw: p.yaw, end: m.from, quiet: true }); }
  /** Abbruch von außen (Übersicht, Türchen): man steht wieder an der Station, von der man kam */
  const drop = () => { const m = G.me; if (!m) return null; G.me = null; return outAt(m.from, m.gear); };
  function view() {   // Kamera setzen (nach tick, sonst hinge sie ein Bild hinter der Kabine)
    const m = G.me; if (!m) return; let p = m.p0;
    if (m.mode === 'ein') p = walkPath(m.from, m.k, m.p0, m.drin); else if (m.mode === 'sitzt') p = eye(m.cab); else if (m.mode === 'aus') p = walkPath(m.to, 1 - m.k, outAt(m.to, m.gear));
    camera.position.set(p.x, p.y, p.z); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, 0); player.x = p.x; player.z = p.z; player.y = p.y;
  }
  function ride(inp, dt) {   // Tasten: wer wartet, tritt zurück; wer sitzt, dreht den Blick (Maus und Wischen gehen ohnehin)
    const m = G.me; if (m?.mode === 'wartet' && Math.max(Math.abs(inp.f), Math.abs(inp.s)) > 0.5) cancel(); else if (m?.mode === 'sitzt') player.yaw -= inp.s * 1.6 * dt;
  }

  let near = false;
  function tick(dt) {
    const cx = camera.position.x, cz = camera.position.z, far = scene.fog?.far ?? 115; let any = false;
    for (const [o, x, z, r] of items) { const v = Math.hypot(x - cx, z - cz) < far + r; if (o.visible !== v) o.visible = v; any ||= v; }
    if (!any && !G.me) { near = false; return; }                       // weit weg: alles steht
    near = true; const m = G.me; dt = Math.min(dt, 0.1);
    if (m?.mode === 'ein') { wende(zu(ends[m.from], ends[m.to]), dt); m.k = Math.min(1, m.k + dt / 2.2); if (m.k >= 1) m.mode = 'sitzt'; }
    else if (m?.mode === 'aus') { wende(raus(m), dt); m.k += dt / 2.2; if (m.k >= 1) { leave(); } }
    const v0 = G.v;
    if (G.phase === 'steht') {
      G.t += dt; if (m?.mode === 'wartet') goIn();
      const alone = ends.every((e) => { const p = e.loc(player.x, player.z); return Math.hypot(p.x, p.z + 0.3) > 3.2; });   // niemand am Einstieg oder in einer Kabine
      if (m?.mode === 'sitzt' || (!m && alone && G.t > PAUSE)) { G.phase = 'zu'; G.to = atEnd() ? 0 : len; audio?.pop?.(); }
    } else if (G.phase === 'zu') { G.door = Math.max(0, G.door - dt / TUER); if (!G.door) { G.phase = 'fahrt'; G.v = 0; if (m) audio?.whoosh?.(); } }
    else if (G.phase === 'fahrt') {
      const rest = Math.abs(G.to - G.d), dir = Math.sign(G.to - G.d), want = Math.min(m?.mode === 'wartet' ? 9 : VMAX, Math.sqrt(2 * ACC * rest));
      G.v = Math.max(0.12, G.v + Math.max(-1.6 * dt, Math.min(ACC * dt, want - G.v))); const d1 = G.d + dir * Math.min(rest, G.v * dt);
      for (const q of plan.masts) for (const [a, b] of [[G.d, d1], [len - G.d, len - d1]]) if ((a - q.d) * (b - q.d) < 0) { G.w += calm ? 0 : 0.035 * dir; if (m && Math.abs((m.cab === cabs[0] ? d1 : len - d1) - q.d) < 1) audio?.thud?.(); }   // es rumpelt über die Stütze
      G.d = d1; if (rest < 0.02) { G.d = G.to; G.v = 0; G.phase = 'auf'; G.trips++; if (m) audio?.thud?.(); }
    } else { G.door = Math.min(1, G.door + dt / TUER); if (G.door === 1) { G.phase = 'steht'; G.t = 0; if (m?.mode === 'sitzt') { m.mode = 'aus'; m.k = 0; } } }
    if (!calm) { const acc = dt > 0 ? (G.v - v0) / dt * Math.sign(G.to - G.d || 1) : 0; G.w += (-6 * G.a - 0.9 * G.w + acc * 0.12) * dt; G.a = Math.max(-0.07, Math.min(0.07, G.a + G.w * dt)); }
    for (const c of cabs) c.lamp.visible = m?.cab !== c;               // der Lichtschein säße sonst mitten im Bild
    pose();
  }

  // ---- Begehbar: Deck, Mittelsteig und die offene Kabine liegen 30 cm über dem Boden ----
  function lift(x, z) {
    for (const e of ends) {
      if (Math.hypot(x - e.x, z - e.z) > 7) continue; const p = e.loc(x, z); if (G.phase === 'steht') { const q = p.x * seite(); if (q > 0.4 && q < 2.66 && Math.abs(p.z) < (q < 0.78 ? 0.6 : 1.3)) return Math.max(0, e.y + DECK - heightAt(x, z)); }   // Tür und Kabinenboden
      const a = Math.min(3.25 - Math.abs(p.x), p.z + 4.6, -1.75 - p.z), b = Math.min(0.75 - Math.abs(p.x), p.z + 2.2, 3 - p.z), k = Math.max(a, b);
      if (k > 0) return Math.max(0, e.y + DECK - heightAt(x, z)) * Math.min(1, k / 0.3 + 0.2);
    }
    return 0;
  }
  ends.forEach((e, i) => {   // Pfosten, Geländer, Häuschen, die Kabinen selbst; unter dem Seil dort, wo man noch nicht unter der Kabine durchpasst
    const b = (x, z, r) => { const p = e.at(x, z); playerBlockers.push({ x: p.x, z: p.z, r }); }, hx = i ? 2.35 : -2.35;
    for (const x of [-3.05, 3.05]) for (const z of [-3.5, 3.5]) b(x, z, 0.4);
    for (const x of [-0.4, 0.4]) for (const z of [-3.85, -3.05]) b(hx + x, z, 0.72);
    for (const s of [-1, 1]) { for (let x = 1.1; x <= 3.1; x += 0.5) b(s * x, -1.75, 0.36); for (const z of [-0.95, 0, 0.95]) kreis(e, s, s * SPUR, z, 1.08, false);
      for (const [x, z, r] of [...[-0.8, -0.27, 0.27, 0.8].map((z) => [2.8, z, 0.42]), ...[0.95, 1.45, 1.95, 2.45].flatMap((x) => [[x, -1.06, 0.42], [x, 1.06, 0.42]]), [0.76, -0.88, 0.3], [0.76, 0.88, 0.3], ...[1.1, 1.7, 2.3].flatMap((x) => [[x, -1.4, 0.35], [x, 1.4, 0.35]])]) kreis(e, s, s * x, z, r, true); }
    for (let z = -2.2; z >= -4.4; z -= 0.55) b(i ? -3.2 : 3.2, z, 0.3);
    for (const x of [-0.45, 0, 0.45]) b(x, 3.0, 0.4);
    for (let d = 1.6; d < 40; d += 0.9) { const q = i ? len - d : d; let any = false; for (const s of [-1, 1]) { const p = plan.at(q, s * SPUR); if (yAt(q) + BODEN - 0.2 - heightAt(p.x, p.z) < 2.3) { playerBlockers.push({ x: p.x, z: p.z, r: 1.35 }); any = true; } } if (!any && d > 4) break; }
  });
  pose();
  return {
    plan, tick, view, ride, enter, escape, drop, lift,
    spots: ends.map((e) => e.at(0, -1.7)),                             // hier steht man vor dem Mittelsteig
    // Knopf: an der offenen Tür und in der Kabine; ist sie unterwegs, wartet man auf dem Mittelsteig. see = dorthin muss man schauen (drinnen egal wohin)
    knopf: (i) => { const da = G.phase === 'steht', p = ends[i].at(da ? seite() * 0.95 : 0, 0); return { x: p.x, z: p.z, r: da ? 1.7 : 1.5, see: inCab(player.x, player.z) === i ? player : p }; }, inCab,
    get near() { return near; }, get ansteht() { return G.me?.mode === 'wartet'; }, get canSkip() { return !!G.me && (G.rides >= 2 || G.me.mode === 'wartet'); },
    parts: items.map(([o]) => o),
    info: () => ({ phase: G.phase, d: G.d, v: G.v, len, door: G.door, swing: G.a, rides: G.rides, trips: G.trips, rad: raeder[0]?.rotation.y ?? 0, rolle: rollen[0]?.rotation.x ?? 0, seite: seite(), drin: inCab(player.x, player.z), mode: G.me?.mode || null, to: G.me ? G.me.to : null, near, cabs: cabs.map((c) => ({ x: c.g.position.x, y: c.g.position.y, z: c.g.position.z, visible: c.g.visible })), ends: ends.map((e, i) => ({ x: e.x, y: e.y, z: e.z, out: outAt(i), outSki: outAt(i, 'ski') })) }),
    set: (d) => { G.d = Math.max(0, Math.min(len, d)); if (d <= 0) G.to = 0; else if (d >= len) G.to = len; G.phase = 'fahrt'; G.door = 0; pose(); },   // Tests: Kabine A versetzen
  };
}
