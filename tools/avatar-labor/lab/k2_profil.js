// Seitenprofil: Der Gesichtsrand gegen den Hintergrund in gedrehten Bildern ist die einzige echte Tiefenmessung.
// 1) konturen(): Randlinie + Kameralage je gedrehtem Bild.  2) fitProfil(): der gebaute Kopf wird in derselben Lage betrachtet
// und die Mittellinie so lange vor/zurueck geschoben, bis sein Rand auf dem gemessenen Rand liegt.
import { buildHead } from './k2_head.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, med=a=>{ const b=a.filter(v=>v!=null&&isFinite(v)).sort((p,q)=>p-q); return b.length?(b.length%2?b[b.length>>1]:(b[b.length/2-1]+b[b.length/2])/2):null; };
const mul=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j])), mv=(A,v)=>A.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]), tr=A=>[0,1,2].map(i=>A.map(r=>r[i]));
const Rx=a=>[[1,0,0],[0,Math.cos(a),-Math.sin(a)],[0,Math.sin(a),Math.cos(a)]], Ry=a=>[[Math.cos(a),0,Math.sin(a)],[0,1,0],[-Math.sin(a),0,Math.cos(a)]], Rz=a=>[[Math.cos(a),-Math.sin(a),0],[Math.sin(a),Math.cos(a),0],[0,0,1]];
const D2=Math.PI/180;
// Drehung aus der Verkuerzung symmetrischer Punktpaare (unabhaengig von der Tiefe), Hoehenmass Auge-Mund als Massstab
const PAIR=[[61,291],[48,278]]; const emid=L=>{ const e=[33,133,362,263],m=[61,291]; const a=[0,1].map(k=>e.reduce((s,i)=>s+L[i][k],0)/4),b=[0,1].map(k=>m.reduce((s,i)=>s+L[i][k],0)/2); return Math.abs(a[1]-b[1]); };
export function drehung(s,F){ const q=PAIR.map(([a,b])=>{ const f=x=>Math.hypot(x.L[a][0]-x.L[b][0],x.L[a][1]-x.L[b][1])/emid(x.L); return Math.acos(clamp(f(s)/med(F.map(f)),0,1))/D2; }); return Math.sign(s.yaw)*clamp(med([Math.abs(s.yaw),...q]),Math.abs(s.yaw)-3,Math.abs(s.yaw)+8); }
// Lage mit fester Drehung: Neigung, Rollen, Verschiebung, Abstand an starren Punkten der zugewandten Seite
const RIG=[33,133,159,145,70,105,107,55,46,9,8,168,6,151,127,162,21,54,234,93,50,205], MIRR={33:263,133:362,159:386,145:374,70:300,105:334,107:336,55:285,46:276,127:356,162:389,21:251,54:284,234:454,93:323,50:280,205:425};
export function lage(s,M,yaw){ const f=.85*Math.max(s.W,s.H), ids=RIG.map(i=>s.yaw>0?i:(MIRR[i]??i)); const R0=mul(tr(s.R),Ry((yaw-s.yaw)*D2)); const pose=p=>({R:mul(Rz(p[1]),mul(R0,Rx(p[0]))),t:[p[2],p[3],p[4]],f,W:s.W,H:s.H}); const d0=f*s.sc; const c=s.toImg([0,0,0]);
  let p=[0,0,(c[0]-s.W/2)/f*d0,-(c[1]-s.H/2)/f*d0,-d0]; const res=p=>{ const q=pose(p),r=[]; for(const i of ids){ const a=proj(q,M[i]); r.push((a[0]-s.L[i][0])*s.sc,(a[1]-s.L[i][1])*s.sc); } r.push(p[0]*2,p[1]*2); return r; };
  for(let it=0;it<12;it++){ const r=res(p), J=p.map((_,k)=>{ const q=p.slice(),h=k<2?1e-4:1e-3; q[k]+=h; return res(q).map((v,i)=>(v-r[i])/h); }); const A=J.map((a,i)=>[...J.map(b=>a.reduce((s,v,k)=>s+v*b[k],0)),-a.reduce((s,v,k)=>s+v*r[k],0)]); for(let i=0;i<5;i++){ A[i][i]+=1e-9; for(let j=0;j<5;j++) if(j!==i){ const m=A[j][i]/A[i][i]; for(let k=i;k<6;k++) A[j][k]-=m*A[i][k]; } } p=p.map((v,i)=>v+A[i][5]/A[i][i]); }
  const r=res(p); return {...pose(p),yaw,rms:Math.sqrt(r.reduce((a,b)=>a+b*b,0)/r.length)}; }
export const proj=(q,P)=>{ const c=mv(q.R,P).map((v,k)=>v+q.t[k]); return [q.W/2+q.f*c[0]/-c[2],q.H/2-q.f*c[1]/-c[2],-c[2]]; };
// Randlinie von aussen nach innen: erst Maske, dann staerkste Farbkante in der Naehe
export function rand(I,q,M,brille){ const sg=q.yaw>0?1:-1, px=q.f/-q.t[2], out=[]; const top=proj(q,M[10])[1], bot=proj(q,M[152])[1]+.2*px, far=proj(q,M[1])[0]+sg*3.2*px; const lin=(x,y)=>{ const s=[0,0,0]; for(let d=-1;d<=1;d++){ const c=I.px(x,y+d); s[0]+=c[0]/3; s[1]+=c[1]/3; s[2]+=c[2]/3; } return s; };
  for(let y=Math.ceil(top);y<bot;y+=Math.max(1,Math.round(px*.06))){ let x=far,run=0; for(let k=0;k<px*9;k++,x-=sg){ const c=I.cls(x,y); run=c===0||c===4?0:run+1; if(run>.18*px) break; } if(run<=.18*px) continue; x+=sg*run; const w=Math.max(2,px*.05); let b=-1,bx=x; for(let d=-.3*px;d<=.3*px;d+=1){ const a=lin(x+d-w,y),e=lin(x+d+w,y); const v=(Math.abs(a[0]-e[0])+Math.abs(a[1]-e[1])+Math.abs(a[2]-e[2]))*Math.exp(-((d/(.22*px))**2)); if(v>b){ b=v; bx=x+d; } }
    let sk=0; for(let k=1;k<=6;k++) if(I.cls(bx-sg*k*.1*px,y)===3) sk++; out.push({y,x:bx,ok:sk>=4}); }
  const n=out.map((o,i)=>({...o,x:med(out.slice(Math.max(0,i-2),i+3).map(v=>v.x))})); for(let i=1;i<n.length;i++) if(Math.abs(n[i].x-n[i-1].x)>.45*px) for(let k=Math.max(0,i-2);k<Math.min(n.length,i+2);k++) n[k].ok=false;
  if(brille){ const a=proj(q,[0,brille[1]+.35,4.5])[1], b=proj(q,[0,brille[0]-.35,4.5])[1]; for(const o of n) if(o.y>a&&o.y<b) o.ok=false; }
  return n; }
export async function konturen({S,F,M,prep,brille,dbg}){ const K=S.filter(s=>Math.abs(s.pitch)<14&&Math.abs(s.yaw)>=24); const use=[]; for(const sg of [1,-1]) use.push(...K.filter(s=>s.yaw*sg>0).sort((a,b)=>Math.abs(b.yaw)-Math.abs(a.yaw)).slice(0,4)); const out=[];
  for(const s of use){ const I=await prep(s), q=lage(s,M,drehung(s,F)), r=rand(I,q,M,brille); out.push({u:s.u,yawMP:+s.yaw.toFixed(1),...q,pts:r.filter(o=>o.ok).map(o=>[+o.x.toFixed(1),o.y])}); }
  return out; }
// Rand des gebauten Kopfes in derselben Lage: pro Zeile der aeusserste Sehstrahl, der noch trifft
export function kopfrand(h,q,rows){ const RT=tr(q.R), o=mv(RT,q.t.map(v=>-v)), sg=q.yaw>0?1:-1, px=q.f/-q.t[2]; const ray=(x,y)=>{ const d=mv(RT,[(x-q.W/2)/q.f,-(y-q.H/2)/q.f,-1]), l=Math.hypot(...d); const e=d.map(v=>v/l), a=-(o[0]*e[0]+o[1]*e[1]+o[2]*e[2]); let t=a-13; for(let k=0;k<70;k++){ const P=[0,1,2].map(i=>o[i]+e[i]*t), v=h.sdf(P[0],P[1],P[2]); if(v<.012) return P; t+=Math.max(.03,v*.8); if(t>a+9) return null; } return null; };
  return rows.map(([x0,y])=>{ let lo=x0-sg*2.6*px,hi=x0+sg*2.6*px,P=ray(lo,y); if(!P) return null; if(ray(hi,y)) return null; for(let k=0;k<9;k++){ const m=(lo+hi)/2,r=ray(m,y); if(r){ lo=m; P=r; } else hi=m; } return {x:lo,y,P}; }); }
const ST=.4;
export function fitProfil(prof,CAN,{n=6,st=()=>{}}={}){ const K=prof.kontur||[]; if(!K.length) return null; const y0=prof.M[152][1]-.4, N=Math.ceil((prof.M[10][1]-y0)/ST)+1; let dz=Array(N).fill(0); prof.dz={y0,st:ST,v:dz}; const log=[];
  for(let it=0;it<n;it++){ st('Profil '+(it+1)); const h=buildHead(prof,CAN,{sdfOnly:true}); const bin=[[],[]].map(()=>Array.from({length:N},()=>[])); let e=[]; for(const q of K){ const px=q.f/-q.t[2], sg=q.yaw>0?1:-1, k=Math.max(1,Math.floor(q.pts.length/70)); const rows=q.pts.filter((_,i)=>i%k===0); const KR=kopfrand(h,q,rows); if(it===0) q.mod0=KR.map(r=>r&&[+r.x.toFixed(1),r.y]); q.mod=KR.map(r=>r&&[+r.x.toFixed(1),r.y]); if(it<2){ const o=med(KR.map((r,i)=>r&&r.P[1]>prof.M[9][1]+.6&&r.P[1]<prof.M[151][1]+.4?(rows[i][0]-r.x)/px:null)); if(o!=null){ const c=Math.cos(0); q.t[0]+=o*c; KR.forEach(r=>{ if(r) r.x+=o*px; }); } }
    KR.forEach((r,i)=>{ if(!r) return; if(r.P[1]<prof.M[152][1]+.45||r.P[1]>prof.M[151][1]+.8||Math.abs(r.P[1]-prof.M[2][1])<.75) return; const d=sg*(rows[i][0]-r.x)/px; e.push(d); const b=Math.round((r.P[1]-y0)/ST); if(b>=0&&b<N) bin[sg>0?0:1][b].push(d/Math.abs(Math.sin(q.yaw*D2))); }); }
    log.push(+Math.sqrt(e.reduce((a,b)=>a+b*b,0)/e.length).toFixed(3)); if(it===n-1) { prof.dzSeiten=bin.map(b=>b.map(v=>v.length?+med(v).toFixed(2):null)); break; }
    let u=dz.map((_,i)=>{ const a=bin.map(b=>med(b[i])).filter(v=>v!=null); return a.length?a.reduce((p,c)=>p+c,0)/a.length:null; }); const kn=u.map((v,i)=>v==null?-1:i).filter(i=>i>=0); if(!kn.length) break;
    u=u.map((v,i)=>{ if(v!=null) return v; const a=kn.filter(k=>k<i).pop(), b=kn.find(k=>k>i); if(a==null) return u[b]; if(b==null) return u[a]; return u[a]+(u[b]-u[a])*(i-a)/(b-a); });
    dz=dz.map((v,i)=>clamp(v+.85*u[i],-1.6,1.9)); for(let k=0;k<3;k++){ const o=dz; dz=o.map((v,i)=>.5*v+.25*o[Math.max(0,i-1)]+.25*o[Math.min(N-1,i+1)]); } prof.dz={y0,st:ST,v:dz.map(v=>+v.toFixed(3))}; }
  prof.profilFehler=log; return log; }
