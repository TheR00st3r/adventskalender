// Variante 2, Schritt 1: Bilder -> Profil (reine Messung, keine Gestaltung). Alle Laengen in "Kopf-cm" (Durchschnittsgesicht).
import { ImageSegmenter, FaceLandmarker, FilesetResolver } from '/mp/package/vision_bundle.mjs';
import { konturen, fitProfil } from './k2_profil.js';
export const mix=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export const med=a=>{ const b=a.filter(v=>v!=null&&isFinite(v)).sort((p,q)=>p-q); return b.length? (b.length%2? b[b.length>>1] : (b[b.length/2-1]+b[b.length/2])/2) : null; };
export const loadCanonical=async()=>(await (await fetch('/canonical.obj')).text()).split('\n').filter(l=>l.startsWith('v ')).map(l=>l.trim().split(/\s+/).slice(1,4).map(Number));
const loadUrl=async u=>{const im=new Image(); im.src=u; await im.decode(); return im};
function maxEig(A){ const n=4,a=A.map(r=>r.slice()),V=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
  for(let s=0;s<60;s++){ let off=0; for(let p=0;p<n;p++)for(let q=p+1;q<n;q++) off+=a[p][q]**2; if(off<1e-18) break;
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){ if(Math.abs(a[p][q])<1e-15) continue; const th=(a[q][q]-a[p][p])/(2*a[p][q]), t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)), c=1/Math.sqrt(t*t+1), s_=t*c;
      for(let k=0;k<n;k++){ const x=a[k][p],y=a[k][q]; a[k][p]=c*x-s_*y; a[k][q]=s_*x+c*y; } for(let k=0;k<n;k++){ const x=a[p][k],y=a[q][k]; a[p][k]=c*x-s_*y; a[q][k]=s_*x+c*y; } for(let k=0;k<n;k++){ const x=V[k][p],y=V[k][q]; V[k][p]=c*x-s_*y; V[k][q]=s_*x+c*y; } } }
  let b=0; for(let i=1;i<4;i++) if(a[i][i]>a[b][b]) b=i; return V.map(r=>r[b]); }
function align(P,CAN){ const n=468,ca=[0,0,0],cb=[0,0,0]; for(let i=0;i<n;i++)for(let k=0;k<3;k++){ ca[k]+=P[i][k]/n; cb[k]+=CAN[i][k]/n; }
  const S=[[0,0,0],[0,0,0],[0,0,0]]; let aa=0; for(let i=0;i<n;i++){ const a=P[i].map((v,k)=>v-ca[k]),b=CAN[i].map((v,k)=>v-cb[k]); aa+=a[0]**2+a[1]**2+a[2]**2; for(let r=0;r<3;r++)for(let c=0;c<3;c++) S[r][c]+=a[r]*b[c]; }
  const [[xx,xy,xz],[yx,yy,yz],[zx,zy,zz]]=S; const [w,x,y,z]=maxEig([[xx+yy+zz,yz-zy,zx-xz,xy-yx],[yz-zy,xx-yy-zz,xy+yx,zx+xz],[zx-xz,xy+yx,-xx+yy-zz,yz+zy],[xy-yx,zx+xz,yz+zy,-xx-yy+zz]]);
  const R=[[w*w+x*x-y*y-z*z,2*(x*y-w*z),2*(x*z+w*y)],[2*(x*y+w*z),w*w-x*x+y*y-z*z,2*(y*z-w*x)],[2*(x*z-w*y),2*(y*z+w*x),w*w-x*x-y*y+z*z]];
  const rot=a=>R.map(r=>r[0]*a[0]+r[1]*a[1]+r[2]*a[2]); let rb=0; for(let i=0;i<n;i++){ const ra=rot(P[i].map((v,k)=>v-ca[k])); for(let k=0;k<3;k++) rb+=ra[k]*(CAN[i][k]-cb[k]); } const sc=rb/aa;
  const Q=P.map(p=>rot(p.map((v,k)=>v-ca[k])).map((v,k)=>sc*v+cb[k]));
  const toImg=C=>{ const a=C.map((v,k)=>(v-cb[k])/sc); const p=[0,1,2].map(c=>R[0][c]*a[0]+R[1][c]*a[1]+R[2][c]*a[2]+ca[c]); return [p[0],-p[1]]; };
  return {Q,sc,R,toImg,yaw:Math.atan2(R[2][0],R[2][2])*180/Math.PI,pitch:Math.atan2(R[2][1],R[2][2])*180/Math.PI,roll:Math.atan2(R[0][1],R[0][0])*180/Math.PI}; }
const rgb2hsl=(r,g,b)=>{ r/=255;g/=255;b/=255; const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn; if(d<1e-6) return [0,0,l]; const s=l>0.5?d/(2-mx-mn):d/(mx+mn); let h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?(b-r)/d+2:(r-g)/d+4; return [h/6,s,l]; };
export const hsl2hex=(h,s,l)=>{ const f=n=>{ const k=(n+h*12)%12,a=s*Math.min(l,1-l); return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0'); }; return '#'+f(0)+f(8)+f(4); };
const mrgb=a=>[0,1,2].map(k=>med(a.map(p=>p[k])));

export async function measure(urls,{st=()=>{},dbg=null}={}){
  const CAN=await loadCanonical(); const fs=await FilesetResolver.forVisionTasks('/mp/package/wasm');
  const fl=await FaceLandmarker.createFromOptions(fs,{baseOptions:{modelAssetPath:'/mp/face_landmarker.task'},runningMode:'IMAGE',numFaces:1});
  const seg=await ImageSegmenter.createFromOptions(fs,{baseOptions:{modelAssetPath:'/mp/selfie_multiclass.tflite'},runningMode:'IMAGE',outputCategoryMask:true,outputConfidenceMasks:false});
  const S=[]; for(const u of urls){ st('Gesicht suchen '+u); let im; try{ im=await loadUrl(u); }catch(e){ continue; } const r=fl.detect(im); if(!r.faceLandmarks?.length) continue; const W=im.naturalWidth,H=im.naturalHeight; const L=r.faceLandmarks[0].map(p=>[p.x*W,p.y*H,p.z*W]); S.push({u,L,W,H,...align(L.map(p=>[p[0],-p[1],-p[2]]),CAN)}); }
  if(!S.length) throw new Error('kein Gesicht gefunden');
  const off=s=>Math.abs(s.yaw)+Math.abs(s.pitch); let F=S.filter(s=>Math.abs(s.yaw)<11&&Math.abs(s.pitch)<12); if(!F.length) F=[S.slice().sort((a,b)=>off(a)-off(b))[0]];
  // Medianer Gesichtspunktsatz (nur frontale Bilder, damit Grimassen/Kopfneigen nicht einfliessen)
  const M=S[0].Q.map((_,i)=>[0,1,2].map(k=>med(F.map(s=>s.Q[i][k]))));
  const eyeY=(M[33][1]+M[133][1]+M[362][1]+M[263][1])/4;
  const pickN=(a,n)=>a.length<=n?a:Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/(n-1))]);
  const FR=pickN(F.slice().sort((a,b)=>off(a)-off(b)).slice(0,20),10);
  const BESTI=F.reduce((a,b)=>b.sc<a.sc?b:a); { const k=FR.indexOf(BESTI); if(k>=0) FR.splice(k,1); FR.unshift(BESTI); }
  const byYaw=[...new Map(S.filter(s=>Math.abs(s.pitch)<14&&Math.abs(s.yaw)>=11).map(s=>[Math.round(s.yaw/8),s])).values()];
  let REG=null; const RAW={};
  const PH=[]; for(let a=-30;a<=210;a+=6) PH.push(a);
  const HC=[0,eyeY+2.5,-3];          // Drehpunkt fuer Haar-Umriss
  // ---- Bild + Maske (Kopf-Ausschnitt, dadurch feine Maske)
  const prep=async s=>{ const im=await loadUrl(s.u); const c=document.createElement('canvas'); c.width=s.W; c.height=s.H; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); const D=g.getImageData(0,0,s.W,s.H).data;
    const [cx,cy]=s.toImg([0,eyeY+1,-3]); const hw=17/s.sc; const x0=cx-hw,y0=cy-hw,sz=2*hw; const c2=document.createElement('canvas'); c2.width=c2.height=512; c2.getContext('2d').drawImage(im,x0,y0,sz,sz,0,0,512,512);
    const mk=seg.segment(c2).categoryMask, A=mk.getAsUint8Array().slice(), mw=mk.width; const cls=(x,y)=>{ if(x<0||y<0||x>=s.W||y>=s.H) return 0; const i=((x-x0)/sz*mw)|0,j=((y-y0)/sz*mw)|0; return i<0||j<0||i>=mw||j>=mw?0:A[j*mw+i]; };
    return {...s,D,cls,c,g,px:(x,y)=>{ const o=(clamp(y|0,0,s.H-1)*s.W+clamp(x|0,0,s.W-1))*4; return [D[o],D[o+1],D[o+2]]; }}; };
  // ---- Haar-Umriss (Radius je Winkel) und Haaransatz
  const outline=I=>{ const [cx,cy]=I.toImg(HC); const [ux,uy]=I.toImg([0,HC[1]+5,HC[2]]); const ul=Math.hypot(ux-cx,uy-cy), up=[(ux-cx)/ul,(uy-cy)/ul], rt=[-up[1],up[0]]; const r=[],line=[]; 
    for(const a of PH){ const t=a*Math.PI/180, dx=Math.cos(t)*rt[0]+Math.sin(t)*up[0], dy=Math.cos(t)*rt[1]+Math.sin(t)*up[1]; let last=null,gap=0,first=null,run=0; for(let q=2.5;q<20;q+=0.1){ const k=I.cls(cx+dx*q/I.sc,cy+dy*q/I.sc); if(k===1){ run+=0.1; if(first==null&&run>0.35) first=q-0.35; } else run=0; if(k===1||k===2||k===3||k===5){ last=q; gap=0; } else { gap+=0.1; if(gap>0.6) break; } }
      r.push(last==null?null:+last.toFixed(2)); line.push(first==null?null:+first.toFixed(2)); }
    return {r,line}; };
  // ---- Brillen-Karte im Kopf-Koordinatensystem (cm, gleicht Drehung aus), linke und rechte Seite getrennt gesammelt
  const GS=30,U0=0,U1=9,V0=-4.5,V1=4,NU=Math.round((U1-U0)*GS),NV=Math.round((V1-V0)*GS),ZG=x=>5.3-.035*x*x; const ACC=[new Float32Array(NU*NV),new Float32Array(NU*NV)],COL=new Float32Array(NU*NV*3); let CNT=0;
  const gmap=I=>{ const sm=(x,y,k)=>{ x=clamp(x,0,I.W-2); y=clamp(y,0,I.H-2); const a=x|0,b=y|0,fx=x-a,fy=y-b,o=(b*I.W+a)*4,D=I.D; return (D[o+k]*(1-fx)+D[o+4+k]*fx)*(1-fy)+(D[o+I.W*4+k]*(1-fx)+D[o+I.W*4+4+k]*fx)*fy; };
    for(const si of [0,1]){ const sg=si?1:-1; const lum=new Float32Array(NU*NV); for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){ const u=U0+i/GS,[x,y]=I.toImg([sg*u,eyeY+V1-j/GS,ZG(u)]); const r=sm(x,y,0),g=sm(x,y,1),b=sm(x,y,2),q=j*NU+i; lum[q]=.299*r+.587*g+.114*b; COL[q*3]+=r; COL[q*3+1]+=g; COL[q*3+2]+=b; }
      const Rr=Math.round(.42*GS),t=new Float32Array(NU*NV),bl=new Float32Array(NU*NV); for(let j=0;j<NV;j++){ let a=0,n=0; for(let i=-Rr;i<NU+Rr;i++){ if(i+Rr<NU){a+=lum[j*NU+i+Rr];n++;} if(i-Rr-1>=0){a-=lum[j*NU+i-Rr-1];n--;} if(i>=0&&i<NU) t[j*NU+i]=a/n; } } for(let i=0;i<NU;i++){ let a=0,n=0; for(let j=-Rr;j<NV+Rr;j++){ if(j+Rr<NV){a+=t[(j+Rr)*NU+i];n++;} if(j-Rr-1>=0){a-=t[(j-Rr-1)*NU+i];n--;} if(j>=0&&j<NV) bl[j*NU+i]=a/n; } }
      for(let k=0;k<NU*NV;k++) ACC[si][k]+=Math.min(45,Math.max(0,bl[k]-lum[k])/Math.max(40,bl[k])*100); } CNT++; };
  // ---- Bart-Karte in Kopf-cm (gespiegelt gemittelt)
  const BX=21,BY=33,bStep=0.4; const bAcc=Array.from({length:BX*BY},()=>[]);
  const sil=[],lines=[],ear=[],skin=[],hair=[],lip=[],brow=[],below=[],neck=[],coh=[],refC=[],refB=[]; let shown=0;
  for(const s of FR){ st('Messung '+s.u); const I=await prep(s); const o=outline(I); sil.push({yaw:0,r:o.r}); lines.push(o.line); gmap(I);
    const [e0,e1]=I.toImg([-5,eyeY,3]),[f0,f1]=I.toImg([5,eyeY,3]),el=Math.hypot(f0-e0,f1-e1),I_e=[(f0-e0)/el,(f1-e1)/el],ex=(e0+f0)/2,ey=(e1+f1)/2; const at=(x,y)=>[ex+(x*I_e[0]+(y-eyeY)*I_e[1])/I.sc, ey+(x*I_e[1]-(y-eyeY)*I_e[0])/I.sc];
    // Ohren: wie weit ragt Haut/Ohr neben dem Gesicht heraus (cm), je Seite
    { const OV=[152,377,400,378,379,365,397,288,361,323,454,356,389,251,284].map(i=>M[i]).sort((a,b)=>a[1]-b[1]); const ow=y=>{ let k=0; while(k<OV.length-2&&OV[k+1][1]<y) k++; const t=clamp((y-OV[k][1])/(OV[k+1][1]-OV[k][1]||1),0,1); return mix(OV[k][0],OV[k+1][0],t); };
      ear.push([-1,1].map(sg=>{ const q=[]; for(let y=eyeY+1.5;y>M[13][1]-1;y-=.1){ const o=ow(y); let last=o-1; for(let x=o-1;x<13;x+=.05){ const k=I.cls(...at(sg*x,y)); if(k===0||k===4||k===1) break; last=x; } q.push([y,last-o,last]); } const pk=q.reduce((a,b)=>b[1]>a[1]?b:a), th=Math.max(.3,pk[1]*.35); let a=q.indexOf(pk),b=a; while(a>0&&q[a-1][1]>th) a--; while(b<q.length-1&&q[b+1][1]>th) b++; const un=y=>eyeY+((y-eyeY)-I.R[2][1]*(-4-3))/I.R[1][1]; return {x:pk[2],top:un(q[a][0]),bot:un(q[b][0])}; }));
      const nk=[]; for(let y=M[152][1]-1;y>M[152][1]-2.6;y-=.2){ const e=[-1,1].map(sg=>{ let x=0; while(x<12&&[2,3].includes(I.cls(...at(sg*x,y)))) x+=.1; return x; }); if(e[0]>2&&e[1]>2) nk.push((e[0]+e[1])/2); } if(nk.length) neck.push(Math.min(...nk)); }
    for(let x=-2.4;x<=2.4;x+=0.3)for(let y=M[9][1]+0.4;y<M[10][1]-0.6;y+=0.3){ const p=at(x,y); if(I.cls(...p)===3) skin.push(I.px(...p)); }
    for(let y=eyeY+6;y<eyeY+15;y+=0.25)for(let x=-8;x<8;x+=0.25){ const p=at(x,y); if(I.cls(...p)===1) hair.push(I.px(...p)); }
    for(const [a,b] of [[0,13],[14,17]]) for(const t of [0.4,0.6]) for(const dx of [-0.5,0,0.5]) lip.push(I.px(...at(dx,mix(M[a][1],M[b][1],t))));
    if(s===BESTI){ const reg=(pts,cl)=>mrgb(pts.map(p=>at(...p)).filter(p=>cl.includes(I.cls(...p))).map(p=>I.px(...p))); const grid=(x0,x1,y0,y1,n=9,both=1)=>{ const o=[]; for(let i=0;i<n;i++)for(let j=0;j<n;j++){ const x=mix(x0,x1,i/(n-1)),y=mix(y0,y1,j/(n-1)); o.push([x,y]); if(both) o.push([-x,y]); } return o; };
      REG={stirn:grid(0,3,M[9][1]+1,M[10][1]-1.2),wange:grid(3.2,4.7,M[2][1]+.6,eyeY-3),lippe:[...grid(0,1.4,mix(M[14][1],M[17][1],.25),mix(M[14][1],M[17][1],.75),7)],haar:grid(0,4.5,M[10][1]+1.6,M[10][1]+3.2),kinn:grid(0,1.8,mix(M[17][1],M[152][1],.5),mix(M[17][1],M[152][1],.8)),nase:grid(0,.5,M[4][1]-.3,M[4][1]+.6,5)};
      for(const [k,cl] of Object.entries({stirn:[3],wange:[3],lippe:[3],haar:[1],kinn:[3],nase:[3]})) RAW[k]=reg(REG[k],cl).map(v=>v==null?null:Math.round(v));
      if(dbg) for(const [fn,TOP,HG] of [['foto.png',14.5,30],['foto_voll.png',19.5,35]]){ const c=document.createElement('canvas'),PC=28; c.width=26*PC;c.height=HG*PC; const g=c.getContext('2d'); const o=at(0,0),ex_=at(1,0),ey_=at(0,1); const a=[ex_[0]-o[0],ex_[1]-o[1]],b=[ey_[0]-o[0],ey_[1]-o[1]]; const D=a[0]*b[1]-a[1]*b[0]; /* Bild->cm */ const m=[b[1]/D,-a[1]/D,-b[0]/D,a[0]/D]; const X=13*PC,Y=TOP*PC; g.setTransform(m[0]*PC,-m[1]*PC,m[2]*PC,-m[3]*PC,X-(m[0]*o[0]+m[2]*o[1])*PC,Y+(m[1]*o[0]+m[3]*o[1])*PC); g.drawImage(await loadUrl(s.u),0,0); await dbg(fn,await new Promise(r=>c.toBlob(r))); } }
    // Haare unter Ohrhoehe
    { let n=0,t=0; for(const sg of [-1,1])for(let y=M[13][1];y>M[152][1]-3;y-=0.3)for(let x=5;x<11;x+=0.3){ t++; if(I.cls(...at(sg*x,y))===1) n++; } below.push(n/t); }
    // Haar-Struktur: Richtungs-Einheitlichkeit (glatt=hoch, Locken=niedrig)
    { const st_=0.12; const lum=(x,y)=>{ const p=I.px(...at(x,y)); return .299*p[0]+.587*p[1]+.114*p[2]; }; const c=[]; for(let y=eyeY+6;y<eyeY+13;y+=1.2)for(let x=-7;x<7;x+=1.2){ if(I.cls(...at(x,y))!==1||I.cls(...at(x+1.2,y+1.2))!==1) continue; let xx=0,yy=0,xy=0; for(let j=0;j<10;j++)for(let i=0;i<10;i++){ const X=x+i*st_,Y=y+j*st_,gx=lum(X+st_,Y)-lum(X-st_,Y),gy=lum(X,Y+st_)-lum(X,Y-st_); xx+=gx*gx;yy+=gy*gy;xy+=gx*gy; } c.push(Math.sqrt((xx-yy)**2+4*xy*xy)/(xx+yy+1e-6)); } if(c.length) coh.push(med(c)); }
    // Bart: Helligkeit und Farbigkeit relativ zur Wange
    const f=(x,y)=>{ const p=at(x,y); if(I.cls(...p)!==3) return null; let a=[0,0,0]; for(const ox of [-.08,0,.08])for(const oy of [-.08,0,.08]){ const q=I.px(...at(x+ox,y+oy)); a=a.map((v,k)=>v+q[k]/9); } const l=.299*a[0]+.587*a[1]+.114*a[2]; return [l,(a[0]-a[2])/(a[0]+a[1]+a[2]+1)]; };
    const cheek=[]; for(const sg of [-1,1])for(let x=3;x<5;x+=0.4)for(let y=M[2][1]+0.4;y<eyeY-3;y+=0.3){ const q=f(sg*x,y); if(q) cheek.push(q); } const cl=med(cheek.map(q=>q[0])); refC.push(med(cheek.map(q=>q[1])));
    for(let j=0;j<BY;j++)for(let i=0;i<BX;i++)for(const sg of [-1,1]){ const x=i*bStep,y=eyeY-j*bStep; const q=f(sg*x,y); if(q) bAcc[j*BX+i].push([1-q[0]/cl, q[1]]); }
    // Brauen: Dunkelheit entlang der Braue gegen Stirn
    for(const sg of [[70,63,105,66,107],[300,293,334,296,336]]) for(const i of sg){ const p=I.px(I.L[i][0],I.L[i][1]+0.35/I.sc); brow.push(p); }
    if(shown<3&&dbg){ I.at=at; const g=I.g; const [cx,cy]=I.toImg(HC),[ux,uy]=I.toImg([0,HC[1]+5,HC[2]]),ul=Math.hypot(ux-cx,uy-cy),up=[(ux-cx)/ul,(uy-cy)/ul],rt=[-up[1],up[0]]; g.lineWidth=s.W/400; for(const [arr,col] of [[o.r,'#00e0ff'],[o.line,'#ffe000']]){ g.fillStyle=col; PH.forEach((a,i)=>{ if(arr[i]==null) return; const t=a*Math.PI/180; g.beginPath(); g.arc(cx+(Math.cos(t)*rt[0]+Math.sin(t)*up[0])*arr[i]/I.sc,cy+(Math.cos(t)*rt[1]+Math.sin(t)*up[1])*arr[i]/I.sc,s.W/220,0,7); g.fill(); }); }
      sil[sil.length-1].I=I; shown++; } }
  for(const s of byYaw){ st('Umriss '+s.u); const I=await prep(s); sil.push({yaw:+s.yaw.toFixed(1),r:outline(I).r}); }
  // ---- Iris: Bilder mit der geringsten violetten Spiegelung
  const iris=[]; for(const s of pickN(S,24)){ const im=await loadUrl(s.u); const c=document.createElement('canvas'); c.width=s.W;c.height=s.H; const g=c.getContext('2d'); g.drawImage(im,0,0); for(const ii of [468,473]){ const l=s.L[ii]; if(!l) continue; const op=ii===468?[159,145]:[386,374]; if(Math.hypot(s.L[op[0]][0]-s.L[op[1]][0],s.L[op[0]][1]-s.L[op[1]][1])*s.sc<0.7) continue; const rr=Math.max(3,0.42/s.sc|0); const d=g.getImageData(l[0]-rr,l[1]-rr,2*rr,2*rr).data; const p=[]; for(let y=0;y<2*rr;y++)for(let x=0;x<2*rr;x++){ const q=Math.hypot(x-rr,y-rr)/rr; if(q>0.45&&q<0.85&&y>rr*0.7){ const o=(y*2*rr+x)*4; p.push([d[o],d[o+1],d[o+2]]); } } p.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]); const m=mrgb(p.slice(p.length*.15|0,p.length*.7|0)); const sum=m[0]+m[1]+m[2]; iris.push({m,v:((m[0]+m[2])/2-m[1])/sum}); } }
  iris.sort((a,b)=>a.v-b.v); const irisBest=iris.slice(0,Math.max(1,iris.length/4|0)); const irisRGB=irisBest.length?mrgb(irisBest.map(q=>q.m)):[90,70,50];
  // ---- Bart auswerten
  const bL=bAcc.map(a=>a.length>=FR.length*0.6?med(a.map(q=>q[0])):null), bC=bAcc.map(a=>a.length>=FR.length*0.6?med(a.map(q=>q[1])):null);
  const cell=(m,x,y)=>m[clamp(Math.round((eyeY-y)/bStep),0,BY-1)*BX+clamp(Math.round(Math.abs(x)/bStep),0,BX-1)];
  const chin=[],chinC=[]; for(let x=0;x<=2;x+=.4)for(const y of [mix(M[17][1],M[152][1],.45),mix(M[17][1],M[152][1],.6)]){ chin.push(cell(bL,x,y)); chinC.push(cell(bC,x,y)); }
  const beardDark=med(chin)||0, chromaDrop=(med(refC)-(med(chinC)||med(refC)))/Math.max(.02,med(refC));
  const bScore=bL.map((v,k)=>v==null?null:clamp(v/Math.max(.12,beardDark),0,1.3)*.6+clamp((med(refC)-bC[k])/Math.max(.03,med(refC)-(med(chinC)||0)),0,1.3)*.4);
  // ---- Brille: abgerundetes Viereck mit freien Kanten, Schraegen und Eckradien; danach feine Kontur
  const G=new Float32Array(NU*NV); for(let k=0;k<G.length;k++) G[k]=Math.sqrt(ACC[0][k]*ACC[1][k])/CNT; const gat=(u,v)=>{ const i=(u-U0)*GS,j=(V1-v)*GS; const a=i|0,b=j|0; if(a<0||b<0||a>=NU-1||b>=NV-1) return 0; const fx=i-a,fy=j-b,o=b*NU+a; return (G[o]*(1-fx)+G[o+1]*fx)*(1-fy)+(G[o+NU]*(1-fx)+G[o+NU+1]*fx)*fy; };
  let nsg=1; let bg=0; for(const v of G) bg+=v/G.length;
  // q: xi,xo,yt,yb, Schraege innen/aussen, Neigung oben/unten, Radius oben/unten
  const contour=(q,N=96)=>{ const [xi,xo,yt,yb,si,so,kt,kb,rt,rb,at=0,ab=0]=q; const xm=(xi+xo)/2,hw=(xo-xi)/2; const arch=(x,y)=>{ const t=clamp((y-yb)/(yt-yb),0,1),c=Math.max(0,1-((x-xm)/hw)**2); return y+(at*t-ab*(1-t))*c; }; const c=[[xo+so,yt+kt],[xi-si,yt-kt],[xi+si,yb-kb],[xo-so,yb+kb]], R=[rt,rt,rb,rb], out=[]; const seg=[]; for(let i=0;i<4;i++){ const p=c[i],a=c[(i+3)%4],b=c[(i+1)%4]; const la=Math.hypot(a[0]-p[0],a[1]-p[1]),lb=Math.hypot(b[0]-p[0],b[1]-p[1]),r=Math.min(R[i],la*.48,lb*.48); const A=[p[0]+(a[0]-p[0])/la*r,p[1]+(a[1]-p[1])/la*r],B=[p[0]+(b[0]-p[0])/lb*r,p[1]+(b[1]-p[1])/lb*r]; for(let k=0;k<=8;k++){ const t=k/8; seg.push([(1-t)**2*A[0]+2*t*(1-t)*p[0]+t*t*B[0],(1-t)**2*A[1]+2*t*(1-t)*p[1]+t*t*B[1]]); } }
    const L=[0]; for(let i=0;i<seg.length;i++){ const a=seg[i],b=seg[(i+1)%seg.length]; L.push(L[i]+Math.hypot(b[0]-a[0],b[1]-a[1])); } const T=L[seg.length]; let j=0; for(let k=0;k<N;k++){ const s=k/N*T; while(L[j+1]<s) j++; const f=(s-L[j])/Math.max(1e-6,L[j+1]-L[j]),a=seg[j],b=seg[(j+1)%seg.length]; const X=mix(a[0],b[0],f),Y=mix(a[1],b[1],f); out.push([X,arch(X,Y)]); } return out; };
  const exO=Math.abs(M[263][0]),exI=Math.abs(M[362][0]), dy0=0;
  const lo=[.55,exO+.35,.9,-3.6,-.5,-.7,-.3,-.5,.15,.3], hi=[exI+.1,exO+2.9,2.6,-1.0,.9,.8,.5,.5,1.3,2.6];
  const score=q=>{ for(let i=0;i<10;i++) if(q[i]<lo[i]-1e-9||q[i]>hi[i]+1e-9) return -1; const p=contour(q,72); const b=new Float32Array(12); p.forEach(([x,y],k)=>b[k/6|0]+=gat(x,y)/6); let m=0,l=0; const srt=[...b].sort((a,c)=>a-c); for(const v of b) m+=v/12; l=(srt[0]+srt[1]+srt[2])/3; return .55*m+.45*l - .25*(Math.abs(q[4])+Math.abs(q[5])+Math.abs(q[6])+Math.abs(q[7])); };
  let best={sc:-1}; const starts=[]; for(let xi=.7;xi<=hi[0];xi+=.25)for(let xo=lo[1];xo<=hi[1];xo+=.25)for(let yt=.9;yt<=2.5;yt+=.2)for(let yb=-3.4;yb<=-1;yb+=.25)for(const r of [.7,1.9]){ const q=[xi,xo,yt,yb,.1,0,0,0,r,r]; starts.push([score(q),q]); } starts.sort((a,b)=>b[0]-a[0]);
  for(const [s0,q0] of starts.slice(0,24)){ let q=q0.slice(),s=s0,step=[.2,.2,.15,.15,.2,.2,.12,.12,.4,.4]; for(let it=0;it<40;it++){ let ch=false; for(let i=0;i<10;i++)for(const d of [-1,1]){ const r=q.slice(); r[i]=clamp(r[i]+d*step[i],lo[i],hi[i]); const t=score(r); if(t>s){ s=t;q=r;ch=true; } } if(!ch){ step=step.map(v=>v*.5); if(step[0]<.01) break; } } if(s>best.sc) best={sc:s,q}; }
  const NA=120, base=contour(best.q,NA), nor=base.map((_,i)=>{ const a=base[(i+NA-1)%NA],b=base[(i+1)%NA],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1; return [(b[1]-a[1])/l,-(b[0]-a[0])/l]; });
  let of=base.map((p,i)=>{ let m=-1,o=0; for(let d=-.3;d<=.3001;d+=.03){ const v=gat(p[0]+nor[i][0]*d,p[1]+nor[i][1]*d)-Math.abs(d)*8; if(v>m){m=v;o=d;} } return o; }); of=of.map((_,i)=>med(Array.from({length:9},(_,k)=>of[(i+k-4+NA)%NA]))); for(let it=0;it<4;it++) of=of.map((v,i)=>.25*of[(i+NA-1)%NA]+.5*v+.25*of[(i+1)%NA]);
  const pts=base.map((p,i)=>[p[0]+nor[i][0]*of[i],p[1]+nor[i][1]*of[i]]);
  const thick0=pts.map((p,a)=>{ const pr=[]; for(let q=-24;q<=24;q++) pr.push(gat(p[0]+nor[a][0]*q*.033,p[1]+nor[a][1]*q*.033)); const pk=Math.max(...pr.slice(18,31)),h=pk*.5; if(pk<bg*1.3) return null; let i=pr.indexOf(pk),b=i; while(i>0&&pr[i-1]>h) i--; while(b<48&&pr[b+1]>h) b++; return (b-i+1)*.033; });
  const strength=pts.map(p=>gat(...p)), contrast=med(strength)/bg, cover=strength.filter(v=>v>bg*1.6).length/NA;
  const LG=new Float32Array(NU*NV); { let q=[0,1,2]; for(let k=0;k<NU*NV;k++) LG[k]=Math.log(12+(.299*COL[k*3]+.587*COL[k*3+1]+.114*COL[k*3+2])/CNT/2); }
  const lat=(u,v)=>{ const i=clamp((u-U0)*GS,0,NU-1.01),j=clamp((V1-v)*GS,0,NV-1.01),a=i|0,b=j|0,fx=i-a,fy=j-b,o=b*NU+a; return (LG[o]*(1-fx)+LG[o+1]*fx)*(1-fy)+(LG[o+NU]*(1-fx)+LG[o+NU+1]*fx)*fy; };
  const nrm=c=>{ const n=c.length; return c.map((_,i)=>{ const a=c[(i+n-1)%n],b=c[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1; return [(b[1]-a[1])/l,-(b[0]-a[0])/l]; }); };
  { const c=nrm(base),m=base.reduce((s,p,i)=>s+(p[0]-(best.q[0]+best.q[1])/2)*c[i][0]+(p[1]-(best.q[2]+best.q[3])/2)*c[i][1],0); if(m<0) nsg=-1; }
  // Rahmen-Karte: Fassungen sind fast immer entweder farblos (Metall, Schwarz) oder deutlich dunkler als Haut
  const px3=(u,v)=>{ const o=(clamp(Math.round((V1-v)*GS),0,NV-1)*NU+clamp(Math.round((u-U0)*GS),0,NU-1))*3; return [COL[o]/CNT/2,COL[o+1]/CNT/2,COL[o+2]/CNT/2]; }; const satv=p=>(Math.max(...p)-Math.min(...p))/Math.max(20,...p), lumv=p=>.299*p[0]+.587*p[1]+.114*p[2]; const smo=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
  const ref=[]; for(let v=-3.3;v<-2.2;v+=.1)for(let u=2;u<4.8;u+=.1) ref.push(px3(u,v)); const satH=med(ref.map(satv)),lumH=med(ref.map(lumv));
  const FM=new Float32Array(NU*NV); for(let k=0;k<NU*NV;k++){ const p=[COL[k*3]/CNT/2,COL[k*3+1]/CNT/2,COL[k*3+2]/CNT/2],S_=satv(p),L_=lumv(p)/lumH; FM[k]=Math.max(smo(.68*satH,.4*satH,S_)*smo(1.12,.98,L_), smo(.58,.36,L_), .9*smo(7,18,G[k])); }
  const fat=(u,v)=>{ const i=clamp((u-U0)*GS,0,NU-1.01),j=clamp((V1-v)*GS,0,NV-1.01),a=i|0,b=j|0,fx=i-a,fy=j-b,o=b*NU+a; return (FM[o]*(1-fx)+FM[o+1]*fx)*(1-fy)+(FM[o+NU]*(1-fx)+FM[o+NU+1]*fx)*fy; };
  const edge=(P,n,d=0)=>{ const t=w=>fat(P[0]+n[0]*(w+d),P[1]+n[1]*(w+d)); return .5*(t(.04)+t(.09))-.5*(t(-.07)+t(-.15)); };
  // Eine Fassung ist ein geschlossener Ring: die schwaechsten Stuecke zaehlen am meisten; Kante nach innen kommt dazu
  const LO=[...lo,-.1,-.1],HI=[...hi,.7,.7]; LO[2]=.6; HI[4]=1.2;
  const sIn=q=>{ for(let i=0;i<12;i++) if(q[i]<LO[i]-1e-9||q[i]>HI[i]+1e-9) return -9; const p=contour(q,72),n=nrm(p),b=new Float32Array(18),e=new Float32Array(18); p.forEach((P,k)=>{ const nn=[n[k][0]*nsg,n[k][1]*nsg]; b[k>>2]+=(fat(P[0]+nn[0]*.03,P[1]+nn[1]*.03)+fat(P[0]+nn[0]*.08,P[1]+nn[1]*.08))/8; e[k>>2]+=clamp(edge(P,nn),-.3,1)/4; }); const srt=[...b].sort((a,c)=>a-c); let m=0,me=0; for(const v of b) m+=v/18; for(const v of e) me+=v/18; return .35*m+.35*(srt[0]+srt[1]+srt[2]+srt[3])/4+.45*me-.01*(Math.abs(q[4])+Math.abs(q[5])+Math.abs(q[6])+Math.abs(q[7])+Math.abs(q[10])+Math.abs(q[11])); };
  let bi={sc:-9}; lo[2]=.6; { const sts=[]; for(let xi=.7;xi<=hi[0]+.3;xi+=.2)for(let xo=lo[1];xo<=hi[1];xo+=.2)for(let yt=.7;yt<=2.3;yt+=.15)for(let yb=-3.2;yb<=-1;yb+=.2)for(const r of [.4,1.4]) for(const si of [0,.4]){ const q=[Math.min(xi,hi[0]),xo,yt,yb,si,0,0,0,r,r,.15,.1]; sts.push([sIn(q),q]); } sts.sort((a,b)=>b[0]-a[0]);
    for(const [s0,q0] of sts.slice(0,40)){ let q=q0.slice(),s=s0,step=[.2,.2,.12,.12,.2,.2,.1,.1,.3,.3,.12,.12]; for(let it=0;it<60;it++){ let ch=false; for(let i=0;i<12;i++)for(const d of [-1,1]){ const r=q.slice(); r[i]=clamp(r[i]+d*step[i],LO[i],HI[i]); const t=sIn(r); if(t>s){ s=t;q=r;ch=true; } } if(!ch){ step=step.map(v=>v*.5); if(step[0]<.01) break; } } if(s>bi.sc) bi={sc:s,q}; } }
  const ring=(a,w)=>a.map((_,i)=>med(Array.from({length:2*w+1},(_,k)=>a[(i+k-w+NA)%NA]))), soft=(a,n)=>{ for(let it=0;it<n;it++) a=a.map((v,i)=>.25*a[(i+NA-1)%NA]+.5*v+.25*a[(i+1)%NA]); return a; };
  const in0=contour(bi.q,NA),n0=nrm(in0).map(v=>v.map(w=>w*nsg)); const offI=soft(ring(in0.map((P,i)=>{ let b=-9,o=0; for(let d=-.28;d<=.281;d+=.02){ const v=edge(P,n0[i],d)-Math.abs(d)*.6; if(v>b){ b=v;o=d; } } return b>.45?o:0; }),6),8);
  const inn=in0.map((P,i)=>[P[0]+n0[i][0]*offI[i],P[1]+n0[i][1]*offI[i]]), nI=nrm(inn).map(v=>v.map(w=>w*nsg));
  // Rahmenbreite: von der Innenkante nach aussen, bis die Rahmen-Karte abfaellt
  const w1=inn.map((P,i)=>{ const F=d=>fat(P[0]+nI[i][0]*d,P[1]+nI[i][1]*d); let w=.05; while(w<.8&&(F(w+.02)>.5||F(w+.05)>.5||F(w+.08)>.5)) w+=.02; return w; }); const pct=(a,q)=>{ const b=[...a].sort((x,y)=>x-y); return b[Math.min(b.length-1,b.length*q|0)]??.2; }; const side=(sel,q)=>pct(w1.filter((_,i)=>sel(nI[i])),q);
  const wd={oben:side(n=>n[1]>.8,.4),unten:side(n=>n[1]<-.8,.5),innen:side(n=>n[0]<-.7,.5),aussen:side(n=>n[0]>.7,.35)};
  const thR=soft(ring(w1.map((w,i)=>{ const n=nI[i],a=Math.max(0,n[1])**2,b=Math.max(0,-n[1])**2,c=Math.max(0,-n[0])**2,d=Math.max(0,n[0])**2; const m=(a*wd.oben+b*wd.unten+c*wd.innen+d*wd.aussen)/(a+b+c+d); return n[0]<-.55?clamp(w,.12,.5):Math.max(.12,clamp(w,m*.75,m*1.25)); }),6),8);
  const w2=inn.map((P,i)=>{ const F=d=>fat(P[0]-nI[i][0]*d,P[1]-nI[i][1]*d); let w=0; while(w<.16&&F(w+.02)>.4) w+=.02; return w; }); const ein=(sel)=>pct(w2.filter((_,i)=>sel(nI[i])),.5); wd.einOben=ein(n=>n[1]>.8); wd.einUnten=ein(n=>n[1]<-.8); const shI=soft(nI.map(n=>Math.max(0,n[1])**2*wd.einOben+Math.max(0,-n[1])**2*wd.einUnten),4); for(let i=0;i<NA;i++) thR[i]+=shI[i];
  const fpts=inn.map((p,i)=>[p[0]+nI[i][0]*(thR[i]/2-shI[i]),p[1]+nI[i][1]*(thR[i]/2-shI[i])]);
  const topI=Math.max(...inn.map(p=>p[1])); const br=[]; for(let v=topI+.6;v>bi.q[3];v-=.02){ const a=[]; for(let u=.15;u<=.75;u+=.05) a.push(fat(u,v)); br.push([v,med(a)]); } let i0=0,i1=0,bst=0; for(let a=0;a<br.length;a++) if(br[a][1]>.5){ let b=a; while(b+1<br.length&&br[b+1][1]>.5) b++; if(b-a+1>bst){ bst=b-a+1;i0=a;i1=b; } a=b; }
  const hautF=[0,1,2].map(k=>med(ref.map(r=>r[k]))); const fern=p=>Math.hypot(p[0]-hautF[0],p[1]-hautF[1],p[2]-hautF[2])*(1-.5*Math.min(1,satv(p)/Math.max(.05,satH))*(satv(p)<satH*1.3?1:0)); let fcol=fpts.map(p=>{ const i=Math.round(p[0]*GS),j=Math.round((V1-p[1])*GS); return [0,1,2].map(k=>COL[(clamp(j,0,NV-1)*NU+clamp(i,0,NU-1))*3+k]/CNT/2); }); fcol.sort((a,b)=>fern(b)-fern(a)); fcol=fcol.slice(0,Math.max(4,fcol.length*.4|0)); fcol.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]); const fc=mrgb(fcol.slice(fcol.length*.25|0,fcol.length*.7|0)); const fh=rgb2hsl(...fc);
  const glasses={ yes: contrast>2.6&&cover>.72&&best.sc>bg*2, contrast:+contrast.toFixed(2), cover:+cover.toFixed(2), score:+(best.sc/bg).toFixed(2), q:best.q.map(v=>+v.toFixed(2)), qi:bi.q.map(v=>+v.toFixed(2)), scI:+bi.sc.toFixed(3), wd, pts:fpts.map(p=>p.map(v=>+v.toFixed(3))), th:thR.map(v=>+v.toFixed(3)), bridgeY:+((br[i0][0]+br[i1][0])/2).toFixed(3), bridgeT:+((i1-i0+1)*.02).toFixed(3), col:hsl2hex(fh[0],fh[1]<.22?fh[1]*.3:fh[1]*.8,clamp(fh[2],.05,.9)) };
  if(dbg){ const c=document.createElement('canvas'); c.width=NU;c.height=NV; const g=c.getContext('2d'),im=g.createImageData(NU,NV); G.forEach((v,k)=>{ im.data[k*4]=im.data[k*4+1]=im.data[k*4+2]=FM[k]*255; im.data[k*4+3]=255; }); g.putImageData(im,0,0); g.fillStyle='#f0f'; fpts.forEach((p,i)=>{ for(const d of [-.5,.5]) g.fillRect((p[0]+nI[i][0]*thR[i]*d)*GS,(V1-p[1]-nI[i][1]*thR[i]*d)*GS,1,1); }); await dbg('brillenkarte.png',await new Promise(r=>c.toBlob(r))); }
  // ---- Farben
  hair.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]); const hr=mrgb(hair.length?hair.slice(hair.length*.1|0,hair.length*.85|0):[[60,45,35]]); const sk=mrgb(skin.length?skin:[[200,160,130]]); const hs=rgb2hsl(...sk), ih=rgb2hsl(...irisRGB);
  const lum=p=>.299*p[0]+.587*p[1]+.114*p[2];
  const eyeName= ih[2]>.36&&ih[1]<.13? 'grau' : ih[0]>.17&&ih[0]<.44&&ih[1]>.1? 'gruen' : ih[0]>=.44&&ih[0]<.7&&ih[1]>.14? 'blau' : 'braun';
  const medArr=a=>a[0].map((_,i)=>{ const v=a.map(q=>q[i]).filter(x=>x!=null); return v.length>=a.length/2? +med(v).toFixed(2):null; });
  const frontSil=medArr(sil.filter(s=>s.yaw===0).map(s=>s.r));
  // Zielfarben: Helligkeit einheitlich angehoben (Foto ist dunkel), Farbton bleibt wie gemessen
  const lin=v=>Math.pow(v/255,2.2), unl=v=>Math.round(255*Math.pow(clamp(v,0,1),1/2.2)); const sr=[0,1,2].map(k=>(lin(RAW.stirn[k]??200)+lin(RAW.wange[k]??RAW.stirn[k]??200))/2); const gain=clamp(.50/(.21*sr[0]+.72*sr[1]+.07*sr[2]),1,1.7); const up=(a,g=gain)=>a.map(v=>unl(lin(v)*g)); const sk0=sr.map(v=>unl(v*gain)), lu=a=>.3*a[0]+.59*a[1]+.11*a[2]; const REIHE=[[58,38,29],[98,63,45],[140,93,66],[184,132,100],[214,166,134],[233,190,161],[244,212,190]]; const sL=lu(sk0); let ri=0; while(ri<REIHE.length-2&&lu(REIHE[ri+1])<sL) ri++; const rt=clamp((sL-lu(REIHE[ri]))/(lu(REIHE[ri+1])-lu(REIHE[ri])),0,1), nat=REIHE[ri].map((v,k)=>mix(v,REIHE[ri+1][k],rt)); const skM=sk0.map((v,k)=>mix(v,nat[k],.38)), skL=lu(sk0.map((v,k)=>mix(v,nat[k],.68)))/lu(skM), skinT=skM.map(v=>Math.round(Math.min(250,v*skL))); const refS=[0,1,2].map(k=>unl(sr[k])), rel=(a,g=1)=>a.map((v,k)=>unl(clamp(lin(skinT[k])*lin(v)/lin(refS[k])*g,0,1))); const lipT=rel(RAW.lippe), hairR=RAW.haar[0]!=null?RAW.haar:hr, hairT=rel(hairR,1.7).map((v,k)=>Math.round(mix(v,unl(lin(hairR[k])*1.9),.6))), beardT=rel(RAW.kinn[0]!=null?RAW.kinn:RAW.wange), browT=rel(mrgb(brow));
  const prof={ version:3, M:M.map(p=>p.map(v=>+v.toFixed(3))), eyeY:+eyeY.toFixed(3), HC, PH, sil:[{yaw:0,r:frontSil},...sil.filter(s=>s.yaw!==0).map(({yaw,r})=>({yaw,r}))], line:medArr(lines),
    ear:[0,1].map(k=>({x:+med(ear.map(e=>e[k].x)).toFixed(2),top:+med(ear.map(e=>e[k].top)).toFixed(2),bot:+med(ear.map(e=>e[k].bot)).toFixed(2)})),
    beard:{ dark:+beardDark.toFixed(3), chroma:+chromaDrop.toFixed(3), step:bStep, nx:BX, ny:BY, map:bScore.map(v=>v==null?null:+v.toFixed(2)) },
    hair:{ below:+(med(below)||0).toFixed(3), coherence:coh.length?+med(coh).toFixed(3):null, px:hair.length/FR.length|0 },
    browDark:+(1-lum(mrgb(brow))/lum(sk)).toFixed(3), glasses,
    col:{ skinT, lipT, hairT, beardT, browT, gain:+gain.toFixed(2), skinRaw:sk.map(Math.round), skin:hsl2hex(clamp(hs[0],.055,.08),clamp(hs[1]*.95,.34,.55),clamp(hs[2]*1.15,.26,.8)), hair:hsl2hex(...(h=>[h[0],h[1],h[2]])(rgb2hsl(...hr))), eyeRaw:irisRGB.map(Math.round), eyeName, eye:{grau:'#7b868c',gruen:'#5f8050',blau:'#4a7ba6',braun:'#5d3f28'}[eyeName], lip:mrgb(lip).map(Math.round), frame:glasses.col },
    pose:BESTI.R, neckW:neck.length?+med(neck).toFixed(2):null, raw:RAW, reg:REG,
    input:{ images:S.length, frontal:F.length, used:FR.length, yaws:byYaw.map(s=>+s.yaw.toFixed(0)) } };
  st('Seitenprofil'); prof.kontur=await konturen({S,F,M:prof.M,prep,brille:glasses.yes?[Math.min(...glasses.pts.map(p=>p[1]))+eyeY,Math.max(...glasses.pts.map(p=>p[1]))+eyeY]:null}); fitProfil(prof,CAN,{st});
  if(dbg&&glasses.yes){ const Z=4,c=document.createElement('canvas'); c.width=NU;c.height=NV; const g=c.getContext('2d'),d=g.createImageData(NU,NV); for(let k=0;k<NU*NV;k++){ for(let q=0;q<3;q++) d.data[k*4+q]=COL[k*3+q]/CNT/2; d.data[k*4+3]=255; } g.putImageData(d,0,0); const e=document.createElement('canvas'); e.width=NU*Z*2;e.height=NV*Z; const h=e.getContext('2d'); h.drawImage(c,0,0,NU*Z,NV*Z); h.drawImage(c,NU*Z,0,NU*Z,NV*Z); for(const [w,co] of [[-.5,'#0f0'],[.5,'#f0f']]){ h.strokeStyle=co; h.lineWidth=1.5; h.beginPath(); fpts.forEach((p,i)=>{ const X=NU*Z+(p[0]+nI[i][0]*thR[i]*w)*GS*Z,Y=(V1-p[1]-nI[i][1]*thR[i]*w)*GS*Z; i?h.lineTo(X,Y):h.moveTo(X,Y); }); h.closePath(); h.stroke(); } await dbg('brillenbild.png',await new Promise(r=>e.toBlob(r))); }
  if(dbg){ let k=0; for(const s of sil) if(s.I){ const I=s.I,g=I.g; if(glasses.yes) for(const sg of [-1,1]) for(const [d,col] of [[-.5,'#00ff66'],[.5,'#ff30c0']]){ g.strokeStyle=col; g.lineWidth=I.W/600; g.beginPath(); fpts.forEach((p,a)=>{ const X=p[0]+nI[a][0]*d*thR[a],[x,y]=I.toImg([sg*X,eyeY+p[1]+nI[a][1]*d*thR[a],ZG(X)]); a?g.lineTo(x,y):g.moveTo(x,y); }); g.closePath(); g.stroke(); }
      g.fillStyle='#ff8800'; for(let j=0;j<BY;j++)for(let i=0;i<BX;i++){ const v=bScore[j*BX+i]; if(v==null) continue; for(const sg of [-1,1]){ const p=I.at(sg*i*bStep,eyeY-j*bStep); g.globalAlpha=.8; g.beginPath(); g.arc(p[0],p[1],Math.max(.3,v*I.W/260),0,7); g.fill(); } } g.globalAlpha=1; await dbg('mess_'+(k++)+'.jpg',await new Promise(r=>I.c.toBlob(r,'image/jpeg',.85))); } }
  return prof; }
