// Schneemann-Bau in fünf Schritten: drei Kugeln rollen, Nase & Schal, Hut. Reine Hilfsfunktionen (kein THREE), die Welt zeichnet nur.
// Nach außen bleibt die alte Stufenzählung 0..3 bestehen (Server, Goldenes Buch, Album): „stage 3“ heißt fertig.
// Gespeichert wird in "snowman2" (JSON). Der alte Schlüssel "snowman" (nackte Zahl) wird nur gelesen, nie überschrieben.
export const STEPS = 5;

export const stageOf = (step) => (step >= STEPS ? 3 : Math.min(2, Math.max(0, step)));

export function labelOf(step) {
  if (step >= STEPS) return '⛄ Schneemann streicheln';
  if (step === 3) return '🥕 Nase & Schal (4/' + STEPS + ')';
  if (step === 4) return '🎩 Hut aufsetzen (5/' + STEPS + ')';
  return '⛄ Schneeball rollen (' + (step + 1) + '/' + STEPS + ')';
}

// Alter Stand (0..3, 3 = fertig) oder Serverstufe -> neuer Schritt
const fromStage = (n) => { n = Number(n) || 0; return n >= 3 ? STEPS : Math.max(0, Math.min(2, Math.floor(n))); };

export function loadStep(serverStage = 0, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  let step = 0;
  try {
    const j = JSON.parse(storage?.getItem('snowman2') || 'null');
    if (j && Number.isInteger(j.step)) step = Math.min(STEPS, Math.max(0, j.step));
    step = Math.max(step, fromStage(storage?.getItem('snowman') || 0));   // alter Schlüssel: nur lesen
  } catch { /* egal */ }
  return Math.max(step, fromStage(serverStage));
}

export function saveStep(step, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try { storage?.setItem('snowman2', JSON.stringify({ step })); } catch { /* egal */ }
}
