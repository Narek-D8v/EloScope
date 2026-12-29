/* Сначала сеть, при отсутствии связи — кэш */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(function (res) {
    if (res.ok || res.type === 'opaque') {
      var copy = res.clone();
      e.waitUntil(caches.open('eloscope-v1').then(function (c) { return c.put(e.request, copy); }));
    }
    return res;
  }).catch(function () {
    return caches.match(e.request).then(function (r) { return r || Response.error(); });
  }));
});
