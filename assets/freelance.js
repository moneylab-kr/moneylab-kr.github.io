/* =========================================================
   프리랜서 3.3% 원천징수·견적 역산 계산기 페이지 로직
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastForward = null;
  var lastReverse = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      mode: isReverse() ? 'reverse' : 'forward',
      rate: readRate(),
      gross: val('gross-amount'),
      target: val('target-net'),
      revenue: val('annual-revenue'),
      expense: val('annual-expense-rate'),
      deduction: val('annual-deduction')
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.mode === 'reverse' || q.mode === 'forward') {
      var modeRadio = $(q.mode === 'reverse' ? 'mode-reverse' : 'mode-forward');
      if (modeRadio) modeRadio.checked = true;
      applied = true;
    }
    if (q.rate === 'r33' || q.rate === 'r22') {
      var rateRadio = $(q.rate === 'r22' ? 'rate-r22' : 'rate-r33');
      if (rateRadio) rateRadio.checked = true;
      applied = true;
    }
    var fields = {
      gross: 'gross-amount',
      target: 'target-net',
      revenue: 'annual-revenue',
      deduction: 'annual-deduction'
    };
    for (var key in fields) {
      if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
      if (q[key] == null) continue;
      var n = UI.parse(q[key]);
      if (n <= 0) continue;
      var el = $(fields[key]);
      if (!el) continue;
      el.value = UI.won(n);
      applied = true;
    }
    var expense = UI.parse(q.expense);
    if (q.expense != null && expense > 0 && $('annual-expense-rate')) {
      $('annual-expense-rate').value = String(expense);
      applied = true;
    }
    return applied;
  }

  /* ---------- 교차 추천에 넘길 값 ---------- */
  function recoValues() {
    var out = {};
    if (isReverse()) {
      if (lastReverse) out.net = lastReverse.target;
    } else if (lastForward && lastForward.gross > 0) {
      out.net = lastForward.net;
      out.annual = lastForward.gross * 12;
    }
    var revenue = val('annual-revenue');
    if (!out.annual && revenue > 0) out.annual = revenue;
    return out;
  }

  function rateLabel() {
    return readRate() === 'r33' ? '3.3%' : '2.2%';
  }

  /* ---------- 결과 요약 텍스트·이미지 카드 ---------- */
  function buildShare() {
    if (isReverse()) {
      var rev = lastReverse;
      if (!rev) { lastSummary = ''; lastCard = null; return; }
      var r = rev.res;
      var cond = '실수령 목표 ' + UI.won(rev.target) + '원 · 원천징수 ' + rateLabel();
      lastSummary =
        '[세후지갑 프리랜서 원천징수 계산기]\n' +
        '조건: ' + cond + '\n' +
        '· 필요 계약 금액(세전): ' + UI.won(r.gross) + '원\n' +
        '· 소득세: ' + UI.won(r.incomeTax) + '원\n' +
        '· 지방소득세: ' + UI.won(r.localTax) + '원\n' +
        '· 원천징수 합계: ' + UI.won(r.totalTax) + '원\n' +
        '· 실수령액: ' + UI.won(r.net) + '원';
      lastCard = {
        title: '프리랜서 원천징수 역산',
        subtitle: cond,
        headline: {
          label: '필요한 계약 금액 (세전)',
          value: UI.won(r.gross) + '원',
          sub: '실수령 ' + UI.won(r.net) + '원 · 원천징수 ' + UI.won(r.totalTax) + '원'
        },
        rows: [
          { label: '소득세', value: UI.won(r.incomeTax) + '원' },
          { label: '지방소득세', value: UI.won(r.localTax) + '원' },
          { label: '원천징수 합계', value: UI.won(r.totalTax) + '원' },
          { label: '실수령액', value: UI.won(r.net) + '원' }
        ],
        notes: [
          '10원 미만 절사를 두 번 적용해 같은 실수령액이 나오는 계약 금액 중 가장 작은 값을 보여줍니다.',
          '계약서에는 "세전 ' + UI.won(r.gross) + '원"처럼 기준을 명시해 두세요.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
      return;
    }

    var f = lastForward;
    if (!f || f.gross <= 0) { lastSummary = ''; lastCard = null; return; }
    var condF = '세전 계약 금액 ' + UI.won(f.gross) + '원 · 원천징수 ' + rateLabel();
    lastSummary =
      '[세후지갑 프리랜서 원천징수 계산기]\n' +
      '조건: ' + condF + '\n' +
      '· 세후 실수령액: ' + UI.won(f.net) + '원\n' +
      '· 소득세(' + f.incomeRatePct + '%): ' + UI.won(f.incomeTax) + '원\n' +
      '· 지방소득세(' + (f.incomeRatePct / 10) + '%): ' + UI.won(f.localTax) + '원\n' +
      '· 원천징수 합계: ' + UI.won(f.totalTax) + '원 (' + UI.pct(f.effectiveRatePct, 2) + ')';
    lastCard = {
      title: '프리랜서 원천징수',
      subtitle: condF,
      headline: {
        label: '세후 실수령액',
        value: UI.won(f.net) + '원',
        sub: '원천징수 ' + UI.won(f.totalTax) + '원 (' + UI.pct(f.effectiveRatePct, 2) + ')'
      },
      rows: [
        { label: '소득세 (' + f.incomeRatePct + '%)', value: UI.won(f.incomeTax) + '원' },
        { label: '지방소득세 (' + (f.incomeRatePct / 10) + '%)', value: UI.won(f.localTax) + '원' },
        { label: '원천징수 합계', value: UI.won(f.totalTax) + '원' },
        { label: '실수령액', value: UI.won(f.net) + '원' }
      ],
      notes: [
        '3.3%는 소득세 3% + 지방소득세 0.3%, 2.2%는 2027년 1월 이후 지급분 기준입니다.',
        '5월 종합소득세 신고에서 실제 세금은 소득·경비에 따라 달라집니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function readRate() { return checked('rate-r22') ? 'r22' : 'r33'; }
  function isReverse() { return checked('mode-reverse'); }

  var QUICK = [300000, 500000, 1000000, 3000000, 5000000, 10000000];

  /* ---------- 정방향 ---------- */
  function renderForward() {
    var r = Calc.withholdingOf(val('gross-amount'), readRate());
    UI.text('out-rate-label', '원천징수 ' + (r.rateKey === 'r33' ? '3.3%' : '2.2%'));
    UI.text('out-income-label', '소득세 (' + r.incomeRatePct + '%)');
    UI.text('out-local-label', '지방소득세 (' + (r.incomeRatePct / 10) + '%)');

    UI.html('out-net', UI.won(r.net) + '<span style="font-size:.55em;font-weight:700">원</span>');
    UI.text('out-net-sub', '세전 ' + UI.won(r.gross) + '원 − 원천징수 ' + UI.won(r.totalTax) + '원');

    UI.text('out-income-tax', UI.won(r.incomeTax) + '원');
    UI.text('out-local-tax', UI.won(r.localTax) + '원');
    UI.text('out-total-tax', UI.won(r.totalTax) + '원');
    UI.text('out-effective', UI.pct(r.effectiveRatePct, 2));
    UI.text('out-rate-note',
      r.rateKey === 'r33'
        ? '소득세 3% + 지방소득세(소득세의 10%) 0.3% = 3.3%'
        : '소득세 2% + 지방소득세(소득세의 10%) 0.2% = 2.2%');

    lastForward = r;
  }

  /* ---------- 역산 ---------- */
  function renderReverse() {
    var target = val('target-net');
    var r = Calc.grossFromNet(target, readRate());

    if (target <= 0) {
      lastReverse = null;
      UI.html('out-gross-req', '—');
      UI.text('out-gross-req-sub', '받고 싶은 실수령액을 입력하세요.');
      UI.text('out-rev-income-tax', '—');
      UI.text('out-rev-local-tax', '—');
      UI.text('out-rev-check', '—');
      UI.text('rev-note', '실수령액을 입력하면 그 금액을 받기 위한 최소 계약 금액을 계산합니다.');
      return;
    }

    UI.html('out-gross-req', UI.won(r.gross) + '<span style="font-size:.55em;font-weight:700">원</span>');
    UI.text('out-gross-req-sub',
      '실수령 ' + UI.won(target) + '원을 받으려면 이 금액 이상으로 견적을 내야 합니다' +
      (r.surplus > 0 ? ' (실수령 ' + UI.won(r.net) + '원, ' + UI.won(r.surplus) + '원 여유)' : ''));
    UI.text('out-rev-income-tax', UI.won(r.incomeTax) + '원');
    UI.text('out-rev-local-tax', UI.won(r.localTax) + '원');
    UI.text('out-rev-check', UI.won(r.net) + '원');

    UI.text('rev-note',
      '10원 미만 절사를 두 번(소득세 → 지방소득세) 적용하면 같은 실수령액이 나오는 계약 금액이 여러 개일 수 있습니다. ' +
      '이 계산기는 그중 가장 작은 금액을 보여줍니다. 계약서에는 "세전 ' + UI.won(r.gross) + '원"처럼 기준을 명시해 두세요.');

    lastReverse = { target: target, res: r };
  }

  /* ---------- 금액별 실수령액 표 ---------- */
  function renderQuick() {
    var rateKey = readRate();
    var rows = QUICK.map(function (g) {
      var r = Calc.withholdingOf(g, rateKey);
      return '<tr><td>' + UI.won(g) + '원</td><td>' + UI.won(r.incomeTax) + '원</td>' +
        '<td>' + UI.won(r.localTax) + '원</td><td>' + UI.won(r.net) + '원</td></tr>';
    }).join('');
    UI.html('quick-body', rows);
    UI.text('quick-caption', (rateKey === 'r33' ? '3.3% (2026년 지급분)' : '2.2% (2027년 1월 이후 지급분)') + ' 기준 예시');
  }

  /* ---------- 연간 종합소득세 정산 ---------- */
  function renderAnnual() {
    var revenue = val('annual-revenue');
    var expenseRate = val('annual-expense-rate');
    var deduction = val('annual-deduction');
    var rateKey = readRate();

    if (revenue <= 0) {
      UI.html('annual-body', '<tr><td colspan="2">연간 총 수입을 입력하면 계산됩니다.</td></tr>');
      UI.text('annual-summary', '연간 프리랜서 수입을 입력하면 5월 종합소득세 신고 때의 대략적인 정산 결과를 보여줍니다.');
      return;
    }

    var a = Calc.annualSettlement({
      annualRevenue: revenue,
      expenseRatePct: expenseRate,
      deduction: deduction,
      rateKey: rateKey
    });

    var sign = a.settle > 0 ? '추가 납부' : (a.settle < 0 ? '환급' : '정산 없음');
    var items = [
      ['연간 총 수입(세전)', UI.won(a.revenue) + '원'],
      ['경비 (' + UI.pct(a.expenseRatePct, 1) + ' 가정)', '−' + UI.won(a.expense) + '원'],
      ['사업소득금액', UI.won(a.businessIncome) + '원'],
      ['종합소득공제', '−' + UI.won(a.deduction) + '원'],
      ['과세표준', UI.won(a.taxBase) + '원'],
      ['소득세 (기본세율 ' + UI.pct(a.marginalRatePct, 0) + ' 구간)', UI.won(a.incomeTax) + '원'],
      ['지방소득세 (소득세의 10%)', UI.won(a.localTax) + '원'],
      ['총 부담 세액', UI.won(a.totalTax) + '원'],
      ['기납부 원천징수 (' + (rateKey === 'r33' ? '3.3%' : '2.2%') + ' 가정)', '−' + UI.won(a.prepaid) + '원'],
      [sign + ' 예상', (a.settle >= 0 ? '' : '−') + UI.won(Math.abs(a.settle)) + '원']
    ];
    var rows = items.map(function (row, i) {
      var style = (i === items.length - 1) ? ' style="font-weight:750;color:var(--accent-dark)"' : '';
      return '<tr><td>' + UI.escape(row[0]) + '</td><td' + style + '>' + UI.escape(row[1]) + '</td></tr>';
    }).join('');
    UI.html('annual-body', rows);

    UI.text('annual-summary',
      '총수입 ' + UI.shortWon(a.revenue) + ', 사업소득금액 ' + UI.shortWon(a.businessIncome) +
      ' 기준으로 대략 ' + UI.shortWon(a.totalTax) + '의 세금이 계산됩니다. ' +
      (a.refund
        ? '미리 낸 ' + UI.shortWon(a.prepaid) + '보다 적으므로 약 ' + UI.shortWon(Math.abs(a.settle)) + '을 돌려받는 방향입니다.'
        : (a.settle === 0
          ? '미리 낸 세금과 거의 같아 추가 납부가 크지 않습니다.'
          : '미리 낸 ' + UI.shortWon(a.prepaid) + '보다 많으므로 약 ' + UI.shortWon(a.settle) + '을 더 내야 하는 방향입니다.')));
  }

  function render() {
    var reverse = isReverse();
    UI.show('panel-forward', !reverse);
    UI.show('panel-reverse', reverse);
    UI.show('result-forward', !reverse);
    UI.show('result-reverse', reverse);
    if (reverse) renderReverse();
    else renderForward();
    renderQuick();
    renderAnnual();
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('free-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    ['gross-amount', 'target-net', 'annual-revenue', 'annual-deduction'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['annual-expense-rate'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    // 모드·세율 라디오는 카드 위쪽(폼 밖)에 있어 따로 연결합니다.
    ['mode-forward', 'mode-reverse', 'rate-r33', 'rate-r22'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'freelance.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-freelance-' + SHARE.stamp() + '.png'; },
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
