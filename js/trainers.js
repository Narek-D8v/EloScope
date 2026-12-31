/* Тренеры — шахматные фигуры */
(function () {
  var coach = document.getElementById('coach');
  if (!coach || document.body.dataset.page !== 'coach') return;
  var list = [['wP', 'Керней', 'пешка'], ['wR', 'Рокко', 'ладья'], ['wN', 'Скайлер', 'конь'], ['wB', 'Володя', 'слон'], ['wQ', 'Квинн', 'ферзь'], ['wK', 'Реджи', 'король']];
  function src(code) { return typeof EloPrefs.piece === 'function' ? EloPrefs.piece(code) : EloPrefs.piece.replace('{piece}', code); }
  var card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = '<div class="trainer-name"><img alt=""><span></span></div><div class="trainers"></div>';
  coach.before(card);
  function choose(t) {
    card.querySelector('.trainer-name img').src = src(t[0]);
    card.querySelector('span').textContent = 'Ваш тренер: ' + t[1];
    Array.prototype.forEach.call(card.querySelectorAll('.trainers button'), function (b) { b.setAttribute('aria-pressed', b.title.indexOf(t[1]) === 0); });
    try { localStorage.setItem('eloscope_trainer', t[0]); } catch (e) {}
  }
  list.forEach(function (t) {
    var b = card.querySelector('.trainers').appendChild(document.createElement('button'));
    b.type = 'button'; b.title = t[1] + ', ' + t[2]; b.setAttribute('aria-label', b.title);
    b.innerHTML = '<img alt="" src="' + src(t[0]) + '">';
    b.onclick = function () { choose(t); };
  });
  var saved; try { saved = localStorage.getItem('eloscope_trainer'); } catch (e) {}
  choose(list.filter(function (t) { return t[0] === saved; })[0] || list[0]);
})();
