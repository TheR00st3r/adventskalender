// Pistenbully am Pistenrand: Stellplatz (frei von Piste, Toren, Lift, Funpark, Verleih, Abfahrten), Modell geladen, einsteigen per Knopf,
// fahren (vor, lenken, drehen im Stand), Kordsamt hinter der Fräse, Zusammenstoß mit Liftstütze und Bäumen, bleibt im Skigebiet, aussteigen
//   node tests/pistenbully.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3958, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-pb-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v));

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.bully().info());
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 });
  // Fahrt im Zeitraffer: feste Schritte, Eingabe vorgegeben (wie Tastatur/Joystick)
  const drive = (sec, f, s = 0, boost = 0) => W(([sec, f, s, boost]) => { const B = window.__advent.world.bully(), keys = new Set(); B.force({ f, s, boost }); for (let t = 0; t < sec; t += 1 / 30) B.drive(1 / 30, keys); B.force(null); return B.info(); }, [sec, f, s, boost]);

  // --- Stellplatz ---
  const i0 = await info();
  const site = await W(([x, z]) => {
    const w = window.__advent.world, pl = w.skiPlan(), q = pl.LOC(x, z), L = pl.LIFT;
    const gates = pl.GATES.map((g) => Math.min(Math.hypot(g.s - q.s, g.w0 - q.w), Math.hypot(g.s - q.s, g.w1 - q.w)));
    return { s: q.s, w: q.w, fromCenter: q.w - pl.wc(q.s), lift: L.wU - q.w, park: Math.abs(q.w - pl.pw(q.s)), gate: Math.min(...gates), shop: Math.hypot(q.s + 7, q.w - 8), inside: pl.inside(x, z),
      route: Math.min(...Array.from({ length: 160 }, (_, i) => { const s = i; return Math.min(Math.hypot(s - q.s, pl.wr(s) - q.w), Math.hypot(s - q.s, pl.wk(s) - q.w)); })) };
  }, [i0.x, i0.z]);
  check('Modell pistenbully.glb geladen', i0.model === true);
  check('Stellplatz am Pistenrand im Skigebiet', site.inside && site.fromCenter > 12.5 && site.fromCenter < 18, J(site));
  check('Stellplatz frei von Lift, Funpark, Toren, Verleih und Abfahrten', site.lift > 9 && site.park > 20 && site.gate > 8 && site.shop > 30 && site.route > 15, J(site));
  check('Auf dem Boden (nicht schwebend, nicht eingesunken)', Math.abs(i0.y - i0.ground) < 0.4, J({ y: i0.y, g: i0.ground }));

  // --- zu Fuß hin, Knopf, Foto von außen ---
  const side = await W(([x, z, h]) => ({ x: x - Math.cos(h) * 4.2 + Math.sin(h) * 1.5, z: z + Math.sin(h) * 4.2 + Math.cos(h) * 1.5 }), [i0.x, i0.z, i0.h]);
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [side.x, side.z]); await W(() => window.__advent.world.lookAtThing('Pistenbully', -0.2));
  check('Knopf „Pistenbully fahren“ erscheint', await poll(async () => /Pistenbully fahren/.test(await btn()), 20000), await btn());
  // Fotos: von schräg vorn, von der Seite, von hinten (a = Meter nach vorn, b = nach links, Blick auf den Bully)
  const view = async (a, b, name) => { await W(([x, z, h, a, b]) => { const fx = Math.sin(h), fz = Math.cos(h), lx = fz, lz = -fx, px = x + fx * a + lx * b, pz = z + fz * a + lz * b; window.__advent.world.setPlayer(px, pz, Math.atan2(-(x - px), -(z - pz)), -0.16); }, [i0.x, i0.z, i0.h, a, b]); await sleep(1500); await shot(name); };
  await view(9, -8, 'PB1-pistenbully-stellplatz'); await view(0.5, -11, 'PB1b-pistenbully-seite'); await view(-12, 3, 'PB1c-pistenbully-hinten');
  await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [side.x, side.z]); await W(() => window.__advent.world.lookAtThing('Pistenbully', -0.2));
  await poll(async () => /Pistenbully fahren/.test(await btn()), 20000);
  await p.keyboard.press('KeyE');
  check('Einsteigen mit E: Kamera in der Kabine, Knopf „Aussteigen“', await poll(async () => (await info()).on && /Aussteigen/.test(await btn()), 10000), await btn());

  // --- fahren ---
  const d1 = await drive(6, 1);
  const moved = Math.hypot(d1.x - i0.x, d1.z - i0.z);
  check('Fährt vorwärts (gemächlich, max. ~6 m/s)', moved > 15 && moved < 40 && d1.v <= 6.01, J({ moved, v: d1.v }));
  check('Kordsamt hinter der Fräse', d1.groomed > 25, J({ n: d1.groomed, len: d1.groomLen }));
  await drive(2, 0); const d2 = await drive(3, 0, 1);   // erst ausrollen lassen, dann im Stand drehen
  check('Dreht im Stand (Kette gegenläufig)', Math.abs(d2.h - d1.h) > 1 && Math.hypot(d2.x - d1.x, d2.z - d1.z) < 4, J({ dh: d2.h - d1.h, rolled: Math.hypot(d2.x - d1.x, d2.z - d1.z) }));
  { const l = d2.tread[0] - d1.tread[0], r = d2.tread[1] - d1.tread[1]; check('Ketten laufen: geradeaus beide vor, beim Drehen im Stand gegenläufig', d1.tread[0] > 1 && d1.tread[1] > 1 && l * r < 0, J({ fahrt: d1.tread, drehen: [l, r] })); }
  const d3 = await drive(4, -1);
  check('Fährt rückwärts', d3.v < 0, J({ v: d3.v }));
  await W(() => window.__advent.world.bully().force({ f: 0.6, s: 0.3 })); await sleep(3000); await W(() => window.__advent.world.bully().force(null));
  await sleep(300); await shot('PB2-pistenbully-kabine');

  // --- Zusammenstoß: auf eine Liftstütze zu (s 34, w 30.6) ---
  const pole = await W(() => { const pl = window.__advent.world.skiPlan(), L = pl.LIFT; return pl.W(34, L.wC); });
  await W(([x, z]) => window.__advent.world.bully().put(x - 8, z, Math.PI / 2), [pole.x, pole.z]);
  const c1 = await drive(8, 1);
  check('Stößt an die Liftstütze statt hindurch', c1.x < pole.x - 1.5 && Math.abs(c1.z - pole.z) < 3.5, J({ x: c1.x, pole: pole.x, dz: c1.z - pole.z }));
  // in den Wald an der Ostflanke: kein Kreis des Umrisses steckt danach in einem Baum
  await W(() => { const pl = window.__advent.world.skiPlan(), p = pl.W(70, pl.wc(70) + 14); window.__advent.world.bully().put(p.x, p.z, Math.PI / 2 + 0.3); });
  const c2 = await drive(15, 1);
  const deep = await W(() => window.__advent.world.bully().overlap());
  check('Fährt nicht durch Bäume (bleibt am Waldrand hängen)', deep.worst < 0.5 && deep.n > 300 && c2.w < 70, J({ ...deep, s: c2.s, w: c2.w, v: c2.v }));
  // Rand des Skigebiets: lange quer hinaus, er bleibt drin
  await W(() => { const pl = window.__advent.world.skiPlan(), p = pl.W(20, -20); window.__advent.world.bully().put(p.x, p.z, -Math.PI / 2); });
  const c3 = await drive(30, 1, 0, 1);
  check('Bleibt im Skigebiet', c3.inside, J({ s: c3.s, w: c3.w }));
  await W(() => { const pl = window.__advent.world.skiPlan(), p = pl.W(10, 0); window.__advent.world.bully().put(p.x, p.z, 0); });   // h 0 = +z = talwärts
  const c4 = await drive(30, 1, 0, 1);
  check('Fährt nicht ins Dorf hinunter (unten bei s −10 Schluss)', c4.inside && c4.s > -12, J({ s: c4.s, w: c4.w }));

  // --- Spur von außen anschauen, dann aussteigen ---
  await W(() => { const pl = window.__advent.world.skiPlan(), p = pl.W(60, pl.wc(60)); window.__advent.world.bully().put(p.x, p.z, 0.15); });
  await drive(1, 0); await drive(5, 1, 0.12); await drive(4, 1, -0.25);
  await p.keyboard.press('Escape'); await poll(async () => !(await info()).on, 10000);
  const e1 = await info();
  check('Aussteigen mit Esc: Bully steht, Knopf wieder an ihm', !e1.on && Math.hypot(e1.thing.x - e1.x, e1.thing.z - e1.z) < 0.01, J(e1.thing));
  await W(([x, z, h]) => { const fx = Math.sin(h), fz = Math.cos(h); window.__advent.world.setPlayer(x - fx * 15 + fz * 5, z - fz * 15 - fx * 5, Math.atan2(-(fx * 15 - fz * 5), -(fz * 15 + fx * 5)), -0.38); }, [e1.x, e1.z, e1.h]);
  await sleep(1500); await shot('PB3-pistenbully-kordsamt');
  check('Keine Fehler im Browser', !errs.length, errs.join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? `\n${fails} FEHLER` : '\nAlles gut.'); process.exit(fails ? 1 : 0);
