// Ein Durchgang durch die Szene je Bild: three.js rechnet sonst jedes Mal die Lage aller Objekte neu (auch der unsichtbaren und nie bewegten) und läuft danach zum Einsammeln noch einmal über alle.
// Hier wird nur neu gerechnet, was sich seit dem letzten Bild geändert hat. Nebenbei entsteht die Liste dessen, was einzeln gezeichnet wird (heads); während des Zeichnens steht sie an Stelle der Szenenkinder.
// buendel.js und spritebatch.js lesen am Objekt ab, ob es sichtbar ist (rest.seen === frame()) und wann es sich zuletzt bewegt hat (rest.moved).
import * as THREE from 'three';

const O = THREE.Object3D.prototype, BASE = O.updateMatrixWorld, EMPTY = [];
const CALM = 120;   // wer sich so viele Bilder nicht gerührt hat, wird nur noch in jedem vierten angesehen: Losfahren fällt höchstens drei Bilder später auf, Sichtbarkeit und Mitbewegen gelten weiter sofort
const LAZY = 8;   // Unsichtbares nur in jedem achten Bild: reicht zum Antippen unsichtbarer Trefferflächen
O.rest = null;
// Letzte Lage je Objekt: Ort, Drehung, Größe. shortcut: Plätze entfernter Objekte bleiben belegt (80 Byte je Funke oder Schneeball), erst nach Hunderttausenden der Rede wert
let last = new Float64Array(10 * 12000), used = 0, F = 0, fresh = 0, root = null;   // root: Szene, durch die gerade gegangen wird
export const frame = () => F, freshAt = () => fresh;   // freshAt: Bild, in dem zuletzt etwas Neues in der Szene auftauchte

function enter(o) {
  if ((used + 1) * 10 > last.length) { const l = new Float64Array(last.length * 2); l.set(last); last = l; }
  fresh = F; return (o.rest = { i: 10 * used++, parent: null, stale: true, seen: -1, moved: -1, covered: false, draws: !!(o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight || o.isLOD) });
}

function visit(o, force, seen, covered, heads, mask) {
  const r = o.rest ?? enter(o);
  if (seen && !o.visible) { if (r.parent && (F + o.id) % LAZY) { r.stale = true; return; } seen = false; }
  if (!force && !r.stale && F - r.moved > CALM && (F + o.id) & 3) return below(o, r, false, seen, covered, heads, mask);
  const p = o.position, q = o.quaternion, s = o.scale, i = r.i, l = last;
  if (force || r.stale || r.parent !== o.parent || !o.matrixAutoUpdate || l[i] !== p.x || l[i + 1] !== p.y || l[i + 2] !== p.z || l[i + 3] !== q.x || l[i + 4] !== q.y || l[i + 5] !== q.z || l[i + 6] !== q.w || l[i + 7] !== s.x || l[i + 8] !== s.y || l[i + 9] !== s.z) {
    l[i] = p.x; l[i + 1] = p.y; l[i + 2] = p.z; l[i + 3] = q.x; l[i + 4] = q.y; l[i + 5] = q.z; l[i + 6] = q.w; l[i + 7] = s.x; l[i + 8] = s.y; l[i + 9] = s.z;
    if (o.updateMatrixWorld === BASE) { if (o.matrixAutoUpdate) o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); o.matrixWorldNeedsUpdate = false; }
    else { const kids = o.children; o.children = EMPTY; try { o.updateMatrixWorld(true); } finally { o.children = kids; } }   // Kamera und Ähnliches rechnen selbst mehr aus; die Kinder kommen gleich
    if (r.parent && r.parent !== o.parent) fresh = F;   // umgehängt, vielleicht aus einer anderen Szene (Schneemobil und Zug am Nordpol): neu einsortieren
    r.parent = o.parent; r.stale = false; r.moved = F; force = true;
  }
  below(o, r, force, seen, covered, heads, mask);
}
function below(o, r, force, seen, covered, heads, mask) {
  if (seen) {
    r.seen = F; r.covered = covered;
    if (!covered && o.inBundle !== root && (r.draws ? o.layers.mask & mask : o.renderOrder && o.isGroup)) { heads.push(o); covered = true; }   // zeichnet three.js samt seinen Kindern
  }
  const c = o.children; for (let k = 0; k < c.length; k++) visit(c[k], force, seen, covered, heads, mask);
}

const walks = new WeakMap();
/** Durchgang für eine Szene einrichten (einmal je Szene) */
export function walkOf(scene, camera) {
  let w = walks.get(scene); if (w) return w;
  const heads = []; let kids = null;
  scene.updateMatrixWorld = function (force) {
    if (force === true) return BASE.call(this, true);
    F++; root = scene; heads.length = 0; this.updateMatrix(); this.matrixWorld.copy(this.matrix);
    const c = this.children; for (let k = 0; k < c.length; k++) visit(c[k], false, this.visible, false, heads, camera.layers.mask);
  };
  walks.set(scene, (w = {
    heads,
    late(o) { heads.push(o); },   // nach dem Durchgang dazugekommen oder sichtbar geworden
    swap() { if (!kids) { kids = scene.children; scene.children = heads; } },
    restore() { if (kids) { scene.children = kids; kids = null; } },
  }));
  return w;
}
