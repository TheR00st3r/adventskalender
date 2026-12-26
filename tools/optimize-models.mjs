// Verschlankt public/models/*.glb nachträglich: entfernt UV-Koordinaten, wenn das Modell keine Textur hat (alles ist Vertexfarbe),
// räumt Ungenutztes auf und komprimiert verlustfrei mit Meshopt (Methode FILTER: keine Quantisierung, Positionen bleiben Float32,
// weil mergeStatic Geometrie klont und transformiert). Geladen wird mit MeshoptDecoder in public/js/models.js.
// Dazu fallen Dreiecke weg, deren Fehlen man nicht sieht (thin). Ein Modell wird nur einmal ausgedünnt (Vermerk 'thin' im Asset), der nächste Export wieder.
// Aufruf: node tools/optimize-models.mjs [name ...]   (ohne Namen: alle). Idempotent; nach jedem Blender-Export erneut ausführen.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, prune, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const dir = path.join(import.meta.dirname, '..', 'public', 'models');
const only = process.argv.slice(2);
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const KEEP = new Set(['houseroof']);   // groß im Bild, bekäme Schattenkeile (siehe houseroof.py)
const ERR = 0.002, REL = 0.01, WORTH = 0.85;   // Abweichung höchstens 2 mm und 1 % der Stückgröße; bringt das keine 15 % (Gebäude aus Kanthölzern), bleibt das Modell, wie es ist
/** Zusammenhängende Stücke (über gleiche Orte, nicht nur gleiche Punkte) als Listen von Eckpunkt-Nummern. */
function pieces(P, I) {
  const at = new Map(), up = Array.from({ length: P.length / 3 }, (_, i) => { const k = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2]; if (!at.has(k)) at.set(k, i); return at.get(k); });
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, out = new Map();
  for (let t = 0; t < I.length; t += 3) { up[find(I[t + 1])] = find(I[t]); up[find(I[t + 2])] = find(I[t]); }
  for (let t = 0; t < I.length; t += 3) { const r = find(I[t]); if (!out.has(r)) out.set(r, []); out.get(r).push(I[t], I[t + 1], I[t + 2]); }
  return [...out.values()];
}
const box = (P, I) => { const b = [9e9, 9e9, 9e9, 9e9, 9e9, 9e9]; for (const i of I) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i * 3 + k]); b[k + 3] = Math.min(b[k + 3], -P[i * 3 + k]); } return b; };
function thinPiece(P, A, I) {
  const ids = [...new Set(I)], to = new Map(ids.map((v, i) => [v, i])), p = new Float32Array(ids.flatMap((v) => [...P.subarray(v * 3, v * 3 + 3)])), a = new Float32Array(ids.flatMap((v) => [...A.subarray(v * 7, v * 7 + 7)])), size = MeshoptSimplifier.getScale(p, 3), err = Math.min(ERR / size, REL);
  // Gewicht je Merkmal in Metern: ein Knick zählt wie 6 cm, eine Farbkante wie 25 cm Formfehler (weniger: Fellstreifen verwischen, Rundungen werden kantig)
  const [q] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I.map((v) => to.get(v))), p, 3, a, 7, [0.06, 0.06, 0.06, 0.25, 0.25, 0.25, 0.25].map((w) => w / size), null, 0, err), out = [...q].map((v) => ids[v]);
  const was = box(P, I), now = box(P, out);   // meshopt wiegt Fehler nach Fläche: dünne Spitzen (Zweige, Krallen) verschwänden sonst ganz
  return out.length && was.every((v, k) => Math.abs(v - now[k]) <= err * size * 1.5) ? out : I;
}
function thin(root) {
  const extras = root.getAsset().extras ??= {}; if (extras.thin) return;
  let was = 0, now = 0; const plan = [];
  for (const p of new Set(root.listMeshes().flatMap((m) => m.listPrimitives()))) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), col = p.getAttribute('COLOR_0'), I = p.getIndices(); if (!I || !nor || p.listTargets().length || p.getAttribute('JOINTS_0')) continue;
    const n = pos.getCount(), P = new Float32Array(pos.getArray()), A = new Float32Array(n * 7), e = [];
    for (let i = 0; i < n; i++) { nor.getElement(i, e); A.set(e.slice(0, 3), i * 7); if (col) { col.getElement(i, e); A.set(e.slice(0, 4), i * 7 + 3); } }
    const out = pieces(P, I.getArray()).flatMap((s) => thinPiece(P, A, s)); was += I.getCount(); now += out.length; plan.push([p, out]);
  }
  if (now > was * WORTH) return;
  // Teile können sich Indizes teilen: jedes bekommt eigene, compactPrimitive wirft danach die unbenutzten Punkte weg
  for (const [p, out] of plan) { p.setIndices(p.getIndices().clone().setArray(new (p.getAttribute('POSITION').getCount() > 65535 ? Uint32Array : Uint16Array)(out))); compactPrimitive(p); }
  extras.thin = 1; return Math.round(now / was * 100);
}
let before = 0, after = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.glb') && (!only.length || only.includes(x.slice(0, -4))))) {
  const file = path.join(dir, f), doc = await io.read(file), root = doc.getRoot();
  const textured = root.listMaterials().some((m) => m.getBaseColorTexture() || m.getEmissiveTexture() || m.getNormalTexture());
  if (!textured) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) for (const s of p.listSemantics().filter((k) => k.startsWith('TEXCOORD'))) p.setAttribute(s, null);
  const left = KEEP.has(f.slice(0, -4)) ? 0 : thin(root);
  await doc.transform(prune({ keepLeaves: true }), reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const b = fs.statSync(file).size; await io.write(file, doc); const a = fs.statSync(file).size;
  before += b; after += a; console.log(f.padEnd(18), (b / 1024 | 0) + ' KB ->', (a / 1024 | 0) + ' KB', left ? `(${left} % der Dreiecke)` : '');
}
console.log('gesamt', (before / 1048576).toFixed(1), 'MB ->', (after / 1048576).toFixed(1), 'MB');
