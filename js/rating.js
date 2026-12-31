/* EloScope — ACPL, Win%, Glicko-2 (рейтинг + RD + волатильность), профили в localStorage */
(function (global) {
  'use strict';

  var SCALE = 173.7178;
  var TAU = 0.5;          // системная константа Glicko-2
  var ENGINE_RD = 80;     // неопределённость силы движка на заданном уровне UCI_Elo
  var CONVERGENCE = 0.000001;

  var DEFAULT_PROFILE = {
    rating: 1500,
    rd: 350,
    volatility: 0.06,
    games: 0,
    history: []
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function loadProfile(storageKey) {
    try {
      var raw = global.localStorage.getItem(storageKey);
      if (!raw) return Object.assign({}, DEFAULT_PROFILE, { history: [] });
      var parsed = JSON.parse(raw);
      return {
        rating: clamp(Math.round(Number(parsed.rating) || DEFAULT_PROFILE.rating), 400, 3000),
        rd: clamp(Math.round(Number(parsed.rd) || DEFAULT_PROFILE.rd), 30, 500),
        volatility: clamp(Number(parsed.volatility) || DEFAULT_PROFILE.volatility, 0.01, 0.2),
        games: Math.max(0, Math.floor(Number(parsed.games) || 0)),
        history: Array.isArray(parsed.history) ? parsed.history.slice(-50) : []
      };
    } catch (err) {
      return Object.assign({}, DEFAULT_PROFILE, { history: [] });
    }
  }

  function saveProfile(storageKey, profile) {
    try {
      global.localStorage.setItem(storageKey, JSON.stringify(profile));
      return true;
    } catch (err) {
      return false;
    }
  }

  /* Логистический перевод сантипешек в процент выигрыша (как на Lichess) */
  function cpToWinPercent(cp) {
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamp(cp, -10000, 10000))) - 1);
  }

  function expectedScore(playerRating, engineRating) {
    return 1 / (1 + Math.pow(10, (engineRating - playerRating) / 400));
  }

  function calibrateFromAcpl(acpl) {
    return clamp(Math.round(2700 - acpl * 11), 600, 2600);
  }

  /* Сила движка, с которой играем в текущем режиме */
  function engineEloFor(profile) {
    if (profile.games === 0) return 1500;
    var rating = profile.rating;
    // Ниже 1320 Stockfish не умеет ослабляться через UCI_Elo — включаем хендикап
    return rating < 1320 ? 1250 : rating;
  }

  function g(phi) {
    return 1 / Math.sqrt(1 + 3 * phi * phi / (Math.PI * Math.PI));
  }

  /* Уравнение для новой волатильности σ' из алгоритма Glicko-2 */
  function volatilityStep(x, delta2, phi2, v, a) {
    var ex = Math.exp(x);
    return ex * (delta2 - phi2 - v - ex) / (2 * Math.pow(phi2 + v + ex, 2)) - (x - a) / (TAU * TAU);
  }

  function computeVolatility(sigma, phi, v, delta) {
    var phi2 = phi * phi;
    var delta2 = delta * delta;
    var a = Math.log(sigma * sigma);

    function f(x) { return volatilityStep(x, delta2, phi2, v, a); }

    var A = a;
    var B;
    if (delta2 > phi2 + v) {
      B = Math.log(delta2 - phi2 - v);
    } else {
      var k = 1;
      while (f(a - k * TAU) < 0) k += 1;
      B = a - k * TAU;
    }

    var fA = f(A), fB = f(B);
    for (var iter = 0; iter < 100 && Math.abs(B - A) > CONVERGENCE; iter++) {
      var C = A + (A - B) * fA / (fB - fA);
      var fC = f(C);
      if (fC * fB <= 0) {
        A = B;
        fA = fB;
      } else {
        fA /= 2;
      }
      B = C;
      fB = fC;
    }
    return Math.exp(A / 2);
  }

  /* Один игрок против одного соперника (движка) по полному Glicko-2 */
  function glicko2Update(player, opponentRating, opponentRd, score) {
    var mu = (player.rating - 1500) / SCALE;
    var phi = player.rd / SCALE;
    var sigma = player.volatility || DEFAULT_PROFILE.volatility;
    var muOpp = (opponentRating - 1500) / SCALE;
    var phiOpp = opponentRd / SCALE;
    var gOpp = g(phiOpp);
    var E = 1 / (1 + Math.exp(-gOpp * (mu - muOpp)));
    var v = 1 / (gOpp * gOpp * E * (1 - E));
    var delta = v * gOpp * (score - E);

    var sigmaNext = computeVolatility(sigma, phi, v, delta);
    var phiStar = Math.sqrt(phi * phi + sigmaNext * sigmaNext);
    var phiNext = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
    var muNext = mu + phiNext * phiNext * gOpp * (score - E);

    return {
      rating: clamp(Math.round(SCALE * muNext + 1500), 400, 3000),
      rd: clamp(Math.round(SCALE * phiNext), 30, 350),
      volatility: sigmaNext,
      expected: E
    };
  }

  function updateRating(storageKey, params) {
    var profile = loadProfile(storageKey);
    var oldRating = profile.rating;
    var oldRd = profile.rd;
    var isCalibration = profile.games === 0;
    var engineElo = params.engineElo;
    var analysis = params.analysis;

    var updated = glicko2Update(
      { rating: oldRating, rd: oldRd, volatility: profile.volatility },
      engineElo,
      ENGINE_RD,
      params.result
    );

    var newRating = updated.rating;
    // Первая партия: калибровка по ACPL вместо стартовых 1500, RD остаётся высоким
    if (isCalibration) {
      newRating = analysis.movesAnalyzed > 0
        ? calibrateFromAcpl(analysis.acpl)
        : DEFAULT_PROFILE.rating;
    }

    profile.games += 1;
    profile.rating = clamp(newRating, 400, 3000);
    profile.rd = updated.rd;
    profile.volatility = Math.round(updated.volatility * 10000) / 10000;
    profile.history.push({
      date: new Date().toISOString(),
      result: params.result,
      acpl: analysis.acpl,
      engineElo: engineElo,
      delta: profile.rating - oldRating,
      rating: profile.rating,
      rd: profile.rd,
      inaccuracies: analysis.inaccuracies,
      mistakes: analysis.mistakes,
      blunders: analysis.blunders
    });
    if (profile.history.length > 50) profile.history = profile.history.slice(-50);
    saveProfile(storageKey, profile);

    return {
      oldRating: oldRating,
      newRating: profile.rating,
      delta: profile.rating - oldRating,
      rd: profile.rd,
      volatility: profile.volatility,
      expected: updated.expected,
      isCalibration: isCalibration,
      profile: profile
    };
  }

  global.EloRating = {
    DEFAULT_PROFILE: DEFAULT_PROFILE,
    ENGINE_RD: ENGINE_RD,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    cpToWinPercent: cpToWinPercent,
    expectedScore: expectedScore,
    calibrateFromAcpl: calibrateFromAcpl,
    engineEloFor: engineEloFor,
    glicko2Update: glicko2Update,
    updateRating: updateRating
  };
})(window);

/* Ничья по времени: у победителя голый король, один конь или слон, либо два коня против голого короля */
window.EloRating.timeoutDraw = function (army, rest) {
  return army === '' || army === 'n' || army === 'b' || (army === 'nn' && rest === '');
};
