// Alle Tests parallel:  npm run test:all  ·  node tests/all.mjs [-j 6] [Namen …]
// Jeder Test läuft in einem eigenen Prozess (eigener Server, eigener Browser). Tests mit demselben Port laufen nie gleichzeitig.
// Was parallel fehlschlägt, wird am Ende einmal allein wiederholt (viele Prüfungen hängen am Bildtakt). Protokolle: screenshots/logs/
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const dir = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(dir, '..'), logs = path.join(root, 'screenshots', 'logs');
fs.mkdirSync(logs, { recursive: true });
const HELPERS = new Set(['all', 'gl', 'warp', 'players', 'view-model', 'perf-probe', 'look', '_shot2']);   // keine Tests
const args = process.argv.slice(2), ji = args.indexOf('-j');
const jobs = ji >= 0 ? Math.max(1, Number(args.splice(ji, 2)[1]) || 1) : Math.min(5, Math.max(1, Math.floor(os.cpus().length / 4)));
const names = args.length ? args.map((a) => a.replace(/^tests[\\/]|\.mjs$/g, '')) : fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).filter((n) => !HELPERS.has(n));
const timesFile = path.join(logs, 'zeiten.json');
let times = {}; try { times = JSON.parse(fs.readFileSync(timesFile, 'utf8')); } catch { /* erster Lauf */ }
const port = (n) => /PORT\s*=\s*(?:process\.env\.PORT\s*\|\|\s*)?(\d{4})/.exec(fs.readFileSync(path.join(dir, n + '.mjs'), 'utf8'))?.[1] || n;
const sec = (ms) => Math.round(ms / 1000) + ' s';

// Läuft auf dem Port noch ein alter Server, würde der Test unbemerkt gegen dessen Stand prüfen
const occupied = (p) => new Promise((done) => { if (!/^\d+$/.test(p)) return done(false); const s = net.createServer(); s.once('error', () => done(true)); s.listen(Number(p), () => s.close(() => done(false))); });

async function run(name) {
  if (await occupied(port(name))) return { name, ok: false, ms: 0, bad: [`Port ${port(name)} ist schon belegt (alter Testserver?)`] };
  return new Promise((done) => {
    const t0 = Date.now(), child = spawn(process.execPath, [path.join('tests', name + '.mjs')], { cwd: root }); let out = '', late = false;
    child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
    const kill = setTimeout(() => { late = true; if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {}); else child.kill('SIGKILL'); }, 900000);
    child.on('close', (code) => {
      clearTimeout(kill); fs.writeFileSync(path.join(logs, name + '.log'), out);
      const bad = out.split(/\r?\n/).filter((l) => /^FAIL |^✗|Error:/.test(l.trim()));
      done({ name, ok: !late && code === 0 && !bad.some((l) => l.startsWith('FAIL ')), ms: Date.now() - t0, bad: late ? ['abgebrochen nach 15 min', ...bad] : bad });
    });
  });
}
const report = (r, note = '') => { console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name.padEnd(12)} ${sec(r.ms).padStart(6)} ${note}`); if (!r.ok) for (const l of r.bad.slice(0, 6)) console.log('       ' + l.slice(0, 200)); };

const start = Date.now(), queue = [...names].sort((a, b) => (times[b] ?? 1e9) - (times[a] ?? 1e9)), busy = new Set(), failed = [];   // lange zuerst
console.log(`${queue.length} Tests, ${jobs} gleichzeitig`);
await new Promise((all) => {
  let running = 0;
  const next = () => {
    while (running < jobs) {
      const i = queue.findIndex((n) => !busy.has(port(n))); if (i < 0) break;
      const [name] = queue.splice(i, 1), p = port(name); busy.add(p); running++;
      run(name).then((r) => { running--; busy.delete(p); report(r); if (r.ok) times[name] = r.ms; else failed.push(r); next(); });
    }
    if (!running && !queue.length) all();
  };
  next();
});
let still = 0;
if (failed.length && jobs > 1) {
  console.log(`\n${failed.length} fehlgeschlagen – Wiederholung nacheinander:`);
  for (const f of failed) { const r = await run(f.name); report(r, r.ok ? '(allein bestanden: wackelig)' : ''); if (r.ok) times[f.name] = r.ms; else still++; }
} else still = failed.length;
fs.writeFileSync(timesFile, JSON.stringify(times));
console.log(`\n${names.length - still}/${names.length} Tests bestanden in ${sec(Date.now() - start)}`);
process.exit(still ? 1 : 0);
