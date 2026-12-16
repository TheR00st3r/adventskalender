// Lebendigeres Dorf: Café, Buchhandlung, Marktstände, Schneefüchse, Skiloipe – Standorte frei, Knöpfe reagieren, Loipe führt an allem vorbei
//   node tests/village.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3969, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-vil-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage(), errs = [], warns = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Kein Platz|Bildfehler|Modell nicht/.test(m.text())) warns.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.villageInfo());
  const i = await info();
  console.log(JSON.stringify({ cafe: i.cafe, bookshop: i.bookshop, stalls: i.stalls, loop: i.loop && i.loop.len.toFixed(0) + ' m' }));
  check('Café, Buchhandlung und drei Stände haben einen Platz', !!i.cafe && !!i.bookshop && i.stalls.length === 3, warns.join(' | '));
  const bad = await W(() => { const w = window.__advent.world, v = w.villageInfo(), f = w.features; const out = [];
    const all = [v.cafe, v.bookshop, ...v.stalls]; for (const s of all) { if (!s) continue; if (w.onPath(s.x, s.z, 0.6)) out.push('Weg ' + s.x.toFixed(1)); for (let n = 1; n <= 24; n++) { const h = w.houseInfo(n); if (Math.hypot(h.x - s.x, h.z - s.z) < 4) out.push('Haus ' + n); } for (const t of w.treeSpots()) if (Math.hypot(t.x - s.x, t.z - s.z) < t.r + 1.2) out.push('Baum'); }
    return out; });
  check('Bauten stehen frei (kein Weg, Haus oder Baum)', !bad.length, bad.join(', '));
  const lp = await W(() => { const w = window.__advent.world, L = w.villageInfo().loop; if (!L) return null; let house = 99, step = 0; L.pts.forEach(([x, z], k) => { for (let n = 1; n <= 24; n++) { const h = w.houseInfo(n); house = Math.min(house, Math.hypot(h.x - x, h.z - z)); } const q = L.pts[(k + 1) % L.pts.length]; step = Math.max(step, Math.hypot(q[0] - x, q[1] - z)); });
    const a = L.pts.map(([x, z]) => Math.atan2(z, x)); let turn = 0; a.forEach((v, k) => { const d = a[(k + 1) % a.length] - v; turn += Math.atan2(Math.sin(d), Math.cos(d)); }); return { len: L.len, house, step, turns: turn / 6.283, trees: L.pts.filter(([x, z]) => w.treeSpots().some((t) => Math.hypot(t.x - x, t.z - z) < t.r)).length }; });
  check('Loipe: geschlossene Runde einmal ums Dorf', !!lp && Math.abs(Math.abs(lp.turns) - 1) < 0.01 && lp.len > 180 && lp.step < 2.2, JSON.stringify(lp));
  check('Loipe: hält Abstand zu Häusern, führt (fast) durch keinen Baum', !!lp && lp.house > 3 && lp.trees <= 3, JSON.stringify(lp));
  { let sharp = 0; const P = i.loop.pts, n = P.length; for (let k = 0; k < n; k++) { const a = P[(k - 4 + n) % n], c = P[k], d = P[(k + 4) % n], u = [c[0] - a[0], c[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]]; sharp = Math.max(sharp, Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI); }
    check('Loipe: keine spitzen Kehren', sharp < 75, sharp.toFixed(0) + '°'); }
  { const m = i.market, near = m && i.stalls.map((s) => Math.hypot(s.x - m.x, s.z - m.z));
    check('Weihnachtsmarkt: Stände rund um die Marktmitte, mit zwei Bögen und Stehtischen', !!m && near.every((d) => Math.abs(d - 4.75) < 0.15) && m.arches.length === 2 && m.tables.length === 2, JSON.stringify(near && near.map((d) => d.toFixed(1)))); }
  const d0 = (await info()).dist; await W(() => window.__advent.world.setPlayer(0, 12, 0)); await sleep(2500);
  check('Skilangläufer sind unterwegs', (await info()).dist > d0 + 1);
  const look = async (x, z, tx, tz, name, pitch = 0) => { await W(([x, z, yaw, pitch]) => window.__advent.world.setPlayer(x, z, yaw, pitch), [x, z, Math.atan2(-(tx - x), -(tz - z)), pitch]); await sleep(900); await p.screenshot({ path: path.join(shots, name + '.png') }); };
  const label = () => W(() => { const e = document.getElementById('interact'); return e.hidden ? '' : e.textContent; });
  const front = (s, d) => { const L = Math.hypot(s.x, s.z); return [s.x - s.x / L * d, s.z - s.z / L * d]; };
  for (const [name, s, re] of [['cafe', i.cafe, /Café/], ['buch', i.bookshop, /Buchhandlung/]]) { if (!s) continue;
    await look(...front(s, 7.5), s.x, s.z, 'DORF-' + name, 0.06);
    await look(s.door.x, s.door.z, s.x, s.z, 'DORF-' + name + '-tuer'); const l = await label(); await p.keyboard.press('KeyE'); await sleep(500);
    if (name === 'buch') { await p.waitForFunction(() => window.__advent.world.booksInfo().inside, null, { timeout: 30000 }).catch(() => {}); check('buch: Tür führt hinein', re.test(l) && (await W(() => window.__advent.world.booksInfo())).inside, l); await W(() => window.__advent.world.booksExit(true)); continue; }   // Innenraum: tests/bookshop.mjs
    if (name === 'cafe') { await p.waitForFunction(() => window.__advent.world.cafeInfo().inside, null, { timeout: 60000 }).catch(() => {}); check('cafe: Tür führt hinein', re.test(l) && (await W(() => window.__advent.world.cafeInfo())).inside, l); await W(() => window.__advent.world.cafeExit(true)); continue; }   // Innenraum: tests/cafe.mjs
    check(name + ': Knopf an der Tür reagiert', re.test(l) && !(await p.locator('#toast').isHidden()), l); }
  for (const s of i.stalls) { await look(...front(s, 4), s.x, s.z, 'DORF-stand-' + s.id); await look(s.front.x, s.front.z, s.x, s.z, 'DORF-stand-' + s.id + '-nah'); const l = await label(); await p.keyboard.press('KeyE'); await sleep(300); check('Stand ' + s.id + ': Knopf reagiert', l.length > 3, l); }
  { const f = (await info()).foxes[0]; await look(f.x + 1.6, f.z + 0.6, f.x, f.z, 'DORF-fuchs', -0.4); const g = (await info()).foxes[0]; await W(([x, z]) => window.__advent.world.setPlayer(x + 1.2, z + 0.3, Math.atan2(1.2, 0.3), -0.45), [g.x, g.z]); await sleep(500);
    const l = await label(); await p.keyboard.press('KeyE'); await sleep(500); await p.screenshot({ path: path.join(shots, 'DORF-fuchs-gestreichelt.png') }); const after = (await info()).foxes; check('Schneefuchs streicheln', /fuchs/i.test(l) && after.some((x) => x.pets >= 1), l + ' ' + JSON.stringify(after) + ' ' + await label() + ' | ' + await W(() => document.getElementById('toast')?.textContent)); }
  // Antippen, Glöckchen
  { const f = (await info()).foxes[0]; await look(f.x + 2.6, f.z + 1.0, f.x, f.z, 'DORF-fuchs-tipp', -0.42); const n0 = (await info()).foxes.reduce((a, x) => a + x.pets, 0); for (let k = 0; k < 3; k++) { const g = (await info()).foxes[0]; await W(([x, z, tx, tz]) => window.__advent.world.setPlayer(x, z, Math.atan2(-(tx - x), -(tz - z)), -0.45), [f.x + 2.6, f.z + 1.0, g.x, g.z]); await sleep(350); await p.mouse.click(550, 385); await sleep(250); if ((await info()).foxes.reduce((a, x) => a + x.pets, 0) > n0) break; } await sleep(500);
    const n1 = (await info()).foxes.reduce((a, x) => a + x.pets, 0); check('Fuchs antippen streichelt ihn', n1 === n0 + 1, n0 + ' -> ' + n1); await p.screenshot({ path: path.join(shots, 'DORF-fuchs-tipp.png') }); }
  { const q = (await info()).squirrels[0]; const u = Math.hypot(q.x, q.z), ux = -q.x / u, uz = -q.z / u; await look(q.x + ux * 6, q.z + uz * 6, q.x, q.z, 'DORF-hoernchen', -0.2); const g = (await info()).squirrels[0]; await W(([x, z]) => window.__advent.world.setPlayer(x - x / Math.hypot(x, z) * 1.5, z - z / Math.hypot(x, z) * 1.5, Math.atan2(-x, -z), -0.6), [g.x, g.z]); await sleep(500);
    const l = await label(); await p.keyboard.press('KeyE'); await W(() => window.__advent.world.villageStep(1.6)); await sleep(150); await p.screenshot({ path: path.join(shots, 'DORF-hoernchen-frisst.png') }); await W(() => window.__advent.world.villageStep(4)); await sleep(300);
    const after = (await info()).squirrels; check('Eichhörnchen füttern', /Eichhörnchen füttern/.test(l) && after.some((x) => x.fed >= 1), l + ' ' + JSON.stringify(after)); }
  { await W(() => window.__advent.world.villageStep(40)); const j = await info(); check('Eichhörnchen bleiben auf freiem Gelände', j.squirrels.length === 4 && j.squirrels.every((q) => q.walkable), JSON.stringify(j.squirrels.map((q) => [q.x.toFixed(0), q.z.toFixed(0), q.walkable]))); }
  { const f = (await info()).foxes[1]; await W(([x, z]) => { localStorage.setItem('bell', JSON.stringify({ got: '2026-12-24', rings: 0 })); window.__advent.world.setPlayer(x + 9, z, 1.57); }, [f.x, f.z]); }
  await p.reload(); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1500); await W(() => document.getElementById('admin')?.remove());
  { const f = (await info()).foxes[1]; await W(([x, z]) => window.__advent.world.setPlayer(x * 0.85, z * 0.85, Math.atan2(-x * 0.15, -z * 0.15)), [f.x, f.z]); await sleep(400);
    const dist = async () => { const g = (await info()).foxes[1], q = await W(() => window.__advent.world.getPlayer()); return Math.hypot(g.x - q.x, g.z - q.z); };
    const d0 = await dist(); await W(() => window.__advent.world.ringBell()); await W(() => window.__advent.world.villageStep(10)); const d1 = await dist(); await sleep(300); await p.screenshot({ path: path.join(shots, 'DORF-fuchs-gloeckchen.png') });
    check('Glöckchen lockt den Fuchs herbei', d1 < Math.max(3, d0 - 1.5), d0.toFixed(1) + ' -> ' + d1.toFixed(1)); }
  await W(() => window.__advent.world.villageStep(60)); { const j = await info(); check('Füchse bleiben auf freiem Gelände', j.foxes.length === 3 && j.foxes.every((f) => f.walkable), JSON.stringify(j.foxes.map((f) => [f.x.toFixed(0), f.z.toFixed(0), f.walkable]))); }
  { const s = (await info()).skiers; await look(s[0].x * 0.82, s[0].z * 0.82, s[1].x, s[1].z, 'DORF-ski', -0.08); }
  await W(() => { const w = window.__advent.world; w.setMode('orbit'); w.controls.target.set(0, 0, 0); w.lookAtPoint(0.1, 0.1, 70, 75); }); await sleep(1500); await p.screenshot({ path: path.join(shots, 'DORF-uebersicht.png') });
  // Am Café-Tisch sitzen
  { const press = async () => { await p.keyboard.press('KeyE'); await sleep(500); };
    await W(() => window.__advent.world.setMode('walk')); const s = (await info()).seat; await look(s.out.x, s.out.z, s.x, s.z, 'DORF-cafe-platz', -0.3);
    const l = await label(); await press(); check('Café: hinsetzen', /Tisch setzen/.test(l) && (await info()).seat.on, l); await p.screenshot({ path: path.join(shots, 'DORF-cafe-sitzt.png') });
    const l2 = await label(); await press(); check('Café: einen Schluck trinken', /Schluck/.test(l2) && (await info()).seat.sips === 1, l2);
    await p.keyboard.down('KeyW'); await sleep(600); await p.keyboard.up('KeyW'); check('Café: loslaufen steht auf', !(await info()).seat.on); }
  // Lebende Krippe: wächst vom leeren Stall bis zum Kind an Heiligabend
  { const at = async (d) => { await W((d) => window.__advent.world.setDay(d), d); return (await info()).crib; };
    const shut = await at('2026-11-30'); check('Krippe: vor dem Dezember nur das Schild', !!shut && !shut.visible);
    const d1 = await at('2026-12-01'); check('Krippe am 1.12.: leerer Stall', d1.visible && !d1.parts.length && !d1.animals.length, d1.parts.join());
    const d4 = await at('2026-12-04'); check('Krippe am 4.12.: mit Futterkrippe', d4.parts.join() === 'manger', d4.parts.join());
    const d15 = await at('2026-12-15'); check('Krippe am 15.12.: Tiere und Hirten, noch ohne Josef und Maria', d15.animals.length === 5 && d15.parts.includes('s2') && !d15.parts.includes('josef'), d15.parts.join());
    const d23 = await at('2026-12-23'); check('Krippe am 23.12.: alles außer dem Kind', d23.parts.length === 11 && !d23.born, d23.parts.join());
    { const L = (x, z) => [d23.x + x * Math.cos(d23.rot) + z * Math.sin(d23.rot), d23.z - x * Math.sin(d23.rot) + z * Math.cos(d23.rot)];
      for (const [d, name] of [['2026-12-04', '04'], ['2026-12-15', '15'], ['2026-12-23', '23']]) { await at(d); await look(...L(0.4, 5.2), ...L(0, -0.5), 'DORF-krippe-' + name, 0.02); }
      await look(...L(0, 1.9), ...L(0, -0.5), 'DORF-krippe-vorher', -0.2); const seen = []; for (let k = 0; k < 4; k++) { await p.keyboard.press('KeyE'); await sleep(250); seen.push(await W(() => document.getElementById('toast').textContent)); }
      check('Krippe vor Heiligabend: Geschichte endet vor der Geburt', !seen.some((s) => /Sohn|Heiland/.test(s)) && /Heiligabend/.test(seen[3]), seen[3]); }
    const c = await at('2026-12-24'); check('Krippe am 24.12.: das Kind ist da (mit Modellen)', c.born && c.parts.length === 12 && c.models.length === 9, c.parts.join());
    const L = (x, z) => [c.x + x * Math.cos(c.rot) + z * Math.sin(c.rot), c.z - x * Math.sin(c.rot) + z * Math.cos(c.rot)];
    await look(...L(0.4, 5.2), ...L(0, -0.5), 'DORF-krippe', 0.02);
    await look(...L(0, 1.9), ...L(0, -0.5), 'DORF-krippe-nah', -0.2); const l = await label(); await p.keyboard.press('KeyE'); await sleep(400);
    check('Krippe: Weihnachtsgeschichte', /Weihnachtsgeschichte/.test(l) && (await info()).crib.story.n === 1 && /1\/8/.test(await W(() => document.getElementById('toast').textContent)), l);
    for (const [kind, at, to] of [['ox', [1.65, 0.75], [1.65, -1.2]], ['donkey', [-1.6, 0.75], [-1.45, -1.2]], ['sheep', [-1.75, 2.4], [-2, 1.55]]]) { await look(...L(...at), ...L(...to), 'DORF-krippe-' + kind, -0.2); const lb = await label(); await p.keyboard.press('KeyE'); await sleep(350);
      check('Krippe: ' + kind + ' streicheln', /streicheln/.test(lb) && (await info()).crib.animals.some((a) => a.kind === kind && a.pets > 0), lb); } }
  // Wege: durch die Marktbögen und über den Laternenweg zur Krippe, Dorfwegweiser auf dem Platz
  { await W(() => window.__advent.world.setMode('walk'));
    const stays = async (x, z) => { await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [x, z]); await sleep(350); const q = await W(() => window.__advent.world.getPlayer()); return Math.hypot(q.x - x, q.z - z); };
    const m = (await info()).market, through = []; for (const a of m.arches) through.push(await stays(a.x, a.z));
    check('Weihnachtsmarkt: Bögen sind begehbar', through.every((d) => d < 0.1), through.map((d) => d.toFixed(2)).join());
    const doorD = await W(() => { const w = window.__advent.world; let m = 99, who = 0; for (const a of w.villageInfo().market.arches) for (const p of a.posts) for (let n = 1; n <= 24; n++) { const h = w.houseInfo(n), L = Math.hypot(h.x, h.z), d = Math.hypot(h.x - h.x / L * 2 - p.x, h.z - h.z / L * 2 - p.z); if (d < m) { m = d; who = n; } } return [m, who]; });
    check('Weihnachtsmarkt: kein Bogenpfosten steht vor einem Türchen', doorD[0] > 1.8, 'Türchen ' + doorD[1] + ': ' + doorD[0].toFixed(2) + ' m');
    const way = (await info()).cribWay, c = way.pts, rest = [];
    await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [c[0].x, c[0].z]);
    for (let k = 1; k < c.length; k++) { let d = 99; for (let n = 0; n < 30; n++) { const q = await W(() => window.__advent.world.getPlayer()); d = Math.hypot(c[k].x - q.x, c[k].z - q.z); if (d < 0.7) break; await W(([tx, tz]) => { const w = window.__advent.world, q = w.getPlayer(); w.setPlayer(q.x, q.z, Math.atan2(-(tx - q.x), -(tz - q.z))); }, [c[k].x, c[k].z]); await p.keyboard.down('KeyW'); await sleep(Math.min(350, d * 180)); await p.keyboard.up('KeyW'); } rest.push(d); }
    check('Krippenweg: zu Fuß vom Platz bis vor den Stall', way.visible && rest.every((d) => d < 0.9), rest.map((d) => d.toFixed(2)).join());
    const lampD = await W(() => { const w = window.__advent.world, c = w.villageInfo().cribWay.pts; let m = 99; for (const L of w.features.lamps) for (let i = 0; i + 1 < c.length; i++) { const a = c[i], b = c[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((L.x - a.x) * dx + (L.z - a.z) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(a.x + dx * t - L.x, a.z + dz * t - L.z)); } return m; });
    check('Krippenweg: keine Straßenlaterne mitten im Weg', lampD > 0.9, lampD.toFixed(2));
    const boards = async (d) => { await W((d) => window.__advent.world.setDay(d), d); const j = await info(); return { names: j.ways.boards, way: j.cribWay.visible }; };
    const nov = await boards('2026-11-30'), eve = await boards('2026-12-24');
    check('Dorfwegweiser: zeigt nur offene Orte, Krippenweg erst mit der Krippe', !nov.names.includes('Krippe') && !nov.way && nov.names.includes('Weihnachtsmarkt') && eve.way && nov.names.includes('Unser Häuschen') && eve.names.length === 10 && eve.names.includes('Weihnachtsladen'), nov.names.join() + ' | ' + eve.names.join());
    const posts = (await info()).ways.posts; check('Dorfwegweiser: drei Pfosten mit höchstens vier Schildern', posts.length === 3 && posts.every((p) => p.boards.length >= 1 && p.boards.length <= 4), posts.map((p) => p.boards.join('+')).join(' | '));
    for (const [i, p] of posts.entries()) { const r = Math.hypot(p.x, p.z); await look(p.x - p.x / r * 2.6, p.z - p.z / r * 2.6, p.x, p.z, 'DORF-pfosten' + i, 0.05); }
    const s = (await info()).ways; check('Dorfwegweiser: steht abseits vom großen Baum', Math.hypot(s.x, s.z) > 9.8, Math.hypot(s.x, s.z).toFixed(1)); await look(s.x * 0.4, s.z * 0.4 + 3, s.x, s.z, 'DORF-wegweiser', 0.12);
    const q = [s.x - s.x / Math.hypot(s.x, s.z) * 1.3, s.z - s.z / Math.hypot(s.x, s.z) * 1.3]; await look(q[0], q[1], s.x, s.z, 'DORF-wegweiser-nah', 0.3); const l = await label(); await W(() => { const e = document.getElementById('toast'); window.__toasts = []; new MutationObserver(() => window.__toasts.push(e.textContent)).observe(e, { childList: true, characterData: true, subtree: true }); });   // andere Meldungen (Sternschnuppe) dürfen dazwischenfunken
    await p.keyboard.press('KeyE'); await sleep(400); const t = await W(() => window.__toasts.join(' / '));
    check('Dorfwegweiser lesen: Orte mit Entfernung', /Dorfwegweiser/.test(l) && /Weihnachtsmarkt \d+ m/.test(t), l + ' | ' + t);
    const mk = (await info()).market, a = Math.atan2(mk.z, mk.x); await look(Math.cos(a + 0.72) * 17, Math.sin(a + 0.72) * 17, Math.cos(a + 0.2) * 17, Math.sin(a + 0.2) * 17, 'DORF-markt', 0.02); }
  { const f = (await info()).fire, bn = f.benches[0], fx = f.benches.reduce((s, q) => s + q.x, 0) / 3, fz = f.benches.reduce((s, q) => s + q.z, 0) / 3, L = Math.hypot(bn.x - fx, bn.z - fz);
    await look(bn.x + (bn.x - fx) / L * 0.8, bn.z + (bn.z - fz) / L * 0.8, fx, fz, 'DORF-feuer', -0.2); const l = await label(); await p.keyboard.press('KeyE'); await sleep(900);
    check('Lagerfeuer: hinsetzen', /Lagerfeuer/.test(l) && (await info()).fire.on, l);
    await p.keyboard.press('KeyE'); await sleep(500); await p.screenshot({ path: path.join(shots, 'DORF-feuer-sitzen.png') }); check('Lagerfeuer: Hände wärmen', (await info()).fire.warms === 1);
    await p.keyboard.down('KeyS'); await sleep(900); await p.keyboard.up('KeyS'); await sleep(300); check('Lagerfeuer: loslaufen steht auf', !(await info()).fire.on); }
  // Sammelheft
  { await p.keyboard.press('KeyJ'); await sleep(500); const t = await W(() => document.getElementById('modal-body').textContent), got = await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')));
    check('Sammelheft: Sticker gesammelt und angezeigt', ['fox', 'cafesit', 'ox', 'donkey', 'sheep'].every((k) => got.includes(k)) && /Stickern gesammelt/.test(t), got.join()); await p.screenshot({ path: path.join(shots, 'DORF-sammelheft.png') }); await p.locator('#modal-close').click(); }
  check('Keine Skriptfehler', errs.length === 0 && !warns.length, errs.concat(warns).join(' | '));
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
