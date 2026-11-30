self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  if (
    request.method !== 'GET'
    || request.mode !== 'navigate'
    || requestUrl.origin !== self.location.origin
    || !requestUrl.pathname.startsWith('/admin/')
  ) return;

  event.respondWith(
    fetch(request)
      .catch(() => new Response('Connect to the internet to use SDM Admin.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
        })),
  );
});
