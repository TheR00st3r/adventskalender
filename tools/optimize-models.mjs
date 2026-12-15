// Verschlankt public/models/*.glb nachträglich: entfernt UV-Koordinaten, wenn das Modell keine Textur hat (alles ist Vertexfarbe),
// räumt Ungenutztes auf und komprimiert verlustfrei mit Meshopt (Methode FILTER: keine Quantisierung, Positionen bleiben Float32,
// weil mergeStatic Geometrie klont und transformiert). Geladen wird mit MeshoptDecoder in public/js/models.js.
// Aufruf: node tools/optimize-models.mjs [name ...]   (ohne Namen: alle). Idempotent; nach jedem Blender-Export erneut ausführen.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const dir = path.join(import.meta.dirname, '..', 'public', 'models');
const only = process.argv.slice(2);
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
let before = 0, after = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.glb') && (!only.length || only.includes(x.slice(0, -4))))) {
  const file = path.join(dir, f), doc = await io.read(file), root = doc.getRoot();
  const textured = root.listMaterials().some((m) => m.getBaseColorTexture() || m.getEmissiveTexture() || m.getNormalTexture());
  if (!textured) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) for (const s of p.listSemantics().filter((k) => k.startsWith('TEXCOORD'))) p.setAttribute(s, null);
  await doc.transform(prune({ keepLeaves: true }), reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const b = fs.statSync(file).size; await io.write(file, doc); const a = fs.statSync(file).size;
  before += b; after += a; console.log(f.padEnd(18), (b / 1024 | 0) + ' KB ->', (a / 1024 | 0) + ' KB');
}
console.log('gesamt', (before / 1048576).toFixed(1), 'MB ->', (after / 1048576).toFixed(1), 'MB');
