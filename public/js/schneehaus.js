import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStatic, softSnow } from './geom.js';

// Fassade, Tür, Rahmen, Dach. Keine Zufallsaufrufe aus der Welt verbrauchen.
const colors = [
  [0xffba81, 0xb63132, 0xbb7039, 0x844028],
  [0xb5ca95, 0x9a3340, 0xc88349, 0x704030],
  [0xffd69a, 0x27746a, 0x99512e, 0x804632],
  [0x9fc8cf, 0xaf4433, 0xb76634, 0x60332a],
  [0xe29b78, 0x386559, 0xc37d45, 0x71322a],
  [0xffdfb8, 0x526388, 0x9c5330, 0x793f2a],
];

const paint = color => new THREE.MeshLambertMaterial({ color });
const snow = softSnow(paint(0xffffff));
const round = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);
function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Geschlossene Ringe von der Kuppe bis unter die Traufe. Der letzte Ring
// verschwindet in der Wand bzw. im Holz. Gemeinsame Punkte glätten die Naht.
function cap(profile, segments = 64) {
  const pos = [], indices = [];
  for (let i = 0; i < segments; i++) {
    const rings = profile(i * Math.PI * 2 / segments);
    if (!i) pos.push(...rings[0]);
    const count = rings.length - 1;
    const a = 1 + i * count, b = 1 + (i + 1) % segments * count;
    indices.push(0, a, b);
    for (let j = 0; j < count; j++) {
      pos.push(...rings[j + 1]);
      if (j) indices.push(a+j-1, a+j, b+j, a+j-1, b+j, b+j-1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Versetzte Kuppen, zwei unterschiedlich tief gezogene Traufen.
const roofs = [
  { rise: .91, offset: .29, curve: 1.72, drop: .66 },
  { rise: 1.01, offset: .36, curve: 1.64, drop: .75 },
  { rise: .85, offset: .25, curve: 1.85, drop: .70 },
  { rise: .98, offset: .31, curve: 1.78, drop: .58 },
];

// Zwei gerade Fassaden, verbunden durch halbe Ellipsen. Wand und Dach
// verwenden dieselben Stützpunkte, die Traufe erhält nur den Überstand.
function perimeter(a, { flat, side, depth }, extra = 0) {
  const x = Math.sin(a), z = Math.cos(a);
  const t = Math.atan2(Math.abs(x), Math.abs(z)) * 4/Math.PI;
  if (t <= 1) return [Math.sign(x)*flat*t, Math.sign(z)*(depth+extra), 0, Math.sign(z)];
  const angle = (t-1)*Math.PI/2;
  const sx = Math.sign(x)*Math.sin(angle), cz = Math.sign(z)*Math.cos(angle);
  const length = Math.hypot(sx/side,cz/depth);
  return [Math.sign(x)*flat+sx*(side+extra), cz*(depth+extra), sx/side/length, cz/depth/length];
}

function roof(body, { n, w, h, rh }, plan, wood, wall) {
  const phase = n * 2.4, sign = plan.highSide;
  const { rise, offset, curve, drop } = roofs[(n + Math.floor(n/5)) % 4];
  const rx = w / 2 + .28, rz = plan.depth + .28;
  const peak = h + rise + .22*(rh-1.45) - .25;
  function eave(a) {
    // Der Bogen folgt der Fassade, unabhängig von der versetzten Dachkuppe.
    // Erst jenseits der äußeren Fensterrahmen darf die Traufe tief abfallen.
    const [x] = perimeter(a,plan,.28);
    const t = Math.abs(x), high = sign*x > 0;
    const center = Math.cos(a)>0 ? plan.doorX : 0;
    const span = Math.max(1.13,plan.flat - Math.sign(x-center)*center);
    const arch = 1-THREE.MathUtils.smoothstep(Math.abs(x-center),.16,span);
    const fall = THREE.MathUtils.smoothstep(t,plan.flat,rx);
    return h-.18 + .34*arch - (high ? .20 : drop)*fall + .017*Math.sin(5*a+phase);
  }
  function profile(a, powder) {
    const [x,z] = perimeter(a,plan,.28);
    const edge = eave(a);
    const point = (r, y) => [x*r + rx*sign*offset*(1-r), y, z*r];
    const top = (r, thick) => point(r, THREE.MathUtils.lerp(peak, edge, r**curve) + thick);
    if (!powder) return [
      top(0,0), top(.25,0), top(.5,0), top(.75,0), top(.94,0),
      point(.99,edge+.015), point(1,edge-.08), point(.98,edge-.16),
      point(.94,edge-.18), [x*.76,edge-.16,z*.65],
    ];
    // Verwehungen hängen unterschiedlich tief über das durchgehende Dach.
    const drift = .5 + .31*Math.sin(3*a+phase) + .19*Math.cos(7*a-phase);
    const lip = edge + .115 - .35*drift;
    const reach = .987 + .076*drift;
    return [
      top(0,.27), top(.16,.27), top(.32,.26), top(.5,.25), top(.67,.245),
      top(.8,.23), top(.9,.19-.045*drift),
      point(reach-.025,lip+.17), point(reach+.01,lip+.09),
      point(reach,lip+.03), point(reach-.035,lip),
      point(.973,Math.max(edge-.09,lip+.02)), point(.84,edge+.035),
    ];
  }
  // Die Wand endet innerhalb des geschwungenen Daches, auch an der tiefen Seite.
  // Rundung nur im Grundriss. Der Mittelteil bleibt eben für Fenster und Tür.
  const shell = new THREE.BufferGeometry(), vertices = [], normals = [], triangles = [];
  for (let i=0; i<64; i++) {
    const a = i*Math.PI/32, [x,z,nx,nz] = perimeter(a,plan);
    vertices.push(x,-.1,z, x,eave(a)+.045,z);
    normals.push(nx,0,nz, nx,0,nz);
  }
  const count = vertices.length/3;
  for (let i=0; i<count; i+=2) {
    const j = (i+2)%count;
    triangles.push(i,j,i+1, i+1,j,j+1);
  }
  shell.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  shell.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  shell.setIndex(triangles);
  add(body, shell, wall);
  add(body, cap(a => profile(a, false)), wood);
  const blanket = add(body, cap(a => profile(a, true)), snow);
  // Am tatsächlichen Schnee messen, damit der Kamin bei jeder Dachform kurz bleibt.
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
  function height(x,z) {
    ray.ray.origin.set(x,6,z);
    return ray.intersectObject(blanket)[0]?.point.y ?? peak+.27;
  }
  const x = -sign*rx*.355, z = -.26*plan.depth;
  const y = height(x,z) + .43;
  const base = Math.min(h,y-.65);
  add(body, round(.56,y-base,.56,.11), paint(0xb55e43), x, (y+base)/2, z);
  add(body, round(.64,.12,.64,.055), paint(0x873f2a), x, y, z);
  add(body, round(.68,.21,.67,.103), snow, x, y+.12, z);
  return { chimney: { x, z, y0: y+.22 }, perch: height(0,rz*.38) };
}

// Dieselbe Kontur für Rahmen, Lichtöffnung und Türblatt.
function outline(w, h, r, bottom = r, y = 0) {
  const s = new THREE.Shape(), x = w/2;
  h += y;
  s.moveTo(-x+bottom,y);
  s.lineTo(x-bottom,y);
  s.quadraticCurveTo(x,y,x,bottom+y);
  s.lineTo(x,h-r);
  s.absarc(x-r,h-r,r,0,Math.PI/2);
  if (2*r < w) s.lineTo(-x+r,h);
  s.absarc(-x+r,h-r,r,Math.PI/2,Math.PI);
  s.lineTo(-x,bottom+y);
  s.quadraticCurveTo(-x,y,-x+bottom,y);
  return s;
}
function solid(shape, depth, bevel) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 4 });
}

export function snowHouse(u) {
  const { n, d } = u;
  const flat = 1.35+(u.w-3)*.24, side = flat*.47, depth = d*.38;
  const highSide = Math.sign(Math.sin(n*2.4));
  const doorX = n%3 === 0 ? highSide*.49 : 0;
  const plan = { flat, side, depth, shift: d/2-depth, highSide, doorX };
  const w = 2*(flat+side), h = 2.06 + .28*(u.h-1.9);
  const [wall, door, frame, wood] = colors[n % colors.length].map(paint);
  const body = new THREE.Group(), leaf = new THREE.Group(), fz = d / 2;
  body.name = 'Schneelicht ' + n;
  const shell = new THREE.Group();
  shell.position.z = plan.shift;
  body.add(shell);
  const { chimney, perch } = roof(shell, { ...u, w, h }, plan, wood, wall);
  chimney.z += plan.shift;
  const glass = new THREE.Group(), light = new THREE.MeshBasicMaterial();
  const radius = [.15,.295,.22,.295,.17][n % 5];
  function windowAt(x, z, yaw, { size=.78, y=h*.51, inset=0 } = {}) {
    const wh = radius === .295 ? .59 : .65;
    const win = new THREE.Group();
    body.add(win);
    win.position.set(x, y, z);
    win.scale.set(size,size,1);
    win.rotation.y = yaw;
    const rim = outline(.69,wh+.1,radius+.05);
    rim.holes.push(outline(.59,wh,radius,radius,.05));
    const surround = solid(rim,.08+inset,.026);
    add(win, surround, frame, 0,-wh/2-.05,.01-inset);
    const pane = add(glass, new THREE.ShapeGeometry(outline(.59,wh,radius),5), light, x+Math.sin(yaw)*.045,y-wh*size/2,z+Math.cos(yaw)*.045);
    pane.scale.copy(win.scale);
    pane.rotation.y = yaw;
    add(win, round(.042,wh,.046,.017),frame,0,0,.068);
    add(win, round(.59,.042,.046,.017),frame,0,0,.069);
    add(win, round(.8,.115,.25,.055),frame,0,-wh/2-.085,.087);
    add(win, round(.76,.14,.24,.069),snow,0,-wh/2-.005,.116);
  }
  if (doorX) windowAt(-highSide*.84, fz, 0, {size:.94});
  else for (const s of [-1,1]) windowAt(s*(flat-.28), fz, 0);
  // Auf der hohen Seite sitzt das Fenster etwas vor der Mitte.
  if (n%2 === 0 || n === 7) {
    const [x,z,nx,nz] = perimeter(highSide*(Math.PI/2-.095),plan);
    windowAt(x-.012*nx,plan.shift+z-.012*nz,Math.atan2(nx,nz),
      { size:.72, y:1.04, inset:.045 });
  }
  const back = plan.shift-depth;
  function rear(x, options) { windowAt(highSide*x,back,Math.PI,options); }
  const paired = n%4 < 2;
  const spacing = paired ? .4 : .74;
  for (const s of [-1,1]) rear(s*spacing+(paired ? .14 : 0), {size:.84});
  mergeStatic(glass);
  body.add(glass);
  u.windows.push(glass.children[0].material);
  const arch = outline(1.25,1.81,.625,.025);
  arch.holes.push(outline(1.085,1.6475,.5425,.012,.08));
  add(body, solid(arch,.105,.034), frame, doorX,.02,fz+.005);
  const opening = add(body, new THREE.ShapeGeometry(outline(1.06,1.72,.53,.01),8), u.doorway.material,doorX,0,fz+.045);
  opening.userData.dyn = true;
  add(body, round(1.34,.1,.61,.045), paint(0x9898ae), doorX,.046,fz+.355);
  add(leaf, solid(outline(.955,1.56,.4775,.025),.04,.021), door,.5,.11,-.02);
  add(leaf, new THREE.SphereGeometry(.072,12,8),paint(0xffbb39),.86,.68,.102);
  const wreath = new THREE.TorusGeometry(.38,.083,8,64);
  const p = wreath.attributes.position;
  for (let i=0; i<p.count; i++) {
    const k = 1+.023*Math.cos(16*Math.atan2(p.getY(i),p.getX(i)));
    p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i));
  }
  wreath.computeVertexNormals();
  add(leaf,wreath,paint(0x328749),.5,1.05,.072).scale.setScalar(.76);
  mergeStatic(leaf,true);
  mergeStatic(body,true);
  return { body, leaf, chimney, perch, plan, width: w };
}
