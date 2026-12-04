// Postamt am Nordpol: Hier liegen die echten Wunschzettel aus dem Dorf-Briefkasten. Jeder Brief lässt sich einmal abstempeln
// (Stempel auf dem Gerät gemerkt, localStorage „npstamps“); Antworten des Weihnachtsmanns stehen dabei.
import { api } from './api.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const day = (iso) => { const [, m, d] = iso.split('-').map(Number); return d + '.' + m + '.'; };
export const stamps = () => { try { return JSON.parse(localStorage.getItem('npstamps') || 'null') || {}; } catch { return {}; } };
const keep = (o) => { try { localStorage.setItem('npstamps', JSON.stringify(o)); } catch { /* egal */ } };

function postmark(t) {
  const d = new Date(t), m = el('div', 'postmark');
  m.append(el('b', '', 'NORDPOL'), el('span', '', d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear()), el('i', '', '★ geprüft ★'));
  return m;
}

// opts: { onStamp(), onWrite(), count(n) }
export async function showPostOffice(opts) {
  const body = $('modal-body');
  $('modal-icon').textContent = '📮'; $('modal-day').textContent = 'Postamt'; $('modal-title').textContent = 'Deine Briefe am Nordpol';
  body.replaceChildren(el('p', 'mail-note', 'Der Wichtel kramt in den Säcken …')); body.scrollTop = 0; $('modal').hidden = false;
  let wishes = null;
  try { wishes = (await api.wishes()).wishes; } catch (e) { if (!$('modal').hidden) body.replaceChildren(el('p', 'mail-note', 'Die Postsäcke klemmen gerade: ' + e.message)); return; }
  if ($('modal').hidden || $('modal-day').textContent !== 'Postamt') return;
  opts.count?.(wishes.length);
  const S = stamps(), list = el('div', 'post-list');
  body.replaceChildren(el('p', 'mail-note', wishes.length
    ? '„' + (wishes.length === 1 ? 'Ein Brief von dir ist' : wishes.length + ' Briefe von dir sind') + ' hier angekommen. Jeder bekommt unseren Stempel!“'
    : '„Noch kein Brief von dir dabei. Der Briefkasten steht unten im Dorf – oder schreib gleich hier einen!“'), list);
  for (const w of [...wishes].reverse()) {
    const card = el('div', 'text-block post-letter');
    card.append(el('div', 'post-head', 'An den Weihnachtsmann · Nordpol'), el('div', 'santa-quote', 'Brief vom ' + day(w.day)), el('div', 'mail-mine', w.text));
    if (w.reply) { const r = el('details', 'post-reply'); r.append(el('summary', '', '🎅 Seine Antwort lesen'), el('div', '', w.reply)); card.append(r); }
    const foot = el('div', 'post-foot');
    if (S[w.id]) foot.append(postmark(S[w.id]));
    else {
      const b = el('button', 'primary', '📮 Abstempeln'); b.type = 'button';
      b.addEventListener('click', () => { const now = Date.now(), all = stamps(); all[w.id] = now; keep(all); const m = postmark(now); m.classList.add('fresh'); foot.replaceChildren(m); opts.onStamp?.(); });
      foot.append(b);
    }
    card.append(foot); list.append(card);
  }
  const write = el('button', 'post-write', '✍️ Neuen Brief schreiben'); write.type = 'button'; write.addEventListener('click', () => opts.onWrite?.());
  body.append(write); body.scrollTop = 0;
}
