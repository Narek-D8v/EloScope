/* Единая навигация для всех страниц */
(function () {
  var nav = document.currentScript.previousElementSibling;
  var here = location.pathname.split('/').pop().replace('.html', '') || 'index';
  [['index','Игра на рейтинг'],['coach','Тренер'],['stats','Статистика'],['analyze','Анализ'],['archive','Архив'],['puzzles','Задачи'],['lessons','Уроки'],['settings','Настройки']].forEach(function (p) {
    var a = nav.appendChild(document.createElement('a'));
    a.href = p[0] === 'index' ? './' : './' + p[0] + '.html'; a.textContent = p[1];
    if (p[0] === here) a.setAttribute('aria-current', 'page');
  });
})();
