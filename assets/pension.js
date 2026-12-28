/* =========================================================
   연금저축·IRP 세액공제 & 복리 수령 시뮬레이터 페이지 로직
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.pensionCalc 한 곳에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastPlan = null;
  var lastSummary = '';
  var lastCard = null;

  var CHART_COLORS = { contributed: '#94a3b8', balance: '#4f46e5' };

  /* ---------- 공유 링크에 담을 현재 조건 ---------- */
  function contextParams() {
    return {
      salary: val('pension-salary'),
      savings: val('pension-savings'),
      irp: val('pension-irp'),
      age: val('pension-age'),
      retire: val('pension-retire'),
      rate: val('pension-rate'),
      years: val('pension-years')
    };
  }

  /* ---------- 공유 링크로 들어온 조건 복원 ---------- */
  function applyParams(q) {
    var applied = false;
    var salary = UI.parse(q.salary);
    if (q.salary != null && salary > 0 && $('pension-salary')) {
      $('pension-salary').value = UI.won(salary);
      applied = true;
    }
    var savings = UI.parse(q.savings);
    if (q.savings != null && savings >= 0 && $('pension-savings')) {
      $('pension-savings').value = UI.won(savings);
      applied = true;
    }
    var irp = UI.parse(q.irp);
    if (q.irp != null && irp >= 0 && $('pension-irp')) {
      $('pension-irp').value = UI.won(irp);
      applied = true;
    }
    var age = UI.parse(q.age);
    if (q.age != null && age > 0 && $('pension-age')) {
      $('pension-age').value = String(Math.round(age));
      applied = true;
    }
    var retire = UI.parse(q.retire);
    if (q.retire != null && retire > 0 && $('pension-retire')) {
      $('pension-retire').value = String(Math.round(retire));
      applied = true;
    }
    var rate = UI.parse(q.rate);
    if (q.rate != null && rate > 0 && $('pension-rate')) {
      $('pension-rate').value = String(rate);
      applied = true;
    }
    var years = UI.parse(q.years);
    if (q.years != null && years > 0 && $('pension-years')) {
      $('pension-years').value = String(Math.round(years));
      applied = true;
    }
    return applied;
  }

  /* ---------- 교차 추천에 넘길 값 ---------- */
  function recoValues() {
    var plan = lastPlan;
    if (!plan) return {};
    var out = { salary: plan.credit.bracket.key === 'low' ? 48000000 : 70000000 };
    var perMonth = Math.round(plan.annualContribution / 12);
    if (perMonth > 0) out.monthly = perMonth;
    if (plan.monthlyNet > 0) out.pension = plan.monthlyNet;
    return out;
  }

  /** 은퇴까지 적립금 추이 — 누적 납입(점선)과 적립금(실선) */
  function renderChart(plan) {
    var el = $('pension-chart');
    if (!el) return;
    if (!plan || !plan.rows.length) {
      el.innerHTML = '<p class="result-note">납입액과 은퇴 나이를 입력하면 적립금 추이가 그려집니다.</p>';
      return;
    }

    var W = 760, H = 320;
    var pad = { top: 18, right: 16, bottom: 40, left: 88 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;
    var years = plan.years;
    var maxVal = 0;
    for (var r = 0; r < plan.rows.length; r++) {
      if (plan.rows[r].balance > maxVal) maxVal = plan.rows[r].balance;
    }
    if (maxVal <= 0) maxVal = 1;

    function xAt(y) { return pad.left + (years > 0 ? (y / years) * plotW : 0); }
    function yAt(v) { return pad.top + plotH - (v / maxVal) * plotH; }

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="나이별 적립금과 누적 납입액 추이" preserveAspectRatio="xMidYMid meet">');

    for (var g = 0; g <= 4; g++) {
      var value = maxVal * (4 - g) / 4;
      var y = pad.top + plotH * g / 4;
      svg.push('<line x1="' + pad.left + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + y.toFixed(1) +
        '" stroke="currentColor" stroke-opacity="0.16" stroke-width="1' + (g === 4 ? '' : '\' stroke-dasharray="3 4') + '"/>');
      svg.push('<text x="' + (pad.left - 10) + '" y="' + (y + 4).toFixed(1) +
        '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(UI.shortWon(value, false)) + '</text>');
    }

    var step = Math.max(1, Math.ceil(years / 6));
    for (var yr = 0; yr <= years; yr += step) {
      var x = xAt(yr);
      svg.push('<line x1="' + x.toFixed(1) + '" y1="' + pad.top + '" x2="' + x.toFixed(1) + '" y2="' + (pad.top + plotH) +
        '" stroke="currentColor" stroke-opacity="0.08" stroke-width="1"/>');
      svg.push('<text x="' + x.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.62">' +
        (plan.age + yr) + '세</text>');
    }

    var points = [];
    for (var k = 0; k < plan.rows.length; k++) {
      points.push([xAt(plan.rows[k].year), yAt(plan.rows[k].balance)]);
    }

    /* 적립금 아래 옅은 면 */
    var area = 'M' + points[0][0].toFixed(1) + ' ' + (pad.top + plotH).toFixed(1);
    for (var a = 0; a < points.length; a++) {
      area += ' L' + points[a][0].toFixed(1) + ' ' + points[a][1].toFixed(1);
    }
    area += ' L' + points[points.length - 1][0].toFixed(1) + ' ' + (pad.top + plotH).toFixed(1) + ' Z';
    svg.push('<path d="' + area + '" fill="' + CHART_COLORS.balance + '" fill-opacity="0.10" stroke="none"/>');

    function pathOf(pts, color, width, dash, title) {
      var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (var p = 1; p < pts.length; p++) {
        d += ' L' + pts[p][0].toFixed(1) + ' ' + pts[p][1].toFixed(1);
      }
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width +
        '" stroke-linejoin="round" stroke-linecap="round"' + (dash ? ' stroke-dasharray="5 4"' : '') +
        '><title>' + UI.escape(title) + '</title></path>';
    }

    var paidPts = [];
    for (var m = 0; m < plan.rows.length; m++) {
      paidPts.push([xAt(plan.rows[m].year), yAt(plan.rows[m].contributed)]);
    }
    svg.push(pathOf(paidPts, CHART_COLORS.contributed, 2, true, '누적 납입액'));
    svg.push(pathOf(points, CHART_COLORS.balance, 2.4, false, '적립금'));

    /* 마지막 점 강조 */
    var lastPt = points[points.length - 1];
    svg.push('<circle cx="' + lastPt[0].toFixed(1) + '" cy="' + lastPt[1].toFixed(1) + '" r="4" fill="' + CHART_COLORS.balance + '"/>');
    svg.push('<text x="' + (lastPt[0] - 6).toFixed(1) + '" y="' + (lastPt[1] - 12).toFixed(1) +
      '" text-anchor="end" font-size="11.5" font-weight="700" fill="currentColor">' + UI.escape(UI.shortWon(plan.futureValue, false)) + '</text>');
    svg.push('<text x="' + (pad.left + 6) + '" y="' + (pad.top + 14) + '" font-size="11" fill="currentColor" fill-opacity="0.62">' +
      UI.escape(UI.shortWon(maxVal, false)) + ' 기준</text>');
    svg.push('</svg>');
    el.innerHTML = svg.join('');
  }

  function render() {
    var result = Calc.pensionCalc({
      salary: val('pension-salary'),
      savings: val('pension-savings'),
      irp: val('pension-irp'),
      age: val('pension-age'),
      retireAge: val('pension-retire'),
      ratePct: val('pension-rate'),
      payoutYears: val('pension-years')
    });
    var plan = result.valid ? result : null;
    lastPlan = plan;

    UI.text('out-basis', result.creditLabel + ' 기준');

    /* 핵심: 세액공제 환급액 */
    if (result.valid) {
      UI.text('out-refund', UI.won(result.creditTotal) + '원');
      UI.text('out-refund-sub',
        '공제 대상 ' + UI.won(result.eligible) + '원 × ' + UI.pct(result.creditRatePct, 1) +
        ' · 소득세 ' + UI.won(result.creditIncomeTax) + '원 + 지방소득세 ' + UI.won(result.creditLocalTax) + '원');
    } else {
      UI.text('out-refund', '—');
      UI.text('out-refund-sub', '연금저축·IRP 납입액을 입력하면 올해 돌려받을 세액공제액이 계산됩니다.');
    }

    UI.text('out-eligible', UI.won(result.eligible) + '원');
    UI.text('out-credit-rate', UI.pct(result.creditRatePct, 1));
    UI.text('out-excess', UI.won(result.excess) + '원');
    UI.text('out-contribution', UI.won(result.contribution) + '원');
    UI.text('out-effective', UI.pct(result.effectiveCreditPct, 1));

    /* 적립금 */
    if (plan) {
      UI.text('out-fv', UI.won(plan.futureValue) + '원');
      UI.text('out-fv-sub',
        plan.retireAge + '세까지 ' + plan.years + '년 · 연 ' + UI.pct(plan.ratePct, 2) + ' 복리 · 매년 ' + UI.won(plan.annualContribution) + '원 납입');
      UI.text('out-total-contributed', UI.won(plan.contributedTotal) + '원');
      UI.text('out-total-growth', UI.won(plan.growth) + '원');
      UI.text('out-monthly', UI.won(plan.monthlyNet) + '원');
      UI.text('out-monthly-label', plan.overLowLimit ? '예상 월 연금 (세후 · 16.5% 기준)' : '예상 월 연금 (세후)');
      UI.text('out-monthly-sub',
        '세전 ' + UI.won(plan.monthlyGross) + '원 − 연금소득세 ' + UI.won(plan.monthlyTax) + '원 (' + plan.payoutTaxLabel + ')' +
        (plan.overLowLimit ? ' · 연 수령액 ' + UI.won(plan.annualPension) + '원이 1,500만 원을 넘어 3.3~5.5% 저율이 적용되지 않습니다.' : ''));
      UI.text('out-pension-tax', UI.won(plan.totalTax) + '원');
      UI.text('out-total-net', UI.won(plan.totalNet) + '원');
      UI.text('out-annual-pension', UI.won(plan.annualPension) + '원');
    } else {
      UI.text('out-fv', '—');
      UI.text('out-fv-sub', '현재 나이·은퇴 나이·수익률을 넣으면 은퇴 시점 적립금이 계산됩니다.');
      UI.text('out-total-contributed', '—');
      UI.text('out-total-growth', '—');
      UI.text('out-monthly', '—');
      UI.text('out-monthly-label', '예상 월 연금 (세후)');
      UI.text('out-monthly-sub', '');
      UI.text('out-pension-tax', '—');
      UI.text('out-total-net', '—');
      UI.text('out-annual-pension', '—');
    }

    /* 경고 */
    var box = $('pension-warning');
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

    /* 세액공제 내역 표 */
    var credit = result.credit;
    UI.html('credit-body', [
      { label: '연금저축 납입액', amount: credit.savings, eligible: credit.savingsEligible, limit: '단독 600만 원 한도' },
      { label: 'IRP·퇴직연금 납입액', amount: credit.irp, eligible: credit.irpEligible, limit: '합산 900만 원 한도' }
    ].map(function (row) {
      return '<tr><td>' + UI.escape(row.label) + '</td>' +
        '<td>' + UI.won(row.amount) + '</td>' +
        '<td>' + UI.won(row.eligible) + '</td>' +
        '<td>' + UI.won(row.amount - row.eligible) + '</td>' +
        '<td>' + UI.escape(row.limit) + '</td></tr>';
    }).join('') +
      '<tr class="is-highlight"><td>합계</td>' +
      '<td>' + UI.won(credit.contribution) + '</td>' +
      '<td>' + UI.won(credit.eligible) + '</td>' +
      '<td>' + UI.won(credit.excess) + '</td>' +
      '<td>공제 한도 900만 원</td></tr>');

    UI.text('out-credit-parts',
      '공제 대상 ' + UI.won(credit.eligible) + '원에 소득세 ' + UI.pct(result.creditRatePct, 1) + '를 적용해 ' +
      UI.won(credit.incomeTax) + '원, 여기에 지방소득세 10%(' + UI.won(credit.localTax) + '원)를 더해 ' +
      UI.won(credit.total) + '원을 돌려받습니다.');

    if (credit.excess > 0) {
      UI.text('out-excess-note',
        '한도를 넘은 ' + UI.won(credit.excess) + '원은 올해 세액공제 대상이 아닙니다. 다만 연금계좌에 그대로 두면 ' +
        '(1) 납입 시점의 세금이 미뤄지는 과세이연과 (2) 수령 시 3.3~5.5% 연금소득세가 그대로 적용됩니다. ' +
        '한도를 넘겨 납입한 금액은 다음 해로 이월되지 않으므로, 공제를 받으려면 연 900만 원 안에서 나눠 납입하는 편이 낫습니다.');
    } else {
      UI.text('out-excess-note',
        '공제 한도 안에서 납입하고 있습니다. 연금저축 600만 원을 다 채웠다면 IRP 300만 원을 더 넣어 합산 900만 원까지 공제를 받을 수 있습니다.');
    }

    /* 소득 구간 비교 */
    UI.html('bracket-body', [
      { label: '총급여 5,500만 원 이하', rate: 16.5, total: result.creditRatePct === 16.5 ? result.creditTotal : result.otherBracketTotal, chosen: result.creditRatePct === 16.5 },
      { label: '총급여 5,500만 원 초과', rate: 13.2, total: result.creditRatePct === 13.2 ? result.creditTotal : result.otherBracketTotal, chosen: result.creditRatePct === 13.2 }
    ].map(function (row) {
      var diff = result.creditTotal - row.total;
      var diffText = diff === 0 ? '—' : (diff > 0 ? '+' : '−') + UI.won(Math.abs(diff)) + '원';
      return '<tr' + (row.chosen ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row.label) + (row.chosen ? ' <span class="muted-nowrap">(적용)</span>' : '') + '</td>' +
        '<td>' + UI.pct(row.rate, 1) + '</td>' +
        '<td>' + UI.won(result.eligible) + '</td>' +
        '<td>' + UI.won(row.total) + '</td>' +
        '<td>' + diffText + '</td></tr>';
    }).join(''));

    UI.text('out-bracket-note',
      result.creditRatePct === 16.5
        ? '총급여 5,500만 원 이하 구간입니다. 같은 900만 원을 넣어도 5,500만 원을 넘는 구간(13.2%)보다 ' + UI.won(result.bracketDiff) + '원 더 돌려받습니다.'
        : '총급여 5,500만 원 초과 구간입니다. 5,500만 원 이하 구간(16.5%)이라면 같은 납입액으로 ' + UI.won(-result.bracketDiff) + '원 더 돌려받습니다.');

    /* 연금소득세 비교 */
    UI.html('payout-body', result.payoutOptions.map(function (opt) {
      var cls = opt.key === result.payoutTaxKey ? ' class="is-highlight"' : '';
      var note;
      if (opt.key === 'under55') {
        note = '연금 수령 요건 미충족';
      } else if (opt.key === 'overLimit') {
        note = '1,500만 원 초과분 — 종합과세와 유리한 쪽 선택';
      } else if (result.overLowLimit) {
        note = '1,500만 원 초과 — 적용 불가';
      } else {
        note = '1,500만 원 이하 분리과세';
      }
      return '<tr' + cls + '><td>' + UI.escape(opt.label) + '</td>' +
        '<td>' + UI.won(opt.monthlyTax) + '</td>' +
        '<td>' + UI.won(opt.monthlyNet) + '</td>' +
        '<td>' + UI.won(opt.totalTax) + '</td>' +
        '<td>' + UI.escape(note) + '</td></tr>';
    }).join(''));

    if (plan) {
      var lowTax = result.payoutOptions.filter(function (o) { return o.key === 'over80'; })[0];
      var highTax = result.payoutOptions.filter(function (o) { return o.key === '55to69'; })[0];
      if (result.overLowLimit) {
        var needYears = Math.ceil(plan.futureValue / result.pensionIncomeThreshold);
        UI.text('out-payout-note',
          '연 수령액이 ' + UI.won(result.annualPension) + '원으로 1,500만 원을 넘습니다. 이 경우 3.3~5.5% 저율 분리과세가 아니라 ' +
          '다른 소득과 합산하는 종합과세와 16.5% 분리과세 중 유리한 쪽을 선택해야 하므로, 위 표의 3.3~5.5% 금액은 참고값입니다. ' +
          (needYears <= 50
            ? '수령 기간을 ' + needYears + '년 이상으로 늘리면 연 수령액이 1,500만 원 이하로 내려와 55~69세 5.5%, 80세 이상 3.3%가 적용됩니다.'
            : '수령 기간을 50년까지 늘려도 연 1,500만 원 아래로 내려가지 않습니다.'));
      } else {
        UI.text('out-payout-note',
          '55~69세에 받으면 5.5%, 70~79세 4.4%, 80세 이상 3.3%입니다. 같은 적립금이라도 80세까지 기다리면 월 ' +
          UI.won(lowTax.monthlyNet) + '원으로, 55~69세(' + UI.won(highTax.monthlyNet) + '원)보다 월 ' +
          UI.won(lowTax.monthlyNet - highTax.monthlyNet) + '원 더 받습니다. 실제 수령은 계좌별 연금수령한도 안에서 나눠 받습니다.');
      }
    } else {
      UI.text('out-payout-note', '납입액과 나이를 입력하면 나이대별 연금소득세를 비교합니다.');
    }

    /* 연차별 적립 추이 */
    if (plan) {
      UI.html('yearly-body', plan.rows.map(function (row) {
        return '<tr><td>' + row.age + '세</td>' +
          '<td>' + (row.year === 0 ? '가입' : row.year + '년차') + '</td>' +
          '<td>' + UI.won(row.contributed) + '</td>' +
          '<td>' + UI.won(row.growth) + '</td>' +
          '<td>' + UI.won(row.balance) + '</td></tr>';
      }).join(''));
      var detail = $('yearly-detail');
      if (detail) detail.open = plan.years <= 15;
      UI.text('yearly-caption',
        plan.age + '세 → ' + plan.retireAge + '세 · 매년 ' + UI.won(plan.annualContribution) + '원 · 연 ' + UI.pct(plan.ratePct, 2) + ' 복리');
    } else {
      UI.html('yearly-body', '<tr><td colspan="5">납입액과 은퇴 나이를 입력하면 연차별 적립금이 표시됩니다.</td></tr>');
      UI.text('yearly-caption', '선택한 조건 기준');
    }

    /* 실효 환급률 해설 */
    if (plan) {
      UI.text('out-verdict',
        '납입액 ' + UI.won(plan.contribution) + '원 가운데 ' + UI.won(plan.eligible) + '원이 공제 대상이라, ' +
        '실제 환급률은 ' + UI.pct(plan.effectiveCreditPct, 1) + '입니다. ' +
        (plan.excess > 0
          ? '한도를 넘긴 ' + UI.won(plan.excess) + '원 때문에 환급률이 공제율보다 낮아졌습니다.'
          : '공제 한도 안에서 납입해 공제율(' + UI.pct(plan.creditRatePct, 1) + ')이 그대로 적용됩니다.') +
        ' 세액공제는 결정세액 범위 안에서만 적용되므로, 다른 공제로 결정세액이 이미 적다면 실제 환급액은 이보다 줄어듭니다.');
    } else {
      UI.text('out-verdict', '');
    }

    /* 차트 */
    renderChart(plan);

    /* 한 줄 요약 */
    if (plan) {
      UI.text('pension-summary',
        '총급여 ' + UI.won(val('pension-salary')) + '원 기준 공제율 ' + UI.pct(plan.creditRatePct, 1) + '로, ' +
        '연금저축 ' + UI.won(plan.credit.savings) + '원 + IRP ' + UI.won(plan.credit.irp) + '원을 넣으면 올해 ' +
        UI.won(plan.creditTotal) + '원을 돌려받습니다. 같은 납입을 ' + plan.years + '년 이어 가면 ' +
        plan.retireAge + '세에 ' + UI.won(plan.futureValue) + '원이 쌓이고, ' + plan.payoutYears + '년 동안 나눠 받으면 ' +
        '세후 월 ' + UI.won(plan.monthlyNet) + '원입니다.');

      var cond = '총급여 ' + UI.won(val('pension-salary')) + '원 · ' + plan.creditLabel.replace(' · ', ' ') +
        ' · 연금저축 ' + UI.won(plan.credit.savings) + ' + IRP ' + UI.won(plan.credit.irp) +
        ' · ' + plan.age + '→' + plan.retireAge + '세 · 연 ' + UI.pct(plan.ratePct, 2) + ' · ' + plan.payoutYears + '년 수령';

      lastSummary =
        '[세후지갑 연금저축·IRP 계산기]\n' +
        '조건: ' + cond + '\n' +
        '· 올해 세액공제 환급액: ' + UI.won(plan.creditTotal) + '원\n' +
        '· 공제 대상 납입액: ' + UI.won(plan.eligible) + '원 (공제율 ' + UI.pct(plan.creditRatePct, 1) + ')\n' +
        '· 공제 한도 초과: ' + UI.won(plan.excess) + '원\n' +
        '· 은퇴 시점 예상 적립금: ' + UI.won(plan.futureValue) + '원\n' +
        '· 예상 월 연금(세후): ' + UI.won(plan.monthlyNet) + '원 (연금소득세 ' + UI.pct(plan.payoutTaxRatePct, 1) + ')\n' +
        '· 수령 기간 총 수령액(세후): ' + UI.won(plan.totalNet) + '원';

      lastCard = {
        title: '연금저축·IRP 세액공제',
        subtitle: cond,
        headline: {
          label: '올해 돌려받는 세액공제',
          value: UI.won(plan.creditTotal) + '원',
          sub: '공제 대상 ' + UI.won(plan.eligible) + '원 × ' + UI.pct(plan.creditRatePct, 1) +
            ' · 은퇴 적립금 ' + UI.won(plan.futureValue) + '원'
        },
        rows: [
          { label: '공제 대상 납입액', value: UI.won(plan.eligible) + '원' },
          { label: '공제 한도 초과', value: UI.won(plan.excess) + '원' },
          { label: '총 납입 원금', value: UI.won(plan.contributedTotal) + '원' },
          { label: '운용 수익', value: UI.won(plan.growth) + '원' },
          { label: '예상 월 연금 (세후)', value: UI.won(plan.monthlyNet) + '원' },
          { label: '수령 기간 총 수령액 (세후)', value: UI.won(plan.totalNet) + '원' }
        ],
        notes: [
          '세액공제는 결정세액 범위 안에서만 적용되어 실제 환급액은 줄어들 수 있습니다.',
          '수익률은 가정값이며, 연금소득세는 수령 나이와 연 수령액(1,500만 원 기준)에 따라 3.3~16.5%입니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      lastSummary = '';
      lastCard = null;
    }

    if (SHARE) SHARE.syncReco();
  }

  /* =========================================================
     2026년 귀속 연말정산 빠른 계산 — 카드 소득공제 · 월세 세액공제
     ========================================================= */
  function renderCard() {
    var result = Calc.cardDeductionCalc({
      salary: val('card-salary'),
      children: val('card-children'),
      credit: val('card-credit'),
      debit: val('card-debit'),
      market: val('card-market'),
      transit: val('card-transit'),
      culture: val('card-culture')
    });

    if (result.salary > 0) {
      UI.text('out-card-deduction', UI.won(result.deductible) + '원');
      UI.text('out-card-deduction-sub',
        '총급여 ' + UI.won(result.salary) + '원의 25%(' + UI.won(result.threshold) + '원)를 넘는 사용액 기준');
    } else {
      UI.text('out-card-deduction', '—');
      UI.text('out-card-deduction-sub', '총급여와 카드 사용액을 입력하면 소득공제액이 계산됩니다.');
    }

    UI.text('out-card-limit', UI.won(result.baseLimit) + '원');
    UI.text('out-card-threshold', UI.won(result.threshold) + '원');
    UI.text('out-card-used', UI.won(result.totalSpent) + '원');
    UI.text('out-card-extra', UI.won(result.extra) + '원');
    UI.text('out-card-effective', UI.pct(result.effectivePct, 2));

    UI.text('out-card-parts',
      '신용카드 ' + UI.won(result.parts.credit) + '원(15%) · 체크·현금 ' + UI.won(result.parts.debit) + '원(30%)' +
      (result.cultureUse > 0 ? ' · 문화체육 ' + UI.won(result.parts.culture) + '원(30%)' : '') +
      ' · 전통시장 ' + UI.won(result.parts.market) + '원(40%) · 대중교통 ' + UI.won(result.parts.transit) + '원(40%) → ' +
      '공제율 적용 합계 ' + UI.won(result.raw + result.cut) + '원 − 최저사용금액 차감 ' + UI.won(result.cut) + '원 = ' + UI.won(result.raw) + '원');

    if (result.salary > 0) {
      if (result.remainingToThreshold > 0) {
        UI.text('out-card-threshold-note',
          '총급여의 25%까지 ' + UI.won(result.remainingToThreshold) + '원 남았습니다. 이 금액까지는 공제가 시작되지 않으므로, 남은 지출은 공제율이 낮은 신용카드로 채우는 편이 유리합니다.');
      } else {
        UI.text('out-card-threshold-note',
          '최저사용금액을 넘었습니다. 25%를 넘는 지출은 공제율이 두 배인 체크카드·현금영수증(30%)으로 쓰는 편이 유리합니다.');
      }
      UI.text('out-card-tax-note',
        '소득공제는 세금을 바로 깎는 세액공제와 달리 과세표준을 낮춥니다. ' + UI.won(result.deductible) + '원을 공제받으면 소득세율 구간에 따라 ' +
        '세부담이 약 ' + UI.won(result.taxSaveLow) + '원(6% 구간) ~ ' + UI.won(result.taxSaveHigh) + '원(24% 구간) 줄어듭니다(지방소득세 포함). ' +
        '기본 한도는 ' + (result.baseLimit === 0 ? '—' : UI.won(result.baseLimit) + '원') + '이고, 자녀 수에 따라 달라집니다.');
    } else {
      UI.text('out-card-threshold-note', '');
      UI.text('out-card-tax-note', '');
    }

    var box = $('out-card-warning');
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
  }

  function renderRent() {
    var result = Calc.rentCreditCalc({
      salary: val('rent-salary'),
      monthlyRent: val('rent-monthly'),
      months: val('rent-months')
    });

    if (result.valid) {
      UI.text('out-rent-credit', UI.won(result.credit) + '원');
      UI.text('out-rent-credit-sub',
        '월세 ' + UI.won(result.monthlyRent) + '원 × ' + result.months + '개월 = 연 ' + UI.won(result.annualRent) +
        '원 중 ' + UI.won(result.creditBase) + '원에 ' + UI.pct(result.ratePct, 0) + ' 적용');
    } else {
      UI.text('out-rent-credit', '—');
      UI.text('out-rent-credit-sub', '총급여와 월세액을 입력하면 돌려받을 세액이 계산됩니다.');
    }

    UI.text('out-rent-rate', UI.pct(result.ratePct, 0));
    UI.text('out-rent-base', UI.won(result.creditBase) + '원');
    UI.text('out-rent-annual', UI.won(result.annualRent) + '원');

    UI.text('out-rent-note',
      result.bracketLabel + ' · 무주택 세대의 세대주(또는 요건을 갖춘 세대원·배우자)이면서, 임대차계약서 주소와 주민등록 주소가 같고 ' +
      '국민주택규모(85㎡) 이하 또는 기준시가 4억 원 이하 주택이어야 합니다. 공제 대상 월세액은 부부 합산 연 1,000만 원까지입니다.');

    var box = $('out-rent-warning');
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
  }

  function setYearendTab(which) {
    var cardPanel = $('panel-card');
    var rentPanel = $('panel-rent');
    if (cardPanel) cardPanel.hidden = which !== 'card';
    if (rentPanel) rentPanel.hidden = which !== 'rent';
  }

  function init() {
    var form = $('pension-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    UI.bindNumberInput($('pension-salary'), render);
    UI.bindNumberInput($('pension-savings'), render);
    UI.bindNumberInput($('pension-irp'), render);
    UI.bindNumberInput($('pension-age'), render);
    UI.bindNumberInput($('pension-retire'), render);
    UI.bindDecimalInput($('pension-rate'), render);
    UI.bindNumberInput($('pension-years'), render);

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    /* 연말정산 빠른 계산 */
    var cardForm = $('card-form');
    if (cardForm) {
      ['card-salary', 'card-credit', 'card-debit', 'card-market', 'card-transit', 'card-culture'].forEach(function (id) {
        UI.bindNumberInput($(id), renderCard);
      });
      cardForm.addEventListener('input', renderCard);
      cardForm.addEventListener('change', renderCard);
      UI.bindChips(cardForm, renderCard);
    }

    var rentForm = $('rent-form');
    if (rentForm) {
      UI.bindNumberInput($('rent-salary'), renderRent);
      UI.bindNumberInput($('rent-monthly'), renderRent);
      UI.bindNumberInput($('rent-months'), renderRent);
      rentForm.addEventListener('input', renderRent);
      rentForm.addEventListener('change', renderRent);
      UI.bindChips(rentForm, renderRent);
    }

    ['yearend-tab-card', 'yearend-tab-rent'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('change', function () {
        setYearendTab(id === 'yearend-tab-rent' ? 'rent' : 'card');
      });
    });

    if (SHARE) {
      SHARE.init({
        page: 'pension.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-pension-' + SHARE.stamp() + '.png'; },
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
    renderCard();
    renderRent();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
