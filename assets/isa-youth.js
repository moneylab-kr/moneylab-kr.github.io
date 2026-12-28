/* =========================================================
   ISA 중개형 · 청년도약계좌 · 청년미래적금 · 청년내일저축계좌 만기 비교 (isa-youth.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.isaYouthCalc 하나로만 합니다.
   입력값 → 상품별 만기 원금·세전 수익·세금·정부기여금·최종 실수령액·실질 연환산 수익률,
   비교표·순위, 결과 카드·공유.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function raw(id) { var el = $(id); return el ? String(el.value == null ? '' : el.value).trim() : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastInput = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    var g = raw('iy-general-rate');
    return {
      monthly: val('iy-monthly'),
      years: selected('iy-years'),
      ratePct: val('iy-rate'),
      generalRatePct: g === '' ? '' : UI.parse(g),
      product: selected('iy-product'),
      leapIncome: selected('iy-leap-income')
    };
  }

  function contextParams() {
    return {
      monthly: String(val('iy-monthly')),
      years: selected('iy-years'),
      rate: String(val('iy-rate')),
      product: selected('iy-product'),
      leap: selected('iy-leap-income'),
      grate: String(val('iy-general-rate'))
    };
  }

  var PRODUCT_KEYS = ['isa-general', 'isa-seomin', 'leap', 'future-general', 'future-preferred', 'tomorrow'];
  var LEAP_KEYS = ['b1', 'b2', 'b3', 'b4', 'b5'];

  function applyParams(q) {
    var applied = false;
    if (q.monthly != null && q.monthly !== '') { var v = UI.parse(q.monthly); if (v >= 0) { $('iy-monthly').value = UI.won(v); applied = true; } }
    if (q.years === '3' || q.years === '5') { $('iy-years').value = q.years; applied = true; }
    if (q.rate != null && q.rate !== '') { var v2 = UI.parse(q.rate); if (v2 >= 0 && v2 <= 20) { $('iy-rate').value = String(v2); applied = true; } }
    if (q.grate != null && q.grate !== '') { var v3 = UI.parse(q.grate); if (v3 >= 0 && v3 <= 20) { $('iy-general-rate').value = String(v3); applied = true; } }
    if (q.product != null && PRODUCT_KEYS.indexOf(String(q.product)) >= 0) { $('iy-product').value = String(q.product); applied = true; }
    if (q.leap != null && LEAP_KEYS.indexOf(String(q.leap)) >= 0) { $('iy-leap-income').value = String(q.leap); applied = true; }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.monthly = String(last.monthly);
      out.rate = String(lastInput.ratePct);
      out.years = String(last.years);
      out.hmonths = String(last.years * 12);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 2 : d); }
  function signedWon(n) { return (n < 0 ? '-' : '+') + UI.won(Math.abs(n)) + '원'; }

  function listWarnings(id, warnings) {
    var box = $(id);
    if (!box) return;
    if (warnings && warnings.length) {
      box.hidden = false;
      box.innerHTML = warnings.map(function (w) { return '<p style="margin:0 0 4px">· ' + UI.escape(w) + '</p>'; }).join('');
    } else {
      box.hidden = true;
      box.innerHTML = '';
    }
  }

  function setBadge(r) {
    var el = $('out-iy-badge');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      el.classList.remove('badge--isa');
      if (r.valid) el.classList.add(r.rank === 1 ? 'badge--safe' : 'badge--isa');
    }
    if (!r.valid) el.textContent = '—';
    else if (r.rank === 1) el.textContent = '1위 · ' + r.best.shortLabel;
    else el.textContent = r.rank + '위 · 1위 ' + r.best.shortLabel;
  }

  function selectedNote(r) {
    var s = r.selected;
    var parts = [];
    if (s.type === 'isa') {
      var nonTaxable = s.isaType === 'seomin' ? 4000000 : 2000000;
      var excess = Math.max(0, s.interest - nonTaxable);
      parts.push('ISA 중개형 ' + (s.isaType === 'seomin' ? '서민·농어민형' : '일반형') + ': 비과세 한도 ' + wonText(nonTaxable) +
        ', 세전 수익 ' + wonText(s.interest) + ' 중 한도 초과분 ' + wonText(excess) + '에 9.9% 분리과세 → 세금 ' + wonText(s.tax) + '.');
      parts.push('의무가입 3년, 연 2,000만·총 1억 원 납입한도입니다. 만기 후 60일 안에 연금계좌로 옮기면 전환금액의 10%(최대 300만 원)를 추가 세액공제 받을 수 있습니다.');
      if (s.isaType === 'seomin') parts.push('서민형·농어민형은 직전 연도 총급여 5,000만 원(종합소득 3,800만 원) 이하 등 요건을 충족해야 비과세 한도 400만 원이 적용됩니다.');
    } else if (s.type === 'leap') {
      parts.push('청년도약계좌: ' + r.leapTierLabel + '. 월 정부기여금 ' + wonText(r.leapMonthlyContribution) +
        ' × ' + s.months + '개월' + (r.years === 3 ? ' × 60%(3년 이상 유지 후 중도해지)' : '') + ' + 기여금 이자 = ' + wonText(s.gov) + '.');
      parts.push('이자 소득은 전액 비과세입니다. 신규 가입은 2025년 12월 31일 종료되어 기존 가입자 만기 계산용입니다.');
    } else if (s.type === 'future') {
      parts.push('청년미래적금 ' + (s.futureType === 'preferred' ? '우대형(12%)' : '일반형(6%)') + ': 월 납입 ' + wonText(s.monthly) + ' × ' +
        (s.futureType === 'preferred' ? '12%' : '6%') + ' = 월 기여금 ' + wonText(s.contribMonthly) + ' × 36개월 + 기여금 이자 = ' + wonText(s.gov) + '.');
      parts.push('납입금과 기여금의 이자 소득은 비과세입니다. 우대형은 중소기업 재직자·신규 취업자·소상공인 등 요건을 충족해야 합니다.');
    } else if (s.type === 'tomorrow') {
      parts.push('청년내일저축계좌: 본인 저축 ' + wonText(s.monthly) + ' × 36개월 + 정부 근로소득장려금 월 30만 원 × 36개월 = ' + wonText(s.gov) + '.');
      parts.push('이자 ' + wonText(s.interest) + '는 본인 저축액에만 붙고 일반과세 15.4% → 세금 ' + wonText(s.tax) + '. 비과세종합저축에 가입하면 이자 비과세가 가능합니다.');
      parts.push('기준 중위소득 50% 이하 가구의 만 15~39세 청년이 대상이며, 만기 지급은 근로활동 유지·자립역량교육 10시간·자금사용계획서 제출 요건을 충족해야 합니다.');
    } else {
      parts.push('일반 과세 예적금: 연 ' + pctText(r.generalRatePct, 2) + ' 단리로 세전 이자 ' + wonText(s.interest) +
        ', 이자 소득세 14% + 지방소득세 1.4% = 15.4% → 세금 ' + wonText(s.tax) + '.');
    }
    parts.push('실질 연환산 수익률은 (최종 수령액 − 본인 납입 원금) ÷ 평균 잔액 ÷ ' + s.years + '년으로 계산했습니다. 평균 잔액은 월 납입액 × (' + s.months + ' + 1) ÷ 2 = ' + wonText(s.avgPrincipal) + '입니다.');
    return parts.join(' ');
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var s = r.selected;
    var cond = '월 ' + wonText(r.monthly) + ' · ' + r.years + '년 · 연 ' + pctText(r.ratePct, 2) +
      ' · 가입 유형 ' + s.shortLabel + ' · 도약 소득구간 ' + r.leapTier;

    lastSummary =
      '[세후지갑 ISA·청년저축 만기 비교]\n' +
      '조건: ' + cond + '\n' +
      '· ' + s.shortLabel + ' 만기 실수령액: ' + wonText(s.net) + ' (실질 연 ' + pctText(s.annualizedPct, 2) + ')\n' +
      '· 만기 원금 ' + wonText(s.principal) + ' · 세전 수익 ' + wonText(s.interest) + ' · 세금 ' + wonText(s.tax) + ' · 정부기여금 ' + wonText(s.gov) + '\n' +
      '· 일반 과세 예적금 대비: ' + signedWon(r.diffVsGeneral) + '\n' +
      '· 제도 혜택 상품 순위: ' + r.rank + '위 / ' + r.ranked.length + '개 (1위 ' + r.best.shortLabel + ' ' + wonText(r.best.net) + ')';

    lastCard = {
      title: 'ISA·청년저축 만기 비교',
      subtitle: cond,
      headline: {
        label: s.label + ' 만기 실수령액',
        value: wonText(s.net),
        sub: '실질 연 ' + pctText(s.annualizedPct, 2) + ' · 일반 과세 예적금 대비 ' + signedWon(r.diffVsGeneral)
      },
      rows: [
        { label: '만기 원금 (내 납입액)', value: wonText(s.principal) },
        { label: '세전 수익 (이자·수익)', value: wonText(s.interest) },
        { label: '세금 (' + s.taxNote + ')', value: wonText(s.tax) },
        { label: '정부기여금', value: wonText(s.gov) },
        { label: '최종 실수령액', value: wonText(s.net) },
        { label: '실질 연환산 수익률', value: pctText(s.annualizedPct, 2) },
        { label: '일반 과세 예적금 대비', value: signedWon(r.diffVsGeneral) }
      ],
      notes: [
        '매월 초 같은 금액을 납입하고 단리로 계산한 참고값입니다. ISA는 비과세 한도 초과 수익에 9.9% 분리과세, 청년도약·청년미래는 이자 소득 비과세, 청년내일저축은 이자 15.4% 과세로 계산했습니다.',
        '청년도약계좌 신규 가입은 2025년 12월 31일 종료되었고, 청년미래·내일저축은 3년 만기 상품이라 5년을 골라도 3년 만기 기준으로 표시합니다. 실제 금리·기여금은 취급 기관과 소득 심사에 따라 달라집니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function compareRowHtml(row, selectedKey) {
    var cls = row.key === selectedKey ? ' class="is-highlight"' : '';
    return '<tr' + cls + '><td>' + UI.escape(row.shortLabel) + '</td><td>' + UI.escape(row.termNote) +
      '</td><td>' + UI.escape(wonText(row.principal)) + '</td><td>' + UI.escape(wonText(row.interest)) +
      '</td><td>' + UI.escape(wonText(row.tax)) + (row.tax === 0 ? ' <span style="color:var(--muted,#6b7280)">(' + UI.escape(row.taxNote) + ')</span>' : '') +
      '</td><td>' + UI.escape(wonText(row.gov)) + '</td><td><strong>' + UI.escape(wonText(row.net)) +
      '</strong></td><td><strong>' + UI.escape(pctText(row.annualizedPct, 2)) + '</strong></td></tr>';
  }

  function render() {
    var input = readInput();
    var r = Calc.isaYouthCalc(input);
    last = r;
    lastInput = input;

    setBadge(r);

    if (!r.valid) {
      UI.text('out-iy-label', '만기 실수령액');
      UI.text('out-iy-total', '—');
      UI.text('out-iy-total-sub', '월 납입액을 입력하면 상품별 만기 수령액과 실질 연환산 수익률을 비교합니다.');
      ['out-iy-principal', 'out-iy-interest', 'out-iy-tax', 'out-iy-gov', 'out-iy-annual', 'out-iy-vs-general'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('iy-compare-body', '');
      UI.html('iy-rank-body', '');
      UI.text('iy-note', '월 납입액과 기간, 예상 연 수익률을 넣으면 ISA·청년도약·청년미래·청년내일저축·일반 예적금의 만기 수령액을 나란히 비교합니다.');
      listWarnings('iy-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    var s = r.selected;
    UI.text('out-iy-label', s.label + ' 만기 실수령액');
    UI.text('out-iy-total', wonText(s.net));
    UI.text('out-iy-total-sub',
      '원금 ' + wonText(s.principal) + ' + 세전 수익 ' + wonText(s.interest) + ' − 세금 ' + wonText(s.tax) +
      ' + 정부기여금 ' + wonText(s.gov) + ' · 실질 연 ' + pctText(s.annualizedPct, 2));
    UI.text('out-iy-principal', wonText(s.principal));
    UI.text('out-iy-interest', wonText(s.interest));
    UI.text('out-iy-tax', wonText(s.tax));
    UI.text('out-iy-gov', wonText(s.gov));
    UI.text('out-iy-annual', pctText(s.annualizedPct, 2));
    UI.text('out-iy-vs-general', signedWon(r.diffVsGeneral));

    UI.html('iy-compare-body', r.rows.map(function (row) { return compareRowHtml(row, r.selected.key); }).join(''));

    var rankHtml = r.ranked.map(function (row, i) {
      var mark = row.key === r.selected.key ? ' ← 내 가입 유형' : '';
      return '<li><strong>' + (i + 1) + '위 ' + UI.escape(row.shortLabel) + '</strong> — ' + UI.escape(wonText(row.net)) +
        ' (실질 연 ' + UI.escape(pctText(row.annualizedPct, 2)) + ')' + UI.escape(mark) + '</li>';
    }).join('');
    UI.html('iy-rank-body', rankHtml);

    UI.text('iy-note', selectedNote(r));
    listWarnings('iy-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('iy-form')) return;

    ['iy-monthly'].forEach(function (id) { UI.bindNumberInput($(id), render); });
    ['iy-rate', 'iy-general-rate'].forEach(function (id) { UI.bindDecimalInput($(id), render); });
    var form = $('iy-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['iy-years', 'iy-product', 'iy-leap-income'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'isa-youth.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-isa-youth-' + SHARE.stamp() + '.png'; },
        ids: {
          png: 'result-save-png',
          share: 'result-share-link',
          copy: 'result-copy-text',
          status: 'result-status',
          url: 'result-share-url',
          preview: 'result-card-preview',
          img: 'result-card-img',
          reco: 'reco-list'
        }
      });
    }

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
