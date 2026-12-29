/* Архив последних 30 партий в localStorage */
(function (g) {
  var KEY = 'eloscope_archive';
  function list() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function accuracy(moves, color) {
    var own = moves.filter(function (m) { return m.color === color; });
    if (!own.length) return null;
    var sum = own.reduce(function (s, m) {
      return s + Math.max(0, Math.min(100, 103.17 * Math.exp(-0.0435 * Math.max(0, m.winDrop || 0)) - 3.17));
    }, 0);
    return Math.round(sum / own.length);
  }
  function add(game) {
    game.date = new Date().toISOString();
    game.accuracy = accuracy(game.moves, game.color);
    var all = list();
    all.unshift(game);
    try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, 30))); } catch (e) {}
    return game.accuracy;
  }
  g.EloArchive = { list: list, add: add };
})(window);
