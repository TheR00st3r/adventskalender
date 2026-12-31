// Laternenweg vom Dorf zur Arena der Skisprungschanze (Verlauf und Plätze: PLAETZE.schanzenweg): breiter gewalzter Weg fürs Gehen und fürs Schneemobil, Laternen ohne echte Lichtquellen,
// Abstellplatz und ein Abzweig vor der Arena herum zur Talstation des Schrägaufzugs. Dazu das Anfeuern mit Kuhglocken und Ratschen von den Tribünen (schanzenanlage.js), auch wenn die Springer
// (springer.js) dran sind. wegBoden() legt den Weg als ebene Trasse ins Gelände. Alles liegt in Stücken (chunk), die nur in Sichtweite gezeichnet werden.
import * as THREE from 'three';
import { winter, lampSnow } from './schneelicht.js';
import { lamp } from './handwerk.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drapeOnGrid } from './geom.js';
import { kotaWay } from './kota.js';
import { PLAETZE } from './plaetze.js';

const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cvs = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
function bake(parts) {   // [Geometrie, Farbe] mit Vertexfarben zu einem Netz
  return mergeGeometries(parts.map(([g, c]) => {
    g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }), false);
}
const box = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), cyl = (r1, r2, h, x, y, z, n = 7) => new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z);
const HOLZ = 0x8a5a34, DUNKEL = 0x5b3820, SCHNEE = 0xf0f5ff, ROT = 0xc4262e, EISEN = 0x3c2a1c, WARM = 0xffe0ee;   // WARM = Schnee im Laternenschein

export const planSchanzenweg = () => { const P = PLAETZE.schanzenweg; return { ...P, way: kotaWay(P.pts.map(([x, z]) => ({ x, z }))), abzweig: kotaWay(P.steg.map(([x, z]) => ({ x, z }))) }; };
/** Trasse im Gelände: base(x, z) = Boden vorher, rail(x, z) = Abstand zum Gleis. Ergebnis f(x, z, h) → neue Höhe; f.on(x, z) = dort wird überhaupt etwas verändert.
    Der Weg ist quer eben und längs höchstens boden.steil geneigt, bergseitig Einschnitt, talseitig Damm, beides läuft weich aus; am Gleis und am Dorfrand bleibt der Boden. */
export function wegBoden(base, rail) {
  const { way, boden: K, frei: FREI } = planSchanzenweg(), RAND = K.rand;
  const arena = (x, z) => Math.min(...FREI.map(([x0, x1, z0, z1]) => ss(0.3, 4, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)))));   // 0 an der Arena: deren Tribünen und Banden stehen auf dem unveränderten Boden
  // Längsprofil in Metern: Mittel aus „nur abtragen“ und „nur auffüllen“ (beide halten die Höchstneigung ein), geglättet; feste Höhen am Anfang, am Gleis (dort 5 m eben) und am Ende
  const N = Math.ceil(way.len), P = Array.from({ length: N + 1 }, (_, i) => way.at(i)), h0 = P.map((p) => base(p.x, p.z)), g = K.steil;
  let iR = 0, best = 1e9; P.forEach((p, i) => { const d = rail(p.x, p.z); if (d < best) { best = d; iR = i; } });
  const fest = [[0, h0[0], 12], [iR, h0[iR], 5], [N, h0[N], 6]], halte = (H, k = 1) => H.map((h, i) => { for (const [j, y, m] of fest) { const w = g * k * Math.max(0, Math.abs(i - j) - m); h = Math.max(y - w, Math.min(y + w, h)); } return h; });
  const lo = halte(h0), hi = lo.slice(); for (let i = 1; i <= N; i++) { lo[i] = Math.min(lo[i], lo[i - 1] + g); hi[i] = Math.max(hi[i], hi[i - 1] - g); } for (let i = N - 1; i >= 0; i--) { lo[i] = Math.min(lo[i], lo[i + 1] + g); hi[i] = Math.max(hi[i], hi[i + 1] - g); }
  const mid = lo.map((h, i) => (h + hi[i]) / 2), Y = halte(mid.map((_, i) => { let a = 0, w = 0; for (let k = -9; k <= 9; k++) { const q = Math.exp(-k * k / 24); a += q * mid[Math.max(0, Math.min(N, i + k))]; w += q; } return a / w; }), 1.06);
  const CELL = 8, grid = new Map(), key = (i, j) => i * 1000 + j;   // Raster: welche Wegstücke liegen in der Nähe
  for (let i = 0; i < N; i++) { const a = P[i], b = P[i + 1]; for (let u = Math.floor((Math.min(a.x, b.x) - RAND) / CELL); u <= Math.floor((Math.max(a.x, b.x) + RAND) / CELL); u++) for (let v = Math.floor((Math.min(a.z, b.z) - RAND) / CELL); v <= Math.floor((Math.max(a.z, b.z) + RAND) / CELL); v++) { const k = key(u, v); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } }
  const nah = (x, z) => {
    const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!list) return null; let bd = RAND * RAND, bi = -1, bt = 0;
    for (const i of list) { const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))), q = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2; if (q < bd) { bd = q; bi = i; bt = t; } }
    return bi < 0 ? null : { d: Math.sqrt(bd), i: bi, y: Y[bi] + (Y[bi + 1] - Y[bi]) * bt };
  };
  const f = (x, z, h) => {
    if (x < 20 || z > 5 || z < -110) return h;
    const q = nah(x, z); if (!q) return h;
    let w = 1 - ss(K.eben, RAND, q.d); if (q.i < 14) w *= ss(4, 14, q.i); if (Math.abs(q.i - iR) < 24) w *= ss(2.6, 4.4, rail(x, z)); return h + (q.y - h) * w * arena(x, z);
  };
  f.on = (x, z) => x >= 20 && z <= 5 && z >= -110 && !!nah(x, z); f.gleis = iR; f.profil = Y; return f;
}

/** env: free(x, z, r) = dort darf eine Laterne stehen; rail(x, z) = Abstand zum Gleis; fein(x0, x1, z0, z1) = dort liegt feiner Boden; jump = Schanze (skisprung.js) */
export function createSchanzenweg(env) {
  const { scene, camera, player, meshH, glowTex, playerBlockers, free, rail, fein, jump, springer, audio } = env, plan = planSchanzenweg(), { way, abzweig, breite: B, platz } = plan, H = (x, z) => meshH(x, z);
  const chunks = [], fern = [];   // { g, x, z, r }; fern = einzelne Gruppen anderer Module, die nur in Sichtweite gezeichnet werden (geparkte Mobile)
  const chunk = (x, z, r) => { const g = new THREE.Group(); scene.add(g); const c = { g, x, z, r }; chunks.push(c); return c; };
  const glowMat = new Map(), glow = (g, x, y, z, s, o) => { let m = glowMat.get(o); if (!m) glowMat.set(o, (m = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb050, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }))); const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.set(s, s, 1); g.add(sp); };
  const solid = lam(0xffffff, { vertexColors: true }), wallMat = lam(0xffffff, { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), warm = new THREE.MeshBasicMaterial({ color: hot(0xffc766, 1.9) });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: winter ? .08 : .24, depthWrite: false, blending: THREE.AdditiveBlending });   // ohne polygonOffset: sonst schiene der Lichtfleck durch Schneehügel, Wälle und Pfostenfüße

  // Auflage auf dem gezeichneten Boden: auf feinem Boden (0,5 m) auch in dessen Dreiecke zerlegt, sonst stäche er durch
  function auflage(src, lift) {
    src.computeBoundingBox(); const b = src.boundingBox, X = meshH.axis; if (!fein(b.min.x, b.max.x, b.min.z, b.max.z)) return drapeOnGrid(src, X, meshH, lift);
    const lo = Math.min(b.min.x, b.min.z), hi = Math.max(b.max.x, b.max.z), ax = []; for (let i = 0; i < X.length - 1; i++) if (X[i + 1] >= lo && X[i] <= hi) for (let v = X[i]; v < X[i + 1] - 1e-6; v += 0.5) ax.push(v); ax.push(ax.at(-1) + 0.5); return drapeOnGrid(src, ax, meshH, lift);
  }

  // ---- Belag: gewalzter Schnee mit Raupenrillen, an den Rändern ausgefranst; deckungsgleich auf dem Bodengitter ----
  const tex = cvs(256, 256, (g, w, h) => {
    g.fillStyle = '#cfd8ee'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(120,136,186,.28)'; for (const x of [58, 152]) g.fillRect(x, y, 46, 3); }   // Kettenspur des Schneemobils
    for (let i = 0; i < 240; i++) { g.fillStyle = i % 3 ? 'rgba(244,248,255,.5)' : 'rgba(120,132,176,.25)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 1 + Math.random() * 4, 0, 0, 7); g.fill(); }
    const im = g.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.min(x, w - 1 - x) / (w - 1), n = 0.03 * Math.sin(y * 0.147) + 0.02 * Math.sin(y * 0.393); im.data[(y * w + x) * 4 + 3] = 242 * ss(0.01, 0.14 + n, u); } g.putImageData(im, 0, 0);
  }); tex.wrapT = THREE.RepeatWrapping;
  const belag = lam(0xffffff, { map: tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0x1a2448, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const driftMat=winter && wallMat.clone();
  if (winter) {
    winter.snowbank(driftMat);
    // Glatter, festgetretener Schnee mit weich auslaufenden Rändern.
    belag.onBeforeCompile=sh=>{
      sh.uniforms.uWinter=winter.amount;
      sh.fragmentShader='uniform float uWinter;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 st=vMapUv;
        float x=abs(st.x-.5);
        float meander=sin(st.y*2.7+st.x*5.)+.45*sin(st.y*8.6);
        float edge=.465+.023*meander;
        vec3 frost=vec3(.51,.605,.83)*(1.+.7*flakes(vTrail)+.026*meander);
        float weight=.73-.26*smoothstep(8.,25.,length(vViewPosition));
        diffuseColor=mix(diffuseColor,vec4(frost,weight*(1.-smoothstep(.10,edge,x))),uWinter);`);
      winter.roadLight(sh);
    };
  }
  const side = (d, off) => { const p = way.at(d); return { x: p.x + p.nx * off, z: p.z + p.nz * off, p }; };
  function flaeche(g, pos, uv, idx, fade) {
    const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); src.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); src.setIndex(idx);
    const dg = auflage(src, 0.04), P = dg.attributes.position, col = []; for (let i = 0; i < P.count; i++) col.push(1, 1, 1, fade ? fade(P.getX(i), P.getZ(i)) : 1);
    dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); const m = new THREE.Mesh(dg, belag); m.renderOrder = 2; g.add(m);
  }
  const STUECK = 40, n = Math.ceil(way.len / STUECK), segs = [];
  for (let k = 0; k < n; k++) {
    const d0 = way.len*k/n, d1 = way.len*(k+1)/n, mid = way.at((d0+d1)/2);
    const c = chunk(mid.x, mid.z, STUECK/2+4);
    segs.push({d0,d1,c});
    const original = strip(false);
    if (winter) winter.swap(original,strip(true));

    function strip(curved) {
      const group = new THREE.Group();
      c.g.add(group);
      // Gemeinsamer Bogen für die Schneedecke und beide Ränder. An den
      // Anschlüssen und am Bahnübergang bleibt die ursprüngliche Trasse.
      function edge(d,s) {
        if (!curved) return s*B/2;
        const p=way.at(d);
        const blend=ss(3,14,Math.min(d,way.len-d))*ss(4,10,rail(p.x,p.z));
        const sway=.95*Math.sin(.18*d-.61)+.14*Math.sin(.31*d-.4);
        const drift=.12*Math.cos(.36*d+s)+.05*Math.sin(.65*d+2*s);
        return s*B/2+blend*(sway+s*drift);
      }
      const N=Math.ceil((d1-d0)/(curved ? .48:1.2)), pos=[], uv=[], idx=[];
      for(let i=0;i<=N;i++){
        const d=d0+(d1-d0)*i/N, left=edge(d,-1), right=edge(d,1);
        for(const u of [0,.5,1]){
          const q=side(d,left+(right-left)*u);
          pos.push(q.x,0,q.z); uv.push(u,d/3);
        }
        if(i<N) for(const a of [i*3,i*3+1]) idx.push(a,a+1,a+3,a+1,a+4,a+3);
      }
      flaeche(group,pos,uv,idx,(x,z)=>ss(0,2.5,Math.hypot(x-way.a.x,z-way.a.z))*ss(0,2.5,Math.hypot(x-way.b.x,z-way.b.z)));
      const wall=[];
      for(const s of [-1,1]){
        let run=[];
        const M=curved?12:5;
        function flush(){
          const L=run.length, vorn=run[0]===d0 && k>0, hinten=run.at(-1)>=d1 && k<n-1;
          if(L>8 || (L>2 && (vorn||hinten))){
            const p=[],ix=[],weights=[];
            run.forEach((d,i)=>{
              const e=(vorn?1:ss(0,5,i))*(hinten?1:ss(0,5,L-1-i));
              const h=curved ? .16+.041*Math.sin(d*.72+s)+.022*Math.sin(d*1.22-s)
                : .13+.05*Math.sin(d*1.3+s)+.03*Math.sin(d*3.1);
              const width=curved ? 1.34+.16*Math.sin(.61*d+s)+.09*Math.cos(d*1.12) : .75;
              const start=edge(d,s);
              for(let j=0;j<=M;j++){
                const t=j/M, q=side(d,start+s*(width*t-(curved ? .34:.12)));
                // Eine flache Tangente an beiden Füßen lässt die Kuppe auslaufen.
                const arc=Math.sin(Math.PI*t), rise=curved?arc*arc:arc;
                const y=curved ? .017+h*e*rise : -.02-.14*(1-e)+h*e*rise;
                p.push(q.x,H(q.x,q.z)+y,q.z);
                if(curved) weights.push(ss(0,.37,rise)*e);
              }
              if(i<L-1) for(let j=0;j<M;j++){
                const a=i*(M+1)+j,b=a+M+1;
                ix.push(...(s>0?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]));
              }
            });
            const g=new THREE.BufferGeometry();
            g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
            if(curved) g.setAttribute('bankFade',new THREE.Float32BufferAttribute(weights,1));
            g.setIndex(ix); g.computeVertexNormals();
            if(g.attributes.normal.getY(8)<0){
              for(let i=0;i<ix.length;i+=3) [ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];
              g.setIndex(ix); g.computeVertexNormals();
            }
            wall.push([g,SCHNEE]);
          }
          run=[];
        }
        for(let i=0,m=Math.round((d1-d0)/.5);i<=m;i++){
          const d=i===m?d1:d0+(d1-d0)*i/m, q=side(d,edge(d,s));
          if(d<3 || d>way.len-2 || Math.abs(q.z-platz.z)<platz.t/2 && q.x<way.at(d).x ||
            abzweig.pts.some(p=>Math.hypot(p.x-q.x,p.z-q.z)<2) || rail(q.x,q.z)<4 || !free(q.x,q.z,.3)) flush();
          else run.push(d);
        }
        flush();
      }
      if(wall.length){
        const geo=curved ? mergeGeometries(wall.map(([g])=>g)) : bake(wall);
        const bank=new THREE.Mesh(geo,curved?driftMat:wallMat);
        if(curved) bank.renderOrder=3;
        group.add(bank);
      }
      return group;
    }
  }

  // ---- Laternen: hohe Pfosten, abwechselnd links und rechts, keine echten Lichtquellen ----
  const lamps = [];
  // Schneehügel um den Pfosten: jeder Punkt folgt dem gezeichneten Boden, am Hang steht so kein Rand in der Luft
  const haufen = (x, z) => { const g = new THREE.SphereGeometry(0.42, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = x + p.getX(i), v = z + p.getZ(i); p.setXYZ(i, u, H(u, v) - 0.03 + p.getY(i) * 0.36, v); } g.computeVertexNormals(); return g; };
  function laterne(c, x, z, h = 2.15) {
    if (winter) {
      if (!c.old) {
        const g = new THREE.Group();
        c.old = { parts:[], warm:[], pools:c.pools, c:{g} };
        c.modern = new THREE.Group();
        c.posts = [];
        c.c.g.add(g,c.modern);
        winter.swap(g,c.modern);
      }
      const post=lamp(c.modern,x,H(x,z),z,glowTex);
      c.posts.push({x,z});
      winter.register(post.children[0].geometry,x,z);
      c=c.old;
    }
    const y = H(x, z); c.parts.push([cyl(0.055, 0.08, h + 0.3, x, y + h / 2 - 0.15, z), HOLZ], [box(0.3, 0.05, 0.3, x, y + h, z), EISEN], [new THREE.ConeGeometry(0.27, 0.2, 4).rotateY(Math.PI / 4).translate(x, y + h + 0.44, z), SCHNEE], [new THREE.TorusGeometry(0.1, 0.03, 5, 10).rotateX(Math.PI / 2).translate(x, y + h - 0.2, z), ROT], [haufen(x, z), WARM]);
    c.warm.push(box(0.2, 0.28, 0.2, x, y + h + 0.17, z)); c.pools.push(auflage(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2).translate(x, 0, z), 0.004)); glow(c.c.g, x, y + h + 0.17, z, 2.3, 0.36);
    playerBlockers.push({ x, z, r: 0.16 }); lamps.push({ x, z });
  }
  for (const s of segs) Object.assign(s, { parts: [], warm: [], pools: [] });
  for (let d = 6, k = 0; d < way.len - 8; d += plan.laterne, k++) {
    let done = false;
    for (const dd of [0, 2, -2, 4]) { for (const sd of k % 2 ? [1, -1] : [-1, 1]) {
      const q = side(d + dd, sd * (B / 2 + 2.3)); if (rail(q.x, q.z) < 4.5 || Math.abs(q.z - platz.z) < platz.t / 2 + 1 && Math.abs(q.x - platz.x) < 8 || !free(q.x, q.z, 0.4) || [...way.pts, ...abzweig.pts].some((p) => Math.hypot(p.x - q.x, p.z - q.z) < B / 2 + 0.4)) continue;
      laterne(segs.find((s) => d + dd <= s.d1) || segs.at(-1), q.x, q.z); done = true; break;
    } if (done) break; }
  }

  // Junge Tannen als durchlaufbares Unterholz außerhalb der Fahrspur.
  if (winter) {
    const pine = winter.firModel(false,1,18);
    for (const s of segs) {
      const poses = [];
      for (let d=s.d0+4;d<s.d1-3;d+=12.6) {
        if (d<15 || d>way.len-30) continue;
        const sign = Math.sin(d*1.7)>0?1:-1;
        for (const [delta,off,size] of [[0,6.6,1.35],[2.7,5,.81],[-2.8,8.2,1.02]]) {
          const {x,z} = side(d+delta,sign*(B/2+off+1.1*Math.sin(d)));
          if (rail(x,z)<5 || !free(x,z,1) || lamps.some(l=>Math.hypot(l.x-x,l.z-z)<1.5)) continue;
          const o = new THREE.Object3D();
          o.position.set(x,H(x,z)-.13,z); o.rotation.y=d;
          o.scale.setScalar(size*(1+.24*Math.cos(x))); o.updateMatrix();
          poses.push(o.matrix);
          winter.register(pine,x,z,o.scale.y,true);
        }
      }
      if (poses.length) {
        const firs = new THREE.InstancedMesh(pine,solid,poses.length);
        poses.forEach((m,i)=>firs.setMatrixAt(i,m));
        s.c.g.add(firs);
        winter.swap(null,firs);
      }
    }
  }

  // ---- Abstellplatz ----
  const U = chunk(200, -92, 34), seat = { c: U, parts: [], warm: [], pools: [] }; segs.push(seat);
  { const { x, z, b, t } = platz, N = 6, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) for (const [o, u] of [[-0.5, 0], [0, 0.5], [0.5, 1]]) { const q = z - t / 2 + t * i / N, w = way.pts.reduce((a, p) => (Math.abs(p.z - q) < Math.abs(a.z - q) ? p : a)).x; pos.push(o > 0 && Math.abs(q - z) < t / 2 - 0.5 ? w - B / 2 + 0.7 : x + o * (b + 1), 0, q); uv.push(u, i * t / N / 3); }   // zum Weg hin offen
    for (let i = 0; i < N; i++) for (const a of [i * 3, i * 3 + 1]) idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    flaeche(U.g, pos, uv, idx, (_, q) => ss(0, 1.5, t / 2 - Math.abs(q - z)));
    for (let i = 0; i <= 4; i++) { const q = z - t / 2 + t * i / 4, px = x - b / 2, y = H(px, q); seat.parts.push([box(0.13, 1.1, 0.13, px, y + 0.4, q), DUNKEL], [box(0.2, 0.07, 0.2, px, y + 0.98, q), SCHNEE]); playerBlockers.push({ x: px, z: q, r: 0.3 }); if (i < 4) { const y1 = H(px, q + t / 4), g = new THREE.BoxGeometry(0.08, 0.12, t / 4).rotateX(-Math.atan2(y1 - y, t / 4)).translate(px, (y + y1) / 2 + 0.7, q + t / 8); seat.parts.push([g, HOLZ]); for (const f of [0.33, 0.67]) playerBlockers.push({ x: px, z: q + t / 4 * f, r: 0.35 }); } }
    laterne(seat, x - b / 2 + 0.5, z - t / 2 - 0.7); laterne(seat, x - b / 2 + 0.5, z + t / 2 + 0.7);
    schild(U.g, x - b / 2 + 0.35, z, Math.PI / 2, '🏍️ Abstellplatz', 1.5); }
  // Schild an zwei Pfosten bzw. einem Pfosten, Vorderseite nach yaw
  function schild(g, x, z, yaw, text, w = 1.7, hoch = 1.5) {
    const y = H(x, z), t = cvs(512, 128, (c) => { c.fillStyle = '#2a3a6e'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#ffe9b0'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 116); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let px = 60; do c.font = `bold ${px}px Georgia, serif`; while (c.measureText(text).width > 460 && (px -= 3) > 24); c.fillText(text, 256, 68); });
    const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = yaw; g.add(s);
    s.add(new THREE.Mesh(bake([[box(0.11, hoch + 0.4, 0.11, 0, hoch / 2 - 0.05, 0), HOLZ], [box(0.18, 0.07, 0.18, 0, hoch + 0.18, 0), SCHNEE], [box(w + 0.08, w / 4 + 0.08, 0.05, 0, hoch - 0.1, 0.07), DUNKEL]]), solid));
    const m = new THREE.MeshBasicMaterial({ map: t }), b = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), m); b.position.set(0, hoch - 0.1, 0.1); s.add(b);
    playerBlockers.push({ x, z, r: 0.18 }); return s;
  }
  { const q = side(3.4, -(B / 2 + 1.9)), p = q.p; schild(segs[0].c.g, q.x, q.z, Math.atan2(-p.tx, -p.tz), '🎿 Skisprung'); }   // Wegweiser am Ringweg, zum Dorf gedreht

  // Abzweig zur Talstation des Schrägaufzugs
  { const pos = [], uv = [], idx = [], N = Math.ceil(abzweig.len / 1.2); for (let i = 0; i <= N; i++) { const p = abzweig.at(abzweig.len * i / N); for (const [o, u] of [[-0.5, 0], [0, 0.5], [0.5, 1]]) { pos.push(p.x + p.nx * o * 3, 0, p.z + p.nz * o * 3); uv.push(u, abzweig.len * i / N / 3); } if (i < N) for (const a of [i * 3, i * 3 + 1]) idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    flaeche(U.g, pos, uv, idx, (x, z) => ss(0, 2, Math.hypot(x - abzweig.a.x, z - abzweig.a.z)) * ss(0, 1.5, Math.hypot(x - abzweig.b.x, z - abzweig.b.z))); }

  // Laternen und Schilder am Abzweig
  for (let d = 9, k = 0; d < abzweig.len - 5; d += 11, k++) { const p = abzweig.at(d), s = k % 2 ? 1 : -1, x = p.x + p.nx * s * 2.5, z = p.z + p.nz * s * 2.5; if (free(x, z, 0.4)) laterne(seat, x, z); }
  { const p = abzweig.at(4), q = [p.x + p.nx * 2.3, p.z + p.nz * 2.3]; schild(U.g, ...q, Math.atan2(-p.tx, -p.tz), '🚠 Zum Aufzug', 1.7, 1.7); }
  { const [x, z] = [182, -98.2]; schild(U.g, x, z, 0, '👏 Zur Tribüne', 1.6, 1.7); }

  for (const s of segs) {
    if (s.posts) s.modern.add(lampSnow(s.posts,H));
    if (s.old) s.old.c.g.add(new THREE.Mesh(bake(s.old.parts),solid),
      new THREE.Mesh(mergeGeometries(s.old.warm.map(g=>g.index?g.toNonIndexed():g)),warm));
    if (s.parts.length) s.c.g.add(new THREE.Mesh(bake(s.parts), s.mat || solid)); if (s.warm.length) s.c.g.add(new THREE.Mesh(mergeGeometries(s.warm.map((g) => (g.index ? g.toNonIndexed() : g))), warm));
    if (s.pools.length) { const m = new THREE.Mesh(mergeGeometries(s.pools), poolMat); m.renderOrder = 3; s.c.g.add(m); }
  }
  // ---- Anfeuern mit Kuhglocken und Ratschen von den Tribünen: im Anlauf leise, ab dem Absprung laut, nach der Landung Jubel, der ausklingt; beim Sturz still. Wer springt, hört es überall, oben nur gedämpft.
  // Bei den Springern (springer.js) verhaltener, nicht bei jedem Sprung und nur in der Nähe. Die Stimmung der Figuren (anlage.mood) läuft dabei mit, ohne den lauten Publikumston des eigenen Sprungs ----
  const MITTE = { x: 203, z: -110 }, TRIB = [{ key: 'trib-w', x: 185, z: -112 }, { key: 'trib-o', x: 220, z: -103 }];
  const krach = [560, 0, 720, 410, 0].map((f0, i) => ({ ratsche: !f0, f0, ph: i * 1.3, los: 0, pause: i * 0.4, ort: TRIB[i % 2] }));
  const J = { phase: 'off', cheers: 0, last: null, jubel: 0 }, K = { phase: null, nr: -1, cheers: 0, jubel: 0 }; let near = false, laerm = 0, still = true;
  const andere = () => (jump.on ? null : springer?.schau) || null, mood = (kind, t) => { const m = jump.anlage.mood; m.kind = kind; m.t = t; };
  function watch(dt) {
    J.jubel = Math.max(0, J.jubel - dt); const ph = jump.phase; if (ph === J.phase) return; J.phase = ph;
    if (ph === 'outrun') { J.last = jump.info().result?.dist || 0; J.cheers++; J.jubel = J.last >= 70 ? 7 : 4.5; } if (ph === 'crashed') { J.last = 0; J.jubel = 0; }
  }
  function betrieb(q, dt) {
    K.jubel = Math.max(0, K.jubel - dt); const ph = q ? q.phase : null; if (ph === K.phase && (!q || q.nr === K.nr)) return; K.phase = ph; K.nr = q ? q.nr : -1;
    if (ph === 'flight' && q.laut) mood('spannung', 3); if (ph === 'outrun') { K.cheers++; K.jubel = 2.6; mood('jubel', q.laut ? 2.6 : 1.4); }
  }
  const leise = (q) => (!q || !q.laut || !near ? 0 : q.phase === 'inrun' ? 0.16 : q.phase === 'flight' ? 0.45 : 0.42 * Math.min(1, K.jubel)) * (1 - ss(50, 75, Math.hypot(camera.position.x - MITTE.x, camera.position.z - MITTE.z)));
  const LAUT = { ready: 0.3, inrun: 0.4, flight: 1, flare: 1 };
  function anfeuern(dt) {
    const ph = J.phase, sturz = ph === 'crash' || ph === 'crashed' || (ph === 'result' && !J.last), jubel = ph === 'outrun' || ph === 'result' ? Math.min(1, J.jubel / 3) : 0;
    const ziel = ph === 'off' ? leise(andere()) : sturz ? 0 : ph === 'inrun' && jump.info().take ? 0.7 : LAUT[ph] ?? jubel; laerm += (ziel - laerm) * Math.min(1, dt * (ziel < laerm ? 5 : 3)); if (ziel === 0 && laerm < 0.02) laerm = 0;
    const nah = 1 - ss(30, 190, Math.hypot(camera.position.x - MITTE.x, camera.position.y - 6, camera.position.z - MITTE.z));   // weit weg dumpfer; Lautstärke und Richtung kommen von den Tribünen
    if (laerm > 0) { audio?.anfeuern?.(laerm, nah); still = false; } else if (!still) { audio?.anfeuern?.(0); still = true; }
    for (const k of krach) {
      if (k.ratsche) {   // schwungweise: gut eine Sekunde drehen, kurz absetzen
        if (k.los > 0) k.los -= dt; else if (laerm > 0.12 && (k.pause -= dt) <= 0) { k.los = 0.8 + Math.random() * 0.7; k.pause = (0.25 + Math.random() * 0.4) / Math.max(0.4, laerm); audio?.ratsche?.(k.los, 0.45 + 0.35 * laerm, k.ort); }
      } else if (laerm > 0.12) { const a = Math.floor(k.ph / Math.PI); k.ph += dt * (k.f0 < 500 ? 9 : 12.5) * (0.75 + 0.25 * laerm); if (Math.floor(k.ph / Math.PI) > a) audio?.kuhglocke?.(k.f0, 0.45 + 0.35 * laerm, k.ort); }
    }
  }
  let weit = 0;   // während des Sprungs (0 … 1): vom Tisch aus sieht man bis in den Auslauf hinunter
  function tick(dt) {
    weit = Math.max(0, Math.min(1, weit + (jump.on ? dt * 1.5 : -dt * 2))); const far = scene.fog?.far ?? 115, cx = camera.position.x, cz = camera.position.z;
    for (const c of chunks) { const v = Math.hypot(c.x - cx, c.z - cz) < far + c.r; if (c.g.visible !== v) c.g.visible = v; }
    for (const g of fern) g.visible = Math.hypot(g.position.x - cx, g.position.z - cz) < far + 4;
    near = Math.hypot(MITTE.x - cx, MITTE.z - cz) < 95; watch(dt); betrieb(andere(), dt); anfeuern(dt);
  }
  tick(0);
  // Sicht in der Arena: hier reicht der Blick bis zum Schanzentisch (0 … 1, außerhalb unverändert)
  const clear = () => Math.max(weit, 1 - ss(30, 52, Math.hypot(player.x - MITTE.x, player.z - MITTE.z - 6)));
  const onWay = (x, z) => [way.pts, abzweig.pts].some((L) => L.some((p, i) => { const q = L[i + 1] || p, dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p.x - dx * t, z - p.z - dz * t) < B / 2 + 0.8; }));
  return {
    plan, way, lamps, fern, tick, clear, onWay,
    parts: () => chunks.map((c) => c.g),
    place: { x: 200, z: -84, platz: { x: platz.x, z: platz.z }, way: [...way.pts, ...abzweig.pts].map((p) => [p.x, p.z]) },
    info: () => ({ len: way.len, lamps: lamps.length, phase: J.phase, cheers: J.cheers, last: J.last, betrieb: { ...K }, laerm, near }),
  };
}
