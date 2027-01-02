import { showMailbox } from './mail.js';
import { showGreeting, SENDER } from './gruesse.js';
import { showGoldenBook } from './npbook.js';
import { showPostOffice } from './nppost.js';
import { api } from './api.js';
import { openBigMap, closeBigMap, isMapOpen, drawMap, startMiniMap } from './bigmap.js';
import { createWorld } from './world.js';
import { fitting } from './handwerk.js';
import * as ui from './ui.js';
import { createAudio } from './audio.js';
import { loadModels } from './models.js';
import { UNLOCK, signToast, longDate } from './unlocks.js';
import { createAlbum } from './album.js';
import { fmtM } from './skisprung.js';
import { MEDAL, goal, noteRecords, recordsHtml, standing } from './rekorde.js';
import { fmtTime } from './huskyrun.js';
import { strobeOn, setStrobe } from './partylicht.js';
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
    for (const k of ['stars', 'snowman', 'album', 'huskyrun', 'icerace', 'cribNews', 'ski', 'skisprung', 'rekorde', 'geister', 'lostgift', 'icecarve', 'glockenspiel', 'dosenwerfen', 'race', 'curling', 'snowfight', 'bakery', 'bakery-visit', 'bookshop', 'cafe', 'cabin', 'train', 'grove', 'nordpol', 'bell', 'packing', 'npstamps', 'wishdraft', 'pos', 'npgruss', 'npstreich', 'npslide', 'sonnwendLit']) localStorage.removeItem(k); localStorage.setItem('progressReset', id);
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
let starsInfo = null;
function paintStars(v) { starsInfo = v; const el = document.getElementById('stars'); el.hidden = v.found === 0; el.textContent = '★'.repeat(v.found) + '☆'.repeat(Math.max(0, v.total - v.found)); el.title = v.found + ' von ' + v.total + ' goldenen Sternen gefunden'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', el.title); }
// ---------- Sammelheft (album.js): Sticker für alles Erlebte; Knopf oben links, Taste J ----------
let album = null, stickerTimer = 0;
const stickerQueue = [];
function paintAlbum() { const el = $('album-chip'); if (!stickerTimer) $('btn-menu')?.classList.remove('neu'); el.hidden = !album; if (!album || stickerTimer) return; el.classList.remove('neu'); el.title = 'Sammelheft (J)'; el.querySelector('i').textContent = '📔'; el.querySelector('span').textContent = album.count() + '/' + album.total; el.style.setProperty('--p', (album.count() / album.total * 100).toFixed(0) + '%'); }
function showAlbum() {
  $('modal-icon').textContent = '📔'; $('modal-day').textContent = 'Sammelheft'; $('modal-title').textContent = 'Winter-Erinnerungen';
  medals(noteRecords()); $('modal-body').innerHTML = album.html(recordsHtml()); $('modal-body').scrollTop = 0; $('modal').hidden = false;
  stickerQueue.length = 0; clearTimeout(stickerTimer); stickerTimer = 0; paintAlbum();
}
// Ein neuer Sticker lässt den Knopf selbst aufleuchten (er braucht keinen eigenen Platz auf dem Bildschirm)
function nextSticker() {
  if (['race', 'snowfight', 'curling', 'carving', 'chiming', 'dosing', 'bakery', 'train'].some((c) => document.body.classList.contains(c))) { stickerTimer = setTimeout(nextSticker, 2500); return; }   // dort ist der Knopf ausgeblendet: später zeigen
  const q = stickerQueue.shift();
  if (!q) { stickerTimer = 0; paintAlbum(); return; }
  const { s, info } = q, el = $('album-chip');
  el.classList.remove('neu'); void el.offsetWidth; el.classList.add('neu'); $('btn-menu').classList.add('neu');   // Chip ist im Menü versteckt: der Menü-Knopf leuchtet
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
// Dorfmeisterschaft: eigenes Banner unter der Meldung des Spiels, damit keins das andere verdrängt
let medalTimer;
function medals(news) {
  if (!news.length) return;
  banner(news.map((n) => MEDAL[n.medal] + ' ' + n.name.replace(/^\S+ /, '') + ': ' + n.who + ' geschlagen!'), [platzDorf()]); ui.chime(); ui.confetti();
}
const platzDorf = () => { const S = standing(); return 'Dorfmeisterschaft: Platz ' + S.place + ' von ' + S.of; };
function banner(gross, klein, dazu) {   // dazu: unter das hängen, was gerade noch steht
  const el = $('medal'), z = (tag) => (t) => Object.assign(document.createElement(tag), { textContent: t }), L = [...gross.map(z('b')), ...klein.filter(Boolean).map(z('small'))];
  if (dazu && !el.hidden) el.append(...L); else el.replaceChildren(...L);
  el.hidden = false; clearTimeout(medalTimer); medalTimer = setTimeout(() => { el.hidden = true; }, 6000);
}
// Skispringen: die Medaille für eine neue Summe wird mit dem Platz in den Dorfrekorden gemeldet, nicht extra
let sprungMedaille = null;
function skiCup(v) {
  const neu = noteRecords(); sprungMedaille = neu.find((n) => n.key === 'sprung') || null; medals(neu.filter((n) => n.key !== 'sprung'));
  if (v.place === 1) { ui.chime(); ui.confetti(); }
  banner([v.place === 1 ? '🏆 Gewonnen! ' + fmtM(v.gap) + ' vor ' + v.who : '🎿 Platz ' + v.place + ', es fehlen ' + fmtM(v.gap) + ' auf ' + v.who], [stufe(v, 'die drei').trim()]);
}
function skiDorf(v) {
  if (!v) { $('medal').hidden = true; return; }
  const s = fmtM(v.summe), U = v.ueberholt, wen = U.length > 3 ? U.length + ' aus dem Dorf' : U.length > 1 ? U.slice(0, -1).join(', ') + ' und ' + U.at(-1) : U[0], M = sprungMedaille; sprungMedaille = null;
  if (U.length || v.erster) { ui.chime(); ui.confetti(); }
  banner([U.length ? '📈 Dorfrekord: jetzt Platz ' + v.platz + '!' : v.erster ? '📈 Neu im Dorfrekord: Platz ' + v.platz : '📈 Neuer Rekord: ' + s],
    [U.length ? wen + ' überholt, mit ' + s : v.erster ? 'mit ' + s : 'Weiter Platz ' + v.platz + ' im Dorfrekord', M && MEDAL[M.medal] + ' ' + ['', 'Bronze', 'Silber', 'Gold'][M.medal] + ' geholt · ' + platzDorf()], v.gleich);
}
const stufe = (v, who) => (v.step > 0 ? ' ⬆️ Stufe ' + v.level + ': ' + who + ' legen zu!' : v.step < 0 ? ' ⬇️ Stufe ' + v.level + ': ' + who + ' lassen es ruhiger angehen.' : '');
function onThing(id, v) {
  track(id, v);
  album?.note(id, v);
  if (world?.cabinHere?.() && !/^(cabin|decor)/.test(String(id))) return;   // (Schmücken geschieht in der Hütte)   // im Häuschen keine Meldungen von draußen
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
  else if (id === 'deerfly-start') ui.toast((TOUCH ? '🦌 Festhalten! Knüppel = lenken und Tempo · ⬆️⬇️ = steigen/sinken · 🎁 = Geschenk abwerfen · 🛬 = landen · wischen = umschauen.' : '🦌 Festhalten! W/S Tempo · A/D lenken · Leertaste steigen · Shift sinken · E Geschenk abwerfen · X oder L landen · Maus = umschauen.'), 8000);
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
  else if (id === 'skate-start') { $('act-flip').hidden = false; const bh = document.body.classList.contains('behind'); ui.toast(TOUCH ? '⛸️ Schlittschuhe an! ' + (bh ? 'Joystick vor = abstoßen, seitlich = lenken' : 'Joystick = abstoßen, umschauen = lenken') + ', 👼 = Pirouette, 🤸 = Rückwärtssalto. Ausziehen überall am Rand.' : '⛸️ Schlittschuhe an! W = abstoßen, S = bremsen, ' + (bh ? 'A und D' : 'Maus') + ' = lenken, Leertaste = Sprung, C = Pirouette, Q = Rückwärtssalto. E am Rand oder X = ausziehen.', 7000); }
  else if (id === 'skate-end') { $('act-flip').hidden = true; ui.toast('Schön war\'s! ⛸️ Die Schlittschuhe liegen wieder auf der Bank.', 4000); }
  else if (id === 'carve-start') ui.toast(TOUCH ? '🧊 Motiv antippen, dann die leuchtenden Stellen antippen · ✕ = aufhören.' : '🧊 Klick oder 1–6 = Motiv · Klick, E oder Leertaste = Schlag · X = aufhören.', 3500);
  else if (id === 'carve-done') { ui.chime(); ui.confetti(); ui.toast(v.emoji + ' ' + v.done + ' aus Eis ist fertig und bleibt am Teich stehen!', 4000); }
  else if (id === 'glocken-win') ui.chime();
  else if (id === 'dosen-win') ui.confetti();
  else if (id === 'carve-quit') ui.toast('🧊 Pause an der Schnitzecke.', 2500);
  else if (id === 'curling-start') ui.toast((TOUCH ? '🥌 ◀ ▶ = Startplatz, dann Richtung und Kraft mit dem Knopf stoppen.' : '🥌 A/D = Startplatz, dann Richtung und Kraft mit E stoppen · B = beenden.') + (v.wins ? ' Deine Siege: ' + v.wins + ', bestes Spiel: ' + v.best + (v.best === 1 ? ' Punkt.' : ' Punkte.') : ' Gewinn auf Leicht, dann wartet Mittel!'), 5000);
  else if (id === 'curling-end') {
    const P = v.points + (v.points === 1 ? ' Punkt' : ' Punkte'), sum = ' (' + v.levelLabel + ' · Siege: ' + v.record.wins + ' von ' + v.record.games + ' Spielen)';
    const up = v.unlocked ? ' 🔓 Stufe ' + v.unlocked + ' ist jetzt frei!' : '';
    if (v.winner === 'you') { ui.chime(); ui.confetti(); ui.toast('🏆 Gewonnen mit ' + P + '! ' + v.name + ' zieht den Zylinder.' + up + sum, 8000); }
    else ui.toast(v.winner === 'cpu' ? '⛄ ' + v.name + ' gewinnt mit ' + P + '. Revanche?' + sum : '🥌 Unentschieden – kein Stock im Spiel.' + sum, 7000);
  }
  else if (id === 'snowfight-start') ui.toast((TOUCH ? '❄️ Kind antippen oder ❄️ drücken = werfen · Mauern geben Deckung, Bogenwürfen weichst du aus.' : '❄️ F, E oder Klick = werfen · Mauern geben Deckung, Bogenwürfen weichst du aus · B oder ✕ Verlassen = beenden.') + ' Treffer in Folge zählen mehr. ' + goal('schneeball'), 5000);
  else if (id === 'snowfight-end') {
    const pts = v.points + (v.points === 1 ? ' Punkt.' : ' Punkte.'), sum = (v.isBest && v.points ? ' Neuer Rekord!' : ' (Rekord: ' + v.record.best + ')') + ' ' + goal('schneeball');
    if (v.won) { ui.chime(); ui.confetti(); ui.toast('🏆 Durchgehalten! ' + pts + sum, 7000); }
    else ui.toast('🥶 Durchgefroren! ' + pts + sum + ' Revanche?' + (TOUCH ? '' : ' E = nochmal, B = verlassen.'), 7000);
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
  else if (id === 'fish-skates') ui.toast('Mit Schlittschuhen an den Füßen angelt es sich schlecht. Erst am Rand ausziehen! ⛸️', 4500);
  else if (id === 'fish') { ui.toast((v.emoji || '❓') + ' ' + v.text + (v.n === 5 ? ' Fünf Fänge – und kein einziger Fisch. Der Teich ist wohl eher ein Schuhgeschäft.' : ''), v.n === 5 ? 8000 : 5000); if (v.n === 5) ui.chime(); }
  else if (id === 'ride-start') ui.toast(TOUCH ? '🦌 Los geht\'s – einmal rund ums Dorf! Lehn dich zurück und schau dich um.' : '🦌 Los geht\'s – einmal rund ums Dorf! Maus = umschauen, E oder X = aussteigen.', 6000);
  else if (id === 'ride-end') ui.toast(v ? 'Danke fürs Mitfahren! 🦌✨ Die Rentiere freuen sich schon auf die nächste Runde.' : 'Ausgestiegen. 🦌 Der Schlitten fährt allein zur Haltestelle zurück.', 5000);
  else if (id === 'snowmobile-start' && v?.bike) ui.toast(TOUCH ? '🏍️ Snowbike! Joystick = Gas und Lenken. Turbo-Knopf halten + Gas aus dem Stand oder bei langsamer Fahrt = Wheelie.' : '🏍️ Snowbike! Shift + Gas (W) aus dem Stand oder bei langsamer Fahrt = Wheelie. Loslassen setzt den Ski wieder auf; E oder X = absteigen.', 7000);
  else if (id === 'snowmobile-start') ui.toast(TOUCH ? '🏍️ Brumm! Joystick = Gas und Lenken. Absteigen mit dem Knopf; an der Startlinie startet er ein Rennen. Mit Schwung über die Schneewellen springst du!' : '🏍️ Brumm! W = Gas, S = Bremse/rückwärts, A/D = lenken, Shift = Turbo, E oder X = absteigen. An der Startlinie im Westen startet E ein Rennen. Mit Schwung über die Schneewellen im Umland – je schneller, desto weiter fliegst du!', 7000);
  else if (id === 'race-start') ui.toast((TOUCH ? '🏁 Joystick = Gas und Lenken. ' : '🏁 W Gas · S Bremse · A/D lenken · Shift Turbo · X oder ✕ Verlassen = abbrechen. ') + 'Zwei Runden, durch jedes Tor – ausgelassene geben +3 s.' + ' Stufe ' + v.level + '. ' + goal('rennen'), 3600);   // nur während des Countdowns (Los nach 3,6 s) sichtbar, danach freie Sicht auf Startbogen und Strecke
  else if (id === 'race-lap') ui.toast('🏁 Runde ' + v.lap + ' geschafft: ' + raceTime(v.time), 3000);
  else if (id === 'race-miss') ui.toast('🚩 Tor ' + v.n + ' ausgelassen! Zeitstrafe insgesamt: +' + v.pen + ' s', 3500);
  else if (id === 'race-end') {
    const sum = ' ' + raceTime(v.total) + (v.pen ? ' (mit +' + v.pen * 3 + ' s Strafe)' : '') + (v.isBest ? ' – neuer Rekord! ' : ' · Rekord ' + raceTime(v.record.best) + '. ') + goal('rennen') + stufe(v, 'Flink und Frosti');
    if (v.rank === 1) { ui.chime(); ui.confetti(); ui.toast('🏆 Gewonnen!' + sum, 8000); }
    else ui.toast('🏁 Platz ' + v.rank + ' von 3.' + sum + ' · Sieger: ' + v.winner + '. Revanche?' + (TOUCH ? '' : ' E = nochmal, X = verlassen.'), 8000);
  }
  else if (id === 'ski-jump-hud') ui.holdToasts(v.on);
  else if (id === 'ski-gear') ui.toast((v.kind === 'board' ? '🏂 Brett angeschnallt! ' : '⛷️ Ski angeschnallt! ') + (TOUCH ? 'Knüppel quer = lenken, vor = Hocke, zurück = bremsen · 💨 halten = schneller · ⤴️ = springen · rechter Knüppel = umschauen. Lift: an die gelbe Linie, Knopf drücken.' : 'A/D lenken · W Hocke (schneller, in der Ebene anschieben) · Shift halten = noch schneller · S bremsen · Leertaste springen · Maus umschauen · E am Lift = einsteigen · X = abschnallen.'), 7500);
  else if (id === 'ski-off') ui.toast('Ausrüstung abgegeben. 🎿 Sie wartet am Verleih auf dich.', 3500);
  else if (id === 'ski-leave') ui.toast('🎿 Ski und Brett bleiben am Hang – sie stehen wieder im Verleih.', 4000);
  else if (id === 'lift-ride') { if (!v.kind && v.dir === 'up') ui.toast('🚡 Auch zu Fuß darfst du mitfahren – oben hast du einen herrlichen Blick.', 4000); }
  else if (id === 'gondel-ride') { if (v.to === 'schanze') ui.toast('🚠 Hinüber zum Turm: Unten am Schild wartet das Skispringen.', 4000); }
  else if (id === 'ski-run') {
    const sum = ' ' + raceTime(v.total) + (v.pen ? ' (mit +' + v.pen + ' s Strafe)' : '') + (v.isBest ? ' – neuer Rekord!' : ' · Rekord ' + raceTime(v.best)) + ' · ' + goal(v.kind === 'board' ? 'brett' : 'ski');
    if (!v.missed) { ui.chime(); if (v.isBest) ui.confetti(); ui.toast('🏁 Alle Tore!' + sum, 7000); } else ui.toast('🏁 Im Ziel: ' + v.ok + ' von 10 Toren.' + sum, 7000);
  }
  else if (id === 'sm-air') { if (v.t > 0.9) ui.toast('🏍️ Hui! ' + v.t.toFixed(1).replace('.', ',') + ' s in der Luft, ' + Math.round(v.dist) + ' m weit!', 2600); }
  else if (id === 'ski-trick') ui.toast('🤸 ' + v.name + ' – ' + v.pts + ' Punkte!', 3000);
  else if (id === 'ski-route') { ui.chime(); if (v.isBest) ui.confetti(); ui.toast((v.way === 'kamm' ? '🏔️ Über den ganzen Kamm: ' : '⛰️ Einmal um den Berg: ') + raceTime(v.time) + (v.isBest ? ' – neuer Rekord!' : ' · Rekord ' + raceTime(v.best)) + ' · ' + goal(v.way === 'kamm' ? 'kamm' : 'umfahrung'), 7000); }
  else if (id === 'ski-cup') skiCup(v);
  else if (id === 'ski-dorf') skiDorf(v);
  else if (id === 'ski-air') { if (v.t > 1.0) ui.toast('✈️ Was für ein Sprung! ' + v.t.toFixed(1).replace('.', ',') + ' s in der Luft.', 3000); }
  // Berggasthof am Gipfel (gasthof.js)
  else if (id === 'gasthof-hint') ui.toast(v, 5500);
  else if (id === 'gasthof-enter') { if (v.erst) ui.toast('🏔️ Berggasthof Gipfelgaudi: unten Schankraum, Zirbenstube und Kuchl, über die Stiege geht es zum Matratzenlager und auf die beiden Söller.', 7000); }
  else if (id === 'gasthof-glocke') ui.toast(v, 3500);
  else if (id === 'gasthof-schmarrn') { ui.chime(); ui.toast('🥞 Kaiserschmarrn! ' + v.text, 5000); }
  else if (id === 'gasthof-rutsche') ui.toast('🛞 ' + v.v + ' km/h! ' + v.text, 4500);
  // Terrasse vor dem Gasthof (apreski.js)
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
  else if (id === 'bully-start') ui.toast(TOUCH ? '🚜 Der Pistenbully brummt! Joystick vor/zurück = fahren, quer = lenken (er dreht auch im Stand). Aussteigen mit dem Knopf. Hinter dir bleibt frischer Kordsamt im Schnee.' : '🚜 Der Pistenbully brummt! W/S = vor/zurück, A/D = lenken (er dreht auch im Stand), Shift = schneller, E oder X = aussteigen. Hinter dir bleibt frischer Kordsamt im Schnee.', 7000);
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
    if (v.full) ui.toast((v.tool === 'axe' ? 'Baaaum fällt! 🌲💨 ' : 'Sauber gesägt! 🪚🌲 ') + 'Aber in der Hütte steht schon ein Baum – dieser hier wird Brennholz fürs Lagerfeuer und den Kamin. 🪵', 8000);
    else ui.toast(v.tool === 'axe' ? 'Baaaum fällt! 🌲💨 Fünf saubere Hiebe – ein echter Holzfäller! Jetzt kannst du ihn mitnehmen.' : 'Sauber gesägt! 🪚🌲 Ein gerader Schnitt wie vom Förster persönlich. Jetzt kannst du ihn mitnehmen.', 6000);
  }
  else if (id === 'grove-taken') {
    ui.confetti();
    ui.toast('🎄 Dein Baum steht jetzt in der Hütte – noch ganz nackig! Am Tisch daneben liegt Christbaumschmuck: nimm dir etwas und häng es an. Dein allererster selbst geschlagener Weihnachtsbaum! Weitere Bäume werden Brennholz.' + (v.back === 'axe' ? ' Die Axt steckt wieder im Hackklotz. 🪓' : v.back === 'saw' ? ' Die Säge hängt wieder am Gestell. 🪚' : ''), 8000);
  }
  else if (id === 'grove-wood') ui.toast('🪵 In der Hütte steht schon ein Baum – einer ist genug! Dieser Baum wird Brennholz fürs Lagerfeuer (schau mal auf den Holzstapel). Im Wäldchen wächst alles nach.', 6500);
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
  else if (id === 'husky-start') ui.toast('🛷 ' + goal('husky') + '. Genau durch die Mitte der Tore gibt Schwung!', 4000);
  else if (id === 'husky-end') { ui.chime(); if (v.record) ui.confetti(); ui.toast('🏁 Alle Tore in ' + fmtTime(v.time) + (v.record ? ' – neuer Rekord! 🏆' : ' · Rekord ' + fmtTime(v.best)) + ' · ' + goal('husky'), 7000); }
  else if (id === 'husky-quit') ui.toast(v.done ? '🐕 Brav, ihr Huskys! Das Gespann dreht jetzt wieder seine Runde.' : '🐕 Fahrt beendet. Der Schlittenwichtel übernimmt wieder.', 3500);
  else if (id === 'ice-start') ui.toast((TOUCH ? '🐧 Auf den Eisberg! Joystick vor = schieben, zur Seite = lenken. Eistore und Fische geben Schwung.' : '🐧 Auf den Eisberg! W = schieben, A/D = lenken. Eistore und Fische geben Schwung.') + ' Stufe ' + v.level + '.', 4200);
  else if (id === 'ice-end') { ui.chime(); if (v.rank === 1) ui.confetti(); ui.toast((v.rank === 1 ? '🏆 Gewonnen! Die Pinguine staunen. ' : '🐧 Platz ' + v.rank + ' von 3. Die Pinguine rutschen eben jeden Tag. ') + v.time.toFixed(1) + ' s' + (v.record ? ' – neue Bestzeit!' : '') + (v.gates ? ' · ' + v.gates + ' Eistore' : '') + (v.fish ? ' · ' + v.fish + ' 🐟' : '') + ' · ' + goal('pinguine') + stufe(v, 'Pip und Fine'), 7000); }
  else if (id === 'np-book-open') { onThing('np-book'); showGoldenBook({ stickers: album.list(), snowman: world.getProgress().snowman >= 3 ? state.progress?.snowman?.name : null, dedication: state.config.special?.goldenBook || '' }); }
  else if (id === 'np-post-open') openPost();
  else if (id === 'np-stamp') ui.chime();
  else if (id === 'pack-end') { ui.chime(); if (v.stars === 3) ui.confetti(); ui.toast('🎁 Fünf Geschenke verpackt! ' + '⭐'.repeat(v.stars) + ' · ' + fmtTime(v.time) + (v.record ? ' – neue Bestzeit!' : ' · Bestzeit ' + fmtTime(v.best)) + ' · ' + goal('packen'), 7000); }
  else if (id === 'pack-quit') ui.toast('🎁 Pause am Packtisch. Die Wichtel machen weiter.', 3000);
  else if (id === 'fly-end') { ui.chime(); ui.confetti(); ui.toast('🛷 Was für ein Flug!' + (v.drops ? ' ' + (v.drops === 1 ? 'Ein Päckchen ist' : v.drops + ' Päckchen sind') + ' im Dorf gelandet. 🎁' : ''), 7000); }
  else if (id === 'fly-quit') ui.toast('🛷 Früher gelandet. Der Schlitten steht wieder am Platz.', 3500);
  else if (id === 'np-ice') ui.toast('🧊 Huch, ist das glatt!', 2500);
  else if (id === 'pond-ice') ui.toast('🧊 Huch, ist das glatt! Ohne Schlittschuhe schlitterst du nur herum.' + (v?.skates ? ' Schlittschuhe liegen vorne am Ufer auf der Bank. ⛸️' : ''), 3500);
  else if (id === 'slide-start') { if (v.best) ui.toast('🛝 Sterne geben Schwung. ' + goal('rutsche'), 3500); }
  else if (id === 'slide-end') { ui.chime(); if (v.record || v.stars === v.of) ui.confetti(); ui.toast('🛝 Juhuu! Unten in ' + fmtTime(v.time) + ' mit ⭐ ' + v.stars + '/' + v.of + (v.record ? ' – neuer Rekord! 🏆' : ' · Rekord ' + fmtTime(v.best)) + ' · ' + goal('rutsche'), 7000); }
  else if (id === 'slide-quit') ui.toast('🛝 Abgestiegen. Die Rutsche wartet.', 3000);
  else if (id === 'trixi-end') { if (v.done) ui.chime(); ui.toast(v.done ? '✨ Weich gelandet! Trixi grinst: „Noch eine Runde?“' : '✨ Gelandet.', 3500); }
  else if (id === 'streich-start') ui.toast('🚨 Grantelbarts Streich! Folge dem Pfeil oben – ' + (TOUCH ? 'mit dem Knopf' : 'mit E') + ' sprichst du die Elfen an.', 8000);
  else if (id === 'streich-letter') { if (v.n === v.of) { ui.chime(); ui.toast('📜 Alle ' + v.of + ' verlorenen Zettel gefunden! Aber wo ist der Sack?', 5000); } }
  else if (id === 'streich-end') { ui.chime(); ui.confetti(); ui.toast('🎉 Weihnachten ist gerettet! Der Schlitten kann starten.', 8000); }
  else if (id === 'cafe-sit') ui.toast('🪑 Ein Platz am Fenster. ' + (TOUCH ? 'Knopf = trinken · wischen = umschauen · Joystick = aufstehen.' : 'E = trinken · Maus = umschauen · loslaufen oder X = aufstehen.'), 5500);
  else if (id === 'cafe-sip') ui.toast(v.text, 2800);
  else if (id === 'cafe-enter') ui.toast(v.first ? '☕ Willkommen im Café Zimtstern! Am Tresen bei Frau Zimt bestellen, dann am Fensterplatz genießen. Ein Platz am Ofen ist auch noch frei.' : v.drink ? '☕ Schön warm hier! Am Fensterplatz wartet noch dein ' + v.drink + '.' : '☕ Die Türglocke bimmelt. Es duftet nach Zimt!', v.first ? 7000 : 3000);
  else if (id === 'cafe-hint') ui.toast(v, 4500);
  else if (id === 'laden-enter') ui.toast(v.first ? '🎄 Willkommen bei Nussknacker & Stern! Schau ruhig ums Eck und die Stiegen hinauf – der Laden ist größer, als man denkt.' : '🎄 Schön, dass du wieder da bist. Es duftet nach Weihrauch.', 6000);
  else if (id === 'laden-hint') ui.toast(v, 4500);
  else if (id === 'sonnwend') ui.toast(v.text, 6500);   // Sonnwendfeuer (sonnwend.js): Aushang, Holzstoß, am Feuer wärmen
  else if (id === 'laden-bauble') ui.toast('🎄 Eine ' + v.name + ' – Herr Lametta hängt sie für dich an den Baum in der Christbaumstube (' + v.n + ').', 3800);
  else if (id === 'station-enter') ui.toast(v?.id === 'np-station' ? '🎅 Bahnhof Nordpol: warm und gemütlich. Frag den Wichtel am Schalter, wärm dich am Ofen oder warte auf der Bank.' : '🚉 Willkommen im Warteraum! Am Schalter fragen, am Ofen aufwärmen oder auf der Bank auf den Zug warten.', 6000);
  else if (id === 'station-hint') ui.toast(v, 4500);
  else if (id === 'cafe-in-sit') ui.toast('🪑 Ein Platz am Fenster. ' + (v.drink ? (TOUCH ? 'Knopf = trinken · wischen = umschauen · Joystick = aufstehen.' : 'E = trinken · Maus = umschauen · loslaufen oder X = aufstehen.') : 'Noch nichts bestellt? Am Tresen hilft Frau Zimt. ' + (TOUCH ? 'Joystick = aufstehen.' : 'Loslaufen oder X = aufstehen.')), 5000);
  else if (id === 'cafe-music') ui.toast('🎶 Die Spieluhr spielt „' + v + '“ – das Karussell dreht sich.', 4000);
  else if (id === 'fire-sit') ui.toast('🪵 Ein warmer Platz am Feuer. ' + (TOUCH ? 'Knopf = Hände wärmen · wischen = umschauen · Joystick = aufstehen.' : 'E = Hände wärmen · Maus = umschauen · loslaufen oder X = aufstehen.'), 5500);
  else if (id === 'fire-warm') ui.toast(v.text, 2800);
  else if (id === 'bookshop') ui.toast(v, 12000);
  else if (id === 'books-enter') ui.toast(v.first ? '📖 Willkommen in der Eulenfeder! Im Regal stöbern, die Eule fragen und im Sessel am Kamin ein Gedicht lesen.' : '📖 Die Ladenglocke bimmelt. Schön warm hier!', v.first ? 6500 : 2500);
  else if (id === 'books-read') ui.toast(innerWidth < 700 ? v.text : '📖 ' + v.author + ': „' + v.title + '“' + (v.first ? (TOUCH ? ' · Knopf = umblättern · Joystick = aufstehen' : ' · E = umblättern · loslaufen oder X = aufstehen') : ''), innerWidth < 700 ? 12000 : 4500);   // auf dem Handy ist die Schrift im Buch klein: das ganze Gedicht als Meldung
  else if (id === 'books-hint' || id === 'books-owl') ui.toast(v, 4500);
  else if (id === 'stall') ui.toast(v.text, 4000);
  else if (id === 'squirrel') { if (v.n === 1) ui.toast('🐿️ Knabber, knabber … die Nuss schmeckt!', 3500); else if (v.n === 3) ui.toast('🐿️ Es kennt dich jetzt und läuft nicht mehr weg.', 4000); }
  else if (id === 'fox') { if (v.n === 1) ui.toast('🦊 Ganz vorsichtig … der Schneefuchs lässt sich streicheln!', 4000); }
  else if (id === 'ways') ui.toast('🧭 ' + v.map((b) => b.name + ' ' + b.dist + ' m').join(' · '), 7000);
  else if (id === 'cabin-enter') ui.toast(v.first ? '🏡 Willkommen zu Hause! Hier darf man einfach bleiben: Holz nachlegen, aufs Sofa kuscheln, Kakao für zwei kochen, die Katze kraulen …' : v.cocoa ? '🏡 Schön, wieder da zu sein. Der Kakao wartet noch. ☕' : '🏡 Schön, wieder da zu sein.', v.first ? 7000 : 3000);
  else if (id === 'cabin-hint') ui.toast(v, 4000);
  else if (id === 'cabin-map') window.__openMap?.();
  else if (id === 'cabin-fire') ui.toast('🔥 Knacks – das neue Scheit fängt sofort Feuer.', 3000);
  else if (id === 'cabin-cocoa') ui.toast('☕☕ Zwei Becher Kakao stehen auf dem Tischchen. Ab aufs Sofa!', 4500);
  else if (id === 'cabin-sit') ui.toast(v.cocoa ? '🛋️ Gemütlich! Mit dem Knopf nimmst du einen Schluck, ein Blick auf den Teller, und es gibt Bretle. Loslaufen = aufstehen.' : '🛋️ Gemütlich! Das Feuer knistert. Auf dem Tischchen stehen Bretle, am Herd gibt es Kakao. Loslaufen = aufstehen.', 4500);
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
  else if (id === 'train-board') ui.toast(TOUCH ? '🎫 Willkommen an Bord! Joystick = durch die Wagen gehen, wischen = umschauen. Am Platz 🪑 hinsetzen, im Kakaowagen ☕ bestellen, 📣 pfeifen.' : '🎫 Willkommen an Bord! W A S D = gehen, Maus = umschauen, E = hinsetzen/bestellen, B = Becher abstellen/nehmen, Q = Pfeife, L = mitsingen, K = Fahrkarte, X = aussteigen.', v.first ? 9000 : 5000);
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
  else if (id === 'np-sled') { ui.chime(); ui.toast(v.first ? '❄️ Nanu – dieser Tunnel führt ja zum Nordpol! Fahr bis zur Siedlung, ' + (v.bell ? 'der Weihnachtsmann sitzt in der Werkstatt auf seinem Thron' : 'der Weihnachtsmann wartet am rot-weißen Pfahl') + '. Heim geht es durch den Berg oder mit dem Zug.' : '❄️ Wieder am Nordpol – auf dem geheimen Weg! Heim geht es durch den Berg oder mit dem Zug.', 8000); }
  else if (id === 'np-santa') ui.toast(TOUCH ? '🎅 Hör gut zu! ▶ = weiter.' : '🎅 Hör gut zu! E = weiter, X = vorspulen.', 4000);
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
  await loadModels(['kirche', 'owl', 'villager', 'reindeer', 'snowman', 'rabbit', 'bird', 'sleigh', 'houseroof', 'snowmobile', 'pistenbully', 'ridesleigh', 'catch', 'tools', 'decor', 'skates', 'bakery', 'blockhaus', 'fox', 'cat', 'squirrel', 'ox', 'donkey', 'sheep', 'baby', 'maria', 'josef', 'shepherd', 'shepherdess', 'angel', 'griesgram', 'funpark', 'maerchen', 'ibex', 'gondel', 'snowbike', 'gasthof'], (d, n) => progress(0.05 + 0.55 * d / n));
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
  const paintView = (on) => { document.body.classList.toggle('behind', on); $('btn-view').innerHTML = on ? '👀<span class="l"> Eigene Augen</span>' : '🎥<span class="l"> Von hinten</span>'; };   // Ansicht zu Fuß: aus den eigenen Augen oder hinter dem Wichtel
  try {
    world = createWorld($('scene'), {
      progress: state.admin ? undefined : state.progress,
      audio, special: state.config.special || {}, date: state.today, unlock: unlockArg(),
      quotes: state.config.quotes || [], names: state.config.names || [],
      onDoorClick,
      onNearDoor: (o) => {
        const b = $('interact');
        const b2 = $('interact2'); b2.hidden = !(TOUCH && o?.alt); if (o?.alt) b2.textContent = o.alt;   // zweite Aktion (am Rennstart: Absteigen, nach einem Rennen am Nordpol: Aufhören)
        if (!o) { b.hidden = true; return; }
        const label = o.kind === 'door' ? '🚪 Türchen ' + o.n + ' öffnen' : o.label;
        b.textContent = label; if (!TOUCH) b.appendChild(document.createElement('kbd')).textContent = 'E'; b.hidden = false;
      },
      onThing: (id, v) => onThing(id, v),
      onView: (on) => paintView(on),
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
  const save = () => { savePos(); medals(noteRecords()); }; noteRecords();
  setInterval(save, 2000); addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  // Kopfzeile blendet sich in Ruhe dezent aus (mehr Dorf, weniger Knöpfe)
  { let last = performance.now(); const act = () => { last = performance.now(); document.body.classList.remove('idle'); };
    for (const ev of ['pointerdown', 'pointermove', 'keydown', 'touchstart']) addEventListener(ev, act, { passive: true });
    setInterval(() => document.body.classList.toggle('idle', performance.now() - last > 7000 && world.getMode() === 'walk' && $('modal').hidden), 1000); }
  window.__advent = { world, audio, hints: hintsNow, onThing, musicInfo: ui.musicInfo };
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
  world.setDoorStates(state.doors);   // vor dem ersten Bild: danach sind die Plaketten gebündelt (buendel.js)
  await world.ready;   // Shader übersetzt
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
               : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · <kbd>Shift</kbd> rennen · Maus = umschauen (Klick ins Leere fängt sie, <kbd>Esc</kbd> gibt sie frei) · <kbd>E</kbd> benutzen · <kbd>Leertaste</kbd> hüpfen · <kbd>F</kbd> Schneeball · <kbd>X</kbd> Schneeengel; beendet auch Fahrten und Spiele und steht auf · <kbd>M</kbd> Karte · <kbd>V</kbd> von hinten / eigene Augen · <kbd>H</kbd> Hilfe · <kbd>P</kbd> Foto')
      + when('skate', '<h3 style="margin-top:14px">Schlittschuhlaufen</h3>Der ganze Teich ist Schlittschuhbahn. Zu Fuß schlitterst du dort hilflos herum (wie am Nordpol) – erst mit Schlittschuhen geht es kontrolliert. Die liegen am vorderen Ufer auf einer Bank. '
      + (TOUCH ? 'An der Bank den Knopf drücken = anziehen · Joystick = abstoßen · ' + (world.viewBehind ? 'Joystick seitlich' : 'umschauen') + ' = lenken · ⤴️ Sprung · 👼 Pirouette · am Rand überall wieder ausziehen'
               : '<kbd>E</kbd> an der Bank = anziehen · <kbd>W</kbd> abstoßen · <kbd>S</kbd> bremsen · ' + (world.viewBehind ? '<kbd>A</kbd><kbd>D</kbd>' : 'Maus') + ' = lenken · <kbd>Shift</kbd> kräftiger · <kbd>Leertaste</kbd> Sprung · <kbd>C</kbd> Pirouette · <kbd>Q</kbd> Rückwärtssalto · <kbd>E</kbd> am Rand oder <kbd>X</kbd> = ausziehen'))
      + '<h3 style="margin-top:14px">Glockenspiel 🔔</h3>Auf dem Weihnachtsmarkt hängen sechs Glocken an einem Holzgestell. ' + (TOUCH ? 'Den Knopf drücken' : '<kbd>E</kbd> drücken') + ', gut zuhören und hinschauen, dann die Glocken in derselben Reihenfolge ' + (TOUCH ? 'antippen' : 'anklicken oder mit <kbd>1</kbd>–<kbd>6</kbd> läuten') + '. Jede Runde kommt ein Ton dazu; wer das Lied lange genug spielt, erkennt es vielleicht. Einmal je Runde darfst du ' + (TOUCH ? '👂 nochmal hören' : 'mit <kbd>R</kbd> nochmal hören') + '. Es geht auch ganz ohne Ton: die Glocken leuchten und schwingen.'
      + '<h3 style="margin-top:14px">Dosenwerfen 🥫</h3>Auf dem Weihnachtsmarkt steht eine Wurfbude. ' + (TOUCH ? 'Den Knopf drücken, dann dorthin tippen, wohin der Schneeball fliegen soll (oder wischen).' : '<kbd>E</kbd> drücken, dann klicken – oder mit Pfeiltasten/<kbd>WASD</kbd> zielen und mit <kbd>Leertaste</kbd> werfen. <kbd>X</kbd> beendet.') + ' Drei Bälle je Runde: Sind alle Dosen unten, kommt die nächste, schwerere. Übrige Bälle geben Bonuspunkte.'
      + '<h3 style="margin-top:14px">Eisschnitzerei 🧊</h3>Am Ufer des Teichs, nahe der Schlittschuhbank, steht ein Eisblock mit Werkbank. Dort ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ', ein Motiv wählen (Stern, Schwan, Tannenbaum, Rentier, Eule oder Herz) und die leuchtenden Stellen ' + (TOUCH ? 'antippen (oder ⛏️)' : 'anklicken oder <kbd>E</kbd> bzw. <kbd>Leertaste</kbd> drücken') + ' – Schlag für Schlag kommt die Figur aus dem Eis. Sie bleibt stehen, bis du eine neue schnitzt.'
      + when('curling', '<h3 style="margin-top:14px">Eisstockschießen</h3>🥌 Gleich neben dem Teich liegt die Eisstockbahn (eigenes Eis mit Bande, vorne ein Durchgang), Gegner ist der Schneemann Eisbein (je 4 Stöcke, abwechselnd). Am Gestell oder an der Abwurfstelle '
      + (TOUCH ? 'den Knopf drücken · ◀ ▶ = Startplatz verschieben, Knopf = abwerfen · dann den pendelnden Richtungszeiger und den Kraftbalken mit dem Knopf stoppen · ✕ = beenden. ' : '<kbd>E</kbd> · <kbd>A</kbd><kbd>D</kbd> oder ◀ ▶ = Startplatz verschieben, <kbd>E</kbd> = abwerfen · dann den pendelnden Richtungszeiger und den Kraftbalken mit <kbd>E</kbd> stoppen · <kbd>B</kbd>, <kbd>X</kbd> oder ✕ = beenden. ')
      + 'Wer am nächsten an der Daube liegt, gewinnt; jeder eigene Stock, der näher ist als der beste gegnerische, zählt einen Punkt. '
      + 'Eisbein spielt in drei Stufen: Leicht, Mittel (frei nach einem Sieg auf Leicht) und Schwer (frei nach einem Sieg auf Mittel). Auf höheren Stufen spielt nur er besser, für dich bleibt alles gleich.')
      + when('snowfight', '<h3 style="margin-top:14px">Schneeballschlacht</h3>❄️ Am Dorfrand im Südwesten fordern dich die Kinder heraus (Schild: ' + (TOUCH ? 'Knopf drücken' : '<kbd>E</kbd>') + '). Die Kinder tauchen hinter ihren Schneemauern auf und holen aus (der Arm geht hoch). '
      + (TOUCH ? 'Kind antippen oder ❄️ = werfen · links ziehen = laufen · rechter Knüppel = umschauen · ✕ Verlassen = beenden. ' : '<kbd>F</kbd>, <kbd>E</kbd> oder Klick = werfen · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · <kbd>B</kbd>, <kbd>X</kbd> oder ✕ Verlassen = beenden. ')
      + 'Die hohen Mauern geben Deckung – aber mit der Zeit werfen die Kinder immer öfter, auch in hohem Bogen über die Mauer (roter Ring am Ziel): dann raus aus dem roten Ring! 60 Sekunden, drei Wärmepunkte ❤ – wie viele Treffer schaffst du?')
      + when('bakery', '<h3 style="margin-top:14px">Backstube</h3>🍪 Am Dorfrand steht ein Backhaus mit rauchendem Schornstein (auf der Karte ein Plätzchen). An der Tür ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' = hinein. Drinnen der Reihe nach: '
      + '<b>Arbeitstisch</b> – Teig ausrollen (' + (TOUCH ? 'Knopf gedrückt halten oder Nudelholz ziehen' : '<kbd>E</kbd> halten oder Nudelholz mit der Maus ziehen') + '), Form wählen und bis zu 6 Plätzchen ausstechen · '
      + '<b>Ofen</b> – Blech hinein, die Farbe beobachten und im goldenen Moment herausnehmen (es klingelt; zu lange = verkohlt) · <b>Verziertisch</b> – Guss und Streusel, Perlen oder Nüsse wählen, verzieren, dann einpacken. '
      + (TOUCH ? '✕' : '<kbd>X</kbd> oder ✕') + ' verlässt eine Station; hinaus geht es durch die Tür. Mit Plätzchen im Beutel kannst du draußen Dorfbewohnern und Schneemännern eins schenken. Der Stand bleibt gespeichert.')
      + when('train', '<h3 style="margin-top:14px">PolarXpress</h3>🚂 Am Dorfrand im Nordwesten liegt der Bahnhof (auf der Karte rot). Kommst du hin, fährt der Zug ein. Über die Treppe auf den Bahnsteig, an der offenen Tür '
      + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' = einsteigen. Einmal rund ums Dorf: über das Viadukt, durch den Wolfswald, am Teich vorbei und durch den Tunnel. '
      + (TOUCH ? 'Drinnen: Joystick = gehen (auch in den Kakaowagen), wischen = umschauen, an einem freien Platz 🪑 hinsetzen, an der Theke ☕ bestellen, am Tisch 🍽️ abstellen und ☕ wieder nehmen, über die Bühnen zwischen den Wagen gehen, 📣 pfeifen, 🎵 mitsingen, 🎶 Lieder aus/an, 🎫 Fahrkarte, 🛑 aussteigen. '
               : 'Drinnen: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> gehen, Maus = umschauen, <kbd>E</kbd> = hinsetzen / Kakao bestellen / Schluck trinken / pfeifen, <kbd>B</kbd> Becher abstellen / nehmen, <kbd>Q</kbd> Pfeife, <kbd>L</kbd> mitsingen (🎶 schaltet die Lieder der Fahrgäste aus und an), <kbd>K</kbd> Fahrkarte, <kbd>X</kbd> aufstehen bzw. aussteigen. ')
      + 'Nach jeder ganzen Runde locht der Schaffner einen Buchstaben in deine Fahrkarte – welches Wort kommt heraus?')
      + when('nordpol', '<h3 style="margin-top:14px">Zum Nordpol 🎅</h3>Jetzt (bis Jahresende) kannst du im Zug ein zweites Ziel wählen: 🎅 <b>Zum Nordpol</b>. Im Bergtunnel biegt der Zug ab; am Nordpol steigst du aus und gehst herum: Werkstatt mit Wichteln, Rentiere, großer Baum – und am rot-weißen Pfahl wartet der Weihnachtsmann. '
      + 'Zum Heimfahren an der Zugtür ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + '. Das silberne Glöckchen läutest du danach überall mit 🔔' + (TOUCH ? '.' : ' oder <kbd>G</kbd>.') + '<br>🐻‍❄️ Eisbären, 🦭 Walross und 🐧 Pinguine lassen sich streicheln, ebenso die 🐕 Huskys – das Gespann hält an, sobald du näher kommst. 🛷 Beim Schlittenwichtel darfst du das Gespann selbst lenken (' + (TOUCH ? 'Joystick: lenken, vor = schneller' : '<kbd>A</kbd><kbd>D</kbd> lenken, <kbd>W</kbd> schneller, <kbd>S</kbd> bremsen') + '): durch alle Fähnchentore auf Zeit. 🐧 Am Schild beim Eis startet das Wettrutschen gegen die Pinguine: vom Eisberg hinunter, durch Kurven und Eistore bis aufs Siegerpodest – und auch zu Fuß ist das Eis ganz schön glatt. Oben ziehen Rentiere mit Schlitten ihre Kreise, und das Nordlicht wechselt ständig seine Form.<br>📖 Am Pult neben dem Pfahl liegt das Goldene Buch: Darin steht, was du in diesem Dezember erlebt hast. 📮 Im Postamt liegen deine Wunschzettel – zum Abstempeln. 🧺 Neben der Werkstatt fährt ein Korblift zum Haus hinauf; von dort rutschst du in Schleifen wieder hinunter – lenken und Sterne sammeln. Triff auch Trixi, Jordi, Gilfi und den Eisbären Balbo – die Elfen haben Zauberkräfte: Jordi verwandelt sich, Gilfi lässt Päckchen schweben, und im funkelnden Kreis neben Trixi fliegst du mit ihr um die Kuppel. 🔴 Vorn am Schlitten steht Rudolph. 🕵️ Und hüte dich vor Grantelbart: Kurz vor dem Start heckt er einen Streich aus.<br>🎁 In der Werkstatt hilfst du am Packtisch: fünf Päckchen nach Wunschzettel – Spielzeug, Papier und Band im Regal anvisieren und ' + (TOUCH ? 'den Knopf drücken (oder direkt antippen)' : 'mit <kbd>E</kbd> oder Klick nehmen') + ', dann dreimal an der Schleife ziehen. 🛷 Und nach dem Glöckchen darfst du mitfliegen: Steig beim Weihnachtsmann in den Schlitten – es geht über euer Dorf. ' + (TOUCH ? 'Knopf = Päckchen abwerfen, wischen = umschauen.' : '<kbd>E</kbd> wirft Päckchen ab, Maus = umschauen, <kbd>X</kbd> landet.'))
      + '<h3 style="margin-top:14px">' + [on('skate') && 'Eisfischen', on('sleigh') && 'Rentierschlitten', 'Schneemobil'].filter(Boolean).join(', ').replace(/, (?=[^,]*$)/, ' und ') + '</h3>'
      + when('skate', '🎣 Am Eisloch im Teich die Angel auswerfen, bei Biss schnell ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' (was da wohl anbeißt …) · ')
      + when('sleigh', '🦌 An der Haltestelle am äußeren Ringweg wartet ein Rentierschlitten für eine Runde ums Dorf · ')
      + '🏍️ Am Dorfrand parken zwei Schneemobile (ein blaues, getuntes im Osten – schneller, aber nicht rennberechtigt – und eines an der Rennstrecke im Westen), an der Sprungschanze drei weitere und ein Snowbike (spritziger als alle anderen; ' + (TOUCH ? 'Turbo-Knopf' : '<kbd>Shift</kbd>') + ' + Gas aus dem Stand oder bei langsamer Fahrt = Wheelie): ' + (TOUCH ? 'Joystick = Gas und Lenken' : '<kbd>W</kbd> Gas · <kbd>S</kbd> Bremse · <kbd>A</kbd><kbd>D</kbd> lenken · <kbd>Shift</kbd> Turbo · <kbd>E</kbd>/<kbd>X</kbd> absteigen')
      + '<h3 style="margin-top:14px">Skihang ⛷️🏂</h3>Im Norden hinter Bahnhof und Häuschen (auf der Karte ⛷️) liegt ein Hang mit Sessellift. Am Verleih Ski oder Snowboard nehmen, an der gelben Linie ' + (TOUCH ? 'den Knopf 🚡 drücken' : '<kbd>E</kbd>') + ' – der Sessel kommt von hinten, oben steigst du von selbst aus. '
      + (TOUCH ? 'Knüppel quer = lenken, nach vorn = Hocke (schneller, in der Ebene anschieben), zurück = bremsen · 💨 halten = noch schneller · ⤴️ springen · rechter Knüppel = umschauen · ✕ = abschnallen. ' : '<kbd>A</kbd><kbd>D</kbd> lenken · <kbd>W</kbd> Hocke/anschieben · <kbd>Shift</kbd> halten = schneller · <kbd>S</kbd> bremsen · <kbd>Leertaste</kbd> springen · <kbd>X</kbd> abschnallen. ')
      + 'Die Abfahrt ist lang: oben beginnt vor dem ersten Tor die Zeit für den Torlauf (10 Tore, ausgelassene +2 s), auf halber Höhe links wartet eine große Schanze. Westlich der Piste liegt der <b>Funpark</b> mit Schanzen, Boxen und Rails: Über die kleine Schneerampe kommst du drauf, dann mit links/rechts die <b>Balance</b> halten (der Zeiger soll in der Mitte bleiben), ⤴️ bzw. Leertaste springt ab. Bei den Schanzen: in der Luft lenken = drehen, zurück = Salto, ⤴️ bzw. Leertaste = Griff – vor der Landung fertig werden! Vom Lift geht es oben geradeaus: links zu Torlauf und Funpark, rechts zur <b>Umfahrung</b> um den Berg und zum <b>Kammweg</b> oben über den Grat. Zu Fuß fährt der Lift auch – und oben wieder ins Tal.'
      + '🎿 <b>Skisprung</b>: Vom äußeren Ringweg im Osten führt ein Laternenweg hinter dem Ostkamm zur Arena; vom Gipfel kommst du mit der 🚠 <b>Schanzenbahn</b> hin. An der Arena (auf der Karte 🎿) stehen Tribünen, und dort springen auch andere. Unten bringt dich der Schrägaufzug hinauf, im Turm der gläserne Aufzug zum Start: jeweils ' + (TOUCH ? 'den Knopf drücken, ✕' : '<kbd>E</kbd>, <kbd>X</kbd>') + ' überspringt die Fahrt (Ski oder Brett sind nicht nötig). <b>Anlauf:</b> mit ' + (TOUCH ? 'dem Knüppel nach vorn/zurück' : '<kbd>W</kbd><kbd>S</kbd>') + ' die Hocke im grünen Bereich halten – das Tempo steht oben. <b>Absprung:</b> ' + (TOUCH ? '⤴️' : '<kbd>Leertaste</kbd>') + ' kurz vor der Kante – je näher, desto besser, zu spät ist ein Sturz. <b>Flug:</b> mit ' + (TOUCH ? 'dem Knüppel links/rechts' : '<kbd>A</kbd><kbd>D</kbd>') + ' die Balance halten – wackeln die Ski zur Seite, gegenhalten. <b>Landung:</b> in der letzten Sekunde schrumpft ein Kreis; ' + (TOUCH ? '⤴️' : '<kbd>Leertaste</kbd>') + ', wenn er die Mitte erreicht – zu früh verkürzt den Sprung, zu spät ist ein Sturz! Verlassen: ' + (TOUCH ? '✕' : '<kbd>X</kbd>') + '.'
      + '<h3 style="margin-top:14px">Gletscherpfad 🧊</h3>Am Ende des Skiwegs (auf der Karte 🧊) beginnt ein Wanderweg in Kehren außen um den Ostkamm. Oben quert er einen halb zugefrorenen Bach: ' + (TOUCH ? 'mit dem Sprungknopf' : 'mit <kbd>Leertaste</kbd>') + ' von Stein zu Stein hüpfen – Felsen halten, Eisschollen kippen nach einer Sekunde, ins Wasser fällst du ohne Folgen. Dahinter wartet die Gletscherhöhle mit leuchtendem Eis; ganz hinten wohnt der Schneetroll Brummel. '
      + '<h3 style="margin-top:14px">Berggasthof Gipfelgaudi 🎉</h3>Oben am Gipfel (auf der Karte 🎉) steht ein Gasthof mit zwei Stockwerken zum Hineingehen. Drinnen: auf der Ofenbank sitzen, in der Kuchl Kaiserschmarrn machen, am Glockenseil ziehen. Über die Stiege geht es zum Matratzenlager, zum Söller mit dem Fernrohr und zur Reifenrutsche. Aufhören mit ' + (TOUCH ? 'dem Knopf oder dem Knüppel' : '<kbd>X</kbd> oder Loslaufen') + '. Ein Laternenweg führt weiter zur Schanzenbahn. Auf der Terrasse spielt Akkordeon-Toni, die Leute tanzen. An der Schirmbar gibt es Kakao und Kinderpunsch (ohne Alkohol). '
      + 'Auf der Tanzfläche ' + (TOUCH ? 'den Knopf' : '<kbd>E</kbd>') + ' drücken und mittanzen: Toni zählt vor, dann 16 Schläge im Takt klatschen. An der Bühne: Musikwunsch (Polka, Disco, Walzer) oder Applaus; am Stehtisch rechts startest du eine Schunkelrunde. Die Musik hört man nur in der Nähe.'
      + '<h3 style="margin-top:14px">Schneemobil-Rennen 🏁</h3>Am Dorfrand im Westen parkt das Schneemobil an der Startlinie (auf der Karte ein Zielflaggen-Zeichen) – daneben warten der Schneemann Frosti und Wichtel Flink auf ihren eigenen Mobilen. Aufsteigen, dann ' + (TOUCH ? 'den Knopf 🏁 drücken' : '<kbd>E</kbd> drücken') + ': Die Ampel zählt herunter, danach zwei Runden durch sieben Slalomtore (rot/blau) über die Westschleife – durch einen Bogen des Viadukts und unter einer Gleisbrücke hindurch. Ein ausgelassenes Tor gibt <b>+3 s</b> Zeitstrafe, nur der Reihe nach gefahrene Strecke zählt (Abkürzen bringt nichts); die Schanze kurz nach dem Start kann man springen. '
      + (TOUCH ? 'Joystick = Gas und Lenken · ✕ Verlassen = abbrechen. ' : '<kbd>W</kbd> Gas · <kbd>S</kbd> Bremse · <kbd>A</kbd><kbd>D</kbd> lenken · <kbd>Shift</kbd> Turbo · <kbd>X</kbd> oder ✕ Verlassen = abbrechen. ') + 'Rundenzeiten, Platz und dein Rekord stehen oben; am Ende gibt es „Nochmal“.'
      + when('grove', '<h3 style="margin-top:14px">Weihnachtsbaum selbst schlagen</h3>🌲 Im Tannenwäldchen am Dorfrand (Trampelpfad vom äußeren Ringweg) liegen am Hackklotz eine 🪓 Axt und eine 🪚 Handsäge. '
      + (TOUCH ? 'Werkzeug nehmen, an einer Tanne den Knopf drücken: mit der Axt ist jeder Druck ein Hieb, die Säge sägt, solange du den Knopf hältst. ' : 'Werkzeug nehmen, an einer Tanne <kbd>E</kbd>: mit der Axt ist jeder Druck ein Hieb, die Säge sägt, solange du <kbd>E</kbd> hältst. ')
      + 'Loslaufen macht eine Pause. Den gefällten Baum mitnehmen – er steht dann geschmückt in der Hütte (jeder weitere Baum wird Brennholz).'
      + '<h3 style="margin-top:14px">Christbaum schmücken</h3>🎄 Neben den Bäumen steht ein Tisch mit Schmuck. Schau auf ein Teil und ' + (TOUCH ? 'drück den Knopf' : 'drück <kbd>E</kbd>') + ' = nehmen, dann an einem Baum anbringen. '
      + 'Kugeln (3×), Zuckerstangen und Lebkuchen (je 2×) kommen rundenweise dazu; Lichterkette, Lametta und Spitze je einmal. Dasselbe Teil an einem vollen Baum nimmt es wieder ab. '
      + '🥒 Die Weihnachtsgurke gibt es nur ein einziges Mal – versteck sie gut!')
      + (Object.entries(world.unlocks().open).some(([k, o]) => !o && k !== 'nordpol') ? '<h3 style="margin-top:14px">Bald im Dorf</h3>⏳ Manches öffnet erst im Lauf des Dezembers. Wo ein kleines Schild hängt, schau später wieder vorbei! ❄️' : '')
      + '<h3 style="margin-top:14px">Rentierflug 🦌</h3>Am Glühweinstand gibt es in der Mitte eine Tasse Punsch zum Mitnehmen (macht nicht beschwipst). Gib sie einem großen Rentier – in der Herde draußen, Rudolf, Blitzen oder Donner im Dorf' + (on('sleigh') ? ', Komet oder Tänzer am Schlitten' : '') + ' –, dann steigst du auf und fliegst selbst: '
      + (TOUCH ? 'Knüppel = lenken und Tempo · ⬆️ ⬇️ = steigen und sinken · 🎁 = Geschenk abwerfen · 🛬 = landen und absteigen · wischen = umschauen. ' : '<kbd>W</kbd>/<kbd>S</kbd> Tempo · <kbd>A</kbd>/<kbd>D</kbd> lenken · <kbd>Leertaste</kbd> steigen · <kbd>Shift</kbd> sinken · <kbd>E</kbd> Geschenk abwerfen · <kbd>X</kbd> oder <kbd>L</kbd> landen · Maus = umschauen. ')
      + 'Danach fliegt das Rentier allein an seinen Platz zurück. Mit Schwips wird nicht geflogen.'
      + '<h3 style="margin-top:14px">Leben im Dorf</h3>☕ Ins Café Zimtstern kann man hineingehen: am Tresen bei Frau Zimt bestellen (die Kaffeemaschine zischt), dann am Fensterplatz trinken und dem Schnee zuschauen – dazu klingeln, Trinkgeld geben, die Spieluhr aufziehen, die Schneekugel schütteln, mit den Gästen plaudern und sich am Kachelofen wärmen. Am Tischchen vor dem Café kannst du dich ebenfalls hinsetzen, Kakao trinken und dem Dorf zuschauen, 🪵 auf die Baumstämme am Lagerfeuer ebenso (und die Hände wärmen), in der Buchhandlung 📖 (hineingehen, bei der Eule im Regal stöbern und im Lesesessel am Kamin lesen) Wintergedichte, auf dem Weihnachtsmarkt darf man probieren und stöbern. 🧭 Rund um den Platz stehen drei kleine Wegweiser, jeder zeigt in seine Richtung. ✉️ In den Briefkasten kommt dein Wunschzettel – am nächsten Tag liegt die Antwort vom Weihnachtsmann darin. 🦊 Schneefüchse lassen sich streicheln, wenn man langsam kommt. ⛷️ Die Skilangläufer drehen ihre Runde um das Dorf. Füchse und Läufer reagieren auch aufs Antippen, auf Schneebälle, Fahrzeuge und das Glöckchen – und die Läufer freuen sich über ein Plätzchen.'
      + ' 🧚 Vor Heiligabend meldet sich jeden zweiten Tag jemand aus dem hohen Norden – such das ✉-Zeichen auf der Karte. Gelesene Grüße liegen auch im Briefkasten.'
      + '<h3 style="margin-top:14px">Unser Häuschen 🏡</h3>Etwas außerhalb, hinter dem großen Baum, steht ein Blockhaus nur für euch (auf der Karte ein Häuschen, auch der Dorfwegweiser zeigt hin). An der Tür ' + (TOUCH ? 'den Knopf drücken' : '<kbd>E</kbd>') + ' = hinein. Drinnen: 🔥 Holz nachlegen · ☕ Kakao für zwei kochen und auf dem 🛋️ Sofa trinken (loslaufen' + (TOUCH ? '' : ' oder <kbd>X</kbd>') + ' = aufstehen) · 🍪 Bretle vom Teller naschen (auch vom Sofa aus: auf den Teller schauen; ist er leer, kommen zuerst deine selbst gebackenen aus dem Beutel darauf) · 🐈 Katze kraulen · 🎄 Baumlichter umschalten · 🎶 Schallplatte auflegen · 🪟 aus dem Fenster schauen · 📖 im Regal stöbern.'
      + when('krippe', '<h3 style="margin-top:14px">Lebende Krippe ⭐</h3>Am Stall (auf der Karte ★) kommt alle paar Tage etwas dazu – bis an Heiligabend das Kind in der Krippe liegt. Tiere lassen sich streicheln, an der Krippe hörst du die Weihnachtsgeschichte.')
      + '<h3 style="margin-top:14px">Laternenumzug 🏮</h3>Alle paar Minuten ziehen Dorfbewohner mit Laternen singend durchs Dorf' + (on('krippe') ? ' zur Krippe' : ' zum Weihnachtsmarkt') + ' und wieder heim. Am Laternenständer beim Dorfplatz (auf der Karte 🏮) kannst du ihn jederzeit starten. Nimm dir eine Laterne (dort oder unterwegs), lauf mit und sing mit (' + (TOUCH ? '🎵' : '<kbd>L</kbd> oder 🎵') + ').'
      + '<h3 style="margin-top:14px">Sammelheft 📔</h3>Für vieles, was du erlebst, gibt es einen Sticker. ' + (TOUCH ? 'Du findest es im Menü ☰.' : '<kbd>J</kbd> oder im Menü ☰ öffnet das Heft.') + ' Ganz oben im Heft stehen deine Rekorde aus allen Spielen.'
      + '<h3 style="margin-top:14px">Türchen</h3>Nur das heutige und die vergangenen Türchen lassen sich öffnen. Auf der Karte leuchten sie gelb.'
      + '<h3 style="margin-top:14px">Geheimnisse</h3><ul style="margin:6px 0 0 18px;padding:0">'
      + '<li>Manches im Dorf glitzert – und manches nur am Himmel.</li><li>Nicht alle Bewohner tragen Mützen.</li><li>Der Weihnachtsmann fliegt öfter vorbei. Vielleicht hat er etwas dabei?</li>'
      + '<li>Es gibt sieben goldene Sterne.</li><li>Auf dem Platz steht einiges, was man benutzen kann.</li><li>Ein alter Computer-Zaubertrick bringt Stimmung (Pfeiltasten und zwei Buchstaben).</li></ul></div>';
    const nav = document.createElement('nav'); nav.className = 'help-nav'; nav.setAttribute('aria-label', 'Abschnitte');
    for (const h of $('modal-body').querySelectorAll('h3')) { const b = nav.appendChild(document.createElement('button')); b.textContent = h.textContent; b.onclick = () => h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    $('modal-body').prepend(nav);
    $('modal').hidden = false;
  });

  // Menü: ein Dialog mit Hilfe und Einstellungen; die eigentlichen Knöpfe (#hud-menu, unsichtbar) bleiben die Quelle der Funktionen
  const modalOpen = (icon, day, title, html) => { $('modal-icon').textContent = icon; $('modal-day').textContent = day; $('modal-title').textContent = title; $('modal-body').innerHTML = html; $('modal').hidden = false; };
  let hudNav = 'karte'; try { if (localStorage.getItem('hudNav') === 'kompass') hudNav = 'kompass'; } catch { /* egal */ }
  const showSettings = () => {
    modalOpen('⚙️', 'Menü', 'Einstellungen', '<div class="text-block" style="font-size:16px;line-height:1.6"><h3>Grafik</h3><select id="gfx" aria-label="Grafikqualität" style="width:100%;padding:8px;border-radius:8px;font:inherit">' + [['auto', 'Automatisch (passt sich dem Gerät an)'], ['hoch', 'Hoch (für starke Rechner)'], ['gut', 'Gut (für normale Rechner)'], ['mittel', 'Mittel (für gute Handys)'], ['niedrig', 'Niedrig (für schwache Geräte)']].map(([v, t]) => '<option value="' + v + '"' + (world.getGraphics() === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>'
      + '<h3 style="margin-top:14px">Wegweiser</h3><select id="set-nav" aria-label="Karte oder Kompass anzeigen" style="width:100%;padding:8px;border-radius:8px;font:inherit">' + [['karte', 'Runde Karte'], ['kompass', 'Kompass']].map(([v, t]) => '<option value="' + v + '"' + (hudNav === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>'
      + '<h3 style="margin-top:14px">Hüttengaudi</h3><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer"><input id="set-strobo" type="checkbox" style="width:20px;height:20px;flex:none;margin-top:3px;accent-color:#ffc83d"' + (strobeOn() ? ' checked' : '') + '><span>Strobo-Licht<br><small style="opacity:.75">⚠️ Flackerndes Licht an der Hütte bei Disco-Musik – ausschalten, wenn du darauf empfindlich reagierst.</small></span></label>'
      + '<h3 style="margin-top:14px">Lautstärke</h3><input id="vol" type="range" min="0" max="100" value="' + Math.round(audio.getVolume() * 100) + '" aria-label="Lautstärke" style="width:100%;accent-color:#ffc83d"><div class="menu-list" id="set-list" style="margin-top:14px"></div></div>');
    $('gfx').addEventListener('change', (e) => world.setGraphics(e.target.value));
    $('set-nav').addEventListener('change', (e) => { hudNav = e.target.value; try { localStorage.setItem('hudNav', hudNav); } catch { /* egal */ } });
    $('set-strobo').addEventListener('change', (e) => setStrobe(e.target.checked));
    $('vol').addEventListener('input', (e) => { const v = e.target.value / 100; audio.start(); audio.setVolume(v); ui.setMusicVolume(v); });
    for (const id of ['btn-sound', 'btn-music']) proxy($('set-list'), id);
  };
  // Knopf im Menü, der den (unsichtbaren) HUD-Knopf auslöst und seine Beschriftung spiegelt
  const proxy = (list, id) => { const src = $(id); if (src.hidden) return; const b = list.appendChild(document.createElement('button')), paint = () => { b.innerHTML = src.innerHTML + ' ' + (['btn-mode', 'btn-today', 'btn-view'].includes(id) ? '' : src.title); };
    paint(); b.onclick = () => { if (['btn-mode', 'btn-view', 'btn-photo', 'btn-today'].includes(id)) $('modal').hidden = true; src.click(); setTimeout(paint, 50); }; };
  $('btn-menu').addEventListener('click', () => {
    modalOpen('☰', 'Adventskalender', 'Menü', '<div class="menu-list" id="mn-list"><button id="mn-help">❓ Hilfe</button><button id="mn-set">⚙️ Einstellungen</button></div>');
    $('mn-help').onclick = () => $('btn-help').click(); $('mn-set').onclick = showSettings;
    for (const id of ['btn-today', 'btn-mode', ...(world.getMode() === 'walk' ? ['btn-view'] : []), 'btn-photo', 'btn-full']) proxy($('mn-list'), id);
    const li = $('mn-list');
    if (album) { const b = li.insertBefore(document.createElement('button'), li.firstChild); b.textContent = '📔 Sammelheft ' + album.count() + '/' + album.total; b.onclick = showAlbum; }
    if (starsInfo?.found) { const d = li.appendChild(document.createElement('div')); d.className = 'menu-info'; d.textContent = 'Goldene Sterne: ' + '★'.repeat(starsInfo.found) + '☆'.repeat(Math.max(0, starsInfo.total - starsInfo.found)); }
  });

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
  addEventListener('keydown', (e) => { if (e.code === 'KeyH' && !e.target.closest?.('input, textarea') && $('modal').hidden && $('intro').hidden) $('btn-help').click(); });

  // Foto
  const takePhoto = async () => { const b = await world.photo(); const fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'adventsdorf-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); ui.toast('📷 Foto gespeichert!', 2500); };
  $('btn-photo').addEventListener('click', takePhoto);
  addEventListener('keydown', (e) => { if (e.code === 'KeyP' && !e.target.closest?.('input, textarea') && $('modal').hidden && $('intro').hidden) takePhoto(); });
  // Wegweiser am Bildschirmrand: runde Karte oder Kompassstreifen (Einstellungen); Antippen oder M öffnet die große Karte
  const PIN_KEY = 'mapPin';
  let pin = null; try { pin = JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); } catch { /* egal */ }
  const setPin = (p) => { pin = p; try { if (p) localStorage.setItem(PIN_KEY, JSON.stringify(p)); else localStorage.removeItem(PIN_KEY); } catch { /* egal */ } };
  const openMap = () => openBigMap({ world, state, todayDoor, getPin: () => pin, setPin,
    goDoor: (n) => world.focusDoor(n, 0.05), goCabin: () => { const c = world.features.cabin; if (c) world.setPlayer(c.door.x, c.door.z, c.outYaw); } });
  window.__openMap = openMap; window.__closeMap = closeBigMap;
  world.setCabinMap((g, S) => drawMap(g, S, { world, doors: state.doors, today: todayDoor(), pin, player: world.mapPlayer?.() || world.getPlayer() }));
  startMiniMap({ world, state, todayDoor, getPin: () => pin, active: () => hudNav === 'karte' });
  // Kompassstreifen oben: Himmelsrichtungen, Häuschen, heutige Hütte und der eigene Punkt
  { const cv = $('compass'), g = cv.getContext('2d'), W = cv.width, H = cv.height, half = Math.PI * 0.75, feat = world.features;   // sichtbar: ±135°
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const draw = () => {
      cv.hidden = hudNav !== 'kompass' || world.getMode() !== 'walk'; if (cv.hidden || document.hidden) return;
      const pl = world.mapPlayer?.() || world.getPlayer(), X = (rel) => W / 2 - rel / half * (W / 2 - 16);   // links vom Blick = positiver Winkel
      const rel = (x, z) => wrap(Math.atan2(-(x - pl.x), -(z - pl.z)) - pl.yaw), dist = (x, z) => Math.hypot(x - pl.x, z - pl.z);
      g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let d = 0; d < 360; d += 15) { const r = wrap(d * Math.PI / 180 - pl.yaw); if (Math.abs(r) > half) continue; const x = X(r), c = d % 90 === 0; g.strokeStyle = c ? '#ffffffaa' : '#ffffff44'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, H - 2); g.lineTo(x, H - (c ? 7 : 5)); g.stroke(); }
      g.font = 'bold 13px system-ui, sans-serif'; for (const [t, dx, dz] of [['N', 0, -1], ['O', 1, 0], ['S', 0, 1], ['W', -1, 0]]) { const r = rel(pl.x + dx, pl.z + dz); if (Math.abs(r) > half) continue; g.fillStyle = t === 'N' ? '#ff8a7a' : '#ffffffcc'; g.fillText(t, X(r), 9); }
      const mark = (x, z, draw1) => { let r = rel(x, z), edge = Math.abs(r) > half; if (edge) r = Math.sign(r) * half; draw1(X(r), edge, dist(x, z)); };
      const label = (px, d) => { g.fillStyle = '#ffffffdd'; g.font = '10px system-ui, sans-serif'; g.fillText(d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm', px, H - 6); };
      const disc = (px, edge, fill, txt, col) => { g.globalAlpha = edge ? 0.55 : 1; g.fillStyle = fill; g.beginPath(); g.arc(px, 25, 10, 0, 7); g.fill(); g.fillStyle = col; g.font = 'bold 12px system-ui, sans-serif'; g.fillText(txt, px, 26); g.globalAlpha = 1; };
      if (pin) mark(pin.x, pin.z, (px, e, d) => { g.font = '17px system-ui, sans-serif'; g.globalAlpha = e ? 0.55 : 1; g.fillText('📍', px, 25); g.globalAlpha = 1; label(px, d); });
      if (feat.cabin) mark(feat.cabin.x, feat.cabin.z, (px, e, d) => { g.font = '19px system-ui, sans-serif'; g.globalAlpha = e ? 0.55 : 1; g.fillText('🏡', px, 25); g.globalAlpha = 1; label(px, d); });
      const t = todayDoor(), td = t && state.doors.find((x) => x.n === t); if (td && !td.opened) { const h = world.houseInfo(t); mark(h.x, h.z, (px, e, d) => { disc(px, e, '#ffd25a', String(t), '#3a2400'); label(px, d); }); }
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(W / 2, 17); g.lineTo(W / 2 - 3, 12); g.lineTo(W / 2 + 3, 12); g.fill();   // Mittelmarke
    };
    const loop = () => { draw(); requestAnimationFrame(loop); }; loop(); }   // jedes Bild statt 10×/s: sonst ruckelt es beim Drehen
  for (const id of ['minimap', 'compass']) $(id).addEventListener('click', () => (isMapOpen() ? closeBigMap() : openMap()));
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.target.closest?.('input, textarea') && $('modal').hidden && $('intro').hidden) (isMapOpen() ? closeBigMap() : openMap()); });
  const sb = $('btn-sound'); const paintSound = () => { sb.textContent = audio.isMuted() ? '🔇' : '🔊'; sb.title = audio.isMuted() ? 'Ton an' : 'Ton aus'; }; paintSound();
  sb.addEventListener('click', () => { audio.start(); audio.setMuted(!audio.isMuted()); paintSound(); });
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => audio.start(), { once: true, capture: true });   // Hook für automatische Tests
  if (state.admin) ui.showAdmin(state, { reload: refresh });

  $('interact').addEventListener('click', () => world.interact());
  $('interact2').addEventListener('click', () => { $('interact2').hidden = true; world.interactAlt(); });
  { const ib = $('interact'), off = () => world.interactHold(false);   // gedrückt halten (Säge im Tannenwäldchen)
    ib.addEventListener('pointerdown', () => world.interactHold(true)); ib.addEventListener('contextmenu', (e) => e.preventDefault()); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) ib.addEventListener(ev, off); }
  // pointerdown statt click: reagiert sofort und auch, während der andere Daumen den Laufknüppel hält (Mehrfingerbedienung)
  for (const [id, fn] of [['act-throw', () => world.throwBall()], ['act-jump', () => world.jump()], ['act-angel', () => world.angel()], ['act-flip', () => world.backflip()]]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
  $('btn-view').addEventListener('click', () => world.toggleView()); paintView(world.viewBehind);
  $('btn-mode').addEventListener('click', () => world.setMode(world.getMode() === 'walk' ? 'orbit' : 'walk'));
  const startMusic = ui.setupMusic(state.config.music);
  audio.onForeground(ui.duckMusic);
  $('btn-today').addEventListener('click', () => { const t = todayDoor(); if (t) world.focusDoor(t); else ui.toast('Noch ist kein Türchen offen – bald geht es los! 🎄'); });

  ui.showIntro(state.config, (fresh) => {
    startMusic?.();
    const preview = new URLSearchParams(location.search);
    if (preview.has('stil')) {
      world.setMode('walk');
      world.toggleView(true);
      const market = preview.get('pflaster') === 'markt' ? world.villageInfo().market : null;
      if (preview.has('eisstock')) {
        const { rink } = world.features;
        world.setPlayer(rink.x0-5.8*rink.ax,rink.z0-5.8*rink.az,Math.atan2(-rink.ax,-rink.az),-.24);
      } else if (preview.has('lichtung')) {
        world.setPlayer(19.4, 44.2, -1.14, -.105);
      } else if (market) {
        world.toggleView(false);
        const angle = Math.atan2(-market.x, -market.z);
        world.setPlayer(market.x * .87, market.z * .87, angle, -.25);
      } else if (preview.get('pflaster') === 'baum') {
        world.setPlayer(8.1, 4, 1.08, -.22);
      } else if (preview.has('see')) {
        const p = world.features.pond, d = p.r + 1.6;
        world.setPlayer(p.x - p.az*d, p.z + p.ax*d, Math.atan2(-p.az, p.ax), -.08);
      } else if (preview.get('weg') === 'probe') {
        const way=world.schanzenweg().way, a=way.at(4), b=way.at(11);
        world.setPlayer(a.x,a.z,Math.atan2(a.x-b.x,a.z-b.z),-.08);
      } else if (preview.has('weg')) {
        const way=world.schanzenweg().way, a=way.at(143), b=way.at(131);
        world.setPlayer(a.x,a.z,Math.atan2(a.x-b.x,a.z-b.z),-.08);
      } else world.setPlayer(7.5, 25.95, 1.735, -0.08);
      fitting(world);
      window.__posReady();
      return;
    }
    const t = todayDoor();
    let saved = null; try { saved = JSON.parse(localStorage.getItem('pos') || 'null'); } catch { /* egal */ }
    const newest = state.doors.filter((d) => d.unlocked).pop(), waiting = newest && !newest.opened;   // nur das neueste: ein früher verpasstes zieht nicht bei jedem Neuladen dorthin
    if (!fresh && !waiting && saved && Math.hypot(saved.x, saved.z) < 120 && world.getMode() === 'walk') world.setPlayer(saved.x, saved.z, saved.yaw, saved.pitch);   // Neuladen: dort weitermachen, wo man war – außer das heutige Türchen ist noch zu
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
