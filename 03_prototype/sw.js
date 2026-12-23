/* =====================================================
   Service Worker — «Электронный дневник садовода»
   Навигация: network-first (свежий index.html, офлайн — кэш).
   Статика: cache-first. Офлайн-фолбэк — index.html из кэша.
   ===================================================== */
const CACHE = 'gd-cache-v18';
const ASSETS = [
  './',
  './index.html',
  './legal/terms.html',
  './legal/privacy.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './img/demo/tomatoes.jpg',
  './img/demo/seedlings.jpg',
  './img/demo/cucumbers.jpg',
  './img/demo/greens.jpg',
  './vk-bridge.min.js'
];

/* установка: прекеш.
   addAll() падает целиком, если ХОТЬ ОДИН файл отдал 404 (так вылетала
   установка при отсутствующем vk-bridge.min.js) — берём каждый отдельно. */
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(ASSETS.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

/* активация: чистка старых кешей */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* fetch */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;           /* backend / CDN — не трогаем */

  /* страница: сначала сеть, чтобы обновление приложения доезжало */
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then(res => {
          const cp = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, cp));
          return res;
        })
        .catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  /* статика: cache-first, при промахе — сеть (+ запись в кеш) */
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const cp = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, cp));
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
