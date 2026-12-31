/* EloScope — классификация ходов и пост-анализ партии */
(function (global) {
  'use strict';

  var CATEGORIES = {
    brilliant: { label: 'Блестящий', short: 'Блестящий', icon: '!!', color: '#1baca6' },
    great: { label: 'Замечательный', short: 'Замечательный', icon: '!', color: '#5c8bb0' },
    best: { label: 'Лучший', short: 'Лучший', icon: '★', color: '#96bc4b' },
    excellent: { label: 'Прекрасный', short: 'Прекрасный', icon: '👍', color: '#96bc4b' },
    good: { label: 'Хороший', short: 'Хороший', icon: '✓', color: '#95b776' },
    book: { label: 'Книжный', short: 'Книжный', icon: '📖', color: '#a88865' },
    forced: { label: 'Вынужденный', short: 'Вынужденный', icon: '➔', color: '#95b776' },
    tricky: { label: 'Хитрый', short: 'Хитрый', icon: '😏', color: '#8f44ad' },
    inaccuracy: { label: 'Неточность', short: 'Неточность', icon: '?!', color: '#f7c045' },
    mistake: { label: 'Ошибка', short: 'Ошибка', icon: '?', color: '#e6912c' },
    miss: { label: 'Упущенный шанс', short: 'Упущенный шанс', icon: '×', color: '#ff7769' },
    blunder: { label: 'Зевок', short: 'Зевок', icon: '??', color: '#ca3431' }
  };

  /* Компактная дебютная книга: самые частые линии в SAN */
  var BOOK_LINES = [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7',
    'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 Nc3 h6 h3 g5',
    'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7',
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 Nxe4 O-O Bxc3 d5',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5 Bd6',
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 O-O O-O d6',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8',
    'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Nd5 Be7 Bxf6 Bxf6',
    'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Be2 Nf6 O-O Be7 f4 d6 Kh1 O-O',
    'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3 cxd4 Nxd4 Bc4 Qb6 Qd2 O-O O-O',
    'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4',
    'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bg5 O-O e3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5',
    'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Bg6 Rd1 Qc7',
    'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O dxc4 Bxc4 b6 Qe2 Bb7 Rd1 Qe7',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5',
    'd4 f5 c4 Nf6 Nc3 e6 Nf3 Be7 g3 O-O Bg2 d6 O-O Qe8 Re1 e5 dxe5 dxe5 e4 Ng4',
    'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O Be3 Be6 Rc1 f6',
    'Nf3 d5 c4 d4 g3 Nc6 Bg2 e5 d3 Nf6 O-O Be7 e3 O-O Re1 Nd7 Na3 a5 Nb5 f5',
    'e4 e5 Bc4 Nf6 d3 Bc5 Nf3 d6 c3 O-O O-O a6 Bb3 Ba7 Re1 Nc6 Nbd2 Be6 Nf1 Ne7',
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Bg4 d3 Nxc3 bxc3 d4 Be2 Nc6 O-O Qd7 Bg5 h6'
  ];

  var PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900 };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function cpToWinPercent(cp) {
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamp(cp, -10000, 10000))) - 1);
  }

  function materialBalance(fen) {
    var board = fen.split(' ')[0];
    var balance = 0;
    for (var i = 0; i < board.length; i++) {
      var ch = board.charAt(i);
      var value = PIECE_VALUES[ch.toLowerCase()] || 0;
      if (value) balance += ch === ch.toUpperCase() ? value : -value;
    }
    return balance;
  }

  /* Жертва: после лучшего ответа соперника материала заметно меньше, чем до хода */
  function isSacrifice(entry, after, moverCpBefore) {
    if (!after.bestMove || moverCpBefore > 600) return false;
    try {
      var g = new global.Chess(entry.fenAfter);
      var u = after.bestMove;
      if (!g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' })) return false;
      var net = (materialBalance(g.fen()) - materialBalance(entry.fenBefore)) * (entry.color === 'w' ? 1 : -1);
      return net <= -200;
    } catch (e) { return false; }
  }

  function isOnly(before, sign, legal) {
    return legal > 1 && before.second != null && sign * (cpToWinPercent(before.cp) - cpToWinPercent(before.second)) >= 10;
  }

  function uciOf(move) {
    return (move.from || '') + (move.to || '') + (move.promotion || '');
  }

  function isBookMove(sansBefore, san) {
    var sequence = sansBefore.concat(san).join(' ');
    for (var i = 0; i < BOOK_LINES.length; i++) {
      var line = BOOK_LINES[i];
      if (line === sequence || line.indexOf(sequence + ' ') === 0) return true;
    }
    return false;
  }

  /* Чистая функция классификации — легко тестировать отдельно */
  function classifyMove(info) {
    var loss = info.lossCp || 0;
    var winDrop = info.winDrop || 0;

    if (info.isBook) return 'book';
    if (info.forced) return 'forced';
    if (winDrop >= 10 && (info.isMateMissed || info.winBefore >= 70)) return info.winAfter >= 35 ? 'miss' : 'blunder';
    if (info.sacrifice && winDrop < 2) return 'brilliant';
    if (info.trap && !info.isBest && winDrop < 5) return 'tricky';
    if (info.isBest && info.onlyMove) return 'great';
    if (info.isBest || winDrop < 0.5) return 'best';
    if (winDrop < 2) return 'excellent';
    if (winDrop < 5) return 'good';
    if (winDrop < 10) return 'inaccuracy';
    if (winDrop < 20) return 'mistake';
    return 'blunder';
  }

  function hashString(text) {
    var hash = 2166136261;
    for (var i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function loadCachedReview(pgn, depth) {
    try {
      var raw = global.localStorage.getItem('eloscope_review_cache_v3');
      if (!raw) return null;
      var cache = JSON.parse(raw) || {};
      var key = hashString(pgn || '') + '_' + depth;
      return cache[key] || null;
    } catch (err) {
      return null;
    }
  }

  function saveCachedReview(pgn, depth, review) {
    try {
      var raw = global.localStorage.getItem('eloscope_review_cache_v3');
      var cache = raw ? JSON.parse(raw) : {};
      var key = hashString(pgn || '') + '_' + depth;
      cache[key] = review;
      var keys = Object.keys(cache);
      if (keys.length > 8) delete cache[keys[0]];
      global.localStorage.setItem('eloscope_review_cache_v3', JSON.stringify(cache));
    } catch (err) {
      // Кэш — необязательная оптимизация, при переполнении просто пропускаем
    }
  }

  /* Пост-анализ: ни одного запроса к движку во время партии */
  async function analyzeGame(options) {
    var movesLog = options.movesLog || [];
    var engine = options.engine;
    var depth = options.depth || 10;
    var capMs = options.capMs || 500;
    var onProgress = options.onProgress || function () {};
    var shouldCancel = options.shouldCancel || function () {};
    var fens = options.fens || [];
    var sans = options.sans || [];

    var stats = {
      acpl: 0, movesAnalyzed: 0,
      brilliant: 0, best: 0, great: 0, good: 0, book: 0,
      inaccuracies: 0, mistakes: 0, blunders: 0
    };
    var moveReviews = [];
    var evalCache = new Map();
    var cpByPly = {};
    var bestByPly = {};
    var total = movesLog.length;
    if (!total) return { stats: stats, moves: moveReviews, evalByPly: cpByPly, bestByPly: bestByPly };

    async function evalFen(fen) {
      if (evalCache.has(fen)) return evalCache.get(fen);
      var result = await engine.evaluatePosition(fen, depth, capMs);
      if (!result) return null;
      evalCache.set(fen, result);
      return result;
    }

    for (var i = 0; i < total; i++) {
      if (shouldCancel()) return null;
      var entry = movesLog[i];
      var ply = typeof entry.plyBefore === 'number' ? entry.plyBefore : i * 2 + (entry.color === 'b' ? 1 : 0);

      var before = await evalFen(entry.fenBefore);
      if (!before || shouldCancel()) return null;
      var after = await evalFen(entry.fenAfter);
      if (!after || shouldCancel()) return null;

      var loss = entry.color === 'w'
        ? Math.max(0, before.cp - after.cp)
        : Math.max(0, after.cp - before.cp);
      var sign = entry.color === 'w' ? 1 : -1;
      var winDrop = Math.max(0, sign * (cpToWinPercent(before.cp) - cpToWinPercent(after.cp)));
      var materialChange = (materialBalance(entry.fenAfter) - materialBalance(entry.fenBefore)) *
        (entry.color === 'w' ? 1 : -1);
      // before.mate > 0: у игрока был мат; после хода мат у игрока пропал (или появился у соперника)
      var isMateMissed = before.mate !== null && before.mate > 0 &&
        (after.mate === null || after.mate > 0);
      var playedUci = entry.uci || '';
      var bestMove = before.bestMove || null;
      var isBest = !!bestMove && playedUci === bestMove;
      var isBook = isBookMove(sans.slice(0, ply), entry.san);
      var complexity = Math.min(1, (entry.legalMoves || 0) / 40);

      var reply = new global.Chess(entry.fenAfter).moves().length;
      var type = classifyMove({
        forced: entry.legalMoves === 1,
        winBefore: cpToWinPercent(sign * before.cp),
        winAfter: cpToWinPercent(sign * after.cp),
        trap: reply > 1 && isOnly(after, -sign, reply),
        lossCp: loss,
        winDrop: winDrop,
        isMateMissed: isMateMissed,
        sacrifice: isSacrifice(entry, after, sign * before.cp),
        onlyMove: isOnly(before, sign, entry.legalMoves),
        isBest: isBest,
        isBook: isBook,
        complexity: complexity
      });

      var review = {
        ply: ply,
        san: entry.san,
        type: type,
        fenAfter: entry.fenAfter,
        color: entry.color,
        lossCp: Math.round(loss),
        winDrop: Math.round(winDrop * 10) / 10,
        cpBefore: before.cp,
        cpAfter: after.cp,
        materialChange: materialChange,
        bestMove: bestMove,
        playedUci: playedUci,
        isBest: isBest,
        isForced: (entry.legalMoves || 0) <= 1
      };
      moveReviews.push(review);
      cpByPly[ply] = before.cp;
      cpByPly[ply + 1] = after.cp;
      if (bestMove) bestByPly[ply] = bestMove;

      if (!review.isForced) {
        stats.movesAnalyzed += 1;
        stats.acpl += Math.min(loss, 800);
        if (type === 'brilliant') stats.brilliant += 1;
        else if (type === 'best') stats.best += 1;
        else if (type === 'great') stats.great += 1;
        else if (type === 'good' || type === 'excellent' || type === 'forced' || type === 'tricky') stats.good += 1;
        else if (type === 'book') stats.book += 1;
        else if (type === 'inaccuracy') stats.inaccuracies += 1;
        else if (type === 'mistake' || type === 'miss') stats.mistakes += 1;
        else if (type === 'blunder') stats.blunders += 1;
      }

      onProgress(i + 1, total);
    }

    // Оценка финальной позиции (после последнего хода движка) для eval-bar
    var finalPly = fens.length - 1;
    if (!Object.prototype.hasOwnProperty.call(cpByPly, finalPly) && !shouldCancel()) {
      var finalEval = await evalFen(fens[finalPly]);
      if (finalEval) cpByPly[finalPly] = finalEval.cp;
    }

    stats.acpl = stats.movesAnalyzed ? Math.round(stats.acpl / stats.movesAnalyzed) : 0;
    return {
      stats: stats,
      moves: moveReviews,
      evalByPly: cpByPly,
      bestByPly: bestByPly,
      fens: fens,
      sans: sans
    };
  }

  global.EloAnalysis = {
    isSacrifice: isSacrifice,
    isOnly: isOnly,
    CATEGORIES: CATEGORIES,
    BOOK_LINES: BOOK_LINES,
    cpToWinPercent: cpToWinPercent,
    materialBalance: materialBalance,
    uciOf: uciOf,
    isBookMove: isBookMove,
    classifyMove: classifyMove,
    analyzeGame: analyzeGame,
    loadCachedReview: loadCachedReview,
    saveCachedReview: saveCachedReview
  };
})(window);
