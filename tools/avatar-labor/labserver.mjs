// Labor-Server fuer den Avatar-Generator. Start: node tools/avatar-labor/labserver.mjs
// Private Daten (Fotos, Messprofile, Ergebnisse) liegen in AVATAR_DATEN, sonst in ./daten (nicht eingecheckt).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HIER=path.dirname(fileURLToPath(import.meta.url)), WURZEL=path.join(HIER,'../..'), DATEN=path.resolve(process.env.AVATAR_DATEN||path.join(HIER,'daten'));
const THREE=process.env.THREE_PFAD||path.join(WURZEL,'node_modules/three'), VIDEO=path.join(DATEN,'video'); fs.mkdirSync(VIDEO,{recursive:true});
const T={'.js':'text/javascript','.html':'text/html','.jpg':'image/jpeg','.wasm':'application/wasm','.mjs':'text/javascript','.task':'application/octet-stream','.png':'image/png','.glb':'model/gltf-binary','.css':'text/css','.json':'application/json'};
const ORTE=[['/vendor/three/',THREE],['/js/',path.join(WURZEL,'public/js')],['/models/',path.join(WURZEL,'public/models')],['/mp/',path.join(DATEN,'mp')],['/frames/',path.join(VIDEO,'frames')],['/out/',VIDEO],['/lab/',path.join(HIER,'lab')]];
http.createServer((q,r)=>{
  if(q.method==='POST'&&q.url.startsWith('/save/')){ const n=path.basename(q.url.slice(6)), ch=[]; q.on('data',d=>ch.push(d)); q.on('end',()=>{ fs.writeFileSync(path.join(VIDEO,n),Buffer.concat(ch)); r.writeHead(200); r.end('ok'); }); return; }
  const p=decodeURIComponent(q.url.split('?')[0]), o=ORTE.find(([a])=>p.startsWith(a));
  const f=p==='/canonical.obj'?path.join(DATEN,'mp/canonical.obj'):p==='/photo.jpg'?path.join(DATEN,'avatar/foto.jpg'):o&&!p.includes('..')?path.join(o[1],p.slice(o[0].length)):null;
  if(!f||!fs.existsSync(f)||!fs.statSync(f).isFile()){ r.writeHead(404); return r.end(); }
  r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store'}); fs.createReadStream(f).pipe(r);
}).listen(+(process.env.PORT||8766),'127.0.0.1');
