/* EloScope — главный контроллер: UI, доска, часы, движок и расчёт Эло */
(function (global) {
  'use strict';

  var MODES = {
    bullet: {
      name: 'Пуля',
      label: '1+0',
      baseMs: 60 * 1000,
      incMs: 0,
      engineMoveTime: 150,
      analysisDepth: 8,
      analysisCapMs: 250,
      storageKey: 'eloscope_bullet'
    },
    blitz: {
      name: 'Блиц',
      label: '3+2',
      baseMs: 3 * 60 * 1000,
      incMs: 2 * 1000,
      engineMoveTime: 350,
      analysisDepth: 10,
      analysisCapMs: 400,
      storageKey: 'eloscope_blitz'
    },
    rapid: {
      name: 'Рапид',
      label: '10+5',
      baseMs: 10 * 60 * 1000,
      incMs: 5 * 1000,
      engineMoveTime: 700,
      analysisDepth: 12,
      analysisCapMs: 650,
      storageKey: 'eloscope_rapid'
    },
    classical: {
      name: 'Классика',
      label: '30+10',
      baseMs: 30 * 60 * 1000,
      incMs: 10 * 1000,
      engineMoveTime: 1200,
      analysisDepth: 14,
      analysisCapMs: 1000,
      storageKey: 'eloscope_classical'
    }
  };

  var $ = global.jQuery;
  var el = {};
  var state = {
    mode: 'blitz',
    colorMode: 'w',
    color: 'w',
    phase: 'loading',
    game: null,
    board: null,
    engine: null,
    clockPlayer: null,
    clockOpponent: null,
    movesLog: [],
    fens: [],
    sans: [],
    ucis: [],
    lastMove: null,
    pendingPromotion: null,
    turnToken: 0,
    analysisToken: 0,
    result: null,
    review: null
  };

  function initDom() {
    [
      'mode-tabs', 'rating-value', 'rating-meta',
      'clock-opponent', 'clock-opponent-time', 'clock-player', 'clock-player-time',
      'opponent-name', 'player-name', 'status-dot', 'status-text',
      'eval-bar', 'eval-fill', 'eval-value', 'board-arrow', 'board-arrow-line',
      'analysis-progress', 'progress-fill', 'promotion-picker', 'promotion-choices',
      'promotion-cancel', 'btn-new', 'btn-resign', 'btn-rematch', 'btn-copy-pgn',
      'review-bar', 'review-info', 'btn-review-prev', 'btn-review-next', 'btn-review-exit',
      'color-options', 'mode-info', 'moves-list', 'result-card', 'result-title',
      'result-detail', 'result-delta', 'result-rating', 'result-acpl',
      'result-inacc', 'result-mistakes', 'result-blunders', 'result-summary',
      'rating-chart', 'chart-rd', 'mode-compare'
    ].forEach(function (id) {
      el[id] = document.getElementById(id);
    });
  }

  function setStatus(text, kind) {
    el['status-text'].textContent = text;
    el['status-dot'].className = 'status-dot' + (kind ? ' ' + kind : '');
  }

  function currentMode() {
    return MODES[state.mode];
  }

  function opponentColor() {
    return state.color === 'w' ? 'b' : 'w';
  }

  function pluralGames(n) {
    var mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return 'партия';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'партии';
    return 'партий';
  }

  function updateRatingBadge() {
    var profile = global.EloRating.loadProfile(currentMode().storageKey);
    el['rating-value'].textContent = String(profile.rating);
    el['rating-meta'].textContent = profile.games + ' ' + pluralGames(profile.games) + ' · RD ' + profile.rd;
    renderRatingChart();
  }

  function renderRatingChart() {
    var canvas = el['rating-chart'];
    if (!canvas || !canvas.getContext) return;
    var profile = global.EloRating.loadProfile(currentMode().storageKey);
    el['chart-rd'].textContent = 'RD ' + profile.rd;

    var width = canvas.clientWidth || 300;
    var height = canvas.clientHeight || 130;
    var dpr = global.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    var compare = [];
    Object.keys(MODES).forEach(function (key) {
      var p = global.EloRating.loadProfile(MODES[key].storageKey);
      if (p.games > 0) compare.push({ name: MODES[key].name, rating: p.rating });
    });
    el['mode-compare'].textContent = compare.length >= 2
      ? (function () {
          compare.sort(function (a, b) { return b.rating - a.rating; });
          var top = compare[0], bottom = compare[compare.length - 1];
          return 'В ' + top.name + ' на ' + (top.rating - bottom.rating) +
            ' выше, чем в ' + bottom.name;
        })()
      : '';

    var history = profile.history || [];
    if (!history.length) {
      ctx.strokeStyle = '#2a3340';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(38, height / 2);
      ctx.lineTo(width - 8, height / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#8e9aac';
      ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Сыграйте партию — появится график', width / 2, height / 2 + 4);
      return;
    }

    var points = [history[0].rating - (history[0].delta || 0)].concat(
      history.map(function (h) { return Number(h.rating) || profile.rating; })
    );
    var min = Math.min.apply(null, points);
    var max = Math.max.apply(null, points);
    var pad = Math.max(60, (max - min) * 0.25);
    var lo = min - pad, hi = max + pad;
    var left = 40, right = width - 10, top = 10, bottom = height - 20;
    var xOf = function (i) { return left + (points.length === 1 ? 0 : i / (points.length - 1)) * (right - left); };
    var yOf = function (v) { return bottom - (v - lo) / (hi - lo) * (bottom - top); };

    ctx.font = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    [hi, (hi + lo) / 2, lo].forEach(function (v) {
      var y = yOf(v);
      ctx.strokeStyle = '#252d38';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.fillStyle = '#8e9aac';
      ctx.fillText(String(Math.round(v)), left - 5, y + 3);
    });

    var fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, 'rgba(124, 214, 162, 0.24)');
    fill.addColorStop(1, 'rgba(124, 214, 162, 0.01)');
    ctx.beginPath();
    ctx.moveTo(xOf(0), bottom);
    points.forEach(function (v, i) { ctx.lineTo(xOf(i), yOf(v)); });
    ctx.lineTo(xOf(points.length - 1), bottom);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.beginPath();
    points.forEach(function (v, i) {
      if (i === 0) ctx.moveTo(xOf(i), yOf(v));
      else ctx.lineTo(xOf(i), yOf(v));
    });
    ctx.strokeStyle = '#7cd6a2';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    points.forEach(function (v, i) {
      var last = i === points.length - 1;
      ctx.beginPath();
      ctx.arc(xOf(i), yOf(v), last ? 4 : 2, 0, Math.PI * 2);
      ctx.fillStyle = last ? '#7cd6a2' : '#161b23';
      ctx.strokeStyle = '#7cd6a2';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    });

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8e9aac';
    ctx.fillText('1', left, height - 4);
    ctx.textAlign = 'right';
    ctx.fillText(String(history.length), right, height - 4);
  }

  function updateModeUi() {
    var mode = currentMode();
    Array.prototype.forEach.call(el['mode-tabs'].querySelectorAll('.mode-tab'), function (tab) {
      tab.classList.toggle('active', tab.dataset.mode === state.mode);
    });
    el['mode-info'].textContent = mode.label + ' · глубина анализа ' + mode.analysisDepth;
    updateRatingBadge();
  }

  function updateClocksUi() {
    var player = state.clockPlayer;
    var opponent = state.clockOpponent;
    el['clock-player-time'].textContent = global.EloClock.format(player.remainingMs());
    el['clock-opponent-time'].textContent = global.EloClock.format(opponent.remainingMs());
    el['clock-player'].classList.toggle('active', player.isRunning());
    el['clock-opponent'].classList.toggle('active', opponent.isRunning());
    el['clock-player'].classList.toggle('low', player.remainingMs() < 10000);
    el['clock-opponent'].classList.toggle('low', opponent.remainingMs() < 10000);
  }

  function lockBoard(locked) {
    document.getElementById('board').classList.toggle('locked', !!locked);
  }

  function highlightLastMove(move) {
    $('#board .square-55d63').removeClass('eloscope-last eloscope-from');
    if (!move) return;
    var from = typeof move === 'string' ? move.slice(0, 2) : move.from;
    var to = typeof move === 'string' ? move.slice(2, 4) : move.to;
    $('#board .square-' + from).addClass('eloscope-last eloscope-from');
    $('#board .square-' + to).addClass('eloscope-last');
  }

  function formatEval(cp) {
    if (Math.abs(cp) >= 10000) return (cp > 0 ? 'M' : '-M');
    var pawns = cp / 100;
    return (pawns > 0 ? '+' : '') + pawns.toFixed(1);
  }

  function renderEvalBar(cp, live) {
    if (typeof cp !== 'number' || !isFinite(cp)) {
      el['eval-bar'].hidden = true;
      el['eval-bar'].classList.remove('live');
      return;
    }
    el['eval-bar'].hidden = false;
    el['eval-bar'].classList.toggle('live', !!live);
    el['eval-bar'].title = live
      ? 'Приблизительная оценка во время партии (глубина 5, не влияет на Эло)'
      : 'Оценка позиции по пост-анализу';
    var whiteWin = global.EloAnalysis.cpToWinPercent(cp);
    var showWhite = state.board.orientation() === 'white';
    var height = showWhite ? whiteWin : 100 - whiteWin;
    el['eval-fill'].style.height = Math.max(2, Math.min(98, height)) + '%';
    el['eval-fill'].style.background = showWhite
      ? 'linear-gradient(180deg, #f3f6fa, #cfd8e5)'
      : 'linear-gradient(180deg, #1b222c, #3b4656)';
    var track = el['eval-bar'].querySelector('.eval-track');
    track.style.background = showWhite
      ? '#252e3a'
      : 'linear-gradient(180deg, #f3f6fa, #cfd8e5)';
    el['eval-value'].textContent = formatEval(showWhite ? cp : -cp);
  }

  /* Небольшая оценка во время партии: только когда игрок думает, не смешивается с ходом движка */
  function scheduleLiveEval() {
    var token = state.turnToken;
    var fen = state.game.fen();
    state.engine.evaluatePosition(fen, 5, 100).then(function (evaluation) {
      if (!evaluation || token !== state.turnToken || state.phase !== 'playing') return;
      renderEvalBar(evaluation.cp, true);
    }).catch(function () {});
  }

  function hideArrow() {
    // SVGElement не отражает IDL-свойство hidden, работаем с атрибутом напрямую
    el['board-arrow'].setAttribute('hidden', '');
  }

  function showArrow(uci) {
    if (!uci || uci.length < 4) {
      hideArrow();
      return;
    }
    var from = document.querySelector('#board .square-' + uci.slice(0, 2));
    var to = document.querySelector('#board .square-' + uci.slice(2, 4));
    var svg = el['board-arrow'];
    if (!from || !to) {
      hideArrow();
      return;
    }
    svg.removeAttribute('hidden');
    var box = svg.getBoundingClientRect();
    if (!box.width) {
      hideArrow();
      return;
    }
    var a = from.getBoundingClientRect();
    var b = to.getBoundingClientRect();
    svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
    var line = el['board-arrow-line'];
    line.setAttribute('x1', String(a.left + a.width / 2 - box.left));
    line.setAttribute('y1', String(a.top + a.height / 2 - box.top));
    line.setAttribute('x2', String(b.left + b.width / 2 - box.left));
    line.setAttribute('y2', String(b.top + b.height / 2 - box.top));
  }

  function makeMoveCell(san, ply, extraClass) {
    var cell = document.createElement('span');
    var review = state.review && state.review.byPly[ply];
    if (state.review) {
      cell.className = 'move-cell' + (extraClass ? ' ' + extraClass : '') +
        (review ? ' review-' + review.type : '') +
        (state.review.ply - 1 === ply ? ' selected' : '');
      cell.dataset.ply = String(ply);
      if (review) {
        var tag = document.createElement('span');
        tag.className = 'move-tag';
        tag.textContent = global.EloAnalysis.CATEGORIES[review.type].icon;
        tag.title = global.EloAnalysis.CATEGORIES[review.type].label +
          (review.lossCp ? ' · потеря ' + review.lossCp + ' cp' : '');
        cell.appendChild(tag);
      }
    } else if (extraClass) {
      cell.className = extraClass;
    }
    var text = document.createElement('span');
    text.className = 'san-text';
    text.textContent = san;
    cell.appendChild(text);
    return cell;
  }

  function renderMoves() {
    var list = el['moves-list'];
    list.textContent = '';
    var history = state.game.history({ verbose: true });
    if (!history.length) {
      var hint = document.createElement('span');
      hint.className = 'muted';
      hint.textContent = 'Партия ещё не началась';
      list.appendChild(hint);
      return;
    }
    for (var i = 0; i < history.length; i += 2) {
      var row = document.createElement('div');
      row.className = 'move-row';
      var num = document.createElement('span');
      num.className = 'move-num';
      num.textContent = (i / 2 + 1) + '.';
      row.appendChild(num);
      row.appendChild(makeMoveCell(history[i].san, i, i === history.length - 1 ? 'move-last' : ''));
      if (history[i + 1]) {
        row.appendChild(makeMoveCell(history[i + 1].san, i + 1,
          i + 1 === history.length - 1 ? 'move-last' : ''));
      } else {
        row.appendChild(document.createElement('span'));
      }
      list.appendChild(row);
    }
    if (state.review) {
      var selected = list.querySelector('.move-cell.selected');
      if (selected) selected.scrollIntoView({ block: 'nearest' });
    } else {
      list.scrollTop = list.scrollHeight;
    }
  }

  function renderSummary(stats) {
    var box = el['result-summary'];
    box.textContent = '';
    var cats = global.EloAnalysis.CATEGORIES;
    var order = ['brilliant', 'best', 'great', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];
    order.forEach(function (key) {
      var count = stats[key === 'book' ? 'book' : key === 'brilliant' ? 'brilliant'
        : key === 'best' ? 'best' : key === 'great' ? 'great'
        : key === 'good' ? 'good' : key === 'inaccuracy' ? 'inaccuracies'
        : key === 'mistake' ? 'mistakes' : 'blunders'] || 0;
      if (!count) return;
      var chip = document.createElement('span');
      chip.className = 'summary-chip';
      chip.style.color = cats[key].color;
      chip.style.backgroundColor = cats[key].color + '1c';
      chip.style.borderColor = cats[key].color + '55';
      chip.textContent = cats[key].icon + ' ' + cats[key].label + ': ' + count;
      box.appendChild(chip);
    });
  }

  function goToReviewPly(ply) {
    if (!state.review) return;
    var max = state.fens.length - 1;
    state.review.ply = Math.max(0, Math.min(max, ply));
    var shown = state.review.ply;
    state.board.position(state.fens[shown], false);
    highlightLastMove(shown > 0 ? state.ucis[shown - 1] : null);
    var cp = state.review.evalByPly[shown];
    if (typeof cp !== 'number') {
      for (var p = shown - 1; p >= 0; p--) {
        if (typeof state.review.evalByPly[p] === 'number') { cp = state.review.evalByPly[p]; break; }
      }
    }
    renderEvalBar(cp);

    var prev = shown > 0 ? state.review.byPly[shown - 1] : null;
    if (prev && !prev.isBest && prev.bestMove && prev.bestMove !== prev.playedUci) {
      showArrow(prev.bestMove);
    } else {
      hideArrow();
    }

    var label = shown === 0 ? 'Начальная позиция'
      : Math.ceil(shown / 2) + (shown % 2 ? '.' : '...') + ' ' + state.sans[shown - 1];
    if (prev) {
      label += ' · ' + global.EloAnalysis.CATEGORIES[prev.type].label;
      if (prev.bestMove && !prev.isBest && prev.bestMove !== prev.playedUci) {
        label += ' · лучший: ' + prev.bestMove;
      }
    }
    el['review-info'].textContent = label + ' (' + shown + ' / ' + max + ')';
    el['btn-review-prev'].disabled = shown === 0;
    el['btn-review-next'].disabled = shown === max;
    renderMoves();
  }

  function enterReview(analysis) {
    var byPly = {};
    analysis.moves.forEach(function (m) { byPly[m.ply] = m; });
    state.review = {
      byPly: byPly,
      evalByPly: analysis.evalByPly,
      bestByPly: analysis.bestByPly,
      stats: analysis.stats,
      ply: state.fens.length - 1
    };
    el['review-bar'].hidden = false;
    goToReviewPly(state.review.ply);
    setStatus('Обзор партии · кликните по ходу для перемотки', 'ready');
  }

  function exitReview() {
    if (!state.review) return;
    state.review = null;
    el['review-bar'].hidden = true;
    hideArrow();
    renderEvalBar(null);
    state.board.position(state.game.fen(), false);
    highlightLastMove(state.lastMove);
    renderMoves();
    if (state.phase === 'finished') setStatus('Партия завершена · ' + state.result.reason, 'ready');
  }

  function hidePromotion() {
    state.pendingPromotion = null;
    el['promotion-picker'].hidden = true;
  }

  function showPromotion(from, to) {
    state.pendingPromotion = { from: from, to: to };
    var white = state.color === 'w';
    var symbols = { q: white ? '♕' : '♛', r: white ? '♖' : '♜', b: white ? '♗' : '♝', n: white ? '♘' : '♞' };
    Array.prototype.forEach.call(el['promotion-choices'].querySelectorAll('button'), function (btn) {
      btn.textContent = symbols[btn.dataset.piece];
    });
    el['promotion-picker'].hidden = false;
  }

  function startNewGame() {
    if (!state.engine || !state.engine.ready) return;

    state.turnToken += 1;
    state.analysisToken += 1;
    state.engine.cancelAll();
    state.game = new global.Chess();
    state.movesLog = [];
    state.fens = [state.game.fen()];
    state.sans = [];
    state.ucis = [];
    state.lastMove = null;
    state.result = null;
    state.review = null;
    hidePromotion();
    hideResult();
    el['analysis-progress'].hidden = true;
    el['progress-fill'].style.width = '0%';
    el['review-bar'].hidden = true;
    el['result-summary'].textContent = '';
    hideArrow();
    renderEvalBar(null);

    state.color = state.colorMode === 'random'
      ? (Math.random() < 0.5 ? 'w' : 'b')
      : state.colorMode;

    var mode = currentMode();
    var profile = global.EloRating.loadProfile(mode.storageKey);
    var engineElo = global.EloRating.engineEloFor(profile);

    el['player-name'].textContent = 'Вы (' + (state.color === 'w' ? 'белые' : 'чёрные') + ')';
    el['opponent-name'].textContent = 'Stockfish · ~' + engineElo;

    state.board.orientation(state.color === 'w' ? 'white' : 'black');
    state.board.position('start', false);
    highlightLastMove(null);
    renderMoves();
    updateRatingBadge();

    state.clockPlayer.configure(mode.baseMs, mode.incMs);
    state.clockOpponent.configure(mode.baseMs, mode.incMs);
    updateClocksUi();

    state.phase = 'playing';
    el['btn-resign'].disabled = false;
    el['btn-new'].disabled = false;

    if (state.color === 'w') {
      lockBoard(false);
      state.clockPlayer.start();
      setStatus('Твой ход', 'ready');
      scheduleLiveEval();
    } else {
      lockBoard(true);
      state.clockOpponent.start();
      setStatus('Движок думает...', 'busy');
      scheduleEngineMove();
    }
  }

  function handleDrop(from, to, piece) {
    if (state.phase !== 'playing' || state.game.turn() !== state.color || state.pendingPromotion) {
      return 'snapback';
    }
    var isPawn = piece.charAt(1) === 'P';
    var lastRank = state.color === 'w' ? '8' : '1';
    if (isPawn && to.charAt(1) === lastRank) {
      showPromotion(from, to);
      return 'snapback';
    }
    return tryPlayerMove(from, to, 'q');
  }

  function tryPlayerMove(from, to, promotion) {
    var fenBefore = state.game.fen();
    var legalMoves = state.game.moves().length;
    var move;
    try {
      move = state.game.move({ from: from, to: to, promotion: promotion || 'q' });
    } catch (err) {
      move = null;
    }
    if (!move) {
      setStatus('Недопустимый ход', 'busy');
      return 'snapback';
    }

    state.movesLog.push({
      fenBefore: fenBefore,
      fenAfter: state.game.fen(),
      color: state.color,
      san: move.san,
      uci: global.EloAnalysis.uciOf(move),
      plyBefore: state.fens.length - 1,
      legalMoves: legalMoves
    });
    state.fens.push(state.game.fen());
    state.sans.push(move.san);
    state.ucis.push(global.EloAnalysis.uciOf(move));

    state.clockPlayer.stop();
    state.clockPlayer.addIncrement();
    renderEvalBar(null);
    hidePromotion();
    state.board.position(state.game.fen(), false);
    state.lastMove = move;
    highlightLastMove(move);
    renderMoves();

    if (checkGameEnd()) return true;

    lockBoard(true);
    state.clockOpponent.start();
    setStatus('Движок думает...', 'busy');
    scheduleEngineMove();
    return true;
  }

  function scheduleEngineMove() {
    var token = ++state.turnToken;
    var fen = state.game.fen();
    var mode = currentMode();
    var profile = global.EloRating.loadProfile(mode.storageKey);
    var engineElo = global.EloRating.engineEloFor(profile);
    var moveTime = Math.min(
      mode.engineMoveTime,
      Math.max(30, Math.floor(state.clockOpponent.remainingMs() - 30))
    );

    state.engine.getBestMove(fen, engineElo, moveTime, {
      isLegalMove: function (uci) {
        try {
          var check = new global.Chess(fen);
          check.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
          return true;
        } catch (err) {
          return false;
        }
      }
    }).then(function (uci) {
      if (token !== state.turnToken || state.phase !== 'playing') return;
      if (!uci) {
        setStatus('Движок прерван', 'busy');
        return;
      }
      applyEngineMove(uci);
    }).catch(function (err) {
      if (token !== state.turnToken) return;
      setStatus('Ошибка движка: ' + err.message, 'busy');
    });
  }

  function applyEngineMove(uci) {
    state.clockOpponent.stop();
    state.clockOpponent.addIncrement();

    var move = null;
    try {
      move = state.game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.charAt(4) || 'q'
      });
    } catch (err) {
      var legal = state.game.moves({ verbose: true });
      if (legal.length) move = state.game.move(legal[0]);
    }
    if (!move) return;

    state.fens.push(state.game.fen());
    state.sans.push(move.san);
    state.ucis.push(global.EloAnalysis.uciOf(move));
    state.board.position(state.game.fen(), false);
    state.lastMove = move;
    highlightLastMove(move);
    renderMoves();

    if (checkGameEnd()) return;

    lockBoard(false);
    state.clockPlayer.start();
    setStatus('Твой ход', 'ready');
    scheduleLiveEval();
  }

  function checkGameEnd() {
    var game = state.game;
    if (game.in_checkmate()) {
      endGame({
        winner: game.turn() === 'w' ? 'b' : 'w',
        reason: 'Мат',
        detail: 'Мат поставил ' + (game.turn() === 'w' ? 'чёрный' : 'белый')
      });
      return true;
    }
    if (game.in_draw()) {
      var reason = game.in_stalemate() ? 'Пат'
        : game.in_threefold_repetition() ? 'Троекратное повторение'
        : game.insufficient_material() ? 'Недостаточно материала'
        : 'Правило 50 ходов';
      endGame({ winner: null, reason: reason, detail: reason });
      return true;
    }
    return false;
  }

  function handleFlag(clock) {
    if (state.phase !== 'playing') return;
    var playerFlagged = clock === state.clockPlayer;
    endGame({
      winner: playerFlagged ? opponentColor() : state.color,
      reason: 'Флажок',
      detail: playerFlagged ? 'У вас закончилось время' : 'У Stockfish закончилось время'
    });
  }

  function resign() {
    if (state.phase !== 'playing') return;
    endGame({
      winner: opponentColor(),
      reason: 'Сдача',
      detail: 'Вы сдались'
    });
  }

  function hideResult() {
    el['result-card'].hidden = true;
  }

  function showResultShell(result) {
    el['result-card'].hidden = false;
    el['result-card'].classList.remove('win', 'loss', 'draw');
    el['result-card'].classList.add(result.winner === null ? 'draw'
      : (result.winner === state.color ? 'win' : 'loss'));
    el['result-title'].textContent = result.winner === null
      ? 'Ничья'
      : (result.winner === state.color ? 'Победа' : 'Поражение');
    el['result-detail'].textContent = result.reason + ' · ' + result.detail;
    el['result-delta'].textContent = 'Анализ…';
    el['result-delta'].className = 'result-delta';
    ['result-rating', 'result-acpl', 'result-inacc', 'result-mistakes', 'result-blunders']
      .forEach(function (id) { el[id].textContent = '…'; });
    el['result-summary'].textContent = '';
  }

  function endGame(result) {
    state.turnToken += 1;
    state.analysisToken += 1;
    state.engine.cancelAll();
    state.clockPlayer.stop();
    state.clockOpponent.stop();
    state.result = result;
    state.phase = 'analyzing';
    hidePromotion();
    renderEvalBar(null);
    hideArrow();
    lockBoard(true);
    el['btn-resign'].disabled = true;
    showResultShell(result);

    var score = result.winner === null ? 0.5 : (result.winner === state.color ? 1 : 0);
    var mode = currentMode();
    var profile = global.EloRating.loadProfile(mode.storageKey);
    var engineElo = global.EloRating.engineEloFor(profile);
    var token = state.analysisToken;
    var total = state.movesLog.length;
    var pgn = state.game.pgn();

    el['analysis-progress'].hidden = false;
    el['progress-fill'].style.width = '0%';
    setStatus('Анализ партии: 0 / ' + total + ' ходов...', 'busy');

    var cached = total ? global.EloAnalysis.loadCachedReview(pgn, mode.analysisDepth) : null;
    if (cached && Array.isArray(cached.moves) && cached.fens && cached.fens.length === state.fens.length) {
      cached.fens = state.fens;
      cached.sans = state.sans;
      el['progress-fill'].style.width = '100%';
    } else {
      cached = null;
    }

    var promise = cached ? Promise.resolve(cached) : global.EloAnalysis.analyzeGame({
      movesLog: state.movesLog,
      engine: state.engine,
      depth: mode.analysisDepth,
      capMs: mode.analysisCapMs,
      shouldCancel: function () { return token !== state.analysisToken; },
      onProgress: function (done, all) {
        if (token !== state.analysisToken) return;
        setStatus('Анализ партии: ' + done + ' / ' + all + ' ходов...', 'busy');
        el['progress-fill'].style.width = Math.round(done / all * 100) + '%';
      },
      fens: state.fens,
      sans: state.sans
    });

    promise.then(function (analysis) {
      if (!analysis || token !== state.analysisToken) return;
      if (!cached && total) {
        global.EloAnalysis.saveCachedReview(pgn, mode.analysisDepth, analysis);
      }

      var update = global.EloRating.updateRating(mode.storageKey, {
        result: score,
        engineElo: engineElo,
        analysis: analysis.stats
      });

      el['result-rating'].textContent = String(update.newRating);
      el['result-delta'].textContent = (update.delta > 0 ? '+' : '') + update.delta;
      el['result-delta'].className = 'result-delta ' + (update.delta > 0 ? 'pos' : update.delta < 0 ? 'neg' : '');
      el['result-acpl'].textContent = String(analysis.stats.acpl);
      el['result-inacc'].textContent = String(analysis.stats.inaccuracies);
      el['result-mistakes'].textContent = String(analysis.stats.mistakes);
      el['result-blunders'].textContent = String(analysis.stats.blunders);

      if (update.isCalibration) {
        el['result-detail'].textContent += ' · калибровка по ACPL';
      }

      el['analysis-progress'].hidden = true;
      state.phase = 'finished';
      updateRatingBadge();
      renderSummary(analysis.stats);
      enterReview(analysis);
    }).catch(function (err) {
      if (token !== state.analysisToken) return;
      el['analysis-progress'].hidden = true;
      state.phase = 'finished';
      setStatus('Ошибка анализа: ' + err.message, 'busy');
    });
  }

  function copyPgn() {
    if (!state.game || !state.game.history().length) return;
    var pgn = state.game.pgn();
    if (global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(pgn).then(function () {
        setStatus('PGN скопирован', 'ready');
      }).catch(function () {
        setStatus('Не удалось скопировать PGN', 'busy');
      });
    } else {
      setStatus('Копирование PGN недоступно в этом браузере', 'busy');
    }
  }

  function bindEvents() {
    el['mode-tabs'].addEventListener('click', function (event) {
      var tab = event.target.closest('.mode-tab');
      if (!tab || tab.dataset.mode === state.mode) return;
      state.mode = tab.dataset.mode;
      updateModeUi();
      if (state.engine && state.engine.ready) startNewGame();
    });

    el['color-options'].addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-color]');
      if (!btn) return;
      state.colorMode = btn.dataset.color;
      Array.prototype.forEach.call(el['color-options'].querySelectorAll('button'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      if (state.phase === 'playing' || state.phase === 'analyzing') {
        setStatus('Цвет применится в новой партии', 'busy');
      } else if (state.engine && state.engine.ready) {
        startNewGame();
      }
    });

    el['btn-new'].addEventListener('click', startNewGame);
    el['btn-rematch'].addEventListener('click', startNewGame);
    el['btn-resign'].addEventListener('click', resign);
    el['btn-copy-pgn'].addEventListener('click', copyPgn);
    el['promotion-cancel'].addEventListener('click', hidePromotion);

    el['moves-list'].addEventListener('click', function (event) {
      var cell = event.target.closest('.move-cell[data-ply]');
      if (cell && state.review) goToReviewPly(Number(cell.dataset.ply) + 1);
    });
    el['btn-review-prev'].addEventListener('click', function () {
      if (state.review) goToReviewPly(state.review.ply - 1);
    });
    el['btn-review-next'].addEventListener('click', function () {
      if (state.review) goToReviewPly(state.review.ply + 1);
    });
    el['btn-review-exit'].addEventListener('click', exitReview);

    document.addEventListener('keydown', function (event) {
      if (!state.review) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToReviewPly(state.review.ply - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToReviewPly(state.review.ply + 1);
      }
    });

    el['promotion-choices'].addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-piece]');
      if (!btn || !state.pendingPromotion) return;
      var move = state.pendingPromotion;
      hidePromotion();
      tryPlayerMove(move.from, move.to, btn.dataset.piece);
    });

    var resizeTimer = null;
    global.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.board) {
          state.board.resize();
          highlightLastMove(state.lastMove);
          if (state.review) goToReviewPly(state.review.ply);
          renderRatingChart();
        }
      }, 150);
    });
  }

  function boot() {
    initDom();
    updateModeUi();

    state.clockPlayer = new global.EloClock({
      baseMs: currentMode().baseMs,
      incMs: currentMode().incMs,
      onTick: updateClocksUi,
      onFlag: handleFlag
    });
    state.clockOpponent = new global.EloClock({
      baseMs: currentMode().baseMs,
      incMs: currentMode().incMs,
      onTick: updateClocksUi,
      onFlag: handleFlag
    });

    state.board = global.Chessboard('board', {
      position: 'start',
      orientation: 'white',
      draggable: true,
      dropOffBoard: 'snapback',
      moveSpeed: 0,
      snapSpeed: 0,
      snapbackSpeed: 0,
      trashSpeed: 0,
      appearSpeed: 0,
      pieceTheme: './img/chesspieces/wikipedia/{piece}.png',
      onDrop: handleDrop
    });
    lockBoard(true);
    el['btn-new'].disabled = true;

    bindEvents();
    setStatus('Загрузка движка...', 'busy');

    state.engine = new global.EloEngine({
      workerPath: './engine/stockfish-19-lite-single.js',
      onProgress: function (info) {
        var percent = Math.round((info.percent || 0) * 100);
        if (percent > 0 && percent < 100) {
          setStatus('Загрузка движка: ' + percent + '%' + (info.speedText ? ' · ' + info.speedText : ''), 'busy');
        }
      },
      onReady: function () {
        el['btn-new'].disabled = false;
        startNewGame();
      },
      onError: function (err) {
        setStatus('Не удалось загрузить движок: ' + err.message + ' (проверьте ./engine/*.wasm)', 'busy');
      }
    });

    state.engine.init().catch(function () {
      setStatus('Ошибка инициализации Stockfish. Откройте F12 → Network для проверки .wasm', 'busy');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  global.EloScopeApp = { MODES: MODES, startNewGame: startNewGame };
})(window);
