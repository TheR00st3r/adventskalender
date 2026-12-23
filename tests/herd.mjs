// Rentierherde (herd.js): Platz im Umland ohne Überschneidungen, zu Fuß erreichbar, Verhalten (äsen, ausweichen, Glöckchen, Fahrzeug, Schneeball), streicheln,
// übernehmen/zurückgeben, wenige Zeichenaufrufe, weit weg ruht sie
//   node tests/herd.mjs        (Screenshots landen in ../screenshots)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3983, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-herd-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const b = await chromium.launch({ args: GL });
try {
  for (const [name, opt] of [['desktop', { viewport: { width: 1100, height: 760 } }], ['handy', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }]]) {
    const p = await (await b.newContext(opt)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Bildfehler|Modell nicht|Nachbearbeitung|Rentierherde|Shader|WebGL/.test(m.text())) errs.push(m.text().slice(0, 400)); });
    await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 120000 }); await sleep(3000);
    await p.evaluate(() => document.getElementById('admin')?.remove());
    const W = (fn, a) => p.evaluate(fn, a), info = () => W(() => window.__advent.world.herdInfo());
    // d Meter vor (x, z) in Richtung Dorf stehen und hinschauen
    const stand = (x, z, d, pitch = -0.1) => W(([x, z, d, pitch]) => { const w = window.__advent.world, l = Math.hypot(x, z), px = x - x / l * d, pz = z - z / l * d; w.setPlayer(px, pz, Math.atan2(-(x - px), -(z - pz)), pitch); }, [x, z, d, pitch]);
    const shot = (s) => p.screenshot({ path: path.join(shots, `HERDE-${name}-${s}.png`) });

    let h = await info();
    const r = Math.hypot(h.site.x, h.site.z);
    check(name + ': Platz 40–75 m vom Dorfzentrum', r >= 42 && r <= 72, r.toFixed(1) + ' m ' + JSON.stringify(h.site));
    check(name + ': 7 Tiere, 2 Kälber, alle auf freiem Grund', h.deer.length === 7 && h.deer.filter((d) => d.calf).length === 2 && h.deer.every((d) => d.walkable));
    // Weide neben der Kota, ein Schiebeschlitten steht an der Hütte
    const near = await W(() => { const f = window.__advent.world.features, s = window.__advent.world.herdInfo().site; return { herd: Math.hypot(s.x - f.kota.x, s.z - f.kota.z), sled: Math.min(...f.kicksleds.map((q) => Math.hypot(q.x - f.kota.x, q.z - f.kota.z))) }; });
    check(name + ': Herde neben der Kota', near.herd < 26, near.herd.toFixed(1) + ' m');
    check(name + ': Schiebeschlitten an der Kota', near.sled > 4 && near.sled < 9, near.sled.toFixed(1) + ' m');
    // Abstand zu allem Festen
    const clash = await W(() => {
      const w = window.__advent.world, h = w.herdInfo(), f = w.features, out = [], near = (n, list, min) => { for (const d of h.deer) for (const q of list) { const x = q.x ?? q[0], z = q.z ?? q[1]; if (Math.hypot(d.x - x, d.z - z) < min + (q.r || 0)) { out.push(n); return; } } };
      near('Bäume', w.treeSpots(), 0.5); near('Felsen', w.rockSpots(), 0.4); near('Gleis', f.train.pts, 5); near('Rennstrecke', f.race.pts, 4); near('Loipe', f.village.loop || [], 2);
      near('Wege', (f.ways || []).flat(), 1.5); near('Teich', [f.pond && { x: f.pond.x0, z: f.pond.z0, r: f.pond.r }].filter(Boolean), 2); near('Blockhaus', [f.cabin].filter(Boolean), 7);
      const v = w.villageInfo(); near('Fuchs', v.foxes, 5); near('Eichhörnchen', v.squirrels, 4);
      for (const d of h.deer) if (w.onPath(d.x, d.z, 0.5)) out.push('Weg');
      const L = w.sledLane(); for (const d of h.deer) { const t = (d.x - L.x) * L.ux + (d.z - L.z) * L.uz; if (t > -8 && t < L.L && Math.abs((d.z - L.z) * L.ux - (d.x - L.x) * L.uz) < L.edge) out.push('Rodelbahn'); }
      return out;
    });
    check(name + ': keine Überschneidungen', !clash.length, clash.join());
    // zu Fuß vom äußeren Ringweg erreichbar (mit Kollision; notfalls im Bogen)
    const walk = await W(() => { const w = window.__advent.world, s = w.herdInfo().site, a = Math.atan2(s.z, s.x); let best = 99;
      for (const da of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8]) { const q = w.wallProbe([Math.cos(a + da) * 27, Math.sin(a + da) * 27], [s.x, s.z]); best = Math.min(best, Math.hypot(q.x - s.x, q.z - s.z)); if (best < 4) break; } return best; });
    check(name + ': zu Fuß erreichbar', walk < 4, walk.toFixed(1) + ' m');

    await stand(h.site.x, h.site.z, 12, -0.12); await sleep(1500); await shot('fern');
    h = await info();
    check(name + ': Herde wird gezeichnet, wenige Zeichenaufrufe', h.shown >= 3 && h.draws > 0 && h.draws <= 12, h.shown + ' Tiere, ' + h.draws + ' Aufrufe');
    // Nahaufnahme eines äsenden Tiers (Spieler schaut quer darauf)
    await W(() => window.__advent.world.herdStep(1));
    const side = (id, d = 4) => W(([id, d]) => { const w = window.__advent.world, q = w.herdInfo().deer[id], g = w.herd.deer[id].g, a = g.rotation.y + Math.PI / 2; let px = q.x + Math.sin(a) * d, pz = q.z + Math.cos(a) * d; w.setPlayer(px, pz, Math.atan2(-(q.x - px), -(q.z - pz)), -0.2); }, [id, d]);
    const graze = await W(() => { const x = window.__advent.world.herd.deer[0]; x.state = 'graze'; x.t = 60; x.cool = 60; return 0; });
    await sleep(2500); await side(graze); await sleep(400); await shot('aest');
    check(name + ': äst mit gesenktem Kopf', (await info()).deer[0].neck > 1.6, (await info()).deer[0].neck);
    const hoof = await W(() => { const w = window.__advent.world, d = w.herd.deer[0]; d.g.updateMatrixWorld(true); return d.parts.legs.map((l) => { const q = l.localToWorld(l.position.clone().set(0, -l.position.y, 0)); return +(q.y - w.groundAt(q.x, q.z)).toFixed(3); }); });
    check(name + ': beim Äsen stehen alle vier Hufe im Schnee', hoof.every((h) => Math.abs(h) < 0.09), hoof.join(' '));
    await W(() => { const x = window.__advent.world.herd.deer[0]; x.state = 'look'; x.t = 60; }); await sleep(1500); await side(0); await sleep(300); await shot('kopf-hoch');
    check(name + ': hebt den Kopf', Math.abs((await info()).deer[0].neck) < 0.4);

    // 20 s Alltag: es passiert etwas, alle bleiben auf freiem Grund
    await W(() => { const w = window.__advent.world; w.setPlayer(0, 14, 0, 0); for (const d of w.herd.deer) { d.t = Math.random() * 3; d.cool = 0; } });
    const seen = await W(() => { const w = window.__advent.world, states = new Set(), start = w.herdInfo().deer; let bad = 0, moved = 0;
      const camera = w.herdInfo(); for (let i = 0; i < 120; i++) { w.herd.step(0.5); const now = w.herd.info().deer; for (const d of now) { states.add(d.state); if (!d.walkable) bad++; } }
      w.herd.info().deer.forEach((d, i) => { moved = Math.max(moved, Math.hypot(d.x - start[i].x, d.z - start[i].z)); }); return { states: [...states], bad, moved, asleep: camera.asleep }; });
    check(name + ': äsen, schauen, ziehen weiter – immer auf freiem Grund', ['graze', 'look', 'walk'].every((s) => seen.states.includes(s)) && !seen.bad && seen.moved > 1, JSON.stringify(seen));

    // Streicheln: langsam herantreten, Knopf
    const lab = await (async () => { await side(1, 1.9); await W(() => { const x = window.__advent.world.herd.deer[1]; x.state = 'look'; x.t = 60; x.cool = 60; }); await sleep(900); await side(1, 1.9); await sleep(500); return W(() => window.__advent.world.lockInfo().near); })();
    check(name + ': Knopf zum Streicheln', /Rentier(kalb)? streicheln/.test(lab || ''), lab);
    if (name === 'handy') await p.locator('#interact').tap(); else await p.keyboard.press('KeyE');
    await sleep(600); await shot('streicheln');
    h = await info();
    check(name + ': gestreichelt, Sticker', h.deer.some((d) => d.pets > 0) && await W(() => !!JSON.parse(localStorage.getItem('album') || '{}').herd));

    // Wegrennen: ein Tier, Spieler läuft darauf zu
    await W(() => { const w = window.__advent.world; for (const d of w.herd.deer) { d.state = 'graze'; d.t = 60; d.cool = 60; } });
    await side(2, 7); await sleep(300);
    const before = (await info()).deer[2];
    await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); await sleep(900); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
    const fl = (await info()).deer[2]; await shot('flucht'); await sleep(1500);
    check(name + ': weicht Rennenden aus', fl.state === 'flee' || Math.hypot((await info()).deer[2].x - before.x, (await info()).deer[2].z - before.z) > 2, fl.state);

    // Glöckchen, Fahrzeug, Schneeball
    const ev = await W(() => { const w = window.__advent.world, h = w.herd, d = h.deer[0].g.position, out = {};
      for (const x of h.deer) { x.state = 'graze'; x.t = 60; x.cool = 60; } w.setPlayer(d.x + 9, d.z, Math.PI / 2, -0.1); out.ring = h.ring(d.x + 9, d.z); out.ringStates = w.herdInfo().deer.map((q) => q.state);
      for (const x of h.deer) { x.state = 'graze'; x.t = 60; } h.scare(d.x + 1.5, d.z); out.scare = w.herdInfo().deer[0].state;
      for (const x of h.deer) { x.state = 'graze'; x.t = 60; } out.hit = h.ball({ x: d.x, y: d.y + 0.9, z: d.z }); out.ball = w.herdInfo().deer[0].state; return out; });
    check(name + ': merkt beim Glöckchen auf', ev.ring >= 4 && ev.ringStates.filter((s) => s === 'alert' || s === 'come').length >= 4, ev.ring + ' ' + ev.ringStates.join());
    check(name + ': weicht dem Fahrzeug aus', ['flee', 'look'].includes(ev.scare), ev.scare);
    check(name + ': Schneeball trifft', ev.hit && ['flee', 'look'].includes(ev.ball), ev.ball);

    // Übernehmen und zurückgeben
    const tk = await W(() => { const w = window.__advent.world, h = w.herd, out = {}; const d = h.take(3); out.got = !!d && d.held && d.thing.gone; out.twice = h.take(3); const up = d.g.position.y + 6;
      d.g.position.set(h.site.x, up, h.site.z); d.parts.legs[0].rotation.x = 0.5; h.step(5); out.stays = Math.abs(d.g.position.x - h.site.x) < 1e-6 && d.g.position.y === up;
      w.setPlayer(h.site.x, h.site.z + 12, 0, 0.25); return out; });
    await sleep(500); await shot('uebernommen');
    check(name + ': übernommenes Tier ruht und lässt sich frei bewegen', tk.got && tk.twice === null && tk.stays, JSON.stringify(tk));
    const gv = await W(() => { const h = window.__advent.world.herd; h.deer[3].g.position.set(0, 20, 0); const ok = h.give(3), d = h.info().deer[3]; return { ok, d, gone: !!h.deer[3].thing.gone }; });
    check(name + ': zurückgegeben, wieder auf freiem Grund', gv.ok && !gv.d.held && gv.d.walkable && !gv.gone, JSON.stringify(gv.d));

    await W(() => window.__advent.world.setPlayer(0, 14, 0, -0.05)); await sleep(500);
    await W(() => { const w = window.__advent.world, s = w.herd.site, l = Math.hypot(s.x, s.z); w.setPlayer(-s.x / l * 60, -s.z / l * 60, 0, 0); }); await sleep(800);
    h = await info(); check(name + ': weit weg ruht die Herde (nichts gezeichnet)', h.asleep && h.draws === 0, h.draws);
    await W(() => window.__advent.world.setMode('orbit')); await sleep(1500); await shot('uebersicht');
    check(name + ': keine Skriptfehler', !errs.length, errs.join(' | '));
    await p.context().close();
  }
} catch (e) { console.log('FAIL Ausnahme', e.stack); fails++; }
await b.close(); srv.kill(); console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
