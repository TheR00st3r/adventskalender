// Fernformen: dieselbe Form mit einem Bruchteil der Dreiecke, für Festes, das weit weg steht. Rechnet in einem eigenen Thread (buendel.js schickt die Formen her), damit das Bild nicht stockt.

const SHADE = 5;   // niedriger: Schneedächer schattieren sichtbar anders

/** S: MeshoptSimplifier. index, attrs { Name: { array, itemSize, normalized } }, err: erlaubte Abweichung im Maß der Form.
 *  Liefert { index, attrs } im selben Format, nur mit den Ecken, die noch gebraucht werden; null = lohnt nicht. */
export function coarse(S, { index, attrs, err }) {
  const { position, ...rest } = attrs, n = position.array.length / position.itemSize, names = Object.keys(rest), W = names.reduce((s, k) => s + rest[k].itemSize, 0);
  const scale = (a) => (a.normalized ? 1 / ({ Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[a.array.constructor.name] ?? 1) : 1);
  const P = Float32Array.from(position.array), p = scale(position), A = new Float32Array(n * W); if (p !== 1) for (let i = 0; i < P.length; i++) P[i] *= p;
  let at = 0; for (const k of names) { const a = rest[k], s = a.itemSize, f = scale(a); for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) A[i * W + at + j] = a.array[i * s + j] * f; at += s; }
  // Permissive: auch über harte Kanten und Farbgrenzen hinweg. Die Gewichte halten sie, wo es auffiele: Ein Fünftel Unterschied in Normale oder Farbe zählt so viel wie err
  const weight = names.flatMap((k) => Array(rest[k].itemSize).fill(err * (k === 'normal' || k === 'color' ? SHADE : 0.7)));
  const [out] = S.simplifyWithAttributes(Uint32Array.from(index), P, 3, A, W, weight, null, 0, err, ['ErrorAbsolute', 'Permissive']);
  if (!out.length || out.length > index.length * 0.6) return null;
  const to = new Map(), idx = out.map((v) => { let k = to.get(v); if (k === undefined) to.set(v, (k = to.size)); return k; }), res = {};
  for (const k in attrs) { const { array, itemSize: s, normalized } = attrs[k], o = new array.constructor(to.size * s); for (const [v, i] of to) for (let j = 0; j < s; j++) o[i * s + j] = array[v * s + j]; res[k] = { array: o, itemSize: s, normalized }; }
  return { index: idx, attrs: res };
}

if (typeof WorkerGlobalScope !== 'undefined') {
  const ready = import('/vendor/three/examples/jsm/libs/meshopt_simplifier.module.js').then(async ({ MeshoptSimplifier: S }) => { await S.ready; return S; });
  onmessage = async ({ data }) => { let r = null; try { r = coarse(await ready, data); } catch { /* dann bleibt es bei der vollen Form */ } postMessage({ id: data.id, r }, r ? [r.index.buffer, ...Object.values(r.attrs).map((a) => a.array.buffer)] : []); };
}
