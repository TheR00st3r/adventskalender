// node tests/dorfschnee.mjs — beide Auflösungen, ohne Browser.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { dorfSchnee, planDorfwege, snowTrail } from '../public/js/dorfwege.js';
import { kotaWay } from '../public/js/kota.js';
import { PLAETZE } from '../public/js/plaetze.js';

const rink=PLAETZE.eisstockbahn;
const water=[[-5.7028,40.7024,11.5,19.4],[rink.x0,rink.z0,3,13.5]];
const ax=-.1387545, az=.9903268;
function distance(x,z,[x0,z0,r,len]) {
  const dx=x-x0, dz=z-z0, t=THREE.MathUtils.clamp(dx*ax+dz*az,0,len);
  return Math.hypot(dx-t*ax,dz-t*az)-r;
}
const shore=(x,z)=>Math.min(distance(x,z,water[0]),distance(x,z,water[1]));
const plan=planDorfwege([7,17,27],()=>0);
plan.house({position:{x:12.5,z:0},userData:{d:2.6,snowWidth:4,
  snowPlan:{flat:1.36,side:.64,depth:1,shift:.3}}});
const tree={x:26.3,z:44.6,r:1.4};
// Die groben Bodendreiecke können am Ufer höher liegen als die ebene Eisfläche erwartet.
const base=()=>.025;
base.axis=Array.from({length:42},(_,i)=>-36+i*3);
const groundPositions=new THREE.Float32BufferAttribute(base.axis.flatMap(z=>base.axis.flatMap(x=>[x,base(),z])),3);
for (const low of [true,false]) {
  const {mesh,lift}=dorfSchnee(plan,base,[],new THREE.MeshLambertMaterial(),low,false,shore,[tree],{groundPositions});
  const {position,normal,driftCurve}=mesh.geometry.attributes;
  for (const sign of [-1,1]) {
    assert(lift(12.2,sign*2)>.28,'Schnee fehlt an der gerundeten Hausseite');
    assert(lift(12.2,sign*2)>lift(12.2,sign*3.1),'Wehe fällt nicht nach außen ab');
  }
  assert(lift(11,0)<.07,'Schnee auf der Türschwelle');
  assert(normal.array.every(Number.isFinite));
  let underCrown=0, villageCrest=0;
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), z=position.getZ(i), h=position.getY(i);
    if (shore(x,z)<=0) assert(h<.08,'Eis verdeckt');
    if (Math.hypot(x-tree.x,z-tree.z)<1.8) underCrown=Math.max(underCrown,h-base());
    if (Math.hypot(x,z)<25) villageCrest=Math.max(villageCrest,driftCurve.getX(i));
  }
  assert(underCrown<.05,'Schnee über den unteren Ästen');
  assert(villageCrest>.3,'Im Dorf fehlen Kuppen');
  for(const [x,z,r,len] of water) for(let i=0;i<1200;i++){
    const a=i/1200*2*Math.PI, t=Math.cos(a)>0?len:0;
    const px=x+ax*(t+r*Math.cos(a))-az*r*Math.sin(a);
    const pz=z+az*(t+r*Math.cos(a))+ax*r*Math.sin(a);
    assert(base()+lift(px,pz,base())<.08,'Eiskante verdeckt');
  }
  const lane=PLAETZE.loipe.filter(([x,z])=>x>16 && x<28 && z>32).map(([x,z])=>lift(x,z));
  assert(Math.max(...lane)-Math.min(...lane)>.15,'Die Loipe verläuft in einer flachen Rinne');
  mesh.geometry.dispose();
  mesh.material.dispose();
}

// Gerader Testabschnitt auf ebenem Grund, mit derselben Randvariation wie im Spiel.
const path=points=>kotaWay(points.map(([x,z])=>({x,z})));
const way=path(PLAETZE.schanzenweg.pts.slice(0,8));
plan.connectTrail(way);
const start=way.at(0), middle=way.at(6), end=way.at(9);
assert(plan.pavingWeight(middle.x,middle.z)>.7,'Pflaster endet vor der Kurve');
assert.equal(plan.pavingWeight(end.x,end.z),0);
const line={len:120,at:d=>({x:45+d,z:-60,nx:0,nz:1})};
const entrance=snowTrail({...PLAETZE.schanzenweg,way,abzweig:way});
const straight=snowTrail({way:line,abzweig:line,breite:3.4,platz:{x:165,z:-60,b:5,t:5},frei:[]},
  x=>Math.abs(x-85));
const trail=(x,z)=>z < -37 ? straight(x,z) : entrance(x,z);
for(const low of [true,false]){
  const {mesh,lift}=dorfSchnee(plan,()=>0,[],new THREE.MeshLambertMaterial(),low,trail);
  // Der Rand der Trasse darf den Ring und die ersten Steine nicht überdecken.
  const angle=Math.atan2(start.z,start.x);
  for(let a=angle-.2;a<angle+.2;a+=.01)
    assert(lift(27*Math.cos(a),27*Math.sin(a))<.055,'Schneewall quer über den Ringweg');
  for(let d=0;d<7;d+=.1) {
    const p=way.at(d);
    assert(plan.distance(p.x,p.z)<-.5 && lift(p.x,p.z)<.055,'Unterbrochener Anschluss');
  }
  const borders=[];
  for(let x=50;x<160;x+=.5){
    if(Math.abs(x-85)<5) continue;
    for(const sign of [-1,1]){
      const cross=d=>lift(x,-60+sign*d);
      assert(Math.abs(cross(.5)-.039)<.001,'Unebene Wegmitte');
      const rim=Array.from({length:11},(_,i)=>cross(1.5+i*.2));
      assert(Math.max(...rim)>.17,'Fehlende Böschung');
      let d=.5;
      while(d<3 && cross(d)<.09) d+=.05;
      borders.push(d);
      const hills=Array.from({length:15},(_,i)=>cross(4+i*.5));
      assert(Math.max(...hills)-Math.min(...hills)>.015,'Flaches Umfeld');
    }
  }
  assert(Math.max(...borders)-Math.min(...borders)>.7,'Zu gerader Rand');
  assert.equal(lift(85,-60),0,'Schnee auf dem Gleis');
  mesh.geometry.dispose();
  mesh.material.dispose();
}
