// Geheimer Weg zum Nordpol: mit dem Schneemobil durch den Eisberg-Tunnel (Easteregg, erst ab der Freischaltung „nordpol“, Standard 24.12.).
// Am 23.12. fährt man einfach durch den Tunnel; zurückgestelltes Datum holt auch Schneemobil-Besucher ins Dorf.
// Zu Fuß bleibt der Tunnelberg zu; mit dem Mobil hinein (beide Richtungen), Überblendung, Ankunft am Südportal des Nordpols, Kollision dort (Kuppel, Bahnsteig,
// Bergrücken, Schneisen), absteigen, Weihnachtsmann, wieder aufsteigen, zurück durch beide Portale, Abbruch (Übersicht), Neuladen am Nordpol,
// laufendes Rennen, Zug gerade im Tunnel.
//   node tests/npsecret.mjs        (Screenshots landen in ../screenshots, Präfix NS)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { raffen, sleep, zeitraffer } from './warp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3994, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-ns-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
const setDate = (d) => fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: d }) });
await setDate('2026-12-23');   // Tag vor der Freischaltung
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = raffen(async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(120); } return false; });
const OX = 3000, f1 = (v) => +v.toFixed(1);

const b = zeitraffer(await chromium.launch({ args: GL }));
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const load = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200); await p.evaluate(() => document.getElementById('admin')?.remove()); };
  await load();
  const W = (fn, a) => p.evaluate(fn, a), w = (k, ...a) => W(([k, a]) => window.__advent.world[k](...a), [k, a]);
  const np = () => w('npInfo'), sms = () => w('smAll'), act = () => sms().then((l) => l.find((m) => m.active)), loc = (x, z) => w('tubeLocal', x, z);
  const sim = () => w('simTime'), game = async (s) => { const t = await sim(); await poll(async () => (await sim()) - t >= s, 600000); };
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const label = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const hud = async () => (await p.locator('#np-hud').isVisible()) ? await p.locator('#np-hud').innerText() : '';
  const mount = async (lx, h) => {   // Mobil vor das Portal stellen (Tunnelachse lokal lx), aufsteigen
    const t = await w('tubeAt', lx, 0); await w('setPlayer', t.x + 30, t.z + 30, 0); await w('smPlace', t.x, t.z, t.h + h); await w('enterSnowmobile');
    return poll(async () => (await act()).on, 5000);
  };
  const toPole = async () => { const ok = await poll(async () => (await np()).active && (await np()).bySled, 60000); await poll(async () => (await np()).fade === null, 30000); return ok; };
  const home = async () => poll(async () => !(await np()).active && (await np()).fade === null, 60000);
  await poll(async () => { await w('trainEnsure'); return (await w('trainInfo')).built; }, 120000);
  check('23.12.: Nordpol zu', !(await np()).open);
  const day = async (d) => { await setDate(d); await W(() => window.__checkNewDay()); return poll(async () => (await np()).open === (d >= '2026-12-24'), 20000); };

  // ---- am 23.12.: der Tunnel führt NICHT zum Nordpol, man fährt einfach hindurch ----
  { check('23.12.: aufgestiegen vor dem Westportal', await mount(-32, 0)); await w('smCam', null); await p.keyboard.down('KeyW');
    let faded = false, mid = false, q = null;
    const out = await poll(async () => { const n = await np(), m = await act(); q = await loc(m.x, m.z); faded ||= !!n.fade || n.active || m.away;
      if (!mid && Math.abs(q.x) < 5) { mid = true; await shot('NS0-23-12-im-tunnel'); } return q.x > 25; }, 180000);
    await p.keyboard.up('KeyW');
    const sled = await W(() => JSON.parse(localStorage.getItem('nordpol') || '{}').sled | 0);
    check('23.12.: durch den Tunnel, NICHT zum Nordpol (keine Überblendung, kein Besuch)', out && !faded && !(await np()).active && sled === 0, 'lokal ' + f1(q.x) + ' / ' + f1(q.z));
    await w('exitSnowmobile', true); }
  check('24.12.: Nordpol offen (ohne Neuladen)', await day('2026-12-24'));

  // ---- zu Fuß: der Tunnelberg bleibt zu ----
  { const t = await w('tubeAt', -27, 0); await w('setPlayer', t.x, t.z, t.h + Math.PI); await p.keyboard.down('KeyW'); await game(2.5); await p.keyboard.up('KeyW');
    const pl = await w('getPlayer'), q = await loc(pl.x, pl.z); check('Zu Fuß: nicht in die Röhre', q.x < -23.5, 'lokal x ' + f1(q.x)); }

  // ---- mit dem Schneemobil hinein (Fahrtrichtung des Zugs) ----
  check('Aufgestiegen vor dem Westportal', await mount(-32, 0));
  await w('smCam', null); await p.keyboard.down('KeyW'); await game(0.5); await shot('NS1-vor-dem-portal');
  const faded = await poll(async () => /sled-to/.test((await np()).fade || ''), 20000); await p.keyboard.up('KeyW');
  { const m = await act(), q = await loc(m.x, m.z); check('Mit dem Mobil in die Röhre, Überblendung beginnt', faded && Math.abs(q.z) < 1.5, 'lokal ' + f1(q.x) + ' / ' + f1(q.z)); }
  await poll(async () => /hold/.test((await np()).fade || ''), 20000); await shot('NS2-ueberblendung');
  check('Ankunft am Nordpol (mit dem Mobil)', await toPole());
  { const n = await np(), m = await act(), all = await sms();
    check('Rollt aus dem Südportal, Mobil in der Nordpol-Szene', m.on && m.away && m.inNp && m.x - OX > -150 && m.x - OX < -120 && Math.abs(m.z - 46) < 2 && all.filter((x) => x.away).length === 1, f1(m.x - OX) + ' / ' + f1(m.z));
    check('Besuch mit dem Mobil, Nordpol offen', n.open && n.bySled); }
  await game(1.0); await shot('NS3-nordpol-suedportal');
  check('Hinweis am Nordpol (Weihnachtsmann wartet)', /Weihnachtsmann/.test(await hud()), await hud());
  const toast = await p.locator('#toast').innerText().catch(() => ''); check('Meldung: geheimer Weg', /Tunnel|Nordpol/.test(toast), toast.slice(0, 80));

  // ---- Kollision am Nordpol: Kuppel, Bahnsteig, Bergrücken neben den Röhren, Schneise ----
  await w('smTo', OX + 0, -9, Math.PI, 0); await p.keyboard.down('KeyW'); await game(2.5); await p.keyboard.up('KeyW');
  { const m = await act(); check('Kuppel: das Mobil bleibt draußen', Math.hypot(m.x - OX, m.z + 27) > 14.3, 'Abstand ' + f1(Math.hypot(m.x - OX, m.z + 27))); }
  await w('smTo', OX - 2, 30, 0, 0); await p.keyboard.down('KeyW'); await game(2.0); await p.keyboard.up('KeyW');
  { const m = await act(); check('Bahnsteig: nicht hinauf', m.z < 39.3, 'z ' + f1(m.z)); }
  await w('smTo', OX - 135, 30, -Math.PI / 2, 0); await p.keyboard.down('KeyW'); await game(2.5); await p.keyboard.up('KeyW');
  { const m = await act(); check('Bergrücken zwischen den Röhren: am Fuß ist Schluss', m.x - OX > -144.5 && m.x - OX < -142 && Math.abs(m.z - 30) < 1 && !(await np()).fade, f1(m.x - OX) + ' / ' + f1(m.z)); }
  // ---- Korridor Berg → Siedlung: querfeldein, Tannen mit Kollision, keine unsichtbaren Wände, alles zusammenhängend befahrbar ----
  { const r = await W(([OX]) => {
      const w = window.__advent.world, at = (x, z) => w.npAct('collideAt', { x, z, sled: true }), trees = w.npAct('trees'), land = w.npInfo().land;
      const inC = (x, z) => x > -144 && x < -44 && z > -53 && z < 50;
      const ct = trees.filter(([x, z]) => inC(x, z));
      const through = ct.filter(([x, z, s]) => { const q = at(x + 0.2, z); return Math.hypot(q.x - x, q.z - z) < 1.1 * s; }).length;   // mitten in eine Tanne: wird herausgeschoben
      const near = (x, z) => trees.some(([a, b, s]) => Math.hypot(a - x, b - z) < 1.1 * s + 0.6);
      let free = 0, wall = [], cells = new Map(); const S = 1;
      for (let x = -143; x <= -45; x += S) for (let z = -52; z <= 49; z += S) { const q = at(x, z), moved = Math.hypot(q.x - x, q.z - z) > 0.01;
        if (!moved) { free++; cells.set(x + ',' + z, 1); } else if (!near(x, z)) wall.push([x, z]); }
      // zusammenhängend: von der Schneise am Südportal aus erreichbar
      const seen = new Set(['-140,46']), todo = [[-140, 46]]; cells.set('-140,46', 1);
      while (todo.length) { const [x, z] = todo.pop(); for (const [a, b] of [[S, 0], [-S, 0], [0, S], [0, -S]]) { const k = (x + a) + ',' + (z + b); if (cells.has(k) && !seen.has(k)) { seen.add(k); todo.push([x + a, z + b]); } } }
      return { trees: ct.length, through, free, reach: seen.size, wall: wall.slice(0, 6), walls: wall.length, land };
    }, [OX]);
    check('Korridor: Tannen stehen (ausgedünnt) und haben Kollision', r.trees > 10 && r.through === 0 && r.land.thinned >= 0, r.trees + ' Tannen, ausgedünnt ' + r.land.thinned + ', durchfahrbar ' + r.through);
    check('Korridor: keine unsichtbaren Wände', r.walls === 0, r.walls + ' ' + JSON.stringify(r.wall));
    check('Korridor: alles zusammenhängend befahrbar', r.reach > r.free * 0.97, r.reach + ' von ' + r.free + ' Feldern'); }
  await w('smTo', OX - 60, 12, -Math.PI / 2 - 0.15, 0); await p.keyboard.down('KeyW'); await game(1.6); await shot('NS3b-korridor'); await game(4); await p.keyboard.up('KeyW');
  { const m = await act(); check('Querfeldein Richtung Berg', m.x - OX < -80 && !(await np()).fade, f1(m.x - OX) + ' / ' + f1(m.z)); }
  await w('smTo', OX - 135, 52, -Math.PI / 2, 0); await p.keyboard.down('KeyW'); await game(2.5); await p.keyboard.up('KeyW');
  { const m = await act(); check('Neben der Röhre: Fels', m.x - OX >= -144.4 && !(await np()).fade, f1(m.x - OX) + ' / ' + f1(m.z)); }

  // ---- in der Siedlung absteigen, Weihnachtsmann, wieder aufsteigen ----
  await w('smTo', OX + 7, 9, Math.PI, 0); await game(0.3); await p.keyboard.press('KeyE'); await game(0.4);
  { const n = await np(), m = await act(); check('Abgestiegen am Nordpol (zu Fuß dort)', n.here && !m.on && m.away && n.pos.x > 0 && n.pos.x < 12, JSON.stringify(n.pos)); }
  check('Ein Zug für den Heimweg fährt vor', await poll(async () => { const t = await w('trainInfo'); return t.stop === 'nordpol' && /arrived|waiting/.test(t.state); }, 30000));
  await w('npAct', 'at', { x: 1.9, z: 1.0 }); await w('npAct', 'look', { x: 1.9, z: -1.7 }); await game(0.5);
  check('Weihnachtsmann ansprechbar', /Weihnachtsmann/.test(await label()), await label()); await shot('NS4-weihnachtsmann');
  await w('npAct', 'talk'); await game(0.3); check('Ansprache beginnt', !!(await np()).cer); await p.keyboard.press('KeyX'); await poll(async () => { await w('npAct', 'closeCard'); return !(await np()).cer; }, 30000); await game(0.3);
  { const m = await act(); await w('npAct', 'at', { x: m.x - OX + 2.0, z: m.z }); await w('npAct', 'look', { x: m.x - OX, z: m.z, pitch: -0.3 }); await game(0.4);
    const n = await np(); check('Zu Fuß: am Mobil vorbei geht es nicht hindurch', Math.hypot(n.pos.x - (m.x - OX), n.pos.z - m.z) > 1.25);
    check('Knopf „Schneemobil fahren“ am Nordpol', /Schneemobil fahren/.test(await label()), await label()); await shot('NS5-mobil-am-nordpol');
    await p.keyboard.press('KeyE'); check('Wieder aufgestiegen', await poll(async () => (await act()).on, 5000)); }
  check('Danach nennt der Hinweis das Schneemobil als Heimweg', /Schneemobil/.test(await hud()), await hud());
  // Leertaste im Sattel darf keinen Sprung vormerken, der erst beim Absteigen losgeht
  await w('smTo', OX + 7, 9, Math.PI, 0); await game(0.2); await p.keyboard.press('Space'); await game(0.2); await p.keyboard.press('KeyE'); await game(0.3);
  { const n = await np(); check('Kein vorgemerkter Sprung nach dem Absteigen', n.here && !(await act()).on && n.pos.y < 1.85, 'y ' + f1(n.pos.y)); }
  await w('enterSnowmobile'); await w('npAct', 'streich', 'start'); await game(0.2);   // laufende Folge für den nächsten Besuch

  // ---- zurück durch das Südportal: rollt auf der anderen Seite aus dem Dorftunnel ----
  await w('smTo', OX - 120, 46, -Math.PI / 2, 8); await p.keyboard.down('KeyW');
  check('Zurück durch das Südportal: Überblendung', await poll(async () => /sled-home/.test((await np()).fade || ''), 20000));
  { let far = 0; await poll(async () => { const n = await np(); if (!n.active) return true; const m = await act(); if (m.away) far = Math.min(far, m.x - OX); return far < -149.5; }, 20000);
    check('Keine Wand im Berg: das Mobil rollt während der Überblendung weiter', far < -149.5, f1(far)); }
  await p.keyboard.up('KeyW');
  check('Wieder im Dorf', await home());
  { const m = await act(), q = await loc(m.x, m.z); check('Rollt aus dem Ostportal (gegenüber), Mobil im Dorf', m.on && !m.away && !m.inNp && q.x > 20 && Math.abs(q.z) < 1.6, 'lokal ' + f1(q.x) + ' / ' + f1(q.z)); }
  await game(1.5); await shot('NS6-zurueck-im-dorf');
  { const m = await act(), q = await loc(m.x, m.z); check('Kein erneutes Auslösen beim Herausrollen', !(await np()).active && !(await np()).fade && q.x > 21, f1(q.x)); }

  // ---- andere Richtung hinein, zurück durch das Nordportal ----
  check('Aufgestiegen vor dem Ostportal', await mount(32, Math.PI));
  await w('smSpeed', 9); await p.keyboard.down('KeyW'); const f2 = await toPole(); await p.keyboard.up('KeyW');
  check('Gegenrichtung führt auch zum Nordpol', f2 && (await np()).sledDir === -1);
  { const n = await np(); check('Mit dem Mobil angekommen: laufende Folge hält den Schlitten fest', n.sleigh === 'ready', n.sleigh + ' ' + JSON.stringify(n.quest).slice(0, 80)); }
  await w('smTo', OX - 120, -50, -Math.PI / 2, 8); await p.keyboard.down('KeyW'); await poll(async () => /sled-home/.test((await np()).fade || ''), 20000); await p.keyboard.up('KeyW');
  check('Zurück durch das Nordportal', await home());
  { const m = await act(), q = await loc(m.x, m.z); check('Rollt aus dem Westportal (gegenüber)', q.x < -20 && Math.abs(q.z) < 1.6 && !m.away, f1(q.x)); }

  // ---- Absteigen in der Röhre: das Mobil steht danach neben dem Portal, nicht im Berg ----
  { const t = await w('tubeAt', -22.6, 0); await w('smTo', t.x, t.z, t.h + Math.PI, 0); await game(0.2); await p.keyboard.press('KeyE'); await game(0.4);
    const m = await act(), q = await loc(m.x, m.z), pl = await w('getPlayer'), qp = await loc(pl.x, pl.z);
    check('In der Röhre abgestiegen: Mobil neben das Portal, man selbst draußen', !m.on && Math.abs(q.x) > 23.7 && Math.abs(qp.x) > 23.5, f1(q.x) + ' / ' + f1(q.z) + ', ich ' + f1(qp.x)); }

  // ---- Abbruch am Nordpol (Übersicht): Mobil wieder an seinem Platz ----
  check('Aufgestiegen (Abbruch)', await mount(-32, 0)); await w('smSpeed', 9); await p.keyboard.down('KeyW'); await toPole(); await p.keyboard.up('KeyW');
  await w('setMode', 'orbit'); await game(0.3); await w('setMode', 'walk'); await game(0.3);
  { const m = await act(), pl = await w('getPlayer'); check('Übersicht am Nordpol: zurück im Dorf, Mobil zu Hause, man daneben', !(await np()).active && !m.on && !m.away && !m.inNp && Math.hypot(m.x - m.home.x, m.z - m.home.z) < 0.1 && Math.hypot(pl.x - m.x, pl.z - m.z) < 3.5, f1(Math.hypot(pl.x - m.x, pl.z - m.z)) + ' m'); }

  // ---- Neuladen am Nordpol ----
  check('Aufgestiegen (Neuladen)', await mount(-32, 0)); await w('smSpeed', 9); await p.keyboard.down('KeyW'); await toPole(); await p.keyboard.up('KeyW');
  await p.keyboard.press('KeyE'); await game(0.3); const homeAt = (await act()).home; await sleep(2600);   // Lage wird alle 2 s gemerkt
  await fetch(BASE + '/api/door/24/open', { method: 'POST' });   // sonst startet man nach dem Neuladen am heutigen Türchen
  await load();
  { const pl = await w('getPlayer'), all = await sms(), m = all.find((x) => Math.hypot(x.home.x - homeAt.x, x.home.z - homeAt.z) < 0.1);
    check('Neu geladen: im Dorf neben dem Mobil, beide Mobile da', !(await np()).active && all.length >= 2 && all.every((x) => !x.away) && Math.hypot(pl.x - m.x, pl.z - m.z) < 3.5, f1(Math.hypot(pl.x - m.x, pl.z - m.z)) + ' m'); }

  // ---- laufendes Rennen: im Tunnel endet es, man kommt trotzdem an ----
  { const start = await W(() => window.__advent.world.features.race.start), all = await sms(), first = all[0];
    await w('setPlayer', first.x + 1.6, first.z - 0.6, Math.atan2(1.6, -0.6), -0.3); await game(0.3); await w('enterSnowmobile');
    await w('smTo', start.x + 4, start.z, 0, 0); await game(0.3);
    if (await poll(async () => /Rennen starten/.test(await label()), 8000)) await p.keyboard.press('KeyE');
    await poll(async () => (await w('raceInfo')).phase === 'race', 20000);
    const t = await w('tubeAt', -24, 0); await w('smTo', t.x, t.z, t.h, 9); await p.keyboard.down('KeyW');
    const ok = await toPole(); await p.keyboard.up('KeyW');
    check('Rennen läuft → Tunnel → Nordpol, Rennen beendet', ok && !(await w('raceInfo')).on && !(await p.locator('#rc-hud').isVisible()));
    await w('smTo', OX - 120, 46, -Math.PI / 2, 8); await p.keyboard.down('KeyW'); await home(); await p.keyboard.up('KeyW'); }

  // ---- Zug gerade im Tunnel ----
  await w('npAct', 'give');   // mit Glöckchen wählt der Zug am 24. nicht von selbst den Nordpol
  await poll(async () => (await w('trainBoard')).villageOpen, 20000);
  { await w('exitSnowmobile', true); const st = await W(() => window.__advent.world.features.train.station);
    await w('setPlayer', st.x, st.z, st.rot); await game(0.3);
    await poll(async () => { await w('trainEnsure'); return (await w('trainInfo')).built; }, 120000); await w('trainAct', 'arrive');
    const came = await poll(async () => { const i = await w('trainInfo'); if (i.state === 'arriving' || i.state === 'return') await w('trainAct', 'now'); return i.state === 'waiting'; }, 120000);
    if (!came) console.log('Zug kam nicht:', JSON.stringify(await w('trainInfo')).slice(0, 200));
    const bt = (await w('trainInfo')).board[0]; await w('setPlayer', bt.x, bt.z, st.rot + Math.PI); await game(0.3); await w('trainAct', 'board', 0); await poll(async () => (await w('trainInfo')).on, 10000);
    await w('trainAct', 'depart'); await poll(async () => (await w('trainInfo')).state === 'ride', 20000); await w('trainAct', 'skip', 290);
    await w('trainAct', 'off'); await poll(async () => (await w('trainInfo')).state === 'return', 60000);
    const inTube = async () => { const tp = await w('trainPos'); if (!tp) return false; const q = await loc(tp.x, tp.z); return q.x > -22 && q.x < 18; };
    const ok = await poll(inTube, 120000);
    const all = await sms(), m = all[0]; await w('setPlayer', m.x + 1.6, m.z, 0); await w('enterSnowmobile');
    const t = await w('tubeAt', 23, 0); await w('smTo', t.x, t.z, t.h + Math.PI, 9); await p.keyboard.down('KeyW'); await game(0.3);
    const q0 = await loc((await act()).x, (await act()).z); await shot('NS7-zug-im-tunnel');
    const arrived = await toPole(); await p.keyboard.up('KeyW');
    check('Zug im Tunnel: trotzdem hinein und am Nordpol, der Zug fährt im Dorf weiter', ok && arrived && Math.abs(q0.z) < 1.5 && (await w('trainInfo')).state !== 'away', 'Zug im Tunnel ' + ok + ' ' + JSON.stringify(await w('trainInfo')).slice(0, 120) + ', lokal ' + f1(q0.x) + ' / ' + f1(q0.z));
    await w('smTo', OX - 120, 46, -Math.PI / 2, 8); await p.keyboard.down('KeyW'); check('Und wieder heim', await home()); await p.keyboard.up('KeyW'); }

  // ---- auch mit dem blauen (zweiten) Mobil hin und zurück ----
  { await w('exitSnowmobile', true); const blue = (await sms()).find((m) => m.blue);
    await w('setPlayer', blue.x + 1.7, blue.z, Math.PI / 2, -0.45); await game(0.4); await p.keyboard.press('KeyE');
    check('Aufs blaue Mobil', await poll(async () => (await act()).blue && (await act()).on, 5000));
    const t = await w('tubeAt', -24, 0); await w('smTo', t.x, t.z, t.h, 9); await p.keyboard.down('KeyW'); const ok = await toPole(); await p.keyboard.up('KeyW');
    check('Mit dem blauen zum Nordpol', ok && (await act()).blue && (await act()).away); await game(1.0); await shot('NS8-blau-am-nordpol');
    await w('smTo', OX - 120, 46, -Math.PI / 2, 8); await p.keyboard.down('KeyW'); check('Mit dem blauen wieder heim', await home()); await p.keyboard.up('KeyW'); }

  // ---- Datum zurückgestellt, während man mit dem Mobil am Nordpol ist ----
  { await w('exitSnowmobile', true); check('Aufgestiegen (Datum zurück)', await mount(-32, 0)); await w('smSpeed', 9); await p.keyboard.down('KeyW'); await toPole(); await p.keyboard.up('KeyW');
    await day('2026-12-23'); await game(0.3);
    const n = await np(), m = await act(), pl = await w('getPlayer');
    check('Datum zurück: sofort im Dorf, Mobil zu Hause, man daneben', !n.active && !n.fade && !m.on && !m.away && !m.inNp && Math.hypot(m.x - m.home.x, m.z - m.home.z) < 0.1 && Math.hypot(pl.x - m.x, pl.z - m.z) < 3.5, f1(Math.hypot(pl.x - m.x, pl.z - m.z)) + ' m'); }

  { await day('2026-12-24'); check('Aufgestiegen (abgestiegen, Datum zurück)', await mount(-32, 0)); await w('smSpeed', 9); await p.keyboard.down('KeyW'); await toPole(); await p.keyboard.up('KeyW');
    await w('smTo', OX + 7, 9, Math.PI, 0); await game(0.2); await p.keyboard.press('KeyE'); await game(0.3);
    const off = !(await act()).on && (await np()).here; await day('2026-12-23'); await game(0.3);
    const n = await np(), m = await act(), pl = await w('getPlayer');
    check('Zu Fuß am Nordpol, Datum zurück: im Dorf neben dem Mobil', off && !n.active && !m.away && !m.inNp && Math.hypot(m.x - m.home.x, m.z - m.home.z) < 0.1 && Math.hypot(pl.x - m.x, pl.z - m.z) < 3.5, f1(Math.hypot(pl.x - m.x, pl.z - m.z)) + ' m'); }

  check('Keine Skriptfehler', errs.length === 0, errs.slice(0, 4).join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
