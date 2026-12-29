/* Стрелки и пометки правой кнопкой мыши */
(function () {
  var from = null;
  function sq(e) { return e.target.closest && e.target.closest('#board [data-square]'); }
  function clear() { document.querySelectorAll('.draw, .mark').forEach(function (n) { n.classList.contains('mark') ? n.classList.remove('mark') : n.remove(); }); }
  document.addEventListener('contextmenu', function (e) { if (e.target.closest('#board')) e.preventDefault(); });
  document.addEventListener('mousedown', function (e) {
    var s = sq(e);
    if (e.button === 0 && s) clear();
    from = e.button === 2 ? s : null;
    if (from) e.stopPropagation();
  }, true);
  document.addEventListener('mouseup', function (e) {
    var to = sq(e);
    if (e.button !== 2 || !from || !to) return;
    if (to === from) return void to.classList.toggle('mark');
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    var x = a.left + a.width / 2, y = a.top + a.height / 2;
    var dx = b.left + b.width / 2 - x, dy = b.top + b.height / 2 - y;
    var i = document.createElement('i');
    i.className = 'draw';
    i.style.cssText = 'left:' + (x + scrollX) + 'px;top:' + (y + scrollY) + 'px;width:' + Math.hypot(dx, dy) + 'px;transform:rotate(' + Math.atan2(dy, dx) + 'rad)';
    document.body.appendChild(i);
  });
  addEventListener('resize', clear);
})();
