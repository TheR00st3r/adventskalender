// Sprungschanze (skisprung.js, schanzenanlage.js): Schrägaufzug und Turmaufzug, Sprünge mit einem Bot (Weiten, Stürze), Tafel und Zuschauer, Auslauf,
// freie Sicht (keine Fernberge im Hang), Leistung, Anzeige am Handy
//   node tests/skisprung.mjs        (Screenshots SJ-* landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3982, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-sprung-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-20"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v));
const open = async (b, opt) => {
  const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1200);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });
  const W = (fn, a) => p.evaluate(fn, a);
  return { p, errs, W, shot: (n) => p.screenshot({ path: path.join(shots, 'SJ-' + n + '.png'), timeout: 60000 }), sim: (s) => W((s) => { window.__advent.world.skiSim(s); }, s),
    st: () => W(() => { const w = window.__advent.world, j = w.skiJump(), i = w.skiInfo(), g = w.getPlayer(); return { phase: j.phase, state: i.state, x: g.x, z: g.z, tafel: j.anlage.tafel, mood: j.anlage.mood.kind, cam: j.riding ? w.camera?.position?.y : null }; }),
    label: async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '' };
};
// Bot: hält Hocke und Balance, springt take Meter vor der Kante, landet land Sekunden vor dem Boden
const setBot = (o) => { const w = window.__advent.world, j = w.skiJump(); if (j.phase !== 'ready') { if (j.on) j.start(); else w.skiJumpStart(); }
  j.setAuto((i) => { const a = {}, c = (v) => Math.max(-1, Math.min(1, v)); if (i.phase === 'ready' || i.phase === 'inrun') { a.f = o.hocke === false ? 0 : c((10 * (i.opt - i.h) - 0.3) / 1.7); if (i.phase === 'inrun' && !i.take && i.xr < o.take) a.press = true; }
    if (i.phase === 'flight') { a.s = o.bal ? c(-(3 * i.bal.x + 1.2 * i.bal.vx)) : 0; if (i.ttc < o.land) a.press = true; } return a; }); };
const until = async (g, phases, max = 25) => { for (let t = 0; t < max; t += 0.25) { const s = await g.st(); if (phases.includes(s.phase)) return s; await g.sim(0.25); } return g.st(); };

const b = await chromium.launch({ args: GL });
const desktop = async () => {
  const g = await open(b, { viewport: { width: 1100, height: 700 } }), { p, W, shot, sim, st, label } = g;
  const prot = []; p.on('console', (m) => m.text().startsWith('[Skisprung]') && prot.push(m.text()));
  const stops = await W(() => window.__advent.world.skiJump().anlage.stops), at = (q, tx, tz) => W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw, 0), [q.x, q.z, Math.atan2(q.x - tx, q.z - tz)]);

  // ---- keine Fernberge in Hang, Auslauf und Fußweg; Auslauf fast eben ----
  const berge = await W(() => { const w = window.__advent.world, m0 = w.skiJump().group; let sc = m0, m = null; while (sc.parent) sc = sc.parent; sc.traverse((o) => { if (o.isMesh && o.userData.noAO && o.material.isMeshBasicMaterial && !o.material.fog && o.geometry.attributes.position.count > 5000) m = o; });
    if (!m) return null; const P = m.geometry.attributes.position, poly = [[88, 24], [102, -18], [146, -62], [176, -72], [176, -272], [232, -272], [232, -72], [206, -50], [160, -36], [128, 10], [106, 40]]; let n = 0;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); let ins = false; for (let a = 0, c = poly.length - 1; a < poly.length; c = a++) { const [ax, az] = poly[c], [bx, bz] = poly[a]; if ((bz > z) !== (az > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) ins = !ins; } if (ins && P.getY(i) > w.heightAt(x, z)) n++; } return n; });
  check('Keine Fernberge im Gebiet der Schanze', berge === 0, 'Punkte: ' + berge);
  const eben = await W(() => { const y = window.__advent.world.skiJump().jp.yAt; return (y(24) - y(6)) / 18; }); check('Auslauf ist fast eben', eben < 0.08, (eben * 100).toFixed(1) + ' %');

  // ---- Schrägaufzug hinauf ----
  await at(stops.tal, stops.tal.x + 4, stops.tal.z); await sleep(500); const l1 = await label(); check('Unten: Knopf für den Schrägaufzug', /Schrägaufzug zur Schanze/.test(l1), l1.replace(/\s+/g, ' '));
  await shot('tal'); await p.keyboard.press('KeyE'); await sleep(200); check('Einsteigen startet die Fahrt', (await st()).phase === 'schraeg'); await sim(8); await sleep(250); await shot('schraegaufzug');
  { const z = await st(); check('Unterwegs auf halber Strecke', z.phase === 'schraeg' && z.z < -140 && z.z > -230, J(z)); }
  let s = await until(g, ['off'], 14); check('Oben ausgestiegen, am Turm', s.state === 'off' && Math.hypot(s.x - stops.berg.x, s.z - stops.berg.z) < 1.5, J(s));

  // ---- zu Fuß zum Turm, mit dem Aufzug hinauf zum Start ----
  await p.keyboard.down('KeyW'); let l2 = ''; for (let i = 0; i < 40 && !/Skispringen/.test(l2); i++) { await sleep(250); l2 = await label(); } await p.keyboard.up('KeyW'); check('Geradeaus zum Turm: Knopf fürs Skispringen', /Skispringen/.test(l2), l2.replace(/\s+/g, ' '));
  await shot('turm'); await p.keyboard.press('KeyE'); await sleep(200); check('Turmaufzug fährt', (await st()).phase === 'turm'); await sim(4); await sleep(250); await shot('turmaufzug');
  s = await until(g, ['ready'], 12); check('Oben am Startbalken', s.phase === 'ready' && s.tafel.startsWith('Du!'), J(s)); await sleep(250); await shot('start');

  // ---- Sprung: Publikum fiebert mit, Tafel zeigt die Weite ----
  await W(setBot, { take: 1, bal: true, land: 0.05 }); s = await until(g, ['flight', 'flare']); await sim(1); await sleep(200); s = await st(); check('Im Flug: Zieeeh!', s.mood === 'spannung' && s.tafel.startsWith('Zieeeh!'), J(s)); await shot('flug');
  s = await until(g, ['outrun']); await sim(0.6); await sleep(200); s = await st(); check('Landung: Jubel, Weite auf der Tafel', s.mood === 'jubel' && /^8\d,\d m/.test(s.tafel), J(s)); await shot('landung');
  s = await until(g, ['result']); check('Auslauf endet in der Arena vor der Bande', s.z < -82 && s.z > -92 && Math.abs(s.x - 203) < 1, J(s));
  { const q = await W(() => window.__advent.world.skiJump().tp.turn), M = await import('../public/js/skisprung.js'), T = [[22, 60], [24, 50], [26, 38]].map(([vh, x]) => { const o = M.auslauf0(x, vh); let t = 0; while (o.vh >= 0.25 && t < 20) { M.auslaufStep(o, 1 / 60, -7.5); t += 1 / 60; } return +t.toFixed(1); });
    check('Auslauf: am Ende stehen die Ski quer', Math.abs(q - M.QUER) < 0.02, q); check('Auslauf dauert höchstens 5 s', Math.max(...T) < 5 && Math.min(...T) > 2.5, T + ' s'); }
  await sleep(300); await shot('ergebnis');
  const wort = () => W(() => { const w = window.__advent.world, j = w.skiJump(), e = document.getElementById('sj-msg'); for (let k = 0; k < 900 && j.phase !== 'flight' && j.phase !== 'crash'; k++) w.skiSim(0.05); const a = e.innerText; let t = 0; while (e.innerText === a && a && t < 3) { w.skiSim(0.05); t += 0.05; } return [a, t, e.innerText]; }), worte = [];   // Urteil zum Absprung: steht knapp 1 s in der Bildmitte
  const jump = async (o) => { await W(setBot, o); if (!(o.take < 0)) worte.push(await wort()); else await until(g, ['inrun', 'flight']); await until(g, ['result'], 40); const r = await W(() => { const j = window.__advent.world.skiJump(), i = j.info(); return { d: i.result.dist, tafel: j.anlage.tafel, b: i.bilanz, z: i.jp[2], x: i.jp[0], mitte: document.getElementById('sj-msg').innerText, oben: document.getElementById('sj-best').innerText }; }); await sim(1.6); return { ...r, stand: await W(() => window.__advent.world.skiJump().anlage.tafel), ziel: await W(() => window.__advent.world.skiJump().info().cup.me) }; };   // stand: was nach dem Ausgleiten auf der Tafel steht
  const perfekt = (await W(() => window.__advent.world.skiJump().info().result)).dist, ohne = await jump({ take: 1, bal: false, land: 0.05 }), frueh = await jump({ take: 6, bal: true, land: 0.05 }), kurz = await jump({ take: 1, bal: true, land: 0.9 }), sturz = await jump({ take: 1, bal: true, land: -1 }), kante = await jump({ take: -9, bal: true, land: 0.05 });
  check('Weiten: perfekt > früher Absprung, frühe Landung > ohne Balance', perfekt > 80 && perfekt < 95 && frueh.d < perfekt - 4 && kurz.d < perfekt - 4 && ohne.d < 74 && ohne.d > 30, J({ perfekt, frueh: frueh.d, kurz: kurz.d, ohne: ohne.d }));
  check('Landung oder Kante verpasst: Sturz', sturz.d === 0 && kante.d === 0 && sturz.tafel.startsWith('Sturz'), J({ sturz, kante }));
  check('Nach dem Sturz rutscht man in den Auslauf bis vor die Tafel und sieht den Stand, auch nach dem zweiten Sprung', [sturz, kante].every((r) => r.z < -82 && r.z > -92 && Math.abs(r.x - 203) < 1) && [sturz, kante].map((r) => r.stand.split('[')[0]).sort().join() === 'ENDSTAND,NACH DURCHGANG 1' && kante.ziel.at(-1) === 0, J([sturz, kante].map((r) => [r.x, r.z, r.stand])));
  check('Absprung: „Perfekt!“, „Gut“ oder „Früh“ groß in der Bildmitte, nach knapp 1 s wieder weg', worte.length === 4 && [0, 2, 3].every((i) => worte[i][0] === 'Perfekt!') && ['Gut', 'Früh'].includes(worte[1][0]) && worte.every((w) => Math.abs(w[1] - 0.9) < 0.12 && !w[2]), J(worte));
  check('Nach einem Sprung ohne Sturz steht nichts in der Bildmitte und keine Rekordzeile oben', [ohne, frueh, kurz].every((r) => !r.mitte && !r.oben), J([ohne.mitte, ohne.oben]));
  check('Bestweite gemerkt', Math.abs(await W(() => JSON.parse(localStorage.getItem('skisprung')).best) - perfekt) < 0.06);

  // ---- Dorfrekorde: feste Liste, man selbst genau einmal mit der besten Summe aus zwei Sprüngen; übersteht das Neuladen; die weitesten Einzelsprünge bleiben mit Zeitpunkt gespeichert ----
  const tafel = () => W(() => { const A = window.__advent.world.skiJump().anlage; return { rows: A.rekorde, foot: A.rekordFuss, r: JSON.parse(localStorage.getItem('skisprung')) }; }), r1 = await tafel(), z1 = (x) => Math.round(x * 10) / 10, m = r1.rows.map((r) => parseFloat(r[1].replace(',', '.'))), du = r1.rows.filter((r) => r[2]), soll = Math.max(z1(perfekt) + z1(ohne.d), z1(frueh.d) + z1(kurz.d));
  check('Dorfrekorde: sechs aus dem Dorf und man selbst einmal, nach Summe sortiert', r1.rows.length === 7 && du.length === 1 && du[0][0] === 'Du' && m.every((x, i) => !i || x <= m[i - 1]), J(r1.rows));
  check('Dorfrekorde: es zählt die beste Summe, der weiteste Einzelsprung steht darunter', Math.abs(r1.r.sum - soll) < 0.06 && Math.abs(parseFloat(du[0][1].replace(',', '.')) - soll) < 0.06 && r1.foot.includes(perfekt.toFixed(1).replace('.', ',') + ' m'), J([r1.r.sum, soll, r1.foot]));
  check('Dorfrekorde: bei jedem stehen beide Einzelsprünge, zusammen ergeben sie die Summe', r1.rows.every((r) => { const e = r[3].split(' + ').map((x) => parseFloat(x.replace(',', '.'))); return e.length === 2 && Math.abs(e[0] + e[1] - parseFloat(r[1].replace(',', '.'))) < 0.06; }) && r1.rows.find((r) => r[0] === 'Monis Opa')[1] === '165,0 m' && r1.r.duo.length === 2 && Math.abs(Date.now() - r1.r.sumT) < 300000, J([r1.rows, r1.r]));
  check('Einzelsprünge: vier gespeichert, weiteste zuerst, mit Zeitpunkt, Stürze nicht', r1.r.top.length === 4 && r1.r.top[0].d === z1(perfekt) && r1.r.top.every((r, i, L) => r.d > 0 && (!i || r.d <= L[i - 1].d) && Math.abs(Date.now() - r.t) < 300000), J(r1.r.top));
  const wieder = await jump({ take: 1, bal: true, land: 0.05 }); check('Neue Bestweite nur, wenn die angezeigte Weite größer ist', z1(wieder.d) > z1(perfekt) === /Neue/.test(wieder.tafel), J(wieder));
  { const c = await p.context().newPage(), lade = async (s) => { await c.goto(BASE + '/health'); await c.evaluate((s) => localStorage.setItem('skisprung', s), s); await c.goto(BASE + '/?skipintro'); await c.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); return c.evaluate(() => { const A = window.__advent.world.skiJump().anlage; return [A.rekorde, A.rekordFuss]; }); };
    const [r, f] = await lade('{"best":71.3,"jumps":9}'); check('Alte Bestweite ohne Summe: nur die Dorfliste, die Einzelweite steht darunter', r.length === 6 && !r.some((x) => x[2]) && f.endsWith('71,3 m'), J([r, f]));
    const [q] = await lade('{"best":87.1,"sum":160.4,"jumps":9}'); check('Gespeicherte Summe steht nach dem Laden auf ihrem Platz', q[1].join() === 'Du,160,4 m,true,', J(q));
    const T0 = 1764000000000, [w] = await lade(J({ best: 87.1, sum: 170, jumps: 9, top: [{ d: 87.1, t: T0 + 5 }, { d: 85.3, t: T0 }, { d: 84.7, t: T0 + 9 }] })); check('Ältere Summe: die beiden passenden Sprünge stehen klein daneben, in der Reihenfolge des Wettkampfs', w[0].join('|') === 'Du|170,0 m|true|85,3 + 84,7', J(w)); await c.close(); }

  // ---- Hocke endet rund eine Sekunde vor der Kante: danach ändert Hoch/Runter nichts mehr, die Anzeige ist weg und es geht nur noch um den Absprung ----
  { await W(setBot, { take: 1, bal: true, land: 0.05 }); await W(() => { const j = window.__advent.world.skiJump(), L = window.__hocke = []; j.setAuto((i) => { if (i.phase === 'inrun') L.push([i.xr, i.h, i.t, document.getElementById('sj-crouch').hidden, document.getElementById('sj-hint').innerText]); return { f: i.phase === 'inrun' && i.xr < 15.5 ? 1 : Math.max(-1, Math.min(1, (10 * (i.opt - i.h) - 0.3) / 1.7)), press: i.phase === 'inrun' && !i.take && i.xr < 1 }; }); });
    await until(g, ['flight']); const L = await W(() => window.__hocke), vor = L.filter((l) => l[0] > 16.5), nach = L.filter((l) => l[0] < 15.2), dauer = L.at(-1)[2] - nach[0][2];
    check('Hocke: vorher steuerbar und angezeigt', vor.length > 20 && Math.max(...vor.map((l) => l[1])) - Math.min(...vor.map((l) => l[1])) > 0.05 && vor.slice(1).every((l) => !l[3] && !/abspringen/.test(l[4])), J([vor[0], vor.at(-1)]));
    check('Hocke: letzte Sekunde fest, Anzeige weg, nur noch Absprung', nach.length > 20 && nach.every((l) => l[1] === nach[0][1] && l[3] && /bspringen|Abgesprungen/.test(l[4])) && dauer > 0.75 && dauer < 1.3, J([dauer, nach[0], nach.at(-1)]));
    await until(g, ['result'], 40); prot.pop(); }

  // ---- Flugbeginn: genau in der Mitte und erst ruhig, dann Böen, die von Sprung zu Sprung anders sind ----
  { const flug = async () => { await W(setBot, { take: 6, bal: false, land: 0.05 }); await W(() => { const j = window.__advent.world.skiJump(), L = window.__flug = []; j.setAuto((i) => { if (i.phase === 'flight') L.push([i.bal.t, i.bal.x]); return { f: Math.max(-1, Math.min(1, (10 * (i.opt - i.h) - 0.3) / 1.7)), press: i.phase === 'inrun' ? !i.take && i.xr < 6 : i.phase === 'flight' && i.ttc < 0.05 }; }); }); await until(g, ['result'], 40); prot.pop(); return W(() => window.__flug); };
    const F = [await flug(), await flug()], ab = F.map((L) => L.find((l) => Math.abs(l[1]) > 0.18)?.[0]);
    check('Flug: beginnt auch nach mäßigem Absprung genau in der Mitte und bleibt erst ruhig', F.every((L) => L.length > 60 && L.filter((l) => l[0] <= 0.3).every((l) => l[1] === 0)), J(F.map((L) => L.slice(0, 3))));
    check('Flug: kippt erst nach gut 0,8 bis 1,7 s sichtbar weg', ab.every((t) => t > 0.8 && t < 1.7), J(ab));
    check('Flug: Böen jedes Mal anders', Math.abs(F[0].at(-1)[1] - F[1].at(-1)[1]) > 1e-4 || ab[0] !== ab[1], J(F.map((L) => L.at(-1))));
    const links = await W(async () => { const { neueBoen } = await import('/js/skisprung.js'); let n = 0; for (let i = 0; i < 400; i++) if (neueBoen().s < 0) n++; return n; }); check('Flug: erste Böe mal links, mal rechts', links > 140 && links < 260, String(links)); }

  // ---- Sprung-Protokoll in der Browser-Konsole: der Verlust steht bei der richtigen Phase, alle vier ergeben die Lücke zur möglichen Weite ----
  { const auf = await jump({ take: 1, bal: true, land: 0.05, hocke: false }), alle = { hocke: auf, absprung: frueh, balance: ohne, landung: kurz }, summe = (b) => b.hocke + b.absprung + b.balance + b.landung;
    for (const [k, r] of Object.entries(alle)) check('Protokoll: Fehler bei ' + k + ' erkannt', ['hocke', 'absprung', 'balance', 'landung'].every((n) => n === k ? r.b[n] > 4 : r.b[n] < r.b[k] / 2 && r.b[n] > -0.35), J(r.b));
    check('Protokoll: Verluste ergeben genau die Lücke', [auf, frueh, ohne, kurz, sturz, kante].every((r) => Math.abs(r.b.moeglich - r.b.dist - summe(r.b)) < 0.01 && Math.abs(r.b.dist - r.d) < 0.051));
    check('Protokoll: Sturz zählt bei der Phase, die ihn verursacht', sturz.b.landung > 80 && kante.b.absprung > 80 && kante.b.landung === 0, J({ sturz: sturz.b, kante: kante.b }));
    check('Protokoll: je Sprung ein Eintrag in der Konsole', prot.length === 8 && prot.every((t) => /möglich \d+,\d m\n  Hocke .*km\/h.*\n  Absprung /.test(t)), '\n' + prot.join('\n')); }

  // ---- hinaus: nach einem guten Sprung geradeaus durch die Lücke der Bande zum Aufzug ----
  await jump({ take: 1, bal: true, land: 0.05 }); await W(() => window.__advent.world.skiJump().setAuto(null)); await p.keyboard.press('KeyX'); await sleep(300); s = await st(); check('X: man steht im Auslauf', s.state === 'off' && Math.abs(s.x - 203) < 1, J(s));
  await p.keyboard.down('KeyW'); let l3 = ''; for (let i = 0; i < 70 && !/Schrägaufzug/.test(l3); i++) { await sleep(250); l3 = await label(); } await p.keyboard.up('KeyW'); check('Geradeaus durch die Bande zum Aufzug', /Schrägaufzug zur Schanze/.test(l3), l3.replace(/\s+/g, ' ') + J(await st()));

  // ---- Überspringen, hinunter, Abbruch oben ----
  await p.keyboard.press('KeyE'); await sleep(300); await p.keyboard.press('KeyX'); await sleep(200); s = await st(); check('X überspringt die Fahrt', s.state === 'off' && Math.hypot(s.x - stops.berg.x, s.z - stops.berg.z) < 1.5, J(s));
  await at(stops.berg, stops.berg.x + 4, stops.berg.z); await sleep(400); check('Oben: Knopf ins Tal', /ins Tal/.test(await label())); await p.keyboard.press('KeyE'); await sleep(200); s = await until(g, ['off'], 20); check('Hinunter ins Tal', Math.hypot(s.x - stops.tal.x, s.z - stops.tal.z) < 1.5, J(s));
  await at(stops.turm, 203, stops.turm.z); await sleep(400); await p.keyboard.press('KeyE'); await sleep(200); await p.keyboard.press('KeyX'); await sleep(150); s = await st(); check('Turmaufzug überspringen: gleich am Start', s.phase === 'ready', J(s)); await sleep(450);   // ein hastiges zweites X zählt nicht
  await p.keyboard.press('KeyX'); await sleep(200); s = await st(); check('X am Start: wieder am Fuß des Turms', s.state === 'off' && Math.hypot(s.x - stops.turm.x, s.z - stops.turm.z) < 3, J(s));

  await at(stops.tal, stops.tal.x + 4, stops.tal.z); await sleep(400); await p.keyboard.press('KeyE'); await sim(4); await W(() => window.__advent.world.skiStop()); s = await st(); check('Fahrt von außen beendet (Übersicht, Türchen): man steht an der Station', s.state === 'off' && Math.hypot(s.x - stops.berg.x, s.z - stops.berg.z) < 1.5, J(s));

  // ---- Zuschauer und Leistung ----
  const n = await W(() => { const a = window.__advent.world.skiJump().anlage; return { zuschauer: a.zuschauer, fans: a.fans.length }; }); check('Tribünen sind gut besetzt', n.zuschauer > 80 && n.zuschauer < 220 && n.fans === 3, J(n));
  await at({ x: 203, z: -104 }, 188, -112); await sleep(700); await shot('tribuene'); const d = await W(() => { let n = 0, t = 0; window.__advent.world.skiJump().group.traverseVisible((o) => { if (!o.isMesh && !o.isPoints && !o.isSprite) return; n++; if (o.isMesh) t += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); }); return { teile: n, dreiecke: t }; }); check('Leistung: Anlage besteht aus wenigen Teilen', d.teile < 95 && d.dreiecke < 220000, J(d));
  await at({ x: 203, z: -67 }, 203, -200); await sleep(700); await shot('ankunft'); check('Schanze ist schon vom Zugang aus zu sehen', await W(() => window.__advent.world.skiJump().group.visible));
  await at({ x: 215, z: -114 }, 221, -111.2); await sleep(700); await shot('rekordtafel'); await at({ x: 226.5, z: -106.5 }, 221, -111.2); await sleep(700); await shot('rekordtafel-dorfseite');
  await at({ x: 225, z: -108.2 }, 217, -114.2); await p.keyboard.down('KeyW'); await sleep(3500); await p.keyboard.up('KeyW'); s = await st(); check('Unter der Rekordtafel kommt man durch', s.x < 219.5, J(s));
  await at({ x: 92, z: 12 }, 104, -14); await sleep(700); await shot('wegweiser');
  await at({ x: 0, z: 14 }, 0, 0); await sleep(500); check('Im Dorf wird sie nicht gezeichnet', !(await W(() => window.__advent.world.skiJump().group.visible)));
  check('Desktop: keine Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | '));
};
const handy = async () => {
  for (const [name, dev] of [['quer', 'iPhone 13 landscape'], ['hoch', 'iPhone 13']]) {
    const g = await open(b, { ...devices[dev], defaultBrowserType: undefined }), { W, shot, sim, p } = g;
    const overlap = () => W(() => { const r = (q) => { const e = document.querySelector(q); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed' || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || !e.textContent.trim() && !e.children.length) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? b : null; };
      const q = ['#hud h1', '#sj-top', '#sj-best', '#sj-msg', '#sj-hint', '#sj-bal', '#sj-crouch', '#act-jump', '#joy', '#msgs > :not([hidden])'], e = q.map(r), bad = []; for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) if (e[i] && e[j] && Math.min(e[i].right, e[j].right) - Math.max(e[i].left, e[j].left) > 2 && Math.min(e[i].bottom, e[j].bottom) - Math.max(e[i].top, e[j].top) > 2) bad.push(q[i] + ' × ' + q[j]); return bad; });
    await W(() => window.__advent.world.skiJumpStart()); await sleep(300); let o = await overlap(); check(name + ': Anlauf ohne Überlappung', !o.length, o.join(', '));
    await W(setBot, { take: 1, bal: true, land: 0.05 }); await until(g, ['flight']); await sleep(120); o = await overlap(); check(name + ': Flug ohne Überlappung', !o.length, o.join(', ')); await shot('handy-' + name);
    await until(g, ['result']); await sleep(300); o = await overlap(); check(name + ': Ergebnis ohne Überlappung', !o.length, o.join(', ')); await shot('handy-' + name + '-ergebnis');
    const eng = [], alt = p.viewportSize(); for (const [w, h] of name === 'hoch' ? [[320, 568], [360, 640], [390, 664]] : [[667, 375], [740, 360]]) { await p.setViewportSize({ width: w, height: h }); await sleep(400);   // längste Meldungen: Banner neben Hinweis, Sprungknopf und Anzeige
      for (const L of [['📈 Dorfrekord: jetzt Platz 2!', 'Korbi, Noriko und Moni überholt, mit 164,5 m', '🥈 Silber geholt · Dorfmeisterschaft: Platz 6 von 7'], ['🎿 Platz 2, es fehlen 12,3 m auf Monis Opa', '⬇️ Stufe 1: die drei lassen es ruhiger angehen.']]) { await W((L) => { const e = document.getElementById('medal'); e.replaceChildren(...L.map((x, i) => Object.assign(document.createElement(i ? 'small' : 'b'), { textContent: x }))); e.hidden = false; }, L); await sleep(350); eng.push(...(await overlap()).map((x) => w + ': ' + x)); } }
    await W(() => { document.getElementById('medal').hidden = true; }); await p.setViewportSize(alt); await sleep(300); check(name + ': goldenes Banner überdeckt auch auf kleinen Handys nichts', !eng.length, eng.join(', '));
    await W(() => { const w = window.__advent.world; w.skiJump().setAuto(null); document.querySelector('#sj-exit').click(); const s = w.skiJump().anlage.stops.tal; w.setPlayer(s.x, s.z, -Math.PI / 2, 0); }); await sleep(500); await p.locator('#interact').tap(); await sleep(300);
    check(name + ': Aufzug per Fingertipp', (await g.st()).phase === 'schraeg'); await p.locator('#sj-exit').tap(); await sleep(300); check(name + ': ✕ überspringt', (await g.st()).state === 'off');
    check(name + ': keine Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | '));
  }
};
try { await Promise.all([desktop(), handy()]); } catch (e) { console.log('FAIL Ausnahme ' + (e.stack || e)); fails++; }
await b.close(); srv.kill();
console.log(fails ? `\n${fails} Fehler` : '\nAlles grün'); process.exit(fails ? 1 : 0);
