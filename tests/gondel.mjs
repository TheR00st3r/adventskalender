// Schanzenbahn (gondel.js) und Laternenweg zur Skisprungschanze (schanzenweg.js), in unabhängigen Teilen (je eigene Seite, höchstens drei gleichzeitig):
//   fahrt = Mitfahren, Umsehen, Aussteigen, Startknopf · zurueck = Rückfahrt, X, Zurücktreten, Abbruch · weg = Laufweg Dorf → Tribüne, Stufen, Nebel · sprung = Jubel · schneemobil = Abstellplatz und zurück · handy = ✕ statt X · betrieb = Springerlift, Sprungbetrieb, X statt Esc, runder Auslauf, Schanze bleibt sichtbar
//   node tests/gondel.mjs [Teil …]        (ohne Angabe alle; Screenshots landen in ../screenshots, Präfix GO)
// Wege und Fahrten laufen im Zeitraffer: mehrere Zeitschritte von 16 ms je Bild (window.__warp in world.js), also dieselbe Schrittweite wie bei 60 Bildern je Sekunde.
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const NAMEN = ['fahrt', 'zurueck', 'weg', 'sprung', 'schneemobil', 'schanze', 'handy', 'betrieb'], wahl = process.argv.slice(2), namen = wahl.length ? wahl : NAMEN; for (const n of namen) if (!NAMEN.includes(n)) { console.log('Unbekannter Teil ' + n + ' – es gibt: ' + NAMEN.join(', ')); process.exit(1); }
const PORT = 3940 + (wahl.length ? 1 + NAMEN.indexOf(wahl[0]) : 0), BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));   // einzelne Teile auf eigenem Port
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-go-')) }, stdio: 'ignore' });
let da = false; for (let i = 0; i < 50 && !da; i++) { try { da = (await fetch(BASE + '/health')).ok; } catch {} await sleep(100); }
if (srv.exitCode !== null) { console.log('FAIL Port ' + PORT + ' ist belegt'); process.exit(1); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-10"}' });
let fails = 0; const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(60); } return false; };
const f1 = (v) => +(+v).toFixed(1), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const RAFFER = () => { const now = performance.now.bind(performance); window.__skew = 0; window.__warp = 0; window.__warpMs = 16; performance.now = () => now() + window.__skew; };

const b = await chromium.launch({ args: GL });
async function seite(ctx, check) {   // eigene Seite mit eigenem Spielstand, dazu die Helfer
    const c = await b.newContext(ctx); await c.addInitScript(RAFFER); const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200);
    await p.evaluate(() => document.getElementById('admin')?.remove());
    const W = (fn, a) => p.evaluate(fn, a), w = (k, ...a) => W(([k, a]) => window.__advent.world[k](...a), [k, a]);
    const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') }), I = () => w('gondelInfo'), me = () => w('getPlayer');
    const flott = (n) => W((n) => { window.__warp = n; }, n), sim = () => w('simTime'), game = async (s) => { const t = await sim(); await poll(async () => (await sim()) - t >= s, 600000); };
    const label = () => W(() => { const e = document.getElementById('interact'); return e.hidden ? '' : e.textContent; });
  // Autopilot mit echten Tasten: Punktfolge abfahren bzw. ablaufen, meldet Zeit, größte Pause und Endpunkt
  const auto = (pts, o) => W(([pts, o]) => new Promise((fertig) => { window.__warp = 4; const done = (r) => { window.__warp = 0; fertig(r); };
    const w = window.__advent.world, held = new Set(), set = (c, v) => { if (v !== held.has(c)) { v ? held.add(c) : held.delete(c); window.dispatchEvent(new KeyboardEvent(v ? 'keydown' : 'keyup', { code: c, bubbles: true })); } };
    let i = 0, t0 = w.simTime(), best = 1e9, tb = t0, stall = 0, minV = 99, lift = 0, off = 0, hop = null;
    const L = pts.length, fin = (why) => { for (const c of [...held]) set(c, false); const q = o.sm ? w.smInfo() : w.getPlayer(); done({ why, i, L, t: w.simTime() - t0, stall, x: q.x, z: q.z, off, lift, hop }); };
    const step = () => {
      const t = w.simTime(), q = o.sm ? w.smInfo() : w.getPlayer(); if (o.sm && q.lift > lift) { lift = q.lift; hop = [q.x, q.z, q.v]; }
      const look = o.sm ? 3.2 : 1.1; while (i < L - 1 && Math.hypot(pts[i][0] - q.x, pts[i][1] - q.z) < look) { i++; best = 1e9; tb = t; }
      const dx = pts[i][0] - q.x, dz = pts[i][1] - q.z, d = Math.hypot(dx, dz); if (i === L - 1 && d < (o.ziel || 1)) return fin('da');
      if (i > 0) { const a = pts[i - 1], bx = pts[i][0] - a[0], bz = pts[i][1] - a[1], k = Math.max(0, Math.min(1, ((q.x - a[0]) * bx + (q.z - a[1]) * bz) / (bx * bx + bz * bz || 1))); off = Math.max(off, Math.hypot(q.x - a[0] - bx * k, q.z - a[1] - bz * k)); }
      if (d < best - 0.2) { best = d; tb = t; } stall = Math.max(stall, t - tb); if (t - tb > 5) return fin('hängt'); if (t - t0 > (o.max || 240)) return fin('Zeit');
      const yaw = o.sm ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz), h = o.sm ? q.h : q.yaw, e = Math.atan2(Math.sin(yaw - h), Math.cos(yaw - h));
      if (o.sm) { const v = Math.abs(q.v || 0); set('KeyA', e > 0.07); set('KeyD', e < -0.07); set('KeyW', Math.abs(e) < 0.5 ? v < (o.v || 9) : v < 3); set('KeyS', v > (Math.abs(e) > 0.5 ? 4.5 : (o.v || 9) + 1.5)); }
      else { set('ArrowLeft', e > 0.06); set('ArrowRight', e < -0.06); set('KeyW', Math.abs(e) < 0.6); set('ShiftLeft', !!o.run && Math.abs(e) < 0.3); }
      requestAnimationFrame(step);
    }; step();
  }), [pts, o]);
  const zeile = (r) => `${r.why}, Punkt ${r.i + 1}/${r.L}, ${f1(r.t)} s, längster Halt ${f1(r.stall)} s, größte Abweichung ${f1(r.off)} m, Ende ${f1(r.x)}/${f1(r.z)}`;


  const wegplan = () => W(() => { const s = window.__advent.world.schanzenweg(), w = s.way, P = []; for (let d = 0; d <= w.len; d += 2.5) { const q = w.at(d); P.push([q.x, q.z]); } const e = w.at(w.len); P.push([e.x, e.z]); return { P, len: w.len, T: s.plan.tribuene, platz: s.plan.platz, lamps: s.lamps }; });

    return { p, W, w, errs, shot, I, me, flott, sim, game, label, auto, zeile, wegplan, check, ende: async () => { check('Keine Fehler in der Konsole', !errs.length, errs.slice(0, 3).join(' | ')); await c.close(); } };
}
const breit = { viewport: { width: 1100, height: 700 } };

const TEILE = {
async fahrt(check) {
  const { p, W, w, shot, I, me, flott, game, label, auto, zeile, ende } = await seite(breit, check);
  // ---- Lage ----
  const i0 = await I(), st = await W(() => window.__advent.world.gondel().spots);
  check('Zwei Stationen, an jeder steht eine Kabine mit offenen Türen', i0.ends.length === 2 && i0.phase === 'steht' && i0.door === 1, JSON.stringify(i0.ends.map((e) => [e.x, e.z])));
  const luft = await W(() => {   // Kabinenboden über dem Schnee auf der ganzen Strecke, dazu Bäume und Felsen im Weg
    const w = window.__advent.world, g = w.gondel(), P = g.plan; let min = 99, at = 0;
    for (let d = 6; d < P.len - 6; d += 1) for (const s of [-1.7, 1.7]) { const q = P.at(d, s), h = P.yAt(d) - 4.1 - w.groundAt(q.x, q.z); if (h < min) { min = h; at = d; } }
    return { min, at };
  });
  check('Die Kabine schwebt überall über dem Schnee', luft.min > 0.8, f1(luft.min) + ' m bei ' + luft.at);

  const zur = async (i) => { const auf = async () => { const q = await W((i) => { const g = window.__advent.world.gondel(), e = g.plan.ends[i], sd = window.__advent.world.gondelInfo().seite; return [e.at(-sd * 0.2, 0), e.at(sd * 1.7, 0)]; }, i); await w('setPlayer', q[0].x, q[0].z, Math.atan2(-(q[1].x - q[0].x), -(q[1].z - q[0].z)), 0); await game(0.5); }; await auf(); await poll(async () => (await I()).phase === 'steht', 9000); await auf(); };   // auf dem Mittelsteig, Blick durch die offene Tür
  // ---- Kabine: an beiden Stationen geht man durch die offene Tür hinein und wieder hinaus; der Knopf sitzt an der Tür bzw. in der Kabine ----
  const ort = (i, x, z) => W(([i, x, z]) => window.__advent.world.gondel().plan.ends[i].at(x, z), [i, x, z]), innen = (i) => W((i) => { const w = window.__advent.world, q = w.getPlayer(), l = w.gondel().plan.ends[i].loc(q.x, q.z); return { x: l.x, z: l.z, drin: w.gondelInfo().drin, h: w.podest() }; }, i);
  const stell = async (i, a, c) => { const q = await ort(i, ...a), t = await ort(i, ...c); await w('setPlayer', q.x, q.z, Math.atan2(-(t.x - q.x), -(t.z - q.z)), 0); await game(0.5); }, vor = async (ms) => { await p.keyboard.down('KeyW'); await sleep(ms); await p.keyboard.up('KeyW'); await sleep(250); };
  for (const i of [0, 1]) {
    if (i) await W(() => { const g = window.__advent.world.gondel(); g.set(g.plan.len); }); await zur(i); await poll(async () => (await I()).phase === 'steht', 9000); const sd = (await I()).seite, wo = i ? 'Turmfuß' : 'Gipfel';
    await zur(i); const l0 = await label(), kn = (await W(() => [0, 1].map((k) => { const q = window.__advent.world.gondel().knopf(k); return [q.x, q.z]; })))[i], tuer = await ort(i, sd * 1.7, 0);
    check(wo + ': Knopf direkt am Einstieg', /🚠|Gondel|Skisprung|Gipfel/.test(l0) && Math.hypot(kn[0] - tuer.x, kn[1] - tuer.z) < 1.6, l0 + ' ' + f1(Math.hypot(kn[0] - tuer.x, kn[1] - tuer.z)) + ' m neben der Kabinenmitte');
    await vor(900); const a = await innen(i), l1 = await label(); check(wo + ': zu Fuß in die Kabine', a.drin && a.h > 0.2, JSON.stringify([f1(a.x), f1(a.z), f1(a.h)])); check(wo + ': auch drinnen steht der Knopf', l1 !== '', l1);
    await game(4); check(wo + ': sie fährt nicht von allein los, solange jemand drin steht', (await I()).phase === 'steht'); await stell(i, [sd * 1.7, 0], [0, 0]); await vor(900); const c = await innen(i); check(wo + ': wieder hinaus', !c.drin && Math.abs(c.x) < 0.8, JSON.stringify([f1(c.x), f1(c.z)]));
  }
  await W(() => window.__advent.world.gondel().set(0)); await poll(async () => (await I()).phase === 'steht', 9000);

  // ---- Hinüber: am Mittelsteig einsteigen (Taste E), unterwegs frei umsehen, drüben von selbst aussteigen ----
  await zur(0); check('Am Gipfel steht man auf dem Deck, nicht im Schnee', (await w('podest')) > 0.1, 'Podest ' + f1(await w('podest')));
  check('Knopf am Gipfel', /Skisprungschanze/.test(await label()), await label());
  await p.keyboard.press('KeyE'); check('Eingestiegen', await poll(async () => (await I()).mode === 'sitzt', 8000), (await I()).mode);
  await p.keyboard.press('KeyX'); await sleep(200); check('Auf der ersten Fahrt steigt X nicht unterwegs aus', (await I()).mode === 'sitzt');
  check('Türen schließen, dann fährt sie los', await poll(async () => { const q = await I(); return q.phase === 'fahrt' && q.door === 0; }, 8000));
  await flott(6); await poll(async () => (await I()).d > 45, 40000); await flott(0);
  const r0 = await I(); await sleep(400); const r1 = await I(); check('Seilrad und Laufrollen drehen mit dem Seil', r1.d > r0.d && Math.abs(r1.rad - r0.rad) > 0.05 && Math.abs(r1.rolle - r0.rolle) > 0.05, JSON.stringify([f1(r1.d - r0.d), r1.rad - r0.rad, r1.rolle - r0.rolle].map((v) => +(+v).toFixed(2))));
  const v0 = await me(); await p.keyboard.down('ArrowLeft'); await sleep(500); await p.keyboard.up('ArrowLeft'); const v1 = await me();
  check('Unterwegs frei umsehen', v0 && v1 && Math.abs(v1.yaw - v0.yaw) > 0.3, f1(v0.yaw) + ' → ' + f1(v1.yaw)); await shot('GO-fahrt');
  check('Schwebt mit ruhigem Pendeln', Math.abs((await I()).swing) < 0.071, 'Winkel ' + (await I()).swing.toFixed(3));
  await flott(6); check('Drüben von selbst ausgestiegen', await poll(async () => { const q = await I(); return q.mode === null && q.trips === 1; }, 60000), JSON.stringify(await I().then((q) => [q.phase, q.mode, q.trips])));
  await flott(0); await game(0.3); const an = await me(); check('Steht auf dem Deck am Turmfuß', dist(an, i0.ends[1].out) < 1 && (await w('podest')) > 0.1, JSON.stringify([f1(an.x), f1(an.z)])); await shot('GO-turmfuss');
  check('Sticker für die Gondelfahrt', await W(() => JSON.stringify(localStorage).includes('gondel')));

  // ---- Vom Deck zu Fuß zum Schild der Schanze, dort springen ----
  const fuss = await W(() => { const q = window.__advent.world.skiJump().foot; return [q.x, q.z]; }), e1 = i0.ends[1], hinten = [e1.outSki.x + (e1.outSki.x - e1.out.x) * 0.3, e1.outSki.z + (e1.outSki.z - e1.out.z) * 0.3];
  const zumSchild = await auto([hinten, [fuss[0] + 5.5, fuss[1] - 2], [fuss[0] + 2.6, fuss[1]]], { ziel: 1.6 });
  check('Vom Deck am Häuschen vorbei zum Schild der Schanze', zumSchild.why === 'da', zeile(zumSchild)); await game(0.3);
  check('Startknopf am Turmfuß', /Skisprung|Anlauf|Skispringen/.test(await label()), await label()); await shot('GO-startknopf');

  await ende();
},
async zurueck(check) {
  const { p, W, w, I, me, flott, game, label, ende } = await seite(breit, check);
  const i0 = await I(), st = await W(() => window.__advent.world.gondel().spots);
  const zur = async (i) => { const auf = async () => { const q = await W((i) => { const g = window.__advent.world.gondel(), e = g.plan.ends[i], sd = window.__advent.world.gondelInfo().seite; return [e.at(-sd * 0.2, 0), e.at(sd * 1.7, 0)]; }, i); await w('setPlayer', q[0].x, q[0].z, Math.atan2(-(q[1].x - q[0].x), -(q[1].z - q[0].z)), 0); await game(0.5); }; await auf(); await poll(async () => (await I()).phase === 'steht', 9000); await auf(); };   // auf dem Mittelsteig, Blick durch die offene Tür
  await w('gondelStart', 0); await flott(8); await poll(async () => { const q = await I(); return q.mode === null && q.trips === 1; }, 70000); await flott(0);   // erste Fahrt: hinüber
  // ---- Zurück zum Gipfel; ab der zweiten Fahrt überspringt X den Rest, Esc nicht ----
  await zur(1); check('Knopf am Turmfuß', /Gipfel/.test(await label()), await label()); await p.keyboard.press('KeyE');
  check('Rückfahrt läuft', await poll(async () => { const q = await I(); return q.phase === 'fahrt' && q.mode === 'sitzt' && q.to === 0; }, 12000)); await game(2);
  await p.keyboard.press('Escape'); await game(0.4); check('Esc lässt die Fahrt weiterlaufen', (await I()).mode === 'sitzt');
  await p.keyboard.press('KeyX'); await game(0.4); const o0 = await me(), q0 = await I(); check('X überspringt die zweite Fahrt: man steht am Gipfel', q0.mode === null && dist(o0, q0.ends[0].out) < 1, JSON.stringify([f1(o0.x), f1(o0.z)]));
  await w('gondelStart', 0); await poll(async () => (await I()).mode === 'sitzt', 8000); await w('gondelStart', 1);
  await flott(8); check('Volle Rückrichtung: von allein bis zum Turmfuß', await poll(async () => { const q = await I(); return q.mode === null && q.phase === 'steht'; }, 70000), JSON.stringify([(await I()).d]));
  await zur(1); await w('gondelStart', 1); check('… und ohne X wieder bis zum Gipfel', await poll(async () => (await I()).mode === null, 70000) && dist(await me(), q0.ends[0].out) < 1.5, JSON.stringify(await me()));
  await flott(0);
  // Wer wartet, tritt mit einer Bewegung zurück
  await W(() => window.__advent.world.gondel().set(60)); await w('setPlayer', st[0].x, st[0].z, 0, 0); await game(0.2); await w('gondelStart', 0); await game(0.3); const warten = (await I()).mode;
  await p.keyboard.down('KeyW'); await sleep(250); await p.keyboard.up('KeyW'); check('Wer auf die Kabine wartet, tritt mit einem Schritt zurück', warten === 'wartet' && (await I()).mode === null, warten);
  await W(() => window.__advent.world.gondel().set(0)); await w('gondelStart', 0); await poll(async () => (await I()).phase === 'fahrt', 9000); await w('setPlayer', 20, 8, 0); await game(0.5);
  const weg = await me(); check('Abbruch von außen (Versetzen) gibt die Fahrt frei', (await I()).mode === null && Math.hypot(weg.x - 20, weg.z - 8) < 2.5, JSON.stringify([f1(weg.x), f1(weg.z)]));

  await ende();
},
async weg(check) {
  const { W, w, shot, game, auto, zeile, wegplan, ende } = await seite(breit, check), plan = await wegplan();
  const steil = await W(() => { const g = window.__advent.world, w = g.schanzenweg().way; let m = 0, at = 0; for (let d = 0; d < w.len - 4; d += 1) { const a = w.at(d), c = w.at(d + 4), k = Math.abs(g.groundAt(a.x, a.z) - g.groundAt(c.x, c.z)) / 4; if (k > m) { m = k; at = d; } } return { m, at }; });
  check('Laternenweg höchstens rund 34 % steil', steil.m <= 0.34, Math.round(steil.m * 100) + ' % bei ' + steil.at + ' m, ' + f1(plan.len) + ' m lang, ' + plan.lamps.length + ' Laternen');
  const quer = await W(() => { const g = window.__advent.world, w = g.schanzenweg().way, R = []; for (let d = 0; d <= w.len; d++) { const q = w.at(d), h = [-2.4, -1.7, 0, 1.7, 2.4].map((o) => g.groundAt(q.x + q.nx * o, q.z + q.nz * o)); R.push([Math.max(Math.abs(h[4] - h[0]) / 4.8, Math.abs(h[3] - h[1]) / 3.4, Math.abs(h[4] - h[2]) / 2.4, Math.abs(h[0] - h[2]) / 2.4), d]); } return R.sort((a, b) => b[0] - a[0]).slice(0, 5); });
  check('Laternenweg quer höchstens 10 % geneigt, fast überall unter 5 %', quer[0][0] <= 0.1 && quer[4][0] <= 0.05, quer.map((q) => (q[0] * 100).toFixed(1) + ' % @' + q[1]).join(' | '));
  const enge = await W(() => { const g = window.__advent.world, w = g.schanzenweg().way, sm = g.smAll(), R = []; for (let d = 6; d <= w.len - 16; d++) { const q = w.at(d); if (sm.some((m) => Math.hypot(m.x - q.x, m.z - q.z) < 6)) continue; const [l, r] = [-1, 1].map((s) => { for (let o = 0; o < 7; o += 0.1) if (g.solidAt(q.x + q.nx * s * o, q.z + q.nz * s * o)) return o; return 7; }); R.push([Math.min(l, r), l + r, d]); } return R.sort((a, b) => a[0] - b[0]).slice(0, 5); });   // Abstand der Hindernisse von der Wegmitte (Belag 1,7 m), abgestellte Schneemobile zählen nicht
  check('Neben dem Weg ist beidseits Platz', enge[0][0] >= 3, enge.map((q) => f1(q[0]) + ' m @' + q[2]).join(' | '));
  await poll(async () => !(await W(() => { const t = window.__advent.world.trainInfo?.(); return t && (t.moving || t.v > 0.1); })), 60000);
  await w('setPlayer', 24, -7.5, Math.atan2(-(plan.P[1][0] - 24), -(plan.P[1][1] + 7.5))); await game(0.3);
  const T = plan.T, tief = (T.x1 - T.x0) / T.y.length, stufen = T.y.map((_, i) => T.x1 - tief * (i + 0.5)), vorn = T.z1 + 1.1, lauf = await auto([...plan.P.filter((q) => q[1] > vorn - 1 || q[0] < 170), [185.6, vorn], [stufen[0], vorn]], { run: true, ziel: 0.8, max: 200 });   // hinauf geht es an beiden Enden der Tribüne
  check('Zu Fuß vom Dorf bis zur Tribüne ohne Hängenbleiben', lauf.why === 'da' && lauf.stall < 2, zeile(lauf));
  for (const [i, x] of stufen.entries()) {
    const r = await auto([[x, vorn], [x, T.z1 - 3.2]], { ziel: 0.6, max: 40 }); await game(0.4); const h = await w('podest'); check('Stufe ' + (i + 1) + ' der Tribüne betretbar', r.why === 'da' && h > 0.05, zeile(r) + ', ' + h.toFixed(2) + ' m über dem Schnee'); if (i === 1) await shot('GO-tribuene');
    const z2 = await auto([[x, vorn]], { ziel: 0.6, max: 20 }); if (z2.why !== 'da') check('Von Stufe ' + (i + 1) + ' wieder hinunter', false, zeile(z2));
  }
  const nb = await w('fogInfo'); await w('setPlayer', 20, 8, 0); await game(0.4); const nd = await w('fogInfo'); check('Weiter Blick an der Tribüne, im Dorf wie immer', nb[1] > 180 && Math.abs(nd[1] - 115) < 25, JSON.stringify([nb.map(f1), nd.map(f1)]));

  await ende();
},
async sprung(check) {
  const { W, w, shot, flott, game, ende } = await seite(breit, check);
  // ---- Jubel: gelungener Sprung mit Autopilot, danach ein Sturz ----
  const springen = (gut) => W((gut) => window.__advent.world.skiJump().setAuto(gut === null ? null : (i) => { const f = i.phase === 'ready' || i.phase === 'inrun' ? (i.h > i.opt ? 1 : -1) * (window.__cs || 1) : 0; const s = i.bal ? Math.max(-1, Math.min(1, -i.bal.x * 4 - i.bal.vx * 1.5)) : 0; return { f, s, press: gut ? (i.phase === 'inrun' && !i.take && i.xr < 1.2) || (i.phase === 'flight' && i.ttc < 0.12 && i.fl?.t > 0.6) : false }; }), gut);
  await flott(4); await springen(true); await w('skiJumpStart'); let jub = 0; const c0 = (await w('schanzeInfo')).cheers;
  await poll(async () => (await w('schanzeInfo')).phase === 'flight', 40000); await flott(0);
  await poll(async () => { const s = await w('schanzeInfo'); jub = Math.max(jub, s.cheering); return s.phase === 'result' || (s.phase === 'outrun' && s.cheering); }, 40000);
  const s1 = await w('schanzeInfo'), r1 = await W(() => window.__advent.world.skiJump().info().result); await sleep(400); await shot('GO-jubel');
  check('Die Zuschauer jubeln bei der Landung', r1?.dist > 20 && s1.cheers === c0 + 1 && jub >= 3, JSON.stringify([r1, s1.cheers, jub]));
  await poll(async () => (await w('schanzeInfo')).phase === 'result', 20000); await w('skiStop'); await springen(false); await flott(6); await game(6);
  await w('skiJumpStart'); await poll(async () => ['result', 'crashed'].includes((await w('schanzeInfo')).phase), 40000); const s2 = await w('schanzeInfo'); check('Bei einem Sturz jubelt niemand', s2.cheers === c0 + 1, JSON.stringify([s2.phase, s2.cheers])); await springen(null); await w('skiStop');

  await ende();
},
async schneemobil(check) {
  const { w, shot, me, game, auto, zeile, wegplan, ende } = await seite(breit, check), plan = await wegplan(), T = plan.T;
  const red = (await w('smAll')).find((m) => !m.blue); await w('setPlayer', red.x + 1.6, red.z - 0.6, 0, -0.3); await game(0.3); await w('enterSnowmobile'); await poll(async () => (await w('smInfo')).on, 6000);
  const P = plan.P, pl = plan.platz, iP = P.findIndex((q) => q[1] < pl.z + 3), h0 = Math.atan2(P[1][0] - P[0][0], P[1][1] - P[0][1]); await w('smTo', P[0][0], P[0][1], h0, 0); await game(0.3);
  const hin = await auto([...P.slice(1, iP + 1), [pl.x + 1.5, pl.z]], { sm: true, ziel: 1.6, v: 9 }); check('Schneemobil fährt den Laternenweg zum Abstellplatz', hin.why === 'da' && hin.stall < 2.5, zeile(hin)); await game(0.5); await shot('GO-abstellplatz');
  check('… und bleibt dabei auf dem Schnee', hin.lift < 0.6, 'höchster Hüpfer ' + f1(hin.lift) + ' m bei ' + JSON.stringify(hin.hop?.map(f1)));
  await w('exitSnowmobile'); await game(1); const ab = await me(); check('Absteigen neben dem Schneemobil', !(await w('smInfo')).on && dist(ab, await w('smInfo')) < 4, JSON.stringify([f1(ab.x), f1(ab.z)]));
  const zuT = await auto([[184.2, pl.z + 1], [184.4, T.z0 - 1.6], [T.x0 + 2.6, T.z0 - 1.4]], { ziel: 0.8, run: true, max: 60 }); check('Vom Abstellplatz zu Fuß zur Tribüne', zuT.why === 'da', zeile(zuT));
  await w('enterSnowmobile'); if (await poll(async () => (await w('smInfo')).on, 4000)) { const rueck = P.slice(0, iP).reverse(); await w('smTo', ...P[iP], Math.atan2(rueck[0][0] - P[iP][0], rueck[0][1] - P[iP][1]), 0); await game(0.3); const r = await auto(rueck, { sm: true, ziel: 3, v: 9 }); check('Schneemobil fährt auch wieder hinunter', r.why === 'da' && r.stall < 2.5, zeile(r) + ', höchster Hüpfer ' + f1(r.lift) + ' m'); }
  else check('Schneemobil fährt auch wieder hinunter', false, 'nicht aufgestiegen');

  await ende();
},
async schanze(check) {   // Treppe, Geländer, Hinweise beim Sprung, Anfeuern, Abstellplatz, Gras
  const { p, W, w, shot, game, auto, zeile, ende } = await seite(breit, check), T = () => W(() => window.__advent.world.skiJump().treppe.info());
  const B = -262.68, A = -263.83, hoch = [[205.6, B]]; for (let i = 0; i < 8; i++) { const west = i % 2 === 0, x = west ? 200.5 : 205.5; hoch.push([x, west ? B : A], [x, i === 7 ? B : west ? A : B]); } hoch.push([203, B], [203, -258.5]);
  await w('setPlayer', 207, -262, Math.PI / 2, 0); await game(0.3); const r1 = await auto(hoch, { ziel: 0.35, max: 60 }), t1 = await T(); check('Treppe hinauf in die Startstube', r1.why === 'da' && t1.oben && Math.abs(await w('podest') - (t1.platY - t1.unten)) < 0.3, zeile(r1)); await shot('GO-treppe-oben');
  await w('setPlayer', 203, -258.5, Math.PI, -0.1); await game(0.4); check('Startknopf auch oben', /Skispringen/.test(await p.locator('#interact').innerText()));
  await w('skiJumpStart'); await game(0.5); await w('skiStop'); await w('setPlayer', 207, -262, Math.PI / 2, 0); await game(0.3); check('Unten steht man wieder am Boden', !(await T()).on && (await w('podest')) < 0.1);
  const rand = await W(() => { const w = window.__advent.world, S = w.solidAt, seen = new Set(['208,-262']), q = [[208, -262]]; let raus = 0; while (q.length) { const [x, z] = q.pop(); if ((x < 195 || x > 217) && z < -243) raus++; for (const [a, b] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5]]) { const k = (x + a) + ',' + (z + b); if (!seen.has(k) && z + b < -236 && !S(x + a, z + b)) { seen.add(k); q.push([x + a, z + b]); } } } return { raus, west: seen.has('197.5,-240'), ost: seen.has('210.5,-240') }; });
  check('Geländer dicht, beide Durchgänge offen', !rand.raus && rand.west && rand.ost, JSON.stringify(rand));
  // Die übrigen Springer pausieren hier (sonst lärmen die Zuschauer nach dem eigenen Sprung für den nächsten weiter)
  await poll(async () => W(() => !window.__advent.world.springer().schau), 40000); await W(() => { window.__advent.world.springer().tick = () => {}; });
  // Sprung: in jeder Phase steht der passende Hinweis, Meldungen warten bis danach, die Zuschauer lärmen
  await W(() => window.__advent.world.skiJump().setAuto((i) => ({ f: Math.max(-1, Math.min(1, (i.opt - i.h) * 6 - 0.17)), s: i.bal ? Math.max(-1, Math.min(1, -i.bal.x * 1.2 - i.bal.vx * 0.3)) : 0, press: (i.phase === 'inrun' && i.xr < 1.1) || (i.phase === 'flight' && (i.ttc < 0.05 || i.grace != null)) })));
  await w('skiJumpStart'); const soll = { ready: /Hocke/, inrun: /Hocke|abspringen|Abgesprungen/, flight: /Balance|halten|anden/, outrun: /Nichts drücken/, result: /Nochmal.*Verlassen/ }, gut = {}; let toast = false, laut = 0;
  await poll(async () => { const s = await W(() => ({ ph: window.__advent.world.skiJump().phase, h: document.querySelector('#sj-hint').innerText.replace(/\s+/g, ' '), t: !document.querySelector('#toast').hidden, l: window.__advent.world.schanzeInfo().laerm })); if (soll[s.ph]) gut[s.ph] = soll[s.ph].test(s.h) && gut[s.ph] !== false; toast ||= s.t; laut = Math.max(laut, s.l); if (s.ph === 'inrun') await W(() => window.__advent.onThing('ski-off', {})); return s.ph === 'result' && s.h.includes('Nochmal'); }, 40000);
  check('Hinweis in jeder Phase', Object.keys(soll).every((k) => gut[k]), JSON.stringify(gut)); check('Keine Meldung über der Sprunganzeige', !toast); check('Zuschauer feuern an', laut > 0.8, f1(laut)); await w('skiStop'); await sleep(300);
  check('Die Meldung kommt danach', await W(() => !document.querySelector('#toast').hidden)); check('Nach dem Sprung ist es still', await poll(async () => (await w('schanzeInfo')).laerm === 0, 5000));
  const mob = await w('smAll'); check('Vier zusätzliche Mobile am Abstellplatz, eines davon das Snowbike', mob.length === 6 && mob.filter((m) => m.extra).length === 4 && mob.filter((m) => m.bike).length === 1);
  const gras = await W(() => { const S = window.__advent.world.schanzenweg(), G = window.__advent.world.groundAt, sc = S.parts()[0].parent, g = sc.children.find((o) => o.isInstancedMesh && o.geometry.attributes.position.count === 144 && o.count > 500), m = g.matrix.clone(), v = g.position.clone(); let max = 0, weg = 0, n = 0; for (let i = 0; i < g.count; i++) { g.getMatrixAt(i, m); const e = m.elements; if (!e[0] && !e[1] && !e[2]) continue; n++; if (S.onWay(e[12], e[14])) weg++; for (let k = 0; k < 6; k++) { v.set(Math.cos(k * 1.047) * 0.085, -0.165, Math.sin(k * 1.047) * 0.085).applyMatrix4(m); max = Math.max(max, v.y - G(v.x, v.z)); } } return { n, max, weg }; });
  check('Kein Grasbüschel schwebt oder wächst auf dem Laternenweg', gras.n > 300 && gras.max < 0.03 && !gras.weg, JSON.stringify(gras));
  await ende();
},
async betrieb(check) {   // Springerlift, Sprungbetrieb, Verlassen mit X, runder Auslauf
  const { p, W, w, shot, flott, game, label, me, ende } = await seite(breit, check), taste = (c) => W((c) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true })); }, c);
  const rund = await W(() => { const S = window.__advent.world.schanzenweg(), i = S.publikum.info(); return { n: i.n, gr: i.gruppen.length, r: i.gruppen.map((g) => Math.hypot(g.x - 203, g.z + 73)) }; });
  check('Rund um den Auslauf stehen Zuschauer', rund.n >= 25 && rund.n <= 40 && rund.gr >= 6 && Math.max(...rund.r) - Math.min(...rund.r) < 2, JSON.stringify([rund.n, rund.gr, rund.r.map(f1)]));
  // Schanze: hängt nicht an der Gruppe des Skihangs, die weit westlich endet
  const frei = await W(() => { const J = window.__advent.world.schanzenweg().parts()[0].parent; let o = window.__advent.world.springer().parts[0]; while (o.parent && o.parent !== J) o = o.parent; return o.parent === J; }); check('Springer hängen direkt an der Szene', frei);
  // Lift: mit E einsteigen, oben von selbst aussteigen
  await w('setPlayer', 213.6, -89.6, -Math.PI / 2, 0); await game(0.4); check('Knopf am Springerlift', /Springerlift/.test(await label()), await label());
  await taste('KeyE'); const sitzt = await poll(async () => (await W(() => window.__advent.world.springerlift().info().mode)) === 'sitzt', 15000); check('Der nächste freie Sessel nimmt den Spieler mit', sitzt);
  await game(10); await shot('GO-springerlift'); await flott(4); const oben = await poll(async () => (await W(() => window.__advent.world.springerlift().info().mode)) === null, 90000); await flott(0); const q = await me();
  check('Oben steigt man am Turmfuß aus', oben && Math.hypot(q.x - 214, q.z + 233.5) < 3, JSON.stringify([f1(q.x), f1(q.z)]));
  // Talwärts: am hinteren Deckende einsteigen, unten neben der Bande aussteigen; Esc ohne Wirkung, X überspringt (zweite Fahrt)
  const mode = () => W(() => window.__advent.world.springerlift().info().mode), ab = async () => { await w('setPlayer', 213.4, -233.9, -1.07, 0); await game(0.4); const l = await label(); await taste('KeyE'); return l; };
  const l1 = await ab(); check('Knopf an der Bergstation', /Hinunter/.test(l1), l1); await game(0.3); await taste('KeyX'); await game(0.3); check('X bricht das Warten ab', (await mode()) === null);
  await ab(); check('Sessel talwärts', await poll(async () => (await mode()) === 'sitzt', 15000)); await taste('Escape'); await game(4); const t1 = await me(); check('Esc ohne Wirkung, Fahrt auf dem Talstrang, Blick ins Tal', (await mode()) === 'sitzt' && Math.abs(t1.x - 217.4) < 0.3 && Math.cos(t1.yaw) < -0.9, JSON.stringify(t1)); await shot('GO-springerlift-ab');
  await taste('KeyX'); await game(0.3); const u = await me(); check('X überspringt: unten außerhalb der Bande', (await mode()) === null && Math.hypot(u.x - 218.7, u.z + 93.4) < 0.6, JSON.stringify([f1(u.x), f1(u.z)]));
  // Sprungbetrieb: zehn Minuten im Voraus gerechnet
  await w('setPlayer', 189.5, -88, 0, 0); await game(0.5);
  const S = await W(() => { const w = window.__advent.world, S = w.springer(), L = w.springerlift(), n0 = S.info().n, weit = [], alt = {}; let auf = 0, paar = 99; S.wach();
    for (let t = 0; t < 600; t += 0.02) { L.tick(0.02, true); S.tick(0.02); let b = 0; for (const n of S.leute) { if (['anlauf', 'flug', 'auslauf'].includes(n.state)) b++; if (alt[n.name] === 'flug' && n.state !== 'flug') weit.push(n.dist); alt[n.name] = n.state; for (const m of S.leute) if (m.i > n.i) paar = Math.min(paar, Math.hypot(n.x - m.x, n.y - m.y, n.z - m.z)); } auf = Math.max(auf, b); }
    return { n: S.info().n - n0, auf, paar, min: Math.min(...weit), max: Math.max(...weit), alle: S.leute.every((n) => n.spruenge > 0) }; });
  check('Sprungbetrieb: alle springen, immer nur einer auf der Bahn, keiner läuft in den anderen', S.n >= 12 && S.auf === 1 && S.paar > 0.9 && S.min > 40 && S.max < 95 && S.alle, JSON.stringify(S));
  // Vorrang und Verlassen: Esc lässt den Sprung weiterlaufen, X beendet ihn
  const n1 = await W(() => window.__advent.world.springer().info().n); await w('skiJumpStart'); await game(1); await taste('Escape'); await game(0.5); const nachEsc = await W(() => window.__advent.world.skiJump().phase);
  check('Esc beendet den Sprung nicht', nachEsc !== 'off', nachEsc); check('X steht am Knopf', /X/.test(await p.locator('#sj-exit').getAttribute('title'))); await game(12);
  check('Solange der Spieler springt, startet niemand', (await W(() => window.__advent.world.springer().info().n)) === n1);
  await taste('KeyX'); await game(0.3); check('X verlässt den Sprung', (await W(() => window.__advent.world.skiJump().phase)) === 'off');
  await ende();
},
async handy(check) {
  const { p, W, w, I, flott, ende } = await seite({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }, check);
  await w('gondelStart', 0); await poll(async () => (await w('gondelInfo')).mode === 'sitzt', 9000); const x1 = await W(() => { const e = document.querySelector('#sk-exit'); return !!(e && e.offsetParent); });
  await W(() => window.__advent.world.gondel().set(40)); await sleep(500); await p.screenshot({ path: path.join(shots, 'GO-handy.png') });
  await flott(8); await poll(async () => (await w('gondelInfo')).mode === null, 70000); await flott(0); await w('gondelStart', 1); await poll(async () => (await w('gondelInfo')).phase === 'fahrt', 9000);
  const x2 = await W(() => { const e = document.querySelector('#sk-exit'); return !!(e && e.offsetParent); }); if (x2) await p.tap('#sk-exit'); await sleep(500);
  check('Handy: ✕ erscheint ab der zweiten Fahrt und überspringt sie', !x1 && x2 && (await w('gondelInfo')).mode === null, JSON.stringify([x1, x2]));
  await ende();
},
};
try {
  const offen = [...namen]; const arbeiter = async () => {
    while (offen.length) {
      const n = offen.shift(), t0 = Date.now(), log = [], check = (name, ok, x = '') => { log.push((ok ? 'PASS ' : 'FAIL ') + name + ' ' + x); if (!ok) fails++; };
      try { await TEILE[n](check); } catch (e) { check('Teil ' + n + ' läuft durch', false, String(e.message).split('\n')[0]); }
      console.log('--- ' + n + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)\n' + log.join('\n'));
    }
  }; await Promise.all([1, 2, 3].map(arbeiter));
} finally { await b.close(); srv.kill(); }
console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen` : '\nAlles bestanden'); process.exit(fails ? 1 : 0);
