// Beim Mitfliegen fliegt kein zweiter Schlitten am Himmel: weder die Rentierherde am Nordpol noch der Weihnachtsmann-Schlitten über dem Dorf; danach wieder wie zuvor.
//   node tests/flysky.mjs        (Screenshots landen in ../screenshots, Präfix FS)
import { GL } from './gl.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'screenshots'); fs.mkdirSync(shots, { recursive: true });
const PORT = 3996, BASE = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT, ADMIN_TOKEN: 't', CONTENT_DIR: path.join(root, 'content.example'), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'adv-fs-')) }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch {} await sleep(100); }
await fetch(BASE + '/api/admin/date', { method: 'POST', headers: { 'x-admin-token': 't', 'Content-Type': 'application/json' }, body: '{"date":"2026-12-24"}' });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + x); if (!ok) fails++; };
const poll = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(120); } return false; };

const b = await chromium.launch({ args: GL });
try {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/?skipintro'); await p.waitForFunction(() => window.__advent && !document.getElementById('loading'), null, { timeout: 180000 }); await sleep(1200);
  await p.evaluate(() => document.getElementById('admin')?.remove());
  const w = (k, ...a) => p.evaluate(([k, a]) => window.__advent.world[k](...a), [k, a]), np = () => w('npInfo'), herd = async () => (await np()).arctic?.herd;
  // zum Nordpol: über den geheimen Weg (schnellster Weg in die Szene)
  const t = await w('tubeAt', -24, 0); await w('setPlayer', t.x + 30, t.z + 30, 0); await w('smPlace', t.x, t.z, t.h); await w('enterSnowmobile');
  await w('smSpeed', 9); await p.keyboard.down('KeyW'); await poll(async () => (await np()).active && (await np()).fade === null, 90000); await p.keyboard.up('KeyW');
  await w('exitSnowmobile', true);
  check('Am Nordpol: die Herde kreist', await poll(async () => (await herd())?.visible === true, 30000));
  await w('npAct', 'ride');
  check('Rundflug beginnt', await poll(async () => (await np()).flight?.phase === 'np', 30000), JSON.stringify((await np()).flight));
  check('Während des Flugs keine Herde am Himmel', (await herd()).visible === false); await p.screenshot({ path: path.join(shots, 'FS1-flug-nordpol.png') });
  await w('callSleigh'); await w('npAct', 'rideSkip', 30);
  check('Über dem Dorf', await poll(async () => (await np()).flight?.phase === 'dorf', 30000));
  await w('callSleigh'); await sleep(1500);
  check('Über dem Dorf: kein zweiter Schlitten, auch wenn er gerufen wird', (await w('skySleigh')) === false); await p.screenshot({ path: path.join(shots, 'FS2-flug-dorf.png') });
  for (let i = 0; i < 6 && (await np()).flight?.on; i++) { await w('npAct', 'rideSkip', 40); await sleep(1500); }
  check('Gelandet', await poll(async () => !(await np()).flight?.on, 60000), JSON.stringify((await np()).flight));
  check('Danach kreist die Herde wieder', await poll(async () => (await herd()).visible === true, 10000));
  await w('setMode', 'orbit'); await sleep(500); await w('setMode', 'walk'); await w('callSleigh');
  check('Danach fliegt der Schlitten im Dorf wieder', await poll(async () => (await w('skySleigh')) === true, 30000));
  check('Keine Skriptfehler', errs.length === 0, errs.slice(0, 4).join(' | '));
} finally { await b.close(); srv.kill(); }
console.log(fails ? fails + ' Fehler' : 'Alles bestanden'); process.exit(fails ? 1 : 0);
