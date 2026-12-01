// VRKeff service worker: קודם רשת, ואם אין חיבור — מהמטמון.
// כך עדכונים מגיעים מיד, והאפליקציה עדיין נפתחת בלי אינטרנט.
const CACHE = 'vrkeff-shell-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest', './assets/icon.svg', './assets/logo.svg', './assets/icon-192.png', './assets/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // רק קבצי האתר עצמו; Supabase, version.json וקבצים חיצוניים עוברים ישר לרשת
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('version.json') || url.pathname.endsWith('config.js') || /\.(mp4|webm)$/.test(url.pathname) || req.headers.has('range')) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
