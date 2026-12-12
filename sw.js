/* Service worker : l'appli fonctionne hors ligne.
   Change VERSION à chaque mise à jour du site pour forcer le rafraîchissement. */
const VERSION = 'tilawa-v2';
const SHELL = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'data/meta.json', 'data/quran.json',
  'fonts/amiri-quran-arabic-400-normal.woff2',
  'fonts/readex-pro-latin-400-normal.woff2', 'fonts/readex-pro-latin-ext-400-normal.woff2',
  'fonts/readex-pro-latin-500-normal.woff2', 'fonts/readex-pro-latin-ext-500-normal.woff2',
  'fonts/readex-pro-latin-600-normal.woff2', 'fonts/readex-pro-latin-ext-600-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('tilawa-') && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  // Texte du Coran, polices, icônes : ne changent pas → cache d'abord
  if (p.includes('/data/') || p.includes('/fonts/') || p.includes('/icons/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // Code de l'appli : réseau d'abord (mises à jour), cache si hors ligne
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(hit => hit || caches.match('index.html'))));
});
