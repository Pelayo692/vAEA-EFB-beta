// Service worker mínimo: red primero (así siempre ves la versión nueva) y copia local si no hay conexión.
// Solo cachea archivos de esta misma web; nunca las llamadas a vAMSYS, SimBrief ni meteorología.
const CACHE = 'efb-v1.2.0';

self.addEventListener('install', (e) => { self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.search.includes('code=')) return;
  const statik = /\.(?:js|css|woff2|png|webp|svg|webmanifest)$/.test(url.pathname);
  e.respondWith((async () => {
    if (statik) { const hit = await caches.match(req); if (hit) return hit; } // estáticos desde caché: la versión nueva cambia el nombre de caché
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    } catch {
      const hit = await caches.match(req);
      return hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error());
    }
  })());
});
