/* Оболочка кэшируется при установке; движок в отдельном кэше, переживающем обновления */
importScripts('./js/version.js');
var CACHE = 'eloscope-v' + self.ELOSCOPE_VERSION;
var SHELL = ["./", "./analyze.html", "./archive.html", "./coach.html", "./img/board/blue-marble.jpg", "./img/board/green-plastic.png", "./img/board/maple.jpg", "./img/board/marble.jpg", "./img/board/wood4.jpg", "./img/chesspieces/staunty/bB.svg", "./img/chesspieces/staunty/bK.svg", "./img/chesspieces/staunty/bN.svg", "./img/chesspieces/staunty/bP.svg", "./img/chesspieces/staunty/bQ.svg", "./img/chesspieces/staunty/bR.svg", "./img/chesspieces/staunty/wB.svg", "./img/chesspieces/staunty/wK.svg", "./img/chesspieces/staunty/wN.svg", "./img/chesspieces/staunty/wP.svg", "./img/chesspieces/staunty/wQ.svg", "./img/chesspieces/staunty/wR.svg", "./img/chesspieces/wikipedia/bB.png", "./img/chesspieces/wikipedia/bK.png", "./img/chesspieces/wikipedia/bN.png", "./img/chesspieces/wikipedia/bP.png", "./img/chesspieces/wikipedia/bQ.png", "./img/chesspieces/wikipedia/bR.png", "./img/chesspieces/wikipedia/wB.png", "./img/chesspieces/wikipedia/wK.png", "./img/chesspieces/wikipedia/wN.png", "./img/chesspieces/wikipedia/wP.png", "./img/chesspieces/wikipedia/wQ.png", "./img/chesspieces/wikipedia/wR.png", "./img/icons/apple-touch-icon.png", "./img/icons/icon-192.png", "./img/icons/icon-512.png", "./img/icons/icon-maskable-512.png", "./index.html", "./js/analysis.js", "./js/app.js", "./js/archive.js", "./js/clock.js", "./js/coach.js", "./js/draw.js", "./js/engine.js", "./js/extras.js", "./js/human.js", "./js/insights.js", "./js/marks.js", "./js/nav.js", "./js/prefs.js", "./js/rating.js", "./img/icons/icon.svg", "./img/icons/apple-touch-icon.png", "./js/ui.js", "./lessons.html", "./js/lessons.js", "./js/openings.js", "./js/review.js", "./js/trainers.js", "./js/version.js", "./js/voice.js", "./site.webmanifest", "./pages.css", "./puzzles.html", "./settings.html", "./stats.html", "./style.css", "./vendor/chess-0.10.3.min.js", "./vendor/chessboard-1.0.0.min.css", "./vendor/chessboard-1.0.0.min.js", "./vendor/jquery-3.7.1.min.js"];
var ENGINE = ['./engine/stockfish-19-lite-single.js', './engine/stockfish-19-lite-single.wasm'];
self.addEventListener('install', function (e) {
  e.waitUntil(Promise.all([
    caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }),
    caches.open('eloscope-engine').then(function (c) {
      return Promise.all(ENGINE.map(function (u) { return c.match(u).then(function (hit) { return hit || c.add(u); }); }));
    })
  ]).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n.indexOf('eloscope-v') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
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
      e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(e.request, copy); }));
    }
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || Response.error(); });
  }));
});
