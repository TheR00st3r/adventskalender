// Sternschanze draußen im Umland: Rampe, dahinter eine Tanne und über deren Spitze einer der goldenen Sterne. Nur mit Schwung vom Schneemobil zu holen.
// Den Flug rechnet die Sprungphysik der Kuppen in world.js (crestHop); hier gibt es nur Bau und Absprung (Platz in plaetze.js).
import * as THREE from 'three';
import { tierGeo, tierSnow } from './geom.js';

const FLANK = 1.1, LEN = 5, W = 3.8, H = 1.5, TREE_AT = 7, TREE_H = 3, STAR_H = 4;   // Meter; TREE_AT ab der Absprungkante
const VY = 0.5, VY_MAX = 7.5, V_MIN = 3;                                 // Abflug nach oben aus dem Tempo
const RUN = 20, LAND = 30;                                               // Anlauf und Auslauf, die frei sein müssen

export function createStarJump({ scene, heightAt, site, blockers }) {   // site: fester Platz (plaetze.js)
  const { x: OX, z: OZ, dx, dz } = site;
  const P = (al, ac) => [OX + dx * al - dz * ac, OZ + dz * al + dx * ac];
  const local = (x, z) => ({ al: (x - OX) * dx + (z - OZ) * dz, ac: -(x - OX) * dz + (z - OZ) * dx });

  const grp = new THREE.Group(); scene.add(grp);
  const lam = (c, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: e, side: THREE.DoubleSide });
  { // Keil aus Schnee mit runden Flanken, die weich im Boden auslaufen (gefahren wird nur auf der ebenen Breite W)
    const pos = [], idx = [], N = 12;
    const v = (al, ac, up) => { const [x, z] = P(al, ac); pos.push(x, heightAt(x, z) + up, z); return pos.length / 3 - 1; };
    const acs = [], M = 7;   // Querschnitt: Flanke, ebene Fahrfläche, Flanke
    for (let j = 0; j < M; j++) acs.push(-W / 2 - FLANK * (1 - j / M));
    for (let j = 0; j <= 4; j++) acs.push(-W / 2 + W * j / 4);
    for (let j = 1; j <= M; j++) acs.push(W / 2 + FLANK * j / M);
    const top = (al, ac) => { const t = Math.max(0, Math.abs(ac) - W / 2) / FLANK; return H * al / LEN * (0.5 + 0.5 * Math.cos(Math.PI * t)) + 0.03 - 0.12 * t; };
    const grid = (vert) => { const at = pos.length / 3, K = acs.length; for (let i = 0; i <= (vert ? 1 : N); i++) for (const ac of acs) vert ? v(LEN, ac, i ? top(LEN, ac) : -0.3) : v(i / N * LEN, ac, top(i / N * LEN, ac));
      for (let i = 0; i < (vert ? 1 : N); i++) for (let j = 0; j < K - 1; j++) { const p = at + i * K + j, q = p + K; idx.push(p, p + 1, q + 1, p, q + 1, q); } };
    grid(false); grid(true);   // Rückwand mit eigenen Punkten: die Absprungkante bleibt scharf
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    grp.add(new THREE.Mesh(g, lam(0xe6eeff, 0x2a3860)));
    for (const s of [-1, 1]) {   // Fähnchen an der Kante und zwei Reihen Richtung Anlauf
      for (const al of [LEN, -3, -8, -13]) {
        const [x, z] = P(al, s * (W / 2 + (al === LEN ? 0.35 : FLANK + 0.2))), y = heightAt(x, z), h = al === LEN ? H + 0.9 : 0.9;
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
