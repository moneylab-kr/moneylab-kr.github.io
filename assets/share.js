/* =========================================================
   세후지갑 계산기 — 조건 공유 링크 · 결과 요약 복사 · 교차 추천
   ---------------------------------------------------------
   계산은 하지 않습니다. 화면의 입력값과 이미 계산된 결과를
   문자열로만 다룹니다.
     · 쿼리스트링: 숫자는 콤마 없이(amount=50000000), 선택값은 키 그대로
     · 공유 URL 로 열면 각 페이지의 apply() 가 입력값을 되살립니다.
     · 각 계산기 페이지는 MoneyShare.init({...}) 으로 자신의 상태를 넘깁니다.
   ========================================================= */
(function (global) {
  'use strict';

  var Share = {};
  var KITS = {};
  var currentKit = null;

  var LIVE_ORIGIN = 'https://moneylab-kr.github.io';

  /* ---------- 쿼리스트링 ---------- */
  function enc(s) { return encodeURIComponent(String(s)); }
  function dec(s) {
    try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); }
    catch (e) { return String(s); }
  }

  /**
   * {amount: 50000000, rate: 3.5, type: 'deposit'} -> 'amount=50000000&rate=3.5&type=deposit'
   * null·undefined·빈 문자열은 넣지 않습니다. 0 은 남깁니다.
   */
  Share.serialize = function (params) {
    if (!params) return '';
    var parts = [];
    for (var key in params) {
      if (!Object.prototype.hasOwnProperty.call(params, key)) continue;
      var v = params[key];
      if (v === null || v === undefined) continue;
      if (typeof v === 'number' && !isFinite(v)) continue;
      var s = String(v).trim();
      if (s === '') continue;
      parts.push(enc(key) + '=' + enc(s));
    }
    return parts.join('&');
  };

  /** '?amount=50000000&rate=3.5' -> {amount: '50000000', rate: '3.5'} */
  Share.parseQuery = function (search) {
    var out = {};
    var s = String(search == null ? '' : search);
    if (s.charAt(0) === '?') s = s.slice(1);
    var hash = s.indexOf('#');
    if (hash >= 0) s = s.slice(0, hash);
    if (!s) return out;
    var parts = s.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var eq = parts[i].indexOf('=');
      var k = eq < 0 ? parts[i] : parts[i].slice(0, eq);
      var v = eq < 0 ? '' : parts[i].slice(eq + 1);
      k = dec(k);
      v = dec(v);
      if (k) out[k] = v;
    }
    return out;
  };

  /**
   * 24차 '이어하기' 링크: ?s=<공유 조건 문자열>을 펼쳐 일반 파라미터와 합칩니다.
   * 예) ?s=mode%3Dannual%26amount%3D50000000 -> {mode:'annual', amount:'50000000'}
   * s 가 없으면 들어온 값을 그대로 돌려줍니다.
   */
  Share.expandQuery = function (params) {
    var out = {};
    var k;
    for (k in params) if (Object.prototype.hasOwnProperty.call(params, k)) out[k] = params[k];
    if (typeof out.s === 'string' && out.s) {
      var inner = Share.parseQuery(out.s.charAt(0) === '?' ? out.s : '?' + out.s);
      for (k in inner) if (Object.prototype.hasOwnProperty.call(inner, k)) out[k] = inner[k];
    }
    delete out.s;
    return out;
  };

  /** 기존 쿼리·해시를 걷어내고 새 조건을 붙인 URL */
  Share.buildURL = function (base, params) {
    var url = String(base == null ? '' : base);
    var hash = '';
    var hi = url.indexOf('#');
    if (hi >= 0) { hash = url.slice(hi); url = url.slice(0, hi); }
    var qi = url.indexOf('?');
    if (qi >= 0) url = url.slice(0, qi);
    var qs = Share.serialize(params);
    return url + (qs ? '?' + qs : '') + hash;
  };

  /**
   * 교차 추천 카드의 data-map="amount=amount,months=mon" 을 값 묶음에 적용
   * map 은 '대상파라미터=값출처' 쌍을 콤마나 & 로 이은 문자열입니다.
   */
  Share.mapParams = function (map, values) {
    var out = {};
    if (!map) return out;
    var pairs = String(map).split(/[&,]/);
    for (var i = 0; i < pairs.length; i++) {
      var pair = pairs[i].trim();
      if (!pair) continue;
      var eq = pair.indexOf('=');
      var target = eq < 0 ? pair : pair.slice(0, eq);
      var source = eq < 0 ? pair : pair.slice(eq + 1);
      target = target.trim();
      source = source.trim();
      if (!target) continue;
      if (!values) continue;
      if (source.charAt(0) === '~') {
        out[target] = source.slice(1);
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(values, source)) continue;
      var v = values[source];
      if (v === null || v === undefined) continue;
      var s = String(v).trim();
      if (s === '') continue;
      out[target] = s;
    }
    return out;
  };

  /* ---------- 페이지 주소 ---------- */
  Share.pageURL = function (page) {
    var loc = global.location || {};
    var origin = String(loc.origin || '');
    var path = String(loc.pathname || '');
    if (origin.indexOf('http') === 0 && path) return origin + path;
    var file = page || (currentKit && currentKit.page) || 'index.html';
    return LIVE_ORIGIN + '/' + String(file).replace(/^\//, '');
  };

  /* ---------- 클립보드 ---------- */
  /**
   * text 를 복사하고 done(ok) 을 부릅니다.
   * navigator.clipboard 를 못 쓰면 textarea + execCommand 로 한 번 더 시도합니다.
   */
  Share.copy = function (text, done) {
    var value = String(text == null ? '' : text);
    var cb = typeof done === 'function' ? done : function () {};
    var nav = global.navigator;

    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      try {
        var res = nav.clipboard.writeText(value);
        if (res && typeof res.then === 'function') {
          res.then(function () { cb(true); }, function () { fallback(); });
          return true;
        }
        cb(true);
        return true;
      } catch (e) {
        /* 아래 fallback 으로 */
      }
    }
    return fallback();

    function fallback() {
      var doc = global.document;
      if (doc && doc.body && typeof doc.createElement === 'function') {
        try {
          var area = doc.createElement('textarea');
          area.value = value;
          area.setAttribute('readonly', 'readonly');
          if (area.style) {
            area.style.position = 'fixed';
            area.style.top = '0';
            area.style.left = '-9999px';
            area.style.opacity = '0';
          }
          doc.body.appendChild(area);
          if (typeof area.select === 'function') area.select();
          var okCopy = false;
          if (typeof doc.execCommand === 'function') okCopy = !!doc.execCommand('copy');
          if (area.parentNode && area.parentNode.removeChild) area.parentNode.removeChild(area);
          cb(okCopy);
          return okCopy;
        } catch (e) {
          /* 무시하고 실패로 알립니다 */
        }
      }
      cb(false);
      return false;
    }
  };

  /* ---------- 날짜 ---------- */
  Share.koToday = function () {
    var d = new Date();
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 기준';
  };

  Share.stamp = function () {
    var d = new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return '' + d.getFullYear() + (m < 10 ? '0' : '') + m + (day < 10 ? '0' : '') + day;
  };

  /* ---------- 페이지 kit ---------- */
  Share.init = function (cfg) {
    if (!cfg || !cfg.page) return null;
    var doc = global.document;
    if (!doc || typeof doc.getElementById !== 'function') return null;

    var ids = cfg.ids || {};
    var kit = {
      page: cfg.page,
      ids: ids,
      context: cfg.context || function () { return {}; },
      apply: cfg.apply || function () { return false; },
      summary: cfg.summary || function () { return ''; },
      card: cfg.card || function () { return null; },
      values: cfg.values || function () { return {}; },
      filename: cfg.filename || function () {
        return 'moneylab-' + String(cfg.page || 'result').replace('.html', '') + '-' + Share.stamp() + '.png';
      },
      restored: false
    };
    KITS[kit.page] = kit;
    currentKit = kit;

    kit.statusEl = ids.status ? doc.getElementById(ids.status) : null;
    kit.urlEl = ids.url ? doc.getElementById(ids.url) : null;
    kit.textEl = null;

    kit.say = function (msg, bad) {
      var el = kit.statusEl;
      if (!el) return;
      el.hidden = !msg;
      el.textContent = msg || '';
      if (el.style) el.style.color = bad ? 'var(--warn, #b45309)' : '';
    };

    /* 1) 공유 링크·이어하기(?s=)로 들어왔으면 입력값 복원 */
    var rawQuery = Share.parseQuery(global.location && global.location.search);
    var viaResume = typeof rawQuery.s === 'string' && rawQuery.s !== '';
    var params = Share.expandQuery(rawQuery);
    if (Object.keys(params).length) {
      var applied = false;
      try { applied = kit.apply(params) === true; } catch (e) { applied = false; }
      kit.restored = applied;
      if (applied) kit.say(viaResume ? '마지막에 계산한 조건을 불러왔습니다. 이어서 계산해 보세요.' : '공유 링크의 조건을 불러왔습니다. 아래 결과가 그 조건으로 계산된 값입니다.');
      else kit.say('링크에 담긴 조건을 읽지 못해 기본값으로 계산했습니다.', true);
    }

    /* 2) 버튼 */
    var pngBtn = ids.png ? doc.getElementById(ids.png) : null;
    if (pngBtn) pngBtn.addEventListener('click', function () { Share.saveCard(kit); });

    var shareBtn = ids.share ? doc.getElementById(ids.share) : null;
    if (shareBtn) shareBtn.addEventListener('click', function () { Share.copyLink(kit); });

    var copyBtn = ids.copy ? doc.getElementById(ids.copy) : null;
    if (copyBtn) copyBtn.addEventListener('click', function () { Share.copySummary(kit); });

    var printBtn = doc.getElementById(ids.print || 'result-print');
    if (printBtn) printBtn.addEventListener('click', function () { Share.print(kit); });

    /* 20차: 인쇄·PDF 리포트를 미리 만들어 둡니다(화면에서는 숨김 · CLS 0).
       Ctrl+P·브라우저 PDF 저장도 같은 리포트 양식으로 나옵니다. */
    if (typeof global.setTimeout === 'function') {
      try {
        global.setTimeout(function () {
          try { Share.refreshReport(kit); } catch (e) { /* 무시 */ }
        }, 0);
      } catch (e2) { /* 무시 */ }
    }

    return kit;
  };

  Share.kit = function (page) {
    if (page) return KITS[page] || null;
    return currentKit;
  };

  /** 현재 입력값을 쿼리 파라미터로 (테스트·복원 확인용) */
  Share.readContext = function (page) {
    var kit = Share.kit(page);
    if (!kit) return null;
    try { return kit.context() || {}; }
    catch (e) { return null; }
  };

  Share.shareURL = function (kit) {
    var target = kit || currentKit;
    if (!target) return '';
    var params = {};
    try { params = target.context() || {}; } catch (e) { params = {}; }
    return Share.buildURL(Share.pageURL(target.page), params);
  };

  /* ---------- 결과 이미지 ---------- */
  Share.saveCard = function (kit) {
    var target = kit || currentKit;
    if (!target) return { ok: false, reason: 'kit' };
    var spec = null;
    try { spec = target.card(); } catch (e) { spec = null; }
    if (!spec) {
      target.say('금액과 조건을 입력하면 결과 카드를 만들 수 있습니다.', true);
      return { ok: false, reason: 'empty' };
    }
    if (!global.MoneyCard || typeof global.MoneyCard.saveCard !== 'function') {
      target.say('이미지 저장 기능을 불러오지 못했습니다. 페이지를 새로고침해 주세요.', true);
      return { ok: false, reason: 'module' };
    }
    var res = global.MoneyCard.saveCard(spec, target.filename());
    if (!res || !res.ok) {
      target.say('이 브라우저에서는 이미지 저장이 막혔습니다. 화면을 캡처해 주세요.', true);
      return res || { ok: false, reason: 'canvas' };
    }
    var doc = global.document;
    var img = target.ids.img ? doc.getElementById(target.ids.img) : null;
    var box = target.ids.preview ? doc.getElementById(target.ids.preview) : null;
    if (img && res.dataUrl) img.src = res.dataUrl;
    if (box) box.hidden = false;
    target.say('이미지를 저장했습니다 · ' + res.filename);
    return res;
  };

  /* ---------- 공유 링크 ---------- */
  function rememberURL(url) {
    var loc = global.location || {};
    if (String(loc.origin || '').indexOf('http') !== 0) return;
    if (!global.history || typeof global.history.replaceState !== 'function') return;
    try { global.history.replaceState(null, '', url); } catch (e) { /* 무시 */ }
  }

  Share.showURL = function (kit, show, url) {
    var el = kit.urlEl;
    if (!el) return;
    if (!show) { el.hidden = true; el.textContent = ''; return; }
    Share.showText(kit, false);
    el.hidden = false;
    el.textContent = url || Share.shareURL(kit);
    if (el.select && typeof el.focus === 'function') {
      try { el.focus(); el.select(); } catch (e) { /* 무시 */ }
    }
  };

  /**
   * 자동 복사가 막힌 환경에서 요약 문구를 화면에 그대로 펼쳐 보여 줍니다.
   * 전용 요소(ids.text)가 없으면 상태 문구 아래에 요소를 하나 만들어 씁니다.
   */
  function ensureTextEl(kit) {
    if (kit.textEl) return kit.textEl;
    var doc = global.document;
    if (kit.ids && kit.ids.text) {
      kit.textEl = doc.getElementById(kit.ids.text);
      if (kit.textEl) return kit.textEl;
    }
    if (!doc || typeof doc.createElement !== 'function' || !doc.body) return null;
    try {
      var el = doc.createElement('p');
      el.className = 'share-url share-text';
      el.id = 'result-share-text';
      el.setAttribute('role', 'textbox');
      el.setAttribute('aria-label', '복사할 결과 요약');
      el.hidden = true;
      var anchor = kit.urlEl || kit.statusEl;
      if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
        if (anchor.nextSibling) anchor.parentNode.insertBefore(el, anchor.nextSibling);
        else anchor.parentNode.appendChild(el);
      } else {
        doc.body.appendChild(el);
      }
      kit.textEl = el;
    } catch (e) {
      kit.textEl = null;
    }
    return kit.textEl;
  }

  Share.showText = function (kit, show, text) {
    if (!kit) return;
    var el = show ? ensureTextEl(kit) : kit.textEl;
    if (!el) return;
    if (!show) { el.hidden = true; el.textContent = ''; return; }
    if (kit.urlEl && !kit.urlEl.hidden) { kit.urlEl.hidden = true; kit.urlEl.textContent = ''; }
    el.hidden = false;
    el.textContent = text || '';
    if (typeof el.focus === 'function') {
      try { el.focus(); } catch (e) { /* 무시 */ }
    }
  };

  Share.copyLink = function (kit) {
    var target = kit || currentKit;
    if (!target) return '';
    var url = Share.shareURL(target);
    Share.copy(url, function (ok) {
      if (ok) {
        rememberURL(url);
        Share.showURL(target, false);
        Share.showText(target, false);
        target.say('조건이 담긴 링크를 복사했습니다. 주소창에 붙여 넣으면 같은 입력값으로 열립니다.');
      } else {
        Share.showURL(target, true, url);
        target.say('자동 복사가 막혔습니다. 아래 주소를 길게 눌러 복사하세요.', true);
      }
    });
    return url;
  };

  /* ---------- 결과 요약 텍스트 ---------- */
  Share.summaryText = function (kit) {
    var target = kit || currentKit;
    if (!target) return '';
    var body = '';
    try { body = String(target.summary() || ''); } catch (e) { body = ''; }
    if (!body) return '';
    var parts = [body];
    parts.push('계산 조건: ' + Share.shareURL(target));
    parts.push('세후지갑 · moneylab-kr.github.io');
    return parts.join('\n\n');
  };

  Share.copySummary = function (kit) {
    var target = kit || currentKit;
    if (!target) return '';
    var text = Share.summaryText(target);
    if (!text) {
      target.say('금액과 조건을 입력하면 결과 요약을 복사할 수 있습니다.', true);
      return '';
    }
    Share.copy(text, function (ok) {
      if (ok) {
        Share.showText(target, false);
        target.say('결과 요약을 복사했습니다. 메모·메신저에 그대로 붙여 넣으세요.');
      } else {
        Share.showText(target, true, text);
        target.say('자동 복사가 막혔습니다. 아래 요약을 길게 눌러 복사하세요.', true);
      }
    });
    return text;
  };

  /* ---------- 결과 인쇄 · PDF 저장 ---------- */
  var PRINT_SHEET_ID = 'print-sheet';

  function printRoot() {
    var doc = global.document;
    return (doc && doc.documentElement) ? doc.documentElement : null;
  }

  /** 인쇄 제목: 화면의 h1 → 없으면 문서 title 앞부분 */
  function printTitle() {
    var doc = global.document;
    if (doc && typeof doc.querySelector === 'function') {
      var h1 = doc.querySelector('.page-head h1');
      if (h1 && h1.textContent) return String(h1.textContent).replace(/\s+/g, ' ').trim();
    }
    var t = String((doc && doc.title) || '');
    var bar = t.indexOf('|');
    if (bar > 0) t = t.slice(0, bar);
    return t.replace(/\s+/g, ' ').trim();
  }

  /** 화면에 보이는 결과 카드들 — 인쇄 시 요약 시트에 그대로 복제합니다 */
  function visibleResultCards() {
    var doc = global.document;
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    var all = doc.querySelectorAll('.calc-result');
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.hidden) continue;
      if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) continue;
      out.push(el);
    }
    return out;
  }

  /** 복제 카드의 id 제거(문서에 같은 id가 둘로 남지 않게) */
  function stripIds(node) {
    if (!node) return;
    if (typeof node.removeAttribute === 'function') node.removeAttribute('id');
    var kids = node.children || [];
    for (var i = 0; i < kids.length; i++) stripIds(kids[i]);
    if (typeof node.querySelectorAll === 'function') {
      var withIds = node.querySelectorAll('[id]');
      for (var j = 0; j < withIds.length; j++) {
        if (typeof withIds[j].removeAttribute === 'function') withIds[j].removeAttribute('id');
      }
    }
  }

  /** 출력일 (YYYY년 M월 D일) */
  function koDate() {
    var d = new Date();
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  /** 인쇄 리포트에 적는 페이지 주소 — 로컬 미리보기(localhost·127.0.0.1)는 운영 주소로 바꿔 표기 */
  function reportURL(u) {
    return String(u == null ? '' : u).replace(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//i, LIVE_ORIGIN + '/');
  }

  /** 도구명: 계산기 제목(#calc-h) → 페이지 h1(— 앞부분) → 문서 title */
  function toolName() {
    var doc = global.document;
    if (doc && typeof doc.getElementById === 'function') {
      var ch = doc.getElementById('calc-h');
      if (ch && ch.textContent) return String(ch.textContent).replace(/\s+/g, ' ').trim();
    }
    var t = printTitle();
    var dash = t.indexOf('—');
    if (dash > 0) t = t.slice(0, dash).trim();
    return t;
  }

  function isShown(el) {
    if (!el) return false;
    if (el.hidden) return false;
    if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
    return true;
  }

  /** 결과 아래 세부 항목 카드(표 포함) 최대 2개 — 입력 폼·광고·추천·결과 도구 제외 */
  function visibleDetailCards() {
    var doc = global.document;
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    var results = doc.querySelectorAll('.calc-result');
    var anchor = null;
    for (var r = 0; r < results.length; r++) {
      if (isShown(results[r])) { anchor = results[r]; break; }
    }
    if (!anchor) return [];
    var sec = null;
    if (typeof anchor.closest === 'function') {
      try { sec = anchor.closest('section'); } catch (e) { sec = null; }
    }
    var scope = sec || doc;
    var cards = scope.querySelectorAll('.card');
    var out = [];
    for (var i = 0; i < cards.length && out.length < 2; i++) {
      var c = cards[i];
      if (c === anchor) continue;
      if (!isShown(c)) continue;
      if (c.classList && (c.classList.contains('calc-card') || c.classList.contains('result-tools') ||
          c.classList.contains('promo') || c.classList.contains('reco'))) continue;
      if (typeof c.querySelector !== 'function' || !c.querySelector('table')) continue;
      if (typeof c.closest === 'function') {
        try {
          if (c.closest('.promo, .reco, .result-tools, .calc-card__head')) continue;
          if (sec && c.closest('section') !== sec) continue;
        } catch (e2) { /* 무시 */ }
      }
      if (typeof c.contains === 'function' && c.contains(anchor)) continue;
      out.push(c);
    }
    return out;
  }

  /** 인쇄 전용 시트(화면에서는 CSS로 숨김)를 .main 안에 만듭니다 */
  function buildPrintSheet(kit, text) {
    var doc = global.document;
    if (!doc || !doc.body) return null;
    if (kit.printSheet && kit.printSheet.parentNode && typeof kit.printSheet.parentNode.removeChild === 'function') {
      try { kit.printSheet.parentNode.removeChild(kit.printSheet); } catch (e) { /* 무시 */ }
    }
    /* 인쇄 미리보기(print media)에서 beforeprint 로 다시 만들 때도 결과 카드·표를 찾을 수 있게
       측정 동안에만 리포트 전용 숨김 클래스를 잠시 벗겨 둡니다. */
    var rt0 = printRoot();
    if (rt0 && rt0.classList && rt0.classList.contains('has-report')) rt0.classList.remove('has-report');
    var sheet = doc.createElement('div');
    sheet.id = PRINT_SHEET_ID;
    sheet.className = 'print-sheet';
    if (typeof sheet.setAttribute === 'function') sheet.setAttribute('aria-hidden', 'true');

    function row(cls, content) {
      var p = doc.createElement('p');
      p.className = cls;
      if (content != null) p.textContent = content;
      sheet.appendChild(p);
      return p;
    }
    var url = Share.shareURL(kit);
    var shownURL = reportURL(url);
    var tool = toolName();
    var head = row('print-sheet__head', null);
    var label = doc.createElement('span');
    label.className = 'print-sheet__label';
    label.textContent = '세후지갑' + (tool ? ' · ' + tool : ' 계산기');
    var date = doc.createElement('span');
    date.className = 'print-sheet__date';
    date.textContent = '출력일 ' + koDate();
    head.appendChild(label);
    head.appendChild(date);
    var title = printTitle();
    if (title) row('print-sheet__title', title);
    if (shownURL) row('print-sheet__page-url', shownURL);

    var cards = visibleResultCards();
    for (var i = 0; i < cards.length; i++) {
      if (typeof cards[i].cloneNode !== 'function') continue;
      var clone = cards[i].cloneNode(true);
      stripIds(clone);
      if (clone.classList) clone.classList.add('print-sheet__card');
      sheet.appendChild(clone);
    }

    var details = visibleDetailCards();
    for (var d = 0; d < details.length; d++) {
      if (typeof details[d].cloneNode !== 'function') continue;
      var block = details[d].cloneNode(true);
      stripIds(block);
      if (block.classList) block.classList.add('print-sheet__block');
      sheet.appendChild(block);
    }

    row('print-sheet__label print-sheet__label--summary', '계산 요약');
    row('print-sheet__summary', text);
    row('print-sheet__url', '같은 조건으로 다시 열기: ' + shownURL);

    var foot = doc.createElement('div');
    foot.className = 'print-sheet__foot';
    var note = doc.createElement('p');
    note.className = 'print-sheet__note';
    note.textContent = '이 리포트는 입력값과 공개된 세율·제도를 바탕으로 한 참고용 추정치이며, 실제 세액·수익은 개인 상황과 제도 변경에 따라 달라질 수 있습니다.';
    var basis = doc.createElement('p');
    basis.className = 'print-sheet__basis';
    basis.textContent = '기준일 ' + koDate() + ' · 세후지갑(moneylab-kr.github.io) 금융 계산기';
    foot.appendChild(note);
    foot.appendChild(basis);
    sheet.appendChild(foot);

    var host = null;
    if (typeof doc.querySelector === 'function') host = doc.querySelector('.main');
    if (host && typeof host.appendChild === 'function') host.appendChild(sheet);
    else doc.body.appendChild(sheet);
    kit.printSheet = sheet;
    var rt = printRoot();
    if (rt && rt.classList) rt.classList.add('has-report');
    return sheet;
  }

  /** 현재 입력값 기준으로 인쇄용 리포트를 다시 만듭니다 (화면 깜빡임 없음) */
  Share.refreshReport = function (kit) {
    var target = kit || currentKit;
    if (!target || typeof target.summary !== 'function') return false;
    var text = '';
    try { text = String(target.summary() || ''); } catch (e) { text = ''; }
    if (!text) return false;
    buildPrintSheet(target, text);
    return true;
  };

  /** 인쇄용 화면을 준비만 합니다(window.print 는 부르지 않음). */
  Share.preparePrint = function (kit) {
    var target = kit || currentKit;
    if (!target) return { ok: false, reason: 'kit' };
    var text = '';
    try { text = String(target.summary() || ''); } catch (e) { text = ''; }
    if (!text) {
      target.say('금액과 조건을 입력하면 결과를 인쇄하거나 PDF로 저장할 수 있습니다.', true);
      return { ok: false, reason: 'empty' };
    }
    var sheet = buildPrintSheet(target, text);
    var root = printRoot();
    if (root && root.classList) root.classList.add('printing-result');
    return { ok: true, text: text, url: Share.shareURL(target), sheet: sheet };
  };

  /** 결과 인쇄 / PDF 저장: 인쇄 전용 요약을 준비하고 브라우저 인쇄 창을 엽니다 */
  Share.print = function (kit) {
    var target = kit || currentKit;
    var res = Share.preparePrint(target);
    if (!res.ok) return res;
    target.say('인쇄 창이 열리면 대상을 ‘PDF로 저장’으로 고르면 파일로 남길 수 있습니다.');
    if (typeof global.print === 'function') {
      try { global.print(); } catch (e) { /* 인쇄 창을 열지 못해도 준비 결과는 남깁니다 */ }
    }
    return res;
  };

  function endPrint() {
    var root = printRoot();
    if (root && root.classList) root.classList.remove('printing-result');
  }
  Share.endPrint = endPrint;

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('afterprint', endPrint);
    /* Ctrl+P·브라우저 PDF 저장도 최신 입력값으로 리포트를 다시 만들어 인쇄 */
    global.addEventListener('beforeprint', function () {
      try { Share.refreshReport(); } catch (e) { /* 무시 */ }
    });
  }

  /* ---------- 교차 추천 링크 ---------- */
  Share.syncReco = function (kit) {
    var target = kit || currentKit;
    if (!target) return 0;
    var doc = global.document;
    var box = target.ids.reco ? doc.getElementById(target.ids.reco) : null;
    if (!box || typeof box.querySelectorAll !== 'function') return 0;
    var links = box.querySelectorAll('[data-map]');
    if (!links || !links.length) return 0;
    var values = null;
    try { values = target.values() || {}; } catch (e) { values = {}; }
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var base = a.getAttribute('data-base');
      if (!base) {
        base = a.getAttribute('href') || '';
        a.setAttribute('data-base', base);
      }
      var mapped = Share.mapParams(a.getAttribute('data-map'), values);
      a.setAttribute('href', Share.buildURL(base, mapped));
    }
    return links.length;
  };

  global.MoneyShare = Share;
})(typeof globalThis !== 'undefined' ? globalThis : this);
