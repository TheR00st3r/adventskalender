import * as THREE from 'three';
import { dorfSchnee } from './dorfwege.js';
import { PLAETZE, WELT } from './plaetze.js';

const { smoothstep, clamp } = THREE.MathUtils;
const size = 24;
const stride = 1024;
const key = (i,j) => i*stride+j;

// Kurze Streckenabschnitte nur in den berührten Zellen abfragen. Die Breite
// folgt dem Weg bis in die Kurven und an die aufgeweiteten Enden.
function corridors(reach) {
  const cells=new Map();
  function add(a,b,width,end=width) {
    const dx=b.x-a.x, dz=b.z-a.z, den=dx*dx+dz*dz || 1;
    const segment={x:a.x,z:a.z,dx,dz,den,width,end};
    const r=reach+Math.max(width,end);
    for(let i=Math.floor((Math.min(a.x,b.x)-r)/6);i<=Math.floor((Math.max(a.x,b.x)+r)/6);i++)
      for(let j=Math.floor((Math.min(a.z,b.z)-r)/6);j<=Math.floor((Math.max(a.z,b.z)+r)/6);j++) {
        const k=key(i,j);
        if(!cells.has(k)) cells.set(k,[]);
        cells.get(k).push(segment);
      }
  }
  function line(way,width) {
    const n=Math.ceil(way.len);
    let a=way.at(0), w=width(0);
    for(let i=1;i<=n;i++) {
      const d=way.len*i/n, b=way.at(d), v=width(d);
      add(a,b,w,v);
      a=b; w=v;
    }
  }
  function distance(x,z) {
    const list=cells.get(key(Math.floor(x/6),Math.floor(z/6)));
    if(!list) return Infinity;
    let best=Infinity;
    for(const s of list) {
      const u=x-s.x, v=z-s.z, t=clamp((u*s.dx+v*s.dz)/s.den,0,1);
      const a=u-t*s.dx, b=v-t*s.dz;
      best=Math.min(best,Math.sqrt(a*a+b*b)-s.width-t*(s.end-s.width));
    }
    return best<=reach ? best : Infinity;
  }
  return {add,line,distance};
}

// Hinter der begehbaren Welt im Dunst auslaufen. Das grobe Raster dient nur
// dieser äußeren Grenze, nie einem Wegrand oder einer Aussparung im Spiel.
function extent(race) {
  const samples=new Map();
  function sample(i,j) {
    const k=key(i,j);
    if(samples.has(k)) return samples.get(k);
    const x=i*6,z=j*6;
    let d=Math.min(Math.hypot(x,z)-WELT.radius,race(x,z)-10);
    for(const polygon of WELT.gebiete) {
      let inside=false, [a,b]=polygon.at(-1);
      for(const [u,v] of polygon) {
        if((b>z)!==(v>z) && x<a+(u-a)*(z-b)/(v-b)) inside=!inside;
        const dx=u-a, dz=v-b, t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
        d=Math.min(d,Math.hypot(x-a-t*dx,z-b-t*dz));
        a=u; b=v;
      }
      if(inside) d=0;
    }
    const value=1-smoothstep(d,9,24);
    samples.set(k,value);
    return value;
  }
  return (x,z)=>{
    const i=Math.floor(x/6),j=Math.floor(z/6),u=x/6-i,v=z/6-j;
    return (1-v)*((1-u)*sample(i,j)+u*sample(i+1,j))+v*((1-u)*sample(i,j+1)+u*sample(i+1,j+1));
  };
}

export function landscapeSnow(options) {
  const {plan,base,fine,material,reduced,shore,trail,trees,ways,trainSite,raceSite,raceWidth,
    snowArena,bakeSite,bonfire,snowRuns,skiSite,pads,rocks,structures,groundNormals,groundPositions}=options;
  const paths=corridors(7), rail=corridors(4), course=corridors(3), outskirts=corridors(36);
  for(const {way,width} of ways) if(width) paths.line(way,d=>width(d)/2);
  for(const {a,b,half,end} of plan.segments)
    if(Math.max(Math.hypot(a.x,a.z),Math.hypot(b.x,b.z))>31 && (trail(b.x,b.z)?.edge ?? Infinity)>2)
      paths.add(a,b,half,end);
  rail.line(trainSite.path,()=>1.85);
  const pts=raceSite.pts;
  for(let i=0;i<pts.length;i+=2) {
    const [x,z]=pts[i], [u,v]=pts[i+2] ?? pts[0];
    course.add({x,z},{x:u,z:v},raceWidth+.35);
    outskirts.add({x,z},{x:u,z:v},raceWidth+.35);
  }
  const cover=extent(outskirts.distance);
  const piste=corridors(4);
  for(const run of snowRuns) for(let i=1;i<run.length;i+=2) {
    const a=run[i-1], b=run[Math.min(i+1,run.length-1)];
    piste.add(a,b,a.half+.5,b.half+.5);
  }
  const stream=corridors(3), glacier=PLAETZE.gletscher;
  for(let i=1;i<glacier.creek.length;i++) {
    const [x,z]=glacier.creek[i-1],[u,v]=glacier.creek[i];
    stream.add({x,z},{x:u,z:v},2.4);
  }
  const box=(x,z,a,b,c,d)=>Math.hypot(Math.max(a-x,0,x-b),Math.max(c-z,0,z-d));
  // Nur explizite Nutzflächen freihalten. An allen anderen Stellen bleibt
  // die gleiche windgeformte Decke, unabhängig von Dorf- und Wegabständen.
  function weight(x,z,radius) {
    if(radius<=26) return 1;
    let w=cover(x,z);
    if(!w) return 0;
    if(radius<150) {
      const track=rail.distance(x,z);
      w*=smoothstep(track,0,2.1+.36*Math.sin(.82*x+.54*z));
      w*=smoothstep(course.distance(x,z),0,2.5);
      const p=trainSite.station.local(x,z);
      // Nur Bahnsteig, Stufen und Bahnhofshaus bleiben eben. Zwischen den
      // Gebäuden und neben der Treppe läuft der Schnee bis an den Sockel.
      const station=Math.min(box(p.x,p.z,-25.6,5.6,-3.4,0),
        box(p.x,p.z,-27,7,-2.4,-.3),box(p.x,p.z,-5.08,.76,-6.2,-3));
      w*=smoothstep(station,.04,1.3);
      w*=smoothstep(Math.hypot(x-snowArena.x,z-snowArena.z),8.6,11);
      if(bonfire) w*=smoothstep(Math.hypot(x-bonfire.x,z-bonfire.z),4.6,bonfire.r);
      w*=smoothstep(Math.hypot(x-bakeSite.x,z-bakeSite.z),2.6,4.6);
      for(const p of pads) w*=smoothstep(Math.hypot(x-p.x,z-p.z),p.r0,p.r1);
    }
    if(z< -60) {
      const {s,w:crossSlope}=skiSite.LOC(x,z);
      const {LIFT,HUT}=skiSite;
      w*=smoothstep(piste.distance(x,z),0,3.8);
      // Ein- und Ausstieg, die Terrasse und die Laufwege am Gipfel.
      w*=smoothstep(box(crossSlope,s,LIFT.wU-5,LIFT.wD+5,LIFT.sB-3,LIFT.sB+8),0,3);
      w*=smoothstep(box(crossSlope,s,HUT.w-16,LIFT.wD+5,HUT.s-11,HUT.s+21),0,4);
      if(x<0) {
        const p=glacier.pond;
        w*=smoothstep(Math.hypot(x-p.x,z-p.z)-p.r,0,2)*smoothstep(stream.distance(x,z),0,2);
        const b=glacier.bridge;
        const along=(x-b.x)*b.dx+(z-b.z)*b.dz, across=(z-b.z)*b.dx-(x-b.x)*b.dz;
        w*=smoothstep(box(along,across,-b.halfLength,b.halfLength,-1.25,1.25),0,1.6);
      }
      for(const [a,b,c,d] of PLAETZE.schanzenweg.frei)
        w*=smoothstep(box(x,z,a,b,c,d),0,1.65);
      w*=smoothstep(box(x,z,189,218,-277,-142),0,3);
    }
    return w;
  }
  const mesh=new THREE.Group(), tiles=new Map();
  mesh.name='Schneelandschaft';
  const step=reduced ? .375 : .25;
  // Feines Gitter für Dorf, Ufer und Laternenweg. Die übrigen Kacheln
  // haben je ein Viertel der Dreiecke und werden einzeln ausgeblendet.
  function detailed(x,z) {
    return Math.hypot(x,z)<40 || (x>=-20 && x<=48 && z>=32 && z<=68) || (trail(x,z)?.edge ?? Infinity)<8;
  }
  // Spielgebiete einschließlich 24 m Auslauf. Im Westen ragt die
  // Rennstrecke über den kreisförmigen Dorfrand hinaus.
  const bounds=WELT.gebiete.flat().concat(pts, [[-WELT.radius,-WELT.radius],[WELT.radius,WELT.radius]]);
  const range=axis=>{
    const values=bounds.map(p=>p[axis]);
    return [Math.floor(Math.min(...values)/size)-2,Math.ceil(Math.max(...values)/size)+2];
  };
  const [left,right]=range(0), [back,front]=range(1);
  for(let i=left;i<right;i++) for(let j=back;j<front;j++) {
    const x=i*size,z=j*size;
    let active=false, high=false;
    for(let a=0;a<=size;a+=6) for(let b=0;b<=size;b+=6) {
      if(!cover(x+a,z+b)) continue;
      active=true;
      if(!high && detailed(x+a,z+b)) high=true;
    }
    if(active) tiles.set(key(i,j),{x,z,size,coarseStep:2*step,step:high?step:2*step});
  }
  for(const [k,tile] of tiles) {
    tile.edges=[-stride,stride,-1,1].map(offset=>tiles.get(k+offset)?.step>tile.step);
    const part=dorfSchnee(plan,base,fine,material,reduced,trail,shore,trees,
      {rocks,structures,groundNormals,groundPositions,tile,weight,footpath:paths.distance});
    if(!part.mesh.geometry.index.count) continue;
    part.mesh.geometry.computeBoundingSphere();
    mesh.add(part.mesh);
    tile.lift=part.lift;
  }
  function lift(x,z,ground) {
    return tiles.get(key(Math.floor(x/size),Math.floor(z/size)))?.lift?.(x,z,ground) ?? 0;
  }
  function cull(camera,far) {
    for(const part of mesh.children) {
      const {center,radius}=part.geometry.boundingSphere;
      part.visible=center.distanceToSquared(camera)<(far+radius)**2;
    }
  }
  return {mesh,lift,cull};
}
