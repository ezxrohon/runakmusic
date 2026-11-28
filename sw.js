// RUNAK MUSIC service worker: makes the site installable and opens the app shell offline.
// It never touches /api, /v1, /stream or any other site, so music, sign-in and keys always use the live network.
const V = 'runak-v4', SHELL = ['/', '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png', '/assets/icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  if (/^\/(api|v1|stream)\b|^\/(runakapi|owner|developers)/.test(u.pathname) || u.pathname === '/sw.js') return;
  if (r.mode === 'navigate') { // page: network first, saved copy when offline
    e.respondWith(fetch(r).then(res => { if (res.ok && (u.pathname === '/' || u.pathname === '/index.html')) { const c = res.clone(); e.waitUntil(caches.open(V).then(x => x.put('/', c)).catch(() => {})); } return res; }).catch(() => caches.match('/').then(m => m || new Response('You are offline. Open RUNAK MUSIC again when you have internet.', { status: 503, headers: { 'Content-Type': 'text/plain' } }))));
    return;
  }
  if (/^\/assets\/.*\.(js|css)$/.test(u.pathname)) { // scripts: network first so a deploy is picked up at once, saved copy when offline
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)).catch(() => {}); } return res; }).catch(() => caches.match(r).then(m => m || Response.error())));
    return;
  }
  if (u.pathname.indexOf('/assets/') === 0 || u.pathname === '/manifest.webmanifest') { // images: saved copy first, refreshed in the background
    e.respondWith(caches.match(r).then(m => { const n = fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; }).catch(() => m); return m || n; }));
  }
});
