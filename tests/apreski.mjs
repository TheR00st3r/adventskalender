// Après-Ski-Hütte „Gipfelgaudi“ oben am Skihang: Lage auf dem Platz plan.HUT, Karte, Musik (nah laut, fern still), Getränke, Musikwunsch,
// Takt-Spiel (16 Schläge im Takt), Schunkelrunde, Applaus, Sticker, Zeichenaufrufe, Handy quer
//   node tests/apreski.mjs            (startet einen eigenen Server auf PORT 3103; läuft dort schon einer, wird der benutzt)
//   Screenshots landen in ../screenshots (AP*.png)
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = +(process.env.PORT || 3103), TOKEN = process.env.ADMIN_TOKEN || 'test', BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let srv = null;
try { if (!(await fetch(BASE + '/health')).ok) throw 0; } catch {
  srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-apres-')) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
}
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': TOKEN, 'Content-Type': 'application/json' }, body: '{"date":"2026-12-15"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v));
const open = async (ctx) => {
  if (!(process.env.TEST_GPU ? process.env.TEST_GPU !== '0' : process.platform === 'win32')) await ctx.addInitScript(() => { try { localStorage.setItem('gfx', 'niedrig'); } catch {} });   // ohne Grafikkarte (SwiftShader): ohne Schatten, sonst zu langsam
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(120000);
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200);
  await p.evaluate(() => { const t = document.getElementById('toast'); window.__toasts = []; new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true });   // alle Meldungen mitschreiben (langsamer Testrechner verpasst sonst kurze)
    document.getElementById('admin')?.remove(); localStorage.removeItem('album'); window.__advent.world.setMode('walk'); }); return { p, errs };
};

const b = await chromium.launch({ args: GL });
try {
  // ======== Desktop ========
  const ctx = await b.newContext({ viewport: { width: 1000, height: 680 } }), { p, errs } = await open(ctx);
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.apresInfo()), act = (k, ...a) => W(([k, a]) => window.__advent.world.apresAct(k, ...a), [k, a]);
  const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const btn = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const seen = async (re) => { let s = null; await poll(async () => !!(s = await W((src) => window.__toasts.filter((x) => new RegExp(src).test(x)).pop(), re.source)), 15000); return s; };   // Meldung kam (auch wenn schon wieder weg)
  const toast = async () => (await p.locator('#toast').isVisible()) ? await p.locator('#toast').innerText() : '';
  const go = (q, dz = 0, yaw = 0, pitch = -0.12) => W(([x, z, y, pt]) => window.__advent.world.setPlayer(x, z, y, pt), [q.x, q.z + dz, yaw, pitch]);
  const look = (re, pitch = -0.2) => W(([re, pt]) => window.__advent.world.lookAtThing(re, pt), [re, pitch]);

  // --- Lage: auf dem Platz, den der Skihang reserviert ---
  const I0 = await info(), place = await W(() => window.__advent.world.apresPlace()), plan = await W(() => window.__advent.world.skiPlan());
  check('Lage: Platz kommt vom Skihang (plan.HUT), kein Ersatz', !I0.hut.fallback && !!plan.HUT, J(I0.hut));
  check('Lage: Hütte oben am Gipfel (Hang-s ≥ Start)', plan.HUT.s >= plan.START.s, J({ hut: plan.HUT.s, start: plan.START.s }));
  check('Karte: Hütte eingetragen', await W(() => !!window.__advent.world.features.apreski));
  check('Leute: Wirtin, Toni, 5 Tänzer, 3 Gäste', I0.figs.length === 10, I0.figs.map((f) => f.name).join(', '));

  // --- Ansicht von vorn ---
  await go(place.front, 9, 0, 0.02); await sleep(2500); await shot('AP1-huette-vorn');
  await go(place.front, 3, 0.35, -0.05); await sleep(1500); await shot('AP2-terrasse');

  // --- Musik: Ton an (Taste), nah laut, fern leise ---
  await p.keyboard.press('KeyX'); await sleep(600);
  await go(place.floor, 1.5, 0, -0.1);
  const near = await poll(async () => { const i = await info(); return i.audio && i.vol > 0.3; }, 6000);
  check('Musik: nah gut hörbar', near, J(await info()));
  await W(() => window.__advent.world.setPlayer(0, 9, 0, -0.05)); await sleep(800);
  const far = await info(); check('Musik: im Dorf nicht zu hören', far.vol < 0.02, J({ vol: far.vol }));

  // --- Getränke an der Schirmbar ---
  await go(place.bar, 0.4, 0, -0.2); await sleep(400); await look('Kakao');
  check('Bar: Knopf „Kakao mit Sahne bestellen“', await poll(async () => /Kakao/.test(await btn()), 6000), await btn());
  await p.keyboard.press('KeyE'); await sleep(400);
  check('Bar: Kakao bestellt, Meldung', (await info()).drinks === 1 && !!(await seen(/Kakao mit Sahnehaube/)), J(await W(() => window.__toasts.slice(-4))));
  await look('Kinderpunsch'); const pb = await poll(async () => /Kinderpunsch/.test(await btn()), 8000); await p.keyboard.press('KeyE'); const pt = await seen(/ohne Schwips/);
  check('Bar: Kinderpunsch (alkoholfrei)', pb && (await info()).drinks === 2 && /ohne Schwips/.test(pt), J({ pb, pt }));
  await shot('AP3-schirmbar');

  // --- Musikwunsch und Applaus an der Bühne ---
  await go(place.stage, 0.3, 0.6, -0.15); await sleep(300); await look('Musikwunsch');
  check('Bühne: Knopf „Musikwunsch“', await poll(async () => /Musikwunsch/.test(await btn()), 6000), await btn());
  await p.keyboard.press('KeyE'); const wt = await seen(/Toni spielt jetzt: Gipfel-Disco/) || '';
  let I = await info(); check('Musikwunsch: Toni spielt Disco', I.style === 'disco' && I.playing === 'disco' && /Disco/.test(wt), J({ s: I.style, t: wt }));
  await look('Applaus'); await poll(async () => /Applaus/.test(await btn()), 4000); await p.keyboard.press('KeyE'); await sleep(300);
  check('Applaus: Meldung', !!(await seen(/Bravo/)));
  await go(place.floor, 4.5, 0, 0.05); await sleep(1600); await shot('AP4-disco');
  await act('wish'); await act('wish');   // zurück zur Polka
  check('Musikwunsch: Runde Polka → Disco → Walzer → Polka', (await info()).style === 'polka');

  // --- Takt-Spiel ---
  await go(place.floor, 0.5, 0, -0.1); await sleep(300); await look('Mittanzen');
  check('Tanzfläche: Knopf „Mittanzen“', await poll(async () => /Mittanzen/.test(await btn()), 6000), await btn());
  await p.keyboard.press('KeyE');
  // Wertung gleich nach dem Start (Zeitpunkte vorgegeben, unabhängig von der Bildrate des Testrechners): 13 genau, 1 knapp (0,12 s), 1 daneben (0,2 s), 1 doppelt, 1 ausgelassen
  const sc = await W(() => { const w = window.__advent.world, g = w.apresInfo().game, out = []; if (!g) return null; for (let i = 0; i < 16; i++) { const k = g.b0 + i; if (i === 9) continue; out.push(w.apresAct('clap', { k, err: i === 5 ? 0.12 : i === 7 ? 0.2 : 0.01 })?.txt); if (i === 3) out.push(w.apresAct('clap', { k, err: 0 })?.txt); } return { hits: w.apresInfo().game?.hits, out }; });
  I = await info(); check('Takt-Spiel läuft, Anzeige sichtbar, Knopf heißt „klatschen“', !!I.game && await p.locator('#ap-hud').isVisible() && await poll(async () => /klatschen/.test(await btn()), 15000), J({ g: I.game, b: await btn() }));
  await shot('AP5-taktspiel');
  check('Takt-Spiel: Wertung 14 Treffer (genau, knapp, daneben, doppelt)', sc && sc.hits === 14 && sc.out.some((x) => x?.startsWith('Daneben')) && sc.out.includes('Zu oft!') && sc.out.includes('Gut!'), J(sc));
  let endT = ''; await poll(async () => { endT = (await W(() => window.__toasts.filter((s) => / von 16 im Takt/.test(s)).pop())) || ''; return !(await info()).game && endT; }, 40000);
  if (!endT) endT = (await seen(/ von 16 im Takt/)) || J(await W(() => window.__toasts.slice(-6)));
  I = await info(); check('Takt-Spiel: Ergebnis ≥ 12 von 16 (ein Klatscher absichtlich daneben)', I.last && I.last.hits >= 12 && I.last.hits <= 15, J(I.last));
  check('Takt-Spiel: Meldung und Sticker „Hüttengaudi“', /im Takt/.test(endT) && await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').gaudi), endT);
  check('Takt-Spiel: Knopf wieder „Mittanzen“', (await info()).labels.includes('💃 Mittanzen (Takt-Spiel)'));

  // --- Schunkelrunde ---
  await go(place.table, 0.3, 0.5, -0.2); await sleep(300); await look('Schunkel');
  check('Stehtisch: Knopf „Schunkelrunde starten“', await poll(async () => /Schunkelrunde/.test(await btn()), 6000), await btn());
  await p.keyboard.press('KeyE'); await sleep(500);
  I = await info(); check('Schunkeln: Walzer läuft', I.sch && I.playing === 'walzer', J({ sch: I.sch, p: I.playing }));
  await go(place.floor, 5, 0.1, -0.02); await sleep(1700); await shot('AP6-schunkeln');
  await act('endSchunkel'); await sleep(300);
  I = await info(); check('Schunkeln: Ende, wieder Polka, Sticker „Schunkelrunde“', !I.sch && I.playing === 'polka' && await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').schunkel), J({ s: I.sch, p: I.playing }));

  // --- Musik rechnerisch: je Stil 6 s offline erzeugen – klingt (Pegel), übersteuert nicht, Lieder sind jedes Mal andere ---
  const mus = await W(async () => {
    const { createBand, makeSong } = await import('/js/apreski.js'), out = {};
    for (const style of ['polka', 'walzer', 'disco']) {
      const sr = 22050, off = new OfflineAudioContext(1, sr * 6, sr), band = createBand({ raw: () => ({ ctx: off, out: off.destination }) }); band.ensure(); band.route(off.destination); band.level(1);
      const song = makeSong(style, 42), bpm = { polka: 128, walzer: 168, disco: 122 }[style], spb = { polka: 4, walzer: 6, disco: 8 }[style], sd = 60 / bpm / 2;
      for (let s = 0; s * sd < 5.5; s++) band.playStep(song, Math.floor(s / spb) % song.bars.length, s % spb, 0.05 + s * sd, sd);
      const d = (await off.startRendering()).getChannelData(0); let pk = 0, e = 0; for (const v of d) { pk = Math.max(pk, Math.abs(v)); e += v * v; }
      out[style] = { peak: pk, rms: Math.sqrt(e / d.length) };
    }
    const a = makeSong('polka', 1).bars.flatMap((b) => b.notes.map((n) => n.m)).join(), b2 = makeSong('polka', 2).bars.flatMap((b) => b.notes.map((n) => n.m)).join();
    out.differ = a !== b2; out.bars = makeSong('disco', 3).bars.length; return out;
  });
  check('Musik: alle drei Stile klingen und übersteuern nicht', ['polka', 'walzer', 'disco'].every((s) => mus[s].rms > 0.01 && mus[s].peak < 1), J(mus));
  check('Musik: jedes Lied eine neue Melodie (AABA, 32 Takte)', mus.differ && mus.bars === 32);

  // --- Zeichenaufrufe ---
  const dc = await W(async () => { const w = window.__advent.world, sl = (t) => new Promise((r) => setTimeout(r, t)); await sl(500); const a = w.drawStats().calls; w.apresShow(false); await sl(300); const c = w.drawStats().calls; w.apresShow(null); await sl(300); const m = w.apresMeshes();
    w.setPlayer(0, 9, 0, -0.05); await sl(800); return { with: a, without: c, meshes: m, dorf: w.apresMeshes().all, hidden: !w.apresInfo().visible }; });
  check('Zeichenaufrufe: Hütte samt 10 Leuten < 250 (Leute ~20 je Figur, ab 50 m aus), im Dorf nichts gezeichnet', dc.with - dc.without < 250 && dc.dorf === 0 && dc.hidden, J(dc));
  check('Keine Seitenfehler (Desktop)', !errs.length, errs.join(' | '));
  await ctx.close();

  // ======== Handy quer ========
  const mctx = await b.newContext({ ...devices['iPhone 13 landscape'] }), m = await open(mctx);
  const MW = (fn, a) => m.p.evaluate(fn, a);
  const mp = await MW(() => window.__advent.world.apresPlace());
  await MW(([x, z]) => window.__advent.world.setPlayer(x, z + 0.5, 0, -0.1), [mp.floor.x, mp.floor.z]); await sleep(400);
  await MW(() => window.__advent.world.lookAtThing('Mittanzen', -0.2));
  const mb = await poll(async () => (await m.p.locator('#interact').isVisible()) && /Mittanzen/.test(await m.p.locator('#interact').innerText()), 6000);
  check('Handy: Knopf „Mittanzen“', mb);
  await m.p.locator('#interact').tap(); await sleep(400);
  const mi = await MW(() => window.__advent.world.apresInfo());
  check('Handy: Tippen startet das Takt-Spiel, Anzeige sichtbar', !!(mi.game || mi.last) && /Knopf im Takt|im Takt/.test(await m.p.locator('#ap-hud').innerText()), await m.p.locator('#ap-hud').innerText());
  await m.p.screenshot({ path: path.join(shots, 'AP7-handy.png') });
  check('Keine Seitenfehler (Handy)', !m.errs.length, m.errs.join(' | '));
  await mctx.close();
} finally {
  await b.close(); srv?.kill();
}
console.log(fails ? `\n${fails} FEHLER` : '\nAlles gut.'); process.exit(fails ? 1 : 0);
