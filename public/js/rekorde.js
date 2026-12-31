// Rekorde aller Spiele und die Dorfmeisterschaft fürs Sammelheft. Jedes Spiel speichert seinen Bestwert selbst (localStorage); hier wird er nur gelesen und
// dazu gemerkt, wann er sich geändert hat: localStorage „rekorde“ = { schlüssel: { v: Wert, t: Zeitpunkt, m: Medaille 0–3 } }, t = 0: aus der Zeit vor
// dieser Liste, ohne Datum. Je Wettkampf haben drei aus dem Dorf eine Marke gesetzt: Bronze, Silber, Gold (docs/wettkampf.md).
import { fmtTime } from './huskyrun.js';
import { readRecord as readRace } from './race.js';
import { fmtM, wann } from './skisprung.js';

const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || {}; } catch { return {}; } };
const hundredths = (s) => Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0');   // die Pisten messen genauer
const count = (one, many) => (n) => n + ' ' + (n === 1 ? one : many);
const points = count('Punkt', 'Punkte'), time = (s) => fmtTime(s);   // time/meter statt der importierten Namen: skisprung.js lädt diese Datei selbst (Kreis)
const meter = (m) => fmtM(m);
// [Schlüssel, Name, Bestwert (leer oder 0: noch keiner), Anzeige, eigener Zeitpunkt des Spiels]
const LIST = [
  ['sprung', '🎿 Skisprung', () => rd('skisprung').sum, meter, () => rd('skisprung').sumT],
  ['ski', '⛷️ Torlauf (Ski)', () => rd('ski').best, hundredths],
  ['brett', '🏂 Torlauf (Brett)', () => rd('ski').bestBoard, hundredths],
  ['umfahrung', '⛰️ Um den Berg', () => rd('ski').bestRoute, hundredths],
  ['kamm', '🏔️ Über den Kamm', () => rd('ski').bestRidge, hundredths],
  ['rennen', '🏁 Schneemobil-Rennen', () => readRace().best, time],
  ['runde', '🏍️ Schnellste Rennrunde', () => readRace().bestLap, time],
  ['eisstock', '🥌 Eisstock, höchster Sieg', () => rd('curling').best, points],
  ['schneeball', '❄️ Schneeballschlacht', () => rd('snowfight').best, points],
  ['dosen', '🥫 Dosenwerfen', () => rd('dosenwerfen').best, points],
  ['glocken', '🔔 Glockenspiel', () => rd('glockenspiel').best, count('Ton', 'Töne')],
  ['husky', '🐕 Huskyrennen', () => rd('huskyrun').best, time],
  ['pinguine', '🐧 Wettrutschen', () => rd('icerace').bahn, time],
  ['packen', '🎁 Geschenke packen', () => rd('packing').best, time],
  ['rutsche', '🛝 Rutsche am Nordpol', () => rd('npslide').time, time],
];
// Marken aus dem Dorf: Bronze, Silber, Gold. Ist die goldene Marke kleiner als die bronzene, gewinnt die kürzere Zeit. Ohne Eintrag (Rennrunde): nur Rekord
const MARKS = {
  sprung: [['Moni', 148], ['Korbi', 158], ['Monis Opa', 165]],   // beide Sprünge eines Wettkampfs zusammen, wie auf der Dorfrekorde-Tafel (DORFREKORDE in skisprung.js)
  ski: [['Gitti', 26], ['Sepp', 20.5], ['Skilehrerin Vroni', 17]],
  brett: [['Lisi', 27], ['Bene', 21], ['Skilehrerin Vroni', 17.5]],
  umfahrung: [['Gitti', 34], ['Sepp', 26], ['Skilehrerin Vroni', 19]],
  kamm: [['Gitti', 34], ['Sepp', 26], ['Skilehrerin Vroni', 19]],
  rennen: [['Frosti', 72], ['Wichtel Flink', 57], ['Flinks Schwester', 51.5]],
  eisstock: [['Lehrling Eisbein', 1], ['Herr Eisbein', 2], ['Meister Eisbein', 3]],
  schneeball: [['Mia', 10], ['Ben', 25], ['Paul', 45]],
  dosen: [['Lilly', 200], ['Ben', 500], ['Frau Zimt', 1000]],
  glocken: [['Lehrling', 5], ['Glöckner', 8], ['Orgelspielerin', 11]],
  husky: [['Pelles Neffe', 45], ['Pelle', 35], ['Pelles Oma', 29]],
  pinguine: [['Pip', 22], ['Fine', 19.5], ['Papa Pinguin', 18]],
  packen: [['ein Wichtel', 75], ['die Frühschicht', 52], ['die Oberwichtelin', 38]],
  rutsche: [['Pip', 11.5], ['Trixi', 8.8], ['Santa', 7.8]],
};
const DORF = [['Frosti', 3], ['Gitti', 7], ['Moni', 12], ['Wichtel Flink', 18], ['Korbi', 25], ['Sepp', 33]];   // Punkte der anderen; höchstens 42 (14 × Gold)
const BY = Object.fromEntries(LIST.map((e) => [e[0], e]));
export const MEDAL = ['', '🥉', '🥈', '🥇'];

// Eisstock misst sich an den besiegten Gegnern, alles andere am Bestwert
const value = (key) => (key === 'eisstock' ? Object.values(rd('curling').won || { easy: rd('curling').wins }).filter(Boolean).length : +BY[key][2]() || 0);
const medalOf = (key) => { const M = MARKS[key], v = value(key); return M && v ? M.filter(([, q]) => (M[0][1] > M[2][1] ? v <= q : v >= q)).length : 0; };
// Was als Nächstes zu holen ist, für Meldungen und Anzeigen: „Ziel: 🥈 Korbi, 158,0 m“, kurz: „🥈 158,0 m“
export function goal(key, short) {
  const n = medalOf(key), next = MARKS[key][n];
  if (short) return next ? MEDAL[n + 1] + ' ' + BY[key][3](next[1]) : MEDAL[3];
  return next ? 'Ziel: ' + MEDAL[n + 1] + ' ' + next[0] + (key === 'eisstock' ? '' : ', ' + BY[key][3](next[1])) : '🥇 Dorfrekord';
}
export function standing() {
  const m = Object.keys(MARKS).map(medalOf), pts = m.reduce((a, b) => a + b, 0), place = 1 + DORF.filter(([, p]) => p > pts).length;
  return { pts, place, of: DORF.length + 1, n: [1, 2, 3].map((k) => m.filter((x) => x === k).length), table: [...DORF, ['Du', pts]].sort((a, b) => b[1] - a[1] || (a[0] === 'Du' ? -1 : 1)) };
}

// Läuft alle paar Sekunden mit: ein geänderter Bestwert bekommt den jetzigen Zeitpunkt. Rückgabe: neu gewonnene Medaillen [{ key, name, medal, who }]
export function noteRecords() {
  const news = [];
  try {
    const old = localStorage.getItem('rekorde'), seen = rd('rekorde'), now = {};
    for (const [k, name, best, , at] of LIST) {
      const v = +best() || 0, was = seen[k], m = medalOf(k); if (!v) continue;
      now[k] = { v, t: was?.v === v ? was.t : at?.() || (old ? Date.now() : 0), m };
      if (m > (was ? was.m ?? m : old ? 0 : m)) news.push({ key: k, name, medal: m, who: MARKS[k][m - 1][0] });   // Medaillen für Werte von früher kommen ohne Fanfare
    }
    const s = JSON.stringify(now); if (s !== old) localStorage.setItem('rekorde', s);
  } catch { /* egal */ }
  return news;
}

export function recordsHtml() {   // Stand der letzten noteRecords(); nur, was schon gespielt wurde: der Rest bleibt eine Überraschung
  const seen = rd('rekorde'), rows = LIST.filter(([k]) => seen[k]), S = standing(), rest = LIST.length - rows.length; if (!rows.length) return '';
  return '<details class="al-rek"><summary>🏆 Dorfmeisterschaft <small>Platz ' + S.place + ' von ' + S.of + ' · ' + points(S.pts) + '</small></summary>'
    + '<ol>' + S.table.map(([n, p]) => '<li' + (n === 'Du' ? ' class="me"' : '') + '><span>' + n + (n === 'Du' ? ' ' + S.n.map((c, i) => (c ? MEDAL[i + 1] + c : '')).reverse().filter(Boolean).join(' ') : '') + '</span><b>' + p + '</b></li>').join('') + '</ol>'
    + rows.map(([k, name, , fmt]) => '<div><span>' + name + '</span><b>' + (MEDAL[seen[k].m] + ' ' + fmt(seen[k].v)).trim() + '</b><small>' + wann(seen[k].t) + (MARKS[k] ? ' · ' + goal(k) : '') + '</small></div>').join('')
    + (rest ? '<p>Noch ' + count('Wettkampf wartet', 'Wettkämpfe warten')(rest) + ' irgendwo auf dich.</p>' : '') + '</details>';
}
