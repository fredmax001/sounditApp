self.addEventListener('notificationclose', (event) => {
  // User dismissed without tapping — nothing to route.
});

// Re-subscribe when the browser rotates the push subscription keys, then tell
// the app to refresh the subscription on the backend.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keyRes = await fetch('/api/v1/notifications/vapid-public-key');
        const { public_key } = await keyRes.json();
        const reg = await self.registration;
        const newSub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: (function (b64) {
            const padding = '='.repeat((4 - (b64.length % 4)) % 4);
            const base64 = (b64 + padding).replace(/-/g, '+').replace(/_/g, '/');
            const raw = atob(base64);
            const arr = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; ++i) arr[i] = raw.charCodeAt(i);
            return arr;
          })(public_key)
        });
        const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of clientsList) {
          client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGE', subscription: newSub.toJSON() });
        }
      } catch (e) {
        // Subscription refresh failed; the app will resubscribe on next enable.
      }
    })()
  );
});
// Sound It - Service Worker for Push Notifications & PWA Cache
// Must be at the root scope: /service-worker.js

const CACHE_NAME = 'soundit-v68';
const FOREIGN_BRAND_RE = /\b(ladida+a?|deck\s*salone)\b|com\.ladidaa\.app/i;
const urlsToCache = [
  '/',
  '/auth-halftone-bg.png',
  '/logo-dark.png',
  '/logo-light.png',
  '/intro_drum.png',
  '/intro_sound.png',
  '/images/holiday/splash_christmas_base.png',
  '/santa_hat.png',
  '/snowdrift_bottom.png',
  '/logo-platform.png',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/site.webmanifest',
  '/manifest.webmanifest'
];

self.addEventListener('message', (event) => {
  if (event.data && (event.data.type === 'SKIP_WAITING' || event.data === 'skipWaiting')) {
    self.skipWaiting();
  }
});

// ========== INSTALL & ACTIVATE ==========

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// ========== FETCH (PWA Installability & Offline Shell) ==========

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/static/') ||
    url.pathname.startsWith('/uploads/') ||
    url.pathname === '/service-worker.js'
  ) {
    return;
  }

  // Network-first for HTML page navigations so deployments apply immediately,
  // with cached root shell fallback when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response && response.ok && url.pathname === '/') {
            const copy = response.clone();
            try {
              const html = await response.clone().text();
              if (!FOREIGN_BRAND_RE.test(html)) {
                caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => {});
              }
            } catch (e) {}
          }
          return response;
        })
        .catch(() => caches.match('/') || caches.match(request))
    );
    return;
  }

  // Cache-first with background refresh for PWA icons and static public shell files
  if (
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.startsWith('/assets/icons/') ||
    url.pathname === '/android-chrome-192x192.png' ||
    url.pathname === '/android-chrome-512x512.png' ||
    url.pathname === '/apple-touch-icon.png'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});

// ========== PUSH NOTIFICATIONS ==========

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data;
  try {
    data = event.data.json();
  } catch (e) {
    data = {
      title: 'Sound It',
      body: event.data.text()
    };
  }

  const options = {
    body: data.body || '',
    icon: data.icon || '/android-chrome-192x192.png',
    badge: data.badge || '/android-chrome-192x192.png',
    tag: data.tag || data.data?.notification_id?.toString() || 'soundit-notification',
    renotify: true,
    vibrate: [100, 50, 100],
    requireInteraction: false,
    actions: data.actions || [],
    data: { url: data.url || data.action_url || '/', ...(data.data || {}) }
  };

  if (data.image) {
    options.image = data.image;
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || 'Sound It', options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
        for (const client of clientsList) {
          client.postMessage({
            type: 'PUSH_RECEIVED',
            title: data.title || 'Sound It',
            body: data.body || '',
            data: options.data,
          });
        }
      }),
    ])
  );

  // Update badge count (use numeric badge if provided)
  if ('setAppBadge' in self.navigator) {
    const count = Number(data.badge_count || data.data?.badge || 0);
    (count > 0 ? self.navigator.setAppBadge(count) : self.navigator.setAppBadge()).catch(() => {});
  }
});

// ========== NOTIFICATION CLICK ==========

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const action = event.action;
  const data = event.notification.data || {};

  if (action === 'dismiss') {
    return;
  }

  let url = data.url || data.action_url || '/';

  if (action === 'accept' && data.category === 'booking') {
    url = `/dashboard/artist/bookings?action=accept&id=${data.payload?.booking_id || ''}`;
  } else if (action === 'decline' && data.category === 'booking') {
    url = `/dashboard/artist/bookings?action=decline&id=${data.payload?.booking_id || ''}`;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            client.focus();
            client.postMessage({ type: 'NOTIFICATION_CLICK', url, data });
            client.navigate(url);
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(url);
        }
      })
  );

  // Clear badge
  if ('clearAppBadge' in self.navigator) {
    self.navigator.clearAppBadge().catch(() => {});
  }
});
