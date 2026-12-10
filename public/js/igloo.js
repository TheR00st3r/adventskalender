// Zweites Iglu zum Selberbauen und Hineingehen (das ursprüngliche Iglu am Dorf bleibt unverändert, siehe world.js "iglooPeek").
// Bauphase: Auf dem Platz liegen Umrisse von 14 Schneeblöcken in drei Ringen, die sich zur Kuppel hin verengen. Jeder Tipp („Schneeblöcke stechen“)
// setzt den nächsten Block. Ist die Kuppel zu, erscheinen Kuppel, Eingangstunnel und Innenraum (Schneebank, Thermoskanne, Laterne).
// Fertig: Der Tunnel ist begehbar, drinnen duckt man sich unter die Kuppel (Augenhöhe sinkt) und läuft im kleinen Raum umher.
// Alles ist in sich geschlossen (eigene Meshes, keine Abhängigkeit vom Peek-Iglu). Stand: localStorage "igloo2".
import * as THREE from 'three';

export const BLOCKS = 14;
const KEY = 'igloo2', SAVE_VERSION = 1;

// Umriss der Blöcke: [Radius, Höhe, Winkel von der Tür (+z) aus, Breite, Höhe des Blocks]
function layout() {
  const out = [], push = (r, y, th, w, h) => out.push({ r, y, th, w, h });
  const ring = (n, r, y, gap, w, h) => { const span = Math.PI * 2 - 2 * gap; for (let i = 0; i < n; i++) push(r, y, gap + (i + 0.5) * span / n, w, h); };
  ring(7, 2.0, 0.24, 0.45, 1.35, 0.46);   // unterer Ring mit Lücke für den Eingang
  ring(5, 1.6, 0.66, 0.8, 1.35, 0.42);
  push(0.9, 1.1, Math.PI - 0.9, 1.3, 0.4); push(0.9, 1.1, Math.PI + 0.9, 1.3, 0.4);   // Deckel: zwei Blöcke oben
  return out;
}

const store = () => (typeof localStorage !== 'undefined' ? localStorage : null);
export function loadBlocks(storage = store()) {
  try {
    const data = JSON.parse(storage?.getItem(KEY) || 'null');
    if (data && Number.isInteger(data.blocks)) {
      const blocks = Math.min(BLOCKS, Math.max(0, data.blocks));
      if (data.version === SAVE_VERSION) return blocks;
      const migrated = blocks === BLOCKS ? 0 : blocks;
      saveBlocks(migrated, storage);
      return migrated;
    }
  } catch { /* egal */ }
  return 0;
}
export function saveBlocks(n, storage = store()) { try { storage?.setItem(KEY, JSON.stringify({ blocks: n, version: SAVE_VERSION })); } catch { /* egal */ } }

// Kollision in Iglu-Koordinaten (lx quer, lz zur Tür hin); gibt die korrigierte Stelle zurück oder null, wenn alles passt
export function iglooPush(lx, lz) {
  const ax = Math.abs(lx), sx = lx < 0 ? -1 : 1, r = Math.hypot(lx, lz);
  if (ax < 0.62 && lz > 1.5 && lz < 3.25) return ax > 0.5 ? { lx: sx * 0.5, lz } : null;   // Tunnel: schmal
  if (ax < 1.3 && lz > 1.9 && lz < 3.25) return ax > 0.62 && (1.3 - ax) < (3.25 - lz) ? { lx: sx * 1.3, lz } : { lx, lz: 3.25 };   // Tunnelwände von außen
  if (r > 1.75 && r < 2.12) { const k = 1.75 / r; return { lx: lx * k, lz: lz * k }; }   // drinnen an der Wand
  if (r >= 2.12 && r < 2.5) { const k = 2.5 / r; return { lx: lx * k, lz: lz * k }; }    // draußen an der Wand
  return null;
}
// Möbel im Innenraum (Iglu-Koordinaten): Schneebank hinten links, Thermoskanne auf dem Schneetisch
const FURN = [[-0.85, -0.85, 0.6], [0.55, -0.95, 0.35]];

// Platz für das zweite Iglu: flache, freie Stelle, weit weg von allem (free(x, z, margin) prüft Wege, Pisten, Gleis, Markt, Kirche, Schanze ...),
// mindestens minFrom Meter vom ersten Iglu; es werden keine Bäume entfernt. Die Tür zeigt zum Dorf. Ohne rng(), fester Ablauf.
export function planIgloo({ free, trees = [], ground, from = null, minFrom = 25 }) {
  let best = null;
  for (let pass = 0; pass < 3 && !best; pass++) for (let x = -88; x <= 88; x += 2) for (let z = -88; z <= 88; z += 2) {
    const r = Math.hypot(x, z); if (r < 30 || r > 82) continue;
    if (from && Math.hypot(x - from.x, z - from.z) < minFrom) continue;
    const y = ground(x, z); let lo = y, hi = y;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, h = ground(x + Math.cos(a) * 4.3, z + Math.sin(a) * 4.3); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > [0.08, 0.12, 0.16][pass]) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + (pass ? 4.2 : 5.2))) continue;
    const fx = -x / r, fz = -z / r;   // Tür zum Dorf
    const s = Math.abs(r - 50) * 0.12 + (hi - lo) * 12; if (best && s >= best.s) continue;
    if (!free(x, z, [4.2, 2.4, 0.2][pass])) continue;
    if (![4.3, 6.0].every((k) => free(x + fx * k, z + fz * k, [1, 0.5, 0.1][pass]) && trees.every((t) => Math.hypot(t.x - x - fx * k, t.z - z - fz * k) > t.r + 0.8))) continue;
    best = { s, x, z, y: (lo + hi) / 2, rot: Math.atan2(fx, fz) };
  }
  return best;
}

function brickTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#e8f1ff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(120,150,200,.55)'; ctx.lineWidth = 3;
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    for (let col = 0; col <= 8; col++) {
      const x = col * 32 + (row % 2 ? 16 : 0);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 16); ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 1);
  return texture;
}

// Kuppel (flache Halbkugel) mit Türloch vorn (+z); DoubleSide, damit man von innen nicht ins Leere schaut
function domeGeo() {
  const g = new THREE.SphereGeometry(2.0, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.8, 1);
  const pos = g.attributes.position, idx = g.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { cx += pos.getX(idx[i + k]); cy += pos.getY(idx[i + k]); cz += pos.getZ(idx[i + k]); }
    cx /= 3; cy /= 3; cz /= 3;
    if (cz > 0.4 && (cx / 0.66) ** 2 + (cy / 0.95) ** 2 < 1) continue;   // Türbogen
    keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  g.setIndex(keep); g.computeVertexNormals(); return g;
}

// site: { x, z, y, rot }; ground: Höhenfunktion; things/blockers: die Listen der Welt; getPlayer: () => player
export function createIgloo({ scene, site, things, blockers, getPlayer, puff, audio, onThing, glowTex }) {
  const ix = site.x, iz = site.z, root = new THREE.Group(); root.position.set(ix, site.y, iz); root.rotation.y = site.rot; scene.add(root);
  const dx = Math.sin(site.rot), dz = Math.cos(site.rot);   // Richtung der Tür (+z lokal) in Weltkoordinaten
  const toLocal = (x, z) => { const rx = x - ix, rz = z - iz; return { lx: rx * dz - rz * dx, lz: rx * dx + rz * dz }; };
  const toWorld = (lx, lz) => ({ x: ix + lx * dz + lz * dx, z: iz - lx * dx + lz * dz });

  let n = loadBlocks(), told = false;
  const built = () => n >= BLOCKS;
  const bricks = brickTexture();
  const snow = new THREE.MeshLambertMaterial({ color: 0xffffff, map: bricks, side: THREE.DoubleSide });
  const shell = new THREE.Group(); root.add(shell);   // fertiges Iglu: Kuppel, Tunnel, Innenraum
  const dome = new THREE.Mesh(domeGeo(), snow); shell.add(dome);
  const tunnelMat = snow.clone(); tunnelMat.map = bricks.clone(); tunnelMat.map.repeat.set(1, 0.5); tunnelMat.map.needsUpdate = true;
  const halfTunnel = (radius, z0, z1, material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, z1 - z0, 24, 1, true, Math.PI / 2, Math.PI), material);
    mesh.rotation.x = Math.PI / 2; mesh.position.z = (z0 + z1) / 2; shell.add(mesh);
  };
  halfTunnel(1.0, 1.55, 3.22, tunnelMat);
  halfTunnel(0.61, 1.55, 3.22, tunnelMat);
  for (const x of [-0.71, 0.71]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 1.67), snow);
    wall.position.set(x, 0.325, 2.385); shell.add(wall);
  }
  for (let i = 0; i < 9; i++) {
    const a0 = i / 9 * Math.PI + 0.008, a1 = (i + 1) / 9 * Math.PI - 0.008;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 1.0, a0, a1, false);
    shape.absarc(0, 0, 0.61, a1, a0, true);
    const block = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 }), snow);
    block.position.z = 3.04; shell.add(block);
  }
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24), new THREE.MeshLambertMaterial({ color: 0xcfdcf0 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.03; shell.add(floor);
  // Innenraum: Schneebank, Schneetisch mit Thermoskanne, Laterne
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.55), new THREE.MeshLambertMaterial({ color: 0xe4edfb })); bench.position.set(-0.85, 0.21, -0.85); bench.rotation.y = 0.7; shell.add(bench);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.5, 12), new THREE.MeshLambertMaterial({ color: 0xe4edfb })); table.position.set(0.55, 0.25, -0.95); shell.add(table);
  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), new THREE.MeshLambertMaterial({ color: 0xc8352b })); thermos.position.set(0.55, 0.65, -0.95); shell.add(thermos);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd98a })); lamp.position.set(0.1, 1.15, -0.4); shell.add(lamp);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0x555555 })); cord.position.set(0.1, 1.45, -0.4); shell.add(cord);
  let glow = null; if (glowTex) { glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: typeof glowTex === 'function' ? glowTex() : glowTex, color: 0xffc46a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(1.6); glow.position.copy(lamp.position); shell.add(glow); }

  const L = layout(), bl = new THREE.Group(); root.add(bl);
  const solidMat = [new THREE.MeshLambertMaterial({ color: 0xf2f7ff }), new THREE.MeshLambertMaterial({ color: 0xdbe7fb })];
  const ghostMat = new THREE.LineBasicMaterial({ color: 0x8fb4e6, transparent: true, opacity: 0.85 }), nextMat = new THREE.LineBasicMaterial({ color: 0xffe08a });
  const parts = L.map((b, i) => {
    const g = new THREE.BoxGeometry(b.w, b.h, 0.55), at = new THREE.Vector3(Math.sin(b.th) * b.r, b.y, Math.cos(b.th) * b.r);
    const solid = new THREE.Mesh(g, solidMat[i % 2]); solid.position.copy(at); solid.rotation.y = b.th; bl.add(solid);
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(g), ghostMat); ghost.position.copy(at); ghost.rotation.y = b.th; bl.add(ghost);
    return { solid, ghost, pop: 1 };
  });

  // Sperrkreis um die Baustelle (wie bei Häusern); fertig weicht er der Kollision mit Tunnel und Innenraum (collide)
  const blocker = { x: ix, z: iz, r: 2.5 }; blockers.push(blocker);
  const fx = ix + dx * 4.3, fz = iz + dz * 4.3;
  const thing = { x: fx, z: fz, see: { x: ix, z: iz }, w: 2.5, r: 3.2, label: '', action: () => act() }; things.push(thing);
  const apply = () => {
    const done = built();
    parts.forEach((p, i) => { p.solid.visible = i < n && !done; p.ghost.visible = i >= n; p.ghost.material = i === n ? nextMat : ghostMat; });
    shell.visible = done; blocker.gone = done; thing.gone = done;
    thing.label = '🧱 Schneeblöcke stechen (' + n + '/' + BLOCKS + ')';
  };
  function act() {
    if (built()) return;
    const p = parts[n], w = new THREE.Vector3(); p.solid.getWorldPosition(w);
    n++; saveBlocks(n); p.pop = 0; apply(); puff?.(w, 8); audio?.step?.(0.6);
    onThing?.('igloo2-block', { n, of: BLOCKS });
    if (built()) { puff?.(new THREE.Vector3(ix, site.y + 1.6, iz), 16); onThing?.('igloo2-built'); }
  }
  apply();

  const ctl = { x: ix, z: iz, dip: 0, inside: false, built, blocks: () => n, thing,
    // Spieler (player.x/z) aus Wand, Tunnelwänden und Möbeln schieben; nur beim fertigen Iglu und in der Nähe
    collide() {
      const player = getPlayer();
      if (!built() || Math.hypot(player.x - ix, player.z - iz) > 4.2) return;
      let { lx, lz } = toLocal(player.x, player.z);
      const q = iglooPush(lx, lz); if (q) { lx = q.lx; lz = q.lz; }
      if (Math.hypot(lx, lz) < 1.95) for (const [ux, uz, ur] of FURN) { const ox = lx - ux, oz = lz - uz, d = Math.hypot(ox, oz); if (d < ur && d > 0.001) { lx = ux + ox / d * ur; lz = uz + oz / d * ur; } }
      const w = toWorld(lx, lz); player.x = w.x; player.z = w.z;
    },
    tick(dt) {
      const player = getPlayer();
      for (const p of parts) if (p.pop < 1) { p.pop = Math.min(1, p.pop + dt * 5); p.solid.scale.setScalar(0.6 + 0.4 * (1 - Math.pow(1 - p.pop, 3))); }
      let inRoom = false;
      if (built() && Math.hypot(player.x - ix, player.z - iz) < 4.2) {
        const { lx, lz } = toLocal(player.x, player.z), r = Math.hypot(lx, lz);
        inRoom = r < 2.1 || (Math.abs(lx) < 0.62 && lz > 1.5 && lz < 2.7);   // drinnen: Augenhöhe unter die Kuppel
      }
      ctl.dip += ((inRoom ? 0.75 : 0) - ctl.dip) * Math.min(1, dt * 6);
      if (inRoom && !told) { told = true; onThing?.('igloo2'); }   // einmal je Besuch
      ctl.inside = inRoom;
    } };
  return ctl;
}
