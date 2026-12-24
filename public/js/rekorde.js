// Rekorde aller Spiele fürs Sammelheft. Jedes Spiel speichert seinen Bestwert selbst (localStorage); hier wird er nur gelesen und dazu gemerkt, wann er
// sich geändert hat: localStorage „rekorde“ = { schlüssel: { v: Wert, t: Zeitpunkt } }, t = 0: aus der Zeit vor dieser Liste, ohne Datum.
import { fmtTime } from './huskyrun.js';
import { readRecord as readRace } from './race.js';
import { fmtM, wann } from './skisprung.js';

const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || {}; } catch { return {}; } };
const hundredths = (s) => Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0');   // die Pisten messen genauer
const count = (one, many) => (n) => n + ' ' + (n === 1 ? one : many);
const points = count('Punkt', 'Punkte');
// [Schlüssel, Name, Bestwert (leer oder 0: noch keiner), Anzeige, eigener Zeitpunkt des Spiels]
const LIST = [
  ['sprung', '🎿 Skisprung', () => rd('skisprung').best, fmtM, () => rd('skisprung').top?.[0]?.t],
  ['ski', '⛷️ Torlauf (Ski)', () => rd('ski').best, hundredths],
  ['brett', '🏂 Torlauf (Brett)', () => rd('ski').bestBoard, hundredths],
  ['umfahrung', '⛰️ Um den Berg', () => rd('ski').bestRoute, hundredths],
  ['kamm', '🏔️ Über den Kamm', () => rd('ski').bestRidge, hundredths],
  ['rennen', '🏁 Schneemobil-Rennen', () => readRace().best, fmtTime],
  ['runde', '🏍️ Schnellste Rennrunde', () => readRace().bestLap, fmtTime],
  ['eisstock', '🥌 Eisstock, höchster Sieg', () => rd('curling').best, points],
  ['schneeball', '❄️ Schneeballschlacht', () => rd('snowfight').best, (n) => n + ' Treffer'],
  ['dosen', '🥫 Dosenwerfen', () => rd('dosenwerfen').best, points],
  ['glocken', '🔔 Glockenspiel', () => rd('glockenspiel').best, count('Ton', 'Töne')],
  ['husky', '🐕 Huskyrennen', () => rd('huskyrun').best, fmtTime],
  ['pinguine', '🐧 Wettrutschen', () => rd('icerace').bahn, fmtTime],
  ['packen', '🎁 Geschenke packen', () => rd('packing').best, fmtTime],
  ['rutsche', '🛝 Rutsche am Nordpol', () => rd('npslide').time, fmtTime],
];

export function noteRecords() {   // läuft alle paar Sekunden mit: ein geänderter Bestwert bekommt den jetzigen Zeitpunkt
  try {
    const old = localStorage.getItem('rekorde'), seen = rd('rekorde'), now = {};
    for (const [k, , best, , at] of LIST) { const v = +best() || 0; if (v) now[k] = seen[k]?.v === v ? seen[k] : { v, t: at?.() || (old ? Date.now() : 0) }; }
    const s = JSON.stringify(now); if (s !== old) localStorage.setItem('rekorde', s);
  } catch { /* egal */ }
}

export function recordsHtml() {   // nur, was schon gespielt wurde: der Rest bleibt eine Überraschung
  noteRecords(); const seen = rd('rekorde'), rows = LIST.filter(([k]) => seen[k]);
  return rows.length ? '<details class="al-rek"><summary>🏆 Rekorde <small>' + rows.length + '</small></summary>' + rows.map(([k, name, , fmt]) => '<div><span>' + name + '</span><b>' + fmt(seen[k].v) + '</b><small>' + wann(seen[k].t) + '</small></div>').join('') + '</details>' : '';
}
