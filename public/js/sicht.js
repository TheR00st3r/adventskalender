// Nicht zeichnen, was man nicht sieht: Meshes, die ganz im Nebel stecken oder nur wenige Pixel groß wären.
// Hängt sich in den Sichtbarkeitstest von three.js (Mesh.intersectsFrustum), schaltet also nichts um und gilt je Bild neu, auch für Bewegtes und für Schattenwürfe.
// Wirkt nur zwischen startCull() und endCull(); Meshes mit frustumCulled = false und Sprites bleiben außen vor.
import * as THREE from 'three';
import { stir } from './lauf.js';

const s = new THREE.Sphere(), at = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3();
let on = false, far = Infinity, min = 0, speck = 0;
/** scene, camera: was gleich gezeichnet wird; small = kleinster Radius als Anteil der halben Bildhöhe */
export function startCull(scene, camera, small) {
  camera.updateMatrixWorld(); at.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(dir);
  far = scene.fog?.far ?? Infinity; min = small / camera.projectionMatrix.elements[5]; speck = 0.01 / camera.projectionMatrix.elements[5]; on = true;
}
export const endCull = () => { on = false; };

/** Nebel wie im Shader (fog_vertex in detail.js): Blicktiefe mal 1,1 am Boden bis 0,7 ab 45 m Höhe. Gerechnet mit dem nächsten und höchsten Punkt der Hüllkugel, also nie zu früh. */
export const fogged = (depth, r, y, fogFar) => (depth - r) * (1.1 - 0.4 * THREE.MathUtils.smoothstep(y + r, 0, 45)) > fogFar;

/** Kugel (Weltmaß) steckt im Nebel oder ist zu klein; verändert s nicht */
export function hidden(s, m) {
  if (!on) return false;
  const d = s.center.distanceTo(at);
  if (s.radius < d * min && !(m.isMeshBasicMaterial && Math.max(m.color.r, m.color.g, m.color.b) > 1)) return true;   // Leuchtendes bleibt: sein Schein ist größer als es selbst
  // Gelände, Wald und alles, was in den Himmel ragt, bleibt: davor steht es auch ganz im Nebel noch als Silhouette (Pünktchen unter 1 % der halben Bildhöhe nicht)
  return m.fog && s.radius < 12 && d - s.radius > far * 0.9 && (s.center.y + s.radius - at.y < d * 0.08 || s.radius < d * speck) && fogged(v.subVectors(s.center, at).dot(dir), s.radius, s.center.y, far);
}

const base = THREE.Mesh.prototype.intersectsFrustum;
THREE.Mesh.prototype.intersectsFrustum = function (frustum) {
  if (on && this.inBundle) return false;   // zeichnet buendel.js
  if (!base.call(this, frustum)) return false;
  if (!this.parent) return true;   // Vollbildfläche der Nachbearbeitung: gehört zu keiner Szene und liegt im Ursprung, vom Nordpol aus 3 km weit weg
  s.copy(this.boundingSphere ?? this.geometry.boundingSphere).applyMatrix4(this.matrixWorld);
  if (on && hidden(s, Array.isArray(this.material) ? this.material[0] : this.material)) return false;
  stir(this, s.center.distanceTo(at) - s.radius); return true;
};
