// Nur mit ?stil. Eine Szene, ein gemeinsamer Mischwert, keine zweite Render-Pipeline.
import * as THREE from 'three';

import { shadowField } from './schatten.js';
import { snowSurface, snowControls, snowTint } from './schnee.js';
import { lamp } from './handwerk.js';

const fixed=[], swaps = [], styleChanges = [], villageSpills = [];
let villageContacts = [], fieldDirty = false;
function groundSpill(old, angle, w, d) {
  const { x, z } = old.getWorldPosition(new THREE.Vector3());
  villageSpills.push({ x, z, angle, w, d });
  fieldDirty = true;
  swap(old, null);
}
function groundContacts(contacts) {
  villageContacts = contacts.filter(p => Math.hypot(p.x, p.z) < 38);
  fieldDirty = true;
}
const onStyle = fn => styleChanges.push(fn);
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
export const winter = query.has('stil') ? { setup, snow, grade, path, house, swap, register, firModel, amount, roadLight, ice, footprintLight, onStyle, villageFade, groundSpill, groundContacts, foliageSnow, snowTint } : null;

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

// Ein gemeinsames, ortsfestes Korn für Pulverschnee, Ufer und Weg.
// Die Mipmaps mitteln es bei flachem Blickwinkel und in der Ferne aus.
let grain;
const freshSnow = 'vec3(1.015, 1.005, 1.045)';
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

function foliageSnow(mat, masked=false, allSnow=false) {
  shade(mat, mat.customProgramCacheKey() + '-winter-snow-grain-'+masked+'-'+allSnow, sh => {
    snowSurface(sh);
    sh.vertexShader = 'varying vec3 vFirSnow;\n' + sh.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      {
        vec4 firSnowPosition = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          firSnowPosition = instanceMatrix * firSnowPosition;
        #endif
        vFirSnow = (modelMatrix * firSnowPosition).xyz;
      }`);
    sh.fragmentShader = 'varying vec3 vFirSnow;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      float cap = ${allSnow ? '1.' : masked ? 'vSnowMask' : 'smoothstep(.20,.68,diffuseColor.b)*smoothstep(-.075,.012,diffuseColor.b-diffuseColor.g)'};
      vec3 snowLight = powderFinish(outgoingLight,vFirSnow,normal,0.,.52);
      // Schneehauben unterhalb der Bloom-Schwelle weich ausrollen lassen.
      // So bleibt das Grün unter hellen Zweigen auch bei Mondlicht dunkel.
      float luminance = dot(snowLight,vec3(.2126,.7152,.0722));
      float peak = max(0.,luminance-.76);
      snowLight *= (min(luminance,.76)+.22*peak/(.22+peak))/max(.0001,luminance);
      outgoingLight = mix(outgoingLight,snowLight,uWinter*cap);
      #include <opaque_fragment>`);
    if (masked) {
      sh.vertexShader = 'attribute float snowMask; varying float vSnowMask;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSnowMask=snowMask;');
      sh.fragmentShader = 'varying float vSnowMask;\n'+sh.fragmentShader;
    }
  });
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
    if (!sh.fragmentShader.includes('uniform float uWinter;')) sh.fragmentShader = 'uniform float uWinter;\n' + sh.fragmentShader;
    edit(sh);
  };
  mat.customProgramCacheKey = () => name;
}

// Blend existing outward paths into the village terrain at the edge of the district.
function villageFade(mat, soft = false) {
  const priorKey = mat.customProgramCacheKey();
  shade(mat, priorKey + (soft ? '-village-outlet' : '-village-detail'), sh => {
    sh.vertexShader = 'varying vec2 vVillageXZ;\n' + sh.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\nvVillageXZ = (modelMatrix * vec4(transformed, 1.)).xz;');
    sh.fragmentShader = 'varying vec2 vVillageXZ;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', soft
      ? 'diffuseColor.a *= mix(1., smoothstep(29., 35., length(vVillageXZ)), uWinter);\n#include <alphatest_fragment>'
      : 'if (uWinter >= .5 && length(vVillageXZ) < 32.) discard;\n#include <alphatest_fragment>');
  });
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
function snow(mat, village = false) {
  shade(mat, village ? 'winter-village-snow' : 'winter-ground', sh => {
    if (village) {
      sh.vertexShader = 'attribute float packedSnow, driftCurve; varying float vPackedSnow, vDriftCurve;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvPackedSnow = packedSnow; vDriftCurve = driftCurve;');
      sh.fragmentShader = 'varying float vPackedSnow, vDriftCurve;\n' + sh.fragmentShader.replace(
        '#include <dithering_fragment>', `
          #include <dithering_fragment>
          // Die verdichtete Fläche hebt sich im Vordergrund kühl vom Pulverschnee ab.
          float nearPath = 1. - smoothstep(9., 23., length(vViewPosition));
          vec3 packedTint = mix(vec3(.86,.90,.96), vec3(.73,.82,.955), nearPath);
          gl_FragColor.rgb *= mix(vec3(1.), packedTint, vPackedSnow);`);
    }
    snowSurface(sh);
    sh.fragmentShader=sh.fragmentShader.replace('if (uSpark > 0.5) {','if (uSpark > 0.5 && uWinter < .5) {');
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      float softSnow = uWinter*(1.-gRa);
      float distanceFill = smoothstep(9.,42.,length(vViewPosition));
      float crest = smoothstep(.15,.92,roll);
      outgoingLight += mix(vec3(.102,.110,.134),vec3(.162,.168,.192),crest)
                     *softSnow*(.44+distanceFill);
      vec3 finishedSnow = powderFinish(outgoingLight,vSw,normal,${village?'vDriftCurve,1.-.85*vPackedSnow':'0.,1.'});
      outgoingLight = mix(outgoingLight,finishedSnow,softSnow);
      #include <opaque_fragment>`);
    field.shader(sh,'vSw.xz','uWinter');
    contactShadow(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
      #include <alphatest_fragment>
      vec2 wind = vec2(dot(vSw.xz, vec2(.075,.12)), dot(vSw.xz, vec2(-.37,.23)));
      float roll = tN(wind + tN(vSw.xz*.19)*1.25);
      float rim = smoothstep(.59,.9,roll);
      float light = .80 + .25*smoothstep(.14,.78,roll) + .07*rim;
      vec3 powder = ${freshSnow}*light + rim*vec3(.073,.065,.044);
      diffuseColor.rgb = mix(diffuseColor.rgb, powder, .88*uWinter*(1.-gRa));`);
    sh.fragmentShader = sh.fragmentShader.replace('float nz = length(vViewPosition), h = dH(vSw.xz) * 0.32', 'float nz = length(vViewPosition), h = dH(vSw.xz) * mix(.32,.08,uWinter)');
  });
  return mat;
}

// Helle Spiegelstreifen der Uferzone im bestehenden Eis-Shader.
// Mond und Laternen spiegeln sich auch auf dem glatten Eis.
function ice(mat,pond,skaters) {
  shade(mat,'winter-pond',sh=>{
    contactShadow(sh);
    sh.uniforms.uPondSize={value:new THREE.Vector2(pond.L,pond.half)};
    sh.uniforms.uSkaters={value:skaters};
    sh.fragmentShader='uniform vec2 uPondSize; uniform vec3 uSkaters[2];\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 localIce=(vMapUv*2.-1.)*uPondSize;
      float shoreDist=uPondSize.y-length(vec2(max(0.,abs(localIce.x)-uPondSize.x+uPondSize.y),localIce.y));
      // Das transparente Eis gibt entlang der Kante die echte Schneedecke frei.
      float fringe=.28+.09*sin(vIce.x*3.6+vIce.z*2.7)+.045*sin(vIce.z*8.7-vIce.x*6.2);
      diffuseColor.a*=mix(1.,smoothstep(.0,fringe,shoreDist),uWinter);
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
export function surfaces() {
  const pos = [], col = [], idx = [], masks = [];
  function layer(profile, segments, shape) {
    const start = pos.length / 3;
    profile.forEach(([r,y], row) => {
      for (let j = 0; j < segments; j++) {
        const a = j * 2 * Math.PI / segments;
        const [x,h,z,c,mask=0] = shape(r,y,a,row);
        pos.push(x,h,z); col.push(c.r,c.g,c.b); masks.push(mask);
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
    geo.setAttribute('snowMask',new THREE.Float32BufferAttribute(masks,1));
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
  // Das blaue Nachtlicht färbt die Hauben bereits. Die Oberseiten bleiben
  // neutral, nur die Unterkante und der Bereich zwischen zwei Etagen sind kühl.
  const ice=new THREE.Color(1.64,1.72,1.33), blue=new THREE.Color(.44,.55,.72);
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
        const c=snowy?blue.clone().lerp(ice,THREE.MathUtils.smoothstep(t+.084*tip,.165,.49))
          .multiplyScalar((.36+.64*exposed)*(.36+.64*THREE.MathUtils.smoothstep(t,.16,.32)))
          :green.clone().multiplyScalar((lower?.87:1.22)*(.3+.81*tip)*(.46+.54*r));
        return [length*Math.cos(a)+.045*Math.sin(y*1.7),y,length*Math.sin(a),c,Number(snowy)];
      });
    }
  });
  return g.finish();
}

// Helles Himmelslicht auf den Schneekuppen aller Tannen.
export const firCapLight = 'mix(vec3(.07,.16,.17),vec3(.26,.205,.28),smoothstep(.22,.96,diffuseColor.b))';

function roundedWorld(scene, lamps, glowTex, rocks, trees, peaks, mountains,meshH) {
  const pairs = [], cache = new Map(), paint = new THREE.MeshLambertMaterial({vertexColors:true});
  paint.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += diffuseColor.rgb * ${firCapLight};
      #include <opaque_fragment>`);
  };
  foliageSnow(paint,true);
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
      return [x+b*Math.cos(a)+rad*.12*t*Math.sin(z),-4+hgt*.82*(t+line),z+b*Math.sin(a),color,light];
    });
  }
  const hills = new THREE.Mesh(g.finish(),new THREE.MeshBasicMaterial({vertexColors:true,fog:false}));
  // Entfernte Gipfel behalten ihre gemalte Schattierung und den blauen Dunst.
  hills.material.onBeforeCompile = sh => {
    snowTint(sh);
    sh.vertexShader = 'attribute float snowMask; varying float vPeak;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPeak=snowMask;');
    sh.fragmentShader = 'varying float vPeak;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight *= mix(vec3(1.),uPowderTint*uPowderLight.x,.65*vPeak);
      #include <opaque_fragment>`);
  };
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
    const post=lamp(L,0,0,0,glowTex,foliageSnow);
    const p = L.userData.villagePosition || L.position;
    register(post.children[0].geometry,p.x,p.z);
    pairs.push([old,post]);
  }
  const [stone,cap] = rocks, slate = surfaces();
  // Die zweite Instanzmatrix enthält die Hangposition ohne Kippwinkel.
  for (const [x,z,size] of [[0,0,1],[.86,.42,.37],[-.64,-.83,.29]]) {
    const layer = (profile,ice) => slate.layer(profile,16,(r,v,a)=>{
      const b = r*size*(1+.075*Math.cos(3*a)+.052*Math.sin(5*a));
      const y = v+.16*r*Math.cos(a+.48);
      const shade = ice ? new THREE.Color(0xf4f8ff).multiplyScalar(.82+.21*v)
        : new THREE.Color(0x50516a).lerp(new THREE.Color(0x938991),Math.max(0,.66+.35*v+.12*Math.sin(3*a)));
      return [x+b*Math.cos(a),size*(y+1.43)-1.43,z+b*Math.sin(a),shade,Number(ice)];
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
    snowSurface(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      if (vSf.w > 1.5) {
        outgoingLight += uWinter * (vec3(.027,.008,.001) + diffuseColor.rgb*vec3(.22,.067,.017));
      } else if (vSf.w > .5) {
        vec3 baseSnow = outgoingLight*vec3(1.15,1.10,1.) + vec3(.065,.055,.075);
        outgoingLight = mix(outgoingLight,powderFinish(baseSnow,vBw,normal,0.,.60),uWinter);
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
function controls(ambient, moonLight) {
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
  const lighting = snowControls(ambient,moonLight,select);
  return {sample:()=>mode, lighting};
}

function setup({ scene, lamps, glowTex, rocks, trees, peaks, mountains, meshH, dome, ambient, moonLight, houses, snowPts }) {
  field=shadowField(moonLight.position);
  let bakedCount=-1, bakedTrees=-1;
  const {sample, lighting} = controls(ambient,moonLight);
  const rounded = roundedWorld(scene, lamps, glowTex, rocks, trees, peaks, mountains,meshH);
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
    if(k>0 && (fieldDirty || bakedCount!==fixed.length || bakedTrees!==trees.length)){
      field.rebuild(fixed.filter(item=>!item.owner || item.owner.parent), villageSpills, villageContacts);
      fieldDirty = false;
      bakedCount=fixed.length; bakedTrees=trees.length;
    }
    if (k === last) return;
    amount.value = last = k;
    for (const [old,modern] of swaps) { if(modern) modern.visible=k>=.5; if (old) old.visible=k<.5; }
    for (const fn of styleChanges) fn(k >= .5);
    rounded(k >= .5);
    for (const [color,from,to] of colors) color.lerpColors(from,to,k);
    lighting(k >= .5);
    snowPts.material.opacity = .95-.31*k;
    for (const h of Object.values(houses)) {
      const u = h.userData;
      if (u.giftGlow) u.giftGlow.opacity = .7-.54*k;
      for (const s of u.glowSprites) if (s.visible) s.material.opacity = s.userData.onOpacity*(1-.63*k);
    }
  };
}
