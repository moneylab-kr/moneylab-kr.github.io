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

/* =========================================================
   다열 데이터 표(.table-wrap) 모바일 가로 스크롤 힌트 — 43차
   ---------------------------------------------------------
   · 모바일(≤640px)에서 실제로 가로 스크롤이 생기는 표에만
     오른쪽 페이드(.is-scrollable)와 '← 좌우로 밀기 →' 안내를 붙입니다.
   · 끝까지 스크롤하면 페이드와 안내를 숨깁니다(.is-scroll-end).
   · 계산기 입력·프리셋으로 표가 다시 그려져도 다시 판정합니다.
   ========================================================= */
(function () {
  'use strict';

  var HINT_TEXT = '← 좌우로 밀기 →';
  if (!document.querySelector('.table-wrap')) return;

  var mq = window.matchMedia ? window.matchMedia('(max-width: 640px)') : null;

  function isMobile() {
    if (mq) return mq.matches;
    return (window.innerWidth || document.documentElement.clientWidth || 0) <= 640;
  }

  function isVisible(wrap) {
    if (!wrap.getClientRects().length) return false;
    var r = wrap.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function hideHint(wrap) {
    var next = wrap.nextElementSibling;
    if (next && next.className && String(next.className).indexOf('table-hint') !== -1) {
      next.hidden = true;
    }
  }

  function refreshOne(wrap) {
    if (!isMobile() || !isVisible(wrap)) {
      wrap.classList.remove('is-scrollable');
      wrap.classList.remove('is-scroll-end');
      hideHint(wrap);
      return;
    }
    var overflow = wrap.scrollWidth - wrap.clientWidth;
    if (overflow <= 2) {
      wrap.classList.remove('is-scrollable');
      wrap.classList.remove('is-scroll-end');
      hideHint(wrap);
      return;
    }
    wrap.classList.add('is-scrollable');
    var hint = wrap.nextElementSibling;
    if (!hint || !hint.className || String(hint.className).indexOf('table-hint') === -1) {
      hint = document.createElement('span');
      hint.className = 'table-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.textContent = HINT_TEXT;
      wrap.parentNode.insertBefore(hint, wrap.nextSibling);
    }
    var atEnd = wrap.scrollLeft + wrap.clientWidth >= wrap.scrollWidth - 3;
    wrap.classList.toggle('is-scroll-end', atEnd);
    hint.hidden = atEnd;
  }

  function refreshAll() {
    var wraps = document.querySelectorAll('.table-wrap');
    for (var i = 0; i < wraps.length; i++) {
      bindScroll(wraps[i]);
      refreshOne(wraps[i]);
    }
  }

  function bindScroll(wrap) {
    if (wrap.__tshBound) return;
    wrap.__tshBound = true;
    wrap.addEventListener('scroll', function () { refreshOne(wrap); }, { passive: true });
  }

  var t = null;
  function schedule() {
    if (t) clearTimeout(t);
    t = setTimeout(function () { t = null; refreshAll(); }, 120);
  }

  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  window.addEventListener('load', schedule);
  document.addEventListener('input', schedule, true);
  document.addEventListener('change', schedule, true);
  document.addEventListener('click', schedule, true);
  if (mq && mq.addEventListener) mq.addEventListener('change', schedule);
  else if (mq && mq.addListener) mq.addListener(schedule);

  if (typeof ResizeObserver !== 'undefined') {
    var ro = new ResizeObserver(schedule);
    var initial = document.querySelectorAll('.table-wrap');
    for (var j = 0; j < initial.length; j++) ro.observe(initial[j]);
  }

  if (typeof MutationObserver !== 'undefined' && document.body) {
    var mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
  }

  refreshAll();
  setTimeout(refreshAll, 400);
  setTimeout(refreshAll, 1200);
})();
