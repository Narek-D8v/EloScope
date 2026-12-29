/* Настройки, общие для всех страниц */
(function (g) {
  var P = { rated: true, voice: true, autoq: false, pieces: 'staunty', coach: true, arrow: true, sound: true, board: 'wood' };
  try { Object.assign(P, JSON.parse(localStorage.getItem('eloscope_prefs'))); } catch (e) {}
  P.save = function () { try { localStorage.setItem('eloscope_prefs', JSON.stringify(P)); } catch (e) {} P.apply(); };
  P.apply = function () { document.documentElement.dataset.board = P.board; };
  P.apply();
  P.piece = function (code) {
    return './img/chesspieces/' + (P.pieces === 'wikipedia' ? 'wikipedia/' + code + '.png' : 'staunty/' + code + '.svg');
  };
  g.EloPrefs = P;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(function () {});
})(window);
