// Lieder im PolarXpress (gemeinfrei: „Stille Nacht“ – Mohr/Gruber 1818; „O Tannenbaum“ – Anschütz 1824, Volksweise), ohne three.js und DOM (auch für Tests).
// Je Zeile: [Text, Melodie als „Ton Schläge …“, zweite Stimme als „Ton …“ (gleiche Anzahl, gleiche Dauern)]. Die zweite Stimme ist von Hand gesetzt:
// meist eine Terz unter der Melodie, immer in der Tonart. Die Zeilen schließen ohne Pause aneinander an, sonst gerät der Dreiertakt aus dem Tritt.

const T1 = ['D4 1 G4 .75 G4 .25 G4 1.5 A4 .5 B4 .75 B4 .25 B4 1.5', 'D4 D4 D4 D4 F#4 G4 G4 G4'];
const T2 = ['B4 .5 A4 .5 B4 1 C5 1 F#4 1 A4 1 G4 2', 'G4 F#4 G4 A4 D4 F#4 B3'];

export const SONGS = [
  { title: 'Stille Nacht', key: 'C', beat: 0.36, lines: [
    ['Stille Nacht, heilige Nacht!', 'G4 1.5 A4 .5 G4 1 E4 3 G4 1.5 A4 .5 G4 1 E4 3', 'E4 F4 E4 C4 E4 F4 E4 C4'],
    ['Alles schläft, einsam wacht', 'D5 2 D5 1 B4 3 C5 2 C5 1 G4 3', 'B4 B4 G4 G4 G4 E4'],
    ['nur das traute hochheilige Paar.', 'A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3', 'F4 F4 A4 G4 F4 E4 F4 E4 C4'],
    ['Holder Knabe im lockigen Haar,', 'A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3', 'F4 F4 A4 G4 F4 E4 F4 E4 C4'],
    ['schlaf in himmlischer Ruh,', 'D5 2 D5 1 F5 1.5 D5 .5 B4 1 C5 3 E5 3', 'B4 B4 D5 B4 G4 G4 C5'],
    ['schlaf in himmlischer Ruh!', 'C5 1 G4 1 E4 1 G4 1.5 F4 .5 D4 1 C4 5', 'E4 E4 C4 E4 D4 B3 G3'],
  ] },
  { title: 'O Tannenbaum', key: 'G', beat: 0.46, lines: [
    ['O Tannenbaum, o Tannenbaum,', ...T1],
    ['wie treu sind deine Blätter!', ...T2],
    ['Du grünst nicht nur zur Sommerzeit,', 'D5 .5 D5 .5 B4 .5 E5 1.5 D5 .5 D5 .5 C5 .5 C5 1.5', 'B4 B4 G4 C5 B4 B4 A4 A4'],
    ['nein, auch im Winter, wenn es schneit.', 'C5 .5 C5 .5 A4 .5 D5 1.5 C5 .5 C5 .5 B4 .5 B4 1.5', 'A4 A4 F#4 B4 A4 A4 G4 G4'],
    ['O Tannenbaum, o Tannenbaum,', ...T1],
    ['wie treu sind deine Blätter!', ...T2],
  ] },
];

// Nur fürs Grammophon im Häuschen (gemeinfrei: „Jingle Bells“ – Pierpont 1857; „We wish you a merry Christmas“ – englisches Volkslied). PolarXpress und Café behalten SONGS.
const JB1 = ['E4 1 E4 1 E4 2 E4 1 E4 1 E4 2 E4 1 G4 1 C4 1.5 D4 .5 E4 4', 'C4 C4 C4 C4 C4 C4 C4 E4 A3 B3 C4'];
const JB2 = ['F4 1 F4 1 F4 1.5 F4 .5 F4 1 E4 1 E4 1 E4 .5 E4 .5', 'D4 D4 D4 D4 D4 C4 C4 C4 C4'];
const WW = (end) => [
  ['We wish you a merry Christmas,', 'D4 1 G4 1 G4 .5 A4 .5 G4 .5 F#4 .5 E4 1 E4 1', 'B3 E4 E4 F#4 E4 D4 C4 C4'],
  ['we wish you a merry Christmas,', 'E4 1 A4 1 A4 .5 B4 .5 A4 .5 G4 .5 F#4 1 D4 1', 'C4 F#4 F#4 G4 F#4 E4 D4 B3'],
  ['we wish you a merry Christmas', 'D4 1 B4 1 B4 .5 C5 .5 B4 .5 A4 .5 G4 1 E4 1', 'B3 G4 G4 A4 G4 F#4 E4 C4'],
  ['and a happy new year!', `D4 .5 D4 .5 E4 1 A4 1 F#4 1 G4 ${end}`, 'B3 B3 C4 F#4 D4 B3'],
];
export const GRAMMOPHON_SONGS = [...SONGS,
  { title: 'Jingle Bells', key: 'C', beat: 0.3, lines: [
    ['Jingle bells, jingle bells, jingle all the way,', ...JB1],
    ['Oh what fun it is to ride', ...JB2],
    ['in a one-horse open sleigh, hey!', 'E4 1 D4 1 D4 1 E4 1 D4 2 G4 2', 'C4 B3 B3 C4 B3 E4'],
    ['Jingle bells, jingle bells, jingle all the way,', ...JB1],
    ['Oh what fun it is to ride', ...JB2],
    ['in a one-horse open sleigh!', 'G4 1 G4 1 F4 1 D4 1 C4 4', 'E4 E4 D4 B3 A3'],
  ] },
  { title: 'We wish you a merry Christmas', key: 'G', beat: 0.34, lines: [
    ...WW(2), ...WW(3),   // zweimal; beim ersten Mal ist das letzte G eine Zählzeit kürzer, damit der Auftakt des zweiten Mals auf Zählzeit 3 fällt
  ] },

];

// Nur für den Laternenumzug, der zur Krippe zieht (Text: Christoph von Schmid, Melodie: Johann Abraham Peter Schulz, D-Dur, 2/4; beat = eine Achtel).
// Kein Teil von SONGS: PolarXpress und Häuschen behalten ihre Lieder.
const K1 = ['A4 1 A4 2 F#4 1 A4 1 A4 2 F#4 1 A4 1 G4 2 E4 1 G4 1 F#4 3', 'F#4 F#4 D4 F#4 F#4 D4 F#4 E4 C#4 E4 D4'];
const K3 = ['F#4 1 E4 2 E4 1 E4 1 G4 2 G4 1 G4 1 F#4 2 F#4 1 F#4 1 B4 3', 'D4 C#4 C#4 C#4 E4 E4 E4 D4 D4 D4 G4'];
const K4 = ['B4 1 A4 2 A4 1 A4 1 D5 2 A4 1 F#4 1 G4 2 E4 1 C#4 1 D4 3', 'G4 F#4 F#4 F#4 F#4 F#4 D4 E4 C#4 A3 F#3'];
const kinderlein = (a, b, c, d) => [[a, ...K1], [b, ...K1], [c, ...K3], [d, ...K4]];

export const LANTERN_SONG = { title: 'Ihr Kinderlein, kommet', key: 'D', beat: 0.32, lines: [
  ...kinderlein('Ihr Kinderlein, kommet, o kommet doch all!', 'Zur Krippe her kommet in Bethlehems Stall', 'und seht, was in dieser hochheiligen Nacht', 'der Vater im Himmel für Freude uns macht!'),
  ...kinderlein('Da liegt es, das Kindlein, auf Heu und auf Stroh,', 'Maria und Josef betrachten es froh;', 'die redlichen Hirten knien betend davor,', 'hoch oben schwebt jubelnd der Engelein Chor.'),
] };

// Aufnahmen aus SoundCraft (sounds/grammophon-N.mp3), Reihenfolge wie GRAMMOPHON_SONGS
GRAMMOPHON_SONGS.forEach((so, i) => { so.file = `sounds/grammophon-${i + 1}.mp3`; });

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (n) => { const m = n.match(/^([A-G])(#?)(\d)$/); return NOTE[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12; };
export const hz = (n) => 440 * Math.pow(2, (midi(n) - 69) / 12);

const BREATH = 0.25;   // Atempause am Zeilenende (Schläge), vom letzten Ton abgezogen: die Zeile bleibt gleich lang

// Brummels Tanz in der Gletscherhöhle: Thema aus „In der Halle des Bergkönigs“ (Edvard Grieg 1875, gemeinfrei), wird wie im Original immer schneller.
// Töne in Achteln („/2“ = doppelt so lang); beats = Zeitpunkte der Viertel (danach stampft Brummel), notes = [[Frequenz, Beginn, Dauer, Durchgang], …], alles in Sekunden.
export const TROLL_DANCE = (() => {
  const A = 'B2 C#3 D3 E3 F#3 D3 F#3/2 F3 C#3 F3/2 E3 C3 E3/2 B2 C#3 D3 E3 F#3 D3 F#3 B3 A3 F#3 D3 F#3 A3/4', B = 'F#3 G#3 A#3 B3 C#4 A#3 C#4/2 D4 A#3 D4/2 C#4 A#3 C#4/2 F#3 G#3 A#3 B3 C#4 A#3 C#4/2 D4 A#3 D4/2 C#4/4';
  const beats = [0]; for (let k = 0; k < 49; k++) beats.push(beats[k] + 0.47 * Math.pow(0.6, k / 48));
  const at = (e) => { const i = Math.min(beats.length - 2, e >> 1); return beats[i] + (beats[i + 1] - beats[i]) * (e / 2 - i); }, notes = []; let e = 0;
  [A, B, A].forEach((part, turn) => part.split(' ').forEach((w) => { const [n, l = 1] = w.split('/'), t = at(e); e += +l; notes.push([hz(n), t, at(e) - t, turn]); }));
  return { beats, notes, bass: beats.slice(0, 48).map((t, k) => [hz(k >= 16 && k < 32 ? (k % 2 ? 'C#3' : 'F#2') : k % 2 ? 'F#2' : 'B1'), t]), total: beats[49] };
})();

// Zeilen eines Liedes in Sekunden: { text, at, dur, notes: [[Frequenz Melodie (0 = Pause), Dauer, Frequenz zweite Stimme], …] }; total = Liedlänge
export function songLines(song) {
  let at = 0;
  const lines = song.lines.map(([text, melody, second]) => {
    const m = melody.split(' '), s = second.split(' '), notes = [];
    for (let k = 0; k < m.length; k += 2) notes.push([hz(m[k]), +m[k + 1] * song.beat, hz(s[k / 2])]);
    const dur = notes.reduce((a, n) => a + n[1], 0);
    notes.at(-1)[1] -= BREATH * song.beat; notes.push([0, BREATH * song.beat, 0]);
    const line = { text, notes, at, dur }; at += dur; return line;
  });
  return { lines, total: at };
}
