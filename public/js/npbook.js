// Das Goldene Buch beim Weihnachtsmann: erzählt aus dem Sammelheft, was in diesem Dezember erlebt wurde – nach Tagen geordnet.
// Eine eigene Widmung kommt aus config.json → special.goldenBook (Admin-Seite „Überraschung“).
const LINES = {
  fox: 'einen scheuen Schneefuchs gestreichelt – ganz behutsam', komet: 'Komet am Schlitten begrüßt', taenzer: 'auch Tänzer nicht vergessen', ox: 'dem Ochsen im Stall Gesellschaft geleistet',
  donkey: 'dem Esel die langen Ohren gekrault', cat: 'die Hauskatze im Korb gekrault', sheep: 'ein Schäfchen an der Krippe gestreichelt',
  home: 'zum ersten Mal die Tür zu eurem Häuschen geöffnet', sofa: 'mit Kakao vor dem Kamin gesessen', cafe: 'im Café Zimtstern etwas Süßes bestellt', cafesit: 'sich einen Platz am Fenster gegönnt',
  books: 'in der Buchhandlung ein Wintergedicht gelesen', nuts: 'gebrannte Mandeln genascht', candles: 'beim Kerzenstand gestaunt', toys: 'Holzspielzeug bewundert', cocoa: 'heiße Schokolade am Markt getrunken',
  skier: 'die Skigruppe freundlich gegrüßt', mail: 'mir einen Brief geschrieben (er liegt hier ganz oben)', igloo: 'neugierig ins Iglu geschaut', story: 'an Heiligabend die ganze Weihnachtsgeschichte gehört',
  snowman: 'einen Schneemann gebaut', sled: 'den Hügel hinuntergerodelt', mobile: 'das Schneemobil gestartet', race: 'ein Rennen bis ins Ziel gefahren', angel: 'einen Schneeengel gemacht',
  skate: 'die Schlittschuhe angeschnallt', fish: 'beim Eisfischen etwas Sonderbares geangelt', ride: 'eine ganze Runde im Rentierschlitten gedreht', train: 'mit dem PolarXpress eine Fahrt gemacht',
  bake: 'eigene Plätzchen gebacken', bakegift: 'ein Plätzchen verschenkt – das schreibe ich doppelt unterstrichen', curl: 'Herrn Eisbein beim Eisstockschießen herausgefordert', carve: 'am Teich eine Figur aus Eis geschnitzt',
  fight: 'sich tapfer in eine Schneeballschlacht gestürzt', felled: 'im Wäldchen einen eigenen Baum geholt', tree: 'den Baum prachtvoll geschmückt',
  heart: 'das Herz am Himmel entdeckt', shooting: 'eine Sternschnuppe gesehen', moon: 'dem Mond zugewinkt', gift: 'eines meiner verlorenen Päckchen gefunden', stars: 'alle sieben goldenen Sterne gesammelt',
  king: 'sich zum Schneeball-Champion geworfen', choir: 'einen ganzen Engelschor in den Schnee gezaubert', fireworks: 'den Platz mit einem Feuerwerk erleuchtet', skydeer: 'auf einem Rentier über das Dorf geflogen – und Geschenke verteilt',
  np: 'den weiten Weg bis zum Nordpol gewagt', bell: 'das silberne Glöckchen von mir bekommen', pole: 'genau auf dem Nordpol gestanden', deer: 'meine Rentiere beruhigt', bear: 'einen Eisbären gestreichelt',
  walrus: 'das Walross besucht', penguin: 'die Pinguine entzückt', husky: 'die Huskys liebevoll begrüßt', musher: 'das Hundegespann selbst durch alle Tore gelenkt', slider: 'mit den Pinguinen um die Wette gerutscht',
  gold: 'zum ersten Mal in dieses Buch geschaut', stamp: 'im Postamt einen Brief abgestempelt', packer: 'meinen Wichteln beim Packen geholfen', flyer: 'neben mir im Schlitten über euer Dorf geschaut',
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const dayName = (t) => { const d = new Date(t); return d.getDate() + '. ' + MONTHS[d.getMonth()]; };

// o: { stickers: [{id, emoji, t}], total, dedication, snowman }
export function showGoldenBook(o) {
  const $ = (id) => document.getElementById(id);
  $('modal-icon').textContent = '📖'; $('modal-day').textContent = 'Goldenes Buch'; $('modal-title').textContent = 'Was hier über dich steht';
  const page = el('div', 'text-block gold-book');
  page.append(el('div', 'gold-intro', 'Ho ho ho … mal sehen. Alles mit goldener Tinte notiert:'));
  const days = new Map();
  for (const s of [...o.stickers].sort((a, b) => a.t - b.t)) { const k = dayName(s.t); if (!days.has(k)) days.set(k, []); days.get(k).push(s); }
  if (!days.size) page.append(el('p', '', 'Die Seite ist noch fast leer – aber der Dezember ist ja lang.'));
  for (const [day, list] of days) {
    page.append(el('h3', 'gold-day', day));
    const ul = el('ul', 'gold-list');
    for (const s of list) {
      let line = LINES[s.id] || s.title; if (s.id === 'snowman' && o.snowman) line = 'einen Schneemann gebaut und ihn „' + o.snowman + '“ genannt';
      const li = el('li'); li.append(el('span', 'gold-em', s.emoji), el('span', '', 'Du hast ' + line + '.')); ul.append(li);
    }
    page.append(ul);
  }
  const n = o.stickers.length;
  page.append(el('p', 'gold-verdict', n + ' Eintr' + (n === 1 ? 'ag' : 'äge') + '. ' + (n >= 40 ? 'Das ist die schönste Seite im ganzen Buch. ⭐' : n >= 20 ? 'Eindeutig auf der Liste der ganz Lieben. ⭐' : 'Ein wunderbarer Anfang – und Platz ist noch reichlich.')));
  if (o.dedication) page.append(el('div', 'gold-ded', o.dedication));
  page.append(el('div', 'signature', 'Dein Weihnachtsmann 🎅'));
  $('modal-body').replaceChildren(page); $('modal-body').scrollTop = 0; $('modal').hidden = false;
}
