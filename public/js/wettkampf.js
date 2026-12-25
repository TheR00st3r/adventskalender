// Wettkampf: Gegner, die mit dem Können wachsen, und die Schattenfahrt (der eigene beste Lauf fährt durchscheinend mit).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- Gegnerstufen ----------
export const LEVELS = 5;
export const levelOf = (o) => Math.max(1, Math.min(LEVELS, o?.level | 0 || 1));
// Sieg: eine Stufe höher. Zwei Niederlagen hintereinander: eine Stufe tiefer. Schreibt level/lost in das Speicherobjekt des Spiels, Rückgabe -1, 0 oder 1
export function rate(o, won) {
  const was = levelOf(o); o.lost = won ? 0 : (o.lost | 0) + 1; o.level = won ? was + 1 : was;
  if (o.lost >= 2) { o.lost = 0; o.level = was - 1; }
  o.level = levelOf({ level: Math.max(1, o.level) }); return o.level - was;
}

// ---------- Schattenfahrt: localStorage „geister“ = { strecke: { t: Gesamtzeit, p: [x, y, z, …] alle STEP Sekunden, s: [Zwischenzeiten] } } ----------
const STEP = 0.2, MAX_T = 180, KEY = 'geister';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } };
export const delta = (d) => (d == null ? '' : ' · ' + (d < 0.05 ? '🟢 ' : '🔴 ') + (d < 0 ? '−' : '+') + Math.abs(d).toFixed(1).replace('.', ',') + ' s');

export function createGhost(scene, camera) {
  const g = new THREE.Group(); g.visible = false; g.userData.dyn = true; scene.add(g);
  const mat = new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0, depthWrite: false });
  const m = new THREE.Mesh(mergeGeometries([   // Zipfelmützengestalt auf Kufen
    new THREE.ConeGeometry(0.36, 1.0, 14).translate(0, 0.72, 0), new THREE.SphereGeometry(0.24, 14, 10).translate(0, 1.32, 0), new THREE.ConeGeometry(0.22, 0.42, 12).translate(0, 1.66, 0), new THREE.SphereGeometry(0.08, 8, 6).translate(0, 1.9, 0),
    ...[-0.2, 0.2].map((x) => new THREE.BoxGeometry(0.1, 0.06, 1.7).translate(x, 0.08, 0))].map((q) => q.toNonIndexed())), mat);
  m.userData.dyn = true; g.add(m);
  let key = null, rec = null, old = null;
  function place(t) {
    const i = t / STEP | 0, p = old?.p, a = i * 3, b = a + 3; if (!p || b + 2 >= p.length) { g.visible = false; return; }
    const k = t / STEP - i, at = (o) => p[a + o] + (p[b + o] - p[a + o]) * k, dx = p[b] - p[a], dz = p[b + 2] - p[a + 2];
    g.position.set(at(0), at(1), at(2)); if (dx * dx + dz * dz > 1e-4) g.rotation.y = Math.atan2(dx, dz);
    const d = g.position.distanceTo(camera.position); mat.opacity = 0.42 * Math.max(0, Math.min(1, (d - 1.6) / 3.5)); g.visible = mat.opacity > 0.01;   // dicht vor den Augen stört er nur
  }
  return {
    begin(k = null) { rec = { p: [], s: [] }; this.use(k); g.visible = false; },
    use(k) { key = k; old = k ? read()[k] : null; },   // Strecke steht manchmal erst unterwegs fest (Abzweig am Hang)
    step(t, x, y, z) { if (!rec) return; while (rec.p.length / 3 <= t / STEP && t < MAX_T) rec.p.push(...[x, y, z].map((v) => Math.round(v * 100) / 100)); place(t); },
    split(t) { if (!rec) return null; const i = rec.s.push(Math.round(t * 100) / 100) - 1, o = old?.s?.[i]; return o == null ? null : t - o; },
    end(t) { if (rec && key && t < MAX_T && !(old?.t <= t)) try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [key]: { t, ...rec } })); } catch { /* Speicher voll: dann eben ohne Schatten */ } this.drop(); },
    drop() { rec = null; g.visible = false; },
    info: () => ({ key, on: g.visible, x: g.position.x, z: g.position.z, saved: old ? { t: old.t, n: old.p.length / 3, s: old.s.length } : null }),
  };
}
