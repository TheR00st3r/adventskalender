// Sternschanze draußen im Umland: Rampe, dahinter eine Tanne und über deren Spitze einer der goldenen Sterne. Nur mit Schwung vom Schneemobil zu holen.
// Den Flug rechnet die Sprungphysik der Kuppen in world.js (crestHop); hier gibt es nur Platzsuche (ohne rng()), Bau und Absprung.
import * as THREE from 'three';
import { tierGeo, tierSnow } from './geom.js';

const LEN = 5, W = 3.8, H = 1.5, TREE_AT = 7, TREE_H = 3, STAR_H = 4;   // Meter; TREE_AT ab der Absprungkante
const VY = 0.5, VY_MAX = 7.5, V_MIN = 3;                                 // Abflug nach oben aus dem Tempo
const RUN = 20, LAND = 30;                                               // Anlauf und Auslauf, die frei sein müssen

export function createStarJump({ scene, heightAt, clear, solidAt, trees, waves, avoid, blockers }) {
  // freie, möglichst ebene Gerade suchen; kürzerer Anlauf nur, wenn sonst nichts passt
  const lane = (x, z, dx, dz, run, land) => {
    const y = heightAt(x, z); let bumps = 0;
    for (let al = -run; al <= LEN + land; al += 1.5) for (const ac of [-1.8, 0, 1.8]) {
      const px = x + dx * al - dz * ac, pz = z + dz * al + dx * ac, d = Math.abs(heightAt(px, pz) - y);
      if (Math.hypot(px, pz) > 94 || d > 1.6 || solidAt(px, pz) || waves.some((w) => Math.hypot(w.x - px, w.z - pz) < w.R) || trees.some((t) => Math.hypot(t.x - px, t.z - pz) < (t.r || 0) + 0.8)) return null;
      bumps += d;
    }
    return bumps;
  };
  let site = null;
  for (const [run, land] of [[RUN, LAND], [14, 24]]) {
    let best = 1e9;
    for (let x = -80; x <= 80; x += 3) for (let z = -80; z <= 80; z += 3) {
      const r = Math.hypot(x, z); if (r < 48 || r > 84 || Math.hypot(x - avoid.x, z - avoid.z) < 30 || !clear(x, z, 3.5)) continue;
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8, dx = Math.cos(a), dz = Math.sin(a), tx = x + dx * (LEN + TREE_AT), tz = z + dz * (LEN + TREE_AT);
        const near = Math.abs(r - 58) * 0.3; if (near >= best || !clear(tx, tz, 1.5)) continue;
        const bumps = lane(x, z, dx, dz, run, land); if (bumps === null) continue;
        const s = near + bumps * 0.15; if (s < best) { best = s; site = { x, z, dx, dz }; }
      }
    }
    if (site) break;
  }
  if (!site) { console.warn('Sternschanze: kein freier Platz'); return null; }
  const { x: OX, z: OZ, dx, dz } = site;
  const P = (al, ac) => [OX + dx * al - dz * ac, OZ + dz * al + dx * ac];
  const local = (x, z) => ({ al: (x - OX) * dx + (z - OZ) * dz, ac: -(x - OX) * dz + (z - OZ) * dx });

  const grp = new THREE.Group(); scene.add(grp);
  const lam = (c, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: e, side: THREE.DoubleSide });
  { // Keil aus Schnee mit Seiten und Rückwand, orange Streifen an der Kante
    const pos = [], idx = [], v = (al, ac, up) => { const [x, z] = P(al, ac); pos.push(x, heightAt(x, z) + up, z); return pos.length / 3 - 1; };
    const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d), N = 10;
    for (let i = 0; i < N; i++) {
      const a0 = i / N * LEN, a1 = (i + 1) / N * LEN, h0 = H * a0 / LEN, h1 = H * a1 / LEN;
      quad(v(a0, -W / 2, h0 + 0.03), v(a0, W / 2, h0 + 0.03), v(a1, W / 2, h1 + 0.03), v(a1, -W / 2, h1 + 0.03));
      for (const s of [-1, 1]) quad(v(a0, s * W / 2, -0.3), v(a1, s * W / 2, -0.3), v(a1, s * W / 2, h1), v(a0, s * W / 2, h0));
    }
    quad(v(LEN, -W / 2, -0.3), v(LEN, W / 2, -0.3), v(LEN, W / 2, H), v(LEN, -W / 2, H));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    grp.add(new THREE.Mesh(g, lam(0xe6eeff, 0x2a3860)));
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, W), lam(0xff8a1a, 0x7a3000)), [lx, lz] = P(LEN - 0.1, 0);
    lip.position.set(lx, heightAt(lx, lz) + H + 0.02, lz); lip.rotation.y = Math.atan2(-dz, dx); grp.add(lip);
    for (const s of [-1, 1]) {   // Fähnchen an der Kante und zwei Reihen Richtung Anlauf
      for (const al of [LEN, -3, -8, -13]) {
        const [x, z] = P(al, s * (W / 2 + 0.35)), y = heightAt(x, z), h = al === LEN ? H + 0.9 : 0.9;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, h, 6), lam(0xf4f4f8)); pole.position.set(x, y + h / 2, z); grp.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.28), new THREE.MeshBasicMaterial({ color: 0xffd24a, side: THREE.DoubleSide })); flag.position.set(x + dx * 0.22, y + h - 0.14, z + dz * 0.22); flag.rotation.y = Math.atan2(-dz, dx); grp.add(flag);
      }
    }
  }
  { // die Tanne darunter, verschneit
    const [x, z] = P(LEN + TREE_AT, 0), tree = new THREE.Group(); tree.position.set(x, heightAt(x, z), z); grp.add(tree);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.7, 8), lam(0x4a2f1c)); trunk.position.y = 0.35; tree.add(trunk);
    [[1.1, 1.3, 0.5], [0.85, 1.15, 1.2], [0.6, 1.05, 1.95]].forEach(([r, h, y], i) => {
      const c = new THREE.Mesh(tierGeo(r, h, 9), lam(0x1f5a3a, 0x0a2016)); c.position.y = y + h / 2; c.rotation.y = i * 2.1; tree.add(c);
      const cap = new THREE.Mesh(tierSnow(r, h, 9, i), lam(0xf0f5ff, 0x28324e)); cap.position.copy(c.position); cap.rotation.y = c.rotation.y; tree.add(cap);
    });
  }
  const [tx, tz] = P(LEN + TREE_AT, 0);
  const blk = { x: tx, z: tz, r: 0.65 }; blockers.push(blk);

  return {
    site: { x: OX, z: OZ, dx, dz, len: LEN, h: H, treeH: TREE_H, tree: { x: tx, z: tz } },
    star: { x: tx, z: tz, y: heightAt(tx, tz) + STAR_H },
    // je Bild fürs gefahrene Mobil (m), b = Bodenhöhe darunter
    hop(m, b) {
      const { al, ac } = local(m.x, m.z), on = al >= 0 && al < LEN && Math.abs(ac) < W / 2;
      blk.r = m.lift > TREE_H - 1.2 ? 0 : 0.65;   // hoch genug: über die Tanne hinweg
      m.ramp = on && !m.crest ? Math.atan(H / LEN) : 0;
      let ev = null;
      if (!m.crest) {
        if (on) m.lift = H * al / LEN;
        else if (m.jal < LEN && al >= LEN && al < LEN + 3 && Math.abs(ac) < W / 2 + 0.4 && m.lift > 0.6 && m.v > V_MIN) {
          m.crest = m.air = true; m.vy = Math.min(VY_MAX, m.v * VY); m.cy = b + m.lift; m.airT = 0; m.maxL = m.lift; m.x0 = m.x; m.z0 = m.z; m.v0 = m.v; m.vy0 = m.vy; m.y0 = m.maxY = m.cy; ev = { take: m.v };
        }
      }
      m.jal = al;
      return ev;
    },
  };
}
