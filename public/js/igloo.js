// Iglu zum Selberbauen und Hineingehen.
// Bauphase: Auf dem Platz liegen Umrisse von 14 Schneeblöcken in drei Ringen, die sich zur Kuppel hin verengen. Jeder Tipp („Schneeblöcke stechen“)
// setzt den nächsten Block. Solange nicht fertig, ist das fertige Iglu (Kuppel, Eingangstunnel, Lichtschein) unsichtbar und der Platz gesperrt.
// Ist die Kuppel zu, ist das Iglu fertig: Der Tunnel ist begehbar, drinnen duckt man sich unter die Kuppel (Augenhöhe sinkt) und läuft im kleinen Raum
// zwischen Sofa, Ofen und Tannenbaum umher. Der alte „Blick hinein“ (Peek) bleibt für das fertige Iglu als Knopf am Eingang bestehen.
// Die Welt baut Kuppel, Tunnel und Innenraum wie bisher; hier wird nur geschaltet. Stand: localStorage "igloo" (JSON { blocks }).
import * as THREE from 'three';

export const BLOCKS = 14;
const KEY = 'igloo';

// Umriss der Blöcke: [Radius, Höhe, Winkel von der Tür (+z) aus, Breite, Höhe des Blocks]
function layout() {
  const out = [], push = (r, y, th, w, h) => out.push({ r, y, th, w, h });
  const ring = (n, r, y, gap, w, h) => { const span = Math.PI * 2 - 2 * gap; for (let i = 0; i < n; i++) push(r, y, gap + (i + 0.5) * span / n, w, h); };
  ring(7, 2.0, 0.24, 0.45, 1.35, 0.46);   // unterer Ring mit Lücke für den Eingang
  ring(5, 1.6, 0.66, 0.8, 1.35, 0.42);
  push(0.9, 1.1, Math.PI - 0.9, 1.3, 0.4); push(0.9, 1.1, Math.PI + 0.9, 1.3, 0.4);   // Deckel: zwei Blöcke oben
  return out;
}

export function loadBlocks(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try { const j = JSON.parse(storage?.getItem(KEY) || 'null'); if (j && Number.isInteger(j.blocks)) return Math.min(BLOCKS, Math.max(0, j.blocks)); } catch { /* egal */ }
  return 0;
}
export function saveBlocks(n, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) { try { storage?.setItem(KEY, JSON.stringify({ blocks: n })); } catch { /* egal */ } }

// Kollision in Iglu-Koordinaten (lx quer, lz zur Tür hin); gibt die korrigierte Stelle zurück oder null, wenn alles passt
export function iglooPush(lx, lz) {
  const ax = Math.abs(lx), sx = lx < 0 ? -1 : 1, r = Math.hypot(lx, lz);
  if (ax < 0.62 && lz > 1.5 && lz < 3.25) return ax > 0.5 ? { lx: sx * 0.5, lz } : null;   // Tunnel: schmal
  if (ax < 1.3 && lz > 1.9 && lz < 3.25) return ax > 0.62 && (1.3 - ax) < (3.25 - lz) ? { lx: sx * 1.3, lz } : { lx, lz: 3.25 };   // Tunnelwände von außen
  if (r > 1.75 && r < 2.12) { const k = 1.75 / r; return { lx: lx * k, lz: lz * k }; }   // drinnen an der Wand
  if (r >= 2.12 && r < 2.5) { const k = 2.5 / r; return { lx: lx * k, lz: lz * k }; }    // draußen an der Wand
  return null;
}
// Möbel im Innenraum (Iglu-Koordinaten): Ofen, Sofa, Tisch, Tannenbaum
const FURN = [[-0.92, -1.3, 0.55], [1.12, -0.95, 0.62], [0.12, -0.95, 0.4], [-1.55, -0.35, 0.38]];

export function createIgloo({ igl, interior, thing, blocker, getPlayer, puff, audio, onThing, startPeek, isPeeking }) {
  const shell = igl.children.filter((c) => c !== interior);   // Kuppel, Tunnel, Lichtschein: erst bei fertigem Bau sichtbar
  igl.updateMatrixWorld(true);
  const dir = igl.getWorldDirection(new THREE.Vector3()), dx = dir.x, dz = dir.z, ix = igl.position.x, iz = igl.position.z;
  const toLocal = (x, z) => { const rx = x - ix, rz = z - iz; return { lx: rx * dz - rz * dx, lz: rx * dx + rz * dz }; };
  const toWorld = (lx, lz) => ({ x: ix + lx * dz + lz * dx, z: iz - lx * dx + lz * dz });

  let n = loadBlocks(), told = false;
  const built = () => n >= BLOCKS;
  const L = layout(), site = new THREE.Group(); igl.add(site);
  const solidMat = [new THREE.MeshLambertMaterial({ color: 0xf2f7ff }), new THREE.MeshLambertMaterial({ color: 0xdbe7fb })];
  const ghostMat = new THREE.LineBasicMaterial({ color: 0x8fb4e6, transparent: true, opacity: 0.85 }), nextMat = new THREE.LineBasicMaterial({ color: 0xffe08a });
  const parts = L.map((b, i) => {
    const g = new THREE.BoxGeometry(b.w, b.h, 0.55), at = new THREE.Vector3(Math.sin(b.th) * b.r, b.y, Math.cos(b.th) * b.r);
    const solid = new THREE.Mesh(g, solidMat[i % 2]); solid.position.copy(at); solid.rotation.y = b.th; site.add(solid);
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(g), ghostMat); ghost.position.copy(at); ghost.rotation.y = b.th; site.add(ghost);
    return { solid, ghost, pop: 1 };
  });
  const apply = () => {
    const done = built();
    parts.forEach((p, i) => { p.solid.visible = i < n && !done; p.ghost.visible = i >= n; p.ghost.material = i === n ? nextMat : ghostMat; });
    shell.forEach((o) => { o.visible = done; });
    if (blocker) blocker.gone = done;   // Fertig: die Kreiskollision weicht der Kollision mit Tunnel und Innenraum (collide)
    thing.label = done ? '🏠 In das Iglu schauen' : '🧱 Schneeblöcke stechen (' + n + '/' + BLOCKS + ')';
  };
  thing.action = () => {
    if (built()) { startPeek(); return; }
    const p = parts[n], w = new THREE.Vector3(); p.solid.getWorldPosition(w);
    n++; saveBlocks(n); p.pop = 0; apply(); puff(w, 8); audio?.step?.(0.6);
    onThing?.('igloo-block', { n, of: BLOCKS });
    if (built()) { puff(new THREE.Vector3(ix, 1.6, iz), 16); onThing?.('igloo-built'); }
  };
  apply();

  const ctl = { dip: 0, inside: false, built,
    // Spieler (player.x/z) aus Wand, Tunnelwänden und Möbeln schieben; nur beim fertigen Iglu und in der Nähe
    collide() {
      const player = getPlayer();
      if (!built() || Math.hypot(player.x - ix, player.z - iz) > 4.2) return;
      let { lx, lz } = toLocal(player.x, player.z);
      const q = iglooPush(lx, lz); if (q) { lx = q.lx; lz = q.lz; }
      if (Math.hypot(lx, lz) < 1.95) for (const [fx, fz, fr] of FURN) { const ox = lx - fx, oz = lz - fz, d = Math.hypot(ox, oz); if (d < fr && d > 0.001) { lx = fx + ox / d * fr; lz = fz + oz / d * fr; } }
      const w = toWorld(lx, lz); player.x = w.x; player.z = w.z;
    },
    tick(dt) {
      const player = getPlayer();
      for (const p of parts) if (p.pop < 1) { p.pop = Math.min(1, p.pop + dt * 5); p.solid.scale.setScalar(0.6 + 0.4 * (1 - Math.pow(1 - p.pop, 3))); }
      let near = false, inRoom = false;
      if (built() && Math.hypot(player.x - ix, player.z - iz) < 4.2) {
        const { lx, lz } = toLocal(player.x, player.z), r = Math.hypot(lx, lz);
        inRoom = r < 2.1 || (Math.abs(lx) < 0.62 && lz > 1.5 && lz < 2.7);   // drinnen: Augenhöhe unter die Kuppel
        near = inRoom || (Math.abs(lx) < 0.7 && lz > 1.5 && lz < 3.5);       // am Tunnelmund brennt schon das Licht
      }
      if (!isPeeking()) interior.visible = near;
      ctl.dip += ((inRoom ? 0.75 : 0) - ctl.dip) * Math.min(1, dt * 6);
      if (inRoom && !told) { told = true; onThing?.('igloo'); }   // Album/Hinweis: einmal je Besuch
      ctl.inside = inRoom;
    } };
  return ctl;
}
