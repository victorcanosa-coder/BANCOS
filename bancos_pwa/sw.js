/* Bancos · Service Worker
   Estrategia: network-first para el HTML (asegura que los nuevos deploys
   se tomen enseguida), cache-first para íconos/manifest y recursos externos.
   Nunca se cachea una respuesta que no sea res.ok (evita servir páginas
   de error para siempre). */

const CACHE = 'bancos-v1';
const CORE = ['./', 'index.html', 'manifest.json', 'icon192.png', 'icon512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Se cachea uno por uno validando res.ok; si alguno falla, no rompe el resto
    await Promise.all(CORE.map(async url => {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res && res.ok) await cache.put(url, res);
      } catch (err) { /* sin conexión durante la instalación: se completa luego */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // HTML / navegación: red primero, caché como respaldo offline
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const cache = await caches.open(CACHE);
          cache.put('./', res.clone());
        }
        return res;
      } catch (err) {
        const cached = await caches.match('./') || await caches.match('index.html');
        if (cached) return cached;
        return new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  // Resto (íconos, manifest, fuentes, SheetJS): caché primero, luego red
  e.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && (res.type === 'basic' || res.type === 'cors')) {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone());
      }
      return res;
    } catch (err) {
      return new Response('', { status: 504 });
    }
  })());
});
