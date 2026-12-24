// Service worker : app installable + fonctionnement hors ligne de l'interface
const VERSION = 'vs-v1';
const SHELL = ['/', '/index.html', '/css/app.css', '/config.js', '/js/app.js', '/js/core.js', '/js/i18n.js',
  '/js/pages/auth.js', '/js/pages/home.js', '/js/pages/feed.js', '/js/pages/homework.js', '/js/pages/absences.js',
  '/js/pages/people.js', '/js/pages/me.js', '/img/logo.png', '/img/building.jpg', '/icons/icon-192.png', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return; // API toujours en ligne
  // Réseau d'abord, cache en secours (l'interface reste disponible hors ligne)
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok && url.origin === location.origin) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html'))));
});
