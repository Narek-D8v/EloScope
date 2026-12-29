/* Голос тренера (Web Speech API) и советы перед ходом */
(function (g) {
  var PIECE = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
  var LETTER = { N: 'конь ', B: 'слон ', R: 'ладья ', Q: 'ферзь ', K: 'король ' };
  var synth = g.speechSynthesis, said = '', timer;

  function clean(t) {
    return t.replace(/(^|\. )(!!|\?\?|\?!|[!?✓★•]|📖)\s*/g, '$1')
      .replace(/O-O-O/g, 'длинная рокировка').replace(/O-O/g, 'короткая рокировка')
      .replace(/\b([NBRQK])[a-h1-8]?x?(?=[a-h][1-8])/g, function (m, p) { return LETTER[p] + (m.indexOf('x') > 0 ? 'берёт ' : ''); })
      .replace(/([a-h][1-8])–([a-h][1-8])/g, '$1 на $2').replace(/[+#…]/g, '');
  }

  function speak() {
    var box = document.getElementById('coach');
    var text = box.children.length ? Array.prototype.map.call(box.children, function (n) { return n.textContent; }).join('. ') : box.textContent;
    if (text === said || /^Оцениваю/.test(text)) return;
    var more = said && text.indexOf(said) === 0;
    var part = more ? text.slice(said.length) : text;
    said = text;
    if (!synth || !g.EloPrefs.voice || document.body.dataset.mode !== 'coach') return;
    if (!more) synth.cancel();
    var u = new SpeechSynthesisUtterance(clean(part));
    u.lang = 'ru-RU';
    u.voice = synth.getVoices().filter(function (v) { return v.lang.indexOf('ru') === 0; })[0] || null;
    synth.speak(u);
  }

  /* Совет после хода соперника: сначала опасности, потом шансы, потом общие принципы */
  function tip(state, after) {
    var fen = state.game.fen().split(' '), me = state.color;
    if (state.game.in_check()) return 'Вам шах. Уведите короля, закройтесь или возьмите атакующую фигуру.';
    fen[1] = me === 'w' ? 'b' : 'w';
    fen[3] = '-';
    var threats = new g.Chess(fen.join(' ')).moves({ verbose: true }).filter(function (m) { return m.captured && m.captured !== 'p'; });
    if (threats.length) return 'Внимание: под боем ' + PIECE[threats[0].captured] + ' на ' + threats[0].to + '. Проверьте, защищена ли фигура.';
    var best = after.bestMove && state.game.get(after.bestMove.slice(2, 4));
    if (best) return 'Есть шанс: присмотритесь, что можно взять.';
    if (state.sans.length < 16) {
      var rights = state.game.fen().split(' ')[2];
      if (state.sans.length > 7 && (me === 'w' ? /[KQ]/ : /[kq]/).test(rights)) return 'Подумайте о рокировке: король в центре уязвим.';
      return 'Развивайте коней и слонов и боритесь за центр.';
    }
    return 'Прежде чем ходить, проверьте шахи, взятия и угрозы соперника.';
  }

  g.EloVoice = { tip: tip };

  document.addEventListener('DOMContentLoaded', function () {
    var box = document.getElementById('coach');
    new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(speak, 250); })
      .observe(box, { childList: true, characterData: true, subtree: true });
    var check = document.getElementById('voice');
    check.checked = g.EloPrefs.voice;
    check.onchange = function () {
      g.EloPrefs.voice = check.checked;
      g.EloPrefs.save();
      if (!check.checked && synth) synth.cancel();
    };
  });
})(window);
