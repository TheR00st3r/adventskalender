import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { softSnow, snowHeap } from './geom.js';

const paint = color => new T.MeshLambertMaterial({ color, emissive: 0x301909 });
const light = color => new T.MeshBasicMaterial({ color });
const snow = softSnow(new T.MeshLambertMaterial({ color: 0xffffff }));
const cocoa = paint(0x743923), oak = new T.MeshLambertMaterial({color:0xe38936,emissive:0x703409}), gold = light(0xffbe38);
const glass = light(0xffcf65), cream = light(0xffedb5);
const pi = Math.PI;

function put(g, obj, x, y, z) {
  obj.position.set(x, y, z);
  g.add(obj);
  return obj;
}
export const group = (g,x,y,z) => put(g,new T.Group(),x,y,z);
const mesh = (g,geo,m,x,y,z) => put(g,new T.Mesh(geo,m),x,y,z);
export function block(g,w,h,d,m,x,y,z,r=.04) {
  return mesh(g,new RoundedBoxGeometry(w,h,d,1,r),m,x,y,z);
}
const ball = (g,r,m,x,y,z) => mesh(g,new T.SphereGeometry(r,14,10),m,x,y,z);
const disc = (g,r,h,m,x,y,z) => mesh(g,new T.CylinderGeometry(r,r,h,32),m,x,y,z);
const ring = (g,r,t,m,x,y,z) => mesh(g,new T.TorusGeometry(r,t,8,32),m,x,y,z);
const tube = (g,pts,r,m) => mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),14,r,7),m,0,0,0);

export function banks(g,w,d) {
  for (const s of [-1,1]) for (const k of [-1,1]) {
    const heap = mesh(g,snowHeap(s+k+2),snow,s*(w/2-.06),-.035,k*d*.26);
    heap.scale.set(.95,.44+.1*s*k,d*.48);
  }
}

// Höhenprofil aus den markanten Punkten der Silhouette. Dieselbe Kurve
// führt die Oberkante der Fassade, das Holz und die Schneedecke.
export function profile(points) {
  const slope = points.map(([x,y],i) => {
    const a=points[Math.max(0,i-1)], b=points[Math.min(i+1,points.length-1)];
    return (b[1]-a[1])/(b[0]-a[0]);
  });
  return x => {
    let i=0;
    while (i<points.length-2 && x>points[i+1][0]) i++;
    const [a,y]=points[i], [b,h]=points[i+1], t=T.MathUtils.clamp((x-a)/(b-a),0,1);
    return y+(h-y)*t*t*(3-2*t)+(b-a)*t*(1-t)*((1-t)*slope[i]-t*slope[i+1]);
  };
}

// Abgerundete Querschnitte entlang x. Die beiden Enden laufen in den
// Ecken des Grundrisses zurück, damit die Traufe die Hauswand umschließt.
function layer(g,w,d,base,top,m,corner,bevel) {
  const pos=[], idx=[], n=Math.ceil(w*9), count=20;
  for(let i=0;i<=n;i++) {
    const x=w*(i/n-.5), edge=Math.max(0,Math.abs(x)-w/2+corner);
    const depth=d/2-corner+Math.sqrt(Math.max(0,corner*corner-edge*edge));
    for(let j=0;j<count;j++) {
      const q=Math.floor(j/5), a=(q+j%5/4)*pi/2;
      const z=(q===0||q===3?1:-1)*(depth-bevel)+bevel*Math.cos(a);
      const y=(q<2?top(x,z)-bevel:base(x,z)+bevel)+bevel*Math.sin(a);
      pos.push(x,y,z);
      if(i) {
        const k=i*count+j, l=i*count+(j+1)%count;
        idx.push(k-count,k,l,l,l-count,k-count);
      }
    }
  }
  for(let i=1;i<count-1;i++) {
    const b=n*count;
    idx.push(0,i,i+1,b,b+i+1,b+i);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  mesh(g,geo,m,0,0,0);
}

export function roof(g,w,d,line,scale=1) {
  const seam=(x,z)=>line(x)+scale*(.24+.045*Math.sin(x*3+z)+.035*Math.cos(z*2));
  layer(g,w,d,line,(x,z)=>seam(x,z)+.16*scale,cocoa,.65,.105*scale);
  layer(g,w+.12,d+.12,seam,(x,z)=>line(x)+scale*(1.01-.13*(2*z/d)**4+.04*Math.sin(2*x+z)),snow,.69,.23*scale);
}
function wall(g,w,d,line,m,bottom=-.3) {
  layer(g,w,d,()=>bottom,x=>line(x)+.16,m,.58,.055);
}

function arch(g,w,h,m,x,y,z,r=w/2) {
  const p=new T.Shape(), a=w/2;
  p.moveTo(-a,0); p.lineTo(a,0); p.lineTo(a,h-r);
  p.absarc(a-r,h-r,r,0,pi/2);
  if(w>2*r) p.lineTo(-a+r,h);
  p.absarc(-a+r,h-r,r,pi/2,pi);
  p.closePath();
  return mesh(g,new T.ExtrudeGeometry(p,{depth:.045,bevelThickness:.025,bevelSize:.02,bevelSegments:2,curveSegments:8}),m,x,y,z);
}
function door(g,x,y,z,w,h,m,double=false) {
  arch(g,w,h,oak,x,y,z);
  arch(g,w-.24,h-.13,m,x,y,z+.065);
  if(double) block(g,.024,h-.13,.018,cocoa,x,y+(h-.13)/2,z+.14);
  for(const s of double?[-1,1]:[1]) ball(g,.085,gold,x+s*(double ? .11 : w*.26),y+h*.43,z+.18);
}
function windowPane(g,x,y,z,w,h,cross=true) {
  const r=Math.min(w/2,h*.54);
  arch(g,w,h,oak,x,y,z,r);
  arch(g,w-.2,h-.1,glass,x,y,z+.06,r-.1);
  if(cross) {
    block(g,.055,h-.1,.055,oak,x,y+h/2-.05,z+.14);
    block(g,w-.16,.058,.055,oak,x,y+h*.54,z+.14);
  }
  block(g,w+.1,.135,.32,cocoa,x,y-.06,z+.1,.06);
  block(g,w+.1,.12,.32,snow,x,y+.04,z+.12,.06);
}
function rear(g,z,w,y=1) {
  const back=group(g,0,0,z);
  back.rotation.y=pi;
  for(const s of [-1,1]) windowPane(back,s*w,y,0,.92,1.15);
}
function chimney(g,x,y,z) {
  block(g,.66,1.86,.59,paint(0xbd5030),x,y-1.04,z,.075);
  block(g,.69,.16,.68,cocoa,x,y-.2,z,.06);
  block(g,.73,.19,.72,snow,x,y-.06,z,.09);
}
function cup(g,x,y,z,size) {
  const c=group(g,x,y,z);
  c.scale.setScalar(size);
  mesh(c,new T.LatheGeometry([[0,0],[.25,0],[.38,.05],[.47,.16],[.5,.34],[.5,.65],[0,.65]].map(p=>new T.Vector2(...p)),24),cream,0,0,0);
  ring(c,.2,.06,cream,.52,.39,0);
  for(const a of [-.24,0,.24]) tube(c,[[a,.74,0],[a+.04,.86,0],[a-.04,.98,0],[a,1.1,0]],.032,glass);
}

const books=[0xc82e27,0x17606b,0xf5a333,0x30763c,0x364875].map(light);
function sign(g,cafe) {
  const s=group(g,1.59,2.18,1.83);
  block(s,.14,.28,.52,cocoa,0,0,-.16);
  block(s,.91,.095,.105,oak,.39,0,0);
  if(cafe) {
    block(s,.045,.4,.04,cocoa,.35,-.2,0);
    cup(s,.34,-.78,0,.53);
  } else {
    for(const x of [.21,.66]) block(s,.035,.24,.04,cocoa,x,-.13,0);
    block(s,.9,.57,.11,cocoa,.43,-.48,0,.055);
    for(const k of [-1,1]) {
      const leaf=block(s,.32,.32,.09,cream,.43+k*.17,-.47,.095);
      leaf.rotation.z=k*.09;
      block(s,.31,.025,.05,oak,.43+k*.17,-.638,.125).rotation.z=k*.09;
    }
  }
}

export function storefront(g,cafe) {
  const line=profile(cafe
    ? [[-2.36,1.95],[-1.42,2.53],[-.64,2.57],[.42,2.98],[1.13,2.96],[2.36,2.16]]
    : [[-2.36,1.98],[-1.46,2.49],[-.24,2.75],[.92,3.54],[1.67,3.56],[2.36,2.55]]);
  wall(g,4.1,3.1,line,paint(cafe?0xf48b63:0x23818c));
  roof(g,4.65,3.86,line);
  banks(g,4.1,3.1);
  rear(g,-1.55,.91);
  door(g,1.1,.015,1.55,1.07,1.99,paint(cafe?0xe53947:0xffa637));
  sign(g,cafe);
  const x=-.66;
  windowPane(g,x,.63,1.55,cafe?2.16:1.75,1.44,false);
  if(cafe) {
    chimney(g,-1.1,4.29,-.8);
    for(const k of [-1,1]) block(g,.057,1.34,.065,oak,x+k*.34,1.34,1.7);
    cup(g,-1.33,.74,1.76,.28);
    for(const [h,m] of [[.78,cocoa],[.88,oak],[.98,cream]]) disc(g,.23,.1,m,-.56,h,1.8);
    ball(g,.056,books[0],-.53,1.08,1.8);
    // Sitzplatz und Tasse verwenden dieselben Koordinaten wie makeSeat.
    disc(g,.38,.09,oak,-1.04,.73,2.45);
    disc(g,.07,.7,cocoa,-1.04,.36,2.45);
    disc(g,.23,.07,cocoa,-1.04,.045,2.45);
    for(const [sx,sz] of [[-1.45,1.9],[-.38,2.52]]) {
      disc(g,.218,.115,oak,sx,.46,sz);
      for(let i=0;i<3;i++) {
        const a=i*2*pi/3;
        disc(g,.04,.45,cocoa,sx+.13*Math.cos(a),.22,sz+.13*Math.sin(a));
      }
    }
  } else {
    disc(g,.288,.09,glass,1.14,2.76,1.59).rotation.x=pi/2;
    ring(g,.29,.052,oak,1.14,2.76,1.65);
    for(const a of [0,pi/2]) block(g,.04,.56,.05,oak,1.14,2.76,1.66).rotation.z=a;
    block(g,1.55,.085,.16,cocoa,x,1.33,1.74);
    for(const [i,dx,y,k] of [[0,-.25,1.38,0],[1,-.04,1.38,0],[3,.17,1.38,0],[0,-.52,.72,0],[4,-.32,.72,0],[2,-.12,.72,0],[3,.2,.72,-.3],[2,.51,.72,0]]) {
      block(g,.18,.38,.13,books[i],x+dx,y+.19,1.76,.015).rotation.z=k;
    }
    block(g,1.84,.12,.43,oak,x,.43,1.99);
    for(const a of [-1.4,.08]) block(g,.13,.42,.34,cocoa,a,.21,1.99);
    block(g,.85,.35,.45,cocoa,-1.58,.18,2.27);
    books.forEach((m,i)=>block(g,.145,.32,.27,m,-1.89+i*.155,.47,2.27,.015));
  }
}

export function christmasShop(g,nutcracker) {
  const line=profile([[-3.72,3.52],[-2.25,4.55],[-.63,5.15],[.36,5.03],[1.87,4.3],[3.72,3.62]]);
  block(g,6.45,2.93,4.8,paint(0xa43931),0,1.09,0,.39);
  wall(g,6.63,4.97,line,paint(0xffedc4),2.44);
  roof(g,7.36,5.74,line,1.28);
  banks(g,6.45,4.8);
  rear(g,-2.485,1.59,3.02);
  rear(g,-2.4,1.59,.78);
  for(const s of [-1,1]) {
    const side=group(g,3.315*s,0,0);
    side.rotation.y=s*pi/2;
    windowPane(side,0,2.91,0,1.08,1.04);
    windowPane(g,s*1.58,3.03,2.485,1.06,1.04);
    windowPane(g,s*1.84,.61,2.4,1.88,1.76,false);
    block(g,1.98,.14,.58,snow,s*1.84,.64,2.61,.07);
  }
  door(g,0,.2,2.4,1.43,2.16,paint(0x178561));
  for(let i=0;i<2;i++) block(g,1.86-i*.16,.135,.74,paint(0x696576),0,.05+i*.13,2.8-i*.22);
  nutcracker(g,-1.84,.72,2.71,1.36,0xc4262e);
  const bow=group(g,1.84,.73,2.71);
  block(bow,1.5,.08,.19,cocoa,0,0,0);
  mesh(bow,new T.TorusGeometry(.63,.044,8,32,pi),oak,0,0,0);
  for(let i=1;i<=7;i++) {
    const a=pi*i/8,x=.63*Math.cos(a),y=.63*Math.sin(a);
    disc(bow,.025,.18,cream,x,y+.09,0);
    ball(bow,.041,cream,x,y+.22,0).scale.y=1.6;
  }
  for(const x of [-.31,0,.31]) for(let i=0;i<3;i++) {
    mesh(bow,new T.ConeGeometry(.14-i*.025,.2,10),cocoa,x,.14+i*.095-(x ? .07 : 0),0);
  }
  const star=new T.Shape();
  for(let i=0;i<16;i++) {
    const a=i*pi/8,r=i%2 ? .17 : i%4 ? .43 : .57;
    star.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  mesh(g,new T.ExtrudeGeometry(star,{depth:.07,bevelSize:.014,bevelThickness:.018}),light(new T.Color(0xffda54).multiplyScalar(1.7)),0,3.65,2.51);
}


// Haus und Bahnsteig teilen eine Dachfläche. Die Tür sitzt am
// Einstiegspunkt des Warteraums, die Bahnsteigkante bleibt bei z=0.
export function station(g,deck,treads,clock) {
  const stone=paint(0x807d89), paving=paint(0xb2a098);
  const [left,right,back,front]=deck;
  block(g,right-left,1,front-back,stone,(left+right)/2,.47,(back+front)/2,.08);
  block(g,right-left+.06,.16,front-back+.06,paving,(left+right)/2,.92,(back+front)/2,.06);
  for(const [a,b,c,d,h] of treads) block(g,b-a,h,d-c,stone,(a+b)/2,h/2,(c+d)/2);
  for(const [x,s] of [[left,-1],[right,1]]) for(const z of [-2.36,-.34]) {
    for(const i of [0,1]) disc(g,.05,.79,cocoa,x+s*(.09+i*1.22),1.18-i*.6,z);
    block(g,1.56,.105,.105,cocoa,x+s*.7,1.28,z).rotation.z=-s*.456;
  }
  const line=profile([[-5.95,3.54],[-4.36,3.97],[-3.63,4.14],[-2.16,4.95],[-.4,4.22],[1.2,4.18],[4.58,4.15],[5.98,3.81]]);
  const hall=group(g,-2.16,0,-4.6);
  wall(hall,5.84,3.2,x=>line(x-2.16),paint(0xff815b));
  banks(hall,5.84,3.2);
  rear(hall,-1.6,1.44,1.44);
  door(hall,0,1,1.6,1.43,2.52,paint(0x178570),true);
  for(const s of [-1,1]) {
    windowPane(hall,s*1.69,1.53,1.6,1.5,1.81);
    const side=group(hall,s*2.92,0,0);
    side.rotation.y=s*pi/2;
    windowPane(side,0,1.54,0,1.36,1.7);
  }
  roof(group(g,0,0,-3.56),11.75,6.7,line,1.18);
  chimney(g,-4.22,6.57,-3.28);
  for(const [x,s,z] of [[.88,1,-2.36],[5.21,-1,-2.36],[.88,1,-3.15],[5.21,-1,-3.15]]) {
    block(g,.27,3.2,.27,cocoa,x,2.58,z,.07);
    block(g,.45,.48,.45,stone,x,1.24,z,.085);
    tube(g,[[x,3.04,z],[x+s*.12,3.57,z],[x+s*.5,3.93,z],[x+s*.97,4.12,z]],.105,cocoa);
  }
  for(const x of [-21,-12.5,3.03]) {
    const w=x>0?2.45:1.55;
    block(g,w,.125,.51,oak,x,1.43,-2.83);
    for(const s of [-1,1]) {
      block(g,.12,.48,.42,cocoa,x+s*w*.37,1.21,-2.83);
      block(g,.11,.68,.1,cocoa,x+s*w*.37,1.71,-3.03);
    }
    for(const y of [1.71,1.96]) block(g,w,.185,.115,oak,x,y,-3);
  }
  for(const [x,z] of [[-25.35,-.65],[-9.5,-3.05],[-18,-3.05]]) {
    disc(g,.07,2.2,cocoa,x,2.1,z);
    disc(g,.19,.38,glass,x,3.32,z);
    disc(g,.27,.12,cocoa,x,3.55,z);
    ball(g,.27,snow,x,3.6,z).scale.y=.45;
  }
  const sign=group(g,2.51,3.35,-.68);
  for(const x of [-.8,.8]) disc(sign,.04,.57,gold,x,.56,0);
  block(sign,2.33,.68,.15,gold,0,0,0,.07);
  block(sign,2.25,.6,.15,paint(0x10554e),0,0,.031,.07);
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=192;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#ffda78'; ctx.font='bold 114px Georgia, serif';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('PolarXpress',384,97,728);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  mesh(sign,new T.PlaneGeometry(2.19,.55),new T.MeshBasicMaterial({map,transparent:true}),0,0,.112);
  const face=group(g,4.32,3.31,-.68);
  disc(face,.065,.51,gold,0,.64,0);
  disc(face,.499,.13,cream,0,0,0).rotation.x=pi/2;
  ring(face,.493,.058,oak,0,0,.053);
  for(let i=0;i<12;i++){
    const a=pi*i/6;
    block(face,.022,.067,.022,cocoa,.398*Math.sin(a),.398*Math.cos(a),.078).rotation.z=-a;
  }
  for(const [key,h,z] of [['clock_hour',.225,.097],['clock_minute',.343,.12]]) {
    const hand=group(face,0,0,z);
    hand.userData.dyn=true;
    block(hand,.034,h,.024,cocoa,0,h/2,0);
    clock[key]=hand;
  }
  ball(face,.05,cocoa,0,0,.14);
}

