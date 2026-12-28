/* =========================================================
   세후지갑 계산기 — 화면 공통 유틸 (숫자 포맷·입력 바인딩·차트)
   DOM을 직접 다루되, 계산은 calc-core.js 에서만 합니다.
   ========================================================= */
(function (global) {
  'use strict';

  var UI = {};

  /* ---------- 숫자 포맷 ---------- */
  function round(n) {
    if (!isFinite(n)) return 0;
    return Math.round(n);
  }

  /** 1234567 -> "1,234,567" */
  UI.won = function (n) {
    var v = round(n);
    var neg = v < 0;
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  };

  /** 1234567 -> "123만 4,567원" / 123456789 -> "1억 2,345만 원" */
  UI.shortWon = function (n, withWon) {
    var v = round(n);
    var neg = v < 0;
    var a = Math.abs(v);
    var out;
    if (a >= 100000000) {
      var eok = Math.floor(a / 100000000);
      var man = Math.floor((a % 100000000) / 10000);
      out = man > 0 ? eok + '억 ' + UI.won(man) + '만' : eok + '억';
    } else if (a >= 10000) {
      var m = Math.floor(a / 10000);
      var rest = a % 10000;
      out = rest > 0 ? UI.won(m) + '만 ' + UI.won(rest) : UI.won(m) + '만';
    } else {
      out = UI.won(a);
    }
    return (neg ? '-' : '') + out + (withWon === false ? '' : (/[0-9]$/.test(out) ? '원' : ' 원'));
  };

  /** 0.154 -> "15.4%" */
  UI.pct = function (n, digits) {
    var d = typeof digits === 'number' ? digits : 1;
    if (!isFinite(n)) return '-';
    var v = Math.round(n * Math.pow(10, d)) / Math.pow(10, d);
    return v + '%';
  };

  /** 문자열 -> 숫자 (콤마·원·공백 무시, 음수 허용) */
  UI.parse = function (s) {
    if (typeof s === 'number') return isFinite(s) ? s : 0;
    var cleaned = String(s == null ? '' : s).replace(/[^0-9.\-]/g, '');
    var n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  };

  /* ---------- 입력 요소 ---------- */
  /** 숫자 입력창에 콤마를 자동으로 넣고 커서 위치를 유지 */
  UI.bindNumberInput = function (el, onChange) {
    if (!el) return;
    var format = function () {
      var raw = String(el.value || '');
      var caret = typeof el.selectionStart === 'number' ? el.selectionStart : null;
      var digitsBefore = 0;
      if (caret !== null) {
        for (var i = 0; i < caret && i < raw.length; i++) {
          if (/[0-9]/.test(raw.charAt(i))) digitsBefore++;
        }
      }
      var neg = raw.indexOf('-') === 0;
      var digits = raw.replace(/[^0-9]/g, '').slice(0, 12);
      var formatted = digits ? UI.won(parseInt(digits, 10)) : '';
      if (neg && formatted) formatted = '-' + formatted;
      if (formatted !== raw) {
        el.value = formatted;
        if (caret !== null && typeof el.setSelectionRange === 'function') {
          var pos = 0, seen = 0;
          if (neg) pos = formatted.indexOf('-') === 0 ? 1 : 0;
          while (pos < formatted.length && seen < digitsBefore) {
            if (/[0-9]/.test(formatted.charAt(pos))) seen++;
            pos++;
          }
          el.setSelectionRange(pos, pos);
        }
      }
    };
    el.addEventListener('input', function () {
      format();
      if (typeof onChange === 'function') onChange();
    });
    el.addEventListener('blur', format);
  };

  /** 소수 입력창(금리·배당률 등): 숫자와 소수점 하나만 허용, 소수 둘째 자리까지 */
  UI.bindDecimalInput = function (el, onChange) {
    if (!el) return;
    var format = function () {
      var raw = String(el.value || '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
      var parts = raw.split('.');
      var intPart = parts[0].slice(0, 4);
      var decPart = parts.length > 1 ? '.' + parts.slice(1).join('').slice(0, 2) : '';
      var next = intPart + decPart;
      if (next.charAt(0) === '.' && parts[0] === '') next = '0' + next;
      if (next !== el.value) el.value = next;
    };
    el.addEventListener('input', function () {
      format();
      if (typeof onChange === 'function') onChange();
    });
    el.addEventListener('blur', format);
  };

  /** 빠른 선택 버튼 (data-set="입력id" data-value="10000000") */
  UI.bindChips = function (formEl, onChange) {
    if (!formEl) return;
    formEl.addEventListener('click', function (e) {
      var t = e.target;
      var target = null;
      var value = null;
      while (t && t !== formEl) {
        if (t.getAttribute) {
          var ds = t.getAttribute('data-set');
          if (ds) {
            target = ds;
            value = t.getAttribute('data-value');
            break;
          }
        }
        t = t.parentNode;
      }
      if (!target) return;
      var input = global.document.getElementById(target);
      if (!input) return;
      var raw = value == null ? '' : String(value);
      // 소수 입력창(금리·배당률)은 반올림하지 않고 그대로 — 4.5% 칩이 5%로 바뀌지 않도록
      var isDecimal = input.getAttribute && input.getAttribute('inputmode') === 'decimal';
      input.value = isDecimal ? raw : UI.won(UI.parse(raw));
      if (typeof onChange === 'function') onChange();
    });
  };

  /** 값 -> 표시 (NaN/빈값 안전) */
  UI.text = function (id, value) {
    var el = global.document.getElementById(id);
    if (el) el.textContent = value == null ? '' : String(value);
  };

  UI.html = function (id, value) {
    var el = global.document.getElementById(id);
    if (el) el.innerHTML = value == null ? '' : String(value);
  };

  UI.show = function (id, visible) {
    var el = global.document.getElementById(id);
    if (el) el.hidden = !visible;
  };

  UI.toggleClass = function (id, cls, on) {
    var el = global.document.getElementById(id);
    if (!el || !el.classList) return;
    if (on) el.classList.add(cls);
    else el.classList.remove(cls);
  };

  UI.escape = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  /* ---------- 차트 ---------- */
  function niceMax(v) {
    if (v <= 0) return 100;
    var exp = Math.floor(Math.log(v) / Math.LN10);
    var base = Math.pow(10, exp);
    var f = v / base;
    var nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * base;
  }

  /**
   * 연도별 누적 막대 차트 (원금 + 세후 배당 누적)
   * @param {string} containerId
   * @param {Array} rows [{year, invested, dividendNetCum}]
   * @param {Object} opts {investedColor, dividendColor}
   */
  UI.stackedBarChart = function (containerId, rows, opts) {
    var el = global.document.getElementById(containerId);
    if (!el) return;
    opts = opts || {};

    if (!rows || !rows.length) {
      el.innerHTML = '<p class="result-note">표시할 데이터가 없습니다.</p>';
      return;
    }

    var W = 760, H = 340;
    var pad = { top: 22, right: 16, bottom: 40, left: 86 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;

    var totals = [];
    var max = 0;
    for (var i = 0; i < rows.length; i++) {
      var t = (rows[i].invested || 0) + (rows[i].dividendNetCum || 0);
      totals.push(t);
      if (t > max) max = t;
    }
    var yMax = niceMax(max || 1);

    var n = rows.length;
    var slot = plotW / n;
    var barW = Math.max(4, Math.min(slot * 0.62, 46));

    var cInv = opts.investedColor || '#0f766e';
    var cDiv = opts.dividendColor || '#e0a020';

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="연도별 누적 투입 원금과 세후 배당금 차트" preserveAspectRatio="xMidYMid meet">');

    // 가로 격자 + y축 라벨
    for (var g = 0; g <= 4; g++) {
      var val = yMax * (4 - g) / 4;
      var y = pad.top + plotH * g / 4;
      svg.push('<line x1="' + pad.left + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + y.toFixed(1) + '" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"' + (g === 4 ? '' : ' stroke-dasharray="3 4"') + '/>');
      svg.push('<text x="' + (pad.left - 10) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(UI.shortWon(val, false)) + '</text>');
    }

    // 막대
    var labelEvery = Math.max(1, Math.ceil(n / 9));
    for (var k = 0; k < n; k++) {
      var row = rows[k];
      var cx = pad.left + slot * k + slot / 2;
      var x = cx - barW / 2;
      var inv = row.invested || 0;
      var div = row.dividendNetCum || 0;
      var total = inv + div;

      var hInv = yMax > 0 ? (inv / yMax) * plotH : 0;
      var hDiv = yMax > 0 ? (div / yMax) * plotH : 0;

      var yBase = pad.top + plotH;
      svg.push('<rect x="' + x.toFixed(1) + '" y="' + (yBase - hInv).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, hInv).toFixed(1) + '" fill="' + cInv + '" rx="2"><title>' + row.year + '년차 원금 ' + UI.escape(UI.shortWon(inv)) + '</title></rect>');
      if (hDiv > 0.4) {
        svg.push('<rect x="' + x.toFixed(1) + '" y="' + (yBase - hInv - hDiv).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, hDiv).toFixed(1) + '" fill="' + cDiv + '" rx="2"><title>' + row.year + '년차 누적 세후 배당 ' + UI.escape(UI.shortWon(div)) + '</title></rect>');
      }

      // 마지막 막대 위 총액 표시
      if (k === n - 1) {
        svg.push('<text x="' + cx.toFixed(1) + '" y="' + (yBase - hInv - hDiv - 7).toFixed(1) + '" text-anchor="middle" font-size="11.5" font-weight="700" fill="currentColor">' + UI.escape(UI.shortWon(total, false)) + '</text>');
      }

      if (k % labelEvery === 0 || k === n - 1) {
        svg.push('<text x="' + cx.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.62">' + row.year + '년</text>');
      }
    }

    svg.push('</svg>');
    el.innerHTML = svg.join('');
  };

  global.UI = UI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
