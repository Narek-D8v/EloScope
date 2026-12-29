/* Дебюты и слабые места по последним 20 партиям */
(function () {
  var games = EloArchive.list().slice(0, 20), out = document.getElementById('out');
  if (!games.length) return;
  var open = {}, phase = { 'Дебют': [], 'Миттельшпиль': [], 'Эндшпиль': [] }, calm = [], rush = [];
  var ahead = 0, converted = 0, behind = 0, saved = 0;
  var avg = function (a) { return a.length ? Math.round(a.reduce(function (s, v) { return s + v; }, 0) / a.length) : null; };
  games.forEach(function (game) {
    var chess = new Chess(), endAt = 999, up = false, down = false, loss = [];
    game.sans.forEach(function (s, i) {
      chess.move(s);
      if (endAt === 999 && chess.fen().split(' ')[0].replace(/[^nbrq]/gi, '').length <= 6) endAt = i + 1;
    });
    game.moves.filter(function (m) { return m.color === game.color; }).forEach(function (m) {
      var cpl = Math.min(800, m.lossCp || 0), eval_ = m.cpBefore * (game.color === 'w' ? 1 : -1);
      phase[m.ply >= endAt ? 'Эндшпиль' : m.ply < 20 ? 'Дебют' : 'Миттельшпиль'].push(m.winDrop || 0);
      loss.push(cpl);
      up = up || eval_ >= 200; down = down || eval_ <= -200;
      var ms = game.times && game.times[m.ply];
      if (ms > 30000) calm.push(cpl); else if (ms < 15000) rush.push(cpl);
    });
    if (up) { ahead++; if (game.title === 'Победа') converted++; }
    if (down) { behind++; if (game.title !== 'Поражение') saved++; }
    var name = EloOpenings.name(game.sans) || 'Другой дебют';
    var o = open[name] = open[name] || { n: 0, wins: 0, loss: [] };
    o.n++; o.wins += game.title === 'Победа' ? 1 : 0; o.loss = o.loss.concat(loss);
  });
  function card(title, rows) {
    var c = document.createElement('section');
    c.className = 'card';
    c.appendChild(document.createElement('h2')).textContent = title;
    var t = c.appendChild(document.createElement('table'));
    rows.forEach(function (r) { var tr = t.insertRow(); r.forEach(function (v) { tr.insertCell().textContent = v === null ? 'мало данных' : v; }); });
    out.prepend(c);
  }
  card('Слабые места', Object.keys(phase).map(function (k) {
    var a = phase[k];
    return [k + ': потеря шансов за ход', a.length ? (a.reduce(function (s, v) { return s + v; }, 0) / a.length).toFixed(1) + '%' : null];
  }).concat([
    ['Реализация перевеса от +2', ahead ? converted + ' из ' + ahead : null],
    ['Спасение позиций от −2', behind ? saved + ' из ' + behind : null],
    ['ACPL при запасе больше 30 с', avg(calm)], ['ACPL в цейтноте, меньше 15 с', avg(rush)]
  ]));
  card('Дебюты: партии, победы, ACPL', Object.keys(open).map(function (k) {
    var o = open[k];
    return [k, o.n, Math.round(o.wins / o.n * 100) + '%', avg(o.loss)];
  }));
})();
