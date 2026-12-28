/* =========================================================
   세후지갑 계산기 — 상단 '계산기 전체' 메뉴
   ---------------------------------------------------------
   <details class="nav-more"> 를 바깥 클릭·Esc 로 닫습니다.
   메뉴 자체는 HTML <details> 로 열고 닫으므로 JS 없이도 동작합니다.
   ========================================================= */
(function () {
  'use strict';

  var items = document.querySelectorAll('.nav-more');
  if (!items.length) return;

  function closeAll(except) {
    for (var i = 0; i < items.length; i++) {
      if (items[i] !== except) items[i].open = false;
    }
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    for (var i = 0; i < items.length; i++) {
      if (items[i].open && !(items[i].contains && items[i].contains(target))) {
        items[i].open = false;
      }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAll(null);
  });

  for (var k = 0; k < items.length; k++) {
    items[k].addEventListener('toggle', function () {
      if (this.open) closeAll(this);
    });
  }
})();
