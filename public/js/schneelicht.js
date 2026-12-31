// Nur mit ?stil. Eine Szene, ein gemeinsamer Mischwert, keine zweite Render-Pipeline.
import * as THREE from 'three';

import { shadowField } from './schatten.js';
import { lamp } from './handwerk.js';

const fixed=[], swaps = [];
let field;
function register(geo,x,z,scale=1,fir=false,owner=null){
  fixed.push({geo,x,z,scale,fir,owner});
}
function swap(old,modern) {
  swaps.push([old,modern]);
  if (modern) modern.visible = amount.value >= .5;
  if (old) old.visible = amount.value < .5;
}

const query = new URLSearchParams(globalThis.location?.search);
const amount = { value: 0 };
const footprintLight = { value: new THREE.Vector4(0,0,1,0) };
export const winter = query.has('stil') ? { setup, snow, grade, path, house, swap, register, firModel, amount, roadLight, shore, ice, footprintLight, snowbank } : null;

// Der Schatten liegt direkt auf jeder sichtbaren Schnee- und Wegfläche.
// Eine separate Ebene würde an Hügeln und an den Uferpolstern abgeschnitten.
function contactShadow(sh) {
  sh.uniforms.uFootLight=footprintLight;
  sh.vertexShader='varying vec2 vFootXZ;\n'+sh.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    vFootXZ=(modelMatrix*vec4(transformed,1.)).xz;`);
  sh.fragmentShader='varying vec2 vFootXZ; uniform vec4 uFootLight;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 footOffset=(vFootXZ-uFootLight.xy)*uFootLight.z;
    float falloff=max(0.,1.-dot(footOffset,footOffset));
    outgoingLight*=1.-vec3(.75,.72,.56)*falloff*falloff*uFootLight.w;
    #include <opaque_fragment>`);
}

function snowbank(mat, lampBase=false, lighting=field) {
  mat.vertexColors=false;
  mat.color.setHex(0xf0f5ff);
  mat.transparent=true;
  mat.depthWrite=false;
  shade(mat,lampBase?'winter-lamp-base':'winter-snowbank',sh=>{
    roadLight(sh,lighting);
    sh.vertexShader='attribute float bankFade; varying float vBankFade;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBankFade=bankFade;');
    sh.fragmentShader='varying float vBankFade;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.a*=vBankFade;
      diffuseColor.rgb*=vec3(1.24,1.02,1.09)+flakes(vTrail);`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=vec3(.073,.051,.098)*.63;
      #include <opaque_fragment>`);
    if(lampBase) {
      sh.vertexShader='attribute float bankLight; varying float vBankLight;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBankLight=bankLight;');
      sh.fragmentShader='varying float vBankLight;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 cold=vec3(.17,.22,.52)+vec3(.18,.14,.12)*max(0.,normal.y);
        outgoingLight=mix(outgoingLight,cold,vBankFade*.64)*vBankLight;
        #include <opaque_fragment>`);
    }
  });
}

// Derselbe weiche Fuß wie am Wegrand. Ein gemeinsames Netz je Wegabschnitt.
export function lampSnow(posts,height,lighting=field) {
  const g=surfaces(), fade=[], light=[], white=new THREE.Color();
  const profile=Array.from({length:13},(_,i)=>{
    const r=1-i/12;
    return [r,Math.cos(r*Math.PI/2)**2];
  });
  for(const {x,z} of posts) {
    const phase=x*.73+z*.51;
    g.layer(profile,32,(r,rise,a)=>{
      const radius=r*(.81+.08*Math.sin(3*a+phase)+.055*Math.cos(2*a-phase));
      const u=x+radius*Math.cos(a), v=z+radius*Math.sin(a);
      const h=rise*(.255+.052*r*Math.cos(a+phase));
      fade.push(THREE.MathUtils.smoothstep(rise,0,.42));
      light.push((.49+.51*THREE.MathUtils.smoothstep(radius,.08,.24))*(1.18-.48*Math.sin(r*Math.PI)**2));
      return [u,height(u,v)+.017+h,v,white];
    });
  }
  const geo=g.finish();
  geo.deleteAttribute('color');
  geo.setAttribute('bankFade',new THREE.Float32BufferAttribute(fade,1));
  geo.setAttribute('bankLight',new THREE.Float32BufferAttribute(light,1));
  const mat=new THREE.MeshLambertMaterial();
  snowbank(mat,true,lighting);
  const mesh=new THREE.Mesh(geo,mat);
  mesh.renderOrder=4;
  return mesh;
}

// Ein gemeinsames, ortsfestes Korn für Pulverschnee, Ufer und Weg.
// Die Mipmaps mitteln es bei flachem Blickwinkel und in der Ferne aus.
let grain;
function crystals(sh) {
  if (!grain) {
    let seed=783;
    const data=new Uint8Array(256*256);
    for (let i=0;i<data.length;i++) data[i]=(seed=seed*16807%2147483647)>>>23;
    grain=new THREE.DataTexture(data,256,256,THREE.RedFormat);
    grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
    grain.generateMipmaps=true;
    grain.minFilter=THREE.LinearMipmapLinearFilter;
    grain.magFilter=THREE.LinearFilter;
    grain.needsUpdate=true;
  }
  sh.uniforms.uGrain={value:grain};
  sh.fragmentShader=`uniform sampler2D uGrain;
    float flakes(vec2 p) {
      vec2 uv=mat2(.8,.6,-.6,.8)*p;
      float dust=texture2D(uGrain,uv*.31).r;
      float tuft=texture2D(uGrain,p*.059).r;
      return .205*(dust-.5)+.064*(tuft-.5)+.41*smoothstep(.83,.99,dust);
    }
  `+sh.fragmentShader;
}

function roadLight(sh,lighting=field) {
  crystals(sh);
  sh.vertexShader='varying vec2 vTrail;\n'+sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vTrail=position.xz;');
  sh.fragmentShader='varying vec2 vTrail;\n'+sh.fragmentShader;
  lighting.shader(sh,'vTrail',lighting===field?'uWinter':'1.');
  contactShadow(sh);
}

function shade(mat, name, edit) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, renderer) {
    before.call(this, sh, renderer);
    sh.uniforms.uWinter = amount;
    sh.fragmentShader = 'uniform float uWinter;\n' + sh.fragmentShader;
    edit(sh);
  };
  mat.customProgramCacheKey = () => name;
}

// Einmal gemaltes, längs nahtloses Pflaster. Die Weggeometrie behält alle Kurven und Ausläufe.
function paving() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  let seed = 1342;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const bed = g.createLinearGradient(0, 0, c.width, 0);
  for (const [t, color] of [[0,'#eaf6ff00'], [.12,'#bedaf5bb'], [.21,'#92aed9ee'], [.34,'#abb7c8'], [.5,'#c7c7d0'], [.66,'#abb7c8'], [.79,'#92aed9ee'], [.88,'#bedaf5bb'], [1,'#eaf6ff00']]) bed.addColorStop(t, color);
  g.fillStyle = bed; g.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 10; i++) {
    const n = rand() > .6 ? 3 : 2, dx = 21 * Math.sin(i * 1.45);
    let x = 119 + dx + rand() * 37;
    const end = 392 + dx - rand() * 38;
    for (let j = 0; j < n; j++) {
      const w = (end - x) / (n - j) * (j === n - 1 ? 1 : .75 + rand() * .5);
      const h = 78 + rand() * 16, y = (i + .5) * 1024 / 10 + rand() * 10 - 5;
      const pts = Array.from({ length: 10 }, (_, k) => {
        const a = k * Math.PI / 5, curve = v => Math.sign(v) * Math.pow(Math.abs(v), .67) * (.85 + .15 * rand());
        return [curve(Math.cos(a)) * (w - 5) / 2, curve(Math.sin(a)) * h / 2];
      });
      g.save(); g.translate(x + w * .5, y); g.rotate(rand() * .28 - .14);
      const stone = new Path2D();
      for (let k = 0; k <= pts.length; k++) {
        const [px, py] = pts[k % pts.length], [nx, ny] = pts[(k+1) % pts.length];
        if (!k) stone.moveTo((px+nx)/2, (py+ny)/2);
        else stone.quadraticCurveTo(px, py, (px+nx)/2, (py+ny)/2);
      }
      stone.closePath();
      g.globalAlpha = .84 + .16 * rand();
      g.fillStyle = '#776572'; g.translate(0, 6); g.fill(stone); g.translate(0, -6);
      const ink = g.createLinearGradient(-10,-h/2,10,h/2);
      ink.addColorStop(0, '#fff0d6'); ink.addColorStop(.14, ['#ebc8a9','#dbb392','#ccaea0','#e0c3ad','#e6cebb'][Math.floor(rand()*5)]);
      ink.addColorStop(1, '#b49281'); g.fillStyle = ink; g.fill(stone);
      g.restore(); x += w;
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

let stones;
function path(mat) {
  stones ||= paving();
  shade(mat, 'winter-path', sh => {
    contactShadow(sh);
    sh.uniforms.uStones = { value: stones };
    sh.fragmentShader = 'uniform sampler2D uStones;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec4 paving = texture2D(uStones, vMapUv);
      paving.rgb *= vec3(1.35, 1.09, .99);
      paving.a *= .87;
      diffuseColor *= mix(texture2D(map, vMapUv), paving, uWinter);`);
  });
  return mat;
}

// Windverwehungen, kühles Streulicht im Schatten und feine Schneekristalle.
function snow(mat) {
  shade(mat, 'winter-ground', sh => {
    crystals(sh);
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      float softSnow = uWinter*(1.-gRa);
      float distanceFill = smoothstep(9.,42.,length(vViewPosition));
      float crest = smoothstep(.15,.92,roll);
      outgoingLight += mix(vec3(.073,.051,.098),vec3(.134,.094,.145),crest)
                     *softSnow*(.44+distanceFill);
      outgoingLight *= 1.+softSnow*flakes(vSw.xz);
      #include <opaque_fragment>`);
    field.shader(sh,'vSw.xz','uWinter');
    contactShadow(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
      #include <alphatest_fragment>
      vec2 wind = vec2(dot(vSw.xz, vec2(.075,.12)), dot(vSw.xz, vec2(-.37,.23)));
      float roll = tN(wind + tN(vSw.xz*.19)*1.25);
      float rim = smoothstep(.59,.9,roll);
      float light = .80 + .25*smoothstep(.14,.78,roll) + .07*rim;
      vec3 powder = vec3(.96,.80,1.)*light + rim*vec3(.095,.06,.02);
      diffuseColor.rgb = mix(diffuseColor.rgb, powder, .88*uWinter*(1.-gRa));`);
    sh.fragmentShader = sh.fragmentShader.replace('float nz = length(vViewPosition), h = dH(vSw.xz) * 0.32', 'float nz = length(vViewPosition), h = dH(vSw.xz) * mix(.32,.08,uWinter)');
  });
}

// Ein zusammenhängender Schneesaum entlang der tatsächlichen Uferlinie.
// Die Höhe läuft vor den Einstiegen aus. Die Spielfläche bleibt unverändert.
function shore(scene, at, bench, stand) {
  const g=surfaces();
  // Zwei versetzte Reihen von Verwehungen in einem Netz. Die Mulden
  // bekommen schon beim Aufbau einen bläulichen Kontaktschatten.
  const count=1024;
  const columns=Array.from({length:count},(_,i)=>{
    const a=2*Math.PI*i/count, q=at(0,i/count);
    const clear=THREE.MathUtils.smoothstep(Math.min(Math.hypot(q.x-bench.x,q.z-bench.z),Math.hypot(q.x-stand.x,q.z-stand.z)),2.6,4.2);
    const crest=.5+.5*Math.cos(97*a+1.6*Math.sin(21*a));
    const roll=.5+.5*Math.sin(36*a+1.7*Math.cos(17*a));
    const drift=.5+.5*Math.cos(123*a+1.9*Math.sin(27*a));
    return {q,clear,crest,roll,drift,offset:.12*Math.sin(19*a)-.13*crest};
  });
  const profile=Array.from({length:20},(_,i)=>[1.69-i*.105,0]);
  const bell=x=>Math.exp(-x*x);
  g.layer(profile,count,(r,t,a)=>{
    const {q,clear,crest,roll,drift,offset}=columns[Math.round(a*count/(2*Math.PI))];
    const d=r+offset*THREE.MathUtils.smoothstep(1.6-r,0,1.3);
    const back=bell((r-.12-.07*roll)/(.25+.14*crest));
    const front=bell((d-1.13+.14*roll)/(.215+.08*roll));
    const h=(.065*bell((d-.46)/.79)+(.061+.074*crest+.026*roll)*back+
      (.008+.162*drift*(.63+.37*roll))*front)*clear;
    const color=new THREE.Color(.47,.47,.85).lerp(new THREE.Color(1,.97,1),Math.min(1,4.7*h));
    return [q.x+q.nx*d,h-.012,q.z+q.nz*d,color];
  });
  const mat=new THREE.MeshLambertMaterial({vertexColors:true});
  mat.onBeforeCompile=sh=>{
    crystals(sh);
    const varyings='varying vec3 vBank; varying vec3 vBankNormal;\n';
    sh.vertexShader=varyings+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBank=position; vBankNormal=normal;');
    sh.fragmentShader=varyings+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 n=normalize(vBankNormal);
      float moon=smoothstep(.17,.91,dot(n,vec3(.15,.55,.81)));
      vec3 fill=mix(vec3(.075,.062,.22),vec3(.65,.53,.73),moon);
      outgoingLight=outgoingLight*.63+diffuseColor.rgb*fill;
      outgoingLight*=1.+flakes(vBank.xz);
      diffuseColor.a*=smoothstep(.005,.073,vBank.y);
      #include <opaque_fragment>`);
    contactShadow(sh);
  };
  const mesh=new THREE.Mesh(g.finish(),mat);
  mat.transparent=true;
  mat.depthWrite=false;
  mesh.renderOrder=1;
  mesh.receiveShadow=true;
  scene.add(mesh);
  swap(null,mesh);
}

// Helle Spiegelstreifen der Uferzone im bestehenden Eis-Shader.
// Die Kufenspuren sowie Mond und Laternen bleiben sichtbar.
function ice(mat,pond,skaters) {
  shade(mat,'winter-pond',sh=>{
    contactShadow(sh);
    sh.uniforms.uPondSize={value:new THREE.Vector2(pond.L,pond.half)};
    sh.uniforms.uSkaters={value:skaters};
    sh.fragmentShader='uniform vec2 uPondSize; uniform vec3 uSkaters[2];\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 localIce=(vMapUv*2.-1.)*uPondSize;
      float shoreDist=uPondSize.y-length(vec2(max(0.,abs(localIce.x)-uPondSize.x+uPondSize.y),localIce.y));
      vec3 eyeRay=normalize(vIce-cameraPosition);
      float angle=atan(eyeRay.x,eyeRay.z);
      float shimmer=.002*sin(vIce.x*13.+vIce.z*9.);
      float column=.5+.5*sin(58.*(angle+shimmer)+1.2*sin(17.*angle));
      float glint=pow(column,4.)*(.52+.35*sin(27.*angle))*(1.-smoothstep(.06,.24,abs(eyeRay.y)));
      vec3 tint=mix(vec3(.016,.052,.13),vec3(.008,.155,.21),smoothstep(.065,.24,abs(eyeRay.y)));
      tint+=vec3(.18,.29,.34)*glint+.14*vec3(.5,.8,1.)*(1.-smoothstep(.0,.9,shoreDist));
      vec3 frozen=outgoingLight*vec3(.62,.79,.91)+tint*.64;
      // Weiche Farbsilhouetten der Läufer entlang des reflektierten Blickstrahls.
      vec2 dir=eyeRay.xz/max(.001,length(eyeRay.xz));
      for(int i=0;i<2;i++){
        vec2 delta=uSkaters[i].xz-vIce.xz;
        float distanceAlong=dot(delta,dir);
        float h=distanceAlong*abs(eyeRay.y)/max(.001,length(eyeRay.xz))-(uSkaters[i].y-.06);
        float side=dot(delta,vec2(-dir.y,dir.x))+shimmer*18.;
        float silhouette=(1.-smoothstep(.11,.46,abs(side)))*smoothstep(-.04,.24,h)*(1.-smoothstep(.62,1.52,h));
        vec3 coat=i==0 ? vec3(.34,.03,.08) : vec3(.015,.16,.12);
        frozen=mix(frozen,coat,.52*silhouette);
        frozen*=1.-.56*exp(-dot(delta,delta)*6.);
      }
      outgoingLight=mix(outgoingLight,frozen,uWinter);
      #include <opaque_fragment>`);
  });
}

// Gedrechselte Formen mit weichen Rundungen. Profile verlaufen von unten nach oben.
function surfaces() {
  const pos = [], col = [], idx = [];
  function layer(profile, segments, shape) {
    const start = pos.length / 3;
    profile.forEach(([r,y], row) => {
      for (let j = 0; j < segments; j++) {
        const a = j * 2 * Math.PI / segments;
        const [x,h,z,c] = shape(r,y,a,row);
        pos.push(x,h,z); col.push(c.r,c.g,c.b);
        if (!row) continue;
        const b = start + row * segments, p = b + j, q = b + (j+1)%segments;
        idx.push(p-segments,p,q, p-segments,q,q-segments);
      }
    });
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  return { layer, finish };
}

// Die neue Krone hängt am selben Stammplatz und schwingt mit dem alten Baum im Wind.
export function firModel(slim, variant, segments = query.has('low') ? 24 : 36) {
  const g=surfaces(), wood=new THREE.Color(0x573b33);
  g.layer([[.165,-.1],[.12,1.3]],9,(r,y,a)=>[r*Math.cos(a),y,r*Math.sin(a),wood]);
  const green=new THREE.Color([0x155045,0x18494a,0x21584b][variant]);
  const ice=new THREE.Color(1.45,1.31,1.44), blue=new THREE.Color(0x8296dc);
  const levels=slim ? [[1.2,.35],[1.04,1.23],[.724,2.08],[.36,2.97]]
    : [[1.2,.39],[.99,1.08],[.74,1.83],[.422,2.56]];
  const needles=[[0,-.08],[.59,-.025],[.89,.01],[1,.09],[.86,.34],[.54,.64],[.18,.83],[0,.91]];
  const powder=[[0,.22],[.72,.17],[.93,.164],[.99,.18],[1,.212],[.973,.26],[.88,.367],[.65,.568],[.37,.79],[.14,.955],[0,1]];
  levels.forEach(([radius,base],i)=>{
    const top=i===levels.length-1, n=top?5:8, h=top?.81:1.05;
    const phase=variant*1.35+i*2.15;
    for(const tier of (top || segments<16 ? [1,2]:[0,1,2])){
      const snowy=tier===2, lower=tier===0;
      const profile=segments>=16 ? (snowy?powder:needles) :
        (snowy?[[0,.20],[.99,.18],[.95,.32],[.55,.69],[0,1]]:[[0,0],[1,.09],[.56,.52],[0,.91]]);
      g.layer(profile,n*(segments>=30?10:segments>=16?6:2),(r,t,a)=>{
        const b=a+phase+(lower?.43:0)+.16*t;
        const tip=Math.pow(.51+.49*Math.cos(n*b+.65*Math.sin(3*b)),.72);
        const wave=.103*Math.sin(3*b)+.064*Math.cos(2*b+1);
        const length=radius*(lower?.68:1)*r*(1+r*(.19*(tip-.62)+wave));
        const dip=.118*(.5-tip)-wave*.76;
        const y=base+h*(t+(snowy?0:-.043*r)-(lower?.143*r:0)+r*r*dip);
        // Der nächste Astkranz schattet die Mitte der Schneedecke ab.
        const exposed=top?1:THREE.MathUtils.smoothstep(r+.10*tip,.34,.99);
        const c=snowy?blue.clone().lerp(ice,Math.min(1,.05+1.12*t+.28*tip))
          .multiplyScalar((.26+.74*exposed)*(.30+.70*THREE.MathUtils.smoothstep(t,.16,.32)))
          :green.clone().multiplyScalar((lower?.87:1.22)*(.3+.81*tip)*(.46+.54*r));
        return [length*Math.cos(a)+.045*Math.sin(y*1.7),y,length*Math.sin(a),c];
      });
    }
  });
  return g.finish();
}

function roundedWorld(scene, lamps, glowTex, rocks, trees, peaks, mountains,meshH) {
  const pairs = [], cache = new Map(), paint = new THREE.MeshLambertMaterial({vertexColors:true});
  paint.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float capLight=smoothstep(.22,.96,diffuseColor.b);
      outgoingLight += diffuseColor.rgb * mix(vec3(.07,.16,.17),vec3(.26,.205,.28),capLight);
      #include <opaque_fragment>`);
  };
  const g = surfaces();
  for (const {x,z,rad,hgt,r0} of mountains) {
    const far = r0 > 240;
    const base = new THREE.Color(far ? 0x4168a5 : 0x203e79);
    const top = new THREE.Color(far ? 0xb5caff : 0xc3d4ff);
    const curve = [[1,0],[.87,.15],[.74,.34],[.65,.45],[.57,.54],[.49,.64],[.45,.692],[.439,.704],[.427,.72],[.405,.75],[.33,.815],[.22,.91],[.12,.97],[.057,.995],[0,1]];
    g.layer(curve,48,(r,t,a)=>{
      const wave = Math.sin(3*a+x)*.06+Math.cos(2*a+z)*.12;
      const b = rad*r*(1+wave*.72)*1.09;
      const sun = .5+.5*Math.cos(a+2.35)*Math.min(1,r*4);
      const light = THREE.MathUtils.smoothstep(t,.70,.735);
      const fold=.5+.5*Math.sin(5*a+x+t*4);
      const shoulder=Math.exp(-((t-.45)**2)*85)*(.5+.5*Math.sin(3*a+z));
      const color = base.clone().lerp(top,.015+.07*sun+.06*t+.065*fold*(1-light)+.12*shoulder+light*(.13+.25*sun+.25*t));
      const line = (.047*Math.cos(a*4+x)+.026*Math.sin(a*7+z))*Math.max(0,1-Math.abs(t-.73)*4)
        +.10*Math.sin(3*a+z)*Math.max(0,1-Math.abs(t-.4)*3);
      return [x+b*Math.cos(a)+rad*.12*t*Math.sin(z),-4+hgt*.82*(t+line),z+b*Math.sin(a),color];
    });
  }
  const hills = new THREE.Mesh(g.finish(),new THREE.MeshBasicMaterial({vertexColors:true,fog:false}));
  hills.userData.noAO = true;
  scene.add(hills);
  pairs.push([[peaks],hills]);
  trees.forEach((tree,i)=>{
    const kind = tree.userData.kind;
    if (kind === 'birch') return;
    const key = kind+i%3;
    if (!cache.has(key)) cache.set(key,firModel(kind==='spruce',i%3));
    const replacement = new THREE.Mesh(cache.get(key),paint);
    replacement.scale.x = replacement.scale.z = .93+.12*Math.sin(i*18);
    replacement.castShadow = replacement.receiveShadow = true;
    const old = tree.children.slice();
    tree.add(replacement);
    register(replacement.geometry,tree.position.x,tree.position.z,tree.scale.y,true,tree);
    pairs.push([old,replacement]);
  });
  for (const L of lamps) {
    const old = L.children.filter(o=>o!==L.userData.flicker.pool);
    const post=lamp(L,0,0,0,glowTex);
    register(post.children[0].geometry,L.position.x,L.position.z);
    pairs.push([old,post]);
  }
  if(lamps.length) {
    const bases=lampSnow(lamps.map(l=>l.position),meshH);
    scene.add(bases);
    swap(null,bases);
  }
  const [stone,cap] = rocks, slate = surfaces();
  // Die zweite Instanzmatrix enthält die Hangposition ohne Kippwinkel.
  for (const [x,z,size] of [[0,0,1],[.86,.42,.37],[-.64,-.83,.29]]) {
    const layer = (profile,ice) => slate.layer(profile,16,(r,v,a)=>{
      const b = r*size*(1+.075*Math.cos(3*a)+.052*Math.sin(5*a));
      const y = v+.16*r*Math.cos(a+.48);
      const shade = ice ? new THREE.Color(0xf4f8ff).multiplyScalar(.82+.21*v)
        : new THREE.Color(0x50516a).lerp(new THREE.Color(0x938991),Math.max(0,.66+.35*v+.12*Math.sin(3*a)));
      return [x+b*Math.cos(a),size*(y+1.43)-1.43,z+b*Math.sin(a),shade];
    });
    layer([[.83,-2.2],[1,-1.47],[1.09,-.87],[1.07,-.52],[.86,.3],[.58,.59],[0,.66]],false);
    layer([[0,.04],[.92,-.05],[1,.08],[.98,.36],[.81,.74],[.53,.94],[0,1.04]],true);
  }
  const out = new THREE.InstancedMesh(slate.finish(),paint,cap.count);
  out.instanceMatrix = cap.instanceMatrix;
  out.receiveShadow = out.castShadow = true;
  scene.add(out);
  pairs.push([[stone],out]);
  let active;
  return on => {
    if (on === active) return;
    active = on;
    for (const L of lamps) L.userData.flicker.pool.position.x = on ? 0 : .62;
    for (const [original,round] of pairs) {
      for (const obj of original) obj.visible = !on;
      round.visible = on;
    }
  };
}

// Mondlicht an den Schneekanten, wärmere Schatten an den Holzbalken.
function house(mat, kind) {
  shade(mat, 'bau-' + kind, sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      if (vSf.w > 1.5) {
        outgoingLight += uWinter * (vec3(.027,.008,.001) + diffuseColor.rgb*vec3(.22,.067,.017));
      } else if (vSf.w > .5) {
        float s = dot(normal, mat3(viewMatrix)*normalize(vec3(-.6,.64,-.52)));
        float cut = smoothstep(.16,.27,s)*.33 + smoothstep(.64,.76,s)*.38;
        vec3 blue = mix(vec3(.092,.202,.42),vec3(.48,.79,1.),cut);
        outgoingLight = mix(outgoingLight,blue,.42*uWinter);
      }
      #include <opaque_fragment>`);
  });
}

function grade(mat,target) {
  mat.uniforms.uWinter = amount;
  const texel=new THREE.Vector2();
  mat.uniforms.uTexel={ get value(){ return texel.set(1/target.width,1/target.height); } };
  mat.fragmentShader='uniform highp vec2 uTexel;\n'+mat.fragmentShader;
  // Kanten im linearen Bild glätten, bevor die hellen Glasflächen komprimiert werden.
  mat.fragmentShader=mat.fragmentShader.replace('gl_FragColor = texture2D( tDiffuse, vUv );',`
    gl_FragColor = texture2D(tDiffuse,vUv);
    if(uWinter>.01){
      vec2 dx=vec2(uTexel.x,0.);
      vec2 dy=vec2(0.,uTexel.y);
      vec3 a=texture2D(tDiffuse,vUv-dx*.64).rgb;
      vec3 b=texture2D(tDiffuse,vUv+dx*.64).rgb;
      vec3 c=texture2D(tDiffuse,vUv-dy*.64).rgb;
      vec3 d=texture2D(tDiffuse,vUv+dy*.64).rgb;
      vec3 weights=vec3(.28,.59,.13);
      vec2 slope=abs(vec2(dot(a-b,weights),dot(c-d,weights)));
      float edge=smoothstep(.018,.19,length(slope));
      vec3 blur=mix(a+b,c+d,(slope.x+.023)/(slope.x+slope.y+.046))*.5;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,blur,uWinter*edge*.68);
    }`);
  const end = mat.fragmentShader.lastIndexOf('}');
  mat.fragmentShader = 'uniform highp float uWinter;\n' + mat.fragmentShader.slice(0,end) + `
    vec3 rgb = max(gl_FragColor.rgb,0.);
    float cool = smoothstep(.01,.21,rgb.b-rgb.r);
    float warm = smoothstep(.03,.33,rgb.r-rgb.b);
    vec3 paint = rgb + cool * vec3(-.039,.019,.045) + warm*vec3(.055,.007,-.045);
    paint = mix(paint,vec3(.027,.061,.14),.32*(1.-smoothstep(.0,.32,rgb.g)));
    gl_FragColor.rgb = mix(rgb,paint,uWinter);
  }`;
}

// Weiche, unterschiedlich hohe Schneesäume, an den Abzweigungen offen.
// Die Dachkanten und der Straßenrand teilen sich ein einziges Netz.
function banks(scene, houses, roads, ringOff, pathSegs) {
  const pos = [], col = [], idx = [], rest = [], v = new THREE.Vector3();
  const point = (x,y,z,shade, matrix) => {
    v.set(x,y,z);
    if (matrix) v.applyMatrix4(matrix);
    if (matrix) {
      const base = matrix.elements;
      rest.push(base[12]+.82*(v.x-base[12]), v.y-.15, base[14]+.82*(v.z-base[14]));
    } else rest.push(v.x,-.035,v.z);
    pos.push(v.x,v.y,v.z); col.push(shade*.86, shade*.97, shade);
  };
  function strip(n, profile, sample) {
    const offset = pos.length / 3;
    for (let i=0; i<=n; i++) {
      const row = sample(i/n);
      profile.forEach(([s,h,c], j) => {
        row(s,h,c);
        if (!i || !j) return;
        const b = offset + i*profile.length + j, a = b - profile.length;
        idx.push(a-1,a,b, a-1,b,b-1);
      });
    }
  }
  for (const r of roads) for (const side of [-1,1]) {
    strip(Math.ceil(r*19), [[-.37,0,.53],[-.26,.56,.7],[-.14,.91,.94],[.03,1,1],[.21,.82,.98],[.46,.38,.91],[.69,0,.79]], t => {
      const a = t*Math.PI*2*side, cs = Math.cos(a), sn = Math.sin(a);
      const half = (r < 10 ? 1.2 : 1.4) * (1+.14*Math.sin(5*a+r*1.3)+.06*Math.sin(11*a+r));
      const radius = r+ringOff(r,a)+side*(half*.88+.05*Math.sin(21*a));
      const x = cs*radius, z = sn*radius;
      let h = (.14+.066*Math.sin(13*a+r)+.043*Math.sin(31*a)+.02*Math.sin(52*a+r))*THREE.MathUtils.smoothstep(Math.sin(8*a+r),-.97,.19);
      for (const {ax,az,bx,bz,hw} of pathSegs) {
        const dx = bx-ax, dz = bz-az;
        const u = THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz || 1),0,1);
        h *= THREE.MathUtils.smoothstep(Math.hypot(x-ax-u*dx,z-az-u*dz),hw-.18,hw+.85);
      }
      return (s,k,c) => point(cs*(radius+side*s),h*k-.033,sn*(radius+side*s),.27+.73*c);
    });
  }
  for (const house of Object.values(houses)) {
    const {w,d,h,n,rh} = house.userData;
    house.updateMatrix();
    // Eine durchgehende Schneehaube mit gerundetem First und weichem Übergang zur Traufe.
    strip(64, [[0,1.15,1],[.09,1.136,1],[.19,1.085,1],[.35,.96,1],[.53,.76,1],[.72,.52,1],[.84,.36,1],[.95,.225,.98],[1,.15,.94],[1.015,.064,.85],[.99,.018,.72]], t => {
      const a = -t*2*Math.PI;
      const scale = (Math.cos(a)**6+Math.sin(a)**6)**(-1/6);
      return (r,y,c) => point((w+.57)*.5*r*Math.cos(a)*scale,h-.016+rh*y+.023*r*Math.sin(7*a+n),
        (d+.57)*.5*r*Math.sin(a)*scale,c,house.matrix);
    });
    for (let face=0; face<4; face++) {
      const ex = ((face%2 ? d : w)+.5)/2, ez = ((face%2 ? w : d)+.5)/2;
      const matrix = house.matrix.clone().multiply(new THREE.Matrix4().makeRotationY(face*Math.PI/2));
      strip(52, [[-.48,.30,1],[-.29,.29,1],[-.11,.22,.99],[.04,.138,.96],[.104,.056,.89],[.106,-.01,.71],[.068,-.07,.58],[-.04,-.075,.52],[-.16,.01,.58]], t => {
        const end = Math.pow(Math.abs(2*t-1),10);
        const wave = .023*Math.sin(t*19+n)+.013*Math.cos(t*42+face);
        const drape = Math.pow(.5+.5*Math.sin(50*t+n+face+Math.sin(15*t)),2);
        return (s,k,c) => point((t-.5)*2*(ex+.03),h+.055+k*(1-.63*end)+wave-.042*drape*(k<.06?1:.28),
          ez+s-.11*end+.35*wave,c,matrix);
      });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  geo.setAttribute('rest',new THREE.Float32BufferAttribute(rest,3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  mesh.material.onBeforeCompile = sh => {
    sh.uniforms.uWinter = amount;
    sh.vertexShader = 'attribute vec3 rest; uniform float uWinter;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>', 'vec3 transformed = mix(rest, position, uWinter);');
  };
  mesh.userData.solo = true; mesh.userData.noCast = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function controls() {
  const group = document.createElement('div');
  group.id = 'winter-preview'; group.setAttribute('role','group'); group.setAttribute('aria-label','Grafikvorschau');
  const buttons = ['Original','Zelda'].map((label, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.title = (i+1) + ' · ' + label;
    b.onclick = () => { select(i); b.blur(); };
    group.append(b); return b;
  });
  document.getElementById('hud').prepend(group);
  let mode;
  function select(i) {
    mode = i;
    group.dataset.side = i ? 'neu' : 'alt';
    buttons.forEach((b,k) => b.setAttribute('aria-pressed',String(i===k)));
  }
  const style = query.get('stil');
  select(style === 'alt' ? 0 : 1);
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^Digit[12]$/.test(e.code) ||
        e.target.closest?.('input,textarea,select,[contenteditable]') || !document.getElementById('modal').hidden) return;
    select(Number(e.code.slice(-1))-1);
  });
  return () => mode;
}

function setup({ scene, lamps, glowTex, rocks, trees, peaks, mountains, meshH, dome, ambient, moonLight, houses, pathSegs, roads, ringOff, snowPts }) {
  field=shadowField(moonLight.position);
  let bakedCount=-1, bakedTrees=-1;
  const sample = controls();
  const rounded = roundedWorld(scene, lamps, glowTex, rocks, trees, peaks, mountains,meshH);
  const extras = banks(scene, houses, roads, ringOff, pathSegs);
  const sky = dome.material.uniforms;
  const colors = [
    [sky.top.value,0x020d2c], [sky.mid.value,0x032859], [sky.hor.value,0x105485],
    [sky.glow.value,0x068791], [scene.fog.color,0x194677],
    [ambient.color,0x92b7ff], [ambient.groundColor,0xbe8873], [moonLight.color,0xb1d1ff]
  ].map(([color, to]) => [color, color.clone(), new THREE.Color(to)]);
  for (const h of Object.values(houses)) {
    const u = h.userData;
    u.gift.traverse(o => { if (o.isSprite) u.giftGlow = o.material; });
  }
  let last = -1;
  return (outside, bloom, gain) => {
    const k = outside ? sample() : 0;
    bloom.strength = gain*(1-.56*k);
    if(k>0 && (bakedCount!==fixed.length || bakedTrees!==trees.length)){
      field.rebuild(fixed.filter(item=>!item.owner || item.owner.parent));
      bakedCount=fixed.length; bakedTrees=trees.length;
    }
    if (k === last) return;
    amount.value = last = k;
    for (const [old,modern] of swaps) { if(modern) modern.visible=k>=.5; if (old) old.visible=k<.5; }
    extras.visible = k > .001;
    rounded(k >= .5);
    for (const [color,from,to] of colors) color.lerpColors(from,to,k);
    ambient.intensity = .95 + .32*k;
    moonLight.intensity = 1.9 + .46*k;
    snowPts.material.opacity = .95-.31*k;
    for (const h of Object.values(houses)) {
      const u = h.userData;
      if (u.giftGlow) u.giftGlow.opacity = .7-.54*k;
      for (const s of u.glowSprites) if (s.visible) s.material.opacity = s.userData.onOpacity*(1-.63*k);
    }
  };
}
