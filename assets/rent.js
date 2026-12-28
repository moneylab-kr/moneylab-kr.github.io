/* =========================================================
   전세 vs 월세 손익분기점 계산기 페이지 로직
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastSummary = '';
  var lastCard = null;
  var lastResult = null;

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      deposit: val('j-deposit'),
      loan: val('j-loan'),
      rate: val('j-rate'),
      opp: val('opp-rate'),
      wdeposit: val('w-deposit'),
      rent: val('w-rent'),
      maint: val('w-maint'),
      salary: $('salary') ? $('salary').value : '',
      credit: checked('use-credit') ? 1 : 0
    };
  }

  function applyParams(q) {
    var applied = false;
    var money = {
      deposit: 'j-deposit',
      loan: 'j-loan',
      wdeposit: 'w-deposit',
      rent: 'w-rent'
    };
    for (var key in money) {
      if (!Object.prototype.hasOwnProperty.call(money, key)) continue;
      if (q[key] == null) continue;
      var el = $(money[key]);
      if (!el) continue;
      var n = UI.parse(q[key]);
      if (n < 0) continue;
      el.value = UI.won(n);
      applied = true;
    }
    var decimals = { rate: 'j-rate', opp: 'opp-rate' };
    for (var d in decimals) {
      if (!Object.prototype.hasOwnProperty.call(decimals, d)) continue;
      if (q[d] == null) continue;
      var elD = $(decimals[d]);
      if (!elD) continue;
      var v = UI.parse(q[d]);
      if (v < 0) continue;
      elD.value = String(v);
      applied = true;
    }
    var maint = q.maint != null ? UI.parse(q.maint) : null;
    if (maint !== null && $('w-maint')) {
      $('w-maint').value = (maint < 0 ? '-' : '') + UI.won(Math.abs(maint));
      applied = true;
    }
    if (q.salary && $('salary')) {
      $('salary').value = String(q.salary);
      applied = true;
    }
    if (q.credit != null && $('use-credit')) {
      $('use-credit').checked = String(q.credit) === '1' || String(q.credit) === 'true';
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    var loan = val('j-loan');
    var rent = val('w-rent');
    var rate = val('j-rate');
    if (loan > 0) out.loan = loan;
    if (rent > 0) out.rent = rent;
    if (rate > 0) out.rate = rate;
    return out;
  }

  function render() {
    var input = {
      jeonseDeposit: val('j-deposit'),
      jeonseLoan: val('j-loan'),
      jeonseRatePct: val('j-rate'),
      opportunityPct: val('opp-rate'),
      monthlyDeposit: val('w-deposit'),
      monthlyRent: val('w-rent'),
      maintDiff: val('w-maint'),
      salaryBracket: $('salary') ? $('salary').value : '5500',
      useRentCredit: checked('use-credit')
    };

    var r = Calc.compareRent(input);
    var j = r.jeonse;
    var w = r.monthly;
    lastResult = r;

    /* 판정 */
    if (r.winner === 'monthly') {
      UI.text('out-verdict', '월세가 유리');
      UI.text('out-verdict-sub', '월 ' + UI.won(r.winnerAmountMonth) + '원, 연 ' + UI.won(r.winnerAmountYear) + '원 덜 나갑니다');
    } else if (r.winner === 'jeonse') {
      UI.text('out-verdict', '전세가 유리');
      UI.text('out-verdict-sub', '월 ' + UI.won(r.winnerAmountMonth) + '원, 연 ' + UI.won(r.winnerAmountYear) + '원 덜 나갑니다');
    } else {
      UI.text('out-verdict', '두 조건이 비슷합니다');
      UI.text('out-verdict-sub', '연간 비용 차이가 0원입니다');
    }

    UI.text('out-j-monthly', UI.won(j.totalMonth) + '원');
    UI.text('out-w-monthly', UI.won(w.totalMonth) + '원');
    UI.text('out-j-yearly', UI.won(j.totalYear) + '원');
    UI.text('out-w-yearly', UI.won(w.totalYear) + '원');

    /* 항목별 표 */
    var items = [
      ['전세대출 이자 / 월세', UI.won(j.interestYear), UI.won(w.rentYear)],
      ['내 돈 기회비용', UI.won(j.opportunityYear), UI.won(w.opportunityYear)],
      ['관리비 차이', '—', (w.maintDiff >= 0 ? '' : '−') + UI.won(Math.abs(w.maintDiff)) + '×12'],
      ['월세 세액공제', '—', w.credit > 0 ? '−' + UI.won(w.credit) : '0'],
      ['연간 합계', UI.won(j.totalYear), UI.won(w.totalYear)]
    ];
    var rows = items.map(function (row, i) {
      var last = i === items.length - 1;
      var style = last ? ' style="font-weight:750;color:var(--accent-dark)"' : '';
      return '<tr><td>' + row[0] + '</td><td' + style + '>' + row[1] + '</td><td' + style + '>' + row[2] + '</td></tr>';
    }).join('');
    UI.html('breakdown-body', rows);

    /* 손익분기 금리 */
    if (r.breakEvenRatePct === null) {
      UI.text('out-breakeven', '—');
      UI.text('out-breakeven-note',
        '전세대출을 쓰지 않는 조건이라 금리 손익분기점이 없습니다. 이 경우 전세 비용은 보증금의 기회비용뿐입니다.');
    } else {
      UI.text('out-breakeven', UI.pct(r.breakEvenRatePct, 2));
      var note;
      if (r.breakEvenRatePct <= 0) {
        note = '전세대출 금리가 0%여도 월세 쪽 비용이 더 낮습니다. 금리만으로는 전세가 유리해지지 않는 조건입니다.';
      } else if (j.ratePct < r.breakEvenRatePct) {
        note = '전세대출 금리가 ' + UI.pct(r.breakEvenRatePct, 2) + '보다 낮으면 전세가, 높으면 월세가 유리합니다. ' +
          '지금 입력한 ' + UI.pct(j.ratePct, 2) + '는 이보다 낮아 전세가 유리한 구간입니다.';
      } else if (j.ratePct > r.breakEvenRatePct) {
        note = '전세대출 금리가 ' + UI.pct(r.breakEvenRatePct, 2) + '보다 낮으면 전세가, 높으면 월세가 유리합니다. ' +
          '지금 입력한 ' + UI.pct(j.ratePct, 2) + '는 이보다 높아 월세가 유리한 구간입니다.';
      } else {
        note = '지금 입력한 전세대출 금리가 손익분기점과 같습니다. 두 조건의 비용이 사실상 같습니다.';
      }
      UI.text('out-breakeven-note', note);
    }

    /* 세액공제 */
    if (!r.creditApplied) {
      UI.text('out-credit', '0 원');
      UI.text('out-credit-note', '월세 세액공제를 반영하지 않았습니다. 실제로는 요건을 갖추면 연 최대 170만 원까지 세금이 줄어 월세가 더 유리해질 수 있습니다.');
    } else if (w.credit > 0) {
      UI.text('out-credit', UI.won(w.credit) + '원');
      UI.text('out-credit-note',
        '연 월세 ' + UI.won(w.rentYear) + '원의 ' + UI.pct(w.creditRatePct, 0) +
        (w.creditCapped ? ', 한도 1,000만 원 적용' : '') +
        '으로 계산한 금액입니다. 실제 공제는 소득·세액 조건과 다른 공제 항목에 따라 달라집니다.');
    } else {
      UI.text('out-credit', '0 원');
      UI.text('out-credit-note', '총급여 8,000만 원 초과 구간은 월세 세액공제 대상이 아닙니다.');
    }

    /* 경고 */
    var box = $('rent-warning');
    if (box) {
      if (r.warnings.length) {
        box.hidden = false;
        box.innerHTML = r.warnings.map(function (t) { return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>'; }).join('');
      } else {
        box.hidden = true;
        box.innerHTML = '';
      }
    }

    /* 요약 문장 */
    var summary = '전세는 한 달에 ' + UI.won(j.totalMonth) + '원(연 ' + UI.won(j.totalYear) +
      '원), 월세는 한 달에 ' + UI.won(w.totalMonth) + '원(연 ' + UI.won(w.totalYear) + '원)이 나가는 조건입니다. ';
    if (r.winner !== 'tie') {
      summary += (r.winner === 'monthly' ? '월세' : '전세') + '를 고르면 1년에 ' + UI.won(r.winnerAmountYear) + '원을 아낄 수 있습니다. ';
    }
    summary += '관리비 차이는 월세 쪽 관리비에서 전세 쪽 관리비를 뺀 금액으로 넣었습니다.';
    UI.text('rent-summary', summary);

    /* 결과 요약 텍스트·이미지 카드 */
    var winnerText = r.winner === 'monthly' ? '월세가 유리' : (r.winner === 'jeonse' ? '전세가 유리' : '비슷함');
    var cond = '전세 보증금 ' + UI.won(input.jeonseDeposit) + '원(대출 ' + UI.won(input.jeonseLoan) + '원 · 연 ' + UI.pct(input.jeonseRatePct, 2) + ')' +
      ' vs 월세 보증금 ' + UI.won(input.monthlyDeposit) + '원 · 월 ' + UI.won(input.monthlyRent) + '원';
    lastSummary =
      '[세후지갑 전세 vs 월세 계산기]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + winnerText + (r.winner === 'tie' ? '' : ' (연 ' + UI.won(r.winnerAmountYear) + '원 차이)') + '\n' +
      '· 전세 월 비용: ' + UI.won(j.totalMonth) + '원 (연 ' + UI.won(j.totalYear) + '원)\n' +
      '· 월세 월 비용: ' + UI.won(w.totalMonth) + '원 (연 ' + UI.won(w.totalYear) + '원)\n' +
      '· 손익분기 전세대출 금리: ' + (r.breakEvenRatePct === null ? '해당 없음' : UI.pct(r.breakEvenRatePct, 2)) + '\n' +
      '· 월세 세액공제: ' + UI.won(w.credit) + '원';
    lastCard = {
      title: '전세 vs 월세',
      subtitle: cond,
      headline: {
        label: '연간 비용 차이',
        value: (r.winner === 'tie' ? '차이 없음' : UI.won(r.winnerAmountYear) + '원'),
        sub: winnerText + (r.winner === 'tie' ? '' : ' · 월 ' + UI.won(r.winnerAmountMonth) + '원')
      },
      rows: [
        { label: '전세 월 비용', value: UI.won(j.totalMonth) + '원' },
        { label: '월세 월 비용', value: UI.won(w.totalMonth) + '원' },
        { label: '전세 연 비용', value: UI.won(j.totalYear) + '원' },
        { label: '월세 연 비용', value: UI.won(w.totalYear) + '원' },
        { label: '손익분기 금리', value: r.breakEvenRatePct === null ? '—' : UI.pct(r.breakEvenRatePct, 2) }
      ],
      notes: [
        '전세 비용은 대출 이자와 (보증금 − 대출)의 기회비용, 월세 비용은 월세와 기회비용·관리비 차이를 더한 값입니다.',
        '월세 세액공제는 요건을 갖춘 무주택 세대주 기준으로 반영했습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('rent-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    ['j-deposit', 'j-loan', 'w-deposit', 'w-rent', 'w-maint'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['j-rate', 'opp-rate'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'rent.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-rent-' + SHARE.stamp() + '.png'; },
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
