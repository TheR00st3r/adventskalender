// Après-Ski-Hütte „Gipfelgaudi“ oben auf dem Skihang: Blockhütte mit Sonnenterrasse, Schirmbar (Kakao und alkoholfreier Kinderpunsch),
// Bühne mit Akkordeon-Toni, Lichttraverse mit bunten Scheinwerfern, Discokugel, Leuchttanzfläche, Nebel, Lichterketten, Stehtische,
// Liegestühle und Ski im Schnee. Dorfleute tanzen, schunkeln und feiern.
// Mitmachen: Mittanzen (Takt-Spiel: 16 Klatscher im Takt, Marker laufen in das Klatschfeld; E/Leertaste/Antippen), Getränk bestellen, Musikwunsch, Applaus, Schunkelrunde.
// Musik: eigene, bei jedem Lied neu erzeugte Melodien (Polka, Schunkelwalzer, Gipfel-Disco) über WebAudio – nah laut, fern leise, Ton-Schalter gilt (master).
// Lage: skihang.js reserviert oben am Gipfel einen ebenen Platz plan.HUT = { s, w, yaw, halfW, halfD } (s/w = Hangkoordinaten, plan.W(s, w) -> Welt).
// Lokale Koordinaten der Hütte: Ursprung = Mitte des Platzes, rotation.y = yaw, lokal +z = Vorderseite (Terrasse), lokal x = quer.
// Der Zufallsstrom `rng` der Welt wird hier nie benutzt.
import * as THREE from 'three';
import { mergeStatic, snowRoof, softSnow, snowBox } from './geom.js';
import { buildVillager } from './characters.js';
import { gearGeo, RENTAL } from './skihang.js';
import { woodMats } from './props.js';
import { bumped, grain } from './detail.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const bas = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const pick = (a, r = Math.random) => a[(r() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function cvs(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const LIGHTS = [0xff3d7f, 0x3dd6ff, 0xffd23d, 0x7dff6a, 0xb06bff, 0xff8a3d];

// ======================================================================================================
// Musik: kleine Komponiermaschine. Jedes Lied = Phrase A, A, B, A (je 8 Takte) über einfachen Kadenzen (I-IV-V),
// Melodie aus Akkordtönen auf schweren Zählzeiten und Schritten dazwischen, Rhythmus-Motive je Stil – alles aus einem Zufallssamen.
// ======================================================================================================
const MAJ = [0, 2, 4, 5, 7, 9, 11];
const STYLES = {
  polka: { name: 'Polka', icon: '🪗', bpm: 128, spb: 4, beat: 2, key: 65, progA: [0, 0, 4, 4, 4, 4, 0, 0], progB: [3, 3, 0, 0, 4, 4, 0, 0],
    rh: [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [1, 1, 1, 1], [3, 1], [-1, 1, 1, 1]], end: [2, -2], lead: 'acc' },
  walzer: { name: 'Schunkelwalzer', icon: '🍻', bpm: 168, spb: 6, beat: 2, key: 67, progA: [0, 0, 4, 4, 4, 4, 0, 0], progB: [3, 3, 0, 0, 1, 4, 0, 0],
    rh: [[2, 2, 2], [3, 1, 2], [4, 2], [2, 1, 1, 2], [6], [2, 4]], end: [4, -2], lead: 'acc' },
  disco: { name: 'Gipfel-Disco', icon: '🪩', bpm: 122, spb: 8, beat: 2, key: 62, progA: [5, 5, 3, 3, 0, 0, 4, 4], progB: [3, 3, 4, 4, 5, 5, 4, 4],
    rh: [[2, 2, 2, 2], [1, 1, 2, 1, 1, 2], [3, 3, 2], [-2, 2, 2, 2], [2, 1, 1, 4], [3, 1, -2, 2]], end: [4, -4], lead: 'syn' },
};
const ORDER = ['polka', 'disco', 'walzer'];
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function makeSong(style, seed) {
  const S = STYLES[style], deg2m = (d) => S.key + MAJ[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  function phrase(r, prog) {
    const mot = [pick(S.rh, r), pick(S.rh, r)], bars = [];
    let deg = pick([0, 2, 4], r);
    for (let b = 0; b < 8; b++) {
      const rh = b === 7 ? S.end : b % 4 < 2 ? mot[b % 2] : r() < 0.55 ? mot[b % 2] : pick(S.rh, r);
      const root = prog[b], ct = [root, root + 2, root + 4], lastN = rh.reduce((k, l, i) => (l > 0 ? i : k), -1), notes = [];
      let st = 0;
      rh.forEach((len, i) => {
        if (len < 0) { st -= len; return; }
        if (b === 7 && i === lastN) deg = Math.abs(deg - 7) < Math.abs(deg) ? 7 : 0;   // Schluss auf dem Grundton
        else if (st % S.beat === 0) { const c = []; for (const t of ct) for (const o of [-7, 0, 7]) c.push(t + o); c.sort((a, z) => Math.abs(a - deg) - Math.abs(z - deg)); deg = c[r() < 0.7 ? 0 : 1]; }
        else deg += pick([-1, 1, 1, -1, 2, -2], r);
        deg = clamp(deg, -2, 9); notes.push({ st, len, m: deg2m(deg) }); st += len;
      });
      bars.push({ root, notes });
    }
    return bars;
  }
  const A = phrase(mulberry(seed * 7 + 1), S.progA), B = phrase(mulberry(seed * 13 + 5), S.progB);
  return { style, seed, bars: [...A, ...A, ...B, ...A], chord: (root) => [0, 2, 4].map((k) => deg2m(root + k)) };
}

export function createBand(audio) {
  let ctx = null, bus = null, tone = null, sink = null, noise = null;
  function ensure() {
    const raw = audio?.raw?.(); if (!raw) return false;
    if (ctx === raw.ctx) return true;
    ctx = raw.ctx; bus = ctx.createGain(); bus.gain.value = 0;
    tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 6000; bus.connect(tone);   // Ausgang: route() (Ortung über audio.feed)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  const env = (g, t, a, peak, dur, rel = 0.06) => { g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur - rel)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  function osc(type, f, t, dur, peak, a = 0.01, { det = 0, lp = 0, vib = 0, dest = bus } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det;
    let n = o; if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; n.connect(fl); n = fl; }
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = vib; l.connect(lg).connect(o.detune); l.start(t); l.stop(t + dur + 0.05); }
    env(g, t, a, peak, dur); n.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function hit(t, f, q, dur, peak, type = 'bandpass') {
    const s = ctx.createBufferSource(); s.buffer = noise; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(bus); s.start(t, Math.random() * 0.8, dur + 0.05);
  }
  const V = {
    acc: (t, f, dur, k = 1) => { for (const det of [-9, 0, 9]) osc(det ? 'sawtooth' : 'square', f, t, dur, 0.032 * k, 0.025, { det, lp: 2600 }); },   // Akkordeon: drei leicht verstimmte Zungen (Musette)
    syn: (t, f, dur) => { osc('square', f, t, dur, 0.04, 0.01, { lp: 3200, vib: 14 }); osc('sawtooth', f * 2, t, dur, 0.012, 0.01, { lp: 4200 }); },
    tuba: (t, f, dur) => { osc('triangle', f, t, dur, 0.17, 0.02, { lp: 500 }); osc('sine', f, t, dur, 0.1, 0.02); },
    pah: (t, fs, dur) => { for (const f of fs) for (const det of [-7, 7]) osc('sawtooth', f, t, dur, 0.016, 0.008, { det, lp: 1800 }); },
    kick: (t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.2); env(g, t, 0.004, 0.45, 0.26, 0.2); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.3); },
    hat: (t, k = 1) => hit(t, 8000, 0.7, 0.05, 0.05 * k, 'highpass'),
    clap: (t, k = 1) => { for (const d of [0, 0.011, 0.022]) hit(t + d, 1500, 0.9, 0.09, 0.12 * k); },
    snare: (t, k = 1) => hit(t, 2400, 0.6, 0.11, 0.05 * k),
    bass: (t, f, dur) => osc('sawtooth', f, t, dur, 0.09, 0.006, { lp: 700 }),
  };
  function playStep(song, bar, step, t, sd) {
    const S = STYLES[song.style], B = song.bars[bar], ch = song.chord(B.root), lead = V[S.lead];
    for (const n of B.notes) if (n.st === step) lead(t, mf(n.m), n.len * sd * 0.92);
    const r = mf(ch[0] - 24), fifth = mf(ch[2] - 24);
    if (song.style === 'polka') {
      if (step === 0) V.tuba(t, r, sd * 0.9); else if (step === 2) V.tuba(t, fifth, sd * 0.9); else { V.pah(t, ch.map((m) => mf(m - 12)), sd * 0.55); V.snare(t, 0.8); }
    } else if (song.style === 'walzer') {
      if (step === 0) V.tuba(t, bar % 2 ? fifth : r, sd * 1.6); else if (step === 2 || step === 4) V.pah(t, ch.map((m) => mf(m - 12)), sd * 0.9);
    } else {
      if (step % 2 === 0) V.kick(t); else V.hat(t);
      if (step === 2 || step === 6) V.clap(t, 0.7);
      V.bass(t, step % 2 ? r * 2 : r, sd * 0.8);
      if (step === 3 || step === 7) V.pah(t, ch.map((m) => mf(m)), sd * 0.7);
    }
  }
  function applause(n = 50, len = 2.8) {   // Klatschen der Leute (viele kurze, gefilterte Rauschstöße) und ein paar Jauchzer
    if (!ensure()) return; const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) { const t = t0 + Math.random() * len * (0.4 + 0.6 * Math.random()); hit(t, 900 + Math.random() * 1600, 1.4, 0.05, 0.07 + Math.random() * 0.07); }
    for (let i = 0; i < 3; i++) { const t = t0 + 0.3 + Math.random() * len * 0.7, f = 700 + Math.random() * 300; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.25); o.frequency.exponentialRampToValueAtTime(f * 1.2, t + 0.5); env(g, t, 0.03, 0.035, 0.5); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.55); }
  }
  function clap(ok) { if (!ensure()) return; const t = ctx.currentTime; for (const d of [0, 0.008]) hit(t + d, ok ? 1900 : 900, 1.2, 0.07, ok ? 0.22 : 0.1); }
  return {
    ensure, playStep, applause, clap,
    get ctx() { return ctx; },
    level(v) { if (!bus) return; bus.gain.setTargetAtTime(v, ctx.currentTime, 0.25); },
    // Ausgang in den Platz der Quelle (audio.feed): Abstand und Links/Rechts kommen von dort
    route(node) { if (!tone || !node || node === sink) return; if (sink) tone.disconnect(sink); sink = node; tone.connect(node); },
  };
}

// ======================================================================================================
export function createApreSki(env) {
  const { scene, camera, player, things, playerBlockers, audio, say, heightAt, glowTex, softTex, onThing, plan, clearArea, quiet = () => false } = env;   // env.equip: Ausrüstung nehmen (skihang.js)
  const HUT = plan.HUT || { s: 58, w: -8, yaw: 0, halfW: 7, halfD: 6 };   // ohne Platz vom Skihang (ältere skihang.js): Gipfelplateau links der Piste
  if (!plan.HUT) console.warn('Après-Ski: skihang.js liefert keinen Platz (plan.HUT) – Ersatzlage');
  const C = plan.W(HUT.s, HUT.w), yaw = HUT.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const y0 = heightAt(C.x, C.z);
  const toW = (lx, lz) => ({ x: C.x + lx * cy + lz * sy, z: C.z - lx * sy + lz * cy });   // lokal -> Welt (rotation.y = yaw)
  const toL = (x, z) => { const dx = x - C.x, dz = z - C.z; return { x: dx * cy - dz * sy, z: dx * sy + dz * cy }; };
  const DECK = 0.07;   // Terrassendielen liegen knapp über dem Schnee
  const grp = new THREE.Group(); scene.add(grp);
  const site = new THREE.Group(); site.position.set(C.x, y0, C.z); site.rotation.y = yaw; grp.add(site);
  const rnd = mulberry(4711);
  if (clearArea) for (let x = -HUT.halfW; x <= HUT.halfW; x += 2.5) for (let z = -HUT.halfD; z <= HUT.halfD; z += 2.5) { const p = toW(x, z); clearArea(p.x, p.z, 2.2); }
  const add = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
  const blk = (lx, lz, r) => { const p = toW(lx, lz); playerBlockers.push({ x: p.x, z: p.z, r }); };

  // ---------------- Hütte (zusammengebacken) ----------------
  const plankTex = cvs(256, 256, (g, w, h) => { g.fillStyle = '#9a6a3e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(80,45,20,.25)' : 'rgba(255,220,170,.08)'; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(40,20,8,.55)'; g.fillRect(0, i * 32, w, 2); for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(60,30,10,.25)'; g.fillRect(Math.random() * w, i * 32 + 6 + Math.random() * 20, 30 + Math.random() * 60, 1.2); } } });
  plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping; plankTex.repeat.set(3, 3);
  const st = new THREE.Group(); site.add(st);
  // Maserung fast weiß (die Holzfarbe kommt vom Material), dieselbe Zeichnung dient als Relief
  const woodTex = cvs(256, 256, (g, s) => { const r = mulberry(93); g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) { const y = r() * s, v = r() < 0.6 ? 150 + r() * 50 : 245; g.fillStyle = `rgba(${v},${v},${v},.55)`; g.fillRect(r() * s - 40, y, 30 + r() * 150, 1 + r() * 2); }
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(60,50,40,.55)'; g.fillRect(0, i * 64, s, 3); }
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(90,80,70,.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(r() * s, r() * s, 9, 4, 0, 0, 7); g.stroke(); } });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  const wood = (c) => bumped(lam(c, { map: woodTex, emissive: 0x160b04 }), woodTex, 1.4);
  const stoneTex = cvs(128, 256, (g, w, h) => { const r = mulberry(17); g.fillStyle = '#5c5c64'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 10; row++) for (let c = -1; c < 3; c++) { const v = 170 + r() * 70; g.fillStyle = `rgb(${v},${v},${v + 6})`; g.fillRect(c * 56 + (row % 2) * 28 + 2, row * 25.6 + 2, 52, 22); } });
  const logM = wood(0xa8713f), logM2 = wood(0x8c5a32), darkM = wood(0x6a4428), roofM = wood(0x6a4a36), snowM = softSnow(grain(lam(0xf4f8ff), { scale: 12, amount: 0.7 })), stoneM = bumped(lam(0xb4b4be, { map: stoneTex }), stoneTex, 2.0), redM = wood(0xc22a33), whiteM = lam(0xf3ead8);
  const [barkM, endM] = woodMats(), cloth = (c, o = {}) => grain(lam(c, o), { scale: 45, amount: 0.5 });
  const HX = 4.6, HZ0 = -6.0, HZ1 = -1.6, HH = 2.7, hzc = (HZ0 + HZ1) / 2, hd = HZ1 - HZ0;
  // Blockwände aus liegenden Stämmen, an den Ecken überstehend
  for (let i = 0; i < 10; i++) {
    const y = 0.14 + i * 0.27;
    for (const z of [HZ0, HZ1]) { add(st, new THREE.CylinderGeometry(0.15, 0.15, 2 * HX + 0.5, 12, 1, true), barkM, 0, y, z, 0, 0, Math.PI / 2); for (const s of [-1, 1]) add(st, new THREE.CircleGeometry(0.15, 12), endM, s * (HX + 0.25), y, z, 0, s * Math.PI / 2); }
    for (const x of [-HX, HX]) { add(st, new THREE.CylinderGeometry(0.15, 0.15, hd + 0.5, 12, 1, true), barkM, x, y + 0.135, hzc, Math.PI / 2); for (const [z, ry] of [[HZ0 - 0.25, Math.PI], [HZ1 + 0.25, 0]]) add(st, new THREE.CircleGeometry(0.15, 12), endM, x, y + 0.135, z, 0, ry); }
  }
  // Giebel (Dach läuft quer, First entlang x) und Dachflächen mit Schnee
  const pitch = 0.6, run = hd / 2 + 0.8, rise = Math.tan(pitch) * (hd / 2);
  for (const x of [-HX, HX]) { const s = new THREE.Shape(); s.moveTo(-hd / 2 - 0.15, 0); s.lineTo(hd / 2 + 0.15, 0); s.lineTo(0, rise + 0.1); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }); add(st, g, logM2, x - 0.15, HH + 0.05, hzc, 0, Math.PI / 2, 0); }
  for (const side of [-1, 1]) {
    const len = run / Math.cos(pitch), r = add(st, new THREE.BoxGeometry(2 * HX + 1.4, 0.18, len), roofM, 0, HH + rise - Math.tan(pitch) * run / 2 + 0.2, hzc + side * (run / 2 - 0.05), side * pitch);
    const sn = snowRoof(snowM, 2 * HX + 1.3, len - 0.1); sn.position.copy(r.position); sn.position.y += 0.1 * Math.cos(pitch); sn.position.z -= side * 0.1 * Math.sin(pitch) * -1; sn.rotation.x = side * pitch; st.add(sn);
  }
  // Kamin mit Rauch (Rauch weiter unten)
  add(st, new THREE.BoxGeometry(0.7, 1.6, 0.7), stoneM, 2.6, HH + rise + 0.2, hzc - 0.9); add(st, snowBox(0.85, 0.12, 0.85), snowM, 2.6, HH + rise + 1.05, hzc - 0.9);
  // Vorderseite: Tür, Fenster (warm erleuchtet) mit Läden und Blumenkästen, Schild
  const winM = bas(0xffc870), shutM = lam(0x2f6b3a);
  add(st, new THREE.BoxGeometry(1.1, 2.0, 0.12), darkM, -0.4, 1.0, HZ1 + 0.12); add(st, new THREE.BoxGeometry(0.9, 0.5, 0.05), winM, -0.4, 1.55, HZ1 + 0.2);
  for (const x of [-2.9, 1.5, 3.4]) {
    add(st, new THREE.BoxGeometry(1.1, 0.9, 0.06), winM, x, 1.5, HZ1 + 0.18); add(st, new THREE.BoxGeometry(1.25, 0.1, 0.1), darkM, x, 1.5, HZ1 + 0.22); add(st, new THREE.BoxGeometry(0.08, 1.0, 0.1), darkM, x, 1.5, HZ1 + 0.22);
    for (const s of [-1, 1]) add(st, new THREE.BoxGeometry(0.5, 1.0, 0.06), shutM, x + s * 0.82, 1.5, HZ1 + 0.2);
    add(st, new THREE.BoxGeometry(1.2, 0.2, 0.25), redM, x, 0.98, HZ1 + 0.3); for (let k = 0; k < 4; k++) add(st, new THREE.SphereGeometry(0.09, 6, 5), lam(k % 2 ? 0xff4a6a : 0xffffff), x - 0.45 + k * 0.3, 1.12, HZ1 + 0.3);
  }
  for (const x of [-2.9, 1.5, 3.4]) add(st, new THREE.BoxGeometry(1.1, 0.9, 0.06), winM, x, 1.5, HZ0 - 0.18);   // auch hinten Licht
  // Schild über der Tür
  const sign = cvs(512, 160, (c, w, h) => { c.fillStyle = '#3a2414'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd25a'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#ffeec2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 66px Georgia, serif'; c.fillText('Gipfelgaudi', w / 2, 66); c.font = '30px system-ui, sans-serif'; c.fillStyle = '#ffd25a'; c.fillText('🎉 Après-Ski-Hütte · 2100 m 🎿', w / 2, 122); });
  add(site, new THREE.PlaneGeometry(2.2, 0.69), bas(0xffffff, { map: sign }), -0.4, 2.52, HZ1 + 0.92);   // vor der Traufe, dahinter würde das Dach es verdecken
  // Terrasse: Dielen, Rand, Geländer an den Seiten
  const deckM = bumped(lam(0xffffff, { map: plankTex, emissive: 0x140b05 }), plankTex, 1.2);
  add(st, new THREE.BoxGeometry(2 * HUT.halfW - 0.4, 0.9, HUT.halfD - HZ1 - 0.3), deckM, 0, DECK - 0.45, (HZ1 + HUT.halfD - 0.3) / 2);
  for (const s of [-1, 1]) { const x = s * (HUT.halfW - 0.25); for (let z = HZ1 + 0.4; z < HUT.halfD - 0.4; z += 1.3) add(st, new THREE.BoxGeometry(0.1, 0.9, 0.1), darkM, x, DECK + 0.45, z); add(st, new THREE.BoxGeometry(0.12, 0.1, HUT.halfD - HZ1 - 0.7), logM, x, DECK + 0.92, (HZ1 + HUT.halfD - 0.3) / 2); add(st, snowBox(0.16, 0.08, HUT.halfD - HZ1 - 0.6), snowM, x, DECK + 1.0, (HZ1 + HUT.halfD - 0.3) / 2); }

  // ---------------- Schirmbar (links) ----------------
  const BAR = { x: -4.4, z: 1.7 };
  add(st, new THREE.BoxGeometry(3.4, 1.1, 0.7), logM, BAR.x, DECK + 0.55, BAR.z); add(st, new THREE.BoxGeometry(3.6, 0.08, 0.9), darkM, BAR.x, DECK + 1.14, BAR.z);
  add(st, new THREE.BoxGeometry(0.7, 1.1, 1.6), logM, BAR.x - 1.45, DECK + 0.55, BAR.z - 1.05); add(st, new THREE.BoxGeometry(0.9, 0.08, 1.8), darkM, BAR.x - 1.45, DECK + 1.14, BAR.z - 1.05);
  add(st, new THREE.BoxGeometry(2.6, 1.5, 0.4), darkM, BAR.x + 0.2, DECK + 0.75, BAR.z - 1.75);   // Regal hinten mit Flaschen (Säfte) und Kesseln
  for (let i = 0; i < 9; i++) add(st, new THREE.CylinderGeometry(0.05, 0.05, 0.28, 6), lam([0xff9a1a, 0x7dcf4a, 0xd9364a, 0xffe14a][i % 4]), BAR.x - 0.8 + i * 0.23, DECK + 1.64, BAR.z - 1.75);
  add(st, new THREE.CylinderGeometry(0.26, 0.22, 0.4, 12), lam(0xc47a3a, { emissive: 0x2a1608 }), BAR.x - 0.9, DECK + 1.38, BAR.z + 0.05);   // Kakaokessel (Kupfer)
  add(st, new THREE.CylinderGeometry(0.26, 0.22, 0.4, 12), lam(0x2a2e36), BAR.x + 0.8, DECK + 1.38, BAR.z + 0.05);   // Punschkessel
  for (let i = 0; i < 5; i++) add(st, new THREE.CylinderGeometry(0.05, 0.042, 0.11, 8), i % 2 ? redM : whiteM, BAR.x - 0.3 + i * 0.16, DECK + 1.24, BAR.z + 0.25);
  const barSign = cvs(512, 128, (c, w, h) => { c.fillStyle = '#b3242c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 46px system-ui, sans-serif'; c.fillText('☕ Kakao · 🍹 Kinderpunsch', w / 2, h / 2 + 2); });
  add(site, new THREE.PlaneGeometry(3.2, 0.8), bas(0xffffff, { map: barSign }), BAR.x, DECK + 0.6, BAR.z + 0.36);
  // Schirm: rot-weiße Bahnen, Schneehaube, Mast
  add(st, new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), darkM, BAR.x - 0.2, DECK + 1.7, BAR.z - 0.7);
  { const cone = new THREE.ConeGeometry(3.0, 1.0, 12, 1, true).toNonIndexed(), p = cone.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(0xc8262e), b = new THREE.Color(0xf6f1e6);
    for (let i = 0; i < p.count; i += 3) { const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, k = Math.floor(((Math.atan2(cx, cz) + Math.PI) / (2 * Math.PI)) * 12) % 2, c = k ? a : b; for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3); }
    cone.setAttribute('color', new THREE.BufferAttribute(col, 3)); cone.deleteAttribute('uv');
    add(site, cone, cloth(0xffffff, { vertexColors: true, side: THREE.DoubleSide, emissive: 0x1c0d0d }), BAR.x - 0.2, DECK + 3.25, BAR.z - 0.7);
    add(st, new THREE.ConeGeometry(2.4, 0.66, 12, 1, true), snowM, BAR.x - 0.2, DECK + 3.5, BAR.z - 0.7); }
  blk(BAR.x - 1.2, BAR.z, 0.5); blk(BAR.x, BAR.z, 0.5); blk(BAR.x + 1.2, BAR.z, 0.5); blk(BAR.x - 1.45, BAR.z - 1.1, 0.55); blk(BAR.x + 0.2, BAR.z - 1.75, 0.4); blk(BAR.x + 1.2, BAR.z - 1.75, 0.4);

  // ---------------- Bühne mit Boxen und Lichttraverse (rechts) ----------------
  const STAGE = { x: 4.6, z: -0.2 };
  add(st, new THREE.BoxGeometry(3.4, 0.35, 2.2), darkM, STAGE.x, DECK + 0.17, STAGE.z); add(st, new THREE.BoxGeometry(3.5, 0.05, 2.3), cloth(0x8a2436), STAGE.x, DECK + 0.36, STAGE.z);
  for (const s of [-1, 1]) { const x = STAGE.x + s * 1.45; add(st, new THREE.BoxGeometry(0.6, 1.2, 0.55), cloth(0x34343f), x, DECK + 0.95, STAGE.z + 0.6); for (const [y, r] of [[1.2, 0.2], [0.75, 0.13]]) add(st, new THREE.CylinderGeometry(r, r, 0.04, 14), cloth(0x6a6a7c), x, DECK + y, STAGE.z + 0.89, Math.PI / 2); }
  blk(STAGE.x - 1, STAGE.z, 1.1); blk(STAGE.x + 0.8, STAGE.z, 1.1);
  const TR = { z: 5.3, y: 3.6, x0: -2.3, x1: 3.9 };   // Traverse vorn über der Tanzfläche
  for (const x of [TR.x0, TR.x1]) { add(st, new THREE.BoxGeometry(0.18, TR.y, 0.18), lam(0x8a93a8), x, DECK + TR.y / 2, TR.z); add(st, new THREE.BoxGeometry(0.5, 0.06, 0.5), darkM, x, DECK + 0.03, TR.z); blk(x, TR.z, 0.25); }
  for (const dy of [0, 0.3]) add(st, new THREE.BoxGeometry(TR.x1 - TR.x0 + 0.2, 0.06, 0.06), lam(0x8a93a8), (TR.x0 + TR.x1) / 2, DECK + TR.y + dy, TR.z);
  for (let x = TR.x0; x < TR.x1; x += 0.4) add(st, new THREE.BoxGeometry(0.04, 0.42, 0.04), lam(0x8a93a8), x, DECK + TR.y + 0.15, TR.z, 0, 0, 0.6);
  // Banner an der Traverse
  const ban = cvs(1024, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#ff3d7f'); gr.addColorStop(0.5, '#b06bff'); gr.addColorStop(1, '#3dd6ff'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 74px system-ui, sans-serif'; c.fillText('★ HÜTTENGAUDI ★', w / 2, h / 2 + 4); });
  for (const f of [1, -1]) add(site, new THREE.PlaneGeometry(TR.x1 - TR.x0 - 0.6, 0.55), bas(0xffffff, { map: ban }), (TR.x0 + TR.x1) / 2, DECK + TR.y + 0.6, TR.z + f * 0.03, 0, f > 0 ? 0 : Math.PI);

  // ---------------- Stehtische (Fässer), Liegestühle, Ski im Schnee ----------------
  const TABLES = [{ x: -3.3, z: 4.5 }, { x: 5.6, z: 3.3 }, { x: 5.2, z: 5.2 }];
  for (const t of TABLES) {
    add(st, new THREE.CylinderGeometry(0.34, 0.34, 1.0, 12), logM2, t.x, DECK + 0.5, t.z); for (const y of [0.2, 0.8]) add(st, new THREE.CylinderGeometry(0.36, 0.36, 0.05, 12), darkM, t.x, DECK + y, t.z);
    add(st, new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16), logM, t.x, DECK + 1.05, t.z);
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + t.x; add(st, new THREE.CylinderGeometry(0.05, 0.042, 0.11, 8), k % 2 ? redM : whiteM, t.x + Math.cos(a) * 0.3, DECK + 1.14, t.z + Math.sin(a) * 0.3); }
    blk(t.x, t.z, 0.45);
  }
  const stripes = [0xd9364a, 0xf6f1e6, 0x2f7de0, 0xf6f1e6, 0xffc83d];
  const CHAIRS = [{ x: -6.0, z: 4.5, r: 0.2 }, { x: -5.0, z: 4.7, r: -0.12 }];
  for (const [i, c] of CHAIRS.entries()) {   // Liegestühle vorn auf der Sonnenterrasse, Blick ins Tal
    const g = new THREE.Group(); g.position.set(c.x, DECK, c.z); g.rotation.y = c.r; st.add(g); const col = stripes[i % stripes.length]; blk(c.x, c.z + 0.1, 0.55);
    // Holzrahmen: Sitz leicht geneigt, Lehne weit nach hinten gekippt, Beine; Stoff in Streifen (sitzt man drin, schaut man nach +z ins Tal)
    for (const s of [-1, 1]) { add(g, new THREE.BoxGeometry(0.05, 0.05, 0.8), logM, s * 0.31, 0.32, 0.2, -0.15); add(g, new THREE.BoxGeometry(0.05, 0.05, 0.85), logM, s * 0.31, 0.62, -0.38, 0.95);
      for (const [z, h] of [[0.55, 0.3], [-0.12, 0.38], [-0.62, 0.9]]) add(g, new THREE.BoxGeometry(0.05, h, 0.05), logM, s * 0.31, h / 2, z); }
    for (let k = 0; k < 4; k++) add(g, new THREE.BoxGeometry(0.56, 0.025, 0.2), cloth(k % 2 ? 0xf6f1e6 : col), 0, 0.38 - k * 0.03, 0.5 - k * 0.2, -0.15);
    for (let k = 0; k < 4; k++) add(g, new THREE.BoxGeometry(0.56, 0.025, 0.21), cloth(k % 2 ? 0xf6f1e6 : col), 0, 0.42 + k * 0.17, -0.12 - k * 0.12, 0.95);
  }
  // Ski bzw. Brett senkrecht in den Schnee gesteckt, Spitze nach oben: dasselbe Modell wie im Verleih unten am Lift (skihang.js gearGeo, RENTAL)
  const gearMat = lam(0xffffff, { vertexColors: true }), gears = new THREE.Group(); site.add(gears);   // eigene Gruppe, nicht in mergeStatic(st): das würde die Vertexfarben glätten
  const standGear = (kind, [c1, c2, look, bind], dx) => {   // Geometrie liegt in Länge entlang z (Spitze -z): um X auf Spitze oben drehen, Fuß auf Höhe 0
    const geo = gearGeo(kind, c1, c2, kind === 'ski' ? { single: true, look, bind } : { look, bind });
    return geo.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).translate(dx, kind === 'board' ? 0.76 : 0.8, 0);
  };
  const stick = (x, z, kind, set, lean) => {
    const g = new THREE.Group(); g.position.set(x, -0.3, z); g.rotation.set(lean, rnd() * 6, lean * 0.6); gears.add(g);
    for (const dx of kind === 'board' ? [0] : [-0.065, 0.065]) add(g, standGear(kind, set, dx), gearMat);   // Skipaar nebeneinander
  };
  // Oben am Gipfel kann man Ski und Bretter nehmen wie unten am Verleih; beim Anschnallen schaut man von der Hütte weg schräg talwärts
  const away = () => { const l = toL(player.x, player.z); return toW((Math.sign(l.x) || 1) * 13, l.z + 14); };
  [[-6.4, -2.2], [-6.5, -3.6], [-6.3, -5.0], [6.4, -2.6], [6.5, -4.2], [-5.6, -5.9], [5.8, -5.8]].forEach(([x, z], i) => {
    const board = i === 2 || i === 5, kind = board ? 'board' : 'ski';
    stick(x, z, kind, board ? RENTAL.board[i % 3] : RENTAL.ski[i % 3], (rnd() - 0.5) * 0.2); blk(x, z, 0.25);
    const p = toW(x, z); things.push({ x: p.x, z: p.z, r: 2.2, w: 0.9, label: (board ? '🏂 Snowboard' : '⛷️ Ski') + ' ausleihen', action: () => env.equip?.(kind, away()) });
  });
  for (const [x, z] of [[-6.3, -1.4], [6.3, -1.6]]) for (const s of [-1, 1]) add(st, new THREE.CylinderGeometry(0.015, 0.015, 1.3, 5), lam(0x2a2e36), x + s * 0.1, 0.5, z, 0, 0, s * 0.15);   // Stöcke
  // Ständer links und rechts der Hütte: hier stellt man Ski oder Brett ab (statt sie nur abzuschnallen) und nimmt sie später wieder
  const NAME = { ski: '⛷️ Ski', board: '🏂 Snowboard' }, COL = { ski: [0xe5484d, 0xffffff, 0, 0x30343f], board: [0x2a62d6, 0xffc83d, 1, 0x20232c] };   // wie die Leihausrüstung an den Füßen
  for (const side of [-1, 1]) {
    const x = side * 7.6, z = -3.6, snow = lam(0xf4f8ff);
    for (const dz of [-1.1, 1.1]) add(st, new THREE.BoxGeometry(0.12, 1.3, 0.12), darkM, x, 0.6, z + dz);
    for (const y of [0.35, 1.15]) add(st, new THREE.BoxGeometry(0.09, 0.09, 2.4), logM, x, y, z);
    add(st, snowBox(0.13, 0.06, 2.4), snow, x, 1.23, z);
    for (const dz of [-0.8, 0, 0.8]) blk(x, z + dz, 0.3);
    const p = toW(x, z), stored = [];
    const thing = { x: p.x, z: p.z, r: 2.4, w: 1.2, label: '', action: () => {
      const it = stored.pop(); if (!it) return; gears.remove(it.g); it.g.traverse((o) => o.geometry?.dispose()); paintThing();
      env.equip?.(it.kind, away());
    } };
    const paintThing = () => { const i = things.indexOf(thing), top = stored.at(-1); if (top) { thing.label = NAME[top.kind] + ' vom Ständer nehmen'; if (i < 0) things.push(thing); } else if (i >= 0) things.splice(i, 1); };
    env.addRack?.({ x: p.x, z: p.z, put: (kind) => {
      if (stored.length >= 6) { const old = stored.shift(); gears.remove(old.g); }
      const used = new Set(stored.map((q) => q.slot)); let slot = 0; while (used.has(slot)) slot++;
      const g = new THREE.Group(); g.position.set(x - side * 0.14, 0, z - 0.95 + slot * 0.38); g.rotation.set(0, side * Math.PI / 2, 0); gears.add(g);
      const lean = new THREE.Group(); lean.rotation.x = 0.1; g.add(lean);   // an die obere Latte gelehnt
      for (const dx of kind === 'board' ? [0] : [-0.065, 0.065]) add(lean, standGear(kind, COL[kind], dx), gearMat);
      stored.push({ kind, g, slot }); paintThing(); audio?.pop?.();
    } });
  }
  mergeStatic(st);
  for (let x = -3.6; x <= 3.61; x += 1.2) { blk(x, -2.75, 1.25); blk(x, -4.85, 1.25); }   // Hütte (zwei Reihen Kreise)

  // ---------------- Leuchttanzfläche (Farben je Schlag) ----------------
  const FLOOR = { x: 0.6, z: 2.6, n: 6, m: 5, t: 0.62 };
  const floor = (() => {
    const pos = [], col = []; const { n, m, t } = FLOOR;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x0 = FLOOR.x + (i - n / 2) * t + 0.03, z0 = FLOOR.z + (j - m / 2) * t + 0.03, x1 = x0 + t - 0.06, z1 = z0 + t - 0.06, y = DECK + 0.015; pos.push(x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z0, x0, y, z1, x1, y, z1); for (let k = 0; k < 6; k++) col.push(1, 1, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(g, bas(0xffffff, { vertexColors: true })); site.add(mesh); return mesh;
  })();
  const tileCol = new THREE.Color();
  function paintFloor(beat, k) {
    const a = floor.geometry.attributes.color, { n, m } = FLOOR;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const pat = (beat >> 2) % 3, idx = pat === 0 ? i + j + beat : pat === 1 ? (i * 7 + j * 3 + beat * 5) : Math.abs(i - 2.5) + Math.abs(j - 2) + beat; tileCol.setHex(LIGHTS[Math.floor(idx) % LIGHTS.length]).multiplyScalar(k);
      for (let q = 0; q < 6; q++) a.setXYZ((i * m + j) * 6 + q, tileCol.r, tileCol.g, tileCol.b); }
    a.needsUpdate = true;
  }

  // ---------------- Scheinwerfer an der Traverse: Lichtkegel und Lichtflecken (additiv, keine echten Lichter) ----------------
  const st2 = new THREE.Group(); site.add(st2);   // weitere feste Teile (Scheinwerfergehäuse, Masten, Kabel): am Ende zusammengebacken
  const beams = [];
  { const cone = new THREE.ConeGeometry(0.55, 1, 16, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);   // Spitze im Ursprung, öffnet nach +z
    const spot = new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const lx = TR.x0 + 0.8 + i * (TR.x1 - TR.x0 - 1.6) / 3, head = add(st2, new THREE.CylinderGeometry(0.14, 0.11, 0.3, 10), lam(0x1a1a22), lx, DECK + TR.y - 0.22, TR.z);
      const m = new THREE.MeshBasicMaterial({ color: LIGHTS[i], transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const b = new THREE.Mesh(cone, m); b.position.set(lx, DECK + TR.y - 0.35, TR.z); site.add(b);
      const sm = new THREE.MeshBasicMaterial({ color: LIGHTS[i], map: glowTex(), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), s = new THREE.Mesh(spot, sm); s.position.y = DECK + 0.04; site.add(s);
      const lens = add(site, new THREE.CircleGeometry(0.1, 10), bas(LIGHTS[i]), lx, DECK + TR.y - 0.38, TR.z, Math.PI / 2);
      beams.push({ b, s, m, sm, head, lens, i, ph: i * 1.7 });
    }
  }
  // Discokugel an einem Seil zwischen Hütte und Traverse, darunter wandernde Lichtpunkte
  const ball = (() => { const g = new THREE.IcosahedronGeometry(0.3, 2).toNonIndexed(), col = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < col.length; i += 9) { const v = 0.55 + Math.random() * 0.45; for (let k = 0; k < 9; k++) col[i + k] = v; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, lam(0xffffff, { vertexColors: true, flatShading: true, emissive: 0x444455 })); m.position.set(FLOOR.x, DECK + 3.0, FLOOR.z); site.add(m); return m; })();
  { const pts = [new THREE.Vector3(FLOOR.x, DECK + HH - 0.1, HZ1 + 0.2), new THREE.Vector3(FLOOR.x, DECK + 3.4, FLOOR.z), new THREE.Vector3(FLOOR.x, DECK + TR.y, TR.z)]; add(st2, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.012, 4), lam(0x2a2e36)); add(st2, new THREE.CylinderGeometry(0.008, 0.008, 0.4, 4), lam(0x2a2e36), FLOOR.x, DECK + 3.25, FLOOR.z); }
  const sparkle = (() => { const n = 40, p = new Float32Array(n * 3), seeds = []; for (let i = 0; i < n; i++) seeds.push({ a: Math.random() * 6.28, r: 0.6 + Math.random() * 3.4, y: Math.random() }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pt = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: 0xffffff, size: 0.22, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })); pt.frustumCulled = false; site.add(pt); return { pt, seeds }; })();

  // ---------------- Lichterketten (Instanzen, Farben laufen im Takt) ----------------
  const bulbs = (() => {
    const lines = [[[-HX - 0.2, HH + 0.1, HZ1 + 0.4], [-HUT.halfW + 0.3, 2.6, HUT.halfD - 0.6]], [[HX + 0.2, HH + 0.1, HZ1 + 0.4], [HUT.halfW - 0.3, 2.6, HUT.halfD - 0.6]],
      [[-HUT.halfW + 0.3, 2.6, HUT.halfD - 0.6], [TR.x0, TR.y, TR.z]], [[TR.x1, TR.y, TR.z], [HUT.halfW - 0.3, 2.6, HUT.halfD - 0.6]], [[-HX, HH + 0.1, HZ1 + 0.4], [HX, HH + 0.1, HZ1 + 0.4]]];
    const pts = [], wires = [];
    for (const [a, b] of lines) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(6, Math.round(L / 0.55)), wire = []; for (let i = 0; i <= n; i++) { const t = i / n, sag = Math.sin(Math.PI * t) * (0.25 + L * 0.03); const p = new THREE.Vector3(a[0] + (b[0] - a[0]) * t, DECK + a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t); wire.push(p); if (i > 0 && i < n) pts.push(p.clone().add(new THREE.Vector3(0, -0.06, 0))); } wires.push(wire); }
    for (const [x, z] of [[-HUT.halfW + 0.3, HUT.halfD - 0.6], [HUT.halfW - 0.3, HUT.halfD - 0.6]]) { add(st2, new THREE.CylinderGeometry(0.06, 0.08, 2.7, 6), logM2, x, DECK + 1.35, z); blk(x, z, 0.2); }
    for (const w of wires) add(st2,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(w), w.length * 2, 0.01, 3), lam(0x1a1a1a));
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), bas(0xffffff), pts.length), o = new THREE.Object3D();
    pts.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color(LIGHTS[i % LIGHTS.length])); }); site.add(im);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
    const glow = new THREE.Points(gg, new THREE.PointsMaterial({ map: glowTex(), color: 0xffd9a0, size: 0.55, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); site.add(glow);
    return { im, n: pts.length };
  })();
  const _bc = new THREE.Color();
  function paintBulbs(beat) { for (let i = 0; i < bulbs.n; i++) { _bc.setHex(LIGHTS[(i + beat) % LIGHTS.length]); bulbs.im.setColorAt(i, _bc); } bulbs.im.instanceColor.needsUpdate = true; }
  // warmer Schein der Fenster und über der Bar
  { const pts = [[-2.9, 1.5, HZ1 + 0.6], [1.5, 1.5, HZ1 + 0.6], [3.4, 1.5, HZ1 + 0.6], [-0.4, 1.6, HZ1 + 0.6], [BAR.x, 2.2, BAR.z - 0.4]].flatMap(([x, y, z]) => [x, DECK + y, z]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    site.add(new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: 0xffc070, size: 3.2, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }))); }

  // ---------------- Nebel von der Bühne und Rauch aus dem Kamin (Sprites) ----------------
  const fog = [], smoke = [];
  for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; site.add(s); fog.push({ s, life: 0, v: new THREE.Vector3() }); }
  for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xc8ccd6, transparent: true, opacity: 0, depthWrite: false })); site.add(s); smoke.push({ s, life: i / 5 }); }
  let fogT = 0;

  // ---------------- Leute: Wirtin, Akkordeon-Toni, Tänzer, Gäste an den Tischen ----------------
  const figs = [];
  const LINES = {
    dance: ['Juhuu! Was für eine Gaudi!', 'Komm, tanz mit!', 'Die Skischuhe bleiben an – das ist Tradition!', 'Hände hoch!', 'Noch ein Lied, Toni!', 'Hier oben ist die Stimmung am besten!'],
    bar: ['Ein Kakao mit Sahne – mehr brauch ich nicht.', 'Prost! Auf den Pulverschnee!', 'Der Kinderpunsch ist heute besonders fein.', 'Nach der letzten Abfahrt gehört das einfach dazu.'],
    table: ['Zicke zacke … ach, ich weiß den Text nicht mehr!', 'Wer schunkelt mit?', 'Schöner kann ein Abend nicht sein.', 'Hast du die Schanze probiert? Wahnsinn!'],
  };
  function fig(name, col, lx, lz, face, kind, lines) {
    const g = buildVillager({ ...col, plain: true }), P = g.userData.parts, p = toW(lx, lz);
    // Modell-Figuren (villager.glb) bestehen aus vielen Einzelteilen: Rumpf zusammenbacken, nur Kopf, Arme, Beine, Schal bleiben beweglich
    for (const k of ['head', 'armL', 'armR', 'legL', 'legR', 'tail']) if (P[k]) P[k].userData.dyn = true;
    g.traverse((o) => { if (o.isMesh && o.geometry.attributes.color) o.userData.dyn = true; });
    const hidden = []; g.traverse((o) => { if (o.isMesh && !o.visible) hidden.push(o); }); for (const o of hidden) o.parent.remove(o);
    for (const k of ['head', 'armL', 'armR', 'legL', 'legR']) if (P[k]) mergeStatic(P[k]);   // auch in jedem beweglichen Teil (Gesicht, Mütze, Fäustling ...)
    mergeStatic(g); grp.add(g);
    const f = { g, P, name, snowman: false, quotes: lines, state: 'idle', hop: 0, wave: 0, idle: 0, kind, lx, lz, face, ph: rnd() * 6.28, x: p.x, z: p.z, blk: { x: p.x, z: p.z, r: 0.38 }, bow: 0, cheer: 0 };
    g.position.set(p.x, y0 + DECK, p.z); g.rotation.y = face + yaw; g.traverse((o) => { o.userData.fig = f; });
    f.tap = () => { say(f, pick(f.quotes)); audio?.pop?.(); f.cheer = 1.2; };
    playerBlockers.push(f.blk); figs.push(f); return f;
  }
  const faceTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
  const wirt = fig('Wirtin Burgi', { coat: 0x2f6b3a, hat: 0xb3242c, scarf: 0xf6f1e6, hair: 0x8a5a2a }, BAR.x, BAR.z - 0.9, 0, 'bar', ['Grüß di! Bei mir gibt’s Kakao und Kinderpunsch – ganz ohne Schwips.', 'Die Gaudi kommt bei uns von der Musik, nicht aus dem Glas!', 'Noch einen Kakao? Mit extra Sahne?']);
  const toni = fig('Akkordeon-Toni', { coat: 0x3a2a20, hat: 0x2f6b3a, scarf: 0xffc83d, hair: 0x3a2a20, beard: true }, STAGE.x - 0.1, STAGE.z - 0.1, faceTo(STAGE.x, STAGE.z, FLOOR.x, FLOOR.z + 1), 'band', ['Servus! Was darf ich spielen?', 'Polka, Walzer oder Disco – ich kann alles!', 'Wenn alle schunkeln, spiel ich am liebsten.']);
  toni.g.position.y += 0.37;
  { const acc = new THREE.Group(); acc.position.set(0, 0.62, 0.24); toni.g.add(acc); acc.userData.dyn = true;
    for (const s of [-1, 1]) { const e = add(acc, new THREE.BoxGeometry(0.1, 0.32, 0.22), lam(s < 0 ? 0xb3242c : 0x1a1a22), s * 0.2, 0, 0); e.userData.dyn = true; }
    const fold = cvs(64, 16, (c, w, h) => { c.fillStyle = '#f3ead8'; c.fillRect(0, 0, w, h); c.fillStyle = '#6a1a2a'; for (let x = 4; x < w; x += 10) c.fillRect(x, 0, 3, h); });   // Balg mit Falten (Textur statt Einzelteilen)
    const bel = add(acc, new THREE.BoxGeometry(0.3, 0.28, 0.2), lam(0xffffff, { map: fold }), 0, 0, 0); bel.userData.dyn = true;
    toni.acc = { acc, bel }; }
  const DANCE = [['Resi', 0xd8343c, 0xffc83d], ['Hias', 0x2f7de0, 0xffffff], ['Vroni', 0x7a4ad8, 0xff8ac0], ['Ferdl', 0xff8a3d, 0x2a3a6e], ['Kathi', 0x3fbf7f, 0xe5484d]];
  const dancers = DANCE.map(([n, coat, hat], i) => { const a = i / DANCE.length * Math.PI * 2, f = fig(n, { coat, hat, scarf: 0xffffff, hair: [0x6a4a30, 0x3a2a20, 0xc9a45a][i % 3] }, FLOOR.x + Math.cos(a) * 1.3, FLOOR.z + Math.sin(a) * 1.0, 0, 'dance', LINES.dance); f.a = a; return f; });
  const guests = [
    fig('Gitti', { coat: 0x7a4ad8, hat: 0xffffff, scarf: 0xe5484d }, BAR.x - 0.4, BAR.z + 0.75, Math.PI, 'bar', LINES.bar),
    fig('Franzl', { coat: 0x5a3a22, hat: 0x2f6b3a, scarf: 0xd9364a, beard: true }, TABLES[1].x - 1.02, TABLES[1].z + 0.15, faceTo(-1.02, 0.15, 0, 0), 'table', LINES.table),
    fig('Leni', { coat: 0xff6a9a, hat: 0xffffff, scarf: 0x3fbf7f, hair: 0x6a4a30 }, TABLES[0].x + 0.86, TABLES[0].z - 0.55, faceTo(0.86, -0.55, 0, 0), 'table', LINES.table),
  ];
  for (const f of guests) if (f.kind === 'bar') f.face = Math.PI;

  // ---------------- Musik und Takt ----------------
  const band = createBand(audio);
  const M = { style: 'polka', song: makeSong('polka', 1 + ((Math.random() * 1e6) | 0)), anchor: 0, step: 0, domain: '', vol: 0, forced: null, songs: 0 };
  const sty = () => STYLES[M.song.style];
  const stepDur = () => 60 / sty().bpm / 2;   // Achtel
  const beatDur = () => stepDur() * sty().beat;
  const clock = () => (band.ctx && band.ctx.state === 'running' ? band.ctx.currentTime : performance.now() / 1000);
  const domainNow = () => (band.ctx && band.ctx.state === 'running' ? 'a' : 'p');
  function restart(style, seed) { M.song = makeSong(style, seed ?? 1 + ((Math.random() * 1e6) | 0)); M.anchor = clock() + 0.15; M.step = 0; M.domain = domainNow(); }
  const songSteps = () => M.song.bars.length * sty().spb;
  function schedule(audible) {
    if (domainNow() !== M.domain) { M.anchor = clock() + 0.1; M.step = 0; M.domain = domainNow(); rebaseGame(); }
    const now = clock(), sd = stepDur();
    if (M.anchor + M.step * sd < now) M.step = Math.ceil((now - M.anchor) / sd);   // außer Hörweite: nichts nachholen
    while (M.anchor + M.step * sd < now + 0.25) {
      if (M.step >= songSteps()) {   // Lied zu Ende: neues Lied (Schunkelrunde: zurück zum gewählten Stil)
        const next = M.forced || M.style; M.songs++; const t0 = M.anchor + M.step * sd; M.song = makeSong(next, 1 + ((Math.random() * 1e6) | 0)); M.anchor = t0 + 0.6; M.step = 0; if (sch) endSchunkel(); rebaseGame(); continue;
      }
      if (audible && band.ctx) { const spb = sty().spb, bar = Math.floor(M.step / spb); band.playStep(M.song, bar, M.step % spb, M.anchor + M.step * sd, sd); }
      M.step++;
    }
  }
  const beatPos = () => (clock() - M.anchor) / beatDur();   // Schläge seit Liedbeginn (gebrochen)

  // ---------------- Mitmachen ----------------
  // Anzeige des Takt-Spiels: Bahn mit Markern, die im Takt von rechts in das Klatschfeld links laufen (wie bei Musikspielen); Antippen der Bahn zählt als Klatschen
  const $hud = document.createElement('div'); $hud.id = 'ap-hud'; $hud.hidden = true;
  $hud.style.cssText = 'position:fixed;left:50%;top:36%;transform:translateX(-50%);z-index:30;pointer-events:none;text-align:center;font:600 16px system-ui,sans-serif;color:#fff;text-shadow:0 2px 6px #000a;width:min(560px,92vw)';
  $hud.innerHTML = '<div class="ap-lane" style="position:relative;height:72px;overflow:hidden;border-radius:36px;background:#1a1030cc;border:2px solid #ffffff44;pointer-events:auto;cursor:pointer;touch-action:none;user-select:none">'
    + '<div class="ap-zone" style="position:absolute;left:62px;top:36px;width:56px;height:56px;margin:-28px 0 0 -28px;box-sizing:border-box;border-radius:50%;border:5px solid #ffd23d;box-shadow:0 0 18px #ff3d7f;font-size:24px;line-height:46px">👏</div></div><div class="ap-txt" style="margin-top:6px"></div>';
  document.body.append($hud);
  const $lane = $hud.querySelector('.ap-lane'), $zone = $hud.querySelector('.ap-zone'), $txt = $hud.querySelector('.ap-txt');
  const ZONE_X = 62, LEAD = 1.8, COUNT = 4;   // Klatschfeld (px vom linken Rand), Sekunden vom rechten Rand bis ins Feld, Schläge zum Vorzählen
  const marker = (text, css) => { const m = document.createElement('div'); m.textContent = text; m.style.cssText = 'position:absolute;left:0;top:36px;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;line-height:40px;font-size:18px;display:none;' + css; $lane.append(m); return m; };
  const counters = Array.from({ length: COUNT }, (_, i) => marker(String(COUNT - i), 'background:#ffffff33;border:2px dashed #fff8;box-sizing:border-box;line-height:36px'));
  const notes = Array.from({ length: 16 }, () => marker('★', 'background:#ff3d7f;border:3px solid #fff;box-sizing:border-box;line-height:34px'));
  let game = null, sch = null, drinks = 0, welcomed = false, last = { game: null };
  const near = (lx, lz, r) => { const q = toL(player.x, player.z); return Math.hypot(q.x - lx, q.z - lz) < r; };
  const T = (lx, lz, r, w, label, action) => { const p = toW(lx, lz); const t = { x: p.x, z: p.z, r, w, label, action }; things.push(t); return t; };
  const tCocoa = T(BAR.x - 0.9, BAR.z + 1.3, 2.4, 0.6, '☕ Kakao mit Sahne bestellen', () => drink('kakao'));
  const tPunch = T(BAR.x + 0.8, BAR.z + 1.3, 2.4, 0.6, '🍹 Kinderpunsch bestellen', () => drink('punsch'));
  tCocoa.see = toW(BAR.x - 0.9, BAR.z); tPunch.see = toW(BAR.x + 0.8, BAR.z);
  const tWish = T(STAGE.x - 1.0, STAGE.z + 2.0, 3.0, 0.7, '🎶 Musikwunsch bei Toni', () => wish()); tWish.see = toW(STAGE.x - 0.6, STAGE.z);
  const tClap = T(STAGE.x + 0.6, STAGE.z + 2.0, 3.0, 0.7, '👏 Applaus für Toni', () => applaud()); tClap.see = toW(STAGE.x + 0.9, STAGE.z + 0.3);
  const tSch = T(TABLES[1].x - 0.3, TABLES[1].z + 0.9, 2.6, 0.8, '🍻 Schunkelrunde starten', () => startSchunkel()); tSch.see = toW(TABLES[1].x, TABLES[1].z);
  const DANCE_LABEL = '💃 Mittanzen (Takt-Spiel)';
  const tDance = T(FLOOR.x, FLOOR.z, 3.4, 1.8, DANCE_LABEL, () => { if (!game) { if (sch) endSchunkel(true); startGame(); } else if (performance.now() - direct > 600) clapGame(); });   // Taste/Antippen zählen schon beim Drücken (unten)
  const PICK_SEE = toW(FLOOR.x, FLOOR.z); tDance.see = PICK_SEE;

  function drink(kind) {
    drinks++; audio?.pour?.(); setTimeout(() => audio?.sip?.(), 1300); say(wirt, kind === 'kakao' ? pick(['Ein Kakao mit Sahnehaube – bitte schön!', 'Heiß und süß – lass es dir schmecken!']) : pick(['Kinderpunsch mit Zimt und Orange – ganz ohne Schwips!', 'Ein Punsch für die Gaudi – alkoholfrei, wie bei uns üblich!']));
    onThing?.('apres-drink', { kind, n: drinks });
  }
  function wish() {
    if (game || sch) { say(toni, 'Gleich! Erst spiel ich das hier fertig.'); return; }
    const i = (ORDER.indexOf(M.style) + 1) % ORDER.length; M.style = ORDER[i]; if (!sch) restart(M.style);
    say(toni, pick(['Gern! Jetzt kommt: ', 'Für dich: ', 'Aufgepasst – ']) + STYLES[M.style].name + ' ' + STYLES[M.style].icon); toni.cheer = 1;
    onThing?.('apres-wish', { style: M.style, name: STYLES[M.style].name, icon: STYLES[M.style].icon });
  }
  function applaud() {
    band.applause(); toni.bow = 2.2; for (const f of figs) if (f !== toni) f.cheer = 1.5 + Math.random();
    say(toni, pick(['Dankschön, dankschön! 🎩', 'Ihr seid das beste Publikum!', 'Da wird man ja ganz rot!'])); onThing?.('apres-applaus');
  }
  // Schunkelrunde: Toni spielt einen Walzer, alle haken sich ein und wiegen sich; am Ende Applaus
  function startSchunkel() {
    if (sch) { prost(); return; }
    if (game) return; M.forced = M.style; restart('walzer'); sch = { t: 0 }; tSch.label = '🍻 Mitschunkeln und „Prost!“ rufen';
    for (const f of figs) f.cheer = 0.8; say(guests[1], 'Alle einhaken – und schunkeln!'); onThing?.('apres-schunkel-start');
  }
  function prost() {   // während der Schunkelrunde: alle reißen kurz die Arme hoch
    for (const f of figs) if (f !== toni) f.cheer = 1.1; audio?.cup?.(); band.clap(true); say(pick(guests), pick(['Prost!', 'Zicke zacke, hoi hoi hoi!', 'Und nach links … und nach rechts!', 'Lauter! Juhuu!']));
  }
  function endSchunkel(quit = false) {   // quit: vorzeitig abgebrochen (zum Tanzen) – Applaus und Sticker nur, wenn man lange genug dabei war
    if (!sch) return; const was = sch; sch = null; M.forced = null; tSch.label = '🍻 Schunkelrunde starten'; if (M.song.style !== M.style) restart(M.style);
    if (quit && was.t < 12) return;
    band.applause(70, 3.2); for (const f of figs) f.cheer = 2; onThing?.('apres-schunkel', { near: was.near > 4 });
  }
  // Takt-Spiel: 4 Schläge vorzählen, dann 16 Klatscher (beim schnellen Walzer nur auf jedem zweiten Schlag) – E, Leertaste oder Antippen
  function startGame() {
    if (game || sch) return; band.ensure(); audio?.start?.();
    const gap = beatDur() < 0.42 ? 2 : 1;
    if ((Math.ceil(beatPos() + 0.4) + COUNT + 16 * gap + 1) * sty().beat >= songSteps()) restart(M.style);   // das Lied darf nicht mitten im Spiel enden
    game = { b0: Math.ceil(beatPos() + 0.4) + COUNT, gap, n: 16, hits: 0, perfect: 0, done: new Set(), flash: 0, txt: '' };
    tDance.label = '👏 Im Takt klatschen!'; $hud.hidden = false; drawLane(beatPos()); onThing?.('apres-game-start');
  }
  function rebaseGame() {   // Liedanfang hat sich verschoben (neues Lied, Ton erst jetzt bereit): neu vorzählen
    if (game) Object.assign(game, { b0: COUNT + 1, hits: 0, perfect: 0, done: new Set(), txt: '' });
  }
  const latency = () => (band.ctx && domainNow() === 'a' ? (band.ctx.outputLatency || band.ctx.baseLatency || 0) : 0);
  function clapGame(at = null) {   // at: nur für Tests – Zeitpunkt als Schlag k + Abweichung in s ({ k, err })
    if (!game) return;
    const bp = at ? at.k + at.err / beatDur() : (clock() - latency() - M.anchor) / beatDur(), i = Math.round((bp - game.b0) / game.gap), err = Math.abs(bp - game.b0 - i * game.gap) * beatDur();
    if (i < 0 || i >= game.n || game.done.has(i)) { game.txt = i < 0 ? 'Noch nicht – erst vorzählen!' : 'Zu oft!'; band.clap(false); return; }
    const ok = err < 0.19; band.clap(ok);
    if (ok) { game.done.add(i); game.hits++; if (err < 0.09) game.perfect++; game.txt = err < 0.09 ? 'Perfekt! ✨' : 'Gut!'; game.flash = 1; if (!(player.jy > 0)) { player.vy = 2.6; player.jy = 0.001; } }
    else game.txt = bp < game.b0 + i * game.gap ? 'Daneben – zu früh' : 'Daneben – zu spät';
  }
  function drawLane(bp) {
    const w = $lane.clientWidth || 500, now = bp - latency() / beatDur(), speed = (w - ZONE_X) / LEAD;
    const place = (m, beat, hit) => { const dt = (beat - now) * beatDur(), x = ZONE_X + dt * speed, show = !hit && x < w + 30 && x > -30; m.style.display = show ? 'block' : 'none'; if (show) { m.style.transform = 'translateX(' + x.toFixed(1) + 'px)'; m.style.opacity = dt < -0.19 ? 0.3 : 1; } };
    counters.forEach((m, i) => place(m, game.b0 - COUNT + i, false));
    notes.forEach((m, i) => place(m, game.b0 + i * game.gap, game.done.has(i)));
  }
  // Während des Spiels zählt der Druck sofort (nicht erst das Loslassen), gehaltene Tasten wiederholen nicht
  let direct = -1e9;
  const press = (e) => { e.preventDefault(); e.stopImmediatePropagation(); direct = performance.now(); clapGame(); };
  addEventListener('keydown', (e) => { if (!game || !['KeyE', 'Enter', 'Space'].includes(e.code) || e.target.closest?.('input, textarea')) return; if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; } press(e); }, true);
  addEventListener('pointerdown', (e) => { if (game && e.target.closest?.('#interact, #ap-hud .ap-lane')) press(e); }, true);
  function endGame(abort) {
    const g = game; game = null; tDance.label = DANCE_LABEL; $hud.hidden = true; if (!g || abort) return;
    last.game = { hits: g.hits, of: g.n, perfect: g.perfect };
    if (g.hits >= 12) { band.applause(40, 2); for (const f of dancers) f.cheer = 2; }
    onThing?.('apres-game', last.game);
  }

  // ---------------- je Frame ----------------
  let visible = true, showOverride = null, lastBeat = -1, t = 0, swayYaw = 0;
  const _v = new THREE.Vector3();
  function update(dt, blocked) {
    t += dt;
    const cx = camera.position.x, cz = camera.position.z, dist = Math.hypot(cx - C.x, cz - C.z);
    const vis = showOverride ?? dist < (scene.fog ? scene.fog.far : 115) + 15; if (vis !== visible) { visible = vis; grp.visible = vis; }
    // Musik kommt von der Hütte: audio.feed legt sie an deren Platz (Lautstärke nach Abstand, Links/Rechts nach Blickrichtung, wie audio.at);
    // drinnen (andere Szene) und stumm: nichts planen. Ab HEAR ist sie ohnehin still.
    const HEAR = 80, want = quiet() || audio?.isMuted?.() || dist > HEAR + 2 ? 0 : 0.85;
    if (want > 0.004 && !band.ctx) band.ensure();
    if (band.ctx) { band.level(want); const out = audio?.feed?.('apres', C.x, C.z, HEAR); if (out) band.route(out); }
    M.vol = want; schedule(want > 0.004);
    if (!welcomed && dist < 16 && !blocked) { welcomed = true; onThing?.('apres-arrive', { style: STYLES[M.style].name }); }
    if (!visible) { if (game) endGame(true); return; }
    const bp = beatPos(), beat = Math.floor(bp), ph = bp - beat, pulse = Math.pow(1 - ph, 3), S = M.song.style, meter = sty().spb / sty().beat;
    if (beat !== lastBeat) { lastBeat = beat; paintBulbs(beat); }
    paintFloor(beat, 0.35 + 0.65 * pulse);
    // Scheinwerfer schwenken, Farben wechseln je Takt
    for (const B of beams) {
      const a = t * 0.7 + B.ph + (S === 'disco' ? beat * 0.6 : 0), tx = FLOOR.x + Math.sin(a) * 2.2, tz = FLOOR.z + Math.cos(a * 1.3) * 1.6;
      const c = LIGHTS[(B.i + Math.floor(beat / meter)) % LIGHTS.length]; B.m.color.setHex(c); B.sm.color.setHex(c); B.lens.material.color.setHex(c);
      _v.set(tx - B.b.position.x, DECK - B.b.position.y, tz - B.b.position.z); const L = _v.length(); B.b.scale.set(1.1, 1.1, L); B.b.lookAt(site.localToWorld(_v.set(tx, DECK, tz)));
      B.s.position.x = tx; B.s.position.z = tz; B.m.opacity = 0.09 + 0.1 * pulse; B.sm.opacity = 0.35 + 0.35 * pulse;
    }
    ball.rotation.y += dt * 0.8;
    { const a = sparkle.pt.geometry.attributes.position; sparkle.seeds.forEach((s, i) => { const ang = s.a + t * 0.8; a.setXYZ(i, FLOOR.x + Math.cos(ang) * s.r, DECK + 0.05 + (s.r > 3 ? s.y * 2 : 0), FLOOR.z + Math.sin(ang) * s.r * 0.8); }); a.needsUpdate = true; sparkle.pt.material.opacity = 0.5 + 0.4 * pulse; }
    // Nebel und Rauch
    fogT -= dt; if (fogT <= 0) { fogT = 0.7; const f = fog.find((q) => q.life <= 0); if (f) { f.life = 1; f.s.visible = true; f.s.position.set(STAGE.x - 1.6, DECK + 0.4, STAGE.z + 1.0); f.v.set(-0.5 - Math.random() * 0.5, 0.08, 0.3 + Math.random() * 0.5); } }
    for (const f of fog) { if (f.life <= 0) continue; f.life -= dt / 6; if (f.life <= 0) { f.s.visible = false; continue; } f.s.position.addScaledVector(f.v, dt); const k = 1 - f.life; f.s.scale.setScalar(0.8 + k * 2.6); f.s.material.opacity = Math.sin(Math.PI * f.life) * 0.28; f.s.material.color.setHex(LIGHTS[(Math.floor(beat / meter) + 1) % LIGHTS.length]).lerp(_bc.setHex(0xffffff), 0.55); }
    for (const s of smoke) { s.life += dt / 7; if (s.life > 1) s.life -= 1; s.s.position.set(2.6 + s.life * 1.2, DECK + HH + rise + 1.2 + s.life * 3.5, hzc - 0.9 + s.life * 0.4); s.s.scale.setScalar(0.5 + s.life * 1.8); s.s.material.opacity = Math.sin(Math.PI * s.life) * 0.35; }
    // Figuren
    const near2 = dist < 50;   // Figuren sind je ~20 Teile: nur aus der Nähe zeichnen
    for (const f of figs) {
      f.g.visible = showOverride || near2;
      if (!f.g.visible) continue;
      const P = f.P; let hop = 0, aL = 0, aR = 0, rz = 0, rx = 0, fwdL = 0, fwdR = 0;
      f.cheer = Math.max(0, f.cheer - dt); f.bow = Math.max(0, f.bow - dt);
      if (sch && f !== toni && f !== wirt) {   // schunkeln: im Dreiertakt hin und her, eingehakt (Arme leicht seitlich)
        const s = Math.sin(Math.PI * (bp / 3)); rz = s * 0.22; aL = -0.5; aR = 0.5;
      } else if (f.kind === 'dance') {
        const on = Math.pow(1 - ph, 2); hop = Math.abs(Math.sin(Math.PI * bp)) * 0.14 * (S === 'walzer' ? 0.4 : 1);
        if (S === 'disco') { const up = beat % 2 ? 1 : 0; aL = -(up ? 2.7 : 0.6) * (0.6 + 0.4 * on); aR = (up ? 0.6 : 2.7) * (0.6 + 0.4 * on); }
        else if (S === 'polka') { aL = -0.9 - 0.4 * on; aR = 0.9 + 0.4 * on; }
        else { aL = -1.2; aR = 1.2; }
        f.a += dt * (S === 'walzer' ? 0.5 : S === 'polka' ? 0.35 : 0.12);
        const rx2 = 1.35 + 0.25 * Math.sin(f.a * 2 + f.ph), lx = FLOOR.x + Math.cos(f.a) * rx2, lz = FLOOR.z + Math.sin(f.a) * rx2 * 0.75;
        f.lx = lx; f.lz = lz; f.face = (S === 'walzer' ? f.a * 3 : faceTo(lx, lz, FLOOR.x, FLOOR.z) + Math.sin(bp * Math.PI * 0.5 + f.ph) * 0.6);
      } else if (f === toni) {
        hop = Math.abs(Math.sin(Math.PI * bp)) * 0.05; fwdL = -1.0; fwdR = -1.0; aL = -0.25 - 0.12 * Math.sin(bp * Math.PI); aR = 0.25 + 0.12 * Math.sin(bp * Math.PI);
        toni.acc.bel.scale.x = 1 + 0.45 * Math.sin(bp * Math.PI * 0.5); toni.acc.acc.children[0].position.x = -0.2 * toni.acc.bel.scale.x; toni.acc.acc.children[1].position.x = 0.2 * toni.acc.bel.scale.x;
        if (f.bow > 0) { rx = Math.sin(Math.PI * clamp(f.bow / 2.2, 0, 1)) * 0.6; }
      } else {   // Gäste und Wirtin wippen mit
        rz = Math.sin(bp * Math.PI) * 0.06; if (f === wirt) { fwdL = -0.6; fwdR = -0.6 + 0.3 * Math.sin(t * 2); }
        else if (f.kind === 'table' || f.kind === 'bar') fwdR = -1.1 + 0.15 * Math.sin(t * 1.3 + f.ph);
      }
      if (f.cheer > 0 && f !== toni) { const k = Math.min(1, f.cheer); aL = -2.6 * k + aL * (1 - k); aR = 2.6 * k + aR * (1 - k); fwdL *= 1 - k; fwdR *= 1 - k; hop = Math.max(hop, Math.abs(Math.sin(t * 9)) * 0.12 * k); }
      if (P.armL) { P.armL.rotation.set(fwdL, 0, aL); P.armR.rotation.set(fwdR, 0, aR); }
      if (P.legL) { const k = f.kind === 'dance' && !sch ? Math.sin(bp * Math.PI) * 0.35 : 0; P.legL.rotation.x = k; P.legR.rotation.x = -k; }
      const p = toW(f.lx, f.lz); f.x = p.x; f.z = p.z; f.blk.x = p.x; f.blk.z = p.z;
      f.g.position.set(p.x, y0 + DECK + hop + (f === toni ? 0.37 : 0), p.z); f.g.rotation.set(rx, f.face + yaw, rz, 'YXZ');
    }
    // Spieler schunkelt mit (nur ein Hauch Wiegen im Blick), Takt-Spiel
    if (sch) { sch.t += dt; const want2 = near(FLOOR.x + 2, FLOOR.z, 7) ? Math.sin(Math.PI * (bp / 3)) * 0.035 : 0; player.yaw += want2 - swayYaw; swayYaw = want2; sch.near = (sch.near || 0) + (want2 ? dt : 0); }
    else if (swayYaw) { player.yaw -= swayYaw; swayYaw = 0; }
    if (game) {
      if (blocked || !near(FLOOR.x, FLOOR.z, 5.5)) endGame(true);
      else {
        const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw); tDance.x = player.x + fx * 0.6; tDance.z = player.z + fz * 0.6; tDance.see = null;   // der Knopf bleibt beim Spieler
        const cnt = game.b0 - Math.floor(bp);
        game.flash = Math.max(0, game.flash - dt * 3);
        $zone.style.transform = 'scale(' + (1 + 0.2 * pulse) + ')'; $zone.style.borderColor = game.flash > 0 ? '#7dff6a' : '#ffd23d'; $zone.style.background = game.flash > 0 ? '#7dff6a66' : 'transparent';
        drawLane(bp);
        $txt.textContent = cnt > 0 && !game.txt ? 'Gleich geht’s los: im Takt klatschen, wenn ★ im Feld ist (' + TOUCH_HINT() + ')' : '👏 ' + game.hits + ' / ' + game.n + ' im Takt' + (game.txt ? ' · ' + game.txt : '');
        if (bp >= game.b0 + (game.n - 1) * game.gap + 0.6) endGame(false);
      }
    } else if (tDance.see !== PICK_SEE) { const p = toW(FLOOR.x, FLOOR.z); tDance.x = p.x; tDance.z = p.z; tDance.see = PICK_SEE; }
  }
  const TOUCH_HINT = () => (matchMedia?.('(pointer: coarse)').matches ? 'Knopf oder Bahn antippen' : 'E oder Leertaste');

  const place = { x: C.x, z: C.z, front: toW(0, HUT.halfD), floor: toW(FLOOR.x, FLOOR.z), bar: toW(BAR.x, BAR.z + 1.3), stage: toW(STAGE.x, STAGE.z + 2), table: toW(TABLES[1].x - 0.3, TABLES[1].z + 0.9) };
  mergeStatic(st2); paintBulbs(0); paintFloor(0, 1); site.updateMatrixWorld(true);
  return {
    place, update, pick: figs.map((f) => f.g), figs,
    info: () => ({ style: M.style, playing: M.song.style, songs: M.songs, vol: +M.vol.toFixed(3), audio: !!band.ctx, game: game && { hits: game.hits, b0: game.b0, beat: beatPos() }, last: last.game, sch: !!sch, drinks, visible, hut: { ...HUT, fallback: !plan.HUT }, y0, beatDur: beatDur(), beat: beatPos(),
      figs: figs.map((f) => ({ name: f.name, x: +f.x.toFixed(2), z: +f.z.toFixed(2), y: +f.g.position.y.toFixed(2) })), labels: [tCocoa, tPunch, tWish, tClap, tSch, tDance].map((q) => q.label) }),
    show: (v) => { showOverride = v; grp.visible = v ?? visible; },
    stats: () => { let m = 0, f = 0; grp.traverseVisible((o) => { if (o.isMesh || o.isPoints || o.isSprite) { m++; if (o.userData.fig) f++; } }); return { all: m, figs: f }; },
    clap: (at) => { clapGame(at); return game && { hits: game.hits, txt: game.txt, b0: game.b0, n: game.n }; }, startGame, wish, applaud, startSchunkel, endSchunkel, drink, makeSong,
  };
}
