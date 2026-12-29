/* Взятые фигуры, дебют, часы, звуки и экран итога */
(function (g) {
  var $ = g.jQuery, Chess = g.Chess;
  var VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 }, START = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  var ICON = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
  var OPENINGS = [
    ['e4 e5 Nf3 Nc6 Bb5', 'Испанская партия'], ['e4 e5 Nf3 Nc6 Bc4', 'Итальянская партия'],
    ['e4 e5 Nf3 Nc6 d4', 'Шотландская партия'], ['e4 e5 Nf3 Nf6', 'Русская партия'],
    ['e4 e5 f4', 'Королевский гамбит'], ['e4 c5', 'Сицилианская защита'], ['e4 e6', 'Французская защита'],
    ['e4 c6', 'Защита Каро — Канн'], ['e4 d5', 'Скандинавская защита'], ['d4 d5 c4', 'Ферзевый гамбит'],
    ['d4 Nf6 c4 g6', 'Староиндийская защита'], ['d4 Nf6 c4 e6 Nc3 Bb4', 'Защита Нимцовича'],
    ['d4 f5', 'Голландская защита'], ['c4', 'Английское начало'], ['Nf3', 'Дебют Рети']
  ];
  var heard = 0, warned = false, audio;

  function tone(freq, len) {
    if (!g.EloPrefs.sound || !g.AudioContext) return;
    audio = audio || new AudioContext();
    var o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
    o.frequency.value = freq;
    v.gain.setValueAtTime(0.1, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(v).connect(audio.destination);
    o.start(t); o.stop(t + len);
  }

  function line(id, after) {
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      after.insertAdjacentElement('afterend', el);
    }
    return el;
  }

  g.EloExtras = {
    moves: function (s) {
      if (!s.game) return;
      var left = { w: {}, b: {} }, score = 0;
      s.game.fen().split(' ')[0].replace(/[pnbrq]/gi, function (c) {
        var side = c === c.toUpperCase() ? 'w' : 'b', p = c.toLowerCase();
        left[side][p] = (left[side][p] || 0) + 1;
        score += VALUE[p] * (side === 'w' ? 1 : -1);
      });
      [['clock-player', s.color], ['clock-opponent', s.color === 'w' ? 'b' : 'w']].forEach(function (pair) {
        var victim = pair[1] === 'w' ? 'b' : 'w', lead = pair[1] === 'w' ? score : -score, text = '';
        Object.keys(START).forEach(function (p) {
          text += ICON[p].repeat(Math.max(0, START[p] - (left[victim][p] || 0)));
        });
        line(pair[0] + '-taken', document.getElementById(pair[0])).textContent = text + (lead > 0 ? ' +' + lead : '');
      });
      var played = s.sans.join(' ') + ' ', name = '', size = 0;
      OPENINGS.forEach(function (o) {
        if (played.indexOf(o[0] + ' ') === 0 && o[0].length > size) { name = o[1]; size = o[0].length; }
      });
      line('opening', document.querySelector('.moves-card .card-header')).textContent = name;
      $('#board .check').removeClass('check');
      var pos = new Chess(s.review ? s.fens[s.review.ply] : s.game.fen());
      if (pos.in_check()) {
        'abcdefgh'.split('').forEach(function (file) {
          for (var rank = 1; rank <= 8; rank++) {
            var pc = pos.get(file + rank);
            if (pc && pc.type === 'k' && pc.color === pos.turn()) $('#board .square-' + file + rank).addClass('check');
          }
        });
      }
      var n = s.sans.length, last = s.sans[n - 1] || '';
      if (n === heard + 1) tone(/[+#]/.test(last) ? 660 : /x/.test(last) ? 320 : 190, /[x+#]/.test(last) ? 0.14 : 0.07);
      heard = n;
    },
    flag: function () { tone(130, 0.6); },
    clocks: function (s) {
      ['player', 'opponent'].forEach(function (who) {
        var clock = who === 'player' ? s.clockPlayer : s.clockOpponent;
        var el = document.getElementById('clock-' + who);
        el.style.setProperty('--left', Math.min(100, clock.remainingMs() / clock.baseMs * 100) + '%');
      });
      var low = s.clockPlayer.isRunning() && s.clockPlayer.remainingMs() < 20000;
      if (low && !warned) tone(880, 0.35);
      warned = low;
    },
    over: function (el) {
      var d = document.createElement('dialog');
      d.className = 'over';
      var add = function (tag, text) { var n = d.appendChild(document.createElement(tag)); n.textContent = text; return n; };
      add('h2', el['result-title'].textContent);
      g.EloHuman.say('Спасибо за партию!');
      add('p', el['result-detail'].textContent);
      add('p', 'Рейтинг ' + el['result-rating'].textContent + ' (' + el['result-delta'].textContent + '). Зевков: ' + el['result-blunders'].textContent);
      add('button', 'Реванш').onclick = function () { d.close(); el['btn-new'].click(); };
      add('button', 'Разобрать партию').onclick = function () { d.close(); };
      d.querySelectorAll('button').forEach(function (b) { b.className = 'btn btn-primary'; });
      d.onclose = function () { d.remove(); };
      document.body.appendChild(d);
      d.showModal();
      tone(523, 0.5);
    }
  };

  g.EloOpenings = {
    list: OPENINGS,
    name: function (sans) {
      var played = sans.join(' ') + ' ', best = '', size = 0;
      OPENINGS.forEach(function (o) {
        if (played.indexOf(o[0] + ' ') === 0 && o[0].length > size) { best = o[1]; size = o[0].length; }
      });
      return best;
    }
  };
})(window);
