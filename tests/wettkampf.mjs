// Wettkampf (public/js/wettkampf.js, docs/wettkampf.md): Gegnerstufen, Schattenfahrt mit Zwischenzeiten, „Nochmal“ gleich nach dem Ziel, Skispringen gegen drei Gegner
//   node tests/wettkampf.mjs        (Screenshots WK-* landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3968, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), J = JSON.stringify;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-wk-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-24"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };

const b = await chromium.launch({ args: GL });
const open = async (opt) => {
  const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/401/.test(m.text()) && errs.push(m.text()));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1000);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); window.__advent.world.setMode('walk'); });
  return { p, errs, W: (fn, a) => p.evaluate(fn, a), store: (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k), label: async () => (await p.locator('#interact').isVisible()) ? p.locator('#interact').innerText() : '' };
};

const piste = async () => {
  const g = await open({ viewport: { width: 1100, height: 680 } }), { p, W } = g;
  const st = await W(async () => { const { rate, levelOf } = await import('/js/wettkampf.js'), o = {}, out = []; for (const won of [1, 1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]) { rate(o, !!won); out.push(o.level); } return out.join('') + levelOf(null) + levelOf({ level: 99 }); });
  check('Stufen: Sieg hebt (höchstens 5), erst die zweite Niederlage in Folge senkt (mindestens 1)', st === '23455555443322111' + '1' + '5', st);

  // Torlauf: erste Fahrt langsam, dann per Knopf zurück an den Start und schneller
  const run = (f) => W((f) => { const w = window.__advent.world, n = w.skiInfo().record.runs, near = []; w.skiForce(null); w.skiAuto({ gates: true, lmax: 12, f }); let r, seen = 0; const texte = new Set(); for (let t = 0; t < 60; t += 0.2) { r = w.skiSim(0.2); if (w.skiGhost().on) seen++; texte.add(document.getElementById('sk-status')?.textContent); for (const q of r.npcs) if (near.length < 4 && Math.hypot(q.x - r.x, q.z - r.z) < 1.5) near.push(q.name + ' bei ' + r.s.toFixed(0)); if (r.record.runs > n) break; } w.skiAuto(null); return { fertig: r.record.runs > n, near, s: r.s, v: r.v, t: r.last?.total, missed: r.last?.missed, seen, split: [...texte].filter((s) => /Tor \d+ ✓ · (🟢 [−+]|🔴 \+)\d+,\d s/u.test(s)).length }; }, f);
  await W(() => { const w = window.__advent.world; w.skiEquip('ski'); w.skiAt(w.skiPlan().START.s + 4, -3, Math.PI, 4); }); const a = await run(0), G1 = (await g.store('geister'))?.ski;
  check('Torlauf: erste Fahrt ohne Schatten, wird aufgezeichnet', a.missed === 0 && a.seen === 0 && a.split === 0 && G1?.t === a.t && G1.s.length === 10 && G1.p.length / 3 > 60, J(a));
  await sleep(300); const l = await g.label(); check('Nach dem Ziel: Knopf „Nochmal“', /Nochmal ab dem Start/.test(l), l);
  await p.keyboard.press('KeyE'); await sleep(200); const s0 = await W(() => window.__advent.world.skiInfo()); check('Nochmal: gleich wieder oben am Start', s0.s > 215 && s0.gear === 'ski' && s0.state === 'gear', J({ s: s0.s, w: s0.w }));
  let c = await run(1); if (!c.fertig) { console.log('     (anderer Skifahrer im Weg: ' + J(c) + ')'); await W(() => { const w = window.__advent.world; w.skiAt(w.skiPlan().START.s + 5, -1.5, Math.PI, 3); }); c = await run(1); }   // Leute auf der Piste
  check('Zweite Fahrt: Schatten fährt mit, Zwischenzeiten an den Toren', c.seen > 20 && c.split >= 8 && c.t < a.t, J(c));
  await sleep(300); await p.keyboard.press('KeyE'); await sleep(200); await W(() => { const w = window.__advent.world; w.skiAuto({ gates: true, lmax: 12, f: 0 }); w.skiSim(6); }); await sleep(250); await p.screenshot({ path: path.join(shots, 'WK-schatten.png') });
  await run(0); const G2 = (await g.store('geister')).ski; check('Der schnellste Lauf bleibt der Schatten', G2.t === c.t, G1.t + ' → ' + G2.t);
  await W(() => window.__advent.world.skiStop());

  // Skispringen: zwei Durchgänge gegen drei Gegner
  const auf = await W(async () => { const { aufstieg } = await import('/js/skisprung.js'); return [[0, 100], [147, 153], [130, 166], [153, 157.9], [153, 158]].map((x) => { const a = aufstieg(...x); return a.platz + ':' + a.ueberholt.join('+') + (a.erster ? ':neu' : ''); }); });
  check('Dorfrekorde: Platz und wer überholt wurde', J(auf) === J(['7::neu', '3:Noriko+Moni', '1:Monis Opa+Korbi+Noriko+Moni+Sven', '3:', '2:Korbi']), J(auf));
  await W(() => { window.banner = () => { const e = document.getElementById('medal'); return e.hidden ? '' : [...e.children].map((x) => x.textContent).join(' | '); }; });
  await W(() => { const w = window.__advent.world, c = (v) => Math.max(-1, Math.min(1, v)); w.skiJumpStart(); w.skiJump().setAuto((i) => { const a = {}; if (i.phase === 'ready' || i.phase === 'inrun') { a.f = c((10 * (i.opt - i.h) - 0.3) / 1.7); if (i.phase === 'inrun' && !i.take && i.xr < 1) a.press = true; } if (i.phase === 'flight') { a.s = c(-(3 * i.bal.x + 1.2 * i.bal.vx)); if (i.ttc < 0.05) a.press = true; } return a; }); });
  const jump = () => W(() => { const w = window.__advent.world, j = w.skiJump(); for (let k = 0; k < 900 && j.phase !== 'result'; k++) w.skiSim(0.05); w.skiSim(1.6); return { ...j.info().cup, tafel: j.anlage.tafel, level: j.info().level, banner: banner() }; });
  const d1 = await jump(); check('Springen: Stand nach Durchgang 1 auf der Tafel', d1.me.length === 1 && d1.place === 1 && d1.tafel.startsWith('NACH DURCHGANG 1[["Du"') && /^Du führst!/.test(d1.text), J(d1)); await sleep(300); await p.screenshot({ path: path.join(shots, 'WK-springen.png') });
  await p.keyboard.press('Space'); await sleep(200); const d2 = await jump(), rec = await g.store('skisprung'), zeilen = (t) => JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)), T = zeilen(d2.tafel).map((r) => parseFloat(r[1].replace(',', '.')));
  check('Springen: Endstand zählt beide Weiten, Sieg hebt die Stufe', d2.me.length === 2 && Math.abs(T[0] - d2.me[0] - d2.me[1]) < 0.06 && T.every((x, i) => !i || x <= T[i - 1]) && rec.level === 2 && rec.wins === 1 && rec.jumps === 2, J({ T, rec }));
  const w = await W(() => { const w = window.__advent.world, j = w.skiJump(), out = []; for (let i = 0; i < 80; i++) { w.skiSim(0.1); out.push([j.info().t, j.anlage.tafel, banner()]); } return { out, mitte: document.getElementById('sj-msg').innerText }; }), L = w.out.map((x) => [(x[0] - 1.2) % 7.5, ...x.slice(1)]).filter((x) => Math.abs(x[0] - 2.5) > 0.06 && x[0] > 0.06 && x[0] < 7.44), dt = L.find((x) => x[1].startsWith('DORF'))[1], dorf = zeilen(dt), ich = dorf.filter((r) => r[2]);
  check('Springen: Tafel wechselt, 2,5 s Endstand und 5 s Dorfrekorde', L.length > 70 && L.every((x) => x[1] === (x[0] < 2.5 ? d2.tafel : dt)), J(L.slice(0, 40).map((x) => [x[0].toFixed(2), x[1].slice(0, 4)])));
  const M = [...new Set(w.out.map((x) => x[2]))], frueher = w.out.filter((x) => x[0] < 3.6), spaeter = w.out.filter((x) => x[0] > 3.8);
  check('Springen: goldene Meldung zum Sieg, beim Wechsel der Tafel die zum Dorfrekord samt Medaille', !/🎿 Platz|🏆|📈/u.test(d1.banner) && d2.banner.startsWith('🏆 Gewonnen! ' + d2.text.match(/[\d,]+ m/)[0] + ' vor ') && d2.banner.endsWith('⬆️ Stufe 2: die drei legen zu!') && frueher.length > 10 && frueher.every((x) => x[2] === d2.banner) && spaeter.every((x) => x[2] === M[1]) && M.length === 2 && /^📈 (Dorfrekord: jetzt|Neu im Dorfrekord:) Platz \d/.test(M[1]) && (T[0] < 148 || /(Bronze|Silber|Gold) geholt · Dorfmeisterschaft: Platz \d von 7$/.test(M[1])), J(M)); await p.screenshot({ path: path.join(shots, 'WK-dorfrekord.png') });
  await sleep(5500); check('Springen: die Medaille wird nicht noch einmal extra gemeldet', !/geschlagen/.test(await W(() => banner())), await W(() => banner()));
  check('Springen: man selbst steht einmal in den Dorfrekorden, mit Summe und beiden Sprüngen', dorf.length === 7 && ich.length === 1 && Math.abs(parseFloat(ich[0][1].replace(',', '.')) - T[0]) < 0.06 && ich[0][3] === d2.me.map((x) => x.toFixed(1).replace('.', ',')).join(' + ') && !/DORF/.test(d1.tafel), J(ich));
  check('Springen: das Ergebnis steht auf der Tafel, nicht in der Bildmitte', !w.mitte && d2.tafel.endsWith(d2.text) && d2.text.length > 5, J([w.mitte, d2.text]));
  await p.keyboard.press('Space'); await sleep(200); const d3 = await W(() => window.__advent.world.skiJump().info().cup); check('Danach beginnt ein neuer Wettkampf, ohne alte Meldung im Bild', d3.me.length === 0 && await W(() => banner()) === '');
  await jump(); await W(() => { window.__advent.world.skiJump().info().cup.me[0] = 120; window.__advent.world.skiJump().start(); }); const weg = await W(() => { const w = window.__advent.world, j = w.skiJump(); for (let k = 0; k < 900 && j.phase !== 'result'; k++) w.skiSim(0.05); const vor = banner(); document.querySelector('#sj-exit').click(); return [vor, banner(), j.phase]; });
  check('Springen: wer sofort geht, bekommt Ergebnis und neuen Rekord in einer Meldung', weg[0] === '' && weg[2] === 'off' && /^🏆 Gewonnen! .* \| 📈 (Neuer Rekord: \d+,\d m \| Weiter Platz \d im|Dorfrekord: jetzt Platz)/.test(weg[1]), J(weg));
  check('Piste: keine Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | ')); await p.context().close();
};
const nordpol = async () => {   // am Handy: „Nochmal“ und „Beenden“ nebeneinander
  const g = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }), { p, W } = g, act = (k, v) => W(([k, v]) => window.__advent.world.npAct(k, v), [k, v]), np = () => W(() => window.__advent.world.npInfo());
  await act('ensure'); await sleep(2500); await act('enter'); await sleep(1500);
  const husky = () => W(async () => { const w = window.__advent.world, { GATES } = await import('/js/huskyrun.js'); let zoom = 0; for (let i = 0; i < 1200; i++) { const h = w.npInfo().husky; if (!h.on || h.done) break; if (h.zoom > 0) zoom++; const G = GATES[h.gate], a = Math.atan2(G[0] - h.x, G[1] - h.z) - h.h; w.npAct('simulate', { sec: 0.1, kf: 1, ks: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(a), Math.cos(a)) * 1.2)) }); } return { ...w.npInfo().husky, zoom }; });
  await act('drive'); const h1 = await husky(); check('Husky: Mitte der Tore gibt Schwung', h1.done > 20 && h1.done < 32 && h1.zoom > 50, J({ t: h1.done, zoom: h1.zoom }));
  await sleep(400); check('Husky im Ziel: „Nochmal“ und daneben „Beenden“', /Nochmal/.test(await g.label()) && await p.locator('#interact2').isVisible() && /beenden/.test(await p.locator('#interact2').innerText())); await p.screenshot({ path: path.join(shots, 'WK-handy.png') });
  await p.locator('#interact').tap(); await sleep(400); const h2 = (await np()).husky; check('Nochmal: neue Fahrt mit Schatten, zweiter Knopf weg', h2.on && !h2.done && h2.gate === 0 && h2.ghost.saved?.s === 16 && await p.locator('#interact2').isHidden(), J(h2.ghost));
  await husky(); await sleep(400); await p.locator('#interact2').tap(); await sleep(400); check('Beenden steigt ab', !(await np()).husky.on);
  await act('at', { x: 3.9, z: -22, yaw: 0, pitch: -0.4 }); await sleep(900); await p.locator('#interact').tap(); await sleep(1600); const o = (await np()).pack; await act('packLook', (o.order.toy + 1) % 4); await sleep(400); const t0 = (await np()).pack.t; await p.locator('#interact').tap(); await sleep(150); const q = (await np()).pack; check('Packen: ein Fehlgriff kostet 3 s', q.mistakes === 1 && q.t - t0 > 3 && q.t - t0 < 4.5, (q.t - t0).toFixed(2));
  check('Nordpol: keine Fehler', !g.errs.length, g.errs.slice(0, 3).join(' | ')); await p.context().close();
};
try { await Promise.all([piste(), nordpol()]); } catch (e) { console.log('FAIL Ausnahme ' + (e.stack || e)); fails++; }
await b.close(); srv.kill();
console.log(fails ? `\n${fails} Fehler` : '\nAlles grün'); process.exit(fails ? 1 : 0);
