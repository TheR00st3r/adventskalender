// Gleisgeometrie des PolarXpress (reine Mathematik, ohne three.js): ein geschlossener Streckenzug aus Geraden und Bögen.
// Aufbau wie im Straßenbau: ein Vieleck aus Eckpunkten, jede Ecke mit einem Kreisbogen (Radius R) ausgerundet.
// So bleiben die Geraden zwischen den Ecken exakt gerade (Bahnhof, Viadukt, Tunnel) und der Zug schließt sich ohne Lücke.
// Laufweg s in Metern ab dem ersten Geradenstück; Richtung (hx, hz) normiert; links = (hz, -hx) (wie das Modell: +Z vorn, +X links).

export function buildPath(V) {
  const n = V.length, segs = [], corners = [];
  for (let i = 0; i < n; i++) {
    const a = V[(i + n - 1) % n], v = V[i], b = V[(i + 1) % n];
    let d1x = v.x - a.x, d1z = v.z - a.z, d2x = b.x - v.x, d2z = b.z - v.z; const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    const cr = d1x * d2z - d1z * d2x, dt = d1x * d2x + d1z * d2z, D = Math.atan2(cr, dt), sg = Math.sign(cr) || 1, T = v.R * Math.tan(Math.abs(D) / 2);
    const p1 = { x: v.x - d1x * T, z: v.z - d1z * T }, p2 = { x: v.x + d2x * T, z: v.z + d2z * T };
    const cx = p1.x + sg * -d1z * v.R, cz = p1.z + sg * d1x * v.R;
    corners.push({ p1, p2, cx, cz, R: v.R, sg, D: Math.abs(D), a0: Math.atan2(p1.z - cz, p1.x - cx), T, l1, l2 });
  }
  let s = 0, minStraight = Infinity;
  for (let i = 0; i < n; i++) {
    const c = corners[i], nx = corners[(i + 1) % n], dx = nx.p1.x - c.p2.x, dz = nx.p1.z - c.p2.z, L = Math.hypot(dx, dz);
    if ((dx * (V[(i + 1) % n].x - V[i].x) + dz * (V[(i + 1) % n].z - V[i].z)) < 0) minStraight = Math.min(minStraight, -L); else minStraight = Math.min(minStraight, L);
    segs.push({ k: 'L', s0: s, len: L, x0: c.p2.x, z0: c.p2.z, hx: dx / (L || 1), hz: dz / (L || 1), i }); s += L;
    const A = nx.R * nx.D;
    segs.push({ k: 'A', s0: s, len: A, cx: nx.cx, cz: nx.cz, R: nx.R, sg: nx.sg, a0: nx.a0, i: (i + 1) % n }); s += A;
  }
  const len = s;
  const wrap = (q) => ((q % len) + len) % len;
  const segAt = (q) => { let lo = 0, hi = segs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].s0 <= q) lo = m; else hi = m - 1; } return segs[lo]; };
  function at(q, out = {}) {
    q = wrap(q); const g = segAt(q), t = q - g.s0;
    if (g.k === 'L') { out.x = g.x0 + g.hx * t; out.z = g.z0 + g.hz * t; out.hx = g.hx; out.hz = g.hz; out.k = 0; }
    else { const a = g.a0 + g.sg * t / g.R, ca = Math.cos(a), sa = Math.sin(a); out.x = g.cx + ca * g.R; out.z = g.cz + sa * g.R; out.hx = -sa * g.sg; out.hz = ca * g.sg; out.k = g.sg / g.R; }
    return out;
  }
  // nächster Punkt auf der Strecke: s, Abstand d, seitlicher Versatz q (positiv = links der Fahrtrichtung)
  function nearest(x, z) {
    let best = { d: Infinity, s: 0, q: 0 };
    for (const g of segs) {
      let s1, px, pz;
      if (g.k === 'L') { const t = Math.max(0, Math.min(g.len, (x - g.x0) * g.hx + (z - g.z0) * g.hz)); px = g.x0 + g.hx * t; pz = g.z0 + g.hz * t; s1 = g.s0 + t; }
      else {
        const TAU = Math.PI * 2, sw = g.len / g.R; let a = ((((Math.atan2(z - g.cz, x - g.cx) - g.a0) * g.sg) % TAU) + TAU) % TAU;   // Winkel ab Bogenanfang in Fahrtrichtung, 0..2π
        if (a > sw) a = a - sw < TAU - a ? sw : 0;
        const aa = g.a0 + g.sg * a; px = g.cx + Math.cos(aa) * g.R; pz = g.cz + Math.sin(aa) * g.R; s1 = g.s0 + a * g.R;
      }
      const d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { d, s: s1, px, pz };
    }
    const p = at(best.s); best.q = (x - p.x) * p.hz - (z - p.z) * p.hx; return best;
  }
  return { len, segs, corners, at, nearest, wrap, minStraight };
}
