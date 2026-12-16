// Christbaum selbst schmücken: höchstens 5 Bäume auf dem Dorfplatz (6. wird Brennholz), Bäume stehen erst ungeschmückt,
// Schmuck vom Tisch nehmen und anbringen/abnehmen, Weihnachtsgurke (nur eine), Werkzeug/Schmuck tauschen, Neuladen, alter Speicherstand
//   node tests/decorate.mjs        (Screenshots landen in ../screenshots)
// Wartezeiten laufen über die Spieluhr (simTime): im Software-Rendering schafft der Browser nur wenige Bilder/s.
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3996, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-d-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-13"}' });   // Schmücken ab dem 13.12. (Freischaltung)
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = raffen(async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; });

const b = zeitraffer(await chromium.launch({ args: GL }));
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const W = (fn, a) => p.evaluate(fn, a), G = () => W(() => window.__advent.world.groveInfo());
  const watchToasts = () => W(() => { window.__toasts = []; const t = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
  const toasts = () => W(() => window.__toasts || []), clearToasts = () => W(() => { window.__toasts = []; });
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500); await p.evaluate(() => document.getElementById('admin')?.remove()); await watchToasts(); };
  const game = async (sec) => { const t0 = await W(() => window.__advent.world.simTime()); await poll(async () => (await W(() => window.__advent.world.simTime())) - t0 >= sec, 600000); };
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const E = async () => { await p.keyboard.press('KeyE'); await game(0.25); };
  const atTable = async (id) => { await W((id) => window.__advent.world.decorStand(id), id); await game(0.25); };
  const atSlot = async (i, d) => { await W(([i, d]) => window.__advent.world.slotStand(i, d), [i, d]); await game(0.25); };
  const NAME = { balls: 'Kugeln', lights: 'Lichterkette', tinsel: 'Lametta', top: 'Christbaumspitze', canes: 'Zuckerstangen', ginger: 'Lebkuchen', pickle: 'urke' };
  const take = async (id) => { await atTable(id); await poll(async () => (await btn()).includes(NAME[id]), 15000); await E(); };
  const fellAndTake = async () => {   // Abkürzung: Baum sofort fällen, dann wie der Spieler „mitnehmen“ (Überblendung)
    const q = await G(), i = q.spots.findIndex((s) => s.state === 'tree' && s.g >= 0.5);
    await W((i) => window.__advent.world.forceFell(i), i); await poll(async () => (await G()).spots[i].state === 'down', 60000);
    const lab = (await G()).spots[i].label; await W((i) => window.__advent.world.groveAct(i), i);
    await poll(async () => { const r = await G(); return !r.fading && r.spots[i].state === 'tree'; }, 60000); return { i, lab };
  };
  await load();
  let g = await G();
  // --- Tisch: neben dem Baumbogen, nicht auf einem Weg, gut erreichbar
  { const ds = g.slots.map((s) => Math.hypot(s.x - g.table.x, s.z - g.table.z)), dMin = Math.min(...ds), onP = await W(([x, z]) => window.__advent.world.onPath(x, z, 0.4), [g.table.x, g.table.z]);
    const f = await W(() => window.__advent.world.features), others = f.things.filter((t) => !/Baum schmücken|Christbaumschmuck/.test(t.label)), dO = Math.min(...others.map((t) => Math.hypot(t.x - g.table.thing.x, t.z - g.table.thing.z)));
    check('Schmucktisch neben den 5 Plätzen', dMin > 1.9 && dMin < 3.2 && Math.hypot(g.table.x, g.table.z) < 7.2, 'nächster Platz ' + dMin.toFixed(2) + ' m, r=' + Math.hypot(g.table.x, g.table.z).toFixed(2));
    check('Tisch liegt nicht auf einem Weg, Knopf nicht an anderem Ziel', !onP && dO > 2.2, 'nächstes anderes Ziel ' + dO.toFixed(1) + ' m'); }
  check('Alle 7 Schmuckteile liegen auf dem Tisch', Object.keys(g.table.items).length === 7 && Object.values(g.table.items).every((t) => t.onTable));
  await atTable('balls'); await W(() => { const w = window.__advent.world, q = w.getPlayer(); w.setPlayer(q.x, q.z, q.yaw, -0.42); }); await game(0.4); await shot('D1-schmucktisch');
  // Blick wählt das Teil
  for (const [id, re] of [['balls', /Kugeln nehmen/], ['lights', /Lichterkette nehmen/], ['tinsel', /Lametta nehmen/], ['top', /Christbaumspitze nehmen/], ['canes', /Zuckerstangen nehmen/], ['ginger', /Lebkuchenmännchen nehmen/], ['pickle', /Weihnachtsgurke nehmen/]]) {
    await atTable(id); check('Blick aufs Teil: ' + id, await poll(async () => re.test(await btn()), 15000), await btn()); }

  // --- fünf Bäume holen: stehen ungeschmückt
  const t1 = await fellAndTake(); g = await G();
  check('Erster Baum steht ungeschmückt (nur Ständer)', g.placed === 1 && g.slots.filter((s) => s.filled).length === 1 && g.slots[0].filled && g.slots[0].parts === 0 && Object.keys(g.slots[0].d).length === 0 && !g.slots[0].glow, JSON.stringify(g.slots[0]));
  check('Toast: noch ungeschmückt, Tisch daneben', (await toasts()).some((t) => /nackig.*Tisch/.test(t)), (await toasts()).slice(-2).join(' / '));
  await atSlot(0, 2.2); await W(() => { const w = window.__advent.world, q = w.getPlayer(); w.setPlayer(q.x, q.z, q.yaw, 0.12); }); await game(0.4); await shot('D2-ungeschmueckt');
  for (let n = 2; n <= 5; n++) await fellAndTake();
  g = await G(); check('Fünf Bäume auf dem Platz', g.placed === 5 && g.slots.every((s) => s.filled), 'placed ' + g.placed);
  const ks = g.slots.map((s) => s.k);
  check('Toast: Dorfplatz voll', (await toasts()).some((t) => /Dorfplatz voll/.test(t)));
  // --- sechster Baum: fällen geht, mitnehmen nicht
  await clearToasts();
  { const q = await G(), i = q.spots.findIndex((s) => s.state === 'tree' && s.g >= 0.5);
    check('6. Baum lässt sich fällen', await W((i) => window.__advent.world.forceFell(i), i) && await poll(async () => (await G()).spots[i].state === 'down', 60000));
    g = await G(); check('Knopf am gefällten 6. Baum: Brennholz statt mitnehmen', /Brennholz/.test(g.spots[i].label) && !/mitnehmen/.test(g.spots[i].label), g.spots[i].label);
    check('Freundliche Meldung: Dorfplatz voll', await poll(async () => (await toasts()).some((t) => /Dorfplatz ist voll/.test(t)), 15000), (await toasts()).join(' / '));
    await W((i) => window.__advent.world.groveAct(i), i); await game(0.4); g = await G();
    check('6. Baum wird Brennholz, nichts ersetzt', g.wood === 1 && g.placed === 5 && g.slots.map((s) => s.k).join() === ks.join() && g.spots[i].state === 'tree' && g.spots[i].g < 0.5, 'Holz ' + g.wood + ', Plätze ' + g.slots.map((s) => s.k).join());
    check('Toast Brennholz', (await toasts()).some((t) => /Brennholz/.test(t))); }

  // --- Schmücken: ohne Schmuck Hinweis
  await clearToasts(); await atSlot(0); check('Knopf „Baum schmücken“', await poll(async () => /Baum schmücken/.test(await btn()), 15000), await btn());
  await E(); check('Ohne Schmuck: Hinweis auf den Tisch', (await G()).last === 'hint' && (await toasts()).some((t) => /Tisch/.test(t)));
  // Kugeln: drei Runden, dann abnehmen
  await take('balls'); g = await G();
  check('Kugeln in der Hand, nicht mehr auf dem Tisch', g.item === 'balls' && g.heldVisible.includes('balls') && !g.table.items.balls.onTable && g.hand);
  await atSlot(0); check('Knopf „Kugeln anhängen (0/3)“', await poll(async () => /Kugeln anhängen \(0\/3\)/.test(await btn()), 15000), await btn());
  await shot('D3-kugeln-in-der-hand');
  await E(); g = await G(); const p1 = g.slots[0].parts;
  check('Eine Runde Kugeln hängt', g.slots[0].d.balls === 1 && p1 > 0 && (await btn()).includes('(1/3)'), 'Teile ' + p1 + ', ' + await btn());
  await E(); await E(); g = await G();
  check('Drei Runden, dann „abnehmen“', g.slots[0].d.balls === 3 && /Kugeln abnehmen/.test(await btn()), await btn());
  await E(); g = await G(); check('Abnehmen: Kugeln wieder weg', !g.slots[0].d.balls && g.item === 'balls', JSON.stringify(g.slots[0].d));
  await E(); await E(); await E();
  // alles andere an Baum 0
  for (const [id, n] of [['lights', 1], ['tinsel', 1], ['top', 1], ['canes', 2], ['ginger', 2]]) { await take(id); await atSlot(0); for (let k = 0; k < n; k++) await E(); }
  g = await G();
  check('Baum 0 voll geschmückt (Lichter leuchten)', g.slots[0].d.balls === 3 && g.slots[0].d.lights === 1 && g.slots[0].d.tinsel === 1 && g.slots[0].d.top === 1 && g.slots[0].d.canes === 2 && g.slots[0].d.ginger === 2 && g.slots[0].glow, JSON.stringify(g.slots[0].d));
  check('Prachtbaum-Toast', (await toasts()).some((t) => /Prachtbaum/.test(t)));
  check('Anderes Teil genommen: vorheriges wieder auf dem Tisch', g.item === 'ginger' && g.table.items.balls.onTable && g.table.items.canes.onTable && !g.table.items.ginger.onTable);
  check('Geschmückter Baum bleibt sparsam (wenige Meshes)', g.slots[0].parts <= 3, g.slots[0].parts + ' Meshes');
  // Teil zurücklegen
  await atTable('ginger'); check('Knopf „Lebkuchenmännchen zurücklegen“', await poll(async () => /zurücklegen/.test(await btn()), 15000), await btn());
  await E(); g = await G(); check('Zurückgelegt: Hände leer, Teil auf dem Tisch', g.item === null && g.table.items.ginger.onTable && !g.hand);
  const side = (i, d, t, pi) => W(([i, d, t, pi]) => { const w = window.__advent.world, s = w.groveInfo().slots[i], L = Math.hypot(s.x, s.z), ox = s.x / L, oz = s.z / L, x = s.x + ox * d - oz * t, z = s.z + oz * d + ox * t; w.setPlayer(x, z, Math.atan2(x - s.x, z - s.z), pi); }, [i, d, t, pi]);
  await side(0, 2.6, 1.2, 0.03); await game(0.5); await shot('D4-geschmueckt');

  // --- Weihnachtsgurke: nur eine
  await clearToasts(); await take('pickle'); g = await G();
  check('Gurke genommen, Kissen leer', g.item === 'pickle' && !g.table.items.pickle.onTable);
  await atSlot(1); check('Knopf „Gurke im Baum verstecken“', await poll(async () => /Gurke im Baum verstecken/.test(await btn()), 15000), await btn());
  await E(); g = await G();
  check('Gurke hängt in Baum 1, Hand leer, nicht zurück auf dem Tisch', g.pickle === 1 && g.slots[1].d.pickle === 1 && g.item === null && !g.table.items.pickle.onTable);
  check('Erste Gurke: Hinweis auf den Brauch', (await toasts()).some((t) => /Weihnachtsgurke.*Geschenk/.test(t)), (await toasts()).join(' / '));
  await side(1, 1.5, -0.9, -0.05); await game(0.5); await shot('D5-gurke');
  await atTable('pickle'); check('Am Tisch: „Gurke zurückholen“', await poll(async () => /Gurke aus dem Versteck zurückholen/.test(await btn()), 15000), await btn());
  await E(); g = await G(); check('Gurke zurückgeholt', g.item === 'pickle' && g.pickle === -1 && !g.slots[1].d.pickle);
  await clearToasts(); await atSlot(2); await E(); g = await G();
  check('Neues Versteck in Baum 2, kein zweiter Brauch-Hinweis', g.pickle === 2 && g.slots[2].d.pickle === 1 && !g.slots[1].d.pickle && (await toasts()).some((t) => /Pssst/.test(t)) && !(await toasts()).some((t) => /Brauch/.test(t)));

  // --- Werkzeug und Schmuck schließen sich aus
  await take('canes'); g = await G(); const st = g.stand.axe;
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0, -0.3), [st.x, st.z]); await poll(async () => /Axt/.test(await btn()), 15000); await E(); g = await G();
  check('Axt genommen: Zuckerstangen zurück auf dem Tisch', g.tool === 'axe' && g.item === null && g.table.items.canes.onTable && !g.stand.axe.onRack);
  await take('lights'); g = await G();
  check('Schmuck genommen: Axt zurück am Hackklotz', g.tool === null && g.item === 'lights' && g.stand.axe.onRack && g.heldVisible.join() === 'lights');
  await atSlot(3); await E(); g = await G(); check('Lichterkette an Baum 3', g.slots[3].d.lights === 1 && g.slots[3].glow);

  // --- Neuladen: Schmuck, Gurke, Holz, Limit bleiben
  const before = g.slots.map((s) => JSON.stringify(s.d)).join('|');
  await load(); g = await G();
  check('Nach Neuladen: Schmuck je Baum gleich', g.slots.map((s) => JSON.stringify(s.d)).join('|') === before, g.slots.map((s) => JSON.stringify(s.d)).join('|'));
  check('Nach Neuladen: 5 Bäume, Gurke in Baum 2, Holz 1, Hände leer', g.placed === 5 && g.pickle === 2 && !g.table.items.pickle.onTable && g.wood === 1 && g.item === null && g.slots[0].parts > 0 && g.slots[0].glow);
  await W(() => { const w = window.__advent.world, s = w.groveInfo().slots, cx = s.reduce((a, q) => a + q.x, 0) / 5, cz = s.reduce((a, q) => a + q.z, 0) / 5, L = Math.hypot(cx, cz); w.setPlayer(cx / L * 11.5, cz / L * 11.5, Math.atan2(cx / L, cz / L) - 0.12, 0.02); });
  await game(0.5); await shot('D6-dorfplatz');
  await W(() => window.__advent.world.setMode('orbit')); await game(0.2); check('Übersicht: Hand ausgeblendet', !(await G()).hand); await W(() => window.__advent.world.setMode('walk'));

  // --- alter Speicherstand (vor dem Limit, 8 Bäume): robust laden
  await W(() => localStorage.setItem('grove', JSON.stringify({ n: 8, axe: 5, saw: 3, s: [[0.3, 1, 0.8]] })));
  await load(); g = await G();
  check('Alter Stand mit 8 Bäumen: 5 Plätze belegt, klassisch geschmückt', g.placed === 5 && g.n === 8 && g.slots.every((s) => s.filled && s.d.balls === 2 && s.d.lights === 1 && s.d.top === 1) && g.pickle === -1 && g.table.items.pickle.onTable, JSON.stringify(g.slots.map((s) => s.d)));
  await W(() => localStorage.setItem('grove', '{"n":"x","p":[{"k":-3,"h":"y","d":{"balls":99,"pickle":1,"foo":2}},null,7,{"k":2,"d":{"pickle":1}}]}'));
  await load(); g = await G();
  check('Kaputter Stand: begrenzt, nur eine Gurke', g.placed === 2 && g.slots[0].d.balls === 3 && !g.slots[0].d.foo && g.pickle === 0 && !g.slots[3].d.pickle, JSON.stringify(g.slots.map((s) => s.d)));
  check('Keine Skriptfehler', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
