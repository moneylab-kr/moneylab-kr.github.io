/* =========================================================
   세후지갑 계산기 — 화면 테마(기기 설정·라이트·다크) · 글자 크기 토글 (23차)
   ---------------------------------------------------------
   · 첫 적용은 각 페이지 <head>의 인라인 스니펫이 먼저 처리합니다 (깜빡임 0)
   · 여기서는 버튼 클릭 → localStorage('theme' | 'fontScale') 저장 + <html data-*> 갱신
   · theme: system(기본) → light → dark → system 순환 / 기기 설정일 때 OS 변경을 따라감
   · fontScale: normal → large → xlarge → normal 순환
   · 저장값은 이 기기 브라우저에만 남고 서버로 보내지 않습니다.
   ========================================================= */
(function () {
  'use strict';

  var root = document.documentElement;
  var mq = (window.matchMedia) ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var themeBtn = document.getElementById('theme-toggle');
  var fontBtn = document.getElementById('font-toggle');
  var THEME_LABEL = { system: '기기 설정', light: '라이트', dark: '다크' };
  var FONT_LABEL = { normal: '보통', large: '크게', xlarge: '아주 크게' };

  function readPref() {
    var t = null;
    try { t = localStorage.getItem('theme'); } catch (e) { t = null; }
    return (t === 'light' || t === 'dark') ? t : 'system';
  }
  function readFont() {
    var f = null;
    try { f = localStorage.getItem('fontScale'); } catch (e) { f = null; }
    return (f === 'large' || f === 'xlarge') ? f : 'normal';
  }
  function resolve(pref) {
    if (pref === 'dark' || pref === 'light') return pref;
    return (mq && mq.matches) ? 'dark' : 'light';
  }
  function syncMeta(theme) {
    var m = document.querySelector ? document.querySelector('meta[name="theme-color"]') : null;
    if (m) m.setAttribute('content', theme === 'dark' ? '#0f141b' : '#ffffff');
  }
  function paintTheme() {
    var pref = root.getAttribute('data-theme-pref') || 'system';
    var theme = root.getAttribute('data-theme') || 'light';
    syncMeta(theme);
    if (!themeBtn) return;
    var next = pref === 'system' ? 'light' : (pref === 'light' ? 'dark' : 'system');
    themeBtn.setAttribute('aria-label', '화면 테마: ' + THEME_LABEL[pref] + ' (누르면 ' + THEME_LABEL[next] + ')');
    themeBtn.setAttribute('title', '화면 테마: ' + THEME_LABEL[pref] + ' → ' + THEME_LABEL[next]);
    themeBtn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
  }
  function paintFont() {
    var f = root.getAttribute('data-font-scale') || 'normal';
    if (!fontBtn) return;
    var next = f === 'normal' ? 'large' : (f === 'large' ? 'xlarge' : 'normal');
    fontBtn.setAttribute('aria-label', '글자 크기: ' + FONT_LABEL[f] + ' (누르면 ' + FONT_LABEL[next] + ')');
    fontBtn.setAttribute('title', '글자 크기: ' + FONT_LABEL[f] + ' → ' + FONT_LABEL[next]);
    fontBtn.setAttribute('aria-pressed', f !== 'normal' ? 'true' : 'false');
  }
  function setPref(pref) {
    root.setAttribute('data-theme-pref', pref);
    root.setAttribute('data-theme', resolve(pref));
    try { localStorage.setItem('theme', pref); } catch (e) { /* 저장 차단 환경에서도 화면은 바뀜 */ }
    paintTheme();
  }
  function setFont(f) {
    root.setAttribute('data-font-scale', f);
    try { localStorage.setItem('fontScale', f); } catch (e) { /* 저장 차단 환경에서도 화면은 바뀜 */ }
    paintFont();
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var pref = root.getAttribute('data-theme-pref') || 'system';
      setPref(pref === 'system' ? 'light' : (pref === 'light' ? 'dark' : 'system'));
    });
  }
  if (fontBtn) {
    fontBtn.addEventListener('click', function () {
      var f = root.getAttribute('data-font-scale') || 'normal';
      setFont(f === 'normal' ? 'large' : (f === 'large' ? 'xlarge' : 'normal'));
    });
  }
  if (mq) {
    var onChange = function () {
      if ((root.getAttribute('data-theme-pref') || 'system') === 'system') {
        root.setAttribute('data-theme', mq.matches ? 'dark' : 'light');
        paintTheme();
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  /* 인라인 스니펫이 못 채운 상태(스크립트 실행 순서가 다른 환경)도 안전하게 맞춰 둡니다 */
  if (!root.getAttribute('data-theme-pref')) {
    root.setAttribute('data-theme-pref', readPref());
    root.setAttribute('data-theme', resolve(readPref()));
  }
  if (!root.getAttribute('data-font-scale')) root.setAttribute('data-font-scale', readFont());
  paintTheme();
  paintFont();
})();
