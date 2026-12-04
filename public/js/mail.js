// Briefkasten im Dorf: Wunschzettel an den Weihnachtsmann schreiben; am nächsten Tag liegt seine Antwort darin.
import { api } from './api.js';
import { GREETINGS, SENDER, greetLetter } from './gruesse.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const day = (iso) => { const [, m, d] = iso.split('-').map(Number); return d + '.' + m + '.'; };
const draft = (v) => { try { if (v === undefined) return localStorage.getItem('wishdraft') || ''; if (v) localStorage.setItem('wishdraft', v); else localStorage.removeItem('wishdraft'); } catch { /* egal */ } return ''; };
const $ = (id) => document.getElementById(id);
const START = 'Lieber Weihnachtsmann,\n\nin diesem Jahr wünsche ich mir ';   // steht schon im Brief, man schreibt einfach weiter

function letter(w) {   // Antwort des Weihnachtsmanns auf Pergament
  const d = el('div', 'text-block santa-letter');
  d.append(el('h3', '', '🎅 Post vom Weihnachtsmann'), el('div', 'santa-quote', 'zu deinem Brief vom ' + day(w.day) + ': „' + (w.text.length > 90 ? w.text.slice(0, 88).trimEnd() + ' …' : w.text) + '“'), el('div', '', w.reply));
  return d;
}

// opts: { admin, greetings (Zahl gelesener Grüße aus dem Norden), special, onSent(), onRead() }
export async function showMailbox(opts) {
  const body = $('modal-body');
  $('modal-icon').textContent = '✉️'; $('modal-day').textContent = 'Briefkasten'; $('modal-title').textContent = 'Post an den Weihnachtsmann';
  body.replaceChildren(el('p', 'mail-note', 'Der Briefkasten klappert …')); body.scrollTop = 0; $('modal').hidden = false;
  let wishes = null;
  try { wishes = (await api.wishes()).wishes; } catch (e) { if (body.isConnected && !$('modal').hidden) body.replaceChildren(el('p', 'mail-note', 'Der Briefkasten klemmt gerade: ' + e.message)); return; }
  if ($('modal').hidden || $('modal-day').textContent !== 'Briefkasten') return;   // inzwischen geschlossen
  const fresh = wishes.filter((w) => w.unread).reverse(), older = wishes.filter((w) => !w.unread).reverse();

  const form = el('div', 'input-block'), ta = el('textarea'), btn = el('button', 'primary', '✉️ Brief einwerfen'), note = el('p', 'mail-note');
  ta.rows = 6; ta.maxLength = 1500; ta.setAttribute('aria-label', 'Brief an den Weihnachtsmann'); ta.value = draft() || START;
  ta.addEventListener('focus', () => { if (ta.value === START) setTimeout(() => ta.setSelectionRange(START.length, START.length), 0); });   // Schreibmarke hinter den Satzanfang
  ta.addEventListener('input', () => { draft(ta.value === START ? '' : ta.value); note.textContent = ''; });
  btn.addEventListener('click', async () => {
    const text = ta.value.trim();
    if (!text || text === START.trim()) { note.textContent = 'Schreib erst ein paar Zeilen. ✍️'; ta.focus(); return; }
    btn.disabled = true;
    try {
      const r = await api.wish(text);
      if (r.ignored) { note.textContent = 'Admin-Ansicht: Dieser Brief wird nicht gespeichert (so bleibt die Post echt).'; btn.disabled = false; return; }
      draft(''); $('modal-close').click(); opts.onSent?.();
    } catch (e) { note.textContent = e.message; btn.disabled = false; }
  });
  form.append(el('div', '', fresh.length ? 'Magst du zurückschreiben?' : 'Was wünschst du dir? Morgen liegt vielleicht schon eine Antwort im Briefkasten.'), ta, btn, note);

  const past = el('div', 'mail-past');
  if (older.length) {
    past.append(el('h3', 'mail-h', 'Deine früheren Briefe'));
    for (const w of older) {
      const d = el('details', 'mail-old'), s = el('summary', '', 'Brief vom ' + day(w.day) + (w.reply ? ' · beantwortet 🎅' : ' · Antwort kommt morgen 🦉'));
      d.append(s, el('p', 'mail-mine', w.text)); if (w.reply) d.append(letter(w));
      past.append(d);
    }
  }
  const north = el('div', 'mail-past');
  if (opts.greetings > 0) {
    north.append(el('h3', 'mail-h', 'Grüße aus dem Norden'));
    for (let i = Math.min(opts.greetings, GREETINGS.length) - 1; i >= 0; i--) { const d = el('details', 'mail-old'); d.append(el('summary', '', SENDER[GREETINGS[i].who].icon + ' Gruß ' + (i + 1) + ' von ' + SENDER[GREETINGS[i].who].name), greetLetter(i, opts.special)); north.append(d); }
  }
  body.replaceChildren(...fresh.map(letter), form, past, north); body.scrollTop = 0;
  if (fresh.length && !opts.admin) { try { await api.wishesSeen(); opts.onRead?.(); } catch { /* beim nächsten Mal */ } }
}
