/*
 * ShramSetu PWA Service Worker
 *
 * Security & privacy guarantees:
 * 1. NEVER caches /api/*, /socket.io/*, or any cross-origin requests (e.g., Cloudinary signed URLs).
 * 2. NEVER caches non-GET requests (POST, PUT, PATCH, DELETE).
 * 3. NEVER stores authentication cookies, JWTs, attendance, payroll, or company records.
 * 4. Only caches public static app shell assets (icons, manifest, offline fallback, and Vite static bundles).
 */

const STATIC_CACHE = 'shramsetu-static-v2';

const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/shramsetu-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isStaticPublicAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/icons/') ||
    pathname === '/shramsetu-icon.png' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/offline.html'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache cross-origin requests (Cloudinary private signed URLs, map tiles, etc.)
  if (url.origin !== self.location.origin) return;

  // Explicitly bypass API and Socket.IO endpoints — always go straight to network
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) {
    return;
  }

  // Page navigations: network-first, fall back ONLY to static offline.html (no private data cached)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Public static assets (/assets/*, /icons/*, manifest): cache-first with background refresh
  if (isStaticPublicAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => null);

        return cached || (await networkPromise) || new Response('', { status: 504 });
      })
    );
  }
});
