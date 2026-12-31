// Modellteile mit eigenen Farben und weichen Kanten, je Gelenk als ein Netz gezeichnet.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
function sculpt() {
  const parts = [];
  function put(g,c,x,y,z,rz=0,ry=0,rx=0) {
    if (g.index) g = g.toNonIndexed();
    const p = g.attributes.position, rgb = new Float32Array(p.count*3), tint = typeof c==='function'?null:new T.Color(c);
    g.deleteAttribute('uv');
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    for(let i=0;i<p.count;i++) (tint || c(p.getX(i),p.getY(i),p.getZ(i))).toArray(rgb,3*i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  }
  const oval = (c,x,y,z,w,h,d,...rot)=>{
    const n = Math.max(w,h,d) < .12 ? 10 : 16;
    put(new T.SphereGeometry(1,n,n-4).scale(w,h,d),c,x,y,z,...rot);
  };
  const box = (c,x,y,z,w,h,d,r,...rot)=>put(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z,...rot);
  const turn = (c,rows,depth=1,y=0,z=0)=>put(new T.LatheGeometry(rows.map(p=>new T.Vector2(...p)),32).scale(1,1,depth),c,0,y,z);
  const cord = (c,r,pts)=>put(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),12,r,7),c,0,0,0);
  function finish(parent,material) {
    const mesh = new T.Mesh(mergeGeometries(parts),material);
    parent.add(mesh);
    return mesh;
  }
  return {put,oval,box,turn,cord,finish};
}

// Aus dem Frontscan werden nur die für das Modell nötigen Merkmale übernommen.
let profile = {}, version = 0;
const clamp = (v,lo,hi)=>Math.max(lo,Math.min(v,hi));
export function setProfile(data) {
  if(!data) profile={};
  else {
    const {G,F}=data;
    if(!G || !F || ![G.w0,G.skull,G.chin,G.eye?.x,G.nose?.w].every(Number.isFinite) || G.w0<=0) throw Error();
    const rgb = a=>{
      if(!Array.isArray(a)||a.length!==3||!a.every(Number.isFinite)) throw Error();
      return new T.Color().setRGB(...a.map(v=>clamp(v,0,255)/255),T.SRGBColorSpace);
    };
    const rim=G.gl?.pts;
    const frame=Array.isArray(rim) && rim.length>=12 && rim.length<=512 &&
      rim.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)) &&
      [G.gl.cx,G.gl.cy].every(Number.isFinite)
      ? rim.map(([x,y])=>[clamp((x-G.gl.cx)/G.w0*.222,-.095,.095),clamp((G.gl.cy-y)/G.w0*.222,-.075,.075)]) : null;
    profile={frame,rimColor:G.gl?.col?rgb(G.gl.col):0x382831,skin:rgb(F.skin),hair:rgb(F.hair),iris:rgb(F.iris),brow:rgb(F.browC),
      height:clamp((G.chin-G.skull)/G.w0*.32,.88,1.15),eyes:clamp(.213*G.eye.x/G.w0,.083,.125),
      nose:clamp(.067*G.nose.w/G.w0,.027,.059),glasses:!!G.gl?.pts?.length,beard:!!F.hasBeard};
  }
  version++;
}

function portrait({oval,cord,put}) {
  const {hair=0x75391e,skin=0xffbf90,iris=0x583524,brow=hair,eyes=.10,nose=.036,glasses,beard,height=1}=profile;
  const {frame,rimColor}=profile;
  if (!beard) oval(skin,0,.005,.012,.27,.25*height,.261);
  else {
    // Bartschatten direkt auf der Haut, von den Koteletten zur Kinnlinie.
    const base=new T.Color(skin), tone=new T.Color(hair).lerp(new T.Color(0x503932),.46);
    const smooth=T.MathUtils.smoothstep;
    const shade=(x,y,z)=>{
      const u=Math.abs(x), v=-y/height;
      const jaw=smooth(v+.101*smooth(u,.085,.24),.081,.128);
      const lip=(1-smooth(u,.064,.115))*(1-smooth(Math.abs(v-.073-.014*smooth(u,.018,.091)),.008,.026));
      return base.clone().lerp(tone,Math.max(jaw*.79,lip*.58)*smooth(z,-.02,.08));
    };
    put(new T.SphereGeometry(1,64,64).scale(.27,.25*height,.261),shade,0,.005,.012);
    for(let i=0;i<105;i++){
      const x=.432*((i*.618034)%1-.5), y=-.082-.126*((i*.39174)%1);
      const z=.012+.261*Math.sqrt(1-(x/.27)**2-((y-.005)/(.25*height))**2);
      if(!Number.isFinite(z)||y>-.128+.078*smooth(Math.abs(x),.086,.225)) continue;
      oval(shade(x,y,z).lerp(tone,.66),x,y,z,.0026,.0046,.0023,-x*2);
    }
  }
  const brown=new T.Color(hair);
  oval(brown.clone().multiplyScalar(.57),0,.02,-.067,.274,.244,.234);
  for(let i=0;i<11;i++){
    const a=i*.34-.13;
    oval(brown.clone().multiplyScalar(.87+.22*Math.cos(i*4)),.233*Math.cos(a),-.063+.022*Math.sin(i*2),-.216*Math.sin(a)-.024,.083,.106,.086,.36*Math.sin(i));
  }
  for(const s of [-1,1]){
    oval(skin,s*.266,-.027,.007,.052,.076,.046,-s*.2);
    const x=eyes*s, z=.012+.261*Math.sqrt(1-(eyes/.27)**2);
    oval(0xfff5df,x,.003,z,.042,.046,.017,0,s*.38);
    oval(iris,x,.003,z+.013,.03,.039,.014,0,s*.38);
    oval(0x26171c,x,.004,z+.023,.019,.027,.009);
    oval(0xfffaf1,x-.008,.018,z+.032,.008,.01,.004);
    oval(new T.Color(skin).lerp(new T.Color(0xe0584d),.47),s*.148,-.059,.222,.038,.019,.009,0,s*.67);
    oval(brow,x,.063,z-.004,.041,.009,.014,-.13*s,s*.35);
    if(glasses){
      if(frame) {
        const points=frame.map(([u,v])=>new T.Vector3(s*(.107+u),v+.001,.293-u*.19));
        put(new T.TubeGeometry(new T.CatmullRomCurve3(points,true),48,.0075,7,true),rimColor,0,0,0);
      } else put(new T.TorusGeometry(.079,.008,8,32),rimColor,s*.105,.003,.285,0,.18*s);
      cord(rimColor,.007,[[s*.184,.01,.276],[s*.251,.015,.17],[s*.27,.001,.02]]);
    }
  }
  if(glasses) cord(rimColor,.007,[[-.03,.01,.308],[0,.016,.312],[.03,.01,.308]]);
  oval(new T.Color(skin).lerp(new T.Color(0xf48855),.45),0,-.045,.272,nose,.029,.035);
  cord(0x762e24,.006,[[-.052,-.09,.247],[0,-.107,.249],[.052,-.09,.247]]);
}

// Gebogene Zipfelmütze. Jeder Stoffring steht quer zur Kurve des Zipfels.
function cap() {
  const pts = [[0,.09,0],[.008,.24,0],[.068,.399,-.016],[.19,.47,-.047],[.315,.438,-.085],[.386,.35,-.118]];
  const path = new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  const geo = new T.TubeGeometry(path,34,1,36,false), p = geo.attributes.position;
  for(let i=0;i<=34;i++){
    const t=i/34, center=path.getPointAt(t), r=.302*Math.pow(1-t,.93)+.012;
    for(let j=0;j<=36;j++){
      const k=i*37+j, a=j*PI/18;
      const v=new T.Vector3().fromBufferAttribute(p,k).sub(center);
      v.multiplyScalar(r*(1+.012*Math.sin(7*a+t*8)+.035*Math.sin(t*23+Math.cos(a)*2)*(1-t)));
      v.z*=.94; v.add(center);
      // Mehr Platz über dem Hinterkopf, glatt in den gebogenen Zipfel übergehen.
      const rear=T.MathUtils.smoothstep(-v.z,.01,.23);
      v.z-=rear*(.049+.062*T.MathUtils.smoothstep(t,0,.19))*(1-T.MathUtils.smoothstep(t,.22,.52));
      p.setXYZ(k,v.x,v.y,v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Ein weicher, leicht gewölbter Querschnitt. Die Bogenlänge bleibt auch beim Anheben erhalten.
function scarfTail(parent,material,i) {
  const geo=new T.BufferGeometry(), colors=[], indices=[], rings=[];
  const yarn=new T.Color(i?0xe18a18:0xffae26);
  function ring(count,shade,join) {
    const start=colors.length/3;
    rings.push({start,count});
    for(let k=0;k<count;k++){
      const a=start+k,b=start+(k+1)%count;
      const tint=yarn.clone().multiplyScalar(shade*(.91+.09*Math.sin(k*PI*2/count)));
      colors.push(tint.r,tint.g,tint.b);
      if(join) indices.push(a-count,b-count,a,b-count,b,a);
    }
  }
  const steps=24;
  for(let n=0;n<=steps;n++)ring(16,n===21?.63:n===22?1.32:1,n>0);
  for(let f=0;f<5;f++)for(let n=0;n<=4;n++)ring(6,.94+.06*(f%2),n>0);
  const pos=new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  const mesh=new T.Mesh(geo,material);
  mesh.userData.tpFigure=true;mesh.castShadow=true;mesh.frustumCulled=false;parent.add(mesh);
  const center=new T.Vector3(),along=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3();
  const length=i?.53:.44, width=i?.046:.055;
  let previous=-1,rest=false;
  const lift=new Float32Array(steps+1);
  function draw(row,u,v,w,d) {
    const {start,count}=rings[row];
    for(let k=0;k<count;k++){
      const a=k*2*PI/count,x=Math.cos(a),y=Math.sin(a);
      const across=u+w*x,thick=d*y+(row<=steps?.006*x*x:0);
      pos.setXYZ(start+k,
        center.x+along.x*v+side.x*across+normal.x*thick,
        center.y+along.y*v+side.y*across+normal.y*thick,
        center.z+along.z*v+side.z*across+normal.z*thick);
    }
  }
  function update(time,wind){
    const target=T.MathUtils.smoothstep(wind,.024,.62);
    if(rest && !target)return;
    const dt=previous<0?.1:clamp(time-previous,0,.12);previous=time;
    center.set(.162,.455-i*.021,-.153-i*.023);
    for(let n=0;n<=steps;n++){
      const t=n/steps;
      // Am Knoten folgt der Schal schneller, die Spitzen ziehen verzögert nach.
      lift[n]+=(target-lift[n])*(1-Math.exp(-dt/(.034+t*.115)));
      const flow=lift[n], root=Math.exp(-6*t);
      const wave=flow*Math.sin(time*6.2-5.8*t-.62*i);
      const drape=(1-flow)*(1-i)*(.54*Math.exp(-3*t)+.07);
      const angle=.76*root+.035-i*.072+drape+flow*(1.46-.31*i-.35*root)+.32*wave*t;
      along.set(Math.sin(angle),-Math.cos(angle),-1.08*root-.24*flow-.10*i-.1*wave).normalize();
      if(n)center.addScaledVector(along,length/steps);
      side.set(-along.y,along.x,0).normalize().applyAxisAngle(along,.26*Math.sin(t*5+i)+.22*wave);
      normal.crossVectors(along,side);
      draw(n,0,0,width*(.76+.24*(1-root))*(n===steps?.94:1),n===steps?.009:.015);
    }
    for(let f=0;f<5;f++)for(let n=0;n<=4;n++){
      const t=n/4;
      const radius=n===4?.002:.0078;
      draw(steps+1+5*f+n,(f-2)*width*(.374+.049*t),-.005+Math.min(t*1.21,1)*(.066+.006*Math.cos(f*3+i)),radius,radius);
    }
    pos.needsUpdate=true;geo.computeVertexNormals();
    rest=!target && lift[steps]<.001;
  }
  update(0,0);
  return {mesh,update};
}

export function outfit(w) {
  const original=[], pieces=[];
  w.root.traverse(o=>{if(o.isMesh) original.push(o);});
  const cloth = new T.MeshLambertMaterial({vertexColors:true});
  // Breites, warmes Führungslicht und kühles Streiflicht. Keine zusätzlichen Schattenkarten.
  cloth.onBeforeCompile = sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      float sideLight = max(0.,dot(normal,normalize(vec3(-.72,.75,.45))));
      float rim = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      vec3 cloth = diffuseColor.rgb * (vec3(.37,.32,.38) + vec3(.79,.62,.40)*sideLight);
      outgoingLight = .39*outgoingLight + cloth + rim*vec3(.105,.142,.19);
      #include <opaque_fragment>`);
  };
  function piece(parent,draw) {
    const s=sculpt(); draw(s);
    const m=s.finish(parent,cloth);
    m.userData.tpFigure=true; m.castShadow=true; m.frustumCulled=false;
    pieces.push(m); return m;
  }
  const red=0xce2835, deep=0x8c1d29, cream=0xffefcf, gold=0xf7a52a, honey=0xc56815;
  const leather=0x904820, edge=0x4c261c, brass=0xffbb4a;
  let face=piece(w.head,portrait), applied=version;
  const hat=piece(w.head,({put,oval,turn})=>{
    put(cap(),red,0,0,0);
    turn(cream,[[.237,.06],[.294,.043],[.323,.055],[.342,.089],[.343,.138],[.328,.172],[.297,.19],[.25,.17]],1.062,0,-.027);
    oval(cream,.388,.312,-.119,.107,.107,.107);
  });
  // Schräg aufgesetzt. Vorne bleibt die Stirn frei, hinten liegt die Krempe im Haar.
  hat.rotation.set(-.255,0,-.106);
  hat.position.set(0,-.053,.019);
  piece(w.chest,({turn,box,oval,cord})=>{
    turn(red,[[0,-.072],[.258,-.072],[.27,-.036],[.246,.065],[.217,.18],[.225,.32],[.219,.383],[.179,.431],[.109,.468],[0,.47]],.86);
    turn(cream,[[.24,-.092],[.27,-.088],[.281,-.07],[.28,-.026],[.267,-.013],[.245,-.02]],.87);
    turn(edge,[[.237,.053],[.256,.055],[.245,.114],[.218,.111]],.875);
    box(brass,0,.084,.219,.097,.071,.02,.009);
    for(const y of [.18,.28,.37]) oval(brass,0,y,.19,.018,.018,.012);
    for(const s of [-1,1]) cord(leather,.024,[[s*.122,.19,-.17],[s*.153,.36,-.128],[s*.143,.447,0],[s*.147,.365,.142],[s*.16,.10,.118]]);
    turn(honey,[[.128,.391],[.188,.387],[.208,.416],[.209,.48],[.181,.505],[0,.512]],.97);
    oval(gold,0,.47,0,.225,.067,.222,.12);
    oval(gold,.167,.449,-.131,.079,.062,.078);
  });
  const ends = [0,1].map(i=>scarfTail(w.chest,cloth,i));
  for(const end of ends)pieces.push(end.mesh);
  piece(w.pack,({box,oval,put,cord})=>{
    box(edge,0,-.008,-.015,.347,.299,.156,.054);
    box(leather,0,-.01,-.026,.336,.282,.159,.05);
    box(0xb86731,0,.04,-.083,.326,.153,.083,.039);
    cord(0x6a301a,.009,[[-.144,.012,-.122],[-.086,-.019,-.129],[0,-.032,-.129],[.086,-.019,-.129],[.144,.012,-.122]]);
    box(edge,0,-.026,-.132,.049,.141,.02,.009);
    box(brass,0,-.026,-.147,.064,.053,.013,.008);
    box(leather,0,-.026,-.155,.036,.025,.008,.003);
    oval(brass,0,-.068,-.146,.008,.008,.006);
    put(new T.CapsuleGeometry(.048,.281,5,20),0xe3973e,0,.139,-.04,PI/2);
    for(const s of [-1,1]){
      put(new T.CylinderGeometry(.053,.053,.035,16),edge,.101*s,.139,-.04,PI/2);
      box(0x713619,.105*s,-.104,-.101,.032,.069,.021,.009);
      oval(brass,.105*s,-.097,-.114,.008,.008,.005);
    }
  });
  for (const l of [w.L,w.R]) {
    piece(l.sh,({turn})=>turn(red,[[0,-.249],[.068,-.232],[.079,-.182],[.086,-.056],[.08,.005],[.051,.045],[0,.06]]));
    piece(l.el,({turn})=>{
      turn(deep,[[0,-.192],[.08,-.185],[.074,-.028],[.056,.038],[0,.061]]);
      turn(red,[[.067,-.152],[.086,-.131],[.075,-.028],[.066,.022],[0,.042]]);
      turn(cream,[[.061,-.203],[.091,-.19],[.094,-.141],[.081,-.126],[.061,-.136]]);
    });
    piece(l.hand,({oval})=>{
      oval(0x21493c,0,-.031,0,.075,.096,.082);
      oval(0x2d5947,-l.s*.052,-.019,.051,.041,.061,.04);
    });
    piece(l.hip,({oval})=>oval(0x294337,0,-.104,0,.10,.197,.104));
    piece(l.kn,({turn})=>{
      turn(0x264031,[[0,-.167],[.083,-.146],[.093,-.035],[.089,.03],[0,.08]]);
      turn(0x663219,[[.066,-.244],[.087,-.22],[.095,-.107],[.073,-.079]]);
      turn(0x994d25,[[.094,-.141],[.108,-.137],[.112,-.084],[.084,-.077]]);
      turn(cream,[[.091,-.084],[.104,-.073],[.094,-.048],[.069,-.051]]);
    });
    piece(l.ft,({turn})=>{
      // Abgerollte Spitze und runde Ferse mit einer schmalen Ledersohle.
      turn(0x74391c,[[0,-.052],[.091,-.047],[.103,-.026],[.105,.003],[.096,.036],[.072,.061],[0,.077]],1.46,0,.042);
      turn(edge,[[0,-.065],[.081,-.065],[.097,-.059],[.104,-.046],[.102,-.036],[.094,-.032],[0,-.033]],1.49,0,.042);
    });
  }
  let was;
  return (on,time,wind)=>{
    if(applied!==version){
      pieces.splice(pieces.indexOf(face),1); face.removeFromParent(); face.geometry.dispose();
      face=piece(w.head,portrait); applied=version; was=null;
    }
    if (on!==was) {
      for(const o of original) o.visible=!on;
      for(const o of pieces) o.visible=on;
      was=on;
    }
    if(on)for(const end of ends)end.update(time,wind);
  };
}

// Kleine lokale Anprobe. Kein Upload und kein Speichern der Messdaten.
export function fitting(world) {
  const panel=document.createElement('div');
  panel.id='anprobe';
  panel.innerHTML='<button type="button">Wichtel</button><div hidden><button>Vorne</button><button>Seite</button><button>Hinten</button><button>Profil laden</button><button>Standard</button><input type="file" accept=".json" hidden><span role="status"></span></div>';
  document.body.append(panel);
  const [toggle,front,side,back,load,reset]=panel.querySelectorAll('button');
  const menu=panel.querySelector('div'), file=panel.querySelector('input'), status=panel.querySelector('span');
  const show=yaw=>world.tpDebug({d:2.55,y:1.28,ty:.94,yaw});
  let behind;
  toggle.onclick=()=>{
    menu.hidden=!menu.hidden;
    toggle.textContent=menu.hidden?'Wichtel':'Fertig';
    if(menu.hidden){world.tpDebug(null);world.toggleView(behind);}
    else {
      behind=world.viewBehind;
      document.exitPointerLock?.();
      document.querySelector('#winter-preview button:nth-child(2)').click();
      world.toggleView(true);show(0);
    }
    toggle.blur();
  };
  front.onclick=()=>show(0);side.onclick=()=>show(Math.PI/2);back.onclick=()=>show(Math.PI);
  const closeup=document.createElement('button');
  closeup.textContent='Porträt';
  menu.prepend(closeup);
  closeup.onclick=()=>world.tpDebug({d:1.15,y:1.26,ty:1.34,yaw:.16});
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('anprobe')) {
    fetch('/local-fitting',{cache:'no-store'}).then(r=>r.json()).then(data=>{
      setProfile(data);toggle.click();closeup.click();status.textContent='Profil aktiv';
    }).catch(()=>{toggle.click();status.textContent='Bitte Profil laden';});
  }
  load.onclick=()=>file.click();
  reset.onclick=()=>{setProfile(null);status.textContent='';};
  file.onchange=async()=>{
    try {
      if(!file.files[0])return;
      setProfile(JSON.parse(await file.files[0].text()));show(0);
      status.textContent='Profil aktiv';
    } catch { status.textContent='Bitte eine *_g.json aus dem Frontscan wählen.'; }
    file.value='';
  };
  addEventListener('keydown',e=>{if(!menu.hidden && ['Escape','KeyW','KeyS','KeyA','KeyD','KeyV'].includes(e.code))toggle.click();});
}

// Laterne vom Schanzenweg. Der Lichtverlauf wird einmal in die Scheiben gemalt.
let lantern;
export function lamp(parent,x,y,z,glow) {
  if (!lantern) {
    const s=sculpt(), g=new T.Group();
    const timber=new T.Color(0x35222a), lit=new T.Color(0x6b371e);
    s.box((x,y)=>timber.clone().lerp(lit,Math.pow(clamp(y/1.53,0,1),6)),0,.67,0,.181,1.79,.181,.016);
    s.box(0x643321,0,1.56,0,.372,.083,.372,.03);
    s.box(0x592e21,0,2.033,0,.612,.106,.612,.032);
    for(const a of [-1,1]) {
      for(const b of [-1,1]) s.box(0x92401c,a*.189,1.794,b*.189,.036,.423,.036,.009,-a*.111,0,b*.111);
      s.box(0xbf6322,0,1.797,a*.192,.388,.024,.027,.005,0,0,a*.11);
      s.box(0xbf6322,a*.192,1.797,0,.027,.024,.388,.005,-a*.11);
    }
    // Eine zusammenhängende, zur Seite geneigte Schneekuppe.
    const cap=new T.SphereGeometry(1,36,22);
    const p=cap.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
      const h=v<0?v*.051:.218*v*v;
      const r=.323*(1+.035*Math.sin(u*4+w*3));
      p.setXYZ(i,r*u-.13*h,h+.014*Math.sin(4*u+2*w)+.029*w,r*w);
    }
    cap.computeVertexNormals();
    s.put(cap,0xf6f7ff,0,2.089,0);
    const drift=new T.SphereGeometry(1,32,14);
    const dp=drift.attributes.position;
    for(let i=0;i<dp.count;i++){
      const u=dp.getX(i),v=dp.getY(i),w=dp.getZ(i);
      dp.setXYZ(i,.42*u,.245*v-.08+.047*Math.sin(4*u-1)*v+.034*w,.39*w);
    }
    drift.computeVertexNormals();
    s.put(drift,0xcedeff,0,0,0);
    const frame=new T.MeshLambertMaterial({vertexColors:true});
    frame.onBeforeCompile=sh=>{
      sh.vertexShader='varying vec3 vLamp;\n'+sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vLamp=position;');
      sh.fragmentShader='varying vec3 vLamp;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        float y=vLamp.y;
        float d=abs(y-1.795);
        float edge=exp(-max(0.,d-.177)*29.);
        float snow=smoothstep(.35,.8,diffuseColor.b);
        float face=max(0.,dot(normal,normalize(vec3(.92,.08,.36))));
        float grain=sin(137.*(vLamp.x+vLamp.z)+3.*sin(4.*y));
        vec3 amber=vec3(1.,.317,.036);
        vec3 wood=outgoingLight*.61+diffuseColor.rgb*(.25+.045*grain+.29*face);
        wood+=amber*(.19*edge+.031*exp(-abs(y-1.48)*6.));
        wood*=.61+.39*smoothstep(.085,.35,y);
        vec3 frost=outgoingLight*.72+vec3(.039,.071,.165);
        if(y>1.) {
          frost+=vec3(.39,.133,.029)*exp(-max(y-2.071,0.)*15.)*(.25+.75*face);
        } else {
          float contact=smoothstep(.06,.27,length(vLamp.xz));
          frost*=.43+.57*contact;
          frost+=vec3(.96,.44,.103)*smoothstep(-.03,.22,y)*(.16+.96*face);
        }
        outgoingLight=mix(wood,frost,snow);
        #include <opaque_fragment>`);
    };
    const body=s.finish(g,frame);
    body.castShadow=true;
    const glass=new T.CylinderGeometry(.287,.226,.402,4,1,true,Math.PI/4);
    const gold=new T.MeshBasicMaterial();
    gold.onBeforeCompile=sh=>{
      sh.vertexShader='varying vec2 vGlass;\n'+sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vGlass=uv;');
      sh.fragmentShader='varying vec2 vGlass;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 q=vec2(fract(vGlass.x*4.),vGlass.y);
        float core=1.-smoothstep(.02,.66,length((q-.5)*vec2(.93,1.)));
        float rim=smoothstep(.0,.13,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));
        outgoingLight=mix(vec3(1.22,.224,.005),vec3(2.24,.91,.162),.42*rim+.58*core);
        #include <opaque_fragment>`);
    };
    const pane=new T.Mesh(glass,gold);
    pane.position.y=1.793;g.add(pane);
    const aura=new T.SpriteMaterial({map:glow(),color:0xffa536,transparent:true,opacity:.36,depthWrite:false,blending:T.AdditiveBlending});
    // Lichtsaum vor den Sprossen, weiterhin vom Gelände verdeckt.
    aura.onBeforeCompile=sh=>{
      sh.vertexShader=sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;',
        'mvPosition.z+=min(.49,-mvPosition.z*.45); gl_Position = projectionMatrix * mvPosition;');
    };
    const halo=new T.Sprite(aura);
    halo.position.y=1.8;halo.scale.setScalar(1.68);g.add(halo);
    lantern=g;
  }
  const m=lantern.clone();m.position.set(x,y,z);parent.add(m);return m;
}
