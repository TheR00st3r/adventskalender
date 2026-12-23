// Testet das Blockhaus (Standort, Weg, hinein und hinaus, alles im Innenraum, Handyformat):  node tests/cabin.mjs
import { chromium } from 'playwright';
import { GL } from './gl.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'screenshots'); fs.mkdirSync(out, { recursive: true });
const PORT = 3989, BASE = `http://localhost:${PORT}`, TOKEN = 'geheim-test-123', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-cabin-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: TOKEN, CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: tmp }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
let b;
try {
  await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-04' }) });
  b = await chromium.launch({ args: GL });
  const errs = [];
  const open = async (opts) => {
    const p = await (await b.newContext(opts)).newPage(); p.on('pageerror', (e) => errs.push(e.message));
    const W = (fn, a) => p.evaluate(fn, a);
    const boot = async () => { await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500); };
    await boot();
    return { p, W, boot, info: () => W(() => window.__advent.world.cabinInfo()) };
  };
  const { p, W, boot, info } = await open({ viewport: { width: 1100, height: 760 } });

  // ---- Standort und Weg
  const i = await info(), s = i.site, pl = await W(() => window.__advent.world.cabinPlace());
  check('Blockhaus steht', !!pl && i.models.house);
  check('Außerhalb des Dorfes (45–62 m vom Baum)', s.r >= 45 && s.r <= 62, s.r.toFixed(1));
  check('Freier, ebener Bauplatz', s.clear > 0.5 && s.bumps < 0.8, `frei ${s.clear.toFixed(1)} · uneben ${s.bumps.toFixed(2)}`);
  const near = await W(([x, z]) => Math.min(...[...Array(24)].map((_, n) => { const h = window.__advent.world.houseInfo(n + 1); return Math.hypot(h.x - x, h.z - z); })), [s.x, s.z]);
  check('Abstand zu den Türchen-Häusern', near > 10, near.toFixed(1));
  const boards = await W(() => window.__advent.world.villageInfo().ways.boards);
  check('Dorfwegweiser zeigt zum Häuschen', boards.includes('Unser Häuschen'), boards.join(', '));
  const walkTo = async (tx, tz, secs) => { for (let n = 0; n < secs * 3; n++) { const q = await W(() => window.__advent.world.getPlayer()); if (Math.hypot(tx - q.x, tz - q.z) < 0.7) return 0; await W(([tx, tz]) => { const w = window.__advent.world, q = w.getPlayer(); w.setPlayer(q.x, q.z, Math.atan2(-(tx - q.x), -(tz - q.z))); }, [tx, tz]); await p.keyboard.down('KeyW'); await sleep(330); await p.keyboard.up('KeyW'); } const q = await W(() => window.__advent.world.getPlayer()); return Math.hypot(tx - q.x, tz - q.z); };
  const ways = await W(() => window.__advent.world.waysInfo()), home = ways.find((w) => w.style === 'cabin'), rail = ways.find((w) => w.style === 'station'), trunk = ways.find((w) => w.style === 'stamm');
  check('Geschwungene Wege zum Häuschen und zum Bahnhof', [home, rail].every((w) => { if (!w) return false; const a = w.pts[0], b = w.pts[w.pts.length - 1], dx = b.x - a.x, dz = b.z - a.z; return Math.max(...w.pts.map((q) => Math.abs((q.x - a.x) * dz - (q.z - a.z) * dx) / Math.hypot(dx, dz))) > 0.8; }), ways.map((w) => w.style + ' ' + w.len.toFixed(1) + ' m').join(', '));
  const follow = async (w) => { await W(([x, z]) => { const wd = window.__advent.world; wd.setMode('walk'); wd.setPlayer(x, z, 0); }, [w.pts[0].x, w.pts[0].z]); await sleep(400); let worst = 0; for (let n = 2; n < w.pts.length; n += 2) worst = Math.max(worst, await walkTo(w.pts[n].x, w.pts[n].z, 5)); return worst; };
  const r0 = await follow(trunk); check('Stammweg bis zur Gabelung frei begehbar', r0 < 0.8, r0.toFixed(2));
  const r1 = await follow(rail); check('Bahnhofsweg frei begehbar', r1 < 0.8, r1.toFixed(2));
  const rest = Math.max(await follow(home), await walkTo(pl.door.x, pl.door.z, 8));
  check('Zu Fuß vom Ringweg bis zur Tür', rest < 0.8, rest.toFixed(2));
  { const k = Math.cos(s.rot), n = Math.sin(s.rot), w0 = { x: s.x + 3.5 * k, z: s.z - 3.5 * n }; await W(([x, z]) => window.__advent.world.setPlayer(x, z, 0), [w0.x, w0.z]); await sleep(500);   // mitten in der Seitenwand
    const q = await W(() => window.__advent.world.getPlayer()), lx = (q.x - s.x) * k - (q.z - s.z) * n; check('Aus der Wand geschoben', Math.abs(lx) < 3.25 || Math.abs(lx) > 4.0, lx.toFixed(2)); }
  await W(([d, c]) => window.__advent.world.setPlayer(d.x + (d.x - c.x) * 1.6, d.z + (d.z - c.z) * 1.6, Math.atan2(-(c.x - d.x), -(c.z - d.z)), 0.08), [pl.door, pl]); await sleep(1200);
  await p.screenshot({ path: path.join(out, 'cabin-aussen.png') });

  // ---- Tür zu: man kommt nicht hinein; Tür auf: zu Fuß hinein, ohne Abblenden und ohne Sprung
  const c0 = Math.cos(s.rot), s0 = Math.sin(s.rot), wx = (lx, lz) => ({ x: s.x + lx * c0 + lz * s0, z: s.z - lx * s0 + lz * c0 });
  const loc = (q) => { const dx = q.x - s.x, dz = q.z - s.z; return { x: dx * c0 - dz * s0, z: dx * s0 + dz * c0 }; };
  const put = async (lx, lz, tx, tz, pitch = -0.1) => { const o = wx(lx, lz), t2 = wx(tx, tz); await W(([x, z, yaw, pitch]) => { const w = window.__advent.world; w.setMode('walk'); w.setPlayer(x, z, yaw, pitch); }, [o.x, o.z, Math.atan2(-(t2.x - o.x), -(t2.z - o.z)), pitch]); await sleep(500); };
  const here = async () => loc(await W(() => window.__advent.world.getPlayer()));
  const hold = async (secs, key = 'KeyW') => { const track = []; await p.keyboard.down(key); for (let k = 0; k < secs; k += 0.25) { await sleep(250); track.push(await here()); } await p.keyboard.up(key); return track; };
  const shot = async (n) => { await p.screenshot({ path: path.join(out, 'cabin-' + n + '.png') }); };
  await put(0, 6.6, 0, 3.2, 0.0); await shot('aussen-zu');
  check('Knopf an der Tür', (await p.locator('#interact').textContent()).includes('Tür öffnen'), await p.locator('#interact').textContent());
  let tr = await hold(3);
  check('Tür zu sperrt den Weg', tr.at(-1).z > 3.5, 'z ' + tr.at(-1).z.toFixed(2));
  await p.keyboard.press('KeyE'); await sleep(2200);
  let c = await info(); check('Tür steht offen', c.door.open && c.door.k === 1 && c.door.label.includes('schließen'), JSON.stringify(c.door));
  await shot('aussen-offen');
  await W(() => window.__advent.world.cabinEnsure()); await p.waitForFunction(() => window.__advent.world.cabinInfo().loaded, null, { timeout: 60000 }); await sleep(800);
  check('Stube geladen', (await info()).models.room);
  await put(0, 8.5, 0, 0); const fade = []; const all = [];
  await p.keyboard.down('KeyW'); for (let k = 0; k < 9; k += 0.25) { await sleep(250); all.push(await here()); fade.push(await W(() => { const e = document.getElementById('bk-fade'); return !!e && !e.hidden && +e.style.opacity > 0; })); } await p.keyboard.up('KeyW');
  const end = all.at(-1);
  check('Durch die offene Tür in die Stube gelaufen', end.z < 2.6 && Math.abs(end.x) < 1.6, `x ${end.x.toFixed(2)} z ${end.z.toFixed(2)}`);
  check('Unterwegs kein Abblenden', !fade.some(Boolean));
  const step = Math.max(...all.slice(1).map((q, k) => Math.hypot(q.x - all[k].x, q.z - all[k].z)));
  check('Unterwegs kein Sprung (größter Schritt je 0,25 s)', step < 1.6, step.toFixed(2));
  check('Drinnen gemeldet', (await info()).here);
  check('Lichtraster mit Schatten geladen', (await info()).shadows === true);
  await shot('stube');
  const spot = async (name, lx, lz, tx, tz, pitch, word) => { await put(lx, lz, tx, tz, pitch); const l = await p.locator('#interact').isVisible() ? await p.locator('#interact').textContent() : ''; check('Knopf: ' + name, l.includes(word), l); };
  await spot('Küche', 1.9, -1.5, 3.4, -1.5, -0.2, 'Kakao');
  await p.keyboard.press('KeyE'); await sleep(4200);
  c = await info(); check('Kakao gekocht, Becher stehen da', c.sips === 5 && c.mugs === true, 'Schlücke ' + c.sips);
  await spot('Katze', 1.65, -1.55, 1.65, -2.45, -0.6, 'Katze');
  await p.keyboard.press('KeyE'); await sleep(400); check('Katze wacht auf', (await info()).cat > 0);
  { // Graue Katze: spielt ums Haus, solange man drinnen ist; draußen kommt sie angerannt und miaut, ins Haus geht sie nie (auch nicht bei offener Tür)
    const kz = (sec) => W(([sec]) => { const w = window.__advent.world, k = w.graukatze(), r = { bad: 0, hops: 0, ang: new Set(), far: 0 }; let y = k.info().y; for (let i = 0; i < sec * 10; i++) { k.step(0.1); const q = k.info(); if (q.taboo) r.bad++; if (q.y - y > 0.04) r.hops++; y = q.y; r.far = Math.max(r.far, Math.hypot(...q.at)); r.ang.add(Math.floor((Math.atan2(...q.at) + Math.PI) / 1.5708)); } return { ...r, ang: r.ang.size, ...k.info() }; }, [sec]);
    const m0 = await W(() => window.__advent.world.graukatze().info().meows), spiel = await kz(150);
    check('Graue Katze springt ums Haus, nie hinein', spiel.bad === 0 && spiel.hops > 50 && spiel.ang >= 4 && spiel.far < 12 && spiel.meows === m0, JSON.stringify(spiel));
    for (const [n, x, z] of [['vor dem Haus', 0.5, 10], ['hinter dem Haus', 0, -9], ['neben dem Klohäuschen', 9, 1]]) { await W(([x, z]) => { const w = window.__advent.world, q = w.cabinPlace().at(x, z); w.setPlayer(q.x, q.z, 0); }, [x, z]); await sleep(300); const m = await kz(8); check('Graue Katze kommt angerannt und miaut: ' + n, m.dp < 2.6 && m.meows > m0 && m.bad === 0, JSON.stringify(m)); }
    await W(() => { const w = window.__advent.world, q = w.cabinPlace().at(0, 4); w.cabinAct('door'); w.setPlayer(q.x, q.z, 0); }); await sleep(1200); const v = await kz(8);
    await W(() => window.__advent.world.cabinAt(0, 1.6, 0)); await sleep(300); const drin = await kz(30); check('Graue Katze bleibt draußen, auch bei offener Tür', v.bad === 0 && v.dp < 4 && drin.bad === 0, JSON.stringify([v, drin])); await W(() => window.__advent.world.cabinAct('door')); await sleep(900); }
  await spot('Kamin', 0.85, -1.55, 0, -2.8, -0.35, 'Holz');
  await p.keyboard.press('KeyE'); await sleep(700); check('Feuer lodert auf', (await info()).boost > 5);
  await shot('kamin');
  await spot('Fenster', -2.1, -0.4, -3.5, -0.3, -0.1, 'Fenster'); await shot('fenster-innen');
  await spot('Grammophon', -2.2, 1.7, -3.1, 1.15, -0.2, 'Schallplatte');
  await p.keyboard.press('KeyE'); await sleep(800); check('Platte spielt', (await info()).music);
  await p.keyboard.press('KeyE'); await sleep(400); check('Platte hält an', !(await info()).music);
  { const m0 = await W(() => window.__advent.musicInfo()); check('Hintergrundmusik ist standardmäßig da', !!m0 && /sounds\/winter\.mp3$/.test(m0.src), m0 && m0.src);
    await W(() => window.__advent.world.cabinAct('music')); await sleep(1800); const m1 = await W(() => window.__advent.musicInfo()); check('Hintergrundmusik blendet bei der Platte aus', m1.duck < 0.5, 'duck ' + m1.duck.toFixed(2));
    await W(() => window.__advent.world.cabinAct('music')); await sleep(5500); const m2 = await W(() => window.__advent.musicInfo()); check('Hintergrundmusik kommt danach wieder', m2.duck === 1, 'duck ' + m2.duck.toFixed(2));
    check('winter.mp3 erreichbar', (await fetch(BASE + '/sounds/winter.mp3')).ok); }
  { const n = (await info()).songs; await W(() => window.__advent.world.cabinAct('pick')); await W(() => window.__advent.world.cabinAct('pick')); const c2 = await info(); check('Liedauswahl schaltet weiter', n === 4 && c2.songNo === 2, `${c2.songNo}/${n}`);
    await W(() => window.__advent.world.cabinAct('music')); await sleep(800); check('Gewähltes Lied spielt', (await info()).music); await W(() => window.__advent.world.cabinAct('music'));
    for (let k = 1; k <= 4; k++) check('Aufnahme ' + k + ' erreichbar', (await fetch(BASE + `/sounds/grammophon-${k}.mp3`)).ok); }
  await spot('Regal', -2.4, -2.3, -3.4, -2.3, -0.1, 'Regal');
  await put(0, -0.4, 0, 0.4); const q = (await hold(2, 'KeyS')).at(-1); check('Das Sofa ist kein Durchgang', q.z < -0.2 || q.z > 1.1 || Math.abs(q.x) > 1.4, `${q.x.toFixed(2)} ${q.z.toFixed(2)}`);
  await spot('Sofa', 1.8, 0.4, 0, 0.4, -0.3, 'Sofa');
  await p.keyboard.press('KeyE'); await sleep(1400); c = await info(); check('Sitzt auf dem Sofa', c.seated && (await p.locator('#interact').textContent()).includes('Schluck'));
  await shot('sofa');
  await p.keyboard.press('KeyE'); await sleep(500); check('Ein Schluck weniger', (await info()).sips === 4);
  // Bretle vom Sofa aus: Blick auf den Teller, naschen, leeren, auffüllen
  { const clamp = (v) => Math.max(-150, Math.min(150, v)), label = async () => (await p.locator('#interact').isVisible()) ? p.locator('#interact').textContent() : '', drag = async (dx, dy) => { await p.mouse.move(550, 380); await p.mouse.down(); await p.mouse.move(550 + dx / 2, 380 + dy / 2); await p.mouse.move(550 + dx, 380 + dy); await p.mouse.up(); await sleep(200); };
    const goal = async () => { const q = await W(() => { const w = window.__advent.world.getPlayer(); return [w.yaw, w.pitch]; }); return [q[0] - s.rot + 0.24, q[1] + 0.5]; };
    for (let n = 0; n < 40; n++) { const [dy, dp] = await goal(); if (Math.abs(dy) < 0.06 && Math.abs(dp) < 0.06) break; await drag(clamp(dy * 200), clamp(dp * 200)); }
    check('Blick auf den Teller: Bretle statt Schluck', (await label()).includes('Bretle'), await label() + ' ' + (await goal()).map((v) => v.toFixed(2)));
    await shot('teller'); const b0 = await info(); check('Teller ist voll', b0.plate.length === 5 && b0.bretle === 5, JSON.stringify([b0.plate, b0.bretle]));
    await p.keyboard.press('KeyE'); await sleep(550); await shot('bretle'); await p.waitForFunction(() => !window.__advent.world.cabinInfo().eating, null, { timeout: 20000 });
    let b1 = await info(); check('Ein Bretle gegessen', b1.plate.length === 4 && b1.bretle === 4, JSON.stringify([b1.plate, b1.bretle]));
    for (let n = 0; n < 4; n++) { await W(() => window.__advent.world.cabinAct('bretle')); await p.waitForFunction(() => !window.__advent.world.cabinInfo().eating, null, { timeout: 20000 }); }
    await sleep(300); check('Leerer Teller: auffüllen', (await label()).includes('auffüllen') && (await info()).bretle === 0, await label());
    await p.keyboard.press('KeyE'); await sleep(300); b1 = await info(); check('Teller wieder voll', b1.plate.length === 5 && b1.bretle === 5);
    await W(() => window.__advent.world.cabinAct('bretle')); await p.waitForFunction(() => !window.__advent.world.cabinInfo().eating, null, { timeout: 20000 }); }
  await put(0.95, -0.9, 0.31, -0.84, -0.7); await sleep(300); check('Knopf: Bretle am Tischchen', (await p.locator('#interact').textContent()).includes('Bretle')); await shot('tischchen');
  await spot('Sofa', 1.8, 0.4, 0, 0.4, -0.3, 'Sofa'); await p.keyboard.press('KeyE'); await sleep(1400);
  await p.keyboard.press('Escape'); await sleep(500); check('Esc steht auf', !(await info()).seated);
  const album = await W(() => Object.keys(JSON.parse(localStorage.getItem('album') || '{}')));
  check('Sammelheft merkt sich Häuschen, Katze und Sofa', ['home', 'cat', 'sofa'].every((k) => album.includes(k)), album.join(', '));
  // Durch das Fenster: von innen nach draußen und von außen hinein
  await put(-2.0, -0.3, -4.5, -0.3, 0.0); await shot('durchs-fenster-hinaus');
  await put(-6.5, -0.3, -2.5, -0.3, -0.05); await shot('durchs-fenster-hinein');
  await put(-1.8, 7.0, -1.85, 3.2, -0.05); await shot('fenster-vorn');
  const walkW = async (ms) => { await p.keyboard.down('KeyW'); await sleep(ms); await p.keyboard.up('KeyW'); await sleep(300); };
  const KA = 25 * Math.PI / 180, kat = (fx, fz) => { const dx = fx - 5.8, dy = -(fz - 1.5); return [5.8 + dx * Math.cos(KA) + dy * Math.sin(KA), 1.5 - (-dx * Math.sin(KA) + dy * Math.cos(KA))]; };   // Rahmen des gedrehten Klohäuschens -> Haus
  const inK = async () => { const q = (await info()).at, dx = q.x - 5.8, dy = -(q.z - 1.5); return { x: 5.8 + dx * Math.cos(KA) - dy * Math.sin(KA), z: 1.5 - (dx * Math.sin(KA) + dy * Math.cos(KA)) }; };
  const putK = (a, b, pitch) => put(...kat(...a), ...kat(...b), pitch);
  await putK([5.8, 4.6], [5.8, 1.5], -0.02); await shot('klo-zu'); await walkW(2200);
  { const q = await inK(); check('Klohäuschen: bei geschlossener Tür kommt man nicht hinein', q.z > 2.75, `x ${q.x.toFixed(2)} z ${q.z.toFixed(2)}`); }
  await W(() => window.__advent.world.cabinAct('klo')); await sleep(1500); await shot('klo');
  await walkW(2500);
  { const q = await inK(); check('Klohäuschen: bei offener Tür läuft man hinein und bleibt vor der Bank', q.x > 5.2 && q.x < 6.4 && q.z < 2.2 && q.z > 1.3, `x ${q.x.toFixed(2)} z ${q.z.toFixed(2)}`); }
  await putK([5.8, 1.8], [5.8, 4.5], -0.05); await W(() => window.__advent.world.cabinAct('klo')); await sleep(1500); await W(() => window.__advent.world.cabinAct('loo')); await sleep(1800);
  { const i2 = await info(); check('Klohäuschen: man kann sich hinsetzen', i2.seated); }
  await shot('klo-sitzen'); await walkW(600);
  { const i3 = await info(); check('Klohäuschen: Loslaufen steht wieder auf', !i3.seated); }
  await W(() => window.__advent.world.cabinAct('klo')); await sleep(1500);
  await putK([5.8, 2.0], [5.8, 4.5], -0.25); await shot('klo-innen-tuer'); await putK([5.8, 2.0], [5.8, 0.2], -0.55); await shot('klo-innen-bank');
  await W(() => window.__advent.world.cabinAct('klo')); await sleep(1500);
  await putK([4.3, 1.5], [6.0, 1.5], -0.02); await walkW(900);
  { const q = await inK(); check('Klohäuschen: durch die Seitenwand geht es nicht', q.x < 4.9, `x ${q.x.toFixed(2)} z ${q.z.toFixed(2)} Tür ${JSON.stringify((await info()).klo)}`); }
  await put(5.8, 7.5, 0.5, 8.5, -0.1); await shot('klo-weg');
  for (const [n, x, z, tx, tz, pt] of [['ecke-hl', 1.5, 1.0, -3.4, -2.9, 0.1], ['ecke-hr', -1.5, 1.0, 3.4, -2.9, 0.1], ['ecke-vl', 1.5, -1.0, -3.4, 2.9, 0.1], ['ecke-vr', -1.5, -1.0, 3.4, 2.9, 0.1], ['decke', 0, 0, 0, -3, 0.9], ['wand-links', 2.5, 0, -3.5, 0, 0.0], ['wand-rechts', -2.5, 0, 3.5, 0, 0.0], ['wand-vorn', 0, -2, -1.8, 3.1, 0.0]]) { await put(x, z, tx, tz, pt); await shot(n); }
  // Tür von innen schließen
  // ---- Galerie: steile Treppe hinauf, oben umsehen, am Rand gestoppt, wieder hinunter
  { const climb = async (key, secs) => { const t = []; await p.keyboard.down(key); for (let n = 0; n < secs; n += 0.25) { await sleep(250); const q = await info(); t.push([q.lift, q.lvl, q.at.z]); } await p.keyboard.up(key); return t; };
    // put() setzt über setPlayer zurück auf die untere Ebene; oben also mit cabinAt(…, up)
    const putUp = async (lx, lz, tx, tz, pitch = -0.1) => { await W(([x, z, yaw, pt]) => window.__advent.world.cabinAt(x, z, yaw, pt, 1), [lx, lz, Math.atan2(-(tx - lx), -(tz - lz)), pitch]); await sleep(500); };
    await put(-1.75, 2.9, -1.75, 0, -0.15); await shot('treppe-unten');
    const up = await climb('KeyW', 3.5), ci = await info();
    check('Treppe hinauf: oben auf der Galerie', ci.lvl === 1 && ci.lift > 2.4, `lvl ${ci.lvl} Höhe ${ci.lift.toFixed(2)} z ${ci.at.z.toFixed(2)}`);
    check('Treppe: Höhe steigt stetig, ohne Sprung', up.every((q, n) => n === 0 || Math.abs(q[0] - up[n - 1][0]) < 1.3), up.map((q) => q[0].toFixed(1)).join(' '));
    await putUp(-1.0, -1.0, 1.8, -2.0, -0.35); await shot('galerie-bett');
    await putUp(0.6, -1.2, -1.6, -2.7, -0.3); await shot('galerie-truhe');
    await putUp(-1.2, -1.6, 0, 3.0, -0.1); await shot('galerie-rand');
    await putUp(0.3, -1.9, 1.5, -2.05, -0.3); { const l = await p.locator('#interact').isVisible() ? await p.locator('#interact').textContent() : ''; check('Knopf: Bett oben', l.includes('Bett'), l);
      await p.keyboard.press('KeyE'); await sleep(2200); const lc = await info(); check('Liegt im Bett unterm Dachfenster', lc.seated && lc.lying && lc.lvl === 1, JSON.stringify({ s: lc.seated, l: lc.lying })); await shot('sternenbett');
      await p.keyboard.down('KeyW'); await sleep(600); await p.keyboard.up('KeyW'); await sleep(300); const lu = await info(); check('Steht wieder auf der Galerie', !lu.seated && lu.lvl === 1 && lu.lift > 2.4, `lvl ${lu.lvl}`); }
    await putUp(0, -1.5, 0, 0.5, 0.0); const edge = (await hold(2)).at(-1); check('Galerie-Rand hält auf', edge.z < -0.5 && (await info()).lvl === 1, `z ${edge.z.toFixed(2)}`);
    await putUp(-1.75, -1.0, -1.75, 1.5, -0.3); const down = await climb('KeyW', 3.5), cd = await info();
    check('Treppe hinunter: wieder unten', cd.lvl === 0 && cd.lift < 0.01 && cd.at.z > 1.7, `lvl ${cd.lvl} Höhe ${cd.lift.toFixed(2)} z ${cd.at.z.toFixed(2)}`);
    await put(-1.75, -1.6, -1.75, 1.5, 0.0); const back = (await hold(2)).at(-1); check('Von hinten kommt man nicht auf die Treppe', (await info()).lvl === 0 && (await info()).lift < 0.01 && back.z < -0.2, `z ${back.z.toFixed(2)}`); }
  await put(0.1, 2.0, 0, 3.2, 0.0); check('Knopf zum Schließen von innen', (await p.locator('#interact').textContent()).includes('Tür schließen'), await p.locator('#interact').textContent());
  await p.keyboard.press('KeyE'); await sleep(2200); check('Tür ist wieder zu', !(await info()).door.open);
  await shot('tuer-innen');

  // ---- Zustand bleibt
  await boot(); c = await info(); check('Kakao bleibt gespeichert', c.sips === 4, `Schlücke ${c.sips}`);
  check('Teller bleibt gespeichert', c.plate.length === 4, String(c.plate));
  // Leerer Teller und zwei selbst gebackene im Beutel: die liegen danach obenauf, der Beutel ist leer
  await W(() => { localStorage.setItem('cabin', JSON.stringify({ ...JSON.parse(localStorage.getItem('cabin')), plate: [] })); localStorage.setItem('bakery', JSON.stringify({ ...JSON.parse(localStorage.getItem('bakery') || '{}'), bag: [{ s: 'star', g: 'golden', d: 0 }, { s: 'heart', g: 'burnt', d: 1 }] })); });
  await boot(); await W(() => window.__advent.world.cabinAct('bretle')); c = await info(); check('Selbst gebackene kommen auf den Teller', c.plate.join() === 'keks,keks,keks,golden,burnt', c.plate.join());
  check('Beutel ist danach leer', await W(() => JSON.parse(localStorage.getItem('bakery')).bag.length === 0));

  // ---- Handy hochkant
  const m = await open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  await m.W(() => window.__advent.world.cabinEnsure()); await m.p.waitForFunction(() => window.__advent.world.cabinInfo().loaded, null, { timeout: 60000 });
  await m.W(([x, z, yaw]) => { const w = window.__advent.world; w.setMode('walk'); w.setPlayer(x, z, yaw, -0.3); }, [wx(1.8, 0.4).x, wx(1.8, 0.4).z, Math.atan2(-(wx(0, 0.4).x - wx(1.8, 0.4).x), -(wx(0, 0.4).z - wx(1.8, 0.4).z))]); await sleep(900);
  const box = await m.p.locator('#interact').boundingBox();
  check('Handy: Knopf passt ins Bild', !!box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 760);
  await m.p.locator('#interact').tap(); await sleep(1500); check('Handy: Antippen setzt aufs Sofa', (await m.info()).seated);
  await m.p.screenshot({ path: path.join(out, 'cabin-handy.png') });

  check('Keine Skriptfehler', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { console.log('FAIL Abbruch ' + e.message); fails++; }
await b?.close(); srv.kill();
console.log(fails ? fails + ' Fehler' : 'Alles in Ordnung'); process.exit(fails ? 1 : 0);
