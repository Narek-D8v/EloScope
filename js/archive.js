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
  function notify(text) {
    if (!g.document) return;
    var n = g.document.body.appendChild(g.document.createElement('div'));
    n.setAttribute('role', 'alert'); n.textContent = text + '. Скачайте копию в настройках.';
    n.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99;padding:12px;border-radius:12px;background:#f0c060;color:#0b0e13;text-align:center';
    g.setTimeout(function () { n.remove(); }, 8000);
  }
  function add(game) {
    game.date = new Date().toISOString();
    game.accuracy = accuracy(game.moves, game.color);
    var all = list();
    all.unshift(game);
    var keep = all.slice(0, 30), dropped = 0;
    while (keep.length) {
      try { localStorage.setItem(KEY, JSON.stringify(keep)); break; } catch (e) { keep.pop(); dropped++; }
    }
    if (dropped) notify(keep.length ? 'Память заполнена: старые партии удалены из архива (' + dropped + ')' : 'Память заполнена: партия не сохранена в архив');
    return game.accuracy;
  }
  g.EloArchive = { list: list, add: add };
})(window);
