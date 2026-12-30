// Nordpol (Finale des PolarXpress): Ziel nur ab dem 24.12. – erscheint und verschwindet live, wenn der Admin das Datum ändert (ohne Neuladen),
// Fahrt hin (Tunnel-Abzweigung, Überblendung, eigene Szene), Aussteigen, Weihnachtsmann und Glöckchen, Werkstatt, Schlittenstart, Heimfahrt bis zum Dorfbahnhof,
// Läuten im Dorf (Reaktion), Glöckchen bleibt nach dem Neuladen, Unterbrechungen am Nordpol (Übersicht / „Heute“ / Türchen), Handy hoch und quer, keine Fehler.
//   node tests/nordpol.mjs        (Screenshots landen in ../screenshots, Präfix NP)
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { GL } from './gl.mjs';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3983, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-np-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const setDate = (d) => fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: d }) });
await setDate('2026-12-23');
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = raffen(async (fn, ms) => { const end = Date.now() + ms * 6; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; });

const b = zeitraffer(await chromium.launch({ args: GL }));
const open = async (opts, admin = false) => {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const load = async () => { await p.goto(BASE + '/?skipintro' + (admin ? '&admin=t' : '')); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1000); };
  await load();
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.trainInfo()), np = () => W(() => window.__advent.world.npInfo()), sim = () => W(() => window.__advent.world.simTime());
  const wait = async (s) => { const t = await sim(); while ((await sim()) - t < s) await sleep(60); };
  const act = (k, v) => W(([k, v]) => window.__advent.world.trainAct(k, v), [k, v]), npAct = (k, v) => W(([k, v]) => window.__advent.world.npAct(k, v), [k, v]);
  const speed = (k) => W((k) => window.__advent.world.trainSpeed(k), k), npSpeed = (k) => W((k) => window.__advent.world.npSpeed(k), k);
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const label = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const st = (await W(() => window.__advent.world.features.train)).station;
  const state = (s, ms = 240000) => poll(async () => (await info()).state === s, ms);
  const arriveNow = async () => { await poll(async () => { await W(() => window.__advent.world.trainEnsure()); return (await info()).built; }, 120000); await act('arrive');
    await poll(async () => { const i = await info(); if (i.state === 'arriving' || i.state === 'return') await act('now'); return i.state === 'waiting' && i.stop === 'dorf'; }, 120000); };
  const boardNow = async (ci = 0) => { const bt = (await info()).board[ci]; await W(([x, z, y]) => window.__advent.world.setPlayer(x, z, y, -0.05), [bt.x, bt.z, st.rot + Math.PI]); await wait(0.3); await act('board', ci); return poll(async () => (await info()).on, 10000); };
  const routeBtns = () => p.locator('#tr-btns button[data-k^="route:"]').count();
  // bis an den Nordpol: einsteigen, Ziel wählen, abfahren, kurz vor den Tunnel springen, Überblendung, Ankunft am Bahnsteig „Nordpol“
  const toPole = async (shotsPrefix) => {
    await W(() => window.__advent.world.setMode('walk')); await arriveNow(); await boardNow(0);
    if ((await info()).next !== 'nordpol') await p.locator('#tr-btns button[data-k="route:nordpol"]').click();
    await act('depart'); await state('ride', 20000); await act('skip', 348);
    const faded = await poll(async () => (await np()).fade !== null, 60000);
    if (shotsPrefix) { await poll(async () => /hold/.test((await np()).fade || ''), 30000); await shot(shotsPrefix + '-ueberblendung'); }
    const there = await poll(async () => (await np()).active && (await info()).route === 'np-hin', 60000);
    return faded && there;
  };
  const arrivePole = async () => { const i = await np(); await poll(async () => (await np()).fade === null, 30000); await act('skip', i.s.stop - i.s.start - 20); await speed(4); const ok = await poll(async () => (await info()).state === 'arrived' && (await info()).stop === 'nordpol', 120000); await speed(1); return ok; };
  const getOff = async () => { await act('stand'); await act('off'); return poll(async () => (await np()).here, 10000); };
  return { ctx, p, errs, W, info, np, wait, act, npAct, speed, npSpeed, shot, label, st, state, arriveNow, boardNow, routeBtns, toPole, arrivePole, getOff, load };
};

try {
  const g = await open({ viewport: { width: 1000, height: 640 } }, true), { p, W, info, np, wait, act, npAct, npSpeed, speed, shot, label, st, state, arriveNow, boardNow, routeBtns, toPole, arrivePole, getOff } = g;
  check('Admin-Leiste da (Datum simulieren)', await p.locator('#adm-date').count() === 1);
  // ---- 23.12.: kein Nordpol ----
  check('23.12.: Nordpol nicht verfügbar', !(await np()).open);
  await arriveNow(); await boardNow(0); await wait(0.4);
  check('23.12.: keine Zielwahl im Zug (nur die Runde)', (await routeBtns()) === 0, 'Knöpfe ' + await routeBtns());
  await act('off'); await wait(0.3);
  // ---- Admin setzt 24.12. (Knopf „24.12.“): erscheint sofort, ohne Neuladen ----
  const loads0 = await W(() => performance.getEntriesByType('navigation').length + ':' + performance.timeOrigin);
  await W(() => new MutationObserver(() => { if (/Nordpol/.test(document.getElementById('toast').textContent)) window.__npHinweis = true; }).observe(document.getElementById('toast'), { childList: true }));   // im Zeitraffer steht der Hinweis nur Sekundenbruchteile da
  await p.locator('#adm-all').click();
  check('24.12. per Admin-Knopf: Nordpol sofort verfügbar (ohne Neuladen)', await poll(async () => (await np()).open, 20000));
  check('Hinweis „Heiligabend … Nordpol“', await poll(() => W(() => !!window.__npHinweis), 15000));
  await boardNow(0); await wait(0.4);
  check('Im Zug: Zielwahl „Rund ums Dorf“ / „Zum Nordpol“, Nordpol vorgewählt', (await routeBtns()) === 2 && (await info()).next === 'nordpol' && /Nordpol/.test(await p.locator('#tr-status').innerText()), (await routeBtns()) + ' ' + (await info()).next);
  await shot('NP1-zielwahl');
  await act('off'); await wait(0.3);
  // ---- zurück auf den 23.: verschwindet wieder ----
  await p.locator('#adm-date').fill('2026-12-23'); await p.locator('#adm-set').click();
  check('Zurück auf 23.12.: Nordpol verschwindet sofort', await poll(async () => !(await np()).open, 20000));
  await boardNow(0); await wait(0.4); check('23.12.: Zielwahl wieder weg', (await routeBtns()) === 0 && (await info()).next === 'dorf'); await act('off'); await wait(0.3);
  check('Seite wurde nie neu geladen', loads0 === await W(() => performance.getEntriesByType('navigation').length + ':' + performance.timeOrigin));
  await p.locator('#adm-all').click(); await poll(async () => (await np()).open, 20000);
  await W(() => document.getElementById('admin')?.remove());
  // ---- Hinfahrt ----
  check('Hinfahrt: im Eisberg-Tunnel Überblendung, dann Nordpolstrecke', await toPole('NP2'));
  { const i = await np(); check('Nordpol-Szene aufgebaut (Modell geladen)', i.ready && i.models, JSON.stringify({ ready: i.ready, models: i.models })); }
  await poll(async () => (await np()).fade === null, 30000);
  await act('sit', 9); await act('look', { yaw: 1.2, pitch: 0.12 }); await wait(0.6); await shot('NP3-fahrt-nordlicht');
  // Im Dezember 2026 war hier alles schwarz, ohne Fehlermeldung (sicht.js): mittlere Helligkeit des Bildes prüfen
  { const q = await p.context().newPage(), u = (await p.screenshot()).toString('base64'), hell = await q.evaluate(async (u) => { const im = new Image(); im.src = 'data:image/png;base64,' + u; await im.decode(); const k = document.createElement('canvas'); k.width = 60; k.height = 40; const g = k.getContext('2d'); g.drawImage(im, 0, 0, 60, 40); const d = g.getImageData(12, 10, 36, 20).data, l = []; for (let i = 0; i < d.length; i += 4) l.push((d[i] + d[i + 1] + d[i + 2]) / 3); return l.sort((a, b) => a - b)[l.length >> 1]; }, u); await q.close(); check('Der Nordpol ist zu sehen (Bild nicht schwarz)', hell > 8, 'Helligkeit ' + hell.toFixed(0)); }
  // auf der Nordpolstrecke über die offenen Bühnen in den Kakaowagen und zurück
  { await act('stand'); await act('at', { car: 0, x: 0, z: -3.5 }); await act('look', 0); await p.keyboard.down('KeyW'); const there = await poll(async () => (await info()).car === 1, 30000); await p.keyboard.up('KeyW');
    await act('at', { car: 1, x: 0, z: 5.0 }); await act('look', { yaw: 1.4, pitch: 0.1 }); await wait(0.4); await shot('PY13-nordpol-buehne');
    await act('look', Math.PI); await p.keyboard.down('KeyW'); const back = await poll(async () => (await info()).car === 0, 30000); await p.keyboard.up('KeyW');
    check('Nordpolstrecke: über die Bühnen in den Kakaowagen und zurück', there && back, JSON.stringify(await info().then((i) => [i.car, i.z]))); await act('at', { car: 0, x: 0, z: 0.6 }); await act('sit', 9); }
  { const i = await np(); await act('skip', i.s.st - i.s.start - 60); await act('look', { yaw: 1.45, pitch: -0.02 }); await wait(0.8); await shot('NP4-ankunft-blick'); }
  check('Ankunft am Bahnhof „Nordpol“', await arrivePole());
  check('Ansage/Anzeige am Nordpol', /Nordpol/.test(await p.locator('#tr-status').innerText()), await p.locator('#tr-status').innerText());
  check('Am Nordpol: keine Zielwahl, keine „Noch eine Runde“', (await routeBtns()) === 0 && !(await p.locator('#tr-btns button[data-k="again"]').count()));
  check('Aussteigen am Nordpol', await getOff());
  await poll(async () => !!(await np()).hud, 5000);
  { const i = await np(); check('Auf dem Bahnsteig, Hinweis zum Weihnachtsmann', Math.abs(i.pos.z - 43.2) < 1 && /Weihnachtsmann/.test(i.hud || ''), JSON.stringify(i.pos) + ' ' + i.hud); }
  { const pos = await W(() => JSON.parse(localStorage.getItem('pos') || 'null')); await g.wait(2.4); const pos2 = await W(() => window.__advent.world.getPlayer());
    check('Gemerkte Position am Nordpol = Dorfbahnsteig', Math.hypot(pos2.x - st.x, pos2.z - st.z) < 8, JSON.stringify(pos2)); }
  await npAct('look', { x: 0, z: 0, pitch: 0.05 }); await wait(0.6); await shot('NP5-bahnsteig-blick-zum-platz');
  // Gehen und Kollision
  { await npAct('at', { x: 0, z: 30, yaw: 0 }); await p.keyboard.down('KeyW'); await wait(1.5); await p.keyboard.up('KeyW'); const i = await np(); check('Gehen am Nordpol (W)', i.pos.z < 27, JSON.stringify(i.pos)); }
  { const q = await npAct('collideAt', { x: 0, z: 0.2 }); check('Kollision: Nordpol-Pfahl', Math.hypot(q.x, q.z) > 0.9, JSON.stringify(q)); }
  { const q = await npAct('collideAt', { x: 0, z: -32.3 }); check('Kollision: Werkstatt-Rückwand', q.z > -31.8 || q.z < -32.9, JSON.stringify(q)); }
  { const q = await npAct('collideAt', { x: 0, z: 46 }); check('Gleis nicht betretbar (Bahnsteigkante)', q.z < 44, JSON.stringify(q)); }
  { const q = await npAct('collideAt', { x: 80, z: 0 }); check('Ränder des Nordpols', q.x <= 48.01, JSON.stringify(q)); }
  // Werkstatt
  await npAct('at', { x: 0, z: -12, yaw: 0 }); await npAct('look', { x: 0, z: -26, pitch: 0.12 }); await wait(0.5); await shot('NP6-werkstatt-aussen');
  await npAct('at', { x: 1, z: -21.5, yaw: 0 }); await npAct('look', { x: -2, z: -29, pitch: -0.12 }); await wait(0.6); await shot('NP7-werkstatt-innen');
  { const f = await npAct('floor'); check('In der Halle: Dielenboden', Math.abs(f - 0.34) < 0.01, f); }
  { await npAct('at', { x: -5.8, z: -23.2, yaw: Math.PI / 2 }); await wait(0.3); check('Wichtel ansprechen', /Wichtel/.test(await label()), await label()); await p.keyboard.press('KeyE'); check('Wichtel antwortet', await poll(async () => /Wichtel/.test(await W(() => document.getElementById('bubbles').innerText)), 8000)); }
  // ---- Tiere, Husky-Gespann, fliegende Herde, wechselnde Nordlichter ----
  { const A = (await np()).arctic, kinds = A.animals.map((a) => a.kind).sort().join();
    check('Tiere da: 2 Eisbären, 1 Walross, 4 Pinguine, 4 Huskys (mit Modellen)', kinds === 'bear,bear,husky,husky,husky,husky,penguin,penguin,penguin,penguin,walrus' && A.animals.every((a) => a.model), kinds);
    // Beim Tier danebenstellen (von der Platzseite her), ansehen, streicheln
    const visit = async (kind, d, name) => { const a = (await np()).arctic.animals.find((x) => x.kind === kind), L = Math.hypot(a.x, a.z); await npAct('at', { x: a.x - a.x / L * d, z: a.z - a.z / L * d }); await npAct('look', { x: a.x, z: a.z, pitch: -0.22 }); await wait(0.7);
      const l = await label(), n0 = (await np()).arctic.animals.reduce((s, x) => s + x.pets, 0); await p.keyboard.press('KeyE'); await wait(0.45); await shot(name);
      check(kind + ': Streicheln', /streicheln/.test(l) && (await np()).arctic.animals.reduce((s, x) => s + x.pets, 0) === n0 + 1, l); };
    await visit('bear', 2.1, 'NP17-eisbaer'); await visit('walrus', 2.2, 'NP18-walross'); await visit('penguin', 1.2, 'NP19-pinguin');
    await npAct('at', { x: 14, z: 17 }); await npAct('look', { x: 23, z: 26, pitch: -0.18 }); await wait(0.6); await shot('NP20-eisflaeche');
    await npAct('at', { x: -7, z: 12 }); await npAct('sledRest', 0); await wait(0.5); const s0 = (await np()).arctic.team.s; await wait(2.5); check('Husky-Gespann läuft', (await np()).arctic.team.s > s0 + 2, JSON.stringify((await np()).arctic.team));
    { const T = (await np()).arctic.team; await npAct('look', { x: T.x, z: T.z, pitch: -0.1 }); } await wait(0.4); await shot('NP21-gespann');
    { await W(() => { const w = window.__advent.world, T = w.npInfo().arctic.team; w.npAct('at', { x: T.x + 1.6, z: T.z }); }); await wait(2); const T2 = (await np()).arctic.team; check('Gespann hält an, wenn man nah steht', T2.speed < 0.05, JSON.stringify(T2)); }
    await visit('husky', 1.1, 'NP22-husky');
    { const q = (await np()).arctic.animals.find((x) => x.kind === 'walrus'), c = await npAct('collideAt', { x: q.x + 0.05, z: q.z }); check('Kollision: Walross', Math.hypot(c.x - q.x, c.z - q.z) > 0.6, JSON.stringify(c)); }
    { await npAct('sledRest', 40); await wait(2.5); const { x: ex, z: ez } = (await np()).arctic.team.elf; await npAct('at', { x: ex + 1.5, z: ez }); await npAct('look', { x: ex, z: ez, pitch: -0.25 }); await wait(0.6);
      const l = await label(); check('Schlittenwichtel ansprechbar', /Schlittenwichtel|Husky/.test(l), l); }
    { const a = (await np()).arctic.animals.find((x) => x.kind === 'walrus'), L = Math.hypot(a.x, a.z); await npAct('at', { x: a.x - a.x / L * 3.2, z: a.z - a.z / L * 3.2 }); await npAct('look', { x: a.x, z: a.z, pitch: -0.28 }); await wait(0.6);
      const n0 = (await np()).arctic.animals.find((x) => x.kind === 'walrus').pets; await p.mouse.click(500, 330); await wait(0.5); const n1 = (await np()).arctic.animals.find((x) => x.kind === 'walrus').pets; check('Walross antippen', n1 === n0 + 1, n0 + ' -> ' + n1); }
    // ---- Husky-Schlitten selbst lenken: ein Autopilot hält auf das jeweils nächste Tor zu ----
    { await npAct('drive'); await wait(0.5); check('Husky-Schlitten: Fahrt beginnt', (await np()).husky.on && /Schlittenfahrt beenden/.test(await label()), await label()); await shot('NP23-lenken');
      const r = await W(async () => { const w = window.__advent.world, { GATES } = await import('/js/huskyrun.js');
        for (let i = 0; i < 2400; i++) { const h = w.npInfo().husky; if (!h.on || h.done) break; const G = GATES[h.gate], a = Math.atan2(G[0] - h.x, G[1] - h.z) - h.h, rel = Math.atan2(Math.sin(a), Math.cos(a)); w.npAct('simulate', { sec: 0.1, ks: Math.max(-1, Math.min(1, -rel * 2.2)) }); }
        return w.npInfo().husky; });
      check('Husky-Schlitten: alle Tore fahrbar', r.done > 20 && r.done < 150 && r.gate === r.gates, JSON.stringify(r));
      check('Husky-Schlitten: Rekord gespeichert', await W(() => JSON.parse(localStorage.getItem('huskyrun')).best > 0));
      await npAct('stopActivity'); await wait(0.4); check('Husky-Schlitten: danach wieder zu Fuß', !(await np()).husky.on); }
    // Der Knopf erscheint auch rund um das Schild, nicht nur am Zugang zum Eis
    { const q = (await np()).race.sign, ohne = []; for (const a of [0.3, 1.5, 2.7, 3.9, 5.1]) { await npAct('at', { x: q.x + Math.cos(a) * 2.6, z: q.z + Math.sin(a) * 2.6 }); await npAct('look', { x: q.x, z: q.z, pitch: -0.05 }); await wait(0.3); const l = await label(); if (!/Wettrutschen/.test(l)) ohne.push(a + ': ' + l); }
      check('Wettrutschen: Knopf rund um das Schild', !ohne.length, ohne.join(' · ')); }
    // ---- Wettrutschen mit den Pinguinen: vom Eisberg durch die Eisbahn bis aufs Podest ----
    { const run = (steer) => W((steer) => { const w = window.__advent.world, R = () => w.npInfo().race; w.npAct('stopActivity'); w.npAct('race');
        for (let i = 0; i < 900 && R().on && !R().done; i++) { const r = R(); w.npAct('simulate', { sec: 0.1, kf: 1, ks: steer ? Math.max(-1, Math.min(1, (r.next - r.x) * 2 + r.k * r.v * r.v * 0.05)) : 0 }); } return R(); }, steer);
      const good = await run(true); check('Wettrutschen: gut gelenkt gewinnt man', good.done > 12 && good.done < 30 && good.rank === 1 && good.gates >= 4 && good.fish >= 4, JSON.stringify(good));
      await npAct('simulate', { sec: 5 }); await wait(0.3); check('Wettrutschen: danach das Siegerpodest', (await np()).race.phase === 'podium' && /Nochmal/.test(await label()), await label()); await shot('NP24-wettrutschen');
      check('Wettrutschen: Bestzeit gespeichert', await W(() => JSON.parse(localStorage.getItem('icerace')).bahn > 12));
      await p.keyboard.press('KeyX'); await npAct('simulate', { sec: 4 }); { const i = await np(); check('Wettrutschen: vom Podest zurück ans Eis', !i.race.on && Math.hypot(i.pos.x - i.race.entry.x, i.pos.z - i.race.entry.z) < 1, JSON.stringify(i.pos)); }
      const lazy = await run(false); check('Wettrutschen: ohne Lenken gewinnen die Pinguine', lazy.done > 0 && lazy.rank === 3, JSON.stringify(lazy));
      await npAct('stopActivity'); await wait(0.4); check('Wettrutschen: beendet', !(await np()).race.on); }
    // Bahn im Weg? Tannen, Husky-Strecke und Rampe
    { const r = await W(async () => { const { nearTrack } = await import('/js/icerace.js'), w = window.__advent.world; return { trees: w.npAct('trees').filter(([x, z]) => nearTrack(x, z, 0)).length, ramp: w.npAct('collideAt', { x: 32, z: 23.5 }), under: w.npAct('collideAt', { x: 38, z: 22.6 }) }; });
      check('Eisbahn: keine Tannen darin, Rampe fest, Durchfahrt darunter frei', !r.trees && Math.hypot(r.ramp.x - 32, r.ramp.z - 23.5) > 1 && Math.hypot(r.under.x - 38, r.under.z - 22.6) < 0.05, JSON.stringify(r)); }
    { const r = await W(async () => { const { runwayOutline } = await import('/js/npland.js'), w = window.__advent.world, o = runwayOutline(), out = [];
        const seg = (x, z, [a, b], [c, d]) => { const l = (c - a) ** 2 + (d - b) ** 2, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)); return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z); };
        for (const [x, z, s] of w.npAct('trees')) if (o.some((q, i) => seg(x, z, q, o[(i + 1) % o.length]) < 0.9 * s)) out.push([x, z]);
        const lamps = {}; for (const g of ['niedrig', 'hoch']) { w.setGraphics(g); lamps[g] = w.npInfo().lamps; } w.setGraphics('auto'); return { out, lamps }; });
      check('Startbahn: keine Tanne ragt hinein', !r.out.length, JSON.stringify(r.out)); check('Laternen: echtes Licht je Grafikstufe (niedrig keins, höchstens drei)', r.lamps.niedrig === 0 && r.lamps.hoch === 3, JSON.stringify(r.lamps)); }
    { const r = await W(async () => { const { underLift } = await import('/js/nplift.js'), w = window.__advent.world; return w.npAct('trees').filter(([x, z, s]) => underLift(x, z, 4.5 * s)); });
      check('Korblift: keine Tanne ragt in die Fahrt', !r.length, JSON.stringify(r)); }
    await npAct('animals', 90);
    { const B2 = (await np()).arctic.animals.filter((a) => a.area); check('Eisbären und Pinguine bleiben in ihrem Gebiet', B2.every((a) => Math.hypot(a.x - a.area.x, a.z - a.area.z) < a.area.r + 0.2), JSON.stringify(B2.map((a) => [a.kind, +a.x.toFixed(1), +a.z.toFixed(1)]))); }
    const h0 = (await np()).arctic.herd; await npAct('at', { x: 0, z: 14 }); await wait(2); const h = (await np()).arctic.herd; check('Fliegende Rentiere kreisen hoch am Himmel', h.y > 15 && Math.hypot(h.x - h0.x, h.z - h0.z) > 5, JSON.stringify(h));
    await npAct('look', { x: h.x, z: h.z, pitch: Math.atan2(h.y - 1.6, Math.hypot(h.x, h.z - 14)) }); await wait(0.2); await shot('NP23-rentiere-am-himmel');
    await npAct('at', { x: 0, z: 20, yaw: 0 }); await npAct('look', { x: 0, z: -26, pitch: 0.55 });
    for (let i = 0; i < (await np()).aurora.scenes; i++) { await npAct('aurora', i); await wait(0.5); await shot('NP24-nordlicht-' + i); check('Nordlichtform ' + i, (await np()).aurora.form === i, JSON.stringify((await np()).aurora)); }
    { const a = (await np()).aurora; check('Nordlicht wird gezeichnet (Shader übersetzt, Himmelsbild gerechnet)', a.drawn === true, JSON.stringify({ drawn: a.drawn, quality: a.quality })); }
    await npAct('aurora', null); await wait(0.2); const f0 = (await np()).aurora.form; await npAct('auroraSkip', (await np()).aurora.hold); await wait(0.2); check('Nordlicht wechselt von selbst die Szene', (await np()).aurora.form === (f0 + 1) % (await np()).aurora.scenes, f0 + ' -> ' + (await np()).aurora.form); }
  // ---- Weihnachtsmann und Glöckchen ----
  check('Noch kein Glöckchen', !(await np()).bell && !(await p.locator('#bell').isVisible()));
  await npAct('at', { x: 1.9, z: 1.0 }); await npAct('look', { x: 1.9, z: -1.7, pitch: 0.1 }); await wait(0.4);
  check('Knopf „Mit dem Weihnachtsmann sprechen“', /Weihnachtsmann/.test(await label()), await label());
  await shot('NP8-weihnachtsmann');
  await p.keyboard.press('KeyE'); check('Ansprache beginnt', await poll(async () => (await np()).cer !== null, 5000));
  await wait(3); await shot('NP9-ansprache');
  for (let k = 0; k < 4; k++) { await npAct('next'); await wait(0.6); }
  check('Weihnachtsmann hält das Glöckchen hoch', await poll(async () => { const c = (await np()).cer; return c && c.i >= 3; }, 20000)); await wait(0.4); await shot('NP10-gloeckchen-in-der-hand');
  await npAct('next'); await wait(0.3); await npAct('next');
  check('Geschenkkarte „Das erste Geschenk von Weihnachten“', await poll(async () => (await np()).card, 30000) && /erste Geschenk/.test(await p.locator('#np-gift').innerText()));
  check('Glöckchen gespeichert (localStorage)', !!(await W(() => JSON.parse(localStorage.getItem('bell') || 'null')))?.got);
  await p.waitForTimeout(900); await shot('NP11-geschenkkarte');
  await p.locator('#np-gift button[data-k="ring"]').click(); check('Läuten auf der Karte', (await np()).rings >= 1);
  await p.locator('#np-gift button[data-k="close"]').click(); check('Karte schließt', !(await np()).card);
  check('Weihnachtsmann verabschiedet sich und geht zum Schlitten', await poll(async () => ['walk', 'seated'].includes((await np()).santa), 30000));
  check('Kurz vor dem Start: Grantelbarts Streich beginnt', await poll(async () => (await np()).quest.step === 'trixi', 60000), JSON.stringify((await np()).quest.step));
  await npAct('streich', 'fertig');   // die Folge selbst prüft streich.mjs
  await npSpeed(4); check('Schlitten startet', await poll(async () => (await np()).sleigh === 'fly', 60000)); await npSpeed(1);
  await npAct('at', { x: 6, z: 6 }); await npAct('fly', 14); await wait(0.3);
  { const s = (await np()).sleighAt, d = Math.hypot(s.x - 6, s.z - 6); await npAct('look', { x: s.x, z: s.z, pitch: Math.atan2(s.y - 1.6, d) }); await wait(0.4); check('Schlitten fliegt (in der Luft)', s.y > 3, JSON.stringify(s)); await shot('NP12-schlitten-fliegt'); }
  check('Glöckchen-Knopf sichtbar', await p.locator('#bell').isVisible());
  { const r0 = (await np()).rings; await p.keyboard.press('KeyG'); await wait(0.3); check('G läutet am Nordpol', (await np()).rings === r0 + 1); }
  await wait(5); check('Glöckchen: die Rentierherde taucht herab', (await np()).arctic.herd.dip > 0.7, JSON.stringify((await np()).arctic.herd));
  await npAct('at', { x: -6, z: 14 }); await npAct('look', { x: -17, z: -2, pitch: 0.28 }); await wait(0.5); await shot('NP13-baum-und-platz');
  // ---- Heimfahrt ----
  { const r = await info(); check('Zug wartet am Nordpol (fährt nicht leer davon)', r.state === 'waiting' && r.stop === 'nordpol', r.state + ' ' + r.stop); }
  { const d = (await info()).board[0]; await npAct('at', { x: -2.1, z: 43.2, yaw: Math.PI }); await wait(0.3); check('An der Zugtür: „Einsteigen – Heimfahrt“', /Heimfahrt/.test(await label()), await label()); }
  await p.keyboard.press('KeyE'); check('Eingestiegen', await poll(async () => (await info()).on, 6000));
  await act('depart'); check('Abfahrt Richtung Dorf', await poll(async () => (await info()).route === 'np-heim', 20000));
  await act('off'); await wait(0.3); check('Unterwegs kein Ausstieg (fremde Strecke)', (await info()).on && (await info()).state === 'ride');
  { const i = await np(); await act('skip', i.s.entry - i.s.stop - 8); }
  check('Nordportal: Überblendung, zurück auf die Dorfstrecke', await poll(async () => (await info()).route === 'heim' && !(await np()).active, 60000));
  await poll(async () => (await np()).fade === null, 30000); await wait(0.5); await shot('NP14-zurueck-im-tunnel');
  await speed(5); check('Ankunft am Dorfbahnhof', await poll(async () => (await info()).state === 'arrived' && (await info()).stop === 'dorf', 120000)); await speed(1);
  check('Wieder in der Dorfszene', !(await np()).active && !(await W(() => document.body.classList.contains('nordpol'))));
  await act('stand'); await act('at', { car: 0, x: 1.1, z: -3.9 }); await act('look', { yaw: -Math.PI / 2, pitch: -0.1 }); await wait(0.3); await p.keyboard.press('KeyE'); await wait(0.3);
  check('Ausgestiegen auf dem Dorfbahnsteig', !(await info()).on && (await act('floor')) === 1);
  // ---- Läuten im Dorf ----
  { const f = await W(() => window.__advent.world.figureXZ(0)); await W(([x, z]) => { const w = window.__advent.world; w.setPlayer(x + 2.5, z + 0.5, Math.atan2(2.5, 0.5)); }, [f.x, f.z]); await wait(0.5);
    const r0 = (await np()).rings; await p.locator('#bell').click(); await wait(0.2);
    check('Im Dorf läuten (🔔): Zähler', (await np()).rings === r0 + 1, r0 + ' -> ' + (await np()).rings);
    check('Dorfbewohner in der Nähe reagiert (Sprechblase)', await poll(async () => (await W(() => document.querySelectorAll('#bubbles .bubble').length)) > 0, 6000), JSON.stringify(await W(() => { const w = window.__advent.world, q = w.getPlayer(), f = w.figureXZ(0); return { q, f }; })));
    await shot('NP15-laeuten-im-dorf'); }
  // ---- Neuladen: Glöckchen bleibt ----
  await g.load(); await W(() => document.getElementById('admin')?.remove());
  check('Nach dem Neuladen: Glöckchen da, Knopf sichtbar', (await np()).bell && await p.locator('#bell').isVisible());
  // ---- Unterbrechungen am Nordpol: Übersicht, „Heute“, Türchen-Kalender ----
  for (const [name, fn] of [['Übersicht', async () => { await p.locator('#btn-mode').dispatchEvent('click'); }], ['„Heute“', async () => { await p.locator('#btn-today').dispatchEvent('click'); }]]) {
    const ok = await toPole(); const there = ok && await arrivePole() && await getOff();
    await fn(); await wait(0.8);
    const i = await np(), t = await info(), pos = await W(() => window.__advent.world.getPlayer());
    check(name + ' am Nordpol: sauber zurück im Dorf', there && !i.active && !t.on && t.state === 'away' && !(await W(() => document.body.classList.contains('nordpol'))) && Math.hypot(pos.x, pos.z) < 120, JSON.stringify({ there, active: i.active, on: t.on, state: t.state, pos }));
    await p.locator('#modal-close').click().catch(() => {});
    await W(() => window.__advent.world.setMode('walk'));
  }
  // Unterbrechung während der Fahrt im Zug am Nordpol
  { await toPole(); await p.locator('#btn-mode').dispatchEvent('click'); await wait(0.5); const i = await np(), t = await info();
    check('Übersicht während der Nordpolfahrt: zurück, Zug weg', !i.active && !t.on && t.state === 'away', JSON.stringify({ a: i.active, on: t.on, s: t.state })); await W(() => window.__advent.world.setMode('walk')); }
  check('Desktop: keine JS-Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | '));
  await g.ctx.close();

  // ---- Handy hoch und quer (Glöckchen schon geschenkt) ----
  for (const [name, dev] of [['hoch', devices['Pixel 7']], ['quer', devices['Pixel 7 landscape']]]) {
    const h = await open({ ...dev }); const { p: q } = h;
    await h.W(() => localStorage.setItem('bell', JSON.stringify({ got: '2026-12-24', rings: 0 })));
    await h.load();
    check(name + ': 🔔 sichtbar und groß genug', await q.locator('#bell').isVisible() && await q.evaluate(() => { const r = document.getElementById('bell').getBoundingClientRect(); return Math.min(r.width, r.height) >= 40; }));
    { const r0 = (await h.np()).rings; await q.locator('#bell').tap(); check(name + ': 🔔 antippen = läuten', (await h.np()).rings === r0 + 1); }
    check(name + ': zum Nordpol', await h.toPole() && await h.arrivePole());
    await q.locator('#tr-btns button[data-k="off"]').tap(); await h.wait(0.3);
    check(name + ': 🛑 Aussteigen am Nordpol', await poll(async () => (await h.np()).here, 8000));
    { await h.wait(1); const hit = await q.evaluate(() => { const R = (id) => document.getElementById(id).getBoundingClientRect(), a = R('act-jump'), o = ['bell', 'joy', 'look'].filter((id) => { const r = R(id); return r.width && a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top; }); return { w: a.width, o, a: [a.left, a.top], rects: o.map((id) => [id, R(id).left, R(id).top, R(id).width, R(id).height]), cls: document.body.className, vp: [innerWidth, innerHeight] }; });
      check(name + ': Hüpf-Knopf da, ohne Überlappung', hit.w >= 40 && !hit.o.length, JSON.stringify(hit)); await h.shot?.('NP-' + name + '-knoepfe');
      const y = (await h.np()).pos.y; await q.locator('#act-jump').dispatchEvent('pointerdown'); await h.wait(0.3); check(name + ': Hüpfen am Nordpol', (await h.np()).pos.y > y + 0.3, y + ' -> ' + (await h.np()).pos.y); await h.wait(1.2); }
    await h.npAct('at', { x: 1.9, z: 1.2 }); await h.npAct('look', { x: 1.9, z: -1.7, pitch: 0.1 }); await h.wait(0.4);
    check(name + ': Knopf beim Weihnachtsmann', /Weihnachtsmann/.test(await h.label()), await h.label());
    await q.locator('#interact').tap(); await h.wait(0.5);
    const small = await q.evaluate(() => [...document.querySelectorAll('#interact, #bell, .hud-buttons button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).length);
    const over = await q.evaluate(() => { const els = ['#np-hud', '#interact', '#joy', '#look', '#bell', '.hud-buttons', '#toast'].map((s) => document.querySelector(s)).filter((e) => e && !e.hidden && getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect()); let n = 0; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], c = els[j]; if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 3 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 3) n++; } return n; });
    check(name + ': Bedienelemente am Nordpol groß genug, ohne Überlappung', !small && !over, small + ' klein, ' + over + ' Überlappungen');
    await h.shot('NP16-handy-' + name);
    check(name + ': keine JS-Fehler', !h.errs.length, h.errs.slice(0, 3).join(' | '));
    await h.ctx.close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
