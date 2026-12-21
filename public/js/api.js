// Dünne Hülle um fetch; hängt den Admin-Token an, falls vorhanden.
const params = new URLSearchParams(location.search);
if (params.get('admin')) {
  try { localStorage.setItem('adminToken', params.get('admin')); } catch { /* egal */ }
  params.delete('admin'); const rest = params.toString();   // nur den Token aus der Adresse nehmen, andere Parameter (z. B. skipintro) behalten
  history.replaceState(null, '', location.pathname + (rest ? '?' + rest : ''));
}
export function adminToken() { try { return localStorage.getItem('adminToken') || ''; } catch { return ''; } }

async function call(method, url, body) {
  const headers = { 'Content-Type': 'application/json' };
  const t = adminToken();
  if (t) headers['x-admin-token'] = t;
  let res;
  for (let i = 0; ; i++) {   // WLAN-Aussetzer: Abfragen bis zu 3x versuchen, dann eine verständliche Meldung
    try { res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined }); break; }
    catch { if (method !== 'GET' || i >= 2) throw Object.assign(new Error('Keine Verbindung zum Server – bist du noch im WLAN?'), { status: 0 }); await new Promise((r) => setTimeout(r, 700 * (i + 1))); }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status });
  return data;
}

export const api = {
  state: () => call('GET', '/api/state'),
  door: (n) => call('GET', `/api/door/${n}`),
  open: (n) => call('POST', `/api/door/${n}/open`),
  respond: (n, key, value) => call('POST', `/api/door/${n}/response`, { key, value }),
  progress: (body) => call('POST', '/api/progress', body),
  setDate: (date) => call('POST', '/api/admin/date', { date }),
  reset: () => call('POST', '/api/admin/reset', {}),
  responses: () => call('GET', '/api/admin/responses'),
  wishes: () => call('GET', '/api/wishes'),
  wish: (text) => call('POST', '/api/wishes', { text }),
  wishesSeen: () => call('POST', '/api/wishes/seen', {}),
};

// Medien-URL für ein Türchen: "foto.jpg" -> /media/3/foto.jpg, "shared/x.mp3" -> /shared/x.mp3
export function mediaUrl(n, file) {
  if (!file) return '';
  if (/^(https?:\/\/|blob:)/.test(file)) return file;   // blob: = Vorschau im Adminpanel
  if (file.startsWith('shared/')) return '/' + file;
  if (file.startsWith('sounds/')) return '/' + file;   // mitgelieferte Aufnahmen (public/sounds)
  return `/media/${n}/${file.split('/').map(encodeURIComponent).join('/')}`;
}
