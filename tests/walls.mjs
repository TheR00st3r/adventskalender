// Café, Buchhandlung, Stände, Häuser, Backstube: zu Fuß kommt man nicht so nah, dass man durch die Wände sieht; die Türknöpfe gehen weiter.
// Dorfwegweiser (24.12., alle Schilder offen): weder Pfosten noch Schilder in Gebäuden, Bäumen oder auf Wegen.
//   node tests/walls.mjs        (Screenshots landen in ../screenshots, Präfix WL; dauert einige Minuten)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3997, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-wl-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-24"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 640 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/Wegweiser/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1500);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const W = (fn, a) => p.evaluate(fn, a), shot = (n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const v = await W(() => window.__advent.world.villageInfo());

  // aus vielen Richtungen auf die Wand zulaufen, dann rundum messen
  for (const [name, c, R] of [['Café', v.cafe, 6], ['Buchhandlung', v.bookshop, 6], ...v.stalls.map((s, i) => ['Marktstand ' + (i + 1), s, 4])]) {
    const worst = await W(([c, R]) => { let w = null; for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832; for (const off of [0, 1.2, -1.2]) {
      const r = window.__advent.world.wallProbe([c.x + Math.sin(a) * R, c.z + Math.cos(a) * R], [c.x + Math.cos(a) * off, c.z - Math.sin(a) * off], 0.3); if (r.hit && (!w || r.hit.d < w.hit.d)) w = r; } } return w; }, [c, R]);
    const own = worst && Math.hypot(worst.hit.at[0] - c.x, worst.hit.at[2] - c.z) < 2.6
      && !v.market.arches.some((q) => q.posts.some((o) => Math.hypot(worst.hit.at[0] - o.x, worst.hit.at[2] - o.z) < 0.3));   // Treffer an fremden Dingen (Zäune, Deko daneben, dünne Bogenpfosten) zählen nicht
    check(name + ': keine Wand näher als 0,3 m an der Kamera', !own, worst ? JSON.stringify(worst) : '');
  }
  // Ecke der Buchhandlung (vorher offen): Blick schräg auf die Wand
  for (const [n, s] of [['WL1-buch-ecke', v.bookshop], ['WL2-cafe-ecke', v.cafe]]) {
    const at = await W((s) => window.__advent.world.wallProbe([s.x + Math.sin(s.rot + 2.5) * 6, s.z + Math.cos(s.rot + 2.5) * 6], [s.x, s.z]), s);
    await W(([x, z, tx, tz]) => window.__advent.world.setPlayer(x, z, Math.atan2(x - tx, z - tz), 0), [at.x, at.z, s.x, s.z]); await sleep(900); await shot(n);
  }
  // Türknöpfe
  for (const [n, s, re] of [['Café', v.cafe, /Café/], ['Buchhandlung', v.bookshop, /Buchhandlung/]]) {
    await W((s) => { const w = window.__advent.world, at = w.wallProbe([s.door.x + Math.sin(s.rot) * 1.5, s.door.z + Math.cos(s.rot) * 1.5], [s.door.x - Math.sin(s.rot), s.door.z - Math.cos(s.rot)]); w.setPlayer(at.x, at.z, s.rot, -0.05); }, s);
    check(n + ': Türknopf erscheint', await poll(async () => (await p.locator('#interact').isVisible()) && re.test(await p.locator('#interact').innerText()), 15000));
  }
  await p.keyboard.press('KeyE'); check('Buchhandlung: Tür führt hinein', await poll(() => W(() => window.__advent.world.booksInfo().inside), 30000));
  await W(() => window.__advent.world.setPlayer(0, 10, 0));

  // ---- Wegweiser ----
  const posts = await W(() => window.__advent.world.villageInfo().ways.posts);
  check('Drei Wegweiser, alle Orte angeschrieben', posts.length === 3 && posts.flatMap((q) => q.boards).includes('Rennstrecke') && posts.flatMap((q) => q.boards).includes('Unser Häuschen'), posts.map((q) => q.boards.join('/')).join(' | '));
  for (const [i, q] of posts.entries()) {
    const bad = await W(([q]) => { const w = window.__advent.world, v = w.villageInfo(), out = [];
      const trees = Math.min(...w.treeSpots().map((t) => Math.hypot(t.x - q.x, t.z - q.z) - t.r)); if (trees < 0.6) out.push('Baum ' + trees.toFixed(2));
      for (let n = 1; n <= 24; n++) { const h = w.houseInfo(n), d = Math.hypot(h.x - q.x, h.z - q.z); if (d < 4.3) out.push('Haus ' + n + ' ' + d.toFixed(1)); }
      for (const s of [v.cafe, v.bookshop]) { const d = Math.hypot(s.x - q.x, s.z - q.z); if (d < 3.9) out.push('Laden ' + d.toFixed(1)); }
      if (w.onPath(q.x, q.z, 0.4)) out.push('Weg');
      for (const l of w.features.ways) for (const pt of l) if (Math.hypot(pt.x - q.x, pt.z - q.z) < 1.2) { out.push('Pflasterweg'); break; }
      return out; }, [q]);
    check(`Wegweiser ${i + 1} steht frei`, !bad.length, `${q.x.toFixed(1)} / ${q.z.toFixed(1)} ${bad.join(', ')}`);
    const r = Math.hypot(q.x, q.z);
    await W(([x, z, yaw]) => window.__advent.world.setPlayer(x, z, yaw, 0.08), [q.x - q.x / r * 3.2, q.z - q.z / r * 3.2, Math.atan2(-q.x, -q.z)]); await sleep(900); await shot('WL' + (3 + i) + '-wegweiser');
  }
  check('Keine Skriptfehler, jeder Wegweiser fand einen Platz', errs.length === 0, errs.slice(0, 4).join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
