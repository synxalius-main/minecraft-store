// Bump the version to drop every older cache (v1 cached /api/* responses such as wallet and library).
const CACHE = 'worlex-v10';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

function isCacheable(req, url) {
  if (req.method !== 'GET') return false;
  if (url.origin !== location.origin) return false;       // Supabase, CDNs, etc.
  if (url.pathname.startsWith('/api/')) return false;     // never cache API data (wallet, library, downloads…)
  if (req.headers.has('Authorization')) return false;
  return true;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (!isCacheable(req, url)) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      const cc = res.headers.get('Cache-Control') || '';
      if (res.ok && res.type === 'basic' && !/no-store|private/i.test(cc)) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
