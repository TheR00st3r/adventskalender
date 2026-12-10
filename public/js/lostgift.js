// Verlorene Geschenke: Ab und zu fällt jemandem (griesgram.js, dessen Ereignisse) ein Päckchen aus dem Sack. Es bleibt glitzernd im Schnee liegen,
// man hebt es auf und trägt es sichtbar; die Figur,
// deren Name am Anhänger steht, kommt dann angelaufen und holt es ab. Immer nur eines; liegend oder getragen übersteht es das
// Neuladen (localStorage „lostgift“). Bewusst ohne Hinweis darauf, wer es verloren hat. Eigener Zufall (Math.random).
import * as THREE from 'three';

const DROP = { hop: 0.25, flee: 0.65 };   // je Auftritt: beim Schleichen selten, beim Verscheuchen meistens – im Mittel etwa jedes zweite Mal
const GIVE_R = 2.4;                       // so nah (und angeschaut) lässt sich aufheben
// Abholen: kurz warten, dann losrennen; wer weiter als far weg ist, taucht erst seitlich außerhalb des Blicks auf. Hängt er nach max s noch fest, steht er einfach da.
const COME = { wait: 1.2, speed: 3.2, near: 1.7, far: 11, max: 9, village: 33 };
const COLORS = [[0xc23b3b, 0xffd257], [0x2f6fb3, 0xf4f1e8], [0x2f9e66, 0xe5484d], [0x8a4f9e, 0xffd257]];
const THANKS = ['Mein Päckchen! Ich hab schon überall gesucht. Danke dir! ❤️', 'Oh, du hast es gefunden! Das vergesse ich dir nie. ❤️', 'Da ist es ja! Jetzt kann Weihnachten kommen. ❤️', 'Wie lieb von dir – es sollte doch eine Überraschung werden! ❤️'];

export function createLostGift({ scene, camera, player, things, figures, griesgram, say, hearts, puff, audio, glowTex, softTex, heightAt, clear, onThing, onFoot }) {
  const folk = figures.filter((f) => !f.deer && !f.snowman && !f.orbit && !f.owl);
  const S = { state: '', x: 0, z: 0, to: '', c: 0, n: 0 };
  try { Object.assign(S, JSON.parse(localStorage.getItem('lostgift') || '{}')); } catch { /* egal */ }
  const save = () => { try { localStorage.setItem('lostgift', JSON.stringify(S)); } catch { /* egal */ } };
  // lieber ein Name, den nur einer trägt
  const pickName = () => { const once = folk.filter((f) => figures.filter((q) => q.name === f.name).length === 1), l = once.length ? once : folk; return l[Math.random() * l.length | 0].name; };
  if (S.state && !folk.some((f) => f.name === S.to)) { S.to = pickName(); save(); }   // Namen inzwischen geändert

  const gift = new THREE.Group(), held = new THREE.Group(), paper = new THREE.MeshLambertMaterial(), ribbon = new THREE.MeshLambertMaterial(), card = new THREE.MeshLambertMaterial({ color: 0xfff6dc });
  function parcel() {
    const g = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    add(new THREE.BoxGeometry(0.36, 0.27, 0.36), paper, 0, 0.135, 0);
    add(new THREE.BoxGeometry(0.075, 0.28, 0.372), ribbon, 0, 0.137, 0); add(new THREE.BoxGeometry(0.372, 0.28, 0.075), ribbon, 0, 0.137, 0);
    for (const s of [-1, 1]) { const l = add(new THREE.TorusGeometry(0.062, 0.022, 8, 16), ribbon, s * 0.062, 0.315, 0); l.rotation.y = s * 0.35; l.rotation.z = s * -0.3; }
    add(new THREE.SphereGeometry(0.032, 10, 8), ribbon, 0, 0.29, 0);
    const tag = add(new THREE.BoxGeometry(0.13, 0.085, 0.008), card, 0.1, 0.17, 0.195); tag.rotation.z = -0.35;
    return g;
  }
  const box = parcel(), sparks = [];
  box.rotation.set(0.1, 0.6, -0.12); gift.add(box);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: softTex(), color: 0xffd070, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04; gift.add(glow);
  for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: i % 2 ? 0xffffff : 0xffd060, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); gift.add(sp); sparks.push(sp); }
  gift.visible = false; scene.add(gift);
  { const p = parcel(); p.position.y = -0.17; p.traverse((o) => { o.frustumCulled = false; o.renderOrder = 5; }); held.add(p); held.visible = false; camera.add(held); scene.add(camera); }
  const paint = () => { const [a, b] = COLORS[S.c % COLORS.length]; paper.color.setHex(a); ribbon.color.setHex(b); };
  paint();

  let fall = null, rolled = false, pending = null, chance = null, time = 0, cheer = null;
  function place() { gift.position.set(S.x, heightAt(S.x, S.z), S.z); }
  if (S.state === 'lie') place();

  // freie Stelle neben (x, z), bevorzugt zum Spieler hin (also nicht unter den Zweigen hinter dem Stamm)
  function freeSpot(x, z) {
    const a0 = Math.atan2(player.x - x, player.z - z);
    for (let r = 0; r <= 6; r += 0.4) for (const da of r ? [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, Math.PI] : [0]) {
      const px = x + Math.sin(a0 + da) * r, pz = z + Math.cos(a0 + da) * r; if (clear(px, pz)) return { x: px, z: pz };
    }
    return null;
  }
  // fällt aus dem Sack (from) in den Schnee; schon beim Loslassen gespeichert
  function drop(x, z, from) {
    if (S.state) return false;
    const p = freeSpot(x, z); if (!p) return false;
    Object.assign(S, { state: 'lie', x: +p.x.toFixed(2), z: +p.z.toFixed(2), to: pickName(), c: Math.random() * COLORS.length | 0 }); save(); paint(); place();
    fall = from ? { t: 0, from: from.clone() } : null; if (fall) gift.position.copy(fall.from);
    return true;
  }
  const fromSack = (x, z) => (griesgram.sack ? griesgram.sack.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(x, heightAt(x, z) + 0.8, z));
  griesgram.on((ev, d) => {
    if (ev === 'appear') { rolled = false; pending = null; }
    else if (ev === 'hop' && !rolled && !S.state && Math.random() < (chance ?? DROP.hop)) { rolled = true; pending = { x: (d.x + d.to.x) / 2, z: (d.z + d.to.z) / 2 }; }
    else if (ev === 'flee') { const must = !!pending; pending = null; if (!S.state && (must || (!rolled && Math.random() < (chance ?? DROP.flee)))) drop(d.x, d.z, fromSack(d.x, d.z)); rolled = true; }
    else if (ev === 'gone') pending = null;
  });

  function take() {
    if (S.state !== 'lie' || fall || !onFoot()) return;
    S.state = 'carry'; save(); audio?.rustle?.(); audio?.pop?.(); puff?.(new THREE.Vector3(S.x, heightAt(S.x, S.z) + 0.15, S.z), 6);
    onThing?.('lostgift-take', { name: S.to });
  }
  function give(f) {
    if (S.state !== 'carry' || f.name !== S.to || !onFoot()) return false;
    S.state = ''; S.n++; save(); held.visible = false; cheer = { f, t: 1.6, next: 0.5 }; release();
    f.state = 'idle'; f.idle = 3; f.faceTo = Math.atan2(player.x - f.g.position.x, player.z - f.g.position.z);
    say(f, THANKS[S.n % THANKS.length]); hearts(new THREE.Vector3(f.g.position.x, f.g.position.y + 1.9, f.g.position.z), 4); audio?.pop?.();
    onThing?.('lostgift-return', { name: f.name, n: S.n });
    return true;
  }
  const lieThing = { x: 1e5, z: 1e5, r: GIVE_R, w: 0.6, label: '🎁 Geschenk aufheben', action: take };
  things.unshift(lieThing);   // vorn: geht bei gleicher Blickrichtung vor dem Plätzchen-Verschenken

  let runner = null, speed0 = 0, waited = 0, running = 0;
  function release() { if (runner) { runner.speed = speed0; runner = null; } waited = running = 0; }
  // Platz neben dem Spieler: turn = Winkel zur Blickrichtung (0 = geradeaus)
  function warp(f, dist, turns) {
    for (const t of turns) {
      const x = player.x - Math.sin(player.yaw + t) * dist, z = player.z - Math.cos(player.yaw + t) * dist, r = Math.hypot(x, z);
      if (r > 5.5 && r < COME.village && clear(x, z)) { f.g.position.x = x; f.g.position.z = z; return true; }
    }
    return false;
  }
  function fetch(dt) {
    if (S.state !== 'carry' || !onFoot()) { release(); return; }
    if (!runner) {
      if (Math.hypot(player.x, player.z) > COME.village || (waited += dt) < COME.wait) return;   // draußen im Gelände wartet man aufs Dorf
      const near = folk.filter((f) => f.name === S.to && !f.held).sort((a, b) => Math.hypot(a.g.position.x - player.x, a.g.position.z - player.z) - Math.hypot(b.g.position.x - player.x, b.g.position.z - player.z))[0];
      if (!near) return;
      runner = near; speed0 = near.speed; near.speed = COME.speed;
      if (Math.hypot(near.g.position.x - player.x, near.g.position.z - player.z) > COME.far) warp(near, 9, [1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]);
    }
    if (runner.held) { release(); return; }
    running += dt;
    if (running > COME.max) { running = 0; warp(runner, 2.4, [0, 0.4, -0.4, 0.9, -0.9, 1.6, -1.6]); }
    const p = runner.g.position, dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
    if (d <= COME.near) { give(runner); return; }
    runner.state = 'walk'; runner.walkTime = 0; runner.chkAt = 2; runner.target.set(player.x + dx / d * 1.3, 0, player.z + dz / d * 1.3);
  }

  return {
    update(dt) {
      time += dt;
      const foot = onFoot();
      if (pending) { const g = griesgram.info(); if (g.on && Math.hypot(g.x - pending.x, g.z - pending.z) < 0.8) { pending = null; drop(g.x, g.z, fromSack(g.x, g.z)); } }
      gift.visible = S.state === 'lie';
      if (fall) {
        fall.t += dt / 0.7; const k = Math.min(1, fall.t), y = heightAt(S.x, S.z);
        gift.position.set(fall.from.x + (S.x - fall.from.x) * k, fall.from.y + (y - fall.from.y) * k * k + Math.sin(k * Math.PI) * 0.6, fall.from.z + (S.z - fall.from.z) * k);
        if (k >= 1) { fall = null; puff?.(new THREE.Vector3(S.x, y + 0.15, S.z), 8); }
      }
      if (gift.visible) {
        glow.visible = !fall; glow.material.opacity = 0.24 + Math.sin(time * 2.2) * 0.08;
        sparks.forEach((sp, i) => {   // einzelne Funken blitzen nacheinander auf; der erste steht als kleiner Stern etwas höher
          const c = time * 0.6 + i * 0.37, k = Math.max(0, Math.sin((c % 1) * Math.PI)) ** 4, a = i * 2.4 + Math.floor(c) * 1.9, top = i === 0;
          sp.position.set(top ? 0 : Math.cos(a) * 0.34, top ? 0.75 : 0.22 + ((i * 0.17 + Math.floor(c) * 0.23) % 0.4), top ? 0 : Math.sin(a) * 0.34);
          sp.material.opacity = fall ? 0 : k * 0.95; sp.scale.setScalar((top ? 0.34 : 0.16) * (0.4 + 0.6 * k));
        });
      }
      const lie = S.state === 'lie' && !fall && foot;
      lieThing.x = lie ? S.x : 1e5; lieThing.z = lie ? S.z : 1e5;
      fetch(dt);
      if (cheer) {   // Freude: noch eine Runde Herzchen
        const p = cheer.f.g.position; cheer.t -= dt; cheer.next -= dt;
        if (cheer.next <= 0) { cheer.next = 0.55; cheer.f.hop = 1; cheer.f.wave = 1.2; hearts(new THREE.Vector3(p.x, p.y + 1.9, p.z), 2); }
        if (cheer.t <= 0) cheer = null;
      }
      held.visible = S.state === 'carry' && foot;
      if (held.visible) {   // unten im Bild, über den Knöpfen; Lage richtet sich nach dem Bildschirmformat
        const d = 0.62, h = d * Math.tan(camera.fov * Math.PI / 360), w = h * camera.aspect, tall = camera.aspect < 1;
        held.position.set(w * (tall ? 0.04 : 0.3), -h * (tall ? 0.46 : 0.64) + Math.sin(player.bob * 2) * 0.008, -d);
        held.rotation.set(0.28, -0.45, 0.04); held.scale.setScalar(Math.min(0.38, w * 1.4));
      }
    },
    drop: (x, z) => drop(x, z, null),   // Tests: sofort hinlegen
    setChance: (p) => { chance = p; },
    info: () => ({ state: S.state, x: S.x, z: S.z, to: S.to, n: S.n, held: held.visible, visible: gift.visible, falling: !!fall, runner: runner && { name: runner.name, x: runner.g.position.x, z: runner.g.position.z }, folk: folk.map((f) => ({ name: f.name, x: f.g.position.x, z: f.g.position.z })) }),
  };
}
