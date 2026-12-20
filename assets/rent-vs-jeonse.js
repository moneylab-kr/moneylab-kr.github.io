/* =========================================================
   전세 vs 월세·반전세 손익 비교 + 월세 세액공제 (rent-vs-jeonse.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.rentVsJeonseCalc 하나로만 합니다.
   입력값 → 판정 배지, 월·거주기간 총 실질 주거비 비교,
   항목별 내역, 전월세 전환율·법정 전환율 비교, 결과 카드·공유.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastInput = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function termMode() {
    var v = selected('rv-term');
    return (v === '1' || v === '2' || v === 'custom') ? v : '2';
  }

  function termYears() {
    var mode = termMode();
    if (mode === '1') return 1;
    if (mode === '2') return 2;
    var y = val('rv-term-years');
    return y > 0 ? y : 3;
  }

  function creditKey() {
    var v = selected('rv-credit');
    return (v === '17' || v === '15' || v === 'none') ? v : '17';
  }

  function readInput() {
    return {
      jeonseDeposit: val('rv-j-deposit'),
      jeonseCash: val('rv-j-cash'),
      jeonseRatePct: val('rv-j-rate'),
      jeonseGuaranteeRatePct: val('rv-j-guarantee'),
      monthlyDeposit: val('rv-w-deposit'),
      monthlyRent: val('rv-w-rent') * 10000,
      maintDiff: val('rv-w-maint'),
      monthlyLoan: val('rv-w-loan'),
      monthlyLoanRatePct: val('rv-w-loan-rate'),
      opportunityPct: val('rv-opp'),
      termYears: termYears(),
      creditKey: creditKey(),
      baseRatePct: val('rv-base-rate')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      jdeposit: String(val('rv-j-deposit')),
      jcash: String(val('rv-j-cash')),
      jrate: String(val('rv-j-rate')),
      jguar: String(val('rv-j-guarantee')),
      wdeposit: String(val('rv-w-deposit')),
      wrent: String(val('rv-w-rent')),
      wmaint: String(val('rv-w-maint')),
      wloan: String(val('rv-w-loan')),
      wloanrate: String(val('rv-w-loan-rate')),
      opp: String(val('rv-opp')),
      term: termMode(),
      years: String(val('rv-term-years')),
      credit: creditKey(),
      base: String(val('rv-base-rate'))
    };
  }

  function syncTermInput() {
    var wrap = $('rv-term-custom');
    if (wrap) wrap.hidden = termMode() !== 'custom';
  }

  function applyParams(q) {
    var applied = false;
    function money(key, id) {
      if (q[key] == null || q[key] === '') return;
      var v = UI.parse(q[key]);
      if (v >= 0 && $(id)) { $(id).value = UI.won(v); applied = true; }
    }
    money('jdeposit', 'rv-j-deposit');
    money('jcash', 'rv-j-cash');
    money('wdeposit', 'rv-w-deposit');
    money('wloan', 'rv-w-loan');
    money('wrent', 'rv-w-rent');
    if (q.wmaint != null && q.wmaint !== '') {
      var m = UI.parse(q.wmaint);
      if (isFinite(m) && $('rv-w-maint')) {
        $('rv-w-maint').value = (m < 0 ? '-' : '') + UI.won(Math.abs(m));
        applied = true;
      }
    }
    var decimals = [
      ['jrate', 'rv-j-rate', 30],
      ['jguar', 'rv-j-guarantee', 5],
      ['wloanrate', 'rv-w-loan-rate', 30],
      ['opp', 'rv-opp', 20],
      ['base', 'rv-base-rate', 10]
    ];
    decimals.forEach(function (row) {
      if (q[row[0]] == null || q[row[0]] === '') return;
      var v = UI.parse(q[row[0]]);
      if (v >= 0 && v <= row[2] && $(row[1])) { $(row[1]).value = String(v); applied = true; }
    });
    if (q.term === '1' || q.term === '2' || q.term === 'custom') {
      if ($('rv-term')) { $('rv-term').value = q.term; applied = true; }
    }
    if (q.years != null && q.years !== '') {
      var y = UI.parse(q.years);
      if (y > 0 && y <= 10 && $('rv-term-years')) { $('rv-term-years').value = String(y); applied = true; }
    }
    if (q.credit === '17' || q.credit === '15' || q.credit === 'none') {
      if ($('rv-credit')) { $('rv-credit').value = q.credit; applied = true; }
    }
    syncTermInput();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      if (last.jeonse.deposit > 0) out.jdeposit = String(last.jeonse.deposit);
      if (last.jeonse.loan > 0) out.jloan = String(last.jeonse.loan);
      if (last.monthly.rentMonthly > 0) out.rentWon = String(last.monthly.rentMonthly);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 2 : d); }
  function fmtYears(y) {
    var v = Math.round(y * 100) / 100;
    return String(v);
  }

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
    var el = $('out-rv-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      el.classList.remove('badge--isa');
      if (r && r.valid) {
        if (r.winner === 'jeonse') el.classList.add('badge--isa');
        else if (r.winner === 'monthly') el.classList.add('badge--safe');
        else el.classList.add('badge--warn');
      }
    }
    el.textContent = (r && r.valid) ? r.winnerLabel : '—';
  }

  function breakdownHtml(r) {
    var t = fmtYears(r.termYears);
    var rows = [
      ['전세대출 이자 (' + pctText(r.jeonse.ratePct, 2) + ')', wonText(r.jeonse.interestYear), '—'],
      ['자기자본 기회비용 (' + pctText(r.opportunityPct, 1) + ')', wonText(r.jeonse.opportunityYear), wonText(r.monthly.opportunityYear)],
      ['전세보증보험료 (' + pctText(r.jeonse.guaranteeRatePct, 3) + ')', wonText(r.jeonse.guaranteeYear), '—'],
      ['월세 × 12', '—', wonText(r.monthly.rentYear)],
      ['관리비 차이 × 12', '—', wonText(r.monthly.maintYear)],
      ['월세 보증금 대출 이자 (' + pctText(r.monthly.loanRatePct, 2) + ')', '—', wonText(r.monthly.interestYear)],
      ['월세 세액공제 (' + pctText(r.monthly.creditRatePct, 0) + (r.monthly.creditCapped ? ' · 한도 적용' : '') + ')', '—', r.monthly.credit > 0 ? '−' + UI.won(r.monthly.credit) : '0원'],
      ['연간 합계 (월 환산)', wonText(r.jeonse.totalYear) + ' (' + wonText(r.jeonse.totalMonth) + ')', wonText(r.monthly.totalYear) + ' (' + wonText(r.monthly.totalMonth) + ')'],
      ['거주 ' + t + '년 총액', wonText(r.jeonse.totalTerm), wonText(r.monthly.totalTerm)]
    ];
    return rows.map(function (row, i) {
      var last = i === rows.length - 1;
      var style = last ? ' style="font-weight:750;color:var(--accent-dark)"' : '';
      return '<tr' + (last ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row[0]) + '</td><td' + style + '>' + UI.escape(row[1]) + '</td><td' + style + '>' + UI.escape(row[2]) + '</td></tr>';
    }).join('');
  }

  function conversionHtml(r) {
    var rows = [
      ['전월세 전환율 (입력 조건)', r.conversionRatePct === null ? '—' : pctText(r.conversionRatePct, 2)],
      ['법정 전환율 상한 (기준금리 ' + pctText(r.baseRatePct, 2) + ' + 2%p, 최대 10%)', pctText(r.legalRatePct, 2)],
      ['법정 전환율 기준 월세', r.legalMonthlyRent === null ? '—' : wonText(r.legalMonthlyRent)],
      ['입력한 월세', wonText(r.monthly.rentMonthly)]
    ];
    return rows.map(function (row) {
      return '<tr><td>' + UI.escape(row[0]) + '</td><td>' + UI.escape(row[1]) + '</td></tr>';
    }).join('');
  }

  function conversionNote(r) {
    if (r.conversionRatePct === null) {
      return '월세 보증금이 전세 보증금보다 크면 보증금 차액이 없어 전환율을 계산하지 않습니다.';
    }
    var cmp;
    if (r.conversionRatePct > r.legalRatePct + 0.005) cmp = '높습니다. 월세가 법정 전환율보다 비싼 조건이라 전세 쪽이 유리한 방향입니다.';
    else if (r.conversionRatePct < r.legalRatePct - 0.005) cmp = '낮습니다. 월세가 법정 전환율보다 싼 조건입니다.';
    else cmp = '같습니다.';
    return '전세보증금과 월세보증금의 차액 ' + wonText(r.conversionBase) + '원을 월세로 바꾼 비율입니다. 입력한 전환율 ' +
      pctText(r.conversionRatePct, 2) + '는 법정 전환율 ' + pctText(r.legalRatePct, 2) + '보다 ' + cmp +
      ' 법정 전환율 기준 월세는 ' + wonText(r.legalMonthlyRent) + '원입니다.';
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var t = fmtYears(r.termYears);
    var convText = r.conversionRatePct === null ? '—' : pctText(r.conversionRatePct, 2);
    var cond = '전세 보증금 ' + wonText(r.jeonse.deposit) + '(현금 ' + wonText(r.jeonse.cash) + '·대출 ' + wonText(r.jeonse.loan) + '·연 ' + pctText(r.jeonse.ratePct, 2) + ')' +
      ' vs 월세 보증금 ' + wonText(r.monthly.deposit) + '·월 ' + wonText(r.monthly.rentMonthly) + ' · 거주 ' + t + '년';

    lastSummary =
      '[머니랩 전세 vs 월세·반전세 비교]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.winnerLabel + (r.winner === 'tie' ? ' (월 ' + wonText(r.savingsMonth) + ' 차이)' : ' — ' + t + '년 ' + wonText(r.savingsTerm) + ' (월 ' + wonText(r.savingsMonth) + ')') + '\n' +
      '· 전세: 월 ' + wonText(r.jeonse.totalMonth) + ' · 연 ' + wonText(r.jeonse.totalYear) + ' · ' + t + '년 ' + wonText(r.jeonse.totalTerm) + '\n' +
      '· 월세: 월 ' + wonText(r.monthly.totalMonth) + ' · 연 ' + wonText(r.monthly.totalYear) + ' · ' + t + '년 ' + wonText(r.monthly.totalTerm) + '\n' +
      '· 월세 세액공제: ' + wonText(r.monthly.credit) + '\n' +
      '· 전월세 전환율: ' + convText + ' (법정 ' + pctText(r.legalRatePct, 2) + ')';

    lastCard = {
      title: '전세 vs 월세·반전세',
      subtitle: cond,
      headline: {
        label: '거주 ' + t + '년 총 주거비 차이',
        value: r.winner === 'tie' ? '거의 동일' : wonText(r.savingsTerm),
        sub: r.winnerLabel + (r.winner === 'tie' ? ' · 월 ' + wonText(r.savingsMonth) + '원 차이' : ' · 월 ' + wonText(r.savingsMonth) + '원 · 연 ' + wonText(r.savingsYear) + '원')
      },
      rows: [
        { label: '전세 월 실질 주거비', value: wonText(r.jeonse.totalMonth) },
        { label: '월세 월 실질 주거비', value: wonText(r.monthly.totalMonth) },
        { label: '전세 ' + t + '년 총비용', value: wonText(r.jeonse.totalTerm) },
        { label: '월세 ' + t + '년 총비용', value: wonText(r.monthly.totalTerm) },
        { label: '월세 세액공제', value: wonText(r.monthly.credit) },
        { label: '전월세 전환율 (법정 ' + pctText(r.legalRatePct, 2) + ')', value: convText }
      ],
      notes: [
        '전세는 대출 이자·자기자본 기회비용·전세보증보험료, 월세는 월세·관리비 차이·보증금 대출이자·기회비용에서 월세 세액공제를 뺀 값입니다.',
        '월세 세액공제는 무주택 세대주 등 요건을 갖추고 연 월세 1,000만 원 한도로 반영했습니다. 실제 공제는 소득·세액 조건에 따라 달라집니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    syncTermInput();
    var input = readInput();
    var r = Calc.rentVsJeonseCalc(input);
    last = r;
    lastInput = input;

    if (!r.valid) {
      setBadge(r);
      UI.text('out-rv-hero-label', '유리한 조건');
      UI.text('out-rv-hero', '—');
      UI.text('out-rv-verdict-sub', '전세 보증금과 월세(또는 월세 보증금)를 입력하면 바로 비교합니다.');
      UI.text('out-rv-hero-sub', '');
      ['out-rv-j-monthly', 'out-rv-w-monthly', 'out-rv-j-total', 'out-rv-w-total',
        'out-rv-conv', 'out-rv-legal', 'out-rv-loan', 'out-rv-credit'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('rv-breakdown-body', '');
      UI.html('rv-conv-body', '');
      UI.text('out-rv-conv-note', '');
      UI.text('rv-summary', '전세 보증금·보유 현금과 월세 조건을 넣으면 월·거주기간 총 주거비와 전월세 전환율을 비교합니다.');
      listWarnings('rv-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    var t = fmtYears(r.termYears);
    setBadge(r);
    UI.text('out-rv-hero-label', '거주 ' + t + '년 총 주거비 차이');
    UI.text('out-rv-hero', wonText(r.savingsTerm));
    UI.text('out-rv-verdict-sub', r.winner === 'tie'
      ? '월 평균 차이가 1만 원 미만이라 거의 같은 조건입니다'
      : r.winnerLabel + ' · 월 ' + wonText(r.savingsMonth) + ', 연 ' + wonText(r.savingsYear) + ' 덜 나갑니다');
    UI.text('out-rv-hero-sub', r.winner === 'tie'
      ? '월 ' + wonText(r.savingsMonth) + '원 차이 · 전세 연 ' + wonText(r.jeonse.totalYear) + ' vs 월세 연 ' + wonText(r.monthly.totalYear)
      : '월 ' + wonText(r.savingsMonth) + '원 · 연 ' + wonText(r.savingsYear) + '원 차이');

    UI.text('out-rv-j-monthly', wonText(r.jeonse.totalMonth));
    UI.text('out-rv-w-monthly', wonText(r.monthly.totalMonth));
    UI.text('out-rv-j-total', wonText(r.jeonse.totalTerm));
    UI.text('out-rv-w-total', wonText(r.monthly.totalTerm));
    UI.text('out-rv-conv', r.conversionRatePct === null ? '—' : pctText(r.conversionRatePct, 2));
    UI.text('out-rv-legal', pctText(r.legalRatePct, 2));
    UI.text('out-rv-loan', wonText(r.jeonse.loan));
    UI.text('out-rv-credit', wonText(r.monthly.credit) + (r.monthly.creditCapped ? ' (한도 적용)' : ''));

    UI.html('rv-breakdown-body', breakdownHtml(r));
    UI.html('rv-conv-body', conversionHtml(r));
    UI.text('out-rv-conv-note', conversionNote(r));

    var summary = '전세는 월 ' + wonText(r.jeonse.totalMonth) + '원(연 ' + wonText(r.jeonse.totalYear) + '원, ' + t + '년 ' + wonText(r.jeonse.totalTerm) +
      '원), 월세는 월 ' + wonText(r.monthly.totalMonth) + '원(연 ' + wonText(r.monthly.totalYear) + '원, ' + t + '년 ' + wonText(r.monthly.totalTerm) + '원)이 나가는 조건입니다. ';
    if (r.winner === 'tie') summary += '두 조건의 월 평균 차이가 1만 원 미만이라 거의 동일합니다. ';
    else summary += (r.winner === 'monthly' ? '월세' : '전세') + '를 고르면 거주 ' + t + '년 동안 ' + wonText(r.savingsTerm) + '원(월 ' + wonText(r.savingsMonth) + '원)을 아낄 수 있습니다. ';
    summary += '전월세 전환율은 ' + (r.conversionRatePct === null ? '—' : pctText(r.conversionRatePct, 2)) + ', 법정 전환율은 ' + pctText(r.legalRatePct, 2) + '입니다.';
    UI.text('rv-summary', summary);

    listWarnings('rv-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('rv-form')) return;

    ['rv-j-deposit', 'rv-j-cash', 'rv-w-deposit', 'rv-w-rent', 'rv-w-maint', 'rv-w-loan', 'rv-term-years'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['rv-j-rate', 'rv-j-guarantee', 'rv-w-loan-rate', 'rv-opp', 'rv-base-rate'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });
    var form = $('rv-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'rent-vs-jeonse.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-rent-vs-jeonse-' + SHARE.stamp() + '.png'; },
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
