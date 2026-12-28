/* =========================================================
   대출 이자·상환 방식 비교 계산기 페이지 로직
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  var CHART_COLORS = {
    equalPayment: '#0d9488',
    equalPrincipal: '#2563eb',
    interestOnly: '#f0a020'
  };

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastSummary = '';
  var lastCard = null;
  var lastResult = null;
  var lastPlan = null;

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      amount: val('loan-amount'),
      rate: val('loan-rate'),
      term: val('loan-term'),
      unit: termUnit(),
      method: currentMethod()
    };
  }

  function applyParams(q) {
    var applied = false;
    var amount = UI.parse(q.amount);
    if (q.amount != null && amount > 0 && $('loan-amount')) {
      $('loan-amount').value = UI.won(amount);
      applied = true;
    }
    var rate = UI.parse(q.rate);
    if (q.rate != null && rate >= 0 && $('loan-rate')) {
      $('loan-rate').value = String(rate);
      applied = true;
    }
    var unit = (q.unit === 'month' || q.unit === 'year') ? q.unit : '';
    if (unit) {
      var unitRadio = $(unit === 'month' ? 'term-month' : 'term-year');
      if (unitRadio) unitRadio.checked = true;
      currentUnit = unit;
      applied = true;
    }
    var term = UI.parse(q.term);
    if (q.term != null && term > 0 && $('loan-term')) {
      $('loan-term').value = String(term);
      applied = true;
    }
    var methodMap = {
      equalPayment: 'method-equal-payment',
      equalPrincipal: 'method-equal-principal',
      interestOnly: 'method-interest-only'
    };
    if (q.method && methodMap[q.method]) {
      var methodRadio = $(methodMap[q.method]);
      if (methodRadio) methodRadio.checked = true;
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    var principal = val('loan-amount');
    var rate = val('loan-rate');
    if (principal > 0) out.amount = principal;
    if (rate > 0) out.rate = rate;
    if (lastPlan) {
      var monthly = lastPlan.fixedPayment || lastPlan.firstPayment || 0;
      if (monthly > 0) out.monthly = Math.round(monthly);
    }
    return out;
  }

  /* ---------- 입력 상태 ---------- */
  var currentUnit = 'year';

  function termUnit() {
    return checked('term-month') ? 'month' : 'year';
  }

  function currentMethod() {
    if (checked('method-equal-principal')) return 'equalPrincipal';
    if (checked('method-interest-only')) return 'interestOnly';
    return 'equalPayment';
  }

  function monthsNow() {
    return Calc.loanTermMonths(val('loan-term'), termUnit());
  }

  /** 기간 단위를 바꿀 때 값도 같은 기간으로 환산 (30년 ↔ 360개월) */
  function syncUnit(unit) {
    var input = $('loan-term');
    if (!input) return;
    var months = Calc.loanTermMonths(UI.parse(input.value), currentUnit);
    if (unit === 'year') {
      var years = Math.round(months / 12 * 10) / 10;
      input.value = String(years);
    } else {
      input.value = String(months);
    }
    currentUnit = unit;
  }

  /* ---------- 잔액 추이 차트 ---------- */
  function renderChart(containerId, result) {
    var el = $(containerId);
    if (!el) return;
    if (!result || !result.valid || !result.months) {
      el.innerHTML = '<p class="result-note">대출 원금과 기간을 입력하면 세 방식의 남은 원금 추이가 그려집니다.</p>';
      return;
    }

    var W = 760, H = 320;
    var pad = { top: 18, right: 14, bottom: 40, left: 84 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;
    var principal = result.principal;
    var months = result.months;

    function xAt(m) { return pad.left + (m / months) * plotW; }
    function yAt(v) { return pad.top + plotH - (principal > 0 ? (v / principal) * plotH : 0); }

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="상환 방식별 남은 원금 추이" preserveAspectRatio="xMidYMid meet">');

    // y축 눈금 (잔액)
    for (var g = 0; g <= 4; g++) {
      var value = principal * (4 - g) / 4;
      var y = pad.top + plotH * g / 4;
      svg.push('<line x1="' + pad.left + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + y.toFixed(1) +
        '" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"' + (g === 4 ? '' : ' stroke-dasharray="3 4"') + '/>');
      svg.push('<text x="' + (pad.left - 10) + '" y="' + (y + 4).toFixed(1) +
        '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(UI.shortWon(value, false)) + '</text>');
    }

    // x축 눈금 (년)
    var years = result.years;
    var yearStep = Math.max(1, Math.ceil(years / 6));
    for (var yr = 0; yr <= years; yr += yearStep) {
      var x = xAt(Math.min(months, yr * 12));
      svg.push('<line x1="' + x.toFixed(1) + '" y1="' + pad.top + '" x2="' + x.toFixed(1) + '" y2="' + (pad.top + plotH) +
        '" stroke="currentColor" stroke-opacity="0.08" stroke-width="1"/>');
      svg.push('<text x="' + x.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.62">' +
        (yr === 0 ? '0' : yr + '년') + '</text>');
    }

    // 세 방식의 잔액 선
    var step = Math.max(1, Math.ceil(months / 180));
    var keys = ['equalPayment', 'equalPrincipal', 'interestOnly'];
    for (var k = 0; k < keys.length; k++) {
      var plan = result.plans[keys[k]];
      var pts = [[xAt(0), yAt(plan.principal)]];
      for (var m = step; m < months; m += step) {
        pts.push([xAt(m), yAt(plan.rows[m - 1].balance)]);
      }
      pts.push([xAt(months), yAt(plan.rows[months - 1].balance)]);
      var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (var p = 1; p < pts.length; p++) {
        d += ' L' + pts[p][0].toFixed(1) + ' ' + pts[p][1].toFixed(1);
      }
      svg.push('<path d="' + d + '" fill="none" stroke="' + CHART_COLORS[keys[k]] +
        '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><title>' +
        UI.escape(plan.methodLabel + ' 잔액 추이') + '</title></path>');
    }

    svg.push('</svg>');
    el.innerHTML = svg.join('');
  }

  /* ---------- 화면 렌더 ---------- */
  function render() {
    var unit = termUnit();
    var months = monthsNow();
    var input = {
      principal: val('loan-amount'),
      ratePct: val('loan-rate'),
      months: months
    };

    var r = Calc.compareLoan(input);
    var key = currentMethod();
    var plan = r.plans[key];
    lastResult = r;
    lastPlan = r.valid ? plan : null;
    var pct = function (n, d) { return UI.pct(n, d); };

    UI.text('term-unit-label', unit === 'year' ? '년' : '개월');

    /* 히어로: 선택한 방식의 월 상환금 */
    if (!r.valid) {
      UI.text('out-monthly', '—');
      UI.text('out-monthly-sub', '대출 원금을 입력하면 세 가지 방식의 상환액을 한 번에 비교합니다.');
    } else if (key === 'equalPayment') {
      UI.text('out-monthly', UI.won(plan.fixedPayment) + '원');
      UI.text('out-monthly-sub',
        '매월 같은 금액 · 총 ' + r.months + '회 · 마지막 회차는 ' + UI.won(plan.lastPayment) + '원');
    } else if (key === 'equalPrincipal') {
      UI.text('out-monthly', UI.won(plan.firstPayment) + '원');
      UI.text('out-monthly-sub',
        '첫 달 기준 · 마지막 달 ' + UI.won(plan.lastPayment) + '원 · 월 평균 ' + UI.won(plan.avgPayment) + '원');
    } else {
      var monthlyInterest = plan.rows.length ? plan.rows[0].interest : 0;
      UI.text('out-monthly', UI.won(monthlyInterest) + '원');
      UI.text('out-monthly-sub',
        '매월 이자만 · 만기(' + r.months + '개월)에 원금 ' + UI.won(plan.principal) + '원을 한 번에 갚습니다');
    }

    /* 요약 지표 */
    UI.text('out-interest', UI.won(plan.totalInterest) + '원');
    UI.text('out-total', UI.won(plan.totalPayment) + '원');
    UI.text('out-ratio', pct(plan.interestRatioPct, 1));
    UI.text('out-avg', UI.won(plan.avgPayment) + '원');

    /* 선택 방식 안내 */
    UI.text('out-method-label', plan.methodLabel + ' 기준');
    UI.text('out-method-desc', plan.methodDesc);

    /* 세 방식 비교 표 */
    var cheapest = r.cheapest;
    var rows = Calc.LOAN_METHOD_KEYS.map(function (mk) {
      var p = r.plans[mk];
      var monthlyText;
      if (!r.valid) monthlyText = '—';
      else if (mk === 'equalPayment') monthlyText = UI.won(p.fixedPayment) + '원 <span class="muted-nowrap">(고정)</span>';
      else if (mk === 'equalPrincipal') monthlyText = UI.won(p.firstPayment) + '원 → ' + UI.won(p.lastPayment) + '원';
      else monthlyText = '이자 ' + UI.won(p.rows.length ? p.rows[0].interest : 0) + '원';
      var cls = mk === cheapest && r.valid ? ' class="is-highlight"' : '';
      return '<tr' + cls + '><td>' + UI.escape(p.methodLabel) + '</td>' +
        '<td>' + monthlyText + '</td>' +
        '<td>' + UI.won(p.totalInterest) + '</td>' +
        '<td>' + UI.won(p.totalPayment) + '</td>' +
        '<td>' + pct(p.interestRatioPct, 1) + '</td></tr>';
    }).join('');
    UI.html('compare-body', rows);

    /* 비교 요약 문장 */
    if (r.valid) {
      var cheapestPlan = r.plans[cheapest];
      var basePlan = r.plans.equalPayment;
      var diff = basePlan.totalInterest - cheapestPlan.totalInterest;
      var verdict;
      if (cheapest === 'equalPayment') {
        verdict = '이 조건에서는 원리금균등의 총이자가 가장 적습니다.';
      } else if (cheapest === 'equalPrincipal') {
        verdict = '이 조건에서는 원금균등의 총이자가 가장 적고, 원리금균등보다 ' + UI.won(diff) + '원 적습니다.';
        if (basePlan.totalInterest > 0) {
          verdict += ' 원리금균등 대비 ' + pct(diff / basePlan.totalInterest * 100, 1) + ' 적은 금액입니다.';
        }
      } else {
        verdict = '이 조건에서는 만기일시의 총이자가 가장 적습니다.';
      }
      var burden = r.plans.interestOnly.firstPayment > 0
        ? ' 대신 첫 달 부담은 ' + UI.won(r.plans.equalPrincipal.firstPayment) + '원(원금균등)부터 ' +
          UI.won(r.plans.interestOnly.firstPayment) + '원(만기일시)까지 차이가 납니다.'
        : '';
      UI.text('out-verdict', verdict + burden);
    } else {
      UI.text('out-verdict', '원금과 기간을 입력하면 세 방식의 총이자 차이를 보여줍니다.');
    }

    /* 경고 */
    var box = $('loan-warning');
    if (box) {
      if (r.warnings.length) {
        box.hidden = false;
        box.innerHTML = r.warnings.map(function (t) {
          return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>';
        }).join('');
      } else {
        box.hidden = true;
        box.innerHTML = '';
      }
    }

    /* 연도별 요약 */
    var yearRows = plan.yearly.map(function (y) {
      var label = y.fromPeriod === y.toPeriod ? y.year + '년차' : y.year + '년차';
      return '<tr><td>' + label + '</td>' +
        '<td>' + y.fromPeriod + '~' + y.toPeriod + '회</td>' +
        '<td>' + UI.won(y.payment) + '</td>' +
        '<td>' + UI.won(y.principal) + '</td>' +
        '<td>' + UI.won(y.interest) + '</td>' +
        '<td>' + UI.won(y.balance) + '</td></tr>';
    }).join('');
    UI.html('schedule-year-body', yearRows);

    /* 초기 12개월 상세 */
    var monthRows = plan.rows.slice(0, 12).map(function (row, idx) {
      var isLast = idx === plan.rows.length - 1;
      return '<tr><td>' + row.period + '회' + (isLast ? ' (마지막)' : '') + '</td>' +
        '<td>' + UI.won(row.payment) + '</td>' +
        '<td>' + UI.won(row.principal) + '</td>' +
        '<td>' + UI.won(row.interest) + '</td>' +
        '<td>' + UI.won(row.balance) + '</td></tr>';
    }).join('');
    UI.html('schedule-month-body', monthRows);
    UI.text('schedule-caption', plan.methodLabel + ' 기준 · 총 ' + r.months + '회');

    var first12 = plan.rows.slice(0, 12);
    var first12Interest = 0, first12Payment = 0;
    for (var f = 0; f < first12.length; f++) {
      first12Interest += first12[f].interest;
      first12Payment += first12[f].payment;
    }
    UI.text('schedule-month-note',
      '첫 12개월 동안 갚는 금액은 ' + UI.won(first12Payment) + '원이고, 그중 이자가 ' +
      UI.won(first12Interest) + '원(' + pct(first12Payment > 0 ? first12Interest / first12Payment * 100 : 0, 1) + ')입니다.');

    /* 잔액 추이 차트 */
    renderChart('loan-chart', r);

    /* 한 줄 요약 */
    if (r.valid) {
      var ep = r.plans.equalPayment, eq = r.plans.equalPrincipal, io = r.plans.interestOnly;
      var summary = UI.won(r.principal) + '원을 연 ' + pct(r.ratePct, 2) + '로 ' + r.months + '개월 빌리면, ' +
        '원리금균등은 매월 ' + UI.won(ep.fixedPayment) + '원씩 총 ' + UI.won(ep.totalPayment) + '원(이자 ' + UI.won(ep.totalInterest) + '원), ' +
        '원금균등은 첫 달 ' + UI.won(eq.firstPayment) + '원에서 시작해 총 ' + UI.won(eq.totalPayment) + '원(이자 ' + UI.won(eq.totalInterest) + '원), ' +
        '만기일시는 매월 ' + UI.won(io.firstPayment) + '원의 이자와 만기 원금 ' + UI.won(io.principal) + '원으로 총 ' + UI.won(io.totalPayment) + '원(이자 ' + UI.won(io.totalInterest) + '원)을 갚습니다.';
      UI.text('loan-summary', summary);
    } else {
      UI.text('loan-summary', '모든 결과는 입력값을 바탕으로 한 참고용 추정치입니다. 실제 조건은 금융기관 약정서와 상환계획표를 확인하세요.');
    }

    /* 결과 요약 텍스트·이미지 카드 */
    if (r.valid) {
      var heroValue;
      var heroSub;
      if (key === 'equalPayment') {
        heroValue = UI.won(plan.fixedPayment) + '원';
        heroSub = '매월 같은 금액 · 총 ' + r.months + '회';
      } else if (key === 'equalPrincipal') {
        heroValue = UI.won(plan.firstPayment) + '원';
        heroSub = '첫 달 기준 · 마지막 달 ' + UI.won(plan.lastPayment) + '원';
      } else {
        heroValue = UI.won(plan.rows.length ? plan.rows[0].interest : 0) + '원';
        heroSub = '매월 이자 · 만기에 원금 ' + UI.won(plan.principal) + '원 상환';
      }
      var cond = UI.won(r.principal) + '원 · 연 ' + pct(r.ratePct, 2) + ' · ' + r.months + '개월 · ' + plan.methodLabel;
      lastSummary =
        '[세후지갑 대출 이자 계산기]\n' +
        '조건: ' + cond + '\n' +
        '· 월 상환금: ' + heroValue + ' (' + heroSub + ')\n' +
        '· 총 이자: ' + UI.won(plan.totalInterest) + '원\n' +
        '· 총 상환액: ' + UI.won(plan.totalPayment) + '원\n' +
        '· 상환액 중 이자 비중: ' + pct(plan.interestRatioPct, 1) + '\n' +
        '· 월 평균 상환액: ' + UI.won(plan.avgPayment) + '원';
      lastCard = {
        title: '대출 이자·상환 방식',
        subtitle: cond,
        headline: {
          label: plan.methodLabel + ' 월 상환금',
          value: heroValue,
          sub: heroSub
        },
        rows: [
          { label: '총 이자', value: UI.won(plan.totalInterest) + '원' },
          { label: '총 상환액 (원금+이자)', value: UI.won(plan.totalPayment) + '원' },
          { label: '상환액 중 이자 비중', value: pct(plan.interestRatioPct, 1) },
          { label: '월 평균 상환액', value: UI.won(plan.avgPayment) + '원' },
          { label: '만기까지', value: r.months + '개월' }
        ],
        notes: [
          '월 이자 = 남은 원금 × 연이자율 ÷ 12, 원 단위 반올림 후 마지막 회차에서 정리했습니다.',
          '실제 조건은 금융기관 약정서와 상환계획표를 확인하세요.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      lastSummary = '';
      lastCard = null;
    }

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('loan-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    UI.bindNumberInput($('loan-amount'), render);
    UI.bindDecimalInput($('loan-rate'), render);
    UI.bindNumberInput($('loan-term'), render);

    currentUnit = termUnit();

    // 기간 단위 전환 — 값도 같은 기간으로 환산
    ['term-month', 'term-year'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('change', function () {
        var next = id === 'term-month' ? 'month' : 'year';
        if (next !== currentUnit) syncUnit(next);
        render();
      });
    });

    // 기간 빠른 선택 (년 단위)
    var chips = form.querySelectorAll('[data-term-years]');
    for (var c = 0; c < chips.length; c++) {
      chips[c].addEventListener('click', function (e) {
        var target = e.currentTarget || e.target;
        var years = target.getAttribute('data-term-years');
        if (!years) return;
        var yearRadio = $('term-year');
        if (yearRadio) yearRadio.checked = true;
        currentUnit = 'year';
        var input = $('loan-term');
        if (input) input.value = years;
        render();
      });
    }

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'loan.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-loan-' + SHARE.stamp() + '.png'; },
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
