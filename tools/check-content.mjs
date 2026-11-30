// Prüft alle 24 Türchen: gültiges JSON, bekannte Block-/Spieltypen, vorhandene Mediendateien.
//   node tools/check-content.mjs            (oder: npm run check)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), content = process.env.CONTENT_DIR || path.join(root, 'content');
const BLOCKS = new Set(['text', 'poem', 'photo', 'gallery', 'audio', 'spotify', 'video', 'hint', 'link', 'coupon', 'quiz', 'input']);
const GAMES = new Set(['catch', 'memory', 'sequence', 'slide', 'word', 'odd', 'numbers', 'lightsout', 'timing', 'maze', 'hangman', 'stack', 'runner', 'whack']);
const MAXMB = 25;
let errors = 0, warnings = 0, filled = 0;
const pad = (n) => String(n).padStart(2, '0');
const rows = [];
for (let n = 1; n <= 24; n++) {
  const dir = path.join(content, 'door' + pad(n)), file = path.join(dir, 'door.json'), msgs = [], warns = [];
  if (!fs.existsSync(file)) { rows.push([n, '—', 'leer (zeigt „wird noch vom Weihnachtsmann gefüllt“)', [], []]); continue; }
  let d; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { rows.push([n, '✗', 'JSON-Fehler: ' + e.message, [], []]); errors++; continue; }
  const media = (f, what) => {
    if (!f) { msgs.push(`${what}: Dateiname fehlt`); return; }
    if (/^https?:\/\//.test(f)) return;
    const p = f.startsWith('shared/') ? path.join(content, f) : path.join(dir, f);
    if (!fs.existsSync(p)) { msgs.push(`${what}: Datei fehlt → ${f}`); return; }
    const mb = fs.statSync(p).size / 1048576; if (mb > MAXMB) warns.push(`${what}: ${f} ist ${mb.toFixed(0)} MB (Handy-Netz/Ladezeit)`);
    if (/\.(heic|heif)$/i.test(f)) msgs.push(`${what}: ${f} ist HEIC – Browser zeigen das nicht an, bitte als JPG speichern`);
  };
  if (!d.title) warns.push('kein Titel (es erscheint „Türchen N“)');
  if (d.minigame) {
    if (!GAMES.has(d.minigame.type)) msgs.push(`Minispiel: unbekannter Typ „${d.minigame.type}“ (erlaubt: ${[...GAMES].join(', ')})`);
    if (d.minigame.type === 'slide' && d.minigame.image) media(d.minigame.image, 'Schiebepuzzle-Bild');
    if (d.minigame.type === 'memory') (d.minigame.images || []).forEach((f) => media(f, 'Memory-Bild'));
  }
  const blocks = Array.isArray(d.blocks) ? d.blocks : (d.type ? [d] : []);
  if (!blocks.length) msgs.push('keine Inhalte (blocks fehlt)');
  blocks.forEach((b, i) => {
    const w = `Block ${i + 1} (${b.type})`;
    if (!BLOCKS.has(b.type)) { msgs.push(`Block ${i + 1}: unbekannter Typ „${b.type}“ (erlaubt: ${[...BLOCKS].join(', ')})`); return; }
    if (b.type === 'photo') media(b.file, w);
    if (b.type === 'gallery') (b.files || []).forEach((f) => media(typeof f === 'string' ? f : f.file, w));
    if (b.type === 'audio') media(b.file, w);
    if (b.type === 'spotify' && !/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show)\/[A-Za-z0-9]+/.test(b.url || '')) msgs.push(`${w}: „url“ muss ein Spotify-Link sein (https://open.spotify.com/track/…)`);
    if (b.type === 'video') { media(b.file, w); if (b.poster) media(b.poster, w + ' Poster'); }
    if (b.type === 'quiz') (b.questions || []).forEach((q, k) => { if (!q.options || typeof q.answer !== 'number' || q.answer >= q.options.length) msgs.push(`${w}, Frage ${k + 1}: „options“/„answer“ prüfen`); });
    if ((b.type === 'text' || b.type === 'poem') && !b.text) msgs.push(`${w}: Text fehlt`);
  });
  filled++; errors += msgs.length; warnings += warns.length;
  rows.push([n, msgs.length ? '✗' : warns.length ? '!' : '✓', `${d.icon || '🎁'} ${d.title || '(ohne Titel)'} · ${blocks.length} Block/Blöcke${d.minigame ? ' · Spiel: ' + d.minigame.type : ''}`, msgs, warns]);
}
for (const [n, s, t, m, w] of rows) { console.log(`${s} Türchen ${pad(n)}  ${t}`); m.forEach((x) => console.log('      FEHLER  ' + x)); w.forEach((x) => console.log('      Hinweis ' + x)); }
console.log(`\n${filled} von 24 Türchen befüllt · ${errors} Fehler · ${warnings} Hinweise`);
process.exit(errors ? 1 : 0);
