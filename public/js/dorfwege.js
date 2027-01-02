import * as THREE from 'three';
import { landscapeHeight } from './lichtung.js';

const { smoothstep, clamp } = THREE.MathUtils;
const tau = 2 * Math.PI;
const polar = (a, r) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
const angle = p => Math.atan2(p.z, p.x);
const snowEdge = (x, z) => .14 * Math.sin(2.4 * x + 1.55 * z) +
  .085 * Math.sin(3.2 * z - 1.6 * x) + .038 * Math.cos(5.1 * x - 3.8 * z);

// Abstand zur gewalzten Fläche. Die Mittellinie schwingt langsam, der
// Saum variiert kleinräumig. An Abzweigungen zählt der nächste Wegrand.
export function snowTrail({way,abzweig,breite,platz,frei}, rail) {
  const cells=new Map(), key=(i,j)=>1000*i+j, reach=20;
  function add(line,width) {
    const n=Math.ceil(line.len/.65);
    let a;
    for(let i=0;i<=n;i++) {
      const d=line.len*i/n, p=line.at(d);
      const sway=.73*Math.sin(.24*d+.52*Math.sin(.13*d))+.15*Math.sin(.5*d);
      const bend=smoothstep(Math.min(d,line.len-d),2,11)*sway;
      const b={x:p.x+p.nx*bend,z:p.z+p.nz*bend,p};
      if(a) {
        const dx=b.x-a.x,dz=b.z-a.z, seg={x:a.x,z:a.z,ax:a.p.x,az:a.p.z,bx:p.x,bz:p.z,dx,dz,len2:dx*dx+dz*dz||1,width,d,step:line.len/n};
        for(let u=Math.floor((a.x-reach)/8);u<=Math.floor((a.x+reach)/8);u++)
          for(let v=Math.floor((a.z-reach)/8);v<=Math.floor((a.z+reach)/8);v++){
            const k=key(u,v);
            if(!cells.has(k)) cells.set(k,[]);
            cells.get(k).push(seg);
          }
      }
      a=b;
    }
  }
  add(way,breite/2);
  add(abzweig,1.5);
  return (x,z)=>{
    const list=cells.get(key(Math.floor(x/8),Math.floor(z/8)));
    if(!list) return null;
    let edge=Math.max(Math.abs(x-platz.x)-platz.b/2,Math.abs(z-platz.z)-platz.t/2);
    let along=0,axis=Infinity;
    for(const s of list) {
      const u=x-s.x,v=z-s.z,t=clamp((u*s.dx+v*s.dz)/s.len2,0,1);
      const dist=Math.sqrt((u-t*s.dx)**2+(v-t*s.dz)**2);
      // Auch in engen Schwüngen Platz für beide Skier auf der Fahrspur lassen.
      if(dist<2.1) axis=Math.min(axis,Math.hypot(x-s.ax-t*(s.bx-s.ax),z-s.az-t*(s.bz-s.az)));
      if(dist-s.width<edge) { edge=dist-s.width; along=s.d-(1-t)*s.step; }
    }
    if(edge>=16) return null;
    let weight=1-smoothstep(edge,10,16);
    for(const [a,b,c,d] of frei)
      weight*=smoothstep(Math.max(a-x,x-b,c-z,z-d),0,1.65);
    if(rail) weight*=smoothstep(rail(x,z),1.85,3.8);
    // Die feinen Ausbuchtungen folgen der Weglänge, auch bei wechselnder Richtung.
    const fray=.11*Math.sin(along*3.7+.8*Math.cos(along*1.6))+.065*Math.sin(5.3*along);
    return {weight,edge:Math.min(edge+fray+1.12*snowEdge(x,z),axis-1.08)};
  };
}

export function planDorfwege(roads, ringOff) {
  const segments = [], centres = [], doors = [], crossings = [], squares = [];
  const ringAt = (r, a) => polar(a, r + ringOff(r, a));
  function strip(a, b, half, end = half, target = segments) {
    if (![a.x, a.z, b.x, b.z, half, end].every(Number.isFinite)) throw new Error('UngÃ¼ltiger Abschnitt im Dorfwegenetz');
    const dx = b.x - a.x, dz = b.z - a.z;
    target.push({ a, b, dx, dz, den: dx * dx + dz * dz || 1, half, end });
  }
  // Pflaster und Laufhöhe laufen gemeinsam aus. Am Schanzenweg führt
  // eine schmaler werdende Zunge vom äußeren Ring bis in die erste Kurve.
  let exit;
  function connectTrail(way) {
    const start=way.at(0);
    strip(ringAt(roads.at(-1),angle(start)),start,1.28,1.46);
    let a=start;
    for(let i=1;i<=8;i++) {
      const b=way.at(i);
      strip(a,b,1.46-.092*(i-1),1.46-.092*i);
      a=b;
    }
    exit=a;
  }
  // Die nördliche Gabelung bekommt dasselbe Steinraster wie der Ringweg.
  const north=[];
  function paveWay(way,width) {
    const n=Math.ceil(way.len/.75);
    for(let i=0;i<n;i++) {
      const d=way.len*i/n, e=way.len*(i+1)/n;
      strip(way.at(d),way.at(e),width(d)/2,width(e)/2,north);
    }
  }
  function stripDistance(x,z,s) {
    const t=clamp(((x-s.a.x)*s.dx+(z-s.a.z)*s.dz)/s.den,0,1);
    return Math.hypot(x-s.a.x-t*s.dx,z-s.a.z-t*s.dz)-s.half-(s.end-s.half)*t;
  }
  function northDistance(x,z) {
    if(z> -25) return Infinity;
    let d=Infinity;
    for(const s of north) {
      if(Math.abs(x-s.a.x)>4 || Math.abs(z-s.a.z)>4) continue;
      d=Math.min(d,stripDistance(x,z,s));
    }
    return d;
  }
  function pavingWeight(x,z) {
    const r=Math.hypot(x,z);
    const plain=Math.max(1-smoothstep(r,31.5,35),1-smoothstep(northDistance(x,z),.12,.58));
    if(!exit || r<31.5) return plain;
    const end=Math.hypot(exit.x,exit.z);
    const taper=1-smoothstep(r+.20*Math.sin(z*3+x),end-2.2,end+.35);
    return Math.max(plain,taper*(1-smoothstep(Math.hypot(x-exit.x,z-exit.z),5,7)));
  }
  function distance(x, z) {
    const a = Math.atan2(z, x), r = Math.hypot(x, z);
    let d = Infinity;
    for (const road of roads) {
      const w = (road < 10 ? 1.2 : 1.4) * (1 + .10 * Math.sin(5 * a + road * 1.3) + .05 * Math.sin(11 * a + road));
      d = Math.min(d, Math.abs(r - road - ringOff(road, a)) - w);
    }
    for (const square of squares) {
      const dx = x - square.x, dz = z - square.z;
      const u = (dx * square.c + dz * square.s) / square.depth;
      const v = (dz * square.c - dx * square.s) / square.width;
      d = Math.min(d, (Math.hypot(u, v) - 1) * square.depth);
    }
    d = Math.min(d, northDistance(x, z));
    for (const s of segments) d=Math.min(d,stripDistance(x,z,s));
    return d + .065 * Math.sin(x * 1.34 + z * .72) + .045 * Math.cos(z * 1.57 - x * .49);
  }
  function house(h) {
    const p = h.position, a = angle(p), r = Math.hypot(p.x, p.z), depth = h.userData.d / 2;
    const threshold = polar(a, r - depth - .16);
    const offset = h.userData.snowPlan?.doorX ?? 0;
    threshold.x -= Math.sin(a)*offset;
    threshold.z += Math.cos(a)*offset;
    const available = roads.filter(q => q < r - depth + 1.25);
    const road = available.reduce((best, q) => Math.abs(r - depth - q) < Math.abs(r - depth - best) ? q : best, roads[0]);
    strip(ringAt(road, a), threshold, .72, 1.04);
    doors.push(threshold);
    centres.push({ ...p, a, c: Math.cos(a), s: Math.sin(a), plan: h.userData.snowPlan,
      depth, width: (h.userData.snowWidth ?? h.userData.w) / 2 + .34 });
  }
  function houseDistance(x, z) {
    let d = Infinity;
    for (const p of centres) {
      const dx = x - p.x, dz = z - p.z, { c,s } = p;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
      const across = Math.abs(-s * dx + c * dz) - p.width;
      const lengthwise = c * dx + s * dz;
      const along = Math.abs(lengthwise) - p.depth - (lengthwise < 0 ? .43 : .15);
      d = Math.min(d, Math.hypot(Math.max(0, across), Math.max(0, along)));
    }
    return d;
  }
  // Seitliche Verwehungen folgen den Rundungen. Zur Tür hin bleibt die Stufe frei.
  function sideSnow(x,z) {
    let height = 0;
    for (const p of centres) {
      const dx=x-p.x, dz=z-p.z;
      if (!p.plan || Math.abs(dx)>4 || Math.abs(dz)>4) continue;
      const {flat,side,depth,shift} = p.plan;
      const across = Math.abs(p.c*dz-p.s*dx);
      const along = p.c*dx+p.s*dz+shift;
      const edge = Math.hypot(Math.max(0,across-flat)/side,along/depth);
      const mound = 1-smoothstep(edge,.88,2.38);
      const shoulder = smoothstep(across,.72,flat+.32);
      const wind = .52+.08*Math.sin(1.7*x+z)+.06*Math.cos(2*z-x);
      height = Math.max(height,wind*shoulder*mound);
    }
    return height;
  }
  function connect(a, b, obstacles) {
    const candidates = [];
    for (let i = 0; i < 240; i++) {
      const heading = tau * i / 240, start = ringAt(a, heading), end = ringAt(b, heading);
      let clearance = Infinity;
      for (let j = 0; j <= 32 && clearance >= 1.68; j++) {
        const t = j / 32, x = start.x + (end.x - start.x) * t, z = start.z + (end.z - start.z) * t;
        clearance = Math.min(clearance, houseDistance(x, z), obstacles(x, z));
      }
      if (clearance >= 1.68) candidates.push({ start, end, heading, clearance });
    }
    candidates.sort((p, q) => q.clearance - p.clearance);
    const chosen = [];
    for (const p of candidates) {
      if (chosen.length >= (a < 10 ? 4 : 5)) break;
      if (chosen.some(q => Math.cos(p.heading - q.heading) > Math.cos(1.05))) continue;
      chosen.push(p);
      crossings.push(p);
      strip(p.start, p.end, .96);
    }
  }
  const apron = (p, width) => strip(p, p, width);
  const approach = (p, road, width = .91) => strip(ringAt(road, angle(p)), p, width, width + .16);
  const square = (p, heading, depth, width) => squares.push({ ...p, c: Math.cos(heading), s: Math.sin(heading), depth, width });
  return { segments, north, northDistance, paveWay, connectTrail, pavingWeight, strip, square, house, connect, distance, houseDistance, sideSnow, ringAt, approach, apron, doors, crossings };
}

// Die Schneedecke folgt den Dreiecken des sichtbaren Geländes.
export function dorfSchnee(plan, base, fine, material, reduced, trail, shore = () => Infinity,
  trees = [], { rocks=[], structures=[], groundNormals, groundPositions, tile, weight, footpath } = {}) {
  // Ein Überstand für die Normalen und den Höhenvergleich an den Kachelgrenzen.
  const step=tile?.step ?? (reduced ? .375 : .25);
  const border=tile ? Math.ceil(1.5/step) : 0, pad=border*step;
  const x0=tile ? tile.x-pad : -36, z0=tile ? tile.z-pad : (trail?-135:-36);
  const x1=tile ? tile.x+tile.size+pad : (trail?246:54), z1=tile ? tile.z+tile.size+pad : 81;
  const nx=(x1-x0)/step, nz=(z1-z0)/step, stride=nx+1;
  const lifts=new Float32Array(stride*(nz+1)), idx=[];
  const pos=new Float32Array(lifts.length*3), uv=new Float32Array(lifts.length*2), surface=new Float32Array(lifts.length);
  const covered=new Uint8Array(nx*nz);

  function obstacles(items,inner,span) {
    const bins=new Map(),key=(i,j)=>1000*i+j;
    for(const p of items) {
      const r=inner*p.r+span;
      if(!(p.r>0) || p.gone || p.x<x0-r || p.x>x1+r || p.z<z0-r || p.z>z1+r) continue;
      for(let i=Math.floor((p.x-r)/6);i<=Math.floor((p.x+r)/6);i++)
        for(let j=Math.floor((p.z-r)/6);j<=Math.floor((p.z+r)/6);j++){
          const k=key(i,j);
          if(!bins.has(k)) bins.set(k,[]);
          bins.get(k).push(p);
        }
    }
    return (x,z)=>{
      let factor=1;
      const list=bins.get(key(Math.floor(x/6),Math.floor(z/6)));
      if(!list) return 1;
      for(const p of list) {
        const dx=x-p.x, dz=z-p.z, radius=inner*p.r;
        if (Math.abs(dx)>radius+span || Math.abs(dz)>radius+span) continue;
        factor=Math.min(factor,smoothstep(Math.hypot(dx,dz),radius,radius+span));
      }
      return factor;
    };
  }
  const tree=obstacles(trees,1.32,1.4), rock=obstacles(rocks,.64,1.1);
  const solid=obstacles(structures.filter(p=>p.r>.4),1.12,1.85);
  const patches=fine.filter(b=>b.snowGround && b[0]<x1 && b[1]>x0 && b[2]<z1 && b[3]>z0);
  function layer(x,z) {
    const radius=Math.hypot(x,z), ice=shore(x,z), route=trail ? trail(x,z) : null;
    const village=1-smoothstep(radius,30,35.5);
    let side=footpath && radius>30 ? footpath(x,z) : Infinity;
    if(side<2.5) side+=.7*snowEdge(x,z);
    const active=weight ? weight(x,z,radius) : (route?.weight ?? 1);
    // Keine Wellen auf dem Eis. Am Ufer liegt die Decke knapp unter der
    // Eisoberfläche (8 cm), erst außerhalb der Bande steigt sie weich an.
    if (!active || ice<-.9) return [0,0];
    const wind=landscapeHeight(x,z);
    const drift=wind*solid(x,z);
    let loose=drift, packed=0, path=0, paved=0;
    if(village>0) {
      const d=plan.distance(x,z), nearWall=1-smoothstep(plan.houseDistance(x,z),.15,1.55);
      const verge=1-smoothstep(d,.45,1.6);
      loose=THREE.MathUtils.lerp(loose,Math.max(loose,.155+.08*nearWall),verge);
      loose*=smoothstep(d+snowEdge(x,z),-.13,.94);
      if (nearWall>0) loose=Math.max(loose,plan.sideSnow(x,z)*smoothstep(d,-.11,.86));
      packed=(.040+.008*Math.sin(x*2.4-z*1.8))*(1-smoothstep(d,-.44,.03));
      paved=1-smoothstep(d,-.22,.72);
      path=village*paved;
      // Am Ende der Pflasterzunge übernimmt der gewalzte Weg. Erst
      // jenseits der Schulter darf die volle Windhöhe zurückkehren.
      const distance=Math.min(side,route?.edge ?? Infinity);
      const fade=THREE.MathUtils.lerp(1,village,smoothstep(distance,.5,1.8));
      loose=THREE.MathUtils.lerp(drift,loose,fade);
      packed*=fade;
    }
    let highlight=1;
    const branch=side<2 && side<(route?.edge ?? Infinity);
    if(branch || (route && route.edge<2)) {
      // Wo beide Wege zusammentreffen, bleibt das Pflaster frei.
      const e=branch ? side : route.edge, rim=1-smoothstep(e,.46,1.85);
      const rise=smoothstep(e,-.17,.54);
      const swell=smoothstep(wind,.10,.45);
      const shoulder=Math.max(loose,.209+.16*swell);
      const profile=THREE.MathUtils.lerp(.039,THREE.MathUtils.lerp(loose,shoulder,rim),rise);
      const blend=branch ? 1-village : 1;
      const transition=branch ? blend : 1-paved*village;
      loose=THREE.MathUtils.lerp(loose,profile,transition);
      packed*=1-rim*transition;
      const tread=1-smoothstep(e,-.24,.39);
      path=branch ? path+blend*tread : Math.max(path,route.weight*tread);
      // Licht nur auf einzelnen höheren Kuppen, kein weißer Saum.
      highlight=1-blend*rim*(1-.82*swell);
    }
    loose=Math.min(loose,.044)+Math.max(0,loose-.044)*Math.min(tree(x,z),rock(x,z));
    // Nur ein dünner Schneefilm zwischen den Steinen, auch an der Gabelung.
    if(radius>30 && z< -25) {
      const road=(1-village)*(1-smoothstep(plan.northDistance(x,z)+snowEdge(x,z)*.75,-.18,.52));
      loose=THREE.MathUtils.lerp(loose,.036,road);
      path=Math.max(path,road);
    }
    const bank=smoothstep(ice,.55,2.15);
    const lip=.069*smoothstep(ice,-.9,-.15);
    return [active*(lip*(1-bank)+(loose+packed)*bank),path,highlight];
  }

  const axis=base.axis;
  function samples(start,n) {
    if(!axis) return;
    let cell=0;
    return Array.from({length:n+1},(_,i)=>{
      const x=start+i*step;
      while(cell<axis.length-2 && axis[cell+1]<=x) cell++;
      return [cell,(x-axis[cell])/(axis[cell+1]-axis[cell])];
    });
  }
  const xs=samples(x0,nx),zs=samples(z0,nz);
  const normals=groundNormals && axis ? new Float32Array(lifts.length*3) : null;
  const curve=new Float32Array(lifts.length), up=new Float32Array(lifts.length).fill(1);
  const a=new THREE.Vector3(), b=new THREE.Vector3();
  for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
    const k=j*stride+i, x=x0+i*step, z=z0+j*step;
    const [h,path,highlight=1]=layer(x,z);
    curve[k]=h>0 ? highlight : 0;
    lifts[k]=h;
    const y=groundPositions ? 0 : base(x,z);
    pos[k*3]=x; pos[k*3+1]=y+h-.012*(1-smoothstep(h,0,.014)); pos[k*3+2]=z;
    uv[k*2]=(x+220)/440; uv[k*2+1]=1-(z+220)/440;
    surface[k]=path;
    if (!normals && !groundPositions) continue;
    let [ix,t]=xs[i], [iz,s]=zs[j], width=axis.length, gp=groundPositions, gn=groundNormals;
    for(const box of patches) {
      if(x<box[0] || x>box[1] || z<box[2] || z>box[3]) continue;
      ({width,gp,gn}=box.snowGround);
      const spacing=box.snowGround.spacing ?? .5, u=(x-box[0])/spacing,v=(z-box[2])/spacing;
      ix=Math.min(width-2,Math.floor(u)); iz=Math.min(gp.count/width-2,Math.floor(v));
      t=u-ix; s=v-iz; break;
    }
    const p=iz*width+ix, diag=t+s<=1?p:p+width+1;
    if (gp) pos[3*k+1]+=gp.getY(p+1)*Math.min(t,1-s)
      +gp.getY(p+width)*Math.min(s,1-t)+gp.getY(diag)*Math.abs(1-t-s);
    // Das grobe Grundgitter kann ein paar Zentimeter über der rechnerischen
    // Seehöhe liegen. Auch die äußersten Dreiecke am Eis müssen darunter bleiben.
    if (h>0 && shore(x,z)<=.55) {
      const excess=Math.max(0,pos[k*3+1]-.069);
      pos[k*3+1]-=excess;
      lifts[k]=Math.max(0,h-excess);
    }
    if (!normals) continue;
    a.fromBufferAttribute(gn,p+1).multiplyScalar(Math.min(t,1-s));
    a.addScaledVector(b.fromBufferAttribute(gn,p+width),Math.min(s,1-t));
    a.addScaledVector(b.fromBufferAttribute(gn,diag),Math.abs(1-t-s));
    up[k]=a.y;
    if(h<.05) a.toArray(normals,3*k);
  }
  // An einer groben Nachbarkachel liegen sowohl die Höhe als auch die
  // Lichtwerte der Zwischenpunkte genau auf der Verbindung ihrer Enden.
  function midpoints(visit) {
    if(!tile) return;
    for(const [edge,coarse] of tile.edges.entries()) {
      if(!coarse) continue;
      const delta=edge<2 ? stride : 1;
      const start=border*(stride+1)+[0,nx-2*border,0,(nz-2*border)*stride][edge];
      for(let i=1;i<nx-2*border;i+=2) visit(start+i*delta,delta);
    }
  }
  midpoints((k,d)=>{
    pos[3*k+1]=(pos[3*(k-d)+1]+pos[3*(k+d)+1])*.5;
    for(const field of [lifts,surface,up]) field[k]=(field[k-d]+field[k+d])*.5;
  });
  for(let j=0;j<nz;j++) for(let i=0;i<nx;i++) {
    const k=j*stride+i;
    if (!(lifts[k] || lifts[k+1] || lifts[k+stride] || lifts[k+stride+1])) continue;
    covered[j*nx+i]=1;
    if(j<border || j>=nz-border || i<border || i>=nx-border) continue;
    idx.push(k,k+stride,k+1,k+1,k+stride,k+stride+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geo.setAttribute('groundUp',new THREE.BufferAttribute(up,1));
  geo.setAttribute('packedSnow',new THREE.BufferAttribute(surface,1));
  const r=Math.round(1.125/step);
  const neighborStep=tile ? tile.coarseStep/step : 1;
  const edgeSample=(i,j)=>tile && (i===border || i===nx-border || j===border || j===nz-border);
  for(let j=r;j<=nz-r;j++) for(let i=r;i<=nx-r;i++){
    const k=j*stride+i,h=lifts[k];
    const offset=edgeSample(i,j) ? neighborStep*2 : r, row=offset*stride;
    const mean=(lifts[k-offset]+lifts[k+offset]+lifts[k-row]+lifts[k+row])*.25;
    const relief=clamp((h-mean)*4.7+(h-.13)*.85,-.45,.8);
    curve[k]=relief*(relief>0?curve[k]:1)*smoothstep(h,.01,.07)*(1-surface[k]);
  }
  geo.setAttribute('driftCurve',new THREE.BufferAttribute(curve,1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Beide Kacheln verwenden auf der gemeinsamen Linie dieselbe zentrale Differenz.
  if(tile) {
    const n=geo.attributes.normal;
    for(let j=border;j<=nz-border;j++) for(let i=border;i<=nx-border;i++) {
      if(!edgeSample(i,j)) continue;
      const k=j*stride+i,d=neighborStep,row=d*stride;
      a.set(pos[3*(k-d)+1]-pos[3*(k+d)+1],2*step*d,pos[3*(k-row)+1]-pos[3*(k+row)+1]).normalize();
      n.setXYZ(k,a.x,a.y,a.z);
    }
  }
  if (normals) for(let k=0;k<lifts.length;k++) {
    if (lifts[k]>=.05) continue;
    a.fromBufferAttribute(geo.attributes.normal,k).lerp(b.fromArray(normals,k*3),1-smoothstep(lifts[k],.012,.05)).normalize();
    geo.attributes.normal.setXYZ(k,a.x,a.y,a.z);
  }
  midpoints((k,d)=>{
    const normal=geo.attributes.normal.array;
    for(let i=0;i<3;i++) normal[k*3+i]=(normal[(k-d)*3+i]+normal[(k+d)*3+i])*.5;
    curve[k]=(curve[k-d]+curve[k+d])*.5;
  });
  // Nur belegte Punkte an die GPU schicken. Für die Laufhöhe genügt
  // anschließend ein Höhenwert je Punkt im regelmäßigen Raster.
  const heights=new Float32Array(lifts.length);
  for(let k=0;k<lifts.length;k++) heights[k]=pos[3*k+1];
  if(tile || trail) {
    const ids=new Uint32Array(lifts.length);
    for(const k of idx) ids[k]=1;
    let count=0;
    for(let k=0;k<ids.length;k++) if(ids[k]) ids[k]=++count;
    for(const [name,attr] of Object.entries(geo.attributes)){
      const n=attr.itemSize, values=new Float32Array(count*n);
      for(let k=0;k<ids.length;k++) if(ids[k])
        for(let c=0;c<n;c++) values[(ids[k]-1)*n+c]=attr.array[k*n+c];
      geo.setAttribute(name,new THREE.BufferAttribute(values,n));
    }
    const indices=geo.index.array;
    for(let k=0;k<indices.length;k++) indices[k]=ids[indices[k]]-1;
  }
  const mesh=new THREE.Mesh(geo,material);
  mesh.name='Schneedecke';
  mesh.userData.noCast=true;
  mesh.userData.snowGround=true;
  // Genau dieselben Dreiecke für Laufhöhe, Skier und Spuren verwenden.
  function lift(x,z,ground) {
    const u=(x-x0)/step,v=(z-z0)/step,i=Math.floor(u),j=Math.floor(v);
    if(i<0||i>=nx||j<0||j>=nz||!covered[j*nx+i]) return 0;
    const k=j*stride+i,t=u-i,s=v-j;
    const p=t+s<=1?k:k+stride+1, q=k+1, m=k+stride;
    const A=Math.abs(1-t-s), B=Math.min(t,1-s), C=Math.min(s,1-t);
    if (ground===undefined) return lifts[p]*A+lifts[q]*B+lifts[m]*C;
    return Math.max(0,heights[p]*A+heights[q]*B+heights[m]*C-ground);
  }
  return {mesh,lift};
}

export function dorfPflaster(plan, ground, roadLight) {
  const size = .53, limit = 68;
  const chunks = new Map();
  const palette = [0xa99999, 0xb6a6a4, 0xa999a2, 0xb3a19e, 0xb3a4aa, 0xa69aa1].map(c => new THREE.Color(c));
  let seed = 1987, villageSeed;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sites = new Map(), pitch = 2 * limit + 5;
  const key = (i, j) => (j + limit + 2) * pitch + i + limit + 2;
  // Zusätzliche Reihen erst hinter dem Dorf erzeugen, damit dessen
  // Zufallsfolge und alle gemeinsamen Zellkanten erhalten bleiben.
  const north=Math.min(-limit,...plan.north.map(s=>Math.floor(s.a.z/size)-6));
  function* rows(pad) {
    for(let j=-limit-pad;j<=limit+pad;j++) yield j;
    for(let j=-limit-pad-1;j>=north-pad;j--) yield j;
  }
  for (const j of rows(2)) for (let i = -limit - 2; i <= limit + 2; i++) {
    const x = (i + .5 * (j & 1) + .58 * (random() - .5)) * size;
    const z = (j + .61 * (random() - .5)) * size;
    // Unterschiedliche Gewichte verschieben die gemeinsame Kante zum kleineren Stein.
    const roll = random();
    const weight = roll < .25 ? -.05 - .025 * random()
      : roll > .78 ? .065 + .035 * random() : .034 * (random() - .5);
    sites.set(key(i, j), { x, z, weight });
    if(j===limit+2 && i===limit+2) villageSeed=seed;
  }
  seed=villageSeed;
  for (const j of rows(0)) for (let i = -limit; i <= limit; i++) {
    const { x, z, weight } = sites.get(key(i, j));
    const weightAtSite=plan.pavingWeight(x,z);
    if (!weightAtSite || plan.distance(x, z) > .56) continue;
    // Nachbarsteine teilen ihre Rohkanten. Der Abstand zur Rohkante bestimmt die offene Fuge.
    let cell = [[-.65, -.65], [.65, -.65], [.65, .65], [-.65, .65]];
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
      if (!u && !v) continue;
      const other = sites.get(key(i + u, j + v)), dx = other.x - x, dz = other.z - z;
      const mid = (dx * dx + dz * dz + weight - other.weight) / 2, next = [];
      cell.forEach(([a, b], index) => {
        const [c, d] = cell[(index + 1) % cell.length];
        const from = a * dx + b * dz - mid, to = c * dx + d * dz - mid;
        if (from <= 0) next.push([a, b]);
        if ((from <= 0) !== (to <= 0)) next.push([a + (c - a) * from / (from - to), b + (d - b) * from / (from - to)]);
      });
      cell = next;
    }
    if (cell.length < 3) continue;
    // Bei kleinen Zellen kann der Saatpunkt außerhalb liegen. Die Kanten
    // werden um die Mitte der tatsächlichen Zelle eingerückt.
    const [cx, cz] = cell.reduce(([sx, sz], [a, b]) => [sx + a / cell.length, sz + b / cell.length], [0, 0]);
    const rim = cell.flatMap(([a, b], index) => {
      const [c, d] = cell[(index + 1) % cell.length];
      return [.16, .84].map(t => [a + (c - a) * t, b + (d - b) * t]);
    });
    // Räumliche Gruppen lassen sich auch auf dem Handy aus dem Bild ausblenden.
    const tile = Math.floor(x / 8) + ':' + Math.floor(z / 8);
    if (!chunks.has(tile)) chunks.set(tile, { pos: [], colors: [], frost: [], indices: [] });
    const { pos, colors, frost, indices } = chunks.get(tile);
    const color = palette[Math.floor(random() * palette.length)];
    const height = (.061 + .020 * random()) * weightAtSite;
    const tilt = .050 * (random() - .5), center = pos.length / 3, n = rim.length;
    const floor = ground(x, z);
    const follow = z < -34 && plan.northDistance(x,z)<1;
    function vertex(a, b, y, shade, rimFrost) {
      const px = x + a, pz = z + b;
      // Das Pflaster bleibt unter der Schneeschulter auf seiner ursprünglichen Höhe.
      const edge = smoothstep(plan.distance(px, pz) + snowEdge(px, pz) * .75, -.49, .19);
      const film = .5 + .5 * Math.sin(9.4 * px + 6.7 * pz + 1.6 * Math.sin(11.9 * pz));
      const bury = .074 * smoothstep(plan.distance(px, pz) + snowEdge(px, pz) * .75, -.19, .40);
      frost.push(Math.min(.92, rimFrost * (.62 + .38 * film) + .21 * edge));
      pos.push(px, (follow ? ground(px,pz) : floor) + y + tilt * a - bury, pz);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
    vertex(cx, cz, height + .002, 1, .07);
    for (const [scale, y, shade, rimFrost] of [[.87, height, 1, .32], [.95, height - .023, .94, .55], [.96, -.038, .81, .60]]) {
      for (const [a, b] of rim) vertex(cx + (a - cx) * scale, cz + (b - cz) * scale, y, shade, rimFrost);
    }
    for (let k = 0; k < n; k++) {
      const a = center + 1 + k, b = center + 1 + (k + 1) % n;
      indices.push(center, b, a);
      for (const offset of [0, n]) indices.push(a + offset, b + offset, a + offset + n, b + offset, b + offset + n, a + offset + n);
    }
  }
  const group = new THREE.Group();
  group.name = 'Dorfpflaster aus räumlichen Steinen';
  for (const { pos, colors, frost, indices } of chunks.values()) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('pavingFrost', new THREE.Float32BufferAttribute(frost, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, roadLight);
    // Das gemeinsame Lichtfeld schattiert das Pflaster bereits.
    mesh.userData.shDone = true;
    mesh.userData.noCast = true;
    group.add(mesh);
  }
  return group;
}
