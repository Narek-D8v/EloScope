/* Боты разыгрывают дебют и объясняют каждый ход */
(function () {
  function $id(id) { return document.getElementById(id); }
  var board = Chessboard('board', { position: 'start', moveSpeed: 400, pieceTheme: EloPrefs.piece });
  var lesson, ply = 0, timer;
  OPENINGS.forEach(function (o, i) { $id('pick').add(new Option(o.name, i)); });
  function stop() { clearTimeout(timer); timer = null; $id('play').textContent = '▶ Играть'; if (window.speechSynthesis) speechSynthesis.cancel(); }
  function show(n) {
    ply = Math.max(0, Math.min(n, lesson.moves.length));
    var game = new Chess(), last = null;
    lesson.moves.slice(0, ply).forEach(function (m) { last = game.move(m[0]); });
    board.position(game.fen(), true);
    EloMarks.show(last && last.from + last.to, 'book');
    var cur = lesson.moves[ply - 1];
    $id('move').textContent = cur ? Math.ceil(ply / 2) + (ply % 2 ? '. ' : '… ') + cur[0] : lesson.name;
    $id('text').textContent = cur ? cur[1] : 'Нажмите «Играть»: боты разыграют дебют и объяснят каждый ход.';
    Array.prototype.forEach.call($id('list').children, function (li, i) { li.classList.toggle('selected', i === ply - 1); });
  }
  function step() {
    if (ply >= lesson.moves.length) { stop(); return; }
    show(ply + 1);
    var text = lesson.moves[ply - 1][1], wait = 1500 + text.length * 45;
    if ($id('say').checked && window.speechSynthesis) {
      var u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; speechSynthesis.cancel(); speechSynthesis.speak(u);
      wait = 1500 + text.length * 75;
    }
    timer = setTimeout(step, wait);
  }
  var engine, token = 0;
  function describe(m, game) {
    var names = { p: 'Пешка', n: 'Конь', b: 'Слон', r: 'Ладья', q: 'Ферзь', k: 'Король' };
    if (game.in_checkmate()) return 'Мат! Королю некуда уйти, партия окончена.';
    var text = m.flags.indexOf('e') >= 0 ? 'Взятие на проходе.' : m.san.indexOf('O-O') === 0 ? 'Рокировка: король уходит в безопасность.' :
      m.promotion ? 'Пешка превращается в фигуру.' : m.captured ? names[m.piece] + ' берёт фигуру на ' + m.to + '.' : names[m.piece] + ' идёт на ' + m.to + '.';
    return text + (game.in_check() ? ' Шах!' : '');
  }
  function toMate() {
    var mine = ++token, game = new Chess(), button = $id('mate');
    stop(); button.disabled = true; button.textContent = 'Боты доигрывают…';
    lesson.moves.forEach(function (m) { game.move(m[0]); });
    show(lesson.moves.length);
    if (!engine) { engine = new EloEngine({}); engine.ready0 = engine.init(); }
    engine.ready0.then(function next() {
      if (mine !== token) return;
      if (game.game_over() || lesson.moves.length > 200) {
        button.textContent = game.in_checkmate() ? 'Партия доиграна до мата' : 'Партия закончилась без мата';
        return;
      }
      var strong = game.turn() === lesson.side;
      return engine.getBestMove(game.fen(), strong ? 3000 : 700, strong ? 250 : 60).then(function (uci) {
        if (mine !== token || !uci) return;
        var m = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
        lesson.moves.push([m.san, describe(m, game)]);
        addMove(lesson.moves.length - 1); show(lesson.moves.length);
        return new Promise(function (r) { setTimeout(r, 700); }).then(next);
      });
    }).catch(function () { button.disabled = false; button.textContent = 'Не получилось, повторить'; });
  }
  function addMove(k) {
    var li = $id('list').appendChild(document.createElement('li'));
    var b = li.appendChild(document.createElement('button'));
    b.type = 'button'; b.textContent = lesson.moves[k][0]; b.onclick = function () { show(k + 1); };
  }
  function load(i) {
    stop(); token++; $id('mate').disabled = false; $id('mate').textContent = 'Доиграть до мата';
    lesson = { name: OPENINGS[i].name, side: OPENINGS[i].side, about: OPENINGS[i].about, moves: OPENINGS[i].moves.slice() };
    board.orientation(lesson.side === 'w' ? 'white' : 'black');
    $id('about').textContent = lesson.about;
    $id('list').textContent = '';
    lesson.moves.forEach(function (m, k) { addMove(k); });
    show(0);
  }
  $id('pick').onchange = function () { load(this.value); };
  $id('prev').onclick = function () { stop(); show(ply - 1); };
  $id('next').onclick = function () { stop(); show(ply + 1); };
  $id('play').onclick = function () {
    if (timer) return stop();
    if (ply >= lesson.moves.length) show(0);
    this.textContent = '❚❚ Пауза'; step();
  };
  addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') $id('prev').click(); else if (e.key === 'ArrowRight') $id('next').click(); else return;
    e.preventDefault();
  });
  addEventListener('resize', function () { board.resize(); show(ply); });
  $id('mate').onclick = toMate;
  load(0);
})();
