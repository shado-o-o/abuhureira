/* service worker — ملفات التطبيق الثابتة بس (مش ملفات درايف) */
var CACHE = 'abuhureira-web-v3';
var PRECACHE = [
  './', 'index.html', 'data.js', 'manifest.webmanifest',
  'assets/version.js', 'assets/config.js', 'assets/admin.js', 'assets/app.js',
  'assets/gate.js', 'assets/web-reload.js', 'assets/localpdfs.js', 'assets/app.css',
  'assets/pdfjs/pdf.min.js', 'assets/pdfjs/pdf.worker.min.js',
  'img/logo-192.png', 'img/logo-256.png', 'img/favicon.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () { }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;          /* درايف وأي مصدر خارجي: ممنوع نكاشه */
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(function () { return caches.match('index.html'); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    });
  }));
});
