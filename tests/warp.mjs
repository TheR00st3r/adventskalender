// Zeitraffer für die Tests: das Spiel rechnet je Bild mehrere Zeitschritte (window.__warp in world.js), gezeichnet wird nur der letzte.
//   const b = zeitraffer(await chromium.launch(...));   // Browser vorbereiten (vor dem ersten goto)
//   await sleep(3000);                                   // ab 1 s: wartet 3 s Spielzeit statt Wanduhr
//   const poll = raffen(async (fn, ms) => { ... });      // Warten auf eine Bedingung im Zeitraffer
// Solange eine Taste oder die Maus gedrückt ist, läuft das Spiel in Echtzeit. WARP=1 schaltet den Zeitraffer ab.
const FAKTOR = Number(process.env.WARP || 8), AB = 1000, pages = new Set();
const echt = (ms) => new Promise((r) => setTimeout(r, ms));
const live = () => [...pages].filter((p) => !p.isClosed());

function init() {   // läuft im Browser: Uhr mit Vorlauf, __warp ruht, solange etwas gedrückt ist
  const now = performance.now.bind(performance); window.__skew = 0; performance.now = () => now() + window.__skew;
  let soll = 0; const held = new Set();
  Object.defineProperty(window, '__warp', { configurable: true, get: () => (held.size ? 0 : soll), set: (n) => { soll = n; } });
  addEventListener('keydown', (e) => held.add(e.code), true); addEventListener('keyup', (e) => held.delete(e.code), true);
  addEventListener('pointerdown', (e) => held.add('p' + e.pointerId), true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => held.delete('p' + e.pointerId), true);
  addEventListener('blur', () => held.clear());
}

export function zeitraffer(browser) {
  const ctx = browser.newContext.bind(browser), page = browser.newPage.bind(browser);
  browser.newContext = async (o) => { const c = await ctx(o); await c.addInitScript(init); c.on('page', (p) => pages.add(p)); return c; };
  browser.newPage = async (o) => { const p = await page(o); await p.addInitScript(init); pages.add(p); return p; };
  return browser;
}

export async function sleep(ms) {
  const list = ms >= AB && FAKTOR > 1 ? live() : [];
  if (!list.length) return echt(ms);
  const t0 = Date.now();
  const done = await Promise.all(list.map((p) => p.evaluate(([s, f]) => new Promise((ok) => {
    const w = window.__advent?.world; if (!w?.simTime) return ok(false);
    const end = w.simTime() + s; let off = false;
    const stop = () => { if (off) return; off = true; window.__warp = 0; clearTimeout(cap); ok(true); };
    const cap = setTimeout(stop, s * 1000);   // steht die Spielzeit, dauert es höchstens so lange wie ohne Zeitraffer
    const tick = () => { if (off) return; const left = end - w.simTime(); if (left <= 0) return stop(); window.__warp = Math.min(f, Math.ceil(left / 0.05)); requestAnimationFrame(tick); };
    tick();
  }), [ms / 1000, FAKTOR]).catch(() => false)));
  if (!done.some(Boolean)) await echt(Math.max(0, ms - (Date.now() - t0)));
}

const stelle = (n) => Promise.all(live().map((p) => p.evaluate((n) => { window.__warp = n; }, n).catch(() => {})));
export const raffen = (fn) => async (...a) => { await stelle(FAKTOR); try { return await fn(...a); } finally { await stelle(0); } };
