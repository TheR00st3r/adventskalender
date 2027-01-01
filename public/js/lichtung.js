import * as THREE from 'three';

// Die Lichtung geht im Westen in den Ufersaum über.
const {smoothstep} = THREE.MathUtils;
const bell = t => Math.exp(-t*t);

// Kuppen entlang der Windrichtung, mit sanft gekrümmtem Kamm.
// Längsposition, seitlicher Versatz, Länge, Breite, Neigung, Biegung, Höhe
const ridges = [
  [-1.1, -2.9, 3.0, 1.02, .38, -.15, .20],
  [ 1.4, -4.5, 4.2, 1.30,-.20,  .09, .31],
  [ 4.6, -2.3, 3.1, 1.18, .34, -.08, .23],
  [ 8.6, -4.2, 4.5, 1.60, .24,  .08, .37],
  [-2.0,  2.0, 2.8,  .94,-.32,  .12, .17],
  [ 1.6,  3.4, 3.6, 1.45,-.23, -.09, .31],
  [ 4.5,  1.6, 3.8, 1.13, .38,  .09, .26],
  [ 6.7,  6.6, 5.2, 1.68,-.46,  .06, .38],
  [10.4,  2.4, 4.1, 1.48,-.35,  .09, .36],
  [13.2,  8.0, 5.6, 1.87, .43, -.06, .42],
  [16.5,  3.8, 4.6, 1.70, .29, -.07, .35],
];
// Sanfte Außenwellen mit unregelmäßiger Länge und Windrichtung. Die Kerne
// liegen versetzt, die Scheitel laufen jeweils in die Nachbarwelle aus.
function outerDrifts(x,z) {
  const u=x+.93*Math.sin(z*.39+x*.12), v=z+.8*Math.cos(x*.45-z*.09);
  const a=Math.sin(.69*u+.31*v+.9*Math.sin(v*.54));
  const b=Math.cos(.36*u-.92*v+.75*Math.sin(.63*u));
  const c=Math.sin(.51*u+.63*v);
  return .052+.245*bell(1.7*(1-a))+.16*bell(1.95*(1-b))+.046*(1+c);
}

export function landscapeWeight(x,z,ice) {
  const edge = Math.min(x-9,54-x,z-27,63-z);
  return Math.max(smoothstep(edge,0,3.8),1-smoothstep(ice,4.2,8.5));
}

export function landscapeHeight(x,z) {
  const outer = smoothstep(Math.hypot((x-25.5)/12,(z-43.5)/9),.63,1.14);
  if (outer===1) return outerDrifts(x,z);
  const u=.91*(x-20)-.414*(z-44), v=.414*(x-20)+.91*(z-44);
  let h=.054+.023*Math.sin(u*.87+v*.49);
  for(const [a,b,length,width,slope,bend,peak] of ridges) {
    const t=u-a, cross=v-b-slope*t-bend*t*t;
    h+=.8*peak*bell(t/length)*bell(cross/width);
  }
  // Flache Querwellen, die zwischen den längeren Rücken auslaufen.
  h+=.17*bell((u+.92+.36*v-.13*v*v)/.73)*bell((v+1.5)/1.82);
  h+=.18*bell((u-.95+.48*v-.15*v*v)/.82)*bell((v-2.28)/1.68);
  h+=.21*bell((u-2.65-.45*v-.105*v*v)/.93)*bell((v+2.35)/2.62);
  h+=.19*bell((u-5.3+.68*v-.09*v*v)/1.05)*bell((v-1.6)/3.2);
  h+=.18*bell((u-9.4-.44*v+.07*v*v)/1.45)*bell((v-1.1)/3.5);
  return h+(outerDrifts(x,z)-h)*outer;
}
