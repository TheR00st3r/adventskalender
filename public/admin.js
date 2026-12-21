// Einrichtungs-Assistent / Editor für den Adventskalender (läuft unter /admin).
// Alles wird über /api/admin/* gespeichert (Token im Kopf "x-admin-token"); der Server legt vorher Sicherungen in content/.backup/ ab.

import { UNLOCKS, DEFAULT_DAYS, unlockDays, validDay } from '/js/unlocks.js';   // Freischaltung der Winteraktivitäten (dieselbe Liste wie im Dorf)

// ---------- Hilfen ----------
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag); let value;
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'value') value = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v);
  }
  for (const kid of kids.flat(3)) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  if (value !== undefined) e.value = value;
  return e;
};
const pad = (n) => String(n).padStart(2, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EMOJIS = ['🎁', '💌', '📜', '📷', '🎟️', '❓', '🌟', '🎵', '🎬', '🍪', '☕', '🎄', '⛄', '🦌', '🔔', '🕯️', '❤️', '🍷', '🧦', '🎅', '✨', '🏠', '🧸', '🍫'];
const EXT = { image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'], audio: ['mp3', 'm4a', 'ogg', 'wav'], video: ['mp4', 'webm', 'mov'] };
const SAMPLES = ['Hier kommt später euer echtes Foto hin', 'Hier steht dein Text', 'von mir – oder von einem, der es besser kann', 'Dein ...', 'Überschrift'];

// ---------- Zustand ----------
const S = { token: sessionStorage.getItem('adv-token') || '', config: {}, doors: {}, files: {}, fresh: new Set(), override: null, today: '', responses: null };
const dirty = { config: false, doors: new Set() };
let saveTimer = 0, statusEl = null;

class AuthError extends Error {}
async function call(method, url, body) {
  const r = await fetch(url, { method, headers: { 'x-admin-token': S.token, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  if (r.status === 401) throw new AuthError('Passwort falsch');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status);
  return j;
}
function toast(msg, ms = 2600) { const t = h('div', { class: 'toast' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms); }
function setStatus(msg, cls = '') { if (statusEl) { statusEl.textContent = msg; statusEl.className = 'save-state ' + cls; } }

// ---------- Speichern (automatisch kurz nach der letzten Änderung) ----------
function touch(kind, n) {
  if (kind === 'config') dirty.config = true; else { dirty.doors.add(n); S.fresh.delete(n); }
  setStatus('Änderungen …'); clearTimeout(saveTimer); saveTimer = setTimeout(saveAll, 1500);
}
let saving = Promise.resolve(true);
// Speicherläufe nacheinander ausführen; Ergebnis false = etwas konnte nicht gespeichert werden (bleibt vorgemerkt)
function saveAll() { clearTimeout(saveTimer); return (saving = saving.then(saveNow)); }
async function saveNow() {
  if (!dirty.config && !dirty.doors.size) return true;
  setStatus('Speichert …');
  let pending = null;
  try {
    if (dirty.config) { dirty.config = false; pending = 'config'; await call('PUT', '/api/admin/config', S.config); }
    for (const n of [...dirty.doors]) { dirty.doors.delete(n); pending = n; if (S.doors[n]) await call('PUT', `/api/admin/door/${n}`, cleanDoor(S.doors[n])); }
    setStatus('Gespeichert ✓', 'ok'); return true;
  } catch (e) {
    if (pending === 'config') dirty.config = true; else if (pending) dirty.doors.add(pending);
    setStatus('Fehler: ' + e.message, 'err'); if (e instanceof AuthError) logout(); return false;
  }
}
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveAll(); } });   // Strg+S speichert sofort
addEventListener('beforeunload', (e) => { if (dirty.config || dirty.doors.size) { e.preventDefault(); e.returnValue = ''; } });
const cleanDoor = (d) => { const o = { ...d }; if (o.minigame === undefined) delete o.minigame; return o; };

// ---------- Login ----------
function logout() { sessionStorage.removeItem('adv-token'); S.token = ''; renderLogin('Bitte neu anmelden.'); }
function renderLogin(msg = '') {
  const app = $('#app'); const inp = h('input', { type: 'password', placeholder: 'Admin-Passwort (ADMIN_TOKEN)', autocomplete: 'current-password' }), err = h('p', { class: 'err-text' }, msg);
  const go = async () => { S.token = inp.value.trim(); err.textContent = ''; try { await load(); sessionStorage.setItem('adv-token', S.token); route(); } catch (e) { err.textContent = e instanceof AuthError ? 'Das Passwort stimmt nicht.' : 'Fehler: ' + e.message; } };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  app.replaceChildren(h('div', { class: 'login' }, h('h1', {}, '🎄 Adventskalender einrichten'), h('p', { class: 'lead' }, 'Hier machst du den Kalender persönlich: Texte, Fotos, Lieder und Spiele.'),
    h('div', { class: 'card' }, h('label', { class: 'f' }, h('span', { class: 'l' }, 'Passwort'), inp, h('span', { class: 'hint' }, 'Das ist der ADMIN_TOKEN aus deiner .env-Datei.')), h('button', { class: 'btn gold', onclick: go }, 'Anmelden'), err)));
  inp.focus();
}
async function load() {
  const c = await call('GET', '/api/admin/content');
  S.config = c.config || {}; S.doors = c.doors; S.files = c.files; S.override = c.override; S.today = c.today;
  for (let n = 1; n <= 24; n++) if (!S.doors[n]) S.doors[n] = null;
}

// ---------- Navigation ----------
const STEPS = [['start', '🎄', 'Start'], ['doors', '🚪', 'Türchen'], ['village', '🧝', 'Dorfbewohner'], ['special', '💝', 'Überraschung'], ['finish', '✅', 'Fertig'], ['progress', '📊', 'Fortschritt'], ['wishes', '✉️', 'Wunschpost']];
let cur = { step: 'start', door: null };
const go = (hash) => { location.hash = hash; };
function route() {
  const hsh = location.hash.replace(/^#/, ''), m = /^door\/(\d+)$/.exec(hsh);
  if (m && +m[1] >= 1 && +m[1] <= 24) cur = { step: 'doors', door: +m[1] };
  else cur = { step: STEPS.some((s) => s[0] === hsh) ? hsh : 'start', door: null };
  render();
}
addEventListener('hashchange', () => { if (S.token && $('#main')) { saveAll(); route(); } });

function render() {
  const app = $('#app'); statusEl = h('div', { class: 'save-state' }, dirty.config || dirty.doors.size ? 'Änderungen …' : '');
  const steps = h('div', { class: 'steps' }, STEPS.map(([id, ic, lb], i) => h('button', { class: 'step' + (cur.step === id ? ' on' : ''), onclick: () => go(id) }, h('span', { class: 'n' }, i + 1), ic + ' ' + lb)));
  const main = h('main', { id: 'main' });
  app.replaceChildren(h('header', { class: 'top' }, h('div', { class: 'top-in' }, h('div', { class: 'brand' }, '🎄 Adventskalender einrichten'), statusEl,
    h('a', { class: 'btn sm', href: '/?admin=' + encodeURIComponent(S.token) + '&skipintro', target: '_blank', rel: 'noopener' }, '👁 Dorf ansehen'), h('button', { class: 'btn sm ghost', onclick: logout }, 'Abmelden')), steps), main);
  ({ start: pageStart, doors: cur.door ? pageDoor : pageDoors, village: pageVillage, special: pageSpecial, finish: pageFinish, progress: pageProgress, wishes: pageWishes })[cur.step](main);
  scrollTo(0, 0);
}
function bottomNav(prev, next, nextLabel = 'Weiter ▶') {
  return h('div', { class: 'nav-bottom' }, prev ? h('button', { class: 'btn', onclick: () => go(prev) }, '◀ Zurück') : h('span'), next ? h('button', { class: 'btn gold', onclick: () => go(next) }, nextLabel) : h('span'));
}

// ---------- Formularelemente ----------
function field(label, input, hint) { return h('label', { class: 'f' }, h('span', { class: 'l' }, label), input, hint ? h('span', { class: 'hint' }, hint) : null); }
// Textfeld, das direkt in obj[key] schreibt (leer = Eintrag entfernen)
function txt(obj, key, onch, { area, rows, ph, type = 'text' } = {}) {
  const e = area ? h('textarea', { rows: rows || 4, placeholder: ph }) : h('input', { type, placeholder: ph });
  e.value = obj[key] ?? '';
  e.addEventListener('input', () => { if (e.value === '') delete obj[key]; else obj[key] = e.value; onch(); });
  return e;
}
function num(obj, key, onch, min, max, def) {
  const e = h('input', { type: 'number', min, max, step: 1, placeholder: def != null ? String(def) : '' }); e.value = obj[key] ?? '';
  e.addEventListener('input', () => { const v = parseInt(e.value, 10); if (Number.isFinite(v)) obj[key] = Math.min(max, Math.max(min, v)); else delete obj[key]; onch(); });
  return e;
}
function check(label, get, set) { const c = h('input', { type: 'checkbox' }); c.checked = !!get(); c.addEventListener('change', () => set(c.checked)); return h('label', { class: 'f chk' }, c, label); }
const lines = (arr) => (arr || []).join('\n');
const fromLines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

// ---------- Dateien: Auswahl + Upload ----------
const extOf = (f) => (f.split('.').pop() || '').toLowerCase();
function filesFor(n, kind) {
  const ok = EXT[kind] || [];
  return [...(S.files[n] || []).filter((f) => ok.includes(extOf(f.name))).map((f) => ({ value: f.name, label: f.name + ' · ' + sizeStr(f.size) })),
    ...(S.files.shared || []).filter((f) => ok.includes(extOf(f.name))).map((f) => ({ value: 'shared/' + f.name, label: 'gemeinsam: ' + f.name }))];
}
const sizeStr = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
const fileInfo = (n, v) => { const [w, name] = v.startsWith('shared/') ? ['shared', v.slice(7)] : [n, v]; return { w, name, f: (S.files[w] || []).find((x) => x.name === name) }; };

async function optimizeImage(file) {   // große Handy-Fotos auf Bildschirmgröße verkleinern (lädt schneller, spart Datenvolumen)
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), sc = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    if (blob && blob.size < file.size) return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { /* Original verwenden */ }
  return file;
}
function upload(where, file, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); x.open('POST', `/api/admin/upload/${where}?name=${encodeURIComponent(file.name)}`); x.setRequestHeader('x-admin-token', S.token);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch { /* leer */ } x.status === 200 ? resolve(j) : reject(new Error(j.error || 'Upload fehlgeschlagen (' + x.status + ')')); };
    x.onerror = () => reject(new Error('Verbindung unterbrochen')); x.send(file);
  });
}
async function uploadFiles(where, fileList, kind, bar) {
  const done = [];
  for (const f0 of fileList) {
    try {
      const f = kind === 'image' ? await optimizeImage(f0) : f0;
      const r = await upload(where, f, (p) => { if (bar) bar.firstChild.style.width = Math.round(p * 100) + '%'; });
      (S.files[where] ||= []).push({ name: r.name, size: r.size }); S.files[where].sort((a, b) => a.name.localeCompare(b.name, 'de')); done.push(r.name);
    } catch (e) { toast('⚠️ ' + f0.name + ': ' + e.message, 5000); }
  }
  if (bar) bar.firstChild.style.width = '0';
  return done;
}
const blobCache = new Map();
async function blobUrl(w, name) { const k = w + '/' + name; if (!blobCache.has(k)) { const r = await fetch(`/api/admin/file/${w}/${encodeURIComponent(name)}`, { headers: { 'x-admin-token': S.token } }); blobCache.set(k, r.ok ? URL.createObjectURL(await r.blob()) : null); } return blobCache.get(k); }

// Datei-Auswahl für obj[key] (Dropdown + Hochladen + Vorschau)
function filePicker(n, obj, key, kind, onch, { onSet } = {}) {
  const sel = h('select'), thumb = h('div', { class: 'thumb' }, kind === 'image' ? '🖼️' : kind === 'audio' ? '🎵' : '🎬'), bar = h('div', { class: 'progress' }, h('i'));
  const input = h('input', { type: 'file', accept: EXT[kind].map((e) => '.' + e).join(','), hidden: true });
  const refresh = () => {
    const cur = obj[key] || '', opts = filesFor(n, kind);
    sel.replaceChildren(h('option', { value: '' }, '– Datei wählen –'), ...opts.map((o) => h('option', { value: o.value }, o.label)));
    if (cur && !opts.some((o) => o.value === cur)) sel.append(h('option', { value: cur }, cur + ' (fehlt!)'));
    sel.value = cur; preview();
  };
  const preview = async () => {
    const v = obj[key]; thumb.style.backgroundImage = ''; if (!v || kind !== 'image') return;
    const { w, name, f } = fileInfo(n, v); if (!f) return;
    const u = await blobUrl(w, name); if (u && obj[key] === v) { thumb.style.backgroundImage = `url(${u})`; thumb.textContent = ''; }
  };
  sel.addEventListener('change', () => { if (sel.value) obj[key] = sel.value; else delete obj[key]; onch(); onSet?.(); preview(); });
  input.addEventListener('change', async () => {
    const names = await uploadFiles(n, [...input.files], kind, bar); input.value = '';
    if (names.length) { obj[key] = names[0]; onch(); onSet?.(); refresh(); toast('Hochgeladen ✓'); }
  });
  refresh();
  return h('div', {}, h('div', { class: 'pick' }, kind === 'image' ? thumb : null, sel, h('button', { class: 'btn sm', type: 'button', onclick: () => input.click() }, '⬆ Hochladen'), input), bar);
}

// ---------- Seite: Start ----------
function pageStart(main) {
  const c = S.config, t = () => touch('config');
  const musicSel = h('select'); const refreshMusic = () => { const opts = (S.files.shared || []).filter((f) => EXT.audio.includes(extOf(f.name))); musicSel.replaceChildren(h('option', { value: '' }, '– Winterlied (mitgeliefert) –'), h('option', { value: 'off' }, '– keine Musik –'), ...opts.map((f) => h('option', { value: 'shared/' + f.name }, f.name + ' · ' + sizeStr(f.size)))); musicSel.value = c.music || ''; };
  refreshMusic(); musicSel.addEventListener('change', () => { c.music = musicSel.value || null; t(); });
  const mbar = h('div', { class: 'progress' }, h('i')), mfile = h('input', { type: 'file', accept: '.mp3,.m4a,.ogg,.wav', hidden: true });
  mfile.addEventListener('change', async () => { const n = await uploadFiles('shared', [...mfile.files], 'audio', mbar); mfile.value = ''; if (n.length) { c.music = 'shared/' + n[0]; t(); refreshMusic(); toast('Musik hochgeladen ✓'); } });
  main.append(h('h2', {}, 'Willkommen 🎄'), h('p', { class: 'lead' }, 'In ein paar Schritten machst du den Kalender persönlich. Alles wird automatisch gespeichert – du kannst jederzeit aufhören und später weitermachen. Oben siehst du die Schritte, mit „Weiter“ geht es der Reihe nach.'),
    h('div', { class: 'card' }, h('h3', {}, 'Titel & Begrüßung'),
      field('Titel des Dorfes', txt(c, 'title', t, { ph: 'Unser Adventsdorf' }), 'Steht links oben und im Begrüßungsfenster.'),
      field('Begrüßungstext', txt(c, 'intro', t, { area: true, rows: 5 }), 'Das liest sie als Erstes, bevor sie ins Dorf geht.'),
      field('Jahr', num(c, 'year', t, 2024, 2100, 'aktuelles Jahr'), 'Leer lassen = das laufende Jahr. Die Türchen öffnen sich nur im Dezember dieses Jahres.')),
    h('div', { class: 'card' }, h('h3', {}, 'Hintergrundmusik (optional)'),
      field('Lied', musicSel, 'Läuft leise im Dorf, sie kann es mit dem Lautsprecher-Knopf ausschalten.'),
      h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => mfile.click() }, '⬆ Neue Musik hochladen (mp3/m4a)'), mfile), mbar),
    unlockCard(c, t),
    bottomNav(null, 'doors', 'Weiter zu den Türchen ▶'));
}

// Freischaltung: ab welchem Dezembertag gibt es welche Aktivität (config.json → freischaltung: { skate: 4, … }); leer = Standard, 0 = immer offen
function unlockCard(c, t) {
  const note = h('p', { class: 'hint', style: 'margin:8px 0 0' }), card = h('div', { class: 'card', id: 'unlock-card' });
  const paintNote = () => { const d = unlockDays(c.freischaltung), raw = c.freischaltung || {}, tr = raw.train ?? DEFAULT_DAYS.train, np = raw.nordpol ?? DEFAULT_DAYS.nordpol;
    note.textContent = tr > 0 && (np === 0 || np < tr) ? `⚠️ Die Fahrt zum Nordpol braucht den Zug – sie beginnt deshalb erst mit den Rundfahrten, also am ${d.nordpol}. Dezember.` : ''; };
  const inputs = UNLOCKS.map((u) => {
    const e = h('input', { type: 'number', min: 0, max: 24, step: 1, placeholder: String(u.day), 'data-key': u.key, 'aria-label': u.name + ': ab Dezembertag' });
    e.value = c.freischaltung?.[u.key] ?? '';
    e.addEventListener('input', () => {
      const v = e.value.trim() === '' ? null : Number(e.value), f = { ...(c.freischaltung || {}) };
      if (v !== null && !validDay(v)) { e.classList.add('bad'); e.setCustomValidity('Tag 1 bis 24 oder 0'); note.textContent = '⚠️ ' + u.name + ': bitte einen Tag von 1 bis 24 eintragen (oder 0 = immer offen). Bis dahin bleibt der alte Wert.'; return; }
      e.classList.remove('bad'); e.setCustomValidity('');
      if (v === null) delete f[u.key]; else f[u.key] = v;
      if (Object.keys(f).length) c.freischaltung = f; else delete c.freischaltung;
      paintNote(); t();
    });
    return field(u.emoji + ' ' + u.name, e, 'Standard: ' + (u.day ? 'ab dem ' + u.day + '. Dezember' : 'immer'));
  });
  const reset = h('button', { class: 'btn sm', type: 'button', onclick: () => { delete c.freischaltung; for (const f of card.querySelectorAll('input')) { f.value = ''; f.classList.remove('bad'); f.setCustomValidity(''); } paintNote(); t(); } }, '↺ Standard-Tage');
  card.append(h('h3', {}, 'Winteraktivitäten freischalten'),
    h('p', { class: 'hint', style: 'margin:2px 0 12px' }, 'Ab welchem Dezembertag gibt es was im Dorf? Vorher fehlt es, und an der Stelle steht nur ein kleines Schild „Ab dem … – schau wieder vorbei!“. Leer = Standard, 0 = von Anfang an offen. Alles andere (Rodeln, Schneemobil, Iglu, Sterne …) ist immer offen.'),
    h('div', { class: 'grid2' }, inputs), note, h('div', { class: 'row', style: 'margin-top:8px' }, reset));
  paintNote(); return card;
}

// ---------- Seite: Türchen-Übersicht ----------
const GAMES = {
  catch: { l: 'Schneeflocken fangen', i: '❄️', def: { count: 8 }, f: [{ k: 'count', l: 'Anzahl', t: 'num', min: 3, max: 40 }, { l: 'Kohle einbauen (darf nicht angetippt werden)', t: 'check', get: (m) => !!m.bad?.length, set: (m, v) => { if (v) m.bad = ['🪨']; else delete m.bad; } }] },
  memory: { l: 'Memory', i: '🃏', def: { pairs: 6 }, f: [{ k: 'pairs', l: 'Paare', t: 'num', min: 3, max: 10 }, { k: 'images', l: 'Eigene Fotos statt Symbolen (optional, ein Foto pro Paar)', t: 'files', kind: 'image' }] },
  sequence: { l: 'Lichter-Folge merken', i: '🔴', def: { rounds: 4 }, f: [{ k: 'rounds', l: 'Runden', t: 'num', min: 2, max: 8 }] },
  slide: { l: 'Schiebepuzzle', i: '🧩', def: {}, f: [{ k: 'image', l: 'Foto als Puzzle (optional, sonst Zahlen)', t: 'file', kind: 'image' }] },
  word: { l: 'Wort aus Buchstaben', i: '🔤', def: { word: 'WEIHNACHT' }, f: [{ k: 'word', l: 'Lösungswort', t: 'text', upper: true }, { k: 'hint', l: 'Hinweis', t: 'text' }] },
  odd: { l: 'Außenseiter finden', i: '🔎', def: { rounds: 5 }, f: [{ k: 'rounds', l: 'Runden', t: 'num', min: 3, max: 8 }] },
  numbers: { l: 'Zahlen-Jagd', i: '🔢', def: { count: 12 }, f: [{ k: 'count', l: 'Größte Zahl', t: 'num', min: 6, max: 20 }] },
  lightsout: { l: 'Lichter an', i: '💡', def: { size: 4 }, f: [{ k: 'size', l: 'Feldgröße (3 = leicht, 6 = schwer)', t: 'num', min: 3, max: 6 }] },
  timing: { l: 'Sternschuss (Timing)', i: '⭐', def: { hits: 3 }, f: [{ k: 'hits', l: 'Treffer nötig', t: 'num', min: 2, max: 6 }] },
  maze: { l: 'Labyrinth', i: '🌀', def: { size: 8 }, f: [{ k: 'size', l: 'Größe (8 = leicht, 11 = groß)', t: 'num', min: 5, max: 14 }] },
  hangman: { l: 'Galgenmännchen (Schneemann)', i: '⛄', def: { word: 'LEBKUCHEN', lives: 8 }, f: [{ k: 'word', l: 'Lösungswort', t: 'text', upper: true }, { k: 'hint', l: 'Hinweis', t: 'text' }, { k: 'lives', l: 'Versuche', t: 'num', min: 4, max: 12 }] },
  stack: { l: 'Geschenke stapeln', i: '🎁', def: { levels: 8 }, f: [{ k: 'levels', l: 'Stufen', t: 'num', min: 4, max: 12 }] },
  runner: { l: 'Rentier-Hüpfer', i: '🦌', def: { count: 10 }, f: [{ k: 'count', l: 'Hindernisse', t: 'num', min: 5, max: 20 }] },
  whack: { l: 'Schneemann-Wiese', i: '😈', def: { count: 10 }, f: [{ k: 'count', l: 'Treffer', t: 'num', min: 5, max: 20 }] },
};
const gameLabel = (g) => (GAMES[g?.type] ? GAMES[g.type].i + ' ' + GAMES[g.type].l : '–');
const defaultGame = (n) => S.config.minigames?.[n];
const exists = (n) => !!S.doors[n] && !S.fresh.has(n);

// Inhalte zweier Tage tauschen (ist einer leer, wird verschoben). Liefert true, wenn getauscht wurde.
async function swapDoors(a, b) {
  const q = !exists(b) ? `Inhalt von Tag ${a} auf den leeren Tag ${b} verschieben?` : !exists(a) ? `Inhalt von Tag ${b} auf den leeren Tag ${a} verschieben?` : `Tag ${a} und Tag ${b} tauschen?`;
  if (!confirm(q + ' Titel, Inhalt, Dateien und Minispiel wandern mit.')) return false;
  if (!(await saveAll())) { toast('⚠️ Erst muss das Speichern klappen – nichts getauscht.', 5000); return false; }
  try { await call('POST', '/api/admin/swap', { a, b }); await load(); } catch (e) { if (e instanceof AuthError) logout(); else toast('⚠️ ' + e.message, 5000); return false; }
  S.fresh.clear(); blobCache.clear(); toast('Getauscht ✓');
  return true;
}
// Ein geöffnetes Türchen wieder schließen (danach ist es für sie wie neu)
async function closeDoor(n) {
  if (!confirm(`Türchen ${n} wieder schließen? Ihre Antworten und eingelösten Gutscheine zu diesem Türchen werden dabei gelöscht.`)) return;
  try { await call('POST', '/api/admin/close', { n }); } catch (e) { if (e instanceof AuthError) logout(); else toast('⚠️ ' + e.message, 5000); return; }
  toast(`Türchen ${n} ist wieder zu ✓`); render();
}
// Karte ziehbar machen: auf eine andere Karte fallen lassen = tauschen
const DRAG = 'text/x-door';
function dragSwap(card, n) {
  card.draggable = true;
  card.addEventListener('dragstart', (e) => { e.dataTransfer.setData(DRAG, String(n)); e.dataTransfer.effectAllowed = 'move'; });
  card.addEventListener('dragover', (e) => { if (!e.dataTransfer.types.includes(DRAG)) return; e.preventDefault(); card.classList.add('drop'); });
  card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('drop'); });
  card.addEventListener('drop', async (e) => { e.preventDefault(); card.classList.remove('drop'); const from = Number(e.dataTransfer.getData(DRAG)); if (from && from !== n && await swapDoors(from, n)) render(); });
  return card;
}
// Auswahl auf der Türchen-Seite (funktioniert auch am Handy)
function swapCard(n) {
  const sel = h('select', { disabled: true }), btn = h('button', { class: 'btn', type: 'button', disabled: true }, '⇄ Tauschen'), note = h('span', { class: 'hint' }, 'Lade …');
  sel.addEventListener('change', () => { btn.disabled = !sel.value; });
  btn.addEventListener('click', async () => { const to = Number(sel.value); if (to && await swapDoors(n, to)) go('door/' + to); });
  (async () => {
    let opened;
    try { opened = await call('GET', '/api/admin/opened'); } catch (e) { note.textContent = 'Konnte den Öffnungsstand nicht laden: ' + e.message; return; }
    const others = [...Array(24)].map((_, i) => i + 1).filter((m) => m !== n);
    sel.replaceChildren(h('option', { value: '' }, '– Tag wählen –'), ...others.map((m) => h('option', { value: m, disabled: !!opened[m] }, `Tag ${m} – ` + (opened[m] ? 'schon geöffnet' : exists(m) ? (S.doors[m].title || 'Türchen ' + m) : 'leer'))));
    sel.disabled = !!opened[n];
    note.textContent = opened[n] ? `Dieses Türchen wurde am ${shortTime(opened[n])} geöffnet und lässt sich nicht tauschen. Dafür erst wieder schließen.` : 'Titel, Inhalt, Dateien und Minispiel wandern mit. Ist der andere Tag leer, wird nur verschoben.';
    if (opened[n]) note.after(h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn', type: 'button', onclick: () => closeDoor(n) }, '🔒 Wieder schließen')));
  })();
  return h('div', { class: 'card' }, h('h3', {}, 'Verschieben / Tauschen'), h('div', { class: 'row' }, h('div', { class: 'grow' }, sel), btn), note);
}

const shortTime = (iso) =>new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

async function pageDoors(main) {
  let opened = null;   // bei jedem Aufruf frisch: während die Seite offen ist, können Türchen geöffnet werden
  try { opened = await call('GET', '/api/admin/opened'); } catch (e) { if (e instanceof AuthError) return logout(); }
  const filled = [...Array(24)].filter((_, i) => exists(i + 1)).length;
  const count = opened ? Object.keys(opened).length : 0;
  const openedInfo = !opened ? 'Der Öffnungsstand konnte nicht geladen werden.' : `${count} von 24 Türchen ${count === 1 ? 'wurde' : 'wurden'} schon geöffnet.`;
  main.append(h('h2', {}, 'Türchen 🚪'), h('p', { class: 'lead' }, `${filled} von 24 Türchen sind befüllt. ${openedInfo} Tippe auf ein Türchen, um es zu bearbeiten. Zum Tauschen zweier Tage ziehst du ein Türchen mit der Maus auf ein anderes (am Handy: im Türchen unter „Verschieben / Tauschen“). Leere Türchen zeigen ihr „wird noch vom Weihnachtsmann gefüllt“.`),
    h('div', { class: 'doors' }, [...Array(24)].map((_, i) => {
      const n = i + 1, d = S.doors[n], ex = exists(n), pr = ex ? problems(n).filter((p) => p.lvl === 'err').length : 0;
      const g = !ex ? null : d.minigame === null ? null : (d.minigame || defaultGame(n));
      const at = opened?.[n];
      const card = h('button', { class: 'dcard'+ (ex ? '' : ' empty') + (at ? ' opened' : ''), onclick: () => go('door/' + n) }, h('span', { class: 'num' }, n), h('span', { class: 'ico' }, ex ? (d.icon || '🎁') : '＋'),
        h('span', { class: 'tt' }, ex ? (d.title || 'Türchen ' + n) : 'leer – befüllen'),
        h('span', { class: 'chips' }, at ? h('span', { class: 'chip opened' }, '📬 geöffnet', h('br'), shortTime(at)) : null,
          ex ? [pr ? h('span', { class: 'chip warn' }, pr + ' Problem' + (pr > 1 ? 'e' : '')) : h('span', { class: 'chip ok' }, '✓ fertig'), g ? h('span', { class: 'chip game' }, GAMES[g.type]?.i || '🎮') : null] : [defaultGame(n) ? h('span', { class: 'chip game' }, (GAMES[defaultGame(n).type]?.i || '🎮') + ' Spiel vorbereitet') : null]));
      if (opened && !at) dragSwap(card, n);   // geöffnete Türchen bleiben, wo sie sind
      return h('div', { class: 'dwrap' }, card, h('div', { class: 'dact' },
        h('button', { class: 'btn sm', type: 'button', 'aria-label': `Vorschau Türchen ${n}`, onclick: () => showPreview(n) }, '👁 Vorschau'),
        at ? h('button', { class: 'btn sm', type: 'button', 'aria-label': `Türchen ${n} wieder schließen`, onclick: () => closeDoor(n) }, '🔒 Schließen') : null));
    })),bottomNav('start', 'village', 'Weiter zu den Dorfbewohnern ▶'));
}

// ---------- Seite: ein Türchen bearbeiten ----------
const BLOCKS = {
  text: { l: 'Text / Brief', i: '💌', blank: () => ({ type: 'text', heading: '', text: '', signature: '' }), f: [{ k: 'heading', l: 'Überschrift (optional)', t: 'text', ph: 'Liebste,' }, { k: 'text', l: 'Text', t: 'area', rows: 7 }, { k: 'signature', l: 'Unterschrift (optional)', t: 'text', ph: 'Dein …' }, { k: 'typewriter', l: 'Wie von Hand getippt erscheinen lassen', t: 'check' }] },
  poem: { l: 'Gedicht / Spruch', i: '📜', blank: () => ({ type: 'poem', text: '', author: '' }), f: [{ k: 'text', l: 'Text (Zeilenumbrüche bleiben erhalten)', t: 'area', rows: 6 }, { k: 'author', l: 'Von (optional)', t: 'text' }] },
  photo: { l: 'Foto', i: '📷', blank: () => ({ type: 'photo', file: '', caption: '' }), f: [{ k: 'file', l: 'Foto', t: 'file', kind: 'image' }, { k: 'caption', l: 'Bildunterschrift (optional)', t: 'text' }] },
  gallery: { l: 'Fotogalerie', i: '🖼️', blank: () => ({ type: 'gallery', files: [] }), custom: 'gallery' },
  audio: { l: 'Lied / Audio', i: '🎵', blank: () => ({ type: 'audio', file: '', title: '' }), f: [{ k: 'file', l: 'Audio-Datei (mp3, m4a)', t: 'file', kind: 'audio' }, { k: 'title', l: 'Titel', t: 'text' }, { k: 'lyrics', l: 'Text zum Mitlesen (optional)', t: 'area', rows: 5 }] },
  spotify: { l: 'Spotify-Lied', i: '🟢', blank: () => ({ type: 'spotify', url: '', title: '' }), f: [{ k: 'url', l: 'Spotify-Link (Lied, Album oder Playlist → Teilen → Link kopieren)', t: 'text', ph: 'https://open.spotify.com/track/…' }, { k: 'title', l: 'Titel (optional)', t: 'text' }, { k: 'lyrics', l: 'Text zum Mitlesen (optional)', t: 'area', rows: 5 }] },
  video: { l: 'Video', i: '🎬', blank: () => ({ type: 'video', file: '' }), f: [{ k: 'file', l: 'Video (mp4)', t: 'file', kind: 'video' }, { k: 'poster', l: 'Vorschaubild (optional)', t: 'file', kind: 'image' }] },
  hint: { l: 'Hinweis / echte Aktion', i: '🎅', blank: () => ({ type: 'hint', emoji: '🎅', text: '' }), f: [{ k: 'emoji', l: 'Symbol', t: 'text', ph: '🎅' }, { k: 'text', l: 'Mitteilung (z. B. „Schau heute Abend unter das Kopfkissen!“)', t: 'area', rows: 4 }] },
  coupon: { l: 'Gutschein', i: '🎟️', blank: () => ({ type: 'coupon', title: '', text: '', valid: '', key: 'gutschein' + Math.random().toString(36).slice(2, 5) }), f: [{ k: 'title', l: 'Was wird geschenkt?', t: 'text', ph: '1× Frühstück ans Bett' }, { k: 'text', l: 'Beschreibung', t: 'area', rows: 3 }, { k: 'valid', l: 'Gültigkeit (optional)', t: 'text', ph: 'einlösbar bis 31.01.' }] },
  quiz: { l: 'Quiz', i: '❓', blank: () => ({ type: 'quiz', intro: 'Wie gut kennst du mich?', questions: [{ q: '', options: ['', ''], answer: 0 }], successText: 'Du kennst mich wirklich gut. ❤️' }), custom: 'quiz' },
  input: { l: 'Eingabefeld (sie schreibt dir)', i: '✉️', blank: () => ({ type: 'input', prompt: '', placeholder: '', multiline: true, button: 'Abschicken ✉️', key: 'antwort' + Math.random().toString(36).slice(2, 5) }), f: [{ k: 'prompt', l: 'Frage / Aufforderung', t: 'text', ph: 'Was wünschst du dir?' }, { k: 'placeholder', l: 'Platzhalter im Feld', t: 'text' }, { k: 'multiline', l: 'Mehrzeilig', t: 'check' }, { k: 'button', l: 'Beschriftung des Knopfes', t: 'text' }] },
  link: { l: 'Link', i: '🔗', blank: () => ({ type: 'link', url: '', label: '' }), f: [{ k: 'url', l: 'Adresse (https://…)', t: 'text', ph: 'https://' }, { k: 'label', l: 'Text des Links', t: 'text' }] },
};

function pageDoor(main) {
  const n = cur.door;
  if (!S.doors[n]) { S.doors[n] = { title: 'Türchen ' + n, icon: '🎁', blocks: [] }; S.fresh.add(n); }
  const d = S.doors[n], t = () => touch('door', n), rerender = () => { const y = scrollY; render(); scrollTo(0, y); };
  d.blocks ||= [];

  const iconIn = txt(d, 'icon', t, { ph: '🎁' }); iconIn.style.maxWidth = '120px';
  const emojis = h('div', { class: 'emojis' }, EMOJIS.map((e) => h('button', { type: 'button', onclick: () => { d.icon = e; iconIn.value = e; t(); } }, e)));

  // Minispiel
  const gsel = h('select', {}, h('option', { value: 'default' }, defaultGame(n) ? `Standard: ${gameLabel(defaultGame(n))}` : 'Standard (kein Spiel)'), h('option', { value: 'none' }, 'Kein Spiel – öffnet sofort'), Object.entries(GAMES).map(([k, g]) => h('option', { value: k }, g.i + ' ' + g.l)));
  gsel.value = d.minigame === undefined ? 'default' : d.minigame === null ? 'none' : d.minigame.type;
  gsel.addEventListener('change', () => { const v = gsel.value; if (v === 'default') delete d.minigame; else if (v === 'none') d.minigame = null; else d.minigame = { type: v, ...structuredClone(GAMES[v].def) }; t(); rerender(); });
  const gbox = h('div');
  const gm = d.minigame === undefined ? defaultGame(n) : d.minigame;
  if (d.minigame && GAMES[d.minigame.type]) {
    const m = d.minigame;
    gbox.append(h('div', { class: 'grid2' }, GAMES[m.type].f.map((f) => {
      if (f.t === 'num') return field(f.l, num(m, f.k, t, f.min, f.max, GAMES[m.type].def[f.k]));
      if (f.t === 'check') return check(f.l, () => f.get(m), (v) => { f.set(m, v); t(); });
      if (f.t === 'file') return field(f.l, filePicker(n, m, f.k, f.kind, t));
      if (f.t === 'files') return h('div', { class: 'f', style: 'grid-column:1/-1' }, h('span', { class: 'l' }, f.l), fileList(n, m, f.k, t, m.pairs || 6));
      const e = txt(m, f.k, t); if (f.upper) e.addEventListener('input', () => { e.value = e.value.toUpperCase(); m[f.k] = e.value; }); return field(f.l, e);
    }), field('Einleitungstext (optional)', txt(m, 'intro', t))));
  } else if (gm && d.minigame === undefined) gbox.append(h('p', { class: 'hint' }, 'Dieses Spiel ist für das Türchen vorbereitet. Wähle oben ein anderes, wenn du magst.'));
  const tryBtn = gm && GAMES[gm.type] ? h('button', { class: 'btn sm', type: 'button', onclick: () => tryGame(gm, n) }, '▶ Spiel ausprobieren') : null;

  main.append(h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => go('doors') }, '◀ Alle Türchen'), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', disabled: n <= 1, onclick: () => go('door/' + (n - 1)) }, '‹ ' + (n - 1)), h('span', { class: 'pill' }, 'Türchen ' + n), h('button', { class: 'btn sm', disabled: n >= 24, onclick: () => go('door/' + (n + 1)) }, (n + 1) + ' ›')),
    h('h2', { style: 'margin-top:14px' }, `${d.icon || '🎁'} Türchen ${n}`),
    h('div', { class: 'card' }, h('div', { class: 'grid2' }, field('Titel', txt(d, 'title', t, { ph: 'Titel im Fenster' })), field('Symbol', iconIn)), emojis),
    h('div', { class: 'card' }, h('h3', {}, 'Minispiel'), h('p', { class: 'hint', style: 'margin:2px 0 12px' }, 'Das löst sie, bevor sich das Türchen öffnet.'), field('Spiel', gsel), gbox, tryBtn),
    h('h3', { style: 'margin:22px 0 10px' }, 'Inhalt'), h('p', { class: 'hint', style: 'margin:0 0 12px' }, 'Die Blöcke werden von oben nach unten angezeigt. Mische sie, wie du magst.'),
    ...d.blocks.map((b, i) => blockCard(n, d, b, i, t, rerender)),
    h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:10px' }, '＋ Block hinzufügen'), h('div', { class: 'addrow' }, Object.entries(BLOCKS).map(([k, b]) => h('button', { class: 'btn', onclick: () => { d.blocks.push(b.blank()); t(); rerender(); } }, b.i + ' ' + b.l)))),
    swapCard(n),
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn gold', onclick: () => showPreview(n) }, '👁 Vorschau'), h('button', { class: 'btn', onclick: () => previewDoor(n) }, '🏘 Im Dorf ansehen'),h('span', { class: 'spacer' }), exists(n) ? h('button', { class: 'btn danger sm', onclick: () => clearDoor(n) }, '🗑 Türchen leeren') : null),
    h('div', { class: 'nav-bottom' }, h('button', { class: 'btn', onclick: () => go(n > 1 ? 'door/' + (n - 1) : 'doors') }, '◀ ' + (n > 1 ? 'Türchen ' + (n - 1) : 'Übersicht')), h('button', { class: 'btn gold', onclick: () => go(n < 24 ? 'door/' + (n + 1) : 'village') }, n < 24 ? `Weiter zu Türchen ${n + 1} ▶` : 'Weiter zu den Dorfbewohnern ▶')));
}

function blockCard(n, d, b, i, t, rerender) {
  const spec = BLOCKS[b.type] || { l: b.type, i: '❔', f: [] };
  const move = (dx) => { const j = i + dx; if (j < 0 || j >= d.blocks.length) return; [d.blocks[i], d.blocks[j]] = [d.blocks[j], d.blocks[i]]; t(); rerender(); };
  const body = h('div', { class: 'bb' });
  if (spec.custom === 'gallery') body.append(galleryEditor(n, b, t));
  else if (spec.custom === 'quiz') body.append(quizEditor(b, t, rerender));
  else for (const f of spec.f) {
    if (f.t === 'check') body.append(check(f.l, () => b[f.k], (v) => { if (v) b[f.k] = true; else delete b[f.k]; t(); }));
    else if (f.t === 'file') body.append(field(f.l, filePicker(n, b, f.k, f.kind, t)));
    else body.append(field(f.l, txt(b, f.k, t, { area: f.t === 'area', rows: f.rows, ph: f.ph })));
  }
  if (!spec.f && !spec.custom) body.append(h('p', { class: 'hint' }, 'Unbekannter Block-Typ – bleibt unverändert erhalten.'));
  return h('div', { class: 'block' }, h('div', { class: 'bh' }, h('span', {}, spec.i), h('span', { class: 't' }, spec.l), h('button', { class: 'btn sm', title: 'nach oben', disabled: i === 0, onclick: () => move(-1) }, '↑'), h('button', { class: 'btn sm', title: 'nach unten', disabled: i === d.blocks.length - 1, onclick: () => move(1) }, '↓'),
    h('button', { class: 'btn sm danger', title: 'Block löschen', onclick: () => { if (confirm('Diesen Block löschen?')) { d.blocks.splice(i, 1); t(); rerender(); } } }, '✕')), body);
}

// Liste von Fotos (Memory-Bilder): arr in obj[key] = ["a.jpg", ...]
function fileList(n, obj, key, t, want) {
  const box = h('div'), arr = obj[key] ||= [];
  const draw = () => {
    box.replaceChildren(...arr.map((v, i) => { const tmp = { f: v }; return h('div', { class: 'opt-row' }, h('div', { style: 'flex:1' }, filePicker(n, tmp, 'f', 'image', () => { arr[i] = tmp.f || ''; t(); })), h('button', { class: 'btn sm danger', type: 'button', onclick: () => { arr.splice(i, 1); if (!arr.length) delete obj[key]; t(); draw(); } }, '✕')); }),
      h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => { arr.push(''); obj[key] = arr; t(); draw(); } }, '＋ Foto'), want ? h('span', { class: 'hint' }, `Gebraucht: ${want} Fotos (eins pro Paar)`) : null));
  };
  draw(); return box;
}
function galleryEditor(n, b, t) {
  const files = b.files ||= [], box = h('div'), bar = h('div', { class: 'progress' }, h('i')), multi = h('input', { type: 'file', accept: EXT.image.map((e) => '.' + e).join(','), multiple: true, hidden: true });
  const draw = () => {
    box.replaceChildren(...files.map((it, i) => { const o = typeof it === 'string' ? (files[i] = { file: it }) : it; return h('div', { class: 'card', style: 'padding:12px;background:#ffffff08' }, filePicker(n, o, 'file', 'image', t), field('Bildunterschrift (optional)', txt(o, 'caption', t)), h('button', { class: 'btn sm danger', type: 'button', onclick: () => { files.splice(i, 1); t(); draw(); } }, '✕ Entfernen')); }),
      h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => { files.push({ file: '' }); t(); draw(); } }, '＋ Foto'), h('button', { class: 'btn sm', type: 'button', onclick: () => multi.click() }, '⬆ Mehrere Fotos auf einmal hochladen'), multi), bar);
  };
  multi.addEventListener('change', async () => { const names = await uploadFiles(n, [...multi.files], 'image', bar); multi.value = ''; names.forEach((nm) => files.push({ file: nm })); if (names.length) { t(); draw(); toast(names.length + ' Foto(s) hochgeladen ✓'); } });
  draw(); return box;
}
function quizEditor(b, t, rerender) {
  const qs = b.questions ||= [], gid = Math.random().toString(36).slice(2);   // eine Radio-Gruppe pro Frage
  return h('div', {}, field('Einleitung (optional)', txt(b, 'intro', t)),
    qs.map((q, qi) => h('div', { class: 'q-card' }, field('Frage ' + (qi + 1), txt(q, 'q', t)),
      h('span', { class: 'hint', style: 'margin-bottom:6px' }, 'Antworten – der Punkt markiert die richtige:'),
      (q.options ||= []).map((o, oi) => { const r = h('input', { type: 'radio', name: 'q' + qi + '-' + gid, title: 'richtige Antwort' }); r.checked = q.answer === oi; r.addEventListener('change', () => { q.answer = oi; t(); });
        const e = h('input', { type: 'text', value: o, placeholder: 'Antwort ' + (oi + 1) }); e.addEventListener('input', () => { q.options[oi] = e.value; t(); });
        return h('div', { class: 'opt-row' }, r, e, h('button', { class: 'btn sm danger', type: 'button', disabled: q.options.length <= 2, onclick: () => { q.options.splice(oi, 1); if (q.answer >= q.options.length) q.answer = 0; t(); rerender(); } }, '✕')); }),
      h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', disabled: q.options.length >= 6, onclick: () => { q.options.push(''); t(); rerender(); } }, '＋ Antwort'), h('button', { class: 'btn sm danger', type: 'button', onclick: () => { qs.splice(qi, 1); t(); rerender(); } }, '🗑 Frage löschen')))),
    h('button', { class: 'btn sm', type: 'button', onclick: () => { qs.push({ q: '', options: ['', ''], answer: 0 }); t(); rerender(); } }, '＋ Frage'),
    field('Text bei lauter richtigen Antworten', txt(b, 'successText', t), 'Z. B. „Du kennst mich wirklich gut. ❤️“'));
}

function tryGame(g, n) {
  const dlg = h('dialog', {}, h('div', { class: 'in' }, h('div', { class: 'row', style: 'margin-bottom:10px' }, h('h3', {}, 'Spiel ausprobieren'), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', onclick: () => { dlg.close(); dlg.remove(); } }, 'Schließen')),
    h('iframe', { src: '/preview.html?cfg=' + encodeURIComponent(JSON.stringify(g)) + '&n=' + n })));
  document.body.append(dlg); dlg.showModal(); dlg.addEventListener('close', () => dlg.remove());
}
// Türchen so wie in server/index.js (loadDoor) aufbereiten; Dateien als blob:-Adressen, damit auch noch gesperrte Tage sichtbar sind
async function previewData(n) {
  if (!exists(n)) return { n, title: 'Noch ein Geheimnis', icon: '🎁', blocks: [{ type: 'hint', emoji: '🎅', text: 'Dieses Türchen wird noch vom Weihnachtsmann gefüllt …' }] };
  const { blocks, title, icon, minigame, ...single } = structuredClone(S.doors[n]);
  const list = Array.isArray(blocks) ? blocks : [single];
  const url = async (v) => { if (!v || /^https?:\/\//.test(v)) return v; const { w, name, f } = fileInfo(n, v); return (f && await blobUrl(w, name)) || ''; };
  for (const b of list) {
    if (['photo', 'audio', 'video'].includes(b.type)) b.file = await url(b.file);
    if (b.type === 'video') b.poster = await url(b.poster);
    if (b.type === 'gallery') b.files = await Promise.all((b.files || []).map(async (x) => { const o = typeof x === 'string' ? { file: x } : x; return { ...o, file: await url(o.file) }; }));
  }
  return { n, title: title || 'Türchen ' + n, icon: icon || '🎁', blocks: list };
}
// Inhalt eines Türchens direkt im Adminpanel ansehen – ändert weder Datum noch Fortschritt
function showPreview(n) {
  const d = S.doors[n], g = d?.minigame === undefined ? defaultGame(n) : d.minigame;
  const frame = h('iframe', { src: '/door-preview.html', title: 'Vorschau Türchen ' + n });
  const dlg = h('dialog', { class: 'door-preview' }, h('div', { class: 'in' }, h('div', { class: 'row', style: 'margin-bottom:10px' }, h('h3', {}, 'Vorschau Türchen ' + n), h('span', { class: 'spacer' }),
    g && GAMES[g.type] ? h('button', { class: 'btn sm', type: 'button', onclick: () => tryGame(g, n) }, '▶ Spiel ausprobieren') : null,
    h('button', { class: 'btn sm', type: 'button', onclick: () => dlg.close() }, 'Schließen')),
    g && GAMES[g.type] ? h('p', { class: 'hint', style: 'margin:0 0 10px' }, `Davor löst sie das Spiel „${GAMES[g.type].l}“. Hier siehst du gleich den Inhalt.`) : null, frame));
  frame.addEventListener('load', async () => {
    try { frame.contentWindow.showPreview(await previewData(n)); } catch (e) { toast('⚠️ Vorschau fehlgeschlagen: ' + e.message, 5000); }
  });
  document.body.append(dlg); dlg.showModal(); dlg.addEventListener('close', () => dlg.remove());
}
async function previewDoor(n) {
  await saveAll();
  const year = S.config.year || new Date().getFullYear();
  try { await call('POST', '/api/admin/date', { date: `${year}-12-${pad(n)}` }); S.override = `${year}-12-${pad(n)}`; } catch (e) { toast('⚠️ ' + e.message); return; }
  window.open('/?admin=' + encodeURIComponent(S.token) + '&skipintro', '_blank', 'noopener');
  toast(`Dorf geöffnet – Datum simuliert auf den ${n}. Dezember. Vor dem Schenken unter „Fertig“ zurücksetzen.`, 6000);
}
async function clearDoor(n) {
  if (!confirm(`Türchen ${n} wirklich leeren? (Eine Sicherung bleibt im Ordner content/.backup/.)`)) return;
  try { await call('DELETE', `/api/admin/door/${n}`); } catch (e) { toast('⚠️ ' + e.message); return; }
  S.doors[n] = null; S.fresh.delete(n); dirty.doors.delete(n); go('doors');
}

// ---------- Prüfen ----------
const SPOTIFY_RE = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show)\/[A-Za-z0-9]+/;
function problems(n) {
  const d = S.doors[n], out = [], err = (t, f) => out.push({ lvl: 'err', t, n }), warn = (t) => out.push({ lvl: 'warn', t, n });
  if (!d) return out;
  if (!d.title || /^Türchen \d+$/.test(d.title)) warn('Kein eigener Titel');
  const blocks = d.blocks || [];
  if (!blocks.length) err('Das Türchen hat noch keinen Inhalt');
  const fileOk = (f, what) => { if (!f) { err(`${what}: keine Datei gewählt`); return; } const { f: info } = fileInfo(n, f); if (!info) { err(`${what}: Datei „${f}“ fehlt`); return; } if (info.size > 15 * 1048576 && EXT.image.includes(extOf(f))) warn(`${what}: ${f} ist ${sizeStr(info.size)} groß (lädt am Handy langsam)`); };
  blocks.forEach((b, i) => {
    const nm = `Block ${i + 1} (${BLOCKS[b.type]?.l || b.type})`;
    if (['text', 'poem'].includes(b.type) && !(b.text || '').trim()) err(`${nm}: kein Text`);
    if (['photo', 'audio', 'video'].includes(b.type)) fileOk(b.file, nm);
    if (b.type === 'video' && b.poster) fileOk(b.poster, nm + ' Vorschaubild');
    if (b.type === 'gallery') { if (!(b.files || []).length) err(nm + ': keine Fotos'); (b.files || []).forEach((f) => fileOk(typeof f === 'string' ? f : f.file, nm)); }
    if (b.type === 'hint' && !(b.text || '').trim()) err(nm + ': kein Text');
    if (b.type === 'coupon' && !(b.title || '').trim()) err(nm + ': kein Titel');
    if (b.type === 'spotify' && !SPOTIFY_RE.test(b.url || '')) err(nm + ': Spotify-Link fehlt oder ist ungültig (https://open.spotify.com/track/…)');
    if (b.type === 'link' &&!/^https?:\/\//.test(b.url || '')) err(nm + ': Adresse muss mit https:// beginnen');
    if (b.type === 'input' && !(b.prompt || '').trim()) warn(nm + ': keine Frage/Aufforderung');
    if (b.type === 'quiz') (b.questions || []).forEach((q, qi) => { if (!(q.q || '').trim()) err(`${nm}: Frage ${qi + 1} ist leer`); if ((q.options || []).filter((o) => (o || '').trim()).length < 2) err(`${nm}: Frage ${qi + 1} braucht mindestens 2 Antworten`); else if (!(q.options[q.answer] || '').trim()) err(`${nm}: Frage ${qi + 1}: richtige Antwort ist leer`); });
    if (SAMPLES.some((s) => JSON.stringify(b).includes(s))) warn(`${nm}: enthält noch Beispieltext`);
  });
  const m = d.minigame;
  if (m && ['word', 'hangman'].includes(m.type) && !/^[A-ZÄÖÜß -]{3,}$/i.test(m.word || '')) err('Minispiel: Lösungswort fehlt oder enthält ungültige Zeichen');
  if (m?.type === 'memory' && m.images?.length && m.images.filter(Boolean).length < (m.pairs || 6)) err(`Minispiel Memory: ${m.pairs || 6} Fotos nötig (${m.images.filter(Boolean).length} gewählt)`);
  if (m?.type === 'memory') (m.images || []).filter(Boolean).forEach((f) => fileOk(f, 'Memory'));
  if (m?.type === 'slide' && m.image) fileOk(m.image, 'Schiebepuzzle');
  return out;
}

// ---------- Seite: Dorfbewohner ----------
function pageVillage(main) {
  const c = S.config, t = () => touch('config');
  const names = h('textarea', { rows: 8 }), quotes = h('textarea', { rows: 12 });
  names.value = lines(c.names); quotes.value = lines(c.quotes);
  names.addEventListener('input', () => { c.names = fromLines(names.value); t(); }); quotes.addEventListener('input', () => { c.quotes = fromLines(quotes.value); t(); });
  main.append(h('h2', {}, 'Dorfbewohner 🧝'), h('p', { class: 'lead' }, 'Die Figuren im Dorf plaudern, wenn man sie antippt. Hier kannst du Namen und Sprüche austauschen – gern mit Insidern, Kosenamen und Anspielungen auf eure gemeinsamen Erlebnisse.'),
    h('div', { class: 'card' }, field('Namen (einer pro Zeile)', names, 'So heißen die Dorfbewohner. Bei mehr Figuren als Namen werden Namen wiederverwendet.'), field('Sprüche (einer pro Zeile)', quotes, 'Jede Figur sagt zufällig einen davon.')), bottomNav('doors', 'special'));
}

// ---------- Seite: Überraschung ----------
function pageSpecial(main) {
  const sp = S.config.special ||= {}, t = () => touch('config');
  const gifts = h('textarea', { rows: 8 }); gifts.value = lines(sp.gifts); gifts.addEventListener('input', () => { sp.gifts = fromLines(gifts.value); t(); });
  main.append(h('h2', {}, 'Überraschung 💝'), h('p', { class: 'lead' }, 'Im Dorf gibt es einen besonderen Ort („Für dich“) mit einer Nachricht am Himmel und kleinen Geschenken, die sie sammeln kann.'),
    h('div', { class: 'card' }, field('Name des besonderen Ortes', txt(sp, 'name', t, { ph: 'Für dich' })), field('Nachricht', txt(sp, 'message', t, { area: true, rows: 3 }), 'Erscheint, wenn sie die Überraschung findet.'),
      field('Kleine Geschenke (eines pro Zeile)', gifts, 'Zum Beispiel Gutscheine, Komplimente oder Aufgaben für zwischendurch.'),
      field('Widmung im Goldenen Buch (Nordpol)', txt(sp, 'goldenBook', t, { area: true, rows: 4, ph: 'Was der Weihnachtsmann (also du) am Ende der Seite geschrieben hat …' }), 'Steht ab Heiligabend im Goldenen Buch unter dem, was im Dezember alles erlebt wurde.')), bottomNav('village', 'finish', 'Weiter zur Prüfung ▶'));
}

// ---------- Seite: Fertig ----------
async function pageFinish(main) {
  await saveAll();
  try { const cc = await call('GET', '/api/admin/content'); S.override = cc.override; S.files = cc.files; } catch { /* Anzeige nutzt den letzten Stand */ }
  const all = [], filled = [...Array(24)].filter((_, i) => exists(i + 1)).length;
  for (let n = 1; n <= 24; n++) if (exists(n)) all.push(...problems(n));
  const errs = all.filter((p) => p.lvl === 'err'), warns = all.filter((p) => p.lvl === 'warn');
  const li = (st, text, link) => h('li', {}, h('span', { class: 'st' }, st), h('span', {}, text, link ? [' – ', h('button', { class: 'link', onclick: link[1] }, link[0])] : null));
  const items = [
    li(filled === 24 ? '✅' : '⚠️', `${filled} von 24 Türchen sind befüllt.` + (filled < 24 ? ' Leere Türchen zeigen „wird noch vom Weihnachtsmann gefüllt“.' : ''), filled < 24 ? ['zu den Türchen', () => go('doors')] : null),
    ...(errs.length ? errs.map((p) => li('❌', `Türchen ${p.n}: ${p.t}`, ['öffnen', () => go('door/' + p.n)])) : [li('✅', 'Keine Fehler in den Türchen.')]),
    ...warns.map((p) => li('⚠️', `Türchen ${p.n}: ${p.t}`, ['öffnen', () => go('door/' + p.n)])),
    li(S.token === 'advent' || S.token.length < 8 ? '⚠️' : '✅', S.token === 'advent' || S.token.length < 8 ? 'Das Admin-Passwort ist schwach. Setze in der .env einen langen, geheimen ADMIN_TOKEN und starte den Server neu.' : 'Admin-Passwort sieht gut aus.'),
    li(S.override ? '⚠️' : '✅', S.override ? `Das Datum ist noch auf den ${S.override} simuliert – vor dem Schenken auf Echtzeit stellen!` : 'Das Datum läuft in Echtzeit.'),
  ];
  const resp = h('div', {}, h('p', { class: 'hint' }, 'Lade …'));
  main.append(h('h2', {}, 'Fertig? ✅'), h('p', { class: 'lead' }, 'Das ist die Übersicht, ob alles bereit ist.'),
    h('div', { class: 'card' }, h('ul', { class: 'todo' }, items)),
    h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:10px' }, 'Vor der Übergabe'), h('p', { class: 'hint', style: 'margin:0 0 12px' }, 'Wenn du alles ausprobiert hast: Datum auf Echtzeit stellen und den Fortschritt zurücksetzen, damit für sie alle Türchen noch zu sind.'),
      h('div', { class: 'row' }, h('button', { class: 'btn gold', onclick: async () => { try { await call('POST', '/api/admin/date', { date: '' }); S.override = null; toast('Datum läuft jetzt in Echtzeit ✓'); render(); } catch (e) { toast('⚠️ ' + e.message); } } }, '🕐 Echtzeit setzen'),
        h('button', { class: 'btn danger', onclick: async () => { if (!confirm('Alle geöffneten Türchen, Antworten, Wunschzettel, Sterne, den Schneemann und die gezählten Aktionen zurücksetzen?')) return; try { await call('POST', '/api/admin/reset'); toast('Fortschritt zurückgesetzt ✓'); render(); } catch (e) { toast('⚠️ ' + e.message); } } }, '↺ Fortschritt zurücksetzen'))),
    h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:10px' }, 'Antworten von ihr'), resp), bottomNav('special', 'progress', 'Zum Fortschritt ▶'));
  try {
    const r = await call('GET', '/api/admin/responses'), rows = [];
    for (const [n, o] of Object.entries(r)) for (const [k, v] of Object.entries(o)) rows.push(h('tr', {}, h('td', {}, 'Türchen ' + n), h('td', {}, k), h('td', {}, typeof v.value === 'string' ? v.value : JSON.stringify(v.value)), h('td', {}, new Date(v.at).toLocaleString('de-DE'))));
    resp.replaceChildren(rows.length ? h('table', { class: 'resp' }, h('tr', {}, ['Türchen', 'Feld', 'Antwort', 'Wann'].map((x) => h('th', {}, x))), rows) : h('p', { class: 'hint' }, 'Noch keine Antworten.'));
  } catch (e) { resp.textContent = 'Konnte Antworten nicht laden: ' + e.message; }
}

// ---------- Seite: Fortschritt ----------
const STAR_SPOTS = ['Auf einem Dachfirst', 'Auf dem höchsten Baum', 'Hinter dem Iglu', 'Am Teichufer', 'Auf dem Marktstand', 'Auf dem höchsten Hügel', 'Bei der Eule'];   // Reihenfolge wie in world.js
const ACTIONS = [['heart', '❤️ Himmelsherz', 'höchstens 1× pro Besuch'], ['snowhit', '❄️ Schneeball-Treffer'], ['snowking', '👑 Schneeball-Champion', '7 Treffer in einem Besuch'], ['angel', '👼 Schneeengel'], ['angels', '🎶 Engelschor', '3 Engel in einem Besuch'],
  ['gift', '🎁 Weihnachtsmann-Geschenke'], ['cocoa', '☕ Heiße Schokolade'], ['mailbox', '✉️ Brief an den Weihnachtsmann'], ['sled', '🛷 Schlittenfahrten'], ['fireworks', '🎆 Feuerwerk'], ['igloo', '🏠 Blick ins Iglu'], ['snowpet', '⛄ Schneemann gestreichelt'],
  ['race', '🏁 Schneemobil-Rennen gefahren'], ['racewin', '🏆 Schneemobil-Rennen gewonnen'], ['snowfight', '☃️ Schneeballschlacht gespielt'], ['snowfightwin', '🎯 Schneeballschlacht gewonnen'], ['curling', '🥌 Eisstockspiel gespielt'], ['icecarve', '🧊 Eisskulptur geschnitzt'], ['glockenspiel', '🔔 Glockenspiel: 5 Töne geschafft'], ['dosenwerfen', '🥫 Dosenwerfen gespielt'],
  ['squirrel', '🐿️ Eichhörnchen gefüttert', 'pro Nuss'], ['bake', '🍪 Plätzchen gebacken', 'pro fertigem Beutel'], ['bakegift', '🎁 Plätzchen verschenkt'], ['train', '🚂 Fahrt mit dem PolarXpress'], ['nordpol', '🧭 Am Nordpol angekommen'], ['bell', '🔔 Glöckchen vom Weihnachtsmann'], ['cafesit', '🪑 Am Café-Tisch gesessen'], ['crib', '⭐ Besuch an der Krippe'], ['cabin', '🏡 Im Blockhaus gewesen'], ['cabinsip', '☕ Kakao auf dem Sofa getrunken'], ['books', '📖 In der Buchhandlung gewesen'], ['huskyrun', '🛷 Husky-Schlitten gelenkt', 'bis ins Ziel'], ['icerace', '🐧 Wettrutschen mit den Pinguinen'], ['npbook', '📖 Ins Goldene Buch geschaut'], ['nppost', '📮 Brief im Postamt gestempelt'], ['pack', '🎁 Geschenke gepackt', 'alle fünf'], ['sleighfly', '🛷 Mit dem Weihnachtsmann geflogen'], ['npstreich', '🕵️ Grantelbarts Streich gelöst'], ['npgruss', '🧚 Gruß aus dem Norden gelesen'],
  ['reindeer', '🦌 Rentierschlitten-Runde'], ['fish', '🎣 Eisangeln-Fang'], ['skate', '⛸️ Schlittschuhe angezogen'], ['felled', '🪓 Tannenbaum gefällt'], ['tree', '🌟 Prachtbaum geschmückt'],
  ['ski', '⛷️ Ski/Snowboard ausgeliehen'], ['skilift', '🚡 Sessellift gefahren'], ['skirun', '🎿 Abfahrt vom Gipfel'], ['slalom', '⏱️ Torlauf ins Ziel'], ['skitrick', '🤸 Trick im Funpark'], ['skiroute', '⛰️ Umfahrung ins Ziel'], ['deerfly', '🦌 Auf einem Rentier geflogen'], ['lostgift', '💝 Verlorene Geschenke zurückgebracht'], ['lantern', '🏮 Mit dem Laternenumzug angekommen']];
async function pageProgress(main) {
  const body = h('div', {}, h('p', { class: 'hint' }, 'Lade …'));
  main.append(h('div', { class: 'row' }, h('h2', {}, 'Fortschritt 📊'), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', type: 'button', onclick: () => render() }, '↻ Aktualisieren')),
    h('p', { class: 'lead' }, 'Was im Dorf schon passiert ist. Sterne, Schneemann und Aktionen zählen nur bei Besuchen ohne Admin-Link – dein Ausprobieren taucht dort nicht auf.'), body, bottomNav('finish', null));
  let pr, opened;
  try { [pr, opened] = await Promise.all([call('GET', '/api/admin/progress'), call('GET', '/api/admin/opened')]); }
  catch (e) { if (e instanceof AuthError) return logout(); body.replaceChildren(h('p', { class: 'err-text' }, 'Konnte den Fortschritt nicht laden: ' + e.message)); return; }
  const card = (title, ...kids) => h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:10px' }, title), ...kids);
  const table = (head, rows) => h('table', { class: 'resp' }, h('tr', {}, head.map((x) => h('th', {}, x))), rows.map((r) => h('tr', {}, r.map((x) => h('td', {}, x)))));
  const doors = Object.entries(opened), stars = Object.keys(pr.stars).length, sm = pr.snowman;
  body.replaceChildren(
    card(`🚪 Türchen: ${doors.length} von 24 geöffnet`, doors.length ? table(['Türchen', 'Geöffnet'], doors.map(([n, at]) => ['Türchen ' + n, shortTime(at)])) : h('p', { class: 'hint' }, 'Noch keins geöffnet.'),
      h('p', { class: 'hint' }, 'Ihre Antworten und eingelösten Gutscheine stehen unter ', h('button', { class: 'link', type: 'button', onclick: () => go('finish') }, 'Fertig'), '.')),
    card(`⭐ Goldene Sterne: ${stars} von ${STAR_SPOTS.length} gefunden`, table(['Fundort', 'Gefunden'], STAR_SPOTS.map((s, i) => [s, pr.stars[i] ? '✅ ' + shortTime(pr.stars[i]) : '–']))),
    card(`⛄ Schneemann: Stufe ${sm.stage} von 3`, h('p', {}, sm.stage >= 3 ? 'Fertig gebaut' + (sm.name ? ` – er heißt ${sm.name}` : '') + '.' : sm.stage ? 'Noch im Bau.' : 'Noch nicht angefangen.'), sm.at ? h('p', { class: 'hint' }, 'Letzter Bauschritt: ' + shortTime(sm.at)) : null),
    card('✨ Geheimnisse & Spaß', table(['Aktion', 'Wie oft', 'Erstes Mal', 'Zuletzt'], ACTIONS.map(([id, label, note]) => { const e = pr.events[id]; return [note ? [label, h('br'), h('span', { class: 'hint' }, note)] : label, String(e?.count || 0), e ? shortTime(e.first) : '–', e ? shortTime(e.last) : '–']; }))),
    card('🎅 Geöffnete Geschenke vom Weihnachtsmann', pr.gifts.length ? table(['Geschenk', 'Wann'], [...pr.gifts].reverse().map((g) => [g.text, shortTime(g.at)])) : h('p', { class: 'hint' }, 'Noch keins.')));
}

// ---------- Wunschpost: Briefe an den Weihnachtsmann lesen und beantworten ----------
async function pageWishes(main) {
  const body = h('div', {}, h('p', { class: 'hint' }, 'Lade …'));
  main.append(h('div', { class: 'row' }, h('h2', {}, 'Wunschpost ✉️'), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', type: 'button', onclick: () => render() }, '↻ Aktualisieren')),
    h('p', { class: 'lead' }, 'Briefe aus dem Briefkasten im Dorf. Am nächsten Tag liegt dort die Antwort vom Weihnachtsmann: deine eigene, oder (wenn du nichts schreibst) eine vorbereitete.'), body, bottomNav('progress', null));
  let r;
  try { r = await call('GET', '/api/admin/wishes'); }
  catch (e) { if (e instanceof AuthError) return logout(); body.replaceChildren(h('p', { class: 'err-text' }, 'Konnte die Briefe nicht laden: ' + e.message)); return; }
  const date = (iso) => iso.split('-').reverse().join('.');
  const letter = (w) => {
    const ta = h('textarea', { rows: 5, placeholder: w.auto, maxlength: 3000 }); ta.value = w.reply || '';
    const state = w.seen ? 'Antwort wurde gelesen' : w.due ? 'Antwort liegt im Briefkasten (noch ungelesen)' : 'Antwort erscheint am Tag nach dem Brief';
    const save = h('button', { class: 'btn gold sm', type: 'button', onclick: async () => { try { await call('PUT', '/api/admin/wish/' + w.id, { reply: ta.value }); toast('Antwort gespeichert ✓'); render(); } catch (e) { toast('⚠️ ' + e.message, 4000); } } }, 'Antwort speichern');
    const del = h('button', { class: 'btn sm ghost', type: 'button', onclick: async () => { if (!confirm('Diesen Brief samt Antwort löschen?')) return; try { await call('DELETE', '/api/admin/wish/' + w.id); render(); } catch (e) { toast('⚠️ ' + e.message, 4000); } } }, 'Brief löschen');
    return h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:8px' }, 'Brief vom ' + date(w.day)), h('p', { style: 'white-space:pre-wrap' }, w.text),
      field('Antwort vom Weihnachtsmann', ta, 'Leer lassen = die grau angezeigte Antwort wird verwendet.'), h('div', { class: 'row' }, save, del, h('span', { class: 'hint' }, state)));
  };
  body.replaceChildren(...(r.wishes.length ? [...r.wishes].reverse().map(letter) : [h('div', { class: 'card' }, h('p', { class: 'hint' }, 'Noch kein Brief im Briefkasten. Briefe, die du selbst mit Admin-Link schreibst, werden nicht gespeichert.'))]));
}

// ---------- Start ----------
(async function init() {
  if (!S.token) return renderLogin();
  try { await load(); route(); } catch (e) { e instanceof AuthError ? renderLogin() : $('#app').replaceChildren(h('p', { class: 'boot' }, 'Fehler: ' + e.message)); }
})();
