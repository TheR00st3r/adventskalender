// Grüße aus dem Norden: Vor Heiligabend meldet sich jeden zweiten Tag jemand vom Nordpol im Dorf (Figuren und Orte: nordgruss.js).
// Nur Daten und Briefansicht, ohne three.js. Eigene Texte: content/config.json → special.greetings = ["Text 1", "Text 2", …] (leer lassen = Standard).

export const GREETINGS = [
  { day: 4, who: 'trixi', text: 'Pssst! Ich bin’s, Trixi. Eigentlich darf ich noch gar nicht hier sein … Am Nordpol laufen die Maschinen schon heiß, und ich wollte nur kurz nachsehen, ob bei euch im Dorf alles leuchtet.\n\nEs leuchtet! Ich komme wieder.' },
  { day: 6, who: 'balbo', text: 'HALLO!!! Hier ist Balbo.\n\nIch wollte dir zum Nikolaus Plätzchen bringen. Dann bin ich ausgerutscht. Dann hatte ich Hunger.\n\nDie Krümel sind für dich. Entschuldigung.' },
  { day: 8, who: 'grantel', text: 'AN ALLE IM DORF!\n\nHört auf mit dem Gebimmel. Man hört es bis in meine Hütte. Wer noch einmal ein Glöckchen läutet, bekommt … äh … eine sehr böse Nachricht.\n\nSo wie diese hier.' },
  { day: 10, who: 'trixi', text: 'Der Weihnachtsmann liest gerade Wunschzettel. Bei einem hat er ganz lange gelächelt. Welcher das war, verrate ich nicht!\n\nLiegt deiner schon im Briefkasten?' },
  { day: 12, who: 'balbo', text: 'Ich habe beim Päckchenpacken geholfen. Nur drei sind kaputtgegangen. Rekord!\n\nJordi sagt, ich darf trotzdem wiederkommen.\n\nÜbrigens: Pinguine sind schneller, als sie aussehen.' },
  { day: 14, who: 'grantel', text: 'Nur damit ihr es wisst: Euer Weihnachten ist mir völlig egal.\n\nIch frage auch nicht, ob jemand Plätzchen übrig hat. GUGOR fragt. Er mag Zimtsterne. Ich nicht.\n\n(Zwei Stück würden reichen.)' },
  { day: 16, who: 'trixi', text: 'Die Rentiere trainieren für den großen Flug. Rudolphs Nase leuchtet so hell, dass wir in der Werkstatt kaum noch Lampen brauchen.\n\nSchau abends mal zum Himmel – vielleicht dreht gerade jemand eine Übungsrunde über eurem Dorf.' },
  { day: 18, who: 'balbo', text: 'Ich zähle jeden Tag, wie oft ich noch schlafen muss bis Heiligabend. Mit allen Tatzen.\n\nWenn du kommst, zeige ich dir das Eis. Zieh warme Socken an!' },
  { day: 20, who: 'grantel', text: 'Ich warne euch: Wer an Heiligabend zum Nordpol fährt, sollte gut auf die Wunschzettel aufpassen.\n\nHAR HAR HAR!\n\n(Das habe ich nie geschrieben.)' },
  { day: 22, who: 'trixi', text: 'Bald ist es so weit! Ab Heiligabend fährt der PolarXpress bis zu uns.\n\nSteig ein und wähle den Nordpol – am rot-weißen Pfahl wartet jemand mit einem Geschenk nur für dich.\n\nWir freuen uns so!' },
];

export const SENDER = {
  trixi: { name: 'Trixi', icon: '🧚', sign: 'Funkelige Grüße, deine Trixi ✨', label: '🧚 Trixi winkt – Gruß annehmen', arrived: '🧚 Im Dorf funkelt etwas … Trixi ist da! Die Karte zeigt, wo.' },
  balbo: { name: 'Balbo', icon: '🐾', sign: 'Dicke Umarmung, dein Balbo 🐻‍❄️', label: '🐾 Balbos Zettel lesen', arrived: '🐾 Große Tatzenspuren im Schnee! Folge ihnen – die Karte hilft.' },
  grantel: { name: 'Grantelbart', icon: '😠', sign: 'Ohne jeden Gruß: Grantelbart (Rockstar) 🎸', label: '😠 Die mürrische Nachricht lesen', arrived: '😠 Jemand hat im Dorf eine mürrische Nachricht angeschlagen … Schau auf die Karte.' },
};

// Text des i-ten Grußes, ggf. aus der eigenen Konfiguration
export const greetText = (i, special) => { const own = special?.greetings?.[i]; return typeof own === 'string' && own.trim() ? own : GREETINGS[i].text; };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export function greetLetter(i, special) {
  const g = GREETINGS[i], s = SENDER[g.who], d = el('div', 'text-block north-letter ' + g.who);
  d.append(el('p', 'north-text', greetText(i, special)), el('p', 'north-sign', s.sign));
  return d;
}
export function showGreeting(i, special) {
  const g = GREETINGS[i], s = SENDER[g.who], body = document.getElementById('modal-body');
  document.getElementById('modal-icon').textContent = s.icon; document.getElementById('modal-day').textContent = 'Gruß aus dem Norden'; document.getElementById('modal-title').textContent = 'Nachricht von ' + s.name;
  body.replaceChildren(greetLetter(i, special), el('p', 'mail-note', 'Gruß ' + (i + 1) + ' von ' + GREETINGS.length + ' · Alle gelesenen Grüße liegen auch im Briefkasten.')); body.scrollTop = 0; document.getElementById('modal').hidden = false;
}
