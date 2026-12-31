/* Тренер: отдельный воркер Stockfish, чтобы не задерживать ходы соперника */
(function (g) {
  var TEXT = {
    brilliant: 'Жертва, которая работает.', best: 'Сильнейший ход в позиции.',
    great: 'Почти идеально.', good: 'Нормальный ход, но было чуть точнее.',
    book: 'Теория дебюта.', excellent: 'Очень хороший ход.', forced: 'Других ходов не было.',
    tricky: 'Ловушка: у соперника только один хороший ответ.', miss: 'Был шанс получить гораздо больше.', inaccuracy: 'Преимущество немного ушло.',
    mistake: 'Позиция заметно ухудшилась.', blunder: 'Серьёзный просчёт.'
  };
  var engine, redraw, run = 0, queue = Promise.resolve(), asked, cache = new Map(), audio;
  var C = g.EloCoach = { byPly: {} };
  var box = function () { return document.getElementById('coach'); };

  C.init = function (onUpdate, boardActions) {
    actions = boardActions;
    redraw = onUpdate;
    if (document.body.dataset.page !== 'coach' && !g.EloPrefs.rated) { box().hidden = true; return; }
        engine = new g.EloEngine({ workerPath: './engine/stockfish-19-lite-single.js' });
    engine.init().catch(function () { box().textContent = 'Тренер не загрузился. Обновите страницу.'; });
  };

  C.reset = function () {
    run++; C.byPly = {}; cache.clear(); queue = Promise.resolve();
    if (engine) engine.cancelAll();
    badge(); box().textContent = 'Тренер оценит каждый ход по ходу партии.';
  };

  function evaluate(fen) {
    var game = new g.Chess(fen);
    if (game.in_checkmate()) return Promise.resolve({ cp: game.turn() === 'w' ? -10000 : 10000, mate: 0 });
    if (game.in_draw()) return Promise.resolve({ cp: 0, mate: null });
    if (cache.has(fen)) return Promise.resolve(cache.get(fen));
    return engine.evaluatePosition(fen, 12, 350).then(function (r) { if (r) cache.set(fen, r); return r; });
  }

  C.review = function (state) {
    if (!engine) return;
    var token = run, ply = state.ucis.length - 1, A = g.EloAnalysis;
    var entry = { fenBefore: state.fens[ply], fenAfter: state.fens[ply + 1], color: ply % 2 ? 'b' : 'w' };
    var sans = state.sans.slice(0, ply + 1), uci = state.ucis[ply];
    var legal = new g.Chess(entry.fenBefore).moves().length;
    if (entry.color === state.color) box().textContent = 'Оцениваю ' + sans[ply] + '…';
    if (entry.color === state.color) {
      badge();
      g.EloMarks.show(uci);
      /* Теория дебюта видна без расчёта */
      if (A.isBookMove(sans.slice(0, ply), sans[ply])) {
        C.byPly[ply] = { ply: ply, san: sans[ply], color: entry.color, type: 'book', lossCp: 0, isBest: false };
        C.show(C.byPly[ply], uci);
        redraw();
      }
    }
    queue = queue.then(function () {
      if (token !== run) return;
      return evaluate(entry.fenBefore).then(function (before) {
        return evaluate(entry.fenAfter).then(function (after) {
          if (token !== run || !before || !after) return;
          var s = entry.color === 'w' ? 1 : -1;
          var drop = Math.max(0, s * (A.cpToWinPercent(before.cp) - A.cpToWinPercent(after.cp)));
          var isBest = before.bestMove === uci;
          var r = C.byPly[ply] = {
            ply: ply, san: sans[ply], color: entry.color, fenAfter: entry.fenAfter, bestMove: before.bestMove, isBest: isBest,
            lossCp: Math.min(800, Math.max(0, s * (before.cp - after.cp))),
            type: A.classifyMove({
              forced: legal === 1,
              winBefore: A.cpToWinPercent(s * before.cp),
              winAfter: A.cpToWinPercent(s * after.cp),
              trap: new g.Chess(entry.fenAfter).moves().length > 1 && A.isOnly(after, -s, new g.Chess(entry.fenAfter).moves().length),
              winDrop: drop, isBest: isBest, onlyMove: A.isOnly(before, s, legal),
              isBook: A.isBookMove(sans.slice(0, ply), sans[ply]),
              isMateMissed: before.mate > 0 && (after.mate === null || after.mate > 0),
              sacrifice: A.isSacrifice(entry, after, s * before.cp) && legal > 1
            })
          };
          if (state.review) return;
          if ((r.type === 'mistake' || r.type === 'blunder' || r.type === 'miss') && after.bestMove) {
            var to = after.bestMove.slice(2, 4), piece = new g.Chess(entry.fenAfter).get(to);
            if (piece) r.threat = ' Под ударом ' + { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' }[piece.type] + ' на ' + to + '.';
          }
          if (r.color === state.color) C.show(r, uci);
          redraw();
          if (r.color !== state.color && state.mode === 'coach' && ply === state.ucis.length - 1 && !state.game.game_over()) {
            var p = document.createElement('p');
            p.textContent = g.EloVoice.tip(state, after);
            box().appendChild(p);
          }
        });
      });
    }).catch(function () {});
  };

  C.drop = function (ply) {
    run++; queue = Promise.resolve();
    if (engine) engine.cancelAll();
    Object.keys(C.byPly).forEach(function (k) { if (+k >= ply) delete C.byPly[k]; });
    badge(); box().textContent = 'Ход возвращён. Попробуйте другой.';
  };

  C.hint = function (state, arrow) {
    if (!engine) { box().hidden = false; box().textContent = 'Включите тренера в настройках, чтобы получать подсказки.'; return; }
    var token = run, fen = state.game.fen();
    evaluate(fen).then(function (r) {
      if (token !== run || fen !== state.game.fen() || !r || !r.bestMove) return;
      var from = r.bestMove.slice(0, 2);
      if (asked !== fen) {
        asked = fen;
        var names = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
        box().textContent = 'Посмотрите на ' + names[new g.Chess(fen).get(from).type] + ' на ' + from + '. Нажмите «Подсказка» ещё раз, и я покажу ход.';
        return;
      }
      box().textContent = 'Лучший ход: ' + from + '–' + r.bestMove.slice(2, 4) + '.';
      arrow(r.bestMove);
    }).catch(function () {});
  };

  var actions, previewing = false;
  function refute(fen) {
    if (previewing) return;
    previewing = true;
    var token = run, game = new g.Chess(fen), left = 3;
    actions.preview(fen);
    (function step() {
      evaluate(game.fen()).then(function (r) {
        if (token !== run || !left-- || !r || !r.bestMove) return done();
        game.move({ from: r.bestMove.slice(0, 2), to: r.bestMove.slice(2, 4), promotion: r.bestMove[4] || 'q' });
        setTimeout(function () { actions.preview(game.fen()); setTimeout(step, 700); }, 400);
      }).catch(done);
    })();
    function done() { setTimeout(function () { previewing = false; actions.restore(); }, 1200); }
  }

  C.show = function (r, uci, review) {
    badge();
    if (!r) return;
    var cat = g.EloAnalysis.CATEGORIES[r.type], el = box();
    el.textContent = '';
    el.style.borderColor = cat.color;
    var head = document.createElement('strong');
    head.style.color = cat.color;
    head.textContent = '[' + cat.icon + '] ' + r.san + ' — ' + cat.label.toLowerCase() + ' ход';
    if (r.type === 'miss' || r.type === 'inaccuracy' || r.type === 'mistake' || r.type === 'blunder') head.textContent = '[' + cat.icon + '] ' + r.san + ' — ' + cat.label.toLowerCase();
    el.style.borderLeft = '4px solid ' + cat.color;
    var note = document.createElement('p');
    note.textContent = TEXT[r.type];
    if (!r.isBest && r.type !== 'book' && r.bestMove && g.EloPrefs.arrow && document.body.dataset.page === 'coach') {
      note.textContent += ' Лучше было ' + r.bestMove.slice(0, 2) + '–' + r.bestMove.slice(2, 4) + '.';
    }
    note.textContent += r.threat || '';
    el.append(head, note);
    mark(uci, cat.color, cat.icon, r.type, review ? r.bestMove : null);
    if (['inaccuracy', 'mistake', 'miss', 'blunder'].indexOf(r.type) < 0) return;
    var bar = el.appendChild(document.createElement('div'));
    bar.className = 'coach-actions';
    function button(label, run) {
      var b = bar.appendChild(document.createElement('button'));
      b.type = 'button'; b.className = 'btn btn-ghost btn-sm'; b.textContent = label; b.onclick = run;
    }
    if (actions && r.fenAfter) button('Показать', function () { refute(r.fenAfter); });
    if (actions && !review && document.body.dataset.page === 'coach') button('Повторить', actions.retry);
  };

  function mark(uci, color, icon, type, best) { g.EloMarks.show(uci, type, best); }
  function badge() { g.EloMarks.clear(); }

})(window);
