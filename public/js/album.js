// Sammelheft: Für alles, was man im Dorf (und am Nordpol) erlebt, gibt es einen Sticker. Gespeichert auf dem Gerät (localStorage „album“).
// Gefüttert wird es allein aus den onThing-Meldungen der Welt (main.js ruft note(id, v)); die Welt selbst weiß nichts davon.
import { UNLOCK, shortDate } from './unlocks.js';

const GROUPS = [['tiere', '🐾 Tierfreunde'], ['dorf', '🏘️ Rund ums Dorf'], ['spass', '⛄ Winterspaß'], ['wunder', '✨ Wunder & Geheimnisse'], ['nordpol', '🧭 Am Nordpol']];
const name = (n) => (v) => v?.name === n;
const kind = (k) => (v) => v?.kind === k;
const stall = (s) => (v) => v?.id === s;
// [id, Gruppe, Zeichen, Name, Hinweis, Auslöser (Meldung oder [Meldung, Prüfung]), Freischalt-Schlüssel]
const LIST = [
  ['fox', 'tiere', '🦊', 'Schneefuchs', 'Wer langsam kommt, darf streicheln.', 'fox'],
  ['squirrel', 'tiere', '🐿️', 'Eichhörnchen', 'Bei den Bäumen hat jemand Hunger.', 'squirrel'],
  ['komet', 'tiere', '🦌', 'Komet', 'Eines der Schlittenrentiere.', [['pet', name('Komet')]], 'sleigh'],
  ['taenzer', 'tiere', '🦌', 'Tänzer', 'Und sein Nachbar am Schlitten.', [['pet', name('Tänzer')]], 'sleigh'],
  ['ox', 'tiere', '🐂', 'Ochse', 'Zieht ab dem 5.12. in den Stall ein.', [['crib-pet', kind('ox')]], 'krippe'],
  ['donkey', 'tiere', '🫏', 'Esel', 'Lange Ohren, ab dem 15.12. an der Krippe.', [['crib-pet', kind('donkey')]], 'krippe'],
  ['cat', 'tiere', '🐈', 'Hauskatze', 'Zu Hause schläft jemand im Korb.', 'cabin-cat'],
  ['herd', 'tiere', '🦌', 'Rentierherde', 'Draußen vor dem Dorf äsen wilde Rentiere.', 'herd-pet'],
  ['sheep', 'tiere', '🐑', 'Schäfchen', 'Weiche Wolle, ab dem 7.12. an der Krippe.', [['crib-pet', kind('sheep')]], 'krippe'],

  ['home', 'dorf', '🏡', 'Unser Häuschen', 'Etwas außerhalb brennt Licht.', 'cabin-enter'],
  ['sofa', 'dorf', '🛋️', 'Kakao am Kamin', 'Aufs Sofa kuscheln und trinken.', 'cabin-sip'],
  ['cafe', 'dorf', '🥐', 'Café Zimtstern', 'Drinnen am Tresen etwas bestellen.', 'cafe'],
  ['cafesit', 'dorf', '☕', 'Platz am Fenster', 'Setz dich und trink einen Schluck.', 'cafe-sip'],
  ['books', 'dorf', '📖', 'Wintergedicht', 'Stöbern bei der Eule.', [['bookshop'], ['books-read']]],
  ['nuts', 'dorf', '🌰', 'Gebrannte Mandeln', 'Es duftet nach Zimt.', [['stall', stall('nuts')]]],
  ['candles', 'dorf', '🕯️', 'Kerzen & Sterne', 'Ein Stand voller Lichter.', [['stall', stall('candles')]]],
  ['toys', 'dorf', '🧸', 'Holzspielzeug', 'Für große und kleine Kinder.', [['stall', stall('toys')]]],
  ['cocoa', 'dorf', '🍫', 'Heiße Schokolade', 'Am alten Marktstand.', 'cocoa'],
  ['skier', 'dorf', '⛷️', 'Grüß Gott, Loipe!', 'Jemanden aus der Skigruppe grüßen.', 'skier'],
  ['mail', 'dorf', '✉️', 'Wunschzettel', 'Post an den Nordpol.', 'mailbox'],
  ['gruss', 'dorf', '🧚', 'Post vom Nordpol', 'Vor Heiligabend meldet sich jemand.', 'greet-read'],
  ['grussalle', 'dorf', '💌', 'Alle zehn Grüße', 'Keinen einzigen verpasst.', 'greet-all'],
  ['igloo', 'dorf', '🏠', 'Im Iglu', 'Mal hineinschauen.', 'igloo'],
  ['finder', 'dorf', '💝', 'Ehrlicher Finder', 'Was verloren geht, will heim.', 'lostgift-return'],
  ['marmot', 'tiere', '🐿️', 'Murmeltier', 'Am Gletscherpfad pfeift eins aus seinem Bau.', 'marmot'],
  ['ibex', 'tiere', '🐐', 'Steinbock', 'Hoch über dem Pfad auf einem Felsen.', 'ibex'],
  ['eagle', 'tiere', '🦅', 'Adler', 'Er zieht über der Gletscherhöhle seine Kreise.', 'eagle'],
  ['wisp', 'wunder', '✨', 'Lichtwesen', 'Ein Lichtwesen am Gletscherpfad berührt.', 'wisp'],
  ['troll', 'wunder', '🧌', 'Brummel', 'Den Schneetroll in der Gletscherhöhle kennengelernt.', 'troll'],
  ['trolltea', 'wunder', '🍵', 'Eisblumentee', 'Bei Brummel einen Tee getrunken.', 'trolltea'],
  ['trollgift', 'wunder', '🎁', 'Gletscherherz-Splitter', 'Von Brummel beschenkt worden.', 'trollgift'],
  ['wisps', 'wunder', '🌟', 'Lichterkette', 'Zehn Lichtwesen am Gletscherpfad berührt.', [['wisp', (v) => v?.n >= 10]]],
  ['maerchen', 'wunder', '🍄', 'Märchenwald', 'Alle zehn Märchenorte am Gletscherpfad entdecken.', [['maerchen', (v) => v?.n >= 10]]],
  ['rest', 'dorf', '🪑', 'Rast mit Aussicht', 'Die Bank am Gletscherpfad.', 'rest'],
  ['organ', 'dorf', '🎹', 'Organist', 'Auf der Kirchenorgel gespielt.', 'organ-play'],
  ['organsong', 'dorf', '🎼', 'Orgelkonzert', 'Stille Nacht auf der Orgel gespielt.', 'organ-song'],
  ['lantern', 'dorf', '🏮', 'Laternenkind', 'Mit Licht und Lied durchs Dorf ziehen.', 'lantern-arrive'],
  ['story', 'dorf', '⭐', 'Die Weihnachtsgeschichte', 'An Heiligabend bis zum Ende zuhören.', [['crib-story', (v) => !!v?.born && v.i === v.of]], 'krippe'],

  ['snowman', 'spass', '⛄', 'Schneemann gebaut', 'Drei Kugeln und ein Gesicht.', [['snowman-ready'], ['snowman-done']]],
  ['mobile', 'spass', '🏍️', 'Schneemobil', 'Brumm!', 'snowmobile-start'],
  ['race', 'spass', '🏁', 'Rennfahrer', 'Ein Rennen ins Ziel bringen.', 'race-end'],
  ['lift', 'spass', '🚡', 'Sessellift', 'Im Norden geht es bergauf.', 'lift-ride'],
  ['gondel', 'spass', '🚠', 'Schanzenbahn', 'Vom Gipfel schwebt man zur Skisprungschanze.', 'gondel-ride'],
  ['piste', 'spass', '🎿', 'Pistenzauber', 'Auf Ski vom Gipfel ins Tal.', [['ski-down', kind('ski')]]],
  ['board', 'spass', '🏂', 'Brettlfahrer', 'Auf dem Snowboard ins Tal.', [['ski-down', kind('board')]]],
  ['trick', 'spass', '🤸', 'Trickkiste', 'Einen Trick im Funpark sauber stehen.', [['ski-trick', () => true]]],
  ['sprung', 'spass', '🎿', 'Schanzenspringer', 'Von der Skisprungschanze sauber landen.', [['ski-jump', (v) => v?.dist > 0]]],
  ['rundherum', 'spass', '⛰️', 'Um den Berg', 'Die lange Umfahrung bis ins Ziel fahren.', [['ski-route', () => true]]],
  ['slalom', 'spass', '⏱️', 'Torlauf', 'Alle zehn Tore erwischen.', [['ski-run', (v) => v?.missed === 0]]],
  ['gaudi', 'spass', '🎉', 'Hüttengaudi', 'Oben am Gipfel im Takt mittanzen.', [['apres-game', (v) => v?.hits >= 12]]],
  ['schunkel', 'spass', '🍻', 'Schunkelrunde', 'Die ganze Hütte wiegt sich im Walzertakt.', 'apres-schunkel'],
  ['schmarrn', 'spass', '🥞', 'Kaiserschmarrn', 'In der Kuchl vom Berggasthof selbst gemacht.', 'gasthof-schmarrn'],
  ['reifen', 'spass', '🛞', 'Reifenrutsche', 'Vom Söller des Berggasthofs in den Schneehaufen.', 'gasthof-rutsche'],
  ['fernrohr', 'spass', '🔭', 'Weitblick', 'Alle vier Ziele durchs Fernrohr am Gipfel anschauen.', [['gasthof-fernrohr', (v) => v?.n >= 4]]],
  ['angel', 'spass', '👼', 'Schneeengel', 'Im frischen Schnee liegen.', 'angel'],
  ['skate', 'spass', '⛸️', 'Auf Kufen', 'Schlittschuhe vom Teich.', 'skate-start', 'skate'],
  ['fish', 'spass', '🎣', 'Fetter Fang', 'Etwas aus dem Eisloch ziehen.', 'fish', 'skate'],
  ['ride', 'spass', '🛎️', 'Schlittenfahrt', 'Eine ganze Runde hinter den Rentieren.', [['ride-end', (v) => !!v]], 'sleigh'],
  ['train', 'spass', '🚂', 'Alles einsteigen', 'Mit dem PolarXpress fahren.', 'train-depart', 'train'],
  ['bake', 'spass', '🍪', 'Selbst gebacken', 'Einen Beutel Plätzchen füllen.', 'bake-packed', 'bakery'],
  ['bakegift', 'spass', '🎁', 'Teilen macht froh', 'Ein Plätzchen verschenken.', 'bake-gift', 'bakery'],
  ['chime', 'spass', '🔔', 'Glockenspieler', 'Am Weihnachtsmarkt: zuhören und fünf Töne nachspielen.', 'glocken-win'],
  ['cans', 'spass', '🥫', 'Dosenkönig', 'Am Weihnachtsmarkt: drei Pyramiden nacheinander abräumen.', 'dosen-win'],
  ['carve', 'spass', '🧊', 'Eiskünstler', 'Am Teich wartet ein Block aus Eis.', 'carve-done'],
  ['curl', 'spass', '🥌', 'Eisstock', 'Ein Spiel gegen Herrn Eisbein.', 'curling-end', 'curling'],
  ['fight', 'spass', '❄️', 'Schneeballschlacht', 'Die Kinder fordern dich heraus.', 'snowfight-end', 'snowfight'],
  ['felled', 'spass', '🪓', 'Eigener Baum', 'Im Tannenwäldchen.', 'grove-felled', 'grove'],
  ['tree', 'spass', '🎄', 'Prachtbaum', 'Alles dran, was der Tisch hergibt.', [['decor-add', (v) => !!v?.done]], 'grove'],

  ['heart', 'wunder', '❤️', 'Herz am Himmel', 'Manches glitzert nur am Himmel.', 'heart'],
  ['shooting', 'wunder', '🌠', 'Sternschnuppe', 'Augen nach oben.', 'shootingstar'],
  ['moon', 'wunder', '🌙', 'Mondgruß', 'Jemand dort oben zwinkert.', 'moon'],
  ['gift', 'wunder', '🧦', 'Vom Weihnachtsmann', 'Er verliert manchmal etwas.', 'gift'],
  ['stars', 'wunder', '🌟', 'Sternensucher', 'Sieben goldene Sterne.', 'allstars'],
  ['king', 'wunder', '👑', 'Schneeball-Champion', 'Treffsicher bleiben.', 'snowking'],
  ['choir', 'wunder', '🎶', 'Engelschor', 'Ein Engel kommt selten allein.', 'angels'],
  ['fireworks', 'wunder', '🎆', 'Feuerwerk', 'Auf dem Platz steht einiges.', 'fireworks'],
  ['sonnwend', 'wunder', '🔥', 'Sonnwendfeuer', 'In der längsten Nacht brennt es am Weihnachtsladen.', [['sonnwend', (v) => !!v?.fire]]],
  ['skydeer', 'wunder', '🦌', 'Rentierflug', 'Ein warmer Schluck verleiht Flügel.', 'deerfly-start'],

  ['np', 'nordpol', '🧭', 'Angekommen', 'Mit dem Zug in den hohen Norden.', 'np-arrive', 'nordpol'],
  ['bell', 'nordpol', '🔔', 'Das silberne Glöckchen', 'Das erste Geschenk von Weihnachten.', 'np-bell', 'nordpol'],
  ['pole', 'nordpol', '📍', 'Genau am Pol', 'Von hier geht es nur nach Süden.', 'np-pole', 'nordpol'],
  ['deer', 'nordpol', '🦌', 'Fliegendes Rentier', 'Im Stall beim Weihnachtsmann.', 'np-deer', 'nordpol'],
  ['bear', 'nordpol', '🐻‍❄️', 'Eisbär', 'Ganz weiches Fell.', [['np-animal', kind('bear')]], 'nordpol'],
  ['walrus', 'nordpol', '🦭', 'Walross', 'Liegt mitten auf dem Eis.', [['np-animal', kind('walrus')]], 'nordpol'],
  ['penguin', 'nordpol', '🐧', 'Pinguin', 'Watschelt am Eis.', [['np-animal', kind('penguin')]], 'nordpol'],
  ['husky', 'nordpol', '🐕', 'Husky', 'Wartet am Schlitten.', [['np-animal', kind('husky')]], 'nordpol'],
  ['musher', 'nordpol', '🏔️', 'Schlittenführer', 'Mit dem Gespann durch alle Tore.', 'husky-end', 'nordpol'],
  ['slider', 'nordpol', '🧊', 'Wettrutschen', 'Auf dem Bauch gegen die Pinguine.', 'ice-end', 'nordpol'],
  ['gold', 'nordpol', '📖', 'Goldenes Buch', 'Neben dem Weihnachtsmann liegt es.', 'np-book', 'nordpol'],
  ['stamp', 'nordpol', '📮', 'Abgestempelt', 'Ein Brief im Postamt am Nordpol.', 'np-stamp', 'nordpol'],
  ['packer', 'nordpol', '🎁', 'Meisterpacker', 'Fünf Geschenke mit den Wichteln.', 'pack-end', 'nordpol'],
  ['flyer', 'nordpol', '🛷', 'Über den Wolken', 'Mit dem Weihnachtsmann fliegen.', 'fly-end', 'nordpol'],
  ['hero', 'nordpol', '🕵️', 'Weihnachten gerettet', 'Grantelbart heckt etwas aus.', 'streich-end', 'nordpol'],
  ['rudy', 'nordpol', '🔴', 'Rote Nase', 'Ganz vorn am Schlitten.', 'np-rudy', 'nordpol'],
];
export const STICKERS = LIST.map(([id, group, emoji, title, hint, on, lock]) => ({ id, group, emoji, title, hint, lock, on: typeof on === 'string' ? [[on]] : on }));
// Was der Server schon über frühere Besuche weiß (state.progress.events), zählt rückwirkend
const FROM_PROGRESS = { squirrel: 'squirrel', heart: 'heart', angel: 'angel', angels: 'choir', gift: 'gift', cocoa: 'cocoa', mailbox: 'mail', sled: 'sled', fireworks: 'fireworks', igloo: 'igloo', snowpet: 'snowman', snowking: 'king', race: 'race', snowfight: 'fight', curling: 'curl', icecarve: 'carve', bake: 'bake', bakegift: 'bakegift', train: 'train', nordpol: 'np', bell: 'bell', reindeer: 'ride', fish: 'fish', skate: 'skate', felled: 'felled', tree: 'tree', cafesit: 'cafesit', huskyrun: 'musher', icerace: 'slider', npbook: 'gold', nppost: 'stamp', pack: 'packer', sleighfly: 'flyer', skilift: 'lift', deerfly: 'skydeer', lostgift: 'finder', lantern: 'lantern', glockenspiel: 'chime', npstreich: 'hero', cabin: 'home', cabinsip: 'sofa' };

export function createAlbum({ isOpen, days, onNew }) {
  const rd = () => { try { return JSON.parse(localStorage.getItem('album') || 'null') || {}; } catch { return {}; } };
  const got = rd();
  const save = () => { try { localStorage.setItem('album', JSON.stringify(got)); } catch { /* egal */ } };
  const count = () => STICKERS.filter((s) => got[s.id]).length;

  function add(s, quiet) {
    if (got[s.id]) return false;
    got[s.id] = Date.now(); save();
    if (!quiet) { const page = STICKERS.filter((x) => x.group === s.group); onNew?.(s, { count: count(), total: STICKERS.length, page: page.every((x) => got[x.id]) ? GROUPS.find((g) => g[0] === s.group)[1] : null }); }
    return true;
  }
  function note(id, v) {
    let n = 0;
    for (const s of STICKERS) if (!got[s.id] && s.on.some(([e, test]) => e === id && (!test || test(v)))) n += add(s) ? 1 : 0;
    return n;
  }
  function prefill(progress) {
    for (const [ev, id] of Object.entries(FROM_PROGRESS)) if (progress?.events?.[ev]?.count) { const s = STICKERS.find((x) => x.id === id); if (s) add(s, true); }
    if (progress?.greetings > 0) add(STICKERS.find((x) => x.id === 'gruss'), true);
    if (progress?.greetings >= 10) add(STICKERS.find((x) => x.id === 'grussalle'), true);
    if (progress?.stars?.filter?.(Boolean).length >= 7) add(STICKERS.find((x) => x.id === 'stars'), true);
  }

  const day = (t) => { const d = new Date(t); return d.getDate() + '.' + (d.getMonth() + 1) + '.'; };
  function html(extra = '') {   // extra: Abschnitt unter dem Zähler (Rekorde)
    const n = count();
    let out = '<div class="al-sum"><b>' + n + ' von ' + STICKERS.length + '</b> Stickern gesammelt<div class="al-bar"><i style="width:' + (n / STICKERS.length * 100).toFixed(1) + '%"></i></div></div>' + extra;
    for (const [key, title] of GROUPS) {
      const page = STICKERS.filter((s) => s.group === key), have = page.filter((s) => got[s.id]).length;
      out += '<h3 class="al-h">' + title + ' <small>' + have + '/' + page.length + (have === page.length ? ' ✔' : '') + '</small><i class="al-mini" style="--p:' + (have / page.length * 100).toFixed(0) + '%"></i></h3>';
      if (key === 'nordpol' && !have && !isOpen('nordpol')) { out += '<p class="al-closed">🔒 Diese Seite öffnet sich ' + (days('nordpol') ? 'ab dem ' + shortDate(days('nordpol')) : 'später') + ' – lass dich überraschen!</p>'; continue; }
      out += '<div class="al-grid">' + page.map((s, i) => {
        if (got[s.id]) return '<div class="al-st got" style="--r:' + ((i * 37) % 7 - 3) + 'deg"><span>' + s.emoji + '</span><b>' + s.title + '</b><small>' + day(got[s.id]) + '</small></div>';
        if (s.lock && !isOpen(s.lock)) return '<div class="al-st locked"><span>🔒</span><b>Noch geheim</b><small>' + (days(s.lock) ? 'ab dem ' + shortDate(days(s.lock)) : UNLOCK[s.lock]?.name || '') + '</small></div>';
        return '<div class="al-st"><span>' + s.emoji + '</span><b>???</b><small>' + s.hint + '</small></div>';
      }).join('') + '</div>';
    }
    return out;
  }
  const list = () => STICKERS.filter((s) => got[s.id]).map((s) => ({ id: s.id, emoji: s.emoji, title: s.title, t: got[s.id] }));
  return { note, prefill, html, list, count, total: STICKERS.length, has: (id) => !!got[id] };
}
