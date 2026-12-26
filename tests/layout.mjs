// Layout-Audit: überlappen sich Bedienelemente und Einblendungen (Handy hoch/quer, kleines Handy, Desktop)?
//   node tests/layout.mjs
import { GL } from './gl.mjs';
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots');
const PORT = 3990, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-l-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-12"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
const SCREENS = [['hoch', { ...devices['Pixel 7'] }, true], ['klein', { ...devices['iPhone SE'] }, true], ['quer', { ...devices['Pixel 7 landscape'] }, true], ['klein-quer', { ...devices['iPhone SE landscape'] }, true], ['desktop', { viewport: { width: 1280, height: 800 } }, false]];
const ELEMS = ['.hud-buttons', '#hud h1', '#stars', '#album-chip', '#minimap', '#compass', '#help.show', '#joy', '#actions', '#interact', '#toast', '#medal', '#cross', '#look', '#curl-hud', '#curl-power', '#sf-hud', '#rc-hud', '#bk-hud', '#bk-bag', '#tr-hud', '#bell'];
const BAKE = JSON.stringify({ stage: 'deco', roll: 1, shape: 'star', cuts: [0, 1, 2, 3, 4, 5].map((i) => ({ s: ['star', 'tree', 'heart', 'moon', 'ginger', 'star'][i], i })), p: 1, grade: 'golden', deco: [0, 1, 2, 3, 4, 5].map(() => ({ c: -1, t: -1, done: false })), bag: [0, 1, 2, 3, 4, 5].map(() => ({ s: 'star', g: 'golden', d: 1 })), given: 0, batches: 1 });   // Backstube: Verziertisch, 6 im Beutel
for (const [name, opts, touch] of SCREENS) {
  const ctx = await b.newContext(opts); await ctx.addInitScript((s) => { localStorage.setItem('bakery', s); localStorage.setItem('bell', JSON.stringify({ got: '2026-12-24', rings: 0 })); }, BAKE);   /* mit Glöckchen-Knopf */ const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(800);
  await p.evaluate(() => { document.getElementById('admin')?.remove(); const w = window.__advent.world; w.setMode('walk'); w.focusDoor(5, 0.05); });
  await sleep(1200);
  // Zustand mit möglichst vielen gleichzeitig sichtbaren Elementen: Hilfetext, Meldung, Haus in Reichweite, Sterne-Zähler
  await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = '⭐ Goldener Stern 3 von 7 gefunden! Noch ein bisschen suchen …'; t.hidden = false; const s = document.getElementById('stars'); s.hidden = false; s.textContent = '⭐ 3 / 7'; const h = document.getElementById('help'); h.classList.add('show'); });
  await sleep(500);
  const info = await p.evaluate((ELEMS) => {
    const out = { vw: innerWidth, vh: innerHeight, els: {} };
    for (const s of ELEMS) { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width < 1) continue; out.els[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; }
    return out;
  }, ELEMS);
  const names = Object.keys(info.els), pairs = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const a = info.els[names[i]], c = info.els[names[j]]; const ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) pairs.push(`${names[i]} × ${names[j]} (${Math.round(ox)}×${Math.round(oy)}px)`); }
  const ignore = (x) => /#cross/.test(x);   // das Fadenkreuz sitzt absichtlich mittig
  const bad = pairs.filter((x) => !ignore(x));
  check(`${name} (${info.vw}×${info.vh}): keine Überlappungen`, !bad.length, bad.join('; '));
  const off = names.filter((s) => { const e = info.els[s]; return e.l < -1 || e.t < -1 || e.r > info.vw + 1 || e.b > info.vh + 1; });
  check(`${name}: alles im sichtbaren Bereich`, !off.length, off.join(', '));
  const small = await p.evaluate(() => [...document.querySelectorAll('.hud-buttons button, #actions button, #interact, #bell')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).map((e) => e.id || e.className));
  if (touch) check(`${name}: Touch-Ziele mindestens 40 px`, !small.length, small.join(', '));
  check(`${name}: Plätzchen-Zähler sichtbar`, !!info.els['#bk-bag']);
  check(`${name}: Glöckchen-Knopf sichtbar`, !!info.els['#bell']);
  await p.screenshot({ path: path.join(out, `layout-${name}.png`) });
  // Kompass statt Karte (Einstellungen → Wegweiser): bleibt nach dem Schließen, überdeckt nichts; danach zurück zur Karte
  const nav = (v) => p.evaluate((v) => { document.getElementById('btn-menu').click(); document.getElementById('mn-set').click(); const e = document.getElementById('set-nav'); e.value = v; e.dispatchEvent(new Event('change')); document.getElementById('modal-close').click(); }, v);
  await nav('kompass'); await p.waitForFunction(() => !document.getElementById('compass').hidden && document.getElementById('minimap').hidden, null, { timeout: 15000 }).catch(() => {});
  const kom = await p.evaluate((ELEMS) => { const q = (s) => { const e = document.querySelector(s); return e && !e.hidden && getComputedStyle(e).display !== 'none' ? e.getBoundingClientRect() : null; }, c = q('#compass'); return { karte: !!q('#minimap'), da: !!c, merkt: localStorage.getItem('hudNav'), drauf: c && ELEMS.filter((s) => { const r = s !== '#compass' && s !== '#cross' && q(s); return r && r.width && Math.min(r.right, c.right) - Math.max(r.left, c.left) > 3 && Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) > 3; }) }; }, ELEMS);
  check(`${name}: umschaltbar auf Kompass, ohne Überlappung`, kom.da && !kom.karte && kom.merkt === 'kompass' && !kom.drauf.length, JSON.stringify(kom));
  await p.screenshot({ path: path.join(out, `layout-kompass-${name}.png`) });
  await nav('karte'); await p.waitForFunction(() => document.getElementById('compass').hidden && !document.getElementById('minimap').hidden, null, { timeout: 15000 });
  // Zweiter Zustand: laufendes Eisstockschießen (Spielstand, Kraftbalken, Wurfknopf, Meldung)
  await p.evaluate(() => window.__advent.world.curlingStart()); await sleep(1500);
  for (let i = 0; i < 20 && !(await p.locator('#curl-power').isVisible()); i++) { await p.locator('#interact').dispatchEvent('click'); await sleep(700); }   // Startplatz und Richtung bestätigen, bis der Kraftbalken da ist
  await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = '🥌 Wischen = zielen · Knopf halten = Kraft, loslassen = werfen.'; t.hidden = false; document.getElementById('help').classList.add('show'); });
  await sleep(500);
  const game = await p.evaluate((ELEMS) => { const out = {}; for (const s of ELEMS) { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') continue; const r = e.getBoundingClientRect(); if (r.width >= 1) out[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; } return { els: out, vw: innerWidth, vh: innerHeight }; }, ELEMS);
  const gn = Object.keys(game.els), gbad = [];
  for (let i = 0; i < gn.length; i++) for (let j = i + 1; j < gn.length; j++) { const a = game.els[gn[i]], c = game.els[gn[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) gbad.push(`${gn[i]} × ${gn[j]} (${Math.round(ox)}×${Math.round(oy)}px)`); }
  check(`${name}: Eisstockschießen ohne Überlappungen`, ['#curl-hud', '#curl-power', '#interact'].every((s) => gn.includes(s)) && !gbad.length, gbad.join('; ') || gn.join(' '));
  check(`${name}: Eisstockschießen im sichtbaren Bereich`, gn.every((s) => { const e = game.els[s]; return e.l >= -1 && e.t >= -1 && e.r <= game.vw + 1 && e.b <= game.vh + 1; }));
  await p.screenshot({ path: path.join(out, `layout-curling-${name}.png`) });
  // Dritter Zustand: Schneeballschlacht (Spielstand, Warnpfeile, Wurfknopf, Steuerknüppel, Meldung), danach das Ergebnis mit dem Knopf „Nochmal“
  const measure = () => p.evaluate((ELEMS) => { const out = {}; for (const s of ELEMS) { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') continue; const r = e.getBoundingClientRect(); if (r.width >= 1) out[s] = { l: r.left, r: r.right, t: r.top, b: r.bottom }; } return { els: out, vw: innerWidth, vh: innerHeight }; }, ELEMS);
  const judge = (label, m, need) => {
    const n = Object.keys(m.els).filter((s) => s !== '#cross'), bad = [];
    for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = m.els[n[i]], c = m.els[n[j]], ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (ox > 3 && oy > 3) bad.push(`${n[i]} × ${n[j]} (${Math.round(ox)}×${Math.round(oy)}px)`); }
    check(`${name}: ${label} ohne Überlappungen`, need.every((s) => n.includes(s)) && !bad.length, bad.join('; ') || n.join(' '));
    check(`${name}: ${label} im sichtbaren Bereich`, n.every((s) => { const e = m.els[s]; return e.l >= -1 && e.t >= -1 && e.r <= m.vw + 1 && e.b <= m.vh + 1; }));
  };
  await p.evaluate(() => { const w = window.__advent.world; w.curlingStop(); w.snowfightStart(); w.snowfightAI(false); }); await sleep(1500);
  await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = '❄️ Kind antippen oder ❄️ drücken = werfen · hinter den Mauern bist du sicher.'; t.hidden = false; });
  await sleep(400);
  const sf = await measure(); await p.screenshot({ path: path.join(out, `layout-snowfight-${name}.png`) });
  judge('Schneeballschlacht', sf, touch ? ['#sf-hud', '#actions', '#joy', '#look'] : ['#sf-hud']);
  await p.evaluate(() => window.__advent.world.snowfightSpeed(8));
  await p.waitForFunction(() => window.__advent.world.snowfightInfo().phase === 'play', null, { timeout: 60000 });
  await p.evaluate(() => window.__advent.world.snowfightLeft(0.1));
  await p.waitForFunction(() => window.__advent.world.snowfightInfo().phase === 'done', null, { timeout: 60000 });
  await p.evaluate(() => { window.__advent.world.snowfightSpeed(1); const t = document.getElementById('toast'); t.textContent = '🏆 Durchgehalten! 12 Treffer. Neuer Rekord!'; t.hidden = false; }); await sleep(500);
  judge('Ergebnis der Schneeballschlacht', await measure(), ['#sf-hud']);
  await p.screenshot({ path: path.join(out, `layout-snowfight-ende-${name}.png`) });
  // Rennen: Spielstand, Meldung, Steuerknüppel (auf dem Schneemobil an der Startlinie), danach das Ergebnis mit „Nochmal“
  await p.evaluate(() => { const w = window.__advent.world; w.snowfightStop(); const s = w.raceSite().slots.player; w.smPlace(s.x, s.z, s.h); w.setPlayer(s.x + 1.6, s.z - 0.6, 0, -0.1); w.enterSnowmobile(); }); await sleep(500);
  await p.evaluate(() => { window.__advent.world.raceBegin(); window.__advent.world.raceSim(5); const t = document.getElementById('toast'); t.textContent = '🚩 Tor 3 ausgelassen! Zeitstrafe insgesamt: +3 s'; t.hidden = false; }); await sleep(500);
  judge('Rennen', await measure(), touch ? ['#rc-hud', '#joy', '#look', '#toast'] : ['#rc-hud', '#toast']); await p.screenshot({ path: path.join(out, `layout-rennen-${name}.png`) });
  await p.evaluate(() => { const w = window.__advent.world; w.raceAuto({ skill: 1.0, turbo: true }); w.raceSim(62); const t = document.getElementById('toast'); t.textContent = '🏆 Gewonnen! 0:41.8 – neuer Rekord!'; t.hidden = false; }); await sleep(500);
  judge('Ergebnis des Rennens', await measure(), ['#rc-hud']); check(`${name}: Rennen beendet, Knopf „Nochmal“ da`, await p.evaluate(() => !document.getElementById('rc-again').hidden)); await p.screenshot({ path: path.join(out, `layout-rennen-ende-${name}.png`) });
  // Medaillen-Banner zusammen mit der längsten echten Meldung; danach weg damit, denn der Test springt sofort in die Backstube
  await p.waitForFunction(() => !document.getElementById('medal').hidden, null, { timeout: 15000 }); await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = '🏁 Platz 2 von 3. 0:51.8 (mit +3 s Strafe) – neuer Rekord! Ziel: 🥇 Flinks Schwester, 0:51.5 · Sieger: Flink. Revanche?'; t.hidden = false; }); await sleep(400);
  judge('Medaille nach dem Rennen', await measure(), ['#rc-hud', '#medal', '#toast']); await p.screenshot({ path: path.join(out, `layout-medaille-${name}.png`) }); await p.evaluate(() => { document.getElementById('medal').hidden = true; });
  await p.evaluate(() => { const w = window.__advent.world; w.raceStop(); w.exitSnowmobile(true); });
  // Vierter Zustand: in der Backstube (Schritt-Anzeige, Meldung, Steuerknüppel), dann am Verziertisch mit allen Auswahlknöpfen und dem Aktionsknopf
  await p.evaluate(() => { const w = window.__advent.world; w.snowfightStop(); const B = w.features.bakery; w.setPlayer(B.door.x, B.door.z, B.outYaw + Math.PI); w.bakeryEnter(); });
  await p.waitForFunction(() => { const i = window.__advent.world.bakeryInfo(); return i.inside && !i.fading; }, null, { timeout: 120000 }); await sleep(600);
  await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = '🍪 Willkommen in der Backstube! Am Arbeitstisch in der Mitte geht es los: Teig ausrollen, ausstechen, backen, verzieren, einpacken.'; t.hidden = false; });
  await sleep(300); judge('Backstube', await measure(), touch ? ['#bk-hud', '#joy', '#look', '#toast'] : ['#bk-hud', '#toast']); await p.screenshot({ path: path.join(out, `layout-backstube-${name}.png`) });
  await p.evaluate(() => { const w = window.__advent.world; w.bakeryAt(1.9, 0.2, -Math.PI / 2); w.bakeryAct('station', 'deco'); });
  await p.waitForFunction(() => { const i = window.__advent.world.bakeryInfo(); return i.station === 'deco' && !!i.prompt; }, null, { timeout: 60000 }); await sleep(400);
  await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = '🎨 Alle verziert! Jetzt einpacken.'; t.hidden = false; }); await sleep(300);
  judge('Verziertisch', await measure(), ['#bk-hud', '#interact', '#toast']); await p.screenshot({ path: path.join(out, `layout-verzieren-${name}.png`) });
  { const sm = await p.evaluate(() => [...document.querySelectorAll('#bk-choices button, #bk-exit')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).length); if (touch) check(`${name}: Backstube-Knöpfe mindestens 40 px`, !sm, sm + ' zu klein'); }
  await p.evaluate(() => window.__advent.world.bakeryExit(true));
  // Fünfter Zustand: im PolarXpress (Ansage, Knöpfe, Steuerknüppel, Aktionsknopf, Meldung), sitzend und stehend
  await p.evaluate(() => { const w = window.__advent.world; w.setMode('walk'); w.trainEnsure(); });
  await p.waitForFunction(() => window.__advent.world.trainInfo().built, null, { timeout: 120000 });
  await p.evaluate(() => window.__advent.world.trainAct('arrive'));
  await p.waitForFunction(() => { const w = window.__advent.world, i = w.trainInfo(); if (i.state === 'arriving') w.trainAct('now'); return i.state === 'waiting'; }, null, { timeout: 120000, polling: 200 });
  await p.evaluate(() => { const w = window.__advent.world; w.trainAct('board', 0); w.trainAct('sit', 9); w.trainAct('song', 0); });
  await p.waitForFunction(() => !document.getElementById('interact').hidden, null, { timeout: 120000 }); await sleep(300); await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = '🎵 Die Fahrgäste stimmen „Stille Nacht“ an – mit L (oder 🎵) mitsingen!'; t.hidden = false; }); await sleep(300);
  judge('PolarXpress (sitzend)', await measure(), touch ? ['#tr-hud', '#interact', '#joy', '#look', '#toast'] : ['#tr-hud', '#interact', '#toast']); await p.screenshot({ path: path.join(out, `layout-zug-${name}.png`) });
  { const sm = await p.evaluate(() => [...document.querySelectorAll('#tr-btns button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).length); if (touch) check(`${name}: Zug-Knöpfe mindestens 40 px`, !sm, sm + ' zu klein'); }
  await p.evaluate(() => window.__advent.world.trainAct('stand')); await p.waitForFunction(() => !document.getElementById('interact').hidden && !window.__advent.world.trainInfo().seat, null, { timeout: 120000 }); await sleep(300);
  judge('PolarXpress (im Gang)', await measure(), touch ? ['#tr-hud', '#interact', '#joy', '#look'] : ['#tr-hud', '#interact']);
  await p.evaluate(() => window.__advent.world.trainAct('off'));
  check(`${name}: keine JS-Fehler`, !errs.length, errs.join('|')); await ctx.close();
}
await b.close(); srv.kill(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
