/* =========================================================
   카드 할부 vs 일시불 · 리볼빙 이자 비교 (installment-vs-cash.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.installmentCalc 하나로만 합니다.
   무이자·유이자 할부의 월별 납부액과 총이자, 일시불로 냈을 때의
   파킹·예금 기회비용, 일시불 할인을 비교해 순손익을 보여주고
   리볼빙·현금서비스·카드론의 1년 이자 위험을 함께 비교합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function setMoney(id, v) { if ($(id)) $(id).value = UI.won(v); }
  function setDecimal(id, v) { if ($(id)) $(id).value = String(Math.round(v * 100) / 100); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readType() {
    return isChecked('ic-type-paid') ? 'paid' : 'free';
  }

  function readInput() {
    return {
      amount: val('ic-amount'),
      months: val('ic-months'),
      type: readType(),
      ratePct: val('ic-rate'),
      oppPct: val('ic-opp'),
      discountPct: val('ic-discount')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      amount: val('ic-amount'),
      months: val('ic-months'),
      type: readType(),
      rate: val('ic-rate'),
      opp: val('ic-opp'),
      discount: val('ic-discount')
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.amount != null && q.amount !== '' && $('ic-amount')) {
      var a = UI.parse(q.amount);
      if (a >= 0) { setMoney('ic-amount', a); applied = true; }
    }
    if (q.months != null && q.months !== '' && $('ic-months')) {
      var m = Math.round(UI.parse(q.months));
      if (m >= 1) { $('ic-months').value = String(m); applied = true; }
    }
    if (q.type === 'free' || q.type === 'paid') {
      var radio = $(q.type === 'paid' ? 'ic-type-paid' : 'ic-type-free');
      if (radio) { radio.checked = true; applied = true; }
    }
    if (q.rate != null && q.rate !== '' && $('ic-rate')) {
      var r = UI.parse(q.rate);
      if (r >= 0) { setDecimal('ic-rate', r); applied = true; }
    }
    if (q.opp != null && q.opp !== '' && $('ic-opp')) {
      var o = UI.parse(q.opp);
      if (o >= 0) { setDecimal('ic-opp', o); applied = true; }
    }
    if (q.discount != null && q.discount !== '' && $('ic-discount')) {
      var d = UI.parse(q.discount);
      if (d >= 0) { setDecimal('ic-discount', d); applied = true; }
    }
    syncPanels();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.amount = String(last.amount);
      out.months = String(last.months);
      out.rate = String(last.ratePct);
      out.monthlyPay = String(last.firstPayment);
      out.opp = String(last.oppPct);
      out.discount = String(last.discountPct);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 1 : d); }
  function signedWon(n) {
    if (n > 0) return '+ ' + UI.won(n) + '원';
    if (n < 0) return '− ' + UI.won(Math.abs(n)) + '원';
    return '0원';
  }
  function rateText(r) {
    return r === 0 ? '무이자 (0%)' : '연 ' + r + '%';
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
    var el = $('out-ic-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) el.classList.add(r.verdictKey === 'cash' ? 'badge--warn' : 'badge--safe');
    }
    el.textContent = (r && r.valid) ? r.verdict : '—';
  }

  function syncPanels() {
    var paid = readType() === 'paid';
    if ($('ic-paid-panel')) $('ic-paid-panel').hidden = !paid;
  }

  function heroLabel(r) {
    if (!r || !r.valid) return '일시불 대비 할부 손익';
    if (r.net > 0) return '일시불 대비 할부 이득';
    if (r.net < 0) return '할부 대신 일시불이 유리한 금액';
    return '일시불 대비 할부 손익';
  }

  function heroValue(r) {
    if (!r || !r.valid) return '—';
    if (r.net < 0) return UI.won(-r.net) + '원';
    if (r.net > 0) return UI.won(r.net) + '원';
    return '0원';
  }

  function heroSub(r) {
    if (!r || !r.valid) return '결제 금액과 할부 조건을 입력하면 손익을 계산합니다.';
    var label = (r.type === 'paid' ? '유이자 할부 (' + rateText(r.ratePct) + ')' : '무이자 할부') + ' · ' +
      r.months + '개월 · ' + wonText(r.amount);
    if (r.net > 0) {
      return label + ' → 파킹 이자 ' + wonText(r.oppInterest) + ' − 할부 이자 ' + wonText(r.fee) +
        (r.cashDiscount > 0 ? ' − 일시불 할인 ' + wonText(r.cashDiscount) : '') + ' = ' + signedWon(r.net) + ' 할부 유리';
    }
    if (r.net < 0) {
      return label + ' → 할부 이자 ' + wonText(r.fee) + ' + 일시불 할인 포기 ' + wonText(r.cashDiscount) +
        ' − 파킹 이자 ' + wonText(r.oppInterest) + ' = 일시불이 ' + wonText(-r.net) + ' 유리';
    }
    return label + ' → 일시불과 차이 없음';
  }

  /* ---------- 월별 스케줄 ---------- */
  function scheduleRows(r) {
    var rows = [];
    for (var i = 0; i < r.schedule.length; i++) {
      var row = r.schedule[i];
      rows.push(
        '<tr' + (i === 0 ? ' class="is-highlight"' : '') + '>' +
        '<td>' + row.month + '회차</td>' +
        '<td>' + UI.escape(wonText(row.payment)) + '</td>' +
        '<td>' + UI.escape(wonText(row.principal)) + '</td>' +
        '<td>' + UI.escape(wonText(row.interest)) + '</td>' +
        '<td>' + UI.escape(wonText(row.balanceAfter)) + '</td>' +
        '</tr>');
    }
    rows.push(
      '<tr class="is-highlight"><td>합계</td><td>' + UI.escape(wonText(r.totalPayment)) + '</td><td>' +
      UI.escape(wonText(r.amount)) + '</td><td>' + UI.escape(wonText(r.fee)) + '</td><td>0원</td></tr>');
    return rows.join('');
  }

  /* ---------- 3가지 방식 비교 ---------- */
  function compareRows(r) {
    var rows = [];
    for (var i = 0; i < r.scenarios.length; i++) {
      var s = r.scenarios[i];
      var isCash = s.key === 'cash';
      rows.push(
        '<tr' + (s.highlighted ? ' class="is-highlight"' : '') + '>' +
        '<td>' + UI.escape(s.label) + (s.highlighted ? ' <span style="color:var(--muted);font-size:.78rem">(내 조건)</span>' : '') + '</td>' +
        '<td>' + (isCash ? '—' : UI.escape(wonText(s.fee))) + '</td>' +
        '<td>' + (isCash ? '—' : UI.escape(wonText(s.opp))) + '</td>' +
        '<td>' + (isCash ? UI.escape(wonText(s.discount)) : (r.cashDiscount > 0 ? '포기 ' + UI.escape(wonText(r.cashDiscount)) : '—')) + '</td>' +
        '<td>' + UI.escape(wonText(s.effective)) + '</td>' +
        '<td>' + (isCash ? '기준' : (s.net === 0 ? '0원' : UI.escape(signedWon(s.net)) + (s.net > 0 ? ' 유리' : ' 불리'))) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  /* ---------- 리볼빙·현금서비스·카드론 위험 비교 ---------- */
  function riskRows(r) {
    var rows = [];
    for (var i = 0; i < r.risk.length; i++) {
      var x = r.risk[i];
      var rateCell = x.isMine ? UI.escape(rateText(r.ratePct)) : UI.escape('연 ' + x.repPct + '%');
      var rangeCell = x.isMine ? '—' : UI.escape(x.lowPct + '~' + x.highPct + '%');
      var interestCell = x.isMine ? UI.escape(wonText(x.yearInterest) + ' (' + r.months + '개월 총액)') : UI.escape(wonText(x.yearInterest));
      var ratioCell;
      if (x.isMine) ratioCell = '기준';
      else if (r.fee > 0) ratioCell = UI.escape(x.multiple.toFixed(1) + '배 (' + signedWon(x.extraVsMine) + ')');
      else ratioCell = '내 할부는 무이자 (' + UI.escape(signedWon(x.extraVsMine)) + ' 차이)';
      rows.push(
        '<tr' + (x.isMine ? ' class="is-highlight"' : '') + '>' +
        '<td>' + UI.escape(x.label) + '</td>' +
        '<td>' + rateCell + '</td>' +
        '<td>' + rangeCell + '</td>' +
        '<td>' + interestCell + '</td>' +
        '<td>' + ratioCell + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function riskNote(r) {
    var s = '같은 금액을 내 할부 이율(연 ' + r.ratePct + '%)로 12개월 할부하면 총이자는 ' + wonText(r.installment12Interest) +
      '입니다. 리볼빙(연 17.5%)으로 1년 이자 ' + wonText(r.revolvingYear) + '과 비교하면 ';
    if (r.installment12Interest > 0) {
      s += Math.round(r.revolvingYear / r.installment12Interest * 10) / 10 + '배 차이입니다.';
    } else {
      s += '무이자 할부와 비교할 수 없을 만큼 큽니다.';
    }
    s += ' 리볼빙은 결제대금 일부만 갚고 이월하면 잔액이 거의 줄지 않아 다음 달에도 비슷한 이자가 반복됩니다.';
    return s;
  }

  function summaryText(r) {
    if (!r || !r.valid) return '결제 금액을 입력하면 무이자·유이자 할부와 일시불의 손익, 리볼빙 이자 위험을 계산합니다.';
    var head = wonText(r.amount) + '을 ' + r.months + '개월 ' +
      (r.type === 'paid' ? '유이자(' + rateText(r.ratePct) + ') ' : '무이자 ') + '할부로 결제하면 월 ' +
      wonText(r.firstPayment) + '(첫 달)~' + wonText(r.lastPayment) + '(마지막 달), 총 할부 이자 ' + wonText(r.fee) + '입니다. ';
    head += '같은 돈을 파킹·예금(연 ' + r.oppPct + '%)에 두면 이자 ' + wonText(r.oppInterest) + '가 붙어 ';
    if (r.cashDiscount > 0) head += '일시불 할인·포인트 ' + wonText(r.cashDiscount) + '를 포함해 ';
    if (r.net > 0) head += '일시불보다 ' + wonText(r.net) + ' 할부가 유리합니다. ';
    else if (r.net < 0) head += '일시불보다 ' + wonText(-r.net) + ' 할부가 불리합니다. ';
    else head += '일시불과 차이가 없습니다. ';
    head += '같은 금액을 리볼빙(연 17.5%)으로 1년 빌리면 이자만 ' + wonText(r.revolvingYear) +
      ', 현금서비스(18.3%)는 ' + wonText(r.risk[1].yearInterest) +
      ', 카드론(14.2%)은 ' + wonText(r.risk[2].yearInterest) + '입니다.';
    return head;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '결제 금액 ' + wonText(r.amount) + ' · ' + r.months + '개월 · ' +
      (r.type === 'paid' ? '유이자 ' + rateText(r.ratePct) : '무이자 0%') +
      ' · 파킹 연 ' + r.oppPct + '% · 일시불 할인 ' + r.discountPct + '%';
    lastSummary =
      '[세후지갑 카드 할부 vs 일시불 계산]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.verdict + ' · 일시불 대비 순손익 ' + signedWon(r.net) + '\n' +
      '· 월 납부액 ' + wonText(r.firstPayment) + '(첫 달)~' + wonText(r.lastPayment) + '(마지막 달) · 총 할부 이자 ' + wonText(r.fee) + '\n' +
      '· 파킹 이자(기회이득) ' + wonText(r.oppInterest) + ' · 일시불 할인 ' + wonText(r.cashDiscount) + '\n' +
      '· 리볼빙 1년 이자(17.5%) ' + wonText(r.revolvingYear) + ' · 현금서비스 ' + wonText(r.risk[1].yearInterest) +
      ' · 카드론 ' + wonText(r.risk[2].yearInterest);

    lastCard = {
      title: '카드 할부 vs 일시불',
      subtitle: cond,
      headline: {
        label: r.net < 0 ? '일시불이 유리한 금액' : '일시불 대비 할부 이득',
        value: r.net < 0 ? wonText(-r.net) : (r.net > 0 ? wonText(r.net) : '0원'),
        sub: r.verdict + ' · 할부 이자 ' + wonText(r.fee) + ' · 파킹 이자 ' + wonText(r.oppInterest)
      },
      rows: [
        { label: '결제 금액', value: wonText(r.amount) },
        { label: '할부 조건', value: r.months + '개월 · ' + (r.type === 'paid' ? rateText(r.ratePct) : '무이자 0%') },
        { label: '월 납부액 (첫 달)', value: wonText(r.firstPayment) },
        { label: '총 할부 이자', value: wonText(r.fee) },
        { label: '파킹 이자 (기회이득)', value: wonText(r.oppInterest) },
        { label: '일시불 할인·포인트', value: wonText(r.cashDiscount) },
        { label: '일시불 대비 순손익', value: signedWon(r.net) },
        { label: '리볼빙 1년 이자 (17.5%)', value: wonText(r.revolvingYear) }
      ],
      notes: [
        '카드 할부는 원금 균등 상환으로 잔액에 수수료를 적용했습니다(여신금융협회: 할부잔액 × 수수료율 × 이용일수 ÷ 365, 월 계산은 연 12개월 단순화).',
        '리볼빙·현금서비스·카드론 금리는 2026년 11월 여신금융협회 공시(전업카드사 평균) 기준 참고값이며 법정 최고금리는 연 20%입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    syncPanels();
    var input = readInput();
    var r = Calc.installmentCalc(input);
    last = r;

    if (!r.valid) {
      setBadge(r);
      UI.text('out-ic-hero-label', heroLabel(r));
      UI.text('out-ic-hero', heroValue(r));
      UI.text('out-ic-hero-sub', heroSub(r));
      ['out-ic-first', 'out-ic-last', 'out-ic-avg', 'out-ic-fee', 'out-ic-opp', 'out-ic-discount',
        'out-ic-net', 'out-ic-breakeven', 'out-ic-revolving'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('ic-summary', summaryText(r));
      UI.text('ic-risk-note', '');
      UI.html('ic-schedule-body', '');
      UI.html('ic-compare-body', '');
      UI.html('ic-risk-body', '');
      listWarnings('ic-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    setBadge(r);
    UI.text('out-ic-hero-label', heroLabel(r));
    UI.text('out-ic-hero', heroValue(r));
    UI.text('out-ic-hero-sub', heroSub(r));
    UI.text('out-ic-first', wonText(r.firstPayment));
    UI.text('out-ic-last', wonText(r.lastPayment));
    UI.text('out-ic-avg', wonText(r.avgPayment));
    UI.text('out-ic-fee', wonText(r.fee));
    UI.text('out-ic-opp', wonText(r.oppInterest));
    UI.text('out-ic-discount', wonText(r.cashDiscount));
    UI.text('out-ic-net', signedWon(r.net));
    UI.text('out-ic-breakeven', r.breakevenText);
    UI.text('out-ic-revolving', wonText(r.revolvingYear));
    UI.text('ic-summary', summaryText(r));
    UI.text('ic-risk-note', riskNote(r));
    UI.html('ic-schedule-body', scheduleRows(r));
    UI.html('ic-compare-body', compareRows(r));
    UI.html('ic-risk-body', riskRows(r));
    listWarnings('ic-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('ic-form')) return;

    ['ic-amount'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['ic-rate', 'ic-opp', 'ic-discount'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });

    var form = $('ic-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'installment-vs-cash.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-installment-vs-cash-' + SHARE.stamp() + '.png'; },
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
