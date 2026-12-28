/* =========================================================
   예·적금 이자 계산기 페이지 로직
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastPlan = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 공유 링크에 담을 현재 조건 ---------- */
  function contextParams() {
    return {
      type: currentType(),
      amount: val('savings-amount'),
      rate: val('savings-rate'),
      months: val('savings-months'),
      method: currentMethod(),
      tax: currentTax()
    };
  }

  /* ---------- 공유 링크로 들어온 조건 복원 ---------- */
  function applyParams(q) {
    var applied = false;
    if (q.type === 'deposit' || q.type === 'installment') {
      var typeRadio = $(q.type === 'installment' ? 'type-installment' : 'type-deposit');
      if (typeRadio) typeRadio.checked = true;
      applyType(q.type, false);
      applied = true;
    }
    var amount = UI.parse(q.amount);
    if (q.amount != null && amount > 0 && $('savings-amount')) {
      $('savings-amount').value = UI.won(amount);
      applied = true;
    }
    var rate = UI.parse(q.rate);
    if (q.rate != null && rate > 0) {
      if ($('savings-rate')) $('savings-rate').value = String(rate);
      applied = true;
    }
    var months = UI.parse(q.months);
    if (q.months != null && months > 0 && $('savings-months')) {
      $('savings-months').value = UI.won(months);
      applied = true;
    }
    if (q.method === 'simple' || q.method === 'compound') {
      var methodRadio = $(q.method === 'compound' ? 'method-compound' : 'method-simple');
      if (methodRadio) methodRadio.checked = true;
      applied = true;
    }
    if (q.tax && Calc.SAVINGS_TAX_TYPES[q.tax] && $('savings-tax')) {
      $('savings-tax').value = q.tax;
      applied = true;
    }
    return applied;
  }

  /* ---------- 교차 추천에 넘길 값 ---------- */
  function recoValues() {
    var plan = lastPlan;
    if (!plan) return {};
    var out = { principal: plan.principalTotal };
    var perMonth = Math.round(plan.netInterest / Math.max(1, plan.months));
    if (perMonth > 0) out.money = perMonth;
    return out;
  }

  var TYPE_DEFAULTS = {
    deposit: { amount: 10000000, label: '예치 원금', hint: '만기까지 한 번 맡기는 목돈을 넣으세요.' },
    installment: { amount: 300000, label: '월 납입액', hint: '매월 초에 같은 금액을 넣는 것으로 계산합니다.' }
  };

  var CHART_COLORS = { principal: '#94a3b8', balance: '#2563eb' };

  function currentType() {
    return checked('type-installment') ? 'installment' : 'deposit';
  }

  function currentMethod() {
    return checked('method-compound') ? 'compound' : 'simple';
  }

  function currentTax() {
    var el = $('savings-tax');
    return el && el.value ? el.value : 'general';
  }

  /** 상품 유형에 맞춰 금액 라벨·빠른 선택 버튼·기본값을 바꿉니다. */
  function applyType(type, resetAmount) {
    var def = TYPE_DEFAULTS[type];
    var label = $('amount-label');
    if (label) label.textContent = def.label;

    var hint = $('amount-hint');
    if (hint) hint.textContent = def.hint;

    var input = $('savings-amount');
    if (input && resetAmount) {
      input.value = UI.won(def.amount);
    }

    var depositChips = $('amount-chips-deposit');
    var installmentChips = $('amount-chips-installment');
    if (depositChips) depositChips.hidden = type !== 'deposit';
    if (installmentChips) installmentChips.hidden = type !== 'installment';

    var methodNote = $('type-note');
    if (methodNote) {
      methodNote.textContent = type === 'installment'
        ? '적금은 넣은 시점마다 예치 기간이 달라, 같은 금리라도 예금보다 이자가 적게 나옵니다. 12개월이면 12+11+…+1 = 78개월치 이자입니다.'
        : '예금은 원금이 만기까지 그대로 있어, 표시 금리 × 기간만큼 이자가 붙습니다.';
    }
  }

  /** 잔액 추이 차트 — 납입 원금(누적)과 원리금 잔액 */
  function renderChart(result) {
    var el = $('savings-chart');
    if (!el) return;
    var plan = result.plan;
    if (!result.valid || !plan.rows.length) {
      el.innerHTML = '<p class="result-note">금액을 입력하면 납입 원금과 잔액 추이가 그려집니다.</p>';
      return;
    }

    var W = 760, H = 320;
    var pad = { top: 18, right: 16, bottom: 40, left: 88 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;
    var months = plan.months;
    var maxVal = 0;
    for (var r = 0; r < plan.rows.length; r++) {
      if (plan.rows[r].balance > maxVal) maxVal = plan.rows[r].balance;
    }
    if (maxVal <= 0) maxVal = 1;

    function xAt(m) { return pad.left + (m / months) * plotW; }
    function yAt(v) { return pad.top + plotH - (v / maxVal) * plotH; }

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="납입 원금과 원리금 잔액 추이" preserveAspectRatio="xMidYMid meet">');

    for (var g = 0; g <= 4; g++) {
      var value = maxVal * (4 - g) / 4;
      var y = pad.top + plotH * g / 4;
      svg.push('<line x1="' + pad.left + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + y.toFixed(1) +
        '" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"' + (g === 4 ? '' : ' stroke-dasharray="3 4"') + '/>');
      svg.push('<text x="' + (pad.left - 10) + '" y="' + (y + 4).toFixed(1) +
        '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(UI.shortWon(value, false)) + '</text>');
    }

    var yearStep = Math.max(1, Math.ceil(plan.years / 6));
    for (var yr = 0; yr <= plan.years; yr += yearStep) {
      var m = Math.min(months, yr * 12);
      var x = xAt(m);
      svg.push('<line x1="' + x.toFixed(1) + '" y1="' + pad.top + '" x2="' + x.toFixed(1) + '" y2="' + (pad.top + plotH) +
        '" stroke="currentColor" stroke-opacity="0.08" stroke-width="1"/>');
      svg.push('<text x="' + x.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.62">' +
        (yr === 0 ? '0' : yr + '년') + '</text>');
    }

    var step = Math.max(1, Math.ceil(months / 180));
    var balancePts = [[xAt(0), yAt(0)]];
    var principalPts = [[xAt(0), yAt(0)]];
    for (var k = step; k < months; k += step) {
      balancePts.push([xAt(k), yAt(plan.rows[k - 1].balance)]);
      principalPts.push([xAt(k), yAt(plan.rows[k - 1].principal)]);
    }
    balancePts.push([xAt(months), yAt(plan.rows[months - 1].balance)]);
    principalPts.push([xAt(months), yAt(plan.rows[months - 1].principal)]);

    function pathOf(pts, color, width, dash, title) {
      var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (var p = 1; p < pts.length; p++) {
        d += ' L' + pts[p][0].toFixed(1) + ' ' + pts[p][1].toFixed(1);
      }
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width +
        '" stroke-linejoin="round" stroke-linecap="round"' + (dash ? ' stroke-dasharray="5 4"' : '') +
        '><title>' + UI.escape(title) + '</title></path>';
    }

    svg.push(pathOf(principalPts, CHART_COLORS.principal, 2, true, '납입 원금 누적'));
    svg.push(pathOf(balancePts, CHART_COLORS.balance, 2.4, false, '원리금 잔액'));
    svg.push('<text x="' + (pad.left + 6) + '" y="' + (pad.top + 14) + '" font-size="11" fill="currentColor" fill-opacity="0.62">' +
      UI.escape(UI.shortWon(maxVal, false)) + ' 기준</text>');
    svg.push('</svg>');
    el.innerHTML = svg.join('');
  }

  function render() {
    var type = currentType();
    var method = currentMethod();
    var result = Calc.savingsCalc({
      type: type,
      amount: val('savings-amount'),
      ratePct: val('savings-rate'),
      months: val('savings-months'),
      method: method,
      taxKey: currentTax()
    });
    var plan = result.plan;
    lastPlan = result.valid ? plan : null;

    UI.text('out-label', '세후 만기 수령액');
    UI.text('out-basis', plan.methodLabel + ' · ' + plan.taxLabel + ' 기준');
    UI.text('yearly-caption', plan.typeLabel + ' · ' + plan.methodLabel + ' · ' + plan.months + '개월');

    if (!result.valid) {
      UI.text('out-maturity', '—');
      UI.text('out-maturity-sub', type === 'installment' ? '월 납입액을 입력하면 세후 만기 수령액이 계산됩니다.' : '예치 원금을 입력하면 세후 만기 수령액이 계산됩니다.');
    } else {
      UI.text('out-maturity', UI.won(plan.netMaturity) + '원');
      UI.text('out-maturity-sub',
        '총 납입 원금 ' + UI.won(plan.principalTotal) + '원 + 세후 이자 ' + UI.won(plan.netInterest) + '원 · ' +
        plan.months + '개월 ' + plan.methodLabel + ' · ' + plan.taxLabel);
    }

    UI.text('out-principal', UI.won(plan.principalTotal) + '원');
    UI.text('out-gross', UI.won(plan.grossInterest) + '원');
    UI.text('out-tax', UI.won(plan.tax) + '원');
    UI.text('out-net', UI.won(plan.netInterest) + '원');
    UI.text('out-effective', UI.pct(plan.effectiveAnnualPct, 2));
    UI.text('out-tax-parts', plan.taxParts.length
      ? plan.taxParts.map(function (p) { return p.name + ' ' + p.pct + '% ' + UI.won(p.amount) + '원'; }).join(' · ')
      : '비과세 — 세금 없음');
    UI.text('out-tax-desc', Calc.SAVINGS_TAX_TYPES[plan.taxKey].desc);

    /* 경고 */
    var box = $('savings-warning');
    if (box) {
      if (result.warnings.length) {
        box.hidden = false;
        box.innerHTML = result.warnings.map(function (t) {
          return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>';
        }).join('');
      } else {
        box.hidden = true;
        box.innerHTML = '';
      }
    }

    /* 단리 vs 월복리 비교 */
    var simple = result.methods.simple;
    var compound = result.methods.compound;
    var chosen = result.methods[method];
    var methodRows = [
      { key: 'simple', label: '단리', plan: simple },
      { key: 'compound', label: '월복리', plan: compound }
    ];
    UI.html('compare-method-body', methodRows.map(function (row) {
      var p = row.plan;
      var cls = row.key === method ? ' class="is-highlight"' : '';
      var diff = p.netMaturity - chosen.netMaturity;
      var diffText = diff === 0 ? '—' : (diff > 0 ? '+' : '−') + UI.won(Math.abs(diff)) + '원';
      return '<tr' + cls + '><td>' + UI.escape(row.label) + (row.key === method ? ' <span class="muted-nowrap">(선택)</span>' : '') + '</td>' +
        '<td>' + UI.won(p.grossInterest) + '</td>' +
        '<td>' + UI.won(p.tax) + '</td>' +
        '<td>' + UI.won(p.netInterest) + '</td>' +
        '<td>' + UI.won(p.netMaturity) + '</td>' +
        '<td>' + diffText + '</td></tr>';
    }).join(''));

    if (result.valid) {
      var spread = result.methodSpread;
      if (plan.method === 'compound') {
        UI.text('out-method-note',
          '같은 조건에서 월복리가 단리보다 세후 ' + UI.won(spread) + '원 더 받습니다. 기간이 길고 금리가 높을수록 차이가 커집니다.');
      } else {
        UI.text('out-method-note',
          '같은 조건에서 월복리로 바꾸면 세후 ' + UI.won(spread) + '원 더 받습니다. 다만 월복리 상품은 드물어, 대부분의 정기예·적금은 단리로 계산됩니다.');
      }
    } else {
      UI.text('out-method-note', '금액을 입력하면 단리와 월복리의 차이를 비교합니다.');
    }

    /* 과세 구분 4종 비교 */
    UI.html('tax-compare-body', result.taxes.map(function (row) {
      var cls = row.key === plan.taxKey ? ' class="is-highlight"' : '';
      return '<tr' + cls + '><td>' + UI.escape(row.label) + '</td>' +
        '<td>' + UI.pct(row.ratePct, 1) + '</td>' +
        '<td>' + UI.won(row.tax) + '</td>' +
        '<td>' + UI.won(row.netInterest) + '</td>' +
        '<td>' + UI.won(row.netMaturity) + '</td></tr>';
    }).join(''));

    if (result.valid) {
      var saving = result.taxSavingVsGeneral;
      if (plan.taxKey === 'general') {
        UI.text('out-tax-saving', '지금은 일반과세입니다. 비과세 상품이라면 이자 ' + UI.won(plan.grossInterest) + '원에 붙는 세금 ' + UI.won(result.generalTax.tax) + '원을 아껴, 만기에 ' + UI.won(result.generalTax.tax) + '원을 더 받습니다.');
      } else {
        UI.text('out-tax-saving', plan.taxLabel + ' 적용으로 일반과세(15.4%)보다 세금을 ' + UI.won(saving) + '원 덜 내고, 만기에 ' + UI.won(saving) + '원을 더 받습니다.');
      }
    } else {
      UI.text('out-tax-saving', '과세 구분을 바꾸면 일반과세와의 세금 차이를 보여줍니다.');
    }

    /* 연차별 요약 */
    UI.html('yearly-body', plan.yearly.map(function (y) {
      var label = y.fromMonth === y.toMonth ? y.fromMonth + '개월' : y.fromMonth + '~' + y.toMonth + '개월';
      return '<tr><td>' + y.year + '년차</td>' +
        '<td>' + label + '</td>' +
        '<td>' + UI.won(y.deposit) + '</td>' +
        '<td>' + UI.won(y.principal) + '</td>' +
        '<td>' + UI.won(y.interest) + '</td>' +
        '<td>' + UI.won(y.interestCum) + '</td>' +
        '<td>' + UI.won(y.balance) + '</td></tr>';
    }).join(''));

    /* 월별 상세 (최대 12개월) */
    var shown = plan.rows.length > 12 ? plan.rows.slice(0, 12) : plan.rows;
    UI.html('month-body', shown.map(function (row) {
      var isLast = row.month === plan.months;
      return '<tr><td>' + row.month + '개월' + (isLast ? ' (만기)' : '') + '</td>' +
        '<td>' + UI.won(row.deposit) + '</td>' +
        '<td>' + UI.won(row.principal) + '</td>' +
        '<td>' + UI.won(row.interest) + '</td>' +
        '<td>' + UI.won(row.interestCum) + '</td>' +
        '<td>' + UI.won(row.balance) + '</td></tr>';
    }).join(''));
    var detailNote = $('month-detail');
    if (detailNote) {
      detailNote.open = plan.months > 12 ? false : detailNote.open;
    }
    UI.text('month-note', plan.months > 12
      ? '위 표는 첫 12개월만 보여줍니다. 연차별 요약 표에서 전체 기간의 잔액을 확인하세요.'
      : '매월 초 납입, 만기 일시 지급을 가정한 월별 내역입니다. 이자는 원 단위로 반올림해 표시하므로 합계와 1~2원 차이가 날 수 있습니다.');

    /* 실질 연이율 해설 */
    if (result.valid) {
      UI.text('out-verdict',
        '표시 금리 연 ' + UI.pct(plan.ratePct, 2) + '에서 세금을 빼면 실질 연이율은 ' + UI.pct(plan.effectiveAnnualPct, 2) + '입니다.' +
        (type === 'installment'
          ? ' 적금은 평균 예치 잔액(' + UI.won(plan.avgPrincipal) + '원)이 총 납입액보다 적어, 표시 금리보다 낮게 나옵니다.'
          : ' 예금은 원금이 그대로 유지되어 표시 금리에 세율만 반영됩니다.'));
    } else {
      UI.text('out-verdict', '');
    }

    /* 차트 */
    renderChart(result);

    /* 한 줄 요약 */
    if (result.valid) {
      var summary;
      if (type === 'installment') {
        summary = '매월 ' + UI.won(plan.amount) + '원씩 ' + plan.months + '개월(총 ' + UI.won(plan.principalTotal) + '원)을 연 ' + UI.pct(plan.ratePct, 2) + ' ' + plan.methodLabel + '로 넣으면, ' +
          '세전 이자 ' + UI.won(plan.grossInterest) + '원에서 ' + plan.taxLabel + ' 세금 ' + UI.won(plan.tax) + '원을 떼고, 만기에 ' + UI.won(plan.netMaturity) + '원을 받습니다.';
      } else {
        summary = UI.won(plan.principalTotal) + '원을 연 ' + UI.pct(plan.ratePct, 2) + ' ' + plan.methodLabel + '로 ' + plan.months + '개월 맡기면, ' +
          '세전 이자 ' + UI.won(plan.grossInterest) + '원에서 ' + plan.taxLabel + ' 세금 ' + UI.won(plan.tax) + '원을 떼고, 만기에 ' + UI.won(plan.netMaturity) + '원을 받습니다.';
      }
      UI.text('savings-summary', summary);
    } else {
      UI.text('savings-summary', '모든 결과는 입력값과 공개된 세율을 바탕으로 한 참고용 추정치입니다. 실제 수령액은 금융기관의 일할 계산·우대금리 조건에 따라 달라집니다.');
    }

    /* 결과 요약 텍스트·이미지 카드 */
    if (result.valid) {
      var cond = (type === 'installment'
        ? '적금 월 ' + UI.won(plan.amount) + '원'
        : '예금 ' + UI.won(plan.principalTotal) + '원') +
        ' × ' + plan.months + '개월 · 연 ' + UI.pct(plan.ratePct, 2) + ' ' + plan.methodLabel + ' · ' + plan.taxLabel;
      lastSummary =
        '[세후지갑 예·적금 이자 계산기]\n' +
        '조건: ' + cond + '\n' +
        '· 세후 만기 수령액: ' + UI.won(plan.netMaturity) + '원\n' +
        '· 총 납입 원금: ' + UI.won(plan.principalTotal) + '원\n' +
        '· 세전 이자: ' + UI.won(plan.grossInterest) + '원\n' +
        '· 이자소득세: ' + UI.won(plan.tax) + '원\n' +
        '· 세후 이자: ' + UI.won(plan.netInterest) + '원\n' +
        '· 실질 연이율(세후): ' + UI.pct(plan.effectiveAnnualPct, 2);
      lastCard = {
        title: '예·적금 이자',
        subtitle: cond,
        headline: {
          label: '세후 만기 수령액',
          value: UI.won(plan.netMaturity) + '원',
          sub: '세후 이자 ' + UI.won(plan.netInterest) + '원 포함'
        },
        rows: [
          { label: '총 납입 원금', value: UI.won(plan.principalTotal) + '원' },
          { label: '세전 이자', value: UI.won(plan.grossInterest) + '원' },
          { label: '이자소득세 · 지방소득세', value: UI.won(plan.tax) + '원' },
          { label: '세후 이자', value: UI.won(plan.netInterest) + '원' },
          { label: '실질 연이율 (세후)', value: UI.pct(plan.effectiveAnnualPct, 2) }
        ],
        notes: [
          '금융기관의 일할 계산·우대금리 조건에 따라 실제 수령액은 달라질 수 있습니다.',
          '만기 일시 지급, 매월 초 납입을 가정한 계산입니다.'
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
    var form = $('savings-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    UI.bindNumberInput($('savings-amount'), render);
    UI.bindDecimalInput($('savings-rate'), render);
    UI.bindNumberInput($('savings-months'), render);

    applyType(currentType(), false);

    ['type-deposit', 'type-installment'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('change', function () {
        var next = id === 'type-installment' ? 'installment' : 'deposit';
        applyType(next, true);
        render();
      });
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'savings.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-savings-' + SHARE.stamp() + '.png'; },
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
