// Aktionen reagieren auf den Blick: Etwas wird nur angeboten, wenn man nah genug ist UND es anschaut.
// me: { x, z, yaw, pitch } im selben Koordinatensystem wie das Ziel (Dorf, Raum oder Zugwagen).

const diff = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Wertung, wie genau man (x, z) anschaut (kleiner = besser), oder null, wenn gar nicht.
 *  w: halbe Breite des Ziels in Metern · up: höchster Blickwinkel nach oben · held: das gerade angebotene Ziel (bleibt etwas länger). */
export function lookScore(me, x, z, { w = 0.7, up = 0.9, held = false } = {}) {
  const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
  if (me.pitch > up || me.pitch < (d < 1.3 ? -1.35 : -1.0)) return null;   // Blick in den Himmel oder auf die Füße
  if (d < 0.4) return d * 0.08;   // man steht darauf
  const a = Math.abs(diff(me.yaw - Math.atan2(-dx, -dz))), lim = Math.max(0.45, Math.min(1.0, Math.atan2(w, d) + 0.2)) + (held ? 0.1 : 0);
  return a > lim ? null : a + d * 0.08 - (held ? 0.08 : 0);
}

/** Aus [Wert, x, z, w] das am genauesten angeschaute wählen (oder null). Einträge mit Wert null/undefined fallen weg. */
export function pickLooked(me, list, current = null) {
  let best = null, bs = Infinity;
  for (const [value, x, z, w] of list) {
    if (!value) continue;
    const s = lookScore(me, x, z, { w, held: value === current });
    if (s !== null && s < bs) { bs = s; best = value; }
  }
  return best;
}
