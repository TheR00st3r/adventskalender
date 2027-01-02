import * as T from 'three';

// Projektion der festen Modelle auf die XZ-Ebene. Ein Abdruck je Modelltyp,
// unabhängig von Kamera, Tagesanimation und der Qualität der Shadow-Maps.
function canvas(w,h=w) {
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function stamp(geo,dir,fir) {
  const size=256, side=16, origin=5, px=size/side;
  const mask=canvas(size), ctx=mask.getContext('2d');
  const p=geo.attributes.position, indices=geo.index?.array;
  const x=[],z=[];
  for(let i=0;i<p.count;i++){
    const h=Math.max(0,p.getY(i))/dir.y;
    x.push((origin+p.getX(i)-h*dir.x)*px);
    z.push((origin+p.getZ(i)-h*dir.z)*px);
  }
  ctx.fillStyle='white';
  for(let j=0;j<(indices?.length??p.count);j+=3){
    const a=indices?indices[j]:j,b=indices?indices[j+1]:j+1,c=indices?indices[j+2]:j+2;
    ctx.beginPath();ctx.moveTo(x[a],z[a]);ctx.lineTo(x[b],z[b]);ctx.lineTo(x[c],z[c]);ctx.fill();
  }
  const out=canvas(size), g=out.getContext('2d');
  g.filter='blur('+(fir?3.5:1.6)+'px)';g.globalAlpha=fir?.55:.37;
  g.drawImage(mask,0,0);g.filter='none';g.globalAlpha=1;
  const o=origin*px,r=(fir?1.69:.68)*px;
  const gradient=g.createRadialGradient(o,o,0,o,o,r);
  gradient.addColorStop(0,'#ffffffea');gradient.addColorStop(.38,'#ffffff88');gradient.addColorStop(1,'#ffffff00');
  g.fillStyle=gradient;g.fillRect(0,0,size,size);
  return {out,origin,side};
}

export function shadowField(dir, x0=-120,z0=-144,width=352,height=272,density=5) {
  const field=canvas(width*density,height*density),g=field.getContext('2d');
  const texture=new T.CanvasTexture(field);
  texture.flipY=false;
  const cache=new Map();
  function ellipse(x,z,rx,rz,angle,color,alpha) {
    g.save();
    g.translate((x-x0)*density,(z-z0)*density);
    g.rotate(angle);
    g.scale(rx*density,rz*density);
    const gradient=g.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,'rgba('+color+','+alpha+')');
    gradient.addColorStop(.52,'rgba('+color+','+alpha*.47+')');
    gradient.addColorStop(1,'rgba('+color+',0)');
    g.fillStyle=gradient;
    g.fillRect(-1,-1,2,2);
    g.restore();
  }
  function rebuild(items, spills=[], contacts=[]){
    g.fillStyle='black';g.fillRect(0,0,field.width,field.height);
    for(const {geo,x,z,scale=1,fir} of items){
      if(!cache.has(geo))cache.set(geo,stamp(geo,dir,fir));
      const {out,origin,side}=cache.get(geo),r=origin*scale,w=side*scale*density;
      g.drawImage(out,(x-x0-r)*density,(z-z0-r)*density,w,w);
    }
    for (const {x,z,rx,rz,a} of contacts) ellipse(x,z,rx*1.3,rz*1.3,0,'255,255,255',a);
    // Das rote Zusatzsignal bleibt in derselben Textur wie die Schatten.
    g.globalCompositeOperation='lighter';
    for(const item of items) {
      if(item.fir)continue;
      const x=(item.x-x0)*density,z=(item.z-z0)*density,r=4.4*density;
      const pool=g.createRadialGradient(x,z,0,x,z,r);
      pool.addColorStop(0,'#ff0000');pool.addColorStop(.14,'#dc0000');
      pool.addColorStop(.37,'#680000');pool.addColorStop(.62,'#1e0000');
      pool.addColorStop(.82,'#070000');pool.addColorStop(1,'#000000');
      g.fillStyle=pool;g.fillRect(x-r,z-r,2*r,2*r);
    }
    for (const {x,z,angle,w,d,radius} of spills) {
      if(radius) {
        ellipse(x,z,radius,radius,0,'255,0,0',.29);
        continue;
      }
      const along=d*.38;
      ellipse(x+Math.sin(angle)*along,z+Math.cos(angle)*along,w*.61,d*.67,-angle,'255,0,0',.46);
    }
    g.globalCompositeOperation='source-over';
    texture.needsUpdate=true;
  }
  function shader(sh,coord,strength){
    sh.uniforms.uFixedShadow={value:texture};
    sh.uniforms.uField={value:new T.Vector4(x0,z0,width,height)};
    sh.fragmentShader='uniform sampler2D uFixedShadow; uniform vec4 uField;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 fixedUV=(${coord}-uField.xy)/uField.zw;
      vec2 lightMapRG=texture2D(uFixedShadow,fixedUV).rg;
      float shade=lightMapRG.g;
      float firelight=max(0.,lightMapRG.r-shade)*(${strength});
      outgoingLight*=1.-vec3(.76,.64,.44)*shade*(${strength});
      outgoingLight=mix(outgoingLight,vec3(1.45,.705,.214),firelight*.88);
      #include <opaque_fragment>`);
  }
  return {rebuild,shader};
}
