import { api } from './api.js';
import { createWorld } from './world.js';
import * as ui from './ui.js';
import { createAudio } from './audio.js';
import { loadModels } from './models.js';
const audio = createAudio();

const $ = (id) => document.getElementById(id);
const TOUCH = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches);
let state, world;

const MONTHS_DAYS = (iso, n, year) => {
  const [y, m, d] = iso.split('-').map(Number);
  const a = Date.UTC(y, m - 1, d), b = Date.UTC(year, 11, n);
  return Math.round((b - a) / 86400000);
};

function lockedMessage(n) {
  const days = MONTHS_DAYS(state.today, n, state.year);
  if (days <= 0) return 'Dieses Türchen ist noch verschlossen.';
  return days === 1 ? `Psst, noch ein Mal schlafen! 🌙 Türchen ${n} öffnet sich morgen.` : `Türchen ${n} öffnet sich am ${n}. Dezember – noch ${days} Tage. ⏳`;
}

// Tab-Titel zeigt, wie viele Türchen noch warten (z. B. „🎁 2 · Adventskalender“)
function paintTitle() {
  const base = state.config.title || 'Adventskalender', waiting = state.doors.filter((d) => d.unlocked && !d.opened).length;
  document.title = waiting ? `🎁 ${waiting} · ${base}` : base;
}

// Fortschritt an den Server melden (fürs Adminpanel). Ohne Warten: offline geht höchstens ein Zähler verloren.
const report = (body) => { api.progress(body).catch(() => {}); };
const COUNTED = { heart: 'heart', snowhit: 'snowhit', snowking: 'snowking', angel: 'angel', angels: 'angels', gift: 'gift', cocoa: 'cocoa', mailbox: 'mailbox', 'sled-start': 'sled', fireworks: 'fireworks', igloo: 'igloo', 'snowman-done': 'snowpet' };
function track(id, v) {
  if (id === 'star') report({ type: 'star', i: v.i });
  else if (id === 'snowman-step') report({ type: 'snowman', stage: v.stage, name: v.name });
  else if (COUNTED[id]) report({ type: 'event', id: COUNTED[id], text: id === 'gift' ? v : undefined });
}

// Wurde im Adminpanel zurückgesetzt, vergisst auch dieses Gerät Sterne und Schneemann
function applyReset(id) {
  try {
    if (!id || localStorage.getItem('progressReset') === id) return;
    localStorage.removeItem('stars'); localStorage.removeItem('snowman'); localStorage.setItem('progressReset', id);
  } catch { /* egal */ }
}

async function refresh() {
  const resetId = state.resetId;
  state = await api.state(); paintTitle();
  if (state.resetId !== resetId) return location.reload();
  world.setDoorStates(state.doors);
  { const ai = adventInfo(); world.setAdvent(ai.candles); world.setCountdown(ai.days); }
  if (state.admin) ui.showAdmin(state, { reload: refresh });
}

async function onDoorClick(n) {
  const d = state.doors.find((x) => x.n === n);
  if (!d.unlocked) { world.shakeDoor(n); ui.toast(lockedMessage(n)); return; }
  try {
    world.focusDoor(n, 1.0);
    const door = await api.door(n);
    ui.showDoor(door, {
      admin: state.admin,
      onOpen: async (num) => { const full = await api.open(num); audio.door(); if (num === 24) setTimeout(() => world.fireworks(0, 0, 8), 1500); await refresh(); return full; },
    });
  } catch (e) {
    ui.toast(e.status === 403 ? lockedMessage(n) : 'Hoppla, das hat nicht geklappt: ' + e.message);
  }
}

function todayDoor() {
  // Das höchste freigeschaltete Türchen; bevorzugt eines, das noch ungeöffnet ist.
  const open = state.doors.filter((d) => d.unlocked);
  if (!open.length) return null;
  return (open.filter((d) => !d.opened).pop() || open[open.length - 1]).n;
}

// Datum-abhängige Dinge: Adventskranz-Kerzen (echte Advents-Sonntage) und Countdown bis Heiligabend
function adventInfo() {
  const [y, mo, d] = state.today.split('-').map(Number), today = Date.UTC(y, mo - 1, d), year = state.year;
  const xmas = new Date(Date.UTC(year, 11, 24)), dow = xmas.getUTCDay();                      // 4. Advent = Sonntag vor/auf dem 24.12.
  const fourth = Date.UTC(year, 11, 24 - (dow === 0 ? 0 : dow)), sundays = [0, 1, 2, 3].map((i) => fourth - (3 - i) * 7 * 86400000);
  return { candles: sundays.filter((t) => t <= today).length, days: Math.round((xmas.getTime() - today) / 86400000) };
}
function paintStars(v) { const el = document.getElementById('stars'); el.hidden = v.found === 0; el.textContent = '⭐ ' + v.found + ' / ' + v.total + ' gefunden'; }
function onThing(id, v) {
  track(id, v);
  if (id === 'advent') ui.toast(v ? 'Der Adventskranz brennt mit ' + v + ' Kerze' + (v > 1 ? 'n' : '') + ' 🕯️ – jeden Advents-Sonntag kommt eine dazu.' : 'Noch brennt keine Kerze – am 1. Advent geht es los. 🕯️', 6000);
  else if (id === 'sign') ui.toast(v > 0 ? 'Noch ' + v + ' Tag' + (v === 1 ? '' : 'e') + ' bis Heiligabend. 🎄' : 'Heute ist Heiligabend! 🎅', 5000);
  else if (id === 'snowking') { ui.confetti(); ui.toast((state.config.special && state.config.special.snowKingMessage) || '7 Treffer! Du bist Schneeball-Champion ❄️👑', 6000); }
  else if (id === 'angels') { ui.chime(); ui.toast('Drei Schneeengel – ein himmlischer Chor! 👼✨', 6000); }
  else if (id === 'heart') { ui.chime(); ui.toast((v && v.message) || 'Dieses Herz am Himmel leuchtet jeden Abend – nur für dich. ❤️', 8000); }
  else if (id === 'moon') ui.toast('🌙 Heute: ' + v + '. Der Mond zwinkert dir zu.', 4500);
  else if (id === 'blizzard') ui.toast(v ? '❄️ Ein Schneesturm zieht auf – halt dich warm!' : '✨ Der Sturm legt sich.', 4000);
  else if (id === 'fireworks') ui.toast('🎆 Frohes Fest!', 3000);
  else if (id === 'igloo') ui.toast('Wie gemütlich! 🏠 Kakao, Plätzchen, ein Mini-Tannenbaum – und ein Hase schläft tief und fest. 🐰 Zum Rausgehen einfach loslaufen.', 9000);
  else if (id === 'snowman-ready') { ui.confetti(); ui.toast('Fertig! ⛄ Er heißt ' + v + ' und freut sich riesig.', 6000); }
  else if (id === 'snowman-done') ui.toast(v + ' strahlt dich an. ⛄', 3500);
  else if (id === 'star') { paintStars(v); ui.chime(); ui.toast('⭐ Goldener Stern ' + v.found + ' von ' + v.total + ' gefunden!', 4500); }
  else if (id === 'allstars') { ui.confetti(); ui.toast((v && v.starsMessage) || '🌟 Alle sieben goldenen Sterne gefunden! Du bist der beste Sternensucher der Welt. ❤️', 10000); }
  else if (id === 'cocoa') ui.toast('☕ Eine heiße Schokolade mit Sahne – Prost! Jetzt ist dir wieder warm.', 5000);
  else if (id === 'gift') { ui.confetti(); ui.chime(); ui.toast('🎁 ' + v, 9000); }
  else if (id === 'sled-start') ui.toast('🛷 Festhalten! Mit A/D lenken.', 3000);
  else if (id === 'sled-end') ui.toast('Das war wild! 🎿 Nochmal? Der Schlitten steht oben am Hügel.', 5000);
  else if (id === 'mailbox') { ui.chime(); ui.toast('Dein Brief ist unterwegs zum Nordpol. ✉️ Der Weihnachtsmann liest ihn ganz bestimmt.', 6000); }
}

async function boot() {
  state = await api.state();
  paintTitle();
  $('title').textContent = state.config.title || 'Adventskalender';

  // Ladebildschirm mit Fortschritt: erst die Modelle, dann das Dorf, dann Aufwärmen (Shader übersetzen)
  const bar = $('loading-bar'), txt = $('loading-text'), tipEl = $('loading-tip');
  const progress = (p, t) => { if (bar) bar.style.width = Math.round(p * 100) + '%'; if (t && txt) txt.textContent = t; };
  // Lustige Ladesprüche statt Technik, bunt gemischt und alle paar Sekunden ein neuer
  const FUN = ['Rentiere werden angeleint …', 'Schneeflocken werden einzeln gezählt …', 'Der Weihnachtsmann sucht seine Brille …', 'Lebkuchen wird probegegessen (nur zur Qualitätskontrolle) …', 'Lichterketten werden entwirrt – das dauert …', 'Der Schneemann bekommt seine Karotte …', 'Wichtel werden aus dem Mittagsschlaf geweckt …', 'Zimtsterne werden auf Hochglanz poliert …', 'Der Uhu putzt sein Gefieder …', 'Dachschnee wird fluffig geklopft …', 'Das Rotkehlchen übt noch kurz sein Lied …', 'Geschenke werden hübsch verpackt …', 'Eiszapfen werden spitz gemacht …', 'Der Hase kaut noch an seiner Möhre …', 'Rudolfs Nase wird auf Betriebstemperatur gebracht …', 'Glühwein wird vorgekostet …'];
  for (let i = FUN.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [FUN[i], FUN[k]] = [FUN[k], FUN[i]]; }
  let funI = 0; const funTick = () => { if (txt) txt.textContent = FUN[funI++ % FUN.length]; }; funTick();
  const funTimer = setInterval(funTick, 1900);
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  const TIPS = TOUCH
    ? ['Links der Joystick, rechts wischen zum Umschauen.', 'Mit 📅 siehst du alle Türchen auf einen Blick.', 'Es gibt sieben goldene Sterne im Dorf zu finden.', 'Manchmal fliegt der Weihnachtsmann über das Dorf.']
    : ['W A S D zum Laufen, Maus zum Umschauen (Klick aktiviert die Maus, Esc gibt sie frei).', 'Mit T siehst du alle Türchen auf einen Blick.', 'Es gibt sieben goldene Sterne im Dorf zu finden.', 'Manchmal fliegt der Weihnachtsmann über das Dorf.'];
  if (tipEl) tipEl.textContent = '💡 ' + TIPS[Math.floor(Math.random() * TIPS.length)];
  progress(0.05);
  await loadModels(['owl', 'villager', 'reindeer', 'snowman', 'rabbit', 'bird', 'sleigh', 'houseroof'], (d, n) => progress(0.05 + 0.55 * d / n));
  progress(0.62); await frame(); await frame();
  applyReset(state.resetId);
  try {
    world = createWorld($('scene'), {
      progress: state.admin ? undefined : state.progress,
      audio, special: state.config.special || {}, date: state.today,
      quotes: state.config.quotes || [], names: state.config.names || [],
      onDoorClick,
      onNearDoor: (o) => {
        const b = $('interact');
        if (!o) { b.hidden = true; return; }
        const label = o.kind === 'door' ? '🚪 Türchen ' + o.n + ' öffnen' : o.label;
        b.textContent = TOUCH ? label : label + '  [E]'; b.hidden = false;
      },
      onThing: (id, v) => onThing(id, v),
      onModeChange: (m) => {
        $('btn-mode').innerHTML = m === 'walk' ? '🦅<span class="l"> Übersicht</span>' : '🚶<span class="l"> Laufen</span>';
        $('actions').hidden = !(m === 'walk' && TOUCH); $('cross').hidden = !(m === 'walk' && !TOUCH);
        if (m !== 'walk') $('interact').hidden = true;
      },
      getHints: () => {
        const t = todayDoor(); const d = t && state.doors.find((x) => x.n === t);
        return d && !d.opened ? [`Psst … hinter Türchen ${t} wartet heute etwas auf dich!`] : [];
      },
    });
  } catch (e) {
    document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;inset:0;display:grid;place-items:center;padding:24px;text-align:center">Dein Gerät unterstützt leider kein WebGL (3D-Grafik).</p>');
    throw e;
  }
  progress(0.9); await frame();
  // Schon Gefundenes nachmelden (von früher oder nach einem WLAN-Aussetzer)
  if (!state.admin) {
    const mine = world.getProgress();
    for (const i of mine.stars) if (!state.progress.stars.includes(i)) report({ type: 'star', i });
    if (mine.snowman > state.progress.snowman.stage) report({ type: 'snowman', stage: mine.snowman });
  }
  { let told = false; document.addEventListener('pointerlockchange', () => { const on = !!document.pointerLockElement; $('cross').classList.toggle('locked', on); if (on && !told) { told = true; ui.toast('🖱️ Maus gefangen – mit Esc wieder frei.', 3500); } }); }
  // Position merken (damit ein Neuladen nicht zurück zum Start wirft)
  let posReady = false; window.__posReady = () => { posReady = true; };   // erst nach der Wiederherstellung speichern, sonst überschreibt der Startwert die gemerkte Position
  const savePos = () => { try { if (posReady && world.getMode() === 'walk' && $('intro').hidden) localStorage.setItem('pos', JSON.stringify(world.getPlayer())); } catch { /* egal */ } };
  setInterval(savePos, 2000); addEventListener('pagehide', savePos); document.addEventListener('visibilitychange', () => { if (document.hidden) savePos(); });
  // Wegweiser: Pfeil zum heutigen Türchen (am Bildschirmrand, wenn es nicht im Blick ist; als Pin über dem Haus, wenn doch)
  { const goal = $('goal'), gi = goal.querySelector('i'), gb = goal.querySelector('b'), gs = goal.querySelector('small');
    setInterval(() => {
      if (document.hidden) return;
      const t = todayDoor(), d = t && state.doors.find((x) => x.n === t);
      if (!t || d.opened || world.getMode() !== 'walk' || !$('modal').hidden || !$('intro').hidden) { goal.hidden = true; return; }
      const pl = world.getPlayer(), h = world.houseInfo(t), dx = h.x - pl.x, dz = h.z - pl.z, dist = Math.hypot(dx, dz);
      if (dist < 6) { goal.hidden = true; return; }
      const fwd = dx * -Math.sin(pl.yaw) + dz * -Math.cos(pl.yaw), side = dx * Math.cos(pl.yaw) - dz * Math.sin(pl.yaw), a = Math.atan2(side, fwd), sp = world.screenPos(t);
      const W = innerWidth, H = innerHeight; let x, y, rot;
      if (sp.visible && sp.x > 50 && sp.x < W - 50 && sp.y > 110 && sp.y < H - 90) { x = sp.x; y = sp.y - 78; rot = 180; }   // Pin über dem Haus
      else { x = W / 2 + Math.sin(a) * (W / 2 - (TOUCH ? 70 : 50)); y = H / 2 - Math.cos(a) * (H / 2 - 120); rot = a * 180 / Math.PI; }
      goal.style.left = x + 'px'; goal.style.top = Math.max(110, Math.min(TOUCH ? H * 0.5 : H - 90, y)) + 'px'; gi.style.transform = 'rotate(' + rot + 'deg)'; gb.textContent = t; gs.textContent = 'Türchen ' + t + ' · ' + Math.round(dist) + ' m'; goal.hidden = false;
    }, 120); }
  // Kopfzeile blendet sich in Ruhe dezent aus (mehr Dorf, weniger Knöpfe)
  { let last = performance.now(); const act = () => { last = performance.now(); document.body.classList.remove('idle'); };
    for (const ev of ['pointerdown', 'pointermove', 'keydown', 'touchstart']) addEventListener(ev, act, { passive: true });
    setInterval(() => document.body.classList.toggle('idle', performance.now() - last > 7000 && world.getMode() === 'walk' && $('modal').hidden), 1000); }
  window.__advent = { world, audio };
  // Tablet über Nacht offen gelassen? Wenn ein neuer Tag beginnt, schalten sich neue Türchen von selbst frei
  { let busy = false;
    const check = async () => {
      if (busy || state.admin || document.hidden || !$('modal').hidden) return; busy = true;
      try { const before = state.doors.filter((d) => d.unlocked).length; await refresh(); const now = state.doors.filter((d) => d.unlocked).length;
        if (now > before) { ui.chime(); ui.toast('🎁 Ein neues Türchen ist da – schau mal nach!', 6000); } } catch { /* offline: später wieder */ }
      busy = false;
    };
    setInterval(check, 120000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    window.__checkNewDay = check; }
  { const ai = adventInfo(); world.setAdvent(ai.candles); world.setCountdown(ai.days); }
  paintStars(world.getStars());
  { const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA']; let pos = 0;
    addEventListener('keydown', (e) => { pos = e.code === seq[pos] ? pos + 1 : (e.code === seq[0] ? 1 : 0); if (pos === seq.length) { pos = 0; world.disco(14); ui.chime(); ui.toast('🎄 Weihnachts-Disco! 🪩', 5000); } }); }
  clearInterval(funTimer); progress(1, 'Fertig – Ho ho ho! 🎄'); await frame(); await frame(); await frame();
  requestAnimationFrame(() => { $('loading').classList.add('done'); setTimeout(() => $('loading').remove(), 1000); });
  // Hilfe: Steuerung + vage Hinweise auf die Geheimnisse
  $('btn-help').addEventListener('click', () => {
    $('modal-icon').textContent = '❓'; $('modal-day').textContent = 'Hilfe'; $('modal-title').textContent = 'Steuerung & Geheimnisse';
    $('modal-body').innerHTML = '<div class="text-block" style="font-size:16px;line-height:1.6">'
      + '<h3>So bewegst du dich</h3>'
      + (TOUCH ? '<b>Links</b> den Daumen auflegen und ziehen = laufen · <b>rechter Steuerknüppel</b> (oder wischen) = umschauen · <b>zwei Finger</b> = Ansicht weiter/näher · <b>Boden antippen</b> = dorthin gehen · ❄️ Schneeball · ⤴️ hüpfen · 👼 Schneeengel · Haus/Figur <b>antippen</b> · ⛶ Vollbild'
               : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · <kbd>Shift</kbd> rennen · Maus = umschauen (Klick ins Leere fängt sie, <kbd>Esc</kbd> gibt sie frei) · <kbd>E</kbd> benutzen · <kbd>Leertaste</kbd> hüpfen · <kbd>F</kbd> Schneeball · <kbd>X</kbd> Schneeengel · <kbd>M</kbd> Karte · <kbd>T</kbd> Türchen · <kbd>H</kbd> Hilfe · <kbd>P</kbd> Foto')
      + '<h3 style="margin-top:14px">Lautstärke</h3><input id="vol" type="range" min="0" max="100" value="' + Math.round(audio.getVolume() * 100) + '" aria-label="Lautstärke" style="width:100%;accent-color:#ffc83d">'
      + '<h3 style="margin-top:14px">Türchen</h3>Nur das heutige und die vergangenen Türchen lassen sich öffnen. Auf der Karte leuchten sie gelb.'
      + '<h3 style="margin-top:14px">Geheimnisse</h3><ul style="margin:6px 0 0 18px;padding:0">'
      + '<li>Manches im Dorf glitzert – und manches nur am Himmel.</li><li>Nicht alle Bewohner tragen Mützen.</li><li>Der Weihnachtsmann fliegt öfter vorbei. Vielleicht hat er etwas dabei?</li>'
      + '<li>Es gibt sieben goldene Sterne.</li><li>Auf dem Platz steht einiges, was man benutzen kann.</li><li>Ein alter Computer-Zaubertrick bringt Stimmung (Pfeiltasten und zwei Buchstaben).</li></ul></div>';
    $('modal').hidden = false;
    $('vol').addEventListener('input', (e) => { const v = e.target.value / 100; audio.start(); audio.setVolume(v); ui.setMusicVolume(v); });
  });

  // Türchen-Übersicht: alle 24 auf einen Blick, Antippen führt zum Haus
  const showCalendar = () => {
    $('modal-icon').textContent = '📅'; $('modal-day').textContent = 'Übersicht'; $('modal-title').textContent = 'Alle Türchen';
    const now = todayDoor(), openCount = state.doors.filter((d) => d.opened).length;
    const cells = state.doors.map((d) => {
      const cls = d.opened ? 'done' : d.unlocked ? 'todo' : 'locked', sub = d.opened ? '✓ offen' : d.unlocked ? 'bereit' : '🔒';
      const lab = 'Türchen ' + d.n + ', ' + (d.opened ? 'schon geöffnet' : d.unlocked ? 'bereit zum Öffnen' : 'noch verschlossen');
      return '<button class="cal-cell ' + cls + (d.n === now && !d.opened ? ' now' : '') + '" data-n="' + d.n + '" aria-label="' + lab + '">' + d.n + '<small>' + sub + '</small></button>';
    }).join('');
    $('modal-body').innerHTML = '<div class="mg-intro">Tippe auf ein Türchen, dann gehst du zum Haus.</div><div class="cal-count">🎁 ' + openCount + ' von 24 Türchen geöffnet</div><div class="cal-grid">' + cells + '</div>';
    $('modal').hidden = false;
    $('modal-body').querySelectorAll('.cal-cell').forEach((b) => b.addEventListener('click', () => {
      const n = Number(b.dataset.n), d = state.doors.find((x) => x.n === n); $('modal').hidden = true;
      if (d.unlocked) world.focusDoor(n, 1.2); else { world.shakeDoor(n); ui.toast(lockedMessage(n)); }
    }));
  };
  $('btn-cal').addEventListener('click', showCalendar);
  addEventListener('keydown', (e) => { if (e.code === 'KeyT' && !e.target.closest?.('input, textarea') && $('modal').hidden && $('intro').hidden) showCalendar(); });

  // Vollbild: Knopf + beim ersten Tippen auf Handys (Browser erlauben es nur nach einer Berührung)
  { const de = document.documentElement, req = de.requestFullscreen || de.webkitRequestFullscreen, exit = document.exitFullscreen || document.webkitExitFullscreen;
    const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
    const goFull = () => { try { const r = req?.call(de, { navigationUI: 'hide' }); r?.catch?.(() => {}); } catch { /* egal */ } };
    const paint = () => { $('btn-full').textContent = isFs() ? '🗗' : '⛶'; $('btn-full').title = isFs() ? 'Vollbild beenden' : 'Vollbild'; };
    $('btn-full').addEventListener('click', () => {
      if (!req) { ui.toast('📱 iPhone: unten auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen – dann startet der Kalender im Vollbild.', 7000); return; }
      if (isFs()) exit?.call(document); else goFull();
    });
    document.addEventListener('fullscreenchange', paint); document.addEventListener('webkitfullscreenchange', paint); paint();
    if (TOUCH && req) addEventListener('pointerup', () => { if (!isFs()) goFull(); }, { once: true, capture: true });
    window.__goFull = goFull; }

  // Beschriftungen für Screenreader und Tastatur: jeder Knopf bekommt seinen Titel als Namen, H öffnet die Hilfe
  document.querySelectorAll('.hud-buttons button, #actions button, #modal-close').forEach((b) => { if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', b.title || b.textContent.trim()); });
  $('minimap').setAttribute('role', 'img'); $('minimap').setAttribute('aria-label', 'Karte des Dorfes');
  addEventListener('keydown', (e) => { if (e.code === 'KeyH' && !e.target.closest?.('input, textarea') && $('modal').hidden && $('intro').hidden) $('btn-help').click(); });

  // Foto
  const takePhoto = async () => { const b = await world.photo(); const fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'adventsdorf-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); ui.toast('📷 Foto gespeichert!', 2500); };
  $('btn-photo').addEventListener('click', takePhoto);
  addEventListener('keydown', (e) => { if (e.code === 'KeyP' && !e.target.closest?.('input, textarea') && $('modal').hidden && $('intro').hidden) takePhoto(); });
  // Minikarte (M): zeigt Häuser mit Nummern, Platz, Teich und dich
  { const mm = $('minimap'), g = mm.getContext('2d'), S = mm.width, C = S / 2; let on = true; const feat = world.features;
    const draw = () => {
      if (mm.hidden || document.hidden || !$('modal').hidden || world.getMode() !== 'walk') return; const pl = world.getPlayer(), sc = 3.6, sy = Math.sin(pl.yaw), cy = Math.cos(pl.yaw);
      const P = (x, z) => { const dx = x - pl.x, dz = z - pl.z; return [C + (dx * cy - dz * sy) * sc, C + (dx * sy + dz * cy) * sc]; };   // Blick nach oben
      g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(C, C, C - 2, 0, 7); g.clip(); g.fillStyle = 'rgba(214,226,250,.18)'; g.fillRect(0, 0, S, S);
      const [ox, oz] = P(0, 0); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 5; for (const r of [8.6, 16.9, 27]) { g.beginPath(); g.arc(ox, oz, r * sc, 0, 7); g.stroke(); }
      g.fillStyle = '#2f9e66'; g.beginPath(); g.arc(ox, oz, 3.2 * sc, 0, 7); g.fill();
      const [px, pz] = P(feat.pond.x, feat.pond.z); g.fillStyle = 'rgba(140,200,240,.7)'; g.beginPath(); g.arc(px, pz, feat.pond.r * sc, 0, 7); g.fill();
      const [fx, fz] = P(feat.fire.x, feat.fire.z); g.fillStyle = '#ff9a3a'; g.beginPath(); g.arc(fx, fz, 5, 0, 7); g.fill();
      g.font = 'bold 20px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const d of state.doors) { const h = world.houseInfo(d.n), [x, z] = P(h.x, h.z); g.fillStyle = d.opened ? '#3fae75' : d.unlocked ? '#ffd25a' : '#566083'; g.beginPath(); g.arc(x, z, 13, 0, 7); g.fill(); g.fillStyle = d.unlocked && !d.opened ? '#3a2400' : '#fff'; g.fillText(String(d.n), x, z + 1); }
      g.restore(); g.fillStyle = '#fff'; g.strokeStyle = '#0a1230'; g.lineWidth = 3; g.beginPath(); g.moveTo(C, C - 14); g.lineTo(C + 10, C + 10); g.lineTo(C, C + 5); g.lineTo(C - 10, C + 10); g.closePath(); g.stroke(); g.fill();
    };
    setInterval(draw, 130);
    const toggle = () => { on = !on; mm.hidden = !on; try { localStorage.setItem('minimap', on ? 'on' : 'off'); } catch { /* egal */ } };
    try { if (localStorage.getItem('minimap') === 'off') { on = false; mm.hidden = true; } } catch { /* egal */ }
    mm.addEventListener('click', toggle);
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.target.closest?.('input, textarea') && $('modal').hidden) toggle(); });
    const old = $('btn-mode').onclick; $('btn-mode').addEventListener('click', () => { mm.hidden = !on || world.getMode() !== 'walk'; setTimeout(() => { mm.hidden = !on || world.getMode() !== 'walk'; }, 50); }); }
  const sb = $('btn-sound'); const paintSound = () => { sb.textContent = audio.isMuted() ? '🔇' : '🔊'; sb.title = audio.isMuted() ? 'Ton an' : 'Ton aus'; }; paintSound();
  sb.addEventListener('click', () => { audio.start(); audio.setMuted(!audio.isMuted()); paintSound(); });
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => audio.start(), { once: true, capture: true });   // Hook für automatische Tests
  world.setDoorStates(state.doors);
  if (state.admin) ui.showAdmin(state, { reload: refresh });

  $('interact').addEventListener('click', () => world.interact());
  // pointerdown statt click: reagiert sofort und auch, während der andere Daumen den Laufknüppel hält (Mehrfingerbedienung)
  for (const [id, fn] of [['act-throw', () => world.throwBall()], ['act-jump', () => world.jump()], ['act-angel', () => world.angel()]]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
  $('btn-mode').addEventListener('click', () => world.setMode(world.getMode() === 'walk' ? 'orbit' : 'walk'));
  const showHelp = () => {
    const h = $('help');
    h.innerHTML = TOUCH
      ? '🚶 Links den Daumen auflegen und ziehen = laufen · rechter Steuerknüppel oder wischen = umschauen · Boden antippen = dorthin gehen · Haus oder Figur antippen'
      : '🚶 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · <kbd>Shift</kbd> rennen · Maus ziehen = umschauen (Klick ins Leere fängt die Maus, <kbd>Esc</kbd> gibt sie frei) · <kbd>E</kbd> oder Klick auf ein Haus = Türchen öffnen · <kbd>Leertaste</kbd> hüpfen · <kbd>F</kbd> Schneeball · <kbd>X</kbd> Schneeengel · <kbd>M</kbd> Karte · <kbd>P</kbd> Foto';
    h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 11000);
  };

  const startMusic = ui.setupMusic(state.config.music);
  $('btn-today').addEventListener('click', () => { const t = todayDoor(); if (t) world.focusDoor(t); else ui.toast('Noch ist kein Türchen offen – bald geht es los! 🎄'); });

  ui.showIntro(state.config, (fresh) => {
    startMusic?.();
    if (fresh) setTimeout(showHelp, 1500);
    const t = todayDoor();
    let saved = null; try { saved = JSON.parse(localStorage.getItem('pos') || 'null'); } catch { /* egal */ }
    if (!fresh && saved && Math.hypot(saved.x, saved.z) < 120 && world.getMode() === 'walk') world.setPlayer(saved.x, saved.z, saved.yaw, saved.pitch);   // Neuladen: dort weitermachen, wo man war
    else if (t) setTimeout(() => world.focusDoor(t, 2.4), fresh ? 300 : 800);
    window.__posReady();
    if (!t && fresh) ui.toast('Die Türchen öffnen sich ab dem 1. Dezember. ❄️', 5000);
    const missed = state.doors.filter((d) => d.unlocked && !d.opened).length;   // verpasste Tage freundlich erwähnen
    if (fresh && missed > 1) setTimeout(() => ui.toast(`🎁 ${missed} Türchen warten noch auf dich – du kannst sie alle nachholen!`, 6000), 4200);
  });
}

boot().catch((e) => {
  console.error(e);
  const l = $('loading');   // freundliche Fehlerseite mit "Nochmal versuchen" statt endlosem Ladekreis
  if (l) { l.classList.remove('done'); l.innerHTML = '<div style="font-size:54px">🦌</div><p style="font-size:20px;color:#f4f1e8">Hoppla – das Dorf ist gerade nicht erreichbar.</p><p>' + (e.status === 0 ? 'Bist du noch im WLAN?' : 'Etwas hat nicht geklappt.') + '</p><button class="primary" onclick="location.reload()">Nochmal versuchen</button>'; }
  else ui.toast('Fehler beim Laden: ' + e.message, 8000);
});
