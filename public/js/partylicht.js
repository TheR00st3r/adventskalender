// Partylicht der Hüttengaudi: Scheinwerfer an einer Traverse mit weichen Lichtkegeln, Bodenflecken auf der Tanzfläche und Strobo.
// Je Musikstil ein eigenes Lichtbild (weich überblendet), ohne Musik nur ruhiges Grundlicht. Keine echten Lichtquellen und keine Schatten.
// Alle Maße sind Koordinaten der übergebenen Gruppe `parent` (lokal +z = vorn): zieht die Terrasse um, ändern sich nur die Parameter.
//   const licht = createPartylicht({ parent, traverse: { x0, x1, y, z }, floor: { x, z }, deck, glowTex, camera, reduced });
//   licht.update(dt, { style: 'walzer' | 'polka' | 'disco', beat, music });   // beat = Schläge seit Liedbeginn (gebrochen)
import * as THREE from 'three';

// ---------- Einstellung „Strobo-Licht“ (Menü, gespeichert; bei „weniger Bewegung“ von Haus aus aus) ----------
const KEY = 'strobo';
let strobe = (() => {
  try { const v = localStorage.getItem(KEY); if (v === 'on' || v === 'off') return v === 'on'; } catch { /* egal */ }
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
})();
export const strobeOn = () => strobe;
export function setStrobe(v) { strobe = !!v; try { localStorage.setItem(KEY, strobe ? 'on' : 'off'); } catch { /* egal */ } }

const N = 4, NEAR = 55, STROBE_NEAR = 22;
const STROBE_GAP = 0.4;   // Sekunden zwischen zwei Blitzen: höchstens 2,5 je Sekunde
const { smoothstep, clamp } = THREE.MathUtils;
const COLORS = {
  ruhe: [0xffc27a, 0xffb060, 0xffd49a, 0xffa860],
  walzer: [0xffb347, 0xff7a3d, 0xffd27a, 0xff6a6a],
  polka: [0xff3d7f, 0x3dd6ff, 0xffd23d, 0x7dff6a, 0xb06bff, 0xff8a3d],
  disco: [0xff2bd0, 0x2bd8ff, 0x8a5bff, 0x3dffb0],
};
// Ein Lichtbild: wohin der Scheinwerfer i zielt (u, v von -1..1 über der Tanzfläche), Farbe, Kegel- und Fleckstärke
const SCENES = {
  ruhe: (i, t) => ({ u: (i - 1.5) * 0.55 + Math.sin(t * 0.16 + i * 2) * 0.12, v: Math.cos(t * 0.13 + i) * 0.25, c: COLORS.ruhe[i], beam: 0.05, spot: 0.22 }),
  walzer: (i, t, beat) => {   // langsam wandernde warme Spots, atmen im Dreiertakt
    const a = t * 0.32 + i * Math.PI / 2, breathe = 0.5 + 0.5 * Math.cos((beat / 3) * Math.PI * 2);
    return { u: Math.sin(a) * 0.9, v: Math.cos(a * 0.8 + i) * 0.8, c: COLORS.walzer[(i + Math.floor(beat / 12)) % 4], beam: 0.085 + 0.025 * breathe, spot: 0.4 + 0.12 * breathe };
  },
  polka: (i, t, beat) => {   // bunte Kegel, springen und wechseln die Farbe im Takt
    const b = Math.floor(beat), pulse = Math.pow(1 - (beat - b), 3), s = (b + i) % 4;
    return { u: [-0.85, 0.3, 0.85, -0.3][s], v: [-0.5, 0.7, -0.7, 0.5][(s + (b >> 2)) % 4], c: COLORS.polka[(i + b) % 6], beam: 0.08 + 0.07 * pulse, spot: 0.32 + 0.35 * pulse };
  },
  disco: (i, t, beat) => {   // schnelle Spots, paarweise gegenläufig
    const b = Math.floor(beat), pulse = Math.pow(1 - (beat - b), 2), a = t * 2.1 * (i % 2 ? -1 : 1) + i * 1.6;
    return { u: Math.sin(a), v: Math.sin(a * 1.7 + i), c: COLORS.disco[(i + (b >> 1)) % 4], beam: 0.085 + 0.08 * pulse, spot: 0.35 + 0.35 * pulse };
  },
};

// Kegel mit weichen Rändern: hell, wo man längs durch viel Licht schaut, zum Rand, zum Boden und direkt vor der Kamera ausblendend
function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vP; varying float vH;
      void main() { vH = position.z; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec3 vN; varying vec3 vP; varying float vH;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vP))), 1.9);
        float fade = mix(1.0, 0.12, smoothstep(0.0, 1.0, vH)) * (1.0 - smoothstep(0.82, 1.0, vH));
        gl_FragColor = vec4(color, strength * edge * fade * smoothstep(0.3, 1.8, length(vP)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export function createPartylicht({ parent, traverse, floor, deck = 0, glowTex, camera, reduced = false, spread = { x: 2.2, z: 1.6 }, radius = 0.7 }) {
  const grp = new THREE.Group(); parent.add(grp);
  const glow = glowTex();
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); grp.add(o); return o; };
  const additive = (opacity, color = 0xffffff) => new THREE.MeshBasicMaterial({ color, map: glow, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const cone = new THREE.ConeGeometry(1, 1, 28, 6, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);   // Spitze im Ursprung, öffnet nach +z, Länge 1
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const headGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.3, 10), headM = new THREE.MeshLambertMaterial({ color: 0x1a1a22 }), lensGeo = new THREE.CircleGeometry(0.1, 10).rotateX(Math.PI / 2);
  const beams = [], target = new THREE.Vector3(), dir = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const x = traverse.x0 + 0.8 + i * (traverse.x1 - traverse.x0 - 1.6) / (N - 1), y = deck + traverse.y;
    add(headGeo, headM, x, y - 0.22, traverse.z);
    const lens = add(lensGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), x, y - 0.38, traverse.z);
    const m = beamMaterial(), beam = add(cone, m, x, y - 0.35, traverse.z);
    const spot = add(flat, additive(0), floor.x, deck + 0.04, floor.z); spot.scale.setScalar(radius * 2.7);
    beams.push({ beam, m, spot, lens, i, tx: floor.x, tz: floor.z, col: new THREE.Color(COLORS.ruhe[i]) });
  }
  // Strobo: alle Scheinwerfer blitzen zugleich weiß und breit nach unten, der ganze Tanzboden wird hell, die Tänzer werden angestrahlt (treffe)
  const flashTex = (() => { const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), I = g.createImageData(n, n), e = (i) => smoothstep(Math.min(i + 0.5, n - i - 0.5) / n, 0.01, 0.24);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 255 * e(x) * e(y), o = (y * n + x) * 4; I.data[o] = I.data[o + 1] = I.data[o + 2] = v; I.data[o + 3] = 255; }
    g.putImageData(I, 0, 0); return new THREE.CanvasTexture(c); })();   // gleichmäßig hell, nur am Rand weich
  const flashFloor = add(flat, additive(0, 0xe4ecff), floor.x, deck + 0.06, floor.z); flashFloor.material.map = flashTex; flashFloor.scale.set(spread.x * 3, 1, spread.z * 3.4);
  const flashM = beamMaterial(), flashBeams = new THREE.Group(); flashM.uniforms.color.value.setHex(0xe4ecff); grp.add(flashBeams);
  for (const B of beams) {
    const m = new THREE.Mesh(cone, flashM), k = B.i / (N - 1) * 2 - 1; m.position.copy(B.beam.position); flashBeams.add(m);
    target.set(floor.x + k * spread.x * 0.7, deck, floor.z + (B.i % 2 ? 0.5 : -0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.subVectors(target, m.position).normalize()); m.scale.set(1.45, 1.45, target.distanceTo(m.position));
  }
  flashFloor.visible = flashBeams.visible = false;
  const uBlitz = { value: 0 }, uVon = { value: new THREE.Vector3(0, 0.7, 0.7) }, blitzM = new Map(), WEISS = new THREE.Color(2.2, 2.3, 2.5);
  /** Figur auf der Tanzfläche: wird beim Blitz von der Traverse her angestrahlt (ohne echte Lichtquelle) */
  function treffe(obj) {
    obj.traverse((o) => {
      const m = o.material; if (!o.isMesh || Array.isArray(m) || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial)) return;
      let k = blitzM.get(m);
      if (!k) {
        k = m.clone(); const alt = m.onBeforeCompile, key = m.customProgramCacheKey();
        k.onBeforeCompile = (sh, r) => { alt.call(k, sh, r); sh.uniforms.uBlitz = uBlitz; sh.uniforms.uVon = uVon;
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBlitz; uniform vec3 uVon;').replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uBlitz * (0.25 + 1.1 * max(0.0, dot(normalize(normal), normalize((viewMatrix * vec4(uVon, 0.0)).xyz))));\n#include <opaque_fragment>'); };
        k.customProgramCacheKey = () => 'partyblitz-' + key; blitzM.set(m, k);
      }
      o.material = k;
    });
  }

  const weight = { ruhe: 1, walzer: 0, polka: 0, disco: 0 };
  let t = 0, flashAt = -1e9, flashBeat = -1, flashes = 0, flashNow = 0;
  const center = new THREE.Vector3(), cam = new THREE.Vector3(), rel = new THREE.Vector3(), col = new THREE.Color(), tmp = new THREE.Color();

  function update(dt, { style = 'polka', beat = 0, music = false } = {}) {
    parent.updateWorldMatrix(true, false);
    const dist = center.set(floor.x, deck, floor.z).applyMatrix4(parent.matrixWorld).distanceTo(camera.position);
    grp.visible = dist < NEAR; if (!grp.visible) return;
    t += dt * (reduced ? 0.4 : 1);
    beat = Math.max(0, beat || 0);   // vor dem ersten Schlag ist er negativ – damit gäbe es keine gültigen Listenplätze (NaN)
    const now = music && SCENES[style] ? style : 'ruhe';
    let sum = 0;
    for (const k in weight) { weight[k] += ((k === now ? 1 : 0) - weight[k]) * Math.min(1, dt * 1.6); sum += weight[k]; }
    const close = 0.6 + 0.4 * smoothstep(dist, 4, 9);   // direkt an der Tanzfläche summieren sich die Kegel zu Dunst: dort etwas zurücknehmen
    parent.worldToLocal(cam.copy(camera.position));
    for (const B of beams) {
      let u = 0, v = 0, bs = 0, ss = 0; col.setRGB(0, 0, 0);
      for (const k in weight) {
        const w = weight[k] / sum; if (w < 0.004) continue;
        const S = SCENES[k](B.i, t, beat);
        u += S.u * w; v += S.v * w; bs += S.beam * w; ss += S.spot * w; col.add(tmp.setHex(S.c).multiplyScalar(w));
      }
      const follow = Math.min(1, dt * 9);   // Sprünge im Takt als rasche Schwenks
      B.tx += (floor.x + u * spread.x - B.tx) * follow; B.tz += (floor.z + v * spread.z - B.tz) * follow; B.col.lerp(col, Math.min(1, dt * 12));
      B.m.uniforms.color.value.copy(B.col); B.lens.material.color.copy(B.col); B.spot.material.color.copy(B.col);
      target.set(B.tx, deck, B.tz); dir.subVectors(target, B.beam.position); const L = dir.length(); dir.divideScalar(L);
      B.beam.scale.set(radius, radius, L); B.beam.lookAt(parent.localToWorld(target));
      // Steht die Kamera im Kegel (oder dicht daran), wird er durchsichtiger, damit er nicht die Sicht zudeckt
      rel.subVectors(cam, B.beam.position); const h = rel.dot(dir) / L, off = rel.addScaledVector(dir, -h * L).length() - radius * clamp(h, 0, 1);
      const clear = h > -0.1 && h < 1.6 ? smoothstep(off, 0, 0.6) : 1;
      B.m.uniforms.strength.value = bs * 3.1 * (0.2 + 0.8 * clear) * close;
      B.spot.position.x = B.tx; B.spot.position.z = B.tz; B.spot.material.opacity = Math.min(1, ss * 1.25);
    }
    // Strobo nur bei Disco, in Passagen (zwei Takte Pause, zwei Takte Blitze auf jeden Schlag), nur in der Nähe und nie öfter als alle STROBE_GAP Sekunden
    const b = Math.floor(beat), s = performance.now() / 1000;
    if (strobe && now === 'disco' && weight.disco / sum > 0.8 && dist < STROBE_NEAR && b % 16 >= 8 && b !== flashBeat && s - flashAt >= STROBE_GAP) { flashAt = s; flashBeat = b; flashes++; }
    const f = flashNow = strobe && s - flashAt < 0.18 ? Math.min(1, (s - flashAt) / 0.03) * (1 - (s - flashAt) / 0.18) ** 0.7 : 0;
    flashFloor.visible = flashBeams.visible = f > 0.01; flashFloor.material.opacity = 0.62 * f; flashM.uniforms.strength.value = 0.42 * f * close; uBlitz.value = 0.75 * f;
    if (f > 0.01) { uVon.value.set((traverse.x0 + traverse.x1) / 2 - floor.x, traverse.y, traverse.z - floor.z).transformDirection(parent.matrixWorld); for (const B of beams) B.lens.material.color.lerp(WEISS, f); }
  }
  return { group: grp, update, treffe, info: () => ({ weight: { ...weight }, flashes, flash: +flashNow.toFixed(2), visible: grp.visible }) };
}
