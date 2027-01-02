// node tests/schneelandschaft.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { planDorfwege, snowTrail } from '../public/js/dorfwege.js';
import { landscapeSnow } from '../public/js/landschaft.js';
import { PLAETZE } from '../public/js/plaetze.js';
import { kotaWay } from '../public/js/kota.js';
import { landscapeHeight } from '../public/js/lichtung.js';

const curve=points=>kotaWay(points.map(([x,z])=>({x,z})));
const route=PLAETZE.schanzenweg;
const way=curve(route.pts), trail=snowTrail({...route,way,abzweig:curve(route.steg)});
const plan=planDorfwege([7,17,27],()=>0);
plan.connectTrail(way);
const branch=curve([[-28,0],[-46,0],[-64,0],[-90,0]]);
plan.strip(branch.at(0),branch.at(8),.9);
const flat=()=>0;
const rail=curve([[-80,-55],[80,-55]]);
const options={
  plan,trail,base:flat,fine:[],material:new THREE.MeshLambertMaterial(),shore:()=>Infinity,
  ways:[{way:branch,width:()=>1.8}],trees:[],structures:[],rocks:[],pads:[],
  trainSite:{path:rail,station:{local:(x,z)=>({x:x-5,z:z+55})}},
  raceSite:{pts:[[-40,55],[-60,55],[-70,55],[-80,65],[-40,65]]},raceWidth:3,
  snowArena:{x:-36,z:-19},bakeSite:{x:37,z:4},bonfire:PLAETZE.sonnwend,
  snowRuns:[[{x:28,z:-180,half:11},{x:28,z:-205,half:11}]],
  skiSite:{LOC:(x,z)=>({w:x-28,s:-92-z}),LIFT:{wU:29,wD:32.2,sB:-6},HUT:{w:-4,s:232}}
};
for(const reduced of [true,false]) {
  const {mesh,lift,cull}=landscapeSnow({...options,reduced});
  for(const [x,z] of [[-42,30],[-65,-28],[0,87],[56,20],[83,0],[-76,-124],[47,-180],[165,-55],[227,-166]]) {
    const heights=Array.from({length:10},(_,i)=>lift(x+i*.5,z));
    assert(Math.min(...heights)>.015 && Math.max(...heights)-Math.min(...heights)>.035,
      'Flache oder fehlende Verwehungen bei '+[x,z]);
  }
  assert(Math.abs(lift(21,45)-landscapeHeight(21,45))<1e-6,'Die Lichtung hat sich verändert');
  for(let x=-86;x<=-36;x+=.5) {
    assert(Math.abs(lift(x,0)-.039)<1e-5,'Nebenweg überweht');
    assert(lift(x,1.8)>.12 && lift(x,-1.8)>.12,'Böschung am Nebenweg fehlt');
  }
  for(const [x,z] of [[0,-55],[-52,55],[37,4],[-36,-19],[-42,14.5],[203,-120],[28,-190]]) {
    assert.equal(lift(x,z),0,'Aussparung überweht bei '+[x,z]);
  }
  // Jeder gemeinsame Scheitel hat identische Höhe, Neigung und Lichtwerte.
  const seams=new Map();
  let joined=0;
  for(const part of mesh.children) {
    const {position:p,normal:n,driftCurve,packedSnow}=part.geometry.attributes;
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),z=p.getZ(i);
      if(x%24 && z%24) continue;
      const key=x+','+z;
      const values=[p.getY(i),n.getX(i),n.getY(i),n.getZ(i),driftCurve.getX(i),packedSnow.getX(i)];
      assert(values.every(Number.isFinite));
      if(seams.has(key)) {
        const previous=seams.get(key);
        assert(values.every((v,j)=>Math.abs(v-previous[j])<1e-5),'Naht bei '+key+' '+values+' / '+previous);
        joined++;
      } else seams.set(key,values);
      if(p.getY(i)>.02) assert(Math.abs(lift(x,z,0)-p.getY(i))<1e-5,'Laufhöhe bei '+key);
    }
  }
  assert(joined>1000);
  cull(new THREE.Vector3(),100);
  assert(mesh.children.some(p=>p.visible) && mesh.children.some(p=>!p.visible));
  console.log(reduced?'low':'normal',mesh.children.length,'Kacheln,',joined,'geprüfte Übergänge');
  for(const part of mesh.children) part.geometry.dispose();
}
