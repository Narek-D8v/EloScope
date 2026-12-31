/* Во время партии на экране только нужное: настройки сворачиваются */
(function () {
  var box = document.querySelector('.controls'), resign = document.getElementById('btn-resign');
  if (!box || !resign) return;
  var setup = document.createElement('details');
  setup.className = 'setup';
  setup.innerHTML = '<summary>Настройки партии</summary>';
  ['#color-options', '#drill', '#voice', '#autoq', '#mode-info'].forEach(function (id) {
    var node = box.querySelector(id);
    if (node) setup.appendChild(node.closest('.color-picker, label') || node);
  });
  box.appendChild(setup);
  var playing;
  function sync() {
    if (playing === !resign.disabled) return;
    playing = !resign.disabled;
    setup.open = !playing;
    document.body.classList.toggle('playing', playing);
  }
  new MutationObserver(sync).observe(resign, { attributes: true, attributeFilter: ['disabled'] });
  sync();
})();
