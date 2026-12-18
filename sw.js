// VRKeff service worker: קודם רשת, ואם אין חיבור — מהמטמון.
// כך עדכונים מגיעים מיד, והאפליקציה עדיין נפתחת בלי אינטרנט.
const CACHE = 'vrkeff-shell-v5';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './assets/icon.svg', './assets/logo.svg', './assets/icon-192.png', './assets/icon-512.png'];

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
  // 18.12: config.js עובר עכשיו דרך המטמון (קודם רשת, ואם אין חיבור מהמטמון), כדי שהחלפת רשת לא תשאיר את המשקפת בלי הגדרות השרת ותבקש צימוד מחדש
  // רק קבצי האתר עצמו; Supabase, version.json וקבצים חיצוניים עוברים ישר לרשת
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('version.json') || /\.(mp4|webm)$/.test(url.pathname) || req.headers.has('range')) return;
  // 18.12 (ברוך: "הוא עדיין מגרסה... לא שינה אותה"): GitHub Pages שומר את הדף במטמון הדפדפן עד 10 דקות, ולכן פתיחה מחדש מיד אחרי עדכון הביאה גרסה ישנה.
  // הדף עצמו וקבצי הקוד נבדקים מול השרת בכל טעינה (cache: no-cache, תשובת 304 קטנה אם לא השתנה)
  const fresh = req.mode === 'navigate' || /\.(html|js|json|mjs|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
  e.respondWith(
    (fresh ? fetch(req.mode === 'navigate' ? url.href : req, {cache: 'no-cache', credentials: 'same-origin'}) : fetch(req)).then(res => {
      // לא שומרים דף של רשת אורחים (הפניה) או קובץ הגדרות שאינו קוד
      if (res.ok && !res.redirected && (!url.pathname.endsWith('config.js') || /javascript/.test(res.headers.get('content-type') || ''))) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
