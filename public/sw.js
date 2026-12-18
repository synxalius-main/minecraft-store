// Bump the version to drop every older cache (v1 cached /api/* responses such as wallet and library).
const CACHE = 'worlex-v47';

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

// Web Push: application results and other notices from Worlex Group.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Worlex Group', {
    body: d.body || '',
    icon: '/icon-192.png',
    badge: '/favicon.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url && d.url.startsWith('/') ? d.url : '/' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.split('#')[0] === url.split('#')[0] && 'focus' in w) { await w.focus(); w.postMessage({ type: 'refresh' }); return; }
    }
    if (clients.openWindow) await clients.openWindow(url);
  })());
});
