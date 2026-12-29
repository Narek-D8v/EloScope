/* Сначала сеть, при отсутствии связи — кэш */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  /* Движок большой и не меняется: берём из кэша, сеть только в первый раз */
  if (e.request.url.indexOf('/engine/') !== -1) {
    e.respondWith(caches.open('eloscope-engine').then(function (c) {
      return c.match(e.request).then(function (hit) {
        return hit || fetch(e.request).then(function (res) {
          if (res.ok) e.waitUntil(c.put(e.request, res.clone()));
          return res;
        });
      });
    }));
    return;
  }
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
