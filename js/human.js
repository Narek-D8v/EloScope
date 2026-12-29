/* Соперник с человеческим темпом: имя, паузы на раздумье, реплики */
(function (g) {
  var NAMES = ['Артём', 'Марина', 'Давид', 'Лилит', 'Игорь', 'Ани', 'Тимур', 'Софья'];
  var timer;
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function say(text) {
    var el = document.getElementById('chat');
    if (!el) {
      el = document.createElement('div');
      el.id = 'chat';
      el.setAttribute('aria-live', 'polite');
      document.getElementById('clock-opponent').parentNode.appendChild(el);
    }
    el.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(function () { el.textContent = ''; }, 5000);
  }
  g.EloHuman = {
    say: say,
    start: function (elo) {
      var name;
      try {
        name = localStorage.getItem('eloscope_live') && localStorage.getItem('eloscope_foe');
        name = name || pick(NAMES);
        localStorage.setItem('eloscope_foe', name);
      } catch (e) { name = pick(NAMES); }
      say(pick(['Удачи!', 'Привет, сыграем.', 'Хорошей партии!']));
      return name + ' (' + elo + ', бот)';
    },
    /* Дебют играется быстро, взятие в ответ почти сразу, в середине игры бывают долгие раздумья */
    delay: function (state, uci) {
      var ply = state.sans.length, left = state.clockOpponent.remainingMs();
      var usual = Math.min(9000, state.clockOpponent.baseMs / 70);
      var ms = usual * (0.4 + Math.random() * 1.2);
      if (ply < 10) ms = 400 + Math.random() * 1100;
      else if (state.lastMove && state.lastMove.captured && uci.slice(2, 4) === state.lastMove.to) ms = 500 + Math.random() * 700;
      else if (Math.random() < 0.1) ms *= 3;
      return Math.max(100, Math.min(ms, left * 0.05));
    }
  };
})(window);
