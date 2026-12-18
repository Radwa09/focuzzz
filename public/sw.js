const CACHE_NAME = 'focuzzz-pwa-v9';
const PRECACHE_URLS = ['/', '/manifest.json', '/logo.png', '/timer-bg.png', '/favicon.ico', '/icon.svg', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Never cache Supabase Auth/API requests
  if (url.hostname.includes('supabase.co')) return;

  // Network-first for HTML & Next.js JS/CSS chunks so updates take effect immediately
  if (event.request.mode === 'navigate' || url.pathname.startsWith('/_next/')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(event.request).then((m) => m || caches.match('/')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ||
        fetch(event.request).then((res) => {
          if (res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
    )
  );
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
