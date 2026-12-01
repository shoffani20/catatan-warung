// Service worker: menyimpan file aplikasi supaya tetap bisa dibuka tanpa internet.
// Naikkan nomor VERSI setiap kali file aplikasi diubah, agar HP mengambil versi baru.
const VERSI = 'warung-v12';
const FILE = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'qris.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(FILE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSI).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Coba ambil dari internet dulu (agar dapat versi terbaru), kalau gagal pakai salinan tersimpan.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const salin = res.clone();
        caches.open(VERSI).then(c => c.put(e.request, salin));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
