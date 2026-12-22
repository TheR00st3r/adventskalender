// Sonnwendfeuer (sonnwend.js): Termin aus der astronomischen Wintersonnenwende (Berlin), Aushang und Gerede ab 5 Tage vorher, wachsender Holzstoß,
// am Tag ein großes Feuer mit Leuten im Kreis, danach Asche; Loipe weicht nördlich aus, Zuweg vom Ringweg
// am Tag wartet das Dorf, bis man das Feuer selbst anzündet; am nächsten Tag Asche, ein verpasstes Fest lässt sich nachholen
//   node tests/sonnwend.mjs        (Screenshots landen in ../screenshots, Präfix SW)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3973, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'sw-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-21"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const J = (o) => JSON.stringify(o);
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const W = (f, a) => p.evaluate(f, a), info = () => W(() => window.__advent.world.sonnwendInfo()), shot = (n) => p.screenshot({ path: path.join(shots, 'SW-' + n + '.png'), timeout: 180000 });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 240000 }); await sleep(2500);
  await W(() => document.getElementById('admin')?.remove());

  // ---- Termin: astronomische Wintersonnenwende, Kalendertag in Berlin
  const days = await W(async () => { const m = await import('/js/sonnwend.js'); return Object.fromEntries([2024, 2025, 2026, 2027, 2028, 2031].map((y) => [y, m.solsticeDay(y)])); });
  check('Termin je Jahr (Berlin): 21.12.2024/25/26, 22.12.2027, 21.12.2028, 22.12.2031', J(days) === J({ 2024: '2024-12-21', 2025: '2025-12-21', 2026: '2026-12-21', 2027: '2027-12-22', 2028: '2028-12-21', 2031: '2031-12-22' }), J(days));

  // ---- Lage: neben dem Weihnachtsladen, Loipe weicht aus, Zuweg vom Ringweg
  const lay = await W(() => { const w = window.__advent.world, f = w.features, s = w.sonnwendInfo(), loop = f.village.loop, L = f.laden;
    const dl = Math.min(...loop.map(([x, z]) => Math.hypot(x - s.x, z - s.z))), north = loop.filter(([x, z]) => Math.abs(z - s.z) < 2 && x < 0).map(([x]) => x);
    const way = w.waysInfo().find((q) => q.style === 'sonnwend')?.pts;
    const trees = w.treeSpots().filter((t) => Math.hypot(t.x - s.x, t.z - s.z) < 7.5).length;
    const seg = (q, a, c) => { const dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((q.x - a[0]) * dx + (q.z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(q.x - a[0] - dx * t, q.z - a[1] - dz * t); };
    const onLoop = w.treeSpots().filter((t) => Math.hypot(t.x - s.x, t.z - s.z) < 18 && loop.some((a, i) => seg(t, a, loop[(i + 1) % loop.length]) < 0.5)).length;
    const mine = loop.filter(([x, z]) => Math.hypot(x - s.x, z - s.z) < 16), race = Math.min(...mine.map(([x, z]) => Math.min(...f.race.pts.map((q) => Math.hypot((q[0] ?? q.x) - x, (q[1] ?? q.z) - z)))));
    return { race: +race.toFixed(1), dl: +dl.toFixed(2), north, shop: +Math.hypot(L.x - s.x, L.z - s.z).toFixed(1), from: way && +Math.hypot(way[0].x, way[0].z).toFixed(1), to: way && +Math.hypot(way.at(-1).x - s.x, way.at(-1).z - s.z).toFixed(1), trees, onLoop }; });
  check('Feuerplatz neben dem Weihnachtsladen (10–20 m)', lay.shop > 10 && lay.shop < 20, J(lay));
  check('Loipe führt in mindestens 8,5 m Abstand nördlich (Westseite) am Feuer vorbei', lay.dl > 8.5 && lay.north.length > 0 && lay.north.every((x) => x < -48), J(lay));
  check('Neuer Loipenbogen hält Abstand zur Rennstrecke (> 6 m)', lay.race > 6, J(lay));
  check('Zuweg vom Ringweg bis an den Feuerplatz', !!lay.from && lay.from < 31 && lay.to < 7, J(lay));
  check('Keine Bäume auf dem Platz und auf der neuen Loipe', lay.trees === 0 && lay.onLoop === 0, J(lay));

  // ---- Festtag (Server-Datum 21.12.2026)
  let s = await info();
  check('Vor dem Anzünden: Holzstoß steht, Leute warten, kein Feuer', s.feast && !s.lit && !s.burning && s.pile && s.sign && s.light === 0 && !!s.pileAt && !s.warm && s.people >= 12, J(s));
  await W((s) => window.__advent.world.setPlayer(s.pileAt.x, s.pileAt.z, Math.atan2(s.pileAt.x - s.x, s.pileAt.z - s.z), 0.2), s); await sleep(1500); await shot('vor-dem-anzuenden');
  check('Knopf: Sonnwendfeuer anzünden', /anzünden/.test(await p.locator('#interact').innerText().catch(() => '')));
  await p.keyboard.press('KeyE'); await sleep(700); await shot('angezuendet'); s = await info();
  check('Angezündet: Feuer wächst, Meldung, gemerkt', s.lit && s.burning && s.grow > 0 && s.grow < 1 && /entzündet/.test(await p.locator('#toast').innerText().catch(() => '')) && await W(() => localStorage.getItem('sonnwendLit')) === '2026-12-21', J({ lit: s.lit, grow: s.grow }));
  await p.waitForFunction(() => window.__advent.world.sonnwendInfo().grow === 1, null, { timeout: 60000 });
  s = await info();
  check('Am 21.12.2026 brennt das Feuer, Aushang steht, Leute versammelt', s.phase === 'today' && s.burning && s.sign && s.people >= 12 && !s.ash && s.light > 50, J({ phase: s.phase, burning: s.burning, sign: s.sign, people: s.people, light: s.light }));
  // Übersicht wie die Skizze
  await W(() => { const w = window.__advent.world; w.setMode('orbit'); w.controls.autoRotate = false; w.controls.target.set(-40, 0, 6); w.controls.object.position.set(-5, 40, 3); w.controls.update(); });
  await sleep(2500); await shot('uebersicht-heute');
  s = await info(); check('Von weitem: Leute als ein gemeinsames Mesh', s.crowd && s.near === 0, J({ crowd: s.crowd, near: s.near }));
  await W(() => window.__advent.world.setMode('walk'));
  // zu Fuß: vom Ringweg den Zuweg hinauf, dann am Feuer
  const st = await W(() => { const s = window.__advent.world.sonnwendInfo(); return s.signThing; });
  await W(([q, s]) => window.__advent.world.setPlayer(q.x, q.z, Math.atan2(q.x - s.x, q.z - s.z), 0.02), [st, s]); await sleep(1500); await shot('zuweg-aushang');
  check('Knopf am Aushang', /Aushang/.test(await p.locator('#interact').innerText().catch(() => '')));
  await p.keyboard.press('KeyE'); await p.waitForFunction(() => /Sonnwendfeuer/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
  check('Aushang nennt das Fest', /Sonnwendfeuer/.test(await p.evaluate(() => document.body.innerText)));
  await W((s) => window.__advent.world.setPlayer(s.x + 15, s.z - 6, Math.atan2(15, -6), 0.18), s); await sleep(1800); await shot('feuer-von-weitem');
  await W((s) => { const w = window.__advent.world, pts = w.waysInfo().find((q) => q.style === 'sonnwend').pts, q = pts[Math.floor(pts.length * 0.55)]; w.setPlayer(q.x, q.z, Math.atan2(q.x - s.x, q.z - s.z), 0.12); }, s); await sleep(1800); await shot('zuweg-zum-feuer');
  const calls = await W(async () => { const w = window.__advent.world, s = w.sonnwendInfo(); w.setPlayer(s.warm.x, s.warm.z, Math.atan2(s.warm.x - s.x, s.warm.z - s.z), 0.12); await new Promise((r) => setTimeout(r, 1200)); return { d: w.drawStats(), i: w.sonnwendInfo() }; });
  await shot('feuer-nah');
  check('In der Nähe: Leute einzeln und bewegt', calls.i.near === calls.i.people && !calls.i.crowd, J({ near: calls.i.near }));
  console.log('Zeichenaufrufe am Feuer:', calls.d.calls, 'Dreiecke:', calls.d.tris);
  check('Zeichenaufrufe am Feuer im Rahmen (< 900 gesamt)', calls.d.calls < 900, String(calls.d.calls));
  check('Knopf: Am Sonnwendfeuer wärmen', /Sonnwendfeuer/.test(await p.locator('#interact').innerText().catch(() => '')));
  await p.keyboard.press('KeyE'); await sleep(500);
  check('Wärmen: Meldung und Sticker', /🔥/.test(await p.locator('#toast').innerText().catch(() => '')) && await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').sonnwend));
  await sleep(1200); await shot('feuer-auflodern');
  const push = await W(async (s) => { const w = window.__advent.world; w.setPlayer(s.x + 0.5, s.z + 0.3, 0); await new Promise((r) => setTimeout(r, 400)); const q = w.getPlayer(); return Math.hypot(q.x - s.x, q.z - s.z); }, s);
  check('Niemand läuft ins Feuer', push > 3.3, push.toFixed(2));

  // ---- Vorher und nachher (Tag direkt über die Welt umschalten)
  const day = (iso) => W((iso) => { window.__advent.world.setDay(iso); return window.__advent.world.sonnwendInfo(); }, iso);
  s = await day('2026-12-15'); const off = await W(() => window.__advent.world.sonnwendHints());
  check('6 Tage vorher: noch kein Aushang, kein Holzstoß, kein Gerede', s.phase === 'off' && !s.sign && !s.pile && !s.burning && !off.length && s.blocker === 0, J({ phase: s.phase, sign: s.sign, pile: s.pile }));
  s = await day('2026-12-16');
  check('5 Tage vorher: Aushang und erster Holzstoß', s.phase === 'soon' && s.left === 5 && s.sign && s.pile && !s.burning && s.pileH < 0.6, J({ phase: s.phase, left: s.left, pileH: s.pileH }));
  const talk = await W(async () => { const m = await import('/js/sonnwend.js'); const w = window.__advent.world; return { laden: m.sonnwendNews('laden'), cafe: m.sonnwendNews('cafe'), eule: m.sonnwendNews('eule'), stand: m.sonnwendNews('stand'), bahnhof: m.sonnwendNews('bahnhof'), zeitung: m.sonnwendNews('zeitung'), dorf: w.sonnwendHints() }; });
  check('In den Läden und im Dorf hört man davon (mit Datum)', Object.values(talk).flat().every((t) => /Sonn(en)?wend/i.test(t || '')) && /Montag/.test(talk.laden), J(talk));
  await W((s) => { const w = window.__advent.world; w.setMode('walk'); w.setPlayer(s.pileAt.x, s.pileAt.z, Math.atan2(s.pileAt.x - s.x, s.pileAt.z - s.z), 0.25); }, s); await sleep(1500); await shot('holzstoss-5-tage');
  for (let i = 0, ok = false; i < 5 && !ok; i++) { await p.keyboard.press('KeyE'); ok = await p.waitForFunction(() => /Noch 5 Tage/.test(document.body.innerText), null, { timeout: 4000, polling: 100 }).then(() => true, () => false); }
  check('Holzstoß: Knopf und Meldung mit Tagen bis zum Fest', /Noch 5 Tage/.test(await p.evaluate(() => document.body.innerText)));
  const grow = []; for (const d of ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']) grow.push((await day(d)).pileH);
  check('Holzstoß wächst an jedem Ankündigungstag', grow.every((v, i) => !i || v > grow[i - 1]) && grow.at(-1) === 1, J(grow));
  s = await day('2026-12-17'); await sleep(1200); await shot('holzstoss-4-tage');
  s = await day('2026-12-20');
  check('Am Vortag: Holzstoß fertig, Aushang „morgen“', s.phase === 'soon' && s.left === 1 && s.pileH === 1, J({ left: s.left, pileH: s.pileH }));
  await sleep(1200); await shot('holzstoss-fertig');
  s = await day('2026-12-22');
  check('Am Tag danach: Asche, kein Aushang, Leute weg', s.phase === 'after' && s.ash && !s.sign && !s.burning && !s.pile && s.light === 0 && s.near === 0, J({ phase: s.phase, ash: s.ash, light: s.light }));
  await sleep(1200); await shot('asche');
  s = await day('2027-12-17'); check('2027: Ankündigung ab 17.12. (Fest am 22.12.)', s.phase === 'soon' && s.left === 5 && s.day === '2027-12-22', J({ phase: s.phase, day: s.day }));
  s = await day('2027-12-22'); check('2027: am 22.12. wieder ein frischer Holzstoß zum Anzünden', s.phase === 'today' && s.feast && !s.lit && s.pile, s.phase);
  s = await day('2027-12-24'); const late = await W(() => window.__advent.world.sonnwendHints());
  check('Verpasst: zwei Tage später noch anzündbar, ohne Aushang „Heute“', s.phase === 'after' && s.feast && s.pile && !s.ash && !s.sign && !!s.pileAt && late.some((t) => /zündest du/.test(t)) && !late.some((t) => /^Heute/.test(t)), J({ s, late }));
  await W(() => window.__advent.world.sonnwendAct('pile')); s = await info(); check('Nachgeholt: es brennt', s.lit && s.burning, J({ lit: s.lit }));
  s = await day('2027-12-25'); check('Nach dem Nachholen: Asche', s.ash && !s.pile && !s.feast, J({ ash: s.ash }));
  check('Keine Skriptfehler', !errs.length, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
