// Tannenbaum-Wäldchen: Werkzeug nehmen, Baum mit der Axt fällen, Stumpf, mitnehmen (Sammelplatz; Schmücken/Limit: tests/decorate.mjs), zweiter Baum mit der Säge, Hinweis ohne Werkzeug, Neuladen
//   node tests/grove.mjs        (Screenshots landen in ../screenshots)
// Wartezeiten laufen über die Spieluhr (simTime): im Software-Rendering schafft der Browser nur wenige Bilder/s.
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3994, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-g-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-13"}' });   // Christbaum schlagen ab dem 13.12. (Freischaltung)
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500); await p.evaluate(() => document.getElementById('admin')?.remove()); };
  await load();
  const W = (fn, a) => p.evaluate(fn, a), G = () => W(() => window.__advent.world.groveInfo()), getP = () => W(() => window.__advent.world.getPlayer());
  const game = async (sec) => { const t0 = await W(() => window.__advent.world.simTime()); await poll(async () => (await W(() => window.__advent.world.simTime())) - t0 >= sec, 600000); };
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const watchToasts = () => W(() => { window.__toasts = []; const t = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
  const toasts = () => W(() => window.__toasts || []);   // alle bisherigen Meldungen (ein Schneesturm-Hinweis kann die letzte überdecken)
  await watchToasts();
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const face = (x, z, tx, tz, pitch = -0.1) => W(([x, z, y, pi]) => window.__advent.world.setPlayer(x, z, y, pi), [x, z, Math.atan2(-(tx - x), -(tz - z)), pitch]);
  const standBefore = async (sp, d = 1.3) => {   // neben die Tanne stellen, dort wo die anderen Bäumchen am weitesten weg sind
    const q = await G(), others = q.spots.filter((o) => o.i !== sp.i).map((o) => o.thing).concat([q.stand.axe, q.stand.saw]); let best = null;
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, x = sp.x + Math.cos(a) * d, z = sp.z + Math.sin(a) * d, m = Math.min(...others.map((o) => Math.hypot(o.x - x, o.z - z))); if (!best || m > best.m) best = { x, z, m }; }
    await face(best.x, best.z, sp.x, sp.z); await game(0.2); };

  let g = await G();
  const rG = Math.hypot(g.x, g.z), fDist = g.spots.map((s) => Math.hypot(s.x, s.z));
  check('Wäldchen am Dorfrand mit 12–20 jungen Tannen', g.spots.length >= 12 && g.spots.length <= 20 && Math.min(...fDist) > 33 && Math.max(...fDist) < 49, g.spots.length + ' Tannen, Mitte r=' + rG.toFixed(1) + ' m, Bäume r=' + Math.min(...fDist).toFixed(1) + '–' + Math.max(...fDist).toFixed(1) + ' m');
  check('Tannen 1,5–2,6 m hoch, alle fällbar', g.spots.every((s) => s.h >= 1.5 && s.h <= 2.6 && s.g === 1 && s.state === 'tree'));
  { const f = await W(() => window.__advent.world.features), pond = f.pond, others = f.things.filter((t) => !/Baum fällen|Axt|Säge|Handsäge/.test(t.label));
    const minD = Math.min(...others.map((t) => Math.min(...g.spots.map((s) => Math.hypot(s.x - t.x, s.z - t.z)))));
    const pondD = Math.min(...g.spots.map((s) => { const t = Math.max(0, Math.min(pond.len, (s.x - pond.x0) * pond.ax + (s.z - pond.z0) * pond.az)); return Math.hypot(s.x - pond.x0 - pond.ax * t, s.z - pond.z0 - pond.az * t) - pond.r; }));
    check('Wäldchen baut nichts zu (Abstand zu anderen Zielen, Teich)', minD > 5 && pondD > 6, 'nächstes Ziel ' + minD.toFixed(1) + ' m, Teichufer ' + pondD.toFixed(1) + ' m'); }
  check('Sammelplatz: 5 leere Plätze auf dem Dorfplatz', g.slots.length === 5 && g.slots.every((s) => !s.filled && Math.hypot(s.x, s.z) < 7.5));
  // Bäume nach Nähe zum Werkzeugständer
  const near = g.spots.map((s) => ({ ...s, d: Math.hypot(s.x - g.stand.axe.x, s.z - g.stand.axe.z) })).sort((a, c) => a.d - c.d);
  const t1 = near[0], t2 = near.find((s) => Math.hypot(s.x - t1.x, s.z - t1.z) > 2.6);
  // Annäherung: Blick vom Trampelpfad aufs Wäldchen
  { const ux = g.x / rG, uz = g.z / rG; await face(g.x - ux * 15, g.z - uz * 15, g.x, g.z, -0.06); await game(0.3); await shot('G1-waeldchen'); }

  // --- ohne Werkzeug: Hinweis
  await standBefore(t1);
  check('Knopf „Baum fällen“ an der Tanne', await poll(async () => /Baum fällen/.test(await btn()), 15000), await btn());
  await p.keyboard.press('KeyE'); await game(0.2);
  check('Ohne Werkzeug: Hinweis-Toast', (await G()).last === 'notool' && (await toasts()).some((t) => /erst am Hackklotz/.test(t)), (await toasts()).join(' / '));
  check('Ohne Werkzeug fällt nichts', (await G()).chop === null && (await G()).spots[t1.i].hp === 0);

  // --- Axt nehmen
  await face(g.stand.axe.x, g.stand.axe.z, g.x, g.z, -0.3);
  check('Knopf „Axt nehmen“ am Hackklotz', await poll(async () => /Axt nehmen/.test(await btn()), 15000), await btn());
  await p.keyboard.press('KeyE'); await game(0.5);
  g = await G();
  check('Axt in der Hand, nicht mehr am Klotz', g.tool === 'axe' && g.hand && !g.stand.axe.onRack && g.stand.saw.onRack);
  check('Knopf wechselt auf „zurücklegen“', /Axt zurücklegen/.test(await btn()), await btn());

  // --- Baum mit der Axt fällen: 5 Hiebe
  await standBefore(t1);
  check('Mit Axt: Knopf „🪓 Baum fällen“', await poll(async () => /🪓 Baum fällen/.test(await btn()), 15000), await btn());
  await shot('G2-axt-in-der-hand');
  await p.keyboard.press('KeyE');
  let swingShot = false;
  for (let hit = 1; hit <= 5; hit++) {
    if (hit > 1) { await p.keyboard.press('KeyE'); }
    if (!swingShot) { if (await poll(async () => { const c = (await G()).chop; return c && c.swing > 0.26 && c.swing < 0.38; }, 30000)) { await shot('G3-axt-schwung'); swingShot = true; } }
    await poll(async () => { const s = (await G()).spots[t1.i]; return s.hp >= hit / 5 - 1e-6; }, 60000);
    await poll(async () => { const c = (await G()).chop; return !c || c.swing < 0; }, 60000);
  }
  g = await G();
  check('Fünf Hiebe: Baum fällt', ['fall', 'down'].includes(g.spots[t1.i].state) && g.nAxe === 1, 'Zustand ' + g.spots[t1.i].state + ', hp ' + g.spots[t1.i].hp.toFixed(2));
  check('Holzspäne-Schwung sichtbar (Screenshot)', swingShot);
  { const s = g.spots[t1.i], pl = await getP(), dx = pl.x - s.x, dz = pl.z - s.z, L = Math.hypot(dx, dz) || 1; await face(s.x + dx / L * 3.6 - dz / L * 2.2, s.z + dz / L * 3.6 + dx / L * 2.2, s.x, s.z, -0.12); }   // einen Schritt zurück und zur Seite
  await poll(async () => { const q = await W(() => window.__advent.world.groveInfo()); return q.spots[t1.i].state !== 'fall' || q.spots[t1.i].fallT > 1.5; }, 120000); await shot('G4-baum-faellt');
  check('Baum liegt', await poll(async () => (await G()).spots[t1.i].state === 'down', 120000));
  g = await G();
  check('Baumstumpf bleibt stehen', !!g.spots[t1.i].stump && Math.hypot(g.spots[t1.i].stump.x - t1.x, g.spots[t1.i].stump.z - t1.z) < 0.01);
  check('Glückwunsch (Axt)', (await toasts()).some((t) => /Holzfäller/.test(t)), (await toasts()).join(' / '));
  { const s = g.spots[t1.i], dx = s.thing.x - s.x, dz = s.thing.z - s.z, L = Math.hypot(dx, dz); await face(s.x - dz / L * 2.6 - dx / L * 0.8, s.z + dx / L * 2.6 - dz / L * 0.8, s.thing.x, s.thing.z, -0.4); await game(0.3); await shot('G5-baum-liegt');   // von der Seite
    await face(s.thing.x + 0.05, s.thing.z, s.x, s.z, -0.3); }
  check('Knopf „Baum mitnehmen“', await poll(async () => /Baum mitnehmen/.test(await btn()), 15000), await btn());
  await p.keyboard.press('KeyE');
  check('Baum wird mitgenommen', await poll(async () => { const q = await G(); return q.placed === 1 && !q.fading; }, 120000));
  g = await G();
  { const pl = await getP(), s = g.slots.find((x) => x.filled);
    check('Baum steht (noch ungeschmückt) am Sammelplatz, Spieler davor', g.slots.filter((x) => x.filled).length === 1 && !!s && s.parts === 0 && Math.hypot(pl.x - s.x, pl.z - s.z) < 4.5, 'Abstand ' + (s ? Math.hypot(pl.x - s.x, pl.z - s.z).toFixed(1) : '-') + ' m'); }
  check('Toast „steht jetzt auf dem Dorfplatz“', (await toasts()).some((t) => /Dorfplatz/.test(t)));
  check('Axt liegt nach dem Mitnehmen von selbst wieder im Hackklotz', g.tool === null && !g.hand && g.stand.axe.onRack && g.stand.saw.onRack && /Axt nehmen/.test(g.stand.axe.label), g.tool + ', ' + g.stand.axe.label);
  check('Toast nennt das zurückgelegte Werkzeug', (await toasts()).some((t) => /Axt steckt wieder im Hackklotz/.test(t)));
  await game(0.3); await shot('G6-sammelplatz');
  { await face(g.stand.axe.x, g.stand.axe.z, g.x, g.z, -0.5); await game(0.3); await shot('NB4-werkzeug-zurueck'); }
  check('Am gefällten Platz wächst ein Bäumchen nach (noch zu klein)', g.spots[t1.i].state === 'tree' && g.spots[t1.i].g < 0.5 && /zu klein/.test(g.spots[t1.i].label) && !!g.spots[t1.i].stump);

  // --- zweiter Baum mit der Säge (erst wieder die Axt nehmen, dann tauschen)
  await W(([x, z]) => { const w = window.__advent.world; w.setPlayer(x, z, 0, -0.3); w.lookAtThing('Axt'); }, [g.stand.axe.x, g.stand.axe.z]);
  check('Axt erneut nehmbar', await poll(async () => /Axt nehmen/.test(await btn()), 15000), await btn());
  await p.keyboard.press('KeyE'); await game(0.4);
  await W(([x, z]) => { const w = window.__advent.world; w.setPlayer(x, z, 0, -0.3); w.lookAtThing('Säge'); }, [g.stand.saw.x, g.stand.saw.z]);
  check('Knopf „Säge statt Axt nehmen“', await poll(async () => /Säge statt Axt/.test(await btn()), 15000), await btn());
  await p.keyboard.press('KeyE'); await game(0.4); g = await G();
  check('Getauscht: Säge in der Hand, Axt wieder am Klotz', g.tool === 'saw' && g.stand.axe.onRack && !g.stand.saw.onRack && g.hand);
  await standBefore(t2);
  check('Mit Säge: Knopf „🪚 Baum sägen“', await poll(async () => /🪚 Baum sägen/.test(await btn()), 15000), await btn());
  await p.keyboard.down('KeyE');
  check('Sägen läuft, Fortschritt im Knopf', await poll(async () => /Sägen … [1-9]\d* %/.test(await btn()), 60000), await btn());
  await poll(async () => (await G()).spots[t2.i].hp > 0.3, 120000);
  g = await G(); await shot('G7-saege');
  check('Zum Sägen in die Hocke', g.dip > 0.3 && g.chop?.sawing, 'Absenkung ' + g.dip.toFixed(2) + ' m');
  await p.keyboard.up('KeyE');
  const hpPause = (await G()).spots[t2.i].hp;
  await p.keyboard.down('KeyW'); await game(0.4); await p.keyboard.up('KeyW'); g = await G();
  check('Loslaufen unterbricht, Fortschritt bleibt', g.chop === null && g.spots[t2.i].hp >= hpPause - 1e-6 && g.spots[t2.i].hp < 1, 'hp ' + g.spots[t2.i].hp.toFixed(2));
  await standBefore(t2);
  check('Knopf zeigt „Weitersägen“', await poll(async () => /Weitersägen/.test(await btn()), 15000), await btn());
  await p.keyboard.down('KeyE');
  check('Fertig gesägt: Baum fällt', await poll(async () => ['fall', 'down'].includes((await G()).spots[t2.i].state), 240000));
  await p.keyboard.up('KeyE');
  check('Baum liegt (Säge)', await poll(async () => (await G()).spots[t2.i].state === 'down', 120000));
  check('Glückwunsch (Säge)', (await toasts()).some((t) => /gesägt/.test(t)), (await toasts()).join(' / '));
  { const s = (await G()).spots[t2.i]; await face(s.thing.x + 0.05, s.thing.z, s.x, s.z, -0.3); }
  check('Knopf „Baum mitnehmen“ (2)', await poll(async () => /Baum mitnehmen/.test(await btn()), 15000));
  await W(() => window.__advent.world.interact());
  check('Zweiter Baum am Sammelplatz', await poll(async () => { const q = await G(); return q.placed === 2 && !q.fading && q.slots.filter((x) => x.filled).length === 2; }, 120000));
  g = await G();
  check('Säge hängt nach dem Mitnehmen wieder am Gestell', g.tool === null && !g.hand && g.stand.saw.onRack && g.stand.axe.onRack);
  check('Zähler: 2 geschlagen (1× Axt, 1× Säge)', g.n === 2 && g.nAxe === 1 && g.nSaw === 1);
  { const s = g.slots.filter((x) => x.filled), cx = (s[0].x + s[1].x) / 2, cz = (s[0].z + s[1].z) / 2, L = Math.hypot(cx, cz); await face(cx / L * 9.3, cz / L * 9.3, cx * 0.6, cz * 0.6, -0.02); await game(0.3); await shot('G8-zwei-baeume'); }

  // --- Werkzeug während anderer Aktivitäten ausgeblendet, Übersicht
  await W(([x, z]) => { const w = window.__advent.world; w.setPlayer(x, z, 0, -0.3); w.lookAtThing('[Ss]äge'); }, [g.stand.saw.x, g.stand.saw.z]); await game(0.2); await W(() => window.__advent.world.interact()); await game(0.4);
  await W(() => window.__advent.world.setMode('orbit')); await game(0.2);
  check('Übersicht: Werkzeug ausgeblendet', !(await G()).hand);
  await W(() => window.__advent.world.setMode('walk')); await game(0.2);
  check('Zurück: Werkzeug wieder in der Hand', (await G()).hand && (await G()).tool === 'saw');

  // --- Neuladen: Stümpfe bleiben, Bäume zur Hälfte nachgewachsen, Sammelplatz bleibt
  await load(); await watchToasts(); g = await G();
  check('Nach Neuladen: 2 Bäume auf dem Platz, Zähler gemerkt', g.n === 2 && g.slots.filter((x) => x.filled).length === 2 && g.nSaw === 1);
  check('Nach Neuladen: Stümpfe da, Bäume halb nachgewachsen', [t1.i, t2.i].every((i) => !!g.spots[i].stump && g.spots[i].g >= 0.5 && g.spots[i].state === 'tree'), [t1.i, t2.i].map((i) => g.spots[i].g.toFixed(2)).join(', '));
  check('Wäldchen nie leer', g.spots.filter((s) => s.g >= 0.5).length === g.spots.length);
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
