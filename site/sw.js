// Service Worker for The Library (yourstorydna.com):
// - Never intercepts /api/* or non-GET requests (keeps SSE chat streaming and mutations untouched).
// - Network-first with offline cache fallback for HTML and JS so releases pushed to main appear immediately.
// - Stale-while-revalidate for /data/*, /art/*, and /icon-* so catalog hydration and repeats are near-instant.
const CACHE = 'sdna-shell-v41';
const PRECACHE = [
  '/',
  '/claude-shim.js',
  '/librarian.js',
  '/observatory.js',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/data/catalog_extra.json',
  '/data/reader_dna.json',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(c => c.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;

  const isStaticAsset = url.pathname.startsWith('/data/') || url.pathname.startsWith('/art/') || url.pathname.startsWith('/icon');
  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE).then(async cache => {
        const hit = await cache.match(req);
        const net = fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  event.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('/')))
  );
});
