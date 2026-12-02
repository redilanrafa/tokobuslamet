/* Service worker Toko Bu Slamet.
 *
 * Prinsip keamanan data:
 *  - api.php TIDAK PERNAH di-cache. Semua data transaksi selalu dari jaringan
 *    agar stok, penjualan, dan laporan tidak pernah basi atau salah.
 *  - Halaman PHP (index.php, login.php) juga network-only karena berisi token
 *    CSRF dan sesi; menyimpannya di cache bisa membuat form gagal keamanan.
 *  - Hanya aset statis (CSS, JS, ikon, gambar) yang di-cache untuk pemuatan
 *    cepat dan tampilan offline sederhana.
 */

const CACHE_NAME = 'tbs-static-v6';
const OFFLINE_URL = 'offline.html';
const PRECACHE = [
  OFFLINE_URL,
  'manifest.webmanifest',
  'assets/style.css?v=4',
  'assets/extra.css?v=4',
  'assets/app.js?v=5',
  'assets/login.js?v=4',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/products/box.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isStaticAsset(url) {
  return /\.(css|js|mjs|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Hanya tangani GET same-origin. POST/PUT/DELETE selalu langsung ke server.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Data dinamis & halaman ber-sesi: network-only.
  if (url.pathname.endsWith('/api.php') || url.pathname.endsWith('api.php')) return;
  if (request.mode === 'navigate' || url.pathname.endsWith('.php') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL).then((cached) => cached || new Response(
        '<!doctype html><meta charset="utf-8"><title>Offline</title><p>Anda sedang offline.</p>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      )))
    );
    return;
  }

  if (!isStaticAsset(url)) return;

  // Aset statis: cache-first, lalu perbarui cache di latar belakang.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
