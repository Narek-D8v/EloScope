/* Обзор партии: график, счётчики оценок, автопросмотр */
(function (g) {
  var panel, timer, total, ply, go;
  function stop() { clearInterval(timer); timer = null; if (panel) panel.querySelector('.rv-play').textContent = '▶ Проиграть партию'; }
  function close() { stop(); if (panel) panel.remove(); panel = null; }
  function open(review, length, jump) {
    close(); total = length; go = jump; ply = length;
    var cats = g.EloAnalysis.CATEGORIES, moves = Object.keys(review.byPly).map(function (k) { return review.byPly[k]; });
    var loss = moves.reduce(function (s, m) { return s + Math.min(1000, m.lossCp || 0); }, 0) / (moves.length || 1);
    function x(i) { return i / (total || 1) * 100; }
    function y(i) { var cp = Number(review.evalByPly[i]) || 0; return 20 - 19 * Math.tanh(cp / 400); }
    var line = [], dots = '', i;
    for (i = 0; i <= total; i++) line.push(x(i) + ',' + y(i));
    moves.forEach(function (m) {
      if (['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'].indexOf(m.type) < 0) return;
      dots += '<path stroke="' + cats[m.type].color + '" d="M' + x(m.ply + 1) + ' ' + y(m.ply + 1) + 'h0"/>';
    });
    panel = document.createElement('div');
    panel.className = 'card review-panel';
    panel.innerHTML = '<h2>Обзор партии</h2><p>Средняя потеря за ход: <b>' + (loss / 100).toFixed(2) + '</b> пешки</p>' +
      '<svg viewBox="0 0 100 40" preserveAspectRatio="none"><polygon points="0,40 ' + line.join(' ') + ' 100,40"/><g>' + dots + '</g><line class="cursor" y1="0" y2="40"/></svg>' +
      '<div class="rv-chips"></div><button type="button" class="btn btn-primary rv-play"></button>';
    var chips = panel.querySelector('.rv-chips');
    Object.keys(cats).forEach(function (type) {
      var list = moves.filter(function (m) { return m.type === type; });
      if (!list.length) return;
      var b = chips.appendChild(document.createElement('button'));
      b.type = 'button';
      b.innerHTML = '<i style="background:' + cats[type].color + '">' + cats[type].icon + '</i>' + cats[type].label + ' <b>' + list.length + '</b>';
      b.onclick = function () { stop(); var next = list.filter(function (m) { return m.ply + 1 > ply; })[0] || list[0]; go(next.ply + 1); };
    });
    panel.querySelector('svg').onclick = function (e) {
      var r = this.getBoundingClientRect(); stop(); go(Math.round((e.clientX - r.left) / r.width * total));
    };
    panel.querySelector('.rv-play').onclick = function () {
      if (timer) return stop();
      if (ply >= total) go(0);
      this.textContent = '❚❚ Пауза';
      timer = setInterval(function () { if (ply >= total) return stop(); go(ply + 1); }, 1400);
    };
    document.querySelector('.side-panel').prepend(panel);
    if (!timer) setTimeout(function () { document.addEventListener('click', function show(e) { if (!e.target.closest('button') || !/Разобрать/.test(e.target.textContent)) return; document.removeEventListener('click', show); if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); }, 0);
    stop();
  }
  g.EloReview = {
    open: open, close: close,
    sync: function (n) {
      ply = n; if (!panel) return;
      var c = panel.querySelector('.cursor'), px = n / (total || 1) * 100;
      c.setAttribute('x1', px); c.setAttribute('x2', px);
    }
  };
})(window);
