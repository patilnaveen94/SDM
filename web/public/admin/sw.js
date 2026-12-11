// Caches the admin app shell so the installed app opens on a poor or missing connection.
// Business data is never cached here: Supabase requests are cross-origin and pass straight through.
const CACHE = 'sdm-admin-shell-v2';
const SHELL = '/index.html';

const isCacheableAsset = response => response.ok && !(response.headers.get('content-type') || '').includes('text/html');

async function precache() {
  const cache = await caches.open(CACHE);
  const response = await fetch(SHELL, { cache: 'no-store' });
  if (!response.ok) return;
  await cache.put(SHELL, response.clone());
  const assets = [...(await response.text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
  await cache.addAll(assets);
}

self.addEventListener('install', event => {
  event.waitUntil(precache().catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('sdm-admin-') && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Pages: network first so a new release is picked up immediately.
  if (request.mode === 'navigate') {
    if (!url.pathname.startsWith('/admin')) return;
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then(cache => cache.put(SHELL, copy)));
          }
          return response;
        })
        .catch(async () => (await caches.match(SHELL)) || new Response('Connect to the internet to use SDM Admin.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
        })),
    );
    return;
  }

  // Build assets have content hashes in their names, so a cached copy is always correct.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (isCacheableAsset(response)) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
        }
        return response;
      })),
    );
  }
});
