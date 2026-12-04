// Freischaltung der Winteraktivitäten im Lauf des Dezembers: einzige Stelle mit den Standard-Tagen, der Prüfung und den kleinen Hinweisschildern.
// Ein Schlüssel ist offen, wenn unlockedUpTo (vom Server, /api/state) mindestens seinen Tag erreicht; Tag 0 = immer offen.
// Vor dem Dezember des eingestellten Jahres ist damit alles Gelistete zu, nach dem Jahr alles offen. Was hier nicht steht, ist immer offen.
// Eigene Tage: content/config.json → "freischaltung": { "skate": 4, "train": 6, … } (Seite /admin, Schritt „Start“). Fehlende Einträge = Standard.
// Wird auch vom Server (Prüfung beim Speichern) und von admin.js importiert: deshalb ohne three.js und ohne DOM auf oberster Ebene.

export const UNLOCKS = [
  { key: 'krippe', day: 1, name: 'Lebende Krippe (wächst bis Heiligabend)', emoji: '⭐', hint: 'Am Dorfrand steht ein Stall mit Laternen: Bis Heiligabend zieht dort nach und nach die Krippe ein! ⭐' },
  { key: 'skate', day: 4, name: 'Schlittschuhlaufen & Eisfischen', emoji: '⛸️', hint: 'Am Teich liegen jetzt Schlittschuhe auf der Bank – und im Eis ist ein Loch zum Angeln! ⛸️' },
  { key: 'train', day: 6, name: 'PolarXpress: Rundfahrten ums Dorf', emoji: '🚂', hint: 'Hast du es schon gehört? Der PolarXpress dreht ab heute seine Runden ums Dorf! 🚂' },
  { key: 'bakery', day: 8, name: 'Backstube & Plätzchen verschenken', emoji: '🍪', hint: 'Die Backstube hat aufgemacht – drinnen darf man selbst Plätzchen backen! 🍪' },
  { key: 'curling', day: 10, name: 'Eisstockschießen', emoji: '🥌', hint: 'Herr Eisbein steht an der Eisstockbahn und sucht einen Gegner! 🥌' },
  { key: 'snowfight', day: 12, name: 'Schneeballschlacht', emoji: '❄️', hint: 'Die Kinder haben ihre Schneemauern fertig – sie warten auf eine Schneeballschlacht! ❄️' },
  { key: 'grove', day: 13, name: 'Christbaum schlagen & schmücken', emoji: '🌲', hint: 'Im Tannenwäldchen darf man jetzt seinen eigenen Christbaum schlagen! 🌲' },
  { key: 'sleigh', day: 16, name: 'Rentierschlitten-Rundfahrt', emoji: '🦌', hint: 'Komet und Tänzer ziehen ab heute den Schlitten einmal rund ums Dorf! 🦌' },
  { key: 'nordpol', day: 24, name: 'Zum Nordpol (bis Jahresende)', emoji: '🎅', hint: '' },
];
export const DEFAULT_DAYS = Object.fromEntries(UNLOCKS.map((u) => [u.key, u.day]));
export const UNLOCK = Object.fromEntries(UNLOCKS.map((u) => [u.key, u]));

// Ein einzelner Wert aus config.json: ganze Zahl 0 (immer offen) oder 1..24
export const validDay = (v) => Number.isInteger(v) && v >= 0 && v <= 24;

// Prüfung beim Speichern (Server): null = in Ordnung, sonst eine Fehlermeldung
export function unlockProblem(f) {
  if (f === undefined || f === null) return null;
  if (typeof f !== 'object' || Array.isArray(f)) return 'freischaltung muss ein Objekt sein ({ "skate": 4, … })';
  for (const [k, v] of Object.entries(f)) {
    if (!UNLOCK[k]) return 'freischaltung: unbekannte Aktivität „' + k + '“ (erlaubt: ' + UNLOCKS.map((u) => u.key).join(', ') + ')';
    if (v !== null && !validDay(v)) return 'freischaltung.' + k + ': Tag 1 bis 24 oder 0 (= immer offen)';
  }
  return null;
}

// Wirksame Tage aus der Konfiguration: Ungültiges/Fehlendes = Standard. Der Nordpol braucht den Zug: er öffnet frühestens mit den Rundfahrten.
export function unlockDays(f) {
  const d = { ...DEFAULT_DAYS };
  if (f && typeof f === 'object' && !Array.isArray(f)) for (const k of Object.keys(d)) if (validDay(f[k])) d[k] = f[k];
  if (d.train > 0 && (d.nordpol === 0 || d.nordpol < d.train)) d.nordpol = d.train;
  return d;
}

// offen? (Tag 0 = immer; sonst ab unlockedUpTo >= Tag)
export const isOpen = (days, upTo, key) => { const d = days[key]; return !d || upTo >= d; };
export function openMap(days, upTo) { return Object.fromEntries(Object.keys(days).map((k) => [k, isOpen(days, upTo, k)])); }

// Ohne Angabe vom Server (z. B. Tests, die nur ein Datum setzen): Kalendertag aus JJJJ-MM-TT, Dezember = Tag, davor 0
export function upToFromIso(iso) { const [, m, d] = String(iso || '').split('-').map(Number); return m === 12 ? Math.min(24, d || 0) : 0; }

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const shortDate = (day) => day + '.12.';                       // „8.12.“
export const longDate = (day) => day + '. ' + MONTHS[11];             // „8. Dezember“
export const signLines = (day) => ['Ab dem ' + shortDate(day), 'schau wieder vorbei!'];
export const signToast = (day) => '🔒 Hier ist noch zu – ab dem ' + longDate(day) + '. Schau wieder vorbei! ❄️';

// ---- Hinweisschild: kleines, schlichtes Holzbrett (Text „Ab dem 8.12. – schau wieder vorbei!“), wahlweise an einem Pfosten oder an Schnüren (Tür) ----
// THREE wird hereingereicht (kein Import: der Server lädt diese Datei auch). Ursprung = Fußpunkt des Pfostens bzw. Nagel, Vorderseite = +z.
export function makeSign(THREE, day, { post = true, scale = 1 } = {}) {
  const W = 512, H = 288, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#7b5634'; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.12; g.strokeStyle = '#2e1a0c'; g.lineWidth = 3;   // Maserung
  for (let i = 0; i < 9; i++) { const y = 18 + i * 32; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i * 1.7) * 4); g.stroke(); }
  g.globalAlpha = 1; g.strokeStyle = '#4a2f18'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
  const [a, b] = signLines(day);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const text = (s, y, font, col) => { let px = parseInt(font.match(/(\d+)px/)[1], 10); g.font = font; while (g.measureText(s).width > W - 56 && px > 20) { px -= 2; g.font = font.replace(/\d+px/, px + 'px'); }   // passt immer aufs Brett
    g.fillStyle = 'rgba(25,12,4,.55)'; g.fillText(s, W / 2 + 3, y + 3); g.fillStyle = col; g.fillText(s, W / 2, y); };
  text(a, 108, 'bold 76px Georgia, "Times New Roman", serif', '#fbefd2');
  text(b, 198, 'italic 46px Georgia, "Times New Roman", serif', '#f1dcae');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42 }), dark = new THREE.MeshLambertMaterial({ color: 0x4a2f18 }), snow = new THREE.MeshLambertMaterial({ color: 0xf6f9ff });
  const s = new THREE.Group(), bw = 0.62, bh = bw * H / W, by = post ? 1.02 : -0.2 - bh / 2;
  const board = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.035), [dark, dark, dark, dark, face, face]); board.position.y = by; s.add(board);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.03, 0.03, 0.06), snow); cap.position.y = by + bh / 2 + 0.012; s.add(cap);
  if (post) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, by + bh / 2, 0.06), dark); p.position.set(0, (by + bh / 2) / 2, -0.05); s.add(p); }
  else {   // Schnüre vom Nagel zu den oberen Ecken
    const cord = new THREE.MeshBasicMaterial({ color: 0x2a1a0e }), top = by + bh / 2;
    for (const k of [-1, 1]) { const dx = k * bw * 0.38, L = Math.hypot(dx, top), c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, L, 4), cord); c.position.set(dx / 2, top / 2, -0.01); c.rotation.z = Math.atan2(-dx, top); s.add(c); }
    const nail = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), dark); nail.position.z = -0.01; s.add(nail);
  }
  s.scale.setScalar(scale); s.userData.lockSign = day;
  return s;
}
