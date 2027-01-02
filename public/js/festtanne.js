import * as THREE from 'three';
import { firCapLight, surfaces, winter } from './schneelicht.js';

const TAU = Math.PI * 2;
const polar = (a, r, y) => new THREE.Vector3(Math.cos(a)*r, y, Math.sin(a)*r);
const green = new THREE.Color(0x298755), shade = new THREE.Color(0x0d493b);
const ice = new THREE.Color(.49,.57,.79), snow = new THREE.Color(1.64,1.72,1.33);
const palette = [0xf52c31,0x2362ea,0xffb526,0x13b379,0xec2939,0x913ddd,0xffb526];

// Die beiden Profile teilen sich die Wellen der Astspitzen. Am Saum rollt
// sich der Schnee nach innen, sodass er auch von unten eine runde Kante hat.
const bough = [[0,-.015],[.6,-.035],[.85,-.046],[.95,-.036],[.996,-.009],
  [1.016,.031],[1.012,.077],[.99,.124],[.94,.18],[.62,.39],[.25,.68],[0,.88]];
const cap = [[0,.21],[.77,.16],[.91,.145],[.958,.16],[.975,.195],[.96,.237],
  [.89,.293],[.72,.38],[.49,.53],[.26,.72],[.13,.91],[.08,.975],[0,1]];

function lacquer() {
  const mat = new THREE.MeshPhongMaterial({shininess:65, specular:0xffe6c1});
  // Breiter Himmelsreflex und kleines Glanzlicht auch auf der Schattenseite.
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float gleam = max(0.,dot(normal,normalize(vec3(-.44,.55,.72))));
      outgoingLight += diffuseColor.rgb*(.18+.32*max(normal.y,0.));
      outgoingLight += vec3(1.,.88,.71)*(pow(gleam,95.)+.16*pow(gleam,9.));
      outgoingLight += vec3(.16,.18,.29)*pow(1.-abs(normal.z),3.);
      #include <opaque_fragment>`);
  };
  return mat;
}

export function festtanne(tiers, instSet, low) {
  const group = new THREE.Group(), shell = surfaces();
  const balls = [], hooks = [];
  group.name = 'Festtanne';
  tiers.forEach(([radius,height,center], i) => {
    const top = i === tiers.length-1, n = 12-i, base = center-height/2;
    const phase = i*2.39, h = top ? height+.14 : height;
    const segments = n*(low ? 8 : 14);
    // Ein gemeinsamer Umriss hält Schneesaum und Aufhängungen zusammen.
    function edge(a) {
      const lobe = .5+.5*Math.cos(n*a+phase+.78*Math.sin(3*a+phase));
      const wave = .046*Math.cos(3*a+phase)+.027*Math.sin(5*a-i);
      return { lobe, r:radius*(.936+.106*lobe+wave), dy:h*(.135*(.5-lobe)-.72*wave) };
    }
    for (const profile of [bough,cap]) {
      const white = profile===cap;
      shell.layer(profile,segments,(r,t,a)=>{
        const {lobe,r:reach,dy} = edge(a);
        const length = r*(radius+(reach-radius)*r);
        const y = base+h*t+r*r*dy;
        const c = white ? ice.clone().lerp(snow,THREE.MathUtils.smoothstep(t+.037*lobe,.16,.31))
          .multiplyScalar(top ? 1 : .45+.55*THREE.MathUtils.smoothstep(r,.48,.95))
          : shade.clone().lerp(green,r*(.35+.65*lobe))
            .multiplyScalar(1-.55*THREE.MathUtils.smoothstep(t,.055,.16));
        return [length*Math.cos(a),y,length*Math.sin(a),c,+white];
      });
    }
    // Große Kugeln am Saum, kleine versetzt in den grünen Zwischenräumen.
    function hang(a,size,height,index) {
      const {r,dy} = edge(a);
      const p = polar(a,r*1.016+.015,base+dy+h*height-size-.037);
      balls.push({p,s:size,c:new THREE.Color(palette[index%palette.length])});
      const scale = Math.min(1,size/.15);
      hooks.push({p:p.clone().setY(p.y+size+.026*scale),s:scale});
    }
    const scale = 1-i*.055;
    for (let j=0;j<n;j++) {
      const a = (TAU*j-phase)/n, tint = j*3+i;
      const size = [.29,.15,.215,.135,.245][(j+2*i)%5]*scale;
      hang(a+.65*Math.sin(j*11+i)/n,size,.085*(1-THREE.MathUtils.smoothstep(size,.11,.21)),tint);
      if (i<4 || j%2===0) {
        const small = [.085,.132,.105,.155][(j+i)%4]*scale;
        hang(a+(Math.PI+.48*Math.cos(j*7+i))/n,small,.095+.025*Math.sin(j*4+i),tint+2);
      }
    }
  });

  const paint = new THREE.MeshLambertMaterial({vertexColors:true, emissive:0x061609});
  // Weiches Auflicht betont die Rundung auch unter der Schneehaube.
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float fill = smoothstep(-.55,1.,dot(normal,normalize(vec3(-.25,.78,.62))));
      outgoingLight += diffuseColor.rgb*mix(vec3(.06+.44*fill),${firCapLight},vSnowMask);
      #include <opaque_fragment>`);
  };
  winter.foliageSnow(paint,true);
  group.add(new THREE.Mesh(shell.finish(),paint));
  const orns = instSet(group,new THREE.SphereGeometry(1,low?14:22,low?10:16),balls,lacquer());
  instSet(group,new THREE.CylinderGeometry(.038,.046,.078,8),hooks,new THREE.MeshPhongMaterial({color:0xffc448}));
  return {group,orns};
}
