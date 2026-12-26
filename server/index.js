// Adventskalender-Server – bewusst ohne Abhängigkeiten (nur Node-Standardbibliothek).
// Aufgaben: Frontend ausliefern, Türchen nur am richtigen Tag herausgeben,
// Fortschritt/Antworten speichern, kleiner Admin-/Testmodus.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unlockProblem } from '../public/js/unlocks.js';   // Freischaltung der Winteraktivitäten: dieselbe Liste wie im Dorf

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);
// Eigene Inhalte liegen in ./content (nicht im Git). Gibt es den Ordner nicht, startet der Kalender mit den neutralen Beispielen aus ./content.example
const CONTENT_DIR = path.resolve(process.env.CONTENT_DIR || (fs.existsSync(path.join(ROOT, 'content', 'config.json')) ? path.join(ROOT, 'content') : path.join(ROOT, 'content.example')));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const PUBLIC_DIR = path.join(ROOT, 'public');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'advent';
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

// ---------- Zustand (Fortschritt, Antworten, Test-Datum) ----------
const emptyProgress = () => ({ stars: {}, snowman: { stage: 0, name: null, at: null }, events: {}, gifts: [] });
let state = { override: null, opened: {}, responses: {}, progress: emptyProgress(), wishes: [], resetId: null };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) }; } catch { /* erster Start */ }
state.progress = { ...emptyProgress(), ...state.progress };
fs.mkdirSync(DATA_DIR, { recursive: true });

let saving = Promise.resolve();
function saveState() {
  saving = saving.then(async () => {
    const tmp = STATE_FILE + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(state, null, 2));
    await fsp.rename(tmp, STATE_FILE);
  }).catch((e) => console.error('State speichern fehlgeschlagen:', e));
  return saving;
}

// ---------- Fortschritt im Dorf (Sterne, Schneemann, Spaß-Aktionen) ----------
const EVENTS = new Set(['heart', 'snowhit', 'snowking', 'angel', 'angels', 'gift', 'cocoa', 'mailbox', 'sled', 'fireworks', 'igloo', 'snowpet', 'race', 'racewin', 'snowfight', 'snowfightwin', 'curling', 'icecarve', 'bake', 'bakegift', 'train', 'nordpol', 'bell', 'cafesit', 'crib', 'huskyrun', 'icerace', 'npbook', 'nppost', 'pack', 'sleighfly', 'npstreich', 'npgruss', 'reindeer', 'fish', 'skate', 'felled', 'tree', 'cabin', 'cabinsip', 'books', 'squirrel', 'ski', 'skilift', 'skirun', 'slalom', 'skitrick', 'skiroute', 'deerfly', 'lostgift', 'lantern', 'glockenspiel', 'dosenwerfen']);   // jede Kennung hat ihren eigenen Zähler
const STARS = 7;
// Übernimmt eine Meldung aus dem Dorf; false = ungültig
function addProgress(b) {
  const pr = state.progress, at = new Date().toISOString();
  if (b.type === 'star') {
    if (!Number.isInteger(b.i) || b.i < 0 || b.i >= STARS) return false;
    pr.stars[b.i] ||= at;
  } else if (b.type === 'snowman') {
    if (!Number.isInteger(b.stage) || b.stage < 0 || b.stage > 3) return false;
    const name = typeof b.name === 'string' ? b.name.slice(0, 40) : null;
    if (b.stage > pr.snowman.stage) pr.snowman = { stage: b.stage, name, at };
    else if (b.stage === pr.snowman.stage) pr.snowman.name ||= name;
  } else if (b.type === 'event') {
    if (!EVENTS.has(b.id)) return false;
    const e = (pr.events[b.id] ||= { count: 0, first: at }); e.count++; e.last = at;
    if (b.id === 'gift' && typeof b.text === 'string') pr.gifts = [...pr.gifts, { text: b.text.slice(0, 300), at }].slice(-50);
  } else return false;
  return true;
}

// ---------- Wunschzettel: Briefe an den Weihnachtsmann ----------
// Die Antwort liegt am nächsten Tag im Briefkasten: die selbst geschriebene aus der Admin-Seite, sonst eine der folgenden.
const SANTA = [
  'Dein Brief ist gut am Nordpol angekommen! Die Wichtel haben ihn mir beim Frühstück vorgelesen, zweimal sogar. Ich habe ihn ganz oben auf meine Liste gelegt.',
  'Was für ein schöner Brief! Rudolf wollte ihn gleich anknabbern, aber ich war schneller. Er hängt jetzt über meinem Kamin, damit ich ihn nicht vergesse.',
  'Post für mich, wie wunderbar! Ich habe beim Lesen so gelacht, dass mir der Kakao übergeschwappt ist. Mal sehen, was sich machen lässt …',
  'Dein Wunsch ist notiert, mit goldener Tinte. Manche Wünsche brauchen etwas länger als andere, aber die Wichtel arbeiten schon daran.',
  'Danke für deine Zeilen! In der Werkstatt ist gerade viel los, trotzdem nehme ich mir für jeden Brief Zeit. Für deinen sogar besonders viel.',
];
const santaFor = (w) => w.reply || SANTA[sha(w.id)[0] % SANTA.length] + '\n\nHab eine wunderschöne Adventszeit!\nDein Weihnachtsmann 🎅';
const answered = (w, today) => today > w.day;
const unreadWishes = (today) => state.wishes.filter((w) => answered(w, today) && !w.seen).length;
const wishView = (w, today) => ({ id: w.id, text: w.text, day: w.day, reply: answered(w, today) ? santaFor(w) : null, unread: answered(w, today) && !w.seen });

// ---------- Hilfsfunktionen ----------
async function readJson(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { return fallback; }
}
const doorDir = (n) => path.join(CONTENT_DIR, `door${String(n).padStart(2, '0')}`);
const readConfig = () => readJson(path.join(CONTENT_DIR, 'config.json'), {});

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store', ...headers,
  });
  res.end(isObj ? JSON.stringify(body) : body);
}

async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 1e6) throw new Error('zu groß'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { return {}; }
}

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
// Schutz vor Token-Raten: nach 10 falschen Versuchen von derselben Adresse ist 5 Minuten Pause
const fails = new Map();
const isAdmin = (req) => {
  const tok = req.headers['x-admin-token'] ?? '', ip = req.socket.remoteAddress || '?', f = fails.get(ip), now = Date.now();
  if (f && now - f.t > 300000) fails.delete(ip);
  if ((fails.get(ip)?.n || 0) >= 10) return false;
  const ok = crypto.timingSafeEqual(sha(tok), sha(ADMIN_TOKEN));   // zeitkonstanter Vergleich
  if (!ok && tok !== '') { const e = fails.get(ip) || { n: 0, t: now }; e.n++; fails.set(ip, e); }
  if (fails.size > 500) fails.clear();
  return ok;
};

// Welcher Tag gilt gerade? (Dezember des konfigurierten Jahres; ohne Angabe gehört die erste Jahreshälfte noch zum letzten Advent, sonst wären an Neujahr alle Türchen wieder zu)
async function dayInfo() {
  const cfg = await readConfig();
  const ref = state.override ? new Date(state.override + 'T12:00:00') : new Date();
  const year = Number(cfg.year) || ref.getFullYear() - (ref.getMonth() < 6 ? 1 : 0);
  let unlockedUpTo = 0;
  if (ref.getFullYear() > year) unlockedUpTo = 24;
  else if (ref.getFullYear() === year && ref.getMonth() === 11) unlockedUpTo = Math.min(ref.getDate(), 24);
  const pad = (x) => String(x).padStart(2, '0');
  const today = `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-${pad(ref.getDate())}`;
  return { cfg, year, today, unlockedUpTo };
}

// door.json einlesen und in die einheitliche Form { title, icon, minigame, blocks } bringen
async function loadDoor(n) {
  const cfg = await readConfig();
  const raw = await readJson(path.join(doorDir(n), 'door.json'), null);
  if (!raw) {
    return {
      exists: false, title: 'Noch ein Geheimnis', icon: '🎁', minigame: null,
      blocks: [{ type: 'hint', emoji: '🎅', text: 'Dieses Türchen wird noch vom Weihnachtsmann gefüllt …' }],
    };
  }
  const { blocks, title, icon, minigame, ...single } = raw;
  return {
    exists: true, title: title || `Türchen ${n}`, icon: icon || '🎁', minigame: minigame !== undefined ? (minigame || null) : (cfg.minigames?.[n] || null),   // ohne eigenes "minigame" gilt der Standard aus config.json ("minigames")
    blocks: Array.isArray(blocks) ? blocks : [single],
  };
}

async function doorPayload(n, opened) {
  const d = await loadDoor(n);
  return {
    n, title: d.title, icon: d.icon, opened,
    minigame: opened ? null : d.minigame,
    blocks: opened ? d.blocks : null,
    responses: state.responses[n] || {},
  };
}

const GZIP_TYPES = new Set(['.js', '.mjs', '.css', '.html', '.json', '.svg', '.glb', '.bin', '.webmanifest']), gzCache = new Map();
// ---------- Dateien ausliefern (mit Range-Unterstützung für Audio/Video) ----------
async function sendFile(req, res, file, cache = 'public, max-age=300') {
  let st;
  try { st = await fsp.stat(file); if (!st.isFile()) throw new Error(); } catch { return send(res, 404, 'Nicht gefunden'); }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ETag: etag, 'Last-Modified': st.mtime.toUTCString() };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, base); return res.end(); }   // unverändert: nichts neu übertragen
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m) {
    let start = m[1] ? parseInt(m[1], 10) : st.size - parseInt(m[2], 10);
    let end = m[1] && m[2] ? parseInt(m[2], 10) : st.size - 1;
    if (!(start >= 0) || start > end || start >= st.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end();
    }
    end = Math.min(end, st.size - 1);
    res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  if (GZIP_TYPES.has(path.extname(file).toLowerCase()) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && st.size > 1024) {   // Text und Modelle komprimiert ausliefern (im Speicher gecacht)
    let gz = gzCache.get(file);
    if (!gz || gz.etag !== etag) { gz = { etag, buf: zlib.gzipSync(await fsp.readFile(file), { level: 6 }) }; gzCache.set(file, gz); }
    res.writeHead(200, { ...base, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': gz.buf.length });
    return res.end(gz.buf);
  }
  res.writeHead(200, { ...base, 'Content-Length': st.size });
  fs.createReadStream(file).pipe(res);
}

// Pfad sicher unterhalb eines Basisordners auflösen (kein ../)
function safeJoin(base, rel) {
  let dec; try { dec = decodeURIComponent(rel); } catch { return null; }   // kaputte %-Kodierung -> 404 statt 500
  if (dec.indexOf(String.fromCharCode(0)) >= 0) return null;
  const p = path.resolve(base, '.' + path.sep + dec);
  return p === base || p.startsWith(base + path.sep) ? p : null;
}

// ---------- Editor (Admin-Seite): Inhalte lesen/schreiben, Dateien hochladen ----------
const BACKUP_DIR = path.join(CONTENT_DIR, '.backup');
const MAX_UPLOAD = (Number(process.env.MAX_UPLOAD_MB) || 300) * 1048576;
const MEDIA_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.mp3', '.m4a', '.ogg', '.wav', '.mp4', '.webm', '.mov']);
const GAME_TYPES = new Set(['catch', 'memory', 'sequence', 'slide', 'word', 'odd', 'numbers', 'lightsout', 'timing', 'maze', 'hangman', 'stack', 'runner', 'whack']);
const cleanName = (s) => path.basename(String(s || '')).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, '_').replace(/^\.+/, '').slice(0, 100);
const where = (w) => (w === 'shared' ? path.join(CONTENT_DIR, 'shared') : (Number(w) >= 1 && Number(w) <= 24 ? doorDir(Number(w)) : null));

async function listFiles(dir) {
  try {
    const out = [];
    for (const e of await fsp.readdir(dir, { withFileTypes: true })) {
      if (!e.isFile() || e.name === 'door.json' || e.name.startsWith('.') || /\.(part|tmp)$/.test(e.name)) continue;
      out.push({ name: e.name, size: (await fsp.stat(path.join(dir, e.name))).size });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  } catch { return []; }
}
// Schreibt JSON atomar und legt vorher eine Sicherung der alten Datei in content/.backup/ ab
async function writeJsonSafe(file, obj, backupName) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  try { await fsp.mkdir(BACKUP_DIR, { recursive: true }); await fsp.copyFile(file, path.join(BACKUP_DIR, backupName)); } catch { /* es gab noch keine Datei */ }
  const tmp = file + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(obj, null, 2) + '\n');
  await fsp.rename(tmp, file);
}
function doorProblem(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'Türchen muss ein Objekt sein';
  if (d.blocks !== undefined && (!Array.isArray(d.blocks) || d.blocks.length > 60 || d.blocks.some((b) => !b || typeof b !== 'object' || typeof b.type !== 'string'))) return 'blocks ungültig';
  if (d.minigame && (typeof d.minigame !== 'object' || !GAME_TYPES.has(d.minigame.type))) return 'Unbekanntes Minispiel';
  return null;
}
function configProblem(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return 'Konfiguration muss ein Objekt sein';
  for (const k of ['names', 'quotes']) if (c[k] !== undefined && (!Array.isArray(c[k]) || c[k].some((x) => typeof x !== 'string'))) return k + ' muss eine Liste aus Texten sein';
  return unlockProblem(c.freischaltung);
}

// Zwei Tage komplett tauschen: Ordner (door.json + Dateien) und das vorbereitete Standard-Spiel. Ist ein Tag leer, wird verschoben.
async function swapDoors(a, b) {
  const dirs = [doorDir(a), doorDir(b)], tmp = path.join(CONTENT_DIR, '.swap-tmp'), done = [];
  const move = async (from, to) => { if (!fs.existsSync(from)) return; await fsp.rename(from, to); done.push([from, to]); };
  await fsp.mkdir(BACKUP_DIR, { recursive: true });
  for (const n of [a, b]) await fsp.copyFile(path.join(doorDir(n), 'door.json'), path.join(BACKUP_DIR, `door${String(n).padStart(2, '0')}.json`)).catch(() => {});
  try {
    if (fs.existsSync(tmp)) throw new Error(`Rest eines abgebrochenen Tauschs gefunden: ${tmp}`);
    await move(dirs[0], tmp); await move(dirs[1], dirs[0]); await move(tmp, dirs[1]);
  } catch (e) {
    for (const [from, to] of done.reverse()) await fsp.rename(to, from).catch(() => {});
    throw e;
  }
  for (const [from, to] of [[a, b], [b, a]]) {   // automatischen Titel „Türchen 5“ an den neuen Tag anpassen
    const file = path.join(doorDir(to), 'door.json'), d = await readJson(file, null);
    if (d?.title === `Türchen ${from}`) await writeJsonSafe(file, { ...d, title: `Türchen ${to}` }, `door${String(from).padStart(2, '0')}.json.titel`);
  }
  const cfg = await readJson(path.join(CONTENT_DIR, 'config.json'), null), games = cfg?.minigames;
  if (games && (games[a] !== undefined || games[b] !== undefined)) {
    const ga = games[a], gb = games[b];
    if (gb === undefined) delete games[a]; else games[a] = gb;
    if (ga === undefined) delete games[b]; else games[b] = ga;
    await writeJsonSafe(path.join(CONTENT_DIR, 'config.json'), cfg, 'config.json');
  }
}

// ---------- Routen ----------
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const method = req.method;
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    if (p === '/health') return send(res, 200, { ok: true });

    // --- API ---
    if (p === '/api/state' && method === 'GET') {
      const { cfg, year, today, unlockedUpTo } = await dayInfo();
      const admin = isAdmin(req);
      const doors = [];
      for (let n = 1; n <= 24; n++) {
        const unlocked = n <= unlockedUpTo;
        const d = unlocked ? await loadDoor(n) : null;
        doors.push({
          n, unlocked, opened: !!state.opened[n],
          title: unlocked ? d.title : null, icon: unlocked ? d.icon : null,
          ...(admin ? { hasContent: (d || await loadDoor(n)).exists } : {}),
        });
      }
      const progress = { stars: Object.keys(state.progress.stars).map(Number), snowman: { stage: state.progress.snowman.stage, name: state.progress.snowman.name }, greetings: state.progress.events.npgruss?.count || 0,   // gelesene Grüße aus dem Norden
        events: Object.fromEntries(Object.entries(state.progress.events).map(([k, e]) => [k, { count: e.count }])) };   // nur Zähler, für Sticker auf einem neuen Gerät
      return send(res, 200, { config: cfg, year, today, unlockedUpTo, doors, admin, override: admin ? state.override : undefined, resetId: state.resetId, progress, mail: { unread: unreadWishes(today) } });
    }

    if (p === '/api/progress' && method === 'POST') {
      const body = await readBody(req);
      if (isAdmin(req)) return send(res, 200, { ok: true, ignored: true });   // Ausprobieren mit Admin-Link zählt nicht mit
      if (!body || !addProgress(body)) return send(res, 400, { error: 'ungültig' });
      await saveState();
      return send(res, 200, { ok: true });
    }

    if (p === '/api/wishes' && method === 'GET') {
      const { today } = await dayInfo();
      return send(res, 200, { wishes: state.wishes.map((w) => wishView(w, today)) });
    }
    if (p === '/api/wishes' && method === 'POST') {
      const body = await readBody(req), text = typeof body.text === 'string' ? body.text.trim().slice(0, 1500) : '';
      if (!text) return send(res, 400, { error: 'Der Brief ist noch leer.' });
      if (isAdmin(req)) return send(res, 200, { ok: true, ignored: true });
      if (state.wishes.length >= 100) return send(res, 429, { error: 'Der Briefkasten ist voll.' });
      const { today } = await dayInfo();
      state.wishes.push({ id: crypto.randomUUID(), text, day: today, at: new Date().toISOString(), reply: null, seen: false });
      await saveState();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/wishes/seen' && method === 'POST') {
      if (isAdmin(req)) return send(res, 200, { ok: true, ignored: true });
      const { today } = await dayInfo();
      for (const w of state.wishes) if (answered(w, today)) w.seen ||= new Date().toISOString();
      await saveState();
      return send(res, 200, { ok: true });
    }

    let m = /^\/api\/door\/(\d+)(?:\/(open|response))?$/.exec(p);
    if (m) {
      const n = Number(m[1]);
      if (n < 1 || n > 24) return send(res, 404, { error: 'unbekannt' });
      const { unlockedUpTo } = await dayInfo();
      if (n > unlockedUpTo) return send(res, 403, { error: 'locked' });

      if (!m[2] && method === 'GET') return send(res, 200, await doorPayload(n, !!state.opened[n]));

      if (m[2] === 'open' && method === 'POST') {
        if (!isAdmin(req) && !state.opened[n]) { state.opened[n] = new Date().toISOString(); await saveState(); }   // Ausprobieren mit Admin-Link markiert nichts
        return send(res, 200, await doorPayload(n, true));
      }
      if (m[2] === 'response' && method === 'POST') {
        const body = await readBody(req);
        if (isAdmin(req)) return send(res, 200, { ok: true, ignored: true });
        const key = String(body.key || 'antwort').slice(0, 40);
        const value = typeof body.value === 'string' ? body.value.slice(0, 5000) : body.value;
        (state.responses[n] ||= {})[key] = { value, at: new Date().toISOString() };
        await saveState();
        return send(res, 200, { ok: true });
      }
    }

    // --- Medien: nur für freigeschaltete Türchen ---
    m = /^\/media\/(\d+)\/(.+)$/.exec(p);
    if (m) {
      const n = Number(m[1]);
      const { unlockedUpTo } = await dayInfo();
      if (n < 1 || n > 24 || n > unlockedUpTo) return send(res, 403, 'Noch nicht freigeschaltet');
      const file = safeJoin(doorDir(n), m[2]);
      if (!file || path.basename(file) === 'door.json') return send(res, 404, 'Nicht gefunden');
      return sendFile(req, res, file);
    }
    m = /^\/shared\/(.+)$/.exec(p); // frei zugängliche Dateien (z. B. Hintergrundmusik)
    if (m) {
      const file = safeJoin(path.join(CONTENT_DIR, 'shared'), m[1]);
      return file ? sendFile(req, res, file) : send(res, 404, 'Nicht gefunden');
    }

    // --- Admin ---
    if (p.startsWith('/api/admin/')) {
      if (!isAdmin(req)) return send(res, 401, { error: 'Admin-Token falsch' });
      if (p === '/api/admin/date' && method === 'POST') {
        const { date } = await readBody(req);
        if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return send(res, 400, { error: 'Format JJJJ-MM-TT' });
        state.override = date || null; await saveState();
        return send(res, 200, { override: state.override });
      }
      if (p === '/api/admin/reset' && method === 'POST') {
        state.opened = {}; state.responses = {}; state.wishes = []; state.progress = emptyProgress(); state.resetId = new Date().toISOString(); await saveState();
        return send(res, 200, { ok: true });
      }
      if (p === '/api/admin/close' && method === 'POST') {   // ein Türchen wieder schließen: wie nie geöffnet, auch Antworten/Gutscheine
        const { n } = await readBody(req);
        if (!Number.isInteger(n) || n < 1 || n > 24) return send(res, 400, { error: 'Tag von 1 bis 24 nötig' });
        delete state.opened[n]; delete state.responses[n]; await saveState();
        return send(res, 200, { ok: true });
      }
      if (p === '/api/admin/responses' && method === 'GET') return send(res, 200, state.responses);
      if (p === '/api/admin/opened' && method === 'GET') return send(res, 200, state.opened);
      if (p === '/api/admin/progress' && method === 'GET') return send(res, 200, state.progress);

      if (p === '/api/admin/wishes' && method === 'GET') {
        const { today } = await dayInfo();
        return send(res, 200, { today, wishes: state.wishes.map((w) => ({ ...w, due: answered(w, today), auto: santaFor({ ...w, reply: null }) })) });
      }
      const wm = /^\/api\/admin\/wish\/([0-9a-f-]{36})$/.exec(p);
      if (wm && (method === 'PUT' || method === 'DELETE')) {
        const i = state.wishes.findIndex((w) => w.id === wm[1]);
        if (i < 0) return send(res, 404, { error: 'Brief nicht gefunden' });
        if (method === 'DELETE') state.wishes.splice(i, 1);
        else {
          const { reply } = await readBody(req), text = typeof reply === 'string' ? reply.trim().slice(0, 3000) : '';
          if ((state.wishes[i].reply || '') !== text) Object.assign(state.wishes[i], { reply: text || null, seen: false });   // neue Antwort: wieder als ungelesen melden
        }
        await saveState();
        return send(res, 200, { ok: true });
      }

      // --- Editor ---
      if (p === '/api/admin/content' && method === 'GET') {
        const doors = {}, files = { shared: await listFiles(path.join(CONTENT_DIR, 'shared')) };
        for (let n = 1; n <= 24; n++) { doors[n] = await readJson(path.join(doorDir(n), 'door.json'), null); files[n] = await listFiles(doorDir(n)); }
        return send(res, 200, { config: await readConfig(), doors, files, override: state.override, today: (await dayInfo()).today });
      }
      if (p === '/api/admin/config' && method === 'PUT') {
        const body = await readBody(req), err = configProblem(body);
        if (err) return send(res, 400, { error: err });
        await writeJsonSafe(path.join(CONTENT_DIR, 'config.json'), body, 'config.json');
        return send(res, 200, { ok: true });
      }
      if (p === '/api/admin/swap' && method === 'POST') {
        const { a, b } = await readBody(req);
        if (![a, b].every((n) => Number.isInteger(n) && n >= 1 && n <= 24) || a === b) return send(res, 400, { error: 'Zwei verschiedene Tage von 1 bis 24 nötig' });
        const used = [a, b].find((n) => state.opened[n] || Object.keys(state.responses[n] || {}).length);
        if (used) return send(res, 409, { error: `Türchen ${used} wurde schon geöffnet und lässt sich nicht tauschen (erst wieder schließen)` });
        await swapDoors(a, b);
        return send(res, 200, { ok: true });
      }
      let am = /^\/api\/admin\/door\/(\d+)$/.exec(p);
      if (am && (method === 'PUT' || method === 'DELETE')) {
        const n = Number(am[1]); if (n < 1 || n > 24) return send(res, 404, { error: 'unbekannt' });
        const file = path.join(doorDir(n), 'door.json'), bname = 'door' + String(n).padStart(2, '0') + '.json';
        if (method === 'DELETE') {
          try { await fsp.mkdir(BACKUP_DIR, { recursive: true }); await fsp.copyFile(file, path.join(BACKUP_DIR, bname)); await fsp.unlink(file); } catch { /* war schon leer */ }
          return send(res, 200, { ok: true });
        }
        const body = await readBody(req), err = doorProblem(body);
        if (err) return send(res, 400, { error: err });
        await writeJsonSafe(file, body, bname);
        return send(res, 200, { ok: true });
      }
      am = /^\/api\/admin\/upload\/(shared|\d+)$/.exec(p);
      if (am && method === 'POST') {
        const dir = where(am[1]); if (!dir) return send(res, 404, { error: 'unbekannt' });
        let name = cleanName(url.searchParams.get('name')); const ext = path.extname(name).toLowerCase();
        if (!name) return send(res, 400, { error: 'Dateiname fehlt' });
        if (/\.(heic|heif)$/i.test(name)) { req.resume(); return send(res, 400, { error: 'HEIC kann der Browser nicht anzeigen – bitte als JPG speichern.' }); }
        if (!MEDIA_EXT.has(ext)) { req.resume(); return send(res, 400, { error: 'Dateityp nicht erlaubt (erlaubt: ' + [...MEDIA_EXT].join(' ') + ')' }); }
        if (Number(req.headers['content-length'] || 0) > MAX_UPLOAD) { req.resume(); return send(res, 413, { error: 'Datei zu groß (max. ' + Math.round(MAX_UPLOAD / 1048576) + ' MB)' }); }
        await fsp.mkdir(dir, { recursive: true });
        const base = name.slice(0, name.length - ext.length); let k = 1;
        while (fs.existsSync(path.join(dir, name))) name = base + '-' + (++k) + ext;
        const target = path.join(dir, name), tmp = target + '.part'; let size = 0;
        try {
          await pipeline(req, new Transform({ transform(chunk, _e, cb) { size += chunk.length; cb(size > MAX_UPLOAD ? new Error('zu groß') : null, chunk); } }), fs.createWriteStream(tmp));
          await fsp.rename(tmp, target);
        } catch (e) { await fsp.unlink(tmp).catch(() => {}); return send(res, e.message === 'zu groß' ? 413 : 500, { error: 'Upload fehlgeschlagen: ' + e.message }); }
        return send(res, 200, { name, size });
      }
      am = /^\/api\/admin\/file\/(shared|\d+)\/(.+)$/.exec(p);
      if (am && (method === 'DELETE' || method === 'GET')) {
        const dir = where(am[1]); if (!dir) return send(res, 404, { error: 'unbekannt' });
        const file = safeJoin(dir, am[2]);
        if (!file || path.basename(file) === 'door.json' || path.basename(file).startsWith('.')) return send(res, 404, { error: 'nicht gefunden' });
        if (method === 'GET') return sendFile(req, res, file);   // Vorschau im Editor (auch für noch gesperrte Türchen)
        await fsp.unlink(file).catch(() => {});
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: 'unbekannt' });
    }

    // --- Three.js aus node_modules ---
    m = /^\/vendor\/three\/((?:build|examples\/jsm)\/.+)$/.exec(p);
    if (m) {
      const file = safeJoin(THREE_DIR, m[1]);
      return file ? sendFile(req, res, file, 'public, max-age=86400') : send(res, 404, 'Nicht gefunden');
    }

    // --- Frontend ---
    if (method === 'GET') {
      const file = safeJoin(PUBLIC_DIR, p === '/' ? 'index.html' : p === '/admin' ? 'admin.html' : p.slice(1));
      // Symbole ändern sich fast nie: eine Stunde ohne Nachfrage. 3D-Modelle dagegen immer per ETag prüfen (304 ist billig) – sonst zeigt der Browser nach einem Modell-Update tagelang die alte Fassung
      if (file) return sendFile(req, res, file, /^\/(icon|apple-touch-icon)/.test(p) ? 'public, max-age=3600, stale-while-revalidate=604800' : 'no-cache');
    }
    send(res, 404, 'Nicht gefunden');
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Serverfehler' });
  }
});

server.listen(PORT, () => {
  console.log(`Adventskalender läuft auf Port ${PORT}`);
  console.log(`Content: ${CONTENT_DIR}\nData:    ${DATA_DIR}`);
  if (ADMIN_TOKEN === 'advent') console.warn('WARNUNG: ADMIN_TOKEN ist der Standardwert – bitte ändern!');
});
// Docker stop / Strg+C: sauber beenden statt nach 10 s hart abgeschossen zu werden
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(() => process.exit(0)); server.closeAllConnections?.(); setTimeout(() => process.exit(0), 2000).unref(); });
