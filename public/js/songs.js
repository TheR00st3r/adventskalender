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

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (n) => { const m = n.match(/^([A-G])(#?)(\d)$/); return NOTE[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12; };
export const hz = (n) => 440 * Math.pow(2, (midi(n) - 69) / 12);

const BREATH = 0.25;   // Atempause am Zeilenende (Schläge), vom letzten Ton abgezogen: die Zeile bleibt gleich lang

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
