/* Два слоя на ходе: подсветка под фигурами и значок поверх целевой клетки */
(function (g) {
  var current = null, watching = null;
  function clear() {
    current = null;
    document.querySelectorAll('.best-arrow').forEach(function (n) { n.remove(); });
    document.querySelectorAll('.square-badge').forEach(function (n) { n.remove(); });
    document.querySelectorAll('#board [data-mark]').forEach(function (n) { n.removeAttribute('data-mark'); });
  }
  var BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];
  function arrow(board, uci) {
    var box = board.getBoundingClientRect();
    function centre(s) {
      var r = board.querySelector('.square-' + s).getBoundingClientRect();
      return [(r.left + r.width / 2 - box.left) / box.width * 100, (r.top + r.height / 2 - box.top) / box.height * 100];
    }
    var a = centre(uci.slice(0, 2)), z = centre(uci.slice(2, 4)), angle = Math.atan2(z[1] - a[1], z[0] - a[0]);
    function at(back, side) { return (z[0] - back * Math.cos(angle) - side * Math.sin(angle)) + ',' + (z[1] - back * Math.sin(angle) + side * Math.cos(angle)); }
    board.insertAdjacentHTML('beforeend', '<svg class="best-arrow" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + at(4, 0).replace(',', '" y2="') + '"/><polygon points="' + z.join(',') + ' ' + at(5, 3) + ' ' + at(5, -3) + '"/></svg>');
  }
  function sound(type) {
    var A = g.AudioContext || g.webkitAudioContext;
    if (!A || !g.EloPrefs || !g.EloPrefs.sound || (type !== 'brilliant' && type !== 'blunder')) return;
    var ctx = sound.ctx || (sound.ctx = new A());
    (type === 'brilliant' ? [880, 1108, 1318] : [90]).forEach(function (f, i) {
      var o = ctx.createOscillator(), v = ctx.createGain(), t = ctx.currentTime + i * 0.05;
      o.type = type === 'brilliant' ? 'triangle' : 'sine';
      o.frequency.value = f;
      v.gain.setValueAtTime(type === 'brilliant' ? 0.12 : 0.35, t);
      v.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      o.connect(v); v.connect(ctx.destination); o.start(t); o.stop(t + 0.4);
    });
  }
  function paint() {
    if (!current) return;
    var uci = current[0], type = current[1], board = document.getElementById('board');
    var from = board.querySelector('.square-' + uci.slice(0, 2)), to = board.querySelector('.square-' + uci.slice(2, 4));
    if (!from || !to) return;
    /* соперник уже ответил: оставляем только значок, чтобы на доске не было двух подсветок */
    var moved = Array.prototype.some.call(board.querySelectorAll('.eloscope-last'), function (n) { return n !== from && n !== to; });
    [from, to].forEach(function (n) {
      if (moved || (type === 'tricky' && n === from)) n.removeAttribute('data-mark');
      else n.setAttribute('data-mark', type || 'best');
    });
    if (to.querySelector('.square-badge')) return;
    var cat = type && g.EloAnalysis.CATEGORIES[type];
    var b = to.appendChild(document.createElement('i'));
    b.className = 'square-badge' + (type ? ' is-' + type : '');
    b.style.background = cat ? cat.color : '#64748b';
    b.textContent = cat ? cat.icon : '…';
    if (current[2] && BAD.indexOf(type) >= 0) arrow(board, current[2]);
  }
  g.EloMarks = {
    clear: clear,
    show: function (uci, type, best) {
      var board = document.getElementById('board');
      clear();
      if (!uci || !board) return;
      current = [uci, type, best];
      sound(type);
      if (watching !== board) { watching = board; new MutationObserver(paint).observe(board, { childList: true, subtree: true }); }
      paint();
    }
  };
})(window);
