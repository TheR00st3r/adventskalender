// Freischaltung der Winteraktivitäten (public/js/unlocks.js): je Schlüssel einen Tag davor und am Tag, live in beide Richtungen ohne Neuladen,
// eigene Tage aus config.json, Admin-Seite speichert sie, Zurückstellen mitten in einer Aktivität, Hinweisschilder (auch am Handy im Hochformat).
//   node tests/unlocks.mjs        (Screenshots FS-* landen in ../screenshots; eigener Server mit Kopie von content.example)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-fs-')), content = path.join(tmp, 'content');
fs.cpSync(path.join(root, 'content.example'), content, { recursive: true });   // eigene Kopie: der Test schreibt config.json
const PORT = 3972, BASE = `http://localhost:${PORT}`, TOKEN = 't', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: content, DATA_DIR: path.join(tmp, 'data') }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const H = { 'x-admin-token': TOKEN, 'Content-Type': 'application/json' };
const setDate = (d) => fetch(BASE + '/api/admin/date', { method: 'POST', headers: H, body: JSON.stringify({ date: d }) });
const readCfg = () => JSON.parse(fs.readFileSync(path.join(content, 'config.json'), 'utf8'));
const putCfg = (c) => fetch(BASE + '/api/admin/config', { method: 'PUT', headers: H, body: JSON.stringify(c) });
const DAYS = { krippe: 1, skate: 4, train: 6, bakery: 8, curling: 10, snowfight: 12, grove: 13, sleigh: 16, nordpol: 24 };
const SIGNED = ['skate', 'bakery', 'curling', 'snowfight', 'grove', 'sleigh'];

// ---- Server: Prüfung beim Speichern ----
{
  const base = readCfg();
  check('Speichern: unbekannte Aktivität abgelehnt', (await putCfg({ ...base, freischaltung: { zug: 3 } })).status === 400);
  check('Speichern: Tag 25 abgelehnt', (await putCfg({ ...base, freischaltung: { skate: 25 } })).status === 400);
  check('Speichern: Bruchzahl abgelehnt', (await putCfg({ ...base, freischaltung: { skate: 4.5 } })).status === 400);
  check('Speichern: keine Liste', (await putCfg({ ...base, freischaltung: [4] })).status === 400);
  check('Speichern: 0 und 1..24 erlaubt', (await putCfg({ ...base, freischaltung: { skate: 0, train: 24 } })).ok && readCfg().freischaltung.train === 24);
  await putCfg(base);   // zurück auf Standard (ohne freischaltung)
  check('Ohne Eintrag: Standard', readCfg().freischaltung === undefined);
}

const b = await chromium.launch({ args: GL });
const errs = [];
async function openPage(opts = { viewport: { width: 1100, height: 760 } }, url = '/?skipintro', init) {
  const ctx = await b.newContext(opts); if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto(BASE + url); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(1200);
  return p;
}
// Lage des Dorfes (nichts darf sich durch die Sperre verschieben): Bäume, Felsen, Häuser, Dinge, Schneemobil, Wäldchen, Schlitten, Arena, Backstube
const layout = (p) => p.evaluate(() => { const w = window.__advent.world, r = (v) => Math.round(v * 1000) / 1000, g = w.groveInfo();
  return JSON.stringify({ trees: w.treeSpots().map((t) => [r(t.x), r(t.z), r(t.r)]), rocks: w.rockSpots().map((t) => [r(t.x), r(t.z)]), houses: [...Array(24)].map((_, i) => { const h = w.houseInfo(i + 1); return [r(h.x), r(h.z)]; }),
    things: w.features.things.map((t) => [r(t.x), r(t.z), t.label]), sm: [r(w.smInfo().x), r(w.smInfo().z)], grove: g.spots.map((s) => [r(s.x), r(s.z)]).concat(g.slots.map((s) => [r(s.x), r(s.z)]), [[r(g.table.x), r(g.table.z)]]),
    ride: [r(w.rideInfo().x), r(w.rideInfo().z)], sf: w.features.snowfight, bk: w.features.bakery, cu: w.features.curling, stars: [0, 1, 2, 3, 4, 5, 6].map((i) => { const s = w.starPos(i); return [r(s.x), r(s.z)]; }) }); });
try {
  await setDate('2026-12-03');
  // Plätzchen im Beutel (Zähler 🍪 muss mit der Backstube verschwinden und wiederkommen)
  const p = await openPage(undefined, '/?skipintro', () => {
    // Große Karte: welche Zeichen (Farbe|Radius) hat das zuletzt vollständig gemalte Bild? (Eisstock #3a72d8|10, Backstube #c8873c|11, Schneeball #eef5ff|11, Bahnhof #8e1d26|rr)
    { const P = CanvasRenderingContext2D.prototype, mm = (c) => c.canvas?.id === 'bigmap'; window.__mm = { cur: new Set(), last: new Set() };
      const ar = P.arc; P.arc = function (x, y, r, ...a) { if (mm(this)) window.__mm.cur.add(this.fillStyle + '|' + r); return ar.call(this, x, y, r, ...a); };
      const rr = P.roundRect; P.roundRect = function (...a) { if (mm(this)) window.__mm.cur.add(this.fillStyle + '|rr'); return rr.apply(this, a); };
      const cl = P.clearRect; P.clearRect = function (...a) { if (mm(this)) { window.__mm.last = window.__mm.cur; window.__mm.cur = new Set(); } return cl.apply(this, a); }; }
    if (!localStorage.getItem('bakery')) localStorage.setItem('bakery', JSON.stringify({ stage: 'roll', bag: [{ s: 'star', g: 'golden', d: 1 }, { s: 'heart', g: 'pale', d: 0 }], given: 0, batches: 1 })); });
  const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.lockInfo());
  const label = async () => (await p.locator('#interact').isVisible()) ? await p.locator('#interact').innerText() : '';
  const toast = async () => (await p.locator('#toast').isVisible()) ? await p.locator('#toast').innerText() : '';
  const day = async (d) => { await setDate('2026-12-' + String(d).padStart(2, '0')); await W(() => window.__checkNewDay()); await poll(async () => (await W(() => window.__advent.world.unlocks().upTo)) === d, 10000); await sleep(250); };
  const origin = await W(() => performance.timeOrigin), layout3 = await layout(p);
  const shot = async (n) => { await sleep(500); await p.screenshot({ path: path.join(shots, 'FS-' + n + '.png') }); };
  // Große Karte öffnen: Zeichen des letzten vollständigen Bildes, danach wieder schließen; Hinweise der Dorfbewohner (nur am Öffnungstag)
  const minimap = async () => { await W(() => { window.__advent.world.setMode('walk'); window.__mm.last = new Set(); window.__openMap(); }); await sleep(300); const r = await W(() => [...window.__mm.last]); minimap.kb = await W(() => 1200 / 900 * Math.max(1, Math.min(2.6, 700 / document.getElementById('bigmap').getBoundingClientRect().width))); await W(() => { window.__closeMap(); }); return r; };   // Radien hängen am Kartenmaßstab
  const hintKeys = () => W(async () => { const { UNLOCKS } = await import('/js/unlocks.js'), h = window.__advent.hints(); return UNLOCKS.filter((u) => u.hint && h.includes(u.hint)).map((u) => u.key); });
  const sign = async (k) => (await info()).signs.find((s) => s.key === k);
  // vor das Schild stellen (bzw. dorthin, wo es bei Sperre steht), Blick darauf
  const faceSign = async (k, dist = 3.0, pitch = -0.14) => { const s = await sign(k); await W(([x, z, yaw, pi]) => { const w = window.__advent.world; w.setMode('walk'); w.setPlayer(x, z, yaw, pi); }, [s.x + s.nx * dist, s.z + s.nz * dist, Math.atan2(s.nx, s.nz), pitch]); await sleep(400); return s; };

  check('3.12.: alle gelisteten Aktivitäten gesperrt', Object.entries((await info()).open).every(([k, o]) => o === (k === 'krippe')), JSON.stringify((await info()).open));
  { const i = await info(); check('3.12.: Schlittschuhe, Eisloch, Schlitten, Wäldchen-Tisch/Ständer/Schild weg', !i.skates && !i.fishing && !i.sleigh && i.grove.every((v) => !v)); check('3.12.: Module gesperrt', Object.values(i.mods).every(Boolean), JSON.stringify(i.mods));
    check('3.12.: alle sechs Schilder stehen', SIGNED.every((k) => i.signs.find((s) => s.key === k)?.visible), i.signs.map((s) => s.key + ':' + s.visible).join(' '));
    check('3.12.: kein Ding einer gesperrten Aktivität ansprechbar', i.things.every((t) => t.off || t.lock === 'krippe'), i.things.filter((t) => !t.off && t.lock !== 'krippe').map((t) => t.label).join(', '));
    check('3.12.: Plätzchen-Zähler ausgeblendet (Beutel bleibt gespeichert)', !i.bag && (await W(() => JSON.parse(localStorage.getItem('bakery')).bag.length)) === 2); }
  // Hilfe zeigt Gesperrtes nicht
  { await p.locator('#btn-help').dispatchEvent('click'); await sleep(300); const t = await p.locator('#modal-body').innerText();
    check('Hilfe am 3.12.: keine gesperrten Aktivitäten, Hinweis „Bald im Dorf“', !/Schlittschuhlaufen|Eisstockschießen|Schneeballschlacht|Backstube|PolarXpress|Nordpol|Rentierschlitten|selbst schlagen/.test(t) && /Bald im Dorf/.test(t) && /Schneemobil/.test(t));
    await p.locator('#modal-close').click(); await sleep(200); }

  // ---- Schilder (gesperrt) mit Screenshot, Knopf und Hinweis ----
  for (const k of SIGNED) {
    const s = await faceSign(k, k === 'bakery' ? 4.2 : 3.0, k === 'bakery' ? -0.05 : -0.14);
    await shot(k + '-zu');
    await W(([x, z]) => { const w = window.__advent.world, q = w.getPlayer(); w.setPlayer(x, z, q.yaw, q.pitch); }, [s.thing.x + s.nx * 1.2, s.thing.z + s.nz * 1.2]);
    const ok = await poll(async () => (await label()).includes('Ab dem ' + DAYS[k] + '.12.'), 4000);
    check(k + ': Knopf „🔒 Ab dem ' + DAYS[k] + '.12.“ am Schild', ok, await label());
    await p.keyboard.press('KeyE'); await sleep(250);
    check(k + ': Hinweis nennt Tag, nicht das Thema', (await toast()).includes('ab dem ' + DAYS[k] + '. Dezember') && !/Schlittschuh|Backstube|Eisstock|Schneeball|Christbaum|Rentier/.test(await toast()), await toast());
  }
  // gesperrte Aktivitäten lassen sich auch über die Welt nicht starten
  await W(() => { const w = window.__advent.world; w.startSkate(); w.startFishing(); w.curlingStart(); w.snowfightStart(); w.bakeryEnter(); w.startRide(); });
  await sleep(500);
  { const w = await W(() => { const w = window.__advent.world; return { sk: w.skateInfo().on, fi: w.fishInfo().on, cu: w.curlingInfo().on, sf: w.snowfightInfo().on, bk: w.bakeryInfo().on }; });
    check('Gesperrt: nichts startet (Schlittschuhe, Angel, Eisstock, Schneeball, Backstube, Schlitten)', !w.sk && !w.fi && !w.cu && !w.sf && !w.bk, JSON.stringify(w)); }
  // Bahnhof: Zug kommt nicht, Tafel nennt die Fahrten mit Tag
  await W(() => window.__advent.world.trainEnsure()); await poll(() => W(() => window.__advent.world.trainInfo().built), 120000);
  { const st = await W(() => window.__advent.world.features.train.station); await W(([x, z]) => window.__advent.world.setPlayer(x, z + 12, 0, -0.05), [st.x, st.z]); }
  await W(() => window.__advent.world.trainAct('arrive')); await sleep(3000);
  { const t = await W(() => window.__advent.world.trainInfo()), bi = await W(() => window.__advent.world.trainBoard());
    check('Zug gesperrt: kein Zug kommt, auch nicht auf Anforderung', t.state === 'away' && !t.visible, t.state);
    check('Tafel: Rundfahrten ab dem 6., Nordpol am 24.', bi.dates.village === 6 && bi.dates.northPole === 24 && !bi.villageOpen && !bi.now, JSON.stringify(bi)); }
  { const st = await W(() => window.__advent.world.features.train.station); await W(([x, z]) => { const w = window.__advent.world; w.setMode('orbit'); w.lookAtPoint(x, z, 16, 6); }, [st.x, st.z]); await shot('train-zu'); await W(() => window.__advent.world.setMode('walk')); }

  // Zugansagen nennen nur Freigeschaltetes
  { const r = await W(async () => { const { SIGHTS, sightText } = await import('/js/train.js'), only = (...ks) => (k) => ks.includes(k), P = SIGHTS.find((g) => g.id === 'pond'), B = SIGHTS.find((g) => g.id === 'bakery');
      return { p0: sightText(P, only()), p1: sightText(P, only('skate')), p2: sightText(P, only('skate', 'curling')), b0: sightText(B, only()), b1: sightText(B, only('bakery')) }; });
    check('Zugansagen nennen nur Freigeschaltetes (Teich, Backstube)', !/Schlittschuh|Eisstock/.test(r.p0) && /Schlittschuh/.test(r.p1) && !/Eisstock/.test(r.p1) && /Eisstock/.test(r.p2) && !/Backstube/.test(r.b0) && /Backstube/.test(r.b1), JSON.stringify(r)); }
  // ---- je Schlüssel: Tag davor und am Tag, vorwärts und rückwärts, ohne Neuladen ----
  const dates = [...new Set(Object.values(DAYS).flatMap((d) => [d - 1, d]))].filter((d) => d > 0).sort((a, b) => a - b);
  const expect = (d) => Object.fromEntries(Object.entries(DAYS).map(([k, v]) => [k, d >= v]));
  for (const dir of ['vorwärts', 'rückwärts']) {
    let bad = [];
    for (const d of dir === 'vorwärts' ? dates : [...dates].reverse()) {
      await day(d); const i = await info(), e = expect(d);
      for (const k in e) {
        if (i.open[k] !== e[k]) bad.push(d + '.' + k + ':open');
        if (SIGNED.includes(k) && i.signs.find((s) => s.key === k).visible !== !e[k]) bad.push(d + '.' + k + ':schild');
        if (i.things.some((t) => t.lock === k && t.off === e[k])) bad.push(d + '.' + k + ':ding');
        if (k in i.mods && i.mods[k] !== !e[k]) bad.push(d + '.' + k + ':modul');
      }
      if (i.skates !== e.skate || i.fishing !== e.skate) bad.push(d + '.skate:objekte');
      if (i.sleigh !== e.sleigh) bad.push(d + '.sleigh:objekte');
      if (i.grove.some((v) => v !== e.grove)) bad.push(d + '.grove:objekte');
      if (i.bag !== e.bakery) bad.push(d + '.bakery:zähler');
      { const m = await minimap(), kb = minimap.kb;
        const has = (col, r) => m.some((s) => s.startsWith(col + '|') && (r == null || Math.abs(parseFloat(s.split('|')[1]) - r) < 0.05)), got = { curling: has('#3a72d8', 11.25 * 1200 / 900), bakery: has('#c8873c'), snowfight: has('#3a72d8', 13 * kb), train: has('#8e1d26') };
        for (const k in got) if (got[k] !== e[k]) bad.push(d + '.' + k + ':karte');
        if (m.length < 5) bad.push(d + ':karte-leer');   // Häuser (Nummern) müssen immer da sein: sonst wurde nichts gemalt
        const hs = (await hintKeys()).sort().join(), hw = Object.keys(DAYS).filter((k) => DAYS[k] === d && k !== 'nordpol').sort().join(); if (hs !== hw) bad.push(d + ':hinweis[' + hs + '≠' + hw + ']'); }
    }
    check('Freischaltung ' + dir + ' über ' + dates.join(', ') + ': Objekte, Dinge, Schilder, Module, Zähler stimmen', !bad.length, bad.slice(0, 12).join(' '));
  }
  check('Kein Neuladen der Seite', origin === await W(() => performance.timeOrigin));
  // neuer Tag: Hinweis „Neu im Dorf“
  await day(3); await day(4);
  check('Neuer Tag 4.12.: Hinweis „Neu im Dorf: Schlittschuhlaufen“', /Neu im Dorf.*Schlittschuh/.test(await toast()), await toast());
  await day(24); { await p.locator('#btn-help').dispatchEvent('click'); await sleep(300); const t = await p.locator('#modal-body').innerText();
    check('Hilfe am 24.12.: alles erklärt, kein „Bald im Dorf“', /Schlittschuhlaufen/.test(t) && /Eisstockschießen/.test(t) && /Backstube/.test(t) && /PolarXpress/.test(t) && /Nordpol/.test(t) && /Rentierschlitten/.test(t) && !/Bald im Dorf/.test(t)); await p.locator('#modal-close').click(); await sleep(200); }

  // Dorfbewohner erzählen am Öffnungstag davon (Klick auf Figuren in der Übersicht, bis die Sprechblase den Hinweis enthält); am Tag danach nicht mehr
  const villagerSays = async (re, tries) => { await W(() => window.__advent.world.setMode('orbit')); let hit = false;
    for (let n = 0; n < tries && !hit; n++) { const i = n % 9, { x, z } = await W((i) => window.__advent.world.figureXZ(i), i); await W(([x, z]) => window.__advent.world.lookAtPoint(x, z, 5, 2.5), [x, z]); await sleep(80);
      const fp = await W((i) => window.__advent.world.figurePos(i), i); await p.mouse.click(fp.x, fp.y); await sleep(100); if (await p.locator('#modal').isVisible()) await p.locator('#modal-close').click();   // Klick traf ein Türchen dahinter
      hit = (await p.evaluate(() => [...document.querySelectorAll('.bubble span')].map((e) => e.textContent))).some((t) => re.test(t)); }
    await W(() => window.__advent.world.setMode('walk')); return hit; };
  await day(8); check('Am 8.12.: ein Dorfbewohner erzählt von der Backstube', await villagerSays(/Backstube/, 150));
  await day(9); { const h = await W(() => window.__advent.hints()); check('Am 9.12.: kein Hinweis auf die Backstube mehr', !h.some((t) => /Backstube/.test(t)), h.join(' | ')); }

  // ---- offene Gegenstücke (Screenshots) ----
  for (const k of SIGNED) { await faceSign(k, k === 'bakery' ? 4.2 : 3.0, k === 'bakery' ? -0.05 : -0.14); await shot(k + '-offen'); }
  { const st = await W(() => window.__advent.world.features.train.station); await W(([x, z]) => window.__advent.world.setPlayer(x, z + 12, 0, -0.05), [st.x, st.z]); }
  await W(() => window.__advent.world.trainAct('arrive'));
  check('Offen: Zug kommt', await poll(async () => { const t = await W(() => window.__advent.world.trainInfo()); if (t.state === 'arriving') await W(() => window.__advent.world.trainAct('now')); return t.state === 'waiting'; }, 60000));
  { const st = await W(() => window.__advent.world.features.train.station); await W(([x, z]) => { const w = window.__advent.world; w.setMode('orbit'); w.lookAtPoint(x, z, 16, 6); }, [st.x, st.z]); await shot('train-offen'); await W(() => window.__advent.world.setMode('walk')); }

  // ---- Zurückstellen mitten in einer Aktivität: sauber beenden ----
  const W2 = (fn) => W(fn);
  // Schlittschuhe
  await day(4); await W(() => window.__advent.world.startSkate()); await poll(() => W2(() => window.__advent.world.skateInfo().on), 3000);
  await day(3); { const s = await W(() => ({ on: window.__advent.world.skateInfo().on, flip: document.getElementById('act-flip').hidden })); check('Zurück auf 3.12. beim Schlittschuhlaufen: ausgezogen', !s.on && s.flip && /erst wieder ab dem 4\. Dezember/.test(await toast()), await toast()); }
  // Angeln
  await day(4); await W(() => window.__advent.world.startFishing()); await sleep(300); const fishOn = await W(() => window.__advent.world.fishInfo().on);
  await day(3); check('Zurück beim Eisfischen: Angel weg', fishOn && !(await W(() => window.__advent.world.fishInfo().on)));
  // Backstube (drinnen)
  await day(8); await W(() => { const w = window.__advent.world, B = w.features.bakery; w.setPlayer(B.door.x, B.door.z, B.outYaw + Math.PI); w.bakeryEnter(); });
  const inside = await poll(() => W2(() => { const i = window.__advent.world.bakeryInfo(); return i.inside && !i.fading; }), 120000);
  await day(7); { const i = await W(() => ({ b: window.__advent.world.bakeryInfo(), cls: document.body.classList.contains('bakery'), p: window.__advent.world.getPlayer() })), d = await W(() => window.__advent.world.features.bakery.door);
    check('Zurück auf 7.12. in der Backstube: draußen vor der Tür', inside && !i.b.on && !i.b.inside && !i.cls && Math.hypot(i.p.x - d.x, i.p.z - d.z) < 0.6, JSON.stringify({ on: i.b.on, inside: i.b.inside })); }
  // Eisstockschießen
  await day(10); await W(() => window.__advent.world.curlingStart()); await sleep(400); const curlOn = await W(() => window.__advent.world.curlingInfo().on);
  await day(9); check('Zurück beim Eisstockschießen: Spiel beendet, Anzeige weg', curlOn && !(await W(() => window.__advent.world.curlingInfo().on)) && !(await p.locator('#curl-hud').isVisible()));
  // Schneeballschlacht
  await day(12); await W(() => window.__advent.world.snowfightStart()); await sleep(400); const sfOn = await W(() => window.__advent.world.snowfightInfo().on);
  await day(11); check('Zurück bei der Schneeballschlacht: beendet, Anzeige weg', sfOn && !(await W(() => window.__advent.world.snowfightInfo().on)) && !(await p.locator('#sf-hud').isVisible()));
  // Axt in der Hand
  await day(13); { const g = await W(() => window.__advent.world.groveInfo()); await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0, -0.3), [g.stand.axe.x, g.stand.axe.z]); await sleep(300); await W(() => window.__advent.world.interact()); await sleep(300); }
  const axe = (await W(() => window.__advent.world.groveInfo())).tool;
  await day(12); { const g = await W(() => window.__advent.world.groveInfo()); check('Zurück mit der Axt in der Hand: Werkzeug weg, Hand leer', axe === 'axe' && g.tool === null && !g.hand && g.item === null, axe + ' -> ' + g.tool); }
  // Rentierschlitten
  await day(16); await W(() => window.__advent.world.startRide()); await sleep(1500); const rideOn = await W(() => window.__advent.world.rideInfo().on);
  await day(15); { const i = await info(), r = await W(() => window.__advent.world.rideInfo()); check('Zurück im Rentierschlitten: ausgestiegen, Schlitten weg', rideOn && !r.on && !i.sleigh, JSON.stringify(r)); }
  await W(() => window.__advent.world.startRide()); await sleep(300); check('Gesperrt: Schlitten startet nicht', !(await W(() => window.__advent.world.lockInfo().sleigh)));
  // PolarXpress (im Zug)
  const boardTrain = async () => { await W(() => window.__advent.world.trainAct('arrive')); await poll(async () => { const t = await W(() => window.__advent.world.trainInfo()); if (t.state === 'arriving') await W(() => window.__advent.world.trainAct('now')); return t.state === 'waiting'; }, 60000); await W(() => window.__advent.world.trainAct('board', 0)); return poll(() => W2(() => window.__advent.world.trainInfo().on), 5000); };
  await day(6); { const st = await W(() => window.__advent.world.features.train.station); await W(([x, z]) => window.__advent.world.setPlayer(x, z + 12, 0, -0.05), [st.x, st.z]); }
  const onTrain = await boardTrain(); await W(() => window.__advent.world.trainAct('depart')); await sleep(800);
  await day(5); { const t = await W(() => window.__advent.world.trainInfo()); check('Zurück auf 5.12. im Zug: auf dem Bahnsteig, Zug weg', onTrain && !t.on && t.state === 'away' && !t.visible && !(await W(() => document.body.classList.contains('train'))), t.state); }
  // Nordpol-Fahrt (unterwegs im Dorf) -> 23.12.
  await day(24); const onNp = await boardTrain(); const nextNp = (await W(() => window.__advent.world.trainInfo())).next; await W(() => window.__advent.world.trainAct('depart')); await sleep(800);
  const routeNp = (await W(() => window.__advent.world.trainInfo())).route;
  await day(23); { const t = await W(() => window.__advent.world.trainInfo()); check('Zurück auf 23.12. auf der Fahrt zum Nordpol: zurück im Dorf', onNp && nextNp === 'nordpol' && routeNp === 'nordpol' && !t.on && t.next === 'dorf', JSON.stringify({ nextNp, routeNp, on: t.on, next: t.next })); }
  // Datum zurückstellen, während man AM Nordpol steht (nicht nur im Zug): nichts hängt, man landet im Dorf, alles bedienbar
  { await day(24); const st = await W(() => window.__advent.world.features.train.station); await W(([x, z]) => window.__advent.world.setPlayer(x, z + 12, 0, -0.05), [st.x, st.z]);
    const npi = () => W(() => window.__advent.world.npInfo()), tri = () => W(() => window.__advent.world.trainInfo());
    const boarded = await boardTrain(); if ((await tri()).next !== 'nordpol') await p.locator('#tr-btns button[data-k="route:nordpol"]').click();
    await W(() => window.__advent.world.trainAct('depart')); await poll(async () => (await tri()).state === 'ride', 20000); await W(() => window.__advent.world.trainAct('skip', 348));
    const there = await poll(async () => (await npi()).active && (await tri()).route === 'np-hin', 60000);
    { const i = await npi(); await poll(async () => (await npi()).fade === null, 30000); await W((n) => window.__advent.world.trainAct('skip', n), i.s.stop - i.s.start - 20); await W(() => window.__advent.world.trainSpeed(4));
      await poll(async () => { const t = await tri(); return t.state === 'arrived' && t.stop === 'nordpol'; }, 120000); await W(() => window.__advent.world.trainSpeed(1)); }
    await W(() => { const w = window.__advent.world; w.trainAct('stand'); w.trainAct('off'); });
    const here = await poll(async () => (await npi()).here, 10000); await sleep(500);
    await setDate('2026-12-23'); const t0 = Date.now(); await W(() => window.__checkNewDay());
    const back = await poll(async () => { const n = await npi(); return !n.here && !n.active && !n.open; }, 15000), took = Date.now() - t0;
    await sleep(1200); const t = await tri(), cls = await W(() => ['nordpol', 'train'].filter((c) => document.body.classList.contains(c))), pl = await W(() => window.__advent.world.getPlayer());
    check('Am Nordpol angekommen (Vorbereitung)', boarded && there && here);
    check('Zurück auf 23.12. am Nordpol: sofort im Dorf (kein Hängen, kein Nordpol-Zustand)', back && took < 10000 && !t.on && !cls.length, JSON.stringify({ back, took, on: t.on, state: t.state, cls }));
    check('… auf dem Bahnsteig des Dorfbahnhofs, Zug weg', Math.hypot(pl.x - st.x, pl.z - st.z) < 30 && Math.abs(pl.x) < 90 && Math.abs(pl.z) < 90 && t.state === 'away', JSON.stringify(pl));
    check('… mit Hinweis, dass es erst wieder ab dem 24. Dezember geht', /ab dem 24\. Dezember/.test(await toast()) || /Nordpol/.test(await toast()), await toast());
    let moved = 0; for (const key of ['KeyS', 'KeyW', 'KeyA', 'KeyD']) { if (moved > 1.0) break; const x0 = await W(() => window.__advent.world.getPlayer()); await p.keyboard.down(key); await sleep(900); await p.keyboard.up(key); const x1 = await W(() => window.__advent.world.getPlayer()); moved = Math.hypot(x1.x - x0.x, x1.z - x0.z); }   // Bahnsteig: nicht jede Richtung ist frei
    check('… man kann wieder laufen', moved > 1.0, 'bewegt ' + moved.toFixed(2) + ' m');
    check('… Nordpol ist gesperrt, Zug fährt nur noch die Dorfrunde', !(await npi()).open && (await W(() => window.__advent.world.trainBoard())).dates.northPole === 24);
    await day(24); const t2 = await W(() => window.__advent.world.trainBoard()); check('Wieder am 24.12.: Nordpol wieder offen', (await npi()).open && !!t2); await day(3); }
  check('Kein Neuladen der Seite (auch beim Zurückstellen)', origin === await W(() => performance.timeOrigin));

  // ---- eigene Tage aus config.json (live, ohne Neuladen) ----
  { const base = readCfg(); await putCfg({ ...base, freischaltung: { skate: 0, bakery: 2, train: 9, nordpol: 5, sleigh: 0 } });
    await day(3); let i = await info(), bi = await W(() => window.__advent.world.trainBoard());
    check('Eigene Tage am 3.12.: Schlittschuhe (0) und Backstube (2.) offen, Zug (9.) zu', i.open.skate && i.open.bakery && i.open.sleigh && !i.open.train && !i.open.nordpol && i.skates && i.sleigh, JSON.stringify(i.open));
    check('Eigene Tage: Nordpol vor dem Zug -> mit dem Zug am 9.; Tafel zeigt den 9.', bi.dates.village === 9 && bi.dates.northPole === 9, JSON.stringify(bi.dates));
    check('Eigene Tage: Schild am Eisstock zeigt Standard (10.)', (await sign('curling')).thing.label.includes('10.12.'));
    await day(9); i = await info(); check('Eigene Tage am 9.12.: Zug und Nordpol offen', i.open.train && i.open.nordpol);
    await putCfg({ ...base, freischaltung: { curling: 5 } }); await day(5); i = await info();
    check('Tag geändert: Eisstock jetzt am 5. offen', i.open.curling && !(await sign('curling')).visible);
    await day(4); check('… und am 4. Schild mit neuem Tag', (await sign('curling')).visible && (await sign('curling')).thing.label.includes('5.12.'), (await sign('curling')).thing.label);
    await putCfg(base); await day(3); }
  check('Live umgeschaltet: Lage des Dorfes unverändert', layout3 === await layout(p));
  await p.context().close();
  // frisch geladen am 24.12. (alles offen): dieselbe Lage wie am 3.12. (alles gesperrt)
  { await setDate('2026-12-24'); const q = await openPage(); check('Neu geladen am 24. statt am 3.: Lage des Dorfes identisch (Bäume, Felsen, Dinge, Schneemobil, Wäldchen, Sterne …)', layout3 === await layout(q), layout3.length + ' Zeichen'); await q.context().close(); }

  // ---- Admin-Seite: Tage eintragen, speichern, Fehleingaben ----
  {
    const ctx = await b.newContext({ viewport: { width: 1000, height: 900 } }); await ctx.addInitScript((t) => sessionStorage.setItem('adv-token', t), TOKEN);
    const a = await ctx.newPage(); a.on('pageerror', (e) => errs.push('admin: ' + e.message));
    await a.goto(BASE + '/admin#start'); await a.waitForSelector('#unlock-card');
    check('Admin: Abschnitt mit einem Feld je Aktivität', (await a.locator('#unlock-card input').count()) === 9);
    await a.locator('#unlock-card input[data-key="skate"]').fill('7'); await a.locator('#unlock-card input[data-key="nordpol"]').fill('0');
    check('Admin: Hinweis, wenn der Nordpol vor dem Zug läge', /braucht den Zug/.test(await a.locator('#unlock-card').innerText()));
    await poll(async () => readCfg().freischaltung?.skate === 7, 8000);
    check('Admin: gespeichert in config.json (freischaltung)', readCfg().freischaltung?.skate === 7 && readCfg().freischaltung?.nordpol === 0, JSON.stringify(readCfg().freischaltung));
    await a.locator('#unlock-card input[data-key="bakery"]').fill('31'); await sleep(2200);
    check('Admin: Tag 31 wird markiert und nicht gespeichert', (await a.locator('#unlock-card input[data-key="bakery"]').getAttribute('class'))?.includes('bad') && readCfg().freischaltung?.bakery === undefined);
    await a.locator('#unlock-card').screenshot({ path: path.join(shots, 'FS-admin.png') });
    await a.locator('#unlock-card button', { hasText: 'Standard' }).click(); await poll(async () => readCfg().freischaltung === undefined, 8000);
    check('Admin: „Standard-Tage“ entfernt den Eintrag', readCfg().freischaltung === undefined);
    await ctx.close();
  }

  // ---- Handy im Hochformat: Schild an der Backstubentür und am Teich lesbar, Knopf im Bild ----
  {
    await setDate('2026-12-03');
    const ph = await openPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const W3 = (fn, a) => ph.evaluate(fn, a);
    for (const k of ['bakery', 'skate']) {
      const s = (await W3(() => window.__advent.world.lockInfo())).signs.find((x) => x.key === k), dist = 2.0;
      await W3(([x, z, yaw]) => { const w = window.__advent.world; w.setMode('walk'); w.setPlayer(x, z, yaw, -0.1); }, [s.x + s.nx * dist, s.z + s.nz * dist, Math.atan2(s.nx, s.nz)]);
      await sleep(800);
      const lab = (await ph.locator('#interact').isVisible()) ? await ph.locator('#interact').innerText() : '', box = await ph.locator('#interact').boundingBox();
      const sp = await W3(([x, y, z]) => window.__advent.world.trainScreen(x, y, z), [s.x, k === 'bakery' ? s.y - 0.38 : 1.02, s.z]);
      check('Handy: ' + k + '-Schild mittig im Bild, Knopf „🔒 Ab dem …“ sichtbar', sp.on && sp.x > 60 && sp.x < 330 && /Ab dem/.test(lab) && box && box.y + box.height <= 844 && box.x >= 0 && box.x + box.width <= 390, JSON.stringify({ sp, lab, box }));
      await ph.screenshot({ path: path.join(shots, 'FS-phone-' + k + '.png') });
    }
    await ph.context().close();
  }
  check('Keine JavaScript-Fehler', !errs.length, errs.slice(0, 5).join(' | '));
} finally {
  await b.close(); srv.kill();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* egal */ }
}
console.log(fails ? `\n${fails} FEHLER` : '\nAlles bestanden');
process.exit(fails ? 1 : 0);
