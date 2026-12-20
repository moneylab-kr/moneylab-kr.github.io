/* =========================================================
   머니랩 계산기 — 조건 공유 링크 · 결과 요약 복사 · 교차 추천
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

    /* 1) 공유 링크로 들어왔으면 입력값 복원 */
    var params = Share.parseQuery(global.location && global.location.search);
    if (Object.keys(params).length) {
      var applied = false;
      try { applied = kit.apply(params) === true; } catch (e) { applied = false; }
      kit.restored = applied;
      if (applied) kit.say('공유 링크의 조건을 불러왔습니다. 아래 결과가 그 조건으로 계산된 값입니다.');
      else kit.say('링크에 담긴 조건을 읽지 못해 기본값으로 계산했습니다.', true);
    }

    /* 2) 버튼 */
    var pngBtn = ids.png ? doc.getElementById(ids.png) : null;
    if (pngBtn) pngBtn.addEventListener('click', function () { Share.saveCard(kit); });

    var shareBtn = ids.share ? doc.getElementById(ids.share) : null;
    if (shareBtn) shareBtn.addEventListener('click', function () { Share.copyLink(kit); });

    var copyBtn = ids.copy ? doc.getElementById(ids.copy) : null;
    if (copyBtn) copyBtn.addEventListener('click', function () { Share.copySummary(kit); });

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
    parts.push('머니랩 · moneylab-kr.github.io');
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
