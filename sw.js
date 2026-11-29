// Service worker: simpan kerangka aplikasi agar cepat dibuka & tetap tampil saat sinyal lemah.
// Permintaan ke Apps Script (data) TIDAK pernah disimpan.
const VERSION = 'bsdp-v1.2.0';
const SHELL = ['./', 'index.html', 'styles.css', 'config.js', 'manifest.webmanifest', 'js/app.js', 'js/icons.js', 'js/demo.js', 'vendor/preact-htm.js', 'vendor/qrcode.mjs', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Stale-while-revalidate untuk file aplikasi sendiri; selain itu biarkan lewat jaringan.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
      const hit = await cache.match(key, { ignoreSearch: e.request.mode === 'navigate' });
      const net = fetch(e.request).then((res) => {
        if (res.ok && res.type === 'basic') cache.put(key, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
