import * as THREE from 'three';

// Gemeinsame Parameter aller Schneeflächen. Die Werte werden ohne Shaderwechsel aktualisiert.
const defaults = {
  color:'#fffaff', light:105, relief:110, shade:85, grain:110, sparkle:85, size:100,
  moon:100, sky:100
};
const profiles = {
  'Wintermärchen': defaults,
  'Mondnacht': {color:'#dceaff', light:100, relief:125, shade:130, grain:95, sparkle:65, moon:110, sky:92},
  'Neuschnee': {color:'#fffdf8', light:115, relief:70, shade:50, grain:85, sparkle:45, sky:107},
  'Frostnacht': {color:'#e6f4ff', light:105, relief:145, shade:115, grain:145, sparkle:165, size:115, moon:110, sky:90},
  'Abenddämmerung': {color:'#ffe5f6', light:110, relief:100, shade:100, grain:90, sparkle:70, moon:85, sky:105}
};
const settings = {...defaults};
const uniforms = {
  uPowderTint: {value:new THREE.Color()},
  uPowderLight: {value:new THREE.Vector4()},
  uPowderCrystal: {value:new THREE.Vector2()},
  uPowderSun: {value:new THREE.Vector3()},
};
function update() {
  const s = settings;
  uniforms.uPowderTint.value.set(s.color);
  uniforms.uPowderLight.value.set(s.light, s.relief, s.shade, s.grain).multiplyScalar(.01);
  uniforms.uPowderCrystal.value.set(s.sparkle, s.size).multiplyScalar(.01);
}
update();

export function snowTint(sh) {
  sh.uniforms.uPowderTint = uniforms.uPowderTint;
  sh.uniforms.uPowderLight = uniforms.uPowderLight;
  sh.fragmentShader = 'uniform vec3 uPowderTint; uniform vec4 uPowderLight;\n'+sh.fragmentShader;
}

// Dreidimensionales Korn bleibt auch an steilen Dachflächen und Astspitzen rund.
function crystalVolume() {
  const size=64, data=new Uint8Array(size**3);
  let seed=783;
  for (let i=0;i<data.length;i++) data[i]=(seed=seed*16807%2147483647)>>>23;
  const volume=new THREE.Data3DTexture(data,size,size,size);
  volume.format=THREE.RedFormat;
  volume.wrapS=volume.wrapT=volume.wrapR=THREE.RepeatWrapping;
  volume.generateMipmaps=true;
  volume.minFilter=THREE.LinearMipmapLinearFilter;
  volume.magFilter=THREE.LinearFilter;
  volume.needsUpdate=true;
  return {value:volume};
}

export function snowSurface(sh) {
  uniforms.uPowderNoise ||= crystalVolume();
  Object.assign(sh.uniforms, uniforms);
  sh.fragmentShader = sh.fragmentShader.replace('void main()', `
    uniform highp sampler3D uPowderNoise;
    uniform vec3 uPowderTint, uPowderSun;
    uniform vec4 uPowderLight;
    uniform vec2 uPowderCrystal;
    // Die Lichtkante folgt dem echten Mond. Der Höhenvergleich betont Mulden
    // und Kuppen, während ein ebener Boden seine Helligkeit behält.
    vec3 powderFinish(vec3 lit, vec3 p, vec3 n, float relief, float loose) {
      vec3 sun = mat3(viewMatrix)*uPowderSun;
      float slope = dot(n,sun)-uPowderSun.y;
      float form = clamp(slope*1.72 + relief,-1.,1.)*loose;
      float shadow = smoothstep(.0,.68,-form);
      float crest = smoothstep(.0,.55,form);
      // Dieselbe Lichtkante für Dorf, Ufer und Lichtung.
      float pearl = smoothstep(.08,.72,relief+.36*slope);
      vec3 moonSnow = mix(vec3(1.05,1.04,1.04),vec3(1.68,1.45,1.13),pearl);
      vec3 tone = moonSnow*(1.+uPowderLight.y*(.12*crest-.19*shadow))
                  *mix(vec3(1.),vec3(.76,.83,1.),shadow*uPowderLight.z);
      lit += pearl*vec3(.108,.105,.094)*uPowderLight.y;
      vec3 uv = p/uPowderCrystal.y;
      float dust = texture(uPowderNoise,uv*1.14).r;
      float tuft = texture(uPowderNoise,uv*.225).r;
      float grain = .29*(dust-.5)+.095*(tuft-.5)+.49*smoothstep(.77,.98,dust);
      vec3 base = lit*tone*(1.+grain*uPowderLight.w*.44);
      // Volumetrische Kristalle mit zufällig versetztem Mittelpunkt pro Zelle.
      vec3 cell = uv*14.;
      float fade = 1.-smoothstep(.20,.92,length(fwidth(cell)));
      float seed = textureLod(uPowderNoise,(floor(cell)+.5)/64.,0.).r;
      vec3 center = .21+.58*fract(seed*vec3(19.,37.,61.));
      float spot = 1.-smoothstep(.025,.28,length(fract(cell)-center));
      float phase = dot(normalize(cameraPosition-p),vec3(19.,33.,-24.))+seed*97.;
      float glint = spot*smoothstep(.67,.89,seed)*(.18+.82*smoothstep(.45,1.,sin(phase)));
      base += vec3(.87,.94,1.)*glint*fade*uPowderCrystal.x*(.22+.66*pearl)*(.45+.65*loose);
      return max(vec3(0.),base*uPowderTint*uPowderLight.x);
    }
  void main()`);
}

export function snowControls(ambient, moon, select) {
  uniforms.uPowderSun.value.copy(moon.position).normalize();
  let active = false;
  function lighting(on) {
    active = on;
    ambient.intensity = on ? 1.27*settings.sky/100 : .95;
    moon.intensity = on ? 2.36*settings.moon/100 : 1.9;
  }
  const panel = document.createElement('div');
  panel.id = 'schnee';
  panel.innerHTML = `<button type="button" aria-expanded="false" aria-controls="schnee-menu">❄ Schnee</button>
    <section id="schnee-menu" hidden aria-label="Schnee einstellen">
      <header>Schnee & Licht<button aria-label="Schließen">×</button></header>
      <select aria-label="Schneeprofil"></select>
      <label>Schneefarbe<input type="color" name="color"></label>
      <footer><button>Zurücksetzen</button><button>Fertig</button></footer>
    </section>`;
  const [toggle, close, reset, done] = panel.querySelectorAll('button');
  const menu = panel.querySelector('section'), list = panel.querySelector('select');
  for (const name of Object.keys(profiles)) list.add(new Option(name,name));
  let lastCustom;
  const custom = new Option('Eigene Werte','');
  custom.disabled = true;
  list.add(custom);
  const footer = menu.querySelector('footer');
  for (const [key,label,min,max] of [
    ['light','Helligkeit',40,160], ['relief','Reliefkontrast',0,200], ['shade','Schattenblau',0,180],
    ['grain','Körnung',0,200], ['size','Kristallgröße',50,200], ['sparkle','Glitzern',0,250],
    ['moon','Mondlicht',0,180], ['sky','Umgebungslicht',15,180]
  ]) {
    if (key==='moon') footer.insertAdjacentHTML('beforebegin','<h4>Licht im ganzen Dorf</h4>');
    footer.insertAdjacentHTML('beforebegin',`<label>${label}<input type="range" name="${key}" min="${min}" max="${max}" step="5"><output></output></label>`);
  }
  const inputs = menu.querySelectorAll('input');
  function refresh() {
    update();
    if (active) lighting(true);
    for (const input of inputs) {
      input.value = settings[input.name];
      if (input.type==='range') input.nextElementSibling.value = input.value+' %';
    }
  }
  menu.oninput = e => {
    const input = e.target;
    if (input.tagName!=='INPUT') return;
    settings[input.name] = input.type==='color' ? input.value : input.valueAsNumber;
    lastCustom = {...settings};
    custom.disabled = false;
    list.value = '';
    refresh();
  };
  list.onchange = () => {
    Object.assign(settings,defaults,profiles[list.value] ?? lastCustom);
    refresh();
  };
  reset.onclick = () => { list.selectedIndex=0; list.onchange(); };
  refresh();
  function show(open) {
    if (open) {
      document.exitPointerLock?.();
      select(1);
    }
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded',String(open));
    if (!open) toggle.blur();
  }
  toggle.onclick = () => show(menu.hidden);
  done.onclick = close.onclick = () => show(false);
  panel.onkeydown = e => { if(e.key==='Escape') show(false); e.stopPropagation(); };
  for (const event of ['pointerdown','mousedown','touchstart','wheel','click']) panel.addEventListener(event,e=>e.stopPropagation());
  document.addEventListener('pointerdown',e=>{ if (!menu.hidden && !panel.contains(e.target)) show(false); },true);
  document.body.append(panel);
  return on => { if (!on) show(false); lighting(on); };
}
