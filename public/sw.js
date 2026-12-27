// The build fills in the static asset list. Only cache public files on this origin.
const CACHE_NAME = 'focuzzz-pwa-v10';
const PRECACHE_URLS = ['/', '/manifest.json', '/logo.png', '/timer-bg.png', '/favicon.ico', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS.map(path => new Request(path, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('focuzzz-pwa-') && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && url.pathname === '/') {
    // Never store invite or authentication query strings.
    event.respondWith(fetch(request).catch(async () => (await caches.match('/')) || Response.error()));
    return;
  }
  if (!PRECACHE_URLS.includes(url.pathname) || url.pathname === '/') return;
  event.respondWith(caches.match(url.pathname).then(hit => hit || fetch(request)));
});

// Handle local notification display requests posted from the client
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'CLOSE_FOCUS_NOTIFICATION') {
    const tag = data.tag || 'focuzzz-ongoing';
    event.waitUntil(
      self.registration
        .getNotifications({ tag })
        .then((list) => list.forEach((n) => n.close()))
        .catch(() => {})
    );
    return;
  }
  if (data.type !== 'SHOW_FOCUS_NOTIFICATION') return;
  const title = data.title || 'Focuzzz';
  const options = {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'focuzzz-focus',
    renotify: true,
    requireInteraction: Boolean(data.urgent),
    vibrate: data.urgent ? [180, 90, 180] : [120, 60, 120],
  };
  event.waitUntil(self.registration.showNotification(title, options).catch(() => {}));
});

// Focus or open Focuzzz when user taps a focus or interruption notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('/');
    })
  );
});
