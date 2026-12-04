// Darstellung der Inhalts-Blöcke eines Türchens. Neuer Typ = neuer Eintrag in `renderers`.
import { mediaUrl, api } from './api.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function typewrite(node, text, speed = 28) {
  node.textContent = '';
  let i = 0;
  const t = setInterval(() => { node.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(t); }, speed);
  return () => clearInterval(t);
}

// Foto antippen = groß ansehen. Bei Galerien blättern Pfeile, Pfeiltasten oder Wischen; Antippen/Esc schließt.
function lightbox(list, start) {
  let i = start; const box = el('div', 'lightbox'), img = el('img'), cap = el('div', 'lb-cap'), count = el('div', 'lb-count');
  const prev = el('button', 'lb-nav lb-prev', '‹'), next = el('button', 'lb-nav lb-next', '›'); prev.setAttribute('aria-label', 'Voriges Foto'); next.setAttribute('aria-label', 'Nächstes Foto');
  box.append(img, cap, count); if (list.length > 1) box.append(prev, next);
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Foto groß'); box.tabIndex = -1;
  const show = () => { img.src = list[i].src; img.alt = list[i].caption || ''; cap.textContent = list[i].caption || ''; cap.hidden = !list[i].caption; count.textContent = list.length > 1 ? (i + 1) + ' / ' + list.length : ''; };
  const go = (d) => { if (list.length > 1) { i = (i + d + list.length) % list.length; show(); } };
  const close = () => { box.remove(); removeEventListener('keydown', onKey, true); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight') { e.stopPropagation(); go(1); } else if (e.key === 'ArrowLeft') { e.stopPropagation(); go(-1); }
  };
  addEventListener('keydown', onKey, true);
  prev.addEventListener('click', (e) => { e.stopPropagation(); go(-1); }); next.addEventListener('click', (e) => { e.stopPropagation(); go(1); });
  let sx = null; box.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) { box._swiped = true; go(dx < 0 ? 1 : -1); } }, { passive: true });
  box.addEventListener('click', () => { if (box._swiped) { box._swiped = false; return; } close(); });
  show(); document.body.append(box); box.focus({ preventScroll: true });
}

function photoFigure(n, file, caption, group) {
  const fig = el('figure', 'photo');
  const img = el('img'); img.src = mediaUrl(n, file); img.alt = caption || ''; img.loading = 'lazy'; img.decoding = 'async';
  img.tabIndex = 0; img.setAttribute('role', 'button'); img.title = 'Antippen zum Vergrößern';
  const list = group || [], me = { src: img.src, caption }; list.push(me);
  const big = () => lightbox(list, list.indexOf(me));
  img.addEventListener('click', big); img.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); big(); } });
  fig.append(img);
  if (caption) fig.append(el('figcaption', '', caption));
  return fig;
}

const renderers = {
  text(b, ctx) {
    const d = el('div', 'text-block');
    if (b.heading) d.append(el('h3', '', b.heading));
    const body = el('div'); d.append(body);
    if (b.typewriter && ctx.firstOpen) ctx.cleanups.push(typewrite(body, b.text || '')); else body.textContent = b.text || '';
    if (b.signature) d.append(el('div', 'signature', b.signature));
    return d;
  },
  poem(b) {
    const d = el('div', 'poem', b.text || '');
    if (b.author) d.append(el('span', 'author', b.author));
    return d;
  },
  photo(b, ctx) { return photoFigure(ctx.n, b.file, b.caption); },
  gallery(b, ctx) {
    const d = el('div', 'gallery');
    const group = []; (b.files || []).forEach((f) => { const o = typeof f === 'string' ? { file: f } : f; d.append(photoFigure(ctx.n, o.file, o.caption, group)); });
    return d;
  },
  audio(b, ctx) {
    const d = el('div', 'audio-card');
    if (b.title) d.append(el('div', 'audio-title', '🎵 ' + b.title));
    const a = el('audio'); a.controls = true; a.preload = 'none'; a.src = mediaUrl(ctx.n, b.file);
    a.addEventListener('play', () => { ctx.onMediaPlay?.(); document.querySelectorAll('#modal-body audio, #modal-body video').forEach((m) => { if (m !== a) m.pause(); }); });   // immer nur ein Lied/Video gleichzeitig
    d.append(a);
    if (b.lyrics) d.append(el('div', 'lyrics', b.lyrics));
    return d;
  },
  spotify(b, ctx) {
    const m = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/.exec(b.url || '');
    if (!m) return null;
    const d = el('div', 'audio-card spotify-card');
    if (b.title) d.append(el('div', 'audio-title', '🎵 ' + b.title));
    const height = ['track', 'episode'].includes(m[1]) ? 152 : 352, uri = `spotify:${m[1]}:${m[2]}`;
    const f = el('iframe'); f.src = `https://open.spotify.com/embed/${m[1]}/${m[2]}`; f.loading = 'lazy'; f.title = b.title || 'Spotify';
    f.allow = 'autoplay; encrypted-media'; f.height = String(height);
    // Klick in den (fremden) iframe = Fokuswechsel: dann Hintergrundmusik und andere Medien pausieren
    const onBlur = () => {
      if (!f.isConnected) { window.removeEventListener('blur', onBlur); return; }
      if (document.activeElement === f) { ctx.onMediaPlay?.(); document.querySelectorAll('#modal-body audio, #modal-body video').forEach((x) => x.pause()); }
    };
    window.addEventListener('blur', onBlur);
    if (b.autoplay === false) d.append(f);
    else {   // Lied startet direkt (Spotify-iFrame-API); klappt das nicht (API blockiert, Browser verweigert Autoplay), bleibt der normale Player mit Play-Knopf
      const slot = el('div'); slot.style.minHeight = height + 'px'; d.append(slot);
      let tries = 0, done = false;
      const fallback = () => { if (done) return; done = true; slot.replaceChildren(f); };
      const timer = setTimeout(fallback, 6000); ctx.cleanups?.push(() => { clearTimeout(timer); done = true; });
      const start = (api) => {
        if (done) return;
        if (!slot.isConnected && tries++ < 120) return void requestAnimationFrame(() => start(api));
        const host = el('div'); slot.replaceChildren(host);
        try {
          api.createController(host, { uri, width: '100%', height }, (c) => {
            done = true; clearTimeout(timer);
            c.addListener('ready', () => c.play());
            c.addListener('playback_update', (e) => { if (e.data && !e.data.isPaused && !e.data.isBuffering) { ctx.onMediaPlay?.(); document.querySelectorAll('#modal-body audio, #modal-body video').forEach((x) => x.pause()); } });
          });
        } catch { fallback(); }
      };
      if (window.__spotifyApi) start(window.__spotifyApi);
      else {
        const prev = window.onSpotifyIframeApiReady; window.onSpotifyIframeApiReady = (api) => { window.__spotifyApi = api; prev?.(api); start(api); };
        if (!document.getElementById('spotify-api')) { const sc = document.createElement('script'); sc.id = 'spotify-api'; sc.src = 'https://open.spotify.com/embed/iframe-api/v1'; sc.async = true; sc.onerror = fallback; document.head.append(sc); }
      }
    }
    if (b.lyrics) d.append(el('div', 'lyrics', b.lyrics));
    return d;
  },
  video(b, ctx) {
    const v = el('video'); v.controls = true; v.preload = 'metadata'; v.playsInline = true; v.src = mediaUrl(ctx.n, b.file);
    if (b.poster) v.poster = mediaUrl(ctx.n, b.poster);
    v.addEventListener('play', () => { ctx.onMediaPlay?.(); document.querySelectorAll('#modal-body audio, #modal-body video').forEach((m) => { if (m !== v) m.pause(); }); });
    return v;
  },
  hint(b) {
    const d = el('div', 'hint-block');
    if (b.emoji) d.append(el('span', 'big', b.emoji));
    d.append(document.createTextNode(b.text || ''));
    return d;
  },
  link(b) {
    const d = el('div', 'link-block'); const a = el('a', '', b.label || b.url); a.href = b.url; a.target = '_blank'; a.rel = 'noopener';
    d.append(a); return d;
  },
  coupon(b, ctx) {
    const d = el('div', 'coupon');
    d.append(el('h3', '', b.title || 'Gutschein'));
    if (b.text) d.append(el('p', '', b.text));
    if (b.valid) d.append(el('small', '', b.valid));
    const key = b.key || 'gutschein';
    const redeemed = ctx.responses[key];
    const showStamp = () => { d.querySelector('button')?.remove(); d.append(el('div', 'stamp', 'EINGELÖST ✔')); };
    const btn = el('button', 'primary', 'Jetzt einlösen 🎁');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try { await (ctx.respond || api.respond)(ctx.n, key, 'eingelöst'); showStamp(); ctx.confetti?.(); } catch { btn.disabled = false; }
    });
    d.append(btn);
    if (redeemed) showStamp();
    return d;
  },
  quiz(b, ctx) {
    const d = el('div', 'quiz');
    if (b.intro) d.append(el('div', 'mg-intro', b.intro));
    const qs = b.questions || [];
    let correct = 0, answered = 0;
    const result = el('div', 'result');
    qs.forEach((q) => {
      d.append(el('div', 'q', q.q));
      const opts = el('div', 'opts'), fb = el('div', 'fb'); fb.setAttribute('aria-live', 'polite');
      const btns = (q.options || []).map((o, i) => {
        const btn = el('button', 'opt', o);
        btn.addEventListener('click', () => {
          btns.forEach((x, k) => { x.disabled = true; if (k === q.answer) x.classList.add('right'); });
          if (i === q.answer) correct++; else btn.classList.add('wrong');
          fb.textContent = i === q.answer ? ['✨ Richtig!', '🎉 Genau!', '⭐ Stimmt!', '💛 Volltreffer!'][Math.floor(Math.random() * 4)] : 'Knapp daneben – die richtige Antwort ist grün markiert.'; fb.className = 'fb ' + (i === q.answer ? 'ok' : 'no');
          if (++answered === qs.length) {
            result.textContent = `${correct} von ${qs.length} richtig! ${correct === qs.length ? (b.successText || '🎉') : (b.partialText || '')}`;
            if (correct === qs.length) ctx.confetti?.();
          }
        });
        opts.append(btn); return btn;
      });
      d.append(opts, fb);
    });
    d.append(result);
    return d;
  },
  input(b, ctx) {
    const d = el('div', 'input-block');
    if (b.prompt) d.append(el('div', '', b.prompt));
    const key = b.key || 'antwort';
    const field = b.multiline ? el('textarea') : el('input');
    if (b.multiline) field.rows = 4;
    field.placeholder = b.placeholder || ''; field.maxLength = 2000; field.setAttribute('aria-label', b.prompt || 'Deine Antwort');
    if (!b.multiline) field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); btn.click(); } });
    field.value = ctx.responses[key]?.value || '';
    const btn = el('button', 'primary', b.button || 'Abschicken');
    const saved = el('span', 'saved');
    btn.addEventListener('click', async () => {
      if (!field.value.trim()) return;
      btn.disabled = true;
      try { const r = await (ctx.respond || api.respond)(ctx.n, key, field.value.trim()); saved.textContent = r?.ignored ? '✔ Test – nicht gespeichert' : '✔ Gespeichert'; } catch { saved.textContent = 'Das hat nicht geklappt.'; }
      btn.disabled = false;
    });
    d.append(field, btn, saved);
    return d;
  },
};

// Rendert alle Blöcke in `root`; gibt Aufräum-Funktion zurück.
export function renderBlocks(root, blocks, ctx) {
  ctx.cleanups = [];
  root.replaceChildren();
  for (const b of blocks || []) {
    const r = renderers[b.type || 'text'];
    const wrap = el('div', 'block');
    wrap.append(r ? r(b, ctx) : el('div', 'text-block', `(Unbekannter Typ: ${b.type})`));
    root.append(wrap);
  }
  return () => ctx.cleanups.forEach((f) => f());
}
