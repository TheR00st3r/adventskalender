// Schneemobil-Rennen: Aufstellung an der Startlinie, Start per E, Ampel, Tore (auch ausgelassene), Abkürzen, Schanze (Flugphase), zwei Runden, Gegner, Rekord, Abbruch (Esc/Knopf), Nochmal, Handy
//   node tests/race.mjs        (Screenshots landen in ../screenshots, oder in SHOTS=<Ordner>)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = process.env.SHOTS || path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3977, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-race-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-02"}' });   // früh im Dezember: das Rennen braucht keinen Schlüssel
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; };
const fmt = (n, d = 1) => (+n).toFixed(d);

const b = await chromium.launch({ args: GL });
const open = async (opts) => {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.raceInfo()), sim = (s) => W((s) => window.__advent.world.raceSim(s), s), sm = () => W(() => window.__advent.world.smInfo());
  const shot = (n) => p.screenshot({ path: path.join(shots, 'race-' + n + '.png') });
  const site = await W(() => window.__advent.world.raceSite());
  // Spieler zu Fuß neben das geparkte Schneemobil stellen, aufsteigen
  const mount = async () => {
    const sl = site.slots.player; await W(([x, z, h]) => { const w = window.__advent.world; w.raceAuto(null); w.smPlace(x, z, h); w.smSpeed(0); }, [sl.x, sl.z, sl.h]);
    if (!(await sm()).on) { await W(([x, z]) => { const w = window.__advent.world; w.setPlayer(x + 1.6, z - 0.6, Math.atan2(-1.6, 0.6), -0.1); }, [sl.x, sl.z]); await sleep(300); await W(() => window.__advent.world.enterSnowmobile()); }
    await sleep(300);
  };
  const at = (rel, lat = 0) => { const i = ((site.S + rel) % site.N + site.N) % site.N, q = site.pts[i], hd = Math.atan2(site.pts[(i + 1) % site.N][1] - site.pts[(i + site.N - 1) % site.N][1], site.pts[(i + 1) % site.N][0] - site.pts[(i + site.N - 1) % site.N][0]); return { x: q[0] - Math.sin(hd) * lat, z: q[1] + Math.cos(hd) * lat, h: Math.atan2(Math.cos(hd), Math.sin(hd)), i }; };
  const putSm = (rel, lat = 0, v = 0) => { const a = at(rel, lat); return W(([x, z, h, v]) => { const w = window.__advent.world; w.smPlace(x, z, h); w.smSpeed(v); }, [a.x, a.z, a.h, v]); };
  return { ctx, p, errs, W, info, sim, sm, shot, site, mount, at, putSm };
};

try {
  const g = await open({ viewport: { width: 1100, height: 700 } }), { p, W, info, sim, sm, shot, site, mount, at, putSm, errs } = g;

  // ---- Lage, Aufstellung, Freischaltung ----
  const s0 = await sm(), ln = site.line;
  const dLine = Math.hypot(s0.x - ln.x, s0.z - ln.z), ang = Math.abs(Math.atan2(Math.sin(s0.h - ln.h), Math.cos(s0.h - ln.h)));
  check('Schneemobil parkt an der Startlinie (hinter der Linie, in Fahrtrichtung)', dLine > 3 && dLine < 7 && ang < 0.2, fmt(dLine) + ' m, ' + fmt(ang, 2) + ' rad');
  check('Strecke: 2 Runden à ~320 m, 7 Tore, Schanze', site.L > 300 && site.L < 340 && site.gates.length === 7 && !!site.jump, fmt(site.L, 0) + ' m');
  const f = await W(() => window.__advent.world.features), rail = f.train.pts;
  // Querungen: Stellen, an denen die Mittellinie das Gleis schneidet (Viaduktbogen und Unterführung); davon abgesehen bleibt Abstand
  const railD = ([x, z]) => Math.min(...rail.map((a, i) => { const c = rail[(i + 1) % rail.length], ex = c[0] - a[0], ez = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); }));
  const side = (p, a, c) => Math.sign((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]));
  const cross = []; site.pts.forEach((q, i) => { const n = site.pts[(i + 1) % site.N]; if (rail.some((a, k) => { const c = rail[(k + 1) % rail.length]; return side(q, a, c) !== side(n, a, c) && side(a, q, n) !== side(c, q, n); })) cross.push({ i, x: q[0], z: q[1], rel: ((i - site.S + site.N) % site.N) * site.L / site.N }); });
  check('Strecke quert das Gleis genau zweimal (Viaduktbogen, Unterführung)', cross.length === 2, cross.map((c) => 'bei ' + fmt(c.rel, 0) + ' m').join(', '));
  { const away = (q) => cross.every((c) => Math.hypot(q[0] - c.x, q[1] - c.z) > 16), m = Math.min(...site.pts.filter(away).map(railD));
    check('Sonst mindestens 5,5 m vom Streckenrand zum Gleis (8,5 m von der Mitte)', m >= 8.5, fmt(m) + ' m'); }
  { const d = (p, c) => Math.hypot(p.x - c.x, p.z - c.z), J = site.jump, lip = { x: J.ox + J.dx * J.len, z: J.oz + J.dz * J.len };
    check('Tore liegen frei von Viaduktbogen, Unterführung und Schanze (samt Landung)', site.gates.every((g) => cross.every((c) => d({ x: g.cx, z: g.cz }, c) > 9) && !(g.rel > 18 && g.rel < 55)), site.gates.map((g) => fmt(g.rel, 0)).join(', ') + ', Kante ' + fmt(lip.x) + ',' + fmt(lip.z)); }
  check('Begrenzungsstangen an den Kurven', site.poles >= 20, site.poles + ' Stangen');
  { const near = (o, r) => site.pts.some((q) => Math.hypot(q[0] - o.x, q[1] - o.z) < 3 + 0.5 + r);
    const trees = (await W(() => window.__advent.world.treeSpots())).filter((t) => near(t, t.r)), rocks = (await W(() => window.__advent.world.rockSpots())).filter((t) => near(t, t.r));
    check('Keine Bäume und Felsen auf der Strecke', !trees.length && !rocks.length, trees.length + ' Bäume, ' + rocks.length + ' Felsen');
    check('Bäume/Felsen sind der Strecke gewichen (nicht mehr als geplant)', site.dropped.trees >= 5 && site.dropped.trees <= 20 && site.dropped.rocks >= 1 && site.dropped.rocks <= 14, site.dropped.trees + ' Bäume, ' + site.dropped.rocks + ' Felsen'); }
  check('Minikarte kennt die Rennstrecke', !!f.race && f.race.pts.length > 40 && !!f.race.start);
  check('Rennen ist früh im Dezember (2.12.) schon offen: kein Schloss', await W(() => window.__advent.world.isOpen('snowfight') === false && !window.__advent.world.unlocks().days.race));
  await W(([x, z]) => { const w = window.__advent.world; w.setMode('orbit'); const c = w.controls; c.object.position.set(x, 2.2, z); c.target.set(x, 0, z); }, [ln.x, ln.z]);

  // ---- Aufsteigen und Start per E ----
  await W(() => window.__advent.world.setMode('walk')); await mount();
  check('Aufgestiegen', (await sm()).on);
  check('Knopf „Rennen starten“ an der Startlinie', await poll(async () => (await p.locator('#interact').isVisible()) && /Rennen starten/.test(await p.locator('#interact').innerText()), 8000));
  await p.keyboard.press('KeyE');
  check('Start per E: Ampel läuft', await poll(async () => (await info()).phase === 'count', 5000));
  check('Spielstand sichtbar, Karte ausgeblendet', (await p.locator('#rc-hud').isVisible()) && !(await p.locator('#minimap').isVisible()));
  // Aufstellung: Spieler steht in seinem Feld, Gegner daneben
  { const s = await sm(), i = await info(); check('Aufstellung: Spieler und zwei Gegner hinter der Linie', Math.hypot(s.x - site.slots.player.x, s.z - site.slots.player.z) < 0.5 && i.ai.length === 2 && i.ai.every((a) => a.visible && Math.hypot(a.x - ln.x, a.z - ln.z) < 11)); }
  await p.keyboard.down('KeyW'); await sim(1.2); await shot('start-ampel');
  { const s = await sm(); check('Vor „Los“ hält die Ampel das Mobil fest', Math.hypot(s.x - site.slots.player.x, s.z - site.slots.player.z) < 0.3 && Math.abs(s.v) < 0.01, 'v ' + fmt(s.v, 2)); }
  { const i = await info(); check('Ampel: rote Lichter gehen nacheinander an', i.lamps >= 1 && i.lamps <= 3, 'Lichter ' + i.lamps); }
  const cd = await p.locator('#rc-count').innerText(); check('Zahl der Ampel sichtbar', /^[123]$/.test(cd), cd);
  await sim(1.3); check('Drei Lichter', (await info()).lamps === 3); await sim(1.3);
  check('Los: Rennen läuft, grünes Licht', await poll(async () => (await info()).phase === 'race', 3000) && (await info()).lamps === 4);
  await sim(2.5); { const s = await sm(); check('Nach „Los“ fährt das Mobil mit W', s.v > 3, 'v ' + fmt(s.v)); }
  await p.keyboard.up('KeyW');
  await sim(1); { const t0 = (await info()).raceT; await sleep(1500); await sim(0.2); check('Zeit läuft', (await info()).raceT > t0); }
  check('Gegner fahren los', (await info()).ai.every((a) => a.v > 1 && a.dist > 0), JSON.stringify((await info()).ai.map((a) => fmt(a.dist))));

  // ---- Abbruch per X: man bleibt auf dem Mobil ----
  await p.keyboard.press('Escape'); await sleep(200); check('Esc lässt das Rennen weiterlaufen', (await info()).on); await p.keyboard.press('KeyX'); await sleep(300);
  check('X bricht das Rennen ab, man bleibt auf dem Schneemobil', !(await info()).on && (await sm()).on && !(await p.locator('#rc-hud').isVisible()));
  { const i = await info(); check('Gegner stehen wieder an der Startlinie', i.ai.every((a) => a.v === 0 && Math.hypot(a.x - ln.x, a.z - ln.z) < 11 && a.dist < 0)); }
  // ... und per Knopf
  await mount(); await sleep(300);
  await p.waitForFunction(() => /Rennen starten/.test(document.getElementById('interact').innerText)); await p.keyboard.press('KeyE'); await poll(async () => (await info()).on, 3000);
  await p.locator('#rc-exit').click(); await sleep(300);
  check('Knopf „✕ Verlassen“ bricht ab', !(await info()).on && (await sm()).on && !(await p.locator('#rc-hud').isVisible()) && !(await W(() => document.body.classList.contains('race'))));
  await p.keyboard.press('KeyX'); await sleep(300); check('Danach steigt X ab', !(await sm()).on);

  // Bestzeiten der alten, kürzeren Strecke (Eintrag ohne Fassung) verfallen, Rennen und Siege bleiben
  { await W(() => localStorage.setItem('race', JSON.stringify({ games: 3, wins: 2, best: 41, bestLap: 20 }))); const r = (await info()).record; check('Alter Rekord zählt nicht mehr, Rennen/Siege bleiben', r.best === 0 && r.bestLap === 0 && r.games === 3 && r.wins === 2, JSON.stringify(r)); await W(() => localStorage.removeItem('race')); }

  // ---- Schanze im freien Fahren: Absprung, Flug, Landung ----
  await mount(); await W(() => window.__advent.world.setMode('walk'));
  { const J = site.jump; await W(([x, z, h]) => { const w = window.__advent.world; w.smPlace(x, z, h); w.smSpeed(12); w.raceAuto({ skill: 1.0, turbo: false }); w.smCam({ dx: 5, dy: 1.3, dz: -3.5, ly: 1.0 }); }, [(() => { const a = at(site.jump.idx - site.S - 9); return a; })().x, at(site.jump.idx - site.S - 9).z, at(site.jump.idx - site.S - 9).h]);
    let maxL = 0, air = 0, was = false, takeoffs = 0, lastLift = 0, landed = false, d0, d1;
    for (let k = 0; k < 90; k++) { await sim(0.1); const s = await sm(); maxL = Math.max(maxL, s.lift); if (s.air) { air++; if (!was) { d0 = { x: s.x, z: s.z }; takeoffs++; } d1 = { x: s.x, z: s.z }; } if (was && !s.air) landed = true; was = s.air; if (s.air && s.lift > 1.2 && !g.shotJ) { g.shotJ = true; await shot('sprung'); } if (landed) break; }   // nur die Schanze: weiter hinten dürfen Kuppen kommen
    await sim(0.5);
    check('Schanze: Absprung, Flugphase (in der Luft) und Landung', takeoffs === 1 && air >= 3 && landed, 'Luft ' + air * 0.1 + ' s, Absprünge ' + takeoffs);
    check('Schanze: Flughöhe über dem Boden mindestens 1 m, Weite mindestens 5 m', maxL > 1.0 && d0 && Math.hypot(d1.x - d0.x, d1.z - d0.z) > 5, 'Höhe ' + fmt(maxL, 2) + ' m, Weite ' + (d0 ? fmt(Math.hypot(d1.x - d0.x, d1.z - d0.z)) : '-') + ' m');
    const s = await sm(); check('Nach der Landung wieder am Boden', !s.air && s.lift < 0.05); await W(() => { window.__advent.world.raceAuto(null); window.__advent.world.smCam(null); }); }
  // Auslauf: nach der Absprungkante noch 20 m nur sanft gebogen (Sprungweite bis etwa 13 m), dann erst die nächste Kurve
  { const J = site.jump, hd = (i) => { const a = site.pts[(i + site.N - 1) % site.N], c = site.pts[(i + 1) % site.N]; return Math.atan2(c[1] - a[1], c[0] - a[0]); }, w = (x) => Math.atan2(Math.sin(x), Math.cos(x)); let ok = true, minR = 1e9;
    for (let k = 4; k <= 20; k++) { const i = (J.idx + k + site.N) % site.N, kap = Math.abs(w(hd((i + 2) % site.N) - hd((i + site.N - 2) % site.N))) / 4; minR = Math.min(minR, kap > 1e-6 ? 1 / kap : 999); }
    check('Hinter der Schanze nur sanft gebogen (bis 20 m nach der Kante Radius ≥ 20 m)', minR >= 20, 'kleinster Radius ' + fmt(minR) + ' m'); }
  await p.keyboard.press('KeyX'); await sleep(200);

  // ---- Ganzes Rennen mit Autopilot: alle Tore, zwei Runden, Gegner, Rekord ----
  await mount(); await p.keyboard.press('KeyE'); await poll(async () => (await info()).phase === 'count', 3000);
  await sim(4.0); await W(() => window.__advent.world.raceAuto({ skill: 1.0, turbo: true }));
  let i1, shotTor = false;
  const thru = [new Set(), new Set()], seen = (j) => j.ai.forEach((a) => cross.forEach((c, n) => { if (Math.hypot(a.x - c.x, a.z - c.z) < 4) thru[n].add(a.name); }));
  let stuck = 0, last = null;
  for (let k = 0; k < 120; k++) { i1 = await sim(0.5); seen(i1); const s = await sm(); if (last && i1.phase === 'race' && Math.hypot(s.x - last.x, s.z - last.z) < 1) stuck++; last = s; if (!shotTor && i1.passed >= 2 && i1.raceT > 8) { await sim(0.2); await shot('tor'); shotTor = true; } if (i1.phase === 'done') break; }
  check('Ziel erreicht nach 2 Runden', i1.phase === 'done' && i1.laps.length === 2, 'Runden ' + i1.laps.map((t) => fmt(t)).join(' / '));
  check('Alle 7 Tore in beiden Runden (keine Strafe)', i1.pen === 0 && i1.result && i1.result.pen === 0, 'Strafen ' + i1.pen);
  check('Rundenzeiten sinnvoll (18–40 s)', i1.laps.every((t) => t > 18 && t < 40));
  check('Geübter Fahrer (Turbo, Ideallinie) gewinnt', i1.result && i1.result.rank === 1, 'Platz ' + (i1.result && i1.result.rank) + ', ' + (i1.result && fmt(i1.result.total)) + ' s');
  check('Platz und Gesamtzeit werden angezeigt', /Sieg|Platz/.test(await p.locator('#rc-status').innerText()) && /🏆 Platz 1/.test(await p.locator('#rc-pos').innerText()), await p.locator('#rc-status').innerText());
  await shot('ziel');
  check('Fahrer bleibt nirgends hängen (Bogen, Unterführung)', stuck === 0, stuck + ' Stopps');
  const rec1 = await W(() => JSON.parse(localStorage.getItem('race')));
  check('Rekord gespeichert (localStorage)', rec1 && rec1.games === 1 && rec1.wins === 1 && Math.abs(rec1.best - i1.result.total) < 0.01, JSON.stringify(rec1));
  check('Knopf „Nochmal“ erscheint', await p.locator('#rc-again').isVisible());
  // Gegner kommen ins Ziel
  { let j = i1; for (let k = 0; k < 200 && !j.ai.every((a) => a.finished); k++) { j = await sim(0.5); seen(j); }
    check('Beide Gegner fahren durch Viaduktbogen und Unterführung', thru.every((t) => t.size === 2), thru.map((t) => [...t].join('+')).join(' / '));
    check('Beide Gegner kommen ins Ziel', j.ai.every((a) => a.finished), j.ai.map((a) => a.name + ' ' + fmt(a.tFin) + ' s').join(', '));
    const tf = j.ai.map((a) => a.tFin); check('Gegner: schaffbare Zeiten (der Wichtel schneller als der Schneemann, beide über dem Profi)', tf[1] < tf[0] && tf[1] > i1.result.total + 3 && tf[0] < 75, tf.map((t) => fmt(t)).join(' / ') + ' vs ' + fmt(i1.result.total)); }
  // Nochmal per Knopf: alles zurückgesetzt
  await p.locator('#rc-again').click(); await sleep(300);
  { const i = await info(); const s = await sm(); check('„Nochmal“ startet neu (Ampel, Zähler zurück)', i.phase === 'count' && i.lap === 0 && i.pen === 0 && i.laps.length === 0 && Math.hypot(s.x - site.slots.player.x, s.z - site.slots.player.z) < 0.5); }
  // Zweites Rennen: langsamerer Fahrer → Rekord bleibt, Zähler zählt
  await sim(4.0); await W(() => window.__advent.world.raceAuto({ skill: 0.55, turbo: false }));
  { let k = 0, j; do { j = await sim(2); } while (j.phase !== 'done' && ++k < 90);
    const rec2 = await W(() => JSON.parse(localStorage.getItem('race')));
    check('Langsamer Lauf: Platz schlechter als 1, Rekord bleibt', j.result.rank > 1 && rec2.games === 2 && Math.abs(rec2.best - i1.result.total) < 0.01, 'Platz ' + j.result.rank + ', ' + fmt(j.result.total) + ' s, Rekord ' + fmt(rec2.best)); }
  await p.keyboard.press('KeyX'); await sleep(200);

  // ---- Ausgelassene Tore: +3 s je Tor ----
  await mount(); await p.keyboard.press('KeyE'); await poll(async () => (await info()).phase === 'count', 3000);
  await sim(4.0); await W(() => window.__advent.world.raceAuto({ skill: 0.9, turbo: false, miss: true }));
  { let j, k = 0; do { j = await sim(1); } while (j.phase !== 'done' && j.pen < 1 && ++k < 60);
    check('Ausgelassenes Tor: Zeitstrafe wird gezählt und angezeigt', j.pen >= 1 && await p.locator('#rc-pen').isVisible() && /\+\d+ s/.test(await p.locator('#rc-pen').innerText()), 'Strafen ' + j.pen + ', ' + await p.locator('#rc-pen').innerText());
    await shot('strafe');
    do { j = await sim(2); } while (j.phase !== 'done' && ++k < 140);
    check('Alle 14 Tore ausgelassen: 14 × 3 s', j.phase === 'done' && j.pen === 14 && Math.abs(j.result.total - j.result.raw - 42) < 0.01, 'Strafen ' + j.pen + ', ' + fmt(j.result.raw) + ' + ' + fmt(j.result.total - j.result.raw) + ' = ' + fmt(j.result.total)); }
  await p.keyboard.press('KeyX'); await sleep(200);

  // ---- Abkürzen zählt nicht ----
  await mount(); await p.keyboard.press('KeyE'); await poll(async () => (await info()).phase === 'count', 3000);
  await sim(4.0);
  await putSm(-8, 0, 10); await sim(1.5);   // „teleportiert“ kurz vor die Ziellinie, ohne die Checkpoints gefahren zu sein
  { const j = await info(); check('Abkürzen: Ziellinie ohne Checkpoints zählt keine Runde', j.lap === 0 && j.laps.length === 0 && j.cp === 0, 'Runde ' + j.lap + ', Checkpoint ' + j.cp); }
  // erst etwa die Hälfte der Checkpoints (Strecke bis zur Mitte), dann zurück vor die Linie
  await putSm(100, 0, 8); await sim(0.5); await putSm(-6, 0, 10); await sim(1.5);
  { const j = await info(); check('Abkürzen über die Mitte der Strecke zählt ebenfalls nicht', j.lap === 0 && j.laps.length === 0, 'Runde ' + j.lap + ', cp ' + j.cp); }
  // Checkpoints der Reihe nach: Fahrzeug fährt die ganze Runde ab
  await p.keyboard.press('KeyX'); await sleep(200);

  // ---- Schanze im Rennen und Zeit der Landung ----
  await mount(); await p.keyboard.press('KeyE'); await poll(async () => (await info()).phase === 'count', 3000);
  await sim(4.0); await W(() => window.__advent.world.raceAuto({ skill: 1.0, turbo: true }));
  { let j, k = 0, air = false, shotAir = false; do { j = await sim(0.25); const s = await sm(); if (s.air) air = true; if (s.air && !shotAir && s.lift > 1.2) { shotAir = true; await shot('sprung-rennen'); } } while (!(j.phase === 'done') && j.hops < 2 && ++k < 400);
    check('Im Rennen: die Schanze löst Flugphasen aus (Auto-Fahrer springt)', air && j.hops >= 1, 'Sprünge ' + j.hops + ', ' + JSON.stringify(j.air && { t: fmt(j.air.t, 2), max: fmt(j.air.max, 2), dist: fmt(j.air.dist) })); }
  await p.keyboard.press('KeyX'); await sleep(200);
  // Gegner hüpfen über die Schanze, Spieler im Weg wird umfahren (kein hartes Rammen)
  await mount(); await p.keyboard.press('KeyE'); await poll(async () => (await info()).phase === 'count', 3000); await sim(4.0);
  { let j, maxAiLift = 0, k = 0; do { j = await sim(0.25); maxAiLift = Math.max(maxAiLift, ...j.ai.map((a) => a.lift)); } while (j.ai.some((a) => a.dist < 300) && ++k < 400);
    check('Gegner springen über die Schanze', maxAiLift > 0.9, 'höchster Flug ' + fmt(maxAiLift, 2) + ' m'); }
  await p.keyboard.press('KeyX'); await sleep(200);

  // ---- Draufsicht der Strecke ----
  await W(() => window.__advent.world.exitSnowmobile(true));
  await W(([cx, cz]) => { const w = window.__advent.world; w.setMode('orbit'); const c = w.controls; c.autoRotate = false; c.maxDistance = 400; c.minPolarAngle = 0; c.enableDamping = false; c.target.set(cx, 0, cz); c.object.position.set(cx + 0.01, 105, cz + 0.5); c.object.fov = 75; c.object.updateProjectionMatrix(); c.update(); }, [-77, 8]);
  await sleep(900); await shot('draufsicht');
  await W(() => window.__advent.world.setMode('walk'));
  check('keine JS-Fehler (Desktop)', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { console.log('FAIL Testlauf abgebrochen', e); fails++; }

// ---- Handy ----
for (const [name, dev] of [['handy', devices['Pixel 7']], ['handy-quer', devices['Pixel 7 landscape']], ['handy-klein', devices['iPhone SE']]]) {
  try {
    const g = await open({ ...dev }), { p, W, info, sim, sm, shot, site, mount, errs } = g;
    await mount();
    check(name + ': Knopf „Rennen starten“ (Touch)', await poll(async () => (await p.locator('#interact').isVisible()) && /Rennen starten/.test(await p.locator('#interact').innerText()), 8000));
    check(name + ': zweiter Knopf „Absteigen“ über „Rennen starten“', await poll(async () => (await p.locator('#interact2').isVisible()) && /Absteigen/.test(await p.locator('#interact2').innerText()), 4000));
    if (name === 'handy') await p.screenshot({ path: path.join(shots, 'race-touch-start.png') });
    { const r2 = await p.evaluate(() => { const a = document.getElementById('interact').getBoundingClientRect(), c = document.getElementById('interact2').getBoundingClientRect(); return { oy: Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top), ox: Math.min(a.right, c.right) - Math.max(a.left, c.left), t: c.top, b: c.bottom, vh: innerHeight }; });
      check(name + ': Absteigen überlappt „Rennen starten“ nicht und liegt im Bild', !(r2.oy > 1 && r2.ox > 1) && r2.t >= 0 && r2.b <= r2.vh, JSON.stringify(r2)); }
    await p.locator('#interact2').tap(); check(name + ': Absteigen per Tippen am Start möglich', await poll(async () => !(await sm()).on, 3000) && !(await p.locator('#interact2').isVisible()));
    await mount(); check(name + ': wieder aufgestiegen, „Rennen starten“ erscheint erneut', await poll(async () => /Rennen starten/.test(await p.locator('#interact').innerText()) && await p.locator('#interact').isVisible(), 6000));
    await p.locator('#interact').tap(); await poll(async () => (await info()).phase === 'count', 4000);
    check(name + ': Steuerungs-Hinweis verschwindet nach dem Start („Los“)', await poll(async () => (await info()).phase === 'race' && await p.locator('#toast').isHidden(), 6000));
    await sim(4.0); await W(() => window.__advent.world.raceAuto({ skill: 1.0, turbo: true })); await sim(7.5);
    const m = await p.evaluate(() => { const out = {}; for (const s of ['#rc-hud', '#joy', '#look', '#toast', '#rc-exit', '.hud-buttons', '#hud h1']) { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') continue; const r = e.getBoundingClientRect(); if (r.width >= 1) out[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; } return { els: out, vw: innerWidth, vh: innerHeight }; });
    const n = Object.keys(m.els), bad = []; for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = m.els[n[i]], c = m.els[n[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3 && !(n[i] === '#rc-hud' && n[j] === '#rc-exit')) bad.push(n[i] + ' × ' + n[j] + ' (' + Math.round(ox) + '×' + Math.round(oy) + ')'); }
    check(name + ': Spielstand sichtbar, ohne Überlappung, im Bild', !!m.els['#rc-hud'] && !bad.length && n.every((s) => { const e = m.els[s]; return e.l >= -1 && e.t >= -1 && e.r <= m.vw + 1 && e.b <= m.vh + 1; }), bad.join('; ') || n.join(' '));
    { const sz = await p.evaluate(() => [...document.querySelectorAll('#rc-exit, #rc-again')].filter((e) => !e.hidden).map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })); check(name + ': Knopf „Verlassen“ mindestens 36 px hoch', sz.length && sz.every((x) => x >= 36), sz.map((x) => Math.round(x)).join(',')); }
    await shot(name);
    await p.locator('#rc-exit').tap(); await sleep(300); check(name + ': Verlassen per Tippen', !(await info()).on);
    check(name + ': keine JS-Fehler', !errs.length, errs.slice(0, 3).join(' | '));
    await g.ctx.close();
  } catch (e) { console.log('FAIL ' + name + ' abgebrochen', e); fails++; }
}
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
