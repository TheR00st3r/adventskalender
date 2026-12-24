import fs from 'fs'; const E=JSON.parse(fs.readFileSync('video/ich_regler'+process.argv[2]+'.json')); const src=fs.readFileSync('lab/st_person.js','utf8'), kern=fs.readFileSync('lab/st_kern.js','utf8');
const g=n=>{ const m=kern.match(new RegExp('(?:export )?const [^;\\n]*?\\b'+n+'=')); return !!m; };
const a=src.indexOf('  const KO=E.kopf'), b=src.indexOf(' const front=(x,y,f=base)'); 
const smin=(a,b,k)=>{ const h=Math.max(k-Math.abs(a-b),0)/k; return Math.min(a,b)-h*h*k*.25; };
const ell=(c,r)=>(x,y,z)=>{ const X=(x-c[0]),Y=(y-c[1]),Z=(z-c[2]), k0=Math.hypot(X/r[0],Y/r[1],Z/r[2]), k1=Math.hypot(X/r[0]**2,Y/r[1]**2,Z/r[2]**2); return k1<1e-9?-Math.min(...r):k0*(k0-1)/k1; };
const base=new Function('E','ell','smin','Math',src.slice(a,b)+'; return base;')(E,ell,smin,Math);
const half=y=>{ let m=0; for(let z=-1;z<=1.05;z+=.05){ let lo=0,hi=1.6; if(base(0,y,z)>0) continue; for(let i=0;i<30;i++){ const c=(lo+hi)/2; base(c,y,z)<0?lo=c:hi=c; } m=Math.max(m,lo); } return m; };
const vorn=y=>{ let lo=0,hi=2; for(let i=0;i<40;i++){ const c=(lo+hi)/2; base(0,y,c)<0?lo=c:hi=c; } return lo; };
for(const [n,f] of [['Breite',half],['Tiefe vorn',vorn]]){ const h=.05, L=[]; let worst=-9,wy; for(let y=E.chin+.08;y<.9;y+=h){ const v=f(y); L.push(v.toFixed(2)); const k=f(y+h)+f(y-h)-2*v; if(k>worst){ worst=k; wy=y; } } console.log(n,L.join(' '),'| groesste Einbuchtung',worst.toFixed(4),'bei y',wy.toFixed(2)); }
