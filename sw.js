/* 앱 파일만 저장해 오프라인에서도 열리게 한다. 사용내역은 다루지 않는다. */
const V = 'card-note-v4', FILES = ['./', 'index.html', 'style.css', 'core.js', 'app.js', 'cards.json', 'rates.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('card-note-v') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) { // 문자 앱에서 공유한 글: 서버로 보내지 않고 여기서 받는다
    e.respondWith((async () => { const f = await e.request.formData(), t = [f.get('title'), f.get('text')].filter(Boolean).join('\n'); await (await caches.open('card-note-share')).put('share', new Response(t)); return Response.redirect('./#shared', 303); })()); return;
  }
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(V), hit = () => c.match(e.request, { ignoreSearch: true });
    try { const r = await Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(no, 3000))]); if (r.ok && !u.search) c.put(e.request, r.clone()); return r; } catch (x) { return (await hit()) || (e.request.mode === 'navigate' ? c.match('./') : Response.error()); }
  })());
});
