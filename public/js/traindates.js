// Fahrplan des PolarXpress: die einzige Stelle mit den Daten der Fahrten (Werbetafel am Bahnhof, Schaffner, Nordpol-Ziel lesen hier).
//   village   – ab diesem Tag fahren die Rundfahrten ums Dorf
//   northPole – ab diesem Tag (bis Jahresende) die große Fahrt zum Nordpol
export const TRAIN_DATES = { village: { month: 12, day: 6 }, northPole: { month: 12, day: 24 } };

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
// „24. Dezember“
export const dateLabel = (d) => d.day + '. ' + MONTHS[d.month - 1];
// ist der Kalendertag iso (JJJJ-MM-TT) im selben Jahr an oder nach d?
export function reached(iso, d) {
  const [, m, day] = String(iso || '').split('-').map(Number);
  return m > d.month || (m === d.month && day >= d.day);
}
