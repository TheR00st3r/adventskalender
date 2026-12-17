import { showMailbox } from './mail.js';
import { showGreeting, SENDER } from './gruesse.js';
import { showGoldenBook } from './npbook.js';
import { showPostOffice } from './nppost.js';
import { api } from './api.js';
import { createWorld } from './world.js';
import * as ui from './ui.js';
import { createAudio } from './audio.js';
import { loadModels } from './models.js';
import { UNLOCK, signToast, longDate } from './unlocks.js';
import { createAlbum } from './album.js';
import { fmtTime } from './huskyrun.js';
const audio = createAudio();

const $ = (id) => document.getElementById(id);
const TOUCH = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches);
let state, world;

const MONTHS_DAYS = (iso, n, year) => {
  const [y, m, d] = iso.split('-').map(Number);
  const a = Date.UTC(y, m - 1, d), b = Date.UTC(year, 11, n);
  return Math.round((b - a) / 86400000);
};

const raceTime = (s) => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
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

// Freischaltung: Kalendertag vom Server (unlockedUpTo) und die Tage aus config.json → freischaltung (fehlt = Standard)
const unlockArg = () => ({ upTo: state.unlockedUpTo, days: state.config.freischaltung });

// Fortschritt an den Server melden (fürs Adminpanel). Ohne Warten: offline geht höchstens ein Zähler verloren.
const report = (body) => { api.progress(body).catch(() => {}); };
const COUNTED = { squirrel: 'squirrel', heart: 'heart', snowhit: 'snowhit', snowking: 'snowking', angel: 'angel', angels: 'angels', gift: 'gift', cocoa: 'cocoa', mailbox: 'mailbox', 'sled-start': 'sled', fireworks: 'fireworks', igloo: 'igloo', 'snowman-done': 'snowpet', 'curling-end': 'curling', 'carve-done': 'icecarve', 'dosen-end': 'dosenwerfen', 'bake-packed': 'bake', 'bake-gift': 'bakegift', 'train-depart': 'train', 'np-arrive': 'nordpol', 'np-sled': 'nordpol', 'np-bell': 'bell', fish: 'fish', 'skate-start': 'skate', 'cabin-enter': 'cabin', 'books-enter': 'books', 'cabin-sip': 'cabinsip', 'grove-felled': 'felled', 'cafe-sit': 'cafesit', 'crib-visit': 'crib', 'husky-end': 'huskyrun', 'ice-end': 'icerace', 'np-book': 'npbook', 'np-stamp': 'nppost', 'pack-end': 'pack', 'fly-end': 'sleighfly', 'ski-gear': 'ski', 'lift-ride': 'skilift', 'ski-down': 'skirun', 'ski-run': 'slalom', 'ski-trick': 'skitrick', 'ski-route': 'skiroute', 'deerfly-start': 'deerfly', 'lostgift-return': 'lostgift', 'lantern-arrive': 'lantern', 'glocken-win': 'glockenspiel', 'streich-end': 'npstreich', 'greet-read': 'npgruss' };
function track(id, v) {
  if (id === 'star') report({ type: 'star', i: v.i });
  else if (id === 'snowman-step') report({ type: 'snowman', stage: v.stage, name: v.name });
  else if (id === 'race-end') { report({ type: 'event', id: 'race' }); if (v?.rank === 1) report({ type: 'event', id: 'racewin' }); }
  else if (id === 'snowfight-end') { report({ type: 'event', id: 'snowfight' }); if (v?.won) report({ type: 'event', id: 'snowfightwin' }); }
  else if (id === 'ride-end') { if (v) report({ type: 'event', id: 'reindeer' }); }   // nur ganze Runden
  else if (id === 'decor-add') { if (v?.done) report({ type: 'event', id: 'tree' }); }
  else if (COUNTED[id]) report({ type: 'event', id: COUNTED[id], text: id === 'gift' ? v : undefined });
}

// Wurde im Adminpanel zurückgesetzt, vergisst auch dieses Gerät Sterne, Schneemann, Sammelheft und Rekorde
function applyReset(id) {
  try {
    if (!id || localStorage.getItem('progressReset') === id) return;
    for (const k of ['stars', 'snowman', 'album', 'huskyrun', 'icerace', 'cribNews', 'ski', 'lostgift', 'icecarve', 'glockenspiel', 'dosenwerfen', 'race', 'curling', 'snowfight', 'bakery', 'bakery-visit', 'bookshop', 'cafe', 'cabin', 'train', 'grove', 'nordpol', 'bell', 'packing', 'npstamps', 'wishdraft', 'pos', 'npgruss', 'npstreich', 'npslide']) localStorage.removeItem(k); localStorage.setItem('progressReset', id);
  } catch { /* egal */ }
}

async function refresh() {
  const resetId = state.resetId, had = state.mail?.unread || 0;
  state = await api.state(); paintTitle();
  if (state.resetId !== resetId) return location.reload();
  world.setDay(state.today, unlockArg());   // datumsabhängige Dinge der Welt (Freischaltung der Aktivitäten, Nordpol) sofort, ohne Neuladen
  world.setDoorStates(state.doors);
  { const ai = adventInfo(); world.setAdvent(ai.candles); world.setCountdown(ai.days); }
  paintMail(); if ((state.mail?.unread || 0) > had && !state.admin) { news = news ? news + ' ' + MAIL_NEWS : MAIL_NEWS; ui.toast(MAIL_NEWS, 7000); }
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

// Zeile im Intro: welches Türchen heute dran ist
function introToday() {
  const t = todayDoor(), d = t && state.doors.find((x) => x.n === t), [, mo, day] = state.today.split('-').map(Number);
  return d && !d.opened && mo === 12 ? `📅 ${day}. Dezember · Türchen ${t} wartet auf dich` : '';
}

// Datum-abhängige Dinge: Adventskranz-Kerzen (echte Advents-Sonntage) und Countdown bis Heiligabend
function adventInfo() {
  const [y, mo, d] = state.today.split('-').map(Number), today = Date.UTC(y, mo - 1, d), year = state.year;
  const xmas = new Date(Date.UTC(year, 11, 24)), dow = xmas.getUTCDay();                      // 4. Advent = Sonntag vor/auf dem 24.12.
  const fourth = Date.UTC(year, 11, 24 - (dow === 0 ? 0 : dow)), sundays = [0, 1, 2, 3].map((i) => fourth - (3 - i) * 7 * 86400000);
  return { candles: sundays.filter((t) => t <= today).length, days: Math.round((xmas.getTime() - today) / 86400000) };
}
function paintStars(v) { const el = document.getElementById('stars'); el.hidden = v.found === 0; el.textContent = '★'.repeat(v.found) + '☆'.repeat(Math.max(0, v.total - v.found)); el.title = v.found + ' von ' + v.total + ' goldenen Sternen gefunden'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', el.title); }
// ---------- Sammelheft (album.js): Sticker für alles Erlebte; Knopf oben links, Taste J ----------
let album = null, stickerTimer = 0;
const stickerQueue = [];
function paintAlbum() { const el = $('album-chip'); el.hidden = !album; if (!album || stickerTimer) return; el.classList.remove('neu'); el.title = 'Sammelheft (J)'; el.querySelector('i').textContent = '📔'; el.querySelector('span').textContent = album.count() + '/' + album.total; el.style.setProperty('--p', (album.count() / album.total * 100).toFixed(0) + '%'); }
function showAlbum() {
  $('modal-icon').textContent = '📔'; $('modal-day').textContent = 'Sammelheft'; $('modal-title').textContent = 'Winter-Erinnerungen';
  $('modal-body').innerHTML = album.html(); $('modal-body').scrollTop = 0; $('modal').hidden = false;
  stickerQueue.length = 0; clearTimeout(stickerTimer); stickerTimer = 0; paintAlbum();
}
// Ein neuer Sticker lässt den Knopf selbst aufleuchten (er braucht keinen eigenen Platz auf dem Bildschirm)
function nextSticker() {
  if (['race', 'snowfight', 'curling', 'carving', 'chiming', 'dosing', 'bakery', 'train'].some((c) => document.body.classList.contains(c))) { stickerTimer = setTimeout(nextSticker, 2500); return; }   // dort ist der Knopf ausgeblendet: später zeigen
  const q = stickerQueue.shift();
  if (!q) { stickerTimer = 0; paintAlbum(); return; }
  const { s, info } = q, el = $('album-chip');
  el.classList.remove('neu'); void el.offsetWidth; el.classList.add('neu');
  el.title = 'Neuer Sticker: ' + s.title + (info.page ? ' – Seite voll: ' + info.page : '');
  el.querySelector('i').textContent = s.emoji; el.querySelector('span').textContent = (info.count === info.total ? 'Heft voll! ❤️ ' : info.page ? 'Seite voll! ' : 'Neu! ') + info.count + '/' + info.total;
  if (info.page || info.count === info.total) { ui.confetti(); ui.chime(); } else audio.pop();
  stickerTimer = setTimeout(nextSticker, 3200);
}
function newSticker(s, info) { stickerQueue.push({ s, info }); if (!stickerTimer) stickerTimer = setTimeout(nextSticker, 250); }
const openMail = () => showMailbox({ admin: state.admin, greetings: world.greetCount(), special: state.config.special, onSent: () => { onThing('mailbox'); world.npAct('loadLetters'); }, onRead: () => { state.mail = { unread: 0 }; world.setMail(0); } });
const openPost = () => showPostOffice({ count: (n) => world.npAct('letters', n), onWrite: openMail, onStamp: () => { world.npAct('stamp'); onThing('np-stamp'); } });
const MAIL_NEWS = '💌 Im Briefkasten liegt Post vom Weihnachtsmann!';
const paintMail = () => world?.setMail(state.admin ? 0 : state.mail?.unread || 0);
let news = '';   // zuletzt gemeldete Freischaltung (die Mitternachtsprüfung hängt sie an „neues Türchen“ an)
function onThing(id, v) {
  track(id, v);
  album?.note(id, v);
  if (id === 'advent') ui.toast(v ? 'Der Adventskranz brennt mit ' + v + ' Kerze' + (v > 1 ? 'n' : '') + ' 🕯️ – jeden Advents-Sonntag kommt eine dazu.' : 'Noch brennt keine Kerze – am 1. Advent geht es los. 🕯️', 6000);
  else if (id === 'sign') ui.toast(v > 0 ? 'Noch ' + v + ' Tag' + (v === 1 ? '' : 'e') + ' bis Heiligabend. 🎄' : 'Heute ist Heiligabend! 🎅', 5000);
  else if (id === 'snowking') { ui.confetti(); ui.toast((state.config.special && state.config.special.snowKingMessage) || '7 Treffer! Du bist Schneeball-Champion ❄️👑', 6000); }
  else if (id === 'angels') { ui.chime(); ui.toast('Drei Schneeengel – ein himmlischer Chor! 👼✨', 6000); }
  else if (id === 'heart') { ui.chime(); ui.toast((v && v.message) || 'Dieses Herz am Himmel leuchtet jeden Abend – nur für dich. ❤️', 8000); }
  else if (id === 'moon') ui.toast('🌙 Heute: ' + v + '. Der Mond zwinkert dir zu.', 4500);
  else if (id === 'blizzard') ui.toast(v ? '❄️ Ein Schneesturm zieht auf – halt dich warm!' : '✨ Der Sturm legt sich.', 4000);
  else if (id === 'fireworks') ui.toast('🎆 Frohes Fest!', 3000);
  else if (id === 'igloo') ui.toast('Wie gemütlich! 🏠 Kakao, Plätzchen, ein Mini-Tannenbaum – und ein Hase schläft tief und fest. 🐰 Zum Rausgehen einfach loslaufen.', 9000);
  else if (id === 'sauna') ui.toast('🧖 Puh, ist das warm hier! Gleich beschlägt alles … Mit 🪣 Aufguss wird es noch heißer. Zum Abkühlen einfach wieder rausgehen.', 7000);
  else if (id === 'sauna-aufguss') ui.toast(['💦 Zischhh! Der Dampf steigt auf.', '💦 Noch ein Aufguss – jetzt wird es richtig heiß!', '🥵 Puh! Zeit für eine Abkühlung im Schnee?'][Math.min(v?.n || 1, 3) - 1], 3500);
  else if (id === 'snowman-ready') { ui.confetti(); ui.toast('Fertig! ⛄ Er heißt ' + v + ' und freut sich riesig.', 6000); }
  else if (id === 'snowman-done') ui.toast(v + ' strahlt dich an. ⛄', 3500);
  else if (id === 'star') { paintStars(v); ui.chime(); ui.toast('⭐ Goldener Stern ' + v.found + ' von ' + v.total + ' gefunden!', 4500); }
  else if (id === 'allstars') { ui.confetti(); ui.toast((v && v.starsMessage) || '🌟 Alle sieben goldenen Sterne gefunden! Du bist der beste Sternensucher der Welt. ❤️', 10000); }
  else if (id === 'cocoa') ui.toast('☕ Eine heiße Schokolade mit Sahne – Prost! Jetzt ist dir wieder warm.', 5000);
  else if (id === 'gluehwein') {   // die ersten Becher sind harmlos, danach merkt man es immer mehr (drunk.js); der siebte endet im Blackout
    const lines = ['🍷 Ein Becher Glühwein – das wärmt bis in die Zehen. Prost!', '🍷 Noch einer? Na gut, es ist ja Advent.', '🥴 Hoppla – hat der Boden gerade gewackelt?', '🥴 Zwei Weihnachtsbäume! Wie schön. Moment … war da nicht nur einer?', '🥴 Du erzählst dem Kessel, wie lieb du ihn hast. Er schweigt gerührt.', '🥴 Das Dorf fährt Karussell – und keiner hat eine Fahrkarte. Vielleicht reicht es jetzt?'];
    if (!v.blackout) ui.toast(lines[Math.min(v.cups, lines.length) - 1], 5000);
  }
  else if (id === 'glueh-aufgewacht') ui.toast('😴 Ausgeschlafen! Jemand hat dir eine Decke umgelegt und Tee hingestellt. Der Kopf ist wieder klar.', 7000);
  else if (id === 'glueh-hicks') { if ($('toast').hidden) ui.toast(['*Hicks!* 🫧', '*Hicks!* Wer dreht denn hier am Dorf?', '*Hicks!* Die Laternen tanzen heute aber schön.', '*Hicks!* Immer schön der Nase nach … welche der beiden?'][Math.random() * 4 | 0], 2500); }
  else if (id === 'glueh-nuechtern') ui.toast('😌 Der Kopf ist wieder klar. Das Dorf steht still – wie es sich gehört.', 4000);
  else if (id === 'lostgift-take') ui.toast('🎁 Jemand hat ein Geschenk verloren! Am Anhänger steht: „Gehört ' + v.name + '“ – wird sicher gleich abgeholt!', 6500);
  else if (id === 'lostgift-return') { ui.chime(); if (v.n === 1) ui.confetti(); ui.toast('💝 ' + v.name + ' hat das Geschenk wieder' + (v.n > 1 ? ' – schon ' + v.n + ' zurückgebracht!' : '. Was für eine Freude!'), 5000); }
  else if (id === 'gift') { ui.confetti(); ui.chime(); ui.toast('🎁 ' + v, 9000); }
  else if (id === 'pet') {   // Rentier streicheln: Komet und Tänzer, beim 5. Mal insgesamt eine Sondermeldung
    const n = v.name, lines = [n + ' grunzt zufrieden und stupst dich mit der Nase an. 🦌', 'Weiches Winterfell! ' + n + ' nickt dir dankbar zu. 🦌', n + ' schnaubt wohlig und schließt kurz die Augen. 😌', 'Die Glöckchen am Geschirr bimmeln leise mit – ' + n + ' genießt die Streicheleinheit. 🔔'];
    if (v.total === 5) { ui.confetti(); ui.toast('Fünfmal gestreichelt! Komet und Tänzer halten dich ab jetzt für ihren besten Freund. ❤️🦌', 8000); }
    else ui.toast(lines[v.total % lines.length], 3500);
  }
  else if (id === 'deer-mug') ui.toast('☕ Eine Tasse heißer Punsch zum Mitnehmen – ganz ohne Schwips, die ist für ein Rentier. Geh zu einem und ' + (TOUCH ? 'drück den Knopf.' : 'drück E.') + ' 🦌', 6500);
  else if (id === 'deer-mug-back') ui.toast('☕ Tasse zurückgegeben.', 2500);
  else if (id === 'deer-drink') ui.toast('🦌 ' + v.name + ' schlürft den Punsch … und fängt an zu glitzern! ✨', 3500);
  else if (id === 'deerfly-drunk') ui.toast('🥴 Mit Schwips wird nicht geflogen – das Rentier wartet, bis du wieder klar bist.', 5000);
  else if (id === 'deerfly-start') ui.toast((TOUCH ? '🦌 Festhalten! Knüppel = lenken und Tempo · ⬆️⬇️ = steigen/sinken · 🎁 = Geschenk abwerfen · 🛬 = landen · wischen = umschauen.' : '🦌 Festhalten! W/S Tempo · A/D lenken · Leertaste steigen · Shift sinken · E Geschenk abwerfen · Esc oder L landen · Maus = umschauen.'), 8000);
  else if (id === 'deerfly-end') ui.toast('🛬 Sanft gelandet' + (v.gifts ? ' – ' + v.gifts + ' Geschenk' + (v.gifts === 1 ? '' : 'e') + ' verteilt' : '') + '! ' + v.name + ' fliegt zurück an seinen Platz.', 5500);
  else if (id === 'deerfly-edge') ui.toast('❄️ Dahinter wird es zu kalt – das Rentier dreht von selbst um.', 3500);
  else if (id === 'herd-pet') { if (v.n === 1) ui.toast(v.calf ? '🦌 Ganz weiches Fell – das Kalb schnuppert neugierig an deiner Hand.' : '🦌 Das wilde Rentier lässt sich streicheln. Wer leise kommt, ist willkommen.', 4500); }
  else if (id === 'lantern-soon') ui.toast(v.auto ? '🏮 Gleich zieht der Laternenumzug ' + (v.dest === 'krippe' ? 'zur Krippe' : 'zum Weihnachtsmarkt') + ' – Treffpunkt am Laternenständer beim Dorfplatz.' : '🏮 Alle holen ihre Laternen – gleich geht es los! Nimm dir auch eine.', v.auto ? 7000 : 4500);
  else if (id === 'lantern-start') ui.toast('🏮 Der Laternenumzug zieht ' + (v.dest === 'krippe' ? 'zur Krippe' : 'zum Weihnachtsmarkt') + ' los!', 3500);
  else if (id === 'lantern-take') ui.toast('🏮 Du hast deine Laterne! Lauf einfach in der Reihe mit' + (TOUCH ? ' – 🎵 = mitsingen.' : ' – L oder 🎵 = mitsingen.'), 5500);
  else if (id === 'lantern-hang') ui.toast('🏮 Laterne zurückgehängt.', 2500);
  else if (id === 'lantern-sing') { ui.chime(); ui.toast('🎶 Du singst mit – wie schön!', 3000); }
  else if (id === 'lantern-arrive') { ui.chime(); ui.confetti(); ui.toast(v.dest === 'krippe' ? '🏮✨ Angekommen! Alle Laternen leuchten vor der Krippe.' : '🏮✨ Angekommen! Der ganze Weihnachtsmarkt leuchtet.', 5500); }
  else if (id === 'lantern-home') { if (v.had) ui.toast('🏮 Wieder daheim. Die Laternen sind aus – bis zum nächsten Umzug!', 4500); }
  else if (id === 'sled-start') ui.toast('🛷 Festhalten! Mit A/D lenken.', 3000);
  else if (id === 'sled-end') ui.toast('Das war wild! 🎿 Nochmal? Der Schlitten steht oben am Hügel.', 5000);
  else if (id === 'skate-start') { $('act-flip').hidden = false; ui.toast(TOUCH ? '⛸️ Schlittschuhe an! Joystick = abstoßen, umschauen = lenken, 👼 = Pirouette, 🤸 = Rückwärtssalto. Ausziehen an der Bank.' : '⛸️ Schlittschuhe an! W = abstoßen, S = bremsen, Maus = lenken, Leertaste = Sprung, X = Pirouette, Q = Rückwärtssalto. E an der Bank oder Esc = ausziehen.', 7000); }
  else if (id === 'skate-end') { $('act-flip').hidden = true; ui.toast('Schön war\'s! ⛸️ Die Schlittschuhe liegen wieder auf der Bank.', 4000); }
  else if (id === 'carve-start') ui.toast(TOUCH ? '🧊 Motiv antippen, dann die leuchtenden Stellen antippen · ✕ = aufhören.' : '🧊 Klick oder 1–6 = Motiv · Klick, E oder Leertaste = Schlag · Esc = aufhören.', 3500);
  else if (id === 'carve-done') { ui.chime(); ui.confetti(); ui.toast(v.emoji + ' ' + v.done + ' aus Eis ist fertig und bleibt am Teich stehen!', 4000); }
  else if (id === 'glocken-win') ui.chime();
  else if (id === 'dosen-win') ui.confetti();
  else if (id === 'carve-quit') ui.toast('🧊 Pause an der Schnitzecke.', 2500);
  else if (id === 'curling-start') ui.toast((TOUCH ? '🥌 Wischen = zielen · Knopf halten = Kraft, loslassen = werfen.' : '🥌 Maus oder A/D = zielen · E halten = Kraft, loslassen = werfen · B = beenden.') + (v.wins ? ' Deine Siege: ' + v.wins + ', bestes Spiel: ' + v.best + (v.best === 1 ? ' Punkt.' : ' Punkte.') : ''), 5000);
  else if (id === 'curling-end') {
    const P = v.points + (v.points === 1 ? ' Punkt' : ' Punkte'), sum = ' (Siege: ' + v.record.wins + ' von ' + v.record.games + ' Spielen)';
    if (v.winner === 'you') { ui.chime(); ui.confetti(); ui.toast('🏆 Gewonnen mit ' + P + '! Herr Eisbein zieht den Zylinder.' + sum, 7000); }
    else ui.toast(v.winner === 'cpu' ? '⛄ Herr Eisbein gewinnt mit ' + P + '. Revanche?' + sum : '🥌 Unentschieden – kein Stock im Spiel.' + sum, 7000);
  }
  else if (id === 'snowfight-start') ui.toast((TOUCH ? '❄️ Kind antippen oder ❄️ drücken = werfen · Mauern geben Deckung, Bogenwürfen weichst du aus.' : '❄️ F, E oder Klick = werfen · Mauern geben Deckung, Bogenwürfen weichst du aus · B oder ✕ Verlassen = beenden.') + (v.best ? ' Dein Rekord: ' + v.best + ' Treffer.' : ''), 4500);
  else if (id === 'snowfight-end') {
    const sum = v.isBest && v.hits ? ' Neuer Rekord!' : ' (Rekord: ' + v.record.best + ')';
    if (v.won) { ui.chime(); ui.confetti(); ui.toast('🏆 Durchgehalten! ' + v.hits + ' Treffer.' + sum, 7000); }
    else ui.toast('🥶 Durchgefroren! ' + v.hits + ' Treffer.' + sum + ' Revanche?' + (TOUCH ? '' : ' E = nochmal, B = verlassen.'), 7000);
  }
  else if (id === 'snowfight-quit') ui.toast('❄️ Schneeballschlacht beendet. Die Kinder trinken jetzt Kakao.', 3000);
  else if (id === 'bakery-enter') ui.toast(v.first ? '🍪 Willkommen in der Backstube! Am Arbeitstisch in der Mitte geht es los: Teig ausrollen, ausstechen, backen, verzieren, einpacken.' : '🍪 Schön warm hier drinnen!' + (v.bag ? ' Im Beutel warten noch ' + v.bag + ' Plätzchen.' : ''), v.first ? 7000 : 3000);
  else if (id === 'bake-hint') ui.toast(v, 3500);
  else if (id === 'bake-step') { if (v === 'cut') ui.toast('🪵 Schön glatt ausgerollt! Jetzt Formen wählen und ausstechen.', 3500); else if (v === 'tray') ui.toast('🍪 Alles auf dem Blech – ab damit in den Ofen (links hinten)!', 4000); else if (v === 'bake') ui.toast('🔥 Ofen zu! Behalte die Farbe im Blick – im goldenen Bereich herausnehmen.', 4500); else if (v === 'pack') ui.toast('🎨 Alle verziert! Jetzt einpacken.', 3000); }
  else if (id === 'bake-golden') ui.toast('✨ Ding! Die Plätzchen sind goldbraun – jetzt herausnehmen!', 3500);
  else if (id === 'bake-burning') ui.toast('💨 Oje, es riecht angebrannt!', 3000);
  else if (id === 'bake-out') ui.toast(v.grade === 'golden' ? '✨ Goldbraun und knusprig – perfekt gebacken! Ab zum Verziertisch.' : v.grade === 'burnt' ? '🔥 Hoppla, die sind ziemlich dunkel geworden … Mit Guss sieht man das kaum! 😅' : '🍪 Noch etwas blass – aber essbar! Ab zum Verziertisch.', 5000);
  else if (id === 'bake-packed') { ui.chime(); if (v.batches === 1) ui.confetti(); ui.toast('🎁 ' + v.n + ' Plätzchen im Geschenkbeutel (insgesamt ' + v.bag + '). Verschenk sie draußen an die Dorfbewohner – einfach hingehen!', 6500); }
  else if (id === 'bake-gift') { if (v.given === 1 || v.given % 10 === 0) { ui.chime(); ui.confetti(); } ui.toast('🍪 ' + v.name + ' freut sich! ' + (v.left ? 'Noch ' + v.left + ' im Beutel' : 'Der Beutel ist leer – ab in die Backstube!') + ' · ' + v.given + ' verschenkt', 4000); }
  else if (id === 'curling-quit') ui.toast('🥌 Spiel beendet. Die Stöcke liegen wieder im Gestell.', 3000);
  else if (id === 'backflip') { if (v === 1) { ui.chime(); ui.toast('🤸 Rückwärtssalto – gestanden! Wahnsinn!', 4000); } else if (v === 5) { ui.confetti(); ui.toast('Fünf Saltos! 🏆 Die Jury zückt überall die 10,0.', 5000); } else ui.toast(['🤸 Sauber gelandet!', '🤸 Noch einer!', '🤸 Die Zuschauer jubeln!', '🤸 Wie ein Profi!'][v % 4], 2000); }
  else if (id === 'fish-start') ui.toast(TOUCH ? '🎣 Angel ausgeworfen … warte, bis der Schwimmer zappelt, dann schnell den Knopf drücken!' : '🎣 Angel ausgeworfen … warte, bis der Schwimmer zappelt, dann schnell E! (Loslaufen = Angel weglegen)', 6000);
  else if (id === 'fish-bite') ui.toast('❗ Es zappelt! Schnell einholen!', 1700);
  else if (id === 'fish-miss') ui.toast('Weg ist er … war bestimmt eh nur ein Schuh. 🎣', 3000);
  else if (id === 'fish-nothing') ui.toast('Nichts dran. Nicht mal ein Schuh. 🎣', 3000);
  else if (id === 'fish-skates') ui.toast('Mit Schlittschuhen an den Füßen angelt es sich schlecht. Erst an der Bank ausziehen! ⛸️', 4500);
  else if (id === 'fish') { ui.toast((v.emoji || '❓') + ' ' + v.text + (v.n === 5 ? ' Fünf Fänge – und kein einziger Fisch. Der Teich ist wohl eher ein Schuhgeschäft.' : ''), v.n === 5 ? 8000 : 5000); if (v.n === 5) ui.chime(); }
  else if (id === 'ride-start') ui.toast(TOUCH ? '🦌 Los geht\'s – einmal rund ums Dorf! Lehn dich zurück und schau dich um.' : '🦌 Los geht\'s – einmal rund ums Dorf! Maus = umschauen, E oder Esc = aussteigen.', 6000);
  else if (id === 'ride-end') ui.toast(v ? 'Danke fürs Mitfahren! 🦌✨ Die Rentiere freuen sich schon auf die nächste Runde.' : 'Ausgestiegen. 🦌 Der Schlitten fährt allein zur Haltestelle zurück.', 5000);
  else if (id === 'snowmobile-start') ui.toast(TOUCH ? '🏍️ Brumm! Joystick = Gas und Lenken. Absteigen mit dem Knopf; an der Startlinie startet er ein Rennen. Mit Schwung über die Schneewellen springst du!' : '🏍️ Brumm! W = Gas, S = Bremse/rückwärts, A/D = lenken, Shift = Turbo, E oder Esc = absteigen. An der Startlinie im Westen startet E ein Rennen. Mit Schwung über die Schneewellen im Umland – je schneller, desto weiter fliegst du!', 7000);
  else if (id === 'race-start') ui.toast((TOUCH ? '🏁 Joystick = Gas und Lenken. ' : '🏁 W Gas · S Bremse · A/D lenken · Shift Turbo · Esc oder ✕ Verlassen = abbrechen. ') + 'Zwei Runden, durch jedes Tor – ausgelassene geben +3 s.' + (v.best ? ' Dein Rekord: ' + raceTime(v.best) + '.' : ''), 3600);   // nur während des Countdowns (Los nach 3,6 s) sichtbar, danach freie Sicht auf Startbogen und Strecke
  else if (id === 'race-lap') ui.toast('🏁 Runde ' + v.lap + ' geschafft: ' + raceTime(v.time), 3000);
  else if (id === 'race-miss') ui.toast('🚩 Tor ' + v.n + ' ausgelassen! Zeitstrafe insgesamt: +' + v.pen + ' s', 3500);
  else if (id === 'race-end') {
    const sum = ' ' + raceTime(v.total) + (v.pen ? ' (mit +' + v.pen * 3 + ' s Strafe)' : '') + (v.isBest ? ' – neuer Rekord!' : ' · Rekord ' + raceTime(v.record.best));
    if (v.rank === 1) { ui.chime(); ui.confetti(); ui.toast('🏆 Gewonnen!' + sum, 8000); }
    else ui.toast('🏁 Platz ' + v.rank + ' von 3.' + sum + ' Sieger: ' + v.winner + '. Revanche?' + (TOUCH ? '' : ' E = nochmal, Esc = verlassen.'), 8000);
  }
  else if (id === 'ski-gear') ui.toast((v.kind === 'board' ? '🏂 Brett angeschnallt! ' : '⛷️ Ski angeschnallt! ') + (TOUCH ? 'Knüppel quer = lenken, vor = Hocke, zurück = bremsen · 💨 halten = schneller · ⤴️ = springen · rechter Knüppel = umschauen. Lift: an die gelbe Linie, Knopf drücken.' : 'A/D lenken · W Hocke (schneller, in der Ebene anschieben) · Shift halten = noch schneller · S bremsen · Leertaste springen · Maus umschauen · E am Lift = einsteigen · Esc = abschnallen.'), 7500);
  else if (id === 'ski-off') ui.toast('Ausrüstung abgegeben. 🎿 Sie wartet am Verleih auf dich.', 3500);
  else if (id === 'ski-leave') ui.toast('🎿 Ski und Brett bleiben am Hang – sie stehen wieder im Verleih.', 4000);
  else if (id === 'lift-ride') { if (!v.kind && v.dir === 'up') ui.toast('🚡 Auch zu Fuß darfst du mitfahren – oben hast du einen herrlichen Blick.', 4000); }
  else if (id === 'ski-run') {
    const sum = ' ' + raceTime(v.total) + (v.pen ? ' (mit +' + v.pen + ' s Strafe)' : '') + (v.isBest ? ' – neuer Rekord!' : ' · Rekord ' + raceTime(v.best));
    if (!v.missed) { ui.chime(); if (v.isBest) ui.confetti(); ui.toast('🏁 Alle Tore!' + sum, 7000); } else ui.toast('🏁 Im Ziel: ' + v.ok + ' von 10 Toren.' + sum, 7000);
  }
  else if (id === 'sm-air') { if (v.t > 0.9) ui.toast('🏍️ Hui! ' + v.t.toFixed(1).replace('.', ',') + ' s in der Luft, ' + Math.round(v.dist) + ' m weit!', 2600); }
  else if (id === 'ski-trick') ui.toast('🤸 ' + v.name + ' – ' + v.pts + ' Punkte!', 3000);
  else if (id === 'ski-route') { ui.chime(); if (v.isBest) ui.confetti(); ui.toast((v.way === 'kamm' ? '🏔️ Über den ganzen Kamm: ' : '⛰️ Einmal um den Berg: ') + raceTime(v.time) + (v.isBest ? ' – neuer Rekord!' : ' · Rekord ' + raceTime(v.best)), 7000); }
  else if (id === 'ski-air') { if (v.t > 1.0) ui.toast('✈️ Was für ein Sprung! ' + v.t.toFixed(1).replace('.', ',') + ' s in der Luft.', 3000); }
  // Après-Ski-Hütte „Gipfelgaudi“ (apreski.js)
  else if (id === 'apres-arrive') ui.toast('🎉 Willkommen auf der Gipfelgaudi! Toni spielt ' + v.style + '. Tanz mit, bestell einen Kakao oder starte eine Schunkelrunde.', 6000);
  else if (id === 'apres-drink') ui.toast(v.kind === 'kakao' ? '☕ Kakao mit Sahnehaube – mmh, wärmt bis in die Skischuhe!' + (v.n > 2 ? ' (schon ' + v.n + ' Becher 😄)' : '') : '🍹 Kinderpunsch mit Zimt und Orange – ganz ohne Schwips. Prost!', 4500);
  else if (id === 'apres-wish') ui.toast(v.icon + ' Toni spielt jetzt: ' + v.name, 4500);
  else if (id === 'apres-applaus') ui.toast('👏 Bravo! Toni verbeugt sich.', 2500);
  else if (id === 'apres-schunkel-start') ui.toast('🍻 Schunkelrunde! Alle haken sich ein und wiegen sich im Walzertakt.', 4000);
  else if (id === 'apres-schunkel') { ui.chime(); ui.toast('🍻 Was für eine Schunkelrunde – die ganze Hütte klatscht!', 4500); }
  else if (id === 'apres-game-start') ui.toast('💃 Mittanzen! Toni zählt vor – dann ' + (TOUCH ? 'den Knopf' : 'E oder Leertaste') + ' im Takt drücken – immer wenn ein ★ ins Feld läuft (16 Klatscher).', 5000);
  else if (id === 'apres-game') { const r = v.hits >= 15 ? '🏆 Taktgefühl wie ein Profi!' : v.hits >= 12 ? '🎉 Super getanzt!' : v.hits >= 6 ? '🙂 Nicht schlecht – noch eine Runde?' : '😄 Der Takt war wohl woanders. Nochmal?'; if (v.hits >= 12) { ui.chime(); ui.confetti(); } ui.toast(r + ' ' + v.hits + ' von ' + v.of + ' im Takt' + (v.perfect ? ', ' + v.perfect + '× perfekt' : '') + '.', 8000); }
  else if (id === 'race-quit') ui.toast('🏁 Rennen abgebrochen. Du kannst weiterfahren oder absteigen.', 3500);
  else if (id === 'snowmobile-end') ui.toast('Motor aus. 🏍️ Das Schneemobil wartet hier auf dich.', 3500);
  else if (id === 'bully-start') ui.toast(TOUCH ? '🚜 Der Pistenbully brummt! Joystick vor/zurück = fahren, quer = lenken (er dreht auch im Stand). Aussteigen mit dem Knopf. Hinter dir bleibt frischer Kordsamt im Schnee.' : '🚜 Der Pistenbully brummt! W/S = vor/zurück, A/D = lenken (er dreht auch im Stand), Shift = schneller, E oder Esc = aussteigen. Hinter dir bleibt frischer Kordsamt im Schnee.', 7000);
  else if (id === 'bully-end') ui.toast('Motor aus. 🚜 Der Pistenbully wartet hier auf dich.', 3500);
  else if (id === 'pirouette' && v === 3) { ui.chime(); ui.toast('Drei Pirouetten – reif für die Eiskunstlauf-WM! ⛸️✨', 5000); }
  else if (id === 'shootingstar') ui.toast('🌠 Eine Sternschnuppe! Wünsch dir was.', 4500);
  else if (id === 'grove-tool') {   // Tannenwäldchen: Werkzeug genommen / getauscht / zurückgelegt
    if (v.tool === 'axe') ui.toast('🪓 Axt geschultert! Such dir eine schöne Tanne aus: jeder Druck auf ' + (TOUCH ? 'den Knopf' : 'E') + ' ist ein kräftiger Hieb.', 5500);
    else if (v.tool === 'saw') ui.toast('🪚 Handsäge in der Hand! An einer Tanne ' + (TOUCH ? 'den Knopf gedrückt halten oder mehrmals drücken' : 'E gedrückt halten oder mehrmals drücken') + ' – Zug um Zug.', 5500);
    else ui.toast(v.prev === 'axe' ? 'Die Axt steckt wieder im Hackklotz. 🪓' : 'Die Säge hängt wieder am Gestell. 🪚', 3000);
    if (v.tool && v.item) setTimeout(() => ui.toast('(' + v.item + ' bringt ein Wichtel zurück auf den Schmucktisch.)', 3000), 3200);
  }
  else if (id === 'grove-notool') ui.toast('🌲 Mit bloßen Händen? Hol dir erst am Hackklotz eine Axt 🪓 oder eine Handsäge 🪚!', 5000);
  else if (id === 'grove-small') ui.toast('🌱 Die ist noch zu klein – lass sie noch ein bisschen wachsen.', 3500);
  else if (id === 'grove-start') { if (!v.hp) ui.toast(v.tool === 'axe' ? '🪓 Ausholen … und zuschlagen! Fünf Hiebe braucht es. (Loslaufen = Pause)' : '🪚 Säge ansetzen … ' + (TOUCH ? 'Knopf halten' : 'E halten') + ', bis der Baum kippt. (Loslaufen = Pause)', 4000); }
  else if (id === 'grove-felled') {
    ui.chime();
    if (v.full) ui.toast((v.tool === 'axe' ? 'Baaaum fällt! 🌲💨 ' : 'Sauber gesägt! 🪚🌲 ') + 'Aber der Dorfplatz ist voll – fünf Bäume sind genug, sonst wird es um den großen Baum zu eng. Diesen machen wir zu Brennholz fürs Lagerfeuer. 🪵', 8000);
    else ui.toast(v.tool === 'axe' ? 'Baaaum fällt! 🌲💨 Fünf saubere Hiebe – ein echter Holzfäller! Jetzt kannst du ihn mitnehmen.' : 'Sauber gesägt! 🪚🌲 Ein gerader Schnitt wie vom Förster persönlich. Jetzt kannst du ihn mitnehmen.', 6000);
  }
  else if (id === 'grove-taken') {
    if (v.n === 1 || v.placed === 5) ui.confetti();
    ui.toast(v.placed === 5 ? '🎄🎄🎄🎄🎄 Fünf Bäume – jetzt ist der Dorfplatz voll! Weitere Bäume kannst du fällen, sie werden zu Brennholz. Jetzt aber: schmücken!'
      : '🎄 Dein Baum steht jetzt auf dem Dorfplatz – noch ganz nackig! Am Tisch daneben liegt Christbaumschmuck: nimm dir etwas und häng es an. ' + (v.n === 1 ? 'Dein allererster selbst geschlagener Weihnachtsbaum!' : '(' + v.placed + ' von 5 Plätzen belegt)') + (v.back === 'axe' ? ' Die Axt steckt wieder im Hackklotz. 🪓' : v.back === 'saw' ? ' Die Säge hängt wieder am Gestell. 🪚' : ''), 8000);
  }
  else if (id === 'grove-wood') ui.toast('🪵 Der Dorfplatz ist voll – fünf Bäume sind genug! Dieser Baum wird Brennholz fürs Lagerfeuer (schau mal auf den Holzstapel). Im Wäldchen wächst alles nach.', 6500);
  else if (id === 'decor-take') ui.toast(v.em + ' ' + v.name + ' in der Hand – jetzt an einem Baum ' + (TOUCH ? 'den Knopf drücken' : 'E drücken') + '.' + (v.tool ? (v.tool === 'axe' ? ' (Die Axt' : ' (Die Säge') + ' bringt ein Wichtel zum Hackklotz zurück.)' : ''), 4000);
  else if (id === 'decor-back') ui.toast(v.em + ' ' + v.name + ' liegt wieder auf dem Tisch.', 2500);
  else if (id === 'decor-hint') ui.toast('🎄 Hol dir erst Schmuck: Auf dem Tisch nebenan liegen Kugeln, Lichterkette, Lametta, Spitze, Zuckerstangen, Lebkuchen … und noch etwas Besonderes.', 5500);
  else if (id === 'decor-add') {
    const T = { balls: '🔴 Kugeln dran! ', lights: '💡 Die Lichterkette leuchtet!', tinsel: '✨ Lametta! „Früher war mehr Lametta“ – heute auch.', top: '🔺 Die Spitze sitzt – jetzt ist es ein richtiger Christbaum!', canes: '🍭 Zuckerstangen zum Naschen! ', ginger: '🍪 Lebkuchenmännchen baumeln im Baum! ' };
    if (v.done) { ui.chime(); ui.confetti(); ui.toast('🌟 Prachtbaum! Alles dran, was der Tisch hergibt.', 6000); }
    else ui.toast((T[v.id] || v.em + ' ' + v.name + ' dran! ') + (v.max > 1 ? (v.n < v.max ? '(' + v.n + '/' + v.max + ' – nochmal drücken für mehr)' : '(' + v.n + '/' + v.max + ' – mehr passen nicht)') : ''), 3500);
  }
  else if (id === 'decor-remove') ui.toast(v.em + ' ' + v.name + ' wieder abgenommen.', 2500);
  else if (id === 'decor-pickle') {
    if (v.first) { ui.chime(); ui.toast('🥒 Die Weihnachtsgurke! Ein Brauch, der als „deutsch“ gilt (hier kennt ihn aber kaum jemand): Eine gläserne Gurke wird gut im Baum versteckt – wer sie am Weihnachtsmorgen zuerst entdeckt, bekommt ein extra Geschenk. Es gibt nur eine einzige!', 11000); }
    else ui.toast('🥒 Gurke versteckt. Pssst! 🤫', 3000);
  }
  else if (id === 'decor-pickle-back') ui.toast('🥒 Gurke zurückgeholt – such ihr ein neues Versteck!', 3500);
  else if (id === 'cafe') ui.toast(v, 4000);
  else if (id === 'crib-visit') ui.toast(v.born ? '✨ Das Kind liegt in der Krippe. Frohe Weihnachten!' : '⭐ Die lebende Krippe wächst: Alle paar Tage kommt etwas dazu – das Wichtigste an Heiligabend.', 6000);
  else if (id === 'crib-new') { news = (news ? news + ' ' : '') + '⭐ ' + v.text; ui.toast(news, 7000); }
  else if (id === 'crib-story') ui.toast('📜 „' + v.text + '“  (' + v.i + '/' + v.of + (v.i < v.of ? ' – nochmal drücken' : v.born ? ' · Lukas 2' : ' · weiter geht es an Heiligabend') + ')', 11000);
  // Husky-Schlitten und Wettrutschen am Nordpol
  else if (id === 'husky-start') { if (v.best) ui.toast('🛷 Dein Rekord: ' + fmtTime(v.best) + ' – schaffst du es schneller?', 3500); }
  else if (id === 'husky-end') { ui.chime(); if (v.record) ui.confetti(); ui.toast('🏁 Alle Tore in ' + fmtTime(v.time) + (v.record ? ' – neuer Rekord! 🏆' : ' · Rekord ' + fmtTime(v.best)), 7000); }
  else if (id === 'husky-quit') ui.toast(v.done ? '🐕 Brav, ihr Huskys! Das Gespann dreht jetzt wieder seine Runde.' : '🐕 Fahrt beendet. Der Schlittenwichtel übernimmt wieder.', 3500);
  else if (id === 'ice-start') ui.toast(TOUCH ? '🐧 Auf den Bauch! Joystick vor = schieben, zur Seite = gegenlenken. Fische geben Schwung.' : '🐧 Auf den Bauch! W = schieben, D = nach innen lenken, A = nach außen. Fische geben Schwung.', 4200);
  else if (id === 'ice-end') { ui.chime(); if (v.rank === 1) ui.confetti(); ui.toast((v.rank === 1 ? '🏆 Gewonnen! Die Pinguine staunen. ' : '🐧 Platz ' + v.rank + ' von 3. Die Pinguine rutschen eben jeden Tag. ') + v.time.toFixed(1) + ' s' + (v.record ? ' – neue Bestzeit!' : '') + (v.fish ? ' · ' + v.fish + ' 🐟' : ''), 7000); }
  else if (id === 'np-book-open') { onThing('np-book'); showGoldenBook({ stickers: album.list(), snowman: world.getProgress().snowman >= 3 ? state.progress?.snowman?.name : null, dedication: state.config.special?.goldenBook || '' }); }
  else if (id === 'np-post-open') openPost();
  else if (id === 'np-stamp') ui.chime();
  else if (id === 'pack-end') { ui.chime(); if (v.stars === 3) ui.confetti(); ui.toast('🎁 Fünf Geschenke verpackt! ' + '⭐'.repeat(v.stars) + ' · ' + fmtTime(v.time) + (v.record ? ' – neue Bestzeit!' : ' · Bestzeit ' + fmtTime(v.best)), 7000); }
  else if (id === 'pack-quit') ui.toast('🎁 Pause am Packtisch. Die Wichtel machen weiter.', 3000);
  else if (id === 'fly-end') { ui.chime(); ui.confetti(); ui.toast('🛷 Was für ein Flug!' + (v.drops ? ' ' + (v.drops === 1 ? 'Ein Päckchen ist' : v.drops + ' Päckchen sind') + ' im Dorf gelandet. 🎁' : ''), 7000); }
  else if (id === 'fly-quit') ui.toast('🛷 Früher gelandet. Der Schlitten steht wieder am Platz.', 3500);
  else if (id === 'np-ice') ui.toast('🧊 Huch, ist das glatt!', 2500);
  else if (id === 'pond-ice') ui.toast('🧊 Huch, ist das glatt! Ohne Schlittschuhe schlitterst du nur herum.' + (v?.skates ? ' Schlittschuhe liegen vorne am Ufer auf der Bank. ⛸️' : ''), 3500);
  else if (id === 'slide-start') { if (v.best) ui.toast('🛝 Dein Rekord: ' + fmtTime(v.best) + ' – schaffst du es schneller?', 3500); }
  else if (id === 'slide-end') { ui.chime(); if (v.record || v.stars === v.of) ui.confetti(); ui.toast('🛝 Juhuu! Unten in ' + fmtTime(v.time) + ' mit ⭐ ' + v.stars + '/' + v.of + (v.record ? ' – neuer Rekord! 🏆' : ' · Rekord ' + fmtTime(v.best)), 7000); }
  else if (id === 'slide-quit') ui.toast('🛝 Abgestiegen. Die Rutsche wartet.', 3000);
  else if (id === 'trixi-end') { if (v.done) ui.chime(); ui.toast(v.done ? '✨ Weich gelandet! Trixi grinst: „Noch eine Runde?“' : '✨ Gelandet.', 3500); }
  else if (id === 'streich-start') ui.toast('🚨 Grantelbarts Streich! Folge dem Pfeil oben – ' + (TOUCH ? 'mit dem Knopf' : 'mit E') + ' sprichst du die Elfen an.', 8000);
  else if (id === 'streich-letter') { if (v.n === v.of) { ui.chime(); ui.toast('📜 Alle ' + v.of + ' verlorenen Zettel gefunden! Aber wo ist der Sack?', 5000); } }
  else if (id === 'streich-end') { ui.chime(); ui.confetti(); ui.toast('🎉 Weihnachten ist gerettet! Der Schlitten kann starten.', 8000); }
  else if (id === 'cafe-sit') ui.toast('🪑 Ein Platz am Fenster. ' + (TOUCH ? 'Knopf = trinken · wischen = umschauen · Joystick = aufstehen.' : 'E = trinken · Maus = umschauen · loslaufen oder Esc = aufstehen.'), 5500);
  else if (id === 'cafe-sip') ui.toast(v.text, 2800);
  else if (id === 'cafe-enter') ui.toast(v.first ? '☕ Willkommen im Café Zimtstern! Am Tresen bei Frau Zimt bestellen, dann am Fensterplatz genießen. Ein Platz am Ofen ist auch noch frei.' : v.drink ? '☕ Schön warm hier! Am Fensterplatz wartet noch dein ' + v.drink + '.' : '☕ Die Türglocke bimmelt. Es duftet nach Zimt!', v.first ? 7000 : 3000);
  else if (id === 'cafe-hint') ui.toast(v, 4500);
  else if (id === 'laden-enter') ui.toast(v.first ? '🎄 Willkommen bei Nussknacker & Stern! Schau ruhig ums Eck und die Stiegen hinauf – der Laden ist größer, als man denkt.' : '🎄 Schön, dass du wieder da bist. Es duftet nach Weihrauch.', 6000);
  else if (id === 'laden-hint') ui.toast(v, 4500);
  else if (id === 'sonnwend') ui.toast(v.text, 6500);   // Sonnwendfeuer (sonnwend.js): Aushang, Holzstoß, am Feuer wärmen
  else if (id === 'laden-bauble') ui.toast('🎄 Eine ' + v.name + ' – Herr Lametta hängt sie für dich an den Baum in der Christbaumstube (' + v.n + ').', 3800);
  else if (id === 'station-enter') ui.toast(v?.id === 'np-station' ? '🎅 Bahnhof Nordpol: warm und gemütlich. Frag den Wichtel am Schalter, wärm dich am Ofen oder warte auf der Bank.' : '🚉 Willkommen im Warteraum! Am Schalter fragen, am Ofen aufwärmen oder auf der Bank auf den Zug warten.', 6000);
  else if (id === 'station-hint') ui.toast(v, 4500);
  else if (id === 'cafe-in-sit') ui.toast('🪑 Ein Platz am Fenster. ' + (v.drink ? (TOUCH ? 'Knopf = trinken · wischen = umschauen · Joystick = aufstehen.' : 'E = trinken · Maus = umschauen · loslaufen oder Esc = aufstehen.') : 'Noch nichts bestellt? Am Tresen hilft Frau Zimt. ' + (TOUCH ? 'Joystick = aufstehen.' : 'Loslaufen oder Esc = aufstehen.')), 5000);
  else if (id === 'cafe-music') ui.toast('🎶 Die Spieluhr spielt „' + v + '“ – das Karussell dreht sich.', 4000);
  else if (id === 'fire-sit') ui.toast('🪵 Ein warmer Platz am Feuer. ' + (TOUCH ? 'Knopf = Hände wärmen · wischen = umschauen · Joystick = aufstehen.' : 'E = Hände wärmen · Maus = umschauen · loslaufen oder Esc = aufstehen.'), 5500);
  else if (id === 'fire-warm') ui.toast(v.text, 2800);
  else if (id === 'bookshop') ui.toast(v, 12000);
  else if (id === 'books-enter') ui.toast(v.first ? '📖 Willkommen in der Eulenfeder! Im Regal stöbern, die Eule fragen und im Sessel am Kamin ein Gedicht lesen.' : '📖 Die Ladenglocke bimmelt. Schön warm hier!', v.first ? 6500 : 2500);
  else if (id === 'books-read') ui.toast(innerWidth < 700 ? v.text : '📖 ' + v.author + ': „' + v.title + '“' + (v.first ? (TOUCH ? ' · Knopf = umblättern · Joystick = aufstehen' : ' · E = umblättern · loslaufen oder Esc = aufstehen') : ''), innerWidth < 700 ? 12000 : 4500);   // auf dem Handy ist die Schrift im Buch klein: das ganze Gedicht als Meldung
  else if (id === 'books-hint' || id === 'books-owl') ui.toast(v, 4500);
  else if (id === 'stall') ui.toast(v.text, 4000);
  else if (id === 'squirrel') { if (v.n === 1) ui.toast('🐿️ Knabber, knabber … die Nuss schmeckt!', 3500); else if (v.n === 3) ui.toast('🐿️ Es kennt dich jetzt und läuft nicht mehr weg.', 4000); }
  else if (id === 'fox') { if (v.n === 1) ui.toast('🦊 Ganz vorsichtig … der Schneefuchs lässt sich streicheln!', 4000); }
  else if (id === 'ways') ui.toast('🧭 ' + v.map((b) => b.name + ' ' + b.dist + ' m').join(' · '), 7000);
  else if (id === 'cabin-enter') ui.toast(v.first ? '🏡 Willkommen zu Hause! Hier darf man einfach bleiben: Holz nachlegen, aufs Sofa kuscheln, Kakao für zwei kochen, die Katze kraulen …' : v.cocoa ? '🏡 Schön, wieder da zu sein. Der Kakao wartet noch. ☕' : '🏡 Schön, wieder da zu sein.', v.first ? 7000 : 3000);
  else if (id === 'cabin-hint') ui.toast(v, 4000);
  else if (id === 'cabin-fire') ui.toast('🔥 Knacks – das neue Scheit fängt sofort Feuer.', 3000);
  else if (id === 'cabin-cocoa') ui.toast('☕☕ Zwei Becher Kakao stehen auf dem Tischchen. Ab aufs Sofa!', 4500);
  else if (id === 'cabin-sit') ui.toast(v.cocoa ? '🛋️ Gemütlich! Mit dem Knopf nimmst du einen Schluck. Loslaufen = aufstehen.' : '🛋️ Gemütlich! Das Feuer knistert. (Am Herd gibt es Kakao.) Loslaufen = aufstehen.', 4500);
  else if (id === 'cabin-sip') ui.toast(v.left ? '☕ Mmmh, warm und schokoladig. ❤️' : '☕ Der letzte Schluck … in der Küche gibt es Nachschub.', 3000);
  else if (id === 'cabin-cat') ui.toast('🐈 ' + v, 3500);
  else if (id === 'cabin-music') ui.toast('🎶 Auf dem Grammophon: „' + v + '“', 4000);
  else if (id === 'mailbox-open') openMail();
  else if (id === 'greet-new') { ui.chime(); ui.toast(SENDER[v.who].arrived, 7000); }
  else if (id === 'greet-read') showGreeting(v.i, state.config.special);
  else if (id === 'greet-all') ui.confetti();
  else if (id === 'mailbox') { ui.chime(); ui.toast('Dein Brief ist unterwegs zum Nordpol. ✉️ Schau morgen wieder in den Briefkasten.', 6000); }
  // Freischaltung der Aktivitäten
  else if (id === 'locked-sign') ui.toast(signToast(v.day), 4500);
  else if (id === 'door-side') ui.toast('🚪 Stell dich vor die Tür von Türchen ' + v + ', dann geht es auf.', 3500);
  else if (id === 'unlocked') { ui.chime(); news = '✨ Neu im Dorf: ' + v.keys.map((k) => UNLOCK[k].emoji + ' ' + UNLOCK[k].name).join(' · ') + '!'; ui.toast(news, 7000); }
  else if (id === 'locked-end') { $('act-flip').hidden = true; ui.toast('⏪ Das gibt es erst wieder ab dem ' + longDate(v.day) + ' – schau dann wieder vorbei!', 5000); }
  // PolarXpress
  else if (id === 'train-wake') { ui.chime(); ui.toast(v.stop === 'nordpol' ? '☀️ Aufwachen! Du bist am Nordpol. 🎅' : '☀️ Aufwachen! Du bist wieder am Dorfbahnhof.', 5000); }
  else if (id === 'train-coming') ui.toast('🚂 Tuuut! Der PolarXpress fährt in den Bahnhof ein …', 3500);
  else if (id === 'train-arrive') ui.toast('🚂 Der PolarXpress ist da! Über die Treppe auf den Bahnsteig, dann an der offenen Tür ' + (TOUCH ? 'den Knopf drücken' : 'E drücken') + ' = einsteigen.' + (v.holes ? ' (Fahrkarte: ' + v.holes + ' von ' + v.word.length + ' Buchstaben)' : ''), 6500);
  else if (id === 'train-board') ui.toast(TOUCH ? '🎫 Willkommen an Bord! Joystick = durch die Wagen gehen, wischen = umschauen. Am Platz 🪑 hinsetzen, im Kakaowagen ☕ bestellen, 📣 pfeifen.' : '🎫 Willkommen an Bord! W A S D = gehen, Maus = umschauen, E = hinsetzen/bestellen, B = Becher abstellen/nehmen, Q = Pfeife, L = mitsingen, K = Fahrkarte, Esc = aussteigen.', v.first ? 9000 : 5000);
  else if (id === 'train-punch') {
    if (v.justDone) { ui.chime(); ui.confetti(); ui.toast('✂️ Knips! „' + v.word + '“ – alle Buchstaben gelocht! Du bist Ehrenfahrgast des PolarXpress. 🚂✨', 9000); }
    else if (v.letter) { ui.chime(); ui.toast('✂️ Knips! Der Schaffner locht ein „' + v.letter + '“ in deine Fahrkarte (' + v.n + ' von ' + v.word.length + ').', 5500); }
    else ui.toast('🚉 Zurück am Dorfbahnhof! Fahrkarte schon voll – „' + v.word + '“. Danke fürs Mitfahren!', 5000);
  }
  else if (id === 'train-stopping' && v.foreign) ui.toast('🎅 Unterwegs zum Nordpol und zurück hält der Zug nicht – aussteigen kannst du am Bahnhof.', 4500);
  else if (id === 'train-stopping') ui.toast(v.soon ? '🛑 Der Zug hält an. Bitte links aussteigen!' : '🛑 Hier geht es nicht (Viadukt, Tunnel oder Bahnhof) – der Zug hält an der nächsten sicheren Stelle.', 4500);
  else if (id === 'train-exit' && v.stop === 'nordpol') ui.toast('❄️ Ausgestiegen am Nordpol! Der Zug wartet am Bahnsteig, bis du heimfahren möchtest.', 4500);
  else if (id === 'train-exit') ui.toast(v.early ? 'Ausgestiegen. 🚂 Der Zug fährt leer zurück zum Bahnhof.' : 'Danke fürs Mitfahren! 🚂 Der Zug wartet noch ein bisschen am Bahnsteig.', 4500);
  else if (id === 'train-choco') { if (v.n === 1) ui.chime(); ui.toast(v.n === 1 ? '☕ Heiße Schokolade! ' + (TOUCH ? 'Mit ☕ einen Schluck trinken.' : 'E = einen Schluck trinken.') : '☕ Mmmh, noch eine!', 4000); }
  else if (id === 'train-empty') ui.toast('☕ Becher leer! An der Theke gibt es Nachschub.', 3000);
  else if (id === 'train-mug-left') setTimeout(() => ui.toast(v?.back ? '☕ Deinen Becher hat der Kakao-Wirt zurückgenommen.' : '☕ Deinen Kakao hast du im Zug auf einen Tisch gestellt – steig wieder ein, solange der Zug wartet, dann steht er noch da.', 4500), 4700);
  else if (id === 'train-song') ui.toast('🎵 Die Fahrgäste stimmen „' + v.title + '“ an – ' + (TOUCH ? '🎵 drücken und mitsingen!' : 'mit L (oder 🎵) mitsingen!'), 5000);
  else if (id === 'train-sing') { if (v.n === 1) ui.chime(); ui.toast('🎶 Alle singen mit dir! „' + v.title + '“ klingt gleich doppelt so schön.', 4000); }
  // Nordpol und Glöckchen
  else if (id === 'np-open') setTimeout(() => ui.toast(/-12-24$/.test(state.today) ? '🎅 Heiligabend! Heute fährt der PolarXpress zum Nordpol – ab zum Bahnhof im Nordwesten!' : '🎅 Der PolarXpress fährt jetzt auch zum Nordpol – ab zum Bahnhof im Nordwesten!', 7000), 1200);
  else if (id === 'np-depart') ui.toast('✨ Nächster Halt: Nordpol! Erst geht es durchs Dorf – im Bergtunnel nimmt der Zug die geheime Abzweigung.', 6000);
  else if (id === 'np-arrive') { ui.chime(); ui.toast(v.bell ? '🎅 Wieder am Nordpol! Schau dich um – der Zug wartet am Bahnsteig.' : '🎅 Willkommen am Nordpol! Steig aus – der Weihnachtsmann wartet am rot-weißen Pfahl auf dem Platz.', 7000); }
  else if (id === 'np-sled') { ui.chime(); ui.toast(v.first ? '❄️ Nanu – dieser Tunnel führt ja zum Nordpol! Fahr bis zur Siedlung, ' + (v.bell ? 'der Weihnachtsmann sitzt in der Werkstatt auf seinem Thron' : 'der Weihnachtsmann wartet am rot-weißen Pfahl') + '. Heim geht es durch den Berg, wie du gekommen bist.' : '❄️ Wieder am Nordpol – auf dem geheimen Weg! Heim geht es durch den Berg, wie du gekommen bist.', 8000); }
  else if (id === 'np-santa') ui.toast(TOUCH ? '🎅 Hör gut zu! ▶ = weiter.' : '🎅 Hör gut zu! E = weiter, Esc = vorspulen.', 4000);
  else if (id === 'np-bell') { ui.chime(); ui.confetti(); }
  else if (id === 'np-takeoff') ui.toast('🛷 Der Weihnachtsmann startet! Schau nach oben!', 5000);
  else if (id === 'np-pole') ui.toast('🧭 Brrr! Du stehst genau auf dem Nordpol – von hier aus geht jeder Weg nach Süden.', 5000);
  else if (id === 'np-animal') { if (v.n === 1) ui.toast({ bear: '🐻‍❄️ ' + v.name + ' lässt sich tatsächlich streicheln – ganz weiches Fell!', walrus: '🦭 ' + v.name + ' genießt jede Streicheleinheit.', penguin: '🐧 ' + v.name + ' ist ganz entzückt!', husky: '🐕 ' + v.name + ' freut sich riesig!' }[v.kind], 3500); }
  else if (id === 'np-deer') ui.toast('🦌 Das Rentier schnaubt zufrieden. Gleich muss es den Schlitten ziehen!', 3000);
  else if (id === 'np-home') ui.toast('🏠 Zurück im Dorf!' + (v.bell ? ' Läute dein Glöckchen mit 🔔' + (TOUCH ? '' : ' oder G') + ' – mal sehen, wer es hört.' : ''), 7000);
  else if (id === 'bell-ring' && v.n === 1 && !v.pole) ui.toast('🔔 Kling, kling! Wer in der Nähe ist, hört es – und vielleicht hört es noch jemand ganz weit oben …', 6000);
  else if (id === 'train-whistle' && v === 1) ui.toast('📣 Tuuuut! Der Lokführer winkt dir zu.', 3000);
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
    ? ['Links der Joystick, rechts wischen zum Umschauen.', 'Mit 📅 siehst du alle Türchen auf einen Blick.', 'Es gibt sieben goldene Sterne im Dorf zu finden.', 'Manchmal fliegt der Weihnachtsmann über das Dorf.', 'Im Westen wartet ein Schneemobil-Rennen gegen Schneemann und Wichtel.']
    : ['W A S D zum Laufen, Maus zum Umschauen (Klick aktiviert die Maus, Esc gibt sie frei).', 'Mit T siehst du alle Türchen auf einen Blick.', 'Es gibt sieben goldene Sterne im Dorf zu finden.', 'Manchmal fliegt der Weihnachtsmann über das Dorf.', 'Im Westen wartet ein Schneemobil-Rennen gegen Schneemann und Wichtel.'];
  if (tipEl) tipEl.textContent = '💡 ' + TIPS[Math.floor(Math.random() * TIPS.length)];
  progress(0.05);
  await loadModels(['owl', 'villager', 'reindeer', 'snowman', 'rabbit', 'bird', 'sleigh', 'houseroof', 'snowmobile', 'pistenbully', 'ridesleigh', 'catch', 'tools', 'decor', 'skates', 'bakery', 'blockhaus', 'fox', 'squirrel', 'ox', 'donkey', 'sheep', 'baby', 'maria', 'josef', 'shepherd', 'shepherdess', 'angel', 'griesgram', 'funpark'], (d, n) => progress(0.05 + 0.55 * d / n));
  progress(0.62); await frame(); await frame();
  // Hinweise für Dorfbewohner (Sprechblasen): heutiges Türchen und was heute im Dorf neu aufgemacht hat; auch für Tests erreichbar (window.__advent.hints)
  const hintsNow = () => {
    const t = todayDoor(); const d = t && state.doors.find((x) => x.n === t), out = d && !d.opened ? [`Psst … hinter Türchen ${t} wartet heute etwas auf dich!`] : [];
    const u = world?.unlocks?.(), [, mo, dd] = state.today.split('-').map(Number); if (u && mo === 12 && dd === u.upTo) for (const k in u.days) if (u.days[k] === u.upTo && UNLOCK[k].hint) out.push(UNLOCK[k].hint);   // was heute neu aufgemacht hat
    const crib = world?.cribToday?.(); if (crib && mo === 12 && dd === u.upTo) out.push('Warst du schon an der Krippe? ' + crib);
    const north = world?.greetMark?.(); if (north) out.push('Psst … ' + SENDER[north.who].name + ' hat etwas vom Nordpol hiergelassen. Schau auf deine Karte!');
    return out;
  };
  applyReset(state.resetId);
  album = createAlbum({ isOpen: (k) => world?.isOpen(k) ?? false, days: (k) => world?.unlocks().days[k], onNew: newSticker });
  if (!state.admin) album.prefill(state.progress);
  paintAlbum();
  $('album-chip').addEventListener('click', () => { $('album-chip').blur(); showAlbum(); });
  addEventListener('keydown', (e) => { if (e.code === 'KeyJ' && !e.repeat && !e.target.closest?.('input, textarea') && $('intro').hidden) { if ($('modal').hidden) showAlbum(); else if ($('modal-day').textContent === 'Sammelheft') $('modal-close').click(); } });
  try {
    world = createWorld($('scene'), {
      progress: state.admin ? undefined : state.progress,
      audio, special: state.config.special || {}, date: state.today, unlock: unlockArg(),
      quotes: state.config.quotes || [], names: state.config.names || [],
      onDoorClick,
      onNearDoor: (o) => {
        const b = $('interact');
        const b2 = $('interact2'); b2.hidden = !(TOUCH && o?.alt); if (o?.alt) b2.textContent = o.alt;   // zweite Aktion (am Rennstart: Absteigen)
        if (!o) { b.hidden = true; return; }
        const label = o.kind === 'door' ? '🚪 Türchen ' + o.n + ' öffnen' : o.label;
        b.textContent = label; if (!TOUCH) b.appendChild(document.createElement('kbd')).textContent = 'E'; b.hidden = false;
      },
      onThing: (id, v) => onThing(id, v),
      onModeChange: (m) => {
        $('btn-mode').innerHTML = m === 'walk' ? '🦅<span class="l"> Übersicht</span>' : '🚶<span class="l"> Laufen</span>';
        $('actions').hidden = !(m === 'walk' && TOUCH); $('cross').hidden = !(m === 'walk' && !TOUCH);
        if (m !== 'walk') { $('interact').hidden = true; $('interact2').hidden = true; }
      },
      getHints: () => hintsNow(),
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
  // Kopfzeile blendet sich in Ruhe dezent aus (mehr Dorf, weniger Knöpfe)
  { let last = performance.now(); const act = () => { last = performance.now(); document.body.classList.remove('idle'); };
    for (const ev of ['pointerdown', 'pointermove', 'keydown', 'touchstart']) addEventListener(ev, act, { passive: true });
    setInterval(() => document.body.classList.toggle('idle', performance.now() - last > 7000 && world.getMode() === 'walk' && $('modal').hidden), 1000); }
  window.__advent = { world, audio, hints: hintsNow, onThing };
  // Tablet über Nacht offen gelassen? Wenn ein neuer Tag beginnt, schalten sich neue Türchen von selbst frei
  { let busy = false;
    const check = async () => {
      if (busy || state.admin || document.hidden || !$('modal').hidden) return; busy = true;
      try { const before = state.doors.filter((d) => d.unlocked).length; news = ''; await refresh(); const now = state.doors.filter((d) => d.unlocked).length;
        if (now > before) { ui.chime(); ui.toast('🎁 Ein neues Türchen ist da – schau mal nach!' + (news ? ' ' + news : ''), news ? 9000 : 6000); } } catch { /* offline: später wieder */ }
      busy = false;
    };
    setInterval(check, 120000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    window.__checkNewDay = check; }
  { const ai = adventInfo(); world.setAdvent(ai.candles); world.setCountdown(ai.days); }
  paintMail();
  if (!state.admin && state.mail?.unread) setTimeout(() => { if ($('modal').hidden) ui.toast(MAIL_NEWS, 7000); }, 3500);
  paintStars(world.getStars());
  { const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA']; let pos = 0;
    addEventListener('keydown', (e) => { pos = e.code === seq[pos] ? pos + 1 : (e.code === seq[0] ? 1 : 0); if (pos === seq.length) { pos = 0; world.disco(14); ui.chime(); ui.toast('🎄 Weihnachts-Disco! 🪩', 5000); } }); }
  clearInterval(funTimer); progress(1, 'Fertig – Ho ho ho! 🎄'); await frame(); await frame(); await frame();
  requestAnimationFrame(() => { $('loading').classList.add('done'); setTimeout(() => $('loading').remove(), 1000); });
  // Hilfe: Steuerung + vage Hinweise auf die Geheimnisse
  $('btn-help').addEventListener('click', () => {
    const on = (k) => world.isOpen(k), when = (k, html) => (on(k) ? html : '');   // Freischaltung: gesperrte Aktivitäten erscheinen (noch) nicht in der Hilfe
    $('modal-icon').textContent = '❓'; $('modal-day').textContent = 'Hilfe'; $('modal-title').textContent = 'Steuerung & Geheimnisse';
    $('modal-body').innerHTML = '<div class="text-block" style="font-size:16px;line-height:1.6">'
      + '<h3>So bewegst du dich</h3>'
      + '👀 <b>Knöpfe folgen deinem Blick:</b> Stell dich nah heran und schau an, was du benutzen möchtest. Ein Türchen öffnet sich, wenn du vor der Tür stehst und sie ansiehst.<br>'
      + (TOUCH ? '<b>Links</b> den Daumen auflegen und ziehen = laufen · <b>rechter Steuerknüppel</b> (oder wischen) = umschauen · <b>zwei Finger</b> = Ansicht weiter/näher · <b>Boden antippen</b> = dorthin gehen · ❄️ Schneeball · ⤴️ hüpfen · 👼 Schneeengel · Haus/Figur <b>antippen</b> · ⛶ Vollbild'
               : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · <kbd>Shift</kbd> rennen · Maus = umschauen (Klick ins Leere fängt sie, <kbd>Esc</kbd> gibt sie frei) · <kbd>E</kbd> benutzen · <kbd>Leertaste</kbd> hüpfen · <kbd>F</kbd> Schneeball · <kbd>X</kbd> Schneeengel · <kbd>M</kbd> Karte · <kbd>T</kbd> Türchen · <kbd>H</kbd> Hilfe · <kbd>P</kbd> Foto')
      + when('skate', '<h3 style="margin-top:14px">Schlittschuhlaufen</h3>Der ganze Teich ist Schlittschuhbahn. Zu Fuß schlitterst du dort hilflos herum (wie am Nordpol) – erst mit Schlittschuhen geht es kontrolliert. Die liegen am vorderen Ufer auf einer Bank. '
      + (TOUCH ? 'An der Bank den Knopf drücken = anziehen · Joystick = abstoßen · umschauen = lenken · ⤴️ Sprung · 👼 Pirouette · an der Bank wieder ausziehen'
               : '<kbd>E</kbd> an der Bank = anziehen · <kbd>W</kbd> abstoßen · <kbd>S</kbd> bremsen · Maus = lenken · <kbd>Shift</kbd> kräftiger · <kbd>Leertaste</kbd> Sprung · <kbd>X</kbd> Pirouette · <kbd>Q</kbd> Rückwärtssalto · <kbd>E</kbd> an der Bank oder <kbd>Esc</kbd> = ausziehen'))
      + '<h3 style="margin-top:14px">Glockenspiel 🔔</h3>Auf dem Weihnachtsmarkt hängen sechs Glocken an einem Holzgestell. ' + (TOUCH ? 'Den Knopf drücken' : '<kbd>E</kbd> drücken') + ', gut zuhören und hinschauen, dann die Glocken in derselben Reihenfolge ' + (TOUCH ? 'antippen' : 'anklicken oder mit <kbd>1</kbd>–<kbd>6</kbd> läuten') + '. Jede Runde kommt ein Ton dazu; wer das Lied lange genug spielt, erkennt es vielleicht. Einmal je Runde darfst du ' + (TOUCH ? '👂 nochmal hören' : 'mit <kbd>R</kbd> nochmal hören') + '. Es geht auch ganz ohne Ton: die Glocken leuchten und schwingen.'
      + '<h3 style="margin-top:14px">Dosenwerfen 🥫</h3>Auf dem Weihnachtsmarkt steht eine Wurfbude. ' + (TOUCH ? 'Den Knopf drücken, dann dorthin tippen, wohin der Schneeball fliegen soll (oder wischen).' : '<kbd>E</kbd> drücken, dann klicken – oder mit Pfeiltasten/<kbd>WASD</kbd> zielen und mit <kbd>Leertaste</kbd> werfen. <kbd>Esc</kbd> beendet.') + ' Drei Bälle je Runde: Sind alle Dosen unten, kommt die nächste, schwerere. Übrige Bälle geben Bonuspunkte.'
      + '<h3 style="margin-top:14px">Eisschnitzerei 🧊</h3>Am Ufer des Teichs, nahe der Schlittschuhbank, steht ein Eisblock mit Werkbank. Dort ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ', ein Motiv wählen (Stern, Schwan, Tannenbaum, Rentier, Eule oder Herz) und die leuchtenden Stellen ' + (TOUCH ? 'antippen (oder ⛏️)' : 'anklicken oder <kbd>E</kbd> bzw. <kbd>Leertaste</kbd> drücken') + ' – Schlag für Schlag kommt die Figur aus dem Eis. Sie bleibt stehen, bis du eine neue schnitzt.'
      + when('curling', '<h3 style="margin-top:14px">Eisstockschießen</h3>🥌 Gleich neben dem Teich liegt die Eisstockbahn (eigenes Eis mit Bande, vorne ein Durchgang), Gegner ist der Schneemann Herr Eisbein (je 4 Stöcke, abwechselnd). Am Gestell oder an der Abwurfstelle '
      + (TOUCH ? 'den Knopf drücken · wischen = zielen · Knopf halten = Kraft aufbauen, loslassen = werfen · ✕ = beenden. ' : '<kbd>E</kbd> · Maus oder <kbd>A</kbd><kbd>D</kbd> = zielen · <kbd>E</kbd> halten = Kraft aufbauen, loslassen = werfen · <kbd>B</kbd>, <kbd>Esc</kbd> oder ✕ = beenden. ')
      + 'Wer am nächsten an der Daube liegt, gewinnt; jeder eigene Stock, der näher ist als der beste gegnerische, zählt einen Punkt.')
      + when('snowfight', '<h3 style="margin-top:14px">Schneeballschlacht</h3>❄️ Am Dorfrand im Südwesten fordern dich die Kinder heraus (Schild: ' + (TOUCH ? 'Knopf drücken' : '<kbd>E</kbd>') + '). Die Kinder tauchen hinter ihren Schneemauern auf und holen aus (der Arm geht hoch). '
      + (TOUCH ? 'Kind antippen oder ❄️ = werfen · links ziehen = laufen · rechter Knüppel = umschauen · ✕ Verlassen = beenden. ' : '<kbd>F</kbd>, <kbd>E</kbd> oder Klick = werfen · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · <kbd>B</kbd>, <kbd>Esc</kbd> oder ✕ Verlassen = beenden. ')
      + 'Die hohen Mauern geben Deckung – aber mit der Zeit werfen die Kinder immer öfter, auch in hohem Bogen über die Mauer (roter Ring am Ziel): dann raus aus dem roten Ring! 60 Sekunden, drei Wärmepunkte ❤ – wie viele Treffer schaffst du?')
      + when('bakery', '<h3 style="margin-top:14px">Backstube</h3>🍪 Am Dorfrand steht ein Backhaus mit rauchendem Schornstein (auf der Karte ein Plätzchen). An der Tür ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' = hinein. Drinnen der Reihe nach: '
      + '<b>Arbeitstisch</b> – Teig ausrollen (' + (TOUCH ? 'Knopf gedrückt halten oder Nudelholz ziehen' : '<kbd>E</kbd> halten oder Nudelholz mit der Maus ziehen') + '), Form wählen und bis zu 6 Plätzchen ausstechen · '
      + '<b>Ofen</b> – Blech hinein, die Farbe beobachten und im goldenen Moment herausnehmen (es klingelt; zu lange = verkohlt) · <b>Verziertisch</b> – Guss und Streusel, Perlen oder Nüsse wählen, verzieren, dann einpacken. '
      + (TOUCH ? '✕' : '<kbd>Esc</kbd> oder ✕') + ' verlässt eine Station; hinaus geht es durch die Tür. Mit Plätzchen im Beutel kannst du draußen Dorfbewohnern und Schneemännern eins schenken. Der Stand bleibt gespeichert.')
      + when('train', '<h3 style="margin-top:14px">PolarXpress</h3>🚂 Am Dorfrand im Nordwesten liegt der Bahnhof (auf der Karte rot). Kommst du hin, fährt der Zug ein. Über die Treppe auf den Bahnsteig, an der offenen Tür '
      + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' = einsteigen. Einmal rund ums Dorf: über das Viadukt, durch den Wolfswald, am Teich vorbei und durch den Tunnel. '
      + (TOUCH ? 'Drinnen: Joystick = gehen (auch in den Kakaowagen), wischen = umschauen, an einem freien Platz 🪑 hinsetzen, an der Theke ☕ bestellen, am Tisch 🍽️ abstellen und ☕ wieder nehmen, über die Bühnen zwischen den Wagen gehen, 📣 pfeifen, 🎵 mitsingen, 🎶 Lieder aus/an, 🎫 Fahrkarte, 🛑 aussteigen. '
               : 'Drinnen: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> gehen, Maus = umschauen, <kbd>E</kbd> = hinsetzen / Kakao bestellen / Schluck trinken / pfeifen, <kbd>B</kbd> Becher abstellen / nehmen, <kbd>Q</kbd> Pfeife, <kbd>L</kbd> mitsingen (🎶 schaltet die Lieder der Fahrgäste aus und an), <kbd>K</kbd> Fahrkarte, <kbd>Esc</kbd> aufstehen bzw. aussteigen. ')
      + 'Nach jeder ganzen Runde locht der Schaffner einen Buchstaben in deine Fahrkarte – welches Wort kommt heraus?')
      + when('nordpol', '<h3 style="margin-top:14px">Zum Nordpol 🎅</h3>Jetzt (bis Jahresende) kannst du im Zug ein zweites Ziel wählen: 🎅 <b>Zum Nordpol</b>. Im Bergtunnel biegt der Zug ab; am Nordpol steigst du aus und gehst herum: Werkstatt mit Wichteln, Rentiere, großer Baum – und am rot-weißen Pfahl wartet der Weihnachtsmann. '
      + 'Zum Heimfahren an der Zugtür ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + '. Das silberne Glöckchen läutest du danach überall mit 🔔' + (TOUCH ? '.' : ' oder <kbd>G</kbd>.') + '<br>🐻‍❄️ Eisbären, 🦭 Walross und 🐧 Pinguine lassen sich streicheln, ebenso die 🐕 Huskys – das Gespann hält an, sobald du näher kommst. 🛷 Beim Schlittenwichtel darfst du das Gespann selbst lenken (' + (TOUCH ? 'Joystick: lenken, vor = schneller' : '<kbd>A</kbd><kbd>D</kbd> lenken, <kbd>W</kbd> schneller, <kbd>S</kbd> bremsen') + '): durch alle Fähnchentore auf Zeit. 🐧 Am Schild beim Eis startet das Wettrutschen gegen die Pinguine – und auch zu Fuß ist das Eis ganz schön glatt. Oben ziehen Rentiere mit Schlitten ihre Kreise, und das Nordlicht wechselt ständig seine Form.<br>📖 Am Pult neben dem Pfahl liegt das Goldene Buch: Darin steht, was du in diesem Dezember erlebt hast. 📮 Im Postamt liegen deine Wunschzettel – zum Abstempeln. 🛝 An der Treppe unten an der gelben Rutsche geht es hinauf und in Schleifen wieder hinunter – lenken und Sterne sammeln. Triff auch Trixi, Jordi, Gilfi und den Eisbären Balbo – die Elfen haben Zauberkräfte: Jordi verwandelt sich, Gilfi lässt Päckchen schweben, und im funkelnden Kreis neben Trixi fliegst du mit ihr um die Kuppel. 🔴 Vorn am Schlitten steht Rudolph. 🕵️ Und hüte dich vor Grantelbart: Kurz vor dem Start heckt er einen Streich aus.<br>🎁 In der Werkstatt hilfst du am Packtisch: fünf Päckchen nach Wunschzettel – Spielzeug, Papier und Band im Regal anvisieren und ' + (TOUCH ? 'den Knopf drücken (oder direkt antippen)' : 'mit <kbd>E</kbd> oder Klick nehmen') + ', dann dreimal an der Schleife ziehen. 🛷 Und nach dem Glöckchen darfst du mitfliegen: Steig beim Weihnachtsmann in den Schlitten – es geht über euer Dorf. ' + (TOUCH ? 'Knopf = Päckchen abwerfen, wischen = umschauen.' : '<kbd>E</kbd> wirft Päckchen ab, Maus = umschauen, <kbd>Esc</kbd> landet.'))
      + '<h3 style="margin-top:14px">' + [on('skate') && 'Eisfischen', on('sleigh') && 'Rentierschlitten', 'Schneemobil'].filter(Boolean).join(', ').replace(/, (?=[^,]*$)/, ' und ') + '</h3>'
      + when('skate', '🎣 Am Eisloch im Teich die Angel auswerfen, bei Biss schnell ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' (was da wohl anbeißt …) · ')
      + when('sleigh', '🦌 An der Haltestelle am äußeren Ringweg wartet ein Rentierschlitten für eine Runde ums Dorf · ')
      + '🏍️ Am Dorfrand parken zwei Schneemobile (ein blaues, getuntes im Osten – schneller, aber nicht rennberechtigt – und eines an der Rennstrecke im Westen): ' + (TOUCH ? 'Joystick = Gas und Lenken' : '<kbd>W</kbd> Gas · <kbd>S</kbd> Bremse · <kbd>A</kbd><kbd>D</kbd> lenken · <kbd>Shift</kbd> Turbo · <kbd>E</kbd>/<kbd>Esc</kbd> absteigen')
      + '<h3 style="margin-top:14px">Skihang ⛷️🏂</h3>Im Norden hinter Bahnhof und Häuschen (auf der Karte ⛷️) liegt ein Hang mit Sessellift. Am Verleih Ski oder Snowboard nehmen, an der gelben Linie ' + (TOUCH ? 'den Knopf 🚡 drücken' : '<kbd>E</kbd>') + ' – der Sessel kommt von hinten, oben steigst du von selbst aus. '
      + (TOUCH ? 'Knüppel quer = lenken, nach vorn = Hocke (schneller, in der Ebene anschieben), zurück = bremsen · 💨 halten = noch schneller · ⤴️ springen · rechter Knüppel = umschauen · ✕ = abschnallen. ' : '<kbd>A</kbd><kbd>D</kbd> lenken · <kbd>W</kbd> Hocke/anschieben · <kbd>Shift</kbd> halten = schneller · <kbd>S</kbd> bremsen · <kbd>Leertaste</kbd> springen · <kbd>Esc</kbd> abschnallen. ')
      + 'Die Abfahrt ist lang: oben beginnt vor dem ersten Tor die Zeit für den Torlauf (10 Tore, ausgelassene +2 s), auf halber Höhe links wartet eine große Schanze. Westlich der Piste liegt der <b>Funpark</b> mit Schanzen, Boxen und Rails: Über die kleine Schneerampe kommst du drauf, dann mit links/rechts die <b>Balance</b> halten (der Zeiger soll in der Mitte bleiben), ⤴️ bzw. Leertaste springt ab. Bei den Schanzen: in der Luft lenken = drehen, zurück = Salto, ⤴️ bzw. Leertaste = Griff – vor der Landung fertig werden! Vom Lift geht es oben geradeaus: links zu Torlauf und Funpark, rechts zur <b>Umfahrung</b> um den Berg und zum <b>Kammweg</b> oben über den Grat. Zu Fuß fährt der Lift auch – und oben wieder ins Tal.'
      + '<h3 style="margin-top:14px">Après-Ski-Hütte 🎉</h3>Oben am Gipfel (auf der Karte 🎉) steht die Hütte „Gipfelgaudi“: Akkordeon-Toni spielt, die Leute tanzen. An der Schirmbar gibt es Kakao und Kinderpunsch (ohne Alkohol). '
      + 'Auf der Tanzfläche ' + (TOUCH ? 'den Knopf' : '<kbd>E</kbd>') + ' drücken und mittanzen: Toni zählt vor, dann 16 Schläge im Takt klatschen. An der Bühne: Musikwunsch (Polka, Disco, Walzer) oder Applaus; am Stehtisch rechts startest du eine Schunkelrunde. Die Musik hört man nur in der Nähe.'
      + '<h3 style="margin-top:14px">Schneemobil-Rennen 🏁</h3>Am Dorfrand im Westen parkt das Schneemobil an der Startlinie (auf der Karte ein Zielflaggen-Zeichen) – daneben warten der Schneemann Frosti und Wichtel Flink auf ihren eigenen Mobilen. Aufsteigen, dann ' + (TOUCH ? 'den Knopf 🏁 drücken' : '<kbd>E</kbd> drücken') + ': Die Ampel zählt herunter, danach zwei Runden durch sieben Slalomtore (rot/blau) über die Westschleife – durch einen Bogen des Viadukts und unter einer Gleisbrücke hindurch. Ein ausgelassenes Tor gibt <b>+3 s</b> Zeitstrafe, nur der Reihe nach gefahrene Strecke zählt (Abkürzen bringt nichts); die Schanze kurz nach dem Start kann man springen. '
      + (TOUCH ? 'Joystick = Gas und Lenken · ✕ Verlassen = abbrechen. ' : '<kbd>W</kbd> Gas · <kbd>S</kbd> Bremse · <kbd>A</kbd><kbd>D</kbd> lenken · <kbd>Shift</kbd> Turbo · <kbd>Esc</kbd> oder ✕ Verlassen = abbrechen. ') + 'Rundenzeiten, Platz und dein Rekord stehen oben; am Ende gibt es „Nochmal“.'
      + when('grove', '<h3 style="margin-top:14px">Weihnachtsbaum selbst schlagen</h3>🌲 Im Tannenwäldchen am Dorfrand (Trampelpfad vom äußeren Ringweg) liegen am Hackklotz eine 🪓 Axt und eine 🪚 Handsäge. '
      + (TOUCH ? 'Werkzeug nehmen, an einer Tanne den Knopf drücken: mit der Axt ist jeder Druck ein Hieb, die Säge sägt, solange du den Knopf hältst. ' : 'Werkzeug nehmen, an einer Tanne <kbd>E</kbd>: mit der Axt ist jeder Druck ein Hieb, die Säge sägt, solange du <kbd>E</kbd> hältst. ')
      + 'Loslaufen macht eine Pause. Den gefällten Baum mitnehmen – er steht dann auf dem Dorfplatz (Platz für fünf Bäume; danach wird jeder weitere Baum Brennholz).'
      + '<h3 style="margin-top:14px">Christbaum schmücken</h3>🎄 Neben den Bäumen steht ein Tisch mit Schmuck. Schau auf ein Teil und ' + (TOUCH ? 'drück den Knopf' : 'drück <kbd>E</kbd>') + ' = nehmen, dann an einem Baum anbringen. '
      + 'Kugeln (3×), Zuckerstangen und Lebkuchen (je 2×) kommen rundenweise dazu; Lichterkette, Lametta und Spitze je einmal. Dasselbe Teil an einem vollen Baum nimmt es wieder ab. '
      + '🥒 Die Weihnachtsgurke gibt es nur ein einziges Mal – versteck sie gut!')
      + (Object.entries(world.unlocks().open).some(([k, o]) => !o && k !== 'nordpol') ? '<h3 style="margin-top:14px">Bald im Dorf</h3>⏳ Manches öffnet erst im Lauf des Dezembers. Wo ein kleines Schild hängt, schau später wieder vorbei! ❄️' : '')
      + '<h3 style="margin-top:14px">Rentierflug 🦌</h3>Am Glühweinstand gibt es in der Mitte eine Tasse Punsch zum Mitnehmen (macht nicht beschwipst). Gib sie einem großen Rentier – in der Herde draußen, Rudolf, Blitzen oder Donner im Dorf' + (on('sleigh') ? ', Komet oder Tänzer am Schlitten' : '') + ' –, dann steigst du auf und fliegst selbst: '
      + (TOUCH ? 'Knüppel = lenken und Tempo · ⬆️ ⬇️ = steigen und sinken · 🎁 = Geschenk abwerfen · 🛬 = landen und absteigen · wischen = umschauen. ' : '<kbd>W</kbd>/<kbd>S</kbd> Tempo · <kbd>A</kbd>/<kbd>D</kbd> lenken · <kbd>Leertaste</kbd> steigen · <kbd>Shift</kbd> sinken · <kbd>E</kbd> Geschenk abwerfen · <kbd>Esc</kbd> oder <kbd>L</kbd> landen · Maus = umschauen. ')
      + 'Danach fliegt das Rentier allein an seinen Platz zurück. Mit Schwips wird nicht geflogen.'
      + '<h3 style="margin-top:14px">Leben im Dorf</h3>☕ Ins Café Zimtstern kann man hineingehen: am Tresen bei Frau Zimt bestellen (die Kaffeemaschine zischt), dann am Fensterplatz trinken und dem Schnee zuschauen – dazu klingeln, Trinkgeld geben, die Spieluhr aufziehen, die Schneekugel schütteln, mit den Gästen plaudern und sich am Kachelofen wärmen. Am Tischchen vor dem Café kannst du dich ebenfalls hinsetzen, Kakao trinken und dem Dorf zuschauen, 🪵 auf die Baumstämme am Lagerfeuer ebenso (und die Hände wärmen), in der Buchhandlung 📖 (hineingehen, bei der Eule im Regal stöbern und im Lesesessel am Kamin lesen) Wintergedichte, auf dem Weihnachtsmarkt darf man probieren und stöbern. 🧭 Rund um den Platz stehen drei kleine Wegweiser, jeder zeigt in seine Richtung. ✉️ In den Briefkasten kommt dein Wunschzettel – am nächsten Tag liegt die Antwort vom Weihnachtsmann darin. 🦊 Schneefüchse lassen sich streicheln, wenn man langsam kommt. ⛷️ Die Skilangläufer drehen ihre Runde um das Dorf. Füchse und Läufer reagieren auch aufs Antippen, auf Schneebälle, Fahrzeuge und das Glöckchen – und die Läufer freuen sich über ein Plätzchen.'
      + ' 🧚 Vor Heiligabend meldet sich jeden zweiten Tag jemand aus dem hohen Norden – such das ✉-Zeichen auf der Karte. Gelesene Grüße liegen auch im Briefkasten.'
      + '<h3 style="margin-top:14px">Unser Häuschen 🏡</h3>Etwas außerhalb, hinter dem großen Baum, steht ein Blockhaus nur für euch (auf der Karte ein Häuschen, auch der Dorfwegweiser zeigt hin). An der Tür ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' = hinein. Drinnen: 🔥 Holz nachlegen · ☕ Kakao für zwei kochen und auf dem 🛋️ Sofa trinken (loslaufen' + (TOUCH ? '' : ' oder <kbd>Esc</kbd>') + ' = aufstehen) · 🐈 Katze kraulen · 🎄 Baumlichter umschalten · 🎶 Schallplatte auflegen · 🪟 aus dem Fenster schauen · 📖 im Regal stöbern.'
      + when('krippe', '<h3 style="margin-top:14px">Lebende Krippe ⭐</h3>Am Stall (auf der Karte ★) kommt alle paar Tage etwas dazu – bis an Heiligabend das Kind in der Krippe liegt. Tiere lassen sich streicheln, an der Krippe hörst du die Weihnachtsgeschichte.')
      + '<h3 style="margin-top:14px">Laternenumzug 🏮</h3>Alle paar Minuten ziehen Dorfbewohner mit Laternen singend durchs Dorf' + (on('krippe') ? ' zur Krippe' : ' zum Weihnachtsmarkt') + ' und wieder heim. Am Laternenständer beim Dorfplatz (auf der Karte 🏮) kannst du ihn jederzeit starten. Nimm dir eine Laterne (dort oder unterwegs), lauf mit und sing mit (' + (TOUCH ? '🎵' : '<kbd>L</kbd> oder 🎵') + ').'
      + '<h3 style="margin-top:14px">Sammelheft 📔</h3>Für vieles, was du erlebst, gibt es einen Sticker. ' + (TOUCH ? 'Der 📔-Knopf' : '<kbd>J</kbd> oder der 📔-Knopf') + ' oben links öffnet das Heft.'
      + '<h3 style="margin-top:14px">Grafik</h3><select id="gfx" aria-label="Grafikqualität" style="width:100%;padding:8px;border-radius:8px;font:inherit">' + [['auto', 'Automatisch (Schatten am Rechner, bei Ruckeln sparsamer)'], ['hoch', 'Hoch (Schatten und Feindetail)'], ['mittel', 'Mittel (ohne Schatten)'], ['niedrig', 'Niedrig (für schwache Geräte)']].map(([v, t]) => '<option value="' + v + '"' + (world.getGraphics() === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>'
      + '<h3 style="margin-top:14px">Lautstärke</h3><input id="vol" type="range" min="0" max="100" value="' + Math.round(audio.getVolume() * 100) + '" aria-label="Lautstärke" style="width:100%;accent-color:#ffc83d">'
      + '<h3 style="margin-top:14px">Türchen</h3>Nur das heutige und die vergangenen Türchen lassen sich öffnen. Auf der Karte leuchten sie gelb.'
      + '<h3 style="margin-top:14px">Geheimnisse</h3><ul style="margin:6px 0 0 18px;padding:0">'
      + '<li>Manches im Dorf glitzert – und manches nur am Himmel.</li><li>Nicht alle Bewohner tragen Mützen.</li><li>Der Weihnachtsmann fliegt öfter vorbei. Vielleicht hat er etwas dabei?</li>'
      + '<li>Es gibt sieben goldene Sterne.</li><li>Auf dem Platz steht einiges, was man benutzen kann.</li><li>Ein alter Computer-Zaubertrick bringt Stimmung (Pfeiltasten und zwei Buchstaben).</li></ul></div>';
    const nav = document.createElement('nav'); nav.className = 'help-nav'; nav.setAttribute('aria-label', 'Abschnitte');
    for (const h of $('modal-body').querySelectorAll('h3')) { const b = nav.appendChild(document.createElement('button')); b.textContent = h.textContent; b.onclick = () => h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    $('modal-body').prepend(nav);
    $('modal').hidden = false;
    $('gfx').addEventListener('change', (e) => world.setGraphics(e.target.value));
    $('vol').addEventListener('input', (e) => { const v = e.target.value / 100; audio.start(); audio.setVolume(v); ui.setMusicVolume(v); });
  });

  // Türchen-Übersicht: alle 24 auf einen Blick, Antippen führt zum Haus
  const showCalendar = () => {
    $('modal-icon').textContent = '📅'; $('modal-day').textContent = 'Übersicht'; $('modal-title').textContent = 'Alle Türchen';
    const now = todayDoor(), openCount = state.doors.filter((d) => d.opened).length;
    const cells = state.doors.map((d, i) => {
      const cls = d.opened ? 'done' : d.unlocked ? 'todo' : 'locked', sub = d.opened ? '✓ offen' : !d.unlocked ? '🔒 ' + d.n + '.12.' : d.n === now ? '★ heute' : 'bereit';
      const lab = 'Türchen ' + d.n + ', ' + (d.opened ? 'schon geöffnet' : d.unlocked ? 'bereit zum Öffnen' : 'noch verschlossen');
      return '<button class="cal-cell ' + cls + (d.n === now && !d.opened ? ' now' : '') + '" data-n="' + d.n + '" style="--d:' + i * 15 + 'ms" aria-label="' + lab + '">' + d.n + '<small>' + sub + '</small></button>';
    }).join('');
    $('modal-body').innerHTML = '<div class="mg-intro">Tippe auf ein Türchen, dann gehst du zum Haus.</div><div class="cal-count">🎁 ' + openCount + ' von 24 Türchen geöffnet</div><div class="al-bar cal-bar"><i style="width:' + (openCount / 24 * 100).toFixed(1) + '%"></i></div><div class="cal-grid">' + cells + '</div>';
    $('modal').hidden = false;
    $('modal-body').querySelector('.cal-cell.now')?.scrollIntoView({ block: 'nearest' });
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
    const paint = () => { $('btn-full').innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (isFs() ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5') + '"/></svg>'; $('btn-full').title = isFs() ? 'Vollbild beenden' : 'Vollbild'; };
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
      if (mm.hidden || document.hidden || !$('modal').hidden || world.getMode() !== 'walk') return; const pl = world.mapPlayer?.() || world.getPlayer(), sc = 3.6, sy = Math.sin(pl.yaw), cy = Math.cos(pl.yaw);
      const P = (x, z) => { const dx = x - pl.x, dz = z - pl.z; return [C + (dx * cy - dz * sy) * sc, C + (dx * sy + dz * cy) * sc]; };   // Blick nach oben
      g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(C, C, C - 2, 0, 7); g.clip(); g.fillStyle = 'rgba(214,226,250,.18)'; g.fillRect(0, 0, S, S);
      const [ox, oz] = P(0, 0); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 5; for (const r of [8.6, 16.9, 27]) { g.beginPath(); g.arc(ox, oz, r * sc, 0, 7); g.stroke(); }
      g.fillStyle = '#2f9e66'; g.beginPath(); g.arc(ox, oz, 3.2 * sc, 0, 7); g.fill();
      for (const fp of [feat.pond, feat.rink].filter(Boolean)) { const [px0, pz0] = P(fp.x0, fp.z0), [px1, pz1] = P(fp.x1, fp.z1); g.strokeStyle = 'rgba(140,200,240,.7)'; g.lineWidth = fp.r * 2 * sc; g.lineCap = 'round'; g.beginPath(); g.moveTo(px0, pz0); g.lineTo(px1, pz1); g.stroke(); g.lineCap = 'butt'; }   // Teich und Eisstockbahn: länglich (Stadionform) = dicke Linie mit runden Enden
      if (feat.grove) { const [gx, gz] = P(feat.grove.x, feat.grove.z); g.fillStyle = '#2f9e66'; for (const [dx, dy] of [[-9, 4], [0, -5], [9, 4]]) { g.beginPath(); g.moveTo(gx + dx, gz + dy - 9); g.lineTo(gx + dx + 7, gz + dy + 6); g.lineTo(gx + dx - 7, gz + dy + 6); g.closePath(); g.fill(); } }   // Tannenwäldchen
      const [fx, fz] = P(feat.fire.x, feat.fire.z); g.fillStyle = '#ff9a3a'; g.beginPath(); g.arc(fx, fz, 5, 0, 7); g.fill();
      g.font = 'bold 20px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const d of state.doors) { const h = world.houseInfo(d.n), [x, z] = P(h.x, h.z); g.fillStyle = d.opened ? '#3fae75' : d.unlocked ? '#ffd25a' : '#566083'; g.beginPath(); g.arc(x, z, 13, 0, 7); g.fill(); g.fillStyle = d.unlocked && !d.opened ? '#3a2400' : '#fff'; g.fillText(String(d.n), x, z + 1); }
      if (feat.village) { const v = feat.village;   // Rundloipe, Café, Buchhandlung, Marktstände
        if (v.loop) { g.strokeStyle = 'rgba(160,200,255,.65)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); v.loop.forEach(([x, z], i) => { const [px, pz] = P(x, z); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); g.closePath(); g.stroke(); g.setLineDash([]); }
        for (const s of v.stalls) { const [px, pz] = P(s.x, s.z); g.fillStyle = '#d43a3f'; g.fillRect(px - 5, pz - 4, 10, 8); g.fillStyle = '#fff'; g.fillRect(px - 5, pz - 4, 10, 3); }
        g.font = '13px system-ui, sans-serif'; for (const [s, icon, col] of [[v.cafe, '☕', '#8a3b2a'], [v.bookshop, '📖', '#2f5f8e']]) { if (!s) continue; const [px, pz] = P(s.x, s.z); g.fillStyle = col; g.strokeStyle = '#ffd25a'; g.lineWidth = 2; g.beginPath(); g.roundRect(px - 10, pz - 9, 20, 18, 4); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText(icon, px, pz + 1); }
        if (v.crib && world.isOpen('krippe')) { const [px, pz] = P(v.crib.x, v.crib.z); g.fillStyle = '#1d2f63'; g.strokeStyle = '#ffd25a'; g.lineWidth = 2; g.beginPath(); g.arc(px, pz, 11, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ffd25a'; g.font = '15px system-ui, sans-serif'; g.fillText('★', px, pz + 1); }
        g.font = 'bold 20px system-ui, sans-serif'; }
      const op = world.isOpen;   // Freischaltung: Zeichen gesperrter Aktivitäten fehlen (Bahnstrecke und Teich bleiben, die gibt es ja)
      if (feat.curling && op('curling')) { const [cx, cz] = P(feat.curling.house.x, feat.curling.house.z); for (const [r, col] of [[10, '#3a72d8'], [6.5, '#fff'], [3, '#d03038']]) { g.fillStyle = col; g.beginPath(); g.arc(cx, cz, r, 0, 7); g.fill(); } }   // Eisstockbahn: Zielkreise
      if (feat.bakery && op('bakery')) { const [bx, bz] = P(feat.bakery.x, feat.bakery.z); g.fillStyle = '#c8873c'; g.strokeStyle = '#5a3418'; g.lineWidth = 2; g.beginPath(); g.arc(bx, bz, 11, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#5a3418'; for (const [dx, dy] of [[-4, -3], [3, -4], [0, 3], [5, 3], [-4, 5]]) { g.beginPath(); g.arc(bx + dx, bz + dy, 1.8, 0, 7); g.fill(); } }   // Backstube: Plätzchen
      if (feat.ways) { g.strokeStyle = 'rgba(255,214,150,.55)'; g.lineWidth = 3; for (const w of feat.ways) { g.beginPath(); w.forEach((q, i) => { const [px, pz] = P(q.x, q.z); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); g.stroke(); } }   // Wege zu Bahnhof und Häuschen
      if (feat.cabin) { const [hx, hz] = P(feat.cabin.x, feat.cabin.z); g.fillStyle = '#7a4a2a'; g.strokeStyle = '#ffd25a'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx - 10, hz + 9); g.lineTo(hx - 10, hz - 2); g.lineTo(hx, hz - 11); g.lineTo(hx + 10, hz - 2); g.lineTo(hx + 10, hz + 9); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#ff6a7a'; g.font = '12px system-ui, sans-serif'; g.fillText('❤', hx, hz + 2); g.font = 'bold 20px system-ui, sans-serif'; }   // Unser Häuschen
      if (feat.train) { const t = feat.train; g.strokeStyle = 'rgba(40,28,20,.85)'; g.lineWidth = 4; g.beginPath(); t.pts.forEach(([x, z], i) => { const [px, pz] = P(x, z); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); g.closePath(); g.stroke();   // Bahnstrecke mit Schwellen-Strichen
        g.strokeStyle = '#d8c7a8'; g.lineWidth = 1.5; g.setLineDash([3, 4]); g.stroke(); g.setLineDash([]);
        if (op('train')) { const [sx, sz] = P(t.station.x, t.station.z); g.fillStyle = '#8e1d26'; g.strokeStyle = '#ffd25a'; g.lineWidth = 2; g.beginPath(); g.roundRect(sx - 11, sz - 9, 22, 18, 4); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '13px system-ui, sans-serif'; g.fillText('🚂', sx, sz + 1); g.font = 'bold 20px system-ui, sans-serif'; }   // Bahnhof
        const tp = world.trainPos?.(); if (tp) { const [tx, tz] = P(tp.x, tp.z); g.fillStyle = '#ff5a4a'; g.beginPath(); g.arc(tx, tz, 6, 0, 7); g.fill(); } }
      if (feat.snowfight && op('snowfight')) { const [ax, az] = P(feat.snowfight.x, feat.snowfight.z); g.fillStyle = '#eef5ff'; g.beginPath(); g.arc(ax, az, 11, 0, 7); g.fill(); g.strokeStyle = '#3a72d8'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.moveTo(ax - Math.cos(a) * 8, az - Math.sin(a) * 8); g.lineTo(ax + Math.cos(a) * 8, az + Math.sin(a) * 8); } g.stroke(); }   // Schneeballschlacht: Schneeflocke
      if (feat.ski) { const k = feat.ski; g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); k.piste.forEach(([a], i) => { const [px, pz] = P(a[0], a[1]); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); [...k.piste].reverse().forEach(([, b]) => { const [px, pz] = P(b[0], b[1]); g.lineTo(px, pz); }); g.closePath(); g.fill();   // Piste
        for (const band of k.extra || []) { g.beginPath(); band.forEach(([a], i) => { const [px, pz] = P(a[0], a[1]); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); [...band].reverse().forEach(([, b]) => { const [px, pz] = P(b[0], b[1]); g.lineTo(px, pz); }); g.closePath(); g.fill(); }   // Funpark und Umfahrung
        const [l0x, l0z] = P(k.lift[0].x, k.lift[0].z), [l1x, l1z] = P(k.lift[1].x, k.lift[1].z); g.strokeStyle = '#2a3150'; g.lineWidth = 3; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(l0x, l0z); g.lineTo(l1x, l1z); g.stroke(); g.setLineDash([]);   // Sessellift
        const [sx, sz] = P(k.base.x, k.base.z); g.fillStyle = '#2a3a6e'; g.strokeStyle = '#ffd25a'; g.lineWidth = 2; g.beginPath(); g.roundRect(sx - 11, sz - 9, 22, 18, 4); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '13px system-ui, sans-serif'; g.fillText('⛷️', sx, sz + 1); g.font = 'bold 20px system-ui, sans-serif'; }   // Talstation
      if (feat.apreski) { const [hx, hz] = P(feat.apreski.x, feat.apreski.z); g.fillStyle = '#7a4a2a'; g.strokeStyle = '#ff3d7f'; g.lineWidth = 2; g.beginPath(); g.roundRect(hx - 11, hz - 9, 22, 18, 4); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🎉', hx, hz + 1); g.font = 'bold 20px system-ui, sans-serif'; }   // Après-Ski-Hütte am Gipfel
      { const l = world.lanternMark?.(); if (l) { g.font = '15px system-ui, sans-serif'; for (const q of [l, l.head]) { if (!q) continue; const [px, pz] = P(q.x, q.z); g.fillText('🏮', px, pz + 1); } g.font = 'bold 20px system-ui, sans-serif'; } }   // Laternenumzug: Treffpunkt und Spitze
      if (feat.herd) { const [dx, dz] = P(feat.herd.x, feat.herd.z); g.fillStyle = '#6a4a2e'; g.strokeStyle = '#ffd25a'; g.lineWidth = 2; g.beginPath(); g.arc(dx, dz, 10, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🦌', dx, dz + 1); }
      if (feat.race) { const r = feat.race; g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; g.beginPath(); r.pts.forEach(([x, z], i) => { const [px, pz] = P(x, z); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); g.closePath(); g.stroke();   // Rennstrecke
        const [rx, rz] = P(r.start.x, r.start.z); g.fillStyle = '#fff'; g.strokeStyle = '#0a1230'; g.lineWidth = 2; g.beginPath(); g.arc(rx, rz, 9, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#111'; for (const [dx, dy] of [[-6, -6], [0, -6], [-3, -3], [3, -3], [-6, 0], [0, 0], [-3, 3], [3, 3]]) g.fillRect(rx + dx, rz + dy, 3, 3); }   // Startlinie: Zielflagge (Karo)
      g.restore();
      { const m = world.greetMark?.(); if (m) { let [px, pz] = P(m.x, m.z); const d = Math.hypot(px - C, pz - C), max = C - 16; if (d > max) { px = C + (px - C) / d * max; pz = C + (pz - C) / d * max; }
        const k = 13 + Math.sin(Date.now() / 220) * 2; g.fillStyle = m.who === 'grantel' ? '#2e7d4f' : m.who === 'balbo' ? '#2f6fb3' : '#c2587a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(px, pz, k, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '15px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✉', px, pz + 1); } }
      { const t = todayDoor(), d = t && state.doors.find((x) => x.n === t); if (d && !d.opened) { const h = world.houseInfo(t); let [px, pz] = P(h.x, h.z); const r = Math.hypot(px - C, pz - C), max = C - 20, far = r > max;   // außerhalb: am Rand als Wegweiser
        if (far) { px = C + (px - C) / r * max; pz = C + (pz - C) / r * max; g.fillStyle = '#ffd25a'; g.beginPath(); g.arc(px, pz, 13, 0, 7); g.fill(); g.fillStyle = '#3a2400'; g.font = 'bold 20px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(t), px, pz + 1); }
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(px, pz, 17 + Math.sin(Date.now() / 260) * 2.5, 0, 7); g.stroke(); } }
      g.fillStyle = '#fff'; g.strokeStyle = '#0a1230'; g.lineWidth = 3; g.beginPath(); g.moveTo(C, C - 14); g.lineTo(C + 10, C + 10); g.lineTo(C, C + 5); g.lineTo(C - 10, C + 10); g.closePath(); g.stroke(); g.fill();
    };
    setInterval(draw, 130);
    const toggle = () => { on = !on; mm.hidden = !on; $('map-chip').hidden = on; try { localStorage.setItem('minimap', on ? 'on' : 'off'); } catch { /* egal */ } };
    try { if (localStorage.getItem('minimap') === 'off') { on = false; mm.hidden = true; $('map-chip').hidden = false; } } catch { /* egal */ }
    mm.addEventListener('click', toggle); $('map-chip').addEventListener('click', toggle);
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.target.closest?.('input, textarea') && $('modal').hidden) toggle(); });
    const old = $('btn-mode').onclick; $('btn-mode').addEventListener('click', () => { mm.hidden = !on || world.getMode() !== 'walk'; setTimeout(() => { mm.hidden = !on || world.getMode() !== 'walk'; }, 50); }); }
  const sb = $('btn-sound'); const paintSound = () => { sb.textContent = audio.isMuted() ? '🔇' : '🔊'; sb.title = audio.isMuted() ? 'Ton an' : 'Ton aus'; }; paintSound();
  sb.addEventListener('click', () => { audio.start(); audio.setMuted(!audio.isMuted()); paintSound(); });
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => audio.start(), { once: true, capture: true });   // Hook für automatische Tests
  world.setDoorStates(state.doors);
  if (state.admin) ui.showAdmin(state, { reload: refresh });

  $('interact').addEventListener('click', () => world.interact());
  $('interact2').addEventListener('click', () => { $('interact2').hidden = true; world.exitSnowmobile(); });
  { const ib = $('interact'), off = () => world.interactHold(false);   // gedrückt halten (Säge im Tannenwäldchen)
    ib.addEventListener('pointerdown', () => world.interactHold(true)); ib.addEventListener('contextmenu', (e) => e.preventDefault()); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) ib.addEventListener(ev, off); }
  // pointerdown statt click: reagiert sofort und auch, während der andere Daumen den Laufknüppel hält (Mehrfingerbedienung)
  for (const [id, fn] of [['act-throw', () => world.throwBall()], ['act-jump', () => world.jump()], ['act-angel', () => world.angel()], ['act-flip', () => world.backflip()]]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
  $('btn-mode').addEventListener('click', () => world.setMode(world.getMode() === 'walk' ? 'orbit' : 'walk'));
  const showHelp = () => {
    const h = $('help');
    h.innerHTML = TOUCH
      ? '🚶 Links den Daumen auflegen und ziehen = laufen · rechter Steuerknüppel oder wischen = umschauen · Boden antippen = dorthin gehen · vor eine Tür stellen und hinschauen = Türchen öffnen'
      : '🚶 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · <kbd>Shift</kbd> rennen · Maus ziehen = umschauen (Klick ins Leere fängt die Maus, <kbd>Esc</kbd> gibt sie frei) · vor eine Tür stellen, hinschauen und <kbd>E</kbd> oder Klick = Türchen öffnen · <kbd>Leertaste</kbd> hüpfen · <kbd>F</kbd> Schneeball · <kbd>X</kbd> Schneeengel · <kbd>M</kbd> Karte · <kbd>P</kbd> Foto';
    h.classList.add('show'); h.title = 'Zum Schließen antippen'; h.onclick = () => h.classList.remove('show'); setTimeout(() => h.classList.remove('show'), 11000);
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
    // Neues an der Krippe einmal pro Tag und Gerät erwähnen
    { const text = world.cribToday(), up = String(world.unlocks().upTo); let seen = null; try { seen = localStorage.getItem('cribNews'); } catch { /* egal */ }
      if (text && seen !== up) setTimeout(() => { ui.toast('⭐ ' + text, 7000); try { localStorage.setItem('cribNews', up); } catch { /* egal */ } }, fresh ? 11500 : 3500); }
    if (!t && fresh) ui.toast('Die Türchen öffnen sich ab dem 1. Dezember. ❄️', 5000);
    const missed = state.doors.filter((d) => d.unlocked && !d.opened).length;   // verpasste Tage freundlich erwähnen
    if (fresh && missed > 1) setTimeout(() => ui.toast(`🎁 ${missed} Türchen warten noch auf dich – du kannst sie alle nachholen!`, 6000), 4200);
  }, introToday());
}

boot().catch((e) => {
  console.error(e);
  const l = $('loading');   // freundliche Fehlerseite mit "Nochmal versuchen" statt endlosem Ladekreis
  if (l) { l.classList.remove('done'); l.innerHTML = '<div style="font-size:54px">🦌</div><p style="font-size:20px;color:#f4f1e8">Hoppla – das Dorf ist gerade nicht erreichbar.</p><p>' + (e.status === 0 ? 'Bist du noch im WLAN?' : 'Etwas hat nicht geklappt.') + '</p><button class="primary" onclick="location.reload()">Nochmal versuchen</button>'; }
  else ui.toast('Fehler beim Laden: ' + e.message, 8000);
});
