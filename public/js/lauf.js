// Ein Durchgang durch die Szene je Bild: three.js rechnet sonst jedes Mal die Lage aller Objekte neu (auch der unsichtbaren und nie bewegten) und läuft danach zum Einsammeln noch einmal über alle.
// Hier wird nur neu gerechnet, was sich geändert hat, und ganze Zweige, in denen sich nichts tut, werden übersprungen. Nebenbei entsteht die Liste dessen, was einzeln gezeichnet wird (heads); während des Zeichnens steht sie an Stelle der Szenenkinder.
// spritebatch.js liest am Objekt ab, ob es sichtbar ist (rest.shown); buendel.js bekommt gemeldet, wer sich bewegt hat, erschienen oder verschwunden ist (note).
import * as THREE from 'three';

const O = THREE.Object3D.prototype, BASE = O.updateMatrixWorld, EMPTY = [];
// Ein Zweig, in dem sich so viele Bilder nichts Sichtbares gerührt hat, wird nur noch in jedem vierten angesehen, nach zehnmal so langem völligen Stillstand in jedem achten. Losfahren fällt dann etwas später auf; Ein- und Ausblenden, Dazukommen und Wegnehmen wecken ihn sofort, und in Reichweite des Spielers (NEAR) ruht nichts.
// Bewegung allein hält nicht wach, sondern erst, dass das Bewegte auch gezeichnet wird: das melden sicht.js, buendel.js und spritebatch.js mit stir(). So kosten die Tiere am Gletscher nichts, solange man im Dorf steht.
const CALM = 60, NEAR = 8;
const LAZY = 8;   // Unsichtbares nur in jedem achten Bild: reicht zum Antippen unsichtbarer Trefferflächen
// Letzte Lage je Objekt: Ort, Drehung, Größe. shortcut: Plätze entfernter Objekte bleiben belegt (80 Byte je Funke oder Schneeball), erst nach Hunderttausenden der Rede wert
let last = new Float64Array(10 * 12000), used = 0, F = 0, fresh = 0, root = null;   // root: Szene, durch die gerade gegangen wird
export const frame = () => F, freshAt = () => fresh;   // freshAt: Bild, in dem zuletzt etwas Neues in der Szene auftauchte

/** Der Zweig bis hinauf zur Szene wird im nächsten Bild wieder ganz angesehen (steht F schon da, dann auch darüber) */
export function wake(o) { for (; o; o = o.parent) { const r = o.rest; if (r) { if (r.quiet === F) return; r.quiet = F; } } }
/** o wird gerade gezeichnet, d Meter entfernt: bewegt es sich oder ist es ganz nah, muss es im nächsten Bild wieder dran sein */
export const stir = (o, d) => { if (o.rest && (d < NEAR || F - o.rest.moved < 12)) wake(o); };
/** Bis zu dieser Entfernung (m) soll jede Bewegung ruckfrei sein; beim Heranzoomen entsprechend weiter */
export const nearOf = (camera) => 42 * camera.projectionMatrix.elements[5];
/** Gebündeltes hat sich geändert: beim eigenen Bündel vormerken (o.inBundle, buendel.js) */
function note(o) { const e = o.inBundle; if (e && !e.dirty) { e.dirty = true; e.todo.push(e); } }

O.rest = null;
Object.defineProperty(O, 'visible', { configurable: true, get() { return this._visible; }, set(v) { if (v === this._visible) return; this._visible = v; if (this.rest) wake(this); } });
for (const k of ['add', 'attach']) { const f = O[k]; O[k] = function (...a) { f.apply(this, a); wake(this); return this; }; }
{ const f = O.remove; O.remove = function (...a) { f.apply(this, a); wake(this); for (const o of a) if (o && !o.parent && o.rest) { o.rest.stale = true; o.traverse((c) => { if (c.rest?.shown) { c.rest.shown = false; note(c); } }); } return this; }; }

function enter(o) {
  if ((used + 1) * 10 > last.length) { const l = new Float64Array(last.length * 2); l.set(last); last = l; }
  fresh = F; return (o.rest = { i: 10 * used++, parent: null, stale: true, shown: false, moved: -1, quiet: F, covered: false, heads: null, draws: !!(o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight || o.isLOD) });
}

/** seen: alles darüber ist sichtbar; covered: wird schon mit einem Kopf darüber gezeichnet; turn: der ruhende Zweig ist an der Reihe, also ganz durch. Ergebnis: Bild der letzten Änderung im Zweig */
function visit(o, force, seen, covered, heads, mask, turn) {
  const r = o.rest ?? enter(o), top = !turn; if (!o.visible) seen = false;
  if (top && r.parent === o.parent) {
    if (!seen && !r.shown) { if ((F + o.id) % LAZY) { if (force) r.stale = true; return 0; } turn = true; }
    else if (r.heads && !force && seen && r.shown && r.covered === covered && F - r.quiet > CALM) { if ((F + o.id) & (F - r.quiet > CALM * 10 ? 7 : 3)) { for (const h of r.heads) heads.push(h); return r.quiet; } turn = true; }
  }
  const p = o.position, q = o.quaternion, s = o.scale, i = r.i, l = last;
  if (force || r.stale || r.parent !== o.parent || !o.matrixAutoUpdate || l[i] !== p.x || l[i + 1] !== p.y || l[i + 2] !== p.z || l[i + 3] !== q.x || l[i + 4] !== q.y || l[i + 5] !== q.z || l[i + 6] !== q.w || l[i + 7] !== s.x || l[i + 8] !== s.y || l[i + 9] !== s.z) {
    l[i] = p.x; l[i + 1] = p.y; l[i + 2] = p.z; l[i + 3] = q.x; l[i + 4] = q.y; l[i + 5] = q.z; l[i + 6] = q.w; l[i + 7] = s.x; l[i + 8] = s.y; l[i + 9] = s.z;
    if (o.updateMatrixWorld === BASE) { if (o.matrixAutoUpdate) o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); o.matrixWorldNeedsUpdate = false; }
    else { const kids = o.children; o.children = EMPTY; try { o.updateMatrixWorld(true); } finally { o.children = kids; } }   // Kamera und Ähnliches rechnen selbst mehr aus; die Kinder kommen gleich
    r.parent = o.parent; r.stale = false; r.moved = F; force = true; note(o);
    if (seen && (r.draws ? !(o.isMesh && o.frustumCulled) && o.layers.mask & mask : o.updateMatrixWorld !== BASE)) r.quiet = F;   // Lichter, Kamera und was sonst nie auf Sichtbarkeit geprüft wird
    else if (seen && r.quiet < F - CALM * 2) r.quiet = F - CALM * 2;   // bewegt sich ungesehen: ruht, bleibt aber bei jedem vierten Bild
  }
  if (r.shown !== seen) { r.shown = seen; r.quiet = F; note(o); }
  if (seen && o.inBundle && o.inBundle.scene !== root) { o.inBundle.leave(); fresh = F; }   // aus einer anderen Szene gekommen (Schneemobil und Zug am Nordpol): dort austragen, hier neu einsortieren
  const from = heads.length; r.covered = covered;
  if (seen && !covered && !o.inBundle && (r.draws ? o.layers.mask & mask : o.renderOrder && o.isGroup)) { heads.push(o); covered = true; }   // zeichnet three.js samt seinen Kindern
  let quiet = r.quiet; const c = o.children; for (let k = 0; k < c.length; k++) { const n = visit(c[k], force, seen, covered, heads, mask, turn); if (n > quiet) quiet = n; }
  r.heads = top && seen && F - quiet > CALM ? (heads.length > from ? heads.slice(from) : EMPTY) : null;
  return (r.quiet = quiet);
}

const walks = new WeakMap();
/** Durchgang für eine Szene einrichten (einmal je Szene) */
export function walkOf(scene, camera) {
  let w = walks.get(scene); if (w) return w;
  const heads = []; let kids = null, mask = 0;
  scene.updateMatrixWorld = function (force) {
    if (force === true) return BASE.call(this, true);
    F++; root = scene; heads.length = 0; this.updateMatrix(); this.matrixWorld.copy(this.matrix);
    const c = this.children, m = camera.layers.mask, all = m !== mask; mask = m;   // andere Ebenen: gemerkte Köpfe gelten nicht mehr
    for (let k = 0; k < c.length; k++) visit(c[k], false, this.visible, false, heads, m, all);
  };
  walks.set(scene, (w = {
    heads,
    late(o) { heads.push(o); },   // nach dem Durchgang dazugekommen oder sichtbar geworden
    swap() { if (!kids) { kids = scene.children; scene.children = heads; } },
    restore() { if (kids) { scene.children = kids; kids = null; } },
  }));
  return w;
}
