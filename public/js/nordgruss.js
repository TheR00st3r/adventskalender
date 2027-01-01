// Grüße aus dem Norden im Dorf: Trixi schwebt funkelnd vorbei, Balbos Tatzenspuren führen zu einem Zettel, Grantelbart schlägt eine
// mürrische Nachricht an. Die Texte stehen in gruesse.js. Immer nur ein Gruß auf einmal, der Reihe nach: Wer ein paar Tage nicht da war,
// verpasst nichts. Gemerkt wird, wie viele gelesen sind (localStorage 'npgruss', beim Server als Zähler 'npgruss').
import * as THREE from 'three';
import { winter } from './schneelicht.js';
import { snowBox } from './geom.js';
import { powder } from './detail.js';
import { GREETINGS, SENDER } from './gruesse.js';
import { elfKit } from './npcast.js';

const R = 16.9;                                   // mittlerer Ringweg: dort kommt man überall gut hin
const ANGLES = [2.4, 5.5, 0.9, 3.7, 1.7, 4.6, 0.2, 3.0, 5.0, 1.2];
const NEXT_AFTER = 25;                            // Sekunden bis zum nächsten, wenn noch weitere warten

export function createGreetings(env) {
  const { scene, things, player, camera, say, audio, heightAt, ringOff, free, glowTex, onThing, mode, seen } = env;
  const rd = () => { try { return JSON.parse(localStorage.getItem('npgruss') || 'null')?.n | 0; } catch { return 0; } };
  const wr = () => { try { localStorage.setItem('npgruss', JSON.stringify({ n })); } catch { /* egal */ } };
  let n = Math.min(GREETINGS.length, Math.max(rd(), seen | 0)), upTo = 0, cur = null, leaving = null, wait = 0, told = -1, clock = 0;
  const thing = { x: 1e6, z: 1e6, r: 2.7, w: 1.2, label: '', action: () => read() };
  things.push(thing);

  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const glow = (color, opacity, s) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); o.scale.setScalar(s); return o; };
  const at = (a) => { const r = R + ringOff(R, a); return { x: Math.cos(a) * r, z: Math.sin(a) * r }; };
  const due = () => n < GREETINGS.length && upTo >= GREETINGS[n].day;

  // Platz auf dem Ringweg suchen, an dem nichts steht (bei Spuren auch auf dem Stück davor)
  function findSpot(i, trail) {
    const base = ANGLES[i % ANGLES.length];
    for (let k = 0; k < 90; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.07, p = at(a);
      if (!free(p.x, p.z, 1.0)) continue;
      if (trail && ![0.12, 0.24, 0.36, 0.48].every((d) => { const q = at(a - d); return free(q.x, q.z, 0.25); })) continue;
      return { a, ...p };
    }
    return { a: base, ...at(base) };
  }

  function envelope(seal, paper = 0xfbf4e2) {
    const g = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.31, 0.025), lam(paper, { emissive: new THREE.Color(paper).multiplyScalar(0.42) })); g.add(body);
    const ink = new THREE.MeshBasicMaterial({ color: 0x9a8a6a });
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.008, 0.03), ink); l.position.set(s * 0.115, 0.075, 0); l.rotation.z = -s * 0.56; g.add(l); }
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 14), lam(seal, { emissive: new THREE.Color(seal).multiplyScalar(0.4) })); w.rotation.x = Math.PI / 2; g.add(w);
    return g;
  }
  // Abdrücke im Schnee von hinten bis zum Fundort
  function trail(g, spot, kind) {
    const marks=new THREE.Group(); g.add(marks); winter?.swap(marks,null);
    const m = new THREE.MeshBasicMaterial({ color: kind === 'paw' ? 0x46588f : 0x1b2248, transparent: true, opacity: kind === 'paw' ? 0.8 : 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const el = (x, y, rx, ry) => { const s = new THREE.Shape(); s.absellipse(x, y, rx, ry, 0, Math.PI * 2); return s; };
    const shapes = kind === 'paw' ? [el(0, -0.03, 0.14, 0.12), el(-0.13, 0.13, 0.05, 0.065), el(-0.045, 0.17, 0.05, 0.07), el(0.045, 0.17, 0.05, 0.07), el(0.13, 0.13, 0.05, 0.065)] : [el(0, 0.08, 0.15, 0.24), el(0, -0.25, 0.12, 0.105)];
    const geo = new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2).rotateY(Math.PI), len = (kind === 'paw' ? 0.55 : 0.3) * R, step = 0.62;
    for (let d = 0.8, k = 0; d < len; d += step, k++) {
      const a = spot.a - d / R, p = at(a), q = at(a + 0.02), yaw = Math.atan2(q.x - p.x, q.z - p.z), side = k % 2 ? 0.2 : -0.2;
      const o = new THREE.Mesh(geo, m), x = p.x + Math.cos(yaw) * side, z = p.z - Math.sin(yaw) * side;
      o.position.set(x, heightAt(x, z) + 0.05, z); o.rotation.y = yaw; marks.add(o);
    }
  }

  function make(i) {
    const who = GREETINGS[i].who, spot = findSpot(i, who !== 'trixi'), y = heightAt(spot.x, spot.z), g = new THREE.Group(); scene.add(g);
    const base = new THREE.Group(); base.position.set(spot.x, y, spot.z); g.add(base);
    const o = { i, who, g, base, x: spot.x, z: spot.z, y, motes: [], t: 0 };
    const cols = who === 'grantel' ? [0x9aff5a, 0x5affc0] : who === 'balbo' ? [0xbfe4ff, 0xffffff] : [0xffd9f0, 0xffe46a, 0x8affa0, 0xff9ae0];
    for (let k = 0; k < 16; k++) { const s = glow(cols[k % cols.length], 0.8, 0.22); base.add(s); o.motes.push({ s, u: k / 16, a: k * 2.4 }); }
    const halo = glow(cols[0], 0.3, 2.4); halo.position.y = 1.1; base.add(halo);
    if (who === 'trixi') {
      const e = elfKit().buildTrixi(); o.elf = e; o.fig = new THREE.Group(); o.fig.add(e.v); o.fig.scale.setScalar(0.92); base.add(o.fig);
      o.mail = envelope(0xd8262c); base.add(o.mail);
    } else if (who === 'balbo') {
      trail(g, spot, 'paw');
      o.mail = envelope(0x2f6fb3); o.mail.position.set(0, 0.62, 0); base.add(o.mail);
      const red = lam(0xd3262d, { emissive: 0x4c0a0e }), cream = lam(0xf4ead8, { emissive: 0x4a463e });   // verlorenes Stück Schal und Plätzchenkrümel
      for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.18), k % 3 === 2 ? cream : red); b.position.set(0.38 + k * 0.12, 0.05 + Math.sin(k * 1.7) * 0.015, 0.22 + Math.sin(k * 0.9) * 0.14); b.rotation.y = Math.cos(k * 0.9) * 0.7 + 1.57; base.add(b); }
      const crumb = lam(0xc8873c, { emissive: 0x3a2008 });
      for (let k = 0; k < 11; k++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.025 + (k % 3) * 0.014, 0), crumb); c.position.set(Math.sin(k * 2.4) * (0.2 + k * 0.035), 0.05, Math.cos(k * 2.4) * (0.2 + k * 0.035)); base.add(c); }
    } else {
      trail(g, spot, 'boot');
      const wood = lam(0x5a3a22), post = new THREE.Group(); base.add(post); o.post = post;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), wood); p.position.y = 0.75; p.rotation.z = 0.09; post.add(p);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.07), wood); board.position.set(-0.07, 1.34, 0.07); board.rotation.z = -0.11; post.add(board);
      const c = document.createElement('canvas'); c.width = 384; c.height = 272; const d = c.getContext('2d'); d.fillStyle = '#d9cfa8'; d.fillRect(0, 0, 384, 272); d.fillStyle = '#2a1420'; d.textAlign = 'center';
      d.font = 'bold 78px Georgia, serif'; d.fillText('GRRR!', 192, 96); d.font = 'bold 34px Georgia, serif'; d.fillText('Lesen. Sofort.', 192, 158); d.strokeStyle = '#2a1420'; d.lineWidth = 6; d.beginPath(); for (let k = 0; k <= 12; k++) d.lineTo(60 + k * 22, k % 2 ? 196 : 222); d.stroke();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.51), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.45 })); sheet.position.z = 0.04; board.add(sheet);
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 3), lam(0x1fae9a, { emissive: 0x0a3a32 })); pin.position.set(0, 0.24, 0.08); pin.rotation.z = Math.PI; board.add(pin);   // sein Plektrum als Reißzwecke
      const snow = new THREE.Mesh(snowBox(0.9, 0.07, 0.14), powder(lam(0xf6f9ff))); snow.position.y = 0.345; board.add(snow);
    }
    // Vorderseite zeigt zur Dorfmitte, von dort kommt man meist
    base.rotation.y = Math.atan2(-spot.x, -spot.z);
    return o;
  }
  function dispose(o) { if (!o) return; scene.remove(o.g); o.g.traverse((m) => { m.geometry?.dispose?.(); }); }
  function clear() { dispose(cur); cur = null; thing.x = thing.z = 1e6; }
  function show() {
    if (cur || !due()) return;
    cur = make(n); thing.x = cur.x; thing.z = cur.z; thing.label = SENDER[cur.who].label;
  }
  function read() {
    if (!cur) return;
    const o = cur, i = o.i; cur = null; thing.x = thing.z = 1e6; n = i + 1; wr(); wait = NEXT_AFTER;
    leaving = { o, t: 0 };
    const fig = { name: SENDER[o.who].name, g: { position: new THREE.Vector3(o.x, o.y - (o.who === 'trixi' ? 0 : 0.5), o.z) }, snowman: false, set hop(v) { /* kein Körper */ }, set wave(v) { /* kein Körper */ } };
    if (o.who === 'trixi') { say(fig, 'Psst! Bis bald!'); audio?.magic?.(); }
    else if (o.who === 'balbo') { audio?.grunt?.(0.6); audio?.pop?.(); }
    else { audio?.rock?.(0.8); }
    onThing?.('greet-read', { i, n, of: GREETINGS.length, who: o.who });
    if (n === GREETINGS.length) onThing?.('greet-all');
  }
  function setDay(day) {
    upTo = day;
    if (cur && !due()) clear();
    if (!cur && due() && wait <= 0) show();
  }

  function animate(o, t, dt, fade = 1) {
    o.t += dt;
    for (const m of o.motes) { m.u = (m.u + dt * 0.28) % 1; const r = 0.3 + Math.sin(m.u * 3.14) * 0.45; m.s.position.set(Math.cos(m.a + t * 0.8) * r, 0.1 + m.u * 3.2, Math.sin(m.a + t * 0.8) * r); m.s.material.opacity = (1 - m.u) * 0.85 * fade; }
    if (o.who === 'trixi') {
      const dx = player.x - o.x, dz = player.z - o.z, near = Math.hypot(dx, dz) < 6, a = o.t * 1.1;
      o.fig.position.set(near ? Math.sin(o.t * 0.9) * 0.18 : Math.sin(a) * 0.9, 0.75 + Math.sin(o.t * 1.9) * 0.18, near ? -0.15 : Math.cos(a) * 0.9);
      const want = near ? Math.atan2(dx, dz) - o.base.rotation.y : a + Math.PI / 2; o.fig.rotation.set(near ? 0 : 0.3, want, 0, 'YXZ');
      const P = o.elf.P; P.legL.rotation.x = 0.35 + Math.sin(o.t * 2.2) * 0.18; P.legR.rotation.x = 0.15 - Math.sin(o.t * 2.2) * 0.18; P.armL.rotation.x = -0.9; P.armR.rotation.z = near ? 2.2 + Math.sin(o.t * 9) * 0.35 : 0.7;
      o.mail.position.set(0.52, 0.95 + Math.sin(o.t * 2.6) * 0.08, 0.2); o.mail.rotation.y = Math.sin(o.t * 1.3) * 0.5;
    } else if (o.who === 'balbo') { o.mail.position.y = 0.62 + Math.sin(o.t * 2.2) * 0.07; o.mail.rotation.y = Math.sin(o.t * 0.9) * 0.45; }
  }
  function update(t, dt) {
    clock -= dt;
    if (leaving) {
      const L = leaving, o = L.o; L.t += dt; const k = L.t / 2.6; animate(o, t, dt, Math.max(0, 1 - k));
      if (o.who === 'trixi') { o.fig.position.y += k * k * 14; o.fig.rotation.y = L.t * 9; o.mail.visible = false; }
      else { if (o.mail) { o.mail.position.y += k * 1.6; o.mail.scale.setScalar(Math.max(0.01, 1 - k)); } if (o.post) o.post.position.y = -k * k * 2.2; }
      if (k >= 1) { dispose(o); leaving = null; }
    }
    if (wait > 0) { wait -= dt; if (wait <= 0) show(); }
    if (!cur) return;
    animate(cur, t, dt);
    const d = Math.hypot(player.x - cur.x, player.z - cur.z);
    if (told !== cur.i && mode() === 'walk' && env.awake()) { told = cur.i; onThing?.('greet-new', { who: cur.who }); }
    if (clock <= 0 && d < 12) { clock = cur.who === 'grantel' ? 7 : 4; const v = Math.max(0.15, 1 - d / 12); if (cur.who === 'grantel') audio?.rock?.(v * 0.35); else if (cur.who === 'trixi') audio?.pop?.(); }
  }

  return {
    setDay, update, read,
    get count() { return n; },
    hasNew: () => !!cur,
    mark: () => (cur ? { x: cur.x, z: cur.z, who: cur.who } : null),
    skipWait: () => { wait = 0; show(); },
    info: () => ({ n, upTo, i: cur?.i ?? null, who: cur?.who ?? null, x: cur?.x ?? null, z: cur?.z ?? null, wait: Math.max(0, wait), label: thing.label, camY: camera.position.y }),
  };
}
